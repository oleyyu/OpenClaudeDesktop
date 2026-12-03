import './support/official-dom-at-load.mjs';
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React, { act } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createRoot } from 'react-dom/client';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';

import {
  emptyState,
  reduce,
  isSessionRunning,
  isItemStreaming,
  hasPendingApproval,
  hasLiveWork,
} from '../src/state.js';
import { agentView, observeAgentEvent, agentConclusionStats } from '../src/agent-model.mjs';
import {
  backgroundTasks,
  taskSections,
  createDismissedTasksStore,
  createBackgroundTerminalsSync,
  createTaskRowsStore,
} from '../src/background-tasks-model.mjs';
import {
  modelWorkflowRuns,
  resolveModelWorkflowRun,
  workflowTask,
} from '../src/model-workflow-model.mjs';
import { workflowPhases } from '../src/workflow-progress-model.mjs';
import { codeTurnTail } from '../src/turn-plan-model.mjs';
import { backgroundTaskEventsByTurn } from '../src/task-event-model.mjs';
import { connectionInterrupted } from '../src/item-observation.mjs';
import { createPreviewDom, reactProps } from './fixtures/preview-r3b-dom.mjs';

const appRoot = path.resolve(import.meta.dirname, '..');
const mainSrc = fs.readFileSync(path.join(appRoot, 'src/main.jsx'), 'utf8');
const h = React.createElement;
const ev = (method, params) => ({ event: { kind: 'notification', method, params } });

let server, SectionsV4, Adapters, Rail, AgentUi, WorkflowUi, ToastUi, RailSectionsStore;
before(async () => {
  server = await createServer({
    configFile: false,
    root: appRoot,
    plugins: [react()],
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    appType: 'custom',
    logLevel: 'error',
  });
  (await server.ssrLoadModule('/electron/i18n/index.mjs')).setLocale('en-US');
  SectionsV4 = await server.ssrLoadModule('/src/generated/session-rail-sections-v4/index.mjs');
  Adapters = await server.ssrLoadModule('/src/source-session-rail-sections-adapters.jsx');
  Rail = await server.ssrLoadModule('/src/source-session-rail.jsx');
  AgentUi = await server.ssrLoadModule('/src/source-agent.jsx');
  WorkflowUi = await server.ssrLoadModule('/src/source-workflow.jsx');
  ToastUi = await server.ssrLoadModule('/src/source-toast.jsx');
  RailSectionsStore = await server.ssrLoadModule('/src/generated/session-rail-kit-v4/index.mjs');
});
after(() => server?.close());

const DOM_GLOBALS = [
  'localStorage', 'window', 'document', 'ResizeObserver', 'MutationObserver',
  'requestAnimationFrame', 'cancelAnimationFrame', 'getComputedStyle', 'CSS',
  'HTMLElement', 'Element', 'Node',
];

async function withMountedDom(body) {
  const dom = createPreviewDom();
  const origStyle = dom.window.getComputedStyle;
  dom.window.getComputedStyle = (node) => ({
    ...origStyle(node),
    animationName: 'none',
    animationDuration: '0s',
    transitionDuration: '0s',
  });
  Object.assign(dom.window, {
    setTimeout, clearTimeout, setInterval, clearInterval,
    navigator: { userAgent: 'node' },
  });
  const saved = DOM_GLOBALS.map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)]);
  const values = {
    localStorage: dom.window.localStorage,
    window: dom.window,
    document: dom.document,
    ResizeObserver: dom.window.ResizeObserver,
    MutationObserver: dom.window.MutationObserver,
    requestAnimationFrame: dom.window.requestAnimationFrame,
    cancelAnimationFrame: dom.window.cancelAnimationFrame,
    getComputedStyle: dom.window.getComputedStyle,
    CSS: { escape: (v) => String(v) },
    HTMLElement: dom.Element,
    Element: dom.Element,
    Node: dom.Element,
  };
  const prevAct = globalThis.IS_REACT_ACT_ENVIRONMENT;
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  for (const name of DOM_GLOBALS) {
    Object.defineProperty(globalThis, name, { value: values[name], configurable: true, writable: true });
  }
  const container = dom.document.body.appendChild(dom.document.createElement('div'));
  const root = createRoot(container);
  try {
    return await body({ container, dom, show: (node) => act(async () => root.render(node)) });
  } finally {
    await act(async () => root.unmount());
    for (const [name, desc] of saved) {
      if (desc) Object.defineProperty(globalThis, name, desc);
      else delete globalThis[name];
    }
    globalThis.IS_REACT_ACT_ENVIRONMENT = prevAct;
  }
}

