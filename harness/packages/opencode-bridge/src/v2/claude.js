/**
 * Claude Code for OpenCode 2.x's built-in claude-agent provider (core/src/plugin/provider/claude-agent): v2 runs the
 * user's own `claude` through the Agent SDK, found as process.env.OPENCODE_CLAUDE_PATH || which('claude') in the serve
 * process (claude/io.ts). An app started from the Dock has a minimal PATH, so the bridge finds `claude` itself and
 * hands serve its path and folder:
 *
 *   locate     first match: the user's choice (a settings hook), an OPENCODE_CLAUDE_PATH the user exported,
 *              `$SHELL -lc 'command -v claude'` (5 s; the last absolute line), then the installers' usual places
 *   serve env  OPENCODE_CLAUDE_PATH and its folder first on PATH; an npm install (a `#!/usr/bin/env node` script) also
 *              needs `node` on PATH. HOME, XDG_CONFIG_HOME and CLAUDE_CONFIG_DIR are never touched: the sign-in lives in
 *              the Keychain and ~/.claude*, read by claude as the user's
 *   version    `claude --version` ('2.1.311 (Claude Code)'), cached per path and mtime: chats need 2.1.248 or later
 *              (claude/probe.ts MINIMUM_VERSION), older ones fail every chat
 *   sign-in    `claude auth status --json` ({loggedIn, authMethod, apiProvider, email, orgName, subscriptionType, …},
 *              Claude Code 2.1.311; loginExpiresAt since 2.1.322, null when signed out): whether a sign-in can work
 *              before v2's own check (a 30–60 s probe) says so, and when a claude.ai sign-in ends. Cached a minute,
 *              dropped (forget) when a chat failed to authenticate
 *   login      signed out, or its stored sign-in dead (past loginExpiresAt, or a chat failed to authenticate while claude
 *              still lists it): `claude auth login --claudeai` (startLogin), which opens claude.ai's sign-in page itself
 *   ANTHROPIC_*  claude inherits serve's environment (claude/query-options.ts clears only three variables): with
 *              ANTHROPIC_API_KEY / ANTHROPIC_AUTH_TOKEN / ANTHROPIC_BASE_URL set, Claude Code bills that key or gateway,
 *              not the subscription. Reported, never removed (removing them would also sign `anthropic` out)
 *
 * Every process call is injectable (`exec`, execFile-shaped); nothing here runs at import.
 */
import { execFile, spawn as spawnProcess } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { parseVersion } from '../flavor.js'
import { isAbsoluteHostPath, parseJsonBom } from '../win-paths.js'
import { getEnvValue, killTree, npmShimTarget, platformSpawn, resolveWindowsCommand, setEnvKey } from '../win-process.js'

export const CLAUDE_MIN_VERSION = '2.1.248'
export const CLAUDE_SETUP_URL = 'https://code.claude.com/docs/en/setup'
export const ANTHROPIC_ENV = Object.freeze(['ANTHROPIC_API_KEY', 'ANTHROPIC_AUTH_TOKEN', 'ANTHROPIC_BASE_URL'])
const SHELL_TIMEOUT_MS = 5000
const VERSION_TIMEOUT_MS = 10000
const STATUS_TIMEOUT_MS = 10000
const STATUS_TTL_MS = 60000
const LOGIN_URL_TIMEOUT_MS = 20000
const isRecord = (value) => !!value && typeof value === 'object' && !Array.isArray(value)

/** Where Claude Code's installers put `claude` (native installer, its old local install, Homebrew, bun, npm -g prefix). */
export function knownClaudePaths(home, { platform = process.platform, env = process.env } = {}) {
  if (platform === 'win32') {
    const out = []
    const appData = getEnvValue(env, 'APPDATA', 'win32') || (home ? path.win32.join(home, 'AppData', 'Roaming') : '')
    if (home) {
      out.push(
        path.win32.join(home, '.local', 'bin', 'claude.exe'),
        path.win32.join(home, '.claude', 'local', 'claude.exe'),
      )
    }
    if (appData && path.win32.isAbsolute(appData)) {
      out.push(
        path.win32.join(appData, 'npm', 'claude.cmd'),
        path.win32.join(appData, 'npm', 'claude.exe'),
      )
    }
    if (home) {
      out.push(
        path.win32.join(home, '.bun', 'bin', 'claude.exe'),
        path.win32.join(home, '.npm-global', 'claude.cmd'),
      )
    }
    return out
  }
  return [
    path.join(home, '.local', 'bin', 'claude'), path.join(home, '.claude', 'local', 'claude'),
    '/opt/homebrew/bin/claude', '/usr/local/bin/claude',
    path.join(home, '.bun', 'bin', 'claude'), path.join(home, '.npm-global', 'bin', 'claude'),
  ]
}

