/**
 * Google Antigravity CLI (`agy acp`, Agent Client Protocol over stdio).
 *
 *   home             ~/.gemini/antigravity-cli (settings.json, conversations/, annotations/, brain/, builtin/)
 *   system prompt    _meta.antigravity.systemPrompt.append on session/new (and session/resume|load)
 *   modes            default, accept-edits, auto, plan; the bridge answers permissions itself
 *   sessions         ACP native session/list, session/resume, session/load, session/close, additionalDirectories
 *   models           ACP configOptions (model + thought_level); preferConfigModels avoids duplicate effort suffixes
 *   sign-in          ACP authenticate(oauth-personal) + auth/logout, or a Gemini API key saved in bridge state
 *   proxy            Go binary only honours HTTP_PROXY/HTTPS_PROXY/ALL_PROXY/NO_PROXY env vars (not macOS system proxy)
 *   background       run_command goes to the background after WaitMsBeforeAsync (≤ 10 s); session/prompt then stays open
 *                    until every background task ends (and session/cancel kills them). backgroundIdle hands the bridge
 *                    the commands still running once the root agent is idle (conversations/<id>.db: last step a finished
 *                    planner response), so the app's turn ends and they move to Background tasks.
 */

import { spawn, execFileSync } from 'node:child_process'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'
import { readJsonFile, normalizeMcpServer, scanSkills, projectDirs } from '../catalog.js'
import { withoutBrowser } from '../no-browser.js'

const CONTEXT_WINDOW = 1048576

// node:sqlite is built into Node 22+ / Electron 44 (DatabaseSync readOnly); loaded once at module init.
let sqlite = null
try { sqlite = createRequire(import.meta.url)('node:sqlite') } catch {}
const sqliteReady = sqlite ? Promise.resolve() : import('node:sqlite').then((mod) => { sqlite = mod }).catch(() => {})
void sqliteReady
const SQLITE_BUSY_TIMEOUT_MS = 150
const openReadOnlyDb = (file) => new sqlite.DatabaseSync(file, { readOnly: true, timeout: SQLITE_BUSY_TIMEOUT_MS })

const DB_CACHE_MAX = 256
const maxStepIdxCache = new Map()
const checkpointInfoCache = new Map()
const backgroundStateCache = new Map()
const subagentRawStateCache = new Map()
const workflowsDbCache = new Map()
const agentFactsRawCache = new Map()

function lruGet(cache, key) {
  if (!cache.has(key)) return undefined
  const value = cache.get(key)
  cache.delete(key)
  cache.set(key, value)
  return value
}

function lruSet(cache, key, value, max = DB_CACHE_MAX) {
  if (cache.has(key)) cache.delete(key)
  else if (cache.size >= max) cache.delete(cache.keys().next().value)
  cache.set(key, value)
  return value
}

function statDbFile(file) {
  let st
  try {
    st = fs.statSync(file)
  } catch {
    return null
  }
  let walSize = 0
  let walMtimeMs = 0
  let walCtimeMs = 0
  try {
    const wal = fs.statSync(`${file}-wal`)
    walSize = wal.size
    walMtimeMs = wal.mtimeMs
    walCtimeMs = wal.ctimeMs
  } catch {}
  let shmSize = 0
  let shmMtimeMs = 0
  let shmCtimeMs = 0
  try {
    const shm = fs.statSync(`${file}-shm`)
    shmSize = shm.size
    shmMtimeMs = shm.mtimeMs
    shmCtimeMs = shm.ctimeMs
  } catch {}
  const activeWalMtime = walSize > 0 ? walMtimeMs : 0
  const activeWalCtime = walSize > 0 ? walCtimeMs : 0
  const activeShmMtime = shmSize > 0 ? shmMtimeMs : 0
  const activeShmCtime = shmSize > 0 ? shmCtimeMs : 0
  return {
    fingerprint: `${st.mtimeMs}:${st.size}:${walSize}:${activeWalMtime}:${shmSize}:${activeShmMtime}`,
    cacheKey: `${st.mtimeMs}:${st.ctimeMs}:${st.size}:${walSize}:${activeWalMtime}:${activeWalCtime}:${shmSize}:${activeShmMtime}:${activeShmCtime}`,
    touchedMs: Math.max(st.mtimeMs, activeWalMtime),
  }
}

export function dbFingerprint(file) {
  return statDbFile(file)?.fingerprint ?? null
}

function readVarint(buf, offset) {
  let value = 0
  let shift = 0
  let i = offset
  while (i < buf.length) {
    const b = buf[i++]
    value += (b & 0x7f) * (2 ** shift)
    if ((b & 0x80) === 0) return { value, next: i }
    shift += 7
    if (shift > 53) return null
  }
  return null
}

function parseProtoFields(buf) {
  if (!buf || !buf.length) return null
  const out = []
  let i = 0
  while (i < buf.length) {
    const tag = readVarint(buf, i)
    if (!tag) return null
    i = tag.next
    const field = Math.floor(tag.value / 8)
    const wire = tag.value & 7
    if (wire === 0) {
      const val = readVarint(buf, i)
      if (!val) return null
      i = val.next
      out.push({ field, wire, value: val.value })
    } else if (wire === 2) {
      const len = readVarint(buf, i)
      if (!len || i + len.value > buf.length) return null
      i = len.next
      out.push({ field, wire, value: buf.subarray(i, i + len.value) })
      i += len.value
    } else if (wire === 1) {
      if (i + 8 > buf.length) return null
      i += 8
    } else if (wire === 5) {
      if (i + 4 > buf.length) return null
      i += 4
    } else {
      return null
    }
  }
  return out
}

function protoTimestampMs(buf) {
  const fields = parseProtoFields(buf)
  const sec = fields?.find((f) => f.field === 1 && f.wire === 0)?.value
  return Number.isFinite(sec) && sec > 1e9 ? sec * 1000 : null
}

/**
 * Parse token usage and timestamps from an Antigravity `steps.metadata` protobuf blob.
 * Verified against agy 1.5.21 SQLite conversation databases:
 *   field 1 -> created timestamp {1: seconds}
 *   field 6 / 8 -> completed timestamp {1: seconds}
 *   field 9 -> usage {1: modelEnum, 2: uncachedInput, 3: totalOutput, 5: cachedInput, 9: reasoningOutput}
 */
export function parseAntigravityStepUsage(buf) {
  const top = parseProtoFields(buf)
  if (!top) return null
  const usageField = top.find((f) => f.field === 9 && f.wire === 2)
  if (!usageField) return null
  const usageFields = parseProtoFields(usageField.value)
  if (!usageFields) return null
  const varint = (num) => {
    const val = usageFields.find((f) => f.field === num && f.wire === 0)?.value
    return Number.isFinite(val) && val > 0 ? Math.round(val) : 0
  }
  const uncachedInput = varint(2)
  const outputTokens = varint(3)
  const cachedInputTokens = varint(5)
  const reasoningOutputTokens = varint(9)
  const inputTokens = uncachedInput + cachedInputTokens
  if (!inputTokens && !outputTokens) return null
  const createdField = top.find((f) => f.field === 1 && f.wire === 2)
  const completedField = top.find((f) => (f.field === 8 || f.field === 6) && f.wire === 2)
  const startedAtMs = createdField ? protoTimestampMs(createdField.value) : null
  const completedAtMs = completedField ? protoTimestampMs(completedField.value) : startedAtMs
  return { inputTokens, cachedInputTokens, outputTokens, reasoningOutputTokens, startedAtMs, completedAtMs }
}

/** Extract the base model id (e.g. 'gemini-4-neon') from a conversation's gen_metadata protobuf (field 3 -> field 28). */
function readConversationModel(db) {
  try {
    const row = db.prepare('SELECT data FROM gen_metadata ORDER BY idx DESC LIMIT 1').get()
    if (!row?.data) return null
    const top = parseProtoFields(Buffer.from(row.data))
    const f3 = top?.find((f) => f.field === 3 && f.wire === 2)
    if (!f3) return null
    const sub = parseProtoFields(f3.value)
    const f28 = sub?.find((f) => f.field === 28 && f.wire === 2)
    if (!f28) return null
    const raw = Buffer.from(f28.value).toString('utf8').trim()
    return raw ? raw.replace(/-(?:low|medium|high|xhigh)$/i, '') : null
  } catch {
    return null
  }
}

const CHARS_PER_TOKEN = 4

function splitAntigravityMcpToolName(name, knownServers = []) {
  const servers = [...new Set(['code_desktop', 'chrome-devtools', ...knownServers.filter((s) => typeof s === 'string' && s)])]
    .sort((a, b) => b.length - a.length)
  for (const server of servers) {
    if (name.startsWith(`mcp_${server}_`)) return { serverName: server, name: name.slice(`mcp_${server}_`.length) }
  }
  const rest = name.slice(4)
  const at = rest.indexOf('_')
  if (at > 0 && at < rest.length - 1) return { serverName: rest.slice(0, at), name: rest.slice(at + 1) }
  return { serverName: 'mcp', name: rest || name }
}

/**
 * Parse per-category context usage counts from an Antigravity `gen_metadata.data` protobuf blob.
 * Verified against agy 1.5.21 SQLite conversation databases (both Gemini and Claude models):
 *   top.f1 -> request payload:
 *     f1  -> full rendered system prompt text
 *     f8  -> repeated tool declarations { f1: name, f2: description, f3: schemaJson }
 *     f16 -> repeated named prompt sections { f1: sectionName, f2: sectionText }
 *            ('skills' -> Skills, 'mcp_servers' -> MCP server instructions, others -> System prompt)
 */
export function parseAntigravityContextBreakdown(buf, { mcpServerNames = [] } = {}) {
  const top = parseProtoFields(buf)
  if (!top) return null
  const payloadField = top.find((f) => f.field === 1 && f.wire === 2 && f.value.length > 0)
  if (!payloadField) return null
  const sub = parseProtoFields(payloadField.value)
  if (!sub) return null

  const categories = {}
  const mcpTools = []
  const add = (key, tokens) => {
    if (tokens > 0) categories[key] = { tokens: (categories[key]?.tokens ?? 0) + tokens }
  }
  const tokensOfChars = (chars) => (chars > 0 ? Math.ceil(chars / CHARS_PER_TOKEN) : 0)

  const sections = sub.filter((f) => f.field === 16 && f.wire === 2)
  if (sections.length > 0) {
    for (const sec of sections) {
      const fields = parseProtoFields(sec.value)
      if (!fields) continue
      const name = fields.find((f) => f.field === 1 && f.wire === 2)?.value?.toString('utf8') ?? ''
      const textBuf = fields.find((f) => f.field === 2 && f.wire === 2)?.value
      const chars = textBuf ? textBuf.toString('utf8').length : 0
      const tokens = tokensOfChars(chars)
      if (!tokens) continue
      if (name === 'skills') add('skills', tokens)
      else if (name === 'mcp_servers') add('mcpServerInstructions', tokens)
      else add('systemPrompt', tokens)
    }
  } else {
    const sysField = sub.find((f) => f.field === 1 && f.wire === 2)
    if (sysField) add('systemPrompt', tokensOfChars(sysField.value.toString('utf8').length))
  }

  const tools = sub.filter((f) => f.field === 8 && f.wire === 2)
  for (const tool of tools) {
    const fields = parseProtoFields(tool.value)
    if (!fields) continue
    const name = fields.find((f) => f.field === 1 && f.wire === 2)?.value?.toString('utf8') ?? ''
    if (!name) continue
    const desc = fields.find((f) => f.field === 2 && f.wire === 2)?.value?.toString('utf8') ?? ''
    const schema = fields.find((f) => f.field === 3 && f.wire === 2)?.value?.toString('utf8') ?? ''
    const chars = name.length + desc.length + schema.length
    const tokens = tokensOfChars(chars > 0 ? chars : tool.value.length)
    if (!tokens) continue
    if (/^mcp_/i.test(name)) {
      const parts = splitAntigravityMcpToolName(name, mcpServerNames)
      add('mcpTools', tokens)
      mcpTools.push({ name: parts.name, serverName: parts.serverName, tokens, isLoaded: true })
    } else {
      add('systemTools', tokens)
    }
  }

  if (Object.keys(categories).length === 0) return null
  return { categories, memoryFiles: [], mcpTools, agents: [], measure: 'antigravity-gen-metadata' }
}

export function readAntigravityContextBreakdown(env, sessionId, { mcpServerNames = [] } = {}) {
  if (!sqlite?.DatabaseSync || typeof sessionId !== 'string' || !sessionId) return null
  const file = path.join(homeOf(env), 'conversations', `${sessionId}.db`)
  if (!fs.existsSync(file)) return null
  let db
  try {
    db = openReadOnlyDb(file)
    const rows = db.prepare('SELECT data FROM gen_metadata WHERE data IS NOT NULL ORDER BY idx DESC LIMIT 10').all()
    for (const row of rows) {
      if (!row?.data) continue
      const parsed = parseAntigravityContextBreakdown(Buffer.from(row.data), { mcpServerNames })
      if (parsed) return parsed
    }
    return null
  } catch {
    return null
  } finally {
    try { db?.close() } catch {}
  }
}

export function readAntigravityMaxStepIdx(env, sessionId) {
  if (!sqlite?.DatabaseSync || typeof sessionId !== 'string' || !sessionId) return null
  const file = path.join(homeOf(env), 'conversations', `${sessionId}.db`)
  const stat = statDbFile(file)
  if (!stat) return -1
  const cacheKey = `${file}\0${stat.cacheKey}`
  const cached = lruGet(maxStepIdxCache, cacheKey)
  if (cached !== undefined) return cached
  let db
  try {
    db = openReadOnlyDb(file)
    const row = db.prepare('SELECT MAX(idx) AS maxIdx FROM steps').get()
    const maxIdx = row?.maxIdx
    const result = Number.isInteger(maxIdx) ? maxIdx : -1
    return lruSet(maxStepIdxCache, cacheKey, result)
  } catch {
    return null
  } finally {
    try { db?.close() } catch {}
  }
}

function readSessionUsageFromDb(db, { since = 0, afterIdx = null, includeModel = true } = {}) {
  const hasWatermark = Number.isInteger(afterIdx)
  let rows
  try {
    rows = hasWatermark
      ? db.prepare('SELECT idx, step_type, metadata FROM steps WHERE metadata IS NOT NULL AND idx > ? ORDER BY idx ASC').all(afterIdx)
      : db.prepare('SELECT idx, step_type, metadata FROM steps WHERE metadata IS NOT NULL ORDER BY idx ASC').all()
  } catch {
    rows = hasWatermark
      ? db.prepare('SELECT idx, metadata FROM steps WHERE metadata IS NOT NULL AND idx > ? ORDER BY idx ASC').all(afterIdx)
      : db.prepare('SELECT idx, metadata FROM steps WHERE metadata IS NOT NULL ORDER BY idx ASC').all()
  }
  const entries = []
  for (const row of rows) {
    const parsed = parseAntigravityStepUsage(Buffer.from(row.metadata))
    if (!parsed) continue
    if (!hasWatermark && since > 0 && (!parsed.startedAtMs || parsed.startedAtMs + 2000 < since)) continue
    entries.push({ idx: row.idx, stepType: Number.isInteger(row.step_type) ? row.step_type : null, ...parsed })
  }
  const model = includeModel ? readConversationModel(db) : null
  return { entries, model }
}

export function readAntigravitySessionUsage(env, sessionId, { since = 0, afterIdx = null, includeModel = true } = {}) {
  if (!sqlite?.DatabaseSync || typeof sessionId !== 'string' || !sessionId) return null
  const file = path.join(homeOf(env), 'conversations', `${sessionId}.db`)
  if (!fs.existsSync(file)) return null
  let db
  try {
    db = openReadOnlyDb(file)
    return readSessionUsageFromDb(db, { since, afterIdx, includeModel })
  } catch {
    return null
  } finally {
    try { db?.close() } catch {}
  }
}

function turnAfterIdx(thread) {
  const base = Number.isInteger(thread?.agyTurnBaseIdx) ? thread.agyTurnBaseIdx : null
  const settled = Number.isInteger(thread?.agySettledIdx) ? thread.agySettledIdx : null
  if (base === null && settled === null) return null
  return Math.max(base ?? -1, settled ?? -1)
}

const homeOf = (env) => path.join(env.HOME || os.homedir(), '.gemini', 'antigravity-cli')

// conversations/<id>.db steps: step_type (CortexStepType) and status (CortexStepStatus) as agy 1.5.21+ writes them.
const STEP_USER_INPUT = 14
const STEP_PLANNER_RESPONSE = 15
const STEP_RUN_COMMAND = 132
const STEP_STATUS_PENDING = 1
const STEP_STATUS_RUNNING = 2
const STEP_STATUS_DONE = 3
const STEP_STATUS_INVALID = 4
const STEP_STATUS_CANCELLED = 6
const STEP_STATUS_ERROR = 7
// Written while the model produces the step (8: its reply streaming, 9: a tool call being formed); never left behind.
const STEP_STATUS_GENERATING = 8
const STEP_STATUS_GENERATING_CALL = 9
const STEP_ERROR = 17 // "Agent execution terminated due to error." / retriable model/API error
const STEP_CHECKPOINT = 23 // Written by `/compact` or auto-compaction checkpoint (metadata reflects pre-compaction summary call).
// A sub-agent between steps with no write for this long is taken as stopped there.
const SUBAGENT_QUIET_MS = 180_000
const SCHEDULE_TIMER_GRACE_MS = 15_000
const compactedStepFloor = new Map()
const replayThreads = new Map()
const sessionEnvs = new Map()
function boundedSet(map, key, value, max = 64) {
  if (!key) return
  if (map.size >= max && !map.has(key)) map.delete(map.keys().next().value)
  map.set(key, value)
}
function recordCompactedFloor(file, idx) {
  if (!file || !Number.isInteger(idx)) return
  boundedSet(compactedStepFloor, file, idx, 256)
}

function readBreakdownTokensFromDb(db, { mcpServerNames = [] } = {}) {
  try {
    const rows = db.prepare('SELECT data FROM gen_metadata WHERE data IS NOT NULL ORDER BY idx DESC LIMIT 10').all()
    for (const row of rows) {
      if (!row?.data) continue
      const parsed = parseAntigravityContextBreakdown(Buffer.from(row.data), { mcpServerNames })
      if (parsed) {
        return Object.values(parsed.categories).reduce((sum, entry) => sum + (Number(entry?.tokens) || 0), 0)
      }
    }
  } catch {}
  return 0
}

function checkpointSummaryPayloadTokens(stepPayload) {
  if (!stepPayload) return 0
  try {
    const buf = Buffer.from(stepPayload)
    const f30 = protoPath(buf, 30)
    if (!f30) return 0
    const f5 = protoAll(f30, 5)[0]
    if (f5?.length) return Math.ceil(f5.toString('utf8').length / CHARS_PER_TOKEN)
    const f30Inner = protoAll(f30, 30)[0]
    if (f30Inner?.length) return Math.ceil(f30Inner.toString('utf8').length / CHARS_PER_TOKEN)
  } catch {}
  return 0
}

/**
 * Estimate pre-compaction and post-compaction context tokens around a `STEP_CHECKPOINT` (step_type=23) row.
 * `postUsed` is returned only when static breakdown (`gen_metadata`) or checkpoint summary payload (`f30.f5`/`f30.f30`)
 * is present, and is clamped strictly below `prevUsed` when static overhead chars/4 estimation slightly overshoots.
 */
function readCheckpointFromDb(db, checkpointIdx, { mcpServerNames = [] } = {}) {
  if (!Number.isInteger(checkpointIdx)) return null
  let prevUsed = null
  try {
    const prevRows = db.prepare('SELECT idx, metadata FROM steps WHERE idx < ? AND metadata IS NOT NULL ORDER BY idx DESC').all(checkpointIdx)
    for (const row of prevRows) {
      const parsed = parseAntigravityStepUsage(Buffer.from(row.metadata))
      if (!parsed) continue
      prevUsed = parsed.inputTokens + parsed.outputTokens
      break
    }
  } catch {}
  let ckRow = null
  try {
    ckRow = db.prepare('SELECT metadata, step_payload FROM steps WHERE idx = ?').get(checkpointIdx)
  } catch {
    try { ckRow = db.prepare('SELECT metadata FROM steps WHERE idx = ?').get(checkpointIdx) } catch {}
  }
  const ckUsage = ckRow?.metadata ? parseAntigravityStepUsage(Buffer.from(ckRow.metadata)) : null
  const ckSum = ckUsage ? ckUsage.inputTokens + ckUsage.outputTokens : null
  const bdSum = readBreakdownTokensFromDb(db, { mcpServerNames })
  const payloadSummaryTokens = checkpointSummaryPayloadTokens(ckRow?.step_payload)
  let postUsed = null
  if (bdSum > 0 || payloadSummaryTokens > 0) {
    const ckOutNet = ckUsage?.outputTokens ? Math.max(1, ckUsage.outputTokens - (ckUsage.reasoningOutputTokens || 0)) : 0
    const summaryTokens = ckOutNet || payloadSummaryTokens
    let est = bdSum + summaryTokens
    if (est > 0) {
      if (prevUsed !== null && prevUsed > 0 && est >= prevUsed) {
        est = summaryTokens > 0 && summaryTokens < prevUsed
          ? Math.max(summaryTokens, Math.floor(prevUsed * 0.9))
          : Math.max(1, prevUsed - 1)
      }
      postUsed = est
    }
  }
  return { checkpointIdx, prevUsed, ckSum, postUsed, ckUsage }
}

export function readLatestCheckpointInfo(env, sessionId, { mcpServerNames = [] } = {}) {
  if (!sqlite?.DatabaseSync || !env || typeof sessionId !== 'string' || !sessionId) return null
  const file = path.join(homeOf(env), 'conversations', `${sessionId}.db`)
  const stat = statDbFile(file)
  if (!stat) return null
  const mcpKey = mcpServerNames.length ? [...mcpServerNames].sort().join('\0') : ''
  const cacheKey = `${file}\0${stat.cacheKey}\0${mcpKey}`
  const cached = lruGet(checkpointInfoCache, cacheKey)
  if (cached !== undefined) return { ...cached }
  let db
  try {
    db = openReadOnlyDb(file)
    let checkpointIdx = null
    try {
      const row = db.prepare('SELECT MAX(idx) AS maxIdx FROM steps WHERE step_type = ?').get(STEP_CHECKPOINT)
      if (Number.isInteger(row?.maxIdx)) checkpointIdx = row.maxIdx
    } catch {}
    let lastUsageIdx = null
    let lastUsageUsed = null
    try {
      for (const row of db.prepare('SELECT idx, metadata FROM steps WHERE metadata IS NOT NULL ORDER BY idx DESC').all()) {
        const parsed = parseAntigravityStepUsage(Buffer.from(row.metadata))
        if (!parsed) continue
        lastUsageIdx = row.idx
        lastUsageUsed = parsed.inputTokens + parsed.outputTokens
        break
      }
    } catch {}
    if (Number.isInteger(checkpointIdx) && (lastUsageIdx === null || checkpointIdx >= lastUsageIdx)) {
      const info = readCheckpointFromDb(db, checkpointIdx, { mcpServerNames })
      const out = { ...info, atLatestCheckpoint: true, lastUsageUsed }
      lruSet(checkpointInfoCache, cacheKey, out)
      return { ...out }
    }
    const out = { checkpointIdx, prevUsed: lastUsageUsed, ckSum: null, postUsed: null, ckUsage: null, atLatestCheckpoint: false, lastUsageUsed }
    lruSet(checkpointInfoCache, cacheKey, out)
    return { ...out }
  } catch {
    return null
  } finally {
    try { db?.close() } catch {}
  }
}

function readAntigravityCheckpoints(env, sessionId) {
  if (!sqlite?.DatabaseSync || !env || typeof sessionId !== 'string' || !sessionId) return []
  const file = path.join(homeOf(env), 'conversations', `${sessionId}.db`)
  if (!fs.existsSync(file)) return []
  let db
  try {
    db = openReadOnlyDb(file)
    const rows = db.prepare('SELECT idx, step_type FROM steps ORDER BY idx ASC').all()
    const manual = []
    const all = []
    for (let i = 0; i < rows.length; i++) {
      if (Number(rows[i].step_type) !== STEP_CHECKPOINT) continue
      const info = readCheckpointFromDb(db, rows[i].idx)
      if (!info) continue
      all.push(info)
      if (i > 0 && Number(rows[i - 1].step_type) === STEP_USER_INPUT) manual.push(info)
    }
    return manual.length ? manual : all
  } catch {
    return []
  } finally {
    try { db?.close() } catch {}
  }
}

const COMPACT_USER_TEXT = /^\/compact(?:\s+[\s\S]*)?$/i

/**
 * Normalize cold-replayed `/compact` turns (`session/load` replays `/compact` as a lone `user_message_chunk` with no
 * reply or checkpoint event) into completed `contextCompaction` items, enriched with DB pre/post token estimates when available.
 */
