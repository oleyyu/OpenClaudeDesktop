// Audit 2026-12-08 backport to 0.1 OpenCode Bridge (1.x / MiMo):
//   P1-6   foreign thread ids (e.g. UUIDs) are refused without hitting OpenCode HTTP API
//   P1-7   open tool items re-emit item/started when declared fields change (keeping startedAtMs, stripping aggregatedOutput)
//   P2-1   timed-out or signal-killed shell commands project as failed
//   P2-9   leading <system-reminder> text parts are delivered ahead of slash commands with noReply, not concatenated into arguments
//   P2-11  replay() attributes the plan to the turn of the latest completed plan tool call and settles inProgress → pending when idle
//   P2-14  1.x failed/interrupted compaction carries status: 'failed' (and error when present) without fabricating 2.x fields on success
//   P2-19  child fileChange approval requests include childThreadId; finishTurn() withdraws only its own thread's pending asks
//   P2-22  SSE resync() catches up missed assistant parts for an active (or just-finished) turn without affecting thread/resume reload()
//   P2-23  serverExited() persists turnEnds so interrupted status & error match across reloads until the turn finishes on its own
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { PassThrough } from 'node:stream'
import { FLAVORS } from '../packages/opencode-bridge/src/flavor.js'
import { Bridge, LiveThread } from '../packages/opencode-bridge/src/index.js'
import { Projector, actorThreadId, toolItem } from '../packages/opencode-bridge/src/projection.js'

const made = []
const tmp = () => {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'ocb-audit-01-')))
  made.push(dir)
  return dir
}
test.after(() => { for (const dir of made) fs.rmSync(dir, { recursive: true, force: true }) })

const settle = (ms = 25) => new Promise((resolve) => setTimeout(resolve, ms))

function makeBridge(flavor = FLAVORS.opencode) {
  const home = tmp()
  const notes = []
  const bridge = new Bridge({
    flavor,
    binary: flavor.id === 'mimo' ? '/usr/bin/mimo' : '/usr/bin/opencode',
    stateDir: path.join(home, 'state'),
    env: { HOME: home, XDG_DATA_HOME: path.join(home, 'data'), XDG_CONFIG_HOME: path.join(home, 'xdg'), SHELL: '/bin/zsh', PATH: '/usr/bin:/bin' },
    input: new PassThrough(),
    output: new PassThrough(),
  })
  bridge.notify = (method, params) => notes.push({ method, params })
  bridge.log = () => {}
  bridge.api = async () => ({})
  return { bridge, notes, home }
}

// ------------------------------------------------------------------ P1-6

test('P1-6: foreign thread ids are refused before any HTTP request; ses* and MiMo actor ids still work', async () => {
  const { bridge } = makeBridge(FLAVORS.opencode)
  const requests = []
  bridge.api = async (method, route) => {
    requests.push(`${method} ${route}`)
    if (route === '/session/ses_ok') return { id: 'ses_ok', directory: '/w', time: { created: 1, updated: 2 } }
    if (route === '/session/ses_ok/message') return []
    if (route === '/session/status') return {}
    return {}
  }
  const foreign = '0199a6f2-5a3c-7d10-9b1e-3f6a2c4d5e6f'
  assert.equal(await bridge.sessionInfo(foreign), null)
  for (const [method, params] of [
    ['thread/read', { threadId: foreign, includeTurns: true }],
    ['thread/resume', { threadId: foreign }],
    ['thread/turns/list', { threadId: foreign }],
    ['thread/items/list', { threadId: foreign }],
  ]) {
    await assert.rejects(bridge.handle(method, params), (error) => error?.data?.codexErrorInfo === 'threadNotFound', method)
  }
  await assert.rejects(bridge.historyOf(`${foreign}~actor-1`), (error) => error?.data?.codexErrorInfo === 'threadNotFound')
  assert.equal(requests.length, 0, 'zero HTTP requests sent for foreign UUIDs')

  const valid = await bridge.sessionInfo('ses_ok')
  assert.equal(valid?.id, 'ses_ok')
  const actor = await bridge.historyOf(actorThreadId('ses_ok', 'general-1'))
  assert.equal(actor.id, 'ses_ok~general-1')
  assert.ok(requests.some((r) => r === 'GET /session/ses_ok'))
})

