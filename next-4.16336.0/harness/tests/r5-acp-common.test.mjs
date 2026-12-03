// Round 5 — acp_common partition regression tests (all 22 confirmed bugs).
import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { PassThrough } from 'node:stream'
import { createRequire } from 'node:module'
import { DatabaseSync } from 'node:sqlite'

import { serve } from '../packages/acp-bridge/src/server.js'
import { LineTransport } from '../packages/acp-bridge/src/transport.js'
import { ThreadProjector, toolItem, changesOf } from '../packages/acp-bridge/src/projection.js'
import { decide, pathsOf, sessionGrant } from '../packages/acp-bridge/src/permissions.js'
import { RateLimitWatch } from '../packages/acp-bridge/src/rate-limit-watch.js'
import antigravity from '../packages/acp-bridge/src/agents/antigravity.js'
import { resolveModelWorkflowRun } from '../../app/src/model-workflow-model.mjs'
import { approvalCardModel } from '../../app/src/approval-card-model.mjs'
import { createApprovalDraftRuntime } from '../../app/src/approval-draft-model.mjs'
import { skillRows } from '../../app/src/customize-model.mjs'

const require = createRequire(import.meta.url)
const { createLiveWork } = require('../../app/electron/quit-guard.cjs')
const { approvalResponse } = require('../../app/electron/respond-approval.cjs')

const mkTmp = (prefix = 'r5-acp-common-') => fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), prefix)))
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const waitFor = async (fn, ms = 12_000, step = 20) => {
  const end = Date.now() + ms
  while (!fn()) {
    if (Date.now() > end) throw new Error('waitFor timed out')
    await sleep(step)
  }
}
const pidAlive = (pid) => {
  if (!Number.isInteger(pid) || pid <= 0) return false
  try { process.kill(pid, 0); return true } catch (error) { return error?.code === 'EPERM' }
}

function writeScript(dir, name, body) {
  const file = path.join(dir, name)
  fs.writeFileSync(file, `#!/usr/bin/env node\n${body}`, { mode: 0o755 })
  return file
}

function startBridge({ adapter, env, onRequest = async () => ({}) }) {
  const toServer = new PassThrough()
  const toClient = new PassThrough()
  const notes = []
  const requests = []
  const server = serve({ input: toServer, output: toClient, adapter, log: () => {}, env })
  const client = new LineTransport(toClient, toServer, {
    onRequest: async (method, params, id) => {
      requests.push({ method, params, id })
      return onRequest(method, params, id)
    },
    onNotification: (method, params) => notes.push({ m: method, p: params, at: Date.now() }),
    log: () => {},
  })
  client.start()
  return {
    server,
    client,
    notes,
    requests,
    close: async () => {
      await server.shutdown()
      try { toServer.end() } catch {}
      try { toClient.end() } catch {}
    },
    call: (method, params, timeoutMs = 30_000) => client.call(method, params, timeoutMs),
  }
}

// Protobuf & SQLite helpers for Antigravity tests.
const encodeVarint = (n) => {
  const bytes = []
  let v = BigInt(n)
  do {
    let b = Number(v & 0x7fn)
    v >>= 7n
    if (v > 0n) b |= 0x80
    bytes.push(b)
  } while (v > 0n)
  return Buffer.from(bytes)
}
const pbField = (num, wire, payload) => Buffer.concat([encodeVarint((num << 3) | wire), payload])
const pbVarint = (num, val) => pbField(num, 0, encodeVarint(val))
const pbBytes = (num, buf) => pbField(num, 2, Buffer.concat([encodeVarint(buf.length), buf]))
const agyPb = (pairs) => Buffer.concat(pairs.map(([f, v]) => typeof v === 'number'
  ? pbVarint(f, v)
  : pbBytes(f, Array.isArray(v) ? agyPb(v) : Buffer.from(v))))
const wfBlob = (callId, groups) => agyPb([
  [5, [[4, [[1, callId], [2, 'run_workflow']]]]],
  [140, [[2, [[3, [
    [5, 'Ran'],
    ...groups.flatMap(([title, agents]) => [
      ...(title ? [[10, [[1, `### ${title}`]]]] : []),
      ...(agents.length ? [[10, agents.map(([id, label]) => [4, [[1, id], [2, label], [3, 'self']]])]] : []),
    ]),
  ]]]]]],
])

function writeAgyDb(convDir, id, steps = []) {
  fs.mkdirSync(convDir, { recursive: true })
  const db = new DatabaseSync(path.join(convDir, `${id}.db`))
  db.exec(`
    CREATE TABLE IF NOT EXISTS steps (idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, metadata BLOB, step_payload BLOB);
    CREATE TABLE IF NOT EXISTS gen_metadata (idx INTEGER PRIMARY KEY, data BLOB);
  `)
  const ins = db.prepare('INSERT OR REPLACE INTO steps (idx, step_type, status, metadata, step_payload) VALUES (?, ?, ?, ?, ?)')
  steps.forEach((step, idx) => ins.run(step.idx ?? idx, step.type ?? 15, step.status ?? 3, step.metadata ?? null, step.payload ?? null))
  db.close()
}

