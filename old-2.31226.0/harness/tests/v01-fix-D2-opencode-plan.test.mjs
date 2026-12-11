// v0.1 fix group D2 (OpenCode bridge, index.js), ported from v0.3's audit-fix-bridge-index.test.mjs:
//   F48 (v0.3 P2-12) the same plan sent again in the next turn is announced (the app settled it when the turn ended)
//   F49 (v0.3 P2-11) replay(): the plan under the turn that wrote it, nothing in progress when idle
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { PassThrough } from 'node:stream'
import { FLAVORS } from '../packages/opencode-bridge/src/flavor.js'
import { Bridge, LiveThread } from '../packages/opencode-bridge/src/index.js'

const made = []
const tmp = () => {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'ocb-v01-d2-plan-')))
  made.push(dir)
  return dir
}
test.after(() => { for (const dir of made) fs.rmSync(dir, { recursive: true, force: true }) })

const APP_TOOLS = { name: 'code_desktop', command: 'node', args: [], env: {} }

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

test('F48: the same list sent again in the next turn is announced again (the app settled it when the turn ended)', () => {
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

test('F49: replay() sends the plan under the turn whose call wrote it; idle, nothing is in progress', () => {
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
  // An idle replay does not make the next live plan look unchanged.
  begin(3)
  thread.onPart(call(3, 'continuation'))
  assert.deepEqual(planNotes(notes).at(-1), ['msg_u3', ['completed', 'inProgress', 'pending']])
  thread.finishTurn()
  // A turn is running (the thread was resumed mid-turn): the plan as the agent left it.
  thread.activeTurn = { id: 'msg_u4', startedMs: 4000, kind: 'turn' }
  notes.length = 0
  thread.replay()
  assert.deepEqual(planNotes(notes), [['msg_u3', ['completed', 'inProgress', 'pending']]])
  thread.activeTurn = null
})
