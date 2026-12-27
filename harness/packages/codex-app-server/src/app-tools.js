/**
 * OpenClaude Desktop's own tools: the local MCP server "code_desktop" (app/electron/agent-tools-server.mjs) every core runs
 * for the app's sessions only. The app starts the core with
 *   CODE_DESKTOP_AGENT_TOOLS_SERVER  {"name":"code_desktop","command":…,"args":[…],"env":{…}}
 *   CODE_DESKTOP_AGENT_TOOLS_SOCKET / CODE_DESKTOP_AGENT_TOOLS_TOKEN  the app's channel and its secret
 * and each thread's agent (createThread, openThread) gets its own scoped dsh-mcp-client for it, its env naming the
 * thread (CODE_DESKTOP_AGENT_SESSION): tools mcp__code_desktop__<tool>, gone with the agent. Its sub-agents (and the
 * agents of its model workflows) borrow that client (shareAppTools) instead of starting a server each. Never in the
 * profile or the user's Harness config; side questions and previews never get one. Without the variables: nothing.
 */
import { createHmac } from 'node:crypto'
import { Config, activateMcpClient, getMcpServerContext } from '@deepseek-ai/dsh-mcp-client'
import { scopeOf } from '@deepseek-ai/dsh-scope'
import { SUBAGENT_DENIED_APP_TOOL_NAMES, SUBAGENT_TURN_TOOLS, SUBAGENT_WORKER_TOOL, isSubagentAllowedAppTool } from './subagents.js'

export { SUBAGENT_DENIED_APP_TOOL_NAMES, SUBAGENT_TURN_TOOLS, SUBAGENT_WORKER_TOOL, isSubagentAllowedAppTool }

/** The public tool-name prefix of the server's tools (dsh-mcp-client: mcp__<serverName>__<tool>). */
export const APP_TOOL_PREFIX = 'mcp__code_desktop__'

/** Process environment variables carrying OpenClaude Desktop's internal MCP server configs and credentials. */
export const APP_TOOLS_ENV_KEYS = Object.freeze([
  'CODE_DESKTOP_DEVTOOLS_MCP_SERVER',
  'CODE_DESKTOP_DEVTOOLS_MCP_WS',
  'CODE_DESKTOP_AGENT_TOOLS_SERVER',
  'CODE_DESKTOP_AGENT_TOOLS_SOCKET',
  'CODE_DESKTOP_AGENT_TOOLS_HTTP_URL',
  'CODE_DESKTOP_AGENT_TOOLS_TOKEN',
])

const isAppToolsEnvKey = (key, platform = process.platform) => (
  platform === 'win32'
    ? /^CODE_DESKTOP_(?:DEVTOOLS_MCP_|AGENT_TOOLS_)/i.test(key)
    : /^CODE_DESKTOP_(?:DEVTOOLS_MCP_|AGENT_TOOLS_)/.test(key)
)

const getEnvValue = (env, name, platform = process.platform) => {
  if (!env || typeof env !== 'object') return undefined
  if (platform !== 'win32') return env[name]
  const upper = name.toUpperCase()
  let found
  for (const key of Object.keys(env)) {
    if (key.toUpperCase() === upper) found = env[key]
  }
  return found
}

/**
 * Remove OpenClaude Desktop's internal agent-tools and chrome-devtools MCP variables from `env`
 * (case-insensitively on Windows), so live CDP WebSocket tokens and master channel secrets never leak
 * into user PowerShell/bash commands or third-party stdio MCP servers via `scrubbedParentEnv()`.
 */
export function scrubAppToolsEnv(env = process.env, { platform = process.platform } = {}) {
  if (!env || typeof env !== 'object') return env
  for (const key of Object.keys(env)) {
    if (isAppToolsEnvKey(key, platform)) delete env[key]
  }
  return env
}

