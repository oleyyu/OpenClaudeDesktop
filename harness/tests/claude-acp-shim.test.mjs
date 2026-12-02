/**
 * The Claude Code ACP shim (packages/acp-bridge/bin/claude-acp.mjs) against a scripted `claude`
 * (packages/acp-bridge/testing/fake-claude.mjs): a real ACP client over the shim's stdio.
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { LineTransport } from '../packages/acp-bridge/src/transport.js'
import { childEnv, isNestedSessionVar } from '../packages/acp-bridge/src/claude-acp/env.js'
import { claudeArgs, mcpConfigFromAcp } from '../packages/acp-bridge/src/claude-acp/process.js'
import { toolCallFields } from '../packages/acp-bridge/src/claude-acp/tools.js'
import { cwdSlug, listSessions, replayUpdates } from '../packages/acp-bridge/src/claude-acp/history.js'
import { claudeContent, sessionOptions } from '../packages/acp-bridge/src/claude-acp/agent.js'
import { REAL_SESSION_ID, REAL_TRANSCRIPT } from '../packages/acp-bridge/testing/fake-claude-fixtures.mjs'

const pkg = path.resolve(import.meta.dirname, '../packages/acp-bridge')
const SHIM = path.join(pkg, 'bin/claude-acp.mjs')
const FAKE = path.join(pkg, 'testing/fake-claude.mjs')

function tempDirs() {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'claude-acp-')))
  const home = path.join(root, 'home')
  const cwd = path.join(root, 'work')
  fs.mkdirSync(path.join(home, '.claude', 'projects'), { recursive: true })
  fs.mkdirSync(cwd, { recursive: true })
  return { root, home, cwd, config: path.join(home, '.claude'), log: path.join(root, 'fake.log') }
}

/** The shim on a pipe pair, with an ACP client: updates collected, permission/elicitation answered by `answers`. */
function startShim(dirs, { answers = {} } = {}) {
  const env = { ...process.env, HOME: dirs.home, CLAUDE_CONFIG_DIR: dirs.config, FAKE_CLAUDE_LOG: dirs.log, CLAUDECODE: '1', CLAUDE_CODE_ENTRYPOINT: 'sdk-ts', CLAUDE_CODE_SIMPLE: '1', ANTHROPIC_BASE_URL: 'https://gateway.example' }
  const child = spawn(process.execPath, [SHIM, '--claude', FAKE], { env, stdio: ['pipe', 'pipe', 'pipe'] })
  let stderr = ''
  child.stderr.on('data', (chunk) => { stderr += chunk })
  const updates = []
  const extensions = []
  const permissions = []
  const client = new LineTransport(child.stdout, child.stdin, {
    jsonrpc: true,
    name: 'test-client',
    onNotification: (method, params) => {
      if (method === 'session/update') updates.push(params)
      else extensions.push({ method, params })
    },
    onRequest: async (method, params) => {
      if (method === 'session/request_permission') {
        permissions.push(params)
        const pick = answers.permission?.(params) ?? 'allow'
        return pick === 'cancelled' ? { outcome: { outcome: 'cancelled' } } : { outcome: { outcome: 'selected', optionId: pick } }
      }
      if (method === 'elicitation/create') {
        permissions.push({ elicitation: params })
        return answers.elicitation?.(params) ?? { action: 'decline' }
      }
      throw new Error(`unexpected ${method}`)
    },
  })
  client.start()
  return {
    child, client, updates, extensions, permissions,
    stderr: () => stderr,
    call: (method, params) => client.call(method, params, 20000),
    of: (sessionId, kind) => updates.filter((entry) => entry.sessionId === sessionId && (!kind || entry.update.sessionUpdate === kind)).map((entry) => entry.update),
    async stop() { child.stdin.end(); await new Promise((resolve) => { if (child.exitCode !== null) resolve(); else child.on('exit', resolve) }) },
  }
}

