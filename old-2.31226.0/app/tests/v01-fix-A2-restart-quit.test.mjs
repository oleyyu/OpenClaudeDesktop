// v01-fix A2 F7 (port of next-4.16336.0 code-bugcheck-settings-lifecycle-3): a restart (Clear cache and restart,
// Cowork's Copy and restart) is registered with app.relaunch() only once the quit goes ahead; a quit the user cancels
// (still-working box Cancel, or Keep editing) doesn't restart the app at the next plain ⌘Q.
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
  w.relaunchAfterQuit = built.relaunchAfterQuit;
  return w;
}

test('both restart paths go through relaunchAfterQuit, never an app.relaunch() armed before the quit', () => {
  const calls = main.match(/app\.relaunch\(\);/g) ?? [];
  assert.equal(calls.length, 1, 'only the shutdown onStart registers the relaunch');
  const clear = main.slice(main.indexOf('async function clearCacheAndRestart('), main.indexOf('function installFileEditWindowGuard('));
  assert.match(clear, /relaunchAfterQuit\(\);/);
  assert.match(main, /relaunch: \(\) => \{ relaunchAfterQuit\(\); \}/);
});

test('a restart whose quit the user cancels does not restart the app at a later quit', async () => {
  const w = world();
  w.relaunchAfterQuit(); await tick(); // the still-working box → Cancel
  assert.deepEqual(w.workDialogs, ['DeepSeek is still working']);
  assert.equal(w.relaunches, 0);
  w.setRunning(0);
  w.app.quit(); await tick(200);
  assert.equal(w.shutdown.state, 'complete');
  assert.equal(w.relaunches, 0, 'a plain quit later does not relaunch');
});

test('a restart held by Keep editing is dropped too; a restart that goes ahead relaunches once', async () => {
  const held = world();
  held.running = 0; held.dirty = ['c.txt']; held.fileAnswers = [0];
  held.relaunchAfterQuit(); await tick();
  assert.equal(held.fileDialogs, 1);
  held.dirty = [];
  held.app.quit(); await tick(200);
  assert.equal(held.relaunches, 0);

  const ok = world();
  ok.workAnswers = [1]; // Wait for DeepSeek: the restart goes ahead once the work ends
  ok.relaunchAfterQuit(); await tick();
  assert.equal(ok.relaunches, 0);
  ok.setRunning(0); await tick(200);
  assert.equal(ok.shutdown.state, 'complete');
  assert.equal(ok.relaunches, 1);
});

test('a restart with nothing holding the quit relaunches once', async () => {
  const w = world();
  w.running = 0;
  w.relaunchAfterQuit(); await tick(200);
  assert.equal(w.shutdown.state, 'complete');
  assert.equal(w.relaunches, 1);
});