/** {name, command, args, env} (env holds the socket and token) or null. */
export function appToolsServer(env = process.env, { platform = process.platform } = {}) {
  const raw = getEnvValue(env, 'CODE_DESKTOP_AGENT_TOOLS_SERVER', platform)
  const socket = getEnvValue(env, 'CODE_DESKTOP_AGENT_TOOLS_SOCKET', platform)
  const token = getEnvValue(env, 'CODE_DESKTOP_AGENT_TOOLS_TOKEN', platform)
  if (typeof raw !== 'string' || !raw || typeof socket !== 'string' || !socket || typeof token !== 'string' || !token) return null
  let value
  try { value = JSON.parse(raw) } catch { return null }
  if (!value || typeof value !== 'object' || typeof value.command !== 'string' || !value.command) return null
  if (value.args !== undefined && (!Array.isArray(value.args) || value.args.some((arg) => typeof arg !== 'string'))) return null
  const own = value.env && typeof value.env === 'object' && !Array.isArray(value.env) ? Object.entries(value.env).filter(([, item]) => typeof item === 'string') : []
  return {
    // dsh-mcp-client serverName: [A-Za-z0-9_-]{1,32}.
    name: typeof value.name === 'string' && /^[A-Za-z0-9_-]{1,32}$/.test(value.name) ? value.name : 'code_desktop',
    command: value.command,
    args: value.args ?? [],
    env: { ...Object.fromEntries(own), CODE_DESKTOP_AGENT_TOOLS_SOCKET: socket, CODE_DESKTOP_AGENT_TOOLS_TOKEN: token },
  }
}

/**
 * The chrome-devtools server (app/electron/devtools-mcp/index.cjs): Google's chrome-devtools-mcp on the app's preview tabs,
 * {name, command, args, env} from CODE_DESKTOP_DEVTOOLS_MCP_SERVER, or null. Every thread that gets code_desktop gets it too.
 */
export function devtoolsServer(env = process.env, { platform = process.platform } = {}) {
  const raw = getEnvValue(env, 'CODE_DESKTOP_DEVTOOLS_MCP_SERVER', platform)
  if (typeof raw !== 'string' || !raw) return null
  let value
  try { value = JSON.parse(raw) } catch { return null }
  if (!value || typeof value.command !== 'string' || !value.command || !Array.isArray(value.args) || value.args.some((arg) => typeof arg !== 'string')) return null
  const own = value.env && typeof value.env === 'object' && !Array.isArray(value.env) ? Object.entries(value.env).filter(([, item]) => typeof item === 'string') : []
  return { name: typeof value.name === 'string' && /^[A-Za-z0-9_-]{1,32}$/.test(value.name) ? value.name : 'chrome-devtools', command: value.command, args: [...value.args], env: Object.fromEntries(own) }
}

/** Parse app-tools + chrome-devtools server configs once at startup and scrub their secrets from `env`. */
export function consumeAppToolsEnv(env = process.env, { platform = process.platform } = {}) {
  const appTools = appToolsServer(env, { platform })
  const devtools = devtoolsServer(env, { platform })
  scrubAppToolsEnv(env, { platform })
  return { appTools, devtools }
}

/**
 * A session's own credential for the app's channel (app/electron/agent-tools-host.cjs sessionTokenFor): the server
 * started for one session carries it instead of the channel's secret, so whatever can read that server's environment
 * (or a config file naming it) can act for that session only.
 */
export function sessionToken(secret, session) {
  return createHmac('sha256', String(secret)).update(`code-desktop-agent-session\n${session}`).digest('hex')
}

/** Whether a tool is one of OpenClaude Desktop's own (the app asks the user itself where it matters, as for Codex). */
export const isAppTool = (toolName) => typeof toolName === 'string' && toolName.startsWith(APP_TOOL_PREFIX)

/**
 * Starts the thread's code_desktop client on the agent's scope, from an agents.create|resume setup callback (which
 * must return nothing): in the background, a failure only logged, so the thread opens whatever the app does. Returns
 * a promise that settles once the client is up (or failed), for a caller that wants its tools before the first step.
 * @param {import('@deepseek-ai/cordis').Context} agentCtx
 * @param {{name: string, command: string, args: string[], env: Record<string, string>} | null} server
 * @param {{session: string, cwd?: string, logger?: {warn?: Function}}} options
 */
