/**
 * The OpenCode agent this bridge drives.
 *
 * Which HTTP API generation it speaks (flavor.api, 'v1' | 'v2') is decided once, before the server is spawned
 * (detectApi): OpenCode 2.x replaced every route (/api/*), the event stream and the `serve` flags, so the bridge drives
 * it through src/v2/*.
 */
import { execFile } from 'node:child_process'
import fs from 'node:fs'
import { basename } from 'node:path'
import { pathKey } from './win-paths.js'
import { getEnvValue, platformSpawn } from './win-process.js'

export const FLAVORS = Object.freeze({
  opencode: Object.freeze({
    id: 'opencode',
    name: 'OpenCode',
    engine: 'opencode',
    // The HTTP API generation until detectApi says otherwise (OpenCode 1.x: 'v1'; 2.x: 'v2', withApi).
    api: 'v1',
    binary: 'opencode',
    envPrefix: 'OPENCODE',
    configFile: 'opencode.json',
    dataDir: 'opencode',
    // The provider account/login/start signs in to (ChatGPT Pro/Plus OAuth: browser, headless).
    login: Object.freeze({ provider: 'openai', browser: 0, headless: 1, label: 'ChatGPT Pro/Plus' }),
    // Providers the agent ships with a public key (OpenCode Zen's free models): usable without
    // a sign-in, so they are a free tier, never an account (credentials.js).
    freeProviders: Object.freeze(['opencode']),
    // How a prompt is posted: prompt_async (returns at once).
    promptRoute: 'prompt_async',
    // Read-only tools (Ask mode lets them run without a card).
    readTools: Object.freeze(['read', 'glob', 'grep', 'list', 'lsp', 'todowrite', 'todoread', 'question', 'skill', 'webfetch', 'websearch', 'codesearch', 'task', 'invalid']),
    // Sub-agents are child sessions whose asks reach the bridge: the ruleset never encodes the mode (policy.js).
    modeRules: false,
    hiddenSkills: Object.freeze([]),
    // Tool selection (tools.js): Permission.disabled checks edit, write and apply_patch against one
    // `edit` permission, so they are listed and turned off together as `edit`.
    editSwitches: 'shared',
  }),
})

/** Whether the flavor's free providers still work (before freeSunsetAt, when it has one). */
export function freeTierActive(flavor, now = Date.now()) {
  const sunset = typeof flavor?.freeSunsetAt === 'string' ? Date.parse(flavor.freeSunsetAt) : NaN
  return !Number.isFinite(sunset) || now < sunset
}

/** The flavor named by a binary path or state folder, or null. */
export function flavorFromPath(file) {
  if (typeof file !== 'string' || !file) return null
  const name = basename(file).toLowerCase().replace(/\.(exe|cmd|js|mjs)$/, '')
  if (name === 'opencode' || name.startsWith('opencode-')) return 'opencode'
  const segment = /[\\/]cores[\\/](opencode)(?:[\\/]|$)/.exec(file)
  return segment ? segment[1] : null
}

/** Which agent this bridge process drives. */
export async function detectFlavor() {
  return FLAVORS.opencode
}

/** The env var name of `suffix` for a flavor (OPENCODE_CONFIG_DIR …). */
export const envName = (flavor, suffix) => `${flavor.envPrefix}_${suffix}`

const API_OVERRIDES = new Set(['v1', 'v2'])
/** path → {mtime, api, version}: one `--version` per binary file (a replaced binary has a new mtime). */
const apiCache = new Map()

/** The version a `--version` output names ('opencode v2.2.5' → {major: 2, …}), or null. */
export function parseVersion(text) {
  const match = /(\d+)\.(\d+)\.(\d+)/.exec(String(text ?? ''))
  return match ? { major: Number(match[1]), minor: Number(match[2]), patch: Number(match[3]), text: match[0] } : null
}

/**
 * Which HTTP API generation the agent speaks, before its server is spawned (the `serve` flags differ: 1.x has no
 * --stdio). First match wins:
 *   1. CODE_DESKTOP_OPENCODE_API ('v1' | 'v2'), for tests and debugging;
 *   2. `<binary> --version` (15 s): major ≥ 2 → 'v2', otherwise 'v1';
 *   3. no binary, or an answer without a version → 'v1' (logged).
 * The answer is cached per binary path and mtime.
 * @returns {Promise<{ api: 'v1' | 'v2', version: string | null, source: string }>}
 */
export async function detectApi(flavor, binary, { env = process.env, runner = '', nodeBinary = process.execPath, log = () => {}, exec = execFile, platform = process.platform, exists, electron } = {}) {
  const forced = getEnvValue(env, 'CODE_DESKTOP_OPENCODE_API', platform)
  if (API_OVERRIDES.has(forced)) return { api: forced, version: null, source: 'env' }
  if (!binary) return { api: 'v1', version: null, source: 'default' }
  let mtime = null
  try { mtime = fs.statSync(binary).mtimeMs } catch {}
  const cacheKey = platform === 'win32' ? pathKey(binary, { platform: 'win32' }) : binary
  const cached = apiCache.get(cacheKey)
  if (cached && mtime !== null && cached.mtime === mtime) return { api: cached.api, version: cached.version, source: 'cache' }
  const command = runner === 'node' ? nodeBinary : binary
  const args = runner === 'node' ? [binary, '--version'] : ['--version']
  const spawnEnv = env === process.env ? process.env : { ...process.env, ...env }
  const launch = platformSpawn(command, args, { env: spawnEnv, timeout: 15000 }, {
    platform,
    ...(exists ? { exists } : {}),
    ...(electron !== undefined ? { electron } : {}),
  })
  const output = await new Promise((resolve) => exec(launch.command, launch.args, launch.options, (error, stdout, stderr) => resolve({ error, text: `${stdout ?? ''}${stderr ?? ''}` })))
  const version = parseVersion(output.text)
  if (!version) {
    log(`${flavor?.name ?? 'agent'} --version gave no version (${output.error?.message ?? (output.text.trim().slice(0, 200) || 'no output')}): using the 1.x API`)
    return { api: 'v1', version: null, source: 'default' }
  }
  const api = version.major >= 2 ? 'v2' : 'v1'
  if (mtime !== null) apiCache.set(cacheKey, { mtime, api, version: version.text })
  log(`${flavor?.name ?? 'agent'} ${version.text}: ${api} API`)
  return { api, version: version.text, source: 'version' }
}

/** The flavor with its API generation set (FLAVORS stay frozen 'v1' defaults). */
export function withApi(flavor, api) {
  if (!flavor || flavor.api === api) return flavor
  return Object.freeze({ ...flavor, api })
}
