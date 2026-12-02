#!/usr/bin/env node
/**
 * A scripted stand-in for the `claude` CLI in its headless stream-json mode (as Claude Code 2.1.322 speaks it), for
 * the Claude Code ACP shim's tests (tests/claude-acp-shim.test.mjs). No network, no model.
 *
 *   claude --version                 "2.1.322 (Claude Code)"
 *   claude auth status --json        {loggedIn: true, authMethod: 'claude.ai', …}
 *   claude -p --input-format stream-json --output-format stream-json … [--session-id <id> | --resume <id>]
 *     control requests   initialize (models from the real capture, two commands), set_model, set_permission_mode,
 *                        apply_flag_settings, get_settings, interrupt; anything else is an error
 *     prompts            "hello"        thinking + text deltas, then end_turn
 *                        "write <name>" a Write call: can_use_tool to the host; allowed → the file is written
 *                        "todo"         a TodoWrite call
 *                        "slow"         text every 100 ms until interrupted (result error_during_execution)
 *                        "ask"          AskUserQuestion through can_use_tool; the answers are echoed
 *                        "plan-exit"    ExitPlanMode through can_use_tool; the decision is echoed
 *                        "state"        "model=<m> effort=<e> mode=<p>"
 *                        "auth-fail"    a 401 result (is_error) as a signed-out Claude Code ends a turn
 *                        "real"         replays the real captured turn (fake-claude-fixtures.mjs REAL_TURN)
 *     transcript         every prompt and reply is appended to $CLAUDE_CONFIG_DIR/projects/<slug>/<id>.jsonl;
 *                        --resume of an id with no transcript fails as the real CLI does
 *   $FAKE_CLAUDE_LOG     every argv and stdin line, as JSON lines ({argv} / {in})
 */
import { randomUUID } from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import readline from 'node:readline'
import { MODELS, REAL_TURN } from './fake-claude-fixtures.mjs'

const argv = process.argv.slice(2)
const logFile = process.env.FAKE_CLAUDE_LOG
const log = (entry) => { if (logFile) fs.appendFileSync(logFile, JSON.stringify(entry) + '\n') }
log({ argv, pid: process.pid, env: { CLAUDECODE: process.env.CLAUDECODE ?? null, CLAUDE_CODE_ENTRYPOINT: process.env.CLAUDE_CODE_ENTRYPOINT ?? null, CLAUDE_CODE_SIMPLE: process.env.CLAUDE_CODE_SIMPLE ?? null, ANTHROPIC_BASE_URL: process.env.ANTHROPIC_BASE_URL ?? null, HOME: process.env.HOME ?? null } })

if (argv[0] === '--version') { process.stdout.write('2.1.322 (Claude Code)\n'); process.exit(0) }
if (argv[0] === 'auth' && argv[1] === 'status') {
  process.stdout.write(JSON.stringify({ loggedIn: true, authMethod: 'claude.ai', apiProvider: 'firstParty', subscriptionType: 'max' }, null, 2) + '\n')
  process.exit(0)
}

const flag = (name) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : null }
const resume = flag('--resume')
const sessionId = resume ?? flag('--session-id') ?? randomUUID()
const cwd = process.cwd()
const configDir = process.env.CLAUDE_CONFIG_DIR || path.join(process.env.HOME || os.homedir(), '.claude')
const transcript = path.join(configDir, 'projects', cwd.replace(/[^a-zA-Z0-9]/g, '-'), `${sessionId}.jsonl`)
if (resume && !fs.existsSync(transcript)) {
  process.stderr.write(`No conversation found with session ID: ${resume}\n`)
  process.exit(1)
}

const ALIASES = Object.fromEntries(MODELS.map((model) => [model.value, model.resolvedModel]))
let model = flag('--model') ?? 'default'
let effort = flag('--effort') ?? null
let mode = flag('--permission-mode') ?? 'default'
let interrupted = false
let lastUuid = null
const pending = new Map()

