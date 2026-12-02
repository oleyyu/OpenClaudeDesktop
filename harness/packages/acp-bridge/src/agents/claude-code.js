/**
 * Claude Code behind the in-package ACP shim (Claude Code has no ACP mode of its own).
 *
 *   launch           `node <acp-bridge>/bin/claude-acp.mjs --claude <absolute path of the real claude>`: the adapter's
 *                    `program` hook (agents/index.js agentProgram) puts the shim in front of the claude the app found
 *                    (CODE_DESKTOP_AGENT_BINARY), kept as program.agentBinary; the shim drives
 *                    `claude -p --input-format stream-json --output-format stream-json` and speaks standard ACP
 *   home             $CLAUDE_CONFIG_DIR or ~/.claude (settings.json, projects/, skills/), plus ~/.claude.json
 *                    (or $CLAUDE_CONFIG_DIR/.claude.json: user and local-scope MCP servers)
 *   system prompt    _meta.claudeCode.systemPrompt.append (a string) on session/new|load: appended, never replacing
 *                    Claude Code's own prompt
 *   MCP              OpenClaude Desktop's servers go in session/new mcpServers (standard ACP)
 *   modes            default, acceptEdits, plan, bypassPermissions (session/set_mode); the bridge keeps it in default
 *                    (or plan) and answers session/request_permission itself
 *   sessions         ACP session/list + session/load (the shim reads ~/.claude/projects); ACP session id ==
 *                    Claude session id; deleting a thread removes projects/<slug>/<id>.jsonl and its <id>/ folder
 *   models           the shim's configOptions (model + thought_level = Claude's effort); preferConfigModels
 *   sign-in          `claude auth status --json`, `claude auth login --claudeai`, `claude auth logout` on the real
 *                    claude (never the shim); ANTHROPIC_API_KEY / ANTHROPIC_AUTH_TOKEN / ANTHROPIC_BASE_URL are
 *                    reported (Claude Code then bills that key or gateway), never removed
 *   version          chats need Claude Code 2.1.248 or later (as OpenCode's claude-agent provider: claude/probe.ts)
 *
 * Every process call is injectable through ctx (execFileSync, execFile, spawn) for tests; nothing runs at import.
 */

