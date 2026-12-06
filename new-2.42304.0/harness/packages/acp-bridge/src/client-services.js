/**
 * The ACP client capabilities the bridge offers an agent: fs/read_text_file,
 * fs/write_text_file and terminal/*. Agents that use them (Gemini CLI and Qwen
 * Code write files through fs; Kimi Code reads/writes through fs and runs Bash
 * through terminal) get OpenClaude Desktop's rules applied here, at the boundary:
 *
 *   fs/write_text_file   only inside the thread's writable roots unless the mode
 *                        is Bypass (a read-only mode refuses every write); the
 *                        previous text is kept for the turn diff
 *   terminal/create      the command runs in the thread's sandbox profile
 *                        (sandbox.js), its output streams to the command card
 *                        (item/commandExecution/outputDelta) and the background
 *                        terminals list (thread/backgroundTerminals/*)
 */

import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { StringDecoder } from 'node:string_decoder'
import { RpcError, INVALID_PARAMS } from './transport.js'
import { insideRoots, isReadOnlyMode, realPath } from './permissions.js'
import { wrapLaunch } from './sandbox.js'
import { killTree, platformSpawn, windowsShell } from './win-process.js'

const OUTPUT_LIMIT = 1024 * 1024

/** Truncate `text` from the end to at most `maxBytes` UTF-8 bytes without splitting a multi-byte character. */
function truncateTailUtf8(text, maxBytes) {
  const buf = Buffer.from(text, 'utf8')
  if (buf.length <= maxBytes) return text
  let start = buf.length - maxBytes
  while (start < buf.length && (buf[start] & 0xc0) === 0x80) start++
  return buf.subarray(start).toString('utf8')
}

/** Consume one approved path entry (Map count or legacy Set). */
function consumeApprovedPath(thread, target) {
  const approved = thread?.approvedPaths
  if (!approved) return false
  if (approved instanceof Map) {
    const count = approved.get(target) ?? 0
    if (count <= 0) return false
    if (count === 1) approved.delete(target)
    else approved.set(target, count - 1)
    return true
  }
  if (typeof approved.has === 'function' && approved.has(target)) {
    approved.delete?.(target)
    return true
  }
  return false
}

const groupAlive = (pid) => {
  if (!Number.isInteger(pid) || pid <= 0) return false
  try { process.kill(-pid, 0); return true } catch (error) { return error?.code === 'EPERM' }
}

/** ENOENT as the agents expect it (ACP resource-not-found, -32002). */
const notFound = (file) => new RpcError(-32002, `Resource not found: ${file}`, { uri: file, code: 'ENOENT' })

export class ClientServices {
  /**
   * @param {{ thread: () => { cwd: string, permission: object } | null, onOutput?: (terminalId: string, chunk: string) => void, onTerminal?: () => void, profileFile: string, agentPaths?: string[] }} options
   */
  constructor(options) {
    this.options = options
    this.terminals = new Map()
    this.reaping = new Map() // pid → { timer }
    this.seq = 0
  }

  roots() {
    const thread = this.options.thread()
    return [thread?.cwd, ...(thread?.permission?.writableRoots ?? [])].filter(Boolean)
  }

  async readTextFile({ path: file, line, limit }) {
    if (typeof file !== 'string' || !path.isAbsolute(file)) throw new RpcError(INVALID_PARAMS, 'path must be absolute')
    let text
    try { text = await fs.promises.readFile(file, 'utf8') } catch (error) {
      // Gemini CLI cannot read an ACP error object (its normalizer expects an Error): a missing
      // file reads as empty there, which its write_file treats as a new file.
      if (error?.code === 'ENOENT' && (this.options.missingAsEmpty === true || (typeof this.options.missingAsEmpty === 'function' && this.options.missingAsEmpty(file)))) return { content: '' }
      if (error?.code === 'ENOENT') throw notFound(file)
      throw new RpcError(-32603, error?.message ?? String(error))
    }
    if (Number.isInteger(line) || Number.isInteger(limit)) {
      const lines = text.split('\n')
      const start = Math.max(0, (Number.isInteger(line) ? line : 1) - 1)
      text = lines.slice(start, Number.isInteger(limit) ? start + limit : undefined).join('\n')
    }
    return { content: text }
  }