// ------------------------------------------------------------------ P1-7

test('P1-7: emitItem re-announces open tool items when declared fields change, preserving startedAtMs and command deltas', () => {
  const { bridge, notes } = makeBridge()
  const thread = new LiveThread(bridge, { info: { id: 'ses_p17', directory: '/work' } })
  const base = { type: 'commandExecution', id: 'prt_1', processId: null, source: 'agent', exitCode: null, durationMs: null, cwd: '/work', status: 'inProgress', shell: 'bash' }
  const pending = { ...base, command: '', commandActions: [{ type: 'unknown', command: '' }], aggregatedOutput: null }
  const running = (output) => ({ ...base, command: 'ls -la', description: 'List files', commandActions: [{ type: 'unknown', command: 'ls -la' }], aggregatedOutput: output })
  thread.emitItem('turn1', pending, { done: false })
  thread.emitItem('turn1', pending, { done: false })
  thread.emitItem('turn1', running(null), { done: false })
  for (const out of ['a', 'ab', 'abc']) thread.emitItem('turn1', running(out), { done: false })
  thread.emitItem('turn1', { ...running('abc'), status: 'completed', exitCode: 0 }, { done: true })

  const mine = notes.filter((n) => n.params?.item?.id === 'prt_1' || n.params?.itemId === 'prt_1')
  assert.deepEqual(mine.map((n) => n.method), [
    'item/started',
    'item/started',
    'item/commandExecution/outputDelta',
    'item/commandExecution/outputDelta',
    'item/commandExecution/outputDelta',
    'item/completed',
  ])
  const [first, second] = mine
  assert.equal(first.params.item.command, '')
  assert.equal(second.params.item.command, 'ls -la')
  assert.equal(second.params.item.description, 'List files')
  assert.equal('aggregatedOutput' in second.params.item, false)
  assert.equal(second.params.startedAtMs, first.params.startedAtMs)

  // Sub-agent collabAgentToolCall and mcpToolCall re-announce when prompt/receiver/arguments arrive; agentMessage never re-announces.
  notes.length = 0
  const collab = (extra) => ({ type: 'collabAgentToolCall', id: 'prt_sub', tool: 'spawnAgent', status: 'inProgress', senderThreadId: 'ses_p17', receiverThreadIds: [], prompt: null, model: null, reasoningEffort: null, agentsStates: {}, ...extra })
  thread.emitItem('turn1', collab({}), { done: false })
  thread.emitItem('turn1', collab({ prompt: 'scan', description: 'Scan repo', receiverThreadIds: ['ses_child'], agentsStates: { ses_child: { status: 'running', message: null } } }), { done: false })
  thread.emitItem('turn1', collab({ prompt: 'scan', description: 'Scan repo', receiverThreadIds: ['ses_child'], agentsStates: { ses_child: { status: 'running', message: null } } }), { done: false })
  const mcp = (args) => ({ type: 'mcpToolCall', id: 'prt_mcp', server: 'gh', tool: 'list', status: 'inProgress', arguments: args, result: null, error: null, durationMs: null })
  thread.emitItem('turn1', mcp({}), { done: false })
  thread.emitItem('turn1', mcp({ repo: 'x/y' }), { done: false })
  thread.emitItem('turn1', { type: 'agentMessage', id: 'prt_msg', text: 'a' }, { done: false })
  thread.emitItem('turn1', { type: 'agentMessage', id: 'prt_msg', text: 'ab' }, { done: false })

  assert.deepEqual(notes.map((n) => [n.method, n.params.item?.id ?? n.params.itemId]), [
    ['item/started', 'prt_sub'],
    ['item/started', 'prt_sub'],
    ['item/started', 'prt_mcp'],
    ['item/started', 'prt_mcp'],
    ['item/started', 'prt_msg'],
    ['item/agentMessage/delta', 'prt_msg'],
    ['item/agentMessage/delta', 'prt_msg'],
  ])
  assert.equal(notes[1].params.startedAtMs, notes[0].params.startedAtMs)
  assert.deepEqual(notes[1].params.item.receiverThreadIds, ['ses_child'])
  assert.deepEqual(notes[3].params.item.arguments, { repo: 'x/y' })
})

