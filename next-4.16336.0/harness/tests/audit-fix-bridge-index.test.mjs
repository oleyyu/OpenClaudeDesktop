// Audit 2026-12-08, batch C (opencode-bridge/src/index.js): what each fix changed, on the real Bridge / LiveThread.
//   P1-4  background terminals name the conversation's item of the call that started them
//   P1-5  thread/backgroundTerminals/terminate answers { terminated }
//   P2-6  a failed terminal listing is an error, not an empty list
//   P1-6  another core's thread id is refused without a request
//   P1-7  an open item is announced again when what it declares changed (arguments, command, prompt, sub-agent)
//   P2-11 replay(): the plan under the turn that wrote it, nothing in progress when idle
//   P2-12 the same plan sent again in the next turn is announced
//   P2-16 runtime.autoCompactThreshold by upstream's formula
//   P2-17 perTokenBilling: said from captured limits at initialize, a later change announced
//   P2-23 a turn the core stopped under reads the same after a reload
//   P2-25 a runtime file written before the app's tools were there does not keep the session without them
//   P2-9  1.x: a leading <system-reminder> block is not a slash command's argument
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { EventEmitter } from 'node:events'
import { PassThrough } from 'node:stream'
import { FLAVORS, withApi } from '../packages/opencode-bridge/src/flavor.js'
import { Bridge, LiveThread, autoCompactCeilingV2 } from '../packages/opencode-bridge/src/index.js'
import { createV2Fake, noClaude } from './fixtures/v2-fake.mjs'

const made = []
const tmp = () => {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'ocb-audit-c-')))
  made.push(dir)
  return dir
}
test.after(() => { for (const dir of made) fs.rmSync(dir, { recursive: true, force: true }) })

const OC2 = withApi(FLAVORS.opencode, 'v2')
const MODEL = { id: 'claude-x', providerID: 'anthropic' }
const TOKENS = { input: 100, output: 20, reasoning: 5, cache: { read: 50, write: 0 } }
const APP_TOOLS = { name: 'code_desktop', command: 'node', args: [], env: {} }

function fakeChild() {
  const child = new EventEmitter()
  child.stdin = new PassThrough()
  child.stdout = new PassThrough()
  child.stderr = new PassThrough()
  child.pid = 4321
  child.exitCode = null
  child.kill = (signal) => { setImmediate(() => { if (child.exitCode === null) { child.exitCode = -1; child.emit('exit', null, signal) } }); return true }
  child.stdin.on('finish', () => setImmediate(() => { if (child.exitCode === null) { child.exitCode = 0; child.emit('exit', 0, null) } }))
  setImmediate(() => child.stdout.write(JSON.stringify({ url: 'http://127.0.0.1:4096' }) + '\n'))
  return child
}
const until = async (condition, what = 'condition', ms = 3000) => {
  const end = Date.now() + ms
  while (!condition()) {
    if (Date.now() > end) throw new Error(`timed out waiting for ${what}`)
    await new Promise((resolve) => setTimeout(resolve, 2))
  }
}
const settle = (ms = 25) => new Promise((resolve) => setTimeout(resolve, ms))