export function installAppTools(agentCtx, server, { session, cwd, devtools, env = process.env, logger = console }) {
  if (!server || typeof session !== 'string' || !session) return undefined
  const warn = (error) => logger.warn?.(`OpenClaude Desktop tools for ${session}: ${error?.message ?? error}`)
  try {
    const config = Config({
      transport: 'stdio', serverName: server.name, command: server.command, args: [...server.args],
      env: { ...server.env, CODE_DESKTOP_AGENT_TOOLS_TOKEN: sessionToken(server.env.CODE_DESKTOP_AGENT_TOOLS_TOKEN, session), CODE_DESKTOP_AGENT_SESSION: session }, cwd: typeof cwd === 'string' ? cwd : '',
      // Tools that wait on the user (a preview action the app confirms) may take long.
      toolCallTimeoutMs: 600000, failOnStartupError: false,
    })
    const fiber = Promise.resolve(agentCtx.plugin({ name: 'code-desktop-agent-tools', apply: async (inner) => { await activateMcpClient(inner, config) } })).then(() => undefined, warn)
    // Launch chrome-devtools in parallel and await both stdio handshakes together so Turn 1 Step 1
    // sees a complete, stable tool list instead of mutating assembly.tools between Step 1 and Step 2.
    const resolvedDevtools = devtools !== undefined ? devtools : devtoolsServer(env)
    let devtoolsFiber = null
    if (resolvedDevtools) {
      const devtoolsConfig = Config({ transport: 'stdio', serverName: resolvedDevtools.name, command: resolvedDevtools.command, args: resolvedDevtools.args, env: resolvedDevtools.env, cwd: typeof cwd === 'string' ? cwd : '', toolCallTimeoutMs: 600000, failOnStartupError: false })
      devtoolsFiber = Promise.resolve(agentCtx.plugin({ name: 'code-desktop-devtools-mcp', apply: async (inner) => { await activateMcpClient(inner, devtoolsConfig) } }))
        .then(() => undefined, (error) => logger.warn?.(`chrome-devtools for ${session}: ${error?.message ?? error}`))
    }
    return Promise.allSettled([fiber, ...(devtoolsFiber ? [devtoolsFiber] : [])]).then(() => undefined)
  } catch (error) {
    warn(error)
    return undefined
  }
}

/** How long a thread's first step (or a sub-agent's) waits for the code_desktop client: a stuck server never holds it longer. */
export const APP_TOOLS_WAIT_MS = 5000

/**
 * installAppTools' readiness, bounded: settles once all startup fibers settle, or after `ms`.
 * Undefined stays undefined (nothing was installed), so `await` on it costs nothing.
 * @param {Promise<unknown> | Array<Promise<unknown> | null | undefined> | undefined} ready
 */
export function boundedReady(ready, ms = APP_TOOLS_WAIT_MS) {
  const target = Array.isArray(ready)
    ? (() => { const list = ready.filter(Boolean); return list.length ? Promise.allSettled(list) : undefined })()
    : ready
  if (!target) return undefined
  let timer
  const timeout = new Promise((resolve) => { timer = setTimeout(resolve, ms); timer.unref?.() })
  return Promise.race([Promise.resolve(target), timeout]).then(() => { clearTimeout(timer) })
}

const workflowMemberScopes = new WeakSet()
const lightweightSubagentScopes = new WeakSet()

function markScopeSet(set, target) {
  if (!target || typeof target !== 'object') return
  set.add(target)
  const scope = (() => { try { return scopeOf(target) } catch { return undefined } })()
  if (scope && typeof scope === 'object') set.add(scope)
  if (target.ctx && typeof target.ctx === 'object') {
    set.add(target.ctx)
    const childScope = (() => { try { return scopeOf(target.ctx) } catch { return undefined } })()
    if (childScope && typeof childScope === 'object') set.add(childScope)
  }
}

/** Marks a child context, scope, or agent as a headless workflow member so `shareAppTools` omits `code_desktop`. */
export function markWorkflowMemberScope(target) {
  markScopeSet(workflowMemberScopes, target)
}

/** Marks a child context, scope, or agent as a lightweight zero-MCP worker so `shareAppTools` omits `code_desktop` and MCP tools are stripped. */
export function markLightweightSubagentScope(target) {
  markScopeSet(lightweightSubagentScopes, target)
}

const toolsOf = (ctx) => {
  try {
    return typeof ctx?.get === 'function' ? ctx.get('tools') : ctx?.tools
  } catch {
    return undefined
  }
}

/**
 * Whether `childCtx` belongs to a headless workflow member agent (`workflow-execution.js` / `dsh-workflow-ptc`,
 * which installs `CHILD_TOOL_EXCLUSIONS` including `SendUserMessage` and `RunWorkflow` before `agent/created`).
 */
export function isWorkflowMemberScope(childCtx) {
  if (!childCtx || typeof childCtx !== 'object') return false
  if (workflowMemberScopes.has(childCtx)) return true
  const scope = (() => { try { return scopeOf(childCtx) } catch { return undefined } })()
  if (scope && workflowMemberScopes.has(scope)) return true
  try {
    const tools = toolsOf(childCtx)
    const layer = tools?.layers?.peek?.(scope)
    if (layer?.excludes?.('SendUserMessage') === true && layer?.excludes?.('RunWorkflow') === true) return true
  } catch {}
  return false
}