const fakeLog = (dirs) => (fs.existsSync(dirs.log) ? fs.readFileSync(dirs.log, 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line)) : [])
const spawnsOf = (dirs) => fakeLog(dirs).filter((entry) => entry.argv && entry.argv[0] === '-p')
const sentControls = (dirs) => fakeLog(dirs).filter((entry) => entry.in).map((entry) => JSON.parse(entry.in)).filter((m) => m.type === 'control_request').map((m) => m.request)
const text = (updates) => updates.map((update) => update.content?.text ?? '').join('')

async function initialized(dirs, options) {
  const shim = startShim(dirs, options)
  const init = await shim.call('initialize', { protocolVersion: 1, clientCapabilities: { fs: { readTextFile: false, writeTextFile: false }, terminal: false, elicitation: { form: {} } } })
  return { shim, init }
}

test('env: nested-session markers go, HOME / CLAUDE_CONFIG_DIR / ANTHROPIC_* stay', () => {
  const env = childEnv({ HOME: '/h', CLAUDE_CONFIG_DIR: '/c', ANTHROPIC_API_KEY: 'k', ANTHROPIC_BASE_URL: 'u', CLAUDECODE: '1', CLAUDE_CODE_ENTRYPOINT: 'sdk', CLAUDE_CODE_SIMPLE: '1', CLAUDE_CODE_HOST_NEW_THING: 'x', CLAUDE_CODE_MAX_OUTPUT_TOKENS: '9', PATH: '/bin' })
  assert.deepEqual(env, { HOME: '/h', CLAUDE_CONFIG_DIR: '/c', ANTHROPIC_API_KEY: 'k', ANTHROPIC_BASE_URL: 'u', CLAUDE_CODE_MAX_OUTPUT_TOKENS: '9', PATH: '/bin' })
  assert.equal(isNestedSessionVar('CLAUDE_CODE_SSE_PORT'), true)
})

test('args, MCP config, _meta options and prompt content', () => {
  const args = claudeArgs({ sessionId: 's1', resume: false, model: 'haiku', effort: 'low', permissionMode: 'plan', appendSystemPrompt: 'extra', mcpConfig: mcpConfigFromAcp([{ name: 'code_desktop', command: 'node', args: ['x.js'], env: [{ name: 'A', value: '1' }] }, { type: 'http', name: 'web', url: 'http://h', headers: [{ name: 'X', value: 'y' }] }]), disallowedTools: ['WebFetch', 'Bash'] })
  assert.deepEqual(args.slice(0, 9), ['-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose', '--include-partial-messages', '--permission-prompt-tool', 'stdio'])
  assert.deepEqual(args.slice(9, 11), ['--session-id', 's1'])
  assert.ok(args.includes('--append-system-prompt') && args[args.indexOf('--append-system-prompt') + 1] === 'extra')
  assert.equal(args[args.indexOf('--disallowed-tools') + 1], 'WebFetch,Bash')
  assert.deepEqual(JSON.parse(args[args.indexOf('--mcp-config') + 1]), { mcpServers: { code_desktop: { type: 'stdio', command: 'node', args: ['x.js'], env: { A: '1' } }, web: { type: 'http', url: 'http://h', headers: { X: 'y' } } } })
  assert.ok(!args.includes('--dangerously-skip-permissions'))
  assert.deepEqual(sessionOptions({ claudeCode: { systemPrompt: { append: 'P' }, disallowedTools: ['Bash'] } }), { systemPrompt: null, appendSystemPrompt: 'P', model: null, effort: null, permissionMode: null, disallowedTools: ['Bash'] })
  assert.deepEqual(claudeContent([{ type: 'text', text: 'a' }, { type: 'image', mimeType: 'image/png', data: 'AAA' }, { type: 'resource', resource: { uri: 'file:///x', text: 'body' } }, { type: 'resource_link', uri: 'file:///tmp/f.txt', name: 'f' }]), [
    { type: 'text', text: 'a' },
    { type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'AAA' } },
    { type: 'text', text: '<context ref="file:///x">\nbody\n</context>' },
    { type: 'text', text: '@/tmp/f.txt' },
  ])
})

