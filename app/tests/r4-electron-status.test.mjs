import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { createWorkflowService } = require('../electron/workflow-service.cjs');
const { createWorkflowToolService } = require('../electron/workflow-tool-service.cjs');
const { createLiveWork, workCounts, createQuitGuard } = require('../electron/quit-guard.cjs');
const { createCoreRestart } = require('../electron/core-restart.cjs');
const { installShutdownHandler } = require('../electron/shutdown.cjs');
const i18n = await import('../electron/i18n/index.mjs');

class FakeApp extends EventEmitter {
  exits = 0;
  quit() {
    const event = { prevented: false, preventDefault() { this.prevented = true; } };
    this.emit('before-quit', event);
    if (!event.prevented) this.exits++;
  }
}

const tick = () => new Promise((resolve) => setImmediate(resolve));

async function settledShutdown(shutdown) {
  for (let i = 0; i < 200 && !shutdown.completion; i++) await new Promise((resolve) => setTimeout(resolve, 5));
  await shutdown.completion;
}

// ── R4-WFP-04: workflow-service.stop() alreadyFinished protocol parity ───────────────────────────

test('R4-WFP-04: stopping a settled local workflow returns { status: "alreadyFinished" } instead of throwing', async (t) => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'r4-wfp04-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));

  const children = [];
  let threadIds = ['t1'];
  const runner = createWorkflowService({
    root: path.join(root, 'runs'),
    getConfig: () => ({ threadIds, cwd: root, dynamicWorkflows: true }),
    emit() {},
    command: '/nonexistent',
    version: 'test',
    spawn: () => {
      const child = new EventEmitter();
      child.stderr = new EventEmitter();
      child.send = () => {};
      children.push(child);
      return child;
    },
  });
  t.after(() => runner.dispose());

  // 1) Naturally completed run: stop() resolves with { status: 'alreadyFinished' }.
  const completedRun = await runner.start({ threadId: 't1', file: 'done.js', source: 'return 1' });
  children[0].emit('message', { event: { type: 'result', result: 1 } });
  children[0].emit('close', 0, null);
  assert.equal(runner.get(completedRun.id).status, 'completed');
  assert.deepEqual(await runner.stop(completedRun.id), { status: 'alreadyFinished' });

  // 2) Failed run: stop() resolves with { status: 'alreadyFinished' }.
  const failedRun = await runner.start({ threadId: 't1', file: 'fail.js', source: 'throw new Error("boom")' });
  children[1].emit('message', { event: { type: 'failure', error: 'boom' } });
  children[1].emit('close', 1, null);
  assert.equal(runner.get(failedRun.id).status, 'failed');
  assert.deepEqual(await runner.stop(failedRun.id), { status: 'alreadyFinished' });

  // 3) Actively running workflow: first stop() stops it (resolves to stopped run); second stop() returns alreadyFinished.
  const activeRun = await runner.start({ threadId: 't1', file: 'wait.js', source: 'return new Promise(()=>{})' });
  const stopPromise = runner.stop(activeRun.id);
  await tick();
  children[2].emit('close', null, 'SIGTERM');
  const stoppedRun = await stopPromise;
  assert.equal(stoppedRun.status, 'stopped');
  assert.deepEqual(await runner.stop(activeRun.id), { status: 'alreadyFinished' });

  // 4) Restored finished run after service restart also returns alreadyFinished.
  const restarted = createWorkflowService({
    root: path.join(root, 'runs'),
    getConfig: () => ({ threadIds, cwd: root, dynamicWorkflows: true }),
    emit() {},
    version: 'test',
  });
  t.after(() => restarted.dispose());
  assert.deepEqual(await restarted.stop(completedRun.id), { status: 'alreadyFinished' });

  // 5) Invalid / unknown id and foreign session still fail via trusted(id).
  const prevLocale = i18n.getLocale();
  try {
    i18n.setLocale('en-US');
    await assert.rejects(runner.stop('not-a-valid-id'), { message: 'Unknown workflow.' });
    await assert.rejects(runner.stop('00000000-0000-4000-8000-000000000000'), { message: 'Unknown workflow.' });
    threadIds = ['other-session'];
    await assert.rejects(runner.stop(completedRun.id), { message: 'Unknown session.' });
    threadIds = ['t1'];
    i18n.setLocale('zh-CN');
    await assert.rejects(runner.stop('00000000-0000-4000-8000-000000000000'), { message: '未知的工作流。' });
    // Even under zh-CN, stopping a settled run still returns alreadyFinished cleanly.
    assert.deepEqual(await runner.stop(completedRun.id), { status: 'alreadyFinished' });
  } finally {
    i18n.setLocale(prevLocale);
  }
});