import { execFile, execFileSync, spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { readJsonFile, normalizeMcpServer, scanSkills, projectDirs } from '../catalog.js'
import { withoutBrowser } from '../no-browser.js'

export const CLAUDE_MIN_VERSION = '2.1.248'
export const ANTHROPIC_ENV = Object.freeze(['ANTHROPIC_API_KEY', 'ANTHROPIC_AUTH_TOKEN', 'ANTHROPIC_BASE_URL'])
/** The ACP shim the bridge launches in front of claude (written beside this package's app-server.mjs). */
export const CLAUDE_ACP_SHIM = fileURLToPath(new URL('../../bin/claude-acp.mjs', import.meta.url))
const STATUS_TTL_MS = 60000
const STATUS_TIMEOUT_MS = 10000
const VERSION_TIMEOUT_MS = 10000
const LOGIN_URL_TIMEOUT_MS = 20000
const SESSION_ID = /^[A-Za-z0-9][A-Za-z0-9_-]{7,127}$/
const isRecord = (value) => !!value && typeof value === 'object' && !Array.isArray(value)

const homeDir = (env) => env?.HOME || os.homedir()
/** Claude Code's config folder: $CLAUDE_CONFIG_DIR, else ~/.claude. */
export const claudeConfigDir = (env = {}) => (typeof env.CLAUDE_CONFIG_DIR === 'string' && env.CLAUDE_CONFIG_DIR.trim() ? env.CLAUDE_CONFIG_DIR.trim() : path.join(homeDir(env), '.claude'))
/** The global state file (user and local MCP servers): $CLAUDE_CONFIG_DIR/.claude.json, else ~/.claude.json. */
export const claudeStateFile = (env = {}) => (typeof env.CLAUDE_CONFIG_DIR === 'string' && env.CLAUDE_CONFIG_DIR.trim() ? path.join(env.CLAUDE_CONFIG_DIR.trim(), '.claude.json') : path.join(homeDir(env), '.claude.json'))
const settingsFile = (env) => path.join(claudeConfigDir(env), 'settings.json')
const projectsDir = (env) => path.join(claudeConfigDir(env), 'projects')

/** Where Claude Code's installers put `claude` (native installer, its old local install, Homebrew, bun, npm -g prefix). */
export function knownClaudePaths(home = os.homedir()) {
  return [
    path.join(home, '.local', 'bin', 'claude'), path.join(home, '.claude', 'local', 'claude'),
    '/opt/homebrew/bin/claude', '/usr/local/bin/claude',
    path.join(home, '.bun', 'bin', 'claude'), path.join(home, '.npm-global', 'bin', 'claude'),
  ]
}

/** Whether `version` ('2.1.311', '2.1.300-beta.1', '2.1.322 (Claude Code)') is at least `minimum`. */
export function versionAtLeast(version, minimum = CLAUDE_MIN_VERSION) {
  const parse = (value) => String(value).trim().split(/[\s(]/)[0].split(/[-+]/)[0].split('.').map(Number)
  const current = parse(version)
  const required = parse(minimum)
  if (!current.length || current.some((part) => !Number.isFinite(part))) return false
  const index = required.findIndex((part, position) => (current[position] ?? 0) !== part)
  return index === -1 || (current[index] ?? 0) > required[index]
}

/** A sign-in's end (`loginExpiresAt`: an ISO string, or a number in ms or s) → epoch ms, or null. */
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
  try { value = JSON.parse(String(text ?? '').trim()) } catch {}
  if (!isRecord(value)) return { loggedIn: null }
  const pick = (key) => (typeof value[key] === 'string' && value[key] ? value[key] : null)
  return {
    loggedIn: typeof value.loggedIn === 'boolean' ? value.loggedIn : null,
    authMethod: pick('authMethod'), apiProvider: pick('apiProvider'),
    email: pick('email'), orgName: pick('orgName'), subscriptionType: pick('subscriptionType'), planTier: pick('planTier'),
    configDirectory: pick('configDirectory'), projectsDirectory: pick('projectsDirectory'),
    loginExpiresAt: parseLoginExpiry(value.loginExpiresAt),
  }
}

/** The ANTHROPIC_* variables set in an environment that make Claude Code bill a key or a gateway. */
export const anthropicEnvIn = (env) => ANTHROPIC_ENV.filter((name) => typeof env?.[name] === 'string' && env[name].trim())

/** The real claude the shim drives (agentBinary), and how it runs (an npm install is a Node script). */
export function claudeProgram(ctx) {
  const program = ctx?.program ?? {}
  const binary = program.agentBinary ?? program.binary ?? null
  return { binary, runner: program.agentBinary ? program.agentRunner ?? '' : program.runner ?? '', node: program.node ?? process.execPath }
}

/** {command, args} running the real claude with `args`. */
export function claudeCommand(ctx, args) {
  const { binary, runner, node } = claudeProgram(ctx)
  if (!binary) return null
  return runner === 'node' ? { command: node, args: [binary, ...args] } : { command: binary, args }
}

/** The env the real claude runs with: its folder (and node's, for an npm install) first on PATH. */
export function claudeEnv(ctx, base = ctx?.env ?? {}) {
  const { binary, runner, node } = claudeProgram(ctx)
  const dirs = [binary ? path.dirname(binary) : null, runner === 'node' && node ? path.dirname(node) : null].filter(Boolean)
  const rest = String(base.PATH ?? process.env.PATH ?? '').split(path.delimiter).filter((dir) => dir && !dirs.includes(dir))
  return { ...base, PATH: [...new Set(dirs)].concat(rest).join(path.delimiter) }
}

// `claude auth status` and `claude --version` answers, per claude path (account() is synchronous in server.js).
const statusCache = new Map()
const versionCache = new Map()
export function forgetClaudeStatus() { statusCache.clear(); versionCache.clear() }

function runSync(ctx, args, timeout) {
  const line = claudeCommand(ctx, args)
  if (!line) return { stdout: '', error: new Error('Claude Code was not found') }
  const exec = ctx.execFileSync ?? execFileSync
  try {
    return { stdout: String(exec(line.command, line.args, { timeout, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], env: claudeEnv(ctx, { ...ctx.env, NO_COLOR: '1' }) }) ?? ''), error: null }
  } catch (error) {
    // A signed-out Claude Code may exit non-zero with the same JSON on stdout.
    return { stdout: String(error?.stdout ?? ''), error }
  }
}