/** Whether a path is an executable file (symlinks followed). */
export function isExecutable(file, { platform = process.platform } = {}) {
  if (typeof file !== 'string' || !isAbsoluteHostPath(file, { platform })) return false
  try { fs.accessSync(file, fs.constants.X_OK); return fs.statSync(file).isFile() } catch { return false }
}

/** Whether `version` ('2.1.311', '2.1.300-beta.1') is at least `minimum`; a pre-release or build suffix is ignored. */
export function versionAtLeast(version, minimum = CLAUDE_MIN_VERSION) {
  const parse = (value) => String(value).split(/[-+]/)[0].split('.').map(Number)
  const current = parse(version)
  const required = parse(minimum)
  if (current.some((part) => !Number.isFinite(part))) return false
  const index = required.findIndex((part, position) => (current[position] ?? 0) !== part)
  return index === -1 || (current[index] ?? 0) > required[index]
}

/**
 * When a stored claude.ai sign-in ends (`loginExpiresAt`, Claude Code 2.1.322; null when there is none) → epoch ms, or
 * null. A date string or a number (ms, or seconds when it is too small to be ms), read defensively: no signed-in value
 * has been seen yet.
 */
export function parseLoginExpiry(value) {
  let ms = null
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) ms = value < 1e11 ? value * 1000 : value
  else if (typeof value === 'string' && value.trim()) {
    const text = value.trim()
    ms = /^\d+(\.\d+)?$/.test(text) ? parseLoginExpiry(Number(text)) : Date.parse(text)
  }
  return Number.isFinite(ms) && Math.abs(ms) <= 8.64e15 ? ms : null
}

/** `claude auth status --json` output → {loggedIn: true | false | null, …} (null: it said nothing usable). */
export function parseAuthStatus(text) {
  let value = null
  try { value = parseJsonBom(String(text ?? '').trim()) } catch {}
  if (!isRecord(value)) return { loggedIn: null }
  const pick = (key) => (typeof value[key] === 'string' && value[key] ? value[key] : null)
  return {
    loggedIn: typeof value.loggedIn === 'boolean' ? value.loggedIn : null,
    authMethod: pick('authMethod'), apiProvider: pick('apiProvider'),
    email: pick('email'), orgName: pick('orgName'), subscriptionType: pick('subscriptionType'),
    loginExpiresAt: parseLoginExpiry(value.loginExpiresAt),
  }
}

/** Which login a status describes (a sign-in in a terminal changes it: a new end date, another account). */
export const loginKey = (status) => JSON.stringify([status?.loggedIn ?? null, status?.authMethod ?? null, status?.apiProvider ?? null, status?.email ?? null, status?.orgName ?? null, status?.loginExpiresAt ?? null])

/** The ANTHROPIC_* variables set in an environment that make Claude Code bill a key or a gateway. */
export const anthropicEnvIn = (env) => ANTHROPIC_ENV.filter((name) => typeof env?.[name] === 'string' && env[name].trim())

/** The absolute paths a login shell printed (`command -v` of a function or alias prints its name: skipped). */
const absoluteLines = (text) => String(text ?? '').split('\n').map((line) => line.trim()).filter((line) => path.isAbsolute(line))

