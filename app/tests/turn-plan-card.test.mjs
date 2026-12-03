// turn-plan: the ccd_turn calls in the transcript become the task list card, the next-step box and the settled receipts.
// The host items go through turnMessages() into the original 3.6556.2 c4ea84cb3 Br / Ir (generated/turn-plan/turn-tail.mjs;
// 2.42304.0 c1ebb1aa4 Rt / Ft); the Code turn box (source-turn-box.jsx, generated cccc2cf0a pj / vj / ZA) and the settled
// receipt (generated c96d752d0 Ytt over cb6930dae's question receipt) render under SSR with the official DOM. The real state.js reducer drives the
// items. No browser, no DOM, no network, no port (Vite in middleware mode with hmr / ws off), no real session.
import './support/official-dom-at-load.mjs'; // U-ALL-FIX-1126 integration: cds-core (wave cc3) reads document at load
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import { emptyState, reduce } from '../src/state.js';
import { codeTurnTail, promptRowOf, settledWrapUps, taskTodosOf, toolArgs, turnMessages, turnToolOf, withTurnBoxRows } from '../src/turn-plan-model.mjs';

const app = path.resolve(import.meta.dirname, '..');
const count = (text, needle) => text.split(needle).length - 1;
let server, M, A, S;
before(async () => {
  server = await createServer({ configFile: false, root: app, plugins: [react()],
    server: { middlewareMode: true, hmr: false, ws: false, watch: null }, appType: 'custom', logLevel: 'error' });
  M = await server.ssrLoadModule('/src/source-turn-box.jsx');
  A = await server.ssrLoadModule('/src/source-turn-box-adapters.jsx');
  S = await server.ssrLoadModule('/src/source-settled-turn-box.jsx');
});
after(async () => { await server?.close(); });

const event = (method, params) => ({ kind: 'notification', method, params });
const apply = (state, method, params) => reduce(state, { event: event(method, params) });
const user = (id, turnId, text = id) => ({ id, type: 'userMessage', turnId, content: [{ type: 'text', text }] });
const call = (id, tool, args, extra = {}) => ({ id, type: 'mcpToolCall', server: 'code_desktop', tool, arguments: args, status: 'completed',
  result: { content: [{ type: 'text', text: 'ok' }] }, ...extra });
const PLAN = [{ content: 'Read the code', status: 'in_progress' }, { content: 'Fix the bug', status: 'pending' }, { content: 'Run the tests', status: 'pending' }];
const WRAP = { recap: 'Fixed the bug. Nothing committed yet.', ask: 'Commit the fix?', actions: [{ label: 'Yes, commit', message: 'Commit the fix now' }] };

function session() {
  let state = emptyState;
  const step = (method, params) => { state = apply(state, method, params); return state; };
  step('turn/started', { threadId: 'P', turn: { id: 't1' } });
  step('item/completed', { threadId: 'P', turnId: 't1', item: user('u1', 't1') });
  return { get state() { return state; }, step };
}
const item = (s, value) => s.step('item/completed', { threadId: 'P', turnId: 't1', item: value });
function hostFor(state, extra = {}) {
  let host = null;
  function Probe() { host = M.useCodeTurnBoxHost({ state, planMarks: {}, currentId: 'P', requestOwner: (r) => r.params.threadId, ...extra }); return null; }
  renderToStaticMarkup(React.createElement(Probe));
  return host;
}
const ref = { id: 'P', type: 'local' };
const mount = (state, props = {}, extra = {}) => {
  const host = hostFor(state, extra);
  return renderToStaticMarkup(React.createElement(A.TurnBoxHost.Provider, { value: host },
    React.createElement(M.SourceTurnBoxMount, { host, scope: M.createTurnBoxScope(), placement: { slotEl: null, placeable: true },
      sessionRef: ref, isResponding: !!state.active.P, latestPromptId: 'u1', composerRef: { current: null }, hasComposerDraft: () => false, ...props })));
};

