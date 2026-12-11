// v0.1 fix G4 (port of next-4.16336.0 cowork-runtime-bugcheck-20261206 #36): the Cowork delete guard declines a delete
// in a connected folder that lacks delete permission before any card shows. It missed `git clean` and paths spelled
// through a link (a symlinked parent, macOS /var → /private/var and /tmp → /private/tmp), so those reached the user as an
// ordinary command card (or a scheduled run's remembered rule) instead of going through allow_cowork_file_delete.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import * as core from '../electron/cowork-runtime/core-cowork.mjs';
import * as policy from '../electron/cowork-runtime/folder-policy.mjs';
import { createCoworkDeleteGuard, commandDeleteTargets, deniedDelete } from '../electron/cowork-runtime/approval-policy.mjs';
import { deleteAllowed } from '../electron/agent-tools/cowork.mjs';

const temp = (t, name) => { const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), name))); t.after(() => fs.rmSync(dir, { recursive: true, force: true })); return dir; };

test('#36 the delete guard sees other spellings of a connected folder and git clean', async t => {
  const base = temp(t, 'v01g4-'), real = path.join(base, 'real', 'folder'), alias = path.join(base, 'alias');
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
  assert.equal(denied('git clean --dry-run -fd', real), null, 'a dry run deletes nothing');
  assert.equal(denied(`git -C ${base} clean -fd`, base)?.folder, real, 'cleaning above the folder');
  assert.equal(denied(`rm -rf ${base}/other`, base), null, 'outside the folder');
  // Allowed deletes are recognised in either spelling (agent-tools/cowork.mjs deleteAllowed takes the real one).
  const userData = path.join(base, 'App'); fs.mkdirSync(userData);
  const storage = await core.createCoworkStorage(userData);
  const meta = { surface: 'cowork', engine: 'local-core', cowork: { storage: storage.id, folders: [real], deleteFolders: [real] } };
  assert.equal(denied(`rm -rf ${lexical}/x`, base, file => deleteAllowed(meta, file, { userData })), null);
  // The guard as main.cjs wires it: declined before any card.
  const guard = createCoworkDeleteGuard({ meta: id => id === 'cw' ? { ...meta, cowork: { ...meta.cowork, deleteFolders: [] } } : null,
    grants: m => policy.sessionGrants(m, { userData }), allowed: (m, file) => deleteAllowed(m, file, { userData }) });
  const answered = [];
  assert.equal(guard.receive({ kind: 'request', id: '1', method: 'item/commandExecution/requestApproval', params: { threadId: 'cw', command: 'git clean -fdx', cwd: lexical },
    bridgeApproval: { connectionId: 'c', instanceId: '1' } }, {}, (_owner, answer) => { answered.push(answer.decision); return { ok: true }; }), true);
  assert.deepEqual(answered, ['decline']);
});

test('#36 macOS /var and /tmp spellings of a folder recorded under /private', () => {
  // The folder picker records the real path (folder-policy judgeFolder); the model may type the /var or /tmp spelling.
  const links = { '/var': '/private/var', '/tmp': '/private/tmp' };
  const realpath = file => {
    for (const [link, target] of Object.entries(links)) if (file === link || file.startsWith(`${link}/`)) return target + file.slice(link.length);
    return file;
  };
  const grants = ['/private/var/folders/ab/work', '/private/tmp/project'];
  const denied = (command, cwd) => deniedDelete(commandDeleteTargets(command, cwd, { home: '/Users/me' }), { grants, realpath });
  assert.equal(denied('rm -rf /var/folders/ab/work/build', '/Users/me')?.folder, '/private/var/folders/ab/work');
  assert.equal(denied('rm -rf /tmp/project/dist', '/Users/me')?.folder, '/private/tmp/project');
  assert.equal(denied('git clean -fdx', '/tmp/project')?.folder, '/private/tmp/project');
  assert.equal(denied('rm -rf /tmp', '/Users/me')?.folder, '/private/tmp/project', 'a link above the folder holds it');
  assert.equal(denied('rm -rf /tmp/other', '/Users/me'), null, 'outside every folder');
});
