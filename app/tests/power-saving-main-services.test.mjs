import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { createTerminalService } = require('../electron/terminal-service.cjs');
const { createDesktopSettings } = require('../electron/desktop-settings.cjs');
const { createCorePool, DEFAULT_IDLE_TTL_MS, DEFAULT_BATTERY_IDLE_TTL_MS } = require('../electron/core-pool.cjs');
const { createPreviewService, REAP_HIDDEN_MS, BATTERY_REAP_HIDDEN_MS } = require('../electron/preview-service.cjs');

function createTimerSpy() {
  let nextId = 1;
  const active = new Map();
  return {
    active,
    setInterval: (fn, ms) => {
      const handle = { id: nextId++, fn, ms, unreffed: false, unref() { this.unreffed = true; } };
      active.set(handle, { fn, ms });
      return handle;
    },
    clearInterval: (handle) => {
      if (handle) active.delete(handle);
    },
    byDelay: (ms) => [...active.values()].filter((entry) => entry.ms === ms),
  };
}

test('terminal-service: 1s busyTimer stops when no terminal is running and 15s sweepTimer stops when records become empty', async (t) => {
  const folder = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'power-term-')));
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }));

  const timers = createTimerSpy();
  const spawned = [];
  let ownerAlive = true;

  const terminals = createTerminalService({
    resolveOwner: () => folder,
    ownerAlive: () => ownerAlive,
    shell: '/bin/sh',
    shellProxy: null,
    shellIntegrationDir: path.join(folder, '.shell-int'),
    killProcess: () => {},
    setIntervalImpl: timers.setInterval,
    clearIntervalImpl: timers.clearInterval,
    loadPty: () => ({
      module: {
        spawn() {
          let onData = null;
          let onExit = null;
          const fakeProc = {
            pid: 5000 + spawned.length,
            process: 'sh',
            writes: [],
            write(data) { this.writes.push(data); },
            resize() {},
            kill() { onExit?.({ exitCode: 0, signal: 'SIGHUP' }); },
            onData(cb) { onData = cb; },
            onExit(cb) { onExit = cb; },
            emitData(text) { onData?.(text); },
            emitExit(exitCode = 0, signal = null) { onExit?.({ exitCode, signal }); },
          };
          spawned.push(fakeProc);
          return fakeProc;
        },
      },
    }),
  });

  const sender = {
    events: [],
    isDestroyed: () => false,
    send(_ch, payload) { this.events.push(payload); },
    once() {},
  };

  // Before any terminal opens: zero background intervals.
  assert.equal(timers.active.size, 0);

  const t1 = await terminals.call('create', { sessionId: 's1' }, sender);
  const t2 = await terminals.call('create', { sessionId: 's1' }, sender);
  assert.equal(timers.byDelay(1000).length, 1, '1s busyTimer starts once');
  assert.equal(timers.byDelay(15000).length, 1, '15s sweepTimer starts once');

  // First terminal exits while second is still running: both timers stay active.
  spawned[0].emitExit(0);
  assert.equal(timers.byDelay(1000).length, 1, 'busyTimer remains while second terminal runs');
  assert.equal(timers.byDelay(15000).length, 1);

  // Last running terminal exits (tabs remain open with scrollback): 1s busyTimer stops immediately!
  spawned[1].emitExit(0);
  assert.equal(timers.byDelay(1000).length, 0, '1s busyTimer stops once no terminal has status === "running"');
  assert.equal(timers.byDelay(15000).length, 1, '15s sweepTimer remains while exited tabs exist');

  // Restarting a tab resumes busyTimer.
  await terminals.call('restart', { sessionId: 's1', id: t1.id }, sender);
  assert.equal(timers.byDelay(1000).length, 1, 'busyTimer restarts when a terminal runs again');

  // Closing both tabs stops both busyTimer and sweepTimer.
  await terminals.call('close', { sessionId: 's1', id: t1.id }, sender);
  assert.equal(timers.byDelay(1000).length, 0, 'closing the only running tab stops busyTimer');
  assert.equal(timers.byDelay(15000).length, 1, 'sweepTimer stays for the remaining exited tab');

  await terminals.call('close', { sessionId: 's1', id: t2.id }, sender);
  assert.equal(timers.active.size, 0, 'all timers cleared once records is empty');

  // Opening a tab and sweeping a deleted session also clears all timers.
  await terminals.call('create', { sessionId: 's1' }, sender);
  assert.equal(timers.active.size, 2);
  ownerAlive = false;
  terminals.sweep();
  assert.equal(terminals.size, 0);
  assert.equal(timers.active.size, 0, 'session-gone sweep clears all timers');

  await terminals.dispose();
  assert.equal(timers.active.size, 0);
});