async function v2Bridge({ home = tmp(), limit = { context: 200000, output: 16000 } } = {}) {
  const fake = createV2Fake({ cwd: '/home' })
  fake.state.models = [{ id: 'claude-x', providerID: 'anthropic', name: 'Claude X', capabilities: { tools: true, input: ['text'], output: ['text'] }, variants: [], cost: [{ input: 3, output: 15 }], limit, enabled: true }]
  fake.state.providers = [{ id: 'anthropic', name: 'Anthropic', activation: 'enabled', package: 'aisdk:@ai-sdk/anthropic' }]
  fake.state.defaultModel = fake.state.models[0]
  fake.state.agents = [{ id: 'build', name: 'Build', mode: 'primary', permissions: [] }, { id: 'general', name: 'General', mode: 'subagent', permissions: [] }]
  const bridge = new Bridge({
    flavor: OC2, binary: '/opt/opencode', stateDir: path.join(home, 'state'),
    env: { HOME: home, XDG_DATA_HOME: path.join(home, 'data'), XDG_CONFIG_HOME: path.join(home, 'xdg'), SHELL: '/bin/zsh', PATH: '/usr/bin:/bin' },
    input: new PassThrough(), output: new PassThrough(),
  })
  bridge.v2.fetch = fake.fetch
  bridge.v2.claude = noClaude()
  bridge.v2.spawn = (command, args, options) => { fake.serve(options.env); return fakeChild() }
  bridge.v2.claimMs = 60
  bridge.v2.resyncMs = 1
  const notes = []
  bridge.notify = (method, params) => notes.push({ method, params })
  bridge.log = () => {}
  // The event stream is open and its first resync done before anything is emitted.
  let resynced = false
  const resync = bridge.resync.bind(bridge)
  bridge.resync = () => { resynced = true; return resync() }
  await bridge.ensureServer()
  await until(() => fake.openStreams > 0 && resynced, 'the event stream')
  await settle(10)
  return { bridge, fake, notes, home }
}

/** A started turn on a new thread: { sid, turn, e } with `e` emitting a session event. */
async function startTurn(ctx, text = 'go') {
  const { bridge, fake } = ctx
  const { thread } = await bridge.handle('thread/start', { cwd: '/w', model: 'anthropic/claude-x' })
  const sid = thread.id
  const { turn } = await bridge.handle('turn/start', { threadId: sid, input: [{ type: 'text', text }] })
  const e = (type, data = {}) => fake.emit(type, { sessionID: sid, ...data })
  fake.state.active.add(sid)
  e('session.execution.started')
  fake.deliver(sid, turn.id)
  e('session.step.started', { assistantMessageID: 'msg_a1', agent: 'build', model: MODEL, started: 1 })
  return { sid, turn, e }
}

/** A 1.x bridge that sends nothing, and a live thread on it. */
function v1Thread(id = 'ses_a') {
  const home = tmp()
  const notes = []
  const bridge = new Bridge({ flavor: FLAVORS.opencode, binary: '/usr/bin/opencode', stateDir: path.join(home, 'state'), env: { HOME: home, XDG_DATA_HOME: path.join(home, 'data'), XDG_CONFIG_HOME: path.join(home, 'xdg'), SHELL: '/bin/zsh', PATH: '/usr/bin:/bin' }, input: new PassThrough(), output: new PassThrough() })
  bridge.notify = (method, params) => notes.push({ method, params })
  bridge.log = () => {}
  bridge.api = async () => ({})
  bridge.appTools = APP_TOOLS
  const thread = new LiveThread(bridge, { info: { id, directory: '/work' } })
  return { bridge, thread, notes, home }
}

// ------------------------------------------------------------------ P1-4 / P1-5 / P2-6

test('P1-4 / P1-5 / P2-6: a background shell is listed under its call\'s item; terminate answers { terminated }; a failed listing is an error', async () => {
  const ctx = await v2Bridge()
  const { bridge, fake, notes } = ctx
  try {
    const { sid, e } = await startTurn(ctx)
    e('session.tool.input.started', { assistantMessageID: 'msg_a1', id: 'call_0', name: 'shell' })
    e('session.tool.called', { assistantMessageID: 'msg_a1', id: 'call_0', input: { command: 'npm run dev', description: 'Start server', background: true }, executed: false })
    e('session.tool.success', { assistantMessageID: 'msg_a1', id: 'call_0', content: [{ type: 'text', text: 'started' }], metadata: { status: 'running', truncated: false, shellID: 'shl_1' }, executed: false })
    await until(() => notes.some((note) => note.method === 'item/completed' && note.params.item.type === 'commandExecution'), 'the call to complete')
    const item = notes.find((note) => note.method === 'item/completed' && note.params.item.type === 'commandExecution').params.item
    assert.equal(item.processId, 'shl_1')

    fake.state.shells = [
      { id: 'shl_1', command: 'npm run dev', cwd: '/w', status: 'running', pid: 77, metadata: { sessionID: sid }, time: { started: 5 } },
      { id: 'shl_2', command: 'sleep 9', cwd: '/w', status: 'running', pid: 78, metadata: { sessionID: sid }, time: { started: 6 } },
    ]
    const listed = await bridge.handle('thread/backgroundTerminals/list', { threadId: sid })
    assert.deepEqual(listed.data.map((entry) => [entry.itemId, entry.processId]), [[item.id, 'shl_1'], ['shl_2', 'shl_2']], 'the call\'s item id; the shell\'s own id when no call names it')

    assert.deepEqual(await bridge.handle('thread/backgroundTerminals/terminate', { threadId: sid, processId: 'shl_1' }), { terminated: true })
    assert.deepEqual(fake.state.deletedShells.map((entry) => entry.id), ['shl_1'])
    assert.deepEqual(await bridge.handle('thread/backgroundTerminals/terminate', { threadId: sid, processId: 'shl_gone' }), { terminated: false }, 'OpenCode refused (404)')

    const api = await bridge.v2Api()
    const listShells = api.listShells
    api.listShells = async () => { throw new Error('shell list unavailable') }
    try {
      await assert.rejects(bridge.handle('thread/backgroundTerminals/list', { threadId: sid }), /shell list unavailable/)
    } finally { api.listShells = listShells }
  } finally {
    await bridge.stop()
  }
})