const out = (message) => process.stdout.write(JSON.stringify(message) + '\n')
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const resolved = () => ALIASES[model] ?? model

function record(entry) {
  fs.mkdirSync(path.dirname(transcript), { recursive: true })
  const uuid = randomUUID()
  fs.appendFileSync(transcript, JSON.stringify({ ...entry, uuid, parentUuid: lastUuid, isSidechain: false, cwd, sessionId, timestamp: new Date().toISOString() }) + '\n')
  lastUuid = uuid
}

function askHost(request) {
  const id = randomUUID()
  return new Promise((resolve) => {
    pending.set(id, resolve)
    out({ type: 'control_request', request_id: id, request })
  })
}

function streamEvent(event, msgId) {
  out({ type: 'stream_event', event, session_id: sessionId, parent_tool_use_id: null, uuid: randomUUID(), api_message_id: msgId })
}

function assistant(msgId, block) {
  const message = { model: resolved(), id: msgId, type: 'message', role: 'assistant', content: [block], stop_reason: null, usage: { input_tokens: 2, cache_creation_input_tokens: 100, cache_read_input_tokens: 1000, output_tokens: 10 } }
  out({ type: 'assistant', message, parent_tool_use_id: null, session_id: sessionId, uuid: randomUUID() })
  record({ type: 'assistant', message })
}

function messageStart(msgId) {
  streamEvent({ type: 'message_start', message: { model: resolved(), id: msgId, type: 'message', role: 'assistant', content: [], usage: { input_tokens: 2, cache_creation_input_tokens: 100, cache_read_input_tokens: 1000, output_tokens: 1 } } }, msgId)
}

function messageEnd(msgId, stop) {
  streamEvent({ type: 'message_delta', delta: { stop_reason: stop }, usage: { input_tokens: 2, cache_creation_input_tokens: 100, cache_read_input_tokens: 1000, output_tokens: 40, output_tokens_details: { thinking_tokens: 12 } } }, msgId)
  streamEvent({ type: 'message_stop' }, msgId)
}

function text(msgId, index, value) {
  streamEvent({ type: 'content_block_start', index, content_block: { type: 'text', text: '' } }, msgId)
  const half = Math.ceil(value.length / 2)
  for (const part of [value.slice(0, half), value.slice(half)]) if (part) streamEvent({ type: 'content_block_delta', index, delta: { type: 'text_delta', text: part } }, msgId)
  assistant(msgId, { type: 'text', text: value })
  streamEvent({ type: 'content_block_stop', index }, msgId)
}

async function toolUse(msgId, index, name, input) {
  const id = `toolu_${randomUUID().replace(/-/g, '').slice(0, 24)}`
  streamEvent({ type: 'content_block_start', index, content_block: { type: 'tool_use', id, name, input: {} } }, msgId)
  streamEvent({ type: 'content_block_delta', index, delta: { type: 'input_json_delta', partial_json: JSON.stringify(input) } }, msgId)
  assistant(msgId, { type: 'tool_use', id, name, input })
  streamEvent({ type: 'content_block_stop', index }, msgId)
  messageEnd(msgId, 'tool_use')
  return id
}

function toolResult(id, content, isError, toolUseResult) {
  const message = { role: 'user', content: [{ type: 'tool_result', tool_use_id: id, content, ...(isError ? { is_error: true } : {}) }] }
  out({ type: 'user', message, parent_tool_use_id: null, session_id: sessionId, uuid: randomUUID(), tool_use_result: toolUseResult ?? content })
  record({ type: 'user', message })
}

function result(fields = {}) {
  out({
    type: 'result', subtype: 'success', is_error: false, stop_reason: 'end_turn', session_id: sessionId, total_cost_usd: 0.0012, duration_ms: 120, num_turns: 1,
    usage: { input_tokens: 6, cache_creation_input_tokens: 100, cache_read_input_tokens: 1000, output_tokens: 40, output_tokens_details: { thinking_tokens: 12 } },
    modelUsage: { [resolved()]: { inputTokens: 6, outputTokens: 40, contextWindow: 200000 } }, uuid: randomUUID(), ...fields,
  })
}

