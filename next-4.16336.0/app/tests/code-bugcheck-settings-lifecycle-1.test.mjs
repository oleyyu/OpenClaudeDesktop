// code-bugcheck settings-lifecycle-1: closed-lid wake turns on the system-wide `pmset -a disablesleep 1`; a crash or
// force quit skips dispose(), so nothing turned it back off and the next launch (lid.isActive() false) never did either.
// Fix: the darwin lid blocker keeps a marker in userData while it holds disablesleep; start() recovers it.
// No sudo / pmset runs: child_process is replaced by a recorder.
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
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'cb-lid-'));

function launch(userData, config) {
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
    });
  } finally { if (saved !== undefined) process.env.NODE_TEST_CONTEXT = saved; }
}

test('a launch after a crash mid closed-lid wake turns pmset disablesleep back off', { skip: process.platform !== 'darwin' }, (t) => {
  const userData = tmp();
  t.after(() => fs.rmSync(userData, { recursive: true, force: true }));
  const config = { threadIds: ['s1'], archivedThreadIds: [], threadMetadata: {}, sessionMetadata: { s1: { keepAwakeLidClosed: true } } };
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

test('async start -> stop -> start serializes pmset disablesleep, guards caffeinate exit, and ensure() respawns exited caffeinate', (t) => {
  const dir = tmp();
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const markerPath = path.join(dir, 'lid-sleep-disabled');
  const pmsetQueue = [];
  const children = [];
  const asyncExec = {
    execFile: (cmd, args, cb) => {
      pmsetQueue.push({ cmd: [cmd, ...args].join(' '), value: args.at(-1), cb });
    },
    execFileSync: (cmd, args) => {
      pmsetQueue.push({ cmd: 'SYNC ' + [cmd, ...args].join(' '), value: args.at(-1), cb: null });
      return '';
    },
    spawn: () => {
      const child = new EventEmitter();
      child.killed = false;
      child.kill = () => { child.killed = true; };
      child.unref = () => {};
      children.push(child);
      return child;
    },
  };
  const lid = createDarwinLidBlocker({ markerPath, exec: asyncExec });
  lid.start();
  assert.equal(pmsetQueue.length, 1);
  assert.equal(pmsetQueue[0].cmd, SET);
  assert.equal(children.length, 1);

  // Rapid stop -> start while first `pmset 1` is still in flight must not enqueue a competing `pmset 0`.
  lid.stop();
  lid.start();
  assert.equal(pmsetQueue.length, 1, 'no racing pmset call spawned while first call is in flight');
  assert.equal(children.length, 2);
  assert.equal(children[0].killed, true);

  // Delayed exit from old caffeinate must not clear the handle to the active child.
  children[0].emit('exit', 0);
  // First `pmset 1` finishes while desired state is still active: no spurious `pmset 0`, marker stays present.
  pmsetQueue[0].cb(null, '', '');
  assert.equal(pmsetQueue.length, 1);
  assert.equal(fs.existsSync(markerPath), true);
  assert.equal(lid.isActive(), true);

  // Calling ensure() while child 2 is alive is a no-op; if child 2 exits unexpectedly, ensure() respawns it.
  lid.ensure();
  assert.equal(children.length, 2);
  children[1].emit('exit', 1);
  lid.ensure();
  assert.equal(children.length, 3);
  assert.equal(children[2].killed, false);

  // Clean async stop kills the live child (child 3) and restores disablesleep 0.
  lid.stop();
  assert.equal(children[2].killed, true);
  assert.equal(pmsetQueue.length, 2);
  assert.equal(pmsetQueue[1].cmd, RESET);
  pmsetQueue[1].cb(null, '', '');
  assert.equal(fs.existsSync(markerPath), false);
});