const settle = () => act(async () => {
  for (let i = 0; i < 4; i++) await new Promise((r) => setImmediate(r));
});
const press = (node) => act(async () => {
  reactProps(node).onClick?.({
    preventDefault() {},
    stopPropagation() {},
    currentTarget: node,
    target: node,
    button: 0,
    detail: 1,
    nativeEvent: { detail: 1 },
    defaultPrevented: false,
  });
});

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
        for (const other of targets) {
          if (other === target) continue;
          const e = new Event('storage');
          e.key = key;
          e.newValue = str;
          other.dispatchEvent(e);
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
// REN-R3-01: disconnect/reconnect must NOT resurrect unknown sub-agents to running
// ============================================================================
test('REN-R3-01: disconnect settles active thread status and agentView never falls back from unknown to running', () => {
  const spawn = {
    id: 'sp-1',
    type: 'collabAgentToolCall',
    senderThreadId: 'P',
    tool: 'spawnAgent',
    status: 'completed',
    receiverThreadIds: ['C-run'],
    agentsStates: { 'C-run': { status: 'running' } },
  };
  let s = reduce(emptyState, ev('thread/started', {
    thread: {
      id: 'C-run',
      parentThreadId: 'P',
      source: { subAgent: { thread_spawn: { parent_thread_id: 'P', agent_nickname: 'runner' } } },
      status: { type: 'active' },
    },
  }));
  s = reduce(s, ev('thread/started', {
    thread: {
      id: 'C-only',
      parentThreadId: 'P',
      source: { subAgent: { thread_spawn: { parent_thread_id: 'P', agent_nickname: 'only-thread' } } },
      status: { type: 'active' },
    },
  }));
  s = reduce(s, ev('item/completed', { threadId: 'P', turnId: 'tp', item: spawn }));
  s = reduce(s, ev('turn/started', { threadId: 'C-run', turn: { id: 'tc1' } }));
  assert.equal(agentView(s, spawn, 'C-run').status, 'running');
  assert.equal(agentView(s, {}, 'C-only').status, 'running');

  // Disconnect
  s = reduce(s, { event: { kind: 'connection', connected: false } });
  assert.equal(s.agentLifecycle['C-run'].status, 'unknown');
  assert.notEqual(s.threads['C-run'].status?.type, 'active');
  assert.notEqual(s.threads['C-only'].status?.type, 'active');
  assert.equal(agentView(s, spawn, 'C-run').status, 'unknown');
  assert.equal(agentView(s, {}, 'C-only').status, 'unknown');

  // Reconnect without new turn events: must NOT resurrect to 'running'
  s = reduce(s, { event: { kind: 'connection', connected: true } });
  assert.equal(agentView(s, spawn, 'C-run').status, 'unknown');
  assert.equal(agentView(s, {}, 'C-only').status, 'unknown');
  const tasks = backgroundTasks(s, 'P', { connected: true });
  for (const task of tasks) {
    assert.notEqual(task.status, 'running', `${task.id} must not resurrect to running after reconnect`);
  }
  assert.equal(Rail.railSectionTasks(tasks).length, 0);

  // Terminal parent state still takes effect even if observed lifecycle is 'unknown'
  const settledSpawn = { ...spawn, agentsStates: { 'C-run': { status: 'completed', message: 'done' } } };
  assert.equal(agentView({ ...emptyState, agentLifecycle: { 'C-run': { status: 'unknown' } }, items: { P: [settledSpawn] } }, settledSpawn, 'C-run').status, 'completed');
});

// ============================================================================
// REN-R3-02: Session Rail stopping last task/server releases taskRowsStore.stopping
// ============================================================================
test('REN-R3-02: stopping the last task or server in Session Rail releases stopping state and allows re-stopping', async () => {
  const now = Date.now();
  const sessionRef = { id: 's1', type: 'local' };

  // 1) Last running task in SessionRailBackgroundTasks
  const rowsStore = createTaskRowsStore();
  const dismissedStore = createDismissedTasksStore(null);
  let taskStopCalls = 0;
  const makeTaskHost = (tasks, extra = {}) => ({
    meta: { workingDir: '/w/app', originCwd: '/w/app', loops: [], tags: [], isArchived: false, createdAt: now - 10000 },
    servers: [],
    tasks,
    sidePanes: { hasSidePanes: true, previewViews: true, previewServerId: undefined, openSidePanes: [], requestServerLogs() {}, setSidePane() {}, setPendingRemotePreviewOpen() {} },
    openTasksPane() {},
    stopTask: () => { taskStopCalls++; return Promise.resolve(); },
    stopServer: () => Promise.resolve(),
    stopLoop: () => Promise.resolve(),
    rowsStore,
    dismissedStore,
    ...extra,
  });

  await withMountedDom(async ({ container, show }) => {
    const view = (host) => show(h(Adapters.SessionRailSectionsHostContext.Provider, { value: host },
      h(SectionsV4.SessionRailBackgroundTasks, { sessionRef, readOnly: false })));

    await view(makeTaskHost([{ taskId: 'agent:c1', status: 'running', description: 'solo agent', taskType: 'local_agent', startedAt: now - 5000 }]));
    const stopBtn1 = container.querySelectorAll('button').find((b) => b.getAttribute('aria-label') === 'Stop this task');
    assert.ok(stopBtn1);
    await press(stopBtn1);
    await settle();
    assert.equal(taskStopCalls, 1);
    assert.equal(rowsStore.stopping('s1', 'task').has('agent:c1'), true);

    // Task transitions to stopped (unmounting GN because 0 running rows remain)
    await view(makeTaskHost([{ taskId: 'agent:c1', status: 'stopped', description: 'solo agent', taskType: 'local_agent', startedAt: now - 5000, completedAt: now }]));
    await settle();
    assert.equal(rowsStore.stopping('s1', 'task').has('agent:c1'), false, 'stopping must be released even when GN unmounts');

    // Same agent resumes running: must NOT show Stopping… and second Stop click works
    await view(makeTaskHost([{ taskId: 'agent:c1', status: 'running', description: 'solo agent', taskType: 'local_agent', startedAt: now }]));
    await settle();
    assert.doesNotMatch(container.textContent, /Stopping…/);
    const stopBtn2 = container.querySelectorAll('button').find((b) => b.getAttribute('aria-label') === 'Stop this task');
    assert.ok(stopBtn2);
    await press(stopBtn2);
    await settle();
    assert.equal(taskStopCalls, 2, 'second stop must succeed after resume');

    // monitorsLoaded: false must NOT prematurely release monitor:* stopping id
    rowsStore.markStopping('s1', 'task', 'monitor:m1');
    await view(makeTaskHost([], { monitorsLoaded: false }));
    await settle();
    assert.equal(rowsStore.stopping('s1', 'task').has('monitor:m1'), true, 'unloaded monitor feed keeps pending stop');
    await view(makeTaskHost([], { monitorsLoaded: true }));
    await settle();
    assert.equal(rowsStore.stopping('s1', 'task').has('monitor:m1'), false, 'loaded empty monitor feed releases stop');
  });

  // 2) Last running server in SessionRailServers
  const serverRowsStore = createTaskRowsStore();
  let serverStopCalls = 0;
  const makeServerHost = (servers) => ({
    meta: { workingDir: '/w/app', originCwd: '/w/app', loops: [], tags: [], isArchived: false, createdAt: now - 10000 },
    servers,
    tasks: [],
    sidePanes: { hasSidePanes: true, previewViews: true, previewServerId: undefined, openSidePanes: [], requestServerLogs() {}, setSidePane() {}, setPendingRemotePreviewOpen() {} },
    openTasksPane() {},
    stopTask: () => Promise.resolve(),
    stopServer: () => { serverStopCalls++; return Promise.resolve(); },
    stopLoop: () => Promise.resolve(),
    rowsStore: serverRowsStore,
    dismissedStore: createDismissedTasksStore(null),
  });
  const webServer = { serverId: 'preview:web', name: 'web', port: 5173, status: 'running', cwd: '/w/app', startedAt: new Date(now - 2000).toISOString() };

  await withMountedDom(async ({ container, show }) => {
    const view = (host) => show(h(Adapters.SessionRailSectionsHostContext.Provider, { value: host },
      h(SectionsV4.SessionRailServers, { sessionRef, readOnly: false })));

    await view(makeServerHost([webServer]));
    const stopBtn1 = container.querySelectorAll('button').find((b) => b.getAttribute('aria-label') === 'Stop this server');
    assert.ok(stopBtn1);
    await press(stopBtn1);
    await settle();
    assert.equal(serverStopCalls, 1);
    assert.equal(serverRowsStore.stopping('s1', 'server').has('preview:web'), true);

    // Server stops and leaves list (unmounting sP because C.length === 0)
    await view(makeServerHost([]));
    await settle();
    assert.equal(serverRowsStore.stopping('s1', 'server').has('preview:web'), false, 'server stopping must release even when sP unmounts');

    // Server restarts: must NOT be stuck in Stopping… and second Stop works
    await view(makeServerHost([{ ...webServer, startedAt: new Date(now).toISOString() }]));
    await settle();
    assert.doesNotMatch(container.textContent, /Stopping…/);
    const stopBtn2 = container.querySelectorAll('button').find((b) => b.getAttribute('aria-label') === 'Stop this server');
    assert.ok(stopBtn2);
    await press(stopBtn2);
    await settle();
    assert.equal(serverStopCalls, 2, 'second stopServer must fire after restart');
  });
});

// ============================================================================
// REN-R3-03: backgroundSnapshot preserves exiting stoppedAt, early backgroundStopped, sync.write liveIds
// ============================================================================
test('REN-R3-03: exiting poll retains stoppedAt, early backgroundStopped pre-creates record, sync.write honors liveIds', () => {
  const term1 = { itemId: 'cmd1', processId: 'p1', command: 'sleep 30', cwd: '/tmp' };

  // C4: backgroundSnapshot -> backgroundStopped -> exiting-transition poll -> gone => 'stopped'
  let s = { ...emptyState, approvalConnectionId: 'c1' };
  s = reduce(s, { type: 'backgroundSnapshot', id: 'P', connectionId: 'c1', at: 1000, snapshot: { terminals: [term1], children: [] } });
  s = reduce(s, { type: 'backgroundStopped', id: 'P', connectionId: 'c1', itemId: 'cmd1', processId: 'p1', at: 2000 });
  s = reduce(s, { type: 'backgroundSnapshot', id: 'P', connectionId: 'c1', at: 2500, snapshot: { terminals: [term1], children: [] } });
  assert.equal(s.background.P.knownTerminals.cmd1.stoppedAt, 2000, 'same processId keeps stoppedAt during exiting poll');
  s = reduce(s, { type: 'backgroundSnapshot', id: 'P', connectionId: 'c1', at: 3000, snapshot: { terminals: [], children: [] } });
  assert.equal(backgroundTasks(s, 'P')[0].status, 'stopped');

  // New process reusing itemId clears old stoppedAt and resets seenAt
  const term2 = { itemId: 'cmd1', processId: 'p2', command: 'sleep 60', cwd: '/tmp' };
  s = reduce(s, { type: 'backgroundSnapshot', id: 'P', connectionId: 'c1', at: 4000, snapshot: { terminals: [term2], children: [] } });
  assert.equal(s.background.P.knownTerminals.cmd1.stoppedAt, undefined);
  assert.equal(s.background.P.knownTerminals.cmd1.seenAt, 4000);

  // C1: backgroundStopped BEFORE first snapshot pre-creates record (for matching connectionId only)
  let early = { ...emptyState, approvalConnectionId: 'c1' };
  assert.equal(reduce(early, { type: 'backgroundStopped', id: 'P', connectionId: 'stale', itemId: 'cmd1', processId: 'p1', at: 1500 }), early);
  early = reduce(early, { type: 'backgroundStopped', id: 'P', connectionId: 'c1', itemId: 'cmd1', processId: 'p1', at: 1500 });
  assert.equal(early.background.P.knownTerminals.cmd1.stoppedAt, 1500);
  early = reduce(early, { type: 'backgroundSnapshot', id: 'P', connectionId: 'c1', at: 2000, snapshot: { terminals: [term1], children: [] } });
  assert.equal(early.background.P.knownTerminals.cmd1.stoppedAt, 1500);
  early = reduce(early, { type: 'backgroundSnapshot', id: 'P', connectionId: 'c1', at: 3000, snapshot: { terminals: [], children: [] } });
  assert.equal(backgroundTasks(early, 'P')[0].status, 'stopped');

  // C2: sync.write with liveIds clears stale storage goneAt & stoppedAt when process comes back online
  const bus = createMockBus();
  const win = bus.makeWindow();
  const sync = createBackgroundTerminalsSync(win.storage, win.target);
  sync.write('c1', 'P', { cmd1: { itemId: 'cmd1', processId: 'p1', seenAt: 1000, goneAt: 3000, stoppedAt: 2500 } });
  assert.equal(sync.read('c1', 'P').cmd1.goneAt, 3000);
  assert.equal(sync.read('c1', 'P').cmd1.stoppedAt, 2500);

  sync.write('c1', 'P', { cmd1: { itemId: 'cmd1', processId: 'p1', seenAt: 4000 } }, { liveIds: new Set(['cmd1']) });
  const after = sync.read('c1', 'P');
  assert.equal(after.cmd1.goneAt, undefined, 'live process clears stale goneAt in storage');
  assert.equal(after.cmd1.stoppedAt, undefined, 'restarted live process clears old gone run stoppedAt in storage');
  sync.dispose();
});

// ============================================================================
// REN-R3-04: hydrate races with threadStatus, agentLifecycle, and activeVersions
// ============================================================================
test('REN-R3-04: hydrate preserves live threadStatus, terminal agentLifecycle, and bumps activeVersions', () => {
  // P1: live turn/completed -> delayed old hydrate with thread.status.type='active'
  let s = reduce(emptyState, ev('turn/started', { threadId: 'T1', turn: { id: 't1' } }));
  s = reduce(s, ev('thread/status/changed', { threadId: 'T1', status: { type: 'active' } }));
  const baseline = { baselineItems: s.items.T1, baselineActive: s.active.T1, baselineActiveVersion: s.activeVersions.T1 };
  s = reduce(s, ev('turn/completed', { threadId: 'T1', turn: { id: 't1', status: 'completed' } }));
  assert.equal(isSessionRunning({ id: 'T1' }, s), false);
  s = reduce(s, { type: 'hydrate', id: 'T1', ...baseline, thread: { id: 'T1', status: { type: 'active' }, turns: [{ id: 't1', status: 'inProgress', items: [] }] } });
  assert.equal(s.active.T1, null);
  assert.equal(s.threadStatus.T1.type, 'idle');
  assert.equal(isSessionRunning({ id: 'T1' }, s), false);

  // P3a: child C1 completed -> parent hydrate with historical wait(agentsStates.C1='running')
  let p3a = reduce(emptyState, ev('turn/started', { threadId: 'C1', turn: { id: 'tc1' } }));
  p3a = reduce(p3a, ev('turn/completed', { threadId: 'C1', turn: { id: 'tc1', status: 'completed' } }));
  assert.equal(p3a.agentLifecycle.C1.status, 'completed');
  // Also direct observeAgentEvent for wait/sendInput running cannot overwrite terminal
  const afterWait = observeAgentEvent(p3a.agentLifecycle, { method: 'item/completed', params: { threadId: 'P', item: { id: 'w1', type: 'collabAgentToolCall', tool: 'wait', agentsStates: { C1: { status: 'running' } } } } }, {});
  assert.equal(afterWait.C1.status, 'completed');
  p3a = reduce(p3a, {
    type: 'hydrate',
    id: 'P',
    thread: { id: 'P', turns: [{ id: 'tp1', status: 'completed', items: [{ id: 'w1', type: 'collabAgentToolCall', tool: 'wait', agentsStates: { C1: { status: 'running' } } }] }] },
  });
  assert.equal(p3a.agentLifecycle.C1.status, 'completed');

  // P3b: child C1 failed on turn 2 -> parent re-hydrate with turn 1 spawnAgent(completed)
  let p3b = reduce(emptyState, ev('turn/started', { threadId: 'C1', turn: { id: 'tc2' } }));
  p3b = reduce(p3b, ev('turn/completed', { threadId: 'C1', turn: { id: 'tc2', status: 'failed' } }));
  assert.equal(p3b.agentLifecycle.C1.status, 'failed');
  p3b = reduce(p3b, {
    type: 'hydrate',
    id: 'P',
    thread: { id: 'P', turns: [{ id: 'tp1', status: 'completed', items: [{ id: 'sp1', type: 'collabAgentToolCall', tool: 'spawnAgent', agentsStates: { C1: { status: 'completed' } } }] }] },
  });
  assert.equal(p3b.agentLifecycle.C1.status, 'failed');

  // P6: concurrent hydrates with same baselineActiveVersion=0 landing out of order
  let p6 = emptyState;
  p6 = reduce(p6, {
    type: 'hydrate',
    id: 'T1',
    baselineActiveVersion: 0,
    thread: { id: 'T1', turns: [{ id: 'turn-1', status: 'inProgress', items: [] }] },
  });
  assert.equal(p6.active.T1, 'turn-1');
  assert.equal(p6.activeVersions.T1, 1);
  p6 = reduce(p6, {
    type: 'hydrate',
    id: 'T1',
    baselineActiveVersion: 0,
    thread: { id: 'T1', turns: [] },
  });
  assert.equal(p6.active.T1, 'turn-1', 'older concurrent hydrate must not clear active turn');
});

// ============================================================================
// REN-R3-05: mergeLiveItem preserves turnId, strips stale connectionInterrupted, keeps terminal status
// ============================================================================
test('REN-R3-05: mergeLiveItem keeps snapshot turnId, strips stale connectionInterrupted, and never regresses terminal state', () => {
  // P5a: delta without turnId before turn/started -> hydrate with turnId
  let s = reduce(emptyState, ev('item/agentMessage/delta', { threadId: 'T1', itemId: 'm1', delta: 'Hi' }));
  assert.equal(Object.hasOwn(s.items.T1[0], 'turnId'), false);
  s = reduce(s, {
    type: 'hydrate',
    id: 'T1',
    baselineItems: [],
    thread: { id: 'T1', turns: [{ id: 'turn-1', status: 'inProgress', items: [{ id: 'm1', type: 'agentMessage', text: 'Hi' }] }] },
  });
  assert.equal(s.items.T1[0].turnId, 'turn-1');
  assert.equal(isItemStreaming(s, 'T1', s.items.T1[0]), true);

  // P5b: disconnect -> reconnect -> capture baseline -> outputDelta -> hydrate completed
  let p5b = reduce(emptyState, ev('turn/started', { threadId: 'T1', turn: { id: 't1' } }));
  p5b = reduce(p5b, ev('item/started', { threadId: 'T1', turnId: 't1', item: { id: 'cmd1', type: 'commandExecution', processId: 'p1', command: 'echo ok', status: 'inProgress', aggregatedOutput: '' } }));
  p5b = reduce(p5b, { event: { kind: 'connection', connected: false } });
  assert.equal(p5b.items.T1[0][connectionInterrupted], true);
  p5b = reduce(p5b, { event: { kind: 'connection', connected: true } });
  const baselineItems = p5b.items.T1;
  p5b = reduce(p5b, ev('item/commandExecution/outputDelta', { threadId: 'T1', turnId: 't1', itemId: 'cmd1', delta: 'ok\n' }));
  assert.equal(p5b.items.T1[0][connectionInterrupted], undefined);
  p5b = reduce(p5b, {
    type: 'hydrate',
    id: 'T1',
    baselineItems,
    thread: { id: 'T1', turns: [{ id: 't1', status: 'completed', items: [{ id: 'cmd1', type: 'commandExecution', processId: 'p1', command: 'echo ok', status: 'completed', exitCode: 0, aggregatedOutput: 'ok\n' }] }] },
  });
  assert.equal(p5b.items.T1[0].status, 'completed');
  assert.equal(p5b.items.T1[0].exitCode, 0);
  assert.equal(p5b.items.T1[0][connectionInterrupted], undefined);

  // P5c: live item/started(inProgress) during hydrate returning completed snapshot
  let p5c = reduce(emptyState, ev('item/started', { threadId: 'T1', turnId: 't1', item: { id: 'cmd2', type: 'commandExecution', command: 'ls', status: 'inProgress' } }));
  p5c = reduce(p5c, {
    type: 'hydrate',
    id: 'T1',
    baselineItems: [],
    thread: { id: 'T1', turns: [{ id: 't1', status: 'completed', items: [{ id: 'cmd2', type: 'commandExecution', command: 'ls', status: 'completed', exitCode: 0 }] }] },
  });
  assert.equal(p5c.items.T1[0].status, 'completed');
  assert.equal(p5c.items.T1[0].exitCode, 0);
  assert.equal(p5c.active.T1, null);
});

// ============================================================================
// REN-R3-06: workflow survivesDisconnect, no background resurrection, phase error convergence
// ============================================================================
test('REN-R3-06: survivesDisconnect foreground workflow stays running, disconnected bg does not resurrect, phases settle to error', () => {
  const agent = { type: 'workflow_agent', index: 1, id: 'a1', label: 'worker', state: 'progress', phaseIndex: 0, phaseTitle: 'Scan', startedAt: 1100, lastProgressAt: 1200 };
  const phase = { type: 'workflow_phase', index: 0, title: 'Scan' };

  // P7a: survivesDisconnect: true, background: false
  const fgSurvive = {
    id: 'wf-s',
    type: 'dynamicToolCall',
    tool: 'workflow',
    status: 'inProgress',
    turnId: 't1',
    workflowRun: { id: 'run-s', source: 'model', status: 'running', startedAt: 1000, background: false, survivesDisconnect: true, workflowProgress: [phase, agent] },
  };
  let s = { ...emptyState, active: { P: 't1' }, items: { P: [fgSurvive] } };
  s = reduce(s, { event: { kind: 'connection', connected: false } });
  assert.equal(s.items.P[0].status, 'inProgress');
  assert.equal(s.items.P[0][connectionInterrupted], undefined);
  assert.equal(modelWorkflowRuns(s.items.P, 'P', { connected: false })[0].status, 'running');
  assert.equal(modelWorkflowRuns(s.items.P, 'P', { connected: true })[0].status, 'running');

  // P7b & P7c: background: true disconnected -> resolveModelWorkflowRun settles progress/completedAt, and late turn/completed does not resurrect
  const bgRun = {
    id: 'wf-bg',
    type: 'dynamicToolCall',
    tool: 'workflow',
    status: 'completed',
    turnId: 't1',
    workflowRun: { id: 'run-bg', source: 'model', status: 'running', startedAt: 1000, background: true, workflowProgress: [phase, agent] },
  };
  let b = { ...emptyState, active: { P: 't1' }, items: { P: [bgRun] } };
  b = reduce(b, { event: { kind: 'connection', connected: false } });
  const resolved = resolveModelWorkflowRun(b.items.P[0], { connected: false });
  assert.equal(resolved.status, 'stopped');
  assert.equal(Number.isFinite(resolved.completedAt), true);
  const phases = workflowPhases(resolved, 2000);
  assert.equal(phases[0].status, 'error');
  assert.equal(phases[0].agents[0].displayState, 'error');

  // Late turn/completed(interrupted) must NOT clear connectionInterrupted and resurrect background run
  b = reduce(b, ev('turn/completed', { threadId: 'P', turn: { id: 't1', status: 'interrupted' } }));
  assert.equal(b.items.P[0].workflowRun.status, 'stopped');
  assert.equal(modelWorkflowRuns(b.items.P, 'P', { connected: true })[0].status, 'stopped');
});

// ============================================================================
// REN-R3-07: turn-plan-model does not auto-complete on text interrupt/disconnect or running sub-agents
// ============================================================================
test('REN-R3-07: interrupted/disconnected streaming agentMessage and running sub-agents keep in_progress steps open', () => {
  const user = { id: 'u1', type: 'userMessage', turnId: 't1', content: [{ type: 'text', text: 'do work' }] };
  const todo = {
    id: 'td1',
    type: 'dynamicToolCall',
    tool: 'todo_write',
    arguments: { todos: [{ content: 'Step 1', status: 'completed' }, { content: 'Step 2', status: 'in_progress' }] },
    status: 'completed',
    turnId: 't1',
    contentItems: [],
  };
  const planCall = {
    id: 'up1',
    type: 'mcpToolCall',
    server: 'code_desktop',
    tool: 'update_plan',
    arguments: { scope: 'first_task', items: [{ content: 'Step 1', status: 'completed' }, { content: 'Step 2', status: 'in_progress' }] },
    status: 'completed',
    turnId: 't1',
    result: { content: [{ type: 'text', text: 'ok' }] },
  };

  // P11b: TodoWrite + streaming agentMessage -> disconnect / turn interrupted
  let s1 = reduce(emptyState, ev('turn/started', { threadId: 'P', turn: { id: 't1' } }));
  s1 = reduce(s1, ev('item/completed', { threadId: 'P', turnId: 't1', item: user }));
  s1 = reduce(s1, ev('item/completed', { threadId: 'P', turnId: 't1', item: todo }));
  s1 = reduce(s1, ev('item/started', { threadId: 'P', turnId: 't1', item: { id: 'm1', type: 'agentMessage', status: 'inProgress', text: 'Working...' } }));
  const afterDisc = reduce(s1, { event: { kind: 'connection', connected: false } });
  const tailDisc = codeTurnTail({ items: afterDisc.items.P, latestPromptId: 'u1', activeTurnId: null });
  assert.equal(tailDisc.plan[1].status, 'in_progress');
  assert.equal(tailDisc.planCutShort, true);

  const afterInt = reduce(s1, ev('turn/completed', { threadId: 'P', turn: { id: 't1', status: 'interrupted' } }));
  const tailInt = codeTurnTail({ items: afterInt.items.P, latestPromptId: 'u1', activeTurnId: null });
  assert.equal(tailInt.plan[1].status, 'in_progress');
  assert.equal(tailInt.planCutShort, true);

  // P11c: update_plan + streaming agentMessage -> turn/completed(interrupted)
  let s2 = reduce(emptyState, ev('turn/started', { threadId: 'P', turn: { id: 't1' } }));
  s2 = reduce(s2, ev('item/completed', { threadId: 'P', turnId: 't1', item: user }));
  s2 = reduce(s2, ev('item/completed', { threadId: 'P', turnId: 't1', item: planCall }));
  s2 = reduce(s2, ev('item/started', { threadId: 'P', turnId: 't1', item: { id: 'm2', type: 'agentMessage', status: 'inProgress', text: 'Halfway...' } }));
  s2 = reduce(s2, ev('turn/completed', { threadId: 'P', turn: { id: 't1', status: 'interrupted' } }));
  const planTail = codeTurnTail({ items: s2.items.P, latestPromptId: 'u1', activeTurnId: null });
  assert.equal(planTail.plan[1].status, 'in_progress');
  assert.equal(planTail.planCutShort, true);

  // P11d: TodoWrite + running spawnAgent -> clean turn end does NOT auto-complete while agent runs
  const spawn = { id: 'sp1', type: 'collabAgentToolCall', tool: 'spawnAgent', status: 'completed', turnId: 't1', receiverThreadIds: ['c1'], agentsStates: { c1: { status: 'running' } } };
  const tailWithAgent = codeTurnTail({
    items: [user, todo, spawn],
    latestPromptId: 'u1',
    activeTurnId: null,
    agentLifecycle: { c1: { status: 'running' } },
  });
  assert.equal(tailWithAgent.agentsRunning, 1);
  assert.equal(tailWithAgent.plan[1].status, 'in_progress');
});

// ============================================================================
// REN-R3-08: evictIdleThreads protects running background commands, detached workflows, active sub-agents, and evicts planMarks
// ============================================================================
test('REN-R3-08: evictIdleThreads protects sessions with background terminals, running workflows, or active sub-agents', () => {
  let s = { ...emptyState, approvalConnectionId: 'conn-1' };
  // S0: finished foreground turn, running background command
  s = reduce(s, { type: 'hydrate', id: 'S0', thread: { id: 'S0', turns: [{ id: 'u0', status: 'completed', items: [{ id: 'm0', type: 'agentMessage', text: 'ok' }] }] } });
  s = reduce(s, { type: 'backgroundSnapshot', id: 'S0', connectionId: 'conn-1', at: 1000, snapshot: { terminals: [{ itemId: 'cmd0', processId: 'p0', command: 'sleep 99' }], children: [] } });
  // S1: finished foreground turn, running background workflow
  s = reduce(s, {
    type: 'hydrate',
    id: 'S1',
    thread: { id: 'S1', turns: [{ id: 'u1', status: 'completed', items: [{ id: 'wf1', type: 'dynamicToolCall', tool: 'workflow', status: 'completed', workflowRun: { id: 'r1', status: 'running', background: true } }] }] },
  });
  // S2: running child sub-agent via agentLifecycle
  s = reduce(s, { type: 'hydrate', id: 'S2', thread: { id: 'S2', turns: [{ id: 'u2', status: 'completed', items: [{ id: 'm2', type: 'agentMessage', text: 'ok' }] }] } });
  s = reduce(s, ev('thread/started', { thread: { id: 'C2', parentThreadId: 'S2', source: { subAgent: { thread_spawn: { parent_thread_id: 'S2' } } } } }));
  s = reduce(s, ev('turn/started', { threadId: 'C2', turn: { id: 'tc2' } }));
  s = { ...s, active: { ...s.active, C2: null } }; // child active cleared, agentLifecycle still running

  // S3..S10: idle sessions (S3 also has planMarks)
  for (let i = 3; i <= 10; i++) {
    const id = `S${i}`;
    s = reduce(s, { type: 'hydrate', id, thread: { id, turns: [{ id: `u${i}`, status: 'completed', items: [{ id: `m${i}`, type: 'agentMessage', text: id }] }] } });
  }
  s = reduce(s, ev('turn/plan/updated', { threadId: 'S3', turnId: 'u3', plan: [{ step: 'done', status: 'completed' }] }));
  assert.ok(s.planMarks.S3);

  s = reduce(s, {
    type: 'evict-idle-threads',
    keepIds: ['S10'],
    recentOrder: ['S0', 'S1', 'S2', 'S3', 'S4', 'S5', 'S6', 'S7', 'S8', 'S9', 'S10'],
    maxIdle: 3,
  });
  assert.ok(s.items.S0 && s.background.S0, 'S0 with running background terminal is protected');
  assert.ok(s.items.S1, 'S1 with running background workflow is protected');
  assert.ok(s.items.S2, 'S2 with running sub-agent lifecycle is protected');
  assert.equal(s.items.S3, undefined, 'oldest idle session S3 evicted');
  assert.equal(s.planMarks.S3, undefined, 'planMarks evicted alongside plans');
});

// ============================================================================
// REN-R3-09: reconnect on new approvalConnectionId settles interrupted cmd, transient poll error preserves goneAt
// ============================================================================
test('REN-R3-09: new connection clean snapshot settles interrupted command to stopped and poll error keeps gone command completed', () => {
  // P9: conn-1 running cmd1 -> disconnect -> conn-2 -> clean empty snapshot -> status 'stopped' (not unknown)
  let s = { ...emptyState, approvalConnectionId: 'conn-1', approvalConnectionEpoch: 1 };
  s = reduce(s, ev('item/started', { threadId: 'P', turnId: 't1', item: { id: 'cmd1', type: 'commandExecution', processId: 'p1', command: 'sleep 99', status: 'inProgress' } }));
  s = reduce(s, { event: { kind: 'connection', connected: false } });
  s = reduce(s, { event: { kind: 'approval-invalidated', connectionId: 'conn-1', connectionEpoch: 1, revision: 1 } });
  s = reduce(s, { event: { kind: 'approval-connection', connectionId: 'conn-2', connectionEpoch: 2, revision: 0 } });
  s = reduce(s, { event: { kind: 'connection', connected: true } });
  s = reduce(s, { type: 'backgroundSnapshot', id: 'P', connectionId: 'conn-2', at: 5000, snapshot: { terminals: [], children: [] } });
  const tasks = backgroundTasks(s, 'P', { connected: true });
  assert.equal(tasks[0].status, 'stopped');
  assert.equal(taskSections(tasks).running.length, 0);

  // C5: cleanly finished command stays 'completed' across transient poll error while connected, still 'unknown' when disconnected
  let c5 = { ...emptyState, approvalConnectionId: 'conn-2' };
  c5 = reduce(c5, { type: 'backgroundSnapshot', id: 'P', connectionId: 'conn-2', at: 1000, snapshot: { terminals: [{ itemId: 'cmd2', processId: 'p2', command: 'npm build' }], children: [] } });
  c5 = reduce(c5, { type: 'backgroundSnapshot', id: 'P', connectionId: 'conn-2', at: 2000, snapshot: { terminals: [], children: [] } });
  assert.equal(backgroundTasks(c5, 'P', { connected: true })[0].status, 'completed');
  c5 = reduce(c5, { type: 'backgroundSnapshot', id: 'P', connectionId: 'conn-2', at: 3000, snapshot: { terminals: [], children: [], errors: ['timeout'] } });
  assert.equal(backgroundTasks(c5, 'P', { connected: true })[0].status, 'completed');
  assert.equal(taskSections(backgroundTasks(c5, 'P', { connected: true })).running.length, 0);
  assert.equal(backgroundTasks(c5, 'P', { connected: false })[0].status, 'unknown');

  // main.jsx checks connectionId for backgroundItemIds and counts only status === 'running'
  assert.match(mainSrc, /const runningTaskCount=tasks\.filter\(task=>task\.status==='running'\)\.length;/);
  assert.match(mainSrc, /state\.background\?\.\[current\]\?\.connectionId===state\.approvalConnectionId/);
});

// ============================================================================
// REN-R3-10: backgroundTaskEventsByTurn rejects null completedAt and missing source turnTimes back-dating
// ============================================================================
test('REN-R3-10: backgroundTaskEventsByTurn skips completedAt:null and never attaches events to earlier turns when source lacks turnTimes', () => {
  const items = [
    { id: 'u0', turnId: 't0', type: 'userMessage' },
    { id: 'u1', turnId: 't1', type: 'userMessage' },
    { id: 'cmd-no-ts', turnId: 't1', type: 'commandExecution', processId: 'p0' },
    { id: 'cmd-with-ts', turnId: 't1', type: 'commandExecution', processId: 'p1' },
  ];
  const turnTimes = { t0: { startedAt: 1000 } }; // t1 has no turnTimes
  const tasks = [
    { id: 'bash:cmd-no-ts', kind: 'bash', itemId: 'cmd-no-ts', status: 'failed', description: 'no ts', completedAt: null },
    { id: 'bash:cmd-with-ts', kind: 'bash', itemId: 'cmd-with-ts', status: 'failed', description: 'with ts', completedAt: 2_000_000 },
  ];
  const byTurn = backgroundTaskEventsByTurn(tasks, {
    items,
    turnTimes,
    backgroundItemIds: new Set(['cmd-no-ts', 'cmd-with-ts']),
  });
  assert.deepEqual([...byTurn.keys()], ['t1'], 'event from t1 must land on t1, never back-dated to t0');
  assert.deepEqual(byTurn.get('t1').map((e) => e.taskKey), ['bash:cmd-with-ts'], 'null completedAt must not coerce to 0');
});

// ============================================================================
// REN-R3-11 & GUI-R3-01: taskTurnFacts isolation, stale hydrate guard, and live turn/completed preserving startedAt
// ============================================================================
test('REN-R3-11 & GUI-R3-01: taskTurnFacts never bleeds across turns, resists old hydrate, and keeps startedAt when turn/completed omits it', () => {
  // P4a: t1 completed -> hydrate in-progress t2 must NOT inherit t1's completedAt/durationMs
  let s = reduce(emptyState, {
    type: 'hydrate',
    id: 'C1',
    thread: { id: 'C1', turns: [{ id: 't1', status: 'completed', startedAt: 1000, completedAt: 1010, durationMs: 10000, items: [] }] },
  });
  s = reduce(s, {
    type: 'hydrate',
    id: 'C1',
    thread: { id: 'C1', turns: [{ id: 't1', status: 'completed', startedAt: 1000, completedAt: 1010, durationMs: 10000, items: [] }, { id: 't2', status: 'inProgress', startedAt: 2000, items: [] }] },
  });
  assert.deepEqual(s.taskTurnFacts.C1, { id: 't2', startedAt: 2000, completedAt: undefined, durationMs: undefined });

  // P4b: stale hydrate with only t1 cannot overwrite completed t2 facts
  const baseVersion = s.activeVersions.C1 || 0;
  s = reduce(s, ev('turn/completed', { threadId: 'C1', turn: { id: 't2', status: 'completed', completedAt: 2025, durationMs: 25000 } }));
  assert.equal(s.taskTurnFacts.C1.id, 't2');
  s = reduce(s, {
    type: 'hydrate',
    id: 'C1',
    baselineActiveVersion: baseVersion,
    thread: { id: 'C1', turns: [{ id: 't1', status: 'completed', startedAt: 1000, completedAt: 1010, durationMs: 10000, items: [] }] },
  });
  assert.equal(s.taskTurnFacts.C1.id, 't2');

  // P4c & GUI-R3-01: turn/started(startedAt) -> turn/completed(no startedAt, completedAt) preserves startedAt & durationMs
  let g = reduce(emptyState, ev('thread/started', {
    thread: {
      id: 'sub-1',
      parentThreadId: 'P',
      source: { subAgent: { thread_spawn: { parent_thread_id: 'P', agent_nickname: 'zeus', agent_role: 'debugger' } } },
      codeDesktop: { agentStats: { startedAtMs: 951_000, tokens: 2500, toolUses: 0 } },
    },
  }));
  g = reduce(g, ev('turn/started', { threadId: 'sub-1', turn: { id: 't-live', startedAt: 1000 } }));
  g = reduce(g, ev('turn/completed', { threadId: 'sub-1', turn: { id: 't-live', status: 'completed', completedAt: 1019 } }));
  g = { ...g, items: { ...g.items, 'sub-1': [] } };
  assert.equal(g.taskTurnFacts['sub-1'].startedAt, 1000);
  assert.equal(g.taskTurnFacts['sub-1'].completedAt, 1019);

  const [task] = backgroundTasks(g, 'P');
  assert.equal(task.startedAt, 1_000_000);
  assert.equal(task.completedAt, 1_019_000);
  assert.equal(task.durationMs, 19_000, 'must NOT fall back to older agentStats.startedAtMs or become undefined');

  const stats = agentConclusionStats(g, { id: 'sub-1', status: 'completed', toolCallCount: 0 });
  assert.deepEqual(stats, { toolUses: 0, tokens: 2500, durationMs: 19_000 });
});

// ============================================================================
// REN-R3-12 & GUI-R3-07: Rail restores re-awakened dismissed tasks; cross-window clear prunes finished & emits once
// ============================================================================
test('REN-R3-12 & GUI-R3-07: Rail restores dismissed running tasks and cross-window clear prunes finished with single emit', async () => {
  // Part 1: RAIL-PROBE-3 (only SessionRailBackgroundTasks mounted)
  const now = Date.now();
  const sessionRef = { id: 's1', type: 'local' };
  const dismissedStore = createDismissedTasksStore(null);
  const rowsStore = createTaskRowsStore();
  dismissedStore.dismiss('s1', ['agent:c1']);
  assert.deepEqual(dismissedStore.dismissed('s1'), ['agent:c1']);

  const hostFor = (tasks) => ({
    meta: { workingDir: '/w/app', originCwd: '/w/app', loops: [], tags: [], isArchived: false, createdAt: now - 10000 },
    servers: [],
    tasks,
    sidePanes: { hasSidePanes: true, previewViews: false, previewServerId: undefined, openSidePanes: [], requestServerLogs() {}, setSidePane() {}, setPendingRemotePreviewOpen() {} },
    openTasksPane() {},
    stopTask: () => Promise.resolve(),
    stopServer: () => Promise.resolve(),
    stopLoop: () => Promise.resolve(),
    rowsStore,
    dismissedStore,
  });

  await withMountedDom(async ({ container, show }) => {
    const view = (tasks) => show(h(Adapters.SessionRailSectionsHostContext.Provider, { value: hostFor(tasks) },
      h(SectionsV4.SessionRailBackgroundTasks, { sessionRef, readOnly: false })));

    // Task re-awakens as running while only Rail is mounted
    await view([{ taskId: 'agent:c1', status: 'running', description: 'hermes · auditor', taskType: 'local_agent', startedAt: now - 1000 }]);
    await settle();
    assert.deepEqual(dismissedStore.dismissed('s1'), [], 'running task restored from dismissed while Tasks pane is closed');

    // Task finishes again -> must appear in "{count} finished"
    await view([
      { taskId: 'agent:other', status: 'running', description: 'keep open', taskType: 'local_agent', startedAt: now - 500 },
      { taskId: 'agent:c1', status: 'completed', description: 'hermes · auditor', taskType: 'local_agent', startedAt: now - 1000, completedAt: now },
    ]);
    await settle();
    assert.match(container.textContent, /1 finished/);
  });

  // Part 2: C6 dual-window clear prunes window B's finished list and emits once on window A
  const bus = createMockBus();
  const winA = bus.makeWindow();
  const winB = bus.makeWindow();
  const storeA = createDismissedTasksStore(winA.storage, winA.target);
  const storeB = createDismissedTasksStore(winB.storage, winB.target);
  storeA.setFinished('s1', ['bash:1']);
  storeB.setFinished('s1', ['bash:1']);
  let aEmits = 0, bEmits = 0;
  storeA.subscribe(() => { aEmits++; });
  storeB.subscribe(() => { bEmits++; });

  assert.equal(storeA.clear('s1'), true);
  assert.equal(aEmits, 1, 'clear emits exactly once on initiating window');
  assert.equal(bEmits, 1, 'storage sync emits once on peer window');
  assert.deepEqual(storeB.finished('s1'), [], 'peer window finished list pruned on storage sync');
  assert.equal(storeB.clear('s1'), false, 'nothing left to clear on peer window');
  storeA.dispose();
  storeB.dispose();
});

// ============================================================================
// REN-R3-13: retrying, safetyBuffering, operations, and approvals converge on hydrate, out-of-order events, and disconnect
// ============================================================================
test('REN-R3-13: retrying, safetyBuffering, operations, and disconnected approvals converge properly', () => {
  // C13: hydrate completing a turn clears retrying and safetyBuffering
  let s = reduce(emptyState, ev('turn/started', { threadId: 'T1', turn: { id: 't1' } }));
  s = reduce(s, ev('error', { threadId: 'T1', turnId: 't1', willRetry: true, error: { message: '429' } }));
  s = reduce(s, ev('model/safetyBuffering/updated', { threadId: 'T1', turnId: 't1', showBufferingUi: true }));
  assert.ok(s.retrying.T1 && s.safetyBuffering.T1);
  s = reduce(s, { type: 'hydrate', id: 'T1', thread: { id: 'T1', turns: [{ id: 't1', status: 'completed', items: [] }] } });
  assert.equal(s.active.T1, null);
  assert.equal(s.retrying.T1, null);
  assert.equal(s.safetyBuffering.T1, null);

  // C14: delayed error(willRetry: true) after turn/completed does NOT plant retrying on idle thread
  let c14 = reduce(emptyState, ev('turn/started', { threadId: 'T1', turn: { id: 't1' } }));
  c14 = reduce(c14, ev('turn/completed', { threadId: 'T1', turn: { id: 't1', status: 'completed' } }));
  c14 = reduce(c14, ev('error', { threadId: 'T1', turnId: 't1', willRetry: true, error: { message: 'late retry' } }));
  assert.equal(c14.retrying.T1 ?? null, null);

  // C12: stale turn/completed(t1) does NOT wipe retrying of active newer turn t2
  let c12 = reduce(emptyState, ev('turn/started', { threadId: 'T1', turn: { id: 't2' } }));
  c12 = reduce(c12, ev('error', { threadId: 'T1', turnId: 't2', willRetry: true, error: { message: 'retry t2' } }));
  c12 = reduce(c12, ev('turn/completed', { threadId: 'T1', turn: { id: 't1', status: 'completed' } }));
  assert.equal(c12.active.T1, 't2');
  assert.equal(c12.retrying.T1?.turnId, 't2');

  // P12: disconnect clears safetyBuffering & active operations, suppresses pending approval helpers, and clears approvals when connection-qualified
  let p12 = reduce(emptyState, { event: { kind: 'approval-connection', connectionId: 'c1', connectionEpoch: 1, revision: 0 } });
  p12 = reduce(p12, {
    event: {
      kind: 'request', id: 1, method: 'item/commandExecution/requestApproval', params: { threadId: 'P', turnId: 't1' },
      bridgeApproval: { connectionId: 'c1', instanceId: 'req-1' }, approvalConnectionEpoch: 1, approvalRevision: 1,
    },
  });
  p12 = reduce(p12, { event: { kind: 'session-operation', threadId: 'P', operation: 'compact', phase: 'running', connectionId: 'c1', connectionEpoch: 1 } });
  p12 = reduce(p12, ev('model/safetyBuffering/updated', { threadId: 'P', turnId: 't1', showBufferingUi: true }));

  const discGeneric = reduce(p12, { event: { kind: 'connection', connected: false } });
  assert.deepEqual(discGeneric.safetyBuffering, {});
  assert.equal(discGeneric.operations.P, undefined);
  assert.equal(hasPendingApproval(discGeneric, 'P'), false);
  assert.equal(hasLiveWork(discGeneric), false);

  const discQualified = reduce(p12, { event: { kind: 'connection', connected: false, connectionId: 'c1', connectionEpoch: 1 } });
  assert.deepEqual(discQualified.approvals, []);
  assert.equal(discQualified.approvalClosed, true);
});

// ============================================================================
// GUI-R3-02: manual Stop on background Bash overrides item/completed (completed or failed) to 'stopped'
// ============================================================================
test('GUI-R3-02: backgroundStopped overrides subsequent item/completed (completed or failed) to stopped', () => {
  for (const wireStatus of ['completed', 'failed']) {
    let s = { ...emptyState, approvalConnectionId: 'c1' };
    s = reduce(s, ev('item/started', { threadId: 'P', turnId: 't1', item: { id: 'cmd1', type: 'commandExecution', processId: 'p1', command: 'sleep 300', status: 'inProgress', startedAtMs: 1000 } }));
    s = reduce(s, { type: 'backgroundSnapshot', id: 'P', connectionId: 'c1', at: 1500, snapshot: { terminals: [{ itemId: 'cmd1', processId: 'p1', command: 'sleep 300' }], children: [] } });
    s = reduce(s, { type: 'backgroundStopped', id: 'P', connectionId: 'c1', itemId: 'cmd1', processId: 'p1', at: 2000 });
    s = reduce(s, ev('item/completed', { threadId: 'P', turnId: 't1', item: { id: 'cmd1', type: 'commandExecution', processId: 'p1', command: 'sleep 300', status: wireStatus, exitCode: 143, startedAtMs: 1000, completedAtMs: 3000, durationMs: 2000 } }));
    const [task] = backgroundTasks(s, 'P');
    assert.equal(task.status, 'stopped', `wireStatus=${wireStatus} after user stop must settle as stopped`);
  }
});

// ============================================================================
// GUI-R3-04: Session Rail opens Subagent View for childThreads-only sub-agents (no parent spawnAgent item)
// ============================================================================
test('GUI-R3-04: childThreads-only sub-agent gets View transcript label in Rail and opens Subagent View', async () => {
  let s = reduce(emptyState, ev('thread/started', {
    thread: {
      id: 'scout-1',
      parentThreadId: 'P',
      source: { subAgent: { thread_spawn: { parent_thread_id: 'P', agent_nickname: 'scout', agent_role: 'explorer' } } },
      status: { type: 'active' },
    },
  }));
  const tasks = backgroundTasks(s, 'P');
  assert.equal(tasks.length, 1);
  assert.equal(tasks[0].sourceItem, undefined);
  assert.equal(tasks[0].toolUseId, 'scout-1');

  const railRows = Rail.railSectionTasks(tasks);
  assert.equal(railRows[0].toolUseId, 'scout-1');

  // Verify openRailTask opens Subagent View via openAgent({}, 'scout-1')
  const openLog = [];
  Adapters.openRailTask(
    { taskId: 'agent:scout-1', agent: { toolUseId: 'scout-1', description: 'scout · explorer' }, finished: false },
    {
      tasks,
      changeTileView: (v) => openLog.push(['view', v]),
      openAgent: (item, threadId) => openLog.push(['openAgent', item, threadId]),
      setTaskFocus: (id) => openLog.push(['focus', id]),
      openPane: (p) => openLog.push(['pane', p]),
    },
  );
  assert.deepEqual(openLog, [['view', { taskViews: [] }], ['openAgent', {}, 'scout-1']]);

  // Verify mounted SessionRailBackgroundTasks renders "View transcript for scout · explorer"
  const now = Date.now();
  const opened = [];
  const host = {
    meta: { workingDir: '/w/app', originCwd: '/w/app', loops: [], tags: [], isArchived: false, createdAt: now - 10000 },
    servers: [],
    tasks: railRows,
    sidePanes: { hasSidePanes: true, previewViews: false, previewServerId: undefined, openSidePanes: [], requestServerLogs() {}, setSidePane() {}, setPendingRemotePreviewOpen() {} },
    openTasksPane: (req) => opened.push(req),
    stopTask: () => Promise.resolve(),
    stopServer: () => Promise.resolve(),
    stopLoop: () => Promise.resolve(),
    rowsStore: createTaskRowsStore(),
    dismissedStore: createDismissedTasksStore(null),
  };
  await withMountedDom(async ({ container, show }) => {
    await show(h(Adapters.SessionRailSectionsHostContext.Provider, { value: host },
      h(SectionsV4.SessionRailBackgroundTasks, { sessionRef: { id: 'P', type: 'local' }, readOnly: false })));
    const btn = container.querySelectorAll('button').find((b) => b.getAttribute('aria-label') === 'View transcript for scout · explorer');
    assert.ok(btn, 'childThreads-only agent row must have View transcript aria-label');
    await press(btn);
    assert.deepEqual(opened, [{ taskId: 'agent:scout-1', agent: { toolUseId: 'scout-1', description: 'scout · explorer' }, finished: false }]);
  });
});

// ============================================================================
// GUI-R3-05: Session Rail workflow title matches WorkflowCard and handles missing description
// ============================================================================
test('GUI-R3-05: Session Rail workflow rows prefer title/name over description and never render blank', () => {
  const now = Date.now();
  const wfWithBoth = { id: 'wf-1', title: 'Security Audit Workflow', description: 'Audit authentication and session code across all packages', status: 'running', startedAt: now - 5000 };
  const wfTitleOnly = { id: 'wf-2', title: 'Title-Only Workflow', status: 'running', startedAt: now - 3000 };
  const rows = Adapters.railTaskRows([workflowTask(wfWithBoth), workflowTask(wfTitleOnly)]);
  assert.equal(rows[0].name, 'Security Audit Workflow');
  assert.equal(rows[1].name, 'Title-Only Workflow');
  assert.equal(rows[1].description, 'Title-Only Workflow');

  const host = {
    meta: { workingDir: '/w/app', originCwd: '/w/app', loops: [], tags: [], isArchived: false, createdAt: now - 10000 },
    servers: [],
    tasks: rows,
    sidePanes: { hasSidePanes: true, previewViews: false, previewServerId: undefined, openSidePanes: [], requestServerLogs() {}, setSidePane() {}, setPendingRemotePreviewOpen() {} },
    openTasksPane() {},
    stopTask: () => Promise.resolve(),
    stopServer: () => Promise.resolve(),
    stopLoop: () => Promise.resolve(),
    rowsStore: createTaskRowsStore(),
    dismissedStore: createDismissedTasksStore(null),
  };
  const html = renderToStaticMarkup(h(Adapters.SessionRailSectionsHostContext.Provider, { value: host },
    h(SectionsV4.SessionRailBackgroundTasks, { sessionRef: { id: 'P', type: 'local' }, readOnly: false })));
  assert.ok(html.includes('Security Audit Workflow'));
  assert.ok(html.includes('Title-Only Workflow'));
  assert.ok(html.includes('aria-label="Open Security Audit Workflow in Background tasks"'));
  assert.ok(html.includes('aria-label="Open Title-Only Workflow in Background tasks"'));
  assert.ok(!html.includes('aria-label="Open  in Background tasks"'));
});

// ============================================================================
// GUI-R3-06: Hydrating fallback sub-agent history without tool items preserves agentStats.toolUses
// ============================================================================
test('GUI-R3-06: hydrating fallback sub-agent history without tool items preserves codeDesktop.agentStats.toolUses', () => {
  let s = reduce(emptyState, ev('thread/started', {
    thread: {
      id: 'sub-done',
      parentThreadId: 'P',
      source: { subAgent: { thread_spawn: { parent_thread_id: 'P', agent_nickname: 'nova', agent_role: 'reviewer' } } },
      codeDesktop: { agentStats: { toolUses: 6, tokens: 4800, durationMs: 75000 } },
    },
  }));
  s = reduce(s, ev('turn/completed', { threadId: 'sub-done', turn: { id: 't1', status: 'completed' } }));
  assert.equal(backgroundTasks(s, 'P')[0].toolUses, 6);

  // Hydrate Gemini fallback transcript ([userMessage, agentMessage], 0 tool items)
  s = reduce(s, {
    type: 'hydrate',
    id: 'sub-done',
    thread: {
      id: 'sub-done',
      turns: [{
        id: 't1',
        status: 'completed',
        items: [
          { id: 'u1', type: 'userMessage', content: [{ type: 'text', text: 'check' }] },
          { id: 'a1', type: 'agentMessage', text: 'all clear' },
        ],
      }],
    },
  });
  const agent = agentView(s, {}, 'sub-done');
  assert.equal(agent.toolCallCount, 0);
  assert.equal(backgroundTasks(s, 'P')[0].toolUses, 6, 'Tasks card must preserve stats.toolUses after fallback hydrate');
  assert.deepEqual(agentConclusionStats(s, agent), { toolUses: 6, tokens: 4800, durationMs: 75000 });
});

// ============================================================================
// GUI-R3-08: Subagent View header title updates live once agentNickname/agentRole hydrate
// ============================================================================
test('GUI-R3-08: SourceTasksPane header updates from generic Agent to hydrated agentNickname · agentRole', () => {
  const view = { kind: 'subagent', threadId: 'sub-late', ownerId: 'P', description: 'Agent' };
  const baseProps = {
    sessionId: 'P',
    views: [view],
    onBack() {},
    onClose() {},
    onLoad: async () => {},
    renderItem: () => null,
  };
  const beforeHtml = renderToStaticMarkup(h(AgentUi.SourceTasksPane, {
    ...baseProps,
    state: { ...emptyState, items: { P: [], 'sub-late': [] }, threads: { 'sub-late': { id: 'sub-late', parentThreadId: 'P' } } },
  }));
  assert.match(beforeHtml, />Agent</);

  const afterHtml = renderToStaticMarkup(h(AgentUi.SourceTasksPane, {
    ...baseProps,
    state: { ...emptyState, items: { P: [], 'sub-late': [] }, threads: { 'sub-late': { id: 'sub-late', parentThreadId: 'P', agentNickname: 'atlas', agentRole: 'architect' } } },
  }));
  assert.match(afterHtml, />atlas · architect</);
});

// ============================================================================
// GUI-R3-09: SourceWorkflowTask displays danger toast when workflow stop fails
// ============================================================================
test('GUI-R3-09: SourceWorkflowTask shows danger toast when onStop rejects', async () => {
  const rowsStore = createTaskRowsStore();
  const task = {
    id: 'workflow:item:wf-1',
    kind: 'workflow',
    run: { id: 'run-1', runId: 'run-1', itemId: 'wf-1', source: 'model', status: 'running', title: 'Live Workflow', description: 'Running', startedAt: Date.now() - 2000, workflowProgress: [] },
  };
  const origWarn = console.warn;
  console.warn = () => {};
  try {
    await withMountedDom(async ({ container, dom, show }) => {
      await show(h(ToastUi.SourceToastProvider, null,
        h(WorkflowUi.SourceWorkflowTask, {
          task,
          sessionId: 's1',
          rowsStore,
          onStop: () => Promise.reject(new Error('rpc failed')),
        })));
      const stopBtn = container.querySelectorAll('button').find((b) => /stop/i.test(b.getAttribute('aria-label') || ''));
      assert.ok(stopBtn, 'Stop button renders on running workflow card');
      await press(stopBtn);
      await settle();
      assert.equal(rowsStore.stopping('s1', 'task').has(task.id), false, 'stopping flag released on error');
      assert.match(dom.document.body.textContent, /Couldn’t stop the task\. Check your connection and try again\./);
    });
  } finally {
    console.warn = origWarn;
  }
});

// ============================================================================
// MAIN-05: main.jsx guards background-read polling against archived / foreign sessions
// ============================================================================
test('MAIN-05: main.jsx skips background-read polling and hides stale background error for archived or foreign sessions', () => {
  assert.match(
    mainSrc,
    /useEffect\(\(\)=>\{if\(!current\|\|!boot\?\.connected\|\|session\?\.archived\|\|session\?\.otherEngine\|\|foreignCoreOf\(session,sessionsCoreRef\.current\)\)return;/,
  );
  assert.match(
    mainSrc,
    /\[current,boot\?\.connected,state\.approvalConnectionId,session\?\.archived,session\?\.otherEngine,session\?\.foreignCore\]/,
  );
  assert.match(
    mainSrc,
    /error=\{session\?\.archived \|\| state\.background\?\.\[current\]\?\.connectionId !== state\.approvalConnectionId \? null : state\.background\?\.\[current\]\?\.error\}/,
  );
});

// ============================================================================
// GUI-R3-03 / R3-GEM-07: agentView reads codeDesktop.delegateStatus and converges orphan children to Finished
// ============================================================================
test('GUI-R3-03 / R3-GEM-07: backgroundSnapshot orphan delegateStatus settles agentView into Finished without resurrecting across disconnect', () => {
  const mkChild = (id, delegateStatus, extra = {}) => ({
    id,
    parentThreadId: 'P',
    source: { subAgent: { thread_spawn: { parent_thread_id: 'P', agent_nickname: id } } },
    status: { type: delegateStatus === 'running' ? 'active' : 'idle' },
    codeDesktop: {
      delegateStatus,
      agentStats: { startedAtMs: 1000, completedAtMs: 6000, durationMs: 5000, toolUses: 2, tokens: { totalTokens: 420 } },
      ...extra,
    },
  });
  let s = { ...emptyState, approvalConnectionId: 'c1', approvalConnectionEpoch: 1 };
  s = reduce(s, {
    type: 'backgroundSnapshot',
    id: 'P',
    connectionId: 'c1',
    snapshot: {
      terminals: [],
      children: [
        mkChild('orphan-done', 'completed'),
        mkChild('orphan-stop', 'interrupted'),
        mkChild('orphan-err', 'errored'),
        mkChild('orphan-run', 'running', { agentStats: { startedAtMs: 2000 } }),
      ],
    },
  });
  assert.equal(agentView(s, {}, 'orphan-done').status, 'completed');
  assert.equal(agentView(s, {}, 'orphan-stop').status, 'stopped');
  assert.equal(agentView(s, {}, 'orphan-err').status, 'failed');
  assert.equal(agentView(s, {}, 'orphan-run').status, 'running');

  const tasks = backgroundTasks(s, 'P', { connected: true });
  const sections = taskSections(tasks);
  assert.deepEqual(sections.running.map((t) => t.threadId), ['orphan-run']);
  assert.deepEqual(sections.finished.map((t) => t.threadId).sort(), ['orphan-done', 'orphan-err', 'orphan-stop']);
  const doneTask = sections.finished.find((t) => t.threadId === 'orphan-done');
  assert.equal(doneTask.durationMs, 5000);
  assert.equal(doneTask.tokens, 420);
  assert.equal(doneTask.toolUses, 2);

  // Disconnect: terminal delegateStatus stays settled, running delegateStatus must NOT resurrect on reconnect.
  s = reduce(s, { event: { kind: 'connection', connected: false } });
  s = reduce(s, { event: { kind: 'connection', connected: true } });
  assert.equal(agentView(s, {}, 'orphan-done').status, 'completed');
  assert.equal(agentView(s, {}, 'orphan-stop').status, 'stopped');
  assert.equal(agentView(s, {}, 'orphan-err').status, 'failed');
  assert.equal(agentView(s, {}, 'orphan-run').status, 'unknown', 'running delegateStatus must not resurrect after disconnect');

  // Re-waking a previously completed delegate resets stale terminal delegateStatus so a later disconnect becomes unknown.
  s = reduce(s, ev('turn/started', { threadId: 'orphan-done', turn: { id: 't-wake' } }));
  assert.equal(agentView(s, {}, 'orphan-done').status, 'running');
  s = reduce(s, { event: { kind: 'connection', connected: false } });
  s = reduce(s, { event: { kind: 'connection', connected: true } });
  assert.equal(agentView(s, {}, 'orphan-done').status, 'unknown');
});

// ============================================================================
// AUDIT-R3-12: failed/interrupted contextCompaction matches between live stream and reopened hydrate
// ============================================================================
test('AUDIT-R3-12: live failed/interrupted contextCompaction matches reopened hydrate status and preserves explicit item status', () => {
  // 1) Failed compaction turn without item/completed -> turn/completed settles status to 'failed' (matches hydrate)
  let sFail = reduce(emptyState, ev('turn/started', { threadId: 'T', turn: { id: 'tc-fail', status: 'inProgress' } }));
  sFail = reduce(sFail, ev('item/started', { threadId: 'T', turnId: 'tc-fail', item: { id: 'c1', type: 'contextCompaction' } }));
  assert.equal(sFail.items.T[0].status, 'inProgress');
  sFail = reduce(sFail, ev('turn/completed', { threadId: 'T', turn: { id: 'tc-fail', status: 'failed', error: { message: 'boom' } } }));
  assert.equal(sFail.items.T[0].status, 'failed');
  const hydratedFail = reduce(emptyState, { type: 'hydrate', id: 'T', thread: { id: 'T', turns: [{ id: 'tc-fail', status: 'failed', items: [{ id: 'c1', type: 'contextCompaction' }] }] } });
  assert.equal(hydratedFail.items.T[0].status, 'failed');

  // Failed turn even when error object is null
  let sFailNoErr = reduce(emptyState, ev('turn/started', { threadId: 'T', turn: { id: 'tc-fail2', status: 'inProgress' } }));
  sFailNoErr = reduce(sFailNoErr, ev('item/started', { threadId: 'T', turnId: 'tc-fail2', item: { id: 'c2', type: 'contextCompaction' } }));
  sFailNoErr = reduce(sFailNoErr, ev('turn/completed', { threadId: 'T', turn: { id: 'tc-fail2', status: 'failed', error: null } }));
  assert.equal(sFailNoErr.items.T[0].status, 'failed');

  // 2) Interrupted compaction turn without item/completed -> 'interrupted' (matches hydrate)
  let sInt = reduce(emptyState, ev('turn/started', { threadId: 'T', turn: { id: 'tc-int', status: 'inProgress' } }));
  sInt = reduce(sInt, ev('item/started', { threadId: 'T', turnId: 'tc-int', item: { id: 'c3', type: 'contextCompaction' } }));
  sInt = reduce(sInt, ev('turn/completed', { threadId: 'T', turn: { id: 'tc-int', status: 'interrupted', error: null } }));
  assert.equal(sInt.items.T[0].status, 'interrupted');
  const hydratedInt = reduce(emptyState, { type: 'hydrate', id: 'T', thread: { id: 'T', turns: [{ id: 'tc-int', status: 'interrupted', items: [{ id: 'c3', type: 'contextCompaction' }] }] } });
  assert.equal(hydratedInt.items.T[0].status, 'interrupted');

  // 3) Explicit status on item/completed is preserved, while omitted status still defaults to 'completed'
  let sExplicit = reduce(emptyState, ev('item/completed', { threadId: 'T', turnId: 't1', item: { id: 'c4', type: 'contextCompaction', status: 'failed' } }));
  assert.equal(sExplicit.items.T[0].status, 'failed');
  let sOk = reduce(emptyState, ev('item/completed', { threadId: 'T', turnId: 't2', item: { id: 'c5', type: 'contextCompaction' } }));
  assert.equal(sOk.items.T[0].status, 'completed');
});