export class ClaudeCode {
  /**
   * @param {{ env?: Record<string, string | undefined>, configured?: () => string | null, exec?: typeof execFile, spawn?: typeof spawnProcess, executable?: (file: string) => boolean, readHead?: (file: string) => string, log?: (line: string) => void, now?: () => number, platform?: string, homedir?: () => string, killTree?: typeof killTree, electron?: string | undefined }} [options]
   */
  constructor({ env = process.env, configured = () => null, exec = execFile, spawn = spawnProcess, executable, readHead = readScriptHead, log = () => {}, now = Date.now, platform = process.platform, homedir = os.homedir, killTree: killTreeImpl = null, electron } = {}) {
    this.env = env
    this.configured = configured
    this.exec = exec
    this.spawn = spawn
    this.platform = platform
    this.homedir = homedir
    this.killTreeImpl = killTreeImpl
    this.electron = electron
    this.executable = executable ?? ((file) => isExecutable(file, { platform }))
    this.readHead = readHead
    this.log = log
    this.now = now
    /** The last lookup: {path, node, source} or null (not found), undefined before the first. */
    this.found = undefined
    this.versions = new Map()
    this.status = null
  }

  home() {
    if (this.platform === 'win32') {
      return getEnvValue(this.env, 'HOME', 'win32') || getEnvValue(this.env, 'USERPROFILE', 'win32') || process.env.HOME || process.env.USERPROFILE || this.homedir() || ''
    }
    return this.env.HOME || process.env.HOME || ''
  }

  run(command, args, { timeout, env } = {}) {
    return new Promise((resolve) => {
      try {
        const launch = platformSpawn(command, args, { timeout, env: env ?? this.env, maxBuffer: 1 << 20 }, {
          platform: this.platform,
          exists: (file) => this.executable(file),
          ...(this.electron !== undefined ? { electron: this.electron } : {}),
        })
        this.exec(launch.command, launch.args, launch.options, (error, stdout, stderr) => resolve({ error, stdout: String(stdout ?? ''), stderr: String(stderr ?? '') }))
      } catch (error) { resolve({ error, stdout: '', stderr: '' }) }
    })
  }

  /**
   * Find `claude` (see the header for the order). `fresh` looks again (account/login/start: it may have been installed
   * since serve started); otherwise the last answer is reused.
   * @returns {Promise<{ path: string, node: string | null, source: string } | null>}
   */
  async locate({ fresh = false } = {}) {
    if (!fresh && this.found !== undefined) return this.found
    const envPath = getEnvValue(this.env, 'OPENCODE_CLAUDE_PATH', this.platform)
    const chosen = [[this.configured?.(), 'setting'], [envPath, 'env']].find(([file]) => typeof file === 'string' && file && this.executable(file))
    let found = chosen ? { path: chosen[0], source: chosen[1] } : null
    let shellNode = null
    if (this.platform === 'win32') {
      if (!found) {
        const onPath = resolveWindowsCommand('claude', { env: this.env, exists: (file) => this.executable(file) })
        if (onPath) found = { path: onPath, source: 'path' }
      }
      if (!found) {
        const known = knownClaudePaths(this.home(), { platform: 'win32', env: this.env }).find((file) => this.executable(file))
        if (known) found = { path: known, source: 'known' }
      }
    } else {
      const shell = this.env.SHELL
      // One login shell for both (the user's PATH as a terminal has it: nvm, asdf, Homebrew's shellenv), unless a chosen
      // native claude needs neither.
      if ((!found || this.isNodeScript(found.path)) && typeof shell === 'string' && path.isAbsolute(shell)) {
        const answer = await this.run(shell, ['-lc', 'command -v claude; command -v node'], { timeout: SHELL_TIMEOUT_MS })
        const lines = absoluteLines(answer.stdout)
        const claude = lines.filter((line) => path.basename(line) === 'claude' && this.executable(line)).at(-1)
        shellNode = lines.filter((line) => path.basename(line) === 'node' && this.executable(line)).at(-1) ?? null
        if (!found && claude) found = { path: claude, source: 'shell' }
        if (answer.error && !lines.length) this.log(`claude lookup in ${shell}: ${answer.error.code ?? answer.error.message}`)
      }
      if (!found) {
        const known = knownClaudePaths(this.home(), { platform: this.platform, env: this.env }).find((file) => this.executable(file))
        if (known) found = { path: known, source: 'known' }
      }
    }
    if (found) found.node = this.nodeFor(found.path, shellNode)
    if (JSON.stringify(found) !== JSON.stringify(this.found ?? null)) this.log(found ? `claude: ${found.path} (${found.source}${found.node ? `, node ${found.node}` : ''})` : 'claude: not found')
    this.found = found
    return found
  }

