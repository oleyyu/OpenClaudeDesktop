// The whole Claude Code core path with nothing faked but the model: OpenClaude Desktop's client protocol →
// acp-bridge (agents/claude-code.js) → the real ACP shim (bin/claude-acp.mjs) → the scripted claude
// (testing/fake-claude.mjs, which speaks Claude Code 2.1.322's stream-json). No network.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { PassThrough } from 'node:stream'
import { serve } from '../packages/acp-bridge/src/server.js'
import { LineTransport } from '../packages/acp-bridge/src/transport.js'
import { adapterById } from '../packages/acp-bridge/src/agents/index.js'
import { forgetClaudeStatus } from '../packages/acp-bridge/src/agents/claude-code.js'

const FAKE_CLAUDE = path.resolve(import.meta.dirname, '../packages/acp-bridge/testing/fake-claude.mjs')
const claudeCode = adapterById('claude-code')

function bridge({ answer, home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'cc-chain-'))) } = {}) {
  const logFile = path.join(home, 'claude.log')
  const toServer = new PassThrough()
  const toClient = new PassThrough()
  const env = {
    PATH: `${path.dirname(process.execPath)}:/usr/bin:/bin`, HOME: home, CLAUDE_CONFIG_DIR: path.join(home, '.claude'),
    CODE_DESKTOP_ACP_AGENT: 'claude-code', CODE_DESKTOP_AGENT_BINARY: FAKE_CLAUDE, CODE_DESKTOP_AGENT_VERSION: '',
    CODE_DESKTOP_NODE_BINARY: process.execPath, CODE_DESKTOP_BRIDGE_STATE: path.join(home, 'state'), FAKE_CLAUDE_LOG: logFile,
    // Host markers that must not reach claude.
    CLAUDECODE: '1', CLAUDE_CODE_ENTRYPOINT: 'sdk-ts',
  }
  const server = serve({ input: toServer, output: toClient, env, adapter: claudeCode, log: () => {} })
  const notes = []
  const requests = []
  const waiters = []
  const client = new LineTransport(toClient, toServer, {
    onRequest: async (method, params) => { requests.push({ method, params }); return answer ? answer(method, params) : {} },
    onNotification: (method, params) => {
      notes.push({ method, params })
      for (const waiter of [...waiters]) if (waiter.test(method, params)) { waiters.splice(waiters.indexOf(waiter), 1); waiter.resolve(params) }
    },
    log: () => {},
  })
  client.start()
  const waitFor = (check, timeoutMs = 20000) => {
    const found = notes.find((note) => check(note.method, note.params))
    if (found) return Promise.resolve(found.params)
    return new Promise((resolve, reject) => {
      const waiter = { test: check, resolve }
      waiters.push(waiter)
      setTimeout(() => { if (waiters.includes(waiter)) { waiters.splice(waiters.indexOf(waiter), 1); reject(new Error('timed out waiting for a notification')) } }, timeoutMs).unref?.()
    })
  }
  const call = (method, params) => client.call(method, params, 30000)
  const turn = async (threadId, text, extra = {}) => {
    const { turn: started } = await call('turn/start', { threadId, input: [{ type: 'text', text, text_elements: [] }], ...extra })
    return (await waitFor((method, params) => method === 'turn/completed' && params.turn.id === started.id)).turn
  }
  const items = (turnId, type) => notes.filter((note) => note.method === 'item/completed' && note.params.turnId === turnId && note.params.item.type === type).map((note) => note.params.item)
  const claudeLog = () => (fs.existsSync(logFile) ? fs.readFileSync(logFile, 'utf8').trim().split('\n').filter(Boolean).map((line) => JSON.parse(line)) : [])
  return { home, call, turn, items, notes, requests, claudeLog, close: async () => { await server.shutdown(); forgetClaudeStatus() } }
}

