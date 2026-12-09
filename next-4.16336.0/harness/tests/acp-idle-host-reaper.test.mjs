// Unit tests for per-thread idle AgentHost reaping and stopped-host agentLogTimer cleanup
// in harness/packages/acp-bridge/src/server.js.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { PassThrough } from 'node:stream'
import { DatabaseSync } from 'node:sqlite'
import { LineTransport } from '../packages/acp-bridge/src/transport.js'
import { adapterById } from '../packages/acp-bridge/src/agents/index.js'
import { serve } from '../packages/acp-bridge/src/server.js'

const tmp = () => fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'acp-idle-reaper-test-')))
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

function pidAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false
  try {
    process.kill(pid, 0)
    return true
  } catch (err) {
    return err?.code === 'EPERM'
  }
}

async function waitFor(predicate, timeoutMs = 8000, label = 'condition') {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    const res = await predicate()
    if (res) return res
    await sleep(20)
  }
  throw new Error(`Timed out waiting for ${label}`)
}

function encodeVarint(value) {
  const bytes = []
  let v = value >>> 0
  while (v >= 0x80) {
    bytes.push((v & 0x7f) | 0x80)
    v >>>= 7
  }
  bytes.push(v)
  return Buffer.from(bytes)
}

function protoBytes(field, payload) {
  const buf = Buffer.isBuffer(payload) ? payload : Buffer.from(String(payload), 'utf8')
  return Buffer.concat([encodeVarint((field << 3) | 2), encodeVarint(buf.length), buf])
}

function makeRunWorkflowPayload(callId, agents = []) {
  const call = Buffer.concat([protoBytes(1, callId), protoBytes(2, 'run_workflow')])
  const step = protoBytes(4, call)
  const parts = [protoBytes(5, step)]
  if (agents.length) {
    const agentBlocks = agents.map(([id, label]) =>
      protoBytes(4, Buffer.concat([protoBytes(1, id), protoBytes(2, label), protoBytes(3, 'self')])),
    )
    const view = protoBytes(140, protoBytes(2, protoBytes(3, protoBytes(10, Buffer.concat(agentBlocks)))))
    parts.push(view)
  }
  return Buffer.concat(parts)
}

