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

import { emptyState, reduce, mergeKnownTerminals } from '../src/state.js';
import { agentStatus, agentView, agentAggregateView } from '../src/agent-model.mjs';
import {
  backgroundTasks,
  taskSections,
  createDismissedTasksStore,
  createBackgroundTerminalsSync,
  createTaskRowsStore,
  restorableRunningTaskIds,
  settledStoppingTaskIds,
  DISMISSED_TASKS_KEY,
} from '../src/background-tasks-model.mjs';
import { resolveModelWorkflowRun } from '../src/model-workflow-model.mjs';
import { taskTodosOf, codeTurnTail } from '../src/turn-plan-model.mjs';
import { createCustomizeStore } from '../src/customize-store.mjs';
import { connectionInterrupted, connectionInterruptedAt } from '../src/item-observation.mjs';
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

let server, ToolGroupUi, AgentUi, CodeTranscriptUi, TurnErrorUi, TurnBoxUi, ProposalAdapters, BgTasksUi, RailAdapters, RailUi, ViteItemObs;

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
  ViteItemObs = await server.ssrLoadModule('/src/item-observation.mjs');
  ToolGroupUi = await server.ssrLoadModule('/src/source-tool-group.jsx');
  AgentUi = await server.ssrLoadModule('/src/source-agent.jsx');
  CodeTranscriptUi = await server.ssrLoadModule('/src/source-code-transcript.jsx');
  TurnErrorUi = await server.ssrLoadModule('/src/source-turn-error.jsx');
  TurnBoxUi = await server.ssrLoadModule('/src/source-turn-box.jsx');
  ProposalAdapters = await server.ssrLoadModule('/src/source-proposal-group-adapters.jsx');
  BgTasksUi = await server.ssrLoadModule('/src/source-background-tasks.jsx');
  RailAdapters = await server.ssrLoadModule('/src/source-session-rail-sections-adapters.jsx');
  RailUi = await server.ssrLoadModule('/src/source-session-rail.jsx');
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
    location: new URL('http://localhost/'),
  });
  dom.document.baseURI = 'http://localhost/';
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
    CSS: dom.window.CSS ?? { escape: (v) => String(v) },
    HTMLElement: dom.window.HTMLElement ?? dom.Element,
    Element: dom.window.Element ?? dom.Element,
    Node: dom.window.Node ?? dom.Element,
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