test('tool fields: Edit diff from the file, Bash, mcp, Task', () => {
  const dirs = tempDirs()
  const file = path.join(dirs.cwd, 'a.txt')
  fs.writeFileSync(file, 'one\ntwo\n')
  const edit = toolCallFields('Edit', { file_path: file, old_string: 'two', new_string: 'TWO' }, { cwd: dirs.cwd })
  assert.equal(edit.kind, 'edit')
  assert.equal(edit.title, `Edit ${file}`)
  assert.deepEqual(edit.content, [{ type: 'diff', path: file, oldText: 'one\ntwo\n', newText: 'one\nTWO\n', _meta: { kind: 'modify' } }])
  assert.equal(edit._meta.claudeCode.toolName, 'Edit')
  assert.equal(toolCallFields('Write', { file_path: path.join(dirs.cwd, 'new.txt'), content: 'x' }, { cwd: dirs.cwd }).content[0].oldText, null)
  assert.equal(toolCallFields('Bash', { command: 'ls -la', description: 'List' }).kind, 'execute')
  const mcp = toolCallFields('mcp__code_desktop__preview_start', {})
  assert.equal(mcp.title, 'code_desktop: preview_start')
  assert.equal(mcp._meta.claudeCode.mcpServer, 'code_desktop')
  assert.equal(toolCallFields('Task', { description: 'Explore', prompt: 'look' })._meta.claudeCode.toolName, 'Task')
})

test('initialize, session/new (modes, configOptions, launch flags, env)', async () => {
  const dirs = tempDirs()
  const { shim, init } = await initialized(dirs)
  try {
    assert.equal(init.agentInfo.name, 'Claude Code')
    assert.equal(init.agentInfo.version, '2.1.322')
    assert.equal(init.agentCapabilities.loadSession, true)
    for (const key of ['list', 'resume', 'close', 'load']) assert.ok(init.agentCapabilities.sessionCapabilities[key], key)
    assert.deepEqual(init.agentCapabilities.promptCapabilities, { image: true, audio: false, embeddedContext: true })
    assert.equal(init.authMethods[0].id, 'claude-ai')
    assert.deepEqual(init._meta.claudeCode.anthropicEnv, ['ANTHROPIC_BASE_URL'])

    const created = await shim.call('session/new', { cwd: dirs.cwd, mcpServers: [{ name: 'code_desktop', command: 'node', args: ['tools.js'], env: [] }], _meta: { claudeCode: { systemPrompt: { append: 'Be brief.' }, disallowedTools: ['WebFetch'] } } })
    assert.match(created.sessionId, /^[0-9a-f-]{36}$/)
    assert.equal(created.modes.currentModeId, 'default')
    assert.deepEqual(created.modes.availableModes.map((mode) => mode.id), ['default', 'acceptEdits', 'plan', 'auto', 'dontAsk'])
    const model = created.configOptions.find((option) => option.category === 'model')
    const effort = created.configOptions.find((option) => option.category === 'thought_level')
    assert.equal(model.currentValue, 'default')
    assert.ok(model.options.some((option) => option.value === 'haiku'))
    assert.deepEqual(effort.options.map((option) => option.value), ['low', 'medium', 'high', 'xhigh', 'max'])
    assert.equal(effort.currentValue, 'medium')

    const [spawned] = spawnsOf(dirs)
    assert.equal(spawned.argv[spawned.argv.indexOf('--session-id') + 1], created.sessionId)
    assert.equal(spawned.argv[spawned.argv.indexOf('--append-system-prompt') + 1], 'Be brief.')
    assert.equal(spawned.argv[spawned.argv.indexOf('--disallowed-tools') + 1], 'WebFetch')
    assert.ok(JSON.parse(spawned.argv[spawned.argv.indexOf('--mcp-config') + 1]).mcpServers.code_desktop)
    assert.deepEqual(spawned.env, { CLAUDECODE: null, CLAUDE_CODE_ENTRYPOINT: null, CLAUDE_CODE_SIMPLE: null, ANTHROPIC_BASE_URL: 'https://gateway.example', HOME: dirs.home })
    assert.deepEqual(sentControls(dirs).map((request) => request.subtype), ['initialize', 'get_settings'])
  } finally {
    await shim.stop()
  }
})

