// v0.1 fix group G3 (git rm --cached; port of next-4.16336.0 code-bugcheck-files-git-6): a file in the diff base that
// the index no longer tracks, with an untracked file in its place (`git rm --cached`, or deleted on the branch and made
// again), is one modified file everywhere: the status counts, the budgeted diff the renderer reads, the unbudgeted diff
// and the per-file patch. Before, the status kept only the new file's +N (the deletion's −M was lost), the budgeted
// diff listed a deletion and hid the new content, and the full diff showed the file twice (deleted, then added).
// The round-1 F5 (untracked collapse) and F18 (per-file stamp) behavior stays.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createRequire } from 'node:module';
const { workspaceGitStatus, workspaceGitDiff, workspaceGitFilePatch } = createRequire(import.meta.url)('../electron/git-status.cjs');

const execute = promisify(execFile);
const git = (cwd, args) => execute('git', ['-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', ...args], {
  cwd, encoding: 'utf8', timeout: 20000, env: { ...process.env, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null' } });
async function repo(t) {
  const cwd = await fs.mkdtemp(path.join(os.tmpdir(), 'v01-g3-git-'));
  t.after(() => fs.rm(cwd, { recursive: true, force: true }));
  await git(cwd, ['init', '-q', '-b', 'main']);
  return cwd;
}
async function write(cwd, name, text) {
  await fs.mkdir(path.dirname(path.join(cwd, name)), { recursive: true });
  await fs.writeFile(path.join(cwd, name), text);
}
async function commit(cwd, message = 'base') { await git(cwd, ['add', '--all']); await git(cwd, ['commit', '-qm', message]); }
const BUDGET = { includePatches: false, inlinePatchesMaxChangedLines: 20000 };

async function check(cwd, scope) {
  const status = await workspaceGitStatus(cwd);
  assert.deepEqual([status.files, status.added, status.removed], [1, 1, 1], `${scope}: status`);
  assert.deepEqual(status.fileDetails.map((file) => [file.path, file.added, file.removed]), [['a.txt', 1, 1]]);
  assert.match(status.fileDetails[0].stamp, /^\d+:[\d.]+$/, 'F18: the row keeps its stamp');
  const budgeted = await workspaceGitDiff(cwd, { scope, completeContext: true, ...BUDGET });
  assert.deepEqual(budgeted.files.map((file) => [file.filename, file.status, file.additions, file.deletions]), [['a.txt', 'modified', 1, 1]], `${scope}: files`);
  assert.match(budgeted.patch, /^diff --git a\/a\.txt b\/a\.txt\n/m);
  assert.match(budgeted.patch, /^\+two$/m);
  assert.match(budgeted.patch, /^-one$/m);
  assert.doesNotMatch(budgeted.patch, /deleted file mode|a\/-/);
  assert.equal((budgeted.patch.match(/^diff --git /gm) || []).length, 1);
  const inline = await workspaceGitDiff(cwd, { scope, ...BUDGET });
  assert.equal((inline.patch.match(/^diff --git /gm) || []).length, 1, `${scope}: one file in the inline patch`);
  assert.match(inline.patch, /^\+two$/m);
  const whole = await workspaceGitDiff(cwd, { scope });
  assert.equal((whole.match(/^diff --git /gm) || []).length, 1, `${scope}: one file in the full diff`);
  assert.match(whole, /^\+two$/m);
  assert.doesNotMatch(whole, /deleted file mode|new file mode/);
  const single = await workspaceGitFilePatch(cwd, { filePath: 'a.txt', scope });
  assert.match(single, /^diff --git a\/a\.txt b\/a\.txt\n/); assert.match(single, /^\+two$/m); assert.doesNotMatch(single, /deleted file mode/);
}

test('git rm --cached, then an edit: a modified file in both working-tree scopes', async (t) => {
  const cwd = await repo(t);
  await write(cwd, 'a.txt', 'one\n'); await commit(cwd);
  await git(cwd, ['rm', '--cached', '-q', 'a.txt']);
  await write(cwd, 'a.txt', 'two\n');
  await check(cwd, 'uncommitted');
  await check(cwd, 'branch');
});

test('deleted on the branch, made again untracked: a modified file against the base', async (t) => {
  const cwd = await repo(t);
  await write(cwd, 'a.txt', 'one\n'); await commit(cwd);
  await git(cwd, ['update-ref', 'refs/remotes/origin/main', 'HEAD']);
  await git(cwd, ['checkout', '-q', '-b', 'feature']);
  await git(cwd, ['rm', '-q', 'a.txt']); await git(cwd, ['commit', '-qm', 'drop']);
  await write(cwd, 'a.txt', 'two\n');
  const status = await workspaceGitStatus(cwd);
  assert.deepEqual([status.files, status.added, status.removed], [1, 1, 1]);
  const budgeted = await workspaceGitDiff(cwd, { scope: 'branch', completeContext: true, ...BUDGET });
  assert.deepEqual(budgeted.files.map((file) => [file.filename, file.status]), [['a.txt', 'modified']]);
  assert.match(budgeted.patch, /^\+two$/m);
});

test('the same content put back reads as no change', async (t) => {
  const cwd = await repo(t);
  await write(cwd, 'a.txt', 'one\n'); await write(cwd, 'b.txt', 'b\n'); await commit(cwd);
  await git(cwd, ['rm', '--cached', '-q', 'a.txt']);
  await write(cwd, 'b.txt', 'b2\n');
  const budgeted = await workspaceGitDiff(cwd, { scope: 'uncommitted', completeContext: true, ...BUDGET });
  assert.deepEqual(budgeted.files.map((file) => file.filename), ['b.txt']);
  assert.doesNotMatch(budgeted.patch, /a\.txt/);
  const status = await workspaceGitStatus(cwd);
  assert.deepEqual(status.fileDetails.map((file) => file.path), ['b.txt']);
  assert.equal(status.workingTreeDirty, true, 'the index change still counts for Commit');
});

test('an untracked file that was never in the base is still a plain new file', async (t) => {
  const cwd = await repo(t);
  await write(cwd, 'a.txt', 'one\n'); await commit(cwd);
  await write(cwd, 'c.txt', 'c\n');
  const status = await workspaceGitStatus(cwd);
  assert.deepEqual(status.fileDetails.map((file) => [file.path, file.added, file.removed, file.untracked]), [['c.txt', 1, 0, true]]);
  const whole = await workspaceGitDiff(cwd, { scope: 'uncommitted' });
  assert.match(whole, /^new file mode 100644$/m);
});
