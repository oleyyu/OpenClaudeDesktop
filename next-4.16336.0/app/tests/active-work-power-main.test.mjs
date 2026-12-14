import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';

import { CoworkSessions } from '../electron/cowork-runtime/session-service.mjs';

const require = createRequire(import.meta.url);
const { createDesktopSettings } = require('../electron/desktop-settings.cjs');
const gitStatusModule = require('../electron/git-status.cjs');
const { createStreamCoalescer, STREAM_DELTA_BATCH_KIND } = require('../electron/stream-coalescer.cjs');
const { createWindowRegistry, WINDOW_KINDS } = require('../electron/window-registry.cjs');
const { createBackgroundTasks } = require('../electron/background-tasks.cjs');
const { createTerminalService, FLUSH_MS, FLUSH_UNVIEWED_MS, FLUSH_HIDDEN_MS } = require('../electron/terminal-service.cjs');
const { recordActivity } = require('../electron/activity.cjs');
const { createWorkflowService } = require('../electron/workflow-service.cjs');

const execFileAsync = promisify(execFile);
const runGit = (cwd, args) => execFileAsync('git', ['-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', ...args], {
  cwd,
  encoding: 'utf8',
  timeout: 10000,
  env: { ...process.env, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null' },
});

// ---------------------------------------------------------------------------
// 1. desktop-settings.cjs — powerDirty gate on token deltas
// ---------------------------------------------------------------------------
test('1. desktop-settings: observe() skips power() IOKit queries on streaming deltas while honoring map state transitions', (t) => {
  let clock = 1_700_000_000_000;
  t.mock.method(Date, 'now', () => clock);
  let batteryCalls = 0;
  let thermalCalls = 0;
  let blockerId = 0;
  const activeBlockers = new Set();
  const emitted = [];
  const config = {
    threadIds: ['t1', 't2'],
    archivedThreadIds: [],
    keepAwake: true,
    keepAwakeOnBattery: false,
    completeNotifications: 'off',
    notificationSound: 'none',
    sessionMetadata: { t1: { keepAwakeLidClosed: true } },
  };

  const pm = new EventEmitter();
  pm.isOnBatteryPower = () => { batteryCalls++; return false; };
  pm.getCurrentThermalState = () => { thermalCalls++; return 'nominal'; };

  class FakeNotification extends EventEmitter {
    static isSupported() { return false; }
  }

  const service = createDesktopSettings({
    app: { dock: { setBadge() {}, bounce() {} }, getLoginItemSettings: () => ({ openAtLogin: false }) },
    powerMonitor: pm,
    powerSaveBlocker: {
      start: () => { const id = ++blockerId; activeBlockers.add(id); return id; },
      stop: (id) => { activeBlockers.delete(id); },
    },
    Notification: FakeNotification,
    getConfig: () => config,
    getClient: () => null,
    sessionOperations: { assertAvailable() {}, reserveMessage: () => () => {} },
    save() {},
    emit: (e) => emitted.push(e),
    getWindow: () => null,
    gitStatus: async () => ({}),
    lidBlocker: { isActive: () => false, recover: () => false, start() {}, stop() {} },
    keepAwakeTimers: { setInterval: () => 1, clearInterval() {} },
    sweepTimers: { setInterval: () => ({ unref() {} }), clearInterval() {} },
  });

  service.start();
  const baselineBatteryCalls = batteryCalls;
  const baselineThermalCalls = thermalCalls;

  // turn/started mutates `active` -> calls power() once.
  service.observe({ method: 'turn/started', params: { threadId: 't1', turn: { id: 'turn-1' } } });
  assert.equal(batteryCalls, baselineBatteryCalls + 1);
  assert.equal(thermalCalls, baselineThermalCalls + 1);
  assert.equal(service.snapshot().powerActive, true);

  // 200 streaming delta and non-power item events must NOT invoke power() IOKit queries!
  for (let i = 0; i < 50; i++) {
    service.observe({ method: 'item/agentMessage/delta', params: { threadId: 't1', turnId: 'turn-1', itemId: 'm1', delta: 'tok' } });
    service.observe({ method: 'item/reasoning/textDelta', params: { threadId: 't1', turnId: 'turn-1', itemId: 'r1', delta: 'think' } });
    service.observe({ method: 'item/commandExecution/outputDelta', params: { threadId: 't1', turnId: 'turn-1', itemId: 'c1', delta: 'out\n' } });
    service.observe({ method: 'thread/tokenUsage/updated', params: { threadId: 't1', tokenUsage: { total: { totalTokens: 100 + i } } } });
  }
  service.observe({ method: 'item/started', params: { threadId: 't1', turnId: 'turn-1', item: { id: 'm1', type: 'agentMessage', text: '' } } });
  service.observe({ method: 'item/completed', params: { threadId: 't1', turnId: 'turn-1', item: { id: 'm1', type: 'agentMessage', text: 'done' } } });

  assert.equal(batteryCalls, baselineBatteryCalls + 1, '0 IOKit battery queries on streaming deltas');
  assert.equal(thermalCalls, baselineThermalCalls + 1, '0 IOKit thermal queries on streaming deltas');

  // Sleep progress tracking still works across item/* events even when !powerDirty:
  // Start a second turn on t2; suspend for 10m and resume. t1 gets an item/* delta (progress) while !powerDirty,
  // whereas t2 gets no progress before failing. Only t2 records a sleepInterruption!
  service.observe({ method: 'turn/started', params: { threadId: 't2', turn: { id: 'turn-2' } } });
  const afterT2Start = batteryCalls;
  pm.emit('suspend');
  clock += 600_000;
  pm.emit('resume');
  clock += 1_000;
  service.observe({ method: 'item/agentMessage/delta', params: { threadId: 't1', turnId: 'turn-1', itemId: 'm1', delta: 'resumed' } });
  assert.equal(batteryCalls, afterT2Start, 'delta after resume still skips power()');
  service.observe({ method: 'turn/completed', params: { threadId: 't2', turn: { id: 'turn-2', status: 'failed' } } });
  assert.ok(service.sleepInterruption('t2'), 't2 (no progress after resume) records sleepInterruption on failed result');

  // Workflow start calls power(), intermediate running progress with same id/threadId skips power(), settlement calls power().
  const beforeWf = batteryCalls;
  service.observe({ kind: 'workflow', run: { id: 'wf-1', threadId: 't1', status: 'running' } });
  assert.equal(batteryCalls, beforeWf + 1);
  service.observe({ kind: 'workflow', run: { id: 'wf-1', threadId: 't1', status: 'running', sequence: 2 } });
  assert.equal(batteryCalls, beforeWf + 1, 'unchanged running workflow progress skips power()');
  service.observe({ kind: 'workflow', run: { id: 'wf-1', threadId: 't1', status: 'completed' } });
  assert.equal(batteryCalls, beforeWf + 2);

  // Subagent start + completion trigger power(); turn completion releases blocker.
  const beforeSub = batteryCalls;
  service.observe({
    method: 'item/started',
    params: { threadId: 't1', item: { id: 'sub-item', type: 'subAgentActivity', agentThreadId: 'child-1', kind: 'started' } },
  });
  assert.equal(batteryCalls, beforeSub + 1);
  service.observe({
    method: 'item/completed',
    params: { threadId: 't1', item: { id: 'sub-item', type: 'subAgentActivity', agentThreadId: 'child-1', kind: 'completed' } },
  });
  assert.equal(batteryCalls, beforeSub + 2);

  service.observe({ method: 'turn/completed', params: { threadId: 't1', turn: { id: 'turn-1', status: 'completed' } } });
  assert.equal(service.snapshot().powerActive, false);
  service.dispose();
});

// ---------------------------------------------------------------------------
// 2. git-status.cjs — Untracked LRU, safeFile stat reuse, coalescing & 1.5s TTL
// ---------------------------------------------------------------------------
test('2. git-status: untracked line-count LRU cache, dir/leaf stat reuse, in-flight coalescing & 1.5s TTL cache', async (t) => {
  const cwd = await fsp.mkdtemp(path.join(os.tmpdir(), 'active-power-git-'));
  t.after(async () => {
    gitStatusModule.clearGitStatusCaches();
    await fsp.rm(cwd, { recursive: true, force: true });
  });

  await runGit(cwd, ['init', '-q', '-b', 'main']);
  await fsp.writeFile(path.join(cwd, 'tracked.txt'), 'hello\n');
  await runGit(cwd, ['add', '--all']);
  await runGit(cwd, ['commit', '-qm', 'init']);

  // Create nested untracked files sharing a deep parent directory.
  const deepDir = path.join(cwd, 'nested', 'sub', 'leaf');
  await fsp.mkdir(deepDir, { recursive: true });
  await fsp.writeFile(path.join(deepDir, 'u1.txt'), 'line1\nline2\n');
  await fsp.writeFile(path.join(deepDir, 'u2.txt'), 'only-one\n');

  const indexPath = path.join(cwd, '.git', 'index');
  const indexHashBefore = createHash('sha256').update(await fsp.readFile(indexPath)).digest('hex');

  gitStatusModule.clearGitStatusCaches();

  // Spy on fs.promises.open & fs.promises.lstat during status queries.
  let openCalls = 0;
  const lstatPaths = [];
  const origOpen = fsp.open;
  const origLstat = fsp.lstat;
  t.mock.method(fsp, 'open', async (...args) => {
    if (String(args[0]).includes('u1.txt') || String(args[0]).includes('u2.txt')) openCalls++;
    return origOpen.apply(fsp, args);
  });
  t.mock.method(fsp, 'lstat', async (...args) => {
    lstatPaths.push(String(args[0]));
    return origLstat.apply(fsp, args);
  });

  // A. Concurrent in-flight calls share a single execution and return the exact same snapshot.
  const [s1, s2] = await Promise.all([
    gitStatusModule.workspaceGitStatus(cwd),
    gitStatusModule.workspaceGitStatus(cwd),
  ]);
  assert.equal(s1, s2, 'concurrent workspaceGitStatus calls coalesce in-flight');
  assert.equal(s1.added, 3);
  assert.equal(s1.untrackedCount, 2);
  assert.equal(openCalls, 2, 'each untracked file read once on cold run');

  // Verify parent directory lstat memoization & leaf stat reuse (no double lstat for stamp).
  const realCwd = await fsp.realpath(cwd);
  const u1Path = path.join(realCwd, 'nested', 'sub', 'leaf', 'u1.txt');
  const parentDirPath = path.join(realCwd, 'nested', 'sub', 'leaf');
  assert.equal(lstatPaths.filter((p) => p === parentDirPath).length, 1, 'shared parent directory lstat is memoized once per ctx');
  assert.equal(lstatPaths.filter((p) => p === u1Path).length, 1, 'leaf untracked file lstat is reused by stamp without a 2nd lstat');

  // B. Immediate follow-up poll within 1500ms reuses the cached snapshot without re-reading files.
  const s3 = await gitStatusModule.workspaceGitStatus(cwd);
  assert.equal(s3, s1, 'short-TTL 1.5s cache hit returns cached result');
  assert.equal(openCalls, 2, '0 file opens on 1.5s TTL cache hit');

  // C. Even when trace forces a fresh Git run (or after 1.5s TTL), unchanged untracked files hit the 4096-entry LRU cache!
  const traced = [];
  const s4 = await gitStatusModule.workspaceGitStatus(cwd, { trace: (cmd) => traced.push(cmd) });
  assert.equal(s4.added, 3);
  assert.equal(openCalls, 2, 'unchanged untracked files hit the 4096-entry line-count LRU cache (0 chunk reads)');
  assert.ok(traced.length > 0, 'trace mode bypasses short-TTL status cache and records git commands');

  // D. Editing an untracked file within 1500ms invalidates both the status witness and the line-count LRU entry for that file.
  await new Promise((r) => setTimeout(r, 25));
  await fsp.writeFile(path.join(deepDir, 'u1.txt'), 'line1\nline2\nline3\nline4\n');
  const s5 = await gitStatusModule.workspaceGitStatus(cwd);
  assert.equal(s5.added, 5, 'modified file immediately detected');
  assert.equal(openCalls, 3, 'only the modified untracked file (u1.txt) was re-opened; u2.txt stayed cached');

  // .git/index was never modified (GIT_OPTIONAL_LOCKS=0 preserved).
  const indexHashAfter = createHash('sha256').update(await fsp.readFile(indexPath)).digest('hex');
  assert.equal(indexHashAfter, indexHashBefore, '.git/index untouched');
});

// ---------------------------------------------------------------------------
// 3. stream-coalescer.cjs + window-registry.cjs — Batch IPC, 500ms hidden
//    throttling & single-session popout delta filtering
// ---------------------------------------------------------------------------
test('3. stream-coalescer & window-registry: batch IPC, dynamic 500ms hidden throttling, show/restore flush & popout delta filtering', () => {
  // Part A: createStreamCoalescer dynamic getFlushMs + emitBatch + backward compatibility.
  let hidden = false;
  const scheduled = [];
  const singles = [];
  const batches = [];
  const coalescer = createStreamCoalescer({
    emit: (e) => singles.push(e),
    emitBatch: (b) => batches.push(b),
    getFlushMs: () => (hidden ? 500 : 24),
    setTimer: (fn, ms) => {
      const handle = { fn, ms, cleared: false, unref() {} };
      scheduled.push(handle);
      return handle;
    },
    clearTimer: (handle) => { if (handle) handle.cleared = true; },
  });

  // Visible window: schedules at 24ms; >1 distinct keys emit a single stream-delta-batch.
  coalescer.push({ method: 'item/agentMessage/delta', params: { threadId: 's1', turnId: 't1', itemId: 'm1', delta: 'Hello ' } });
  coalescer.push({ method: 'item/agentMessage/delta', params: { threadId: 's1', turnId: 't1', itemId: 'm1', delta: 'world' } });
  coalescer.push({ method: 'item/agentMessage/delta', params: { threadId: 's2', turnId: 't2', itemId: 'm2', delta: 'Other' } });
  assert.equal(scheduled.at(-1).ms, 24);
  scheduled.at(-1).fn();
  assert.equal(singles.length, 0);
  assert.equal(batches.length, 1);
  assert.equal(batches[0].kind, STREAM_DELTA_BATCH_KIND);
  assert.equal(batches[0].events.length, 2);
  assert.equal(batches[0].events[0].params.delta, 'Hello world');
  assert.equal(batches[0].events[1].params.delta, 'Other');

  // Hidden/minimized windows: schedules at 500ms; show/restore flushes immediately!
  hidden = true;
  coalescer.push({ method: 'item/agentMessage/delta', params: { threadId: 's1', turnId: 't1', itemId: 'm1', delta: 'Buffered while hidden' } });
  assert.equal(scheduled.at(-1).ms, 500);
  assert.equal(singles.length, 0);
  // Window fires show/restore -> immediate flush!
  coalescer.flush();
  assert.equal(scheduled.at(-1).cleared, true);
  assert.equal(singles.length, 1);
  assert.equal(singles[0].params.delta, 'Buffered while hidden');

  // Part B: window-registry single-session popout filtering (MAIN keeps 100%, SESSION/PANE filter by root owning session).
  let nextWinId = 1;
  function makeWin() {
    const sent = [];
    return {
      id: nextWinId++,
      sent,
      isDestroyed: () => false,
      webContents: {
        mainFrame: {},
        isDestroyed: () => false,
        send: (_ch, ev) => sent.push(ev),
      },
    };
  }

  const parentMap = new Map([
    ['btw-s1', 's1'],
    ['btw-s2', 's2'],
  ]);
  const registry = createWindowRegistry({
    resolveParent: (id) => parentMap.get(id) ?? null,
  });

  const mainWin = makeWin();
  const popoutS1 = makeWin();
  const paneS1 = makeWin();
  registry.register(mainWin, { key: 'main', layout: { current: 's2' }, kind: WINDOW_KINDS.MAIN });
  registry.register(popoutS1, { key: 'w-pop1', layout: { current: 's1' }, kind: WINDOW_KINDS.SESSION });
  registry.register(paneS1, { key: 'w-pane1', layout: { current: 's1' }, kind: WINDOW_KINDS.PANE });

  // Announce a subagent child of s1 and a subagent child of s2 via thread/started.
  const subS1Started = { method: 'thread/started', params: { thread: { id: 'sub-s1', parentThreadId: 's1' } } };
  const subS2Started = { method: 'thread/started', params: { thread: { id: 'sub-s2', parentThreadId: 's2' } } };
  registry.dispatch(subS1Started);
  registry.dispatch(subS2Started);

  // Clear initial setup events to inspect delta routing cleanly.
  mainWin.sent.length = 0;
  popoutS1.sent.length = 0;
  paneS1.sent.length = 0;

  // Dispatch deltas for s2 and sub-s2 and btw-s2: MAIN receives all, popoutS1 & paneS1 receive ZERO!
  const deltaS2 = { method: 'item/agentMessage/delta', params: { threadId: 's2', turnId: 't', itemId: 'i1', delta: 'A' } };
  const deltaSubS2 = { method: 'item/commandExecution/outputDelta', params: { threadId: 'sub-s2', turnId: 't', itemId: 'i2', delta: 'B' } };
  const deltaBtwS2 = { method: 'item/agentMessage/delta', params: { threadId: 'btw-s2', turnId: 't', itemId: 'i3', delta: 'C' } };
  registry.dispatch(deltaS2);
  registry.dispatch(deltaSubS2);
  registry.dispatch(deltaBtwS2);

  assert.equal(mainWin.sent.length, 3, 'MAIN window always receives 100% of deltas even for non-shown sessions');
  assert.equal(popoutS1.sent.length, 0, 'SESSION popout for s1 receives 0 deltas from s2 / sub-s2 / btw-s2');
  assert.equal(paneS1.sent.length, 0, 'PANE popout for s1 receives 0 deltas from s2 / sub-s2 / btw-s2');

  // Dispatch a mixed stream-delta-batch containing s1, sub-s1, btw-s1, and s2 deltas:
  // MAIN gets the full batch of 4; popoutS1 & paneS1 get a filtered batch of only the 3 s1-owned deltas!
  const deltaS1 = { method: 'item/agentMessage/delta', params: { threadId: 's1', turnId: 't', itemId: 'm1', delta: 'root' } };
  const deltaSubS1 = { method: 'item/reasoning/textDelta', params: { threadId: 'sub-s1', turnId: 't', itemId: 'r1', delta: 'sub' } };
  const deltaBtwS1 = { method: 'item/agentMessage/delta', params: { threadId: 'btw-s1', turnId: 't', itemId: 'b1', delta: 'btw' } };
  registry.dispatch({ kind: STREAM_DELTA_BATCH_KIND, events: [deltaS1, deltaS2, deltaSubS1, deltaBtwS1] });

  assert.equal(mainWin.sent.at(-1).events.length, 4, 'MAIN receives unfiltered batch');
  assert.equal(popoutS1.sent.length, 1);
  assert.equal(popoutS1.sent[0].kind, STREAM_DELTA_BATCH_KIND);
  assert.deepEqual(popoutS1.sent[0].events.map((e) => e.params.threadId), ['s1', 'sub-s1', 'btw-s1']);
  assert.deepEqual(paneS1.sent[0].events.map((e) => e.params.threadId), ['s1', 'sub-s1', 'btw-s1']);

  // Non-delta lifecycle events for s2 still reach popoutS1 and paneS1 intact.
  const turnCompletedS2 = { method: 'turn/completed', params: { threadId: 's2', turn: { id: 't', status: 'completed' } } };
  registry.dispatch(turnCompletedS2);
  assert.equal(popoutS1.sent.at(-1), turnCompletedS2);
  assert.equal(paneS1.sent.at(-1), turnCompletedS2);

  // Verify main.cjs wiring for getFlushMs, emitBatch, and show/restore flush.
  const mainSource = fs.readFileSync(path.resolve(import.meta.dirname, '../electron/main.cjs'), 'utf8');
  assert.match(mainSource, /getFlushMs:\s*\(\)\s*=>\s*\(allWindowsHiddenOrMinimized\(\)\s*\?\s*500\s*:\s*24\)/);
  assert.match(mainSource, /emitBatch:\s*emitImmediate/);
  assert.match(mainSource, /window\.on\("restore",\s*\(\)\s*=>\s*\{\s*streamCoalescer\.flush\(\);\s*\}\)/);
});

// ---------------------------------------------------------------------------
// 4. background-tasks.cjs — Pass codeDesktop.parentThreadId to bridge cores
// ---------------------------------------------------------------------------
test('4. background-tasks: passes codeDesktop.parentThreadId to bridge cores, omits for Codex, and keeps client-side filter', async () => {
  const calls = [];
  const makeClient = (serverInfo) => ({
    serverInfo,
    connection: { closed: false, approvalConnectionId: 'c1', approvalConnectionEpoch: 1 },
    request: async (method, params) => {
      calls.push({ engine: serverInfo?.engine ?? null, method, params });
      if (method === 'thread/list') {
        return {
          data: [
            { id: 'child-mine', parentThreadId: 'parent-1' },
            { id: 'child-other', parentThreadId: 'parent-2' },
          ],
          nextCursor: null,
        };
      }
      return { data: [], nextCursor: null };
    },
  });

  let activeClient = makeClient({ engine: 'deepseek' });
  const tasks = createBackgroundTasks({
    getClient: () => activeClient,
    getConfig: () => ({ threadIds: ['parent-1'] }),
  });

  const bridgeResult = await tasks.read({ threadId: 'parent-1' }, { fresh: true });
  const bridgeListCall = calls.find((c) => c.engine === 'deepseek' && c.method === 'thread/list');
  assert.deepEqual(bridgeListCall.params.codeDesktop, { parentThreadId: 'parent-1' });
  assert.deepEqual(bridgeResult.children.map((c) => c.id), ['child-mine'], 'client-side parentId filter kept intact');

  activeClient = makeClient({ engine: 'codex' });
  await tasks.read({ threadId: 'parent-1' }, { fresh: true });
  const codexListCall = calls.find((c) => c.engine === 'codex' && c.method === 'thread/list');
  assert.equal(codexListCall.params.parentThreadId, 'parent-1');
  assert.equal('codeDesktop' in codexListCall.params, false, 'native Codex receives no codeDesktop hint');
});

// ---------------------------------------------------------------------------
// 5. terminal-service.cjs — exitWaiters vs outputWaiters, shared ps, tiered flush
// ---------------------------------------------------------------------------
test('5. terminal-service: exitWaiters has 0 stdout wakeups & 0ms exit delay, pollBusy shares one ps call, and flushDelayMs tiers 8/50/200ms', async (t) => {
  const folder = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'active-power-term-')));
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }));

  // Part A: exitWaiters vs outputWaiters + tiered flushDelayMs (8ms viewed, 50ms unviewed, 200ms hidden).
  t.mock.timers.enable({ apis: ['setTimeout'] });

  let windowsHidden = false;
  const spawnedPtys = [];
  const terminals = createTerminalService({
    resolveOwner: () => folder,
    shell: '/bin/sh',
    shellProxy: null,
    shellIntegrationDir: path.join(folder, '.shell-int'),
    killProcess: () => {},
    isAllWindowsHidden: () => windowsHidden,
    setIntervalImpl: () => ({ unref() {} }),
    clearIntervalImpl: () => {},
    loadPty: () => ({
      module: {
        spawn() {
          let onData = null;
          let onExit = null;
          const proc = {
            pid: 7000 + spawnedPtys.length,
            process: 'sh',
            write() {},
            resize() {},
            kill() { onExit?.({ exitCode: 0, signal: 'SIGHUP' }); },
            onData(cb) { onData = cb; },
            onExit(cb) { onExit = cb; },
            emitData(chunk) { onData?.(chunk); },
            emitExit(exitCode = 0, signal = null) { onExit?.({ exitCode, signal }); },
          };
          spawnedPtys.push(proc);
          return proc;
        },
      },
    }),
  });

  const sender = {
    events: [],
    isDestroyed: () => false,
    send(_ch, payload) { this.events.push(payload); },
    once() {},
    removeListener() {},
  };

  assert.equal(FLUSH_MS, 8);
  assert.equal(FLUSH_UNVIEWED_MS, 50);
  assert.equal(FLUSH_HIDDEN_MS, 200);

  // 1) Unviewed tab (viewers.size === 0): flushes at 50ms, not 8ms.
  const tab = await terminals.call('run', { sessionId: 's1', command: 'npm test', quiet: true }, sender);
  const pty = spawnedPtys[0];
  const dataEvents = () => sender.events.filter((e) => e.kind === 'data' && e.id === tab.id);

  // Start call("wait") and verify stdout chunks do NOT resolve or churn wait timers, while agent.read wakes on first chunk!
  let waitResolved = false;
  const waitPromise = terminals.call('wait', { sessionId: 's1', id: tab.id, timeoutMs: 60000 }, sender).then((res) => {
    waitResolved = true;
    return res;
  });
  let readResolved = false;
  const readPromise = terminals.agent.read('s1', tab.id, { lines: 10, waitMs: 5000 }).then((res) => {
    readResolved = true;
    return res;
  });
  await Promise.resolve();

  pty.emitData('chunk-1\n');
  await Promise.resolve();
  await Promise.resolve();
  assert.equal(readResolved, true, 'outputWaiters wakes agent.read immediately on stdout chunk');
  assert.match((await readPromise).text, /chunk-1/);
  assert.equal(waitResolved, false, 'exitWaiters does not resolve on stdout');

  // Unviewed flush cadence: still buffered at 49ms, flushed at 50ms!
  t.mock.timers.tick(49);
  assert.equal(dataEvents().length, 0, 'unviewed terminal does not flush at 8ms/49ms');
  t.mock.timers.tick(1);
  assert.equal(dataEvents().length, 1, 'unviewed terminal flushes at 50ms');

  // 2) Viewed tab (resize registers viewer -> viewers.size === 1) while visible: flushes at 8ms!
  await terminals.call('resize', { sessionId: 's1', id: tab.id, cols: 100, rows: 30 }, sender);
  pty.emitData('chunk-2\n');
  t.mock.timers.tick(7);
  assert.equal(dataEvents().length, 1, 'still buffered at 7ms');
  t.mock.timers.tick(1);
  assert.equal(dataEvents().length, 2, 'viewed visible terminal flushes at 8ms');

  // 3) All windows hidden/minimized: flushes at 200ms even with a viewer!
  windowsHidden = true;
  pty.emitData('chunk-3\n');
  t.mock.timers.tick(199);
  assert.equal(dataEvents().length, 2, 'hidden window terminal still buffered at 199ms');
  t.mock.timers.tick(1);
  assert.equal(dataEvents().length, 3, 'hidden window terminal flushes at 200ms');

  // 4) Process exit flushes buffered output immediately AND wakes exitWaiters in 0ms without advancing timers!
  pty.emitData('final-line\n');
  assert.equal(dataEvents().length, 3, 'final-line buffered before exit');
  pty.emitExit(0);
  assert.equal(dataEvents().length, 4, 'exited flushes pending output immediately');
  const waitResult = await waitPromise;
  assert.equal(waitResolved, true, 'exitWaiters resolves immediately on exit with 0ms timer tick');
  assert.equal(waitResult.exitCode, 0);
  assert.match(waitResult.output, /final-line/);

  t.mock.timers.reset();
  await terminals.dispose();

  // Part B: Multiple script-backend terminals share ONE /bin/ps snapshot per pollBusy() tick.
  let psCalls = 0;
  const scriptService = createTerminalService({
    resolveOwner: () => folder,
    shell: '/bin/sh',
    shellProxy: null,
    forceScript: true,
    baseEnv: { PATH: '/usr/bin:/bin', HOME: folder, PS1: '$ ' },
    execFileImpl: (file, args, opts, cb) => {
      if (file === '/bin/ps' && args[0] === '-A') psCalls++;
      return execFile(file, args, opts, cb);
    },
  });
  try {
    await scriptService.call('create', { sessionId: 's1' }, sender);
    await scriptService.call('create', { sessionId: 's1' }, sender);
    await scriptService.call('create', { sessionId: 's1' }, sender);
    psCalls = 0;
    await scriptService.pollBusy();
    assert.equal(psCalls, 1, '3 script-backend terminals share 1 /bin/ps call per pollBusy() tick');
  } finally {
    await scriptService.dispose();
  }
});