test('desktop-settings: archiveInactiveDays=0 holds no 60s sweep interval; enabling it starts sweep on power() and disabling clears it', () => {
  const timers = createTimerSpy();
  const config = {
    threadIds: ['t1'],
    archivedThreadIds: [],
    archiveInactiveDays: 0,
    keepAwake: true,
    keepAwakeOnBattery: false,
    completeNotifications: 'off',
    notificationSound: 'none',
  };
  const pm = new EventEmitter();
  pm.isOnBatteryPower = () => false;
  pm.getCurrentThermalState = () => 'nominal';

  class Notice extends EventEmitter {
    static isSupported() { return false; }
  }

  const service = createDesktopSettings({
    app: { dock: { setBadge() {}, bounce() {} }, getLoginItemSettings: () => ({ openAtLogin: false }) },
    powerMonitor: pm,
    powerSaveBlocker: { start: () => 1, stop() {} },
    Notification: Notice,
    getConfig: () => config,
    getClient: () => null,
    sessionOperations: { assertAvailable() {}, reserveMessage: () => () => {} },
    save() {},
    emit() {},
    getWindow: () => null,
    gitStatus: async () => ({}),
    lidBlocker: { isActive: () => false, recover: () => false, start() {}, stop() {} },
    keepAwakeTimers: { setInterval: () => 1, clearInterval() {} },
    sweepTimers: timers,
  });

  // Calling power() before start() must not start the sweep timer even if archiveInactiveDays > 0.
  config.archiveInactiveDays = 7;
  service.power();
  assert.equal(timers.active.size, 0);

  // Default launch with archiveInactiveDays: 0 does NOT allocate a 60s sweep interval.
  config.archiveInactiveDays = 0;
  service.start();
  assert.equal(timers.byDelay(60000).length, 0, 'no 60s timer when archiveInactiveDays is 0');

  // Enabling archiveInactiveDays: 7 and calling power() starts the 60s sweep interval once.
  config.archiveInactiveDays = 7;
  service.power();
  assert.equal(timers.byDelay(60000).length, 1, '60s sweep timer starts when archiveInactiveDays > 0');
  const firstHandle = [...timers.active.keys()][0];
  assert.equal(firstHandle.unreffed, true);

  // Repeated power() calls keep the existing interval without duplicating.
  service.power();
  assert.equal(timers.byDelay(60000).length, 1);
  assert.equal([...timers.active.keys()][0], firstHandle);

  // Setting archiveInactiveDays back to 0 clears the interval immediately on power().
  config.archiveInactiveDays = 0;
  service.power();
  assert.equal(timers.active.size, 0, '60s sweep timer cleared when archiveInactiveDays returns to 0');

  // Re-enable and verify dispose() tears down the timer cleanly.
  config.archiveInactiveDays = 14;
  service.power();
  assert.equal(timers.byDelay(60000).length, 1);
  service.dispose();
  assert.equal(timers.active.size, 0);
});

