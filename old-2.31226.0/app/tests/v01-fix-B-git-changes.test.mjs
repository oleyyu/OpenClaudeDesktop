// v0.1 fix group B (F5 renderer part, F18), ported from v0.3 code-bugcheck-files-git-1/-2.
// F5: a status read that keeps failing (every 10s poll while a turn runs) raises the composer's error card once per
// message, not on every poll. F18: the Changes pane's change key carries each file's content stamp, so an edit that
// keeps the line counts still re-reads the diff.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createRequire } from 'node:module';
const { workspaceGitStatus } = createRequire(import.meta.url)('../electron/git-status.cjs');

const main = fs.readFileSync(new URL('../src/main.jsx', import.meta.url), 'utf8');
const keySource = main.slice(main.indexOf('function gitChangeKey(status) {'), main.indexOf('function sameGitStatus('));
const gitChangeKey = new Function(`${keySource}\nreturn gitChangeKey;`)();

test('F5: main.jsx raises the status read error card once per message', () => {
  const effect = main.slice(main.indexOf('call("workspace-git-status", { cwd: workdir, sessionId: current })'), main.indexOf('.finally(() => { inFlight = false; });'));
  assert.match(effect, /if \(gitErrorShown\.current !== message\) \{ gitErrorShown\.current = message; setError\(message\); \}/);
  assert.match(effect, /\.then\(result => \{ if \(live\) \{ gitErrorShown\.current = "";/);
  assert.equal((effect.match(/setError\(/g) || []).length, 1);
  // A session / folder switch forgets the shown message, so the new session's first failure is raised again.
  const reset = main.slice(main.indexOf('setGitStatus(null);'), main.indexOf('}, [current, workdir]);'));
  assert.match(reset, /gitErrorShown\.current = "";/);
});

test('F5: the de-duplicated catch raises a repeated failure once and a new one again', () => {
  const effect = main.slice(main.indexOf('call("workspace-git-status", { cwd: workdir, sessionId: current })'), main.indexOf('.finally(() => { inFlight = false; });'));
  const onError = effect.slice(effect.indexOf('.catch(reason => '), effect.lastIndexOf(')')).replace(/^\.catch\(/, '');
  const raised = [], gitErrorShown = { current: '' };
  const handler = new Function('live', 't', 'setGitStatusError', 'gitErrorShown', 'setError', 'refreshedDiff', `return (${onError});`)(
    true, (text, values) => text.replace('{reason}', values.reason), () => {}, gitErrorShown, (message) => raised.push(message), () => {});
  for (let poll = 0; poll < 3; poll++) handler(new Error('Workspace has too many changed files to inspect.'));
  assert.deepEqual(raised, ['Could not read repository changes: Workspace has too many changed files to inspect.']);
  handler(new Error('other'));
  assert.equal(raised.length, 2, 'a different failure is raised');
});

const status = (stamp) => ({ isRepo: true, cwd: '/r', diffBase: 'abc', headSha: 'abc', workingTreeDirty: true, hasChanges: true, added: 1, removed: 1, files: 1,
  untrackedCount: 0, binaryFiles: 0, fileDetails: [{ path: 'config.js', indexStatus: ' ', worktreeStatus: 'M', untracked: false, binary: false, added: 1, removed: 1, ...(stamp === undefined ? {} : { stamp }) }] });

test('F18: gitChangeKey moves with a file stamp and stays put without a change', () => {
  assert.notEqual(gitChangeKey(status('29:1000')), gitChangeKey(status('30:2000')), 'same counts, new content');
  assert.equal(gitChangeKey(status('29:1000')), gitChangeKey(status('29:1000')));
  assert.equal(gitChangeKey(status(undefined)), gitChangeKey(status(null)), 'a status without stamps keys as before');
  assert.equal(gitChangeKey({ isRepo: false }), '');
});

// End to end over a real repository: needs git-status.cjs to report fileDetails[].stamp (`${size}:${mtimeMs}` of the
// working-tree file, v0.3 git-status.cjs computeWorkspaceGitStatus). Skipped while the backend has no stamp.
const execute = promisify(execFile);
const git = (cwd, args) => execute('git', ['-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', ...args], {
  cwd, encoding: 'utf8', timeout: 20000, env: { ...process.env, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null' } });
test('F18: same-count edits to a tracked and a new file change the key (git-status stamp)', async (t) => {
  const cwd = await fsp.mkdtemp(path.join(os.tmpdir(), 'v01-fix-b-git-'));
  t.after(() => fsp.rm(cwd, { recursive: true, force: true }));
  await git(cwd, ['init', '-q', '-b', 'main']);
  await fsp.writeFile(path.join(cwd, 'config.js'), 'export const timeout = 1000;\n');
  await git(cwd, ['add', '--all']); await git(cwd, ['commit', '-qm', 'base']);
  await fsp.writeFile(path.join(cwd, 'config.js'), 'export const timeout = 5000;\n');
  await fsp.writeFile(path.join(cwd, 'helper.js'), 'return a - b;\n');
  const first = await workspaceGitStatus(cwd);
  if (!first.fileDetails.every((file) => 'stamp' in file)) { t.skip('git-status.cjs reports no fileDetails stamp yet'); return; }
  await new Promise((resolve) => setTimeout(resolve, 30));
  await fsp.writeFile(path.join(cwd, 'config.js'), 'export const timeout = 30000;\n');
  await fsp.writeFile(path.join(cwd, 'helper.js'), 'return a + b;\n');
  const second = await workspaceGitStatus(cwd);
  assert.deepEqual(second.fileDetails.map((file) => [file.path, file.added, file.removed]), first.fileDetails.map((file) => [file.path, file.added, file.removed]));
  assert.notEqual(gitChangeKey(second), gitChangeKey(first));
  assert.equal(gitChangeKey(await workspaceGitStatus(cwd)), gitChangeKey(second));
});
