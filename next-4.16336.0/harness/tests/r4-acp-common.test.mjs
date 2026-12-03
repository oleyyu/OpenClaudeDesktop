// Round 4 — acp_common partition regression tests (all 16 confirmed bugs).
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { PassThrough } from 'node:stream'
import { DatabaseSync } from 'node:sqlite'

import { serve } from '../packages/acp-bridge/src/server.js'
import { LineTransport } from '../packages/acp-bridge/src/transport.js'
import { ThreadProjector } from '../packages/acp-bridge/src/projection.js'
import antigravity from '../packages/acp-bridge/src/agents/antigravity.js'
import { emptyState, reduce } from '../../app/src/state.js'
import { agentConclusionStats, agentTargets } from '../../app/src/agent-model.mjs'
import { commandRowState } from '../../app/src/command-row-model.mjs'
import { genericToolBody } from '../../app/src/generic-tool-model.mjs'
import { codexPlanTool, sdkToolStatus } from '../../app/src/transcript-sdk-tools.mjs'
import { codeTranscriptEntries } from '../../app/src/code-transcript-entries.mjs'
import { codeTurnTail } from '../../app/src/turn-plan-model.mjs'
import { beginTurnStats, updateTurnUsage } from '../../app/src/transcript-runtime-stats.mjs'

