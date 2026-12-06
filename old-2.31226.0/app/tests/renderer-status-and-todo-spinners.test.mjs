// 0.3.6 renderer status & stale in_progress spinner fix (74b7d977) + shared model regressions for v0.1.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';

import { emptyState, reduce, isSessionRunning } from '../src/state.js';
import { connectionInterrupted, planSuperseded } from '../src/item-observation.mjs';
import { todoChecklist, markSupersededTodoItems, markPlanSuperseded, genericToolLabel, genericToolBody } from '../src/generic-tool-model.mjs';
import { withTurnBoxRows } from '../src/turn-plan-model.mjs';
import { agentStatus, agentView, agentAggregateView } from '../src/agent-model.mjs';
import { resolveModelWorkflowRun, withModelWorkflowRows } from '../src/model-workflow-model.mjs';
import { canSendNow, canSteerCore, queuedEntryLanded } from '../src/queued-messages-model.mjs';
import { backgroundTasks, taskSections, restorableRunningTaskIds, settledStoppingTaskIds } from '../src/background-tasks-model.mjs';

const appRoot = path.resolve(import.meta.dirname, '..');
const h = React.createElement;
const ev = (method, params) => ({ event: { kind: 'notification', method, params } });

const todoCall = (id, turnId, tool = 'update_steps', steps = [{ title: 'Inspect', status: 'done' }, { title: 'Edit', status: 'in_progress' }]) => ({
  id,
  type: 'dynamicToolCall',
  namespace: null,
  tool,
  turnId,
  status: 'completed',
  arguments: tool === 'update_steps' || tool === 'Run update_steps' ? { steps } : { todos: steps.map((s) => ({ content: s.title, status: s.status === 'done' ? 'completed' : s.status })) },
  contentItems: [],
});

const turnTool = (id, turnId, tool, args = {}) => ({
  id,
  type: 'mcpToolCall',
  server: 'code_desktop',
  tool,
  turnId,
  status: 'completed',
  arguments: args,
  result: { content: [{ type: 'text', text: 'ok' }] },
});

let server, GenericToolModel, GenericToolUi, SessionUi, ToolGroupUi, AgentUi;
before(async () => {
  server = await createServer({
    configFile: false,
    root: appRoot,
    plugins: [react()],
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    appType: 'custom',
    logLevel: 'error',
  });
  GenericToolModel = await server.ssrLoadModule('/src/generic-tool-model.mjs');
  GenericToolUi = await server.ssrLoadModule('/src/source-generic-tool.jsx');
  SessionUi = await server.ssrLoadModule('/src/source-session.jsx');
  ToolGroupUi = await server.ssrLoadModule('/src/source-tool-group.jsx');
  AgentUi = await server.ssrLoadModule('/src/source-agent.jsx');
});
after(() => server?.close());

test('74b7d977: todoChecklist downgrades in_progress to pending when live:false, planSuperseded, or connectionInterrupted', () => {
  const item = todoCall('st1', 't1');
  assert.deepEqual(todoChecklist(item), [{ step: 'Inspect', status: 'completed' }, { step: 'Edit', status: 'inProgress' }]);
  assert.deepEqual(todoChecklist(item, { live: false }), [{ step: 'Inspect', status: 'completed' }, { step: 'Edit', status: 'pending' }]);

  const superseded = markPlanSuperseded(item);
  assert.equal(superseded[planSuperseded], true);
  assert.equal(markPlanSuperseded(item), superseded, 'WeakMap preserves object identity across renders');
  assert.deepEqual(todoChecklist(superseded), [{ step: 'Inspect', status: 'completed' }, { step: 'Edit', status: 'pending' }]);

  const interrupted = Object.defineProperties({}, { ...Object.getOwnPropertyDescriptors(item), [connectionInterrupted]: { value: true } });
  assert.deepEqual(todoChecklist(interrupted), [{ step: 'Inspect', status: 'completed' }, { step: 'Edit', status: 'pending' }]);
});