function createMockBus({ emitEvents = true } = {}) {
  const backing = new Map();
  const targets = [];
  const makeWindow = () => {
    const target = new EventTarget();
    const storage = {
      getItem: (key) => (backing.has(key) ? backing.get(key) : null),
      setItem: (key, value) => {
        const str = String(value);
        backing.set(key, str);
        if (!emitEvents) return;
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

function findButtonByText(container, label) {
  const stack = [container];
  while (stack.length) {
    const node = stack.shift();
    if (node.tagName === 'BUTTON' && node.textContent.trim() === label) return node;
    if (node.childNodes) stack.push(...node.childNodes);
  }
  return null;
}

// ============================================================================
// 1. AUDIT-2H-01 & LONG-01
// ============================================================================
test('AUDIT-2H-01 & LONG-01: reconnect auto-recovery uses openSessionRef + latestState baselines and mergeLiveItem clears interrupted on statusless items', () => {
  // Build active session with streaming agentMessage, inProgress commandExecution, and running sub-agent.
  let s = reduce(emptyState, ev('turn/started', { threadId: 'P', turn: { id: 't1', status: 'inProgress' } }));
  s = reduce(s, ev('item/started', { threadId: 'P', turnId: 't1', item: { id: 'm1', type: 'agentMessage', text: 'Working' } }));
  s = reduce(s, ev('item/started', { threadId: 'P', turnId: 't1', item: { id: 'cmd1', type: 'commandExecution', command: 'npm test', status: 'inProgress' } }));
  s = reduce(s, ev('item/started', { threadId: 'P', turnId: 't1', item: { id: 'orphan1', type: 'agentMessage', text: 'Draft lost on crash' } }));
  s = reduce(s, ev('item/completed', {
    threadId: 'P',
    turnId: 't1',
    item: {
      id: 'sp1',
      type: 'collabAgentToolCall',
      tool: 'spawnAgent',
      receiverThreadIds: ['child-recon'],
      agentsStates: { 'child-recon': { status: 'running' } },
      status: 'completed',
    },
  }));
  s = reduce(s, ev('turn/started', { threadId: 'child-recon', turn: { id: 'ct1' } }));

  // Disconnect -> items marked interrupted + connectionInterrupted, child becomes unknown, activeVersions bumped.
  s = reduce(s, { event: { kind: 'connection', connected: false } });
  assert.equal(s.activeVersions.P, 2);
  assert.equal(s.agentLifecycle['child-recon'].status, 'unknown');
  assert.equal(s.items.P.find((i) => i.id === 'm1')[connectionInterrupted], true);
  assert.equal(s.items.P.find((i) => i.id === 'm1').status, 'interrupted');

  // Reconnect -> capture real baseline from latestState.current BEFORE hydrate.
  s = reduce(s, { event: { kind: 'connection', connected: true } });
  const baselineItems = s.items.P;
  const baselineActive = s.active.P;
  const baselineActiveVersion = s.activeVersions.P;

  // Case A: mergeLiveItem path — simulate a live touch on m1 while still carrying stale disconnect mark,
  // then hydrate with statusless agentMessage snapshot & still-running cmd1 + completed sub-agent.
  const touchedM1 = { ...s.items.P.find((i) => i.id === 'm1'), text: 'Working...' };
  const sWithLiveTouch = { ...s, items: { ...s.items, P: s.items.P.map((i) => (i.id === 'm1' ? touchedM1 : i)) } };
  const recoveredLive = reduce(sWithLiveTouch, {
    type: 'hydrate',
    id: 'P',
    baselineItems,
    baselineActive,
    baselineActiveVersion,
    thread: {
      id: 'P',
      status: { type: 'active' },
      turns: [{
        id: 't1',
        status: 'inProgress',
        items: [
          { id: 'm1', type: 'agentMessage', text: 'Working... done' },
          { id: 'cmd1', type: 'commandExecution', command: 'npm test', status: 'inProgress' },
          {
            id: 'sp1',
            type: 'collabAgentToolCall',
            tool: 'spawnAgent',
            receiverThreadIds: ['child-recon'],
            agentsStates: { 'child-recon': { status: 'completed', message: 'All good' } },
            status: 'completed',
          },
        ],
      }],
    },
  });
  const recM1 = recoveredLive.items.P.find((i) => i.id === 'm1');
  const recCmd1 = recoveredLive.items.P.find((i) => i.id === 'cmd1');
  assert.equal(recM1[connectionInterrupted], undefined, 'stale connectionInterrupted cleared on agentMessage');
  assert.equal(recM1.status, undefined, 'stale status:"interrupted" deleted when snapshot has no status');
  assert.equal(recM1.text, 'Working... done');
  assert.equal(recCmd1[connectionInterrupted], undefined);
  assert.equal(recCmd1.status, 'inProgress');
  assert.equal(recoveredLive.active.P, 't1', 'active turn restored');
  assert.equal(recoveredLive.agentLifecycle['child-recon'].status, 'completed', 'child lifecycle recovered from unknown');

  // Case B: settled snapshot after disconnect with replaceHistory drops orphan disconnected items.
  const recoveredSettled = reduce(s, {
    type: 'hydrate',
    id: 'P',
    baselineItems,
    baselineActive,
    baselineActiveVersion,
    replaceHistory: true,
    thread: {
      id: 'P',
      status: { type: 'idle' },
      turns: [{
        id: 't1',
        status: 'completed',
        items: [
          { id: 'm1', type: 'agentMessage', text: 'Finished cleanly' },
          { id: 'cmd1', type: 'commandExecution', command: 'npm test', status: 'completed', exitCode: 0 },
          {
            id: 'sp1',
            type: 'collabAgentToolCall',
            tool: 'spawnAgent',
            receiverThreadIds: ['child-recon'],
            agentsStates: { 'child-recon': { status: 'completed', message: 'Done' } },
            status: 'completed',
          },
        ],
      }],
    },
  });
  assert.equal(recoveredSettled.items.P.some((i) => i.id === 'orphan1'), false, 'orphan disconnected item dropped on settled replaceHistory');
  assert.equal(recoveredSettled.agentLifecycle['child-recon'].status, 'completed');
  assert.equal(recoveredSettled.active.P, null);

  // Verify main.jsx wiring for openSessionRef, reconnectSeq, manualReconnectRef, latestState baselines in openSession & ensureResumed.
  assert.match(mainSrc, /openSessionRef\.current = openSession;/);
  assert.match(mainSrc, /const rSeq = \+\+reconnectSeq\.current;/);
  assert.match(mainSrc, /if \(rSeq !== reconnectSeq\.current \|\| latestState\.current\.connected === false\) return;/);
  assert.match(mainSrc, /if \(target && !manualReconnectRef\.current\)/);
  assert.match(mainSrc, /const openSession = openSessionRef\.current;\s*if \(hasDisconnectUnknown && openSession\) void openSession\(target, \{ retry: true \}\);/);
  assert.match(mainSrc, /async function ensureResumed\(id\)[\s\S]*?const baselineState = latestState\.current;/);
  assert.match(mainSrc, /manualReconnectRef\.current = true;[\s\S]*?manualReconnectRef\.current = false;/);
});

// ============================================================================
// 2. AUDIT-2H-03
// ============================================================================
test('AUDIT-2H-03: declined collabAgentToolCall maps to denied (not unknown / Status unavailable) and never sticks in Running', () => {
  assert.equal(agentStatus('declined'), 'denied');
  assert.equal(agentStatus('denied'), 'denied');

  // Case A: declined before receiverThreadIds populated
  const declinedEmpty = {
    id: 'sp-dec-empty',
    type: 'collabAgentToolCall',
    tool: 'spawnAgent',
    turnId: 't1',
    description: 'Audit repo',
    status: 'declined',
    receiverThreadIds: [],
    agentsStates: {},
  };
  assert.equal(agentView(emptyState, declinedEmpty).status, 'denied');
  assert.equal(agentAggregateView(emptyState, declinedEmpty).status, 'denied');

  // Case B: declined with receiverThreadIds populated
  const declinedWithChild = {
    id: 'sp-dec-child',
    type: 'collabAgentToolCall',
    tool: 'spawnAgent',
    turnId: 't1',
    description: 'Auditor',
    status: 'declined',
    receiverThreadIds: ['child-dec'],
    agentsStates: { 'child-dec': { status: 'declined', message: null } },
  };
  let s = reduce(emptyState, ev('item/completed', { threadId: 'P', turnId: 't1', item: declinedWithChild }));
  assert.equal(s.agentLifecycle['child-dec']?.status, 'denied');
  assert.equal(agentView(s, declinedWithChild, 'child-dec').status, 'denied');
  assert.equal(agentAggregateView(s, declinedWithChild).status, 'denied');

  // Disconnect must NOT overwrite terminal 'denied' lifecycle to 'unknown'.
  const afterDisc = reduce(s, { event: { kind: 'connection', connected: false } });
  assert.equal(afterDisc.agentLifecycle['child-dec']?.status, 'denied');

  // Background tasks must NOT leave declined sub-agent in Running section.
  const tasks = backgroundTasks(s, 'P');
  const sections = taskSections(tasks);
  assert.equal(sections.running.length, 0, 'declined sub-agent must not linger in Running');
  assert.equal(sections.finished.length, 1, 'declined sub-agent belongs in Finished');
  assert.equal(taskSections([{ id: 'agent:direct', status: 'denied' }]).finished.length, 1);

  // SourceToolGroup SSR: data-group-state="denied", no "Status unavailable".
  for (const item of [declinedEmpty, declinedWithChild]) {
    const groupHtml = renderToStaticMarkup(h(ToolGroupUi.SourceToolGroup, {
      item: { id: `g-${item.id}`, toolGroup: [item] },
      renderItem: () => null,
      agentContext: { state: s, onOpen: () => {} },
      sessionKey: 'P',
    }));
    assert.match(groupHtml, /data-group-state="denied"/);
    assert.equal(groupHtml.includes('Status unavailable'), false, 'SourceToolGroup must not show Status unavailable for declined spawn');
  }

  // SourceAgentTool SSR: data-agent-state="denied", shows Denied, no "Status unavailable".
  const agentHtml = renderToStaticMarkup(h(AgentUi.SourceAgentTool, {
    item: declinedWithChild,
    context: { state: s, onOpen: () => {} },
  }));
  assert.match(agentHtml, /data-agent-state="denied"/);
  assert.match(stripTags(agentHtml), /Denied/);
  assert.equal(agentHtml.includes('Status unavailable'), false);
});

// ============================================================================
// 3. AUDIT-2H-04
// ============================================================================
test('AUDIT-2H-04: taskTodosOf skips wrap_up so Antigravity update_steps and Gemini write_todos preserve plan and planBeforeWrapUp', () => {
  const wrapItem = {
    id: 'wu1',
    type: 'mcpToolCall',
    server: 'code_desktop',
    tool: 'wrap_up',
    arguments: { recap: 'Inspected files and patched bug.' },
    status: 'completed',
    turnId: 't1',
    result: { content: [{ type: 'text', text: 'ok' }] },
  };
  const closingMsg = { id: 'a1', type: 'agentMessage', turnId: 't1', text: 'All fixed!' };

  const variants = [
    {
      name: 'Antigravity update_steps',
      todoItem: {
        id: 'st1',
        type: 'dynamicToolCall',
        namespace: null,
        tool: 'update_steps',
        arguments: { steps: [{ title: 'Inspect files', status: 'done' }, { title: 'Patch bug', status: 'in_progress' }] },
        status: 'completed',
        turnId: 't1',
        contentItems: [],
      },
    },
    {
      name: 'Gemini write_todos',
      todoItem: {
        id: 'wt1',
        type: 'dynamicToolCall',
        namespace: null,
        tool: 'write_todos',
        arguments: { todos: [{ description: 'Inspect files', status: 'completed' }, { description: 'Patch bug', status: 'in_progress' }] },
        status: 'completed',
        turnId: 't1',
        contentItems: [],
      },
    },
  ];

  for (const { name, todoItem } of variants) {
    const items = [
      { id: 'u1', type: 'userMessage', turnId: 't1', content: [{ type: 'text', text: 'Fix bug' }] },
      todoItem,
      wrapItem,
      closingMsg,
    ];
    const todos = taskTodosOf(items, { ignoreWrapUp: true });
    assert.ok(Array.isArray(todos) && todos.length === 2, `${name}: taskTodosOf({ ignoreWrapUp: true }) must not stop at wrap_up`);

    const tail = codeTurnTail({ items, latestPromptId: 'u1', activeTurnId: null });
    assert.ok(tail.wrapUp, `${name}: wrapUp preserved`);
    assert.equal(tail.closingMessageFollows, true);
    assert.equal(tail.plan?.length, 2, `${name}: plan preserved`);
    assert.deepEqual(tail.plan.map((s) => s.status), ['completed', 'completed'], `${name}: wrap_up checks off plan steps`);
    assert.deepEqual(
      tail.planBeforeWrapUp?.map((s) => [s.content, s.status]),
      [['Inspect files', 'completed'], ['Patch bug', 'in_progress']],
      `${name}: planBeforeWrapUp retains pre-wrap-up step states`,
    );
  }

  // Explicit update_plan after TodoWrite still hands control back to official update_plan branch.
  const withOfficialUpdatePlan = [
    { id: 'u1', type: 'userMessage', turnId: 't1', content: [{ type: 'text', text: 'Fix bug' }] },
    variants[0].todoItem,
    {
      id: 'up1',
      type: 'mcpToolCall',
      server: 'code_desktop',
      tool: 'update_plan',
      arguments: { scope: 'first_task', items: [{ content: 'Official step', status: 'in_progress' }] },
      status: 'completed',
      turnId: 't1',
      result: { content: [{ type: 'text', text: 'ok' }] },
    },
    wrapItem,
  ];
  assert.equal(taskTodosOf(withOfficialUpdatePlan), null);

  // Cross-turn parity with official update_plan: Turn 1 completed via wrap_up stays ['completed','completed']
  // (planCutShort:false, wrapUp:null) while Turn 2 is running or interrupted without a new plan write.
  const officialTurn1 = [
    { id: 'u1', type: 'userMessage', turnId: 't1', content: [{ type: 'text', text: 'Fix bug' }] },
    {
      id: 'up-t1',
      type: 'mcpToolCall',
      server: 'code_desktop',
      tool: 'update_plan',
      arguments: { scope: 'first_task', items: [{ content: 'Inspect files', status: 'completed' }, { content: 'Patch bug', status: 'in_progress' }] },
      status: 'completed',
      turnId: 't1',
      result: { content: [{ type: 'text', text: 'ok' }] },
    },
    wrapItem,
    closingMsg,
  ];
  const turn2RunningTail = [
    { id: 'u2', type: 'userMessage', turnId: 't2', content: [{ type: 'text', text: 'Follow up' }] },
    { id: 'a2', type: 'agentMessage', turnId: 't2', text: 'Checking...' },
  ];
  const turn2InterruptedTail = [
    { id: 'u2', type: 'userMessage', turnId: 't2', content: [{ type: 'text', text: 'Follow up' }] },
    { id: 'c2', type: 'commandExecution', turnId: 't2', command: 'npm test', status: 'interrupted' },
  ];
  const officialRun = codeTurnTail({ items: [...officialTurn1, ...turn2RunningTail], latestPromptId: 'u2', activeTurnId: 't2' });
  const officialCut = codeTurnTail({ items: [...officialTurn1, ...turn2InterruptedTail], latestPromptId: 'u2', activeTurnId: null, interruptedTurns: { t2: true } });
  assert.deepEqual(officialRun.plan?.map((s) => s.status), ['completed', 'completed']);
  assert.equal(officialRun.planCutShort, false);
  assert.equal(officialRun.wrapUp, null);
  assert.deepEqual(officialCut.plan?.map((s) => s.status), ['completed', 'completed']);
  assert.equal(officialCut.planCutShort, false);

  for (const { name, todoItem } of variants) {
    const turn1 = [
      { id: 'u1', type: 'userMessage', turnId: 't1', content: [{ type: 'text', text: 'Fix bug' }] },
      todoItem,
      wrapItem,
      closingMsg,
    ];
    const runTail = codeTurnTail({ items: [...turn1, ...turn2RunningTail], latestPromptId: 'u2', activeTurnId: 't2' });
    assert.deepEqual(runTail.plan?.map((s) => s.status), ['completed', 'completed'], `${name}: Turn 2 running keeps Turn 1 wrapped plan completed`);
    assert.deepEqual(runTail.planBeforeWrapUp?.map((s) => s.status), ['completed', 'in_progress'], `${name}: Turn 2 running keeps planBeforeWrapUp`);
    assert.equal(runTail.wrapUp, null, `${name}: Turn 2 without new wrap_up does not duplicate Turn 1 wrapUp box`);
    assert.equal(runTail.planCutShort, false, `${name}: Turn 2 running is not cut short`);

    const cutTail = codeTurnTail({ items: [...turn1, ...turn2InterruptedTail], latestPromptId: 'u2', activeTurnId: null, interruptedTurns: { t2: true } });
    assert.deepEqual(cutTail.plan?.map((s) => s.status), ['completed', 'completed'], `${name}: Turn 2 interrupted keeps Turn 1 wrapped plan completed`);
    assert.equal(cutTail.planCutShort, false, `${name}: Turn 2 interrupted must not set planCutShort for already-wrapped Turn 1 plan`);

    // Turn 2 writing a brand new todo list that gets interrupted DOES mark planCutShort:true.
    const newTurn2Todo = {
      ...todoItem,
      id: `${todoItem.id}-t2`,
      turnId: 't2',
      arguments: todoItem.tool === 'update_steps'
        ? { steps: [{ title: 'New task', status: 'in_progress' }] }
        : { todos: [{ description: 'New task', status: 'in_progress' }] },
    };
    const newCutTail = codeTurnTail({
      items: [...turn1, { id: 'u2', type: 'userMessage', turnId: 't2', content: [{ type: 'text', text: 'New work' }] }, newTurn2Todo, { id: 'c3', type: 'commandExecution', turnId: 't2', command: 'npm test', status: 'interrupted' }],
      latestPromptId: 'u2',
      activeTurnId: null,
      interruptedTurns: { t2: true },
    });
    assert.deepEqual(newCutTail.plan?.map((s) => s.status), ['in_progress']);
    assert.equal(newCutTail.planCutShort, true, `${name}: new Turn 2 plan interrupted still sets planCutShort`);
  }
});

// ============================================================================
// 4. AUDIT-2H-05
// ============================================================================
test('AUDIT-2H-05: SourceCodeTranscript renders orphan contextWindowExceeded turns (failed /compact) in chronological order', () => {
  const ctxErrors = TurnErrorUi.rendererTurnErrors({
    't-compact': { message: 'Context window exceeded', codexErrorInfo: 'contextWindowExceeded' },
  });

  // Standalone failed /compact turn (no visible entries in listed).
  const soloHtml = renderToStaticMarkup(h(CodeTranscriptUi.SourceCodeTranscript, {
    sessionId: 'gem-1',
    items: [{ id: 'c-fail-1', type: 'contextCompaction', status: 'failed', turnId: 't-compact' }],
    turnErrors: ctxErrors,
    host: { recovery: { readOnly: false, onCompact: () => {} } },
  }));
  assert.match(soloHtml, /data-turn-error="card"/);
  assert.match(soloHtml, /data-turn-id="t-compact"/);
  assert.match(stripTags(soloHtml), /Your context window is full/);
  assert.match(stripTags(soloHtml), /Compact session/);

  // Orphan failed /compact turn BEFORE a later normal turn renders as marker before the later turn.
  const earlierOrphanHtml = renderToStaticMarkup(h(CodeTranscriptUi.SourceCodeTranscript, {
    sessionId: 'gem-1',
    items: [
      { id: 'c-fail-1', type: 'contextCompaction', status: 'failed', turnId: 't-compact' },
      { id: 'u2', type: 'userMessage', turnId: 't2', content: [{ type: 'text', text: 'Follow up' }] },
      { id: 'm2', type: 'agentMessage', turnId: 't2', text: 'Later reply' },
    ],
    turnErrors: ctxErrors,
    host: { recovery: { readOnly: false, onCompact: () => {} } },
  }));
  assert.match(earlierOrphanHtml, /data-turn-error="marker"/);
  assert.ok(earlierOrphanHtml.indexOf('data-turn-id="t-compact"') < earlierOrphanHtml.indexOf('Later reply'));

  // Orphan failed /compact turn AFTER a normal turn renders as card after the normal turn.
  const laterOrphanHtml = renderToStaticMarkup(h(CodeTranscriptUi.SourceCodeTranscript, {
    sessionId: 'gem-1',
    items: [
      { id: 'u1', type: 'userMessage', turnId: 't1', content: [{ type: 'text', text: 'Hello' }] },
      { id: 'm1', type: 'agentMessage', turnId: 't1', text: 'Hi there' },
      { id: 'c-fail-2', type: 'contextCompaction', status: 'failed', turnId: 't-compact' },
    ],
    turnErrors: ctxErrors,
    host: { recovery: { readOnly: false, onCompact: () => {} } },
  }));
  assert.match(laterOrphanHtml, /data-turn-error="card"/);
  assert.ok(laterOrphanHtml.indexOf('Hi there') < laterOrphanHtml.indexOf('data-turn-id="t-compact"'));
});

// ============================================================================
// 5. AUDIT-2H-06
// ============================================================================
test('AUDIT-2H-06: SourceCodeTranscript forwards onCompact/onRetry return value and compactCallFailed returns false to unlatch Compact button', async () => {
  await withMountedDom(async ({ container, root }) => {
    let compactCalls = 0;
    const turnErrors = TurnErrorUi.rendererTurnErrors({
      t1: { message: 'Context limit hit', codexErrorInfo: 'contextWindowExceeded' },
    });

    // Case A: host.recovery.onCompact returning false through SourceCodeTranscript keeps Compact session unlocked.
    await act(async () => {
      root.render(h(CodeTranscriptUi.SourceCodeTranscript, {
        sessionId: 's-ctx',
        items: [
          { id: 'u1', type: 'userMessage', turnId: 't1', content: [{ type: 'text', text: 'Big prompt' }] },
          { id: 'm1', type: 'agentMessage', turnId: 't1', text: 'Partial' },
        ],
        turnErrors,
        host: {
          recovery: {
            readOnly: false,
            onCompact: () => { compactCalls += 1; return false; },
          },
        },
      }));
    });
    const btn1 = findButtonByText(container, 'Compact session');
    assert.ok(btn1, 'Compact session button mounted');
    await act(async () => { await reactProps(btn1).onClick(); });
    assert.equal(compactCalls, 1);
    const btn1After = findButtonByText(container, 'Compact session');
    assert.ok(btn1After, 'Compact session button must unlatch when host.recovery.onCompact returns false');

    // Case B: rejected Promise caught by a compactCallFailed-style handler returning false unlatches button.
    let asyncCalls = 0;
    const compactCallFailedLike = () => false;
    await act(async () => {
      root.render(h(TurnErrorUi.SourceTurnError, {
        error: { message: 'Context limit hit', codexErrorInfo: 'contextWindowExceeded' },
        turnId: 't1',
        official: true,
        officialSurface: 'turn',
        onCompact: () => {
          asyncCalls += 1;
          return Promise.reject(new Error('A session action is already starting.')).catch(() => compactCallFailedLike());
        },
      }));
    });
    const btn2 = findButtonByText(container, 'Compact session');
    assert.ok(btn2);
    await act(async () => { await reactProps(btn2).onClick(); });
    assert.equal(asyncCalls, 1);
    assert.ok(findButtonByText(container, 'Compact session'), 'Compact session button must unlatch after caught rejection returning false');
  });

  // Verify main.jsx compactCallFailed explicitly returns false.
  assert.match(mainSrc, /function compactCallFailed\(error, shown = true\) \{[\s\S]*?if \(!shown\) return false;[\s\S]*?return false;\s*\}/);
});

// ============================================================================
// 6. AUDIT-2H-07
// ============================================================================
test('AUDIT-2H-07: frameHost.sidebarAttention reads sessions React state rather than non-existent state.sessions', () => {
  assert.equal(Object.hasOwn(emptyState, 'sessions'), false);
  assert.doesNotMatch(mainSrc, /sidebarAttention:\s*\(state\.sessions/);
  assert.match(mainSrc, /sidebarAttention:\s*\(sessions \?\? \[\]\)\.some\(/);
});

// ============================================================================
// 7. AUDIT-2H-08
// ============================================================================
test('AUDIT-2H-08: useCodeTurnBoxHost passes { connected: isConnected } to backgroundTasks for non-current family side sessions', async () => {
  await withMountedDom(async ({ root }) => {
    const proposalHostValue = {
      sessions: [
        { sessionId: 'main-1', isArchived: false },
        { sessionId: 'side-1', isArchived: false },
      ],
    };
    let s = { ...emptyState, approvalConnectionId: 'c1', connected: true };
    s = reduce(s, {
      type: 'backgroundSnapshot',
      id: 'side-1',
      connectionId: 'c1',
      at: 1000,
      snapshot: { terminals: [{ itemId: 't1', processId: 'p1', command: 'sleep 99' }], children: [] },
    });
    const sessions = [{ id: 'main-1', archived: false }, { id: 'side-1', archived: false }];
    const metadata = { 'side-1': { spawnedFrom: { sideSession: true, sessionId: 'main-1' } } };

    let capturedHost = null;
    function Capture({ state, connected }) {
      capturedHost = TurnBoxUi.useCodeTurnBoxHost({
        state,
        planMarks: {},
        requestOwner: () => 'main-1',
        currentId: 'main-1',
        sessions,
        metadata,
        tasks: [],
        connected,
      });
      return null;
    }

    await act(async () => {
      root.render(h(ProposalAdapters.ProposalHostProvider, { value: proposalHostValue },
        h(Capture, { state: s, connected: true })));
    });
    assert.equal(capturedHost.sessions.find((r) => r.sessionId === 'side-1')?.hasBackgroundActivity, true);

    const disc = reduce(s, { event: { kind: 'connection', connected: false } });
    await act(async () => {
      root.render(h(ProposalAdapters.ProposalHostProvider, { value: proposalHostValue },
        h(Capture, { state: disc, connected: false })));
    });
    assert.equal(
      capturedHost.sessions.find((r) => r.sessionId === 'side-1')?.hasBackgroundActivity,
      false,
      'disconnected side session must not hold archive open',
    );
  });
});

// ============================================================================
// 8. LONG-02
// ============================================================================
test('LONG-02: stale/frozen terminals and cross-window storage dismiss events never resurrect cleared tasks', async () => {
  const bus = createMockBus();
  const winA = bus.makeWindow();
  const winB = bus.makeWindow();
  const dismissedA = createDismissedTasksStore(winA.storage, winA.target);
  const dismissedB = createDismissedTasksStore(winB.storage, winB.target);
  const syncA = createBackgroundTerminalsSync(winA.storage, winA.target);
  const syncB = createBackgroundTerminalsSync(winB.storage, winB.target);

  const term = { itemId: 'cmd1', processId: 'p1', command: 'npm run build', cwd: '/tmp' };
  let stateA = reduce({ ...emptyState, approvalConnectionId: 'c1' }, {
    type: 'backgroundSnapshot', id: 'S', connectionId: 'c1', at: 1000, snapshot: { terminals: [term], children: [] },
  });
  let stateB = reduce({ ...emptyState, approvalConnectionId: 'c1' }, {
    type: 'backgroundSnapshot', id: 'S', connectionId: 'c1', at: 1000, snapshot: { terminals: [term], children: [] },
  });
  syncA.write('c1', 'S', stateA.background.S.knownTerminals, { liveIds: new Set(['cmd1']) });

  // Path A: B polls empty (sets goneAt), syncs to storage, and clears finished tasks.
  stateB = reduce(stateB, { type: 'backgroundSnapshot', id: 'S', connectionId: 'c1', at: 2000, snapshot: { terminals: [], children: [] } });
  syncB.write('c1', 'S', stateB.background.S.knownTerminals, { liveIds: new Set() });
  dismissedB.setFinished('S', ['bash:cmd1']);
  assert.equal(dismissedB.clear('S'), true);
  assert.deepEqual(dismissedA.dismissed('S'), ['bash:cmd1']);

  // Before A polls, restorableRunningTaskIds checks shared goneAt -> must NOT restore bash:cmd1.
  const tasksA = backgroundTasks(stateA, 'S');
  assert.deepEqual(
    restorableRunningTaskIds(tasksA, { snapshot: stateA.background.S, sharedKnown: syncA.read('c1', 'S') }),
    [],
    'peer-confirmed gone terminal must not restore dismissed card',
  );

  // When backgroundSync arrives in A, stale cmd1 is pruned from stateA.background.S.terminals.
  stateA = reduce(stateA, { type: 'backgroundSync', id: 'S', connectionId: 'c1', knownTerminals: syncA.read('c1', 'S') });
  assert.deepEqual(stateA.background.S.terminals, []);
  assert.equal(backgroundTasks(stateA, 'S')[0].status, 'completed');

  // Path B: window leaves S (backgroundStale), B clears S, window returns on first frame before fresh poll.
  let staleState = reduce({ ...emptyState, approvalConnectionId: 'c1' }, {
    type: 'backgroundSnapshot', id: 'S2', connectionId: 'c1', at: 1000, snapshot: { terminals: [term], children: [] },
  });
  staleState = reduce(staleState, { type: 'backgroundStale', id: 'S2', at: 1500 });
  assert.equal(staleState.background.S2.fresh, false);
  const staleTasks = backgroundTasks(staleState, 'S2');
  assert.deepEqual(
    restorableRunningTaskIds(staleTasks, { snapshot: staleState.background.S2 }),
    [],
    'frozen unrefreshed terminals must not restore dismissed tasks on first render after returning',
  );

  // Mounted SourceBackgroundTasks receiving a peer dismiss must NOT resurrect via dismissedIds dependency.
  await withMountedDom(async ({ root }) => {
    const store = BgTasksUi.dismissedTasksStore;
    store.forget('S-dom');
    await act(async () => {
      root.render(h(BgTasksUi.SourceBackgroundTasks, {
        sessionId: 'S-dom',
        tasks: [{ id: 'bash:cmd1', kind: 'bash', itemId: 'cmd1', processId: 'p1', status: 'running', description: 'build' }],
        onOpen: () => {},
        onStop: async () => {},
        renderWorkflow: () => null,
        backgroundFresh: true,
      }));
    });
    // Simulate peer window dismissing bash:cmd1 while this component still shows stale running task.
    await act(async () => {
      store.dismiss('S-dom', ['bash:cmd1']);
    });
    assert.deepEqual(store.dismissed('S-dom'), ['bash:cmd1'], 'dismissedIds update must not trigger restore loop');
    await act(async () => {
      store.forget('S-dom');
    });
  });

  dismissedA.dispose();
  dismissedB.dispose();
  syncA.dispose();
  syncB.dispose();
});

// ============================================================================
// 9. LONG-03
// ============================================================================
test('LONG-03: mergeKnownTerminals preserves stoppedAt across windows when peer observes same process goneAt first', () => {
  const bus = createMockBus();
  const winA = bus.makeWindow();
  const winB = bus.makeWindow();
  const syncA = createBackgroundTerminalsSync(winA.storage, winA.target);
  const syncB = createBackgroundTerminalsSync(winB.storage, winB.target);

  const term = { itemId: 'cmd1', processId: 'p1', command: 'sleep 99', cwd: '/tmp' };
  let stateA = reduce({ ...emptyState, approvalConnectionId: 'c1' }, {
    type: 'backgroundSnapshot', id: 'S', connectionId: 'c1', at: 1000, snapshot: { terminals: [term], children: [] },
  });

  // Window B stops p1 at 2000 and polls empty at 2050.
  syncB.write('c1', 'S', { cmd1: { itemId: 'cmd1', processId: 'p1', seenAt: 1000, stoppedAt: 2000, goneAt: 2050 } });

  // Window A still has stale live cmd1(p1) -> backgroundSync + syncA.write must NOT wipe stoppedAt!
  const shared = syncA.read('c1', 'S');
  stateA = reduce(stateA, { type: 'backgroundSync', id: 'S', connectionId: 'c1', knownTerminals: shared });
  assert.equal(stateA.background.S.knownTerminals.cmd1.stoppedAt, 2000, 'stoppedAt retained in Window A state');
  syncA.write('c1', 'S', stateA.background.S.knownTerminals, { liveIds: new Set(['cmd1']) });
  assert.equal(syncA.read('c1', 'S').cmd1.stoppedAt, 2000, 'stoppedAt retained in shared storage');

  // Window A polls empty -> settles as 'stopped', NOT 'completed'.
  stateA = reduce(stateA, { type: 'backgroundSnapshot', id: 'S', connectionId: 'c1', at: 3000, snapshot: { terminals: [], children: [] } });
  assert.equal(backgroundTasks(stateA, 'S')[0].status, 'stopped');

  // Genuine restart (different processId) still clears old stoppedAt.
  const restarted = mergeKnownTerminals(
    { cmd1: { itemId: 'cmd1', processId: 'p2', seenAt: 2100 } },
    { cmd1: { itemId: 'cmd1', processId: 'p1', seenAt: 1000, stoppedAt: 2000, goneAt: 2050 } },
    { liveIds: new Set(['cmd1']) },
  );
  assert.equal(restarted.cmd1.stoppedAt, undefined);
  assert.equal(restarted.cmd1.goneAt, undefined);

  syncA.dispose();
  syncB.dispose();
});

// ============================================================================
// 10. LONG-04
// ============================================================================
test('LONG-04: childrenError does not corrupt terminals, terminalsError preserves live terminals, and stopping lock holds during unknown/unloaded feeds', async () => {
  const term = { itemId: 'cmd1', processId: 'p1', command: 'sleep 99', cwd: '/tmp' };
  let s = reduce({ ...emptyState, approvalConnectionId: 'c1' }, {
    type: 'backgroundSnapshot', id: 'S', connectionId: 'c1', at: 1000, snapshot: { terminals: [term], children: [] },
  });

  // 1) Only childrenError failed while terminals succeeded (cmd1 still running).
  const childErrLive = reduce(s, {
    type: 'backgroundSnapshot',
    id: 'S',
    connectionId: 'c1',
    at: 2000,
    snapshot: { children: [], terminals: [term], errors: ['children: timeout'], childrenError: 'timeout' },
  });
  assert.equal(childErrLive.background.S.terminalsError, null);
  assert.equal(childErrLive.background.S.childrenError, 'timeout');
  assert.equal(backgroundTasks(childErrLive, 'S')[0].status, 'running', 'childrenError alone must not flip running terminal to unknown');

  // 2) Only childrenError failed while terminals succeeded empty -> cmd1 cleanly settles with goneAt.
  const childErrGone = reduce(s, {
    type: 'backgroundSnapshot',
    id: 'S',
    connectionId: 'c1',
    at: 2500,
    snapshot: { children: [], terminals: [], errors: ['children: timeout'], childrenError: 'timeout' },
  });
  assert.equal(childErrGone.background.S.knownTerminals.cmd1.goneAt, 2500);
  assert.equal(backgroundTasks(childErrGone, 'S')[0].status, 'completed');

  // 3) Transient terminalsError preserves prevBg.terminals instead of wiping to [], keeping eviction protection.
  const termErr = reduce(s, {
    type: 'backgroundSnapshot',
    id: 'S',
    connectionId: 'c1',
    at: 3000,
    snapshot: { children: [], terminals: [], errors: ['timeout'], terminalsError: 'timeout' },
  });
  assert.equal(termErr.background.S.terminals.length, 1, 'transient terminalsError must preserve prevBg.terminals');
  assert.equal(backgroundTasks(termErr, 'S')[0].status, 'unknown');

  // 4) settledStoppingTaskIds must NOT unlock on 'unknown' or before async feeds finish loading.
  assert.deepEqual(
    settledStoppingTaskIds(new Set(['bash:cmd1']), [{ id: 'bash:cmd1', status: 'unknown' }]),
    [],
    'unknown status must not release stopping lock',
  );
  assert.deepEqual(
    settledStoppingTaskIds(new Set(['workflow:w1']), [], { workflowsLoaded: false }),
    [],
    'unloaded workflow-list must not release stopping lock',
  );
  assert.deepEqual(
    settledStoppingTaskIds(new Set(['bash:cmd1']), [], { backgroundSettled: false }),
    [],
    'unsettled background snapshot must not release stopping lock',
  );
  assert.deepEqual(
    settledStoppingTaskIds(new Set(['bash:cmd1', 'workflow:w1']), [{ id: 'bash:cmd1', status: 'stopped' }], { workflowsLoaded: true }),
    ['bash:cmd1', 'workflow:w1'],
  );

  // 5) Mounted SourceBackgroundTasks holds stopping lock while task is unknown and releases when stopped.
  await withMountedDom(async ({ root }) => {
    const rowsStore = BgTasksUi.taskRowsStore;
    rowsStore.forget('S-stop');
    rowsStore.markStopping('S-stop', 'task', 'bash:cmd1');
    rowsStore.markStopping('S-stop', 'task', 'workflow:w1');
    await act(async () => {
      root.render(h(BgTasksUi.SourceBackgroundTasks, {
        sessionId: 'S-stop',
        tasks: [{ id: 'bash:cmd1', kind: 'bash', status: 'unknown', description: 'sleep 99' }],
        workflowsLoaded: false,
        onOpen: () => {},
        onStop: async () => {},
        renderWorkflow: () => null,
      }));
    });
    assert.equal(rowsStore.stopping('S-stop', 'task').has('bash:cmd1'), true, 'unknown bash keeps stopping lock');
    assert.equal(rowsStore.stopping('S-stop', 'task').has('workflow:w1'), true, 'unloaded workflow keeps stopping lock');

    await act(async () => {
      root.render(h(BgTasksUi.SourceBackgroundTasks, {
        sessionId: 'S-stop',
        tasks: [{ id: 'bash:cmd1', kind: 'bash', status: 'stopped', description: 'sleep 99' }],
        workflowsLoaded: true,
        onOpen: () => {},
        onStop: async () => {},
        renderWorkflow: () => null,
      }));
    });
    assert.equal(rowsStore.stopping('S-stop', 'task').size, 0, 'terminal status + loaded workflow feed release stopping lock');
    rowsStore.forget('S-stop');
  });

  // 6) Mounted Session Rail adapters (useTaskStop + useDismissedTaskIds) keep shared stopping locks
  //    when bash/agent tasks become unknown (filtered out of railSectionTasks) or workflowsLoaded is false.
  await withMountedDom(async ({ root }) => {
    const rowsStore = createTaskRowsStore();
    const dismissedStore = createDismissedTasksStore(null);
    const sessionRef = { id: 'S-rail' };
    rowsStore.markStopping('S-rail', 'task', 'bash:cmd1');
    rowsStore.markStopping('S-rail', 'task', 'agent:child1');
    rowsStore.markStopping('S-rail', 'task', 'workflow:w1');

    function RailHarness({ hostTasks, flags }) {
      const railTasks = RailUi.railSectionTasks(hostTasks);
      const hostValue = {
        tasks: railTasks,
        hostTasks,
        monitorsLoaded: true,
        taskStatusFlags: flags,
        rowsStore,
        dismissedStore,
        stopTask: async () => {},
      };
      return h(RailAdapters.SessionRailSectionsHostContext.Provider, { value: hostValue },
        h(function Inner() {
          RailAdapters.useDismissedTaskIds('S-rail');
          RailAdapters.useTaskStop({ sessionRef, tasks: railTasks });
          return null;
        }));
    }

    const unknownHostTasks = [
      { id: 'bash:cmd1', kind: 'bash', itemId: 'cmd1', processId: 'p1', status: 'unknown', description: 'sleep 99' },
      { id: 'agent:child1', kind: 'agent', threadId: 'child1', status: 'unknown', description: 'Worker' },
    ];
    await act(async () => {
      root.render(h(RailHarness, {
        hostTasks: unknownHostTasks,
        flags: { connected: true, backgroundSettled: true, workflowsLoaded: false, sessionLoaded: true },
      }));
    });
    assert.equal(rowsStore.stopping('S-rail', 'task').has('bash:cmd1'), true, 'Rail useTaskStop/useDismissedTaskIds must keep bash stopping lock while unknown');
    assert.equal(rowsStore.stopping('S-rail', 'task').has('agent:child1'), true, 'Rail useTaskStop/useDismissedTaskIds must keep agent stopping lock while unknown even when connected/sessionLoaded');
    assert.equal(rowsStore.stopping('S-rail', 'task').has('workflow:w1'), true, 'Rail useTaskStop/useDismissedTaskIds must keep workflow stopping lock while workflowsLoaded:false');

    // Once terminal and workflowsLoaded:true, all three locks release cleanly.
    await act(async () => {
      root.render(h(RailHarness, {
        hostTasks: [
          { id: 'bash:cmd1', kind: 'bash', itemId: 'cmd1', processId: 'p1', status: 'stopped', description: 'sleep 99' },
          { id: 'agent:child1', kind: 'agent', threadId: 'child1', status: 'stopped', description: 'Worker' },
        ],
        flags: { connected: true, backgroundSettled: true, workflowsLoaded: true, sessionLoaded: true },
      }));
    });
    assert.equal(rowsStore.stopping('S-rail', 'task').size, 0, 'Rail releases stopping locks once terminal and feeds settled');
  });
});

// ============================================================================
// 11. LONG-05
// ============================================================================
test('LONG-05: evictIdleThreads no longer leaks via backgroundStarts, late child backgroundSnapshot, stopped/stale terminals, and thread/deleted purges all buckets', () => {
  let s = { ...emptyState, approvalConnectionId: 'c1' };

  // (a) T1: command with processId interrupted by turn/completed without item/completed -> backgroundStarts cleaned.
  s = reduce(s, ev('turn/started', { threadId: 'T1', turn: { id: 't1' } }));
  s = reduce(s, ev('item/started', { threadId: 'T1', turnId: 't1', item: { id: 'cmd1', type: 'commandExecution', processId: 'p1', command: 'sleep 30', status: 'inProgress' } }));
  assert.ok(s.backgroundStarts.T1?.cmd1);
  s = reduce(s, ev('turn/completed', { threadId: 'T1', turn: { id: 't1', status: 'interrupted' } }));
  assert.equal(s.backgroundStarts.T1, undefined, 'turn/completed must clean settled backgroundStarts');

  // (b) T2: finished child receives stale backgroundSnapshot with status active -> must stay idle.
  s = reduce(s, { type: 'hydrate', id: 'T2', thread: { id: 'T2', turns: [{ id: 'u2', status: 'completed', items: [{ id: 'm2', type: 'agentMessage', text: 'ok' }] }] } });
  s = reduce(s, ev('thread/started', { thread: { id: 'child-T2', parentThreadId: 'T2', status: { type: 'active' } } }));
  s = reduce(s, ev('turn/started', { threadId: 'child-T2', turn: { id: 'ct2' } }));
  s = reduce(s, ev('turn/completed', { threadId: 'child-T2', turn: { id: 'ct2', status: 'completed' } }));
  assert.equal(s.threadStatus['child-T2'].type, 'idle');
  s = reduce(s, {
    type: 'backgroundSnapshot',
    id: 'T2',
    connectionId: 'c1',
    at: 2000,
    snapshot: { children: [{ id: 'child-T2', parentThreadId: 'T2', status: { type: 'active' } }], terminals: [] },
  });
  assert.equal(s.threadStatus['child-T2'].type, 'idle', 'late backgroundSnapshot must not overwrite settled child back to active');

  // (c) T3: stopped terminal retains live entry during stopping transition (avoiding transient status:'unknown')
  //     while evictIdleThreads still treats stoppedAt as non-live and evicts T3.
  s = reduce(s, { type: 'hydrate', id: 'T3', thread: { id: 'T3', turns: [{ id: 'u3', status: 'completed', items: [{ id: 'm3', type: 'agentMessage', text: 'ok' }] }] } });
  s = reduce(s, { type: 'backgroundSnapshot', id: 'T3', connectionId: 'c1', at: 1000, snapshot: { terminals: [{ itemId: 'c3', processId: 'p3', command: 'sleep 9' }], children: [] } });
  s = reduce(s, { type: 'backgroundStopped', id: 'T3', connectionId: 'c1', itemId: 'c3', processId: 'p3', at: 1500 });
  assert.equal(s.background.T3.knownTerminals.c3.stoppedAt, 1500, 'applyBackgroundStopped records stoppedAt');
  assert.equal(backgroundTasks(s, 'T3')[0].status, 'running', 'stopping bash stays running (not unknown) until next poll confirms gone');
  const afterGoneT3 = reduce(s, { type: 'backgroundSnapshot', id: 'T3', connectionId: 'c1', at: 2500, snapshot: { terminals: [], children: [] } });
  assert.equal(backgroundTasks(afterGoneT3, 'T3')[0].status, 'stopped', 'next empty poll settles stopped bash directly to stopped');

  // (d) T4: stale frozen terminal past 60s threshold no longer pins eviction.
  s = reduce(s, { type: 'hydrate', id: 'T4', thread: { id: 'T4', turns: [{ id: 'u4', status: 'completed', items: [{ id: 'm4', type: 'agentMessage', text: 'ok' }] }] } });
  s = reduce(s, { type: 'backgroundSnapshot', id: 'T4', connectionId: 'c1', at: 1000, snapshot: { terminals: [{ itemId: 'c4', processId: 'p4', command: 'sleep 9' }], children: [] } });
  s = reduce(s, { type: 'backgroundStale', id: 'T4', at: 2000 });

  // Fill T5..T10 and evict with maxIdle: 2 at now = 100_000 (past 60s stale window).
  for (let i = 5; i <= 10; i++) {
    const id = `T${i}`;
    s = reduce(s, { type: 'hydrate', id, thread: { id, turns: [{ id: `u${i}`, status: 'completed', items: [{ id: `m${i}`, type: 'agentMessage', text: id }] }] } });
  }
  s = reduce(s, {
    type: 'evict-idle-threads',
    keepIds: ['T10'],
    recentOrder: ['T1', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'T8', 'T9', 'T10'],
    maxIdle: 2,
    now: 100_000,
  });
  assert.equal(s.items.T1, undefined, 'T1 evicted after backgroundStarts cleanup');
  assert.equal(s.items.T2, undefined, 'T2 evicted after child preserved idle');
  assert.equal(s.items.T3, undefined, 'T3 evicted after applyBackgroundStopped');
  assert.equal(s.items.T4, undefined, 'T4 evicted after stale background window elapsed');

  // (e) thread/deleted and forget-thread purge all buckets including child threads.
  let d = reduce(emptyState, ev('thread/started', { thread: { id: 'P-del', status: { type: 'idle' } } }));
  d = reduce(d, ev('thread/started', { thread: { id: 'C-del', parentThreadId: 'P-del', status: { type: 'active' } } }));
  d = reduce(d, ev('turn/started', { threadId: 'C-del', turn: { id: 'tc' } }));
  d = reduce(d, ev('thread/tokenUsage/updated', { threadId: 'P-del', tokenUsage: { total: { totalTokens: 100 } } }));
  d = reduce(d, ev('thread/deleted', { threadId: 'P-del' }));
  assert.equal(d.threads['P-del'], undefined);
  assert.equal(d.threads['C-del'], undefined);
  assert.equal(d.childThreads['P-del'], undefined);
  assert.equal(d.threadParents['C-del'], undefined);
  assert.equal(d.agentLifecycle['C-del'], undefined);
  assert.equal(d.usage['P-del'], undefined);
  assert.equal(d.threadStatus['C-del'], undefined);
});

// ============================================================================
// 12. LONG-07
// ============================================================================
test('LONG-07: createDismissedTasksStore merges storage on concurrent writes and createBackgroundTerminalsSync evicts in LRU order', () => {
  // 1) Concurrent windows without immediate storage event delivery must not clobber each other.
  const bus = createMockBus({ emitEvents: false });
  const winA = bus.makeWindow();
  const winB = bus.makeWindow();
  const storeA = createDismissedTasksStore(winA.storage, winA.target);
  const storeB = createDismissedTasksStore(winB.storage, winB.target);

  storeB.dismiss('S2', ['bash:2']);
  storeA.dismiss('S1', ['bash:1']);
  const persisted = JSON.parse(bus.backing.get(DISMISSED_TASKS_KEY));
  assert.deepEqual(persisted, { S2: ['bash:2'], S1: ['bash:1'] }, 'storeA must merge disk state and preserve S2');

  assert.equal(storeA.forget('S1'), true);
  assert.deepEqual(JSON.parse(bus.backing.get(DISMISSED_TASKS_KEY)), { S2: ['bash:2'] });
  storeA.dispose();
  storeB.dispose();

  // 2) createBackgroundTerminalsSync trims by true LRU (revisiting S0 moves it to most recent).
  const bus2 = createMockBus();
  const win = bus2.makeWindow();
  const sync = createBackgroundTerminalsSync(win.storage, win.target);
  sync.write('c1', 'S0', { cmd0: { itemId: 'cmd0', processId: 'p0', seenAt: 100 } });
  for (let i = 1; i <= 19; i++) {
    sync.write('c1', `S${i}`, { [`cmd${i}`]: { itemId: `cmd${i}`, processId: `p${i}`, seenAt: 100 + i } });
  }
  // Revisit S0 before S20 arrives -> S0 becomes newest, S1 becomes oldest and is evicted.
  sync.write('c1', 'S0', { cmd0: { itemId: 'cmd0', processId: 'p0', seenAt: 100 } });
  sync.write('c1', 'S20', { cmd20: { itemId: 'cmd20', processId: 'p20', seenAt: 500 } });
  assert.ok(sync.read('c1', 'S0'), 'recently revisited S0 must survive 20-session LRU trim');
  assert.equal(sync.read('c1', 'S1'), null, 'least recently used S1 evicted');
  assert.equal(sync.forget('S0'), true);
  assert.equal(sync.read('c1', 'S0'), null);
  sync.dispose();
});

// ============================================================================
// 13. LONG-08
// ============================================================================
test('LONG-08: resolveModelWorkflowRun does not fall back to Date.now() and returns stable memoized references', async () => {
  const item = {
    id: 'call-1',
    status: 'interrupted',
    workflowRun: { id: 'wf-1', source: 'model', status: 'running', background: false, startedAt: 1000 },
  };
  const first = resolveModelWorkflowRun(item, { connected: true });
  await new Promise((r) => setTimeout(r, 25));
  const second = resolveModelWorkflowRun(item, { connected: true });
  assert.equal(first.status, 'stopped');
  assert.equal(first.completedAt, undefined, 'no fabricated Date.now() completedAt');
  assert.equal(first.durationMs, undefined, 'no drifting Date.now() durationMs');
  assert.strictEqual(first, second, 'identical reference across renders/polls');

  // With explicit deterministic timestamp (connectionInterruptedAt or completedAtMs), completedAt & durationMs are fixed and stable.
  const timedItem = {
    id: 'call-2',
    status: 'interrupted',
    [connectionInterrupted]: true,
    [connectionInterruptedAt]: 6000,
    workflowRun: { id: 'wf-2', source: 'model', status: 'running', background: false, startedAt: 1000 },
  };
  const t1 = resolveModelWorkflowRun(timedItem, { connected: false });
  await new Promise((r) => setTimeout(r, 15));
  const t2 = resolveModelWorkflowRun(timedItem, { connected: false });
  assert.equal(t1.completedAt, 6000);
  assert.equal(t1.durationMs, 5000);
  assert.strictEqual(t1, t2);
});

// ============================================================================
// 14. LONG-09
// ============================================================================
test('LONG-09: SourceBackgroundTasks waits for async feeds before dropping focusTask, only opens bash rows, and guards optional onFinishedExpanded', async () => {
  await withMountedDom(async ({ root }) => {
    const rowsStore = BgTasksUi.taskRowsStore;
    rowsStore.forget('S-focus');

    // 1) Monitor focusTask waits for monitor-state feed, expands Finished, opens bash row, then fires onFocusDone.
    let resolveMonitors;
    const monitorPromise = new Promise((r) => { resolveMonitors = r; });
    const desktop = {
      call: (action) => (action === 'monitor-state' ? monitorPromise : Promise.resolve([])),
      onEvent: () => () => {},
    };
    let expandedCalls = 0;
    let focusDoneCalls = 0;
    const renderPanel = (props = {}) => act(async () => {
      root.render(h(BgTasksUi.SourceBackgroundTasks, {
        sessionId: 'S-focus',
        tasks: [],
        focusTask: 'monitor:m1',
        onFocusDone: () => { focusDoneCalls += 1; },
        finishedExpanded: false,
        onFinishedExpanded: (v) => { if (v) expandedCalls += 1; },
        desktop,
        onOpen: () => {},
        onStop: async () => {},
        renderWorkflow: () => null,
        ...props,
      }));
      await new Promise((r) => setTimeout(r, 20));
    });

    await renderPanel();
    assert.equal(focusDoneCalls, 0, 'must not drop focusTask while monitorFeed is still null');
    assert.equal(expandedCalls, 0);

    // Resolve monitor-state with finished monitor m1.
    await act(async () => {
      resolveMonitors([{ id: 'm1', command: 'tail -f log', status: 'completed', startedAt: 1000, durationMs: 500 }]);
      await Promise.resolve();
      await new Promise((r) => setTimeout(r, 20));
    });
    assert.equal(rowsStore.isOpen('S-focus', 'monitor:m1'), true, 'bash/monitor focusTask opens its row');
    assert.equal(expandedCalls, 1, 'expands Finished section once monitor arrives');
    assert.equal(focusDoneCalls, 0, 'waits until controlled finishedExpanded flips to true before scrolling & clearing');

    await renderPanel({ finishedExpanded: true });
    assert.equal(focusDoneCalls, 1, 'fires onFocusDone after Finished section opens');

    // 2) Workflow focusTask (non-bash) waits for workflowsLoaded, does NOT pollute openRows, and handles missing onFinishedExpanded.
    await act(async () => { rowsStore.forget('S-focus'); });
    let wfFocusDone = 0;
    await act(async () => {
      root.render(h(BgTasksUi.SourceBackgroundTasks, {
        sessionId: 'S-focus',
        tasks: [],
        workflowsLoaded: false,
        focusTask: 'workflow:w1',
        onFocusDone: () => { wfFocusDone += 1; },
        onOpen: () => {},
        onStop: async () => {},
        renderWorkflow: (task) => h('div', { 'data-task-id': task.id }, task.description),
      }));
      await new Promise((r) => setTimeout(r, 20));
    });
    assert.equal(wfFocusDone, 0, 'waits while workflowsLoaded is false');

    await act(async () => {
      root.render(h(BgTasksUi.SourceBackgroundTasks, {
        sessionId: 'S-focus',
        tasks: [{ id: 'workflow:w1', kind: 'workflow', status: 'completed', description: 'Done wf', run: { id: 'w1', status: 'completed' } }],
        workflowsLoaded: true,
        focusTask: 'workflow:w1',
        onFocusDone: () => { wfFocusDone += 1; },
        onOpen: () => {},
        onStop: async () => {},
        renderWorkflow: (task) => h('div', { 'data-task-id': task.id }, task.description),
      }));
      await new Promise((r) => setTimeout(r, 25));
    });
    assert.equal(wfFocusDone, 1, 'completes focus without crashing when onFinishedExpanded is undefined');
    assert.equal(rowsStore.isOpen('S-focus', 'workflow:w1'), false, 'non-bash workflow must not pollute taskRowsStore.openRows');
    await act(async () => { rowsStore.forget('S-focus'); });
  });

  // main.jsx resets taskFocus when switching sessions (!retry).
  assert.match(mainSrc, /if \(!retry\) \{\s*setTaskFocus\(null\);/);
});

// ============================================================================
// 15. LONG-10
// ============================================================================
test('LONG-10: StopsIn/Countdown do not spin expired intervals, viewNudge cleans timer on unmount, and agentOpeners avoids strong DOM refs', async () => {
  await withMountedDom(async ({ root }) => {
    const activeIntervals = new Set();
    const origSetInterval = globalThis.setInterval;
    const origClearInterval = globalThis.clearInterval;
    let nextId = 1;
    globalThis.setInterval = (fn, ms) => {
      const id = nextId++;
      activeIntervals.add(id);
      return id;
    };
    globalThis.clearInterval = (id) => {
      activeIntervals.delete(id);
    };
    try {
      const past = Date.now() - 5000;
      await act(async () => {
        root.render(h(React.Fragment, null,
          h(BgTasksUi.TaskCard, {
            task: { id: 'monitor:m1', kind: 'bash', taskType: 'monitor_mcp', status: 'running', description: 'Watch', stopsAt: past },
            sessionId: 'S',
            expanded: false,
            stopping: false,
            onStop: () => {},
            onOpen: () => {},
            onToggle: () => {},
          }),
          h(BgTasksUi.LoopCard, {
            loop: { id: 'l1', prompt: 'Ping', recurring: true, cron: '* * * * *', nextFireAt: past },
            stopping: false,
          }),
        ));
      });
      assert.equal(activeIntervals.size, 0, 'expired StopsIn and Countdown must not leave active setIntervals');
    } finally {
      globalThis.setInterval = origSetInterval;
      globalThis.clearInterval = origClearInterval;
    }
  });

  // Verify main.jsx unmount cleanup for viewNudge and WeakRef + cleanup for agentOpeners.
  assert.match(mainSrc, /clearTimeout\(viewNudge\.current\.timer\); viewNudge\.current\.timer = null;/);
  assert.match(mainSrc, /elementRef:\s*typeof WeakRef === "function" \? new WeakRef\(opener\) : null/);
  assert.match(mainSrc, /agentOpeners\.current\.clear\(\)/);
  assert.match(mainSrc, /if \(leaving && leaving !== id\) agentOpeners\.current\.delete\(leaving\)/);
});

// ============================================================================
// 16. XCONTRACT-05
// ============================================================================
test('XCONTRACT-05: createCustomizeStore forwards cwd on skill-toggle for repo and plugin skills while keeping user skill payload compatible', async () => {
  const calls = [];
  const call = async (_action, payload) => {
    calls.push(payload);
    if (payload.operation === 'skills') {
      return {
        data: [{
          cwd: '/trusted/project',
          skills: [
            { name: 'proj-helper', description: 'Repo skill', path: '/trusted/project/.gemini/skills/proj-helper/SKILL.md', scope: 'repo', enabled: true },
            { name: 'ext-helper', description: 'Plugin skill', path: '/trusted/project/.gemini/extensions/e1/skills/ext-helper/SKILL.md', scope: 'user', pluginId: 'e1', enabled: true },
            { name: 'user-helper', description: 'User skill', path: '/home/u/.gemini/skills/user-helper/SKILL.md', scope: 'user', enabled: true },
          ],
        }],
        updatedAt: {},
      };
    }
    if (payload.operation === 'skill-toggle') {
      return { effectiveEnabled: payload.enabled };
    }
    throw new Error(`Unexpected operation ${payload.operation}`);
  };

  const store = createCustomizeStore({ call });
  await store.loadSkills({ cwd: '/trusted/project' });

  await store.setSkillEnabled('/trusted/project/.gemini/skills/proj-helper/SKILL.md', false);
  assert.deepEqual(calls.at(-1), {
    operation: 'skill-toggle',
    path: '/trusted/project/.gemini/skills/proj-helper/SKILL.md',
    enabled: false,
    cwd: '/trusted/project',
  });

  await store.setSkillEnabled('/trusted/project/.gemini/extensions/e1/skills/ext-helper/SKILL.md', false);
  assert.deepEqual(calls.at(-1), {
    operation: 'skill-toggle',
    path: '/trusted/project/.gemini/extensions/e1/skills/ext-helper/SKILL.md',
    enabled: false,
    cwd: '/trusted/project',
  });

  await store.setSkillEnabled('/home/u/.gemini/skills/user-helper/SKILL.md', false);
  assert.deepEqual(calls.at(-1), {
    operation: 'skill-toggle',
    path: '/home/u/.gemini/skills/user-helper/SKILL.md',
    enabled: false,
  });
});

// ============================================================================
// 17. XCONTRACT-07 renderer side: connectorActions forwards cwd on mcp-login / mcp-logout / mcp-remove
// ============================================================================
test('XCONTRACT-07 renderer: connectorActions forwards cwd when provided and omits it when absent', async () => {
  await withMountedDom(async () => {
    const CustomizeUi = await server.ssrLoadModule('/src/source-customize.jsx');
    const calls = [];
    const call = async (payload) => {
      calls.push(payload);
      if (payload.operation === 'mcp-login') return { authorizationUrl: 'https://auth.example.test/mcp' };
      return {};
    };
    const store = { loadMcp: async () => {} };
    const withCwd = CustomizeUi.connectorActions({ call, store, threadId: null, cwd: '/trusted/proj', onOpenExternal: async () => {} });
    await withCwd.signIn({ name: 'projSrv' });
    await withCwd.signOut({ name: 'projSrv' });
    await withCwd.remove({ name: 'projSrv' });
    assert.deepEqual(calls, [
      { operation: 'mcp-login', name: 'projSrv', threadId: null, cwd: '/trusted/proj' },
      { operation: 'mcp-logout', name: 'projSrv', threadId: null, cwd: '/trusted/proj' },
      { operation: 'mcp-remove', name: 'projSrv', threadId: null, cwd: '/trusted/proj' },
    ]);

    calls.length = 0;
    const withoutCwd = CustomizeUi.connectorActions({ call, store, threadId: null, onOpenExternal: async () => {} });
    await withoutCwd.remove({ name: 'userSrv' });
    assert.deepEqual(calls, [{ operation: 'mcp-remove', name: 'userSrv', threadId: null }]);
  });
});

test('Codex activity: View transcript opens the child from the mounted Background tasks pane', async () => {
  const item = { type:'subAgentActivity', id:'call-1', kind:'started', agentThreadId:'child', agentPath:'/root/layout' };
  const state = reduce(emptyState, ev('item/completed', {threadId:'parent', turnId:'t', item}));
  await withMountedDom(async ({root, container}) => {
    let opened;
    await act(async () => {
      root.render(h(BgTasksUi.SourceBackgroundTasks, {
        sessionId:'parent', tasks:backgroundTasks(state, 'parent'), desktop:null,
        onOpen:(source, threadId) => { opened = [source.id, source.senderThreadId, threadId]; },
      }));
    });
    const button = findButtonByText(container, 'View transcript');
    assert.ok(button);
    await act(async () => reactProps(button).onClick({currentTarget:button}));
    assert.deepEqual(opened, ['call-1', 'parent', 'child']);
  });
});