async function permission(name, input, id) {
  const answer = await askHost({ subtype: 'can_use_tool', tool_name: name, display_name: name, input, tool_use_id: id, permission_suggestions: [{ type: 'addRules', rules: [{ toolName: name }], behavior: 'allow', destination: 'localSettings' }] })
  log({ permission: name, answer })
  return answer
}

async function turn(prompt) {
  interrupted = false
  record({ type: 'user', message: { role: 'user', content: prompt } })
  out({ type: 'system', subtype: 'init', cwd, session_id: sessionId, model: resolved(), permissionMode: mode, claude_code_version: '2.1.322', uuid: randomUUID() })
  const msgId = `msg_${randomUUID().slice(0, 12)}`
  messageStart(msgId)
  if (prompt === 'real') {
    for (const line of REAL_TURN) out(JSON.parse(JSON.stringify(line).split('__CWD__').join(cwd)))
    return
  }
  if (prompt.startsWith('hello')) {
    streamEvent({ type: 'content_block_start', index: 0, content_block: { type: 'thinking', thinking: '', signature: '' } }, msgId)
    streamEvent({ type: 'content_block_delta', index: 0, delta: { type: 'thinking_delta', thinking: 'Let me think.' } }, msgId)
    assistant(msgId, { type: 'thinking', thinking: 'Let me think.' })
    streamEvent({ type: 'content_block_stop', index: 0 }, msgId)
    text(msgId, 1, 'Hello there!')
    messageEnd(msgId, 'end_turn')
    return result()
  }
  if (prompt.startsWith('write ')) {
    const file = path.join(cwd, prompt.slice(6).trim())
    const input = { file_path: file, content: 'hi\n' }
    const id = await toolUse(msgId, 0, 'Write', input)
    const answer = await permission('Write', input, id)
    if (answer?.behavior === 'allow') {
      fs.writeFileSync(file, answer.updatedInput?.content ?? input.content)
      toolResult(id, `File created successfully at: ${file}`, false, { type: 'create', filePath: file, content: input.content })
    } else {
      out({ type: 'system', subtype: 'permission_denied', tool_name: 'Write', tool_use_id: id, message: answer?.message ?? 'denied', session_id: sessionId, uuid: randomUUID() })
      toolResult(id, answer?.message ?? 'denied', true)
    }
    if (answer?.interrupt) { interrupted = true; return result({ subtype: 'error_during_execution', is_error: true, stop_reason: null }) }
    const next = `msg_${randomUUID().slice(0, 12)}`
    messageStart(next)
    text(next, 0, answer?.behavior === 'allow' ? 'done' : 'denied')
    messageEnd(next, 'end_turn')
    return result()
  }
  if (prompt === 'todo') {
    const input = { todos: [{ content: 'Read the code', status: 'completed', activeForm: 'Reading' }, { content: 'Fix the bug', status: 'in_progress', activeForm: 'Fixing' }] }
    const id = await toolUse(msgId, 0, 'TodoWrite', input)
    toolResult(id, 'Todos have been modified successfully.', false)
    return result()
  }
  if (prompt === 'slow') {
    streamEvent({ type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } }, msgId)
    for (let i = 0; i < 200 && !interrupted; i++) {
      streamEvent({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: `tick${i} ` } }, msgId)
      await sleep(100)
    }
    return result({ subtype: 'error_during_execution', is_error: true, stop_reason: null, terminal_reason: 'aborted_streaming' })
  }
  if (prompt === 'ask') {
    const input = { questions: [{ question: 'Which color?', header: 'Color', multiSelect: false, options: [{ label: 'Red', description: 'warm' }, { label: 'Blue', description: 'cool' }] }] }
    const id = await toolUse(msgId, 0, 'AskUserQuestion', input)
    const answer = await permission('AskUserQuestion', input, id)
    toolResult(id, answer?.behavior === 'allow' ? JSON.stringify(answer.updatedInput?.answers ?? {}) : 'declined', answer?.behavior !== 'allow')
    const next = `msg_${randomUUID().slice(0, 12)}`
    messageStart(next)
    text(next, 0, `answers=${JSON.stringify(answer?.updatedInput?.answers ?? null)}`)
    messageEnd(next, 'end_turn')
    return result()
  }
  if (prompt === 'plan-exit') {
    const input = { plan: '1. Do it\n2. Test it' }
    const id = await toolUse(msgId, 0, 'ExitPlanMode', input)
    const answer = await permission('ExitPlanMode', input, id)
    toolResult(id, answer?.behavior === 'allow' ? 'User approved the plan' : 'User rejected the plan', answer?.behavior !== 'allow')
    return result()
  }
  if (prompt === 'state') {
    text(msgId, 0, `model=${model} effort=${effort} mode=${mode}`)
    messageEnd(msgId, 'end_turn')
    return result()
  }
  if (prompt === 'auth-fail') {
    return result({ is_error: true, api_error_status: 401, result: 'Invalid API key · Please run /login', stop_reason: null })
  }
  text(msgId, 0, `echo: ${prompt}`)
  messageEnd(msgId, 'end_turn')
  return result()
}