function writeFakeAcpAgent(root, { loadSession = true, replayOnLoad = false, askPermissionOnFirstPrompt = false } = {}) {
  const rpcLogFile = path.join(root, 'agent-rpc.jsonl')
  const scriptPath = path.join(root, 'fake-acp-agent.mjs')
  fs.writeFileSync(
    scriptPath,
    `#!/usr/bin/env node
import fs from 'node:fs'
import readline from 'node:readline'

const rpcLogFile = ${JSON.stringify(rpcLogFile)}
const loadSession = ${JSON.stringify(loadSession)}
const replayOnLoad = ${JSON.stringify(replayOnLoad)}
const askPermissionOnFirstPrompt = ${JSON.stringify(askPermissionOnFirstPrompt)}
const counterFile = ${JSON.stringify(path.join(root, 'prompt-count.txt'))}

const send = (obj) => process.stdout.write(JSON.stringify(obj) + '\\n')
const record = (entry) => fs.appendFileSync(rpcLogFile, JSON.stringify({ pid: process.pid, at: Date.now(), ...entry }) + '\\n')

let pendingPrompt = null

readline.createInterface({ input: process.stdin }).on('line', (line) => {
  if (!line.trim()) return
  const msg = JSON.parse(line)
  if (msg.method) record({ method: msg.method, sessionId: msg.params?.sessionId ?? null })

  if (msg.method === 'initialize') {
    return send({
      jsonrpc: '2.0',
      id: msg.id,
      result: { protocolVersion: 1, agentCapabilities: { loadSession }, authMethods: [] },
    })
  }
  if (msg.method === 'session/new') {
    return send({ jsonrpc: '2.0', id: msg.id, result: { sessionId: 'idle-reap-sess-1' } })
  }
  if (msg.method === 'session/load') {
    const sid = msg.params.sessionId
    if (replayOnLoad) {
      send({
        jsonrpc: '2.0',
        method: 'session/update',
        params: { sessionId: sid, update: { sessionUpdate: 'user_message_chunk', content: { type: 'text', text: 'replayed user' } } },
      })
      send({
        jsonrpc: '2.0',
        method: 'session/update',
        params: { sessionId: sid, update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'replayed reply' } } },
      })
    }
    return send({ jsonrpc: '2.0', id: msg.id, result: {} })
  }
  if (msg.method === 'session/prompt') {
    const prev = fs.existsSync(counterFile) ? Number(fs.readFileSync(counterFile, 'utf8')) || 0 : 0
    const turnNo = prev + 1
    fs.writeFileSync(counterFile, String(turnNo))
    const sid = msg.params.sessionId
    if (askPermissionOnFirstPrompt && turnNo === 1) {
      pendingPrompt = { id: msg.id, sid, turnNo }
      send({
        jsonrpc: '2.0',
        id: 501,
        method: 'session/request_permission',
        params: {
          sessionId: sid,
          toolCall: { toolCallId: 'perm-call-1', title: 'Run echo', kind: 'execute', status: 'pending', rawInput: { command: 'echo ok' } },
          options: [
            { optionId: 'allow_once', kind: 'allow_once', name: 'Allow' },
            { optionId: 'reject_once', kind: 'reject_once', name: 'Reject' },
          ],
        },
      })
      return
    }
    send({
      jsonrpc: '2.0',
      method: 'session/update',
      params: { sessionId: sid, update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'reply-' + turnNo } } },
    })
    return send({ jsonrpc: '2.0', id: msg.id, result: { stopReason: 'end_turn' } })
  }
  if (msg.id === 501 && pendingPrompt) {
    const { id, sid, turnNo } = pendingPrompt
    pendingPrompt = null
    send({
      jsonrpc: '2.0',
      method: 'session/update',
      params: { sessionId: sid, update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'reply-' + turnNo } } },
    })
    return send({ jsonrpc: '2.0', id, result: { stopReason: 'end_turn' } })
  }
  if (msg.id !== undefined) {
    return send({ jsonrpc: '2.0', id: msg.id, result: {} })
  }
})
`,
    { mode: 0o755 },
  )
  const readRpcLog = () =>
    fs.existsSync(rpcLogFile)
      ? fs
          .readFileSync(rpcLogFile, 'utf8')
          .trim()
          .split('\n')
          .filter(Boolean)
          .map((line) => JSON.parse(line))
      : []
  return { scriptPath, readRpcLog }
}

function createHarness({ root, scriptPath, adapter, hostIdleMs, extraEnv = {}, onRequest = async () => ({}) }) {
  const toServer = new PassThrough()
  const toClient = new PassThrough()
  const notes = []
  const server = serve({
    input: toServer,
    output: toClient,
    adapter,
    ...(hostIdleMs !== undefined ? { hostIdleMs } : {}),
    log: () => {},
    env: {
      PATH: process.env.PATH,
      HOME: root,
      CODE_DESKTOP_AGENT_BINARY: scriptPath,
      CODE_DESKTOP_AGENT_VERSION: '1.5.21',
      CODE_DESKTOP_BRIDGE_STATE: path.join(root, 'state'),
      ...extraEnv,
    },
  })
  const client = new LineTransport(toClient, toServer, {
    onRequest,
    onNotification: (method, params) => notes.push({ method, params }),
    log: () => {},
  })
  client.start()
  const call = (method, params = {}) => client.call(method, params, 15000)
  return { server, client, call, notes }
}

