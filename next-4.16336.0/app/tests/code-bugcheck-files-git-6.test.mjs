// code-bugcheck-20261208 files-git-6: a file in the diff base that the index no longer tracks, with an untracked file in
// its place (`git rm --cached`, or deleted on the branch and made again), is one modified file everywhere: the status
// counts, the budgeted diff the renderer reads, the unbudgeted diff and the per-file patch.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { repo, write, commit, git } from './code-bugcheck-files-git-common.mjs';
const { workspaceGitStatus, workspaceGitDiff, workspaceGitFilePatch } = createRequire(import.meta.url)('../electron/git-status.cjs');
const BUDGET = { includePatches: false, inlinePatchesMaxChangedLines: 20000 };

async function check(cwd, scope) {
  const status = await workspaceGitStatus(cwd);
  assert.deepEqual([status.files, status.added, status.removed], [1, 1, 1], `${scope}: status`);
  const budgeted = await workspaceGitDiff(cwd, { scope, completeContext: true, ...BUDGET });
  assert.deepEqual(budgeted.files.map((file) => [file.filename, file.status, file.additions, file.deletions]), [['a.txt', 'modified', 1, 1]], `${scope}: files`);
  assert.match(budgeted.patch, /^diff --git a\/a\.txt b\/a\.txt\n/m);
  assert.match(budgeted.patch, /^\+two$/m);
  assert.match(budgeted.patch, /^-one$/m);
  assert.doesNotMatch(budgeted.patch, /deleted file mode|a\/-/);
  assert.equal((budgeted.patch.match(/^diff --git /gm) || []).length, 1);
  const whole = await workspaceGitDiff(cwd, { scope });
  assert.equal((whole.match(/^diff --git /gm) || []).length, 1, `${scope}: one file in the full diff`);
  assert.match(whole, /^\+two$/m);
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
});
