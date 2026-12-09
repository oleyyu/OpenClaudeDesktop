// Audit 2026-12-08, batch E (Electron host and renderer): one test per fixed entry of
// analysis/audit-opencode-deepseek-20261208/REPORT.md.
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
import { codeTurnTail, panePlanOf } from '../src/turn-plan-model.mjs';
import { codeTranscriptEntries } from '../src/code-transcript-entries.mjs';
import * as turnPlan from '../electron/agent-tools/turn-plan.mjs';

const require = createRequire(import.meta.url);
const { createDesktopSettings } = require('../electron/desktop-settings.cjs');
const { ApprovalLedger } = require('../electron/approval-transport.cjs');
const { createContextUsageService } = require('../electron/context-usage-service.cjs');
const { createAgentToolsHost } = require('../electron/agent-tools-host.cjs');
const backgroundService = require('../electron/background-tasks.cjs');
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
  const service = createDesktopSettings({ app: { getLoginItemSettings: () => ({ openAtLogin: false }), setLoginItemSettings() {}, dock: { setBadge() {}, bounce() {} } },
    powerMonitor: pm, powerSaveBlocker: { start: () => 1, stop() {} }, Notification: class { static isSupported() { return false; } },
    getConfig: () => config, getClient: () => client, sessionOperations: { assertAvailable() {}, reserveMessage: () => () => {} },
    save() {}, emit() {}, getWindow: () => null, gitStatus: async () => ({ isRepo: false }) });
  return { service, config, calls };
}
const META = { ses_mine: { cliVersion: 'opencode 2.2.5', modelProvider: 'opencode' }, 'uuid-dsh': { cliVersion: 'dsh 0.2', modelProvider: 'glm-cn' },
  'uuid-codex': { cliVersion: '0.166.0', modelProvider: 'openai' }, 'uuid-unknown': {} };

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
// S/contract/s2.mjs S7: the shell call completes at once with processId, the process runs on and stays listed.
const TOOL_ITEM = 'msg_a1:tool:call_0';
const shellDone = (completedAtMs) => ({ event: { method: 'item/completed', params: { threadId: 's', turnId: 't1', completedAtMs,
  item: { id: TOOL_ITEM, type: 'commandExecution', command: 'npm run dev', description: 'Start server', status: 'completed', processId: 'shl_1', aggregatedOutput: 'started', exitCode: null } } } });
const shellStart = { event: { method: 'item/started', params: { threadId: 's', turnId: 't1', startedAtMs: 1000,
  item: { id: TOOL_ITEM, type: 'commandExecution', command: 'npm run dev', status: 'inProgress', aggregatedOutput: null } } } };
const listed = (itemId) => ({ itemId, processId: 'shl_1', command: 'npm run dev', cwd: '/w' });
const snapshot = (terminals, at) => ({ type: 'backgroundSnapshot', id: 's', connectionId: 'c1', at, snapshot: { children: [], terminals, errors: [] } });
const s7 = () => reduce(reduce({ ...emptyState, approvalConnectionId: 'c1', connected: true }, shellStart), shellDone(2000));

for (const [name, itemId] of [['the bridge lists the shell id (before batch C)', 'shl_1'], ['the bridge lists the tool item id (batch C contract)', TOOL_ITEM]]) {
  test(`P1-4: a background shell is one task, Running while its process is listed — ${name}`, () => {
    let state = reduce(s7(), snapshot([listed(itemId)], 3000));
    let tasks = backgroundTasks(state, 's', { connected: true });
    assert.deepEqual(tasks.map((task) => [task.id, task.status, task.processId]), [[`bash:${TOOL_ITEM}`, 'running', 'shl_1']]);
    assert.equal(tasks[0].completedAt, null, 'the call\'s own end is not the process\'s');
    assert.equal(tasks[0].startedAt, 1000);
    assert.equal(tasks[0].description, 'Start server');
    assert.deepEqual([taskSections(tasks).running.length, taskSections(tasks).finished.length], [1, 0]);
    // The process ends: the next full answer no longer lists it. Still one task, now Finished.
    state = reduce(state, snapshot([], 9000));
    tasks = backgroundTasks(state, 's', { connected: true });
    assert.deepEqual(tasks.map((task) => [task.id, task.status]), [[`bash:${TOOL_ITEM}`, 'completed']]);
    assert.deepEqual([taskSections(tasks).running.length, taskSections(tasks).finished.length], [0, 1]);
  });
}

