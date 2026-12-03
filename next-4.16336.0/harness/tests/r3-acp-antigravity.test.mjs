import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawn } from 'node:child_process'
import { PassThrough } from 'node:stream'
import { DatabaseSync } from 'node:sqlite'

import { serve } from '../packages/acp-bridge/src/server.js'
import { LineTransport } from '../packages/acp-bridge/src/transport.js'
import antigravity, {
  antigravityBackgroundState,
  antigravitySubagentState,
  antigravityAgentFacts,
  antigravityWorkflowFromProgress,
  readAntigravitySessionUsage,
} from '../packages/acp-bridge/src/agents/antigravity.js'

const varint = (n) => {
  const out = []
  do {
    let b = n % 128
    n = Math.floor(n / 128)
    if (n) b |= 128
    out.push(b)
  } while (n)
  return Buffer.from(out)
}

const pb = (pairs) => Buffer.concat(pairs.map(([f, v]) => (
  typeof v === 'number'
    ? Buffer.concat([varint(f * 8), varint(v)])
    : (() => {
        const body = Array.isArray(v) ? pb(v) : Buffer.from(v)
        return Buffer.concat([varint(f * 8 + 2), varint(body.length), body])
      })()
)))

const callBlob = (id, name) => pb([[5, [[4, [[1, id], [2, name]]]]]])
const usageBlob = (uncached, out, cached = 0, reason = 0, atSec = Math.floor(Date.now() / 1000)) => pb([
  ...(atSec != null ? [[1, [[1, atSec]]], [8, [[1, atSec + 1]]]] : []),
  [9, [[2, uncached], [3, out], ...(cached ? [[5, cached]] : []), ...(reason ? [[9, reason]] : [])]],
])

