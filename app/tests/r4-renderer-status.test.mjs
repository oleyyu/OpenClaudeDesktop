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

import { emptyState, reduce } from '../src/state.js';
import { workflowEvent, workflowPhases } from '../src/workflow-progress-model.mjs';
import { resolveModelWorkflowRun } from '../src/model-workflow-model.mjs';
import { turnMessages, codeTurnTail, withTurnBoxRows } from '../src/turn-plan-model.mjs';
import { backgroundTasks, taskSections } from '../src/background-tasks-model.mjs';
import { agentView, agentAggregateView, agentRowLabel } from '../src/agent-model.mjs';
import { commandRowState, pendingUserInputItemIds } from '../src/command-row-model.mjs';
import { genericToolLabel, genericToolBody, questionAnswers } from '../src/generic-tool-model.mjs';
import { fileGroupPresentation, fileRunCounts } from '../src/file-tool-model.mjs';
import { backgroundTaskEventsByTurn } from '../src/task-event-model.mjs';
import { sdkToolName, sdkToolStatus, sdkTools } from '../src/transcript-sdk-tools.mjs';
import { codeSubagents, codeTranscriptEntries } from '../src/code-transcript-entries.mjs';
import { withStreamTail } from '../src/code-stream-feed.mjs';
import { canSteerCore, canSendNow } from '../src/queued-messages-model.mjs';
import { planCommentsStore } from '../src/inline-comments.mjs';
import { connectionInterrupted } from '../src/item-observation.mjs';
import { createPreviewDom, reactProps } from './fixtures/preview-r3b-dom.mjs';

const appRoot = path.resolve(import.meta.dirname, '..');
const mainSrc = fs.readFileSync(path.join(appRoot, 'src/main.jsx'), 'utf8');
const h = React.createElement;
const ev = (method, params) => ({ event: { kind: 'notification', method, params } });
const stripTags = (html) => html.replace(/<[^>]+>/g, '|').replace(/\|+/g, '|');

{
  const internals = React.__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE;
  let dispatcher;
  renderToStaticMarkup(React.createElement(function Capture() { dispatcher = internals.H; return null; }));
  const useStore = dispatcher.useSyncExternalStore;
  dispatcher.useSyncExternalStore = (subscribe, getSnapshot, getServerSnapshot) =>
    useStore(subscribe, getSnapshot, getServerSnapshot ?? getSnapshot);
}

let server, FeedAdapters, WorkflowUi, TurnBoxUi, TurnBoxAdapters, BgTasksUi, ToolGroupUi, ToolRowsUi, AgentUi, CodeTranscriptUi, PlanPaneUi, PlanCardUi, TurnErrorUi, QueuedUi, WorkflowV4, ViteItemObs, ViteInlineComments;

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
  await server.ssrLoadModule('/src/frame-sidebar-nav-host.jsx');
  ViteItemObs = await server.ssrLoadModule('/src/item-observation.mjs');
  ViteInlineComments = await server.ssrLoadModule('/src/inline-comments.mjs');
  FeedAdapters = await server.ssrLoadModule('/src/source-code-feed-adapters.jsx');
  WorkflowUi = await server.ssrLoadModule('/src/source-workflow.jsx');
  WorkflowV4 = await server.ssrLoadModule('/src/generated/workflow-card-v4/c62da1b56.mjs');
  TurnBoxUi = await server.ssrLoadModule('/src/source-turn-box.jsx');
  TurnBoxAdapters = await server.ssrLoadModule('/src/source-turn-box-adapters.jsx');
  BgTasksUi = await server.ssrLoadModule('/src/source-background-tasks.jsx');
  ToolGroupUi = await server.ssrLoadModule('/src/source-tool-group.jsx');
  ToolRowsUi = await server.ssrLoadModule('/src/source-transcript-tool-rows.jsx');
  AgentUi = await server.ssrLoadModule('/src/source-agent.jsx');
  CodeTranscriptUi = await server.ssrLoadModule('/src/source-code-transcript.jsx');
  PlanPaneUi = await server.ssrLoadModule('/src/source-plan-pane.jsx');
  PlanCardUi = await server.ssrLoadModule('/src/source-plan-card.jsx');
  TurnErrorUi = await server.ssrLoadModule('/src/source-turn-error.jsx');
  QueuedUi = await server.ssrLoadModule('/src/source-queued-messages.jsx');
});

after(() => server?.close());

const DOM_GLOBALS = [
  'localStorage', 'window', 'document', 'ResizeObserver', 'MutationObserver',
  'requestAnimationFrame', 'cancelAnimationFrame', 'getComputedStyle', 'CSS',
  'HTMLElement', 'Element', 'Node', 'IS_REACT_ACT_ENVIRONMENT',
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
    CSS: dom.window.CSS,
    HTMLElement: dom.window.HTMLElement,
    Element: dom.window.Element,
    Node: dom.window.Node,
    IS_REACT_ACT_ENVIRONMENT: true,
  };
  for (const [k, v] of Object.entries(values)) {
    Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true });
  }
  const container = dom.document.createElement('div');
  dom.document.body.appendChild(container);
  const root = createRoot(container);
  try {
    return await body({ dom, container, root });
  } finally {
    await act(async () => { root.unmount(); });
    for (const [name, desc] of saved) {
      if (desc) Object.defineProperty(globalThis, name, desc);
      else delete globalThis[name];
    }
  }
}

// ============================================================================
// 1. REAL-DATA-08
// ============================================================================
test('REAL-DATA-08: settled workflows settle lingering progress/start agent displayState and resolveModelWorkflowRun', () => {
  const rawRun = {
    id: 'w1',
    source: 'model',
    status: 'stopped',
    startedAt: 1000,
    workflowProgress: [
      { type: 'workflow_agent', index: 1, id: 'a1', label: 'A', state: 'progress', lastProgressAt: 1000 },
      { type: 'workflow_agent', index: 2, id: 'a2', label: 'B', state: 'start', startedAt: 1100, lastProgressAt: 1100 },
    ],
  };
  // Even before resolveModelWorkflowRun, workflowPhases must never emit running/stalled on settled runs.
  const directNear = workflowPhases(rawRun, 2000);
  const directFar = workflowPhases(rawRun, 200000);
  assert.equal(directNear[0].status, 'error');
  assert.deepEqual(directNear[0].agents.map((a) => a.displayState), ['error', 'error']);
  assert.deepEqual(directFar[0].agents.map((a) => a.displayState), ['error', 'error']);

  // Completed run with lingering progress maps to done (not running/stalled).
  const completedDirect = workflowPhases({ ...rawRun, status: 'completed' }, 200000);
  assert.equal(completedDirect[0].status, 'done');
  assert.equal(completedDirect[0].done, 2);
  assert.deepEqual(completedDirect[0].agents.map((a) => a.displayState), ['done', 'done']);

  // Unstarted queued agent in a later phase stays pending / phase notRun.
  const unstarted = workflowPhases({
    status: 'stopped',
    workflowProgress: [
      { type: 'workflow_phase', index: 1, title: 'Fix' },
      { type: 'workflow_agent', index: 1, id: 'q1', label: 'Q', state: 'start', phaseIndex: 1, phaseTitle: 'Fix' },
    ],
  }, 200000);
  assert.equal(unstarted[0].status, 'notRun');
  assert.equal(unstarted[0].agents[0].displayState, 'pending');

  // resolveModelWorkflowRun must not early-return when already stopped with unsettled agents.
  const resolved = resolveModelWorkflowRun({ id: 'call-w1', status: 'completed', workflowRun: rawRun });
  assert.notEqual(resolved, rawRun);
  assert.deepEqual(resolved.workflowProgress.map((a) => a.state), ['error', 'error']);
  assert.equal(resolved.workflowProgress[0].error, 'Stopped before completion');

  // workflowEvent settled must settle lingering start agents on failed/stopped.
  let live = { id: 'w2', status: 'running', startedAt: 1000, workflowProgress: [] };
  live = workflowEvent(live, { type: 'admission', id: 'q1', label: 'Queued', state: 'queued', queuedAt: 1001, lastProgressAt: 1001 }, 1001);
  live = workflowEvent(live, { type: 'settled', status: 'stopped' }, 2000);
  assert.equal(live.workflowProgress[0].state, 'error');
  assert.equal(live.workflowProgress[0].error, 'Stopped before completion');
});

