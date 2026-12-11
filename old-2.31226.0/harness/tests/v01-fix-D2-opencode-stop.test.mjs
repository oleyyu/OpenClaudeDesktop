// v0.1 fix group D2 (OpenCode 2.x bridge, v2/turns.js), ported from v0.3's audit-fix-v2.test.mjs:
//   F54 (v0.3 P2-23) a Stop that crosses the end of the run leaves the turn's outcome to that end, not 'interrupted'
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { EventEmitter } from 'node:events'
import { PassThrough } from 'node:stream'
import { FLAVORS, withApi } from '../packages/opencode-bridge/src/flavor.js'
import { Bridge } from '../packages/opencode-bridge/src/index.js'
import { createV2Fake, noClaude } from './fixtures/v2-fake.mjs'

const made = []
const tmp = () => { const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'ocb-v01-d2-stop-'))); made.push(dir); return dir }
test.after(() => { for (const dir of made) fs.rmSync(dir, { recursive: true, force: true }) })
const OC2 = withApi(FLAVORS.opencode, 'v2')
const MODEL = { id: 'claude-x', providerID: 'anthropic' }
const TOKENS = { input: 100, output: 20, reasoning: 5, cache: { read: 50, write: 0 } }
const tick = (ms = 20) => new Promise((resolve) => setTimeout(resolve, ms))
const until = async (condition, what = 'condition', ms = 3000) => {
  const end = Date.now() + ms
  while (!condition()) {
    if (Date.now() > end) throw new Error(`timed out waiting for ${what}`)
    await new Promise((resolve) => setTimeout(resolve, 2))
  }
}

function fakeChild() {
  const child = new EventEmitter()
  child.stdin = new PassThrough(); child.stdout = new PassThrough(); child.stderr = new PassThrough()
  child.pid = 4321; child.exitCode = null
  child.kill = (signal) => { setImmediate(() => { if (child.exitCode === null) { child.exitCode = -1; child.emit('exit', null, signal) } }); return true }
  child.stdin.on('finish', () => setImmediate(() => { if (child.exitCode === null) { child.exitCode = 0; child.emit('exit', 0, null) } }))
  setImmediate(() => child.stdout.write(JSON.stringify({ url: 'http://127.0.0.1:4096' }) + '\n'))
  return child
}

async function v2Bridge() {
  const fake = createV2Fake({ cwd: '/home' })
  fake.state.models = [{ id: 'claude-x', providerID: 'anthropic', name: 'Claude X', capabilities: { tools: true, input: ['text', 'image'], output: ['text'] }, variants: [{ id: 'high' }], cost: [{ input: 3, output: 15 }], limit: { context: 200000, output: 32000 }, enabled: true }]
  fake.state.providers = [{ id: 'anthropic', name: 'Anthropic', activation: 'enabled', package: 'aisdk:@ai-sdk/anthropic' }]
  fake.state.defaultModel = fake.state.models[0]
  fake.state.agents = [{ id: 'build', name: 'Build', mode: 'primary', permissions: [] }, { id: 'plan', name: 'Plan', mode: 'primary', permissions: [] }]
  const home = tmp()
  const bridge = new Bridge({ flavor: OC2, binary: '/opt/opencode', stateDir: path.join(home, 'state'), env: { HOME: home, XDG_DATA_HOME: path.join(home, 'data'), XDG_CONFIG_HOME: path.join(home, 'xdg'), SHELL: '/bin/zsh', PATH: '/usr/bin:/bin' }, input: new PassThrough(), output: new PassThrough() })
  bridge.v2.fetch = fake.fetch
  bridge.v2.claude = noClaude()
  bridge.v2.spawn = (command, args, options) => { fake.serve(options.env); return fakeChild() }
  bridge.v2.claimMs = 60
  bridge.v2.resyncMs = 1
  bridge.v2.stopSettleMs = 80
  const notes = []
  bridge.notify = (method, params) => notes.push({ method, params })
  bridge.log = () => {}
  await bridge.ensureServer()
  await until(() => fake.openStreams > 0, 'the event stream')
  await tick(10)
  return { bridge, fake, notes }
}

