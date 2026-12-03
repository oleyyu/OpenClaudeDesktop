import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { CodexClient } = require('../electron/codex.cjs');
const { createBackgroundTasks } = require('../electron/background-tasks.cjs');
const { createMonitorService, taskNotification } = require('../electron/monitor-service.cjs');
const { createScheduleService } = require('../electron/schedule-service.cjs');
const { createWorkflowToolService } = require('../electron/workflow-tool-service.cjs');
const { createWorkflowService } = require('../electron/workflow-service.cjs');
const { createSessionOperations } = require('../electron/session-operations.cjs');
const { createCoreRestart } = require('../electron/core-restart.cjs');
const { createDesktopSettings } = require('../electron/desktop-settings.cjs');
const { createLiveWork, workCounts } = require('../electron/quit-guard.cjs');
const { createAgentToolsHost } = require('../electron/agent-tools-host.cjs');
const turnPlan = await import('../electron/agent-tools/turn-plan.mjs');
const generatedTurnPlan = await import('../electron/generated/turn-plan/ccd-turn.mjs');

const mainSource = fs.readFileSync(new URL('../electron/main.cjs', import.meta.url), 'utf8');

function mkTmp(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

async function waitFor(predicate, timeoutMs = 4000, stepMs = 20) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const value = await predicate();
    if (value) return value;
    await new Promise((resolve) => setTimeout(resolve, stepMs));
  }
  throw new Error('Timed out waiting for condition.');
}

function fakeTimers(startAt = Date.now()) {
  let now = startAt;
  let seq = 0;
  const timers = new Map();
  return {
    now: () => now,
    setTimer(fn, delay) {
      const id = ++seq;
      timers.set(id, { at: now + Math.max(0, delay), fn });
      return id;
    },
    clearTimer(id) { timers.delete(id); },
    pendingCount: () => timers.size,
    async advance(ms) {
      const end = now + ms;
      for (;;) {
        const due = [...timers.entries()].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
        if (!due) break;
        timers.delete(due[0]);
        now = Math.max(now, due[1].at);
        await due[1].fn();
      }
      now = end;
    },
  };
}

function writeScript(dir, name, body) {
  const file = path.join(dir, name);
  fs.writeFileSync(file, `#!${process.execPath}\n${body}\n`, { mode: 0o755 });
  return file;
}

