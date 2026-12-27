import './support/dom-parser-at-load.mjs';
import './support/official-dom-at-load.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { createRequire } from 'node:module';
import path from 'node:path';
import desktop from '../electron/desktop-settings.cjs';

const { desktopPatch, desktopPreferences, createDesktopSettings, defaults } = desktop;
const appDir = path.resolve(import.meta.dirname, '..');

test('keepAwakeOnBattery defaults to false; keepAwakeLidClosed validates boolean patches', () => {
  assert.equal(defaults.keepAwake, true);
  assert.equal(defaults.keepAwakeOnBattery, false);
  assert.equal(defaults.keepAwakeLidClosed, false);
  assert.equal(desktopPreferences({}).keepAwakeOnBattery, false);
  assert.equal(desktopPreferences({}).keepAwakeLidClosed, false);
  assert.deepEqual(desktopPatch({ keepAwakeLidClosed: true }), { keepAwakeLidClosed: true });
  assert.deepEqual(desktopPatch({ keepAwakeLidClosed: false }), { keepAwakeLidClosed: false });
  assert.throws(() => desktopPatch({ keepAwakeLidClosed: 'yes' }), /Invalid desktop setting/);
});

function createFixture(overrides = {}) {
  const config = {
    threadIds: ['t'],
    archivedThreadIds: [],
    keepAwake: true,
    keepAwakeOnBattery: false,
    keepAwakeLidClosed: false,
    completeNotifications: 'off',
    notificationSound: 'none',
    ...overrides,
  };
  let battery = false;
  let thermal = 'nominal';
  let blockerId = 0;
  const blockerStarts = [];
  const blockerStops = [];
  let lidActive = false;
  let lidEnsureCalls = 0;
  const lidEvents = [];
  const notices = [];
  const pm = new EventEmitter();
  pm.isOnBatteryPower = () => battery;
  pm.getCurrentThermalState = () => thermal;

  class Notice extends EventEmitter {
    static isSupported() { return true; }
    constructor(options) { super(); notices.push(options); }
    show() {}
    close() {}
  }

  const service = createDesktopSettings({
    app: { dock: { setBadge() {}, bounce() {} }, getLoginItemSettings: () => ({ openAtLogin: false }) },
    powerMonitor: pm,
    powerSaveBlocker: {
      start: (mode) => { const id = ++blockerId; blockerStarts.push({ id, mode }); return id; },
      stop: (id) => { blockerStops.push(id); },
    },
    Notification: Notice,
    getConfig: () => config,
    getClient: () => null,
    sessionOperations: { assertAvailable() {}, reserveMessage: () => () => {} },
    save() {},
    emit() {},
    getWindow: () => null,
    gitStatus: async () => ({}),
    lidBlocker: {
      isActive: () => lidActive,
      ensure() { if (lidActive) lidEnsureCalls++; },
      start() { lidActive = true; lidEvents.push('start'); },
      stop(opts = {}) { if (!lidActive) return; lidActive = false; lidEvents.push(opts.sync ? 'stop-sync' : 'stop'); },
    },
  });

  const started = (id = 'a', threadId = 't') => ({ method: 'turn/started', params: { threadId, turn: { id } } });
  const completed = (id = 'a', threadId = 't') => ({ method: 'turn/completed', params: { threadId, turn: { id, status: 'completed' } } });

  return {
    service,
    config,
    pm,
    blockerStarts,
    blockerStops,
    lidEvents,
    get lidEnsureCalls() { return lidEnsureCalls; },
    notices,
    started,
    completed,
    setBattery(value) { battery = value; pm.emit('on-battery'); },
    setThermal(state) { thermal = state; pm.emit('thermal-state-change', { state }); },
  };
}

test('plugged in always keeps running sessions awake even when Settings keepAwake is off', () => {
  const f = createFixture({ keepAwake: false, keepAwakeOnBattery: false });
  f.service.start();
  assert.equal(f.service.snapshot().powerActive, false);
  f.service.observe(f.started());
  assert.equal(f.service.snapshot().powerActive, true);
  // Switching to battery releases it because neither battery setting nor per-session awake is enabled.
  f.setBattery(true);
  assert.equal(f.service.snapshot().powerActive, false);
  // Plugging back in re-engages awake immediately.
  f.setBattery(false);
  assert.equal(f.service.snapshot().powerActive, true);
  f.service.observe(f.completed());
  assert.equal(f.service.snapshot().powerActive, false);
  f.service.dispose();
});