  async writeTextFile({ path: file, content }) {
    if (typeof file !== 'string' || !path.isAbsolute(file)) throw new RpcError(INVALID_PARAMS, 'path must be absolute')
    const thread = this.options.thread()
    const mode = thread?.permission?.mode ?? 'auto'
    // The agent's own files (its plan files, notes) are always its to write, as its sandbox allows.
    const own = insideRoots([file], [...(this.options.agentPaths ?? []), ...(this.options.ownPaths?.() ?? [])])
    if (isReadOnlyMode(mode) && !own) throw new RpcError(-32603, `Writing ${file} is not allowed in ${mode === 'plan' ? 'Plan' : 'read-only'} mode.`)
    if (mode !== 'bypass' && !own && !insideRoots([file], this.roots()) && !consumeApprovedPath(thread, realPath(file))) {
      throw new RpcError(-32603, `OpenClaude Desktop only allows writes inside the session's folders (${this.roots().join(', ')}).`)
    }
    await fs.promises.mkdir(path.dirname(file), { recursive: true })
    await fs.promises.writeFile(file, String(content ?? ''))
    return null
  }

  async terminal(method, params) {
    switch (method) {
      case 'terminal/create': return this.create(params)
      case 'terminal/output': {
        const term = this.get(params.terminalId)
        return { output: term.output, truncated: term.truncated, ...(term.exit ? { exitStatus: term.exit } : {}) }
      }
      case 'terminal/wait_for_exit': {
        const term = this.get(params.terminalId)
        return term.exit ?? (await term.done)
      }
      case 'terminal/kill': {
        const term = this.get(params.terminalId)
        this.kill(term)
        return null
      }
      case 'terminal/release': {
        const term = this.terminals.get(params.terminalId)
        if (term) {
          this.kill(term)
          if (term.profileFile) { try { fs.rmSync(term.profileFile, { force: true }) } catch {} }
          this.terminals.delete(params.terminalId)
          this.options.onRelease?.(params.terminalId)
          this.options.onTerminal?.()
        }
        return null
      }
      default:
        throw new RpcError(-32601, `${method} is not supported.`)
    }
  }

  get(id) {
    const term = this.terminals.get(id)
    if (!term) throw new RpcError(INVALID_PARAMS, `Unknown terminal ${id}`)
    return term
  }

