// Chat & Cowork bugcheck 2026-12-06, 0.1 ports (#35 #39 #40 #42) on the Cowork VM runtime: real modules, temp folders,
// a fake runtime host (no VM, no network).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { EventEmitter } from 'node:events';
import { setImmediate as tick } from 'node:timers/promises';
import { CoworkSessions, COWORK_ENGINE } from '../electron/cowork-runtime/session-service.mjs';
import { guestWorkspace } from '../electron/cowork-runtime/provision.mjs';
import { vmMountRefusal, MOUNT_MESSAGES } from '../electron/cowork-runtime/mount-policy.mjs';
import { outputSnapshot, removedOutputs } from '../electron/cowork-runtime/deliverables.mjs';
import { coworkOutputs } from '../src/cowork-outputs-model.mjs';
import { setLocale, getLocale } from '../electron/i18n/index.mjs';

async function temp(t, prefix) {
  const dir = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), prefix)));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  return dir;
}
function service({ dataDir, approval = async () => ({ decision: 'decline' }), ...extra }) {
  const host = new EventEmitter(), calls = [];
  host.request = async (method, params) => { calls.push({ method, params }); return {}; };
  host.stop = async () => {};
  const sessions = new CoworkSessions({ dataDir, host, provider: async model => ({ model: model || 'test', env: {} }),
    approveFolder: async cwd => cwd, approval, emit: () => {}, ...extra });
  return { sessions, host, calls };
}
// A synthetic machine: home with credential folders, the app's data in ~/Library/Application Support.
async function machine(t) {
  const base = await temp(t, 'cw-bugcheck-machine-');
  const home = path.join(base, 'Users', 'me'), userData = path.join(home, 'Library', 'Application Support', 'OpenClaude Desktop');
  for (const dir of ['.ssh', '.codex', '.config/gh', 'Documents/proj', 'Library/Keychains', '.config/tool'])
    await fs.mkdir(path.join(home, dir), { recursive: true });
  for (const dir of ['workspaces/cowork', 'scheduled-tasks/t1', 'cowork-runtime/threads']) await fs.mkdir(path.join(userData, dir), { recursive: true });
  return { base, home, userData, policy: (dir, options) => vmMountRefusal(dir, { ...options, home }) };
}

test('#35 an approval that rejects still answers the runtime with a deny', async t => {
  const dataDir = await temp(t, 'cw-bugcheck-35-'), cwd = await temp(t, 'cw-bugcheck-35-work-');
  for (const tool of ['Bash', 'AskUserQuestion']) {
    const f = service({ dataDir, approval: async () => { throw new Error('DeepSeek is shutting down.'); } });
    const { thread } = await f.sessions.request('thread/start', { cwd });
    await f.sessions.request('turn/start', { threadId: thread.id, input: [{ type: 'text', text: 'Do work' }] });
    const turnId = f.sessions.live.get(thread.id).turn.id;
    const input = tool === 'AskUserQuestion' ? { questions: [{ question: 'Which?', options: [{ label: 'A' }] }] } : { command: 'ls' };
    f.host.emit('event', { event: 'approval', id: `${thread.id}:1`, sessionId: thread.id, turnId, request: { tool_name: tool, tool_use_id: 'tool-1', input } });
    for (let i = 0; i < 5; i++) await tick();
    const answers = f.calls.filter(call => call.method === 'approval');
    assert.deepEqual(answers.map(call => call.params), [{ id: `${thread.id}:1`, response: { behavior: 'deny', message: 'Permission declined.' } }], tool);
    assert.equal(f.sessions.approvals.size, 0);
  }
});