// ------------------------------------------------------------------ P2-1

test('P2-1: bash/shell/exec completed with timeout or signal projects as failed', () => {
  const ctx = { threadId: 'ses_1', cwd: '/w' }
  const make = (tool, metadata) => toolItem({ id: `p_${tool}`, type: 'tool', tool, callID: 'c1', state: { status: 'completed', input: { command: 'sleep 99' }, output: 'stopped', metadata } }, ctx)
  for (const tool of ['bash', 'shell', 'exec']) {
    const timedOut = make(tool, { timeout: true })
    assert.equal(timedOut.status, 'failed', `${tool} timeout`)
    assert.equal(timedOut.exitCode, null)
    const signaled = make(tool, { signal: 'SIGKILL' })
    assert.equal(signaled.status, 'failed', `${tool} signal`)
    assert.equal(make(tool, { exit: 0, signal: '' }).status, 'completed', `${tool} empty signal + exit 0`)
    assert.equal(make(tool, { exit: 1 }).status, 'failed', `${tool} exit 1`)
  }
})

// ------------------------------------------------------------------ P2-9

test('P2-9: leading <system-reminder> text parts go ahead of slash command via noReply; fallback appends to trailing args', async () => {
  const reminder = '<system-reminder>\nWorkflow reminder context.\n</system-reminder>'
  const run = async ({ deliver, input }) => {
    const { bridge } = makeBridge()
    const thread = new LiveThread(bridge, { info: { id: 'ses_cmd', directory: '/work' } })
    bridge.threads.set('ses_cmd', thread)
    thread.model = 'anthropic/claude-x'
    const posts = []
    let n = 0
    bridge.api = async (method, route, options) => {
      if (method !== 'POST') return route === '/agent' ? [{ name: 'build', mode: 'primary', native: true }] : {}
      posts.push({ route, body: options?.body })
      const created = (id) => setImmediate(() => thread.onMessage({ id, sessionID: 'ses_cmd', role: 'user', time: { created: Date.now() } }))
      if (route === '/session/ses_cmd/prompt_async') { if (!deliver) throw new Error('prompt_async failed'); created(`msg_r${++n}`) }
      if (route === '/session/ses_cmd/command') created('msg_c1')
      return {}
    }
    const { turn } = await thread.startTurn({ threadId: 'ses_cmd', input })
    await settle()
    return { thread, posts, turn }
  }

  // Case 1: unseparated `/review 123 --fast` after leading <system-reminder>
  {
    const { thread, posts, turn } = await run({
      deliver: true,
      input: [
        { type: 'text', text: reminder },
        { type: 'text', text: '/review 123 --fast' },
        { type: 'skill', name: 'review', path: 'command:review' },
      ],
    })
    assert.deepEqual(posts.map((p) => p.route), ['/session/ses_cmd/prompt_async', '/session/ses_cmd/command'])
    assert.equal(posts[0].body.noReply, true)
    assert.equal(posts[0].body.parts[0].synthetic, true)
    assert.equal(posts[0].body.parts[0].text, reminder)
    assert.equal(posts[1].body.command, 'review')
    assert.equal(posts[1].body.arguments, '123 --fast')
    assert.equal(turn.id, 'msg_c1')
    assert.equal(thread.activeTurn?.id, 'msg_c1')
    assert.equal(thread.expect.length, 0)
  }

  // Case 2: separated arguments + noReply delivery failure falls back to trailing args
  {
    const { thread, posts, turn } = await run({
      deliver: false,
      input: [
        { type: 'text', text: reminder },
        { type: 'text', text: '123 --fast' },
        { type: 'skill', name: 'review', path: 'command:review', commandArgumentsSeparated: true },
      ],
    })
    const cmd = posts.find((p) => p.route === '/session/ses_cmd/command')
    assert.equal(cmd.body.arguments, `123 --fast\n\n${reminder}`)
    assert.equal(turn.id, 'msg_c1')
    assert.equal(thread.expect.length, 0)
  }

  // Case 3: no reminder posts only /command
  {
    const { posts } = await run({
      deliver: true,
      input: [{ type: 'text', text: '/review 123' }, { type: 'skill', name: 'review', path: 'command:review' }],
    })
    assert.deepEqual(posts.map((p) => [p.route, p.body.arguments]), [['/session/ses_cmd/command', '123']])
  }
})