test('1) subscribed session with completed turn reaps idle AgentHost after hostIdleMs, stays idle with history intact, and transparently restarts via session/load on next turn/start', async () => {
  const root = tmp()
  const { scriptPath, readRpcLog } = writeFakeAcpAgent(root, { loadSession: true, replayOnLoad: true })
  const base = adapterById('antigravity')
  const adapter = { ...base, spareHost: false }
  const { server, call, notes } = createHarness({ root, scriptPath, adapter, hostIdleMs: 120 })

  try {
    await call('initialize', {})
    const { thread } = await call('thread/start', { cwd: root })

    const diag0 = await call('codeDesktop/diagnostics')
    const pid1 = diag0.threads.find((t) => t.id === thread.id)?.pid
    assert.ok(Number.isInteger(pid1) && pid1 > 0, 'initial AgentHost pid must be running')

    // Brand-new empty thread/start before first prompt should not kill its fresh session/new host prematurely.
    await sleep(220)
    const diagBeforeTurn1 = await call('codeDesktop/diagnostics')
    assert.equal(
      diagBeforeTurn1.threads.find((t) => t.id === thread.id)?.pid,
      pid1,
      'empty brand-new thread before first turn keeps its session/new host',
    )

    // Turn 1 completes.
    const { turn: turn1 } = await call('turn/start', {
      threadId: thread.id,
      input: [{ type: 'text', text: 'hello turn 1', text_elements: [] }],
    })
    await waitFor(() => notes.some((n) => n.method === 'turn/completed' && n.params.turn?.id === turn1.id), 8000, 'turn 1 completion')

    // Wait for idle host reaper to stop the child process while session stays subscribed.
    await waitFor(async () => {
      const diag = await call('codeDesktop/diagnostics')
      const entry = diag.threads.find((t) => t.id === thread.id)
      return entry && entry.pid === null && !pidAlive(pid1)
    }, 5000, 'idle AgentHost reap after turn 1')

    // Session stays loaded/subscribed in threads map with status 'idle', intact history, and zero error notifications.
    const diagIdle = await call('codeDesktop/diagnostics')
    assert.equal(diagIdle.liveThreads, 1)
    assert.equal(notes.some((n) => n.method === 'error'), false, 'idle reap must not emit error notifications')

    const readAfterReap = await call('thread/read', { threadId: thread.id, includeTurns: true })
    assert.equal(readAfterReap.thread.status.type, 'idle')
    assert.equal(readAfterReap.thread.turns.length, 1)
    const turn1Msg = readAfterReap.thread.turns[0].items.find((item) => item.type === 'agentMessage')
    assert.equal(turn1Msg?.text, 'reply-1')

    // Turn 2 transparently restarts a fresh AgentHost via session/load and completes without duplicating Turn 1.
    const { turn: turn2 } = await call('turn/start', {
      threadId: thread.id,
      input: [{ type: 'text', text: 'hello turn 2', text_elements: [] }],
    })
    await waitFor(() => notes.some((n) => n.method === 'turn/completed' && n.params.turn?.id === turn2.id), 8000, 'turn 2 completion')

    const diagTurn2 = await call('codeDesktop/diagnostics')
    const pid2 = diagTurn2.threads.find((t) => t.id === thread.id)?.pid
    // pid2 is either still alive (within 120ms) or already reaped; check rpcLog to confirm fresh PID & session/load.
    if (pid2 !== null) assert.notEqual(pid2, pid1, 'restarted host must run in a new child process')

    const rpcs = readRpcLog()
    const loadCalls = rpcs.filter((entry) => entry.method === 'session/load' && entry.sessionId === thread.id)
    assert.equal(loadCalls.length, 1, 'restarted host must reopen conversation via session/load')
    assert.notEqual(loadCalls[0].pid, pid1, 'session/load must run on the newly spawned AgentHost process')

    const readAfterTurn2 = await call('thread/read', { threadId: thread.id, includeTurns: true })
    assert.equal(readAfterTurn2.thread.status.type, 'idle')
    assert.equal(readAfterTurn2.thread.turns.length, 2, 'history must contain Turn 1 and Turn 2 without duplicate replay turns')
    assert.equal(readAfterTurn2.thread.turns[0].items.find((i) => i.type === 'agentMessage')?.text, 'reply-1')
    assert.equal(readAfterTurn2.thread.turns[1].items.find((i) => i.type === 'agentMessage')?.text, 'reply-2')
  } finally {
    await server.shutdown()
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('2a) idle reaper does NOT stop host during pending approval, active turn, or keepLoaded schedule, and reaps after work finishes', async () => {
  const root = tmp()
  const { scriptPath } = writeFakeAcpAgent(root, { loadSession: true, askPermissionOnFirstPrompt: true })

  let scheduleActive = false
  let refreshCount = 0
  const base = adapterById('antigravity')
  const adapter = {
    ...base,
    spareHost: false,
    keepLoaded: () => scheduleActive,
    refreshBackground: async () => {
      refreshCount += 1
    },
  }

  let releaseApproval
  const approvalGate = new Promise((resolve) => {
    releaseApproval = resolve
  })
  let sawApprovalRequest = false

  const { server, call, notes } = createHarness({
    root,
    scriptPath,
    adapter,
    hostIdleMs: 100,
    onRequest: async (method) => {
      if (method === 'item/commandExecution/requestApproval') {
        sawApprovalRequest = true
        await approvalGate
        return { decision: 'accept' }
      }
      return {}
    },
  })

  try {
    await call('initialize', {})
    const { thread } = await call('thread/start', { cwd: root, codeDesktop: { permissionMode: 'ask' } })
    const pid1 = (await call('codeDesktop/diagnostics')).threads.find((t) => t.id === thread.id)?.pid
    assert.ok(Number.isInteger(pid1) && pid1 > 0)

    // Start Turn 1, which pauses on a pending command approval.
    const { turn: turn1 } = await call('turn/start', {
      threadId: thread.id,
      input: [{ type: 'text', text: 'needs approval', text_elements: [] }],
    })
    await waitFor(() => sawApprovalRequest, 5000, 'approval request')

    // Wait > 3 * hostIdleMs while turn + approval are pending: host MUST NOT be reaped.
    await sleep(340)
    assert.equal(
      (await call('codeDesktop/diagnostics')).threads.find((t) => t.id === thread.id)?.pid,
      pid1,
      'host must stay alive while turn / pending approval is active',
    )
    assert.equal(pidAlive(pid1), true)

    // Activate keepLoaded (e.g. active schedule timer/cron) BEFORE releasing approval so turn ends with keepLoaded=true.
    scheduleActive = true
    releaseApproval()
    await waitFor(() => notes.some((n) => n.method === 'turn/completed' && n.params.turn?.id === turn1.id), 5000, 'turn 1 completion')

    // Wait > 3 * hostIdleMs while keepLoaded is true: host MUST stay alive and refreshBackground must be checked.
    const refreshBefore = refreshCount
    await sleep(340)
    assert.equal(
      (await call('codeDesktop/diagnostics')).threads.find((t) => t.id === thread.id)?.pid,
      pid1,
      'host must stay alive while keepLoaded background schedule is active',
    )
    assert.equal(pidAlive(pid1), true)
    assert.ok(refreshCount > refreshBefore, 'idle timer must invoke refreshBackground before checking keepLoaded')

    // Once keepLoaded schedule finishes, the idle reaper reaps the host after hostIdleMs.
    scheduleActive = false
    await waitFor(async () => {
      const diag = await call('codeDesktop/diagnostics')
      const entry = diag.threads.find((t) => t.id === thread.id)
      return entry && entry.pid === null && !pidAlive(pid1)
    }, 5000, 'idle reap after keepLoaded schedule finishes')
  } finally {
    releaseApproval?.()
    await server.shutdown()
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('2b) idle reaper does NOT stop host while a detached background workflow is running, and reaps after workflow finishes', async () => {
  const root = tmp()
  const agyHome = path.join(root, '.gemini', 'antigravity-cli', 'conversations')
  fs.mkdirSync(agyHome, { recursive: true })
  const sessionId = '33333333-4444-4555-8666-777777777777'
  const wfAgentId = 'cccccccc-1111-4222-8333-444444444444'
  const dbFile = path.join(agyHome, `${sessionId}.db`)

  const db = new DatabaseSync(dbFile)
  db.exec('CREATE TABLE steps (idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, step_payload BLOB, metadata BLOB)')
  db.close()

  const finishWfFlag = path.join(root, 'finish-wf')
  const wfPayloadHex = makeRunWorkflowPayload('wf-call-bg', [[wfAgentId, 'Worker']]).toString('hex')
  const fakeAgy = path.join(root, 'fake-agy-wf.mjs')
  fs.writeFileSync(
    fakeAgy,
    `#!/usr/bin/env node
import fs from 'node:fs'
import readline from 'node:readline'
import { DatabaseSync } from 'node:sqlite'

const dbFile = ${JSON.stringify(dbFile)}
const sessionId = ${JSON.stringify(sessionId)}
const finishWfFlag = ${JSON.stringify(finishWfFlag)}
const wfPayload = Buffer.from(${JSON.stringify(wfPayloadHex)}, 'hex')

const send = (obj) => process.stdout.write(JSON.stringify(obj) + '\\n')
let openPromptId = null
let wfStepIdx = 0
let stepIdx = 0

function withDb(fn) {
  const db = new DatabaseSync(dbFile)
  try { return fn(db) } finally { db.close() }
}

const pollTimer = setInterval(() => {
  if (fs.existsSync(finishWfFlag)) {
    fs.unlinkSync(finishWfFlag)
    withDb((db) => {
      db.prepare('UPDATE steps SET status = 3 WHERE idx = ?').run(wfStepIdx)
    })
    send({
      jsonrpc: '2.0',
      method: 'session/update',
      params: {
        sessionId,
        update: {
          sessionUpdate: 'tool_call_update',
          toolCallId: 'wf-call-bg',
          status: 'completed',
          content: [{ type: 'content', content: { type: 'text', text: 'Workflow done.' } }],
        },
      },
    })
    if (openPromptId !== null) {
      const id = openPromptId
      openPromptId = null
      send({ jsonrpc: '2.0', id, result: { stopReason: 'end_turn' } })
    }
  }
}, 25)
pollTimer.unref?.()

readline.createInterface({ input: process.stdin }).on('line', (line) => {
  if (!line.trim()) return
  const msg = JSON.parse(line)
  if (msg.method === 'initialize') {
    return send({ jsonrpc: '2.0', id: msg.id, result: { protocolVersion: 1, agentCapabilities: { loadSession: true }, authMethods: [] } })
  }
  if (msg.method === 'session/new') {
    return send({ jsonrpc: '2.0', id: msg.id, result: { sessionId } })
  }
  if (msg.method === 'session/load') {
    return send({ jsonrpc: '2.0', id: msg.id, result: {} })
  }
  if (msg.method === 'session/prompt') {
    openPromptId = msg.id
    withDb((db) => {
      wfStepIdx = ++stepIdx
      db.prepare('INSERT INTO steps (idx, step_type, status, step_payload) VALUES (?, 132, 2, ?)').run(wfStepIdx, wfPayload)
      db.prepare('INSERT INTO steps (idx, step_type, status) VALUES (?, 15, 3)').run(++stepIdx)
    })
    send({
      jsonrpc: '2.0',
      method: 'session/update',
      params: {
        sessionId,
        update: {
          sessionUpdate: 'tool_call',
          toolCallId: 'wf-call-bg',
          _meta: { toolName: 'run_workflow' },
          title: 'Run run_workflow',
          kind: 'other',
          status: 'in_progress',
          rawInput: { Description: 'BG Workflow', Script: 'phase("Work")\\n' },
        },
      },
    })
    send({
      jsonrpc: '2.0',
      method: 'session/update',
      params: { sessionId, update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'Workflow detached.' } } },
    })
    return
  }
  if (msg.id !== undefined) send({ jsonrpc: '2.0', id: msg.id, result: {} })
})
`,
    { mode: 0o755 },
  )

  const base = adapterById('antigravity')
  const adapter = { ...base, spareHost: false }
  const { server, call, notes } = createHarness({ root, scriptPath: fakeAgy, adapter, hostIdleMs: 120 })

  try {
    await call('initialize', {})
    const { thread } = await call('thread/start', { cwd: root })
    const pid1 = (await call('codeDesktop/diagnostics')).threads.find((t) => t.id === thread.id)?.pid
    assert.ok(Number.isInteger(pid1) && pid1 > 0)

    const { turn: turn1 } = await call('turn/start', {
      threadId: thread.id,
      input: [{ type: 'text', text: 'start detached workflow', text_elements: [] }],
    })
    await waitFor(() => notes.some((n) => n.method === 'turn/completed' && n.params.turn?.id === turn1.id), 8000, 'turn 1 detach')

    // Main thread is idle, but detached workflow is actively running in background: host MUST NOT be reaped.
    await sleep(380)
    assert.equal(
      (await call('codeDesktop/diagnostics')).threads.find((t) => t.id === thread.id)?.pid,
      pid1,
      'host must stay alive while detached workflow is running',
    )
    assert.equal(pidAlive(pid1), true)

    // Complete the detached workflow -> host must be reaped after hostIdleMs.
    fs.writeFileSync(finishWfFlag, '1')
    await waitFor(async () => {
      const diag = await call('codeDesktop/diagnostics')
      const entry = diag.threads.find((t) => t.id === thread.id)
      return entry && entry.pid === null && !pidAlive(pid1)
    }, 5000, 'idle reap after detached workflow finishes')
  } finally {
    await server.shutdown()
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('3) agent whose host does NOT advertise load capability (!host.can("load")) or CODE_DESKTOP_ACP_HOST_IDLE_MS=0 is NOT reaped while subscribed', async () => {
  const root = tmp()
  const { scriptPath } = writeFakeAcpAgent(root, { loadSession: false })
  const base = adapterById('antigravity')
  const adapter = { ...base, spareHost: false }
  const { server, call, notes } = createHarness({ root, scriptPath, adapter, hostIdleMs: 100 })

  try {
    await call('initialize', {})
    const { thread } = await call('thread/start', { cwd: root })
    const pid1 = (await call('codeDesktop/diagnostics')).threads.find((t) => t.id === thread.id)?.pid
    assert.ok(Number.isInteger(pid1) && pid1 > 0)

    const { turn: turn1 } = await call('turn/start', {
      threadId: thread.id,
      input: [{ type: 'text', text: 'hello non-reloadable', text_elements: [] }],
    })
    await waitFor(() => notes.some((n) => n.method === 'turn/completed' && n.params.turn?.id === turn1.id), 8000, 'turn 1 completion')

    // Wait > 3 * hostIdleMs: since !host.can('load'), the host must NEVER be reaped while subscribed.
    await sleep(360)
    const diag = await call('codeDesktop/diagnostics')
    assert.equal(diag.threads.find((t) => t.id === thread.id)?.pid, pid1, 'non-loadable host must stay alive')
    assert.equal(pidAlive(pid1), true)
  } finally {
    await server.shutdown()
    fs.rmSync(root, { recursive: true, force: true })
  }

  // Also verify adapter.hasSavedSession guard: host is not reaped until savedSession(thread) is true.
  let hasSaved = false
  const rootUnsaved = tmp()
  const { scriptPath: unsavedScript } = writeFakeAcpAgent(rootUnsaved, { loadSession: true })
  const harnessUnsaved = createHarness({
    root: rootUnsaved,
    scriptPath: unsavedScript,
    adapter: { ...adapter, hasSavedSession: () => hasSaved },
    hostIdleMs: 100,
  })
  try {
    await harnessUnsaved.call('initialize', {})
    const { thread } = await harnessUnsaved.call('thread/start', { cwd: rootUnsaved })
    const pid = (await harnessUnsaved.call('codeDesktop/diagnostics')).threads.find((t) => t.id === thread.id)?.pid
    const { turn } = await harnessUnsaved.call('turn/start', {
      threadId: thread.id,
      input: [{ type: 'text', text: 'unsaved session turn', text_elements: [] }],
    })
    await waitFor(
      () => harnessUnsaved.notes.some((n) => n.method === 'turn/completed' && n.params.turn?.id === turn.id),
      8000,
      'unsaved session turn completion',
    )
    await sleep(260)
    assert.equal(
      (await harnessUnsaved.call('codeDesktop/diagnostics')).threads.find((t) => t.id === thread.id)?.pid,
      pid,
      'host must not be reaped when adapter.hasSavedSession returns false',
    )
  } finally {
    await harnessUnsaved.server.shutdown()
    fs.rmSync(rootUnsaved, { recursive: true, force: true })
  }

  // Also verify CODE_DESKTOP_ACP_HOST_IDLE_MS=0 disables idle reaping even when loadSession is true.
  const rootDisabled = tmp()
  const { scriptPath: loadableScript } = writeFakeAcpAgent(rootDisabled, { loadSession: true })
  const harnessDisabled = createHarness({
    root: rootDisabled,
    scriptPath: loadableScript,
    adapter,
    extraEnv: { CODE_DESKTOP_ACP_HOST_IDLE_MS: '0' },
  })
  try {
    await harnessDisabled.call('initialize', {})
    const { thread } = await harnessDisabled.call('thread/start', { cwd: rootDisabled })
    const pid = (await harnessDisabled.call('codeDesktop/diagnostics')).threads.find((t) => t.id === thread.id)?.pid
    const { turn } = await harnessDisabled.call('turn/start', {
      threadId: thread.id,
      input: [{ type: 'text', text: 'disabled reaper', text_elements: [] }],
    })
    await waitFor(
      () => harnessDisabled.notes.some((n) => n.method === 'turn/completed' && n.params.turn?.id === turn.id),
      8000,
      'turn completion with CODE_DESKTOP_ACP_HOST_IDLE_MS=0',
    )
    await sleep(250)
    assert.equal((await harnessDisabled.call('codeDesktop/diagnostics')).threads.find((t) => t.id === thread.id)?.pid, pid)
  } finally {
    await harnessDisabled.server.shutdown()
    fs.rmSync(rootDisabled, { recursive: true, force: true })
  }
})

test('4) thread.agentLogTimer (400ms setInterval) is cleared when stopHost stops the host and re-armed when the host restarts on the next turn', async (t) => {
  const realSetInterval = globalThis.setInterval
  const realClearInterval = globalThis.clearInterval
  const active400msTimers = new Set()
  let total400msCreated = 0

  globalThis.setInterval = function patchedSetInterval(fn, delay, ...args) {
    const handle = realSetInterval.call(this, fn, delay, ...args)
    if (delay === 400) {
      total400msCreated += 1
      active400msTimers.add(handle)
    }
    return handle
  }
  globalThis.clearInterval = function patchedClearInterval(handle) {
    active400msTimers.delete(handle)
    return realClearInterval.call(this, handle)
  }
  t.after(() => {
    globalThis.setInterval = realSetInterval
    globalThis.clearInterval = realClearInterval
  })

  const root = tmp()
  const { scriptPath } = writeFakeAcpAgent(root, { loadSession: true })
  let resetCalls = 0
  let pollCalls = 0

  let holdTurn2Host = false
  const base = adapterById('antigravity')
  const adapter = {
    ...base,
    spareHost: false,
    keepLoaded: () => holdTurn2Host,
    agentTurnLog(_ctx, _thread, opts) {
      if (opts?.reset) {
        resetCalls += 1
        return []
      }
      pollCalls += 1
      return []
    },
  }

  const { server, call, notes } = createHarness({
    root,
    scriptPath,
    adapter,
    extraEnv: { CODE_DESKTOP_ACP_HOST_IDLE_MS: '120' },
  })

  try {
    await call('initialize', {})
    const { thread } = await call('thread/start', { cwd: root })

    assert.equal(active400msTimers.size, 1, 'watchAgentTurns must arm 400ms agentLogTimer on session open')
    assert.equal(resetCalls, 1)
    assert.equal(total400msCreated, 1)

    // Complete Turn 1 so the host becomes eligible for idle reaping.
    const { turn: turn1 } = await call('turn/start', {
      threadId: thread.id,
      input: [{ type: 'text', text: 'turn 1', text_elements: [] }],
    })
    await waitFor(() => notes.some((n) => n.method === 'turn/completed' && n.params.turn?.id === turn1.id), 8000, 'turn 1 completion')

    // Wait for idle reaper (stopHost) to stop the host.
    await waitFor(async () => {
      const diag = await call('codeDesktop/diagnostics')
      return diag.threads.find((entry) => entry.id === thread.id)?.pid === null
    }, 5000, 'idle host stop')

    assert.equal(active400msTimers.size, 0, 'stopHost must clearInterval(thread.agentLogTimer)')
    const pollsAtStop = pollCalls
    await sleep(500)
    assert.equal(pollCalls, pollsAtStop, 'pollAgentTurns must not fire while host is stopped')

    // Start Turn 2 while holding idle reap so we can deterministically inspect the re-armed 400ms timer and test onHostExit.
    holdTurn2Host = true
    const { turn: turn2 } = await call('turn/start', {
      threadId: thread.id,
      input: [{ type: 'text', text: 'turn 2', text_elements: [] }],
    })
    await waitFor(() => notes.some((n) => n.method === 'turn/completed' && n.params.turn?.id === turn2.id), 8000, 'turn 2 completion')

    assert.equal(resetCalls, 2, 'restarted host must reset and re-arm watchAgentTurns')
    assert.equal(total400msCreated, 2, 'a fresh 400ms agentLogTimer must be created when host restarts')
    assert.equal(active400msTimers.size, 1, 're-armed 400ms agentLogTimer is active while restarted host is alive')

    // Also verify unexpected host exit (SIGKILL) clears thread.agentLogTimer via onHostExit.
    const pid2 = (await call('codeDesktop/diagnostics')).threads.find((entry) => entry.id === thread.id)?.pid
    assert.ok(Number.isInteger(pid2) && pid2 > 0)
    process.kill(pid2, 'SIGKILL')
    await waitFor(() => active400msTimers.size === 0, 5000, 'onHostExit clearing agentLogTimer')
  } finally {
    await server.shutdown()
    assert.equal(active400msTimers.size, 0, 'shutdown leaves zero 400ms agentLogTimers')
    fs.rmSync(root, { recursive: true, force: true })
  }
})