  create({ command, args = [], env = [], cwd, outputByteLimit }) {
    if (typeof command !== 'string' || !command) throw new RpcError(INVALID_PARAMS, 'command is required')
    const thread = this.options.thread()
    const workdir = typeof cwd === 'string' && cwd ? cwd : thread?.cwd ?? process.cwd()
    const extraEnv = Object.fromEntries((Array.isArray(env) ? env : []).filter((entry) => entry?.name).map((entry) => [entry.name, String(entry.value ?? '')]))
    // A bare command line (no args) runs through the shell, as agents send it: bash on macOS, PowerShell on Windows
    // (win-process.js windowsShell: the shell DeepSeek's own pwsh tool runs commands in there, and it understands the
    // common ls / cat / rm / cp spellings an agent writes, which cmd.exe does not).
    const platform = this.options.platform ?? process.platform
    const shell = platform === 'win32' && !args.length ? windowsShell(command) : null
    let file = shell ? shell.command : args.length ? command : '/bin/bash'
    let argv = shell ? shell.args : args.length ? args : ['-lc', command]
    const id = `term-${process.pid}-${++this.seq}`
    const mode = thread?.permission?.mode ?? 'auto'
    const profile = mode === 'bypass' ? 'none' : isReadOnlyMode(mode) ? 'read-only' : 'workspace-write'
    const profilePath = path.join(path.dirname(this.options.profileFile), `${id}.sb`)
    const extras = this.options.sandboxExtras?.() ?? {}
    const wrapped = wrapLaunch({ command: file, args: argv }, {
      profile,
      writable: this.roots(),
      agentPaths: this.options.agentPaths ?? [],
      profileFile: profilePath,
      ...extras,
    })
    file = wrapped.command
    argv = wrapped.args
    const createdProfile = fs.existsSync(profilePath) ? profilePath : null
    // OpenClaude Desktop's launch variables (its tools channel secret among them) never reach the agent's commands.
    const baseEnv = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('CODE_DESKTOP_') && key !== 'ELECTRON_RUN_AS_NODE'))
    // Windows: no process group (taskkill /T stops the tree), no console window, a .cmd program through cmd.exe.
    const launch = platformSpawn(file, argv, { cwd: workdir, env: { ...baseEnv, ...extraEnv }, stdio: ['ignore', 'pipe', 'pipe'], ...(platform === 'win32' ? {} : { detached: true }) }, { platform })
    const child = spawn(launch.command, launch.args, launch.options)
    const limit = Number.isInteger(outputByteLimit) && outputByteLimit > 0 ? outputByteLimit : OUTPUT_LIMIT
    const term = { id, command: args.length ? [command, ...args].join(' ') : command, cwd: workdir, child, output: '', truncated: false, exit: null, startedAtMs: Date.now(), pid: child.pid, profileFile: createdProfile, killTimer: null }
    const appendOutput = (text) => {
      if (!text) return
      term.output += text
      if (Buffer.byteLength(term.output, 'utf8') > limit) {
        term.output = truncateTailUtf8(term.output, limit)
        term.truncated = true
      }
      this.options.onOutput?.(id, text)
    }
    const stdoutDecoder = new StringDecoder('utf8')
    const stderrDecoder = new StringDecoder('utf8')
    let stdoutEnded = false
    let stderrEnded = false
    child.stdout.on('data', (chunk) => appendOutput(stdoutDecoder.write(chunk)))
    child.stderr.on('data', (chunk) => appendOutput(stderrDecoder.write(chunk)))
    child.stdout.on('end', () => { stdoutEnded = true; appendOutput(stdoutDecoder.end()) })
    child.stderr.on('end', () => { stderrEnded = true; appendOutput(stderrDecoder.end()) })
    term.done = new Promise((resolve) => {
      let exitCode = null
      let exitSignal = null
      let exited = false
      let settleTimer = null
      const finish = (code, signal) => {
        if (term.exit) return
        clearTimeout(settleTimer)
        settleTimer = null
        if (term.profileFile) { try { fs.rmSync(term.profileFile, { force: true }) } catch {} term.profileFile = null }
        term.exit = { exitCode: Number.isInteger(code) ? code : null, signal: signal ?? null }
        resolve(term.exit)
        this.options.onTerminal?.()
      }
      child.on('exit', (code, signal) => {
        exited = true
        exitCode = code
        exitSignal = signal
        if (stdoutEnded && stderrEnded) { finish(code, signal); return }
        // Wait briefly for buffered stdout/stderr to drain ('close'), without hanging if a detached grandchild inherits pipes.
        settleTimer = setTimeout(() => finish(exitCode, exitSignal), 50)
        settleTimer.unref?.()
      })
      child.on('close', (code, signal) => finish(exited ? exitCode : code, exited ? exitSignal : signal))
      child.on('error', (error) => { appendOutput(`\n${error.message}`); finish(127, null) })
    })
    this.terminals.set(id, term)
    this.options.onTerminal?.()
    return { terminalId: id }
  }

  kill(term, { graceMs = 2000 } = {}) {
    const pid = term?.child?.pid
    if (!pid) return
    if ((this.options.platform ?? process.platform) === 'win32') {
      if (!term.exit) killTree(pid, 'SIGKILL', { platform: 'win32' })
      return
    }
    let signaled = false
    try {
      process.kill(-pid, 'SIGTERM')
      signaled = true
    } catch (error) {
      if (error?.code !== 'ESRCH') {
        try { term.child.kill('SIGTERM'); signaled = true } catch {}
      }
    }
    if (!signaled && term.exit) return
    clearTimeout(term.killTimer)
    const prev = this.reaping.get(pid)
    if (prev) clearTimeout(prev.timer)
    const timer = setTimeout(() => {
      term.killTimer = null
      this.reaping.delete(pid)
      try { process.kill(-pid, 'SIGKILL') } catch {}
      if (!term.exit) { try { term.child.kill('SIGKILL') } catch {} }
    }, graceMs)
    timer.unref?.()
    term.killTimer = timer
    this.reaping.set(pid, { timer })
  }

  /** Running terminals, for thread/backgroundTerminals/list. */
  running() {
    return [...this.terminals.values()].filter((term) => !term.exit)
  }

  async killAll(graceMs = 500) {
    if ((this.options.platform ?? process.platform) === 'win32') {
      for (const term of this.terminals.values()) {
        if (term.profileFile) { try { fs.rmSync(term.profileFile, { force: true }) } catch {} term.profileFile = null }
        this.kill(term)
      }
      return
    }
    const pids = new Set()
    for (const term of this.terminals.values()) {
      if (term.profileFile) { try { fs.rmSync(term.profileFile, { force: true }) } catch {} term.profileFile = null }
      if (term.child?.pid) pids.add(term.child.pid)
      this.kill(term, { graceMs: Math.max(graceMs, 2000) })
    }
    for (const pid of this.reaping.keys()) pids.add(pid)
    if (!pids.size) return
    const deadline = Date.now() + Math.max(0, graceMs)
    while (Date.now() < deadline) {
      let anyAlive = false
      for (const pid of pids) if (groupAlive(pid)) { anyAlive = true; break }
      if (!anyAlive) break
      await new Promise((resolve) => setTimeout(resolve, 25))
    }
    for (const pid of pids) {
      const tracked = this.reaping.get(pid)
      if (tracked) { clearTimeout(tracked.timer); this.reaping.delete(pid) }
      if (groupAlive(pid)) {
        try { process.kill(-pid, 'SIGKILL') } catch {}
      }
    }
    for (const term of this.terminals.values()) {
      clearTimeout(term.killTimer)
      term.killTimer = null
      if (!term.exit) { try { term.child.kill('SIGKILL') } catch {} }
    }
  }
}
