// code-bugcheck-20261208 sidebar-2: a Code row the user pinned with the host menu (session metadata `pinned`) and then dragged
// out of Pinned (the official unpin: shared-21 drop → shared-39 rD → eD → uD → Jf, which writes only the official
// "dframe-starred-code" store) came back pinned after a restart: the host metadata kept pinned=true, and the first list's
// syncNavPins (frame-sidebar-nav-host.jsx) pinned it again. The host now writes the official store's own pin changes back to
// the metadata (mirrorNavPins, fed by frame-sidebar-nav-body.jsx NavPinsMirror over the official hook shared-39 $f).
// Real modules through Vite SSR; React effects do not run under SSR, so the test calls mirrorNavPins with the official ids
// (shared-39 qf, the value $f returns) where NavPinsMirror's effect would.
import './support/official-dom-at-load.mjs';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';

const app = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const session = (id) => ({ id, cwd: '/fixture', name: id, createdAt: 1700000000, updatedAt: 1700000100 });

async function boot() {
  const server = await createServer({ configFile: false, root: app, plugins: [react()], server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom', logLevel: 'error' });
  await server.ssrLoadModule('/src/frame-sidebar-host.jsx');
  const NavBody = await server.ssrLoadModule('/src/frame-sidebar-nav-body.jsx');
  const NavHost = await server.ssrLoadModule('/src/frame-sidebar-nav-host.jsx');
  const s39 = await server.ssrLoadModule('/src/generated/frame-sidebar-nav/shared-39.mjs');
  return { server, NavBody, NavHost, s39 };
}
// A host session over main.jsx's metadata (main.jsx updateSessionMetadata merges the patch into sessionMetadata[id]).
function hostSession({ NavHost, s39 }, metadata) {
  const writes = [];
  const records = () => ['t1', 't2'].map((id) => NavHost.officialLocalSession(session(id), metadata[id] ?? {}, {}));
  const value = { mode: 'code', section: null, current: null, localSessions: [], localSessionsState: 'loading', sessionMetadata: metadata,
    updateSessionMetadata: (id, patch) => { writes.push([id, patch]); metadata[id] = { ...metadata[id], ...patch }; } };
  renderToStaticMarkup(React.createElement(NavHost.FrameSidebarNavHost, { value }, null));
  // one commit of main.jsx: FrameSidebarNavHost's effect (syncLocalSessions), then NavPinsMirror's effect over the official ids
  const commit = () => { NavHost.syncLocalSessions({ ...value, localSessionsState: 'loaded', localSessions: records() }); NavHost.mirrorNavPins(s39.qf()); };
  NavHost.mirrorNavPins(s39.qf()); // NavPinsMirror's first effect (before the list loads): the baseline
  return { writes, commit };
}

let first, second;
before(async () => { first = await boot(); });
after(async () => { await first?.server.close(); await second?.server.close(); });

test('dragging a host-pinned Code row out of Pinned writes pinned=false, and a restart keeps it unpinned', async () => {
  const metadata = { t1: { pinned: true } };
  const host = hostSession(first, metadata);
  host.commit();
  assert.equal(first.s39.Kf('t1'), true, 'the host pin is mirrored into the official store on the first list');
  assert.deepEqual(host.writes, [], 'the host\'s own mirror is not written back');

  first.s39.Jf('t1', false); // the official drag unpin (shared-39 uD → Jf)
  first.NavHost.mirrorNavPins(first.s39.qf());
  assert.deepEqual(host.writes, [['t1', { pinned: false }]]);
  assert.deepEqual(metadata.t1, { pinned: false });
  host.commit(); // main.jsx re-renders with the new metadata: nothing is pinned back, nothing echoed
  assert.equal(first.s39.Kf('t1'), false);
  assert.equal(host.writes.length, 1);

  first.s39.Jf('t2', true); // the official drag pin
  first.NavHost.mirrorNavPins(first.s39.qf());
  assert.deepEqual(host.writes.at(-1), ['t2', { pinned: true }]);
  host.commit();
  assert.equal(host.writes.length, 2);

  // restart: fresh module instances over the persisted metadata; the first list must not pin t1 again
  second = await boot();
  const restarted = hostSession(second, metadata);
  restarted.commit();
  assert.equal(second.s39.Kf('t1'), false, 'the row the user dragged out of Pinned stays unpinned after a restart');
  assert.equal(second.s39.Kf('t2'), true);
  assert.deepEqual(restarted.writes, []);
});

test('the host menu Pin / Unpin is mirrored into the official store without being echoed back', () => {
  const { NavHost, s39 } = first;
  const metadata = { t1: { pinned: false }, t2: { pinned: true } };
  // a fresh list baseline in the same module instance: the metadata changes come from main.jsx (the host menu)
  const writes = [];
  const value = { mode: 'code', localSessionsState: 'loaded', sessionMetadata: metadata, updateSessionMetadata: (id, patch) => { writes.push([id, patch]); } };
  const list = () => ['t1', 't2'].map((id) => NavHost.officialLocalSession(session(id), metadata[id] ?? {}, {}));
  renderToStaticMarkup(React.createElement(NavHost.FrameSidebarNavHost, { value }, null));
  NavHost.syncLocalSessions({ ...value, localSessions: list() }); NavHost.mirrorNavPins(s39.qf());
  metadata.t1 = { pinned: true }; // host menu Pin
  NavHost.syncLocalSessions({ ...value, localSessions: list() }); NavHost.mirrorNavPins(s39.qf());
  assert.equal(s39.Kf('t1'), true);
  metadata.t2 = { pinned: false }; // host menu Unpin
  NavHost.syncLocalSessions({ ...value, localSessions: list() }); NavHost.mirrorNavPins(s39.qf());
  assert.equal(s39.Kf('t2'), false);
  assert.deepEqual(writes, []);
});

test('the nav body mounts NavPinsMirror over the official starred-ids hook', () => {
  const source = fs.readFileSync(path.join(app, 'src/frame-sidebar-nav-body.jsx'), 'utf8');
  assert.match(source, /\$f as useCodeStarredIds\b[^\n]*from "\.\/generated\/frame-sidebar-nav\/shared-39\.mjs"/);
  assert.match(source, /<HubSidebarFirstLook><NavPinsMirror \/><SidebarNavBody/);
  assert.equal(typeof first.NavBody.NavPinsMirror, 'function');
  assert.equal(renderToStaticMarkup(React.createElement(first.NavBody.NavPinsMirror)), '', 'under SSR the mirror draws nothing and does not read the official hook (no server snapshot)');
});