// ============================================================================
// 2. GUI-R4-03
// ============================================================================
test('GUI-R4-03: interrupted/failed/disconnected turns without streaming items preserve unfinished update_steps/write_todos in TurnBox', () => {
  const stepsCall = {
    id: 'step-1',
    type: 'dynamicToolCall',
    namespace: null,
    tool: 'update_steps',
    arguments: {
      steps: [
        { title: 'Read code', status: 'done' },
        { title: 'Edit code', status: 'in_progress' },
        { title: 'Run tests', status: 'pending' },
      ],
    },
    status: 'completed',
    turnId: 't1',
    contentItems: [],
  };

  // (a) Interrupted during thinking gap (no inProgress item at stop time).
  let s = reduce(emptyState, ev('turn/started', { threadId: 'P', turn: { id: 't1' } }));
  s = reduce(s, ev('item/completed', { threadId: 'P', turnId: 't1', item: { id: 'u1', type: 'userMessage', content: [{ type: 'text', text: 'Fix it' }] } }));
  s = reduce(s, ev('item/completed', { threadId: 'P', turnId: 't1', item: stepsCall }));
  s = reduce(s, ev('turn/completed', { threadId: 'P', turn: { id: 't1', status: 'interrupted' } }));
  assert.equal(s.interruptedTurns?.P?.t1, true);
  const thinkingTail = codeTurnTail({ items: s.items.P, latestPromptId: 'u1', activeTurnId: null, turnErrors: s.turnErrors.P, interruptedTurns: s.interruptedTurns.P });
  assert.equal(thinkingTail.planCutShort, true);
  assert.equal(thinkingTail.plan.find((step) => step.content === 'Edit code')?.status, 'in_progress');

  // Render through useCodeTurnBoxHost + SourceTurnBoxMount.
  let host;
  function CaptureHost({ state }) {
    host = TurnBoxUi.useCodeTurnBoxHost({ state, planMarks: {}, requestOwner: () => 'P', currentId: 'P' });
    return null;
  }
  renderToStaticMarkup(h(CaptureHost, { state: s }));
  const htmlCut = renderToStaticMarkup(
    h(TurnBoxAdapters.TurnBoxHost.Provider, { value: host },
      h(TurnBoxUi.SourceTurnBoxMount, {
        host,
        scope: TurnBoxUi.createTurnBoxScope(),
        placement: { slotEl: null, placeable: true },
        sessionRef: { id: 'P', type: 'local' },
        isResponding: false,
        latestPromptId: 'u1',
        composerRef: { current: null },
        hasComposerDraft: () => false,
      })),
  );
  assert.ok(htmlCut.includes('Edit code'), 'TurnBox must stay visible with cut-short step');
  assert.ok(htmlCut.includes('Run tests'));

  // (b) Tool failed before turn/completed(interrupted) — no item has status: 'interrupted', and no pending step so must NOT auto-complete final in_progress.
  let s2 = reduce(emptyState, ev('turn/started', { threadId: 'P', turn: { id: 't1' } }));
  s2 = reduce(s2, ev('item/completed', { threadId: 'P', turnId: 't1', item: { id: 'u1', type: 'userMessage', content: [{ type: 'text', text: 'Apply patch' }] } }));
  s2 = reduce(s2, ev('item/completed', {
    threadId: 'P',
    turnId: 't1',
    item: {
      id: 'w1',
      type: 'dynamicToolCall',
      namespace: null,
      tool: 'write_todos',
      arguments: { todos: [{ description: 'Analyze', status: 'completed' }, { description: 'Apply patch', status: 'in_progress' }] },
      status: 'completed',
    },
  }));
  s2 = reduce(s2, ev('item/completed', { threadId: 'P', turnId: 't1', item: { id: 'cmd1', type: 'commandExecution', command: 'npm test', status: 'failed' } }));
  s2 = reduce(s2, ev('turn/completed', { threadId: 'P', turn: { id: 't1', status: 'interrupted' } }));
  const failedThenCancelled = codeTurnTail({ items: s2.items.P, latestPromptId: 'u1', activeTurnId: null, turnErrors: s2.turnErrors.P, interruptedTurns: s2.interruptedTurns.P });
  assert.equal(failedThenCancelled.planCutShort, true);
  assert.equal(failedThenCancelled.plan[1].status, 'in_progress', 'must not auto-complete unfinished step on interrupted turn');

  // (c) Disconnected while thinking (no streaming item).
  let s3 = reduce(emptyState, ev('turn/started', { threadId: 'P', turn: { id: 't1' } }));
  s3 = reduce(s3, ev('item/completed', { threadId: 'P', turnId: 't1', item: { id: 'u1', type: 'userMessage', content: [{ type: 'text', text: 'Work' }] } }));
  s3 = reduce(s3, ev('item/completed', { threadId: 'P', turnId: 't1', item: stepsCall }));
  s3 = reduce(s3, { event: { kind: 'connection', connected: false } });
  assert.equal(s3.interruptedTurns?.P?.t1, true);
  const discTail = codeTurnTail({ items: s3.items.P, latestPromptId: 'u1', activeTurnId: null, turnErrors: s3.turnErrors.P, interruptedTurns: s3.interruptedTurns.P });
  assert.equal(discTail.planCutShort, true);

  // (d) Failed turn with turnError and no streaming item.
  let s4 = reduce(emptyState, ev('turn/started', { threadId: 'P', turn: { id: 't1' } }));
  s4 = reduce(s4, ev('item/completed', { threadId: 'P', turnId: 't1', item: { id: 'u1', type: 'userMessage', content: [{ type: 'text', text: 'Work' }] } }));
  s4 = reduce(s4, ev('item/completed', { threadId: 'P', turnId: 't1', item: stepsCall }));
  s4 = reduce(s4, ev('turn/completed', { threadId: 'P', turn: { id: 't1', status: 'failed', error: { message: 'boom' } } }));
  const errTail = codeTurnTail({ items: s4.items.P, latestPromptId: 'u1', activeTurnId: null, turnErrors: s4.turnErrors.P, interruptedTurns: s4.interruptedTurns.P });
  assert.equal(errTail.planCutShort, true);
});

// ============================================================================
// 3. GUI-R4-04
// ============================================================================
test('GUI-R4-04: failed/interrupted/disconnected contextCompaction never emits compact_boundary or clears cut-short TurnBox', () => {
  const planCall = {
    id: 'up1',
    type: 'mcpToolCall',
    server: 'code_desktop',
    tool: 'update_plan',
    arguments: { items: [{ content: 'Step 1', status: 'completed' }, { content: 'Step 2', status: 'in_progress' }], scope: 'first_task' },
    status: 'completed',
    turnId: 't1',
    result: { content: [{ type: 'text', text: 'ok' }] },
  };
  const baseItems = [
    { id: 'u1', type: 'userMessage', turnId: 't1', content: [{ type: 'text', text: 'Do task' }] },
    planCall,
    { id: 'cmd1', type: 'commandExecution', turnId: 't1', command: 'sleep 10', status: 'interrupted' },
  ];

  for (const badCompaction of [
    { id: 'c1', type: 'contextCompaction', turnId: 't2', status: 'failed' },
    { id: 'c1', type: 'contextCompaction', turnId: 't2', status: 'interrupted' },
    { id: 'c1', type: 'contextCompaction', turnId: 't2', status: 'cancelled' },
    { id: 'c1', type: 'contextCompaction', turnId: 't2', status: 'stopped' },
    { id: 'c1', type: 'contextCompaction', turnId: 't2', status: 'completed', [connectionInterrupted]: true },
  ]) {
    const items = [...baseItems, badCompaction];
    const { messages } = turnMessages(items, { turnErrors: badCompaction.status === 'failed' ? { t2: { message: 'compact failed' } } : null });
    assert.equal(messages.some((m) => m.type === 'system' && m.subtype === 'compact_boundary'), false, `status=${badCompaction.status} must not emit compact_boundary`);
    const tail = codeTurnTail({ items, latestPromptId: 'u1', turnErrors: badCompaction.status === 'failed' ? { t2: { message: 'compact failed' } } : null });
    assert.equal(tail.compactedSincePlan, false);
    assert.equal(tail.planCutShort, true);
  }

  // Successful compaction still emits compact_boundary.
  const okItems = [...baseItems, { id: 'c-ok', type: 'contextCompaction', turnId: 't2', status: 'completed', preTokens: 12000 }];
  const okMsgs = turnMessages(okItems, {});
  assert.equal(okMsgs.messages.some((m) => m.type === 'system' && m.subtype === 'compact_boundary'), true);
  const okTail = codeTurnTail({ items: okItems, latestPromptId: 'u1' });
  assert.equal(okTail.compactedSincePlan, true);
});

