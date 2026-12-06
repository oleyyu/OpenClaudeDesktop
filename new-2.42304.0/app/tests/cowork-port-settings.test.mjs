import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import { createRequire } from 'node:module';
import { setImmediate } from 'node:timers/promises';
import { KEEP_AWAKE_KEY, createKeepAwakeStore, keepAwakeEnabled } from '../src/keep-awake-model.mjs';
import { COWORK_GROUP_OPTIONS, COWORK_VIEW_KEY, coworkListPreferences, coworkUnreadGroups, coworkView, createCoworkViewStore } from '../src/hub-sidebar-model.mjs';
import { CoworkSessions, taskAllows } from '../electron/cowork-runtime/session-service.mjs';
import { approvalCardModel } from '../src/approval-card-model.mjs';
import zhCN from '../electron/i18n/zh-CN/index.mjs';

const require = createRequire(import.meta.url);
const { desktopPatch, createDesktopSettings } = require('../electron/desktop-settings.cjs');

// Cowork port (0.3 -> 0.2): the Scheduled page's Keep awake (keepAwakeEnabled), the Cowork sidebar's Group and sort,
// and the Cowork runtime's "Allow for this task".

test('keepAwakeEnabled: off by default, read from main, saved through settings and rolled back when the save fails', async () => {
  assert.equal(keepAwakeEnabled({}), false);
  assert.equal(keepAwakeEnabled({ [KEEP_AWAKE_KEY]: true }), true);
  let fail = false, handler;
  const calls = [];
  const desktop = { call: async (action, params) => { calls.push([action, params]); if (action === 'keep-awake-read') return { keepAwakeEnabled: true }; if (fail) throw new Error('no'); return {}; },
    onEvent: fn => { handler = fn; return () => {}; } };
  const store = createKeepAwakeStore({ desktop: () => desktop });
  const seen = [];
  store.subscribe(() => seen.push(store.getState().enabled));
  await setImmediate(); await setImmediate();
  assert.deepEqual(store.getState(), { enabled: true, hasKey: true, loadAttempted: true });
  store.set(false);
  await setImmediate();
  assert.deepEqual(calls.at(-1), ['settings', { keepAwakeEnabled: false }]);
  fail = true; store.set(true); await setImmediate(); await setImmediate();
  assert.equal(store.getState().enabled, false, 'a failed save rolls back');
  handler({ kind: 'config-updated', config: { keepAwakeEnabled: true } });
  assert.equal(store.getState().enabled, true, 'another window\'s change arrives with config-updated');
});

test('desktop settings: keepAwakeEnabled is a boolean preference that holds the computer awake while on', () => {
  assert.deepEqual(desktopPatch({ keepAwakeEnabled: true }), { keepAwakeEnabled: true });
  assert.throws(() => desktopPatch({ keepAwakeEnabled: 'yes' }), /Invalid desktop setting/);
  const config = { threadIds: [], archivedThreadIds: [], keepAwake: true, keepAwakeEnabled: false };
  const calls = [];
  const service = createDesktopSettings({ app: { dock: { setBadge() {}, bounce() {} } }, powerMonitor: Object.assign(new EventEmitter(), { isOnBatteryPower: () => true }),
    powerSaveBlocker: { start: kind => { calls.push(['start', kind]); return 7; }, stop: id => calls.push(['stop', id]) }, Notification: Object.assign(class { on() {} show() {} close() {} }, { isSupported: () => true }),
    getConfig: () => config, getClient: () => null, sessionOperations: {}, save() {}, emit() {}, getWindow: () => null });
  service.start();
  assert.deepEqual(calls, [], 'off: nothing holds the computer awake');
  config.keepAwakeEnabled = true; config.keepAwakeOnBattery = false; service.power();
  assert.deepEqual(calls, [['start', 'prevent-app-suspension']], 'on, even on battery with nothing running');
  config.keepAwakeEnabled = false; service.power();
  assert.deepEqual(calls.at(-1), ['stop', 7]);
  service.dispose();
});

