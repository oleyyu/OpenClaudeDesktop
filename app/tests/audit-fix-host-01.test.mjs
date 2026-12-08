// Audit 2026-12-08 backport to v0.1 (Electron host and renderer):
// covers P1-4, P1-6, P1-7, P2-11, P2-14, P2-19, P2-24, P2-27.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import { spawn } from 'node:child_process';
import { EventEmitter } from 'node:events';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { reduce, emptyState } from '../src/state.js';
import { backgroundTasks, taskSections } from '../src/background-tasks-model.mjs';
import zhSettings from '../electron/i18n/zh-CN/settings.mjs';

const require = createRequire(import.meta.url);
const { createDesktopSettings } = require('../electron/desktop-settings.cjs');
const { ApprovalLedger } = require('../electron/approval-transport.cjs');
const { createAgentToolsHost } = require('../electron/agent-tools-host.cjs');
const SERVER = fileURLToPath(new URL('../electron/agent-tools-server.mjs', import.meta.url));
const source = (file) => fs.readFileSync(new URL(file, import.meta.url), 'utf8');

// ---- P1-6 ----------------------------------------------------------------------------------------------------------
function sweepFixture(client, threadMetadata) {
  const calls = [];
  const config = { archiveInactiveDays: 1, threadIds: Object.keys(threadMetadata), archivedThreadIds: [], threadMetadata };
  const old = Date.now() / 1000 - 5 * 86400;
  Object.assign(client, { request: async (method, params) => {
    calls.push([method, params?.threadId ?? null]);
    if (method === 'thread/read') return { thread: { id: params.threadId, status: { type: 'idle' }, updatedAt: old } };
    if (method === 'thread/backgroundTerminals/list') return { data: [], nextCursor: null };
    if (method === 'thread/list') return { data: [], nextCursor: null };
    return {};
  } });
  const pm = Object.assign(new EventEmitter(), { isOnBatteryPower: () => false });
  const service = createDesktopSettings({
    app: { getLoginItemSettings: () => ({ openAtLogin: false }), setLoginItemSettings() {}, dock: { setBadge() {}, bounce() {} } },
    powerMonitor: pm, powerSaveBlocker: { start: () => 1, stop() {} }, Notification: class { static isSupported() { return false; } },
    getConfig: () => config, getClient: () => client, sessionOperations: { assertAvailable() {}, reserveMessage: () => () => {} },
    save() {}, emit() {}, getWindow: () => null, gitStatus: async () => ({ isRepo: false }),
  });
  return { service, config, calls };
}
const META = {
  ses_mine: { cliVersion: 'opencode 1.2.3', modelProvider: 'opencode' },
  'uuid-dsh': { cliVersion: 'dsh 0.2', modelProvider: 'glm-cn' },
  'uuid-codex': { cliVersion: '0.166.0', modelProvider: 'openai' },
  'uuid-unknown': {},
};

test('P1-6: the inactivity sweep asks the running core only about its own and unattributed sessions', async () => {
  const f = sweepFixture({ serverInfo: { engine: 'opencode' } }, META);
  await f.service.sweep();
  const read = f.calls.filter(([method]) => method === 'thread/read').map(([, id]) => id);
  assert.deepEqual(read, ['ses_mine', 'uuid-unknown'], 'another core\'s sessions are never read');
  assert.deepEqual(f.config.threadIds.sort(), ['uuid-codex', 'uuid-dsh'], 'its own old sessions are archived, the others untouched');
  f.service.dispose();
  // The spawned core's id stands in before initialize answers; a client that says nothing sweeps as before.
  const spawned = sweepFixture({ spawnedCore: 'codex' }, META);
  await spawned.service.sweep();
  assert.deepEqual(spawned.calls.filter(([method]) => method === 'thread/read').map(([, id]) => id), ['uuid-codex', 'uuid-unknown']);
  spawned.service.dispose();
  const unknown = sweepFixture({}, META);
  await unknown.service.sweep();
  assert.equal(unknown.calls.filter(([method]) => method === 'thread/read').length, 4);
  unknown.service.dispose();
});

