// Chat & Cowork bug check 2026-12-06 (analysis/chat-cowork-bugcheck-20261206/REPORT.md), lane E: the Cowork runtime,
// its files folder and its folder guards. Each test is one report item, on the real modules with throwaway folders.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import { CoworkSessions, COWORK_ENGINE } from '../electron/cowork-runtime/session-service.mjs';
import * as core from '../electron/cowork-runtime/core-cowork.mjs';
import * as policy from '../electron/cowork-runtime/folder-policy.mjs';
import { guestWorkspace } from '../electron/cowork-runtime/provision.mjs';
import { createCoworkDeleteGuard, commandDeleteTargets, deniedDelete } from '../electron/cowork-runtime/approval-policy.mjs';
import { deleteAllowed, tools } from '../electron/agent-tools/cowork.mjs';
import { createCoworkSettingsService } from '../electron/prefs/cowork-settings.mjs';
import { setLocale, t as translate } from '../electron/i18n/index.mjs';

const temp = (t, name) => { const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), name))); t.after(() => fs.rmSync(dir, { recursive: true, force: true })); return dir; };
const settingsService = (userData, home, extra = {}) => createCoworkSettingsService({ userData, path, fs: fs.promises, platform: 'darwin', dialog: null, shell: null,
  currentRoot: () => core.coworkStorageRoot(userData), setRoot: root => core.writeCoworkFilesPointer(userData, root), relaunch: () => {},
  denied: async dir => !!policy.protectedRoot(dir, { home: [home], platform: 'darwin' }), home, configDirs: [], defer: callback => callback(), log: () => {}, ...extra });

test('#30 Change refuses an existing folder Cowork can’t write (target-not-writable), with or without sessions to copy', async t => {
  const base = temp(t, 'cw30-'), home = path.join(base, 'home'), userData = path.join(base, 'App'), readOnly = path.join(base, 'ReadOnly');
  fs.mkdirSync(userData); fs.mkdirSync(home); fs.mkdirSync(readOnly); fs.chmodSync(readOnly, 0o555);
  t.after(() => fs.rmSync(readOnly, { recursive: true, force: true }));
  const service = settingsService(userData, home);
  assert.deepEqual(await service.run({ op: 'files-migrate', path: readOnly }, {}), { ok: false, errorCode: 'target-not-writable' });
  await core.createCoworkStorage(userData);
  assert.deepEqual(await service.run({ op: 'files-migrate', path: readOnly }, {}), { ok: false, errorCode: 'target-not-writable' }, 'not copy-failed');
  assert.equal(core.readCoworkFilesPointer(userData), null, 'the pointer never moved');
  assert.deepEqual(fs.readdirSync(readOnly), []);
  // The write check leaves nothing behind in a writable target.
  const writable = path.join(base, 'Writable'); fs.mkdirSync(writable);
  assert.equal((await service.run({ op: 'files-migrate', path: writable }, {})).ok, true);
  assert.ok(fs.readdirSync(writable).every(name => core.STORAGE_ID.test(name)));
});

test('#31 a files folder that is gone or unwritable fails a new task with a localized pointer to Settings › Cowork files', async t => {
  const base = temp(t, 'cw31-'), userData = path.join(base, 'App'); fs.mkdirSync(userData);
  const gone = path.join(base, 'Unplugged', 'CoworkFiles');
  fs.writeFileSync(path.join(userData, core.COWORK_FILES_POINTER), JSON.stringify({ root: gone, previous: [] }));
  await assert.rejects(core.createCoworkStorage(userData), error => error.code === 'COWORK_FILES_UNAVAILABLE' && error.cause?.code === 'ENOENT'
    && error.message.includes(gone) && error.message.includes('Settings › Code › Cowork files') && !/ENOENT/.test(error.message));
  setLocale('zh-CN');
  try {
    await assert.rejects(core.createCoworkStorage(userData), error => error.message.includes('设置 › 代码 › 协作文件') && error.message.includes(gone));
  } finally { setLocale('en-US'); }
  // An existing root that can't take a new folder: the same sentence, not EACCES.
  const readOnly = path.join(base, 'ReadOnly'); fs.mkdirSync(readOnly); fs.chmodSync(readOnly, 0o555);
  t.after(() => fs.rmSync(readOnly, { recursive: true, force: true }));
  fs.writeFileSync(path.join(userData, core.COWORK_FILES_POINTER), JSON.stringify({ root: readOnly, previous: [] }));
  await assert.rejects(core.createCoworkStorage(userData), error => error.code === 'COWORK_FILES_UNAVAILABLE' && error.cause?.code === 'EACCES');
  assert.equal(translate(core.COWORK_FILES_UNAVAILABLE), core.COWORK_FILES_UNAVAILABLE, 'en-US keeps the English source');
});

