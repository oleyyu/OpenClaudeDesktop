// v0.1 fix (D1, F44): ported from next-4.16336.0/harness/tests/code-bugcheck-acp-cores-1.test.mjs (v0.3).
// code-bugcheck acp-cores-1: after the interrupt grace runs out, the old process's background stopHost must not
// withdraw (and answer "cancelled" to) the approval the next turn's new process is waiting on.
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { PassThrough } from 'node:stream'
import { adapterById } from '../packages/acp-bridge/src/agents/index.js'
import { serve } from '../packages/acp-bridge/src/server.js'
import { LineTransport } from '../packages/acp-bridge/src/transport.js'

// A scripted ACP agent (no network, no model). "freeze": one chunk, then ignores every message (session/cancel and
// session/close included) but exits on SIGTERM. "perm": asks session/request_permission, replies with the answer.
const FAKE_AGENT = String.raw`
import fs from 'node:fs'
import readline from 'node:readline'
const log = (obj) => fs.appendFileSync(process.env.FAKE_AGY_LOG, JSON.stringify({ pid: process.pid, ...obj }) + '\n')
const send = (obj) => process.stdout.write(JSON.stringify(obj) + '\n')
const chunk = (sessionId, text) => send({ jsonrpc: '2.0', method: 'session/update', params: { sessionId, update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text } } } })
let counter = 0
let frozen = false
let nextReqId = 1000
const outstanding = new Map()
const caps = { loadSession: true, promptCapabilities: { image: false, embeddedContext: false }, sessionCapabilities: { resume: {}, close: {}, list: {} } }
function request(method, params) {
  const id = nextReqId++
  send({ jsonrpc: '2.0', id, method, params })
  return new Promise((resolve) => outstanding.set(id, resolve))
}
async function onPrompt(msg) {
  const { sessionId } = msg.params
  const text = (msg.params.prompt ?? []).map((b) => b.text ?? '').join('')
  if (/^perm/.test(text)) {
    const toolCall = { toolCallId: 'call_' + (++counter), title: 'Run run_command', kind: 'execute', status: 'pending', rawInput: { CommandLine: 'rm -rf build' } }
    send({ jsonrpc: '2.0', method: 'session/update', params: { sessionId, update: { sessionUpdate: 'tool_call', ...toolCall, _meta: { toolName: 'run_command' } } } })
    const answer = await request('session/request_permission', { sessionId, toolCall, options: [{ optionId: 'allow', kind: 'allow_once', name: 'Allow' }, { optionId: 'reject', kind: 'reject_once', name: 'Reject' }] })
    log({ kind: 'permission-answer', answer })
    chunk(sessionId, 'perm:' + (answer?.outcome?.optionId ?? answer?.outcome?.outcome))
    return send({ jsonrpc: '2.0', id: msg.id, result: { stopReason: 'end_turn' } })
  }
  if (/^freeze/.test(text)) { chunk(sessionId, 'frozen'); frozen = true; process.on('SIGTERM', () => process.exit(0)); return }
  chunk(sessionId, 'ok')
  send({ jsonrpc: '2.0', id: msg.id, result: { stopReason: 'end_turn' } })
}
readline.createInterface({ input: process.stdin }).on('line', (line) => {
  if (!line.trim() || frozen) return
  const msg = JSON.parse(line)
  if (msg.method === undefined && msg.id !== undefined) { const r = outstanding.get(msg.id); outstanding.delete(msg.id); r?.(msg.result ?? { error: msg.error }); return }
  switch (msg.method) {
    case 'initialize': return send({ jsonrpc: '2.0', id: msg.id, result: { protocolVersion: 1, agentCapabilities: caps, authMethods: [] } })
    case 'session/new': return send({ jsonrpc: '2.0', id: msg.id, result: { sessionId: 'agy-' + process.pid + '-' + (++counter) } })
    case 'session/resume':
    case 'session/load': return send({ jsonrpc: '2.0', id: msg.id, result: {} })
    case 'session/list': return send({ jsonrpc: '2.0', id: msg.id, result: { sessions: [] } })
    case 'session/prompt': void onPrompt(msg); return
    default: if (msg.id !== undefined) send({ jsonrpc: '2.0', id: msg.id, result: {} })
  }
})
`

const input = (text) => [{ type: 'text', text, text_elements: [] }]