// ------------------------------------------------------------------ P2-11

test('P2-11: replay() uses the turn of the latest completed plan tool (todowrite / MiMo task) and settles inProgress when idle', async () => {
  // OpenCode todowrite
  {
    const { bridge, notes } = makeBridge(FLAVORS.opencode)
    const thread = new LiveThread(bridge, { info: { id: 'ses_todo', directory: '/work' } })
    thread.projector.load([
      { info: { id: 'msg_u1', role: 'user', time: { created: 1000 } }, parts: [{ id: 'p_u1', type: 'text', text: 'plan it' }] },
      { info: { id: 'msg_a1', role: 'assistant', parentID: 'msg_u1', time: { created: 1001, completed: 1002 } }, parts: [
        { id: 'p_todo', type: 'tool', tool: 'todowrite', callID: 'c1', state: { status: 'completed', input: { todos: [{ content: 'one', status: 'completed' }, { content: 'two', status: 'in_progress' }, { content: 'three', status: 'pending' }] } } },
      ] },
      { info: { id: 'msg_u2', role: 'user', time: { created: 2000 } }, parts: [{ id: 'p_u2', type: 'text', text: 'thanks' }] },
      { info: { id: 'msg_a2', role: 'assistant', parentID: 'msg_u2', time: { created: 2001, completed: 2002 } }, parts: [{ id: 'p_t2', type: 'text', text: 'welcome', time: { start: 1, end: 2 } }] },
    ])
    thread.replay()
    let planNote = notes.find((n) => n.method === 'turn/plan/updated')?.params
    assert.equal(planNote.turnId, 'msg_u1')
    assert.deepEqual(planNote.plan.map((s) => s.status), ['completed', 'pending', 'pending'])

    // While active (mid-turn resume), inProgress stays inProgress
    notes.length = 0
    thread.activeTurn = { id: 'msg_u2', startedMs: 2000, kind: 'turn' }
    thread.replay()
    planNote = notes.find((n) => n.method === 'turn/plan/updated')?.params
    assert.equal(planNote.turnId, 'msg_u1')
    assert.deepEqual(planNote.plan.map((s) => s.status), ['completed', 'inProgress', 'pending'])
    thread.activeTurn = null
  }

  // MiMo tasks
  {
    const { bridge, notes } = makeBridge(FLAVORS.mimo)
    bridge.api = async (method, route) => (route === '/session/ses_mimo/task'
      ? [{ id: 'T1', status: 'done', summary: 'One' }, { id: 'T2', status: 'in_progress', summary: 'Two' }]
      : {})
    const thread = new LiveThread(bridge, { info: { id: 'ses_mimo', directory: '/work' } })
    thread.projector.load([
      { info: { id: 'msg_u1', role: 'user', time: { created: 1000 } }, parts: [{ id: 'p_u1', type: 'text', text: 'plan it' }] },
      { info: { id: 'msg_a1', role: 'assistant', parentID: 'msg_u1', time: { created: 1001, completed: 1002 } }, parts: [
        { id: 'p_task', type: 'tool', tool: 'task', callID: 'c1', state: { status: 'completed', input: { action: 'create' }, output: 'ok' } },
      ] },
      { info: { id: 'msg_u2', role: 'user', time: { created: 2000 } }, parts: [{ id: 'p_u2', type: 'text', text: 'thanks' }] },
      { info: { id: 'msg_a2', role: 'assistant', parentID: 'msg_u2', time: { created: 2001, completed: 2002 } }, parts: [{ id: 'p_t2', type: 'text', text: 'welcome', time: { start: 1, end: 2 } }] },
    ])
    thread.replay()
    await settle()
    let planNote = notes.find((n) => n.method === 'turn/plan/updated')?.params
    assert.equal(planNote.turnId, 'msg_u1')
    assert.deepEqual(planNote.plan.map((s) => s.status), ['completed', 'pending'])

    notes.length = 0
    thread.busy = true
    thread.replay()
    await settle()
    planNote = notes.find((n) => n.method === 'turn/plan/updated')?.params
    assert.equal(planNote.turnId, 'msg_u1')
    assert.deepEqual(planNote.plan.map((s) => s.status), ['completed', 'inProgress'])
  }
})