test('core-pool: uses 3-minute batteryIdleTtlMs on battery and onPowerStateChanged() immediately evicts slots older than 3 minutes', () => {
  assert.equal(DEFAULT_IDLE_TTL_MS, 30 * 60 * 1000);
  assert.equal(DEFAULT_BATTERY_IDLE_TTL_MS, 3 * 60 * 1000);

  let clock = 1_000_000;
  let onBattery = false;
  const timers = createTimerSpy();

  function makeFakeClient(name) {
    return Object.assign(new EventEmitter(), {
      name,
      disposed: false,
      stopping: false,
      connection: { closed: false, initialized: true },
      serverInfo: { engine: name },
      reactivateConnection: () => true,
      stop() { this.stopping = true; },
      dispose() { this.disposed = true; },
    });
  }

  const pool = createCorePool({
    isOnBattery: () => onBattery,
    now: () => clock,
    setIntervalImpl: timers.setInterval,
    clearIntervalImpl: timers.clearInterval,
  });

  const oldClient = makeFakeClient('codex');
  const freshClient = makeFakeClient('opencode');

  // Park 'codex' at t=0, 'opencode' at t=2m on AC power.
  assert.equal(pool.park({ coreId: 'codex', client: oldClient, initial: { connected: true } }), true);
  clock += 2 * 60 * 1000;
  assert.equal(pool.park({ coreId: 'opencode', client: freshClient, initial: { connected: true } }), true);

  // Advance another 2 minutes: 'codex' has been idle 4m (> 3m battery TTL, < 30m AC TTL), 'opencode' idle 2m (< 3m).
  clock += 2 * 60 * 1000;
  pool.sweepExpired();
  assert.deepEqual(pool.stats().parked, ['codex', 'opencode'], 'both stay alive on AC power under 30m TTL');

  // Switch to battery: onPowerStateChanged() immediately evicts 'codex' (4m >= 3m) while keeping 'opencode' (2m < 3m).
  onBattery = true;
  pool.onPowerStateChanged();
  assert.equal(oldClient.disposed, true, '4m-old parked core evicted immediately on switch to battery');
  assert.deepEqual(pool.stats().parked, ['opencode'], '2m-old parked core stays until 3m battery TTL');
  assert.equal(timers.active.size, 1, 'sweep timer still running for remaining parked core');

  // Advance 1m + 1ms on battery: 'opencode' reaches 3m + 1ms and expires on sweep.
  clock += 60 * 1000 + 1;
  pool.sweepExpired();
  assert.equal(freshClient.disposed, true);
  assert.deepEqual(pool.stats().parked, []);
  assert.equal(timers.active.size, 0, 'sweep timer stops once pool is empty');

  pool.disposeAll();
});

function fakePreviewElectron() {
  const windows = new Map();
  const createdWindows = [];
  const partition = {
    handlers: {},
    setPermissionRequestHandler(fn) { this.handlers.request = fn; },
    setPermissionCheckHandler(fn) { this.handlers.check = fn; },
    on(event, fn) { this.handlers[event] = fn; },
    webRequest: { onBeforeRequest(_filter, fn) { partition.handlers.beforeRequest = fn; } },
    getUserAgent: () => 'UA',
  };
  let nextId = 1;
  class Contents extends EventEmitter {
    constructor() {
      super();
      this.id = nextId++;
      this.url = '';
      this.title = '';
      this.entries = [];
      this.index = -1;
      this.session = partition;
      this.devtools = false;
      this.destroyed = false;
      this.throttlingCalls = [];
      this.throttled = false;
      this.navigationHistory = {
        canGoBack: () => this.index > 0,
        canGoForward: () => this.index < this.entries.length - 1,
        goBack: () => {},
        goForward: () => {},
      };
      this.debugger = {
        attached: false,
        attach: () => { this.debugger.attached = true; },
        isAttached: () => this.debugger.attached,
        on() {},
        sendCommand: async (method) => {
          if (method === 'Page.captureScreenshot') {
            this.throttledDuringCapture = this.throttled;
            return { data: Buffer.from('jpg').toString('base64') };
          }
          return {};
        },
      };
    }
    setBackgroundThrottling(flag) {
      this.throttled = flag;
      this.throttlingCalls.push(flag);
    }
    isDestroyed() { return this.destroyed; }
    setWindowOpenHandler() {}
    async loadURL(url) {
      this.emit('did-start-loading');
      this.entries.push(url);
      this.index = this.entries.length - 1;
      this.url = url;
      this.title = url;
      this.emit('did-navigate', {}, url);
      setImmediate(() => { this.emit('did-finish-load'); this.emit('did-stop-loading'); });
    }
    getURL() { return this.url; }
    getTitle() { return this.title; }
    isDevToolsOpened() { return this.devtools; }
    openDevTools() { this.devtools = true; this.emit('devtools-opened'); }
    closeDevTools() { this.devtools = false; this.emit('devtools-closed'); }
    reload() {}
    stop() {}
    focus() {}
    close() { this.destroyed = true; this.emit('destroyed'); }
    async executeJavaScriptInIsolatedWorld() { return { ok: true }; }
  }
  class WebContentsView {
    constructor(options) {
      this.options = options;
      this.webContents = new Contents();
      this.webContents.session = options.webPreferences.session;
      this.bounds = null;
      this.visible = true;
    }
    setBounds(bounds) { this.bounds = bounds; }
    setVisible(value) { this.visible = value; }
    setBackgroundColor() {}
  }
  class BrowserWindow extends EventEmitter {
    constructor(options = {}) {
      super();
      this.options = options;
      this.children = new Set();
      this.destroyed = false;
      this.contentView = {
        addChildView: (view) => this.children.add(view),
        removeChildView: (view) => this.children.delete(view),
      };
      createdWindows.push(this);
    }
    isDestroyed() { return this.destroyed; }
    isVisible() { return this.options.show !== false; }
    destroy() { this.destroyed = true; this.emit('closed'); }
    static fromWebContents(sender) { return windows.get(sender) ?? null; }
  }
  const sender = () => {
    const contents = Object.assign(new EventEmitter(), {
      sent: [],
      isDestroyed: () => false,
      getZoomFactor: () => 1,
      send(_ch, event) { this.sent.push(event); },
      focus() {},
    });
    windows.set(contents, new BrowserWindow({ show: true }));
    return contents;
  };
  return {
    electron: {
      WebContentsView,
      BrowserWindow,
      session: { fromPartition: () => partition },
      shell: { openExternal: async () => {}, openPath: async () => '' },
      nativeTheme: { shouldUseDarkColors: false },
    },
    windows,
    createdWindows,
    parkingWindows: () => createdWindows.filter((win) => win.options.show === false),
    liveParkingWindows: () => createdWindows.filter((win) => win.options.show === false && !win.isDestroyed()),
    sender,
  };
}

