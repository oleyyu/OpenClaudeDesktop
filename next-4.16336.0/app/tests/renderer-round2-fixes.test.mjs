import './support/official-dom-at-load.mjs';
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import { emptyState, reduce, isSessionRunning } from '../src/state.js';
import {
  backgroundTasks,
  createDismissedTasksStore,
  createBackgroundTerminalsSync,
  createTaskRowsStore,
  DISMISSED_TASKS_KEY,
  BACKGROUND_TERMINALS_KEY,
} from '../src/background-tasks-model.mjs';
import { agentConclusionStats } from '../src/agent-model.mjs';
import { currentSidebarSession } from '../src/sidebar-session-current-model.mjs';
import { sessionState } from '../src/sidebar-model.js';
import { sectionStatusRows } from '../src/sidebar-sections-layout.mjs';
import { coworkHomeState } from '../src/cowork-home-model.mjs';
import { partitionSessions } from '../src/session-engine-model.mjs';
import { modelWorkflowRuns, withModelWorkflowRows } from '../src/model-workflow-model.mjs';
import { emptyQueue, lockEntry, queueFromList } from '../src/queued-messages-model.mjs';

const appRoot = path.resolve(import.meta.dirname, '..');
const mainSrc = fs.readFileSync(path.join(appRoot, 'src/main.jsx'), 'utf8');

let server, SessionRail, NavHost, WorkflowUi;
before(async () => {
  server = await createServer({
    configFile: false,
    root: appRoot,
    plugins: [react()],
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    appType: 'custom',
    logLevel: 'error',
  });
  (await server.ssrLoadModule('/electron/i18n/index.mjs')).setLocale?.('en-US');
  SessionRail = await server.ssrLoadModule('/src/source-session-rail.jsx');
  NavHost = await server.ssrLoadModule('/src/frame-sidebar-nav-host.jsx');
  WorkflowUi = await server.ssrLoadModule('/src/source-workflow.jsx');
});
after(() => server?.close());

function createMockBus() {
  const backing = new Map();
  const targets = [];
  const makeWindow = () => {
    const target = new EventTarget();
    const storage = {
      getItem: (key) => (backing.has(key) ? backing.get(key) : null),
      setItem: (key, value) => {
        const str = String(value);
        backing.set(key, str);
        // Browser storage event fires on OTHER windows sharing the same storage.
        for (const other of targets) {
          if (other === target) continue;
          const ev = new Event('storage');
          ev.key = key;
          ev.newValue = str;
          other.dispatchEvent(ev);
        }
      },
      removeItem: (key) => { backing.delete(key); },
    };
    targets.push(target);
    return { storage, target };
  };
  return { makeWindow, backing };
}