// ------------------------------------------------------------------ P2-14

test('P2-14: 1.x failed or interrupted compaction sets status: failed (with error when present) and leaves successful compaction untouched', () => {
  // Failed compaction (assistant summary step errored with 429)
  const failedMsgs = [
    { info: { id: 'msg_c', role: 'user', time: { created: 1000 } }, parts: [{ id: 'prt_c', type: 'compaction', auto: false }] },
    { info: { id: 'msg_s', role: 'assistant', parentID: 'msg_c', summary: true, time: { created: 1001, completed: 1002 }, error: { name: 'APIError', data: { message: 'Rate limit exceeded', statusCode: 429 } } }, parts: [] },
  ]
  const view = new Projector({ threadId: 'ses_c', cwd: '/w' })
  view.load(failedMsgs)
  const failedTurn = view.turns()[0]
  assert.equal(failedTurn.status, 'failed')
  const failedItem = failedTurn.items.find((i) => i.type === 'contextCompaction')
  assert.equal(failedItem.status, 'failed')
  assert.deepEqual(failedItem.error, { message: 'Rate limit exceeded' })

  // Live finishTurn matches replay
  const { bridge, notes } = makeBridge()
  const thread = new LiveThread(bridge, { info: { id: 'ses_c', directory: '/w' } })
  thread.projector.load(failedMsgs)
  thread.activeTurn = { id: 'msg_c', startedMs: 1000, kind: 'compaction' }
  thread.finishTurn()
  const liveFailed = notes.find((n) => n.method === 'item/completed' && n.params.item.type === 'contextCompaction')?.params.item
  assert.equal(liveFailed.status, 'failed')
  assert.deepEqual(liveFailed.error, { message: 'Rate limit exceeded' })

  // Aborted compaction (MessageAbortedError): failed with no error text
  view.load([
    { info: { id: 'msg_c2', role: 'user', time: { created: 1000 } }, parts: [{ id: 'prt_c2', type: 'compaction', auto: false }] },
    { info: { id: 'msg_s2', role: 'assistant', parentID: 'msg_c2', summary: true, time: { created: 1001, completed: 1002 }, error: { name: 'MessageAbortedError', data: { message: 'aborted' } } }, parts: [] },
  ])
  const abortedItem = view.turns()[0].items.find((i) => i.type === 'contextCompaction')
  assert.equal(abortedItem.status, 'failed')
  assert.equal(abortedItem.error, undefined)

  // Live turnError on compaction (e.g. POST /summarize rejected after user message)
  notes.length = 0
  thread.projector.load([
    { info: { id: 'msg_c3', role: 'user', time: { created: 1000 } }, parts: [{ id: 'prt_c3', type: 'compaction', auto: false }] },
  ])
  thread.activeTurn = { id: 'msg_c3', startedMs: 1000, kind: 'compaction' }
  thread.turnError = { message: 'Summarize HTTP 500', codexErrorInfo: 'other', additionalDetails: null, misalignment: null }
  thread.finishTurn()
  const liveErrItem = notes.find((n) => n.method === 'item/completed' && n.params.item.type === 'contextCompaction')?.params.item
  assert.equal(liveErrItem.status, 'failed')
  assert.deepEqual(liveErrItem.error, { message: 'Summarize HTTP 500' })

  // Successful 1.x compaction: no fabricated 2.x status/error, summary preserved
  view.load([
    { info: { id: 'msg_c4', role: 'user', time: { created: 1000 } }, parts: [{ id: 'prt_c4', type: 'compaction', auto: false }] },
    { info: { id: 'msg_s4', role: 'assistant', parentID: 'msg_c4', summary: true, time: { created: 1001, completed: 1002 } }, parts: [{ id: 'p_sum', type: 'text', text: 'Remembered context' }] },
  ])
  const okItem = view.turns()[0].items.find((i) => i.type === 'contextCompaction')
  assert.equal(okItem.status, undefined)
  assert.equal(okItem.error, undefined)
  assert.equal(okItem.codeDesktop.summary, 'Remembered context')
})

