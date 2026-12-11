// v0.1 fix group A1 (F14, F15): a finished workflow's completion notification is never dropped in memory (a core switch,
// a background turn/start that lost the race to the user's message), and a Monitor event queued during the user's own
// turn leaves that turn its request and "+500k" budget. Ported from 0.3 code-bugcheck-workflow-1 and -2.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import fsSync from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { createWorkflowService } = require('../electron/workflow-service.cjs');
const { createWorkflowToolService } = require('../electron/workflow-tool-service.cjs');
const { resolveWorkflowSettings } = await import('../electron/prefs/workflow-settings.mjs');

async function setup(startTurn) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'v01-a1-wf1-'));
  const config = { threadIds: ['thread-1'], cwd: root };
  const owner = { 'thread-1': 'codex' };
  let core = 'codex';
  const ws = createWorkflowService({ root: path.join(root, 'runs'), getConfig: () => config, emit() {}, version: 't', home: root, core: () => ({ command: 'none' }), enabled: () => true });
  await ws.ready;
  const svc = createWorkflowToolService({ workflowService: ws, getConfig: () => config, settings: () => resolveWorkflowSettings({ config }), dataRoot: path.join(root, 's'), home: root,
    updateConfig() {}, requestApproval: async () => true, currentCore: () => core,
    ownsSession: (id, coreId) => config.threadIds.includes(id) && (!coreId || owner[id] === coreId), startTurn });
  const turn = async (text) => {
    const params = { threadId: 'thread-1', input: [{ type: 'text', text, text_elements: [] }], model: 'm', cwd: root };
    await svc.turnStart(params, { permission: 'auto', mode: 'code' });
    return params;
  };
  const settle = async () => {
    const runId = 'wf_abcdef123456';
    await fs.mkdir(path.join(root, 'runs', runId), { recursive: true });
    await svc.settled({ id: runId, taskId: 'wabcdefgh', origin: 'tool', status: 'completed', threadId: 'thread-1', transcriptDir: path.join(root, 'runs', runId), description: 'demo', result: 'RESULT-42', workflowProgress: [] });
    return path.join(root, 'runs', runId);
  };
  const switchTo = (next) => { svc.observe({ kind: 'connection', connected: false }); core = next; svc.clearForCoreSwitch(next); svc.observe({ kind: 'connection', connected: true, core: { id: next } }); };
  return { root, ws, svc, turn, settle, switchTo, dispose: async () => { await ws.dispose(); await fs.rm(root, { recursive: true, force: true }); } };
}
const carries = (params) => params.input.some((item) => /task-notification/.test(item.text) && /RESULT-42/.test(item.text));

test('F14: a notification that settles while the session’s core is switched away rides on its next turn after switching back', async () => {
  const started = [];
  const ctx = await setup(async (_threadId, params) => { started.push(params); });
  try {
    await ctx.turn('first');
    ctx.svc.observe({ method: 'turn/started', params: { threadId: 'thread-1', turn: { id: 'a' } } });
    ctx.svc.observe({ method: 'turn/completed', params: { threadId: 'thread-1', turn: { id: 'a' } } });
    ctx.switchTo('deepseek');
    const dir = await ctx.settle();
    assert.equal(started.length, 0, 'nothing is started for another core’s session');
    ctx.switchTo('codex');
    const next = await ctx.turn('where is the result?');
    assert.equal(carries(next), true, 'the next turn carries the saved notification');
    ctx.svc.observe({ method: 'turn/started', params: { threadId: 'thread-1', turn: { id: 'b' } } });
    assert.deepEqual((await fs.readdir(dir)).filter((name) => name.startsWith('completion-')), [], 'delivered: the saved copy is cleared');
    assert.equal((await ctx.ws.completionNotices('thread-1')).length, 0);
  } finally { await ctx.dispose(); }
});

test('F14: a notification whose background turn/start lost the race to the user’s message is delivered after that turn', async () => {
  let calls = 0, release;
  const started = [];
  const ctx = await setup(async (_threadId, params) => {
    calls++;
    if (calls === 1) { await new Promise((resolve) => { release = resolve; }); throw new Error('Wait for the current task to finish or stop it'); }
    started.push(params);
  });
  try {
    await ctx.turn('first');
    ctx.svc.observe({ method: 'turn/started', params: { threadId: 'thread-1', turn: { id: 'a' } } });
    ctx.svc.observe({ method: 'turn/completed', params: { threadId: 'thread-1', turn: { id: 'a' } } });
    const settling = ctx.settle();
    await new Promise((resolve) => setTimeout(resolve, 20));
    await ctx.turn('user message'); // the user's turn/start replaces the session's entry while the background one waits
    release();
    await settling;
    assert.equal(ctx.svc.pendingFor('thread-1').length, 1, 'kept in the queue, not dropped');
    ctx.svc.observe({ method: 'turn/started', params: { threadId: 'thread-1', turn: { id: 'u' } } });
    ctx.svc.observe({ method: 'turn/completed', params: { threadId: 'thread-1', turn: { id: 'u' } } });
    await new Promise((resolve) => setTimeout(resolve, 20));
    assert.equal(started.length, 1);
    assert.equal(carries(started[0]), true);
  } finally { await ctx.dispose(); }
});

test('F15: a notice queued mid-turn leaves the user’s turn its request and budget; its own turn is automated', async () => {
  const root = fsSync.mkdtempSync(path.join(os.tmpdir(), 'v01-a1-wf2-')), started = [], turns = [];
  const config = { threadIds: ['t1'], cwd: root, model: 'm' };
  const workflowService = { start: async (params) => { started.push(params); return { id: params.runId, transcriptDir: path.join(root, 'runs', params.runId) }; } };
  const service = createWorkflowToolService({ workflowService, getConfig: () => config, settings: () => resolveWorkflowSettings({ config }), dataRoot: path.join(root, 'sessions'), home: root,
    updateConfig() {}, requestApproval: async () => ({ approved: true }), startTurn: async (_threadId, params) => { turns.push(params); } });
  const script = 'export const meta={name:"Audit",description:"one agent"};\nreturn await agent("x")';
  try {
    await service.turnStart({ threadId: 't1', input: [{ type: 'text', text: 'only touch auth, never package.json +500k' }], model: 'm', cwd: root, sandboxPolicy: { type: 'workspaceWrite' } }, { permission: 'auto', mode: 'code' });
    service.observe({ method: 'turn/started', params: { threadId: 't1', turn: { id: 'a' } } });
    assert.equal(await service.notice('t1', { notification: '<task-notification><summary>Monitor: build-ok</summary></task-notification>' }), true);
    assert.equal(turns.length, 0, 'the user’s turn is still running');
    await service.launch({ script }, { sessionId: 't1', cwd: root });
    assert.equal(started[0].userRequest, 'only touch auth, never package.json +500k');
    assert.equal(started[0].budgetTotal, 500000);
    service.observe({ method: 'turn/completed', params: { threadId: 't1', turn: { id: 'a' } } });
    await new Promise((resolve) => setTimeout(resolve, 20));
    assert.equal(turns.length, 1, 'the event is delivered as its own turn');
    await service.launch({ script }, { sessionId: 't1', cwd: root });
    assert.equal(started[1].userRequest, undefined, 'the delivered event’s turn is automated');
    assert.equal(started[1].budgetTotal, undefined);
  } finally { fsSync.rmSync(root, { recursive: true, force: true }); }
});