test('P1-4: a list answered before the command row ended does not hold it under Running; Stop still settles it', () => {
  // Codex: the row has its processId from the start; the list was read while it ran, then the row completed.
  let state = reduce({ ...emptyState, approvalConnectionId: 'c1', connected: true }, { event: { method: 'item/started', params: { threadId: 's', turnId: 't1', startedAtMs: 1000,
    item: { id: 'cmd', type: 'commandExecution', command: 'sleep 3', status: 'inProgress', processId: '42' } } } });
  state = reduce(state, snapshot([{ itemId: 'cmd', processId: '42', command: 'sleep 3' }], 1500));
  state = reduce(state, { event: { method: 'item/completed', params: { threadId: 's', turnId: 't1', completedAtMs: 4000,
    item: { id: 'cmd', type: 'commandExecution', command: 'sleep 3', status: 'completed', processId: '42', exitCode: 0 } } } });
  assert.equal(backgroundTasks(state, 's')[0].status, 'completed', 'the stale list says nothing about a row that ended after it');
  // A user stop of a still-listed background shell stays "stopped".
  let stopped = reduce(s7(), snapshot([listed('shl_1')], 3000));
  stopped = reduce(stopped, { type: 'backgroundStopped', id: 's', connectionId: 'c1', itemId: 'shl_1', processId: 'shl_1', at: 3500 });
  const [task] = backgroundTasks(stopped, 's');
  assert.equal(backgroundTasks(stopped, 's').length, 1);
  assert.notEqual(task.status, 'running');
});

