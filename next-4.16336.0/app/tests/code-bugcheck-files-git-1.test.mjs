// code-bugcheck-20261208 files-git-1: an edit that keeps a file's line counts (the same line changed again, a typo fixed
// in a new file) still moves the Changes panel's change key (main.jsx gitChangeKey over git-status fileDetails' stamp),
// so the panel re-reads the diff instead of showing the old one.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { repo, write, commit } from './code-bugcheck-files-git-common.mjs';
const { workspaceGitStatus } = createRequire(import.meta.url)('../electron/git-status.cjs');

const main = fs.readFileSync(new URL('../src/main.jsx', import.meta.url), 'utf8');
const source = main.slice(main.indexOf('function gitChangeKey(status) {'), main.indexOf('function sameGitStatus('));
const gitChangeKey = new Function(`${source}\nreturn gitChangeKey;`)();
const pause = () => new Promise((resolve) => setTimeout(resolve, 30));

test('same-count edits to a tracked and a new file change the key', async (t) => {
  const cwd = await repo(t);
  await write(cwd, 'config.js', 'export const timeout = 1000;\n'); await commit(cwd);
  await write(cwd, 'config.js', 'export const timeout = 5000;\n');
  await write(cwd, 'helper.js', 'return a - b;\n');
  const first = await workspaceGitStatus(cwd);
  await pause();
  await write(cwd, 'config.js', 'export const timeout = 30000;\n');
  await write(cwd, 'helper.js', 'return a + b;\n');
  const second = await workspaceGitStatus(cwd);
  assert.deepEqual(second.fileDetails.map((file) => [file.path, file.added, file.removed]), first.fileDetails.map((file) => [file.path, file.added, file.removed]), 'the counts are the same');
  assert.notEqual(gitChangeKey(second), gitChangeKey(first));
  // A poll with nothing changed keeps the key (no needless diff re-read).
  assert.equal(gitChangeKey(await workspaceGitStatus(cwd)), gitChangeKey(second));
});