test('turnToolOf / toolArgs: the code_desktop server, OpenCode prefixes, a JSON string input', () => {
  assert.equal(turnToolOf(call('a', 'update_plan', {})), 'update_plan');
  assert.equal(turnToolOf(call('a', 'wrap_up', {})), 'wrap_up');
  assert.equal(turnToolOf({ type: 'dynamicToolCall', tool: 'code_desktop_wrap_up' }), 'wrap_up');
  assert.equal(turnToolOf({ type: 'dynamicToolCall', name: 'mcp__code_desktop__update_plan' }), 'update_plan');
  assert.equal(turnToolOf({ type: 'mcpToolCall', server: 'other', tool: 'update_plan' }), null);
  assert.equal(turnToolOf({ type: 'mcpToolCall', server: 'code_desktop', tool: 'mark_chapter' }), null);
  assert.deepEqual(toolArgs({ arguments: '{"advance":true}' }), { advance: true });
});

test('turnMessages: the host items as the SDK messages Rt reads (official tool names, results, turn ends)', () => {
  const items = [user('u1', 't1'), call('c1', 'update_plan', { items: PLAN, scope: 'first_task' }, { turnId: 't1' }),
    { id: 'm1', type: 'agentMessage', text: 'ok', turnId: 't1' }, call('c2', 'update_plan', { advance: true }, { turnId: 't1', status: 'failed', result: { isError: true, content: [] } }),
    user('u2', 't2'), { id: 'x', type: 'commandExecution', status: 'inProgress', turnId: 't2' }];
  const { messages } = turnMessages(items, { activeTurnId: 't2' });
  assert.deepEqual(messages.map((m) => m.type), ['user', 'assistant', 'user', 'assistant', 'assistant', 'user', 'result', 'user', 'assistant']);
  assert.equal(messages[1].message.content[0].name, 'mcp__ccd_turn__update_plan');
  assert.equal(messages[4].message.content[0].name, 'mcp__ccd_turn__update_plan');
  assert.equal(messages[5].message.content[0].is_error, true);
  assert.deepEqual([messages[6].subtype, messages[6].uuid], ['success', 'result:t1']);
  assert.equal(turnMessages(items, { activeTurnId: null, turnErrors: { t2: { message: 'x' } } }).messages.at(-1).subtype, 'error_during_execution');
});

test('codeTurnTail (official Rt): plan, advance, wrap_up checks every step off and keeps the list, Mt completes the last step', () => {
  const base = [user('u1', 't1'), call('c1', 'update_plan', { items: PLAN, scope: 'first_task' }, { turnId: 't1' }),
    call('c2', 'update_plan', { done: [1, 2], start: 3 }, { turnId: 't1' })];
  const running = codeTurnTail({ items: base, latestPromptId: 'u1', activeTurnId: 't1' });
  assert.deepEqual(running.plan.map((t) => [t.id, t.content, t.status]), [['plan-0', 'Read the code', 'completed'], ['plan-1', 'Fix the bug', 'completed'], ['plan-2', 'Run the tests', 'in_progress']]);
  assert.equal(running.planTouchedThisTurn, true);
  assert.equal(running.wrapUp, null);
  // The turn ended cleanly with only the last step open: Mt completes it.
  const ended = codeTurnTail({ items: base, latestPromptId: 'u1', activeTurnId: null });
  assert.deepEqual(ended.plan.map((t) => t.status), ['completed', 'completed', 'completed']);
  assert.equal(ended.turnSettled, true);
  assert.equal(ended.workedWithoutWrapUp, false, 'only update_plan calls: no work (C)');
  const worked = codeTurnTail({ items: [...base, { id: 'x', type: 'commandExecution', status: 'completed', turnId: 't1' }], latestPromptId: 'u1', activeTurnId: null });
  assert.equal(worked.workedWithoutWrapUp, true);
  // A failed turn keeps it open.
  assert.deepEqual(codeTurnTail({ items: base, latestPromptId: 'u1', activeTurnId: null, turnErrors: { t1: { message: 'x' } } }).plan.map((t) => t.status), ['completed', 'completed', 'in_progress']);
  // wrap_up: every step checked off, the list before kept, the box's wrapUp parsed.
  const wrapped = [...base.slice(0, 2), call('w1', 'wrap_up', WRAP, { turnId: 't1' })];
  const tail = codeTurnTail({ items: wrapped, latestPromptId: 'u1', activeTurnId: 't1' });
  assert.deepEqual(tail.plan.map((t) => t.status), ['completed', 'completed', 'completed']);
  assert.deepEqual(tail.planBeforeWrapUp.map((t) => t.status), ['in_progress', 'pending', 'pending']);
  assert.deepEqual(tail.wrapUp, { recap: WRAP.recap, blocked: false, next: { ask: 'Commit the fix?', actions: [{ kind: 'send', label: 'Yes, commit', message: 'Commit the fix now' }] } });
  assert.equal(tail.wrapUpCallId, 'w1');
  assert.deepEqual(tail.wrapUpReceipt, tail.wrapUp);
  assert.equal(tail.workedWithoutWrapUp, false);
  // A failed wrap_up is not the box's.
  assert.equal(codeTurnTail({ items: [...base.slice(0, 2), call('w1', 'wrap_up', WRAP, { turnId: 't1', status: 'failed', result: { isError: true, content: [] } })], latestPromptId: 'u1', activeTurnId: 't1' }).wrapUp, null);
  // A native plan (turn/plan/updated) is not the box's: the update_plan branch reads the ccd_turn calls only.
  assert.equal(codeTurnTail({ items: [user('u1', 't1')], latestPromptId: 'u1', activeTurnId: 't1' }).plan, null);
});