test('on battery: off by default, auto-awake for all sessions when enabled in Settings, or per-session override', () => {
  const f = createFixture({ threadIds: ['t', 'u'], keepAwake: true, keepAwakeOnBattery: false });
  f.service.start();
  f.setBattery(true);
  f.service.observe(f.started('a', 't'));
  assert.equal(f.service.snapshot().powerActive, false);

  // User enables Keep awake on battery power in Settings -> automatically keeps any running session awake.
  f.config.keepAwakeOnBattery = true;
  f.service.power();
  assert.equal(f.service.snapshot().powerActive, true);
  f.service.observe(f.completed('a', 't'));
  assert.equal(f.service.snapshot().powerActive, false);
  f.service.observe(f.started('b', 'u'));
  assert.equal(f.service.snapshot().powerActive, true);

  // Turning battery setting back off releases unflagged sessions, while per-session keepAwake still holds its session.
  f.config.keepAwakeOnBattery = false;
  f.service.power();
  assert.equal(f.service.snapshot().powerActive, false);
  f.config.sessionMetadata = { u: { keepAwake: true } };
  f.service.power();
  assert.equal(f.service.snapshot().powerActive, true);
  f.service.observe(f.completed('b', 'u'));
  assert.equal(f.service.snapshot().powerActive, false);
  f.service.dispose();
});

test('lidBlocker is strictly per-session: global keepAwakeLidClosed does not enable it; only opted-in sessions activate it', () => {
  const globalOnly = createFixture({ threadIds: ['t', 'u'], keepAwakeLidClosed: true, keepAwake: true, sessionMetadata: { t: { keepAwake: true } } });
  globalOnly.service.start();
  globalOnly.service.observe(globalOnly.started('a', 't'));
  assert.equal(globalOnly.service.snapshot().powerActive, true);
  assert.equal(globalOnly.service.snapshot().lidActive, false);
  assert.deepEqual(globalOnly.lidEvents, []);
  globalOnly.service.dispose();

  const perSession = createFixture({ threadIds: ['t', 'u'], keepAwake: false, keepAwakeOnBattery: false, sessionMetadata: { t: { keepAwakeLidClosed: true } } });
  perSession.service.start();
  perSession.setBattery(true);
  // Session u did NOT opt in: lid stays off and battery awake stays off.
  perSession.service.observe(perSession.started('u1', 'u'));
  assert.equal(perSession.service.snapshot().powerActive, false);
  assert.equal(perSession.service.snapshot().lidActive, false);
  perSession.service.observe(perSession.completed('u1', 'u'));

  // Session t opted in: both powerActive (even on battery) and lidActive turn on while running, then stop on completion.
  perSession.service.observe(perSession.started('t1', 't'));
  assert.equal(perSession.service.snapshot().powerActive, true);
  assert.equal(perSession.service.snapshot().lidActive, true);
  perSession.service.observe(perSession.completed('t1', 't'));
  assert.equal(perSession.service.snapshot().powerActive, false);
  assert.equal(perSession.service.snapshot().lidActive, false);
  assert.deepEqual(perSession.lidEvents, ['start', 'stop']);
  perSession.service.dispose();
});

test('thermal protection disables closed-lid wake on serious/critical and dispose restores sleep synchronously', () => {
  const f = createFixture({ sessionMetadata: { t: { keepAwakeLidClosed: true } } });
  f.service.start();
  f.service.observe(f.started());
  assert.equal(f.service.snapshot().lidActive, true);

  f.setThermal('serious');
  assert.equal(f.service.snapshot().lidActive, false);
  assert.equal(f.notices.length, 1);
  assert.match(f.notices[0].body, /closed-lid wake has been turned off automatically/);

  f.setThermal('nominal');
  assert.equal(f.service.snapshot().lidActive, true);

  f.service.dispose();
  assert.equal(f.pm.listenerCount('thermal-state-change'), 0);
  assert.equal(f.lidEvents.at(-1), 'stop-sync');
});

