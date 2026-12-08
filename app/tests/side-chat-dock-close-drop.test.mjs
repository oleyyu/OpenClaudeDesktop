// chat-cowork bugcheck 2026-12-06 on 0.1 (#16 #17 #19): Open in main window no longer reopens an empty side chat
// window (and a seedless window never wipes the main side chat); a side chat window closed or docked mid-answer keeps
// the question and the partial answer and cancels the request; a fork dropped by another window's first question
// settles its live request quietly (closed) and interrupts its turn.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { createSideChatStore, sideChatStore } from '../src/side-chat-store.mjs';
import { askSideQuestion } from '../src/side-chat-controls.mjs';

const require = createRequire(import.meta.url);
const { createNativeSideChat } = require('../electron/native-side-chat.cjs');
const tick = () => new Promise((resolve) => setImmediate(resolve));
const mainJsx = fs.readFileSync(new URL('../src/main.jsx', import.meta.url), 'utf8');
const mainCjs = fs.readFileSync(new URL('../electron/main.cjs', import.meta.url), 'utf8');

test('#16 the popouts list reaches the windows before popout-docked, and the dock handler drops the side chat popout', () => {
  const closed = mainCjs.slice(mainCjs.indexOf('window.on("closed", () => {', mainCjs.indexOf('async function openPopout(')));
  const list = closed.indexOf('broadcastPopouts();'), docked = closed.indexOf('emit({ kind: "popout-docked"');
  assert.ok(list > 0 && docked > list, 'broadcastPopouts() comes before emit popout-docked');
  assert.match(mainJsx, /if \(e\.data\) sideChatStore\.importThread\(e\.sessionId, e\.data\);[\s\S]{0,400}setPopouts\(list => list\.filter\(entry => !\(entry\.sessionId === e\.sessionId && entry\.pane === "side-chat"\)\)\);\s*\n\s*if \(e\.entryPoint === "dock"/);
});

test('#16 a side chat window without a seed hands nothing back until it has messages of its own', () => {
  assert.match(mainJsx, /return data && \(paneWindowSeed \|\| data\.messages\.length\) \? data : null;/);
  assert.match(mainJsx, /const data = sideChatHandback\(id\);/);
  assert.match(mainJsx, /const data = PANE_WINDOW\.pane === "side-chat" \? sideChatHandback\(PANE_WINDOW\.sessionId\) : undefined;/);
  // The empty conversation such a window would export (and that used to wipe the main window's side chat).
  const store = createSideChatStore();
  assert.deepEqual(store.exportThread('s').messages, []);
});

test('#17 abandon settles a streaming answer as interrupted and returns the request to cancel', () => {
  const store = createSideChatStore();
  store.ask('s', 'q1', 'r1'); store.finish('s', 'r1', { text: 'a1' });
  store.ask('s', 'q2', 'r2'); store.delta('s', 'r2', 'partial');
  assert.equal(store.exportThread('s'), null, 'a streaming thread does not move');
  assert.equal(store.abandon('s'), 'r2');
  const state = store.get('s');
  assert.equal(state.status, 'idle');
  assert.deepEqual(state.messages.map((m) => m.text), ['q1', 'a1', 'q2', 'partial']);
  assert.equal(state.error, null); assert.equal(state.retry, null);
  assert.deepEqual(store.exportThread('s').messages.map((m) => m.text), ['q1', 'a1', 'q2', 'partial']);
  assert.equal(store.abandon('s'), null, 'nothing streaming: nothing to cancel');
  store.ask('s', 'q3', 'r3'); assert.equal(store.abandon('s'), 'r3');
  assert.equal(store.get('s').messages.at(-1).text, 'q3'); assert.equal(store.get('s').retry, null);
  store.delta('s', 'r3', 'late'); store.finish('s', 'r3', { text: 'late' });
  assert.equal(store.get('s').messages.at(-1).text, 'q3', 'a late answer for the abandoned request is ignored');
});

test('#17 the side chat window abandons and cancels on pagehide and before docking', () => {
  assert.match(mainJsx, /window\.addEventListener\("pagehide", leave\)/);
  assert.match(mainJsx, /const leave = \(\) => \{ if \(abandonSideChatWindow\(id\)\) \{ clearTimeout\(timer\); push\(\); \} \};/);
  assert.match(mainJsx, /sideChatStore\.abandon\(id\);\s*\n\s*if \(requestId\) void rpc\("codeDesktop\/sideQuestion\/cancel", \{ requestId \}\)/);
  assert.match(mainJsx, /if \(PANE_WINDOW\.pane === "side-chat"\) abandonSideChatWindow\(PANE_WINDOW\.sessionId\);\s*\n\s*const data = PANE_WINDOW\.pane === "side-chat" \? sideChatHandback/);
});

test('#19 a first question from another window ends the live request on the dropped fork and interrupts its turn', async () => {
  const calls = []; let forks = 0, turns = 0;
  const client = { async request(method, params) {
    calls.push([method, params?.threadId, params?.turnId]);
    if (method === 'thread/fork') return { thread: { id: `fork-${++forks}` } };
    if (method === 'turn/start') return { turn: { id: `turn-${++turns}`, status: 'inProgress' } };
    return {};
  } };
  const emitted = [];
  const side = createNativeSideChat({ getClient: () => client, emit: (event) => emitted.push(event) });
  const a = side.ask({ threadId: 'p', question: 'A', history: [], requestId: 'A' });
  for (let i = 0; i < 10; i++) await tick();
  side.observe({ method: 'turn/started', params: { threadId: 'fork-1', turn: { id: 'turn-1' } } });
  side.observe({ method: 'item/agentMessage/delta', params: { threadId: 'fork-1', turnId: 'turn-1', delta: 'Hello ' } });
  const b = side.ask({ threadId: 'p', question: 'B', history: [], requestId: 'B' });
  // Before the fix A never settled (an orphan); the race keeps that a failure instead of a hang.
  assert.deepEqual(await Promise.race([a, new Promise((resolve) => setTimeout(() => resolve('never settled'), 500))]), { text: 'Hello ', closed: true });
  for (let i = 0; i < 10; i++) await tick();
  const interrupt = calls.findIndex(([m, t, turn]) => m === 'turn/interrupt' && t === 'fork-1' && turn === 'turn-1');
  const unsubscribe = calls.findIndex(([m, t]) => m === 'thread/unsubscribe' && t === 'fork-1');
  assert.ok(interrupt >= 0 && unsubscribe > interrupt, 'the dropped fork\'s turn is interrupted before unsubscribe');
  assert.equal(side.observe({ method: 'item/agentMessage/delta', params: { threadId: 'fork-1', turnId: 'turn-1', delta: 'late' } }), true);
  assert.equal(side.observe({ method: 'thread/closed', params: { threadId: 'fork-1' } }), true);
  assert.equal(side.observe({ method: 'item/agentMessage/delta', params: { threadId: 'fork-1', turnId: 'turn-1', delta: 'later' } }), false);
  assert.ok(!emitted.some((e) => e.params?.requestId === 'A' && e.params?.text === 'late'));
  side.observe({ method: 'item/agentMessage/delta', params: { threadId: 'fork-2', turnId: 'turn-2', delta: 'B answer' } });
  side.observe({ method: 'turn/completed', params: { threadId: 'fork-2', turn: { id: 'turn-2', status: 'completed' } } });
  assert.deepEqual(await b, { text: 'B answer' });
});

test('#19 the closed result shows in the panel as a quiet end that keeps the streamed text', async () => {
  await askSideQuestion({ threadId: 'drop', question: 'q', rpc: async (method) => (method === 'codeDesktop/sideQuestion' ? { text: 'Hello ', closed: true } : {}), subscribe: () => () => {} });
  const state = sideChatStore.get('drop');
  assert.deepEqual(state.messages.map((m) => m.text), ['q', 'Hello ']);
  assert.equal(state.error, null); assert.equal(state.retry, null); assert.equal(state.status, 'idle');
});