// ---------------------------------------------------------------------------
// 6. activity.cjs, workflow-service.cjs, cowork-runtime/session-service.mjs,
//    & main.cjs — Eliminate redundant sync disk writes
// ---------------------------------------------------------------------------
test('6a. activity.cjs: returns false on unchanged tokenUsage updates and caps stats.ids to a 256-item sliding window', () => {
  const config = {
    threadIds: ['t1'],
    stats: {
      t1: {
        messages: 0,
        tokens: 0,
        observedTokens: 0,
        observedUsage: { input: 0, output: 0, cached: 0, cacheWrite: 0 },
        ids: [],
        model: 'm1',
      },
    },
  };
  const now = new Date(2026, 11, 8, 12);
  const usageEvent = (total, input, output, cached = 0) => ({
    method: 'thread/tokenUsage/updated',
    params: { threadId: 't1', tokenUsage: { total: { totalTokens: total, inputTokens: input, outputTokens: output, cachedInputTokens: cached } } },
  });

  // First zero-delta update changes nothing -> returns false.
  assert.equal(recordActivity(config, usageEvent(0, 0, 0, 0), now), false);
  // Real increase -> returns true.
  assert.equal(recordActivity(config, usageEvent(150, 100, 50, 20), now), true);
  // Duplicate & lower snapshots -> return false (0 redundant scheduleSave triggers).
  assert.equal(recordActivity(config, usageEvent(150, 100, 50, 20), now), false);
  assert.equal(recordActivity(config, usageEvent(120, 80, 40, 20), now), false);

  // Without input/output breakdown: duplicate totalTokens also returns false.
  const simpleOnly = (total) => ({
    method: 'thread/tokenUsage/updated',
    params: { threadId: 't1', tokenUsage: { total: { totalTokens: total } } },
  });
  assert.equal(recordActivity(config, simpleOnly(150), now), false);
  assert.equal(recordActivity(config, simpleOnly(200), now), true);
  assert.equal(recordActivity(config, simpleOnly(200), now), false);

  // Sliding window cap of 256 item ids.
  for (let i = 0; i < 310; i++) {
    assert.equal(
      recordActivity(config, { method: 'item/completed', params: { threadId: 't1', item: { id: `msg-${i}`, type: 'agentMessage' } } }, now),
      true,
    );
  }
  assert.equal(config.stats.t1.ids.length, 256, 'stats.ids capped at 256 entries');
  assert.equal(config.stats.t1.ids[0], 'msg-54');
  assert.equal(config.stats.t1.ids.at(-1), 'msg-309');
  // Duplicate within the 256 window is still rejected.
  assert.equal(
    recordActivity(config, { method: 'item/completed', params: { threadId: 't1', item: { id: 'msg-309', type: 'agentMessage' } } }, now),
    false,
  );
});