test('#39 the VM mount policy refuses home, the app data, credential folders and folders holding them', async t => {
  const m = await machine(t), options = { userData: m.userData };
  const code = async dir => (await m.policy(dir, options))?.code ?? null;
  assert.equal(await code(m.home), 'protected_inside');
  assert.equal(await code(path.join(m.home, 'Library')), 'protected_inside');
  assert.equal(await code(path.join(m.home, '.config')), 'protected_inside');
  assert.equal(await code(path.join(m.base, 'Users')), 'protected_inside');
  assert.equal(await code(path.join(m.home, '.ssh')), 'protected');
  assert.equal(await code(path.join(m.home, '.codex')), 'protected');
  assert.equal(await code(path.join(m.home, 'Library/Keychains')), 'protected');
  assert.equal(await code(m.userData), 'user_data');
  assert.equal(await code(path.join(m.userData, 'cowork-runtime')), 'user_data');
  assert.equal(await code(path.join(m.userData, 'workspaces')), 'user_data');
  assert.equal(await code('/'), 'protected_inside');
  assert.equal(await code('/etc'), 'protected');
  assert.equal(await code('/Users'), 'protected');
  // Usable: an ordinary folder, the default Cowork folder and a scheduled task's scratch folder in the app data.
  assert.equal(await code(path.join(m.home, 'Documents/proj')), null);
  assert.equal(await code(path.join(m.home, '.config/tool')), null);
  assert.equal(await code(path.join(m.userData, 'workspaces/cowork')), null);
  assert.equal(await code(path.join(m.userData, 'scheduled-tasks/t1')), null);
  // A link is judged by where it leads.
  await fs.symlink(path.join(m.home, '.ssh'), path.join(m.home, 'Documents/keys'));
  assert.equal(await code(path.join(m.home, 'Documents/keys')), 'protected');
  await fs.symlink(path.join(m.home, '.ssh'), path.join(m.userData, 'workspaces/cowork/keys'));
  assert.equal(await code(path.join(m.userData, 'workspaces/cowork/keys')), 'protected');
  // The real machine's home folder, with the default options.
  assert.equal((await vmMountRefusal(os.homedir(), { userData: m.userData }))?.code, 'protected_inside');
  assert.equal(MOUNT_MESSAGES.vmCarve.includes('{path}'), true);
});

test('#39 thread/start, an older session\'s turn and guestWorkspace all refuse a protected folder, in the app language', async t => {
  const m = await machine(t), before = getLocale();
  t.after(() => setLocale(before));
  const f = service({ dataDir: m.userData, mountRefusal: m.policy });
  setLocale('en-US');
  await assert.rejects(f.sessions.request('thread/start', { cwd: m.home }), /contains protected locations/);
  setLocale('zh-CN');
  await assert.rejects(f.sessions.request('thread/start', { cwd: m.userData }), { message: '不能挂载本应用自己的数据文件夹或其中的文件夹。' });
  await assert.rejects(f.sessions.request('thread/start', { cwd: path.join(m.home, '.ssh') }), /受保护的系统位置（~\/\.ssh）/);
  setLocale('en-US');
  assert.equal(existsSync(path.join(m.userData, 'cowork-runtime/threads')) && (await fs.readdir(path.join(m.userData, 'cowork-runtime/threads'))).length, 0);
  const ok = await f.sessions.request('thread/start', { cwd: path.join(m.home, 'Documents/proj') });
  assert.deepEqual(ok.sandbox.writableRoots, [path.join(m.home, 'Documents/proj')]);
  await f.sessions.request('thread/start', { cwd: path.join(m.userData, 'workspaces/cowork') });

  // A session recorded before the check (its folder is the home folder): its turn fails before the VM opens.
  const id = `cw-${randomUUID()}`;
  await fs.writeFile(path.join(m.userData, 'cowork-runtime/threads', `${id}.json`), JSON.stringify({ engine: COWORK_ENGINE, sdkSessionId: randomUUID(),
    sdkStarted: false, archived: false, model: 'test', instructions: '', thread: { id, name: '', preview: '', cwd: m.home, createdAt: 1, updatedAt: 1,
      cliVersion: 'cowork-vm 1', source: 'appServer', modelProvider: COWORK_ENGINE, historyMode: 'legacy', path: null, turns: [] } }));
  await f.sessions.request('turn/start', { threadId: id, input: [{ type: 'text', text: 'Do work' }] });
  for (let i = 0; i < 200 && f.sessions.live.has(id); i++) await new Promise(resolve => setTimeout(resolve, 10));
  const turn = f.sessions.load(id).thread.turns.at(-1);
  assert.equal(turn.status, 'failed');
  assert.match(turn.error.message, /contains protected locations/);
  assert.equal(f.calls.some(call => call.method === 'open'), false);

  // The worker's mount checks again.
  await assert.rejects(guestWorkspace({ dataDir: m.userData, sessionId: id, cwd: m.home, mountRefusal: m.policy }), /contains protected locations/);
  await assert.rejects(guestWorkspace({ dataDir: m.userData, sessionId: id, cwd: m.userData, mountRefusal: m.policy }), /app’s own data/);
  const mount = await guestWorkspace({ dataDir: m.userData, sessionId: id, cwd: path.join(m.userData, 'workspaces/cowork'), mountRefusal: m.policy });
  assert.equal(mount.additionalMounts.work.mode, 'rwd');
  await assert.rejects(guestWorkspace({ dataDir: m.userData, sessionId: id, cwd: '/' }), /contains protected locations/);
});