// ============================================================================
// 4. GUI-R4-05
// ============================================================================
test('GUI-R4-05: disconnected session hides wrap_up next-action buttons while keeping cut-short plan visible', () => {
  const isPlanReview = () => false;
  assert.deepEqual(
    TurnBoxUi.codeTurnBoxRegionProps({ items: [], running: false, shownApprovals: [], isPlanReview, archived: false }),
    { isResponding: false, latestPromptId: undefined, composerVisible: true, isPlanApproval: false, isReadOnly: false },
  );
  assert.equal(
    TurnBoxUi.codeTurnBoxRegionProps({ items: [], running: false, shownApprovals: [], isPlanReview, archived: false, connected: false }).connected,
    false,
  );

  const wrapItems = [
    { id: 'u1', type: 'userMessage', turnId: 't1', content: [{ type: 'text', text: 'Ship it' }] },
    {
      id: 'w1',
      type: 'mcpToolCall',
      server: 'code_desktop',
      tool: 'wrap_up',
      arguments: {
        recap: 'Everything is patched and tested.',
        ask: 'Proceed to deploy?',
        actions: [{ label: 'Deploy now', message: 'Deploy the release now' }],
      },
      status: 'completed',
      turnId: 't1',
      result: { content: [{ type: 'text', text: 'ok' }] },
    },
  ];
  const connectedState = { ...emptyState, connected: true, items: { P: wrapItems } };
  const disconnectedState = { ...emptyState, connected: false, items: { P: wrapItems } };

  const renderBox = (state, connected) => {
    let host;
    function Capture() {
      host = TurnBoxUi.useCodeTurnBoxHost({ state, planMarks: {}, requestOwner: () => 'P', currentId: 'P', connected, onSend: async () => true });
      return null;
    }
    renderToStaticMarkup(h(Capture));
    const html = renderToStaticMarkup(
      h(TurnBoxAdapters.TurnBoxHost.Provider, { value: host },
        h(TurnBoxUi.SourceTurnBoxMount, {
          host,
          scope: TurnBoxUi.createTurnBoxScope(),
          placement: { slotEl: null, placeable: true },
          sessionRef: { id: 'P', type: 'local' },
          isResponding: false,
          latestPromptId: 'u1',
          connected,
          composerRef: { current: null },
          hasComposerDraft: () => false,
        })),
    );
    return { host, html };
  };

  const online = renderBox(connectedState, true);
  assert.ok(online.html.includes('Deploy now'), 'online wrap_up action button must render');
  assert.equal(typeof online.host.send, 'function');

  const offline = renderBox(disconnectedState, false);
  assert.equal(offline.html.includes('Deploy now'), false, 'offline must hide wrap_up action buttons');
  assert.equal(offline.host.send, undefined);

  assert.match(mainSrc, /connected:\s*boot\?\.connected !== false/);
  assert.match(mainSrc, /connected=\{boot\?\.connected !== false\}/);
});

// ============================================================================
// 5. GUI-R4-07
// ============================================================================
test('GUI-R4-07: disconnected sub-agent is not disguised as completed in transcript and shows Disconnected in Tasks', () => {
  let s = reduce(emptyState, ev('item/completed', {
    threadId: 'P',
    turnId: 't1',
    item: {
      id: 'sp1',
      type: 'collabAgentToolCall',
      tool: 'spawnAgent',
      description: 'Audit parser',
      receiverThreadIds: ['child-1'],
      agentsStates: { 'child-1': { status: 'running' } },
      status: 'completed',
    },
  }));
  s = reduce(s, ev('turn/started', { threadId: 'child-1', turn: { id: 'ct1' } }));
  s = reduce(s, { event: { kind: 'connection', connected: false } });
  assert.equal(s.agentLifecycle['child-1'].status, 'unknown');

  // codeSubagents must not drop unknown (maps to stopped so completed spawn ack cannot pose as completed).
  const subs = codeSubagents(s.items.P, (item) => agentAggregateView(s, item));
  assert.equal(subs.get('sp1')?.status, 'stopped');

  // backgroundTasks marks disconnected unknown agent with disconnected: true; TaskCard renders Disconnected badge.
  const tasks = backgroundTasks(s, 'P', { connected: false });
  assert.equal(tasks[0].status, 'unknown');
  assert.equal(tasks[0].disconnected, true);
  assert.deepEqual(Object.keys(taskSections(tasks)), ['running', 'finished']);
  const html = renderToStaticMarkup(h(BgTasksUi.TaskCard, { task: tasks[0], sessionId: 'P', expanded: false, stopping: false, onStop: () => {}, onOpen: () => {}, onToggle: () => {} }));
  assert.match(stripTags(html), /Disconnected/);
});

// ============================================================================
// 6. GUI-R4-08
// ============================================================================
test('GUI-R4-08: settled/interrupted TodoWrite (update_steps/write_todos) normalizes in_progress to pending in transcript entries', () => {
  const items = [
    { id: 'u1', type: 'userMessage', turnId: 't1', content: [{ type: 'text', text: 'Plan' }] },
    {
      id: 'td1',
      type: 'dynamicToolCall',
      namespace: null,
      tool: 'update_steps',
      turnId: 't1',
      status: 'completed',
      arguments: {
        steps: [
          { title: 'Done step', status: 'done' },
          { title: 'Stuck step', status: 'in_progress' },
        ],
      },
    },
  ];

  // Active responding turn preserves in_progress.
  const activeEntries = codeTranscriptEntries(items, { responding: true, activeTurnId: 't1' });
  const activeTodo = activeEntries.find((e) => e.author === 'assistant').items.find((i) => i.kind === 'tools').tools[0];
  assert.equal(activeTodo.input.todos[1].status, 'in_progress');

  // Settled / interrupted / disconnected turn converts in_progress -> pending.
  const settledEntries = codeTranscriptEntries(items, { responding: false, activeTurnId: null });
  const settledTodo = settledEntries.find((e) => e.author === 'assistant').items.find((i) => i.kind === 'tools').tools[0];
  assert.deepEqual(settledTodo.input.todos.map((t) => t.status), ['completed', 'pending']);

  // Earlier turn while a newer turn t2 is responding also converts in_progress -> pending.
  const newerTurnEntries = codeTranscriptEntries(items, { responding: true, activeTurnId: 't2' });
  const olderTodo = newerTurnEntries.find((e) => e.author === 'assistant').items.find((i) => i.kind === 'tools').tools[0];
  assert.equal(olderTodo.input.todos[1].status, 'pending');
});

