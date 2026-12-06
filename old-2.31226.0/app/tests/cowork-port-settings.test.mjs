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
import { CoworkSessions } from '../electron/cowork-runtime/session-service.mjs';
import { listedApprovals, ruleKey, scheduledRules, scheduledRunAllows, suggestionRules, taskAllows, withApprovals, withoutApproval } from '../electron/cowork-runtime/scheduled-allows.mjs';
import { createLocalRoutines } from '../electron/local-routines.mjs';
import { approvalCardModel } from '../src/approval-card-model.mjs';
import zhCN from '../electron/i18n/zh-CN/index.mjs';

const require = createRequire(import.meta.url);
const { desktopPatch, createDesktopSettings } = require('../electron/desktop-settings.cjs');

// Cowork port (0.3 -> 0.1): the Scheduled page's Keep awake (keepAwakeEnabled), the Cowork sidebar's Group and sort,
// and the Cowork runtime's "Allow for this task" / "Allow for all scheduled runs".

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
  for (const key of ['Keep awake', 'Allow for all scheduled runs', 'Computer use', 'Open scheduled task', 'Unread completed run', 'Upcoming', 'Run - {time}', 'This task has ended', 'Unarchive task', 'Sites read', 'Searches', 'Default folder',
    'Track tools and referenced files used in this task.', 'When enabled, OpenClaude Desktop will prevent your computer from going to sleep.'])
    assert.ok(zhCN[key], key);
  // The Unread grouping's "Read" bucket is not "Read" the file action (已读取).
  assert.equal(zhCN['Read (sidebar group)'], '已读');
});

test('scheduled-allows: suggestion rules, a bare tool rule otherwise, covered checks and removal by the official key', () => {
  const suggestions = [{ type: 'addRules', behavior: 'allow', destination: 'localSettings', rules: [{ toolName: 'Bash', ruleContent: 'npm test:*' }] },
    { type: 'addRules', behavior: 'deny', rules: [{ toolName: 'Bash', ruleContent: 'rm:*' }] }, { type: 'setMode', mode: 'acceptEdits' }];
  assert.deepEqual(suggestionRules(suggestions), [{ toolName: 'Bash', ruleContent: 'npm test:*', source: 'suggestion' }]);
  assert.deepEqual(scheduledRules({ tool_name: 'Bash', permission_suggestions: suggestions }), [{ toolName: 'Bash', ruleContent: 'npm test:*', source: 'suggestion' }]);
  assert.deepEqual(scheduledRules({ tool_name: 'Write' }), [{ toolName: 'Write', source: 'tool' }]);
  assert.deepEqual(scheduledRules({ tool_name: 'AskUserQuestion' }), [], 'a question is never remembered');
  const task = { approvedPermissions: withApprovals([], [...scheduledRules({ tool_name: 'Write' }), ...scheduledRules({ tool_name: 'Bash', permission_suggestions: suggestions }),
    { toolName: 'Edit', source: 'tool', ruleContent: 'x' }, { toolName: 'Bad\0', source: 'tool' }, { toolName: 'Write', source: 'tool' }]) };
  assert.equal(task.approvedPermissions.length, 2, 'invalid and duplicate rules are dropped');
  assert.equal(scheduledRunAllows(task, { tool_name: 'Write' }), true);
  assert.equal(scheduledRunAllows(task, { tool_name: 'Bash', permission_suggestions: suggestions }), true);
  assert.equal(scheduledRunAllows(task, { tool_name: 'Bash', permission_suggestions: [{ type: 'addRules', behavior: 'allow', rules: [{ toolName: 'Bash', ruleContent: 'curl:*' }] }] }), false);
  assert.equal(scheduledRunAllows(task, { tool_name: 'Bash' }), false, 'a command rule never widens to the bare tool');
  assert.deepEqual(listedApprovals(task), [{ toolName: 'Write' }, { toolName: 'Bash', ruleContent: 'npm test:*' }]);
  assert.deepEqual(withoutApproval(task.approvedPermissions, ruleKey({ toolName: 'Write' })).map(rule => rule.toolName), ['Bash']);
  assert.equal(taskAllows({ allowedTools: ['Write'] }, 'Write'), true);
});

