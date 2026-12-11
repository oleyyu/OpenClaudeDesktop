// v0.1 fix group A1 (F2, F3): the Cowork runtime's tool approvals. Ported from 0.3 cowork-runtime-bugcheck-20261206 #35,
// plus the card wording a Cowork task's request carries (codeDesktop.coworkTask / scheduledRun).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import { CoworkSessions, COWORK_ENGINE } from '../electron/cowork-runtime/session-service.mjs';
import { approvalCardModel } from '../src/approval-card-model.mjs';

const temp = (t, name) => { const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), name))); t.after(() => fs.rmSync(dir, { recursive: true, force: true })); return dir; };

function vmFixture(t, extra = {}) {
  const dataDir = temp(t, 'cwvm-');
  const host = new EventEmitter(); host.sent = []; host.request = async (method, params) => { host.sent.push({ method, params }); return {}; }; host.stop = async () => {};
  const service = new CoworkSessions({ dataDir, host, provider: async () => ({ model: 'm', env: {} }), approveFolder: async cwd => cwd,
    approval: async () => ({ decision: 'decline' }), emit: () => {}, ...extra });
  return { dataDir, host, service };
}

function liveSession(service, dataDir, id) {
  const turn = { id: 'turn-1', items: [], status: 'inProgress' };
  const row = { engine: COWORK_ENGINE, model: 'm', instructions: '', thread: { id, cwd: dataDir, turns: [turn], updatedAt: 0 } };
  service.rows.set(id, row); service.live.set(id, { row, turn, streams: new Map(), blocks: new Map(), cancelled: false, permissionMode: 'default', outputs: [], launch: {} });
  return row;
}

const settle = () => new Promise(resolve => setTimeout(resolve, 20));

test('F3 (#35): an approval dependency that throws still answers the runtime with a deny', async t => {
  for (const failure of [async () => { throw new Error('DeepSeek stopped.'); }, async () => undefined.start()]) {
    const { dataDir, host, service } = vmFixture(t, { approval: failure });
    const id = 'cw-00000000-0000-4000-8000-000000000035';
    liveSession(service, dataDir, id);
    for (const request of [{ tool_name: 'Bash', input: { command: 'ls' }, tool_use_id: 'a' },
      { tool_name: 'AskUserQuestion', input: { questions: [{ question: 'Which?', options: [] }] }, tool_use_id: 'b' }]) {
      host.sent.length = 0;
      host.emit('event', { event: 'approval', id: `${id}:${request.tool_use_id}`, sessionId: id, turnId: 'turn-1', request: { subtype: 'can_use_tool', ...request } });
      await settle();
      assert.deepEqual(host.sent.filter(entry => entry.method === 'approval').map(entry => entry.params.response.behavior), ['deny'], request.tool_name);
    }
    assert.equal(service.approvals.size, 0);
  }
});

test('F2: a Cowork task\'s card says "Allow for this task"; a scheduled run\'s says "Allow for all scheduled runs"', async t => {
  for (const [task, label, scheduled] of [[null, 'Allow for this task', false], [{ id: 'task', kind: 'cowork', approvedPermissions: [] }, 'Allow for all scheduled runs', true]]) {
    const asked = [];
    const { dataDir, service } = vmFixture(t, { approval: async (method, params) => { asked.push(params); return { decision: 'decline' }; },
      routines: { taskOfSession: () => task, rememberApproval: () => {} } });
    const id = 'cw-00000000-0000-4000-8000-000000000002';
    liveSession(service, dataDir, id);
    service.host.emit('event', { event: 'approval', id: `${id}:w`, sessionId: id, turnId: 'turn-1', request: { subtype: 'can_use_tool', tool_name: 'Write', input: { file_path: 'a' }, tool_use_id: 'w' } });
    await settle();
    assert.equal(asked.length, 1);
    assert.equal(asked[0].codeDesktop.coworkTask, true);
    assert.equal(asked[0].codeDesktop.scheduledRun === true, scheduled);
    assert.equal(asked[0].codeDesktop.declineFeedback, true, 'Deny still takes what to do instead');
    const card = approvalCardModel({ method: 'item/commandExecution/requestApproval', params: asked[0] }, null);
    assert.deepEqual(card.allows.map(allow => allow.label), [label, 'Allow once']);
  }
});
