/**
 * An ACP agent (JSON-RPC 2.0 over stdio, https://agentclientprotocol.com) in front of the official Claude Code CLI.
 * One long-lived `claude -p --input-format stream-json` process per session (process.js); ACP session id == Claude
 * session id (--session-id for a new one, --resume afterwards).
 *
 * Client → shim
 *   initialize                 agentInfo {name: 'Claude Code', version}, loadSession, sessionCapabilities
 *                              {list, resume, close, load, additionalDirectories}, promptCapabilities {image,
 *                              embeddedContext}, authMethods [{id: 'claude-ai'}]
 *   authenticate               `claude auth login --claudeai` (url sent as _claude/auth_url while it waits)
 *   session/new|resume|load    {cwd, mcpServers, additionalDirectories?, _meta.claudeCode {systemPrompt: {append} |
 *                              string, model, effort, permissionMode, disallowedTools}} → {sessionId, modes,
 *                              configOptions [model (category model), effort (category thought_level)]};
 *                              load replays the transcript as session/update before answering
 *   session/prompt             → {stopReason, usage, _meta.claudeCode {costUsd, durationMs, numTurns, model, …}}
 *   session/cancel             control interrupt (process killed if the turn doesn't end within 8 s)
 *   session/set_mode           control set_permission_mode (+ current_mode_update)
 *   session/set_config_option  model: control set_model; effort: control apply_flag_settings {effortLevel}
 *   session/list, session/close
 *   _claude/auth_status        `claude auth status --json`
 * Shim → client
 *   session/update             agent_message_chunk, agent_thought_chunk, tool_call, tool_call_update, plan,
 *                              user_message_chunk (replay), available_commands_update, current_mode_update,
 *                              usage_update {used, size, cost}
 *   session/request_permission for Claude's can_use_tool (allow_always / allow_once / reject_once; ExitPlanMode:
 *                              acceptEdits / default / plan)
 *   elicitation/create         AskUserQuestion as a form (when the client declares elicitation.form)
 *   _claude/rate_limit         Claude's rate_limit_event {sessionId, rateLimitInfo}
 */

import { execFile, execFileSync, spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { LineTransport, RpcError, INVALID_PARAMS, SERVER_ERROR } from '../transport.js'
import { ClaudeProcess, claudeArgs, mcpConfigFromAcp } from './process.js'
import { toolCallFields, planEntries, resultUpdate } from './tools.js'
import { findSessionFile, listSessions, replayUpdates } from './history.js'
import { anthropicEnvKeys } from './env.js'

export const ACP_PROTOCOL_VERSION = 1
const AUTH_REQUIRED = -32000
const NOT_FOUND = -32002
const CANCEL_GRACE_MS = 8000
const LIST_PAGE = 100
const DEFAULT_EFFORTS = ['low', 'medium', 'high', 'xhigh', 'max']

const MODE_INFO = {
  default: { name: 'Default', description: 'Asks before edits and commands' },
  acceptEdits: { name: 'Accept edits', description: 'Edits files without asking' },
  plan: { name: 'Plan', description: 'Plans without changing anything' },
  auto: { name: 'Auto', description: 'A classifier approves safe actions' },
  dontAsk: { name: 'Don’t ask', description: 'Denies anything not already allowed' },
  bypassPermissions: { name: 'Bypass permissions', description: 'Skips every permission check' },
}

const isRecord = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value)
const str = (value) => (typeof value === 'string' && value.trim() ? value.trim() : null)

/** _meta of session/new|resume|load → the shim's per-session launch options. */
export function sessionOptions(meta) {
  const own = isRecord(meta?.claudeCode) ? meta.claudeCode : {}
  const prompt = own.systemPrompt ?? meta?.systemPrompt
  let systemPrompt = null
  let appendSystemPrompt = null
  if (typeof prompt === 'string' && prompt.trim()) systemPrompt = prompt
  else if (isRecord(prompt) && str(prompt.append)) appendSystemPrompt = prompt.append
  return {
    systemPrompt,
    appendSystemPrompt,
    model: str(own.model),
    effort: str(own.effort),
    permissionMode: str(own.permissionMode),
    disallowedTools: Array.isArray(own.disallowedTools) ? own.disallowedTools.filter((name) => typeof name === 'string' && name) : [],
  }
}

