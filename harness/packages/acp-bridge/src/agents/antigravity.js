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
import os from 'node:os'
import path from 'node:path'
import { readJsonFile, normalizeMcpServer, scanSkills, projectDirs } from '../catalog.js'
import { withoutBrowser } from '../no-browser.js'

const CONTEXT_WINDOW = 1048576

// node:sqlite is built into Node 22+ / Electron 44 (DatabaseSync readOnly); loaded once at module init.
let sqlite = null
const sqliteReady = import('node:sqlite').then((mod) => { sqlite = mod }).catch(() => {})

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

export function readAntigravitySessionUsage(env, sessionId, { since = 0 } = {}) {
  if (!sqlite?.DatabaseSync || typeof sessionId !== 'string' || !sessionId) return null
  const file = path.join(homeOf(env), 'conversations', `${sessionId}.db`)
  if (!fs.existsSync(file)) return null
  let db
  try {
    db = new sqlite.DatabaseSync(file, { readOnly: true })
    const rows = db.prepare('SELECT idx, metadata FROM steps WHERE metadata IS NOT NULL ORDER BY idx ASC').all()
    const entries = []
    for (const row of rows) {
      const parsed = parseAntigravityStepUsage(Buffer.from(row.metadata))
      if (!parsed) continue
      if (since > 0 && parsed.startedAtMs && parsed.startedAtMs + 2000 < since) continue
      entries.push({ idx: row.idx, ...parsed })
    }
    const model = readConversationModel(db)
    return { entries, model }
  } catch {
    return null
  } finally {
    try { db?.close() } catch {}
  }
}

const homeOf = (env) => path.join(env.HOME || os.homedir(), '.gemini', 'antigravity-cli')

// conversations/<id>.db steps: step_type (CortexStepType) and status (CortexStepStatus) as agy 1.5.21 writes them.
const STEP_PLANNER_RESPONSE = 15
const STEP_RUN_COMMAND = 132
const STEP_STATUS_RUNNING = 2
const STEP_STATUS_DONE = 3

/**
 * The conversation's root agent at rest while commands run in the background: its last step is a finished model
 * response and run_command steps are still RUNNING. { idle, running } (running: how many), or null when unreadable.
 */
export function antigravityBackgroundState(env, sessionId) {
  if (!sqlite?.DatabaseSync || typeof sessionId !== 'string' || !sessionId) return null
  const file = path.join(homeOf(env), 'conversations', `${sessionId}.db`)
  if (!fs.existsSync(file)) return null
  let db
  try {
    db = new sqlite.DatabaseSync(file, { readOnly: true })
    const last = db.prepare('SELECT step_type, status FROM steps ORDER BY idx DESC LIMIT 1').get()
    const running = db.prepare('SELECT COUNT(*) AS n FROM steps WHERE step_type = ? AND status = ?').get(STEP_RUN_COMMAND, STEP_STATUS_RUNNING)?.n ?? 0
    return { idle: Boolean(last) && Number(last.step_type) === STEP_PLANNER_RESPONSE && Number(last.status) === STEP_STATUS_DONE, running: Number(running) }
  } catch {
    return null
  } finally {
    try { db?.close() } catch {}
  }
}