const isAlive = (pid) => {
  if (!Number.isInteger(pid) || pid <= 1) return false
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

const waitFor = async (check, ms = 10_000, stepMs = 25) => {
  const end = Date.now() + ms
  while (!check()) {
    if (Date.now() > end) throw new Error('timed out waiting for condition')
    await new Promise((r) => setTimeout(r, stepMs))
  }
}

// ---------------------------------------------------------------------------
// CHAOS-AGY-01: Concurrent >40-char prefix run_command & 100ms fast-exit ghost
// ---------------------------------------------------------------------------

test('CHAOS-AGY-01 (unit): diverging >40-char prefix commands never steal sibling pgid; DB runningCommandIds clears fast-exit ghosts', async () => {
  const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'agy-chaos01-unit-')))
  const convDir = path.join(tmp, '.gemini', 'antigravity-cli', 'conversations')
  fs.mkdirSync(convDir, { recursive: true })
  const env = { HOME: tmp }
  const ctx = { env }

  const sharedPrefix = '/* shared-prefix-01234567890123456789012345 */'
  const fastCmd = `${process.execPath} -e "${sharedPrefix} setTimeout(() => {}, 100)"`
  const slowCmd = `${process.execPath} -e "${sharedPrefix} setTimeout(() => {}, 30000)"`

  // 1. Pure OS matching (no DB): call_fast already exited, call_slow is alive.
  const slowChild = spawn(process.execPath, ['-e', `${sharedPrefix} setTimeout(() => {}, 30000)`], {
    detached: true,
    stdio: 'ignore',
  })
  try {
    const tNoDb = { id: 'sess-nodb', cwd: tmp, host: { exited: false, child: { pid: process.pid } } }
    antigravity.filterUpdate({ sessionUpdate: 'tool_call', toolCallId: 'call_fast', name: 'run_command', status: 'in_progress', rawInput: { CommandLine: fastCmd } }, tNoDb)
    antigravity.filterUpdate({ sessionUpdate: 'tool_call', toolCallId: 'call_slow', name: 'run_command', status: 'in_progress', rawInput: { CommandLine: slowCmd } }, tNoDb)
    antigravity.backgroundShown(tNoDb, ['call_fast', 'call_slow'])

    assert.equal(tNoDb.agyBackground.get('call_fast')?.pgid, undefined, 'exited fast command must not steal sibling pgid via 40-char prefix')
    assert.equal(tNoDb.agyBackground.get('call_slow')?.pgid, slowChild.pid, 'live slow command binds its own exact pgid')

    // Stopping call_fast must not kill slowChild.
    antigravity.stopBackground(tNoDb, 'call_fast')
    await new Promise((r) => setTimeout(r, 150))
    assert.equal(isAlive(slowChild.pid), true, 'stopping exited call_fast must not kill live call_slow')

    // 2. With DB: call_fast is status=3 (DONE), call_slow is status=2 (RUNNING).
    const db = new DatabaseSync(path.join(convDir, 'sess-with-db.db'))
    db.exec('CREATE TABLE steps (idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, step_payload BLOB)')
    db.prepare('INSERT INTO steps VALUES (0, 132, 3, ?), (1, 132, 2, ?), (2, 15, 3, NULL)').run(
      callBlob('call_fast', 'run_command'),
      callBlob('call_slow', 'run_command'),
    )
    db.close()

    const state = antigravityBackgroundState(env, 'sess-with-db')
    assert.deepEqual(state, { idle: true, running: 1, runningCommands: 1, runningWorkflows: 0, runningSchedules: 0 })
    assert.deepEqual([...state.runningCommandIds], ['call_slow'])

    // Even with completely different command names, call_fast must be marked ended (not ghost osPid: null) despite runningCommands === 1.
    const tWithDb = { id: 'sess-with-db', cwd: tmp, host: { exited: false, child: { pid: process.pid } } }
    antigravity.filterUpdate({ sessionUpdate: 'tool_call', toolCallId: 'call_fast', name: 'run_command', status: 'in_progress', rawInput: { CommandLine: 'echo fast' } }, tWithDb)
    antigravity.filterUpdate({ sessionUpdate: 'tool_call', toolCallId: 'call_slow', name: 'run_command', status: 'in_progress', rawInput: { CommandLine: slowCmd } }, tWithDb)
    antigravity.backgroundShown(tWithDb, ['call_fast', 'call_slow'])
    const listed = antigravity.backgroundProcesses(tWithDb, ctx)
    assert.deepEqual(listed.map((r) => [r.processId, r.osPid]), [['call_slow', slowChild.pid]])
    assert.equal(tWithDb.agyBackground.get('call_fast')?.ended, true)
  } finally {
    try { process.kill(-slowChild.pid, 'SIGKILL') } catch {}
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('CHAOS-AGY-01 (e2e serve): shared >40-char prefix fast+slow commands keep slow alive and drop fast ghost', async () => {
  const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'agy-chaos01-e2e-')))
  const convDir = path.join(tmp, '.gemini', 'antigravity-cli', 'conversations')
  fs.mkdirSync(convDir, { recursive: true })
  const pidFile = path.join(tmp, 'slow.pid')
  const fakeBin = path.join(tmp, 'agy')
  const sharedPrefix = '/* shared-prefix-01234567890123456789012345 */'
  const fastCmd = `${process.execPath} -e "${sharedPrefix} setTimeout(() => {}, 100)"`
  const slowCmd = `${process.execPath} -e "${sharedPrefix} setTimeout(() => {}, 30000)"`

  fs.writeFileSync(fakeBin, `#!/usr/bin/env node
import fs from 'node:fs'
import readline from 'node:readline'
import { spawn } from 'node:child_process'
import { DatabaseSync } from 'node:sqlite'
const send = (o) => process.stdout.write(JSON.stringify(o) + '\\n')
const update = (u) => send({ jsonrpc: '2.0', method: 'session/update', params: { sessionId: 'sess-c1', update: u } })
const varint = (n) => { const out = []; do { let b = n % 128; n = Math.floor(n / 128); if (n) b |= 128; out.push(b) } while (n); return Buffer.from(out) }
const pb = (pairs) => Buffer.concat(pairs.map(([f, v]) => typeof v === 'number' ? Buffer.concat([varint(f * 8), varint(v)])
  : (() => { const body = Array.isArray(v) ? pb(v) : Buffer.from(v); return Buffer.concat([varint(f * 8 + 2), varint(body.length), body]) })()))
const callBlob = (id, name) => pb([[5, [[4, [[1, id], [2, name]]]]]])
const dbFile = ${JSON.stringify(path.join(convDir, 'sess-c1.db'))}
const writeDb = (fastStatus, slowStatus) => {
  const d = new DatabaseSync(dbFile)
  d.exec('CREATE TABLE IF NOT EXISTS steps (idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, step_payload BLOB)')
  d.exec('DELETE FROM steps')
  d.prepare('INSERT INTO steps VALUES (0, 132, ?, ?), (1, 132, ?, ?), (2, 15, 3, NULL)').run(
    fastStatus, callBlob('call_fast', 'run_command'),
    slowStatus, callBlob('call_slow', 'run_command'),
  )
  d.close()
}
let slow = null
let heldId = null
readline.createInterface({ input: process.stdin }).on('line', (line) => {
  if (!line.trim()) return
  const m = JSON.parse(line)
  if (m.method === 'initialize') return send({ jsonrpc: '2.0', id: m.id, result: { protocolVersion: 1, agentCapabilities: { loadSession: true }, authMethods: [] } })
  if (m.method === 'session/new') return send({ jsonrpc: '2.0', id: m.id, result: { sessionId: 'sess-c1' } })
  if (m.method !== 'session/prompt') return m.id != null && send({ jsonrpc: '2.0', id: m.id, result: {} })
  heldId = m.id
  const fast = spawn(process.execPath, ['-e', ${JSON.stringify(`${sharedPrefix} setTimeout(() => {}, 100)`)}], { detached: true, stdio: 'ignore' })
  slow = spawn(process.execPath, ['-e', ${JSON.stringify(`${sharedPrefix} setTimeout(() => {}, 30000)`)}], { detached: true, stdio: 'ignore' })
  fs.writeFileSync(${JSON.stringify(pidFile)}, String(slow.pid))
  writeDb(2, 2)
  update({ sessionUpdate: 'tool_call', toolCallId: 'call_fast', name: 'run_command', kind: 'execute', status: 'in_progress', title: 'fast', rawInput: { CommandLine: ${JSON.stringify(fastCmd)} } })
  update({ sessionUpdate: 'tool_call', toolCallId: 'call_slow', name: 'run_command', kind: 'execute', status: 'in_progress', title: 'slow', rawInput: { CommandLine: ${JSON.stringify(slowCmd)} } })
  fast.on('exit', () => { writeDb(3, 2) })
  slow.on('exit', () => {
    writeDb(3, 6)
    if (heldId != null) { const id = heldId; heldId = null; send({ jsonrpc: '2.0', id, result: { stopReason: 'end_turn' } }) }
  })
  setTimeout(() => update({ sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'Running in background.' } }), 300)
})
process.on('SIGTERM', () => {
  try { if (slow?.pid) process.kill(-slow.pid, 'SIGKILL') } catch {}
  process.exit(0)
})
`, { mode: 0o755 })

  const toServer = new PassThrough(), toClient = new PassThrough(), notes = []
  const server = serve({
    input: toServer, output: toClient, adapter: antigravity, log: () => {},
    env: { PATH: process.env.PATH, HOME: tmp, CODE_DESKTOP_AGENT_BINARY: fakeBin, CODE_DESKTOP_AGENT_VERSION: '1.5.21', CODE_DESKTOP_BRIDGE_STATE: path.join(tmp, 'state') },
  })
  const client = new LineTransport(toClient, toServer, { onRequest: async () => ({}), onNotification: (m, p) => notes.push({ m, p }), log: () => {} })
  client.start()
  let slowPid = null
  try {
    await client.call('initialize', {}, 30000)
    const { thread } = await client.call('thread/start', { cwd: tmp }, 30000)
    const { turn } = await client.call('turn/start', { threadId: thread.id, input: [{ type: 'text', text: 'run both', text_elements: [] }] }, 30000)
    await waitFor(() => notes.some((n) => n.m === 'turn/completed' && n.p.turn.id === turn.id), 10_000)
    slowPid = Number(fs.readFileSync(pidFile, 'utf8').trim())
    assert.ok(isAlive(slowPid), 'slow process must still be alive')

    const list = await client.call('thread/backgroundTerminals/list', { threadId: thread.id }, 30000)
    assert.deepEqual(list.data.map((r) => [r.processId, r.osPid]), [['call_slow', slowPid]], 'only live call_slow with real osPid is listed')

    const termFast = await client.call('thread/backgroundTerminals/terminate', { threadId: thread.id, processId: 'call_fast' }, 30000)
    assert.equal(termFast.terminated, false, 'already-exited call_fast cannot be terminated again')
    await new Promise((r) => setTimeout(r, 150))
    assert.equal(isAlive(slowPid), true, 'terminating call_fast must not kill live call_slow')

    const termSlow = await client.call('thread/backgroundTerminals/terminate', { threadId: thread.id, processId: 'call_slow' }, 30000)
    assert.equal(termSlow.terminated, true)
    await waitFor(() => !isAlive(slowPid), 5000)
  } finally {
    if (slowPid) try { process.kill(-slowPid, 'SIGKILL') } catch {}
    await server.shutdown()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

// ---------------------------------------------------------------------------
// CHAOS-AGY-03: agySchedules cleanup on replay, finished schedule, host crash
// ---------------------------------------------------------------------------

test('CHAOS-AGY-03 (unit): filterUpdate replay:true never pollutes runtime maps', () => {
  const thread = { id: '11111111-1111-4111-8111-111111111111' }
  const childUuid = '22222222-2222-4222-8222-222222222222'

  antigravity.filterUpdate({ sessionUpdate: 'tool_call', toolCallId: 's1', name: 'schedule', status: 'in_progress', rawInput: { DurationSeconds: 60, Prompt: 'hi' } }, thread, { replay: true })
  antigravity.filterUpdate({ sessionUpdate: 'tool_call', toolCallId: 'c1', name: 'run_command', status: 'in_progress', rawInput: { CommandLine: 'sleep 99' } }, thread, { replay: true })
  antigravity.filterUpdate({ sessionUpdate: 'tool_call', toolCallId: 'w1', name: 'run_workflow', status: 'in_progress', rawInput: { Description: 'wf' } }, thread, { replay: true })
  antigravity.filterUpdate({ sessionUpdate: 'tool_call', toolCallId: 'sub1', name: 'invoke_subagent', status: 'in_progress', rawInput: { Role: 'R', Prompt: 'P' } }, thread, { replay: true })

  assert.equal(thread.agySchedules?.size ?? 0, 0, 'replay must not write agySchedules')
  assert.equal(thread.agyCommands?.size ?? 0, 0, 'replay must not write agyCommands')
  assert.equal(thread.agyWorkflows?.size ?? 0, 0, 'replay must not write agyWorkflows')
  assert.equal(thread.agyLaunchCalls?.size ?? 0, 0, 'replay must not write agyLaunchCalls')

  // Relayed child calls still route as child during replay so replayHistory drops them from root turns.
  const relayed = antigravity.filterUpdate({ sessionUpdate: 'tool_call', toolCallId: `${childUuid}:c9`, name: 'run_command', status: 'in_progress' }, thread, { replay: true })
  assert.equal(relayed.child?.childId, childUuid)
})

test('CHAOS-AGY-03 (e2e serve): finished one-shot schedule & host crash never poison subsequent slow turns', async () => {
  const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'agy-chaos03-e2e-')))
  const convDir = path.join(tmp, '.gemini', 'antigravity-cli', 'conversations')
  fs.mkdirSync(convDir, { recursive: true })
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
const writeDb = (sid, rows) => {
  const d = new DatabaseSync(${JSON.stringify(convDir)} + '/' + sid + '.db')
  d.exec('CREATE TABLE IF NOT EXISTS steps (idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, step_payload BLOB)')
  d.exec('DELETE FROM steps')
  rows.forEach((r, i) => d.prepare('INSERT INTO steps VALUES (?, ?, ?, ?)').run(i, r[0], r[1], r[2] ?? null))
  d.close()
}
let nextSid = 0
readline.createInterface({ input: process.stdin }).on('line', (line) => {
  if (!line.trim()) return
  const m = JSON.parse(line)
  if (m.method === 'initialize') return send({ jsonrpc: '2.0', id: m.id, result: { protocolVersion: 1, agentCapabilities: { loadSession: true, sessionCapabilities: { resume: {} } }, authMethods: [] } })
  if (m.method === 'session/new') {
    const sid = 'sess-sched-' + (++nextSid) + '-' + process.pid
    return send({ jsonrpc: '2.0', id: m.id, result: { sessionId: sid } })
  }
  if (m.method === 'session/resume') return send({ jsonrpc: '2.0', id: m.id, result: {} })
  if (m.method !== 'session/prompt') return m.id != null && send({ jsonrpc: '2.0', id: m.id, result: {} })
  const sid = m.params.sessionId
  const text = (m.params.prompt ?? []).map((p) => p.text ?? '').join('')
  if (text.includes('sched-once')) {
    update(sid, { sessionUpdate: 'tool_call', toolCallId: 'sched_1', name: 'schedule', status: 'in_progress', rawInput: { DurationSeconds: 1, Prompt: 'ping' } })
    update(sid, { sessionUpdate: 'tool_call_update', toolCallId: 'sched_1', status: 'completed', content: [{ type: 'content', content: { type: 'text', text: 'TaskId: t-1' } }] })
    update(sid, { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'Timer done.' } })
    // Schedule finished (status=3 DONE) and planner finished (15, 3).
    writeDb(sid, [[14, 3, null], [132, 3, callBlob('sched_1', 'schedule')], [15, 3, null]])
    return send({ jsonrpc: '2.0', id: m.id, result: { stopReason: 'end_turn' } })
  }
  if (text.includes('sched-crash')) {
    update(sid, { sessionUpdate: 'tool_call', toolCallId: 'sched_crash', name: 'schedule', status: 'in_progress', rawInput: { DurationSeconds: 60, Prompt: 'wait' } })
    update(sid, { sessionUpdate: 'tool_call_update', toolCallId: 'sched_crash', status: 'completed', content: [{ type: 'content', content: { type: 'text', text: 'TaskId: t-crash' } }] })
    // Even leave DB with stale RUNNING schedule step (status=2) + planner done (15, 3) when host crashes!
    writeDb(sid, [[14, 3, null], [132, 2, callBlob('sched_crash', 'schedule')], [15, 3, null]])
    setTimeout(() => process.exit(1), 60)
    return
  }
  // Normal slow thinking turn (> 2.5s before answering; DB still shows previous turn's [15, 3]!)
  setTimeout(() => {
    update(sid, { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'SLOW-ANSWER:' + text } })
    send({ jsonrpc: '2.0', id: m.id, result: { stopReason: 'end_turn' } })
  }, 2600)
})
`, { mode: 0o755 })

  const toServer = new PassThrough(), toClient = new PassThrough(), notes = []
  const server = serve({
    input: toServer, output: toClient, adapter: antigravity, log: () => {},
    env: { PATH: process.env.PATH, HOME: tmp, CODE_DESKTOP_AGENT_BINARY: fakeBin, CODE_DESKTOP_AGENT_VERSION: '1.5.21', CODE_DESKTOP_BRIDGE_STATE: path.join(tmp, 'state') },
  })
  const client = new LineTransport(toClient, toServer, { onRequest: async () => ({}), onNotification: (m, p) => notes.push({ m, p }), log: () => {} })
  client.start()
  try {
    await client.call('initialize', {}, 30000)

    // Part A (Case 1.3): Turn 1 one-shot schedule finishes -> Turn 2 slow thinking must NOT detach at ~2s.
    const { thread: t1 } = await client.call('thread/start', { cwd: tmp }, 30000)
    const r1 = await client.call('turn/start', { threadId: t1.id, input: [{ type: 'text', text: 'sched-once', text_elements: [] }] }, 30000)
    await waitFor(() => notes.some((n) => n.m === 'turn/completed' && n.p.turn.id === r1.turn.id))

    const t2Start = Date.now()
    const r2 = await client.call('turn/start', { threadId: t1.id, input: [{ type: 'text', text: 'slow-after-sched', text_elements: [] }] }, 30000)
    await waitFor(() => notes.some((n) => n.m === 'turn/completed' && n.p.turn.id === r2.turn.id), 10_000)
    const t2Elapsed = Date.now() - t2Start
    assert.ok(t2Elapsed >= 2400, `Turn 2 must not be detached at ~2s (elapsed=${t2Elapsed}ms)`)
    const t2Msgs = notes.filter((n) => n.m === 'item/completed' && n.p.turnId === r2.turn.id && n.p.item?.type === 'agentMessage')
    assert.ok(t2Msgs.some((n) => n.p.item.text.includes('SLOW-ANSWER:slow-after-sched')), 'final answer lands in Turn 2')
    const completedForT1 = notes.filter((n) => n.m === 'turn/completed' && n.p.threadId === t1.id)
    assert.equal(completedForT1.length, 2, 'no phantom 3rd turn created')

    // Part B (Case 3.4 Part C): Turn 1 crashes while schedule active -> Turn 2 on restarted host must NOT detach at ~2s.
    const { thread: tCrash } = await client.call('thread/start', { cwd: tmp }, 30000)
    const c1 = await client.call('turn/start', { threadId: tCrash.id, input: [{ type: 'text', text: 'sched-crash', text_elements: [] }] }, 30000)
    await waitFor(() => notes.some((n) => n.m === 'turn/completed' && n.p.turn.id === c1.turn.id))

    const c2Start = Date.now()
    const c2 = await client.call('turn/start', { threadId: tCrash.id, input: [{ type: 'text', text: 'slow-post-crash', text_elements: [] }] }, 30000)
    await waitFor(() => notes.some((n) => n.m === 'turn/completed' && n.p.turn.id === c2.turn.id), 10_000)
    const c2Elapsed = Date.now() - c2Start
    assert.ok(c2Elapsed >= 2400, `Post-crash Turn 2 must not be detached at ~2s (elapsed=${c2Elapsed}ms)`)
    const c2Msgs = notes.filter((n) => n.m === 'item/completed' && n.p.turnId === c2.turn.id && n.p.item?.type === 'agentMessage')
    assert.ok(c2Msgs.some((n) => n.p.item.text.includes('SLOW-ANSWER:slow-post-crash')), 'post-crash answer lands in Turn 2')
    const completedForCrash = notes.filter((n) => n.m === 'turn/completed' && n.p.threadId === tCrash.id)
    assert.equal(completedForCrash.length, 2, 'no phantom post-crash turn created')
  } finally {
    await server.shutdown()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

// ---------------------------------------------------------------------------
// CHAOS-AGY-06 & AUDIT-R3-04: /compact checkpoint & usage_update preservation
// ---------------------------------------------------------------------------

test('CHAOS-AGY-06 & AUDIT-R3-04 (unit): contextUsage returns null at/after step_type=23 checkpoint until newer model step', () => {
  const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'agy-compact-ctx-')))
  const convDir = path.join(tmp, '.gemini', 'antigravity-cli', 'conversations')
  fs.mkdirSync(convDir, { recursive: true })
  const ctx = { env: { HOME: tmp } }
  try {
    // 1. Pre-compact model step (150k) + checkpoint step_type=23 (metadata=NULL).
    const f1 = path.join(convDir, 'c2-null.db')
    let db = new DatabaseSync(f1)
    db.exec('CREATE TABLE steps (idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, metadata BLOB)')
    db.prepare('INSERT INTO steps VALUES (1, 15, 3, ?), (2, 23, 3, NULL)').run(usageBlob(100_000, 10_000, 40_000))
    db.close()
    assert.equal(antigravity.contextUsage(ctx, 'c2-null'), null, 'checkpoint step_type=23 with NULL metadata suppresses pre-compact tokens')

    // 2. Checkpoint step_type=23 carrying pre-compact summary call metadata itself (idx === checkpointIdx).
    const f2 = path.join(convDir, 'c2-meta.db')
    db = new DatabaseSync(f2)
    db.exec('CREATE TABLE steps (idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, metadata BLOB)')
    db.prepare('INSERT INTO steps VALUES (1, 15, 3, ?), (2, 23, 3, ?)').run(usageBlob(100_000, 10_000, 40_000), usageBlob(145_000, 5_000, 0))
    db.close()
    assert.equal(antigravity.contextUsage(ctx, 'c2-meta'), null, 'checkpoint step_type=23 with summary metadata suppresses pre-compact tokens')

    // 3. After a new post-compact model step (idx=4 > checkpoint idx=2), contextUsage resumes reporting it.
    db = new DatabaseSync(f1)
    db.prepare('INSERT INTO steps VALUES (3, 14, 3, NULL), (4, 15, 3, ?)').run(usageBlob(15_000, 3_000, 0))
    db.close()
    const after = antigravity.contextUsage(ctx, 'c2-null')
    assert.equal(after?.used, 18_000)
    assert.equal(after?.size, 1048576)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('CHAOS-AGY-06 & AUDIT-R3-04 (e2e serve): /compact usage_update (14000) is never clobbered back to 232000', async () => {
  const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'agy-compact-e2e-')))
  const convDir = path.join(tmp, '.gemini', 'antigravity-cli', 'conversations')
  fs.mkdirSync(convDir, { recursive: true })
  const sid = 'c2-compact-sess'
  const dbPath = path.join(convDir, `${sid}.db`)

  // Pre-populate Turn 1 high-usage model step (232,000 tokens).
  const db = new DatabaseSync(dbPath)
  db.exec('CREATE TABLE steps (idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, metadata BLOB); CREATE TABLE gen_metadata (idx INTEGER PRIMARY KEY, data BLOB);')
  db.prepare('INSERT INTO steps VALUES (1, 15, 3, ?)').run(usageBlob(180_000, 12_000, 40_000))
  db.close()

  const fakeBin = path.join(tmp, 'agy')
  fs.writeFileSync(fakeBin, `#!/usr/bin/env node