test('GUI-R4-08b: superseded TodoWrite in the same active turn stops spinning after a newer TodoWrite, update_plan, or wrap_up', () => {
  const user = { id: 'u1', type: 'userMessage', turnId: 't1', content: [{ type: 'text', text: 'Build app' }] };
  const td1 = {
    id: 'td1',
    type: 'dynamicToolCall',
    namespace: null,
    tool: 'update_steps',
    turnId: 't1',
    status: 'completed',
    arguments: {
      steps: [
        { title: 'Scaffold project', status: 'in_progress' },
        { title: 'Build store', status: 'pending' },
      ],
    },
  };
  const td2 = {
    id: 'td2',
    type: 'dynamicToolCall',
    namespace: null,
    tool: 'update_steps',
    turnId: 't1',
    status: 'completed',
    arguments: {
      steps: [
        { title: 'Scaffold project', status: 'done' },
        { title: 'Build store', status: 'in_progress' },
      ],
    },
  };
  const msg = { id: 'm1', type: 'agentMessage', turnId: 't1', text: 'Moving to step 2.' };
  const updatePlan = {
    id: 'up1',
    type: 'mcpToolCall',
    server: 'code_desktop',
    tool: 'update_plan',
    turnId: 't1',
    status: 'completed',
    arguments: { advance: true },
  };
  const failedPlan = { ...updatePlan, id: 'up-fail', status: 'failed' };
  const wrapUp = {
    id: 'wu1',
    type: 'mcpToolCall',
    server: 'code_desktop',
    tool: 'wrap_up',
    turnId: 't1',
    status: 'completed',
    arguments: { recap: 'Done.' },
  };

  // 1. Two update_steps in the same active turn: earlier td1 normalizes in_progress -> pending, latest td2 stays in_progress.
  const twoSteps = codeTranscriptEntries([user, td1, msg, td2], { responding: true, activeTurnId: 't1' });
  const toolGroups = twoSteps.find((e) => e.author === 'assistant').items.filter((i) => i.kind === 'tools');
  assert.deepEqual(toolGroups[0].tools[0].input.todos.map((t) => t.status), ['pending', 'pending']);
  assert.deepEqual(toolGroups[1].tools[0].input.todos.map((t) => t.status), ['completed', 'in_progress']);

  // 2. update_steps followed by mcp_code_desktop_update_plan (stripped by withTurnBoxRows): td1 stops spinning, stable clone identity.
  const rowsA = withTurnBoxRows([user, td1, msg, updatePlan], new Map());
  const rowsB = withTurnBoxRows([user, td1, msg, updatePlan], new Map());
  assert.equal(rowsA.length, 3, 'update_plan is stripped by withTurnBoxRows');
  assert.equal(rowsA[1], rowsB[1], 'superseded TodoWrite clone preserves === identity across renders');
  const afterUpdatePlan = codeTranscriptEntries(rowsA, { responding: true, activeTurnId: 't1' });
  const td1AfterPlan = afterUpdatePlan.find((e) => e.author === 'assistant').items.find((i) => i.kind === 'tools').tools[0];
  assert.deepEqual(td1AfterPlan.input.todos.map((t) => t.status), ['pending', 'pending']);

  // 3. Failed later update_plan does NOT supersede td1.
  const rowsFailed = withTurnBoxRows([user, td1, msg, failedPlan], new Map());
  const afterFailedPlan = codeTranscriptEntries(rowsFailed, { responding: true, activeTurnId: 't1' });
  const td1AfterFailed = afterFailedPlan.find((e) => e.author === 'assistant').items.find((i) => i.kind === 'tools').tools[0];
  assert.equal(td1AfterFailed.input.todos[0].status, 'in_progress');

  // 4. wrap_up after td1 also supersedes td1.
  const rowsWrap = withTurnBoxRows([user, td1, wrapUp], new Map());
  const afterWrap = codeTranscriptEntries(rowsWrap, { responding: true, activeTurnId: 't1' });
  const td1AfterWrap = afterWrap.find((e) => e.author === 'assistant').items.find((i) => i.kind === 'tools').tools[0];
  assert.deepEqual(td1AfterWrap.input.todos.map((t) => t.status), ['pending', 'pending']);
});

// ============================================================================
// 7. TR-STAT-01
// ============================================================================
test('TR-STAT-01: connectionInterrupted tools report unknown (not interrupted) in sdkToolStatus, ToolRun and CodeTranscript', () => {
  const cmd = {
    id: 'c1',
    type: 'commandExecution',
    turnId: 't1',
    command: 'npm test',
    status: 'interrupted',
    [connectionInterrupted]: true,
    [ViteItemObs.connectionInterrupted]: true,
  };
  assert.equal(commandRowState(cmd), 'unknown');
  const st = sdkToolStatus(cmd);
  assert.deepEqual(st, { status: 'unknown', isError: false, unknown: true });
  assert.equal(st.interrupted, undefined);

  const [tool] = sdkTools(cmd);
  assert.equal(tool.status, 'unknown');
  assert.equal(tool.unknown, true);
  assert.equal(tool.toolUseResult?.interrupted, false);

  // SourceToolRun renders Status unavailable badge with data-tool-status="unknown".
  const runHtml = renderToStaticMarkup(h(ToolRowsUi.SourceToolRun, { items: [cmd], host: { sessionKey: 'P' } }));
  assert.match(runHtml, /data-tool-status="unknown"/);
  assert.match(stripTags(runHtml), /Status unavailable/);

  // SourceCodeTranscript renders Status unavailable in CodeToolExtras.
  const codeHtml = renderToStaticMarkup(h(CodeTranscriptUi.SourceCodeTranscript, {
    sessionId: 'P',
    items: [{ id: 'u1', type: 'userMessage', turnId: 't1', content: [{ type: 'text', text: 'Run' }] }, cmd],
  }));
  assert.match(codeHtml, /data-tool-status="unknown"/);
  assert.match(stripTags(codeHtml), /Status unavailable/);

  // Reconnect reloads current session when disconnected unknown items exist.
  assert.match(mainSrc, /hasDisconnectUnknown[\s\S]*openSession\(target,\s*\{\s*retry:\s*true\s*\}\)/);
});

// ============================================================================
// 8. TR-STAT-02
// ============================================================================
test('TR-STAT-02: disconnected unknown sub-agent renders unknown in SourceToolGroup and Status unavailable in SourceAgentTool', () => {
  const spawn = {
    id: 'sp1',
    type: 'collabAgentToolCall',
    tool: 'spawnAgent',
    turnId: 't1',
    description: 'Check logs',
    receiverThreadIds: ['c1'],
    agentsStates: { c1: { status: 'running' } },
    status: 'completed',
  };
  const state = {
    ...emptyState,
    connected: false,
    items: { P: [spawn] },
    agentLifecycle: { c1: { status: 'unknown', observedAt: 100, completedObservedAt: null } },
  };
  const groupHtml = renderToStaticMarkup(h(ToolGroupUi.SourceToolGroup, {
    item: { id: 'g1', toolGroup: [spawn, { id: 'r1', type: 'commandExecution', turnId: 't1', command: 'ls', status: 'completed' }] },
    renderItem: () => null,
    agentContext: { state, onOpen: () => {} },
    sessionKey: 'P',
  }));
  assert.match(groupHtml, /data-group-state="unknown"/);
  assert.match(stripTags(groupHtml), /Status unavailable/);

  const agentHtml = renderToStaticMarkup(h(AgentUi.SourceAgentTool, {
    item: spawn,
    context: { state, onOpen: () => {} },
  }));
  assert.match(agentHtml, /data-agent-state="unknown"/);
  assert.match(stripTags(agentHtml), /Status unavailable/);
});