/**
 * Whether `childCtx` belongs to a lightweight zero-MCP worker (`subagent_worker`, which excludes
 * `subagent_worker`, `subagent`, and `subagent_fork` on its scope before `agent/created`, including
 * across cold resumes of continuable workers). Headless workflow members return `false` so their
 * own `.claude/agents/*.md` MCP declarations remain untouched.
 */
export function isLightweightSubagentScope(childCtx) {
  if (!childCtx || typeof childCtx !== 'object') return false
  if (isWorkflowMemberScope(childCtx)) return false
  if (lightweightSubagentScopes.has(childCtx)) return true
  const scope = (() => { try { return scopeOf(childCtx) } catch { return undefined } })()
  if (scope && lightweightSubagentScopes.has(scope)) return true
  try {
    const tools = toolsOf(childCtx)
    const layer = tools?.layers?.peek?.(scope)
    if (layer?.excludes?.(SUBAGENT_WORKER_TOOL) === true && layer?.excludes?.('subagent') === true && layer?.excludes?.('subagent_fork') === true) return true
  } catch {}
  return false
}

const LIGHTWEIGHT_MCP_DENIED_REASON = 'MCP tools are disabled for lightweight subagent workers.'
// dsh-mcp-resources' tools and prompt section carry no `mcp__` / `mcp:` prefix.
const MCP_RESOURCE_TOOLS = new Set(['list_mcp_resources', 'list_mcp_resource_templates', 'read_mcp_resource'])
const MCP_RESOURCE_SECTION = 'mcp-resource-servers'
const isMcpToolName = (name) => typeof name === 'string' && (name.startsWith('mcp__') || MCP_RESOURCE_TOOLS.has(name))
const isMcpSectionName = (name) => typeof name === 'string' && (name.startsWith('mcp:') || name === MCP_RESOURCE_SECTION)

/**
 * Installs zero-MCP isolation on a lightweight worker's scope: hides all `mcp__*` tools (both
 * already-registered global MCP tools and any added later) and the MCP resource tools
 * (`list_mcp_resources`, `list_mcp_resource_templates`, `read_mcp_resource`), drops `mcp:*`
 * server-instruction and `mcp-resource-servers` prompt sections, and denies their execution.
 * @param {import('@deepseek-ai/cordis').Context} childCtx
 * @returns {() => void}
 */
export function installLightweightSubagentIsolation(childCtx) {
  if (!childCtx || typeof childCtx !== 'object') return () => {}
  const disposers = []
  const childTools = toolsOf(childCtx)
  const scope = (() => { try { return scopeOf(childCtx) } catch { return undefined } })()
  try {
    if (typeof childTools?.schemas === 'function' && typeof childTools?.restrict === 'function') {
      const mcpNames = [...new Set([...(childTools.schemas(scope) ?? [])
        .map((tool) => tool?.name)
        .filter(isMcpToolName), ...MCP_RESOURCE_TOOLS])]
      if (mcpNames.length > 0) {
        const dispose = childTools.restrict({ exclude: mcpNames })
        if (typeof dispose === 'function') disposers.push(dispose)
      }
    }
  } catch {}
  try {
    if (typeof childTools?.guard === 'function') {
      const dispose = childTools.guard((exec) => (isMcpToolName(exec?.name) ? LIGHTWEIGHT_MCP_DENIED_REASON : undefined))
      if (typeof dispose === 'function') disposers.push(dispose)
    }
  } catch {}
  if (typeof childCtx.on === 'function') {
    const dispose = childCtx.on('system-prompt/assemble', async (_assembly, _context, next) => {
      const assembly = await next()
      if (!assembly) return assembly
      const nextTools = Array.isArray(assembly.tools)
        ? assembly.tools.filter((tool) => !isMcpToolName(tool?.name))
        : assembly.tools
      const nextSections = Array.isArray(assembly.sections)
        ? assembly.sections.filter((section) => !isMcpSectionName(section?.name))
        : assembly.sections
      const toolsChanged = Array.isArray(assembly.tools) && nextTools.length !== assembly.tools.length
      const sectionsChanged = Array.isArray(assembly.sections) && nextSections.length !== assembly.sections.length
      if (!toolsChanged && !sectionsChanged) return assembly
      return {
        ...assembly,
        ...(toolsChanged ? { tools: nextTools } : {}),
        ...(sectionsChanged ? { sections: nextSections } : {}),
      }
    })
    if (typeof dispose === 'function') disposers.push(dispose)
  }
  return () => {
    for (const dispose of disposers.reverse()) {
      try { dispose() } catch {}
    }
  }
}

