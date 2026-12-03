import './support/official-dom-at-load.mjs'; // U-ALL-FIX-1126 integration: cds-core (wave cc3) reads document at load
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import { extractCodeRoutines } from '../scripts/extract-code-routines.mjs';

// R4g-routines RT4 (tasks-code-routines WI-4, D32), 3.6556.2 since w3-code-routines: the Code Routines page sliced by
// scripts/extract-code-routines.mjs (cbd6c85c8 Ou and its local path, cfc18e0f4 local detail, c0243d234 create page / edit
// dialog, c0fd2fda3 form fields) over src/source-code-routines-adapters.jsx and the routines-shared graph.
const ROOT = path.resolve(import.meta.dirname, '..');
const OUT = path.join(ROOT, 'src/generated/code-routines');
const REFERENCE = path.resolve(ROOT, '../reference/snapshots/claude-3.6556.2-20261025-192807/ion-dist/assets/v1');
let server, page, chunk, adapters, sharedAdapters, createIntl, manifest;
before(async () => {
  server = await createServer({ configFile: false, root: ROOT, plugins: [react()],
    server: { middlewareMode: true, hmr: false, ws: false, watch: null }, appType: 'custom', logLevel: 'error' });
  page = await server.ssrLoadModule('/src/generated/code-routines/index.mjs');
  // Tests may read a chunk module's original locals (host code imports index.mjs only).
  chunk = await server.ssrLoadModule('/src/generated/code-routines/cbd6c85c8-D1xuycDy.mjs');
  adapters = await server.ssrLoadModule('/src/source-code-routines-adapters.jsx');
  sharedAdapters = await server.ssrLoadModule('/src/source-routines-shared-adapters.jsx');
  ({ createIntl } = await server.ssrLoadModule('/src/generated/chat/vendor-intl-BJgYK7RA.js'));
  manifest = JSON.parse(await fs.readFile(path.join(OUT, 'manifest.json'), 'utf8'));
});
after(() => server?.close());

const intl = () => createIntl({ locale: 'en-US', defaultLocale: 'en-US', messages: {} });
const sharedHost = { navigate() {}, pathname: '/code/routines', search: '', bridge: undefined, models: [] };
const render = (node, host = {}) => renderToStaticMarkup(
  React.createElement(sharedAdapters.RoutinesSharedHost.Provider, { value: { ...sharedHost, bridge: adapters.CCDScheduledTasks } },
    React.createElement(adapters.CodeRoutinesHostProvider, { value: host }, node)));
const text = (html) => html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();