// ============================================================================
// RAIL-01: state.js startThread() preserves and merges thread.codeDesktop
// ============================================================================
test('RAIL-01: reduce() preserves thread.codeDesktop across thread/started, backgroundSnapshot and hydrate', async () => {
  const spawnThread = {
    id: 'ag-child-1',
    parentThreadId: 'ag-parent',
    source: { subAgent: { thread_spawn: { parent_thread_id: 'ag-parent', agent_nickname: 'researcher' } } },
    status: { type: 'active' },
    codeDesktop: {
      stoppable: true,
      agentStats: {
        startedAtMs: 10_000,
        completedAtMs: 15_500,
        durationMs: 5_500,
        tokens: { totalTokens: 2400 },
        toolUses: 6,
        model: 'gemini-2.5-pro',
      },
    },
  };
  const nonStoppableChild = {
    id: 'ag-child-2',
    parentThreadId: 'ag-parent',
    source: { subAgent: { thread_spawn: { parent_thread_id: 'ag-parent', agent_nickname: 'readonly' } } },
    status: { type: 'active' },
    codeDesktop: { stoppable: false },
  };

  // 1) Via thread/started
  let s = reduce(emptyState, { event: { method: 'thread/started', params: { thread: spawnThread } } });
  assert.deepEqual(s.threads['ag-child-1'].codeDesktop, spawnThread.codeDesktop);

  // Subsequent partial thread update without codeDesktop must NOT wipe existing codeDesktop.
  s = reduce(s, {
    type: 'hydrate',
    id: 'ag-child-1',
    thread: { id: 'ag-child-1', parentThreadId: 'ag-parent', source: spawnThread.source, turns: [] },
  });
  assert.equal(s.threads['ag-child-1'].codeDesktop.stoppable, true);
  assert.equal(s.threads['ag-child-1'].codeDesktop.agentStats.toolUses, 6);

  // Partial agentStats merge retains earlier fields while updating new ones.
  s = reduce(s, {
    event: {
      method: 'thread/started',
      params: {
        thread: {
          id: 'ag-child-1',
          parentThreadId: 'ag-parent',
          source: spawnThread.source,
          codeDesktop: { agentStats: { completedAtMs: 16_000, durationMs: 6_000 } },
        },
      },
    },
  });
  assert.equal(s.threads['ag-child-1'].codeDesktop.stoppable, true);
  assert.equal(s.threads['ag-child-1'].codeDesktop.agentStats.startedAtMs, 10_000);
  assert.equal(s.threads['ag-child-1'].codeDesktop.agentStats.completedAtMs, 16_000);
  assert.equal(s.threads['ag-child-1'].codeDesktop.agentStats.tokens.totalTokens, 2400);

  // 2) Via backgroundSnapshot.children (without live turnId)
  let bgState = { ...emptyState, approvalConnectionId: 'conn-1' };
  bgState = reduce(bgState, {
    type: 'backgroundSnapshot',
    id: 'ag-parent',
    connectionId: 'conn-1',
    at: 20_000,
    snapshot: { terminals: [], children: [spawnThread, nonStoppableChild] },
  });
  const tasks = backgroundTasks(bgState, 'ag-parent');
  const t1 = tasks.find((t) => t.threadId === 'ag-child-1');
  const t2 = tasks.find((t) => t.threadId === 'ag-child-2');
  assert.ok(t1, 'stoppable child discovered via backgroundSnapshot');
  assert.equal(t1.stoppable, true);
  assert.equal(t1.turnId, undefined);
  assert.equal(t1.startedAt, 10_000);
  assert.equal(t1.completedAt, 15_500);
  assert.equal(t1.durationMs, 5_500);
  assert.equal(t1.tokens, 2400);
  assert.equal(t1.toolUses, 6);
  assert.equal(t1.model, 'gemini-2.5-pro');
  assert.equal(t2.stoppable, false, 'explicit stoppable: false is preserved');

  // 3) agentConclusionStats reads preserved codeDesktop.agentStats after hydrate
  const hydratedCompleted = {
    ...bgState,
    items: { ...bgState.items, 'ag-child-1': [] },
  };
  assert.deepEqual(
    agentConclusionStats(hydratedCompleted, { id: 'ag-child-1', status: 'completed', toolCallCount: 6 }),
    { toolUses: 6, tokens: 2400, durationMs: 5_500 },
  );

  // 4) railSectionStops().stopTask allows stoppable: true without turnId and rejects stoppable: false
  const stopped = [];
  const stops = SessionRail.railSectionStops({
    call: async () => ({}),
    sessionId: 'ag-parent',
    tasks: () => tasks,
    stopTask: async (task) => { stopped.push(task); },
  });
  await stops.stopTask(t1.id);
  assert.equal(stopped.length, 1);
  assert.equal(stopped[0].threadId, 'ag-child-1');
  await assert.rejects(() => stops.stopTask(t2.id), /not stoppable/);
});