// ------------------------------------------------------------------ P2-19

test('P2-19: child fileChange approval includes childThreadId, and root finishTurn preserves child approvals while withdrawing its own', async () => {
  const { bridge } = makeBridge()
  const requests = []
  const abandoned = []
  const rejectors = new Map()
  let reqId = 0
  bridge.transport.request = (method, params) => {
    const id = ++reqId
    requests.push({ id, method, params })
    const promise = new Promise((_, reject) => { rejectors.set(id, reject) })
    return { id, promise }
  }
  bridge.transport.abandon = (id, why) => {
    abandoned.push({ id, why })
    rejectors.get(id)?.(new Error(why))
    rejectors.delete(id)
  }

  const root = new LiveThread(bridge, { info: { id: 'ses_root', directory: '/work' } })
  root.permission = { mode: 'ask', approvalPolicy: 'on-request', sandbox: 'workspace-write', network: false, extraRoots: [] }
  root.activeTurn = { id: 'msg_u1', startedMs: 1000, kind: 'turn' }
  root.projector.upsertMessage({ id: 'msg_a1', role: 'assistant', parentID: 'msg_u1', time: { created: 1001 } })
  root.projector.upsertPart({ id: 'prt_root_edit', sessionID: 'ses_root', messageID: 'msg_a1', type: 'tool', tool: 'edit', callID: 'call_root', state: { status: 'running', input: { filePath: '/work/root.txt', oldString: 'a', newString: 'b' } } })

  const child = new LiveThread(bridge, { info: { id: 'ses_child', parentID: 'ses_root', directory: '/work' }, root, parent: root })
  child.activeTurn = { id: 'msg_cu1', startedMs: 1100, kind: 'turn' }
  child.projector.upsertMessage({ id: 'msg_ca1', role: 'assistant', parentID: 'msg_cu1', time: { created: 1101 } })
  child.projector.upsertPart({ id: 'prt_child_edit', sessionID: 'ses_child', messageID: 'msg_ca1', type: 'tool', tool: 'edit', callID: 'call_child', state: { status: 'running', input: { filePath: '/work/child.txt', oldString: 'x', newString: 'y' } } })

  const pRoot = root.onPermission({ id: 'perm_root', permission: 'edit', patterns: ['/work/root.txt'], always: [], tool: { callID: 'call_root' } })
  const pChild = child.onPermission({ id: 'perm_child', permission: 'edit', patterns: ['/work/child.txt'], always: [], tool: { callID: 'call_child' } })
  await settle(30)

  const rootReq = requests.find((r) => r.params.itemId === 'prt_root_edit')
  const childReq = requests.find((r) => r.params.itemId === 'prt_child_edit')
  assert.equal(rootReq.method, 'item/fileChange/requestApproval')
  assert.equal('childThreadId' in rootReq.params, false)
  assert.equal(childReq.method, 'item/fileChange/requestApproval')
  assert.equal(childReq.params.childThreadId, 'ses_child')
  assert.equal(root.pending.size, 2)

  // Finishing root withdraws root's own card, leaving child's card open
  root.finishTurn()
  await pRoot
  assert.deepEqual(abandoned.map((a) => a.id), [rootReq.id])
  assert.equal(root.pending.size, 1)

  // Finishing child withdraws child's card
  child.finishTurn()
  await pChild
  assert.deepEqual(abandoned.map((a) => a.id), [rootReq.id, childReq.id])
  assert.equal(root.pending.size, 0)
})