// ============================================================================
// 9. TR-STAT-03
// ============================================================================
test('TR-STAT-03: agentAggregateView aggregates multi-worker swarm status, toolCallCount and heartbeat across all targets', () => {
  const swarmCall = {
    id: 'sw1',
    type: 'collabAgentToolCall',
    tool: 'spawnAgent',
    turnId: 't1',
    description: 'Audit modules',
    receiverThreadIds: ['w1', 'w2', 'w3'],
    agentsStates: { w1: { status: 'completed' }, w2: { status: 'running' }, w3: { status: 'completed' } },
    status: 'completed',
  };
  const state = {
    ...emptyState,
    threads: {
      w1: { id: 'w1', agentNickname: 'auditor-1', model: 'gemini-3-flash' },
      w2: { id: 'w2', agentNickname: 'auditor-2', model: 'gemini-3-pro' },
      w3: { id: 'w3', agentNickname: 'auditor-3', model: 'gemini-3-flash' },
    },
    active: { w2: 'turn-w2' },
    agentLifecycle: {
      w1: { status: 'completed' },
      w2: { status: 'running' },
      w3: { status: 'completed' },
    },
    items: {
      P: [swarmCall],
      w1: [{ id: 't1', type: 'commandExecution', command: 'ls', status: 'completed' }, { id: 't2', type: 'commandExecution', command: 'pwd', status: 'completed' }],
      w2: [{ id: 't3', type: 'commandExecution', command: 'rg foo', commandActions: [{ type: 'search', query: 'foo' }], status: 'inProgress' }],
      w3: [{ id: 't4', type: 'fileChange', changes: [{ path: 'a.js', kind: 'update', diff: '' }], status: 'completed' }],
    },
  };

  // Worker 1 completed, worker 2 running -> aggregate must be running with total 4 tool calls and worker 2's heartbeat.
  const agg = agentAggregateView(state, swarmCall);
  assert.equal(agg.status, 'running');
  assert.equal(agg.toolCallCount, 4);
  assert.equal(agg.latestToolName, 'Grep');
  assert.equal(agg.model, 'gemini-3-pro');

  const subs = codeSubagents(state.items.P, (item) => agentAggregateView(state, item));
  assert.equal(subs.get('sw1')?.status, 'running');
  assert.equal(subs.get('sw1')?.activity?.toolCallCount, 4);
  assert.equal(subs.get('sw1')?.activity?.latestToolName, 'Grep');

  // Priority check: unknown > failed > stopped > completed.
  const stateUnknown = { ...state, active: {}, agentLifecycle: { w1: { status: 'completed' }, w2: { status: 'unknown' }, w3: { status: 'failed' } } };
  assert.equal(agentAggregateView(stateUnknown, swarmCall).status, 'unknown');
  const stateFailed = { ...state, active: {}, agentLifecycle: { w1: { status: 'completed' }, w2: { status: 'stopped' }, w3: { status: 'failed' } } };
  assert.equal(agentAggregateView(stateFailed, swarmCall).status, 'failed');
  assert.match(mainSrc, /agentAggregateView\(state,\s*item\)/);
});

// ============================================================================
// 10. TR-STAT-04
// ============================================================================
test('TR-STAT-04: SourceTasksPane reloads on running->terminal transition and sub-agent CodeTranscript renders turnErrors', async () => {
  await withMountedDom(async ({ container, root }) => {
    const loads = [];
    const spawn = {
      id: 'sp1',
      type: 'collabAgentToolCall',
      tool: 'spawnAgent',
      receiverThreadIds: ['child-1'],
      agentsStates: { 'child-1': { status: 'running' } },
      status: 'completed',
    };
    const makeState = (status) => ({
      ...emptyState,
      approvalConnectionEpoch: 1,
      threads: { 'child-1': { id: 'child-1', agentNickname: 'worker-1' } },
      active: status === 'running' ? { 'child-1': 'ct1' } : {},
      agentLifecycle: { 'child-1': { status } },
      items: { P: [spawn], 'child-1': [{ id: 'm1', type: 'agentMessage', text: 'Working...' }] },
    });
    const views = [{ kind: 'subagent', threadId: 'child-1', toolId: 'sp1', ownerId: 'P', description: 'worker-1' }];
    const onLoad = async (tid) => { loads.push(tid); };

    // Initial open while running -> 1 load.
    await act(async () => {
      root.render(h(AgentUi.SourceTasksPane, { state: makeState('running'), sessionId: 'P', views, onLoad, renderItem: () => null }));
    });
    assert.deepEqual(loads, ['child-1']);

    // Transition running -> completed (Round 1 finishes) -> triggers 2nd load.
    await act(async () => {
      root.render(h(AgentUi.SourceTasksPane, { state: makeState('completed'), sessionId: 'P', views, onLoad, renderItem: () => null }));
    });
    assert.deepEqual(loads, ['child-1', 'child-1']);

    // Wake up Round 2 (completed -> running) -> no extra load yet.
    await act(async () => {
      root.render(h(AgentUi.SourceTasksPane, { state: makeState('running'), sessionId: 'P', views, onLoad, renderItem: () => null }));
    });
    assert.deepEqual(loads, ['child-1', 'child-1']);

    // Round 2 finishes (running -> failed) -> triggers 3rd load.
    await act(async () => {
      root.render(h(AgentUi.SourceTasksPane, { state: makeState('failed'), sessionId: 'P', views, onLoad, renderItem: () => null }));
    });
    assert.deepEqual(loads, ['child-1', 'child-1', 'child-1']);
    assert.ok(container.textContent.includes('worker-1'));
  });

  // Verify main.jsx forwards turnErrors and turnTimes to sub-agent SourceCodeTranscript.
  assert.match(mainSrc, /<SourceCodeTranscript sessionId=\{childId\}[\s\S]*?turnErrors=\{rendererTurnErrors\(state\.turnErrors\?\.\[childId\], state\.turnErrorAt\?\.\[childId\]\)\}[\s\S]*?turnTimes=\{state\.turnTimes\?\.\[childId\] \?\? null\}/);
});

// ============================================================================
// 11. TR-STAT-06
// ============================================================================
test('TR-STAT-06: requestUserInput enters pendingUserInputItemIds and Antigravity ask_question is mapped to AskUserQuestion', () => {
  const approvals = [
    { id: 'r1', method: 'item/tool/requestUserInput', params: { threadId: 'P', itemId: 'ask-1', questions: [{ id: 'q1', question: 'Which option?' }] } },
    { id: 'r2', method: 'item/commandExecution/requestApproval', params: { threadId: 'P', itemId: 'cmd-1' } },
  ];
  const ids = pendingUserInputItemIds(approvals);
  assert.deepEqual([...ids], ['ask-1']);
  assert.match(mainSrc, /\.\.\.pendingUserInputItemIds\(approvals\)/);

  const askItem = {
    id: 'ask-1',
    type: 'dynamicToolCall',
    namespace: null,
    tool: 'ask_question',
    status: 'inProgress',
    arguments: { questions: [{ id: 'q1', header: 'Env', question: 'Which environment?' }] },
  };
  assert.equal(sdkToolName(askItem), 'AskUserQuestion');
  assert.deepEqual(sdkToolStatus(askItem, ids.has(askItem.id)), { status: 'awaiting_approval' });
  assert.equal(commandRowState(askItem, ids.has(askItem.id)), 'blocked');
  assert.deepEqual(genericToolLabel(askItem, 'blocked'), { label: 'Asking', meta: 'Env' });
  assert.equal(genericToolBody(askItem, 'blocked'), 'questions');

  const answered = {
    ...askItem,
    status: 'completed',
    contentItems: [{ type: 'inputText', text: JSON.stringify({ answers: [{ id: 'q1', selected: ['Production'] }] }) }],
  };
  assert.deepEqual(genericToolLabel(answered, 'done'), { label: 'Asked', meta: 'Env' });
  assert.deepEqual(questionAnswers(answered, 'done'), [{ question: 'Which environment?', answer: 'Production' }]);
});

// ============================================================================
// 12. TR-STAT-08
// ============================================================================
test('TR-STAT-08: file-tool-model classifies update_steps/write_todos, handles empty fileChange, and filters denied/stopped/disconnected counts', () => {
  const todoPres = fileGroupPresentation([
    { id: 'a1', type: 'dynamicToolCall', namespace: null, tool: 'update_steps', status: 'completed' },
    { id: 'a2', type: 'dynamicToolCall', namespace: null, tool: 'write_todos', status: 'completed' },
  ]);
  assert.equal(todoPres.label, 'Updated todos');

  const emptyChangeOk = fileGroupPresentation([{ id: 'fc1', type: 'fileChange', changes: [], status: 'completed' }]);
  assert.equal(emptyChangeOk.label, 'Edited a file');
  assert.equal(emptyChangeOk.segments[0].isError, false);

  const emptyChangeFail = fileGroupPresentation([{ id: 'fc2', type: 'fileChange', changes: [], status: 'failed' }]);
  assert.equal(emptyChangeFail.segments[0].isError, true);
  assert.match(emptyChangeFail.label, /1 failed/);

  const diff = '@@ -1,1 +1,2 @@\n-old\n+new1\n+new2\n';
  const mk = (id, status, extra = {}) => ({ id, type: 'fileChange', status, changes: [{ path: `${id}.js`, kind: 'update', diff }], ...extra });
  const counts = fileRunCounts([
    mk('ok', 'completed'),
    mk('d1', 'denied'),
    mk('s1', 'stopped'),
    mk('c1', 'cancelled'),
    mk('c2', 'canceled'),
    mk('u1', 'completed', { [connectionInterrupted]: true }),
  ]);
  assert.deepEqual(counts, { added: 2, removed: 1 });
});

