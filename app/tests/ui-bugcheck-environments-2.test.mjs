// ui-bugcheck-20261209 environments-2: Worktree sessions each got their own sidebar project group named after the worktree
// folder (repo-mxfjvh46, …) instead of sitting under the repository they were cut from. main.cjs records the repository in
// sessionMetadata[id].originCwd (thread/start: worktreeOrigins), but frame-sidebar-nav-host.jsx officialLocalSession took
// originCwd from the core thread (which only has cwd = the worktree), and the official nav groups and names rows by
// `originCwd || cwd` (generated/frame-sidebar-nav/shared-39.mjs). officialLocalSession now reads meta.originCwd first.
// Real module through Vite SSR.
import './support/official-dom-at-load.mjs';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';

const app = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let server, NavHost;
before(async () => {
  server = await createServer({ configFile: false, root: app, plugins: [react()], server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom', logLevel: 'error' });
  await server.ssrLoadModule('/src/frame-sidebar-host.jsx');
  NavHost = await server.ssrLoadModule('/src/frame-sidebar-nav-host.jsx');
});
after(async () => { await server?.close(); });

const repo = '/ws/repo';
const wt = (n) => `${repo}/.code/worktrees/repo-wt${n}`;
const thread = (id, cwd) => ({ id, cwd, name: id, createdAt: 1700000000, updatedAt: 1700000100 });
// shared-39: the row's project is `e.originCwd || e.cwd`.
const projectOf = (record) => record.originCwd || record.cwd;

test('worktree sessions carry the repository from their metadata as originCwd, so they group under it', () => {
  const metadata = { w1: { surface: 'code', originCwd: repo }, w2: { surface: 'code', originCwd: repo }, w3: { surface: 'code', originCwd: repo }, plain: { surface: 'code' } };
  const threads = [thread('w1', wt(1)), thread('w2', wt(2)), thread('w3', wt(3)), thread('plain', repo)];
  const records = threads.map((t) => NavHost.officialLocalSession(t, metadata[t.id], {}));
  for (const record of records.slice(0, 3)) {
    assert.equal(record.originCwd, repo);
    assert.notEqual(record.cwd, record.originCwd, 'the row still opens in its worktree folder');
  }
  assert.equal(records[3].originCwd, repo);
  assert.equal(records[3].cwd, repo);
  assert.deepEqual([...new Set(records.map(projectOf))], [repo], 'one project group: the repository');
});

test('a session without metadata originCwd keeps its own folder (thread originCwd, else cwd)', () => {
  assert.equal(NavHost.officialLocalSession(thread('a', '/ws/other')).originCwd, '/ws/other');
  assert.equal(NavHost.officialLocalSession(thread('b', '/ws/other'), {}).originCwd, '/ws/other');
  assert.equal(NavHost.officialLocalSession({ ...thread('c', wt(1)), originCwd: repo }, {}).originCwd, repo);
});