test('settledWrapUps (Ft / It / Lt) and withTurnBoxRows: receipts before the prompt that answered them, ccd_turn rows dropped', () => {
  const items = [user('u1', 't1'), call('c1', 'update_plan', { items: PLAN, scope: 'first_task' }, { turnId: 't1' }), call('w1', 'wrap_up', WRAP, { turnId: 't1' }),
    user('u2', 't2', 'Commit the fix now'), call('w2', 'wrap_up', { outcome: 'Old style outcome.' }, { turnId: 't2' })];
  const settled = settledWrapUps(items, { activeTurnId: 't2' });
  assert.deepEqual([...settled.keys()], ['u2']);
  assert.equal(settledWrapUps(items, { activeTurnId: 't2', dismissed: new Set(['w1']) }).size, 0, 'a dismissed wrap-up has no receipt');
  const rows = withTurnBoxRows(items, settled);
  assert.deepEqual(rows.map((r) => r.id), ['u1', 'turn-box-u2', 'u2', 'w2-wrap']);
  assert.deepEqual(rows[1].settledTurnBox.promptRow, promptRowOf(items[3]));
  assert.deepEqual(rows[3], { id: 'w2-wrap', type: 'agentMessage', text: 'Old style outcome.', turnId: 't2' }, 'an old-style outcome call shows as text (Vr)');
  const none = [user('u1', 't1')];
  assert.equal(withTurnBoxRows(none, new Map()), none);
});

test('the card: the turn box draws the plan with the official DOM for completed, in_progress and pending steps', () => {
  const s = session();
  item(s, call('c1', 'update_plan', { items: PLAN, scope: 'first_task' }));
  item(s, call('c2', 'update_plan', { advance: true }));
  const html = mount(s.state);
  assert.equal(count(html, 'epitaxy-root motion-safe:animate-fade-in text-body text-primary break-words overflow-clip rounded-card shadow-[inset_0_0_0_1px_var(--cds-ring-color)]'), 1);
  assert.equal(count(html, '<li'), 3);
  const [completed, inProgress, pending] = html.split('<li').slice(1);
  assert.ok(completed.includes(String.fromCodePoint(57405)) && completed.includes('>done</span>'), 'CheckCircleFilled');
  assert.ok(inProgress.includes('data-cds="Spinner"') && inProgress.includes('>in progress</span>'));
  assert.ok(pending.includes(String.fromCodePoint(57536)) && pending.includes('text-muted-as-secondary') && pending.includes('>not done</span>'), 'Placeholder');
  // A native turn/plan/updated alone draws no card now (the official update_plan branch).
  const native = session();
  native.step('turn/plan/updated', { threadId: 'P', turnId: 't1', explanation: null, plan: [{ step: 'x', status: 'inProgress' }] });
  assert.equal(count(mount(native.state), '<li'), 0);
});