// ============================================================================
// MAIN-01: Core switch cleans up monitorService / scheduleService / workflowToolService
// ============================================================================
test('MAIN-01: switching Gemini -> Antigravity drops foreign pending notices, stops monitors, and removes cron jobs without 5s retry storm', async (t) => {
  const dir = mkTmp('r3-main01-');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));

  let activeCore = 'gemini';
  const sessionOwners = new Map([['t-gem', 'gemini'], ['t-agy', 'antigravity']]);
  const config = { threadIds: ['t-gem', 't-agy'], cwd: dir };
  const startedTurns = [];
  const clock = fakeTimers(new Date(2026, 9, 7, 10, 0, 0).getTime());

  const workflowTool = createWorkflowToolService({
    workflowService: {},
    getConfig: () => config,
    updateConfig() {},
    settings: () => ({ enabled: false }),
    dataRoot: dir,
    home: dir,
    requestApproval: async () => false,
    currentCore: () => activeCore,
    ownsSession: (id, coreId = activeCore) => config.threadIds.includes(id) && sessionOwners.get(id) === coreId,
    startTurn: async (threadId, params) => { startedTurns.push({ core: activeCore, threadId, model: params.model, input: params.input }); },
  });

  const monitorDelivered = [];
  const monitorEvents = [];
  const monitors = createMonitorService({
    deliver: (id, text) => { monitorDelivered.push({ core: activeCore, id, text }); return workflowTool.notice(id, { notification: text }); },
    emit: (ev) => monitorEvents.push(ev),
    env: () => ({ PATH: process.env.PATH }),
    shell: '/bin/sh',
    currentCore: () => activeCore,
  });
  t.after(() => monitors.dispose({ graceMs: 300 }));

  const scheduleDeliveries = [];
  const schedules = createScheduleService({
    deliver: (threadId, prompt) => {
      if (sessionOwners.get(threadId) !== activeCore) return 'gone';
      scheduleDeliveries.push({ core: activeCore, threadId, prompt });
      return workflowTool.notice(threadId, { prompt });
    },
    isIdle: (threadId) => (sessionOwners.get(threadId) !== activeCore ? 'gone' : workflowTool.idle(threadId)),
    ...clock,
    currentCore: () => activeCore,
  });
  t.after(() => schedules.dispose());

  // 1) Gemini session completes a turn, gets a queued notification, a monitor, and a cron job.
  await workflowTool.turnStart({ threadId: 't-gem', model: 'gemini-2.5-pro', input: [{ type: 'text', text: 'hi' }] }, {});
  workflowTool.observe({ method: 'turn/started', params: { threadId: 't-gem' } });
  await workflowTool.notice('t-gem', { notification: taskNotification({ taskId: 'm1', summary: 'Monitor event', body: '\n<event>gem</event>' }) });
  assert.equal(workflowTool.pendingFor('t-gem').length, 1);

  const mon = monitors.start({ sessionId: 't-gem', cwd: dir, command: 'sleep 30', description: 'gem-watch' });
  const job = schedules.create('t-gem', { cron: '* * * * *', prompt: 'Ping Gemini' });
  assert.equal(schedules.list('t-gem').length, 1);

  // 2) Switch core to Antigravity: disconnect, then connect with core: { id: 'antigravity' }.
  activeCore = 'antigravity';
  workflowTool.observe({ kind: 'connection', connected: false });
  workflowTool.observe({ kind: 'connection', connected: true, core: { id: 'antigravity', engine: 'antigravity' } });
  await new Promise((resolve) => setTimeout(resolve, 40));

  // Cross-core turn/start must NEVER have fired to Antigravity with Gemini's params!
  assert.equal(startedTurns.length, 0, 'no foreign pending notice flushed to new core');
  assert.deepEqual(workflowTool.pendingFor('t-gem'), []);
  assert.equal(workflowTool.idle('t-gem'), false);

  // Even if scheduleService.tick fires before removeForeign, job is immediately removed with zero retries.
  await clock.advance(65_000);
  assert.equal(scheduleDeliveries.length, 0);
  assert.equal(schedules.list('t-gem').length, 0, 'foreign cron job removed instead of retrying every 5s');
  assert.equal(clock.pendingCount(), 0, 'no 5s BUSY_RETRY_MS timer re-armed');

  // stopForeign stops Gemini monitor without delivering buffered output.
  await monitors.stopForeign('antigravity', 'core-switch', { graceMs: 300 });
  assert.equal(monitors.list('t-gem').find((m) => m.id === mon.taskId).status, 'stopped');
  assert.equal(monitorDelivered.length, 0);

  // removeForeign also clears foreign schedules directly.
  activeCore = 'gemini';
  schedules.create('t-gem', { cron: '* * * * *', prompt: 'Again' });
  activeCore = 'antigravity';
  assert.equal(schedules.removeForeign('antigravity'), 1);
  assert.equal(schedules.size, 0);
  // Contrast: same-core reconnect still flushes pending notifications for sessions owned by that core.
  activeCore = 'antigravity';
  await workflowTool.turnStart({ threadId: 't-agy', model: 'gemini-4-neon', input: [{ type: 'text', text: 'hello' }] }, {});
  workflowTool.observe({ method: 'turn/started', params: { threadId: 't-agy' } });
  await workflowTool.notice('t-agy', { notification: taskNotification({ taskId: 'm2', summary: 'AGY event', body: '\n<event>agy</event>' }) });
  workflowTool.observe({ kind: 'connection', connected: false });
  workflowTool.observe({ kind: 'connection', connected: true, core: { id: 'antigravity', engine: 'antigravity' } });
  await waitFor(() => startedTurns.length === 1);
  assert.equal(startedTurns[0].threadId, 't-agy');
  assert.equal(startedTurns[0].model, 'gemini-4-neon');
  void job;
});

test('MAIN-01 wiring: main.cjs cleans up core switch across reconnect, coreRestart, monitorService, scheduleService and workflowToolService', () => {
  assert.ok(mainSource.includes('function cleanupCoreSwitch(prevCore, nextCore)'));
  assert.ok(mainSource.includes('monitorService.stopForeign(nextCore, "core-switch")'));
  assert.ok(mainSource.includes('scheduleService.removeForeign(nextCore)'));
  assert.ok(mainSource.includes('workflowToolService?.clearForCoreSwitch?.(nextCore)'));
  assert.ok(mainSource.includes('isIdle: (threadId) => !sessionBelongsToCore(threadId) ? "gone" : !!workflowToolService?.idle(threadId)'));
});