// ------------------------------------------------------------------ P1-6

test('P1-6: a thread id of another core is refused before any request, for every route that names a thread', async () => {
  const ctx = await v2Bridge()
  const { bridge, fake } = ctx
  try {
    await bridge.handle('thread/start', { cwd: '/w', model: 'anthropic/claude-x' })
    const sent = fake.state.requests.length
    const foreign = '0199a6f2-5a3c-7d10-9b1e-3f6a2c4d5e6f'
    for (const [method, params] of [['thread/read', { threadId: foreign, includeTurns: true }], ['thread/resume', { threadId: foreign }], ['thread/backgroundTerminals/list', { threadId: foreign }]]) {
      await assert.rejects(bridge.handle(method, params), (error) => error?.data?.codexErrorInfo === 'threadNotFound', method)
    }
    assert.equal(await bridge.sessionInfo(foreign), null)
    assert.equal(fake.state.requests.length, sent, 'nothing was asked of OpenCode')
  } finally {
    await bridge.stop()
  }
})

// ------------------------------------------------------------------ P1-7

test('P1-7: a sub-agent call is announced again with its prompt and its child while it runs, under the first start\'s time', async () => {
  const ctx = await v2Bridge()
  const { bridge, fake, notes } = ctx
  try {
    const { sid, e } = await startTurn(ctx)
    e('session.tool.input.started', { assistantMessageID: 'msg_a1', id: 'call_1', name: 'subagent' })
    e('session.tool.input.ended', { assistantMessageID: 'msg_a1', id: 'call_1', text: '{}' })
    e('session.tool.called', { assistantMessageID: 'msg_a1', id: 'call_1', input: { agent: 'general', description: 'Scan repo', prompt: 'scan it' }, executed: false })
    const child = fake.makeSession({ parentID: sid, title: 'Scan repo', location: { directory: '/w' } })
    fake.emit('session.created', { sessionID: child.id, parentID: sid, projectID: 'prj_fake', location: child.location, slug: 'child', title: child.title, agent: 'general', version: '2.2.5' })
    e('session.tool.progress', { assistantMessageID: 'msg_a1', id: 'call_1', metadata: { sessionID: child.id } })
    // The same progress again changes nothing the call declares: no further item/started.
    e('session.tool.progress', { assistantMessageID: 'msg_a1', id: 'call_1', metadata: { sessionID: child.id } })
    await settle(80)
    const starts = notes.filter((note) => note.method === 'item/started' && note.params.item.type === 'collabAgentToolCall')
    assert.ok(starts.length >= 2 && starts.length <= 3, `announced ${starts.length} times`)
    assert.equal(starts[0].params.item.prompt ?? null, null)
    const last = starts.at(-1).params
    assert.equal(last.item.prompt, 'scan it')
    assert.equal(last.item.description, 'Scan repo')
    assert.deepEqual(last.item.receiverThreadIds, [child.id])
    assert.equal(last.item.status, 'inProgress')
    assert.equal(new Set(starts.map((note) => note.params.item.id)).size, 1)
    assert.equal(last.startedAtMs, starts[0].params.startedAtMs, 'the first start\'s time')
    assert.equal(notes.filter((note) => note.method === 'item/completed' && note.params.item.type === 'collabAgentToolCall').length, 0)
  } finally {
    await bridge.stop()
  }
})