test('acp-cores-1: stale stopHost after the interrupt grace keeps the next turn\'s approval card', { timeout: 60000 }, async (t) => {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'cb-acp-cores-1-')))
  const home = path.join(root, 'home'); fs.mkdirSync(home)
  const cwd = path.join(root, 'proj'); fs.mkdirSync(cwd)
  const agent = path.join(root, 'fake-agent.mjs')
  const agentLog = path.join(root, 'agent.jsonl')
  fs.writeFileSync(agent, FAKE_AGENT)
  const toServer = new PassThrough()
  const toClient = new PassThrough()
  const notes = []
  let approval = null
  const server = serve({
    input: toServer, output: toClient, adapter: adapterById('antigravity'), log: () => {},
    env: { PATH: process.env.PATH, HOME: home, CODE_DESKTOP_AGENT_BINARY: agent, CODE_DESKTOP_AGENT_RUNNER: 'node', CODE_DESKTOP_NODE_BINARY: process.execPath, CODE_DESKTOP_AGENT_VERSION: '1.5.21', CODE_DESKTOP_BRIDGE_STATE: path.join(root, 'state'), FAKE_AGY_LOG: agentLog },
  })
  const client = new LineTransport(toClient, toServer, {
    onRequest: (method, params, id) => new Promise((resolve) => { approval = { method, params, id, resolve } }),
    onNotification: (method, params) => notes.push({ method, params }),
    log: () => {},
  })
  client.start()
  t.after(async () => {
    approval?.resolve({ decision: 'decline' })
    try { await server?.close?.() } catch {}
    toServer.end()
    fs.rmSync(root, { recursive: true, force: true })
  })
  const call = (method, params) => client.call(method, params, 30000)
  const waitFor = async (pred, ms, label) => {
    const until = Date.now() + ms
    while (Date.now() < until) { const v = pred(); if (v) return v; await new Promise((r) => setTimeout(r, 50)) }
    throw new Error(`timeout waiting for ${label}`)
  }
  const completed = (threadId, turnId) => notes.find((n) => n.method === 'turn/completed' && n.params.threadId === threadId && n.params.turn.id === turnId)
  const textOf = (threadId, turnId) => notes.filter((n) => n.method === 'item/agentMessage/delta' && n.params.threadId === threadId && n.params.turnId === turnId).map((n) => n.params.delta).join('')
  const answers = () => { try { return fs.readFileSync(agentLog, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)).filter((e) => e.kind === 'permission-answer') } catch { return [] } }

  await call('initialize', {})
  const { thread } = await call('thread/start', { cwd, codeDesktop: { permissionMode: 'ask' } })
  const t1 = await call('turn/start', { threadId: thread.id, input: input('freeze') })
  await waitFor(() => textOf(thread.id, t1.turn.id).includes('frozen'), 10000, 'frozen')
  await call('turn/interrupt', { threadId: thread.id, turnId: t1.turn.id })
  // The agent never answers the cancel: after the 10 s grace the turn ends interrupted and the process is stopped
  // in the background (session/close gets no answer for 5 s, then SIGTERM).
  await waitFor(() => completed(thread.id, t1.turn.id), 20000, 't1 completed')
  assert.equal(completed(thread.id, t1.turn.id).params.turn.status, 'interrupted')

  const t2 = await call('turn/start', { threadId: thread.id, input: input('perm') })
  await waitFor(() => approval, 15000, 'approval for t2')
  assert.equal(approval.params.turnId, t2.turn.id)
  const requestId = approval.id
  // The user reads the card for longer than the old process's stop takes (5 s close timeout + SIGTERM).
  await new Promise((r) => setTimeout(r, 7000))
  const withdrawn = notes.find((n) => n.method === 'serverRequest/resolved' && n.params.requestId === requestId)
  assert.equal(withdrawn, undefined, 'the new turn\'s approval card was withdrawn by the old process\'s stop')
  assert.deepEqual(answers(), [], 'the new process got an answer the user never gave')

  approval.resolve({ decision: 'accept' })
  await waitFor(() => completed(thread.id, t2.turn.id), 15000, 't2 completed')
  assert.equal(completed(thread.id, t2.turn.id).params.turn.status, 'completed')
  assert.equal(textOf(thread.id, t2.turn.id), 'perm:allow')
})