test('preview-service: destroys idle parkingWindow when empty (attach to hostWindow, closeTab, or reap) and throttles parked idle views', async (t) => {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'power-preview-'));
  const fake = fakePreviewElectron();
  const instance = createPreviewService({
    electron: fake.electron,
    getSession: (id) => (id === 's1' || id === 's2' ? { id, cwd } : null),
    logger: { warn() {}, info() {} },
    reapHiddenMs: 50,
  });
  t.after(async () => { await instance.dispose(); fs.rmSync(cwd, { recursive: true, force: true }); });

  const sender = fake.sender();
  assert.equal(fake.liveParkingWindows().length, 0, 'no parkingWindow at startup');

  // 1. Navigate unseen: view is placed in parkingWindow and background-throttled.
  await instance.call(sender, 'preview-navigate', { sessionId: 's1', url: 'http://localhost:3000/' });
  assert.equal(fake.liveParkingWindows().length, 1, 'parkingWindow created for unseen page');
  const firstParking = fake.liveParkingWindows()[0];
  const entry = instance._previews.get('s1');
  const firstContents = entry.view.webContents;
  assert.equal(firstContents.throttled, true, 'parked idle view enables background throttling');

  // Agent screenshot on parked view temporarily unthrottles during CDP capture, then restores throttling.
  const agent = instance.forSession({ id: 's1', cwd });
  await agent.screenshot();
  assert.equal(firstContents.throttledDuringCapture, false, 'unthrottled during CDP screenshot capture');
  assert.equal(firstContents.throttled, true, 'background throttling restored after CDP capture');

  // 2. Attach to visible hostWindow: view moves to hostWindow, unthrottles, and empty parkingWindow is destroyed!
  await instance.call(sender, 'preview-attach', {
    sessionId: 's1',
    instanceId: 'pane-1',
    bounds: { x: 0, y: 0, width: 400, height: 300 },
    visible: true,
  });
  assert.equal(firstParking.isDestroyed(), true, 'parkingWindow destroyed once last parked tab moves to hostWindow');
  assert.equal(fake.liveParkingWindows().length, 0);
  assert.equal(firstContents.throttled, false, 'shown view disables background throttling');

  // 3. Detach from hostWindow: a fresh parkingWindow is created, view is throttled, and once reaped, parkingWindow is destroyed!
  await instance.call(sender, 'preview-detach', { sessionId: 's1', instanceId: 'pane-1' });
  assert.equal(fake.liveParkingWindows().length, 1, 'new parkingWindow created on detach');
  const secondParking = fake.liveParkingWindows()[0];
  assert.equal(firstContents.throttled, true, 're-parked view throttles again');

  await new Promise((resolve) => setTimeout(resolve, 90));
  assert.equal(entry.view, null, 'hidden tab was reaped');
  assert.equal(secondParking.isDestroyed(), true, 'parkingWindow destroyed automatically when last parked tab is reaped');
  assert.equal(fake.liveParkingWindows().length, 0);

  // 4. Closing the last parked tab via preview-tab-close also destroys parkingWindow immediately.
  await instance.call(sender, 'preview-navigate', { sessionId: 's2', url: 'http://localhost:3000/two' });
  assert.equal(fake.liveParkingWindows().length, 1);
  const thirdParking = fake.liveParkingWindows()[0];
  const s2Entry = instance._previews.get('s2');
  await instance.call(sender, 'preview-tab-close', { sessionId: 's2', tabId: s2Entry.tabId });
  assert.equal(thirdParking.isDestroyed(), true, 'parkingWindow destroyed when last parked tab is closed');
  assert.equal(fake.liveParkingWindows().length, 0);
});