test('R4-WFP-04: WorkflowStop tool handles race when local workflow finishes between list() and stop() in zh-CN locale', async (t) => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'r4-wfp04-tool-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));

  let child;
  const runner = createWorkflowService({
    root: path.join(root, 'runs'),
    getConfig: () => ({ threadIds: ['t1'], cwd: root, dynamicWorkflows: true }),
    emit() {},
    command: '/nonexistent',
    version: 'test',
    spawn: () => {
      child = new EventEmitter();
      child.stderr = new EventEmitter();
      child.send = () => {};
      return child;
    },
  });
  t.after(() => runner.dispose());

  const run = await runner.start({ threadId: 't1', file: 'tool.js', source: 'return 1', origin: 'tool', taskId: 'w11112222' });
  // Simulate the race: list() snapshots run while running, then child closes before stop() runs.
  const racingService = {
    list: async (threadId) => {
      const snapshot = (await runner.list(threadId)).map((entry) => ({ ...entry }));
      child.emit('message', { event: { type: 'result', result: 1 } });
      child.emit('close', 0, null);
      return snapshot;
    },
    stop: (id) => runner.stop(id),
  };
  const toolService = createWorkflowToolService({
    workflowService: racingService,
    getConfig: () => ({ threadIds: ['t1'], cwd: root }),
    settings: () => ({ enabled: true }),
  });

  const prevLocale = i18n.getLocale();
  try {
    i18n.setLocale('zh-CN');
    const reply = await toolService.stop({ task_id: 'w11112222' }, { sessionId: 't1' });
    assert.match(reply, new RegExp(`^Stopped workflow w11112222 \\(run ${run.id}\\)`));
  } finally {
    i18n.setLocale(prevLocale);
  }
});

// ── AGY-ADV-11: createLiveWork tracking of model item.workflowRun ──────────────────────────────

test('AGY-ADV-11: createLiveWork keeps detached background item.workflowRun live after turn/completed and clears on terminal update even after run.id rename', () => {
  const sid = 'sess-wf-bg';
  const liveWork = createLiveWork({ getConfig: () => ({ threadIds: [sid] }) });
  let changes = 0;
  liveWork.onChange(() => { changes++; });

  liveWork.observe({ method: 'turn/started', params: { threadId: sid, turn: { id: 't1' } } });
  const beforeItem = changes;
  liveWork.observe({
    method: 'item/completed',
    params: {
      threadId: sid,
      turnId: 't1',
      item: {
        id: 'call_wf',
        type: 'dynamicToolCall',
        status: 'completed',
        workflowRun: { id: 'call-call_wf', source: 'model', status: 'running', background: true },
      },
    },
  });
  assert.equal(changes, beforeItem + 1, 'starting a tracked model workflow fires onChange');

  // Repeated progress poll with same item.id does not spuriously spam onChange.
  liveWork.observe({
    method: 'item/completed',
    params: {
      threadId: sid,
      turnId: 't1',
      item: {
        id: 'call_wf',
        type: 'dynamicToolCall',
        status: 'completed',
        workflowRun: { id: 'wf_renamed_123', runId: 'wf_renamed_123', source: 'model', status: 'running', background: true, sequence: 2 },
      },
    },
  });
  assert.equal(changes, beforeItem + 1);

  liveWork.observe({ method: 'turn/completed', params: { threadId: sid, turn: { id: 't1', status: 'completed' } } });
  assert.deepEqual([...liveWork.sessions()], [sid], 'detached background workflow keeps session active after turn/completed');

  // Terminal update with renamed run.id clears the exact item entry and fires onChange.
  const beforeEnd = changes;
  liveWork.observe({
    method: 'item/completed',
    params: {
      threadId: sid,
      turnId: 't1',
      item: {
        id: 'call_wf',
        type: 'dynamicToolCall',
        status: 'completed',
        workflowRun: { id: 'wf_renamed_123', runId: 'wf_renamed_123', source: 'model', status: 'completed', background: true, sequence: 3 },
      },
    },
  });
  assert.equal(changes, beforeEnd + 1);
  assert.deepEqual([...liveWork.sessions()], []);
});

