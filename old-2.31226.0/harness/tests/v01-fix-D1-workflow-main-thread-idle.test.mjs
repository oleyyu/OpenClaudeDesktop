// v0.1 fix (D1, F45): ported from next-4.16336.0/harness/tests/workflow-main-thread-idle.test.mjs (v0.3, commit 6303feb0).
// Regression tests for: "Dynamic Workflow在运行的时候主对话会被占用"
// While a Dynamic Workflow runs in the background, relayed workflow-agent / sub-agent
// `tool_call` / `tool_call_update` events (`filtered.child`) must NEVER:
//   1. Reopen an empty `agentTurn` during `thread.agentTurnUntil` after an `agentTurn` detaches;
//   2. Clobber `thread.agentTurn.sawReply` or reset `armAgentTurnClose` to the 90 s stall timer;
//   3. Leave the main conversation `active` or force user messages into the queue.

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

const tmp = () => fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'wf-main-idle-test-')))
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

/** Encodes a `STEP_RUN_COMMAND` (132) `step_payload` naming `callId` + `run_workflow` and its workflow agents. */
function makeRunWorkflowPayload(callId, agents = []) {
  const call = Buffer.concat([protoBytes(1, callId), protoBytes(2, 'run_workflow')])
  const step = protoBytes(4, call)
  const parts = [protoBytes(5, step)]
  if (agents.length) {
    const agentBlocks = agents.map(([id, label]) => protoBytes(4, Buffer.concat([protoBytes(1, id), protoBytes(2, label), protoBytes(3, 'self')])))
    const view = protoBytes(140, protoBytes(2, protoBytes(3, protoBytes(10, Buffer.concat(agentBlocks)))))
    parts.push(view)
  }
  return Buffer.concat(parts)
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

test('Antigravity ACP: workflow launched from an agentTurn stays detached and relayed workflow-agent tool calls never occupy the main conversation', async () => {
  const root = tmp()
  const agyHome = path.join(root, '.gemini', 'antigravity-cli', 'conversations')
  fs.mkdirSync(agyHome, { recursive: true })
  const sessionId = '22222222-3333-4444-8555-666666666666'
  const wf1AgentId = 'aaaaaaaa-1111-4222-8333-444444444444'
  const wf2AgentId = 'bbbbbbbb-1111-4222-8333-555555555555'
  const dbFile = path.join(agyHome, `${sessionId}.db`)

  const db = new DatabaseSync(dbFile)
  db.exec('CREATE TABLE steps (idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, step_payload BLOB, metadata BLOB)')
  db.close()

  const finishWf1Flag = path.join(root, 'finish-wf1')
  const emitWf2ChildCallsFlag = path.join(root, 'emit-wf2-child-calls')
  const wf1PayloadHex = makeRunWorkflowPayload('wf-call-1', [[wf1AgentId, 'Scanner']]).toString('hex')
  const wf2PayloadHex = makeRunWorkflowPayload('wf-call-2', [[wf2AgentId, 'Worker']]).toString('hex')

  const fakeAgy = path.join(root, 'fake-agy.mjs')
  fs.writeFileSync(fakeAgy, `#!/usr/bin/env node
import fs from 'node:fs'
import readline from 'node:readline'
import { DatabaseSync } from 'node:sqlite'

const dbFile = ${JSON.stringify(dbFile)}
const sessionId = ${JSON.stringify(sessionId)}
const wf2AgentId = ${JSON.stringify(wf2AgentId)}
const finishWf1Flag = ${JSON.stringify(finishWf1Flag)}
const emitWf2ChildCallsFlag = ${JSON.stringify(emitWf2ChildCallsFlag)}
const wf1Payload = Buffer.from(${JSON.stringify(wf1PayloadHex)}, 'hex')
const wf2Payload = Buffer.from(${JSON.stringify(wf2PayloadHex)}, 'hex')

const send = (obj) => process.stdout.write(JSON.stringify(obj) + '\\n')
let openPromptId = null
let turnCount = 0
let stepIdx = 0
let wf1StepIdx = 0
let wf2StepIdx = 0

function withDb(fn) {
  const db = new DatabaseSync(dbFile)
  try { return fn(db) } finally { db.close() }
}

const pollTimer = setInterval(() => {
  if (fs.existsSync(finishWf1Flag)) {
    fs.unlinkSync(finishWf1Flag)
    withDb((db) => {
      db.prepare('UPDATE steps SET status = 3 WHERE idx = ?').run(wf1StepIdx)
      db.prepare('INSERT INTO steps (idx, step_type, status) VALUES (?, 101, 3)').run(++stepIdx)
      wf2StepIdx = ++stepIdx
      db.prepare('INSERT INTO steps (idx, step_type, status, step_payload) VALUES (?, 132, 2, ?)').run(wf2StepIdx, wf2Payload)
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
          content: [{ type: 'content', content: { type: 'text', text: 'Output: {"phase":1}' } }],
        },
      },
    })
    // Root wakes up in an agentTurn and launches Workflow 2 in the background.
    send({
      jsonrpc: '2.0', method: 'session/update',
      params: {
        sessionId,
        update: {
          sessionUpdate: 'tool_call',
          toolCallId: 'wf-call-2',
          _meta: { toolName: 'run_workflow' },
          title: 'Run run_workflow',
          kind: 'other',
          status: 'in_progress',
          rawInput: { Description: 'Workflow 2', Script: 'phase("Build")\\n' },
        },
      },
    })
    send({
      jsonrpc: '2.0', method: 'session/update',
      params: { sessionId, update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'Started workflow 2 in background.' } } },
    })
  }
  if (fs.existsSync(emitWf2ChildCallsFlag)) {
    fs.unlinkSync(emitWf2ChildCallsFlag)
    for (let i = 1; i <= 3; i++) {
      send({
        jsonrpc: '2.0', method: 'session/update',
        params: {
          sessionId,
          update: {
            sessionUpdate: 'tool_call',
            toolCallId: wf2AgentId + ':child-call-' + i,
            _meta: { toolName: 'read_file' },
            title: 'Read file ' + i,
            kind: 'read',
            status: 'in_progress',
          },
        },
      })
      send({
        jsonrpc: '2.0', method: 'session/update',
        params: {
          sessionId,
          update: {
            sessionUpdate: 'tool_call_update',
            toolCallId: wf2AgentId + ':child-call-' + i,
            status: 'completed',
          },
        },
      })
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
  if (msg.method === 'session/prompt') {
    if (openPromptId !== null) {
      const prev = openPromptId
      openPromptId = null
      send({ jsonrpc: '2.0', id: prev, result: { stopReason: 'end_turn' } })
    }
    openPromptId = msg.id
    turnCount += 1
    if (turnCount === 1) {
      withDb((db) => {
        wf1StepIdx = ++stepIdx
        db.prepare('INSERT INTO steps (idx, step_type, status, step_payload) VALUES (?, 132, 2, ?)').run(wf1StepIdx, wf1Payload)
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
            rawInput: { Description: 'Workflow 1', Script: 'phase("Scan")\\n' },
          },
        },
      })
      send({
        jsonrpc: '2.0', method: 'session/update',
        params: { sessionId, update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'Started workflow 1.' } } },
      })
      return
    }
    if (turnCount === 2) {
      withDb((db) => {
        db.prepare('INSERT INTO steps (idx, step_type, status) VALUES (?, 15, 3)').run(++stepIdx)
      })
      send({
        jsonrpc: '2.0', method: 'session/update',
        params: { sessionId, update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'Main chat is responsive while workflow 2 runs.' } } },
      })
      return
    }
  }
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

  const latestStatus = (threadId) => {
    for (let i = notes.length - 1; i >= 0; i--) {
      if (notes[i].method === 'thread/status/changed' && notes[i].params?.threadId === threadId) {
        return notes[i].params.status?.type
      }
    }
    return null
  }

  try {
    await call('initialize', {})
    const { thread } = await call('thread/start', { cwd: root })

    // Turn 1: starts Workflow 1 and detaches cleanly.
    const { turn: turn1 } = await call('turn/start', { threadId: thread.id, input: [{ type: 'text', text: 'run wf1', text_elements: [] }] })
    await waitFor(() => notes.some((n) => n.method === 'turn/completed' && n.params.turn?.id === turn1.id))
    assert.equal(latestStatus(thread.id), 'idle')

    // Workflow 1 completes -> spontaneous agentTurn (Turn 2) starts Workflow 2 and detaches cleanly.
    fs.writeFileSync(finishWf1Flag, '1')
    const turn2Started = await waitFor(() => notes.find((n) => n.method === 'turn/started' && n.params.turn?.id !== turn1.id))
    const turn2Id = turn2Started.params.turn.id
    await waitFor(() => notes.some((n) => n.method === 'turn/completed' && n.params.turn?.id === turn2Id))
    assert.equal(latestStatus(thread.id), 'idle', 'Main conversation must be idle once agentTurn detaches Workflow 2')

    const turnsStartedBeforeChildEvents = notes.filter((n) => n.method === 'turn/started' && n.params.threadId === thread.id).length

    // Emit relayed child tool calls from Workflow 2's agent while Workflow 2 is running.
    fs.writeFileSync(emitWf2ChildCallsFlag, '1')
    await sleep(300)

    const turnsStartedAfterChildEvents = notes.filter((n) => n.method === 'turn/started' && n.params.threadId === thread.id).length
    assert.equal(
      turnsStartedAfterChildEvents,
      turnsStartedBeforeChildEvents,
      'Relayed workflow-agent tool calls must NOT open an empty agentTurn on the main conversation',
    )
    assert.equal(latestStatus(thread.id), 'idle', 'Main conversation must remain idle while Workflow 2 agents run tools')

    // User sends a new message in the main conversation while Workflow 2 is STILL running: must run immediately, not queue.
    const queueCountBefore = notes.filter((n) => n.method === 'thread/queue/changed' && n.params.threadId === thread.id).length
    const { turn: turn3 } = await call('turn/start', { threadId: thread.id, input: [{ type: 'text', text: 'still responsive?', text_elements: [] }] })
    await waitFor(() => notes.some((n) => n.method === 'turn/completed' && n.params.turn?.id === turn3.id))
    const queueCountAfter = notes.filter((n) => n.method === 'thread/queue/changed' && n.params.threadId === thread.id).length
    assert.equal(queueCountAfter, queueCountBefore, 'New user message must start immediately instead of being queued behind a phantom turn')
    assert.equal(latestStatus(thread.id), 'idle')
  } finally {
    await server.shutdown()
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('ACP bridge: relayed child updates never reopen agentTurn during agentTurnUntil or reset sawReply / idleClose', async () => {
  const root = tmp()
  const sessionId = '33333333-4444-4555-8666-777777777777'
  const childId = 'cccccccc-1111-4222-8333-888888888888'
  const emitChildAfterCloseFlag = path.join(root, 'emit-child-after-close')

  const fakeAgent = path.join(root, 'fake-agent.mjs')
  fs.writeFileSync(fakeAgent, `#!/usr/bin/env node
import fs from 'node:fs'
import readline from 'node:readline'

const sessionId = ${JSON.stringify(sessionId)}
const childId = ${JSON.stringify(childId)}
const emitChildAfterCloseFlag = ${JSON.stringify(emitChildAfterCloseFlag)}
const send = (obj) => process.stdout.write(JSON.stringify(obj) + '\\n')

const timer = setInterval(() => {
  if (fs.existsSync(emitChildAfterCloseFlag)) {
    fs.unlinkSync(emitChildAfterCloseFlag)
    send({
      jsonrpc: '2.0', method: 'session/update',
      params: {
        sessionId,
        update: {
          sessionUpdate: 'tool_call',
          toolCallId: childId + ':bg-step-1',
          title: 'Child tool',
          kind: 'read',
          status: 'in_progress',
        },
      },
    })
  }
}, 25)
timer.unref?.()

readline.createInterface({ input: process.stdin }).on('line', (line) => {
  if (!line.trim()) return
  const msg = JSON.parse(line)
  if (msg.method === 'initialize') {
    return send({ jsonrpc: '2.0', id: msg.id, result: { protocolVersion: 1, agentCapabilities: { loadSession: true }, authMethods: [] } })
  }
  if (msg.method === 'session/new') {
    return send({ jsonrpc: '2.0', id: msg.id, result: { sessionId } })
  }
  if (msg.method === 'session/prompt') {
    send({ jsonrpc: '2.0', id: msg.id, result: { stopReason: 'end_turn' } })
    // Emit a spontaneous agentTurn (quietClose: true via keepLoaded) and interleaved child tool_calls.
    setTimeout(() => {
      send({ jsonrpc: '2.0', method: 'session/update', params: { sessionId, update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'Spontaneous update.' } } } })
      // Relayed child tool_call right after root reply must NOT clear sawReply or push close timer to 90s.
      setTimeout(() => {
        send({
          jsonrpc: '2.0', method: 'session/update',
          params: {
            sessionId,
            update: {
              sessionUpdate: 'tool_call',
              toolCallId: childId + ':interleaved-1',
              title: 'Child tool during reply',
              kind: 'read',
              status: 'in_progress',
            },
          },
        })
      }, 150)
    }, 50)
  }
})
`, { mode: 0o755 })

  const base = adapterById('antigravity')
  const adapter = {
    ...base,
    spareHost: false,
    backgroundIdle: null,
    backgroundIdleDelay: null,
    keepLoaded: () => true,
    filterUpdate(update) {
      if (typeof update?.toolCallId === 'string' && update.toolCallId.startsWith(`${childId}:`)) {
        return { child: { key: childId, childId, background: true }, update }
      }
      return { update }
    },
    workflowAgent: (_ctx, _sid, id) => id === childId,
  }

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
      CODE_DESKTOP_AGENT_BINARY: fakeAgent,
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

  try {
    await call('initialize', {})
    const { thread } = await call('thread/start', { cwd: root })
    const { turn: turn1 } = await call('turn/start', { threadId: thread.id, input: [{ type: 'text', text: 'hello', text_elements: [] }] })
    await waitFor(() => notes.some((n) => n.method === 'turn/completed' && n.params.turn?.id === turn1.id))

    // Spontaneous agentTurn opens and MUST close within ~AGENT_TURN_QUIET_MS (2.5s), NOT 90s, despite interleaved child tool_call!
    const spontStarted = await waitFor(() => notes.find((n) => n.method === 'turn/started' && n.params.threadId === thread.id && n.params.turn?.id !== turn1.id))
    const spontId = spontStarted.params.turn.id
    await waitFor(() => notes.some((n) => n.method === 'turn/completed' && n.params.turn?.id === spontId), 5000)

    // Now thread.agentTurnUntil is active (~60s): a relayed child tool_call must NOT reopen an empty agentTurn!
    const startedBefore = notes.filter((n) => n.method === 'turn/started' && n.params.threadId === thread.id).length
    fs.writeFileSync(emitChildAfterCloseFlag, '1')
    await sleep(300)
    const startedAfter = notes.filter((n) => n.method === 'turn/started' && n.params.threadId === thread.id).length
    assert.equal(startedAfter, startedBefore, 'Relayed child tool_call during agentTurnUntil window must NOT reopen an agentTurn')
  } finally {
    await server.shutdown()
    fs.rmSync(root, { recursive: true, force: true })
  }
})
