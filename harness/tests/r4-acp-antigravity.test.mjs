import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { PassThrough } from 'node:stream'
import { DatabaseSync } from 'node:sqlite'

import antigravity, {
  antigravityAgentFacts,
  antigravityBackgroundState,
  antigravityErrorInfo,
  antigravitySubagentState,
  antigravityWorkflowFromProgress,
  antigravityWorkflowRun,
  normalizeAntigravityReplayedTurns,
  readAntigravitySessionUsage,
  readAntigravityWorkflows,
} from '../packages/acp-bridge/src/agents/antigravity.js'
import { serve } from '../packages/acp-bridge/src/server.js'
import { LineTransport } from '../packages/acp-bridge/src/transport.js'
import { emptyState, reduce } from '../../app/src/state.js'
import { workflowAgentState } from '../../app/src/workflow-progress-model.mjs'
import { describeTurnError } from '../../app/src/turn-error-model.mjs'

const mkTmp = (prefix) => fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), prefix)))
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const waitFor = async (fn, ms = 10_000, step = 25) => {
  const end = Date.now() + ms
  while (!fn()) {
    if (Date.now() > end) throw new Error('waitFor timed out')
    await sleep(step)
  }
}

const varint = (n) => {
  const out = []
  let v = n
  do {
    let b = v % 128
    v = Math.floor(v / 128)
    if (v) b |= 128
    out.push(b)
  } while (v)
  return Buffer.from(out)
}
const pb = (pairs) => Buffer.concat(pairs.map(([field, val]) => (
  typeof val === 'number'
    ? Buffer.concat([varint(field * 8), varint(val)])
    : (() => {
        const body = Array.isArray(val) ? pb(val) : Buffer.from(val)
        return Buffer.concat([varint(field * 8 + 2), varint(body.length), body])
      })()
)))

const callBlob = (id, name) => pb([[5, [[4, [[1, id], [2, name]]]]]])
const workflowPayload = (callId, phases) => pb([
  [5, [[4, [[1, callId], [2, 'run_workflow']]]]],
  [140, [[2, [[3, [
    [5, 'Ran'],
    ...phases.flatMap(({ title, agents }) => [
      ...(title ? [[10, [[1, `### ${title}`]]]] : []),
      [10, agents.map((a) => [4, [[1, a.id], [2, a.label], [3, 'self']]])],
    ]),
  ]]]]]],
])
const usageBlob = (uncached, output, cached = 0, reasoning = 0, tsSec = Math.floor(Date.now() / 1000)) => pb([
  [1, [[1, tsSec]]],
  [8, [[1, tsSec + 1]]],
  [9, [
    [1, 1532],
    [2, uncached],
    [3, output],
    ...(cached ? [[5, cached]] : []),
    ...(reasoning ? [[9, reasoning]] : []),
  ]],
])
const genMetadataBlob = (systemChars, toolChars = 0, model = 'gemini-4-hydrogen-low') => pb([
  [1, [
    ...(systemChars > 0 ? [[16, [[1, 'system'], [2, 'x'.repeat(systemChars)]]]] : []),
    ...(toolChars > 0 ? [[8, [[1, 'read_file'], [2, 'y'.repeat(toolChars)], [3, '{}']]]] : []),
  ]],
  [3, [[28, model]]],
])
const checkpointPayload = (summaryText, retainedText = '') => pb([
  [30, [
    ...(summaryText ? [[5, summaryText]] : []),
    ...(retainedText ? [[30, retainedText]] : []),
  ]],
])

// ---------------------------------------------------------------------------
// REAL-DATA-01: run_workflow status=7 (ERROR) / status=4 (INVALID) + error_details
// ---------------------------------------------------------------------------

