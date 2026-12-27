// ELECTRON_RUN_AS_NODE and OpenClaude Desktop internal MCP secrets stay out of user commands and stdio MCP servers.
// On Windows without an installed Node the app runs this core on its own Electron as Node (app/electron/codex.cjs
// bundledNode sets ELECTRON_RUN_AS_NODE=1), so the variable is in this process's environment, and every child the
// Harness subprocess service spawns inherits it (dsh-subprocess scrubbedParentEnv keeps it): a user's `electron .`
// (or any Electron app the agent starts) would run as plain Node.
//
// In addition:
//   - CODE_DESKTOP_DEVTOOLS_MCP_* and CODE_DESKTOP_AGENT_TOOLS_* carry the live CDP proxy WebSocket token and
//     agent-tools channel secret; app-tools.js consumeAppToolsEnv deletes them from process.env at startup, and
//     userCommandSpec adds defense-in-depth tombstones for any matching key still present in env (case-insensitively
//     on Windows).
//   - On Windows, dsh-mcp-client spawns stdio MCP servers through @modelcontextprotocol/client's StdioClientTransport,
//     whose `{ ...getDefaultEnvironment(), ...buildChildEnv(config.env) }` leaks ELECTRON_RUN_AS_NODE=1 and produces
//     case-colliding Path/PATH (and Temp/TEMP, SystemRoot/SYSTEMROOT, ProgramFiles/PROGRAMFILES) entries.
//     wrapMcpStdioTransport normalizes StdioClientTransport._serverParams.env before start() on Windows only.
import { symbols } from '@deepseek-ai/cordis'
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio'

const NAME = 'ELECTRON_RUN_AS_NODE'
// Matches @modelcontextprotocol/client/stdio DEFAULT_INHERITED_ENV_VARS on win32.
const DEFAULT_WIN_INHERITED_ENV_VARS = new Set([
  'APPDATA',
  'HOMEDRIVE',
  'HOMEPATH',
  'LOCALAPPDATA',
  'PATH',
  'PROCESSOR_ARCHITECTURE',
  'SYSTEMDRIVE',
  'SYSTEMROOT',
  'TEMP',
  'USERNAME',
  'USERPROFILE',
  'PROGRAMFILES',
])

const sameFile = (a, b, platform) => {
  if (typeof a !== 'string' || typeof b !== 'string') return false
  return platform === 'win32' ? a.replaceAll('/', '\\').toLowerCase() === b.replaceAll('/', '\\').toLowerCase() : a === b
}

/** Whether an environment variable name holds OpenClaude Desktop internal MCP credentials/endpoints. */
export const isSensitiveAppEnvKey = (key, platform = process.platform) => typeof key === 'string' && (
  platform === 'win32'
    ? /^CODE_DESKTOP_(?:DEVTOOLS_MCP_|AGENT_TOOLS_)/i.test(key)
    : /^CODE_DESKTOP_(?:DEVTOOLS_MCP_|AGENT_TOOLS_)/.test(key)
)

/** Sensitive app env keys present in `env` that are not explicitly set in `specEnv`. */
export function sensitiveAppEnvKeys(env = process.env, specEnv, platform = process.platform) {
  if (!env || typeof env !== 'object') return []
  const explicit = new Set(
    specEnv && typeof specEnv === 'object'
      ? Object.keys(specEnv).map((key) => (platform === 'win32' ? key.toUpperCase() : key))
      : [],
  )
  const keys = []
  for (const [key, value] of Object.entries(env)) {
    if (value === undefined || !isSensitiveAppEnvKey(key, platform)) continue
    const lookup = platform === 'win32' ? key.toUpperCase() : key
    if (!explicit.has(lookup)) keys.push(key)
  }
  return keys
}

/** Whether a spawn spec should lose ELECTRON_RUN_AS_NODE: it runs some other program and does not set the name itself. */
export function dropsRunAsNode(spec, { execPath = process.execPath, platform = process.platform } = {}) {
  const program = Array.isArray(spec?.argv) ? spec.argv[0] : undefined
  if (sameFile(program, execPath, platform)) return false
  return !Object.keys(spec?.env ?? {}).some((key) => key.toUpperCase() === NAME)
}

/** The spec with tombstones, or the spec itself when nothing needs to be stripped. */
export function userCommandSpec(spec, deps = {}) {
  if (!spec || typeof spec !== 'object') return spec
  const platform = deps.platform ?? process.platform
  const env = Object.hasOwn(deps, 'env') ? deps.env : process.env
  const dropElectron = deps.stripRunAsNode !== false && dropsRunAsNode(spec, deps)
  const scrubKeys = sensitiveAppEnvKeys(env, spec.env, platform)
  if (!dropElectron && scrubKeys.length === 0) return spec
  const nextEnv = { ...(spec.env ?? {}) }
  if (dropElectron) nextEnv[NAME] = undefined
  for (const key of scrubKeys) nextEnv[key] = undefined
  return { ...spec, env: nextEnv }
}

/** Whether this process runs on Electron as Node, with the variable set (the only case Electron-stripping activates). */
export const runsOnElectron = (env = process.env, versions = process.versions) => Boolean(versions.electron) && Object.keys(env).some((key) => key.toUpperCase() === NAME && env[key])

