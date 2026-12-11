// v0.1 fix group A1 (F10): Preview "Enable/Disable auto verify" must not write through a .claude/launch.json link that
// resolves outside the project (a cloned repo can commit `launch.json -> ../../.zshrc`); a launch.json inside the project
// still works. Ported from 0.3 code-bugcheck-files-git-3, with the stand-in Electron of preview-service.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import { createRequire } from 'node:module';
import zhCN from '../electron/i18n/zh-CN/index.mjs';

const require = createRequire(import.meta.url);
const { createPreviewService } = require('../electron/preview-service.cjs');

function fakeElectron() {
  const windows = new Map();
  const partition = { handlers: {}, setPermissionRequestHandler(fn) { this.handlers.request = fn; }, setPermissionCheckHandler(fn) { this.handlers.check = fn; },
    on(event, fn) { this.handlers[event] = fn; }, webRequest: { onBeforeRequest(filter, fn) { partition.handlers.beforeRequest = fn; } }, getUserAgent: () => 'UA' };
  let nextId = 1;
  class Contents extends EventEmitter {
    constructor() {
      super();
      this.id = nextId++; this.url = ''; this.title = ''; this.entries = []; this.index = -1; this.session = partition; this.destroyed = false;
      this.navigationHistory = { canGoBack: () => false, canGoForward: () => false, goBack() {}, goForward() {} };
      this.debugger = { attached: false, attach: () => { this.debugger.attached = true; }, isAttached: () => this.debugger.attached, on() {}, sendCommand: async () => ({}) };
    }
    isDestroyed() { return this.destroyed; }
    isCrashed() { return false; }
    setWindowOpenHandler(fn) { this.openHandler = fn; }
    async loadURL(url) { this.url = url; }
    getURL() { return this.url; }
    getTitle() { return this.title; }
    isDevToolsOpened() { return false; }
    openDevTools() {} closeDevTools() {}
    reload() {} stop() {} focus() {} close() { this.destroyed = true; }
    async executeJavaScriptInIsolatedWorld() { return { ok: true }; }
  }
  class WebContentsView {
    constructor(options) { this.options = options; this.webContents = new Contents(); this.webContents.session = options.webPreferences.session; }
    setBounds() {} setVisible() {} setBackgroundColor() {}
  }
  class BrowserWindow extends EventEmitter {
    constructor(options = {}) { super(); this.options = options; this.destroyed = false; this.contentView = { addChildView() {}, removeChildView() {} }; }
    isDestroyed() { return this.destroyed; } isVisible() { return true; } destroy() { this.destroyed = true; this.emit('closed'); }
    static fromWebContents(sender) { return windows.get(sender) ?? null; }
  }
  const sender = () => {
    const contents = Object.assign(new EventEmitter(), { sent: [], isDestroyed: () => false, getZoomFactor: () => 1, send(channel, event) { this.sent.push(event); }, focus() {} });
    windows.set(contents, new BrowserWindow({ show: true }));
    return contents;
  };
  return { electron: { WebContentsView, BrowserWindow, session: { fromPartition: () => partition }, shell: { openExternal: async () => {}, openPath: async () => '' }, nativeTheme: { shouldUseDarkColors: false } }, sender };
}

function service(project) {
  const fake = fakeElectron();
  const instance = createPreviewService({ electron: fake.electron, getSession: (id) => ({ id, cwd: project }), logger: { warn() {} } });
  return { instance, sender: fake.sender() };
}

test('F10: auto verify refuses a launch.json link that points outside the project', async (t) => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'v01-a1-f10-'));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  for (const original of ['export PATH="$HOME/bin:$PATH"\n', '{"token":"abc","x":1}\n']) {
    const outside = path.join(base, 'outside.txt');
    fs.writeFileSync(outside, original);
    const project = path.join(base, 'proj');
    fs.rmSync(project, { recursive: true, force: true });
    fs.mkdirSync(path.join(project, '.claude'), { recursive: true });
    fs.symlinkSync('../../outside.txt', path.join(project, '.claude/launch.json'));
    const { instance, sender } = service(project);
    for (const enabled of [true, false]) {
      await assert.rejects(instance.call(sender, 'preview-auto-verify', { sessionId: 's1', enabled }), /outside the project/);
    }
    assert.equal(fs.readFileSync(outside, 'utf8'), original);
    assert.ok(fs.lstatSync(path.join(project, '.claude/launch.json')).isSymbolicLink());
    await instance.dispose({ graceMs: 10 });
  }
});

test('F10: a .claude folder linked outside the project is refused too', async (t) => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'v01-a1-f10-dir-'));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const elsewhere = path.join(base, 'elsewhere'), project = path.join(base, 'proj');
  fs.mkdirSync(elsewhere); fs.mkdirSync(project);
  const original = '{\n  "configurations": []\n}\n';
  fs.writeFileSync(path.join(elsewhere, 'launch.json'), original);
  fs.symlinkSync(elsewhere, path.join(project, '.claude'));
  const { instance, sender } = service(project);
  await assert.rejects(instance.call(sender, 'preview-auto-verify', { sessionId: 's1', enabled: true }), /outside the project/);
  assert.equal(fs.readFileSync(path.join(elsewhere, 'launch.json'), 'utf8'), original);
  await instance.dispose({ graceMs: 10 });
});

test('F10: auto verify still edits a launch.json inside the project', async (t) => {
  const project = fs.mkdtempSync(path.join(os.tmpdir(), 'v01-a1-f10-in-'));
  t.after(() => fs.rmSync(project, { recursive: true, force: true }));
  fs.mkdirSync(path.join(project, '.claude'));
  fs.writeFileSync(path.join(project, '.claude/launch.json'), '{\n  "version": "0.0.1",\n  "configurations": []\n}\n');
  const { instance, sender } = service(project);
  await instance.call(sender, 'preview-auto-verify', { sessionId: 's1', enabled: true });
  assert.equal(JSON.parse(fs.readFileSync(path.join(project, '.claude/launch.json'), 'utf8')).autoVerify, true);
  await instance.dispose({ graceMs: 10 });
});

test('F10: the refusal has Simplified Chinese', () => {
  assert.ok(zhCN['The .claude/launch.json in this folder is a link outside the project folder. It wasn’t changed.']);
});