import readline from 'node:readline'
import { DatabaseSync } from 'node:sqlite'
const send = (o) => process.stdout.write(JSON.stringify(o) + '\\n')
const SID = ${JSON.stringify(sid)}
const DB = ${JSON.stringify(dbPath)}
readline.createInterface({ input: process.stdin }).on('line', (line) => {
  if (!line.trim()) return
  const m = JSON.parse(line)
  if (m.method === 'initialize') return send({ jsonrpc: '2.0', id: m.id, result: { protocolVersion: 1, agentCapabilities: { loadSession: true }, authMethods: [] } })
  if (m.method === 'session/new') return send({ jsonrpc: '2.0', id: m.id, result: { sessionId: SID } })
  if (m.method === 'session/prompt') {
    const text = (m.params?.prompt ?? []).map((p) => p.text ?? '').join('')
    if (text.startsWith('/compact')) {
      const d = new DatabaseSync(DB)
      d.prepare('INSERT OR REPLACE INTO steps VALUES (2, 23, 3, NULL)').run()
      d.close()
      send({ jsonrpc: '2.0', method: 'session/update', params: { sessionId: SID, update: { sessionUpdate: 'usage_update', used: 14000, size: 1048576 } } })
      send({ jsonrpc: '2.0', method: 'session/update', params: { sessionId: SID, update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'Compacted.' } } } })
      return send({ jsonrpc: '2.0', id: m.id, result: { stopReason: 'end_turn' } })
    }
    send({ jsonrpc: '2.0', method: 'session/update', params: { sessionId: SID, update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'ok' } } } })
    return send({ jsonrpc: '2.0', id: m.id, result: { stopReason: 'end_turn' } })
  }
  if (m.id != null) send({ jsonrpc: '2.0', id: m.id, result: {} })
})
`, { mode: 0o755 })

  const toServer = new PassThrough(), toClient = new PassThrough(), notes = []
  const server = serve({
    input: toServer, output: toClient, adapter: antigravity, log: () => {},
    env: { PATH: process.env.PATH, HOME: tmp, CODE_DESKTOP_AGENT_BINARY: fakeBin, CODE_DESKTOP_AGENT_VERSION: '1.5.21', CODE_DESKTOP_BRIDGE_STATE: path.join(tmp, 'state') },
  })
  const client = new LineTransport(toClient, toServer, { onRequest: async () => ({}), onNotification: (m, p) => notes.push({ m, p }), log: () => {} })
  client.start()
  try {
    await client.call('initialize', {}, 30000)
    const { thread } = await client.call('thread/start', { cwd: tmp }, 30000)
    const mark = notes.length
    await client.call('thread/compact/start', { threadId: thread.id }, 30000)
    await waitFor(() => notes.slice(mark).some((n) => n.m === 'turn/completed' && n.p.threadId === thread.id), 10_000)
    // Allow refreshContext() microtask/async settlement to emit final usage update.
    await new Promise((r) => setTimeout(r, 200))

    const usageNotes = notes.slice(mark).filter((n) => n.m === 'thread/tokenUsage/updated' && n.p.threadId === thread.id)
    assert.ok(usageNotes.length >= 1, 'emits tokenUsage/updated during compact')
    const reportedLast = usageNotes.map((n) => n.p.tokenUsage?.last?.totalTokens)
    assert.ok(reportedLast.includes(14000), `expected compacted 14000 in ${JSON.stringify(reportedLast)}`)
    assert.equal(reportedLast.includes(232000), false, `must not rebound to pre-compact 232000 (${JSON.stringify(reportedLast)})`)
    assert.equal(reportedLast.at(-1), 14000, 'final tokenUsage stays at compacted 14000')
  } finally {
    await server.shutdown()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

// ---------------------------------------------------------------------------
// CHAOS-AGY-11: SQLite busy timeout, usageRecords lock & WAL, turnUsage recovery
// ---------------------------------------------------------------------------

test('CHAOS-AGY-11: SQLite busy timeout, usageRecords never advances cursor on lock and reads WAL writes, turnUsage recovers missed steps', async () => {
  const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'agy-chaos11-')))
  const convDir = path.join(tmp, '.gemini', 'antigravity-cli', 'conversations')
  fs.mkdirSync(convDir, { recursive: true })
  const env = { HOME: tmp }
  const ctx = { env }

  try {
    // (A) DELETE mode BEGIN EXCLUSIVE lock > busy timeout: usageRecords must NOT advance cursor; retries after unlock.
    const busyPath = path.join(convDir, 'sess-busy.db')
    let db = new DatabaseSync(busyPath)
    db.exec('PRAGMA journal_mode = DELETE; CREATE TABLE steps (idx INTEGER PRIMARY KEY, metadata BLOB); CREATE TABLE gen_metadata (idx INTEGER PRIMARY KEY, data BLOB);')
    db.prepare('INSERT INTO steps VALUES (0, ?)').run(usageBlob(8000, 2000))
    db.exec('BEGIN EXCLUSIVE')
    try {
      const duringLock = antigravity.usageRecords(ctx, null)
      assert.equal(duringLock.records.length, 0)
      assert.equal(duringLock.cursor['sess-busy'], undefined, 'cursor must not advance when SQLite read fails with SQLITE_BUSY')

      db.exec('ROLLBACK')
      const afterUnlock = antigravity.usageRecords(ctx, duringLock.cursor)
      assert.equal(afterUnlock.records.length, 1, 'records recovered after lock release')
      assert.equal(afterUnlock.records[0].models.antigravity.inputTokens, 8000)
      assert.equal(afterUnlock.records[0].models.antigravity.outputTokens, 2000)
    } finally {
      try { db.close() } catch {}
    }

    // (A2) Short transient lock (~50ms < 150ms busy timeout) held by child process: readAntigravitySessionUsage succeeds without error!
    const lockScript = `
      const { DatabaseSync } = require('node:sqlite');
      const d = new DatabaseSync(${JSON.stringify(busyPath)});
      d.exec('BEGIN EXCLUSIVE');
      process.stdout.write('LOCKED\\n');
      setTimeout(() => { d.exec('ROLLBACK'); d.close(); process.exit(0); }, 55);
    `
    const locker = spawn(process.execPath, ['-e', lockScript], { stdio: ['ignore', 'pipe', 'ignore'] })
    await new Promise((resolve, reject) => {
      let buf = ''
      locker.stdout.on('data', (c) => { buf += c.toString(); if (buf.includes('LOCKED')) resolve() })
      locker.on('error', reject)
      locker.on('exit', () => resolve())
    })
    const waited = readAntigravitySessionUsage(env, 'sess-busy')
    assert.equal(waited?.entries?.length, 1, '150ms SQLite busy timeout waits out transient 55ms exclusive lock')
    await new Promise((r) => locker.on('close', r))

    // (B) turnUsage under SQLITE_BUSY: beforeTurn must not advance agyTurnBaseIdx over unread Turn 1 steps.
    const turnBusyPath = path.join(convDir, 'sess-turn-busy.db')
    const thread = { id: 'sess-turn-busy', model: 'gemini-4-neon' }
    antigravity.beforeTurn(ctx, thread)
    assert.equal(thread.agyTurnBaseIdx, -1)

    const lockDb = new DatabaseSync(turnBusyPath)
    lockDb.exec('PRAGMA journal_mode = DELETE; CREATE TABLE steps (idx INTEGER PRIMARY KEY, metadata BLOB); CREATE TABLE gen_metadata (idx INTEGER PRIMARY KEY, data BLOB);')
    lockDb.prepare('INSERT INTO steps VALUES (0, ?)').run(usageBlob(9000, 1000))
    lockDb.exec('BEGIN EXCLUSIVE')
    try {
      const t1Missed = antigravity.turnUsage(null, { ctx, thread, since: Date.now() - 1000 })
      assert.equal(t1Missed, null)
      assert.equal(thread.agyTurnUsageMissed, true)
    } finally {
      lockDb.exec('ROLLBACK')
      lockDb.close()
    }

    // Turn 2 beforeTurn must preserve watermark (-1) so Turn 1's 10,000 tokens are not permanently skipped.
    antigravity.beforeTurn(ctx, thread)
    assert.equal(thread.agyTurnBaseIdx, -1, 'beforeTurn preserves watermark after missed turnUsage')
    const wDb = new DatabaseSync(turnBusyPath)
    wDb.prepare('INSERT INTO steps VALUES (1, ?)').run(usageBlob(2000, 500))
    wDb.close()
    const t2Recovered = antigravity.turnUsage(null, { ctx, thread, since: Date.now() })
    assert.equal(t2Recovered?.usage?.inputTokens, 11_000, 'Turn 1 + Turn 2 input tokens recovered')
    assert.equal(t2Recovered?.usage?.outputTokens, 1500, 'Turn 1 + Turn 2 output tokens recovered')
    assert.equal(thread.agyTurnUsageMissed, false)
    assert.equal(thread.agySettledIdx, 1)

    // Turn 3 advances watermark normally.
    antigravity.beforeTurn(ctx, thread)
    assert.equal(thread.agyTurnBaseIdx, 1)

    // (C) WAL mode uncheckpointed writes (non-empty -wal while .db mtime stays old): usageRecords must detect and read them.
    const walPath = path.join(convDir, 'sess-wal.db')
    const walDb = new DatabaseSync(walPath)
    walDb.exec('PRAGMA journal_mode = WAL; PRAGMA wal_autocheckpoint = 0; CREATE TABLE steps (idx INTEGER PRIMARY KEY, metadata BLOB); CREATE TABLE gen_metadata (idx INTEGER PRIMARY KEY, data BLOB);')
    walDb.prepare('INSERT INTO steps VALUES (0, ?)').run(usageBlob(1000, 200))
    walDb.exec('PRAGMA wal_checkpoint(TRUNCATE)')
    const oldSec = (Date.now() - 10_000) / 1000
    fs.utimesSync(walPath, oldSec, oldSec)

    const scan1 = antigravity.usageRecords(ctx, null)
    assert.equal(scan1.records.filter((r) => r.sessionId === 'sess-wal').length, 1)

    // Append step 1 to WAL without checkpointing (.db mtime remains oldSec!).
    walDb.prepare('INSERT INTO steps VALUES (1, ?)').run(usageBlob(3000, 400))
    fs.utimesSync(walPath, oldSec, oldSec)
    assert.ok(fs.statSync(`${walPath}-wal`).size > 0, 'uncheckpointed -wal file has bytes')

    const scan2 = antigravity.usageRecords(ctx, scan1.cursor)
    const walRecs2 = scan2.records.filter((r) => r.sessionId === 'sess-wal')
    assert.equal(walRecs2.length, 1, 'usageRecords detects uncheckpointed WAL write even when .db mtime is unchanged')
    assert.equal(walRecs2[0].key, 'sess-wal:1')

    // Append step 2 immediately (potentially same millisecond mtimeMs, larger walSize).
    walDb.prepare('INSERT INTO steps VALUES (2, ?)').run(usageBlob(500, 100))
    const scan3 = antigravity.usageRecords(ctx, scan2.cursor)
    const walRecs3 = scan3.records.filter((r) => r.sessionId === 'sess-wal')
    assert.equal(walRecs3.length, 1, 'same-ms WAL growth is detected via walSize')
    assert.equal(walRecs3[0].key, 'sess-wal:2')
    walDb.close()
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

// ---------------------------------------------------------------------------
// CHAOS-AGY-12: step_type=17 state machine fixes
// ---------------------------------------------------------------------------

test('CHAOS-AGY-12: fatal STEP_ERROR beats prior RUNNING step, settled propagates to STEP_ERROR, and stepDone refreshes recovered workflow agents', () => {
  const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'agy-chaos12-')))
  const convDir = path.join(tmp, '.gemini', 'antigravity-cli', 'conversations')
  fs.mkdirSync(convDir, { recursive: true })
  const env = { HOME: tmp }
  const makeDb = (id, rows) => {
    const d = new DatabaseSync(path.join(convDir, `${id}.db`))
    d.exec('CREATE TABLE steps (idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, metadata BLOB, step_payload BLOB)')
    rows.forEach((r, i) => d.prepare('INSERT INTO steps (idx, step_type, status, step_payload) VALUES (?, ?, ?, ?)').run(i, r[0], r[1], r[2] ?? null))
    d.close()
  }

  try {
    const now = Date.now()

    // (A) Preceding uncollected RUNNING step (status=2) + terminal fatal STEP_ERROR (17) -> must report 'errored', NOT 'running'.
    makeDb('fatal-after-running', [
      [132, 2, null],
      [17, 3, Buffer.from('Fatal: Agent execution terminated due to error.', 'latin1')],
    ])
    assert.equal(antigravitySubagentState(env, 'fatal-after-running', { now }), 'errored')
    assert.equal(antigravityAgentFacts(env, 'fatal-after-running', { now })?.state, 'errored')

    // (B) Recent retriable STEP_ERROR ("API error (attempt 1)") with settled: true -> must report 'errored', NOT 'running'.
    makeDb('retry-settled', [
      [14, 3, null],
      [17, 3, Buffer.from('API error (attempt 1): transient network error', 'latin1')],
    ])
    assert.equal(antigravitySubagentState(env, 'retry-settled', { now }), 'running', 'unsettled recent retriable error stays running')
    assert.equal(antigravitySubagentState(env, 'retry-settled', { now, settled: true }), 'errored', 'settled retriable error reports errored')
    assert.equal(antigravityAgentFacts(env, 'retry-settled', { now, settled: true, workflow: true })?.state, 'errored', 'antigravityAgentFacts forwards settled to STEP_ERROR')

    // (C) Workflow agent recovered from error -> completed in the same cycle parent workflow entered STEP_STATUS_DONE (3).
    const runBefore = {
      id: 'call-wf',
      callId: 'wf',
      status: 'running',
      startedAt: 1000,
      sequence: 2,
      workflowProgress: [
        { type: 'workflow_phase', index: 0, title: 'Build' },
        {
          type: 'workflow_agent',
          index: 1,
          id: 'ag-rec',
          childId: 'ag-rec',
          label: 'Builder',
          phaseIndex: 0,
          phaseTitle: 'Build',
          state: 'error',
          error: 'Agent failed',
          startedAt: 1000,
          durationMs: 1500,
          tokens: 500,
          toolCalls: 1,
        },
      ],
    }
    const foundDone = {
      status: 3, // STEP_STATUS_DONE
      groups: [{ title: 'Build', agents: [{ id: 'ag-rec', label: 'Builder' }] }],
    }
    const afterDone = antigravityWorkflowFromProgress(
      runBefore,
      foundDone,
      () => ({ state: 'completed', tokens: 9000, toolCalls: 10, startedAt: 1000, lastAt: 8000 }),
      { time: 8500 },
    )
    assert.equal(afterDone.status, 'completed')
    const ag = afterDone.workflowProgress.find((e) => e.id === 'ag-rec')
    assert.equal(ag.state, 'done', 'recovered agent transitions from error -> done on stepDone')
    assert.equal('error' in ag, false, 'stale error removed')
    assert.equal(ag.tokens, 9000, 'final tokens refreshed on stepDone')
    assert.equal(ag.toolCalls, 10, 'final toolCalls refreshed on stepDone')
    assert.equal(ag.durationMs, 7000)
    assert.equal(afterDone.usage.totalTokens, 9000)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

// ---------------------------------------------------------------------------
// MAIN-11: keepLoaded protects native schedule timers/crons on unsubscribe
// ---------------------------------------------------------------------------

test('MAIN-11 (unit): keepLoaded tracks timer/cron schedules and clears on kill, DB finish, or host exit', () => {
  const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'agy-main11-unit-')))
  const convDir = path.join(tmp, '.gemini', 'antigravity-cli', 'conversations')
  fs.mkdirSync(convDir, { recursive: true })
  const ctx = { env: { HOME: tmp } }
  const dbFile = path.join(convDir, 'sess-sched-kl.db')

  try {
    const host = { exited: false }
    const thread = { id: 'sess-sched-kl', host }

    // 1. Recurring cron completes tool call immediately -> keepLoaded MUST still be true.
    antigravity.filterUpdate({ sessionUpdate: 'tool_call', toolCallId: 'cron_1', name: 'schedule', status: 'in_progress', rawInput: { CronExpression: '*/5 * * * *', Prompt: 'tick' } }, thread)
    antigravity.filterUpdate({ sessionUpdate: 'tool_call_update', toolCallId: 'cron_1', status: 'completed', content: [{ type: 'content', content: { type: 'text', text: 'TaskId: task-cron-1' } }] }, thread)
    assert.equal(antigravity.keepLoaded(thread), true, 'active recurring cron keeps thread loaded after tool call completes')

    // 2. manage_task(kill) removes it -> keepLoaded becomes false.
    antigravity.filterUpdate({ sessionUpdate: 'tool_call', toolCallId: 'kill_1', name: 'manage_task', status: 'completed', rawInput: { Action: 'kill', TaskId: 'task-cron-1' } }, thread)
    assert.equal(antigravity.keepLoaded(thread), false, 'killed schedule releases keepLoaded')

    // 3. One-shot timer observed running in DB -> stays loaded while running, released once DB transitions to 0.
    antigravity.filterUpdate({ sessionUpdate: 'tool_call', toolCallId: 'timer_1', name: 'schedule', status: 'completed', rawInput: { DurationSeconds: 120, Prompt: 'remind' } }, thread)
    let db = new DatabaseSync(dbFile)
    db.exec('CREATE TABLE steps (idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, step_payload BLOB)')
    db.prepare('INSERT INTO steps VALUES (0, 132, 2, ?), (1, 15, 3, NULL)').run(callBlob('timer_1', 'schedule'))
    db.close()
    antigravity.refreshBackground(ctx, thread, host)
    assert.equal(antigravity.keepLoaded(thread), true, 'running timer in DB stays loaded')

    db = new DatabaseSync(dbFile)
    db.prepare('UPDATE steps SET status = 3 WHERE idx = 0').run()
    db.close()
    antigravity.refreshBackground(ctx, thread, host)
    assert.equal(antigravity.keepLoaded(thread), false, 'finished timer in DB releases keepLoaded')

    // 4. Host exit clears keepLoaded.
    antigravity.filterUpdate({ sessionUpdate: 'tool_call', toolCallId: 'cron_2', name: 'schedule', status: 'completed', rawInput: { CronExpression: '0 * * * *', Prompt: 'hourly' } }, thread)
    assert.equal(antigravity.keepLoaded(thread), true)
    host.exited = true
    assert.equal(antigravity.keepLoaded(thread), false, 'exited host releases keepLoaded')
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('MAIN-11 (e2e serve): thread/unsubscribe keeps agy acp alive while native schedule is active and closes after manage_task kill', async () => {
  const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'agy-main11-e2e-')))
  const pidFile = path.join(tmp, 'agy.pid')
  const fakeBin = path.join(tmp, 'agy')

  fs.writeFileSync(fakeBin, `#!/usr/bin/env node