// ------------------------------------------------------------------ P2-22

test('P2-22: SSE resync() catches up missed assistant parts for active or just-finished turns without affecting thread/resume reload()', async () => {
  const serverMessages = [
    { info: { id: 'msg_u1', role: 'user', time: { created: 1000 } }, parts: [{ id: 'p_u1', type: 'text', text: 'inspect' }] },
    { info: { id: 'msg_a1', role: 'assistant', parentID: 'msg_u1', time: { created: 1001, completed: 1005 } }, parts: [
      { id: 'p_old', sessionID: 'ses_r1', messageID: 'msg_a1', type: 'tool', tool: 'read', callID: 'c0', state: { status: 'completed', input: { filePath: '/work/old.txt' }, output: 'old' } },
      { id: 'p_read', sessionID: 'ses_r1', messageID: 'msg_a1', type: 'tool', tool: 'read', callID: 'c1', state: { status: 'completed', input: { filePath: '/work/new.txt' }, output: 'new' } },
      { id: 'p_text', sessionID: 'ses_r1', messageID: 'msg_a1', type: 'text', text: 'Found it.', time: { start: 1003, end: 1005 } },
    ] },
  ]

  // Case A: still busy on resync; already-completed p_old is skipped, missed p_read & p_text are emitted
  {
    const { bridge, notes } = makeBridge()
    const thread = new LiveThread(bridge, { info: { id: 'ses_r1', directory: '/work' } })
    bridge.threads.set('ses_r1', thread)
    thread.activeTurn = { id: 'msg_u1', startedMs: 1000, kind: 'turn' }
    thread.busy = true
    thread.items.set('p_old', { started: true, completed: true, len: 3 })
    bridge.api = async (method, route) => {
      if (route === '/session/ses_r1') return { id: 'ses_r1', directory: '/work', time: { created: 1000, updated: 1005 } }
      if (route === '/session/ses_r1/message') return serverMessages
      if (route === '/session/status') return { ses_r1: { type: 'busy' } }
      return {}
    }
    bridge.resync()
    await settle(40)
    assert.deepEqual(
      notes.filter((n) => n.method.startsWith('item/')).map((n) => `${n.method}:${n.params.item?.id ?? n.params.itemId}`),
      ['item/started:p_read', 'item/completed:p_read', 'item/started:p_text', 'item/agentMessage/delta:p_text', 'item/completed:p_text'],
    )
  }

  // Case B: turn finished during disconnect; resync catches up missed parts BEFORE emitting turn/completed
  {
    const { bridge, notes } = makeBridge()
    const thread = new LiveThread(bridge, { info: { id: 'ses_r2', directory: '/work' } })
    bridge.threads.set('ses_r2', thread)
    thread.activeTurn = { id: 'msg_u1', startedMs: 1000, kind: 'turn' }
    thread.busy = true
    thread.items.set('p_old', { started: true, completed: true, len: 3 })
    bridge.api = async (method, route) => {
      if (route === '/session/ses_r2') return { id: 'ses_r2', directory: '/work', time: { created: 1000, updated: 1005 } }
      if (route === '/session/ses_r2/message') return serverMessages
      if (route === '/session/status') return {}
      return {}
    }
    bridge.resync()
    await settle(40)
    assert.deepEqual(
      notes.filter((n) => n.method.startsWith('item/') || n.method === 'turn/completed').map((n) => `${n.method}:${n.params.item?.id ?? n.params.itemId ?? n.params.turn?.status}`),
      ['item/started:p_read', 'item/completed:p_read', 'item/started:p_text', 'item/agentMessage/delta:p_text', 'item/completed:p_text', 'turn/completed:completed'],
    )
  }

  // Case C: plain reload() (as used by thread/resume) emits no catch-up item notifications
  {
    const { bridge, notes } = makeBridge()
    const thread = new LiveThread(bridge, { info: { id: 'ses_r3', directory: '/work' } })
    thread.activeTurn = { id: 'msg_u1', startedMs: 1000, kind: 'turn' }
    thread.busy = true
    bridge.api = async (method, route) => {
      if (route === '/session/ses_r3') return { id: 'ses_r3', directory: '/work', time: { created: 1000, updated: 1005 } }
      if (route === '/session/ses_r3/message') return serverMessages
      if (route === '/session/status') return { ses_r3: { type: 'busy' } }
      return {}
    }
    await thread.reload()
    assert.deepEqual(notes.filter((n) => n.method.startsWith('item/')), [])
  }
})

