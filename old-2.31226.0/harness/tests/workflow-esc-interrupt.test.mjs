// Regression tests for Bug 1 ("按下esc 后台Dynamic Workflow也停了"):
// Pressing Esc (`turn/interrupt`) must ONLY interrupt an active foreground turn and NEVER stop or corrupt a
// background/detached Dynamic Workflow across acp-bridge (Antigravity `ForceStopTree` protection, detached workflow
// follow-up turns, spontaneous agentTurns, immediate pre-timer Esc, explicit workflow card Stop), opencode-bridge,
// and codex-app-server.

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

const tmp = () => fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'wf-esc-test-')))
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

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

/** Encodes a `STEP_RUN_COMMAND` (132) `step_payload` naming `callId` + `run_workflow` (proto path 5 -> 4 -> {1, 2}). */
function makeRunWorkflowPayload(callId) {
  const call = Buffer.concat([protoBytes(1, callId), protoBytes(2, 'run_workflow')])
  const step = protoBytes(4, call)
  return protoBytes(5, step)
}

async function waitFor(predicate, timeoutMs = 8000) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    const res = predicate()
    if (res) return res
    await sleep(20)
  }
  throw new Error('Timed out waiting for condition')
}

test('Antigravity ACP: follow-up turn detaches while run_workflow runs, and mid-turn Esc interrupts ONLY the foreground turn without triggering ForceStopTree', async () => {
  const root = tmp()
  const agyHome = path.join(root, '.gemini', 'antigravity-cli', 'conversations')
  fs.mkdirSync(agyHome, { recursive: true })
  const sessionId = '11111111-2222-4333-8444-555555555555'
  const workflowAgentId = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee'
  const dbFile = path.join(agyHome, `${sessionId}.db`)

  const db = new DatabaseSync(dbFile)
  db.exec('CREATE TABLE steps (idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, step_payload BLOB, metadata BLOB)')
  db.close()

  const cancelFlag = path.join(root, 'cancel-received')
  const finishWfFlag = path.join(root, 'finish-workflow')
  const turn3PermFlag = path.join(root, 'send-turn3-perm')
  const turn3PermResultFile = path.join(root, 'turn3-perm-result.json')
  const wfPermFlag = path.join(root, 'send-wf-perm')
  const wfPermResultFile = path.join(root, 'wf-perm-result.json')
  const wfCallPayloadHex = makeRunWorkflowPayload('wf-call-1').toString('hex')

  // Fake `agy acp` binary that faithfully models `agy 1.5.21`:
  // - `session/prompt` stays open while background `run_workflow` step (132) is RUNNING (status 2).
  // - A new `session/prompt` preempts the open `session/prompt` waiter WITHOUT killing background tasks.
  // - ANY `session/cancel` invokes `ForceStopTree` (`killBackgroundTasks = true`), cancelling `wf-call-1`!
  const fakeAgy = path.join(root, 'fake-agy.mjs')
  fs.writeFileSync(fakeAgy, `#!/usr/bin/env node
import fs from 'node:fs'
import readline from 'node:readline'
import { DatabaseSync } from 'node:sqlite'

const dbFile = ${JSON.stringify(dbFile)}
const sessionId = ${JSON.stringify(sessionId)}
const workflowAgentId = ${JSON.stringify(workflowAgentId)}
const cancelFlag = ${JSON.stringify(cancelFlag)}
const finishWfFlag = ${JSON.stringify(finishWfFlag)}
const turn3PermFlag = ${JSON.stringify(turn3PermFlag)}
const turn3PermResultFile = ${JSON.stringify(turn3PermResultFile)}
const wfPermFlag = ${JSON.stringify(wfPermFlag)}
const wfPermResultFile = ${JSON.stringify(wfPermResultFile)}
const wfPayload = Buffer.from(${JSON.stringify(wfCallPayloadHex)}, 'hex')

const send = (obj) => process.stdout.write(JSON.stringify(obj) + '\\n')
let openPromptId = null
let turnCount = 0
let stepIdx = 0
let wfRunning = false
const pendingRpc = new Map()
let nextRpcId = 500

function withDb(fn) {
  const db = new DatabaseSync(dbFile)
  try { return fn(db) } finally { db.close() }
}

function callClient(method, params) {
  const id = ++nextRpcId
  return new Promise((resolve) => {
    pendingRpc.set(id, resolve)
    send({ jsonrpc: '2.0', id, method, params })
  })
}

const pollTimer = setInterval(async () => {
  if (wfRunning && fs.existsSync(finishWfFlag)) {
    fs.unlinkSync(finishWfFlag)
    wfRunning = false
    withDb((db) => {
      db.prepare('UPDATE steps SET status = 3 WHERE idx = 1').run()
      db.prepare('INSERT INTO steps (idx, step_type, status) VALUES (?, 15, 3)').run(++stepIdx)
    })
    send({
      jsonrpc: '2.0', method: 'session/update',
      params: {
        sessionId,
        update: {
          sessionUpdate: 'tool_call_update',
          toolCallId: 'wf-call-1',
          status: 'completed',
          content: [{ type: 'content', content: { type: 'text', text: 'Output: {"ok":true}' } }],
        },
      },
    })
    if (openPromptId !== null) {
      const id = openPromptId
      openPromptId = null
      send({ jsonrpc: '2.0', id, result: { stopReason: 'end_turn' } })
    }
  }
  if (fs.existsSync(turn3PermFlag)) {
    fs.unlinkSync(turn3PermFlag)
    const res = await callClient('session/request_permission', {
      sessionId,
      toolCall: { toolCallId: 'turn3-root-cmd', title: 'Run root command', kind: 'execute', status: 'pending', rawInput: { CommandLine: 'echo bad' } },
      options: [{ optionId: 'allow_once', kind: 'allow_once', name: 'Allow' }, { optionId: 'reject_once', kind: 'reject_once', name: 'Reject' }],
    })
    fs.writeFileSync(turn3PermResultFile, JSON.stringify(res))
  }
  if (fs.existsSync(wfPermFlag)) {
    fs.unlinkSync(wfPermFlag)
    const res = await callClient('session/request_permission', {
      sessionId,
      toolCall: { toolCallId: workflowAgentId + ':wf-cmd-1', _meta: { workflowApproval: true }, title: 'Run wf command', kind: 'execute', status: 'pending', rawInput: { CommandLine: 'echo ok' } },
      options: [{ optionId: 'allow_once', kind: 'allow_once', name: 'Allow' }, { optionId: 'reject_once', kind: 'reject_once', name: 'Reject' }],
    })
    fs.writeFileSync(wfPermResultFile, JSON.stringify(res))
  }
}, 25)
pollTimer.unref?.()

readline.createInterface({ input: process.stdin }).on('line', (line) => {
  if (!line.trim()) return
  const msg = JSON.parse(line)
  if (msg.method === undefined && msg.id !== undefined && pendingRpc.has(msg.id)) {
    const resolve = pendingRpc.get(msg.id)
    pendingRpc.delete(msg.id)
    resolve(msg.result)
    return
  }
  if (msg.method === 'initialize') {
    return send({ jsonrpc: '2.0', id: msg.id, result: { protocolVersion: 1, agentCapabilities: { loadSession: true }, authMethods: [] } })
  }
  if (msg.method === 'session/new') {
    return send({ jsonrpc: '2.0', id: msg.id, result: { sessionId } })
  }
  if (msg.method === 'session/prompt') {
    // Like agy 1.5.21 handleSessionPrompt: preempt any open prompt waiter WITHOUT killing background tasks.
    if (openPromptId !== null) {
      const prev = openPromptId
      openPromptId = null
      send({ jsonrpc: '2.0', id: prev, result: { stopReason: 'end_turn' } })
    }
    openPromptId = msg.id
    turnCount += 1
    if (turnCount === 1) {
      wfRunning = true
      withDb((db) => {
        db.prepare('INSERT INTO steps (idx, step_type, status, step_payload) VALUES (?, 132, 2, ?)').run(++stepIdx, wfPayload)
        db.prepare('INSERT INTO steps (idx, step_type, status) VALUES (?, 15, 3)').run(++stepIdx)
      })
      send({
        jsonrpc: '2.0', method: 'session/update',
        params: {
          sessionId,
          update: {
            sessionUpdate: 'tool_call',
            toolCallId: 'wf-call-1',
            _meta: { toolName: 'run_workflow' },
            title: 'Run run_workflow',
            kind: 'other',
            status: 'in_progress',
            rawInput: { Description: 'Audit repo', Script: 'phase("Scan")\\n' },
            content: [{ type: 'content', content: { type: 'text', text: 'Tool is running as a background task with task id: sess/task-340' } }],
          },
        },
      })
      send({
        jsonrpc: '2.0', method: 'session/update',
        params: { sessionId, update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'Started workflow in background.' } } },
      })
      // Emit non-work metadata updates right after to verify they do NOT reset backgroundIdleTimer.
      send({ jsonrpc: '2.0', method: 'session/update', params: { sessionId, update: { sessionUpdate: 'usage_update', used: 12000, size: 1048576 } } })
      return
    }
    if (turnCount === 2) {
      // Turn 2: user sent a screenshot/question while wf-call-1 is STILL running in SQLite; planner finishes (step 15 status 3),
      // while session/prompt stays open because wf-call-1 (step 132 status 2) is still running!
      withDb((db) => {
        db.prepare('INSERT INTO steps (idx, step_type, status) VALUES (?, 15, 3)').run(++stepIdx)
      })
      send({
        jsonrpc: '2.0', method: 'session/update',
        params: { sessionId, update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'Answered your screenshot while workflow continues.' } } },
      })
      return
    }
    if (turnCount === 3) {
      // Turn 3: mid-stream planner step STILL RUNNING (status 2, NOT idle!) when user presses Esc!
      withDb((db) => {
        db.prepare('INSERT INTO steps (idx, step_type, status) VALUES (?, 15, 2)').run(++stepIdx)
      })
      send({
        jsonrpc: '2.0', method: 'session/update',
        params: { sessionId, update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'Thinking on turn 3...' } } },
      })
      return
    }
  }
  if (msg.method === 'session/cancel') {
    fs.writeFileSync(cancelFlag, 'cancelled')
    if (wfRunning) {
      wfRunning = false
      withDb((db) => { db.prepare('UPDATE steps SET status = 3 WHERE idx = 1').run() })
      send({
        jsonrpc: '2.0', method: 'session/update',
        params: {
          sessionId,
          update: {
            sessionUpdate: 'tool_call_update',
            toolCallId: 'wf-call-1',
            status: 'failed',
            content: [{ type: 'content', content: { type: 'text', text: 'Tool execution was canceled' } }],
          },
        },
      })
    }
    if (openPromptId !== null) {
      const id = openPromptId
      openPromptId = null
      send({ jsonrpc: '2.0', id, result: { stopReason: 'cancelled' } })
    }
    return
  }
  if (msg.id !== undefined) send({ jsonrpc: '2.0', id: msg.id, result: {} })
})
`, { mode: 0o755 })

  const base = adapterById('antigravity')
  const adapter = { ...base, spareHost: false }
  const toServer = new PassThrough()
  const toClient = new PassThrough()
  const notes = []
  let wfApprovalSeen = false

  const server = serve({
    input: toServer,
    output: toClient,
    adapter,
    log: () => {},
    env: {
      PATH: process.env.PATH,
      HOME: root,
      CODE_DESKTOP_AGENT_BINARY: fakeAgy,
      CODE_DESKTOP_AGENT_VERSION: '1.5.21',
      CODE_DESKTOP_BRIDGE_STATE: path.join(root, 'state'),
    },
  })
  const client = new LineTransport(toClient, toServer, {
    onRequest: async (method) => {
      if (method === 'item/commandExecution/requestApproval') {
        wfApprovalSeen = true
        return { decision: 'accept' }
      }
      return {}
    },
    onNotification: (method, params) => notes.push({ method, params }),
    log: () => {},
  })
  client.start()
  const call = (method, params) => client.call(method, params, 15000)

  const latestWfItem = () => {
    for (let i = notes.length - 1; i >= 0; i--) {
      const item = notes[i].params?.item
      if (item?.workflowRun) return item
    }
    return null
  }

  try {
    await call('initialize', {})
    const { thread } = await call('thread/start', { cwd: root, codeDesktop: { permissionMode: 'ask' } })

    // 1. Turn 1 starts `run_workflow` and detaches quickly into background (`workflowRun.background === true`).
    const t1Start = Date.now()
    const { turn: turn1 } = await call('turn/start', { threadId: thread.id, input: [{ type: 'text', text: 'run workflow', text_elements: [] }] })
    await waitFor(() => notes.some((n) => n.method === 'turn/completed' && n.params.turn?.id === turn1.id && n.params.turn?.status === 'completed'))
    assert.ok(Date.now() - t1Start < 1800, 'Turn 1 detached promptly via backgroundIdleDelay without waiting full 2s+')
    assert.equal(latestWfItem()?.workflowRun?.status, 'running')
    assert.equal(latestWfItem()?.workflowRun?.background, true)
    assert.equal(fs.existsSync(cancelFlag), false)

    // 2. Turn 2 (follow-up while detached workflow is still running in SQLite): must detach & complete cleanly!
    const { turn: turn2 } = await call('turn/start', { threadId: thread.id, input: [{ type: 'text', text: 'here is a screenshot', text_elements: [] }] })
    await waitFor(() => notes.some((n) => n.method === 'turn/completed' && n.params.turn?.id === turn2.id && n.params.turn?.status === 'completed'), 4000)
    assert.equal(latestWfItem()?.workflowRun?.status, 'running', 'Detached workflow stays running after Turn 2 detaches')
    assert.equal(fs.existsSync(cancelFlag), false)

    // 3. Turn 3 starts and user presses Esc (`turn/interrupt`) WHILE Turn 3 is mid-flight!
    const { turn: turn3 } = await call('turn/start', { threadId: thread.id, input: [{ type: 'text', text: 'another question', text_elements: [] }] })
    await waitFor(() => notes.some((n) => n.method === 'item/agentMessage/delta' && n.params.turnId === turn3.id))

    await call('turn/interrupt', { threadId: thread.id, turnId: turn3.id })
    await waitFor(() => notes.some((n) => n.method === 'turn/completed' && n.params.turn?.id === turn3.id && n.params.turn?.status === 'interrupted'))

    // CRITICAL: `session/cancel` must NOT have been sent to `agy`, so `ForceStopTree` did NOT kill `wf-call-1`!
    assert.equal(fs.existsSync(cancelFlag), false, 'Esc during Turn 3 must NOT send session/cancel while detached workflow runs')
    assert.equal(latestWfItem()?.workflowRun?.status, 'running', 'Background Dynamic Workflow remains running after Esc')

    // Trailing root tool permission from aborted Turn 3 is auto-cancelled, whereas workflow-agent permission still works!
    fs.writeFileSync(turn3PermFlag, '1')
    await waitFor(() => fs.existsSync(turn3PermResultFile))
    const rootPermRes = JSON.parse(fs.readFileSync(turn3PermResultFile, 'utf8'))
    assert.equal(rootPermRes?.outcome?.outcome, 'cancelled', 'Aborted foreground turn cannot run new root tools')

    fs.writeFileSync(wfPermFlag, '1')
    await waitFor(() => fs.existsSync(wfPermResultFile))
    const wfPermRes = JSON.parse(fs.readFileSync(wfPermResultFile, 'utf8'))
    assert.equal(wfApprovalSeen, true, 'Workflow agent permission card still reaches the client')
    assert.equal(wfPermRes?.outcome?.optionId, 'allow_once', 'Workflow agent permission still succeeds')

    // 4. Now let the detached workflow finish naturally: card must settle as `completed` (NOT `stopped`!).
    fs.writeFileSync(finishWfFlag, '1')
    await waitFor(() => latestWfItem()?.workflowRun?.status === 'completed')
    assert.equal(latestWfItem()?.workflowRun?.status, 'completed')
  } finally {
    await server.shutdown()
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('Antigravity ACP: pressing Esc right after Turn 1 finishes speaking (before backgroundIdleTimer fires) detaches workflow cleanly without session/cancel; explicit workflow Stop DOES cancel', async () => {
  const root = tmp()
  const agyHome = path.join(root, '.gemini', 'antigravity-cli', 'conversations')
  fs.mkdirSync(agyHome, { recursive: true })
  const sessionId = '22222222-3333-4444-8555-666666666666'
  const dbFile = path.join(agyHome, `${sessionId}.db`)

  const db = new DatabaseSync(dbFile)
  db.exec('CREATE TABLE steps (idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, step_payload BLOB, metadata BLOB)')
  db.close()

  const cancelFlag = path.join(root, 'cancel-sent')
  const wfCallPayloadHex = makeRunWorkflowPayload('wf-fast-1').toString('hex')
  const fakeAgy = path.join(root, 'fake-agy-fast.mjs')
  fs.writeFileSync(fakeAgy, `#!/usr/bin/env node
import fs from 'node:fs'
import readline from 'node:readline'
import { DatabaseSync } from 'node:sqlite'

const dbFile = ${JSON.stringify(dbFile)}
const sessionId = ${JSON.stringify(sessionId)}
const cancelFlag = ${JSON.stringify(cancelFlag)}
const wfPayload = Buffer.from(${JSON.stringify(wfCallPayloadHex)}, 'hex')
const send = (obj) => process.stdout.write(JSON.stringify(obj) + '\\n')
let openPromptId = null

readline.createInterface({ input: process.stdin }).on('line', (line) => {
  if (!line.trim()) return
  const msg = JSON.parse(line)
  if (msg.method === 'initialize') return send({ jsonrpc: '2.0', id: msg.id, result: { protocolVersion: 1, agentCapabilities: { loadSession: true }, authMethods: [] } })
  if (msg.method === 'session/new') return send({ jsonrpc: '2.0', id: msg.id, result: { sessionId } })
  if (msg.method === 'session/prompt') {
    openPromptId = msg.id
    const db = new DatabaseSync(dbFile)
    db.prepare('INSERT INTO steps (idx, step_type, status, step_payload) VALUES (1, 132, 2, ?)').run(wfPayload)
    db.prepare('INSERT INTO steps (idx, step_type, status) VALUES (2, 15, 3)').run()
    db.close()
    send({
      jsonrpc: '2.0', method: 'session/update',
      params: {
        sessionId,
        update: {
          sessionUpdate: 'tool_call',
          toolCallId: 'wf-fast-1',
          _meta: { toolName: 'run_workflow' },
          title: 'Run run_workflow',
          kind: 'other',
          status: 'in_progress',
          rawInput: { Description: 'Fast detach workflow', Script: 'phase("Build")\\n' },
        },
      },
    })
    send({
      jsonrpc: '2.0', method: 'session/update',
      params: { sessionId, update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'Launched!' } } },
    })
    return
  }
  if (msg.method === 'session/cancel') {
    fs.writeFileSync(cancelFlag, '1')
    const db = new DatabaseSync(dbFile)
    db.prepare('UPDATE steps SET status = 3 WHERE idx = 1').run()
    db.close()
    if (openPromptId !== null) {
      const id = openPromptId
      openPromptId = null
      send({ jsonrpc: '2.0', id, result: { stopReason: 'cancelled' } })
    }
    return
  }
  if (msg.id !== undefined) send({ jsonrpc: '2.0', id: msg.id, result: {} })
})
`, { mode: 0o755 })

  const base = adapterById('antigravity')
  // Use a long backgroundIdleDelay (5000ms) so the timer definitely hasn't fired when `turn/interrupt` arrives!
  const adapter = { ...base, spareHost: false, backgroundIdleDelay: () => 5000 }
  const toServer = new PassThrough()
  const toClient = new PassThrough()
  const notes = []

  const server = serve({
    input: toServer,
    output: toClient,
    adapter,
    log: () => {},
    env: {
      PATH: process.env.PATH,
      HOME: root,
      CODE_DESKTOP_AGENT_BINARY: fakeAgy,
      CODE_DESKTOP_AGENT_VERSION: '1.5.21',
      CODE_DESKTOP_BRIDGE_STATE: path.join(root, 'state'),
    },
  })
  const client = new LineTransport(toClient, toServer, {
    onRequest: async () => ({}),
    onNotification: (method, params) => notes.push({ method, params }),
    log: () => {},
  })
  client.start()
  const call = (method, params) => client.call(method, params, 15000)

  const latestWfItem = () => {
    for (let i = notes.length - 1; i >= 0; i--) {
      const item = notes[i].params?.item
      if (item?.workflowRun) return item
    }
    return null
  }

  try {
    await call('initialize', {})
    const { thread } = await call('thread/start', { cwd: root })
    const { turn } = await call('turn/start', { threadId: thread.id, input: [{ type: 'text', text: 'start', text_elements: [] }] })
    await waitFor(() => notes.some((n) => n.method === 'item/agentMessage/delta' && n.params.turnId === turn.id))

    // Press Esc immediately (well before the 5000ms timer): interrupt() must see `backgroundIdle` is already true and detach!
    await call('turn/interrupt', { threadId: thread.id, turnId: turn.id })
    await waitFor(() => notes.some((n) => n.method === 'turn/completed' && n.params.turn?.id === turn.id))

    assert.equal(fs.existsSync(cancelFlag), false, 'Immediate Esc after planner finished must detach without session/cancel')
    const wfRun = latestWfItem()?.workflowRun
    assert.equal(wfRun?.status, 'running')
    assert.equal(wfRun?.background, true)

    // Now click the workflow card's OWN Stop button (`codeDesktop/workflow/stop`): MUST send `session/cancel` and stop!
    const stopRes = await call('codeDesktop/workflow/stop', { threadId: thread.id, runId: wfRun.id })
    assert.equal(stopRes.status, 'stopping')
    await waitFor(() => fs.existsSync(cancelFlag))
    await waitFor(() => latestWfItem()?.workflowRun?.status === 'stopped')
    assert.equal(latestWfItem()?.workflowRun?.status, 'stopped')
  } finally {
    await server.shutdown()
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('Antigravity ACP: pressing Esc during a spontaneous agentTurn while a detached workflow runs interrupts ONLY the agentTurn', async () => {
  const root = tmp()
  const agyHome = path.join(root, '.gemini', 'antigravity-cli', 'conversations')
  fs.mkdirSync(agyHome, { recursive: true })
  const sessionId = '33333333-4444-4555-8666-777777777777'
  const dbFile = path.join(agyHome, `${sessionId}.db`)

  const db = new DatabaseSync(dbFile)
  db.exec('CREATE TABLE steps (idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, step_payload BLOB, metadata BLOB)')
  db.close()

  const cancelFlag = path.join(root, 'spontaneous-cancel')
  const spontaneousFlag = path.join(root, 'trigger-spontaneous')
  const wfCallPayloadHex = makeRunWorkflowPayload('wf-spont-1').toString('hex')
  const fakeAgy = path.join(root, 'fake-agy-spont.mjs')
  fs.writeFileSync(fakeAgy, `#!/usr/bin/env node
import fs from 'node:fs'
import readline from 'node:readline'
import { DatabaseSync } from 'node:sqlite'

const dbFile = ${JSON.stringify(dbFile)}
const sessionId = ${JSON.stringify(sessionId)}
const cancelFlag = ${JSON.stringify(cancelFlag)}
const spontaneousFlag = ${JSON.stringify(spontaneousFlag)}
const wfPayload = Buffer.from(${JSON.stringify(wfCallPayloadHex)}, 'hex')
const send = (obj) => process.stdout.write(JSON.stringify(obj) + '\\n')

const timer = setInterval(() => {
  if (fs.existsSync(spontaneousFlag)) {
    fs.unlinkSync(spontaneousFlag)
    const db = new DatabaseSync(dbFile)
    db.prepare('INSERT INTO steps (idx, step_type, status) VALUES (3, 15, 2)').run()
    db.close()
    send({
      jsonrpc: '2.0', method: 'session/update',
      params: { sessionId, update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'Spontaneous background update...' } } },
    })
  }
}, 25)
timer.unref?.()

readline.createInterface({ input: process.stdin }).on('line', (line) => {
  if (!line.trim()) return
  const msg = JSON.parse(line)
  if (msg.method === 'initialize') return send({ jsonrpc: '2.0', id: msg.id, result: { protocolVersion: 1, agentCapabilities: { loadSession: true }, authMethods: [] } })
  if (msg.method === 'session/new') return send({ jsonrpc: '2.0', id: msg.id, result: { sessionId } })
  if (msg.method === 'session/prompt') {
    const db = new DatabaseSync(dbFile)
    db.prepare('INSERT INTO steps (idx, step_type, status, step_payload) VALUES (1, 132, 2, ?)').run(wfPayload)
    db.prepare('INSERT INTO steps (idx, step_type, status) VALUES (2, 15, 3)').run()
    db.close()
    send({
      jsonrpc: '2.0', method: 'session/update',
      params: {
        sessionId,
        update: {
          sessionUpdate: 'tool_call',
          toolCallId: 'wf-spont-1',
          _meta: { toolName: 'run_workflow' },
          title: 'Run run_workflow',
          kind: 'other',
          status: 'in_progress',
          rawInput: { Description: 'Spontaneous test wf', Script: 'phase("Run")\\n' },
        },
      },
    })
    send({
      jsonrpc: '2.0', method: 'session/update',
      params: { sessionId, update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'Running.' } } },
    })
    return
  }
  if (msg.method === 'session/cancel') {
    fs.writeFileSync(cancelFlag, '1')
    return
  }
  if (msg.id !== undefined) send({ jsonrpc: '2.0', id: msg.id, result: {} })
})
`, { mode: 0o755 })

  const base = adapterById('antigravity')
  const adapter = { ...base, spareHost: false }
  const toServer = new PassThrough()
  const toClient = new PassThrough()
  const notes = []

  const server = serve({
    input: toServer,
    output: toClient,
    adapter,
    log: () => {},
    env: {
      PATH: process.env.PATH,
      HOME: root,
      CODE_DESKTOP_AGENT_BINARY: fakeAgy,
      CODE_DESKTOP_AGENT_VERSION: '1.5.21',
      CODE_DESKTOP_BRIDGE_STATE: path.join(root, 'state'),
    },
  })
  const client = new LineTransport(toClient, toServer, {
    onRequest: async () => ({}),
    onNotification: (method, params) => notes.push({ method, params }),
    log: () => {},
  })
  client.start()
  const call = (method, params) => client.call(method, params, 15000)

  const latestWfItem = () => {
    for (let i = notes.length - 1; i >= 0; i--) {
      const item = notes[i].params?.item
      if (item?.workflowRun) return item
    }
    return null
  }

  try {
    await call('initialize', {})
    const { thread } = await call('thread/start', { cwd: root })
    const { turn: turn1 } = await call('turn/start', { threadId: thread.id, input: [{ type: 'text', text: 'go', text_elements: [] }] })
    await waitFor(() => notes.some((n) => n.method === 'turn/completed' && n.params.turn?.id === turn1.id))
    assert.equal(latestWfItem()?.workflowRun?.status, 'running')

    // Trigger a spontaneous agentTurn while `wf-spont-1` is detached and running.
    fs.writeFileSync(spontaneousFlag, '1')
    const spontStarted = await waitFor(() => notes.find((n) => n.method === 'turn/started' && n.params.turn?.id !== turn1.id))
    const spontTurnId = spontStarted.params.turn.id

    await call('turn/interrupt', { threadId: thread.id, turnId: spontTurnId })
    await waitFor(() => notes.some((n) => n.method === 'turn/completed' && n.params.turn?.id === spontTurnId && n.params.turn?.status === 'interrupted'))

    assert.equal(fs.existsSync(cancelFlag), false, 'Esc on spontaneous agentTurn must NOT send session/cancel while detached workflow runs')
    assert.equal(latestWfItem()?.workflowRun?.status, 'running', 'Detached workflow remains running')
  } finally {
    await server.shutdown()
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('OpenCode / MiMo bridge: threadOnly or stale turn/interrupt on an idle session does NOT post /session/:id/abort while background work runs', async () => {
  const { Bridge, LiveThread } = await import('../packages/opencode-bridge/src/index.js')
  const { FLAVORS } = await import('../packages/opencode-bridge/src/flavor.js')

  let abortCalls = 0
  const root = tmp()
  try {
    const inStream = new PassThrough()
    const outStream = new PassThrough()
    const liveBridge = new Bridge({
      flavor: FLAVORS.mimo,
      input: inStream,
      output: outStream,
      stateDir: path.join(root, 'state'),
      env: { HOME: root, PATH: process.env.PATH },
      log: () => {},
    })
    liveBridge.api = async (_method, route) => {
      if (String(route).endsWith('/abort')) abortCalls += 1
      return {}
    }
    liveBridge.store.update('sess-mimo-1', { cwd: root })
    const thread = new LiveThread(liveBridge, { info: { id: 'sess-mimo-1', directory: root } })
    liveBridge.threads.set('sess-mimo-1', thread)

    // 1. Loaded idle thread + threadOnly `turn/interrupt` (no `turnId`) -> must NOT call `/session/:id/abort`!
    await liveBridge.handle('turn/interrupt', { threadId: 'sess-mimo-1' })
    assert.equal(abortCalls, 0, 'Idle loaded thread must not send /abort on threadOnly interrupt')

    // 2. Loaded idle thread + stale `turnId` -> must NOT call `/session/:id/abort`!
    await liveBridge.handle('turn/interrupt', { threadId: 'sess-mimo-1', turnId: 'stale-turn-1' })
    assert.equal(abortCalls, 0, 'Stale turnId must not send /abort')

    // 3. Active foreground turn + matching `turnId` -> DOES call `/session/:id/abort`!
    thread.activeTurn = { id: 'turn-live-2', startedMs: Date.now(), kind: 'user' }
    await liveBridge.handle('turn/interrupt', { threadId: 'sess-mimo-1', turnId: 'turn-live-2' })
    assert.equal(abortCalls, 1, 'Active foreground turn interrupt sends /abort')
    thread.activeTurn = null

    inStream.end()
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})
