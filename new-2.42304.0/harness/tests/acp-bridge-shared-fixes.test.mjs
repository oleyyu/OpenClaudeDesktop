// Shared display / integration fixes ported from 0.3 (display bug D-09 withCommandOutput, D-11 rawOutput, integration bug D5):
//  - withCommandOutput fills a finished commandExecution row and leaves declined or unchanged ones alone;
//  - D-11 results an agent puts only in rawOutput reach their rows (web_search / web_fetch / dynamicToolCall / failed edit);
//  - D5 a stop while the agent is still starting: no prompt reaches the agent, the turn ends at once, the start goes on.
// The bridge runs against testing/fake-acp-agent.mjs using the antigravity adapter.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { PassThrough } from 'node:stream'
import { serve } from '../packages/acp-bridge/src/server.js'
import { LineTransport } from '../packages/acp-bridge/src/transport.js'
import { adapterById } from '../packages/acp-bridge/src/agents/index.js'
import * as projection from '../packages/acp-bridge/src/projection.js'

const completeToolItem = (...args) => projection.completeToolItem(...args)
const rawOutputText = (...args) => projection.rawOutputText(...args)
const withCommandOutput = (...args) => projection.withCommandOutput(...args)

const FAKE_AGENT = path.resolve(import.meta.dirname, '../packages/acp-bridge/testing/fake-acp-agent.mjs')
const made = []
const tmp = () => { const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'acp-shared-'))); made.push(dir); return dir }
test.after(() => { for (const dir of made) fs.rmSync(dir, { recursive: true, force: true }) })
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

function bridge({ home = tmp(), env = {} } = {}) {
  const toServer = new PassThrough()
  const toClient = new PassThrough()
  const server = serve({
    input: toServer, output: toClient, adapter: { ...adapterById('antigravity'), spareHost: false }, log: () => {},
    env: {
      PATH: process.env.PATH, HOME: home, CODE_DESKTOP_AGENT_BINARY: FAKE_AGENT, CODE_DESKTOP_AGENT_RUNNER: 'node', CODE_DESKTOP_NODE_BINARY: process.execPath,
      CODE_DESKTOP_AGENT_VERSION: '1.0.0', CODE_DESKTOP_BRIDGE_STATE: path.join(home, 'state'), CODE_DESKTOP_ACP_NO_SANDBOX: '1',
      FAKE_ACP_LOG: path.join(home, 'agent.log'), ...env,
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

// ------------------------------------------------------------ D-09

test('withCommandOutput fills a finished row and leaves a declined or unchanged one', () => {
  const row = { type: 'commandExecution', id: 'c', command: 'Shell', commandActions: [{ type: 'unknown', command: 'Shell' }], status: 'completed', exitCode: 0, aggregatedOutput: '' }
  const filled = withCommandOutput(row, { command: 'npm test', output: 'FAIL', exitCode: 1, failed: true })
  assert.deepEqual({ ...filled }, { ...row, command: 'npm test', commandActions: [{ type: 'unknown', command: 'npm test' }], status: 'failed', exitCode: 1, aggregatedOutput: 'FAIL' })
  // A live row's title holds the command: kept.
  assert.equal(withCommandOutput({ ...row, command: 'npm test [in app]' }, { command: 'npm test', output: 'ok', exitCode: 0, failed: false }).command, 'npm test [in app]')
  assert.equal(withCommandOutput({ ...row, status: 'declined' }, { output: 'x', exitCode: 1, failed: true }), null)
  assert.equal(withCommandOutput({ ...row, command: 'ls' }, { command: 'ls', output: '', exitCode: 0, failed: false }), null)
  // Text that says nothing of the run (a summary) fills only a row without output.
  assert.equal(withCommandOutput({ ...row, aggregatedOutput: 'Command exited with code: 3' }, { output: 'summary', exitCode: undefined, failed: false }), null)
})

// ------------------------------------------------------------ D-11

test('Results an agent puts only in rawOutput reach their rows', () => {
  const done = (item, raw, failed = false) => completeToolItem(item, { toolCallId: item.id, content: [], rawOutput: raw }, { failed, declined: false, durationMs: 5, cwd: '/w' })
  const search = done({ type: 'webSearch', id: 'ws', query: 'acp', status: 'inProgress' }, { text: '1. ACP spec — https://agentclientprotocol.com', details: {} })
  assert.equal(search.results, '1. ACP spec — https://agentclientprotocol.com')
  const fetchFailed = done({ type: 'webSearch', id: 'wf', query: 'x', status: 'inProgress' }, { error: 'HTTP 404 fetching https://x.test' }, true)
  assert.deepEqual(fetchFailed.error, { message: 'HTTP 404 fetching https://x.test' })
  const deployed = done({ type: 'dynamicToolCall', id: 'wd', tool: 'website_deploy', status: 'inProgress' }, { content: [{ type: 'text', text: 'Website deployed: https://site.test' }] })
  assert.deepEqual(deployed.contentItems, [{ type: 'inputText', text: 'Website deployed: https://site.test' }])
  const edit = done({ type: 'fileChange', id: 'ed', changes: [], status: 'inProgress' }, { text: 'old_string not found in a.txt' }, true)
  assert.equal(edit.status, 'failed')
  assert.deepEqual(edit.error, { message: 'old_string not found in a.txt' })
  assert.equal(rawOutputText({ details: {} }), '')
  assert.equal(rawOutputText({ message: 'boom' }, { failed: true }), 'boom')
})

// ------------------------------------------------------------ D5

test('D5: a stop while the agent is still starting sends no prompt and ends the turn at once; the next turn reuses the start', async () => {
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
    // The next message goes to the process that was starting: one start, one prompt.
    const next = await b.turn(threadId, 'hello')
    assert.equal(next.status, 'completed')
    const after = b.agentLog().slice(before).map((entry) => entry.method)
    assert.equal(after.filter((method) => method === 'initialize').length, 1, `the agent saw: ${after.join(', ')}`)
    assert.equal(after.filter((method) => method === 'session/prompt').length, 1)
  } finally { await b.close() }
})