test('AGY-ADV-11: coreRestart refuses to restart bridge while detached model workflow runs and proceeds once it finishes', async () => {
  const sid = 'sess-agy';
  const liveWork = createLiveWork({ getConfig: () => ({ threadIds: [sid] }) });
  const client = { id: 'agy-1' };
  let restarts = 0;

  const coreRestart = createCoreRestart({
    getClient: () => client,
    syncIdle: (owner) => owner === client && !liveWork.sessions().size,
    idle: async (owner) => owner === client && !liveWork.sessions().size,
    restart: async () => { restarts++; return true; },
  });

  coreRestart.mark(client);
  liveWork.observe({ method: 'turn/started', params: { threadId: sid, turn: { id: 't1' } } });
  liveWork.observe({
    method: 'item/completed',
    params: {
      threadId: sid,
      turnId: 't1',
      item: { id: 'call_wf', status: 'completed', workflowRun: { id: 'call-call_wf', source: 'model', status: 'running', background: true } },
    },
  });
  liveWork.observe({ method: 'turn/completed', params: { threadId: sid, turn: { id: 't1', status: 'completed' } } });

  assert.equal(await coreRestart.beforeNewSession(), false, 'must not kill bridge mid-workflow');
  assert.equal(restarts, 0);
  assert.equal(coreRestart.pending(client), true);

  // Workflow fails/finishes -> coreRestart now sees idle and restarts.
  liveWork.observe({
    method: 'item/completed',
    params: {
      threadId: sid,
      turnId: 't1',
      item: { id: 'call_wf', status: 'completed', workflowRun: { id: 'call-call_wf', source: 'model', status: 'failed', background: true } },
    },
  });
  assert.equal(await coreRestart.beforeNewSession(), true);
  assert.equal(restarts, 1);
});

test('AGY-ADV-11: quitGuard prompts on quit during detached model workflow and Wait quits once workflow completes', async () => {
  const prevLocale = i18n.getLocale();
  const prevAssistant = i18n.getAssistantName();
  i18n.setLocale('en-US');
  i18n.setAssistantName('Antigravity');
  try {
    const sid = 'sess-quit';
    const app = new FakeApp();
    const liveWork = createLiveWork({ getConfig: () => ({ threadIds: [sid] }) });
    const prompts = [];
    const dialog = {
      showMessageBox: async (...args) => {
        prompts.push(args.at(-1));
        return { response: 1 }; // Wait for Antigravity
      },
    };
    const guard = createQuitGuard({
      app,
      dialog,
      t: i18n.t,
      countNow: () => liveWork.sessions().size,
      mayFindMore: () => false,
      count: () => workCounts({ liveWork, client: null }),
      onChange: (fn) => liveWork.onChange(fn),
      pollMs: 20,
    });
    const shutdown = installShutdownHandler(app, { guard: (event) => guard.handle(event), stop: () => {} });

    liveWork.observe({ method: 'turn/started', params: { threadId: sid, turn: { id: 't1' } } });
    liveWork.observe({
      method: 'item/completed',
      params: {
        threadId: sid,
        turnId: 't1',
        item: { id: 'call_wf', status: 'completed', workflowRun: { id: 'call-call_wf', source: 'model', status: 'running', background: true } },
      },
    });
    liveWork.observe({ method: 'turn/completed', params: { threadId: sid, turn: { id: 't1', status: 'completed' } } });

    app.quit();
    await tick();
    assert.equal(prompts.length, 1);
    assert.equal(prompts[0].message, 'Antigravity is still working');
    assert.equal(guard.waiting, true);
    assert.equal(app.exits, 0);

    liveWork.observe({
      method: 'item/completed',
      params: {
        threadId: sid,
        turnId: 't1',
        item: { id: 'call_wf', status: 'completed', workflowRun: { id: 'call-call_wf', source: 'model', status: 'stopped', background: true } },
      },
    });
    await settledShutdown(shutdown);
    assert.equal(app.exits, 1);
  } finally {
    i18n.setAssistantName(prevAssistant);
    i18n.setLocale(prevLocale);
  }
});