// ============================================================================
// RAIL-02: Sidebar running-state derivation respects threadStatus, explicit idle, disconnect
// ============================================================================
test('RAIL-02: all five sidebar views respect threadStatus, explicit state.active===null and disconnect', () => {
  const staleActiveSession = {
    id: 's1',
    cwd: '/repo',
    name: 'Session 1',
    status: { type: 'active' },
    liveStatus: 'running',
    updatedAt: 1700000100,
  };
  const coworkMeta = { s1: { surface: 'cowork' } };

  // 1) Explicit idle (state.active.s1 === null) + threadStatus idle overrides stale session.status === 'active'
  const idleState = { active: { s1: null }, threadStatus: { s1: { type: 'idle' } }, approvals: [] };
  assert.equal(isSessionRunning(staleActiveSession, idleState), false);
  assert.equal(NavHost.officialSessionLive(staleActiveSession, idleState).running, false);
  assert.equal(currentSidebarSession(staleActiveSession, idleState).displayState, 'idle');
  assert.equal(sessionState(staleActiveSession, idleState), 'done');
  assert.equal(sectionStatusRows([staleActiveSession], { state: idleState }).respondingIds.has('s1'), false);
  assert.equal(coworkHomeState([staleActiveSession], coworkMeta, idleState).rows[0].isRunning, false);

  // 2) Explicit state.active.s1 === null alone (before threadStatus arrives) overrides stale session.status
  const nullActiveOnly = { active: { s1: null }, threadStatus: {}, approvals: [] };
  assert.equal(isSessionRunning(staleActiveSession, nullActiveOnly), false);
  assert.equal(NavHost.officialSessionLive(staleActiveSession, nullActiveOnly).running, false);
  assert.equal(sessionState(staleActiveSession, nullActiveOnly), 'done');
  assert.equal(sectionStatusRows([staleActiveSession], { state: nullActiveOnly }).respondingIds.has('s1'), false);
  assert.equal(coworkHomeState([staleActiveSession], coworkMeta, nullActiveOnly).rows[0].isRunning, false);

  // 3) Disconnected ({ connected: false } or reduced connection:false) never reports running
  const afterDisconnect = reduce(
    { ...emptyState, active: { s1: 'turn-1' }, threadStatus: { s1: { type: 'active' } } },
    { event: { kind: 'connection', connected: false } },
  );
  assert.equal(afterDisconnect.connected, false);
  assert.deepEqual(afterDisconnect.threadStatus, {});
  assert.equal(isSessionRunning(staleActiveSession, afterDisconnect), false);
  assert.equal(NavHost.officialSessionLive(staleActiveSession, {}, { connected: false }).running, false);
  assert.equal(NavHost.officialSessionLive(staleActiveSession, afterDisconnect).running, false);
  assert.equal(currentSidebarSession(staleActiveSession, afterDisconnect).displayState, 'idle');
  assert.equal(sessionState(staleActiveSession, afterDisconnect), 'done');
  assert.equal(sectionStatusRows([staleActiveSession], { state: afterDisconnect }).respondingIds.has('s1'), false);
  assert.equal(coworkHomeState([staleActiveSession], coworkMeta, afterDisconnect).rows[0].isRunning, false);

  // 4) Reconnect restores connected: true
  const reconnected = reduce(afterDisconnect, { event: { kind: 'connection', connected: true } });
  assert.equal(reconnected.connected, true);

  // 5) turn/completed settles lingering threadStatus.active -> idle so running clears immediately
  let live = reduce(emptyState, { event: { method: 'thread/status/changed', params: { threadId: 's1', status: { type: 'active' } } } });
  live = reduce(live, { event: { method: 'turn/started', params: { threadId: 's1', turn: { id: 't1' } } } });
  assert.equal(isSessionRunning(staleActiveSession, live), true);
  live = reduce(live, { event: { method: 'turn/completed', params: { threadId: 's1', turn: { id: 't1', status: 'completed' } } } });
  assert.equal(live.active.s1, null);
  assert.equal(live.threadStatus.s1.type, 'idle');
  assert.equal(isSessionRunning(staleActiveSession, live), false);

  // 6) partitionSessions resets archived row status to notLoaded
  const partitioned = partitionSessions({
    ids: [],
    results: [],
    metadata: { a1: { id: 'a1', cliVersion: '0.155.1', status: { type: 'active' } } },
    archivedIds: ['a1'],
    engine: 'codex',
  });
  assert.deepEqual(partitioned.archived[0].status, { type: 'notLoaded' });
  assert.equal(partitioned.archived[0].archived, true);

  // 7) main.jsx clears stale active session statuses on disconnect, syncs thread/status/changed, and refreshes loadSessions on reconnect
  assert.match(mainSrc, /row\.status\?\.type === "active" \? \{ \.\.\.row, status: \{ type: "notLoaded" \} \} : row/);
  assert.match(mainSrc, /if \(e\.method === "thread\/status\/changed" && typeof e\.params\?\.threadId === "string" && e\.params\.status\)/);
  assert.match(mainSrc, /if \(fresh\.config\) void loadSessions\(fresh\)\.catch\(\(\) => \{\}\);/);
  assert.match(mainSrc, /const seq = \+\+sessionsLoadSeq\.current;/);
});