test('#32 a user folder can’t become the files folder; one that already is protects only Cowork’s session folders', async t => {
  const base = temp(t, 'cw32-'), home = path.join(base, 'home'), userData = path.join(base, 'App');
  const docs = path.join(home, 'Documents'), project = path.join(docs, 'my-project');
  fs.mkdirSync(userData); fs.mkdirSync(project, { recursive: true }); fs.writeFileSync(path.join(docs, 'tax.pdf'), 'x'); fs.writeFileSync(path.join(docs, '.localized'), '');
  const opts = { userData, home, platform: 'darwin' };
  assert.deepEqual(await settingsService(userData, home).run({ op: 'files-migrate', path: docs }, {}), { ok: false, errorCode: 'target-invalid' });
  // A profile whose pointer named ~/Documents before the fix.
  fs.writeFileSync(path.join(userData, core.COWORK_FILES_POINTER), JSON.stringify({ root: docs, previous: [] }));
  const storage = await core.createCoworkStorage(userData);
  assert.deepEqual(core.coworkProtectedRoots(userData), [storage.root, core.defaultCoworkStorageRoot(userData)]);
  assert.equal((await policy.judgeFolder(project, { ...opts, vouched: true })).ok, true);
  assert.equal((await policy.judgeFolder(storage.root, { ...opts, vouched: true })).kind, 'session_storage');
  const meta = { surface: 'cowork', engine: 'local-core', cowork: { storage: storage.id, folders: [project] } };
  assert.deepEqual(policy.sessionGrants(meta, opts), [project]);
  assert.deepEqual(await policy.sessionWritableFolders(meta, opts), [project]);
  assert.deepEqual(await policy.carveGrant(docs, opts), [project], 'the session folder is carved out of a wider grant');
  assert.equal(core.insideCoworkStorage(project, userData), false);
  // Moving away copies only the session folders, never the user's files.
  const away = path.join(home, 'CoworkFiles');
  assert.equal((await settingsService(userData, home).run({ op: 'files-migrate', path: away }, {})).ok, true);
  assert.deepEqual(fs.readdirSync(away), [storage.id]);
  assert.deepEqual(core.readCoworkFilesPointer(userData).previous, [docs]);
  assert.equal((await policy.judgeFolder(path.join(docs, storage.id), { ...opts, vouched: true })).kind, 'session_storage', 'the old copy stays protected');
  // Once the old copy is gone, the previous root leaves the pointer at the next Change.
  fs.rmSync(path.join(docs, storage.id), { recursive: true });
  assert.equal((await settingsService(userData, home).run({ op: 'files-migrate', path: path.join(home, 'Third') }, {})).ok, true);
  assert.deepEqual(core.readCoworkFilesPointer(userData).previous, [away]);
});

function vmFixture(t, extra = {}) {
  const dataDir = temp(t, 'cwvm-');
  const host = new EventEmitter(); host.sent = []; host.request = async (method, params) => { host.sent.push({ method, params }); return {}; }; host.stop = async () => {};
  const service = new CoworkSessions({ dataDir, host, provider: async () => ({ model: 'm', env: {} }), approveFolder: async cwd => cwd,
    approval: async () => ({ decision: 'decline' }), emit: () => {}, ...extra });
  return { dataDir, host, service };
}

test('#35 an approval dependency that throws still answers the runtime with a deny', async t => {
  for (const failure of [async () => { throw new Error('DeepSeek stopped.'); }, async () => undefined.start()]) {
    const { dataDir, host, service } = vmFixture(t, { approval: failure });
    const id = 'cw-00000000-0000-4000-8000-000000000035', turn = { id: 'turn-1', items: [], status: 'inProgress' };
    const row = { engine: COWORK_ENGINE, model: 'm', instructions: '', thread: { id, cwd: dataDir, turns: [turn], updatedAt: 0 } };
    service.rows.set(id, row); service.live.set(id, { row, turn, streams: new Map(), blocks: new Map(), cancelled: false, permissionMode: 'default', outputs: [], launch: {} });
    for (const request of [{ tool_name: 'Bash', input: { command: 'ls' }, tool_use_id: 'a' },
      { tool_name: 'AskUserQuestion', input: { questions: [{ question: 'Which?', options: [] }] }, tool_use_id: 'b' }]) {
      host.sent.length = 0;
      host.emit('event', { event: 'approval', id: `${id}:${request.tool_use_id}`, sessionId: id, turnId: 'turn-1', request: { subtype: 'can_use_tool', ...request } });
      await new Promise(resolve => setTimeout(resolve, 20));
      assert.deepEqual(host.sent.filter(entry => entry.method === 'approval').map(entry => entry.params.response.behavior), ['deny'], request.tool_name);
    }
    assert.equal(service.approvals.size, 0);
  }
});