/** ACP prompt content blocks → Anthropic user-message content. */
export function claudeContent(blocks) {
  const out = []
  for (const block of Array.isArray(blocks) ? blocks : []) {
    if (!block) continue
    if (block.type === 'text' && typeof block.text === 'string') out.push({ type: 'text', text: block.text })
    else if (block.type === 'image' && block.data) out.push({ type: 'image', source: { type: 'base64', media_type: block.mimeType || 'image/png', data: block.data } })
    else if (block.type === 'image' && block.uri) out.push({ type: 'text', text: block.uri })
    else if (block.type === 'resource' && block.resource) {
      const res = block.resource
      if (typeof res.text === 'string') out.push({ type: 'text', text: `<context ref="${res.uri ?? ''}">\n${res.text}\n</context>` })
      else if (typeof res.blob === 'string' && /^image\//.test(res.mimeType ?? '')) out.push({ type: 'image', source: { type: 'base64', media_type: res.mimeType, data: res.blob } })
    } else if (block.type === 'resource_link' && typeof block.uri === 'string') {
      let ref = block.uri
      if (ref.startsWith('file://')) { try { ref = fileURLToPath(ref) } catch {} }
      out.push({ type: 'text', text: ref.startsWith('/') ? `@${ref}` : ref })
    }
  }
  return out
}

/** Claude's result usage → ACP Usage. */
export function acpUsage(usage) {
  if (!isRecord(usage)) return null
  const n = (value) => (Number.isFinite(value) ? value : 0)
  const cachedRead = n(usage.cache_read_input_tokens)
  const cachedWrite = n(usage.cache_creation_input_tokens)
  const input = n(usage.input_tokens) + cachedRead + cachedWrite
  const output = n(usage.output_tokens)
  return { inputTokens: input, outputTokens: output, totalTokens: input + output, thoughtTokens: n(usage.output_tokens_details?.thinking_tokens), cachedReadTokens: cachedRead, cachedWriteTokens: cachedWrite }
}

export class ClaudeAcpAgent {
  /**
   * @param {{ claude: string, env: Record<string, string>, input: NodeJS.ReadableStream, output: NodeJS.WritableStream, log?: (line: string) => void, allowBypass?: boolean, cancelGraceMs?: number }} options
   */
  constructor(options) {
    this.claude = options.claude
    this.env = options.env
    this.log = options.log ?? (() => {})
    this.allowBypass = options.allowBypass === true
    this.cancelGraceMs = options.cancelGraceMs ?? CANCEL_GRACE_MS
    this.sessions = new Map()
    this.clientCapabilities = {}
    this.models = null
    this.version = null
    this.transport = new LineTransport(options.input, options.output, {
      jsonrpc: true,
      name: 'claude-acp',
      log: this.log,
      onRequest: (method, params) => this.onRequest(method, params),
      onNotification: (method, params) => this.onNotification(method, params),
      onClose: () => { void this.shutdown() },
    })
  }

  start() {
    this.transport.start()
    return this
  }

  async shutdown() {
    await Promise.allSettled([...this.sessions.values()].map((session) => session.proc?.stop()))
    this.sessions.clear()
    this.onShutdown?.()
  }

  notify(sessionId, update) {
    this.transport.notify('session/update', { sessionId, update })
  }

  // ---------------------------------------------------------------- dispatch

  async onRequest(method, params) {
    switch (method) {
      case 'initialize': return this.initialize(params)
      case 'authenticate': return this.authenticate(params)
      case 'session/new': return this.openSession(params, { kind: 'new' })
      case 'session/resume': return this.openSession(params, { kind: 'resume' })
      case 'session/load': return this.openSession(params, { kind: 'load' })
      case 'session/prompt': return this.prompt(params)
      case 'session/set_mode': return this.setMode(params)
      case 'session/set_config_option': return this.setConfigOption(params)
      case 'session/set_model': return this.setConfigOption({ sessionId: params?.sessionId, configId: 'model', value: params?.modelId })
      case 'session/list': return this.list(params)
      case 'session/close': return this.close(params)
      case 'session/cancel': this.cancel(params); return {}
      case '_claude/auth_status': return this.authStatus()
      default: throw new RpcError(-32601, `${method} is not supported by the Claude Code ACP shim.`)
    }
  }

  onNotification(method, params) {
    if (method === 'session/cancel') this.cancel(params)
  }

  // ---------------------------------------------------------------- initialize / auth

  claudeVersion() {
    if (this.version !== null) return this.version
    try {
      const text = execFileSync(this.claude, ['--version'], { env: this.env, encoding: 'utf8', timeout: 15000, stdio: ['ignore', 'pipe', 'ignore'] })
      this.version = /(\d+\.\d+\.\d+[^\s]*)/.exec(text)?.[1] ?? text.trim().split('\n')[0]
    } catch {
      this.version = ''
    }
    return this.version
  }

  initialize(params) {
    this.clientCapabilities = isRecord(params?.clientCapabilities) ? params.clientCapabilities : {}
    return {
      protocolVersion: ACP_PROTOCOL_VERSION,
      agentInfo: { name: 'Claude Code', title: 'Claude Code', version: this.claudeVersion() },
      agentCapabilities: {
        loadSession: true,
        promptCapabilities: { image: true, audio: false, embeddedContext: true },
        mcpCapabilities: { http: true, sse: true },
        sessionCapabilities: { list: {}, resume: {}, close: {}, load: {}, additionalDirectories: {} },
      },
      authMethods: [{ id: 'claude-ai', name: 'Sign in with Claude', description: 'Your Claude Pro, Max, Team or Enterprise account (claude auth login --claudeai).' }],
      _meta: { claudeCode: { claudePath: this.claude, anthropicEnv: anthropicEnvKeys(this.env) } },
    }
  }

  authStatus() {
    return new Promise((resolve) => {
      execFile(this.claude, ['auth', 'status', '--json'], { env: this.env, timeout: 15000 }, (error, stdout) => {
        try { resolve(JSON.parse(String(stdout))) } catch { resolve({ loggedIn: null, error: error?.message ?? 'no JSON' }) }
      })
    })
  }

  authenticate(params) {
    if (params?.methodId !== 'claude-ai') throw new RpcError(INVALID_PARAMS, `Unknown auth method ${params?.methodId}.`)
    return new Promise((resolve, reject) => {
      const child = spawn(this.claude, ['auth', 'login', '--claudeai'], { env: this.env, stdio: ['ignore', 'pipe', 'pipe'] })
      let output = ''
      let sent = false
      const read = (chunk) => {
        output = (output + String(chunk)).slice(-8192)
        const url = /(https:\/\/\S+)/.exec(output)?.[1]
        if (url && !sent) { sent = true; this.transport.notify('_claude/auth_url', { url: url.replace(/[).,]+$/, '') }) }
      }
      child.stdout.on('data', read)
      child.stderr.on('data', read)
      const timer = setTimeout(() => { try { child.kill('SIGTERM') } catch {} }, 10 * 60000)
      child.on('error', (error) => { clearTimeout(timer); reject(new RpcError(SERVER_ERROR, `claude auth login failed: ${error.message}`)) })
      child.on('exit', (code) => {
        clearTimeout(timer)
        if (code === 0) resolve({})
        else reject(new RpcError(SERVER_ERROR, `claude auth login stopped (${code ?? 'signal'}): ${output.trim().slice(-300)}`))
      })
    })
  }

  // ---------------------------------------------------------------- sessions

  session(sessionId) {
    const session = this.sessions.get(sessionId)
    if (!session) throw new RpcError(NOT_FOUND, `Session ${sessionId} is not open.`)
    return session
  }

  async openSession(params, { kind }) {
    const cwd = str(params?.cwd)
    if (!cwd || !path.isAbsolute(cwd)) throw new RpcError(INVALID_PARAMS, 'cwd must be an absolute path.')
    let sessionId = kind === 'new' ? randomUUID() : str(params?.sessionId)
    if (!sessionId) throw new RpcError(INVALID_PARAMS, 'sessionId is required.')
    const file = kind === 'new' ? null : findSessionFile(this.env, sessionId, cwd)
    if (kind === 'load' && !file) throw new RpcError(NOT_FOUND, `Claude Code has no conversation ${sessionId}.`)
    const old = this.sessions.get(sessionId)
    if (old) { this.sessions.delete(sessionId); await old.proc?.stop() }
    const opts = sessionOptions(params?._meta)
    const session = {
      id: sessionId, cwd, opts,
      mcpConfig: mcpConfigFromAcp(params?.mcpServers),
      addDirs: (Array.isArray(params?.additionalDirectories) ? params.additionalDirectories : []).filter((dir) => typeof dir === 'string' && path.isAbsolute(dir)),
      model: opts.model, effort: opts.effort, mode: opts.permissionMode ?? 'default',
      settingsModel: null, settingsEffort: null,
      proc: null, init: null, turn: null, commandsSent: false,
      toolNames: new Map(), announced: new Set(), streamedText: new Set(), streamedThinking: new Set(),
      lastCallUsage: null, resolvedModel: null,
    }
    if (kind === 'load') for (const update of replayUpdates(file, { cwd })) this.notify(sessionId, update)
    this.sessions.set(sessionId, session)
    try {
      await this.spawn(session)
    } catch (error) {
      this.sessions.delete(sessionId)
      throw error instanceof RpcError ? error : new RpcError(SERVER_ERROR, error?.message ?? String(error))
    }
    if (kind !== 'new') this.sendCommands(session)
    return { sessionId, modes: this.modes(session), configOptions: this.configOptions(session) }
  }

  /** Starts the session's claude (resuming its transcript when it has one) and reads its initialize answer. */
  async spawn(session) {
    const resume = Boolean(findSessionFile(this.env, session.id, session.cwd))
    const args = claudeArgs({
      sessionId: session.id, resume,
      model: session.model && session.model !== 'default' ? session.model : null,
      effort: session.effort,
      permissionMode: session.mode,
      allowBypass: this.allowBypass,
      systemPrompt: session.opts.systemPrompt,
      appendSystemPrompt: session.opts.appendSystemPrompt,
      disallowedTools: session.opts.disallowedTools,
      addDirs: session.addDirs,
      mcpConfig: session.mcpConfig,
    })
    const proc = new ClaudeProcess({ claude: this.claude, args, cwd: session.cwd, env: this.env, log: this.log, onControlRequest: (request) => this.onClaudeControl(session, request) })
    session.proc = proc
    session.streamedText.clear()
    session.streamedThinking.clear()
    proc.on('message', (message) => {
      try { this.onClaudeMessage(session, proc, message) } catch (error) { this.log(`claude message: ${error?.stack ?? error}`) }
    })
    proc.on('exit', (info) => this.onClaudeExit(session, proc, info))
    proc.start()
    let init
    try {
      init = await Promise.race([
        proc.control({ subtype: 'initialize' }, 90000),
        proc.exit.then(() => { throw new Error(`Claude Code exited before it started.${proc.stderrTail() ? ` ${proc.stderrTail()}` : ''}`) }),
      ])
    } catch (error) {
      void proc.stop()
      throw new RpcError(/auth|log ?in|credential/i.test(error?.message ?? '') ? AUTH_REQUIRED : SERVER_ERROR, `Claude Code: ${error?.message ?? error}`)
    }
    session.init = init ?? {}
    if (Array.isArray(init?.models) && init.models.length) this.models = init.models
    if (typeof init?.current_permission_mode === 'string') session.mode = init.current_permission_mode === 'manual' ? 'default' : init.current_permission_mode
    try {
      const settings = await proc.control({ subtype: 'get_settings' }, 10000)
      const effective = settings?.effective ?? {}
      session.settingsModel = str(effective.model)
      session.settingsEffort = str(effective.effortLevel)
    } catch {}
    return proc
  }

  async ensureProcess(session) {
    if (session.proc && !session.proc.exited) return session.proc
    return this.spawn(session)
  }

  sendCommands(session) {
    const commands = Array.isArray(session.init?.commands) ? session.init.commands : []
    session.commandsSent = true
    this.notify(session.id, {
      sessionUpdate: 'available_commands_update',
      availableCommands: commands.filter((command) => typeof command?.name === 'string').map((command) => ({
        name: command.name, description: String(command.description ?? ''), ...(str(command.argumentHint) ? { input: { hint: command.argumentHint } } : {}),
      })),
    })
  }

  modes(session) {
    const ids = ['default', 'acceptEdits', 'plan']
    if ((this.models ?? []).some((model) => model?.supportsAutoMode)) ids.push('auto')
    ids.push('dontAsk')
    if (this.allowBypass) ids.push('bypassPermissions')
    return { currentModeId: session.mode, availableModes: ids.map((id) => ({ id, ...MODE_INFO[id] })) }
  }

  currentModel(session) {
    return session.model ?? session.settingsModel ?? 'default'
  }

  modelRow(value) {
    return (this.models ?? []).find((model) => model?.value === value || model?.resolvedModel === value) ?? null
  }

  configOptions(session) {
    const current = this.currentModel(session)
    const options = (this.models ?? []).map((model) => ({ value: model.value, name: model.displayName ?? model.value, description: model.description ?? '' }))
    if (!options.some((option) => option.value === current) && !this.modelRow(current)) options.push({ value: current, name: current, description: 'From your Claude Code settings' })
    const currentValue = options.some((option) => option.value === current) ? current : this.modelRow(current)?.value ?? current
    const out = [{ id: 'model', name: 'Model', category: 'model', type: 'select', currentValue, options }]
    const row = this.modelRow(current) ?? this.modelRow(String(current).replace(/\[.*\]$/, ''))
    const efforts = row ? (row.supportsEffort ? row.supportedEffortLevels ?? DEFAULT_EFFORTS : []) : DEFAULT_EFFORTS
    if (efforts.length) {
      const effort = session.effort ?? session.settingsEffort
      const value = efforts.includes(effort) ? effort : efforts.includes('high') ? 'high' : efforts[0]
      out.push({ id: 'effort', name: 'Effort', category: 'thought_level', type: 'select', currentValue: value, options: efforts.map((level) => ({ value: level, name: level[0].toUpperCase() + level.slice(1) })) })
    }
    return out
  }

  async setMode(params) {
    const session = this.session(params?.sessionId)
    const modeId = str(params?.modeId)
    if (!modeId || !this.modes(session).availableModes.some((mode) => mode.id === modeId)) throw new RpcError(INVALID_PARAMS, `Unknown mode ${modeId}.`)
    if (session.proc && !session.proc.exited) {
      try { await session.proc.control({ subtype: 'set_permission_mode', mode: modeId }, 15000) } catch (error) { throw new RpcError(SERVER_ERROR, `Claude Code: ${error.message}`) }
    }
    this.modeChanged(session, modeId)
    return {}
  }

  modeChanged(session, modeId) {
    const value = modeId === 'manual' ? 'default' : modeId
    if (session.mode === value) return
    session.mode = value
    this.notify(session.id, { sessionUpdate: 'current_mode_update', currentModeId: value })
  }

  async setConfigOption(params) {
    const session = this.session(params?.sessionId)
    const value = str(params?.value)
    if (!value) throw new RpcError(INVALID_PARAMS, 'value is required.')
    const live = session.proc && !session.proc.exited ? session.proc : null
    if (params?.configId === 'model') {
      if (live) {
        try {
          const answer = await live.control({ subtype: 'set_model', model: value }, 15000)
          session.resolvedModel = str(answer?.model) ?? session.resolvedModel
        } catch (error) { throw new RpcError(SERVER_ERROR, `Claude Code: ${error.message}`) }
      }
      session.model = value
      const row = this.modelRow(value)
      if (row && session.effort && !(row.supportedEffortLevels ?? []).includes(session.effort)) session.effort = null
    } else if (params?.configId === 'effort') {
      const option = this.configOptions(session).find((entry) => entry.id === 'effort')
      if (!option?.options.some((entry) => entry.value === value)) throw new RpcError(INVALID_PARAMS, `Unknown effort ${value}.`)
      if (live) {
        try { await live.control({ subtype: 'apply_flag_settings', settings: { effortLevel: value } }, 15000) } catch (error) { throw new RpcError(SERVER_ERROR, `Claude Code: ${error.message}`) }
      }
      session.effort = value
    } else {
      throw new RpcError(INVALID_PARAMS, `Unknown config option ${params?.configId}.`)
    }
    return { configOptions: this.configOptions(session) }
  }

  list(params) {
    const rows = listSessions(this.env, { cwd: str(params?.cwd) })
    let start = 0
    if (str(params?.cursor)) { start = Number.parseInt(Buffer.from(params.cursor, 'base64').toString('utf8'), 10) || 0 }
    const page = rows.slice(start, start + LIST_PAGE)
    const next = start + LIST_PAGE < rows.length ? Buffer.from(String(start + LIST_PAGE)).toString('base64') : null
    return {
      sessions: page.map((row) => ({ sessionId: row.sessionId, cwd: row.cwd, title: row.title, updatedAt: row.updatedAt, _meta: { createdAt: row.createdAt, preview: row.preview } })),
      ...(next ? { nextCursor: next } : {}),
    }
  }

  async close(params) {
    const session = this.sessions.get(params?.sessionId)
    if (!session) return {}
    this.sessions.delete(session.id)
    if (session.turn) this.finishTurn(session, { stopReason: 'cancelled' })
    await session.proc?.stop()
    return {}
  }

  // ---------------------------------------------------------------- turns

  async prompt(params) {
    const session = this.session(params?.sessionId)
    if (session.turn) throw new RpcError(SERVER_ERROR, 'This session already has an active turn.')
    const content = claudeContent(params?.prompt)
    if (!content.length) throw new RpcError(INVALID_PARAMS, 'The prompt is empty.')
    const turn = { cancelled: false, done: false, cancelTimer: null }
    session.turn = turn
    const done = new Promise((resolve, reject) => { turn.resolve = resolve; turn.reject = reject })
    try {
      const proc = await this.ensureProcess(session)
      if (!session.commandsSent) this.sendCommands(session)
      if (turn.done) return done
      session.lastCallUsage = null
      proc.sendUser(content)
    } catch (error) {
      this.finishTurn(session, { error: error instanceof RpcError ? error : new RpcError(SERVER_ERROR, error?.message ?? String(error)) })
    }
    return done
  }

  finishTurn(session, { result = null, error = null, stopReason = null } = {}) {
    const turn = session.turn
    if (!turn || turn.done) return
    turn.done = true
    clearTimeout(turn.cancelTimer)
    session.turn = null
    if (error && !turn.cancelled) turn.reject(error)
    else turn.resolve(result ?? { stopReason: stopReason ?? 'cancelled' })
  }

  cancel(params) {
    const session = this.sessions.get(params?.sessionId)
    const turn = session?.turn
    if (!turn || turn.done) return
    turn.cancelled = true
    const proc = session.proc
    if (proc && !proc.exited) proc.control({ subtype: 'interrupt' }, 10000).catch((error) => this.log(`interrupt: ${error?.message ?? error}`))
    turn.cancelTimer = setTimeout(() => {
      if (turn.done) return
      this.log(`claude did not end the interrupted turn of ${session.id}: stopping it (resumed on the next prompt)`)
      this.finishTurn(session, { stopReason: 'cancelled' })
      void proc?.stop()
    }, this.cancelGraceMs)
    turn.cancelTimer.unref?.()
  }

  onClaudeExit(session, proc, info) {
    if (session.proc !== proc) return
    if (session.turn) {
      const reason = info?.error?.message ?? (info?.signal ? `signal ${info.signal}` : `exit code ${info?.code}`)
      this.finishTurn(session, { error: new RpcError(SERVER_ERROR, `Claude Code stopped (${reason}).${proc.stderrTail() ? ` ${proc.stderrTail()}` : ''}`) })
    }
  }

  onClaudeMessage(session, proc, message) {
    if (session.proc !== proc) return
    const sid = session.id
    if (typeof message.permissionMode === 'string' && (message.type === 'system')) this.modeChanged(session, message.permissionMode)
    switch (message.type) {
      case 'system':
        if (message.subtype === 'init' && typeof message.model === 'string') session.resolvedModel = message.model
        return
      case 'stream_event':
        if (message.parent_tool_use_id) return
        return this.onStreamEvent(session, message)
      case 'assistant': {
        if (message.parent_tool_use_id) return
        const msgId = message.message?.id
        for (const block of Array.isArray(message.message?.content) ? message.message.content : []) {
          if (block?.type === 'text' && block.text && !session.streamedText.has(msgId)) this.notify(sid, { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: block.text } })
          else if (block?.type === 'thinking' && block.thinking && !session.streamedThinking.has(msgId)) this.notify(sid, { sessionUpdate: 'agent_thought_chunk', content: { type: 'text', text: block.thinking } })
          else if (block?.type === 'tool_use') this.onToolUse(session, block)
        }
        return
      }
      case 'user': {
        if (message.parent_tool_use_id) return
        const content = message.message?.content
        if (!Array.isArray(content)) return
        for (const block of content) {
          if (block?.type !== 'tool_result') continue
          const name = session.toolNames.get(block.tool_use_id)
          if (name === undefined || name === 'TodoWrite') continue
          this.notify(sid, resultUpdate(block.tool_use_id, name, block, message.tool_use_result))
        }
        return
      }
      case 'result':
        return this.onResult(session, message)
      case 'rate_limit_event':
        this.transport.notify('_claude/rate_limit', { sessionId: sid, rateLimitInfo: message.rate_limit_info ?? null })
        return
      default:
    }
  }

  onStreamEvent(session, message) {
    const event = message.event ?? {}
    const msgId = message.api_message_id ?? event.message?.id ?? null
    if (event.type === 'content_block_start' && event.content_block?.type === 'tool_use') {
      const block = event.content_block
      session.toolNames.set(block.id, block.name)
      if (block.name === 'TodoWrite' || session.announced.has(block.id)) return
      session.announced.add(block.id)
      const fields = toolCallFields(block.name, {}, { cwd: session.cwd, withDiff: false })
      this.notify(session.id, { sessionUpdate: 'tool_call', toolCallId: block.id, status: 'pending', ...fields })
      return
    }
    if (event.type === 'content_block_delta') {
      const delta = event.delta ?? {}
      if (delta.type === 'text_delta' && delta.text) {
        session.streamedText.add(msgId)
        this.notify(session.id, { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: delta.text } })
      } else if (delta.type === 'thinking_delta' && delta.thinking) {
        session.streamedThinking.add(msgId)
        this.notify(session.id, { sessionUpdate: 'agent_thought_chunk', content: { type: 'text', text: delta.thinking } })
      }
      return
    }
    if (event.type === 'message_delta' && isRecord(event.usage)) session.lastCallUsage = event.usage
  }

  onToolUse(session, block) {
    session.toolNames.set(block.id, block.name)
    if (block.name === 'TodoWrite') {
      this.notify(session.id, { sessionUpdate: 'plan', entries: planEntries(block.input) })
      return
    }
    const fields = toolCallFields(block.name, block.input, { cwd: session.cwd })
    if (session.announced.has(block.id)) this.notify(session.id, { sessionUpdate: 'tool_call_update', toolCallId: block.id, ...fields })
    else {
      session.announced.add(block.id)
      this.notify(session.id, { sessionUpdate: 'tool_call', toolCallId: block.id, status: 'pending', ...fields })
    }
  }

  onResult(session, message) {
    const turn = session.turn
    // Context fill: the last model call's prompt + reply against the model's window.
    const modelUsage = isRecord(message.modelUsage) ? message.modelUsage : {}
    const modelKey = session.resolvedModel && modelUsage[session.resolvedModel] ? session.resolvedModel : Object.keys(modelUsage)[0]
    const size = modelKey ? modelUsage[modelKey]?.contextWindow : null
    const last = session.lastCallUsage ?? (Array.isArray(message.usage?.iterations) ? message.usage.iterations.at(-1) : null)
    if (last) {
      const used = ['input_tokens', 'cache_read_input_tokens', 'cache_creation_input_tokens', 'output_tokens'].reduce((sum, key) => sum + (Number.isFinite(last[key]) ? last[key] : 0), 0)
      this.notify(session.id, { sessionUpdate: 'usage_update', used, size: Number.isFinite(size) ? size : null, ...(Number.isFinite(message.total_cost_usd) ? { cost: { amount: message.total_cost_usd, currency: 'USD' } } : {}) })
    }
    if (!turn) return
    const meta = { claudeCode: { costUsd: message.total_cost_usd ?? null, durationMs: message.duration_ms ?? null, numTurns: message.num_turns ?? null, model: modelKey ?? session.resolvedModel ?? null, contextWindow: Number.isFinite(size) ? size : null, terminalReason: message.terminal_reason ?? null, subtype: message.subtype ?? null } }
    const usage = acpUsage(message.usage)
    const done = (stopReason) => this.finishTurn(session, { result: { stopReason, ...(usage ? { usage } : {}), _meta: meta } })
    if (turn.cancelled) return done('cancelled')
    if (message.subtype === 'success' && !message.is_error) {
      const stop = message.stop_reason
      return done(stop === 'max_tokens' ? 'max_tokens' : stop === 'refusal' ? 'refusal' : 'end_turn')
    }
    if (message.subtype === 'error_max_turns') return done('max_turn_requests')
    const text = [str(message.result), ...(Array.isArray(message.errors) ? message.errors.map(String) : [])].filter(Boolean).join(' ') || `Claude Code ended the turn with ${message.subtype ?? 'an error'}.`
    const auth = message.api_error_status === 401 || /\/login|log in|authenticat|oauth|api key/i.test(text)
    this.finishTurn(session, { error: new RpcError(auth ? AUTH_REQUIRED : SERVER_ERROR, auth ? `Authentication required: ${text}` : text, { claudeCode: { subtype: message.subtype ?? null, apiErrorStatus: message.api_error_status ?? null } }) })
  }

  // ---------------------------------------------------------------- claude → host control requests

  async onClaudeControl(session, request) {
    if (request.subtype !== 'can_use_tool') throw new Error(`Unsupported control request: ${request.subtype}`)
    if (session.turn?.cancelled) return { behavior: 'deny', message: 'The user cancelled the turn.', interrupt: true }
    const name = String(request.tool_name ?? '')
    const input = isRecord(request.input) ? request.input : {}
    const toolCallId = str(request.tool_use_id) ?? `perm-${randomUUID()}`
    if (!session.toolNames.has(toolCallId)) session.toolNames.set(toolCallId, name)
    if (name === 'AskUserQuestion' && this.clientCapabilities?.elicitation?.form !== undefined) return this.askUser(session, toolCallId, input)
    const fields = toolCallFields(name, input, { cwd: session.cwd })
    const planExit = name === 'ExitPlanMode'
    const options = planExit
      ? [
          { optionId: 'acceptEdits', name: 'Yes, and auto-accept edits', kind: 'allow_always' },
          { optionId: 'default', name: 'Yes, and manually approve edits', kind: 'allow_once' },
          { optionId: 'plan', name: 'No, keep planning', kind: 'reject_once' },
        ]
      : [
          { optionId: 'allow_always', name: 'Always allow', kind: 'allow_always' },
          { optionId: 'allow', name: 'Allow', kind: 'allow_once' },
          { optionId: 'reject', name: 'Reject', kind: 'reject_once' },
        ]
    let answer
    try {
      answer = await this.transport.call('session/request_permission', {
        sessionId: session.id,
        toolCall: { toolCallId, status: 'pending', ...fields, ...(str(request.description) ? { _meta: { ...fields._meta, claudeCode: { ...fields._meta.claudeCode, description: request.description } } } : {}) },
        options,
      })
    } catch (error) {
      this.log(`permission: ${error?.message ?? error}`)
      return { behavior: 'deny', message: 'The permission request failed.', interrupt: true }
    }
    const outcome = answer?.outcome
    if (outcome?.outcome !== 'selected') return { behavior: 'deny', message: 'The user cancelled.', interrupt: true }
    const optionId = outcome.optionId
    if (planExit) {
      if (optionId === 'acceptEdits' || optionId === 'default') {
        setImmediate(() => {
          session.proc?.control({ subtype: 'set_permission_mode', mode: optionId }, 15000).then(() => this.modeChanged(session, optionId), (error) => this.log(`plan exit mode: ${error?.message ?? error}`))
        })
        return { behavior: 'allow', updatedInput: input }
      }
      return { behavior: 'deny', message: 'The user wants to keep planning.' }
    }
    if (optionId === 'allow') return { behavior: 'allow', updatedInput: input }
    if (optionId === 'allow_always') {
      const suggestions = Array.isArray(request.permission_suggestions) ? request.permission_suggestions.filter(isRecord).map((entry) => ({ ...entry, destination: 'session' })) : []
      return { behavior: 'allow', updatedInput: input, ...(suggestions.length ? { updatedPermissions: suggestions } : {}) }
    }
    return { behavior: 'deny', message: 'The user rejected this tool call.' }
  }

  /** AskUserQuestion → ACP elicitation/create (one field per question, plus "<question> — Other" for free text). */
  async askUser(session, toolCallId, input) {
    const questions = Array.isArray(input.questions) ? input.questions.filter((entry) => entry && typeof entry.question === 'string') : []
    if (!questions.length) return { behavior: 'deny', message: 'No question to ask.' }
    const properties = {}
    questions.forEach((entry, index) => {
      const choices = (Array.isArray(entry.options) ? entry.options : []).filter((option) => typeof option?.label === 'string').map((option) => ({ const: option.label, title: option.label, ...(str(option.description) ? { description: option.description } : {}) }))
      properties[`q${index}`] = entry.multiSelect
        ? { type: 'array', title: entry.question, ...(str(entry.header) ? { description: entry.header } : {}), items: { anyOf: choices } }
        : { type: 'string', title: entry.question, ...(str(entry.header) ? { description: entry.header } : {}), oneOf: choices }
      properties[`q${index}_other`] = { type: 'string', title: `${entry.question} — Other` }
    })
    let answer
    try {
      answer = await this.transport.call('elicitation/create', { sessionId: session.id, mode: 'form', toolCallId, message: questions.map((entry) => entry.question).join('\n'), requestedSchema: { type: 'object', properties } })
    } catch (error) {
      this.log(`elicitation: ${error?.message ?? error}`)
      return { behavior: 'deny', message: 'The question could not be shown.' }
    }
    if (answer?.action !== 'accept') return { behavior: 'deny', message: 'The user declined to answer.' }
    const content = isRecord(answer.content) ? answer.content : {}
    const answers = {}
    questions.forEach((entry, index) => {
      const picked = content[`q${index}`]
      const values = (Array.isArray(picked) ? picked : picked === undefined || picked === null ? [] : [picked]).map(String)
      const other = str(content[`q${index}_other`])
      if (other) values.push(other)
      if (values.length) answers[entry.question] = values.join(', ')
    })
    return { behavior: 'allow', updatedInput: { ...input, answers } }
  }
}

/** Runs the shim on this process's stdio. */
export function runClaudeAcp({ claude, env, allowBypass = false, log = (line) => process.stderr.write(`[claude-acp] ${line}\n`) }) {
  if (!claude || !fs.existsSync(claude)) {
    process.stderr.write(`claude-acp: --claude must name the Claude Code executable (got ${claude ?? 'nothing'}).\n`)
    process.exit(2)
  }
  const agent = new ClaudeAcpAgent({ claude, env, input: process.stdin, output: process.stdout, log, allowBypass })
  agent.onShutdown = () => process.exit(0)
  for (const signal of ['SIGTERM', 'SIGINT', 'SIGHUP']) process.on(signal, () => { void agent.shutdown() })
  return agent.start()
}
