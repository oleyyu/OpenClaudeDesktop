import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import { createRequire, syncBuiltinESMExports } from 'node:module'
import os from 'node:os'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { PassThrough } from 'node:stream'
import test from 'node:test'

import antigravity, {
  antigravityAgentFacts,
  antigravityBackgroundState,
  antigravitySubagentState,
  antigravityWorkflowFromProgress,
  dbFingerprint,
  readAntigravitySessionUsage,
  readLatestCheckpointInfo,
} from '../packages/acp-bridge/src/agents/antigravity.js'
import { serve } from '../packages/acp-bridge/src/server.js'
import { ThreadStore } from '../packages/acp-bridge/src/store.js'
import { LineTransport } from '../packages/acp-bridge/src/transport.js'
import { UsageLedger } from '../packages/acp-bridge/src/usage.js'

const require = createRequire(import.meta.url)
const cjsChildProcess = require('node:child_process')

function encodeVarint(num) {
  const bytes = []
  let v = Math.floor(num)
  while (v >= 0x80) {
    bytes.push((v & 0x7f) | 0x80)
    v = Math.floor(v / 128)
  }
  bytes.push(v)
  return Buffer.from(bytes)
}

function protoVarintField(field, value) {
  return Buffer.concat([encodeVarint(field * 8 + 0), encodeVarint(value)])
}

function protoBytesField(field, buf) {
  const payload = Buffer.isBuffer(buf) ? buf : Buffer.from(buf, 'utf8')
  return Buffer.concat([encodeVarint(field * 8 + 2), encodeVarint(payload.length), payload])
}

function buildStepUsageBlob({ input = 120, cached = 30, output = 45, reasoning = 10, startedSec = 1_750_000_000, completedSec = 1_750_000_005 } = {}) {
  const usageMsg = Buffer.concat([
    protoVarintField(2, input - cached),
    protoVarintField(3, output),
    protoVarintField(5, cached),
    protoVarintField(9, reasoning),
  ])
  const createdMsg = protoVarintField(1, startedSec)
  const completedMsg = protoVarintField(1, completedSec)
  return Buffer.concat([
    protoBytesField(1, createdMsg),
    protoBytesField(8, completedMsg),
    protoBytesField(9, usageMsg),
  ])
}

function buildGenMetadataBlob(model = 'gemini-4-neon-high') {
  const sub = protoBytesField(28, model)
  return protoBytesField(3, sub)
}

function buildToolCallStepPayload(callId, toolName) {
  const inner = Buffer.concat([
    protoBytesField(1, callId),
    protoBytesField(2, toolName),
  ])
  return protoBytesField(5, protoBytesField(4, inner))
}

