// v0.1 fix group G3 (lid sleep marker; port of next-4.16336.0 code-bugcheck-settings-lifecycle-1): closed-lid wake turns
// on the system-wide `pmset -a disablesleep 1`; a crash or force quit skips dispose(), so nothing turned it back off and
// the next launch (lid.isActive() false) never did either. The darwin lid blocker keeps a marker in userData while it
// holds disablesleep, and the desktop settings' start() recovers it. No sudo / pmset runs: child_process is replaced by
// a recorder.
import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const require = createRequire(import.meta.url);
const Module = require('node:module');
const calls = [];
const recorder = {
  execFile: (cmd, args, cb) => { calls.push([cmd, ...args].join(' ')); cb?.(recorder.failNext ? (recorder.failNext = false, Object.assign(Error('sudo: a password is required'), { code: 1 })) : null, '', ''); },
  execFileSync: (cmd, args) => { calls.push('SYNC ' + [cmd, ...args].join(' ')); if (recorder.failSync) throw Error('sudo: a password is required'); return ''; },
  spawn: (cmd, args) => { calls.push('spawn ' + [cmd, ...args].join(' ')); const child = new EventEmitter(); child.kill = () => {}; child.unref = () => {}; return child; },
  failNext: false,
  failSync: false,
};
const load = Module._load;
Module._load = function (request, parent) {
  if (request === 'node:child_process' && /desktop-settings\.cjs$/.test(parent?.filename || '')) return recorder;
  return load.apply(this, arguments);
};
const { createDesktopSettings, createDarwinLidBlocker } = require('../electron/desktop-settings.cjs');
Module._load = load;

const RESET = '/usr/bin/sudo -n /usr/bin/pmset -a disablesleep 0';
const SET = '/usr/bin/sudo -n /usr/bin/pmset -a disablesleep 1';
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'v01-g3-lid-'));

function launch(userData, config, extra = {}) {
  const powerMonitor = Object.assign(new EventEmitter(), { isOnBatteryPower: () => false, getSystemIdleTime: () => 0, getCurrentThermalState: () => 'nominal' });
  class N extends EventEmitter { static isSupported() { return false; } show() {} close() {} }
  // As main.cjs builds it: no lidBlocker, so darwin gets the default createDarwinLidBlocker (NODE_TEST_CONTEXT lifted).
  const saved = process.env.NODE_TEST_CONTEXT;
  delete process.env.NODE_TEST_CONTEXT;
  try {
    return createDesktopSettings({
      app: { dock: null, getLoginItemSettings: () => ({ openAtLogin: false }), getPath: (name) => { assert.equal(name, 'userData'); return userData; } },
      powerSaveBlocker: { start: () => 1, stop() {} }, powerMonitor, Notification: N,
      getConfig: () => config, getClient: () => null, sessionOperations: {}, save() {}, emit() {},
      getWindow: () => null, gitStatus: async () => ({}), keepAwakeTimers: { setInterval: () => null, clearInterval() {} },
      ...extra,
    });
  } finally { if (saved !== undefined) process.env.NODE_TEST_CONTEXT = saved; }
}
const lidConfig = () => ({ threadIds: ['s1'], archivedThreadIds: [], threadMetadata: {}, sessionMetadata: { s1: { keepAwakeLidClosed: true } } });

test('a launch after a crash mid closed-lid wake turns pmset disablesleep back off', { skip: process.platform !== 'darwin' }, (t) => {
  const userData = tmp();
  t.after(() => fs.rmSync(userData, { recursive: true, force: true }));
  const config = lidConfig();
  calls.length = 0;
  const first = launch(userData, config);
  first.start();
  assert.deepEqual(calls, [], 'nothing to recover on a clean first launch');
  first.observe({ method: 'turn/started', params: { threadId: 's1', turn: { id: 't1' } } });
  assert.equal(first.snapshot().lidActive, true);
  assert.ok(calls.includes(SET));
  assert.ok(fs.existsSync(path.join(userData, 'lid-sleep-disabled')), 'marker written while disablesleep is held');
  // Crash / force quit: first.dispose() never runs.
  calls.length = 0;
  const second = launch(userData, config);
  second.start();
  assert.deepEqual(calls, ['SYNC ' + RESET], 'the next launch resets disablesleep');
  assert.equal(fs.existsSync(path.join(userData, 'lid-sleep-disabled')), false);
  calls.length = 0;
  const third = launch(userData, config);
  third.start();
  assert.deepEqual(calls, [], 'recovered once; a later launch does not call sudo again');
  for (const service of [second, third]) service.dispose();
});

// The same crash and relaunch on any platform: the darwin blocker is handed in (as main.cjs's default would build it
// on macOS), so start()'s recovery runs here too.
test('start() turns a crashed run\'s disablesleep back off before anything else (blocker handed in)', (t) => {
  const userData = tmp();
  t.after(() => fs.rmSync(userData, { recursive: true, force: true }));
  const markerPath = path.join(userData, 'lid-sleep-disabled');
  const config = lidConfig();
  calls.length = 0;
  const first = launch(userData, config, { lidBlocker: createDarwinLidBlocker({ markerPath, exec: recorder }) });
  first.start();
  assert.deepEqual(calls, [], 'nothing to recover on a clean first launch');
  first.observe({ method: 'turn/started', params: { threadId: 's1', turn: { id: 't1' } } });
  assert.equal(first.snapshot().lidActive, true);
  assert.ok(calls.includes(SET));
  assert.ok(fs.existsSync(markerPath), 'marker written while disablesleep is held');
  // Crash: no dispose().
  calls.length = 0;
  const second = launch(userData, config, { lidBlocker: createDarwinLidBlocker({ markerPath, exec: recorder }) });
  second.start();
  assert.deepEqual(calls, ['SYNC ' + RESET]);
  assert.equal(fs.existsSync(markerPath), false);
  second.dispose();
  first.dispose();
});

test('a normal quit (dispose) and a normal stop clear the marker; a failed set leaves none behind', (t) => {
  const dir = tmp();
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const markerPath = path.join(dir, 'lid-sleep-disabled');
  const lid = createDarwinLidBlocker({ markerPath, exec: recorder });
  calls.length = 0;
  lid.start();
  assert.ok(fs.existsSync(markerPath));
  lid.stop({ sync: true });
  assert.ok(calls.includes('SYNC ' + RESET));
  assert.equal(fs.existsSync(markerPath), false, 'sync stop (dispose) clears the marker');
  lid.start();
  lid.stop();
  assert.equal(fs.existsSync(markerPath), false, 'async stop clears the marker once pmset succeeded');
  recorder.failNext = true;
  lid.start();
  assert.equal(fs.existsSync(markerPath), false, 'no sudo rule: disablesleep never turned on, nothing to undo later');
  lid.stop();
  assert.equal(lid.recover(), false);
});

test('recover keeps the marker when the reset fails, and never runs while the blocker holds', (t) => {
  const dir = tmp();
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const markerPath = path.join(dir, 'lid-sleep-disabled');
  fs.writeFileSync(markerPath, '1');
  const lid = createDarwinLidBlocker({ markerPath, exec: recorder });
  recorder.failSync = true;
  try { assert.equal(lid.recover(), false); } finally { recorder.failSync = false; }
  assert.ok(fs.existsSync(markerPath), 'a later launch tries again');
  lid.start();
  calls.length = 0;
  assert.equal(lid.recover(), false);
  assert.deepEqual(calls, []);
  lid.stop({ sync: true });
  assert.equal(createDarwinLidBlocker({ markerPath: null, exec: recorder }).recover(), false, 'no userData: nothing to recover');
});