test('AGY-ADV-11: disconnect clears non-survivesDisconnect model workflows while preserving survivesDisconnect and local workflows', () => {
  const liveWork = createLiveWork({ getConfig: () => ({ threadIds: ['s1', 's2', 's3'] }) });
  let changes = 0;
  liveWork.onChange(() => { changes++; });

  // Non-survivesDisconnect model workflow on s1 (root turn already ended, so active is empty).
  liveWork.observe({
    method: 'item/completed',
    params: { threadId: 's1', item: { id: 'wf1', status: 'completed', workflowRun: { id: 'call-wf1', source: 'model', status: 'running', background: true } } },
  });
  // survivesDisconnect model workflow on s2.
  liveWork.observe({
    method: 'item/completed',
    params: { threadId: 's2', item: { id: 'wf2', status: 'completed', workflowRun: { id: 'call-wf2', source: 'model', status: 'running', background: true, survivesDisconnect: true } } },
  });
  // Local runner workflow on s3.
  liveWork.observe({ kind: 'workflow', run: { id: 'wf_local123456', threadId: 's3', status: 'running' } });

  assert.deepEqual([...liveWork.sessions()].sort(), ['s1', 's2', 's3']);
  const beforeDisconnect = changes;
  liveWork.observe({ kind: 'connection', connected: false });
  assert.equal(changes, beforeDisconnect + 1, 'disconnect fires onChange when non-survivesDisconnect model workflow is cleared');
  assert.deepEqual([...liveWork.sessions()].sort(), ['s2', 's3'], 's1 cleared; survivesDisconnect s2 and local workflow s3 kept');

  // Second disconnect with only survivesDisconnect + local workflows left does not spuriously fire onChange.
  const beforeSecond = changes;
  liveWork.observe({ kind: 'connection', connected: false });
  assert.equal(changes, beforeSecond);
  assert.deepEqual([...liveWork.sessions()].sort(), ['s2', 's3']);
});

test('AGY-ADV-11: foreground item settlement, sub-agent owner resolution, and unknown/archived thread filtering', () => {
  let threadIds = ['s1', 's2'];
  const liveWork = createLiveWork({ getConfig: () => ({ threadIds }) });

  // Foreground workflow started via item/started, then item/completed with item.status='interrupted' (no background:true) settles it.
  liveWork.observe({
    method: 'item/started',
    params: { threadId: 's1', item: { id: 'fg1', status: 'inProgress', workflowRun: { id: 'call-fg1', source: 'model', status: 'running' } } },
  });
  assert.deepEqual([...liveWork.sessions()], ['s1']);
  liveWork.observe({
    method: 'item/completed',
    params: { threadId: 's1', item: { id: 'fg1', status: 'interrupted', workflowRun: { id: 'call-fg1', source: 'model', status: 'running' } } },
  });
  assert.deepEqual([...liveWork.sessions()], [], 'settled foreground workflow does not leak');

  // Sub-agent thread maps to its parent session owner; unknown thread is ignored.
  liveWork.observe({ method: 'thread/started', params: { thread: { id: 'child-1', parentThreadId: 's2' } } });
  liveWork.observe({
    method: 'item/completed',
    params: { threadId: 'child-1', item: { id: 'nested1', status: 'completed', workflowRun: { id: 'call-nested1', source: 'model', status: 'running', background: true } } },
  });
  liveWork.observe({
    method: 'item/completed',
    params: { threadId: 'unknown-thread', item: { id: 'u1', status: 'completed', workflowRun: { id: 'call-u1', source: 'model', status: 'running', background: true } } },
  });
  assert.deepEqual([...liveWork.sessions()], ['s2']);

  // Archiving s2 (removing from threadIds) stops it from holding liveWork.sessions().
  threadIds = ['s1'];
  assert.deepEqual([...liveWork.sessions()], []);
});