function createAgyConversationDb(homeDir, sessionId) {
  const convDir = path.join(homeDir, '.gemini', 'antigravity-cli', 'conversations')
  fs.mkdirSync(convDir, { recursive: true })
  const file = path.join(convDir, `${sessionId}.db`)
  const db = new DatabaseSync(file)
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE steps (
      idx INTEGER PRIMARY KEY,
      step_type INTEGER,
      status INTEGER,
      metadata BLOB,
      step_payload BLOB,
      error_details BLOB
    );
    CREATE TABLE gen_metadata (
      idx INTEGER PRIMARY KEY,
      data BLOB
    );
    CREATE TABLE executor_metadata (
      idx INTEGER PRIMARY KEY,
      data BLOB
    );
  `)
  return { file, db }
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

test('(a) backgroundProcesses, backgroundShown, and stopBackground spawn 0 /bin/ps when entries are ended, host exited, or integer pgids are known', async (t) => {
  let psCalls = 0
  const origExecFileSync = cjsChildProcess.execFileSync
  cjsChildProcess.execFileSync = function patchedExecFileSync(file, ...rest) {
    if (String(file).endsWith('/ps') || file === 'ps') psCalls += 1
    return origExecFileSync.call(this, file, ...rest)
  }
  syncBuiltinESMExports()
  t.after(() => {
    cjsChildProcess.execFileSync = origExecFileSync
    syncBuiltinESMExports()
  })

  // 1. Missing or exited host marks live entries ended immediately with 0 ps spawns.
  const exitedThread = {
    id: 'session-exited',
    cwd: '/tmp',
    host: { exited: true, child: { pid: process.pid } },
    agyBackground: new Map([
      ['cmd-1', { command: 'npm run dev', ended: false }],
    ]),
  }
  assert.deepEqual(antigravity.backgroundProcesses(exitedThread, { env: {} }), [])
  assert.equal(exitedThread.agyBackground.get('cmd-1').ended, true)
  assert.equal(psCalls, 0)

  const noHostThread = {
    id: 'session-no-host',
    cwd: '/tmp',
    host: null,
    agyBackground: new Map([
      ['cmd-2', { command: 'tail -f app.log', ended: false }],
    ]),
  }
  assert.deepEqual(antigravity.backgroundProcesses(noHostThread, { env: {} }), [])
  assert.equal(noHostThread.agyBackground.get('cmd-2').ended, true)
  assert.equal(psCalls, 0)

  // 2. All entries already ended -> early return before hostCommandGroups.
  const allEndedThread = {
    id: 'session-all-ended',
    cwd: '/tmp',
    host: { exited: false, child: { pid: process.pid } },
    agyBackground: new Map([
      ['cmd-done', { command: 'echo ok', ended: true, pgid: process.pid }],
    ]),
  }
  assert.deepEqual(antigravity.backgroundProcesses(allEndedThread, { env: {} }), [])
  assert.equal(psCalls, 0)

  // 3. Real detached child process group: live integer pgid + stopBackground + dead integer pgid all spawn 0 /bin/ps.
  const sleeper = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 30000)'], {
    detached: true,
    stdio: 'ignore',
  })
  t.after(() => {
    try { process.kill(-sleeper.pid, 'SIGKILL') } catch {}
  })
  assert.ok(Number.isInteger(sleeper.pid) && sleeper.pid > 1)

  const livePgidThread = {
    id: 'session-known-pgid',
    cwd: '/tmp',
    host: { exited: false, child: { pid: process.pid } },
    agyBackground: new Map([
      ['cmd-live', { command: 'node sleeper', description: 'Dev watcher', startedAt: 12345, ended: false, pgid: sleeper.pid }],
    ]),
  }
  const activeList = antigravity.backgroundProcesses(livePgidThread, { env: {} })
  assert.equal(activeList.length, 1)
  assert.equal(activeList[0].osPid, sleeper.pid)
  assert.equal(activeList[0].processId, 'cmd-live')
  assert.equal(psCalls, 0)

  const exitPromise = new Promise((resolve) => sleeper.once('exit', resolve))
  const stopped = antigravity.stopBackground(livePgidThread, 'cmd-live')
  assert.equal(stopped, true)
  assert.equal(livePgidThread.agyBackground.get('cmd-live').ended, true)
  assert.equal(psCalls, 0)
  await exitPromise

  // Re-test dead integer pgid detection via groupAlive(pgid) -> ESRCH -> marks ended with 0 /bin/ps spawns.
  livePgidThread.agyBackground.set('cmd-dead', { command: 'node dead', ended: false, pgid: sleeper.pid })
  assert.deepEqual(antigravity.backgroundProcesses(livePgidThread, { env: {} }), [])
  assert.equal(livePgidThread.agyBackground.get('cmd-dead').ended, true)
  assert.equal(psCalls, 0)

  // 4. backgroundShown moving only workflow / schedule IDs (pendingBind.length === 0) spawns 0 /bin/ps.
  const wfSchedThread = {
    id: 'session-wf-sched',
    cwd: '/tmp',
    host: { exited: false, child: { pid: process.pid } },
    agyWorkflows: new Set(['wf-call-1']),
    agySchedules: new Map([['sched-call-1', { id: 'sched-call-1', ended: false }]]),
    agyCommands: new Map(),
  }
  antigravity.backgroundShown(wfSchedThread, ['wf-call-1', 'sched-call-1'], { env: {} })
  assert.equal(wfSchedThread.agyWorkflows.has('wf-call-1'), false)
  assert.equal(wfSchedThread.agySchedules.get('sched-call-1').ended, true)
  assert.equal(psCalls, 0)

  // 5. Positive control: an unresolved live command WITHOUT pgid lazily invokes /bin/ps once to bind pgid.
  const unboundThread = {
    id: 'session-unbound',
    cwd: '/tmp',
    host: { exited: false, child: { pid: process.pid } },
    agyBackground: new Map([
      ['cmd-unbound', { command: 'nonexistent-cmd-xyz', ended: false }],
    ]),
  }
  const unboundList = antigravity.backgroundProcesses(unboundThread, { env: {} })
  assert.equal(unboundList.length, 1)
  assert.equal(psCalls, 1)
})

test('(b) WAL-safe dbFingerprint LRU cache avoids re-opening unchanged DBs, invalidates on WAL/DB writes, skips gen_metadata on live usage, and backs off settleBackgroundIdle', async (t) => {
  const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-power-db-'))
  t.after(() => fs.rmSync(tmpHome, { recursive: true, force: true }))
  const env = { HOME: tmpHome }

  assert.equal(dbFingerprint(path.join(tmpHome, 'missing.db')), null)

  const sessionId = '11111111-1111-4111-8111-111111111111'
  const { file, db } = createAgyConversationDb(tmpHome, sessionId)
  t.after(() => { try { db.close() } catch {} })

  db.prepare('INSERT INTO gen_metadata (idx, data) VALUES (?, ?)').run(1, buildGenMetadataBlob('gemini-4-carbon-high'))
  db.prepare('INSERT INTO steps (idx, step_type, status, metadata) VALUES (?, ?, ?, ?)').run(
    1,
    15, // STEP_PLANNER_RESPONSE
    3,  // STEP_STATUS_DONE
    buildStepUsageBlob({ input: 200, cached: 50, output: 80, reasoning: 20 }),
  )

  const fp1 = dbFingerprint(file)
  assert.ok(typeof fp1 === 'string' && fp1.split(':').length === 4)

  let prepareCalls = 0
  let genMetadataQueries = 0
  const origPrepare = DatabaseSync.prototype.prepare
  t.mock.method(DatabaseSync.prototype, 'prepare', function spiedPrepare(sql, ...rest) {
    prepareCalls += 1
    if (String(sql).includes('gen_metadata')) genMetadataQueries += 1
    return origPrepare.call(this, sql, ...rest)
  })

  // 1. antigravityBackgroundState caches by (file, fingerprint) and invalidates on WAL mutation + checkpoint.
  const bg1 = antigravityBackgroundState(env, sessionId)
  assert.deepEqual(bg1, { idle: true, running: 0, runningCommands: 0, runningWorkflows: 0, runningSchedules: 0 })
  assert.ok(prepareCalls > 0)

  prepareCalls = 0
  const bg2 = antigravityBackgroundState(env, sessionId)
  assert.deepEqual(bg2, { idle: true, running: 0, runningCommands: 0, runningWorkflows: 0, runningSchedules: 0 })
  assert.equal(prepareCalls, 0, 'second read on unchanged DB must hit fingerprint cache without opening SQLite')

  // Mutate via WAL without checkpointing: WAL size/mtime changes fingerprint immediately.
  origPrepare.call(db, 'INSERT INTO steps (idx, step_type, status, step_payload) VALUES (?, ?, ?, ?)').run(
    2,
    132, // STEP_RUN_COMMAND
    2,   // STEP_STATUS_RUNNING
    buildToolCallStepPayload('wf-1', 'run_workflow'),
  )
  const fp2 = dbFingerprint(file)
  assert.notEqual(fp2, fp1, 'WAL write must immediately change dbFingerprint')

  prepareCalls = 0
  const bg3 = antigravityBackgroundState(env, sessionId)
  assert.equal(bg3.idle, false)
  assert.equal(bg3.running, 1)
  assert.equal(bg3.runningWorkflows, 1)
  assert.ok(prepareCalls > 0, 'changed WAL fingerprint must invalidate cache and re-read SQLite')

  // Checkpoint WAL into main .db file -> fingerprint updates again, then caches cleanly.
  db.exec('PRAGMA wal_checkpoint(TRUNCATE);')
  const fp3 = dbFingerprint(file)
  assert.notEqual(fp3, fp2)
  prepareCalls = 0
  const bg4 = antigravityBackgroundState(env, sessionId)
  assert.equal(bg4.runningWorkflows, 1)
  assert.ok(prepareCalls > 0)
  prepareCalls = 0
  antigravityBackgroundState(env, sessionId)
  assert.equal(prepareCalls, 0)

  // 2. Dynamic Date.now()-relative quiet window evaluation on cached subagent/agent raw state!
  const subId = '22222222-2222-4222-8222-222222222222'
  const subDb = createAgyConversationDb(tmpHome, subId)
  t.after(() => { try { subDb.db.close() } catch {} })
  // Last step is a non-finish tool step DONE (between steps): running while within SUBAGENT_QUIET_MS (180s), completed once quiet > 180s.
  origPrepare.call(subDb.db, 'INSERT INTO gen_metadata (idx, data) VALUES (?, ?)').run(1, buildGenMetadataBlob('claude-sonnet-5-5'))
  origPrepare.call(subDb.db, 'INSERT INTO steps (idx, step_type, status, metadata, step_payload) VALUES (?, ?, ?, ?, ?)').run(
    1,
    132,
    3,
    buildStepUsageBlob({ input: 300, cached: 100, output: 60 }),
    buildToolCallStepPayload('read-1', 'read_file'),
  )
  const subTouched = fs.statSync(`${subDb.file}-wal`).size > 0
    ? Math.max(fs.statSync(subDb.file).mtimeMs, fs.statSync(`${subDb.file}-wal`).mtimeMs)
    : fs.statSync(subDb.file).mtimeMs

  prepareCalls = 0
  const stateFresh = antigravitySubagentState(env, subId, { now: subTouched + 1_000 })
  assert.equal(stateFresh, 'running')
  assert.ok(prepareCalls > 0)

  prepareCalls = 0
  const stateQuietExpired = antigravitySubagentState(env, subId, { now: subTouched + 200_000 })
  assert.equal(stateQuietExpired, 'completed', 'quiet window must be evaluated dynamically even on cache hit')
  assert.equal(prepareCalls, 0, 'cached raw DB state must avoid re-opening SQLite')

  // 3. includeModel: false skips gen_metadata in readAntigravitySessionUsage, liveTurnUsage, and antigravityAgentFacts;
  //    settled antigravityAgentFacts & readLatestCheckpointInfo hit LRU cache on repeat reads.
  genMetadataQueries = 0
  prepareCalls = 0
  const facts1 = antigravityAgentFacts(env, subId, { now: subTouched + 200_000, settled: true })
  assert.equal(facts1.state, 'completed')
  assert.equal(facts1.tokens, 360)
  assert.equal(facts1.toolCalls, 1)
  assert.equal(genMetadataQueries, 0, 'antigravityAgentFacts must skip gen_metadata')

  prepareCalls = 0
  const facts2 = antigravityAgentFacts(env, subId, { now: subTouched + 205_000, settled: true })
  assert.deepEqual(facts2, facts1)
  assert.equal(prepareCalls, 0, 'settled antigravityAgentFacts must hit fingerprint cache')

  prepareCalls = 0
  const ck1 = readLatestCheckpointInfo(env, sessionId)
  assert.equal(ck1.atLatestCheckpoint, false)
  assert.equal(ck1.lastUsageUsed, 280)
  assert.ok(prepareCalls > 0)
  prepareCalls = 0
  const ck2 = readLatestCheckpointInfo(env, sessionId)
  assert.deepEqual(ck2, ck1)
  assert.equal(prepareCalls, 0, 'readLatestCheckpointInfo must hit fingerprint cache')

  genMetadataQueries = 0
  const liveUsage = antigravity.liveTurnUsage({ env }, { id: sessionId })
  assert.deepEqual(liveUsage.usage, {
    inputTokens: 200,
    cachedInputTokens: 50,
    outputTokens: 80,
    reasoningOutputTokens: 20,
  })
  assert.equal(genMetadataQueries, 0, 'liveTurnUsage must pass includeModel: false and skip gen_metadata')

  const noModelUsage = readAntigravitySessionUsage(env, sessionId, { includeModel: false })
  assert.equal(noModelUsage.model, null)
  assert.equal(genMetadataQueries, 0)

  const withModelUsage = readAntigravitySessionUsage(env, sessionId, { includeModel: true })
  assert.equal(withModelUsage.model, 'gemini-4-carbon')
  assert.equal(genMetadataQueries, 1)

  // 4. filterUpdate resets thread.agyTurnReplied = false on root-session tool_call (not replay, not child relay).
  const rootThread = { id: sessionId, host: { exited: false } }
  antigravity.filterUpdate({ sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'Starting workflow...' } }, rootThread)
  assert.equal(rootThread.agyTurnReplied, true)
  // Relayed child tool_call and replay tool_call must NOT reset agyTurnReplied.
  antigravity.filterUpdate({ sessionUpdate: 'tool_call', toolCallId: `${subId}:child-call-1`, title: 'Run read_file' }, rootThread)
  assert.equal(rootThread.agyTurnReplied, true)
  antigravity.filterUpdate({ sessionUpdate: 'tool_call', toolCallId: 'replay-call', title: 'Run read_file' }, rootThread, { replay: true })
  assert.equal(rootThread.agyTurnReplied, true)
  // Foreground root tool_call (run_workflow) resets agyTurnReplied = false so backgroundIdleDelay is null instead of 300ms!
  antigravity.filterUpdate({ sessionUpdate: 'tool_call', toolCallId: 'wf-root-1', _meta: { toolName: 'run_workflow' }, status: 'in_progress' }, rootThread)
  assert.equal(rootThread.agyTurnReplied, false)
  assert.equal(antigravity.backgroundIdleDelay({}, rootThread), null)
  // Once root replies after launching workflow, backgroundIdleDelay becomes 300ms again.
  antigravity.filterUpdate({ sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'Workflow running in background.' } }, rootThread)
  assert.equal(rootThread.agyTurnReplied, true)
  assert.equal(antigravity.backgroundIdleDelay({}, rootThread), 300)

  // 5. server.js settleBackgroundIdle exponential backoff (300 -> 600 -> 1200 -> 2500ms) and reset to 0 on new root work.
  const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'acp-idle-backoff-'))
  const agentScript = path.join(stateDir, 'mock-backoff-agent.mjs')
  fs.writeFileSync(
    agentScript,
    `
    import readline from 'node:readline'
    const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity })
    const send = (msg) => process.stdout.write(JSON.stringify(msg) + '\\n')
    rl.on('line', (line) => {
      if (!line.trim()) return
      const msg = JSON.parse(line)
      if (msg.method === 'initialize') {
        send({ jsonrpc: '2.0', id: msg.id, result: { protocolVersion: 1, agentCapabilities: {} } })
      } else if (msg.method === 'session/new') {
        send({ jsonrpc: '2.0', id: msg.id, result: { sessionId: 'backoff-session-1' } })
      } else if (msg.method === 'session/prompt') {
        send({ jsonrpc: '2.0', method: 'session/update', params: { sessionId: msg.params.sessionId, update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'working' } } } })
        setTimeout(() => {
          send({ jsonrpc: '2.0', method: 'session/update', params: { sessionId: msg.params.sessionId, update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'more root work' } } } })
        }, 1150)
        setTimeout(() => {
          send({ jsonrpc: '2.0', id: msg.id, result: { stopReason: 'end_turn' } })
        }, 1700)
      }
    })
    `,
  )

  const idleCheckTimes = []
  const mockAdapter = {
    id: 'mock-backoff',
    name: 'MockBackoff',
    binaryNames: ['node'],
    clientCapabilities: {},
    modeIds: { default: 'default', plan: 'plan' },
    home: () => stateDir,
    agentPaths: () => [stateDir],
    launch: () => ({ args: [agentScript], env: {} }),
    backgroundIdleDelay: () => 300,
    backgroundIdle: () => {
      idleCheckTimes.push(Date.now())
      return null // stays busy so settleBackgroundIdle re-arms with backoff
    },
  }

  const clientToServer = new PassThrough()
  const serverToClient = new PassThrough()
  const server = serve({
    input: clientToServer,
    output: serverToClient,
    env: { ...process.env, PATH: `${path.dirname(process.execPath)}:${process.env.PATH || ''}`, CODE_DESKTOP_BRIDGE_STATE: stateDir },
    adapter: mockAdapter,
    log: () => {},
  })
  const completedTurns = []
  const client = new LineTransport(serverToClient, clientToServer, {
    onNotification: (method, params) => {
      if (method === 'turn/completed') completedTurns.push(params)
    },
  })
  client.start()
  t.after(async () => {
    client.close()
    await server.shutdown()
    fs.rmSync(stateDir, { recursive: true, force: true })
  })

  await client.request('initialize', { clientInfo: { name: 'test', version: '1.0' } }).promise
  const started = await client.request('thread/start', {
    cwd: stateDir,
    approvalPolicy: 'never',
    sandbox: 'danger-full-access',
  }).promise
  await client.request('turn/start', {
    threadId: started.thread.id,
    input: [{ type: 'text', text: 'go', text_elements: [] }],
  }).promise

  for (let i = 0; i < 60 && !completedTurns.length; i++) await wait(50)
  assert.equal(completedTurns.length, 1)
  assert.equal(completedTurns[0].turn.status, 'completed', JSON.stringify(completedTurns[0].turn.error))
  // Timeline:
  // t=0ms: first root chunk -> arm(300ms) -> check #1 at ~300ms -> re-arm(600ms) -> check #2 at ~900ms -> re-arm(1200ms)
  // t=1150ms: second root chunk cancels 1200ms timer and resets backoff to 300ms -> check #3 at ~1450ms!
  assert.equal(idleCheckTimes.length, 3, `expected 3 backed-off checks instead of 5+ 300ms spins, got ${idleCheckTimes.length}`)
  const gap12 = idleCheckTimes[1] - idleCheckTimes[0]
  assert.ok(gap12 >= 500 && gap12 < 950, `second check should back off to ~600ms (got ${gap12}ms)`)
  const gap23 = idleCheckTimes[2] - idleCheckTimes[1]
  assert.ok(gap23 >= 400 && gap23 < 850, `new root work at 1150ms should reset backoff to 300ms (gap23=${gap23}ms)`)
})

test('(c) thread/list pre-filters subagents by codeDesktop.parentThreadId before threadObject() and caches runnerFolders()', async (t) => {
  const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'acp-list-prefilter-'))
  const runsDir = path.join(stateDir, 'workflow-runs')
  const liveRunnerDir = path.join(runsDir, String(process.pid))
  fs.mkdirSync(liveRunnerDir, { recursive: true })
  fs.writeFileSync(
    path.join(liveRunnerDir, 'index.json'),
    JSON.stringify({ version: 1, threads: { 'wf-runner-thread-1': { cwd: stateDir, preview: 'runner internal' } } }),
  )

  const seedStore = new ThreadStore(stateDir)
  seedStore.update('parent-A', { cwd: stateDir, preview: 'Parent A', createdAt: 1000, updatedAt: 2000 })
  seedStore.update('parent-B', { cwd: stateDir, preview: 'Parent B', createdAt: 1000, updatedAt: 2000 })
  seedStore.update('sub-A1', {
    cwd: stateDir,
    parentThreadId: 'parent-A',
    rootThreadId: 'parent-A',
    subagent: true,
    delegate: true,
    delegateStatus: 'running',
    preview: 'Worker A1',
    createdAt: 10_000,
    updatedAt: 20_000,
  })
  seedStore.update('sub-A2', {
    cwd: stateDir,
    parentThreadId: 'parent-A',
    rootThreadId: 'parent-A',
    subagent: true,
    delegate: true,
    delegateStatus: 'completed',
    preview: 'Worker A2',
    createdAt: 15_000,
    updatedAt: 30_000,
  })
  for (let i = 1; i <= 12; i++) {
    seedStore.update(`sub-B${i}`, {
      cwd: stateDir,
      parentThreadId: 'parent-B',
      rootThreadId: 'parent-B',
      subagent: true,
      delegate: true,
      delegateStatus: i % 2 === 0 ? 'running' : 'completed',
      preview: `Worker B${i}`,
      createdAt: 1300 + i,
      updatedAt: 2300 + i,
    })
  }
  seedStore.flush()

  const inspectedDelegates = []
  const mockAdapter = {
    id: 'mock-prefilter',
    name: 'MockPrefilter',
    binaryNames: ['node'],
    clientCapabilities: {},
    home: () => stateDir,
    agentPaths: () => [stateDir],
    launch: () => ({ args: [], env: {} }),
    listSessions: async () => [
      { sessionId: 'wf-runner-thread-1', cwd: stateDir, preview: 'should be excluded by runnerFolders' },
      { sessionId: 'cli-main-1', cwd: stateDir, preview: 'CLI session 1', createdAt: 1500, updatedAt: 2500 },
    ],
    delegateState: (_ctx, id) => {
      inspectedDelegates.push(`state:${id}`)
      return 'running'
    },
    delegateFacts: (_ctx, id) => {
      inspectedDelegates.push(`facts:${id}`)
      return { startedAtMs: 1000, completedAtMs: 2000, durationMs: 1000, toolUses: 2, model: 'gemini-4-neon', tokens: { inputTokens: 50, outputTokens: 20 } }
    },
  }

  const input = new PassThrough()
  const output = new PassThrough()
  const server = serve({
    input,
    output,
    env: { ...process.env, PATH: `${path.dirname(process.execPath)}:${process.env.PATH || ''}`, CODE_DESKTOP_BRIDGE_STATE: stateDir },
    adapter: mockAdapter,
    log: () => {},
  })
  t.after(async () => {
    await server.shutdown()
    fs.rmSync(stateDir, { recursive: true, force: true })
  })

  // 1. Pre-filtered subagent list for parent-A must NEVER invoke threadObject (delegateState/delegateFacts) on parent-B's 12 subagents!
  const resA = await server.handle('thread/list', {
    sourceKinds: ['subAgentThreadSpawn'],
    codeDesktop: { parentThreadId: 'parent-A' },
  })
  assert.deepEqual(resA.data.map((row) => row.id), ['sub-A2', 'sub-A1'])
  assert.ok(
    inspectedDelegates.every((entry) => entry.endsWith(':sub-A1') || entry.endsWith(':sub-A2')),
    `expected zero delegate DB reads for parent-B subagents, got: ${inspectedDelegates.join(', ')}`,
  )

  // 2. runnerFolders() 3000ms cache by directory mtimeMs avoids repeated readdirSync on runsDir while excluding runner threads.
  let runsReaddirCount = 0
  const origReaddirSync = fs.readdirSync
  t.mock.method(fs, 'readdirSync', function spiedReaddir(target, ...rest) {
    if (path.resolve(String(target)) === path.resolve(runsDir)) runsReaddirCount += 1
    return origReaddirSync.call(this, target, ...rest)
  })

  runsReaddirCount = 0
  const mainList1 = await server.handle('thread/list', {})
  assert.equal(mainList1.data.some((row) => row.id === 'wf-runner-thread-1'), false)
  assert.equal(mainList1.data.some((row) => row.id === 'cli-main-1'), true)
  assert.equal(runsReaddirCount, 0, 'warm runnerFolders cache from earlier call within 3000ms should hit without readdirSync')

  // Mutating the runner directory (atomic temp + rename of index.json bumps sub-directory mtimeMs) invalidates cache immediately!
  const tempIdx = path.join(liveRunnerDir, 'index.json.tmp')
  fs.writeFileSync(
    tempIdx,
    JSON.stringify({
      version: 1,
      threads: {
        'wf-runner-thread-1': { cwd: stateDir, preview: 'runner internal' },
        'wf-runner-thread-2': { cwd: stateDir, preview: 'runner internal 2' },
      },
    }),
  )
  const futureSec = Math.ceil((Date.now() + 2000) / 1000)
  fs.renameSync(tempIdx, path.join(liveRunnerDir, 'index.json'))
  fs.utimesSync(liveRunnerDir, futureSec, futureSec)

  await server.handle('thread/list', { sourceKinds: ['subAgentThreadSpawn'], codeDesktop: { parentThreadId: 'parent-A' } })
  assert.equal(runsReaddirCount, 1, 'directory mtimeMs bump must invalidate runnerFolders cache')
  await server.handle('thread/list', { sourceKinds: ['subAgentThreadSpawn'], codeDesktop: { parentThreadId: 'parent-A' } })
  assert.equal(runsReaddirCount, 1, 'subsequent call within 3000ms must hit refreshed cache')
})

test('(d) 15s workflow lastProgressAt heartbeat quantization & store.js / usage.js single-serialize compact .bak throttling', async (t) => {
  // 1. 15s workflow heartbeat quantization in antigravityWorkflowFromProgress.
  const agentId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
  const found = {
    status: 2, // STEP_STATUS_RUNNING
    groups: [{ title: 'Phase 1', agents: [{ id: agentId, label: 'Worker 1' }] }],
  }
  const initialRun = {
    id: 'call-wf-1',
    callId: 'wf-1',
    runId: 'wf-1',
    status: 'running',
    sequence: 1,
    workflowProgress: [],
    usage: { totalTokens: 0 },
  }

  let currentFact = {
    state: 'running',
    tokens: 500,
    toolCalls: 2,
    activeTools: 1,
    startedAt: 1_000,
    lastAt: 10_000,
  }
  const run1 = antigravityWorkflowFromProgress(initialRun, found, () => currentFact, { time: 10_000 })
  assert.notEqual(run1, initialRun)
  assert.equal(run1.sequence, 2)
  const a1 = run1.workflowProgress.find((e) => e.type === 'workflow_agent')
  assert.equal(a1.lastProgressAt, 10_000)
  assert.equal(a1.state, 'progress')

  // 1.4s later: only lastAt moved to 11_400 (< 15_000ms), all other fields identical -> NO broadcast / NO sequence bump!
  currentFact = { ...currentFact, lastAt: 11_400 }
  const run2 = antigravityWorkflowFromProgress(run1, found, () => currentFact, { time: 11_400 })
  assert.equal(run2, run1, 'unchanged agent within 15s window must return identical run reference')
  assert.equal(run2.sequence, 2)

  // At +14,999ms (24_999): still quantized -> identical reference!
  currentFact = { ...currentFact, lastAt: 24_999 }
  const run3 = antigravityWorkflowFromProgress(run2, found, () => currentFact, { time: 24_999 })
  assert.equal(run3, run1)

  // At +15,000ms (25_000): heartbeat quantizer advances lastProgressAt & sequence so 90s "Stalled" detection stays alive!
  currentFact = { ...currentFact, lastAt: 25_000 }
  const run4 = antigravityWorkflowFromProgress(run3, found, () => currentFact, { time: 25_000 })
  assert.notEqual(run4, run1)
  assert.equal(run4.sequence, 3)
  assert.equal(run4.workflowProgress.find((e) => e.type === 'workflow_agent').lastProgressAt, 25_000)

  // Meaningful change (toolCalls 2 -> 3) only 1.4s later (26_400) immediately advances lastProgressAt and sequence!
  currentFact = { ...currentFact, toolCalls: 3, lastAt: 26_400 }
  const run5 = antigravityWorkflowFromProgress(run4, found, () => currentFact, { time: 26_400 })
  assert.notEqual(run5, run4)
  assert.equal(run5.sequence, 4)
  const a5 = run5.workflowProgress.find((e) => e.type === 'workflow_agent')
  assert.equal(a5.toolCalls, 3)
  assert.equal(a5.lastProgressAt, 26_400)

  // 2. store.js & usage.js single-serialize compact JSON & 30,000ms .bak throttling (+ always on flush()).
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'acp-store-power-'))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))

  let fakeNow = 1_000_000
  t.mock.method(Date, 'now', () => fakeNow)

  let stringifyCount = 0
  const origStringify = JSON.stringify
  t.mock.method(JSON, 'stringify', function spiedStringify(...args) {
    stringifyCount += 1
    return origStringify.apply(this, args)
  })

  const store = new ThreadStore(dir)

  // First scheduled 50ms write: serializes ONCE (compact, no indentation) and writes both index.json and index.json.bak.
  stringifyCount = 0
  store.update('t1', { cwd: '/repo', name: 'First' })
  await wait(80)
  assert.equal(stringifyCount, 1, 'first index + .bak write must call JSON.stringify exactly once')
  const primaryText1 = fs.readFileSync(store.indexFile, 'utf8')
  const backupText1 = fs.readFileSync(store.backupFile, 'utf8')
  assert.equal(primaryText1.includes('\n'), false, 'serialized JSON must be compact single-line')
  assert.equal(primaryText1, backupText1)
  assert.equal(JSON.parse(primaryText1).threads.t1.name, 'First')

  // Second scheduled 50ms write 5s later (< 30,000ms): updates index.json with 1 stringify, throttles index.json.bak!
  fakeNow += 5_000
  stringifyCount = 0
  store.update('t1', { name: 'Second' })
  await wait(80)
  assert.equal(stringifyCount, 1)
  assert.equal(JSON.parse(fs.readFileSync(store.indexFile, 'utf8')).threads.t1.name, 'Second')
  assert.equal(JSON.parse(fs.readFileSync(store.backupFile, 'utf8')).threads.t1.name, 'First', '.bak must be throttled within 30s window')

  // Explicit store.flush() ALWAYS updates .bak, reusing already-serialized text (0 extra JSON.stringify calls)!
  fakeNow += 1_000
  stringifyCount = 0
  store.flush()
  assert.equal(stringifyCount, 0, 'flush() after timer write must reuse cached serialized text without re-serializing')
  assert.equal(JSON.parse(fs.readFileSync(store.backupFile, 'utf8')).threads.t1.name, 'Second')

  // Scheduled write < 30s after flush throttles .bak; scheduled write >= 30,000ms updates .bak automatically.
  fakeNow += 10_000
  store.update('t1', { name: 'Third' })
  await wait(80)
  assert.equal(JSON.parse(fs.readFileSync(store.backupFile, 'utf8')).threads.t1.name, 'Second')

  fakeNow += 25_000 // total 35,000ms since last .bak write
  stringifyCount = 0
  store.update('t1', { name: 'Fourth' })
  await wait(80)
  assert.equal(stringifyCount, 1)
  assert.equal(JSON.parse(fs.readFileSync(store.backupFile, 'utf8')).threads.t1.name, 'Fourth')

  // Synchronous writeHistory uses single compact serialize.
  stringifyCount = 0
  store.writeHistory('t1', { turns: [{ id: 'turn-1', items: [] }] })
  assert.equal(stringifyCount, 1)
  const histRaw = fs.readFileSync(store.historyFile('t1'), 'utf8')
  assert.equal(histRaw.includes('\n'), false)
  assert.equal(store.readHistory('t1').turns[0].id, 'turn-1')

  // UsageLedger single-serialize compact JSON + 30,000ms .bak throttling + flush().
  const ledger = new UsageLedger(dir)
  stringifyCount = 0
  ledger.record({
    threadId: 't1',
    model: 'gemini-4-neon',
    usage: { inputTokens: 100, outputTokens: 50 },
    startedAtMs: fakeNow,
    completedAtMs: fakeNow + 100,
  })
  assert.equal(stringifyCount, 1, 'UsageLedger first save (primary + .bak) must call JSON.stringify once')
  const usagePrimary1 = fs.readFileSync(ledger.file, 'utf8')
  const usageBak1 = fs.readFileSync(ledger.backupFile, 'utf8')
  assert.equal(usagePrimary1.includes('\n'), false)
  assert.equal(usagePrimary1, usageBak1)

  fakeNow += 5_000
  stringifyCount = 0
  ledger.record({
    threadId: 't1',
    model: 'gemini-4-neon',
    usage: { inputTokens: 200, outputTokens: 100 },
    startedAtMs: fakeNow,
    completedAtMs: fakeNow + 100,
  })
  assert.equal(stringifyCount, 1)
  assert.notEqual(fs.readFileSync(ledger.file, 'utf8'), fs.readFileSync(ledger.backupFile, 'utf8'), 'usage.json.bak must throttle within 30s')

  stringifyCount = 0
  ledger.flush()
  assert.equal(stringifyCount, 0, 'ledger.flush() must reuse serialized text')
  assert.equal(fs.readFileSync(ledger.file, 'utf8'), fs.readFileSync(ledger.backupFile, 'utf8'))
})