test('#40 a Cowork session deletes with a missing, corrupt or foreign thread file, and its CLI state goes too', async t => {
  const dataDir = await temp(t, 'cw-bugcheck-40-');
  const threads = path.join(dataDir, 'cowork-runtime', 'threads');
  const cases = { missing: null, truncated: '{"engine":"cowork-vm","thread":{', empty: '', null: 'null', foreign: JSON.stringify({ engine: 'other', thread: {} }), noThread: JSON.stringify({ engine: COWORK_ENGINE }) };
  for (const [label, content] of Object.entries(cases)) {
    const { sessions } = service({ dataDir });
    const id = `cw-${randomUUID()}`, file = path.join(threads, `${id}.json`), state = path.join(dataDir, 'cowork-runtime', 'sessions', id, '.claude');
    await fs.mkdir(threads, { recursive: true }); await fs.mkdir(state, { recursive: true });
    if (content !== null) await fs.writeFile(file, content);
    if (label === 'null' || label === 'noThread') await assert.rejects(sessions.request('thread/read', { threadId: id }), /ownership does not match/);
    assert.deepEqual(await sessions.request('thread/delete', { threadId: id }), {}, label);
    assert.equal(existsSync(file), false, label);
    assert.equal(existsSync(path.dirname(state)), false, label);
  }
  // A loaded session whose file is gone since, and a normal one.
  const cwd = await temp(t, 'cw-bugcheck-40-work-');
  const f = service({ dataDir });
  const { thread } = await f.sessions.request('thread/start', { cwd });
  await fs.rm(path.join(threads, `${thread.id}.json`));
  assert.deepEqual(await f.sessions.request('thread/delete', { threadId: thread.id }), {});
  await assert.rejects(f.sessions.request('thread/read', { threadId: thread.id }), /could not be read/);
  // Still refused: a running task, an id that isn't Cowork's.
  const running = await f.sessions.request('thread/start', { cwd });
  await f.sessions.request('turn/start', { threadId: running.thread.id, input: [{ type: 'text', text: 'Do work' }] });
  await assert.rejects(f.sessions.request('thread/delete', { threadId: running.thread.id }), /Stop the Cowork task/);
  assert.equal(existsSync(path.join(threads, `${running.thread.id}.json`)), true);
  await assert.rejects(f.sessions.request('thread/delete', { threadId: '../../config' }), /Invalid Cowork session/);
});

