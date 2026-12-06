// A stop while an ACP agent is still starting (ported from 0.3 bcc22446, "ACP stop during agent start sends nothing"):
// no prompt reaches the agent, the turn ends at once, and the start goes on for the next turn.
// The bridge runs against testing/fake-acp-agent.mjs.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { PassThrough } from 'node:stream'
import { serve } from '../packages/acp-bridge/src/server.js'
import { LineTransport } from '../packages/acp-bridge/src/transport.js'
import { adapterById } from '../packages/acp-bridge/src/agents/index.js'

const FAKE_AGENT = path.resolve(import.meta.dirname, '../packages/acp-bridge/testing/fake-acp-agent.mjs')
const made = []
const tmp = () => { const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'acp-stop-'))); made.push(dir); return dir }
test.after(() => { for (const dir of made) fs.rmSync(dir, { recursive: true, force: true }) })
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

function bridge({ home = tmp(), env = {} } = {}) {
  const toServer = new PassThrough()
  const toClient = new PassThrough()
  const server = serve({
    input: toServer, output: toClient, adapter: { ...adapterById('antigravity'), spareHost: false }, log: () => {},
    env: {
      PATH: process.env.PATH, HOME: home, CODE_DESKTOP_AGENT_BINARY: FAKE_AGENT, CODE_DESKTOP_AGENT_RUNNER: 'node', CODE_DESKTOP_NODE_BINARY: process.execPath,
      CODE_DESKTOP_AGENT_VERSION: '1.5.23', CODE_DESKTOP_BRIDGE_STATE: path.join(home, 'state'), CODE_DESKTOP_ACP_NO_SANDBOX: '1',
      FAKE_ACP_NO_RESUME: '1', FAKE_ACP_LOG: path.join(home, 'agent.log'), ...env,
    },
  })
  const notes = []
  const client = new LineTransport(toClient, toServer, { onRequest: async () => ({ decision: 'accept' }), onNotification: (method, params) => notes.push({ method, params }), log: () => {} })
  client.start()
  const waitFor = async (match, timeoutMs = 15000) => {
    const end = Date.now() + timeoutMs
    for (;;) {
      const found = notes.find((note) => match(note.method, note.params))
      if (found) return found.params
      if (Date.now() > end) throw new Error('timed out waiting for a notification')
      await sleep(20)
    }
  }
  const call = (method, params) => client.call(method, params, 30000)
  const turn = async (threadId, text) => {
    const { turn: started } = await call('turn/start', { threadId, input: [{ type: 'text', text, text_elements: [] }] })
    return (await waitFor((method, params) => method === 'turn/completed' && params.turn.id === started.id)).turn
  }
  const agentLog = () => { try { return fs.readFileSync(path.join(home, 'agent.log'), 'utf8').trim().split('\n').filter(Boolean).map((line) => JSON.parse(line)) } catch { return [] } }
  return { home, notes, call, turn, waitFor, agentLog, close: () => server.shutdown() }
}

test('a stop while the agent is still starting sends no prompt and ends the turn at once; the next turn reuses the start', async () => {
  const home = tmp()
  let threadId
  const first = bridge({ home })
  try {
    await first.call('initialize', {})
    threadId = (await first.call('thread/start', { cwd: home })).thread.id
    assert.equal((await first.turn(threadId, 'hello')).status, 'completed')
  } finally { await first.close() }
  // A reopened app's first message: the new process takes 2 s to answer initialize.
  const b = bridge({ home, env: { FAKE_ACP_INIT_DELAY: '2000' } })
  try {
    await b.call('initialize', {})
    await b.call('thread/resume', { threadId, cwd: home })
    const before = b.agentLog().length
    const { turn: started } = await b.call('turn/start', { threadId, input: [{ type: 'text', text: 'hello', text_elements: [] }] })
    await sleep(300)
    const stoppedAt = Date.now()
    await b.call('turn/interrupt', { threadId, turnId: started.id })
    const done = await b.waitFor((method, params) => method === 'turn/completed' && params.turn.id === started.id)
    const tookMs = Date.now() - stoppedAt
    assert.equal(done.turn.status, 'interrupted')
    assert.ok(tookMs < 1000, `the turn ended ${tookMs} ms after the stop, not once the start finished`)
    // The start finishes (and the session opens) on its own; the stopped prompt never reaches the agent.
    await sleep(2500)
    const seen = b.agentLog().slice(before).map((entry) => entry.method)
    assert.equal(seen.includes('session/prompt'), false, `the agent saw: ${seen.join(', ')}`)
    assert.equal(seen.includes('session/cancel'), false, 'no session/cancel to an agent that has no prompt')
    assert.equal(b.notes.filter((note) => note.method === 'turn/completed' && note.params.turn.id === started.id).length, 1, 'the stopped turn completes once')
    // The next message goes to the process that was starting: one start, one prompt.
    const next = await b.turn(threadId, 'hello')
    assert.equal(next.status, 'completed')
    const after = b.agentLog().slice(before).map((entry) => entry.method)
    assert.equal(after.filter((method) => method === 'initialize').length, 1, `the agent saw: ${after.join(', ')}`)
    assert.equal(after.filter((method) => method === 'session/prompt').length, 1)
  } finally { await b.close() }
})