// ------------------------------------------------------------------ P2-23

test('P2-23: serverExited() persists interrupted status & error in turnEnds so reloads match live, and clears when the turn finishes later', () => {
  const { bridge, notes } = makeBridge()
  const thread = new LiveThread(bridge, { info: { id: 'ses_exit', directory: '/work' } })
  bridge.threads.set('ses_exit', thread)
  const history = [
    { info: { id: 'msg_u1', role: 'user', time: { created: 1000 } }, parts: [{ id: 'p_u1', type: 'text', text: 'go' }] },
    { info: { id: 'msg_a1', role: 'assistant', parentID: 'msg_u1', time: { created: 1001, completed: 1002 }, finish: 'tool-calls' }, parts: [
      { id: 'p_r1', type: 'tool', tool: 'read', callID: 'c1', state: { status: 'completed', input: { filePath: '/work/a.txt' }, output: 'x' } },
    ] },
  ]
  thread.projector.load(history)
  thread.activeTurn = { id: 'msg_u1', startedMs: 1000, kind: 'turn' }
  thread.busy = true
  thread.turnOf.set('msg_u1', 'msg_u1')
  thread.turnOf.set('msg_a1', 'msg_u1')

  bridge.serverExited({ code: 1, signal: null })
  const live = notes.find((n) => n.method === 'turn/completed')?.params.turn
  assert.equal(live.status, 'interrupted')
  assert.match(live.error.message, /stopped while this turn was running/)

  const projected = thread.projector.turns({ busy: false }).find((t) => t.id === 'msg_u1')
  assert.equal(projected.status, 'completed')
  assert.deepEqual(bridge.store.get('ses_exit').turnEnds, {
    msg_u1: { status: 'interrupted', error: live.error, items: projected.items.length },
  })

  // Reloading into a fresh LiveThread sharing the same store reproduces the interrupted turn
  const fresh = new LiveThread(bridge, { info: { id: 'ses_exit', directory: '/work' } })
  fresh.projector.load(history)
  const replayed = fresh.turns().find((t) => t.id === 'msg_u1')
  assert.equal(replayed.status, 'interrupted')
  assert.deepEqual(replayed.error, live.error)

  // If the same turn runs on and finishes normally without forceStatus, turnEnds is cleared
  thread.activeTurn = { id: 'msg_u1', startedMs: 1000, kind: 'turn' }
  thread.finishTurn()
  assert.equal(bridge.store.get('ses_exit').turnEnds, undefined)
  assert.equal(thread.turns().find((t) => t.id === 'msg_u1').status, 'completed')
})