// ============================================================================
// MAIN-02: CodexClient.dispose() prevents resurrection and epoch inversion
// ============================================================================
test('MAIN-02: disposed CodexClient cannot be resurrected by concurrent start() and never bumps approvalConnectionEpoch or spawns orphan', async (t) => {
  const dir = mkTmp('r3-main02-');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const spawnLog = path.join(dir, 'spawns.log');
  const binary = writeScript(dir, 'fake-server.cjs', `
    const fs = require('node:fs');
    const readline = require('node:readline');
    fs.appendFileSync(${JSON.stringify(spawnLog)}, process.pid + '\\n');
    const rl = readline.createInterface({ input: process.stdin });
    rl.on('line', (line) => {
      const msg = JSON.parse(line);
      if (msg.id !== undefined && msg.method === 'initialize') {
        process.stdout.write(JSON.stringify({ id: msg.id, result: { engine: 'antigravity', capabilities: {} } }) + '\\n');
      }
    });
  `);

  const cA = new CodexClient({ binary, shutdownTimeout: 80, shutdownHardTimeout: 400 });
  const cB = new CodexClient({ binary, shutdownTimeout: 80, shutdownHardTimeout: 400 });
  const cC = new CodexClient({ binary, shutdownTimeout: 80, shutdownHardTimeout: 400 });
  t.after(async () => {
    await Promise.all([cA.stopAndWait(), cB.stopAndWait(), cC.stopAndWait()]);
  });

  // Dispose cA before start (simulates reconnect replacing cA while connect() awaits modelSettings.ready).
  cA.dispose();
  await cB.start();
  const epochB = cB.connection.approvalConnectionEpoch;

  await assert.rejects(cA.start(), /stopped/);
  assert.equal(cA.connection, null);
  assert.equal(cA.child, null);
  assert.equal(cA.disposed, true);

  // Verify nextApprovalConnectionEpoch was not bumped by rejected cA.start().
  await cC.start();
  assert.equal(cC.connection.approvalConnectionEpoch, epochB + 1);

  // Only cB and cC spawned (2 spawns total, never cA).
  const lines = fs.readFileSync(spawnLog, 'utf8').trim().split('\n').filter(Boolean);
  assert.equal(lines.length, 2);

  // Also test disposing while start() is paused in async shellProxy hook -> never spawns.
  let markHookEntered, releaseHook;
  const hookEntered = new Promise((resolve) => { markHookEntered = resolve; });
  const cD = new CodexClient({
    binary,
    shutdownTimeout: 80,
    shutdownHardTimeout: 400,
    shellProxy: () => new Promise((done) => { markHookEntered(); releaseHook = () => done({}); }),
  });
  t.after(() => cD.stopAndWait());
  const starting = cD.start();
  await hookEntered;
  cD.dispose();
  releaseHook();
  await assert.rejects(starting, /stopped/);
  await new Promise((resolve) => setTimeout(resolve, 60));
  const afterLines = fs.readFileSync(spawnLog, 'utf8').trim().split('\n').filter(Boolean);
  assert.equal(afterLines.length, 2, 'disposed client paused before spawn never spawns an orphan');
});

// ============================================================================
// MAIN-03: connect() does not cache connected:true if bridge crashes during model/list
// ============================================================================
test('MAIN-03: crash during model/list leaves connection closed and main.cjs connect/init/reconnect verify live connection before caching initial', async (t) => {
  const dir = mkTmp('r3-main03-');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const binary = writeScript(dir, 'crash-on-models.cjs', `
    const readline = require('node:readline');
    const rl = readline.createInterface({ input: process.stdin });
    rl.on('line', (line) => {
      const msg = JSON.parse(line);
      if (msg.id === undefined) return;
      if (msg.method === 'initialize') {
        process.stdout.write(JSON.stringify({ id: msg.id, result: { engine: 'antigravity', capabilities: {} } }) + '\\n');
      } else if (msg.method === 'model/list') {
        process.exit(1);
      }
    });
  `);

  const owner = new CodexClient({ binary, shutdownTimeout: 80, shutdownHardTimeout: 400 });
  t.after(() => owner.stopAndWait());

  await owner.start();
  const connection = owner.connection;
  assert.ok(connection && !connection.closed);

  const [models] = await Promise.allSettled([owner.request('model/list', { limit: 100 }, 5000, connection)]);
  assert.equal(models.status, 'rejected');
  await waitFor(() => owner.connection === null && owner.approvalSnapshot().closed === true);
  assert.equal(connection.closed, true);
  assert.equal(owner.approvalSnapshot().closed, true);

  // Verify main.cjs connect(), init and reconnect guard on live connection before setting/reusing initial.
  const connectBlock = mainSource.slice(mainSource.indexOf('async function connect()'), mainSource.indexOf('function popoutForSender('));
  assert.ok(connectBlock.includes('const connection = owner.connection;'));
  assert.ok(connectBlock.includes('owner.request("model/list", { limit: 100 }, 120000, connection)'));
  assert.ok(connectBlock.includes('const isAlive = () => owner === client && !!connection && owner.connection === connection && !connection.closed && !owner.approvalSnapshot().closed;'));
  assert.ok(connectBlock.indexOf('if (!isAlive()) throw coreError(owner, "{core} disconnected. Reconnect to continue.");') < connectBlock.indexOf('initial = {'));
  assert.ok(connectBlock.includes('if (!isAlive()) { initial = null; throw coreError(owner, "{core} disconnected. Reconnect to continue."); }'));

  const initBlock = mainSource.slice(mainSource.indexOf('case "init": {'), mainSource.indexOf('case "reconnect": {'));
  assert.ok(initBlock.includes('const liveInitial = initial && owner.connection && !owner.connection.closed && !owner.approvalSnapshot().closed ? initial : null;'));
  assert.ok(initBlock.includes('if (owner !== client || !owner.connection || owner.connection.closed || owner.approvalSnapshot().closed)'));
});