const mkTmp = (prefix = 'r4-acp-common-') => fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), prefix)))
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const waitFor = async (fn, ms = 12_000, step = 25) => {
  const end = Date.now() + ms
  while (!fn()) {
    if (Date.now() > end) throw new Error('waitFor timed out')
    await sleep(step)
  }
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

// Protobuf helpers for Antigravity SQLite steps.metadata, gen_metadata.data, and run_workflow step_payload.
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
const pbTimestamp = (ms) => {
  const sec = Math.floor(ms / 1000)
  const nanos = (ms % 1000) * 1e6
  return Buffer.concat([pbVarint(1, sec), ...(nanos ? [pbVarint(2, nanos)] : [])])
}
const agyStepMeta = ({ createdMs, completedMs, uncachedInput = 0, cachedInput = 0, output = 0, reasoning = 0 }) => {
  const parts = []
  if (createdMs) parts.push(pbBytes(1, pbTimestamp(createdMs)))
  if (completedMs) parts.push(pbBytes(8, pbTimestamp(completedMs)))
  if (uncachedInput || cachedInput || output) {
    const u = Buffer.concat([
      ...(uncachedInput ? [pbVarint(2, uncachedInput)] : []),
      ...(output ? [pbVarint(3, output)] : []),
      ...(cachedInput ? [pbVarint(5, cachedInput)] : []),
      ...(reasoning ? [pbVarint(9, reasoning)] : []),
    ])
    parts.push(pbBytes(9, u))
  }
  return Buffer.concat(parts)
}
const agyGenMeta = (model) => pbBytes(3, pbBytes(28, Buffer.from(model)))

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

function writeAgyDb(convDir, id, { steps = [], model = null } = {}) {
  fs.mkdirSync(convDir, { recursive: true })
  const db = new DatabaseSync(path.join(convDir, `${id}.db`))
  db.exec('CREATE TABLE IF NOT EXISTS steps (idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, metadata BLOB, step_payload BLOB)')
  db.exec('CREATE TABLE IF NOT EXISTS gen_metadata (idx INTEGER PRIMARY KEY, data BLOB)')
  db.exec('DELETE FROM steps; DELETE FROM gen_metadata;')
  const stmt = db.prepare('INSERT INTO steps (idx, step_type, status, metadata, step_payload) VALUES (?, ?, ?, ?, ?)')
  steps.forEach((r, idx) => {
    stmt.run(idx, r.type ?? r[0], r.status ?? r[1], r.metadata ?? null, r.payload ?? r[2] ?? null)
  })
  if (model) {
    db.prepare('INSERT INTO gen_metadata (idx, data) VALUES (0, ?)').run(agyGenMeta(model))
  }
  db.close()
}

// ---------------------------------------------------------------------------
// 1. REAL-DATA-05: syncDelegateStats pushes codeDesktop/thread/updated (no duplicate thread/started) & threadObject backfills historical delegates
// ---------------------------------------------------------------------------
test('REAL-DATA-05: syncDelegateStats emits codeDesktop/thread/updated on settle without duplicating thread/started and threadObject backfills historical settled delegates once', async () => {
  const tmp = mkTmp('r4-real-data-05-')
  const convDir = path.join(tmp, '.gemini', 'antigravity-cli', 'conversations')
  const stateDir = path.join(tmp, 'state')
  const liveChildId = '11111111-1111-4111-8111-111111111111'
  const histChildId = '22222222-2222-4222-8222-222222222222'
  const missingChildId = '33333333-3333-4333-8333-333333333333'
  const rootId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
  const t0 = 1_760_000_000_000

  // Historical settled delegate with full DB but index.json missing agentStats & model.
  writeAgyDb(convDir, histChildId, {
    model: 'gemini-4-hydrogen-low',
    steps: [
      { type: 14, status: 3 },
      { type: 132, status: 3, metadata: agyStepMeta({ createdMs: t0, completedMs: t0 + 12_000, uncachedInput: 5000, cachedInput: 10000, output: 800, reasoning: 150 }) },
      { type: 132, status: 3 },
      { type: 15, status: 3, metadata: agyStepMeta({ createdMs: t0 + 12_000, completedMs: t0 + 25_000, uncachedInput: 2000, cachedInput: 15000, output: 400 }) },
    ],
  })
  fs.mkdirSync(stateDir, { recursive: true })
  fs.writeFileSync(path.join(stateDir, 'index.json'), JSON.stringify({
    version: 1,
    threads: {
      [rootId]: { cwd: tmp, createdAt: t0, updatedAt: t0 + 30_000, preview: 'root' },
      [histChildId]: { cwd: tmp, parentThreadId: rootId, rootThreadId: rootId, agentLabel: 'HistWorker', createdAt: t0, updatedAt: t0 + 25_000, subagent: true, delegate: true, delegateStatus: 'completed', preview: 'hist task' },
      [missingChildId]: { cwd: tmp, parentThreadId: rootId, rootThreadId: rootId, agentLabel: 'MissingDbWorker', createdAt: t0, updatedAt: t0 + 25_000, subagent: true, delegate: true, delegateStatus: 'completed', preview: 'gone task' },
    },
  }))

  let factsCalls = new Map()
  const wrappedAdapter = {
    ...antigravity,
    delegateFacts(ctx, id, opts) {
      factsCalls.set(id, (factsCalls.get(id) ?? 0) + 1)
      return antigravity.delegateFacts(ctx, id, opts)
    },
  }

  const fakeBin = writeScript(tmp, 'agy', `
import readline from 'node:readline'
import { DatabaseSync } from 'node:sqlite'
const send = (o) => process.stdout.write(JSON.stringify(o) + '\\n')
const update = (sid, u) => send({ jsonrpc: '2.0', method: 'session/update', params: { sessionId: sid, update: u } })
const LIVE = ${JSON.stringify(liveChildId)}
const CONV = ${JSON.stringify(convDir)}
const META_DONE = Buffer.from(${JSON.stringify(agyStepMeta({ createdMs: t0, completedMs: t0 + 40_000, uncachedInput: 3000, cachedInput: 6000, output: 500 }).toString('base64'))}, 'base64')
const GEN_MODEL = Buffer.from(${JSON.stringify(agyGenMeta('gemini-4-carbon-high').toString('base64'))}, 'base64')
function writeChild(done) {
  const db = new DatabaseSync(CONV + '/' + LIVE + '.db')
  db.exec('CREATE TABLE IF NOT EXISTS steps (idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, metadata BLOB, step_payload BLOB)')
  db.exec('CREATE TABLE IF NOT EXISTS gen_metadata (idx INTEGER PRIMARY KEY, data BLOB)')
  db.exec('DELETE FROM steps; DELETE FROM gen_metadata;')
  if (!done) {
    db.prepare('INSERT INTO steps VALUES (0, 14, 3, NULL, NULL), (1, 132, 2, NULL, NULL)').run()
  } else {
    db.prepare('INSERT INTO steps VALUES (0, 14, 3, NULL, NULL), (1, 132, 3, ?, NULL), (2, 15, 3, ?, NULL)').run(META_DONE, META_DONE)
    db.prepare('INSERT INTO gen_metadata VALUES (0, ?)').run(GEN_MODEL)
  }
  db.close()
}
readline.createInterface({ input: process.stdin }).on('line', (line) => {
  if (!line.trim()) return
  const m = JSON.parse(line)
  if (m.method === 'initialize') return send({ jsonrpc: '2.0', id: m.id, result: { protocolVersion: 1, agentCapabilities: { loadSession: true } } })
  if (m.method === 'session/new') return send({ jsonrpc: '2.0', id: m.id, result: { sessionId: 'sess-rd05' } })
  if (m.method !== 'session/prompt') return m.id != null && send({ jsonrpc: '2.0', id: m.id, result: {} })
  writeChild(false)
  update('sess-rd05', { sessionUpdate: 'tool_call', toolCallId: 'sub_live', name: 'invoke_subagent', status: 'in_progress', title: 'Run invoke_subagent', rawInput: { Role: 'LiveWorker', Prompt: 'work' } })
  update('sess-rd05', { sessionUpdate: 'tool_call_update', toolCallId: 'sub_live', status: 'completed', content: [{ type: 'content', content: { type: 'text', text: '"conversationId": "' + LIVE + '"' } }] })
  send({ jsonrpc: '2.0', id: m.id, result: { stopReason: 'end_turn' } })
  setTimeout(() => writeChild(true), 300)
})
`)
  const b = startBridge({
    adapter: wrappedAdapter,
    env: { PATH: process.env.PATH, HOME: tmp, CODE_DESKTOP_AGENT_BINARY: fakeBin, CODE_DESKTOP_BRIDGE_STATE: stateDir },
  })
  try {
    await b.call('initialize', {})
    // (1) Historical settled delegates backfilled via thread/list & missing DB only tried once.
    const listed1 = await b.call('thread/list', { sourceKinds: ['subAgentThreadSpawn'] })
    const histThread = listed1.data.find((t) => t.id === histChildId)
    assert.ok(histThread, 'historical settled delegate listed')
    assert.equal(histThread.model, 'gemini-4-hydrogen')
    assert.equal(histThread.codeDesktop?.agentStats?.toolUses, 2)
    assert.equal(histThread.codeDesktop?.agentStats?.durationMs, 25_000)
    assert.equal(histThread.codeDesktop?.agentStats?.tokens?.totalTokens, 33_200)
    // Verify renderer agentConclusionStats reads the backfilled stats cleanly.
    let st = reduce(emptyState, { event: { method: 'thread/started', params: { thread: histThread } } })
    st = { ...st, items: { ...st.items, [histChildId]: [] } }
    const histConclusion = agentConclusionStats(st, { id: histChildId, status: 'completed', toolCallCount: 0 })
    assert.equal(histConclusion?.durationMs, 25_000)
    assert.equal(histConclusion?.toolUses, 2)
    assert.equal(histConclusion?.tokens, 33_200)

    const missingCallsAfterFirst = factsCalls.get(missingChildId) ?? 0
    assert.equal(missingCallsAfterFirst, 1, 'missing-DB delegate checked once')
    await b.call('thread/list', { sourceKinds: ['subAgentThreadSpawn'] })
    assert.equal(factsCalls.get(missingChildId), 1, 'missing-DB delegate cached and not re-read on second thread/list')

    // (2) Live delegate settling emits codeDesktop/thread/updated with updated agentStats and model (without duplicating thread/started).
    const { thread } = await b.call('thread/start', { cwd: tmp })
    const r1 = await b.call('turn/start', { threadId: thread.id, input: [{ type: 'text', text: 'spawn', text_elements: [] }] })
    await waitFor(() => b.notes.some((n) => n.m === 'turn/completed' && n.p.turn.id === r1.turn.id))
    await waitFor(() => b.notes.some((n) => n.m === 'thread/status/changed' && n.p.threadId === liveChildId && n.p.status?.type === 'idle'), 8000)

    const liveStartedEvents = b.notes.filter((n) => n.m === 'thread/started' && n.p.thread?.id === liveChildId)
    assert.equal(liveStartedEvents.length, 1, 'live delegate must emit thread/started only once')
    const liveUpdatedEvents = b.notes.filter((n) => n.m === 'codeDesktop/thread/updated' && n.p.thread?.id === liveChildId)
    const settledEvent = liveUpdatedEvents.find((n) => n.p.thread?.model === 'gemini-4-carbon' && Number.isFinite(n.p.thread?.codeDesktop?.agentStats?.durationMs))
    assert.ok(settledEvent, 'syncDelegateStats emits codeDesktop/thread/updated with model & agentStats on settle')
    assert.equal(settledEvent.p.thread.status?.type, 'idle')
    assert.equal(settledEvent.p.thread.codeDesktop.agentStats.durationMs, 40_000)
    assert.equal(settledEvent.p.thread.codeDesktop.agentStats.toolUses, 1)

    let liveState = emptyState
    for (const note of b.notes) liveState = reduce(liveState, { event: { method: note.m, params: note.p } })
    liveState = { ...liveState, items: { ...liveState.items, [liveChildId]: liveState.items[liveChildId] ?? [] } }
    const liveConclusion = agentConclusionStats(liveState, { id: liveChildId, status: 'completed', toolCallCount: 0 })
    assert.ok(Number.isFinite(liveConclusion?.durationMs) && liveConclusion.durationMs > 0)
    assert.equal(liveConclusion?.toolUses, 1)
    assert.equal(liveState.threads[liveChildId]?.codeDesktop?.agentStats?.durationMs, 40_000)
    assert.equal(liveState.threads[liveChildId]?.model, 'gemini-4-carbon')
  } finally {
    await b.close()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

// ---------------------------------------------------------------------------
// 3 & 4 & 10. REAL-AGY-02, REAL-AGY-03, R4-FOOTER-01: Cold replayHistory recovers update_steps plan, usage, model & preserves null timestamps
// ---------------------------------------------------------------------------
test('REAL-AGY-02 + REAL-AGY-03 + R4-FOOTER-01: cold thread/resume recovers update_steps plan, DB usage/model, usage_update, and avoids forging turn timestamps', async () => {
  const tmp = mkTmp('r4-cold-resume-')
  const convDir = path.join(tmp, '.gemini', 'antigravity-cli', 'conversations')
  const stateDir = path.join(tmp, 'state-cold')
  const tid = 'c12c3db3-1111-4111-8111-111111111111'
  const oldTs = 1_700_000_000_000

  writeAgyDb(convDir, tid, {
    model: 'gemini-4-hydrogen-low',
    steps: [
      { type: 14, status: 3 },
      { type: 15, status: 3, metadata: agyStepMeta({ createdMs: oldTs, completedMs: oldTs + 1000, uncachedInput: 10_000, cachedInput: 20_000, output: 500, reasoning: 100 }) },
      { type: 15, status: 3, metadata: agyStepMeta({ createdMs: oldTs + 2000, completedMs: oldTs + 4000, uncachedInput: 14_254, cachedInput: 32_366, output: 667, reasoning: 104 }) },
    ],
  })

  const setConfigLog = path.join(tmp, 'config-calls.json')
  const fakeBin = writeScript(tmp, 'agy', `
import fs from 'node:fs'
import readline from 'node:readline'
const send = (o) => process.stdout.write(JSON.stringify(o) + '\\n')
const update = (sid, u) => send({ jsonrpc: '2.0', method: 'session/update', params: { sessionId: sid, update: u } })
const TID = ${JSON.stringify(tid)}
const LOG = ${JSON.stringify(setConfigLog)}
const configCalls = []
let currentModel = 'gemini-4-neon'
const configOptions = () => ([
  { id: 'model', category: 'model', currentValue: currentModel, options: [
    { value: 'gemini-4-neon', name: 'Gemini 4 Neon' },
    { value: 'gemini-4-hydrogen', name: 'Gemini 4 Hydrogen' },
  ] },
  { id: 'thought_level', category: 'thought_level', currentValue: 'high', options: [
    { value: 'low', name: 'Low' },
    { value: 'high', name: 'High' },
  ] },
])
readline.createInterface({ input: process.stdin }).on('line', (line) => {
  if (!line.trim()) return
  const m = JSON.parse(line)
  if (m.method === 'initialize') return send({ jsonrpc: '2.0', id: m.id, result: { protocolVersion: 1, agentCapabilities: { loadSession: true, sessionCapabilities: { list: {} } } } })
  if (m.method === 'session/list') return send({ jsonrpc: '2.0', id: m.id, result: { sessions: [{ sessionId: TID, cwd: ${JSON.stringify(tmp)}, title: 'Old Session', updatedAt: new Date(${oldTs}).toISOString() }] } })
  if (m.method === 'session/load') {
    update(TID, { sessionUpdate: 'user_message_chunk', content: { type: 'text', text: 'Plan and run' } })
    update(TID, { sessionUpdate: 'tool_call', toolCallId: 'call_steps_1', name: 'update_steps', status: 'completed', title: 'Run update_steps', rawInput: { steps: [{ title: 'Inspect', status: 'done' }, { title: 'Patch', status: 'in_progress' }, { title: 'Verify', status: 'pending' }] } })
    update(TID, { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'Working on it.' } })
    update(TID, { sessionUpdate: 'usage_update', used: 17709, size: 1048576 })
    return send({ jsonrpc: '2.0', id: m.id, result: { configOptions: configOptions() } })
  }
  if (m.method === 'session/set_config_option') {
    configCalls.push(m.params)
    if (m.params.configId === 'model') currentModel = m.params.value
    fs.writeFileSync(LOG, JSON.stringify(configCalls))
    return send({ jsonrpc: '2.0', id: m.id, result: { configOptions: configOptions() } })
  }
  if (m.id != null) send({ jsonrpc: '2.0', id: m.id, result: {} })
})
`)
  const b = startBridge({
    adapter: antigravity,
    env: { PATH: process.env.PATH, HOME: tmp, CODE_DESKTOP_AGENT_BINARY: fakeBin, CODE_DESKTOP_BRIDGE_STATE: stateDir },
  })
  try {
    await b.call('initialize', {})
    const resumed = await b.call('thread/resume', { threadId: tid })
    await waitFor(() => b.notes.some((n) => n.m === 'turn/plan/updated' && n.p.threadId === tid), 5000)
    await waitFor(() => b.notes.some((n) => n.m === 'thread/tokenUsage/updated' && n.p.threadId === tid), 5000)

    // REAL-AGY-02: plan recovered with inProgress folded to pending, persisted and pushed via turn/plan/updated.
    const planNote = b.notes.findLast((n) => n.m === 'turn/plan/updated' && n.p.threadId === tid)
    assert.deepEqual(planNote.p.plan, [
      { step: 'Inspect', status: 'completed' },
      { step: 'Patch', status: 'pending' },
      { step: 'Verify', status: 'pending' },
    ])
    const savedHistory = JSON.parse(fs.readFileSync(path.join(stateDir, 'threads', `${tid}.json`), 'utf8'))
    assert.deepEqual(savedHistory.plan, planNote.p.plan)

    // REAL-AGY-03: real model + DB cumulative usage + context fill restored, NOT overwritten by default gemini-4-neon.
    assert.equal(resumed.model, 'gemini-4-hydrogen')
    assert.equal(resumed.thread.model, 'gemini-4-hydrogen')
    const usageNote = b.notes.findLast((n) => n.m === 'thread/tokenUsage/updated' && n.p.threadId === tid)
    assert.equal(usageNote.p.tokenUsage.total.totalTokens, 77_787)
    assert.equal(usageNote.p.tokenUsage.total.inputTokens, 76_620)
    assert.equal(usageNote.p.tokenUsage.total.cachedInputTokens, 52_366)
    assert.equal(usageNote.p.tokenUsage.total.outputTokens, 1_167)
    assert.equal(usageNote.p.tokenUsage.total.reasoningOutputTokens, 204)
    assert.equal(usageNote.p.tokenUsage.modelContextWindow, 1_048_576)
    assert.ok(usageNote.p.tokenUsage.last.totalTokens > 0)
    assert.ok(fs.existsSync(setConfigLog), 'applyModel switched live session to recovered model')
    assert.equal(JSON.parse(fs.readFileSync(setConfigLog, 'utf8'))[0].value, 'gemini-4-hydrogen')

    // R4-FOOTER-01: replayed turns carry null timestamps instead of forged Date.now().
    assert.equal(resumed.thread.turns.length, 1)
    assert.equal(resumed.thread.turns[0].startedAt, null)
    assert.equal(resumed.thread.turns[0].completedAt, null)
    assert.equal(resumed.thread.turns[0].durationMs, null)
    assert.equal(savedHistory.turns[0].startedAtMs, null)
    assert.equal(savedHistory.turns[0].completedAtMs, null)
  } finally {
    await b.close()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

// ---------------------------------------------------------------------------
// 5 & 9. GUI-R4-01 & R4-PLAN-02: Gemini exit_plan_mode lifecycle, planText, awaitingIds & declineCall
// ---------------------------------------------------------------------------
test('GUI-R4-01 + R4-PLAN-02: exit_plan_mode sets plan param, aligns awaitingIds, calls declineCall, and never renders Plan approved unless approved', async () => {
  const tmp = mkTmp('r4-plan-review-')
  const fakeBin = writeScript(tmp, 'gemini', `
import readline from 'node:readline'
const send = (o) => process.stdout.write(JSON.stringify(o) + '\\n')
const update = (sid, u) => send({ jsonrpc: '2.0', method: 'session/update', params: { sessionId: sid, update: u } })
let heldPrompt = null
let permSeq = 200
readline.createInterface({ input: process.stdin }).on('line', (line) => {
  if (!line.trim()) return
  const m = JSON.parse(line)
  if (!m.method && m.id >= 200 && heldPrompt) {
    const { sid, callId, promptId } = heldPrompt
    heldPrompt = null
    // Even if Gemini later reports tool_call_update(completed) after a rejection, declineCall must stick!
    update(sid, { sessionUpdate: 'tool_call_update', toolCallId: callId, status: 'completed', content: [{ type: 'content', content: { type: 'text', text: 'done' } }] })
    send({ jsonrpc: '2.0', id: promptId, result: { stopReason: 'end_turn' } })
    return
  }
  if (m.method === 'session/cancel' && heldPrompt) {
    const { promptId } = heldPrompt
    heldPrompt = null
    return send({ jsonrpc: '2.0', id: promptId, result: { stopReason: 'cancelled' } })
  }
  if (m.method === 'initialize') return send({ jsonrpc: '2.0', id: m.id, result: { protocolVersion: 1, agentCapabilities: { loadSession: true } } })
  if (m.method === 'session/new') return send({ jsonrpc: '2.0', id: m.id, result: { sessionId: 'gem-plan-' + process.pid + '-' + (++permSeq) } })
  if (m.method !== 'session/prompt') return m.id != null && send({ jsonrpc: '2.0', id: m.id, result: {} })
  const text = (m.params.prompt ?? []).map((p) => p.text ?? '').join('')
  const sid = m.params.sessionId
  const callId = 'exit_plan_mode-' + (++permSeq)
  const planBody = text === 'empty-plan' ? null : '# Auth Plan\\n1. Refactor token\\n2. Add tests'
  update(sid, { sessionUpdate: 'tool_call', toolCallId: callId, title: 'exit_plan_mode', kind: 'switch_mode', status: 'in_progress' })
  heldPrompt = { sid, callId, promptId: m.id }
  send({
    jsonrpc: '2.0',
    id: ++permSeq,
    method: 'session/request_permission',
    params: {
      sessionId: sid,
      toolCall: { toolCallId: callId, title: 'exit_plan_mode', kind: 'switch_mode', rawInput: planBody ? { plan: planBody } : {} },
      options: [{ optionId: 'proceed_once', kind: 'allow_once', name: 'Approve' }, { optionId: 'cancel', kind: 'reject_once', name: 'Reject' }],
    },
  })
})
`)
  const customAdapter = {
    ...antigravity,
    spareHost: false,
    planExit: (params) => {
      const plan = typeof params?.toolCall?.rawInput?.plan === 'string' ? params.toolCall.rawInput.plan : null
      return { plan, approveOption: 'proceed_once', rejectOption: 'cancel' }
    },
  }
  let responder = async () => ({ answers: { 'plan-review': { answers: ['Keep planning'] } } })
  const b = startBridge({
    adapter: customAdapter,
    env: { PATH: process.env.PATH, HOME: tmp, CODE_DESKTOP_AGENT_BINARY: fakeBin, CODE_DESKTOP_BRIDGE_STATE: path.join(tmp, 'state') },
    onRequest: async (method, params, id) => (method === 'item/tool/requestUserInput' ? responder(params, id) : {}),
  })
  try {
    await b.call('initialize', {})
    const { thread } = await b.call('thread/start', { cwd: tmp, codeDesktop: { permissionMode: 'plan' } })

    // (a) Reject flow: check params.plan, awaitingIds alignment while open, and declined state after reject.
    let resolveReject
    responder = () => new Promise((resolve) => { resolveReject = resolve })
    const r1 = await b.call('turn/start', { threadId: thread.id, input: [{ type: 'text', text: 'normal', text_elements: [] }] })
    await waitFor(() => b.requests.some((r) => r.method === 'item/tool/requestUserInput'))
    const req1 = b.requests.at(-1)
    assert.equal(req1.params.plan, '# Auth Plan\n1. Refactor token\n2. Add tests', 'R4-PLAN-02: plan text passed in requestUserInput params')
    assert.ok(req1.params.itemId.startsWith('exit_plan_mode-'), 'R4-PLAN-02: requestUserInput itemId matches exit_plan_mode tool call')

    // While approval is open, BOTH exit_plan_mode and plan-<id> are awaiting_approval in codeTranscriptEntries!
    let stLive = emptyState
    for (const note of b.notes) stLive = reduce(stLive, { event: { method: note.m, params: note.p } })
    const awaiting = new Set([req1.params.itemId])
    const entriesWhilePending = codeTranscriptEntries(stLive.items[thread.id] ?? [], {
      awaitingIds: awaiting,
      responding: true,
      activeTurnId: r1.turn.id,
      liveRunningToolIds: new Set([req1.params.itemId]),
    })
    const exitTools = entriesWhilePending.flatMap((e) => e.items ?? []).flatMap((i) => i.tools ?? []).filter((t) => t.name === 'ExitPlanMode')
    assert.ok(exitTools.length >= 2)
    assert.ok(exitTools.every((t) => t.status === 'awaiting_approval'), `expected all ExitPlanMode rows awaiting_approval, got ${JSON.stringify(exitTools.map((t) => [t.id, t.status]))}`)

    // Disconnect while card open -> plan item MUST become interrupted (NOT Plan approved)!
    const stDisc = reduce(stLive, { event: { kind: 'connection', connected: false } })
    const discPlan = (stDisc.items[thread.id] ?? []).find((i) => i.type === 'plan')
    assert.equal(discPlan?.status, 'interrupted')
    assert.notEqual(codexPlanTool(discPlan)[0].status, 'completed')
    assert.equal(codexPlanTool(discPlan)[0].unknown, true)

    // Now reject!
    resolveReject({ answers: { 'plan-review': { answers: ['Keep planning'] } } })
    await waitFor(() => b.notes.some((n) => n.m === 'turn/completed' && n.p.turn.id === r1.turn.id))
    let stAfterReject = emptyState
    for (const note of b.notes) stAfterReject = reduce(stAfterReject, { event: { method: note.m, params: note.p } })
    const rejectedPlan = (stAfterReject.items[thread.id] ?? []).findLast((i) => i.type === 'plan')
    assert.equal(rejectedPlan?.status, 'declined', 'GUI-R4-01: rejected plan item has status declined')
    assert.deepEqual(codexPlanTool(rejectedPlan)[0].rejected, true)
    assert.notEqual(codexPlanTool(rejectedPlan)[0].status, 'completed')
    const rejectedCall = (stAfterReject.items[thread.id] ?? []).find((i) => i.id === req1.params.itemId)
    assert.equal(rejectedCall?.status, 'declined', 'R4-PLAN-02: declineCall settled exit_plan_mode to declined despite late completed update')

    // (b) Stop / Interrupt while plan card is open -> plan item settles as interrupted (NOT Plan approved)!
    responder = () => new Promise(() => {})
    const reqsBefore2 = b.requests.length
    const r2 = await b.call('turn/start', { threadId: thread.id, input: [{ type: 'text', text: 'interrupt-me', text_elements: [] }] })
    await waitFor(() => b.requests.length > reqsBefore2)
    await b.call('turn/interrupt', { threadId: thread.id })
    await waitFor(() => b.notes.some((n) => n.m === 'turn/completed' && n.p.turn.id === r2.turn.id))
    let stAfterStop = emptyState
    for (const note of b.notes) stAfterStop = reduce(stAfterStop, { event: { method: note.m, params: note.p } })
    const stoppedPlan = (stAfterStop.items[thread.id] ?? []).findLast((i) => i.type === 'plan')
    assert.equal(stoppedPlan?.status, 'interrupted', 'GUI-R4-01: interrupted plan item settles as interrupted')
    assert.equal(codexPlanTool(stoppedPlan)[0].interrupted, true)

    // (c) Empty plan -> params.plan is explicitly null (so SourcePlanApprovalCard hides Open plan)!
    const reqsBefore3 = b.requests.length
    responder = async () => ({ answers: { 'plan-review': { answers: ['Keep planning'] } } })
    const r3 = await b.call('turn/start', { threadId: thread.id, input: [{ type: 'text', text: 'empty-plan', text_elements: [] }] })
    await waitFor(() => b.notes.some((n) => n.m === 'turn/completed' && n.p.turn.id === r3.turn.id))
    assert.equal(b.requests[reqsBefore3].params.plan, null, 'R4-PLAN-02: empty plan explicitly passes plan: null')

    // (d) Approve -> plan item settles as completed -> codexPlanTool renders approved!
    responder = async () => ({ answers: { 'plan-review': { answers: ['Approve'] } }, codeDesktop: { afterPlan: 'auto' } })
    const r4 = await b.call('turn/start', { threadId: thread.id, input: [{ type: 'text', text: 'approve-me', text_elements: [] }] })
    await waitFor(() => b.notes.some((n) => n.m === 'turn/completed' && n.p.turn.id === r4.turn.id))
    let stAfterApprove = emptyState
    for (const note of b.notes) stAfterApprove = reduce(stAfterApprove, { event: { method: note.m, params: note.p } })
    const approvedPlan = (stAfterApprove.items[thread.id] ?? []).findLast((i) => i.type === 'plan')
    assert.equal(approvedPlan?.status, 'completed')
    assert.equal(codexPlanTool(approvedPlan)[0].status, 'completed')
    assert.equal(codexPlanTool(approvedPlan)[0].isError, false)
  } finally {
    await b.close()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

// ---------------------------------------------------------------------------
// 6. TR-STAT-05: Declined non-file/cmd tools & interrupted MCP tools
// ---------------------------------------------------------------------------
test('TR-STAT-05: declined webSearch/mcp/subagent/dynamic tools emit declined and interrupted MCP stays interrupted', () => {
  const ctx = { mcpServerNames: () => ['code_desktop', 'srv'] }
  const classify = (call) => {
    if (call.toolCallId === 'mcp1') return { type: 'mcp', server: 'srv', tool: 'do' }
    if (call.toolCallId === 'mcpAsk') return { type: 'mcp', server: 'code_desktop', tool: 'AskUserQuestion' }
    return antigravity.classify(call, ctx)
  }
  const proj = new ThreadProjector({ threadId: 't-stat05', cwd: '/repo', classify })
  proj.startTurn({ id: 'turn-1', input: [{ type: 'text', text: 'hi' }] })
  proj.apply({ sessionUpdate: 'tool_call', toolCallId: 'ws1', name: 'search_web', kind: 'fetch', title: 'Run search_web', rawInput: { query: 'acp' } })
  proj.apply({ sessionUpdate: 'tool_call', toolCallId: 'mcp1', name: 'mcp_srv_do', kind: 'other', title: 'Run mcp_srv_do', rawInput: { x: 1 } })
  proj.apply({ sessionUpdate: 'tool_call', toolCallId: 'sub1', name: 'invoke_subagent', kind: 'other', title: 'Run invoke_subagent', rawInput: { Role: 'R', Prompt: 'P' } })
  proj.apply({ sessionUpdate: 'tool_call', toolCallId: 'dyn1', name: 'schedule', kind: 'other', title: 'Run schedule', rawInput: { DurationSeconds: 60, Prompt: 'ping' } })
  proj.apply({ sessionUpdate: 'tool_call', toolCallId: 'mcpAsk', name: 'mcp_code_desktop_AskUserQuestion', kind: 'other', title: 'AskUserQuestion', rawInput: { questions: [{ question: 'Proceed?' }] } })

  for (const id of ['ws1', 'mcp1', 'sub1', 'dyn1']) proj.declineCall(id)
  proj.completeTurn({ status: 'interrupted' })

  const items = Object.fromEntries(proj.turns[0].items.map((item) => [item.id, item]))
  assert.equal(items.ws1.type, 'webSearch')
  assert.equal(items.mcp1.type, 'mcpToolCall')
  assert.equal(items.sub1.type, 'collabAgentToolCall')
  assert.equal(items.dyn1.type, 'dynamicToolCall')
  assert.equal(items.mcpAsk.type, 'mcpToolCall')
  for (const id of ['ws1', 'mcp1', 'sub1', 'dyn1']) {
    assert.equal(items[id].status, 'declined', `${id} must be declined`)
    assert.equal(commandRowState(items[id]), 'denied', `${id} commandRowState must be denied`)
    assert.equal(sdkToolStatus(items[id]).rejected, true, `${id} sdkToolStatus must be rejected`)
  }
  assert.equal(items.mcp1.error, null, 'declined mcpToolCall must not fabricate error')
  assert.equal(items.dyn1.success, null, 'declined dynamicToolCall must not set success: false')
  assert.deepEqual(items.sub1.receiverThreadIds, [], 'declined collabAgentToolCall keeps empty receiverThreadIds')
  assert.deepEqual(items.sub1.agentsStates, {}, 'declined collabAgentToolCall does not fabricate fake subagent state')
  assert.deepEqual(agentTargets(items.sub1), [], 'agentTargets empty for unstarted declined subagent')

  assert.equal(items.mcpAsk.status, 'interrupted', 'interrupted MCP tool keeps interrupted status')
  assert.equal(commandRowState(items.mcpAsk), 'stopped')
  assert.equal(sdkToolStatus(items.mcpAsk).interrupted, true)
  assert.equal(genericToolBody(items.mcpAsk), 'questions')
})

// ---------------------------------------------------------------------------
// 7. TR-STAT-07: Turn token baseline race on rapid turns & interrupted liveUsage reconciliation
// ---------------------------------------------------------------------------
test('TR-STAT-07: finishTurn publishes usage before turn/completed and reconciles provisional liveUsage on interrupt', async () => {
  const tmp = mkTmp('r4-tr-stat-07-')
  let promptNo = 0
  let mode = 'normal'
  const fakeBin = writeScript(tmp, 'agent', `
import readline from 'node:readline'
const send = (o) => process.stdout.write(JSON.stringify(o) + '\\n')
const update = (sid, u) => send({ jsonrpc: '2.0', method: 'session/update', params: { sessionId: sid, update: u } })
let held = null
readline.createInterface({ input: process.stdin }).on('line', (line) => {
  if (!line.trim()) return
  const m = JSON.parse(line)
  if (m.method === 'session/cancel' && held) {
    const id = held
    held = null
    return send({ jsonrpc: '2.0', id, result: { stopReason: 'cancelled' } })
  }
  if (m.method === 'initialize') return send({ jsonrpc: '2.0', id: m.id, result: { protocolVersion: 1, agentCapabilities: { loadSession: true } } })
  if (m.method === 'session/new') return send({ jsonrpc: '2.0', id: m.id, result: { sessionId: 'sess-stat07' } })
  if (m.method !== 'session/prompt') return m.id != null && send({ jsonrpc: '2.0', id: m.id, result: {} })
  const text = (m.params.prompt ?? []).map((p) => p.text ?? '').join('')
  update('sess-stat07', { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'ok:' + text } })
  if (text === 'interrupt-live') {
    held = m.id
    return
  }
  send({ jsonrpc: '2.0', id: m.id, result: { stopReason: 'end_turn', _meta: { tag: text } } })
})
`)
  const turnOutputs = { t0: 100, t1: 500, t2: 50, t4: 80 }
  const customAdapter = {
    ...antigravity,
    spareHost: false,
    id: 'test-stat07',
    name: 'TestStat07',
    liveUsageMs: 50,
    launch: () => ({ args: [], env: {} }),
    turnUsage(result) {
      const tag = result?._meta?.tag
      if (!tag || !(tag in turnOutputs)) return null
      const out = turnOutputs[tag]
      return { usage: { inputTokens: 1000, outputTokens: out, totalTokens: 1000 + out } }
    },
    liveTurnUsage() {
      if (mode === 'provisional') return { usage: { inputTokens: 1000, outputTokens: 400, totalTokens: 1400 } }
      return null
    },
    async contextUsage() {
      // Simulate slow async contextUsage read (150ms) that previously delayed thread/tokenUsage/updated past turn/completed!
      await sleep(150)
      return { used: 2000, size: 100_000 }
    },
  }
  const b = startBridge({
    adapter: customAdapter,
    env: { PATH: process.env.PATH, HOME: tmp, CODE_DESKTOP_AGENT_BINARY: fakeBin, CODE_DESKTOP_BRIDGE_STATE: path.join(tmp, 'state') },
  })
  try {
    await b.call('initialize', {})
    const { thread } = await b.call('thread/start', { cwd: tmp })
    let st = emptyState
    let cursor = 0
    const drainState = () => {
      while (cursor < b.notes.length) {
        const note = b.notes[cursor++]
        st = reduce(st, { event: { method: note.m, params: note.p } })
      }
    }

    // Path A: Turn 0 (100) -> Turn 1 (500) -> IMMEDIATELY send Turn 2 (50) right on turn/completed (before 150ms contextUsage)!
    const r0 = await b.call('turn/start', { threadId: thread.id, input: [{ type: 'text', text: 't0', text_elements: [] }] })
    await waitFor(() => b.notes.some((n) => n.m === 'turn/completed' && n.p.turn.id === r0.turn.id))
    drainState()

    const r1 = await b.call('turn/start', { threadId: thread.id, input: [{ type: 'text', text: 't1', text_elements: [] }] })
    await waitFor(() => b.notes.some((n) => n.m === 'turn/completed' && n.p.turn.id === r1.turn.id))
    const u1Idx = b.notes.findIndex((n) => n.m === 'thread/tokenUsage/updated' && n.p.turnId === r1.turn.id && n.p.tokenUsage.total.outputTokens === 600)
    const c1Idx = b.notes.findIndex((n) => n.m === 'turn/completed' && n.p.turn.id === r1.turn.id)
    assert.ok(u1Idx >= 0 && u1Idx < c1Idx, 'thread/tokenUsage/updated emitted synchronously BEFORE turn/completed')
    drainState()

    // Immediately fire Turn 2 without waiting for refreshContext!
    const r2 = await b.call('turn/start', { threadId: thread.id, input: [{ type: 'text', text: 't2', text_elements: [] }] })
    await waitFor(() => b.notes.some((n) => n.m === 'turn/completed' && n.p.turn.id === r2.turn.id))
    drainState()
    assert.equal(st.turnStats[thread.id]?.baseline, 600, 'Turn 2 locked baseline to Turn 1 settled total 600')
    assert.equal(st.turnStats[thread.id]?.outputTokens, 50, 'Turn 2 outputTokens is 50 (not inflated to 550)')

    // Path B: Turn 3 emits provisional liveUsage (+400 -> total 1050) then gets interrupted with turnUsage=null -> reconciled back to 650!
    mode = 'provisional'
    const mark3 = b.notes.length
    const r3 = await b.call('turn/start', { threadId: thread.id, input: [{ type: 'text', text: 'interrupt-live', text_elements: [] }] })
    await waitFor(() => b.notes.slice(mark3).some((n) => n.m === 'thread/tokenUsage/updated' && n.p.turnId === r3.turn.id && n.p.tokenUsage.total.outputTokens === 1050), 5000)
    mode = 'normal'
    await b.call('turn/interrupt', { threadId: thread.id })
    await waitFor(() => b.notes.some((n) => n.m === 'turn/completed' && n.p.turn.id === r3.turn.id))
    drainState()
    assert.equal(st.turnStats[thread.id]?.lastUsage?.total, 650, 'interrupted turn reconciled lastUsage back down to server total 650')

    // Turn 4 produces 80 tokens -> total 730 -> outputTokens MUST be 80 (NOT null)!
    const r4 = await b.call('turn/start', { threadId: thread.id, input: [{ type: 'text', text: 't4', text_elements: [] }] })
    await waitFor(() => b.notes.some((n) => n.m === 'turn/completed' && n.p.turn.id === r4.turn.id))
    drainState()
    assert.equal(st.turnStats[thread.id]?.baseline, 650)
    assert.equal(st.turnStats[thread.id]?.outputTokens, 80, 'Turn 4 computes accurate outputTokens=80 after interrupted provisional liveUsage')
  } finally {
    await b.close()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

// ---------------------------------------------------------------------------
// 8. R4-PLAN-01: Interrupted streaming agentMessage/reasoning preserves status:'interrupted' so TurnBox sets planCutShort
// ---------------------------------------------------------------------------
test('R4-PLAN-01: completeTurn(interrupted) stamps open agentMessage/reasoning with status interrupted so codeTurnTail sets planCutShort', () => {
  const proj = new ThreadProjector({ threadId: 't-plan01', cwd: '/repo', classify: (call) => antigravity.classify(call, {}) })
  const allNotes = []
  proj.startTurn({ id: 'turn-1', input: [{ type: 'text', text: 'Fix it' }] }, allNotes)
  allNotes.push(...proj.apply({
    sessionUpdate: 'tool_call',
    toolCallId: 'steps-1',
    name: 'update_steps',
    status: 'completed',
    title: 'Run update_steps',
    rawInput: { steps: [{ title: 'Read code', status: 'done' }, { title: 'Edit code', status: 'in_progress' }] },
  }))
  allNotes.push(...proj.apply({
    sessionUpdate: 'plan',
    entries: [{ content: 'Read code', status: 'completed' }, { content: 'Edit code', status: 'in_progress' }],
  }))
  allNotes.push(...proj.apply({ sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'Starting edit...' } }))
  allNotes.push(...proj.completeTurn({ status: 'interrupted' }))

  let st = emptyState
  for (const note of allNotes) st = reduce(st, { event: { method: note.method, params: note.params } })
  const items = st.items['t-plan01'] ?? []
  const msg = items.find((i) => i.type === 'agentMessage')
  assert.equal(msg?.status, 'interrupted', 'open agentMessage closed by interrupted turn retains status: interrupted')

  const latestPromptId = items.find((i) => i.type === 'userMessage')?.id
  const tail = codeTurnTail({ items, latestPromptId, activeTurnId: st.active['t-plan01'], turnErrors: st.turnErrors['t-plan01'] })
  assert.equal(tail.planCutShort, true, 'codeTurnTail marks interrupted plan as planCutShort')
  assert.equal(tail.plan.find((s) => s.content === 'Edit code')?.status, 'in_progress', 'unfinished step is NOT auto-completed')

  // Also verify persisted turns retain status: interrupted across restart/hydrate.
  const persisted = proj.persist()
  assert.equal(persisted[0].items.find((i) => i.type === 'agentMessage')?.status, 'interrupted')
})

// ---------------------------------------------------------------------------
// 11. AGY-ADV-01: Failed / stopped detached & foreground run_workflow not misreported as completed / agents not flipped to done
// ---------------------------------------------------------------------------
test('AGY-ADV-01: failed/stopped detached and foreground run_workflow keep failed/stopped status and mark cut agents as error', async () => {
  const tmp = mkTmp('r4-adv01-')
  const convDir = path.join(tmp, '.gemini', 'antigravity-cli', 'conversations')
  const A1 = '11111111-1111-4111-8111-111111111111'
  const A2 = '22222222-2222-4222-8222-222222222222'
  const A3 = '33333333-3333-4333-8333-333333333333'
  const fakeBin = writeScript(tmp, 'agy', `
import readline from 'node:readline'
import { DatabaseSync } from 'node:sqlite'
const send = (o) => process.stdout.write(JSON.stringify(o) + '\\n')
const update = (sid, u) => send({ jsonrpc: '2.0', method: 'session/update', params: { sessionId: sid, update: u } })
const varint = (n) => { const out = []; do { let b = n % 128; n = Math.floor(n / 128); if (n) b |= 128; out.push(b) } while (n); return Buffer.from(out) }
const pb = (pairs) => Buffer.concat(pairs.map(([f, v]) => typeof v === 'number' ? Buffer.concat([varint(f * 8), varint(v)])
  : (() => { const body = Array.isArray(v) ? pb(v) : Buffer.from(v); return Buffer.concat([varint(f * 8 + 2), varint(body.length), body]) })()))
const wfBlob = (callId, groups) => pb([[5, [[4, [[1, callId], [2, 'run_workflow']]]]], [140, [[2, [[3, [[5, 'Ran'], ...groups.flatMap(([title, agents]) => [...(title ? [[10, [[1, '### ' + title]]]] : []), ...(agents.length ? [[10, agents.map(([id, label]) => [4, [[1, id], [2, label], [3, 'self']]])]] : [])])]]]]]]])
const writeDb = (id, rows) => {
  const d = new DatabaseSync(${JSON.stringify(convDir)} + '/' + id + '.db')
  d.exec('CREATE TABLE IF NOT EXISTS steps (idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, metadata BLOB, step_payload BLOB)')
  d.exec('DELETE FROM steps')
  rows.forEach((r, i) => d.prepare('INSERT INTO steps (idx, step_type, status, step_payload) VALUES (?, ?, ?, ?)').run(i, r[0], r[1], r[2] ?? null))
  d.close()
}
const A1 = ${JSON.stringify(A1)}, A2 = ${JSON.stringify(A2)}, A3 = ${JSON.stringify(A3)}
let stopPrompt = null
readline.createInterface({ input: process.stdin }).on('line', (line) => {
  if (!line.trim()) return
  const m = JSON.parse(line)
  if (m.method === 'session/cancel' && stopPrompt) {
    // On stop: DB marks step DONE (3) while A3 is still running!
    writeDb('sess-wf-adv01', [[14, 3], [132, 3, wfBlob('call_wf_stop', [['Phase1', [[A3, 'Worker3']]]])], [15, 3]])
    update('sess-wf-adv01', { sessionUpdate: 'tool_call_update', toolCallId: 'call_wf_stop', status: 'completed', content: [{ type: 'content', content: { type: 'text', text: '' } }] })
    send({ jsonrpc: '2.0', id: stopPrompt, result: { stopReason: 'cancelled' } })
    stopPrompt = null
    return
  }
  if (m.method === 'initialize') return send({ jsonrpc: '2.0', id: m.id, result: { protocolVersion: 1, agentCapabilities: { loadSession: true } } })
  if (m.method === 'session/new') return send({ jsonrpc: '2.0', id: m.id, result: { sessionId: 'sess-wf-adv01' } })
  if (m.method !== 'session/prompt') return m.id != null && send({ jsonrpc: '2.0', id: m.id, result: {} })
  const text = (m.params.prompt ?? []).map((p) => p.text ?? '').join('')
  if (text === 'detached-fail') {
    writeDb(A1, [[14, 3], [132, 2]])
    writeDb('sess-wf-adv01', [[14, 3], [132, 2, wfBlob('call_wf_det', [['Phase1', [[A1, 'Worker1']]]])], [15, 3]])
    update('sess-wf-adv01', { sessionUpdate: 'tool_call', toolCallId: 'call_wf_det', name: 'run_workflow', status: 'in_progress', kind: 'other', title: 'Run run_workflow', rawInput: { Description: 'Detached WF' } })
    update('sess-wf-adv01', { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'Running in background.' } })
    setTimeout(() => {
      writeDb('sess-wf-adv01', [[14, 3], [132, 3, wfBlob('call_wf_det', [['Phase1', [[A1, 'Worker1']]]])], [15, 3]])
      update('sess-wf-adv01', { sessionUpdate: 'tool_call_update', toolCallId: 'call_wf_det', status: 'failed', content: [{ type: 'content', content: { type: 'text', text: 'RuntimeError: Phase 1 crashed' } }] })
      send({ jsonrpc: '2.0', id: m.id, result: { stopReason: 'end_turn' } })
    }, 2800)
  } else if (text === 'fg-fail') {
    writeDb(A2, [[14, 3], [132, 2]])
    writeDb('sess-wf-adv01', [[14, 3], [132, 2, wfBlob('call_wf_fg', [['Phase1', [[A2, 'Worker2']]]])]])
    update('sess-wf-adv01', { sessionUpdate: 'tool_call', toolCallId: 'call_wf_fg', name: 'run_workflow', status: 'in_progress', kind: 'other', title: 'Run run_workflow', rawInput: { Description: 'FG WF' } })
    setTimeout(() => {
      writeDb('sess-wf-adv01', [[14, 3], [132, 3, wfBlob('call_wf_fg', [['Phase1', [[A2, 'Worker2']]]])], [15, 3]])
      update('sess-wf-adv01', { sessionUpdate: 'tool_call_update', toolCallId: 'call_wf_fg', status: 'failed', content: [{ type: 'content', content: { type: 'text', text: 'RuntimeError: FG crashed' } }] })
      send({ jsonrpc: '2.0', id: m.id, result: { stopReason: 'end_turn' } })
    }, 300)
  } else if (text === 'detached-stop') {
    stopPrompt = m.id
    writeDb(A3, [[14, 3], [132, 2]])
    writeDb('sess-wf-adv01', [[14, 3], [132, 2, wfBlob('call_wf_stop', [['Phase1', [[A3, 'Worker3']]]])], [15, 3]])
    update('sess-wf-adv01', { sessionUpdate: 'tool_call', toolCallId: 'call_wf_stop', name: 'run_workflow', status: 'in_progress', kind: 'other', title: 'Run run_workflow', rawInput: { Description: 'Stop WF' } })
    update('sess-wf-adv01', { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'Running.' } })
  }
})
`)
  fs.mkdirSync(convDir, { recursive: true })
  const b = startBridge({
    adapter: antigravity,
    env: { PATH: process.env.PATH, HOME: tmp, CODE_DESKTOP_AGENT_BINARY: fakeBin, CODE_DESKTOP_BRIDGE_STATE: path.join(tmp, 'state') },
  })
  try {
    await b.call('initialize', {})
    const { thread } = await b.call('thread/start', { cwd: tmp })

    // (a) Detached failed workflow: status === 'failed', summary preserved, A1 state === 'error'
    const { turn: t1 } = await b.call('turn/start', { threadId: thread.id, input: [{ type: 'text', text: 'detached-fail', text_elements: [] }] })
    await waitFor(() => b.notes.some((n) => n.m === 'turn/completed' && n.p.turn.id === t1.id), 8000)
    await waitFor(() => b.notes.some((n) => n.p?.item?.workflowRun?.callId === 'call_wf_det' && n.p.item.workflowRun.status !== 'running'), 8000)
    await sleep(200)
    const detRun = b.notes.filter((n) => n.p?.item?.workflowRun?.callId === 'call_wf_det').at(-1).p.item.workflowRun
    assert.equal(detRun.status, 'failed')
    assert.match(detRun.summary ?? '', /RuntimeError: Phase 1 crashed/)
    assert.equal(detRun.workflowProgress.find((e) => e.id === A1)?.state, 'error')

    // (b) Foreground failed workflow: status === 'failed', cut A2 state === 'error'
    const { turn: t2 } = await b.call('turn/start', { threadId: thread.id, input: [{ type: 'text', text: 'fg-fail', text_elements: [] }] })
    await waitFor(() => b.notes.some((n) => n.m === 'turn/completed' && n.p.turn.id === t2.id), 8000)
    const fgRun = b.notes.filter((n) => n.p?.item?.workflowRun?.callId === 'call_wf_fg').at(-1).p.item.workflowRun
    assert.equal(fgRun.status, 'failed')
    assert.equal(fgRun.workflowProgress.find((e) => e.id === A2)?.state, 'error')

    // (c) Detached stopped workflow: stopRequested -> status === 'stopped', A3 state === 'error'
    const { turn: t3 } = await b.call('turn/start', { threadId: thread.id, input: [{ type: 'text', text: 'detached-stop', text_elements: [] }] })
    await waitFor(() => b.notes.some((n) => n.m === 'turn/completed' && n.p.turn.id === t3.id), 8000)
    const stopRes = await b.call('codeDesktop/workflow/stop', { threadId: thread.id, runId: 'call-call_wf_stop' })
    assert.equal(stopRes.status, 'stopping')
    await waitFor(() => b.notes.some((n) => n.p?.item?.workflowRun?.callId === 'call_wf_stop' && n.p.item.workflowRun.status !== 'running'), 8000)
    const stopRun = b.notes.filter((n) => n.p?.item?.workflowRun?.callId === 'call_wf_stop').at(-1).p.item.workflowRun
    assert.equal(stopRun.status, 'stopped')
    assert.equal(stopRun.workflowProgress.find((e) => e.id === A3)?.state, 'error')
  } finally {
    await b.close()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

// ---------------------------------------------------------------------------
// 12. AGY-ADV-03: swarm(kill), manage_subagents(kill/kill_all) & watchSubagents abort pending approvals
// ---------------------------------------------------------------------------
test('AGY-ADV-03: swarm(kill)/manage_subagents(kill/kill_all) stop delegates without resurrection and watchSubagents aborts pending approvals', async () => {
  const tmp = mkTmp('r4-adv03-')
  const convDir = path.join(tmp, '.gemini', 'antigravity-cli', 'conversations')
  fs.mkdirSync(convDir, { recursive: true })
  const W1 = 'aaaaaaaa-1111-4111-8111-111111111111'
  const S1 = 'bbbbbbbb-2222-4222-8222-222222222222'
  const S2 = 'cccccccc-3333-4333-8333-333333333333'
  const fakeBin = writeScript(tmp, 'agy', `
import readline from 'node:readline'
import { DatabaseSync } from 'node:sqlite'
const send = (o) => process.stdout.write(JSON.stringify(o) + '\\n')
const update = (sid, u) => send({ jsonrpc: '2.0', method: 'session/update', params: { sessionId: sid, update: u } })
const writeDb = (id, rows) => {
  const d = new DatabaseSync(${JSON.stringify(convDir)} + '/' + id + '.db')
  d.exec('CREATE TABLE IF NOT EXISTS steps (idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, metadata BLOB, step_payload BLOB)')
  d.exec('DELETE FROM steps')
  rows.forEach((r, i) => d.prepare('INSERT INTO steps (idx, step_type, status) VALUES (?, ?, ?)').run(i, r[0], r[1]))
  d.close()
}
const W1 = ${JSON.stringify(W1)}, S1 = ${JSON.stringify(S1)}, S2 = ${JSON.stringify(S2)}
readline.createInterface({ input: process.stdin }).on('line', (line) => {
  if (!line.trim()) return
  const m = JSON.parse(line)
  if (!m.method) return
  if (m.method === 'initialize') return send({ jsonrpc: '2.0', id: m.id, result: { protocolVersion: 1, agentCapabilities: { loadSession: true } } })
  if (m.method === 'session/new') return send({ jsonrpc: '2.0', id: m.id, result: { sessionId: 'sess-kill' } })
  if (m.method !== 'session/prompt') return m.id != null && send({ jsonrpc: '2.0', id: m.id, result: {} })
  const text = (m.params.prompt ?? []).map((p) => p.text ?? '').join('')
  if (text === 'spawn') {
    writeDb(W1, [[14, 3], [132, 2]])
    writeDb(S1, [[14, 3], [132, 2]])
    writeDb(S2, [[14, 3], [132, 2]])
    update('sess-kill', { sessionUpdate: 'tool_call', toolCallId: 'add_w1', name: 'swarm', status: 'in_progress', title: 'Run swarm', rawInput: { action: 'add', name: 'worker-1', brief: 'work' } })
    update('sess-kill', { sessionUpdate: 'tool_call_update', toolCallId: 'add_w1', status: 'completed', content: [{ type: 'content', content: { type: 'text', text: 'Added worker-1 (' + W1 + ')' } }] })
    update('sess-kill', { sessionUpdate: 'tool_call', toolCallId: 'add_s1', name: 'invoke_subagent', status: 'in_progress', title: 'Run invoke_subagent', rawInput: { Role: 'Sub1', Prompt: 'work' } })
    update('sess-kill', { sessionUpdate: 'tool_call_update', toolCallId: 'add_s1', status: 'completed', content: [{ type: 'content', content: { type: 'text', text: '"conversationId": "' + S1 + '"' } }] })
    update('sess-kill', { sessionUpdate: 'tool_call', toolCallId: 'add_s2', name: 'invoke_subagent', status: 'in_progress', title: 'Run invoke_subagent', rawInput: { Role: 'Sub2', Prompt: 'work' } })
    update('sess-kill', { sessionUpdate: 'tool_call_update', toolCallId: 'add_s2', status: 'completed', content: [{ type: 'content', content: { type: 'text', text: '"conversationId": "' + S2 + '"' } }] })
    send({ jsonrpc: '2.0', id: 901, method: 'session/request_permission', params: { sessionId: 'sess-kill', toolCall: { toolCallId: S1 + ':cmd1', kind: 'execute', title: 'rm -rf tmp', rawInput: { command: 'rm -rf tmp' } }, options: [{ optionId: 'allow', kind: 'allow_once', name: 'Allow' }, { optionId: 'deny', kind: 'reject_once', name: 'Deny' }] } })
    send({ jsonrpc: '2.0', id: 902, method: 'session/request_permission', params: { sessionId: 'sess-kill', toolCall: { toolCallId: S2 + ':cmd2', kind: 'execute', title: 'echo s2', rawInput: { command: 'echo s2' } }, options: [{ optionId: 'allow', kind: 'allow_once', name: 'Allow' }, { optionId: 'deny', kind: 'reject_once', name: 'Deny' }] } })
    send({ jsonrpc: '2.0', id: m.id, result: { stopReason: 'end_turn' } })
  } else if (text === 'kill-w1-and-s1') {
    // Kill W1 via swarm(kill) (DB stays running=2!) and S1 via manage_subagents(kill); S2 converges via watchSubagents DB CANCELLED(6)!
    writeDb(S2, [[14, 3], [132, 6]])
    update('sess-kill', { sessionUpdate: 'tool_call', toolCallId: 'kill_w1', name: 'swarm', status: 'completed', title: 'Run swarm', rawInput: { action: 'kill', name: 'worker-1' }, content: [{ type: 'content', content: { type: 'text', text: 'Killed worker-1' } }] })
    update('sess-kill', { sessionUpdate: 'tool_call', toolCallId: 'kill_s1', name: 'manage_subagents', status: 'completed', title: 'Run manage_subagents', rawInput: { Action: 'kill', ConversationIds: [S1] }, content: [{ type: 'content', content: { type: 'text', text: 'Killed ' + S1 } }] })
    // Late relayed update from killed W1 must NOT resurrect W1!
    update('sess-kill', { sessionUpdate: 'tool_call', toolCallId: W1 + ':late_cmd', name: 'run_command', status: 'in_progress', title: 'echo late' })
    send({ jsonrpc: '2.0', id: m.id, result: { stopReason: 'end_turn' } })
  }
})
`)
  const held = []
  const b = startBridge({
    adapter: antigravity,
    env: { PATH: process.env.PATH, HOME: tmp, CODE_DESKTOP_AGENT_BINARY: fakeBin, CODE_DESKTOP_BRIDGE_STATE: path.join(tmp, 'state') },
    onRequest: async (method, params, id) => {
      if (method.endsWith('/requestApproval')) return new Promise((resolve) => held.push({ id, params, resolve }))
      return {}
    },
  })
  try {
    await b.call('initialize', {})
    const { thread } = await b.call('thread/start', { cwd: tmp, codeDesktop: { permissionMode: 'ask' } })
    const r1 = await b.call('turn/start', { threadId: thread.id, input: [{ type: 'text', text: 'spawn', text_elements: [] }] })
    await waitFor(() => b.notes.some((n) => n.m === 'turn/completed' && n.p.turn.id === r1.turn.id))
    await waitFor(() => held.length === 2, 5000)

    const r2 = await b.call('turn/start', { threadId: thread.id, input: [{ type: 'text', text: 'kill-w1-and-s1', text_elements: [] }] })
    await waitFor(() => b.notes.some((n) => n.m === 'turn/completed' && n.p.turn.id === r2.turn.id))

    // W1 and S1 settled immediately; S1 approval resolved immediately!
    const w1Read = await b.call('thread/read', { threadId: W1 })
    assert.equal(w1Read.thread.status.type, 'idle', 'swarm(kill) settled W1 immediately despite stale running DB and late relay')
    const s1Held = held.find((h) => h.params.threadId === S1)
    assert.ok(b.notes.some((n) => n.m === 'serverRequest/resolved' && n.p.requestId === s1Held.id), 'manage_subagents(kill) aborted S1 approval')

    // S2 converges via watchSubagents -> MUST ALSO abort S2 approval and unblock root status!
    await waitFor(() => b.notes.some((n) => n.m === 'thread/status/changed' && n.p.threadId === S2 && n.p.status?.type === 'idle'), 7000)
    const s2Held = held.find((h) => h.params.threadId === S2)
    assert.ok(b.notes.some((n) => n.m === 'serverRequest/resolved' && n.p.requestId === s2Held.id), 'watchSubagents aborted S2 approval on terminal convergence')

    const rootRead = await b.call('thread/read', { threadId: thread.id })
    assert.deepEqual(rootRead.thread.status, { type: 'idle' }, 'root thread no longer deadlocked in waitingOnApproval')
  } finally {
    await b.close()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

// ---------------------------------------------------------------------------
// 13. AGY-ADV-04: Fired native schedule & post-detached background wakeup open spontaneous agentTurn
// ---------------------------------------------------------------------------
test('AGY-ADV-04: fired native schedule updates open agentTurn, stream reply, and close cleanly without detachedPrompt', async () => {
  const tmp = mkTmp('r4-adv04-')
  const fakeBin = writeScript(tmp, 'agy', `
import readline from 'node:readline'
const send = (o) => process.stdout.write(JSON.stringify(o) + '\\n')
const update = (sid, u) => send({ jsonrpc: '2.0', method: 'session/update', params: { sessionId: sid, update: u } })
readline.createInterface({ input: process.stdin }).on('line', (line) => {
  if (!line.trim()) return
  const m = JSON.parse(line)
  if (m.method === 'initialize') return send({ jsonrpc: '2.0', id: m.id, result: { protocolVersion: 1, agentCapabilities: { loadSession: true } } })
  if (m.method === 'session/new') return send({ jsonrpc: '2.0', id: m.id, result: { sessionId: 'sess-cron-fire' } })
  if (m.method !== 'session/prompt') return m.id != null && send({ jsonrpc: '2.0', id: m.id, result: {} })
  update('sess-cron-fire', { sessionUpdate: 'tool_call', toolCallId: 'sched_c1', name: 'schedule', status: 'completed', title: 'Run schedule', rawInput: { CronExpression: '*/5 * * * *', Prompt: 'Check status' }, content: [{ type: 'content', content: { type: 'text', text: 'TaskId: cron-1' } }] })
  update('sess-cron-fire', { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'Scheduled.' } })
  send({ jsonrpc: '2.0', id: m.id, result: { stopReason: 'end_turn' } })
  setTimeout(() => {
    update('sess-cron-fire', { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'CRON-FIRED-REPORT' } })
  }, 200)
})
`)
  const b = startBridge({
    adapter: antigravity,
    env: { PATH: process.env.PATH, HOME: tmp, CODE_DESKTOP_AGENT_BINARY: fakeBin, CODE_DESKTOP_BRIDGE_STATE: path.join(tmp, 'state') },
  })
  try {
    await b.call('initialize', {})
    const { thread } = await b.call('thread/start', { cwd: tmp })
    const r1 = await b.call('turn/start', { threadId: thread.id, input: [{ type: 'text', text: 'set cron', text_elements: [] }] })
    await waitFor(() => b.notes.some((n) => n.m === 'turn/completed' && n.p.turn.id === r1.turn.id))

    await waitFor(() => b.notes.some((n) => n.m === 'item/agentMessage/delta' && n.p.delta?.includes('CRON-FIRED-REPORT')), 5000)
    // Spontaneous agentTurn closes automatically after quiet window (AGENT_TURN_QUIET_MS = 2500ms)!
    await waitFor(() => b.notes.filter((n) => n.m === 'turn/completed' && n.p.threadId === thread.id).length >= 2, 6000)
    const cronItem = b.notes.find((n) => n.m === 'item/completed' && n.p.item?.type === 'agentMessage' && n.p.item.text === 'CRON-FIRED-REPORT')
    assert.ok(cronItem, 'cron report persisted and completed cleanly')
  } finally {
    await b.close()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

// ---------------------------------------------------------------------------
// 14. AGY-ADV-07: send_message Round-2 wake watermark + swarm(model) + peer send_message wake
// ---------------------------------------------------------------------------
test('AGY-ADV-07: send_message wake survives stale Round-1 DB steps past 4.5s, and swarm(model) + peer send_message wake targets', async () => {
  const tmp = mkTmp('r4-adv07-')
  const convDir = path.join(tmp, '.gemini', 'antigravity-cli', 'conversations')
  fs.mkdirSync(convDir, { recursive: true })
  const C1 = 'cccccccc-1111-4111-8111-111111111111'
  const C2 = 'dddddddd-2222-4222-8222-222222222222'
  const C3 = 'eeeeeeee-3333-4333-8333-333333333333'
  const fakeBin = writeScript(tmp, 'agy', `
import readline from 'node:readline'
import { DatabaseSync } from 'node:sqlite'
const send = (o) => process.stdout.write(JSON.stringify(o) + '\\n')
const update = (sid, u) => send({ jsonrpc: '2.0', method: 'session/update', params: { sessionId: sid, update: u } })
const writeDb = (id, rows) => {
  const d = new DatabaseSync(${JSON.stringify(convDir)} + '/' + id + '.db')
  d.exec('CREATE TABLE IF NOT EXISTS steps (idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, metadata BLOB, step_payload BLOB)')
  d.exec('DELETE FROM steps')
  rows.forEach((r, i) => d.prepare('INSERT INTO steps (idx, step_type, status) VALUES (?, ?, ?)').run(i, r[0], r[1]))
  d.close()
}
const C1 = ${JSON.stringify(C1)}, C2 = ${JSON.stringify(C2)}, C3 = ${JSON.stringify(C3)}
readline.createInterface({ input: process.stdin }).on('line', (line) => {
  if (!line.trim()) return
  const m = JSON.parse(line)
  if (m.method === 'initialize') return send({ jsonrpc: '2.0', id: m.id, result: { protocolVersion: 1, agentCapabilities: { loadSession: true } } })
  if (m.method === 'session/new') return send({ jsonrpc: '2.0', id: m.id, result: { sessionId: 'sess-wake' } })
  if (m.method !== 'session/prompt') return m.id != null && send({ jsonrpc: '2.0', id: m.id, result: {} })
  const text = (m.params.prompt ?? []).map((p) => p.text ?? '').join('')
  if (text === 'r1') {
    writeDb(C1, [[14, 3], [15, 3]])
    writeDb(C2, [[14, 3], [15, 3]])
    writeDb(C3, [[14, 3], [15, 3]])
    update('sess-wake', { sessionUpdate: 'tool_call', toolCallId: 'sub1', name: 'invoke_subagent', status: 'in_progress', title: 'Run invoke_subagent', rawInput: { Role: 'R1', Prompt: 'p1' } })
    update('sess-wake', { sessionUpdate: 'tool_call_update', toolCallId: 'sub1', status: 'completed', content: [{ type: 'content', content: { type: 'text', text: '"conversationId": "' + C1 + '"' } }] })
    update('sess-wake', { sessionUpdate: 'tool_call', toolCallId: 'sub2', name: 'swarm', status: 'in_progress', title: 'Run swarm', rawInput: { action: 'add', name: 'w2', brief: 'p2' } })
    update('sess-wake', { sessionUpdate: 'tool_call_update', toolCallId: 'sub2', status: 'completed', content: [{ type: 'content', content: { type: 'text', text: 'Added w2 (' + C2 + ')' } }] })
    update('sess-wake', { sessionUpdate: 'tool_call', toolCallId: 'sub3', name: 'invoke_subagent', status: 'in_progress', title: 'Run invoke_subagent', rawInput: { Role: 'R3', Prompt: 'p3' } })
    update('sess-wake', { sessionUpdate: 'tool_call_update', toolCallId: 'sub3', status: 'completed', content: [{ type: 'content', content: { type: 'text', text: '"conversationId": "' + C3 + '"' } }] })
    return send({ jsonrpc: '2.0', id: m.id, result: { stopReason: 'end_turn' } })
  }
  if (text === 'r2-wake') {
    update('sess-wake', { sessionUpdate: 'tool_call', toolCallId: 'msg1', name: 'send_message', status: 'completed', title: 'Run send_message', rawInput: { Recipient: C1, Message: 'Round 2' } })
    update('sess-wake', { sessionUpdate: 'tool_call', toolCallId: 'sw_m', name: 'swarm', status: 'completed', title: 'Run swarm', rawInput: { action: 'model', name: 'w2', model: 'gemini-4-neon' } })
    update('sess-wake', { sessionUpdate: 'tool_call', toolCallId: C1 + ':peer_msg', name: 'send_message', status: 'completed', title: 'Run send_message', rawInput: { Recipient: C3, Message: 'Peer wake' } })
    return send({ jsonrpc: '2.0', id: m.id, result: { stopReason: 'end_turn' } })
  }
})
`)
  const b = startBridge({
    adapter: antigravity,
    env: { PATH: process.env.PATH, HOME: tmp, CODE_DESKTOP_AGENT_BINARY: fakeBin, CODE_DESKTOP_BRIDGE_STATE: path.join(tmp, 'state') },
  })
  try {
    await b.call('initialize', {})
    const { thread } = await b.call('thread/start', { cwd: tmp })
    const r1 = await b.call('turn/start', { threadId: thread.id, input: [{ type: 'text', text: 'r1', text_elements: [] }] })
    await waitFor(() => b.notes.some((n) => n.m === 'turn/completed' && n.p.turn.id === r1.turn.id))
    await sleep(150)

    const mark = b.notes.length
    const r2 = await b.call('turn/start', { threadId: thread.id, input: [{ type: 'text', text: 'r2-wake', text_elements: [] }] })
    await waitFor(() => b.notes.some((n) => n.m === 'turn/completed' && n.p.turn.id === r2.turn.id))

    const wokenActive = (id) => b.notes.slice(mark).some((n) => n.m === 'thread/status/changed' && n.p.threadId === id && n.p.status?.type === 'active')
    assert.equal(wokenActive(C1), true, 'send_message woke C1')
    assert.equal(wokenActive(C2), true, 'swarm(model, w2) woke C2')
    assert.equal(wokenActive(C3), true, 'relayed peer send_message from C1 woke C3')

    // Wait 4.6s (>2 watchSubagents ticks) while C1 DB still holds Round-1 [15, 3]: C1 MUST stay active!
    await sleep(4600)
    const c1PrematureIdle = b.notes.slice(mark).some((n) => n.m === 'thread/status/changed' && n.p.threadId === C1 && n.p.status?.type === 'idle')
    assert.equal(c1PrematureIdle, false, 'C1 did NOT prematurely settle on stale Round-1 DB step')

    // Once C1 writes a brand-new Round-2 terminal step (idx 2 > wakeBaseIdx 1), watchSubagents settles C1 cleanly!
    writeAgyDb(convDir, C1, { steps: [[14, 3], [15, 3], [15, 3]] })
    await waitFor(() => b.notes.slice(mark).some((n) => n.m === 'thread/status/changed' && n.p.threadId === C1 && n.p.status?.type === 'idle'), 7000)
  } finally {
    await b.close()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

// ---------------------------------------------------------------------------
// 15. AGY-ADV-08: Nested run_workflow does not escape as phantom orphan & stopWorkflow aborts nested approvals; worker helper links to worker
// ---------------------------------------------------------------------------
test('AGY-ADV-08: nested run_workflow agent stays out of subagents and its approval is aborted by stopWorkflow; worker-spawned helper links to parent worker', async () => {
  const tmp = mkTmp('r4-adv08-')
  const convDir = path.join(tmp, '.gemini', 'antigravity-cli', 'conversations')
  fs.mkdirSync(convDir, { recursive: true })
  const A = 'eeeeeeee-1111-4111-8111-111111111111'
  const B = 'ffffffff-2222-4222-8222-222222222222'
  const W1 = '12121212-1111-4111-8111-111111111111'
  const H1 = '34343434-2222-4222-8222-222222222222'
  const fakeBin = writeScript(tmp, 'agy', `
import readline from 'node:readline'
import { DatabaseSync } from 'node:sqlite'
const send = (o) => process.stdout.write(JSON.stringify(o) + '\\n')
const update = (sid, u) => send({ jsonrpc: '2.0', method: 'session/update', params: { sessionId: sid, update: u } })
const varint = (n) => { const out = []; do { let b = n % 128; n = Math.floor(n / 128); if (n) b |= 128; out.push(b) } while (n); return Buffer.from(out) }
const pb = (pairs) => Buffer.concat(pairs.map(([f, v]) => typeof v === 'number' ? Buffer.concat([varint(f * 8), varint(v)])
  : (() => { const body = Array.isArray(v) ? pb(v) : Buffer.from(v); return Buffer.concat([varint(f * 8 + 2), varint(body.length), body]) })()))
const wfBlob = (callId, groups) => pb([[5, [[4, [[1, callId], [2, 'run_workflow']]]]], [140, [[2, [[3, [[5, 'Ran'], ...groups.flatMap(([title, agents]) => [...(title ? [[10, [[1, '### ' + title]]]] : []), ...(agents.length ? [[10, agents.map(([id, label]) => [4, [[1, id], [2, label], [3, 'self']]])]] : [])])]]]]]]])
const writeDb = (id, rows) => {
  const d = new DatabaseSync(${JSON.stringify(convDir)} + '/' + id + '.db')
  d.exec('CREATE TABLE IF NOT EXISTS steps (idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, metadata BLOB, step_payload BLOB)')
  d.exec('DELETE FROM steps')
  rows.forEach((r, i) => d.prepare('INSERT INTO steps (idx, step_type, status, step_payload) VALUES (?, ?, ?, ?)').run(i, r[0], r[1], r[2] ?? null))
  d.close()
}
const A = ${JSON.stringify(A)}, B = ${JSON.stringify(B)}, W1 = ${JSON.stringify(W1)}, H1 = ${JSON.stringify(H1)}
let held = null
readline.createInterface({ input: process.stdin }).on('line', (line) => {
  if (!line.trim()) return
  const m = JSON.parse(line)
  if (!m.method) return
  if (m.method === 'session/cancel') {
    if (held != null) { send({ jsonrpc: '2.0', id: held, result: { stopReason: 'cancelled' } }); held = null }
    return
  }
  if (m.method === 'initialize') return send({ jsonrpc: '2.0', id: m.id, result: { protocolVersion: 1, agentCapabilities: { loadSession: true } } })
  if (m.method === 'session/new') return send({ jsonrpc: '2.0', id: m.id, result: { sessionId: 'sess-nested-wf' } })
  if (m.method !== 'session/prompt') return m.id != null && send({ jsonrpc: '2.0', id: m.id, result: {} })
  const text = (m.params.prompt ?? []).map((p) => p.text ?? '').join('')
  if (text === 'nested-wf') {
    held = m.id
    writeDb('sess-nested-wf', [[14, 3], [132, 2, wfBlob('call_wf_outer', [['Outer', [[A, 'OuterAgent']]]])], [15, 3]])
    writeDb(A, [[14, 3], [132, 2, wfBlob('call_wf_inner', [['Inner', [[B, 'InnerAgent']]]])]])
    writeDb(B, [[14, 3], [132, 2]])
    update('sess-nested-wf', { sessionUpdate: 'tool_call', toolCallId: 'call_wf_outer', name: 'run_workflow', status: 'in_progress', title: 'Run run_workflow', rawInput: { Description: 'Outer WF' } })
    update('sess-nested-wf', { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'Started outer WF' } })
    setTimeout(() => {
      update('sess-nested-wf', { sessionUpdate: 'tool_call', toolCallId: B + ':cmd_b', name: 'run_command', status: 'pending', kind: 'execute', title: 'echo inner', rawInput: { CommandLine: 'echo inner' } })
      send({ jsonrpc: '2.0', id: 777, method: 'session/request_permission', params: { sessionId: 'sess-nested-wf', toolCall: { toolCallId: B + ':cmd_b', kind: 'execute', title: 'echo inner', rawInput: { CommandLine: 'echo inner' } }, options: [{ optionId: 'allow', kind: 'allow_once', name: 'Allow' }, { optionId: 'deny', kind: 'reject_once', name: 'Deny' }] } })
    }, 200)
  } else if (text === 'worker-helper') {
    writeDb(W1, [[14, 3], [132, 2]])
    writeDb(H1, [[14, 3], [132, 2]])
    update('sess-nested-wf', { sessionUpdate: 'tool_call', toolCallId: 'add_w1', name: 'swarm', status: 'completed', title: 'Run swarm', rawInput: { action: 'add', name: 'lead-worker', brief: 'lead' }, content: [{ type: 'content', content: { type: 'text', text: 'Added lead-worker (' + W1 + ')' } }] })
    // W1 relays swarm(add, helper-1) creating H1!
    update('sess-nested-wf', { sessionUpdate: 'tool_call', toolCallId: W1 + ':add_h1', name: 'swarm', status: 'completed', title: 'Run swarm', rawInput: { action: 'add', name: 'helper-1', brief: 'help' }, content: [{ type: 'content', content: { type: 'text', text: 'Added helper-1 (' + H1 + ')' } }] })
    send({ jsonrpc: '2.0', id: m.id, result: { stopReason: 'end_turn' } })
  }
})
`)
  const heldPerms = []
  const b = startBridge({
    adapter: antigravity,
    env: { PATH: process.env.PATH, HOME: tmp, CODE_DESKTOP_AGENT_BINARY: fakeBin, CODE_DESKTOP_BRIDGE_STATE: path.join(tmp, 'state') },
    onRequest: async (method, params, id) => {
      if (method.endsWith('/requestApproval')) return new Promise((resolve) => heldPerms.push({ id, params, resolve }))
      return {}
    },
  })
  try {
    await b.call('initialize', {})
    const { thread } = await b.call('thread/start', { cwd: tmp, codeDesktop: { permissionMode: 'ask' } })
    const r1 = await b.call('turn/start', { threadId: thread.id, input: [{ type: 'text', text: 'nested-wf', text_elements: [] }] })
    await waitFor(() => heldPerms.length === 1, 5000)
    await waitFor(() => b.notes.some((n) => n.m === 'turn/completed' && n.p.turn.id === r1.turn.id), 8000)

    assert.equal(b.notes.some((n) => n.m === 'thread/started' && n.p.thread?.id === B), false, 'nested workflow agent B must NOT spawn a phantom subagent thread')
    assert.equal(heldPerms[0].params.threadId, thread.id, 'nested workflow agent B approval binds to root thread, not phantom B')

    await b.call('codeDesktop/workflow/stop', { threadId: thread.id, runId: 'call-call_wf_outer' })
    await waitFor(() => b.notes.some((n) => n.m === 'serverRequest/resolved' && n.p.requestId === heldPerms[0].id), 5000)

    // Worker-spawned helper links to W1 with real label instead of escaping as unnamed root orphan.
    const r2 = await b.call('turn/start', { threadId: thread.id, input: [{ type: 'text', text: 'worker-helper', text_elements: [] }] })
    await waitFor(() => b.notes.some((n) => n.m === 'turn/completed' && n.p.turn.id === r2.turn.id))
    const h1Read = await b.call('thread/read', { threadId: H1 })
    assert.equal(h1Read.thread.parentThreadId, W1, 'helper H1 links under parent worker W1')
    assert.equal(h1Read.thread.agentNickname, 'helper-1', 'helper H1 keeps its swarm roster label')
  } finally {
    await b.close()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

// ---------------------------------------------------------------------------
// 16. AGY-ADV-09: stopWorkflow on foreground run_workflow inside an agentTurn sends session/cancel
// ---------------------------------------------------------------------------
test('AGY-ADV-09: codeDesktop/workflow/stop sends session/cancel for a foreground run_workflow running inside an agentTurn', async () => {
  const tmp = mkTmp('r4-adv09-')
  const convDir = path.join(tmp, '.gemini', 'antigravity-cli', 'conversations')
  fs.mkdirSync(convDir, { recursive: true })
  const cancelLog = path.join(tmp, 'cancel.log')
  const fakeBin = writeScript(tmp, 'agy', `
import fs from 'node:fs'
import readline from 'node:readline'
import { DatabaseSync } from 'node:sqlite'
const send = (o) => process.stdout.write(JSON.stringify(o) + '\\n')
const update = (sid, u) => send({ jsonrpc: '2.0', method: 'session/update', params: { sessionId: sid, update: u } })
const varint = (n) => { const out = []; do { let b = n % 128; n = Math.floor(n / 128); if (n) b |= 128; out.push(b) } while (n); return Buffer.from(out) }
const pb = (pairs) => Buffer.concat(pairs.map(([f, v]) => typeof v === 'number' ? Buffer.concat([varint(f * 8), varint(v)])
  : (() => { const body = Array.isArray(v) ? pb(v) : Buffer.from(v); return Buffer.concat([varint(f * 8 + 2), varint(body.length), body]) })()))
const callBlob = (id, name) => pb([[5, [[4, [[1, id], [2, name]]]]]])
const writeDb = (rows) => {
  const d = new DatabaseSync(${JSON.stringify(path.join(convDir, 'sess-agent-wf.db'))})
  d.exec('CREATE TABLE IF NOT EXISTS steps (idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, step_payload BLOB)')
  d.exec('DELETE FROM steps')
  rows.forEach((r, i) => d.prepare('INSERT INTO steps VALUES (?, ?, ?, ?)').run(i, r[0], r[1], r[2] ?? null))
  d.close()
}
readline.createInterface({ input: process.stdin }).on('line', (line) => {
  if (!line.trim()) return
  const m = JSON.parse(line)
  if (m.method === 'session/cancel') { fs.appendFileSync(${JSON.stringify(cancelLog)}, m.params.sessionId + '\\n'); return }
  if (m.method === 'initialize') return send({ jsonrpc: '2.0', id: m.id, result: { protocolVersion: 1, agentCapabilities: { loadSession: true } } })
  if (m.method === 'session/new') return send({ jsonrpc: '2.0', id: m.id, result: { sessionId: 'sess-agent-wf' } })
  if (m.method !== 'session/prompt') return m.id != null && send({ jsonrpc: '2.0', id: m.id, result: {} })
  writeDb([[14, 3, null], [132, 2, callBlob('cmd_bg', 'run_command')], [15, 3, null]])
  update('sess-agent-wf', { sessionUpdate: 'tool_call', toolCallId: 'cmd_bg', name: 'run_command', status: 'in_progress', kind: 'execute', title: 'sleep 30', rawInput: { CommandLine: 'sleep 30' } })
  update('sess-agent-wf', { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'Waiting.' } })
  setTimeout(() => {
    writeDb([[14, 3, null], [132, 3, callBlob('cmd_bg', 'run_command')], [15, 3, null], [132, 2, callBlob('wf_in_agent_turn', 'run_workflow')]])
    update('sess-agent-wf', { sessionUpdate: 'tool_call', toolCallId: 'wf_in_agent_turn', name: 'run_workflow', status: 'in_progress', title: 'Run run_workflow', rawInput: { Description: 'Wakeup WF' } })
  }, 2600)
})
`)
  const b = startBridge({
    adapter: antigravity,
    env: { PATH: process.env.PATH, HOME: tmp, CODE_DESKTOP_AGENT_BINARY: fakeBin, CODE_DESKTOP_BRIDGE_STATE: path.join(tmp, 'state') },
  })
  try {
    await b.call('initialize', {})
    const { thread } = await b.call('thread/start', { cwd: tmp })
    const r1 = await b.call('turn/start', { threadId: thread.id, input: [{ type: 'text', text: 'go', text_elements: [] }] })
    await waitFor(() => b.notes.some((n) => n.m === 'turn/completed' && n.p.turn.id === r1.turn.id), 8000)
    await waitFor(() => b.notes.some((n) => n.p?.item?.workflowRun?.callId === 'wf_in_agent_turn' && n.p.item.workflowRun.status === 'running'), 8000)

    const stopRes = await b.call('codeDesktop/workflow/stop', { threadId: thread.id, runId: 'call-wf_in_agent_turn' })
    assert.deepEqual(stopRes, { status: 'stopping', scope: 'turn' })
    await waitFor(() => fs.existsSync(cancelLog) && fs.readFileSync(cancelLog, 'utf8').includes(thread.id), 5000)
  } finally {
    await b.close()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})
