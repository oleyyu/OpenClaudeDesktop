import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import { closeWhenSettled } from './support/vite-ssr-settle.mjs';

// cowork-n-02 (U-ALL-FIX-1126 fix2): a Context row whose step is folded inside a collapsed tool group is revealed through
// its group (the group's head row is the group's first member id): the group's own disclosure button is clicked, the
// group row revealed, and the step row once it is drawn. Pure helpers of source-surfaces.jsx; no browser.
const app = path.resolve(import.meta.dirname, '..');
globalThis.document ??= { cookie: '', body: { nodeType: 1 }, head: { appendChild() {} }, createElement: () => ({ relList: { supports: () => false }, setAttribute() {}, style: {} }),
  querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, removeEventListener() {}, documentElement: { dataset: {}, style: {}, getAttribute: () => null, hasAttribute: () => false } };
globalThis.window ??= { document: globalThis.document, navigator: { userAgent: 'Mozilla/5.0 (Macintosh)' }, addEventListener() {}, removeEventListener() {},
  matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }), localStorage: { getItem: () => null, setItem() {} },
  location: { pathname: '/', search: '', hash: '', href: 'app://local/' }, history: { state: null, replaceState() {} } };
globalThis.CSS ??= { escape: value => String(value).replace(/["\\]/g, '\\$&') };

const server = await createServer({ configFile: false, root: app, plugins: [react()],
  server: { middlewareMode: true, hmr: false, ws: false, watch: null }, appType: 'custom', logLevel: 'silent' });
after(async () => { await closeWhenSettled(server); await server.close(); });
const surfaces = await server.ssrLoadModule('/src/source-surfaces.jsx');

const items = [
  { id: 'u1', type: 'userMessage', text: 'go' },
  { id: 'c1', type: 'commandExecution', command: 'ls', status: 'completed' },
  { id: 's1', type: 'dynamicToolCall', tool: 'Skill', arguments: { skill: 'pdf' }, status: 'completed' },
  { id: 'w1', type: 'webSearch', query: 'x', status: 'completed' },
  { id: 'a1', type: 'agentMessage', text: 'done' },
  { id: 'c2', type: 'commandExecution', command: 'pwd', status: 'completed' },
];

test('coworkStepGroupHead: the head of the tool group that folds the step (its first member), null when not folded', () => {
  assert.equal(surfaces.coworkStepGroupHead(items, 's1'), 'c1');
  assert.equal(surfaces.coworkStepGroupHead(items, 'w1'), 'c1');
  assert.equal(surfaces.coworkStepGroupHead(items, 'w1:/m/notes.md'), 'c1', 'a memory row step is <item id>:<path>');
  assert.equal(surfaces.coworkStepGroupHead(items, 'c2'), null, 'a lone tool call is its own row');
  assert.equal(surfaces.coworkStepGroupHead(items, 'missing'), null);
  assert.equal(surfaces.coworkStepGroupHead(null, 's1'), null);
});

test('revealFoldedCoworkStep: unfolds the collapsed group that holds the step (head first), folds the others back', () => {
  // Two collapsed groups (data-tool-group = their first displayed member); the step s1 is in the second.
  const shown = new Set(['u1']);
  const group = (head, members) => {
    const trigger = { expanded: false, click() { this.expanded = !this.expanded; for (const m of members) this.expanded ? shown.add(m) : shown.delete(m); } };
    return { head, trigger, getAttribute: name => (name === 'data-tool-group' ? head : null),
      querySelector: selector => (selector === 'button[aria-expanded="false"]' && !trigger.expanded ? trigger : null) };
  };
  const g1 = group('t0', ['t0', 'x1']), g2 = group('cw-todo', ['cw-todo', 'c1', 's1', 'w1']);
  const root = { querySelectorAll: selector => (selector === '.transcript [data-tool-group]' ? [g1, g2] : []) };
  const find = (_root, id) => shown.has(id);
  const revealed = [];
  let flushed = 0;
  const flush = run => { flushed += 1; run(); };
  assert.equal(surfaces.revealFoldedCoworkStep(root, 's1', { reveal: id => revealed.push(id), find, flush }), true);
  assert.deepEqual(revealed, ['s1']);
  assert.equal(g1.trigger.expanded, false, 'a group without the step is folded back');
  assert.equal(g2.trigger.expanded, true, 'the step\'s group stays open');
  assert.equal(flushed, 3, 'open g1, fold g1, open g2 — each flushed');
  // head first: the named group is tried before the others.
  g2.trigger.click();
  flushed = 0; revealed.length = 0;
  assert.equal(surfaces.revealFoldedCoworkStep(root, 'w1', { reveal: id => revealed.push(id), find, flush, head: 'cw-todo' }), true);
  assert.equal(flushed, 1);
  // Not in any group: every group is folded back, nothing revealed.
  g2.trigger.click();
  revealed.length = 0;
  assert.equal(surfaces.revealFoldedCoworkStep(root, 'nope', { reveal: id => revealed.push(id), find, flush }), false);
  assert.deepEqual(revealed, []);
  assert.equal(g1.trigger.expanded || g2.trigger.expanded, false);
  assert.equal(surfaces.revealFoldedCoworkStep(null, 's1', { reveal() {} }), false);
});

test('coworkStepHidden: a row kept mounted under a folded group\'s `hidden` body counts as folded', () => {
  const rows = { s1: { closest: sel => (sel === '[hidden]' ? {} : null) }, c2: { closest: () => null } };
  const root = { querySelector: sel => rows[/item-id="([^"]+)"/.exec(sel)?.[1]] ?? null };
  assert.equal(surfaces.coworkStepHidden(root, 's1'), true);
  assert.equal(surfaces.coworkStepHidden(root, 'c2'), false);
  assert.equal(surfaces.coworkStepHidden(root, 'missing'), false);
});

test('settleRevealedCoworkStep: reveals the step again after the unfolded group has laid out, only while it keeps focus', () => {
  const frames = [], timers = [], revealed = [];
  let hasFocus = true;
  const opts = { frame: run => frames.push(run), later: (run, ms) => timers.push([run, ms]), focused: () => hasFocus };
  surfaces.settleRevealedCoworkStep('s1', id => revealed.push(id), opts);
  assert.equal(frames.length, 1); frames.shift()(); assert.equal(frames.length, 1, 'a second frame'); frames.shift()();
  assert.deepEqual(revealed, ['s1']);
  assert.equal(timers.length, 1); assert.equal(timers[0][1], 180);
  hasFocus = false; timers[0][0]();
  assert.deepEqual(revealed, ['s1'], 'the user moved focus elsewhere: no second scroll');
});