test('detached Dynamic Workflow (item.workflowRun) keeps powerActive and lidActive on after parent turn completes', () => {
  const f = createFixture({ keepAwake: true, sessionMetadata: { t: { keepAwakeLidClosed: true } } });
  f.service.start();
  f.service.observe(f.started('turn-1', 't'));
  // Foreground workflow starts during turn-1
  f.service.observe({
    method: 'item/started',
    params: {
      threadId: 't',
      turnId: 'turn-1',
      item: { id: 'wf-call-1', type: 'dynamicToolCall', status: 'inProgress', workflowRun: { id: 'call-wf-1', status: 'running', background: false } },
    },
  });
  // Exact Antigravity settleBackgroundIdle sequence: item/completed -> background:true -> turn/completed
  f.service.observe({
    method: 'item/completed',
    params: {
      threadId: 't',
      turnId: 'turn-1',
      item: { id: 'wf-call-1', type: 'dynamicToolCall', status: 'completed', workflowRun: { id: 'call-wf-1', status: 'running', background: false } },
    },
  });
  f.service.observe({
    method: 'item/completed',
    params: {
      threadId: 't',
      turnId: 'turn-1',
      item: { id: 'wf-call-1', type: 'dynamicToolCall', status: 'completed', workflowRun: { id: 'call-wf-1', status: 'running', background: true } },
    },
  });
  f.service.observe(f.completed('turn-1', 't'));
  // Parent turn ended, but background dynamic workflow is still running: must stay awake with ZERO lid bounce!
  assert.equal(f.service.snapshot().powerActive, true);
  assert.equal(f.service.snapshot().lidActive, true);
  assert.deepEqual(f.lidEvents, ['start']);

  // Once the detached workflow settles, both powerSaveBlocker and lidBlocker release cleanly.
  f.service.observe({
    method: 'item/completed',
    params: {
      threadId: 't',
      turnId: 'turn-1',
      item: { id: 'wf-call-1', type: 'dynamicToolCall', status: 'completed', workflowRun: { id: 'call-wf-1', status: 'completed', background: true } },
    },
  });
  assert.equal(f.service.snapshot().powerActive, false);
  assert.equal(f.service.snapshot().powerMode, null);
  assert.equal(f.service.snapshot().lidActive, false);
  assert.deepEqual(f.lidEvents, ['start', 'stop']);
  f.service.dispose();
});

test('per-session Keep computer awake prevents display sleep across Dynamic Workflows and upgrades/downgrades seamlessly', () => {
  const f = createFixture({ threadIds: ['t', 'u'], keepAwake: true, keepAwakeOnBattery: false, sessionMetadata: {} });
  f.service.start();
  assert.equal(f.service.snapshot().powerMode, null);

  // Global AC auto keep-awake alone stays on prevent-app-suspension (display may still sleep).
  f.service.observe(f.started('turn-u', 'u'));
  assert.equal(f.service.snapshot().powerMode, 'prevent-app-suspension');
  assert.deepEqual(f.blockerStarts.map((b) => b.mode), ['prevent-app-suspension']);

  // Session t starts a detached Dynamic Workflow with per-session Keep computer awake toggled on while running.
  f.service.observe({
    method: 'item/completed',
    params: {
      threadId: 't',
      turnId: 'turn-t',
      item: { id: 'wf-1', type: 'dynamicToolCall', status: 'completed', workflowRun: { id: 'call-wf-1', status: 'running', background: true } },
    },
  });
  assert.equal(f.service.snapshot().powerMode, 'prevent-app-suspension');
  f.config.sessionMetadata = { t: { keepAwake: true } };
  f.service.power();
  assert.equal(f.service.snapshot().powerMode, 'prevent-display-sleep');
  assert.deepEqual(f.blockerStarts.map((b) => b.mode), ['prevent-app-suspension', 'prevent-display-sleep']);
  assert.deepEqual(f.blockerStops, [1], 'previous assertion stopped only after display blocker started');

  // Once the workflow finishes, session u is still running without per-session awake -> downgrade back to prevent-app-suspension.
  f.service.observe({
    method: 'item/completed',
    params: {
      threadId: 't',
      turnId: 'turn-t',
      item: { id: 'wf-1', type: 'dynamicToolCall', status: 'completed', workflowRun: { id: 'call-wf-1', status: 'completed', background: true } },
    },
  });
  assert.equal(f.service.snapshot().powerMode, 'prevent-app-suspension');
  assert.deepEqual(f.blockerStarts.map((b) => b.mode), ['prevent-app-suspension', 'prevent-display-sleep', 'prevent-app-suspension']);
  assert.deepEqual(f.blockerStops, [1, 2]);

  // Enabling lid-closed awake invokes ensure() on subsequent power() evaluations while active.
  f.config.sessionMetadata = { u: { keepAwakeLidClosed: true } };
  f.service.power();
  assert.equal(f.service.snapshot().powerMode, 'prevent-display-sleep');
  assert.equal(f.service.snapshot().lidActive, true);
  f.service.power();
  assert.equal(f.lidEnsureCalls, 1);

  f.service.observe(f.completed('turn-u', 'u'));
  assert.equal(f.service.snapshot().powerActive, false);
  assert.equal(f.service.snapshot().powerMode, null);
  f.service.dispose();
});

