// v0.1 fix group G3 (quit guard go-ahead; port of next-4.16336.0 code-bugcheck-settings-lifecycle-5): "Quit anyway" /
// "Wait for DeepSeek" let one quit through. When Keep editing (the unsaved-edits box, which runs before the work guard)
// holds that quit, the next ⌘Q with a session still working asks again instead of quitting at once.
// main.cjs's quit chain (its own installShutdownHandler guard / onStart text, the quit guard's onCancel and
// relaunchAfterQuit) is bound to a fake app, over the real quit-guard.cjs, shutdown.cjs and file-autosave-quit.cjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { EventEmitter } from 'node:events';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { createQuitGuard } = require('../electron/quit-guard.cjs');
const { installShutdownHandler } = require('../electron/shutdown.cjs');
const { createFileAutosaveQuitGate } = require('../electron/file-autosave-quit.cjs');
const main = fs.readFileSync(new URL('../electron/main.cjs', import.meta.url), 'utf8');
const tick = (ms = 20) => new Promise((resolve) => setTimeout(resolve, ms));

function world() {
  const start = main.indexOf('installShutdownHandler(app, {');
  const handlerText = main.slice(start + 'installShutdownHandler(app, '.length, main.indexOf('\n  stop: async', start)) + '\n}';
  const onCancelText = /\n  onCancel: ([^\n]*),\n\}\);/.exec(main.slice(main.indexOf('const quitGuard = createQuitGuard({')))?.[1];
  assert.ok(onCancelText, 'quitGuard has an onCancel');
  const relaunchText = /\nfunction relaunchAfterQuit\(\) \{[^\n]*\}/.exec(main)?.[0];
  assert.ok(relaunchText, 'relaunchAfterQuit');
  const app = new EventEmitter();
  const w = { app, quitDone: false, relaunches: 0, running: 1, listeners: new Set(), workDialogs: [], workAnswers: [], fileDialogs: 0, fileAnswers: [], dirty: [] };
  app.quit = () => { let held = false; app.emit('before-quit', { preventDefault: () => { held = true; } }); if (!held) w.quitDone = true; };
  app.relaunch = () => { w.relaunches++; };
  w.setRunning = (n) => { w.running = n; for (const listener of [...w.listeners]) listener(); };
  const dialog = { showMessageBox: async (options) => { w.workDialogs.push(options.message); return { response: w.workAnswers.shift() ?? options.cancelId }; } };
  const scope = {
    app,
    fileAutosaveQuitGate: createFileAutosaveQuitGate({ needsFlush: () => false, flush: async () => {}, quit: () => app.quit() }),
    BrowserWindow: { getAllWindows: () => [{ isDestroyed: () => false }] },
    computerUseOwnOverlay: () => false,
    // main.cjs confirmFileEdits: Keep editing → false, Discard → true (the window stays dirty).
    confirmFileEdits: () => { if (!w.dirty.length) return true; w.fileDialogs++; return (w.fileAnswers.shift() ?? 0) === 1; },
    streamCoalescer: { dispose() {} }, flushScheduledSave() {}, savePopoutsForRelaunch() {},
    createQuitGuard, dialog, w,
  };
  const names = Object.keys(scope);
  const build = new Function(...names, `let quitting = false, pendingRelaunch = false;
    ${relaunchText}
    const quitGuard = createQuitGuard({ app, dialog, t: (s, v) => String(s).replace(/\\{(\\w+)\\}/g, (m, k) => v?.[k] ?? m),
      countNow: () => w.running, count: async () => ({ working: w.running, withShells: 0 }),
      onChange: (l) => { w.listeners.add(l); return () => w.listeners.delete(l); }, pollMs: 60000, onCancel: ${onCancelText} });
    return { options: ${handlerText}, quitGuard, relaunchAfterQuit };`);
  const built = build(...names.map((name) => scope[name]));
  w.shutdown = installShutdownHandler(app, { ...built.options, stop: async () => {}, timeoutMs: 100 });
  w.quitGuard = built.quitGuard;
  return w;
}

test('main.cjs: Keep editing drops the work guard\'s go-ahead with the restart', () => {
  const guard = main.slice(main.indexOf('installShutdownHandler(app, {'), main.indexOf('\n  stop: async', main.indexOf('installShutdownHandler(app, {')));
  assert.match(guard, /pendingRelaunch = false; quitGuard\.release\(\); event\.preventDefault\(\); return true;/);
});

test('Keep editing after "Quit anyway" leaves the work guard asking at the next quit', async () => {
  const w = world();
  w.dirty = ['a.txt'];
  w.fileAnswers = [1, 0]; // Discard, then (after Quit anyway re-quits) Keep editing
  w.workAnswers = [0]; // Quit anyway
  w.app.quit(); await tick();
  assert.equal(w.quitDone, false);
  assert.deepEqual(w.workDialogs, ['DeepSeek is still working']);
  w.dirty = [];
  w.workAnswers = [2]; // Cancel
  w.app.quit(); await tick();
  assert.equal(w.workDialogs.length, 2, 'asked again while the session still works');
  assert.equal(w.quitDone, false);
  assert.equal(w.shutdown.state, 'idle');
});

test('Keep editing when "Wait for DeepSeek" quits by itself leaves the work guard asking at the next quit', async () => {
  const w = world();
  w.dirty = ['b.txt'];
  w.fileAnswers = [1, 0];
  w.workAnswers = [1]; // Wait for DeepSeek
  w.app.quit(); await tick();
  assert.equal(w.quitGuard.waiting, true);
  w.setRunning(0); await tick();
  assert.equal(w.quitDone, false, 'Keep editing held the automatic quit');
  w.dirty = []; w.setRunning(1);
  w.app.quit(); await tick();
  assert.equal(w.workDialogs.length, 2);
  assert.equal(w.quitDone, false);
});

test('"Quit anyway" with nothing holding the quit still quits once, without a second box', async () => {
  const w = world();
  w.workAnswers = [0]; // Quit anyway
  w.app.quit(); await tick(200);
  assert.deepEqual(w.workDialogs, ['DeepSeek is still working']);
  assert.equal(w.shutdown.state, 'complete');
});

test('createQuitGuard: the go-ahead is used by the one quit it started; release() drops an unused one', async () => {
  const quits = [];
  const app = { quit: () => quits.push(guard.handle({ preventDefault() {} })) };
  const dialog = { showMessageBox: async () => ({ response: 0 }) }; // Quit anyway
  const guard = createQuitGuard({ app, dialog, t: (s) => s, countNow: () => 1, count: async () => 1, onChange: () => () => {} });
  assert.equal(guard.handle({ preventDefault() {} }), true, 'held: a session works');
  await tick();
  assert.deepEqual(quits, [false], 'Quit anyway re-quits once and the guard lets that quit through');
  assert.equal(guard.handle({ preventDefault() {} }), true, 'a later quit asks again');
  await tick();
  // A go-ahead that another guard held (Keep editing) is released before it is used.
  const held = [];
  const app2 = { quit: () => held.push('quit') };
  const guard2 = createQuitGuard({ app: app2, dialog, t: (s) => s, countNow: () => 1, count: async () => 1, onChange: () => () => {} });
  guard2.handle({ preventDefault() {} }); await tick();
  assert.deepEqual(held, ['quit']);
  guard2.release();
  assert.equal(guard2.handle({ preventDefault() {} }), true, 'released: the next quit is held again');
});