test('AGY-ADV-11 regression: turn/completed clears foreground modelWorkflows without item/completed while preserving background runs and respecting turnId', async () => {
  const sid = 'P';
  const liveWork = createLiveWork({ getConfig: () => ({ threadIds: [sid] }) });
  let changes = 0;
  liveWork.onChange(() => { changes++; });

  // Exact BUG-02 sequence: turn/started -> item/started(background:false) -> turn/completed(interrupted) with NO item/completed.
  liveWork.observe({ method: 'turn/started', params: { threadId: sid, turn: { id: 't1' } } });
  liveWork.observe({
    method: 'item/started',
    params: { threadId: sid, turnId: 't1', item: { id: 'w-fg', status: 'inProgress', workflowRun: { id: 'r-fg', source: 'model', status: 'running', background: false } } },
  });
  assert.deepEqual([...liveWork.sessions()], [sid]);

  const beforeComplete = changes;
  liveWork.observe({ method: 'turn/completed', params: { threadId: sid, turn: { id: 't1', status: 'interrupted' } } });
  assert.equal(changes, beforeComplete + 1, 'turn/completed clearing active turn + foreground workflow fires onChange');
  assert.deepEqual([...liveWork.sessions()], [], 'foreground workflow must not leak in liveWork.sessions() after turn/completed');

  // Foreground workflow started without prior turn/started still clears and fires onChange on turn/completed.
  liveWork.observe({
    method: 'item/started',
    params: { threadId: sid, item: { id: 'w-orphan-fg', status: 'inProgress', workflowRun: { id: 'r-orphan-fg', source: 'model', status: 'running', background: false } } },
  });
  assert.deepEqual([...liveWork.sessions()], [sid]);
  const beforeOrphanEnd = changes;
  liveWork.observe({ method: 'turn/completed', params: { threadId: sid, turn: { id: 't-any', status: 'completed' } } });
  assert.equal(changes, beforeOrphanEnd + 1);
  assert.deepEqual([...liveWork.sessions()], []);

  // Mixed foreground + background on same turn: turn/completed clears only foreground and keeps background; stale turnId does not clear a newer turn's foreground run.
  liveWork.observe({ method: 'turn/started', params: { threadId: sid, turn: { id: 't2' } } });
  liveWork.observe({
    method: 'item/started',
    params: { threadId: sid, turnId: 't2', item: { id: 'w-fg2', status: 'inProgress', workflowRun: { id: 'r-fg2', source: 'model', status: 'running', background: false } } },
  });
  liveWork.observe({
    method: 'item/started',
    params: { threadId: sid, turnId: 't2', item: { id: 'w-bg2', status: 'inProgress', workflowRun: { id: 'r-bg2', source: 'model', status: 'running', background: true } } },
  });
  // Stale turn/completed for t1 clears active? Wait: active is cleared by any turn/completed, so verify foreground entry keyed to t2 survives mismatched turn id.
  liveWork.observe({ method: 'turn/completed', params: { threadId: sid, turn: { id: 't-stale', status: 'completed' } } });
  assert.deepEqual([...liveWork.sessions()], [sid]);
  // Complete t2 -> clears w-fg2, keeps w-bg2.
  liveWork.observe({ method: 'turn/completed', params: { threadId: sid, turn: { id: 't2', status: 'completed' } } });
  assert.deepEqual([...liveWork.sessions()], [sid], 'background workflow w-bg2 survives turn/completed');
  // Finishing w-bg2 finally makes session idle (proving w-fg2 was already cleared on t2 turn/completed).
  liveWork.observe({
    method: 'item/completed',
    params: { threadId: sid, turnId: 't2', item: { id: 'w-bg2', status: 'completed', workflowRun: { id: 'r-bg2', source: 'model', status: 'completed', background: true } } },
  });
  assert.deepEqual([...liveWork.sessions()], []);

  // codeDesktop/thread/updated also records sub-agent parent mapping for liveWork owner resolution.
  liveWork.observe({ method: 'codeDesktop/thread/updated', params: { thread: { id: 'child-upd', parentThreadId: sid } } });
  liveWork.observe({ method: 'turn/started', params: { threadId: 'child-upd', turn: { id: 'ct1' } } });
  assert.deepEqual([...liveWork.sessions()], [sid]);
  liveWork.observe({ method: 'turn/completed', params: { threadId: 'child-upd', turn: { id: 'ct1', status: 'completed' } } });
  assert.deepEqual([...liveWork.sessions()], []);
});