test('Cowork sidebar view: Date by default, its own Group by / Sort by, Unread split after Pinned', () => {
  assert.deepEqual(COWORK_GROUP_OPTIONS.map(([value]) => value), ['date', 'unread', 'state', 'custom', 'none']);
  assert.deepEqual(coworkView(null), { groupBy: 'date', sortBy: 'recency', showEmptyGroups: false });
  assert.deepEqual(coworkView({ groupBy: 'project', sortBy: 'nope' }), { groupBy: 'date', sortBy: 'recency', showEmptyGroups: false });
  const prefs = coworkListPreferences({ status: 'active', groupBy: 'project', stateActivityDays: 7 }, { groupBy: 'unread', sortBy: 'alpha' });
  assert.deepEqual([prefs.groupBy, prefs.sortBy, prefs.stateActivityDays, prefs.status], ['none', 'alpha', 0, 'active']);
  const groups = [{ key: 'pinned', kind: 'pinned', sessions: [{ id: 'p' }] }, { key: 'sessions', kind: 'none', sessions: [{ id: 'a' }, { id: 'b' }, { id: 'c' }] }];
  const unread = new Set(['b']);
  assert.deepEqual(coworkUnreadGroups(groups, session => ({ unread: unread.has(session.id), explicitUnread: unread.has(session.id) }))
    .map(group => [group.key, group.sessions.map(session => session.id)]), [['pinned', ['p']], ['unread-unread', ['b']], ['unread-read', ['a', 'c']]]);
  const memory = new Map();
  const storage = { getItem: key => memory.get(key) ?? null, setItem: (key, value) => memory.set(key, value) };
  const store = createCoworkViewStore({ storage: () => storage });
  let notified = 0; store.subscribe(() => notified++);
  store.set({ groupBy: 'state' }); store.set({ groupBy: 'state' });
  assert.equal(notified, 1);
  assert.equal(JSON.parse(memory.get(COWORK_VIEW_KEY)).groupBy, 'state');
  assert.equal(createCoworkViewStore({ storage: () => storage }).getState().groupBy, 'state');
  assert.equal(createCoworkViewStore({ storage: () => { throw new Error('blocked'); } }).getState().groupBy, 'date');
});

test('Cowork runtime: "Allow for this task" allows the tool for the rest of the task, and the card words it so', async t => {
  const dataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'cowork-port-'));
  t.after(() => fs.rm(dataDir, { recursive: true, force: true }));
  const host = new EventEmitter(), calls = [], approvals = [];
  host.request = async (method, params) => { calls.push({ method, params }); return {}; };
  host.stop = async () => {};
  const service = new CoworkSessions({ dataDir, host, provider: async model => ({ model: model || 'test', env: {} }), approveFolder: async cwd => cwd,
    approval: async (method, params) => { approvals.push(params); return { decision: 'acceptForSession' }; }, emit() {} });
  const { thread } = await service.request('thread/start', { cwd: dataDir, model: 'test' });
  await service.request('turn/start', { threadId: thread.id, input: [{ type: 'text', text: 'Work' }] }); await setImmediate();
  const ask = (id, tool) => host.emit('event', { event: 'approval', sessionId: thread.id, id: `${thread.id}:${id}`, request: { tool_name: tool, tool_use_id: id, input: { a: 1 } } });
  ask('p1', 'Write'); await setImmediate(); await setImmediate();
  assert.deepEqual(approvals[0].availableDecisions, ['accept', 'acceptForSession', 'decline']);
  assert.equal(approvals[0].codeDesktop.coworkTask, true);
  assert.equal(calls.at(-1).params.response.behavior, 'allow');
  assert.equal(taskAllows(service.rows.get(thread.id), 'Write'), true);
  ask('p2', 'Write'); await setImmediate(); await setImmediate();
  assert.equal(approvals.length, 1, 'the second Write is not asked again');
  assert.equal(calls.at(-1).params.response.behavior, 'allow');
  assert.ok(JSON.parse(await fs.readFile(service.file(thread.id), 'utf8')).allowedTools.includes('Write'), 'the grant is kept with the task');
  ask('p3', 'Bash'); await setImmediate(); await setImmediate();
  assert.equal(approvals.length, 2, 'another tool still asks');
  await service.stop();
  const card = approvalCardModel({ method: 'item/commandExecution/requestApproval', params: approvals[0] }, null);
  assert.deepEqual(card.allows.map(allow => allow.label), ['Allow for this task', 'Allow once']);
  assert.equal(zhCN['Allow for this task'], '在此任务中允许');
});

test('the new Cowork copy has Simplified Chinese', () => {
  for (const key of ['Keep awake', 'Upcoming', 'Run - {time}', 'This task has ended', 'Unarchive task', 'Sites read', 'Searches', 'Default folder',
    'Track tools and referenced files used in this task.', 'When enabled, OpenClaude Desktop will prevent your computer from going to sleep.'])
    assert.ok(zhCN[key], key);
  // The Unread grouping's "Read" bucket is not "Read" the file action (已读取).
  assert.equal(zhCN['Read (sidebar group)'], '已读');
});
