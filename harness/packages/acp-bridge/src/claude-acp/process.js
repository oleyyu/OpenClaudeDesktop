/**
 * One headless `claude` process (stream-json both ways) and its stdio control protocol, as the official Agent SDK
 * drives it (verified against Claude Code 2.1.322):
 *
 *   claude -p --input-format stream-json --output-format stream-json --verbose --include-partial-messages
 *          --permission-prompt-tool stdio [--session-id <uuid> | --resume <uuid>] [--model ..] [--effort ..]
 *          [--permission-mode ..] [--append-system-prompt ..] [--mcp-config <json>] [--add-dir ..] [--settings <json>]
 *
 * Shim → claude:  {type:'user', message:{role:'user', content:[…]}, parent_tool_use_id:null, session_id:''}
 *                 {type:'control_request', request_id, request:{subtype:'initialize' | 'interrupt' | 'set_model' |
 *                   'set_permission_mode' | 'apply_flag_settings' | 'get_settings' | 'get_context_usage' | …}}
 *                 {type:'control_response', response:{subtype:'success', request_id, response:{behavior …}}}
 * claude → shim:  system (init, status, permission_denied, …), stream_event (raw API deltas), assistant, user
 *                 (tool results), result, rate_limit_event, control_response, and control_request can_use_tool
 *                 (only with --permission-prompt-tool stdio; without it, "--permission-prompts host" alone denies).
 */

import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { EventEmitter } from 'node:events'
import readline from 'node:readline'
import { killTree, platformSpawn } from '../win-process.js'

const STDERR_KEEP = 8 * 1024

export class ClaudeProcess extends EventEmitter {
  /**
   * @param {{ claude: string, args: string[], cwd: string, env: Record<string, string>, log?: (line: string) => void, onControlRequest?: (request: object, requestId: string) => Promise<object> }} options
   */
  constructor(options) {
    super()
    this.options = options
    this.log = options.log ?? (() => {})
    this.pending = new Map()
    this.stderr = ''
    this.exited = false
    this.exitInfo = null
    this.exit = new Promise((resolve) => { this.resolveExit = resolve })
    this.child = null
  }

  start() {
    const { claude, args, cwd, env } = this.options
    const platform = this.options.platform ?? process.platform
    const launch = platformSpawn(claude, args, { cwd, env, stdio: ['pipe', 'pipe', 'pipe'], ...(platform === 'win32' ? {} : { detached: true }) }, { platform })
    const child = spawn(launch.command, launch.args, launch.options)
    this.child = child
    child.on('error', (error) => { this.stderr += `\n${error?.message ?? error}`; this.onExit(null, null, error) })
    child.on('exit', (code, signal) => this.onExit(code, signal))
    child.stdin.on('error', () => {})
    child.stderr.on('data', (chunk) => { this.stderr = (this.stderr + String(chunk)).slice(-STDERR_KEEP) })
    const reader = readline.createInterface({ input: child.stdout, crlfDelay: Infinity })
    reader.on('line', (line) => this.receive(line))
    return this
  }

  stderrTail(max = 800) {
    const text = this.stderr.trim()
    return text ? text.slice(-max) : ''
  }

  onExit(code, signal, error) {
    if (this.exited) return
    this.exited = true
    this.exitInfo = { code, signal, error }
    for (const [id, entry] of this.pending) {
      this.pending.delete(id)
      clearTimeout(entry.timer)
      entry.reject(new Error(`Claude Code exited (${code ?? signal ?? error?.message ?? 'unknown'}).${this.stderrTail() ? ` ${this.stderrTail()}` : ''}`))
    }
    this.resolveExit(this.exitInfo)
    this.emit('exit', this.exitInfo)
  }

  receive(line) {
    if (!line.trim()) return
    let message
    try { message = JSON.parse(line) } catch { this.log(`claude: non-JSON line: ${line.slice(0, 200)}`); return }
    if (!message || typeof message !== 'object') return
    if (message.type === 'control_response') {
      const response = message.response ?? {}
      const entry = this.pending.get(response.request_id)
      if (!entry) return
      this.pending.delete(response.request_id)
      clearTimeout(entry.timer)
      if (response.subtype === 'error') {
        const error = new Error(response.error ?? 'Control request failed.')
        error.code = response.error_code
        entry.reject(error)
      } else entry.resolve(response.response ?? {})
      return
    }
    if (message.type === 'control_request') {
      void this.answerControl(message)
      return
    }
    if (message.type === 'control_cancel_request') {
      this.emit('control-cancel', message.request_id)
      return
    }
    this.emit('message', message)
  }

  async answerControl(message) {
    const id = message.request_id
    try {
      if (!this.options.onControlRequest) throw new Error(`Unsupported control request: ${message.request?.subtype}`)
      const response = await this.options.onControlRequest(message.request ?? {}, id)
      this.write({ type: 'control_response', response: { subtype: 'success', request_id: id, response: response ?? {} } })
    } catch (error) {
      this.write({ type: 'control_response', response: { subtype: 'error', request_id: id, error: error?.message ?? String(error) } })
    }
  }

