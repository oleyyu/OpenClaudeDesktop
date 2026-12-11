// v0.1 fix (D1, F46): ported from next-4.16336.0/harness/tests/audit-fix-deepseek.test.mjs (P2-32).
// A continuable sub-agent (subagent_worker's default background mode) whose process died without a settled notice
// must not stay "running" forever: the cold read, the thread reopen and a resumed request header settle it as
// interrupted, unless the runtime here still runs it.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { ThreadProjector, projectHistory } from '../packages/codex-app-server/src/projection.js'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const SRC = path.join(root, 'packages/codex-app-server/src')

let seq = 0
const ev = (type, data) => ({ type, data, seq: ++seq, time: 1_000_000 + seq })
function continuableLog({ settled = false } = {}) {
  return [
    ev('turn/start', { turn: 1 }),
    ev('user/message', { id: 'u1', content: [{ type: 'text', text: 'go' }], source: { kind: 'user' } }),
    ev('tool/call', { turn: 1, step: 1, callId: 'w1', name: 'subagent_worker', arguments: JSON.stringify({ description: 'Audit deps', prompt: 'p' }) }),
    ev('subagent/catalog', { childId: 'child-1', label: 'Audit deps', mode: 'continuable' }),
    ev('tool/result', { turn: 1, step: 1, message: { toolCallId: 'w1', content: [{ type: 'text', text: 'started subagent child-1' }], isError: false } }),
    ev('turn/end', { turn: 1, reason: { kind: 'completed' } }),
    ...(settled ? [ev('user/message', { id: 's1', content: [{ type: 'text', text: 'all good' }], source: { kind: 'subagent-settled', senderSessionId: 'child-1', summary: 'completed' } })] : []),
  ]
}
const collab = (projector) => projector.turns.flatMap((turn) => turn.items).filter((item) => item.type === 'collabAgentToolCall')
const childState = (projector) => collab(projector)[0]?.agentsStates?.['child-1']?.status

test('F46 a continuable child still “running” after its process died is interrupted on cold read and on resume', () => {
  // cold read (index.js historyFor): projectHistory, then settleJobs + settleSubagents
  const cold = projectHistory(continuableLog(), { threadId: 'root' })
  assert.equal(childState(cold), 'running')
  cold.settleJobs()
  const notes = cold.settleSubagents()
  assert.equal(childState(cold), 'interrupted')
  assert.equal(collab(cold)[0].status, 'completed', 'the call itself stays completed')
  assert.deepEqual(collab(cold)[0].receiverThreadIds, ['child-1'])
  assert.equal(notes.length, 1)
  assert.equal(notes[0].method, 'item/completed')
  assert.equal(notes[0].params.item.agentsStates['child-1'].status, 'interrupted')
  assert.deepEqual(cold.settleSubagents(), [], 'settling again changes nothing')

  // resumed in a new agent: the request/header {reason: 'resume'} settles it, and the next turn leaves it alone
  const live = new ThreadProjector({ threadId: 'root' })
  for (const event of continuableLog()) live.apply(event)
  live.apply(ev('turn/start', { turn: 2 }))
  live.apply(ev('user/message', { id: 'u2', content: [{ type: 'text', text: 'status?' }], source: { kind: 'user' } }))
  const resumed = live.apply(ev('request/header', { reason: 'resume', header: { config: {} } }))
  assert.ok(resumed.some((note) => note.method === 'item/completed' && note.params.item.agentsStates?.['child-1']?.status === 'interrupted'))
  live.apply(ev('assistant/message', { turn: 2, step: 1, message: { content: [{ type: 'text', text: 'ok' }] } }))
  live.apply(ev('turn/end', { turn: 2, reason: { kind: 'completed' } }))
  assert.equal(childState(live), 'interrupted')
})

test('F46 a child that still runs here, one that settled, and a call in progress are left alone', () => {
  // the runtime still has it (index.js childAlive: a resident child thread, or its agent mid-turn)
  const alive = new ThreadProjector({ threadId: 'root', childAlive: (id) => id === 'child-1' })
  for (const event of continuableLog()) alive.apply(event)
  alive.apply(ev('request/header', { reason: 'resume', header: { config: {} } }))
  assert.deepEqual(alive.settleSubagents(), [])
  assert.equal(childState(alive), 'running')
  // …and once it is gone
  alive.settleSubagents([], undefined, () => false)
  assert.equal(childState(alive), 'interrupted')

  // a settled child keeps its outcome
  const settled = projectHistory(continuableLog({ settled: true }), { threadId: 'root' })
  const before = childState(settled)
  assert.notEqual(before, 'running')
  assert.deepEqual(settled.settleSubagents(), [])
  assert.equal(childState(settled), before)

  // a child that wakes after having been marked settles its row again
  const woken = projectHistory(continuableLog(), { threadId: 'root' })
  woken.settleSubagents()
  woken.apply(ev('user/message', { id: 's2', content: [{ type: 'text', text: 'done after all' }], source: { kind: 'subagent-settled', senderSessionId: 'child-1', summary: 'completed' } }))
  assert.equal(childState(woken), before)

  // a spawn call that has not returned yet belongs to its turn
  const open = new ThreadProjector({ threadId: 'root' })
  for (const event of continuableLog().slice(0, 4)) open.apply(event)
  assert.equal(collab(open)[0].status, 'inProgress')
  assert.deepEqual(open.settleSubagents(), [])
  assert.equal(childState(open), 'running')

  const index = fs.readFileSync(path.join(SRC, 'index.js'), 'utf8')
  assert.ok(index.includes("const childAlive = (childId) => children.has(childId) || ctx.agents?.get?.(childId)?.status === 'running'"))
  assert.equal(index.split('.settleSubagents()').length - 1, 2, 'thread open and cold read')
  assert.equal(index.split('imagePath, childAlive })').length - 1, 3, 'every projector knows which children still run')
})