test('6b. workflow-service.cjs: skips sync meta.json rewrites on intermediate progress while flushing events.jsonl & persisting on settled', async (t) => {
  const root = await fsp.mkdtemp(path.join(os.tmpdir(), 'active-power-wf-'));
  t.after(() => fsp.rm(root, { recursive: true, force: true }));

  let childProc = null;
  const service = createWorkflowService({
    root,
    getConfig: () => ({ threadIds: ['t1'], cwd: root }),
    emit() {},
    spawn: () => {
      const child = new EventEmitter();
      child.send = () => {};
      childProc = child;
      return child;
    },
  });

  let metaWrites = 0;
  const origWriteFileSync = fs.writeFileSync;
  t.mock.method(fs, 'writeFileSync', (...args) => {
    if (String(args[0]).endsWith('meta.json.tmp')) metaWrites++;
    return origWriteFileSync.apply(fs, args);
  });

  const run = await service.start({
    threadId: 't1',
    file: 'demo.js',
    source: 'export const meta={name:"demo",description:"Demo"}; return 42;',
  });
  assert.equal(metaWrites, 1, 'meta.json written once on startRun');

  // Emit 10 intermediate child progress events: 0 meta.json writes, 10 events.jsonl lines!
  for (let i = 0; i < 10; i++) {
    childProc.emit('message', { at: Date.now(), event: { type: 'log', message: `step-${i}` } });
  }
  assert.equal(metaWrites, 1, '0 sync meta.json rewrites on intermediate progress events');
  const midEvents = (await fsp.readFile(path.join(run.transcriptDir, 'events.jsonl'), 'utf8')).trim().split('\n');
  assert.equal(midEvents.length, 10, 'events.jsonl updated on each progress event');

  // Settle run -> writes final meta.json once.
  childProc.emit('message', { event: { type: 'result', result: 42 } });
  childProc.emit('close', 0);
  assert.equal(metaWrites, 2, 'meta.json written once on settled');
  const settledMeta = JSON.parse(await fsp.readFile(path.join(run.transcriptDir, 'meta.json'), 'utf8'));
  assert.equal(settledMeta.status, 'completed');
  assert.equal(settledMeta.result, 42);
  await service.dispose();
});