/**
 * Gives a regular sub-agent a static, filtered snapshot of its root thread's allowed `code_desktop` tools
 * captured at child-scope creation (excluding root-only UI/turn-plan/`load_tools`/`ReportFindings`/widget tools and
 * omitting root-only `code_desktop` `serverInstructions`), so neither root `load_tools` calls nor child turns
 * mutate active `tools` arrays mid-flight. A root that lists nothing yet is waited for (the snapshot is the first whole
 * list it registers, not locked by the child's first prompt); afterwards the names stay fixed and each borrowed
 * definition follows the root's current one, so a re-listed or reconnected root client is the one called.
 * Headless workflow member agents and lightweight zero-MCP worker
 * subagents skip `code_desktop` inheritance completely (returning `true` so callers do not spawn fallback stdio clients).
 * @param {import('@deepseek-ai/cordis').Context} childCtx
 * @param {import('@deepseek-ai/cordis').Context} rootCtx the root thread's agent scope (createThread/openThread setup)
 * @param {{name: string} | null} server
 */
export function shareAppTools(childCtx, rootCtx, server, { logger = console, workflow = false, lightweight = false, acceptTool } = {}) {
  if (!server || !childCtx || !rootCtx) return false
  try {
    if (workflow === true || lightweight === true || isWorkflowMemberScope(childCtx) || isLightweightSubagentScope(childCtx)) return true
    const rootTools = toolsOf(rootCtx)
    const childTools = toolsOf(childCtx)
    const rootScope = (() => { try { return scopeOf(rootCtx) } catch { return undefined } })()
    const prefix = `mcp__${server.name}__`
    const hasConnection = Boolean(getMcpServerContext(rootCtx, server.name))
      || Boolean((rootTools?.schemas?.(rootScope) ?? []).some((tool) => typeof tool?.name === 'string' && tool.name.startsWith(prefix)))
    if (!hasConnection || typeof childTools?.register !== 'function' || typeof rootTools?.schemas !== 'function') return false

    const allow = typeof acceptTool === 'function' ? acceptTool : (name) => isSubagentAllowedAppTool(name, server.name)
    // name → {definition, dispose}, in the order the snapshot registered them.
    const borrowed = new Map()
    let locked = false
    let disposed = false
    let scheduled = false
    let stopChange = null

    const rootDefinitions = () => (rootTools.schemas(rootScope) ?? []).filter((tool) => typeof tool?.name === 'string' && tool.name.startsWith(prefix))

    // The snapshot: the root's allowed tools the first time it lists any. The root's client registers a list in one
    // synchronous pass (dsh-mcp-client syncTools), so a change notice is read one microtask later, never mid-pass.
    const captureSnapshot = () => {
      if (locked || disposed) return
      const matching = rootDefinitions()
      if (matching.length === 0) return
      locked = true
      for (const tool of matching) {
        if (!allow(tool.name)) continue
        const definition = rootTools.get(tool.name, rootScope)
        if (definition && !borrowed.has(tool.name)) borrowed.set(tool.name, { definition, dispose: childTools.register(definition) })
      }
    }

    // After the snapshot the names are fixed, but the root re-registers its tools when its server lists again or
    // reconnects: a borrowed definition of an older generation would call a closed client. Same names, same order,
    // the root's current definitions.
    const refreshSnapshot = () => {
      let stale = false
      const current = new Map()
      for (const [name, entry] of borrowed) {
        const definition = rootTools.get(name, rootScope) ?? entry.definition
        current.set(name, definition)
        if (definition !== entry.definition) stale = true
      }
      if (!stale) return
      for (const entry of borrowed.values()) entry.dispose()
      for (const [name, definition] of current) borrowed.set(name, { definition, dispose: childTools.register(definition) })
    }

    const onChange = () => {
      if (scheduled || disposed) return
      scheduled = true
      queueMicrotask(() => {
        scheduled = false
        if (disposed) return
        try {
          if (locked) refreshSnapshot()
          else captureSnapshot()
        } catch (error) {
          logger.warn?.(`OpenClaude Desktop tools for a sub-agent: ${error?.message ?? error}`)
        }
      })
    }

    captureSnapshot()
    if (typeof childCtx.on === 'function') stopChange = childCtx.on('tools/change', onChange)
    childCtx.effect?.(() => () => {
      disposed = true
      locked = true
      if (typeof stopChange === 'function') { stopChange(); stopChange = null }
      for (const entry of borrowed.values()) entry.dispose()
      borrowed.clear()
    }, 'code-desktop.subagent-app-tools')
    return true
  } catch (error) {
    logger.warn?.(`OpenClaude Desktop tools for a sub-agent: ${error?.message ?? error}`)
    return false
  }
}