// ---- P1-4 ----------------------------------------------------------------------------------------------------------
const TOOL_ITEM = 'msg_a1:tool:call_0';
const shellStart = { event: { method: 'item/started', params: { threadId: 's', turnId: 't1', startedAtMs: 1000,
  item: { id: TOOL_ITEM, type: 'commandExecution', command: 'npm run dev', status: 'inProgress', aggregatedOutput: null } } } };
const shellDone = (completedAtMs) => ({ event: { method: 'item/completed', params: { threadId: 's', turnId: 't1', completedAtMs,
  item: { id: TOOL_ITEM, type: 'commandExecution', command: 'npm run dev', status: 'completed', processId: 'shl_1', aggregatedOutput: 'started', exitCode: null, durationMs: 1000 } } } });
const listed = (itemId) => ({ itemId, processId: 'shl_1', command: 'npm run dev', cwd: '/w' });
const snapshot = (terminals, at) => ({ type: 'backgroundSnapshot', id: 's', connectionId: 'c1', at, snapshot: { children: [], terminals, errors: [] } });
const s7 = () => reduce(reduce({ ...emptyState, approvalConnectionId: 'c1', connected: true }, shellStart), shellDone(2000));

for (const [name, itemId] of [['mismatched itemId (shell id)', 'shl_1'], ['matching itemId (tool item id)', TOOL_ITEM]]) {
  test(`P1-4: a background shell is one task, Running while its process is listed — ${name}`, () => {
    let state = reduce(s7(), snapshot([listed(itemId)], 3000));
    let tasks = backgroundTasks(state, 's', { connected: true });
    assert.deepEqual(tasks.map((task) => [task.id, task.status, task.processId]), [[`bash:${TOOL_ITEM}`, 'running', 'shl_1']]);
    assert.equal(tasks[0].completedAt, null, 'the call\'s own end is not the process\'s');
    assert.equal(tasks[0].durationMs, undefined);
    assert.equal(tasks[0].startedAt, 1000);
    assert.deepEqual([taskSections(tasks).running.length, taskSections(tasks).finished.length], [1, 0]);
    // The process ends: the next full answer no longer lists it. Still one task, now Finished.
    state = reduce(state, snapshot([], 9000));
    tasks = backgroundTasks(state, 's', { connected: true });
    assert.deepEqual(tasks.map((task) => [task.id, task.status]), [[`bash:${TOOL_ITEM}`, 'completed']]);
    assert.deepEqual([taskSections(tasks).running.length, taskSections(tasks).finished.length], [0, 1]);
  });
}

test('P1-4: a list answered before the command row ended or a row with exitCode does not stay Running', () => {
  let state = reduce({ ...emptyState, approvalConnectionId: 'c1', connected: true }, { event: { method: 'item/started', params: { threadId: 's', turnId: 't1', startedAtMs: 1000,
    item: { id: 'cmd', type: 'commandExecution', command: 'sleep 3', status: 'inProgress', processId: '42' } } } });
  state = reduce(state, snapshot([{ itemId: 'cmd', processId: '42', command: 'sleep 3' }], 1500));
  const exitedNoCode = reduce(state, { event: { method: 'item/completed', params: { threadId: 's', turnId: 't1', completedAtMs: 4000,
    item: { id: 'cmd', type: 'commandExecution', command: 'sleep 3', status: 'completed', processId: '42', exitCode: null } } } });
  assert.equal(backgroundTasks(exitedNoCode, 's')[0].status, 'completed', 'a stale list polled before completedAtMs does not hold it Running');
  const exitedWithCode = reduce(state, { event: { method: 'item/completed', params: { threadId: 's', turnId: 't1', completedAtMs: 4000,
    item: { id: 'cmd', type: 'commandExecution', command: 'sleep 3', status: 'completed', processId: '42', exitCode: 0 } } } });
  const polledAfter = reduce(exitedWithCode, snapshot([{ itemId: 'cmd', processId: '42', command: 'sleep 3' }], 5000));
  assert.equal(backgroundTasks(polledAfter, 's')[0].status, 'completed', 'a command with an exitCode wins over a lagging list');
});