// A core whose model keeps its list with its own todo tool (the DeepSeek Harness's todo_write → TodoWrite) never calls
// update_plan: c4ea84cb3 Br's taskTodos branch draws that list in the same card, outside the tool group its row sits in.
const TODOS = [{ content: 'Read ui.m', status: 'completed' }, { content: 'Add the defaults', status: 'in_progress', activeForm: 'Adding the defaults' }, { content: 'Update the README', status: 'pending' }, { content: '', status: 'pending' }];
const todoWrite = (id, todos, extra = {}) => ({ id, type: 'dynamicToolCall', namespace: null, tool: 'todo_write', arguments: { todos }, status: 'completed', turnId: 't1',
  contentItems: [{ type: 'inputText', text: 'ok' }], ...extra });
test('a core\'s own todo list (TodoWrite) is the turn box\'s plan: c28efd0ef todos, the newest plan write decides the branch', () => {
  const base = [user('u1', 't1'), todoWrite('d1', TODOS)];
  assert.deepEqual(taskTodosOf(base), [{ id: 'todo-0', content: 'Read ui.m', status: 'completed' },
    { id: 'todo-1', content: 'Add the defaults', status: 'in_progress', activeForm: 'Adding the defaults' }, { id: 'todo-2', content: 'Update the README', status: 'pending' }]);
  const tail = codeTurnTail({ items: [...base, { id: 'f1', type: 'fileChange', status: 'inProgress', turnId: 't1', changes: [] }], latestPromptId: 'u1', activeTurnId: 't1' });
  assert.deepEqual(tail.plan.map((todo) => todo.status), ['completed', 'in_progress', 'pending']);
  assert.equal(tail.planTouchedThisTurn, true);
  assert.equal(tail.wrapUp, null);
  // The whole list is replaced by the next call; an errored call is skipped; a JSON-string input is read.
  assert.deepEqual(taskTodosOf([...base, todoWrite('d2', [{ id: 'a', text: 'Only this', status: 'in_progress' }])]), [{ id: 'a', content: 'Only this', status: 'in_progress' }]);
  assert.equal(taskTodosOf([...base, todoWrite('d2', [{ content: 'Bad', status: 'pending' }], { status: 'failed' })]).length, 3);
  assert.equal(taskTodosOf([user('u1', 't1'), todoWrite('d1', undefined, { arguments: JSON.stringify({ todos: TODOS }) })]).length, 3);
  assert.deepEqual(taskTodosOf([user('u1', 't1'), todoWrite('d1', [])]), [], 'cleared todos: the taskTodos branch with no plan');
  // No todo tool, or a ccd_turn call after it: the update_plan branch, as before.
  assert.equal(taskTodosOf([user('u1', 't1')]), null);
  assert.equal(taskTodosOf([...base, call('c1', 'update_plan', { items: PLAN, scope: 'first_task' }, { turnId: 't1' })]), null);
  assert.deepEqual(codeTurnTail({ items: [...base, call('c1', 'update_plan', { items: PLAN, scope: 'first_task' }, { turnId: 't1' })], latestPromptId: 'u1', activeTurnId: 't1' }).plan.map((todo) => todo.content),
    PLAN.map((todo) => todo.content));
  assert.equal(taskTodosOf([...base, call('w1', 'wrap_up', WRAP, { turnId: 't1' })]), null, 'a wrap-up after the list keeps its box');
  // The card: the same official list DOM as an update_plan plan.
  const s = session();
  item(s, todoWrite('d1', TODOS));
  const html = mount(s.state);
  assert.equal(count(html, '<li'), 3);
  const [completed, inProgress, pending] = html.split('<li').slice(1);
  assert.ok(completed.includes('Read ui.m') && completed.includes('>done</span>'));
  assert.ok(inProgress.includes('data-cds="Spinner"') && inProgress.includes('>in progress</span>'));
  assert.ok(pending.includes('Update the README') && pending.includes('>not done</span>'));

  // Antigravity's update_steps (and legacy persisted "Run update_steps") + Gemini CLI's write_todos render in the same card.
  const agySteps = [
    { title: 'Inspect bridge', status: 'done' },
    { title: 'Fix To Do UI', status: 'in_progress' },
    { title: 'Run tests', status: 'pending' },
    { title: 'Skip old step', status: 'skipped' },
    { title: 'Failed step', status: 'failed' },
  ];
  const agyCall = { id: 'a1', type: 'dynamicToolCall', namespace: null, tool: 'update_steps', arguments: { steps: agySteps }, status: 'completed', turnId: 't1', contentItems: [] };
  assert.deepEqual(taskTodosOf([user('u1', 't1'), agyCall]), [
    { id: 'todo-0', content: 'Inspect bridge', status: 'completed' },
    { id: 'todo-1', content: 'Fix To Do UI', status: 'in_progress' },
    { id: 'todo-2', content: 'Run tests', status: 'pending' },
    { id: 'todo-3', content: 'Skip old step', status: 'completed' },
    { id: 'todo-4', content: '[failed] Failed step', status: 'completed' },
  ]);
  const legacyAgy = { ...agyCall, id: 'a2', tool: 'Run update_steps' };
  assert.equal(taskTodosOf([user('u1', 't1'), legacyAgy]).length, 5);
  const agySession = session();
  item(agySession, agyCall);
  const agyHtml = mount(agySession.state);
  assert.equal(count(agyHtml, '<li'), 5);
  assert.ok(agyHtml.includes('Inspect bridge') && agyHtml.includes('Fix To Do UI') && agyHtml.includes('Run tests'));

  const geminiTodos = [{ description: 'Check logs', status: 'completed' }, { description: 'Patch adapter', status: 'in_progress' }];
  const geminiCall = { id: 'g1', type: 'dynamicToolCall', namespace: null, tool: 'write_todos', arguments: { todos: geminiTodos }, status: 'completed', turnId: 't1', contentItems: [] };
  assert.deepEqual(taskTodosOf([user('u1', 't1'), geminiCall]), [
    { id: 'todo-0', content: 'Check logs', status: 'completed' },
    { id: 'todo-1', content: 'Patch adapter', status: 'in_progress' },
  ]);
});