// ---- P1-5 ----------------------------------------------------------------------------------------------------------
test('P1-5: the terminate answer of the core reaches the renderer as it is ({ terminated: true })', async () => {
  const connection = { approvalConnectionId: 'c', approvalConnectionEpoch: 1 };
  const owner = { connection, approvalSnapshot: () => ({ closed: false }), start: async () => {},
    request: async (method) => method === 'thread/backgroundTerminals/list' ? { data: [{ itemId: 'i', processId: 'shl_1' }], nextCursor: null }
      : method === 'thread/list' ? { data: [], nextCursor: null } : method === 'thread/backgroundTerminals/terminate' ? { terminated: true } : {} };
  const service = backgroundService.createBackgroundTasks({ getClient: () => owner, getConfig: () => ({ threadIds: ['s'] }) });
  await service.read({ threadId: 's' });
  const result = await service.terminate({ threadId: 's', processId: 'shl_1', expected: { connectionId: 'c', connectionEpoch: 1 } });
  assert.deepEqual(result, { terminated: true });
  assert.match(source('../src/main.jsx'), /if\(!result\.terminated\)throw Error\(/, 'the renderer reads that field');
});

// ---- P2-13 ---------------------------------------------------------------------------------------------------------
const three = [{ content: 'one', status: 'in_progress' }, { content: 'two', status: 'pending' }, { content: 'three', status: 'pending' }];
let seq = 0;
const user = (turn) => ({ id: `u${turn}`, type: 'userMessage', turnId: `t${turn}`, content: [{ type: 'text', text: 'go' }] });
const plan = (turn, args, failed = false) => ({ id: `p${++seq}`, type: 'mcpToolCall', server: 'code_desktop', tool: 'update_plan', turnId: `t${turn}`, arguments: args,
  status: failed ? 'failed' : 'completed', result: failed ? null : { content: [{ type: 'text', text: 'ok' }] }, error: failed ? { message: 'scope is required' } : null });
const wrap = (turn) => ({ id: `w${++seq}`, type: 'mcpToolCall', server: 'code_desktop', tool: 'wrap_up', turnId: `t${turn}`, arguments: { recap: 'Did one.' }, status: 'completed', result: { content: [{ type: 'text', text: 'ok' }] }, error: null });
const say = (turn, text) => ({ id: `a${++seq}`, type: 'agentMessage', turnId: `t${turn}`, text });
const cardOf = (items, active = null) => codeTurnTail({ items, latestPromptId: items.findLast((item) => item.type === 'userMessage').id, activeTurnId: active }).plan;
const shape = (list) => (list ?? []).map((step) => `${step.status}:${step.step ?? step.content}`);

test('P2-13: in an update_plan session the Plan pane shows the floating card\'s list, not the bridge\'s', () => {
  // S/plan/parity.mjs 2: wrap_up, then the next turn only advances. The bridge said "all completed".
  const afterWrapUp = [user(1), plan(1, { scope: 'first_task', items: three }), wrap(1), say(1, 'done'), user(2), plan(2, { advance: true })];
  const bridgeAllDone = three.map((step) => ({ step: step.content, status: 'completed' }));
  let state = { ...emptyState, items: { s: afterWrapUp }, plans: { s: bridgeAllDone }, active: { s: 't2' } };
  assert.deepEqual(shape(panePlanOf(state, 's')), ['completed:one', 'inProgress:two', 'pending:three']);
  assert.deepEqual(shape(panePlanOf(state, 's')), shape(cardOf(afterWrapUp, 't2')).map((row) => row.replace('in_progress', 'inProgress')));
  assert.equal(panePlanOf(state, 's'), panePlanOf(state, 's'), 'the same list object while nothing changed');
  // 3: 14 items in one call. The bridge kept 14, the host (and the card) keep 12.
  const many = Array.from({ length: 14 }, (_, index) => ({ content: `s${index + 1}`, status: index ? 'pending' : 'in_progress' }));
  const fourteen = [user(1), plan(1, { scope: 'first_task', items: many })];
  state = { ...emptyState, items: { s: fourteen }, plans: { s: many.map((step) => ({ step: step.content, status: 'pending' })) }, active: { s: 't1' } };
  assert.equal(panePlanOf(state, 's').length, cardOf(fourteen, 't1').length);
  assert.equal(panePlanOf(state, 's').length, 12);
  // 5: an old list; this turn's items without scope are refused, then advance. The bridge advanced the old list.
  const refused = [user(1), plan(1, { scope: 'first_task', items: three }), say(1, 'stop'), user(2), plan(2, { items: [{ content: 'NEW', status: 'in_progress' }] }, true), plan(2, { advance: true })];
  state = { ...emptyState, items: { s: refused }, plans: { s: [{ step: 'one', status: 'completed' }, { step: 'two', status: 'inProgress' }, { step: 'three', status: 'pending' }] }, active: { s: 't2' } };
  assert.deepEqual(shape(panePlanOf(state, 's')), shape(cardOf(refused, 't2')));
});

test('P2-13 / P2-11: no turn running leaves no step spinning; other sessions keep the plan their core reported', () => {
  const items = [user(1), plan(1, { scope: 'first_task', items: three }), say(1, 'I stopped here.')];
  // A cold replay's raw plan (inProgress) under a session that is idle.
  const replayed = [{ step: 'one', status: 'inProgress' }, { step: 'two', status: 'pending' }, { step: 'three', status: 'pending' }];
  assert.deepEqual(shape(panePlanOf({ ...emptyState, items: { s: items }, plans: { s: replayed }, active: { s: null } }, 's')), ['pending:one', 'pending:two', 'pending:three']);
  assert.deepEqual(shape(panePlanOf({ ...emptyState, items: { s: items }, plans: { s: replayed }, active: { s: 't1' } }, 's')), ['inProgress:one', 'pending:two', 'pending:three']);
  // No update_plan call in the transcript (Codex's own plan, a core's todo tool): state.plans as it is.
  const codexPlan = [{ step: 'a', status: 'inProgress' }];
  assert.equal(panePlanOf({ ...emptyState, items: { s: [user(1), say(1, 'hi')] }, plans: { s: codexPlan } }, 's'), codexPlan);
  assert.equal(panePlanOf({ ...emptyState, items: {}, plans: { s: codexPlan } }, 's'), codexPlan);
  assert.equal(panePlanOf(emptyState, null), undefined);
  assert.match(source('../src/main.jsx'), /plan=\{panePlanOf\(state, current\)\}/);
});

// ---- P2-14 ---------------------------------------------------------------------------------------------------------
const compaction = (extra) => ({ id: 'cmp', type: 'contextCompaction', ...extra });
test('P2-14: a compaction the core reports as failed stays failed, live and on reload, and draws no "Compacted" marker', () => {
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
  const cold = reduce(emptyState, { type: 'hydrate', id: 's', thread: thread(compaction({ status: 'failed', error: { message: 'x' } })) });
  assert.equal(cold.items.s.find((item) => item.type === 'contextCompaction').status, 'failed');
  const coldDone = reduce(emptyState, { type: 'hydrate', id: 's', thread: thread(compaction({})) });
  assert.equal(coldDone.items.s.find((item) => item.type === 'contextCompaction').status, 'completed');
  const kinds = (items) => JSON.stringify(codeTranscriptEntries(items)).includes('"compacted"');
  assert.equal(kinds(cold.items.s), false, 'no marker for the failed one');
  assert.equal(kinds(coldDone.items.s), true);
});

test('P2-14: a failed compaction owes no "conversation was compacted" reminder on the next turn/start', async () => {
  const updatePlan = turnPlan.tools.find((tool) => tool.name === 'update_plan');
  const run = async (threadId, item) => {
    await turnPlan.turnStart({ threadId, input: [{ type: 'text', text: 'do it' }] });
    await turnPlan.observe({ method: 'turn/started', params: { threadId, turn: { id: 'T1' } } });
    await updatePlan.handler({ scope: 'first_task', items: three }, { sessionId: threadId });
    await turnPlan.observe({ method: 'item/completed', params: { threadId, turnId: 'T1', item: { type: 'mcpToolCall', id: 'i1', server: 'code_desktop', tool: 'update_plan', status: 'completed', result: { content: [] }, error: null } } });
    await turnPlan.observe({ method: 'item/completed', params: { threadId, turnId: 'T1', item } });
    await turnPlan.observe({ method: 'turn/completed', params: { threadId, turn: { id: 'T1', status: 'completed' } } });
    const next = await turnPlan.turnStart({ threadId, input: [{ type: 'text', text: 'continue' }] });
    return next.input.map((part) => part.text.startsWith('<system-reminder>'));
  };
  assert.deepEqual(await run('ses_e_failed', compaction({ status: 'failed', error: { type: 'unknown', message: 'provider error' } })), [false]);
  assert.deepEqual(await run('ses_e_error', compaction({ error: { type: 'unknown', message: 'provider error' } })), [false]);
  assert.deepEqual(await run('ses_e_done', compaction({ status: 'completed' })), [true, false], 'a finished one still does');
});

// ---- P2-17 ---------------------------------------------------------------------------------------------------------
test('P2-17: a core marked per-token is still asked for its plan limits once per connection', () => {
  const main = source('../src/main.jsx');
  const at = main.indexOf('const quotaProbed = useRef(false);');
  assert.ok(at > 0);
  const block = main.slice(at, at + 1400);
  assert.match(block, /if \(!boot\?\.connected\) \{ quotaProbed\.current = false; return; \}/);
  assert.match(block, /if \(!coreSupports\(boot\?\.core, "perTokenBilling"\)\) \{ refreshPlanLimits\(\); return; \}/);
  assert.match(block, /rpc\("account\/rateLimits\/read"/);
  assert.match(block, /Object\.keys\(limits\.rateLimitsByLimitId\)\.length === 0\) return;/, 'an answer with no limit bucket changes nothing');
  assert.match(block, /perTokenBilling: false/);
});

// ---- P2-18 ---------------------------------------------------------------------------------------------------------
test('P2-18: an OpenCode 2.x session counts AGENTS.md only as memory files; the 1.x measure keeps its files', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'audit-e-memory-'));
  for (const name of ['AGENTS.md', 'CLAUDE.md', 'CONTEXT.md']) fs.writeFileSync(path.join(dir, name), `${name} `.repeat(200));
  const files = ['CLAUDE.md', 'AGENTS.md', 'CONTEXT.md'].map((name) => ({ path: path.join(dir, name), scope: 'project', exists: true }));
  const read = async (measure, list) => {
    const client = { serverInfo: { engine: 'opencode' }, request: async (method) => method === 'codeDesktop/contextUsage/read'
      ? { measure, categories: { systemPrompt: { tokens: 1000 } }, memoryFiles: [], mcpTools: [] } : null };
    const service = createContextUsageService({ getClient: () => client, getConfig: () => ({ threadIds: ['t1'], cwd: dir }), coreSupports: (info, key) => key === 'contextUsage',
      sessionToolLists: () => ({ tools: [], deferred: [] }), instructionFiles: async () => list, projectInstructions: async () => ({ text: '' }) });
    return service.read({ threadId: 't1', cwd: dir });
  };
  const v2 = await read('opencode-v2-context', files);
  assert.deepEqual(v2.memoryFiles.map((file) => path.basename(file.path)), ['AGENTS.md']);
  assert.equal(v2.categories.memoryFiles.tokens, v2.memoryFiles[0].tokens);
  // S/usage/memory.cjs: a folder with CLAUDE.md and no AGENTS.md has no memory files row at all.
  const none = await read('opencode-v2-context', files.filter((file) => !file.path.endsWith('AGENTS.md')));
  assert.deepEqual(none.memoryFiles, []);
  assert.equal(none.categories.memoryFiles, undefined);
  const other = await read('antigravity-gen-metadata', files);
  assert.deepEqual(other.memoryFiles.map((file) => path.basename(file.path)), ['CLAUDE.md', 'AGENTS.md', 'CONTEXT.md'], 'other measures list what the host found');
  fs.rmSync(dir, { recursive: true, force: true });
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
  const host = createAgentToolsHost({
    modules: [{ group: 'demo', tools: [{ name: 'whoami', description: 'Who am I', inputSchema: { type: 'object', properties: {} }, handler: async (args, ctx) => `sub ${ctx.call?.subAgent === true}` }] }],
    tmpRoot: fs.mkdtempSync(path.join(os.tmpdir(), 'audit-e-tools-')), resolveSession: (id, meta) => (id ?? meta.threadId) === 'thread-a' ? { id: 'thread-a', cwd: '/work/a' } : null,
    isGroupEnabled: () => true, deferredGroups: () => ['demo'], logger: { warn() {}, log() {} } });
  await host.start();
  t.after(() => host.stop());
  const server = mcp({ ...host.launchEnv(), CODE_DESKTOP_AGENT_SESSION: 'thread-a' });
  t.after(() => server.child.kill());
  await server.request('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' } });
  server.notify('notifications/initialized');
  const names = async () => (await server.request('tools/list', {})).result.tools.map((tool) => tool.name);
  assert.deepEqual(await names(), ['load_tools']);
  const refused = await server.request('tools/call', { name: 'load_tools', arguments: { groups: ['demo'] }, _meta: { agentId: 'sub-1' } });
  assert.equal(refused.result.isError, true);
  assert.match(refused.result.content[0].text, /main conversation only/);
  assert.deepEqual(await names(), ['load_tools'], 'nothing was loaded');
  const loading = server.request('tools/call', { name: 'load_tools', arguments: { groups: ['demo'] } });
  await new Promise((resolve) => setTimeout(resolve, 150));
  assert.deepEqual(await names(), ['load_tools', 'whoami']);
  assert.notEqual((await loading).result.isError, true);
  // A tool that is not mainOnly still answers a sub-agent.
  const direct = await server.request('tools/call', { name: 'whoami', arguments: {}, _meta: { agentId: 'sub-1' } });
  assert.equal(direct.result.content[0].text, 'sub true');
});