test('prompt: thinking + text stream, usage, end_turn', async () => {
  const dirs = tempDirs()
  const { shim } = await initialized(dirs)
  try {
    const { sessionId } = await shim.call('session/new', { cwd: dirs.cwd, mcpServers: [] })
    const result = await shim.call('session/prompt', { sessionId, prompt: [{ type: 'text', text: 'hello' }] })
    assert.equal(result.stopReason, 'end_turn')
    assert.deepEqual(result.usage, { inputTokens: 1106, outputTokens: 40, totalTokens: 1146, thoughtTokens: 12, cachedReadTokens: 1000, cachedWriteTokens: 100 })
    assert.equal(result._meta.claudeCode.costUsd, 0.0012)
    assert.equal(text(shim.of(sessionId, 'agent_thought_chunk')), 'Let me think.')
    assert.equal(text(shim.of(sessionId, 'agent_message_chunk')), 'Hello there!')
    const commands = shim.of(sessionId, 'available_commands_update')[0]
    assert.deepEqual(commands.availableCommands[0], { name: 'review', description: 'Review a pull request', input: { hint: '<pr>' } })
    const usage = shim.of(sessionId, 'usage_update').at(-1)
    assert.deepEqual(usage, { sessionUpdate: 'usage_update', used: 1142, size: 200000, cost: { amount: 0.0012, currency: 'USD' } })
  } finally {
    await shim.stop()
  }
})

test('permission: Write allowed (file written, diff shown) and rejected', async () => {
  const dirs = tempDirs()
  const picks = ['allow', 'reject']
  const { shim } = await initialized(dirs, { answers: { permission: () => picks.shift() } })
  try {
    const { sessionId } = await shim.call('session/new', { cwd: dirs.cwd, mcpServers: [] })
    const allowed = await shim.call('session/prompt', { sessionId, prompt: [{ type: 'text', text: 'write ok.txt' }] })
    assert.equal(allowed.stopReason, 'end_turn')
    const file = path.join(dirs.cwd, 'ok.txt')
    assert.equal(fs.readFileSync(file, 'utf8'), 'hi\n')
    const [request] = shim.permissions
    assert.deepEqual(request.options.map((option) => [option.optionId, option.kind]), [['allow_always', 'allow_always'], ['allow', 'allow_once'], ['reject', 'reject_once']])
    assert.equal(request.toolCall.kind, 'edit')
    assert.equal(request.toolCall.title, `Write ${file}`)
    assert.deepEqual(request.toolCall.content, [{ type: 'diff', path: file, oldText: null, newText: 'hi\n' }])
    assert.equal(request.toolCall._meta.claudeCode.toolName, 'Write')
    const calls = shim.of(sessionId, 'tool_call')
    assert.equal(calls[0].toolCallId, request.toolCall.toolCallId)
    const done = shim.of(sessionId, 'tool_call_update').filter((update) => update.status)
    assert.equal(done.at(-1).status, 'completed')
    assert.equal(text(shim.of(sessionId, 'agent_message_chunk')), 'done')

    const rejected = await shim.call('session/prompt', { sessionId, prompt: [{ type: 'text', text: 'write no.txt' }] })
    assert.equal(rejected.stopReason, 'end_turn')
    assert.equal(fs.existsSync(path.join(dirs.cwd, 'no.txt')), false)
    assert.equal(shim.of(sessionId, 'tool_call_update').filter((update) => update.status).at(-1).status, 'failed')
    const answers = fakeLog(dirs).filter((entry) => entry.permission)
    assert.deepEqual(answers.map((entry) => entry.answer.behavior), ['allow', 'deny'])
  } finally {
    await shim.stop()
  }
})