// ---- P1-7 ----------------------------------------------------------------------------------------------------------
test('P1-7: a running item announced again under its id keeps its streamed output when the re-announcement carries none', () => {
  const started = (item, startedAtMs) => ({ event: { method: 'item/started', params: { threadId: 's', turnId: 't1', ...(startedAtMs ? { startedAtMs } : {}), item } } });
  let state = reduce({ ...emptyState, active: { s: 't1' } }, started({ id: 'u', type: 'userMessage', content: [] }));
  state = reduce(state, started({ id: 'task', type: 'collabAgentToolCall', tool: 'spawnAgent', status: 'inProgress', prompt: null, receiverThreadIds: [], agentsStates: {} }, 5000));
  state = reduce(state, started({ id: 'after', type: 'agentMessage', text: '' }));
  for (const startedAtMs of [5000, undefined]) {
    const again = reduce(state, started({ id: 'task', type: 'collabAgentToolCall', tool: 'spawnAgent', status: 'inProgress', prompt: 'Look into it', description: 'Research',
      receiverThreadIds: ['ses_child'], agentsStates: { ses_child: { status: 'running' } } }, startedAtMs));
    assert.deepEqual(again.items.s.map((item) => item.id), ['u', 'task', 'after'], 'same row, same place');
    const row = again.items.s[1];
    assert.equal(row.prompt, 'Look into it');
    assert.deepEqual(row.receiverThreadIds, ['ses_child']);
    assert.equal(row.startedAtMs, 5000);
    assert.equal(row.turnId, 't1');
  }
  state = reduce(state, started({ id: 'sh', type: 'commandExecution', command: '', status: 'inProgress', aggregatedOutput: null }, 6000));
  state = reduce(state, { event: { method: 'item/commandExecution/outputDelta', params: { threadId: 's', turnId: 't1', itemId: 'sh', delta: 'line 1\n' } } });
  const kept = reduce(state, started({ id: 'sh', type: 'commandExecution', command: 'npm test', description: 'Run tests', status: 'inProgress', aggregatedOutput: null }, 6000));
  assert.equal(kept.items.s.at(-1).command, 'npm test');
  assert.equal(kept.items.s.at(-1).aggregatedOutput, 'line 1\n');
  const replaced = reduce(state, started({ id: 'sh', type: 'commandExecution', command: 'npm test', status: 'inProgress', aggregatedOutput: 'line 1\nline 2\n' }, 6000));
  assert.equal(replaced.items.s.at(-1).aggregatedOutput, 'line 1\nline 2\n');
});

// ---- P2-11 ---------------------------------------------------------------------------------------------------------
test('P2-11: turn/completed settles inProgress / in_progress plan steps to pending, without touching a newer turn', () => {
  let state = reduce(emptyState, { event: { method: 'turn/started', params: { threadId: 's', turn: { id: 't1' } } } });
  state = reduce(state, { event: { method: 'turn/plan/updated', params: { threadId: 's', plan: [
    { step: 'one', status: 'completed' },
    { step: 'two', status: 'inProgress' },
    { step: 'three', status: 'in_progress' },
    { step: 'four', status: 'pending' },
  ] } } });
  const done = reduce(state, { event: { method: 'turn/completed', params: { threadId: 's', turn: { id: 't1', status: 'completed' } } } });
  assert.deepEqual(done.plans.s.map((s) => `${s.status}:${s.step}`), ['completed:one', 'pending:two', 'pending:three', 'pending:four']);
  // Already settled: completing another turn keeps the same plan reference.
  const stable = reduce(done, { event: { method: 'turn/completed', params: { threadId: 's', turn: { id: 't1', status: 'completed' } } } });
  assert.equal(stable.plans.s, done.plans.s);
  // A late completion for an older turn does not clear a newer active turn's inProgress step.
  let newer = reduce(done, { event: { method: 'turn/started', params: { threadId: 's', turn: { id: 't2' } } } });
  newer = reduce(newer, { event: { method: 'turn/plan/updated', params: { threadId: 's', plan: [{ step: 'active', status: 'inProgress' }] } } });
  const stale = reduce(newer, { event: { method: 'turn/completed', params: { threadId: 's', turn: { id: 't1', status: 'completed' } } } });
  assert.deepEqual(stale.plans.s, [{ step: 'active', status: 'inProgress' }]);
});