// ============================================================================
// RAIL-04: Workflow disconnect convergence & shared stopping store
// ============================================================================
test('RAIL-04: transcript cards and Tasks/Rail converge on disconnect (including background runs) and share stopping state', () => {
  const fg = {
    id: 'wf-fg',
    type: 'dynamicToolCall',
    tool: 'run_workflow',
    status: 'inProgress',
    turnId: 't1',
    workflowRun: { id: 'run-fg', source: 'model', status: 'running', startedAt: 1000 },
  };
  const bg = {
    id: 'wf-bg',
    type: 'dynamicToolCall',
    tool: 'run_workflow',
    status: 'completed',
    turnId: 't1',
    workflowRun: { id: 'run-bg', source: 'model', status: 'running', startedAt: 1000, background: true },
  };

  // While connected: foreground & background are running (background survives root turn completion).
  assert.equal(modelWorkflowRuns([fg, bg], 'P', { connected: true })[0].status, 'running');
  assert.equal(modelWorkflowRuns([fg, bg], 'P', { connected: true })[1].status, 'running');
  assert.equal(withModelWorkflowRows([fg, bg], { connected: true })[1].workflowRun.status, 'running');

  // After disconnect event: both foreground and background stop in BOTH modelWorkflowRuns and withModelWorkflowRows.
  const disconnected = reduce(
    { ...emptyState, active: { P: 't1' }, items: { P: [fg, bg] } },
    { event: { kind: 'connection', connected: false } },
  );
  const runs = modelWorkflowRuns(disconnected.items.P, 'P', { connected: false });
  const rows = withModelWorkflowRows(disconnected.items.P, { connected: false });
  assert.deepEqual(runs.map((r) => r.status), ['stopped', 'stopped']);
  assert.deepEqual(rows.map((r) => r.workflowRun.status), ['stopped', 'stopped']);

  // main.jsx passes { connected: !!boot?.connected } to withModelWorkflowRows.
  assert.match(mainSrc, /withModelWorkflowRows\(toolRuns\.items, \{ connected: !!boot\?\.connected \}\)/);

  // SourceWorkflowTask reads shared taskRowsStore stopping state (synced with Session Rail).
  const rowsStore = createTaskRowsStore();
  const taskId = 'workflow:item:wf-bg';
  const task = {
    id: taskId,
    kind: 'workflow',
    run: {
      id: 'run-bg',
      runId: 'run-bg',
      itemId: 'wf-bg',
      source: 'model',
      status: 'running',
      name: 'audit',
      description: 'Audit',
      startedAt: Date.now() - 5000,
      workflowProgress: [],
    },
  };
  const idleHtml = renderToStaticMarkup(
    React.createElement(WorkflowUi.SourceWorkflowTask, { task, sessionId: 's-wf', onStop: async () => {}, rowsStore }),
  );
  assert.doesNotMatch(idleHtml, /disabled=""[^>]*aria-label="[^"]*Stop/i);

  // Simulate Session Rail clicking Stop via the shared store.
  rowsStore.markStopping('s-wf', 'task', taskId);
  const stoppingHtml = renderToStaticMarkup(
    React.createElement(WorkflowUi.SourceWorkflowTask, { task, sessionId: 's-wf', onStop: async () => {}, rowsStore }),
  );
  assert.match(stoppingHtml, /Stopping|disabled/, 'Tasks pane reflects stopping state marked by Session Rail');
});