test('P1-7: emitItem announces an open item again only when a declared field changed, and never rewinds a command\'s output', () => {
  const { thread, notes } = v1Thread()
  const base = { type: 'commandExecution', id: 'prt_1', processId: null, source: 'agent', exitCode: null, durationMs: null, cwd: '/work', status: 'inProgress', shell: 'bash' }
  const pending = { ...base, command: '', commandActions: [{ type: 'unknown', command: '' }], aggregatedOutput: null }
  const running = (output) => ({ ...base, command: 'ls -la', description: 'List files', commandActions: [{ type: 'unknown', command: 'ls -la' }], aggregatedOutput: output })
  thread.emitItem('turn1', pending, { done: false })
  thread.emitItem('turn1', pending, { done: false })
  thread.emitItem('turn1', running(null), { done: false })
  for (const output of ['a', 'ab', 'abc']) thread.emitItem('turn1', running(output), { done: false })
  thread.emitItem('turn1', { ...running('abc'), status: 'completed', exitCode: 0 }, { done: true })
  const mine = notes.filter((note) => note.params?.itemId === 'prt_1' || note.params?.item?.id === 'prt_1')
  assert.deepEqual(mine.map((note) => note.method), ['item/started', 'item/started', 'item/commandExecution/outputDelta', 'item/commandExecution/outputDelta', 'item/commandExecution/outputDelta', 'item/completed'])
  const [first, second] = mine
  assert.equal(first.params.item.command, '')
  assert.equal(second.params.item.command, 'ls -la')
  assert.equal(second.params.item.description, 'List files')
  assert.equal('aggregatedOutput' in second.params.item, false, 'the output so far stays with its deltas')
  assert.equal(second.params.startedAtMs, first.params.startedAtMs)

  // A plan call (mcpToolCall) whose arguments arrive after its start; a message is never announced twice.
  notes.length = 0
  const plan = (args) => ({ type: 'mcpToolCall', id: 'prt_2', server: 'code_desktop', tool: 'update_plan', status: 'inProgress', arguments: args, result: null, error: null, durationMs: null })
  thread.emitItem('turn1', plan({}), { done: false })
  thread.emitItem('turn1', plan({ scope: 'first_task', items: [{ content: 'x', status: 'in_progress' }] }), { done: false })
  thread.emitItem('turn1', plan({ scope: 'first_task', items: [{ content: 'x', status: 'in_progress' }] }), { done: false })
  thread.emitItem('turn1', { type: 'agentMessage', id: 'prt_3', text: 'a' }, { done: false })
  thread.emitItem('turn1', { type: 'agentMessage', id: 'prt_3', text: 'ab' }, { done: false })
  assert.deepEqual(notes.map((note) => [note.method, note.params.item?.id ?? note.params.itemId]), [['item/started', 'prt_2'], ['item/started', 'prt_2'], ['item/started', 'prt_3'], ['item/agentMessage/delta', 'prt_3'], ['item/agentMessage/delta', 'prt_3']])
  assert.deepEqual(notes[1].params.item.arguments, { scope: 'first_task', items: [{ content: 'x', status: 'in_progress' }] })
})

// ------------------------------------------------------------------ P2-11 / P2-12