// ============================================================================
// MAIN-04: background-tasks.cjs null connection, no auto-start, cache preservation, dedup & timeout
// ============================================================================
test('MAIN-04: background-tasks rejects null/closed connection without owner.start(), preserves known on error, deduplicates concurrent reads, and propagates real RPC errors on terminate', async () => {
  let startCalls = 0;
  let owner = {
    connection: null,
    approvalSnapshot: () => ({ closed: true }),
    start: async () => { startCalls += 1; },
    request: async () => { throw new Error('should not be called'); },
  };
  const bg = createBackgroundTasks({ getClient: () => owner, getConfig: () => ({ threadIds: ['t1'] }) });

  // 1) Null connection fails immediately without calling owner.start() or request().
  await assert.rejects(bg.read({ threadId: 't1' }), /not connected/);
  assert.equal(startCalls, 0);

  // 2) Closed connection also fails immediately.
  owner.connection = { approvalConnectionId: 'c1', approvalConnectionEpoch: 1, closed: true };
  await assert.rejects(bg.read({ threadId: 't1' }), /not connected/);
  assert.equal(startCalls, 0);

  // 3) Single-flight deduplication, short timeout (10000ms), and explicit 4th arg connection.
  const conn = { approvalConnectionId: 'c1', approvalConnectionEpoch: 1, closed: false };
  const rpcCalls = [];
  let releaseList;
  const listWait = new Promise((resolve) => { releaseList = resolve; });
  owner = {
    connection: conn,
    approvalSnapshot: () => ({ closed: false }),
    start: async () => { startCalls += 1; },
    request: async (method, params, timeout, reqConn) => {
      rpcCalls.push({ method, params, timeout, reqConn });
      if (method === 'thread/list') { await listWait; return { data: [], nextCursor: null }; }
      if (method === 'thread/backgroundTerminals/list') return { data: [{ itemId: 'i1', processId: 'p1', command: 'sleep 9' }], nextCursor: null };
      return { terminated: true };
    },
  };
  const [r1, r2] = await Promise.all([
    bg.read({ threadId: 't1' }),
    (releaseList(), bg.read({ threadId: 't1' })),
  ]);
  assert.equal(r1, r2, 'concurrent reads share one in-flight promise');
  assert.equal(rpcCalls.length, 2, 'only one pair of RPCs sent for two concurrent windows');
  assert.equal(rpcCalls[0].timeout, 10000);
  assert.equal(rpcCalls[1].timeout, 10000);
  assert.equal(rpcCalls[0].reqConn, conn);
  assert.equal(rpcCalls[1].reqConn, conn);

  // 4) Single terminals timeout/error must NOT clobber previously cached known terminals.
  owner.request = async (method) => {
    if (method === 'thread/list') return { data: [], nextCursor: null };
    if (method === 'thread/backgroundTerminals/list') throw new Error('RPC timed out');
    return { terminated: true };
  };
  const failedRead = await bg.read({ threadId: 't1' });
  assert.equal(failedRead.terminalsError, 'RPC timed out');
  assert.ok(failedRead.errors.some((e) => e.includes('RPC timed out')));
  // Cached p1 survives the transient error so terminate still succeeds!
  const termResult = await bg.terminate({ threadId: 't1', processId: 'p1', expected: { connectionId: 'c1', connectionEpoch: 1 } });
  assert.deepEqual(termResult, { terminated: true });

  // 5) Cold cache + terminals RPC failure on terminate() throws the real RPC error, NOT "no longer available".
  const freshBg = createBackgroundTasks({ getClient: () => owner, getConfig: () => ({ threadIds: ['t1'] }) });
  await assert.rejects(
    freshBg.terminate({ threadId: 't1', processId: 'p1', expected: { connectionId: 'c1', connectionEpoch: 1 } }),
    /RPC timed out/,
  );
  assert.equal(startCalls, 0);
});