// ============================================================================
// 13. TR-STAT-09
// ============================================================================
test('TR-STAT-09: task_event defers during streaming turn to protect withStreamTail and same-second turns do not steal tasks', () => {
  const items = [
    { id: 'u1', type: 'userMessage', turnId: 't1', content: [{ type: 'text', text: 'start bg' }] },
    { id: 'c1', type: 'commandExecution', turnId: 't1', processId: 'p1', status: 'completed', command: 'npm run watch' },
    { id: 'u2', type: 'userMessage', turnId: 't2', content: [{ type: 'text', text: 'next' }] },
    { id: 'm2', type: 'agentMessage', turnId: 't2', text: 'Streaming reply...' },
  ];
  // Same-second truncation: t1 and t2 both started in Unix second 100; bg task from t1 ended at 100400ms.
  const sameSec = backgroundTaskEventsByTurn(
    [{ id: 'bash:c1', kind: 'bash', itemId: 'c1', status: 'failed', description: 'watch', startedAt: 100100, completedAt: 100400 }],
    { items, turnTimes: { t1: { startedAt: 100 }, t2: { startedAt: 100 } }, backgroundItemIds: new Set(['c1']) },
  );
  assert.deepEqual([...sameSec.keys()], ['t1'], 'same-second later turn must not steal earlier turn task');

  // Later second (t2 started at 200, task completed at 250000ms) lands on t2.
  const crossTurn = backgroundTaskEventsByTurn(
    [{ id: 'bash:c1', kind: 'bash', itemId: 'c1', status: 'failed', description: 'watch', startedAt: 100100, completedAt: 250000 }],
    { items, turnTimes: { t1: { startedAt: 100 }, t2: { startedAt: 200 } }, backgroundItemIds: new Set(['c1']) },
  );
  assert.deepEqual([...crossTurn.keys()], ['t2']);

  // While t2 is actively streaming, codeTranscriptEntries must not append task_event after streaming text m2.
  const streamingEntries = codeTranscriptEntries(items, { responding: true, activeTurnId: 't2', taskEvents: crossTurn });
  const t2Entry = streamingEntries.at(-1);
  assert.equal(t2Entry.items.at(-1).kind, 'text');
  const tailed = withStreamTail(streamingEntries, 'm2');
  assert.notEqual(tailed, streamingEntries, 'withStreamTail must succeed when text stays at tail');

  // Once t2 settles, task_event lands at t2's tail.
  const settledEntries = codeTranscriptEntries(items, { responding: false, activeTurnId: null, taskEvents: crossTurn });
  assert.equal(settledEntries.at(-1).items.at(-1).kind, 'task_event');
});

// ============================================================================
// 14. R4-WFP-01
// ============================================================================
test('R4-WFP-01: retry attempt resets activeTools, clears stale retryAt, and workflowTask prevents false stalled in WorkflowTaskCard', () => {
  let run = { id: 'w1', status: 'running', startedAt: 1000, workflowProgress: [] };
  run = workflowEvent(run, { type: 'start', id: 'a1', label: 'Worker', progressSupported: true }, 1000);
  run = workflowEvent(run, { type: 'progress', id: 'a1', activeTools: 2, attempt: 1, retryAt: 5000 }, 2000);
  assert.equal(run.workflowProgress[0].activeTools, 2);
  assert.equal(run.workflowProgress[0].retryAt, 5000);

  // New attempt without activeTools must reset activeTools to 0 and clear stale retryAt.
  run = workflowEvent(run, { type: 'progress', id: 'a1', attempt: 2 }, 6000);
  assert.equal(run.workflowProgress[0].activeTools, 0);
  assert.equal(run.workflowProgress[0].retryAt, undefined);

  // workflowTask adapter omits lastProgressAt when activeTools > 0 or progressSupported === false so c62da1b56 does not report stalled.
  const longToolTask = FeedAdapters.workflowTask({
    id: 'w-tool',
    status: 'running',
    startedAt: 1000,
    workflowProgress: [
      { type: 'workflow_agent', index: 1, id: 'a1', label: 'Busy tool', state: 'progress', activeTools: 1, lastProgressAt: 1000 },
      { type: 'workflow_agent', index: 2, id: 'a2', label: 'No telemetry', state: 'progress', progressSupported: false, lastProgressAt: 1000 },
      { type: 'workflow_agent', index: 3, id: 'a3', label: 'Truly idle', state: 'progress', activeTools: 0, progressSupported: true, lastProgressAt: 1000 },
    ],
  }, 'call-1');
  const summary = WorkflowV4.at(longToolTask.workflowProgress, { now: 200000, settled: false, taskStopped: false });
  assert.equal(summary.counts.stalled, 1, 'only the truly idle agent should stall');
  assert.equal(summary.counts.running, 3);
});

// ============================================================================
// 15. R4-WFP-03
// ============================================================================
test('R4-WFP-03: stopped workflow strips synthetic Stopped before completion error in WorkflowTaskCard while preserving real errors', () => {
  const stoppedRun = {
    id: 'w-stop',
    status: 'stopped',
    name: 'Audit',
    startedAt: 1000,
    completedAt: 5000,
    workflowProgress: [
      { type: 'workflow_phase', index: 0, title: 'Scan' },
      { type: 'workflow_agent', index: 1, id: 'a1', label: 'Stopped agent', state: 'error', error: 'Stopped before completion', phaseIndex: 0, phaseTitle: 'Scan' },
    ],
  };
  const task = FeedAdapters.workflowTask(stoppedRun, 'call-stop');
  assert.equal(task.workflowProgress[1].error, undefined);
  // Original run must stay unmutated for workflowPhases compatibility.
  assert.equal(stoppedRun.workflowProgress[1].error, 'Stopped before completion');

  const summary = WorkflowV4.at(task.workflowProgress, { settled: true, taskStopped: true });
  assert.equal(summary.counts.error, 0);
  assert.equal(summary.counts.stopped, 1);

  const cardHtml = renderToStaticMarkup(h(WorkflowUi.SourceWorkflowTask, {
    task: { id: 'workflow:w-stop', kind: 'workflow', run: stoppedRun },
    sessionId: 'P',
    onStop: async () => {},
  }));
  assert.match(stripTags(cardHtml), /Stopped/);
  assert.doesNotMatch(stripTags(cardHtml), /\|Error\|/);

  // Real error in a stopped workflow must still be classified as error.
  const mixedTask = FeedAdapters.workflowTask({
    ...stoppedRun,
    workflowProgress: [
      { type: 'workflow_agent', index: 1, id: 'a1', label: 'Interrupted', state: 'error', error: 'Stopped before completion' },
      { type: 'workflow_agent', index: 2, id: 'a2', label: 'Real fail', state: 'error', error: 'Upstream 500' },
    ],
  }, 'call-mixed');
  const mixedSummary = WorkflowV4.at(mixedTask.workflowProgress, { settled: true, taskStopped: true });
  assert.equal(mixedSummary.counts.stopped, 1);
  assert.equal(mixedSummary.counts.error, 1);
});

