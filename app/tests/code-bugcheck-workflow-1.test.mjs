// code-bugcheck-20261208 workflow-1: a model-started workflow's completion notification is never dropped in memory —
// not when it finishes while the session's core is switched away, nor when the background turn/start loses the race
// against the user's own message. The saved copy goes with the session's next turn instead of waiting for a relaunch.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { createWorkflowService } = require('../electron/workflow-service.cjs');
const { createWorkflowToolService } = require('../electron/workflow-tool-service.cjs');
const { resolveWorkflowSettings } = await import('../electron/prefs/workflow-settings.mjs');

async function setup(startTurn) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'cb-wf1-'));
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

test('a notification that settles while the session’s core is switched away rides on its next turn after switching back', async () => {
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

test('a notification whose background turn/start lost the race to the user’s message is delivered after that turn', async () => {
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