/** `claude auth status --json`, cached a minute per claude (`fresh` asks again). */
export function claudeAuthStatus(ctx, { fresh = false } = {}) {
  const { binary } = claudeProgram(ctx)
  if (!binary) return { loggedIn: null }
  const now = (ctx.now ?? Date.now)()
  const cached = statusCache.get(binary)
  if (!fresh && cached && now - cached.at < STATUS_TTL_MS) return cached.value
  const answer = runSync(ctx, ['auth', 'status', '--json'], STATUS_TIMEOUT_MS)
  const value = parseAuthStatus(answer.stdout)
  if (value.loggedIn === null) ctx.log?.(`claude auth status said nothing usable (${answer.error?.code ?? answer.error?.message ?? 'no JSON'})`)
  statusCache.set(binary, { at: now, value })
  return value
}

/** `claude --version` → {version, tooOld}; the bridge's own CODE_DESKTOP_AGENT_VERSION answer first. */
export function claudeVersion(ctx) {
  const { binary } = claudeProgram(ctx)
  if (!binary) return { version: null, tooOld: false }
  const known = ctx.program?.version
  let text = typeof known === 'string' && known.trim() ? known.trim() : null
  if (!text) {
    if (!versionCache.has(binary)) versionCache.set(binary, runSync(ctx, ['--version'], VERSION_TIMEOUT_MS).stdout.trim().split('\n')[0] ?? '')
    text = versionCache.get(binary) || null
  }
  const version = text ? /\d+\.\d+\.\d+(?:[-+][\w.]+)?/.exec(text)?.[0] ?? null : null
  // An answer without a version is not "too old": the shim says what is wrong when a chat starts.
  return { version, tooOld: version ? !versionAtLeast(version) : false }
}

export function claudeSessionMeta(config) {
  const append = [config?.systemPrompt, config?.appendPrompt].filter((part) => typeof part === 'string' && part.trim()).join('\n\n').trim()
  // Tools the user turned off (Customize › Tools): the shim passes them to claude as --disallowed-tools.
  const disallowedTools = [...new Set((config?.disabledTools ?? []).filter((name) => typeof name === 'string' && name.trim()))]
  if (!append && !disallowedTools.length) return null
  return { claudeCode: { ...(append ? { systemPrompt: { append } } : {}), ...(disallowedTools.length ? { disallowedTools } : {}) } }
}

const CLAUDE_ALIASES = new Set(['default', 'opus', 'sonnet', 'haiku', 'opusplan', 'best'])
/** Claude Code's model menu: its aliases (and the session's current model) up front, full model ids after them. */
export function claudeModelRows(rows) {
  const list = Array.isArray(rows) ? rows : []
  return list.map((row) => {
    const id = String(row?.id ?? '').toLowerCase().replace(/\[1m\]$/, '')
    return { ...row, section: row?.isDefault || CLAUDE_ALIASES.has(id) ? 'main' : 'overflow' }
  })
}

/** Context window: 1M for a [1m] model (Claude Code's own suffix), else 200k. */
export const claudeContextWindow = (model) => (/\[1m\]|-1m\b/i.test(String(model ?? '')) ? 1_000_000 : 200_000)

/** MCP servers Claude Code reads: user (~/.claude.json mcpServers), local (its projects[<folder>].mcpServers), project (.mcp.json). */
export function claudeMcpServers(env, cwd) {
  const state = readJsonFile(claudeStateFile(env), {}) ?? {}
  const out = []
  const seen = new Set()
  const add = (table, source) => {
    if (!isRecord(table)) return
    for (const [name, entry] of Object.entries(table)) {
      if (seen.has(name)) continue
      const server = normalizeMcpServer(name, entry, source)
      if (server) { seen.add(name); out.push(server) }
    }
  }
  if (typeof cwd === 'string' && cwd) {
    // Local scope (this folder only, private to the user) wins over project and user scope, as in Claude Code.
    add(state?.projects?.[path.resolve(cwd)]?.mcpServers, 'local')
    for (const dir of projectDirs(cwd, homeDir(env))) add(readJsonFile(path.join(dir, '.mcp.json'), {})?.mcpServers, 'project')
  }
  add(state?.mcpServers, 'user')
  return out
}