test('74b7d977: markSupersededTodoItems stops stale spinners on earlier, completed, interrupted, or turn-tool-superseded todos', () => {
  const first = todoCall('st1', 't1', 'update_steps');
  const second = todoCall('st2', 't1', 'update_steps');
  const failed = { ...todoCall('st-fail', 't1', 'update_steps'), status: 'failed', error: { message: 'bad' } };

  // Two update_steps in active turn t1: only the latest non-failed one remains live.
  const active = markSupersededTodoItems([first, second, failed], { responding: true, activeTurnId: 't1' });
  assert.equal(active[0][planSuperseded], true, 'earlier update_steps superseded by newer one');
  assert.equal(active[1][planSuperseded], undefined, 'latest non-failed update_steps stays live (ignores failed follow-up)');
  assert.equal(todoChecklist(active[0])[1].status, 'pending');
  assert.equal(todoChecklist(active[1])[1].status, 'inProgress');

  // Turn ended (responding: false): both are superseded so no spinner lingers.
  const settled = markSupersededTodoItems([first, second], { responding: false, activeTurnId: null });
  assert.equal(settled[0][planSuperseded], true);
  assert.equal(settled[1][planSuperseded], true);

  // Turn t1 superseded by active turn t2.
  const nextTurn = markSupersededTodoItems([first, second], { responding: true, activeTurnId: 't2' });
  assert.equal(nextTurn[0][planSuperseded], true);
  assert.equal(nextTurn[1][planSuperseded], true);

  // Turn t1 interrupted.
  const interrupted = markSupersededTodoItems([first], { responding: true, activeTurnId: 't1', interruptedTurns: { t1: true } });
  assert.equal(interrupted[0][planSuperseded], true);

  // Superseded by a later non-failed update_plan or wrap_up in the same turn.
  const afterPlan = markSupersededTodoItems([first, turnTool('up1', 't1', 'update_plan', { items: [{ content: 'A', status: 'in_progress' }] })], { responding: true, activeTurnId: 't1' });
  assert.equal(afterPlan[0][planSuperseded], true);

  // Also works when items are already grouped inside a fileToolGroup.
  const grouped = markSupersededTodoItems([{ id: 'g1', type: 'fileToolGroup', toolGroup: [first, second] }], { responding: true, activeTurnId: 't1' });
  assert.equal(grouped[0].toolGroup[0][planSuperseded], true);
  assert.equal(grouped[0].toolGroup[1][planSuperseded], undefined);
});

test('74b7d977: withTurnBoxRows marks TodoWrite / update_steps superseded before stripping update_plan / wrap_up', () => {
  const earlier = todoCall('st1', 't1', 'TodoWrite');
  const later = todoCall('st2', 't2', 'update_steps');
  const wrap = turnTool('wu1', 't1', 'wrap_up', { summary: 'Done', next_actions: [{ id: 'a1', label: 'Next' }] });
  const rows = withTurnBoxRows([earlier, wrap, later]);
  assert.equal(rows.length, 2, 'wrap_up row removed');
  assert.equal(rows[0][planSuperseded], true, 'todo before wrap_up marked superseded');
  assert.equal(rows[1][planSuperseded], undefined, 'todo after wrap_up remains unmarked');
  assert.equal(todoChecklist(rows[0])[1].status, 'pending');
  assert.equal(todoChecklist(rows[1])[1].status, 'inProgress');
});

test('74b7d977 SSR: SourceGenericToolBody and SourceMessage stop Spinner on superseded or idle todos', () => {
  const liveTodo = todoCall('st-live', 't1', 'todo_write');
  const supersededTodo = GenericToolModel.markPlanSuperseded(liveTodo);

  const liveHtml = renderToStaticMarkup(h(GenericToolUi.SourceGenericToolBody, { item: liveTodo, state: 'done', todoLive: true }));
  assert.match(liveHtml, /data-state="in_progress"/);
  assert.match(liveHtml, /data-cds="Spinner"/);

  const deadPropHtml = renderToStaticMarkup(h(GenericToolUi.SourceGenericToolBody, { item: liveTodo, state: 'done', todoLive: false }));
  assert.doesNotMatch(deadPropHtml, /data-state="in_progress"/);
  assert.doesNotMatch(deadPropHtml, /data-cds="Spinner"/);

  const supersededHtml = renderToStaticMarkup(h(GenericToolUi.SourceGenericToolBody, { item: supersededTodo, state: 'done' }));
  assert.doesNotMatch(supersededHtml, /data-state="in_progress"/);
  assert.doesNotMatch(supersededHtml, /data-cds="Spinner"/);

  // SourceMessage with agentContext.state where session is idle also stops the spinner.
  const idleState = { ...emptyState, active: { s1: null } };
  const msgHtml = renderToStaticMarkup(h(SessionUi.SourceMessage, {
    item: liveTodo,
    sessionKey: 's1',
    transcriptView: 'verbose',
    agentContext: { state: idleState, onOpen: () => {} },
  }));
  assert.doesNotMatch(msgHtml, /data-cds="Spinner"/);
});