// ============================================================================
// MAIN-06: codeDesktop/workflow/stop blocks client.start() and checks expected/pinned connection
// ============================================================================
test('MAIN-06 wiring: main.cjs codeDesktop/workflow/stop pins live connection, enforces expected, skips client.start(), and checks session core ownership', () => {
  const rpcBlock = mainSource.slice(mainSource.indexOf('async function requestRpc('), mainSource.indexOf('async function addCoreSession('));
  assert.ok(rpcBlock.includes('const isWorkflowStop = p.method === "codeDesktop/workflow/stop";'));
  assert.ok(rpcBlock.includes('const expectedConnection = p.expected !== undefined || isWorkflowStop ? client.connection : null;'));
  assert.ok(rpcBlock.includes('if (isWorkflowStop && (client !== stopOwner || !expectedConnection || client.connection !== expectedConnection || expectedConnection.closed || client.approvalSnapshot().closed))'));
  assert.ok(rpcBlock.includes('if (isWorkflowStop && (typeof p.expected?.connectionId !== "string" || !p.expected.connectionId || !Number.isSafeInteger(p.expected.connectionEpoch) || p.expected.connectionEpoch <= 0 || !connectionMatches(client, p.expected)))'));
  assert.ok(rpcBlock.includes('if (!isWorkflowStop) await client.start();'));
  assert.ok(rpcBlock.includes('if (p.method === "codeDesktop/workflow/stop" && (typeof params.threadId !== "string" || !sessionBelongsToCore(params.threadId, activeCoreId(client))))'));

  const rendererSrc = fs.readFileSync(new URL('../src/main.jsx', import.meta.url), 'utf8');
  assert.match(
    rendererSrc,
    /const stopBackgroundTask=async task=>\{const expected=\{connectionId:state\.approvalConnectionId,connectionEpoch:state\.approvalConnectionEpoch\};\s*if\(task\.kind==='workflow'\)return isModelWorkflow\(task\.run\)\?call\('rpc',\{method:'codeDesktop\/workflow\/stop',params:\{threadId:current,runId:task\.run\.runId\?\?task\.run\.id,attemptId:task\.run\.attemptId\},expected\}\)\.then\(rpcResult\):call\('workflow-stop',\{id:task\.run\.id\}\);/,
    'renderer stopBackgroundTask must forward expected connection identity on codeDesktop/workflow/stop',
  );
});

// ============================================================================
// MAIN-08: archive/delete stops workflows via stopSession, cancels session on delete, and stopForRemoval clears queued turns
// ============================================================================
test('MAIN-08: workflowService.stopSession stops running workflows regardless of config.threadIds, and stopForRemoval clears queue before interrupting', async (t) => {
  const dir = mkTmp('r3-main08-');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));

  // 1) workflowService.stopSession stops a running workflow even if threadId was removed from config.threadIds.
  let threadIds = ['t-wf'];
  const runnerScript = writeScript(dir, 'wf-child.cjs', `
    process.on('message', () => { process.send({ event: { type: 'log', message: 'started' } }); });
    process.on('SIGTERM', () => process.exit(0));
    setInterval(() => {}, 1000);
  `);
  const { fork } = require('node:child_process');
  const wf = createWorkflowService({
    root: path.join(dir, 'runs'),
    getConfig: () => ({ threadIds, cwd: dir, dynamicWorkflows: true }),
    emit() {},
    command: '/nonexistent',
    version: 'test',
    spawn: (_file, args, options) => fork(runnerScript, args, options),
  });
  t.after(() => wf.dispose());

  const run = await wf.start({ threadId: 't-wf', file: 'demo.js', source: 'export const meta={name:"d",description:"d"}; return 1' });
  await waitFor(() => wf.get(run.id)?.sequence > 0);
  // Even after removing t-wf from config.threadIds (where stop(id) would fail trusted() with "Unknown session."),
  // stopSession() still stops it cleanly!
  threadIds = [];
  await assert.rejects(wf.stop(run.id), /Unknown session/);
  const stoppedCount = await wf.stopSession('t-wf');
  assert.equal(stoppedCount, 1);
  assert.equal(wf.get(run.id).status, 'stopped');

  // 2) stopForRemoval clears queued turns BEFORE interrupting Turn 1, and loops if Turn 2 still slips in.
  const ops = createSessionOperations({ getClient: () => null, getConfig: () => ({ threadIds: ['t-q'], archivedThreadIds: [] }), save() {}, emit() {} });
  ops.observe({ method: 'turn/started', params: { threadId: 't-q', turn: { id: 'turn-1' } } });
  const order = [];
  const queue = ['turn-2'];
  await ops.stopForRemoval('t-q', {
    clearQueue: async () => { order.push('clearQueue'); queue.length = 0; },
    interrupt: async (_id, turnId) => {
      order.push(`interrupt:${turnId}`);
      setImmediate(() => {
        ops.observe({ method: 'turn/completed', params: { threadId: 't-q', turn: { id: turnId, status: 'interrupted' } } });
        if (queue.length) ops.observe({ method: 'turn/started', params: { threadId: 't-q', turn: { id: queue.shift() } } });
      });
    },
  });
  assert.deepEqual(order, ['clearQueue', 'interrupt:turn-1']);
  assert.equal(ops.isActive('t-q'), false);

  // Also test race where Turn 2 slipped in right after Turn 1 interrupted (e.g. clearQueue unsupported):
  ops.observe({ method: 'turn/started', params: { threadId: 't-q', turn: { id: 'turn-a' } } });
  const interrupted = [];
  let slipped = true;
  await ops.stopForRemoval('t-q', {
    interrupt: async (_id, turnId) => {
      interrupted.push(turnId);
      setImmediate(() => {
        ops.observe({ method: 'turn/completed', params: { threadId: 't-q', turn: { id: turnId, status: 'interrupted' } } });
        if (slipped) {
          slipped = false;
          ops.observe({ method: 'turn/started', params: { threadId: 't-q', turn: { id: 'turn-b' } } });
        }
      });
    },
  });
  assert.deepEqual(interrupted, ['turn-a', 'turn-b']);
  assert.equal(ops.isActive('t-q'), false);

  // 3) main.cjs wiring checks for thread/archive & thread/delete.
  const archiveBlock = mainSource.slice(mainSource.indexOf('if (p.method === "thread/archive") {'), mainSource.indexOf('if (p.method === "thread/unarchive") {'));
  assert.ok(archiveBlock.includes('workflowService?.stopSession?.(params.threadId)'));
  assert.ok(archiveBlock.includes('workflowToolService?.clearSession?.(params.threadId)'));
  assert.ok(archiveBlock.includes('turnPlanTools?.clearSession?.(params.threadId)'));

  const deleteBlock = mainSource.slice(mainSource.indexOf('if (p.method === "thread/delete") {'), mainSource.indexOf('// The other windows (and the other split side)'));
  assert.ok(deleteBlock.includes('agentTools.cancelSession(id, "The session was deleted.");'));
  assert.ok(deleteBlock.includes('workflowService?.stopSession?.(id)'));
  assert.ok(deleteBlock.includes('workflowToolService?.clearSession?.(id)'));
  assert.ok(deleteBlock.includes('turnPlanTools?.clearSession?.(id)'));
});