test('full chain: a reply with thinking, usage, and the host markers stripped from claude', async () => {
  forgetClaudeStatus()
  const b = bridge()
  try {
    const init = await b.call('initialize', { clientInfo: { name: 'test', version: '1' } })
    assert.equal(init.engine, 'claude-code')
    const models = await b.call('model/list', {})
    assert.ok(models.data.length >= 2, JSON.stringify(models.data.map((m) => m.id)))
    const { thread } = await b.call('thread/start', { cwd: b.home, codeDesktop: { customization: { instructions: 'Be brief.' } } })
    const done = await b.turn(thread.id, 'hello')
    assert.equal(done.status, 'completed')
    assert.ok(b.items(done.id, 'agentMessage').map((item) => item.text).join('').length > 0)
    assert.ok(b.items(done.id, 'reasoning').length >= 1, 'thinking reaches the UI as reasoning')
    const spawned = b.claudeLog().filter((entry) => entry.argv?.includes('-p'))
    assert.ok(spawned.length >= 1)
    assert.equal(spawned[0].env.CLAUDECODE, null)
    assert.equal(spawned[0].env.CLAUDE_CODE_ENTRYPOINT, null)
    const argv = spawned.at(-1).argv
    assert.ok(argv.includes('--append-system-prompt') && argv[argv.indexOf('--append-system-prompt') + 1].startsWith('Be brief.'), argv.join(' '))
    const usage = b.notes.find((note) => note.method === 'thread/tokenUsage/updated' && note.params.threadId === thread.id)
    assert.ok(usage, 'turn usage reaches the app')
  } finally { await b.close() }
})

test('full chain: in Ask mode a Write needs approval; accept writes the file, decline does not', async () => {
  forgetClaudeStatus()
  let decision = 'accept'
  const b = bridge({ answer: (method) => (method === 'item/fileChange/requestApproval' || method === 'item/commandExecution/requestApproval' ? { decision } : {}) })
  try {
    await b.call('initialize', { clientInfo: { name: 'test', version: '1' } })
    const { thread } = await b.call('thread/start', { cwd: b.home })
    const ok = await b.turn(thread.id, 'write yes.txt', { codeDesktop: { permissionMode: 'ask' } })
    assert.equal(ok.status, 'completed')
    assert.ok(b.requests.some((request) => /requestApproval$/.test(request.method)), b.requests.map((r) => r.method).join(','))
    assert.ok(fs.existsSync(path.join(b.home, 'yes.txt')), 'accepted write lands')
    decision = 'decline'
    const no = await b.turn(thread.id, 'write no.txt', { codeDesktop: { permissionMode: 'ask' } })
    assert.equal(no.status, 'completed')
    assert.equal(fs.existsSync(path.join(b.home, 'no.txt')), false, 'declined write does not land')
  } finally { await b.close() }
})

test('full chain: the session shows up in thread/list and resumes with its history', async () => {
  forgetClaudeStatus()
  const first = bridge()
  let threadId
  try {
    await first.call('initialize', {})
    threadId = (await first.call('thread/start', { cwd: first.home })).thread.id
    await first.turn(threadId, 'hello')
  } finally { await first.close() }
  const b = bridge({ home: first.home })
  try {
    await b.call('initialize', {})
    const listed = await b.call('thread/list', {})
    assert.ok(listed.data.some((t) => t.id === threadId), JSON.stringify(listed.data.map((t) => t.id)))
    const resumed = await b.call('thread/resume', { threadId })
    const turns = resumed.thread.turns ?? []
    assert.ok(turns.length >= 1, 'history replayed')
    const next = await b.turn(threadId, 'state')
    assert.equal(next.status, 'completed')
    const lastSpawn = b.claudeLog().filter((entry) => entry.argv?.includes('-p')).at(-1)
    assert.ok(lastSpawn.argv.includes('--resume') && lastSpawn.argv.includes(threadId), lastSpawn.argv.join(' '))
  } finally { await b.close() }
})