// ---- P2-14 ---------------------------------------------------------------------------------------------------------
const compaction = (extra) => ({ id: 'cmp', type: 'contextCompaction', ...extra });
test('P2-14: a failed compaction stays failed live and on hydrate', () => {
  let state = { ...emptyState, active: { s: 't1' }, usage: { s: { last: { inputTokens: 170594, totalTokens: 170594 }, total: { totalTokens: 170594 } } } };
  state = reduce(state, { event: { method: 'item/started', params: { threadId: 's', turnId: 't1', item: compaction({}) } } });
  assert.equal(state.items.s[0].status, 'inProgress');
  const failedLive = reduce(state, { event: { method: 'item/completed', params: { threadId: 's', turnId: 't1', item: compaction({ status: 'failed', error: { message: 'provider.free-limit' } }) } } });
  assert.equal(failedLive.items.s[0].status, 'failed');
  const errorOnly = reduce(state, { event: { method: 'item/completed', params: { threadId: 's', turnId: 't1', item: compaction({ error: { message: 'provider.free-limit' } }) } } });
  assert.equal(errorOnly.items.s[0].status, 'failed', 'an error with no status is not a finished compaction');
  const done = reduce(state, { event: { method: 'item/completed', params: { threadId: 's', turnId: 't1', item: compaction({}) } } });
  assert.equal(done.items.s[0].status, 'completed');
  // Reload: the turn completed, its compaction did not.
  const thread = (item) => ({ id: 's', turns: [{ id: 't1', status: 'completed', items: [{ id: 'u', type: 'userMessage', content: [{ type: 'text', text: 'go' }] }, item] }] });
  const coldStatus = reduce(emptyState, { type: 'hydrate', id: 's', thread: thread(compaction({ status: 'failed' })) });
  assert.equal(coldStatus.items.s.find((item) => item.type === 'contextCompaction').status, 'failed');
  const coldError = reduce(emptyState, { type: 'hydrate', id: 's', thread: thread(compaction({ error: { message: 'x' } })) });
  assert.equal(coldError.items.s.find((item) => item.type === 'contextCompaction').status, 'failed');
  const coldDone = reduce(emptyState, { type: 'hydrate', id: 's', thread: thread(compaction({})) });
  assert.equal(coldDone.items.s.find((item) => item.type === 'contextCompaction').status, 'completed');
});

// ---- P2-19 ---------------------------------------------------------------------------------------------------------
test('P2-19: a sub-agent session\'s approval card outlives the root turn; the root\'s own cards still expire', () => {
  const events = [];
  const ledger = new ApprovalLedger((event) => events.push([event.kind, event.id, event.reason]));
  const connection = { approvalConnectionId: 'c1', approvalConnectionEpoch: 1, closed: false };
  ledger.activate(connection);
  const ask = (id, extra) => ledger.register({ id, method: 'item/commandExecution/requestApproval', params: { kind: 'command', threadId: 'ses_ROOT', turnId: 'turn_root_1', itemId: `p${id}`, approvalId: `per_${id}`, command: 'x', ...extra } }, connection);
  ask(7, { childThreadId: 'ses_CHILD' });
  ask(8, {});
  ledger.expireTurn({ threadId: 'ses_ROOT', turn: { id: 'turn_root_1' } }, connection);
  assert.equal(ledger.pending.size, 1);
  assert.equal([...ledger.pending.values()][0].request.params.childThreadId, 'ses_CHILD');
  assert.equal(events.filter(([, , reason]) => reason === 'turn_completed').length, 1);
  // The core's own resolution still closes it.
  const [entry] = ledger.pending.values();
  ledger.resolveFromServer({ requestId: entry.request.id ?? 7, threadId: 'ses_ROOT' }, connection);
  assert.equal(ledger.pending.size, 0);
});