// ============================================================================
// MAIN-09: CodexClient default shutdownTimeout (> 3000ms) lets acp-bridge finish child SIGKILL grace
// ============================================================================
test('MAIN-09: CodexClient default shutdown grace allows bridge to finish 1.5s graceful child cleanup without premature 1000ms SIGKILL', { timeout: 10000 }, async (t) => {
  const dir = mkTmp('r3-main09-');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const marker = path.join(dir, 'cleaned-up');
  const binary = writeScript(dir, 'slow-bridge.cjs', `
    const fs = require('node:fs');
    const readline = require('node:readline');
    process.on('SIGTERM', () => {
      setTimeout(() => { fs.writeFileSync(${JSON.stringify(marker)}, 'ok'); process.exit(0); }, 1300);
    });
    const rl = readline.createInterface({ input: process.stdin });
    rl.on('line', (line) => {
      const msg = JSON.parse(line);
      if (msg.id !== undefined && msg.method === 'initialize') {
        process.stdout.write(JSON.stringify({ id: msg.id, result: { engine: 'antigravity', capabilities: {} } }) + '\\n');
      }
    });
  `);

  // Default options (no shutdownTimeout override): previously SIGKILLed at 1000ms!
  const client = new CodexClient({ binary });
  t.after(() => client.stopAndWait());
  await client.start();
  const result = await client.stopAndWait();
  assert.equal(result.exited, true);
  assert.equal(result.children[0].forced, false, 'must not SIGKILL before bridge completes 1.3s child cleanup');
  assert.equal(result.children[0].code, 0);
  assert.equal(fs.existsSync(marker), true, 'bridge completed its graceful cleanup before exit');
});

// ============================================================================
// MAIN-10: monitor-service grandchild kill, awaited dispose SIGKILL, desktop-settings sweep & quitGuard
// ============================================================================
test('MAIN-10: monitor-service kills detached grandchild after shell exits and dispose() awaits SIGKILL of SIGTERM-ignoring process', { timeout: 10000 }, async (t) => {
  const dir = mkTmp('r3-main10-');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };

  const mon = createMonitorService({ deliver() {}, env: () => ({ PATH: process.env.PATH }), shell: '/bin/sh' });
  t.after(async () => { await mon.dispose({ graceMs: 300 }); });

  // 1) Shell spawns background grandchild and exits 0 while grandchild holds stdout open.
  const started = mon.start({ sessionId: 's1', cwd: dir, command: '(sleep 30 & echo $!; exit 0)', description: 'grandchild' });
  const gpid = await waitFor(() => {
    const out = mon.list('s1').find((entry) => entry.id === started.taskId)?.output ?? '';
    const m = /^(\d+)/m.exec(out.trim());
    return m ? Number(m[1]) : null;
  });
  await new Promise((resolve) => setTimeout(resolve, 150)); // let wrapper /bin/sh exit with exitCode=0
  assert.equal(alive(gpid), true, 'grandchild is alive before stop');
  assert.equal(mon.list('s1').find((entry) => entry.id === started.taskId).status, 'running');

  mon.stop('s1', started.taskId, { by: 'user' });
  await waitFor(() => !alive(gpid), 3000);
  assert.equal(alive(gpid), false, 'grandchild process group was terminated despite shell exitCode===0');

  // 2) SIGTERM-resistant monitor is SIGKILLed before dispose() resolves.
  const stubborn = mon.start({ sessionId: 's1', cwd: dir, command: 'trap "" TERM; echo $$; sleep 30', description: 'stubborn' });
  const spid = await waitFor(() => {
    const out = mon.list('s1').find((entry) => entry.id === stubborn.taskId)?.output ?? '';
    const m = /^(\d+)/m.exec(out.trim());
    return m ? Number(m[1]) : null;
  });
  assert.equal(alive(spid), true);
  assert.deepEqual(mon.runningSessions(), ['s1']);

  await mon.dispose({ graceMs: 250 });
  await waitFor(() => !alive(spid), 1500);
  assert.equal(alive(spid), false, 'SIGTERM-resistant monitor killed by dispose() SIGKILL escalation');
});