/** The files of one Claude Code session under projects/: <slug>/<id>.jsonl and its <id>/ folder (sub-agents, tool results). */
export function claudeSessionFiles(env, sessionId) {
  if (typeof sessionId !== 'string' || !SESSION_ID.test(sessionId)) return []
  const root = projectsDir(env)
  let dirs = []
  try { dirs = fs.readdirSync(root, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => path.join(root, entry.name)) } catch { return [] }
  const files = []
  for (const dir of dirs) {
    for (const file of [path.join(dir, `${sessionId}.jsonl`), path.join(dir, sessionId)]) if (fs.existsSync(file)) files.push(file)
  }
  return files
}

export const BUILTIN_TOOLS = [
  ['Agent', 'Launches a sub-agent.'],
  ['Bash', 'Runs a shell command.'],
  ['Edit', 'Edits a file.'],
  ['Glob', 'Finds files by pattern.'],
  ['Grep', 'Searches file contents.'],
  ['NotebookEdit', 'Edits a Jupyter notebook cell.'],
  ['Read', 'Reads a file.'],
  ['Skill', 'Runs a skill.'],
  ['TodoWrite', 'Updates the task list.'],
  ['WebFetch', 'Fetches a web page.'],
  ['WebSearch', 'Searches the web.'],
  ['Write', 'Writes a file.'],
]

const cleanStr = (value) => (typeof value === 'string' && value.trim() ? value.trim() : null)
/** The Claude tool a call is (the shim's _meta.claudeCode.toolName, else the title's first word). */
export function claudeToolName(call) {
  const meta = call?._meta?.claudeCode?.toolName ?? call?._meta?.toolName
  if (typeof meta === 'string' && meta.trim()) return meta.trim()
  const title = String(call?.title ?? '').trim()
  return /^([A-Z][A-Za-z]+)\b/.exec(title)?.[1] ?? ''
}

