// code-bugcheck-20261208 files-git-2: more than 10000 untracked files (node_modules before .gitignore) collapse to their
// directories instead of failing the whole status / diff; and a status read that keeps failing raises the composer's
// error card once, not on every 10s poll.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
import { repo, write, commit } from './code-bugcheck-files-git-common.mjs';
const { workspaceGitStatus, workspaceGitDiff } = createRequire(import.meta.url)('../electron/git-status.cjs');

test('a workspace with 10001 untracked files still reports its tracked change', { timeout: 120000 }, async (t) => {
  const cwd = await repo(t);
  await write(cwd, 'app.py', 'print(1)\n'); await commit(cwd);
  await write(cwd, 'app.py', 'print(2)\n');
  for (let dir = 0; dir < 101; dir++) {
    const folder = path.join(cwd, 'node_modules', `pkg${dir}`);
    await fsp.mkdir(folder, { recursive: true });
    await Promise.all(Array.from({ length: 100 }, (_, at) => fsp.writeFile(path.join(folder, `f${at}.js`), 'x\n')));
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

test('main.jsx raises the status read error card once per message', () => {
  const main = fs.readFileSync(new URL('../src/main.jsx', import.meta.url), 'utf8');
  const effect = main.slice(main.indexOf('call("workspace-git-status", { cwd: workdir, sessionId: current })'), main.indexOf('.finally(() => { inFlight = false; });'));
  assert.match(effect, /if \(gitErrorShown\.current !== message\) \{ gitErrorShown\.current = message; setError\(message\); \}/);
  assert.match(effect, /\.then\(result => \{ if \(live\) \{ gitErrorShown\.current = "";/);
  assert.equal((effect.match(/setError\(/g) || []).length, 1);
});