// ============================================================================
// 16. R4-PLAN-03
// ============================================================================
test('R4-PLAN-03: disconnect clears TurnBox waiting approvals, PlanPane clears comments on doc change and resets selection on canAdd=false, PlanCard clears on reject', async () => {
  // 1) TurnBoxHost ignores stale approvals when disconnected.
  const req = { id: 'req1', method: 'item/commandExecution/requestApproval', params: { threadId: 'P', itemId: 'c1' } };
  let hostOnline, hostOffline;
  function Probe({ state, connected, out }) {
    out.host = TurnBoxUi.useCodeTurnBoxHost({ state, planMarks: {}, requestOwner: () => 'P', currentId: 'P', connected });
    return null;
  }
  const boxA = {}, boxB = {};
  renderToStaticMarkup(h(Probe, { state: { ...emptyState, connected: true, approvals: [req] }, connected: true, out: boxA }));
  renderToStaticMarkup(h(Probe, { state: { ...emptyState, connected: false, approvals: [req] }, connected: false, out: boxB }));
  hostOnline = boxA.host;
  hostOffline = boxB.host;
  assert.equal(hostOnline.awaitsRequest('P'), true);
  assert.equal(hostOffline.awaitsRequest('P'), false);
  assert.equal(hostOffline.hasPendingRequest('P'), false);

  // 2) PlanPane clears stale comments on document replacement for the same session, and preserves comments present at mount.
  const viteComments = ViteInlineComments.planCommentsStore;
  viteComments.clear('plan-s1');
  viteComments.add('plan-s1', { quote: 'Old step', text: 'Change this', startOffset: 0, endOffset: 8 });
  await withMountedDom(async ({ root }) => {
    await act(async () => {
      root.render(h(PlanPaneUi.SourcePlanPane, { sessionId: 'plan-s1', document: 'Old step details', commentsEnabled: true }));
    });
    assert.equal(viteComments.get('plan-s1').length, 1, 'initial mount keeps pre-existing comments');

    await act(async () => {
      root.render(h(PlanPaneUi.SourcePlanPane, { sessionId: 'plan-s1', document: 'Brand new plan v2', commentsEnabled: true }));
    });
    assert.equal(viteComments.get('plan-s1').length, 0, 'replacing plan document clears stale comments');
  });

  // 3) PlanCard clears comments on reject too (verified in source + behavior).
  const planCardSrc = fs.readFileSync(path.join(appRoot, 'src/source-plan-card.jsx'), 'utf8');
  assert.match(planCardSrc, /action === "accept" \|\| action === "reject"\)\)\s*planCommentsStore\.clear\(threadId\)/);
  const planPaneSrc = fs.readFileSync(path.join(appRoot, 'src/source-plan-pane.jsx'), 'utf8');
  assert.match(planPaneSrc, /if \(!canAdd && modeRef\.current === "selection"\)/);
  assert.match(planPaneSrc, /if \(!canAdd\) \{ dismiss\(\); return; \}/);
  assert.match(mainSrc, /planReviewPending = \(id\) => !!id && boot\?\.connected !== false && state\.connected !== false/);
});

// ============================================================================
// 17. R4-QUEUE-01
// ============================================================================
test('R4-QUEUE-01: Antigravity disables Send now / turn/steer while keeping Edit/Cancel/Reorder', () => {
  assert.equal(canSteerCore({ id: 'antigravity' }), false);
  assert.equal(canSteerCore({ id: 'codex' }), true);
  assert.equal(canSteerCore({ id: 'custom', capabilities: { unsupportedMethods: ['turn/steer'] } }), false);
  assert.equal(canSteerCore({ id: 'custom', capabilities: { steer: false } }), false);
  assert.equal(canSteerCore({ id: 'antigravity', capabilities: { steer: true } }), true);

  const queue = { threadId: 'P', entries: [{ id: 'q1', preview: 'Follow up', input: [{ type: 'text', text: 'Follow up' }] }], lockedIds: [] };
  assert.equal(canSendNow(queue, 'q1', { turnId: 't1', connected: true, steerable: true }), true);
  assert.equal(canSendNow(queue, 'q1', { turnId: 't1', connected: true, steerable: false }), false);

  const withoutSteer = renderToStaticMarkup(h(QueuedUi.SourceQueuedMessages, {
    entries: queue.entries,
    onCancel: () => {},
    onEdit: () => {},
    onSteer: undefined,
  }));
  assert.equal(withoutSteer.includes('Send now'), false, 'non-steerable core must not expose Send now');
  assert.match(mainSrc, /const steerSupported = canSteerCore\(boot\?\.core\)/);
  assert.match(mainSrc, /onSteer=\{running && steerSupported \? queueSteer : undefined\}/);
});

// ============================================================================
// 18. R4-ERR-01
// ============================================================================
test('R4-ERR-01: Gemini contextWindowExceeded renders non-retryable Context window full + Compact card and rendererTurnErrorText resists wrong embedded status', () => {
  // Wrong embedded status (400 in message while canonical status is 401/529) must still prefix canonical status.
  const authText = TurnErrorUi.rendererTurnErrorText({ message: 'HTTP 400 Bad Request: invalid token', codexErrorInfo: 'unauthorized' }, 401);
  assert.match(authText, /^API Error: 401 /);
  const sameText = TurnErrorUi.rendererTurnErrorText({ message: 'HTTP 400 Bad Request', codexErrorInfo: 'badRequest' }, 400);
  assert.equal(sameText, 'HTTP 400 Bad Request');

  // Code transcript routes contextWindowExceeded to host official SourceTurnError card (Compact session, no Try again).
  const turnErrors = TurnErrorUi.rendererTurnErrors({
    t1: { message: 'Prompt exceeds 1048576 token context window', codexErrorInfo: 'contextWindowExceeded' },
  });
  assert.equal(turnErrors.t1.category, 'context_length');
  // Enumerable keys remain clean for existing deepEqual assertions.
  assert.deepEqual(Object.keys(turnErrors.t1), ['message']);

  const html = renderToStaticMarkup(h(CodeTranscriptUi.SourceCodeTranscript, {
    sessionId: 'gem-1',
    items: [
      { id: 'u1', type: 'userMessage', turnId: 't1', content: [{ type: 'text', text: 'Big prompt' }] },
      { id: 'm1', type: 'agentMessage', turnId: 't1', text: 'Working' },
    ],
    turnErrors,
    host: { recovery: { readOnly: false, onRetry: () => {}, onCompact: () => {} } },
  }));
  const txt = stripTags(html);
  assert.match(txt, /Your context window is full/);
  assert.match(txt, /Compact session/);
  assert.doesNotMatch(txt, /Try sending your message again/);
  assert.doesNotMatch(html, />Try again</);
  assert.match(mainSrc, /describeTurnError\(state\.turnErrors\?\.\[current\]\?\.\[turnId\]\)\.retryHelps/);
});

// ============================================================================
// 19. R4-ERR-03
// ============================================================================
test('R4-ERR-03: SourceTurnError unlatches on blocked/failed retry, resets on new error, and passes canRetry to officialErrorFix', async () => {
  await withMountedDom(async ({ container, root }) => {
    let calls = 0;
    const findBtn = (label) => {
      const stack = [container];
      while (stack.length) {
        const node = stack.shift();
        if (node.tagName === 'BUTTON' && node.textContent.trim() === label) return node;
        if (node.childNodes) stack.push(...node.childNodes);
      }
      return null;
    };

    // (a) Retry returning { handled: false } must unlatch so Try again stays clickable.
    const err1 = { message: 'Temporary failure', codexErrorInfo: 'other' };
    await act(async () => {
      root.render(h(TurnErrorUi.SourceTurnError, {
        error: err1,
        turnId: 't1',
        onRetry: async () => { calls += 1; return { outcome: null, handled: false }; },
      }));
    });
    const btn1 = findBtn('Try again');
    assert.ok(btn1);
    await act(async () => { await reactProps(btn1).onClick(); });
    assert.equal(calls, 1);
    assert.ok(findBtn('Try again'), 'Try again must unlatch after handled:false');

    // (b) Retry that succeeds latches, and a new error object resets latched=false on the same key.
    await act(async () => {
      root.render(h(TurnErrorUi.SourceTurnError, {
        error: err1,
        turnId: 't1',
        onRetry: async () => { calls += 1; return { outcome: 'nudge', handled: true }; },
      }));
    });
    await act(async () => { await reactProps(findBtn('Try again')).onClick(); });
    assert.equal(calls, 2);
    assert.equal(findBtn('Try again'), null, 'Try again latches when handled:true');

    const err2 = { message: 'Second error on same key', codexErrorInfo: 'other' };
    await act(async () => {
      root.render(h(TurnErrorUi.SourceTurnError, {
        error: err2,
        turnId: 't1',
        onRetry: async () => { calls += 1; return { outcome: 'nudge', handled: true }; },
      }));
    });
    assert.ok(findBtn('Try again'), 'new error must reset latched state');
  });

  // (c) officialErrorFix receives canRetry (respecting limitReset.active and held) rather than raw !!onRetry:
  // on surface="item", usage-settings only shows beside an active Try again; when limitReset.active disables retry, usage-settings must not show.
  const lockedHtml = renderToStaticMarkup(h(TurnErrorUi.SourceTurnError, {
    error: { message: 'Usage limit reached', codexErrorInfo: 'usageLimitExceeded' },
    turnId: 'thread',
    official: true,
    officialSurface: 'item',
    onRetry: () => {},
    onViewUsage: () => {},
    limitReset: { active: true, label: 'Resets in 2h' },
  }));
  assert.doesNotMatch(lockedHtml, /data-error-fix="usage-settings"/);
  assert.doesNotMatch(lockedHtml, />Try again</);

  const unlockedHtml = renderToStaticMarkup(h(TurnErrorUi.SourceTurnError, {
    error: { message: 'Usage limit reached', codexErrorInfo: 'usageLimitExceeded' },
    turnId: 'thread',
    official: true,
    officialSurface: 'item',
    onRetry: () => {},
    onViewUsage: () => {},
    limitReset: { active: false, label: 'Limit reset' },
  }));
  assert.match(unlockedHtml, /data-error-fix="usage-settings"/);
  assert.match(unlockedHtml, />Try again</);
});