// ============================================================================
// RAIL-05: Cross-window Tasks synchronization (Stopped vs Completed, Clear, Popout history)
// ============================================================================
test('RAIL-05: cross-window storage sync aligns Stopped status, Clear finished tasks, and post-finish popout history', () => {
  const bus = createMockBus();
  const winA = bus.makeWindow();
  const winB = bus.makeWindow();

  // 1) Clear finished tasks syncs across windows via storage event
  const dismissedA = createDismissedTasksStore(winA.storage, winA.target);
  const dismissedB = createDismissedTasksStore(winB.storage, winB.target);
  let bNotified = 0;
  dismissedB.subscribe(() => { bNotified++; });
  dismissedA.setFinished('s1', ['bash:cmd-1', 'agent:c1']);
  assert.equal(dismissedA.clear('s1'), true);
  assert.equal(bNotified, 1, 'window B notified when window A clears finished tasks');
  assert.deepEqual(dismissedB.dismissed('s1'), ['bash:cmd-1', 'agent:c1']);
  assert.ok(bus.backing.has(DISMISSED_TASKS_KEY));

  // 2) Stopped vs Completed convergence across main window and popout window
  const syncA = createBackgroundTerminalsSync(winA.storage, winA.target);
  const syncB = createBackgroundTerminalsSync(winB.storage, winB.target);
  const term = { itemId: 'cmd-1', processId: 'pid-1', command: 'npm run watch', cwd: '/repo' };

  let stateA = { ...emptyState, approvalConnectionId: 'conn-9' };
  let stateB = { ...emptyState, approvalConnectionId: 'conn-9' };
  stateA = reduce(stateA, { type: 'backgroundSnapshot', id: 's1', connectionId: 'conn-9', at: 1000, snapshot: { terminals: [term], children: [] } });
  stateB = reduce(stateB, { type: 'backgroundSnapshot', id: 's1', connectionId: 'conn-9', at: 1000, snapshot: { terminals: [term], children: [] } });
  syncA.write('conn-9', 's1', stateA.background.s1.knownTerminals);

  const offB = syncB.subscribe((payload) => {
    if (payload.connectionId === 'conn-9' && payload.sessions?.s1) {
      stateB = reduce(stateB, { type: 'backgroundSync', id: 's1', connectionId: 'conn-9', knownTerminals: payload.sessions.s1 });
    }
  });

  // Window B polls empty list first (would previously mark as 'completed'), then Window A marks stopped.
  stateB = reduce(stateB, { type: 'backgroundSnapshot', id: 's1', connectionId: 'conn-9', at: 3000, snapshot: { terminals: [], children: [] } });
  assert.equal(backgroundTasks(stateB, 's1')[0].status, 'completed');

  stateA = reduce(stateA, { type: 'backgroundStopped', id: 's1', connectionId: 'conn-9', itemId: 'cmd-1', processId: 'pid-1', at: 2500 });
  syncA.markStopped('conn-9', 's1', { itemId: 'cmd-1', processId: 'pid-1', at: 2500 });
  stateA = reduce(stateA, { type: 'backgroundSnapshot', id: 's1', connectionId: 'conn-9', at: 3000, snapshot: { terminals: [], children: [] } });
  syncA.write('conn-9', 's1', stateA.background.s1.knownTerminals);

  assert.equal(backgroundTasks(stateA, 's1')[0].status, 'stopped');
  assert.equal(backgroundTasks(stateB, 's1')[0].status, 'stopped', 'window B converges to stopped via cross-window sync');
  assert.ok(bus.backing.has(BACKGROUND_TERMINALS_KEY));

  // 3) Popout opened AFTER background command already finished inherits finished command from storage
  const winC = bus.makeWindow();
  const syncC = createBackgroundTerminalsSync(winC.storage, winC.target);
  let stateC = { ...emptyState, approvalConnectionId: 'conn-9' };
  const inherited = syncC.read('conn-9', 's1');
  assert.ok(inherited?.['cmd-1'], 'late popout window reads finished terminal summary for same connectionId');
  stateC = reduce(stateC, { type: 'backgroundSync', id: 's1', connectionId: 'conn-9', knownTerminals: inherited });
  stateC = reduce(stateC, { type: 'backgroundSnapshot', id: 's1', connectionId: 'conn-9', at: 4000, snapshot: { terminals: [], children: [] } });
  const tasksC = backgroundTasks(stateC, 's1');
  assert.equal(tasksC.length, 1);
  assert.equal(tasksC[0].status, 'stopped');
  assert.equal(tasksC[0].command, 'npm run watch');

  // Different connectionId must NOT inherit stale terminals from an older connection.
  assert.equal(syncC.read('conn-10', 's1'), null);

  offB();
  dismissedA.dispose();
  dismissedB.dispose();
  syncA.dispose();
  syncB.dispose();
  syncC.dispose();
});