test('#39 the VM never mounts the app’s data, Cowork storage or a folder holding protected locations', async t => {
  const base = temp(t, 'cw39-'), home = path.join(base, 'Users', 'me'), userData = path.join(home, 'Library', 'Application Support', 'App');
  const project = path.join(home, 'Documents', 'proj');
  for (const dir of [path.join(home, '.ssh'), project, userData]) fs.mkdirSync(dir, { recursive: true });
  const refusal = dir => policy.vmMountRefusal(dir, { userData, home, platform: 'darwin' });
  assert.equal(await refusal(project), null);
  assert.equal((await refusal(home)).kind, 'protected_inside');
  assert.equal((await refusal(userData)).kind, 'user_data');
  assert.equal((await refusal(path.join(home, '.ssh'))).kind, 'protected_path');
  // thread/start refuses before a session exists; guestWorkspace refuses at every launch.
  const host = new EventEmitter(); host.request = async () => ({});
  const service = new CoworkSessions({ dataDir: userData, host, provider: async () => ({ model: 'm' }), approveFolder: async cwd => cwd, approval: async () => null, emit: () => {},
    mountRefusal: (dir, options) => policy.vmMountRefusal(dir, { ...options, home, platform: 'darwin' }) });
  await assert.rejects(service.request('thread/start', { cwd: home }), /protected locations/);
  await assert.rejects(service.request('thread/start', { cwd: userData }), /application data/);
  assert.deepEqual(fs.existsSync(path.join(userData, 'cowork-runtime', 'threads')) ? fs.readdirSync(path.join(userData, 'cowork-runtime', 'threads')) : [], []);
  assert.equal((await service.request('thread/start', { cwd: project })).cwd, project);
  const mountRefusal = (dir, options) => policy.vmMountRefusal(dir, { ...options, home, platform: 'darwin' });
  await assert.rejects(guestWorkspace({ dataDir: userData, sessionId: 'cw-test', cwd: home, mountRefusal }), /protected locations/);
  await assert.rejects(guestWorkspace({ dataDir: userData, sessionId: 'cw-test', cwd: userData, mountRefusal }), /application data/);
  assert.equal((await guestWorkspace({ dataDir: userData, sessionId: 'cw-test', cwd: project, mountRefusal })).additionalMounts.work.mode, 'rwd');
});

test('#40 a VM session whose thread file is missing, corrupt or not Cowork’s still deletes, with its CLI state', async t => {
  for (const content of [null, '', '{"engine":', 'null', '{"engine":"cowork-vm"}', '{"engine":"other","thread":{"id":"x","turns":[]}}']) {
    const { dataDir, service } = vmFixture(t);
    const id = 'cw-00000000-0000-4000-8000-000000000040', file = path.join(dataDir, 'cowork-runtime', 'threads', `${id}.json`);
    const state = path.join(dataDir, 'cowork-runtime', 'sessions', id, '.claude');
    fs.mkdirSync(path.dirname(file), { recursive: true }); fs.mkdirSync(state, { recursive: true });
    if (content !== null) fs.writeFileSync(file, content);
    assert.deepEqual(await service.request('thread/delete', { threadId: id }), {}, JSON.stringify(content));
    assert.equal(fs.existsSync(file), false); assert.equal(fs.existsSync(path.dirname(state)), false);
    // Reading it still says it can't be read (not a raw TypeError).
    if (content === 'null') { fs.writeFileSync(file, 'null'); assert.throws(() => service.load(id), /ownership does not match/); }
  }
  const { service } = vmFixture(t);
  await assert.rejects(service.request('thread/delete', { threadId: '../escape' }), /Invalid Cowork session/);
});