test('MAIN-10: desktop-settings auto-archive skips sessions with active monitor/schedule and invokes onArchive; quitGuard counts monitors', async () => {
  const archived = [], onArchiveCalls = [];
  const config = { threadIds: ['busy-mon', 'idle-old'], archivedThreadIds: [], archiveInactiveDays: 1, threadMetadata: {} };
  const oldUpdatedAt = Math.floor((Date.now() - 3 * 86400_000) / 1000);
  const client = {
    request: async (method, params) => {
      if (method === 'thread/read') return { thread: { id: params.threadId, status: { type: 'idle' }, updatedAt: oldUpdatedAt } };
      if (method === 'thread/backgroundTerminals/list') return { data: [], nextCursor: null };
      if (method === 'thread/list') return { data: [], nextCursor: null };
      if (method === 'thread/archive') { archived.push(params.threadId); return {}; }
      return {};
    },
  };
  const pm = Object.assign(new EventEmitter(), { isOnBatteryPower: () => false });
  const ds = createDesktopSettings({
    app: { dock: { setBadge() {}, bounce() {} }, getLoginItemSettings: () => ({ openAtLogin: false }) },
    powerSaveBlocker: { start: () => 1, stop() {} },
    powerMonitor: pm,
    Notification: Object.assign(function N() {}, { isSupported: () => false }),
    getConfig: () => config,
    getClient: () => client,
    sessionOperations: { assertAvailable() {}, reserveMessage: () => () => {} },
    save() {},
    emit() {},
    getWindow: () => null,
    gitStatus: async () => ({ isRepo: false }),
    isSessionBusy: (id) => id === 'busy-mon',
    onArchive: (id) => onArchiveCalls.push(id),
  });
  await ds.sweep();
  assert.deepEqual(archived, ['idle-old'], 'busy-mon skipped by auto-archive');
  assert.deepEqual(onArchiveCalls, ['idle-old'], 'onArchive callback ran for auto-archived session');
  ds.dispose();

  // quitGuard workCounts includes active monitor sessions in withShells.
  const liveWork = createLiveWork({ getConfig: () => ({ threadIds: ['s1'] }) });
  const counts = await workCounts({ liveWork, client: null, monitorSessions: () => ['s1'] });
  assert.deepEqual(counts, { working: 0, withShells: 1 });

  // main.cjs awaits monitorsStopped in shutdown handler.
  assert.ok(mainSource.includes('const monitorsStopped = Promise.resolve(monitorService.dispose()).catch(() => {});'));
  assert.ok(mainSource.includes('await Promise.all([terminalsStopped, previewsStopped, monitorsStopped]);'));
});

// ============================================================================
// MAIN-12: core-restart.cjs TOCTOU fix & sessionOperations.hasWork()
// ============================================================================
test('MAIN-12: coreRestart.beforeNewSession re-checks syncIdle after async idle() and aborts restart when work starts mid-check', async () => {
  let client = { id: 1 };
  let busy = false;
  const restarts = [];
  let resolveBg;
  const bgProbe = new Promise((resolve) => { resolveBg = resolve; });

  const restart = createCoreRestart({
    getClient: () => client,
    syncIdle: () => !busy,
    idle: async () => {
      await bgProbe; // simulates 1500ms backgroundSessions() RPC window
      return true;
    },
    restart: async (owner) => {
      restarts.push(owner.id);
      client = { id: owner.id + 1 };
    },
  });

  restart.mark(client);
  const pendingCheck = restart.beforeNewSession();
  // While backgroundSessions() is in flight, a turn starts!
  busy = true;
  resolveBg();

  assert.equal(await pendingCheck, false, 'must NOT restart core when work started during async idle check');
  assert.deepEqual(restarts, []);
  assert.equal(restart.pending(), true, 'restart remains pending for next truly idle new session');

  // sessionOperations.hasWork() covers reserved message sends (not included in snapshot()).
  const ops = createSessionOperations({ getClient: () => client, getConfig: () => ({ threadIds: ['t1'], archivedThreadIds: [] }), save() {}, emit() {} });
  assert.equal(ops.hasWork(), false);
  const release = ops.reserveMessage('t1');
  assert.equal(ops.snapshot().length, 0);
  assert.equal(ops.hasWork(), true, 'in-flight turn/start reservation is visible to syncIdle');
  release();
  assert.equal(ops.hasWork(), false);
});

