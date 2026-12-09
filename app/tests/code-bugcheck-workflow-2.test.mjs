// code-bugcheck-20261208 workflow-2: a Monitor event queued while the user's own turn runs doesn't make that turn
// automated — a workflow the model starts later in it still relays the user's request and its "+500k" budget; the turn
// that delivers the event is automated.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { createWorkflowToolService } = require('../electron/workflow-tool-service.cjs');
const { resolveWorkflowSettings } = await import('../electron/prefs/workflow-settings.mjs');

test('a notice queued mid-turn leaves the user’s turn its request and budget; its own turn is automated', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cb-wf2-')), started = [], turns = [];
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
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});