test('#36 the delete guard sees other spellings of a connected folder and git clean', async t => {
  const base = temp(t, 'cw36-'), real = path.join(base, 'real', 'folder'), alias = path.join(base, 'alias');
  fs.mkdirSync(path.join(real, 'x'), { recursive: true }); fs.symlinkSync(path.join(base, 'real'), alias);
  const lexical = path.join(alias, 'folder');
  const denied = (command, cwd, allowed = () => false) => deniedDelete(commandDeleteTargets(command, cwd), { grants: [real], allowed });
  assert.equal(denied(`rm -rf ${real}/x`, base)?.folder, real, 'control');
  assert.equal(denied(`rm -rf ${lexical}/x`, base)?.folder, real);
  assert.equal(denied('rm -rf x', lexical)?.folder, real);
  assert.equal(denied(`cd ${lexical} && rm -rf x`, base)?.folder, real);
  assert.equal(denied(`rm -rf ${alias}`, base)?.folder, real, 'a link above the folder holds it');
  for (const command of ['git clean -fdx', `git -C ${real} clean -fd`, 'git clean -f -- x', 'git clean -fd -e keep']) assert.equal(denied(command, real)?.folder, real, command);
  assert.equal(denied('git clean -fdn', real), null, 'a dry run deletes nothing');
  assert.equal(denied(`git -C ${base} clean -fd`, base)?.folder, real, 'cleaning above the folder');
  assert.equal(denied(`rm -rf ${base}/other`, base), null, 'outside the folder');
  // Allowed deletes are recognised in either spelling (agent-tools/cowork.mjs deleteAllowed takes the real one).
  const userData = path.join(base, 'App'); fs.mkdirSync(userData);
  const storage = await core.createCoworkStorage(userData);
  const meta = { surface: 'cowork', engine: 'local-core', cowork: { storage: storage.id, folders: [real], deleteFolders: [real] } };
  assert.equal(denied(`rm -rf ${lexical}/x`, base, file => deleteAllowed(meta, file, { userData })), null);
  // The guard as main.cjs wires it.
  const guard = createCoworkDeleteGuard({ meta: id => id === 'cw' ? { ...meta, cowork: { ...meta.cowork, deleteFolders: [] } } : null,
    grants: m => policy.sessionGrants(m, { userData }), allowed: (m, file) => deleteAllowed(m, file, { userData }) });
  const answered = [];
  assert.equal(guard.receive({ kind: 'request', id: '1', method: 'item/commandExecution/requestApproval', params: { threadId: 'cw', command: 'git clean -fdx', cwd: lexical },
    bridgeApproval: { connectionId: 'c', instanceId: '1' } }, {}, (_owner, answer) => { answered.push(answer.decision); return { ok: true }; }), true);
  assert.deepEqual(answered, ['decline']);
});

test('#37 a link inside a connected folder that leads out of it is not "connected": it is judged and approved like any folder', async t => {
  const base = temp(t, 'cw37-'), userData = path.join(base, 'App'), grant = path.join(base, 'grant'), outside = path.join(base, 'outside');
  for (const dir of [userData, grant, outside, path.join(grant, 'sub')]) fs.mkdirSync(dir, { recursive: true });
  fs.symlinkSync(outside, path.join(grant, 'link')); fs.symlinkSync(path.join(grant, 'sub'), path.join(grant, 'inner-link'));
  const storage = await core.createCoworkStorage(userData);
  let meta = { surface: 'cowork', engine: 'local-core', cowork: { storage: storage.id, folders: [grant] } };
  assert.equal(policy.folderMountSatisfied(meta, path.join(grant, 'link'), { userData }), false);
  assert.equal(policy.folderMountSatisfied(meta, path.join(grant, 'link', 'new-file.txt'), { userData }), false);
  assert.equal(policy.folderMountSatisfied(meta, path.join(grant, 'inner-link'), { userData }), true, 'a link that stays inside is covered');
  assert.equal(policy.folderMountSatisfied(meta, path.join(grant, 'sub', 'not-yet'), { userData }), true);
  const tool = tools.find(entry => entry.name === 'request_cowork_directory');
  const asked = [];
  const ctx = { cowork: { meta: () => meta, userData, update: change => { meta = change(meta); }, approveRoot: () => {}, trusted: async () => false, pickFolder: async () => null, t: text => text },
    requestApproval: async request => { asked.push(request.detail); return true; } };
  const result = await tool.handler({ path: path.join(grant, 'link') }, ctx);
  assert.deepEqual(asked, [outside], 'the card names the real folder');
  assert.match(result.content[0].text, new RegExp(`^Folder connected: ${outside.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`));
  assert.deepEqual(meta.cowork.folders, [grant, outside]);
});