// ============================================================================
// 20. AGY-ADV-10
// ============================================================================
test('AGY-ADV-10: replaceHistory avoids duplicate relayed child tool rows and sharded swarm workers keep distinct names', () => {
  // 1) Relayed <childId>:<callId> replaced cleanly by settled delegateTurns <callId> when replaceHistory: true.
  const relayed = { id: 'child-1:call-9', type: 'commandExecution', turnId: 't1', command: 'rg bug', status: 'completed' };
  let s = reduce(emptyState, ev('item/completed', { threadId: 'child-1', turnId: 't1', item: relayed }));
  const baselineItems = s.items['child-1'];
  const replayed = { id: 'call-9', type: 'commandExecution', command: 'rg bug', status: 'completed' };
  s = reduce(s, {
    type: 'hydrate',
    id: 'child-1',
    thread: { id: 'child-1', status: { type: 'idle' }, turns: [{ id: 't1', status: 'completed', items: [replayed] }] },
    baselineItems,
    replaceHistory: true,
  });
  assert.deepEqual(s.items['child-1'].map((i) => i.id), ['call-9'], 'relayed duplicate must be replaced');
  assert.match(mainSrc, /const settled=!latestState\.current\.active\?\.\[id\][\s\S]*replaceHistory:true/);

  // 2) Sharded swarm add (multiple receiverThreadIds + shared description) keeps distinct worker names.
  const sharded = {
    id: 'sw-add',
    type: 'collabAgentToolCall',
    tool: 'spawnAgent',
    description: 'Audit files',
    receiverThreadIds: ['w1', 'w2'],
    agentsStates: { w1: { status: 'running' }, w2: { status: 'completed' } },
    status: 'completed',
  };
  assert.deepEqual(agentRowLabel(sharded, 'auditor-1', 'running'), { label: 'Running agent', name: 'auditor-1', described: false });
  assert.deepEqual(agentRowLabel(sharded, 'auditor-2', 'completed'), { label: 'Ran agent', name: 'auditor-2', described: false });

  // Single-target spawn keeps existing description-tensed behavior.
  const single = {
    id: 'sp-1',
    type: 'collabAgentToolCall',
    tool: 'spawnAgent',
    description: 'Audit files',
    receiverThreadIds: ['w1'],
    status: 'completed',
  };
  assert.deepEqual(agentRowLabel(single, 'auditor-1', 'completed'), { label: 'Audited files', name: null, described: true });
});

// ============================================================================
// 21. Round 4 regressions: SourceTurnError useState-only latch + codeDesktop/thread/updated reducer
// ============================================================================
test('R4 regressions: SourceTurnError uses only useState (no useRef/useEffect) and codeDesktop/thread/updated merges thread metadata', async () => {
  // 1) Minimal useState-only dispatcher (matching cowork-session-actions.test.mjs) renders SourceTurnError without throwing.
  const cells = [];
  let cursor = 0;
  const internals = React.__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE;
  const prevDispatcher = internals.H;
  internals.H = {
    useState(initial) {
      const i = cursor++;
      cells[i] ??= { value: typeof initial === 'function' ? initial() : initial };
      return [cells[i].value, (next) => { cells[i].value = typeof next === 'function' ? next(cells[i].value) : next; }];
    },
    useMemoCache(size) {
      const i = cursor++;
      cells[i] ??= { value: Array.from({ length: size }, () => Symbol.for('react.memo_cache_sentinel')) };
      return cells[i].value;
    },
  };
  try {
    const el = TurnErrorUi.SourceTurnError({
      error: { message: 'Temporary error', codexErrorInfo: 'other' },
      turnId: 't1',
      onRetry: () => {},
    });
    assert.ok(el);
  } finally {
    internals.H = prevDispatcher;
  }

  // 2) Stale rejected retry from err1 must not unlatch an active retry on err2.
  await withMountedDom(async ({ container, root }) => {
    const findBtn = (label) => {
      const stack = [container];
      while (stack.length) {
        const node = stack.shift();
        if (node.tagName === 'BUTTON' && node.textContent.trim() === label) return node;
        if (node.childNodes) stack.push(...node.childNodes);
      }
      return null;
    };
    let rejectFirst;
    const err1 = { message: 'First error', codexErrorInfo: 'other' };
    await act(async () => {
      root.render(h(TurnErrorUi.SourceTurnError, {
        error: err1,
        turnId: 't1',
        onRetry: () => new Promise((_, rej) => { rejectFirst = rej; }),
      }));
    });
    await act(async () => { void reactProps(findBtn('Try again')).onClick(); });
    assert.equal(findBtn('Try again'), null, 'err1 latched');

    const err2 = { message: 'Second error', codexErrorInfo: 'other' };
    await act(async () => {
      root.render(h(TurnErrorUi.SourceTurnError, {
        error: err2,
        turnId: 't1',
        onRetry: () => new Promise(() => {}),
      }));
    });
    assert.ok(findBtn('Try again'), 'err2 resets latch immediately');
    await act(async () => { void reactProps(findBtn('Try again')).onClick(); });
    assert.equal(findBtn('Try again'), null, 'err2 latched');

    await act(async () => {
      rejectFirst(new Error('stale failure'));
      await Promise.resolve();
    });
    assert.equal(findBtn('Try again'), null, 'stale err1 rejection must not clear err2 latch');
  });

  // 3) codeDesktop/thread/updated merges model, status and agentStats without losing existing fields.
  let st = reduce(emptyState, ev('thread/started', {
    thread: {
      id: 'sub-1',
      parentThreadId: 'P',
      agentNickname: 'Worker',
      status: { type: 'active', activeFlags: [] },
      codeDesktop: { delegateStatus: 'running', agentStats: { startedAtMs: 1000 } },
    },
  }));
  st = reduce(st, ev('codeDesktop/thread/updated', {
    thread: {
      id: 'sub-1',
      parentThreadId: 'P',
      model: 'gemini-4-carbon',
      status: { type: 'idle' },
      codeDesktop: { delegateStatus: 'completed', agentStats: { completedAtMs: 41_000, durationMs: 40_000, toolUses: 3, tokens: { totalTokens: 5000 } } },
    },
  }));
  assert.equal(st.threads['sub-1'].model, 'gemini-4-carbon');
  assert.equal(st.threads['sub-1'].agentNickname, 'Worker');
  assert.equal(st.threads['sub-1'].status?.type, 'idle');
  assert.equal(st.threadStatus['sub-1']?.type, 'idle');
  assert.equal(st.threads['sub-1'].codeDesktop?.agentStats?.startedAtMs, 1000);
  assert.equal(st.threads['sub-1'].codeDesktop?.agentStats?.durationMs, 40_000);
  assert.equal(st.threads['sub-1'].codeDesktop?.agentStats?.toolUses, 3);
  assert.deepEqual(st.childThreads.P, ['sub-1']);
});
