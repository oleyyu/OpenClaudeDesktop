// OpenCode 2.x "Code only" (harness/packages/opencode-bridge/src/v2/restore-files.js): plan from the assistant messages'
// snapshots, dry run, the new-files refusal, and stage → clear → write back, against a fake v2 API that behaves as
// session/revert.ts does (stage restores the snapshot and hides messages; clear puts the files back as they were).
// Runs in a throwaway folder under the OS temp dir; no OpenCode process.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { gitWorktreeRoot, restoreFilesV2, restorePlan } from '../../harness/packages/opencode-bridge/src/v2/restore-files.js';

function repo() {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'rewind-oc-')));
  fs.mkdirSync(path.join(root, '.git'));
  fs.mkdirSync(path.join(root, 'src'));
  return root;
}
const MESSAGES = [
  { id: 'u1', type: 'user' },
  { id: 'a1', type: 'assistant', snapshot: { start: 's0', end: 's1', files: ['src/early.js'] } },
  { id: 'u2', type: 'user' },
  { id: 'a2', type: 'assistant', snapshot: { start: 's1', end: 's2', files: ['src/a.js', 'src/new.js'] } },
  { id: 'a3', type: 'assistant', snapshot: { start: 's2', end: 's3', files: ['src/a.js'] } },
  { id: 'a4', type: 'assistant' },
];

// The fake API: `before` is what the snapshot has for each file at the boundary (null: absent).
function fakeApi(root, before, { openRevert = false } = {}) {
  const calls = [];
  let saved = null;
  return {
    calls,
    async get(url) { calls.push(['GET', url]); return { id: 'ses', ...(openRevert ? { revert: { messageID: 'x' } } : {}) }; },
    async post(url, body) {
      calls.push(['POST', url, body]);
      saved = {};
      const files = [];
      for (const [file, content] of Object.entries(before)) {
        const full = path.join(root, file);
        saved[file] = fs.existsSync(full) ? fs.readFileSync(full, 'utf8') : null;
        if (content === null) fs.rmSync(full, { force: true }); else fs.writeFileSync(full, content);
        files.push({ file });
      }
      return { messageID: body.messageID, files };
    },
    async delete(url) {
      calls.push(['DELETE', url]);
      for (const [file, content] of Object.entries(saved ?? {})) {
        const full = path.join(root, file);
        if (content === null) fs.rmSync(full, { force: true }); else fs.writeFileSync(full, content);
      }
      return null;
    },
  };
}
const readMessages = async () => MESSAGES;

test('restorePlan: the files of every assistant snapshot after the boundary, once, in order', () => {
  assert.deepEqual(restorePlan(MESSAGES, 'u2'), ['src/a.js', 'src/new.js']);
  assert.deepEqual(restorePlan(MESSAGES, 'u1'), ['src/early.js', 'src/a.js', 'src/new.js']);
  assert.equal(restorePlan(MESSAGES, 'missing'), null);
});

test('gitWorktreeRoot: the folder holding .git, from a subfolder; none outside a repository', () => {
  const root = repo();
  assert.equal(gitWorktreeRoot(path.join(root, 'src')), root);
  const bare = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'rewind-nogit-')));
  // The temp dir itself is not inside a repository on a normal machine; skip the assertion when it is.
  if (!gitWorktreeRoot(path.dirname(bare))) assert.equal(gitWorktreeRoot(bare), null);
});

test('dry run lists absolute paths and changes nothing', async () => {
  const root = repo();
  const api = fakeApi(root, {});
  const result = await restoreFilesV2({ api, readMessages, sessionID: 'ses', messageID: 'u2', cwd: path.join(root, 'src'), dryRun: true });
  assert.deepEqual(result, { files: [path.join(root, 'src/a.js'), path.join(root, 'src/new.js')] });
  assert.equal(api.calls.length, 0);
});

test('a planned file the user was not shown refuses before anything is touched, new ones first', async () => {
  const root = repo();
  const api = fakeApi(root, {});
  const result = await restoreFilesV2({ api, readMessages, sessionID: 'ses', messageID: 'u2', cwd: root, expectedFiles: [path.join(root, 'src/a.js')] });
  assert.deepEqual(result, { refused: 'newFiles', files: [path.join(root, 'src/new.js'), path.join(root, 'src/a.js')] });
  assert.equal(api.calls.length, 0);
});

test('restore: stage, read what it wrote, clear, write it back — the files end restored and the revert is cleared', async () => {
  const root = repo();
  fs.writeFileSync(path.join(root, 'src/a.js'), 'agent edit\n');
  fs.writeFileSync(path.join(root, 'src/new.js'), 'agent created\n');
  const api = fakeApi(root, { 'src/a.js': 'original\n', 'src/new.js': null });
  const files = [path.join(root, 'src/a.js'), path.join(root, 'src/new.js')];
  const result = await restoreFilesV2({ api, readMessages, sessionID: 'ses', messageID: 'u2', cwd: root, expectedFiles: files });
  assert.deepEqual(result, { files, restored: files });
  assert.deepEqual(api.calls.map(([method, url, body]) => [method, url, body]), [
    ['GET', '/api/session/ses', undefined],
    ['POST', '/api/session/ses/revert/stage', { messageID: 'u2', files: true }],
    ['DELETE', '/api/session/ses/revert', undefined],
  ]);
  assert.equal(fs.readFileSync(path.join(root, 'src/a.js'), 'utf8'), 'original\n');
  assert.equal(fs.existsSync(path.join(root, 'src/new.js')), false);
});

test('an open revert on the session refuses; outside a repository the plan is empty', async () => {
  const root = repo();
  await assert.rejects(restoreFilesV2({ api: fakeApi(root, {}, { openRevert: true }), readMessages, sessionID: 'ses', messageID: 'u2', cwd: root }), /still open/);
  assert.deepEqual(await restoreFilesV2({ api: fakeApi(root, {}), readMessages, sessionID: 'ses', messageID: 'u2', cwd: '/nonexistent-folder-for-test' }), { files: [] });
});

test('the bridge offers it on 2.x only, as codeDesktop/thread/restoreFiles', () => {
  const index = fs.readFileSync(new URL('../../harness/packages/opencode-bridge/src/index.js', import.meta.url), 'utf8');
  assert.match(index, /\.\.\.\(v2 \? \{ rewindCodeOnly: true \} : \{\}\),/);
  assert.match(index, /case 'codeDesktop\/thread\/restoreFiles':\n\s+if \(!this\.v2\) throw new RpcError\(METHOD_NOT_FOUND/);
  const session = fs.readFileSync(new URL('../../harness/packages/opencode-bridge/src/v2/session.js', import.meta.url), 'utf8');
  assert.match(session, /async restoreFilesV2\(params\) \{/);
});
