// The Windows native backend wrapper (electron/win-host.cjs) and its wiring into computer-use / window-vibrancy.
// The real win-host.exe is exercised when it has been built (node native/win-host/build.mjs); the envelope tests
// use a stand-in execFile so they run everywhere.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const appDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { createWinHost, argsFor, EXE } = require('../electron/win-host.cjs');
const { createNative } = require('../electron/computer-use/native.cjs');

const built = fs.existsSync(EXE);

test('argsFor maps the computer-use methods to win-host commands', () => {
  assert.deepEqual(argsFor('ping'), null);
  assert.deepEqual(argsFor('probe'), ['ping']);
  assert.deepEqual(argsFor('listWindows', { bundleId: 'X' }), ['list-windows']);
  assert.deepEqual(argsFor('frontmostApp'), ['front']);
  assert.deepEqual(argsFor('cursorPosition'), ['cursor']);
  assert.deepEqual(argsFor('listDisplays'), ['displays']);
  assert.deepEqual(argsFor('rawType', { text: 'hi' }), ['type', 'hi']);
  assert.deepEqual(argsFor('rawClick', { x: 5, y: 9, button: 'right', count: 2 }), ['click', '5', '9', 'right', '2']);
  assert.deepEqual(argsFor('drag', { from: { x: 1, y: 2 }, to: { x: 3, y: 4 } }), ['drag', '1', '2', '3', '4']);
  assert.equal(argsFor('captureWindow', { windowId: 1 }), null, 'not implemented on Windows yet');
});

test('call() reads the JSON envelope and turns errors into coded refusals', async () => {
  const replies = [
    JSON.stringify({ ok: true, result: [{ windowId: 7, app: 'Notepad', bundleId: 'Notepad' }, { windowId: 8, app: 'Other', bundleId: 'Other' }] }),
    JSON.stringify({ ok: false, error: { code: 'input_failed', message: 'SendInput failed' } }),
    'not json at all',
  ];
  const calls = [];
  const execFileImpl = (file, args, options, done) => {
    calls.push({ file, args });
    done(null, replies.shift(), '');
  };
  const host = createWinHost({ file: 'win-host.exe', platform: 'win32', existsSync: () => true, execFileImpl });
  assert.equal(host.available(), true);

  const listed = JSON.parse(await host.call('listWindows', { bundleId: 'notepad' }));
  assert.deepEqual(calls[0].args, ['list-windows']);
  assert.equal(listed.ok, true);
  assert.equal(listed.result.length, 1, 'bundleId filters the window list');
  assert.equal(listed.result[0].windowId, 7);

  const key = JSON.parse(await host.call('rawKey', { key: 'ctrl+a' }));
  assert.equal(key.ok, false);
  assert.equal(key.error.code, 'input_failed');
  assert.equal(key.error.message, 'SendInput failed');

  const broken = JSON.parse(await host.call('frontmostApp', {}));
  assert.equal(broken.ok, false);
  assert.equal(broken.error.code, 'native_failed');

  const unsupported = JSON.parse(await host.call('captureWindow', { windowId: 1 }));
  assert.equal(unsupported.ok, false);
  assert.equal(unsupported.error.code, 'unsupported_method');
});

test('a missing binary is reported as native_unavailable, not a crash', async () => {
  const host = createWinHost({ file: 'missing.exe', platform: 'win32', existsSync: () => false });
  assert.equal(host.available(), false);
  const missing = JSON.parse(await host.call('probe', {}));
  assert.equal(missing.ok, false);
  assert.equal(missing.error.code, 'native_unavailable');
  const native = createNative({ platform: 'win32', winHost: host });
  assert.equal(native.available(), false);
  assert.match(native.loadError(), /win-host\.exe/);
  await assert.rejects(native.call('probe'), (error) => error.code === 'native_unavailable');
  const unsupported = createWinHost({ file: 'missing.exe', platform: 'darwin', existsSync: () => true });
  const wrongPlatform = JSON.parse(await unsupported.call('probe', {}));
  assert.equal(wrongPlatform.ok, false);
  assert.equal(wrongPlatform.error.code, 'unsupported_platform');
});

test('win32 computer-use calls go through the win-host binding', async () => {
  const seen = [];
  const winHost = { available: () => true, call: async (method, params) => { seen.push([method, params]); return JSON.stringify({ ok: true, result: { windows: [] } }); } };
  const native = createNative({ platform: 'win32', winHost });
  assert.equal(native.available(), true);
  const answer = await native.call('listWindows', { bundleId: 'X' });
  assert.deepEqual(answer, { windows: [] });
  assert.equal(seen[0][0], 'listWindows');
});

test('real win-host.exe answers when built', { skip: !built ? 'win-host.exe not built (node native/win-host/build.mjs)' : false }, async () => {
  const host = createWinHost({ platform: 'win32', existsSync: () => true, file: EXE });
  const ping = await host.run(['ping']);
  assert.equal(ping.platform, 'win32');
  const displays = await host.run(['displays']);
  assert.ok(Array.isArray(displays.displays) && displays.displays.length >= 1);
  assert.ok(displays.displays[0].width > 0);
  const windows = await host.run(['list-windows']);
  assert.ok(Array.isArray(windows.windows));
  const cursor = await host.run(['cursor']);
  assert.equal(typeof cursor.x, 'number');
  await assert.rejects(host.run(['glass', '0', 'on']), (error) => error.code === 'glass_failed');
  const probe = JSON.parse(await host.call('probe', {}));
  assert.equal(probe.ok, true);
  assert.equal(probe.result.secureInput, false);
});

test('real win-host.exe reports the Windows speech recognizers', { skip: !built ? 'win-host.exe not built (node native/win-host/build.mjs)' : false }, async () => {
  const host = createWinHost({ platform: 'win32', existsSync: () => true, file: EXE });
  const answer = JSON.parse(await host.call('dictationAvailability', { locale: 'auto' }));
  assert.equal(answer.ok, true);
  assert.ok(Array.isArray(answer.result.installedLocales));
  assert.equal(answer.result.engine, 'sapi');
  assert.equal(answer.result.available, answer.result.installedLocales.length > 0);
  if (!answer.result.available) assert.equal(answer.result.reason, 'no_recognizer');
  const cancelled = JSON.parse(await host.call('dictationCancel', {}));
  assert.equal(cancelled.ok, true);
  const unknown = JSON.parse(await host.call('dictationBogus', {}));
  assert.equal(unknown.ok, false);
  assert.equal(unknown.error.code, 'unknown_method');
});
