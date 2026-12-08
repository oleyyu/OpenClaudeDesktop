import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import { createLocalRoutines, isScratchCwd } from '../electron/local-routines.mjs';

// bugcheck-20261206 #41: a scheduled task saved without a folder runs in its scratch folder <userData>/scheduled-tasks/<id>.
// That folder is not the user's: the detail page shows no Folder row, the edit form starts with no folder, and removing a
// folder in Edit (folder: null) puts the task back in its scratch folder.
let server, adapters, form;
before(async () => {
  server = await createServer({ configFile: false, root: path.resolve(import.meta.dirname, '..'), plugins: [react()],
    server: { middlewareMode: true, hmr: false, ws: false, watch: null }, appType: 'custom', logLevel: 'error' });
  adapters = await server.ssrLoadModule('/src/source-routine-adapters.jsx');
  form = await server.ssrLoadModule('/src/source-routine-form-adapters.jsx');
});
after(async () => { await server?.close(); });

async function fixture(t) {
  const dataDir = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'routine-scratch-')));
  const picked = await fs.mkdtemp(path.join(os.tmpdir(), 'routine-picked-'));
  let state = [];
  const service = createLocalRoutines({ getState: () => state, commit: value => { state = structuredClone(value); }, dataDir,
    approveFolder: value => value, captureOptions: async (execution, previous) => ({ model: 'm', permission: 'ask', ...previous, ...execution }),
    launch: async () => {}, setTimer: () => 1, clearTimer: () => {} });
  t.after(async () => { service.dispose(); await fs.rm(dataDir, { recursive: true, force: true }); await fs.rm(picked, { recursive: true, force: true }); });
  const listed = async id => (await service.request({ action: 'list' })).find(task => task.id === id);
  return { service, dataDir, picked, listed, state: () => state };
}
const profile = { model: 'm', permission: 'ask' };
const formSave = (task, folders) => form.routineSaveRequest({ name: task.name, prompt: task.prompt, cronExpression: '0 9 * * *',
  userSelectedFolders: folders.length ? folders : undefined }, task, profile);

test('isScratchCwd matches only the scheduled-tasks folder under dataDir', () => {
  const dataDir = '/data';
  assert.equal(isScratchCwd({ cwd: '/data/scheduled-tasks/abc' }, dataDir), true);
  assert.equal(isScratchCwd({ cwd: '/data/scheduled-tasks-other/abc' }, dataDir), false);
  assert.equal(isScratchCwd({ cwd: '/work' }, dataDir), false);
  assert.equal(isScratchCwd({ cwd: '/data/scheduled-tasks/abc' }, null), false);
});

test('a task without a folder is listed as scratchFolder and shown with no folder', async t => {
  const f = await fixture(t);
  const created = await f.service.request({ action: 'create', name: 'No folder', prompt: 'do it', cron: '0 9 * * *' });
  assert.equal(created.cwd, path.join(f.dataDir, 'scheduled-tasks', created.id));
  assert.equal(created.scratchFolder, true);
  assert.equal(f.state()[0].scratchFolder, undefined, 'the flag is a view field, never stored');
  const task = await f.listed(created.id);
  assert.equal(task.scratchFolder, true);
  assert.equal(task.cwd, created.cwd, 'the stored cwd stays: runs work in it');
  assert.equal(adapters.sourceRoutine(task).cwd, undefined, 'no Folder row in the detail page');
  assert.deepEqual(adapters.routineSelectedFolders(task), [], 'the edit form starts with no folder');
  // Saving the edit form unchanged keeps the task in its scratch folder.
  const request = formSave(task, adapters.routineSelectedFolders(task));
  assert.equal(request.folder, null);
  const saved = await f.service.request(request);
  assert.equal(saved.cwd, created.cwd);
});

test('removing a chosen folder in Edit puts the task back in its scratch folder', async t => {
  const f = await fixture(t);
  const created = await f.service.request({ action: 'create', name: 'With folder', prompt: 'do it', cron: '0 9 * * *', folder: f.picked });
  let task = await f.listed(created.id);
  assert.equal(task.cwd, f.picked);
  assert.equal(task.scratchFolder, undefined);
  assert.equal(adapters.sourceRoutine(task).cwd, f.picked);
  assert.deepEqual(adapters.routineSelectedFolders(task), [f.picked]);
  // Unchanged folder: the request carries it and the cwd stays.
  assert.equal(formSave(task, [f.picked]).folder, f.picked);
  assert.equal((await f.service.request(formSave(task, [f.picked]))).cwd, f.picked);
  // Folder removed (c97b955f1 sends userSelectedFolders undefined): folder null → scratch folder.
  const removed = formSave(task, []);
  assert.equal(removed.folder, null);
  const saved = await f.service.request(removed);
  assert.equal(saved.cwd, path.join(f.dataDir, 'scheduled-tasks', created.id));
  assert.ok((await fs.stat(saved.cwd)).isDirectory());
  task = await f.listed(created.id);
  assert.equal(task.scratchFolder, true);
  assert.equal(adapters.sourceRoutine(task).cwd, undefined);
});

test('a new task from the form without a folder sends no folder key value', () => {
  const request = form.routineSaveRequest({ name: 'New', prompt: 'do it', cronExpression: '0 9 * * *' }, undefined, profile);
  assert.equal(request.action, 'create');
  assert.equal(request.folder, undefined);
});
