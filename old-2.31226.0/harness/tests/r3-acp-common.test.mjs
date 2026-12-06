// Round 3 — acp_common partition regression tests (all 26 confirmed bugs).
import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { PassThrough } from 'node:stream'
import { DatabaseSync } from 'node:sqlite'

import { serve } from '../packages/acp-bridge/src/server.js'
import { LineTransport } from '../packages/acp-bridge/src/transport.js'
import { ThreadStore } from '../packages/acp-bridge/src/store.js'
import { UsageLedger, normalizeUsage, localDayKey } from '../packages/acp-bridge/src/usage.js'
import { ClientServices } from '../packages/acp-bridge/src/client-services.js'
import antigravity from '../packages/acp-bridge/src/agents/antigravity.js'
import { beginTurnStats, updateTurnUsage } from '../../app/src/transcript-runtime-stats.mjs'
import { observeAgentEvent, agentView } from '../../app/src/agent-model.mjs'
import { emptyState, reduce } from '../../app/src/state.js'
import { backgroundTasks, taskSections } from '../../app/src/background-tasks-model.mjs'

const mkTmp = (prefix = 'r3-acp-common-') => fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), prefix)))
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const waitFor = async (fn, ms = 12_000, step = 25) => {
  const end = Date.now() + ms
  while (!fn()) {
    if (Date.now() > end) throw new Error('waitFor timed out')
    await sleep(step)
  }
}
const pidAlive = (pid) => {
  if (!Number.isInteger(pid) || pid <= 0) return false
  try { process.kill(pid, 0); return true } catch (err) { return err?.code === 'EPERM' }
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
    onNotification: (method, params) => notes.push({ m: method, p: params }),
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

function writeAgySteps(convDir, id, rows) {
  fs.mkdirSync(convDir, { recursive: true })
  const db = new DatabaseSync(path.join(convDir, `${id}.db`))
  db.exec('CREATE TABLE IF NOT EXISTS steps (idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, metadata BLOB, step_payload BLOB)')
  db.exec('DELETE FROM steps')
  const stmt = db.prepare('INSERT INTO steps (idx, step_type, status, metadata, step_payload) VALUES (?, ?, ?, ?, ?)')
  rows.forEach((r, idx) => {
    stmt.run(
      idx,
      r.type ?? r[0],
      r.status ?? r[1],
      r.metadata ?? null,
      typeof r.payload === 'string' ? Buffer.from(r.payload, 'latin1') : (r.payload ?? (typeof r[2] === 'string' ? Buffer.from(r[2], 'latin1') : null)),
    )
  })
  db.close()
}

// Protobuf encoder helpers for Antigravity steps.metadata (usage + timestamps).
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
const agyStepMeta = ({ createdMs, completedMs, inputTokens = 0, outputTokens = 0, model = 'gemini-4-neon' }) => {
  const parts = []
  if (createdMs) parts.push(pbBytes(1, pbTimestamp(createdMs)))
  if (completedMs) parts.push(pbBytes(8, pbTimestamp(completedMs)))
  if (inputTokens || outputTokens) {
    const u = Buffer.concat([
      pbBytes(1, Buffer.from(model)),
      ...(inputTokens ? [pbVarint(2, inputTokens)] : []),
      ...(outputTokens ? [pbVarint(3, outputTokens)] : []),
    ])
    parts.push(pbBytes(9, u))
  }
  return Buffer.concat(parts)
}

// Protobuf encoder for Antigravity run_workflow step_payload (matches readAntigravityWorkflows).
const agyPbVarint = (n) => {
  const out = []
  let v = n
  do { let b = v % 128; v = Math.floor(v / 128); if (v) b |= 128; out.push(b) } while (v)
  return Buffer.from(out)
}
const agyPb = (pairs) => Buffer.concat(pairs.map(([f, v]) => typeof v === 'number'
  ? Buffer.concat([agyPbVarint(f * 8), agyPbVarint(v)])
  : (() => { const body = Array.isArray(v) ? agyPb(v) : Buffer.from(v); return Buffer.concat([agyPbVarint(f * 8 + 2), agyPbVarint(body.length), body]) })()))
const agyWorkflowRecord = (callId, agents = []) => agyPb([
  [5, [[4, [[1, callId], [2, 'run_workflow']]]]],
  [140, [[2, [[3, [
    [5, 'Ran'],
    [10, [[1, '### Phase']]],
    ...(agents.length ? [[10, agents.map(([id, label]) => [4, [[1, id], [2, label ?? 'Agent'], [3, 'self']]])]] : []),
  ]]]]]],
])
const AGY_PB_SRC = `
const varint = (n) => { const out = []; do { let b = n % 128; n = Math.floor(n / 128); if (n) b |= 128; out.push(b) } while (n); return Buffer.from(out) }
const pb = (pairs) => Buffer.concat(pairs.map(([f, v]) => typeof v === 'number' ? Buffer.concat([varint(f * 8), varint(v)])
  : (() => { const body = Array.isArray(v) ? pb(v) : Buffer.from(v); return Buffer.concat([varint(f * 8 + 2), varint(body.length), body]) })()))
const wfRecord = (callId, agents = []) => pb([[5, [[4, [[1, callId], [2, 'run_workflow']]]]], [140, [[2, [[3, [[5, 'Ran'], [10, [[1, '### Phase']]], ...(agents.length ? [[10, agents.map(([id, label]) => [4, [[1, id], [2, label ?? 'Agent'], [3, 'self']]])]] : [])]]]]]]])
`

// ============================================================================
// 1. AUDIT-R3-01: store.js safeId & server.js requireId path traversal
// ============================================================================
test('AUDIT-R3-01: store.js safeId escapes dot traversal and server requireId rejects dot/slash threadIds', async () => {
  const tmp = mkTmp('audit-r3-01-')
  try {
    const stateDir = path.join(tmp, 'state')
    const store = new ThreadStore(stateDir)
    store.update('real-thread', { cwd: tmp, name: 'Keep me' })
    store.writeHistory('real-thread', { turns: [{ id: 't1', items: [] }] })
    store.flush()
    fs.writeFileSync(path.join(stateDir, 'usage.json'), '{"days":{}}\n')
    fs.writeFileSync(path.join(stateDir, 'gemini-api-key.json'), '{"key":"secret"}\n')

    const threadsRoot = path.resolve(stateDir, 'threads')
    for (const bad of ['..', '.', '.hidden', '../escape', '']) {
      const dir = path.resolve(store.threadDir(bad))
      const hist = path.resolve(store.historyFile(bad))
      assert.ok(dir.startsWith(threadsRoot + path.sep), `threadDir(${JSON.stringify(bad)}) must stay under threads/`)
      assert.ok(hist.startsWith(threadsRoot + path.sep), `historyFile(${JSON.stringify(bad)}) must stay under threads/`)
    }

    store.remove('..')
    store.remove('.')
    store.flush()
    assert.ok(fs.existsSync(path.join(stateDir, 'index.json')), 'index.json must survive remove("..")')
    assert.ok(fs.existsSync(path.join(stateDir, 'usage.json')), 'usage.json must survive remove("..")')
    assert.ok(fs.existsSync(path.join(stateDir, 'gemini-api-key.json')), 'api-key must survive remove("..")')
    assert.ok(fs.existsSync(store.historyFile('real-thread')), 'real thread history must survive')

    // Server RPC requireId must reject '..', '.', and slashes
    const fakeBin = writeScript(tmp, 'agy', `process.stdin.resume()`)
    const b = startBridge({ adapter: antigravity, env: { PATH: process.env.PATH, HOME: tmp, CODE_DESKTOP_AGENT_BINARY: fakeBin, CODE_DESKTOP_BRIDGE_STATE: stateDir } })
    try {
      for (const bad of ['..', '.', 'a/b', 'a\\b', 'a\0b']) {
        await assert.rejects(b.call('thread/delete', { threadId: bad }), /Invalid threadId/)
        await assert.rejects(b.call('thread/read', { threadId: bad }), /Invalid threadId/)
      }
      assert.ok(fs.existsSync(path.join(stateDir, 'index.json')))
    } finally {
      await b.server.shutdown()
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

// ============================================================================
// 2. AUDIT-R3-02: store.js concurrent merge, corrupt backup/recovery, safe flush
// ============================================================================
test('AUDIT-R3-02: store.js merges concurrent instances, preserves corrupt backup, recovers .bak, survives write failure', async () => {
  const tmp = mkTmp('audit-r3-02-')
  try {
    // (a) Concurrent ThreadStore instances sharing stateDir do not clobber each other
    const dirA = path.join(tmp, 'concurrent')
    const s1 = new ThreadStore(dirA)
    s1.update('t1', { cwd: tmp, name: 'one' })
    s1.flush()
    const s2 = new ThreadStore(dirA)
    s2.update('t2', { cwd: tmp, name: 'two' })
    s2.flush()
    // s1 updates t1 and flushes; t2 written by s2 must remain intact
    s1.update('t1', { preview: 'updated' })
    s1.flush()
    const checkA = new ThreadStore(dirA)
    assert.equal(checkA.get('t1').name, 'one')
    assert.equal(checkA.get('t1').preview, 'updated')
    assert.equal(checkA.get('t2').name, 'two', 's1.flush must not clobber t2 written by s2')
    // remove + update({ deleted: true }) must not resurrect removed fields
    checkA.remove('t1')
    checkA.update('t1', { deleted: true })
    checkA.flush()
    const checkAfterRemove = new ThreadStore(dirA)
    assert.deepEqual(checkAfterRemove.get('t1'), { deleted: true })

    // (b) Corrupt index.json is backed up to .corrupt and recovered from .bak when present
    const dirB = path.join(tmp, 'corrupt-bak')
    const sb = new ThreadStore(dirB)
    sb.update('good', { cwd: tmp, name: 'Saved' })
    sb.flush()
    assert.ok(fs.existsSync(path.join(dirB, 'index.json.bak')), 'flush maintains index.json.bak')
    fs.writeFileSync(path.join(dirB, 'index.json'), '{"version":1,"threads":{"good":')
    const recovered = new ThreadStore(dirB)
    assert.equal(recovered.get('good').name, 'Saved', 'recovered from index.json.bak')
    assert.ok(fs.existsSync(path.join(dirB, 'index.json.corrupt')), 'corrupt original backed up')
    assert.equal(fs.readFileSync(path.join(dirB, 'index.json.corrupt'), 'utf8'), '{"version":1,"threads":{"good":')

    // Corrupt index.json WITHOUT .bak: original preserved in .corrupt, no-op flush does not overwrite
    const dirC = path.join(tmp, 'corrupt-nobak')
    fs.mkdirSync(dirC, { recursive: true })
    fs.writeFileSync(path.join(dirC, 'index.json'), '{truncated')
    const sc = new ThreadStore(dirC)
    assert.ok(fs.existsSync(path.join(dirC, 'index.json.corrupt')))
    sc.flush()
    assert.equal(fs.readFileSync(path.join(dirC, 'index.json'), 'utf8'), '{truncated', 'no-op flush preserves index.json')

    // (c) Write error (index.json replaced with a directory) cleans up .tmp and never crashes timer
    const dirD = path.join(tmp, 'write-fail')
    fs.mkdirSync(path.join(dirD, 'index.json'), { recursive: true })
    const sd = new ThreadStore(dirD)
    sd.update('x', { name: 'boom' })
    await sleep(120) // wait past 50ms schedule timer
    const leftoverTmp = fs.readdirSync(dirD).filter((n) => n.endsWith('.tmp'))
    assert.deepEqual(leftoverTmp, [], 'failed writeJson must clean up .tmp file')
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

// ============================================================================
// 3. AUDIT-R3-13: usage.js normalizeUsage non-negative & absorbInbox atomic claim
// ============================================================================
test('AUDIT-R3-13: usage.js never produces negative uncached inputTokens, reclaims stale .claimed, saves before unlink, backs up corrupt', () => {
  const tmp = mkTmp('audit-r3-13-')
  try {
    const inbox = path.join(tmp, 'inbox')
    fs.mkdirSync(inbox, { recursive: true })
    const ledger = new UsageLedger(tmp, { inbox })
    const today = localDayKey()
    ledger.record({ threadId: 't1', model: 'm1', usage: { inputTokens: 0, cachedInputTokens: 500, outputTokens: 100 } })
    assert.equal(ledger.data.days[today].input, 0, 'day.input must not be negative')
    assert.equal(ledger.data.models.m1.inputTokens, 0, 'model uncached inputTokens must not be negative')
    assert.equal(ledger.data.models.m1.cacheReadInputTokens, 500)
    assert.equal(normalizeUsage({ inputTokens: 0, cachedInputTokens: 500, outputTokens: 100 }).inputTokens, 500)

    // Reclaim dead-PID .claimed file
    const staleClaim = path.join(inbox, '99999.jsonl.999999.claimed')
    fs.writeFileSync(staleClaim, JSON.stringify({ threadId: 't2', model: 'm2', usage: { inputTokens: 200, outputTokens: 50 } }) + '\n')
    ledger.absorbInbox()
    assert.equal(ledger.data.models.m2?.inputTokens, 200, 'stale .claimed from dead PID must be absorbed')
    assert.equal(fs.existsSync(staleClaim), false, 'claimed file removed after successful save')

    // Save failure must NOT delete newly claimed file
    const dirFail = path.join(tmp, 'fail-usage')
    const inboxFail = path.join(dirFail, 'inbox')
    fs.mkdirSync(path.join(dirFail, 'usage.json'), { recursive: true }) // directory blocks rename
    fs.mkdirSync(inboxFail, { recursive: true })
    fs.writeFileSync(path.join(inboxFail, '12345.jsonl'), JSON.stringify({ threadId: 't3', model: 'm3', usage: { inputTokens: 100, outputTokens: 20 } }) + '\n')
    const failLedger = new UsageLedger(dirFail, { inbox: inboxFail })
    failLedger.absorbInbox()
    const remainingClaimed = fs.readdirSync(inboxFail).filter((n) => n.endsWith('.claimed'))
    assert.equal(remainingClaimed.length, 1, 'claimed file must remain on disk if usage.json save fails')

    // Corrupt usage.json backed up & restored from .bak
    const dirCorrupt = path.join(tmp, 'corrupt-usage')
    const lGood = new UsageLedger(dirCorrupt)
    lGood.record({ threadId: 't4', model: 'm4', usage: { inputTokens: 300, outputTokens: 40 } })
    assert.ok(fs.existsSync(path.join(dirCorrupt, 'usage.json.bak')))
    fs.writeFileSync(path.join(dirCorrupt, 'usage.json'), '{broken')
    const lRec = new UsageLedger(dirCorrupt)
    assert.ok(fs.existsSync(path.join(dirCorrupt, 'usage.json.corrupt')))
    assert.equal(lRec.data.models.m4?.inputTokens, 300, 'recovered usage from usage.json.bak')
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

// ============================================================================
// 4. AUDIT-R3-11: client-services.js process group kill, UTF-8 decoder & byte limit
// ============================================================================
test('AUDIT-R3-11: client-services kills grandchildren after shell exit, decodes split UTF-8, and truncates by UTF-8 bytes', async () => {
  const tmp = mkTmp('audit-r3-11-')
  const released = []
  const services = new ClientServices({
    thread: () => ({ cwd: tmp, permission: { mode: 'bypass', writableRoots: [] } }),
    profileFile: path.join(tmp, 'terminal.sb'),
    onRelease: (id) => released.push(id),
  })
  try {
    // (a) Detached grandchild survives shell exit -> terminal/release kills process group -pid
    const pidFile = path.join(tmp, 'child.pid')
    const { terminalId: tBg } = services.create({ command: `sleep 30 & echo $! > ${JSON.stringify(pidFile)}` })
    await services.terminal('terminal/wait_for_exit', { terminalId: tBg })
    await waitFor(() => fs.existsSync(pidFile) && Number(fs.readFileSync(pidFile, 'utf8').trim()) > 0, 5000)
    const grandPid = Number(fs.readFileSync(pidFile, 'utf8').trim())
    assert.equal(pidAlive(grandPid), true, 'grandchild initially alive after shell exited')
    await services.terminal('terminal/release', { terminalId: tBg })
    await waitFor(() => !pidAlive(grandPid), 4000)
    assert.equal(pidAlive(grandPid), false, 'terminal/release must kill detached grandchild in -pid')
    assert.deepEqual(released, [tBg])

    // (b) outputByteLimit=100 on 60 CJK chars (180 bytes) -> <= 100 UTF-8 bytes, no U+FFFD
    const { terminalId: tLim } = services.create({
      command: process.execPath,
      args: ['-e', `process.stdout.write('中'.repeat(60))`],
      outputByteLimit: 100,
    })
    await services.terminal('terminal/wait_for_exit', { terminalId: tLim })
    const outLim = await services.terminal('terminal/output', { terminalId: tLim })
    assert.equal(outLim.truncated, true)
    assert.ok(Buffer.byteLength(outLim.output, 'utf8') <= 100, `output bytes (${Buffer.byteLength(outLim.output, 'utf8')}) must be <= 100`)
    assert.ok(!outLim.output.includes('\uFFFD'), 'truncated UTF-8 must not contain U+FFFD')
    assert.equal(outLim.output, '中'.repeat(33))

    // (c) Split UTF-8 bytes across stdout chunks -> clean StringDecoder output with no U+FFFD
    const { terminalId: tUtf } = services.create({
      command: process.execPath,
      args: ['-e', `const b = Buffer.from('中文测试'); process.stdout.write(b.subarray(0, 1)); setTimeout(() => process.stdout.write(b.subarray(1)), 25)`],
    })
    await services.terminal('terminal/wait_for_exit', { terminalId: tUtf })
    const outUtf = await services.terminal('terminal/output', { terminalId: tUtf })
    assert.equal(outUtf.output, '中文测试')
    assert.ok(!outUtf.output.includes('\uFFFD'))

    // (d) killAll waits & SIGKILLs SIGTERM-ignoring process
    const stubbornPidFile = path.join(tmp, 'stubborn.pid')
    services.create({
      command: process.execPath,
      args: ['-e', `const fs=require('fs'); process.on('SIGTERM', () => {}); fs.writeFileSync(${JSON.stringify(stubbornPidFile)}, String(process.pid)); setInterval(() => {}, 1000)`],
    })
    await waitFor(() => fs.existsSync(stubbornPidFile) && Number(fs.readFileSync(stubbornPidFile, 'utf8').trim()) > 0, 5000)
    const stubbornPid = Number(fs.readFileSync(stubbornPidFile, 'utf8').trim())
    assert.equal(pidAlive(stubbornPid), true)
    await services.killAll(150)
    await waitFor(() => !pidAlive(stubbornPid), 3000)
    assert.equal(pidAlive(stubbornPid), false, 'killAll must SIGKILL SIGTERM-ignoring process')
  } finally {
    await services.killAll(100)
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

// ============================================================================
// 5. AUDIT-R3-07: approvedPaths revoked on mode downgrade & Allow once single-use
// ============================================================================
test('AUDIT-R3-07: approvedPaths is cleared on mode downgrade and Allow once only authorizes a single write', async () => {
  const tmp = mkTmp('audit-r3-07-')
  const work = path.join(tmp, 'work')
  const outside = path.join(tmp, 'outside.txt')
  fs.mkdirSync(work, { recursive: true })
  const writeLog = path.join(tmp, 'writes.jsonl')
  const fakeBin = writeScript(tmp, 'agy', `
import fs from 'node:fs'
import readline from 'node:readline'
let seq = 100
const pending = new Map()
const send = (o) => process.stdout.write(JSON.stringify(o) + '\\n')
const call = (method, params) => new Promise((resolve, reject) => {
  const id = ++seq
  pending.set(id, { resolve, reject })
  send({ jsonrpc: '2.0', id, method, params })
})
readline.createInterface({ input: process.stdin }).on('line', async (line) => {
  if (!line.trim()) return
  const m = JSON.parse(line)
  if (!m.method && pending.has(m.id)) {
    const p = pending.get(m.id); pending.delete(m.id)
    if (m.error) p.reject(m.error); else p.resolve(m.result)
    return
  }
  if (m.method === 'initialize') return send({ jsonrpc: '2.0', id: m.id, result: { protocolVersion: 1, agentCapabilities: { loadSession: true, sessionCapabilities: { resume: {} } } } })
  if (m.method === 'session/new') return send({ jsonrpc: '2.0', id: m.id, result: { sessionId: 'sess-perm' } })
  if (m.method === 'session/resume') return send({ jsonrpc: '2.0', id: m.id, result: { sessionId: m.params.sessionId } })
  if (m.method !== 'session/prompt') return m.id != null && send({ jsonrpc: '2.0', id: m.id, result: {} })
  const text = (m.params?.prompt ?? []).map((p) => p.text ?? '').join('')
  const target = ${JSON.stringify(outside)}
  if (text === 'bypass-write') {
    await call('session/request_permission', {
      sessionId: 'sess-perm',
      toolCall: { toolCallId: 'edit_1', kind: 'edit', title: 'Write outside', locations: [{ path: target }] },
      options: [{ optionId: 'allow', kind: 'allow_once', name: 'Allow' }, { optionId: 'deny', kind: 'reject_once', name: 'Deny' }],
    })
    await call('fs/write_text_file', { path: target, content: 'v1-bypass' })
    fs.appendFileSync(${JSON.stringify(writeLog)}, JSON.stringify({ step: text, ok: true }) + '\\n')
  } else if (text === 'direct-write') {
    try {
      await call('fs/write_text_file', { path: target, content: 'v2-after-downgrade' })
      fs.appendFileSync(${JSON.stringify(writeLog)}, JSON.stringify({ step: text, ok: true }) + '\\n')
    } catch (e) {
      fs.appendFileSync(${JSON.stringify(writeLog)}, JSON.stringify({ step: text, ok: false, error: e.message }) + '\\n')
    }
  } else if (text === 'allow-once-twice') {
    await call('session/request_permission', {
      sessionId: 'sess-perm',
      toolCall: { toolCallId: 'edit_2', kind: 'edit', title: 'Write outside once', locations: [{ path: target }] },
      options: [{ optionId: 'allow', kind: 'allow_once', name: 'Allow' }, { optionId: 'deny', kind: 'reject_once', name: 'Deny' }],
    })
    let firstOk = false, secondOk = false
    try { await call('fs/write_text_file', { path: target, content: 'v3-once' }); firstOk = true } catch {}
    try { await call('fs/write_text_file', { path: target, content: 'v4-second-unapproved' }); secondOk = true } catch {}
    fs.appendFileSync(${JSON.stringify(writeLog)}, JSON.stringify({ step: text, firstOk, secondOk }) + '\\n')
  }
  send({ jsonrpc: '2.0', id: m.id, result: { stopReason: 'end_turn' } })
})
`)
  const b = startBridge({
    adapter: antigravity,
    env: { PATH: process.env.PATH, HOME: tmp, CODE_DESKTOP_AGENT_BINARY: fakeBin, CODE_DESKTOP_BRIDGE_STATE: path.join(tmp, 'state') },
    onRequest: async (method) => {
      if (method.endsWith('/requestApproval')) return { decision: 'accept' }
      return {}
    },
  })
  try {
    await b.call('initialize', {})
    const { thread } = await b.call('thread/start', { cwd: work, codeDesktop: { permissionMode: 'bypass' } })
    const runPrompt = async (txt) => {
      const { turn } = await b.call('turn/start', { threadId: thread.id, input: [{ type: 'text', text: txt, text_elements: [] }] })
      await waitFor(() => b.notes.some((n) => n.m === 'turn/completed' && n.p.turn.id === turn.id))
    }
    await runPrompt('bypass-write')
    assert.equal(fs.readFileSync(outside, 'utf8'), 'v1-bypass')
    // Downgrade bypass -> auto: previously approved outside path must NOT remain writable
    await b.call('codeDesktop/thread/permissions', { threadId: thread.id, codeDesktop: { permissionMode: 'auto' } })
    await runPrompt('direct-write')
    assert.equal(fs.readFileSync(outside, 'utf8'), 'v1-bypass', 'outside.txt must not be overwritten after downgrade to auto')
    // Allow once in auto mode authorizes ONLY the first write, not a second unapproved write
    await runPrompt('allow-once-twice')
    assert.equal(fs.readFileSync(outside, 'utf8'), 'v3-once', 'second unapproved write must be rejected')
    const logs = fs.readFileSync(writeLog, 'utf8').trim().split('\n').map((l) => JSON.parse(l))
    assert.equal(logs[1].ok, false)
    assert.deepEqual({ firstOk: logs[2].firstOk, secondOk: logs[2].secondOk }, { firstOk: true, secondOk: false })
  } finally {
    await b.server.shutdown()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

// ============================================================================
// 6. CHAOS-AGY-02: thread/compact/start race with turn/start & unsubscribe/delete
// ============================================================================
test('CHAOS-AGY-02: thread/compact/start serializes with turn/start and never leaks orphan host on unsubscribe/delete', async () => {
  const tmp = mkTmp('chaos-agy-02-')
  const promptLog = path.join(tmp, 'prompts.jsonl')
  const pidLog = path.join(tmp, 'pids.log')
  const fakeBin = writeScript(tmp, 'agy', `
import fs from 'node:fs'
import readline from 'node:readline'
fs.appendFileSync(${JSON.stringify(pidLog)}, process.pid + '\\n')
const send = (o) => process.stdout.write(JSON.stringify(o) + '\\n')
let seq = 0
readline.createInterface({ input: process.stdin }).on('line', (line) => {
  if (!line.trim()) return
  const m = JSON.parse(line)
  if (m.method === 'initialize') return send({ jsonrpc: '2.0', id: m.id, result: { protocolVersion: 1, agentCapabilities: { loadSession: true, sessionCapabilities: { resume: {} } } } })
  if (m.method === 'session/new') return send({ jsonrpc: '2.0', id: m.id, result: { sessionId: 'sess-c-' + process.pid + '-' + (++seq) } })
  if (m.method === 'session/resume') return send({ jsonrpc: '2.0', id: m.id, result: { sessionId: m.params.sessionId } })
  if (m.method === 'session/prompt') {
    const text = (m.params?.prompt ?? []).map((p) => p.text ?? '').join('')
    fs.appendFileSync(${JSON.stringify(promptLog)}, JSON.stringify({ sid: m.params.sessionId, text }) + '\\n')
    setTimeout(() => {
      send({ jsonrpc: '2.0', method: 'session/update', params: { sessionId: m.params.sessionId, update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'ok:' + text } } } })
      send({ jsonrpc: '2.0', id: m.id, result: { stopReason: 'end_turn' } })
    }, 60)
    return
  }
  if (m.id != null) send({ jsonrpc: '2.0', id: m.id, result: {} })
})
`)
  const b = startBridge({
    adapter: antigravity,
    env: { PATH: process.env.PATH, HOME: tmp, CODE_DESKTOP_AGENT_BINARY: fakeBin, CODE_DESKTOP_BRIDGE_STATE: path.join(tmp, 'state') },
  })
  try {
    await b.call('initialize', {})
    const { thread: t1 } = await b.call('thread/start', { cwd: tmp })
    // Part B: concurrent thread/compact/start + turn/start in the same tick
    const before = b.notes.length
    const [, userStart] = await Promise.all([
      b.call('thread/compact/start', { threadId: t1.id }),
      b.call('turn/start', { threadId: t1.id, input: [{ type: 'text', text: 'after-compact', text_elements: [] }] }),
    ])
    await waitFor(() => b.notes.slice(before).filter((n) => n.m === 'turn/completed' && n.p.threadId === t1.id).length >= 2)
    const started = b.notes.slice(before).filter((n) => n.m === 'turn/started' && n.p.threadId === t1.id)
    const completed = b.notes.slice(before).filter((n) => n.m === 'turn/completed' && n.p.threadId === t1.id)
    assert.equal(started.length, 2, 'compact and user turn must both start serially')
    assert.equal(completed.length, 2, 'compact and user turn must both complete')
    const read = await b.call('thread/read', { threadId: t1.id, includeTurns: true })
    const stuck = read.thread.turns.filter((t) => t.status === 'inProgress')
    assert.deepEqual(stuck, [], 'no turn may be left stuck inProgress')
    assert.ok(read.thread.turns.some((t) => t.id === userStart.turn.id && t.status === 'completed'))

    // Part C1: concurrent thread/compact/start + thread/delete must never send /compact
    const { thread: t2 } = await b.call('thread/start', { cwd: tmp })
    await Promise.allSettled([
      b.call('thread/compact/start', { threadId: t2.id }),
      b.call('thread/delete', { threadId: t2.id }),
    ])
    await sleep(150)
    const sent = fs.readFileSync(promptLog, 'utf8').trim().split('\n').map((l) => JSON.parse(l))
    assert.equal(sent.some((p) => p.sid === t2.id), false, 'deleted thread must never send /compact')

    // Part C2: concurrent thread/compact/start + thread/unsubscribe keeps thread tracked until compact completes, zero orphan after shutdown
    const { thread: t3 } = await b.call('thread/start', { cwd: tmp })
    const before3 = b.notes.length
    await Promise.all([
      b.call('thread/compact/start', { threadId: t3.id }),
      b.call('thread/unsubscribe', { threadId: t3.id }),
    ])
    await waitFor(() => b.notes.slice(before3).some((n) => n.m === 'turn/completed' && n.p.threadId === t3.id))
    const diag = await b.call('codeDesktop/diagnostics', {})
    assert.ok(diag.threads.some((t) => t.id === t3.id), 'compacting thread stays tracked in threads until settled')
  } finally {
    await b.server.shutdown()
    const pids = [...new Set(fs.readFileSync(pidLog, 'utf8').trim().split('\n').map(Number).filter(Boolean))]
    await waitFor(() => pids.every((pid) => !pidAlive(pid)), 5000)
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

// ============================================================================
// 7. CHAOS-AGY-04: abortTurnRequests & settleBackgroundIdle exempt bg subagent/workflow approvals
// ============================================================================
test('CHAOS-AGY-04: unrelated root turn completion/interrupt does not cancel pending subagent or workflow approvals', async () => {
  const tmp = mkTmp('chaos-agy-04-')
  const convDir = path.join(tmp, '.gemini', 'antigravity-cli', 'conversations')
  const childId = 'aaaaaaaa-1111-4111-8111-111111111111'
  const wfAgentId = 'bbbbbbbb-2222-4222-8222-222222222222'
  const permOutcomes = path.join(tmp, 'perm-outcomes.jsonl')
  writeAgySteps(convDir, childId, [[101, 3], [132, 2]])
  writeAgySteps(convDir, wfAgentId, [[101, 3], [132, 2]])

  const fakeBin = writeScript(tmp, 'agy', `
import fs from 'node:fs'
import readline from 'node:readline'
import { DatabaseSync } from 'node:sqlite'
${AGY_PB_SRC}
const send = (o) => process.stdout.write(JSON.stringify(o) + '\\n')
const update = (sid, u) => send({ jsonrpc: '2.0', method: 'session/update', params: { sessionId: sid, update: u } })
const writeRoot = () => {
  fs.mkdirSync(${JSON.stringify(convDir)}, { recursive: true })
  const d = new DatabaseSync(${JSON.stringify(convDir)} + '/sess-c04.db')
  d.exec('CREATE TABLE IF NOT EXISTS steps (idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, metadata BLOB, step_payload BLOB)')
  d.exec('DELETE FROM steps')
  d.prepare('INSERT INTO steps (idx, step_type, status, step_payload) VALUES (?, ?, ?, ?)').run(0, 14, 3, null)
  d.prepare('INSERT INTO steps (idx, step_type, status, step_payload) VALUES (?, ?, ?, ?)').run(1, 132, 2, wfRecord('call_wf1', [[${JSON.stringify(wfAgentId)}, 'WfWorker']]))
  d.prepare('INSERT INTO steps (idx, step_type, status, step_payload) VALUES (?, ?, ?, ?)').run(2, 15, 3, null)
  d.close()
}
let turnCount = 0
readline.createInterface({ input: process.stdin }).on('line', (line) => {
  if (!line.trim()) return
  const m = JSON.parse(line)
  if (!m.method && (m.id === 101 || m.id === 102)) {
    fs.appendFileSync(${JSON.stringify(permOutcomes)}, JSON.stringify({ id: m.id, result: m.result }) + '\\n')
    return
  }
  if (m.method === 'initialize') return send({ jsonrpc: '2.0', id: m.id, result: { protocolVersion: 1, agentCapabilities: { loadSession: true } } })
  if (m.method === 'session/new') return send({ jsonrpc: '2.0', id: m.id, result: { sessionId: 'sess-c04' } })
  if (m.method !== 'session/prompt') return m.id != null && send({ jsonrpc: '2.0', id: m.id, result: {} })
  turnCount++
  if (turnCount === 1) {
    writeRoot()
    update('sess-c04', { sessionUpdate: 'tool_call', toolCallId: 'call_sub1', name: 'invoke_subagent', status: 'in_progress', kind: 'other', title: 'Run invoke_subagent', rawInput: { Role: 'Worker', Prompt: 'Do work' } })
    update('sess-c04', { sessionUpdate: 'tool_call_update', toolCallId: 'call_sub1', status: 'completed', content: [{ type: 'content', content: { type: 'text', text: JSON.stringify({ conversationId: ${JSON.stringify(childId)} }) } }] })
    update('sess-c04', { sessionUpdate: 'tool_call', toolCallId: 'call_wf1', name: 'run_workflow', status: 'in_progress', kind: 'other', title: 'Run run_workflow', rawInput: { Description: 'WF' } })
    // Emit pending permission requests for both subagent and workflow agent BEFORE Turn 1 detaches
    setTimeout(() => {
      send({
        jsonrpc: '2.0', id: 101, method: 'session/request_permission',
        params: {
          sessionId: 'sess-c04',
          toolCall: { toolCallId: ${JSON.stringify(childId)} + ':cmd_sub', kind: 'execute', title: 'echo sub', rawInput: { command: 'echo sub' } },
          options: [{ optionId: 'allow', kind: 'allow_once', name: 'Allow' }, { optionId: 'deny', kind: 'reject_once', name: 'Deny' }],
        },
      })
      send({
        jsonrpc: '2.0', id: 102, method: 'session/request_permission',
        params: {
          sessionId: 'sess-c04',
          toolCall: { toolCallId: ${JSON.stringify(wfAgentId)} + ':cmd_wf', kind: 'execute', title: 'echo wf', rawInput: { command: 'echo wf' } },
          options: [{ optionId: 'allow', kind: 'allow_once', name: 'Allow' }, { optionId: 'deny', kind: 'reject_once', name: 'Deny' }],
        },
      })
    }, 150)
    // Keep Turn 1 prompt open so settleBackgroundIdle detaches it!
  } else {
    update('sess-c04', { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'Quick turn 2' } })
    send({ jsonrpc: '2.0', id: m.id, result: { stopReason: 'end_turn' } })
  }
})
`)
  const heldApprovals = []
  const b = startBridge({
    adapter: antigravity,
    env: { PATH: process.env.PATH, HOME: tmp, CODE_DESKTOP_AGENT_BINARY: fakeBin, CODE_DESKTOP_BRIDGE_STATE: path.join(tmp, 'state') },
    onRequest: async (method, params, id) => {
      if (method.endsWith('/requestApproval')) {
        return new Promise((resolve) => heldApprovals.push({ id, params, resolve }))
      }
      return {}
    },
  })
  try {
    await b.call('initialize', {})
    const { thread } = await b.call('thread/start', { cwd: tmp, codeDesktop: { permissionMode: 'ask' } })
    const { turn: turn1 } = await b.call('turn/start', { threadId: thread.id, input: [{ type: 'text', text: 'start bg', text_elements: [] }] })
    await waitFor(() => heldApprovals.length === 2, 6000)
    // Turn 1 must still detach via settleBackgroundIdle even while bg subagent + workflow approvals wait
    await waitFor(() => b.notes.some((n) => n.m === 'turn/completed' && n.p.turn.id === turn1.id), 8000)

    // Now run & complete Turn 2 on the root thread
    const { turn: turn2 } = await b.call('turn/start', { threadId: thread.id, input: [{ type: 'text', text: 'quick turn 2', text_elements: [] }] })
    await waitFor(() => b.notes.some((n) => n.m === 'turn/completed' && n.p.turn.id === turn2.id), 6000)
    await sleep(150)

    // Neither approval 101 nor 102 may have been aborted!
    assert.equal(fs.existsSync(permOutcomes), false, 'Turn 2 completion must NOT cancel live subagent/workflow approvals')

    // User approves both -> fake agy receives selected allow (not cancelled)
    for (const h of heldApprovals) h.resolve({ decision: 'accept' })
    await waitFor(() => fs.existsSync(permOutcomes) && fs.readFileSync(permOutcomes, 'utf8').trim().split('\n').length === 2, 4000)
    const results = fs.readFileSync(permOutcomes, 'utf8').trim().split('\n').map((l) => JSON.parse(l))
    assert.equal(results.every((r) => r.result?.outcome?.outcome === 'selected' && r.result?.outcome?.optionId === 'allow'), true)
  } finally {
    await b.server.shutdown()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

// ============================================================================
// 8. CHAOS-AGY-05: host crash transport.closed/exited race & stopped() prompt identity
// ============================================================================
test('CHAOS-AGY-05: queued turn recovers when stdout EOF precedes exit, and failed turn awaiting ensureHost sends no ghost prompt', async () => {
  const tmp = mkTmp('chaos-agy-05-')
  const logFile = path.join(tmp, 'prompts.jsonl')
  const spawnCountFile = path.join(tmp, 'spawns.log')
  // Path A: host 1 closes stdout immediately on prompt 1 and delays process.exit by 250ms; host 2 handles queued prompt 2 cleanly.
  const fakeA = writeScript(tmp, 'agy-a', `
import fs from 'node:fs'
import readline from 'node:readline'
const n = (fs.existsSync(${JSON.stringify(spawnCountFile)}) ? fs.readFileSync(${JSON.stringify(spawnCountFile)}, 'utf8').trim().split('\\n').filter(Boolean).length : 0) + 1
fs.appendFileSync(${JSON.stringify(spawnCountFile)}, n + ':' + process.pid + '\\n')
const send = (o) => process.stdout.write(JSON.stringify(o) + '\\n')
readline.createInterface({ input: process.stdin }).on('line', (line) => {
  if (!line.trim()) return
  const m = JSON.parse(line)
  if (m.method === 'initialize') return send({ jsonrpc: '2.0', id: m.id, result: { protocolVersion: 1, agentCapabilities: { loadSession: true, sessionCapabilities: { resume: {} } } } })
  if (m.method === 'session/new') return send({ jsonrpc: '2.0', id: m.id, result: { sessionId: 'sess-crash-a' } })
  if (m.method === 'session/resume') return send({ jsonrpc: '2.0', id: m.id, result: { sessionId: m.params.sessionId } })
  if (m.method === 'session/prompt') {
    const text = (m.params?.prompt ?? []).map((p) => p.text ?? '').join('')
    fs.appendFileSync(${JSON.stringify(logFile)}, JSON.stringify({ spawn: n, text }) + '\\n')
    if (text === 'crash-eof') {
      // Close stdout BEFORE exiting (simulates EOF ahead of SIGCHLD)
      process.stdout.end()
      setTimeout(() => process.exit(1), 250)
      return
    }
    send({ jsonrpc: '2.0', method: 'session/update', params: { sessionId: 'sess-crash-a', update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'survived' } } } })
    return send({ jsonrpc: '2.0', id: m.id, result: { stopReason: 'end_turn' } })
  }
  if (m.id != null) send({ jsonrpc: '2.0', id: m.id, result: {} })
})
`)
  const bA = startBridge({
    adapter: antigravity,
    env: { PATH: process.env.PATH, HOME: tmp, CODE_DESKTOP_AGENT_BINARY: fakeA, CODE_DESKTOP_BRIDGE_STATE: path.join(tmp, 'stateA') },
  })
  try {
    await bA.call('initialize', {})
    const { thread } = await bA.call('thread/start', { cwd: tmp })
    const { turn: t1 } = await bA.call('turn/start', { threadId: thread.id, input: [{ type: 'text', text: 'crash-eof', text_elements: [] }] })
    const { turn: t2 } = await bA.call('turn/start', { threadId: thread.id, input: [{ type: 'text', text: 'queued-survivor', text_elements: [] }] })
    await waitFor(() => bA.notes.some((n) => n.m === 'turn/completed' && n.p.turn.id === t1.id), 6000)
    await waitFor(() => bA.notes.some((n) => n.m === 'turn/completed' && n.p.turn.id === t2.id), 8000)
    const done1 = bA.notes.find((n) => n.m === 'turn/completed' && n.p.turn.id === t1.id).p.turn
    const done2 = bA.notes.find((n) => n.m === 'turn/completed' && n.p.turn.id === t2.id).p.turn
    assert.equal(done1.status, 'failed')
    assert.equal(done2.status, 'completed', 'queued Turn 2 must start a fresh host and succeed instead of reusing transport.closed dead host')
  } finally {
    await bA.server.shutdown()
  }

  // Path B: host 1 hangs in session/resume with a short-lived child holding stdout fd 1;
  // interrupt t1 (promptSent=false) -> t2 waits in ensureHost -> SIGKILL host1 -> t2 fails via onHostExit -> must NOT spawn host2 or send prompt!
  const logB = path.join(tmp, 'prompts-b.jsonl')
  const pidB = path.join(tmp, 'host1-b.pid')
  const fakeB = writeScript(tmp, 'agy-b', `
import fs from 'node:fs'
import readline from 'node:readline'
import { spawn } from 'node:child_process'
const send = (o) => process.stdout.write(JSON.stringify(o) + '\\n')
readline.createInterface({ input: process.stdin }).on('line', (line) => {
  if (!line.trim()) return
  const m = JSON.parse(line)
  if (m.method === 'initialize') return send({ jsonrpc: '2.0', id: m.id, result: { protocolVersion: 1, agentCapabilities: { loadSession: true, sessionCapabilities: { resume: {} } } } })
  if (m.method === 'session/resume') {
    if (!fs.existsSync(${JSON.stringify(pidB)})) {
      fs.writeFileSync(${JSON.stringify(pidB)}, String(process.pid))
      // Inherit fd 1 briefly so process.exit fires before stdout EOF when SIGKILL hits us
      spawn(process.execPath, ['-e', 'setTimeout(() => {}, 250)'], { stdio: ['ignore', 1, 'ignore'], detached: true }).unref()
      return // hang session/resume until killed
    }
    return send({ jsonrpc: '2.0', id: m.id, result: { sessionId: m.params.sessionId } })
  }
  if (m.method === 'session/prompt') {
    const text = (m.params?.prompt ?? []).map((p) => p.text ?? '').join('')
    fs.appendFileSync(${JSON.stringify(logB)}, JSON.stringify({ pid: process.pid, text }) + '\\n')
    return send({ jsonrpc: '2.0', id: m.id, result: { stopReason: 'end_turn' } })
  }
  if (m.id != null) send({ jsonrpc: '2.0', id: m.id, result: {} })
})
`)
  const stateB = path.join(tmp, 'stateB')
  const preStore = new ThreadStore(stateB)
  preStore.update('sess-crash-b', { cwd: tmp, createdAt: Date.now(), updatedAt: Date.now(), source: 'bridge' })
  preStore.writeHistory('sess-crash-b', { turns: [] })
  preStore.flush()

  const bB = startBridge({
    adapter: antigravity,
    env: { PATH: process.env.PATH, HOME: tmp, CODE_DESKTOP_AGENT_BINARY: fakeB, CODE_DESKTOP_BRIDGE_STATE: stateB },
  })
  try {
    await bB.call('initialize', {})
    const { turn: t1 } = await bB.call('turn/start', { threadId: 'sess-crash-b', input: [{ type: 'text', text: 't1', text_elements: [] }] })
    await waitFor(() => fs.existsSync(pidB), 5000)
    const host1Pid = Number(fs.readFileSync(pidB, 'utf8').trim())
    // Interrupt t1 while promptSent === false -> t1 ends immediately, ensureHost still hangs on host1
    await bB.call('turn/interrupt', { threadId: 'sess-crash-b', turnId: t1.id })
    await waitFor(() => bB.notes.some((n) => n.m === 'turn/completed' && n.p.turn.id === t1.id), 4000)
    // Start t2 -> enters ensureHost and waits on thread.ensuring
    const { turn: t2 } = await bB.call('turn/start', { threadId: 'sess-crash-b', input: [{ type: 'text', text: 't2 ALREADY FAILED', text_elements: [] }] })
    await sleep(60)
    // SIGKILL host1 -> onHostExit fails t2 immediately
    process.kill(host1Pid, 'SIGKILL')
    await waitFor(() => bB.notes.some((n) => n.m === 'turn/completed' && n.p.turn.id === t2.id), 5000)
    const done2 = bB.notes.find((n) => n.m === 'turn/completed' && n.p.turn.id === t2.id).p.turn
    assert.equal(done2.status, 'failed')
    await sleep(450)
    assert.equal(fs.existsSync(logB), false, 'already-failed Turn 2 must NOT wake from ensureHost and send ghost prompt to a new host')
  } finally {
    await bB.server.shutdown()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

// ============================================================================
// 9. CHAOS-AGY-07: early permission & SQLITE_BUSY never mark live subagent completed
// ============================================================================
test('CHAOS-AGY-07: early permission before invoke_subagent return and SQLITE_BUSY lock keep subagent running and populate label/preview', async () => {
  const tmp = mkTmp('chaos-agy-07-')
  const convDir = path.join(tmp, '.gemini', 'antigravity-cli', 'conversations')
  const childEarly = '11111111-aaaa-4aaa-8aaa-111111111111'
  const childBusy = '22222222-bbbb-4bbb-8bbb-222222222222'
  writeAgySteps(convDir, childBusy, [[101, 3], [132, 2]])
  // Hold an EXCLUSIVE lock on childBusy DB while invoke_subagent returns!
  const locker = new DatabaseSync(path.join(convDir, `${childBusy}.db`))
  locker.exec('BEGIN EXCLUSIVE')

  const fakeBin = writeScript(tmp, 'agy', `
import readline from 'node:readline'
const send = (o) => process.stdout.write(JSON.stringify(o) + '\\n')
const update = (sid, u) => send({ jsonrpc: '2.0', method: 'session/update', params: { sessionId: sid, update: u } })
readline.createInterface({ input: process.stdin }).on('line', (line) => {
  if (!line.trim()) return
  const m = JSON.parse(line)
  if (m.method === 'initialize') return send({ jsonrpc: '2.0', id: m.id, result: { protocolVersion: 1, agentCapabilities: { loadSession: true } } })
  if (m.method === 'session/new') return send({ jsonrpc: '2.0', id: m.id, result: { sessionId: 'sess-c07' } })
  if (m.method !== 'session/prompt') return m.id != null && send({ jsonrpc: '2.0', id: m.id, result: {} })
  // Subagent 1: permission arrives BEFORE invoke_subagent completes, and childEarly DB does NOT exist yet!
  update('sess-c07', { sessionUpdate: 'tool_call', toolCallId: 'sub_early', name: 'invoke_subagent', status: 'in_progress', kind: 'other', title: 'Run invoke_subagent', rawInput: { Role: 'EarlyWorker', Prompt: 'Inspect code early' } })
  send({
    jsonrpc: '2.0', id: 201, method: 'session/request_permission',
    params: {
      sessionId: 'sess-c07',
      toolCall: { toolCallId: ${JSON.stringify(childEarly)} + ':cmd_1', kind: 'execute', title: 'ls', rawInput: { command: 'ls' } },
      options: [{ optionId: 'allow', kind: 'allow_once', name: 'Allow' }, { optionId: 'deny', kind: 'reject_once', name: 'Deny' }],
    },
  })
  setTimeout(() => {
    update('sess-c07', { sessionUpdate: 'tool_call_update', toolCallId: 'sub_early', status: 'completed', content: [{ type: 'content', content: { type: 'text', text: JSON.stringify({ conversationId: ${JSON.stringify(childEarly)} }) } }] })
    // Subagent 2: childBusy DB is locked with BEGIN EXCLUSIVE
    update('sess-c07', { sessionUpdate: 'tool_call', toolCallId: 'sub_busy', name: 'invoke_subagent', status: 'in_progress', kind: 'other', title: 'Run invoke_subagent', rawInput: { Role: 'BusyWorker', Prompt: 'Locked DB work' } })
    update('sess-c07', { sessionUpdate: 'tool_call_update', toolCallId: 'sub_busy', status: 'completed', content: [{ type: 'content', content: { type: 'text', text: JSON.stringify({ conversationId: ${JSON.stringify(childBusy)} }) } }] })
    send({ jsonrpc: '2.0', id: m.id, result: { stopReason: 'end_turn' } })
  }, 80)
})
`)
  let resolvePerm = null
  const b = startBridge({
    adapter: antigravity,
    env: { PATH: process.env.PATH, HOME: tmp, CODE_DESKTOP_AGENT_BINARY: fakeBin, CODE_DESKTOP_BRIDGE_STATE: path.join(tmp, 'state') },
    onRequest: async (method) => {
      if (method.endsWith('/requestApproval')) return new Promise((r) => { resolvePerm = r })
      return {}
    },
  })
  try {
    await b.call('initialize', {})
    const { thread } = await b.call('thread/start', { cwd: tmp, codeDesktop: { permissionMode: 'ask' } })
    const { turn } = await b.call('turn/start', { threadId: thread.id, input: [{ type: 'text', text: 'go', text_elements: [] }] })
    await waitFor(() => b.notes.some((n) => n.m === 'turn/completed' && n.p.turn.id === turn.id), 6000)
    await waitFor(() => b.notes.some((n) => n.m === 'item/completed' && n.p.item?.id === 'sub_early' && n.p.item?.receiverThreadIds?.includes(childEarly)), 4000)
    await waitFor(() => b.notes.some((n) => n.m === 'item/completed' && n.p.item?.id === 'sub_busy' && n.p.item?.receiverThreadIds?.includes(childBusy)), 4000)

    const rootRead = await b.call('thread/read', { threadId: thread.id, includeTurns: true })
    const earlyItem = rootRead.thread.turns.flatMap((t) => t.items).find((i) => i.id === 'sub_early')
    const busyItem = rootRead.thread.turns.flatMap((t) => t.items).find((i) => i.id === 'sub_busy')
    assert.equal(earlyItem.agentsStates[childEarly].status, 'running', 'early permission child must remain running, not completed')
    assert.equal(busyItem.agentsStates[childBusy].status, 'running', 'SQLITE_BUSY child must remain running, not completed')

    const readEarly = await b.call('thread/read', { threadId: childEarly })
    assert.equal(readEarly.thread.status?.type, 'active')
    assert.equal(readEarly.thread.agentNickname, 'EarlyWorker', 'child nickname refreshed once invoke_subagent links')
    assert.equal(readEarly.thread.preview, 'Inspect code early')
    assert.ok(b.notes.some((n) => n.m === 'thread/started' && n.p.thread?.id === childEarly && n.p.thread?.agentNickname === 'EarlyWorker'))

    const readBusy = await b.call('thread/read', { threadId: childBusy })
    assert.equal(readBusy.thread.status?.type, 'active')

    // Unlock busy DB and verify it remains active while DB still shows RUNNING
    locker.exec('COMMIT')
    locker.close()
    resolvePerm?.({ decision: 'accept' })
  } finally {
    try { locker.close() } catch {}
    await b.server.shutdown()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

// ============================================================================
// 10. CHAOS-AGY-08: early workflow_agent packet cleaned up on fast workflow/restart & permission routed to root
// ============================================================================
test('CHAOS-AGY-08: early workflow_agent packet leaves no ghost thread on fast workflow/restart and routes permission to root', async () => {
  const tmp = mkTmp('chaos-agy-08-')
  const stateDir = path.join(tmp, 'state')
  const convDir = path.join(tmp, '.gemini', 'antigravity-cli', 'conversations')
  const wfFastAgent = 'cccccccc-1111-4111-8111-111111111111'
  const wfPermAgent = 'cccccccc-3333-4333-8333-333333333333'
  writeAgySteps(convDir, wfFastAgent, [[101, 3], [15, 3]])
  writeAgySteps(convDir, wfPermAgent, [[101, 3], [132, 2]])

  const fakeBin = writeScript(tmp, 'agy', `
import fs from 'node:fs'
import readline from 'node:readline'
import { DatabaseSync } from 'node:sqlite'
${AGY_PB_SRC}
const send = (o) => process.stdout.write(JSON.stringify(o) + '\\n')
const update = (sid, u) => send({ jsonrpc: '2.0', method: 'session/update', params: { sessionId: sid, update: u } })
const writeRoot = (sid, callId, agentId, status) => {
  fs.mkdirSync(${JSON.stringify(convDir)}, { recursive: true })
  const d = new DatabaseSync(${JSON.stringify(convDir)} + '/' + sid + '.db')
  d.exec('CREATE TABLE IF NOT EXISTS steps (idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, metadata BLOB, step_payload BLOB)')
  d.exec('DELETE FROM steps')
  d.prepare('INSERT INTO steps (idx, step_type, status, step_payload) VALUES (?, ?, ?, ?)').run(0, 14, 3, null)
  d.prepare('INSERT INTO steps (idx, step_type, status, step_payload) VALUES (?, ?, ?, ?)').run(1, 132, status, wfRecord(callId, [[agentId, 'WfAgent']]))
  d.prepare('INSERT INTO steps (idx, step_type, status, step_payload) VALUES (?, ?, ?, ?)').run(2, 15, 3, null)
  d.close()
}
let n = 0
readline.createInterface({ input: process.stdin }).on('line', (line) => {
  if (!line.trim()) return
  const m = JSON.parse(line)
  if (m.method === 'initialize') return send({ jsonrpc: '2.0', id: m.id, result: { protocolVersion: 1, agentCapabilities: { loadSession: true, sessionCapabilities: { resume: {} } } } })
  if (m.method === 'session/new') return send({ jsonrpc: '2.0', id: m.id, result: { sessionId: 'sess-wf-' + process.pid + '-' + (++n) } })
  if (m.method === 'session/resume') return send({ jsonrpc: '2.0', id: m.id, result: { sessionId: m.params.sessionId } })
  if (m.method !== 'session/prompt') return m.id != null && send({ jsonrpc: '2.0', id: m.id, result: {} })
  const sid = m.params.sessionId
  const text = (m.params?.prompt ?? []).map((p) => p.text ?? '').join('')
  if (text === 'fast-wf') {
    update(sid, { sessionUpdate: 'tool_call', toolCallId: 'wf_fast', name: 'run_workflow', status: 'in_progress', kind: 'other', title: 'Run run_workflow', rawInput: { Description: 'Fast WF' } })
    // Packet arrives BEFORE root DB knows wfFastAgent!
    update(sid, { sessionUpdate: 'tool_call', toolCallId: ${JSON.stringify(wfFastAgent)} + ':c1', name: 'read_file', status: 'completed', kind: 'read', title: 'Read' })
    setTimeout(() => {
      writeRoot(sid, 'wf_fast', ${JSON.stringify(wfFastAgent)}, 3)
      update(sid, { sessionUpdate: 'tool_call_update', toolCallId: 'wf_fast', status: 'completed', content: [{ type: 'content', content: { type: 'text', text: 'Done fast' } }] })
      send({ jsonrpc: '2.0', id: m.id, result: { stopReason: 'end_turn' } })
    }, 150)
  } else if (text === 'perm-wf') {
    update(sid, { sessionUpdate: 'tool_call', toolCallId: 'wf_perm', name: 'run_workflow', status: 'in_progress', kind: 'other', title: 'Run run_workflow', rawInput: { Description: 'Perm WF' } })
    // First packet arrives BEFORE root DB knows wfPermAgent (sets miss cache + stray delegate)
    update(sid, { sessionUpdate: 'tool_call', toolCallId: ${JSON.stringify(wfPermAgent)} + ':c1', name: 'read_file', status: 'completed', kind: 'read', title: 'Read' })
    // 80ms: root DB written
    setTimeout(() => writeRoot(sid, 'wf_perm', ${JSON.stringify(wfPermAgent)}, 2), 80)
    // 180ms (< 2000ms miss cache & < 1500ms pollWorkflows): permission request arrives!
    setTimeout(() => {
      send({
        jsonrpc: '2.0', id: 301, method: 'session/request_permission',
        params: {
          sessionId: sid,
          toolCall: { toolCallId: ${JSON.stringify(wfPermAgent)} + ':c2', kind: 'execute', title: 'echo perm', rawInput: { command: 'echo perm' } },
          options: [{ optionId: 'allow', kind: 'allow_once', name: 'Allow' }, { optionId: 'deny', kind: 'reject_once', name: 'Deny' }],
        },
      })
    }, 180)
    setTimeout(() => {
      update(sid, { sessionUpdate: 'tool_call_update', toolCallId: 'wf_perm', status: 'completed', content: [{ type: 'content', content: { type: 'text', text: 'Done perm' } }] })
      send({ jsonrpc: '2.0', id: m.id, result: { stopReason: 'end_turn' } })
    }, 350)
  }
})
`)
  const permThreadIds = []
  let b = startBridge({
    adapter: antigravity,
    env: { PATH: process.env.PATH, HOME: tmp, CODE_DESKTOP_AGENT_BINARY: fakeBin, CODE_DESKTOP_BRIDGE_STATE: stateDir },
    onRequest: async (method, params) => {
      if (method.endsWith('/requestApproval')) {
        permThreadIds.push(params.threadId)
        return { decision: 'accept' }
      }
      return {}
    },
  })
  try {
    await b.call('initialize', {})
    // Branch A: fast workflow (<300ms)
    const { thread: tFast } = await b.call('thread/start', { cwd: tmp })
    const { turn: turnFast } = await b.call('turn/start', { threadId: tFast.id, input: [{ type: 'text', text: 'fast-wf', text_elements: [] }] })
    await waitFor(() => b.notes.some((n) => n.m === 'turn/completed' && n.p.turn.id === turnFast.id), 5000)
    const listedFast = await b.call('thread/list', { sourceKinds: ['subAgentThreadSpawn'] })
    assert.equal(listedFast.data.some((t) => t.id === wfFastAgent), false, 'fast workflow must clean up stray workflow agent thread')

    // Branch B: permission arrives 180ms after early miss (root DB written at 80ms)
    const { thread: tPerm } = await b.call('thread/start', { cwd: tmp, codeDesktop: { permissionMode: 'ask' } })
    const { turn: turnPerm } = await b.call('turn/start', { threadId: tPerm.id, input: [{ type: 'text', text: 'perm-wf', text_elements: [] }] })
    await waitFor(() => b.notes.some((n) => n.m === 'turn/completed' && n.p.turn.id === turnPerm.id), 5000)
    assert.deepEqual(permThreadIds, [tPerm.id], 'workflow agent permission must route to root thread, not phantom child thread')

    // Also verify restart recovery cleans up any pre-existing stray workflow agent marked delegate: true on disk
    await b.server.shutdown()
    const st = new ThreadStore(stateDir)
    st.update(wfFastAgent, { cwd: tmp, parentThreadId: tFast.id, rootThreadId: tFast.id, subagent: true, delegate: true, delegateStatus: 'running', preview: 'stray' })
    st.flush()
    b = startBridge({
      adapter: antigravity,
      env: { PATH: process.env.PATH, HOME: tmp, CODE_DESKTOP_AGENT_BINARY: fakeBin, CODE_DESKTOP_BRIDGE_STATE: stateDir },
    })
    await b.call('initialize', {})
    await b.call('thread/resume', { threadId: tFast.id, cwd: tmp })
    const listedAfter = await b.call('thread/list', { sourceKinds: ['subAgentThreadSpawn'] })
    assert.equal(listedAfter.data.some((t) => t.id === wfFastAgent), false, 'fillWorkflowAgents on resume must drop stray workflow agent from memory')
    await waitFor(() => {
      const idx = JSON.parse(fs.readFileSync(path.join(stateDir, 'index.json'), 'utf8'))
      return !Object.hasOwn(idx.threads, wfFastAgent)
    }, 3000)
  } finally {
    await b.server.shutdown()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

// ============================================================================
// 11. CHAOS-AGY-09: send_message multi-wave wake (restSeen, delegateResult, thread/started, completedAtMs, uppercase UUID)
// ============================================================================
test('CHAOS-AGY-09: send_message wakes reset restSeen, preserve delegateResult, avoid duplicate thread/started, update interrupt completedAtMs, handle uppercase UUID', async () => {
  const tmp = mkTmp('chaos-agy-09-')
  const stateDir = path.join(tmp, 'state')
  const convDir = path.join(tmp, '.gemini', 'antigravity-cli', 'conversations')
  const childId = 'dddddddd-1111-4111-8111-111111111111'
  const t0 = Date.now() - 10_000
  const writeChildRunning = (tokens) => writeAgySteps(convDir, childId, [
    { type: 101, status: 3, metadata: agyStepMeta({ createdMs: t0, completedMs: t0 + 100 }) },
    { type: 15, status: 2, metadata: agyStepMeta({ createdMs: t0 + 200, inputTokens: tokens, outputTokens: 500 }) },
  ])
  const writeChildDone = (tokens, doneMs) => writeAgySteps(convDir, childId, [
    { type: 101, status: 3, metadata: agyStepMeta({ createdMs: t0, completedMs: t0 + 100 }) },
    { type: 15, status: 3, metadata: agyStepMeta({ createdMs: t0 + 200, completedMs: doneMs, inputTokens: tokens, outputTokens: 500 }) },
  ])
  writeChildRunning(3000)

  const fakeBin = writeScript(tmp, 'agy', `
import readline from 'node:readline'
const send = (o) => process.stdout.write(JSON.stringify(o) + '\\n')
const update = (sid, u) => send({ jsonrpc: '2.0', method: 'session/update', params: { sessionId: sid, update: u } })
readline.createInterface({ input: process.stdin }).on('line', (line) => {
  if (!line.trim()) return
  const m = JSON.parse(line)
  if (m.method === 'initialize') return send({ jsonrpc: '2.0', id: m.id, result: { protocolVersion: 1, agentCapabilities: { loadSession: true } } })
  if (m.method === 'session/new') return send({ jsonrpc: '2.0', id: m.id, result: { sessionId: 'sess-c09' } })
  if (m.method !== 'session/prompt') return m.id != null && send({ jsonrpc: '2.0', id: m.id, result: {} })
  const text = (m.params?.prompt ?? []).map((p) => p.text ?? '').join('')
  if (text === 'spawn') {
    update('sess-c09', { sessionUpdate: 'tool_call', toolCallId: 'sub_1', name: 'invoke_subagent', status: 'in_progress', kind: 'other', title: 'Run invoke_subagent', rawInput: { Role: 'MultiWave', Prompt: 'Wave 1' } })
    update('sess-c09', { sessionUpdate: 'tool_call_update', toolCallId: 'sub_1', status: 'completed', content: [{ type: 'content', content: { type: 'text', text: JSON.stringify({ conversationId: ${JSON.stringify(childId)}, result: 'Wave 1 answer' }) } }] })
  } else if (text.startsWith('wake:')) {
    const recip = text.slice(5)
    update('sess-c09', { sessionUpdate: 'tool_call', toolCallId: 'msg_' + Date.now(), name: 'send_message', status: 'completed', kind: 'other', title: 'Run send_message', rawInput: { Recipient: recip, Message: 'next wave' } })
  }
  send({ jsonrpc: '2.0', id: m.id, result: { stopReason: 'end_turn' } })
})
`)
  const b = startBridge({
    adapter: antigravity,
    env: { PATH: process.env.PATH, HOME: tmp, CODE_DESKTOP_AGENT_BINARY: fakeBin, CODE_DESKTOP_BRIDGE_STATE: stateDir },
  })
  try {
    await b.call('initialize', {})
    const { thread } = await b.call('thread/start', { cwd: tmp })
    const run = async (txt) => {
      const { turn } = await b.call('turn/start', { threadId: thread.id, input: [{ type: 'text', text: txt, text_elements: [] }] })
      await waitFor(() => b.notes.some((n) => n.m === 'turn/completed' && n.p.turn.id === turn.id))
    }
    await run('spawn')
    await waitFor(() => b.notes.some((n) => n.m === 'item/completed' && n.p.item?.id === 'sub_1' && n.p.item?.receiverThreadIds?.includes(childId)), 4000)

    // Let poll #1 see rest (restSeen = 1), then wake via send_message BEFORE poll #2!
    const wave1DoneMs = t0 + 3000
    writeChildDone(3000, wave1DoneMs)
    await sleep(2300) // ~1 poll tick -> restSeen becomes 1 while still running
    // Wake while still 'running' (restSeen=1 -> must reset to 0!)
    writeChildRunning(8000)
    await run('wake:' + childId)
    await sleep(2300) // next poll sees running with 8500 tokens (did NOT prematurely settle!)
    const readMid = await b.call('thread/read', { threadId: childId })
    assert.equal(readMid.thread.status?.type, 'active', 'restSeen reset keeps Wave 2 running')

    // Complete Wave 2 -> settles after 2 polls
    const wave2DoneMs = Date.now() - 2000
    writeChildDone(8000, wave2DoneMs)
    await waitFor(() => b.notes.some((n) => n.m === 'thread/status/changed' && n.p.threadId === childId && n.p.status?.type === 'idle'), 7000)
    const readAfter2 = await b.call('thread/read', { threadId: childId })
    assert.equal(readAfter2.thread.codeDesktop?.agentStats?.tokens?.totalTokens, 8500, 'Wave 2 tokens counted')

    // Wake Wave 3 using UPPERCASE UUID Recipient!
    writeChildRunning(10900)
    await run('wake:' + childId.toUpperCase())
    const readWave3 = await b.call('thread/read', { threadId: childId })
    assert.equal(readWave3.thread.status?.type, 'active', 'uppercase UUID Recipient must wake resting subagent')

    // Check delegateResult was NOT erased and thread/started was emitted only ONCE
    const rootRead = await b.call('thread/read', { threadId: thread.id, includeTurns: true })
    const subItem = rootRead.thread.turns.flatMap((t) => t.items).find((i) => i.id === 'sub_1')
    assert.ok(subItem.agentsStates[childId].message?.includes('Wave 1 answer'), 'waking must preserve existing delegateResult')
    const startedCount = b.notes.filter((n) => n.m === 'thread/started' && n.p.thread?.id === childId).length
    assert.equal(startedCount, 1, 'must not emit duplicate thread/started across send_message wakes')

    // Interrupt Wave 3 while DB still has RUNNING step -> completedAtMs must advance past beforeInterruptMs (not frozen on wave2DoneMs!)
    const beforeInterruptMs = Date.now()
    await b.call('turn/interrupt', { threadId: childId })
    const readAfterInt = await b.call('thread/read', { threadId: childId })
    assert.ok(readAfterInt.thread.codeDesktop?.agentStats?.completedAtMs >= beforeInterruptMs, 'interrupted Wave 3 completedAtMs must not stay frozen at Wave 2 value')
    assert.equal(readAfterInt.thread.codeDesktop?.agentStats?.tokens?.totalTokens, 11400)
  } finally {
    await b.server.shutdown()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

// ============================================================================
// 12. CHAOS-AGY-10: pollWorkflows cleans detachedWorkflows & running unsubscribe releases when settled
// ============================================================================
test('CHAOS-AGY-10: pollWorkflows prunes detachedWorkflows and unsubscribe during running turn unloads once settled', async () => {
  const tmp = mkTmp('chaos-agy-10-')
  const convDir = path.join(tmp, '.gemini', 'antigravity-cli', 'conversations')
  const wfAgent = 'eeeeeeee-1111-4111-8111-111111111111'
  writeAgySteps(convDir, wfAgent, [[101, 3], [132, 2]])

  const fakeBin = writeScript(tmp, 'agy', `
import fs from 'node:fs'
import readline from 'node:readline'
import { DatabaseSync } from 'node:sqlite'
${AGY_PB_SRC}
const send = (o) => process.stdout.write(JSON.stringify(o) + '\\n')
const update = (sid, u) => send({ jsonrpc: '2.0', method: 'session/update', params: { sessionId: sid, update: u } })
let n = 0
readline.createInterface({ input: process.stdin }).on('line', (line) => {
  if (!line.trim()) return
  const m = JSON.parse(line)
  if (m.method === 'initialize') return send({ jsonrpc: '2.0', id: m.id, result: { protocolVersion: 1, agentCapabilities: { loadSession: true } } })
  if (m.method === 'session/new') return send({ jsonrpc: '2.0', id: m.id, result: { sessionId: 'sess-c10-' + process.pid + '-' + (++n) } })
  if (m.method !== 'session/prompt') return m.id != null && send({ jsonrpc: '2.0', id: m.id, result: {} })
  const sid = m.params.sessionId
  const text = (m.params?.prompt ?? []).map((p) => p.text ?? '').join('')
  if (text === 'run-slow') {
    setTimeout(() => {
      update(sid, { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'finished' } })
      send({ jsonrpc: '2.0', id: m.id, result: { stopReason: 'end_turn' } })
    }, 250)
  } else if (text === 'wf-detach') {
    fs.mkdirSync(${JSON.stringify(convDir)}, { recursive: true })
    const d = new DatabaseSync(${JSON.stringify(convDir)} + '/' + sid + '.db')
    d.exec('CREATE TABLE IF NOT EXISTS steps (idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, metadata BLOB, step_payload BLOB)')
    d.prepare('INSERT INTO steps (idx, step_type, status, step_payload) VALUES (0, 14, 3, NULL), (1, 132, 2, ?), (2, 15, 3, NULL)').run(wfRecord('wf_c10', [[${JSON.stringify(wfAgent)}, 'Wf10']]))
    d.close()
    update(sid, { sessionUpdate: 'tool_call', toolCallId: 'wf_c10', name: 'run_workflow', status: 'in_progress', kind: 'other', title: 'Run run_workflow', rawInput: { Description: 'WF' } })
    // Return prompt after detach (at 2800ms) WITHOUT tool_call_update for wf_c10, while DB flips to DONE at 3000ms
    setTimeout(() => send({ jsonrpc: '2.0', id: m.id, result: { stopReason: 'end_turn' } }), 2800)
  }
})
`)
  const b = startBridge({
    adapter: antigravity,
    env: { PATH: process.env.PATH, HOME: tmp, CODE_DESKTOP_AGENT_BINARY: fakeBin, CODE_DESKTOP_BRIDGE_STATE: path.join(tmp, 'state') },
  })
  try {
    await b.call('initialize', {})
    // (A) Unsubscribe while normal turn is running -> must release once settled (within ~5.5s)
    const { thread: thRun } = await b.call('thread/start', { cwd: tmp })
    const { turn } = await b.call('turn/start', { threadId: thRun.id, input: [{ type: 'text', text: 'run-slow', text_elements: [] }] })
    await b.call('thread/unsubscribe', { threadId: thRun.id })
    await waitFor(() => b.notes.some((n) => n.m === 'turn/completed' && n.p.turn.id === turn.id), 4000)

    // (B) Unsubscribe on detached workflow whose completion comes from DB pollWorkflows
    const { thread: thWf } = await b.call('thread/start', { cwd: tmp })
    const { turn: turnWf } = await b.call('turn/start', { threadId: thWf.id, input: [{ type: 'text', text: 'wf-detach', text_elements: [] }] })
    await waitFor(() => b.notes.some((n) => n.m === 'turn/completed' && n.p.turn.id === turnWf.id), 6000)
    // Mark workflow done in DB (pollWorkflows picks it up and must prune detachedWorkflows)
    writeAgySteps(convDir, wfAgent, [[101, 3], [15, 3]])
    writeAgySteps(convDir, thWf.id, [[14, 3], [132, 3, agyWorkflowRecord('wf_c10', [[wfAgent, 'Wf10']])], [15, 3]])
    await b.call('thread/unsubscribe', { threadId: thWf.id })

    // Wait up to 9s for releaseWhenSettled (5s interval) to unload BOTH sessions!
    await waitFor(async () => false, 1).catch(() => {})
    const deadline = Date.now() + 9000
    let diag
    while (Date.now() < deadline) {
      diag = await b.call('codeDesktop/diagnostics', {})
      if (!diag.threads.some((t) => t.id === thRun.id) && !diag.threads.some((t) => t.id === thWf.id)) break
      await sleep(250)
    }
    assert.equal(diag.threads.some((t) => t.id === thRun.id), false, 'running-unsubscribed thread must unload once turn completes')
    assert.equal(diag.threads.some((t) => t.id === thWf.id), false, 'DB-completed detached workflow thread must unload after unsubscribe')
  } finally {
    await b.server.shutdown()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

// ============================================================================
// 13. CHAOS-AGY-13: detachedPrompt failure propagation & interrupt cancels buffered ghost turn
// ============================================================================
test('CHAOS-AGY-13: detachedPrompt error fails workflow/agentTurn, and interrupting agentTurn blocks buffered ghost turn', async () => {
  const tmp = mkTmp('chaos-agy-13-')
  const convDir = path.join(tmp, '.gemini', 'antigravity-cli', 'conversations')
  const fakeBin = writeScript(tmp, 'agy', `
import fs from 'node:fs'
import readline from 'node:readline'
import { DatabaseSync } from 'node:sqlite'
${AGY_PB_SRC}
const send = (o) => process.stdout.write(JSON.stringify(o) + '\\n')
const update = (sid, u) => send({ jsonrpc: '2.0', method: 'session/update', params: { sessionId: sid, update: u } })
let n = 0
const openPrompts = new Map()
readline.createInterface({ input: process.stdin }).on('line', (line) => {
  if (!line.trim()) return
  const m = JSON.parse(line)
  if (m.method === 'initialize') return send({ jsonrpc: '2.0', id: m.id, result: { protocolVersion: 1, agentCapabilities: { loadSession: true } } })
  if (m.method === 'session/new') return send({ jsonrpc: '2.0', id: m.id, result: { sessionId: 'sess-c13-' + process.pid + '-' + (++n) } })
  if (m.method === 'session/cancel') {
    const sid = m.params.sessionId
    const open = openPrompts.get(sid)
    if (open) {
      openPrompts.delete(sid)
      // Send a buffered chunk 60ms AFTER cancel before answering end_turn!
      setTimeout(() => {
        update(sid, { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'BUFFERED CHUNK AFTER INTERRUPT' } })
        send({ jsonrpc: '2.0', id: open.id, result: { stopReason: 'end_turn' } })
      }, 60)
    }
    return
  }
  if (m.method !== 'session/prompt') return m.id != null && send({ jsonrpc: '2.0', id: m.id, result: {} })
  const sid = m.params.sessionId
  const text = (m.params?.prompt ?? []).map((p) => p.text ?? '').join('')
  fs.mkdirSync(${JSON.stringify(convDir)}, { recursive: true })
  const d = new DatabaseSync(${JSON.stringify(convDir)} + '/' + sid + '.db')
  d.exec('CREATE TABLE IF NOT EXISTS steps (idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, metadata BLOB, step_payload BLOB)')
  d.prepare('INSERT INTO steps (idx, step_type, status, step_payload) VALUES (0, 14, 3, NULL), (1, 132, 2, ?), (2, 15, 3, NULL)').run(wfRecord('wf_' + sid, []))
  d.close()
  update(sid, { sessionUpdate: 'tool_call', toolCallId: 'wf_' + sid, name: 'run_workflow', status: 'in_progress', kind: 'other', title: 'Run run_workflow', rawInput: { Description: 'Detached WF' } })
  if (text === 'part-a') {
    // Wait for detach (~2.2s), open an agentTurn chunk, then fail the detached prompt with -32000
    setTimeout(() => {
      update(sid, { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'Progress...' } })
      setTimeout(() => {
        send({ jsonrpc: '2.0', id: m.id, error: { code: -32000, message: 'Fatal stream failure in detached prompt' } })
      }, 100)
    }, 2500)
  } else if (text === 'part-b') {
    openPrompts.set(sid, { id: m.id })
    setTimeout(() => {
      update(sid, { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'Agent turn started' } })
    }, 2500)
  }
})
`)
  const b = startBridge({
    adapter: antigravity,
    env: { PATH: process.env.PATH, HOME: tmp, CODE_DESKTOP_AGENT_BINARY: fakeBin, CODE_DESKTOP_BRIDGE_STATE: path.join(tmp, 'state') },
  })
  try {
    await b.call('initialize', {})
    // Part A: detachedPrompt returns JSON-RPC error -> agentTurn & detachedWorkflows become failed
    const { thread: thA } = await b.call('thread/start', { cwd: tmp })
    const { turn: tA1 } = await b.call('turn/start', { threadId: thA.id, input: [{ type: 'text', text: 'part-a', text_elements: [] }] })
    await waitFor(() => b.notes.some((n) => n.m === 'turn/completed' && n.p.turn.id === tA1.id), 6000)
    await waitFor(() => b.notes.filter((n) => n.m === 'turn/completed' && n.p.threadId === thA.id).length >= 2, 6000)
    const agentDone = b.notes.filter((n) => n.m === 'turn/completed' && n.p.threadId === thA.id)[1].p.turn
    assert.equal(agentDone.status, 'failed', 'detachedPrompt error must fail agentTurn')
    assert.match(agentDone.error?.message ?? '', /Fatal stream failure/)
    await waitFor(() => b.notes.some((n) => n.m === 'item/completed' && n.p.threadId === thA.id && n.p.item?.workflowRun?.status === 'failed'), 4000)

    // Part B: interrupt agentTurn driven by detachedPrompt -> buffered chunk must NOT open a second completed ghost turn
    const { thread: thB } = await b.call('thread/start', { cwd: tmp })
    const { turn: tB1 } = await b.call('turn/start', { threadId: thB.id, input: [{ type: 'text', text: 'part-b', text_elements: [] }] })
    await waitFor(() => b.notes.some((n) => n.m === 'turn/completed' && n.p.turn.id === tB1.id), 6000)
    await waitFor(() => b.notes.filter((n) => n.m === 'turn/started' && n.p.threadId === thB.id).length >= 2, 6000)
    await b.call('turn/interrupt', { threadId: thB.id })
    await sleep(250)
    const completionsB = b.notes.filter((n) => n.m === 'turn/completed' && n.p.threadId === thB.id)
    assert.equal(completionsB.length, 2, 'buffered chunk after interrupt must not create a 3rd ghost turn')
    assert.equal(completionsB[1].p.turn.status, 'interrupted')
    assert.equal(b.notes.some((n) => n.m === 'item/agentMessage/delta' && n.p.delta?.includes('BUFFERED CHUNK')), false)
  } finally {
    await b.server.shutdown()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

// ============================================================================
// 14. CHAOS-AGY-14: shutdown() flushes delegateStatus after closeThread()
// ============================================================================
test('CHAOS-AGY-14: server.shutdown() flushes interrupted delegateStatus from closeThread() before resolving', async () => {
  const tmp = mkTmp('chaos-agy-14-')
  const stateDir = path.join(tmp, 'state')
  const convDir = path.join(tmp, '.gemini', 'antigravity-cli', 'conversations')
  const childId = 'ffffffff-1111-4111-8111-111111111111'
  writeAgySteps(convDir, childId, [[101, 3], [132, 2]])
  const fakeBin = writeScript(tmp, 'agy', `
import readline from 'node:readline'
const send = (o) => process.stdout.write(JSON.stringify(o) + '\\n')
const update = (sid, u) => send({ jsonrpc: '2.0', method: 'session/update', params: { sessionId: sid, update: u } })
readline.createInterface({ input: process.stdin }).on('line', (line) => {
  if (!line.trim()) return
  const m = JSON.parse(line)
  if (m.method === 'initialize') return send({ jsonrpc: '2.0', id: m.id, result: { protocolVersion: 1, agentCapabilities: { loadSession: true } } })
  if (m.method === 'session/new') return send({ jsonrpc: '2.0', id: m.id, result: { sessionId: 'sess-c14' } })
  if (m.method !== 'session/prompt') return m.id != null && send({ jsonrpc: '2.0', id: m.id, result: {} })
  update('sess-c14', { sessionUpdate: 'tool_call', toolCallId: 'sub_14', name: 'invoke_subagent', status: 'in_progress', kind: 'other', title: 'Run invoke_subagent', rawInput: { Role: 'ShutWorker', Prompt: 'Run' } })
  update('sess-c14', { sessionUpdate: 'tool_call_update', toolCallId: 'sub_14', status: 'completed', content: [{ type: 'content', content: { type: 'text', text: JSON.stringify({ conversationId: ${JSON.stringify(childId)} }) } }] })
  send({ jsonrpc: '2.0', id: m.id, result: { stopReason: 'end_turn' } })
})
`)
  const b = startBridge({
    adapter: antigravity,
    env: { PATH: process.env.PATH, HOME: tmp, CODE_DESKTOP_AGENT_BINARY: fakeBin, CODE_DESKTOP_BRIDGE_STATE: stateDir },
  })
  try {
    await b.call('initialize', {})
    const { thread } = await b.call('thread/start', { cwd: tmp })
    const { turn } = await b.call('turn/start', { threadId: thread.id, input: [{ type: 'text', text: 'go', text_elements: [] }] })
    await waitFor(() => b.notes.some((n) => n.m === 'turn/completed' && n.p.turn.id === turn.id))
    await waitFor(() => b.notes.some((n) => n.m === 'item/completed' && n.p.item?.id === 'sub_14' && n.p.item?.receiverThreadIds?.includes(childId)), 4000)

    await b.server.shutdown()
    // Read index.json on the VERY NEXT TICK after shutdown() resolves!
    const idx = JSON.parse(fs.readFileSync(path.join(stateDir, 'index.json'), 'utf8'))
    assert.equal(idx.threads[childId]?.delegateStatus, 'interrupted', 'shutdown must flush interrupted delegateStatus to disk')
  } finally {
    await b.server.shutdown()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

// ============================================================================
// 22. GUI-R3-03: orphan subagent settlement emits turn/completed & exposes codeDesktop.delegateStatus
// ============================================================================
test('GUI-R3-03: orphan subagent settling via relink/interrupt/watch emits turn/completed and exposes delegateStatus', async () => {
  const tmp = mkTmp('gui-r3-03-')
  const stateDir = path.join(tmp, 'state')
  const convDir = path.join(tmp, '.gemini', 'antigravity-cli', 'conversations')
  const orphanStop = '77777777-1111-4111-8111-111111111111'
  const orphanRelink = '77777777-2222-4222-8222-222222222222'
  writeAgySteps(convDir, orphanRelink, [[101, 3], [15, 3]]) // completed on disk

  const st = new ThreadStore(stateDir)
  st.update('root-gui03', { cwd: tmp, createdAt: Date.now() - 5000, updatedAt: Date.now() - 1000, source: 'bridge' })
  st.writeHistory('root-gui03', { turns: [] })
  st.update(orphanStop, { cwd: tmp, parentThreadId: 'unloaded-root', rootThreadId: 'unloaded-root', subagent: true, delegate: true, delegateStatus: 'running', agentLabel: 'orphan-stop', createdAt: Date.now() - 3000 })
  st.update(orphanRelink, { cwd: tmp, parentThreadId: 'root-gui03', rootThreadId: 'root-gui03', subagent: true, delegate: true, delegateStatus: 'running', agentLabel: 'orphan-relink', createdAt: Date.now() - 3000 })
  st.flush()

  const fakeBin = writeScript(tmp, 'agy', `
import readline from 'node:readline'
const send = (o) => process.stdout.write(JSON.stringify(o) + '\\n')
readline.createInterface({ input: process.stdin }).on('line', (line) => {
  if (!line.trim()) return
  const m = JSON.parse(line)
  if (m.method === 'initialize') return send({ jsonrpc: '2.0', id: m.id, result: { protocolVersion: 1, agentCapabilities: { loadSession: true, sessionCapabilities: { resume: {} } } } })
  if (m.method === 'session/resume') return send({ jsonrpc: '2.0', id: m.id, result: { sessionId: m.params.sessionId } })
  if (m.id != null) send({ jsonrpc: '2.0', id: m.id, result: {} })
})
`)
  const b = startBridge({
    adapter: antigravity,
    env: { PATH: process.env.PATH, HOME: tmp, CODE_DESKTOP_AGENT_BINARY: fakeBin, CODE_DESKTOP_BRIDGE_STATE: stateDir },
  })
  try {
    await b.call('initialize', {})
    // (1) Unloaded-root turn/interrupt on orphan subagent
    await b.call('turn/interrupt', { threadId: orphanStop })
    const stopRead = await b.call('thread/read', { threadId: orphanStop })
    assert.equal(stopRead.thread.codeDesktop?.delegateStatus, 'interrupted')
    const stopDone = b.notes.find((n) => n.m === 'turn/completed' && n.p.threadId === orphanStop)
    assert.ok(stopDone, 'turn/interrupt on orphan delegate must emit turn/completed')
    assert.equal(stopDone.p.turn.status, 'interrupted')

    // Feed into real renderer observeAgentEvent + agentView: must converge from running -> stopped!
    let lifecycle = observeAgentEvent({}, { method: 'thread/status/changed', params: { threadId: orphanStop, status: { type: 'active' } } }, {})
    for (const n of b.notes.filter((x) => x.p?.threadId === orphanStop)) {
      lifecycle = observeAgentEvent(lifecycle, { method: n.m, params: n.p }, {})
    }
    const viewStop = agentView({ threads: { [orphanStop]: stopRead.thread }, items: {}, agentLifecycle: lifecycle, active: {} }, { receiverThreadIds: [orphanStop] }, orphanStop)
    assert.equal(viewStop.status, 'stopped', 'renderer agentView must converge orphan stopped subagent out of Running')

    // (2) relinkDelegate on root resume for orphan completed subagent
    await b.call('thread/resume', { threadId: 'root-gui03', cwd: tmp })
    const relinkDone = b.notes.find((n) => n.m === 'turn/completed' && n.p.threadId === orphanRelink)
    assert.ok(relinkDone, 'relinkDelegate settling orphan delegate must emit turn/completed')
    assert.equal(relinkDone.p.turn.status, 'completed')
    const relinkRead = await b.call('thread/read', { threadId: orphanRelink })
    assert.equal(relinkRead.thread.codeDesktop?.delegateStatus, 'completed')
  } finally {
    await b.server.shutdown()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

// ============================================================================
// 23. MAIN-07: turn/interrupt checks params.turnId so stale Stop does not kill Turn 2
// ============================================================================
test('MAIN-07: turn/interrupt respects params.turnId and ignores stale Stop after Turn 2 starts', async () => {
  const tmp = mkTmp('main-07-')
  const fakeBin = writeScript(tmp, 'agy', `
import readline from 'node:readline'
const send = (o) => process.stdout.write(JSON.stringify(o) + '\\n')
let open = null
readline.createInterface({ input: process.stdin }).on('line', (line) => {
  if (!line.trim()) return
  const m = JSON.parse(line)
  if (m.method === 'initialize') return send({ jsonrpc: '2.0', id: m.id, result: { protocolVersion: 1, agentCapabilities: { loadSession: true } } })
  if (m.method === 'session/new') return send({ jsonrpc: '2.0', id: m.id, result: { sessionId: 'sess-m07' } })
  if (m.method === 'session/cancel') {
    if (open) { const id = open; open = null; send({ jsonrpc: '2.0', id, result: { stopReason: 'cancelled' } }) }
    return
  }
  if (m.method === 'session/prompt') {
    const text = (m.params?.prompt ?? []).map((p) => p.text ?? '').join('')
    if (text === 'turn-1') {
      setTimeout(() => send({ jsonrpc: '2.0', id: m.id, result: { stopReason: 'end_turn' } }), 80)
    } else if (text === 'turn-2') {
      open = m.id
      setTimeout(() => {
        if (open === m.id) { open = null; send({ jsonrpc: '2.0', id: m.id, result: { stopReason: 'end_turn' } }) }
      }, 300)
    } else if (text === 'turn-3') {
      open = m.id
    }
    return
  }
  if (m.id != null) send({ jsonrpc: '2.0', id: m.id, result: {} })
})
`)
  const b = startBridge({
    adapter: antigravity,
    env: { PATH: process.env.PATH, HOME: tmp, CODE_DESKTOP_AGENT_BINARY: fakeBin, CODE_DESKTOP_BRIDGE_STATE: path.join(tmp, 'state') },
  })
  try {
    await b.call('initialize', {})
    const { thread } = await b.call('thread/start', { cwd: tmp })
    const { turn: t1 } = await b.call('turn/start', { threadId: thread.id, input: [{ type: 'text', text: 'turn-1', text_elements: [] }] })
    const { turn: t2 } = await b.call('turn/start', { threadId: thread.id, input: [{ type: 'text', text: 'turn-2', text_elements: [] }] })
    // Wait for Turn 2 to start
    await waitFor(() => b.notes.some((n) => n.m === 'turn/started' && n.p.turn.id === t2.id), 4000)
    // Send delayed Stop for Turn 1! Must be ignored!
    await b.call('turn/interrupt', { threadId: thread.id, turnId: t1.id })
    await waitFor(() => b.notes.some((n) => n.m === 'turn/completed' && n.p.turn.id === t2.id), 4000)
    const done2 = b.notes.find((n) => n.m === 'turn/completed' && n.p.turn.id === t2.id).p.turn
    assert.equal(done2.status, 'completed', 'stale turn/interrupt with Turn 1 turnId must NOT kill Turn 2')

    // Matching turnId DOES interrupt Turn 3
    const { turn: t3 } = await b.call('turn/start', { threadId: thread.id, input: [{ type: 'text', text: 'turn-3', text_elements: [] }] })
    await waitFor(() => b.notes.some((n) => n.m === 'turn/started' && n.p.turn.id === t3.id), 4000)
    await b.call('turn/interrupt', { threadId: thread.id, turnId: t3.id })
    await waitFor(() => b.notes.some((n) => n.m === 'turn/completed' && n.p.turn.id === t3.id), 4000)
    const done3 = b.notes.find((n) => n.m === 'turn/completed' && n.p.turn.id === t3.id).p.turn
    assert.equal(done3.status, 'interrupted')
  } finally {
    await b.server.shutdown()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

// ============================================================================
// 24. AUDIT-R3-05: accountChanged drops utilityHost so logout/key-change uses fresh process
// ============================================================================
test('AUDIT-R3-05: account/logout drops utilityHost so subsequent thread/list uses fresh PID and credentials', async () => {
  const tmp = mkTmp('audit-r3-05-')
  const stateDir = path.join(tmp, 'state')
  fs.mkdirSync(stateDir, { recursive: true })
  fs.writeFileSync(path.join(stateDir, 'gemini-api-key.json'), JSON.stringify({ apiKey: 'OLD_KEY_123' }))
  const listLog = path.join(tmp, 'utility-list.jsonl')

  const fakeBin = writeScript(tmp, 'agy', `
import fs from 'node:fs'
import readline from 'node:readline'
const send = (o) => process.stdout.write(JSON.stringify(o) + '\\n')
readline.createInterface({ input: process.stdin }).on('line', (line) => {
  if (!line.trim()) return
  const m = JSON.parse(line)
  if (m.method === 'initialize') return send({ jsonrpc: '2.0', id: m.id, result: { protocolVersion: 1, agentCapabilities: { sessionCapabilities: { list: {} } } } })
  if (m.method === 'session/list') {
    fs.appendFileSync(${JSON.stringify(listLog)}, JSON.stringify({ pid: process.pid, key: process.env.GEMINI_API_KEY ?? null }) + '\\n')
    return send({ jsonrpc: '2.0', id: m.id, result: { sessions: [] } })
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
    await b.call('thread/list', {})
    await b.call('account/logout', {})
    await b.call('thread/list', {})
    const entries = fs.readFileSync(listLog, 'utf8').trim().split('\n').map((l) => JSON.parse(l))
    assert.equal(entries.length, 2)
    assert.equal(entries[0].key, 'OLD_KEY_123')
    assert.notEqual(entries[1].pid, entries[0].pid, 'utilityHost must restart after account/logout')
    assert.equal(entries[1].key, null, 'restarted utilityHost must not retain old GEMINI_API_KEY')
    await waitFor(() => !pidAlive(entries[0].pid), 4000)
  } finally {
    await b.server.shutdown()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

// ============================================================================
// 25. AUDIT-R3-08: discardThread stops in-flight replayHistory without resurrecting file & cascades child delegates
// ============================================================================
test('AUDIT-R3-08: thread/delete during replayHistory stops host without resurrecting history and cascades deletion to child delegates', async () => {
  const tmp = mkTmp('audit-r3-08-')
  const stateDir = path.join(tmp, 'state')
  const sid = 'agy-del-race'
  const childDelId = 'child-del-1'
  const st = new ThreadStore(stateDir)
  st.update(sid, { cwd: tmp, createdAt: Date.now(), updatedAt: Date.now(), source: 'agent' })
  st.update(childDelId, { cwd: tmp, parentThreadId: sid, rootThreadId: sid, subagent: true, delegate: true, delegateStatus: 'completed', preview: 'child' })
  st.flush()

  const pidFile = path.join(tmp, 'replay.pid')
  const fakeAgy = writeScript(tmp, 'agy', `
import fs from 'node:fs'
import readline from 'node:readline'
const send = (o) => process.stdout.write(JSON.stringify(o) + '\\n')
readline.createInterface({ input: process.stdin }).on('line', (line) => {
  if (!line.trim()) return
  const m = JSON.parse(line)
  if (m.method === 'initialize') return send({ jsonrpc: '2.0', id: m.id, result: { protocolVersion: 1, agentCapabilities: { loadSession: true } } })
  if (m.method === 'session/load') {
    fs.writeFileSync(${JSON.stringify(pidFile)}, String(process.pid))
    setTimeout(() => {
      send({ jsonrpc: '2.0', method: 'session/update', params: { sessionId: m.params.sessionId, update: { sessionUpdate: 'user_message_chunk', content: { type: 'text', text: 'hi' } } } })
      send({ jsonrpc: '2.0', id: m.id, result: {} })
    }, 350)
    return
  }
  if (m.id != null) send({ jsonrpc: '2.0', id: m.id, result: {} })
})
`)
  const b = startBridge({
    adapter: { ...antigravity, spareHost: false },
    env: { PATH: process.env.PATH, HOME: tmp, CODE_DESKTOP_AGENT_BINARY: fakeAgy, CODE_DESKTOP_BRIDGE_STATE: stateDir },
  })
  try {
    await b.call('initialize', {})
    const readPromise = b.call('thread/read', { threadId: sid, includeTurns: true }).catch(() => null)
    await waitFor(() => fs.existsSync(pidFile), 5000)
    const replayPid = Number(fs.readFileSync(pidFile, 'utf8').trim())
    await b.call('thread/delete', { threadId: sid })
    await readPromise
    await sleep(500)
    assert.equal(pidAlive(replayPid), false, 'replayHistory host must be stopped on thread/delete')
    assert.equal(fs.existsSync(path.join(stateDir, 'threads', `${sid}.json`)), false, 'deleted thread history must NOT be resurrected')
    const idx = JSON.parse(fs.readFileSync(path.join(stateDir, 'index.json'), 'utf8'))
    assert.equal(idx.threads[sid]?.deleted, true)
    assert.equal(idx.threads[childDelId]?.deleted, true, 'deleting root thread must cascade deleted: true to child delegates')
  } finally {
    await b.server.shutdown()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

// ============================================================================
// 26. AUDIT-R3-10: sideQuestion stopReason, duplicate requestId cancel handle, and shutdown cleanup
// ============================================================================
test('AUDIT-R3-10: sideQuestion handles refusal/max_tokens, preserves duplicate requestId cancel handle, and stops on shutdown', async () => {
  const tmp = mkTmp('audit-r3-10-')
  const stateDir = path.join(tmp, 'state')
  const pidLog = path.join(tmp, 'btw-pids.log')
  const st = new ThreadStore(stateDir)
  st.update('main-btw', { cwd: tmp, createdAt: Date.now(), updatedAt: Date.now(), source: 'bridge' })
  st.writeHistory('main-btw', { turns: [{ id: 't1', status: 'completed', items: [{ type: 'agentMessage', id: 'a1', text: 'context' }] }] })
  st.flush()

  const fakeBin = writeScript(tmp, 'agy', `
import fs from 'node:fs'
import readline from 'node:readline'
fs.appendFileSync(${JSON.stringify(pidLog)}, process.pid + '\\n')
const send = (o) => process.stdout.write(JSON.stringify(o) + '\\n')
let seq = 0
readline.createInterface({ input: process.stdin }).on('line', (line) => {
  if (!line.trim()) return
  const m = JSON.parse(line)
  if (m.method === 'initialize') return send({ jsonrpc: '2.0', id: m.id, result: { protocolVersion: 1, agentCapabilities: {} } })
  if (m.method === 'session/new') return send({ jsonrpc: '2.0', id: m.id, result: { sessionId: 'btw-' + process.pid + '-' + (++seq) } })
  if (m.method === 'session/prompt') {
    const text = (m.params?.prompt ?? []).map((p) => p.text ?? '').join('')
    if (text.includes('REFUSE_ME')) return send({ jsonrpc: '2.0', id: m.id, result: { stopReason: 'refusal' } })
    if (text.includes('CUT_ME')) {
      send({ jsonrpc: '2.0', method: 'session/update', params: { sessionId: m.params.sessionId, update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'partial' } } } })
      return send({ jsonrpc: '2.0', id: m.id, result: { stopReason: 'max_tokens' } })
    }
    // HANG_ME: stay open until cancelled or shutdown
    return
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
    // (a) refusal -> throws error; max_tokens -> finish: 'length'
    await assert.rejects(b.call('codeDesktop/sideQuestion', { threadId: 'main-btw', question: 'REFUSE_ME' }), /refused/i)
    const cut = await b.call('codeDesktop/sideQuestion', { threadId: 'main-btw', question: 'CUT_ME' })
    assert.equal(cut.finish, 'length')
    assert.equal(cut.text, 'partial')

    // (b) Duplicate requestId='dup-1': #2 cancels #1, #1's finally MUST NOT delete #2's cancel handle!
    const q1 = b.call('codeDesktop/sideQuestion', { threadId: 'main-btw', requestId: 'dup-1', question: 'HANG_ME 1' })
    await sleep(120)
    const q2 = b.call('codeDesktop/sideQuestion', { threadId: 'main-btw', requestId: 'dup-1', question: 'HANG_ME 2' })
    const r1 = await q1
    assert.equal(r1.finish, 'cancelled')
    await sleep(120)
    const cancelRes = await b.call('codeDesktop/sideQuestion/cancel', { requestId: 'dup-1' })
    assert.equal(cancelRes.cancelled, true, 'duplicate requestId #2 must still be cancellable after #1 exits')
    const r2 = await q2
    assert.equal(r2.finish, 'cancelled')

    // (c) Active /btw process during server.shutdown() must be stopped and its side/<uuid> dir cleaned!
    const q3 = b.call('codeDesktop/sideQuestion', { threadId: 'main-btw', requestId: 'shut-1', question: 'HANG_ME 3' }).catch(() => null)
    await waitFor(() => fs.existsSync(path.join(stateDir, 'side')) && fs.readdirSync(path.join(stateDir, 'side')).length > 0, 4000)
    await sleep(150)
    await b.close()
    await q3
    const pids = [...new Set(fs.readFileSync(pidLog, 'utf8').trim().split('\n').map(Number).filter(Boolean))]
    await waitFor(() => pids.every((pid) => !pidAlive(pid)), 4000)
    assert.deepEqual(fs.readdirSync(path.join(stateDir, 'side')), [], 'shutdown must clean up active side/<uuid> directories')
  } finally {
    await b.close()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

// ============================================================================
// 27. GUI-R3-03 / R3-GEM-07 (cross-layer probe): thread/list -> thread/resume -> backgroundSnapshot
//     + delegateTurns syncDelegateStats + Antigravity 3h-old orphan durationMs
// ============================================================================
test('GUI-R3-03 & R3-GEM-07: thread/list -> thread/resume emits turn/completed & agentStats, converges in backgroundTasks, and keeps 3h crashed Antigravity orphan at 5s', async () => {
  const tmp = mkTmp('gui-r3-03-probe-')
  const stateDir = path.join(tmp, 'state')
  const convDir = path.join(tmp, '.gemini', 'antigravity-cli', 'conversations')
  const orphanDone = '88888888-1111-4111-8111-111111111111'
  const orphanCrash = '88888888-2222-4222-8222-222222222222'
  const orphanTurns = '88888888-3333-4333-8333-333333333333'
  const now = Math.floor(Date.now() / 1000) * 1000
  const doneStart = now - 20_000
  const doneEnd = doneStart + 5_000
  writeAgySteps(convDir, orphanDone, [
    { type: 101, status: 3, metadata: agyStepMeta({ createdMs: doneStart, completedMs: doneStart + 500 }) },
    { type: 15, status: 3, metadata: agyStepMeta({ createdMs: doneStart + 600, completedMs: doneEnd, inputTokens: 1000, outputTokens: 500 }) },
  ])

  // 3h-old crashed 5s Antigravity subagent with residual RUNNING step (status=2)
  const crashStart = now - 3 * 3600 * 1000
  const crashEnd = crashStart + 5_000
  writeAgySteps(convDir, orphanCrash, [
    { type: 101, status: 3, metadata: agyStepMeta({ createdMs: crashStart, completedMs: crashEnd, inputTokens: 800, outputTokens: 200 }) },
    { type: 132, status: 2, metadata: null }, // STEP_STATUS_RUNNING
  ])
  const crashDb = path.join(convDir, `${orphanCrash}.db`)
  fs.utimesSync(crashDb, new Date(crashEnd), new Date(crashEnd))

  // Completed orphan queried directly via thread/turns/list (delegateTurns path) before thread/list
  const turnsStart = now - 30_000
  const turnsEnd = turnsStart + 4_000
  writeAgySteps(convDir, orphanTurns, [
    { type: 101, status: 3, metadata: agyStepMeta({ createdMs: turnsStart, completedMs: turnsStart + 300 }) },
    { type: 15, status: 3, metadata: agyStepMeta({ createdMs: turnsStart + 400, completedMs: turnsEnd, inputTokens: 600, outputTokens: 300 }) },
  ])

  // Unit check: antigravity.delegateFacts({ orphaned: true }) returns 5s (never null or ~3h)
  const unitFacts = antigravity.delegateFacts({ env: { HOME: tmp } }, orphanCrash, { orphaned: true })
  assert.equal(unitFacts.completedAtMs, crashEnd)
  assert.equal(unitFacts.durationMs, 5_000)

  const st = new ThreadStore(stateDir)
  st.update('root-probe', { cwd: tmp, createdAt: crashStart - 1000, updatedAt: now - 1000, source: 'bridge', preview: 'root probe' })
  st.writeHistory('root-probe', { turns: [] })
  st.update('root-turns', { cwd: tmp, createdAt: turnsStart - 1000, updatedAt: now - 1000, source: 'bridge', preview: 'root turns' })
  st.writeHistory('root-turns', { turns: [] })
  st.update(orphanDone, { cwd: tmp, parentThreadId: 'root-probe', rootThreadId: 'root-probe', subagent: true, delegate: true, delegateStatus: 'running', agentLabel: 'done-worker', preview: 'done worker task', createdAt: doneStart })
  st.update(orphanCrash, { cwd: tmp, parentThreadId: 'root-probe', rootThreadId: 'root-probe', subagent: true, delegate: true, delegateStatus: 'running', agentLabel: 'crash-worker', preview: 'crash worker task', createdAt: crashStart })
  st.update(orphanTurns, { cwd: tmp, parentThreadId: 'root-turns', rootThreadId: 'root-turns', subagent: true, delegate: true, delegateStatus: 'running', agentLabel: 'turns-worker', preview: 'turns worker task', createdAt: turnsStart })
  st.flush()

  const fakeBin = writeScript(tmp, 'agy', `
import readline from 'node:readline'
const send = (o) => process.stdout.write(JSON.stringify(o) + '\\n')
readline.createInterface({ input: process.stdin }).on('line', (line) => {
  if (!line.trim()) return
  const m = JSON.parse(line)
  if (m.method === 'initialize') return send({ jsonrpc: '2.0', id: m.id, result: { protocolVersion: 1, agentCapabilities: { loadSession: true, sessionCapabilities: { resume: {} } } } })
  if (m.method === 'session/resume' || m.method === 'session/load') return send({ jsonrpc: '2.0', id: m.id, result: { sessionId: m.params.sessionId } })
  if (m.id != null) send({ jsonrpc: '2.0', id: m.id, result: {} })
})
`)
  const b = startBridge({
    adapter: antigravity,
    env: { PATH: process.env.PATH, HOME: tmp, CODE_DESKTOP_AGENT_BINARY: fakeBin, CODE_DESKTOP_BRIDGE_STATE: stateDir },
  })
  try {
    await b.call('initialize', {})

    // (1) delegateTurns path: thread/turns/list settles running orphan & syncs agentStats
    await b.call('thread/turns/list', { threadId: orphanTurns })
    const turnsRead = await b.call('thread/read', { threadId: orphanTurns })
    assert.equal(turnsRead.thread.codeDesktop?.delegateStatus, 'completed')
    assert.equal(turnsRead.thread.codeDesktop?.agentStats?.durationMs, 4_000)
    assert.equal(turnsRead.thread.codeDesktop?.agentStats?.tokens?.totalTokens, 900)

    // (2) thread/list BEFORE thread/resume: lazily settles orphans AND populates agentStats with accurate durationMs
    const listed = await b.call('thread/list', { sourceKinds: ['subAgentThreadSpawn'] })
    const listedDone = listed.data.find((t) => t.id === orphanDone)
    const listedCrash = listed.data.find((t) => t.id === orphanCrash)
    assert.equal(listedDone?.codeDesktop?.delegateStatus, 'completed')
    assert.equal(listedDone?.codeDesktop?.agentStats?.durationMs, 5_000)
    assert.equal(listedDone?.codeDesktop?.agentStats?.tokens?.totalTokens, 1500)
    assert.equal(listedCrash?.codeDesktop?.delegateStatus, 'interrupted')
    assert.equal(listedCrash?.codeDesktop?.agentStats?.completedAtMs, crashEnd)
    assert.equal(listedCrash?.codeDesktop?.agentStats?.durationMs, 5_000, '3h-old crashed orphan must report 5s, not ~3h')

    // (3) Feed thread/list children directly into renderer state.js backgroundSnapshot -> backgroundTasks / taskSections
    let rState = { ...emptyState, approvalConnectionId: 'conn-1', approvalConnectionEpoch: 1 }
    rState = reduce(rState, {
      type: 'backgroundSnapshot',
      id: 'root-probe',
      connectionId: 'conn-1',
      snapshot: { terminals: [], children: listed.data },
    })
    assert.equal(agentView(rState, {}, orphanDone).status, 'completed')
    assert.equal(agentView(rState, {}, orphanCrash).status, 'stopped')
    const sections = taskSections(backgroundTasks(rState, 'root-probe', { connected: true }))
    assert.equal(sections.running.length, 0, 'settled orphan delegates must never be stuck in Running')
    assert.deepEqual(sections.finished.map((t) => t.threadId).sort(), [orphanDone, orphanCrash].sort())
    assert.equal(sections.finished.find((t) => t.threadId === orphanCrash).durationMs, 5_000)

    // (4) Subsequent thread/resume MUST STILL emit turn/completed for orphan delegates settled during thread/list
    const mark = b.notes.length
    await b.call('thread/resume', { threadId: 'root-probe', cwd: tmp })
    const resumeNotes = b.notes.slice(mark)
    const doneNote = resumeNotes.find((n) => n.m === 'turn/completed' && n.p.threadId === orphanDone)
    const crashNote = resumeNotes.find((n) => n.m === 'turn/completed' && n.p.threadId === orphanCrash)
    assert.ok(doneNote, 'relinkDelegate must emit turn/completed even when thread/list updated delegateStatus first')
    assert.equal(doneNote.p.turn.status, 'completed')
    assert.equal(doneNote.p.turn.durationMs, 5_000)
    assert.ok(crashNote, 'relinkDelegate must emit turn/completed for crashed orphan')
    assert.equal(crashNote.p.turn.status, 'interrupted')
    assert.equal(crashNote.p.turn.durationMs, 5_000)
  } finally {
    await b.close()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

// ============================================================================
// 28. AUDIT-R3-12: failed/interrupted compaction omits item/completed & cleans thread.autoCompaction
// ============================================================================
test('AUDIT-R3-12: failed/interrupted compaction omits item/completed (matching live & hydrate) and finishTurn clears autoCompaction', async () => {
  const tmp = mkTmp('audit-r3-12-')
  const stateDir = path.join(tmp, 'state')
  const fakeBin = writeScript(tmp, 'fake-compact', `
import readline from 'node:readline'
const send = (o) => process.stdout.write(JSON.stringify(o) + '\\n')
const update = (sid, u) => send({ jsonrpc: '2.0', method: 'session/update', params: { sessionId: sid, update: u } })
let pending = null
readline.createInterface({ input: process.stdin }).on('line', (line) => {
  if (!line.trim()) return
  const m = JSON.parse(line)
  if (m.method === 'initialize') return send({ jsonrpc: '2.0', id: m.id, result: { protocolVersion: 1, agentCapabilities: {} } })
  if (m.method === 'session/new') return send({ jsonrpc: '2.0', id: m.id, result: { sessionId: 'sess-cmp' } })
  if (m.method === 'session/cancel') {
    if (pending) { const p = pending; pending = null; send({ jsonrpc: '2.0', id: p.id, result: { stopReason: 'cancelled' } }) }
    return
  }
  if (m.method === 'session/prompt') {
    const text = (m.params?.prompt ?? []).map((p) => p.text ?? '').join('')
    if (text.includes('fail-compact')) return send({ jsonrpc: '2.0', id: m.id, error: { code: -32000, message: 'compaction error' } })
    if (text.includes('hang-compact')) { pending = { id: m.id }; return }
    if (text === 'auto-fail') {
      update('sess-cmp', { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: '__AUTO_START__' } })
      return send({ jsonrpc: '2.0', id: m.id, error: { code: -32000, message: 'turn crashed during auto compact' } })
    }
    if (text === 'auto-ok') {
      update('sess-cmp', { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: '__AUTO_START__' } })
      update('sess-cmp', { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: '__AUTO_DONE__' } })
      update('sess-cmp', { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'Recovered.' } })
      return send({ jsonrpc: '2.0', id: m.id, result: { stopReason: 'end_turn' } })
    }
    return send({ jsonrpc: '2.0', id: m.id, result: { stopReason: 'end_turn' } })
  }
  if (m.id != null) send({ jsonrpc: '2.0', id: m.id, result: {} })
})
`)
  const customAdapter = {
    ...antigravity,
    spareHost: false,
    compactCommand: '/compact',
    compactInstructions: true,
    filterUpdate(update) {
      const txt = update?.sessionUpdate === 'agent_message_chunk' ? update.content?.text : ''
      if (txt === '__AUTO_START__') return { drop: true, compaction: { phase: 'autoStarted' } }
      if (txt === '__AUTO_DONE__') return { drop: true, compaction: { phase: 'completed', tokensAfter: 5000 } }
      return antigravity.filterUpdate(update)
    },
  }
  const b = startBridge({
    adapter: customAdapter,
    env: { PATH: process.env.PATH, HOME: tmp, CODE_DESKTOP_AGENT_BINARY: fakeBin, CODE_DESKTOP_BRIDGE_STATE: stateDir },
  })
  try {
    await b.call('initialize', {})
    const { thread } = await b.call('thread/start', { cwd: tmp })

    // (a) Failed /compact turn -> NO item/completed; live reduce & reopened hydrate both report status: 'failed'
    const mFail = b.notes.length
    await b.call('thread/compact/start', { threadId: thread.id, codeDesktop: { instructions: 'fail-compact' } })
    await waitFor(() => b.notes.slice(mFail).some((n) => n.m === 'turn/completed' && n.p.threadId === thread.id))
    const failNotes = b.notes.slice(mFail)
    assert.ok(failNotes.some((n) => n.m === 'item/started' && n.p.item?.type === 'contextCompaction'))
    assert.equal(failNotes.some((n) => n.m === 'item/completed' && n.p.item?.type === 'contextCompaction'), false, 'failed compaction must not emit item/completed')
    let liveFail = emptyState
    for (const n of failNotes) liveFail = reduce(liveFail, { event: { kind: 'notification', method: n.m, params: n.p } })
    assert.equal(liveFail.items[thread.id].find((i) => i.type === 'contextCompaction')?.status, 'failed')
    const readFail = await b.call('thread/read', { threadId: thread.id, includeTurns: true })
    const hydFail = reduce(emptyState, { type: 'hydrate', id: thread.id, thread: readFail.thread })
    assert.equal(hydFail.items[thread.id].find((i) => i.type === 'contextCompaction')?.status, 'failed')

    // (b) Interrupted /compact turn -> NO item/completed; live reduce & reopened hydrate both report status: 'interrupted'
    const mInt = b.notes.length
    await b.call('thread/compact/start', { threadId: thread.id, codeDesktop: { instructions: 'hang-compact' } })
    await waitFor(() => b.notes.slice(mInt).some((n) => n.m === 'item/started' && n.p.item?.type === 'contextCompaction'))
    await b.call('turn/interrupt', { threadId: thread.id })
    await waitFor(() => b.notes.slice(mInt).some((n) => n.m === 'turn/completed' && n.p.threadId === thread.id))
    const intNotes = b.notes.slice(mInt)
    assert.equal(intNotes.some((n) => n.m === 'item/completed' && n.p.item?.type === 'contextCompaction'), false, 'interrupted compaction must not emit item/completed')
    let liveInt = emptyState
    for (const n of intNotes) liveInt = reduce(liveInt, { event: { kind: 'notification', method: n.m, params: n.p } })
    assert.equal(liveInt.items[thread.id].find((i) => i.type === 'contextCompaction')?.status, 'interrupted')
    const readInt = await b.call('thread/read', { threadId: thread.id, includeTurns: true })
    const hydInt = reduce(emptyState, { type: 'hydrate', id: thread.id, thread: readInt.thread })
    assert.equal(hydInt.items[thread.id].filter((i) => i.type === 'contextCompaction').at(-1)?.status, 'interrupted')

    // (c) autoCompaction abandoned on failed turn: cleared in finishTurn so subsequent turn's autoCompaction works!
    const mAuto1 = b.notes.length
    const { turn: tAuto1 } = await b.call('turn/start', { threadId: thread.id, input: [{ type: 'text', text: 'auto-fail', text_elements: [] }] })
    await waitFor(() => b.notes.slice(mAuto1).some((n) => n.m === 'turn/completed' && n.p.turn.id === tAuto1.id))
    const auto1Notes = b.notes.slice(mAuto1)
    assert.ok(auto1Notes.some((n) => n.m === 'item/started' && n.p.item?.type === 'contextCompaction'))
    assert.equal(auto1Notes.some((n) => n.m === 'item/completed' && n.p.item?.type === 'contextCompaction'), false, 'abandoned autoCompaction on failed turn must not emit item/completed')

    const mAuto2 = b.notes.length
    const { turn: tAuto2 } = await b.call('turn/start', { threadId: thread.id, input: [{ type: 'text', text: 'auto-ok', text_elements: [] }] })
    await waitFor(() => b.notes.slice(mAuto2).some((n) => n.m === 'turn/completed' && n.p.turn.id === tAuto2.id))
    const auto2Notes = b.notes.slice(mAuto2)
    assert.ok(auto2Notes.some((n) => n.m === 'item/started' && n.p.item?.type === 'contextCompaction'), 'finishTurn cleared thread.autoCompaction so next turn can auto-compact')
    assert.ok(auto2Notes.some((n) => n.m === 'item/completed' && n.p.item?.type === 'contextCompaction'))
  } finally {
    await b.close()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

// ============================================================================
// 29. AUDIT-R3-09: thread/fork copies source.permission; syncRevertedThread updates preview & deletes reverted subagents
// ============================================================================
test('AUDIT-R3-09: thread/fork copies source.permission and thread/revert updates preview and tombstones reverted subagents across restart', async () => {
  const tmp = mkTmp('audit-r3-09-')
  const stateDir = path.join(tmp, 'state')
  const extraRoot = path.join(tmp, 'extra-writable')
  const convDir = path.join(tmp, '.gemini', 'antigravity-cli', 'conversations')
  fs.mkdirSync(extraRoot, { recursive: true })
  const sub1 = '99999999-1111-4111-8111-111111111111'
  const sub2 = '99999999-2222-4222-8222-222222222222'
  writeAgySteps(convDir, sub1, [[101, 3], [15, 3]])
  writeAgySteps(convDir, sub2, [[101, 3], [15, 3]])

  const fakeBin = writeScript(tmp, 'fake-fork-rev', `
import readline from 'node:readline'
const send = (o) => process.stdout.write(JSON.stringify(o) + '\\n')
const update = (sid, u) => send({ jsonrpc: '2.0', method: 'session/update', params: { sessionId: sid, update: u } })
let n = 0
readline.createInterface({ input: process.stdin }).on('line', (line) => {
  if (!line.trim()) return
  const m = JSON.parse(line)
  if (m.method === 'initialize') return send({ jsonrpc: '2.0', id: m.id, result: { protocolVersion: 1, agentCapabilities: { loadSession: true, sessionCapabilities: { fork: {}, resume: {} } } } })
  if (m.method === 'session/new') return send({ jsonrpc: '2.0', id: m.id, result: { sessionId: 'sess-root-' + (++n) } })
  if (m.method === 'session/fork') return send({ jsonrpc: '2.0', id: m.id, result: { sessionId: 'sess-fork-' + (++n) } })
  if (m.method === 'session/resume' || m.method === 'session/load') return send({ jsonrpc: '2.0', id: m.id, result: { sessionId: m.params.sessionId } })
  if (m.method === 'session/prompt') {
    const sid = m.params.sessionId
    const text = (m.params?.prompt ?? []).map((p) => p.text ?? '').join('')
    if (text === 'turn-one-prompt') {
      update(sid, { sessionUpdate: 'tool_call', toolCallId: 'call_sub1', name: 'invoke_subagent', status: 'in_progress', kind: 'other', title: 'Run invoke_subagent', rawInput: { Role: 'One', Prompt: 'p1' } })
      update(sid, { sessionUpdate: 'tool_call_update', toolCallId: 'call_sub1', status: 'completed', content: [{ type: 'content', content: { type: 'text', text: JSON.stringify({ conversationId: ${JSON.stringify(sub1)}, result: 'ok1' }) } }] })
    } else if (text === 'turn-two-prompt') {
      update(sid, { sessionUpdate: 'tool_call', toolCallId: 'call_sub2', name: 'invoke_subagent', status: 'in_progress', kind: 'other', title: 'Run invoke_subagent', rawInput: { Role: 'Two', Prompt: 'p2' } })
      update(sid, { sessionUpdate: 'tool_call_update', toolCallId: 'call_sub2', status: 'completed', content: [{ type: 'content', content: { type: 'text', text: JSON.stringify({ conversationId: ${JSON.stringify(sub2)}, result: 'ok2' }) } }] })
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
  const env = { PATH: process.env.PATH, HOME: tmp, CODE_DESKTOP_AGENT_BINARY: fakeBin, CODE_DESKTOP_BRIDGE_STATE: stateDir }
  const b1 = startBridge({ adapter: customAdapter, env })
  let rootId
  let t1Id
  let t2Id
  try {
    await b1.call('initialize', {})
    const started = await b1.call('thread/start', {
      cwd: tmp,
      approvalPolicy: 'untrusted',
      sandbox: 'workspace-write',
      sandboxPolicy: { type: 'workspaceWrite', writableRoots: [extraRoot] },
    })
    rootId = started.thread.id
    assert.equal(started.approvalPolicy, 'untrusted')

    const r1 = await b1.call('turn/start', { threadId: rootId, input: [{ type: 'text', text: 'turn-one-prompt', text_elements: [] }] })
    t1Id = r1.turn.id
    await waitFor(() => b1.notes.some((n) => n.m === 'turn/completed' && n.p.turn.id === t1Id))
    await waitFor(() => b1.notes.some((n) => n.m === 'item/completed' && n.p.item?.id === 'call_sub1' && n.p.item?.receiverThreadIds?.includes(sub1)), 4000)

    const r2 = await b1.call('turn/start', { threadId: rootId, input: [{ type: 'text', text: 'turn-two-prompt', text_elements: [] }] })
    t2Id = r2.turn.id
    await waitFor(() => b1.notes.some((n) => n.m === 'turn/completed' && n.p.turn.id === t2Id))
    await waitFor(() => b1.notes.some((n) => n.m === 'item/completed' && n.p.item?.id === 'call_sub2' && n.p.item?.receiverThreadIds?.includes(sub2)), 4000)

    // (a) thread/fork without explicit permission overrides must inherit source.permission!
    const forked = await b1.call('thread/fork', { threadId: rootId })
    assert.equal(forked.approvalPolicy, 'untrusted', 'fork must inherit source approvalPolicy')
    assert.ok(forked.sandbox?.writableRoots?.includes(extraRoot), 'fork must inherit source writableRoots')

    // (b) Revert before turn 2: sub2 must be marked deleted in store and excluded from thread/list, while sub1 stays
    await b1.call('thread/revert', { threadId: rootId, beforeTurnId: t2Id })
    const subsAfterRev1 = (await b1.call('thread/list', { sourceKinds: ['subAgentThreadSpawn'] })).data.map((t) => t.id)
    assert.equal(subsAfterRev1.includes(sub1), true, 'sub1 from kept Turn 1 remains listed')
    assert.equal(subsAfterRev1.includes(sub2), false, 'sub2 from reverted Turn 2 must not appear in thread/list')
    await assert.rejects(b1.call('thread/read', { threadId: sub2 }), /not available/)

    // (c) Restart bridge on same stateDir: sub2 must NOT resurrect on resume/list
    await b1.close()
    const b2 = startBridge({ adapter: customAdapter, env })
    try {
      await b2.call('initialize', {})
      await b2.call('thread/resume', { threadId: rootId, cwd: tmp })
      const subsAfterRestart = (await b2.call('thread/list', { sourceKinds: ['subAgentThreadSpawn'] })).data.map((t) => t.id)
      assert.equal(subsAfterRestart.includes(sub2), false, 'reverted sub2 must stay deleted after bridge restart')
      assert.equal(subsAfterRestart.includes(sub1), true)

      // (d) Revert to 0 turns: meta.preview must clear to '' and sub1 must be deleted too
      await b2.call('thread/revert', { threadId: rootId, beforeTurnId: t1Id })
      const readEmpty = await b2.call('thread/read', { threadId: rootId })
      assert.equal(readEmpty.thread.preview, '', 'reverting all turns must clear stale meta.preview')
      const subsAfterRev0 = (await b2.call('thread/list', { sourceKinds: ['subAgentThreadSpawn'] })).data.map((t) => t.id)
      assert.equal(subsAfterRev0.includes(sub1), false, 'sub1 deleted when Turn 1 is reverted')
    } finally {
      await b2.close()
    }
  } finally {
    await b1.close()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

// ============================================================================
// 30. AUDIT-R3-06: staleAll drops spare, warmSpare exit cleans threadDir, takeSpare vs shutdown race leaks no orphan
// ============================================================================
test('AUDIT-R3-06: staleAll drops spare, spare exit removes threadDir, and takeSpare vs shutdown race leaks zero orphan processes', async () => {
  const tmp = mkTmp('audit-r3-06-')
  const stateDir = path.join(tmp, 'state')
  const pidLog = path.join(tmp, 'spare-pids.log')
  const modeFile = path.join(tmp, 'mode.txt')
  fs.writeFileSync(modeFile, 'normal')

  const fakeBin = writeScript(tmp, 'agy', `
import fs from 'node:fs'
import readline from 'node:readline'
if (process.argv.includes('--version')) { console.log('1.5.21'); process.exit(0) }
fs.appendFileSync(${JSON.stringify(pidLog)}, process.pid + '\\n')
const send = (o) => process.stdout.write(JSON.stringify(o) + '\\n')
let seq = 0
readline.createInterface({ input: process.stdin }).on('line', (line) => {
  if (!line.trim()) return
  const m = JSON.parse(line)
  if (m.method === 'initialize') return send({ jsonrpc: '2.0', id: m.id, result: { protocolVersion: 1, agentCapabilities: { loadSession: true } } })
  if (m.method === 'session/list') {
    const mode = fs.readFileSync(${JSON.stringify(modeFile)}, 'utf8').trim()
    if (mode === 'delay-list') {
      // Hold session/list open until shutdown kills us or 500ms passes
      setTimeout(() => send({ jsonrpc: '2.0', id: m.id, result: { sessions: [] } }), 500)
      return
    }
    send({ jsonrpc: '2.0', id: m.id, result: { sessions: [] } })
    if (mode === 'crash-after-list') setTimeout(() => process.exit(1), 60)
    return
  }
  if (m.method === 'session/new') return send({ jsonrpc: '2.0', id: m.id, result: { sessionId: 'sess-' + process.pid + '-' + (++seq) } })
  if (m.id != null) send({ jsonrpc: '2.0', id: m.id, result: {} })
})
`)
  const readPids = () => fs.existsSync(pidLog) ? [...new Set(fs.readFileSync(pidLog, 'utf8').trim().split('\n').map(Number).filter(Boolean))] : []
  const pendingDirs = () => {
    const dir = path.join(stateDir, 'threads')
    return fs.existsSync(dir) ? fs.readdirSync(dir).filter((name) => name.startsWith('pending-')) : []
  }
  const env = { PATH: process.env.PATH, HOME: tmp, CODE_DESKTOP_AGENT_BINARY: fakeBin, CODE_DESKTOP_AGENT_VERSION: '1.5.21', CODE_DESKTOP_BRIDGE_STATE: stateDir }
  const b = startBridge({ adapter: antigravity, env })
  try {
    await b.call('initialize', {})
    // Start thread 1 -> creates host1 and automatically warms spare1
    const t1 = await b.call('thread/start', { cwd: tmp })
    await waitFor(() => readPids().length >= 2, 5000)
    const [host1Pid, spare1Pid] = readPids()
    assert.ok(pidAlive(spare1Pid), 'warm spare1 spawned')

    // (a) staleAll() via config/mcpServer/reload MUST drop spare1 and remove its pending-* dir
    await b.call('config/mcpServer/reload', {})
    await waitFor(() => !pidAlive(spare1Pid), 4000)
    // Only t1's launchDir pending-* remains; spare1's pending-* was cleaned
    assert.equal(pendingDirs().length, 1, 'staleAll dropped spare1 and deleted its threadDir')

    // (b) warmSpare unexpected exit removes entry.threadDir
    fs.writeFileSync(modeFile, 'crash-after-list')
    const t2 = await b.call('thread/start', { cwd: tmp })
    // t2 spawns fresh host2 (did NOT reuse killed spare1), then warms spare2 which crashes after session/list
    await waitFor(() => readPids().length >= 4, 5000)
    const spare2Pid = readPids()[3]
    await waitFor(() => !pidAlive(spare2Pid), 4000)
    await waitFor(() => pendingDirs().length === 2, 4000) // only t1 and t2's launchDirs remain (spare2's pending-* removed!)
    assert.ok(t1.thread.id !== t2.thread.id && host1Pid > 0)

    // (c) takeSpare awaiting entry.ready racing with shutdown() must NOT leak orphan process or spawn replacement
    fs.writeFileSync(modeFile, 'delay-list')
    await b.call('thread/start', { cwd: tmp }) // starts t3 and begins warming spare3 (with delayed session/list!)
    await waitFor(() => readPids().length >= 6, 5000)
    const spare3Pid = readPids()[5]
    assert.ok(pidAlive(spare3Pid), 'spare3 spawned with pending entry.ready')
    // Start t4 so it enters takeSpare() and awaits spare3's entry.ready, then immediately shut down!
    const t4Promise = b.call('thread/start', { cwd: tmp }).catch(() => null)
    await sleep(60)
    await b.close()
    await t4Promise
    await waitFor(() => readPids().every((pid) => !pidAlive(pid)), 4000)
    assert.equal(readPids().length, 6, 'shutdown during takeSpare must not spawn a fresh replacement host')
  } finally {
    await b.close()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})