test('Antigravity ask_question renders as questions body with Asked label', () => {
  const q = {
    id: 'aq1',
    type: 'dynamicToolCall',
    namespace: null,
    tool: 'ask_question',
    status: 'inProgress',
    arguments: { questions: [{ id: 'q1', header: 'Choice', question: 'Pick one?' }] },
  };
  assert.deepEqual(genericToolLabel(q, 'busy'), { label: 'Asking', meta: 'Choice' });
  assert.equal(genericToolBody(q, 'busy'), 'questions');
});

test('shared model upgrades: declined subagent -> denied, disconnect workflow/session state, steer gating, background settling', () => {
  // 1. Declined collabAgentToolCall -> denied (not unknown / running)
  assert.equal(agentStatus('declined'), 'denied');
  const declined = { id: 'sp1', type: 'collabAgentToolCall', tool: 'spawnAgent', turnId: 't1', status: 'declined', receiverThreadIds: ['c1'], agentsStates: { c1: { status: 'declined' } } };
  const sDeclined = reduce(emptyState, ev('item/completed', { threadId: 'P', turnId: 't1', item: declined }));
  assert.equal(agentView(sDeclined, declined, 'c1').status, 'denied');
  assert.equal(agentAggregateView(sDeclined, declined).status, 'denied');
  const bgSections = taskSections(backgroundTasks(sDeclined, 'P'));
  assert.equal(bgSections.running.length, 0);
  assert.equal(bgSections.finished.length, 1);

  const groupHtml = renderToStaticMarkup(h(ToolGroupUi.SourceToolGroup, {
    item: { id: 'g-dec', toolGroup: [declined] },
    renderItem: () => null,
    agentContext: { state: sDeclined, onOpen: () => {} },
    sessionKey: 'P',
  }));
  assert.match(groupHtml, /data-group-state="denied"/);
  const agentHtml = renderToStaticMarkup(h(AgentUi.SourceAgentTool, {
    item: declined,
    context: { state: sDeclined, onOpen: () => {} },
  }));
  assert.match(agentHtml, /data-agent-state="denied"/);
  assert.match(agentHtml, /Denied/);

  // 2. Disconnected model workflow settles to stopped (does not stay running)
  const wf = { id: 'wf1', status: 'running', background: true, workflowProgress: [{ type: 'workflow_agent', state: 'progress', startedAt: 100 }] };
  const wfItem = { id: 'm1', type: 'dynamicToolCall', status: 'completed', workflowRun: wf };
  assert.equal(resolveModelWorkflowRun(wfItem, { connected: false }).status, 'stopped');
  const wfRows = withModelWorkflowRows([wfItem], { connected: false });
  assert.equal(wfRows[0].workflowRun.status, 'stopped');

  // 3. Disconnected session is not running
  assert.equal(isSessionRunning({ id: 'P' }, { ...emptyState, active: { P: 't1' } }, { connected: false }), false);
  assert.equal(isSessionRunning({ id: 'P' }, { ...emptyState, active: { P: 't1' } }, { connected: true }), true);

  // 4. Steer gating via canSteerCore
  assert.equal(canSteerCore({ capabilities: { unsupportedMethods: ['turn/steer'] } }), false);
  assert.equal(canSteerCore({ capabilities: {} }), true);
  const queue = { threadId: 'P', entries: [{ id: 'q1', input: [{ type: 'text', text: 'hello' }] }], lockedIds: [] };
  assert.equal(canSendNow(queue, 'q1', { turnId: 't1', connected: true, archived: false, steerable: false }), false);
  assert.equal(canSendNow(queue, 'q1', { turnId: 't1', connected: true, archived: false, steerable: true }), true);
  assert.equal(queuedEntryLanded({ id: 'q1', clientUserMessageId: 'u-client' }, [{ id: 'm1', clientId: 'u-client', type: 'userMessage' }]), true);

  // 5. Background task restore/settle helpers
  assert.deepEqual(restorableRunningTaskIds([{ id: 'bash:c1', kind: 'bash', itemId: 'c1', status: 'running' }], { backgroundFresh: false }), []);
  assert.deepEqual(settledStoppingTaskIds(new Set(['bash:c1']), [{ id: 'bash:c1', kind: 'bash', status: 'stopped' }], { connected: true, backgroundSettled: true }), ['bash:c1']);
});