test('REAL-DATA-01: readAntigravityWorkflows parses error_details and antigravityWorkflowFromProgress settles status=7/4 to failed', async () => {
  // Allow antigravity.js module-init dynamic import('node:sqlite') microtask to settle.
  await sleep(10)
  const tmp = mkTmp('r4-real-data-01-')
  const convDir = path.join(tmp, '.gemini', 'antigravity-cli', 'conversations')
  fs.mkdirSync(convDir, { recursive: true })
  const env = { HOME: tmp }
  const agentA = '453ed964-d6f7-47eb-b9fa-9d11368d3c9d'
  const agentB = '564ed964-d6f7-47eb-b9fa-9d11368d3c9e'

  try {
    const db = new DatabaseSync(path.join(convDir, 'sess-wf-err.db'))
    db.exec('CREATE TABLE steps (idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, error_details BLOB, step_payload BLOB)')
    const errMsg = 'workflow execution failed (line 168): WorkflowError: failed to run agent "453ed964-d6f7-47eb-b9fa-9d11368d3c9d"'
    const errProto = pb([[2, errMsg], [3, errMsg]])
    db.prepare('INSERT INTO steps VALUES (0, 132, 7, ?, ?), (1, 132, 4, ?, ?)').run(
      errProto,
      workflowPayload('wf_err', [{ title: 'Audit', agents: [{ id: agentA, label: 'Auditor A' }, { id: agentB, label: 'Auditor B' }] }]),
      Buffer.from('invalid arguments: missing Script'),
      workflowPayload('wf_inv', []),
    )
    db.close()

    const map = readAntigravityWorkflows(env, 'sess-wf-err')
    assert.equal(map.get('wf_err')?.status, 7)
    assert.equal(map.get('wf_err')?.error, errMsg)
    assert.equal(map.get('wf_inv')?.status, 4)
    assert.equal(map.get('wf_inv')?.error, 'invalid arguments: missing Script')

    const baseRun = {
      ...antigravityWorkflowRun({ toolCallId: 'wf_err', _meta: { toolName: 'run_workflow' }, rawInput: { Description: 'Audit' } }, null, { time: 1000 }),
      background: true,
      workflowProgress: [
        { type: 'workflow_phase', index: 0, title: 'Audit' },
        { type: 'workflow_agent', index: 1, id: agentA, label: 'Auditor A', state: 'progress', activeTools: 1, startedAt: 1200 },
        { type: 'workflow_agent', index: 2, id: agentB, label: 'Auditor B', state: 'start', startedAt: 1500 },
      ],
    }

    const failed = antigravityWorkflowFromProgress(baseRun, map.get('wf_err'), () => null, { time: 5000 })
    assert.equal(failed.status, 'failed')
    assert.equal(failed.completedAt, 5000)
    assert.equal(failed.durationMs, 4000)
    assert.equal(failed.summary, errMsg)
    assert.equal(failed.runId, 'wf_err')
    const agents = failed.workflowProgress.filter((p) => p.type === 'workflow_agent')
    assert.deepEqual(agents.map((a) => a.state), ['error', 'error'])
    assert.equal(agents[0].durationMs, 3800)
    assert.equal(agents[0].activeTools, undefined)
    assert.equal(agents[1].durationMs, 3500)

    const invRun = antigravityWorkflowRun({ toolCallId: 'wf_inv', _meta: { toolName: 'run_workflow' }, rawInput: { Description: 'Invalid' } }, null, { time: 2000 })
    const failedInv = antigravityWorkflowFromProgress(invRun, map.get('wf_inv'), null, { time: 3000 })
    assert.equal(failedInv.status, 'failed')
    assert.equal(failedInv.summary, 'invalid arguments: missing Script')
    assert.equal(failedInv.completedAt, 3000)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

// ---------------------------------------------------------------------------
// REAL-DATA-02: (step_type=15, status=7/4) never misclassified as 'completed'
// ---------------------------------------------------------------------------

test('REAL-DATA-02: subagentStateFromDb keeps fresh (15, 7)/(15, 4) running for retry and settles quiet/settled to errored', () => {
  const tmp = mkTmp('r4-real-data-02-')
  const convDir = path.join(tmp, '.gemini', 'antigravity-cli', 'conversations')
  fs.mkdirSync(convDir, { recursive: true })
  const env = { HOME: tmp }

  const makeDb = (id, stepType, status) => {
    const file = path.join(convDir, `${id}.db`)
    const db = new DatabaseSync(file)
    db.exec('CREATE TABLE steps (idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, error_details BLOB)')
    db.prepare('INSERT INTO steps VALUES (10, ?, ?, ?)').run(stepType, status, pb([[2, 'stream reading error: unexpected EOF']]))
    db.close()
    return file
  }

  try {
    makeDb('eof-15-7', 15, 7)
    makeDb('inv-15-4', 15, 4)
    makeDb('tool-132-7', 132, 7)
    makeDb('done-15-3', 15, 3)

    const now = Date.now()
    // Fresh: waiting for agy auto-retry (step 17) or tool error feedback -> 'running'.
    assert.equal(antigravitySubagentState(env, 'eof-15-7', { now }), 'running')
    assert.equal(antigravitySubagentState(env, 'inv-15-4', { now }), 'running')
    assert.equal(antigravitySubagentState(env, 'tool-132-7', { now }), 'running')
    assert.equal(antigravitySubagentState(env, 'done-15-3', { now }), 'completed')

    // Settled or past quiet window: (15, 7) and (15, 4) must be 'errored', NEVER 'completed'.
    assert.equal(antigravitySubagentState(env, 'eof-15-7', { now, settled: true }), 'errored')
    assert.equal(antigravitySubagentState(env, 'inv-15-4', { now, settled: true }), 'errored')
    assert.equal(antigravitySubagentState(env, 'eof-15-7', { now: now + 300_000 }), 'errored')
    assert.equal(antigravitySubagentState(env, 'eof-15-7', { now: now + 70_000, staleMs: 60_000 }), 'errored')

    assert.equal(antigravityAgentFacts(env, 'eof-15-7', { now })?.state, 'running')
    assert.equal(antigravityAgentFacts(env, 'eof-15-7', { now, settled: true })?.state, 'errored')
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

// ---------------------------------------------------------------------------
// REAL-DATA-03: retriableErrorStep recognizes f24.f4=1 / Model produced invalid output. and rejects f24.f5=1
// ---------------------------------------------------------------------------

test('REAL-DATA-03: retriableErrorStep treats Model produced invalid output (f24.f4=1) as retriable and f24.f5=1 as terminal', () => {
  const tmp = mkTmp('r4-real-data-03-')
  const convDir = path.join(tmp, '.gemini', 'antigravity-cli', 'conversations')
  fs.mkdirSync(convDir, { recursive: true })
  const env = { HOME: tmp }

  const makeStep17 = (id, f24Pairs) => {
    const db = new DatabaseSync(path.join(convDir, `${id}.db`))
    db.exec('CREATE TABLE steps (idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, step_payload BLOB)')
    db.prepare('INSERT INTO steps VALUES (283, 17, 3, ?)').run(pb([[24, f24Pairs]]))
    db.close()
  }

  try {
    makeStep17('retry-invalid-out', [
      [3, [[1, 'Model produced invalid output.'], [2, 'model output error: model output must contain either output text or tool calls']]],
      [4, 1],
    ])
    makeStep17('retry-api', [
      [3, [[2, 'API error (attempt 2): request failed: EOF']]],
    ])
    makeStep17('terminal-f5', [
      [3, [[1, 'Agent execution terminated due to error.'], [2, 'API error (attempt 5): NOT_FOUND (code 404)']]],
      [5, 1],
    ])

    const now = Date.now()
    assert.equal(antigravitySubagentState(env, 'retry-invalid-out', { now }), 'running')
    assert.equal(antigravitySubagentState(env, 'retry-invalid-out', { now, settled: true }), 'errored')
    assert.equal(antigravitySubagentState(env, 'retry-invalid-out', { now: now + 300_000 }), 'errored')
    assert.equal(antigravitySubagentState(env, 'retry-api', { now }), 'running')
    assert.equal(antigravitySubagentState(env, 'terminal-f5', { now }), 'errored')
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

// ---------------------------------------------------------------------------
// REAL-DATA-04: auto-compaction step_type=23 never pollutes liveTurnUsage().contextUsed
// ---------------------------------------------------------------------------

test('REAL-DATA-04: liveTurnUsage suppresses inflated contextUsed on auto-compaction step_type=23 while keeping cumulative usage', () => {
  const tmp = mkTmp('r4-real-data-04-')
  const convDir = path.join(tmp, '.gemini', 'antigravity-cli', 'conversations')
  fs.mkdirSync(convDir, { recursive: true })
  const ctx = { env: { HOME: tmp } }
  const dbPath = path.join(convDir, 'sess-autock.db')

  try {
    const db = new DatabaseSync(dbPath)
    db.exec('CREATE TABLE steps (idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, metadata BLOB); CREATE TABLE gen_metadata (idx INTEGER PRIMARY KEY, data BLOB);')
    db.prepare('INSERT INTO steps VALUES (1, 15, 3, ?), (2, 23, 3, ?)').run(
      usageBlob(80_000, 10_000, 390_000),      // 480,000
      usageBlob(31_920, 13_989, 1_512_390),    // 1,558,299 (> 1M context window!)
    )
    db.close()

    const session = readAntigravitySessionUsage(ctx.env, 'sess-autock')
    assert.deepEqual(session.entries.map((e) => e.stepType), [15, 23])

    const thread = { id: 'sess-autock', agyCompactionUsageSeen: false, liveUsage: { contextUsed: 480_000 } }
    const live = antigravity.liveTurnUsage(ctx, thread)
    assert.equal(live.contextUsed, null, 'step_type=23 must not report 1,558,299 as contextUsed')
    assert.equal(thread.liveUsage.contextUsed, null, 'stale liveUsage.contextUsed is cleared on checkpoint')
    // Cumulative billing still counts both steps.
    assert.equal(live.usage.inputTokens, 470_000 + 1_544_310)
    assert.equal(live.usage.outputTokens, 10_000 + 13_989)

    // Once a post-compaction model step arrives (idx=3), liveTurnUsage resumes reporting exact contextUsed.
    const db2 = new DatabaseSync(dbPath)
    db2.prepare('INSERT INTO steps VALUES (3, 15, 3, ?)').run(usageBlob(8_921, 1_000, 29_000))
    db2.close()
    const liveAfter = antigravity.liveTurnUsage(ctx, thread)
    assert.equal(liveAfter.contextUsed, 38_921)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

// ---------------------------------------------------------------------------
// REAL-AGY-01: real agy /compact inflated usage_update dropped, contextUsage estimates post-compact,
//              state.js records postTokens, and hot restart preserves preTokens/postTokens
// ---------------------------------------------------------------------------

test('REAL-AGY-01 (unit): contextUsage estimates post-compact tokens from gen_metadata + step 23 and clamps tiny sessions below preTokens', () => {
  const tmp = mkTmp('r4-real-agy-01-unit-')
  const convDir = path.join(tmp, '.gemini', 'antigravity-cli', 'conversations')
  fs.mkdirSync(convDir, { recursive: true })
  const ctx = { env: { HOME: tmp } }

  try {
    // Large 500k session (real agy pattern: bdSum = 20000 + ceil((9+17112+2)/4) = 24,281, step23 out=6603 reason=259 -> 30,625 vs pre 514.7k).
    let db = new DatabaseSync(path.join(convDir, 'sess-500k.db'))
    db.exec('CREATE TABLE steps (idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, metadata BLOB, step_payload BLOB); CREATE TABLE gen_metadata (idx INTEGER PRIMARY KEY, data BLOB);')
    db.prepare('INSERT INTO gen_metadata VALUES (0, ?)').run(genMetadataBlob(80_000, 17_112)) // 20,000 + ceil(17,123/4) = 24,281 tokens
    db.prepare('INSERT INTO steps VALUES (1, 15, 3, ?, NULL), (2, 23, 3, ?, ?)').run(
      usageBlob(14_736, 1_000, 499_000),              // pre = 514,736
      usageBlob(15_699, 6_603, 500_000, 259),         // ck in+out = 522,302
      checkpointPayload('<summary>compact</summary>'),
    )
    db.close()

    const expected500k = 24_281 + (6_603 - 259)
    const est500k = antigravity.contextUsage(ctx, 'sess-500k')
    assert.ok(est500k, 'estimates post-compact context when gen_metadata/payload exist')
    assert.equal(est500k.used, expected500k)
    assert.ok(est500k.used < 514_736)

    // Tiny 1-turn session (c12c3db3 pattern: pre=15,339, bdSum=15,113, ckOut=832 reason=33 -> raw est 15,912 > pre -> clamped < 15,339).
    db = new DatabaseSync(path.join(convDir, 'sess-tiny.db'))
    db.exec('CREATE TABLE steps (idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, metadata BLOB, step_payload BLOB); CREATE TABLE gen_metadata (idx INTEGER PRIMARY KEY, data BLOB);')
    db.prepare('INSERT INTO gen_metadata VALUES (0, ?)').run(genMetadataBlob(60_452)) // 15,113 tokens
    db.prepare('INSERT INTO steps VALUES (1, 15, 3, ?, NULL), (2, 23, 3, ?, ?)').run(
      usageBlob(328, 11, 15_000),        // pre = 15,339
      usageBlob(2_779, 832, 14_098, 33), // ck in+out = 17,709
      checkpointPayload('<summary>tiny</summary>'),
    )
    db.close()

    const estTiny = antigravity.contextUsage(ctx, 'sess-tiny')
    assert.ok(estTiny)
    assert.ok(estTiny.used > 0 && estTiny.used < 15_339, `expected clamped used < 15339, got ${estTiny.used}`)

    // filterUpdate drops inflated usage_update during compaction.
    const dropRes = antigravity.filterUpdate(
      { sessionUpdate: 'usage_update', used: 522_302, size: 1_048_576 },
      { id: 'sess-500k', compaction: { itemId: 'c1' }, agyEnv: ctx.env, agyPreCompactUsed: 514_736 },
    )
    assert.deepEqual(dropRes, { drop: true })

    // filterUpdate rewrites inflated usage_update during session/load replay to postUsed.
    const replayRes = antigravity.filterUpdate(
      { sessionUpdate: 'usage_update', used: 522_302, size: 1_048_576 },
      { id: 'sess-500k', agyEnv: ctx.env },
      { replay: true },
    )
    assert.equal(replayRes.update?.used, expected500k)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('REAL-AGY-01 (e2e serve + state.js + hot restart): inflated /compact usage_update dropped, postTokens computed & persisted across restart', async () => {
  const tmp = mkTmp('r4-real-agy-01-e2e-')
  const convDir = path.join(tmp, '.gemini', 'antigravity-cli', 'conversations')
  const stateDir = path.join(tmp, 'state')
  fs.mkdirSync(convDir, { recursive: true })
  const sid = 'sess-compact-real'
  const dbPath = path.join(convDir, `${sid}.db`)

  const fakeBin = path.join(tmp, 'agy')
  fs.writeFileSync(fakeBin, `#!/usr/bin/env node
import readline from 'node:readline'
import { DatabaseSync } from 'node:sqlite'
const send = (o) => process.stdout.write(JSON.stringify(o) + '\\n')
const SID = ${JSON.stringify(sid)}
const DB = ${JSON.stringify(dbPath)}
const varint = (n) => { const out = []; do { let b = n % 128; n = Math.floor(n / 128); if (n) b |= 128; out.push(b) } while (n); return Buffer.from(out) }
const pb = (pairs) => Buffer.concat(pairs.map(([f, v]) => typeof v === 'number' ? Buffer.concat([varint(f * 8), varint(v)])
  : (() => { const body = Array.isArray(v) ? pb(v) : Buffer.from(v); return Buffer.concat([varint(f * 8 + 2), varint(body.length), body]) })()))
const usageBlob = (u, o, c = 0, r = 0) => pb([[1, [[1, Math.floor(Date.now() / 1000)]]], [8, [[1, Math.floor(Date.now() / 1000) + 1]]], [9, [[2, u], [3, o], ...(c ? [[5, c]] : []), ...(r ? [[9, r]] : [])]]])
const genBlob = pb([[1, [[16, [[1, 'system'], [2, 'x'.repeat(97112)]]]]], [3, [[28, 'gemini-4-hydrogen-low']]]])
readline.createInterface({ input: process.stdin }).on('line', (line) => {
  if (!line.trim()) return
  const m = JSON.parse(line)
  if (m.method === 'initialize') return send({ jsonrpc: '2.0', id: m.id, result: { protocolVersion: 1, agentCapabilities: { loadSession: true }, authMethods: [] } })
  if (m.method === 'session/new') return send({ jsonrpc: '2.0', id: m.id, result: { sessionId: SID } })
  if (m.method === 'session/load') {
    // Real agy 1.5.22 emits inflated step-23 summary usage_update on session/load too!
    send({ jsonrpc: '2.0', method: 'session/update', params: { sessionId: SID, update: { sessionUpdate: 'usage_update', used: 522302, size: 1048576 } } })
    return send({ jsonrpc: '2.0', id: m.id, result: {} })
  }
  if (m.method === 'session/prompt') {
    const text = (m.params?.prompt ?? []).map((p) => p.text ?? '').join('')
    const d = new DatabaseSync(DB)
    d.exec('CREATE TABLE IF NOT EXISTS steps (idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, metadata BLOB, step_payload BLOB); CREATE TABLE IF NOT EXISTS gen_metadata (idx INTEGER PRIMARY KEY, data BLOB);')
    if (text.startsWith('/compact')) {
      d.prepare('INSERT OR REPLACE INTO steps VALUES (2, 14, 3, NULL, NULL), (3, 23, 3, ?, ?)').run(
        usageBlob(15699, 6603, 500000, 259),
        pb([[30, [[5, '<summary>Compacted summary</summary>']]]]),
      )
      d.close()
      // Exact real agy 1.5.22 behavior: emits step 23 summary call's in+out = 522,302 (> preTokens 514,736)!
      send({ jsonrpc: '2.0', method: 'session/update', params: { sessionId: SID, update: { sessionUpdate: 'usage_update', used: 522302, size: 1048576 } } })
      return send({ jsonrpc: '2.0', id: m.id, result: { stopReason: 'end_turn' } })
    }
    d.prepare('INSERT OR REPLACE INTO gen_metadata VALUES (0, ?)').run(genBlob)
    d.prepare('INSERT OR REPLACE INTO steps VALUES (0, 14, 3, NULL, NULL), (1, 15, 3, ?, NULL)').run(usageBlob(14736, 1000, 499000))
    d.close()
    send({ jsonrpc: '2.0', method: 'session/update', params: { sessionId: SID, update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'Phase 1 done.' } } } })
    send({ jsonrpc: '2.0', method: 'session/update', params: { sessionId: SID, update: { sessionUpdate: 'usage_update', used: 514736, size: 1048576 } } })
    return send({ jsonrpc: '2.0', id: m.id, result: { stopReason: 'end_turn' } })
  }
  if (m.id != null) send({ jsonrpc: '2.0', id: m.id, result: {} })
})
`, { mode: 0o755 })

  const env = { PATH: process.env.PATH, HOME: tmp, CODE_DESKTOP_AGENT_BINARY: fakeBin, CODE_DESKTOP_AGENT_VERSION: '1.5.22', CODE_DESKTOP_BRIDGE_STATE: stateDir }
  const startServer = () => {
    const toServer = new PassThrough(), toClient = new PassThrough(), notes = []
    let uiState = emptyState
    const server = serve({ input: toServer, output: toClient, adapter: antigravity, log: () => {}, env })
    const client = new LineTransport(toClient, toServer, {
      onRequest: async () => ({}),
      onNotification: (m, p) => {
        notes.push({ m, p })
        uiState = reduce(uiState, { event: { method: m, params: p } })
      },
      log: () => {},
    })
    client.start()
    return { server, client, notes, getState: () => uiState }
  }

  let b1 = startServer()
  let b2 = null
  try {
    await b1.client.call('initialize', {}, 30000)
    const { thread } = await b1.client.call('thread/start', { cwd: tmp }, 30000)

    // Phase 1: normal turn establishing preTokens = 514,736.
    const { turn: t1 } = await b1.client.call('turn/start', { threadId: thread.id, input: [{ type: 'text', text: 'hello', text_elements: [] }] }, 30000)
    await waitFor(() => b1.notes.some((n) => n.m === 'turn/completed' && n.p.turn.id === t1.id))
    await waitFor(() => b1.getState().usage[thread.id]?.last?.totalTokens === 514736)

    // Phase 2: /compact emits inflated 522,302 -> must be dropped and replaced by ~30,622!
    const mark = b1.notes.length
    await b1.client.call('thread/compact/start', { threadId: thread.id }, 30000)
    await waitFor(() => b1.notes.slice(mark).some((n) => n.m === 'turn/completed' && n.p.threadId === thread.id))
    await waitFor(() => b1.getState().usage[thread.id]?.last?.totalTokens === 30622)

    const emittedAfterCompact = b1.notes.slice(mark).filter((n) => n.m === 'thread/tokenUsage/updated').map((n) => n.p.tokenUsage?.last?.totalTokens)
    assert.equal(emittedAfterCompact.includes(522302), false, `must never emit inflated 522302 (${JSON.stringify(emittedAfterCompact)})`)
    assert.equal(emittedAfterCompact.at(-1), 30622)

    const liveCompactItem = (b1.getState().items[thread.id] ?? []).find((i) => i.type === 'contextCompaction')
    assert.ok(liveCompactItem)
    assert.equal(liveCompactItem.preTokens, 514736)
    assert.equal(liveCompactItem.postTokens, 30622)

    // Phase 3a: hot restart with same stateDir -> preTokens & postTokens survive in history and contextUsed stays 30,622!
    await b1.server.shutdown()
    b1 = null
    b2 = startServer()
    await b2.client.call('initialize', {}, 30000)
    const resumed = await b2.client.call('thread/resume', { threadId: sid }, 30000)
    const savedCompact = resumed.thread.turns.flatMap((t) => t.items).find((i) => i.type === 'contextCompaction')
    assert.ok(savedCompact, 'contextCompaction item exists after hot restart')
    assert.equal(savedCompact.preTokens, 514736)
    assert.equal(savedCompact.postTokens, 30622)
    await sleep(250)
    assert.notEqual(b2.getState().usage[sid]?.last?.totalTokens, 522302)
  } finally {
    if (b1) await b1.server.shutdown()
    if (b2) await b2.server.shutdown()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

// ---------------------------------------------------------------------------
// REAL-AGY-04: cold thread/resume (replayHistory) converts /compact userMessage into contextCompaction
// ---------------------------------------------------------------------------

test('REAL-AGY-04 (unit + e2e cold thread/resume): replayed /compact turn becomes contextCompaction card with DB pre/post tokens', async () => {
  const tmp = mkTmp('r4-real-agy-04-')
  const convDir = path.join(tmp, '.gemini', 'antigravity-cli', 'conversations')
  const stateDir = path.join(tmp, 'cold-state')
  fs.mkdirSync(convDir, { recursive: true })
  const sid = 'sess-cold-compact'
  const dbPath = path.join(convDir, `${sid}.db`)

  // Unit check without DB (pure replay turns).
  const turnsNoDb = [
    { id: 't1', status: 'completed', items: [{ type: 'userMessage', content: [{ type: 'text', text: 'hi' }] }, { type: 'agentMessage', text: 'hello' }] },
    { id: 't2', status: 'completed', items: [{ type: 'userMessage', content: [{ type: 'text', text: '/compact keep errors' }] }] },
  ]
  normalizeAntigravityReplayedTurns(turnsNoDb)
  assert.equal(turnsNoDb[0].items[0].type, 'userMessage')
  assert.equal(turnsNoDb[1].items.length, 1)
  assert.equal(turnsNoDb[1].items[0].type, 'contextCompaction')

  // Prepare DB with Turn 1 + manual /compact checkpoint (step 2 user + step 3 checkpoint).
  const db = new DatabaseSync(dbPath)
  db.exec('CREATE TABLE steps (idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, metadata BLOB, step_payload BLOB); CREATE TABLE gen_metadata (idx INTEGER PRIMARY KEY, data BLOB);')
  db.prepare('INSERT INTO gen_metadata VALUES (0, ?)').run(genMetadataBlob(97_112)) // 24,278 tokens
  db.prepare('INSERT INTO steps VALUES (0, 14, 3, NULL, NULL), (1, 15, 3, ?, NULL), (2, 14, 3, NULL, NULL), (3, 23, 3, ?, ?)').run(
    usageBlob(14_736, 1_000, 499_000),      // pre = 514,736
    usageBlob(15_699, 6_603, 500_000, 259), // ck = 522,302 -> post est = 30,622
    checkpointPayload('<summary>ok</summary>'),
  )
  db.close()

  const fakeBin = path.join(tmp, 'agy')
  fs.writeFileSync(fakeBin, `#!/usr/bin/env node
import readline from 'node:readline'
const send = (o) => process.stdout.write(JSON.stringify(o) + '\\n')
const SID = ${JSON.stringify(sid)}
const CWD = ${JSON.stringify(tmp)}
readline.createInterface({ input: process.stdin }).on('line', (line) => {
  if (!line.trim()) return
  const m = JSON.parse(line)
  if (m.method === 'initialize') return send({ jsonrpc: '2.0', id: m.id, result: { protocolVersion: 1, agentCapabilities: { loadSession: true, sessionCapabilities: { list: {} } }, authMethods: [] } })
  if (m.method === 'session/list') return send({ jsonrpc: '2.0', id: m.id, result: { sessions: [{ sessionId: SID, cwd: CWD, title: 'Cold Compact', updatedAt: new Date().toISOString() }] } })
  if (m.method === 'session/load') {
    send({ jsonrpc: '2.0', method: 'session/update', params: { sessionId: SID, update: { sessionUpdate: 'user_message_chunk', content: { type: 'text', text: 'hello' } } } })
    send({ jsonrpc: '2.0', method: 'session/update', params: { sessionId: SID, update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'hi there' } } } })
    // Real agy 1.5.22 only replays /compact as user_message_chunk with no checkpoint event.
    send({ jsonrpc: '2.0', method: 'session/update', params: { sessionId: SID, update: { sessionUpdate: 'user_message_chunk', content: { type: 'text', text: '/compact' } } } })
    send({ jsonrpc: '2.0', method: 'session/update', params: { sessionId: SID, update: { sessionUpdate: 'usage_update', used: 522302, size: 1048576 } } })
    return send({ jsonrpc: '2.0', id: m.id, result: {} })
  }
  if (m.id != null) send({ jsonrpc: '2.0', id: m.id, result: {} })
})
`, { mode: 0o755 })

  const toServer = new PassThrough(), toClient = new PassThrough()
  const server = serve({
    input: toServer, output: toClient, adapter: antigravity, log: () => {},
    env: { PATH: process.env.PATH, HOME: tmp, CODE_DESKTOP_AGENT_BINARY: fakeBin, CODE_DESKTOP_AGENT_VERSION: '1.5.22', CODE_DESKTOP_BRIDGE_STATE: stateDir },
  })
  const client = new LineTransport(toClient, toServer, { onRequest: async () => ({}), onNotification: () => {}, log: () => {} })
  client.start()

  try {
    await client.call('initialize', {}, 30000)
    const resumed = await client.call('thread/resume', { threadId: sid }, 30000)
    assert.equal(resumed.thread.turns.length, 2)
    assert.equal(resumed.thread.turns[0].items[0].type, 'userMessage')
    assert.equal(resumed.thread.turns[1].items.length, 1)
    assert.equal(resumed.thread.turns[1].items[0].type, 'contextCompaction')
    assert.equal(resumed.thread.turns[1].items[0].preTokens, 514736)
    assert.equal(resumed.thread.turns[1].items[0].postTokens, 30622)
  } finally {
    await server.shutdown()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

// ---------------------------------------------------------------------------
// R4-WFP-02: activeTools prevents long-running tool false 'stalled' & runId clears 'Starting workflow'
// ---------------------------------------------------------------------------

test('R4-WFP-02: antigravityAgentFacts reports activeTools and antigravityWorkflowFromProgress populates activeTools + runId', () => {
  const tmp = mkTmp('r4-wfp-02-')
  const convDir = path.join(tmp, '.gemini', 'antigravity-cli', 'conversations')
  fs.mkdirSync(convDir, { recursive: true })
  const env = { HOME: tmp }
  const agentId = 'aaaaaaaa-1111-4111-8111-111111111111'
  const agentDb = path.join(convDir, `${agentId}.db`)

  try {
    const now = Date.now()
    const staleMtimeSec = (now - 120_000) / 1000
    const db = new DatabaseSync(agentDb)
    db.exec('CREATE TABLE steps (idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, step_payload BLOB)')
    db.prepare('INSERT INTO steps VALUES (1, 132, 2, ?)').run(callBlob('long_cmd', 'run_command'))
    db.close()
    fs.utimesSync(agentDb, staleMtimeSec, staleMtimeSec)

    const facts = antigravityAgentFacts(env, agentId, { now, workflow: true })
    assert.equal(facts.state, 'running')
    assert.equal(facts.toolCalls, 1)
    assert.equal(facts.activeTools, 1)

    const initial = antigravityWorkflowRun({ toolCallId: 'wf_long', _meta: { toolName: 'run_workflow' }, rawInput: { Description: 'Build' } }, null, { time: now - 130_000 })
    assert.equal(initial.runId, null, 'brand new run before any progress starts without runId')

    const updated = antigravityWorkflowFromProgress(
      initial,
      { status: 2, groups: [{ title: 'Compile', agents: [{ id: agentId, label: 'Builder' }] }] },
      (id) => (id === agentId ? facts : null),
      { time: now },
    )
    assert.equal(updated.runId, 'wf_long', 'runId set once workflow progress arrives (clears Starting workflow)')
    const agent = updated.workflowProgress.find((p) => p.type === 'workflow_agent' && p.id === agentId)
    assert.equal(agent.activeTools, 1)
    assert.equal(workflowAgentState(agent, now), 'running', 'agent executing a 120s tool must NOT be marked stalled')

    // Once the tool completes (activeTools=0) with 120s stale mtime and no finish call, stalled detection works normally.
    const db2 = new DatabaseSync(agentDb)
    db2.prepare('UPDATE steps SET status = 3 WHERE idx = 1').run()
    db2.close()
    fs.utimesSync(agentDb, staleMtimeSec, staleMtimeSec)
    const factsIdle = antigravityAgentFacts(env, agentId, { now, workflow: true })
    assert.equal(factsIdle.activeTools, 0)
    const updatedIdle = antigravityWorkflowFromProgress(
      updated,
      { status: 2, groups: [{ title: 'Compile', agents: [{ id: agentId, label: 'Builder' }] }] },
      (id) => (id === agentId ? factsIdle : null),
      { time: now },
    )
    const idleAgent = updatedIdle.workflowProgress.find((p) => p.type === 'workflow_agent' && p.id === agentId)
    assert.equal(idleAgent.activeTools, 0)
    assert.equal(workflowAgentState(idleAgent, now), 'stalled')
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

// ---------------------------------------------------------------------------
// R4-ERR-02: antigravity.errorInfo / authHint / stopReasons + /auth/i false-positive defense
// ---------------------------------------------------------------------------

test('R4-ERR-02: antigravityErrorInfo & authHint accurately classify errors and prevent server.js /auth/i misrouting', async () => {
  assert.equal(typeof antigravity.errorInfo, 'function')
  assert.equal(typeof antigravity.authHint, 'function')
  assert.ok(antigravity.stopReasons)

  const cases = [
    ['OAuth quota exceeded: RESOURCE_EXHAUSTED', 'usageLimitExceeded', 'rate_limit', { retryHelps: true }],
    ['API key not valid. Please pass a valid API key.', 'unauthorized', 'auth', { retryHelps: false }],
    ['503 UNAVAILABLE: The model is overloaded.', 'serverOverloaded', 'overloaded', { modelSwitchHelps: true, retryHelps: true }],
    ['429 Too Many Requests: Rate limit exceeded.', 'rateLimitExceeded', 'server_rate_limit', { retryHelps: true }],
    ['403 PERMISSION_DENIED: Caller does not have permission.', { httpConnectionFailed: { httpStatusCode: 403 } }, 'permission', { retryHelps: false }],
    ['500 INTERNAL: Internal error encountered.', 'internalServerError', 'server_error', { retryHelps: true }],
    ['Input token count exceeds the maximum context window limit.', 'contextWindowExceeded', 'context_length', { compactHelps: true, retryHelps: false }],
    ['stream reading error: unexpected EOF', { responseStreamDisconnected: { httpStatusCode: null } }, 'network', { retryHelps: true }],
    ['Cannot read src/auth.ts: ENOENT', 'other', 'unknown', { retryHelps: true }],
  ]

  for (const [msg, expectedInfo, expectedCat, flags] of cases) {
    const info = antigravityErrorInfo(msg)
    assert.deepEqual(info?.codexErrorInfo, expectedInfo, `errorInfo for "${msg}"`)
    const described = describeTurnError({ message: `Antigravity: ${info.message}`, codexErrorInfo: info.codexErrorInfo, additionalDetails: info.additionalDetails ?? null })
    assert.equal(described.category, expectedCat, `category for "${msg}"`)
    for (const [k, v] of Object.entries(flags)) {
      assert.equal(described[k], v, `${k} for "${msg}"`)
    }
  }

  // authHint protects OAuth quota / file paths mentioning "auth" from server.js:1069 /auth/i.
  assert.equal(typeof antigravity.authHint({}, 'UNAUTHENTICATED: API key not valid.'), 'string')
  const quotaHint = antigravity.authHint({}, 'OAuth quota exceeded: RESOURCE_EXHAUSTED')
  assert.equal(typeof quotaHint, 'object')
  assert.equal(quotaHint.codexErrorInfo, 'usageLimitExceeded')
  const pathHint = antigravity.authHint({}, 'Failed to open auth.ts')
  assert.equal(typeof pathHint, 'object')
  assert.equal(pathHint.codexErrorInfo, 'other')

  // E2E serve(): prompt failing with 'OAuth quota exceeded: RESOURCE_EXHAUSTED' must NOT become 'unauthorized'!
  const tmp = mkTmp('r4-err-02-e2e-')
  const fakeBin = path.join(tmp, 'agy')
  fs.writeFileSync(fakeBin, `#!/usr/bin/env node
import readline from 'node:readline'
const send = (o) => process.stdout.write(JSON.stringify(o) + '\\n')
readline.createInterface({ input: process.stdin }).on('line', (line) => {
  if (!line.trim()) return
  const m = JSON.parse(line)
  if (m.method === 'initialize') return send({ jsonrpc: '2.0', id: m.id, result: { protocolVersion: 1, agentCapabilities: {}, authMethods: [] } })
  if (m.method === 'session/new') return send({ jsonrpc: '2.0', id: m.id, result: { sessionId: 'sess-err' } })
  if (m.method === 'session/prompt') {
    const text = (m.params?.prompt ?? []).map((p) => p.text ?? '').join('')
    const msg = text === 'oauth-quota' ? 'OAuth quota exceeded: RESOURCE_EXHAUSTED'
      : text === 'auth-file' ? 'Cannot read src/auth.ts'
      : '503 UNAVAILABLE: The model is overloaded.'
    return send({ jsonrpc: '2.0', id: m.id, error: { code: -32000, message: msg } })
  }
  if (m.id != null) send({ jsonrpc: '2.0', id: m.id, result: {} })
})
`, { mode: 0o755 })

  const toServer = new PassThrough(), toClient = new PassThrough(), notes = []
  const server = serve({
    input: toServer, output: toClient, adapter: antigravity, log: () => {},
    env: { PATH: process.env.PATH, HOME: tmp, CODE_DESKTOP_AGENT_BINARY: fakeBin, CODE_DESKTOP_BRIDGE_STATE: path.join(tmp, 'state') },
  })
  const client = new LineTransport(toClient, toServer, { onRequest: async () => ({}), onNotification: (m, p) => notes.push({ m, p }), log: () => {} })
  client.start()
  try {
    await client.call('initialize', {}, 30000)
    const { thread } = await client.call('thread/start', { cwd: tmp }, 30000)
    for (const [prompt, expectedInfo] of [['oauth-quota', 'usageLimitExceeded'], ['auth-file', 'other'], ['overload', 'serverOverloaded']]) {
      const { turn } = await client.call('turn/start', { threadId: thread.id, input: [{ type: 'text', text: prompt, text_elements: [] }] }, 30000)
      await waitFor(() => notes.some((n) => n.m === 'turn/completed' && n.p.turn.id === turn.id))
      const done = notes.find((n) => n.m === 'turn/completed' && n.p.turn.id === turn.id)
      assert.equal(done.p.turn.status, 'failed')
      assert.equal(done.p.turn.error?.codexErrorInfo, expectedInfo, `e2e codexErrorInfo for ${prompt}`)
    }
  } finally {
    await server.shutdown()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

// ---------------------------------------------------------------------------
// AGY-ADV-02: succeeded run_workflow mentioning 'stopped'/'cancelled' in prose stays 'completed'
// ---------------------------------------------------------------------------

test('AGY-ADV-02: antigravityWorkflowRun keeps succeeded workflow completed even when output prose mentions stopped/cancelled', () => {
  const call = { toolCallId: 'wf_ok', _meta: { toolName: 'run_workflow' }, rawInput: { Description: 'Fallback audit' } }
  const prev = antigravityWorkflowRun(call, null, { time: 1000 })
  const done = antigravityWorkflowRun(call, prev, {
    time: 2000, done: true, failed: false, cancelled: false,
    output: 'Workflow completed successfully. Phase 1 retry stopped cleanly and Phase 2 fallback passed all checks.',
  })
  assert.equal(done.status, 'completed')
  assert.equal(done.summary, undefined)

  const outputBlock = antigravityWorkflowRun(call, prev, {
    time: 2000, done: true, failed: false, cancelled: false,
    output: 'Output:\nWorkflow stopped cleanly.',
  })
  assert.equal(outputBlock.status, 'completed')

  // Explicit cancellation flag or bare cancellation notice still marks 'stopped'.
  const explicitFlag = antigravityWorkflowRun(call, prev, { time: 2000, done: true, failed: false, cancelled: true, output: 'Done' })
  assert.equal(explicitFlag.status, 'stopped')
  const explicitNotice = antigravityWorkflowRun(call, prev, { time: 2000, done: true, failed: false, cancelled: false, output: 'Workflow cancelled.' })
  assert.equal(explicitNotice.status, 'stopped')
})

// ---------------------------------------------------------------------------
// AGY-ADV-05 (P0): backgroundIdle watermark prevents premature 2s detach of slow Turn 2,
//                  and backgroundShown clears detached run_workflow from agyWorkflows
// ---------------------------------------------------------------------------

test('AGY-ADV-05 (unit): backgroundShown clears agyWorkflows and antigravityBackgroundState exposes non-enumerable lastIdx', () => {
  const tmp = mkTmp('r4-adv05-unit-')
  const convDir = path.join(tmp, '.gemini', 'antigravity-cli', 'conversations')
  fs.mkdirSync(convDir, { recursive: true })
  try {
    const db = new DatabaseSync(path.join(convDir, 'sess-idx.db'))
    db.exec('CREATE TABLE steps (idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, step_payload BLOB)')
    db.prepare('INSERT INTO steps VALUES (0, 14, 3, NULL), (1, 132, 2, ?), (2, 15, 3, NULL)').run(callBlob('wf_1', 'run_workflow'))
    db.close()

    const bg = antigravityBackgroundState({ HOME: tmp }, 'sess-idx')
    assert.deepEqual(bg, { idle: true, running: 1, runningCommands: 0, runningWorkflows: 1, runningSchedules: 0 })
    assert.equal(bg.lastIdx, 2)

    const thread = { id: 'sess-idx', host: { exited: false }, detachedWorkflows: new Map() }
    antigravity.filterUpdate({ sessionUpdate: 'tool_call', toolCallId: 'wf_1', title: 'Run run_workflow', status: 'in_progress', rawInput: { Description: 'WF' } }, thread)
    assert.equal(thread.agyWorkflows.has('wf_1'), true)
    antigravity.backgroundShown(thread, ['wf_1'], { env: { HOME: tmp } })
    assert.equal(thread.agyWorkflows.has('wf_1'), false, 'backgroundShown must remove detached workflow from agyWorkflows')
    assert.equal(thread.agyIdleBaseIdx, 2)

    // Late in_progress update for already-detached workflow must not re-add it to agyWorkflows.
    thread.detachedWorkflows.set('wf_1', { toolCallId: 'wf_1' })
    antigravity.filterUpdate({ sessionUpdate: 'tool_call_update', toolCallId: 'wf_1', title: 'Run run_workflow', status: 'in_progress' }, thread)
    assert.equal(thread.agyWorkflows.has('wf_1'), false)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('AGY-ADV-05 (e2e serve): slow Turn 2 thinking >2s with active Turn 1 DB-running schedule does NOT detach empty or create phantom Turn 3', async () => {
  const tmp = mkTmp('r4-adv05-e2e-')
  const convDir = path.join(tmp, '.gemini', 'antigravity-cli', 'conversations')
  fs.mkdirSync(convDir, { recursive: true })
  const dbPath = path.join(convDir, 'sess-t2-slow.db')
  const fakeBin = path.join(tmp, 'agy')

  fs.writeFileSync(fakeBin, `#!/usr/bin/env node
import readline from 'node:readline'
import { DatabaseSync } from 'node:sqlite'
const send = (o) => process.stdout.write(JSON.stringify(o) + '\\n')
const update = (sid, u) => send({ jsonrpc: '2.0', method: 'session/update', params: { sessionId: sid, update: u } })
const varint = (n) => { const out = []; do { let b = n % 128; n = Math.floor(n / 128); if (n) b |= 128; out.push(b) } while (n); return Buffer.from(out) }
const pb = (pairs) => Buffer.concat(pairs.map(([f, v]) => typeof v === 'number' ? Buffer.concat([varint(f * 8), varint(v)])
  : (() => { const body = Array.isArray(v) ? pb(v) : Buffer.from(v); return Buffer.concat([varint(f * 8 + 2), varint(body.length), body]) })()))
const callBlob = (id, name) => pb([[5, [[4, [[1, id], [2, name]]]]]])
const writeDb = (rows) => {
  const d = new DatabaseSync(${JSON.stringify(dbPath)})
  d.exec('CREATE TABLE IF NOT EXISTS steps (idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, step_payload BLOB)')
  d.exec('DELETE FROM steps')
  rows.forEach((r, i) => d.prepare('INSERT INTO steps VALUES (?, ?, ?, ?)').run(i, r[0], r[1], r[2] ?? null))
  d.close()
}
readline.createInterface({ input: process.stdin }).on('line', (line) => {
  if (!line.trim()) return
  const m = JSON.parse(line)
  if (m.method === 'initialize') return send({ jsonrpc: '2.0', id: m.id, result: { protocolVersion: 1, agentCapabilities: { loadSession: true }, authMethods: [] } })
  if (m.method === 'session/new') return send({ jsonrpc: '2.0', id: m.id, result: { sessionId: 'sess-t2-slow' } })
  if (m.method !== 'session/prompt') return m.id != null && send({ jsonrpc: '2.0', id: m.id, result: {} })
  const text = (m.params.prompt ?? []).map((p) => p.text ?? '').join('')
  if (text === 'turn1-cron') {
    writeDb([[14, 3, null], [132, 2, callBlob('sched_1', 'schedule')], [15, 3, null]])
    update('sess-t2-slow', { sessionUpdate: 'tool_call', toolCallId: 'sched_1', name: 'schedule', status: 'completed', title: 'Run schedule', rawInput: { CronExpression: '*/5 * * * *', Prompt: 'tick' }, content: [{ type: 'content', content: { type: 'text', text: 'TaskId: cron-1' } }] })
    update('sess-t2-slow', { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'Cron running.' } })
    return send({ jsonrpc: '2.0', id: m.id, result: { stopReason: 'end_turn' } })
  }
  // Turn 2: thinks 2.8s before replying while DB still has Turn 1's [15, 3] at idx=2.
  update('sess-t2-slow', { sessionUpdate: 'agent_thought_chunk', content: { type: 'text', text: 'Thinking deeply...' } })
  setTimeout(() => {
    update('sess-t2-slow', { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'TURN2-REAL-ANSWER' } })
    send({ jsonrpc: '2.0', id: m.id, result: { stopReason: 'end_turn' } })
  }, 2800)
})
`, { mode: 0o755 })

  const toServer = new PassThrough(), toClient = new PassThrough(), notes = []
  const server = serve({
    input: toServer, output: toClient, adapter: antigravity, log: () => {},
    env: { PATH: process.env.PATH, HOME: tmp, CODE_DESKTOP_AGENT_BINARY: fakeBin, CODE_DESKTOP_BRIDGE_STATE: path.join(tmp, 'state') },
  })
  const client = new LineTransport(toClient, toServer, { onRequest: async () => ({}), onNotification: (m, p) => notes.push({ m, p }), log: () => {} })
  client.start()
  try {
    await client.call('initialize', {}, 30000)
    const { thread } = await client.call('thread/start', { cwd: tmp }, 30000)
    const r1 = await client.call('turn/start', { threadId: thread.id, input: [{ type: 'text', text: 'turn1-cron', text_elements: [] }] }, 30000)
    await waitFor(() => notes.some((n) => n.m === 'turn/completed' && n.p.turn.id === r1.turn.id))

    const t2At = Date.now()
    const r2 = await client.call('turn/start', { threadId: thread.id, input: [{ type: 'text', text: 'turn2-slow', text_elements: [] }] }, 30000)
    await waitFor(() => notes.some((n) => n.m === 'turn/completed' && n.p.turn.id === r2.turn.id), 10_000)
    const t2Elapsed = Date.now() - t2At
    await sleep(300)

    const allCompleted = notes.filter((n) => n.m === 'turn/completed' && n.p.threadId === thread.id)
    const t2HasAnswer = notes.some((n) => n.m === 'item/completed' && n.p.turnId === r2.turn.id && n.p.item?.text?.includes('TURN2-REAL-ANSWER'))
    assert.ok(t2Elapsed >= 2600, `Turn 2 must not prematurely detach (elapsed=${t2Elapsed}ms)`)
    assert.equal(t2HasAnswer, true, 'Turn 2 must contain its real answer')
    assert.equal(allCompleted.length, 2, 'must not spawn a phantom Turn 3')
  } finally {
    await server.shutdown()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

// ---------------------------------------------------------------------------
// AGY-ADV-06: manage_task(kill) precision & completed gating, multi-schedule pruning,
//             MaxIterations / TimerCondition / IsDaemon / turn interrupt cleanup
// ---------------------------------------------------------------------------

test('AGY-ADV-06 (unit): manage_task(kill) gates on completed, never wipes unrelated cron, tracks bg commands, and prunes multi/finite/conditional/interrupted schedules', () => {
  const tmp = mkTmp('r4-adv06-')
  const convDir = path.join(tmp, '.gemini', 'antigravity-cli', 'conversations')
  fs.mkdirSync(convDir, { recursive: true })
  const ctx = { env: { HOME: tmp } }

  try {
    const host = { exited: false }
    const thread = { id: 'sess-mt', host }

    // 1. Active cron-1 + background command cmd-99: killing cmd-99 (in_progress or completed) must NOT wipe cron-1!
    antigravity.filterUpdate({ sessionUpdate: 'tool_call', toolCallId: 'sched_cron', name: 'schedule', status: 'in_progress', rawInput: { CronExpression: '*/5 * * * *', Prompt: 'keep me' } }, thread)
    antigravity.filterUpdate({ sessionUpdate: 'tool_call_update', toolCallId: 'sched_cron', status: 'completed', content: [{ type: 'content', content: { type: 'text', text: 'TaskId: cron-1' } }] }, thread)
    antigravity.filterUpdate({ sessionUpdate: 'tool_call', toolCallId: 'cmd_call', name: 'run_command', status: 'in_progress', rawInput: { CommandLine: 'sleep 60' }, content: [{ type: 'content', content: { type: 'text', text: 'TaskId: cmd-99' } }] }, thread)
    antigravity.backgroundShown(thread, ['cmd_call'])
    assert.equal(antigravity.keepLoaded(thread), true)
    assert.equal(thread.agyBackground.get('cmd_call')?.ended, false)

    antigravity.filterUpdate({ sessionUpdate: 'tool_call', toolCallId: 'kill_cmd', name: 'manage_task', status: 'in_progress', rawInput: { Action: 'kill', TaskId: 'cmd-99' } }, thread)
    assert.equal(antigravity.keepLoaded(thread), true, 'in_progress kill must not wipe cron-1')
    assert.equal(thread.agyBackground.get('cmd_call')?.ended, false, 'in_progress kill must not end bg command early')

    antigravity.filterUpdate({ sessionUpdate: 'tool_call_update', toolCallId: 'kill_cmd', status: 'completed', content: [{ type: 'content', content: { type: 'text', text: 'Killed cmd-99' } }] }, thread)
    assert.equal(antigravity.keepLoaded(thread), true, 'killing cmd-99 must leave unrelated cron-1 alive')
    assert.equal(thread.agyBackground.get('cmd_call')?.ended, true, 'completed kill ends matching bg command')

    // 2. Failed manage_task(kill) on cron-1 must NOT delete cron-1.
    antigravity.filterUpdate({ sessionUpdate: 'tool_call', toolCallId: 'kill_fail', name: 'manage_task', status: 'in_progress', rawInput: { Action: 'kill', TaskId: 'cron-1' } }, thread)
    antigravity.filterUpdate({ sessionUpdate: 'tool_call_update', toolCallId: 'kill_fail', status: 'failed', content: [{ type: 'content', content: { type: 'text', text: 'Permission denied' } }] }, thread)
    assert.equal(antigravity.keepLoaded(thread), true, 'failed kill must keep cron-1 alive')

    // 3. Two-step manage_task(kill) where tool_call_update(completed) omits rawInput still deletes cron-1.
    antigravity.filterUpdate({ sessionUpdate: 'tool_call', toolCallId: 'kill_ok', name: 'manage_task', status: 'in_progress', rawInput: { Action: 'kill', TaskId: 'cron-1' } }, thread)
    assert.equal(antigravity.keepLoaded(thread), true, 'still alive before completed')
    antigravity.filterUpdate({ sessionUpdate: 'tool_call_update', toolCallId: 'kill_ok', status: 'completed', content: [{ type: 'content', content: { type: 'text', text: 'Cancelled' } }] }, thread)
    assert.equal(antigravity.keepLoaded(thread), false, 'completed kill deletes cron-1 using cached rawInput')

    // 4. Multi-schedule prune: sched_A running in DB, expired 1s timer sched_B backdated 10m -> sched_B MUST be pruned!
    const db = new DatabaseSync(path.join(convDir, 'sess-two-sched.db'))
    db.exec('CREATE TABLE steps (idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, step_payload BLOB)')
    db.prepare('INSERT INTO steps VALUES (0, 132, 2, ?), (1, 132, 3, ?), (2, 15, 3, NULL)').run(callBlob('sched_A', 'schedule'), callBlob('sched_B', 'schedule'))
    db.close()
    const tMulti = { id: 'sess-two-sched', host }
    antigravity.filterUpdate({ sessionUpdate: 'tool_call', toolCallId: 'sched_A', name: 'schedule', status: 'completed', rawInput: { CronExpression: '*/5 * * * *', Prompt: 'cron' } }, tMulti)
    antigravity.filterUpdate({ sessionUpdate: 'tool_call', toolCallId: 'sched_B', name: 'schedule', status: 'completed', rawInput: { DurationSeconds: 1, Prompt: 'timer' } }, tMulti)
    tMulti.agySchedules.get('sched_B').startedAt = Date.now() - 600_000
    antigravity.refreshBackground(ctx, tMulti, host)
    assert.equal(tMulti.agySchedules.has('sched_A'), true, 'running sched_A stays')
    assert.equal(tMulti.agySchedules.has('sched_B'), false, 'expired sched_B is pruned even while sched_A runs')

    // 5. Finite MaxIterations cron prunes once expected agent-initiated wakeup turns complete.
    const tIter = { id: 'sess-iter', host, projector: { turns: [{ id: 'u1', status: 'completed', items: [{ type: 'userMessage' }] }] } }
    antigravity.filterUpdate({ sessionUpdate: 'tool_call', toolCallId: 'cron_max', name: 'schedule', status: 'completed', rawInput: { CronExpression: '*/1 * * * *', MaxIterations: 2, Prompt: 'ping' } }, tIter)
    assert.equal(antigravity.keepLoaded(tIter), true)
    tIter.projector.turns.push({ id: 'wake-1', status: 'completed', items: [{ type: 'agentMessage', text: 'tick 1' }] })
    assert.equal(antigravity.keepLoaded(tIter), true, '1/2 iterations still loaded')
    tIter.projector.turns.push({ id: 'wake-2', status: 'completed', items: [{ type: 'agentMessage', text: 'tick 2' }] })
    assert.equal(antigravity.keepLoaded(tIter), false, '2/2 iterations releases keepLoaded')

    // 6. TimerCondition early cancellation (specific sender delegate settled & 'any' bg task ended).
    const subId = '11111111-2222-4333-8444-555555555555'
    const tCond = { id: 'sess-cond', host, delegates: new Map([[subId, { id: subId, status: 'running' }]]) }
    antigravity.filterUpdate({ sessionUpdate: 'tool_call', toolCallId: 'timer_sub', name: 'schedule', status: 'completed', rawInput: { DurationSeconds: 3600, TimerCondition: subId, Prompt: 'timeout' } }, tCond)
    assert.equal(antigravity.keepLoaded(tCond), true)
    tCond.delegates.get(subId).status = 'completed'
    assert.equal(antigravity.keepLoaded(tCond), false, 'TimerCondition sender completion cancels timer early')

    // 7. manage_task(list) empty & manage_task(status) finished release leaked schedules.
    const tList = { id: 'sess-list', host }
    antigravity.filterUpdate({ sessionUpdate: 'tool_call', toolCallId: 'cron_ghost', name: 'schedule', status: 'completed', rawInput: { CronExpression: '*/5 * * * *', Prompt: 'ghost' }, content: [{ type: 'content', content: { type: 'text', text: 'TaskId: ghost-1' } }] }, tList)
    assert.equal(antigravity.keepLoaded(tList), true)
    antigravity.filterUpdate({ sessionUpdate: 'tool_call', toolCallId: 'list_1', name: 'manage_task', status: 'completed', rawInput: { Action: 'list' }, content: [{ type: 'content', content: { type: 'text', text: 'No running tasks.' } }] }, tList)
    assert.equal(antigravity.keepLoaded(tList), false, 'empty manage_task(list) clears stale schedules')

    // 8. turn/interrupt (interrupted turn in refreshBackground): clears non-daemon schedules & incomplete agyCommands, preserves IsDaemon=true!
    const tInt = { id: 'sess-int', host, projector: { turns: [{ id: 'turn-int', status: 'interrupted', items: [] }] } }
    antigravity.filterUpdate({ sessionUpdate: 'tool_call', toolCallId: 'cmd_stuck', name: 'run_command', status: 'in_progress', rawInput: { CommandLine: 'npm test' } }, tInt)
    antigravity.filterUpdate({ sessionUpdate: 'tool_call', toolCallId: 'sched_non_daemon', name: 'schedule', status: 'completed', rawInput: { DurationSeconds: 300, Prompt: 'temp' } }, tInt)
    antigravity.filterUpdate({ sessionUpdate: 'tool_call', toolCallId: 'sched_daemon', name: 'schedule', status: 'completed', rawInput: { CronExpression: '0 * * * *', IsDaemon: true, Prompt: 'standing' } }, tInt)
    antigravity.refreshBackground(ctx, tInt, host)
    assert.equal(tInt.agyCommands.size, 0, 'interrupted turn clears stuck agyCommands')
    assert.equal(tInt.agySchedules.has('sched_non_daemon'), false, 'interrupted turn clears non-daemon schedule')
    assert.equal(tInt.agySchedules.has('sched_daemon'), true, 'interrupted turn preserves IsDaemon=true schedule')
    assert.equal(antigravity.keepLoaded(tInt), true)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('AGY-ADV-06 (e2e serve): turn/interrupt releases non-daemon schedule on unsubscribe while preserving IsDaemon=true cron', async () => {
  const tmp = mkTmp('r4-adv06-e2e-')
  const pidFile = path.join(tmp, 'agy.pid')
  const fakeBin = path.join(tmp, 'agy')
  const isAlive = (pid) => { try { process.kill(pid, 0); return true } catch { return false } }

  fs.writeFileSync(fakeBin, `#!/usr/bin/env node
import fs from 'node:fs'
import readline from 'node:readline'
const send = (o) => process.stdout.write(JSON.stringify(o) + '\\n')
const update = (sid, u) => send({ jsonrpc: '2.0', method: 'session/update', params: { sessionId: sid, update: u } })
let sid = 'sess-int-sched'
let openPromptId = null
readline.createInterface({ input: process.stdin }).on('line', (line) => {
  if (!line.trim()) return
  const m = JSON.parse(line)
  if (m.method === 'initialize') return send({ jsonrpc: '2.0', id: m.id, result: { protocolVersion: 1, agentCapabilities: { loadSession: true, sessionCapabilities: { close: {} } }, authMethods: [] } })
  if (m.method === 'session/new') {
    fs.writeFileSync(${JSON.stringify(pidFile)}, String(process.pid))
    return send({ jsonrpc: '2.0', id: m.id, result: { sessionId: sid } })
  }
  if (m.method === 'session/cancel') {
    if (openPromptId != null) {
      const id = openPromptId
      openPromptId = null
      send({ jsonrpc: '2.0', id, result: { stopReason: 'cancelled' } })
    }
    return
  }
  if (m.method === 'session/prompt') {
    openPromptId = m.id
    update(sid, { sessionUpdate: 'tool_call', toolCallId: 'timer_temp', name: 'schedule', status: 'completed', rawInput: { DurationSeconds: 300, Prompt: 'wait' }, content: [{ type: 'content', content: { type: 'text', text: 'TaskId: t-temp' } }] })
    update(sid, { sessionUpdate: 'tool_call', toolCallId: 'cmd_inflight', name: 'run_command', status: 'in_progress', rawInput: { CommandLine: 'sleep 30' } })
    return
  }
  if (m.id != null) send({ jsonrpc: '2.0', id: m.id, result: {} })
})
`, { mode: 0o755 })

  const toServer = new PassThrough(), toClient = new PassThrough(), notes = []
  const server = serve({
    input: toServer, output: toClient, adapter: antigravity, log: () => {},
    env: { PATH: process.env.PATH, HOME: tmp, CODE_DESKTOP_AGENT_BINARY: fakeBin, CODE_DESKTOP_BRIDGE_STATE: path.join(tmp, 'state') },
  })
  const client = new LineTransport(toClient, toServer, { onRequest: async () => ({}), onNotification: (m, p) => notes.push({ m, p }), log: () => {} })
  client.start()
  try {
    await client.call('initialize', {}, 30000)
    const { thread } = await client.call('thread/start', { cwd: tmp }, 30000)
    const { turn } = await client.call('turn/start', { threadId: thread.id, input: [{ type: 'text', text: 'start-and-cancel', text_elements: [] }] }, 30000)
    await waitFor(() => notes.some((n) => n.m === 'item/started' && n.p.item?.id === 'cmd_inflight'))
    const hostPid = Number(fs.readFileSync(pidFile, 'utf8').trim())
    assert.equal(isAlive(hostPid), true)

    await client.call('turn/interrupt', { threadId: thread.id, turnId: turn.id }, 30000)
    await waitFor(() => notes.some((n) => n.m === 'turn/completed' && n.p.turn.id === turn.id && n.p.turn.status === 'interrupted'))
    await sleep(150)

    // Non-daemon schedule was cleared on interrupt -> unsubscribe now cleanly closes host instead of leaking!
    await client.call('thread/unsubscribe', { threadId: thread.id }, 30000)
    await waitFor(() => !isAlive(hostPid), 5000)
  } finally {
    await server.shutdown()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})