async function startThread(bridge, params = {}) {
  const { thread } = await bridge.handle('thread/start', { cwd: '/w', ...params })
  return bridge.threads.get(thread.id)
}
/** A turn started and its prompt delivered; `e` emits this session's events. */
async function runningTurn({ bridge, fake }, live, textInput = 'go') {
  const sid = live.id
  const { turn } = await bridge.handle('turn/start', { threadId: sid, input: [{ type: 'text', text: textInput }] })
  fake.state.active.add(sid)
  const e = (type, data = {}) => fake.emit(type, { sessionID: sid, ...data })
  e('session.execution.started')
  fake.deliver(sid, turn.id)
  await until(() => live.busy, 'busy')
  return { turn, e }
}

test('F54: a Stop that crosses the end of the run: the turn closes with the outcome v2 recorded, not interrupted', async () => {
  const context = await v2Bridge()
  const { bridge, fake, notes } = context
  try {
    const live = await startThread(bridge)
    const sid = live.id
    const from = notes.length
    const { turn, e } = await runningTurn(context, live)
    e('session.step.started', { assistantMessageID: 'msg_a1', agent: 'build', model: MODEL, started: 1 })
    e('session.text.started', { assistantMessageID: 'msg_a1', ordinal: 0 })
    e('session.text.ended', { assistantMessageID: 'msg_a1', ordinal: 0, text: 'Done.' })
    e('session.step.ended', { assistantMessageID: 'msg_a1', finish: 'stop', cost: 0, tokens: TOKENS })
    await tick()
    // The run is over in v2 (nothing left to interrupt); its end has not been read yet.
    fake.state.active.delete(sid)
    await bridge.handle('turn/interrupt', { threadId: sid, turnId: turn.id })
    assert.ok(live.activeTurn, 'left to the end of the run')
    e('session.execution.succeeded')
    await until(() => notes.slice(from).some((note) => note.method === 'turn/completed'), 'turn/completed')
    assert.equal(notes.slice(from).find((note) => note.method === 'turn/completed').params.turn.status, 'completed')
    await tick(150)
    assert.equal(notes.slice(from).filter((note) => note.method === 'turn/completed').length, 1)

    // The end never comes (the stream lost it): the session is read again and the turn closes anyway.
    const again = notes.length
    const second = await runningTurn(context, live, 'more')
    second.e('session.step.started', { assistantMessageID: 'msg_b1', agent: 'build', model: MODEL, started: 2 })
    second.e('session.text.started', { assistantMessageID: 'msg_b1', ordinal: 0 })
    second.e('session.text.ended', { assistantMessageID: 'msg_b1', ordinal: 0, text: 'More.' })
    await tick()
    fake.state.active.delete(sid)
    await bridge.handle('turn/interrupt', { threadId: sid, turnId: second.turn.id })
    await until(() => notes.slice(again).some((note) => note.method === 'turn/completed'), 'the turn closed without its end event')
    assert.equal(live.activeTurn, null)
  } finally { await bridge.stop() }
})

test('F54: a Stop before the prompt was delivered still closes the turn at once as interrupted', async () => {
  const context = await v2Bridge()
  const { bridge, fake, notes } = context
  try {
    const live = await startThread(bridge)
    const sid = live.id
    const from = notes.length
    const { turn } = await bridge.handle('turn/start', { threadId: sid, input: [{ type: 'text', text: 'go' }] })
    await until(() => notes.slice(from).some((note) => note.method === 'turn/started'), 'turn/started')
    await bridge.handle('turn/interrupt', { threadId: sid, turnId: turn.id })
    assert.equal(live.activeTurn, null)
    assert.equal(notes.slice(from).find((note) => note.method === 'turn/completed')?.params.turn.status, 'interrupted')
  } finally { await bridge.stop() }
})