test('cancel interrupts a running turn; the session keeps working', async () => {
  const dirs = tempDirs()
  const { shim } = await initialized(dirs)
  try {
    const { sessionId } = await shim.call('session/new', { cwd: dirs.cwd, mcpServers: [] })
    const running = shim.call('session/prompt', { sessionId, prompt: [{ type: 'text', text: 'slow' }] })
    while (!shim.of(sessionId, 'agent_message_chunk').length) await new Promise((resolve) => setTimeout(resolve, 20))
    await assert.rejects(shim.call('session/prompt', { sessionId, prompt: [{ type: 'text', text: 'hello' }] }), /active turn/)
    shim.client.notify('session/cancel', { sessionId })
    const result = await running
    assert.equal(result.stopReason, 'cancelled')
    assert.ok(sentControls(dirs).some((request) => request.subtype === 'interrupt'))
    const next = await shim.call('session/prompt', { sessionId, prompt: [{ type: 'text', text: 'hello' }] })
    assert.equal(next.stopReason, 'end_turn')
  } finally {
    await shim.stop()
  }
})

test('set_mode and model / effort switches', async () => {
  const dirs = tempDirs()
  const { shim } = await initialized(dirs)
  try {
    const { sessionId } = await shim.call('session/new', { cwd: dirs.cwd, mcpServers: [] })
    await shim.call('session/set_mode', { sessionId, modeId: 'plan' })
    assert.deepEqual(shim.of(sessionId, 'current_mode_update').at(-1), { sessionUpdate: 'current_mode_update', currentModeId: 'plan' })
    await assert.rejects(shim.call('session/set_mode', { sessionId, modeId: 'bypassPermissions' }), /Unknown mode/)
    const switched = await shim.call('session/set_config_option', { sessionId, configId: 'model', value: 'claude-haiku-4-5-20251001' })
    assert.equal(switched.configOptions.find((option) => option.category === 'model').currentValue, 'claude-haiku-4-5-20251001')
    // Haiku 4.5 has no effort levels: the effort option goes away for it.
    assert.equal(switched.configOptions.find((option) => option.category === 'thought_level'), undefined)
    const back = await shim.call('session/set_config_option', { sessionId, configId: 'model', value: 'haiku' })
    assert.ok(back.configOptions.find((option) => option.category === 'thought_level'))
    const effort = await shim.call('session/set_config_option', { sessionId, configId: 'effort', value: 'low' })
    assert.equal(effort.configOptions.find((option) => option.category === 'thought_level').currentValue, 'low')
    const result = await shim.call('session/prompt', { sessionId, prompt: [{ type: 'text', text: 'state' }] })
    assert.equal(result.stopReason, 'end_turn')
    assert.equal(text(shim.of(sessionId, 'agent_message_chunk')), 'model=haiku effort=low mode=plan')
    const controls = sentControls(dirs)
    assert.deepEqual(controls.filter((request) => request.subtype === 'set_model').map((request) => request.model), ['claude-haiku-4-5-20251001', 'haiku'])
    assert.deepEqual(controls.find((request) => request.subtype === 'apply_flag_settings'), { subtype: 'apply_flag_settings', settings: { effortLevel: 'low' } })
    assert.deepEqual(controls.find((request) => request.subtype === 'set_permission_mode'), { subtype: 'set_permission_mode', mode: 'plan' })
  } finally {
    await shim.stop()
  }
})

