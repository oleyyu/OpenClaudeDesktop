/**
 * OpenClaude Desktop's own tools: the local MCP server "code_desktop" (app/electron/agent-tools-server.mjs) every core runs
 * for the app's sessions only. The app starts the bridge with
 *   CODE_DESKTOP_AGENT_TOOLS_SERVER  {"name":"code_desktop","command":…,"args":[…],"env":{…}}
 *   CODE_DESKTOP_AGENT_TOOLS_SOCKET / CODE_DESKTOP_AGENT_TOOLS_TOKEN  the app's channel and its secret
 * OpenCode runs one MCP server per folder for every session in it, so the server is registered once, in the bridge's
 * generated config layer (config.js overlay; the user's own config is never written), without a session of its own:
 * the plugin (plugin.js tool.execute.before) names the app thread on every call of one of its tools with the
 * SESSION_ARG argument, which the server strips before the tool sees it (OpenCode 2.x drops it before the server: there
 * the server reads the session from the call's _meta, src/v2/config.js appToolsEntryV2). The socket and token stay out
 * of the config file: {env:…} references, filled in from the agent server's environment. Without the variables: nothing.
 */
export const SESSION_ARG = '__code_desktop_session'
export const DEFAULT_APP_TOOLS_NAME = 'code_desktop'
export const DEFAULT_DEVTOOLS_NAME = 'chrome-devtools'

/**
 * Root-session-only tools on OpenClaude Desktop's `code_desktop` MCP server:
 *   - mainOnly: true (Workflow, WorkflowStop, CronCreate, dismiss_task, mark_chapter, start_session,
 *     hand_off_to_session, list_start_targets, send_message, SendMessage, set_session_title)
 *   - group "turn" / ccd_turn (update_plan, wrap_up — refused on sub-agents)
 *   - load_tools (shared-server group loader that would mutate the root session's tool list)
 */
export const MAIN_ONLY_APP_TOOLS = Object.freeze([
  'Workflow',
  'WorkflowStop',
  'CronCreate',
  'dismiss_task',
  'mark_chapter',
  'start_session',
  'hand_off_to_session',
  'list_start_targets',
  'send_message',
  'SendMessage',
  'set_session_title',
  'update_plan',
  'wrap_up',
  'load_tools',
])

/** {name, command, args, env} (env: the server's own variables) or null. */
export function appToolsServer(env = process.env) {
  const raw = env?.CODE_DESKTOP_AGENT_TOOLS_SERVER
  if (typeof raw !== 'string' || !raw || !env.CODE_DESKTOP_AGENT_TOOLS_SOCKET || !env.CODE_DESKTOP_AGENT_TOOLS_TOKEN) return null
  let value
  try { value = JSON.parse(raw) } catch { return null }
  if (!value || typeof value !== 'object' || typeof value.command !== 'string' || !value.command) return null
  if (value.args !== undefined && (!Array.isArray(value.args) || value.args.some((arg) => typeof arg !== 'string'))) return null
  const own = value.env && typeof value.env === 'object' && !Array.isArray(value.env) ? Object.entries(value.env).filter(([, item]) => typeof item === 'string') : []
  return {
    name: typeof value.name === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(value.name) ? value.name : 'code_desktop',
    command: value.command,
    args: value.args ?? [],
    env: Object.fromEntries(own),
    // The server's own instructions (its initialize reply, e.g. the preview auto-verify workflow): OpenCode shows a
    // server's instructions to the model, MiMo doesn't, so the bridge adds them to MiMo's instructions (writeRuntime).
    instructions: typeof value.instructions === 'string' && value.instructions.trim() ? value.instructions.trim().slice(0, 20000) : null,
  }
}

/** The OpenCode/MiMo `mcp.<name>` entry: a local server, tool calls up to 10 minutes (OpenCode's default is 5 s). */
export function opencodeAppToolsEntry(server) {
  return {
    type: 'local',
    command: [server.command, ...server.args],
    environment: { ...server.env, CODE_DESKTOP_AGENT_TOOLS_SOCKET: '{env:CODE_DESKTOP_AGENT_TOOLS_SOCKET}', CODE_DESKTOP_AGENT_TOOLS_TOKEN: '{env:CODE_DESKTOP_AGENT_TOOLS_TOKEN}' },
    timeout: 600000,
  }
}

/** OpenCode's tool key prefix for the server's tools (mcp/index.ts: sanitize(client) + '_' + sanitize(tool)). */
export const appToolsPrefix = (server) => `${String(typeof server === 'string' ? server : server?.name ?? DEFAULT_APP_TOOLS_NAME).replace(/[^a-zA-Z0-9_-]/g, '_')}_`

