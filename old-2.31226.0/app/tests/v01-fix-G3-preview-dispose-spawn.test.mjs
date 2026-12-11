// v0.1 fix group G3 (preview dev server after dispose; port of next-4.16336.0 code-bugcheck-files-git-4): quitting
// (dispose) while a dev server is still starting (spawnEnv's login-shell read, or the port probe) must not spawn its
// process afterwards: it would run detached in its own process group, outlive the app and hold its port.
// Stand-in Electron objects; the dev server's process goes through the service's spawnProcess seam (nothing runs).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import net from 'node:net';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { createPreviewService } = require('../electron/preview-service.cjs');

function fakeElectron() {
  const windows = new Map();
  const partition = { handlers: {}, setPermissionRequestHandler(fn) { this.handlers.request = fn; }, setPermissionCheckHandler(fn) { this.handlers.check = fn; },
    on(event, fn) { this.handlers[event] = fn; }, webRequest: { onBeforeRequest(filter, fn) { partition.handlers.beforeRequest = fn; } }, getUserAgent: () => 'UA' };
  class BrowserWindow extends EventEmitter {
    constructor(options = {}) { super(); this.options = options; this.destroyed = false; this.contentView = { addChildView() {}, removeChildView() {} }; }
    isDestroyed() { return this.destroyed; } isVisible() { return this.options.show !== false; } destroy() { this.destroyed = true; this.emit('closed'); }
    static fromWebContents(sender) { return windows.get(sender) ?? null; }
  }
  class WebContentsView { constructor() { throw new Error('no page is opened in this test'); } }
  const sender = () => {
    const contents = Object.assign(new EventEmitter(), { sent: [], isDestroyed: () => false, getZoomFactor: () => 1, send(channel, event) { this.sent.push(event); }, focus() {} });
    windows.set(contents, new BrowserWindow({ show: true }));
    return contents;
  };
  return { electron: { WebContentsView, BrowserWindow, session: { fromPartition: () => partition }, shell: { openExternal: async () => {}, openPath: async () => '' }, nativeTheme: { shouldUseDarkColors: false } }, sender };
}
const freePort = () => new Promise((resolve) => { const server = net.createServer(); server.listen(0, '127.0.0.1', () => { const { port } = server.address(); server.close(() => resolve(port)); }); });

// The processes the service would start: recorded, never run. Each one "exits" with code 1 a moment later, so a start
// that did spawn settles (as a failed start) instead of waiting out the readiness timeout.
function processRecorder() {
  const spawned = [];
  let nextPid = 9100001; // above every OS's pid range: a stray group signal reaches nothing
  const spawnProcess = (command, args = [], options = {}) => {
    const child = Object.assign(new EventEmitter(), { pid: nextPid++, command, args, options, exitCode: null, signalCode: null, stdout: new PassThrough(), stderr: new PassThrough() });
    child.kill = (signal = 'SIGTERM') => { if (child.exitCode === null && child.signalCode === null) { child.signalCode = signal; setImmediate(() => child.emit('exit', null, signal)); } return true; };
    setTimeout(() => { if (child.exitCode === null && child.signalCode === null) { child.exitCode = 1; child.emit('exit', 1, null); } }, 20);
    spawned.push(child);
    return child;
  };
  return { spawned, spawnProcess };
}

function project(port) {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'v01-g3-preview-'));
  fs.mkdirSync(path.join(cwd, '.claude'));
  fs.writeFileSync(path.join(cwd, 'server.js'), '');
  fs.writeFileSync(path.join(cwd, '.claude/launch.json'), JSON.stringify({ version: '0.0.1', configurations: [{ name: 'web', runtimeExecutable: process.execPath, runtimeArgs: ['server.js'], port, autoPort: false }] }));
  return cwd;
}

test('a dev server still in spawnEnv when the service is disposed never spawns', async (t) => {
  const port = await freePort();
  const cwd = project(port);
  t.after(() => fs.rmSync(cwd, { recursive: true, force: true }));
  const { spawned, spawnProcess } = processRecorder();
  let releaseEnv, envAsked = false;
  const envGate = new Promise((resolve) => { releaseEnv = resolve; });
  const fake = fakeElectron();
  const instance = createPreviewService({ electron: fake.electron, getSession: (id) => ({ id, cwd }), logger: { warn() {}, info() {} },
    spawnProcess, processInfo: null, portWait: async () => {}, autoPortGate: () => false,
    spawnEnv: async () => { envAsked = true; await envGate; return { ...process.env }; } });
  const start = instance.call(fake.sender(), 'preview-server-start', { sessionId: 's1', name: 'web' });
  for (let i = 0; !envAsked && i < 400; i++) await new Promise((resolve) => setTimeout(resolve, 5));
  assert.ok(envAsked, 'the start reached spawnEnv');
  await instance.dispose({ graceMs: 20 });
  releaseEnv();
  const result = await start;
  await new Promise((resolve) => setTimeout(resolve, 50));
  assert.deepEqual(spawned.map((child) => `${child.command} ${child.args.join(' ')}`), [], 'no process started after dispose');
  assert.equal(result.ok, false);
  assert.equal(result.code, 'stopped');
});

test('a dev server still in spawnEnv when the user stops it never spawns either', async (t) => {
  const port = await freePort();
  const cwd = project(port);
  t.after(() => fs.rmSync(cwd, { recursive: true, force: true }));
  const { spawned, spawnProcess } = processRecorder();
  let releaseEnv, envAsked = false;
  const envGate = new Promise((resolve) => { releaseEnv = resolve; });
  const fake = fakeElectron();
  const instance = createPreviewService({ electron: fake.electron, getSession: (id) => ({ id, cwd }), logger: { warn() {}, info() {} },
    spawnProcess, processInfo: null, portWait: async () => {}, autoPortGate: () => false,
    spawnEnv: async () => { envAsked = true; await envGate; return { ...process.env }; } });
  t.after(() => instance.dispose({ graceMs: 20 }));
  const sender = fake.sender();
  const start = instance.call(sender, 'preview-server-start', { sessionId: 's1', name: 'web' });
  for (let i = 0; !envAsked && i < 400; i++) await new Promise((resolve) => setTimeout(resolve, 5));
  assert.ok(envAsked);
  await instance.call(sender, 'preview-server-stop', { sessionId: 's1', name: 'web' });
  releaseEnv();
  const result = await start;
  assert.deepEqual(spawned.length, 0);
  assert.equal(result.code, 'stopped');
});