// ============================================================================
// AUDIT-03: Disconnect clears queue & pendingSteers; reconnect and delete failures reload queue
// ============================================================================
test('AUDIT-03: main.jsx clears queue/pendingSteers on disconnect, reloads on reconnect, and reloads after delete failure', () => {
  // Disconnect branch clears queue & pendingSteers
  assert.match(mainSrc, /if \(!e\.connected\) \{[\s\S]*?setQueue\(emptyQueue\(currentRef\.current\)\);[\s\S]*?setPendingSteers\(\{\}\);/);
  // Reconnect branch reloads queue for active session
  assert.match(mainSrc, /else if \(e\.connected && !coreSwitchReload\.current\) \{[\s\S]*?if \(currentRef\.current\) loadQueue\(currentRef\.current\);/);
  // Both queueCancel and queueEdit reload server queue on catch
  const cancelMatch = mainSrc.match(/async function queueCancel\(id\)[\s\S]*?\n  \}\n  async function queueEdit/);
  assert.ok(cancelMatch, 'queueCancel located');
  assert.match(cancelMatch[0], /catch \(reason\) \{[\s\S]*?unlockEntry\(current, id\)[\s\S]*?loadQueue\(threadId\);/);

  const editMatch = mainSrc.match(/async function queueEdit\(id\)[\s\S]*?\n  \}\n  \/\/ Send now/);
  assert.ok(editMatch, 'queueEdit located');
  assert.match(editMatch[0], /catch \(reason\) \{[\s\S]*?unlockEntry\(current, id\)[\s\S]*?loadQueue\(threadId\);/);

  // Reconciling with an empty server list clears ghost entries and locks
  let q = queueFromList({ data: [{ id: 'q1', input: [{ type: 'text', text: 'follow up' }] }] }, 's1');
  q = lockEntry(q, 'q1');
  assert.equal(q.entries.length, 1);
  assert.deepEqual(q.lockedIds, ['q1']);
  const reconciled = queueFromList({ data: [] }, 's1', q);
  assert.deepEqual(reconciled.entries, []);
  assert.deepEqual(reconciled.lockedIds, []);
  assert.deepEqual(emptyQueue('s1').entries, []);
});

// ============================================================================
// RAIL-07: WINDOW_KINDS.PANE must never mark session read or auto-ack errors
// ============================================================================
test('RAIL-07: PANE_WINDOW guards prevent clearing unread or auto-acking errors in main.jsx', () => {
  assert.match(
    mainSrc,
    /const viewedErrorUnacked = !PANE_WINDOW && !!viewedSession && !state\.active\[current\] && unackedError\(/,
    'viewedErrorUnacked must exclude PANE_WINDOW',
  );
  assert.match(
    mainSrc,
    /if \(id && !PANE_WINDOW && sessionMetadataRef\.current\[id\]\?\.unread\) updateSessionMetadata\(id, \{ unread: false \}\)\.catch\(actionFailed\("mark-read"\)\);/,
    'openSession must not clear unread when running inside PANE_WINDOW',
  );
});