test('the next-step box: recap, question and the reply button after wrap_up; the plan card gives way to it', () => {
  const s = session();
  item(s, call('c1', 'update_plan', { items: PLAN, scope: 'first_task' }));
  item(s, call('w1', 'wrap_up', WRAP));
  s.step('turn/completed', { threadId: 'P', turn: { id: 't1', status: 'completed' } });
  const html = mount(s.state, { isResponding: false });
  assert.ok(html.includes('data-turn-next=""'));
  assert.equal(count(html, WRAP.recap), 1, 'the recap');
  assert.equal(count(html, 'Commit the fix?'), 1, 'the question');
  assert.equal(count(html, 'Yes, commit'), 1, 'the reply button');
  // 3.6556.2 A5 labels the row with cd4f82e77 Ft's defaultMessage (U no longer reads secret:hlf4y0 from the catalog).
  assert.equal(count(html, 'role="group" aria-label="Suggested next actions"'), 1);
  assert.ok(/<button[^>]*>(?:(?!<\/button>).)*Yes, commit/s.test(html), 'the reply is a button');
  assert.ok(html.includes('text-body text-secondary select-text break-words'), 'hT recap paragraph');
  assert.ok(html.includes('text-body text-primary select-text break-words'), 'hT question paragraph');
  // While the turn still runs the row is hidden (CT `_`).
  const runningHtml = mount(session().state);
  assert.equal(count(runningHtml, 'Yes, commit'), 0);
});

test('the reply button sends its message as the user\'s (TurnBoxHost.send → onSend), for the open session only', async () => {
  const sent = [];
  const host = hostFor(emptyState, { onSend: async (text) => { sent.push(text); return true; } });
  assert.equal(await host.send({ ref, text: 'Commit the fix now', uuid: 'x' }), true);
  assert.equal(await host.send({ ref: { id: 'other', type: 'local' }, text: 'no', uuid: 'y' }), false);
  assert.deepEqual(sent, ['Commit the fix now']);
  assert.equal(hostFor(emptyState).send, undefined, 'no sender, no send');
  // The chip a reply action becomes carries that message as its text (c227f4d5e xY).
  const { wrapUpSendChip } = await server.ssrLoadModule('/src/generated/turn-box/epitaxy-session.mjs');
  const chip = wrapUpSendChip({ kind: 'send', label: 'Yes, commit', message: 'Commit the fix now' }, 0);
  assert.equal(chip.kind, 'send');
  assert.equal(chip.source, 'model');
});

