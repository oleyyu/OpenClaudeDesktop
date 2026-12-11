// ui-bugcheck routines-2: deleting a Code routine (cbd6c85c8's confirm: "Any sessions from this routine will be archived.")
// archived nothing; the Code bridge only sent local-routines delete. Now its finished runs' sessions (and sessions whose
// metadata names the task) are archived through thread/archive, as the Cowork page's removeTask does; a run still going,
// a session already archived and an active session are kept. SourceCodeRoutines hands the bridge the host's sessions.
import './support/official-dom-at-load.mjs';
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import { archiveRoutineSessions, createCodeRoutinesBridge } from '../src/code-routine-model.mjs';

const task = () => ({ id: 'task-1', kind: 'code', name: 'Nightly check', prompt: 'p', cwd: '/repo', cron: '0 9 * * *', enabled: true,
  options: { model: 'm', permission: 'ask' }, runs: [
    { id: 'r1', status: 'completed', threadId: 'thread-1', startedAt: 1, finishedAt: 2 },
    { id: 'r2', status: 'failed', threadId: 'thread-2', startedAt: 3, finishedAt: 4 },
    { id: 'r3', status: 'running', threadId: 'thread-3', startedAt: 5 },
    { id: 'r4', status: 'completed', threadId: 'thread-4', startedAt: 6, finishedAt: 7 },
    { id: 'r5', status: 'completed', threadId: 'thread-5', startedAt: 8, finishedAt: 9 },
  ] });
const known = {
  sessions: [{ id: 'thread-1' }, { id: 'thread-2' }, { id: 'thread-3' }, { id: 'thread-4', archived: true }, { id: 'thread-5', status: { type: 'active' } },
    { id: 'thread-9' }, { id: 'thread-x' }],
  metadata: { 'thread-9': { scheduledTaskId: 'task-1' }, 'thread-x': { scheduledTaskId: 'other' }, 'thread-1': { scheduledTaskId: 'task-1' } },
};
function stub(rowsIn = [task()]) {
  let rows = rowsIn;
  const calls = [];
  const call = async (action, params) => {
    calls.push({ action, params });
    if (action === 'local-routines' && params.action === 'list') return rows;
    if (action === 'local-routines' && params.action === 'delete') { rows = rows.filter((row) => row.id !== params.id); return { ok: true }; }
    return null;
  };
  return { call, calls };
}
const archived = (calls) => calls.filter((entry) => entry.action === 'rpc' && entry.params.method === 'thread/archive').map((entry) => entry.params.params.threadId);

test('routines-2: deleting a Code routine archives its finished runs\' sessions after the delete', async () => {
  const { call, calls } = stub();
  const bridge = createCodeRoutinesBridge({ call, sessions: () => known });
  assert.equal(await bridge.updateScheduledTaskStatus('task-1', 'deleted'), true);
  assert.deepEqual(archived(calls).sort(), ['thread-1', 'thread-2', 'thread-9']);
  const del = calls.findIndex((entry) => entry.params?.action === 'delete');
  assert.ok(del >= 0 && calls.findIndex((entry) => entry.action === 'rpc') > del, 'the task goes first');
});

test('routines-2: with no session list every finished run\'s session is sent; a failed archive does not fail the delete', async () => {
  const { calls } = stub();
  const call = async (action, params) => { calls.push({ action, params }); if (params?.action === 'list') return [task()]; if (action === 'rpc') throw new Error('gone'); return null; };
  const bridge = createCodeRoutinesBridge({ call });
  assert.equal(await bridge.updateScheduledTaskStatus('task-1', 'deleted'), true);
  assert.deepEqual(archived(calls).sort(), ['thread-1', 'thread-2', 'thread-4', 'thread-5']);
});

test('routines-2: archiveRoutineSessions skips an unknown task', async () => {
  const { call, calls } = stub();
  assert.deepEqual(await archiveRoutineSessions(call, undefined, known), []);
  assert.equal(calls.length, 0);
});

test('routines-2: enabling / disabling archives nothing', async () => {
  const { call, calls } = stub();
  const bridge = createCodeRoutinesBridge({ call, sessions: () => known });
  await bridge.updateScheduledTaskStatus('task-1', 'disabled');
  assert.deepEqual(archived(calls), []);
});

// The page wiring: SourceCodeRoutines' bridge reads the sessions main.jsx passes it.
const ROOT = path.resolve(import.meta.dirname, '..');
const PROBE = '\0ui-bugcheck-routines-2-page';
let server, page;
before(async () => {
  server = await createServer({ configFile: false, root: ROOT, plugins: [{
    name: 'probe-code-routines-page', enforce: 'pre',
    resolveId: (source, importer) => (source === './generated/code-routines-v4/index.mjs' && importer?.endsWith('/src/source-code-routines.jsx') ? PROBE : null),
    load: (id) => (id === PROBE ? `import React from 'react';
import { RoutinesSharedHost } from '/src/source-routines-shared-adapters.jsx';
export function CodeRoutinesPage() { globalThis.__routinesProbe2 = React.useContext(RoutinesSharedHost); return null; }` : null),
  }, react()], server: { middlewareMode: true, hmr: false, ws: false, watch: null }, appType: 'custom', logLevel: 'error' });
  page = await server.ssrLoadModule('/src/source-code-routines.jsx');
});
after(async () => { delete globalThis.__routinesProbe2; await server?.close(); });

test('routines-2: the Code Routines page deletes through a bridge that knows the host\'s sessions', async () => {
  const { call, calls } = stub();
  renderToStaticMarkup(React.createElement(page.SourceCodeRoutines, { call, subscribe: () => () => {}, sessions: known.sessions, sessionMetadata: known.metadata }));
  const shared = globalThis.__routinesProbe2;
  assert.ok(shared?.bridge);
  await shared.bridge.updateScheduledTaskStatus('task-1', 'deleted');
  assert.deepEqual(archived(calls).sort(), ['thread-1', 'thread-2', 'thread-9']);
});