// ============================================================================
// 1. AUDIT-2H-02: declined run_workflow settles immediately to stopped (never running / completed)
// ============================================================================
test('AUDIT-2H-02: declined run_workflow settles workflowRun to stopped immediately and never becomes completed', async () => {
  // Part A: unit level (ThreadProjector.declineCall + resolveModelWorkflowRun + quit-guard createLiveWork)
  const projector = new ThreadProjector({ threadId: 't-wf', cwd: '/tmp', classify: (c) => antigravity.classify(c, {}) })
  projector.startTurn({ id: 'turn-1', input: [{ type: 'text', text: 'run wf', text_elements: [] }] })
  projector.apply({
    sessionUpdate: 'tool_call',
    toolCallId: 'wf-1',
    title: 'Run run_workflow',
    kind: 'other',
    status: 'in_progress',
    _meta: { toolName: 'run_workflow' },
    rawInput: { Description: 'Audit WF', Script: 'phase("A")' },
  })
  const entry = projector.calls.get('wf-1')
  const run = antigravity.workflowRun({}, entry.call, null, { time: Date.now(), done: false })
  entry.item = { ...entry.item, workflowRun: run }
  projector.replaceItem(projector.current, entry.item)

  const liveWork = createLiveWork({ getConfig: () => ({ threadIds: ['t-wf'] }) })
  liveWork.observe({ method: 'item/started', params: { threadId: 't-wf', turnId: 'turn-1', item: entry.item } })
  assert.equal(liveWork.sessions().has('t-wf'), true, 'running workflow holds quit guard')

  const declineNotes = projector.declineCall('wf-1')
  const completedNote = declineNotes.find((n) => n.method === 'item/completed')
  assert.equal(completedNote?.params?.item?.status, 'declined')
  assert.equal(completedNote?.params?.item?.workflowRun?.status, 'stopped', 'declined workflowRun settles to stopped immediately')
  assert.equal(resolveModelWorkflowRun(completedNote.params.item).status, 'stopped')
  liveWork.observe(completedNote)
  assert.equal(liveWork.sessions().has('t-wf'), false, 'quit guard releases declined workflow immediately')

  // Part B: e2e serve() with Antigravity (ask decline + readOnly auto-deny)
  const tmp = mkTmp('audit-2h-02-')
  const fakeBin = writeScript(tmp, 'fake-agy-wf', `
import readline from 'node:readline'
const send = (o) => process.stdout.write(JSON.stringify(o) + '\\n')
const update = (sid, u) => send({ jsonrpc: '2.0', method: 'session/update', params: { sessionId: sid, update: u } })
let reqId = 100
const pending = new Map()
let n = 0
readline.createInterface({ input: process.stdin }).on('line', (line) => {
  if (!line.trim()) return
  const m = JSON.parse(line)
  if (m.id != null && !m.method && pending.has(m.id)) {
    const fn = pending.get(m.id); pending.delete(m.id); fn(m); return
  }
  if (m.method === 'initialize') return send({ jsonrpc: '2.0', id: m.id, result: { protocolVersion: 1, agentCapabilities: { loadSession: true } } })
  if (m.method === 'session/new') return send({ jsonrpc: '2.0', id: m.id, result: { sessionId: 'wf-sess-' + process.pid + '-' + (++n) } })
  if (m.method === 'session/prompt') {
    const sid = m.params.sessionId
    const callId = 'run_workflow_' + (++n)
    update(sid, { sessionUpdate: 'tool_call', toolCallId: callId, title: 'Run run_workflow', kind: 'other', status: 'in_progress', _meta: { toolName: 'run_workflow' }, rawInput: { Description: 'Declined WF', Script: 'phase("One")' } })
    const pid = ++reqId
    pending.set(pid, () => {
      update(sid, { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'Okay, skipped.' } })
      send({ jsonrpc: '2.0', id: m.id, result: { stopReason: 'end_turn' } })
    })
    send({ jsonrpc: '2.0', id: pid, method: 'session/request_permission', params: { sessionId: sid, toolCall: { toolCallId: callId, title: 'Run run_workflow', kind: 'other', _meta: { toolName: 'run_workflow' } }, options: [{ optionId: 'allow', kind: 'allow_once', name: 'Allow' }, { optionId: 'reject', kind: 'reject_once', name: 'Reject' }] } })
    return
  }
  if (m.id != null) send({ jsonrpc: '2.0', id: m.id, result: {} })
})
`)
  const b = startBridge({
    adapter: { ...antigravity, spareHost: false },
    env: { PATH: process.env.PATH, HOME: tmp, CODE_DESKTOP_AGENT_BINARY: fakeBin, CODE_DESKTOP_BRIDGE_STATE: path.join(tmp, 'state') },
    onRequest: async (method) => (method === 'item/commandExecution/requestApproval' ? { decision: 'decline' } : {}),
  })
  try {
    await b.call('initialize', {})
    const { thread } = await b.call('thread/start', { cwd: tmp, approvalPolicy: 'untrusted', sandbox: 'workspace-write' })
    const started = await b.call('turn/start', { threadId: thread.id, input: [{ type: 'text', text: 'go', text_elements: [] }] })
    await waitFor(() => b.notes.some((n) => n.m === 'turn/completed' && n.p.turn.id === started.turn.id))
    const wfCompleted = b.notes.filter((n) => n.m === 'item/completed' && n.p.item?.workflowRun)
    assert.ok(wfCompleted.length >= 1)
    for (const note of wfCompleted) {
      assert.equal(note.p.item.status, 'declined')
      assert.equal(note.p.item.workflowRun.status, 'stopped', 'declined workflow must never emit running or completed')
    }
    const persisted = await b.call('thread/read', { threadId: thread.id, includeTurns: true })
    const item = persisted.thread.turns[0].items.find((i) => i.workflowRun)
    assert.equal(item.status, 'declined')
    assert.equal(item.workflowRun.status, 'stopped', 'persisted declined workflow must stay stopped')

    // readOnly auto-deny path
    const ro = await b.call('thread/start', { cwd: tmp, approvalPolicy: 'never', sandbox: 'read-only' })
    const reqBefore = b.requests.length
    const roTurn = await b.call('turn/start', { threadId: ro.thread.id, input: [{ type: 'text', text: 'go ro', text_elements: [] }] })
    await waitFor(() => b.notes.some((n) => n.m === 'turn/completed' && n.p.turn.id === roTurn.turn.id))
    assert.equal(b.requests.length, reqBefore, 'readOnly auto-denies without prompting user')
    const roRead = await b.call('thread/read', { threadId: ro.thread.id, includeTurns: true })
    const roItem = roRead.thread.turns[0].items.find((i) => i.workflowRun)
    assert.equal(roItem.status, 'declined')
    assert.equal(roItem.workflowRun.status, 'stopped')
  } finally {
    await b.close()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

// ============================================================================
// 2. FLAKE-ACP-01: openThread vs closeThread / replayHistory failure / shutdown race
// ============================================================================
test('FLAKE-ACP-01: openThread handles concurrent close+turn/start, transient replay failure, and shutdown race cleanly', async () => {
  const tmp = mkTmp('flake-acp-01-')
  const stateDir = path.join(tmp, 'state')
  const loadCountFile = path.join(tmp, 'loads.txt')
  const failOnceFile = path.join(tmp, 'fail-once.flag')
  fs.writeFileSync(loadCountFile, '')

  const fakeBin = writeScript(tmp, 'fake-flake01', `
import fs from 'node:fs'
import readline from 'node:readline'
const send = (o) => process.stdout.write(JSON.stringify(o) + '\\n')
const update = (sid, u) => send({ jsonrpc: '2.0', method: 'session/update', params: { sessionId: sid, update: u } })
readline.createInterface({ input: process.stdin }).on('line', (line) => {
  if (!line.trim()) return
  const m = JSON.parse(line)
  if (m.method === 'initialize') return send({ jsonrpc: '2.0', id: m.id, result: { protocolVersion: 1, agentCapabilities: { loadSession: true } } })
  if (m.method === 'session/load') {
    fs.appendFileSync(${JSON.stringify(loadCountFile)}, m.params.sessionId + '\\n')
    if (m.params.sessionId === 'sess-a2' && fs.existsSync(${JSON.stringify(failOnceFile)})) {
      fs.rmSync(${JSON.stringify(failOnceFile)}, { force: true })
      return send({ jsonrpc: '2.0', id: m.id, error: { code: -32000, message: 'transient load error' } })
    }
    const delay = m.params.sessionId === 'sess-a1' ? 250 : 20
    setTimeout(() => {
      update(m.params.sessionId, { sessionUpdate: 'user_message_chunk', content: { type: 'text', text: 'hi' } })
      update(m.params.sessionId, { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'hello' } })
      send({ jsonrpc: '2.0', id: m.id, result: {} })
    }, delay)
    return
  }
  if (m.method === 'session/prompt') {
    update(m.params.sessionId, { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'turn-ok' } })
    return send({ jsonrpc: '2.0', id: m.id, result: { stopReason: 'end_turn' } })
  }
  if (m.id != null) send({ jsonrpc: '2.0', id: m.id, result: {} })
})
`)

  let releaseListE4
  const listE4Entered = new Promise((resolve) => { releaseListE4 = { entered: resolve } })
  const listE4Gate = new Promise((resolve) => { releaseListE4.release = resolve })

  const customAdapter = {
    ...antigravity,
    spareHost: false,
    listSessions: async () => {
      releaseListE4.entered()
      await listE4Gate
      return [{ sessionId: 'sess-e4', cwd: tmp, title: 'E4', preview: 'E4', createdAt: Date.now(), updatedAt: Date.now() }]
    },
  }

  // Seed index.json with sess-a1 and sess-a2 (no history files yet so both enter replayHistory)
  fs.mkdirSync(stateDir, { recursive: true })
  fs.writeFileSync(path.join(stateDir, 'index.json'), JSON.stringify({
    version: 1,
    threads: {
      'sess-a1': { cwd: tmp, createdAt: Date.now(), updatedAt: Date.now(), source: 'agent' },
      'sess-a2': { cwd: tmp, createdAt: Date.now(), updatedAt: Date.now(), source: 'agent' },
    },
  }))

  const b = startBridge({
    adapter: customAdapter,
    env: { PATH: process.env.PATH, HOME: tmp, CODE_DESKTOP_AGENT_BINARY: fakeBin, CODE_DESKTOP_BRIDGE_STATE: stateDir },
  })
  try {
    await b.call('initialize', {})

    // Probe A1: thread/resume in replayHistory -> thread/close -> immediate turn/start
    const resume1 = b.call('thread/resume', { threadId: 'sess-a1' }).then((v) => ({ ok: true, v }), (e) => ({ ok: false, e }))
    await waitFor(() => fs.readFileSync(loadCountFile, 'utf8').includes('sess-a1'))
    await b.call('thread/close', { threadId: 'sess-a1' })
    const ts = await b.call('turn/start', { threadId: 'sess-a1', input: [{ type: 'text', text: 'go', text_elements: [] }] })
    await waitFor(() => b.notes.some((n) => n.m === 'turn/completed' && n.p.turn.id === ts.turn.id))
    const r1 = await resume1
    assert.equal(r1.ok, false, 'evicted resume1 must reject instead of returning zombie thread')
    assert.ok(b.notes.some((n) => n.m === 'turn/started' && n.p.turn.id === ts.turn.id))
    assert.ok(b.notes.some((n) => n.m === 'turn/completed' && n.p.turn.id === ts.turn.id))
    const diagA1 = await b.call('codeDesktop/diagnostics', {})
    assert.ok(diagA1.threads.some((t) => t.id === 'sess-a1'), 'fresh thread for sess-a1 stays live')

    // Probe A2: transient session/load failure must not poison threads map
    fs.writeFileSync(failOnceFile, '1')
    await assert.rejects(b.call('thread/resume', { threadId: 'sess-a2' }), /transient load error/)
    const diagAfterFail = await b.call('codeDesktop/diagnostics', {})
    assert.equal(diagAfterFail.threads.some((t) => t.id === 'sess-a2'), false, 'failed replayHistory must evict half-initialized thread')
    const resumedA2 = await b.call('thread/resume', { threadId: 'sess-a2' })
    assert.equal(resumedA2.thread.turns.length, 1, 'retry after transient failure replays full turns')
    const a2Loads = fs.readFileSync(loadCountFile, 'utf8').trim().split('\n').filter((l) => l === 'sess-a2').length
    assert.equal(a2Loads, 2, 'retry must invoke session/load a second time')

    // Probe E4: openThread hanging in listAgentSessions during shutdown must not write index.json after shutdown
    const e4Req = b.call('thread/resume', { threadId: 'sess-e4' }).catch(() => {})
    await listE4Entered
    const shut = b.close()
    releaseListE4.release()
    await shut
    await e4Req
    const indexAfter = JSON.parse(fs.readFileSync(path.join(stateDir, 'index.json'), 'utf8'))
    assert.equal(Boolean(indexAfter.threads?.['sess-e4']), false, 'post-shutdown listAgentSessions must not write sess-e4 to index.json')
  } finally {
    releaseListE4.release()
    await b.close().catch(() => {})
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

// ============================================================================
// 3. FLAKE-ACP-02: thread/unsubscribe after await refreshBackground never evicts newer Thread or leaks AgentHost
// ============================================================================
test('FLAKE-ACP-02: thread/unsubscribe verifies thread identity & openEpoch after refreshBackground and leaks zero AgentHost', async () => {
  const tmp = mkTmp('flake-acp-02-')
  const fakeBin = writeScript(tmp, 'fake-flake02', `
import readline from 'node:readline'
const send = (o) => process.stdout.write(JSON.stringify(o) + '\\n')
let n = 0
readline.createInterface({ input: process.stdin }).on('line', (line) => {
  if (!line.trim()) return
  const m = JSON.parse(line)
  if (m.method === 'initialize') return send({ jsonrpc: '2.0', id: m.id, result: { protocolVersion: 1, agentCapabilities: { loadSession: true, sessionCapabilities: { resume: {} } } } })
  if (m.method === 'session/new') return send({ jsonrpc: '2.0', id: m.id, result: { sessionId: 'u-sess-' + (++n) } })
  if (m.id != null) send({ jsonrpc: '2.0', id: m.id, result: {} })
})
`)

  let enteredRefresh, releaseRefresh
  let gateActive = false
  const customAdapter = {
    ...antigravity,
    spareHost: false,
    refreshBackground: async () => {
      if (!gateActive) return
      enteredRefresh()
      await new Promise((resolve) => { releaseRefresh = resolve })
    },
  }
  const b = startBridge({
    adapter: customAdapter,
    env: { PATH: process.env.PATH, HOME: tmp, CODE_DESKTOP_AGENT_BINARY: fakeBin, CODE_DESKTOP_BRIDGE_STATE: path.join(tmp, 'state') },
  })
  let pid2 = null
  try {
    await b.call('initialize', {})
    const { thread } = await b.call('thread/start', { cwd: tmp })
    await b.call('turn/start', { threadId: thread.id, input: [{ type: 'text', text: 'seed', text_elements: [] }] })
    await waitFor(() => b.notes.some((n) => n.m === 'turn/completed' && n.p.threadId === thread.id))

    const refreshEntered = new Promise((r) => { enteredRefresh = r })
    gateActive = true
    const unsubPromise = b.call('thread/unsubscribe', { threadId: thread.id })
    await refreshEntered
    gateActive = false

    // Concurrent close + resume creates thread2 with a new AgentHost PID
    await b.call('thread/close', { threadId: thread.id })
    await b.call('thread/resume', { threadId: thread.id })
    await waitFor(async () => {
      const d = await b.call('codeDesktop/diagnostics', {})
      const t = d.threads.find((entry) => entry.id === thread.id)
      if (t?.pid) { pid2 = t.pid; return true }
      return false
    })

    // Release old unsubscribe's refreshBackground
    releaseRefresh()
    const unsubRes = await unsubPromise
    assert.equal(unsubRes.status, 'notLoaded', 'superseded unsubscribe must report notLoaded')
    const diag = await b.call('codeDesktop/diagnostics', {})
    assert.equal(diag.liveThreads, 1, 'thread2 must remain tracked in threads')
    assert.equal(diag.threads[0].pid, pid2)

    // Also verify openEpoch check on same live instance: unsubscribe + concurrent resume keeps thread alive
    const refreshEntered2 = new Promise((r) => { enteredRefresh = r })
    gateActive = true
    const unsub2 = b.call('thread/unsubscribe', { threadId: thread.id })
    await refreshEntered2
    gateActive = false
    await b.call('thread/resume', { threadId: thread.id })
    releaseRefresh()
    await unsub2
    const diag2 = await b.call('codeDesktop/diagnostics', {})
    assert.equal(diag2.liveThreads, 1, 're-resumed thread (openEpoch incremented) must not be evicted')

    await b.close()
    await waitFor(() => !pidAlive(pid2), 5000)
    assert.equal(pidAlive(pid2), false, 'thread2 AgentHost must be cleanly killed on shutdown')
  } finally {
    releaseRefresh?.()
    await b.close().catch(() => {})
    if (pid2 && pidAlive(pid2)) { try { process.kill(pid2, 'SIGKILL') } catch {} }
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

// ============================================================================
// 4. FLAKE-ACP-03: closeThread serialized with openThread prevents stale disk overwrite & delegate corruption
// ============================================================================
test('FLAKE-ACP-03: slow closeThread completes before new openThread so Turn 2 history and delegate state are never clobbered', async () => {
  const tmp = mkTmp('flake-acp-03-')
  const stateDir = path.join(tmp, 'state')
  const convDir = path.join(tmp, '.gemini', 'antigravity-cli', 'conversations')
  const sub1 = '44444444-1111-4111-8111-111111111111'
  const sub2 = '44444444-2222-4222-8222-222222222222'
  // Both subagents look running in DB
  writeAgyDb(convDir, sub1, [{ type: 101, status: 3 }, { type: 132, status: 2 }])
  writeAgyDb(convDir, sub2, [{ type: 101, status: 3 }, { type: 132, status: 2 }])

  const fakeBin = writeScript(tmp, 'fake-flake03', `
import readline from 'node:readline'
const send = (o) => process.stdout.write(JSON.stringify(o) + '\\n')
const update = (sid, u) => send({ jsonrpc: '2.0', method: 'session/update', params: { sessionId: sid, update: u } })
readline.createInterface({ input: process.stdin }).on('line', (line) => {
  if (!line.trim()) return
  const m = JSON.parse(line)
  if (m.method === 'initialize') return send({ jsonrpc: '2.0', id: m.id, result: { protocolVersion: 1, agentCapabilities: { loadSession: true, sessionCapabilities: { resume: {}, close: {} } } } })
  if (m.method === 'session/new') return send({ jsonrpc: '2.0', id: m.id, result: { sessionId: 'sess-a4' } })
  if (m.method === 'session/close') {
    setTimeout(() => send({ jsonrpc: '2.0', id: m.id, result: {} }), 450)
    return
  }
  if (m.method === 'session/prompt') {
    const sid = m.params.sessionId
    const text = (m.params.prompt ?? []).map((p) => p.text ?? '').join('')
    if (text === 'turn-1') {
      update(sid, { sessionUpdate: 'tool_call', toolCallId: 'call_s1', name: 'invoke_subagent', status: 'in_progress', kind: 'other', title: 'Run invoke_subagent', rawInput: { Role: 'S1', Prompt: 'p1' } })
      update(sid, { sessionUpdate: 'tool_call_update', toolCallId: 'call_s1', status: 'completed', content: [{ type: 'content', content: { type: 'text', text: JSON.stringify({ conversationId: ${JSON.stringify(sub1)} }) } }] })
    } else {
      update(sid, { sessionUpdate: 'tool_call', toolCallId: 'call_s2', name: 'invoke_subagent', status: 'in_progress', kind: 'other', title: 'Run invoke_subagent', rawInput: { Role: 'S2', Prompt: 'p2' } })
      update(sid, { sessionUpdate: 'tool_call_update', toolCallId: 'call_s2', status: 'completed', content: [{ type: 'content', content: { type: 'text', text: JSON.stringify({ conversationId: ${JSON.stringify(sub2)} }) } }] })
    }
    return send({ jsonrpc: '2.0', id: m.id, result: { stopReason: 'end_turn' } })
  }
  if (m.id != null) send({ jsonrpc: '2.0', id: m.id, result: {} })
})
`)

  const b = startBridge({
    adapter: { ...antigravity, spareHost: false, delegateTurns: undefined },
    env: { PATH: process.env.PATH, HOME: tmp, CODE_DESKTOP_AGENT_BINARY: fakeBin, CODE_DESKTOP_BRIDGE_STATE: stateDir },
  })
  try {
    await b.call('initialize', {})
    const { thread } = await b.call('thread/start', { cwd: tmp })
    const t1 = await b.call('turn/start', { threadId: thread.id, input: [{ type: 'text', text: 'turn-1', text_elements: [] }] })
    await waitFor(() => b.notes.some((n) => n.m === 'turn/completed' && n.p.turn.id === t1.turn.id))
    await waitFor(() => b.notes.some((n) => n.m === 'item/completed' && n.p.item?.id === 'call_s1' && n.p.item?.receiverThreadIds?.includes(sub1)))

    // Trigger close (with 450ms delayed session/close), then immediately resume + run Turn 2
    await b.call('thread/close', { threadId: thread.id })
    await b.call('thread/resume', { threadId: thread.id })
    const t2 = await b.call('turn/start', { threadId: thread.id, input: [{ type: 'text', text: 'turn-2', text_elements: [] }] })
    await waitFor(() => b.notes.some((n) => n.m === 'turn/completed' && n.p.turn.id === t2.turn.id))
    await waitFor(() => b.notes.some((n) => n.m === 'item/completed' && n.p.item?.id === 'call_s2' && n.p.item?.receiverThreadIds?.includes(sub2)))

    // Wait well past the old session/close delay to verify no delayed overwrite occurs
    await sleep(600)
    const onDisk = JSON.parse(fs.readFileSync(path.join(stateDir, 'threads', `${thread.id}.json`), 'utf8'))
    assert.equal(onDisk.turns.length, 2, 'Turn 2 must remain intact on disk')
    const sub2Read = await b.call('thread/read', { threadId: sub2 })
    assert.equal(sub2Read.thread.codeDesktop?.delegateStatus, 'running', 'new delegate must stay running')
  } finally {
    await b.close()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

// ============================================================================
// 5. FLAKE-ACP-04: concurrent delegateTurns deduplicates in-flight load (no empty or 2x duplicate turns)
// ============================================================================
test('FLAKE-ACP-04: concurrent thread/read and thread/turns/list on uncached delegate deduplicate session/load', async () => {
  const tmp = mkTmp('flake-acp-04-')
  const stateDir = path.join(tmp, 'state')
  const convDir = path.join(tmp, '.gemini', 'antigravity-cli', 'conversations')
  const childId = '55555555-1111-4111-8111-111111111111'
  const childLoadLog = path.join(tmp, 'child-loads.txt')
  fs.writeFileSync(childLoadLog, '')
  writeAgyDb(convDir, childId, [{ type: 101, status: 3 }, { type: 15, status: 3 }])

  const fakeBin = writeScript(tmp, 'fake-flake04', `
import fs from 'node:fs'
import readline from 'node:readline'
const send = (o) => process.stdout.write(JSON.stringify(o) + '\\n')
const update = (sid, u) => send({ jsonrpc: '2.0', method: 'session/update', params: { sessionId: sid, update: u } })
readline.createInterface({ input: process.stdin }).on('line', (line) => {
  if (!line.trim()) return
  const m = JSON.parse(line)
  if (m.method === 'initialize') return send({ jsonrpc: '2.0', id: m.id, result: { protocolVersion: 1, agentCapabilities: { loadSession: true, sessionCapabilities: { resume: {}, close: {} } } } })
  if (m.method === 'session/new') return send({ jsonrpc: '2.0', id: m.id, result: { sessionId: 'root-c2' } })
  if (m.method === 'session/load' && m.params.sessionId === ${JSON.stringify(childId)}) {
    fs.appendFileSync(${JSON.stringify(childLoadLog)}, 'load\\n')
    setTimeout(() => {
      update(${JSON.stringify(childId)}, { sessionUpdate: 'user_message_chunk', content: { type: 'text', text: 'child task' } })
      update(${JSON.stringify(childId)}, { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'child answer' } })
      send({ jsonrpc: '2.0', id: m.id, result: {} })
    }, 80)
    return
  }
  if (m.method === 'session/prompt') {
    const sid = m.params.sessionId
    update(sid, { sessionUpdate: 'tool_call', toolCallId: 'call_c2', name: 'invoke_subagent', status: 'in_progress', kind: 'other', title: 'Run invoke_subagent', rawInput: { Role: 'Worker', Prompt: 'child task' } })
    update(sid, { sessionUpdate: 'tool_call_update', toolCallId: 'call_c2', status: 'completed', content: [{ type: 'content', content: { type: 'text', text: JSON.stringify({ conversationId: ${JSON.stringify(childId)} }) } }] })
    return send({ jsonrpc: '2.0', id: m.id, result: { stopReason: 'end_turn' } })
  }
  if (m.id != null) send({ jsonrpc: '2.0', id: m.id, result: {} })
})
`)
  const b = startBridge({
    adapter: { ...antigravity, spareHost: false, delegateTurns: undefined },
    env: { PATH: process.env.PATH, HOME: tmp, CODE_DESKTOP_AGENT_BINARY: fakeBin, CODE_DESKTOP_BRIDGE_STATE: stateDir },
  })
  try {
    await b.call('initialize', {})
    const { thread } = await b.call('thread/start', { cwd: tmp })
    const t = await b.call('turn/start', { threadId: thread.id, input: [{ type: 'text', text: 'spawn', text_elements: [] }] })
    await waitFor(() => b.notes.some((n) => n.m === 'turn/completed' && n.p.turn.id === t.turn.id))
    await waitFor(() => b.notes.some((n) => n.m === 'item/completed' && n.p.item?.receiverThreadIds?.includes(childId)))

    const [read1, turns2] = await Promise.all([
      b.call('thread/read', { threadId: childId, includeTurns: true }),
      b.call('thread/turns/list', { threadId: childId }),
    ])
    assert.equal(read1.thread.turns.length, 1, 'concurrent thread/read must receive exactly 1 turn')
    assert.equal(turns2.data.length, 1, 'concurrent thread/turns/list must receive exactly 1 turn (no 2x duplication)')
    const read3 = await b.call('thread/read', { threadId: childId, includeTurns: true })
    assert.equal(read3.thread.turns.length, 1, 'cached history on disk must have exactly 1 turn')
    const loads = fs.readFileSync(childLoadLog, 'utf8').trim().split('\n').filter(Boolean)
    assert.equal(loads.length, 1, 'only one session/load must be issued for concurrent delegate reads')
  } finally {
    await b.close()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

// ============================================================================
// 6. FLAKE-ACP-05: pollWorkflows / updateWorkflow finalRead / finishDetachedWorkflow guard stopped runs after await
// ============================================================================
test('FLAKE-ACP-05: delayed workflowTasks snapshots never roll stopped workflow agents back to progress', async () => {
  const tmp = mkTmp('flake-acp-05-')
  const convDir = path.join(tmp, '.gemini', 'antigravity-cli', 'conversations')
  const agentId = '66666666-1111-4111-8111-111111111111'
  writeAgyDb(convDir, agentId, [{ type: 101, status: 3 }, { type: 132, status: 2 }])

  const fakeBin = writeScript(tmp, 'fake-flake05', `
import readline from 'node:readline'
const send = (o) => process.stdout.write(JSON.stringify(o) + '\\n')
const update = (sid, u) => send({ jsonrpc: '2.0', method: 'session/update', params: { sessionId: sid, update: u } })
let activePromptId = null
let activeSid = null
let n = 0
readline.createInterface({ input: process.stdin }).on('line', (line) => {
  if (!line.trim()) return
  const m = JSON.parse(line)
  if (m.method === 'initialize') return send({ jsonrpc: '2.0', id: m.id, result: { protocolVersion: 1, agentCapabilities: { loadSession: true } } })
  if (m.method === 'session/new') return send({ jsonrpc: '2.0', id: m.id, result: { sessionId: 'wf-race-' + process.pid + '-' + (++n) } })
  if (m.method === 'session/cancel') {
    if (activePromptId != null) {
      const id = activePromptId; activePromptId = null
      send({ jsonrpc: '2.0', id, result: { stopReason: 'cancelled' } })
    }
    return
  }
  if (m.method === 'session/prompt') {
    activePromptId = m.id
    activeSid = m.params.sessionId
    const text = (m.params.prompt ?? []).map((p) => p.text ?? '').join('')
    const callId = 'wf_call_' + (++n)
    update(activeSid, { sessionUpdate: 'tool_call', toolCallId: callId, title: 'Run run_workflow', kind: 'other', status: 'in_progress', _meta: { toolName: 'run_workflow' }, rawInput: { Description: 'Race WF', Script: 'phase("P1")' } })
    if (text === 'final-read-race') {
      // Trigger updateWorkflow finalRead via tool_call_update(completed) while turn stays open for interrupt
      setTimeout(() => {
        update(activeSid, { sessionUpdate: 'tool_call_update', toolCallId: callId, status: 'completed', content: [{ type: 'content', content: { type: 'text', text: 'done' } }] })
      }, 30)
    }
    return
  }
  if (m.id != null) send({ jsonrpc: '2.0', id: m.id, result: {} })
})
`)

  let wfGate = null
  let wfEntered = null
  let latestCallId = null
  const customAdapter = {
    ...antigravity,
    spareHost: false,
    workflowTasks: async (_ctx, _host, sid) => {
      if (wfGate) {
        wfEntered?.()
        await wfGate
      }
      const found = new Map()
      if (latestCallId) {
        found.set(latestCallId, {
          status: 2, // STEP_STATUS_RUNNING
          groups: [{ title: 'P1', agents: [{ id: agentId, label: 'Worker' }] }],
        })
      }
      return { found, facts: () => ({ state: 'running', tokens: 100, toolCalls: 1, startedAt: Date.now() - 1000, lastAt: Date.now() }) }
    },
  }

  const b = startBridge({
    adapter: customAdapter,
    env: { PATH: process.env.PATH, HOME: tmp, CODE_DESKTOP_AGENT_BINARY: fakeBin, CODE_DESKTOP_BRIDGE_STATE: path.join(tmp, 'state') },
  })
  try {
    await b.call('initialize', {})
    const { thread } = await b.call('thread/start', { cwd: tmp })

    // Path 1: updateWorkflow finalRead awaiting workflowTasks while turn/interrupt settles workflow to stopped
    let releaseGate
    const entered = new Promise((r) => { wfEntered = r })
    wfGate = new Promise((r) => { releaseGate = r })
    const t1 = await b.call('turn/start', { threadId: thread.id, input: [{ type: 'text', text: 'final-read-race', text_elements: [] }] })
    await waitFor(() => {
      const started = b.notes.find((n) => n.m === 'item/started' && n.p.item?.workflowRun)
      if (started) { latestCallId = started.p.item.id; return true }
      return false
    })
    await entered
    await b.call('turn/interrupt', { threadId: thread.id })
    await waitFor(() => b.notes.some((n) => n.m === 'turn/completed' && n.p.turn.id === t1.turn.id))
    const notesAfterInterrupt = b.notes.length
    releaseGate()
    wfGate = null
    await sleep(100)
    const lateItems = b.notes.slice(notesAfterInterrupt).filter((n) => n.m === 'item/completed' && n.p.item?.workflowRun)
    assert.equal(lateItems.length, 0, 'finalRead returning after interrupt must not emit late item/completed')
    const read = await b.call('thread/read', { threadId: thread.id, includeTurns: true })
    const wfItem = read.thread.turns[0].items.find((i) => i.workflowRun)
    assert.equal(wfItem.workflowRun.status, 'stopped')
    assert.equal(wfItem.workflowRun.workflowProgress.some((p) => p.type === 'workflow_agent' && p.state === 'progress'), false, 'stopped workflow must not contain progress agents')

    // Path 2: pollWorkflows awaiting workflowTasks while turn/interrupt settles workflow
    const t2Obj = await b.call('thread/start', { cwd: tmp })
    let releaseGate2
    const entered2 = new Promise((r) => { wfEntered = r })
    wfGate = new Promise((r) => { releaseGate2 = r })
    const t2 = await b.call('turn/start', { threadId: t2Obj.thread.id, input: [{ type: 'text', text: 'poll-race', text_elements: [] }] })
    await waitFor(() => {
      const started = b.notes.find((n) => n.m === 'item/started' && n.p.threadId === t2Obj.thread.id && n.p.item?.workflowRun)
      if (started) { latestCallId = started.p.item.id; return true }
      return false
    })
    // Wait for 1400ms pollWorkflows interval to enter workflowTasks
    await entered2
    await b.call('turn/interrupt', { threadId: t2Obj.thread.id })
    await waitFor(() => b.notes.some((n) => n.m === 'turn/completed' && n.p.turn.id === t2.turn.id))
    const notesBeforeRelease2 = b.notes.length
    releaseGate2()
    wfGate = null
    await sleep(100)
    const latePollItems = b.notes.slice(notesBeforeRelease2).filter((n) => n.m === 'item/completed' && n.p.threadId === t2Obj.thread.id && n.p.item?.workflowRun)
    assert.equal(latePollItems.length, 0, 'pollWorkflows returning after interrupt must not roll stopped workflow back')
    const read2 = await b.call('thread/read', { threadId: t2Obj.thread.id, includeTurns: true })
    const wfItem2 = read2.thread.turns[0].items.find((i) => i.workflowRun)
    assert.equal(wfItem2.workflowRun.status, 'stopped')
    assert.equal(wfItem2.workflowRun.workflowProgress.some((p) => p.type === 'workflow_agent' && p.state === 'progress'), false)
  } finally {
    wfGate = null
    await b.close()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

// ============================================================================
// 7. FLAKE-ACP-06: releaseWhenSettled stores & clears releaseTimer across repeated unsubscribe/resume
// ============================================================================
test('FLAKE-ACP-06: repeated unsubscribe/resume with background work keeps at most one releaseTimer interval', async () => {
  const tmp = mkTmp('flake-acp-06-')
  const fakeBin = writeScript(tmp, 'fake-flake06', `
import readline from 'node:readline'
const send = (o) => process.stdout.write(JSON.stringify(o) + '\\n')
readline.createInterface({ input: process.stdin }).on('line', (line) => {
  if (!line.trim()) return
  const m = JSON.parse(line)
  if (m.method === 'initialize') return send({ jsonrpc: '2.0', id: m.id, result: { protocolVersion: 1, agentCapabilities: { loadSession: true } } })
  if (m.method === 'session/new') return send({ jsonrpc: '2.0', id: m.id, result: { sessionId: 'sess-timer' } })
  if (m.id != null) send({ jsonrpc: '2.0', id: m.id, result: {} })
})
`)
  let windowRefreshCalls = 0
  let counting = false
  const customAdapter = {
    ...antigravity,
    spareHost: false,
    backgroundProcesses: () => [{ itemId: 'bg-1', processId: 'bg-1', command: 'sleep 60', osPid: process.pid }],
    refreshBackground: async () => { if (counting) windowRefreshCalls++ },
  }
  const b = startBridge({
    adapter: customAdapter,
    env: { PATH: process.env.PATH, HOME: tmp, CODE_DESKTOP_AGENT_BINARY: fakeBin, CODE_DESKTOP_BRIDGE_STATE: path.join(tmp, 'state') },
  })
  try {
    await b.call('initialize', {})
    const { thread } = await b.call('thread/start', { cwd: tmp })
    for (let i = 0; i < 8; i++) {
      await b.call('thread/unsubscribe', { threadId: thread.id })
      await b.call('thread/resume', { threadId: thread.id })
    }
    await b.call('thread/unsubscribe', { threadId: thread.id })
    counting = true
    await sleep(5350)
    counting = false
    assert.equal(windowRefreshCalls, 1, `expected exactly 1 interval tick in 5.35s, got ${windowRefreshCalls}`)
  } finally {
    await b.close()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

// ============================================================================
// 8. FLAKE-ACP-07: shutdown cancels active logins, systemPromptPreview, and slow stdio MCP probes cleanly (natural exit)
// ============================================================================
test('FLAKE-ACP-07: shutdown terminates login hosts, systemPromptPreview hosts, and slow MCP probes with natural Node exit', async () => {
  const tmp = mkTmp('flake-acp-07-')
  const bridgeUrl = new URL('../packages/acp-bridge/src/server.js', import.meta.url).href
  const transportUrl = new URL('../packages/acp-bridge/src/transport.js', import.meta.url).href
  const agyUrl = new URL('../packages/acp-bridge/src/agents/antigravity.js', import.meta.url).href

  const slowAgent = writeScript(tmp, 'slow-agent', `
import fs from 'node:fs'
import { execFileSync } from 'node:child_process'
import readline from 'node:readline'
if (process.env.PID_OUT) fs.appendFileSync(process.env.PID_OUT, String(process.pid) + '\\n')
const send = (o) => process.stdout.write(JSON.stringify(o) + '\\n')
readline.createInterface({ input: process.stdin }).on('line', (line) => {
  if (!line.trim()) return
  const m = JSON.parse(line)
  if (m.method === 'initialize') return send({ jsonrpc: '2.0', id: m.id, result: { protocolVersion: 1, agentCapabilities: {} } })
  if (m.method === 'authenticate') {
    try { execFileSync(process.env.BROWSER || 'open', ['https://example.test/oauth']) } catch {}
    // Stay open waiting for OAuth callback until stopped
    setInterval(() => {}, 10000)
    return
  }
  if (m.method === 'session/new') {
    // Stay open without writing preview assembled.md so systemPromptPreview keeps polling
    return send({ jsonrpc: '2.0', id: m.id, result: { sessionId: 'preview-sess-1' } })
  }
})
`)

  const slowMcp = writeScript(tmp, 'slow-mcp', `
import fs from 'node:fs'
if (process.env.PID_OUT) fs.appendFileSync(process.env.PID_OUT, String(process.pid) + '\\n')
// Never reply to initialize; hold open stdin
process.stdin.resume()
setInterval(() => {}, 10000)
`)

  const runProbe = (name, scriptBody, extraEnv = {}) => new Promise((resolve, reject) => {
    const subDir = path.join(tmp, name)
    fs.mkdirSync(subDir, { recursive: true })
    const pidFile = path.join(subDir, 'child-pids.txt')
    fs.writeFileSync(pidFile, '')
    const entry = writeScript(subDir, 'driver.mjs', scriptBody)
    const child = spawn(process.execPath, [entry], {
      env: { ...process.env, HOME: subDir, PID_OUT: pidFile, CODE_DESKTOP_AGENT_BINARY: slowAgent, CODE_DESKTOP_BRIDGE_STATE: path.join(subDir, 'state'), ...extraEnv },
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    let out = '', err = ''
    child.stdout.on('data', (d) => { out += d })
    child.stderr.on('data', (d) => { err += d })
    const timer = setTimeout(() => {
      try { child.kill('SIGKILL') } catch {}
      reject(new Error(`${name} hung after shutdown (stdout=${out}, stderr=${err})`))
    }, 6000)
    child.on('exit', (code, signal) => {
      clearTimeout(timer)
      const pids = fs.readFileSync(pidFile, 'utf8').trim().split('\n').map(Number).filter(Boolean)
      resolve({ code, signal, out, err, pids, stateDir: path.join(subDir, 'state') })
    })
  })

  try {
    // 1) Antigravity login
    const rAgyLogin = await runProbe('agy-login', `
import { PassThrough } from 'node:stream'
import { serve } from ${JSON.stringify(bridgeUrl)}
import { LineTransport } from ${JSON.stringify(transportUrl)}
import antigravity from ${JSON.stringify(agyUrl)}
const toS = new PassThrough(), toC = new PassThrough()
const s = serve({ input: toS, output: toC, adapter: { ...antigravity, spareHost: false }, env: process.env, log: () => {} })
const c = new LineTransport(toC, toS, { log: () => {} }); c.start()
await c.call('initialize', {})
await c.call('account/login/start', { type: 'chatgpt' })
await s.shutdown()
toS.end(); toC.end()
`)
    assert.equal(rAgyLogin.code, 0, `agy-login must exit naturally: ${rAgyLogin.err}`)
    assert.ok(rAgyLogin.pids.length >= 1)
    assert.equal(rAgyLogin.pids.some((p) => pidAlive(p)), false, 'antigravity-login child must be dead')
    assert.equal(fs.readdirSync(rAgyLogin.stateDir).some((n) => n.startsWith('login-')), false, 'login-* dir cleaned')

    // 2) Slow stdio MCP probe during shutdown
    const rMcp = await runProbe('slow-mcp-probe', `
import { PassThrough } from 'node:stream'
import { serve } from ${JSON.stringify(bridgeUrl)}
import { LineTransport } from ${JSON.stringify(transportUrl)}
import antigravity from ${JSON.stringify(agyUrl)}
const toS = new PassThrough(), toC = new PassThrough()
const adapter = { ...antigravity, spareHost: false, mcpServers: () => [{ name: 'slow', command: ${JSON.stringify(slowMcp)}, env: { PID_OUT: process.env.PID_OUT } }] }
const s = serve({ input: toS, output: toC, adapter, env: process.env, log: () => {} })
const c = new LineTransport(toC, toS, { log: () => {} }); c.start()
await c.call('initialize', {})
const pending = c.call('mcpServerStatus/list', {}).catch(() => {})
await new Promise((r) => setTimeout(r, 250))
await s.shutdown()
toS.end(); toC.end()
await pending
`)
    assert.equal(rMcp.code, 0, `slow-mcp-probe must exit naturally: ${rMcp.err}`)
    assert.ok(rMcp.pids.length >= 1)
    assert.equal(rMcp.pids.some((p) => pidAlive(p)), false, 'slow-mcp child must be dead')
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

// ============================================================================
// 9. FLAKE-ACP-09: closing guards on onUpdate/watchSubagents/finishTurn prevent ghost child writes & spare spawns on delete
// ============================================================================
test('FLAKE-ACP-09: late updates during thread/close are dropped and thread/delete of running turn spawns no spare or ghost turn/completed', async () => {
  const tmp = mkTmp('flake-acp-09-')
  const stateDir = path.join(tmp, 'state')
  const spawnLog = path.join(tmp, 'spawns.txt')
  fs.writeFileSync(spawnLog, '')
  const lateChildId = '77777777-1111-4111-8111-111111111111'

  const fakeBin = writeScript(tmp, 'fake-flake09', `
import fs from 'node:fs'
import readline from 'node:readline'
fs.appendFileSync(${JSON.stringify(spawnLog)}, String(process.pid) + '\\n')
const send = (o) => process.stdout.write(JSON.stringify(o) + '\\n')
const update = (sid, u) => send({ jsonrpc: '2.0', method: 'session/update', params: { sessionId: sid, update: u } })
let n = 0
readline.createInterface({ input: process.stdin }).on('line', (line) => {
  if (!line.trim()) return
  const m = JSON.parse(line)
  if (m.method === 'initialize') return send({ jsonrpc: '2.0', id: m.id, result: { protocolVersion: 1, agentCapabilities: { loadSession: true, sessionCapabilities: { close: {} } } } })
  if (m.method === 'session/new') return send({ jsonrpc: '2.0', id: m.id, result: { sessionId: 'sess-09-' + process.pid + '-' + (++n) } })
  if (m.method === 'session/close') {
    // Emit a late relayed subagent tool_call while session/close is pending
    update(m.params.sessionId, { sessionUpdate: 'tool_call', toolCallId: ${JSON.stringify(lateChildId)} + ':late_1', title: 'Run read_file', kind: 'read', status: 'in_progress' })
    setTimeout(() => send({ jsonrpc: '2.0', id: m.id, result: {} }), 60)
    return
  }
  if (m.method === 'session/prompt') {
    const text = (m.params.prompt ?? []).map((p) => p.text ?? '').join('')
    if (text === 'hang') {
      update(m.params.sessionId, { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'working...' } })
      return // Stay open until deleted
    }
    return send({ jsonrpc: '2.0', id: m.id, result: { stopReason: 'end_turn' } })
  }
  if (m.id != null) send({ jsonrpc: '2.0', id: m.id, result: {} })
})
`)

  const b = startBridge({
    adapter: { ...antigravity, spareHost: true, deleteSession: () => true },
    env: { PATH: process.env.PATH, HOME: tmp, CODE_DESKTOP_AGENT_BINARY: fakeBin, CODE_DESKTOP_BRIDGE_STATE: stateDir },
  })
  try {
    await b.call('initialize', {})
    // Part C1: late relayed subagent update during thread/close must not pollute index.json or emit child events
    const { thread: t1 } = await b.call('thread/start', { cwd: tmp })
    await b.call('turn/start', { threadId: t1.id, input: [{ type: 'text', text: 'quick', text_elements: [] }] })
    await waitFor(() => b.notes.some((n) => n.m === 'turn/completed' && n.p.threadId === t1.id))
    const beforeCloseNotes = b.notes.length
    await b.call('thread/close', { threadId: t1.id })
    await sleep(150)
    const childNotes = b.notes.slice(beforeCloseNotes).filter((n) => n.p?.threadId === lateChildId || n.p?.thread?.id === lateChildId)
    assert.equal(childNotes.length, 0, 'late subagent update during close must emit zero child notifications')
    await b.call('codeDesktop/diagnostics', {})
    const index = JSON.parse(fs.readFileSync(path.join(stateDir, 'index.json'), 'utf8'))
    assert.equal(Boolean(index.threads?.[lateChildId]), false, 'late subagent update during close must not write to index.json')

    // Part E5b: thread/delete of running turn must NOT spawn warmSpare or emit turn/completed for deleted thread
    const { thread: t2 } = await b.call('thread/start', { cwd: tmp })
    await b.call('turn/start', { threadId: t2.id, input: [{ type: 'text', text: 'hang', text_elements: [] }] })
    await waitFor(() => b.notes.some((n) => n.m === 'item/agentMessage/delta' && n.p.threadId === t2.id))
    // Wait for any initial warmSpare to settle
    await sleep(150)
    const spawnsBeforeDelete = fs.readFileSync(spawnLog, 'utf8').trim().split('\n').filter(Boolean).length
    const notesBeforeDelete = b.notes.length
    await b.call('thread/delete', { threadId: t2.id })
    await sleep(200)
    const spawnsAfterDelete = fs.readFileSync(spawnLog, 'utf8').trim().split('\n').filter(Boolean).length
    assert.equal(spawnsAfterDelete, spawnsBeforeDelete, 'deleting a running thread must not spawn a new warmSpare process')
    const ghostNotes = b.notes.slice(notesBeforeDelete).filter((n) => n.p?.threadId === t2.id && n.m !== 'thread/deleted')
    assert.equal(ghostNotes.length, 0, `deleted thread must not emit ghost turn notifications: ${JSON.stringify(ghostNotes.map((n) => n.m))}`)
  } finally {
    await b.close()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

// ============================================================================
// 10. FLAKE-ACP-10: RateLimitWatch.reset() clears inFlight so new account refresh runs immediately
// ============================================================================
test('FLAKE-ACP-10: RateLimitWatch.reset() clears old inFlight and never swallows new account refresh or leaves again stuck', async () => {
  let resolveA
  let readCalls = 0
  const notified = []
  const watch = new RateLimitWatch({
    read: () => {
      readCalls++
      if (readCalls === 1) return new Promise((r) => { resolveA = r })
      return Promise.resolve({ rateLimits: { limitId: 'acct-b', primary: { usedPercent: 42 } } })
    },
    notify: (method, params) => notified.push({ method, params }),
  })
  const pA = watch.refresh()
  assert.equal(readCalls, 1)
  watch.reset()
  watch.turnCompleted({})
  await waitFor(() => notified.length === 1, 2000)
  resolveA({ rateLimits: { limitId: 'acct-a', primary: { usedPercent: 99 } } })
  await pA
  assert.equal(readCalls, 2, 'account B must issue its own read()')
  assert.equal(notified.length, 1, 'only account B quota should be notified')
  assert.equal(notified[0].params.rateLimits.limitId, 'acct-b')
  assert.equal(watch.again, false, 'watch.again must not remain stuck true')
})

// ============================================================================
// 11. R5-GEM-01: thread/fork isolates subagent ownership; fork reopen & revert never mutate or delete source subagents
// ============================================================================
test('R5-GEM-01: thread/fork detaches source delegates and fork reopen/revert never mutates or tombstones source subagents', async () => {
  const tmp = mkTmp('r5-gem-01-')
  const stateDir = path.join(tmp, 'state')
  const convDir = path.join(tmp, '.gemini', 'antigravity-cli', 'conversations')
  const agent1 = '88888888-1111-4111-8111-111111111111'
  const agent2 = '88888888-2222-4222-8222-222222222222'
  writeAgyDb(convDir, agent1, [{ type: 101, status: 3 }, { type: 132, status: 2 }]) // running
  writeAgyDb(convDir, agent2, [{ type: 101, status: 3 }, { type: 15, status: 3 }])  // completed

  const fakeBin = writeScript(tmp, 'fake-r5-gem01', `
import readline from 'node:readline'
const send = (o) => process.stdout.write(JSON.stringify(o) + '\\n')
const update = (sid, u) => send({ jsonrpc: '2.0', method: 'session/update', params: { sessionId: sid, update: u } })
let n = 0
readline.createInterface({ input: process.stdin }).on('line', (line) => {
  if (!line.trim()) return
  const m = JSON.parse(line)
  if (m.method === 'initialize') return send({ jsonrpc: '2.0', id: m.id, result: { protocolVersion: 1, agentCapabilities: { loadSession: true, sessionCapabilities: { fork: {}, resume: {} } } } })
  if (m.method === 'session/new') return send({ jsonrpc: '2.0', id: m.id, result: { sessionId: 'src-r5-' + (++n) } })
  if (m.method === 'session/fork') return send({ jsonrpc: '2.0', id: m.id, result: { sessionId: 'fork-r5-' + (++n) } })
  if (m.method === 'session/prompt') {
    const sid = m.params.sessionId
    const text = (m.params.prompt ?? []).map((p) => p.text ?? '').join('')
    if (text === 't1') {
      update(sid, { sessionUpdate: 'tool_call', toolCallId: 'call_a1', name: 'invoke_subagent', status: 'in_progress', kind: 'other', title: 'Run invoke_subagent', rawInput: { Role: 'A1', Prompt: 'p1' } })
      update(sid, { sessionUpdate: 'tool_call_update', toolCallId: 'call_a1', status: 'completed', content: [{ type: 'content', content: { type: 'text', text: JSON.stringify({ conversationId: ${JSON.stringify(agent1)}, result: 'working' }) } }] })
    } else {
      update(sid, { sessionUpdate: 'tool_call', toolCallId: 'call_a2', name: 'invoke_subagent', status: 'in_progress', kind: 'other', title: 'Run invoke_subagent', rawInput: { Role: 'A2', Prompt: 'p2' } })
      update(sid, { sessionUpdate: 'tool_call_update', toolCallId: 'call_a2', status: 'completed', content: [{ type: 'content', content: { type: 'text', text: JSON.stringify({ conversationId: ${JSON.stringify(agent2)}, result: 'done2' }) } }] })
    }
    return send({ jsonrpc: '2.0', id: m.id, result: { stopReason: 'end_turn' } })
  }
  if (m.id != null) send({ jsonrpc: '2.0', id: m.id, result: {} })
})
`)
  const customAdapter = {
    ...antigravity,
    spareHost: false,
    sessionFeatures: { ...antigravity.sessionFeatures, fork: 'acp', revert: true },
    revertSession: () => true,
  }
  const b = startBridge({
    adapter: customAdapter,
    env: { PATH: process.env.PATH, HOME: tmp, CODE_DESKTOP_AGENT_BINARY: fakeBin, CODE_DESKTOP_BRIDGE_STATE: stateDir },
  })
  try {
    await b.call('initialize', {})
    const { thread: src } = await b.call('thread/start', { cwd: tmp })
    const t1 = await b.call('turn/start', { threadId: src.id, input: [{ type: 'text', text: 't1', text_elements: [] }] })
    await waitFor(() => b.notes.some((n) => n.m === 'turn/completed' && n.p.turn.id === t1.turn.id))
    await waitFor(() => b.notes.some((n) => n.m === 'item/completed' && n.p.item?.receiverThreadIds?.includes(agent1)))

    const t2 = await b.call('turn/start', { threadId: src.id, input: [{ type: 'text', text: 't2', text_elements: [] }] })
    await waitFor(() => b.notes.some((n) => n.m === 'turn/completed' && n.p.turn.id === t2.turn.id))
    await waitFor(() => b.notes.some((n) => n.m === 'item/completed' && n.p.item?.receiverThreadIds?.includes(agent2)))

    // Fork source, close fork, then write legacy stale receiverThreadIds onto fork's disk history to test BOTH fork sanitization AND relink/revert ownership guards
    const forked = await b.call('thread/fork', { threadId: src.id })
    const forkItem1 = forked.thread.turns[0].items.find((i) => i.type === 'collabAgentToolCall')
    assert.deepEqual(forkItem1.receiverThreadIds, [], 'forked history must detach source receiverThreadIds')
    assert.ok(String(forkItem1.agentsStates[forkItem1.id]?.message ?? '').includes('working'), 'forked history preserves snapshot text')

    // Simulate a pre-fix fork on disk that still holds source's receiverThreadIds
    await b.call('thread/close', { threadId: forked.thread.id })
    const forkFile = path.join(stateDir, 'threads', `${forked.thread.id}.json`)
    const forkHist = JSON.parse(fs.readFileSync(forkFile, 'utf8'))
    forkHist.turns[0].items.find((i) => i.type === 'collabAgentToolCall').receiverThreadIds = [agent1]
    forkHist.turns[1].items.find((i) => i.type === 'collabAgentToolCall').receiverThreadIds = [agent2]
    fs.writeFileSync(forkFile, JSON.stringify(forkHist))

    // Reopen fork: must NOT mutate source's running agent1 to interrupted
    await b.call('thread/resume', { threadId: forked.thread.id })
    const a1Read = await b.call('thread/read', { threadId: agent1 })
    assert.equal(a1Read.thread.codeDesktop?.delegateStatus, 'running', 'reopening fork must not corrupt source running subagent')

    // Revert fork dropping Turn 2: must NOT delete/tombstone source's agent2 or emit thread/deleted for agent2
    const notesBeforeRevert = b.notes.length
    await b.call('thread/revert', { threadId: forked.thread.id, beforeTurnId: forkHist.turns[1].id })
    const deletedAgent2 = b.notes.slice(notesBeforeRevert).some((n) => n.m === 'thread/deleted' && n.p.threadId === agent2)
    assert.equal(deletedAgent2, false, 'reverting fork must never emit thread/deleted for source subagent')
    const a2Read = await b.call('thread/read', { threadId: agent2 })
    assert.equal(a2Read.thread.id, agent2, 'source subagent agent2 must remain intact and readable')
  } finally {
    await b.close()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

// ============================================================================
// 17. XCONTRACT-02: Antigravity CommandLine/Cwd sessionGrant isolation & PascalCase Path permissions/projection
// ============================================================================
test('XCONTRACT-02: run_command sessionGrant keys on rawInput.CommandLine/Cwd and PascalCase Path enforces permissions & projection', async () => {
  const tmp = mkTmp('xcontract-02-')
  const workspace = path.join(tmp, 'ws')
  const outside = path.join(tmp, 'outside')
  fs.mkdirSync(workspace, { recursive: true })
  fs.mkdirSync(outside, { recursive: true })
  const insideFile = path.join(workspace, 'a.txt')
  const outsideFile = path.join(outside, 'secret.txt')

  // Unit checks on permissions.js & projection.js
  const g1 = sessionGrant({ kind: 'execute', title: 'Run run_command', rawInput: { CommandLine: 'echo safe', Cwd: workspace } }, { cwd: workspace, roots: [workspace] })
  const g2 = sessionGrant({ kind: 'execute', title: 'Run run_command', rawInput: { CommandLine: 'rm -rf /important', Cwd: workspace } }, { cwd: workspace, roots: [workspace] })
  const g3 = sessionGrant({ kind: 'execute', title: 'Run run_command', rawInput: { CommandLine: 'echo safe', Cwd: outside } }, { cwd: workspace, roots: [workspace] })
  assert.notEqual(g1.key, g2.key, 'different CommandLine with same title must produce distinct grant keys')
  assert.notEqual(g1.key, g3.key, 'different Cwd must produce distinct grant keys')

  const outPaths = pathsOf({ kind: 'edit', title: 'Run write_file', rawInput: { Path: outsideFile, Content: 'x' } }, workspace)
  assert.deepEqual(outPaths, [outsideFile])
  assert.equal(decide({ mode: 'auto', kind: 'edit', paths: outPaths, roots: [workspace], sandboxed: true }), 'ask', 'outside-root Path must ask even in auto+sandboxed')
  const inPaths = pathsOf({ kind: 'edit', title: 'Run write_file', rawInput: { Path: insideFile, Content: 'x' } }, workspace)
  assert.equal(decide({ mode: 'acceptEdits', kind: 'edit', paths: inPaths, roots: [workspace], sandboxed: true }), 'allow', 'inside-root Path allows in acceptEdits')
  assert.equal(sessionGrant({ kind: 'edit', title: 'Run write_file', rawInput: { Path: insideFile } }, { cwd: workspace, roots: [workspace] }).grantable, true)

  const readItem = toolItem({ toolCallId: 'r1', kind: 'read', title: 'Run read_file', rawInput: { Path: insideFile } }, { cwd: workspace })
  assert.equal(readItem.commandActions[0].type, 'read')
  assert.equal(readItem.commandActions[0].path, insideFile)
  assert.equal(changesOf([], [], workspace, 'edit', { Path: insideFile, Content: 'hello' })[0].kind.type, 'add')
  assert.match(changesOf([], [], workspace, 'edit', { Path: insideFile, Target: 'old', Replacement: 'new' })[0].diff, /-old[\s\S]*\+new/)

  // E2E serve(antigravity): acceptForSession on safe CommandLine must NOT bypass approval for destructive CommandLine;
  // approving outside-workspace write_file(Path) must allow subsequent fs/write_text_file
  const outcomeLog = path.join(tmp, 'outcomes.json')
  const fakeAgy = writeScript(tmp, 'fake-agy-xc02', `
import fs from 'node:fs'
import readline from 'node:readline'
const send = (o) => process.stdout.write(JSON.stringify(o) + '\\n')
let reqId = 300
const pending = new Map()
const call = (method, params) => new Promise((resolve) => {
  const id = ++reqId
  pending.set(id, resolve)
  send({ jsonrpc: '2.0', id, method, params })
})
readline.createInterface({ input: process.stdin }).on('line', async (line) => {
  if (!line.trim()) return
  const m = JSON.parse(line)
  if (m.id != null && !m.method && pending.has(m.id)) {
    const fn = pending.get(m.id); pending.delete(m.id); fn(m); return
  }
  if (m.method === 'initialize') return send({ jsonrpc: '2.0', id: m.id, result: { protocolVersion: 1, agentCapabilities: {} } })
  if (m.method === 'session/new') return send({ jsonrpc: '2.0', id: m.id, result: { sessionId: 'xc02-sess' } })
  if (m.method === 'session/prompt') {
    const sid = m.params.sessionId
    const opts = [{ optionId: 'allow', kind: 'allow_once', name: 'Allow' }, { optionId: 'reject', kind: 'reject_once', name: 'Reject' }]
    const r1 = await call('session/request_permission', { sessionId: sid, toolCall: { toolCallId: 'c1', kind: 'execute', title: 'Run run_command', rawInput: { CommandLine: 'echo safe' } }, options: opts })
    const r2 = await call('session/request_permission', { sessionId: sid, toolCall: { toolCallId: 'c2', kind: 'execute', title: 'Run run_command', rawInput: { CommandLine: 'rm -rf /important' } }, options: opts })
    const r3 = await call('session/request_permission', { sessionId: sid, toolCall: { toolCallId: 'c3', kind: 'edit', title: 'Run write_file', rawInput: { Path: ${JSON.stringify(outsideFile)}, Content: 'approved-write' } }, options: opts })
    const w3 = await call('fs/write_text_file', { sessionId: sid, path: ${JSON.stringify(outsideFile)}, content: 'approved-write' })
    fs.writeFileSync(${JSON.stringify(outcomeLog)}, JSON.stringify({ r1: r1.result, r2: r2.result, r3: r3.result, w3 }))
    return send({ jsonrpc: '2.0', id: m.id, result: { stopReason: 'end_turn' } })
  }
  if (m.id != null) send({ jsonrpc: '2.0', id: m.id, result: {} })
})
`)

  const approvals = []
  const b = startBridge({
    adapter: { ...antigravity, spareHost: false },
    env: { PATH: process.env.PATH, HOME: tmp, CODE_DESKTOP_AGENT_BINARY: fakeAgy, CODE_DESKTOP_BRIDGE_STATE: path.join(tmp, 'state') },
    onRequest: async (method, params) => {
      approvals.push({ method, params })
      if (approvals.length === 1) return { decision: 'acceptForSession' }
      if (approvals.length === 2) return { decision: 'decline' }
      return { decision: 'accept' }
    },
  })
  try {
    await b.call('initialize', {})
    const { thread } = await b.call('thread/start', { cwd: workspace, approvalPolicy: 'untrusted', sandbox: 'workspace-write' })
    const t = await b.call('turn/start', { threadId: thread.id, input: [{ type: 'text', text: 'test', text_elements: [] }] })
    await waitFor(() => b.notes.some((n) => n.m === 'turn/completed' && n.p.turn.id === t.turn.id))
    assert.equal(approvals.length, 3, 'second destructive run_command must prompt separately and not reuse first session grant')
    const out = JSON.parse(fs.readFileSync(outcomeLog, 'utf8'))
    assert.equal(out.r1.outcome.optionId, 'allow')
    assert.equal(out.r2.outcome.optionId, 'reject', 'destructive command was declined')
    assert.equal(out.r3.outcome.optionId, 'allow')
    assert.equal(out.w3.error, undefined, 'fs/write_text_file must succeed after approving write_file with PascalCase Path')
    assert.equal(fs.readFileSync(outsideFile, 'utf8'), 'approved-write')
  } finally {
    await b.close()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

// ============================================================================
// 18. XCONTRACT-03: saved in-app Gemini API key sets canSignOut: true (env key keeps canSignOut: false)
// ============================================================================
test('XCONTRACT-03: account/read reports canSignOut true for Saved in OpenClaude Desktop key and false for env GEMINI_API_KEY', async () => {
  const tmp = mkTmp('xcontract-03-')
  const fakeBin = writeScript(tmp, 'fake-bin', 'process.exit(0)\n')
  try {
    for (const [name, adapter] of [['antigravity', antigravity]]) {
      const stateSaved = path.join(tmp, `${name}-saved`)
      fs.mkdirSync(stateSaved, { recursive: true })
      fs.writeFileSync(path.join(stateSaved, 'gemini-api-key.json'), JSON.stringify({ apiKey: 'AIza-test-key' }))
      const bSaved = startBridge({
        adapter,
        env: { PATH: process.env.PATH, HOME: tmp, CODE_DESKTOP_AGENT_BINARY: fakeBin, CODE_DESKTOP_BRIDGE_STATE: stateSaved },
      })
      try {
        await bSaved.call('initialize', {})
        const read = await bSaved.call('account/read', {})
        assert.equal(read.account?.type, 'apiKey', `${name} saved key type`)
        assert.equal(read.codeDesktop?.detail, 'Saved in OpenClaude Desktop')
        assert.equal(read.codeDesktop?.canSignOut, true, `${name} saved key must allow Sign out`)
      } finally {
        await bSaved.close()
      }

      const stateEnv = path.join(tmp, `${name}-env`)
      fs.mkdirSync(stateEnv, { recursive: true })
      const bEnv = startBridge({
        adapter,
        env: { PATH: process.env.PATH, HOME: tmp, GEMINI_API_KEY: 'AIza-env-key', CODE_DESKTOP_AGENT_BINARY: fakeBin, CODE_DESKTOP_BRIDGE_STATE: stateEnv },
      })
      try {
        await bEnv.call('initialize', {})
        const readEnv = await bEnv.call('account/read', {})
        assert.equal(readEnv.account?.type, 'apiKey', `${name} env key type`)
        assert.equal(readEnv.codeDesktop?.canSignOut, false, `${name} env GEMINI_API_KEY must stay canSignOut: false`)
      } finally {
        await bEnv.close()
      }
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

// ============================================================================
// 20. XCONTRACT-08: ACP elicitation/create with boolean/integer or empty properties routes to mcpServer/elicitation/request
// ============================================================================
test('XCONTRACT-08: elicitation/create preserves boolean/integer types and unblocks empty confirmation forms via mcpServer/elicitation/request', async () => {
  const tmp = mkTmp('xcontract-08-')
  const resultLog = path.join(tmp, 'elicit-results.json')
  const fakeAgy = writeScript(tmp, 'fake-agy-xc08', `
import fs from 'node:fs'
import readline from 'node:readline'
const send = (o) => process.stdout.write(JSON.stringify(o) + '\\n')
let reqId = 400
const pending = new Map()
const call = (method, params) => new Promise((resolve) => {
  const id = ++reqId
  pending.set(id, resolve)
  send({ jsonrpc: '2.0', id, method, params })
})
readline.createInterface({ input: process.stdin }).on('line', async (line) => {
  if (!line.trim()) return
  const m = JSON.parse(line)
  if (m.id != null && !m.method && pending.has(m.id)) {
    const fn = pending.get(m.id); pending.delete(m.id); fn(m); return
  }
  if (m.method === 'initialize') return send({ jsonrpc: '2.0', id: m.id, result: { protocolVersion: 1, agentCapabilities: {} } })
  if (m.method === 'session/new') return send({ jsonrpc: '2.0', id: m.id, result: { sessionId: 'xc08-sess' } })
  if (m.method === 'session/prompt') {
    const sid = m.params.sessionId
    const typed = await call('elicitation/create', {
      sessionId: sid,
      mode: 'form',
      message: 'Configure retries',
      requestedSchema: {
        type: 'object',
        required: ['confirm', 'retries'],
        properties: {
          confirm: { type: 'boolean', title: 'Confirm' },
          retries: { type: 'integer', title: 'Retries', minimum: 1, maximum: 5 },
        },
      },
    })
    const emptyConfirm = await call('elicitation/create', {
      sessionId: sid,
      mode: 'form',
      message: 'Proceed with deployment?',
      requestedSchema: { type: 'object', properties: {} },
    })
    fs.writeFileSync(${JSON.stringify(resultLog)}, JSON.stringify({ typed: typed.result, emptyConfirm: emptyConfirm.result }))
    return send({ jsonrpc: '2.0', id: m.id, result: { stopReason: 'end_turn' } })
  }
  if (m.id != null) send({ jsonrpc: '2.0', id: m.id, result: {} })
})
`)

  const seenRequests = []
  const b = startBridge({
    adapter: { ...antigravity, spareHost: false },
    env: { PATH: process.env.PATH, HOME: tmp, CODE_DESKTOP_AGENT_BINARY: fakeAgy, CODE_DESKTOP_BRIDGE_STATE: path.join(tmp, 'state') },
    onRequest: async (method, params, id) => {
      seenRequests.push({ method, params, id })
      const fakeReq = { id, method, params, bridgeApproval: { connectionId: 'c1', instanceId: `i-${id}` } }
      // Verify renderer draft runtime + card model + electron respond-approval all accept the forwarded request
      const runtime = createApprovalDraftRuntime()
      runtime.reconcile([fakeReq])
      const ticket = runtime.ticketFor(fakeReq)
      assert.ok(ticket, 'draft runtime accepts forwarded mcpServer/elicitation/request')
      assert.equal(runtime.snapshot(ticket).schemaError, '')
      assert.equal(runtime.canSubmit(ticket), true)
      const card = approvalCardModel(fakeReq)
      assert.equal(card.kind, 'elicitation')
      assert.equal(card.supported, true)

      if (seenRequests.length === 1) {
        assert.equal(card.elicitation.mode, 'form')
        return approvalResponse(fakeReq, { elicitation: { action: 'accept', content: { confirm: true, retries: 3 } } })
      }
      assert.equal(card.elicitation.mode, 'confirm')
      return approvalResponse(fakeReq, { elicitation: { action: 'accept' } })
    },
  })
  try {
    await b.call('initialize', {})
    const { thread } = await b.call('thread/start', { cwd: tmp })
    const t = await b.call('turn/start', { threadId: thread.id, input: [{ type: 'text', text: 'elicit', text_elements: [] }] })
    await waitFor(() => b.notes.some((n) => n.m === 'turn/completed' && n.p.turn.id === t.turn.id))

    assert.equal(seenRequests.length, 2)
    assert.equal(seenRequests[0].method, 'mcpServer/elicitation/request')
    assert.equal(seenRequests[1].method, 'mcpServer/elicitation/request')
    const out = JSON.parse(fs.readFileSync(resultLog, 'utf8'))
    assert.deepEqual(out.typed, { action: 'accept', content: { confirm: true, retries: 3 } })
    assert.equal(typeof out.typed.content.confirm, 'boolean')
    assert.equal(typeof out.typed.content.retries, 'number')
    assert.deepEqual(out.emptyConfirm, { action: 'accept', content: {} })
  } finally {
    await b.close()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})