test('local routines: the task of a running run, approvals kept on the task and removed from the page', async t => {
  const dataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'cowork-routines-'));
  t.after(() => fs.rm(dataDir, { recursive: true, force: true }));
  let rows = [{ id: 'task', name: 'Digest', prompt: 'x', cwd: dataDir, cron: null, fireAt: null, enabled: false, nextRunAt: null, options: {}, runs: [
    { id: 'r1', threadId: 'thr-live', status: 'running', trigger: 'scheduled', startedAt: 1 }, { id: 'r0', threadId: 'thr-old', status: 'completed', trigger: 'manual', startedAt: 0 }] }];
  const routines = createLocalRoutines({ getState: () => rows, commit: next => { rows = next; }, launch: async () => ({}), dataDir, approveFolder: value => value, captureOptions: async () => ({}) });
  assert.equal(routines.taskOfSession('thr-live')?.id, 'task');
  assert.equal(routines.taskOfSession('thr-old'), null, 'a finished run\'s session is not a scheduled run any more');
  assert.deepEqual(routines.rememberApproval('task', [{ toolName: 'Write', source: 'tool' }]), [{ toolName: 'Write' }]);
  assert.equal(routines.rememberApproval('gone', [{ toolName: 'Write', source: 'tool' }]), null);
  const after = await routines.request({ action: 'remove-approval', id: 'task', key: ruleKey({ toolName: 'Write' }) });
  assert.deepEqual(after.approvedPermissions, []);
  await assert.rejects(routines.request({ action: 'remove-approval', id: 'task' }), /Choose an approval/);
  routines.dispose();
});

test('Cowork runtime: a scheduled run offers "Allow for all scheduled runs", keeps it on the task, and later runs skip the card', async t => {
  const dataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'cowork-scheduled-'));
  t.after(() => fs.rm(dataDir, { recursive: true, force: true }));
  const host = new EventEmitter(), calls = [], approvals = [];
  host.request = async (method, params) => { calls.push({ method, params }); return {}; };
  host.stop = async () => {};
  const task = { id: 'task', approvedPermissions: [] };
  const remembered = [];
  const service = new CoworkSessions({ dataDir, host, provider: async model => ({ model: model || 'test', env: {} }), approveFolder: async cwd => cwd,
    approval: async (method, params) => { approvals.push(params); return { decision: 'acceptForSession' }; }, emit() {},
    scheduledRuns: { taskOf: () => task, remember: (id, rules) => { remembered.push([id, rules]); task.approvedPermissions = withApprovals(task.approvedPermissions, rules); } } });
  const { thread } = await service.request('thread/start', { cwd: dataDir, model: 'test' });
  await service.request('turn/start', { threadId: thread.id, input: [{ type: 'text', text: 'Work' }] }); await setImmediate();
  const ask = (id, tool) => host.emit('event', { event: 'approval', sessionId: thread.id, id: `${thread.id}:${id}`, request: { tool_name: tool, tool_use_id: id, input: {} } });
  ask('p1', 'Write'); await setImmediate(); await setImmediate();
  assert.deepEqual(approvals[0].codeDesktop, { coworkTask: true, scheduledRun: true });
  assert.deepEqual(remembered, [['task', [{ toolName: 'Write', source: 'tool' }]]]);
  assert.equal(service.rows.get(thread.id).allowedTools, undefined, 'the grant is the task\'s, not this run\'s');
  ask('p2', 'Write'); await setImmediate(); await setImmediate();
  assert.equal(approvals.length, 1, 'the task\'s rule answers the next ask');
  assert.equal(calls.at(-1).params.response.behavior, 'allow');
  await service.stop();
  const card = approvalCardModel({ method: 'item/commandExecution/requestApproval', params: approvals[0] }, null);
  assert.deepEqual(card.allows.map(allow => allow.label), ['Allow for all scheduled runs', 'Allow once']);
  assert.equal(zhCN['Allow for all scheduled runs'], '对所有定时运行都允许');
});

test('wiring: keep-awake-read, scheduled runs into the Cowork engine, global instructions on a new Cowork task', async () => {
  const main = await fs.readFile(new URL('../electron/main.cjs', import.meta.url), 'utf8');
  assert.match(main, /case "keep-awake-read": return \{ keepAwakeEnabled: config\?\.keepAwakeEnabled === true \};/);
  assert.match(main, /scheduledRuns: \{ taskOf: id => localRoutines\?\.taskOfSession\(id\) \?\? null, remember: \(taskId, rules\) => localRoutines\?\.rememberApproval\(taskId, rules\) \}/);
  assert.match(main, /instructionsService\.textFor\?\.\(params\)/);
});