test('TodoWrite → plan; ExitPlanMode → switch_mode permission; AskUserQuestion → elicitation form', async () => {
  const dirs = tempDirs()
  const { shim } = await initialized(dirs, {
    answers: {
      permission: (params) => (params.toolCall._meta.claudeCode.toolName === 'ExitPlanMode' ? 'acceptEdits' : 'allow'),
      elicitation: (params) => ({ action: 'accept', content: { q0: 'Blue', q0_other: 'navy' } }),
    },
  })
  try {
    const { sessionId } = await shim.call('session/new', { cwd: dirs.cwd, mcpServers: [] })
    await shim.call('session/prompt', { sessionId, prompt: [{ type: 'text', text: 'todo' }] })
    assert.deepEqual(shim.of(sessionId, 'plan').at(-1).entries, [{ content: 'Read the code', status: 'completed', priority: 'medium' }, { content: 'Fix the bug', status: 'in_progress', priority: 'medium' }])
    assert.equal(shim.of(sessionId, 'tool_call').length, 0)

    await shim.call('session/set_mode', { sessionId, modeId: 'plan' })
    await shim.call('session/prompt', { sessionId, prompt: [{ type: 'text', text: 'plan-exit' }] })
    const plan = shim.permissions.find((entry) => entry.toolCall?._meta?.toolName === 'ExitPlanMode')
    assert.equal(plan.toolCall.kind, 'switch_mode')
    assert.equal(plan.toolCall.rawInput.plan, '1. Do it\n2. Test it')
    for (let i = 0; i < 50 && shim.of(sessionId, 'current_mode_update').at(-1)?.currentModeId !== 'acceptEdits'; i++) await new Promise((resolve) => setTimeout(resolve, 20))
    assert.equal(shim.of(sessionId, 'current_mode_update').at(-1).currentModeId, 'acceptEdits')

    await shim.call('session/prompt', { sessionId, prompt: [{ type: 'text', text: 'ask' }] })
    const asked = shim.permissions.find((entry) => entry.elicitation)?.elicitation
    assert.equal(asked.requestedSchema.properties.q0.title, 'Which color?')
    assert.deepEqual(asked.requestedSchema.properties.q0.oneOf.map((option) => option.const), ['Red', 'Blue'])
    assert.equal(asked.requestedSchema.properties.q0_other.title, 'Which color? — Other')
    assert.match(text(shim.of(sessionId, 'agent_message_chunk')), /answers=\{"Which color\?":"Blue, navy"\}/)
  } finally {
    await shim.stop()
  }
})

test('an auth failure fails the prompt with auth_required wording', async () => {
  const dirs = tempDirs()
  const { shim } = await initialized(dirs)
  try {
    const { sessionId } = await shim.call('session/new', { cwd: dirs.cwd, mcpServers: [] })
    await assert.rejects(shim.call('session/prompt', { sessionId, prompt: [{ type: 'text', text: 'auth-fail' }] }), (error) => error.code === -32000 && /Authentication required/.test(error.message))
  } finally {
    await shim.stop()
  }
})