  isNodeScript(file) {
    if (this.platform === 'win32' && /\.cmd$/i.test(String(file ?? ''))) {
      const shim = npmShimTarget(file, { exists: (candidate) => this.executable(candidate) })
      if (shim) return shim.node === true
    }
    let head = ''
    try { head = this.readHead(file) } catch {}
    return /^#!.*\bnode\b/.test(head.split('\n')[0] ?? '')
  }

  /** The node an npm-installed `claude` script runs with: beside it, the login shell's / PATH, then Homebrew's; null for a native binary. */
  nodeFor(file, shellNode) {
    if (!this.isNodeScript(file)) return null
    if (this.platform === 'win32') {
      const dir = path.win32.dirname(file)
      const onPath = resolveWindowsCommand('node', { env: this.env, exists: (candidate) => this.executable(candidate) })
      const electron = this.electron !== undefined ? this.electron : process.versions.electron
      const fallback = electron ? null : process.execPath
      return [path.win32.join(dir, 'node.exe'), onPath, shellNode, fallback].find((candidate) => candidate && this.executable(candidate)) ?? null
    }
    const beside = path.join(path.dirname(file), 'node')
    return [beside, shellNode, '/opt/homebrew/bin/node', '/usr/local/bin/node'].find((candidate) => candidate && this.executable(candidate)) ?? null
  }

  /**
   * What serve's environment gets for a found claude: OPENCODE_CLAUDE_PATH and its (and node's) folder first on PATH.
   * Nothing when it was not found: v2 then reports "Claude Code is not installed".
   */
  serveEnv(found = this.found, basePath = getEnvValue(this.env, 'PATH', this.platform) ?? getEnvValue(process.env, 'PATH', this.platform) ?? '') {
    if (!found?.path) return {}
    const pApi = this.platform === 'win32' ? path.win32 : path
    const dirs = [pApi.dirname(found.path), found.node ? pApi.dirname(found.node) : null].filter(Boolean)
    const seen = new Set(dirs.map((dir) => (this.platform === 'win32' ? dir.toLowerCase() : dir)))
    const uniqueDirs = []
    for (const dir of dirs) {
      const key = this.platform === 'win32' ? dir.toLowerCase() : dir
      if (!uniqueDirs.some((item) => (this.platform === 'win32' ? item.toLowerCase() : item) === key)) uniqueDirs.push(dir)
    }
    const rest = String(basePath).split(pApi.delimiter).filter((dir) => dir && !seen.has(this.platform === 'win32' ? dir.toLowerCase() : dir))
    return { OPENCODE_CLAUDE_PATH: found.path, PATH: uniqueDirs.concat(rest).join(pApi.delimiter) }
  }

  /** The env a `claude` command of the bridge's own runs with: the same PATH serve gets. */
  commandEnv(found = this.found) {
    const out = { ...this.env }
    const add = this.serveEnv(found)
    for (const [k, v] of Object.entries(add)) setEnvKey(out, k, v, this.platform)
    return out
  }

  /**
   * `claude --version`, cached per path and mtime.
   * @returns {Promise<{ version: string | null, tooOld: boolean }>}
   */
  async version(found = this.found) {
    if (!found?.path) return { version: null, tooOld: false }
    let mtime = null
    try { mtime = fs.statSync(found.path).mtimeMs } catch {}
    const cached = this.versions.get(found.path)
    if (cached && cached.mtime === mtime) return cached.value
    const answer = await this.run(found.path, ['--version'], { timeout: VERSION_TIMEOUT_MS, env: this.commandEnv(found) })
    const parsed = parseVersion(answer.stdout)
    // An answer without a version is not "too old": v2's own check says what is wrong when a chat starts.
    const value = { version: parsed?.text ?? null, tooOld: parsed ? !versionAtLeast(parsed.text) : false }
    if (!parsed) this.log(`claude --version gave no version (${answer.error?.message ?? (answer.stdout.trim().slice(0, 120) || 'no output')})`)
    if (mtime !== null) this.versions.set(found.path, { mtime, value })
    return value
  }