// ---- P2-24 ---------------------------------------------------------------------------------------------------------
function mcp(env) {
  const child = spawn(process.execPath, [SERVER], { env: { PATH: process.env.PATH, ...env }, stdio: ['pipe', 'pipe', 'pipe'] });
  const lines = readline.createInterface({ input: child.stdout });
  const pending = new Map();
  let id = 0;
  lines.on('line', (line) => { const message = JSON.parse(line); if (message.id != null && pending.has(message.id)) { pending.get(message.id)(message); pending.delete(message.id); } });
  const request = (method, params) => new Promise((resolve) => { const n = ++id; pending.set(n, resolve); child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: n, method, params }) + '\n'); });
  return { child, request, notify: (method, params) => child.stdin.write(JSON.stringify({ jsonrpc: '2.0', method, params }) + '\n') };
}

test('P2-24: load_tools refuses a sub-agent caller and leaves the session\'s tool list alone; the main agent still loads', async (t) => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'audit-v01-tools-'));
  const host = createAgentToolsHost({
    modules: [{ group: 'demo', tools: [{ name: 'whoami', description: 'Who am I', inputSchema: { type: 'object', properties: {} }, handler: async (args, ctx) => `sub ${ctx.call?.subAgent === true}` }] }],
    tmpRoot,
    resolveSession: (id, meta) => (id ?? meta.threadId) === 'thread-a' ? { id: 'thread-a', cwd: '/work/a' } : null,
    isGroupEnabled: () => true, deferredGroups: () => ['demo'], logger: { warn() {}, log() {} },
  });
  await host.start();
  t.after(() => { host.stop(); fs.rmSync(tmpRoot, { recursive: true, force: true }); });
  const server = mcp({ ...host.launchEnv(), CODE_DESKTOP_AGENT_SESSION: 'thread-a' });
  t.after(() => server.child.kill());
  await server.request('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' } });
  server.notify('notifications/initialized');
  const names = async () => (await server.request('tools/list', {})).result.tools.map((tool) => tool.name);
  assert.deepEqual(await names(), ['load_tools']);
  const refused = await server.request('tools/call', { name: 'load_tools', arguments: { groups: ['demo'] }, _meta: { threadId: 'sub-1' } });
  assert.equal(refused.result.isError, true);
  assert.match(refused.result.content[0].text, /main conversation only/);
  assert.deepEqual(await names(), ['load_tools'], 'nothing was loaded');
  const loading = server.request('tools/call', { name: 'load_tools', arguments: { groups: ['demo'] } });
  await new Promise((resolve) => setTimeout(resolve, 150));
  assert.deepEqual(await names(), ['whoami']);
  assert.notEqual((await loading).result.isError, true);
  // A tool that is not mainOnly still answers a sub-agent.
  const direct = await server.request('tools/call', { name: 'whoami', arguments: {}, _meta: { threadId: 'sub-1' } });
  assert.equal(direct.result.content[0].text, 'sub true');
});

// ---- P2-27 ---------------------------------------------------------------------------------------------------------
test('P2-27: the Sub-agent depth setting says what 0 and 1 do, with a matching zh-CN entry', () => {
  const expected = 'How deep sub-agents may nest. 0 turns sub-agents off; 1 lets the main agent start sub-agents that can’t start their own.';
  const settings = source('../src/source-settings.jsx');
  assert.ok(settings.includes(expected));
  assert.doesNotMatch(settings, /0 turns sub-agents of sub-agents off/);
  assert.equal(typeof zhSettings[expected], 'string');
  assert.ok(zhSettings[expected].trim().length > 0);
});