/**
 * Normalize StdioClientTransport `_serverParams` on Windows:
 *   - deduplicate case-colliding env keys (last entry wins; trailing undefined removes earlier key);
 *   - promote keys matching `@modelcontextprotocol/client`'s `DEFAULT_INHERITED_ENV_VARS` (`PATH`, `TEMP`,
 *     `SYSTEMROOT`, `PROGRAMFILES`, etc.) to uppercase so `{ ...getDefaultEnvironment(), ...params.env }`
 *     never creates duplicate `Path`/`PATH` keys that shadow user overrides;
 *   - strip `ELECTRON_RUN_AS_NODE` (any case) when running on Electron and `command` is not this Electron binary.
 * On non-Windows hosts returns `params` unchanged.
 */
export function normalizeMcpStdioParams(params, { execPath = process.execPath, platform = process.platform, stripRunAsNode = false } = {}) {
  if (platform !== 'win32' || !params || typeof params !== 'object') return params
  const rawEnv = params.env
  if (!rawEnv || typeof rawEnv !== 'object') return params
  const deduped = new Map()
  for (const [rawKey, value] of Object.entries(rawEnv)) {
    const upper = rawKey.toUpperCase()
    if (value === undefined) {
      deduped.delete(upper)
      continue
    }
    const key = DEFAULT_WIN_INHERITED_ENV_VARS.has(upper) ? upper : rawKey
    deduped.set(upper, { key, value })
  }
  if (stripRunAsNode && !sameFile(params.command, execPath, platform)) {
    deduped.delete(NAME)
  }
  // Never leak live CDP proxy tokens or master agent-tools secrets into stdio MCP servers (even if a user MCP
  // server starts during Cordis boot before codex-app-server scrubs process.env). Only OpenClaude Desktop's own
  // per-session code_desktop server carries CODE_DESKTOP_AGENT_SESSION and needs CODE_DESKTOP_AGENT_TOOLS_*.
  const isSessionAppTools = deduped.has('CODE_DESKTOP_AGENT_SESSION')
  for (const upper of [...deduped.keys()]) {
    if (upper.startsWith('CODE_DESKTOP_DEVTOOLS_MCP_')) deduped.delete(upper)
    else if (!isSessionAppTools && upper.startsWith('CODE_DESKTOP_AGENT_TOOLS_')) deduped.delete(upper)
  }
  return {
    ...params,
    env: Object.fromEntries([...deduped.values()].map(({ key, value }) => [key, value])),
  }
}

/**
 * Wrap `StdioClientTransport.prototype.start` on Windows to normalize stdio MCP server env before spawn; returns undo.
 * No-op on non-Windows hosts.
 */
export function wrapMcpStdioTransport(TransportClass = StdioClientTransport, deps = {}) {
  const platform = deps.platform ?? process.platform
  const proto = TransportClass?.prototype
  if (platform !== 'win32' || !proto || typeof proto.start !== 'function') return () => {}
  const original = proto.start
  const hadOwn = Object.hasOwn(proto, 'start')
  let undone = false
  proto.start = function (...args) {
    if (this && typeof this === 'object' && this._serverParams) {
      this._serverParams = normalizeMcpStdioParams(this._serverParams, deps)
    }
    return original.apply(this, args)
  }
  return () => {
    if (undone) return
    undone = true
    if (hadOwn) proto.start = original
    else delete proto.start
  }
}

/**
 * Wrap one subprocess service instance's spawn / spawnTerminal; returns the undo. The instance is the raw service (the
 * cordis proxy's target), so every caller in this process, whatever context it holds, gets the wrapped methods.
 */
export function wrapSubprocessService(service, deps = {}) {
  const raw = service?.[symbols.original] ?? service
  if (!raw || typeof raw.spawn !== 'function') return () => {}
  const owned = []
  for (const method of ['spawn', 'spawnTerminal']) {
    const original = raw[method]
    if (typeof original !== 'function') continue
    const hadOwn = Object.hasOwn(raw, method)
    raw[method] = function (spec, ...rest) { return original.call(this, userCommandSpec(spec, deps), ...rest) }
    owned.push(() => { if (hadOwn) raw[method] = original; else delete raw[method] })
  }
  return () => { for (const undo of owned.reverse()) undo() }
}

/** Install subprocess and (on Windows) MCP stdio env hygiene on the context. */
export function installUserCommandEnv(ctx, { env = process.env, versions = process.versions, platform = process.platform, execPath = process.execPath } = {}) {
  const onElectron = runsOnElectron(env, versions)
  const hasSecrets = sensitiveAppEnvKeys(env, undefined, platform).length > 0
  if (platform === 'win32') {
    const undoMcp = wrapMcpStdioTransport(StdioClientTransport, { execPath, platform, stripRunAsNode: onElectron })
    ctx.effect?.(() => undoMcp)
  }
  if (!onElectron && !hasSecrets) return
  ctx.inject(['subprocess'], (inner) => {
    const undo = wrapSubprocessService(inner.get('subprocess'), { execPath, platform, env, stripRunAsNode: onElectron })
    inner.effect?.(() => undo)
  })
}
