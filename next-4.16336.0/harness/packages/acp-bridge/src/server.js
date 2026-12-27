/**
 * The Codex app-server (protocol v0.155.1, JSON-RPC lines on stdio) Code
 * Desktop speaks, served from an ACP agent (Agent Client Protocol over the
 * agent's stdio): Gemini CLI, Qwen Code, Kimi Code or MiniMax Code
 * (agents/*.js hold what differs between them).
 *
 * Mapping summary
 *   thread              an ACP session; thread id = ACP sessionId. Each loaded
 *                       thread has its own agent process (agent-host.js): the
 *                       thread's system prompt, tool selection, model params
 *                       and sandbox are process settings on these agents. A
 *                       settings change relaunches the process between turns
 *                       and reopens the session (session/resume or session/load).
 *   history             the bridge's own projection (store.js threads/<id>.json);
 *                       sessions the bridge never saw are replayed from session/load
 *   turn                one session/prompt; turn/completed when it returns
 *   items               session/update → Codex items (projection.js)
 *   approvals           session/request_permission → the bridge's policy for the
 *                       thread's mode (permissions.js), else a Codex approval card
 *                       (item/commandExecution|fileChange/requestApproval) or, for
 *                       questions and plan reviews, item/tool/requestUserInput
 *   sandbox             the agent process runs in macOS Seatbelt per mode (sandbox.js);
 *                       fs/terminal requests are checked against the writable roots
 *   queue / steer       the bridge's queue (runs after the turn); MiniMax steers natively
 *   catalog             skills/list (skill folders + ACP commands), MCP config + a probe
 *                       for status and tools (mcp-probe.js), plugins = agent extensions
 *   usage               usage.js ledger from the agent's usage reports
 *   import              codeDesktop/thread/import → adapter.importSession writes a NEW native session
 *                       holding another agent's conversation, opened like a session the agent recorded
 *                       (importThread; capabilities.threadImport only where the adapter has the hook)
 */

import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'
import { LineTransport, RpcError, METHOD_NOT_FOUND, INVALID_PARAMS, INVALID_REQUEST, SERVER_ERROR, invalidParams } from './transport.js'
import { AgentHost, stopHosts } from './agent-host.js'
import { ThreadProjector, blockText, planSteps, withCommandOutput } from './projection.js'
import { importReplyBlocks, splitImportedReplies } from './import-display.js'
import { ThreadStore } from './store.js'
import { settleOverlaysIn } from './overlay.js'
import { UsageLedger, addUsage, normalizeUsage, threadTokenUsage, localDayKey } from './usage.js'
import { toAcpPrompt, restrictBlocks, inputText } from './input.js'
import { permissionOf, sandboxFor, decide, realPath, pathsOf, outcomeForDecision, optionFor, selected, afterPlanPermission, planTargetOf, sandboxPolicyOf, SessionGrants, isReadOnlyMode, usesAgentPlanMode, insideRoots } from './permissions.js'
import { wrapLaunch, sandboxAvailable } from './sandbox.js'
import { ClientServices } from './client-services.js'
import { commandSkills, mcpTable, coreSettingsView, coreSettingValue, withSetting, settingAt, readJsonFile, writeJsonFile } from './catalog.js'
import { probeMcpServer, mcpServerStatus, clearMcpCache, getMcpPrompt, parsePromptArgs, promptText, abortAllMcpProbes } from './mcp-probe.js'
import { RateLimitWatch } from './rate-limit-watch.js'
import { agentProgram, commandLine, agentVersion } from './agents/index.js'
import { sessionTranscript, sideQuestionPrompt, SIDE_QUESTION_SYSTEM, ASIDE_QUESTION_SYSTEM, isAsideQuestionText } from './side-question.js'
import { isSudoCommand, SUDO_REVIEW_SYSTEM, buildSudoReviewPrompt, parseSudoReviewDecision, SUDO_EXPLAIN_SYSTEM, buildSudoExplainPrompt, parseSudoExplainResponse, latestUserText } from './sudo-policy.js'
import { appToolsServer, acpAppToolsServer, appToolsLaunchEntry, sessionIdentityOf, devtoolsServer, acpDevtoolsServer } from './app-tools.js'

export const BRIDGE_VERSION = '0.1.0'
const UTILITY_IDLE_MS = 60000
const DEFAULT_HOST_IDLE_MS = 10 * 60 * 1000
const CANCEL_GRACE_MS = 10000
const PLAN_REVIEW = 'plan-review'
const COMPACTION_WAIT_MS = 15 * 60000
// How long a session/load replay that goes on after the answer (adapter.replaysAfterLoad) may stay quiet, and run.
const REPLAY_QUIET_MS = 400
const REPLAY_WAIT_MS = 30000
// An agent-started turn with no end signal closes this long after its last model round went quiet.
const AGENT_TURN_QUIET_MS = 2500
const AGENT_TURN_STALL_MS = 90000
// adapter.backgroundIdle: how long the agent stays quiet before its background state is read (again, while a turn runs).
const BACKGROUND_IDLE_MS = 2000
const AGENT_WORK_UPDATES = new Set(['agent_message_chunk', 'agent_thought_chunk', 'tool_call', 'tool_call_update'])
/** How often a running turn's usage is read for an agent that reports it only at the turn's end (adapter.liveUsageMs: its own). */
const LIVE_USAGE_MS = 2000
const DELEGATE_WAKE_GRACE_MS = 180_000
const WORKFLOW_STEP_DONE_GRACE_MS = 3000
const BACKGROUND_WAKE_WINDOW_MS = 60_000
const STEP_RUN_COMMAND = 132
const STEP_STATUS_RUNNING = 2
const STEP_STATUS_DONE = 3
const UUID_EXACT = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const UUID_GLOBAL = /\b([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\b/gi
const AUTH_ERROR_RE = /\b(?:unauthenticated|unauthorized|authentication\b|not\s+authenticated|(?:failed|unable|could\s+not)\s+to\s+authenticate|invalid\s+auth(?:entication|orization)?|auth(?:entication|orization)?\s+(?:failed|required|error|invalid|expired|missing|denied|token)|auth_(?:error|failed|required|invalid|expired)|oauth\s+(?:failed|required|error|expired|invalid|revoked|token)|not\s+logged\s+in|login\s+required|API\s+key\s+(?:not\s+valid|invalid|expired|missing|required|is\s+missing)|invalid\s+api\s+key|missing\s+api\s+key|API_KEY_INVALID|API_KEY_EXPIRED|ACCESS_TOKEN_EXPIRED|ACCESS_TOKEN_TYPE_UNSUPPORTED)\b/i
const RUN_WORKFLOW_BYTES = Buffer.from('run_workflow')

let nodeSqlite = null
try { nodeSqlite = createRequire(import.meta.url)('node:sqlite') } catch {}

function readProtoVarint(buf, offset) {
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
    const tag = readProtoVarint(buf, i)
    if (!tag) return null
    i = tag.next
    const field = Math.floor(tag.value / 8)
    const wire = tag.value & 7
    if (wire === 0) {
      const val = readProtoVarint(buf, i)
      if (!val) return null
      i = val.next
      out.push({ field, wire, value: val.value })
    } else if (wire === 2) {
      const len = readProtoVarint(buf, i)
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

const protoAll = (buf, field) => (buf ? parseProtoFields(buf) ?? [] : []).filter((entry) => entry.field === field && entry.wire === 2).map((entry) => entry.value)
function protoPath(buf, ...fields) {
  let current = buf
  for (const field of fields) { current = protoAll(current, field)[0]; if (!current) return null }
  return current
}
function protoText(buf, field) {
  const value = protoAll(buf, field)[0]
  const text = value ? value.toString('utf8').trim() : ''
  return text && !text.includes('\uFFFD') ? text : null
}

const AGY_DB_CACHE_MAX = 256
const agyMaxStepCache = new Map()
const agyWorkflowsCache = new Map()

function agyLruGet(cache, key) {
  if (!cache.has(key)) return undefined
  const value = cache.get(key)
  cache.delete(key)
  cache.set(key, value)
  return value
}

function agyLruSet(cache, key, value, max = AGY_DB_CACHE_MAX) {
  if (cache.has(key)) cache.delete(key)
  else if (cache.size >= max) cache.delete(cache.keys().next().value)
  cache.set(key, value)
  return value
}

function agyDbFingerprint(file) {
  let st
  try {
    st = fs.statSync(file)
  } catch {
    return null
  }
  let walSize = 0
  let walMtimeMs = 0
  try {
    const wal = fs.statSync(`${file}-wal`)
    walSize = wal.size
    walMtimeMs = wal.mtimeMs
  } catch {}
  let shmSize = 0
  let shmMtimeMs = 0
  try {
    const shm = fs.statSync(`${file}-shm`)
    shmSize = shm.size
    shmMtimeMs = shm.mtimeMs
  } catch {}
  return `${st.mtimeMs}:${st.size}:${walSize}:${walSize > 0 ? walMtimeMs : 0}:${shmSize}:${shmSize > 0 ? shmMtimeMs : 0}`
}

function readAgyDbMaxStepIdx(homeDir, sessionId) {
  if (!nodeSqlite?.DatabaseSync || !homeDir || typeof sessionId !== 'string' || !sessionId) return null
  const file = path.join(homeDir, 'conversations', `${sessionId}.db`)
  const fp = agyDbFingerprint(file)
  if (!fp) return -1
  const cacheKey = `${file}\0${fp}`
  const cached = agyLruGet(agyMaxStepCache, cacheKey)
  if (cached !== undefined) return cached
  let db
  try {
    db = new nodeSqlite.DatabaseSync(file, { readOnly: true, timeout: 150 })
    const row = db.prepare('SELECT MAX(idx) AS maxIdx FROM steps').get()
    const maxIdx = Number.isInteger(row?.maxIdx) ? row.maxIdx : -1
    return agyLruSet(agyMaxStepCache, cacheKey, maxIdx)
  } catch {
    return null
  } finally {
    try { db?.close() } catch {}
  }
}

function readAgyDbWorkflows(homeDir, sessionId) {
  if (!nodeSqlite?.DatabaseSync || !homeDir || typeof sessionId !== 'string' || !sessionId) return null
  const file = path.join(homeDir, 'conversations', `${sessionId}.db`)
  const fp = agyDbFingerprint(file)
  if (!fp) return null
  const cacheKey = `${file}\0${fp}`
  const cached = agyLruGet(agyWorkflowsCache, cacheKey)
  if (cached !== undefined) return new Map(cached)
  let db
  try {
    db = new nodeSqlite.DatabaseSync(file, { readOnly: true, timeout: 150 })
    const out = new Map()
    for (const row of db.prepare('SELECT step_payload FROM steps WHERE step_type = ? AND step_payload IS NOT NULL ORDER BY idx').all(STEP_RUN_COMMAND)) {
      const payload = Buffer.from(row.step_payload)
      if (!payload.includes(RUN_WORKFLOW_BYTES)) continue
      const call = protoPath(payload, 5, 4)
      if (!call || protoText(call, 2) !== 'run_workflow') continue
      const callId = protoText(call, 1)
      if (!callId) continue
      const view = protoPath(payload, 140, 2, 3)
      const agents = out.get(callId) ?? new Set()
      for (const group of protoAll(view, 10)) {
        for (const agent of protoAll(group, 4)) {
          const id = protoText(agent, 1)?.toLowerCase() ?? ''
          if (UUID_EXACT.test(id)) agents.add(id)
        }
      }
      out.set(callId, agents)
    }
    agyLruSet(agyWorkflowsCache, cacheKey, out)
    return new Map(out)
  } catch {
    return null
  } finally {
    try { db?.close() } catch {}
  }
}

function toolNameOfCall(call) {
  const fromMeta = typeof call?._meta?.toolName === 'string' && call._meta.toolName.trim() ? call._meta.toolName.trim() : ''
  if (fromMeta) return fromMeta
  if (typeof call?.name === 'string' && call.name.trim()) return call.name.trim()
  const title = String(call?.title ?? '').trim().replace(/^Run\s+/i, '')
  const fromTitle = /^([a-z][a-z0-9_]*)\b/i.exec(title)?.[1] ?? ''
  if (fromTitle) return fromTitle
  const rawId = String(call?.toolCallId ?? '')
  const stripped = rawId.includes(':') ? rawId.slice(rawId.indexOf(':') + 1) : rawId
  return /^([a-z][a-z0-9_]*)(?:__|-|:|$)/i.exec(stripped)?.[1] ?? ''
}

const foldIdlePlan = (steps) => (Array.isArray(steps) ? steps.map((entry) => (entry?.status === 'inProgress' ? { ...entry, status: 'pending' } : entry)) : null)

const seconds = (ms) => Math.floor((ms ?? Date.now()) / 1000)
const isRecord = (value) => value !== null && typeof value === 'object' && !Array.isArray(value)
// codeDesktop/thread/import bounds (app/electron/chat-import targets.mjs trims to fewer first; each adapter's writer
// checks its own: GEMINI_/QWEN_IMPORT_MAX_*, Kimi's token budget).
export const IMPORT_MAX_MESSAGES = 5000
export const IMPORT_MAX_TURNS = 2000
const IMPORT_FIELD_MAX = 1000

/** params.importedFrom → the provenance kept in the thread's metadata (index.json importedFrom), or null. */
export function importedFromOf(value, now = Date.now()) {
  if (!isRecord(value)) return null
  const text = (field) => (typeof value[field] === 'string' && value[field].trim() ? value[field].trim().slice(0, IMPORT_FIELD_MAX) : undefined)
  const out = { source: text('source'), sourceId: text('sourceId'), title: text('title'), sourcePath: text('sourcePath'), importedAt: now }
  for (const key of Object.keys(out)) if (out[key] === undefined) delete out[key]
  return out.source ? out : null
}

/** params.turns (Codex Thread turns for display, optional): a bounded list of {id, items[]} objects, else null. */
export function importTurnsOf(value) {
  if (value === undefined || value === null) return null
  if (!Array.isArray(value) || value.length > IMPORT_MAX_TURNS || !value.every((turn) => isRecord(turn) && typeof turn.id === 'string' && Array.isArray(turn.items))) {
    throw invalidParams(`turns must be at most ${IMPORT_MAX_TURNS} Codex turns ({id, items}).`)
  }
  return value.length ? value.map((turn) => ({ ...turn, status: 'completed' })) : null
}

/**
 * The session's added folders (/add-dir, OpenClaude Desktop's writable roots) as ACP additionalDirectories, for an agent that
 * declares sessionCapabilities.additionalDirectories (Kimi: they join its workspace, its prompt's Additional
 * Directories section and its AGENTS.md / skills discovery). Kimi honors them on session/new.
 */
export function additionalDirectoriesFor(host, target) {
  if (!isRecord(host?.init?.agentCapabilities?.sessionCapabilities?.additionalDirectories)) return {}
  const dirs = (Array.isArray(target?.permission?.writableRoots) ? target.permission.writableRoots : [])
    .filter((dir) => typeof dir === 'string' && path.isAbsolute(dir) && !dir.includes('\0') && dir !== target.cwd)
  return dirs.length ? { additionalDirectories: [...new Set(dirs)].slice(0, 64) } : {}
}

/** codeDesktop.tools → {disabled, disabledServers} | null (undefined: leave alone). */
function toolSelectionOf(params) {
  const hint = params?.codeDesktop
  if (!isRecord(hint) || !Object.hasOwn(hint, 'tools')) return undefined
  const value = hint.tools
  if (!isRecord(value)) return null
  const names = (list) => (Array.isArray(list) ? [...new Set(list.filter((name) => typeof name === 'string' && name.trim()).map((name) => name.trim()))].slice(0, 512) : [])
  const disabled = names(value.disabled)
  const disabledServers = names(value.disabledServers)
  return disabled.length || disabledServers.length ? { disabled, disabledServers } : null
}

const cleanText = (value) => (typeof value === 'string' ? value.replace(/\0/g, '').replace(/\r\n?/g, '\n').trim() || null : null)

/** codeDesktop.customization → {systemPrompt, instructions, modelParams} (undefined fields: leave alone). */
function customizationOf(params) {
  const custom = params?.codeDesktop?.customization
  if (!isRecord(custom)) return undefined
  const out = {}
  if (Object.hasOwn(custom, 'systemPrompt')) out.systemPrompt = cleanText(custom.systemPrompt)
  if (Object.hasOwn(custom, 'instructions')) out.instructions = cleanText(custom.instructions)
  if (Object.hasOwn(custom, 'modelParams')) out.modelParams = isRecord(custom.modelParams) ? custom.modelParams : null
  if (Object.hasOwn(custom, 'persona')) out.persona = cleanText(typeof custom.persona === 'string' ? custom.persona : custom.persona?.prompt ?? custom.persona?.text)
  return out
}

/** {{model}}, {{cwd}}, {{provider}} in the user's prompt; anything else stays literal. */
function interpolate(text, variables) {
  return text.replace(/\{\{([a-z][a-z0-9_]*)\}\}/g, (match, name) => (typeof variables[name] === 'string' ? variables[name] : match))
}

/**
 * Serve the Codex app-server protocol on the given streams.
 * @param {{ input: NodeJS.ReadableStream, output: NodeJS.WritableStream, env?: Record<string, string>, adapter: object | null, log?: (line: string) => void, hostIdleMs?: number }} options
 */
export function serve({ input, output, env = process.env, adapter, log = (line) => process.stderr.write(`${line}\n`), hostIdleMs: hostIdleMsOption }) {
  // Per-server log wrapper so AgentHost instances spawned for this serve() (including adapter login hosts) have a unique identity.
  const serverLog = (line) => log(line)
  const hostIdleMs = (() => {
    if (hostIdleMsOption !== undefined && hostIdleMsOption !== null) {
      const parsed = Number(hostIdleMsOption)
      if (Number.isFinite(parsed) && parsed >= 0) return parsed
    }
    const rawEnv = env?.CODE_DESKTOP_ACP_HOST_IDLE_MS
    if (rawEnv !== undefined && rawEnv !== null && String(rawEnv).trim() !== '') {
      const parsed = Number(rawEnv)
      if (Number.isFinite(parsed) && parsed >= 0) return parsed
    }
    return DEFAULT_HOST_IDLE_MS
  })()
  const program = agentProgram(env, adapter)
  // The agent's own environment: the user's, without OpenClaude Desktop's launch variables.
  const agentEnv = Object.fromEntries(Object.entries(env).filter(([key]) => !key.startsWith('CODE_DESKTOP_') && key !== 'ELECTRON_RUN_AS_NODE'))
  const stateDir = env.CODE_DESKTOP_BRIDGE_STATE || path.join(os.homedir(), '.code-desktop', 'acp-bridge', adapter?.id ?? 'unknown')
  fs.mkdirSync(stateDir, { recursive: true })
  // OpenClaude Desktop's own tools (app-tools.js): one code_desktop server per app session, never in throwaway sessions.
  const appTools = appToolsServer(env)
  const devtoolsMcp = devtoolsServer(env)
  const sessionMcpServers = (thread, session, host = null) => {
    // An agent that got the server in its launch config (adapter.appToolsInLaunch: MiniMax's mcp.json) gets none here.
    if (thread?.appToolsInLaunch) return []
    const useHttp = host?.init?.agentCapabilities?.mcpCapabilities?.http === true && adapter?.httpAppTools !== false
    const entry = (thread?.tools?.disabledServers ?? []).includes(appTools?.name) ? null : acpAppToolsServer(appTools, session, { runAsNodeInCommand: adapter?.mcpDropsRunAsNode === true, http: useHttp, cwd: thread?.cwd ?? null })
    // The chrome-devtools server (app-tools.js devtoolsServer) beside it, on the app's preview tabs.
    // adapter.devtoolsServer false (Antigravity): none; the app's preview tools (load_tools) cover the Preview pane.
    const devtools = entry && adapter?.devtoolsServer !== false && !(thread?.tools?.disabledServers ?? []).includes(devtoolsMcp?.name) ? acpDevtoolsServer(devtoolsMcp, { runAsNodeInCommand: adapter?.mcpDropsRunAsNode === true }) : null
    return entry ? (devtools ? [entry, devtools] : [entry]) : []
  }
  // The server as the agent's own config declares it, for an adapter that takes it at launch (appToolsInLaunch): named
  // by the app's start token for a new session, else by the thread id; none while the user switched it off.
  const launchAppTools = (thread) => {
    if (!adapter?.appToolsInLaunch || !appTools || (thread?.tools?.disabledServers ?? []).includes(appTools.name)) return null
    const identity = thread.appToolsSession ?? (typeof thread.id === 'string' && thread.id && !thread.id.startsWith('pending-') ? thread.id : null)
    return appToolsLaunchEntry(appTools, identity)
  }
  // OpenClaude Desktop's tools server's instructions (the preview verification workflow, "these act on this session only"),
  // for an agent that never shows the model an MCP server's initialize instructions (adapter.appToolsInstructions: Kimi,
  // MiniMax, Qwen): only while the thread's sessions get that server (named as sessionMcpServers / launchAppTools name it),
  // and never once the user switched it off. '' otherwise.
  const appToolsInstructions = (thread) => {
    if (!adapter?.appToolsInstructions || !appTools?.instructions || !thread) return ''
    if ((thread.tools?.disabledServers ?? []).includes(appTools.name)) return ''
    const identity = thread.appToolsSession ?? (typeof thread.id === 'string' && thread.id && !thread.id.startsWith('pending-') ? thread.id : null)
    if (!identity) return ''
    // An adapter can add what its agent needs besides (Qwen: which of the server's tools sit behind tool_search).
    if (typeof adapter.appToolsInstructions === 'function') {
      try { return adapter.appToolsInstructions(appTools.instructions, appTools.name) || appTools.instructions } catch { return appTools.instructions }
    }
    return appTools.instructions
  }
  // The workflow runner's own bridge (CODE_DESKTOP_WORKFLOW_RUNNER=1, app/electron/workflow-service.cjs) shares this
  // core's state folder (keys, settings) with the app's bridge, but keeps its threads in workflow-runs/<pid> and hands
  // its turns' usage to the app bridge's ledger through usage-inbox: two processes never rewrite one index.json or
  // usage.json, and workflow agents never become the user's sessions. The app bridge leaves those threads out of
  // thread/list and, once their runner is gone, deletes them (the agent's own copy too) with their folder.
  const runnerRole = env.CODE_DESKTOP_WORKFLOW_RUNNER === '1'
  const runsDir = path.join(stateDir, 'workflow-runs')
  const usageInbox = path.join(stateDir, 'usage-inbox')
  const ownDir = runnerRole ? path.join(runsDir, String(process.pid)) : stateDir
  const store = new ThreadStore(ownDir)
  const ledger = new UsageLedger(ownDir, runnerRole ? { outbox: usageInbox } : { inbox: usageInbox })
  let version = program.version || ''
  let closed = false
  // Turns whose usage is still being read after they ended (finishTurn's refreshContext): a shutdown waits for them.
  const usageSettles = new Set()
  let clientReady = false
  let initError = null
  const threads = new Map()
  const opening = new Map()
  const closingById = new Map()
  const threadCloseGen = new Map()
  const delegateLoading = new Map()
  const delegateBackfillTried = new Set()
  const sideQuestions = new Map()
  const sudoReviews = new Map()
  const logins = new Map()
  const activePreviews = new Set()
  const mcpProbeAbort = new AbortController()
  let accountProfile = null

  const isSuperseded = (thread) => {
    const active = thread ? threads.get(thread.id) : null
    return Boolean(active && active !== thread)
  }
  const isThreadActive = (thread) => !closed && Boolean(thread) && !thread.closing && !thread.deleted && threads.get(thread.id) === thread
  const delegateOwnedByOther = (meta, threadId) => Boolean(meta && ((meta.rootThreadId && meta.rootThreadId !== threadId) || (!meta.rootThreadId && meta.parentThreadId && meta.parentThreadId !== threadId)))

  const transport = new LineTransport(input, output, {
    onRequest: (method, params) => handle(method, params ?? {}),
    onNotification: () => {},
    onClose: () => void shutdown(),
    log: serverLog,
  })
  const notify = (method, params) => transport.notify(method, params)
  const emit = (notes) => { for (const note of notes ?? []) notify(note.method, note.params) }

  // ------------------------------------------------------------- agent ctx

  const ctx = {
    env: agentEnv,
    // The workflow runner's own bridge (its threads are workflow agents, never the user's sessions).
    runnerRole,
    program,
    stateDir,
    log: serverLog,
    commandLine: (args) => commandLine(program, args),
    utility: () => utilityHost(),
    // OpenClaude Desktop's code_desktop server too, so its calls read as that server's (Gemini names tools mcp_<server>_<tool>).
    mcpServerNames: (cwd = null) => { let names = []; try { names = adapter.mcpServers(ctx, cwd).map((server) => server.name) } catch {} return appTools ? [...names, appTools.name] : names },
    // Background stale-while-revalidate refresh (Antigravity): push changed buckets through account/rateLimits/updated.
    onRateLimitsRefreshed: (snapshot) => { if (!closed && snapshot) quotaWatch.push(formatRateLimits(snapshot)) },
  }
  // Thread-scoped ctx view: passes the thread's cwd when classify() calls ctx.mcpServerNames() with no arguments.
  const ctxForCwd = (getCwd) => Object.create(ctx, {
    cwd: { enumerable: true, get: () => (typeof getCwd === 'function' ? getCwd() : getCwd ?? null) },
    mcpServerNames: {
      enumerable: true,
      value: (cwd) => ctx.mcpServerNames(cwd ?? (typeof getCwd === 'function' ? getCwd() : getCwd ?? null)),
    },
  })

  // One-time agent preparation (MiniMax: its native SQLite module) before the first process starts.
  let prepared = null
  function prepare() {
    requireAgent()
    prepared ??= (async () => { if (adapter.ensureNativeDeps) ctx.nativeEnv = await adapter.ensureNativeDeps(ctx) })().catch((error) => { prepared = null; throw new RpcError(SERVER_ERROR, `${adapter.name} could not be prepared: ${error?.message ?? error}`) })
    return prepared
  }

  /** An agent whose plugin commands run its own CLI (MiniMax: native modules first); a listing falls back without them. */
  async function pluginsReady() {
    if (!adapter?.ensureNativeDeps) return
    try { await prepare() } catch (error) { log(`plugins: ${error?.message ?? error}`) }
  }

  function requireAgent() {
    if (initError) throw new RpcError(SERVER_ERROR, initError)
    if (!adapter) throw new RpcError(SERVER_ERROR, 'OpenClaude Desktop could not tell which ACP agent to run (set CODE_DESKTOP_ACP_AGENT to antigravity).')
    if (!program.binary) throw new RpcError(SERVER_ERROR, `${adapter.name} is not installed. Install it in Settings › Cores, or put ${adapter.binaryNames[0]} on your PATH.`)
  }

  /** The adapter's own sandbox additions for its processes (MiniMax: ~/.Trash in workspace-write, shell rc files never written). */
  const sandboxExtras = () => { try { return adapter?.sandboxExtras?.(ctx) ?? {} } catch { return {} } }

  const hostAlive = (host) => Boolean(host && !host.exited && !host.transport?.closed)

  // Utility process: session listing and deletion, model discovery. Stops when idle.
  let utility = null
  let utilityInstance = null
  let utilityTimer = null
  let utilityInFlight = 0
  let utilityGen = 0

  function scheduleUtilityIdle() {
    clearTimeout(utilityTimer)
    utilityTimer = null
    if (!utility || utilityInFlight > 0) return
    utilityTimer = setTimeout(() => {
      utilityTimer = null
      if (utilityInFlight > 0) return
      void dropUtility()
    }, UTILITY_IDLE_MS)
    utilityTimer.unref?.()
  }

  function dropUtility() {
    utilityGen += 1
    clearTimeout(utilityTimer)
    utilityTimer = null
    const pending = utility
    utility = null
    utilityInstance = null
    if (!pending) return Promise.resolve()
    return pending.then((host) => host?.stop?.()).catch(() => {})
  }

  async function utilityHost() {
    requireAgent()
    if (utility && utilityInstance && !hostAlive(utilityInstance)) void dropUtility()
    utilityInFlight += 1
    clearTimeout(utilityTimer)
    utilityTimer = null
    try {
      if (!utility) {
        const gen = utilityGen
        const pending = (async () => {
          await prepare()
          if (gen !== utilityGen || closed) throw new RpcError(SERVER_ERROR, 'Utility host cancelled.')
          const dir = path.join(stateDir, 'utility')
          fs.mkdirSync(dir, { recursive: true })
          const launch = adapter.launch(ctx, { threadDir: dir, utility: true })
          // Unsandboxed (it lists and deletes the agent's own sessions), but never past the files no agent process may write.
          const line = wrapLaunch(commandLine(program, launch.args), { profile: 'none', writable: [], agentPaths: [], profileFile: path.join(dir, 'utility.sb'), ...sandboxExtras() })
          const host = new AgentHost({ stopSignal: adapter?.stopSignal, command: line.command, args: line.args, env: { ...agentEnv, ...launch.env }, cwd: dir, clientCapabilities: {}, log: serverLog, label: `${adapter.id}-utility` })
          host.on('exit', () => {
            if (utility === pending) {
              utility = null
              utilityInstance = null
              clearTimeout(utilityTimer)
              utilityTimer = null
            }
          })
          await host.start()
          if (gen !== utilityGen || closed || utility !== pending) {
            void host.stop()
            throw new RpcError(SERVER_ERROR, 'Utility host cancelled.')
          }
          utilityInstance = host
          return host
        })()
        utility = pending
        pending.catch(() => {
          if (utility === pending) {
            utility = null
            utilityInstance = null
            clearTimeout(utilityTimer)
            utilityTimer = null
          }
        })
      }
      return await utility
    } finally {
      utilityInFlight = Math.max(0, utilityInFlight - 1)
      scheduleUtilityIdle()
    }
  }

  async function withUtility(fn) {
    utilityInFlight += 1
    clearTimeout(utilityTimer)
    utilityTimer = null
    try {
      const host = await utilityHost()
      return await fn(host)
    } finally {
      utilityInFlight = Math.max(0, utilityInFlight - 1)
      scheduleUtilityIdle()
    }
  }

  // ---------------------------------------------------------------- threads

  class Thread {
    constructor(id, meta) {
      this.id = id
      this.meta = meta
      this.cwd = meta.cwd
      // The folder the agent keeps the session under, when the session moved to another one since (/cd: Qwen's
      // session/cd relocates the live session, while its storage stays where it began): loads use it, then move again.
      this.agentCwd = meta.agentCwd ?? null
      const history = store.readHistory(id)
      this.projector = new ThreadProjector({ threadId: id, cwd: this.cwd, turns: history?.turns ?? [], plan: history?.plan ?? null, classify: (call) => adapter.classify?.(call, ctxForCwd(() => this.cwd)) ?? null, commandResult: adapter.commandResult })
      this.hasHistory = Boolean(history)
      this.permission = meta.permission ?? { mode: 'auto', afterPlan: 'auto', approvalPolicy: 'on-request', sandbox: 'workspace-write', writableRoots: [] }
      this.tools = meta.tools ?? null
      this.custom = meta.custom ?? { systemPrompt: null, instructions: null, modelParams: null, persona: null }
      this.developerInstructions = meta.developerInstructions ?? null
      this.model = meta.model ?? null
      this.effort = meta.effort ?? null
      // The thread's launch folder and (MiniMax) its own agent home, kept across restarts.
      this.launchDir = meta.launchDir ?? null
      this.agentHome = meta.agentHome ?? (meta.source === 'agent' ? 'real' : null)
      this.host = null
      this.hostKey = null
      this.sandboxed = false
      this.sessionReady = false
      this.pending = new Map()
      this.queue = []
      this.prompt = null
      this.grants = new SessionGrants()
      this.grantEpoch = 0
      this.approvedPaths = new Map()
      this.compactPending = null
      this.replayHost = null
      this.toolPlanSeq = 0
      this.toolPlanAppliedSeq = 0
      this.usage = { total: meta.usageTotal ?? null, last: meta.lastUsage ?? null, contextUsed: meta.contextUsed ?? null, contextWindow: meta.contextWindow ?? null, turn: null }
      this.commands = []
      this.acp = { modes: null, models: null, configOptions: null, mode: null }
      this.children = new Map()
      this.terminalCalls = new Map()
      this.suppress = false
      this.closing = null
      this.deleted = false
      this.openEpoch = 0
      this.releaseTimer = null
      this.agentLogTimer = null
      this.hostIdleTimer = null
      this.workflowMisses = new Map()
      this.services = new ClientServices({
        thread: () => this,
        profileFile: path.join(store.threadDir(id), 'terminal.sb'),
        missingAsEmpty: typeof adapter.missingFileReadsEmpty === 'function' ? (file) => adapter.missingFileReadsEmpty(file, ctx) : adapter.missingFileReadsEmpty === true,
        agentPaths: [...adapter.agentPaths(agentEnv), path.join(stateDir, 'threads')],
        sandboxExtras,
        // Folders the agent writes as its own in any mode (Gemini's custom plans folder, which Plan mode writes to).
        ownPaths: () => { try { return adapter.ownWritePaths?.(ctx, this) ?? [] } catch { return [] } },
        onOutput: (terminalId, chunk) => {
          const callId = this.terminalCalls.get(terminalId)
          if (callId) emit(this.projector.commandOutput(callId, chunk, terminalId))
        },
        onRelease: (terminalId) => {
          this.terminalCalls.delete(terminalId)
          if (!this.services.running().length && !this.running && isThreadActive(this)) scheduleHostIdle(this)
        },
      })
    }

    /** A turn the client started, or one the agent started on its own (Qwen's goal rounds, cron and background runs). */
    get running() {
      return Boolean(this.prompt || this.agentTurn || this.compactPending)
    }

    status() {
      // A detached card (a background question past its turn) waits without the session being busy.
      const waiting = [...this.pending.values()].filter((entry) => !entry.detached)
      if (waiting.length) return { type: 'active', activeFlags: [...new Set(waiting.map((entry) => entry.flag))] }
      return this.running || this.projector.activeTurn ? { type: 'active', activeFlags: [] } : { type: 'idle' }
    }

    publishStatus() {
      notify('thread/status/changed', { threadId: this.id, status: this.status() })
    }

    save() {
      if (this.deleted || store.get(this.id).deleted || isSuperseded(this)) return
      store.writeHistory(this.id, { turns: this.projector.persist(), plan: this.projector.plan })
      this.hasHistory = true
    }

    remember(patch = {}) {
      if (this.deleted || store.get(this.id).deleted || isSuperseded(this)) return this.meta
      this.meta = store.update(this.id, {
        cwd: this.cwd, permission: this.permission, tools: this.tools, custom: this.custom, model: this.model, effort: this.effort,
        developerInstructions: this.developerInstructions, usageTotal: this.usage.total, lastUsage: this.usage.last,
        contextUsed: this.usage.contextUsed, contextWindow: this.usage.contextWindow,
        ...(this.launchDir ? { launchDir: this.launchDir } : {}), ...(this.agentHome ? { agentHome: this.agentHome } : {}), ...(this.agentCwd ? { agentCwd: this.agentCwd } : {}), ...patch,
      })
    }

    tokenUsage() {
      return threadTokenUsage({ total: this.usage.total, last: this.usage.last, contextUsed: this.usage.contextUsed, contextWindow: this.usage.contextWindow ?? adapter.contextWindow?.(this.model) ?? null })
    }

    publishUsage(turnId) {
      notify('thread/tokenUsage/updated', { threadId: this.id, turnId: turnId ?? this.projector.turns.at(-1)?.id ?? '', tokenUsage: this.tokenUsage() })
    }
  }

  /** The launch settings of a thread: their key decides whether a running process still fits. */
  function launchConfig(thread) {
    const variables = { model: thread.model ?? '', cwd: thread.cwd, provider: adapter.name }
    const systemPrompt = thread.custom.systemPrompt ? interpolate(thread.custom.systemPrompt, variables) : null
    // With the user's own system prompt nothing the system wrote goes with it: no persona, no app-tools guidance; only
    // the user's project instructions and a workflow agent's role (developerInstructions) follow it.
    const appendParts = (systemPrompt ? [thread.custom.instructions, thread.developerInstructions]
      : [thread.custom.persona, thread.custom.instructions, thread.developerInstructions, appToolsInstructions(thread)]).filter(Boolean)
    return {
      threadDir: thread.launchDir ?? store.threadDir(thread.id),
      agentHome: thread.agentHome ?? undefined,
      systemPrompt,
      appendPrompt: appendParts.length ? appendParts.join('\n\n') : null,
      // A workflow agent (runner role) also goes without the adapter's delegation tools (adapter.workflowAgentDisabledTools).
      disabledTools: runnerRole && adapter?.workflowAgentDisabledTools?.length ? [...new Set([...(thread.tools?.disabled ?? []), ...adapter.workflowAgentDisabledTools])] : thread.tools?.disabled ?? [],
      disabledServers: thread.tools?.disabledServers ?? [],
      modelParams: thread.custom.modelParams ?? null,
      model: thread.model,
      sandbox: sandboxFor(thread.permission.mode),
      // 'ask' | 'acceptEdits' (truthy) when the mode needs the agent to ask, else false; an adapter with askAllInLaunch
      // relaunches when it changes (keyOf), so the two modes get their own rules.
      askAll: thread.permission.mode === 'ask' || thread.permission.mode === 'acceptEdits' ? thread.permission.mode : false,
      writable: [...new Set([thread.cwd, ...(thread.permission.writableRoots ?? [])].filter(Boolean).map((root) => realPath(root)))],
      cwd: thread.cwd,
      dynamicWorkflows: thread.dynamicWorkflows === true,
      // An agent that takes the reasoning effort only at launch (adapter.effortInLaunch: Gemini's thinking config).
      effort: thread.effort ?? null,
      // OpenClaude Desktop's tools server name, when sessions get one (Gemini lets it past a user's mcp.allowed list).
      appTools: appTools?.name ?? null,
      // The whole server for an agent that declares it in its launch config (adapter.appToolsInLaunch), else null.
      appToolsEntry: launchAppTools(thread),
    }
  }

  // OpenClaude Desktop's tools changed (codeDesktop/appTools/changed: a Settings switch turned Dynamic workflows or the
  // preview on or off). The ACP agents keep the MCP tool list they read when the session opened (Kimi, Qwen and
  // MiniMax ignore tools/list_changed), so the change is part of the launch key: an idle session relaunches before
  // its next turn and session/load lists the tools again; a busy one once its work ends (deferRestart).
  let appToolsRevision = 0
  const keyOf = (config) => JSON.stringify([appTools ? appToolsRevision : null, config.systemPrompt, config.appendPrompt, config.disabledTools, config.disabledServers, config.modelParams, config.sandbox, config.writable, adapter.askAllInLaunch ? config.askAll : null, adapter.modelInLaunch ? config.model : null, adapter.workflowsInLaunch ? config.dynamicWorkflows : null, adapter.effortInLaunch ? config.effort : null])

  function hostHandlers(thread) {
    return {
      permission: (params) => onPermission(thread, params),
      readTextFile: (params) => thread.services.readTextFile(params),
      writeTextFile: (params) => thread.services.writeTextFile(params),
      terminal: (method, params) => thread.services.terminal(method, params),
      elicitation: (params) => onElicitation(thread, params),
      extension: async (method, params) => {
        const answer = adapter.onExtension?.(method, params, agentTurnApi(thread))
        if (answer === undefined) throw new RpcError(METHOD_NOT_FOUND, `${method} is not supported by OpenClaude Desktop.`)
        return answer
      },
    }
  }

  /**
   * Turns the agent starts on its own (Qwen's goal rounds and background-task notices via _qwencode/start_turn,
   * its cron and /loop runs): projected like any turn. While one runs the thread counts as running, so a message
   * the user sends waits in the queue and leaving the session does not stop the agent.
   */
  function agentTurnApi(thread) {
    return {
      startAgentTurn: (options = {}) => startAgentTurn(thread, isRecord(options) ? options : {}),
      endAgentTurn: (options = {}) => endAgentTurn(thread, isRecord(options) ? options : {}),
      // A follow-up the agent suggests for the empty composer (Qwen). Bridge notification; Codex readers ignore it.
      promptSuggestion: (suggestion) => notify('codeDesktop/promptSuggestion', { threadId: thread.id, turnId: thread.projector.turns.at(-1)?.id ?? null, suggestion }),
      // Messages steered into the running turn that the agent pulls between tool batches (adapter.steerDrain: Qwen's
      // craft/drainMidTurnQueue): their texts, each shown in the turn as its user message as it is taken.
      drainSteer: () => drainSteer(thread),
      // A pull request the agent opened for this session (Qwen's qwen/notify/session/pr-binding after `gh pr create`):
      // kept with the thread, sent as codeDesktop/thread/pr and on thread/list|read (codeDesktop.pr).
      prBinding: (pr) => bindPullRequest(thread.id, pr),
      // A notice for the session's warning strip (Qwen's recording-degraded), sent once per thread and text.
      warn: (message) => {
        if (typeof message !== 'string' || !message) return
        thread.warned ??= new Set()
        if (thread.warned.has(message)) return
        thread.warned.add(message)
        notify('warning', { threadId: thread.id, message })
      },
    }
  }

  function bindPullRequest(threadId, pr) {
    const number = Number.isSafeInteger(pr?.number) && pr.number > 0 ? pr.number : null
    const url = typeof pr?.url === 'string' && /^https:\/\//.test(pr.url) ? pr.url.slice(0, 500) : null
    if (!number && !url) return
    const value = { number, url }
    store.update(threadId, { pr: value })
    notify('codeDesktop/thread/pr', { threadId, pr: value })
  }

  function drainSteer(thread) {
    const taken = (thread.steerBuffer ?? []).splice(0)
    const active = thread.projector.activeTurn
    if (taken.length && active) {
      const notes = []
      for (const entry of taken) thread.projector.pushItem(notes, active, { type: 'userMessage', id: thread.projector.nextId('user'), clientId: entry.clientId, content: entry.input }, Date.now())
      emit(notes)
    }
    return taken.map((entry) => entry.text).filter((text) => typeof text === 'string' && text.trim())
  }

  /**
   * A question the agent asked in the background (Kimi's AskUserQuestion with background: true, adapter.backgroundQuestion):
   * it stays open past the end of its turn, its answer reaching the agent later (Kimi's task notification turn).
   */
  function backgroundQuestion(thread, entry) {
    if (!adapter.backgroundQuestion || entry.flag !== 'waitingOnUserInput' || typeof entry.toolCallId !== 'string') return false
    const known = thread.projector.calls.get(entry.toolCallId)
    try { return adapter.backgroundQuestion(known?.call ?? { toolCallId: entry.toolCallId }, { ctx, thread, item: known?.item ?? null }) === true } catch { return false }
  }

  /** Whether a pending request belongs to a background sub-agent delegate (never aborted by unrelated root turns). */
  function isDelegatePending(thread, entry) {
    if (entry.threadId && entry.threadId !== thread.id) {
      const child = thread.children.get(entry.threadId)
      if (!child || child.background || thread.delegates?.has(entry.threadId)) return true
    }
    const owner = typeof entry.toolCallId === 'string' && adapter.callOwner ? adapter.callOwner(entry.toolCallId, thread.id) : null
    if (owner && (thread.delegates?.has(owner) || workflowAgentOf(thread, owner))) return true
    return false
  }

  /** Whether a pending workflow request belongs to a background/detached workflow (not the current foreground turn). */
  function isDetachedWorkflowPending(thread, entry) {
    const owner = typeof entry.toolCallId === 'string' && adapter.callOwner ? adapter.callOwner(entry.toolCallId, thread.id) : null
    const isWf = Boolean(entry.workflow)
      || /^workflow:/.test(String(entry.toolCallId ?? ''))
      || Boolean(owner && workflowAgentOf(thread, owner))
    if (!isWf) return false
    const detachedItemIds = new Set([...(thread.detachedWorkflows?.values() ?? [])].map((wf) => wf.itemId))
    if (entry.workflowItemId && detachedItemIds.has(entry.workflowItemId)) return true
    const items = workflowItems(thread)
    const matched = items.find((candidate) =>
      (entry.workflowItemId && candidate.item.id === entry.workflowItemId)
      || (entry.workflowRunId && (candidate.item.workflowRun?.id === entry.workflowRunId || candidate.item.workflowRun?.runId === entry.workflowRunId))
      || (entry.workflowAgentId && candidate.item.workflowRun?.workflowProgress?.some((part) => part.type === 'workflow_agent' && part.id === entry.workflowAgentId))
    )
    if (matched) return Boolean(matched.item.workflowRun?.background || detachedItemIds.has(matched.item.id) || matched.turn !== thread.projector.activeTurn)
    return Boolean(thread.detachedWorkflows?.size || items.some((candidate) => candidate.item.workflowRun?.background && candidate.item.workflowRun?.status === 'running'))
  }

  /** Pending requests owned by background sub-agents or workflows, exempt from ordinary root turn completion. */
  function isBackgroundPending(thread, entry) {
    if (entry.detached) return true
    if (isDelegatePending(thread, entry)) return true
    if (entry.workflow || /^workflow:/.test(String(entry.toolCallId ?? ''))) return true
    return false
  }

  /**
   * The cards a turn's end closes: all but the background questions (which leave the turn) and background
   * sub-agent / workflow approvals (which are reclaimed by abortDelegatePending / abortWorkflowPending / closeThread).
   */
  function abortTurnRequests(thread, why) {
    for (const entry of [...thread.pending.values()]) {
      if (isBackgroundPending(thread, entry)) continue
      if (!backgroundQuestion(thread, entry)) entry.abort(why)
      else entry.detach?.()
    }
  }

  /** Opens an agent-started turn; `text` is the prompt the agent ran (a cron run's echo), shown as its user message. */
  function startAgentTurn(thread, { text = null, idleClose = false, quietClose = false } = {}) {
    if (thread.running || thread.projector.activeTurn) return false
    clearHostIdleTimer(thread)
    thread.agentTurn = { startedAtMs: Date.now(), idleClose: Boolean(idleClose), quietClose: Boolean(quietClose), sawReply: false, timer: null, turnId: null }
    thread.usage.turn = null
    const notes = []
    const input = typeof text === 'string' && text.trim() ? [{ type: 'text', text, text_elements: [] }] : null
    const turn = thread.projector.startTurn({ input }, notes)
    thread.agentTurn.turnId = turn.id
    emit(notes)
    thread.publishStatus()
    return true
  }

  /** Closes an agent-started turn: its usage counts like a prompt's, and queued messages run next. */
  function endAgentTurn(thread, { status = 'completed', error = null, allowReopen = true } = {}) {
    const state = thread.agentTurn
    if (!state || thread.prompt) return
    clearTimeout(state.timer)
    thread.agentTurn = null
    thread.approvedPaths.clear()
    settleStale(thread)
    clearTimeout(thread.liveUsage?.timer)
    const prevLiveUsage = thread.liveUsage?.usage ?? null
    thread.liveUsage = null
    thread.agentTurnUntil = allowReopen && state.idleClose && status === 'completed' ? Date.now() + 60000 : 0
    abortTurnRequests(thread, 'Turn ended.')
    const turn = thread.projector.activeTurn
    const toolCalls = turn ? turn.items.filter((item) => !['userMessage', 'agentMessage', 'reasoning', 'plan', 'contextCompaction'].includes(item.type)).length : 0
    const failure = status === 'failed' && error ? { message: namedMessage(error.message ?? 'The model request failed.'), codexErrorInfo: error.codexErrorInfo ?? null, additionalDetails: error.additionalDetails ?? null } : null
    if (thread.autoCompaction) {
      const { item, turnId: autoTurnId } = thread.autoCompaction
      thread.autoCompaction = null
      if (status === 'completed') notify('item/completed', { item, threadId: thread.id, turnId: autoTurnId, completedAtMs: Date.now() })
    }
    if (failure) notify('error', { error: failure, willRetry: false, threadId: thread.id, turnId: turn?.id ?? '' })
    settleTurnWorkflows(thread, turn, status)
    const completion = thread.projector.completeTurn({ status, ...(failure ? { error: failure } : {}) })
    fillSettledCommandOutputs(thread, turn, completion)
    const turnUsage = thread.usage.turn
    thread.usage.turn = null
    if (turnUsage) {
      thread.usage.total = addUsage(thread.usage.total, turnUsage)
      thread.usage.last = { ...addUsage(null, turnUsage) }
      ledger.record({ threadId: thread.id, model: thread.model ?? currentModelOf(thread), usage: turnUsage, toolCalls, startedAtMs: state.startedAtMs, completedAtMs: Date.now() })
      if (!thread.deleted) thread.publishUsage(turn?.id)
    } else if (prevLiveUsage && !thread.deleted) {
      // Reconcile any provisional mid-turn liveUsage so renderer turnStats.lastUsage matches server thread.usage.total.
      thread.publishUsage(turn?.id)
    }
    if (!thread.deleted) emit(completion)
    thread.save()
    thread.remember({ updatedAt: Date.now() })
    if (!isThreadActive(thread)) return
    // Keep the warm spare alive (and matching any permission mode change) for /clear or New session.
    warmSpare(thread)
    thread.publishStatus()
    void refreshBackground(thread)
    setImmediate(() => {
      drainQueue(thread)
      if (!thread.running) scheduleHostIdle(thread)
    })
  }

  /**
   * An agent turn with no end signal (Qwen's cron runs): closed once the agent has gone quiet after a model round's
   * usage report, with no tool still running and no question or approval waiting; without a usage report (a failed
   * model call) after a longer quiet spell.
   */
  function armAgentTurnClose(thread, afterUsage) {
    const state = thread.agentTurn
    if (!state?.idleClose) return
    clearTimeout(state.timer)
    state.usageSeen = Boolean(afterUsage)
    const wait = () => {
      const delay = state.usageSeen || (state.quietClose && state.sawReply) ? AGENT_TURN_QUIET_MS : AGENT_TURN_STALL_MS
      state.timer = setTimeout(() => {
        if (thread.agentTurn !== state) return
        const rootPending = [...thread.pending.values()].some((entry) => !isBackgroundPending(thread, entry))
        const busy = rootPending || (thread.projector.activeTurn?.items ?? []).some((item) => item.status === 'inProgress')
        if (busy) return wait()
        if (state.quietClose || adapter.turnUsage) agentTurnUsage(thread)
        endAgentTurn(thread)
      }, delay)
      state.timer.unref?.()
    }
    wait()
  }

  /**
   * An agent whose session/prompt returns only once its background commands end (Antigravity): once it is quiet with
   * nothing but those running (adapter.backgroundIdle), the app's turn ends (they move to Background tasks) while the
   * prompt stays open (thread.detachedPrompt). What the agent says later (a command ended, one still running) is a turn
   * of its own, closed the same way or when the prompt returns; a new prompt releases the open one at once.
   */
  const BACKGROUND_IDLE_BACKOFF_MS = [300, 600, 1200, 2500]

  function armBackgroundIdle(thread, { rearm = false } = {}) {
    if (!adapter.backgroundIdle) return
    clearTimeout(thread.backgroundIdleTimer)
    thread.backgroundIdleTimer = null
    if (!rearm) thread.backgroundIdleBackoff = 0
    if (!thread.prompt && !thread.agentTurn && !thread.detachedPrompt?.suppressedAfterCancel) return
    let baseDelay = BACKGROUND_IDLE_MS
    try {
      const custom = adapter.backgroundIdleDelay?.(ctx, thread)
      if (Number.isFinite(custom) && custom > 0) baseDelay = custom
    } catch {}
    const step = rearm
      ? Math.min((thread.backgroundIdleBackoff ?? 0) + 1, BACKGROUND_IDLE_BACKOFF_MS.length - 1)
      : 0
    thread.backgroundIdleBackoff = step
    const delay = step === 0 ? baseDelay : Math.max(baseDelay, BACKGROUND_IDLE_BACKOFF_MS[step])
    thread.backgroundIdleTimer = setTimeout(() => settleBackgroundIdle(thread), delay)
    thread.backgroundIdleTimer.unref?.()
  }

  /** The usage an agent-started turn of an agent that reports it per prompt (adapter.turnUsage) added since it began. */
  function agentTurnUsage(thread, result = null) {
    if (!adapter.turnUsage || !thread.agentTurn) return
    try {
      const reported = adapter.turnUsage(result, { ctx, thread, since: thread.agentTurn.startedAtMs })
      const usage = normalizeUsage(reported?.usage)
      if (usage) thread.usage.turn = usage
    } catch (error) { log(`turn usage: ${error?.message ?? error}`) }
  }

  function settleBackgroundIdle(thread) {
    thread.backgroundIdleTimer = null
    if (thread.closing || threads.get(thread.id) !== thread) return
    const state = thread.prompt
    const own = !state && thread.agentTurn && !thread.agentTurn.fromLog ? thread.agentTurn : null
    const suppressedDetached = !state && !own && thread.detachedPrompt?.suppressedAfterCancel ? thread.detachedPrompt : null
    if (!(state?.promptSent && !state.cancelled) && !own && !suppressedDetached) return
    if (suppressedDetached) {
      let suppressedIdle = null
      try { suppressedIdle = adapter.backgroundIdle(ctx, thread) ?? null } catch (error) { log(`background idle: ${error?.message ?? error}`) }
      if (!suppressedIdle) { armBackgroundIdle(thread, { rearm: true }); return }
      thread.backgroundIdleBackoff = 0
      suppressedDetached.suppressedAfterCancel = false
      try { adapter.backgroundShown?.(thread, (suppressedIdle.calls ?? []).map((call) => call.toolCallId), ctx) } catch (error) { log(`background shown: ${error?.message ?? error}`) }
      return
    }
    const turn = thread.projector.activeTurn
    // { calls }: the agent is idle with commands in the background, calls naming the turn's own (none for a report).
    let idle = null
    try { idle = adapter.backgroundIdle(ctx, thread) ?? null } catch (error) { log(`background idle: ${error?.message ?? error}`) }
    const calls = idle?.calls ?? []
    const itemIds = new Set(calls.map((call) => thread.projector.calls.get(call.toolCallId)?.item?.id).filter(Boolean))
    const rootPending = [...thread.pending.values()].some((entry) => !isBackgroundPending(thread, entry))
    const busy = !idle || rootPending || thread.suppress || !turn
      || turn.items.some((item) => item.status === 'inProgress' && !itemIds.has(item.id) && !['agentMessage', 'reasoning', 'userMessage', 'plan', 'contextCompaction'].includes(item.type))
    // Not yet: looked at again while the turn runs (the agent may have gone quiet for a long model call).
    if (busy) { armBackgroundIdle(thread, { rearm: true }); return }
    thread.backgroundIdleBackoff = 0
    const notes = []
    // A workflow's call among them: its run goes on (background) and its card keeps following it after the turn ends.
    const workflows = []
    for (const call of calls) {
      const entry = thread.projector.calls.get(call.toolCallId)
      if (entry?.item?.workflowRun?.status === 'running') {
        workflows.push({ toolCallId: call.toolCallId, itemId: entry.item.id, call: { ...entry.call } })
        // Mark background before projector.apply emits item/completed so desktop-settings/quit-guard never drop it transiently.
        if (!entry.item.workflowRun.background) {
          const nextRun = { ...entry.item.workflowRun, background: true, sequence: (entry.item.workflowRun.sequence ?? 0) + 1 }
          entry.item = { ...entry.item, workflowRun: nextRun }
          if (turn) thread.projector.replaceItem(turn, entry.item)
        }
      }
    }
    for (const call of calls) {
      if (!thread.projector.calls.has(call.toolCallId)) continue
      try {
        notes.push(...thread.projector.apply({ sessionUpdate: 'tool_call_update', toolCallId: call.toolCallId, status: 'completed', content: [{ type: 'content', content: { type: 'text', text: call.notice } }] }))
      } catch (error) { log(`background call: ${error?.message ?? error}`) }
    }
    emit(notes)
    for (const workflow of workflows) {
      (thread.detachedWorkflows ??= new Map()).set(workflow.toolCallId, workflow)
      const run = workflowItems(thread).find((entry) => entry.item.id === workflow.itemId)?.item.workflowRun
      if (run?.status === 'running' && !run.background) setWorkflowRun(thread, workflow.itemId, { ...run, background: true, sequence: (run.sequence ?? 0) + 1 })
      watchWorkflows(thread)
    }
    try { adapter.backgroundShown?.(thread, calls.map((call) => call.toolCallId), ctx) } catch (error) { log(`background shown: ${error?.message ?? error}`) }
    if (state) {
      state.detached = true
      thread.detachedPrompt = state
      finishTurn(thread, { status: 'completed', error: null, result: null })
    } else {
      agentTurnUsage(thread)
      endAgentTurn(thread, { allowReopen: false })
    }
  }

  function formatTurnFailure(failure) {
    const message = failure instanceof RpcError ? failure.message : String(failure?.message ?? failure)
    const auth = AUTH_ERROR_RE.test(message)
    const quota = !auth && /RESOURCE_EXHAUSTED|TerminalQuotaError|quota (?:exceeded|exhausted)|exceeded your (?:current )?(?:token )?quota|insufficient (?:account )?balance/i.test(message)
    const own = adapter.errorInfo?.(message, failure) ?? null
    const named = own && typeof own === 'object' ? own.codexErrorInfo ?? null : own
    const shown = own && typeof own === 'object' && typeof own.message === 'string' && own.message ? own.message : message
    const details = own && typeof own === 'object' && typeof own.additionalDetails === 'string' ? own.additionalDetails : failure?.data ? JSON.stringify(failure.data).slice(0, 500) : null
    return { message: namedMessage(shown), codexErrorInfo: named ?? (auth ? 'unauthorized' : quota ? 'usageLimitExceeded' : null), additionalDetails: details }
  }

  /** The detached prompt returned (its background commands ended, or a new prompt released it). */
  function releaseDetached(thread, state, result, failure = null) {
    if (thread.detachedPrompt === state) thread.detachedPrompt = null
    if (thread.detachedCancelled === state) thread.detachedCancelled = null
    const hostCancelled = result?.stopReason === 'cancelled' || Boolean(state.hostCancelSent ?? state.cancelled)
    const cancelled = hostCancelled || Boolean(state.cancelled)
    const failed = Boolean(failure) && !cancelled
    const error = failed ? formatTurnFailure(failure) : null
    // Workflows it left running in the background: a host-cancelled/failed prompt stopped or failed them; one that returned
    // with no new prompt after it ended them (their call's end came first, else it is taken from here). A new prompt
    // that released it (even if an earlier turn was locally interrupted without session/cancel) leaves them running.
    if (thread.detachedWorkflows?.size && (hostCancelled || failed || !thread.prompt)) {
      for (const [toolCallId, workflow] of [...thread.detachedWorkflows.entries()]) {
        const wfCancelled = Boolean(workflow.stopRequested || hostCancelled)
        abortWorkflowPending(thread, { itemId: workflow.itemId }, wfCancelled ? 'Workflow stopped.' : failed ? 'Workflow failed.' : 'Workflow ended.')
        void finishDetachedWorkflow(thread, toolCallId, { status: failed ? 'failed' : 'completed', cancelled: wfCancelled, ...(failed ? { error: error?.message ?? null } : {}) })
      }
    } else if ((hostCancelled || failed) && !thread.prompt && !workflowItems(thread).some((entry) => entry.item.workflowRun.status === 'running')) {
      abortWorkflowPending(thread, { all: true }, hostCancelled ? 'Workflow stopped.' : 'Workflow failed.')
    }
    if (!thread.prompt && thread.agentTurn && !thread.agentTurn.fromLog) {
      clearTimeout(thread.backgroundIdleTimer)
      thread.backgroundIdleTimer = null
      agentTurnUsage(thread, result)
      const status = cancelled || thread.agentTurn.cancelRequested ? 'interrupted' : failed ? 'failed' : 'completed'
      endAgentTurn(thread, { status, ...(status === 'failed' ? { error } : {}), allowReopen: false })
    }
    thread.publishStatus()
    if (!thread.running && isThreadActive(thread)) scheduleHostIdle(thread)
  }

  /**
   * Turns the agent starts on its own that only its session log records (adapter.agentTurnLog: Kimi's turns for a
   * finished background task and its cron runs, which its ACP server never streams). Followed while the session's
   * process runs and no client turn is in flight: {start: {text}} opens an agent turn (the thread counts as running, so
   * a message the user sends waits in the queue instead of reaching a busy agent), {update} items are projected like
   * streamed ones, {usage} adds up, and {end: {status, error}} closes it.
   */
  function watchAgentTurns(thread) {
    if (!adapter.agentTurnLog || thread.agentLogTimer) return
    try { adapter.agentTurnLog(ctx, thread, { reset: true }) } catch (error) { log(`agent turns: ${error?.message ?? error}`) }
    thread.agentLogTimer = setInterval(() => pollAgentTurns(thread), 400)
    thread.agentLogTimer.unref?.()
  }

  /**
   * A call from the agent's log that its approval request already showed under the request's own id (MiniMax asks as
   * perm_<id>, and a turn it runs on its own streams nothing else): the log's record updates that row instead of adding
   * a second one. Matched by tool and arguments, once.
   */
  function loggedCall(thread, update) {
    if (update?.sessionUpdate !== 'tool_call' || !update.toolCallId || thread.projector.calls.has(update.toolCallId) || update.rawInput === undefined) return update
    const name = update.name ?? update.title
    const args = JSON.stringify(update.rawInput)
    thread.loggedCalls ??= new Set()
    const turnItems = new Set((thread.projector.activeTurn?.items ?? []).map((item) => item.id))
    const same = [...thread.projector.calls.values()].find((entry) => turnItems.has(entry.item.id) && !thread.loggedCalls.has(entry.call.toolCallId) && (entry.call.name ?? entry.call.title) === name && JSON.stringify(entry.call.rawInput) === args)
    if (!same) return update
    thread.loggedCalls.add(same.call.toolCallId)
    return { ...update, toolCallId: same.call.toolCallId }
  }

  function pollAgentTurns(thread) {
    if (!adapter.agentTurnLog) return
    if (thread.closing || threads.get(thread.id) !== thread) { clearInterval(thread.agentLogTimer); thread.agentLogTimer = null; return }
    // A client turn's own records are read (and passed over) once it has ended.
    if (thread.prompt || thread.suppress || !hostAlive(thread.host)) return
    if (thread.projector.activeTurn && !thread.agentTurn?.fromLog && !thread.agentTurn?.adopt) return
    let events = []
    try { events = adapter.agentTurnLog(ctx, thread) ?? [] } catch (error) { log(`agent turns: ${error?.message ?? error}`) }
    for (const event of events) {
      if (event?.start) {
        // The turn a request outside any turn opened (onPermission) is this one: the log takes it over.
        if (thread.agentTurn?.adopt) {
          Object.assign(thread.agentTurn, { adopt: false, fromLog: true, idleClose: false })
          clearTimeout(thread.agentTurn.timer)
          continue
        }
        if (thread.agentTurn?.fromLog) endAgentTurn(thread)
        if (!thread.prompt && !thread.projector.activeTurn && startAgentTurn(thread, { text: event.start.text ?? null })) thread.agentTurn.fromLog = true
      } else if (event?.update) {
        if (thread.agentTurn?.fromLog) onUpdate(thread, loggedCall(thread, event.update))
      } else if (event?.usage) {
        if (thread.agentTurn?.fromLog) thread.usage.turn = addUsage(thread.usage.turn, normalizeUsage(event.usage))
      } else if (event?.end) {
        if (thread.agentTurn?.fromLog) endAgentTurn(thread, { status: thread.agentTurn.cancelRequested ? 'interrupted' : event.end.status ?? 'completed', error: thread.agentTurn.cancelRequested ? null : event.end.error ?? null })
      }
    }
    // A background question whose task ended without this card's answer (the agent stopped it): its card closes.
    if (adapter.backgroundQuestionOpen) {
      for (const entry of thread.pending.values()) {
        if (!backgroundQuestion(thread, entry)) continue
        let open = true
        try { open = adapter.backgroundQuestionOpen(thread, entry.toolCallId) !== false } catch {}
        if (!open) entry.abort('The question was closed.')
      }
    }
  }

  /** False when the agent says it saved nothing of the thread's session yet (adapter.hasSavedSession); true otherwise. */
  function savedSession(thread) {
    try { return adapter.hasSavedSession(ctx, thread.id) !== false } catch { return true }
  }

  /**
   * A change the thread's agent process read at launch (connectors, keys, sign-in, skills, settings): an idle thread
   * restarts at its next turn; one in a turn keeps its process until the turn ends (staleAfterTurn, settleStale).
   */
  function markStale(thread) {
    if (thread.running) thread.staleAfterTurn = true
    else thread.hostKey = 'stale'
  }
  function staleAll() {
    for (const thread of threads.values()) markStale(thread)
    void dropUtility()
    void dropSpare()
  }
  /** A change that came during the turn, applied now that the turn has ended. */
  function settleStale(thread) {
    if (!thread.staleAfterTurn || thread.running) return
    thread.staleAfterTurn = false
    if (thread.host) thread.hostKey = 'stale'
  }

  /** Starts (or restarts) the thread's agent process for its current settings (one start at a time per thread). */
  async function ensureHost(thread, options = {}) {
    while (thread.ensuring) { try { await thread.ensuring } catch {} }
    if (closed || thread.closing || threads.get(thread.id) !== thread) throw new RpcError(SERVER_ERROR, 'Session closed.')
    if (options.guard?.() === false) throw new Error('Stopped before the prompt was sent.')
    clearHostIdleTimer(thread)
    const starting = startHost(thread, options)
    thread.ensuring = starting
    try {
      return await starting
    } finally {
      if (thread.ensuring === starting) thread.ensuring = null
      if (!thread.running) scheduleHostIdle(thread)
    }
  }

  const sessionMetaFor = (config) => {
    const meta = adapter?.sessionMeta?.(ctx, config)
    return isRecord(meta) ? { _meta: meta } : {}
  }

  async function startHost(thread, { create = false, keepRunning = false, restarted = false } = {}) {
    const ensureOpen = () => {
      if (closed || thread.closing || threads.get(thread.id) !== thread) throw new RpcError(SERVER_ERROR, 'Session closed.')
    }
    clearHostIdleTimer(thread)
    await prepare()
    ensureOpen()
    settleStale(thread)
    const config = launchConfig(thread)
    const key = keyOf(config)
    // Never stop a live host while a foreground or agent-started turn is actively running on it: mark it stale so the
    // process restarts cleanly once the turn finishes (settleStale -> next turn's ensureHost).
    const turnInFlight = Boolean((thread.prompt?.promptSent && !thread.prompt.detached) || thread.agentTurn)
    if (hostAlive(thread.host) && thread.sessionReady && (thread.hostKey === key || keepRunning || turnInFlight)) {
      if (turnInFlight && thread.hostKey !== key) thread.staleAfterTurn = true
      return thread.host
    }
    // An agent that keeps nothing of a session until its first prompt (adapter.hasSavedSession: Gemini) can't reopen it in a
    // new process (session/load: "Invalid session identifier"): such a session keeps its process, and the new settings
    // apply from the next turn, once there is something to reopen.
    if (hostAlive(thread.host) && thread.sessionReady && adapter?.hasSavedSession && !savedSession(thread)) return thread.host
    if (hostAlive(thread.host) && thread.sessionReady && await deferRestart(thread, config, key)) {
      ensureOpen()
      if (hostAlive(thread.host)) return thread.host
    }
    ensureOpen()
    if (hostAlive(thread.host) && thread.hostKey !== key) await stopHost(thread)
    ensureOpen()
    if (thread.host && !hostAlive(thread.host)) {
      const dead = thread.host
      thread.host = null
      thread.hostKey = null
      thread.sessionReady = false
      void dead.stop()
    }
    if (!thread.host) await flushProfileOps(thread)
    ensureOpen()
    const launch = adapter.launch(ctx, config)
    thread.appToolsInLaunch = launch.appToolsInLaunch === true
    if (launch.agentHome && !thread.agentHome) { thread.agentHome = launch.agentHome; thread.remember() }
    // Reuse a matching warm spare (adapter.spareHost: Antigravity) when reopening a session on thread/resume or after
    // idle reaping, avoiding a multi-second cold backend boot. Never remove the thread's own folder.
    const prevLaunchDir = thread.launchDir
    const warm = !restarted && !create && adapter?.spareHost && spares.size > 0 ? await takeSpare(thread, config, launch, { discardDraftDir: false }) : null
    if (warm) {
      if (closed || thread.closing || threads.get(thread.id) !== thread) {
        thread.launchDir = prevLaunchDir
        void stopSpareEntry(warm)
        throw new RpcError(SERVER_ERROR, 'Session closed.')
      }
      thread.appToolsInLaunch = warm.launch.appToolsInLaunch === true
      thread.host = warm.host
      thread.hostKey = key
      thread.hostConfig = config
      thread.deferredKey = null
      thread.staleAfterTurn = false
      thread.sandboxed = warm.sandboxed
      thread.sessionReady = false
      warm.host.on('exit', (info) => onHostExit(thread, warm.host, info))
      warm.host.on('notification', (method, params) => onAgentNotification(thread, method, params))
      try {
        await openSession(thread, warm.host)
        if (closed || thread.closing || threads.get(thread.id) !== thread) throw new RpcError(SERVER_ERROR, 'Session closed.')
        thread.remember()
        return warm.host
      } catch (error) {
        if (thread.host === warm.host) { thread.host = null; thread.hostKey = null; thread.sessionReady = false }
        thread.launchDir = prevLaunchDir
        await stopSpareEntry(warm)
        if (closed || thread.closing || threads.get(thread.id) !== thread) throw error
        log(`spare openSession failed, falling back to fresh host: ${error?.message ?? error}`)
        return startHost(thread, { create, keepRunning, restarted: true })
      }
    }
    const line = commandLine(program, launch.args)
    const wrapped = wrapLaunch(line, { profile: config.sandbox, writable: config.writable, agentPaths: [...adapter.agentPaths(agentEnv), stateDir, config.threadDir], profileFile: path.join(config.threadDir, 'agent.sb'), ...sandboxExtras() })
    const host = new AgentHost({ stopSignal: adapter?.stopSignal,
      command: wrapped.command, args: wrapped.args, env: { ...agentEnv, ...launch.env }, cwd: thread.cwd,
      clientCapabilities: adapter.clientCapabilities, handlers: hostHandlers(thread), log: serverLog, label: `${adapter.id}:${thread.id.slice(0, 8)}`,
    })
    thread.host = host
    thread.hostKey = key
    thread.hostConfig = config
    thread.deferredKey = null
    // A fresh process reads the current settings: a change pending from a turn is in it.
    thread.staleAfterTurn = false
    thread.sandboxed = wrapped.sandboxed
    thread.sessionReady = false
    settleOnExit(host, launch)
    host.on('exit', (info) => onHostExit(thread, host, info))
    host.on('notification', (method, params) => onAgentNotification(thread, method, params))
    try {
      await host.start()
      if (closed || thread.closing || threads.get(thread.id) !== thread) throw new RpcError(SERVER_ERROR, 'Session closed.')
      // State the agent creates on its first start (MiniMax's database) that the adapter fills in: one restart reads it.
      let again = false
      if (!restarted && adapter.afterStart) { try { again = adapter.afterStart(ctx, launch) === true } catch (error) { log(`after start: ${error?.message ?? error}`) } }
      if (again) {
        thread.host = null
        thread.hostKey = null
        await host.stop()
        return startHost(thread, { create, keepRunning, restarted: true })
      }
      if (create) {
        const result = await host.call('session/new', { cwd: thread.cwd, mcpServers: sessionMcpServers(thread, thread.id, host), ...additionalDirectoriesFor(host, thread), ...sessionMetaFor(config) }, 120000)
        return { host, created: result }
      }
      await openSession(thread, host)
      if (closed || thread.closing || threads.get(thread.id) !== thread) throw new RpcError(SERVER_ERROR, 'Session closed.')
      return host
    } catch (error) {
      if (thread.host === host) { thread.host = null; thread.hostKey = null; thread.sessionReady = false }
      void host.stop()
      if (closed || thread.closing || threads.get(thread.id) !== thread) throw error
      throw agentError(error, host)
    }
  }

  /**
   * A settings change that needs a new agent process (the launch key changed: a connector or tool switch, an added
   * folder, a mode) while the session's process still runs background work (its background shells, monitors or
   * sub-agents, or jobs it scheduled): a restart would kill that work without notice. The process keeps running with
   * its current settings, the user is told once, and the change applies at the first turn after the work has ended.
   * A change that tightens what the process may do (a stricter sandbox, or an agent that must ask again: askAllInLaunch)
   * restarts anyway, saying what stopped.
   */
  async function deferRestart(thread, config, key) {
    if (!thread.hostConfig) return false
    await refreshBackground(thread)
    let scheduled = false
    try { scheduled = Boolean(adapter.keepLoaded?.(thread)) } catch {}
    const work = backgroundWorkNames(thread)
    if (!work.length && !scheduled) return false
    const rank = { none: 0, 'workspace-write': 1, 'read-only': 2 }
    const before = thread.hostConfig
    const askRank = (value) => (value === 'ask' ? 2 : value ? 1 : 0)
    const shrunkWritable = (before.writable ?? []).some((root) => !(config.writable ?? []).includes(root))
    const tighter = (rank[config.sandbox] ?? 1) > (rank[before.sandbox] ?? 1)
      || (adapter.askAllInLaunch && askRank(config.askAll) > askRank(before.askAll))
      || shrunkWritable
    const listed = work.length ? work.slice(0, 3).join(', ') + (work.length > 3 ? ', …' : '') : 'scheduled tasks'
    if (tighter) {
      await thread.services.killAll()
      try { adapter.stopAllBackground?.(thread) } catch (error) { log(`stop background: ${error?.message ?? error}`) }
      for (const entry of [...thread.pending.values()]) if (isBackgroundPending(thread, entry)) entry.abort('Permission mode tightened.')
      settleLiveDelegatesOnHostGone(thread, 'interrupted')
      notify('warning', { threadId: thread.id, message: `${adapter.name} restarted to apply the stricter permission mode, which stopped its background work (${listed}).` })
      return false
    }
    if (thread.deferredKey !== key) {
      thread.deferredKey = key
      notify('warning', { threadId: thread.id, message: `${adapter.name} keeps its current settings while its background work runs (${listed}). Your change applies once that work has ended.` })
    }
    return true
  }

  /** What runs in the background of a loaded session, for notices: its background commands, delegates, workflows and agent tasks. */
  function backgroundWorkNames(thread) {
    const names = thread.services.running().map((term) => term.command).filter(Boolean)
    try { for (const entry of adapter.backgroundProcesses?.(thread, ctx) ?? []) if (entry?.command) names.push(entry.command) } catch {}
    for (const delegate of thread.delegates?.values() ?? []) {
      if (delegate.status !== 'running' && delegate.status !== 'pendingInit') continue
      const label = (store.has(delegate.id) ? store.get(delegate.id)?.agentLabel : null) ?? delegate.member?.agentName ?? 'Sub-agent'
      names.push(label)
    }
    for (const entry of workflowItems(thread)) {
      if (entry.item.workflowRun.status !== 'running') continue
      names.push(entry.item.workflowRun.name || 'Workflow')
    }
    return names.map((name) => String(name).replace(/\s+/g, ' ').slice(0, 60))
  }

  /** The agent's own background work, read again (adapter.refreshBackground: Qwen's task registry). */
  async function refreshBackground(thread) {
    if (!adapter.refreshBackground) return
    const host = hostAlive(thread.host) && thread.sessionReady ? thread.host : null
    try { await adapter.refreshBackground(ctx, thread, host) } catch (error) { log(`background tasks: ${error?.message ?? error}`) }
  }

  /** A message behind the agent's name, once (agentError's words already carry it: no "Gemini CLI: Gemini CLI: …"). */
  function namedMessage(text) {
    const value = String(text ?? '')
    return value.startsWith(`${adapter.name}: `) || value.startsWith(`${adapter.name} stopped: `) || value.startsWith(`${adapter.name} failed: `) ? value : `${adapter.name}: ${value}`
  }

  function agentError(error, host) {
    // Missing credentials the agent words its own way (Gemini: 'Gemini API key is missing or not configured.'):
    // Codex's unauthorized error, with what the selected sign-in method needs (adapter.authHint).
    // A hint object ({message, codexErrorInfo}) replaces the agent's words: its "auth required" had another cause (Kimi:
    // a broken config.toml, adapter.authHint runs its doctor), so neither the sign-in remedy nor 'unauthorized' fits.
    let hint = null
    if (error instanceof RpcError && adapter?.authHint) { try { hint = adapter.authHint(ctx, error.message) ?? null } catch {} }
    if (hint && typeof hint === 'object' && typeof hint.message === 'string') return new RpcError(SERVER_ERROR, `${adapter.name}: ${hint.message}`, { codexErrorInfo: hint.codexErrorInfo ?? 'other' })
    const sentence = (text) => { const value = String(text ?? '').trim(); return /[.!?。！？]$/.test(value) ? value : `${value}.` }
    if (hint) return new RpcError(SERVER_ERROR, `${adapter.name}: ${sentence(error.message)} ${hint}`, { codexErrorInfo: 'unauthorized' })
    if (error instanceof RpcError && AUTH_ERROR_RE.test(error.message)) return new RpcError(SERVER_ERROR, `${adapter.name}: ${sentence(error.message)} Sign in from the account menu, or configure ${adapter.name} in its own settings.`, { codexErrorInfo: 'unauthorized' })
    const gone = host?.exited || host?.transport?.closed
    if (error instanceof RpcError && !gone) return error
    return new RpcError(SERVER_ERROR, `${adapter.name} ${gone ? 'stopped' : 'failed'}: ${error?.message ?? error}${host?.stderrTail?.(800) ?? ''}`)
  }

  /** Reopens a thread's session in a fresh process: resume (no replay) when offered, else load (replay ignored). */
  async function openSession(thread, host) {
    const listener = (update) => onUpdate(thread, update)
    host.attach(thread.id, listener)
    let result
    const storedIn = thread.agentCwd ?? thread.cwd
    if (host.can('resume')) {
      result = await host.call('session/resume', { sessionId: thread.id, cwd: storedIn, mcpServers: sessionMcpServers(thread, thread.id, host), ...additionalDirectoriesFor(host, thread), ...sessionMetaFor(thread.hostConfig) }, 120000)
    } else {
      thread.suppress = true
      // The agent's own copy may be gone (Gemini's session retention): the adapter can write it back from the history.
      const restored = adapter.beforeLoad?.(ctx, thread.id, { cwd: thread.cwd, turns: thread.projector.turns }) === true
      if (restored) thread.pendingNote = `${adapter.name} had deleted its copy of this conversation (its session retention period ended). OpenClaude Desktop restored the messages from its own history; earlier tool results are not included.`
      result = await host.call('session/load', { sessionId: thread.id, cwd: storedIn, mcpServers: sessionMcpServers(thread, thread.id, host), ...additionalDirectoriesFor(host, thread), ...sessionMetaFor(thread.hostConfig) }, 180000)
      try { adapter.afterLoad?.(ctx, thread.id) } catch {}
      // An agent that replays the conversation after session/load answers (adapter.replaysAfterLoad: Gemini): the
      // replay stays suppressed until the stream has gone quiet, so it never lands in the next turn.
      if (adapter.replaysAfterLoad) await replayQuiet(thread, host)
    }
    // A session that moved (/cd) moves again in every new process: the agent restores it where it was stored.
    if (thread.agentCwd && thread.agentCwd !== thread.cwd && adapter.changeDirectory) {
      try { await adapter.changeDirectory(ctx, host, thread.id, thread.cwd) } catch (error) { notify('warning', { threadId: thread.id, message: `${adapter.name} could not continue in ${thread.cwd}: ${error?.message ?? error}` }) }
    }
    thread.sessionReady = true
    thread.toolsReady = awaitSessionTools(thread, host)
    await afterSession(thread, host, result)
  }

  /** Resolves once `thread` got no agent update for REPLAY_QUIET_MS (at most REPLAY_WAIT_MS after the load answered). */
  async function replayQuiet(thread, host) {
    const answered = Date.now()
    while (hostAlive(host) && !thread.closing && !closed && Date.now() - answered < REPLAY_WAIT_MS && Date.now() - Math.max(answered, thread.lastUpdateAt ?? 0) < REPLAY_QUIET_MS) {
      await new Promise((resolve) => setTimeout(resolve, 100))
    }
  }

  /**
   * An agent that declares a session's MCP tools only once its servers have connected (adapter.awaitSessionTools: Qwen
   * discovers them in the background, and after session/resume the first prompt went out with none of OpenClaude Desktop's
   * tools): the thread's next prompt waits for them (runTurnBody), as long as the adapter allows. null when no wait.
   */
  function awaitSessionTools(thread, host) {
    if (!adapter.awaitSessionTools || !appTools || thread.appToolsInLaunch || (thread.tools?.disabledServers ?? []).includes(appTools.name)) return null
    return Promise.resolve().then(() => adapter.awaitSessionTools(ctx, host, thread.id, appTools.name)).catch(() => false)
  }

  /** Records the modes, models and config options a new or reopened session reported, synchronously. */
  function recordSessionOpen(thread, host, result) {
    void host
    thread.sessionOpenedAt = Date.now()
    thread.acp.modes = result?.modes ?? thread.acp.modes
    thread.acp.models = result?.models ?? thread.acp.models
    thread.acp.configOptions = result?.configOptions ?? thread.acp.configOptions
    // An agent whose reported mode is not what its engine starts in (Kimi always says 'default', while its config's
    // default_permission_mode / default_plan_mode, or a resumed session's last mode, decide the engine's) gets the
    // thread's mode sent on every open, so the bridge's approvals and plan state are the ones in force.
    thread.acp.mode = adapter.syncModeOnOpen ? null : result?.modes?.currentModeId ?? thread.acp.mode
    rememberModels(thread)
    // A new process: the agent's log is followed from here (its earlier records are history).
    if (adapter.agentTurnLog) { clearInterval(thread.agentLogTimer); thread.agentLogTimer = null; watchAgentTurns(thread) }
    // A run still going when the session reopens (a background workflow): followed again.
    if (adapter.workflowTasks && workflowItems(thread).some((entry) => entry.item.workflowRun.status === 'running')) watchWorkflows(thread)
  }

  /** Applies the thread's mode, model and effort to a live host. */
  async function applySessionSettings(thread, host) {
    if (closed || thread.closing || thread.host !== host || !hostAlive(host)) return
    await applyAgentMode(thread)
    if (closed || thread.closing || thread.host !== host || !hostAlive(host)) return
    await applyModel(thread)
  }

  /** Applies the thread's mode, model and effort to a new or reopened session. */
  async function afterSession(thread, host, result) {
    recordSessionOpen(thread, host, result)
    await applySessionSettings(thread, host)
  }

  function rememberModels(thread) {
    rememberModelEfforts(thread)
    const models = modelsFromSession(thread)
    if (models.length) store.setCache('modelRows', models)
    if (!thread.model) thread.model = currentModelOf(thread)
  }

  function currentModelOf(thread) {
    if (adapter?.preferConfigModels) {
      const value = modelOption(thread)?.currentValue
      if (value) return value
    }
    if (thread.acp.models?.currentModelId) return thread.acp.models.currentModelId
    return modelOption(thread)?.currentValue ?? null
  }

  const modelOption = (thread) => (thread.acp.configOptions ?? []).find((entry) => entry.category === 'model' || entry.id === 'model')

  function effortOption(thread) {
    return (thread.acp.configOptions ?? []).find((entry) => entry.category === 'thought_level')
  }

  /** The thread's reasoning effort: the one it asked for, else the session's current thought level. */
  const effortOf = (thread) => thread.effort ?? effortOption(thread)?.currentValue ?? null

  /** A config option's choices (grouped options flattened). */
  const choicesOf = (option) => (option?.options ?? []).flatMap((entry) => (Array.isArray(entry.options) ? entry.options : [entry]))

  /** {efforts, defaultEffort} of a session's thought_level option (the efforts of the session's current model only). */
  function thoughtEfforts(configOptions) {
    const option = (configOptions ?? []).find((entry) => entry.category === 'thought_level')
    if (!option) return { efforts: [], defaultEffort: null }
    return { efforts: choicesOf(option).map((choice) => ({ id: choice.value, name: choice.name ?? choice.value })), defaultEffort: option.currentValue ?? null }
  }

  /** The adapter's own per-model facts (Kimi: config.toml), by model id. */
  function modelCatalog() {
    try { return new Map((adapter?.modelCatalog?.(ctx) ?? []).map((model) => [model.id, model])) } catch (error) { log(`model catalog: ${error?.message ?? error}`); return new Map() }
  }

  /**
   * A session's thought_level option belongs to its current model only: it is recorded under that model
   * (store cache modelEfforts), so model/list gives every model its own efforts, never the current one's.
   */
  function rememberModelEfforts(thread, { probe = false } = {}) {
    const id = currentModelOf(thread)
    if (!id || !thread.acp.configOptions) return
    const known = { ...(store.cache.modelEfforts ?? {}) }
    const live = thoughtEfforts(thread.acp.configOptions)
    // The default is what a fresh session starts on (a probe); a live session's level is the thread's own choice.
    known[id] = { efforts: live.efforts, defaultEffort: probe ? live.defaultEffort : known[id]?.defaultEffort ?? live.defaultEffort }
    if (JSON.stringify(known[id]) !== JSON.stringify(store.cache.modelEfforts?.[id])) store.setCache('modelEfforts', known)
  }

  /** Per-model facts for a model/list row: the live session for its current model, else the catalog, else what was recorded. */
  function modelInfo(thread, id, catalog = modelCatalog()) {
    // An agent with no thought_level option may still know a model's efforts (Gemini: its thinking level or budget).
    let own = null
    if (!catalog.has(id) && adapter?.modelEfforts) { try { own = adapter.modelEfforts(id) ?? null } catch {} }
    const listed = catalog.get(id) ?? own ?? {}
    const known = store.cache.modelEfforts?.[id]
    if (thread && id === currentModelOf(thread) && thread.acp.configOptions) {
      const live = thoughtEfforts(thread.acp.configOptions)
      return { ...listed, efforts: live.efforts, defaultEffort: listed.defaultEffort ?? known?.defaultEffort ?? live.defaultEffort }
    }
    if (Array.isArray(catalog.get(id)?.efforts)) return listed
    if (known) return { ...listed, efforts: known.efforts, defaultEffort: known.defaultEffort }
    if (Array.isArray(listed.efforts)) return listed
    return { ...listed, efforts: [], defaultEffort: null }
  }

  /** model/list rows from a session's ACP models or model config option, each with its own efforts. */
  function modelsFromSession(thread) {
    const catalog = modelCatalog()
    const row = (id, name, description, contextWindow, isDefault) => {
      const info = modelInfo(thread, id, catalog)
      return { id, name: name ?? info.name ?? id, description: description || info.description || '', contextWindow: contextWindow ?? info.contextWindow ?? null, efforts: info.efforts ?? [], defaultEffort: info.defaultEffort ?? null, inputModalities: info.inputModalities ?? null, isDefault }
    }
    const option = modelOption(thread)
    if (adapter?.preferConfigModels && option) {
      return choicesOf(option).map((entry) => row(entry.value, entry.name, entry.description, null, entry.value === option.currentValue))
    }
    if (thread.acp.models?.availableModels?.length) {
      return thread.acp.models.availableModels.map((model) => row(model.modelId, model.name, model.description, model._meta?.contextLimit ?? null, model.modelId === thread.acp.models.currentModelId))
    }
    return choicesOf(option).map((entry) => row(entry.value, entry.name, entry.description, null, entry.value === option.currentValue))
  }

  /**
   * Model discovery: each model's own thought_level option, read by switching the throwaway session through
   * the models (session/set_config_option answers with the new model's options). Skipped when the adapter
   * knows every model's efforts itself.
   */
  async function probeModelEfforts(host, sessionId, probe) {
    const option = modelOption(probe)
    if (!option || !Array.isArray(probe.acp.configOptions)) return
    rememberModelEfforts(probe, { probe: true })
    const catalog = modelCatalog()
    const pending = choicesOf(option).map((choice) => choice.value).filter((value) => value !== option.currentValue && !Array.isArray(catalog.get(value)?.efforts)).slice(0, 40)
    const deadline = Date.now() + 25000
    for (const value of pending) {
      if (Date.now() > deadline || !hostAlive(host)) break
      try {
        const result = await host.call('session/set_config_option', { sessionId, configId: option.id, value }, 10000)
        if (!Array.isArray(result?.configOptions)) break
        rememberModelEfforts({ acp: { models: null, configOptions: result.configOptions } }, { probe: true })
      } catch (error) {
        log(`model discovery ${value}: ${error?.message ?? error}`)
      }
    }
  }

  /**
   * The ACP mode for the thread's OpenClaude Desktop mode: plan for the read-only modes a user is in (Plan, chat, review), the
   * agent's asking mode otherwise. readOnly (a /workflow agent nobody answers) stays in the asking mode: the agent's plan
   * mode would have it write a plan and end on a plan review or question (Kimi), or take its shell away and wait for
   * the user (Gemini); decide() refuses its edits and the read-only sandbox holds.
   */
  async function applyAgentMode(thread) {
    const host = thread.host
    if (!hostAlive(host) || !thread.sessionReady) return
    const wanted = usesAgentPlanMode(thread.permission.mode) ? adapter.modeIds.plan : adapter.modeIds.default
    const available = new Set([...(thread.acp.modes?.availableModes ?? []).map((mode) => mode.id), ...((thread.acp.configOptions ?? []).find((entry) => entry.category === 'mode')?.options ?? []).map((option) => option.value)])
    if (!wanted || !available.has(wanted) || thread.acp.mode === wanted) return
    try {
      if (thread.acp.modes) await host.call('session/set_mode', { sessionId: thread.id, modeId: wanted }, 30000)
      else await host.call('session/set_config_option', { sessionId: thread.id, configId: 'mode', value: wanted }, 30000)
      thread.acp.mode = wanted
    } catch (error) {
      log(`set mode ${wanted} for ${thread.id}: ${error?.message ?? error}`)
    }
  }

  /**
   * Applies the thread's model, then its effort against the new model's own options. The model goes through
   * session/set_config_option when the agent offers a model option: it answers with the new model's options
   * (efforts included) and, on Qwen, changes this session only (session/set_model would also rewrite Qwen's
   * global default model). Runs at every session (re)open and before every prompt, so a model or effort picked
   * in an open session applies from the next turn.
   */
  async function applyModel(thread) {
    const host = thread.host
    if (!hostAlive(host) || !thread.sessionReady) return
    const current = currentModelOf(thread)
    if (thread.model && thread.model !== current) {
      try {
        const option = modelOption(thread)
        if (option) {
          const result = await host.call('session/set_config_option', { sessionId: thread.id, configId: option.id, value: thread.model }, 30000)
          thread.acp.configOptions = Array.isArray(result?.configOptions) ? result.configOptions : thread.acp.configOptions.map((entry) => (entry === option ? { ...entry, currentValue: thread.model } : entry))
        } else if (thread.acp.models) {
          await host.call('session/set_model', { sessionId: thread.id, modelId: thread.model }, 30000)
        }
        if (thread.acp.models) thread.acp.models = { ...thread.acp.models, currentModelId: thread.model }
        rememberModelEfforts(thread)
      } catch (error) {
        log(`set model ${thread.model}: ${error?.message ?? error}`)
      }
    }
    const effort = effortOption(thread)
    if (thread.effort && effort && effort.currentValue !== thread.effort && choicesOf(effort).some((option) => option.value === thread.effort)) {
      try {
        const result = await host.call('session/set_config_option', { sessionId: thread.id, configId: effort.id, value: thread.effort }, 30000)
        if (Array.isArray(result?.configOptions)) thread.acp.configOptions = result.configOptions
        else thread.acp.configOptions = thread.acp.configOptions.map((entry) => (entry === effort ? { ...entry, currentValue: thread.effort } : entry))
      } catch (error) {
        log(`set effort ${thread.effort}: ${error?.message ?? error}`)
      }
    }
  }

  /**
   * The turn's model must be the session's: a model its process doesn't know (one added to the agent's config after it
   * started) gets one fresh process, which reads the config again; still unknown, the turn fails saying so instead of
   * running on the previous model.
   */
  async function ensureModelApplied(thread) {
    if (!thread.model || currentModelOf(thread) === thread.model) return
    const known = () => modelsFromSession(thread).map((row) => row.id)
    if (!known().length || known().includes(thread.model)) return
    if (!hasBackgroundWork(thread)) {
      await stopHost(thread)
      await ensureHost(thread)
      if (currentModelOf(thread) === thread.model) return
    }
    throw new RpcError(INVALID_PARAMS, `${adapter.name} doesn’t offer the model “${thread.model}” in this session. Pick another model, or check ${adapter.name}’s model settings.`)
  }

  function clearHostIdleTimer(thread) {
    if (!thread?.hostIdleTimer) return
    clearTimeout(thread.hostIdleTimer)
    thread.hostIdleTimer = null
  }

  function isHostReopenableForIdleReap(thread) {
    if (!(hostIdleMs > 0) || closed || !thread || thread.closing || thread.deleted || threads.get(thread.id) !== thread) return false
    if (!hostAlive(thread.host) || !thread.sessionReady) return false
    if (!thread.host.can('load')) return false
    if (adapter?.hasSavedSession && !savedSession(thread)) return false
    if (!((thread.projector?.turns?.length ?? 0) > 0 || (adapter?.hasSavedSession ? savedSession(thread) : false))) return false
    return true
  }

  function hasKeepLoadedOrBackgroundWork(thread) {
    let keep = false
    try { keep = Boolean(adapter?.keepLoaded?.(thread)) } catch {}
    return keep || hasBackgroundWork(thread)
  }

  function canReapIdleHost(thread) {
    if (!isHostReopenableForIdleReap(thread)) return false
    if (thread.running || thread.prompt || thread.agentTurn || thread.projector?.activeTurn || (thread.agentTurnUntil ?? 0) > Date.now()) return false
    if (thread.pending?.size || thread.queue?.length || thread.ensuring) return false
    if (hasKeepLoadedOrBackgroundWork(thread)) return false
    return true
  }

  function scheduleHostIdle(thread) {
    clearHostIdleTimer(thread)
    if (!isHostReopenableForIdleReap(thread)) return
    if (thread.running || thread.prompt || thread.agentTurn || thread.projector?.activeTurn) return
    if (thread.pending?.size || thread.queue?.length || thread.ensuring) return
    const now = Date.now()
    const delay = (thread.agentTurnUntil ?? 0) > now
      ? Math.max(hostIdleMs, thread.agentTurnUntil - now + 100)
      : hostIdleMs
    const timer = setTimeout(async () => {
      if (thread.hostIdleTimer !== timer) return
      thread.hostIdleTimer = null
      if (!isHostReopenableForIdleReap(thread)) return
      if (thread.running || thread.prompt || thread.agentTurn || thread.projector?.activeTurn || thread.pending?.size || thread.queue?.length || thread.ensuring) return
      await refreshBackground(thread)
      if (thread.hostIdleTimer !== null) return
      if (!isHostReopenableForIdleReap(thread)) return
      if (thread.running || thread.prompt || thread.agentTurn || thread.projector?.activeTurn || thread.pending?.size || thread.queue?.length || thread.ensuring) return
      if ((thread.agentTurnUntil ?? 0) > Date.now() || hasKeepLoadedOrBackgroundWork(thread)) {
        scheduleHostIdle(thread)
        return
      }
      if (!canReapIdleHost(thread)) return
      const reaping = (async () => {
        await stopHost(thread)
        await flushProfileOps(thread)
      })()
      thread.ensuring = reaping
      try {
        await reaping
      } catch (error) {
        log(`idle host stop ${thread.id}: ${error?.message ?? error}`)
      } finally {
        if (thread.ensuring === reaping) thread.ensuring = null
      }
    }, delay)
    timer.unref?.()
    thread.hostIdleTimer = timer
  }

  async function stopHost(thread) {
    clearHostIdleTimer(thread)
    if (thread.agentLogTimer) {
      clearInterval(thread.agentLogTimer)
      thread.agentLogTimer = null
    }
    const host = thread.host
    thread.host = null
    thread.hostKey = null
    thread.sessionReady = false
    if (!host) return
    // Requests already waiting when the stop began belong to the stopped process (or its interrupted turn).
    const stale = new Set(thread.pending.values())
    host.sessions.delete(thread.id)
    try { if (host.can('close') && hostAlive(host)) await host.call('session/close', { sessionId: thread.id }, 5000) } catch {}
    await host.stop()
    // Intentional stop cleared thread.host before host.stop(), so onHostExit skipped settlement: settle any remaining
    // pending requests, agentTurn, running delegates, and workflows that depended on the stopped host process.
    // A stop that is not awaited (the interrupt grace path) can finish after the next turn already started a new
    // process: that process's approvals, agent turn and delegates are not the stopped one's (same guard as onHostExit).
    const replaced = Boolean(thread.host) && thread.host !== host
    for (const entry of [...thread.pending.values()]) {
      if (!replaced || stale.has(entry) || entry.host === host) entry.abort('The agent stopped.')
    }
    if (replaced) return
    if (thread.agentLogTimer) {
      clearInterval(thread.agentLogTimer)
      thread.agentLogTimer = null
    }
    if (thread.agentTurn) endAgentTurn(thread, { status: 'interrupted' })
    settleLiveDelegatesOnHostGone(thread, 'interrupted')
  }

  function onHostExit(thread, host, info) {
    if (thread.host !== host) return
    clearHostIdleTimer(thread)
    if (thread.agentLogTimer) {
      clearInterval(thread.agentLogTimer)
      thread.agentLogTimer = null
    }
    thread.host = null
    thread.hostKey = null
    thread.sessionReady = false
    for (const entry of thread.pending.values()) entry.abort('The agent stopped.')
    if (thread.agentTurn) endAgentTurn(thread, { status: 'interrupted' })
    if (thread.prompt) {
      const message = `${adapter.name} stopped unexpectedly (${info?.signal ?? info?.code ?? 'exit'}).${host.stderrTail(600)}`
      finishTurn(thread, { status: 'failed', error: { message, codexErrorInfo: null, additionalDetails: null } })
    }
    settleLiveDelegatesOnHostGone(thread, 'interrupted')
  }

  function onAgentNotification(thread, method, params) {
    if (adapter.onExtension && params?.sessionId === thread.id) adapter.onExtension(method, params, agentTurnApi(thread))
    // MiniMax queue updates and similar extension notifications only refresh the client's queue view.
    if (method === 'mcode/session/queue_update' && params?.sessionId === thread.id) notify('thread/queue/changed', { threadId: thread.id })
    if (method === 'mcode/session/delegation_update' && params?.sessionId === thread.id) onDelegation(thread, params.snapshot)
  }

  // Sub-agents MiniMax reports by snapshot (mcode/session/delegation_update): each member is a child thread.

  const DELEGATE_STATUS = { running: 'running', queued: 'pendingInit', pending: 'pendingInit', starting: 'pendingInit', completed: 'completed', succeeded: 'completed', failed: 'errored', error: 'errored', errored: 'errored', cancelled: 'interrupted', canceled: 'interrupted', stopped: 'interrupted', interrupted: 'interrupted' }

  /**
   * For a delegate without a live child turn or parent collabAgentToolCall, emit an explicit terminal turn/completed
   * alongside thread/status/changed: idle so the renderer converges orphan/reconnected sub-agents to Finished.
   */
  function notifyDelegateSettled(id, status, { hadTurnCompleted = false, hasCallId = false } = {}) {
    if (hadTurnCompleted || hasCallId || !status || status === 'running' || status === 'pendingInit') return
    const turnStatus = status === 'errored' ? 'failed' : status === 'interrupted' ? 'interrupted' : 'completed'
    const meta = store.has(id) ? store.get(id) : null
    const now = Date.now()
    const startedAtMs = meta?.agentStats?.startedAtMs ?? meta?.createdAt ?? null
    const completedAtMs = meta?.agentStats?.completedAtMs ?? now
    const durationMs = Number.isFinite(meta?.agentStats?.durationMs)
      ? meta.agentStats.durationMs
      : Number.isFinite(startedAtMs) ? Math.max(0, completedAtMs - startedAtMs) : null
    notify('turn/completed', {
      threadId: id,
      turn: {
        id: `delegate-settled-${id}`,
        items: [],
        itemsView: 'notLoaded',
        status: turnStatus,
        error: turnStatus === 'failed' ? { message: meta?.delegateError || 'Sub-agent failed.', codexErrorInfo: null, additionalDetails: null } : null,
        startedAt: Number.isFinite(startedAtMs) ? seconds(startedAtMs) : null,
        completedAt: seconds(completedAtMs),
        durationMs,
      },
    })
  }

  /** A delegation snapshot: new members become child threads, linked to the call that spawned them. */
  function onDelegation(thread, snapshot) {
    const members = Array.isArray(snapshot?.members) ? snapshot.members : []
    thread.delegates ??= new Map()
    for (const member of members) {
      if (typeof member?.sessionId !== 'string' || !member.sessionId || member.sessionId === thread.id) continue
      const id = member.sessionId
      const status = DELEGATE_STATUS[String(member.status ?? '').toLowerCase()] ?? 'running'
      let delegate = thread.delegates.get(id)
      if (!delegate) {
        delegate = { id, status: null, callId: null }
        thread.delegates.set(id, delegate)
        const known = store.has(id) ? store.get(id) : null
        store.update(id, { cwd: thread.cwd, parentThreadId: member.parentSessionId ?? thread.id, rootThreadId: thread.id, agentLabel: member.agentName ?? null, createdAt: known?.createdAt ?? member.createdAtMs ?? Date.now(), updatedAt: member.updatedAtMs ?? Date.now(), subagent: true, delegate: true, preview: known?.preview || String(member.task ?? '').slice(0, 200) })
        notify('thread/started', { thread: threadObject(id) })
      }
      // The snapshot can come before the call that spawned it: linked as soon as that call is there.
      delegate.member = member
      if (!delegate.callId) delegate.callId = linkDelegate(thread, member)
      if (delegate.status === status) continue
      delegate.status = status
      delegateBackfillTried.delete(id)
      const settling = status !== 'running' && status !== 'pendingInit'
      if (settling) {
        abortDelegatePending(thread, id, status === 'interrupted' ? 'Sub-agent stopped.' : status === 'errored' ? 'Sub-agent failed.' : 'Sub-agent finished.')
        thread.lastBackgroundEndedAt = Date.now()
      }
      store.update(id, { updatedAt: member.updatedAtMs ?? Date.now(), delegateStatus: status, ...(typeof member.errorMessage === 'string' && member.errorMessage ? { delegateError: member.errorMessage } : {}) })
      notify('thread/status/changed', { threadId: id, status: settling ? { type: 'idle' } : { type: 'active', activeFlags: [] } })
      if (delegate.callId) updateDelegateCall(thread, delegate.callId, id, status)
      else notifyDelegateSettled(id, status, { hadTurnCompleted: false, hasCallId: false })
    }
    if (!hasRunningDelegates(thread) && !thread.running && isThreadActive(thread)) scheduleHostIdle(thread)
  }

  /** The spawning call of a delegate: the one naming its task, else the latest that names no child yet. */
  function linkDelegate(thread, member) {
    const linked = new Set([...(thread.delegates?.values() ?? [])].map((entry) => entry.callId).filter(Boolean))
    const calls = [...thread.projector.calls.values()].filter((entry) => entry.item?.type === 'collabAgentToolCall' && !linked.has(entry.call.toolCallId) && !(entry.item.receiverThreadIds ?? []).length)
    const task = String(member.task ?? '').trim()
    const named = task ? calls.find((entry) => [entry.item.description, entry.item.prompt].some((text) => typeof text === 'string' && text && (text.includes(task) || task.includes(text)))) : null
    const entry = named ?? calls.at(-1)
    if (!entry) return null
    updateDelegateCall(thread, entry.call.toolCallId, member.sessionId, DELEGATE_STATUS[String(member.status ?? '').toLowerCase()] ?? 'running')
    return entry.call.toolCallId
  }

  function updateDelegateCall(thread, callId, childId, status) {
    if (isSuperseded(thread)) return
    // A call of a turn loaded from history has no live entry: its item in the turn is updated.
    let entry = thread.projector.calls.get(callId)
    if (!entry) {
      const item = thread.projector.turns.flatMap((turn) => turn.items ?? []).find((candidate) => candidate?.id === callId && candidate.type === 'collabAgentToolCall')
      if (!item) return
      entry = { item }
    }
    // Preserve all linked workers on multi-worker calls (e.g. Antigravity swarm(action:'add')) while dropping the placeholder key.
    const prevReceivers = Array.isArray(entry.item.receiverThreadIds) ? entry.item.receiverThreadIds.filter((rid) => typeof rid === 'string' && rid) : []
    const receivers = [...new Set([...prevReceivers, childId])]
    const prevStates = entry.item.agentsStates && typeof entry.item.agentsStates === 'object' ? entry.item.agentsStates : {}
    // The call's result text (what the delegate answered) stays with its state.
    const existingResult = store.has(childId) ? store.get(childId)?.delegateResult ?? null : null
    const raw = prevStates[childId]?.message ?? prevStates[callId]?.message ?? (!prevReceivers.length ? Object.values(prevStates).find((state) => state?.message)?.message : null) ?? existingResult ?? null
    const message = (adapter.delegateText ? adapter.delegateText(raw, { ctx, thread, callId, childId }) : raw) ?? raw
    const nextStates = {}
    for (const [rid, state] of Object.entries(prevStates)) {
      if (rid === callId && !receivers.includes(callId)) continue
      if (receivers.includes(rid)) nextStates[rid] = state
    }
    nextStates[childId] = { status, message }
    const nextItemStatus = (() => {
      if (entry.item.status === 'inProgress') return 'inProgress'
      const all = Object.values(nextStates).map((state) => state?.status).filter(Boolean)
      if (!all.length || all.some((s) => s === 'running' || s === 'pendingInit')) return entry.item.status
      if (all.some((s) => s === 'errored')) return 'failed'
      if (all.every((s) => s === 'interrupted')) return 'interrupted'
      if (all.every((s) => s === 'completed')) return 'completed'
      return entry.item.status
    })()
    entry.item = { ...entry.item, status: nextItemStatus, receiverThreadIds: receivers, agentsStates: nextStates }
    // What the child was asked and answered: its conversation when the agent cannot replay it.
    store.update(childId, { delegatePrompt: entry.item.prompt ?? null, delegateResult: message ?? existingResult })
    const turn = thread.projector.turns.find((candidate) => candidate.items.some((item) => item.id === entry.item.id))
    if (!turn) return
    thread.projector.replaceItem(turn, entry.item)
    notify(entry.item.status === 'inProgress' ? 'item/started' : 'item/completed', { item: entry.item, threadId: thread.id, turnId: turn.id, ...(entry.item.status === 'inProgress' ? { startedAtMs: Date.now() } : { completedAtMs: Date.now() }) })
    if (!thread.running) thread.save()
  }

  /** Persist a sub-agent's real timing, tool uses, token usage and model (adapter.delegateFacts) into the thread store. */
  function syncDelegateStats(thread, id, status, { live = false, orphaned = false, callId = null, announce = true } = {}) {
    if (!adapter.delegateFacts) return false
    let facts = null
    try { facts = adapter.delegateFacts(ctx, id, { orphaned, parentSessionId: thread?.id ?? null, callId, status, live }) ?? null } catch (error) { log(`delegate facts: ${error?.message ?? error}`) }
    if (!facts) return false
    const known = store.has(id) ? store.get(id) : null
    const prev = known?.agentStats ?? {}
    const prevStatsJson = JSON.stringify(known?.agentStats ?? null)
    const prevModel = known?.model ?? null
    const startedAtMs = facts.startedAtMs ?? prev.startedAtMs ?? known?.createdAt ?? null
    const terminal = Boolean(status) && status !== 'running' && status !== 'pendingInit'
    if (terminal) delegateBackfillTried.add(id)
    const completedAtMs = terminal
      ? (!live && Number.isFinite(prev.completedAtMs)
        ? prev.completedAtMs
        : (facts.completedAtMs ?? (live ? Date.now() : prev.completedAtMs ?? Date.now())))
      : null
    const durationMs = terminal
      ? (!live && Number.isFinite(prev.durationMs)
        ? prev.durationMs
        : (facts.durationMs ?? (Number.isFinite(startedAtMs) && Number.isFinite(completedAtMs) ? Math.max(0, completedAtMs - startedAtMs) : prev.durationMs ?? null)))
      : null
    const tokens = facts.tokens ? normalizeUsage(facts.tokens) : prev.tokens ?? null
    const toolUses = Number.isFinite(facts.toolUses) ? facts.toolUses : Number.isFinite(prev.toolUses) ? prev.toolUses : null
    const agentStats = {
      ...(Number.isFinite(startedAtMs) ? { startedAtMs } : {}),
      ...(Number.isFinite(completedAtMs) ? { completedAtMs } : {}),
      ...(Number.isFinite(durationMs) ? { durationMs } : {}),
      ...(Number.isFinite(toolUses) ? { toolUses } : {}),
      ...(tokens ? { tokens } : {}),
    }
    const nextStats = Object.keys(agentStats).length ? agentStats : null
    const nextModel = facts.model || null
    const statsChanged = Boolean(nextStats) && JSON.stringify(nextStats) !== prevStatsJson
    const modelChanged = Boolean(nextModel) && nextModel !== prevModel
    if (statsChanged || modelChanged) {
      store.update(id, {
        ...(nextStats ? { agentStats: nextStats } : {}),
        ...(nextModel ? { model: nextModel } : {}),
      })
      if (announce) {
        notify('codeDesktop/thread/updated', { thread: threadObject(id, { child: terminal ? null : thread?.children?.get(id) ?? null, parent: thread ?? null, backfill: false }) })
      }
      return true
    }
    return false
  }

  /** Settle all live delegates and running/detached workflows when a thread's host exits or closes. */
  function settleLiveDelegatesOnHostGone(thread, status = 'interrupted') {
    const now = Date.now()
    clearInterval(thread.subagentTimer)
    thread.subagentTimer = null
    clearInterval(thread.workflowTimer)
    thread.workflowTimer = null
    clearTimeout(thread.backgroundIdleTimer)
    thread.backgroundIdleTimer = null
    thread.detachedPrompt = null
    thread.detachedCancelled = null
    thread.spontaneousBlockedUntil = 0
    if (isSuperseded(thread)) {
      if (thread.detachedWorkflows?.size) thread.detachedWorkflows.clear()
      thread.agyWorkflows?.clear()
      return
    }
    for (const delegate of thread.delegates?.values() ?? []) {
      if (delegate.status !== 'running' && delegate.status !== 'pendingInit') continue
      delegate.status = status
      delegate.wakeBaseIdx = null
      delegate.wokenAt = null
      delegateBackfillTried.delete(delegate.id)
      abortDelegatePending(thread, delegate.id, status === 'interrupted' ? 'Sub-agent stopped.' : 'Sub-agent ended.')
      store.update(delegate.id, { updatedAt: now, delegateStatus: status })
      syncDelegateStats(thread, delegate.id, status, { live: true, orphaned: Boolean(delegate.orphaned), callId: delegate.callId ?? null })
      publishDelegateUsage(thread, delegate.id)
      const hadTurnCompleted = restDelegateChild(thread, delegate.id, status)
      notify('thread/status/changed', { threadId: delegate.id, status: { type: 'idle' } })
      if (delegate.callId) updateDelegateCall(thread, delegate.callId, delegate.id, status)
      notifyDelegateSettled(delegate.id, status, { hadTurnCompleted, hasCallId: Boolean(delegate.callId) })
    }
    if (thread.detachedWorkflows?.size) thread.detachedWorkflows.clear()
    thread.agyWorkflows?.clear()
    for (const entry of workflowItems(thread)) {
      const run = entry.item.workflowRun
      if (run.status !== 'running') continue
      const next = adapter.workflowInterrupted?.(run, now) ?? { ...run, status: 'stopped', completedAt: now, durationMs: Number.isFinite(run.startedAt) ? Math.max(0, now - run.startedAt) : undefined }
      setWorkflowRun(thread, entry.item.id, next)
    }
  }

  // Sub-agents that run as conversations of their own (Antigravity's invoke_subagent): adapter.subagentChild names the
  // child once its call has run. It becomes a delegate thread (its conversation opened with session/load, delegateTurns)
  // and the call follows its state (adapter.delegateState) until it rests.

  /** Links a sub-agent call's item to the child conversation(s) it started; true when any new child was linked. */
  function linkSubagentCall(thread, item, call = null, { orphaned = false } = {}) {
    const multi = typeof adapter.subagentChildren === 'function'
    if ((!multi && !adapter.subagentChild) || item?.type !== 'collabAgentToolCall') return false
    if (!multi && item.receiverThreadIds?.length) return false
    const callArg = call ? { ...call, toolCallId: call.toolCallId ?? item.id, item } : { toolCallId: item.id, item }
    let foundList = []
    try {
      if (multi) {
        const list = adapter.subagentChildren(ctx, thread, callArg)
        if (Array.isArray(list)) foundList = list
      } else {
        const one = adapter.subagentChild(ctx, thread, callArg)
        if (one) foundList = [one]
      }
    } catch (error) { log(`sub-agent link: ${error?.message ?? error}`) }
    // Sub-agent failed or was interrupted before creating a child transcript file: reflect the parent record's status and error text.
    if (!foundList.length && item.status !== 'inProgress' && adapter.delegateState) {
      let fallbackStatus = null
      try { fallbackStatus = adapter.delegateState(ctx, item.id, { orphaned, parentSessionId: thread.id, callId: item.id }) ?? null } catch {}
      if (fallbackStatus === 'errored' || fallbackStatus === 'interrupted') {
        const prevStates = item.agentsStates && typeof item.agentsStates === 'object' ? item.agentsStates : {}
        const raw = prevStates[item.id]?.message ?? Object.values(prevStates).find((state) => state?.message)?.message ?? null
        let message = raw
        try { message = (adapter.delegateText ? adapter.delegateText(raw, { ctx, thread, callId: item.id, childId: null }) : raw) ?? raw } catch {}
        const nextItemStatus = fallbackStatus === 'errored' ? 'failed' : 'interrupted'
        if (item.status === nextItemStatus && prevStates[item.id]?.status === fallbackStatus && prevStates[item.id]?.message === message) return false
        const nextStates = { ...prevStates, [item.id]: { status: fallbackStatus, message } }
        const updated = { ...item, status: nextItemStatus, agentsStates: nextStates }
        const liveEntry = thread.projector.calls.get(item.id)
        if (liveEntry) liveEntry.item = updated
        const turn = thread.projector.turns.find((candidate) => candidate.items.some((candidateItem) => candidateItem.id === item.id))
        if (turn) {
          thread.projector.replaceItem(turn, updated)
          if (!orphaned) notify('item/completed', { item: updated, threadId: thread.id, turnId: turn.id, completedAtMs: Date.now() })
          if (!thread.running && !orphaned) thread.save()
        }
        return true
      }
    }
    const existingReceivers = new Set(Array.isArray(item.receiverThreadIds) ? item.receiverThreadIds : [])
    const seen = new Set()
    let linkedAny = false
    for (const found of foundList) {
      const id = typeof found?.id === 'string' && found.id && found.id !== thread.id ? found.id : null
      if (!id || seen.has(id)) continue
      seen.add(id)
      const prevDelegate = thread.delegates?.get(id)
      if (existingReceivers.has(id) && (prevDelegate?.callId === item.id || orphaned)) continue
      const delegateOrphaned = orphaned || (item.status === 'interrupted' && adapter.loadDelegates === false)
      let status = null
      try { status = adapter.delegateState?.(ctx, id, { ...(delegateOrphaned ? { orphaned: true } : {}), parentSessionId: thread.id, callId: item.id }) ?? null } catch {}
      if (status === null) {
        const keepRunning = !delegateOrphaned && (prevDelegate?.status === 'running' || prevDelegate?.status === 'pendingInit' || thread.children.has(id) || typeof adapter.delegateState === 'function')
        status = keepRunning ? 'running' : item.status === 'interrupted' ? 'interrupted' : 'completed'
      }
      const known = store.has(id) ? store.get(id) : null
      if (delegateOwnedByOther(known, thread.id)) continue
      let promptText = item.prompt
      if (!promptText && !known?.preview && adapter.toolArguments && !orphaned) {
        try {
          const args = adapter.toolArguments(ctx, thread.id, call ?? { toolCallId: item.id, item })
          if (args && typeof args === 'object') {
            promptText = [args.prompt, args.task, args.query, args.objective, args.description].find((value) => typeof value === 'string' && value.trim())?.trim() ?? null
          }
        } catch {}
      }
      const nextLabel = found.label ?? known?.agentLabel ?? item.description ?? null
      const nextPreview = known?.preview || String(promptText ?? '').slice(0, 200)
      const earlyChild = thread.children.get(id)
      if (earlyChild) {
        if (nextLabel && !earlyChild.label) earlyChild.label = nextLabel
        if (!earlyChild.parentToolCallId) earlyChild.parentToolCallId = item.id
      }
      const isSwarmCall = toolNameOfCall(call) === 'swarm' && String(call?.rawInput?.action ?? call?.rawInput?.Action ?? '').trim().toLowerCase() === 'add'
      const shouldAnnounce = !known || (!known.agentLabel && Boolean(nextLabel)) || (!known.preview && Boolean(nextPreview))
      delegateBackfillTried.delete(id)
      store.update(id, { cwd: thread.cwd, parentThreadId: thread.id, rootThreadId: thread.id, agentLabel: nextLabel, createdAt: known?.createdAt ?? Date.now(), updatedAt: Date.now(),
        subagent: true, delegate: true, delegateStatus: status, preview: nextPreview, ...(isSwarmCall ? { delegateOrigin: 'swarm' } : {}) })
      syncDelegateStats(thread, id, status, { orphaned, callId: item.id, announce: !shouldAnnounce })
      thread.delegates ??= new Map()
      thread.delegates.set(id, { ...(prevDelegate ?? {}), id, status, callId: item.id, polled: true, ...(isSwarmCall ? { isSwarm: true } : {}), ...(orphaned ? { orphaned: true } : {}) })
      if (shouldAnnounce) {
        notify('thread/started', { thread: threadObject(id, { child: earlyChild ?? null, parent: thread, backfill: false }) })
      }
      updateDelegateCall(thread, item.id, id, status)
      if (status === 'running' || status === 'pendingInit') { delegateLive(thread, id); watchSubagents(thread) } else publishDelegateUsage(thread, id)
      linkedAny = true
    }
    return linkedAny
  }

  /** A sub-agent call that just ran: its child(ren), once the agent has recorded them (a few tries). */
  function linkSubagentSoon(thread, callId, attempt = 0, savedCall = null) {
    if (closed || thread.closing || threads.get(thread.id) !== thread) return
    const entry = thread.projector.calls.get(callId)
    const item = entry?.item ?? thread.projector.turns.flatMap((turn) => turn.items ?? []).find((candidate) => candidate?.id === callId)
    if (item?.type !== 'collabAgentToolCall') return
    const multi = typeof adapter.subagentChildren === 'function'
    if (!multi && item.receiverThreadIds?.length) return
    const call = entry?.call ?? savedCall
    const linked = linkSubagentCall(thread, item, call)
    const currentItem = thread.projector.calls.get(callId)?.item ?? thread.projector.turns.flatMap((turn) => turn.items ?? []).find((candidate) => candidate?.id === callId) ?? item
    const count = currentItem?.receiverThreadIds?.length ?? 0
    const raw = call?.rawInput && typeof call.rawInput === 'object' ? call.rawInput : null
    const expected = multi && raw
      ? Math.max(Array.isArray(raw.tasks) ? raw.tasks.length : 0, Number.isInteger(raw.n) && raw.n > 0 ? raw.n : 0, 1)
      : 1
    const needMore = count < expected && (!linked || multi)
    if (needMore && attempt < 3) setTimeout(() => linkSubagentSoon(thread, callId, attempt + 1, call), 1000).unref?.()
  }

  /** Sub-agent calls an earlier bridge kept in the root's own turns (adapter.callOwner names another conversation): removed. */
  function dropRelayedItems(thread) {
    if (!adapter.callOwner) return
    let dropped = 0
    for (const turn of thread.projector.turns) {
      const kept = (turn.items ?? []).filter((item) => !(typeof item?.id === 'string' && adapter.callOwner(item.id, thread.id)))
      dropped += (turn.items?.length ?? 0) - kept.length
      if (kept.length !== (turn.items?.length ?? 0)) turn.items = kept
    }
    if (dropped) { log(`dropped ${dropped} relayed sub-agent call(s) from ${thread.id}`); thread.save() }
  }

  /** The sub-agent calls of a thread opened from history (plus orphaned delegates not listed in any receiverThreadIds). */
  function linkSubagentItems(thread) {
    const canLink = Boolean(adapter.subagentChildren || adapter.subagentChild)
    if (!canLink && !adapter.delegateState) return
    let linked = false
    for (const turn of thread.projector.turns) for (const item of [...(turn.items ?? [])]) {
      if (item?.type !== 'collabAgentToolCall') continue
      // First relink children already recorded on the item (with orphaned: true so stale runs settle properly).
      for (const id of item.receiverThreadIds ?? []) if (relinkDelegate(thread, item, id)) linked = true
      const current = turn.items.find((candidate) => candidate?.id === item.id) ?? item
      // Then link any unlinked child(ren) (empty receiverThreadIds, or multi-worker calls with missing siblings).
      if (canLink && (!current.receiverThreadIds?.length || adapter.subagentChildren)) {
        if (linkSubagentCall(thread, current, null, { orphaned: true })) linked = true
      }
    }
    // Historical orphan delegates (recorded in store for this root without any collabAgentToolCall receiverThreadIds).
    if (adapter.delegateState) {
      for (const id of store.ids()) {
        if (id === thread.id || thread.delegates?.has(id)) continue
        const meta = store.get(id)
        if (!meta?.delegate || meta.deleted) continue
        if (meta.rootThreadId !== thread.id && meta.parentThreadId !== thread.id) continue
        relinkDelegate(thread, null, id)
      }
    }
    if (linked) thread.save()
  }

  /** A delegate an earlier bridge linked (or an orphaned store delegate when item is null): tracked again with live state. */
  function relinkDelegate(thread, item, id) {
    const meta = store.has(id) ? store.get(id) : null
    if (!meta?.delegate || meta.deleted || !adapter.delegateState || thread.delegates?.has(id) || delegateOwnedByOther(meta, thread.id)) return false
    let status = null
    try { status = adapter.delegateState(ctx, id, { orphaned: true }) ?? null } catch {}
    status ??= meta.delegateStatus === 'running' || meta.delegateStatus === 'pendingInit' ? 'interrupted' : meta.delegateStatus ?? 'completed'
    thread.delegates ??= new Map()
    // orphaned until it is seen at work again (delegateActive): woken by the root, or its calls relayed.
    thread.delegates.set(id, { id, status, callId: item?.id ?? null, polled: true, orphaned: true, ...(meta.delegateOrigin === 'swarm' ? { isSwarm: true } : {}) })
    if (status !== meta.delegateStatus) store.update(id, { delegateStatus: status })
    if (status !== 'running' && status !== 'pendingInit') {
      abortDelegatePending(thread, id, status === 'interrupted' ? 'Sub-agent stopped.' : status === 'errored' ? 'Sub-agent failed.' : 'Sub-agent finished.')
    }
    syncDelegateStats(thread, id, status, { orphaned: true, callId: item?.id ?? null })
    if (!item && status !== 'running' && status !== 'pendingInit') {
      notify('thread/status/changed', { threadId: id, status: { type: 'idle' } })
      notifyDelegateSettled(id, status, { hadTurnCompleted: false, hasCallId: false })
    }
    if (status === 'running' || status === 'pendingInit') { delegateLive(thread, id); watchSubagents(thread) } else publishDelegateUsage(thread, id)
    if (!item || item.agentsStates?.[id]?.status === status) return false
    updateDelegateCall(thread, item.id, id, status)
    return true
  }

  /** Snapshot the delegate conversation's current step watermark (used to ignore stale Round-1 steps after a wake). */
  function readDelegateMaxStepIdx(id) {
    if (adapter?.delegateWatermark) {
      try {
        const mark = adapter.delegateWatermark(ctx, id)
        if (Number.isInteger(mark)) return mark
      } catch {}
    }
    if (adapter?.id === 'antigravity' && adapter.home) {
      try { return readAgyDbMaxStepIdx(adapter.home(ctx.env), id) } catch {}
    }
    return null
  }

  /** A delegate sub-agent at work again (its relayed calls, or the root woke it with a message): running until it rests. */
  function delegateActive(thread, id, { woken = false } = {}) {
    const delegate = thread.delegates?.get(id)
    // Stopped from the app: only the root waking it again (send_message) brings it back, not its last relayed calls.
    if (delegate?.stopped && !woken) return
    if (delegate) {
      delegate.orphaned = false
      delegate.stopped = false
      delegate.restSeen = 0
      if (woken) {
        let currentDbState = null
        try { currentDbState = adapter.delegateState?.(ctx, id, { orphaned: false }) ?? null } catch {}
        if (currentDbState && currentDbState !== 'running' && currentDbState !== 'pendingInit') {
          const baseIdx = readDelegateMaxStepIdx(id)
          if (Number.isInteger(baseIdx)) {
            delegate.wakeBaseIdx = baseIdx
            delegate.wokenAt = Date.now()
          }
        } else {
          delegate.wakeBaseIdx = null
          delegate.wokenAt = null
        }
      }
    }
    delegateBackfillTried.delete(id)
    if (!delegate?.polled) return
    if (delegate.status === 'running') {
      if (woken) watchSubagents(thread)
      return
    }
    delegate.status = 'running'
    const known = store.has(id) ? store.get(id) : null
    let statsPatch = {}
    if (known?.agentStats && (known.agentStats.completedAtMs !== undefined || known.agentStats.durationMs !== undefined)) {
      const { completedAtMs: _c, durationMs: _d, ...restStats } = known.agentStats
      statsPatch = { agentStats: Object.keys(restStats).length ? restStats : undefined }
    }
    store.update(id, { updatedAt: Date.now(), delegateStatus: 'running', ...statsPatch })
    // Its conversation is read again once it rests (what was kept from an earlier rest is out of date).
    try { fs.rmSync(store.historyFile(id), { force: true }) } catch {}
    notify('thread/status/changed', { threadId: id, status: { type: 'active', activeFlags: [] } })
    if (delegate.callId) updateDelegateCall(thread, delegate.callId, id, 'running')
    delegateLive(thread, id)
    watchSubagents(thread)
  }

  /**
   * A delegate at work: its child thread has an open turn while it runs (the app's elapsed time and its Stop button
   * read that turn), and its token usage so far (adapter.delegateUsage).
   */
  function delegateLive(thread, id) {
    const delegate = thread.delegates?.get(id)
    if (!delegate) return
    let startedAtMs = null
    try { startedAtMs = adapter.delegateFacts?.(ctx, id)?.startedAtMs ?? null } catch {}
    startedAtMs ??= store.get(id)?.agentStats?.startedAtMs ?? Date.now()
    const child = childFor(thread, { key: id, childId: id, parentToolCallId: delegate.callId ?? null, label: null, background: true, startedAtMs })
    if (!child.projector.activeTurn) {
      const opened = []
      child.projector.startTurn({ time: startedAtMs, input: null }, opened)
      emit(opened)
    }
    publishDelegateUsage(thread, id)
  }

  /** A delegate's token usage (its own conversation's, adapter.delegateUsage) to the app, when it changed. */
  function publishDelegateUsage(thread, id) {
    if (!adapter.delegateUsage) return
    let raw = null
    try { raw = adapter.delegateUsage(ctx, id) } catch (error) { log(`delegate usage: ${error?.message ?? error}`) }
    if (!raw || typeof raw !== 'object') return
    const hasSplit = Object.hasOwn(raw, 'total') || Object.hasOwn(raw, 'last')
    const total = normalizeUsage(hasSplit ? raw.total : raw)
    if (!total) return
    const last = normalizeUsage(hasSplit ? (raw.last ?? raw.total) : raw) ?? total
    const contextUsed = hasSplit && Number.isFinite(raw.contextUsed) && raw.contextUsed > 0 ? Math.round(raw.contextUsed) : null
    const model = (hasSplit && typeof raw.model === 'string' && raw.model) || (store.has(id) ? store.get(id)?.model : null) || thread?.model || null
    const contextWindow = (hasSplit && Number.isFinite(raw.contextWindow) && raw.contextWindow > 0 ? Math.round(raw.contextWindow) : null) ?? adapter.contextWindow?.(model) ?? null
    const sig = `${total.totalTokens}:${last.totalTokens}:${contextUsed ?? ''}:${contextWindow ?? ''}`
    const delegate = thread.delegates?.get(id)
    if (delegate) {
      if (delegate.usageTotal === sig) return
      delegate.usageTotal = sig
    }
    const projector = thread.children.get(id)?.projector
    notify('thread/tokenUsage/updated', { threadId: id, turnId: projector?.activeTurn?.id ?? projector?.turns.at(-1)?.id ?? '', tokenUsage: threadTokenUsage({ total, last, contextUsed, contextWindow }) })
  }

  /** A delegate stopped from the app (adapter.stopDelegate has ended it): stopped now, whatever its conversation says. */
  function delegateStopped(thread, id) {
    abortDelegatePending(thread, id, 'Sub-agent stopped.')
    const delegate = thread.delegates?.get(id)
    if (!delegate) return
    delegate.stopped = true
    delegate.status = 'interrupted'
    delegate.wakeBaseIdx = null
    delegate.wokenAt = null
    delegateBackfillTried.delete(id)
    thread.lastBackgroundEndedAt = Date.now()
    store.update(id, { updatedAt: Date.now(), delegateStatus: 'interrupted' })
    syncDelegateStats(thread, id, 'interrupted', { live: true, orphaned: Boolean(delegate.orphaned), callId: delegate.callId ?? null })
    publishDelegateUsage(thread, id)
    const hadTurnCompleted = restDelegateChild(thread, id, 'interrupted')
    notify('thread/status/changed', { threadId: id, status: { type: 'idle' } })
    if (delegate.callId) updateDelegateCall(thread, delegate.callId, id, 'interrupted')
    notifyDelegateSettled(id, 'interrupted', { hadTurnCompleted, hasCallId: Boolean(delegate.callId) })
    if (!hasRunningDelegates(thread) && !thread.running && isThreadActive(thread)) scheduleHostIdle(thread)
  }

  /** A delegate's live child (its relayed calls) once it rests: its turn ends and reading it loads the conversation. */
  function restDelegateChild(thread, id, status = 'completed') {
    const child = thread.children.get(id)
    if (!child || child.id !== id) return false
    let completed = false
    if (child.projector.activeTurn) {
      emit(child.projector.completeTurn({ status: status === 'errored' ? 'failed' : status === 'interrupted' ? 'interrupted' : 'completed' }))
      completed = true
    }
    thread.children.delete(id)
    return completed
  }

  /** Polls the running sub-agents' state (adapter.delegateState) until each rests. */
  function watchSubagents(thread) {
    if (!isThreadActive(thread) || thread.subagentTimer || !adapter.delegateState) return
    thread.subagentTimer = setInterval(() => {
      if (!isThreadActive(thread)) {
        clearInterval(thread.subagentTimer)
        thread.subagentTimer = null
        return
      }
      let waiting = 0
      for (const delegate of thread.delegates?.values() ?? []) {
        if (!delegate.polled || (delegate.status !== 'running' && delegate.status !== 'pendingInit')) continue
        let status = null
        try {
          status = adapter.delegateState(ctx, delegate.id, {
            orphaned: Boolean(delegate.orphaned),
            ...(Number.isInteger(delegate.wakeBaseIdx) ? { afterIdx: delegate.wakeBaseIdx, wokenAt: delegate.wokenAt } : {}),
          })
        } catch {}
        // After a wake (send_message / swarm(model)), ignore stale prior-round terminal steps until the DB writes a new step.
        if (Number.isInteger(delegate.wakeBaseIdx)) {
          const curIdx = readDelegateMaxStepIdx(delegate.id)
          if (status === 'running' || status === 'pendingInit' || (curIdx !== null && curIdx > delegate.wakeBaseIdx)) {
            delegate.wakeBaseIdx = null
            delegate.wokenAt = null
          } else if (status && curIdx !== null && curIdx <= delegate.wakeBaseIdx && Date.now() - (delegate.wokenAt ?? 0) < DELEGATE_WAKE_GRACE_MS) {
            status = 'running'
          }
        }
        if (!status || status === delegate.status) { delegate.restSeen = 0; waiting++; if (status === 'running') publishDelegateUsage(thread, delegate.id); continue }
        // At rest only when two reads in a row say so: a sub-agent between two steps must not blink off and on.
        if (status !== 'running' && status !== 'pendingInit' && (delegate.restSeen = (delegate.restSeen ?? 0) + 1) < 2) { waiting++; continue }
        delegate.restSeen = 0
        delegate.status = status
        const settling = status !== 'running' && status !== 'pendingInit'
        if (settling) {
          delegate.wakeBaseIdx = null
          delegate.wokenAt = null
          delegateBackfillTried.delete(delegate.id)
          thread.lastBackgroundEndedAt = Date.now()
          abortDelegatePending(thread, delegate.id, status === 'interrupted' ? 'Sub-agent stopped.' : status === 'errored' ? 'Sub-agent failed.' : 'Sub-agent finished.')
        }
        store.update(delegate.id, { updatedAt: Date.now(), delegateStatus: status })
        // At rest: the calls relayed while it worked give way to its whole conversation (delegateTurns, session/load).
        if (settling) syncDelegateStats(thread, delegate.id, status, { live: true, orphaned: Boolean(delegate.orphaned), callId: delegate.callId ?? null })
        publishDelegateUsage(thread, delegate.id)
        const hadTurnCompleted = settling ? restDelegateChild(thread, delegate.id, status) : false
        notify('thread/status/changed', { threadId: delegate.id, status: settling ? { type: 'idle' } : { type: 'active', activeFlags: [] } })
        if (delegate.callId) updateDelegateCall(thread, delegate.callId, delegate.id, status)
        if (settling) notifyDelegateSettled(delegate.id, status, { hadTurnCompleted, hasCallId: Boolean(delegate.callId) })
        if (!settling) waiting++
      }
      if (!waiting) {
        clearInterval(thread.subagentTimer)
        thread.subagentTimer = null
        if (!thread.running && isThreadActive(thread)) scheduleHostIdle(thread)
      }
    }, 2000)
    thread.subagentTimer.unref?.()
  }

  /**
   * A delegate's conversation, replayed from the agent (session/load on its root thread's process) once it
   * has finished; kept as the child's history.
   */
  async function delegateTurns(id, meta) {
    if (delegateLoading.has(id)) return delegateLoading.get(id)
    let loadPromise = null
    loadPromise = (async () => {
      // A sub-agent whose root thread is no longer open to follow it: its state asked again.
      if ((meta.delegateStatus === 'running' || meta.delegateStatus === 'pendingInit') && adapter.delegateState) {
        let status = null
        const root = threads.get(meta.rootThreadId) ?? null
        const followed = root?.delegates?.get(id)
        const orphaned = !followed || Boolean(followed.orphaned)
        try {
          status = adapter.delegateState(ctx, id, {
            orphaned,
            ...(Number.isInteger(followed?.wakeBaseIdx) ? { afterIdx: followed.wakeBaseIdx, wokenAt: followed.wokenAt } : {}),
          })
        } catch {}
        if (Number.isInteger(followed?.wakeBaseIdx)) {
          const curIdx = readDelegateMaxStepIdx(id)
          if (status === 'running' || status === 'pendingInit' || (curIdx !== null && curIdx > followed.wakeBaseIdx)) {
            followed.wakeBaseIdx = null
            followed.wokenAt = null
          } else if (status && curIdx !== null && curIdx <= followed.wakeBaseIdx && Date.now() - (followed.wokenAt ?? 0) < DELEGATE_WAKE_GRACE_MS) {
            status = 'running'
          }
        }
        if (status && status !== meta.delegateStatus) {
          meta = store.update(id, { delegateStatus: status })
          if (status !== 'running' && status !== 'pendingInit') {
            syncDelegateStats(root, id, status, { orphaned, callId: followed?.callId ?? null })
            meta = store.get(id)
          }
        }
      }
      if (meta.delegateStatus === 'running' || meta.delegateStatus === 'pendingInit') return []
      // Agents that keep sub-agent transcripts locally (Gemini .jsonl): project full history before falling back.
      if (adapter.delegateTurns) {
        let own = null
        try { own = await adapter.delegateTurns(ctx, id, meta) } catch (error) { log(`delegate ${id}: ${error?.message ?? error}`) }
        if (Array.isArray(own) && own.length) {
          if (!closed) store.writeHistory(id, { turns: own })
          return own
        }
      }
      // MiniMax keeps sub-agent sessions internal (session/load refuses them): the task and its answer.
      if (adapter.loadDelegates === false) {
        const projector = new ThreadProjector({ threadId: id, cwd: meta.cwd })
        const prompt = typeof meta.delegatePrompt === 'string' && meta.delegatePrompt ? meta.delegatePrompt : meta.preview || ''
        const answer = adapter.delegateText?.(meta.delegateResult, { ctx, thread: threads.get(meta.rootThreadId) ?? null, callId: null, childId: id }) ?? meta.delegateResult
        const started = meta.createdAt ?? Date.now()
        const turn = projector.startTurn({ input: prompt ? [{ type: 'text', text: prompt, text_elements: [] }] : null, time: started })
        if (typeof answer === 'string' && answer.trim()) projector.pushItem([], turn, { type: 'agentMessage', id: projector.nextId('agent'), text: answer.trim(), phase: null, memoryCitation: null, delivery: null, questions: null }, meta.updatedAt ?? started)
        projector.completeTurn({ status: meta.delegateStatus === 'errored' ? 'failed' : meta.delegateStatus === 'interrupted' ? 'interrupted' : 'completed', time: meta.updatedAt ?? started })
        const turns = projector.persist()
        if (meta.delegateResult && !closed) store.writeHistory(id, { turns })
        return turns
      }
      const root = threads.get(meta.rootThreadId) ?? await openThread(meta.rootThreadId, { load: false })
      if (!isThreadActive(root)) return []
      const host = hostAlive(root.host) && root.sessionReady ? root.host : await ensureHost(root)
      if (!isThreadActive(root) || !host.can('load')) return []
      const projector = new ThreadProjector({ threadId: id, cwd: meta.cwd ?? root.cwd, classify: (call) => adapter.classify?.(call, ctxForCwd(() => meta.cwd ?? root.cwd)) ?? null, commandResult: adapter.commandResult })
      let last = 0
      const detach = host.attach(id, (update) => {
        last = Date.now()
        const filtered = adapter.filterUpdate ? adapter.filterUpdate(update, undefined, { replay: true }) : { update }
        if (filtered.drop || filtered.child) return
        try { projector.apply(filtered.update, { replay: true, time: null }) } catch {}
      })
      try {
        await host.call('session/load', { sessionId: id, cwd: meta.cwd ?? root.cwd, mcpServers: [] }, 120000)
        const answered = Date.now()
        last = Math.max(last, answered)
        while (hostAlive(host) && isThreadActive(root) && Date.now() - answered < REPLAY_WAIT_MS && Date.now() - Math.max(answered, last) < REPLAY_QUIET_MS) {
          await new Promise((resolve) => setTimeout(resolve, 100))
        }
      } catch (error) {
        // The child stays listed with its call's result; its own conversation is just not available.
        log(`delegate ${id}: ${error?.message ?? error}`)
        return []
      } finally {
        detach()
        if (host.can('close') && hostAlive(host)) host.call('session/close', { sessionId: id }, 5000).catch(() => {})
      }
      projector.completeTurn({ time: null })
      const turns = projector.turns.map((turn) => ({ ...turn, status: turn.status === 'inProgress' ? 'completed' : turn.status }))
      if (isThreadActive(root) && turns.length) store.writeHistory(id, { turns })
      return turns
    })().finally(() => {
      if (delegateLoading.get(id) === loadPromise) delegateLoading.delete(id)
    })
    delegateLoading.set(id, loadPromise)
    return loadPromise
  }

  // ------------------------------------------------------------ updates

  /** Whether a tool call id is an item of one of the thread's earlier turns (not the one in progress). */
  function earlierCall(thread, id) {
    const active = thread.projector.activeTurn
    return thread.projector.turns.some((turn) => turn !== active && turn.id !== active?.id && (turn.items ?? []).some((item) => item?.id === id))
  }

  /**
   * A running turn's tokens so far, for an agent that reports a turn's usage only once it ends: what it recorded so far
   * (adapter.liveTurnUsage: Gemini's session file, Kimi's logs, MiniMax's usage table; sync or async), else the usage
   * frames the turn added up (Qwen). Read at most every LIVE_USAGE_MS while the agent works and published as provisional
   * totals (what the thread had plus the turn so far), so a workflow card counts while its agents run. thread.usage is
   * left alone: the turn's own totals replace these when it ends.
   */
  /**
   * Publishes the thread's current token usage: while a turn is running with live usage, merges live tokens and
   * live context fill onto thread.usage.total so mid-turn usage_update / thread/resume never regress turnStats.
   */
  function publishCurrentUsage(thread, turnId) {
    if (thread.running && thread.liveUsage?.usage) {
      const liveUsage = thread.liveUsage.usage
      const tokenUsage = threadTokenUsage({
        total: addUsage(thread.usage.total, liveUsage),
        last: liveUsage,
        contextUsed: thread.liveUsage.contextUsed ?? thread.usage.contextUsed ?? null,
        contextWindow: thread.usage.contextWindow ?? adapter.contextWindow?.(thread.model) ?? null,
      })
      notify('thread/tokenUsage/updated', { threadId: thread.id, turnId: turnId ?? thread.projector.activeTurn?.id ?? thread.projector.turns.at(-1)?.id ?? '', tokenUsage })
      return
    }
    const activeId = thread.projector.activeTurn?.id ?? null
    const resolvedTurnId = thread.running && !thread.liveUsage?.usage
      ? (turnId && turnId !== activeId ? turnId : thread.projector.turns.findLast((turn) => turn !== thread.projector.activeTurn)?.id ?? '')
      : turnId
    thread.publishUsage(resolvedTurnId)
  }

  function scheduleLiveUsage(thread) {
    // A prompted turn, or one the agent started itself (Qwen's cron and /loop runs, Kimi's task turns).
    const running = () => thread.prompt ?? thread.agentTurn ?? null
    const turn = running()
    if (!turn || thread.liveUsage?.timer) return
    const live = thread.liveUsage ??= { tokens: 0, usage: null, contextUsed: null, timer: null }
    live.timer = setTimeout(async () => {
      let reported = null
      try { reported = adapter.liveTurnUsage ? await adapter.liveTurnUsage(ctx, thread, { since: turn.startedAtMs }) : thread.usage.turn ? { usage: thread.usage.turn } : null } catch (error) { log(`live usage: ${error?.message ?? error}`) }
      live.timer = null
      if (running() !== turn) return
      const usage = normalizeUsage(reported?.usage)
      if (!usage || usage.totalTokens <= live.tokens) return
      live.tokens = usage.totalTokens
      live.usage = usage
      if (Number.isFinite(reported?.contextUsed) && reported.contextUsed > 0) live.contextUsed = reported.contextUsed
      publishCurrentUsage(thread, thread.projector.activeTurn?.id)
    }, adapter.liveUsageMs ?? LIVE_USAGE_MS)
    live.timer.unref?.()
  }

  function onUpdate(thread, rawUpdate) {
    if (!isThreadActive(thread)) return
    thread.lastUpdateAt = Date.now()
    const filtered = adapter.filterUpdate ? adapter.filterUpdate(rawUpdate, thread, { replay: Boolean(thread.suppress) }) : { update: rawUpdate }
    // A workflow's call whose turn ended while the run went on (settleBackgroundIdle): its end settles the run's card,
    // never a call of the turn running now.
    const detachedId = !filtered.child && (rawUpdate?.sessionUpdate === 'tool_call' || rawUpdate?.sessionUpdate === 'tool_call_update') ? rawUpdate.toolCallId : null
    if (detachedId && thread.detachedWorkflows?.has(detachedId)) {
      if (rawUpdate.status === 'completed' || rawUpdate.status === 'failed') void finishDetachedWorkflow(thread, detachedId, rawUpdate)
      return
    }
    const rootWork = !filtered.child && !filtered.drop && (AGENT_WORK_UPDATES.has(rawUpdate?.sessionUpdate) || AGENT_WORK_UPDATES.has(filtered.update?.sessionUpdate))
    // A sub-agent's, dropped background-command's, or non-work metadata update is not the root at work: never keep an idle root's turn open.
    // Exception: during `/compact`, Antigravity emits only `usage_update` (sometimes dropped when inflated) on completion — re-arm to settle promptly.
    if (rootWork || (thread.compaction && !filtered.child && rawUpdate?.sessionUpdate === 'usage_update')) armBackgroundIdle(thread)
    // A run the agent starts by itself (Qwen's cron and /loop runs echo their prompt first): its own turn.
    if (filtered.agentTurn && !thread.suppress && !thread.detachedPrompt?.suppressedAfterCancel) {
      if (!thread.prompt && !thread.projector.activeTurn && startAgentTurn(thread, filtered.agentTurn)) armAgentTurnClose(thread, false)
      return
    }
    // A run with no end signal that went on after it was closed (a slow tool start): it reopens for root work only.
    // Relayed sub-agent / workflow-agent updates (filtered.child) never belong to the root conversation.
    if (rootWork && !thread.suppress && !thread.prompt && !thread.projector.activeTurn && !thread.detachedPrompt?.suppressedAfterCancel && !(thread.spontaneousBlockedUntil && Date.now() < thread.spontaneousBlockedUntil) && thread.agentTurnUntil > Date.now()) startAgentTurn(thread, { idleClose: true, quietClose: !adapter.agentTurnLog })
    if (thread.agentTurn && !filtered.child && !filtered.drop) {
      const workKind = filtered.update?.sessionUpdate ?? rawUpdate?.sessionUpdate
      if (workKind === 'agent_message_chunk') thread.agentTurn.sawReply = true
      else if (workKind === 'tool_call') thread.agentTurn.sawReply = false
    }
    if (thread.agentTurn?.idleClose && (rootWork || (!filtered.child && Boolean(filtered.usage)))) armAgentTurnClose(thread, Boolean(filtered.usage))
    if (filtered.usage) thread.usage.turn = addUsage(thread.usage.turn, normalizeUsage(filtered.usage))
    if (!thread.suppress && rootWork) scheduleLiveUsage(thread)
    if (filtered.mode && !thread.suppress) { if (filtered.mode === adapter.modeIds?.plan && thread.acp.mode !== filtered.mode && !isReadOnlyMode(thread.permission.mode)) agentEnteredPlan(thread); thread.acp.mode = filtered.mode }
    if (filtered.compaction && !thread.suppress) onCompaction(thread, filtered.compaction)
    if (filtered.goal !== undefined && !thread.suppress) applyGoal(thread, filtered.goal)
    if (filtered.title && !thread.suppress) agentTitle(thread, filtered.title)
    if (filtered.drop) return
    const update = filtered.update
    const kind = update?.sessionUpdate
    switch (kind) {
      case 'available_commands_update':
        thread.commands = Array.isArray(update.availableCommands) ? update.availableCommands : []
        store.setCache('commands', thread.commands)
        notify('skills/changed', {})
        return
      case 'current_mode_update':
        if (thread.suppress) return
        if (update.currentModeId && update.currentModeId === adapter.modeIds?.plan && thread.acp.mode !== update.currentModeId && !isReadOnlyMode(thread.permission.mode)) agentEnteredPlan(thread)
        thread.acp.mode = update.currentModeId ?? thread.acp.mode
        return
      case 'config_option_update':
        if (Array.isArray(update.configOptions)) {
          thread.acp.configOptions = update.configOptions
          rememberModelEfforts(thread)
        }
        return
      case 'plan_update': {
        // MiniMax's plan for review (markdown): the plan item now, the card when its questionnaire arrives.
        const text = update.plan?.content
        if (typeof text !== 'string' || !text) return
        const turn = thread.projector.activeTurn ?? thread.projector.turns.at(-1) ?? thread.projector.ensureTurn([], Date.now())
        const itemId = `plan-${update.plan.planId ?? randomUUID()}`
        const notes = []
        thread.projector.pushItem(notes, turn, { type: 'plan', id: itemId, text }, Date.now())
        emit(notes)
        thread.pendingPlan = { itemId, planId: update.plan.planId }
        return
      }
      case 'plan_removed':
        if (thread.pendingPlan?.planId === update.planId) thread.pendingPlan = null
        return
      case 'usage_update':
        if (Number.isFinite(update.used)) {
          thread.usage.contextUsed = update.used
          if (thread.liveUsage) thread.liveUsage.contextUsed = update.used
        }
        if (Number.isFinite(update.size)) thread.usage.contextWindow = update.size
        publishCurrentUsage(thread)
        return
      case 'session_info_update':
        if (typeof update.title === 'string' && update.title && !thread.meta.name) {
          thread.remember({ agentTitle: update.title })
          notify('thread/name/updated', { threadId: thread.id, threadName: update.title })
        }
        return
      default:
        break
    }
    if (thread.suppress) return
    // A late replayed call of an earlier turn (adapter.replaysAfterLoad) never joins the live one.
    if (adapter.replaysAfterLoad && kind === 'tool_call' && update.toolCallId && earlierCall(thread, update.toolCallId)) return
    if (filtered.child) {
      // A delegate stopped from the app: what it still relays (a call in flight when it stopped) is not shown.
      if (filtered.child.childId && thread.delegates?.get(filtered.child.childId)?.stopped) return
      // A workflow agent's call (Antigravity's run_workflow agents relay theirs too): its run's card shows the agent.
      if (filtered.child.childId && workflowAgentOf(thread, filtered.child.childId)) {
        cleanupStrayWorkflowAgent(thread, filtered.child.childId)
        return
      }
      childUpdate(thread, filtered.child, update)
      // A sub-agent followed as a delegate (adapter.delegateState) is at work again.
      if (filtered.child.childId) delegateActive(thread, filtered.child.childId)
      if (kind === 'tool_call' || kind === 'tool_call_update') {
        const childObj = thread.children.get(filtered.child.key ?? filtered.child.childId)
        const childCall = childObj?.projector?.calls?.get(update.toolCallId)?.call ?? update
        const childSettling = update.status === 'completed' || update.status === 'failed'
        if (filtered.child.childId) trackNestedSubagentCall(thread, filtered.child.childId, childCall, childSettling)
        if (childSettling && update.status === 'completed') {
          handleDelegateWakes(thread, childCall)
          handleDelegateKills(thread, childCall)
        }
      }
      return
    }
    // What the agent says while a detached prompt is open, a native schedule fires, or background work reports back: a turn of its own.
    if (!thread.prompt && !thread.projector.activeTurn && AGENT_WORK_UPDATES.has(kind)) {
      const spontaneous = canStartSpontaneousAgentTurn(thread)
      if (spontaneous && startAgentTurn(thread, { idleClose: true, quietClose: !spontaneous.fromDetached })) {
        if (kind === 'agent_message_chunk' && thread.agentTurn) thread.agentTurn.sawReply = true
        armAgentTurnClose(thread, false)
        armBackgroundIdle(thread)
      }
    }
    if (!thread.prompt && !thread.projector.activeTurn) return // Nothing the client asked for (stray replay).
    if (thread.compaction && (kind === 'agent_message_chunk' || kind === 'agent_thought_chunk')) {
      thread.compaction.text += blockText(update.content)
      return
    }
    // A launch ending: its sub-agents' last log lines first, so the settled card names every child it started.
    const settling = (kind === 'tool_call' || kind === 'tool_call_update') && (update.status === 'completed' || update.status === 'failed')
    if (settling && adapter.childLogUpdates && thread.projector.calls.get(update.toolCallId)?.item?.type === 'collabAgentToolCall') drainChildLogs(thread, update.toolCallId)
    let notes
    try { notes = thread.projector.apply(update) } catch (error) { log(`projection failed for ${kind}: ${error?.stack ?? error}`); return }
    if (kind === 'tool_call' || kind === 'tool_call_update') {
      for (const block of update.content ?? []) if (block?.type === 'terminal' && typeof block.terminalId === 'string') {
        thread.terminalCalls.set(block.terminalId, update.toolCallId)
        const term = thread.services.terminals.get(block.terminalId)
        if (term?.output) emit(thread.projector.commandOutput(update.toolCallId, term.output, block.terminalId))
      }
      // Sub-agents the agent records only in its own logs (Kimi): followed from the launch on.
      if (kind === 'tool_call' && adapter.childLogUpdates && thread.projector.calls.get(update.toolCallId)?.item?.type === 'collabAgentToolCall') watchChildLogs(thread)
      // A sub-agent's collab item names its child thread once one exists; a background one runs on after its call.
      if (settling) {
        // A child followed through the agent's logs ends with its own log (written a moment after the call returns).
        for (const child of thread.children.values()) if (child.parentToolCallId === update.toolCallId && child.fromLog) child.parentDoneAt ??= Date.now()
        finishChild(thread, update.toolCallId, update.status === 'failed', { foregroundOnly: true })
      }
      if ((kind === 'tool_call' || kind === 'tool_call_update') && update.status === 'completed' && adapter.toolPlan) toolPlan(thread, update)
      // After this update's own notifications (below): the filled item is announced last.
      if (kind === 'tool_call_update' && (update.status === 'completed' || update.status === 'failed') && adapter.toolArguments) setImmediate(() => fillToolArguments(thread, update.toolCallId))
      if (kind === 'tool_call_update' && (update.status === 'completed' || update.status === 'failed') && adapter.commandOutput) setImmediate(() => fillCommandOutput(thread, update.toolCallId))
    }
    emit(notes)
    // A sub-agent call that ran a conversation of its own (Antigravity / Gemini): linked to that child thread(s).
    if (settling && (adapter.subagentChildren || adapter.subagentChild) && thread.projector.calls.get(update.toolCallId)?.item?.type === 'collabAgentToolCall') linkSubagentSoon(thread, update.toolCallId)
    // A root call that wakes a resting sub-agent (send_message / swarm(model)) or kills one (swarm(kill) / manage_subagents(kill/kill_all)).
    if (settling && update.status === 'completed' && thread.delegates?.size) {
      const fullCall = thread.projector.calls.get(update.toolCallId)?.call ?? update
      handleDelegateWakes(thread, fullCall)
      handleDelegateKills(thread, fullCall)
    }
    // An agent's own dynamic workflow (Qwen's workflow tool): the call's updates move its run (item.workflowRun).
    if ((kind === 'tool_call' || kind === 'tool_call_update') && adapter.workflowRun) updateWorkflow(thread, update.toolCallId)
    // A delegate reported before its call: linked once the call arrives.
    if (kind === 'tool_call' && thread.delegates?.size) {
      for (const delegate of thread.delegates.values()) if (!delegate.callId && delegate.member) delegate.callId = linkDelegate(thread, delegate.member)
    }
    // A background delegate outlives its call: the call keeps showing the delegate's own state.
    if (kind === 'tool_call_update' && thread.delegates?.size && (update.status === 'completed' || update.status === 'failed')) {
      for (const delegate of thread.delegates.values()) if (delegate.callId === update.toolCallId) updateDelegateCall(thread, delegate.callId, delegate.id, delegate.status ?? 'completed')
    }
  }

  /** Whether spontaneous agent updates should open an agentTurn (detached prompt, active schedule, or background work). */
  function canStartSpontaneousAgentTurn(thread) {
    if (thread.detachedCancelled || thread.detachedPrompt?.suppressedAfterCancel || (thread.spontaneousBlockedUntil && Date.now() < thread.spontaneousBlockedUntil)) return null
    if (thread.detachedPrompt && !thread.detachedPrompt.cancelled) return { fromDetached: true }
    let keep = false
    try { keep = Boolean(adapter.keepLoaded?.(thread)) } catch {}
    if (keep || hasBackgroundWork(thread) || (thread.lastBackgroundEndedAt && Date.now() - thread.lastBackgroundEndedAt < BACKGROUND_WAKE_WINDOW_MS)) {
      return { fromDetached: false }
    }
    return null
  }

  /** Resolves a delegate id by UUID (case-insensitive) or roster/agent label (swarm name, agentLabel, child.label). */
  function resolveDelegateId(thread, candidate) {
    const raw = String(candidate ?? '').replace(/^["']|["']$/g, '').trim()
    if (!raw || !thread?.delegates?.size) return null
    if (thread.delegates.has(raw)) return raw
    const low = raw.toLowerCase()
    for (const id of thread.delegates.keys()) {
      if (id.toLowerCase() === low) return id
    }
    for (const [id, entry] of thread.agySubagentCalls ?? []) {
      if (typeof entry?.label === 'string' && entry.label.trim().toLowerCase() === low && thread.delegates.has(id)) return id
    }
    for (const id of thread.delegates.keys()) {
      const label = store.has(id) ? store.get(id)?.agentLabel : null
      if (typeof label === 'string' && label.trim().toLowerCase() === low) return id
      const childLabel = thread.children.get(id)?.label
      if (typeof childLabel === 'string' && childLabel.trim().toLowerCase() === low) return id
    }
    return null
  }

  /** Wakes resting delegates targeted by send_message, swarm(action:'model'), or adapter.delegateWake. */
  function handleDelegateWakes(thread, call) {
    if (!thread?.delegates?.size || !call) return
    const targets = new Set()
    const addCandidate = (value) => {
      const id = resolveDelegateId(thread, value)
      if (id) targets.add(id)
    }
    if (adapter.delegateWake) {
      let woken = null
      try { woken = adapter.delegateWake(call, thread) } catch {}
      if (Array.isArray(woken)) for (const item of woken) addCandidate(item)
      else if (woken) addCandidate(woken)
    }
    const name = toolNameOfCall(call)
    const raw = call?.rawInput && typeof call.rawInput === 'object' ? call.rawInput : null
    if (name === 'send_message' && raw) {
      addCandidate(raw.Recipient ?? raw.recipient)
    } else if (name === 'swarm' && raw) {
      const action = String(raw.action ?? raw.Action ?? '').trim().toLowerCase()
      const workerName = String(raw.name ?? raw.Name ?? '').trim()
      if (action === 'model' && workerName && workerName.toLowerCase() !== 'coordinator') addCandidate(workerName)
    }
    for (const target of targets) delegateActive(thread, target, { woken: true })
  }

  /** Converges delegates killed by swarm(action:'kill'), manage_subagents(Action:'kill'|'kill_all'), or adapter.delegateKills. */
  function handleDelegateKills(thread, call) {
    if (!thread?.delegates?.size || !call) return
    const targets = new Set()
    const addCandidate = (value) => {
      const id = resolveDelegateId(thread, value)
      if (id) targets.add(id)
    }
    if (adapter.delegateKills) {
      let killed = null
      try { killed = adapter.delegateKills(call, thread) } catch {}
      if (Array.isArray(killed)) for (const item of killed) addCandidate(item)
      else if (killed) addCandidate(killed)
    }
    const name = toolNameOfCall(call)
    const raw = call?.rawInput && typeof call.rawInput === 'object' ? call.rawInput : null
    const outputText = [
      blockText(call?.content),
      typeof call?.rawOutput === 'string' ? call.rawOutput : call?.rawOutput && typeof call.rawOutput === 'object' ? JSON.stringify(call.rawOutput) : '',
    ].filter(Boolean).join('\n')
    const addOutputUuids = () => {
      for (const match of outputText.matchAll(UUID_GLOBAL)) addCandidate(match[1])
    }
    if (name === 'manage_subagents') {
      const action = String(raw?.Action ?? raw?.action ?? '').trim().toLowerCase()
      if (action === 'kill') {
        const list = raw?.ConversationIds ?? raw?.conversationIds ?? raw?.conversation_ids
        if (Array.isArray(list)) for (const id of list) addCandidate(id)
        else if (typeof list === 'string') addCandidate(list)
        if (!targets.size) addOutputUuids()
      } else if (action === 'kill_all') {
        addOutputUuids()
        for (const [id, delegate] of thread.delegates.entries()) {
          const isSwarm = Boolean(delegate.isSwarm) || (store.has(id) && store.get(id)?.delegateOrigin === 'swarm')
          if (!isSwarm && (delegate.status === 'running' || delegate.status === 'pendingInit')) targets.add(id)
        }
      }
    } else if (name === 'swarm') {
      const action = String(raw?.action ?? raw?.Action ?? '').trim().toLowerCase()
      if (action === 'kill') {
        const workerName = raw?.name ?? raw?.Name
        if (typeof workerName === 'string' && workerName.trim()) addCandidate(workerName)
        addOutputUuids()
      }
    }
    for (const target of targets) delegateStopped(thread, target)
  }

  /** Links nested helpers spawned by a subagent/worker's relayed invoke_subagent or swarm(action:'add') to that parent worker. */
  function trackNestedSubagentCall(thread, parentWorkerId, call, settling) {
    if (!parentWorkerId || !call) return
    const name = toolNameOfCall(call)
    const raw = call?.rawInput && typeof call.rawInput === 'object' ? call.rawInput : null
    const isSwarmAdd = name === 'swarm' && String(raw?.action ?? raw?.Action ?? '').trim().toLowerCase() === 'add'
    if (name !== 'invoke_subagent' && !isSwarmAdd) return
    let found = []
    if (adapter.subagentChildren) {
      const rawId = String(call.toolCallId ?? '')
      const strippedId = rawId.includes(':') ? rawId.slice(rawId.indexOf(':') + 1) : rawId
      try {
        const list = adapter.subagentChildren(ctx, { id: parentWorkerId }, { ...call, toolCallId: strippedId, _meta: { ...(call._meta ?? {}), toolName: name } })
        if (Array.isArray(list)) found = list
      } catch {}
    }
    if (!found.length) {
      const text = [blockText(call.content), typeof call.rawOutput === 'string' ? call.rawOutput : ''].join('\n')
      const fallbackLabel = typeof (raw?.Role ?? raw?.name ?? raw?.title) === 'string' ? String(raw.Role ?? raw.name ?? raw.title).trim() : null
      for (const match of text.matchAll(UUID_GLOBAL)) {
        const id = match[1].toLowerCase()
        if (id !== thread.id.toLowerCase() && id !== parentWorkerId.toLowerCase()) found.push({ id, label: fallbackLabel })
      }
    }
    if (!found.length) return
    thread.agySubagentCalls ??= new Map()
    for (const child of found) {
      const id = typeof child?.id === 'string' ? child.id : null
      if (!id || id === thread.id || id === parentWorkerId) continue
      const label = child.label ?? null
      thread.agySubagentCalls.set(id, { callId: call.toolCallId ?? null, label, parentThreadId: parentWorkerId })
      if (!settling) continue
      const known = store.has(id) ? store.get(id) : null
      const status = known?.delegateStatus ?? 'running'
      store.update(id, {
        cwd: thread.cwd,
        parentThreadId: parentWorkerId,
        rootThreadId: thread.id,
        ...(label || !known?.agentLabel ? { agentLabel: label } : {}),
        createdAt: known?.createdAt ?? Date.now(),
        updatedAt: Date.now(),
        subagent: true,
        delegate: true,
        delegateStatus: status,
        ...(isSwarmAdd ? { delegateOrigin: 'swarm' } : {}),
      })
      thread.delegates ??= new Map()
      if (!thread.delegates.has(id)) {
        thread.delegates.set(id, { id, status, callId: null, polled: Boolean(adapter.delegateState), ...(isSwarmAdd ? { isSwarm: true } : {}) })
        if (status === 'running' || status === 'pendingInit') watchSubagents(thread)
      }
    }
  }

  // ------------------------------------------------------------ agent-run dynamic workflows

  /** Every tool item of the thread that carries a workflow run: {turn, index, item}. */
  function workflowItems(thread) {
    const out = []
    const turns = [...thread.projector.turns]
    if (thread.projector.current && !turns.includes(thread.projector.current)) turns.push(thread.projector.current)
    for (const turn of turns) turn.items.forEach((item, index) => { if (item?.workflowRun) out.push({ turn, index, item }) })
    return out
  }

  /**
   * Recursive map of workflow agent id → { topCallId, parentDelegateId } across the root conversation, its workflow
   * agents, and active delegates (catches nested run_workflow agents before they escape as phantom sub-agent threads).
   */
  function readNestedWorkflowOwnership(thread, { force = false } = {}) {
    const now = Date.now()
    if (!force && thread.nestedWorkflowCache && now - thread.nestedWorkflowCache.at < 500) {
      return thread.nestedWorkflowCache.owners
    }
    const owners = new Map()
    const queue = []
    const visited = new Set([String(thread.id ?? '').toLowerCase()])
    const enqueue = (agentId, owner, depth) => {
      const id = String(agentId ?? '').toLowerCase()
      if (!id || visited.has(id)) return
      visited.add(id)
      owners.set(id, owner)
      if (depth < 6) queue.push({ id, owner, depth })
    }
    for (const entry of workflowItems(thread)) {
      const topCallId = entry.item.workflowRun?.callId ?? entry.item.id ?? null
      for (const part of entry.item.workflowRun?.workflowProgress ?? []) {
        if (part?.type === 'workflow_agent' && typeof part.id === 'string' && part.id) {
          enqueue(part.id, { topCallId, parentDelegateId: null }, 1)
        }
      }
    }
    const homeDir = adapter?.id === 'antigravity' && adapter.home ? (() => { try { return adapter.home(ctx.env) } catch { return null } })() : null
    if (homeDir) {
      for (const [callId, agents] of readAgyDbWorkflows(homeDir, thread.id) ?? []) {
        for (const aid of agents) enqueue(aid, { topCallId: callId, parentDelegateId: null }, 1)
      }
      for (const delegateId of thread.delegates?.keys() ?? []) {
        for (const agents of readAgyDbWorkflows(homeDir, delegateId)?.values() ?? []) {
          for (const aid of agents) enqueue(aid, { topCallId: null, parentDelegateId: delegateId }, 1)
        }
      }
      while (queue.length) {
        const { id, owner, depth } = queue.shift()
        for (const agents of readAgyDbWorkflows(homeDir, id)?.values() ?? []) {
          for (const aid of agents) enqueue(aid, owner, depth + 1)
        }
      }
    }
    thread.nestedWorkflowCache = { at: now, owners }
    return owners
  }

  function workflowAgentOwnerOf(thread, id, { fresh = false } = {}) {
    if (!id) return null
    const low = String(id).toLowerCase()
    const cached = readNestedWorkflowOwnership(thread, { force: fresh })
    if (cached.has(low)) return cached.get(low)
    if (!fresh) {
      const refreshed = readNestedWorkflowOwnership(thread, { force: true })
      if (refreshed.has(low)) return refreshed.get(low)
    }
    return null
  }

  /**
   * A relayed call's conversation that is one of the thread's workflow agents (adapter.workflowAgent: Antigravity's
   * run_workflow agents relay their calls like invoke_subagent's): never a child thread, its run's card shows it.
   */
  function workflowAgentOf(thread, id, { fresh = false } = {}) {
    if (!id || !adapter.workflowAgent || thread.delegates?.get(id)?.callId) return false
    const runs = workflowItems(thread)
    if (runs.some((entry) => entry.item.workflowRun.workflowProgress?.some((part) => part.type === 'workflow_agent' && part.id === id))) return true
    const hasActiveSource = runs.some((entry) => entry.item.workflowRun.status === 'running') || hasRunningDelegates(thread)
    if (!fresh && !hasActiveSource) return false
    // Not polled in yet (agy names an agent in its run's record when it starts it): read the record now, at most every 2 s an id.
    const misses = (thread.workflowAgentMisses ??= new Map())
    if (!fresh && Date.now() - (misses.get(id) ?? 0) < 2000) return false
    let found = Boolean(workflowAgentOwnerOf(thread, id, { fresh: true }))
    if (!found) {
      try { found = Boolean(adapter.workflowAgent(ctx, thread.id, id)) } catch {}
    }
    if (!found) {
      // Also check custom adapter.workflowAgent against known workflow agents and active delegates.
      const parents = new Set([
        ...runs.flatMap((entry) => (entry.item.workflowRun?.workflowProgress ?? []).filter((p) => p?.type === 'workflow_agent' && p.id).map((p) => p.id)),
        ...(thread.delegates?.keys() ?? []),
      ])
      for (const parentId of parents) {
        if (parentId === id) continue
        try { if (adapter.workflowAgent(ctx, parentId, id)) { found = true; break } } catch {}
      }
    }
    if (found) misses.delete(id)
    else misses.set(id, Date.now())
    return found
  }

  /** Masks Antigravity's ambiguous STEP_STATUS_DONE (3) as RUNNING (2) so agent progress is read without premature 'completed' / 'done' overwrite. */
  function nonFinalizingTasks(tasks, callId) {
    if (!(tasks?.found instanceof Map) || !callId) return tasks
    const entry = tasks.found.get(callId)
    if (!entry || entry.status !== STEP_STATUS_DONE) return tasks
    const patched = new Map(tasks.found)
    patched.set(callId, { ...entry, status: STEP_STATUS_RUNNING })
    return { ...tasks, found: patched }
  }

  /**
   * A session opened from history: its workflow runs get the agents they ran (runs saved before agents were read),
   * orphaned runs left `running` on disk settle before afterSession can revive polling, and stray child threads made
   * of workflow agents' relayed calls are removed.
   */
  async function fillWorkflowAgents(thread) {
    if (!adapter.workflowAgent || !adapter.workflowTasks || !adapter.workflowFromTask) return
    const runs = workflowItems(thread)
    if (!runs.length) return
    const linkedCollabIds = new Set()
    for (const turn of thread.projector.turns) {
      for (const item of turn.items ?? []) {
        if (item?.type !== 'collabAgentToolCall') continue
        for (const rid of item.receiverThreadIds ?? []) if (typeof rid === 'string' && rid) linkedCollabIds.add(rid)
      }
    }
    let removed = 0
    for (const id of store.ids()) {
      const meta = store.get(id)
      if ((meta?.parentThreadId !== thread.id && meta?.rootThreadId !== thread.id) || linkedCollabIds.has(id) || thread.delegates?.get(id)?.callId) continue
      let agent = false
      try { agent = Boolean(workflowAgentOf(thread, id, { fresh: true })) } catch {}
      if (!agent) continue
      cleanupStrayWorkflowAgent(thread, id)
      removed++
    }
    if (removed) log(`removed ${removed} workflow agent thread(s) of ${thread.id}`)
    const settled = runs.filter((entry) => entry.item.workflowRun.status !== 'running' && !entry.item.workflowRun.workflowProgress?.some((part) => part.type === 'workflow_agent'))
    const liveHost = hostAlive(thread.host)
    const staleRunning = !liveHost && !thread.running ? runs.filter((entry) => entry.item.workflowRun.status === 'running' && ![...(thread.detachedWorkflows?.values() ?? [])].some((wf) => wf.itemId === entry.item.id)) : []
    if (!settled.length && !staleRunning.length) return
    const now = Date.now()
    let changed = false
    if (settled.length) {
      const tasks = await adapter.workflowTasks(ctx, null, thread.id, { settled: true })
      if (!isThreadActive(thread)) return
      for (const entry of settled) {
        const run = entry.item.workflowRun
        let next = adapter.workflowFromTask(run, tasks, { time: now })
        if (!next || next === run) continue
        const doneTime = run.completedAt ?? now
        // Settled: an agent still looking busy ran no further than its run.
        next = {
          ...next,
          workflowProgress: next.workflowProgress.map((part) => {
            if (part.type !== 'workflow_agent' || (part.state !== 'progress' && part.state !== 'start')) return part
            const durationMs = Number.isFinite(part.durationMs) ? part.durationMs : Number.isFinite(part.startedAt) ? Math.max(0, doneTime - part.startedAt) : undefined
            return run.status === 'completed'
              ? { ...part, state: 'done', ...(durationMs !== undefined ? { durationMs } : {}) }
              : { ...part, state: 'error', error: run.status === 'stopped' ? 'Stopped before completion' : 'Workflow ended before completion', ...(durationMs !== undefined ? { durationMs } : {}) }
          }),
        }
        for (const part of next.workflowProgress ?? []) if (part.type === 'workflow_agent' && part.id) cleanupStrayWorkflowAgent(thread, part.id, { itemId: entry.item.id, runId: next.runId ?? next.id ?? null })
        entry.turn.items[entry.index] = { ...entry.item, workflowRun: next }
        changed = true
      }
    }
    if (staleRunning.length) {
      const tasks = await adapter.workflowTasks(ctx, null, thread.id, { staleMs: 60_000 })
      if (!isThreadActive(thread)) return
      for (const entry of staleRunning) {
        const run = entry.item.workflowRun
        let next = adapter.workflowFromTask(run, tasks, { time: now })
        if (next === undefined) next = (adapter.workflowLost ?? adapter.workflowInterrupted)?.(run, now) ?? run
        else if (next.status === 'running') next = (adapter.workflowInterrupted ?? adapter.workflowLost)?.(next, now) ?? next
        if (next && next !== run) {
          for (const part of next.workflowProgress ?? []) if (part.type === 'workflow_agent' && part.id) cleanupStrayWorkflowAgent(thread, part.id, { itemId: entry.item.id, runId: next.runId ?? next.id ?? null })
          entry.turn.items[entry.index] = { ...entry.item, workflowRun: next }
          changed = true
        }
      }
    }
    if (changed) thread.save()
  }

  /** Settle any non-background, non-detached workflow still `running` in `turn` when that turn closes. */
  function settleTurnWorkflows(thread, turn, status) {
    if (!turn || !adapter.workflowRun) return
    const now = Date.now()
    const detachedItemIds = new Set([...(thread.detachedWorkflows?.values() ?? [])].map((wf) => wf.itemId))
    for (const item of [...(turn.items ?? [])]) {
      const run = item?.workflowRun
      if (!run || run.status !== 'running' || run.background || detachedItemIds.has(item.id)) continue
      abortWorkflowPending(thread, { itemId: item.id, runId: run.runId ?? run.id ?? null }, status === 'interrupted' ? 'Workflow stopped.' : 'Workflow ended.')
      let next = null
      if (status === 'interrupted') {
        next = adapter.workflowInterrupted?.(run, now)
      } else if (status === 'failed') {
        next = (adapter.workflowLost ?? adapter.workflowInterrupted)?.(run, now)
      } else {
        const call = thread.projector.calls.get(item.id)?.call ?? { toolCallId: run.callId ?? item.id, _meta: { toolName: 'run_workflow' } }
        try {
          next = adapter.workflowRun(ctx, call, run, { time: now, done: true, failed: item.status === 'failed', cancelled: item.status === 'interrupted' || item.status === 'declined', output: blockText(call.content) || (typeof call.rawOutput === 'string' ? call.rawOutput : '') })
        } catch (error) { log(`workflow settle: ${error?.message ?? error}`) }
      }
      if (next && next !== run) setWorkflowRun(thread, item.id, next)
    }
  }

  /** Remove any stray child thread created from a workflow agent's relayed calls before its DB record appeared. */
  function cleanupStrayWorkflowAgent(thread, agentId, workflowMeta = null) {
    if (!agentId) return
    thread.workflowAgentMisses?.delete(agentId)
    const delegate = thread.delegates?.get(agentId)
    if (delegate?.callId) return
    const linkedByCollab = thread.projector.turns.some((turn) =>
      (turn.items ?? []).some((item) => item?.type === 'collabAgentToolCall' && Array.isArray(item.receiverThreadIds) && item.receiverThreadIds.includes(agentId))
    )
    if (linkedByCollab) return
    // Retarget any pending approval card still sitting on the phantom workflow-agent threadId to the root thread.
    for (const entry of [...thread.pending.values()]) {
      if (entry.threadId !== agentId) continue
      entry.retarget?.(thread.id, {
        workflow: true,
        workflowAgentId: agentId,
        workflowItemId: workflowMeta?.itemId ?? entry.workflowItemId ?? null,
        workflowRunId: workflowMeta?.runId ?? entry.workflowRunId ?? null,
      })
    }
    const meta = store.has(agentId) ? store.get(agentId) : null
    const child = thread.children.get(agentId)
    if (!child && !meta && !delegate) return
    if (child?.projector?.activeTurn) emit(child.projector.completeTurn({ status: 'completed' }))
    if (child) thread.children.delete(agentId)
    if (delegate) thread.delegates.delete(agentId)
    if (meta) store.remove(agentId)
    notify('thread/status/changed', { threadId: agentId, status: { type: 'idle' } })
  }

  /**
   * A detached workflow's end (its call's last update, or the detached prompt returning): the run's last agents are read
   * once more, then it settles (adapter.workflowRun done) on the card it has had since its turn.
   */
  async function finishDetachedWorkflow(thread, toolCallId, update) {
    const workflow = thread.detachedWorkflows?.get(toolCallId)
    if (!workflow) return
    thread.detachedWorkflows.delete(toolCallId)
    thread.agyWorkflows?.delete(toolCallId)
    if (thread.detachedPrompt?.suppressedAfterCancel && !thread.detachedWorkflows.size) {
      thread.detachedPrompt.suppressedAfterCancel = false
    }
    const current = () => workflowItems(thread).find((entry) => entry.item.id === workflow.itemId)?.item.workflowRun ?? null
    const existingRun = current()
    const isStopped = Boolean(update?.cancelled || workflow.stopRequested)
    const isFailed = !isStopped && update?.status === 'failed'
    if (!isStopped) thread.lastBackgroundEndedAt = Date.now()
    abortWorkflowPending(thread, { itemId: workflow.itemId, runId: existingRun?.runId ?? existingRun?.id ?? null }, isStopped ? 'Workflow stopped.' : 'Workflow ended.')
    if (existingRun?.status !== 'running') {
      if (!thread.detachedWorkflows?.size && !thread.running && isThreadActive(thread)) scheduleHostIdle(thread)
      return
    }
    const host = hostAlive(thread.host) && thread.sessionReady ? thread.host : null
    if (host && adapter.workflowTasks && adapter.workflowFromTask) {
      try {
        const tasks = await adapter.workflowTasks(ctx, host, thread.id)
        if (!isThreadActive(thread)) return
        const run = current()
        if (!run || run.status !== 'running') return
        const safeTasks = nonFinalizingTasks(tasks, run.callId ?? toolCallId)
        const next = adapter.workflowFromTask(run, safeTasks, { time: Date.now(), finalizeFromStep: false })
        for (const part of next?.workflowProgress ?? []) if (part.type === 'workflow_agent' && part.id) cleanupStrayWorkflowAgent(thread, part.id, { itemId: workflow.itemId, runId: next.runId ?? next.id ?? null })
        if (next && next !== run) setWorkflowRun(thread, workflow.itemId, next)
      } catch (error) { log(`workflow status: ${error?.message ?? error}`) }
    }
    if (!isThreadActive(thread)) return
    const run = current()
    if (!run || run.status !== 'running') return
    let next
    // Stopped (from its card, or its prompt was cancelled): however agy ends the call then (failed, cancelled), it was stopped.
    if (isStopped) next = adapter.workflowInterrupted?.(run, Date.now())
    else {
      const call = { ...workflow.call, status: update.status, ...(update.content ? { content: update.content } : {}), ...(update.rawOutput !== undefined ? { rawOutput: update.rawOutput } : {}) }
      const output = update.status === 'failed' && !update.content && update.rawOutput === undefined && typeof update.error === 'string' && update.error
        ? update.error
        : blockText(call.content) || (typeof call.rawOutput === 'string' ? call.rawOutput : '') || (typeof update.error === 'string' ? update.error : '')
      try {
        next = adapter.workflowRun(ctx, call, run, { time: Date.now(), done: true, failed: update.status === 'failed', output })
      } catch (error) { log(`workflow: ${error?.message ?? error}`) }
      if (update.status === 'failed' && (!next || next === run || next.status === 'running')) {
        next = (adapter.workflowLost ?? adapter.workflowInterrupted)?.(run, Date.now()) ?? next
      }
    }
    if (next && next !== run) setWorkflowRun(thread, workflow.itemId, next)
    if (!thread.detachedWorkflows?.size && !thread.running && isThreadActive(thread)) scheduleHostIdle(thread)
  }

  /** A run's new state on its item, re-announced (item/started while the call runs, else item/completed). */
  function setWorkflowRun(thread, itemId, run) {
    if (isSuperseded(thread)) return
    for (const part of run?.workflowProgress ?? []) {
      if (part?.type === 'workflow_agent' && part.id) cleanupStrayWorkflowAgent(thread, part.id, { itemId, runId: run.runId ?? run.id ?? null })
    }
    if (run?.status && run.status !== 'running') {
      if (thread.detachedWorkflows?.size) {
        for (const [callId, wf] of [...thread.detachedWorkflows.entries()]) {
          if (wf.itemId === itemId) {
            thread.detachedWorkflows.delete(callId)
            thread.agyWorkflows?.delete(callId)
          }
        }
      }
      thread.agyWorkflows?.delete(itemId)
    }
    const found = workflowItems(thread).find((entry) => entry.item.id === itemId)
      ?? (() => { const entry = thread.projector.calls.get(itemId); const turn = thread.projector.current; const index = turn ? turn.items.findIndex((item) => item.id === itemId) : -1; return entry && index >= 0 ? { turn, index, item: turn.items[index] } : null })()
    if (!found || found.item.workflowRun === run) return
    const item = { ...found.item, workflowRun: run }
    found.turn.items[found.index] = item
    const call = thread.projector.calls.get(itemId)
    if (call && call.item.id === itemId) call.item = item
    notify(item.status === 'inProgress' ? 'item/started' : 'item/completed', { item, threadId: thread.id, turnId: found.turn.id })
    if (!thread.running) {
      thread.save()
      if (run?.status && run.status !== 'running' && isThreadActive(thread)) scheduleHostIdle(thread)
    }
  }

  function updateWorkflow(thread, toolCallId) {
    const entry = thread.projector.calls.get(toolCallId)
    if (!entry) return
    const settled = entry.item.status !== 'inProgress'
    // The call settled while its run still looks live: the agent's run registry is read once more first, so the run's
    // last agents and tokens are in before it settles (Qwen ends a call with a text summary only, and the registry is
    // otherwise polled every 1.5 s, longer than a run's last agent takes to finish). The turn waits for that read.
    const host = hostAlive(thread.host) && thread.sessionReady ? thread.host : null
    if (settled && !entry.workflowFinalRead && host && adapter.workflowTasks && adapter.workflowFromTask) {
      const live = applyWorkflowUpdate(thread, entry, { done: false })
      if (live?.status === 'running' && !live.background) {
        entry.workflowFinalRead = true
        const read = (async () => {
          try {
            const tasks = await adapter.workflowTasks(ctx, host, thread.id)
            if (!isThreadActive(thread)) return
            const current = workflowItems(thread).find((candidate) => candidate.item.id === entry.item.id)?.item.workflowRun ?? entry.item.workflowRun
            if (!current || current.status !== 'running') return
            const safeTasks = nonFinalizingTasks(tasks, current.callId ?? toolCallId)
            const next = adapter.workflowFromTask(current, safeTasks, { time: Date.now(), finalizeFromStep: false })
            for (const part of next?.workflowProgress ?? []) if (part.type === 'workflow_agent' && part.id) cleanupStrayWorkflowAgent(thread, part.id, { itemId: entry.item.id, runId: next.runId ?? next.id ?? null })
            if (next && next !== current) setWorkflowRun(thread, entry.item.id, next)
          } catch (error) { log(`workflow status: ${error?.message ?? error}`) }
          if (!isThreadActive(thread)) return
          const latestRun = workflowItems(thread).find((candidate) => candidate.item.id === entry.item.id)?.item.workflowRun ?? entry.item.workflowRun
          if (latestRun && latestRun.status !== 'running') return
          applyWorkflowUpdate(thread, entry, { done: true })
        })()
        const reads = (thread.workflowReads ??= new Set())
        reads.add(read)
        void read.finally(() => reads.delete(read))
        return
      }
    }
    applyWorkflowUpdate(thread, entry, { done: settled })
  }

  /** The call's latest update folded into its run (adapter.workflowRun); `done` settles a run the call ended. */
  function applyWorkflowUpdate(thread, entry, { done }) {
    if (entry.item.status === 'declined' && entry.item.workflowRun?.status && entry.item.workflowRun.status !== 'running') {
      return entry.item.workflowRun
    }
    let run
    try {
      run = adapter.workflowRun(ctx, entry.call, entry.item.workflowRun ?? null, { time: Date.now(), done, failed: done && entry.item.status === 'failed', cancelled: Boolean(thread.prompt?.cancelled) || entry.item.status === 'interrupted' || entry.item.status === 'declined', output: blockText(entry.call.content) || (typeof entry.call.rawOutput === 'string' ? entry.call.rawOutput : '') })
    } catch (error) { log(`workflow: ${error?.message ?? error}`); return entry.item.workflowRun ?? null }
    if (!run || run === entry.item.workflowRun) return entry.item.workflowRun ?? run ?? null
    setWorkflowRun(thread, entry.item.id, run)
    if (run.status === 'running') watchWorkflows(thread)
    return run
  }

  /** While a run is active, the agent's run registry (adapter.workflowTasks) gives its phases and agents. */
  const WORKFLOW_CLOCK_JUMP_MS = 25_000
  const nativeWorkflowAntiStall = () => !['0', 'false', 'no', 'off'].includes(String(process.env.CODE_DESKTOP_WORKFLOW_ANTI_STALL ?? '').trim().toLowerCase())
  const nativeWorkflowWakeStallMs = () => {
    const raw = Number(String(process.env.CODE_DESKTOP_WORKFLOW_WAKE_GRACE_MS ?? '').trim())
    const grace = Number.isSafeInteger(raw) && raw > 0 ? raw : 90_000
    return Math.max(grace * 2, 120_000)
  }
  function noteWorkflowPowerWake(thread, at = Date.now()) {
    if (!nativeWorkflowAntiStall()) return
    const hasRunning = workflowItems(thread).some((entry) => entry.item.workflowRun?.status === 'running')
    if (!hasRunning) return
    thread.workflowWakeAt = at
    thread.workflowWakeNotified = false
    void pollWorkflows(thread)
  }
  function watchWorkflows(thread) {
    if (!isThreadActive(thread) || !adapter.workflowTasks || thread.workflowTimer) return
    thread.lastWorkflowPollAt = Date.now()
    thread.workflowTimer = setInterval(() => {
      if (!isThreadActive(thread)) {
        clearInterval(thread.workflowTimer)
        thread.workflowTimer = null
        return
      }
      const now = Date.now()
      const gap = now - (thread.lastWorkflowPollAt || now)
      thread.lastWorkflowPollAt = now
      if (gap >= WORKFLOW_CLOCK_JUMP_MS) noteWorkflowPowerWake(thread, now)
      void pollWorkflows(thread)
    }, 1400)
    thread.workflowTimer.unref?.()
    if (hostAlive(thread.host) && thread.sessionReady && !thread.workflowPolling) {
      void pollWorkflows(thread)
    }
  }

  async function pollWorkflows(thread) {
    if (thread.workflowPolling) return
    const running = workflowItems(thread).filter((entry) => entry.item.workflowRun.status === 'running')
    const alive = hostAlive(thread.host)
    if (running.length && isThreadActive(thread) && alive && !thread.sessionReady) {
      // Host is alive and still initializing session/load — keep workflowTimer armed for the next tick.
      return
    }
    const host = alive && thread.sessionReady ? thread.host : null
    if (!running.length || !host || !isThreadActive(thread)) {
      clearInterval(thread.workflowTimer)
      thread.workflowTimer = null
      // The process is gone: a run it was running ended with it.
      if (running.length && !alive && isThreadActive(thread)) {
        thread.detachedWorkflows?.clear()
        thread.agyWorkflows?.clear()
        for (const entry of running) setWorkflowRun(thread, entry.item.id, adapter.workflowInterrupted?.(entry.item.workflowRun, Date.now()) ?? entry.item.workflowRun)
      }
      return
    }
    thread.workflowPolling = true
    try {
      const tasks = await adapter.workflowTasks(ctx, host, thread.id)
      if (!isThreadActive(thread)) return
      const detachedByItemId = new Map([...(thread.detachedWorkflows?.values() ?? [])].map((wf) => [wf.itemId, wf]))
      for (const entry of running) {
        const now = Date.now()
        const latestEntry = workflowItems(thread).find((candidate) => candidate.item.id === entry.item.id)
        const current = latestEntry?.item?.workflowRun ?? null
        if (!current || current.status !== 'running') continue
        const itemStatus = latestEntry.item.status
        const detached = detachedByItemId.get(entry.item.id) ?? null
        const callId = current?.callId ?? entry.item.id
        const dbStepDone = tasks?.found instanceof Map && tasks.found.get(callId)?.status === STEP_STATUS_DONE
        let next
        if (itemStatus === 'inProgress' && dbStepDone) {
          // Foreground call still open: wait for its authoritative tool_call_update(completed/failed) before finalizing.
          next = adapter.workflowFromTask?.(current, nonFinalizingTasks(tasks, callId), { time: now, finalizeFromStep: false })
        } else if (detached && dbStepDone) {
          if (detached.stopRequested) {
            const refreshed = adapter.workflowFromTask?.(current, nonFinalizingTasks(tasks, callId), { time: now, finalizeFromStep: false }) ?? current
            next = adapter.workflowInterrupted?.(refreshed, now) ?? refreshed
          } else {
            detached.stepDoneAt ??= now
            if (now - detached.stepDoneAt < WORKFLOW_STEP_DONE_GRACE_MS) {
              // Hold briefly so tool_call_update(failed/completed) can deliver the real outcome and error summary.
              next = adapter.workflowFromTask?.(current, nonFinalizingTasks(tasks, callId), { time: now, finalizeFromStep: false })
            } else {
              next = adapter.workflowFromTask?.(current, tasks, { time: now })
            }
          }
        } else {
          next = adapter.workflowFromTask?.(current, tasks, { time: now })
        }
        if (next === undefined && itemStatus !== 'inProgress') {
          if (detached) {
            const misses = (thread.workflowMisses?.get(entry.item.id) ?? 0) + 1
            thread.workflowMisses?.set(entry.item.id, misses)
            if (misses >= 2) next = (adapter.workflowLost ?? adapter.workflowInterrupted)?.(current, now)
          } else {
            next = (adapter.workflowLost ?? adapter.workflowInterrupted)?.(current, now)
          }
        } else if (next !== undefined) {
          thread.workflowMisses?.delete(entry.item.id)
        }
        if (next && next !== current) {
          thread.workflowMisses?.delete(entry.item.id)
          thread.lastWorkflowChangeAt = now
          thread.workflowWakeAt = 0
          thread.workflowWakeNotified = false
          for (const part of next.workflowProgress ?? []) if (part.type === 'workflow_agent' && part.id) cleanupStrayWorkflowAgent(thread, part.id, { itemId: entry.item.id, runId: next.runId ?? next.id ?? null })
          if (next.status !== 'running') {
            thread.lastBackgroundEndedAt = now
            abortWorkflowPending(thread, { itemId: entry.item.id, runId: next.runId ?? next.id }, 'Workflow ended.')
            if (thread.detachedWorkflows?.size) {
              for (const [wfCallId, wf] of [...thread.detachedWorkflows.entries()]) {
                if (wf.itemId === entry.item.id) {
                  thread.detachedWorkflows.delete(wfCallId)
                  thread.agyWorkflows?.delete(wfCallId)
                }
              }
            }
            thread.agyWorkflows?.delete(entry.item.id)
          }
          setWorkflowRun(thread, entry.item.id, next)
        } else if (nativeWorkflowAntiStall() && thread.workflowWakeAt > 0 && !thread.workflowWakeNotified && now - thread.workflowWakeAt >= nativeWorkflowWakeStallMs()) {
          thread.workflowWakeNotified = true
          const msg = 'No workflow progress detected after system wake — the agent connection may have stalled during sleep.'
          const notes = Array.isArray(current.compatibilityNotes) ? current.compatibilityNotes : []
          if (!notes.includes(msg)) {
            setWorkflowRun(thread, entry.item.id, { ...current, sequence: (current.sequence ?? 0) + 1, compatibilityNotes: [...notes, msg].slice(0, 32) })
          }
          notify('warning', { threadId: thread.id, message: msg })
        }
      }
    } catch (error) {
      log(`workflow status: ${error?.message ?? error}`)
    } finally {
      thread.workflowPolling = false
    }
  }

  /** codeDesktop/workflow/stop for an agent-run workflow: the agent cancels it by id, else the turn running it stops. */
  async function stopWorkflow(thread, runId) {
    if (typeof runId !== 'string' || !runId) throw invalidParams('runId is required')
    const entry = workflowItems(thread).find((candidate) => candidate.item.workflowRun.id === runId || candidate.item.workflowRun.runId === runId)
    if (!entry) throw invalidParams('Unknown workflow run.')
    const run = entry.item.workflowRun
    if (run.status !== 'running') return { status: 'alreadyFinished' }
    abortWorkflowPending(thread, { itemId: entry.item.id, runId: run.runId ?? run.id }, 'Workflow stopped.')
    const host = hostAlive(thread.host) && thread.sessionReady ? thread.host : null
    if (host && adapter.stopWorkflow && await adapter.stopWorkflow(ctx, host, thread.id, run)) { watchWorkflows(thread); return { status: 'stopping' } }
    // A run its turn left running (detached): the prompt agy holds for it is cancelled (the turn running now, if one
    // is); its end, or the cancelled prompt's, settles the card, at the latest after the cancel grace period.
    const detached = [...(thread.detachedWorkflows?.values() ?? [])].find((workflow) => workflow.itemId === entry.item.id)
    if (detached && host) {
      detached.stopRequested = true
      if (thread.prompt || thread.agentTurn) await interrupt(thread)
      else {
        if (thread.detachedPrompt) {
          thread.detachedPrompt.cancelled = true
          thread.detachedPrompt.hostCancelSent = true
        }
        try { host.notify('session/cancel', { sessionId: thread.id }) } catch {}
      }
      setTimeout(() => { if (thread.detachedWorkflows?.has(detached.toolCallId)) void finishDetachedWorkflow(thread, detached.toolCallId, { status: 'completed', cancelled: true }) }, CANCEL_GRACE_MS).unref?.()
      return { status: 'stopping', scope: 'turn' }
    }
    // No run id to cancel by yet (the agent has not named the run): only the turn running it can stop (run.stopScope).
    if (entry.item.status === 'inProgress' && (thread.prompt || thread.agentTurn)) { await interrupt(thread); return { status: 'stopping', scope: 'turn' } }
    setWorkflowRun(thread, entry.item.id, adapter.workflowInterrupted?.(run, Date.now()) ?? run)
    return { status: 'alreadyFinished' }
  }

  /**
   * codeDesktop/workflow/pause {runId, paused} for an agent-run workflow whose agent pauses runs cooperatively
   * (adapter.pauseWorkflow, Qwen): no new agent starts while paused; the run says so (run.paused) until resumed.
   */
  async function pauseWorkflow(thread, runId, paused) {
    if (typeof runId !== 'string' || !runId) throw invalidParams('runId is required')
    if (typeof paused !== 'boolean') throw invalidParams('paused must be true or false')
    const entry = workflowItems(thread).find((candidate) => candidate.item.workflowRun.id === runId || candidate.item.workflowRun.runId === runId)
    if (!entry) throw invalidParams('Unknown workflow run.')
    const run = entry.item.workflowRun
    if (run.status !== 'running') return { status: 'alreadyFinished' }
    if (!run.runId || run.pauseControls !== true) throw new RpcError(-32000, `${adapter.name} can’t pause this workflow run.`)
    const host = hostAlive(thread.host) && thread.sessionReady ? thread.host : null
    if (!host) throw new RpcError(-32000, `${adapter.name} isn’t running this session right now.`)
    const result = await adapter.pauseWorkflow(ctx, host, thread.id, run, paused)
    const already = paused ? ['paused', 'pausing'].includes(result?.status) : result?.status === 'running'
    if (!result?.changed && !already) throw new RpcError(-32000, paused ? `${adapter.name} didn’t pause this workflow.` : `${adapter.name} didn’t resume this workflow.`)
    const next = { ...run, sequence: (run.sequence ?? 0) + 1 }
    if (paused) next.paused = true
    else delete next.paused
    setWorkflowRun(thread, entry.item.id, next)
    watchWorkflows(thread)
    return { paused }
  }

  /**
   * The arguments of a call the agent streamed without them (adapter.toolArguments: Gemini, read from its session file
   * once it recorded the call; a few short retries, then once more at the turn's end): set on the call and its item
   * (an MCP call's arguments are what its row, a review's findings, a sent file or a chapter is read from), announced
   * again and kept with the thread.
   */
  function fillToolArguments(thread, toolCallId, attempt = 0, { quiet = false } = {}) {
    if (closed || thread.closing || threads.get(thread.id) !== thread) return false
    const filled = (thread.argumentsFilled ??= new Set())
    if (filled.has(toolCallId)) return false
    let entry = thread.projector.calls.get(toolCallId)
    const turns = [...thread.projector.turns]
    if (thread.projector.current && !turns.includes(thread.projector.current)) turns.push(thread.projector.current)
    if (!entry) {
      const found = turns.flatMap((turn) => turn.items ?? []).findLast((candidate) => candidate?.id === toolCallId)
      if (!found) return false
      entry = { item: found, call: { toolCallId, item: found } }
    }
    const isCollab = entry.item?.type === 'collabAgentToolCall'
    if (entry.argumentsFilled || !entry.item || (!('arguments' in entry.item) && !isCollab)) return false
    let args
    try { args = adapter.toolArguments(ctx, thread.id, entry.call) } catch (error) { log(`tool arguments: ${error?.message ?? error}`); return false }
    if (args === undefined) return false
    if (!args) {
      if (!quiet && attempt < 5) setTimeout(() => fillToolArguments(thread, toolCallId, attempt + 1, { quiet }), 150 * (attempt + 1)).unref?.()
      return false
    }
    filled.add(toolCallId)
    entry.argumentsFilled = true
    entry.call = { ...entry.call, rawInput: args }
    let item
    if (isCollab) {
      const firstStr = (...values) => values.find((value) => typeof value === 'string' && value.trim())?.trim() ?? null
      const prompt = entry.item.prompt || firstStr(args.prompt, args.task, args.query, args.objective, args.description)
      const description = firstStr(args.description, args.agent_name, args.role, entry.item.description)
      item = { ...entry.item, ...(prompt ? { prompt } : {}), ...(description ? { description } : {}) }
    } else {
      item = { ...entry.item, arguments: args }
    }
    entry.item = item
    for (const turn of turns) {
      const index = turn.items.findIndex((candidate) => candidate?.id === item.id)
      if (index < 0) continue
      turn.items[index] = item
      if (!quiet) notify(item.status === 'inProgress' ? 'item/started' : 'item/completed', { item, threadId: thread.id, turnId: turn.id, ...(item.status === 'inProgress' ? {} : { completedAtMs: Date.now() }) })
      break
    }
    if (isCollab) {
      for (const rid of item.receiverThreadIds ?? []) {
        if (!store.has(rid)) continue
        const meta = store.get(rid)
        if (delegateOwnedByOther(meta, thread.id)) continue
        const patch = {}
        if (!meta.delegatePrompt && item.prompt) patch.delegatePrompt = item.prompt
        if (!meta.preview && item.prompt) patch.preview = String(item.prompt).slice(0, 200)
        if (!meta.agentLabel && item.description) patch.agentLabel = item.description
        if (Object.keys(patch).length) {
          store.update(rid, patch)
          if (!quiet && isThreadActive(thread)) {
            notify('codeDesktop/thread/updated', { thread: threadObject(rid, { child: thread.children.get(rid) ?? null, parent: thread, backfill: false }) })
          }
        }
      }
    }
    if (!quiet && !thread.running) thread.save()
    return true
  }

  /** Replayed history calls missing their prompt/arguments (adapter.toolArguments): filled quietly before linking. */
  function fillHistoryArguments(thread) {
    if (!adapter.toolArguments) return false
    let changed = false
    for (const turn of thread.projector.turns) {
      for (const item of [...(turn.items ?? [])]) {
        if (!item) continue
        if (('arguments' in item && !Object.keys(item.arguments ?? {}).length) || (item.type === 'collabAgentToolCall' && (!item.prompt || !item.description))) {
          if (fillToolArguments(thread, item.id, 5, { quiet: true })) changed = true
        }
      }
    }
    return changed
  }

  /** At a turn's end: every call of the turn still without its arguments is read once more. */
  function fillTurnArguments(thread) {
    if (adapter.commandOutput) for (const item of thread.projector.activeTurn?.items ?? []) if (item?.type === 'commandExecution') fillCommandOutput(thread, item.id, 4)
    if (!adapter.toolArguments) return
    for (const item of thread.projector.activeTurn?.items ?? []) {
      if (!item) continue
      if (('arguments' in item && !Object.keys(item.arguments ?? {}).length) || (item.type === 'collabAgentToolCall' && (!item.prompt || !item.description))) {
        fillToolArguments(thread, item.id, 4)
      }
    }
  }

  /**
   * A command's output and exit code the agent streams without them (adapter.commandOutput: Gemini's shell calls, read
   * from its session file once it recorded the result; a few short retries, once more at the turn's end, and for a
   * replayed history): set on the row, a non-zero exit failing it, announced again (item/completed) and kept with the
   * thread. Read from the turns, not the turn's calls (cleared when it ends), so a late read still lands.
   */
  function fillCommandOutput(thread, itemId, attempt = 0, { quiet = false, retryNotify = false } = {}) {
    if (closed || thread.closing || threads.get(thread.id) !== thread) return false
    const filled = (thread.commandsFilled ??= new Set())
    if (filled.has(itemId)) return false
    const turns = [...thread.projector.turns]
    if (thread.projector.current && !turns.includes(thread.projector.current)) turns.push(thread.projector.current)
    const turn = turns.findLast((candidate) => candidate.items.some((item) => item?.id === itemId))
    const index = turn ? turn.items.findIndex((item) => item?.id === itemId) : -1
    const item = index >= 0 ? turn.items[index] : null
    if (item?.type !== 'commandExecution' || item.status === 'inProgress' || item.status === 'declined') return false
    let found
    try { found = adapter.commandOutput(ctx, thread.id, itemId) } catch (error) { log(`command output: ${error?.message ?? error}`); return false }
    if (found === undefined) return false
    if (!found) {
      if (attempt < 5) setTimeout(() => fillCommandOutput(thread, itemId, attempt + 1, { quiet: retryNotify ? false : quiet }), 150 * (attempt + 1)).unref?.()
      return false
    }
    filled.add(itemId)
    const next = withCommandOutput(item, found)
    if (!next) return false
    turn.items[index] = next
    const entry = thread.projector.calls.get(itemId)
    if (entry?.item?.id === itemId) entry.item = next
    if (quiet) return true
    // No completedAtMs: the row keeps the time it first completed.
    notify('item/completed', { item: next, threadId: thread.id, turnId: turn.id })
    if (!thread.running) thread.save()
    return true
  }

  /** After completeTurn settles inProgress commands (e.g. turn/interrupt), backfill any partial output already in the session log. */
  function fillSettledCommandOutputs(thread, turn, completion) {
    if (!adapter.commandOutput || !turn) return
    for (const item of [...(turn.items ?? [])]) {
      if (item?.type !== 'commandExecution' || item.status === 'inProgress' || item.status === 'declined') continue
      if (thread.commandsFilled?.has(item.id)) continue
      if (!fillCommandOutput(thread, item.id, 4, { quiet: true, retryNotify: true })) continue
      const updated = turn.items.find((candidate) => candidate?.id === item.id)
      if (!updated || !Array.isArray(completion)) continue
      for (const note of completion) {
        if (note?.method === 'item/completed' && note.params?.item?.id === updated.id) note.params.item = updated
      }
    }
  }

  /**
   * A history's commands without their output (adapter.commandOutput): a replayed session (session/load sends Gemini's
   * shell rows bare), or one kept before the bridge read them. Filled in place, before the thread is shown; true if any.
   */
  function fillHistoryCommands(thread, { onlyBare = false } = {}) {
    if (!adapter.commandOutput) return false
    let changed = false
    for (const turn of thread.projector.turns) {
      for (const item of [...turn.items]) {
        if (item?.type !== 'commandExecution' || (onlyBare && (item.aggregatedOutput || item.exitCode !== 0))) continue
        if (fillCommandOutput(thread, item.id, 5, { quiet: true })) changed = true
      }
    }
    return changed
  }

  /**
   * A todo tool the agent reports no plan for (Gemini's write_todos): its list, read once the agent has
   * recorded the call (a few short retries), fills the plan panel.
   */
  function toolPlan(thread, update) {
    const call = { ...thread.projector.calls.get(update.toolCallId)?.call, ...update }
    const seq = (thread.toolPlanSeq = (thread.toolPlanSeq ?? 0) + 1)
    let attempt = 0
    const read = () => {
      if (closed || thread.closing || threads.get(thread.id) !== thread) return
      if (seq < (thread.toolPlanAppliedSeq ?? 0)) return
      let entries
      try { entries = adapter.toolPlan(ctx, thread.id, call) } catch (error) { log(`todo list: ${error?.message ?? error}`); return }
      if (entries === undefined) return
      if (!Array.isArray(entries)) {
        if (++attempt < 6 && seq >= (thread.toolPlanAppliedSeq ?? 0)) setTimeout(read, 200 * attempt).unref?.()
        return
      }
      if (seq < (thread.toolPlanAppliedSeq ?? 0)) return
      thread.toolPlanAppliedSeq = seq
      let steps = planSteps(entries)
      if (!thread.running) {
        steps = steps.map((step) => (step?.status === 'inProgress' ? { ...step, status: 'pending' } : step))
      }
      thread.projector.plan = steps
      notify('turn/plan/updated', { threadId: thread.id, turnId: thread.projector.activeTurn?.id ?? thread.projector.turns.at(-1)?.id ?? '', explanation: null, plan: thread.projector.plan })
      if (!thread.running) thread.save()
    }
    setTimeout(read, 60).unref?.()
  }

  /**
   * The agent's compaction notices (agents/*.js filterUpdate → {phase}): a /compact the agent runs in the
   * background keeps its turn open until the result; an automatic one becomes a contextCompaction item in
   * the reply instead of a stray sentence. A result reports the context left (tokensAfter).
   */
  function onCompaction(thread, event) {
    const job = thread.compaction
    if (event.phase === 'started' || event.phase === 'running') {
      if (job) job.background = true
      return
    }
    if (event.phase === 'autoStarted') {
      if (job) { job.background = true; return }
      const turn = thread.projector.activeTurn
      if (!turn || thread.autoCompaction) return
      const notes = []
      thread.projector.closeOpen(notes)
      const item = { type: 'contextCompaction', id: `compaction-${randomUUID()}` }
      thread.projector.pushItem(notes, turn, item, Date.now(), false)
      emit(notes)
      thread.autoCompaction = { item, turnId: turn.id }
      return
    }
    if (Number.isFinite(event.tokensAfter) && event.tokensAfter >= 0) {
      thread.usage.contextUsed = event.tokensAfter
      thread.publishUsage(job ? thread.projector.activeTurn?.id : undefined)
      thread.remember()
    }
    if (job && (job.background || thread.prompt)) {
      job.result = event
      job.resolve?.()
      return
    }
    if (thread.autoCompaction) {
      const { item, turnId } = thread.autoCompaction
      thread.autoCompaction = null
      if (event.phase === 'failed' || event.phase === 'cancelled' || event.phase === 'skipped') {
        const activeTurn = thread.projector.activeTurn
        if (activeTurn && activeTurn.id === turnId) {
          activeTurn.items = activeTurn.items.filter((entry) => entry.id !== item.id)
        }
        if (event.phase !== 'skipped') {
          notify('item/completed', { item: { ...item, status: event.phase === 'failed' ? 'failed' : 'interrupted' }, threadId: thread.id, turnId, completedAtMs: Date.now() })
        }
      } else {
        notify('item/completed', { item, threadId: thread.id, turnId, completedAtMs: Date.now() })
      }
    }
  }

  /** A title the agent gives the conversation (Gemini's topic): the thread's name unless the user named it. */
  function agentTitle(thread, title) {
    const text = String(title).trim().slice(0, 200)
    if (!text || thread.meta.name || thread.meta.agentTitle === text) return
    thread.remember({ agentTitle: text })
    notify('thread/name/updated', { threadId: thread.id, threadName: text })
  }

  // Sub-agents (Qwen, Kimi): child updates carry their parent tool call; each becomes a spawned thread. A call that
  // launches several (Kimi's AgentSwarm) gives each its own key and names every one as a receiver.
  // childId: the child's own session id when the agent names one (Antigravity's relayed sub-agent calls), else derived.
  function childUpdate(thread, descriptor, update) {
    const childId = descriptor?.childId
    const wasKnown = Boolean(childId && store.has(childId))
    const recorded = childId ? thread.agySubagentCalls?.get(childId) : null
    if (childId && adapter.delegateState && !thread.delegates?.has(childId) && !workflowAgentOf(thread, childId)) {
      thread.delegates ??= new Map()
      thread.delegates.set(childId, { id: childId, status: 'running', callId: descriptor.parentToolCallId ?? null, polled: true })
      const known = wasKnown ? store.get(childId) : null
      store.update(childId, {
        cwd: thread.cwd,
        parentThreadId: known?.parentThreadId ?? recorded?.parentThreadId ?? thread.id,
        rootThreadId: known?.rootThreadId ?? thread.id,
        ...(recorded?.label && !known?.agentLabel ? { agentLabel: recorded.label } : {}),
        createdAt: known?.createdAt ?? Date.now(),
        updatedAt: Date.now(),
        subagent: true,
        delegate: true,
        delegateStatus: 'running',
      })
      watchSubagents(thread)
    }
    const nextDescriptor = childId ? { ...descriptor, ...(recorded?.label && !descriptor.label ? { label: recorded.label } : {}), announce: !wasKnown } : descriptor
    emit(childFor(thread, nextDescriptor).projector.apply(update))
  }

  /** A sub-agent's live child thread (made on first use: its thread, projector and open turn, its call naming it). */
  function childFor(thread, { parentToolCallId, label, key = parentToolCallId, background = false, prompt = null, childId = null, startedAtMs = null, announce = null }) {
    let child = thread.children.get(key)
    if (!child) {
      const id = childId ?? `${thread.id}~${key.replace(/[^A-Za-z0-9._-]/g, '_')}`
      child = { id, projector: new ThreadProjector({ threadId: id, cwd: thread.cwd, classify: (call) => adapter.classify?.(call, ctxForCwd(() => thread.cwd)) ?? null, commandResult: adapter.commandResult }), label, parentToolCallId, background, createdAt: Number.isFinite(startedAtMs) ? startedAtMs : Date.now() }
      thread.children.set(key, child)
      const known = store.has(id) ? store.get(id) : null
      store.update(id, { cwd: thread.cwd, parentThreadId: known?.parentThreadId ?? thread.id, ...(label || !known?.agentLabel ? { agentLabel: label } : {}), createdAt: known?.createdAt ?? child.createdAt, subagent: true })
      if (announce === true || (announce === null && !known)) {
        notify('thread/started', { thread: threadObject(id, { child, parent: thread }) })
      }
      const opened = []
      child.projector.startTurn({ time: Number.isFinite(startedAtMs) ? startedAtMs : Date.now(), input: typeof prompt === 'string' && prompt ? [{ type: 'text', text: prompt, text_elements: [] }] : null }, opened)
      emit(opened)
      // The parent's collab item now names its receiver (in whichever turn holds it: a background one outlives its turn,
      // and its agent may start only after that turn ended, when the projector no longer holds the call).
      let entry = thread.projector.calls.get(parentToolCallId)
      let turn = entry?.item.type === 'collabAgentToolCall' ? thread.projector.turns.find((candidate) => candidate.items.some((item) => item.id === entry.item.id)) ?? thread.projector.current : null
      if (!entry) {
        turn = thread.projector.turns.findLast((candidate) => candidate.items.some((item) => item.id === parentToolCallId && item.type === 'collabAgentToolCall')) ?? null
        const item = turn?.items.find((candidate) => candidate.id === parentToolCallId)
        entry = item ? { item } : null
      }
      if (turn) {
        const receivers = [...new Set([...(entry.item.receiverThreadIds ?? []), id])]
        const prevMessage = entry.item.agentsStates?.[id]?.message ?? known?.delegateResult ?? null
        entry.item = { ...entry.item, receiverThreadIds: receivers, agentsStates: { ...entry.item.agentsStates, [id]: { status: 'running', message: prevMessage } } }
        thread.projector.replaceItem(turn, entry.item)
        const started = entry.item.status === 'inProgress'
        notify(started ? 'item/started' : 'item/completed', { item: entry.item, threadId: thread.id, turnId: turn.id, ...(started ? { startedAtMs: Date.now() } : { completedAtMs: Date.now() }) })
        // A turn already saved keeps the child it now names when the session is reopened.
        if (turn.status !== 'inProgress') { try { thread.save() } catch (error) { log(`history: ${error?.message ?? error}`) } }
      }
    }
    return child
  }

  /** Ends the child threads of a launching call (or one of them, by key); foregroundOnly leaves background ones running. */
  function finishChild(thread, parentToolCallId, failed, { key = null, foregroundOnly = false } = {}) {
    for (const [childKey, child] of thread.children) {
      if (key ? childKey !== key : child.parentToolCallId !== parentToolCallId) continue
      if (!child.projector.activeTurn || (foregroundOnly && (child.background || child.fromLog))) continue
      emit(child.projector.completeTurn({ status: failed ? 'failed' : 'completed' }))
      notify('thread/status/changed', { threadId: child.id, status: { type: 'idle' } })
      store.writeHistory(child.id, { turns: child.projector.persist() })
    }
  }

  /** Polls the agent's sub-agent logs (adapter.childLogUpdates) while a launch runs or a sub-agent has not ended. */
  function watchChildLogs(thread) {
    if (!adapter.childLogUpdates || thread.childLogTimer) return
    thread.childLogTimer = setInterval(() => drainChildLogs(thread), 300)
    thread.childLogTimer.unref?.()
  }

  function drainChildLogs(thread, closing = null) {
    let result = null
    try { result = adapter.childLogUpdates(ctx, thread, { closing }) } catch (error) { log(`sub-agent logs: ${error?.message ?? error}`) }
    const now = Date.now()
    if (result?.events?.length || thread.childLogActiveAt === undefined) thread.childLogActiveAt = now
    for (const event of result?.events ?? []) {
      if (event.update) {
        childUpdate(thread, event, event.update)
        const child = thread.children.get(event.key ?? event.parentToolCallId)
        if (child) child.fromLog = true
      } else if (event.done) finishChild(thread, event.parentToolCallId, event.failed === true, { key: event.key })
    }
    // A foreground child whose log never records its end (15 s after its call returned) ends with the call.
    for (const [key, child] of thread.children) if (child.fromLog && !child.background && child.parentDoneAt && now - child.parentDoneAt > 15000) finishChild(thread, child.parentToolCallId, false, { key })
    // Nothing left to follow, the logs silent for 10 minutes, or the process (and its sub-agents) gone: the rest ends here.
    const gone = !hostAlive(thread.host)
    if (result?.pending && !gone && now - thread.childLogActiveAt < 600000) return
    if (thread.childLogTimer) { clearInterval(thread.childLogTimer); thread.childLogTimer = null }
    thread.childLogActiveAt = undefined
    for (const [key, child] of thread.children) if (child.fromLog && child.projector.activeTurn && (gone || result?.pending)) finishChild(thread, child.parentToolCallId, false, { key })
  }

  // ------------------------------------------------------------ approvals

  /**
   * One server → client request owned by a thread (holds its waiting status; dropped on abort). detach() moves it out of
   * its turn: the same card asked again under no turn (the client expires a turn's requests when the turn completes),
   * the old request resolved, the waiter answered by the new one; a detached card no longer makes the thread active.
   */
  /** Aborts pending approvals belonging to a stopped sub-agent delegate (including its nested workflow agents). */
  function abortDelegatePending(thread, childId, why = 'Sub-agent stopped.') {
    if (!thread?.pending?.size || !childId) return
    const low = String(childId).toLowerCase()
    const owners = readNestedWorkflowOwnership(thread, { force: true })
    const ownedNested = new Set()
    for (const [aid, owner] of owners.entries()) {
      if (owner?.parentDelegateId && String(owner.parentDelegateId).toLowerCase() === low) ownedNested.add(aid)
    }
    for (const entry of [...thread.pending.values()]) {
      const ownerFromCall = typeof entry.toolCallId === 'string' && adapter.callOwner ? adapter.callOwner(entry.toolCallId, thread.id) : null
      const ownedByCall = Boolean(ownerFromCall && (ownerFromCall.toLowerCase() === low || ownedNested.has(ownerFromCall.toLowerCase())))
      const ownedByMeta = Boolean(entry.parentDelegateId && String(entry.parentDelegateId).toLowerCase() === low)
        || Boolean(entry.workflowAgentId && ownedNested.has(String(entry.workflowAgentId).toLowerCase()))
      if (entry.threadId === childId || ownedByCall || ownedByMeta) entry.abort(why)
    }
  }

  /** Aborts pending approvals belonging to a stopped or finished workflow run (including nested run_workflow agents). */
  function abortWorkflowPending(thread, { itemId = null, runId = null, agentIds = null, all = false } = {}, why = 'Workflow stopped.') {
    if (!thread?.pending?.size) return
    const items = workflowItems(thread)
    const target = items.find((entry) => (itemId && entry.item.id === itemId) || (runId && (entry.item.workflowRun?.id === runId || entry.item.workflowRun?.runId === runId)))
    const knownAgents = new Set(Array.isArray(agentIds) ? agentIds.map((id) => String(id).toLowerCase()) : [])
    for (const part of target?.item?.workflowRun?.workflowProgress ?? []) {
      if (part?.type === 'workflow_agent' && typeof part.id === 'string' && part.id) knownAgents.add(part.id.toLowerCase())
    }
    const targetItemId = itemId ?? target?.item?.id ?? null
    const targetCallId = target?.item?.workflowRun?.callId ?? targetItemId
    const nestedOwners = readNestedWorkflowOwnership(thread, { force: true })
    for (const [aid, owner] of nestedOwners.entries()) {
      if (all || (targetCallId && owner?.topCallId === targetCallId)) knownAgents.add(aid)
    }
    const targetRunIds = new Set([runId, target?.item?.workflowRun?.id, target?.item?.workflowRun?.runId].filter((v) => typeof v === 'string' && v))
    const otherRunning = items.some((entry) => entry.item.workflowRun?.status === 'running' && entry.item.id !== targetItemId)
    for (const entry of [...thread.pending.values()]) {
      const ownerFromCall = typeof entry.toolCallId === 'string' && adapter.callOwner ? adapter.callOwner(entry.toolCallId, thread.id) : null
      const ownerLow = ownerFromCall ? ownerFromCall.toLowerCase() : null
      const wfAgentLow = typeof entry.workflowAgentId === 'string' ? entry.workflowAgentId.toLowerCase() : null
      const threadLow = typeof entry.threadId === 'string' ? entry.threadId.toLowerCase() : null
      const isWf = Boolean(entry.workflow)
        || /^workflow:/.test(String(entry.toolCallId ?? ''))
        || Boolean(ownerLow && (knownAgents.has(ownerLow) || workflowAgentOf(thread, ownerFromCall)))
        || Boolean(threadLow && knownAgents.has(threadLow))
      if (!isWf) continue
      const match = all
        || (targetItemId && entry.workflowItemId === targetItemId)
        || (entry.workflowRunId && targetRunIds.has(entry.workflowRunId))
        || (wfAgentLow && knownAgents.has(wfAgentLow))
        || (ownerLow && knownAgents.has(ownerLow))
        || (threadLow && knownAgents.has(threadLow))
        || (!entry.workflowItemId && !entry.workflowRunId && !otherRunning)
      if (match) entry.abort(why)
    }
  }

  async function clientRequest(thread, method, params, flag, toolCallId, meta = null) {
    let requestThreadId = typeof params?.threadId === 'string' && params.threadId ? params.threadId : thread.id
    let currentParams = params
    let request = transport.request(method, currentParams)
    let settled = false
    let wake = null
    const entry = {
      flag, toolCallId, turnId: typeof params?.turnId === 'string' ? params.turnId : null, threadId: requestThreadId, detached: false,
      host: thread.host ?? null,
      rootTurnId: thread.projector.activeTurn?.id ?? thread.prompt?.turnId ?? null,
      workflow: Boolean(meta?.workflow),
      workflowAgentId: meta?.workflowAgentId ?? null,
      workflowItemId: meta?.workflowItemId ?? null,
      workflowRunId: meta?.workflowRunId ?? null,
      parentDelegateId: meta?.parentDelegateId ?? null,
      abort: (why = 'cancelled') => {
        if (settled) return
        settled = true
        transport.abandon(request.id, why)
        notify('serverRequest/resolved', { threadId: requestThreadId, requestId: request.id })
        try { meta?.onAbort?.(why) } catch {}
      },
      detach: () => {
        if (settled || entry.detached) return
        const old = request
        entry.detached = true
        thread.pending.delete(old.id)
        currentParams = { ...currentParams, turnId: '' }
        request = transport.request(method, currentParams)
        thread.pending.set(request.id, entry)
        transport.abandon(old.id, 'moved')
        notify('serverRequest/resolved', { threadId: requestThreadId, requestId: old.id })
        wake?.()
      },
      retarget: (newThreadId, extraMeta = {}) => {
        if (settled || !newThreadId || newThreadId === requestThreadId) return
        const old = request
        const prevThreadId = requestThreadId
        requestThreadId = newThreadId
        entry.threadId = newThreadId
        if (extraMeta && typeof extraMeta === 'object') Object.assign(entry, extraMeta)
        currentParams = { ...currentParams, threadId: newThreadId }
        thread.pending.delete(old.id)
        request = transport.request(method, currentParams)
        thread.pending.set(request.id, entry)
        transport.abandon(old.id, 'moved')
        notify('serverRequest/resolved', { threadId: prevThreadId, requestId: old.id })
        wake?.()
      },
    }
    clearHostIdleTimer(thread)
    thread.pending.set(request.id, entry)
    thread.publishStatus()
    try {
      for (;;) {
        const current = request
        const moved = new Promise((resolve) => { wake = () => resolve(null) })
        const outcome = await Promise.race([current.promise.then((value) => ({ value }), (error) => ({ error })), moved])
        if (current !== request) continue
        if (outcome?.error) throw outcome.error
        settled = true
        return outcome?.value
      }
    } finally {
      thread.pending.delete(request.id)
      thread.publishStatus()
      if (!thread.pending.size && !thread.running && isThreadActive(thread)) scheduleHostIdle(thread)
    }
  }

  /**
   * Detects synthetic permission requests that have no tool_call/tool_call_update lifecycle (adapter.ephemeralPermission,
   * or Gemini CLI 0.64.0's `resolve-prompt-*` outside-workspace attachment read prompts), extracting real paths so they
   * cannot bypass approval or leave a ghost inProgress row in the transcript.
   */
  function ephemeralPermissionOf(call, cwd) {
    let own = null
    try { own = adapter.ephemeralPermission?.(call, { ctx, cwd }) ?? null } catch {}
    const id = String(call?.toolCallId ?? '')
    const isResolvePrompt = id.startsWith('resolve-prompt-')
    if (!own && !isResolvePrompt) return null
    let resolved = null
    if (isResolvePrompt) {
      const title = String(call?.title ?? '')
      const contentText = blockText(call?.content)
      const rawPath = /^Allow access to absolute path:\s*(.+)$/i.exec(title)?.[1]?.trim()
        || /outside your workspace:\s*(.+)$/im.exec(contentText)?.[1]?.trim()
        || /^resolve-prompt-(.+)-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.exec(id)?.[1]?.trim()
        || null
      resolved = rawPath ? (path.isAbsolute(rawPath) ? rawPath : path.resolve(cwd ?? '/', rawPath)) : null
    }
    const base = isResolvePrompt
      ? {
          ephemeral: true,
          paths: resolved ? [resolved] : [],
          askOutsideRoots: true,
          reason: resolved ? `Read attached file outside workspace: ${resolved}` : 'Read an attached file outside the workspace.',
        }
      : { ephemeral: true }
    return own && typeof own === 'object' ? { ...base, ...own, ephemeral: true } : base
  }

  async function onPermission(thread, params) {
    // An approval for a turn the agent started on its own: that turn is opened first (its log already has it).
    if (adapter.agentTurnLog && !thread.prompt && !thread.agentTurn) pollAgentTurns(thread)
    let toolCall = params?.toolCall ?? {}
    const options = params?.options ?? []
    const notes = []
    // MiniMax asks under its own request id: the running call with the same tool and arguments is the one.
    if (toolCall.toolCallId && !thread.projector.calls.has(toolCall.toolCallId) && toolCall.rawInput) {
      const same = [...thread.projector.calls.values()].reverse().find((entry) => entry.item.status === 'inProgress' && (entry.call.name ?? entry.call.title) === (toolCall.name ?? toolCall.title) && JSON.stringify(entry.call.rawInput) === JSON.stringify(toolCall.rawInput))
      if (same) toolCall = { ...toolCall, toolCallId: same.call.toolCallId }
    }
    // A sub-agent's call the main stream never showed (Kimi: only the tool's name, no arguments): its call, from the
    // sub-agent's own records, is what the card shows, the agent's guard checks and the mode decides on, and the card
    // belongs to the child thread's item (not a bare row in the parent). Unknown arguments are never approved silently.
    let child = null
    let subagentAction = null
    let unresolved = false
    if (adapter.subagentApproval && toolCall.toolCallId && !thread.projector.calls.has(toolCall.toolCallId) && !toolCall.rawInput) {
      if (adapter.childLogUpdates) drainChildLogs(thread)
      let found = null
      try { found = await adapter.subagentApproval(ctx, thread, toolCall, { drain: adapter.childLogUpdates ? () => drainChildLogs(thread) : null }) } catch (error) { log(`sub-agent approval: ${error?.message ?? error}`) }
      if (found?.call) {
        subagentAction = found.action || null
        if (found.child) {
          childUpdate(thread, found.child, { sessionUpdate: 'tool_call', ...found.call, status: 'pending' })
          child = thread.children.get(found.child.key) ?? null
          if (child) child.fromLog = true
        }
        toolCall = child ? { ...found.call, ...(toolCall._meta ? { _meta: toolCall._meta } : {}) } : { ...toolCall, ...found.call }
      } else unresolved = true
    }
    // A sub-agent's call the agent relays on this session (adapter.callOwner: Antigravity's "<its conversation id>:<call id>",
    // asked about before it runs): its card and its row belong to the sub-agent's thread, never to this one's turn.
    const relayedTo = !child && toolCall.toolCallId && adapter.callOwner ? adapter.callOwner(String(toolCall.toolCallId), thread.id) : null
    if (relayedTo && thread.delegates?.get(relayedTo)?.stopped) return selected(optionFor(options, 'reject_once', 'reject_always'))
    // A workflow agent's call: asked about as a workflow approval (its card, no row in any turn), like Qwen's below.
    const workflowRelay = Boolean(relayedTo && workflowAgentOf(thread, relayedTo, { fresh: true }))
    if (workflowRelay && relayedTo) cleanupStrayWorkflowAgent(thread, relayedTo)
    if (relayedTo && !workflowRelay) {
      if (!thread.children.get(relayedTo)?.projector.calls.has(toolCall.toolCallId)) {
        const recorded = thread.agySubagentCalls?.get(relayedTo)
        childUpdate(thread, { key: relayedTo, childId: relayedTo, parentToolCallId: thread.delegates?.get(relayedTo)?.callId ?? recorded?.callId ?? null, label: recorded?.label ?? null, background: true }, { ...toolCall, sessionUpdate: 'tool_call', status: 'pending' })
      }
      delegateActive(thread, relayedTo)
      child = thread.children.get(relayedTo) ?? null
    }
    const projector = child?.projector ?? thread.projector
    const known = projector.calls.get(toolCall.toolCallId)
    // The title the call showed before the request (Kimi titles a call by what it does; its request names the tool).
    const shownTitle = subagentAction ?? known?.call?.title ?? null
    const call = { ...known?.call, ...Object.fromEntries(Object.entries(toolCall).filter(([, value]) => value !== undefined && value !== null)) }
    // Kimi streams the arguments as JSON text before it sends rawInput (after the permission answer).
    if (!call.rawInput) {
      for (const source of [known?.call?.content, toolCall.content]) {
        try {
          const parsed = JSON.parse(blockText(source))
          if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) { call.rawInput = parsed; break }
        } catch {}
      }
    }
    const kind = call.kind ?? 'other'
    // Questions and plan reviews reach the user whatever the mode.
    const questions = adapter.questions?.(params)
    if (questions) return askQuestions(thread, params, questions)
    const plan = adapter.planExit?.(params, { ctx, thread }) ?? genericPlanExit(params, call)
    if (plan) {
      if (thread.permission.mode === 'readOnly') {
        emit(projector.declineCall(call.toolCallId))
        return plan.rejectOption ? { outcome: { outcome: 'selected', optionId: plan.rejectOption } } : selected(optionFor(options, 'reject_once', 'reject_always'))
      }
      return reviewPlan(thread, params, plan, call)
    }
    // The agent switching itself into plan mode (Kimi's EnterPlanMode, Gemini's enter_plan_mode): read-only, so it is
    // allowed, but the session follows it into Plan (agentEnteredPlan) so the app's picker shows it and leaving it later
    // goes through the plan card, instead of the agent staying in plan mode behind an 'Auto' picker.
    if (entersPlanMode(call)) {
      // readOnly: nobody could review the plan it would end with, so it keeps working in the mode it has.
      if (thread.permission.mode === 'readOnly') {
        emit(projector.declineCall(call.toolCallId))
        return selected(optionFor(options, 'reject_once', 'reject_always'))
      }
      if (!isReadOnlyMode(thread.permission.mode)) agentEnteredPlan(thread)
      return selected(optionFor(options, 'allow_once', 'allow_always'))
    }
    // An agent inside a running workflow asks (Qwen: _meta.workflowApproval, toolCallId workflow:<session>:<run>:<id>),
    // or a synthetic lifecycle-less permission request (Gemini resolve-prompt-*): shown in a card, never as a ghost row.
    const ephemeral = ephemeralPermissionOf(call, thread.cwd)
    if (ephemeral?.paths?.length && !(call.locations?.length)) {
      call.locations = ephemeral.paths.map((file) => ({ path: file }))
    }
    const fromWorkflow = workflowRelay || toolCall?._meta?.workflowApproval === true || /^workflow:/.test(String(toolCall?.toolCallId ?? ''))
    if (thread.detachedPrompt?.suppressedAfterCancel && !child && !relayedTo && !fromWorkflow) {
      return { outcome: { outcome: 'cancelled' } }
    }
    const detached = (fromWorkflow || Boolean(ephemeral)) && !projector.calls.has(call.toolCallId)
    // A request outside any turn (the agent working on its own: MiniMax's background-task follow-up) opens an agent turn
    // that closes once the agent goes quiet, or that the agent's log adopts (agentTurnLog): never a turn left open.
    if (!detached && !child && !thread.prompt && !thread.agentTurn && !thread.projector.activeTurn && startAgentTurn(thread, { idleClose: true })) {
      thread.agentTurn.adopt = Boolean(adapter.agentTurnLog)
      armAgentTurnClose(thread, false)
    }
    const item = detached ? projector.detachedItem(call) : projector.itemForPermission(call, notes)
    emit(notes)
    // OpenClaude Desktop's own tools need no card here: the app asks the user itself where it matters (as for Codex).
    if (appTools && item?.type === 'mcpToolCall' && item.server === appTools.name) return selected(optionFor(options, 'allow_once', 'allow_always'))
    const paths = pathsOf(call, thread.cwd)
    const roots = [thread.cwd, ...(thread.permission.writableRoots ?? [])]
    // No standing grant is offered or honoured in a read-only mode (decide ignores one there too).
    // No standing grant where the agent's policy removes 'always allow' (Gemini's disableAlwaysAllow / secure mode).
    let noGrants = false
    try { noGrants = adapter.policy?.(ctx)?.disableAlwaysAllow === true } catch {}
    // What the agent itself would still ask about in its own closest mode (Kimi's user 'ask' rules, dangerous-command
    // guard, sensitive files, .git): never approved silently outside Bypass. `always` (the dangerous-command guard)
    // also ignores and offers no session grant, as the agent asks about it every time.
    let mustAsk = null
    // adapter.mustAskInBypass: an agent rule that asks even in the agent's own YOLO (Gemini's user / admin ask_user policies)
    // is asked about in Bypass too.
    if (adapter.mustAsk && (thread.permission.mode !== 'bypass' || adapter.mustAskInBypass)) {
      try { mustAsk = adapter.mustAsk(ctx, { call, tool: String(toolCall.title ?? call.title ?? ''), title: shownTitle, paths, cwd: thread.cwd, mode: thread.permission.mode }) ?? null } catch (error) { log(`must ask: ${error?.message ?? error}`) }
    }
    if (!mustAsk && ephemeral?.askOutsideRoots && thread.permission.mode !== 'bypass' && (!paths.length || !insideRoots(paths, roots))) {
      mustAsk = { reason: ephemeral.reason || 'Access to read a file outside the workspace.', ...(ephemeral.always ? { always: true } : {}) }
    }
    const execCommand = kind === 'execute'
      ? String(call.rawInput?.CommandLine ?? call.rawInput?.command ?? call.rawInput?.cmd ?? call.args?.CommandLine ?? call.args?.command ?? item?.command ?? call.title ?? '').trim()
      : ''
    const sudoExec = kind === 'execute' && isSudoCommand(execCommand)
    let sudoReview = null
    if (sudoExec) {
      if (thread.permission.mode !== 'bypass') {
        mustAsk = {
          reason: 'Running a sudo command requires your confirmation in Auto and other non-Bypass modes. For commands needing your saved password, use run_sudo.',
          always: true,
        }
      } else if (adapter?.id === 'antigravity') {
        const review = await reviewSudoCommand({
          threadId: thread.id,
          command: execCommand,
          cwd: item?.cwd ?? thread.cwd,
          reason: shownTitle ?? '',
          thread,
        })
        if (review.cancelled || closed || thread.closing || thread.deleted) return { outcome: { outcome: 'cancelled' } }
        if (!review.approved) {
          sudoReview = { rejected: true, reason: review.reason }
          mustAsk = {
            reason: `Automated security review did not approve this sudo command: ${review.reason}`,
            always: true,
          }
        }
      }
    }
    // adapter.approvalTool: a call the app has its own card for (a workflow launch: "Run a dynamic workflow?" with its
    // name, description and phases), read from codeDesktop.agentTool instead of a raw command line.
    let agentTool = null
    try { agentTool = adapter.approvalTool?.(call) ?? null } catch (error) { log(`approval card: ${error?.message ?? error}`) }
    // A workflow launch asks every time while the setting is on, Auto and Bypass included (the app answers it itself in an
    // Ultracode session). One started inside an approved run is part of that run.
    const workflowLaunch = agentTool?.kind === 'workflow' && !fromWorkflow
    if (workflowLaunch && thread.askBeforeWorkflow === true) mustAsk = { ...mustAsk, always: true }
    const offer = isReadOnlyMode(thread.permission.mode) || noGrants || mustAsk?.always ? { key: null, grantable: false } : thread.grants.offer(call, { cwd: thread.cwd, roots })
    const granted = offer.key !== null && thread.grants.keys.has(offer.key)
    let verdict = decide({ mode: thread.permission.mode, kind, paths, roots, sandboxed: thread.sandboxed, granted })
    if (verdict === 'allow' && mustAsk && !granted) verdict = 'ask'
    // A sub-agent's call whose arguments could not be told: asked about outside Bypass, never run blind.
    if (verdict === 'allow' && unresolved && thread.permission.mode !== 'bypass') verdict = 'ask'
    // readOnly: nobody can answer a card (the agent's own asks included), so it is refused.
    if (verdict === 'ask' && thread.permission.mode === 'readOnly') verdict = 'deny'
    const approvePath = (file) => {
      const target = realPath(file)
      thread.approvedPaths.set(target, (thread.approvedPaths.get(target) ?? 0) + 1)
    }
    if (verdict === 'allow') {
      if (thread.permission.mode !== 'bypass' && (kind === 'edit' || kind === 'delete' || kind === 'move')) for (const file of paths) approvePath(file)
      return selected(optionFor(options, 'allow_once', 'allow_always'))
    }
    const declinePermissionCall = (toolCallId) => {
      const hadWorkflow = projector === thread.projector && Boolean(projector.calls.get(toolCallId)?.item?.workflowRun)
      emit(projector.declineCall(toolCallId))
      if (hadWorkflow) {
        thread.agyWorkflows?.delete(toolCallId)
        thread.detachedWorkflows?.delete(toolCallId)
        const settledItem = projector.calls.get(toolCallId)?.item
        if (settledItem?.workflowRun) {
          abortWorkflowPending(thread, { itemId: settledItem.id, runId: settledItem.workflowRun.runId ?? settledItem.workflowRun.id ?? null }, 'Workflow declined.')
        }
      }
    }
    if (verdict === 'deny') {
      declinePermissionCall(call.toolCallId)
      return selected(optionFor(options, 'reject_once', 'reject_always'))
    }
    const owner = child ?? thread
    const turnId = projector.activeTurn?.id ?? thread.projector.activeTurn?.id ?? ''
    const reason = mustAsk?.reason ? mustAsk.reason : fromWorkflow ? 'An agent in a running workflow asks to run this.' : thread.permission.mode === 'ask' ? 'Ask permissions mode is on.' : paths.length && !insideRoots(paths, roots) ? 'This changes files outside the session folders.' : `${adapter.name} asks to run this.`
    let method, request
    if (item?.type === 'fileChange') {
      method = 'item/fileChange/requestApproval'
      request = { threadId: owner.id, turnId, itemId: item.id, startedAtMs: Date.now(), reason, grantRoot: null, sessionGrantable: offer.grantable, ...(detached ? { changes: item.changes } : {}) }
    } else {
      const command = item?.type === 'commandExecution' ? item.command : agentTool ? String(call.title ?? agentTool.name ?? 'workflow') : `${call.title ?? item?.tool ?? 'tool'}${call.rawInput ? ` ${JSON.stringify(call.rawInput).slice(0, 400)}` : ''}`
      const codeDesktop = {
        ...(agentTool ? { agentTool, ...(workflowLaunch && child ? { rootThreadId: thread.id } : {}) } : {}),
        ...(sudoExec ? { sudoCommand: true } : {}),
        ...(sudoReview ? { sudoReview } : {}),
      }
      method = 'item/commandExecution/requestApproval'
      request = { kind: 'command', threadId: owner.id, turnId, itemId: item?.id ?? call.toolCallId, startedAtMs: Date.now(), approvalId: null, environmentId: null, reason, command, cwd: item?.cwd ?? thread.cwd, commandActions: item?.commandActions ?? [{ type: 'unknown', command }], sessionGrantable: offer.grantable,
        ...(Object.keys(codeDesktop).length > 0 ? { codeDesktop } : {}) }
    }
    const epoch = thread.grantEpoch
    let pendingMeta = null
    if (fromWorkflow) {
      const wfRunFromId = /^workflow:[^:]+:([^:]+):/.exec(String(call.toolCallId ?? ''))?.[1] ?? null
      const wfRunMeta = typeof toolCall?._meta?.workflowRunId === 'string' && toolCall._meta.workflowRunId ? toolCall._meta.workflowRunId : wfRunFromId
      const wfRuns = workflowItems(thread)
      const nestedOwner = workflowRelay && relayedTo ? workflowAgentOwnerOf(thread, relayedTo, { fresh: true }) : null
      const matchedWf = (nestedOwner?.topCallId
        ? wfRuns.find((entry) => entry.item.workflowRun?.callId === nestedOwner.topCallId || entry.item.id === nestedOwner.topCallId)
        : null)
        ?? (workflowRelay && relayedTo
          ? wfRuns.find((entry) => entry.item.workflowRun?.workflowProgress?.some((part) => part.type === 'workflow_agent' && part.id === relayedTo))
          : null)
        ?? (wfRunMeta ? wfRuns.find((entry) => entry.item.workflowRun?.runId === wfRunMeta || entry.item.workflowRun?.id === wfRunMeta) : null)
        ?? (() => { const running = wfRuns.filter((entry) => entry.item.workflowRun?.status === 'running'); return running.length === 1 ? running[0] : null })()
      pendingMeta = {
        workflow: true,
        workflowAgentId: workflowRelay ? relayedTo : null,
        workflowItemId: matchedWf?.item?.id ?? null,
        workflowRunId: wfRunMeta ?? matchedWf?.item?.workflowRun?.runId ?? matchedWf?.item?.workflowRun?.id ?? null,
        parentDelegateId: nestedOwner?.parentDelegateId ?? null,
      }
    }
    let result
    try {
      result = await clientRequest(thread, method, request, 'waitingOnApproval', call.toolCallId, pendingMeta)
    } catch {
      return { outcome: { outcome: 'cancelled' } }
    }
    const answer = outcomeForDecision(result?.decision, options)
    // A grant counts only where the card offered one, and only if the mode did not change while it was open.
    if (answer.grant && offer.grantable && offer.key !== null && thread.grantEpoch === epoch && !isReadOnlyMode(thread.permission.mode)) thread.grants.keys.add(offer.key)
    if (answer.allowed && thread.grantEpoch === epoch && !isReadOnlyMode(thread.permission.mode) && (kind === 'edit' || kind === 'delete' || kind === 'move')) for (const file of paths) approvePath(file)
    if (!answer.allowed) declinePermissionCall(call.toolCallId)
    if (answer.interrupt) queueMicrotask(() => interrupt(thread))
    return answer.outcome
  }

  /**
   * ACP elicitation/create (form mode: MiniMax's questionnaires, its plan review included) → Codex
   * item/tool/requestUserInput. A pending plan (plan_update) turns it into the plan card.
   */
  async function onElicitation(thread, params) {
    if (thread.permission.mode === 'readOnly') return { action: 'decline' }
    if (adapter.agentTurnLog && !thread.prompt && !thread.agentTurn) pollAgentTurns(thread)
    const schema = params?.requestedSchema ?? {}
    const properties = Object.entries(schema.properties ?? {})
    const optionsOf = (prop) => (prop?.oneOf ?? prop?.items?.anyOf ?? prop?.items?.oneOf ?? (Array.isArray(prop?.items?.enum) ? prop.items.enum.map((value) => ({ const: value, title: String(value) })) : null) ?? (Array.isArray(prop?.enum) ? prop.enum.map((value) => ({ const: value, title: String(value) })) : []))
      .map((option) => ({ value: option.const ?? option.title, label: String(option.title ?? option.const), description: typeof option.description === 'string' ? option.description : '' }))
    // Pair each choice field with its free-form "Other" partner so the UI shows one inline Other row instead of an
    // extra question page. MiniMax / claude-acp title the partner "<question> — Other"; Antigravity (`agy acp`
    // ask_question) sends `q<n>_other` with title "Other" and description "Optional free-form answer to: <question>".
    const propByKey = new Map(properties)
    const otherFor = new Map() // primary field key → free-form partner key
    const otherKeys = new Set()
    for (const [key, prop] of properties) {
      if ((prop?.type && prop.type !== 'string') || optionsOf(prop).length) continue
      const title = String(prop?.title ?? '').trim()
      const description = String(prop?.description ?? '').trim()
      const keyMatch = /^(.+?)__?other$/i.exec(key)
      const titledOther = / — Other$/.test(title)
      const descTarget = /^Optional free-form answer to:\s*(.+)$/i.exec(description)?.[1]
        ?? /^Optional free-form answer to:\s*(.+)$/i.exec(title)?.[1]
        ?? null
      let primaryKey = null
      if (keyMatch && propByKey.has(keyMatch[1]) && !otherFor.has(keyMatch[1]) && optionsOf(propByKey.get(keyMatch[1])).length > 0
        && (titledOther || /^Other$/i.test(title) || descTarget !== null)) {
        primaryKey = keyMatch[1]
      } else if (titledOther || descTarget !== null) {
        const target = (titledOther ? title.replace(/ — Other$/, '') : descTarget).trim()
        const match = properties.find(([pKey, pProp]) => pKey !== key && !otherFor.has(pKey) && !otherKeys.has(pKey) && String(pProp?.title ?? '').trim() === target)
        if (match) primaryKey = match[0]
      }
      if (primaryKey !== null) {
        otherFor.set(primaryKey, key)
        otherKeys.add(key)
      }
    }
    const fields = properties.filter(([key]) => !otherKeys.has(key))
    // MiniMax asks after its turn ended: the card belongs to the last turn (no new turn is opened).
    const turn = thread.projector.activeTurn ?? thread.projector.turns.at(-1) ?? thread.projector.ensureTurn([], Date.now())
    const plan = thread.pendingPlan
    if (plan && fields.length === 1) {
      const [key, prop] = fields[0]
      const options = optionsOf(prop)
      const approve = options.find((option) => /approve|accept|yes|implement|proceed|execute|start/i.test(option.label)) ?? options[0]
      const keep = options.find((option) => option !== approve && /revise|keep|no|continue planning|reject|change/i.test(option.label))
      let response
      try {
        response = await clientRequest(thread, 'item/tool/requestUserInput', {
          threadId: thread.id, turnId: turn.id, itemId: plan.itemId, isBlocking: true, autoResolutionMs: null,
          questions: [{ id: PLAN_REVIEW, header: 'Plan', question: 'Approve this plan?', isOther: true, isSecret: false, options: [{ label: 'Approve', description: approve?.label ?? '' }, { label: 'Keep planning', description: keep?.label ?? '' }], multiSelect: false }],
        }, 'waitingOnUserInput', plan.itemId)
      } catch {
        return { action: 'cancel' }
      }
      thread.pendingPlan = null
      const values = response?.answers?.[PLAN_REVIEW]?.answers ?? []
      if (values.length === 1 && values[0] === 'Approve' && approve) {
        leavePlanMode(thread, response)
        return { action: 'accept', content: { [key]: prop?.type === 'array' ? [approve.value] : approve.value } }
      }
      const feedback = values.filter((value) => value !== 'Keep planning').join('\n').trim()
      if (keep) return { action: 'accept', content: { [key]: prop?.type === 'array' ? [keep.value] : keep.value, ...(feedback && otherFor.get(key) ? { [otherFor.get(key)]: feedback } : {}) } }
      return { action: 'decline' }
    }
    // Standard ACP elicitation forms with typed primitives (boolean/number/integer), empty confirmation schemas, or
    // URL mode forward directly to Codex's native mcpServer/elicitation/request so types & confirm dialogs stay intact.
    const isUrl = params?.mode === 'url'
    const hasTypedField = fields.some(([, prop]) => prop?.type === 'boolean' || prop?.type === 'number' || prop?.type === 'integer')
    const isMessageConfirm = fields.length === 0
    if (isUrl || isMessageConfirm || (hasTypedField && otherFor.size === 0)) {
      const askedBy = typeof params?.toolCallId === 'string' ? thread.projector.calls.get(params.toolCallId)?.item?.id : null
      const reqParams = {
        threadId: thread.id,
        turnId: turn.id,
        ...(askedBy ? { itemId: askedBy } : {}),
        serverName: typeof params?.serverName === 'string' && params.serverName ? params.serverName : adapter?.name ?? 'Agent',
        mode: isUrl ? 'url' : 'form',
        message: typeof params?.message === 'string' ? params.message : '',
        ...(isUrl
          ? { ...(typeof params?.url === 'string' ? { url: params.url } : {}), ...(typeof params?.elicitationId === 'string' ? { elicitationId: params.elicitationId } : {}) }
          : { requestedSchema: { type: 'object', ...schema, properties: isRecord(schema.properties) ? schema.properties : {} } }),
        ...(isRecord(params?._meta) ? { _meta: params._meta } : {}),
      }
      let response
      try {
        response = await clientRequest(thread, 'mcpServer/elicitation/request', reqParams, 'waitingOnUserInput', params?.toolCallId ?? null)
      } catch {
        return { action: 'cancel' }
      }
      if (response?.action === 'accept') {
        if (isUrl) return { action: 'accept' }
        return { action: 'accept', content: isRecord(response.content) ? response.content : {} }
      }
      return { action: response?.action === 'cancel' ? 'cancel' : 'decline' }
    }
    // A questionnaire (Kimi's AskUserQuestion, MiniMax's ask_user): every field is one question. Kimi titles a
    // field by its header and puts the question texts, one per line, in the message.
    const lines = String(params?.message ?? '').split('\n').map((line) => line.trim()).filter(Boolean)
    // MiniMax's ask_user (mcode tui/acp/interactions.ts questionnaireElicitation): each field's title is the whole
    // question, its description supporting text, and the message only the questionnaire's title (or the fixed 'MiniMax
    // Code needs your input'). Told by the adapter, or by every option field having its '<question> — Other' partner.
    const optionFields = fields.filter(([, prop]) => optionsOf(prop).length)
    const titled = adapter.elicitationTitles === true || (optionFields.length > 0 && optionFields.every(([key]) => otherFor.has(key)))
    const formTitle = titled && lines.length && !/^The agent has (?:a|\d+) questions?\.?$/i.test(lines.join(' ')) ? lines.join(' ') : ''
    const perLine = !titled && lines.length === fields.length && fields.length > 1
    const questions = fields.map(([key, prop], index) => {
      const title = String(prop?.title ?? '').trim()
      const description = String(prop?.description ?? '').trim()
      const text = titled
        ? [title || description || key, title && description && description !== title ? description : ''].filter(Boolean).join('\n\n')
        : (perLine ? lines[index] : fields.length === 1 && lines.length ? lines.join('\n') : '') || description || title || key
      const options = optionsOf(prop)
      // The header is a short label: the questionnaire's title on its first question (never the question cut short).
      const header = titled ? (index === 0 && formTitle && formTitle !== title ? formTitle.slice(0, 60) : '') : title && title !== text ? title.slice(0, 60) : ''
      return {
        id: key, header, question: text,
        // Free text only where the form takes it: a text field, or an option field with its own "Other" field.
        isOther: prop?.type !== 'boolean' && (!options.length || otherFor.has(key)), isSecret: false,
        options: options.map((option) => ({ label: option.label, description: option.description })), multiSelect: prop?.type === 'array',
      }
    })
    // The card belongs to the tool call that asked (Kimi names it), else a fresh item.
    const askedBy = typeof params?.toolCallId === 'string' ? thread.projector.calls.get(params.toolCallId)?.item?.id : null
    let response
    try {
      response = await clientRequest(thread, 'item/tool/requestUserInput', {
        threadId: thread.id, turnId: turn.id, itemId: askedBy ?? `elicitation-${randomUUID()}`, isBlocking: true, autoResolutionMs: null,
        questions: questions.map((question) => ({ ...question, options: question.options.length ? question.options : null })),
      }, 'waitingOnUserInput', params?.toolCallId ?? null)
    } catch {
      return { action: 'cancel' }
    }
    const content = {}
    for (const [key, prop] of fields) {
      const values = (response?.answers?.[key]?.answers ?? []).filter((value) => typeof value === 'string')
      const options = optionsOf(prop)
      const picked = values.map((value) => options.find((option) => option.label === value)?.value).filter((value) => value !== undefined)
      const other = values.filter((value) => !options.some((option) => option.label === value)).join('\n').trim()
      if (prop?.type === 'array') { if (picked.length) content[key] = picked }
      else if (picked.length) content[key] = picked[0]
      else if (other && !options.length) {
        if (prop?.type === 'boolean') content[key] = /^(?:true|yes|1)$/i.test(other)
        else if (prop?.type === 'integer') { const n = Number.parseInt(other, 10); if (Number.isInteger(n)) content[key] = n }
        else if (prop?.type === 'number') { const n = Number(other); if (Number.isFinite(n)) content[key] = n }
        else content[key] = other
      }
      if (other && options.length && otherFor.get(key)) content[otherFor.get(key)] = other
    }
    return Object.keys(content).length ? { action: 'accept', content } : { action: 'decline' }
  }

  /**
   * An exit-plan-mode permission request. Kimi offers one allow option per approach its plan names
   * (plan_opt_<i>, ExitPlanMode's `options` with their descriptions in rawInput) plus plan_revise and
   * plan_reject_and_exit: every approach is kept, so the user picks the one to implement.
   */
  function genericPlanExit(params, merged = null) {
    // The arguments may only be known from the call's streamed JSON (Kimi sends rawInput after the answer): `merged`.
    const call = { ...params?.toolCall, ...(merged?.rawInput ? { rawInput: merged.rawInput } : {}) }
    const options = params?.options ?? []
    const ids = options.map((option) => option.optionId)
    const name = String(call._meta?.toolName ?? call.name ?? call.title ?? '')
    if (call.kind === 'switch_mode' || /exit_?plan_?mode|ExitPlanMode/i.test(name) || ids.includes('plan_approve') || ids.some((id) => /^plan_opt_/.test(id))) {
      const described = Array.isArray(call.rawInput?.options) ? call.rawInput.options : []
      const approaches = options.flatMap((option) => {
        const index = /^plan_opt_(\d+)$/.exec(String(option.optionId ?? ''))?.[1]
        if (index === undefined) return []
        const source = described[Number(index)]
        const label = String(option.name ?? source?.label ?? `Approach ${Number(index) + 1}`).trim()
        const description = typeof source?.description === 'string' ? source.description.trim() : ''
        return label ? [{ optionId: option.optionId, label, description }] : []
      })
      const approve = ids.includes('plan_approve') ? 'plan_approve' : approaches[0]?.optionId ?? optionFor(options, 'allow_once', 'allow_always')?.optionId
      const reject = ids.includes('plan_revise') ? 'plan_revise' : optionFor(options, 'reject_once', 'reject_always')?.optionId
      return {
        plan: typeof call.rawInput?.plan === 'string' ? call.rawInput.plan : null, approveOption: approve, rejectOption: reject,
        exitOption: ids.includes('plan_reject_and_exit') ? 'plan_reject_and_exit' : null,
        approaches: approaches.length >= 2 ? approaches : [],
      }
    }
    return null
  }

  /** The agent's goal (adapter filterUpdate goal): Codex's thread/goal/updated, or thread/goal/cleared for none. */
  function applyGoal(thread, goal) {
    const had = Boolean(thread.goal)
    thread.goal = goal ? { ...goal, threadId: thread.id } : null
    if (thread.goal) notify('thread/goal/updated', { threadId: thread.id, turnId: thread.projector.activeTurn?.id ?? null, goal: thread.goal })
    else if (had) notify('thread/goal/cleared', { threadId: thread.id })
  }

  /** A tool call that puts the agent into its plan mode. */
  function entersPlanMode(call) {
    if (!adapter.modeIds?.plan) return false
    return [call?.name, call?.title, call?._meta?.toolName, String(call?.toolCallId ?? '').split(/__|-|:/)[0]]
      .some((value) => typeof value === 'string' && /^(?:EnterPlanMode|enter_plan_mode)$/i.test(value.trim()))
  }
  /**
   * The agent entered plan mode by itself while the session was not read-only: the session goes to Plan (read-only,
   * the mode it was in becomes the after-plan mode) and the app is told (codeDesktop/thread/mode), so its picker shows
   * Plan, the next turn is sent as Plan, and the plan card's approval later leaves it.
   */
  function agentEnteredPlan(thread) {
    const previous = thread.permission.mode
    setPermission(thread, { ...thread.permission, mode: 'plan', afterPlan: ['auto', 'ask', 'acceptEdits', 'bypass'].includes(previous) ? previous : thread.permission.afterPlan ?? 'auto', sandbox: 'read-only' })
    thread.acp.mode = adapter.modeIds.plan
    thread.remember()
    notify('codeDesktop/thread/mode', { threadId: thread.id, permission: 'plan', afterPlan: thread.permission.afterPlan })
  }

  /** The plan's own text: the agent's framing (Kimi's "Plan saved to: …" and "Requesting approval to …") removed. */
  function planTextOf(plan, call) {
    const text = plan.plan ?? blockText(call.content) ?? ''
    return (adapter.planText ? adapter.planText(text) : text) ?? text
  }

  /**
   * The thread leaves Plan mode for the mode the plan card chose (or the thread's after-plan mode). A thread that
   * was not in Plan (the agent planned on its own, e.g. Gemini's enter_plan_mode in Auto or Bypass) keeps its mode,
   * as the app's picker does (main.jsx respondApproval changes it only from Plan): Bypass stays Bypass.
   */
  function leavePlanMode(thread, response) {
    const chosen = response?.codeDesktop?.afterPlan
    if (thread.permission.mode === 'plan') setPermission(thread, afterPlanPermission(planTargetOf(chosen, thread.permission.afterPlan), thread.permission))
    thread.remember()
    // The plan runs in the agent's asking mode; the process sandbox follows at the next turn.
    thread.acp.mode = null
    queueMicrotask(() => void applyAgentMode(thread))
  }

  const PLAN_APPROACH = 'plan-approach'
  const PLAN_LEAVE = 'Leave Plan mode without implementing'

  /** A plan review: the plan item, then OpenClaude Desktop's plan card (question id 'plan-review'). */
  async function reviewPlan(thread, params, plan, call) {
    const turn = thread.projector.activeTurn ?? thread.projector.ensureTurn([], Date.now())
    const text = planTextOf(plan, call)
    const planItemId = `plan-${call.toolCallId ?? randomUUID()}`
    const requestItemId = call.toolCallId && thread.projector.calls.has(call.toolCallId) ? call.toolCallId : planItemId
    if (text) {
      const notes = []
      // Keep status 'inProgress' until explicitly approved so Reject/Revise/Stop/Disconnect/Restart never render "Plan approved".
      thread.projector.pushItem(notes, turn, { type: 'plan', id: planItemId, text, status: 'inProgress' }, Date.now())
      emit(notes)
    }
    const settlePlan = (status) => {
      if (!text) return
      const existing = turn.items.find((entry) => entry?.id === planItemId)
      if (existing && existing.status !== 'inProgress') return
      const settledItem = { type: 'plan', id: planItemId, text, status }
      thread.projector.replaceItem(turn, settledItem)
      notify('item/completed', { item: settledItem, threadId: thread.id, turnId: turn.id, completedAtMs: Date.now() })
    }
    const abortPlanReview = (why) => {
      const message = String(why ?? '')
      const isTurnInterrupt = Boolean(thread.prompt?.cancelled || thread.agentTurn?.cancelRequested || /interrupt/i.test(message))
      settlePlan(/fail/i.test(message) ? 'failed' : 'interrupted')
      if (!isTurnInterrupt && call.toolCallId) emit(thread.projector.declineCall(call.toolCallId))
    }
    const approaches = plan.approaches ?? []
    let response
    try {
      response = await clientRequest(thread, 'item/tool/requestUserInput', {
        threadId: thread.id, turnId: turn.id, itemId: requestItemId, plan: text || null, isBlocking: true, autoResolutionMs: null,
        questions: [{ id: PLAN_REVIEW, header: 'Plan', question: 'Approve this plan?', isOther: true, isSecret: false, options: [{ label: 'Approve', description: approaches.length ? `Choose which of the ${approaches.length} approaches to implement next.` : 'Start implementing the plan.' }, { label: 'Keep planning', description: 'Stay in Plan mode.' }], multiSelect: false }],
      }, 'waitingOnUserInput', call.toolCallId, { onAbort: abortPlanReview })
    } catch (error) {
      abortPlanReview(error?.message)
      return { outcome: { outcome: 'cancelled' } }
    }
    const values = response?.answers?.[PLAN_REVIEW]?.answers ?? []
    if (values.length === 1 && values[0] === 'Approve') {
      let optionId = plan.approveOption
      // Several approaches: the plan card approves leaving Plan mode, then the user picks the approach to implement.
      if (approaches.length) {
        let picked
        try {
          picked = await clientRequest(thread, 'item/tool/requestUserInput', {
            threadId: thread.id, turnId: turn.id, itemId: requestItemId, plan: text || null, isBlocking: true, autoResolutionMs: null,
            questions: [{
              id: PLAN_APPROACH, header: 'Approach', question: `Which approach should ${adapter.name} implement?`, isOther: false, isSecret: false, multiSelect: false,
              options: [...approaches.map((approach) => ({ label: approach.label, description: approach.description })), ...(plan.exitOption ? [{ label: PLAN_LEAVE, description: `${adapter.name} leaves Plan mode and implements nothing.` }] : [])],
            }],
          }, 'waitingOnUserInput', call.toolCallId, { onAbort: abortPlanReview })
        } catch (error) {
          abortPlanReview(error?.message)
          return { outcome: { outcome: 'cancelled' } }
        }
        const label = picked?.answers?.[PLAN_APPROACH]?.answers?.[0]
        if (label === PLAN_LEAVE && plan.exitOption) {
          settlePlan('declined')
          if (call.toolCallId) emit(thread.projector.declineCall(call.toolCallId))
          leavePlanMode(thread, response)
          return { outcome: { outcome: 'selected', optionId: plan.exitOption } }
        }
        const approach = approaches.find((entry) => entry.label === label)
        if (!approach) {
          settlePlan('declined')
          if (call.toolCallId) emit(thread.projector.declineCall(call.toolCallId))
          return plan.rejectOption ? { outcome: { outcome: 'selected', optionId: plan.rejectOption } } : { outcome: { outcome: 'cancelled' } }
        }
        optionId = approach.optionId
      }
      settlePlan('completed')
      leavePlanMode(thread, response)
      return { outcome: { outcome: 'selected', optionId } }
    }
    settlePlan('declined')
    if (call.toolCallId) emit(thread.projector.declineCall(call.toolCallId))
    const feedback = values.filter((value) => value !== 'Keep planning').join('\n').trim()
    if (feedback) {
      thread.queue.push({ id: randomUUID(), input: [{ type: 'text', text: feedback, text_elements: [] }], clientUserMessageId: null })
      notify('thread/queue/changed', { threadId: thread.id })
    }
    return plan.rejectOption ? { outcome: { outcome: 'selected', optionId: plan.rejectOption } } : { outcome: { outcome: 'cancelled' } }
  }

  async function askQuestions(thread, params, { questions, answer }) {
    const notes = []
    const item = thread.projector.itemForPermission(params.toolCall ?? {}, notes)
    emit(notes)
    let response
    try {
      response = await clientRequest(thread, 'item/tool/requestUserInput', {
        threadId: thread.id, turnId: thread.projector.activeTurn?.id ?? '', itemId: item?.id ?? params.toolCall?.toolCallId ?? '', isBlocking: true, autoResolutionMs: null,
        questions: questions.map((question) => ({ id: question.id, header: question.header ?? '', question: question.question, isOther: question.isOther !== false, isSecret: false, options: question.options ?? null, multiSelect: question.multiSelect === true })),
      }, 'waitingOnUserInput', params.toolCall?.toolCallId)
    } catch {
      return { outcome: { outcome: 'cancelled' } }
    }
    return answer(questions, response)
  }

  // ------------------------------------------------------------ turns

  /**
   * A review the agent runs as a command of its own (adapter.reviewRun → {args}): in the thread's home and environment,
   * inside the read-only sandbox, stopped with the turn. adapter.reviewOutput turns its output into the reply.
   */
  function agentReview(thread, own, state) {
    const config = launchConfig(thread)
    const launch = adapter.launch(ctx, config)
    const wrapped = wrapLaunch(commandLine(program, own.args), { profile: sandboxFor('plan'), writable: config.writable, agentPaths: [...adapter.agentPaths(agentEnv), stateDir, config.threadDir], profileFile: path.join(config.threadDir, 'review.sb'), ...sandboxExtras() })
    return new Promise((resolve, reject) => {
      const child = spawn(wrapped.command, wrapped.args, { env: { ...agentEnv, ...launch.env }, cwd: thread.cwd, stdio: ['ignore', 'pipe', 'pipe'] })
      let stdout = ''
      let stderr = ''
      child.stdout.on('data', (chunk) => { stdout += chunk })
      child.stderr.on('data', (chunk) => { stderr = (stderr + chunk).slice(-8000) })
      const timer = setInterval(() => { if (state.cancelled && child.exitCode === null) child.kill('SIGTERM') }, 250)
      child.on('error', (error) => { clearInterval(timer); reject(error) })
      child.on('exit', (code) => {
        clearInterval(timer)
        if (state.cancelled) { resolve(''); return }
        try { resolve(adapter.reviewOutput(stdout, stderr, code)) } catch (error) { reject(error) }
      })
    })
  }

  /**
   * A review turn runs read-only whatever the session's mode (the app's Review dialog says so: capabilities.reviewReadOnly):
   * the bridge's 'review' mode (the agent's plan mode, edits refused, a read-only sandbox) for the turn, then the
   * session's own permission again, unless it changed meanwhile. An agent's own review run (local) has its own sandbox.
   */
  /** The adapter's out-of-band turn events (turnEvents): each model retry as Codex's error notice with willRetry. */
  function publishTurnEvents(thread, state) {
    if (thread.prompt !== state || state.cancelled) return
    let events = []
    try { events = adapter.turnEvents(ctx, thread) ?? [] } catch (error) { log(`turn events: ${error?.message ?? error}`) }
    for (const event of events) {
      if (!event?.retry) continue
      notify('error', { error: { message: `${adapter.name}: ${event.error?.message ?? 'The model request failed.'}`, codexErrorInfo: event.error?.codexErrorInfo ?? null, additionalDetails: null }, willRetry: true, threadId: thread.id, turnId: state.turnId, retry: event.retry })
    }
  }

  async function runTurn(thread, options) {
    const previous = options.review && !options.local && !isReadOnlyMode(thread.permission.mode) ? thread.permission : null
    if (!previous) return runTurnBody(thread, options)
    setPermission(thread, { ...previous, mode: 'review', sandbox: 'read-only' })
    const review = thread.permission
    try {
      return await runTurnBody(thread, options)
    } finally {
      if (thread.permission === review) setPermission(thread, previous)
    }
  }

  async function runTurnBody(thread, { input, turnId, clientId = null, compaction = false, review = false, prompt: promptOverride, local = null, continuation = false }) {
    void review
    if (closed || thread.closing || threads.get(thread.id) !== thread) return
    // continuation: the agent's own resume of the last turn (adapter.continueMeta on an empty prompt), no user message.
    const turn = thread.projector.startTurn({ id: turnId, input: compaction || continuation ? null : input, clientId, synthetic: compaction || continuation })
    const notes0 = []
    // The startTurn notes are emitted by the caller ordering below.
    notify('turn/started', { threadId: thread.id, turn: thread.projector.snapshot(turn) })
    const user = turn.items.find((item) => item.type === 'userMessage')
    if (user) {
      notify('item/started', { item: user, threadId: thread.id, turnId: turn.id, startedAtMs: turn.startedAtMs })
      notify('item/completed', { item: user, threadId: thread.id, turnId: turn.id, completedAtMs: turn.startedAtMs })
    }
    void notes0
    thread.usage.turn = null
    thread.compaction = compaction ? { text: '', itemId: `compaction-${randomUUID()}` } : null
    if (compaction) {
      const item = { type: 'contextCompaction', id: thread.compaction.itemId }
      turn.items.push(item)
      notify('item/started', { item, threadId: thread.id, turnId: turn.id, startedAtMs: Date.now() })
    }
    const state = { turnId: turn.id, cancelled: false, hostCancelSent: false, startedAtMs: turn.startedAtMs, compaction: Boolean(compaction) }
    thread.detachedCancelled = null
    if (thread.detachedPrompt?.suppressedAfterCancel) thread.detachedPrompt.suppressedAfterCancel = false
    thread.spontaneousBlockedUntil = 0
    clearHostIdleTimer(thread)
    thread.prompt = state
    thread.publishStatus()
    thread.remember({ lastPromptAt: Date.now(), preview: thread.meta.preview || inputText(input).slice(0, 200) })
    let result, failure
    let localReply = null
    let retries = null
    // A stop while the agent is still starting (a cold start takes seconds): nothing reaches the agent after it. interrupt()
    // ends such a turn at once; these checks keep the prompt from going out once the start finishes.
    const stopped = () => { if (state.cancelled || thread.prompt !== state) throw new Error('Stopped before the prompt was sent.') }
    try {
      let host = await ensureHost(thread, { guard: () => !state.cancelled && thread.prompt === state })
      thread.suppress = false
      stopped()
      // OpenClaude Desktop's tools, where the agent declares them only once their server has connected (awaitSessionTools).
      if (thread.toolsReady) { const ready = thread.toolsReady; thread.toolsReady = null; await ready }
      stopped()
      // Mode / model / effort applied in the background right after thread/start: settle before sending the first prompt.
      if (thread.postOpenReady) { const ready = thread.postOpenReady; thread.postOpenReady = null; await ready }
      stopped()
      // A mode, model or effort picked since the session opened (the process stays up across turns / deferred restarts).
      await applyAgentMode(thread)
      await applyModel(thread)
      stopped()
      if (!hostAlive(thread.host ?? host)) throw agentError(new Error('Connection closed.'), thread.host ?? host)
      await ensureModelApplied(thread)
      stopped()
      host = thread.host ?? host
      if (!hostAlive(host)) throw agentError(new Error('Connection closed.'), host)
      try { adapter.beforeTurn?.(ctx, thread) } catch (error) { log(`before turn: ${error?.message ?? error}`) }
      const capabilities = host.capabilities?.promptCapabilities ?? {}
      const expanded = local ? { reply: await local(state) } : promptOverride || continuation ? null : await expandCommand(thread, input)
      // A command the bridge answers itself (Gemini's /init when the project already has its GEMINI.md): no prompt.
      if (expanded && !Array.isArray(expanded) && typeof expanded.reply === 'string') localReply = expanded.reply
      const blocks = localReply !== null || continuation ? [] : promptOverride ? [{ type: 'text', text: promptOverride }]
        : restrictBlocks(await toAcpPrompt(expanded ?? input, { prompt: capabilities, skillPrompt: adapter.skillPrompt, imageLinks: adapter.images === 'path' ? { dir: path.join(store.threadDir(thread.id), 'images') } : null }), { image: capabilities.image === true, embeddedContext: capabilities.embeddedContext === true, resourceLink: adapter.resourceLinks !== false })
      // An agent that records its own model retries out of band (Kimi's turn.step.retrying): Codex retry notices
      // ('Retrying…' in the composer) while the prompt runs.
      if (adapter.turnEvents && localReply === null) retries = setInterval(() => publishTurnEvents(thread, state), 500)
      // An agent still winding down a stopped turn refuses a new prompt for a moment (MiniMax, Kimi): retry.
      for (let attempt = 0; localReply === null; attempt++) {
        try {
          stopped()
          state.promptSent = true
          if (compaction && adapter.backgroundIdle) armBackgroundIdle(thread)
          result = await host.call('session/prompt', { sessionId: thread.id, prompt: blocks, ...(continuation && adapter.continueMeta ? { _meta: { ...adapter.continueMeta } } : {}) }, 0)
          break
        } catch (error) {
          if (attempt >= 30 || state.cancelled || thread.prompt !== state || !/active turn|agent_busy|already has an active|is busy|turn in progress/i.test(`${error?.message} ${JSON.stringify(error?.data ?? '')}`)) throw error
          await new Promise((resolve) => setTimeout(resolve, 1000))
        }
      }
    } catch (error) {
      failure = error
    } finally {
      if (retries) { clearInterval(retries); retries = null }
    }
    if (state.detached) { releaseDetached(thread, state, result, failure); return }
    // A compaction the agent runs in the background (Kimi's /compact answers at once): the turn, and its
    // compaction item, stay open until the agent reports the result (or the user stops it).
    const job = thread.compaction
    if (job?.background && !job.result && !failure && !state.cancelled && thread.prompt === state) {
      await new Promise((resolve) => {
        job.resolve = resolve
        setTimeout(resolve, COMPACTION_WAIT_MS).unref?.()
      })
    }
    if (thread.prompt !== state) return
    // A /compact the agent answers in its reply (adapter.compactionResult: MiniMax's 'Compaction completed. Messages:
    // X → Y Tokens: A → B' or 'No compaction is needed…'): what it saved goes on the compaction item, the context left
    // to the usage meter; nothing compacted ends the turn with a note instead of a compaction marker.
    if (job && !job.result && !failure && !state.cancelled && adapter.compactionResult) {
      let outcome = null
      try { outcome = adapter.compactionResult(job.text) ?? null } catch (error) { log(`compaction result: ${error?.message ?? error}`) }
      if (outcome) {
        job.outcome = outcome
        if (Number.isFinite(outcome.tokensAfter) && outcome.tokensAfter >= 0) {
          thread.usage.contextUsed = outcome.tokensAfter
          thread.publishUsage(thread.projector.activeTurn?.id)
          thread.remember()
        }
      }
    }
    const stop = result?.stopReason
    // A workflow run's last registry read (updateWorkflow) lands before the turn completes (3 s at most).
    if (thread.workflowReads?.size) {
      await Promise.race([Promise.allSettled([...thread.workflowReads]), new Promise((resolve) => { const timer = setTimeout(resolve, 3000); timer.unref?.() })])
      if (thread.prompt !== state) return
    }
    // An agent that ends a failed turn as a plain end_turn (Kimi Code: the model error stays in its own session log),
    // also after the turn already ran tools: the adapter reads why (turnFailure), else an empty turn is reported failed.
    let silent = null
    if (!failure && localReply === null && !state.cancelled && adapter.silentFailures && stop === 'end_turn' && !promptOverride) {
      try { silent = (await adapter.turnFailure?.(ctx, thread)) ?? null } catch (error) { log(`turn failure: ${error?.message ?? error}`) }
      if (thread.prompt !== state) return
      // turnFailure may answer {notice} instead: the turn ended on purpose (a hook blocked it) and completes with that note.
    // silentFailures {message, quiet, afterTools}: the agent's own explanation (Gemini folds safety blocks, malformed
      // tool calls and empty replies into end_turn); quiet item types count as no reply (Gemini's thinking-only
      // response); afterTools is the note for a turn that ran tools but ended with no reply.
      const own = typeof adapter.silentFailures === 'object' ? adapter.silentFailures : {}
      const quiet = new Set(['userMessage', ...(own.quiet ?? [])])
      const items = thread.projector.activeTurn?.items ?? []
      if (!silent && !items.some((item) => !quiet.has(item.type))) {
        silent = own.message
          ? { message: own.message, codexErrorInfo: null, additionalDetails: null, bare: true }
          : { message: 'ended the turn without a reply: the model request most likely failed. Its session log has the details.', codexErrorInfo: null, additionalDetails: null, bare: true }
      } else if (!silent && own.afterTools && !items.some((item) => item.type === 'agentMessage' && typeof item.text === 'string' && item.text.trim())) {
        thread.pendingNote = own.afterTools
      }
    }
    if (!failure && localReply !== null) {
      const turn = thread.projector.activeTurn
      if (turn) {
        const notes = []
        thread.projector.pushItem(notes, turn, { type: 'agentMessage', id: thread.projector.nextId('msg'), text: localReply, phase: null, memoryCitation: null, delivery: null, questions: null })
        emit(notes)
      }
      finishTurn(thread, { status: state.cancelled ? 'interrupted' : 'completed', error: null, result: null })
    } else if (!failure && !state.cancelled && job?.result?.phase === 'failed') {
      finishTurn(thread, { status: 'failed', error: { message: `${adapter.name}: ${job.result.message || 'The compaction failed.'}`, codexErrorInfo: null, additionalDetails: null }, result })
    } else if (!failure && job?.result?.phase === 'cancelled') {
      finishTurn(thread, { status: 'interrupted', error: null, result })
    } else if (failure) {
      const message = failure instanceof RpcError ? failure.message : String(failure?.message ?? failure)
      const auth = AUTH_ERROR_RE.test(message)
      // A plan quota that ran out (Gemini's RESOURCE_EXHAUSTED / TerminalQuotaError, any 'quota exceeded'): Codex's
      // usage-limit error, so the card says so and offers the Usage page instead of a generic failure.
      const quota = !auth && /RESOURCE_EXHAUSTED|TerminalQuotaError|quota (?:exceeded|exhausted)|exceeded your (?:current )?(?:token )?quota|insufficient (?:account )?balance/i.test(message)
      // The agent's own wording first (adapter.errorInfo, given the error with its JSON-RPC code). An adapter may answer
      // {codexErrorInfo, message, additionalDetails}: Gemini names a bad key (400 API_KEY_INVALID, no 'auth' in it) and its
      // quota and 5xx errors and puts the API's sentence in place of its JSON body; MiniMax names its usage-limit and
      // balance codes, and drops its internal 'Runtime failed: BYOK provider …' wrapping. A name it gives wins over the
      // wording ('auth', 'quota') read here.
      const own = adapter.errorInfo?.(message, failure) ?? null
      const named = own && typeof own === 'object' ? own.codexErrorInfo ?? null : own
      const shown = own && typeof own === 'object' && typeof own.message === 'string' && own.message ? own.message : message
      const details = own && typeof own === 'object' && typeof own.additionalDetails === 'string' ? own.additionalDetails : failure?.data ? JSON.stringify(failure.data).slice(0, 500) : null
      finishTurn(thread, { status: state.cancelled ? 'interrupted' : 'failed', error: state.cancelled ? null : { message: namedMessage(shown), codexErrorInfo: named ?? (auth ? 'unauthorized' : quota ? 'usageLimitExceeded' : null), additionalDetails: details }, result })
    } else if (stop === 'cancelled' || state.cancelled) {
      finishTurn(thread, { status: 'interrupted', error: null, result })
    } else if (stop === 'refusal') {
      finishTurn(thread, { status: 'failed', error: { message: `${adapter.name} refused to continue this turn.`, codexErrorInfo: null, additionalDetails: null }, result })
    } else if (silent?.notice) {
      // Not a failure: the agent declined the message on purpose (Kimi: the user's own UserPromptSubmit hook blocked it).
      finishTurn(thread, { status: 'completed', error: null, result, note: silent.notice })
    } else if (silent) {
      finishTurn(thread, { status: 'failed', error: { message: `${adapter.name}${silent.bare ? ' ' : ': '}${silent.message}`, codexErrorInfo: silent.codexErrorInfo ?? null, additionalDetails: silent.additionalDetails ?? null }, result })
    } else if (adapter.stopReasons?.[stop]?.status === 'failed') {
      // The agent's own meaning for a stop reason (Gemini: max_tokens is a full context window, not a long reply).
      finishTurn(thread, { status: 'failed', error: { ...adapter.stopReasons[stop].error }, result })
    } else {
      const own = adapter.stopReasons?.[stop]?.note
      finishTurn(thread, { status: 'completed', error: null, result, note: own ?? (stop === 'max_tokens' ? 'The reply hit the output token limit.' : stop === 'max_turn_requests' ? 'The turn hit the agent\'s step limit.' : null) })
    }
  }

  /**
   * A custom command the agent's ACP mode does not run itself (Gemini's TOML commands): picked from the slash
   * menu (a skill part naming its file) or typed as "/name args", it becomes its expanded prompt. Other input
   * (files, images) stays.
   */
  async function expandCommand(thread, input) {
    if (!Array.isArray(input) || !input.length || !((adapter.commands && adapter.expandCommand) || adapter.mcpPrompts)) return null
    let commands = []
    if (adapter.commands && adapter.expandCommand) { try { commands = adapter.commands(ctx, thread.cwd) ?? [] } catch (error) { log(`commands: ${error?.message ?? error}`) } }
    // MCP prompt commands (adapter.mcpPrompts), read now when the typed name may be one of them.
    if (adapter.mcpPrompts && input.some((part) => (part?.type === 'text' && /^\s*\//.test(part.text ?? '')) || (part?.type === 'skill' && /^(?:command:)?mcp-prompt:/.test(String(part.path ?? ''))))) {
      commands = [...commands, ...(promptCommandCache.get(thread.cwd ?? '')?.commands?.length ? promptCommandsCached(thread.cwd) : await refreshPromptCommands(thread.cwd))]
    }
    if (!commands.length) return null
    let command = null
    let args = ''
    let rest = input
    const matchesCommandPath = (entry, targetPath) => entry.file === targetPath || (typeof entry.file === 'string' && !path.isAbsolute(entry.file) && `command:${entry.file}` === targetPath)
    const picked = input.find((part) => part?.type === 'skill' && typeof part.path === 'string' && commands.some((entry) => matchesCommandPath(entry, part.path)))
    if (picked) {
      command = commands.find((entry) => matchesCommandPath(entry, picked.path))
      args = input.filter((part) => part?.type === 'text').map((part) => part.text).join(' ').trim()
      rest = input.filter((part) => part !== picked && part?.type !== 'text')
    } else {
      const first = input.find((part) => part?.type === 'text' && typeof part.text === 'string')
      const typed = first && !input.some((part) => part?.type === 'skill') ? /^\/(\S+)(?:\s+([\s\S]*))?$/.exec(first.text.trim()) : null
      command = typed ? commands.find((entry) => entry.name === typed[1]) ?? null : null
      if (command) {
        args = (typed[2] ?? '').trim()
        rest = input.filter((part) => part !== first)
      }
    }
    if (!command) return null
    const text = command.mcpPrompt ? await expandPromptCommand(thread, command, args) : await adapter.expandCommand(ctx, command, { args, cwd: thread.cwd, runShell: (line) => commandShell(thread, command, line) })
    // {reply}: the command needs no prompt (the bridge answers it).
    if (text && typeof text === 'object' && typeof text.reply === 'string') return text
    return [{ type: 'text', text, text_elements: [] }, ...rest]
  }

  /**
   * A shell step of a custom command (!{...}): shown as a command item, asked like any command in the thread's
   * mode, and run in the thread's sandbox. Its output joins the prompt.
   */
  async function commandShell(thread, command, line) {
    const turn = thread.projector.activeTurn
    const item = { type: 'commandExecution', id: `command-${randomUUID()}`, pluginId: null, scriptPath: null, command: line, cwd: thread.cwd, processId: null, source: 'agent', status: 'inProgress', commandActions: [{ type: 'unknown', command: line }], aggregatedOutput: null, exitCode: null, durationMs: null, shell: 'bash', description: `/${command.name}` }
    const settle = (patch) => {
      Object.assign(item, patch)
      if (turn) thread.projector.replaceItem(turn, { ...item })
      notify('item/completed', { item: { ...item }, threadId: thread.id, turnId: turn?.id ?? '', completedAtMs: Date.now() })
    }
    if (turn) {
      const notes = []
      thread.projector.pushItem(notes, turn, { ...item }, Date.now(), false)
      emit(notes)
    }
    const roots = [thread.cwd, ...(thread.permission.writableRoots ?? [])]
    const profile = sandboxFor(thread.permission.mode)
    const sandboxed = profile !== 'none' && sandboxAvailable()
    const verdict = decide({ mode: thread.permission.mode, kind: 'execute', paths: [], roots, sandboxed })
    if (verdict !== 'allow') {
      let answer = { allowed: false }
      if (verdict === 'ask') {
        try {
          const result = await clientRequest(thread, 'item/commandExecution/requestApproval', { kind: 'command', threadId: thread.id, turnId: turn?.id ?? '', itemId: item.id, startedAtMs: Date.now(), approvalId: null, environmentId: null, reason: `/${command.name} runs this command to write its prompt.`, command: line, cwd: thread.cwd, commandActions: item.commandActions, sessionGrantable: false }, 'waitingOnApproval', item.id)
          answer = outcomeForDecision(result?.decision, [])
        } catch {}
      }
      if (!answer.allowed) {
        settle({ status: 'declined' })
        throw new RpcError(INVALID_REQUEST, `/${command.name} was not run: its shell command was declined.`)
      }
    }
    const started = Date.now()
    const wrapped = wrapLaunch({ command: '/bin/sh', args: ['-c', line] }, { profile, writable: roots, agentPaths: [], profileFile: path.join(store.threadDir(thread.id), 'command.sb') })
    const result = await new Promise((resolve) => {
      let output = ''
      let child
      try { child = spawn(wrapped.command, wrapped.args, { cwd: thread.cwd, env: agentEnv, stdio: ['ignore', 'pipe', 'pipe'] }) } catch (error) { resolve({ output: String(error?.message ?? error), exitCode: 127 }); return }
      const take = (chunk) => { if (output.length < 256 * 1024) output += String(chunk) }
      child.stdout.on('data', take)
      child.stderr.on('data', take)
      const timer = setTimeout(() => child.kill('SIGTERM'), 120000)
      child.on('error', (error) => { clearTimeout(timer); resolve({ output: output + String(error?.message ?? error), exitCode: 127 }) })
      child.on('close', (code) => { clearTimeout(timer); resolve({ output, exitCode: code }) })
    })
    settle({ status: result.exitCode === 0 ? 'completed' : 'failed', aggregatedOutput: result.output, exitCode: result.exitCode, durationMs: Date.now() - started })
    return result
  }

  function finishTurn(thread, { status, error, result, note: turnNote }) {
    // An agent whose goal lives in its own session log (adapter.readGoal: Kimi's goal.* records): refreshed per turn.
    if (adapter.readGoal) {
      try {
        const goal = adapter.readGoal(ctx, thread)
        if (JSON.stringify(goal) !== JSON.stringify(thread.goal ? { ...thread.goal, threadId: undefined } : null) && (goal || thread.goal)) applyGoal(thread, goal)
      } catch (error) { log(`goal: ${error?.message ?? error}`) }
    }
    let note = turnNote
    const state = thread.prompt
    thread.prompt = null
    if (!thread.detachedPrompt?.suppressedAfterCancel) {
      clearTimeout(thread.backgroundIdleTimer)
      thread.backgroundIdleTimer = null
    }
    thread.approvedPaths.clear()
    settleStale(thread)
    clearTimeout(thread.liveUsage?.timer)
    const prevLiveUsage = thread.liveUsage?.usage ?? null
    thread.liveUsage = null
    abortTurnRequests(thread, 'Turn ended.')
    fillTurnArguments(thread)
    const turn = thread.projector.activeTurn
    const turnId = turn?.id ?? state?.turnId
    if (thread.compaction) {
      const outcome = thread.compaction.outcome
      if (status !== 'completed') {
        // Failed or interrupted compaction: leave the item without item/completed so the turn's terminal status
        // settles it consistently across live state.js (turn/completed) and reopened hydrate.
      } else if (outcome?.phase === 'skipped' && turn) {
        // Nothing was compacted: no compaction marker (the turn is read again when it completes), the agent's words instead.
        turn.items = turn.items.filter((entry) => entry.id !== thread.compaction.itemId)
        note ??= outcome.message || null
      } else {
        const item = { type: 'contextCompaction', id: thread.compaction.itemId, ...(outcome?.codeDesktop ? { codeDesktop: outcome.codeDesktop } : {}) }
        if (turn) thread.projector.replaceItem(turn, item)
        notify('item/completed', { item, threadId: thread.id, turnId, completedAtMs: Date.now() })
      }
      thread.compaction = null
    }
    if (thread.autoCompaction) {
      const { item, turnId: autoTurnId } = thread.autoCompaction
      thread.autoCompaction = null
      if (status === 'completed') {
        notify('item/completed', { item, threadId: thread.id, turnId: autoTurnId, completedAtMs: Date.now() })
      }
    }
    // A one-time notice about the session (a restored conversation) rides on the next completed turn.
    if (!note && thread.pendingNote && turn && status === 'completed') { note = thread.pendingNote; thread.pendingNote = null }
    if (note && turn && status === 'completed') {
      const notes = []
      thread.projector.pushItem(notes, turn, { type: 'agentMessage', id: thread.projector.nextId('note'), text: `_${note}_`, phase: 'commentary', memoryCitation: null, delivery: null, questions: null })
      emit(notes)
    }
    if (error && !thread.deleted) notify('error', { error, willRetry: false, threadId: thread.id, turnId })
    settleTurnWorkflows(thread, turn, status)
    // The workflow runner reads an agent's tokens the moment its turn completes (budget.spent(), the run's totals, the
    // task notification), from thread/tokenUsage/updated: there turn/completed waits until that went out, for an agent
    // whose usage is settled after the prompt returns (adapter.settleUsage: MiniMax, Kimi) and for one that reports it
    // with the prompt's answer (Gemini, Qwen) alike.
    const pendingSubagents = turn && (adapter.subagentChildren || adapter.subagentChild)
      ? (turn.items ?? [])
          .filter((item) => item?.type === 'collabAgentToolCall' && item.status === 'inProgress' && (!item.receiverThreadIds?.length || typeof adapter.subagentChildren === 'function'))
          .map((item) => ({ id: item.id, call: thread.projector.calls.get(item.id)?.call ?? null }))
      : []
    const linkPendingSubagents = () => {
      if (!pendingSubagents.length || thread.deleted) return
      for (const { id, call } of pendingSubagents) linkSubagentSoon(thread, id, 0, call)
    }
    const completion = thread.projector.completeTurn({ status, error })
    fillSettledCommandOutputs(thread, turn, completion)
    const holdCompletion = runnerRole
    // Usage: the agent's turn totals (or what usage frames added up to) and its context fill. An agent that
    // writes its totals to its session log a moment after the prompt returns (Kimi) reports them via settleUsage.
    const toolCalls = turn ? turn.items.filter((item) => !['userMessage', 'agentMessage', 'reasoning', 'plan', 'contextCompaction'].includes(item.type)).length : 0
    const completedAtMs = Date.now()
    const recordUsage = (reported) => {
      const turnUsage = normalizeUsage(reported?.usage) ?? thread.usage.turn
      if (turnUsage) {
        thread.usage.total = addUsage(thread.usage.total, turnUsage)
        thread.usage.last = { ...addUsage(null, turnUsage) }
      }
      const model = reported?.model ?? thread.model ?? currentModelOf(thread)
      if (state) ledger.record({ threadId: thread.id, model, usage: turnUsage, toolCalls, startedAtMs: state.startedAtMs, completedAtMs, costUsd: reported?.costUsd ?? null })
      return Boolean(turnUsage)
    }
    const skipUsage = Boolean(state && !state.promptSent && !thread.usage.turn)
    let publishedSync = false
    if (!adapter.settleUsage) {
      let recordedTurnUsage = false
      if (!skipUsage) {
        let reported = null
        try { reported = adapter.turnUsage?.(result, { ctx, thread, since: state?.startedAtMs }) ?? null } catch (error) { log(`turn usage: ${error?.message ?? error}`) }
        recordedTurnUsage = recordUsage(reported)
      }
      // Publish settled/reconciled turn usage synchronously BEFORE turn/completed so rapid follow-up turns see the exact baseline.
      if (!thread.deleted && ((!skipUsage && recordedTurnUsage) || prevLiveUsage)) {
        thread.publishUsage(turnId)
        publishedSync = true
      }
      if (!thread.deleted) emit(completion)
      linkPendingSubagents()
    } else if (!holdCompletion && !thread.deleted) {
      emit(completion)
      linkPendingSubagents()
    }
    const inactive = !isThreadActive(thread)
    // An agent with plan limits (Kimi, Gemini, MiniMax): the windows are read again after the turn (at once after a
    // limit error) and account/rateLimits/updated sent when they changed, as Codex does after every turn.
    if (!inactive && adapter?.rateLimits) quotaWatch.turnCompleted({ error })
    // Steered messages the agent never pulled: a stopped turn discards them (the app hands them back to the composer);
    // otherwise they run next, ahead of the queue, as Codex runs its pending input.
    const unsent = (thread.steerBuffer ?? []).splice(0)
    if (!inactive && unsent.length && status !== 'interrupted') {
      thread.queue.unshift(...unsent.map((entry) => ({ id: randomUUID(), input: entry.input, clientUserMessageId: entry.clientId })))
      notify('thread/queue/changed', { threadId: thread.id })
    }
    thread.save()
    thread.remember({ updatedAt: Date.now() })
    if (inactive) return
    // Keep the warm spare alive (and matching any permission mode change) for /clear or New session.
    warmSpare(thread)
    const refreshContext = async () => {
      if (adapter.settleUsage) {
        if (!skipUsage) {
          let reported = null
          try { reported = await adapter.settleUsage(ctx, thread) } catch (error) { log(`turn usage: ${error?.message ?? error}`) }
          recordUsage(reported)
        }
        if (holdCompletion && !thread.deleted) {
          if ((!skipUsage && thread.usage.last) || prevLiveUsage) thread.publishUsage(turnId)
          emit(completion)
          linkPendingSubagents()
        }
      }
      if (!isThreadActive(thread)) return
      const prevContextUsed = thread.usage.contextUsed
      const prevContextWindow = thread.usage.contextWindow
      try {
        const fill = await adapter.contextUsage?.(ctx, thread.id, thread.host)
        if (fill?.used) {
          thread.usage.contextUsed = fill.used
          if (fill.size) thread.usage.contextWindow = fill.size
        }
      } catch {}
      if (!isThreadActive(thread)) return
      const contextChanged = thread.usage.contextUsed !== prevContextUsed || thread.usage.contextWindow !== prevContextWindow
      if ((!skipUsage && (contextChanged || !publishedSync) && (thread.usage.last || thread.usage.contextUsed)) || (!publishedSync && prevLiveUsage)) {
        if (thread.running && thread.projector.activeTurn?.id !== turnId) publishCurrentUsage(thread)
        else thread.publishUsage(turnId)
      }
      thread.remember()
      await refreshBackground(thread)
    }
    const settling = refreshContext().finally(() => {
      if (!isThreadActive(thread)) return
      thread.publishStatus()
      // Queued messages run next, in order (Codex runs its queue after a turn, also a stopped one).
      setImmediate(() => {
        drainQueue(thread)
        if (!thread.running) scheduleHostIdle(thread)
      })
    })
    // A shutdown waits for the turn's usage (the runner's bridge exits right after its last agent's turn).
    usageSettles.add(settling)
    void settling.finally(() => usageSettles.delete(settling))
  }

  function drainQueue(thread) {
    if (!isThreadActive(thread)) return
    if (adapter.agentTurnLog && !thread.prompt && !thread.agentTurn && thread.queue.length) pollAgentTurns(thread)
    if (thread.prompt || thread.agentTurn || thread.closing || !thread.queue.length) {
      if (!thread.running && !thread.closing && !thread.queue.length) scheduleHostIdle(thread)
      return
    }
    const next = thread.queue.shift()
    notify('thread/queue/changed', { threadId: thread.id })
    void runTurn(thread, { input: next.input, clientId: next.clientUserMessageId, turnId: next.turnId })
  }

  async function interrupt(thread, { force = false } = {}) {
    const stopRequested = [...(thread.detachedWorkflows?.values() ?? [])].some((wf) => wf.stopRequested)
    // If the agent already finished its root reply and is only holding the prompt open for background work (e.g. a
    // `run_workflow` started in this turn or an earlier turn), detach cleanly instead of sending `session/cancel`.
    if (!force && !stopRequested && adapter.backgroundIdle && (thread.prompt?.promptSent || (thread.agentTurn && !thread.agentTurn.fromLog))) {
      clearTimeout(thread.backgroundIdleTimer)
      thread.backgroundIdleTimer = null
      settleBackgroundIdle(thread)
      if (!thread.prompt && !thread.agentTurn && !thread.compactPending) return
    }
    const hasProtectedDetachedWorkflow = !force && !stopRequested && Boolean(thread.detachedWorkflows?.size)
    const state = thread.prompt
    const hadCompactPending = Boolean(thread.compactPending)
    thread.compactPending = null
    // A background question from an earlier turn, or an approval owned by a background sub-agent/detached workflow,
    // stays open on ordinary root turn interrupts (reclaimed by its own stop path or on force/closeThread).
    const current = thread.projector.activeTurn?.id ?? state?.turnId ?? null
    for (const entry of [...thread.pending.values()]) {
      if (force) { entry.abort('Turn interrupted.'); continue }
      const isDelegate = isDelegatePending(thread, entry)
      const isCurrentTurnDelegate = isDelegate
        && Boolean(current && entry.rootTurnId === current)
        && (() => {
          const ownerId = entry.threadId !== thread.id ? entry.threadId : adapter.callOwner?.(entry.toolCallId, thread.id)
          const delegate = ownerId ? thread.delegates?.get(ownerId) : null
          if (!delegate?.callId) return true
          const callEntry = thread.projector.calls.get(delegate.callId)
          return Boolean(callEntry && callEntry.item.status === 'inProgress' && thread.projector.activeTurn?.items.some((item) => item.id === callEntry.item.id))
        })()
      if ((isDelegate && !isCurrentTurnDelegate) || isDetachedWorkflowPending(thread, entry)) continue
      if (!backgroundQuestion(thread, entry) || (current && entry.turnId === current)) entry.abort('Turn interrupted.')
    }
    if (!state) {
      // A turn the agent started itself (a goal round, a cron run): cancelled in the agent and closed here, unless
      // `session/cancel` would also kill a detached background workflow (`adapter.cancelKillsDetachedWorkflows`).
      if (thread.agentTurn) {
        if (hasProtectedDetachedWorkflow && adapter.cancelKillsDetachedWorkflows) {
          if (thread.detachedPrompt) {
            thread.detachedPrompt.suppressedAfterCancel = true
            armBackgroundIdle(thread)
          }
          thread.spontaneousBlockedUntil = Date.now() + 1500
          endAgentTurn(thread, { status: 'interrupted' })
          return
        }
        try { thread.host?.notify('session/cancel', { sessionId: thread.id }) } catch {}
        // An agent whose own turns ignore session/cancel (no prompt is running: MiniMax) stops them its own way.
        if (adapter.cancelAgentTurn && hostAlive(thread.host)) void Promise.resolve().then(() => adapter.cancelAgentTurn(ctx, thread.host, thread.id)).catch((error) => log(`cancel agent turn: ${error?.message ?? error}`))
        // A turn followed through the agent's log ends when the log records its end (the agent is busy until then),
        // or after the cancel grace period at the latest.
        const agentState = thread.agentTurn
        if (agentState.fromLog && !force && !thread.closing) {
          agentState.cancelRequested = true
          setTimeout(() => { if (thread.agentTurn === agentState) endAgentTurn(thread, { status: 'interrupted' }) }, CANCEL_GRACE_MS).unref?.()
        } else {
          if (thread.detachedPrompt && !hasProtectedDetachedWorkflow) {
            thread.detachedPrompt.cancelled = true
            thread.detachedPrompt.hostCancelSent = true
            thread.detachedCancelled = thread.detachedPrompt
            thread.detachedPrompt = null
          }
          thread.spontaneousBlockedUntil = Date.now() + 1500
          endAgentTurn(thread, { status: 'interrupted' })
        }
      } else if (hadCompactPending) {
        thread.publishStatus()
        setImmediate(() => {
          drainQueue(thread)
          if (!thread.running) scheduleHostIdle(thread)
        })
      }
      return
    }
    state.cancelled = true
    thread.compaction?.resolve?.()
    if (process.env.CODE_DESKTOP_ACP_TRACE) fs.appendFileSync(process.env.CODE_DESKTOP_ACP_TRACE, `interrupt ${thread.id} turn ${state.turnId}\n${new Error().stack}\n`)
    // Stopped before session/prompt went out (the agent is still starting, or a model switch is pending): the agent has
    // nothing to cancel, so the turn ends now. runTurnBody sees the flag and sends nothing; the start itself carries on
    // (ensureHost is serialized), so the next turn reuses the process.
    if (!state.promptSent) {
      finishTurn(thread, { status: 'interrupted', error: null })
      return
    }
    // Protect detached background workflows on agents where `session/cancel` force-stops the entire conversation tree
    // (Antigravity `ForceStopTree`): settle the foreground turn as interrupted locally and suppress its trailing root
    // updates/permissions while keeping the host process and detached workflow alive.
    if (hasProtectedDetachedWorkflow && adapter.cancelKillsDetachedWorkflows) {
      clearTimeout(thread.backgroundIdleTimer)
      thread.backgroundIdleTimer = null
      state.hostCancelSent = false
      state.detached = true
      state.suppressedAfterCancel = true
      thread.detachedPrompt = state
      thread.spontaneousBlockedUntil = Date.now() + 1500
      if (thread.agyWorkflows?.size) {
        for (const callId of [...thread.agyWorkflows]) {
          if (!thread.detachedWorkflows?.has(callId)) thread.agyWorkflows.delete(callId)
        }
      }
      finishTurn(thread, { status: 'interrupted', error: null })
      armBackgroundIdle(thread)
      return
    }
    state.hostCancelSent = true
    try { thread.host?.notify('session/cancel', { sessionId: thread.id }) } catch {}
    // An agent that does not answer the cancel in time is restarted; the turn ends interrupted.
    setTimeout(() => {
      if (thread.prompt !== state) return
      finishTurn(thread, { status: 'interrupted', error: null })
      void stopHost(thread)
    }, CANCEL_GRACE_MS).unref?.()
  }

  // ------------------------------------------------------------ opening

  function permissionFrom(thread, params) {
    let next = permissionOf(params, thread.permission)
    if (!next) return false
    // Defense in depth: a Bypass the agent's policy forbids (main refuses it first) runs as Auto.
    if (next.mode === 'bypass') { let policy = null; try { policy = adapter.policy?.(ctx) } catch {} if (policy?.disableYolo) next = { ...next, mode: 'auto', approvalPolicy: 'on-request', sandbox: 'workspace-write' } }
    const changed = JSON.stringify(next) !== JSON.stringify(thread.permission)
    setPermission(thread, next)
    return changed
  }

  /**
   * Every permission change goes through here: a change of mode, approval policy, sandbox or roots drops the
   * session grants ("Allow for this session" given in one mode never carries into another), and a card still open
   * across the change records none (grantEpoch).
   */
  function setPermission(thread, next) {
    const previous = thread.permission ?? {}
    const scope = (permission) => JSON.stringify([permission.mode, permission.approvalPolicy, permission.sandbox, permission.writableRoots ?? []])
    thread.permission = next
    if (scope(previous) === scope(next)) return
    thread.grants?.clear()
    thread.approvedPaths?.clear()
    thread.grantEpoch = (thread.grantEpoch ?? 0) + 1
  }

  function applySettings(thread, params, { preservePermission = false } = {}) {
    const tools = toolSelectionOf(params)
    if (tools !== undefined) thread.tools = tools
    const custom = customizationOf(params)
    if (custom) thread.custom = { ...thread.custom, ...custom }
    // Settings › Code › Dynamic workflows (main.cjs stamps it on every thread/turn request): an agent with its own
    // workflow engine (Qwen) turns it on for the thread's launch (adapter.workflowsInLaunch).
    if (typeof params?.codeDesktop?.dynamicWorkflows === 'boolean') thread.dynamicWorkflows = params.codeDesktop.dynamicWorkflows
    // Settings › Dynamic workflows › Ask before running workflows: the agent's own workflow tool asks in every mode (onPermission).
    if (typeof params?.codeDesktop?.askBeforeWorkflow === 'boolean') thread.askBeforeWorkflow = params.codeDesktop.askBeforeWorkflow
    if (typeof params?.developerInstructions === 'string') thread.developerInstructions = cleanText(params.developerInstructions)
    if (typeof params?.model === 'string' && params.model) thread.model = params.model
    const effort = params?.effort ?? params?.config?.model_reasoning_effort
    if (typeof effort === 'string' && effort) thread.effort = effort
    if (!preservePermission) {
      permissionFrom(thread, params)
      warnPermission(thread)
    }
    thread.remember()
  }

  /** A mode the agent cannot fully honour is said once per thread and mode (never silently weaker). */
  function warnPermission(thread) {
    // appTools: the session gets OpenClaude Desktop's tools server (not switched off). An adapter may answer several messages.
    const appToolsOn = Boolean(appTools) && !(thread.tools?.disabledServers ?? []).includes(appTools.name)
    const answer = adapter.permissionWarning?.(thread.permission.mode, { agentHome: thread.agentHome, tools: thread.tools, custom: thread.custom, developerInstructions: thread.developerInstructions, appTools: appToolsOn })
    const messages = (Array.isArray(answer) ? answer : [answer]).filter((message) => typeof message === 'string' && message)
    if (!messages.length) return
    thread.warned ??= new Set()
    if (thread.warned.has(thread.permission.mode)) return
    thread.warned.add(thread.permission.mode)
    for (const message of messages) notify('warning', { threadId: thread.id, message })
  }

  // The folder of the session last started or opened here: account/read's project for an agent with a project .env.
  let lastCwd = null

  async function normalizeCwd(cwd) {
    const value = typeof cwd === 'string' && cwd ? cwd : os.homedir()
    if (!path.isAbsolute(value)) throw invalidParams(`cwd must be absolute: ${value}`)
    try { return await fs.promises.realpath(value) } catch { return value }
  }

  function requireId(value) {
    if (typeof value !== 'string' || !value) throw new RpcError(INVALID_PARAMS, 'threadId is required')
    if (value === '.' || value === '..' || /[/\\\0]/.test(value)) throw new RpcError(INVALID_PARAMS, 'Invalid threadId')
    return value
  }

  const threadNotFound = (id) => new RpcError(INVALID_PARAMS, `This session is not available in ${adapter?.name ?? 'this core'}.`, { codexErrorInfo: 'threadNotFound', threadId: id })

  async function createThread(params) {
    requireAgent()
    const cwd = await normalizeCwd(params.cwd)
    lastCwd = cwd
    // Read before the agent starts: Gemini marks a project's hooks trusted as it loads them.
    const folderMessages = folderNotices(cwd)
    const draft = new Thread('pending', { cwd })
    applySettingsDraft(draft, params)
    // The session id comes with the agent's answer: its code_desktop server is named by the app's start token.
    draft.appToolsSession = sessionIdentityOf(params)
    const { host, created } = await ensureHostForNew(draft)
    const id = created.sessionId
    const meta = store.update(id, { cwd, createdAt: Date.now(), updatedAt: Date.now(), source: 'bridge' })
    const thread = new Thread(id, meta)
    Object.assign(thread, { permission: draft.permission, tools: draft.tools, custom: draft.custom, developerInstructions: draft.developerInstructions, model: draft.model, effort: draft.effort, agentHome: draft.agentHome, appToolsInLaunch: draft.appToolsInLaunch, askBeforeWorkflow: draft.askBeforeWorkflow })
    thread.host = host
    thread.hostKey = draft.hostKey
    thread.sandboxed = draft.sandboxed
    thread.sessionReady = true
    host.handlers = hostHandlers(thread)
    host.removeAllListeners('exit')
    host.removeAllListeners('notification')
    host.on('exit', (info) => onHostExit(thread, host, info))
    host.on('notification', (method, params2) => onAgentNotification(thread, method, params2))
    // The running process keeps reading its launch files from the draft folder.
    thread.launchDir = launchConfig(draft).threadDir
    threads.set(id, thread)
    host.attach(id, (update) => onUpdate(thread, update))
    thread.toolsReady = awaitSessionTools(thread, host)
    recordSessionOpen(thread, host, created)
    // Apply mode, model and effort in the background so /clear and New session answer as soon as session/new returns;
    // runTurnBody awaits postOpenReady before sending the first prompt.
    thread.postOpenReady = applySessionSettings(thread, host).catch((error) => log(`post-open ${thread.id}: ${error?.message ?? error}`))
    thread.hostConfig = launchConfig(thread)
    thread.hostKey = keyOf(thread.hostConfig)
    thread.remember()
    thread.save()
    setImmediate(() => { warnPermission(thread); warnFolder(thread, folderMessages) })
    // Defer warming the next spare briefly so an immediate first-message turn/start isn't racing a brand-new cold
    // `agy acp` boot (CPU + Google API calls). If no turn arrives (/clear, New session), warm it after the short delay;
    // if turn/start arrives first, it cancels this timer and finishTurn() warms the next spare once Turn 1 finishes.
    if (adapter?.spareHost && !closed && !runnerRole) {
      const timer = setTimeout(() => {
        if (thread.postCreateSpareTimer === timer) thread.postCreateSpareTimer = null
        if (!isThreadActive(thread) || thread.running) return
        warmSpare(thread)
      }, POST_CREATE_SPARE_DELAY_MS)
      timer.unref?.()
      thread.postCreateSpareTimer = timer
    }
    if (!thread.running) scheduleHostIdle(thread)
    return thread
  }

  /** What the agent says about a session's folder before it starts there (adapter.folderNotice: a string or a list). */
  function folderNotices(cwd) {
    let value = null
    try { value = adapter?.folderNotice?.(ctx, cwd) ?? null } catch {}
    return (Array.isArray(value) ? value : [value]).filter((message) => typeof message === 'string' && message)
  }

  /** The folder notices (what the agent ignores until the folder is trusted, project hooks it will run), once per thread. */
  function warnFolder(thread, messages) {
    if (!messages.length || thread.folderWarned) return
    thread.folderWarned = true
    for (const message of messages) notify('warning', { threadId: thread.id, message })
  }

  function applySettingsDraft(draft, params) {
    draft.draftId = randomUUID()
    draft.id = `pending-${draft.draftId}`
    const tools = toolSelectionOf(params)
    if (tools !== undefined) draft.tools = tools
    const custom = customizationOf(params)
    if (custom) draft.custom = { ...draft.custom, ...custom }
    if (typeof params?.codeDesktop?.dynamicWorkflows === 'boolean') draft.dynamicWorkflows = params.codeDesktop.dynamicWorkflows
    if (typeof params?.codeDesktop?.askBeforeWorkflow === 'boolean') draft.askBeforeWorkflow = params.codeDesktop.askBeforeWorkflow
    if (typeof params?.developerInstructions === 'string') draft.developerInstructions = cleanText(params.developerInstructions)
    if (typeof params?.model === 'string' && params.model) draft.model = params.model
    const effort = params?.effort ?? params?.config?.model_reasoning_effort
    if (typeof effort === 'string' && effort) draft.effort = effort
    permissionFrom(draft, params)
  }

  /** What a launch leaves to do once its process is gone (launch.onExit: Kimi's home overlay settles into the real home). */
  function settleOnExit(host, launch) {
    if (typeof launch?.onExit !== 'function') return
    // The exit promise, not the event: a new session's host has its exit listeners replaced once it becomes the thread's.
    void host.exit.then(() => { try { launch.onExit() } catch (error) { log(`after exit: ${error?.message ?? error}`) } })
  }

  // A warm agent process for the next new session (adapter.spareHost, only for an agent whose launch ignores the
  // session's settings: they go with session/new). Antigravity spends ~7 s on the first request a new `agy acp` process
  // answers, while later session/new calls take milliseconds, so every /clear and New session waited those 7 s. The
  // spare is warmed with a read-only session/list (no conversation is created), handed to the next thread/start whose
  // launch matches (folder, sandbox, writable roots, command and env), and stopped after SPARE_IDLE_MS unused.
  // adapter.spareAnyFolder: the agent takes the folder from session/new alone (agy acp: the shell's working directory,
  // project skills and AGENTS.md all follow the session's cwd, never the process's), so the folder is left out of the
  // match unless the sandbox profile names it (workspace-write: the folder is one of its writable roots). A New session
  // in another project then starts on the warm process instead of waiting for a cold `agy acp` (~2 s).
  // An idle spare costs memory only (agy acp sits at ~0% CPU), so it waits 30 minutes: a New session after a coffee
  // break still skips the cold start (each turn's end and each thread/start restart the wait).
  const SPARE_IDLE_MS = 30 * 60 * 1000
  const MAX_SPARES = 2
  const POST_CREATE_SPARE_DELAY_MS = 250
  // LRU pool: fingerprint → entry (oldest first, most recently added/touched last).
  const spares = new Map()
  let spareGen = 0
  const takingSpares = new Set()
  const spareFingerprint = (config, launch) => JSON.stringify([commandLine(program, launch.args), launch.env, config.sandbox, config.sandbox === 'workspace-write' ? config.writable : [], adapter?.spareAnyFolder && config.sandbox !== 'workspace-write' ? null : config.cwd])

  function clearPostCreateSpareTimer(thread) {
    if (!thread?.postCreateSpareTimer) return
    clearTimeout(thread.postCreateSpareTimer)
    thread.postCreateSpareTimer = null
  }

  function stopSpareEntry(entry) {
    if (!entry) return Promise.resolve()
    clearTimeout(entry.timer)
    entry.timer = null
    return entry.host.stop().catch(() => {}).finally(() => { try { fs.rmSync(entry.threadDir, { recursive: true, force: true }) } catch {} })
  }

  function dropSpare() {
    spareGen += 1
    const entries = [...spares.values(), ...takingSpares]
    spares.clear()
    takingSpares.clear()
    if (!entries.length) return Promise.resolve()
    return Promise.allSettled(entries.map(stopSpareEntry))
  }

  function touchSpares() {
    for (const entry of spares.values()) if (hostAlive(entry.host)) entry.touch()
  }

  function spawnSpareSync(source, gen) {
    if (closed || gen !== spareGen) return
    const draft = new Thread('pending', { cwd: source.cwd })
    draft.draftId = randomUUID()
    draft.id = `pending-${draft.draftId}`
    if (source.permission) draft.permission = { ...source.permission, writableRoots: [...(source.permission.writableRoots ?? [])] }
    const config = launchConfig(draft)
    const launch = adapter.launch(ctx, config)
    const fingerprint = spareFingerprint(config, launch)
    const existing = spares.get(fingerprint)
    if (existing && hostAlive(existing.host)) {
      if (config.threadDir !== existing.threadDir) { try { fs.rmSync(config.threadDir, { recursive: true, force: true }) } catch {} }
      spares.delete(fingerprint)
      spares.set(fingerprint, existing)
      existing.touch()
      return
    }
    if (existing) {
      spares.delete(fingerprint)
      void stopSpareEntry(existing)
    }
    while (spares.size >= MAX_SPARES) {
      const oldestKey = spares.keys().next().value
      const oldest = spares.get(oldestKey)
      spares.delete(oldestKey)
      // Evict asynchronously so starting the new spare is never blocked on the old process's shutdown grace period.
      void stopSpareEntry(oldest)
    }
    const wrapped = wrapLaunch(commandLine(program, launch.args), { profile: config.sandbox, writable: config.writable, agentPaths: [...adapter.agentPaths(agentEnv), stateDir, config.threadDir], profileFile: path.join(config.threadDir, 'agent.sb'), ...sandboxExtras() })
    const host = new AgentHost({ stopSignal: adapter?.stopSignal, command: wrapped.command, args: wrapped.args, env: { ...agentEnv, ...launch.env }, cwd: draft.cwd, clientCapabilities: adapter.clientCapabilities, handlers: hostHandlers(draft), log: serverLog, label: `${adapter.id}:spare` })
    settleOnExit(host, launch)
    const entry = { fingerprint, host, launch, threadDir: config.threadDir, sandboxed: wrapped.sandboxed, timer: null, claimed: false, started: null, ready: null }
    entry.touch = () => {
      clearTimeout(entry.timer)
      entry.timer = setTimeout(() => {
        if (spares.get(fingerprint) === entry) {
          spares.delete(fingerprint)
          void stopSpareEntry(entry)
        }
      }, SPARE_IDLE_MS)
      entry.timer.unref?.()
    }
    host.on('exit', () => {
      if (spares.get(fingerprint) === entry) {
        clearTimeout(entry.timer)
        spares.delete(fingerprint)
        try { fs.rmSync(entry.threadDir, { recursive: true, force: true }) } catch {}
      }
    })
    entry.started = host.start()
    entry.ready = (async () => {
      await entry.started
      if (entry.claimed || closed || !hostAlive(host)) return
      // Boot the agent backend using the guaranteed-empty threadDir so session/list never scans hundreds of old sessions.
      await host.call('session/list', { cwd: config.threadDir }, 60000)
    })()
    entry.ready.catch((error) => {
      if (entry.claimed) return
      log(`spare: ${error?.message ?? error}`)
      if (spares.get(fingerprint) === entry) {
        spares.delete(fingerprint)
        void stopSpareEntry(entry)
      }
    })
    spares.set(fingerprint, entry)
    entry.touch()
  }

  function warmSpare(source) {
    if (!adapter?.spareHost || closed || runnerRole || !source?.cwd) return
    try { if (!fs.existsSync(source.cwd)) return } catch { return }
    const gen = spareGen
    // Fast synchronous path when no async native-dep prep is needed (Antigravity): registers in `spares` immediately
    // with zero microtask race window before a concurrent thread/start calls takeSpare().
    if (!adapter.ensureNativeDeps) {
      try {
        requireAgent()
        spawnSpareSync(source, gen)
      } catch (error) {
        log(`spare: ${error?.message ?? error}`)
      }
      return
    }
    void (async () => {
      await prepare()
      if (closed || gen !== spareGen) return
      spawnSpareSync(source, gen)
    })().catch((error) => log(`spare: ${error?.message ?? error}`))
  }

  /** Pre-warm a spare on startup using an explicit hint or the most recent active folder and permission mode in the store. */
  function warmRecentSpare(hint = null) {
    if (!adapter?.spareHost || closed || runnerRole || !program.binary) return
    if (hint?.cwd && fs.existsSync(hint.cwd)) { warmSpare(hint); return }
    let best = null
    for (const id of store.ids()) {
      const meta = store.get(id)
      if (!meta || meta.deleted || meta.subagent || !meta.cwd) continue
      const ts = Math.max(meta.lastPromptAt ?? 0, meta.updatedAt ?? 0, meta.createdAt ?? 0)
      if (!best || ts > best.ts) best = { ts, cwd: meta.cwd, permission: meta.permission }
    }
    if (best && fs.existsSync(best.cwd)) warmSpare(best)
  }

  /** The warm spare when it fits this session's launch (it then belongs to target), else null. */
  async function takeSpare(target, config, launch, { discardDraftDir = true } = {}) {
    if (closed || !adapter?.spareHost) return null
    const fingerprint = spareFingerprint(config, launch)
    const entry = spares.get(fingerprint)
    if (!entry || !hostAlive(entry.host)) {
      if (entry) { spares.delete(fingerprint); void stopSpareEntry(entry) }
      return null
    }
    spares.delete(fingerprint)
    entry.claimed = true
    clearTimeout(entry.timer)
    entry.timer = null
    takingSpares.add(entry)
    try {
      // Wait only for ACP initialize (~60ms): if the warm-up's session/list already started booting the backend,
      // pipelining session/new|resume behind it shares that boot and answers sooner; if not sent yet, entry.claimed skips it.
      await entry.started
    } catch {
      takingSpares.delete(entry)
      void stopSpareEntry(entry)
      return null
    }
    const dropped = !takingSpares.delete(entry)
    if (closed || dropped || !hostAlive(entry.host)) {
      await stopSpareEntry(entry)
      return null
    }
    // The process reads its launch files from the spare's folder: the session keeps it as its launch folder.
    if (discardDraftDir && config.threadDir !== entry.threadDir) { try { fs.rmSync(config.threadDir, { recursive: true, force: true }) } catch {} }
    target.launchDir = entry.threadDir
    entry.host.handlers = hostHandlers(target)
    entry.host.removeAllListeners('exit')
    return entry
  }

  async function ensureHostForNew(draft, restarted = false) {
    await prepare()
    if (closed) throw new RpcError(SERVER_ERROR, 'Session closed.')
    const config = launchConfig(draft)
    const launch = adapter.launch(ctx, config)
    const warm = !restarted && adapter?.spareHost && spares.size > 0 ? await takeSpare(draft, config, launch, { discardDraftDir: true }) : null
    if (closed) {
      if (warm) await stopSpareEntry(warm)
      try { fs.rmSync(config.threadDir, { recursive: true, force: true }) } catch {}
      throw new RpcError(SERVER_ERROR, 'Session closed.')
    }
    if (warm) {
      draft.agentHome = warm.launch.agentHome ?? null
      draft.appToolsInLaunch = warm.launch.appToolsInLaunch === true
      draft.hostKey = keyOf(config)
      draft.sandboxed = warm.sandboxed
      try {
        const created = await warm.host.call('session/new', { cwd: draft.cwd, mcpServers: sessionMcpServers(draft, draft.appToolsSession, warm.host), ...additionalDirectoriesFor(warm.host, draft), ...sessionMetaFor(launchConfig(draft)) }, 120000)
        if (closed) throw new RpcError(SERVER_ERROR, 'Session closed.')
        if (!created?.sessionId) throw new Error('The agent did not return a session id.')
        return { host: warm.host, created }
      } catch (error) {
        log(`spare session/new failed, falling back to fresh host: ${error?.message ?? error}`)
        await stopSpareEntry(warm)
        draft.launchDir = null
        if (closed) throw error instanceof RpcError ? error : new RpcError(SERVER_ERROR, 'Session closed.')
        return ensureHostForNew(draft, true)
      }
    }
    draft.agentHome = launch.agentHome ?? null
    draft.appToolsInLaunch = launch.appToolsInLaunch === true
    const line = commandLine(program, launch.args)
    const wrapped = wrapLaunch(line, { profile: config.sandbox, writable: config.writable, agentPaths: [...adapter.agentPaths(agentEnv), stateDir, config.threadDir], profileFile: path.join(config.threadDir, 'agent.sb'), ...sandboxExtras() })
    const host = new AgentHost({ stopSignal: adapter?.stopSignal, command: wrapped.command, args: wrapped.args, env: { ...agentEnv, ...launch.env }, cwd: draft.cwd, clientCapabilities: adapter.clientCapabilities, handlers: hostHandlers(draft), log: serverLog, label: `${adapter.id}:new` })
    settleOnExit(host, launch)
    draft.hostKey = keyOf(config)
    draft.sandboxed = wrapped.sandboxed
    try {
      await host.start()
      if (closed) throw new RpcError(SERVER_ERROR, 'Session closed.')
      // As startHost: state filled in after the agent's first start (MiniMax's database) is read by one restart.
      let again = false
      if (!restarted && adapter.afterStart) { try { again = adapter.afterStart(ctx, launch) === true } catch (error) { log(`after start: ${error?.message ?? error}`) } }
      if (again) {
        await host.stop()
        return ensureHostForNew(draft, true)
      }
      const created = await host.call('session/new', { cwd: draft.cwd, mcpServers: sessionMcpServers(draft, draft.appToolsSession, host), ...additionalDirectoriesFor(host, draft), ...sessionMetaFor(config) }, 120000)
      if (closed) throw new RpcError(SERVER_ERROR, 'Session closed.')
      if (!created?.sessionId) throw new Error('The agent did not return a session id.')
      return { host, created }
    } catch (error) {
      void host.stop().catch(() => {}).finally(() => { if (closed) { try { fs.rmSync(config.threadDir, { recursive: true, force: true }) } catch {} } })
      throw agentError(error, host)
    }
  }

  /** Settle stale inProgress turns, items (except collabAgentToolCall) and plan steps loaded from disk history. */
  function settleInterruptedHistory(thread) {
    let changed = false
    for (const turn of thread.projector.turns) {
      if (turn.status === 'inProgress') {
        turn.status = 'interrupted'
        changed = true
      }
      for (const [index, item] of (turn.items ?? []).entries()) {
        if (item?.status !== 'inProgress' || item.type === 'collabAgentToolCall') continue
        turn.items[index] = { ...item, status: 'interrupted' }
        changed = true
      }
    }
    if (Array.isArray(thread.projector.plan) && thread.projector.plan.some((step) => step?.status === 'inProgress')) {
      thread.projector.plan = thread.projector.plan.map((step) => (step?.status === 'inProgress' ? { ...step, status: 'pending' } : step))
      changed = true
    }
    if (changed) thread.save()
  }

  const bumpCloseGen = (id) => threadCloseGen.set(id, (threadCloseGen.get(id) ?? 0) + 1)

  function cancelReleaseWhenSettled(thread) {
    if (!thread) return
    thread.releaseWhenIdle = false
    if (thread.releaseTimer) {
      clearInterval(thread.releaseTimer)
      thread.releaseTimer = null
    }
  }

  function evictThread(id, live, reason = 'Session closed.') {
    bumpCloseGen(id)
    clearHostIdleTimer(live)
    clearPostCreateSpareTimer(live)
    if (live?.agentLogTimer) {
      clearInterval(live.agentLogTimer)
      live.agentLogTimer = null
    }
    if (threads.get(id) === live) threads.delete(id)
    if (opening.get(id)?.thread === live) opening.delete(id)
    return closeThread(live, reason)
  }

  function assertOpenThread(thread) {
    if (!isThreadActive(thread)) throw new RpcError(SERVER_ERROR, 'Session is no longer open.')
    return thread
  }

  /** A known thread (loaded, in the index, or in the agent's own history). */
  async function openThread(id, { load = true } = {}) {
    const callerStartGen = threadCloseGen.get(id) ?? 0
    for (let attempt = 0; attempt < 8; attempt++) {
      if (closed) throw new RpcError(SERVER_ERROR, 'OpenClaude Desktop core stopped.')
      const live = threads.get(id)
      // Used again: a release that waited for background work no longer applies.
      if (live && !live.closing && !live.deleted) {
        cancelReleaseWhenSettled(live)
        live.openEpoch = (live.openEpoch ?? 0) + 1
        return live
      }
      const pendingOpen = opening.get(id)
      if (pendingOpen) {
        if (pendingOpen.thread && (pendingOpen.thread.closing || pendingOpen.thread.deleted || threads.get(id) !== pendingOpen.thread)) {
          if (opening.get(id) === pendingOpen) opening.delete(id)
          continue
        }
        const waited = await pendingOpen.promise.catch((error) => ({ __openError: error }))
        if (closed) throw new RpcError(SERVER_ERROR, 'OpenClaude Desktop core stopped.')
        if (waited && waited.__openError) {
          if (waited.__openError.__evicted) {
            if ((threadCloseGen.get(id) ?? 0) !== callerStartGen) throw waited.__openError
            continue
          }
          throw waited.__openError
        }
        if (isThreadActive(waited)) {
          cancelReleaseWhenSettled(waited)
          waited.openEpoch = (waited.openEpoch ?? 0) + 1
          return waited
        }
        if ((threadCloseGen.get(id) ?? 0) !== callerStartGen) {
          throw new RpcError(SERVER_ERROR, 'Session was closed while opening.')
        }
        continue
      }
      const pendingClose = closingById.get(id)
      if (pendingClose) {
        await pendingClose.catch(() => {})
        if (closed) throw new RpcError(SERVER_ERROR, 'OpenClaude Desktop core stopped.')
        continue
      }
      const openGen = threadCloseGen.get(id) ?? 0
      const entry = { thread: null, promise: null }
      const makeEvictedError = () => {
        const err = new RpcError(SERVER_ERROR, 'Session was closed while opening.')
        err.__evicted = true
        return err
      }
      entry.promise = (async () => {
        let meta = store.get(id)
        if (!store.has(id) || meta.deleted) {
          const found = (await listAgentSessions().catch(() => [])).find((session) => session.sessionId === id)
          if (closed) throw new RpcError(SERVER_ERROR, 'OpenClaude Desktop core stopped.')
          if ((threadCloseGen.get(id) ?? 0) !== openGen) throw makeEvictedError()
          meta = store.get(id)
          if (!found || meta.deleted) throw threadNotFound(id)
          meta = store.update(id, { cwd: found.cwd ?? os.homedir(), createdAt: found.createdAt ?? found.updatedAt ?? Date.now(), updatedAt: found.updatedAt ?? Date.now(), agentTitle: found.title ?? null, preview: found.preview ?? null, source: 'agent' })
        }
        if (closed) throw new RpcError(SERVER_ERROR, 'OpenClaude Desktop core stopped.')
        if (closingById.has(id)) {
          await closingById.get(id).catch(() => {})
          if (closed) throw new RpcError(SERVER_ERROR, 'OpenClaude Desktop core stopped.')
        }
        if ((threadCloseGen.get(id) ?? 0) !== openGen) throw makeEvictedError()
        meta = store.get(id)
        if (meta.deleted || meta.subagent) throw threadNotFound(id)
        const thread = new Thread(id, meta)
        thread.openEpoch = 1
        entry.thread = thread
        threads.set(id, thread)
        try {
          if (load && !thread.hasHistory) await replayHistory(thread)
          else if (thread.hasHistory && fillHistoryCommands(thread, { onlyBare: true })) thread.save()
        } catch (error) {
          if (threads.get(id) === thread) threads.delete(id)
          thread.suppress = false
          throw error
        }
        if (closed) {
          if (threads.get(id) === thread) threads.delete(id)
          throw new RpcError(SERVER_ERROR, 'OpenClaude Desktop core stopped.')
        }
        if (thread.closing || thread.deleted || threads.get(id) !== thread) throw makeEvictedError()
        try { settleInterruptedHistory(thread) } catch (error) { log(`history settle: ${error?.message ?? error}`) }
        try { dropRelayedItems(thread) } catch (error) { log(`relayed calls: ${error?.message ?? error}`) }
        try { await fillWorkflowAgents(thread) } catch (error) { log(`workflow agents: ${error?.message ?? error}`) }
        if (closed) {
          if (threads.get(id) === thread) threads.delete(id)
          throw new RpcError(SERVER_ERROR, 'OpenClaude Desktop core stopped.')
        }
        if (thread.closing || thread.deleted || threads.get(id) !== thread) throw makeEvictedError()
        try { linkSubagentItems(thread) } catch (error) { log(`sub-agent links: ${error?.message ?? error}`) }
        // A goal kept in the agent's own log (adapter.readGoal) shows once the session is open (after this request).
        if (adapter.readGoal) setTimeout(() => { try { if (!isThreadActive(thread)) return; const goal = adapter.readGoal(ctx, thread); if (goal) applyGoal(thread, goal) } catch {} }, 0).unref?.()
        return thread
      })().finally(() => {
        if (opening.get(id) === entry) opening.delete(id)
      })
      opening.set(id, entry)
      const opened = await entry.promise
      return assertOpenThread(opened)
    }
    throw new RpcError(SERVER_ERROR, `Session ${id} could not be opened.`)
  }

  /** Extracts the latest completed tool-based plan (e.g. update_steps / write_todos) from projected turns. */
  function planFromTurns(thread, turns) {
    if (!adapter.toolPlan) return null
    for (let t = (turns?.length ?? 0) - 1; t >= 0; t--) {
      const items = turns[t]?.items ?? []
      for (let i = items.length - 1; i >= 0; i--) {
        const item = items[i]
        if (!item || item.status !== 'completed') continue
        if (item.type !== 'dynamicToolCall' && item.type !== 'mcpToolCall') continue
        const syntheticCall = {
          toolCallId: item.id,
          title: item.title ?? item.tool ?? '',
          _meta: item.tool ? { toolName: item.tool } : undefined,
          rawInput: item.arguments ?? {},
          status: 'completed',
        }
        try {
          const entries = adapter.toolPlan(ctx, thread.id, syntheticCall)
          if (Array.isArray(entries)) return planSteps(entries)
        } catch {}
      }
    }
    return null
  }

  /** A session the bridge never projected: session/load replays it into Codex turns (then the process keeps it open). */
  async function replayHistory(thread) {
    const aborted = () => Boolean(closed || thread.closing || threads.get(thread.id) !== thread)
    await prepare()
    if (aborted()) return
    const config = launchConfig(thread)
    const launch = adapter.launch(ctx, config)
    thread.appToolsInLaunch = launch.appToolsInLaunch === true
    const line = commandLine(program, launch.args)
    const wrapped = wrapLaunch(line, { profile: config.sandbox, writable: config.writable, agentPaths: [...adapter.agentPaths(agentEnv), stateDir, config.threadDir], profileFile: path.join(config.threadDir, 'agent.sb'), ...sandboxExtras() })
    const host = new AgentHost({ stopSignal: adapter?.stopSignal, command: wrapped.command, args: wrapped.args, env: { ...agentEnv, ...launch.env }, cwd: thread.cwd, clientCapabilities: adapter.clientCapabilities, handlers: hostHandlers(thread), log: serverLog, label: `${adapter.id}:${thread.id.slice(0, 8)}` })
    thread.replayHost = host
    settleOnExit(host, launch)
    const projector = new ThreadProjector({ threadId: thread.id, cwd: thread.cwd, classify: (call) => adapter.classify?.(call, ctxForCwd(() => thread.cwd)) ?? null, commandResult: adapter.commandResult })
    let last = 0
    let replayedPlan = null
    const replayedUsage = { contextUsed: null, contextWindow: null }
    thread.suppress = true
    host.attach(thread.id, (update) => {
      last = Date.now()
      const filtered = adapter.filterUpdate ? adapter.filterUpdate(update, thread, { replay: true }) : { update }
      if (filtered.drop || filtered.child) return
      const u = filtered.update
      if (u?.sessionUpdate === 'usage_update') {
        if (Number.isFinite(u.used) && u.used > 0) replayedUsage.contextUsed = u.used
        if (Number.isFinite(u.size) && u.size > 0) replayedUsage.contextWindow = u.size
        return
      }
      const prevCall = (u?.sessionUpdate === 'tool_call' || u?.sessionUpdate === 'tool_call_update') && u.toolCallId
        ? projector.calls.get(u.toolCallId)?.call ?? null
        : null
      try { projector.apply(u, { replay: true, time: null }) } catch {}
      if (u?.sessionUpdate === 'plan' && Array.isArray(projector.plan)) {
        replayedPlan = projector.plan
      } else if ((u?.sessionUpdate === 'tool_call' || u?.sessionUpdate === 'tool_call_update') && u.status === 'completed' && adapter.toolPlan) {
        const fullCall = { ...prevCall, ...projector.calls.get(u.toolCallId)?.call, ...u }
        try {
          const entries = adapter.toolPlan(ctx, thread.id, fullCall)
          if (Array.isArray(entries)) replayedPlan = planSteps(entries)
        } catch {}
      }
    })
    try {
      await host.start()
      if (aborted()) { await host.stop(); return }
      adapter.beforeLoad?.(ctx, thread.id)
      const result = await host.call('session/load', { sessionId: thread.id, cwd: thread.cwd, mcpServers: sessionMcpServers(thread, thread.id, host), ...additionalDirectoriesFor(host, thread), ...sessionMetaFor(config) }, 180000)
      try { adapter.afterLoad?.(ctx, thread.id) } catch {}
      if (aborted()) { await host.stop(); return }
      // Gemini replays asynchronously after session/load answers: reset the quiet window after load returns.
      const answered = Date.now()
      last = Math.max(last, answered)
      while (hostAlive(host) && !aborted() && Date.now() - answered < REPLAY_WAIT_MS && Date.now() - Math.max(answered, last) < REPLAY_QUIET_MS) {
        await new Promise((resolve) => setTimeout(resolve, 100))
      }
      if (aborted()) { await host.stop(); return }
      projector.completeTurn({ time: null })
      thread.projector.turns = projector.turns.map((turn) => ({ ...turn, status: turn.status === 'inProgress' ? 'completed' : turn.status }))
      thread.projector.current = null
      fillHistoryCommands(thread)
      fillHistoryArguments(thread)
      let recoveredPlan = replayedPlan ?? (Array.isArray(projector.plan) ? projector.plan : null)
      if (recoveredPlan === null && adapter.toolPlan) recoveredPlan = planFromTurns(thread, thread.projector.turns)
      if (recoveredPlan !== null) thread.projector.plan = recoveredPlan.length ? foldIdlePlan(recoveredPlan) : null
      if (adapter.historyPlan) {
        try {
          const plan = await adapter.historyPlan(ctx, thread.id)
          if (Array.isArray(plan)) {
            if (plan.length) {
              const normalized = plan.every((entry) => typeof entry?.step === 'string' && !('content' in entry)) ? plan : planSteps(plan)
              thread.projector.plan = foldIdlePlan(normalized)
            } else {
              thread.projector.plan = null
            }
          }
        } catch (error) { log(`history plan: ${error?.message ?? error}`) }
      }
      if (!adapter.replaysAfterLoad) thread.suppress = false
      thread.host = host
      if (thread.replayHost === host) thread.replayHost = null
      thread.hostKey = keyOf(config)
      thread.hostConfig = config
      thread.sandboxed = wrapped.sandboxed
      thread.sessionReady = true
      host.on('exit', (info) => onHostExit(thread, host, info))
      host.attach(thread.id, (update) => onUpdate(thread, update))
      // Backfill historical usage and actual session model before afterSession so rememberModels does not fall back to the global default.
      let hist = null
      if (adapter.historyUsage) {
        try { hist = await adapter.historyUsage(ctx, thread.id, { thread, host }) ?? null } catch (error) { log(`history usage: ${error?.message ?? error}`) }
      } else if (adapter.id === 'antigravity' && adapter.turnUsage) {
        try { hist = adapter.turnUsage(null, { ctx, thread, since: 0 }) ?? null } catch (error) { log(`history usage: ${error?.message ?? error}`) }
      }
      if (hist && typeof hist === 'object') {
        const histTotal = normalizeUsage(hist.total ?? hist.usage)
        const histLast = normalizeUsage(hist.last) ?? histTotal
        if (histTotal && !thread.usage.total) thread.usage.total = { ...addUsage(null, histTotal) }
        if (histLast && !thread.usage.last) thread.usage.last = { ...addUsage(null, histLast) }
        if (!thread.model && typeof hist.model === 'string' && hist.model) thread.model = hist.model
        if (!thread.effort && typeof hist.effort === 'string' && hist.effort) thread.effort = hist.effort
      }
      let fill = null
      if (adapter.contextUsage) {
        try { fill = await adapter.contextUsage(ctx, thread.id, host) ?? null } catch {}
      }
      const contextUsed = Number.isFinite(fill?.used) && fill.used > 0
        ? fill.used
        : (Number.isFinite(hist?.contextUsed) && hist.contextUsed > 0 ? hist.contextUsed : replayedUsage.contextUsed)
      const contextWindow = Number.isFinite(fill?.size) && fill.size > 0
        ? fill.size
        : (Number.isFinite(hist?.contextWindow) && hist.contextWindow > 0 ? hist.contextWindow : replayedUsage.contextWindow)
      if (Number.isFinite(contextUsed) && contextUsed > 0) thread.usage.contextUsed = contextUsed
      if (Number.isFinite(contextWindow) && contextWindow > 0) thread.usage.contextWindow = contextWindow
      await afterSession(thread, host, result)
      if (aborted()) {
        if (thread.host === host) { thread.host = null; thread.hostKey = null; thread.sessionReady = false }
        await host.stop()
        return
      }
      thread.save()
      thread.remember()
      if (!thread.running) scheduleHostIdle(thread)
    } catch (error) {
      if (thread.replayHost === host) thread.replayHost = null
      void host.stop()
      if (aborted()) return
      throw agentError(error, host)
    } finally {
      if (thread.replayHost === host) thread.replayHost = null
    }
  }

  function hasRunningDelegates(thread) {
    return [...(thread?.delegates?.values() ?? [])].some((d) => d.status === 'running' || d.status === 'pendingInit')
  }

  function hasRunningWorkflows(thread) {
    return Boolean(thread?.detachedWorkflows?.size) || workflowItems(thread).some((entry) => entry.item.workflowRun.status === 'running')
  }

  /** Running background work of a loaded session (commands, delegates, detached prompts and workflows). */
  function hasBackgroundWork(thread) {
    if (thread.services.running().length) return true
    if (thread.detachedPrompt) return true
    if (hasRunningDelegates(thread)) return true
    if (hasRunningWorkflows(thread)) return true
    try { return Boolean(adapter.backgroundProcesses?.(thread, ctx)?.length) } catch { return false }
  }
  /** Close an unsubscribed session once its background work, turn and queue have settled (unless it is used again). */
  function releaseWhenSettled(thread) {
    if (!isThreadActive(thread)) return
    if (thread.releaseWhenIdle && thread.releaseTimer) return
    cancelReleaseWhenSettled(thread)
    thread.releaseWhenIdle = true
    const timer = setInterval(async () => {
      if (!thread.releaseWhenIdle || !isThreadActive(thread) || thread.releaseTimer !== timer) {
        clearInterval(timer)
        if (thread.releaseTimer === timer) thread.releaseTimer = null
        return
      }
      await refreshBackground(thread)
      if (!thread.releaseWhenIdle || !isThreadActive(thread) || thread.releaseTimer !== timer) {
        clearInterval(timer)
        if (thread.releaseTimer === timer) thread.releaseTimer = null
        return
      }
      let scheduled = false
      try { scheduled = Boolean(adapter.keepLoaded?.(thread)) } catch {}
      if (thread.running || thread.pending.size || thread.queue.length || thread.ensuring || scheduled || hasBackgroundWork(thread)) return
      cancelReleaseWhenSettled(thread)
      void evictThread(thread.id, thread)
    }, 5000)
    thread.releaseTimer = timer
    timer.unref?.()
  }

  /**
   * A change to the agent's own record of a session that its process must not hold meanwhile (sessionFeatures
   * profileOffline: Kimi's title and archive flag, written through its local server). An idle session's process is
   * stopped first (the next turn starts a new one); a session that is busy (a turn, background work, scheduled jobs)
   * gets it once its process has stopped, the latest change of each kind winning.
   */
  async function profileOp(id, run, kind) {
    const live = threads.get(id)
    const meta = store.has(id) ? store.get(id) : null
    const extra = { cwd: live?.cwd ?? meta?.cwd ?? null, launch: () => (live ? adapter.launch(ctx, launchConfig(live)) : null) }
    if (live && hostAlive(live.host) && !live.closing) {
      let scheduled = false
      try { scheduled = Boolean(adapter.keepLoaded?.(live)) } catch {}
      if (live.running || live.pending.size || live.queue.length || scheduled || hasBackgroundWork(live) || live.ensuring) {
        (live.profileOps ??= new Map()).set(kind, run)
        return
      }
      await stopHost(live)
    }
    try { await run(extra) } catch (error) { log(`${kind}: ${error?.message ?? error}`) }
  }

  /** Session changes held back while the agent's process ran (profileOp), now that it has stopped. */
  async function flushProfileOps(thread) {
    const ops = thread.profileOps
    if (!ops?.size || hostAlive(thread.host)) return
    thread.profileOps = null
    const extra = { cwd: thread.cwd, launch: () => adapter.launch(ctx, launchConfig(thread)) }
    for (const [kind, run] of ops) { try { await run(extra) } catch (error) { log(`${kind}: ${error?.message ?? error}`) } }
  }

  /** Archive or restore the session in the agent itself (adapter.archiveSession: Kimi). */
  function agentArchive(id, archived) {
    if (!adapter?.archiveSession) return Promise.resolve()
    const run = async (extra) => { await adapter.archiveSession(ctx, id, archived, extra); if (store.has(id)) store.update(id, { agentArchived: archived }) }
    if (adapter.sessionFeatures?.profileOffline) return profileOp(id, run, 'archive')
    return run({}).catch((error) => log(`archive: ${error?.message ?? error}`))
  }

  async function closeThread(thread, reason = 'Session closed.') {
    if (thread.closing) return thread.closing
    thread.compactPending = null
    cancelReleaseWhenSettled(thread)
    clearHostIdleTimer(thread)
    clearPostCreateSpareTimer(thread)
    clearInterval(thread.agentLogTimer)
    thread.agentLogTimer = null
    clearInterval(thread.subagentTimer)
    thread.subagentTimer = null
    clearInterval(thread.workflowTimer)
    thread.workflowTimer = null
    clearInterval(thread.childLogTimer)
    thread.childLogTimer = null
    clearTimeout(thread.liveUsage?.timer)
    if (thread.liveUsage) thread.liveUsage.timer = null
    clearTimeout(thread.agentTurn?.timer)
    if (thread.agentTurn) thread.agentTurn.timer = null
    clearTimeout(thread.backgroundIdleTimer)
    thread.backgroundIdleTimer = null
    thread.host?.sessions?.delete(thread.id)
    thread.replayHost?.sessions?.delete(thread.id)
    const closingPromise = (async () => {
      for (const entry of thread.pending.values()) entry.abort(reason)
      if (thread.prompt || thread.agentTurn) await interrupt(thread, { force: true })
      await thread.services.killAll()
      try { adapter.stopAllBackground?.(thread) } catch (error) { log(`stop background: ${error?.message ?? error}`) }
      const replay = thread.replayHost
      thread.replayHost = null
      if (replay && replay !== thread.host) await replay.stop().catch(() => {})
      await stopHost(thread)
      settleLiveDelegatesOnHostGone(thread, 'interrupted')
      await flushProfileOps(thread)
    })().finally(() => {
      if (closingById.get(thread.id) === closingPromise) closingById.delete(thread.id)
    })
    thread.closing = closingPromise
    closingById.set(thread.id, closingPromise)
    return closingPromise
  }

  // ------------------------------------------------------------ listing

  const AGENT_SESSIONS_CACHE_MS = 10_000
  let agentSessionsCache = null
  let agentSessionsInFlight = null
  function invalidateAgentSessionsCache() {
    agentSessionsCache = null
  }

  async function listSessionsOn(host) {
    if (!host.can('list')) return []
    const listed = []
    let cursor
    for (let page = 0; page < 20; page++) {
      const result = await host.call('session/list', cursor ? { cursor } : {}, 30000)
      for (const session of result?.sessions ?? []) listed.push({ sessionId: session.sessionId, cwd: session.cwd, title: session.title ?? null, preview: session._meta?.preview ?? null, createdAt: Date.parse(session._meta?.createdAt) || null, updatedAt: Date.parse(session.updatedAt) || null })
      cursor = result?.nextCursor
      if (!cursor) break
    }
    return listed
  }

  /** The agent's own sessions: ACP session/list when offered, else the adapter's reader. */
  async function listAgentSessions({ fresh = false } = {}) {
    requireAgent()
    if (!fresh && agentSessionsCache && Date.now() - agentSessionsCache.at < AGENT_SESSIONS_CACHE_MS) {
      return agentSessionsCache.rows
    }
    if (agentSessionsInFlight) return agentSessionsInFlight
    const pending = (async () => {
      let rows = null
      if (adapter.listSessions) {
        rows = await adapter.listSessions(ctx)
      } else {
        // When an adapter uses spareHost (Antigravity) and no utility host is already warm, reuse a live thread host
        // or warming spare instead of spawning a second cold `agy acp` process that competes for startup CPU/network.
        if (adapter.spareHost && !hostAlive(utilityInstance)) {
          const liveHost = [...threads.values()].find((thread) => !thread.closing && hostAlive(thread.host) && thread.sessionReady && thread.host.can('list'))?.host ?? null
          if (liveHost) {
            try { rows = await listSessionsOn(liveHost) } catch {}
          }
          if (rows === null && spares.size > 0) {
            const candidate = [...spares.values()].reverse().find((entry) => hostAlive(entry.host))
            if (candidate) {
              try {
                await candidate.started
                if (hostAlive(candidate.host) && candidate.host.can('list')) rows = await listSessionsOn(candidate.host)
              } catch {}
            }
          }
        }
        if (rows === null) rows = await withUtility(listSessionsOn)
      }
      if (!closed) agentSessionsCache = { at: Date.now(), rows }
      return rows
    })()
    agentSessionsInFlight = pending
    try {
      return await pending
    } finally {
      if (agentSessionsInFlight === pending) agentSessionsInFlight = null
    }
  }

  function threadObject(id, { child = null, parent = null, includeTurns = false, backfill = true } = {}) {
    let meta = store.get(id)
    const live = threads.get(id)
    const projector = child?.projector ?? live?.projector ?? null
    const turns = projector?.turns ?? (includeTurns ? store.readHistory(id)?.turns ?? [] : [])
    const createdMs = meta.createdAt ?? Date.now()
    const activity = Math.max(projector?.lastActivityMs ?? 0, meta.lastPromptAt ?? 0, meta.updatedAt ?? 0)
    const updatedMs = Math.max(createdMs, activity || createdMs)
    const parentThreadId = meta.parentThreadId ?? parent?.id ?? null
    let delegateActive = meta.delegateStatus === 'running' || meta.delegateStatus === 'pendingInit'
    // A delegate whose root session is not loaded or does not track it (e.g. after bridge restart or orphan): verify real state against the agent DB.
    const rootLive = meta.rootThreadId ? threads.get(meta.rootThreadId) : null
    if (!live && !child && meta.subagent && meta.delegate && delegateActive && (!rootLive || !rootLive.delegates?.has(id)) && adapter?.delegateState) {
      let verified = null
      try { verified = adapter.delegateState(ctx, id, { orphaned: true }) ?? null } catch {}
      if (verified && verified !== 'running' && verified !== 'pendingInit') {
        meta = store.update(id, { delegateStatus: verified })
        syncDelegateStats(rootLive, id, verified, { orphaned: true, announce: false })
        meta = store.get(id)
        delegateActive = false
      }
    }
    // Backfill agentStats/model once for historical settled delegates whose index.json entry predated stat recording.
    if (backfill && !live && !child && meta.subagent && meta.delegate && !delegateActive && adapter?.delegateFacts && !delegateBackfillTried.has(id) && (!meta.agentStats || !Number.isFinite(meta.agentStats.durationMs) || !meta.model)) {
      delegateBackfillTried.add(id)
      syncDelegateStats(rootLive, id, meta.delegateStatus || 'completed', { orphaned: true, announce: false })
      meta = store.get(id)
    }
    const status = live && !live.closing ? live.status() : child ? (child.projector.activeTurn ? { type: 'active', activeFlags: [] } : { type: 'idle' }) : meta.subagent ? (delegateActive ? { type: 'active', activeFlags: [] } : { type: 'idle' }) : { type: 'notLoaded' }
    const preview = projector?.preview || meta.preview || meta.name || meta.agentTitle || ''
    const codeDesktop = {
      ...(meta.pr && (meta.pr.number || meta.pr.url) ? { pr: meta.pr } : {}),
      ...(meta.delegate && meta.delegateStatus ? { delegateStatus: meta.delegateStatus } : {}),
      ...(meta.delegate && meta.agentStats ? { agentStats: meta.agentStats } : {}),
      ...(meta.delegate && adapter?.stopDelegate ? { stoppable: true } : {}),
    }
    return {
      id, sessionId: id,
      forkedFromId: meta.forkedFromId ?? null,
      parentThreadId,
      preview,
      ephemeral: false, section: null, sectionEnteredAt: null, projectId: null,
      historyMode: 'paginated',
      modelProvider: adapter?.id ?? 'acp',
      model: live?.model ?? meta.model ?? null,
      reasoningEffort: (live ? effortOf(live) : null) ?? meta.effort ?? null,
      createdAt: seconds(createdMs),
      updatedAt: seconds(updatedMs),
      recencyAt: seconds(updatedMs),
      status,
      path: null,
      cwd: meta.cwd ?? live?.cwd ?? '',
      cliVersion: `${adapter?.id ?? 'acp'} ${version}`,
      source: parentThreadId ? { subAgent: { thread_spawn: { parent_thread_id: parentThreadId, depth: 1, agent_nickname: meta.agentLabel ?? null, agent_role: null } } } : 'appServer',
      threadSource: null,
      agentNickname: parentThreadId ? meta.agentLabel ?? null : null,
      agentRole: null,
      gitInfo: null,
      name: meta.name ?? meta.agentTitle ?? null,
      turns: includeTurns ? turns.map((turn) => (projector ?? new ThreadProjector({ threadId: id })).snapshot(turn)) : [],
      ...(Object.keys(codeDesktop).length ? { codeDesktop } : {}),
    }
  }

  function sessionResponse(thread, { includeTurns = false } = {}) {
    return {
      thread: threadObject(thread.id, { includeTurns }),
      model: thread.model ?? currentModelOf(thread) ?? '',
      modelProvider: adapter.id,
      serviceTier: null,
      cwd: thread.cwd,
      instructionSources: [],
      approvalPolicy: thread.permission.approvalPolicy,
      approvalsReviewer: 'user',
      sandbox: sandboxPolicyOf(thread.permission, thread.cwd),
      reasoningEffort: effortOf(thread),
    }
  }

  function pageTurns(turns, { limit, sortDirection, cursor, itemsView = 'full' } = {}, projector) {
    const view = projector ?? new ThreadProjector({ threadId: '' })
    const ordered = turns.map((turn) => view.snapshot(turn, itemsView === 'notLoaded' ? 'notLoaded' : 'full'))
    if (sortDirection !== 'asc') ordered.reverse()
    const start = cursor ? Number.parseInt(String(cursor), 10) || 0 : 0
    const size = Number.isInteger(limit) && limit > 0 ? limit : 25
    return { data: ordered.slice(start, start + size), nextCursor: start + size < ordered.length ? String(start + size) : null, backwardsCursor: null }
  }

  /** Turns of a thread without loading its agent: live projection, stored history, or a replay. */
  async function turnsOf(id) {
    const live = threads.get(id)
    if (live) return live.projector.turns
    for (const thread of threads.values()) for (const child of thread.children.values()) if (child.id === id) return child.projector.turns
    const history = store.readHistory(id)
    if (history) return history.turns ?? []
    const meta = store.has(id) ? store.get(id) : null
    if (meta?.delegate && meta.rootThreadId) return delegateTurns(id, meta)
    const thread = await openThread(id)
    return thread.projector.turns
  }

  const RUNNER_FOLDERS_CACHE_MS = 3000
  let runnerFoldersCache = null

  /** Workflow runners' folders: {pid, dir, threads: index.json's threads}. */
  function runnerFolders() {
    const now = Date.now()
    let dirMtimeMs = -1
    try { dirMtimeMs = fs.statSync(runsDir).mtimeMs } catch {}
    if (dirMtimeMs < 0) {
      runnerFoldersCache = { at: now, dirMtimeMs: -1, subMtimes: [], folders: [] }
      return []
    }
    if (
      runnerFoldersCache
      && runnerFoldersCache.dirMtimeMs === dirMtimeMs
      && now - runnerFoldersCache.at < RUNNER_FOLDERS_CACHE_MS
      && runnerFoldersCache.subMtimes.every(([subDir, subMtime]) => {
        try { return fs.statSync(subDir).mtimeMs === subMtime } catch { return false }
      })
    ) {
      return runnerFoldersCache.folders
    }
    let names = []
    try { names = fs.readdirSync(runsDir) } catch { return [] }
    const subMtimes = []
    const folders = names.filter((name) => /^\d+$/.test(name)).map((name) => {
      const dir = path.join(runsDir, name)
      let subMtime = -1
      try { subMtime = fs.statSync(dir).mtimeMs } catch {}
      subMtimes.push([dir, subMtime])
      let threads = {}
      try { threads = JSON.parse(fs.readFileSync(path.join(dir, 'index.json'), 'utf8'))?.threads ?? {} } catch {}
      return { pid: Number(name), dir, threads: threads && typeof threads === 'object' ? threads : {} }
    })
    runnerFoldersCache = { at: now, dirMtimeMs, subMtimes, folders }
    return folders
  }
  const processAlive = (pid) => { try { process.kill(pid, 0); return true } catch (error) { return error?.code === 'EPERM' } }
  let lastSweep = 0
  /** Deletes the threads of workflow runners that are gone (their agent sessions too) and their folders. */
  async function sweepRunnerFolders() {
    if (runnerRole || Date.now() - lastSweep < 60000) return
    lastSweep = Date.now()
    let swept = false
    for (const folder of runnerFolders()) {
      if (folder.pid === process.pid || processAlive(folder.pid)) continue
      for (const [id, meta] of Object.entries(folder.threads)) {
        if (!meta || meta.deleted || meta.source === 'agent') continue
        try { await removeAgentSession(id, meta.agentCwd ?? meta.cwd ?? os.homedir()) } catch (error) { log(`workflow agent ${id}: ${error?.message ?? error}`) }
      }
      try { fs.rmSync(folder.dir, { recursive: true, force: true }); swept = true } catch {}
    }
    if (swept) runnerFoldersCache = null
  }

  /** Throwaway bridge sessions (side questions, model discovery, prompt preview) never belong in the sidebar. */
  function isEphemeralSession(session) {
    if (typeof session?.cwd !== 'string' || !session.cwd) return false
    return insideRoots([session.cwd], [
      path.join(stateDir, 'side'),
      path.join(stateDir, 'discover'),
      path.join(stateDir, 'utility'),
      path.join(stateDir, 'preview'),
    ])
  }

  async function listThreads(params) {
    const cwdFilter = params.cwd === undefined || params.cwd === null ? null : new Set([params.cwd].flat())
    const targetParentId = typeof params?.codeDesktop?.parentThreadId === 'string' && params.codeDesktop.parentThreadId
      ? params.codeDesktop.parentThreadId
      : null
    // Workflow agents' sessions (a runner's folder, live or not yet swept) are never the user's.
    const workflowAgents = new Set(runnerRole ? [] : runnerFolders().flatMap((folder) => Object.keys(folder.threads)))
    void sweepRunnerFolders().catch(() => {})
    const wantArchived = params.archived === true
    const kinds = Array.isArray(params.sourceKinds) ? params.sourceKinds : null
    const wantSub = kinds ? kinds.some((kind) => String(kind).startsWith('subAgent')) : Boolean(targetParentId)
    const wantMain = targetParentId ? Boolean(kinds?.some((kind) => !String(kind).startsWith('subAgent'))) : (!kinds || kinds.some((kind) => !String(kind).startsWith('subAgent')))
    // The agent's own sessions join the index (sessions started in its CLI show up too); external CLI sessions never have a parentThreadId.
    if (wantMain && !targetParentId) {
      try {
        for (const session of await listAgentSessions({ fresh: true })) {
          if (!session?.sessionId || store.has(session.sessionId) || workflowAgents.has(session.sessionId) || isEphemeralSession(session)) continue
          store.update(session.sessionId, { cwd: session.cwd ?? os.homedir(), createdAt: session.createdAt ?? session.updatedAt ?? Date.now(), updatedAt: session.updatedAt ?? Date.now(), agentTitle: session.title ?? null, preview: session.preview ?? null, source: 'agent' })
        }
      } catch (error) {
        log(`session list: ${error?.message ?? error}`)
      }
    }
    // The agent's own archive flag (adapter.sessionStates: Kimi's web UI and CLI archive sessions too): the more recent
    // change wins, here or there.
    if (wantMain && !targetParentId && adapter?.sessionStates) {
      let states = null
      try { states = adapter.sessionStates(ctx) } catch (error) { log(`session states: ${error?.message ?? error}`) }
      for (const [id, state] of states ?? []) {
        if (!store.has(id)) continue
        const meta = store.get(id)
        if (meta.deleted || meta.subagent) continue
        // meta.agentArchived: the agent's flag when last seen (or last set from here). A change on its side since then is
        // taken over; on first sight only an archive made there after the last change here is.
        const seen = meta.agentArchived
        if (seen === state.archived) continue
        const pending = threads.get(id)?.profileOps?.has('archive')
        const adopt = !pending && state.archived !== Boolean(meta.archived) && (seen !== undefined || (state.archived && (state.archivedAt ?? 0) > (meta.archiveChangedAt ?? 0)))
        store.update(id, { agentArchived: state.archived, ...(adopt ? { archived: state.archived, archiveChangedAt: Date.now() } : {}) })
        if (adopt) notify(state.archived ? 'thread/archived' : 'thread/unarchived', { threadId: id })
      }
    }
    let rows = store.ids().map((id) => [id, store.get(id)]).filter(([, meta]) => !meta.deleted && !meta.hidden && !isEphemeralSession(meta) && Boolean(meta.archived) === wantArchived)
    if (kinds) rows = rows.filter(([, meta]) => (meta.subagent ? wantSub : wantMain))
    else if (!targetParentId) rows = rows.filter(([, meta]) => !meta.subagent)
    if (targetParentId) rows = rows.filter(([, meta]) => meta.parentThreadId === targetParentId)
    if (cwdFilter) rows = rows.filter(([, meta]) => cwdFilter.has(meta.cwd))
    let data = rows.map(([id]) => threadObject(id)).filter((thread) => thread.preview || thread.name || threads.get(thread.id)?.projector.turns.length)
    const term = typeof params.searchTerm === 'string' ? params.searchTerm.trim().toLowerCase() : ''
    if (term) data = data.filter((thread) => `${thread.name ?? ''} ${thread.preview ?? ''}`.toLowerCase().includes(term))
    const key = params.sortKey === 'created_at' || params.sortKey === 'createdAt' ? 'createdAt' : 'updatedAt'
    data.sort((a, b) => b[key] - a[key] || b.createdAt - a.createdAt)
    if (params.sortDirection === 'asc') data.reverse()
    const start = params.cursor ? Number.parseInt(String(params.cursor), 10) || 0 : 0
    const size = Number.isInteger(params.limit) && params.limit > 0 ? params.limit : 50
    return { data: data.slice(start, start + size), nextCursor: start + size < data.length ? String(start + size) : null, backwardsCursor: null }
  }

  // ------------------------------------------------------------ catalog

  /** When the agent's config file last changed (adapter.configModels: Kimi reads its models from it only at launch). */
  function modelConfigChangedAt() {
    if (!adapter?.configModels || !adapter.configFile) return 0
    try { return fs.statSync(adapter.configFile(agentEnv)).mtimeMs } catch { return 0 }
  }

  /**
   * model/list rows from every open session, the newest first (its default and rows win): an older session's process
   * may not know a model added since it started. A config change after the newest session opened (adapter.configModels)
   * adds the config's own models, and the idle sessions that predate it start a fresh process at their next turn.
   */
  function liveModels() {
    const live = [...threads.values()].filter((thread) => !thread.closing && (thread.acp.models || thread.acp.configOptions)).sort((a, b) => (b.sessionOpenedAt ?? 0) - (a.sessionOpenedAt ?? 0))
    if (!live.length) return null
    const rows = new Map()
    for (const [index, thread] of live.entries()) for (const row of modelsFromSession(thread)) if (!rows.has(row.id)) rows.set(row.id, { ...row, isDefault: index === 0 ? row.isDefault : false })
    const changed = modelConfigChangedAt()
    if (changed && changed > (live[0].sessionOpenedAt ?? 0)) {
      try { for (const model of adapter.modelCatalog?.(ctx) ?? []) if (model?.id && !rows.has(model.id)) rows.set(model.id, { ...model, isDefault: false }) } catch (error) { log(`model catalog: ${error?.message ?? error}`) }
      for (const thread of live) if (!thread.running && (thread.sessionOpenedAt ?? 0) < changed) thread.hostKey = 'stale'
    }
    return [...rows.values()]
  }

  async function modelList() {
    // 'modelRows': rows whose efforts are per model (an older 'models' cache copied one model's efforts to all).
    let models = store.cache.modelRows
    // A config edited since the cached discovery (adapter.configModels) is discovered again.
    const changed = modelConfigChangedAt()
    if (changed && store.cache.modelRowsConfigAt !== changed) models = null
    const fromLive = liveModels()
    const live = Boolean(fromLive?.length)
    if (live) models = fromLive
    if (!Array.isArray(models) || !models.length) {
      // Discover once: a throwaway session in the bridge's own folder, removed again (or, for an agent
      // that cannot delete sessions, kept out of its history by an ephemeral launch).
      let ephemeral = null
      try {
        const discoverOn = async (host, cwd, isEphemeral) => {
          const created = await host.call('session/new', { cwd, mcpServers: [] }, 60000)
          if (created?.sessionId) store.update(created.sessionId, { deleted: true, hidden: true })
          const probe = { acp: { models: created.models ?? null, configOptions: created.configOptions ?? null } }
          await probeModelEfforts(host, created.sessionId, probe)
          const found = modelsFromSession(probe)
          if (found.length) { store.setCache('modelRows', found); if (changed) store.setCache('modelRowsConfigAt', changed) }
          if (!isEphemeral) void removeAgentSession(created.sessionId, cwd).catch(() => {})
          return found
        }
        if (adapter.sessionFeatures?.ownHome || adapter.sessionFeatures?.deleteHistory === false) {
          await prepare()
          const dir = path.join(stateDir, 'discover')
          fs.rmSync(dir, { recursive: true, force: true })
          fs.mkdirSync(dir, { recursive: true })
          const launch = adapter.launch(ctx, { threadDir: dir, ephemeral: true, sandbox: 'read-only' })
          // Read-only, as a side question runs: a throwaway home may write only itself (never the user's dotfiles).
          const line = wrapLaunch(commandLine(program, launch.args), { profile: 'read-only', writable: [], agentPaths: [...adapter.agentPaths(agentEnv), stateDir, dir], profileFile: path.join(stateDir, 'discover.sb'), ...sandboxExtras() })
          ephemeral = new AgentHost({ stopSignal: adapter?.stopSignal, command: line.command, args: line.args, env: { ...agentEnv, ...launch.env }, cwd: dir, clientCapabilities: {}, log: serverLog, label: `${adapter.id}-discover` })
          await ephemeral.start()
          models = await discoverOn(ephemeral, dir, true)
        } else {
          models = await withUtility((host) => discoverOn(host, path.join(stateDir, 'utility'), false))
        }
      } catch (error) {
        log(`model discovery: ${error?.message ?? error}`)
      } finally {
        if (ephemeral) void ephemeral.stop().finally(() => fs.rmSync(path.join(stateDir, 'discover'), { recursive: true, force: true }))
      }
    }
    const catalog = modelCatalog()
    if (!Array.isArray(models) || !models.length) {
      // No session could be opened: the adapter's configured models (Kimi's config.toml gives their efforts too).
      const fallback = adapter.fallbackModels?.(ctx) ?? []
      models = (fallback.length ? fallback : [...catalog.values()]).map((model, index) => ({ ...model, isDefault: model.isDefault ?? index === 0 }))
    }
    const anyDefault = models.some((model) => model.isDefault)
    const rows = models.map((model, index) => {
      const isDefault = model.isDefault || (!anyDefault && index === 0)
      // Each row's own efforts (what a session on that model offers), recorded or from the adapter's catalog.
      const info = live ? model : { ...model, ...modelInfo(null, model.id, catalog) }
      const efforts = Array.isArray(info.efforts) ? info.efforts : []
      const listed = catalog.get(model.id) ?? {}
      let own = null
      try { own = adapter.inputModalities?.(ctx, model.id) ?? null } catch {}
      const modalities = Array.isArray(info.inputModalities) ? info.inputModalities : Array.isArray(listed.inputModalities) ? listed.inputModalities : Array.isArray(own) ? own : ['text', ...(adapter.images !== false ? ['image'] : [])]
      return {
        id: model.id, model: model.id, upgrade: null, upgradeInfo: null, availabilityNux: null,
        displayName: model.name ?? listed.name ?? model.id, description: model.description || listed.description || '', modelSpecialty: null, hidden: false,
        supportedReasoningEfforts: efforts.map((effort) => ({ reasoningEffort: effort.id, description: effort.name ?? effort.id })),
        defaultReasoningEffort: efforts.length ? (efforts.some((effort) => effort.id === info.defaultEffort) ? info.defaultEffort : efforts[0].id) : null,
        inputModalities: modalities,
        supportsPersonality: false, multiAgentVersion: null, additionalSpeedTiers: [], serviceTiers: [], defaultServiceTier: null,
        isDefault,
        provider: adapter.id, contextWindow: model.contextWindow ?? listed.contextWindow ?? adapter.contextWindow?.(model.id) ?? null,
      }
    })
    // The agent's own presentation of its menu (adapter.presentModels: Gemini's names, order and main/overflow sections).
    if (adapter.presentModels) { try { return adapter.presentModels(rows) } catch (error) { log(`present models: ${error?.message ?? error}`) } }
    return rows
  }

  async function removeAgentSession(sessionId, cwd, options) {
    if (adapter.deleteSession) return adapter.deleteSession(ctx, sessionId, cwd, options)
    return withUtility(async (host) => {
      if (host.can('delete')) { await host.call('session/delete', { sessionId }, 30000); return true }
      return false
    })
  }

  /** The agent's own usage records (sessions run outside OpenClaude Desktop) folded into the ledger; OpenClaude Desktop's threads count once. */
  function mergeAgentUsage() {
    if (!adapter?.usageRecords) return
    // The workflow runner's sessions reach the ledger through its usage inbox: never counted again from the agent's records.
    ledger.absorbInbox()
    const workflowAgents = new Set(runnerFolders().flatMap((folder) => Object.keys(folder.threads)))
    ledger.mergeExternal((cursor) => adapter.usageRecords(ctx, cursor), (sessionId) => store.has(sessionId) || threads.has(sessionId) || workflowAgents.has(sessionId))
  }

  function skillsList(params) {
    const cwds = Array.isArray(params.cwds) && params.cwds.length ? params.cwds : [os.homedir()]
    const commands = [...threads.values()].find((thread) => thread.commands.length)?.commands ?? store.cache.commands ?? []
    return {
      data: cwds.map((cwd) => {
        let skills = []
        const errors = []
        try { skills = adapter.skills?.(ctx, cwd) ?? [] } catch (error) { errors.push({ path: cwd, message: error?.message ?? String(error) }) }
        const known = new Set(skills.map((skill) => skill.name))
        // An agent that also lists each skill as a command of its own (Kimi's skill:<name>): one row per skill.
        if (adapter.skillCommandPrefix) for (const skill of skills) known.add(`${adapter.skillCommandPrefix}${skill.name}`)
        // …or under a name of its own (Qwen's extension skills, '<extension>:<skill>').
        if (adapter.skillCommandName) for (const skill of skills) { try { const name = adapter.skillCommandName(skill); if (name) known.add(name) } catch {} }
        // The agent's custom commands (Gemini's TOML files): slash-menu rows the bridge expands at turn/start.
        let custom = []
        try { custom = adapter.commands?.(ctx, cwd) ?? [] } catch (error) { errors.push({ path: cwd, message: error?.message ?? String(error) }) }
        // MCP prompts the agent runs as slash commands (adapter.mcpPrompts), after its own commands.
        custom = [...custom, ...promptCommandsCached(cwd)]
        const customRows = custom.filter((command) => !known.has(command.name)).map((command) => {
          known.add(command.name)
          const isFile = typeof command.file === 'string' && path.isAbsolute(command.file)
          const rowPath = isFile ? command.file : `command:${String(command.file || command.name)}`
          const template = typeof command.prompt === 'string' && command.prompt.trim()
            ? command.prompt
            : command.mcpPrompt
              ? `MCP prompt \`${command.mcpPrompt.name}\` from connector \`${command.mcpPrompt.server}\`${command.argumentHint ? `\n\nArguments: \`${command.argumentHint}\`` : ''}${command.description ? `\n\n${command.description}` : ''}`
              : command.description || null
          return {
            name: command.name, description: command.description ?? '', path: rowPath, scope: command.scope ?? 'user',
            enabled: true, toggleable: false, userInvocable: true, modelInvocable: false,
            pluginId: command.extension ?? null, command: true, argumentHint: command.argumentHint ?? null,
            ...(template ? { codeDesktop: { template } } : {}),
          }
        })
        return { cwd, skills: [...skills, ...customRows, ...commandSkills(commands, known)], errors }
      }),
    }
  }

  /**
   * MCP prompts as slash commands (adapter.mcpPrompts: Gemini CLI's TUI offers every connected server's prompts,
   * which its ACP mode does not): each enabled server's prompts/list, named as Gemini names them (spaces → '-'; a
   * name another command already has gets '<server>.' before it). Read in the background and kept a minute per folder;
   * the slash menu refreshes (skills/changed) when they change.
   */
  const promptCommandCache = new Map()
  function promptCommandsCached(cwd) {
    if (!adapter?.mcpPrompts) return []
    const key = cwd ?? ''
    const hit = promptCommandCache.get(key)
    if (!hit || (Date.now() - hit.at > 60000 && !hit.pending)) void refreshPromptCommands(cwd)
    return hit?.commands ?? []
  }
  function refreshPromptCommands(cwd) {
    if (!adapter?.mcpPrompts) return Promise.resolve([])
    const key = cwd ?? ''
    const hit = promptCommandCache.get(key)
    if (hit?.pending) return hit.pending
    const pending = (async () => {
      const servers = mcpServersFor(cwd).filter((server) => !server.disabled && !server.trustRequired && !server.disabledReason).map(withAgentAuth)
      const found = await Promise.all(servers.map(async (server) => ((await probeMcpServer(server, { prompts: true, signal: mcpProbeAbort.signal }).catch(() => null))?.prompts ?? []).map((prompt) => ({ server, prompt }))))
      let taken = new Set()
      try { taken = new Set((adapter.commands?.(ctx, cwd) ?? []).map((command) => command.name)) } catch {}
      const commands = []
      for (const { server, prompt } of found.flat()) {
        let name = String(prompt.name).trim().replace(/\s+/g, '-')
        if (taken.has(name)) name = `${server.name}.${name}`
        if (!name || taken.has(name)) continue
        taken.add(name)
        commands.push({
          name, description: `${String(prompt.description || `Invoke prompt ${prompt.name}`).replace(/\s+/g, ' ').slice(0, 100)} (${server.name})`, file: `mcp-prompt:${server.name}/${prompt.name}`, scope: 'user', extension: server.extension ?? null,
          argumentHint: Array.isArray(prompt.arguments) && prompt.arguments.length ? prompt.arguments.map((arg) => `--${arg.name}=…`).join(' ') : null,
          mcpPrompt: { server: server.name, name: prompt.name, arguments: Array.isArray(prompt.arguments) ? prompt.arguments : [] },
        })
      }
      const changed = JSON.stringify(commands.map((command) => [command.name, command.description])) !== JSON.stringify((hit?.commands ?? []).map((command) => [command.name, command.description]))
      promptCommandCache.set(key, { at: Date.now(), commands })
      if (changed) notify('skills/changed', {})
      return commands
    })().catch((error) => {
      log(`MCP prompts: ${error?.message ?? error}`)
      promptCommandCache.set(key, { at: Date.now(), commands: hit?.commands ?? [] })
      return hit?.commands ?? []
    })
    promptCommandCache.set(key, { at: hit?.at ?? 0, commands: hit?.commands ?? [], pending })
    return pending
  }

  /** An MCP prompt command's turn: the server expands it (prompts/get) with the arguments typed after it. */
  async function expandPromptCommand(thread, command, args) {
    const parsed = parsePromptArgs(args, command.mcpPrompt.arguments)
    if (parsed instanceof Error) return { reply: `/${command.name}: ${parsed.message}` }
    const server = mcpServersFor(thread.cwd).find((entry) => entry.name === command.mcpPrompt.server)
    if (!server) return { reply: `/${command.name}: the connector ${command.mcpPrompt.server} is no longer configured.` }
    const answer = await getMcpPrompt(withAgentAuth(server), command.mcpPrompt.name, parsed, { signal: mcpProbeAbort.signal })
    const text = promptText(answer)
    if (!text) return { reply: `/${command.name}: ${server.name} returned an empty prompt.` }
    return text
  }

  function mcpServersFor(cwd) {
    try { return adapter.mcpServers?.(ctx, cwd) ?? [] } catch (error) { log(`MCP config: ${error?.message ?? error}`); return [] }
  }

  /** A remote server with the agent's stored sign-in (Gemini's MCP OAuth tokens): probed as the agent connects. */
  function withAgentAuth(server) {
    if (!server.url) return server
    let auth = null
    try { auth = adapter.mcpAuth?.(ctx, server) ?? null } catch (error) { log(`MCP auth ${server.name}: ${error?.message ?? error}`) }
    return auth?.headers ? { ...server, headers: { ...server.headers, ...auth.headers }, oauthToken: true } : server
  }

  /**
   * mcpServer/oauth/login on an agent that signs in on request: the page it answers, then a watch of its sign-in
   * (adapter.mcpLoginStatus, every 2 s for 10 minutes) that ends in Codex's mcpServer/oauthLogin/completed. Idle
   * threads relaunch so the new tokens reach them.
   */
  /**
   * The connector a sign-in or sign-out names, looked up with the session's folder (params.threadId, else an absolute
   * params.cwd) so a project's own connectors are found too.
   */
  function mcpServerNamed(params) {
    if (typeof params?.name !== 'string') return { server: null, threadId: null }
    const threadId = typeof params.threadId === 'string' && params.threadId ? params.threadId : null
    const cwd = threadId ? threads.get(threadId)?.cwd ?? store.get(threadId)?.cwd ?? null : typeof params.cwd === 'string' && path.isAbsolute(params.cwd) ? params.cwd : null
    return { server: mcpServersFor(cwd).find((entry) => entry.name === params.name) ?? null, threadId }
  }

  /**
   * Where the agent runs a connector's sign-in (adapter.mcpLogin / mcpLogout): a user connector on the utility host
   * (null), a project's own on that session's process, which runs in the project and so knows it.
   */
  async function mcpManageHost(server, threadId) {
    if (server.source !== 'project') return null
    const thread = threadId ? await openThread(threadId).catch(() => null) : null
    if (!thread) throw new RpcError(METHOD_NOT_FOUND, adapter.mcpSignInHint?.(server) || `${adapter.name} signs in to ${server.name} itself the first time it uses it.`)
    return hostAlive(thread.host) && thread.sessionReady ? thread.host : ensureHost(thread, { keepRunning: true })
  }

  const mcpLogins = new Map()
  async function mcpLogin(server, threadId = null) {
    const host = await mcpManageHost(server, threadId)
    const result = await adapter.mcpLogin(ctx, server, { host })
    const watch = Symbol(server.name)
    mcpLogins.set(server.name, watch)
    void (async () => {
      const deadline = Date.now() + 10 * 60000
      let outcome = null
      while (!closed && Date.now() < deadline && mcpLogins.get(server.name) === watch) {
        await new Promise((resolve) => { const t = setTimeout(resolve, 2000); t.unref?.() })
        if (closed || mcpLogins.get(server.name) !== watch) return
        try { outcome = await adapter.mcpLoginStatus?.(ctx, server, { host: hostAlive(host) ? host : null }) } catch (error) { log(`MCP sign-in ${server.name}: ${error?.message ?? error}`) }
        if (outcome?.state === 'succeeded' || outcome?.state === 'failed') break
      }
      if (mcpLogins.get(server.name) !== watch) return
      mcpLogins.delete(server.name)
      const success = outcome?.state === 'succeeded'
      if (success) staleAll()
      notify('mcpServer/oauthLogin/completed', { name: server.name, threadId, success, ...(success ? {} : { error: outcome?.error || `${adapter.name} didn’t finish signing in to ${server.name}.` }) })
    })()
    return { authorizationUrl: result.authorizationUrl }
  }

  async function mcpStatusList(params) {
    const threadId = typeof params?.threadId === 'string' && params.threadId ? params.threadId : null
    const cwd = threadId ? threads.get(threadId)?.cwd ?? store.get(threadId)?.cwd ?? null : typeof params?.cwd === 'string' && path.isAbsolute(params.cwd) ? params.cwd : null
    const servers = mcpServersFor(cwd).map(withAgentAuth)
    const statuses = await Promise.all(servers.map(async (server) => {
      // A project server of an untrusted folder (Kimi): the agent won't load it, so it is never run here either; the
      // row says what it would launch and that the folder needs trusting (codeDesktop/workspace/trust).
      if (server.trustRequired) return { ...mcpServerStatus(server, { runtimeStatus: 'disabled' }), authStatus: 'unsupported',
        error: `${adapter.name} loads this folder’s connectors only after you trust the folder.`,
        codeDesktop: { trustRequired: true, cwd, launch: server.url ? server.url : [server.command, ...(server.args ?? [])].join(' ') } }
      // A server the agent will not load (Gemini: blocked by mcp.allowed / mcp.excluded or the organization): off, with why.
      if (server.disabledReason) return { ...mcpServerStatus(server, { runtimeStatus: 'disabled' }), error: server.disabledReason, codeDesktop: { blocked: server.blocked ?? 'settings', launch: server.url ? server.url : [server.command, ...(server.args ?? [])].join(' ') } }
      const status = mcpServerStatus(server, await probeMcpServer(server, { signal: mcpProbeAbort.signal }).catch((error) => ({ runtimeStatus: 'failed', error: error?.message })))
      // The agent signs in to MCP servers itself: no Sign in here (it would only fail), but how to do it.
      // An agent that runs the sign-in on request (adapter.mcpLogin: Qwen) keeps Sign in.
      if (status.authStatus === 'notLoggedIn' && !adapter.mcpLogin) return { ...status, authStatus: 'unsupported', error: adapter.mcpSignInHint?.(server) ?? `${adapter.name} signs in to ${server.name} itself the first time it uses it.` }
      return status
    }))
    return { data: statuses.sort((a, b) => a.name.localeCompare(b.name)), nextCursor: null }
  }

  async function toolsList(params) {
    const cwd = params?.threadId ? threads.get(params.threadId)?.cwd : params?.cwd
    const servers = mcpServersFor(cwd ?? null).filter((server) => !server.trustRequired).map(withAgentAuth)
    const probes = await Promise.all(servers.map((server) => probeMcpServer(server, { signal: mcpProbeAbort.signal }).catch(() => null)))
    const summary = (text) => (typeof text === 'string' ? text.trim().split('\n')[0].slice(0, 200) : '')
    // A tool the agent's own settings keep off (Kimi's [tools] enabled / disabled): disabledReason says so, and the
    // session's switch cannot turn it on.
    const offReason = (name, mcp = null) => { try { return adapter.toolOffReason?.(ctx, name, mcp) ?? null } catch (error) { log(`tool policy: ${error?.message ?? error}`); return null } }
    const withReason = (row, reason) => (reason ? { ...row, disabledReason: reason } : row)
    return {
      tools: (adapter.builtinTools?.(ctx) ?? []).map((tool) => withReason({ name: tool.name, kind: tool.name === 'skill' || tool.name === 'Skill' || tool.name === 'activate_skill' ? 'skill' : 'builtin', description: summary(tool.description) }, tool.disabledReason ?? null)).sort((a, b) => a.name.localeCompare(b.name)),
      servers: servers.map((server, index) => ({ name: server.name, tools: (probes[index]?.tools ?? []).map((tool) => withReason({ name: `mcp__${server.name}__${tool.name}`, tool: tool.name, description: summary(tool.description) }, offReason(`mcp__${server.name}__${tool.name}`, { server: server.name, tool: tool.name }))).sort((a, b) => a.tool.localeCompare(b.tool)) })).sort((a, b) => a.name.localeCompare(b.name)),
    }
  }

  /** The signed-in account's profile from the agent's service (Kimi: name, membership, region), cached a while. */
  async function profileOf(info) {
    if (!adapter.accountProfile || info.kind !== 'oauth') return null
    const fresh = accountProfile && Date.now() - accountProfile.at < (accountProfile.value ? 600000 : 60000)
    if (!fresh) {
      let value = null
      try { value = await adapter.accountProfile(ctx, info) } catch (error) { log(`account profile: ${error?.message ?? error}`) }
      accountProfile = { at: Date.now(), value }
    }
    return accountProfile.value
  }

  async function accountRead() {
    if (!adapter) return { account: null, requiresOpenaiAuth: false }
    let info
    // lastCwd: the folder of the session last started or opened (an agent that reads a project .env, Gemini, counts it).
    try { info = adapter.account(ctx, { cwd: lastCwd }) } catch (error) { info = { kind: null, label: adapter.name, hint: error?.message } }
    const profile = await profileOf(info)
    if (profile) info = { ...info, ...Object.fromEntries(Object.entries(profile).filter(([, value]) => value !== null && value !== undefined && value !== '')) }
    // An account sign-in is Codex's 'chatgpt' account shape; its plan only when the agent names one (no 'unknown' row).
    const plan = typeof info.plan === 'string' && info.plan && info.plan !== 'unknown' ? info.plan : null
    const account = info.kind === 'oauth' ? { type: 'chatgpt', email: info.email ?? null, planType: plan } : info.kind === 'apiKey' ? { type: 'apiKey' } : null
    return {
      account,
      // The agent answers only with a sign-in or a key it can find: without one, it needs a sign-in (Codex's field).
      requiresOpenaiAuth: !account,
      // Bridge extension: the agent's own account facts for the account menu (Codex readers ignore it).
      codeDesktop: {
        core: adapter.id, coreName: adapter.name, label: info.label ?? adapter.name, kind: info.kind ?? null, email: info.email ?? null,
        detail: info.detail ?? null, method: info.method ?? null, hint: info.hint ?? null,
        canSignIn: Boolean(adapter.login || adapter.connectProvider),
        canSignOut: Boolean(adapter.logout) && (info.canSignOut === true || (info.canSignOut !== false && (info.kind === 'oauth' || (info.kind === 'apiKey' && info.detail === 'Saved in OpenClaude Desktop')))),
        signInType: adapter.login?.type ?? null,
      },
    }
  }

  // account/rateLimits/updated after turns (rate-limit-watch.js, shared with the ZCode bridge).
  const quotaWatch = new RateLimitWatch({ read: () => rateLimits({ force: true }), notify, log })
  let rateLimitsPending = null
  let rateLimitsEpoch = 0

  function formatRateLimits(snapshot) {
    const empty = { limitId: null, limitName: null, normalModelSlug: null, primary: null, secondary: null, credits: null, individualLimit: null, spendControlReached: null, planType: null, rateLimitReachedType: null }
    // The plan the account's profile names (Kimi's membership) when the limits carry none.
    if (snapshot && !snapshot.planType && accountProfile?.value?.plan) snapshot = { ...snapshot, planType: accountProfile.value.plan }
    // snapshot.extra: further buckets of the same account (Kimi's monthly limit, Antigravity's Claude/GPT group), keyed by their own limitId.
    const extra = Array.isArray(snapshot?.extra) ? snapshot.extra.filter((entry) => entry && typeof entry.limitId === 'string') : []
    const resetCredits = snapshot?.rateLimitResetCredits ?? null
    const ordinaryUsageAllowed = typeof snapshot?.ordinaryUsageAllowed === 'boolean' ? snapshot.ordinaryUsageAllowed : null
    if (snapshot) {
      snapshot = { ...snapshot }
      delete snapshot.extra
      delete snapshot.rateLimitResetCredits
      delete snapshot.ordinaryUsageAllowed
      delete snapshot.hasBankedResetInfo
    }
    const rateLimits = snapshot ? { ...empty, ...snapshot } : empty
    const byId = snapshot ? { [snapshot.limitId ?? adapter.id]: rateLimits, ...Object.fromEntries(extra.map((entry) => [entry.limitId, { ...empty, ...entry }])) } : null
    return { ordinaryUsageAllowed, rateLimits, rateLimitsByLimitId: byId, rateLimitResetCredits: resetCredits, accountId: null, rateLimitUpsell: null }
  }

  let rateLimitsPendingIncludesResets = false
  async function rateLimits({ force = false, includeResetCredits = false } = {}) {
    if (!force && rateLimitsPending && (!includeResetCredits || rateLimitsPendingIncludesResets)) return rateLimitsPending
    const run = (async () => {
      let snapshot = null
      try { snapshot = (await adapter?.rateLimits?.(ctx, { force, includeResetCredits })) ?? null } catch (error) { log(`rate limits: ${error?.message ?? error}`) }
      return formatRateLimits(snapshot)
    })()
    if (!force) {
      rateLimitsPending = run
      rateLimitsPendingIncludesResets = Boolean(includeResetCredits)
      run.finally(() => {
        if (rateLimitsPending === run) {
          rateLimitsPending = null
          rateLimitsPendingIncludesResets = false
        }
      })
    }
    return run
  }

  // ------------------------------------------------------------ login

  /** A sign-in or sign-out: the models (and their efforts) the account offers are discovered again. */
  function accountChanged() {
    // Open sessions and utility host run on the credentials their process started with: they restart onto the new ones.
    staleAll()
    void dropUtility()
    dropSpare()
    store.setCache('modelRows', null)
    store.setCache('modelEfforts', null)
    accountProfile = null
    rateLimitsEpoch += 1
    rateLimitsPending = null
    quotaWatch.reset()
    notify('account/updated', { authMode: null })
  }

  async function loginStart(params) {
    requireAgent()
    // An API key for an agent that sets providers up itself (Qwen Code: qwen/providers/connect). The key goes to the
    // agent's own config; idle threads restart on it and account/updated follows.
    if (params?.type === 'apiKey') {
      if (!adapter.connectProvider) throw new RpcError(INVALID_PARAMS, `${adapter.name} takes its API keys in its own settings.`)
      const apiKey = typeof params.apiKey === 'string' ? params.apiKey.trim() : ''
      if (!apiKey || apiKey.length > 4096 || /[\x00-\x1f\x7f]/.test(apiKey)) throw new RpcError(INVALID_PARAMS, 'Enter a valid API key.')
      try { await adapter.connectProvider(ctx, { template: params?.codeDesktop?.template, apiKey }) }
      catch (error) { throw new RpcError(INVALID_PARAMS, error?.message ?? String(error)) }
      accountChanged()
      return { type: 'apiKey' }
    }
    const spec = adapter.login
    if (!spec) throw new RpcError(METHOD_NOT_FOUND, `${adapter.name} signs in with an API key in its own settings.`)
    const type = params?.type
    if (type !== spec.type && !(spec.type === 'chatgptDeviceCode' && type === 'chatgpt')) throw new RpcError(INVALID_PARAMS, `${adapter.name} signs in with ${spec.type === 'chatgpt' ? 'a browser page' : 'a device code'}.`)
    if (closed) throw new RpcError(SERVER_ERROR, 'OpenClaude Desktop core stopped.')
    const loginId = randomUUID()
    const result = await adapter.startLogin(ctx, { loginId, codeDesktop: params?.codeDesktop && typeof params.codeDesktop === 'object' ? params.codeDesktop : null, onDone: (success, error) => {
      logins.delete(loginId)
      if (closed) return
      notify('account/login/completed', { loginId, success, error: error ?? null })
      if (success) accountChanged()
    } })
    if (closed) {
      try { await result?.cancel?.() } catch {}
      throw new RpcError(SERVER_ERROR, 'OpenClaude Desktop core stopped.')
    }
    logins.set(loginId, result)
    if (spec.type === 'chatgpt') return { type: 'chatgpt', loginId, authUrl: result.url }
    return { type: 'chatgptDeviceCode', loginId, verificationUrl: result.url, userCode: result.code }
  }

  // ------------------------------------------------------------ preview

  async function systemPromptPreview(params) {
    await prepare()
    const cwd = await normalizeCwd(params?.cwd)
    const byId = typeof params?.threadId === 'string' ? threads.get(params.threadId) : null
    const custom = customizationOf(params) ?? {}
    const draft = { cwd, model: byId?.model ?? params?.model ?? null, custom: { ...(byId?.custom ?? {}), ...custom }, developerInstructions: byId?.developerInstructions ?? null, tools: byId?.tools ?? null, permission: byId?.permission ?? { mode: 'auto', writableRoots: [] }, id: byId?.id ?? 'preview' }
    const render = async (customization) => {
      if (!adapter.previewEnv || closed) return null
      const dir = path.join(stateDir, 'preview', randomUUID())
      fs.mkdirSync(dir, { recursive: true })
      const file = path.join(dir, 'assembled.md')
      const config = { ...launchConfig({ ...draft, custom: customization }), threadDir: dir, sandbox: 'none', appToolsEntry: null }
      const launch = adapter.launch(ctx, config)
      const line = commandLine(program, launch.args)
      const host = new AgentHost({ stopSignal: adapter?.stopSignal, ...line, env: { ...agentEnv, ...launch.env, ...adapter.previewEnv(file) }, cwd, clientCapabilities: adapter.clientCapabilities, log: serverLog, label: `${adapter.id}-preview` })
      const entry = { host, dir, aborted: false, cleanup: null }
      const cleanup = (sessionId = null) => {
        if (entry.cleanup) return entry.cleanup
        entry.cleanup = (async () => {
          try { await host.stop() } catch {}
          if (sessionId && !closed) { try { await removeAgentSession(sessionId, cwd) } catch {} }
          try { fs.rmSync(dir, { recursive: true, force: true }) } catch {}
        })().finally(() => activePreviews.delete(entry))
        return entry.cleanup
      }
      entry.stop = () => { entry.aborted = true; return cleanup() }
      activePreviews.add(entry)
      try {
        await host.start()
        if (closed || entry.aborted) { await cleanup(); return null }
        const created = await host.call('session/new', { cwd, mcpServers: [] }, 60000)
        if (created?.sessionId && !closed) store.update(created.sessionId, { deleted: true, hidden: true })
        for (let wait = 0; wait < 40 && !closed && !entry.aborted && !fs.existsSync(file); wait++) {
          await new Promise((resolve) => { const t = setTimeout(resolve, 100); t.unref?.() })
        }
        if (closed || entry.aborted) { await cleanup(created?.sessionId ?? null); return null }
        const text = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null
        void cleanup(created?.sessionId ?? null)
        return text
      } catch (error) {
        void cleanup()
        if (closed || entry.aborted) return null
        throw agentError(error, host)
      }
    }
    const config = launchConfig(draft)
    let text = null, defaultText = null, exact = false
    if (adapter.previewEnv) {
      const hasCustom = Boolean(draft.custom?.systemPrompt || draft.custom?.instructions || draft.custom?.persona || draft.custom?.modelParams)
      if (hasCustom) {
        ;[text, defaultText] = await Promise.all([render(draft.custom), render({ systemPrompt: null, instructions: null, persona: null, modelParams: null })])
      } else {
        text = await render(draft.custom)
        defaultText = text
      }
      exact = text !== null
    }
    if (text === null) text = [config.systemPrompt ?? '(the agent\'s built-in system prompt)', config.appendPrompt].filter(Boolean).join('\n\n')
    return {
      text, defaultText: defaultText ?? '', defaultTemplate: defaultText ?? '', custom: Boolean(config.systemPrompt), exact,
      sections: [...(config.systemPrompt ? [{ name: 'code-desktop:system-prompt', chars: config.systemPrompt.length }] : []), ...(config.appendPrompt ? [{ name: 'code-desktop:custom-instructions', chars: config.appendPrompt.length }] : [])],
      tools: (adapter.builtinTools?.() ?? []).map((tool) => tool.name).filter((name) => !(draft.tools?.disabled ?? []).includes(name)),
      variables: { provider: adapter.name, model: draft.model, cwd }, cwd, threadId: byId?.id ?? null,
    }
  }

  // ------------------------------------------------------------ side question

  async function sideQuestion(params) {
    const id = requireId(params.threadId)
    const question = typeof params.question === 'string' ? params.question.trim() : ''
    if (!question) throw invalidParams('question is required')
    const requestId = typeof params.requestId === 'string' && params.requestId ? params.requestId : randomUUID()
    const controller = { cancelled: false, host: null, dir: null, cleanup: null }
    const entry = {
      cancel: () => {
        controller.cancelled = true
        return controller.host?.stop().catch(() => {}) ?? Promise.resolve()
      },
      stopAndClean: async () => {
        controller.cancelled = true
        await controller.host?.stop().catch(() => {})
        if (controller.cleanup) await controller.cleanup.catch(() => {})
        else if (controller.dir) { try { fs.rmSync(controller.dir, { recursive: true, force: true }) } catch {} }
      },
    }
    sideQuestions.get(requestId)?.cancel?.()
    sideQuestions.set(requestId, entry)
    let model = threads.get(id)?.model ?? store.get(id).model ?? null
    let transcript = { text: '', messages: 0, truncated: false }
    const cancelledResult = (text = '') => ({ requestId, text, finish: 'cancelled', model, contextMessages: transcript.messages, truncated: transcript.truncated })
    try {
      await prepare()
      if (controller.cancelled || closed) return cancelledResult()
      const turns = await turnsOf(id)
      if (controller.cancelled || closed) return cancelledResult()
      transcript = sessionTranscript(turns)
      const live = threads.get(id)
      model = live?.model ?? store.get(id).model ?? null
      // Qwen answers side questions itself over the loaded session (qwen/control/session/btw).
      if (adapter.sideQuestion && hostAlive(live?.host) && live.sessionReady && !live.running) {
        const text = await adapter.sideQuestion(ctx, id, question, live.host)
        if (controller.cancelled || closed) return cancelledResult(text ?? '')
        if (text) notify('codeDesktop/sideQuestion/delta', { threadId: id, requestId, text })
        return { requestId, text, finish: 'stop', model, contextMessages: transcript.messages, truncated: transcript.truncated }
      }
      // Otherwise: a throwaway session with no tools whose only input is the transcript.
      const dir = path.join(stateDir, 'side', randomUUID())
      controller.dir = dir
      fs.mkdirSync(dir, { recursive: true })
      // The user's own system prompt, when set, replaces ours here too.
      const custom = live?.custom?.systemPrompt ? interpolate(live.custom.systemPrompt, { model: model ?? '', cwd: live.cwd, provider: adapter.name }) : null
      const isAside = params.aside === true || isAsideQuestionText(question)
      const config = { threadDir: dir, systemPrompt: custom ?? (isAside ? ASIDE_QUESTION_SYSTEM : SIDE_QUESTION_SYSTEM), appendPrompt: null, disabledTools: (adapter.builtinTools?.() ?? []).map((tool) => tool.name), disabledServers: mcpServersFor(null).map((server) => server.name), modelParams: null, model, sandbox: 'read-only', writable: [], cwd: dir, sideQuestion: true, ephemeral: true }
      const launch = adapter.launch(ctx, config)
      const line = commandLine(program, launch.args)
      const wrapped = wrapLaunch(line, { profile: 'read-only', writable: [], agentPaths: [...adapter.agentPaths(agentEnv), stateDir, dir], profileFile: path.join(dir, 'agent.sb'), ...sandboxExtras() })
      let text = ''
      const host = new AgentHost({ stopSignal: adapter?.stopSignal, command: wrapped.command, args: wrapped.args, env: { ...agentEnv, ...launch.env, ...(launch.sideEnv ?? {}) }, cwd: dir, clientCapabilities: {}, handlers: { permission: async (request) => selected(optionFor(request.options, 'reject_once', 'reject_always')) }, log: serverLog, label: `${adapter.id}-btw` })
      controller.host = host
      let sessionId = null
      try {
        if (controller.cancelled || closed) return cancelledResult(text)
        await host.start()
        if (controller.cancelled || closed) return cancelledResult(text)
        const created = await host.call('session/new', { cwd: dir, mcpServers: [], ...sessionMetaFor(config) }, 60000)
        sessionId = created.sessionId
        if (sessionId) store.update(sessionId, { deleted: true, hidden: true })
        if (controller.cancelled || closed) return cancelledResult(text)
        // A session nobody lists (adapter.hiddenSession: MiniMax titles it, so its title model is never called for it).
        try { adapter.hiddenSession?.(ctx, { launch, sessionId }) } catch (error) { log(`side question session: ${error?.message ?? error}`) }
        if (model) {
          try {
            // The model option changes this session only (Qwen's session/set_model also rewrites its global default).
            const option = modelOption({ acp: { configOptions: created.configOptions ?? null } })
            if (option) { if (option.currentValue !== model) await host.call('session/set_config_option', { sessionId, configId: option.id, value: model }, 20000) }
            else if (created.models && created.models.currentModelId !== model) await host.call('session/set_model', { sessionId, modelId: model }, 20000)
          } catch {}
        }
        if (controller.cancelled || closed) return cancelledResult(text)
        host.attach(sessionId, (update) => {
          const filtered = adapter.filterUpdate ? adapter.filterUpdate(update) : { update }
          if (filtered.drop || filtered.update?.sessionUpdate !== 'agent_message_chunk') return
          const delta = blockText(filtered.update.content)
          if (!delta) return
          text += delta
          notify('codeDesktop/sideQuestion/delta', { threadId: id, requestId, text: delta })
        })
        const history = Array.isArray(params.history) ? params.history.slice(-20) : []
        let prompt = sideQuestionPrompt({ transcript: transcript.text, history, question })
        // An agent that cuts a longer message (adapter.sideQuestionMaxBytes): the transcript gives up its oldest part.
        const limit = adapter.sideQuestionMaxBytes
        if (Number.isFinite(limit) && Buffer.byteLength(prompt) > limit) {
          const rest = Buffer.byteLength(prompt) - Buffer.byteLength(transcript.text)
          Object.assign(transcript, sessionTranscript(turns, undefined, { maxBytes: Math.max(1024, limit - rest) }))
          prompt = sideQuestionPrompt({ transcript: transcript.text, history, question })
        }
        const promptResult = await host.call('session/prompt', { sessionId, prompt: [{ type: 'text', text: prompt }] }, 0)
        const stopReason = promptResult?.stopReason
        if (controller.cancelled || closed || stopReason === 'cancelled') return cancelledResult(text)
        if (stopReason === 'refusal') throw new RpcError(SERVER_ERROR, `${adapter.name} refused to answer this side question.`)
        const finish = stopReason === 'max_tokens' ? 'length' : 'stop'
        return { requestId, text, finish, model, contextMessages: transcript.messages, truncated: transcript.truncated }
      } catch (error) {
        if (controller.cancelled || closed) return cancelledResult(text)
        throw agentError(error, host)
      } finally {
        controller.cleanup = (async () => {
          await host.stop().catch(() => {})
          if (sessionId && adapter.sessionFeatures?.deleteHistory !== false && !closed) await removeAgentSession(sessionId, dir).catch(() => {})
          try { fs.rmSync(dir, { recursive: true, force: true }) } catch {}
        })()
        void controller.cleanup
      }
    } finally {
      if (sideQuestions.get(requestId) === entry) sideQuestions.delete(requestId)
    }
  }

  // ------------------------------------------------------------ sudo automated security review & explain

  async function runEphemeralSudoModel({ threadId = null, requestId, systemPrompt, buildPrompt, thread = null, userRequest: givenUserRequest = '', timeoutMs, label = 'sudo-review' }) {
    const id = typeof requestId === 'string' && requestId ? requestId : randomUUID()
    const limitMs = Number.isFinite(timeoutMs) ? Math.min(60_000, Math.max(2_000, Math.round(timeoutMs))) : 45_000
    const controller = { cancelled: false, timedOut: false, host: null, dir: null, cleanup: null }
    const entry = {
      cancel: () => {
        controller.cancelled = true
        return controller.host?.stop().catch(() => {}) ?? Promise.resolve()
      },
      stopAndClean: async () => {
        controller.cancelled = true
        await controller.host?.stop().catch(() => {})
        if (controller.cleanup) await controller.cleanup.catch(() => {})
        else if (controller.dir) { try { fs.rmSync(controller.dir, { recursive: true, force: true }) } catch {} }
      },
    }
    sudoReviews.get(id)?.cancel?.()
    sudoReviews.set(id, entry)
    const live = thread ?? (threadId ? threads.get(threadId) : null)
    const model = live?.model ?? (threadId ? store.get(threadId)?.model : null) ?? null
    let timer = null
    try {
      await prepare()
      if (controller.cancelled || closed) return { ok: false, cancelled: true, error: 'Cancelled.', model }
      let userRequest = typeof givenUserRequest === 'string' ? givenUserRequest.trim() : ''
      if (!userRequest) {
        try {
          userRequest = latestUserText(live?.projector?.turns ?? (threadId ? await turnsOf(threadId) : []))
        } catch {
          userRequest = ''
        }
      }
      if (controller.cancelled || closed) return { ok: false, cancelled: true, error: 'Cancelled.', model }
      const dir = path.join(stateDir, label, randomUUID())
      controller.dir = dir
      fs.mkdirSync(dir, { recursive: true })
      const config = {
        threadDir: dir,
        systemPrompt,
        appendPrompt: null,
        disabledTools: (adapter.builtinTools?.() ?? []).map((tool) => tool.name),
        disabledServers: mcpServersFor(null).map((server) => server.name),
        modelParams: null,
        model,
        sandbox: 'read-only',
        writable: [],
        cwd: dir,
        sideQuestion: true,
        ephemeral: true,
      }
      const launch = adapter.launch(ctx, config)
      const line = commandLine(program, launch.args)
      const wrapped = wrapLaunch(line, { profile: 'read-only', writable: [], agentPaths: [...adapter.agentPaths(agentEnv), stateDir, dir], profileFile: path.join(dir, 'agent.sb'), ...sandboxExtras() })
      let text = ''
      const host = new AgentHost({
        stopSignal: adapter?.stopSignal,
        command: wrapped.command,
        args: wrapped.args,
        env: { ...agentEnv, ...launch.env, ...(launch.sideEnv ?? {}) },
        cwd: dir,
        clientCapabilities: {},
        handlers: { permission: async (request) => selected(optionFor(request.options, 'reject_once', 'reject_always')) },
        log: serverLog,
        label: `${adapter.id}-${label}`,
      })
      controller.host = host
      timer = setTimeout(() => {
        controller.timedOut = true
        void host.stop().catch(() => {})
      }, limitMs)
      timer.unref?.()
      let sessionId = null
      try {
        if (controller.cancelled || controller.timedOut || closed) {
          return { ok: false, cancelled: !controller.timedOut, timedOut: controller.timedOut, error: controller.timedOut ? 'Timed out.' : 'Cancelled.', model }
        }
        await host.start()
        if (controller.cancelled || controller.timedOut || closed) {
          return { ok: false, cancelled: !controller.timedOut, timedOut: controller.timedOut, error: controller.timedOut ? 'Timed out.' : 'Cancelled.', model }
        }
        const created = await host.call('session/new', { cwd: dir, mcpServers: [], ...sessionMetaFor(config) }, 30000)
        sessionId = created.sessionId
        if (sessionId) store.update(sessionId, { deleted: true, hidden: true })
        try { adapter.hiddenSession?.(ctx, { launch, sessionId }) } catch (error) { log(`${label} session: ${error?.message ?? error}`) }
        if (model) {
          try {
            const option = modelOption({ acp: { configOptions: created.configOptions ?? null } })
            if (option) { if (option.currentValue !== model) await host.call('session/set_config_option', { sessionId, configId: option.id, value: model }, 20000) }
            else if (created.models && created.models.currentModelId !== model) await host.call('session/set_model', { sessionId, modelId: model }, 20000)
          } catch {}
        }
        if (controller.cancelled || controller.timedOut || closed) {
          return { ok: false, cancelled: !controller.timedOut, timedOut: controller.timedOut, error: controller.timedOut ? 'Timed out.' : 'Cancelled.', model }
        }
        host.attach(sessionId, (update) => {
          const filtered = adapter.filterUpdate ? adapter.filterUpdate(update) : { update }
          if (filtered.drop || filtered.update?.sessionUpdate !== 'agent_message_chunk') return
          const delta = blockText(filtered.update.content)
          if (delta) text += delta
        })
        const prompt = buildPrompt({ userRequest, live })
        const promptResult = await host.call('session/prompt', { sessionId, prompt: [{ type: 'text', text: prompt }] }, limitMs)
        if (controller.timedOut) return { ok: false, timedOut: true, error: 'Timed out.', model }
        if (controller.cancelled || closed || promptResult?.stopReason === 'cancelled') {
          return { ok: false, cancelled: true, error: 'Cancelled.', model }
        }
        if (promptResult?.stopReason === 'refusal') {
          return { ok: false, refused: true, error: `${adapter.name} refused this request.`, model }
        }
        return { ok: true, text, model }
      } finally {
        controller.cleanup = (async () => {
          await host.stop().catch(() => {})
          if (sessionId && adapter.sessionFeatures?.deleteHistory !== false && !closed) await removeAgentSession(sessionId, dir).catch(() => {})
          try { fs.rmSync(dir, { recursive: true, force: true }) } catch {}
        })()
        void controller.cleanup
      }
    } catch (error) {
      if (controller.timedOut) return { ok: false, timedOut: true, error: 'Timed out.', model }
      if (controller.cancelled || closed) return { ok: false, cancelled: true, error: 'Cancelled.', model }
      return { ok: false, error: error?.message || String(error), model }
    } finally {
      if (timer) clearTimeout(timer)
      if (sudoReviews.get(id) === entry) sudoReviews.delete(id)
    }
  }

  async function reviewSudoCommand(params = {}) {
    const command = typeof params.command === 'string' ? params.command.trim() : ''
    if (!command) return { approved: false, reason: 'command is required.', model: null }
    const result = await runEphemeralSudoModel({
      threadId: typeof params.threadId === 'string' && params.threadId ? params.threadId : null,
      requestId: params.requestId,
      systemPrompt: SUDO_REVIEW_SYSTEM,
      thread: params.thread ?? null,
      userRequest: params.userRequest,
      timeoutMs: params.timeoutMs,
      label: 'sudo-review',
      buildPrompt: ({ userRequest, live }) => buildSudoReviewPrompt({
        command,
        cwd: params.cwd ?? live?.cwd ?? '',
        reason: params.reason ?? '',
        userRequest,
      }),
    })
    if (!result.ok) {
      if (result.timedOut) return { approved: false, reason: 'Automated security review timed out.', model: result.model }
      if (result.cancelled) return { approved: false, reason: 'Automated security review was cancelled.', cancelled: true, model: result.model }
      if (result.refused) return { approved: false, reason: `${adapter.name} refused to approve this command.`, model: result.model }
      return { approved: false, reason: `Automated security review failed: ${result.error}`, model: result.model }
    }
    return { ...parseSudoReviewDecision(result.text), model: result.model }
  }

  async function explainSudoCommand(params = {}) {
    const command = typeof params.command === 'string' ? params.command.trim() : ''
    if (!command) return { ok: false, error: 'command is required.', summary: '', effects: [], risk: 'unknown', model: null }
    const result = await runEphemeralSudoModel({
      threadId: typeof params.threadId === 'string' && params.threadId ? params.threadId : null,
      requestId: params.requestId,
      systemPrompt: SUDO_EXPLAIN_SYSTEM,
      thread: params.thread ?? null,
      userRequest: params.userRequest,
      timeoutMs: params.timeoutMs,
      label: 'sudo-explain',
      buildPrompt: ({ userRequest, live }) => buildSudoExplainPrompt({
        command,
        cwd: params.cwd ?? live?.cwd ?? '',
        reason: params.reason ?? '',
        userRequest,
        locale: params.locale ?? 'en-US',
      }),
    })
    if (!result.ok) {
      return { ok: false, error: result.timedOut ? 'Explanation timed out.' : result.cancelled ? 'Explanation cancelled.' : result.error, summary: '', effects: [], risk: 'unknown', model: result.model }
    }
    const parsed = parseSudoExplainResponse(result.text)
    if (!parsed.summary) return { ok: false, error: 'Model returned an empty explanation.', ...parsed, model: result.model }
    return { ok: true, ...parsed, model: result.model }
  }

  // ------------------------------------------------------------ dispatcher

  function capabilities() {
    const can = adapter?.sessionFeatures ?? {}
    const unsupported = []
    if (!can.fork) unsupported.push('thread/fork')
    if (!can.revert) unsupported.push('thread/revert')
    if (!adapter?.compactCommand) unsupported.push('thread/compact/start')
    let perToken = false
    try { perToken = adapter?.account(ctx)?.perToken === true } catch {}
    return {
      unsupportedMethods: unsupported,
      customization: true,
      // An adapter that reads no config.modelParams says so (MiniMax): Max output tokens and Temperature then hide.
      modelParams: adapter ? adapter.modelParams !== false : false,
      permissionHints: true,
      systemPromptPreview: true,
      contextUsage: Boolean(adapter?.contextBreakdown),
      livePermissions: true,
      toolSelection: true,
      // Claude tool names → this agent's tool ids that codeDesktop.tools.disabled turns off (the workflow runner's
      // disallowedTools on a bridge core, toolNarrowing.js).
      ...(adapter?.workflowToolSwitches ? { workflowToolSwitches: adapter.workflowToolSwitches } : {}),
      codeStats: true,
      structuredOutput: false,
      // The agent's own dynamic workflows (Qwen's workflow tool) as item.workflowRun, stopped by codeDesktop/workflow/stop.
      modelWorkflows: Boolean(adapter?.workflowRun),
      // codeDesktop/promptSuggestion: an adapter whose agent suggests a next prompt (Qwen's follow-up suggestions).
      ...(adapter?.promptSuggestions ? { promptSuggestion: true } : {}),
      // codeDesktop/prewarm: proactive spare-host warming for the Home composer's current folder and permission mode.
      ...(adapter?.spareHost ? { prewarm: true } : {}),
      skillToggle: Boolean(adapter?.setSkillEnabled),
      mcpConfigWrite: Boolean(adapter?.writeMcpServer),
      pluginManage: Boolean(adapter?.pluginCommand),
      // Plugins can be turned on/off and removed, but installed only in the agent's own CLI (Kimi: /plugins).
      pluginInstall: Boolean(adapter?.pluginCommand) && adapter?.pluginInstall !== false,
      // codeDesktop/plugin/update: the agent updates an installed extension (Qwen's `extensions update`).
      pluginUpdate: Boolean(adapter?.pluginCommand && adapter?.pluginUpdate),
      hooksList: Boolean(adapter?.hooks),
      // codeDesktop/hooks/setEnabled switches one listed hook in the agent's own settings (Gemini: hooksConfig.disabled).
      hooksToggle: Boolean(adapter?.setHookEnabled),
      // codeDesktop/turn/continue: Try again resumes the failed turn the agent's own way.
      continueTurn: Boolean(adapter?.continueCheck),
      // plugin/list: the agent's own plugin catalog (MiniMax), installed by name through codeDesktop/plugin/install.
      pluginCatalog: Boolean(adapter?.availablePlugins),
      // review/start runs read-only (runTurn's 'review' mode), whatever the session's mode.
      reviewReadOnly: 'noEdits',
      // codeDesktop/agents/list: the agent's own sub-agents (Qwen).
      agentsList: Boolean(adapter?.agents),
      // codeDesktop/workspace/trust: the agent loads a folder's own connectors only once it is trusted (Kimi).
      workspaceTrust: Boolean(adapter?.trustWorkspace),
      // /compact [instructions] reaches the agent's compact command (Kimi).
      compactInstructions: Boolean(adapter?.compactCommand && adapter?.compactInstructions),
      deleteHistory: can.deleteHistory !== false,
      // codeDesktop/thread/import (importThread): only where the adapter can write a native session (adapter.importSession:
      // Gemini, Kimi, Qwen; not MiniMax), and never on the workflow runner's bridge.
      ...(typeof adapter?.importSession === 'function' && !runnerRole ? { threadImport: true } : {}),
      // thread/fork honours lastTurnId ('Fork from here' on an earlier message): the fork is rewound with the agent's
      // own rewind, so an agent without one forks only whole conversations.
      forkAtTurn: Boolean(can.fork && can.revert && adapter?.revertSession),
      // thread/fork honours cwd (/cd): the agent can move a live session to another folder (Qwen's session/cd).
      forkCwd: Boolean(can.fork && adapter?.changeDirectory),
      unloadOnNavigate: true,
      perTokenBilling: perToken,
      providerSettings: false,
      harnessProfile: false,
      sideQuestion: true,
      sudoReview: adapter?.id === 'antigravity',
      // Rewind can also put the agent's file edits back (adapter.revertFiles: Gemini's /rewind 'revert file changes').
      // sessionFeatures.revertFiles 'live': the agent's own rewind restores its checkpoints too (Qwen's file history).
      rewindFiles: (Boolean(adapter?.revertFiles) || can.revertFiles === 'live') && Boolean(can.revert),
      // The agent's own goals (Qwen /goal): the app's goal strip and /goal (thread/goal/get|set|clear).
      goals: Boolean(adapter?.goalSet),
      // A connector sign-out the agent runs (codeDesktop/mcpServer/logout: Qwen's clear-auth).
      mcpLogout: Boolean(adapter?.mcpLogout),
      // codeDesktop/skills/install|delete: the agent's own managed skills (Qwen's qwen/skills/*).
      skillInstall: Boolean(adapter?.installSkill && adapter?.deleteSkill),
      // feedback/upload reaches the agent's own feedback (adapter.feedback: Kimi Code's managed /feedback, Gemini CLI's
      // bug report URL, which the app opens).
      feedbackUpload: Boolean(adapter?.feedback),
      // hooks/list answers the agent's own hooks (adapter.hooks: Kimi's and Qwen's), shown in Customize › Hooks.
      hooksList: Boolean(adapter?.hooks),
      // codeDesktop/hooks/setEnabled switches one listed hook in the agent's own settings (Gemini: hooksConfig.disabled).
      hooksToggle: Boolean(adapter?.setHookEnabled),
      // codeDesktop/turn/continue: Try again resumes the failed turn the agent's own way.
      continueTurn: Boolean(adapter?.continueCheck),
      // codeDesktop/sessionLog/export: /export also saves the agent's own session archive (Kimi's `kimi export` ZIP).
      sessionLogExport: Boolean(adapter?.sessionLogExport),
      // codeDesktop/mentions/list: what the agent's `@` names besides files (Qwen's @mcp: / @ext:), for the app's @ menu.
      mentionTargets: Boolean(adapter?.mentionTargets),
      // codeDesktop/plugin/mcpServer/setEnabled: a plugin's MCP servers switched one by one (Kimi).
      pluginServerToggle: Boolean(adapter?.pluginServerToggle),
      // Settings › Code › '{core} settings' (codeDesktop/coreSettings/read|write).
      coreSettings: Boolean(adapter?.coreSettings),
      // An agent title (session_info_update) names the thread unless the user named it.
      generatesTitles: true,
      backgroundTerminals: adapter?.clientCapabilities?.terminal === true || Boolean(adapter?.backgroundProcesses),
      sandbox: sandboxAvailable() ? 'seatbelt' : 'none',
      // The Seatbelt profile confines writes only; network stays allowed (sandbox.js).
      sandboxNetwork: 'always',
    }
  }

  // The stored core settings: the adapter's own reader (MiniMax's config.yaml), else its JSON settings file.
  const readCoreSettings = () => (adapter.coreSettings.read ? adapter.coreSettings.read(agentEnv) : readJsonFile(adapter.coreSettings.file(agentEnv), {})) ?? {}
  function writeCoreSetting(key, value) {
    if (adapter.coreSettings.write) return adapter.coreSettings.write(agentEnv, key, value)
    const file = adapter.coreSettings.file(agentEnv)
    writeJsonFile(file, withSetting(readJsonFile(file, {}) ?? {}, key, value))
  }

  /** The adapter's core settings, a select whose options are 'models' filled with the agent's model ids (no "(auth)" suffix). */
  async function coreSettingDefs() {
    const defs = adapter.coreSettings.defs
    if (!defs.some((def) => def.options === 'models')) return defs
    let ids = []
    try { ids = [...new Set(((await modelList())?.data ?? []).map((entry) => String(entry.id ?? entry.model ?? '').replace(/\(.*\)$/, '').trim()).filter(Boolean))] } catch (error) { log(`core settings models: ${error?.message ?? error}`) }
    // A model already chosen stays listed even when the running list doesn't offer it (another auth type, a removed provider).
    const stored = readCoreSettings()
    return defs.map((def) => {
      if (def.options !== 'models') return def
      const current = settingAt(stored, def.key)
      return { ...def, options: typeof current === 'string' && current && !ids.includes(current) ? [...ids, current] : ids }
    })
  }

  async function handle(method, params) {
    if (closed) throw new RpcError(SERVER_ERROR, 'OpenClaude Desktop core is shutting down.')
    switch (method) {
      case 'initialize': {
        clientReady = true
        if (adapter && program.binary && !version) version = agentVersion(program, agentEnv)
        if (adapter && !program.binary) initError = null
        warmRecentSpare()
        return {
          userAgent: `code-desktop-acp-bridge/${BRIDGE_VERSION} (${adapter?.id ?? 'unknown'} ${version}; ${process.platform})`,
          codexHome: adapter ? adapter.home(agentEnv) : stateDir,
          platformFamily: process.platform === 'win32' ? 'windows' : 'unix',
          platformOs: process.platform === 'darwin' ? 'macos' : process.platform,
          engine: adapter?.engine ?? 'acp',
          engineVersion: version || null,
          capabilities: capabilities(),
          configPath: adapter?.configFile?.(agentEnv) ?? null,
          // Where its MCP servers live when that isn't the main config (Kimi: mcp.json).
          ...(adapter?.mcpConfigFile ? { mcpConfigPath: adapter.mcpConfigFile(agentEnv) } : {}),
          ...(adapter && !program.binary ? { warning: `${adapter.name} is not installed.` } : {}),
        }
      }
      case 'model/list':
        requireAgent()
        return { data: await modelList(), nextCursor: null }
      case 'account/read':
        return await accountRead()
      case 'account/rateLimits/read': {
        const epoch = rateLimitsEpoch
        const result = await rateLimits({
          force: params?.codeDesktop?.force === true,
          includeResetCredits: params?.excludeResetCreditDetails !== true,
        })
        return rateLimitsEpoch === epoch ? quotaWatch.observe(result) : result
      }
      case 'account/rateLimitResetCredit/consume': {
        requireAgent()
        if (typeof adapter.consumeResetCredit !== 'function') {
          throw new RpcError(METHOD_NOT_FOUND, `${adapter.name} does not support usage limit resets.`)
        }
        const idempotencyKey = typeof params?.idempotencyKey === 'string' ? params.idempotencyKey.trim() : ''
        if (!idempotencyKey) throw invalidParams('idempotencyKey is required.')
        const creditId = typeof params?.creditId === 'string' && params.creditId.trim() ? params.creditId.trim() : null
        let result
        try {
          result = await adapter.consumeResetCredit(ctx, { idempotencyKey, creditId })
        } catch (error) {
          throw new RpcError(SERVER_ERROR, error?.message ?? String(error))
        }
        if (result?.snapshot) quotaWatch.push(formatRateLimits(result.snapshot))
        return { outcome: result?.outcome ?? 'reset' }
      }
      case 'account/usage/read':
        mergeAgentUsage()
        return ledger.accountUsage(localDayKey())
      case 'codeDesktop/prewarm': {
        if (!adapter?.spareHost || closed || runnerRole || !program.binary) return { warming: false }
        const rawCwd = typeof params?.cwd === 'string' && path.isAbsolute(params.cwd) && !params.cwd.includes('\0') ? params.cwd : null
        if (!rawCwd || !fs.existsSync(rawCwd)) return { warming: false }
        const cwd = await normalizeCwd(rawCwd)
        const permission = permissionOf(params) ?? { mode: 'auto', afterPlan: 'auto', approvalPolicy: 'on-request', sandbox: 'workspace-write', writableRoots: [] }
        warmSpare({ cwd, permission })
        return { warming: true }
      }
      case 'codeDesktop/appTools/changed': {
        if (appTools) {
          appToolsRevision += 1
          for (const thread of threads.values()) if (thread.running) thread.staleAfterTurn = true
        }
        return {}
      }
      case 'codeDesktop/power': {
        const event = typeof params?.event === 'string' ? params.event : ''
        const at = Number.isFinite(params?.at) ? params.at : Date.now()
        if (event === 'resume' || event === 'unlock-screen') {
          for (const thread of threads.values()) noteWorkflowPowerWake(thread, at)
        }
        return { ok: true }
      }
      case 'codeDesktop/stats/read':
        mergeAgentUsage()
        return ledger.codeStats()
      case 'account/login/start':
        return loginStart(params)
      case 'account/login/cancel': {
        const login = logins.get(params?.loginId)
        if (!login) return { status: 'notFound' }
        login.cancel?.()
        logins.delete(params.loginId)
        return { status: 'canceled' }
      }
      case 'codeDesktop/skills/install':
      case 'codeDesktop/skills/delete': {
        requireAgent()
        if (!adapter.installSkill || !adapter.deleteSkill) throw new RpcError(METHOD_NOT_FOUND, `${adapter.name} can’t add or delete skills from here.`)
        const slug = String(params?.slug ?? '').trim()
        if (!/^[A-Za-z0-9._-]{1,64}$/.test(slug) || slug === '.' || slug === '..') throw invalidParams('Use letters, digits, dots, dashes or underscores for the skill name.')
        if (method.endsWith('install')) {
          const url = String(params?.url ?? '').trim()
          if (!/^https:\/\/\S+$/.test(url)) throw invalidParams('Enter the https:// address of a SKILL.md file.')
          await adapter.installSkill(ctx, { url, slug })
        } else await adapter.deleteSkill(ctx, { slug })
        notify('skills/changed', {})
        staleAll()
        return { slug }
      }
      case 'feedback/upload': {
        requireAgent()
        if (!adapter.feedback) throw new RpcError(METHOD_NOT_FOUND, `${adapter.name} has no feedback channel here.`)
        const thread = typeof params?.threadId === 'string' ? threads.get(params.threadId) : null
        return adapter.feedback(ctx, { classification: params?.classification ?? 'other', reason: params?.reason ?? null, threadId: params?.threadId ?? null, model: thread?.model ?? null, includeLogs: params?.includeLogs === true })
      }
      case 'account/logout':
        requireAgent()
        if (!adapter.logout) throw new RpcError(METHOD_NOT_FOUND, `${adapter.name} has no sign-out; remove the API key from its settings.`)
        await adapter.logout(ctx)
        accountChanged()
        return {}
      case 'configRequirements/read': {
        // An agent policy that forbids its YOLO mode (Gemini's disableYoloMode / secure mode): Codex's requirements
        // shape without 'never', so the app shows Bypass as disabled by the organization and refuses it in main.
        let policy = null
        try { policy = adapter?.policy?.(ctx) ?? null } catch {}
        return { requirements: policy?.disableYolo ? { allowedApprovalPolicies: ['untrusted', 'on-failure', 'on-request'], allowedSandboxModes: ['read-only', 'workspace-write'] } : null }
      }
      case 'config/read': {
        const cwd = typeof params.cwd === 'string' ? params.cwd : null
        const latest = [...threads.values()].filter((thread) => !cwd || thread.cwd === cwd).at(-1)
        const servers = {}
        for (const server of mcpServersFor(cwd)) servers[server.name] = mcpTable(server)
        return { config: { sandbox_mode: latest?.permission.sandbox ?? 'workspace-write', approval_policy: latest?.permission.approvalPolicy ?? 'on-request', mcp_servers: servers }, origins: {}, layers: null }
      }
      case 'config/batchWrite': {
        requireAgent()
        if (!adapter.writeMcpServer) throw new RpcError(METHOD_NOT_FOUND, `${adapter.name} connectors are edited in its own config.`)
        // The session's folder (threadId, else an absolute cwd): removing a project's own connector edits that project's file.
        const threadId = typeof params.threadId === 'string' && params.threadId ? params.threadId : null
        const cwd = threadId ? threads.get(threadId)?.cwd ?? store.get(threadId)?.cwd ?? null : typeof params.cwd === 'string' && path.isAbsolute(params.cwd) ? params.cwd : null
        for (const edit of Array.isArray(params.edits) ? params.edits : []) {
          const match = /^mcp_servers\.(.+)$/.exec(String(edit?.keyPath ?? ''))
          if (!match) throw invalidParams(`Only mcp_servers.<name> can be written on ${adapter.name}.`)
          adapter.writeMcpServer(ctx, match[1], edit.value ?? null, { cwd })
        }
        clearMcpCache(); promptCommandCache.clear()
        return { status: 'ok', version: String(Date.now()), filePath: (adapter.mcpConfigFile ?? adapter.configFile)?.(agentEnv) ?? null, overriddenMetadata: null }
      }
      case 'config/mcpServer/reload':
        clearMcpCache(); promptCommandCache.clear()
        // Idle loaded threads pick the new servers up with a fresh process.
        staleAll()
        return {}
      case 'mcpServerStatus/list':
        requireAgent()
        return mcpStatusList(params)
      case 'mcpServer/oauth/login': {
        const { server, threadId } = adapter ? mcpServerNamed(params) : { server: null, threadId: null }
        if (server && adapter?.mcpLogin) return mcpLogin(server, threadId)
        throw new RpcError(METHOD_NOT_FOUND, (server && adapter?.mcpSignInHint?.(server)) || `${adapter?.name ?? 'This core'} signs in to MCP servers itself the first time it uses them.`)
      }
      // Sign out of a connector the agent signed in to (adapter.mcpLogout: Qwen's clear-auth).
      case 'codeDesktop/mcpServer/logout': {
        requireAgent()
        const { server, threadId } = mcpServerNamed(params)
        if (!server) throw invalidParams(`There is no connector named ${params?.name ?? ''}.`)
        if (!adapter.mcpLogout) throw new RpcError(METHOD_NOT_FOUND, `${adapter.name} has no connector sign-out.`)
        await adapter.mcpLogout(ctx, server, { host: await mcpManageHost(server, threadId) })
        staleAll()
        return {}
      }
      case 'skills/list':
        requireAgent()
        return skillsList(params)
      case 'skills/config/write': {
        requireAgent()
        if (!adapter.setSkillEnabled) throw new RpcError(METHOD_NOT_FOUND, `${adapter.name} has no per-skill switch.`)
        const skill = (adapter.skills?.(ctx, params.cwd ?? null) ?? []).find((entry) => entry.path === params.path)
        if (!skill) throw invalidParams('Unknown skill.')
        await prepare()
        await adapter.setSkillEnabled(ctx, skill.name, params.enabled === true, { ...skill, cwd: params.cwd ?? null })
        // Idle loaded threads read their skills again with a fresh process.
        staleAll()
        notify('skills/changed', {})
        return { effectiveEnabled: params.enabled === true }
      }
      case 'plugin/installed':
        requireAgent()
        await pluginsReady()
        return { marketplaces: [{ name: `${adapter.id}-extensions`, path: adapter.home(agentEnv), interface: { displayName: `${adapter.name} extensions` }, plugins: (await adapter.plugins?.(ctx, Array.isArray(params?.cwds) && typeof params.cwds[0] === 'string' ? params.cwds[0] : null)) ?? [] }], marketplaceLoadErrors: [] }
      case 'plugin/read': {
        requireAgent()
        await pluginsReady()
        const cwd = Array.isArray(params?.cwds) && typeof params.cwds[0] === 'string'
          ? params.cwds[0]
          : typeof params?.cwd === 'string' && params.cwd
            ? params.cwd
            : null
        const plugin = ((await adapter.plugins?.(ctx, cwd)) ?? []).find((entry) => entry.name === params.pluginName || entry.id === params.pluginName)
        if (!plugin) throw invalidParams(`Unknown plugin: ${params.pluginName}`)
        let detail = null
        try { detail = adapter.pluginDetail?.(ctx, plugin) ?? null } catch (error) { log(`plugin detail: ${error?.message ?? error}`) }
        return { plugin: { marketplaceName: `${adapter.id}-extensions`, marketplacePath: adapter.home(agentEnv), summary: plugin, shareUrl: null, description: plugin.interface.shortDescription || null, skills: detail?.skills ?? [], hooks: detail?.hooks ?? [], apps: [], appTemplates: [], mcpServers: detail?.mcpServers ?? plugin.codeDesktop?.mcpServers ?? [], scheduledTasks: null } }
      }
      case 'plugin/list': {
        // An agent with its own plugin catalog (MiniMax: `mcode plugin list --available`): installed and available together,
        // as Codex's plugin/list answers, for Customize › Plugins' Available section.
        requireAgent()
        if (!adapter.availablePlugins) throw new RpcError(METHOD_NOT_FOUND, `${adapter.name} has no plugin catalog.`)
        await pluginsReady()
        const cwd = Array.isArray(params?.cwds) && typeof params.cwds[0] === 'string'
          ? params.cwds[0]
          : typeof params?.cwd === 'string' && params.cwd
            ? params.cwd
            : null
        const installed = ((await adapter.plugins?.(ctx, cwd)) ?? []).map((plugin) => ({ ...plugin, installed: true }))
        let available = [], errors = []
        try { available = (await adapter.availablePlugins(ctx)).map((plugin) => ({ ...plugin, installed: false })) }
        catch (error) { errors = [{ marketplacePath: adapter.home(agentEnv), message: String(error?.stderr || error?.message || error).trim().slice(-500) }] }
        return { marketplaces: [{ name: `${adapter.id}-catalog`, path: adapter.home(agentEnv), interface: { displayName: `${adapter.name} plugins` }, plugins: [...installed, ...available] }], marketplaceLoadErrors: errors, featuredPluginIds: [] }
      }
      case 'codeDesktop/plugin/inspect': {
        requireAgent()
        const specText = String(params.spec ?? '').trim()
        const problem = adapter.pluginSpecProblem?.(params.spec) ?? (!specText || specText.startsWith('-') ? 'A plugin name or source is required.' : null)
        const ok = Boolean(adapter.pluginCommand) && adapter.pluginInstall !== false && !problem
        const reason = ok ? null : (problem ?? `${adapter.name} can’t install extensions from here.`)
        return {
          status: ok ? 'accepted' : 'rejected',
          reason,
          spec: params.spec,
          kind: adapter.id,
          installable: ok,
          bundle: ok,
          name: String(params.spec ?? '').split('/').pop()?.replace(/\.git$/, '') ?? null,
        }
      }
      case 'codeDesktop/plugin/registries':
        return { registry: null, fallbackRegistries: [], resolved: null }
      case 'codeDesktop/plugin/install':
      case 'codeDesktop/plugin/setEnabled':
      case 'codeDesktop/plugin/update':
      case 'codeDesktop/plugin/remove': {
        requireAgent()
        if (!adapter.pluginCommand) throw new RpcError(METHOD_NOT_FOUND, `${adapter.name} has no extension manager.`)
        // MiniMax's plugin commands run mcode itself, which needs its native modules (prepare) even before any session.
        if (adapter.ensureNativeDeps) await prepare()
        if (method.endsWith('update') && !adapter.pluginUpdate) throw new RpcError(METHOD_NOT_FOUND, `${adapter.name} can’t update extensions from here.`)
        const op = method.endsWith('install') ? 'install' : method.endsWith('remove') ? 'remove' : method.endsWith('update') ? 'update' : params.enabled ? 'enable' : 'disable'
        const value = op === 'install' ? String(params.spec ?? '').trim() : String(params.pluginName ?? '')
        if (!value || value.startsWith('-')) throw invalidParams('A plugin name or source is required.')
        const problem = op === 'install' ? adapter.pluginSpecProblem?.(value) ?? null : null
        if (problem) throw invalidParams(problem)
        const requestId = typeof params.requestId === 'string' ? params.requestId : randomUUID()
        try {
          // scope 'workspace' + cwd: the agent's per-project switch (Gemini's extension enablement), else everywhere.
          const output = await adapter.pluginCommand(ctx, op, value, { scope: params.scope === 'workspace' || params.scope === 'user' ? params.scope : null, cwd: typeof params.cwd === 'string' && path.isAbsolute(params.cwd) ? params.cwd : null })
          if (output?.stdout) notify('codeDesktop/plugin/installLog', { requestId, stream: 'stdout', text: String(output.stdout).slice(-16384) })
        } catch (error) {
          throw new RpcError(SERVER_ERROR, `${adapter.name}: ${String(error?.stderr || error?.message || error).trim().slice(-2000)}`)
        }
        notify('codeDesktop/plugin/changed', { reason: op })
        notify('skills/changed', {})
        clearMcpCache(); promptCommandCache.clear()
        staleAll()
        return { status: 'ok', application: 'applied', requestId, name: value }
      }
      // One MCP server of an installed plugin on or off (adapter.pluginServerToggle: Kimi's setMcpServerEnabled).
      case 'codeDesktop/plugin/mcpServer/setEnabled': {
        requireAgent()
        if (!adapter.pluginServerToggle || !adapter.pluginCommand) throw new RpcError(METHOD_NOT_FOUND, `${adapter.name} can't switch a plugin's connectors one by one.`)
        const name = typeof params.pluginName === 'string' ? params.pluginName : ''
        const server = typeof params.server === 'string' ? params.server : ''
        if (!name || !server || typeof params.enabled !== 'boolean') throw invalidParams('pluginName, server and enabled are required.')
        try { await adapter.pluginCommand(ctx, params.enabled ? 'mcp-enable' : 'mcp-disable', name, { server }) }
        catch (error) { throw new RpcError(SERVER_ERROR, `${adapter.name}: ${String(error?.message || error).trim().slice(-2000)}`) }
        clearMcpCache(); promptCommandCache.clear()
        notify('codeDesktop/plugin/changed', { reason: 'mcpServer' })
        staleAll()
        return { status: 'ok', name, server, enabled: params.enabled }
      }
      case 'codeDesktop/plugin/cancelInstall':
        return { status: 'notFound' }
      case 'codeDesktop/agents/list': {
        // The agent's own sub-agents (Qwen: built-in ones and .qwen/agents files) for Customize.
        requireAgent()
        if (!adapter.agents) throw new RpcError(METHOD_NOT_FOUND, `${adapter.name} has no sub-agent list.`)
        const cwd = typeof params.cwd === 'string' && path.isAbsolute(params.cwd) ? params.cwd : null
        return { agents: adapter.agents(ctx, cwd) ?? [] }
      }
      case 'codeDesktop/workspace/trust': {
        // Trust a folder as the agent's own trust prompt does (Kimi: workspace-trust record); its project connectors
        // load when its sessions next start, so idle ones restart now.
        if (!adapter?.trustWorkspace) throw new RpcError(METHOD_NOT_FOUND, `${adapter?.name ?? 'This agent'} has no folder trust.`)
        const cwd = await normalizeCwd(params.cwd)
        adapter.trustWorkspace(ctx, cwd)
        clearMcpCache(); promptCommandCache.clear()
        for (const thread of threads.values()) {
          if (thread.cwd !== cwd) continue
          if (thread.running) thread.staleAfterTurn = true
          else if (hostAlive(thread.host)) void stopHost(thread).catch(() => {})
        }
        return { trusted: true, cwd }
      }
      case 'codeDesktop/mentions/list': {
        // What the agent's own `@` can name besides files (adapter.mentionTargets: Qwen's @mcp:<server> / @ext:<name>),
        // for the app's @ menu; the app inserts each target's text as typed.
        requireAgent()
        if (!adapter.mentionTargets) throw new RpcError(METHOD_NOT_FOUND, `${adapter.name} has no @ targets besides files.`)
        const cwd = typeof params.cwd === 'string' && path.isAbsolute(params.cwd) ? params.cwd : null
        const data = (adapter.mentionTargets(ctx, cwd) ?? []).filter((entry) => entry && typeof entry.name === 'string' && typeof entry.text === 'string').slice(0, 200)
          .map((entry) => ({ kind: entry.kind === 'extension' ? 'extension' : 'mcp', name: entry.name.slice(0, 120), text: entry.text.slice(0, 160), description: typeof entry.description === 'string' ? entry.description.slice(0, 200) : '' }))
        return { data }
      }
      case 'codeDesktop/hooks/setEnabled': {
        requireAgent()
        if (!adapter.setHookEnabled) throw new RpcError(METHOD_NOT_FOUND, `${adapter.name} hooks can’t be switched from here.`)
        if (typeof params.key !== 'string' || !params.key || typeof params.enabled !== 'boolean') throw invalidParams('key and enabled are required')
        const cwd = typeof params.cwd === 'string' && path.isAbsolute(params.cwd) ? params.cwd : null
        adapter.setHookEnabled(ctx, cwd, params.key, params.enabled)
        // A running agent read its hooks when it started: idle sessions restart with the change.
        for (const thread of threads.values()) {
          if (thread.running) thread.staleAfterTurn = true
          else if (hostAlive(thread.host)) void stopHost(thread).catch(() => {})
        }
        return { key: params.key, enabled: params.enabled }
      }
      case 'hooks/list':
        // The agent's own hooks (Kimi: config.toml [[hooks]] and plugin hooks) as Codex HookMetadata.
        return { data: (Array.isArray(params.cwds) && params.cwds.length ? params.cwds : [os.homedir()]).map((cwd) => {
          try { return { cwd, hooks: adapter?.hooks?.(ctx, cwd) ?? [], warnings: [], errors: [] } } catch (error) { return { cwd, hooks: [], warnings: [], errors: [{ path: cwd, message: error?.message ?? String(error) }] } }
        }) }
      case 'codeDesktop/tools/list':
        requireAgent()
        return toolsList(params)
      case 'codeDesktop/systemPrompt/preview':
        return systemPromptPreview(params)
      case 'codeDesktop/contextUsage/read': {
        const empty = { categories: {}, memoryFiles: [], mcpTools: [], agents: [], measure: null }
        if (!adapter?.contextBreakdown || typeof params?.threadId !== 'string' || !params.threadId) return empty
        const thread = threads.get(params.threadId) ?? null
        const result = await Promise.resolve(adapter.contextBreakdown(ctx, params.threadId, thread?.host ?? null)).catch(() => null)
        return result && typeof result === 'object' ? result : empty
      }
      case 'codeDesktop/sideQuestion':
        return sideQuestion(params)
      case 'codeDesktop/sideQuestion/cancel': {
        const entry = sideQuestions.get(params?.requestId)
        entry?.cancel?.()
        return { cancelled: Boolean(entry) }
      }
      case 'codeDesktop/sudo/review':
        return reviewSudoCommand(params)
      case 'codeDesktop/sudo/review/cancel': {
        const entry = sudoReviews.get(params?.requestId)
        entry?.cancel?.()
        return { cancelled: Boolean(entry) }
      }
      case 'codeDesktop/sudo/explain':
        return explainSudoCommand(params)
      case 'codeDesktop/sudo/explain/cancel': {
        const entry = sudoReviews.get(params?.requestId)
        entry?.cancel?.()
        return { cancelled: Boolean(entry) }
      }
      case 'thread/start': {
        const thread = await createThread(params)
        invalidateAgentSessionsCache()
        const response = sessionResponse(thread)
        notify('thread/started', { thread: response.thread })
        return response
      }
      case 'codeDesktop/thread/import': return importThread(params)
      case 'thread/resume': {
        const thread = assertOpenThread(await openThread(requireId(params.threadId)))
        if (typeof thread.cwd === 'string') lastCwd = thread.cwd
        const folderMessages = hostAlive(thread.host) ? [] : folderNotices(thread.cwd)
        let liveBackground = false
        if (!thread.running && hostAlive(thread.host) && thread.sessionReady) {
          await refreshBackground(thread)
          assertOpenThread(thread)
          let scheduled = false
          try { scheduled = Boolean(adapter.keepLoaded?.(thread)) } catch {}
          liveBackground = hasBackgroundWork(thread) || scheduled
        }
        applySettings(thread, params, { preservePermission: thread.running || liveBackground })
        const response = sessionResponse(thread, { includeTurns: params.excludeTurns !== true })
        setImmediate(() => { if (isThreadActive(thread)) warnFolder(thread, folderMessages) })
        if (params.initialTurnsPage) response.initialTurnsPage = pageTurns(thread.projector.turns, params.initialTurnsPage, thread.projector)
        response.turnsBackwardsCursor = null
        response.itemsBackwardsCursor = null
        thread.publishStatus()
        setImmediate(() => {
          if (!isThreadActive(thread)) return
          if (thread.usage.last || thread.usage.contextUsed || (thread.running && thread.liveUsage?.usage)) publishCurrentUsage(thread)
          if (thread.projector.plan?.length) notify('turn/plan/updated', { threadId: thread.id, turnId: thread.projector.turns.at(-1)?.id ?? '', explanation: null, plan: thread.projector.plan })
          // Re-announce delegates' usage (and active turn with original startedAt while still running) for a reconnected renderer.
          for (const delegate of thread.delegates?.values() ?? []) {
            if (delegate.status === 'running' || delegate.status === 'pendingInit') {
              const child = thread.children.get(delegate.id)
              if (child?.projector?.activeTurn) {
                notify('turn/started', { threadId: delegate.id, turn: child.projector.snapshot(child.projector.activeTurn) })
              }
            }
            delegate.usageTotal = undefined
            publishDelegateUsage(thread, delegate.id)
          }
        })
        // The agent process starts in the background (reusing a warm spare when available), so the first turn is quick;
        // once opened, replenish a spare beside it for /clear or New session. While a turn or background work is active
        // on the live host, never restart or tighten permissions on a UI re-attach (thread/resume); mark stale instead.
        if (!thread.running && !liveBackground) {
          void ensureHost(thread).then(async () => {
            if (!isThreadActive(thread) || thread.running) return
            await applyAgentMode(thread)
            await applyModel(thread)
            if (isThreadActive(thread) && !thread.running) warmSpare(thread)
          }).catch((error) => log(`resume ${thread.id}: ${error?.message ?? error}`))
        } else {
          warmSpare(thread)
          if (adapter.workflowTasks && hasRunningWorkflows(thread)) {
            watchWorkflows(thread)
            if (hostAlive(thread.host) && thread.sessionReady && !thread.workflowPolling) void pollWorkflows(thread)
          }
          if (hostAlive(thread.host) && thread.sessionReady && keyOf(launchConfig(thread)) !== thread.hostKey) {
            thread.staleAfterTurn = true
          }
        }
        return response
      }
      case 'thread/read': {
        const id = requireId(params.threadId)
        if (!store.has(id) && !threads.has(id)) {
          const found = (await listAgentSessions().catch(() => [])).find((session) => session.sessionId === id)
          if (closed) throw new RpcError(SERVER_ERROR, 'OpenClaude Desktop core stopped.')
          if (!found) throw threadNotFound(id)
          store.update(id, { cwd: found.cwd ?? os.homedir(), createdAt: found.createdAt ?? Date.now(), updatedAt: found.updatedAt ?? Date.now(), agentTitle: found.title ?? null, preview: found.preview ?? null, source: 'agent' })
        }
        if (store.get(id).deleted) throw threadNotFound(id)
        if (params.includeTurns === true) await turnsOf(id)
        const child = [...threads.values()].flatMap((thread) => [...thread.children.values()]).find((entry) => entry.id === id)
        return { thread: threadObject(id, { includeTurns: params.includeTurns === true, child }) }
      }
      case 'thread/turns/list': {
        const id = requireId(params.threadId)
        if (store.get(id).deleted) throw threadNotFound(id)
        return pageTurns(await turnsOf(id), params, threads.get(id)?.projector)
      }
      case 'thread/items/list': {
        const id = requireId(params.threadId)
        let entries = (await turnsOf(id)).flatMap((turn) => turn.items.map((item) => ({ turnId: turn.id, item })))
        if (params.turnId) entries = entries.filter((entry) => entry.turnId === params.turnId)
        if (params.sortDirection === 'desc') entries.reverse()
        const start = params.cursor ? Number.parseInt(String(params.cursor), 10) || 0 : 0
        const size = Number.isInteger(params.limit) && params.limit > 0 ? params.limit : 200
        return { data: entries.slice(start, start + size), nextCursor: start + size < entries.length ? String(start + size) : null, backwardsCursor: null }
      }
      case 'thread/list':
        return listThreads(params)
      case 'thread/name/set': {
        const id = requireId(params.threadId)
        const name = typeof params.name === 'string' ? params.name.trim() : ''
        store.update(id, { name: name || null })
        invalidateAgentSessionsCache()
        if (name && adapter?.renameSession) {
          const live = threads.get(id)
          if (adapter.sessionFeatures?.profileOffline) void profileOp(id, (extra) => adapter.renameSession(ctx, id, name, null, extra), 'rename')
          else void adapter.renameSession(ctx, id, name, live?.sessionReady ? live.host : null).catch(() => {})
        }
        notify('thread/name/updated', { threadId: id, ...(name ? { threadName: name } : {}) })
        return {}
      }
      case 'thread/archive': {
        const id = requireId(params.threadId)
        store.update(id, { archived: true, archiveChangedAt: Date.now() })
        invalidateAgentSessionsCache()
        const live = threads.get(id)
        if (live && !live.running) { void evictThread(id, live).then(() => agentArchive(id, true)) }
        else void agentArchive(id, true)
        notify('thread/archived', { threadId: id })
        return {}
      }
      case 'thread/unarchive': {
        const id = requireId(params.threadId)
        if (!store.has(id) || store.get(id).deleted) throw threadNotFound(id)
        store.update(id, { archived: false, archiveChangedAt: Date.now() })
        invalidateAgentSessionsCache()
        void agentArchive(id, false)
        notify('thread/unarchived', { threadId: id })
        return { thread: threadObject(id) }
      }
      case 'thread/delete': {
        const id = requireId(params.threadId)
        await discardThread(id)
        invalidateAgentSessionsCache()
        notify('thread/deleted', { threadId: id })
        return {}
      }
      case 'thread/unsubscribe':
      case 'thread/close': {
        const id = requireId(params.threadId)
        const live = threads.get(id)
        const loaded = Boolean(live && !live.closing)
        const openEpoch = live?.openEpoch ?? 0
        if (method === 'thread/close' && !loaded && opening.has(id)) {
          bumpCloseGen(id)
          opening.delete(id)
        }
        if (loaded && method === 'thread/unsubscribe') {
          await refreshBackground(live)
          if (closed || live.closing || threads.get(id) !== live) return { status: 'notLoaded' }
          if ((live.openEpoch ?? 0) !== openEpoch) return { status: 'unsubscribed' }
        }
        // A session with work scheduled in its agent process (Qwen's cron jobs and /loop) stays loaded: closing it would
        // stop that work silently.
        let scheduled = false
        try { scheduled = method === 'thread/unsubscribe' && Boolean(live && adapter.keepLoaded?.(live)) } catch {}
        // Background commands (the agent's run_in_background shells in this bridge's terminals, or in processes of the
        // agent's own) die with the session's process: an unsubscribe while they run releases the session only once
        // they have finished, instead of killing a build or dev server the user started and walked away from.
        if (loaded && threads.get(id) === live && !live.closing) {
          const busy = live.running || live.pending.size || live.queue.length || scheduled || (method === 'thread/unsubscribe' && (hasBackgroundWork(live) || Boolean(live.ensuring)))
          if (!busy) {
            void evictThread(id, live)
          } else if (method === 'thread/unsubscribe') {
            releaseWhenSettled(live)
          }
        }
        return method === 'thread/unsubscribe' ? { status: loaded ? 'unsubscribed' : 'notLoaded' } : {}
      }
      case 'turn/start': {
        if (params.outputSchema) throw new RpcError(INVALID_PARAMS, `${adapter?.name ?? 'This core'} cannot enforce an output schema.`)
        const thread = assertOpenThread(await openThread(requireId(params.threadId)))
        clearHostIdleTimer(thread)
        clearPostCreateSpareTimer(thread)
        applySettings(thread, params)
        touchSpares()
        const turnId = `turn-${randomUUID()}`
        const input = Array.isArray(params.input) ? params.input : []
        // A turn the agent just began on its own (adapter.agentTurnLog) makes this message wait for it.
        if (adapter.agentTurnLog && !thread.running) pollAgentTurns(thread)
        if (thread.running) {
          thread.queue.push({ id: randomUUID(), input, clientUserMessageId: params.clientUserMessageId ?? null, turnId })
          notify('thread/queue/changed', { threadId: thread.id })
        } else {
          void runTurn(thread, { input, turnId, clientId: params.clientUserMessageId ?? null })
        }
        return { turn: { id: turnId, items: [], itemsView: 'notLoaded', status: 'inProgress', error: null, startedAt: null, completedAt: null, durationMs: null } }
      }
      case 'codeDesktop/sessionLog/export': {
        // /export's ZIP: the agent's own archive of the session (adapter.sessionLogExport: Kimi's `kimi export`).
        requireAgent()
        if (!adapter.sessionLogExport) throw new RpcError(METHOD_NOT_FOUND, `${adapter.name} can’t export session logs.`)
        const id = requireId(params.threadId)
        const target = typeof params.path === 'string' ? params.path : ''
        if (!path.isAbsolute(target) || !/\.zip$/i.test(target) || target.includes('\0')) throw invalidParams('Choose where to save the .zip file.')
        const live = threads.get(id)
        if (!live && (!store.has(id) || store.get(id).deleted)) throw threadNotFound(id)
        const meta = live?.meta ?? store.get(id)
        await adapter.sessionLogExport(ctx, id, target, { cwd: live?.agentCwd ?? meta.agentCwd ?? live?.cwd ?? meta.cwd ?? null })
        return { path: target }
      }
      case 'codeDesktop/turn/continue': {
        // Try again by the agent's own recovery (adapter.continueCheck: Qwen's qwen/control/session/continue) instead of
        // sending the failed prompt again. accepted false: nothing to resume, so the app sends the message again.
        requireAgent()
        if (!adapter.continueCheck) throw new RpcError(METHOD_NOT_FOUND, `${adapter.name} can’t resume a turn.`)
        const thread = await openThread(requireId(params.threadId))
        if (thread.running) return { accepted: false }
        const host = await ensureHost(thread)
        let accepted = false
        try { accepted = await adapter.continueCheck(ctx, host, thread.id) } catch (error) { log(`continue check: ${error?.message ?? error}`) }
        if (!accepted) return { accepted: false }
        const turnId = `turn-${randomUUID()}`
        void runTurn(thread, { input: [], turnId, continuation: true })
        return { accepted: true, turn: { id: turnId, items: [], itemsView: 'notLoaded', status: 'inProgress', error: null, startedAt: null, completedAt: null, durationMs: null } }
      }
      case 'turn/steer': {
        const thread = await openThread(requireId(params.threadId))
        const active = thread.projector.activeTurn
        if (!thread.running || !active || (params.expectedTurnId && active.id !== params.expectedTurnId) || thread.compaction)
          throw new RpcError(INVALID_REQUEST, 'No active turn to steer.', { codexErrorInfo: 'activeTurnNotSteerable' })
        // An agent that pulls steered messages itself (adapter.steerDrain): they wait in the thread until it asks
        // between tool batches (drainSteer), as Codex's pending input does; the app shows them as pending meanwhile.
        if (adapter.steerDrain) {
          thread.steerBuffer ??= []
          thread.steerBuffer.push({ input: params.input, text: inputText(params.input), clientId: params.clientUserMessageId ?? null })
          return { turnId: active.id }
        }
        if (!adapter.steer) throw new RpcError(INVALID_REQUEST, `${adapter.name} cannot take input during a turn; it was queued instead.`, { codexErrorInfo: 'activeTurnNotSteerable' })
        await adapter.steer(ctx, thread.host, thread.id, inputText(params.input))
        const notes = []
        thread.projector.pushItem(notes, active, { type: 'userMessage', id: thread.projector.nextId('user'), clientId: params.clientUserMessageId ?? null, content: params.input }, Date.now())
        emit(notes)
        return { turnId: active.id }
      }
      case 'turn/interrupt': {
        const id = requireId(params.threadId)
        const expectedTurnId = typeof params.turnId === 'string' && params.turnId.trim() ? params.turnId.trim() : null
        const thread = threads.get(id)
        if (thread) {
          const activeTurnId = thread.prompt?.turnId ?? thread.projector.activeTurn?.id ?? thread.agentTurn?.turnId ?? null
          if (!expectedTurnId || (activeTurnId && activeTurnId === expectedTurnId)) {
            await interrupt(thread)
          }
        }
        // A MiniMax delegate: its root thread stops its delegations (mcode/session/delegation/stop).
        const meta = !thread && store.has(id) ? store.get(id) : null
        // A delegate that runs as its own conversation (Antigravity): that conversation alone is stopped.
        if (meta?.delegate && meta.rootThreadId && adapter.stopDelegate) {
          const root = threads.get(meta.rootThreadId)
          if (root?.delegates?.has(id)) {
            if (hostAlive(root.host)) { try { await adapter.stopDelegate(ctx, root.host, id) } catch (error) { log(`stop delegate: ${error?.message ?? error}`) } }
            delegateStopped(root, id)
          } else if (root) {
            if (hostAlive(root.host)) { try { await adapter.stopDelegate(ctx, root.host, id) } catch (error) { log(`stop delegate: ${error?.message ?? error}`) } }
            root.delegates ??= new Map()
            root.delegates.set(id, { id, status: 'interrupted', callId: null, polled: true, stopped: true })
            delegateStopped(root, id)
          } else if (meta.delegateStatus === 'running' || meta.delegateStatus === 'pendingInit') {
            store.update(id, { delegateStatus: 'interrupted', updatedAt: Date.now() })
            syncDelegateStats(null, id, 'interrupted', { live: true, orphaned: true })
            notify('thread/status/changed', { threadId: id, status: { type: 'idle' } })
            notifyDelegateSettled(id, 'interrupted', { hadTurnCompleted: false, hasCallId: false })
          }
        } else if (meta?.delegate && (meta.delegateStatus === 'running' || meta.delegateStatus === 'pendingInit') && (!meta.rootThreadId || !threads.get(meta.rootThreadId)?.delegates?.has(id))) {
          const root = meta.rootThreadId ? threads.get(meta.rootThreadId) : null
          if (root) abortDelegatePending(root, id, 'Sub-agent stopped.')
          store.update(id, { delegateStatus: 'interrupted', updatedAt: Date.now() })
          syncDelegateStats(root, id, 'interrupted', { live: true, orphaned: true })
          notify('thread/status/changed', { threadId: id, status: { type: 'idle' } })
          notifyDelegateSettled(id, 'interrupted', { hadTurnCompleted: false, hasCallId: false })
        }
        if (meta?.delegate && meta.rootThreadId && adapter.stopDelegation) {
          const root = threads.get(meta.rootThreadId)
          if (hostAlive(root?.host) && root.sessionReady) await adapter.stopDelegation(ctx, root.host, root.id).catch((error) => log(`stop delegation: ${error?.message ?? error}`))
        }
        return {}
      }
      case 'thread/compact/start': {
        const thread = await openThread(requireId(params.threadId))
        if (!adapter.compactCommand) throw new RpcError(METHOD_NOT_FOUND, `${adapter.name} compacts its context on its own.`)
        if (closed || thread.closing || threads.get(thread.id) !== thread) throw threadNotFound(thread.id)
        if (thread.running) throw new RpcError(INVALID_REQUEST, 'Wait for the current turn to finish before compacting.', { codexErrorInfo: 'activeTurnNotSteerable' })
        // codeDesktop.instructions: /compact's own instructions, for an agent whose command takes them (Kimi's
        // `/compact [<instruction>]`, adapter.compactInstructions); one line, so the command stays a command.
        const instructions = adapter.compactInstructions && typeof params.codeDesktop?.instructions === 'string' ? params.codeDesktop.instructions.replace(/\s+/g, ' ').trim().slice(0, 4000) : ''
        const prompt = instructions ? `${adapter.compactCommand} ${instructions}` : adapter.compactCommand
        const pendingCompact = Symbol('compact')
        clearHostIdleTimer(thread)
        thread.compactPending = pendingCompact
        setImmediate(() => {
          if (thread.compactPending !== pendingCompact) return
          thread.compactPending = null
          if (closed || thread.closing || threads.get(thread.id) !== thread || thread.running) return
          void runTurn(thread, { input: [], compaction: true, prompt })
        })
        return {}
      }
      case 'review/start': {
        const thread = await openThread(requireId(params.threadId))
        if (thread.running) throw new RpcError(INVALID_REQUEST, 'Wait for the current turn to finish before starting a review.')
        // The agent's own review command when it has one (adapter.reviewCommand: Qwen's /review skill), else the generic prompt.
        const turnId = `turn-${randomUUID()}`
        // An agent with a dedicated review run (adapter.reviewRun: MiniMax's `mcode exec review`) for this target: its
        // structured result becomes the turn's reply.
        const own = adapter.reviewRun?.(ctx, params.target ?? null, thread) ?? null
        if (own) {
          void runTurn(thread, { input: [{ type: 'text', text: own.label, text_elements: [] }], turnId, review: true, local: (state) => agentReview(thread, own, state) })
          return { turn: { id: turnId, items: [], itemsView: 'notLoaded', status: 'inProgress', error: null, startedAt: null, completedAt: null, durationMs: null }, reviewThreadId: thread.id }
        }
        const prompt = adapter.reviewCommand?.(params.target) ?? reviewPrompt(params.target)
        void runTurn(thread, { input: [{ type: 'text', text: prompt, text_elements: [] }], turnId, review: true })
        return { turn: { id: turnId, items: [], itemsView: 'notLoaded', status: 'inProgress', error: null, startedAt: null, completedAt: null, durationMs: null }, reviewThreadId: thread.id }
      }
      case 'thread/fork': {
        const source = await openThread(requireId(params.threadId))
        if (source.running) throw new RpcError(INVALID_REQUEST, 'Wait for the current turn to finish before forking.')
        // 'Fork from here': lastTurnId is the last turn the fork keeps. The agent forks the whole session, then the fork
        // is rewound to that turn with the agent's own rewind (its history, and what the model sees next, end there).
        const turns = source.projector.turns
        const named = typeof params.lastTurnId === 'string' && params.lastTurnId ? turns.findIndex((turn) => turn.id === params.lastTurnId) : -1
        if (named < 0 && typeof params.lastTurnId === 'string' && params.lastTurnId && turns.length) throw invalidParams('Unknown turn.')
        const keep = named >= 0 ? named + 1 : turns.length
        const partial = keep < turns.length
        if (partial && !(adapter.sessionFeatures?.revert && adapter.revertSession)) throw new RpcError(METHOD_NOT_FOUND, `${adapter.name} can fork only the whole conversation, not from an earlier message.`)
        // /cd: the fork continues in another folder when the agent can move a session (adapter.changeDirectory: Qwen).
        const target = typeof params.cwd === 'string' && params.cwd ? await normalizeCwd(params.cwd) : null
        const newId = await forkThread(source)
        // A fork with a home of its own (adapter.forkHome: MiniMax, whose home holds the mode's rules): never its source's.
        let ownHome = null
        if (adapter.forkHome) {
          try { ownHome = adapter.forkHome(ctx, { source, threadDir: store.threadDir(newId) }) ?? null } catch (error) {
            await discardThread(newId).catch(() => {})
            throw new RpcError(SERVER_ERROR, error?.message ?? String(error))
          }
        }
        const home = ownHome ? { agentHome: ownHome } : { ...(source.agentHome ? { agentHome: source.agentHome } : {}), ...(source.launchDir && source.agentHome && source.agentHome !== 'real' ? { launchDir: source.launchDir } : {}) }
        const permission = source.permission ? { ...source.permission, writableRoots: [...(source.permission.writableRoots ?? [])] } : undefined
        const usageMeta = !partial ? {
          usageTotal: source.usage?.total ? { ...source.usage.total } : null,
          lastUsage: source.usage?.last ? { ...source.usage.last } : null,
          contextUsed: Number.isFinite(source.usage?.contextUsed) ? source.usage.contextUsed : null,
          contextWindow: Number.isFinite(source.usage?.contextWindow) ? source.usage.contextWindow : null,
        } : {}
        const meta = store.update(newId, { cwd: source.cwd, createdAt: Date.now(), updatedAt: Date.now(), forkedFromId: source.id, source: 'bridge', preview: source.projector.preview, model: source.model, effort: source.effort, ...(permission ? { permission } : {}), custom: source.custom, tools: source.tools, developerInstructions: source.developerInstructions, ...home, ...(source.agentCwd ? { agentCwd: source.agentCwd } : {}), ...usageMeta })
        store.writeHistory(newId, { turns: detachForkedDelegates(source.projector.persist()), plan: source.projector.plan })
        const fork = new Thread(newId, meta)
        applySettings(fork, params)
        threads.set(newId, fork)
        if (partial) {
          try {
            await revertThread(fork, keep, { quiet: true })
            const droppedItemIds = new Set(fork.projector.turns.slice(keep).flatMap((turn) => (turn.items ?? []).map((item) => item?.id).filter(Boolean)))
            fork.projector.turns = fork.projector.turns.slice(0, keep)
            await syncRevertedThread(fork, keep, { emitNotifications: false, droppedItemIds })
          } catch (error) {
            // No half-made fork is left behind: the agent's copy goes too.
            await discardThread(newId).catch(() => {})
            throw error instanceof RpcError ? error : new RpcError(SERVER_ERROR, `${adapter.name} could not fork from that message: ${error?.message ?? error}`)
          }
        } else if (fork.usage.contextUsed === null && fork.projector.turns.length && adapter.contextUsage) {
          try {
            const fill = await adapter.contextUsage(ctx, fork.id, fork.host)
            if (Number.isFinite(fill?.used) && fill.used > 0) {
              fork.usage.contextUsed = fill.used
              if (Number.isFinite(fill?.size) && fill.size > 0) fork.usage.contextWindow = fill.size
              fork.remember()
            }
          } catch (error) { log(`fork context usage: ${error?.message ?? error}`) }
        }
        if (target && target !== fork.cwd && adapter.changeDirectory) {
          try { await moveThread(fork, target) } catch (error) { log(`fork cwd: ${error?.message ?? error}`) }
        }
        const response = sessionResponse(fork, { includeTurns: params.excludeTurns !== true })
        notify('thread/started', { thread: response.thread })
        if (fork.usage.last || fork.usage.contextUsed) fork.publishUsage()
        return response
      }
      case 'thread/revert':
      case 'thread/rollback': {
        const thread = await openThread(requireId(params.threadId))
        if (thread.running) throw new RpcError(INVALID_REQUEST, 'Wait for the current turn to finish before rewinding.')
        const index = thread.projector.turns.findIndex((turn) => turn.id === params.beforeTurnId)
        if (index < 0) throw invalidParams('Unknown turn.')
        // codeDesktop.restoreFiles (capabilities.rewindFiles): the agent's own file edits after that turn go back first.
        const restoreLive = params.codeDesktop?.restoreFiles === true && adapter.sessionFeatures?.revertFiles === 'live'
        if (params.codeDesktop?.restoreFiles === true && adapter.revertFiles && !restoreLive) {
          const keep = thread.projector.turns.slice(0, index).filter((turn) => !turn.synthetic).length
          const turnText = inputText(thread.projector.turns[index]?.items.find((item) => item.type === 'userMessage')?.content ?? []) || null
          const files = adapter.revertFiles(ctx, thread.id, keep, turnText)
          if (files.skipped.length) notify('warning', { threadId: thread.id, message: `Some files changed after ${adapter.name} edited them, so they were left as they are: ${files.skipped.join(', ')}.` })
        }
        // An agent that restores its own checkpoints in the same rewind (sessionFeatures.revertFiles 'live': Qwen's
        // file history) does both at once and says which files came back.
        const files = await revertThread(thread, index, { restoreFiles: restoreLive })
        const droppedItemIds = new Set(thread.projector.turns.slice(index).flatMap((turn) => (turn.items ?? []).map((item) => item?.id).filter(Boolean)))
        thread.projector.turns = thread.projector.turns.slice(0, index)
        await syncRevertedThread(thread, index, { emitNotifications: true, droppedItemIds })
        notify('thread/reverted', { threadId: thread.id })
        const restored = restoreLive && files && typeof files === 'object' ? { filesRestored: Array.isArray(files.filesChanged) ? files.filesChanged : [], filesFailed: Array.isArray(files.filesFailed) ? files.filesFailed : [] } : null
        if (restored?.filesFailed.length) notify('warning', { threadId: thread.id, message: `${adapter.name} could not restore some files: ${restored.filesFailed.slice(0, 10).join(', ')}${restored.filesFailed.length > 10 ? ', …' : ''}` })
        return { thread: threadObject(thread.id), turnsBackwardsCursor: null, itemsBackwardsCursor: null, ...(restored ? { codeDesktop: restored } : {}) }
      }
      case 'thread/queue/add': {
        const thread = assertOpenThread(await openThread(requireId(params.threadId)))
        const entry = { id: randomUUID(), input: Array.isArray(params.input) ? params.input : [], clientUserMessageId: typeof params.clientUserMessageId === 'string' ? params.clientUserMessageId : null }
        clearHostIdleTimer(thread)
        thread.queue.push(entry)
        notify('thread/queue/changed', { threadId: thread.id })
        setImmediate(() => drainQueue(thread))
        return { queuedSubmission: entry }
      }
      case 'thread/queue/list': {
        const live = threads.get(requireId(params.threadId))
        return { data: live ? live.queue.map(({ id, input, clientUserMessageId }) => ({ id, input, clientUserMessageId })) : [], nextCursor: null }
      }
      case 'thread/queue/delete': {
        const thread = await openThread(requireId(params.threadId))
        const index = thread.queue.findIndex((entry) => entry.id === params.queuedSubmissionId)
        if (index < 0) throw invalidParams('That queued message already started.')
        thread.queue.splice(index, 1)
        notify('thread/queue/changed', { threadId: thread.id })
        if (!thread.queue.length && !thread.running) scheduleHostIdle(thread)
        return {}
      }
      case 'thread/queue/update': {
        const thread = await openThread(requireId(params.threadId))
        const entry = thread.queue.find((candidate) => candidate.id === params.queuedSubmissionId)
        if (!entry) throw invalidParams('That queued message already started.')
        entry.input = Array.isArray(params.input) ? params.input : entry.input
        notify('thread/queue/changed', { threadId: thread.id })
        return { queuedSubmission: { id: entry.id, input: entry.input, clientUserMessageId: entry.clientUserMessageId } }
      }
      case 'thread/queue/reorder': {
        const thread = await openThread(requireId(params.threadId))
        const ids = Array.isArray(params.queuedSubmissionIds) ? params.queuedSubmissionIds : []
        if (ids.length !== thread.queue.length || new Set(ids).size !== ids.length || ids.some((id) => !thread.queue.some((entry) => entry.id === id))) throw invalidParams('queuedSubmissionIds must list every queued message exactly once.')
        thread.queue = ids.map((id) => thread.queue.find((entry) => entry.id === id))
        notify('thread/queue/changed', { threadId: thread.id })
        return {}
      }
      case 'thread/queue/start': {
        const thread = await openThread(requireId(params.threadId))
        const index = params.queuedSubmissionId ? thread.queue.findIndex((entry) => entry.id === params.queuedSubmissionId) : 0
        if (index < 0 || !thread.queue.length) throw new RpcError(INVALID_REQUEST, thread.queue.length ? 'That queued message already started.' : 'The queue is empty.')
        const [entry] = thread.queue.splice(index, 1)
        if (thread.running && adapter.steer) {
          await adapter.steer(ctx, thread.host, thread.id, inputText(entry.input))
        } else thread.queue.unshift(entry)
        notify('thread/queue/changed', { threadId: thread.id })
        setImmediate(() => drainQueue(thread))
        return {}
      }
      // The agent's own settings OpenClaude Desktop can change (adapter.coreSettings: Gemini's and Qwen's settings.json keys).
      case 'codeDesktop/coreSettings/read': {
        requireAgent()
        if (!adapter.coreSettings) throw new RpcError(METHOD_NOT_FOUND, `${adapter.name} has no settings here.`)
        const file = adapter.coreSettings.file(agentEnv)
        return { file, settings: coreSettingsView(await coreSettingDefs(), readCoreSettings()) }
      }
      case 'codeDesktop/coreSettings/write': {
        requireAgent()
        if (!adapter.coreSettings) throw new RpcError(METHOD_NOT_FOUND, `${adapter.name} has no settings here.`)
        const defs = await coreSettingDefs()
        const def = defs.find((entry) => entry.key === params?.key)
        if (!def) throw invalidParams('Unknown setting.')
        let value
        try { value = coreSettingValue(def, params.value ?? null) } catch (error) { throw invalidParams(error.message) }
        const file = adapter.coreSettings.file(agentEnv)
        try { writeCoreSetting(def.key, value) } catch (error) { throw invalidParams(error?.message ?? String(error)) }
        // Loaded threads pick the change up with a fresh process (a running one once its turn has ended).
        staleAll()
        return { file, settings: coreSettingsView(defs, readCoreSettings()) }
      }
      case 'thread/goal/get': {
        const thread = await openThread(requireId(params.threadId))
        if (adapter.readGoal && thread.goal === undefined) { try { applyGoal(thread, adapter.readGoal(ctx, thread)) } catch {} }
        return { goal: thread.goal ?? null }
      }
      case 'thread/goal/set':
      case 'thread/goal/clear': {
        if (!adapter?.goalSet) throw new RpcError(METHOD_NOT_FOUND, `${adapter?.name ?? 'This core'} has no goals.`)
        const thread = await openThread(requireId(params.threadId))
        const host = await ensureHost(thread, { keepRunning: true })
        if (method === 'thread/goal/clear') await adapter.goalClear(thread, host)
        else await adapter.goalSet(thread, host, { objective: params.objective, status: params.status })
        return method === 'thread/goal/clear' ? {} : { goal: thread.goal ?? null }
      }
      case 'thread/backgroundTerminals/list': {
        const live = threads.get(requireId(params.threadId))
        if (live) await refreshBackground(live)
        // codeDesktop.startedAtMs: when it started, for the task's running time (the app otherwise counts from when it saw it).
        const data = live ? live.services.running().map((term) => ({ itemId: live.terminalCalls.get(term.id) ?? term.id, processId: term.id, command: term.command, cwd: term.cwd, osPid: term.pid ?? null, cpuPercent: null, rssKb: null, ...(Number.isFinite(term.startedAtMs) ? { codeDesktop: { startedAtMs: term.startedAtMs } } : {}) })) : []
        // Commands the agent backgrounded in processes of its own (Gemini's is_background shell commands).
        if (live && adapter.backgroundProcesses) {
          // stoppable: false (Kimi's background sub-agents: ACP has no way to stop one): the app offers no Stop for it.
          try {
            for (const entry of adapter.backgroundProcesses(live, ctx)) {
              const codeDesktop = { ...(entry.stoppable === false ? { stoppable: false } : {}), ...(Number.isFinite(entry.startedAtMs) ? { startedAtMs: entry.startedAtMs } : {}), ...(entry.description ? { description: entry.description } : {}) }
              data.push({ itemId: entry.itemId, processId: entry.processId, command: entry.command, cwd: entry.cwd ?? live.cwd, osPid: entry.osPid ?? null, cpuPercent: null, rssKb: null, ...(Object.keys(codeDesktop).length ? { codeDesktop } : {}) })
            }
          } catch (error) { log(`background processes: ${error?.message ?? error}`) }
        }
        return { data, nextCursor: null }
      }
      case 'thread/backgroundTerminals/terminate': {
        const live = threads.get(requireId(params.threadId))
        const term = live?.services.terminals.get(params.processId)
        if (!term && live && adapter.stopBackground) {
          let terminated = false
          try { terminated = (await adapter.stopBackground(live, String(params.processId ?? ''))) === true } catch (error) { log(`stop background: ${error?.message ?? error}`) }
          if (terminated && !live.running && isThreadActive(live)) scheduleHostIdle(live)
          return { terminated }
        }
        if (!term || term.exit) return { terminated: false }
        live.services.kill(term)
        if (!live.services.running().length && !live.running && isThreadActive(live)) scheduleHostIdle(live)
        return { terminated: true }
      }
      case 'codeDesktop/workflow/stop': {
        if (!adapter?.workflowRun) throw new RpcError(METHOD_NOT_FOUND, `${adapter?.name ?? 'This core'} runs no workflows of its own.`)
        const thread = await openThread(requireId(params.threadId))
        return stopWorkflow(thread, params.runId)
      }
      case 'codeDesktop/workflow/pause': {
        if (!adapter?.workflowRun || !adapter.pauseWorkflow) throw new RpcError(METHOD_NOT_FOUND, `${adapter?.name ?? 'This core'} can’t pause its workflows.`)
        const thread = await openThread(requireId(params.threadId))
        return pauseWorkflow(thread, params.runId, params.paused)
      }
      case 'thread/backgroundTerminals/clean': {
        const live = threads.get(requireId(params.threadId))
        if (live) for (const [id, term] of live.services.terminals) if (term.exit) {
          live.services.terminals.delete(id)
          live.terminalCalls.delete(id)
        }
        return {}
      }
      case 'codeDesktop/thread/permissions': {
        // A Mode change during a turn: the bridge's approval policy changes at once, the agent's plan mode
        // follows now (session/set_mode), the process sandbox at the next turn (never weaker meanwhile:
        // a stricter sandbox stays until then).
        const live = threads.get(requireId(params.threadId))
        if (!live) return { applied: false }
        applySettings(live, params)
        await applyAgentMode(live)
        return { applied: true }
      }
      case 'codeDesktop/diagnostics':
        return { agent: adapter?.id ?? null, binary: program.binary, runner: program.runner, version, stateDir, liveThreads: threads.size, sandbox: sandboxAvailable(), threads: [...threads.values()].map((thread) => ({ id: thread.id, sandboxed: thread.sandboxed, mode: thread.permission.mode, acpMode: thread.acp.mode, running: thread.running, pid: thread.host?.child?.pid ?? null })) }
      default:
        throw new RpcError(METHOD_NOT_FOUND, `${method} is not supported by the ${adapter?.name ?? 'ACP'} core.`)
    }
  }

  /** Removes a thread and the agent's own copy of its session (thread/delete; a fork that could not be finished). */
  async function discardThread(id) {
    bumpCloseGen(id)
    opening.delete(id)
    const live = threads.get(id)
    const cwd = live?.agentCwd ?? store.get(id).agentCwd ?? live?.cwd ?? store.get(id).cwd
    if (live) { live.deleted = true; await evictThread(id, live, 'Session deleted.') }
    else if (closingById.has(id)) await closingById.get(id).catch(() => {})
    // Collect all descendant sub-agent / delegate records (BFS over rootThreadId/parentThreadId) BEFORE deleting the
    // root's history so nested children and their on-disk files go with the main conversation.
    const childIds = []
    const seenChildren = new Set([id])
    const frontier = [id]
    while (frontier.length) {
      const parentId = frontier.shift()
      for (const other of store.ids()) {
        if (seenChildren.has(other)) continue
        const meta = store.get(other)
        if (meta && !meta.deleted && (meta.subagent || meta.delegate) && (meta.rootThreadId === parentId || meta.parentThreadId === parentId)) {
          seenChildren.add(other)
          childIds.push(other)
          frontier.push(other)
        }
      }
    }
    const childCwds = new Map()
    for (const childId of childIds) {
      const liveChild = threads.get(childId)
      const childMeta = store.get(childId)
      childCwds.set(childId, liveChild?.agentCwd ?? childMeta.agentCwd ?? liveChild?.cwd ?? childMeta.cwd ?? cwd)
      if (liveChild) { liveChild.deleted = true; threads.delete(childId); await closeThread(liveChild, 'Session deleted.') }
    }
    let removed = false
    try { removed = await removeAgentSession(id, cwd, { childIds }) } catch (error) { log(`delete ${id}: ${error?.message ?? error}`) }
    // A thread that owns its agent home (MiniMax) takes it along, unless a fork still uses it.
    const home = store.get(id).agentHome
    if (adapter?.sessionFeatures?.ownHome && home && home !== 'real' && home.startsWith(stateDir) && !store.ids().some((other) => other !== id && !store.get(other).deleted && store.get(other).agentHome === home)) {
      try { fs.rmSync(home, { recursive: true, force: true }); removed = true } catch {}
    }
    // The folder its first process launched from (a new session's pending-<uuid>: Kimi's home overlay, Qwen's system
    // settings) goes too, unless a fork still runs from it. Only ever a folder of this store's threads.
    const launchDir = store.get(id).launchDir
    const threadsRoot = path.dirname(store.threadDir(id))
    if (typeof launchDir === 'string' && path.dirname(path.resolve(launchDir)) === threadsRoot && path.resolve(launchDir) !== path.resolve(store.threadDir(id)) && !store.ids().some((other) => other !== id && !store.get(other).deleted && store.get(other).launchDir === launchDir)) {
      settleOverlaysIn(launchDir)
      try { fs.rmSync(launchDir, { recursive: true, force: true }) } catch {}
    }
    store.remove(id)
    store.update(id, { deleted: true, agentHistoryRemoved: removed })
    for (const childId of childIds) {
      let childRemoved = false
      try { childRemoved = await removeAgentSession(childId, childCwds.get(childId) ?? cwd) } catch (error) { log(`delete child ${childId}: ${error?.message ?? error}`) }
      store.remove(childId)
      store.update(childId, { deleted: true, agentHistoryRemoved: childRemoved })
    }
  }

  /**
   * codeDesktop/thread/import {cwd, title, messages: [{role, text, ts?}], turns?, importedFrom, …thread/start params}
   * (app/electron/chat-import targets.mjs, sent only by main.cjs importCoreThread): another agent's conversation as a
   * NEW native session of this agent, answered like thread/start (+ import {mode: 'history', messages}).
   *   write   adapter.importSession({cwd, title, messages, home, env, importedFrom, version, model}) → {sessionId}: the
   *           agent's own on-disk format under a fresh id, never an existing session (Gemini importGeminiSession,
   *           Kimi kimiImportSession — what `kimi import-sessions` writes —, Qwen qwenImportSession). The cwd is the
   *           realpath every later session/load|resume names (Gemini's project slug, Kimi's workdir key and Qwen's
   *           sanitizeCwd/hash all derive from it); home and env are the agent's own (agentEnv).
   *   index   the thread's metadata BEFORE opening it (openThread on an id it doesn't know asks the agent's session list,
   *           whose index may lag the files just written: Kimi), source 'bridge' (OpenClaude's own session, in the real
   *           agent home: no agentHome), the title as the user's name (an agent title never replaces it).
   *   open    params.turns (Codex turns) become threads/<id>.json and the agent process starts with the first turn
   *           (session/resume on Qwen and Kimi, beforeLoad → session/load → afterLoad on Gemini); without them openThread
   *           replays the new session through session/load now (replayHistory), so the history shown is the agent's.
   * An adapter without the hook (MiniMax: no safe writer, agents/minimax.js) is refused with METHOD_NOT_FOUND: the app
   * hands the transcript over instead. The writer gets `taken(id)` (ids this bridge already knows) and never picks one of
   * them; should an id it returns still collide, only what it wrote (`written`: the paths it created exclusively) is
   * removed — never by id, which could name the existing session. Any failure once the session is written (the index,
   * the display turns, opening it, the settings, the answer) deletes it again (discardImported), so the app's fallback
   * never leaves a duplicate session behind.
   */
  async function importThread(params) {
    requireAgent()
    if (typeof adapter.importSession !== 'function' || runnerRole) throw new RpcError(METHOD_NOT_FOUND, `${adapter.name} can’t import a conversation as one of its own sessions.`)
    if (!Array.isArray(params.messages) || !params.messages.length) throw invalidParams('messages must be a non-empty array of {role, text}.')
    if (params.messages.length > IMPORT_MAX_MESSAGES) throw invalidParams(`An imported conversation can have at most ${IMPORT_MAX_MESSAGES} messages.`)
    const cwd = await normalizeCwd(params.cwd)
    const title = typeof params.title === 'string' ? params.title.replace(/\s+/g, ' ').trim().slice(0, 200) : ''
    const importedFrom = importedFromOf(params.importedFrom)
    const turns = importTurnsOf(params.turns)
    const taken = (id) => store.has(id) || threads.has(id) || opening.has(id) || closingById.has(id)
    let written
    try {
      written = await adapter.importSession({ cwd, title, messages: params.messages, home: agentEnv.HOME || os.homedir(), env: agentEnv, importedFrom, version: version || undefined, model: typeof params.model === 'string' && params.model ? params.model : undefined, taken })
    } catch (error) {
      throw error instanceof RpcError ? error : new RpcError(SERVER_ERROR, `${adapter.name} could not import the conversation: ${error?.message ?? error}`)
    }
    const sessionId = written?.sessionId
    if (typeof sessionId !== 'string' || !sessionId) {
      removeWritten(written)
      throw new RpcError(SERVER_ERROR, `${adapter.name} did not return the imported session.`)
    }
    if (taken(sessionId)) {
      removeWritten(written)
      throw new RpcError(SERVER_ERROR, 'The imported session’s id is already in use.')
    }
    let response
    try {
      const now = Date.now()
      store.update(sessionId, { cwd, createdAt: now, updatedAt: now, source: 'bridge', ...(title ? { name: title } : {}), ...(importedFrom ? { importedFrom } : {}) })
      if (turns) store.writeHistory(sessionId, { turns })
      const thread = await openThread(sessionId)
      // The replay shows a reply as the agent holds it, its tool calls folded into the text: the request's parts say
      // where each call sits, so they show as tool rows (import-display.js). The agent's session stays as written.
      if (!turns && splitImportedReplies(thread.projector.turns, importReplyBlocks(params.messages), (prefix) => thread.projector.nextId(prefix))) thread.save()
      lastCwd = cwd
      applySettings(thread, params)
      response = sessionResponse(thread, { includeTurns: params.excludeTurns !== true })
    } catch (error) {
      await discardImported(sessionId, written)
      throw error instanceof RpcError ? error : new RpcError(SERVER_ERROR, `${adapter.name} could not open the imported session: ${error?.message ?? error}`)
    }
    notify('thread/started', { thread: { ...response.thread, turns: [] } })
    return { ...response, import: { mode: 'history', messages: params.messages.length } }
  }

  /** The paths an import's writer created (adapter.importSession `written`), removed: only ever its own new files. */
  function removeWritten(written) {
    for (const entry of Array.isArray(written?.written) ? written.written : []) {
      if (typeof entry !== 'string' || !path.isAbsolute(entry)) continue
      try { fs.rmSync(entry, { recursive: true, force: true }) } catch (error) { log(`import: ${entry} not removed (${error?.message ?? error})`) }
    }
  }

  /** An imported session given up on: the thread and the agent's session deleted (discardThread), its own files too. */
  async function discardImported(sessionId, written) {
    await discardThread(sessionId).catch((reason) => log(`import ${sessionId}: ${reason?.message ?? reason}`))
    removeWritten(written)
  }

  async function forkThread(source) {
    if (adapter.sessionFeatures?.fork === 'acp') {
      const host = hostAlive(source.host) && source.sessionReady ? source.host : await ensureHost(source)
      const result = await host.call('session/fork', { sessionId: source.id, cwd: source.cwd, mcpServers: [] }, 60000)
      if (!result?.sessionId) throw new RpcError(SERVER_ERROR, `${adapter.name} did not return the fork.`)
      return result.sessionId
    }
    if (!adapter.forkSession) throw new RpcError(METHOD_NOT_FOUND, `${adapter.name} cannot fork sessions.`)
    const host = adapter.sessionFeatures?.fork === 'live' ? (hostAlive(source.host) && source.sessionReady ? source.host : await ensureHost(source)) : null
    const id = await adapter.forkSession(ctx, source.id, host)
    if (!id) throw new RpcError(SERVER_ERROR, `${adapter.name} did not return the fork.`)
    return id
  }

  async function revertThread(thread, keepTurns, { quiet = false, restoreFiles = false } = {}) {
    if (!adapter.revertSession) throw new RpcError(METHOD_NOT_FOUND, `${adapter.name} cannot rewind a session.`)
    // Agent turns counted as real user prompts (compaction and review turns are prompts too).
    const keep = thread.projector.turns.slice(0, keepTurns).filter((turn) => !turn.synthetic).length
    const dropped = thread.projector.turns[keepTurns]
    const turnText = inputText(dropped?.items.find((item) => item.type === 'userMessage')?.content ?? []) || null
    let answer = null
    if (adapter.sessionFeatures?.revert === 'live') {
      const host = hostAlive(thread.host) && thread.sessionReady ? thread.host : await ensureHost(thread)
      // restoreFiles only on a rewind the user asked to restore files for (a fork never touches files).
      answer = await adapter.revertSession(ctx, thread.id, keep, host, turnText, { restoreFiles: restoreFiles === true })
    } else {
      // A file edit (or the agent's own tool on the stored session): the process holding the session restarts afterwards.
      await stopHost(thread)
      const dropped = thread.projector.turns.slice(keepTurns).filter((turn) => !turn.synthetic).length
      await adapter.revertSession(ctx, thread.id, keep, null, turnText, { dropped, cwd: thread.cwd, launch: () => adapter.launch(ctx, launchConfig(thread)) })
    }
    if (adapter.revertNotice && !quiet) notify('warning', { threadId: thread.id, message: adapter.revertNotice })
    return answer
  }

  /** Strip source thread's live subagent thread links from forked history turns while preserving display snapshots. */
  function detachForkedDelegates(turns) {
    return (turns ?? []).map((turn) => ({
      ...turn,
      items: (turn.items ?? []).map((item) => {
        if (item?.type !== 'collabAgentToolCall') return item
        const receivers = Array.isArray(item.receiverThreadIds) ? item.receiverThreadIds : []
        const states = item.agentsStates && typeof item.agentsStates === 'object' ? item.agentsStates : {}
        if (!receivers.length && !Object.keys(states).length) return item
        const messages = Object.values(states).map((s) => (typeof s?.message === 'string' && s.message.trim() ? s.message.trim() : null)).filter(Boolean)
        const anyDeclined = item.status === 'declined' || Object.values(states).some((s) => s?.status === 'declined')
        const anyErrored = item.status === 'failed' || Object.values(states).some((s) => s?.status === 'errored')
        const anyInterrupted = item.status === 'interrupted' || Object.values(states).some((s) => s?.status === 'interrupted')
        const snapshotStatus = anyDeclined ? 'declined' : anyErrored ? 'errored' : anyInterrupted ? 'interrupted' : 'completed'
        const nextItemStatus = item.status === 'inProgress' ? 'interrupted' : item.status
        return {
          ...item,
          status: nextItemStatus,
          receiverThreadIds: [],
          agentsStates: { [item.id]: { status: snapshotStatus, message: messages.join('\n\n') || null } },
        }
      }),
    }))
  }

  /** Stop background processes / bridge terminals launched by turns discarded during rewind. */
  async function stopRevertedBackground(thread, index, droppedItemIds) {
    const keptItemIds = new Set(thread.projector.turns.flatMap((turn) => (turn.items ?? []).map((item) => item?.id).filter(Boolean)))
    const shouldStopItem = (itemId) => index === 0 || (typeof itemId === 'string' && itemId && (droppedItemIds?.has(itemId) || !keptItemIds.has(itemId)))
    const pidsToReap = new Set()
    if (adapter.backgroundProcesses) {
      let entries = []
      try { entries = adapter.backgroundProcesses(thread, ctx) ?? [] } catch (error) { log(`revert background list: ${error?.message ?? error}`) }
      for (const entry of entries) {
        if (!shouldStopItem(entry.itemId)) continue
        if (Number.isInteger(entry.osPid) && entry.osPid > 1) pidsToReap.add(entry.osPid)
        if (adapter.stopBackground) {
          try { await adapter.stopBackground(thread, String(entry.processId)) } catch (error) { log(`revert stop background: ${error?.message ?? error}`) }
        }
      }
    }
    if (index === 0 && adapter.stopAllBackground) {
      try { adapter.stopAllBackground(thread) } catch (error) { log(`revert stop all background: ${error?.message ?? error}`) }
    }
    for (const [termId, term] of [...thread.services.terminals.entries()]) {
      const callId = thread.terminalCalls.get(termId)
      if (index === 0 || (callId && shouldStopItem(callId))) {
        if (Number.isInteger(term.pid) && term.pid > 1) pidsToReap.add(term.pid)
        thread.services.kill(term)
      }
    }
    if (pidsToReap.size) {
      const pidAliveCheck = (pid) => { try { process.kill(pid, 0); return true } catch (error) { return error?.code === 'EPERM' } }
      const deadline = Date.now() + 500
      while (Date.now() < deadline) {
        let any = false
        for (const pid of pidsToReap) if (pidAliveCheck(pid)) { any = true; break }
        if (!any) break
        await new Promise((resolve) => { const t = setTimeout(resolve, 25); t.unref?.() })
      }
      for (const pid of pidsToReap) {
        if (!pidAliveCheck(pid)) continue
        try { process.kill(-pid, 'SIGKILL') } catch { try { process.kill(pid, 'SIGKILL') } catch {} }
      }
      const hardDeadline = Date.now() + 250
      while (Date.now() < hardDeadline) {
        let any = false
        for (const pid of pidsToReap) if (pidAliveCheck(pid)) { any = true; break }
        if (!any) break
        await new Promise((resolve) => { const t = setTimeout(resolve, 25); t.unref?.() })
      }
    }
  }

  /** Syncs context fill, plan, delegates, and adapter turn cursors after truncating thread.projector.turns to `index`. */
  async function syncRevertedThread(thread, index, { emitNotifications = true, droppedItemIds = null } = {}) {
    if (index === 0) {
      thread.usage.contextUsed = null
      thread.usage.last = null
    } else {
      let fill = null
      try { fill = await adapter.contextUsage?.(ctx, thread.id, thread.host) ?? null } catch (error) { log(`revert context usage: ${error?.message ?? error}`) }
      if (Number.isFinite(fill?.used) && fill.used > 0) {
        thread.usage.contextUsed = fill.used
        if (Number.isFinite(fill?.size) && fill.size > 0) thread.usage.contextWindow = fill.size
      } else {
        thread.usage.contextUsed = null
        thread.usage.last = null
      }
    }
    let nextPlan = null
    let historyPlanResolved = false
    if (index > 0 && adapter.historyPlan) {
      try {
        const plan = await adapter.historyPlan(ctx, thread.id)
        if (Array.isArray(plan)) {
          historyPlanResolved = true
          if (plan.length) {
            const normalized = plan.every((entry) => typeof entry?.step === 'string' && !('content' in entry)) ? plan : planSteps(plan)
            nextPlan = foldIdlePlan(normalized)
          } else {
            nextPlan = null
          }
        }
      } catch (error) { log(`revert history plan: ${error?.message ?? error}`) }
    }
    if (index > 0 && !historyPlanResolved && !nextPlan && adapter.toolPlan) {
      const fromTurns = planFromTurns(thread, thread.projector.turns)
      if (fromTurns?.length) nextPlan = foldIdlePlan(fromTurns)
    }
    thread.toolPlanAppliedSeq = (thread.toolPlanSeq = (thread.toolPlanSeq ?? 0) + 1)
    thread.projector.plan = nextPlan
    await stopRevertedBackground(thread, index, droppedItemIds)
    const keptReceivers = new Set()
    for (const turn of thread.projector.turns) {
      for (const item of turn.items ?? []) {
        if (item?.type === 'collabAgentToolCall' && Array.isArray(item.receiverThreadIds)) {
          for (const rid of item.receiverThreadIds) if (typeof rid === 'string' && rid) keptReceivers.add(rid)
        }
      }
    }
    const ownedByThread = (childId) => {
      if (!store.has(childId)) return false
      const meta = store.get(childId)
      if (!meta || (!meta.subagent && !meta.delegate)) return false
      if (meta.rootThreadId) return meta.rootThreadId === thread.id
      return meta.parentThreadId === thread.id
    }
    const removedChildren = new Set()
    if (thread.delegates?.size) {
      for (const delegateId of [...thread.delegates.keys()]) {
        if (!keptReceivers.has(delegateId)) {
          abortDelegatePending(thread, delegateId, 'Session rewound.')
          restDelegateChild(thread, delegateId, 'interrupted')
          thread.delegates.delete(delegateId)
          thread.children.delete(delegateId)
          if (ownedByThread(delegateId)) removedChildren.add(delegateId)
        }
      }
    }
    for (const childId of [...thread.children.keys()]) {
      if (!keptReceivers.has(childId)) {
        abortDelegatePending(thread, childId, 'Session rewound.')
        restDelegateChild(thread, childId, 'interrupted')
        thread.children.delete(childId)
        if (ownedByThread(childId)) removedChildren.add(childId)
      }
    }
    for (const other of store.ids()) {
      if (other === thread.id || keptReceivers.has(other)) continue
      const meta = store.get(other)
      if (!meta?.deleted && ownedByThread(other)) {
        removedChildren.add(other)
      }
    }
    for (const childId of removedChildren) {
      if (!ownedByThread(childId)) continue
      store.remove(childId)
      store.update(childId, { deleted: true })
      if (emitNotifications) notify('thread/deleted', { threadId: childId })
    }
    try { await adapter.onRevert?.(thread, { ctx, keepTurns: index, droppedItemIds, removedChildren }) } catch (error) { log(`revert hook: ${error?.message ?? error}`) }
    thread.save()
    thread.remember({ updatedAt: Date.now(), preview: thread.projector.preview })
    if (emitNotifications) {
      thread.publishUsage()
      notify('turn/plan/updated', { threadId: thread.id, turnId: thread.projector.turns.at(-1)?.id ?? '', explanation: null, plan: nextPlan ?? [] })
      thread.publishStatus()
    }
  }

  /**
   * /cd: the session continues in another folder (adapter.changeDirectory moves the live session; its storage stays
   * where it began, so thread.agentCwd keeps that folder for later loads). The process restarts on the next turn with
   * the new folder's sandbox roots.
   */
  async function moveThread(thread, cwd) {
    const host = await ensureHost(thread)
    const storedIn = thread.agentCwd ?? thread.cwd
    const moved = await adapter.changeDirectory(ctx, host, thread.id, cwd)
    const next = typeof moved?.cwd === 'string' && path.isAbsolute(moved.cwd) ? moved.cwd : cwd
    thread.agentCwd = next === storedIn ? null : storedIn
    thread.cwd = next
    thread.projector.cwd = next
    thread.remember({ cwd: next, agentCwd: thread.agentCwd ?? undefined })
    for (const warning of moved?.warnings ?? []) if (typeof warning === 'string' && warning) notify('warning', { threadId: thread.id, message: `${adapter.name}: ${warning}` })
  }

  function reviewPrompt(target) {
    const type = target?.type
    if (type === 'uncommittedChanges') return 'Review my uncommitted changes (staged, unstaged and untracked files; use git status and git diff). Report concrete bugs, risks and suggestions with file and line references, most important first. Do not change any files.'
    if (type === 'baseBranch') return `Review the changes on this branch against ${target.branch} (use git diff ${target.branch}...HEAD). Report concrete bugs, risks and suggestions with file and line references, most important first. Do not change any files.`
    if (type === 'commit') return `Review commit ${target.sha}${target.title ? ` ("${target.title}")` : ''} (use git show ${target.sha}). Report concrete bugs, risks and suggestions with file and line references, most important first. Do not change any files.`
    if (type === 'custom' && typeof target.instructions === 'string') return target.instructions
    return 'Review the current changes in this repository. Report concrete bugs and risks with file and line references. Do not change any files.'
  }

  // ------------------------------------------------------------ lifecycle

  let shuttingDown = null
  function shutdown() {
    if (shuttingDown) return shuttingDown
    closed = true
    invalidateAgentSessionsCache()
    agentSessionsInFlight = null
    quotaWatch.stop()
    const adapterStop = Promise.resolve().then(() => adapter?.shutdown?.(ctx))
    mcpLogins.clear()
    mcpProbeAbort.abort()
    const live = [...threads.values()]
    for (const thread of live) clearHostIdleTimer(thread)
    // The workflow runner's bridge exits right after its last agent's turn: turns whose usage is still being read
    // (settleUsage) are counted first, in the ledger (the runner's outbox), 5 s at most. The app's bridge stops at once.
    const settled = runnerRole && usageSettles.size ? Promise.race([Promise.allSettled([...usageSettles]), new Promise((resolve) => { const timer = setTimeout(resolve, 5000); timer.unref?.() })]) : Promise.resolve()
    shuttingDown = settled.then(() => {
      transport.close()
      threads.clear()
      opening.clear()
      const activeSide = [...sideQuestions.values()]
      sideQuestions.clear()
      const activeSudoReviews = [...sudoReviews.values()]
      sudoReviews.clear()
      const activeLogins = [...logins.values()]
      logins.clear()
      const previews = [...activePreviews]
      activePreviews.clear()
      store.flush()
      ledger.flush()
      const loginPrefix = path.join(stateDir, 'login-')
      const stopServerHosts = async () => {
        const stopped = await stopHosts((host) => host.log === serverLog)
        for (const host of stopped) {
          const dir = host?.options?.cwd
          if (typeof dir === 'string' && dir.startsWith(loginPrefix)) {
            try { fs.rmSync(dir, { recursive: true, force: true }) } catch {}
          }
        }
      }
      return Promise.allSettled([
        ...live.map((thread) => closeThread(thread, 'OpenClaude Desktop core stopped.')),
        ...closingById.values(),
        dropUtility(),
        dropSpare(),
        ...activeSide.map((entry) => entry.stopAndClean?.()),
        ...activeSudoReviews.map((entry) => entry.stopAndClean?.()),
        ...activeLogins.map((entry) => Promise.resolve().then(() => entry?.cancel?.())),
        ...previews.map((entry) => entry.stop?.()),
        abortAllMcpProbes(mcpProbeAbort.signal),
        adapterStop,
      ]).then(() => stopServerHosts())
    }).then(() => {
      store.flush()
      ledger.flush()
    })
    return shuttingDown
  }

  transport.start()
  return { shutdown, handle }
}