/** Global app MCP server names (`code_desktop` and `chrome-devtools`) when `appTools` is configured, else []. */
export function globalAppMcpServers(appTools, devtools = null) {
  if (!appTools) return []
  const appName = typeof appTools === 'string' ? appTools : appTools?.name || DEFAULT_APP_TOOLS_NAME
  const devName = typeof devtools === 'string' ? devtools : devtools?.name || null
  return [...new Set([appName, ...(devName ? [devName] : []), DEFAULT_DEVTOOLS_NAME])]
}

/** Prefixed OpenCode tool names for root-session-only `code_desktop_*` tools (`code_desktop_Workflow`, …). */
export function mainOnlyAppToolNames(appTools) {
  if (!appTools) return []
  const prefix = appToolsPrefix(appTools)
  return MAIN_ONLY_APP_TOOLS.map((tool) => `${prefix}${tool}`)
}

/**
 * Tool/pattern names a built-in OpenCode/MiMo sub-agent must never receive when `appTools` is configured:
 *   - `explore`: read-only local codebase search never drives Electron UI or Preview (`code_desktop_*`, `chrome-devtools_*`);
 *   - `general`: strictly root-session `mainOnly` / `ccd_turn` / `load_tools` tools, keeping preview/verification tools allowed.
 */
export function subagentAppToolDenies(agent, appTools, devtools = null) {
  if (!appTools || typeof agent !== 'string') return []
  if (agent === 'explore') return globalAppMcpServers(appTools, devtools).map((server) => `${server.replace(/[^a-zA-Z0-9_-]/g, '_')}_*`)
  if (agent === 'general') return mainOnlyAppToolNames(appTools)
  return []
}

function expandPermissionRecord(value) {
  if (typeof value === 'string' && ['allow', 'ask', 'deny'].includes(value)) return { '*': value }
  if (value && typeof value === 'object' && !Array.isArray(value)) return { ...value }
  return {}
}

/**
 * OpenCode 1.x / MiMo static `agent` config overlay for `explore` and `general` sub-agents when `appTools` is configured,
 * preserving any existing user `explore` / `general` permission rules.
 */
export function opencodeSubagentOverlay(appTools, devtools = null, existing = null) {
  if (!appTools) return {}
  const exploreBase = expandPermissionRecord(existing?.explore?.permission ?? existing?.explore)
  const generalBase = expandPermissionRecord(existing?.general?.permission ?? existing?.general)
  const exploreDenies = Object.fromEntries(subagentAppToolDenies('explore', appTools, devtools).map((pattern) => [pattern, 'deny']))
  const generalDenies = Object.fromEntries(subagentAppToolDenies('general', appTools, devtools).map((tool) => [tool, 'deny']))
  return {
    explore: { permission: { ...exploreBase, ...exploreDenies } },
    general: { permission: { ...generalBase, ...generalDenies } },
  }
}

/**
 * The chrome-devtools server (app/electron/devtools-mcp/index.cjs: Google's chrome-devtools-mcp on the app's preview tabs)
 * from CODE_DESKTOP_DEVTOOLS_MCP_SERVER, or null: {name, command, args, env, wsEndpoint}. OpenCode keeps its MCP servers
 * in the generated config file, so the endpoint (it carries the proxy's token) stays out of it: the command names it
 * as {env:CODE_DESKTOP_DEVTOOLS_MCP_WS}, filled in from the agent server's environment (devtoolsEnv).
 */
export const DEVTOOLS_WS_ENV = 'CODE_DESKTOP_DEVTOOLS_MCP_WS'
export function devtoolsServer(env = process.env) {
  const raw = env?.CODE_DESKTOP_DEVTOOLS_MCP_SERVER
  if (typeof raw !== 'string' || !raw) return null
  let value
  try { value = JSON.parse(raw) } catch { return null }
  if (!value || typeof value.command !== 'string' || !value.command || !Array.isArray(value.args) || value.args.some((arg) => typeof arg !== 'string')) return null
  const at = value.args.indexOf('--wsEndpoint')
  const wsEndpoint = at >= 0 ? value.args[at + 1] : null
  if (typeof wsEndpoint !== 'string' || !/^ws:\/\/127\.0\.0\.1:\d+\//.test(wsEndpoint)) return null
  const own = value.env && typeof value.env === 'object' && !Array.isArray(value.env) ? Object.entries(value.env).filter(([, item]) => typeof item === 'string') : []
  const args = value.args.map((arg, index) => (index === at + 1 ? `{env:${DEVTOOLS_WS_ENV}}` : arg))
  return { name: typeof value.name === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(value.name) ? value.name : 'chrome-devtools', command: value.command, args, env: Object.fromEntries(own), wsEndpoint }
}
/** The agent server's variable the entry's {env:…} reference reads. */
export const devtoolsEnv = (server) => (server ? { [DEVTOOLS_WS_ENV]: server.wsEndpoint } : {})
/** The OpenCode/MiMo `mcp.<name>` entry of the chrome-devtools server. */
export function opencodeDevtoolsEntry(server) {
  return { type: 'local', command: [server.command, ...server.args], environment: { ...server.env }, timeout: 600000 }
}