test('the generated graph is current (--check) and every mapping is accounted for', async () => {
  const checked = await extractCodeRoutines({ check: true });
  assert.equal(checked.referenceVersion, '3.6556.2');
  assert.equal(checked.referenceSnapshot, 'snapshots/claude-3.6556.2-20261025-192807');
  assert.deepEqual(Object.keys(checked.publicNames).sort(), Object.keys(page).sort());
  // 21 since W14-code global (shared-08): c165c93f1 ie, the Code workspace trust dialog (WorkspaceTrustDialog); 23 since
  // W14-code r7 css7-branch-picker-bl: cd2687f9f we / k (cc43287c9 bL / yL), the composer's branch chip.
  assert.equal(Object.keys(checked.publicNames).length, 23);
  for (const { name } of checked.adapters) assert.ok(name in adapters, `adapter ${name} is exported`);
  for (const { name } of checked.sharedAdapters) assert.ok(name in sharedAdapters, `shared adapter ${name} is exported`);
  // Every unreachable branch replaced by an adapter is listed as a host difference with its reason.
  const boundaries = new Set(checked.hostDifferences.map((d) => d.original));
  for (const original of ['cbd6c85c8-D1xuycDy.js#el', 'cbd6c85c8-D1xuycDy.js#nl', 'cbd6c85c8-D1xuycDy.js#sl', 'cbd6c85c8-D1xuycDy.js#du',
    'cd1ced056-BUYB9IOz.js#r', 'shared-1-BJhqMmkf.js#eO', 'shared-104-CTONUSaz.js#_A', 'shared-78-D5Fw2h0a.js#WK',
    // RC-17: the old c0efc2620 is now the cloud routine draft generator (GrowthBook __gb__2682097403), an off boundary.
    'c0efc2620-BbVUZz1E.js#p'])
    assert.ok(boundaries.has(original), `${original} is a recorded host difference`);
  for (const difference of checked.hostDifferences) assert.ok(difference.difference.length > 20, difference.original);
  // The graph copies no binding routines-shared or view-tabs holds (one copy of each binding, so contexts stay single).
  const held = new Set();
  for (const dir of ['routines-shared', 'view-tabs']) {
    const other = JSON.parse(await fs.readFile(path.join(ROOT, 'src/generated', dir, 'manifest.json'), 'utf8'));
    for (const mod of other.modules) for (const b of mod.bindings) held.add(`${mod.source}#${typeof b === 'string' ? b : b.name}`);
  }
  for (const mod of checked.modules) for (const b of mod.bindings) assert.ok(!held.has(`${mod.source}#${b.name}`), `${mod.source}#${b.name} is copied twice`);
  assert.ok(checked.modules.some((mod) => mod.imports.some((i) => i.kind === 'routines-shared')), 'imports routines-shared bindings');
  // The reachable lazy surfaces keep their declaration; only the specifier points at the generated module, which carries
  // the export alias `pick` reads.
  assert.deepEqual(checked.lazyImports.map((l) => `${l.declaration}>${l.target}:${l.alias}`).sort(), [
    'cae55dd08-CqJTQ965.js#f>c0243d234-CVQfH8d_.mjs:EpitaxyLocalRoutineCreateFormEmbed',
    'cbd6c85c8-D1xuycDy.js#rl>cfc18e0f4-CmiyhJoV.mjs:EpitaxyLocalRoutineDetail',
    'cbd6c85c8-D1xuycDy.js#tl>c0243d234-CVQfH8d_.mjs:EpitaxyLocalRoutineCreatePage',
  ]);
  const routeChunk = await fs.readFile(path.join(OUT, 'cbd6c85c8-D1xuycDy.mjs'), 'utf8');
  assert.match(routeChunk, /import\("\.\/c0243d234-CVQfH8d_\.mjs"\)/);
  assert.match(routeChunk, /import\("\.\/cfc18e0f4-CmiyhJoV\.mjs"\)/);
  assert.doesNotMatch(routeChunk, /import\("\.\/c1c5fa449|import\("\.\/cd3378dac/);
  const detailChunk = await fs.readFile(path.join(OUT, 'cfc18e0f4-CmiyhJoV.mjs'), 'utf8');
  assert.match(detailChunk, /export \{ Je as EpitaxyLocalRoutineDetail \}/);
  // R3/E3: React and the React Compiler helpers come from React and view-tabs' semantic names, never a copy.
  const imports = checked.modules.flatMap((mod) => mod.imports);
  assert.ok(imports.some((i) => i.kind === 'view-tabs' && i.name === 'reactMemoCache'));
  assert.ok(!imports.some((i) => i.kind === 'view-tabs-held'), 'no minified view-tabs import (D46)');
});

test('the pinned 3.6556.2 feature strings occur exactly once in their chunks', async () => {
  assert.equal(manifest.callSites.length, 5);
  for (const site of manifest.callSites) {
    const source = await fs.readFile(path.join(REFERENCE, site.source), 'utf8');
    for (const feature of site.features) assert.equal(source.split(feature).length - 1, 1, `${site.source}: ${feature}`);
    assert.equal(site.sourceSha256, createHash('sha256').update(source).digest('hex'), site.source);
  }
});

test('an adapter the closure never reaches (an unused mapping) stops generation', async () => {
  await assert.rejects(extractCodeRoutines({ check: true, extraAdapters: { 'cbd6c85c8-D1xuycDy.js': { Lu: { name: 'Unused', features: [] } } } }),
    /adapter cbd6c85c8-D1xuycDy\.js#Lu is not reached/);
  // A mapping whose original declaration lost its feature string fails too.
  await assert.rejects(extractCodeRoutines({ check: true, extraAdapters: { 'shared-78-D5Fw2h0a.js': { WK: { name: 'useCodeScheduledTasksGate', features: ['no such text'] } } } }),
    /adapter shared-78-D5Fw2h0a\.js#WK lacks "no such text"/);
});

test('gl words a failed Run now from the [ccdErrorCategory:<cat>] suffix (cov11-01)', () => {
  const { gl, pl, ml, hl } = chunk;
  const toast = (error, m = pl) => gl({ intl: intl(), m, displayName: 'Nightly tests', billingNotSelfManageable: false, place: undefined }, error, undefined);
  const folder = toast(new Error('Folder not found: /gone [ccdErrorCategory:cwd_not_found]'));
  assert.equal(folder.message, 'Couldn’t start “Nightly tests”. Folder not found.');
  // retryHelps adds "Try again" (network_error is not rate_limit).
  assert.equal(toast(new Error('socket hang up [ccdErrorCategory:network_error]')).message, 'Couldn’t start “Nightly tests”. Connection lost. Try again.');
  // Through the preload's IPC wrapper the suffix still ends the message.
  assert.equal(toast(new Error("Error invoking remote method 'desktop:call': Error: Not a repo [ccdErrorCategory:not_git_repo]")).message,
    'Couldn’t start “Nightly tests”. This folder isn’t a Git repository.');
  // No suffix, or a category in hl: the generic sentence.
  assert.equal(toast(new Error('core disconnected')).message, 'Couldn’t start “Nightly tests”. Try again.');
  assert.ok(hl.has('spawn_failed'));
  assert.equal(toast(new Error('spawn ENOENT [ccdErrorCategory:spawn_error_enoent]')).message, 'Couldn’t start “Nightly tests”. Try again.');
  // The Scheduled vocabulary (ml) says the same with its own messages.
  assert.match(toast(new Error('x [ccdErrorCategory:cwd_not_found]'), ml).message, /^Couldn’t start “Nightly tests”\. Folder not found\.$/);
  // Run now needs a folder and instructions (vl).
  assert.equal(chunk.vl({ cwd: '/repo', prompt: 'go' }), true);
  assert.equal(chunk.vl({ cwd: '/repo', prompt: '' }), false);
});

test('the list page renders the original frame and waits for the host bridge (loading rows)', () => {
  const html = render(React.createElement(page.CodeRoutinesPage, { scheduledTaskId: undefined, onNavigate() {}, onOpenSession() {} }),
    { bridge: { getAllScheduledTasks: async () => [] } });
  assert.match(html, /^<div class="h-full overflow-y-auto \[scrollbar-gutter:stable\]">/);
  assert.match(html, /data-cds="Page"/);
  // The page band is the host Sessions page's (no frame shell, a desktop top bar): compact.
  assert.match(html, /data-band="compact"/);
  assert.match(text(html), /^Routines Loading/);
  // No cloud pieces: no template grid, no Yours / Templates tabs.
  assert.doesNotMatch(html, /grid w-full grid-cols-1 gap-x-6 gap-y-md md:grid-cols-2/);
  assert.doesNotMatch(text(html), /Templates/);
});

test('RC-01: a failed task read shows the official alert with Retry (hu tasksReadFailed / onRefetchTasks)', () => {
  const html = render(React.createElement(chunk.hu, { scheduledTasks: [], isLoading: false, tasksReadFailed: true, onRefetchTasks: async () => ({ isError: false }),
    localRoutinesEnabled: true, onCreateRemote() {}, onCreateLocal() {}, createPending: false, remoteCreateOpensDialog: false, localCreateOpensDialog: false }),
  { bridge: { getAllScheduledTasks: async () => [] } });
  assert.match(html, /<div class="py-16">/);
  assert.match(html, /role="alert"/);
  assert.match(text(html), /Couldn’t load routines Retry$/);
});

test('new-local mounts the lazy local create page (its original loading frame first), the cloud "new" renders nothing', () => {
  const html = render(React.createElement(page.CodeRoutinesPage, { scheduledTaskId: 'new-local', onNavigate() {}, onOpenSession() {} }),
    { bridge: { getAllScheduledTasks: async () => [] } });
  assert.equal(text(html), 'Routines / New local routine Loading form');
  const cloud = render(React.createElement(page.CodeRoutinesPage, { scheduledTaskId: 'new', onNavigate() {}, onOpenSession() {} }),
    { bridge: { getAllScheduledTasks: async () => [] } });
  assert.doesNotMatch(text(cloud), /New local routine/);
});

test('the local create page renders the original form; no Runs on and no "(Ant only)" here', () => {
  const html = render(React.createElement(page.LocalRoutineCreatePage, { existingNames: new Set(), onBack() {}, onCreated() {} }),
    { bridge: { getAllScheduledTasks: async () => [], createScheduledTask: async () => undefined } });
  const words = text(html);
  for (const part of ['Routines / New local routine', 'Local routines only run while your computer is awake and online.', 'Name *', 'Description *',
    'Instructions', 'Select folder', 'Worktree', 'Schedule', 'Hourly', 'Daily', 'Weekdays', 'Weekly', 'Custom', 'Cancel', 'Create'])
    assert.ok(words.includes(part), part);
  assert.doesNotMatch(words, /Ant only|Runs on/);
});

test('an unknown routine id shows the original detail loading frame until the list resolves', () => {
  const html = render(React.createElement(page.CodeRoutinesPage, { scheduledTaskId: 't1', onNavigate() {}, onOpenSession() {} }),
    { bridge: { getAllScheduledTasks: async () => [] } });
  assert.match(text(html), /Loading (routine|scheduled task)/);
});

test('the module-level bridges answer only what the mounted host provides', () => {
  const start = async () => ({ sessionId: 's1' });
  const branches = async () => ['main'];
  render(React.createElement('div'), { localSessions: { start, getLocalBranches: branches }, bridge: { getAllScheduledTasks: async () => [] } });
  assert.equal(typeof adapters.LocalSessions.start, 'function');
  assert.equal(typeof adapters.LocalSessions.getLocalBranches, 'function');
  assert.equal(adapters.LocalSessions.getAll, undefined);
  assert.equal(typeof adapters.CCDScheduledTasks.getAllScheduledTasks, 'function');
  // hostGaps 5 / 7: no task files and no per-routine approvals unless the host adds them.
  assert.equal(adapters.CCDScheduledTasks.removeApprovedPermission, undefined);
  assert.equal(adapters.CCDScheduledTasks.getScheduledTaskFileContent, undefined);
  assert.equal(adapters.CCDScheduledTasks.createScheduledTask, undefined);
  assert.equal(adapters.FileSystem.browseFolder, undefined);
  render(React.createElement('div'), {});
  assert.equal(adapters.LocalSessions.start, undefined);
});

test('lazySurface keeps the entry / pick contract and the handle state', async () => {
  function Loaded() { return React.createElement('span', null, 'loaded'); }
  const surface = adapters.lazySurface({ entry: { id: 'x', load: async () => ({ Picked: Loaded }) }, pick: (m) => m.Picked,
    options: { loading: () => React.createElement('span', null, 'waiting') } });
  assert.equal(surface.handle.state, 'idle');
  assert.equal(renderToStaticMarkup(React.createElement(surface.Component)), '<span>waiting</span>');
  surface.handle.preload();
  assert.equal(surface.handle.state, 'loading');
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(surface.handle.state, 'loaded');
  assert.equal(adapters.viteChunkStylesheets([0, 1]).length, 0);
});

test('the host query answers a disabled query like react-query (pending, not loading, not fetched)', () => {
  let seen;
  function Probe() { seen = adapters.useHostQuery({ queryKey: ['localGitBranches', null, null], queryFn: async () => [], enabled: false }); return null; }
  renderToStaticMarkup(React.createElement(Probe));
  assert.equal(seen.data, undefined);
  assert.equal(seen.isPending, true);
  assert.equal(seen.isLoading, false);
  assert.equal(seen.isFetched, false);
  assert.equal(typeof seen.refetch, 'function');
});