test('the settled receipt (c96d752d0 Itt): recap, question and the answer the user gave', () => {
  const items = [user('u1', 't1'), call('w1', 'wrap_up', WRAP, { turnId: 't1' }), user('u2', 't2', 'Commit the fix now')];
  const settled = settledWrapUps(items, { activeTurnId: 't2' });
  const row = withTurnBoxRows(items, settled).find((r) => r.settledTurnBox);
  const html = renderToStaticMarkup(React.createElement(S.SourceSettledTurnBox, row.settledTurnBox));
  // claude-6.28899.6-1to1-20261130 code-20 (fix2): 6.28899.6 cac57de41 eH's ring and lAe / cAe's answer, ported onto Da.
  assert.ok(html.includes('epitaxy-question-receipt shadow-[0_0_0_1px_var(--cds-border)] forced-colors:not-focus-visible:outline-1'), html);
  assert.equal(html.includes('epitaxy-card-outline'), false, html);
  assert.ok(html.includes('<div class="max-h-[250px] overflow-y-auto whitespace-pre-wrap text-body text-secondary [overflow-wrap:anywhere] [unicode-bidi:plaintext]">Yes, commit</div>'), html);
  assert.equal(count(html, WRAP.recap), 1);
  assert.equal(count(html, 'Commit the fix?'), 1);
  assert.equal(count(html, 'Yes, commit'), 1, 'the answer: the chip whose message is the prompt');
});

test('wiring: main.jsx drops ccd_turn rows, renders the settled receipts and gives the box a sender; state.js is untouched', () => {
  const main = fs.readFileSync(path.join(app, 'src/main.jsx'), 'utf8');
  assert.equal(count(main, 'import { withTurnBoxRows } from "./turn-plan-model.mjs";'), 1);
  assert.equal(count(main, 'const toolRuns = withWorkflowToolRuns(mode === "code" ? withTurnBoxRows(proposalItems, settledTurnBoxes) : proposalItems, workflows);'), 1);
  assert.equal(count(main, '<SourceSettledTurnBox {...item.settledTurnBox}/>'), 1);
  assert.equal(count(main, 'onSend: (text) => sendFixedTurn(text, [], { queueWhileRunning: true })'), 1);
  assert.equal(count(fs.readFileSync(path.join(app, 'src/state.js'), 'utf8'), 'turn-plan'), 0);
  const box = fs.readFileSync(path.join(app, 'src/source-turn-box.jsx'), 'utf8');
  assert.ok(box.indexOf('import "./turn-plan-bridge.mjs";') < box.indexOf('./generated/turn-box/turn-box.mjs'), 'the bridge is set before the generated box loads');
  // 3.6556.2 cccc2cf0a cj: ZA gets wrapUp through _m (cb27dab29 De), closingMessageFollows and turnHasPendingSuggestion.
  assert.ok(box.includes('const pendingSuggestion = scope.getState().turnHasPendingSuggestion === true;'));
  // cc43287c9 mounts ope (cj) with the props it passes; cj derives wrapUp / closingMessageFollows itself (_m over xy).
  assert.ok(box.includes('<TurnNextActionsRow key={`${sessionRef.id}:next-actions`}'));
  assert.ok(box.includes('turnHasPendingSuggestion={pendingSuggestion}'));
  assert.equal(box.includes('wrapUpShown('), false, 'cj computes wrapUp through _m');
});

test('the LocalSessions bridge: setAvailableNextActions goes to the main process (desktop:call)', async () => {
  const calls = [];
  globalThis.window = { desktop: { call: async (action, params) => { calls.push([action, params]); return true; } } };
  try {
    // W14-code r4 closeout R4DC-N7: the module's test-only localSessionsBridge alias is gone; the bridge is the global.
    await import('../src/turn-plan-bridge.mjs');
    const localSessionsBridge = globalThis['claude.web'].LocalSessions;
    assert.equal(typeof localSessionsBridge?.setAvailableNextActions, 'function');
    assert.equal(await localSessionsBridge.setAvailableNextActions('P', ['archive']), true);
    await localSessionsBridge.setAvailableNextActions('P', undefined);
    assert.deepEqual(calls, [['turn-plan:available-next-actions', { sessionId: 'P', actions: ['archive'] }], ['turn-plan:available-next-actions', { sessionId: 'P', actions: null }]]);
  } finally { delete globalThis.window; }
});