test('6c. cowork-runtime/session-service.mjs & main.cjs: deduplicates onThread metadata callbacks, debounces content-block writes, and uses battery-aware scheduleSave', async (t) => {
  const dataDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'active-power-cowork-'));
  t.after(() => fsp.rm(dataDir, { recursive: true, force: true }));

  const host = new EventEmitter();
  host.request = async () => ({});
  host.stop = async () => {};

  const onThreadCalls = [];
  let threadFileWrites = 0;
  const origWriteFileSync = fs.writeFileSync;
  t.mock.method(fs, 'writeFileSync', (...args) => {
    if (String(args[0]).includes('cowork-runtime') && String(args[0]).endsWith('.json.tmp')) threadFileWrites++;
    return origWriteFileSync.apply(fs, args);
  });

  const sessions = new CoworkSessions({
    dataDir,
    host,
    provider: async (m) => ({ model: m || 'claude-test', env: {} }),
    approveFolder: async (cwd) => cwd,
    approval: async () => ({ decision: 'decline' }),
    emit() {},
    onThread: (thread) => onThreadCalls.push(thread),
    mountRefusal: async () => null,
    saveDebounceMs: 5000,
  });

  const { thread } = await sessions.request('thread/start', { cwd: dataDir, model: 'claude-test' });
  const id = thread.id;
  assert.equal(onThreadCalls.length, 1, 'onThread called on thread/start');
  assert.equal(threadFileWrites, 1);

  await sessions.request('turn/start', { threadId: id, input: [{ type: 'text', text: 'Analyze repo' }] });
  assert.equal(onThreadCalls.length, 2, 'onThread called when turn starts (status/preview/updatedAt changed)');
  assert.equal(threadFileWrites, 2);

  // Intermediate assistant content blocks: debounced (0 immediate disk writes) AND 0 onThread calls (metadata unchanged)!
  for (let i = 0; i < 6; i++) {
    host.emit('event', {
      event: 'message',
      sessionId: id,
      record: { type: 'assistant', uuid: `u-${i}`, message: { id: 'msg-1', content: [{ type: 'thinking', thinking: `step ${i}` }] } },
    });
  }
  assert.equal(onThreadCalls.length, 2, '0 redundant onThread calls when non-turns metadata is unchanged');
  assert.equal(threadFileWrites, 2, 'intermediate content-block saves are debounced');
  assert.equal(sessions.pendingSaves.has(id), true);

  // Finishing the turn flushes synchronously to disk and notifies onThread once (status active -> idle).
  host.emit('event', {
    event: 'message',
    sessionId: id,
    record: { type: 'result', subtype: 'success', is_error: false, result: 'All done' },
  });
  assert.equal(sessions.pendingSaves.has(id), false, 'pending save cleared and flushed synchronously on finish');
  assert.equal(threadFileWrites, 3, 'single synchronous disk write on turn finish');
  assert.equal(onThreadCalls.length, 3, 'onThread called once on turn finish');
  const persisted = JSON.parse(await fsp.readFile(sessions.file(id), 'utf8'));
  assert.equal(persisted.thread.turns[0].status, 'completed');
  assert.equal(persisted.thread.turns[0].items.filter((item) => item.type === 'reasoning').length, 6);

  await sessions.stop();

  // Verify main.cjs battery-aware 2000ms / 8000ms scheduleSave & deferred save call sites.
  const mainSource = await fsp.readFile(path.resolve(import.meta.dirname, '../electron/main.cjs'), 'utf8');
  assert.match(mainSource, /const SAVE_DEBOUNCE_AC_MS = 2000;\nconst SAVE_DEBOUNCE_BATTERY_MS = 8000;/);
  assert.match(mainSource, /function scheduleSave\(delayMs = isOnBatteryPower\(\) \? SAVE_DEBOUNCE_BATTERY_MS : SAVE_DEBOUNCE_AC_MS\)/);
  assert.match(mainSource, /artifactIndex\?\.recordArtifactItem\(config, e\.params\?\.threadId, e\.params\?\.item\)\) scheduleSave\(\);/);
  assert.match(mainSource, /workflowReminders:state\};scheduleSave\(\);\}/);
  assert.match(mainSource, /if \(deferSave\) \{ config\.codeStats = stats; config\.codeStatsCore = coreKey; scheduleSave\(\); \}/);
});