test('per-session Keep awake when lid is closed stays active for Dynamic Workflows and child Subagents (even when app-wide keepAwake is off)', () => {
  const f = createFixture({ keepAwake: false, sessionMetadata: { t: { keepAwakeLidClosed: true } } });
  f.service.start();

  // 1. Background dynamic workflow under session t
  f.service.observe({
    method: 'item/completed',
    params: {
      threadId: 't',
      item: { id: 'wf-1', type: 'dynamicToolCall', status: 'completed', workflowRun: { id: 'wf-1', status: 'running', background: true } },
    },
  });
  assert.equal(f.service.snapshot().powerActive, true);
  assert.equal(f.service.snapshot().lidActive, true);
  f.service.observe({
    method: 'item/completed',
    params: {
      threadId: 't',
      item: { id: 'wf-1', type: 'dynamicToolCall', status: 'completed', workflowRun: { id: 'wf-1', status: 'stopped', background: true } },
    },
  });
  assert.equal(f.service.snapshot().lidActive, false);

  // 2. Child subagent spawned under session t (via thread/started + child turn/started, and via collabAgentToolCall)
  f.service.observe({
    method: 'thread/started',
    params: { thread: { id: 'child-1', parentThreadId: 't', status: { type: 'idle' } } },
  });
  f.service.observe(f.started('child-turn', 'child-1'));
  assert.equal(f.service.snapshot().powerActive, true);
  assert.equal(f.service.snapshot().lidActive, true);
  f.service.observe(f.completed('child-turn', 'child-1'));
  assert.equal(f.service.snapshot().lidActive, false);

  // 3. Subagent active solely via collabAgentToolCall / thread/status/changed (no child turn/started)
  f.service.observe({
    method: 'item/completed',
    params: {
      threadId: 't',
      item: { id: 'spawn-1', type: 'collabAgentToolCall', senderThreadId: 't', agentsStates: { 'child-2': { status: 'running' } } },
    },
  });
  assert.equal(f.service.snapshot().powerActive, true);
  assert.equal(f.service.snapshot().lidActive, true);
  f.service.observe({
    method: 'item/completed',
    params: {
      threadId: 't',
      item: { id: 'spawn-1', type: 'collabAgentToolCall', senderThreadId: 't', agentsStates: { 'child-2': { status: 'completed' } } },
    },
  });
  assert.equal(f.service.snapshot().lidActive, false);

  // 4. Disconnect releases non-surviving model workflows and subagents so pmset disablesleep never leaks
  f.service.observe({
    method: 'thread/status/changed',
    params: { threadId: 'child-1', status: { type: 'active' } },
  });
  assert.equal(f.service.snapshot().lidActive, true);
  f.service.observe({ kind: 'connection', connected: false });
  assert.equal(f.service.snapshot().powerActive, false);
  assert.equal(f.service.snapshot().lidActive, false);
  f.service.dispose();
});