test('preview-service: battery mode uses 60s default reap delay while AC uses 300s and custom reapHiddenMs is preserved', async (t) => {
  assert.equal(REAP_HIDDEN_MS, 300000);
  assert.equal(BATTERY_REAP_HIDDEN_MS, 60000);

  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'power-preview-reap-'));
  t.after(() => fs.rmSync(cwd, { recursive: true, force: true }));

  t.mock.timers.enable({ apis: ['setTimeout'] });

  // Case A: Default reapHiddenMs responds dynamically to isOnBattery().
  let onBattery = true;
  const fakeA = fakePreviewElectron();
  const defaultService = createPreviewService({
    electron: fakeA.electron,
    getSession: (id) => ({ id, cwd }),
    isOnBattery: () => onBattery,
    logger: { warn() {}, info() {} },
  });
  const senderA = fakeA.sender();

  // Navigate on battery: should reap at 60,000ms (not 300,000ms).
  const navBattery = defaultService.call(senderA, 'preview-navigate', { sessionId: 'bat', url: 'http://localhost:3000/' });
  await new Promise((resolve) => setImmediate(resolve));
  await navBattery;
  const batEntry = defaultService._previews.get('bat');
  assert.ok(batEntry.view);

  t.mock.timers.tick(59999);
  assert.ok(batEntry.view, 'still alive at 59.999s on battery');
  t.mock.timers.tick(1);
  assert.equal(batEntry.view, null, 'reaped at 60s on battery');
  assert.equal(fakeA.liveParkingWindows().length, 0, 'parkingWindow destroyed after battery reap');

  // Switch to AC: should use 300,000ms.
  onBattery = false;
  const navAc = defaultService.call(senderA, 'preview-navigate', { sessionId: 'ac', url: 'http://localhost:3000/' });
  await new Promise((resolve) => setImmediate(resolve));
  await navAc;
  const acEntry = defaultService._previews.get('ac');
  t.mock.timers.tick(60000);
  assert.ok(acEntry.view, 'not reaped at 60s on AC power');
  t.mock.timers.tick(239999);
  assert.ok(acEntry.view, 'still alive at 299.999s on AC power');
  t.mock.timers.tick(1);
  assert.equal(acEntry.view, null, 'reaped at 300s on AC power');

  // Case B: Explicit custom reapHiddenMs is honored verbatim even when isOnBattery() is true.
  const fakeB = fakePreviewElectron();
  const customService = createPreviewService({
    electron: fakeB.electron,
    getSession: (id) => ({ id, cwd }),
    isOnBattery: () => true,
    reapHiddenMs: 120000,
    logger: { warn() {}, info() {} },
  });
  const senderB = fakeB.sender();
  const navCustom = customService.call(senderB, 'preview-navigate', { sessionId: 'custom', url: 'http://localhost:3000/' });
  await new Promise((resolve) => setImmediate(resolve));
  await navCustom;
  const customEntry = customService._previews.get('custom');
  t.mock.timers.tick(60000);
  assert.ok(customEntry.view, 'custom reapHiddenMs=120000 is not shortened to 60s on battery');
  t.mock.timers.tick(60000);
  assert.equal(customEntry.view, null, 'reaped at exact custom reapHiddenMs=120000');

  defaultService.dispose();
  customService.dispose();
});