test('#42 renamed and deleted ./outputs files leave the Outputs list (real VM session turns)', async t => {
  const dataDir = await temp(t, 'cw-bugcheck-42-'), cwd = await temp(t, 'cw-bugcheck-42-work-');
  await fs.mkdir(path.join(cwd, 'outputs'));
  const f = service({ dataDir });
  const { thread } = await f.sessions.request('thread/start', { cwd });
  const out = name => path.join(cwd, 'outputs', name);
  const turn = async (n, act) => {
    await f.sessions.request('turn/start', { threadId: thread.id, input: [{ type: 'text', text: `turn ${n}` }] });
    await tick(); await act();
    for (const record of [{ type: 'assistant', message: { id: `m${n}`, content: [{ type: 'text', text: `done ${n}` }] } }, { type: 'result', subtype: 'success', is_error: false, result: `done ${n}` }])
      f.host.emit('event', { event: 'message', sessionId: thread.id, record });
    const turns = f.sessions.load(thread.id).thread.turns;
    return { last: turns.at(-1), outputs: coworkOutputs(turns.flatMap(entry => entry.items)).map(file => path.basename(file.path)) };
  };
  assert.deepEqual((await turn(1, () => fs.writeFile(out('draft.md'), 'x'))).outputs, ['draft.md']);
  const renamed = await turn(2, () => fs.rename(out('draft.md'), out('final.md')));
  assert.deepEqual(renamed.outputs, ['final.md']);
  assert.deepEqual(renamed.last.items.find(item => item.tool === 'present').codeDesktop, { deliverables: [{ path: out('final.md'), title: 'final.md' }], outputsRemoved: [out('draft.md')] });
  const deleted = await turn(3, () => fs.rm(out('final.md')));
  assert.deepEqual(deleted.outputs, []);
  assert.equal(deleted.last.items.some(item => item.tool === 'present'), false);
  assert.deepEqual(deleted.last.items.findLast(item => item.type === 'agentMessage').codeDesktop, { outputsRemoved: [out('final.md')] });
  const quiet = await turn(4, () => {});
  assert.equal(quiet.last.items.some(item => item.codeDesktop), false);
});

test('#42 removedOutputs: only baseline files that are gone from disk', async t => {
  const cwd = await temp(t, 'cw-bugcheck-42b-'), outputs = path.join(cwd, 'outputs');
  await fs.mkdir(outputs);
  for (const name of ['keep.md', 'gone.md', 'moved.md']) await fs.writeFile(path.join(outputs, name), name);
  const baseline = outputSnapshot(cwd);
  await fs.rm(path.join(outputs, 'gone.md')); await fs.rename(path.join(outputs, 'moved.md'), path.join(outputs, 'new.md'));
  assert.deepEqual(removedOutputs(cwd, baseline).sort(), [path.join(outputs, 'gone.md'), path.join(outputs, 'moved.md')]);
  // A file the bounded snapshot left out is still there, so it is not reported.
  const partial = new Map([[path.join(outputs, 'keep.md'), 'x'], [path.join(outputs, 'outside-snapshot.md'), 'y']]);
  await fs.writeFile(path.join(outputs, 'outside-snapshot.md'), 'y');
  assert.deepEqual(removedOutputs(cwd, partial), []);
});

test('#42 coworkOutputs: fileChange renames (move_path) and string kinds', () => {
  const fc = (id, changes) => ({ id, type: 'fileChange', status: 'completed', changes });
  const create = fc('1', [{ path: '/w/draft.md', kind: { type: 'add' } }]);
  const list = items => coworkOutputs(items).map(file => file.path);
  assert.deepEqual(list([create, fc('2', [{ path: '/w/draft.md', kind: { type: 'update', move_path: '/w/final.md' } }])]), ['/w/final.md']);
  assert.deepEqual(list([create, fc('3', [{ path: '/w/draft.md', kind: 'delete' }])]), []);
  assert.deepEqual(list([create, fc('4', [{ path: '/w/draft.md', kind: { type: 'delete' } }])]), []);
  assert.deepEqual(list([fc('5', [{ path: '/w/a.md', kind: 'add' }]), fc('6', [{ path: '/w/a.md', kind: 'update' }])]), ['/w/a.md']);
  assert.deepEqual(list([{ ...create, status: 'failed' }]), []);
  const present = { id: 'p', type: 'dynamicToolCall', tool: 'present', status: 'completed', codeDesktop: { deliverables: [{ path: '/w/out/a.md', title: 'a.md' }] } };
  const reply = { id: 'r', type: 'agentMessage', text: 'done', codeDesktop: { outputsRemoved: ['/w/out/a.md'] } };
  assert.deepEqual(list([present]), ['/w/out/a.md']);
  assert.deepEqual(list([present, reply]), []);
  assert.deepEqual(list([present, reply, present]), ['/w/out/a.md']);
});