  write(message) {
    if (this.exited || !this.child) return false
    try {
      this.child.stdin.write(JSON.stringify(message) + '\n')
      return true
    } catch (error) {
      this.log(`claude: write failed: ${error?.message ?? error}`)
      return false
    }
  }

  /** A control request to claude; resolves with its `response` object. */
  control(request, timeoutMs = 30000) {
    if (this.exited) return Promise.reject(new Error(`Claude Code is not running.${this.stderrTail() ? ` ${this.stderrTail()}` : ''}`))
    const id = randomUUID()
    return new Promise((resolve, reject) => {
      const entry = { resolve, reject, timer: null }
      if (timeoutMs > 0) {
        entry.timer = setTimeout(() => {
          this.pending.delete(id)
          reject(new Error(`Claude Code did not answer ${request.subtype} within ${Math.round(timeoutMs / 1000)} s.`))
        }, timeoutMs)
        entry.timer.unref?.()
      }
      this.pending.set(id, entry)
      this.write({ type: 'control_request', request_id: id, request })
    })
  }

  /** A user message (content blocks in Anthropic Messages format). */
  sendUser(content) {
    return this.write({ type: 'user', session_id: '', parent_tool_use_id: null, message: { role: 'user', content } })
  }

  async stop(graceMs = 3000) {
    if (!this.child || this.exited) return
    try { this.child.stdin.end() } catch {}
    if ((this.options.platform ?? process.platform) === 'win32') {
      const hard = setTimeout(() => { killTree(this.child.pid, 'SIGKILL', { platform: 'win32' }) }, 500)
      const fallback = setTimeout(() => { try { this.child.kill('SIGKILL') } catch {} }, graceMs)
      await this.exit
      clearTimeout(hard)
      clearTimeout(fallback)
      return
    }
    const signal = (name) => { try { process.kill(-this.child.pid, name) } catch { try { this.child.kill(name) } catch {} } }
    const soft = setTimeout(() => signal('SIGTERM'), 500)
    const hard = setTimeout(() => signal('SIGKILL'), graceMs)
    await this.exit
    clearTimeout(soft)
    clearTimeout(hard)
  }
}

/**
 * The claude argument list for one session process.
 * @param {{ sessionId: string, resume: boolean, model?: string|null, effort?: string|null, permissionMode?: string|null, systemPrompt?: string|null, appendSystemPrompt?: string|null, mcpConfig?: object|null, addDirs?: string[], allowBypass?: boolean, thinkingSummaries?: boolean, disallowedTools?: string[], extraArgs?: string[] }} opts
 */
export function claudeArgs(opts) {
  const args = ['-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose', '--include-partial-messages', '--permission-prompt-tool', 'stdio']
  args.push(opts.resume ? '--resume' : '--session-id', opts.sessionId)
  if (opts.model) args.push('--model', opts.model)
  if (opts.effort) args.push('--effort', opts.effort)
  if (opts.permissionMode && opts.permissionMode !== 'default') args.push('--permission-mode', opts.permissionMode)
  if (opts.allowBypass) args.push('--allow-dangerously-skip-permissions')
  if (opts.systemPrompt) args.push('--system-prompt', opts.systemPrompt)
  if (opts.appendSystemPrompt) args.push('--append-system-prompt', opts.appendSystemPrompt)
  // Thinking arrives empty (signature only) unless summaries are asked for: the showThinkingSummaries setting.
  if (opts.thinkingSummaries !== false) args.push('--settings', JSON.stringify({ showThinkingSummaries: true }))
  // Variadic options last-but-one each, every one followed by another --option (commander stops there).
  if (opts.disallowedTools?.length) args.push('--disallowed-tools', opts.disallowedTools.join(','))
  if (opts.addDirs?.length) args.push('--add-dir', ...opts.addDirs)
  if (opts.mcpConfig && Object.keys(opts.mcpConfig.mcpServers ?? {}).length) args.push('--mcp-config', JSON.stringify(opts.mcpConfig))
  if (opts.extraArgs?.length) args.push(...opts.extraArgs)
  return args
}

/** ACP McpServer[] → Claude Code's --mcp-config {mcpServers: {name: …}}. */
export function mcpConfigFromAcp(servers) {
  const mcpServers = {}
  for (const server of Array.isArray(servers) ? servers : []) {
    if (!server || typeof server.name !== 'string' || !server.name) continue
    const pairs = (list) => Object.fromEntries((Array.isArray(list) ? list : []).filter((entry) => entry && typeof entry.name === 'string').map((entry) => [entry.name, String(entry.value ?? '')]))
    if (server.type === 'http' || server.type === 'sse') {
      mcpServers[server.name] = { type: server.type, url: server.url, ...(server.headers?.length ? { headers: pairs(server.headers) } : {}) }
    } else if (typeof server.command === 'string') {
      mcpServers[server.name] = { type: 'stdio', command: server.command, args: Array.isArray(server.args) ? server.args.map(String) : [], ...(server.env?.length ? { env: pairs(server.env) } : {}) }
    }
  }
  return { mcpServers }
}