function planThread() {
  const made = v1Thread()
  const { thread } = made
  const items = [{ content: 'one', status: 'completed' }, { content: 'two', status: 'in_progress' }, { content: 'three', status: 'pending' }]
  const call = (n, scope) => ({ id: `prt_${n}`, sessionID: 'ses_a', messageID: `msg_a${n}`, type: 'tool', tool: 'code_desktop_update_plan', callID: `c${n}`, state: { status: 'completed', input: { scope, items }, output: 'Plan shown (3 steps).' } })
  const begin = (n) => {
    thread.activeTurn = { id: `msg_u${n}`, startedMs: n * 1000, kind: 'turn' }
    thread.turnOf.set(`msg_a${n}`, `msg_u${n}`)
    thread.projector.upsertMessage({ id: `msg_u${n}`, role: 'user', time: { created: n * 1000 } })
    thread.projector.upsertPart({ id: `prt_u${n}`, sessionID: 'ses_a', messageID: `msg_u${n}`, type: 'text', text: `prompt ${n}` })
    thread.projector.upsertMessage({ id: `msg_a${n}`, role: 'assistant', parentID: `msg_u${n}`, time: { created: n * 1000 + 1, completed: n * 1000 + 2 } })
  }
  return { ...made, call, begin }
}
const planNotes = (notes) => notes.filter((note) => note.method === 'turn/plan/updated').map((note) => [note.params.turnId, note.params.plan.map((step) => step.status)])

test('P2-12: the same list sent again in the next turn is announced again (the app settled it when the turn ended)', () => {
  const { thread, notes, call, begin } = planThread()
  begin(1)
  thread.onPart(call(1, 'first_task'))
  thread.onPart(call(1, 'first_task'))
  assert.deepEqual(planNotes(notes), [['msg_u1', ['completed', 'inProgress', 'pending']]], 'once within a turn')
  thread.finishTurn()
  begin(2)
  thread.onPart(call(2, 'continuation'))
  assert.deepEqual(planNotes(notes), [['msg_u1', ['completed', 'inProgress', 'pending']], ['msg_u2', ['completed', 'inProgress', 'pending']]])
})

test('P2-11: replay() sends the plan under the turn whose call wrote it; idle, nothing is in progress', () => {
  const { thread, notes, call, begin } = planThread()
  begin(1)
  thread.onPart(call(1, 'first_task'))
  thread.finishTurn()
  begin(2)
  thread.projector.upsertPart({ id: 'prt_t2', sessionID: 'ses_a', messageID: 'msg_a2', type: 'text', text: 'Welcome.', time: { start: 1, end: 2 } })
  thread.finishTurn()
  assert.equal(thread.planTurnId(), 'msg_u1')
  notes.length = 0
  thread.replay()
  assert.deepEqual(planNotes(notes), [['msg_u1', ['completed', 'pending', 'pending']]], 'idle: the turn of the call, in progress → pending')
  // A turn is running (the thread was resumed mid-turn): the plan as the agent left it.
  thread.activeTurn = { id: 'msg_u2', startedMs: 2000, kind: 'turn' }
  notes.length = 0
  thread.replay()
  assert.deepEqual(planNotes(notes), [['msg_u1', ['completed', 'inProgress', 'pending']]])
  thread.activeTurn = null
})

// ------------------------------------------------------------------ P2-16

test('P2-16: autoCompactCeilingV2 is upstream\'s calculateCeiling', () => {
  assert.equal(autoCompactCeilingV2({ context: 400000 }), 340000)
  assert.equal(autoCompactCeilingV2({ context: 200000, output: 16000 }), 170000)
  assert.equal(autoCompactCeilingV2({ context: 1000000, input: 272000 }), 272000 - 40800, 'the smaller of input and context')
  assert.equal(autoCompactCeilingV2({ input: 128000 }), 128000 - 19200, 'only an input limit')
  assert.equal(autoCompactCeilingV2({ context: 64000 }), 48000, '15% is 9.6k: at least 16k')
  assert.equal(autoCompactCeilingV2({ context: 20000 }), 17000, 'under 32k: 15% only')
  assert.equal(autoCompactCeilingV2({ context: 200000 }, 30000), 170000)
  assert.equal(autoCompactCeilingV2({ context: 200000 }, '20%'), 160000)
  assert.equal(autoCompactCeilingV2({ context: 200000 }, 500000), 170000, 'a buffer that leaves no room is ignored')
  assert.equal(autoCompactCeilingV2({ context: 0 }), null)
  assert.equal(autoCompactCeilingV2({}), null)
  assert.equal(autoCompactCeilingV2(undefined), null)
})