// ============================================================================
// MAIN-13: turn-plan standalone /compact reminder, /rewind clearSession, and subAgent caller enforcement
// ============================================================================
test('MAIN-13: turn-plan preserves compaction reminder across standalone Antigravity /compact turn, resets on /rewind, and rejects extended subAgent callers', async () => {
  turnPlan.resetTurnPlans();
  const sessions = { t1: '/tmp/a', t2: '/tmp/b' };
  const host = createAgentToolsHost({
    tmpRoot: mkTmp('r3-main13-'),
    logger: { warn() {}, log() {} },
    modules: [turnPlan, {
      group: 'custom',
      tools: [{ name: 'MainOnlyTool', description: 'main only', mainOnly: true, handler: async () => 'ok' }],
    }],
    resolveSession: (id, meta) => { const key = id ?? meta?.threadId; return Object.hasOwn(sessions, key ?? '') ? { id: key, cwd: sessions[key] } : null; },
  });
  const textOf = (res) => res.content.map((p) => p.text).join('');
  const steps = (n) => Array.from({ length: n }, (_, i) => ({ content: `Step ${i + 1}`, status: i === 0 ? 'in_progress' : 'pending' }));

  // 1) Antigravity /compact runs in a standalone turn (turn-2) with no userMessage.
  await host.call('t1', { name: 'update_plan', arguments: { items: steps(3), scope: 'first_task' } });
  await turnPlan.observe({ method: 'turn/started', params: { threadId: 't1', turn: { id: 'turn-1' } } });
  await turnPlan.observe({ method: 'item/completed', params: { threadId: 't1', turnId: 'turn-1', item: { id: 'u1', type: 'mcpToolCall', server: 'code_desktop', tool: 'update_plan', status: 'completed' } } });
  await turnPlan.observe({ method: 'turn/completed', params: { threadId: 't1', turn: { id: 'turn-1', status: 'completed' } } });

  // Standalone /compact turn (turn-2) emits contextCompaction without userMessage.
  await turnPlan.observe({ method: 'turn/started', params: { threadId: 't1', turn: { id: 'turn-2' } } });
  await turnPlan.observe({ method: 'item/completed', params: { threadId: 't1', turnId: 'turn-2', item: { id: 'cmp', type: 'contextCompaction', status: 'completed' } } });
  await turnPlan.observe({ method: 'turn/completed', params: { threadId: 't1', turn: { id: 'turn-2', status: 'completed' } } });

  const turn3 = { threadId: 't1', input: [{ type: 'text', text: 'continue', text_elements: [] }] };
  await turnPlan.turnStart(turn3);
  assert.equal(turn3.input.length, 2, 'standalone /compact must inject <system-reminder> on next turn');
  assert.match(turn3.input[0].text, /<system-reminder>[\s\S]*1\. in_progress\n2\. pending\n3\. pending/);

  // Contrast: a NEW user turn (turn-3) that auto-compacts without calling update_plan must NOT inject turn-1's reminder.
  await turnPlan.observe({ method: 'turn/started', params: { threadId: 't1', turn: { id: 'turn-3' } } });
  await turnPlan.observe({ method: 'item/completed', params: { threadId: 't1', turnId: 'turn-3', item: { id: 'cmp2', type: 'contextCompaction', status: 'completed' } } });
  const turn4 = { threadId: 't1', input: [{ type: 'text', text: 'next', text_elements: [] }] };
  await turnPlan.turnStart(turn4);
  assert.equal(turn4.input.length, 1, 'user turn without update_plan does not inherit old turn plan reminder');

  // Contrast: failed and interrupted contextCompaction do not queue a reminder.
  await turnPlan.observe({ method: 'turn/completed', params: { threadId: 't1', turn: { id: 'turn-3', status: 'completed' } } });
  await turnPlan.observe({ method: 'turn/started', params: { threadId: 't1', turn: { id: 'turn-5' } } });
  await turnPlan.observe({ method: 'item/completed', params: { threadId: 't1', turnId: 'turn-5', item: { id: 'cmp-fail', type: 'contextCompaction', status: 'failed' } } });
  await turnPlan.observe({ method: 'item/completed', params: { threadId: 't1', turnId: 'turn-5', item: { id: 'cmp-int', type: 'contextCompaction', status: 'interrupted' } } });
  const turn6 = { threadId: 't1', input: [{ type: 'text', text: 'after fail', text_elements: [] }] };
  await turnPlan.turnStart(turn6);
  assert.equal(turn6.input.length, 1);

  // 2) Gemini /rewind: clearSession('t2') prevents stale 2-step list from rejecting Turn 1's 4-step update.
  await host.call('t2', { name: 'update_plan', arguments: { items: steps(4), scope: 'first_task' } });
  await host.call('t2', { name: 'update_plan', arguments: { items: steps(2), scope: 'continuation' } });
  turnPlan.clearSession('t2');
  const afterRewind = await host.call('t2', { name: 'update_plan', arguments: { done: [1], start: 3 } });
  assert.notEqual(afterRewind.isError, true, 'after rewind clearSession, 4-step update must not fail with "the list has 2 steps"');
  assert.equal(textOf(afterRewind), 'Plan updated.');

  // 3) Subagent metadata enforcement (conversationId, agentId, subAgent flag) blocks update_plan, wrap_up and mainOnly tools.
  await host.call('t2', { name: 'update_plan', arguments: { items: steps(3), scope: 'first_task' } });
  for (const meta of [{ conversationId: 'sub-conv-1' }, { agentId: 'agent-1' }, { subAgent: true }]) {
    const resPlan = await host.call('t2', { name: 'update_plan', arguments: { items: steps(1), scope: 'continuation' }, meta });
    assert.equal(resPlan.isError, true);
    assert.equal(textOf(resPlan), generatedTurnPlan.SUBAGENT_TURN_TOOL_REFUSAL);
    const resWrap = await host.call('t2', { name: 'wrap_up', arguments: { recap: 'hijack' }, meta });
    assert.equal(resWrap.isError, true);
    assert.equal(textOf(resWrap), generatedTurnPlan.SUBAGENT_TURN_TOOL_REFUSAL);
    await assert.rejects(host.call('t2', { name: 'MainOnlyTool', arguments: {}, meta }), /main conversation only/);
  }
  // Parent's 3-step plan was never overwritten by subagent calls.
  assert.equal(textOf(await host.call('t2', { name: 'update_plan', arguments: { done: [1], start: 3 } })), 'Plan updated: step 3 of 3 is in progress.');

  // main.cjs slash-rewind calls turnPlanTools?.clearSession?.(p.threadId).
  const rewindBlock = mainSource.slice(mainSource.indexOf('case "slash-rewind": {'), mainSource.indexOf('case "recent-folder-sessions": {'));
  assert.ok(rewindBlock.includes('turnPlanTools?.clearSession?.(p.threadId);'));
});