export function normalizeAntigravityReplayedTurns(turns, { env = null, sessionId = null } = {}) {
  if (!Array.isArray(turns) || !turns.length) return turns
  const compactTurnIndices = []
  for (let i = 0; i < turns.length; i++) {
    const items = turns[i]?.items
    if (!Array.isArray(items) || items.length !== 1) continue
    const item = items[0]
    if (item?.type !== 'userMessage' || !Array.isArray(item.content) || !item.content.length) continue
    if (item.content.some((part) => part?.type !== 'text')) continue
    const text = item.content.map((part) => (typeof part.text === 'string' ? part.text : '')).join('').trim()
    if (COMPACT_USER_TEXT.test(text)) compactTurnIndices.push(i)
  }
  if (!compactTurnIndices.length) return turns
  const checkpoints = readAntigravityCheckpoints(env, sessionId)
  compactTurnIndices.forEach((turnIndex, order) => {
    const turn = turns[turnIndex]
    const ck = checkpoints[order] ?? null
    const preTokens = Number.isFinite(ck?.prevUsed) && ck.prevUsed > 0 ? ck.prevUsed : null
    const postTokens = Number.isFinite(ck?.postUsed) && ck.postUsed >= 0 && (preTokens === null || ck.postUsed < preTokens) ? ck.postUsed : null
    turn.items = [{
      type: 'contextCompaction',
      id: `compaction-${turn.id || `replay-${turnIndex + 1}`}`,
      ...(preTokens !== null ? { preTokens } : {}),
      ...(postTokens !== null ? { postTokens } : {}),
    }]
  })
  return turns
}

/** Last write time of a SQLite database: only count `-wal` when it exists and has bytes (opening readOnly creates a 0-byte WAL). */
export function dbTouchedMs(file) {
  let best = 0
  try { best = Math.max(best, fs.statSync(file).mtimeMs) } catch {}
  try {
    const wal = fs.statSync(`${file}-wal`)
    if (wal.size > 0) best = Math.max(best, wal.mtimeMs)
  } catch {}
  return best
}

function buildBackgroundStateResult(raw) {
  if (raw.fallbackOnly) {
    const fallback = { idle: raw.idle, running: raw.running, runningCommands: raw.runningCommands, runningWorkflows: 0, runningSchedules: 0 }
    Object.defineProperties(fallback, {
      lastIdx: { value: raw.lastIdx, enumerable: false },
      checkpointDone: { value: Boolean(raw.checkpointDone), enumerable: false },
    })
    return fallback
  }
  const result = {
    idle: raw.idle,
    running: raw.running,
    runningCommands: raw.runningCommands,
    runningWorkflows: raw.runningWorkflows,
    runningSchedules: raw.runningSchedules,
  }
  Object.defineProperties(result, {
    lastIdx: { value: raw.lastIdx, enumerable: false },
    checkpointDone: { value: Boolean(raw.checkpointDone), enumerable: false },
    runningCommandIds: { value: raw.runningCommandIds ? new Set(raw.runningCommandIds) : null, enumerable: false },
    runningWorkflowIds: { value: new Set(raw.runningWorkflowIds), enumerable: false },
    runningScheduleIds: { value: raw.runningScheduleIds ? new Set(raw.runningScheduleIds) : null, enumerable: false },
  })
  return result
}

/**
 * The conversation's root agent at rest while background tasks run: its last step is a finished model response and
 * backgroundable tool steps (run_command / run_workflow / schedule) are still RUNNING.
 * Returns { idle, running, runningCommands, runningWorkflows, runningSchedules }, or null when unreadable.
 */
export function antigravityBackgroundState(env, sessionId) {
  if (!sqlite?.DatabaseSync || typeof sessionId !== 'string' || !sessionId) return null
  const file = path.join(homeOf(env), 'conversations', `${sessionId}.db`)
  const stat = statDbFile(file)
  if (!stat) return null
  const cacheKey = `${file}\0${stat.cacheKey}`
  const cached = lruGet(backgroundStateCache, cacheKey)
  if (cached !== undefined) return buildBackgroundStateResult(cached)
  let db
  try {
    db = openReadOnlyDb(file)
    const last = db.prepare('SELECT idx, step_type, status FROM steps ORDER BY idx DESC LIMIT 1').get()
    const lastIdx = Number.isInteger(last?.idx) ? last.idx : null
    const idle = Boolean(last) && Number(last.step_type) === STEP_PLANNER_RESPONSE && Number(last.status) === STEP_STATUS_DONE
    const checkpointDone = Boolean(last) && Number(last.step_type) === STEP_CHECKPOINT && Number(last.status) === STEP_STATUS_DONE
    let rows
    try {
      rows = db.prepare('SELECT step_payload FROM steps WHERE step_type = ? AND status = ?').all(STEP_RUN_COMMAND, STEP_STATUS_RUNNING)
    } catch {
      const count = Number(db.prepare('SELECT COUNT(*) AS n FROM steps WHERE step_type = ? AND status = ?').get(STEP_RUN_COMMAND, STEP_STATUS_RUNNING)?.n ?? 0)
      const rawFallback = { fallbackOnly: true, idle, checkpointDone, running: count, runningCommands: count, lastIdx }
      lruSet(backgroundStateCache, cacheKey, rawFallback)
      return buildBackgroundStateResult(rawFallback)
    }
    let runningCommands = 0
    let runningWorkflows = 0
    let runningSchedules = 0
    const runningCommandIds = new Set()
    const runningWorkflowIds = new Set()
    const runningScheduleIds = new Set()
    let commandIdsComplete = true
    let scheduleIdsComplete = true
    for (const row of rows) {
      if (!row?.step_payload) {
        runningCommands++
        commandIdsComplete = false
        continue
      }
      const payload = Buffer.from(row.step_payload)
      const call = protoPath(payload, 5, 4)
      const callId = call ? protoText(call, 1) : null
      const toolName = call ? protoText(call, 2) : null
      if (toolName === 'run_command') {
        runningCommands++
        if (callId) runningCommandIds.add(callId)
        else commandIdsComplete = false
      } else if (toolName === 'run_workflow') {
        runningWorkflows++
        if (callId) runningWorkflowIds.add(callId)
      } else if (toolName === 'schedule') {
        runningSchedules++
        if (callId) runningScheduleIds.add(callId)
        else scheduleIdsComplete = false
      } else if (!toolName) {
        const raw = payload.toString('latin1')
        if (raw.includes('run_workflow')) {
          runningWorkflows++
          if (callId) runningWorkflowIds.add(callId)
        } else if (raw.includes('schedule')) {
          runningSchedules++
          if (callId) runningScheduleIds.add(callId)
          else scheduleIdsComplete = false
        } else {
          runningCommands++
          if (callId) runningCommandIds.add(callId)
          else commandIdsComplete = false
        }
      }
    }
    const running = runningCommands + runningWorkflows + runningSchedules
    const rawState = {
      fallbackOnly: false,
      idle,
      checkpointDone,
      running,
      runningCommands,
      runningWorkflows,
      runningSchedules,
      lastIdx,
      runningCommandIds: commandIdsComplete ? [...runningCommandIds] : null,
      runningWorkflowIds: [...runningWorkflowIds],
      runningScheduleIds: scheduleIdsComplete ? [...runningScheduleIds] : null,
    }
    lruSet(backgroundStateCache, cacheKey, rawState)
    return buildBackgroundStateResult(rawState)
  } catch {
    return null
  } finally {
    try { db?.close() } catch {}
  }
}

const CONVERSATION_ID_ALL = /"(?:conversationId|conversation_id|cascadeId|sessionId|threadId)":\s*"([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})"/gi
const UUID_ANY = /\b([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\b/gi
const ROSTER_BEFORE_UUID = /([a-z0-9][a-z0-9_-]{0,31})\s*(?:\(|:\s*)$/i
const NAME_FIELD = /"(?:name|role|Role|label|member)":\s*"([^"\n]{1,80})"/i
const IGNORED_SUBAGENT_LABELS = new Set(['swarm', 'invoke_subagent', 'add', 'id', 'uuid', 'subagent', 'agent', 'session', 'thread', 'conversation', 'conversationid', 'sessionid', 'threadid', 'cascadeid'])
const cleanSubagentLabel = (value) => {
  const s = cleanStr(value)
  return s && !IGNORED_SUBAGENT_LABELS.has(s.toLowerCase()) ? s : null
}

const isSwarmAdd = (name, args) => name === 'swarm' && cleanStr(args?.action ?? args?.Action)?.toLowerCase() === 'add'

function collectUuidsFromValue(value, out, depth = 0) {
  if (depth > 5 || value == null) return
  if (typeof value === 'string') {
    for (const match of value.matchAll(UUID_ANY)) out.add(match[1].toLowerCase())
    return
  }
  if (Array.isArray(value)) {
    for (const item of value) collectUuidsFromValue(item, out, depth + 1)
    return
  }
  if (typeof value === 'object') {
    for (const item of Object.values(value)) collectUuidsFromValue(item, out, depth + 1)
  }
}

function collectChildrenFromObject(value, exclude, out, seen, depth = 0) {
  if (depth > 6 || value == null || typeof value !== 'object') return
  if (Array.isArray(value)) {
    for (const item of value) collectChildrenFromObject(item, exclude, out, seen, depth + 1)
    return
  }
  const rawId = value.conversationId ?? value.conversation_id ?? value.cascadeId ?? value.sessionId ?? value.threadId ?? value.id
  if (typeof rawId === 'string') {
    const id = rawId.trim().toLowerCase()
    if (UUID.test(id) && !exclude.has(id) && !seen.has(id)) {
      seen.add(id)
      const label = cleanSubagentLabel(value.name ?? value.role ?? value.Role ?? value.label ?? value.member)
      out.push({ id, label })
    }
  }
  for (const child of Object.values(value)) {
    if (child && typeof child === 'object') collectChildrenFromObject(child, exclude, out, seen, depth + 1)
  }
}

function collectChildrenFromText(text, exclude, out, seen, { allowBare = false, convDir = null } = {}) {
  if (typeof text !== 'string' || !text) return
  const trimmed = text.trim()
  if ((trimmed.startsWith('{') && trimmed.endsWith('}')) || (trimmed.startsWith('[') && trimmed.endsWith(']'))) {
    try {
      const parsed = JSON.parse(trimmed)
      const before = out.length
      collectChildrenFromObject(parsed, exclude, out, seen)
      if (out.length > before) return
    } catch {}
  }
  const beforeKeyed = out.length
  for (const match of text.matchAll(CONVERSATION_ID_ALL)) {
    const id = match[1].toLowerCase()
    if (exclude.has(id) || seen.has(id)) continue
    seen.add(id)
    const start = Math.max(0, (match.index ?? 0) - 160)
    const end = Math.min(text.length, (match.index ?? 0) + match[0].length + 160)
    const snippet = text.slice(start, end)
    const label = cleanSubagentLabel(NAME_FIELD.exec(snippet)?.[1])
    out.push({ id, label })
  }
  if (out.length > beforeKeyed || !allowBare) return
  for (const match of text.matchAll(UUID_ANY)) {
    const id = match[1].toLowerCase()
    if (exclude.has(id) || seen.has(id)) continue
    if (convDir && !fs.existsSync(path.join(convDir, `${id}.db`))) continue
    seen.add(id)
    const idx = match.index ?? 0
    const before = text.slice(Math.max(0, idx - 64), idx)
    const label = cleanSubagentLabel(ROSTER_BEFORE_UUID.exec(before)?.[1])
    out.push({ id, label })
  }
}

function applyDefaultSubagentLabels(children, call) {
  if (!children.length) return children
  const name = antigravityToolName(call)
  const args = call?.rawInput && typeof call.rawInput === 'object' ? call.rawInput : {}
  const baseName = cleanStr(args.Role ?? args.name ?? args.title) ?? cleanStr(call?.item?.description) ?? null
  const swarmBase = name === 'swarm' ? cleanStr(args.name) : null
  const sharded = Boolean(swarmBase && (children.length > 1 || (Array.isArray(args.tasks) && args.tasks.length > 1) || Number(args.n) > 1))
  return children.map((entry, index) => ({
    id: entry.id,
    label: entry.label ?? (sharded ? `${swarmBase}-${index + 1}` : baseName),
  }))
}

function extractSubagentChildrenFromCall(sessionId, call) {
  const exclude = new Set()
  if (typeof sessionId === 'string' && sessionId) exclude.add(sessionId.toLowerCase())
  const toolCallId = typeof call?.toolCallId === 'string' ? call.toolCallId : null
  if (toolCallId) exclude.add(toolCallId.toLowerCase())
  if (call?.rawInput && typeof call.rawInput === 'object') collectUuidsFromValue(call.rawInput, exclude)
  const out = []
  const seen = new Set()
  for (const block of Array.isArray(call?.content) ? call.content : []) {
    const text = block?.content?.text ?? block?.text
    if (typeof text === 'string') collectChildrenFromText(text, exclude, out, seen, { allowBare: true })
  }
  if (!out.length && call?.rawOutput !== undefined && call?.rawOutput !== null) {
    if (typeof call.rawOutput === 'string') collectChildrenFromText(call.rawOutput, exclude, out, seen, { allowBare: true })
    else if (typeof call.rawOutput === 'object') collectChildrenFromObject(call.rawOutput, exclude, out, seen)
  }
  return applyDefaultSubagentLabels(out, call)
}

/**
 * The conversation(s) an invoke_subagent or swarm(action:'add') call created: checks call content/rawOutput first,
 * then falls back to the parent's conversations/<id>.db step payload for the call. Returns [{ id, label }, ...].
 */
export function antigravitySubagentChildren(env, sessionId, call) {
  const fromCall = extractSubagentChildrenFromCall(sessionId, call)
  if (fromCall.length) return fromCall
  const toolCallId = typeof call?.toolCallId === 'string' ? call.toolCallId : null
  if (!toolCallId || !sqlite?.DatabaseSync || typeof sessionId !== 'string' || !sessionId) return []
  const convDir = path.join(homeOf(env), 'conversations')
  const file = path.join(convDir, `${sessionId}.db`)
  if (!fs.existsSync(file)) return []
  const exclude = new Set([sessionId.toLowerCase(), toolCallId.toLowerCase()])
  if (call?.rawInput && typeof call.rawInput === 'object') collectUuidsFromValue(call.rawInput, exclude)
  let db
  try {
    db = openReadOnlyDb(file)
    const out = []
    const seen = new Set()
    for (const row of db.prepare('SELECT step_payload FROM steps WHERE step_payload IS NOT NULL ORDER BY idx').all()) {
      const payload = Buffer.from(row.step_payload).toString('latin1')
      if (!payload.includes(toolCallId)) continue
      collectChildrenFromText(payload, exclude, out, seen, { allowBare: true, convDir })
      if (out.length) return applyDefaultSubagentLabels(out, call)
    }
    return []
  } catch {
    return []
  } finally {
    try { db?.close() } catch {}
  }
}

/**
 * The conversation an invoke_subagent or swarm(action:'add') call created (agy 1.5.21: the call's result says
 * `Created the following subagent: "conversationId": "<id>", …`; ACP replays the call without its result, so the
 * parent's conversations/<id>.db step that holds the call is read too). The first id, or null.
 */
export function antigravitySubagentId(env, sessionId, call) {
  return antigravitySubagentChildren(env, sessionId, call)[0]?.id ?? null
}

/** The conversation a relayed call belongs to ("<conversation id>:<call id>"), when not `sessionId`'s own; else null. */
export function antigravityCallOwner(toolCallId, sessionId) {
  const match = /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}):./i.exec(String(toolCallId ?? ''))
  const owner = match?.[1]?.toLowerCase() ?? null
  return owner && owner !== String(sessionId ?? '').toLowerCase() ? owner : null
}

function readRawSubagentDbState(db, touchedMs) {
  const last = db.prepare('SELECT idx, step_type, status FROM steps ORDER BY idx DESC LIMIT 1').get()
  if (!last) {
    return {
      hasLast: false,
      last: null,
      type: null,
      status: null,
      touchedMs,
      execStop: null,
      hasWorkflowFinish: false,
      isRetriableError: false,
      hasActiveSteps: false,
      isFinishStep: false,
    }
  }
  const [type, status] = [Number(last.step_type), Number(last.status)]
  const execStop = executorStopState(db, last)
  const hasWorkflowFinish = execStop === 'completed' || hasExecutorWorkflowFinish(db)
  const isRetriableError = type === STEP_ERROR ? retriableErrorStep(db, last) : false
  const hasActiveSteps = Number(
    db.prepare('SELECT COUNT(*) AS n FROM steps WHERE status IN (?, ?, ?, ?)').get(
      STEP_STATUS_PENDING,
      STEP_STATUS_RUNNING,
      STEP_STATUS_GENERATING,
      STEP_STATUS_GENERATING_CALL,
    )?.n ?? 0,
  ) > 0
  const isFinishStep = finishStep(db, last)
  return {
    hasLast: true,
    last: { idx: last.idx, step_type: type, status },
    type,
    status,
    touchedMs,
    execStop,
    hasWorkflowFinish,
    isRetriableError,
    hasActiveSteps,
    isFinishStep,
  }
}

function computeSubagentState(raw, { now = Date.now(), quietMs = SUBAGENT_QUIET_MS, staleMs = null, settled = false, workflow = false } = {}) {
  if (!raw.hasLast) return settled ? 'completed' : 'running'
  // A workflow agent whose conversation already recorded EXECUTOR_STOP_FINISH has delivered its result to the runner;
  // late background-task notifications arriving afterward must never demote it back to running/stalled/errored.
  if (workflow && raw.hasWorkflowFinish) return 'completed'
  const { type, status, touchedMs, execStop, isRetriableError, hasActiveSteps, isFinishStep } = raw
  const liveWorkflow = workflow && !settled && !Number.isFinite(staleMs)
  const quietWindow = Number.isFinite(staleMs) ? Math.min(quietMs, staleMs) : quietMs
  if (execStop === 'interrupted' || execStop === 'errored') return execStop
  // Terminal error step wins over any earlier uncollected RUNNING/PENDING step; when settled, even a retriable error will not retry.
  if (type === STEP_ERROR) {
    return !settled && isRetriableError && (liveWorkflow || now - touchedMs < quietWindow) ? 'running' : 'errored'
  }
  // A step still pending, running or being generated: at work. staleMs: no process of ours can be running it (the
  // agy that ran it is gone), so a conversation left that way and quiet for that long was cut off.
  if (hasActiveSteps) {
    return Number.isFinite(staleMs) && now - touchedMs >= staleMs ? 'interrupted' : 'running'
  }
  if (status === STEP_STATUS_CANCELLED) return 'interrupted'
  if (execStop === 'completed') return 'completed'
  if (type === STEP_PLANNER_RESPONSE && status === STEP_STATUS_DONE) return 'completed'
  if (status === STEP_STATUS_ERROR || status === STEP_STATUS_INVALID) {
    if (!settled && (liveWorkflow || now - touchedMs < quietWindow)) return 'running'
    if (type === STEP_PLANNER_RESPONSE) return 'errored'
  }
  // A workflow agent ends on its `finish` call (the result its schema asks for), not on a model reply.
  if (isFinishStep) return 'completed'
  // Between steps (a message just received, a tool or checkpoint just done, the model's reply not begun): a live workflow
  // agent stays at work until `finish` or a terminal stop; standalone sub-agents time out after quietWindow.
  return !settled && (liveWorkflow || now - touchedMs < quietWindow) ? 'running' : 'completed'
}

/**
 * A sub-agent's conversation state from its steps: 'running', 'completed' (its last step a finished model response, or
 * quiet between steps), 'errored' (agy's error step 17) or 'interrupted' (cancelled); null when unreadable.
 */
export function antigravitySubagentState(env, conversationId, { now = Date.now(), quietMs = SUBAGENT_QUIET_MS, staleMs = null, settled = false, workflow = false } = {}) {
  if (!sqlite?.DatabaseSync || typeof conversationId !== 'string' || !conversationId) return null
  const file = path.join(homeOf(env), 'conversations', `${conversationId}.db`)
  // Sample stat/mtime BEFORE opening SQLite (opening a WAL-mode DB readOnly can create a 0-byte -wal file with fresh mtime).
  const stat = statDbFile(file)
  if (!stat) return null
  const cacheKey = `${file}\0${stat.cacheKey}`
  let raw = lruGet(subagentRawStateCache, cacheKey)
  if (!raw) {
    let db
    try {
      db = openReadOnlyDb(file)
      raw = readRawSubagentDbState(db, stat.touchedMs)
      lruSet(subagentRawStateCache, cacheKey, raw)
    } catch {
      return null
    } finally {
      try { db?.close() } catch {}
    }
  }
  return computeSubagentState(raw, { now, quietMs, staleMs, settled, workflow })
}

/**
 * run_workflow's own record of its agents (agy 1.5.21): the root conversation's step for the call (steps.step_payload:
 * f5.f4 = {1: call id, 2: tool name}) shows the run as f140.f2.f3, its f10 blocks in order: a phase's heading
 * (f1 "### <phase>") and after it blocks of that phase's agents, f4 one per agent {1: its conversation id, 2: its label
 * (the role, else its prompt cut), 3: its type}; agents before any heading are in no phase. agy writes an agent there when it starts it, so it is there before the agent's first call.
 * Map of call id → { status (the step's), groups: [{ title, agents: [{ id, label }] }] }; null when unreadable.
 */
function parseErrorDetails(raw) {
  if (raw == null) return null
  if (typeof raw === 'string') return cleanStr(raw)?.slice(0, 300) ?? null
  if (!(raw instanceof Uint8Array) && !Buffer.isBuffer(raw)) return null
  const buf = Buffer.from(raw)
  if (!buf.length) return null
  const text = protoText(buf, 2) ?? protoText(buf, 3) ?? protoText(buf, 1)
  if (text) return text.slice(0, 300)
  if (!buf.includes(0)) {
    const plain = buf.toString('utf8').trim()
    if (plain && !plain.includes('\uFFFD')) return plain.slice(0, 300)
  }
  return null
}

