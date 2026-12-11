// ui-display-bugcheck-20261210 group g3 (sidebar store): D-03 and D-05.
//   D-03: Code › Scheduled emptied the Code sidebar for good. useCodeRoutinesHosts replaced the official CCD sessions store
//         (cds-core store_shared8_bv, the sidebar's only list) with the routine runs and wrote { sessions: [],
//         isInitialized: false } on unmount. The page now only appends marked History copies (routineHistoryOverlay).
//   D-05: the Chats / Tasks page (View all) still published the open session's `/cowork/${id}` (or "/new"), so that rail
//         row kept data-selected / aria-current=page. officialPathname now publishes the page's own "/chats".
// Vite SSR (no HMR / websocket / watcher, no port).
import './support/official-dom-at-load.mjs';
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';

const ROOT = path.resolve(import.meta.dirname, '..');
let server, routines, cdsCore, navHost;
before(async () => {
  server = await createServer({ configFile: false, root: ROOT, plugins: [react()],
    server: { middlewareMode: true, hmr: false, ws: false, watch: null }, appType: 'custom', logLevel: 'error' });
  routines = await server.ssrLoadModule('/src/source-code-routines.jsx');
  cdsCore = await server.ssrLoadModule('/src/cds-core.mjs');
  // SB-1 host order (frame-sidebar-nav-v4.test.mjs load()): the frame host table, then the nav body, then the nav host.
  await server.ssrLoadModule('/src/frame-sidebar-host.jsx');
  await server.ssrLoadModule('/src/frame-sidebar-nav-body.jsx');
  navHost = await server.ssrLoadModule('/src/frame-sidebar-nav-host.jsx');
});
after(async () => { await server?.close(); });

const sidebarRecord = (id, extra = {}) => ({ sessionId: id, cwd: '/w', originCwd: '/w', title: `Session ${id}`, isRunning: false, isArchived: false, ...extra });
const historyOf = (store, taskId) => store.getState().sessions.filter((record) => record.scheduledTaskId === taskId);

test('D-03: the routines page never replaces or empties the sidebar\'s CCD sessions store', async () => {
  const store = cdsCore.store_shared8_bv;
  const saved = store.getState();
  try {
    const s1 = sidebarRecord('s1'), s2 = sidebarRecord('s2');
    store.setState({ sessions: [s1, s2], isInitialized: true, archivedRowsPending: false });
    const overlay = routines.routineHistoryOverlay(store);
    overlay.set([
      { sessionId: 'run-1', scheduledTaskId: 't1', isRunning: false, title: 'Run 1', pendingToolPermissions: [] },
      { sessionId: 's2', scheduledTaskId: 't1', isRunning: false, error: 'failed', pendingToolPermissions: [] },
      { sessionId: 'no-task' }, // not a task's session: not added
    ]);
    let list = store.getState().sessions;
    // the sidebar's records stay first and untouched (a sessionId lookup still finds them), the History copies follow
    assert.equal(list[0], s1); assert.equal(list[1], s2); assert.equal(list.length, 4);
    assert.deepEqual(historyOf(store, 't1').map((record) => [record.sessionId, record.error ?? null]), [['run-1', null], ['s2', 'failed']]);
    assert.equal(list.find((record) => record.sessionId === 's2'), s2);
    assert.equal(store.getState().isInitialized, true);

    // the store re-reads its list (shared-8 wy after "initialized"): the copies come back after the new list
    const s3 = sidebarRecord('s3');
    store.setState({ sessions: [s1, s2, s3] });
    list = store.getState().sessions;
    assert.deepEqual(list.slice(0, 3), [s1, s2, s3]);
    assert.deepEqual(historyOf(store, 't1').map((record) => record.sessionId), ['run-1', 's2']);

    // a store patch over every record with the id (shared-8 kv: `{ ...i, ...t }`) does not leave a second copy behind
    store.setState((state) => ({ sessions: state.sessions.map((record) => record.sessionId === 's2' ? { ...record, isStarred: true } : record) }));
    assert.equal(historyOf(store, 't1').length, 2, 'one History record per run');
    assert.equal(store.getState().sessions.filter((record) => record.sessionId === 's2' && !record.scheduledTaskId).length, 1);

    // new runs replace the old copies
    overlay.set([{ sessionId: 'run-2', scheduledTaskId: 't1' }]);
    assert.deepEqual(historyOf(store, 't1').map((record) => record.sessionId), ['run-2']);

    // leaving the page removes only the copies: the sidebar's list (with the starred s2 the store patched) and its
    // initialized state are what they were
    overlay.dispose();
    list = store.getState().sessions;
    assert.deepEqual(list.map((record) => record.sessionId), ['s1', 's2', 's3']);
    assert.equal(list[0], s1); assert.equal(list[2], s3); assert.equal(list[1].isStarred, true);
    assert.equal(store.getState().isInitialized, true);
    // and no longer follows the store
    store.setState({ sessions: [s1] });
    assert.deepEqual(store.getState().sessions, [s1]);
  } finally {
    store.setState(saved, true);
  }
});

test('D-03: useCodeRoutinesHosts writes the shared store only through the overlay', async () => {
  const source = await fs.readFile(path.join(ROOT, 'src/source-code-routines.jsx'), 'utf8');
  // the official store (imported as cdsCcdSessionsStore) is never set directly, so nothing can replace or empty its list
  assert.doesNotMatch(source, /cdsCcdSessionsStore\.setState\(/);
  assert.match(source, /routineHistoryOverlay\(cdsCcdSessionsStore\)/);
  assert.match(source, /overlay\.dispose\(\)/);
});

test('D-05: the Chats / Tasks page lights no rail row (official "/chats")', async () => {
  for (const mode of ['chat', 'cowork']) {
    assert.equal(navHost.officialPathname({ mode, section: 'sessions', current: 'c1' }), '/chats', mode);
    assert.equal(navHost.officialPathname({ mode, section: 'sessions' }), '/chats', mode);
    // and it is the inverse of the host's "/chats" route: View all from that rail
    const calls = [];
    const actions = Object.fromEntries(['openSurface', 'openRoutines', 'openSection', 'openSettings', 'showSessionsPage'].map((k) => [k, (...a) => calls.push([k, ...a])]));
    assert.equal(navHost.officialPathToHostRoute(navHost.officialPathname({ mode, section: 'sessions', current: 'c1' }), actions, { mode }), true);
    assert.deepEqual(calls, [['showSessionsPage', mode]]);
  }
  // the session and home routes are unchanged
  assert.equal(navHost.officialPathname({ mode: 'chat', current: 'c1' }), '/cowork/c1');
  assert.equal(navHost.officialPathname({ mode: 'cowork' }), '/new');
  // (Code mode keeps its /epitaxy pathnames: the nav reads the Code surface from them, shared-62 E_ / shared-212; not
  // changed here.)
});