export default {
  id: 'claude-code',
  name: 'Claude Code',
  engine: 'claude-code',
  packageNames: ['@anthropic-ai/claude-code'],
  binaryNames: ['claude'],
  helpPattern: /Claude Code - starts an interactive session|claude \[options\] \[command\] \[prompt\]/i,
  // The shim in front of the real claude (agents/index.js agentProgram calls this with what the app found).
  // CODE_DESKTOP_CLAUDE_ACP_SHIM: another shim script (tests' fake ACP agent).
  program(base, env = {}) {
    if (!base?.binary) return base
    const shim = typeof env.CODE_DESKTOP_CLAUDE_ACP_SHIM === 'string' && env.CODE_DESKTOP_CLAUDE_ACP_SHIM ? env.CODE_DESKTOP_CLAUDE_ACP_SHIM : CLAUDE_ACP_SHIM
    return { ...base, agentBinary: base.binary, agentRunner: base.runner ?? '', binary: shim, runner: 'node' }
  },
  // Claude Code reads and writes files itself; elicitation lets the shim ask AskUserQuestion as a form.
  clientCapabilities: { fs: { readTextFile: false, writeTextFile: false }, terminal: false, elicitation: { form: {} } },
  stopSignal: 'SIGTERM',
  home: (env) => claudeConfigDir(env),
  agentPaths: (env) => [
    claudeConfigDir(env),
    claudeStateFile(env),
    // The native installer's versions and its own auto-update.
    path.join(homeDir(env), '.local', 'share', 'claude'),
  ],
  modeIds: { plan: 'plan', default: 'default' },
  contextWindow: (model) => claudeContextWindow(model),
  // Claude Code takes no temperature or max output tokens from here.
  modelParams: false,
  preferConfigModels: true,
  configFile: (env) => settingsFile(env),
  mcpConfigFile: (env) => claudeStateFile(env),
  presentModels: (rows) => claudeModelRows(rows),

  classify(call) {
    const name = claudeToolName(call)
    const args = isRecord(call?.rawInput) ? call.rawInput : {}
    if (name === 'Agent' || name === 'Task') return { type: 'subagent', prompt: cleanStr(args.prompt), label: cleanStr(args.description ?? args.subagent_type) }
    if (name === 'WebSearch') return { type: 'webSearch' }
    if (name === 'Read' || name === 'Glob' || name === 'Grep') return { type: 'read' }
    if (name === 'Edit' || name === 'Write' || name === 'MultiEdit' || name === 'NotebookEdit') return { type: 'edit' }
    if (name === 'Bash') return { type: 'execute', command: cleanStr(args.command) }
    return null
  },

  launch(ctx, config) {
    const dir = config?.threadDir
    if (dir) fs.mkdirSync(dir, { recursive: true })
    const { binary } = claudeProgram(ctx)
    const env = { PATH: claudeEnv(ctx).PATH }
    return { args: binary ? ['--claude', binary] : [], env }
  },

  sessionMeta(_ctx, config) {
    return claudeSessionMeta(config)
  },

  /** The shim returns Claude's own turn totals (input includes cache reads/writes) and cost on the prompt result. */
  turnUsage(result) {
    if (!result?.usage) return null
    const meta = result._meta?.claudeCode ?? {}
    return { usage: result.usage, costUsd: Number.isFinite(meta.costUsd) ? meta.costUsd : null, model: typeof meta.model === 'string' ? meta.model : null }
  },

  account(ctx) {
    const env = ctx.env ?? {}
    const { binary } = claudeProgram(ctx)
    if (!binary) return { kind: null, label: 'Claude account', method: null, perToken: false, hint: 'Install Claude Code (https://code.claude.com/docs/en/setup).' }
    const { version, tooOld } = claudeVersion(ctx)
    // version is kept in the log only: the hint stays one fixed sentence the app can translate.
    if (tooOld) ctx.log?.(`claude ${version} is older than ${CLAUDE_MIN_VERSION}`)
    const old = tooOld ? 'This Claude Code is too old. Run `claude update` in a terminal, then try again.' : null
    const gateway = anthropicEnvIn(env)
    const status = claudeAuthStatus(ctx)
    const expired = status.loginExpiresAt !== null && status.loginExpiresAt !== undefined && status.loginExpiresAt <= (ctx.now ?? Date.now)()
    if (status.loggedIn && status.authMethod === 'claude.ai' && !expired && !env.ANTHROPIC_API_KEY && !env.ANTHROPIC_AUTH_TOKEN) {
      return {
        kind: 'oauth', label: 'Claude account', method: 'claude-ai', perToken: false,
        email: status.email ?? null, plan: status.subscriptionType ?? null,
        detail: [status.orgName, env.ANTHROPIC_BASE_URL ? 'ANTHROPIC_BASE_URL is set' : null].filter(Boolean).join(' · ') || null,
        ...(old ? { hint: old } : {}),
      }
    }
    if (gateway.length || (status.loggedIn && status.authMethod !== 'claude.ai')) {
      const what = status.apiProvider && status.apiProvider !== 'firstParty' ? status.apiProvider : 'Anthropic API'
      return {
        kind: 'apiKey', label: what === 'Anthropic API' ? 'Anthropic API key' : what, method: status.authMethod ?? 'api-key', perToken: true,
        detail: gateway.length ? `From ${gateway.join(', ')}` : status.authMethod ? `Claude Code: ${status.authMethod}` : null,
        ...(old ? { hint: old } : {}),
      }
    }
    if (status.loggedIn === null) return { kind: null, label: 'Claude account', method: null, perToken: false, hint: old ?? 'Claude Code didn’t say whether it is signed in. Sign in with Claude.' }
    return { kind: null, label: 'Claude account', method: null, perToken: false, hint: old ?? (expired ? 'Your Claude sign-in has ended. Sign in with Claude again.' : 'Sign in with Claude.') }
  },

  login: { type: 'chatgpt', methodId: 'claude-ai' },

  /**
   * `claude auth login --claudeai` (Claude Code 2.1.322): it prints "If the browser didn't open, visit: <url>" and
   * finishes on its localhost callback (or a pasted code). The app opens the url; a no-op `open` keeps it to one tab.
   */
  startLogin(ctx, { onDone }) {
    const line = claudeCommand(ctx, ['auth', 'login', '--claudeai'])
    if (!line) return Promise.reject(new Error('Claude Code was not found.'))
    const spawnImpl = ctx.spawn ?? spawn
    return new Promise((resolve, reject) => {
      let child
      try { child = spawnImpl(line.command, line.args, { env: withoutBrowser(claudeEnv(ctx, { ...ctx.env, NO_COLOR: '1' })), stdio: ['pipe', 'pipe', 'pipe'] }) } catch (error) { reject(error); return }
      let output = ''
      let answered = false
      const stop = () => { try { if (child.exitCode === null && child.signalCode == null) child.kill('SIGTERM') } catch {} }
      const timer = setTimeout(() => { if (!answered) { answered = true; stop(); reject(new Error(`Claude Code showed no sign-in link within ${Math.round(LOGIN_URL_TIMEOUT_MS / 1000)} s.`)) } }, LOGIN_URL_TIMEOUT_MS)
      timer.unref?.()
      const read = (chunk) => {
        output += String(chunk)
        const url = /visit:\s*(https:\/\/\S+)/.exec(output)?.[1] ?? /(https:\/\/(?:claude\.ai|console\.anthropic\.com|platform\.claude\.com)\/\S+)/.exec(output)?.[1]
        if (!answered && url) {
          answered = true
          clearTimeout(timer)
          resolve({ url: url.replace(/[).,]+$/, ''), cancel: stop, submit: (code) => child.stdin?.write(`${code}\n`) })
        }
      }
      child.stdout?.on('data', read)
      child.stderr?.on('data', read)
      child.on('error', (error) => { if (!answered) { answered = true; clearTimeout(timer); reject(error) } })
      child.on('exit', (code) => {
        forgetClaudeStatus()
        if (!answered) { answered = true; clearTimeout(timer); reject(new Error(`claude auth login stopped (${code ?? 'no code'})${output.trim() ? `: ${output.trim().slice(-300)}` : ''}`)); return }
        onDone(code === 0, code === 0 ? null : 'Sign-in did not complete.')
      })
    })
  },

  logout(ctx) {
    const line = claudeCommand(ctx, ['auth', 'logout'])
    forgetClaudeStatus()
    if (!line) return Promise.resolve(true)
    const exec = ctx.execFile ?? execFile
    return new Promise((resolve, reject) => {
      exec(line.command, line.args, { timeout: 15000, env: claudeEnv(ctx, { ...ctx.env, NO_COLOR: '1' }) }, (error, _stdout, stderr) => {
        forgetClaudeStatus()
        if (error) reject(new Error(`claude auth logout failed: ${String(stderr || error.message || error).trim().slice(-300)}`))
        else resolve(true)
      })
    })
  },

  /** Deleting a thread deletes Claude Code's own copy: projects/<slug>/<id>.jsonl and its <id>/ folder. */
  async deleteSession(ctx, sessionId) {
    const files = claudeSessionFiles(ctx.env, sessionId)
    for (const file of files) fs.rmSync(file, { recursive: true, force: true })
    return files.length > 0
  },

  mcpServers(ctx, cwd) {
    return claudeMcpServers(ctx.env, cwd)
  },

  skillRoots(ctx, cwd) {
    const roots = []
    if (cwd) for (const dir of projectDirs(cwd, homeDir(ctx.env))) roots.push({ path: path.join(dir, '.claude', 'skills'), scope: 'repo' })
    roots.push({ path: path.join(claudeConfigDir(ctx.env), 'skills'), scope: 'user' })
    return roots
  },

  skills(ctx, cwd) {
    return scanSkills(this.skillRoots(ctx, cwd))
  },

  builtinTools: () => BUILTIN_TOOLS.map(([name, description]) => ({ name, description })),

  // Claude Code's model aliases, for a model/list nobody could open a session for (signed out, shim missing).
  fallbackModels: () => [
    { id: 'default', name: 'Default (recommended)' },
    { id: 'opus', name: 'Opus' },
    { id: 'sonnet', name: 'Sonnet' },
    { id: 'haiku', name: 'Haiku' },
  ],
}