test('closingMessageFollows (c4ea84cb3 Br Lr): text after the wrap_up in its turn is the closing message; the box row gets it', () => {
  const base = [user('u1', 't1'), call('c1', 'update_plan', { items: PLAN, scope: 'first_task' }, { turnId: 't1' }), call('w1', 'wrap_up', WRAP, { turnId: 't1' })];
  const closing = { id: 'm9', type: 'agentMessage', text: 'Here is what changed.', turnId: 't1' };
  assert.equal(codeTurnTail({ items: [...base, closing], latestPromptId: 'u1', activeTurnId: null }).closingMessageFollows, true);
  assert.equal(codeTurnTail({ items: base, latestPromptId: 'u1', activeTurnId: null }).closingMessageFollows, false, 'nothing after the call');
  assert.equal(codeTurnTail({ items: [...base.slice(0, 2), closing, base[2]], latestPromptId: 'u1', activeTurnId: null }).closingMessageFollows, false, 'text before the call is not its closing message');
  // The row still draws the box (Lr only tells ZA the question is answered in the text that follows, `!(R&&F===null&&L)`).
  const s = session();
  item(s, call('c1', 'update_plan', { items: PLAN, scope: 'first_task' }));
  item(s, call('w1', 'wrap_up', WRAP));
  item(s, { id: 'm9', type: 'agentMessage', text: 'Here is what changed.' });
  s.step('turn/completed', { threadId: 'P', turn: { id: 't1', status: 'completed' } });
  const html = mount(s.state, { isResponding: false });
  assert.equal(count(html, 'Commit the fix?'), 1);
  assert.equal(count(html, 'Yes, commit'), 1);
});

test('planCutShort (c4ea84cb3 Br `planCutShort:x&&!C`, cccc2cf0a lb leftOpen): a plan the user\'s stop cut short stays on screen', () => {
  // The user stops the turn while a command runs: state.js settles it "interrupted"; turnMessages writes the CLI's
  // interrupt (tool_result + "[Request interrupted by user for tool use]") and the turn's non-success result.
  const cut = session();
  item(cut, call('c1', 'update_plan', { items: PLAN, scope: 'first_task' }));
  cut.step('item/started', { threadId: 'P', turnId: 't1', item: { id: 'x1', type: 'commandExecution', command: 'npm test', status: 'inProgress' } });
  cut.step('turn/completed', { threadId: 'P', turn: { id: 't1', status: 'interrupted' } });
  assert.equal(cut.state.items.P.find((i) => i.id === 'x1').status, 'interrupted');
  const { messages } = turnMessages(cut.state.items.P, {});
  assert.deepEqual(messages.filter((m) => m.type === 'user').map((m) => m.message.content[0].type === 'tool_result' ? [m.message.content[0].is_error, m.message.content[0].content] : m.message.content[0].text).slice(-2),
    [[true, '[Request interrupted by user for tool use]'], '[Request interrupted by user for tool use]']);
  assert.equal(messages.at(-1).subtype, 'error_during_execution');
  const tail = codeTurnTail({ items: cut.state.items.P, latestPromptId: 'u1', activeTurnId: null });
  assert.deepEqual([tail.planCutShort, tail.planTurnEnded, tail.planTouchedThisTurn], [true, true, true]);
  const html = mount(cut.state, { isResponding: false });
  assert.equal(count(html, '<li'), 3, 'the card stays after the turn ended');
  assert.ok(html.includes('Read the code') && html.includes('Run the tests'));
  // The same plan in a turn that ended cleanly (the command finished) is put away once the turn is over (lb: null).
  const done = session();
  item(done, call('c1', 'update_plan', { items: PLAN, scope: 'first_task' }));
  item(done, { id: 'x1', type: 'commandExecution', command: 'npm test', status: 'completed', aggregatedOutput: 'ok' });
  done.step('turn/completed', { threadId: 'P', turn: { id: 't1', status: 'completed' } });
  assert.equal(codeTurnTail({ items: done.state.items.P, latestPromptId: 'u1', activeTurnId: null }).planCutShort, false);
  assert.equal(count(mount(done.state, { isResponding: false }), '<li'), 0);
});