function control(message) {
  const req = message.request ?? {}
  const ok = (response) => out({ type: 'control_response', response: { subtype: 'success', request_id: message.request_id, response } })
  const fail = (error) => out({ type: 'control_response', response: { subtype: 'error', request_id: message.request_id, error } })
  switch (req.subtype) {
    case 'initialize':
      return ok({ commands: [{ name: 'review', description: 'Review a pull request', argumentHint: '<pr>' }, { name: 'compact', description: 'Compact the conversation', argumentHint: '' }], models: MODELS, current_permission_mode: mode, output_style: 'default', claude_code_version: '2.1.322', session_state: 'idle' })
    case 'set_model': model = req.model ?? 'default'; return ok({ model: resolved() })
    case 'set_permission_mode':
      if (req.mode === 'bypassPermissions' && !argv.includes('--allow-dangerously-skip-permissions')) return fail('Cannot set permission mode to bypassPermissions because the session was not launched with --dangerously-skip-permissions')
      mode = req.mode === 'manual' ? 'default' : req.mode; return ok({ mode })
    case 'apply_flag_settings': if (req.settings?.effortLevel) effort = req.settings.effortLevel; return ok(undefined)
    case 'get_settings': return ok({ effective: { model: process.env.FAKE_CLAUDE_SETTINGS_MODEL || undefined, effortLevel: 'medium' }, sources: [] })
    case 'interrupt': interrupted = true; return ok({ still_queued: [] })
    default: return fail(`Unsupported control request subtype: ${req.subtype}`)
  }
}

let queue = Promise.resolve()
const reader = readline.createInterface({ input: process.stdin })
reader.on('line', (line) => {
  if (!line.trim()) return
  log({ in: line })
  const message = JSON.parse(line)
  if (message.type === 'control_request') return control(message)
  if (message.type === 'control_response') {
    const resolve = pending.get(message.response?.request_id)
    pending.delete(message.response?.request_id)
    return resolve?.(message.response?.response)
  }
  if (message.type === 'user') {
    const content = message.message?.content
    const prompt = typeof content === 'string' ? content : (content ?? []).filter((block) => block.type === 'text').map((block) => block.text).join('\n')
    queue = queue.then(() => turn(prompt)).catch((error) => process.stderr.write(`fake-claude: ${error.stack}\n`))
  }
})
reader.on('close', () => { void queue.then(() => process.exit(0)) })