test('P2-16: the session\'s runtime file carries autoCompactThreshold from the folder\'s compaction settings; none with auto off', async () => {
  const ctx = await v2Bridge({ limit: { context: 400000, input: 272000, output: 32000 } })
  const { bridge, fake } = ctx
  const runtimeOf = (id) => JSON.parse(fs.readFileSync(path.join(bridge.config.runtimeDir, 'sessions', `${id}.json`), 'utf8'))
  try {
    fake.state.configEntries = (directory) => (directory === '/buffered'
      ? [{ type: 'document', path: '/buffered/opencode.json', info: { compaction: { buffer: '25%' } } }]
      : directory === '/manual'
        ? [{ type: 'document', path: '/g/opencode.json', info: { compaction: { buffer: 1000 } } }, { type: 'document', path: '/manual/opencode.json', info: { compaction: { auto: false } } }]
        : [])
    const start = async (cwd) => (await bridge.handle('thread/start', { cwd, model: 'anthropic/claude-x' })).thread.id
    const plain = await start('/w')
    await until(() => Number.isFinite(runtimeOf(plain).autoCompactThreshold), 'the threshold in the runtime file')
    assert.equal(runtimeOf(plain).autoCompactThreshold, 272000 - 40800)
    const buffered = await start('/buffered')
    await until(() => Number.isFinite(runtimeOf(buffered).autoCompactThreshold), 'the buffered threshold')
    assert.equal(runtimeOf(buffered).autoCompactThreshold, 272000 - 68000)
    const manual = await start('/manual')
    await until(() => bridge.compactSettingsV2?.has('/manual'), 'the folder\'s settings')
    await settle()
    assert.deepEqual(bridge.compactSettingsV2.get('/manual').value, { auto: false, buffer: 1000 })
    assert.equal('autoCompactThreshold' in runtimeOf(manual), false, 'automatic compaction is off there')
    // A model whose window is unknown: nothing to say.
    assert.equal(bridge.autoCompactThresholdV2('nobody/unknown', '/w'), null)
  } finally {
    await bridge.stop()
  }
})

// ------------------------------------------------------------------ P2-17

test('P2-17: perTokenBilling is false from initialize when plan limits were captured already, and a later change is announced', async () => {
  const limits = (at) => ({ providers: { openai: { at, primary: { usedPercent: 12, windowDurationMins: 300, resetsAt: Math.floor(at / 1000) + 3600 } } } })
  // Nothing captured: billed per token, as before.
  {
    const { bridge, notes } = await v2Bridge()
    try {
      const first = await bridge.handle('initialize', { clientInfo: { name: 'test' } })
      assert.equal(first.capabilities.perTokenBilling, true)
      assert.equal(bridge.hasPlanQuotas, false)
      // Limits appear later (the plugin writes them from a provider's response headers): the next read says so.
      fs.mkdirSync(bridge.config.runtimeDir, { recursive: true })
      fs.writeFileSync(path.join(bridge.config.runtimeDir, 'rate-limits.json'), JSON.stringify(limits(Date.now())))
      const read = await bridge.readRateLimits()
      if (read.rateLimitsByLimitId) {
        assert.deepEqual(notes.filter((note) => note.method === 'codeDesktop/capabilities/updated').map((note) => note.params), [{ capabilities: { perTokenBilling: false } }])
        await bridge.readRateLimits()
        assert.equal(notes.filter((note) => note.method === 'codeDesktop/capabilities/updated').length, 1, 'said once per change')
        fs.rmSync(path.join(bridge.config.runtimeDir, 'rate-limits.json'))
        await bridge.readRateLimits()
        assert.deepEqual(notes.filter((note) => note.method === 'codeDesktop/capabilities/updated').at(-1).params, { capabilities: { perTokenBilling: true } })
      } else assert.fail('the captured limits file was not read as a bucket')
    } finally { await bridge.stop() }
  }
  // Captured before this connection: said at initialize, with no request to OpenCode.
  {
    const ctx = await v2Bridge()
    const { bridge, fake, notes } = ctx
    try {
      fs.mkdirSync(bridge.config.runtimeDir, { recursive: true })
      fs.writeFileSync(path.join(bridge.config.runtimeDir, 'rate-limits.json'), JSON.stringify(limits(Date.now())))
      const sent = fake.state.requests.length
      const first = await bridge.handle('initialize', { clientInfo: { name: 'test' } })
      assert.equal(first.capabilities.perTokenBilling, false)
      assert.equal(fake.state.requests.length, sent)
      assert.equal(notes.filter((note) => note.method === 'codeDesktop/capabilities/updated').length, 0)
    } finally { await bridge.stop() }
  }
})