import fs from 'node:fs'
import readline from 'node:readline'
const send = (o) => process.stdout.write(JSON.stringify(o) + '\\n')
const update = (sid, u) => send({ jsonrpc: '2.0', method: 'session/update', params: { sessionId: sid, update: u } })
let sid = 'sess-keep-loaded'
readline.createInterface({ input: process.stdin }).on('line', (line) => {
  if (!line.trim()) return
  const m = JSON.parse(line)
  if (m.method === 'initialize') return send({ jsonrpc: '2.0', id: m.id, result: { protocolVersion: 1, agentCapabilities: { loadSession: true, sessionCapabilities: { close: {} } }, authMethods: [] } })
  if (m.method === 'session/new') {
    fs.writeFileSync(${JSON.stringify(pidFile)}, String(process.pid))
    return send({ jsonrpc: '2.0', id: m.id, result: { sessionId: sid } })
  }
  if (m.method === 'session/prompt') {
    const text = (m.params?.prompt ?? []).map((p) => p.text ?? '').join('')
    if (text.includes('create-cron')) {
      update(sid, { sessionUpdate: 'tool_call', toolCallId: 'sched_cron', name: 'schedule', status: 'in_progress', rawInput: { CronExpression: '*/5 * * * *', Prompt: 'check' } })
      update(sid, { sessionUpdate: 'tool_call_update', toolCallId: 'sched_cron', status: 'completed', content: [{ type: 'content', content: { type: 'text', text: 'Scheduled task_id: cron-42' } }] })
      update(sid, { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'Cron scheduled.' } })
      return send({ jsonrpc: '2.0', id: m.id, result: { stopReason: 'end_turn' } })
    }
    if (text.includes('kill-cron')) {
      update(sid, { sessionUpdate: 'tool_call', toolCallId: 'kill_cron', name: 'manage_task', status: 'completed', rawInput: { Action: 'kill', TaskId: 'cron-42' } })
      update(sid, { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'Cron cancelled.' } })
      return send({ jsonrpc: '2.0', id: m.id, result: { stopReason: 'end_turn' } })
    }
    return send({ jsonrpc: '2.0', id: m.id, result: { stopReason: 'end_turn' } })
  }
  if (m.id != null) send({ jsonrpc: '2.0', id: m.id, result: {} })
})
`, { mode: 0o755 })

  const toServer = new PassThrough(), toClient = new PassThrough(), notes = []
  const server = serve({
    input: toServer, output: toClient, adapter: antigravity, log: () => {},
    env: { PATH: process.env.PATH, HOME: tmp, CODE_DESKTOP_AGENT_BINARY: fakeBin, CODE_DESKTOP_AGENT_VERSION: '1.5.21', CODE_DESKTOP_BRIDGE_STATE: path.join(tmp, 'state') },
  })
  const client = new LineTransport(toClient, toServer, { onRequest: async () => ({}), onNotification: (m, p) => notes.push({ m, p }), log: () => {} })
  client.start()
  try {
    await client.call('initialize', {}, 30000)
    const { thread } = await client.call('thread/start', { cwd: tmp }, 30000)
    const t1 = await client.call('turn/start', { threadId: thread.id, input: [{ type: 'text', text: 'create-cron', text_elements: [] }] }, 30000)
    await waitFor(() => notes.some((n) => n.m === 'turn/completed' && n.p.turn.id === t1.turn.id))
    const hostPid = Number(fs.readFileSync(pidFile, 'utf8').trim())
    assert.ok(isAlive(hostPid), 'agy host process running')

    // Switching away triggers thread/unsubscribe: process MUST stay alive for active native schedule!
    const unsub1 = await client.call('thread/unsubscribe', { threadId: thread.id }, 30000)
    assert.equal(unsub1.status, 'unsubscribed')
    await new Promise((r) => setTimeout(r, 350))
    assert.equal(isAlive(hostPid), true, 'agy acp process must NOT be killed by thread/unsubscribe while schedule is active')

    // Cancel the schedule via manage_task(kill): subsequent thread/unsubscribe cleanly unloads the process.
    const t2 = await client.call('turn/start', { threadId: thread.id, input: [{ type: 'text', text: 'kill-cron', text_elements: [] }] }, 30000)
    await waitFor(() => notes.some((n) => n.m === 'turn/completed' && n.p.turn.id === t2.turn.id))
    await client.call('thread/unsubscribe', { threadId: thread.id }, 30000)
    await waitFor(() => !isAlive(hostPid), 5000)
  } finally {
    await server.shutdown()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('CHAOS-AGY-06 & AUDIT-R3-04 (e2e fallback): /compact usage_update preserved even without step_type=23, and resumes on Turn 2', async () => {
  const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'agy-compact-floor-')))
  const convDir = path.join(tmp, '.gemini', 'antigravity-cli', 'conversations')
  fs.mkdirSync(convDir, { recursive: true })
  const sid = 'c2-floor-sess'
  const dbPath = path.join(convDir, `${sid}.db`)

  const db = new DatabaseSync(dbPath)
  db.exec('CREATE TABLE steps (idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, metadata BLOB); CREATE TABLE gen_metadata (idx INTEGER PRIMARY KEY, data BLOB);')
  db.prepare('INSERT INTO steps VALUES (1, 15, 3, ?)').run(usageBlob(160_000, 13_000, 0))
  db.close()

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
const usageBlob = (u, o) => pb([[1, [[1, Math.floor(Date.now() / 1000)]]], [8, [[1, Math.floor(Date.now() / 1000) + 1]]], [9, [[2, u], [3, o]]]])
readline.createInterface({ input: process.stdin }).on('line', (line) => {
  if (!line.trim()) return
  const m = JSON.parse(line)
  if (m.method === 'initialize') return send({ jsonrpc: '2.0', id: m.id, result: { protocolVersion: 1, agentCapabilities: { loadSession: true }, authMethods: [] } })
  if (m.method === 'session/new') return send({ jsonrpc: '2.0', id: m.id, result: { sessionId: SID } })
  if (m.method === 'session/prompt') {
    const text = (m.params?.prompt ?? []).map((p) => p.text ?? '').join('')
    if (text.startsWith('/compact')) {
      // No step_type=23 written; only ACP usage_update sent.
      send({ jsonrpc: '2.0', method: 'session/update', params: { sessionId: SID, update: { sessionUpdate: 'usage_update', used: 12000, size: 1048576 } } })
      return send({ jsonrpc: '2.0', id: m.id, result: { stopReason: 'end_turn' } })
    }
    const d = new DatabaseSync(DB)
    d.prepare('INSERT INTO steps VALUES (2, 15, 3, ?)').run(usageBlob(19_000, 1_000))
    d.close()
    send({ jsonrpc: '2.0', method: 'session/update', params: { sessionId: SID, update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'Next reply.' } } } })
    return send({ jsonrpc: '2.0', id: m.id, result: { stopReason: 'end_turn' } })
  }
  if (m.id != null) send({ jsonrpc: '2.0', id: m.id, result: {} })
})
`, { mode: 0o755 })

  const toServer = new PassThrough(), toClient = new PassThrough(), notes = []
  const server = serve({
    input: toServer, output: toClient, adapter: antigravity, log: () => {},
    env: { PATH: process.env.PATH, HOME: tmp, CODE_DESKTOP_AGENT_BINARY: fakeBin, CODE_DESKTOP_AGENT_VERSION: '1.5.21', CODE_DESKTOP_BRIDGE_STATE: path.join(tmp, 'state') },
  })
  const client = new LineTransport(toClient, toServer, { onRequest: async () => ({}), onNotification: (m, p) => notes.push({ m, p }), log: () => {} })
  client.start()
  try {
    await client.call('initialize', {}, 30000)
    const { thread } = await client.call('thread/start', { cwd: tmp }, 30000)
    const m1 = notes.length
    await client.call('thread/compact/start', { threadId: thread.id }, 30000)
    await waitFor(() => notes.slice(m1).some((n) => n.m === 'turn/completed' && n.p.threadId === thread.id), 10_000)
    await new Promise((r) => setTimeout(r, 200))

    const compactVals = notes.slice(m1).filter((n) => n.m === 'thread/tokenUsage/updated' && n.p.threadId === thread.id).map((n) => n.p.tokenUsage?.last?.totalTokens)
    assert.equal(compactVals.includes(173000), false, `must not rebound to 173000 (${JSON.stringify(compactVals)})`)
    assert.equal(compactVals.at(-1), 12000)

    // Turn 2 writes idx=2 (20,000 tokens): contextUsage resumes reporting it.
    const m2 = notes.length
    const { turn: t2 } = await client.call('turn/start', { threadId: thread.id, input: [{ type: 'text', text: 'next', text_elements: [] }] }, 30000)
    await waitFor(() => notes.slice(m2).some((n) => n.m === 'turn/completed' && n.p.turn.id === t2.id), 10_000)
    await waitFor(() => notes.slice(m2).some((n) => n.m === 'thread/tokenUsage/updated' && n.p.tokenUsage?.last?.totalTokens === 20000), 5000)
  } finally {
    await server.shutdown()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('MAIN-11 + CHAOS-AGY-03 combined (e2e serve): active one-shot timer survives unsubscribe AND does not prematurely detach a slow Turn 2', async () => {
  const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'agy-m11-c03-')))
  const convDir = path.join(tmp, '.gemini', 'antigravity-cli', 'conversations')
  fs.mkdirSync(convDir, { recursive: true })
  const pidFile = path.join(tmp, 'agy.pid')
  const fakeBin = path.join(tmp, 'agy')

  fs.writeFileSync(fakeBin, `#!/usr/bin/env node
import fs from 'node:fs'
import readline from 'node:readline'
import { DatabaseSync } from 'node:sqlite'
const send = (o) => process.stdout.write(JSON.stringify(o) + '\\n')
const update = (sid, u) => send({ jsonrpc: '2.0', method: 'session/update', params: { sessionId: sid, update: u } })
const varint = (n) => { const out = []; do { let b = n % 128; n = Math.floor(n / 128); if (n) b |= 128; out.push(b) } while (n); return Buffer.from(out) }
const pb = (pairs) => Buffer.concat(pairs.map(([f, v]) => typeof v === 'number' ? Buffer.concat([varint(f * 8), varint(v)])
  : (() => { const body = Array.isArray(v) ? pb(v) : Buffer.from(v); return Buffer.concat([varint(f * 8 + 2), varint(body.length), body]) })()))
const callBlob = (id, name) => pb([[5, [[4, [[1, id], [2, name]]]]]])
const sid = 'sess-combo'
const dbFile = ${JSON.stringify(path.join(convDir, 'sess-combo.db'))}
readline.createInterface({ input: process.stdin }).on('line', (line) => {
  if (!line.trim()) return
  const m = JSON.parse(line)
  if (m.method === 'initialize') return send({ jsonrpc: '2.0', id: m.id, result: { protocolVersion: 1, agentCapabilities: { loadSession: true }, authMethods: [] } })
  if (m.method === 'session/new') {
    fs.writeFileSync(${JSON.stringify(pidFile)}, String(process.pid))
    return send({ jsonrpc: '2.0', id: m.id, result: { sessionId: sid } })
  }
  if (m.method === 'session/prompt') {
    const text = (m.params?.prompt ?? []).map((p) => p.text ?? '').join('')
    if (text.includes('set-timer')) {
      update(sid, { sessionUpdate: 'tool_call', toolCallId: 'timer_2m', name: 'schedule', status: 'in_progress', rawInput: { DurationSeconds: 120, Prompt: 'ping' } })
      update(sid, { sessionUpdate: 'tool_call_update', toolCallId: 'timer_2m', status: 'completed', content: [{ type: 'content', content: { type: 'text', text: 'TaskId: timer-120' } }] })
      update(sid, { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'Scheduled for 2 minutes.' } })
      const d = new DatabaseSync(dbFile)
      d.exec('CREATE TABLE IF NOT EXISTS steps (idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, step_payload BLOB)')
      d.prepare('INSERT OR REPLACE INTO steps VALUES (0, 132, 3, ?), (1, 15, 3, NULL)').run(callBlob('timer_2m', 'schedule'))
      d.close()
      return send({ jsonrpc: '2.0', id: m.id, result: { stopReason: 'end_turn' } })
    }
    setTimeout(() => {
      update(sid, { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'COMBO-TURN2-OK' } })
      send({ jsonrpc: '2.0', id: m.id, result: { stopReason: 'end_turn' } })
    }, 2600)
    return
  }
  if (m.id != null) send({ jsonrpc: '2.0', id: m.id, result: {} })
})
`, { mode: 0o755 })

  const toServer = new PassThrough(), toClient = new PassThrough(), notes = []
  const server = serve({
    input: toServer, output: toClient, adapter: antigravity, log: () => {},
    env: { PATH: process.env.PATH, HOME: tmp, CODE_DESKTOP_AGENT_BINARY: fakeBin, CODE_DESKTOP_AGENT_VERSION: '1.5.21', CODE_DESKTOP_BRIDGE_STATE: path.join(tmp, 'state') },
  })
  const client = new LineTransport(toClient, toServer, { onRequest: async () => ({}), onNotification: (m, p) => notes.push({ m, p }), log: () => {} })
  client.start()
  try {
    await client.call('initialize', {}, 30000)
    const { thread } = await client.call('thread/start', { cwd: tmp }, 30000)
    const t1 = await client.call('turn/start', { threadId: thread.id, input: [{ type: 'text', text: 'set-timer', text_elements: [] }] }, 30000)
    await waitFor(() => notes.some((n) => n.m === 'turn/completed' && n.p.turn.id === t1.turn.id))
    const hostPid = Number(fs.readFileSync(pidFile, 'utf8').trim())

    // 1. Unsubscribe keeps host alive while 2-minute timer is pending.
    await client.call('thread/unsubscribe', { threadId: thread.id }, 30000)
    await new Promise((r) => setTimeout(r, 300))
    assert.equal(isAlive(hostPid), true, 'host stays alive for pending 120s timer')

    // 2. Slow Turn 2 on the same session is NOT prematurely detached at ~2s despite active timer in agySchedules.
    const t2Start = Date.now()
    const t2 = await client.call('turn/start', { threadId: thread.id, input: [{ type: 'text', text: 'slow-question', text_elements: [] }] }, 30000)
    await waitFor(() => notes.some((n) => n.m === 'turn/completed' && n.p.turn.id === t2.turn.id), 10_000)
    assert.ok(Date.now() - t2Start >= 2400, 'slow Turn 2 completes naturally without premature detach')
    assert.ok(notes.some((n) => n.m === 'item/completed' && n.p.turnId === t2.turn.id && n.p.item?.text?.includes('COMBO-TURN2-OK')))
  } finally {
    await server.shutdown()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})