export function readAntigravityWorkflows(env, sessionId) {
  if (!sqlite?.DatabaseSync || typeof sessionId !== 'string' || !sessionId) return null
  const file = path.join(homeOf(env), 'conversations', `${sessionId}.db`)
  const stat = statDbFile(file)
  if (!stat) return null
  const cacheKey = `${file}\0${stat.cacheKey}`
  const cached = lruGet(workflowsDbCache, cacheKey)
  if (cached !== undefined) return new Map(cached)
  let db
  try {
    db = openReadOnlyDb(file)
    const out = new Map()
    let rows
    try {
      rows = db.prepare('SELECT status, step_payload, error_details FROM steps WHERE step_type = ? AND step_payload IS NOT NULL ORDER BY idx').all(STEP_RUN_COMMAND)
    } catch {
      rows = db.prepare('SELECT status, step_payload FROM steps WHERE step_type = ? AND step_payload IS NOT NULL ORDER BY idx').all(STEP_RUN_COMMAND)
    }
    for (const row of rows) {
      const payload = Buffer.from(row.step_payload)
      if (!payload.includes(RUN_WORKFLOW_NAME)) continue
      const call = protoPath(payload, 5, 4)
      if (!call || protoText(call, 2) !== 'run_workflow') continue
      const callId = protoText(call, 1)
      if (!callId) continue
      const view = protoPath(payload, 140, 2, 3)
      // A phase's heading is a block of its own; the agents' blocks after it are that phase's (none before any heading).
      const groups = []
      let title = null
      for (const group of protoAll(view, 10)) {
        const heading = protoText(group, 1) ?? ''
        if (heading.startsWith('#')) { title = heading.replace(/^#+\s*/, '').trim() || null; if (title) groups.push({ title, agents: [] }) }
        const agents = protoAll(group, 4)
          .map((agent) => {
            const id = protoText(agent, 1)?.toLowerCase() ?? ''
            const label = protoText(agent, 2)
            const meta = protoText(agent, 3) ?? ''
            const runnerState = /^Running(?:\s*·|$)/i.test(meta) ? 'running' : null
            return { id, label, ...(runnerState ? { runnerState } : {}) }
          })
          .filter((agent) => UUID.test(agent.id))
        if (!agents.length) continue
        const last = groups.at(-1)
        if (last && last.title === title) last.agents.push(...agents)
        else groups.push({ title, agents })
      }
      const error = parseErrorDetails(row.error_details)
      out.set(callId, { status: Number(row.status), groups, ...(error ? { error } : {}) })
    }
    lruSet(workflowsDbCache, cacheKey, out)
    return new Map(out)
  } catch {
    return null
  } finally {
    try { db?.close() } catch {}
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const RUN_WORKFLOW_NAME = Buffer.from('run_workflow')
// The call name field (f2, 6 bytes) of a `finish` call.
const FINISH_CALL = Buffer.from([0x12, 0x06, ...Buffer.from('finish')])
const RETRIABLE_API_ERROR = /API error \(attempt \d+\)/i
const RETRIABLE_MODEL_OUTPUT = /Model produced invalid output\./i
const TERMINAL_ERROR_TEXT = /Agent execution terminated due to error\./i
const protoVarint = (buf, field) => {
  const entry = (buf ? parseProtoFields(buf) ?? [] : []).find((item) => item.field === field && item.wire === 0)
  return entry ? entry.value : null
}
/** A transient retryable error step (agy auto-retries API errors and invalid/empty model output steps). */
function retriableErrorStep(db, step) {
  if (Number(step?.step_type) !== STEP_ERROR) return false
  try {
    const payload = db.prepare('SELECT step_payload FROM steps WHERE idx = ?').get(step.idx)?.step_payload
    if (!payload) return false
    const buf = Buffer.from(payload)
    const f24 = protoPath(buf, 24)
    if (f24) {
      if (protoVarint(f24, 5) === 1) return false
      const f3 = protoPath(f24, 3)
      const headline = f3 ? protoText(f3, 1) : null
      if (headline && TERMINAL_ERROR_TEXT.test(headline)) return false
      if (protoVarint(f24, 4) === 1) return true
      const detail = f3 ? protoText(f3, 2) : null
      if ((headline && RETRIABLE_MODEL_OUTPUT.test(headline)) || (detail && RETRIABLE_API_ERROR.test(detail))) return true
    }
    const text = buf.toString('latin1')
    if (TERMINAL_ERROR_TEXT.test(text)) return false
    return RETRIABLE_API_ERROR.test(text) || RETRIABLE_MODEL_OUTPUT.test(text)
  } catch { return false }
}
const EXECUTOR_STOP_ERROR = 1
const EXECUTOR_STOP_CANCELLED = 2
const EXECUTOR_STOP_FINISH = 8
/**
 * agy's executor_metadata row written when a turn terminates: f1 = stop enum (1: error, 2: cancelled, 4: normal reply,
 * 8: workflow `finish`, 9: `/compact`), f3 = last step idx of that turn. Distinguishes a workflow child cancelled mid-run
 * (e.g. by Python asyncio.gather while its last step was DONE) from a live child waiting > SUBAGENT_QUIET_MS on CHECKPOINT
 * or slow model thinking (0 rows, or steps written past the prior turn's endIdx).
 */
function executorStopState(db, last) {
  if (!last) return null
  const lastIdx = Number(last.idx)
  const lastType = Number(last.step_type)
  try {
    const row = db.prepare('SELECT data FROM executor_metadata ORDER BY idx DESC LIMIT 1').get()
    if (!row?.data) return null
    const buf = Buffer.from(row.data)
    const code = protoVarint(buf, 1)
    const endIdx = protoVarint(buf, 3)
    if (Number.isInteger(endIdx) && Number.isInteger(lastIdx) && lastIdx > endIdx) {
      if (!(code === EXECUTOR_STOP_ERROR && lastIdx === endIdx + 1 && lastType === STEP_ERROR)) return null
    }
    if (code === EXECUTOR_STOP_FINISH) return 'completed'
    if (code === EXECUTOR_STOP_CANCELLED) return 'interrupted'
    if (code === EXECUTOR_STOP_ERROR) return 'errored'
    return null
  } catch {
    return null
  }
}
/**
 * Whether this conversation already recorded a workflow `finish` stop (`EXECUTOR_STOP_FINISH`) in `executor_metadata`.
 * After `finish`, a lingering background task can still deliver a system notification and trigger a stray normal reply
 * (`code = 4`), overwriting the latest `executor_metadata` row even though the workflow agent already completed.
 */
function hasExecutorWorkflowFinish(db) {
  try {
    const rows = db.prepare('SELECT data FROM executor_metadata ORDER BY idx DESC').all()
    for (const row of rows) {
      if (!row?.data) continue
      const buf = Buffer.from(row.data)
      if (protoVarint(buf, 1) === EXECUTOR_STOP_FINISH) return true
    }
    return false
  } catch {
    return false
  }
}
/** A finished `finish` call step (a workflow agent's last). */
function finishStep(db, step) {
  if (Number(step?.step_type) !== STEP_RUN_COMMAND || Number(step.status) !== STEP_STATUS_DONE) return false
  try {
    const payload = db.prepare('SELECT step_payload FROM steps WHERE idx = ?').get(step.idx)?.step_payload
    return Boolean(payload) && Buffer.from(payload).includes(FINISH_CALL)
  } catch { return false }
}
const protoAll = (buf, field) => (buf ? parseProtoFields(buf) ?? [] : []).filter((entry) => entry.field === field && entry.wire === 2).map((entry) => entry.value)
function protoPath(buf, ...fields) {
  let current = buf
  for (const field of fields) { current = protoAll(current, field)[0]; if (!current) return null }
  return current
}
function protoText(buf, field) {
  const value = protoAll(buf, field)[0]
  const text = value ? value.toString('utf8').trim() : ''
  return text && !text.includes('�') ? text : null
}

/** A workflow agent's own conversation: { state (antigravitySubagentState), tokens, toolCalls, activeTools, startedAt, lastAt }, or null before agy wrote it. */
export function antigravityAgentFacts(env, conversationId, { now = Date.now(), staleMs = null, settled = false, workflow = false } = {}) {
  if (!sqlite?.DatabaseSync || typeof conversationId !== 'string' || !conversationId) return null
  const file = path.join(homeOf(env), 'conversations', `${conversationId}.db`)
  // Sample stat/mtime BEFORE opening any DatabaseSync handle so a freshly created 0-byte -wal file cannot poison it.
  const stat = statDbFile(file)
  if (!stat) return null
  const cacheKey = `${file}\0${stat.cacheKey}`
  let raw = lruGet(agentFactsRawCache, cacheKey)
  if (!raw) {
    let db
    try {
      db = openReadOnlyDb(file)
      const rawState = lruGet(subagentRawStateCache, cacheKey) ?? readRawSubagentDbState(db, stat.touchedMs)
      lruSet(subagentRawStateCache, cacheKey, rawState)
      let entries = []
      try { entries = readSessionUsageFromDb(db, { includeModel: false })?.entries ?? [] } catch {}
      let toolCalls = 0
      let activeTools = 0
      let endedWorkflow = false
      let endedRegular = false
      try {
        toolCalls = Number(db.prepare('SELECT COUNT(*) AS n FROM steps WHERE step_type = ?').get(STEP_RUN_COMMAND)?.n ?? 0)
        activeTools = Number(db.prepare('SELECT COUNT(*) AS n FROM steps WHERE step_type = ? AND status IN (?, ?)').get(STEP_RUN_COMMAND, STEP_STATUS_PENDING, STEP_STATUS_RUNNING)?.n ?? 0)
        const last = rawState.last
        // Its end: workflow agents only finish on their `finish` call (an intermediate planner response before a tool call
        // is not terminal); regular sub-agents end on either a finished planner response or `finish`. While a workflow is live
        // (!settled && !Number.isFinite(staleMs)), never expire a non-terminal workflow child via SUBAGENT_QUIET_MS (e.g. a
        // 4.5-minute auto-compaction CHECKPOINT or slow model response), which would flap Running -> Failed -> Running.
        const isDone = Boolean(last) && Number(last.status) === STEP_STATUS_DONE
        endedWorkflow = (isDone && (rawState.isFinishStep || rawState.execStop === 'completed')) || Boolean(rawState.hasWorkflowFinish)
        endedRegular = isDone && (Number(last.step_type) === STEP_PLANNER_RESPONSE || rawState.isFinishStep)
      } catch {}
      const times = entries.flatMap((entry) => [entry.startedAtMs, entry.completedAtMs]).filter(Number.isFinite)
      const stepsEnd = times.length ? Math.max(...times) : null
      const startedAt = times.length ? Math.min(...times) : null
      const tokens = entries.reduce((sum, entry) => sum + (Number(entry.inputTokens) || 0) + (Number(entry.outputTokens) || 0), 0)
      raw = { rawState, tokens, toolCalls, activeTools, startedAt, stepsEnd, endedWorkflow, endedRegular }
      lruSet(agentFactsRawCache, cacheKey, raw)
    } catch {
      return null
    } finally {
      try { db?.close() } catch {}
    }
  }
  const state = computeSubagentState(raw.rawState, { now, ...(staleMs !== null ? { staleMs } : {}), settled, workflow })
  if (!state) return null
  const touchedMs = raw.rawState.touchedMs
  const ended = workflow ? raw.endedWorkflow : raw.endedRegular
  const keepRunning = !settled && !Number.isFinite(staleMs) && (workflow || now - touchedMs < SUBAGENT_QUIET_MS)
  const effectiveState = state === 'completed' && !ended
    ? (keepRunning ? 'running' : workflow ? 'interrupted' : state)
    : state
  return {
    state: effectiveState,
    tokens: raw.tokens,
    toolCalls: raw.toolCalls,
    activeTools: effectiveState === 'running' ? raw.activeTools : 0,
    startedAt: raw.startedAt,
    lastAt: effectiveState === 'running' ? touchedMs || raw.stepsEnd : raw.stepsEnd ?? (touchedMs || null),
  }
}

const AGENT_STATE = { running: 'progress', completed: 'done', errored: 'error', interrupted: 'error' }
/** A run's agents still going when it ended without completing: cut off there with durationMs filled in. */
const cutAgents = (progress, error, time = Date.now()) => (progress ?? []).map((entry) => (
  entry.type === 'workflow_agent' && (entry.state === 'progress' || entry.state === 'start')
    ? { ...entry, state: 'error', error, ...(Number.isFinite(entry.startedAt) ? { durationMs: Math.max(0, time - entry.startedAt) } : {}) }
    : entry
))

/**
 * A run_workflow run with its agents from agy's record (readAntigravityWorkflows) and each agent's conversation
 * (facts(id): antigravityAgentFacts): phases by title, agents as workflow_agent entries.
 * Returns undefined when run is still running and `found === undefined` (missing from the DB record), so the caller
 * can settle it as lost; returns the same run when nothing changed.
 */
export function antigravityWorkflowFromProgress(run, found, facts, { time = Date.now() } = {}) {
  if (!run) return run
  if (!found) return found === undefined && run.status === 'running' ? undefined : run
  const isErrorStatus = found.status === STEP_STATUS_ERROR || found.status === STEP_STATUS_INVALID
  const stepDone = run.status === 'running' && (found.status === STEP_STATUS_DONE || found.status === STEP_STATUS_CANCELLED || isErrorStatus)
  if (!found.groups?.length && !stepDone) return run
  const progress = (run.workflowProgress ?? []).map((entry) => ({ ...entry }))
  const phaseCount = () => progress.filter((entry) => entry.type === 'workflow_phase').length
  const agentCount = () => progress.filter((entry) => entry.type === 'workflow_agent').length
  const seen = new Set()
  const runtimePhases = []
  const origPhaseIndex = new Map()
  for (const entry of progress) {
    if (entry.type === 'workflow_phase') origPhaseIndex.set(entry, entry.index)
  }
  const wfRunning = found.status === STEP_STATUS_RUNNING
  const resolvedRunId = run.runId ?? run.callId ?? run.id ?? null
  for (const group of found.groups ?? []) {
    let phase = null
    if (group.title) {
      phase = progress.find((entry) => entry.type === 'workflow_phase' && entry.title === group.title && !seen.has(entry))
      if (!phase) { phase = { type: 'workflow_phase', index: phaseCount(), title: group.title }; progress.push(phase) }
      seen.add(phase)
      runtimePhases.push(phase)
    }
    for (const { id, label, runnerState } of group.agents) {
      const prevAgent = (run.workflowProgress ?? []).find((entry) => entry.type === 'workflow_agent' && entry.id === id) ?? null
      let agent = progress.find((entry) => entry.type === 'workflow_agent' && entry.id === id)
      if (!agent) {
        agent = {
          type: 'workflow_agent',
          index: agentCount() + 1,
          id,
          label: label ?? 'Agent',
          state: wfRunning && runnerState === 'running' ? 'progress' : 'start',
          childId: id,
          ...(wfRunning && runnerState === 'running' ? { startedAt: time, lastProgressAt: time } : {}),
          ...(phase ? { phaseIndex: phase.index, phaseTitle: phase.title } : {}),
        }
        progress.push(agent)
      }
      // agy may list an agent before its phase's heading: it joins the phase once that is there.
      if (phase && agent.phaseIndex === undefined) Object.assign(agent, { phaseIndex: phase.index, phaseTitle: phase.title })
      if (agent.state === 'skipped') continue
      if (!wfRunning && !stepDone && (agent.state === 'done' || agent.state === 'error')) continue
      const fact = facts?.(id)
      if (!fact) {
        if (wfRunning && runnerState === 'running' && agent.state === 'start') {
          agent.state = 'progress'
          agent.startedAt ??= time
          agent.lastProgressAt ??= time
        }
        continue
      }
      // While agy's own workflow step is still RUNNING and lists this agent as "Running · <type>", the runner has not
      // collected its finish result yet (or is hung collecting it): keep it in progress with activeTools=0 and static
      // lastProgressAt so the UI matches agy's count and surfaces Stalled after 90s instead of falsely reporting done.
      const runnerRunning = wfRunning && runnerState === 'running'
      const nextState = runnerRunning && fact.state === 'completed' ? 'progress' : (AGENT_STATE[fact.state] ?? agent.state)
      const prevTokens = agent.tokens ?? 0
      const nextTokens = Number.isFinite(fact.tokens) && fact.tokens > 0 ? fact.tokens : prevTokens
      const prevToolCalls = agent.toolCalls
      const nextToolCalls = Number.isFinite(fact.toolCalls) ? fact.toolCalls : prevToolCalls
      if ((agent.state === 'done' && nextState === 'done') || (agent.state === 'error' && nextState === 'error')) {
        if (nextTokens === prevTokens && nextToolCalls === prevToolCalls) continue
      }
      if (Number.isFinite(fact.tokens) && fact.tokens > 0) agent.tokens = fact.tokens
      if (Number.isFinite(fact.toolCalls)) agent.toolCalls = fact.toolCalls
      agent.state = nextState
      if (agent.state === 'error') {
        agent.error = fact.state === 'interrupted' ? 'Stopped before completion' : 'Agent failed'
        if (Number.isFinite(fact.startedAt)) agent.startedAt = Math.min(agent.startedAt ?? fact.startedAt, fact.startedAt)
        agent.startedAt ??= time
        agent.durationMs = Math.max(0, (fact.lastAt ?? time) - agent.startedAt)
        delete agent.activeTools
      } else if (agent.state === 'done') {
        delete agent.error
        if (Number.isFinite(fact.startedAt)) agent.startedAt = Math.min(agent.startedAt ?? fact.startedAt, fact.startedAt)
        agent.startedAt ??= time
        agent.durationMs = Math.max(0, (fact.lastAt ?? time) - agent.startedAt)
        delete agent.activeTools
      } else {
        delete agent.error
        delete agent.durationMs
        if (Number.isFinite(fact.activeTools)) agent.activeTools = fact.activeTools
      }
      const unchangedFromPrev = Boolean(prevAgent)
        && run.runId === resolvedRunId
        && agent.state === prevAgent.state
        && agent.phaseIndex === prevAgent.phaseIndex
        && agent.phaseTitle === prevAgent.phaseTitle
        && agent.tokens === prevAgent.tokens
        && agent.toolCalls === prevAgent.toolCalls
        && agent.activeTools === prevAgent.activeTools
        && agent.error === prevAgent.error
      if (!unchangedFromPrev) {
        if (Number.isFinite(fact.startedAt)) agent.startedAt = Math.min(agent.startedAt ?? fact.startedAt, fact.startedAt)
        agent.startedAt ??= time
      }
      if (Number.isFinite(fact.lastAt)) {
        if (!unchangedFromPrev || !Number.isFinite(prevAgent?.lastProgressAt) || fact.lastAt - (prevAgent?.lastProgressAt ?? 0) >= 15_000) {
          agent.lastProgressAt = fact.lastAt
        }
      } else if (agent.state === 'progress' && !Number.isFinite(agent.lastProgressAt)) {
        agent.lastProgressAt = time
      }
    }
  }
  // Keep runtime phases in actual execution order ahead of unstarted static pre-parsed phases (so dynamic f-string
  // phases never get pushed after upcoming static phases and hide "Up next: ..."), while leaving earlier skipped
  // static branches ahead of their matched successors.
  if (runtimePhases.length) {
    const allPhases = progress.filter((entry) => entry.type === 'workflow_phase')
    const phaseHasAgents = new Set(progress.filter((entry) => entry.type === 'workflow_agent' && entry.phaseIndex !== undefined).map((entry) => entry.phaseIndex))
    let maxMatchedOrigIdx = -1
    for (const p of runtimePhases) {
      const idx = origPhaseIndex.get(p)
      if (Number.isInteger(idx) && idx > maxMatchedOrigIdx) maxMatchedOrigIdx = idx
    }
    const unseenEarlier = []
    const unseenUpcoming = []
    for (const p of allPhases) {
      if (seen.has(p)) continue
      const orig = origPhaseIndex.get(p)
      if (phaseHasAgents.has(p.index) || (Number.isInteger(orig) && orig < maxMatchedOrigIdx)) unseenEarlier.push(p)
      else unseenUpcoming.push(p)
    }
    const orderedPhases = [...unseenEarlier, ...runtimePhases, ...unseenUpcoming]
    const indexMap = new Map()
    orderedPhases.forEach((p, nextIdx) => {
      indexMap.set(p.index, nextIdx)
      p.index = nextIdx
    })
    for (const entry of progress) {
      if (entry.type === 'workflow_agent' && entry.phaseIndex !== undefined && indexMap.has(entry.phaseIndex)) {
        entry.phaseIndex = indexMap.get(entry.phaseIndex)
      }
    }
  }
  if (stepDone) {
    const nextStatus = found.status === STEP_STATUS_CANCELLED ? 'stopped' : isErrorStatus ? 'failed' : 'completed'
    for (const entry of progress) {
      if (entry.type !== 'workflow_agent' || (entry.state !== 'progress' && entry.state !== 'start')) continue
      if (nextStatus === 'completed') entry.state = 'done'
      else {
        entry.state = 'error'
        entry.error = nextStatus === 'stopped' ? 'Stopped before completion' : 'Workflow ended before completion'
      }
      delete entry.activeTools
      if (Number.isFinite(entry.startedAt) && !Number.isFinite(entry.durationMs)) entry.durationMs = Math.max(0, time - entry.startedAt)
    }
    const tokens = progress.reduce((sum, entry) => sum + (entry.type === 'workflow_agent' ? entry.tokens || 0 : 0), 0)
    const summaryPatch = nextStatus === 'stopped'
      ? { summary: run.summary ?? 'Stopped' }
      : nextStatus === 'failed'
        ? { summary: cleanStr(found.error)?.slice(0, 300) ?? run.summary ?? 'Workflow failed' }
        : {}
    return {
      ...run,
      runId: resolvedRunId,
      status: nextStatus,
      completedAt: time,
      durationMs: Number.isFinite(run.startedAt) ? Math.max(0, time - run.startedAt) : undefined,
      ...summaryPatch,
      sequence: (run.sequence ?? 0) + 1,
      workflowProgress: progress,
      usage: { totalTokens: tokens || run.usage?.totalTokens || 0 },
    }
  }
  const before = JSON.stringify(run.workflowProgress ?? [])
  if (JSON.stringify(progress) === before && run.runId === resolvedRunId) return run
  const tokens = progress.reduce((sum, entry) => sum + (entry.type === 'workflow_agent' ? entry.tokens || 0 : 0), 0)
  return { ...run, runId: resolvedRunId, sequence: (run.sequence ?? 0) + 1, workflowProgress: progress, usage: { totalTokens: tokens || run.usage?.totalTokens || 0 } }
}

/** The conversation ids of a session's run_workflow agents (relayed calls of these belong to their workflow card). */
export function antigravityWorkflowAgentIds(env, sessionId) {
  const ids = new Set()
  for (const found of readAntigravityWorkflows(env, sessionId)?.values() ?? []) for (const group of found.groups) for (const agent of group.agents) ids.add(agent.id)
  return ids
}

const SUBAGENT_LAUNCH_HINT = /invoke_subagent|swarm|Created the following subagent/i
const MAX_DESCENDANT_CASCADE = 10_000
const CONV_DB_SUFFIXES = ['.db', '.db-wal', '.db-shm', '.db-journal']

function collectDbSubagentChildIds(convDir, sessionId, out) {
  const file = path.join(convDir, `${sessionId}.db`)
  if (!fs.existsSync(file) || !sqlite?.DatabaseSync) return
  let db
  try {
    db = openReadOnlyDb(file)
    const rows = db.prepare('SELECT step_payload FROM steps WHERE step_payload IS NOT NULL ORDER BY idx').all()
    const exclude = new Set([sessionId])
    const found = []
    const seen = new Set()
    for (const row of rows) {
      const buf = Buffer.from(row.step_payload)
      const payload = buf.toString('latin1')
      if (!SUBAGENT_LAUNCH_HINT.test(payload)) continue
      const callName = protoText(protoPath(buf, 5, 4), 2)
      const isSubagentCall = callName === 'invoke_subagent' || callName === 'swarm'
      const allowBare = isSubagentCall || /Created the following subagent/i.test(payload)
      collectChildrenFromText(payload, exclude, found, seen, { allowBare, convDir })
    }
    for (const entry of found) out.add(entry.id)
  } catch {} finally {
    try { db?.close() } catch {}
  }
}

/**
 * All descendant conversation ids (run_workflow agents, invoke_subagent/swarm children, conversation_summaries
 * parent_conversation_id links, and caller-supplied extraChildIds) belonging to `rootId`, walked recursively with
 * a cycle guard. Every returned id is a lowercase UUID distinct from `rootId`.
 */
export function collectAntigravityDescendantIds(env, rootId, extraChildIds = []) {
  const home = homeOf(env)
  const convDir = path.join(home, 'conversations')
  const normRoot = typeof rootId === 'string' ? rootId.trim().toLowerCase() : ''
  const rootValid = UUID.test(normRoot)
  const visited = new Set(rootValid ? [normRoot] : [])
  const queue = []
  const descendants = new Set()
  const enqueue = (raw) => {
    const id = typeof raw === 'string' ? raw.trim().toLowerCase() : ''
    if (!UUID.test(id) || visited.has(id) || descendants.size >= MAX_DESCENDANT_CASCADE) return
    visited.add(id)
    descendants.add(id)
    queue.push(id)
  }
  if (rootValid) queue.push(normRoot)
  for (const extra of Array.isArray(extraChildIds) ? extraChildIds : []) enqueue(extra)
  let summaryDb = null
  let summaryStmt = null
  const summaryFile = path.join(home, 'conversation_summaries.db')
  if (sqlite?.DatabaseSync && fs.existsSync(summaryFile)) {
    try {
      summaryDb = openReadOnlyDb(summaryFile)
      summaryStmt = summaryDb.prepare('SELECT conversation_id FROM conversation_summaries WHERE LOWER(parent_conversation_id) = ?')
    } catch {
      try { summaryDb?.close() } catch {}
      summaryDb = null
      summaryStmt = null
    }
  }
  try {
    while (queue.length && descendants.size < MAX_DESCENDANT_CASCADE) {
      const current = queue.shift()
      const found = new Set()
      for (const id of antigravityWorkflowAgentIds(env, current)) found.add(id)
      collectDbSubagentChildIds(convDir, current, found)
      if (summaryStmt) {
        try {
          for (const row of summaryStmt.all(current)) {
            if (typeof row?.conversation_id === 'string') found.add(row.conversation_id.trim().toLowerCase())
          }
        } catch {}
      }
      for (const id of found) enqueue(id)
    }
  } finally {
    try { summaryDb?.close() } catch {}
  }
  return [...descendants]
}

function removeExactChildPath(parentDir, childName, recursive = false) {
  const resolvedParent = path.resolve(parentDir)
  const target = path.resolve(resolvedParent, childName)
  if (path.dirname(target) !== resolvedParent) return false
  try {
    fs.lstatSync(target)
  } catch (error) {
    if (error?.code === 'ENOENT') return false
    return false
  }
  try {
    fs.rmSync(target, { recursive, force: true })
    return true
  } catch {
    return false
  }
}

/**
 * Deletes one Antigravity conversation's on-disk files under ~/.gemini/antigravity-cli:
 * conversations/<id>.db* (with WAL/SHM/journal), annotations/<id>.pbtxt, and brain/<id>.
 * Only strict UUID ids are accepted, and paths are verified to stay directly under their store directory.
 */
export function removeAntigravitySessionFiles(env, conversationId) {
  const id = typeof conversationId === 'string' ? conversationId.trim().toLowerCase() : ''
  if (!UUID.test(id)) return false
  const home = homeOf(env)
  const convDir = path.join(home, 'conversations')
  const annDir = path.join(home, 'annotations')
  const brainDir = path.join(home, 'brain')
  let removed = false
  for (const suffix of CONV_DB_SUFFIXES) {
    if (removeExactChildPath(convDir, `${id}${suffix}`, false)) removed = true
  }
  if (removeExactChildPath(annDir, `${id}.pbtxt`, false)) removed = true
  if (removeExactChildPath(brainDir, id, true)) removed = true
  return removed
}

const isRunCommand = (update) => update?.name === 'run_command' || antigravityToolName(update) === 'run_command'
const isSchedule = (update) => update?.name === 'schedule' || antigravityToolName(update) === 'schedule'
const isManageTask = (update) => update?.name === 'manage_task' || antigravityToolName(update) === 'manage_task'
const GENERIC_CMD_TITLE = /^(?:Run\s+run_command|run_command|Background command)$/i
const squash = (text) => String(text ?? '').replace(/\\012/g, ' ').replace(/['"]/g, '').replace(/\s+/g, ' ').trim()

/** Direct children of `hostPid` that lead their own process group (MCP servers stay in agy's own group). */
function hostCommandGroups(hostPid) {
  if (!Number.isInteger(hostPid) || hostPid <= 1) return []
  let rows = []
  try {
    rows = execFileSync('/bin/ps', ['-A', '-o', 'pid=,ppid=,pgid=,args='], { encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 }).split('\n')
  } catch { return [] }
  const own = []
  for (const row of rows) {
    const match = /^\s*(\d+)\s+(\d+)\s+(\d+)\s+(.*)$/.exec(row)
    if (!match) continue
    const [pid, ppid, pgid] = [Number(match[1]), Number(match[2]), Number(match[3])]
    if (ppid === hostPid && pgid === pid) own.push({ pid, args: squash(match[4]) })
  }
  return own
}

/**
 * The commands agy runs: children of the `agy acp` process, each in a process group of its own (its MCP servers stay in
 * agy's group). Exact full-command match first; prefix fallback only when `entry.args` is a non-diverging truncation of
 * `command` (so concurrent commands sharing a >40-char prefix never steal each other's pgid).
 */
function commandGroups(hostPid, command, { only = false, own = null, exactOnly = false } = {}) {
  const list = own ?? hostCommandGroups(hostPid)
  if (!list.length) return []
  const full = squash(command)
  if (full) {
    const exact = list.filter((entry) => entry.args.includes(full))
    if (exact.length) return exact.map((entry) => entry.pid)
    if (exactOnly) return []
    const head = full.slice(0, 40)
    if (head) {
      const prefix = list.filter((entry) => {
        const pos = entry.args.indexOf(head)
        return pos !== -1 && full.startsWith(entry.args.slice(pos))
      })
      if (prefix.length) return prefix.map((entry) => entry.pid)
    }
  }
  return only ? list.map((entry) => entry.pid) : []
}

function extractUpdateText(update) {
  const parts = (Array.isArray(update?.content) ? update.content : []).map((b) => b?.content?.text ?? b?.text ?? '')
  if (typeof update?.rawOutput === 'string') parts.push(update.rawOutput)
  return parts.filter(Boolean).join('\n')
}

function extractTaskId(update) {
  if (update?.rawOutput && typeof update.rawOutput === 'object') {
    const outTaskId = cleanStr(update.rawOutput.taskId ?? update.rawOutput.TaskId ?? update.rawOutput.task_id)
    if (outTaskId) return outTaskId
  }
  const text = extractUpdateText(update)
  const taskMatch = /\b(?:task[-_ ]?id|TaskId)["':\s=]+([A-Za-z0-9/_-]+)/i.exec(text)
  return taskMatch?.[1] ?? null
}

function clearHostBackground(thread) {
  if (!thread) return
  thread.agySchedules?.clear()
  thread.agyCommands?.clear()
  thread.agyWorkflows?.clear()
  thread.agyWorkflowTaskIds?.clear()
  thread.agyManageTasks?.clear()
  thread.agyLaunchCalls?.clear()
  if (thread.id) replayThreads.delete(thread.id)
  if (thread.agyBackground) {
    for (const entry of thread.agyBackground.values()) entry.ended = true
  }
}

function syncHostState(thread) {
  if (!thread) return
  const host = thread.host ?? null
  if (thread.agyHost && (thread.agyHost !== host || thread.agyHost.exited)) {
    clearHostBackground(thread)
    thread.agyHost = host && !host.exited ? host : null
  } else if (host?.exited) {
    clearHostBackground(thread)
    thread.agyHost = null
  } else if (!thread.agyHost && host && !host.exited) {
    thread.agyHost = host
  }
}

function isTerminalDelegateStatus(status) {
  return status === 'completed' || status === 'errored' || status === 'interrupted'
}

function observeScheduleSignals(thread, entry, env) {
  if (!entry) return
  // Observe wakeup / agent-initiated turns completed after schedule creation for finite crons and TimerCondition='any'.
  const turns = Array.isArray(thread?.projector?.turns) ? thread.projector.turns : []
  const startIdx = Number.isInteger(entry.createdTurnCount) ? entry.createdTurnCount : 0
  for (let i = startIdx; i < turns.length; i++) {
    const turn = turns[i]
    if (!turn || turn.id === entry.createdTurnId || turn.status === 'inProgress') continue
    const isAgentInitiated = !(turn.items ?? []).some((item) => item?.type === 'userMessage')
    if (isAgentInitiated && turn.id) {
      if (entry.kind === 'cron' && Number.isFinite(entry.maxIterations)) {
        entry.seenFireTurns ??= new Set()
        entry.seenFireTurns.add(turn.id)
        entry.firesObserved = entry.seenFireTurns.size
      }
      if (entry.kind === 'timer' && entry.timerCondition === 'any') entry.conditionMet = true
    }
  }
  if (entry.kind === 'timer' && entry.timerCondition && entry.timerCondition !== 'never' && !entry.conditionMet) {
    const cond = entry.timerCondition
    if (cond === 'any') {
      for (const [did, del] of thread?.delegates ?? []) {
        if (isTerminalDelegateStatus(del?.status) && !entry.settledDelegatesAtStart?.has(did)) {
          entry.conditionMet = true
          break
        }
      }
      if (!entry.conditionMet) {
        for (const [bid, bg] of thread?.agyBackground ?? []) {
          if (bg?.ended && !entry.endedBgAtStart?.has(bid)) {
            entry.conditionMet = true
            break
          }
        }
      }
    } else {
      const del = thread?.delegates?.get(cond)
      if (del && isTerminalDelegateStatus(del.status)) entry.conditionMet = true
      if (!entry.conditionMet) {
        for (const [bid, bg] of thread?.agyBackground ?? []) {
          if (bg?.ended && (bid === cond || bg.taskId === cond)) { entry.conditionMet = true; break }
        }
      }
      if (!entry.conditionMet && env && UUID.test(cond.toLowerCase())) {
        const st = antigravitySubagentState(env, cond.toLowerCase())
        if (isTerminalDelegateStatus(st)) entry.conditionMet = true
      }
    }
  }
}

function pruneSettledSchedules(thread, state, env = null) {
  if (!thread?.agySchedules?.size) return
  const now = Date.now()
  const resolvedEnv = env ?? thread.agyEnv ?? null
  for (const [id, entry] of [...thread.agySchedules.entries()]) {
    observeScheduleSignals(thread, entry, resolvedEnv)
    if (state) {
      if (state.runningSchedules > 0) {
        if (state.runningScheduleIds instanceof Set) {
          if (state.runningScheduleIds.has(id)) {
            entry.dbStepSeenRunning = true
            continue
          }
          if (entry.dbStepSeenRunning) {
            thread.agySchedules.delete(id)
            continue
          }
        } else {
          entry.dbStepSeenRunning = true
          continue
        }
      } else if (entry.dbStepSeenRunning) {
        thread.agySchedules.delete(id)
        continue
      }
    }
    if (entry.kind === 'timer' && Number.isFinite(entry.durationMs) && !thread.detachedPrompt && !thread.running && now >= entry.startedAt + entry.durationMs + SCHEDULE_TIMER_GRACE_MS) {
      thread.agySchedules.delete(id)
      continue
    }
    if (entry.kind === 'timer' && entry.timerCondition && entry.timerCondition !== 'never' && entry.conditionMet && !thread.detachedPrompt && !thread.running) {
      thread.agySchedules.delete(id)
      continue
    }
    if (entry.kind === 'cron' && Number.isFinite(entry.maxIterations) && entry.maxIterations > 0 && (entry.firesObserved ?? 0) >= entry.maxIterations && !thread.detachedPrompt && !thread.running) {
      thread.agySchedules.delete(id)
    }
  }
}

function cleanupInterruptedTurnState(thread, state = null) {
  if (!thread) return
  const runningCmds = state?.runningCommandIds instanceof Set ? state.runningCommandIds : null
  if (thread.agyCommands?.size) {
    for (const id of [...thread.agyCommands.keys()]) {
      if (!runningCmds || !runningCmds.has(id)) thread.agyCommands.delete(id)
    }
  }
  const runningScheds = state?.runningScheduleIds instanceof Set ? state.runningScheduleIds : null
  if (thread.agySchedules?.size) {
    for (const [id, entry] of [...thread.agySchedules.entries()]) {
      if (entry.isDaemon) continue
      if (runningScheds?.has(id)) continue
      thread.agySchedules.delete(id)
    }
  }
  const runningWfs = state?.runningWorkflowIds instanceof Set ? state.runningWorkflowIds : null
  if (thread.agyWorkflows?.size) {
    for (const id of [...thread.agyWorkflows]) {
      if (!runningWfs?.has(id)) thread.agyWorkflows.delete(id)
    }
  }
  thread.agyManageTasks?.clear()
}

function groupAlive(pgid) {
  if (!Number.isInteger(pgid) || pgid <= 1) return false
  try {
    process.kill(-pgid, 0)
    return true
  } catch (err) {
    return err?.code === 'EPERM'
  }
}

function stopGroup(pgid) {
  if (!Number.isInteger(pgid) || pgid <= 1) return false
  const signal = (name) => { try { process.kill(-pgid, name); return true } catch { return false } }
  const sent = signal('SIGTERM')
  if (sent) setTimeout(() => signal('SIGKILL'), 2000).unref?.()
  return sent
}

const geminiDirOf = (env) => path.join(env.HOME || os.homedir(), '.gemini')
const credScopeFile = (env) => path.join(env.HOME || os.homedir(), 'Library', 'Application Support', 'antigravity', 'credential-user-scope')
const userSettingsFile = (env) => path.join(homeOf(env), 'settings.json')
const onboardingFile = (env) => path.join(homeOf(env), 'cache', 'onboarding.json')
const savedKeyFile = (ctx) => (ctx?.stateDir ? path.join(ctx.stateDir, 'gemini-api-key.json') : null)

export function savedAntigravityKey(ctx) {
  const file = savedKeyFile(ctx)
  const value = file ? readJsonFile(file, null)?.apiKey : null
  return typeof value === 'string' && value.trim() ? value.trim() : null
}

/**
 * Normalize proxy environment variables for the Go binary: align upper/lower case
 * spellings and keep loopback hosts in NO_PROXY so local MCP servers bypass the proxy.
 */
export function antigravityProxyEnv(env = {}) {
  const pick = (upper) => {
    const val = env[upper] || env[upper.toLowerCase()] || ''
    return typeof val === 'string' ? val.trim() : ''
  }
  const http = pick('HTTP_PROXY')
  const https = pick('HTTPS_PROXY')
  const all = pick('ALL_PROXY')
  if (!http && !https && !all) return {}
  const out = {}
  if (http) { out.HTTP_PROXY = http; out.http_proxy = http }
  if (https) { out.HTTPS_PROXY = https; out.https_proxy = https }
  if (all) { out.ALL_PROXY = all; out.all_proxy = all }
  const existingNo = pick('NO_PROXY')
  const parts = existingNo ? existingNo.split(',').map((s) => s.trim()).filter(Boolean) : []
  for (const host of ['127.0.0.1', 'localhost', '::1']) {
    if (!parts.some((entry) => entry.toLowerCase() === host)) parts.push(host)
  }
  const noProxy = parts.join(',')
  out.NO_PROXY = noProxy
  out.no_proxy = noProxy
  return out
}

/**
 * Appended system guidance for OpenClaude Desktop sessions (`adapter.appToolsInstructions`).
 * Gemini models tend to put all narration inside collapsed thinking blocks and run long silent
 * chains of tool calls; explicitly instructing brief visible updates alongside tool calls keeps
 * the user informed in OpenClaude Desktop's transcript while keeping replies concise.
 */
export const ANTIGRAVITY_PROGRESS_NOTE = [
  'Working visibly in OpenClaude Desktop:',
  '- Your internal thinking/reasoning blocks are collapsed from the user while you work, so never run a multi-step task in complete silence.',
  '- Task list (`update_steps`): for ANY request that will take more than 2 tool calls — including bug fixes, debugging, code or web investigations, refactors, and feature work — you MUST call `update_steps` alongside your first tool call (or no later than tool round 2 if a lookup turns multi-step) with 3–8 short steps (step 1 `in_progress`, rest `pending`), and update it as milestones complete. Never skip it just because the request is phrased as a question or the exact fix is not known yet (e.g. locate issue → inspect root cause → apply fix → verify); skip it ONLY when you can answer directly or in 1–2 quick tool calls.',
  '- Visible progress updates: on multi-step tasks (3+ tool calls), write one very short visible line in the user’s language right before your tool call ONLY at real milestones: (1) a brief opening line on your first tool call (or by tool round 2), (2) when the root cause is found or before editing, (3) before running tests/verification, or when hitting a blocker. If an investigation spans many rounds without a milestone, give at most one brief check-in every ~5–6 tool rounds (never more often).',
  '- Keep every update ultra-brief: strictly ONE short sentence (<= 15 words, 1 line max — NEVER two sentences, NEVER multi-line explanations, NEVER code-symbol or file-path dumps, and NEVER repeat a finding you already stated). Save details for the final reply. Skip mid-turn commentary on quick 1–2 tool-call answers, skip empty filler ("Sure!", "Let me check"), and do not repeat what `update_steps` already shows.',
  '- Subagent & workflow-agent exception: when `<subagent_reminder>` is present or a `finish` workflow-result tool is in your tool list, you are a background worker — skip mid-turn commentary and never call main-conversation UI tools (`mcp_code_desktop_update_plan`, `mcp_code_desktop_wrap_up`, `mcp_code_desktop_mark_chapter`, `mcp_code_desktop_spawn_task`); return your output via `send_message` (subagents) or `finish` (workflow agents).',
  '',
  'Subagent, workflow & context efficiency:',
  '- Prefer scoped workers over `"self"`: for `invoke_subagent` or `run_workflow` `agent(...)` fan-outs that do not need OpenClaude Desktop preview/UI MCP tools, use `type_name="research"` for pure read-only file inspection (no shell/network), or call `define_subagent` once (`EnableWriteTools: true`, `EnableMCPTools: false`, `EnableSubagentTools: false`) for command/edit/test workers and pass that worker type (`TypeName` / `type_name`) instead of `"self"` (keep `Model` / `model` on default `"inherit"` unless the user explicitly asks for another model).',
  '- Extract shared context once: before launching parallel subagents or workflow agents that rely on the same reference diff or spec, write a scoped patch or summary file once in the parent (`git diff -- <paths>`) and pass its path + target line anchors instead of having every worker run full-repo `git diff`.',
  '- Scope large outputs without losing detail: pass explicit paths to `git diff -- <paths>` to exclude unrelated worktree noise; when an output is truncated to `.system_generated/steps/*/output.txt`, locate relevant sections with `rg`/`grep -n` and read every needed hunk via `read_file` (`StartLine`/`EndLine`) rather than paging blindly through unrelated output. Batch multi-file line discovery into one script and issue `read_file`/`edit_file` calls in parallel.',
].join('\n')

export function antigravitySessionMeta(config) {
  const append = [config?.systemPrompt, config?.appendPrompt].filter(Boolean).join('\n\n').trim()
  if (!append) return null
  return { antigravity: { systemPrompt: { append } } }
}

const BANKED_RESET_DESCRIPTION = 'Refills this group; weekly schedule unchanged.'

/**
 * Normalize Antigravity's BankedQuotaResetIneligibleReason (proto enum name or number)
 * into a canonical lowercase slug used by OpenClaude Desktop's Usage UI.
 */
export function normalizeBankedResetIneligibleReason(raw) {
  if (raw === null || raw === undefined || raw === '' || raw === 0) return null
  if (raw === 1) return 'usage_below_threshold'
  if (raw === 2) return 'plan_manager_only'
  const text = String(raw).trim().toUpperCase()
  if (!text || text.endsWith('UNSPECIFIED')) return null
  if (text.includes('USAGE_BELOW_THRESHOLD')) return 'usage_below_threshold'
  if (text.includes('PLAN_MANAGER_ONLY')) return 'plan_manager_only'
  return text.toLowerCase()
}

function parseTimestampSec(value) {
  if (value === null || value === undefined || value === '') return null
  if (typeof value === 'number' && Number.isFinite(value)) {
    const sec = value > 1e12 ? Math.floor(value / 1000) : Math.floor(value)
    return sec > 86400 ? sec : null
  }
  if (typeof value === 'object') {
    const sec = Number(value.seconds ?? value.sec)
    return Number.isFinite(sec) && sec > 86400 ? Math.floor(sec) : null
  }
  const parsed = Date.parse(String(value))
  return Number.isFinite(parsed) && parsed > 86400000 ? Math.floor(parsed / 1000) : null
}

/**
 * Parse Antigravity's `bankedResets` (`QuotaSummaryBankedReset[]`) into OpenClaude Desktop's
 * `rateLimitResetCredits` summary shape.
 */
export function parseAntigravityBankedResets(rawResets, { includeEmpty = false } = {}) {
  const list = Array.isArray(rawResets) ? rawResets : []
  const credits = []
  let availableCount = 0
  for (const item of list) {
    if (!item || typeof item !== 'object') continue
    const id = typeof (item.resetId ?? item.reset_id) === 'string' ? (item.resetId ?? item.reset_id).trim() : ''
    if (!id) continue
    const rawCount = item.remainingCount ?? item.remaining_count
    const count = rawCount === undefined || rawCount === null
      ? 1
      : (Number.isFinite(Number(rawCount)) ? Math.max(0, Math.trunc(Number(rawCount))) : 0)
    if (count <= 0) continue
    availableCount += count
    const label = typeof (item.displayLabel ?? item.display_label) === 'string'
      ? (item.displayLabel ?? item.display_label).trim()
      : ''
    const expiresAt = parseTimestampSec(item.expireTime ?? item.expire_time)
    const claimable = item.claimable !== false
    const ineligibleReason = claimable
      ? null
      : (normalizeBankedResetIneligibleReason(item.ineligibleReason ?? item.ineligible_reason) ?? 'ineligible')
    const rawBuckets = item.bucketIds ?? item.bucket_ids
    const bucketIds = Array.isArray(rawBuckets)
      ? rawBuckets.filter((b) => typeof b === 'string' && b.trim()).map((b) => b.trim())
      : []
    credits.push({
      id,
      resetType: 'antigravityBankedReset',
      status: 'available',
      expiresAt,
      title: label || 'Banked quota reset',
      description: BANKED_RESET_DESCRIPTION,
      ...(count > 1 ? { count } : {}),
      ...(!claimable ? { claimable: false, ...(ineligibleReason ? { ineligibleReason } : {}) } : {}),
      ...(bucketIds.length ? { bucketIds } : {}),
    })
  }
  if (credits.length === 0 && !includeEmpty) return null
  return { availableCount, credits }
}

function finalizeAntigravityRateLimitGroups(list, { bankedResets = null, hasBankedResetInfo = false } = {}) {
  if (!list.length && !bankedResets) return null
  const slug = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'other'
  const reachedOf = (entry) => (
    (Number.isFinite(entry?.primary?.usedPercent) && entry.primary.usedPercent >= 100) ||
    (Number.isFinite(entry?.secondary?.usedPercent) && entry.secondary.usedPercent >= 100)
      ? 'rate_limit_reached'
      : null
  )
  const primaryGroup = list.find((g) => /gemini/i.test(g.name)) ?? list[0] ?? { name: 'Gemini Models', primary: null, secondary: null }
  const others = list.filter((g) => g !== primaryGroup)
  const primaryReached = reachedOf(primaryGroup)
  return {
    limitId: 'antigravity',
    limitName: primaryGroup.name,
    primary: primaryGroup.primary,
    secondary: primaryGroup.secondary,
    planType: null,
    credits: null,
    ...(primaryReached ? { rateLimitReachedType: primaryReached } : {}),
    ...(others.length
      ? {
          extra: others.map((g) => {
            const reached = reachedOf(g)
            return {
              limitId: `antigravity-${slug(g.name)}`,
              limitName: g.name,
              primary: g.primary,
              secondary: g.secondary,
              ...(reached ? { rateLimitReachedType: reached } : {}),
            }
          }),
        }
      : {}),
    ...(bankedResets !== null ? { rateLimitResetCredits: bankedResets } : {}),
    ...(hasBankedResetInfo ? { hasBankedResetInfo: true } : {}),
  }
}

/**
 * Parse Antigravity's `RetrieveUserQuotaSummaryResponse` (LanguageServerService ConnectRPC,
 * `ClaimBankedQuotaResetResponse.response.quotaSummary`, or `agy usage --json` `command.data`)
 * into OpenClaude Desktop's rateLimits snapshot (including `rateLimitResetCredits`).
 */
export function parseAntigravityQuotaSummary(payload, { includeEmptyBankedResets = false } = {}) {
  if (!payload || typeof payload !== 'object') return null
  let summary = payload
  if (summary.command?.data && typeof summary.command.data === 'object') summary = summary.command.data
  if (summary.response && typeof summary.response === 'object') summary = summary.response
  if (summary.quotaSummary && typeof summary.quotaSummary === 'object') summary = summary.quotaSummary
  if (summary.quota_summary && typeof summary.quota_summary === 'object') summary = summary.quota_summary
  if (!summary || typeof summary !== 'object') return null

  const rawGroups = Array.isArray(summary.groups) ? summary.groups : []
  const list = []
  for (const group of rawGroups) {
    if (!group || typeof group !== 'object') continue
    const name = String(group.displayName ?? group.display_name ?? group.name ?? '').trim()
    const buckets = Array.isArray(group.buckets) ? group.buckets : []
    const entry = { name: name || 'Antigravity', primary: null, secondary: null }
    for (const bucket of buckets) {
      if (!bucket || typeof bucket !== 'object') continue
      const fracRaw = bucket.remainingFraction ?? bucket.remaining_fraction
      const frac = typeof fracRaw === 'number' ? fracRaw : Number(fracRaw)
      if (!Number.isFinite(frac)) continue
      const clampedFrac = Math.max(0, Math.min(1, frac))
      const usedPercent = Math.max(0, Math.min(100, Math.round((1 - clampedFrac) * 1000) / 10))
      const resetsAt = parseTimestampSec(bucket.resetTime ?? bucket.reset_time)
      const win = String(bucket.window ?? bucket.displayName ?? bucket.display_name ?? bucket.name ?? bucket.bucketId ?? bucket.bucket_id ?? '').toLowerCase()
      const isFiveHour = /5[\s-]?h|five[\s-]?hour/.test(win)
      const isWeekly = /week|7[\s-]?day/.test(win)
      if (isFiveHour) entry.primary = { usedPercent, windowDurationMins: 300, resetsAt }
      else if (isWeekly) entry.secondary = { usedPercent, windowDurationMins: 10080, resetsAt }
      else if (!entry.primary) entry.primary = { usedPercent, windowDurationMins: null, resetsAt }
      else if (!entry.secondary) entry.secondary = { usedPercent, windowDurationMins: null, resetsAt }
    }
    if (entry.primary || entry.secondary) list.push(entry)
  }

  const rawBanked = summary.bankedResets ?? summary.banked_resets
  const hasBankedKey = Object.prototype.hasOwnProperty.call(summary, 'bankedResets')
    || Object.prototype.hasOwnProperty.call(summary, 'banked_resets')
  const bankedResets = parseAntigravityBankedResets(rawBanked, { includeEmpty: includeEmptyBankedResets })
  return finalizeAntigravityRateLimitGroups(list, {
    bankedResets,
    hasBankedResetInfo: hasBankedKey || includeEmptyBankedResets || Boolean(payload.response || payload.quotaSummary || payload.quota_summary),
  })
}

/**
 * Parse `agy -p /usage` TSV (or JSON) output into OpenClaude Desktop's rateLimits snapshot:
 *   Gemini Models\tWeekly Limit Remaining\t98%\t2026-12-08T13:01:14Z
 *   Gemini Models\tFive Hour Limit Remaining\t91%\t2026-12-01T18:01:14Z
 *   Claude and GPT models\tWeekly Limit Remaining\t100%\t1970-01-01T00:00:00Z
 *   Claude and GPT models\tFive Hour Limit Remaining\t100%\t1970-01-01T00:00:00Z
 */
export function parseAntigravityUsageOutput(text) {
  if (typeof text !== 'string' || !text.trim()) return null
  const trimmed = text.trim()
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const jsonParsed = parseAntigravityQuotaSummary(JSON.parse(trimmed))
      if (jsonParsed) return jsonParsed
    } catch {}
  }
  const groups = new Map()
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line || !line.includes('\t')) continue
    const parts = line.split('\t').map((s) => s.trim())
    if (parts.length < 3) continue
    const [groupName, label, pctStr, resetStr = ''] = parts
    const pctMatch = /^(\d+(?:\.\d+)?)%$/.exec(pctStr)
    if (!groupName || !pctMatch) continue
    const remaining = Number(pctMatch[1])
    if (!Number.isFinite(remaining)) continue
    const usedPercent = Math.max(0, Math.min(100, Math.round((100 - remaining) * 10) / 10))
    const parsedReset = resetStr ? Date.parse(resetStr) : NaN
    const resetsAt = Number.isFinite(parsedReset) && parsedReset > 86400000 ? Math.floor(parsedReset / 1000) : null
    const lower = label.toLowerCase()
    const isWeekly = /week|7[\s-]?day/.test(lower)
    const isFiveHour = /five[\s-]?hour|5[\s-]?h/.test(lower)
    const entry = groups.get(groupName) ?? { name: groupName, primary: null, secondary: null }
    if (isFiveHour) entry.primary = { usedPercent, windowDurationMins: 300, resetsAt }
    else if (isWeekly) entry.secondary = { usedPercent, windowDurationMins: 10080, resetsAt }
    else if (!entry.primary) entry.primary = { usedPercent, windowDurationMins: null, resetsAt }
    else if (!entry.secondary) entry.secondary = { usedPercent, windowDurationMins: null, resetsAt }
    groups.set(groupName, entry)
  }
  if (!groups.size) return null
  return finalizeAntigravityRateLimitGroups([...groups.values()])
}

const RATE_LIMIT_CACHE_MS = 60_000
const RATE_LIMIT_STALE_MS = 30 * 60_000
const RATE_LIMIT_SETTLE_MS = 50
const RATE_LIMIT_TIMEOUT_MS = 15_000
const RATE_LIMIT_KILL_GRACE_MS = 250
const LS_RPC_TIMEOUT_MS = 12_000
const EPHEMERAL_SERVER_BOOT_TIMEOUT_MS = 10_000
const EPHEMERAL_SERVER_IDLE_MS = 20_000
const rateLimitCache = new Map()
const rateLimitPending = new Map()
const rateLimitEpochs = new Map()
const sawBankedResetsHomes = new Set()
const ephemeralServers = new Map()
const activeRateLimitChildren = new Set()
let rateLimitGlobalEpoch = 0
let rateLimitExitHooksInstalled = false

function isPidAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    return error?.code === 'EPERM'
  }
}

function parseServerDiscovery(file) {
  const info = readJsonFile(file, null)
  if (!info || typeof info !== 'object') return null
  const pid = Number(info.pid)
  if (Number.isInteger(pid) && pid > 0 && !isPidAlive(pid)) return null
  const rawAddr = typeof info.address === 'string' && info.address.trim() ? info.address.trim() : null
  const rawPort = Number(info.port ?? info.httpPort ?? info.http_port)
  const address = rawAddr || (Number.isInteger(rawPort) && rawPort > 0 && rawPort <= 65535 ? `127.0.0.1:${rawPort}` : null)
  const csrfToken = typeof (info.csrfToken ?? info.csrf_token) === 'string' ? (info.csrfToken ?? info.csrf_token) : ''
  if (!address || !csrfToken) return null
  return { address, csrfToken, pid: Number.isInteger(pid) ? pid : null, file }
}

/**
 * Discover live local Antigravity LanguageServer ConnectRPC endpoints from
 * `~/.gemini/antigravity-cli/daemon/` (`cli-server.json` first, then newest live `cli_*.json`).
 */
export function findAntigravityServerEndpoints(env) {
  const daemonDir = path.join(homeOf(env ?? {}), 'daemon')
  const out = []
  const seen = new Set()
  const add = (file) => {
    const parsed = parseServerDiscovery(file)
    if (!parsed || seen.has(parsed.address)) return
    seen.add(parsed.address)
    out.push(parsed)
  }
  add(path.join(daemonDir, 'cli-server.json'))
  let entries = []
  try { entries = fs.readdirSync(daemonDir) } catch { return out }
  const cliFiles = entries
    .filter((name) => /^cli_\d+\.json$/.test(name))
    .map((name) => {
      const full = path.join(daemonDir, name)
      let mtimeMs = 0
      try { mtimeMs = fs.statSync(full).mtimeMs } catch {}
      return { full, mtimeMs }
    })
    .sort((a, b) => b.mtimeMs - a.mtimeMs)
  for (const item of cliFiles) add(item.full)
  return out
}

function stopEphemeralServer(home) {
  const rec = ephemeralServers.get(home)
  if (!rec) return
  ephemeralServers.delete(home)
  clearTimeout(rec.idleTimer)
  rec.idleTimer = null
  try { rec.stop() } catch {}
}

function stopAllEphemeralServers() {
  for (const home of [...ephemeralServers.keys()]) stopEphemeralServer(home)
}

function touchEphemeralServerIdle(home, rec) {
  clearTimeout(rec.idleTimer)
  rec.idleTimer = setTimeout(() => {
    if (ephemeralServers.get(home) === rec) stopEphemeralServer(home)
  }, EPHEMERAL_SERVER_IDLE_MS)
  rec.idleTimer.unref?.()
}

/**
 * Boot a short-lived `agy server run` owned by this bridge when no local Antigravity server is running.
 * Resolves to the ConnectRPC endpoint or null if the binary exits before publishing `cli-server.json`
 * (e.g. older agy or test doubles without `server run`). Always cleaned up on idle / shutdown / exit.
 */
function ensureEphemeralAntigravityServer(ctx) {
  const home = homeOf(ctx.env ?? {})
  const existing = ephemeralServers.get(home)
  if (existing && !existing.stopped) {
    if (existing.endpoint) {
      touchEphemeralServerIdle(home, existing)
      return { promise: Promise.resolve(existing.endpoint), cancel: () => {} }
    }
    if (existing.bootPromise) {
      return { promise: existing.bootPromise, cancel: () => {} }
    }
  }

  const { command, args } = ctx.commandLine(['server', 'run'])
  const env = { ...ctx.env, ...antigravityProxyEnv(ctx.env), NO_COLOR: '1' }
  const detached = process.platform !== 'win32'
  const infoFile = path.join(home, 'daemon', 'cli-server.json')

  let child = null
  let exited = false
  let killTimer = null
  let childEntry = null

  const isAlive = () => Boolean(child && child.pid && !exited && child.exitCode === null && child.signalCode === null)
  const signalChild = (sig) => {
    if (!isAlive()) return false
    if (detached && child.pid) {
      try { process.kill(-child.pid, sig); return true } catch {}
    }
    try { return child.kill(sig) } catch { return false }
  }
  const cleanupTracking = () => {
    exited = true
    clearTimeout(killTimer)
    killTimer = null
    if (childEntry) {
      activeRateLimitChildren.delete(childEntry)
      childEntry = null
    }
  }
  const stopChild = () => {
    if (!isAlive()) return
    signalChild('SIGTERM')
    if (isAlive() && !killTimer) {
      killTimer = setTimeout(() => {
        killTimer = null
        signalChild('SIGKILL')
      }, RATE_LIMIT_KILL_GRACE_MS)
      killTimer.unref?.()
    }
  }

  const rec = {
    endpoint: null,
    bootPromise: null,
    idleTimer: null,
    stopped: false,
    stop: () => {
      rec.stopped = true
      clearTimeout(rec.idleTimer)
      rec.idleTimer = null
      stopChild()
    },
  }

  let abortBoot = () => {}
  rec.bootPromise = new Promise((resolve) => {
    let settled = false
    let pollTimer = null
    let timeoutTimer = null
    const finish = (endpoint, shouldStop = false) => {
      if (settled) return
      settled = true
      clearInterval(pollTimer)
      clearTimeout(timeoutTimer)
      pollTimer = null
      timeoutTimer = null
      if (endpoint && !rec.stopped) {
        rec.endpoint = endpoint
        touchEphemeralServerIdle(home, rec)
        resolve(endpoint)
      } else {
        if (shouldStop) rec.stop()
        if (ephemeralServers.get(home) === rec) ephemeralServers.delete(home)
        resolve(null)
      }
    }
    abortBoot = () => finish(null, true)

    try {
      child = spawn(command, args, {
        cwd: os.tmpdir(),
        env,
        stdio: ['ignore', 'ignore', 'ignore'],
        detached,
      })
    } catch {
      finish(null, false)
      return
    }
    ensureRateLimitExitHooks()
    childEntry = {
      forceKill: () => {
        clearTimeout(killTimer)
        killTimer = null
        signalChild('SIGKILL')
      },
    }
    activeRateLimitChildren.add(childEntry)
    child.unref?.()

    const checkDiscovery = () => {
      if (settled || rec.stopped) return
      const own = parseServerDiscovery(infoFile)
      if (own && (own.pid === child.pid || own.pid === null || isPidAlive(own.pid))) {
        finish(own, false)
      }
    }

    child.once('exit', () => {
      cleanupTracking()
      // Another agy process may have won cli-server.lock and published cli-server.json.
      const winner = parseServerDiscovery(infoFile)
      if (winner) finish(winner, false)
      else finish(null, false)
    })
    child.on('error', () => {
      cleanupTracking()
      finish(null, false)
    })

    pollTimer = setInterval(checkDiscovery, 80)
    pollTimer.unref?.()
    timeoutTimer = setTimeout(() => finish(null, true), EPHEMERAL_SERVER_BOOT_TIMEOUT_MS)
    timeoutTimer.unref?.()
    checkDiscovery()
  })

  ephemeralServers.set(home, rec)
  return { promise: rec.bootPromise, cancel: abortBoot }
}

async function callAntigravityLanguageServer(endpoint, method, body, { fetchImpl = fetch, timeoutMs = LS_RPC_TIMEOUT_MS, signal = null } = {}) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  timer.unref?.()
  const onAbort = () => controller.abort()
  signal?.addEventListener?.('abort', onAbort, { once: true })
  try {
    const res = await fetchImpl(`http://${endpoint.address}/exa.language_server_pb.LanguageServerService/${method}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Connect-Protocol-Version': '1',
        'x-codeium-csrf-token': endpoint.csrfToken,
        'x-antigravity-csrf-token': endpoint.csrfToken,
      },
      body: JSON.stringify(body ?? {}),
      signal: controller.signal,
    })
    const text = await res.text()
    let data = null
    try { data = text ? JSON.parse(text) : {} } catch {}
    if (!res.ok) {
      const code = typeof data?.code === 'string' ? data.code : `http_${res.status}`
      const message = typeof data?.message === 'string' && data.message.trim()
        ? data.message.trim()
        : (text.trim() || `HTTP ${res.status}`)
      const err = new Error(message)
      err.connectCode = code
      err.httpStatus = res.status
      throw err
    }
    return data ?? {}
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener?.('abort', onAbort)
  }
}

async function fetchQuotaSummaryViaServer(ctx, { force = false, allowSpawn = false, signal = null } = {}) {
  const fetchImpl = ctx.fetch ?? fetch
  const home = homeOf(ctx.env ?? {})
  const includeEmptyBankedResets = sawBankedResetsHomes.has(home)
  const existing = findAntigravityServerEndpoints(ctx.env)
  for (const endpoint of existing) {
    if (signal?.aborted) return null
    try {
      const data = await callAntigravityLanguageServer(endpoint, 'RetrieveUserQuotaSummary', { forceRefresh: Boolean(force) }, { fetchImpl, signal })
      const parsed = parseAntigravityQuotaSummary(data, { includeEmptyBankedResets })
      if (parsed) {
        if ((parsed.rateLimitResetCredits?.availableCount ?? 0) > 0) sawBankedResetsHomes.add(home)
        const owned = ephemeralServers.get(home)
        if (owned && owned.endpoint?.address === endpoint.address) touchEphemeralServerIdle(home, owned)
        return parsed
      }
    } catch (error) {
      if (signal?.aborted) return null
      ctx.log?.(`antigravity quota summary (${endpoint.address}): ${error?.message ?? error}`)
    }
  }
  if (!allowSpawn || !ctx?.commandLine || signal?.aborted) return null
  const boot = ensureEphemeralAntigravityServer(ctx)
  const onAbort = () => boot.cancel()
  signal?.addEventListener?.('abort', onAbort, { once: true })
  try {
    const endpoint = await boot.promise
    if (!endpoint || signal?.aborted) return null
    const data = await callAntigravityLanguageServer(endpoint, 'RetrieveUserQuotaSummary', { forceRefresh: Boolean(force) }, { fetchImpl, signal })
    const parsed = parseAntigravityQuotaSummary(data, { includeEmptyBankedResets })
    if (parsed && (parsed.rateLimitResetCredits?.availableCount ?? 0) > 0) sawBankedResetsHomes.add(home)
    return parsed
  } catch (error) {
    if (!signal?.aborted) ctx.log?.(`antigravity quota summary (ephemeral): ${error?.message ?? error}`)
    return null
  } finally {
    signal?.removeEventListener?.('abort', onAbort)
  }
}

function classifyClaimBankedResetError(error) {
  const code = String(error?.connectCode ?? '').toLowerCase()
  const message = String(error?.message ?? '').trim()
  if (code === 'not_found' || /banked reset not found/i.test(message)) {
    return { outcome: 'noCredit' }
  }
  if (/family plan manager|plan_manager_only/i.test(message)) {
    throw new Error('Only your Google One family plan manager can redeem banked resets.')
  }
  if (code === 'failed_precondition' || /not claimable|below threshold|at least 20%/i.test(message)) {
    return { outcome: 'nothingToReset' }
  }
  if (code === 'unimplemented' || /not enabled|not supported/i.test(message)) {
    throw new Error('Banked quota resets are not available for this account.')
  }
  throw new Error(message || 'Couldn’t reset usage. Try again.')
}

function ensureRateLimitExitHooks() {
  if (rateLimitExitHooksInstalled) return
  rateLimitExitHooksInstalled = true
  process.on('exit', () => {
    if (rateLimitPending.size > 0) cancelAntigravityRateLimits()
    stopAllEphemeralServers()
    for (const entry of [...activeRateLimitChildren]) {
      activeRateLimitChildren.delete(entry)
      try { entry.forceKill() } catch {}
    }
  })
}

const rateLimitEpochOf = (home) => rateLimitGlobalEpoch + (rateLimitEpochs.get(home) ?? 0)

const rateLimitCacheFile = (ctx) => (ctx?.stateDir ? path.join(ctx.stateDir, 'antigravity-rate-limits.json') : null)

function readDiskRateLimitCache(ctx, home) {
  const file = rateLimitCacheFile(ctx)
  if (!file) return null
  const saved = readJsonFile(file, null)
  if (!saved || saved.home !== home || !Number.isFinite(saved.at) || !saved.value || typeof saved.value !== 'object') return null
  return { at: saved.at, value: saved.value }
}

function writeDiskRateLimitCache(ctx, home, entry) {
  const file = rateLimitCacheFile(ctx)
  if (!file) return
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true })
    const temp = `${file}.${process.pid}.tmp`
    fs.writeFileSync(temp, JSON.stringify({ home, at: entry.at, value: entry.value }) + '\n', { mode: 0o600 })
    fs.renameSync(temp, file)
  } catch {}
}

export function cancelAntigravityRateLimits(ctx) {
  if (ctx?.env) {
    const home = homeOf(ctx.env)
    rateLimitEpochs.set(home, (rateLimitEpochs.get(home) ?? 0) + 1)
    const pending = rateLimitPending.get(home)
    rateLimitPending.delete(home)
    try { pending?.cancel?.() } catch {}
    stopEphemeralServer(home)
  } else {
    rateLimitGlobalEpoch++
    const entries = [...rateLimitPending.values()]
    rateLimitPending.clear()
    for (const pending of entries) {
      try { pending?.cancel?.() } catch {}
    }
    stopAllEphemeralServers()
  }
}

export function clearAntigravityRateLimitCache(ctx) {
  cancelAntigravityRateLimits(ctx)
  if (ctx?.env) {
    const home = homeOf(ctx.env)
    rateLimitCache.delete(home)
    sawBankedResetsHomes.delete(home)
  } else {
    rateLimitCache.clear()
    sawBankedResetsHomes.clear()
  }
  const file = rateLimitCacheFile(ctx)
  if (file) try { fs.rmSync(file, { force: true }) } catch {}
}

/**
 * Run `agy -p /usage` with closed stdin in a clean tmpdir and resolve as soon as stdout
 * finishes emitting the TSV quota lines (avoiding ~0.85s of Go language-server shutdown wait).
 */
function fetchAntigravityUsage(ctx) {
  const { command, args } = ctx.commandLine(['-p', '/usage', '--print-timeout', '15s'])
  const env = { ...ctx.env, ...antigravityProxyEnv(ctx.env), NO_COLOR: '1' }
  const detached = process.platform !== 'win32'
  let cancel = () => {}
  const promise = new Promise((resolve) => {
    let stdout = ''
    let settled = false
    let cancelled = false
    let exited = false
    let settleTimer = null
    let timeoutTimer = null
    let killTimer = null
    let child
    let childEntry = null
    const isAlive = () => Boolean(child && child.pid && !exited && child.exitCode === null && child.signalCode === null)
    const signalChild = (sig) => {
      if (!isAlive()) return false
      if (detached && child.pid) {
        try { process.kill(-child.pid, sig); return true } catch {}
      }
      try { return child.kill(sig) } catch { return false }
    }
    const cleanupChildTracking = () => {
      exited = true
      clearTimeout(killTimer)
      killTimer = null
      if (childEntry) {
        activeRateLimitChildren.delete(childEntry)
        childEntry = null
      }
    }
    const destroyStdout = () => {
      const stream = child?.stdout
      if (!stream) return
      try { stream.removeAllListeners?.('data') } catch {}
      try { if (!stream.destroyed) stream.destroy() } catch {}
    }
    const finish = (killChild = false) => {
      if (settled) return
      settled = true
      clearTimeout(settleTimer)
      clearTimeout(timeoutTimer)
      settleTimer = null
      timeoutTimer = null
      const parsed = cancelled ? null : parseAntigravityUsageOutput(stdout)
      destroyStdout()
      if (killChild && isAlive()) {
        signalChild('SIGTERM')
        if (isAlive() && !killTimer) {
          killTimer = setTimeout(() => {
            killTimer = null
            signalChild('SIGKILL')
          }, RATE_LIMIT_KILL_GRACE_MS)
          killTimer.unref?.()
        }
      }
      resolve(parsed)
    }
    cancel = () => {
      cancelled = true
      finish(true)
    }
    try {
      child = spawn(command, args, {
        cwd: os.tmpdir(),
        env,
        stdio: ['ignore', 'pipe', 'ignore'],
        detached,
      })
    } catch {
      resolve(null)
      return
    }
    ensureRateLimitExitHooks()
    childEntry = {
      forceKill: () => {
        clearTimeout(killTimer)
        killTimer = null
        destroyStdout()
        signalChild('SIGKILL')
      },
    }
    activeRateLimitChildren.add(childEntry)
    child.unref?.()
    timeoutTimer = setTimeout(() => finish(true), RATE_LIMIT_TIMEOUT_MS)
    timeoutTimer.unref?.()
    child.stdout?.on('error', () => {})
    child.stdout?.on('data', (chunk) => {
      if (settled) return
      stdout += chunk.toString('utf8')
      if (stdout.length > (1 << 20)) { finish(true); return }
      if (parseAntigravityUsageOutput(stdout)) {
        clearTimeout(settleTimer)
        settleTimer = setTimeout(() => finish(true), RATE_LIMIT_SETTLE_MS)
        settleTimer.unref?.()
      }
    })
    child.stdout?.unref?.()
    child.once('exit', cleanupChildTracking)
    child.on('error', () => { cleanupChildTracking(); finish(false) })
    child.on('close', () => { cleanupChildTracking(); finish(false) })
  })
  return { promise, cancel }
}

export function antigravityModelRows(rows) {
  const list = Array.isArray(rows) ? rows : []
  return list.map((row) => {
    const id = String(row?.id ?? '').toLowerCase()
    const isOrchestrator = id.includes('orchestrator')
    return { ...row, section: row.isDefault || !isOrchestrator ? 'main' : 'overflow' }
  })
}

export function antigravityToolName(call) {
  const fromMeta = typeof call?._meta?.toolName === 'string' && call._meta.toolName.trim() ? call._meta.toolName.trim() : ''
  if (fromMeta) return fromMeta
  const id = String(call?.toolCallId ?? '')
  const fromId = /^([a-z][a-z0-9_]*)(?:__|-|:|$)/i.exec(id)?.[1] ?? ''
  if (fromId && BUILTIN_TOOL_SET.has(fromId)) return fromId
  const mcpId = /^(mcp_[a-z0-9_-]+?)(?:__|:|$)/i.exec(id)?.[1] ?? ''
  if (mcpId) return mcpId
  // Real `agy acp` emits titles like "Run update_steps", "Run manage_task", "Run mcp_code_desktop_list_sessions".
  const title = String(call?.title ?? '').trim().replace(/^Run\s+/i, '')
  const fromTitle = /^([a-z][a-z0-9_]*)\b/i.exec(title)?.[1] ?? ''
  if (fromTitle && BUILTIN_TOOL_SET.has(fromTitle)) return fromTitle
  const mcpTitle = /^(mcp_[a-z0-9_-]+)\b/i.exec(title)?.[1] ?? ''
  if (mcpTitle) return mcpTitle
  return ''
}

const cleanStr = (value) => (typeof value === 'string' && value.trim() ? value.trim() : null)

function extractWorkflowPhases(script) {
  if (typeof script !== 'string' || !script) return []
  const phases = []
  const re = /\bphase\(\s*["']([^"'\n]+)["']/g
  let match
  while ((match = re.exec(script)) !== null) {
    const title = cleanStr(match[1])
    if (title && !phases.includes(title)) phases.push(title)
  }
  return phases
}

const EXPLICIT_WORKFLOW_CANCELLED = /^(?:Workflow\s+)?(?:was\s+)?(?:cancelled|canceled|stopped)(?:\s+by\s+user)?[.!]?$/i

const MAX_WORKFLOW_SCRIPT_PHASE_BYTES = 512 * 1024
function readWorkflowScriptForPhases(input) {
  const inline = input?.Script ?? input?.script
  if (typeof inline === 'string' && inline) return inline
  const scriptPath = cleanStr(input?.ScriptPath ?? input?.scriptPath)
  if (!scriptPath) return ''
  try {
    const st = fs.statSync(scriptPath)
    if (!st.isFile() || st.size <= 0 || st.size > MAX_WORKFLOW_SCRIPT_PHASE_BYTES) return ''
    return fs.readFileSync(scriptPath, 'utf8')
  } catch {
    return ''
  }
}

export function antigravityWorkflowRun(call, prev, { time = Date.now(), done = false, failed = false, cancelled = false, output = '' } = {}) {
  const input = call?.rawInput && typeof call.rawInput === 'object' ? call.rawInput : {}
  const desc = cleanStr(input.Description ?? input.description)
  const scriptPath = cleanStr(input.ScriptPath ?? input.scriptPath)
  const scriptName = scriptPath ? path.basename(scriptPath).replace(/\.py$/i, '') : null
  const name = prev?.name ?? desc ?? scriptName ?? cleanStr(call?.title) ?? 'workflow'
  const description = prev?.description ?? desc ?? name
  const phases = prev?.workflowProgress?.length
    ? prev.workflowProgress.map((entry) => ({ ...entry }))
    : extractWorkflowPhases(readWorkflowScriptForPhases(input)).map((title, index) => ({ type: 'workflow_phase', index, title }))
  const hasAgents = phases.some((entry) => entry.type === 'workflow_agent')

  const next = {
    id: prev?.id ?? `call-${call.toolCallId}`,
    source: 'model',
    callId: prev?.callId ?? call.toolCallId,
    runId: prev?.runId ?? (hasAgents || done ? call.toolCallId : null),
    name,
    description,
    status: prev?.status ?? 'running',
    startedAt: prev?.startedAt ?? time,
    background: prev?.background ?? false,
    sequence: (prev?.sequence ?? 0) + 1,
    workflowProgress: phases,
    stopScope: 'turn',
    usage: prev?.usage ?? { totalTokens: 0 },
  }

  if (done) {
    const textOut = cleanStr(output)
    const isCancelled = Boolean(cancelled) || (!failed && Boolean(textOut && !/\bOutput:/i.test(textOut) && EXPLICIT_WORKFLOW_CANCELLED.test(textOut)))
    next.status = isCancelled ? 'stopped' : failed ? 'failed' : 'completed'
    next.completedAt = time
    next.durationMs = Number.isFinite(next.startedAt) ? Math.max(0, time - next.startedAt) : undefined
    if (next.status !== 'completed') next.summary = textOut?.slice(0, 300) ?? (next.status === 'stopped' ? 'Stopped' : 'Workflow failed')
    // The run's agents end with it: a completed run finished them; otherwise one still going was cut off.
    for (const entry of next.workflowProgress) {
      if (entry.type !== 'workflow_agent' || (entry.state !== 'progress' && entry.state !== 'start')) continue
      if (next.status === 'completed') entry.state = 'done'
      else { entry.state = 'error'; entry.error = next.status === 'stopped' ? 'Stopped before completion' : 'Workflow ended before completion' }
      delete entry.activeTools
      if (Number.isFinite(entry.startedAt) && !Number.isFinite(entry.durationMs)) entry.durationMs = Math.max(0, time - entry.startedAt)
    }
  }
  return next
}

export function antigravityToolPlan(call) {
  if (antigravityToolName(call) !== 'update_steps') return undefined
  const steps = call?.rawInput?.steps
  if (!Array.isArray(steps)) return undefined
  const statusMap = { pending: 'pending', in_progress: 'in_progress', done: 'completed', completed: 'completed', skipped: 'completed', failed: 'completed' }
  return steps
    .filter((step) => step && typeof step.title === 'string' && step.title.trim())
    .map((step) => {
      const title = step.title.trim()
      const content = step.status === 'skipped' ? `~~${title}~~` : step.status === 'failed' ? `[failed] ${title}` : title
      return { content, status: statusMap[step.status] ?? 'pending', priority: 'medium' }
    })
}

export const BUILTIN_TOOLS = [
  ['read_file', 'Reads a file.'],
  ['write_file', 'Writes a file.'],
  ['edit_file', 'Edits a file.'],
  ['run_command', 'Runs a shell command.'],
  ['manage_task', 'Manages background tasks and schedules.'],
  ['search_web', 'Searches the web.'],
  ['ask_question', 'Asks the user structured multiple-choice questions.'],
  ['update_steps', 'Updates the live checklist of steps.'],
  ['schedule', 'Schedules a one-shot timer or recurring cron job.'],
  ['invoke_subagent', 'Launches a sub-agent.'],
  ['define_subagent', 'Defines a custom sub-agent type.'],
  ['manage_subagents', 'Lists or terminates sub-agents.'],
  ['send_message', 'Sends a message to another agent.'],
  ['run_workflow', 'Runs a Python multi-agent workflow script.'],
  ['swarm', 'Manages a swarm of cooperating agents.'],
]
const BUILTIN_TOOL_SET = new Set(BUILTIN_TOOLS.map(([name]) => name))

function parseApiErrorBody(text) {
  const value = String(text ?? '')
  const start = value.indexOf('{')
  const end = value.lastIndexOf('}')
  if (start < 0 || end <= start) return null
  try {
    const parsed = JSON.parse(value.slice(start, end + 1))
    const error = Array.isArray(parsed) ? parsed[0]?.error : parsed?.error ?? parsed
    return error && typeof error === 'object' && !Array.isArray(error) ? error : null
  } catch { return null }
}

const STRICT_AUTH_ERROR = /\b(?:UNAUTHENTICATED|API_KEY_INVALID|API_KEY_EXPIRED|ACCESS_TOKEN_EXPIRED|ACCESS_TOKEN_TYPE_UNSUPPORTED)\b|API key not valid|API key expired|invalid api key|missing api key|API key is missing|invalid authentication credentials|authentication required|not authenticated|not logged in|\bunauthorized\b|login required|sign in (?:again|required)|oauth token (?:expired|invalid|revoked)|failed to refresh (?:oauth )?token|credentials? (?:are |is )?(?:missing|invalid|expired)/i

/**
 * Map an Antigravity turn/RPC failure onto Codex's structured `codexErrorInfo` so UI error categories and
 * Retry / Switch model / Sign in / Compact buttons match the true cause instead of falling through to server.js's
 * broad `/auth/i` substring check.
 */
export function antigravityErrorInfo(message, failure = null) {
  const text = String(message ?? '').trim()
  if (!text) return null
  const api = parseApiErrorBody(text)
  const rpcCode = Number.isInteger(failure?.code) && failure.code >= 400 && failure.code < 600 ? failure.code : null
  const statusMatch = /(?:^|\b(?:HTTP(?:\/\d(?:\.\d)?)?|code|status(?:\s*code)?)\s*:?\s*)(4\d{2}|5\d{2})\b/i.exec(text)
    ?? /\b(400|401|402|403|404|413|429|500|502|503|504|529)\s+(?:INVALID_ARGUMENT|UNAUTHENTICATED|PERMISSION_DENIED|NOT_FOUND|RESOURCE_EXHAUSTED|UNAVAILABLE|INTERNAL|BAD_REQUEST|UNAUTHORIZED|FORBIDDEN|TOO MANY REQUESTS|SERVICE UNAVAILABLE|OVERLOADED)\b/i.exec(text)
  const textCode = statusMatch ? Number(statusMatch[1]) : null
  const code = Number.isInteger(api?.code) && api.code >= 400 && api.code < 600 ? api.code : (rpcCode ?? textCode)
  const reasons = [api?.status, ...(Array.isArray(api?.details) ? api.details.map((d) => d?.reason) : [])].filter((r) => typeof r === 'string' && r)
  const said = typeof api?.message === 'string' && api.message.trim() ? api.message.trim() : null
  const shown = said ?? (api ? 'Antigravity refused the request.' : text)
  const additionalDetails = api ? [code ? `Antigravity API ${code}` : null, ...new Set(reasons)].filter(Boolean).join(' · ') || null : null
  const named = (codexErrorInfo) => ({ codexErrorInfo, message: shown, ...(additionalDetails ? { additionalDetails } : {}) })

  if (reasons.some((r) => /^(?:API_KEY_INVALID|API_KEY_EXPIRED|UNAUTHENTICATED|ACCESS_TOKEN_EXPIRED|ACCESS_TOKEN_TYPE_UNSUPPORTED)$/.test(r))
    || code === 401
    || STRICT_AUTH_ERROR.test(text)) {
    return named('unauthorized')
  }
  if (reasons.includes('RESOURCE_EXHAUSTED')
    || /\b(?:RESOURCE_EXHAUSTED|TerminalQuotaError)\b|exhausted your (?:daily |weekly )?quota|exhausted your capacity|quota (?:exceeded|exhausted)|exceeded your (?:current )?(?:token )?quota|insufficient (?:account )?balance|usage limit (?:reached|exceeded)/i.test(text)) {
    return named('usageLimitExceeded')
  }
  if (code === 429 || /rate limit(?:ed| exceeded)?|too many requests|requests per minute|\b(?:RPM|TPM) limit\b/i.test(text)) {
    return named('rateLimitExceeded')
  }
  if (code === 503 || code === 529 || reasons.includes('UNAVAILABLE') || /\b(?:UNAVAILABLE|overloaded)\b|service (?:is )?(?:temporarily )?unavailable|model is overloaded/i.test(text)) {
    return named('serverOverloaded')
  }
  if (/context (?:window|length) (?:exceeded|limit|full)|exceeds? (?:the )?(?:maximum )?(?:context|token) (?:window|length|limit)|input token count.*exceeds|prompt is too long|maximum context length/i.test(text)) {
    return named('contextWindowExceeded')
  }
  if (code === 403 || reasons.includes('PERMISSION_DENIED') || /\bPERMISSION_DENIED\b/i.test(text)) {
    return named({ httpConnectionFailed: { httpStatusCode: 403 } })
  }
  if (code === 413) {
    return named({ httpConnectionFailed: { httpStatusCode: 413 } })
  }
  if ((code >= 500 && code < 600) || reasons.includes('INTERNAL') || /\bINTERNAL\b|internal (?:server )?error|bad gateway|gateway timeout/i.test(text)) {
    return named('internalServerError')
  }
  if (/^(?:terminated|fetch failed|socket hang up|other side closed)$|stream reading error|unexpected EOF|ECONNRESET|ETIMEDOUT|ECONNREFUSED|ENOTFOUND|EAI_AGAIN|UND_ERR_|transport error.*(?:connection|timeout|closed|eof|reset)/i.test(text)) {
    return named({ responseStreamDisconnected: { httpStatusCode: null } })
  }
  if (api && code >= 400) {
    return named(code === 400 ? 'badRequest' : { httpConnectionFailed: { httpStatusCode: code } })
  }
  // Prevent server.js's broad `/auth/i` fallback from misclassifying non-auth errors mentioning "auth" (e.g. "auth.ts", "author").
  if (/auth/i.test(text)) return named('other')
  return null
}

export default {
  id: 'antigravity',
  name: 'Antigravity',
  engine: 'antigravity',
  packageNames: [],
  binaryNames: ['agy'],
  helpPattern: /antigravity|Usage of agy/i,
  acpArgs: ['acp', '--disable-telemetry'],
  clientCapabilities: { fs: { readTextFile: true, writeTextFile: true }, terminal: false, elicitation: { form: {} } },
  stopSignal: 'SIGTERM',
  home: homeOf,
  agentPaths: (env) => [
    homeOf(env),
    geminiDirOf(env),
    path.join(env.HOME || os.homedir(), 'Library', 'Application Support', 'antigravity'),
  ],
  modeIds: { plan: 'plan', default: 'default' },
  // agy acp advertises `/compact` in available_commands_update and compacts the conversation (writing a checkpoint step
  // 23 and lowering usage_update.used), accepting optional trailing instructions (`/compact <instructions>`).
  compactCommand: '/compact',
  compactInstructions: true,
  contextWindow: () => CONTEXT_WINDOW,
  modelParams: false,
  preferConfigModels: true,
  // `agy acp` answers its first request ~7 s late and launches the same whatever the session's settings: server.js
  // keeps one warm process for the next thread/start (/clear, New session).
  spareHost: true,
  // agy acp reads the folder from session/new only (shell cwd, project skills, AGENTS.md), so the warm process serves a
  // New session in any folder whose sandbox profile doesn't name the folder (Bypass, read-only).
  spareAnyFolder: true,
  // No chrome-devtools server (its 33 definitions, ~32k characters, go out with every model request): the app's preview
  // tools (code_desktop load_tools "preview") click, type, read, screenshot and evaluate on the Preview pane instead.
  devtoolsServer: false,
  // agy keeps about 192,000 bytes of one user message and cuts the rest ("<truncated N bytes>"): /btw's transcript
  // stays under that, with room for agy's own wrapping.
  sideQuestionMaxBytes: 180_000,
  sessionFeatures: { deleteHistory: true },
  deleteSession(ctx, sessionId, _cwd, options = {}) {
    const descendants = collectAntigravityDescendantIds(ctx?.env ?? process.env, sessionId, options?.childIds)
    let removed = false
    for (const id of [sessionId, ...descendants]) {
      if (removeAntigravitySessionFiles(ctx?.env ?? process.env, id)) removed = true
    }
    return removed
  },
  configFile: (env) => userSettingsFile(env),
  presentModels: (rows) => antigravityModelRows(rows),

  authHint(_ctx, message) {
    const text = String(message ?? '').trim()
    if (!text) return null
    if (STRICT_AUTH_ERROR.test(text)) {
      return 'Sign in with Google from the account menu, or add a Gemini API key in Settings.'
    }
    if (/auth/i.test(text)) {
      const info = antigravityErrorInfo(text)
      return { message: info?.message ?? text, codexErrorInfo: info?.codexErrorInfo ?? 'other' }
    }
    return null
  },

  errorInfo(message, failure) {
    return antigravityErrorInfo(message, failure)
  },

  stopReasons: {
    max_tokens: { note: 'The reply hit the output token limit.' },
    max_turn_requests: { note: 'The turn hit Antigravity’s step limit.' },
  },

  beforeLoad(ctx, sessionId) {
    if (ctx?.env && typeof sessionId === 'string' && sessionId) boundedSet(sessionEnvs, sessionId, ctx.env)
  },

  historyPlan(ctx, sessionId) {
    if (typeof sessionId !== 'string' || !sessionId) return null
    const thread = replayThreads.get(sessionId) ?? null
    replayThreads.delete(sessionId)
    if (thread && ctx?.env) thread.agyEnv = ctx.env
    if (thread?.projector?.turns?.length) {
      normalizeAntigravityReplayedTurns(thread.projector.turns, { env: ctx?.env ?? sessionEnvs.get(sessionId) ?? null, sessionId })
    }
    return null
  },

  classify(call, ctx) {
    const name = antigravityToolName(call)
    const args = call?.rawInput && typeof call.rawInput === 'object' ? call.rawInput : {}
    if (/^mcp_/i.test(name)) {
      const servers = ctx?.mcpServerNames?.() ?? []
      const server = servers.filter((candidate) => name.startsWith(`mcp_${candidate}_`)).sort((a, b) => b.length - a.length)[0]
      if (server) return { type: 'mcp', server, tool: name.slice(`mcp_${server}_`.length) }
      const [, first, ...rest] = name.split('_')
      return { type: 'mcp', server: first, tool: rest.join('_') || call.title }
    }
    if (name === 'run_workflow') return { type: 'other', tool: 'run_workflow' }
    if (name === 'update_steps') return { type: 'other', tool: 'update_steps' }
    if (name === 'invoke_subagent' || isSwarmAdd(name, args)) {
      return {
        type: 'subagent',
        prompt: cleanStr(args.Prompt ?? args.brief ?? args.prompt),
        label: cleanStr(args.Role ?? args.name ?? args.title ?? call?.title),
      }
    }
    if (name === 'search_web') return { type: 'webSearch' }
    if (name === 'read_file') return { type: 'read' }
    if (name === 'edit_file' || name === 'write_file') return { type: 'edit' }
    if (name === 'run_command') return { type: 'execute', command: cleanStr(args.CommandLine ?? args.command), description: cleanStr(args.toolSummary ?? args.description) }
    if (name && BUILTIN_TOOL_SET.has(name)) return { type: 'other', tool: name }
    return null
  },

  /**
   * run_command calls followed while they run (thread.agyCommands); once moved to Background tasks (backgroundShown),
   * their late updates (completed, or failed when stopped) stay out of the turn that is running then.
   */
  filterUpdate(update, thread, opts) {
    const kind = update?.sessionUpdate
    // A sub-agent's call agy relays on the root session ("<its conversation id>:<call id>": its commands and file edits):
    // its own child thread, never the root's turn (nor the root's background commands).
    const owner = thread?.id && (kind === 'tool_call' || kind === 'tool_call_update') ? antigravityCallOwner(update.toolCallId, thread.id) : null
    if (owner) {
      const delegate = thread?.delegates?.get(owner)
      const recorded = thread?.agySubagentCalls?.get(owner)
      return {
        child: {
          key: owner,
          childId: owner,
          parentToolCallId: delegate?.callId ?? recorded?.callId ?? null,
          label: recorded?.label ?? null,
          background: true,
        },
        update,
      }
    }
    // Historical replay (session/load) must never pollute live runtime background tracking maps.
    if (opts?.replay) {
      if (thread?.id && thread?.projector) boundedSet(replayThreads, thread.id, thread)
      if (kind === 'usage_update' && Number.isFinite(update.used) && thread?.id) {
        const env = thread.agyEnv ?? sessionEnvs.get(thread.id) ?? null
        const ck = env ? readLatestCheckpointInfo(env, thread.id) : null
        if (ck?.atLatestCheckpoint && (ck.ckSum === update.used || (ck.prevUsed !== null && update.used >= ck.prevUsed))) {
          if (Number.isFinite(ck.postUsed) && ck.postUsed > 0) return { update: { ...update, used: ck.postUsed } }
          return { drop: true }
        }
      }
      return { update }
    }
    syncHostState(thread)
    if (thread && kind === 'agent_message_chunk') thread.agyTurnReplied = true
    else if (thread && kind === 'tool_call') thread.agyTurnReplied = false
    if (thread && kind === 'usage_update' && Number.isFinite(update.used)) {
      const env = thread.agyEnv ?? sessionEnvs.get(thread.id) ?? null
      if (thread.compaction) {
        const preUsed = Number.isFinite(thread.agyPreCompactUsed) && thread.agyPreCompactUsed > 0
          ? thread.agyPreCompactUsed
          : (Number.isFinite(thread.usage?.contextUsed) && thread.usage.contextUsed > 0 ? thread.usage.contextUsed : null)
        const ck = env ? readLatestCheckpointInfo(env, thread.id) : null
        const effectivePre = preUsed ?? ck?.prevUsed ?? ck?.lastUsageUsed ?? null
        const inflated = Boolean(
          (ck?.atLatestCheckpoint && ck.ckSum === update.used)
          || (effectivePre !== null && update.used >= effectivePre),
        )
        if (inflated) return { drop: true }
        thread.agyCompactionUsageSeen = true
        thread.agyCompactPostUsed = update.used
        return { update }
      }
      if (env && thread.id) {
        const ck = readLatestCheckpointInfo(env, thread.id)
        if (ck?.atLatestCheckpoint && ck.ckSum === update.used) {
          if (Number.isFinite(ck.postUsed) && ck.postUsed > 0) return { update: { ...update, used: ck.postUsed } }
          return { drop: true }
        }
      }
    }
    if (thread && (kind === 'tool_call' || kind === 'tool_call_update') && update.toolCallId) {
      const id = String(update.toolCallId)
      const ended = update.status === 'completed' || update.status === 'failed'
      const moved = thread.agyBackground?.get(id)
      if (moved) {
        const taskId = extractTaskId(update)
        if (taskId) moved.taskId = taskId
        if (ended) moved.ended = true
        return { drop: true }
      }
      // Track invoke_subagent / swarm(action:'add') calls so relayed worker calls bind to their launch call & label.
      const callName = antigravityToolName(update)
      const args = update.rawInput && typeof update.rawInput === 'object' ? update.rawInput : null
      const tracked = thread.agyLaunchCalls?.get(id)
      const launchName = callName || tracked?.name || ''
      const launchArgs = args ?? tracked?.args ?? null
      if (launchName === 'invoke_subagent' || isSwarmAdd(launchName, launchArgs)) {
        thread.agyLaunchCalls ??= new Map()
        thread.agyLaunchCalls.set(id, { name: launchName, args: launchArgs })
        const children = extractSubagentChildrenFromCall(thread.id, { toolCallId: id, name: launchName, rawInput: launchArgs, content: update.content, rawOutput: update.rawOutput })
        if (children.length) {
          thread.agySubagentCalls ??= new Map()
          for (const child of children) thread.agySubagentCalls.set(child.id, { callId: id, label: child.label ?? null })
        }
        if (ended) thread.agyLaunchCalls.delete(id)
      } else if (callName === 'swarm' && args && !isSwarmAdd(callName, args)) {
        thread.agyLaunchCalls?.delete(id)
      }
      // A run_workflow call runs as long as its workflow (agy holds the prompt for it too): followed like a command.
      if (callName === 'run_workflow' || thread.agyWorkflows?.has(id)) {
        const wfTaskId = extractTaskId(update)
        if (wfTaskId) {
          thread.agyWorkflowTaskIds ??= new Map()
          thread.agyWorkflowTaskIds.set(id, wfTaskId)
        }
        if (thread.detachedWorkflows?.has(id)) {
          if (ended) {
            thread.agyWorkflows?.delete(id)
            thread.agyWorkflowTaskIds?.delete(id)
          }
          return { update }
        }
        thread.agyWorkflows ??= new Set()
        if (ended) {
          thread.agyWorkflows.delete(id)
          thread.agyWorkflowTaskIds?.delete(id)
        } else {
          thread.agyWorkflows.add(id)
        }
        return { update }
      }
      // A schedule call creates a background timer/cron job inside the agy process; tool status 'completed' settles the
      // tool call row (`ended: true`) while the schedule itself stays active until it finishes, is killed, or host exits.
      if (isSchedule(update) || thread.agySchedules?.has(id)) {
        thread.agySchedules ??= new Map()
        if (update.status === 'failed') {
          thread.agySchedules.delete(id)
        } else {
          const prev = thread.agySchedules.get(id) ?? {
            id,
            startedAt: Date.now(),
            ended: false,
            taskId: null,
            kind: 'unknown',
            durationMs: null,
            isDaemon: false,
            maxIterations: null,
            firesObserved: 0,
            seenFireTurns: new Set(),
            timerCondition: null,
            conditionMet: false,
            createdTurnId: thread.projector?.activeTurn?.id ?? null,
            createdTurnCount: thread.projector?.turns?.length ?? 0,
            settledDelegatesAtStart: new Set([...(thread.delegates ?? [])].filter(([, d]) => isTerminalDelegateStatus(d?.status)).map(([k]) => k)),
            endedBgAtStart: new Set([...(thread.agyBackground ?? [])].filter(([, bg]) => bg?.ended).map(([k]) => k)),
            dbStepSeenRunning: false,
          }
          const raw = (update.rawInput && typeof update.rawInput === 'object' ? update.rawInput : null)
            ?? (update.args && typeof update.args === 'object' ? update.args : null)
          if (raw) {
            const cron = cleanStr(raw.CronExpression ?? raw.cronExpression)
            const dur = Number(raw.DurationSeconds ?? raw.durationSeconds)
            if (cron) prev.kind = 'cron'
            else if (Number.isFinite(dur) && dur > 0) {
              prev.kind = 'timer'
              prev.durationMs = dur * 1000
            }
            if (raw.IsDaemon === true || raw.isDaemon === true) prev.isDaemon = true
            const maxIter = Number(raw.MaxIterations ?? raw.maxIterations)
            if (Number.isInteger(maxIter) && maxIter > 0) prev.maxIterations = maxIter
            const cond = cleanStr(raw.TimerCondition ?? raw.timerCondition)
            if (cond) prev.timerCondition = cond
          }
          const taskId = extractTaskId(update)
          if (taskId) prev.taskId = taskId
          if (update.status === 'completed') prev.ended = true
          thread.agySchedules.set(id, prev)
        }
        return { update }
      }
      // manage_task: hold parameters until `completed`; never mutate state on `in_progress` or `failed`, and never
      // wipe an unrelated active schedule whose known taskId differs from the killed task.
      if (isManageTask(update) || thread.agyManageTasks?.has(id)) {
        const raw = (update.rawInput && typeof update.rawInput === 'object' ? update.rawInput : null)
          ?? (update.args && typeof update.args === 'object' ? update.args : null)
        const prevMt = thread.agyManageTasks?.get(id)
        const action = cleanStr(raw?.Action ?? raw?.action)?.toLowerCase() ?? prevMt?.action ?? null
        const taskId = cleanStr(raw?.TaskId ?? raw?.taskId) ?? prevMt?.taskId ?? null
        if (!ended) {
          thread.agyManageTasks ??= new Map()
          thread.agyManageTasks.set(id, { action, taskId })
        } else {
          thread.agyManageTasks?.delete(id)
          if (update.status === 'completed') {
            const outText = extractUpdateText(update)
            const targetId = taskId ?? extractTaskId(update)
            if (action === 'kill') {
              if (targetId) {
                let matchedSched = false
                let matchedOther = false
                if (thread.agySchedules?.size) {
                  for (const [schedId, entry] of [...thread.agySchedules.entries()]) {
                    if (schedId === targetId || (entry.taskId && entry.taskId === targetId)) {
                      thread.agySchedules.delete(schedId)
                      matchedSched = true
                    }
                  }
                }
                if (thread.agyBackground?.size) {
                  for (const [bgId, entry] of thread.agyBackground) {
                    if (!entry.ended && (bgId === targetId || (entry.taskId && entry.taskId === targetId))) {
                      entry.ended = true
                      matchedOther = true
                    }
                  }
                }
                if (thread.agyCommands?.size) {
                  for (const [cmdId, entry] of [...thread.agyCommands.entries()]) {
                    if (cmdId === targetId || (entry.taskId && entry.taskId === targetId)) {
                      thread.agyCommands.delete(cmdId)
                      matchedOther = true
                    }
                  }
                }
                if (thread.agyWorkflows?.size || thread.agyWorkflowTaskIds?.size) {
                  if (thread.agyWorkflows?.has(targetId)) {
                    thread.agyWorkflows.delete(targetId)
                    thread.agyWorkflowTaskIds?.delete(targetId)
                    matchedOther = true
                  } else if (thread.agyWorkflowTaskIds?.size) {
                    for (const [wfId, wfTaskId] of [...thread.agyWorkflowTaskIds.entries()]) {
                      if (wfTaskId === targetId) {
                        thread.agyWorkflows?.delete(wfId)
                        thread.agyWorkflowTaskIds.delete(wfId)
                        matchedOther = true
                      }
                    }
                  }
                }
                // Only fall back to clearing a sole schedule when its own taskId is unknown and no other unlabelled
                // background command/workflow could be the kill target.
                if (!matchedSched && !matchedOther && thread.agySchedules?.size === 1) {
                  const [[soleId, soleEntry]] = [...thread.agySchedules.entries()]
                  const hasOtherLiveBg = [...(thread.agyBackground?.values() ?? [])].some((e) => !e.ended && !e.taskId)
                    || [...(thread.agyCommands?.values() ?? [])].some((e) => !e.taskId)
                    || (thread.agyWorkflows?.size ?? 0) > 0
                  if (!soleEntry.taskId && !hasOtherLiveBg) thread.agySchedules.delete(soleId)
                }
              } else {
                thread.agySchedules?.clear()
              }
            } else if (action === 'list') {
              if (/\bno\s+(?:running|active)\s+tasks?\b|\b0\s+running\s+tasks?\b|^\s*\[\s*\]\s*$|\(none\)|no background tasks/i.test(outText)) {
                thread.agySchedules?.clear()
                thread.agyCommands?.clear()
                if (thread.agyBackground) for (const entry of thread.agyBackground.values()) entry.ended = true
              }
            } else if (action === 'status' && targetId) {
              const terminalStatus = /\b(?:completed|finished|stopped|killed|cancelled|canceled|exited|expired|not found|no such task)\b/i.test(outText)
                && !/\b(?:running|active|pending|scheduled)\b/i.test(outText)
              if (terminalStatus) {
                for (const [schedId, entry] of [...(thread.agySchedules ?? [])]) {
                  if (schedId === targetId || entry.taskId === targetId) thread.agySchedules.delete(schedId)
                }
                for (const [bgId, entry] of thread.agyBackground ?? []) {
                  if (!entry.ended && (bgId === targetId || entry.taskId === targetId)) entry.ended = true
                }
                for (const [cmdId, entry] of [...(thread.agyCommands ?? [])]) {
                  if (cmdId === targetId || entry.taskId === targetId) thread.agyCommands.delete(cmdId)
                }
              }
            }
          }
        }
        return { update }
      }
      if (isRunCommand(update) || thread.agyCommands?.has(id)) {
        thread.agyCommands ??= new Map()
        if (ended) thread.agyCommands.delete(id)
        else {
          const specific = cleanStr(update.rawInput?.CommandLine) ?? cleanStr(update.args?.CommandLine)
          const description = cleanStr(update.rawInput?.toolSummary ?? update.rawInput?.description ?? update.args?.toolSummary ?? update.args?.description)
          const taskId = extractTaskId(update)
          const existing = thread.agyCommands.get(id)
          if (!existing) {
            const command = specific ?? cleanStr(update.title) ?? 'Background command'
            thread.agyCommands.set(id, { command, startedAt: Date.now(), ...(description ? { description } : {}), ...(taskId ? { taskId } : {}) })
          } else {
            if (specific && (!existing.command || GENERIC_CMD_TITLE.test(existing.command))) existing.command = specific
            if (description && !existing.description) existing.description = description
            if (taskId) existing.taskId = taskId
          }
        }
      }
    }
    return { update }
  },

  // In `agy acp`, `session/cancel` unconditionally calls `ForceStopTree` (`killBackgroundTasks = true`), which stops
  // every background `run_workflow` task in the conversation tree.
  cancelKillsDetachedWorkflows: true,

  backgroundIdleDelay(_ctx, thread) {
    const hasWorkflow = (thread?.agyWorkflows?.size ?? 0) > 0 || (thread?.detachedWorkflows?.size ?? 0) > 0
    if (hasWorkflow && (thread?.agyTurnReplied || thread?.agentTurn?.sawReply || thread?.compaction)) return 300
    return null
  },

  /**
   * The root agent idle while commands/workflows/schedules/sub-agents run in the background: { calls } names the turn's
   * calls agy backgrounded; null while it works or nothing runs in the background.
   */
  backgroundIdle(ctx, thread) {
    syncHostState(thread)
    if (ctx?.env && thread) thread.agyEnv = ctx.env
    // agy also holds the root's prompt open while its sub-agents, detached workflows, or scheduled tasks work.
    const agents = [...(thread?.delegates?.values() ?? [])].some((entry) => entry.polled && entry.status === 'running')
    const workflows = (thread?.agyWorkflows?.size ?? 0) > 0 || (thread?.detachedWorkflows?.size ?? 0) > 0
    const schedules = thread?.agySchedules?.size > 0
    const commands = thread?.agyCommands?.size > 0 || [...(thread?.agyBackground?.values() ?? [])].some((entry) => !entry.ended)
    const compacting = Boolean(thread?.compaction || (!thread?.prompt && thread?.detachedPrompt?.suppressedAfterCancel && thread.detachedPrompt.compaction))
    if (!agents && !workflows && !schedules && !commands && !compacting) return null
    const state = antigravityBackgroundState(ctx.env, thread.id)
    // `/compact` ends on a finished STEP_CHECKPOINT (23) rather than STEP_PLANNER_RESPONSE (15), while a normal turn
    // can run auto-compaction mid-turn and must NOT detach until its STEP_PLANNER_RESPONSE finishes.
    const atRest = compacting ? Boolean(state?.checkpointDone) : Boolean(state?.idle)
    if (!atRest) return null
    // Guard against stale `[STEP_PLANNER_RESPONSE, STEP_STATUS_DONE]` (or an earlier `STEP_CHECKPOINT`) left over from
    // a previous turn while the current turn is still thinking/compacting before writing its own DB steps.
    if (Number.isInteger(thread?.agyIdleBaseIdx)) {
      const advanced = Number.isInteger(state.lastIdx) && state.lastIdx > thread.agyIdleBaseIdx
      const file = path.join(homeOf(ctx.env), 'conversations', `${thread.id}.db`)
      const rewrittenWithReply = !compacting
        && Number.isInteger(state.lastIdx)
        && state.lastIdx === thread.agyIdleBaseIdx
        && Boolean(thread.agyTurnReplied)
        && Number.isFinite(thread.agyIdleBaseMtime)
        && dbTouchedMs(file) > thread.agyIdleBaseMtime
      if (!advanced && !rewrittenWithReply) return null
    }
    if (schedules) pruneSettledSchedules(thread, state, ctx.env)
    const activeSchedules = (thread?.agySchedules?.size ?? 0) > 0 && state.runningSchedules > 0
    if (!state.running && !agents) return null
    if (!agents && !workflows && !commands && !activeSchedules && !compacting) return null
    const notice = 'Running in the background (Background tasks). Antigravity reports here when it ends.'
    // A running workflow's call: its run goes on in the background (server.js: its card keeps following it).
    const workflowNotice = 'The workflow runs in the background; its card shows its progress and result.'
    const scheduleNotice = 'Scheduled task is active in the background. Antigravity notifies here when it triggers.'
    return {
      calls: [
        ...[...(thread.agyCommands?.keys() ?? [])].map((toolCallId) => ({ toolCallId, notice })),
        ...[...(thread.agyWorkflows ?? [])].map((toolCallId) => ({ toolCallId, notice: workflowNotice })),
        ...(activeSchedules ? [...(thread.agySchedules?.values() ?? [])].filter((entry) => !entry.ended).map((entry) => ({ toolCallId: entry.id, notice: scheduleNotice })) : []),
      ],
    }
  },

  backgroundShown(thread, ids, ctx) {
    syncHostState(thread)
    thread.agyBackground ??= new Map()
    const claimed = new Set([...thread.agyBackground.values()].filter((e) => !e.ended && Number.isInteger(e.pgid)).map((e) => e.pgid))
    const env = ctx?.env ?? thread.agyEnv ?? null
    const dbState = env && thread?.id ? antigravityBackgroundState(env, thread.id) : null
    if (dbState && Number.isInteger(dbState.lastIdx)) {
      thread.agyIdleBaseIdx = dbState.lastIdx
      thread.agyIdleBaseMtime = dbTouchedMs(path.join(homeOf(env), 'conversations', `${thread.id}.db`))
      thread.agyTurnReplied = false
    }
    const pendingBind = []
    for (const id of ids) {
      thread.agyWorkflows?.delete(id)
      const sched = thread.agySchedules?.get(id)
      if (sched) sched.ended = true
      const entry = thread.agyCommands?.get(id)
      if (!entry) continue
      thread.agyCommands.delete(id)
      const moved = { ...entry, ended: false }
      const dbEnded = Boolean(dbState && (
        (dbState.runningCommands ?? dbState.running) === 0
        || (dbState.runningCommandIds instanceof Set && !dbState.runningCommandIds.has(id))
      ))
      if (dbEnded) {
        moved.ended = true
        thread.agyBackground.set(id, moved)
        continue
      }
      thread.agyBackground.set(id, moved)
      pendingBind.push(moved)
    }
    const hostPid = thread.host?.child?.pid
    const own = pendingBind.length > 0 && hostPid ? hostCommandGroups(hostPid) : []
    if (own.length && pendingBind.length) {
      for (const moved of pendingBind) {
        const groups = commandGroups(hostPid, moved.command, { own, exactOnly: true }).filter((pgid) => !claimed.has(pgid))
        if (groups.length) {
          moved.pgid = groups[0]
          moved.seenAlive = true
          claimed.add(moved.pgid)
        }
      }
      for (const moved of pendingBind) {
        if (Number.isInteger(moved.pgid)) continue
        const groups = commandGroups(hostPid, moved.command, { own }).filter((pgid) => !claimed.has(pgid))
        if (groups.length) {
          moved.pgid = groups[0]
          moved.seenAlive = true
          claimed.add(moved.pgid)
        }
      }
    }
  },

  /** Native `schedule` timers/crons and detached `run_workflow` tasks live inside the `agy acp` process: keep loaded. */
  keepLoaded(thread) {
    syncHostState(thread)
    if (thread && 'host' in thread && (!thread.host || thread.host.exited)) return false
    pruneSettledSchedules(thread, null)
    return (thread?.agySchedules?.size ?? 0) > 0 || (thread?.detachedWorkflows?.size ?? 0) > 0
  },

  /** Clean up non-daemon schedules and in-flight commands after `session/cancel` / `turn/interrupt`. */
  onInterrupt(thread, ctx = null) {
    if (!thread) return
    const env = ctx?.env ?? thread.agyEnv ?? null
    const state = env && thread.id ? antigravityBackgroundState(env, thread.id) : null
    cleanupInterruptedTurnState(thread, state)
  },

  /** Sync in-process schedule tracking against the host liveness and conversation DB before unsubscribe/restart/list checks. */
  refreshBackground(ctx, thread, host) {
    if (!thread) return
    if (ctx?.env) thread.agyEnv = ctx.env
    syncHostState(thread)
    if (!host && (!thread.host || thread.host.exited)) {
      clearHostBackground(thread)
      thread.agyHost = null
      return
    }
    const lastTurn = thread.projector?.turns?.at(-1) ?? null
    const justInterrupted = Boolean(
      lastTurn?.status === 'interrupted'
      && lastTurn.id
      && lastTurn.id !== thread.agyLastHandledInterruptTurnId
      && !thread.running
      && !thread.detachedPrompt,
    )
    const needsDb = Boolean(thread.agySchedules?.size || justInterrupted || (thread.agyCommands?.size && !thread.running && !thread.detachedPrompt))
    if (!needsDb) return
    const state = ctx?.env && thread.id ? antigravityBackgroundState(ctx.env, thread.id) : null
    if (justInterrupted) {
      thread.agyLastHandledInterruptTurnId = lastTurn.id
      cleanupInterruptedTurnState(thread, state)
    } else if (thread.agyCommands?.size && !thread.running && !thread.detachedPrompt && lastTurn && lastTurn.status !== 'inProgress') {
      const runningCmds = state?.runningCommandIds instanceof Set ? state.runningCommandIds : null
      for (const id of [...thread.agyCommands.keys()]) {
        if (!runningCmds || !runningCmds.has(id)) thread.agyCommands.delete(id)
      }
    }
    if (thread.agySchedules?.size) pruneSettledSchedules(thread, state, ctx?.env ?? null)
  },

  clearBackground(thread) {
    clearHostBackground(thread)
    if (thread) thread.agyHost = null
  },

  onHostExit(thread) {
    clearHostBackground(thread)
    if (thread) thread.agyHost = null
  },

  /** Background tasks: the moved commands agy has not reported ended (all of them end with its process). */
  backgroundProcesses(thread, ctx) {
    syncHostState(thread)
    const out = []
    const entries = [...(thread?.agyBackground ?? [])]
    if (!entries.length) return out
    if (!thread.host || thread.host.exited) {
      for (const [, entry] of entries) {
        if (!entry.ended) entry.ended = true
      }
      return out
    }
    const liveEntries = entries.filter(([, e]) => !e.ended)
    if (!liveEntries.length) return out
    const hostPid = thread.host?.child?.pid
    const claimed = new Set()
    const aliveKnown = new Set()
    for (const [, entry] of liveEntries) {
      if (Number.isInteger(entry.pgid) && groupAlive(entry.pgid)) {
        claimed.add(entry.pgid)
        aliveKnown.add(entry.pgid)
      }
    }
    let own = null
    const getOwn = () => {
      if (own === null) own = hostPid ? hostCommandGroups(hostPid) : []
      return own
    }
    let dbState
    const getDbState = () => {
      if (dbState === undefined) dbState = thread?.id ? antigravityBackgroundState(ctx?.env ?? thread.agyEnv ?? process.env, thread.id) : null
      return dbState
    }
    for (const [id, entry] of liveEntries) {
      let osPid = null
      if (Number.isInteger(entry.pgid)) {
        if (aliveKnown.has(entry.pgid)) {
          entry.seenAlive = true
          osPid = entry.pgid
        } else {
          entry.ended = true
          continue
        }
      } else {
        const state = getDbState()
        const dbEnded = Boolean(state && (
          (state.runningCommands ?? state.running) === 0
          || (state.runningCommandIds instanceof Set && !state.runningCommandIds.has(id))
        ))
        if (dbEnded) {
          entry.ended = true
          continue
        }
        // agy may never report a backgrounded command's end: bind an unclaimed process group, or verify via DB on cold start.
        const hostOwn = getOwn()
        const groups = hostOwn.length ? commandGroups(hostPid, entry.command, { own: hostOwn }).filter((pgid) => !claimed.has(pgid)) : []
        if (groups.length) {
          entry.pgid = groups[0]
          entry.seenAlive = true
          claimed.add(entry.pgid)
          osPid = entry.pgid
        } else if (entry.seenAlive) {
          entry.ended = true
          continue
        }
      }
      out.push({ itemId: id, processId: id, command: entry.command, ...(entry.description ? { description: entry.description } : {}), cwd: thread.cwd ?? null, osPid, startedAtMs: entry.startedAt ?? null })
    }
    return out
  },

  /** ACP has no per-task stop (session/cancel ends them all): the command's own process group is stopped. */
  stopBackground(thread, processId) {
    syncHostState(thread)
    const id = String(processId)
    const entry = thread.agyBackground?.get(id)
    if (!entry || entry.ended) return false
    if (Number.isInteger(entry.pgid)) {
      if (!groupAlive(entry.pgid)) { entry.ended = true; return true }
      const stopped = stopGroup(entry.pgid)
      if (stopped) { entry.ended = true; return true }
      if (!groupAlive(entry.pgid)) { entry.ended = true; return true }
      return false
    }
    if (thread.agyEnv && thread.id) {
      const state = antigravityBackgroundState(thread.agyEnv, thread.id)
      if (state && ((state.runningCommands ?? state.running) === 0 || (state.runningCommandIds instanceof Set && !state.runningCommandIds.has(id)))) {
        entry.ended = true
        return true
      }
    }
    const hostPid = thread.host?.child?.pid
    const own = hostPid ? hostCommandGroups(hostPid) : []
    const claimed = new Set([...thread.agyBackground.values()].filter((candidate) => candidate !== entry && Number.isInteger(candidate.pgid)).map((candidate) => candidate.pgid))
    const live = [...thread.agyBackground.values()].filter((candidate) => !candidate.ended)
    const groups = commandGroups(hostPid, entry.command, { only: live.length === 1, own }).filter((pgid) => !claimed.has(pgid))
    if (!groups.length) {
      entry.ended = true
      return true
    }
    const stopped = stopGroup(groups[0])
    if (stopped) { entry.ended = true; return true }
    if (!groupAlive(groups[0])) { entry.ended = true; return true }
    return false
  },

  stopAllBackground(thread) {
    thread.agySchedules?.clear()
    if (![...(thread.agyBackground?.values() ?? [])].some((entry) => !entry.ended)) return
    for (const pgid of commandGroups(thread.host?.child?.pid, '', { only: true })) stopGroup(pgid)
    for (const entry of thread.agyBackground.values()) entry.ended = true
  },

  /**
   * invoke_subagent / swarm(action:'add') runs sub-agents as conversations of their own (conversations/<id>.db,
   * loadable with session/load): server.js links them to the call as delegate child threads, { id, label }.
   */
  // call: the live tool call, or { toolCallId, item } for a stored collab item (its call name is gone; the DB decides).
  subagentChildren(ctx, thread, call) {
    const name = antigravityToolName(call)
    const args = call?.rawInput && typeof call.rawInput === 'object' ? call.rawInput : {}
    if (name) {
      if (name !== 'invoke_subagent' && !isSwarmAdd(name, args)) return []
    } else if (call?.item?.type !== 'collabAgentToolCall') {
      return []
    }
    return antigravitySubagentChildren(ctx.env, thread?.id, call)
  },
  subagentChild(ctx, thread, call) {
    return this.subagentChildren(ctx, thread, call)[0] ?? null
  },
  // { orphaned }: the agy process that ran it is gone (the bridge restarted, or the root was closed), so it runs only
  // if the conversation is still being written.
  delegateState: (ctx, id, { orphaned = false } = {}) => antigravitySubagentState(ctx.env, id, orphaned ? { staleMs: 60_000 } : {}),
  /** A sub-agent's token usage so far: cumulative `total` plus latest-step `last` and compaction-aware context fill. */
  delegateUsage(ctx, id) {
    const session = readAntigravitySessionUsage(ctx.env, id)
    const entries = session?.entries ?? []
    if (!entries.length) return null
    const sum = (key) => entries.reduce((total, entry) => total + (Number(entry[key]) || 0), 0)
    const total = {
      inputTokens: sum('inputTokens'),
      cachedInputTokens: sum('cachedInputTokens'),
      outputTokens: sum('outputTokens'),
      reasoningOutputTokens: sum('reasoningOutputTokens'),
    }
    const lastEntry = entries.at(-1)
    const last = {
      inputTokens: Number(lastEntry.inputTokens) || 0,
      cachedInputTokens: Number(lastEntry.cachedInputTokens) || 0,
      outputTokens: Number(lastEntry.outputTokens) || 0,
      reasoningOutputTokens: Number(lastEntry.reasoningOutputTokens) || 0,
    }
    const ctxUsage = this.contextUsage(ctx, id)
    return {
      ...total,
      total,
      last,
      contextUsed: ctxUsage?.used ?? (last.inputTokens + last.outputTokens),
      contextWindow: ctxUsage?.size ?? this.contextWindow(session?.model ?? null),
      model: session?.model ?? null,
    }
  },
  /** A sub-agent's persisted timing, tool uses, model and token usage from its own conversation DB. */
  delegateFacts(ctx, id, { orphaned = false, status = null, live = false } = {}) {
    const terminal = Boolean(status) && status !== 'running' && status !== 'pendingInit'
    const facts = antigravityAgentFacts(ctx.env, id, {
      ...(orphaned ? { staleMs: 60_000 } : {}),
      ...(terminal && !live ? { settled: true } : {}),
    })
    const session = readAntigravitySessionUsage(ctx.env, id)
    if (!facts && !session) return null
    const entries = session?.entries ?? []
    const times = entries.flatMap((entry) => [entry.startedAtMs, entry.completedAtMs]).filter(Number.isFinite)
    const stepsEnd = times.length ? Math.max(...times) : null
    const startedAtMs = facts?.startedAt ?? (times.length ? Math.min(...times) : null)
    const resolvedState = facts?.state && facts.state !== 'running'
      ? facts.state
      : (terminal && !live ? status : facts?.state ?? null)
    const completedAtMs = resolvedState && resolvedState !== 'running' && resolvedState !== 'pendingInit'
      ? (facts?.state && facts.state !== 'running' ? (facts.lastAt ?? null) : (stepsEnd ?? facts?.lastAt ?? null))
      : null
    const durationMs = Number.isFinite(startedAtMs) && Number.isFinite(completedAtMs) ? Math.max(0, completedAtMs - startedAtMs) : null
    const sum = (key) => entries.reduce((total, entry) => total + (Number(entry[key]) || 0), 0)
    const tokens = entries.length
      ? { inputTokens: sum('inputTokens'), cachedInputTokens: sum('cachedInputTokens'), outputTokens: sum('outputTokens'), reasoningOutputTokens: sum('reasoningOutputTokens') }
      : null
    return { startedAtMs, completedAtMs, durationMs, toolUses: facts?.toolCalls ?? 0, model: session?.model ?? null, tokens }
  },
  /** Stops one sub-agent: session/cancel on its own conversation id ends it alone (measured on agy 1.5.21; siblings run on). */
  stopDelegate: async (_ctx, host, id) => { host.notify('session/cancel', { sessionId: id }) },
  /** The sub-agent a root call wakes again: send_message's recipient. */
  delegateWake(call) {
    if (antigravityToolName(call) !== 'send_message') return null
    return cleanStr(String(call?.rawInput?.Recipient ?? '').replace(/^["']|["']$/g, ''))
  },
  /** The conversation whose call a stored item is, when not the session's own (sub-agent calls relayed before this was split). */
  callOwner: (toolCallId, sessionId) => antigravityCallOwner(toolCallId, sessionId),

  toolPlan(_ctx, _sessionId, call) {
    return antigravityToolPlan(call)
  },

  /** run_workflow's approval card: the app's own workflow card (name, phases, script), not a raw command line. */
  approvalTool(call) {
    if (antigravityToolName(call) !== 'run_workflow') return null
    const run = antigravityWorkflowRun(call, null)
    const input = call?.rawInput && typeof call.rawInput === 'object' ? call.rawInput : {}
    const script = readWorkflowScriptForPhases(input), limit = 200_000
    return {
      kind: 'workflow', name: run.name, always: false,
      ...(run.description !== run.name ? { description: run.description } : {}),
      phases: run.workflowProgress.filter((entry) => entry.type === 'workflow_phase').slice(0, 50).map(({ title }) => ({ title })),
      ...(script.trim() ? { script: script.slice(0, limit), ...(script.length > limit ? { scriptTruncated: true } : {}) } : {}),
      // A script file the bridge couldn't read is still named.
      ...(!script.trim() && cleanStr(input.ScriptPath ?? input.scriptPath) ? { note: cleanStr(input.ScriptPath ?? input.scriptPath) } : {}),
    }
  },

  workflowRun(_ctx, call, run, opts) {
    if (antigravityToolName(call) !== 'run_workflow') return undefined
    return antigravityWorkflowRun(call, run, opts)
  },
  /** A running run_workflow's agents: agy's record in the root conversation, each agent read from its own (server.js polls it). */
  async workflowTasks(ctx, _host, threadId, { staleMs = null, settled = false } = {}) {
    const found = readAntigravityWorkflows(ctx.env, threadId)
    const now = Date.now()
    const liveIds = new Set()
    const settledIds = new Set()
    if (found instanceof Map) {
      for (const entry of found.values()) {
        const target = entry?.status === STEP_STATUS_RUNNING ? liveIds : settledIds
        for (const group of entry?.groups ?? []) {
          for (const agent of group.agents ?? []) target.add(agent.id)
        }
      }
    }
    const facts = new Map()
    return {
      found,
      facts: (id, opts = null) => {
        const key = String(id ?? '').toLowerCase()
        const agentSettled = typeof opts?.settled === 'boolean'
          ? (settled || opts.settled)
          : (settled || (settledIds.has(key) && !liveIds.has(key)))
        const cacheKey = `${key}\0${agentSettled ? 1 : 0}`
        if (!facts.has(cacheKey)) {
          facts.set(cacheKey, antigravityAgentFacts(ctx.env, key, { now, staleMs, settled: agentSettled, workflow: true }))
        }
        return facts.get(cacheKey)
      },
    }
  },
  workflowFromTask(run, tasks, { time } = {}) {
    const entry = tasks?.found instanceof Map ? tasks.found.get(run?.callId) : null
    const entrySettled = entry != null && entry.status !== STEP_STATUS_RUNNING
    const readFacts = typeof tasks?.facts === 'function'
      ? (id) => tasks.facts(id, { settled: entrySettled })
      : tasks?.facts
    return antigravityWorkflowFromProgress(run, entry, readFacts, { time })
  },
  /** Whether a relayed call's conversation is one of the session's workflow agents (shown in its workflow card only). */
  workflowAgent: (ctx, sessionId, id) => antigravityWorkflowAgentIds(ctx.env, sessionId).has(String(id).toLowerCase()),
  workflowInterrupted: (run, time = Date.now()) => ({ ...run, status: 'stopped', completedAt: time, durationMs: Number.isFinite(run.startedAt) ? Math.max(0, time - run.startedAt) : undefined, summary: 'Stopped', workflowProgress: cutAgents(run.workflowProgress, 'Stopped before completion', time) }),
  workflowLost: (run, time = Date.now()) => ({ ...run, status: 'failed', completedAt: time, durationMs: Number.isFinite(run.startedAt) ? Math.max(0, time - run.startedAt) : undefined, summary: 'Workflow ended before completion', workflowProgress: cutAgents(run.workflowProgress, 'Workflow ended before completion', time) }),

  /** Snapshot the conversation's SQLite step watermark before each prompt so queued/rapid turns never recount prior steps. */
  beforeTurn(ctx, thread) {
    if (!ctx?.env || !thread?.id) return
    syncHostState(thread)
    thread.agyEnv = ctx.env
    replayThreads.delete(thread.id)
    thread.agyTurnReplied = false
    thread.agyCompactionTurn = Boolean(thread.compaction)
    thread.agyCompactionItemId = thread.compaction?.itemId ?? null
    thread.agyCompactionUsageSeen = false
    thread.agyCompactPostUsed = null
    thread.agyPreCompactUsed = thread.compaction && Number.isFinite(thread.usage?.contextUsed) && thread.usage.contextUsed > 0
      ? thread.usage.contextUsed
      : null
    if (thread.agySchedules?.size) {
      const state = antigravityBackgroundState(ctx.env, thread.id)
      pruneSettledSchedules(thread, state, ctx.env)
    }
    const maxIdx = readAntigravityMaxStepIdx(ctx.env, thread.id)
    if (Number.isInteger(maxIdx)) {
      thread.agyIdleBaseIdx = maxIdx
      thread.agyIdleBaseMtime = dbTouchedMs(path.join(homeOf(ctx.env), 'conversations', `${thread.id}.db`))
      if (!thread.agyTurnUsageMissed) thread.agyTurnBaseIdx = maxIdx
    }
  },

  /** Running turn's cumulative token usage and latest context fill from SQLite steps.metadata. */
  liveTurnUsage(ctx, thread, { since } = {}) {
    if (!ctx || !thread?.id) return null
    const afterIdx = turnAfterIdx(thread)
    const data = readAntigravitySessionUsage(ctx.env, thread.id, { since: since ?? 0, afterIdx, includeModel: false })
    if (!data?.entries?.length) return null
    let inputTokens = 0
    let cachedInputTokens = 0
    let outputTokens = 0
    let reasoningOutputTokens = 0
    for (const entry of data.entries) {
      inputTokens += entry.inputTokens
      cachedInputTokens += entry.cachedInputTokens
      outputTokens += entry.outputTokens
      reasoningOutputTokens += entry.reasoningOutputTokens
    }
    const last = data.entries.at(-1)
    const isCheckpoint = last?.stepType === STEP_CHECKPOINT
    if (isCheckpoint && thread.liveUsage) thread.liveUsage.contextUsed = null
    return {
      usage: { inputTokens, cachedInputTokens, outputTokens, reasoningOutputTokens },
      contextUsed: thread?.agyCompactionUsageSeen || thread?.compaction || isCheckpoint
        ? null
        : (last ? last.inputTokens + last.outputTokens : null),
    }
  },

  /** Turn token usage from the conversation's SQLite steps.metadata (m.9). */
  turnUsage(_result, { ctx, thread, since } = {}) {
    if (!ctx || !thread?.id) return null
    const file = path.join(homeOf(ctx.env), 'conversations', `${thread.id}.db`)
    if (thread.agyCompactionTurn) {
      thread.agyCompactionTurn = false
      const hadReducedAcpUsage = Boolean(thread.agyCompactionUsageSeen)
      const acpPostUsed = thread.agyCompactPostUsed
      const savedPre = thread.agyPreCompactUsed
      const compactItemId = thread.agyCompactionItemId
      thread.agyCompactionItemId = null
      thread.agyPreCompactUsed = null
      thread.agyCompactPostUsed = null
      if (hadReducedAcpUsage) {
        thread.agyCompactionUsageSeen = false
        const maxIdx = readAntigravityMaxStepIdx(ctx.env, thread.id)
        if (Number.isInteger(maxIdx)) recordCompactedFloor(file, maxIdx)
      }
      const lastTurn = thread.projector?.turns?.at(-1) ?? null
      if (lastTurn?.status === 'completed' && Array.isArray(lastTurn.items)) {
        const compactItem = lastTurn.items.find((entry) => entry?.type === 'contextCompaction' && (!compactItemId || entry.id === compactItemId))
        if (compactItem) {
          const ck = readLatestCheckpointInfo(ctx.env, thread.id)
          const preTokens = Number.isFinite(savedPre) && savedPre > 0
            ? savedPre
            : (Number.isFinite(ck?.prevUsed) && ck.prevUsed > 0 ? ck.prevUsed : null)
          const postTokens = hadReducedAcpUsage && Number.isFinite(acpPostUsed) && acpPostUsed >= 0
            ? acpPostUsed
            : (this.contextUsage(ctx, thread.id)?.used ?? null)
          if (preTokens !== null) compactItem.preTokens = preTokens
          if (Number.isFinite(postTokens) && postTokens >= 0 && (preTokens === null || postTokens < preTokens)) {
            compactItem.postTokens = postTokens
          }
        }
      }
    }
    const afterIdx = turnAfterIdx(thread)
    const data = readAntigravitySessionUsage(ctx.env, thread.id, { since: since ?? 0, afterIdx })
    if (data === null) {
      if (fs.existsSync(file)) thread.agyTurnUsageMissed = true
      return null
    }
    thread.agyTurnUsageMissed = false
    if (!data.entries.length) return null
    let inputTokens = 0
    let cachedInputTokens = 0
    let outputTokens = 0
    let reasoningOutputTokens = 0
    for (const entry of data.entries) {
      inputTokens += entry.inputTokens
      cachedInputTokens += entry.cachedInputTokens
      outputTokens += entry.outputTokens
      reasoningOutputTokens += entry.reasoningOutputTokens
    }
    const last = data.entries.at(-1)
    if (last && Number.isInteger(last.idx)) {
      thread.agySettledIdx = Math.max(thread.agySettledIdx ?? -1, last.idx)
    }
    return {
      usage: { inputTokens, cachedInputTokens, outputTokens, reasoningOutputTokens },
      model: data.model ?? thread.model ?? null,
    }
  },

  /**
   * Latest context window fill from the conversation's last model step. When the latest step is a `/compact` or
   * auto-compaction checkpoint (step_type=23), estimates post-compaction context from static prompt/tool breakdown plus
   * summary tokens (clamped below pre-compaction usage), or returns null when no breakdown/payload exists.
   */
  contextUsage(ctx, sessionId) {
    if (!sqlite?.DatabaseSync || typeof sessionId !== 'string' || !sessionId || !ctx?.env) return null
    const file = path.join(homeOf(ctx.env), 'conversations', `${sessionId}.db`)
    if (!fs.existsSync(file)) return null
    let db
    try {
      db = openReadOnlyDb(file)
      let checkpointIdx = null
      try {
        const row = db.prepare('SELECT MAX(idx) AS maxIdx FROM steps WHERE step_type = ?').get(STEP_CHECKPOINT)
        if (Number.isInteger(row?.maxIdx)) checkpointIdx = row.maxIdx
      } catch {}
      const rows = db.prepare('SELECT idx, metadata FROM steps WHERE metadata IS NOT NULL ORDER BY idx DESC').all()
      let last = null
      for (const row of rows) {
        const parsed = parseAntigravityStepUsage(Buffer.from(row.metadata))
        if (!parsed) continue
        last = { idx: row.idx, ...parsed }
        break
      }
      if (!last) return null
      if (Number.isInteger(checkpointIdx) && checkpointIdx >= last.idx) {
        let mcpServerNames = []
        try { mcpServerNames = (this.mcpServers(ctx) ?? []).map((s) => s.name) } catch {}
        const ck = readCheckpointFromDb(db, checkpointIdx, { mcpServerNames })
        if (Number.isFinite(ck?.postUsed) && ck.postUsed > 0) {
          return { used: ck.postUsed, size: CONTEXT_WINDOW, cached: 0, reasoning: 0 }
        }
        return null
      }
      const floor = compactedStepFloor.get(file)
      if (Number.isInteger(floor)) {
        if (last.idx <= floor) return null
        compactedStepFloor.delete(file)
      }
      return {
        used: last.inputTokens + last.outputTokens,
        size: CONTEXT_WINDOW,
        cached: last.cachedInputTokens,
        reasoning: last.reasoningOutputTokens,
      }
    } catch {
      return null
    } finally {
      try { db?.close() } catch {}
    }
  },

  /** Per-category context breakdown from the conversation's latest gen_metadata request snapshot. */
  contextBreakdown(ctx, sessionId) {
    let mcpServerNames = []
    try { mcpServerNames = (this.mcpServers(ctx) ?? []).map((s) => s.name) } catch {}
    return readAntigravityContextBreakdown(ctx.env, sessionId, { mcpServerNames })
  },

  /** External sessions' token usage across ~/.gemini/antigravity-cli/conversations/*.db (for Settings › Usage). */
  usageRecords(ctx, cursor) {
    if (!sqlite?.DatabaseSync) return { cursor: cursor ?? null, records: [] }
    const dir = path.join(homeOf(ctx.env), 'conversations')
    let entries = []
    try { entries = fs.readdirSync(dir).filter((name) => name.endsWith('.db')) } catch { return { cursor: cursor ?? null, records: [] } }
    const prev = cursor && typeof cursor === 'object' ? cursor : {}
    const nextCursor = { ...prev }
    const records = []
    for (const name of entries) {
      const sessionId = name.slice(0, -3)
      const file = path.join(dir, name)
      const touched = dbTouchedMs(file)
      if (!touched) continue
      const mtimeMs = Math.floor(touched)
      let walSize = 0
      try { walSize = fs.statSync(`${file}-wal`).size } catch {}
      const state = prev[sessionId]
      if (state && state.mtimeMs === mtimeMs && (state.walSize ?? 0) === walSize) continue
      const data = readAntigravitySessionUsage(ctx.env, sessionId)
      if (data === null) continue // DB locked (SQLITE_BUSY) or unreadable: never advance cursor so usage is retried.
      if (!data.entries.length) {
        nextCursor[sessionId] = { mtimeMs, walSize, lastIdx: state?.lastIdx ?? -1 }
        continue
      }
      const model = data.model ?? 'antigravity'
      let maxIdx = state?.lastIdx ?? -1
      for (const step of data.entries) {
        if (step.idx <= (state?.lastIdx ?? -1)) continue
        if (step.idx > maxIdx) maxIdx = step.idx
        records.push({
          key: `${sessionId}:${step.idx}`,
          sessionId,
          startedAtMs: step.startedAtMs ?? mtimeMs,
          completedAtMs: step.completedAtMs ?? step.startedAtMs ?? mtimeMs,
          models: {
            [model]: {
              inputTokens: step.inputTokens,
              cachedInputTokens: step.cachedInputTokens,
              outputTokens: step.outputTokens,
              reasoningOutputTokens: step.reasoningOutputTokens,
              requests: 1,
            },
          },
        })
      }
      nextCursor[sessionId] = { mtimeMs, walSize, lastIdx: maxIdx }
    }
    return { cursor: nextCursor, records }
  },

  /** Plan quota windows + banked resets via LanguageServerService (with `agy -p /usage` fallback). */
  async rateLimits(ctx, { force = false, includeResetCredits = false } = {}) {
    if (!ctx?.commandLine && !findAntigravityServerEndpoints(ctx?.env).length) return null
    const acct = this.account(ctx)
    if (acct?.kind !== 'oauth') return null
    const home = homeOf(ctx.env)
    const callEpoch = rateLimitEpochOf(home)
    const now = Date.now()
    let cached = rateLimitCache.get(home) ?? null
    if (!cached) {
      cached = readDiskRateLimitCache(ctx, home)
      if (cached) rateLimitCache.set(home, cached)
    }
    const age = cached ? now - cached.at : Infinity
    const needsBankedRefresh = includeResetCredits && cached?.value?.hasBankedResetInfo !== true
    if (!force && !needsBankedRefresh && cached && age < RATE_LIMIT_CACHE_MS) return cached.value

    const refresh = () => {
      let pending = rateLimitPending.get(home)
      if (pending && includeResetCredits && !pending.includeResetCredits) {
        pending = null
      }
      if (!pending) {
        const epoch = rateLimitEpochOf(home)
        const controller = new AbortController()
        let fallbackCancel = null
        let cancelled = false
        const cancel = () => {
          cancelled = true
          controller.abort()
          try { fallbackCancel?.() } catch {}
        }
        const run = (async () => {
          const viaServer = await fetchQuotaSummaryViaServer(ctx, {
            force,
            allowSpawn: includeResetCredits,
            signal: controller.signal,
          })
          if (cancelled || rateLimitEpochOf(home) !== epoch) return null
          if (viaServer) return viaServer
          if (!ctx?.commandLine) return null
          const task = fetchAntigravityUsage(ctx)
          fallbackCancel = task.cancel
          if (cancelled) {
            task.cancel()
            return null
          }
          return await task.promise
        })()
        const promise = run.then((parsed) => {
          if (rateLimitEpochOf(home) !== epoch) return null
          if (parsed) {
            const entry = { at: Date.now(), value: parsed }
            rateLimitCache.set(home, entry)
            writeDiskRateLimitCache(ctx, home, entry)
            try { ctx.onRateLimitsRefreshed?.(parsed) } catch {}
          }
          return parsed
        }).finally(() => {
          if (rateLimitPending.get(home)?.promise === promise) rateLimitPending.delete(home)
        })
        pending = { promise, cancel, includeResetCredits }
        rateLimitPending.set(home, pending)
      }
      return pending.promise
    }

    if (!force && !needsBankedRefresh && cached && age < RATE_LIMIT_STALE_MS) {
      void refresh()
      return cached.value
    }
    const fresh = await refresh()
    if (rateLimitEpochOf(home) !== callEpoch) return null
    return fresh ?? cached?.value ?? null
  },

  /** Redeem an Antigravity Banked Quota Reset via LanguageServerService/ClaimBankedQuotaReset. */
  async consumeResetCredit(ctx, { idempotencyKey, creditId = null } = {}) {
    const acct = this.account(ctx)
    if (acct?.kind !== 'oauth') throw new Error('Sign in with Google to use a reset.')
    const fetchImpl = ctx.fetch ?? fetch
    const home = homeOf(ctx.env ?? {})

    let endpoint = null
    const existing = findAntigravityServerEndpoints(ctx.env)
    if (existing.length > 0) {
      endpoint = existing[0]
    } else if (ctx?.commandLine) {
      const boot = ensureEphemeralAntigravityServer(ctx)
      endpoint = await boot.promise
    }
    if (!endpoint) {
      throw new Error('Antigravity local server is unavailable. Update Antigravity CLI (agy) and try again.')
    }

    let targetResetId = typeof creditId === 'string' && creditId.trim() ? creditId.trim() : null
    if (!targetResetId) {
      const summaryResp = await callAntigravityLanguageServer(endpoint, 'RetrieveUserQuotaSummary', { forceRefresh: true }, { fetchImpl })
      const parsed = parseAntigravityQuotaSummary(summaryResp, { includeEmptyBankedResets: true })
      const credits = parsed?.rateLimitResetCredits?.credits ?? []
      if (!credits.length) return { outcome: 'noCredit', snapshot: parsed }
      const claimable = credits.find((c) => c.claimable !== false)
      if (!claimable) {
        const managerOnly = credits.every((c) => c.ineligibleReason === 'plan_manager_only')
        if (managerOnly) throw new Error('Only your Google One family plan manager can redeem banked resets.')
        return { outcome: 'nothingToReset', snapshot: parsed }
      }
      targetResetId = claimable.id
    }

    let claimResp
    try {
      claimResp = await callAntigravityLanguageServer(
        endpoint,
        'ClaimBankedQuotaReset',
        { resetId: targetResetId, requestId: idempotencyKey },
        { fetchImpl },
      )
    } catch (error) {
      return classifyClaimBankedResetError(error)
    }

    sawBankedResetsHomes.add(home)
    const owned = ephemeralServers.get(home)
    if (owned && owned.endpoint?.address === endpoint.address) touchEphemeralServerIdle(home, owned)

    const snapshot = parseAntigravityQuotaSummary(claimResp, { includeEmptyBankedResets: true })
    if (snapshot) {
      const entry = { at: Date.now(), value: snapshot }
      rateLimitCache.set(home, entry)
      writeDiskRateLimitCache(ctx, home, entry)
      try { ctx.onRateLimitsRefreshed?.(snapshot) } catch {}
    } else {
      rateLimitCache.delete(home)
    }
    return { outcome: 'reset', snapshot }
  },

  shutdown(ctx) {
    cancelAntigravityRateLimits(ctx)
  },

  launch(ctx, config) {
    const dir = config?.threadDir
    if (dir) fs.mkdirSync(dir, { recursive: true })
    const env = {
      PATH: withoutBrowser({ PATH: ctx.env.PATH || process.env.PATH || '' }).PATH,
      ...antigravityProxyEnv(ctx.env),
    }
    const savedKey = savedAntigravityKey(ctx)
    if (savedKey) env.GEMINI_API_KEY = savedKey
    return { args: ['acp', '--disable-telemetry'], env }
  },

  sessionMeta(_ctx, config) {
    return antigravitySessionMeta(config)
  },

  appToolsInstructions: () => ANTIGRAVITY_PROGRESS_NOTE,

  account(ctx) {
    const env = ctx.env ?? {}
    if (savedAntigravityKey(ctx)) {
      return { kind: 'apiKey', label: 'Gemini API key', detail: 'Saved in OpenClaude Desktop', method: 'gemini-api-key', perToken: true }
    }
    if (env.GEMINI_API_KEY) {
      return { kind: 'apiKey', label: 'Gemini API key', detail: 'From GEMINI_API_KEY', method: 'gemini-api-key', perToken: true }
    }
    if (env.GOOGLE_API_KEY) {
      return { kind: 'apiKey', label: 'Google API key', detail: 'From GOOGLE_API_KEY', method: 'gemini-api-key', perToken: true }
    }
    if (env.GOOGLE_APPLICATION_CREDENTIALS) {
      return { kind: 'apiKey', label: 'Agent Platform', detail: 'From GOOGLE_APPLICATION_CREDENTIALS', method: 'agent-platform', perToken: true }
    }
    const onboarding = readJsonFile(onboardingFile(env), null)
    const hasOAuth = fs.existsSync(credScopeFile(env)) || onboarding?.onboardingComplete === true || onboarding?.consumerOnboardingComplete === true || onboarding?.enterpriseOnboardingComplete === true
    if (hasOAuth) {
      return { kind: 'oauth', label: 'Google account', method: 'oauth-personal', perToken: false }
    }
    return { kind: null, label: 'Google account', method: null, perToken: false, hint: 'Sign in with Google, or add a Gemini API key.' }
  },

  login: { type: 'chatgpt', methodId: 'oauth-personal' },

  async connectProvider(ctx, { template, apiKey }) {
    if (template && template !== 'gemini-api-key') throw new Error('Choose a Gemini API key.')
    const fetchImpl = ctx.fetch ?? fetch
    const base = (ctx.env?.GOOGLE_GEMINI_BASE_URL || 'https://generativelanguage.googleapis.com').replace(/\/+$/, '')
    let response
    try {
      response = await fetchImpl(`${base}/v1beta/models?pageSize=1`, { headers: { 'x-goog-api-key': apiKey }, signal: AbortSignal.timeout(15000) })
    } catch (error) {
      throw new Error(`Couldn’t reach the Gemini API: ${error?.message ?? error}`)
    }
    if ([400, 401, 403].includes(response.status)) throw new Error('The Gemini API rejected this key.')
    if (!response.ok) throw new Error(`The Gemini API didn’t answer (HTTP ${response.status}).`)
    const file = savedKeyFile(ctx)
    if (!file) throw new Error('OpenClaude Desktop has nowhere to keep the key.')
    fs.mkdirSync(path.dirname(file), { recursive: true })
    const temp = `${file}.${process.pid}.tmp`
    fs.writeFileSync(temp, JSON.stringify({ apiKey }) + '\n', { mode: 0o600 })
    fs.renameSync(temp, file)
    clearAntigravityRateLimitCache(ctx)
    return true
  },

  async startLogin(ctx, { onDone }) {
    const dir = fs.mkdtempSync(path.join(ctx.stateDir, 'login-'))
    const capture = path.join(dir, 'url.txt')
    fs.writeFileSync(path.join(dir, 'open'), `#!/bin/sh\nfor last; do :; done\nprintf '%s\\n' "$last" >> "${capture}"\n`)
    fs.chmodSync(path.join(dir, 'open'), 0o755)
    for (const name of ['xdg-open']) fs.symlinkSync(path.join(dir, 'open'), path.join(dir, name))
    const { AgentHost } = await import('../agent-host.js')
    const line = ctx.commandLine(['acp', '--disable-telemetry'])
    const host = new AgentHost({
      ...line,
      env: { ...ctx.env, ...antigravityProxyEnv(ctx.env), PATH: `${dir}:${ctx.env.PATH ?? ''}`, BROWSER: path.join(dir, 'open') },
      cwd: dir,
      clientCapabilities: {},
      log: ctx.log,
      label: 'antigravity-login',
      stopSignal: 'SIGTERM',
    })
    await host.start()
    let finished = false
    const finish = (success, error) => {
      if (finished) return
      finished = true
      void host.stop().finally(() => fs.rmSync(dir, { recursive: true, force: true }))
      if (success) {
        const saved = savedKeyFile(ctx)
        try { if (saved) fs.rmSync(saved, { force: true }) } catch (removeError) { ctx.log?.(`saved key: ${removeError?.message ?? removeError}`) }
        clearAntigravityRateLimitCache(ctx)
      }
      onDone(success, error)
    }
    host.call('authenticate', { methodId: 'oauth-personal' }, 0).then(() => finish(true), (error) => finish(false, error?.message ?? String(error)))
    for (let wait = 0; wait < 300; wait++) {
      const url = fs.existsSync(capture) ? fs.readFileSync(capture, 'utf8').trim().split('\n').find((entry) => /^https:\/\//.test(entry)) : null
      if (url) return { url, cancel: () => finish(false, 'Sign-in cancelled.') }
      if (finished || host.exited) break
      await new Promise((resolve) => setTimeout(resolve, 100))
    }
    finish(false, 'Antigravity did not open a sign-in page.')
    throw new Error(`Antigravity did not start the Google sign-in.${host.stderrTail(400)}`)
  },

  async logout(ctx) {
    clearAntigravityRateLimitCache(ctx)
    const saved = savedKeyFile(ctx)
    if (saved) fs.rmSync(saved, { force: true })
    if (ctx?.commandLine) {
      const { AgentHost } = await import('../agent-host.js')
      const line = ctx.commandLine(['acp', '--disable-telemetry'])
      const host = new AgentHost({
        ...line,
        env: { ...ctx.env, ...antigravityProxyEnv(ctx.env) },
        cwd: ctx.stateDir || os.homedir(),
        clientCapabilities: {},
        log: ctx.log,
        label: 'antigravity-logout',
        stopSignal: 'SIGTERM',
      })
      try {
        await host.start()
        if (host.init?.agentCapabilities?.auth?.logout) {
          await host.call('auth/logout', {}, 15000)
        }
      } catch (error) {
        ctx.log?.(`antigravity logout: ${error?.message ?? error}`)
      } finally {
        await host.stop().catch(() => {})
      }
    }
    clearAntigravityRateLimitCache(ctx)
    return true
  },

  mcpServers(ctx) {
    const settings = readJsonFile(userSettingsFile(ctx.env), {}) ?? {}
    const table = settings?.mcpServers
    if (!table || typeof table !== 'object') return []
    return Object.entries(table).map(([name, entry]) => normalizeMcpServer(name, entry, 'user')).filter(Boolean)
  },

  skillRoots(ctx, cwd) {
    const base = ctx.env.HOME || os.homedir()
    const roots = []
    if (cwd) {
      for (const dir of projectDirs(cwd)) {
        roots.push({ path: path.join(dir, '.gemini', 'skills'), scope: 'repo' })
        roots.push({ path: path.join(dir, '.agents', 'skills'), scope: 'repo' })
      }
    }
    roots.push({ path: path.join(geminiDirOf(ctx.env), 'skills'), scope: 'user' })
    roots.push({ path: path.join(base, '.agents', 'skills'), scope: 'user' })
    const builtin = path.join(homeOf(ctx.env), 'builtin', 'skills')
    if (fs.existsSync(builtin)) roots.push({ path: builtin, scope: 'system' })
    return roots
  },

  skills(ctx, cwd) {
    return scanSkills(this.skillRoots(ctx, cwd))
  },

  builtinTools: () => BUILTIN_TOOLS.map(([name, description]) => ({ name, description })),

  modelEfforts(id) {
    const bare = String(id ?? '').trim().toLowerCase()
    if (/^gemini-(?:helium|4-(?:neon|hydrogen))$/.test(bare)) {
      return {
        efforts: [
          { id: 'low', name: 'Low' },
          { id: 'medium', name: 'Medium' },
          { id: 'high', name: 'High' },
          { id: 'xhigh', name: 'Extra' },
        ],
        defaultEffort: 'high',
      }
    }
    if (bare === 'gemini-4-carbon') {
      return {
        efforts: [
          { id: 'low', name: 'Low' },
          { id: 'medium', name: 'Medium' },
          { id: 'high', name: 'High' },
        ],
        defaultEffort: 'high',
      }
    }
    if (bare === 'claude-opus-5-5' || bare === 'claude-sonnet-5-5') {
      return {
        efforts: [
          { id: 'low', name: 'Low' },
          { id: 'medium', name: 'Medium' },
          { id: 'high', name: 'High' },
        ],
        defaultEffort: 'medium',
      }
    }
    if (bare.includes('orchestrator')) {
      return { efforts: [], defaultEffort: null }
    }
    return null
  },

  fallbackModels: () => [
    { id: 'gemini-4-neon', name: 'Gemini 4 Neon' },
    { id: 'gemini-4-carbon', name: 'Gemini 4 Carbon' },
    { id: 'gemini-helium', name: 'Gemini Helium' },
    { id: 'gemini-4-hydrogen', name: 'Gemini 4 Hydrogen' },
    { id: 'claude-opus-5-5', name: 'Claude Opus 5.5' },
    { id: 'claude-sonnet-5-5', name: 'Claude Sonnet 5.5' },
    { id: 'gemini-pro-orchestrator-neon', name: 'Orchestrator (Neon)' },
    { id: 'gemini-pro-orchestrator', name: 'Orchestrator (Carbon)' },
    { id: 'gemini-pro-orchestrator-argon', name: 'Orchestrator (Argon)' },
  ],
}