test('the real captured turn streams through the shim (thinking-less, two denied Writes, final text)', async () => {
  const dirs = tempDirs()
  const { shim } = await initialized(dirs)
  try {
    const { sessionId } = await shim.call('session/new', { cwd: dirs.cwd, mcpServers: [] })
    const result = await shim.call('session/prompt', { sessionId, prompt: [{ type: 'text', text: 'real' }] })
    assert.equal(result.stopReason, 'end_turn')
    assert.equal(result.usage.outputTokens, 720)
    assert.equal(result.usage.thoughtTokens, 309)
    const calls = shim.of(sessionId, 'tool_call')
    assert.equal(calls.length, 2)
    assert.ok(calls.every((call) => call._meta.claudeCode.toolName === 'Write'))
    const filled = shim.of(sessionId, 'tool_call_update').filter((update) => update.rawInput?.file_path)
    assert.equal(filled[0].rawInput.file_path, path.join(dirs.cwd, 'hello.txt'))
    assert.deepEqual(shim.of(sessionId, 'tool_call_update').filter((update) => update.status).map((update) => update.status), ['failed', 'failed'])
    assert.match(text(shim.of(sessionId, 'agent_message_chunk')), /^I couldn't create `hello.txt`/)
    assert.equal(shim.extensions.find((entry) => entry.method === '_claude/rate_limit')?.params.rateLimitInfo.rateLimitType, 'seven_day')
    assert.deepEqual(shim.of(sessionId, 'usage_update').at(-1).size, 1000000)
  } finally {
    await shim.stop()
  }
})

test('session/list and session/load replay a real transcript; later prompts --resume it', async () => {
  const dirs = tempDirs()
  const dir = path.join(dirs.config, 'projects', cwdSlug(dirs.cwd))
  fs.mkdirSync(dir, { recursive: true })
  const file = path.join(dir, `${REAL_SESSION_ID}.jsonl`)
  fs.writeFileSync(file, REAL_TRANSCRIPT.map((line) => JSON.stringify(line).split('__CWD__').join(dirs.cwd)).join('\n') + '\n')
  fs.writeFileSync(path.join(dir, `${'0'.repeat(8)}-0000-4000-8000-000000000000.jsonl`), JSON.stringify({ type: 'custom-title', customTitle: 'Named one', sessionId: 'x' }) + '\n')

  const rows = listSessions({ HOME: dirs.home, CLAUDE_CONFIG_DIR: dirs.config }, { cwd: dirs.cwd })
  assert.equal(rows.length, 2)
  const real = rows.find((row) => row.sessionId === REAL_SESSION_ID)
  assert.equal(real.cwd, dirs.cwd)
  assert.match(real.title, /^Think briefly, then use the Write tool/)
  const replay = replayUpdates(file, { cwd: dirs.cwd })
  assert.deepEqual(replay.map((update) => update.sessionUpdate), ['user_message_chunk', 'tool_call', 'tool_call_update', 'tool_call', 'tool_call_update', 'agent_message_chunk'])

  const { shim } = await initialized(dirs)
  try {
    const listed = await shim.call('session/list', {})
    assert.deepEqual(listed.sessions.map((row) => row.title).sort(), ['Named one', real.title].sort())
    assert.equal(listed.sessions.find((row) => row.sessionId === REAL_SESSION_ID).cwd, dirs.cwd)
    assert.ok(listed.sessions[0]._meta.createdAt)
    assert.equal((await shim.call('session/list', { cwd: path.join(dirs.root, 'elsewhere') })).sessions.length, 0)

    await assert.rejects(shim.call('session/load', { sessionId: '11111111-1111-4111-8111-111111111111', cwd: dirs.cwd, mcpServers: [] }), (error) => error.code === -32002)
    const loaded = await shim.call('session/load', { sessionId: REAL_SESSION_ID, cwd: dirs.cwd, mcpServers: [], _meta: { claudeCode: { systemPrompt: { append: 'X' } } } })
    assert.ok(loaded.configOptions.length >= 1)
    const replayed = shim.of(REAL_SESSION_ID).map((update) => update.sessionUpdate)
    assert.deepEqual(replayed.slice(0, 6), ['user_message_chunk', 'tool_call', 'tool_call_update', 'tool_call', 'tool_call_update', 'agent_message_chunk'])
    assert.equal(shim.of(REAL_SESSION_ID, 'tool_call')[0].rawInput.file_path, path.join(dirs.cwd, 'hello.txt'))
    const spawned = spawnsOf(dirs).at(-1)
    assert.equal(spawned.argv[spawned.argv.indexOf('--resume') + 1], REAL_SESSION_ID)
    const result = await shim.call('session/prompt', { sessionId: REAL_SESSION_ID, prompt: [{ type: 'text', text: 'hello' }] })
    assert.equal(result.stopReason, 'end_turn')

    // resume of a session whose first prompt never ran: a fresh --session-id, not --resume.
    const fresh = await shim.call('session/new', { cwd: dirs.cwd, mcpServers: [] })
    await shim.call('session/close', { sessionId: fresh.sessionId })
    await shim.call('session/resume', { sessionId: fresh.sessionId, cwd: dirs.cwd, mcpServers: [] })
    const again = spawnsOf(dirs).at(-1)
    assert.equal(again.argv[again.argv.indexOf('--session-id') + 1], fresh.sessionId)
    await assert.rejects(shim.call('session/prompt', { sessionId: 'nope', prompt: [{ type: 'text', text: 'x' }] }), (error) => error.code === -32002)
  } finally {
    await shim.stop()
  }
})