// ---- P2-27 ---------------------------------------------------------------------------------------------------------
test('P2-27: the Sub-agent depth setting says what 0 and 1 do', () => {
  const settings = source('../src/source-settings.jsx');
  assert.match(settings, /How deep sub-agents may nest\. 0 turns sub-agents off; 1 lets the main agent start sub-agents that can’t start their own\./);
  assert.doesNotMatch(settings, /0 turns sub-agents of sub-agents off/);
});

// ---- P1-7 ----------------------------------------------------------------------------------------------------------
test('P1-7: a running item announced again under its id takes the new arguments in place and keeps its start and output', () => {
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
  // A shell whose output already streamed: a re-announcement with no output keeps it; one with output replaces it.
  state = reduce(state, started({ id: 'sh', type: 'commandExecution', command: '', status: 'inProgress', aggregatedOutput: null }, 6000));
  state = reduce(state, { event: { method: 'item/commandExecution/outputDelta', params: { threadId: 's', turnId: 't1', itemId: 'sh', delta: 'line 1\n' } } });
  const kept = reduce(state, started({ id: 'sh', type: 'commandExecution', command: 'npm test', description: 'Run tests', status: 'inProgress', aggregatedOutput: null }, 6000));
  assert.equal(kept.items.s.at(-1).command, 'npm test');
  assert.equal(kept.items.s.at(-1).aggregatedOutput, 'line 1\n');
  const replaced = reduce(state, started({ id: 'sh', type: 'commandExecution', command: 'npm test', status: 'inProgress', aggregatedOutput: 'line 1\nline 2\n' }, 6000));
  assert.equal(replaced.items.s.at(-1).aggregatedOutput, 'line 1\nline 2\n');
});