  /**
   * `claude auth status --json`, cached a minute (`fresh` asks again). {loggedIn: null} when it can't tell.
   * @returns {Promise<{ loggedIn: boolean | null, authMethod?: string | null, apiProvider?: string | null, email?: string | null, orgName?: string | null, subscriptionType?: string | null }>}
   */
  async authStatus({ fresh = false, found = this.found } = {}) {
    if (!found?.path) return { loggedIn: null }
    if (!fresh && this.status?.path === found.path && this.now() - this.status.at < STATUS_TTL_MS) return this.status.value
    // A signed-out Claude Code may exit non-zero with the same JSON on stdout.
    const answer = await this.run(found.path, ['auth', 'status', '--json'], { timeout: STATUS_TIMEOUT_MS, env: this.commandEnv(found) })
    const value = parseAuthStatus(answer.stdout)
    if (value.loggedIn === null) this.log(`claude auth status said nothing usable (${answer.error?.code ?? answer.error?.message ?? 'no JSON'})`)
    this.status = { path: found.path, at: this.now(), value }
    return value
  }

  /** Drop the cached `claude auth status` (a chat just failed to authenticate, the sign-in reached its end): asked again next. */
  forget() { this.status = null }

  /**
   * `claude auth login --claudeai`, the sign-in a signed-out Claude Code needs (Claude Code 2.1.322): it opens the
   * claude.ai sign-in page itself (its redirect is a localhost callback it listens on) and prints a manual link
   * ("If the browser didn't open, visit: <url>") whose page ends on a code it reads from stdin ("Paste code here if
   * prompted >"). Resolves once that link is printed; rejects when claude exits or prints none within `timeout`.
   * @returns {Promise<{ url: string, exited: Promise<{ code: number | null, output: string }>, submit: (code: string) => void, stop: () => void }>}
   */
  startLogin(found = this.found, { timeout = LOGIN_URL_TIMEOUT_MS } = {}) {
    if (!found?.path) return Promise.reject(new Error('Claude Code was not found'))
    let child
    try {
      const launch = platformSpawn(found.path, ['auth', 'login', '--claudeai'], { env: this.commandEnv(found), stdio: ['pipe', 'pipe', 'pipe'] }, {
        platform: this.platform,
        exists: (file) => this.executable(file),
        ...(this.electron !== undefined ? { electron: this.electron } : {}),
      })
      child = this.spawn(launch.command, launch.args, launch.options)
    } catch (error) { return Promise.reject(error) }
    let output = ''
    const exited = new Promise((resolve) => {
      let done = false
      const settle = (code) => { if (!done) { done = true; resolve({ code, output: output.slice(-2000) }) } }
      child.on('exit', (code) => settle(code))
      child.on('error', (error) => { output += `\n${error?.message ?? error}`; settle(null) })
    })
    const stop = () => {
      try {
        if (child.exitCode !== null || child.signalCode !== null) return
        const useTree = this.platform === 'win32' && Number.isInteger(child.pid) && child.pid > 0 && (this.killTreeImpl || this.spawn === spawnProcess)
        if (useTree && (this.killTreeImpl ?? killTree)(child.pid, 'SIGTERM', { platform: this.platform })) return
        child.kill('SIGTERM')
      } catch {}
    }
    const submit = (code) => { child.stdin?.write(`${code}\n`) }
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { stop(); reject(new Error(`no sign-in link within ${Math.round(timeout / 1000)} s`)) }, timeout)
      timer.unref?.()
      const read = (chunk) => {
        output += String(chunk)
        const url = /visit:\s*(https:\/\/\S+)/.exec(output)?.[1]
        if (url) { clearTimeout(timer); resolve({ url, exited, submit, stop }) }
      }
      child.stdout?.on('data', read)
      child.stderr?.on('data', (chunk) => { output += String(chunk) })
      void exited.then(({ code }) => { clearTimeout(timer); reject(new Error(`claude auth login exited (${code ?? 'no code'}) before printing a sign-in link${output.trim() ? `: ${output.trim().slice(-200)}` : ''}`)) })
    })
  }

  /** The ANTHROPIC_* variables serve (so claude) inherits. */
  anthropicEnv() { return anthropicEnvIn(this.env) }
}

/** The first line of a file (its shebang), read without loading a whole binary. */
function readScriptHead(file) {
  const fd = fs.openSync(file, 'r')
  try {
    const buffer = Buffer.alloc(128)
    const read = fs.readSync(fd, buffer, 0, buffer.length, 0)
    return buffer.subarray(0, read).toString('latin1')
  } finally { fs.closeSync(fd) }
}
