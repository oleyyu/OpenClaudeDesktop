// v0.1 fix group A1 (F5, backend): more than 10000 untracked files (node_modules before .gitignore) collapse to their
// directories instead of failing the whole status / diff. Ported from 0.3 code-bugcheck-files-git-2.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createRequire } from 'node:module';
const { workspaceGitStatus, workspaceGitDiff } = createRequire(import.meta.url)('../electron/git-status.cjs');

const execute = promisify(execFile);
const git = (cwd, args) => execute('git', ['-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', ...args], {
  cwd, encoding: 'utf8', timeout: 20000, env: { ...process.env, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null' } });
async function repo(t) {
  const cwd = await fs.mkdtemp(path.join(os.tmpdir(), 'v01-a1-git-'));
  t.after(() => fs.rm(cwd, { recursive: true, force: true }));
  await git(cwd, ['init', '-q', '-b', 'main']);
  return cwd;
}
async function write(cwd, name, text) {
  await fs.mkdir(path.dirname(path.join(cwd, name)), { recursive: true });
  await fs.writeFile(path.join(cwd, name), text);
}
async function commit(cwd, message = 'base') { await git(cwd, ['add', '--all']); await git(cwd, ['commit', '-qm', message]); }

test('F5: a workspace with 10001 untracked files still reports its tracked change', { timeout: 120000 }, async (t) => {
  const cwd = await repo(t);
  await write(cwd, 'app.py', 'print(1)\n'); await commit(cwd);
  await write(cwd, 'app.py', 'print(2)\n');
  for (let dir = 0; dir < 101; dir++) {
    const folder = path.join(cwd, 'node_modules', `pkg${dir}`);
    await fs.mkdir(folder, { recursive: true });
    await Promise.all(Array.from({ length: 100 }, (_, at) => fs.writeFile(path.join(folder, `f${at}.js`), 'x\n')));
  }
  await write(cwd, 'node_modules/extra.js', 'x\n');
  const status = await workspaceGitStatus(cwd);
  assert.equal(status.untrackedCollapsed, true);
  assert.deepEqual(status.fileDetails.map((file) => [file.path, file.added, file.removed]).sort(), [['app.py', 1, 1], ['node_modules/', 0, 0]]);
  for (const scope of ['branch', 'uncommitted']) {
    const diff = await workspaceGitDiff(cwd, { scope, completeContext: true, includePatches: false, inlinePatchesMaxChangedLines: 20000 });
    assert.deepEqual(diff.files.map((file) => [file.filename, file.status]), [['app.py', 'modified']], scope);
    assert.match(diff.patch, /\+print\(2\)/);
  }
});

test('F5: a workspace under the limit lists untracked files one by one and is not marked collapsed', async (t) => {
  const cwd = await repo(t);
  await write(cwd, 'app.py', 'print(1)\n'); await commit(cwd);
  await write(cwd, 'lib/a.js', 'x\n'); await write(cwd, 'lib/b.js', 'y\n');
  const status = await workspaceGitStatus(cwd);
  assert.equal(status.untrackedCollapsed, undefined);
  assert.deepEqual(status.fileDetails.map((file) => file.path).sort(), ['lib/a.js', 'lib/b.js']);
});