// ------------------------------------------------------------------ P2-23

test('P2-23: a turn the core stopped under between two steps reads interrupted live and after a reload', async () => {
  const home = tmp()
  const ctx = await v2Bridge({ home })
  const { bridge, fake, notes } = ctx
  let sid
  let turnId
  try {
    const started = await startTurn(ctx)
    sid = started.sid
    turnId = started.turn.id
    const { e } = started
    e('session.tool.input.started', { assistantMessageID: 'msg_a1', id: 'call_1', name: 'read' })
    e('session.tool.called', { assistantMessageID: 'msg_a1', id: 'call_1', input: { path: '/w/a.txt' }, executed: false })
    e('session.tool.success', { assistantMessageID: 'msg_a1', id: 'call_1', content: [{ type: 'text', text: 'x' }], executed: false })
    e('session.step.ended', { assistantMessageID: 'msg_a1', finish: 'tool-calls', cost: 0, tokens: TOKENS })
    await settle()
    bridge.serverExited({ code: 1, signal: null })
    await until(() => notes.some((note) => note.method === 'turn/completed'), 'turn/completed')
    const live = notes.find((note) => note.method === 'turn/completed').params.turn
    assert.equal(live.status, 'interrupted')
    assert.match(live.error.message, /stopped while this turn was running/)
    const thread = bridge.threads.get(sid)
    const projected = thread.projector.turns({ busy: false }).find((turn) => turn.id === turnId)
    const read = thread.turns().find((turn) => turn.id === turnId)
    // The history alone reads otherwise, or gives no reason: the thread reads as the turn ended live.
    assert.ok(projected.status !== 'interrupted' || !projected.error)
    assert.deepEqual(bridge.store.get(sid).turnEnds, { [turnId]: { status: 'interrupted', error: live.error, items: projected.items.length } })
    assert.equal(read.status, 'interrupted')
    assert.deepEqual(read.error, live.error)
    // The same turn running on and ending by itself forgets it.
    thread.activeTurn = { id: turnId, startedMs: Date.now(), kind: 'turn' }
    thread.finishTurn()
    assert.equal(bridge.store.get(sid).turnEnds, undefined)
  } finally {
    await bridge.stop()
  }
})

// ------------------------------------------------------------------ P2-25

test('P2-25: a runtime file written before the app\'s tools connected does not keep the session without them; a /btw fork\'s does', () => {
  const { bridge, thread } = v1Thread('ses_sticky')
  const file = path.join(bridge.config.runtimeDir, 'sessions', 'ses_sticky.json')
  const runtime = () => JSON.parse(fs.readFileSync(file, 'utf8'))
  bridge.appTools = null
  thread.writeRuntime()
  assert.equal(runtime().appTools, undefined)
  assert.equal(thread.appToolsSession(), null)
  bridge.appTools = APP_TOOLS
  assert.equal(thread.appToolsSession(), 'ses_sticky')
  thread.writeRuntime()
  assert.deepEqual(runtime().appTools, { prefix: 'code_desktop_', session: 'ses_sticky' })
  // A file that names a session keeps naming it; a /btw fork's file never gets one.
  fs.writeFileSync(file, JSON.stringify({ root: 'ses_sticky', appTools: { prefix: 'code_desktop_', session: 'ses_named' } }))
  assert.equal(thread.appToolsSession(), 'ses_named')
  fs.writeFileSync(file, JSON.stringify({ root: 'ses_sticky', sideQuestion: true }))
  assert.equal(thread.appToolsSession(), null)
  // Sessionless threads stay without, whatever the file says.
  fs.rmSync(file)
  bridge.store.update('ses_sticky', { sessionless: true })
  assert.equal(thread.appToolsSession(), null)
})

