// code-bugcheck-20261208 settings-lifecycle-3 / -5: main.cjs's quit chain (its own installShutdownHandler guard / onStart
// text, the quit guard's onCancel and relaunchAfterQuit) bound to a fake app, over the real quit-guard.cjs, shutdown.cjs
// and file-autosave-quit.cjs.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { EventEmitter } from 'node:events';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { createQuitGuard } = require('../electron/quit-guard.cjs');
const { installShutdownHandler } = require('../electron/shutdown.cjs');
const { createFileAutosaveQuitGate } = require('../electron/file-autosave-quit.cjs');
const main = fs.readFileSync(new URL('../electron/main.cjs', import.meta.url), 'utf8');
export const tick = (ms = 20) => new Promise((resolve) => setTimeout(resolve, ms));

/** main.cjs's installShutdownHandler options (guard, onStart) and the quit guard's onCancel, bound to a fake world. */
export function world() {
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
    streamCoalescer: { dispose() {} }, flushScheduledSave() {}, savePopoutsForRelaunch() {}, quickEntry: null,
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