const isRunCommand = (update) => update?.name === 'run_command' || antigravityToolName(update) === 'run_command'
const squash = (text) => String(text ?? '').replace(/\\012/g, ' ').replace(/['"]/g, '').replace(/\s+/g, ' ').trim()

/**
 * The commands agy runs: children of the `agy acp` process, each in a process group of its own (its MCP servers stay in
 * agy's group). The one whose arguments start like the command; with a single background command, any of them.
 */
function commandGroups(hostPid, command, { only = false } = {}) {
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
  const head = squash(command).slice(0, 40)
  const named = head ? own.filter((entry) => entry.args.includes(head)) : []
  return named.length ? named.map((entry) => entry.pid) : only ? own.map((entry) => entry.pid) : []
}

function stopGroup(pgid) {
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
  'Working visibly in OpenClaude Desktop (keep it sparse):',
  '- Stay silent during quick lookups or short tasks (a few tool calls) and just give the final answer.',
  '- On longer multi-step tasks, share at most a few brief one-sentence updates at real milestones only (e.g. once after finding the root cause before editing, or when hitting an unexpected blocker) — in the user’s language, right before your next tool call.',
  '- Keep each mid-turn update to a single concise sentence. Do not narrate individual tool calls, routine file reads, or every step transition, and do not repeat what `update_steps` already shows.',
].join('\n')

export function antigravitySessionMeta(config) {
  const append = [config?.systemPrompt, config?.appendPrompt].filter(Boolean).join('\n\n').trim()
  if (!append) return null
  return { antigravity: { systemPrompt: { append } } }
}

/**
 * Parse `agy -p /usage` TSV output into OpenClaude Desktop's rateLimits snapshot:
 *   Gemini Models\tWeekly Limit Remaining\t98%\t2026-12-08T13:01:14Z
 *   Gemini Models\tFive Hour Limit Remaining\t91%\t2026-12-01T18:01:14Z
 *   Claude and GPT models\tWeekly Limit Remaining\t100%\t1970-01-01T00:00:00Z
 *   Claude and GPT models\tFive Hour Limit Remaining\t100%\t1970-01-01T00:00:00Z
 */
export function parseAntigravityUsageOutput(text) {
  if (typeof text !== 'string' || !text.trim()) return null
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
  const list = [...groups.values()]
  const primaryGroup = list.find((g) => /gemini/i.test(g.name)) ?? list[0]
  const others = list.filter((g) => g !== primaryGroup)
  const slug = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'other'
  return {
    limitId: 'antigravity',
    limitName: primaryGroup.name,
    primary: primaryGroup.primary,
    secondary: primaryGroup.secondary,
    planType: null,
    credits: null,
    ...(others.length
      ? {
          extra: others.map((g) => ({
            limitId: `antigravity-${slug(g.name)}`,
            limitName: g.name,
            primary: g.primary,
            secondary: g.secondary,
          })),
        }
      : {}),
  }
}

const RATE_LIMIT_CACHE_MS = 60_000
const RATE_LIMIT_STALE_MS = 30 * 60_000
const RATE_LIMIT_SETTLE_MS = 50
const RATE_LIMIT_TIMEOUT_MS = 15_000
const rateLimitCache = new Map()
const rateLimitPending = new Map()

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

export function clearAntigravityRateLimitCache(ctx) {
  if (ctx?.env) rateLimitCache.delete(homeOf(ctx.env))
  else rateLimitCache.clear()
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
  return new Promise((resolve) => {
    let stdout = ''
    let settled = false
    let settleTimer = null
    let timeoutTimer = null
    let child
    const finish = (killChild = false) => {
      if (settled) return
      settled = true
      clearTimeout(settleTimer)
      clearTimeout(timeoutTimer)
      const parsed = parseAntigravityUsageOutput(stdout)
      if (killChild && child && !child.killed) {
        try { child.kill('SIGTERM') } catch {}
      }
      resolve(parsed)
    }
    try {
      child = spawn(command, args, {
        cwd: os.tmpdir(),
        env,
        stdio: ['ignore', 'pipe', 'ignore'],
      })
    } catch {
      resolve(null)
      return
    }
    child.unref?.()
    timeoutTimer = setTimeout(() => finish(true), RATE_LIMIT_TIMEOUT_MS)
    timeoutTimer.unref?.()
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
    child.on('error', () => finish(false))
    child.on('close', () => finish(false))
  })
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

export function antigravityWorkflowRun(call, prev, { time = Date.now(), done = false, failed = false, output = '' } = {}) {
  const input = call?.rawInput && typeof call.rawInput === 'object' ? call.rawInput : {}
  const desc = cleanStr(input.Description ?? input.description)
  const scriptPath = cleanStr(input.ScriptPath ?? input.scriptPath)
  const scriptName = scriptPath ? path.basename(scriptPath).replace(/\.py$/i, '') : null
  const name = prev?.name ?? desc ?? scriptName ?? cleanStr(call?.title) ?? 'workflow'
  const description = prev?.description ?? desc ?? name
  const phases = prev?.workflowProgress?.length
    ? prev.workflowProgress.map((entry) => ({ ...entry }))
    : extractWorkflowPhases(input.Script ?? input.script).map((title, index) => ({ type: 'workflow_phase', index, title }))

  const next = {
    id: prev?.id ?? `call-${call.toolCallId}`,
    source: 'model',
    callId: prev?.callId ?? call.toolCallId,
    runId: prev?.runId ?? null,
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
    const cancelled = !failed && Boolean(textOut && /\b(cancelled|canceled|stopped)\b/i.test(textOut))
    next.status = failed ? 'failed' : cancelled ? 'stopped' : 'completed'
    next.completedAt = time
    next.durationMs = Number.isFinite(next.startedAt) ? Math.max(0, time - next.startedAt) : undefined
    if (next.status !== 'completed') next.summary = textOut?.slice(0, 300) ?? (next.status === 'stopped' ? 'Stopped' : 'Workflow failed')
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
  contextWindow: () => CONTEXT_WINDOW,
  modelParams: false,
  preferConfigModels: true,
  // `agy acp` answers its first request ~7 s late and launches the same whatever the session's settings: server.js
  // keeps one warm process for the next thread/start (/clear, New session).
  spareHost: true,
  // No chrome-devtools server (its 33 definitions, ~32k characters, go out with every model request): the app's preview
  // tools (code_desktop load_tools "preview") click, type, read, screenshot and evaluate on the Preview pane instead.
  devtoolsServer: false,
  sessionFeatures: { deleteHistory: false },
  configFile: (env) => userSettingsFile(env),
  presentModels: (rows) => antigravityModelRows(rows),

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
    if (name === 'invoke_subagent' || name === 'swarm' || name === 'define_subagent') {
      return {
        type: 'subagent',
        prompt: cleanStr(args.Prompt ?? args.brief ?? args.prompt),
        label: cleanStr(args.Role ?? args.title ?? args.name ?? call?.title),
      }
    }
    if (name === 'search_web') return { type: 'webSearch' }
    if (name === 'read_file') return { type: 'read' }
    if (name === 'edit_file' || name === 'write_file') return { type: 'edit' }
    if (name === 'run_command') return { type: 'execute', command: cleanStr(args.CommandLine ?? args.command) }
    if (name && BUILTIN_TOOL_SET.has(name)) return { type: 'other', tool: name }
    return null
  },

  /**
   * run_command calls followed while they run (thread.agyCommands); once moved to Background tasks (backgroundShown),
   * their late updates (completed, or failed when stopped) stay out of the turn that is running then.
   */
  filterUpdate(update, thread) {
    const kind = update?.sessionUpdate
    if (thread && (kind === 'tool_call' || kind === 'tool_call_update') && update.toolCallId) {
      const id = String(update.toolCallId)
      const ended = update.status === 'completed' || update.status === 'failed'
      const moved = thread.agyBackground?.get(id)
      if (moved) {
        if (ended) moved.ended = true
        return { drop: true }
      }
      if (isRunCommand(update) || thread.agyCommands?.has(id)) {
        thread.agyCommands ??= new Map()
        if (ended) thread.agyCommands.delete(id)
        else if (!thread.agyCommands.has(id)) {
          const command = cleanStr(update.rawInput?.CommandLine) ?? cleanStr(update.args?.CommandLine) ?? cleanStr(update.title) ?? 'Background command'
          thread.agyCommands.set(id, { command, startedAt: Date.now() })
        }
      }
    }
    return { update }
  },

  /**
   * The root agent idle while commands run in the background (see the header): { calls } names the turn's commands agy
   * backgrounded (the rest of thread.agyCommands); null while it works or nothing runs in the background.
   */
  backgroundIdle(ctx, thread) {
    if (!thread?.agyCommands?.size && ![...(thread?.agyBackground?.values() ?? [])].some((entry) => !entry.ended)) return null
    const state = antigravityBackgroundState(ctx.env, thread.id)
    if (!state?.idle || !state.running) return null
    const notice = 'Running in the background (Background tasks). Antigravity reports here when it ends.'
    return { calls: [...(thread.agyCommands?.keys() ?? [])].map((toolCallId) => ({ toolCallId, notice })) }
  },

  backgroundShown(thread, ids) {
    thread.agyBackground ??= new Map()
    for (const id of ids) {
      const entry = thread.agyCommands?.get(id)
      if (!entry) continue
      thread.agyCommands.delete(id)
      thread.agyBackground.set(id, { ...entry, ended: false })
    }
  },

  /** Background tasks: the moved commands agy has not reported ended (all of them end with its process). */
  backgroundProcesses(thread) {
    const out = []
    for (const [id, entry] of thread.agyBackground ?? []) {
      if (!entry.ended && (!thread.host || thread.host.exited)) entry.ended = true
      if (entry.ended) continue // kept, so the late updates of an ended command stay dropped
      out.push({ itemId: id, processId: id, command: entry.command, cwd: thread.cwd ?? null, osPid: null })
    }
    return out
  },

  /** ACP has no per-task stop (session/cancel ends them all): the command's own process group is stopped. */
  stopBackground(thread, processId) {
    const entry = thread.agyBackground?.get(String(processId))
    if (!entry || entry.ended) return false
    const live = [...thread.agyBackground.values()].filter((candidate) => !candidate.ended)
    const groups = commandGroups(thread.host?.child?.pid, entry.command, { only: live.length === 1 })
    let stopped = false
    for (const pgid of groups) stopped = stopGroup(pgid) || stopped
    if (stopped) entry.ended = true
    return stopped
  },

  stopAllBackground(thread) {
    if (![...(thread.agyBackground?.values() ?? [])].some((entry) => !entry.ended)) return
    for (const pgid of commandGroups(thread.host?.child?.pid, '', { only: true })) stopGroup(pgid)
    for (const entry of thread.agyBackground.values()) entry.ended = true
  },

  toolPlan(_ctx, _sessionId, call) {
    return antigravityToolPlan(call)
  },

  workflowRun(_ctx, call, run, opts) {
    if (antigravityToolName(call) !== 'run_workflow') return undefined
    return antigravityWorkflowRun(call, run, opts)
  },
  workflowInterrupted: (run, time = Date.now()) => ({ ...run, status: 'stopped', completedAt: time, durationMs: Number.isFinite(run.startedAt) ? Math.max(0, time - run.startedAt) : undefined, summary: 'Stopped' }),
  workflowLost: (run, time = Date.now()) => ({ ...run, status: 'failed', completedAt: time, durationMs: Number.isFinite(run.startedAt) ? Math.max(0, time - run.startedAt) : undefined, summary: 'Workflow ended before completion' }),

  /** Turn token usage from the conversation's SQLite steps.metadata (m.9). */
  turnUsage(_result, { ctx, thread, since } = {}) {
    if (!ctx || !thread?.id) return null
    const data = readAntigravitySessionUsage(ctx.env, thread.id, { since: since ?? 0 })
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
    return {
      usage: { inputTokens, cachedInputTokens, outputTokens, reasoningOutputTokens },
      model: data.model ?? thread.model ?? null,
    }
  },

  /** Latest context window fill from the conversation's last model step. */
  contextUsage(ctx, sessionId) {
    const data = readAntigravitySessionUsage(ctx.env, sessionId)
    const last = data?.entries?.at(-1)
    if (!last) return null
    return {
      used: last.inputTokens + last.outputTokens,
      size: CONTEXT_WINDOW,
      cached: last.cachedInputTokens,
      reasoning: last.reasoningOutputTokens,
    }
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
      let mtimeMs = 0
      try { mtimeMs = Math.floor(fs.statSync(file).mtimeMs) } catch { continue }
      const state = prev[sessionId]
      if (state && state.mtimeMs === mtimeMs) continue
      const data = readAntigravitySessionUsage(ctx.env, sessionId)
      if (!data?.entries?.length) {
        nextCursor[sessionId] = { mtimeMs, lastIdx: state?.lastIdx ?? -1 }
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
      nextCursor[sessionId] = { mtimeMs, lastIdx: maxIdx }
    }
    return { cursor: nextCursor, records }
  },

  /** Plan quota windows via `agy -p /usage` (deduplicated, disk-cached, stale-while-revalidate). */
  async rateLimits(ctx, { force = false } = {}) {
    if (!ctx?.commandLine) return null
    const acct = this.account(ctx)
    if (acct?.kind !== 'oauth') return null
    const home = homeOf(ctx.env)
    const now = Date.now()
    let cached = rateLimitCache.get(home) ?? null
    if (!cached) {
      cached = readDiskRateLimitCache(ctx, home)
      if (cached) rateLimitCache.set(home, cached)
    }
    const age = cached ? now - cached.at : Infinity
    if (!force && cached && age < RATE_LIMIT_CACHE_MS) return cached.value

    const refresh = () => {
      let pending = rateLimitPending.get(home)
      if (!pending) {
        pending = fetchAntigravityUsage(ctx).then((parsed) => {
          if (parsed) {
            const entry = { at: Date.now(), value: parsed }
            rateLimitCache.set(home, entry)
            writeDiskRateLimitCache(ctx, home, entry)
            try { ctx.onRateLimitsRefreshed?.(parsed) } catch {}
          }
          return parsed
        }).finally(() => {
          if (rateLimitPending.get(home) === pending) rateLimitPending.delete(home)
        })
        rateLimitPending.set(home, pending)
      }
      return pending
    }

    if (!force && cached && age < RATE_LIMIT_STALE_MS) {
      void refresh()
      return cached.value
    }
    return (await refresh()) ?? cached?.value ?? null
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

  fallbackModels: () => [
    { id: 'gemini-4-neon', name: 'Gemini 4 Neon' },
    { id: 'gemini-4-carbon', name: 'Gemini 4 Carbon' },
    { id: 'gemini-4-hydrogen', name: 'Gemini 4 Hydrogen' },
    { id: 'claude-opus-5-5', name: 'Claude Opus 5.5' },
    { id: 'claude-sonnet-5-5', name: 'Claude Sonnet 5.5' },
    { id: 'gemini-pro-orchestrator-neon', name: 'Orchestrator (Neon)' },
    { id: 'gemini-pro-orchestrator', name: 'Orchestrator (Carbon)' },
    { id: 'gemini-pro-orchestrator-argon', name: 'Orchestrator (Argon)' },
  ],
}