test('per-session menus render Keep awake when lid is closed (default off); SourceSettings omits global toggle', async () => {
  createRequire(path.join(appDir, 'package.json'))('react-dom').createPortal = children => children;
  globalThis.innerWidth = 1200;

  const React = (await import('react')).default;
  const { renderToStaticMarkup: render } = await import('react-dom/server');
  const { createServer } = await import('vite');
  const react = (await import('@vitejs/plugin-react')).default;
  const server = await createServer({
    configFile: false,
    root: appDir,
    plugins: [react()],
    server: { middlewareMode: true, hmr: false, watch: null },
    appType: 'custom',
    logLevel: 'error',
  });
  try {
    const { SourceSettings } = await server.ssrLoadModule('/src/source-settings.jsx');
    const settingsHtml = render(React.createElement(SourceSettings, {
      open: true,
      config: { threadIds: [] },
      model: 'm',
      effort: 'medium',
      permission: 'ask',
      boot: { connected: true, models: [], coworkEnabled: true },
      busy: false,
      initialSection: 'code',
      desktopCall: async () => ({}),
      onSave: async () => ({}),
      onClose() {},
    }));
    assert.equal(settingsHtml.includes('data-setting-id="keepAwakeLidClosed"'), false);

    const { SourceSidebarSessionMenu, SessionKeepAwakeGroup, SessionKeepAwakeLidClosedItem } = await server.ssrLoadModule('/src/source-sidebar.jsx');
    const thread = { id: 's1', preview: 'Work', cwd: '/tmp' };
    const rowAwakeOff = render(React.createElement(SourceSidebarSessionMenu, {
      session: thread, metadata: {}, onAction() {}, onClose() {}, onRename() {},
    }));
    const rowAwakeOn = render(React.createElement(SourceSidebarSessionMenu, {
      session: thread, metadata: { keepAwake: true }, onAction() {}, onClose() {}, onRename() {},
    }));
    const viewGroupHtml = render(React.createElement(SessionKeepAwakeGroup, {
      session: thread, metadata: { keepAwake: true }, showIcons: true, showGroupLabel: true, onAction() {},
    }));
    const rowOn = render(React.createElement(SessionKeepAwakeLidClosedItem, {
      session: thread, metadata: { keepAwake: true, keepAwakeLidClosed: true }, onAction() {},
    }));
    if (process.platform === 'darwin') {
      assert.equal(rowAwakeOff.includes('data-keep-awake-lid-closed'), false);
      assert.equal(rowAwakeOff.includes('Only for this session'), false);
      assert.equal(rowAwakeOff.includes('data-cds-icon-row'), false);
      assert.match(rowAwakeOn, /<div aria-checked="false" data-keep-awake-lid-closed="" role="menuitemcheckbox"/);
      assert.ok(rowAwakeOn.includes('Stay awake with lid closed'));
      assert.equal(rowAwakeOn.includes('Only for this session'), false);
      assert.equal(rowAwakeOn.includes('data-cds-icon-row'), false);
      assert.match(viewGroupHtml, /class="smenu-group-label smenu-keep-awake-label"/);
      assert.match(viewGroupHtml, /data-cds-icon-row=""/);
      assert.match(rowOn, /<div aria-checked="true" data-keep-awake-lid-closed="" role="menuitemcheckbox"/);
    }

    const fs = await import('node:fs');
    const coworkMenu = fs.readFileSync(path.join(appDir, 'src/source-titlebar-cowork-menu.jsx'), 'utf8');
    assert.match(coworkMenu, /data-keep-awake-lid-closed=""/);
    assert.match(coworkMenu, /Stay awake with lid closed/);
    const mainJsx = fs.readFileSync(path.join(appDir, 'src/main.jsx'), 'utf8');
    assert.match(mainJsx, /case "keep-awake": \{\n\s+const enabled = payload\?\.value === true;\n\s+return updateSessionMetadata\(target\.id, enabled \? \{ keepAwake: true \} : \{ keepAwake: false, keepAwakeLidClosed: false \}\);/);
    assert.match(mainJsx, /case "keep-awake-lid-closed":/);
    assert.match(mainJsx, /<SessionKeepAwakeGroup session=\{menu\.data\} metadata=\{sessionMetadata\[menu\.data\.id\]\} showIcons showGroupLabel/);
    assert.match(mainJsx, /keepAwakeLidClosed: sessionArchived\(target\) \? null :/);
    const mainCjs = fs.readFileSync(path.join(appDir, 'electron/main.cjs'), 'utf8');
    assert.match(mainCjs, /if \(p\.patch\?\.keepAwakeLidClosed === true && process\.platform === "darwin"\)/);
    assert.match(mainCjs, /for \(const key of \["pinned", "keepAwake", "keepAwakeLidClosed"\]\)/);
    assert.match(mainCjs, /if \("keepAwake" in patch \|\| "keepAwakeLidClosed" in patch\) desktopSettings\?\.power\(\);/);
  } finally {
    await server.close();
  }
});