// BUG-16 (R-06): turn/completed and disconnect settle state.plans inProgress steps; update_steps / write_todos cut-short turns set planCutShort and coexist with wrap_up.
test('BUG-16: turn/completed and disconnect settle state.plans inProgress steps', () => {
  const s = session();
  s.step('turn/plan/updated', { threadId: 'P', turnId: 't1', plan: [{ step: 'Inspect', status: 'completed' }, { step: 'Patch', status: 'inProgress' }, { step: 'Verify', status: 'pending' }] });
  assert.deepEqual(s.state.plans.P.map((p) => p.status), ['completed', 'inProgress', 'pending']);
  s.step('turn/completed', { threadId: 'P', turn: { id: 't1', status: 'interrupted' } });
  assert.deepEqual(s.state.plans.P.map((p) => p.status), ['completed', 'pending', 'pending']);

  const d = session();
  d.step('turn/plan/updated', { threadId: 'P', turnId: 't1', plan: [{ step: 'Run', status: 'in_progress' }] });
  const afterDisconnect = reduce(d.state, { event: { kind: 'connection', connected: false } });
  assert.deepEqual(afterDisconnect.plans.P.map((p) => p.status), ['pending']);
});

test('BUG-16: update_steps and write_todos set planCutShort on interrupted turns, auto-complete sole final in_progress on clean end, and do not swallow wrap_up', () => {
  const stepsCall = { id: 'a1', type: 'dynamicToolCall', namespace: null, tool: 'update_steps',
    arguments: { steps: [{ title: 'Read', status: 'done' }, { title: 'Edit', status: 'in_progress' }, { title: 'Test', status: 'pending' }] },
    status: 'completed', turnId: 't1', contentItems: [] };
  const cut = session();
  item(cut, stepsCall);
  cut.step('item/started', { threadId: 'P', turnId: 't1', item: { id: 'x1', type: 'commandExecution', command: 'npm test', status: 'inProgress' } });
  cut.step('turn/completed', { threadId: 'P', turn: { id: 't1', status: 'interrupted' } });
  const cutTail = codeTurnTail({ items: cut.state.items.P, latestPromptId: 'u1', activeTurnId: null });
  assert.equal(cutTail.planCutShort, true);
  assert.equal(cutTail.plan.length, 3);

  // write_todos on a clean turn end with no pending steps completes the final in_progress step.
  const writeTodos = { id: 'g1', type: 'dynamicToolCall', namespace: null, tool: 'write_todos',
    arguments: { todos: [{ description: 'Check', status: 'completed' }, { description: 'Finish', status: 'in_progress' }] },
    status: 'completed', turnId: 't1', contentItems: [] };
  const cleanTail = codeTurnTail({ items: [user('u1', 't1'), writeTodos], latestPromptId: 'u1', activeTurnId: null });
  assert.deepEqual(cleanTail.plan.map((s) => s.status), ['completed', 'completed']);
  assert.equal(cleanTail.planCutShort, false);

  // Coexistence with wrap_up: even if update_steps is called AFTER wrap_up in the same turn, wrapUp is preserved.
  const allDoneSteps = { id: 'a2', type: 'dynamicToolCall', namespace: null, tool: 'update_steps',
    arguments: { steps: [{ title: 'Read', status: 'done' }, { title: 'Edit', status: 'done' }] },
    status: 'completed', turnId: 't1', contentItems: [] };
  const coexisting = [user('u1', 't1'), call('w1', 'wrap_up', WRAP, { turnId: 't1' }), allDoneSteps, { id: 'm9', type: 'agentMessage', text: 'Done.', turnId: 't1' }];
  const bothTail = codeTurnTail({ items: coexisting, latestPromptId: 'u1', activeTurnId: null });
  assert.deepEqual(bothTail.wrapUp, { recap: WRAP.recap, blocked: false, next: { ask: 'Commit the fix?', actions: [{ kind: 'send', label: 'Yes, commit', message: 'Commit the fix now' }] } });
  assert.equal(bothTail.wrapUpCallId, 'w1');
  assert.deepEqual(bothTail.wrapUpReceipt, bothTail.wrapUp);
  assert.equal(bothTail.closingMessageFollows, true);
});