// ------------------------------------------------------------------ P2-9 (1.x)

test('P2-9 (1.x): a leading <system-reminder> block goes ahead of a slash command as its own message, not into its arguments', async () => {
  const reminder = '<system-reminder>\nThe conversation was compacted. Call mcp__code_desktop__update_plan.\n</system-reminder>'
  const run = async ({ deliver }) => {
    const { bridge, thread } = v1Thread('ses_cmd')
    bridge.threads.set('ses_cmd', thread)
    thread.model = 'anthropic/claude-x'
    const posts = []
    let n = 0
    bridge.api = async (method, route, options) => {
      if (method !== 'POST') return route === '/agent' ? [{ name: 'build', mode: 'primary', native: true }] : {}
      posts.push({ route, body: options?.body })
      const created = (id) => setImmediate(() => thread.onMessage({ id, sessionID: 'ses_cmd', role: 'user', time: { created: Date.now() } }))
      if (route === '/session/ses_cmd/prompt_async') { if (!deliver) throw new Error('no such route'); created(`msg_r${++n}`) }
      if (route === '/session/ses_cmd/command') created('msg_c1')
      return {}
    }
    const input = [{ type: 'text', text: reminder, text_elements: [] }, { type: 'text', text: '123 --fast' }, { type: 'skill', name: 'review', path: 'command:review', commandArgumentsSeparated: true }]
    const { turn } = await thread.startTurn({ threadId: 'ses_cmd', input })
    await settle()
    return { thread, posts, turn }
  }
  {
    const { thread, posts, turn } = await run({ deliver: true })
    assert.deepEqual(posts.map((post) => post.route), ['/session/ses_cmd/prompt_async', '/session/ses_cmd/command'])
    const [note, command] = posts
    assert.equal(note.body.noReply, true)
    assert.equal(note.body.parts.length, 1)
    assert.equal(note.body.parts[0].synthetic, true)
    assert.match(note.body.parts[0].text, /^<system-reminder>\nThe conversation was compacted\. Call code_desktop_update_plan\./, 'renamed for this core, as before')
    assert.equal(command.body.command, 'review')
    assert.equal(command.body.arguments, '123 --fast')
    assert.equal(turn.id, 'msg_c1', 'the command\'s message is the turn, not the reminder\'s')
    assert.equal(thread.activeTurn?.id, 'msg_c1')
    assert.equal(thread.expect.length, 0)
  }
  {
    // The reminder could not be sent on its own: it follows the arguments, so $1 is still the user's.
    const { thread, posts, turn } = await run({ deliver: false })
    const command = posts.find((post) => post.route === '/session/ses_cmd/command')
    assert.ok(command.body.arguments.startsWith('123 --fast\n\n<system-reminder>'))
    assert.equal(turn.id, 'msg_c1')
    assert.equal(thread.expect.length, 0)
  }
  {
    // No reminder: nothing but the command is posted.
    const { bridge, thread } = v1Thread('ses_cmd')
    const posts = []
    bridge.api = async (method, route, options) => {
      if (method !== 'POST') return route === '/agent' ? [{ name: 'build', mode: 'primary', native: true }] : {}
      posts.push({ route, body: options?.body })
      if (route === '/session/ses_cmd/command') setImmediate(() => thread.onMessage({ id: 'msg_c1', sessionID: 'ses_cmd', role: 'user', time: { created: Date.now() } }))
      return {}
    }
    await thread.startTurn({ threadId: 'ses_cmd', input: [{ type: 'text', text: '/review 123' }, { type: 'skill', name: 'review', path: 'command:review' }] })
    assert.deepEqual(posts.map((post) => [post.route, post.body.arguments]), [['/session/ses_cmd/command', '123']])
  }
})
