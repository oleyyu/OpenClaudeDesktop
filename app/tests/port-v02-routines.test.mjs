// 0.3 → 0.2 port (code lane, fork A): the Code sidebar's Routines section and the Runs pane. The models are the 0.3
// logic (3.6556.2 shared-21 NG / v4 / T4, cccc2cf0a oA); the markup is 0.2's own (sections layout heading, code-current
// rows, the host pane chrome). Nothing opens a window: pure models, SSR markup and source locks on the wiring.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import * as Model from '../src/sidebar-routines-model.mjs';
import * as Runs from '../src/runs-pane-model.mjs';
import { titlebarViewOptionsItems } from '../src/session-chord-model.mjs';
import { PANE_KINDS } from '../src/tile-layout-model.mjs';
import { buildSidebarSections, sectionFoldTarget, sectionsFoldedKeys } from '../src/sidebar-sections-layout.mjs';
import { defaultSections } from '../src/generated/sidebar-sections/sections-model.mjs';

const app = path.resolve(import.meta.dirname, '..');
const source = (file) => fs.readFileSync(path.join(app, file), 'utf8');
const documentStub = { createElement: () => ({ relList: { supports: () => false } }),
  documentElement: { dir: 'ltr', getAttribute: () => null, hasAttribute: () => false } };
let server, savedDocument, Rows, Pane;
before(async () => {
  savedDocument = Object.getOwnPropertyDescriptor(globalThis, 'document');
  if (!globalThis.document) Object.defineProperty(globalThis, 'document', { value: documentStub, configurable: true, writable: true });
  server = await createServer({ configFile: false, root: app, plugins: [react()], server: { middlewareMode: true, hmr: false, ws: false, watch: null }, appType: 'custom', logLevel: 'error' });
  Rows = await server.ssrLoadModule('/src/source-sidebar-routines.jsx');
  Pane = await server.ssrLoadModule('/src/source-runs-pane.jsx');
});
after(async () => {
  await server?.close();
  if (savedDocument) Object.defineProperty(globalThis, 'document', savedDocument); else delete globalThis.document;
});
const h = React.createElement;

const HOUR = 3600e3, now = Date.now();
const rows = [
  { id: 'daily-check', kind: 'code', name: 'Daily check', enabled: true, cron: '0 9 * * *', createdAt: now - 100 * HOUR, runs: [
    { threadId: 's-old', startedAt: now - 30 * HOUR, finishedAt: now - 29 * HOUR, status: 'succeeded' },
    { threadId: 's-failed', startedAt: now - 5 * HOUR, finishedAt: now - 5 * HOUR, status: 'failed', error: 'boom' },
    { threadId: 's-live', startedAt: now - HOUR, status: 'running' },
  ] },
  { id: 'weekly', kind: 'code', name: 'Weekly report', enabled: true, cron: '0 9 * * 1', createdAt: now - 2 * HOUR, runs: [] },
  { id: 'paused', kind: 'code', name: 'Paused', enabled: false, cron: '0 9 * * *', createdAt: now, runs: [{ threadId: 's-paused', startedAt: now - 3 * HOUR, finishedAt: now - 3 * HOUR, status: 'succeeded' }] },
];
const sessions = [{ id: 's-old', name: 'Old' }, { id: 's-failed', name: 'Failed' }, { id: 's-live', name: 'Live' }, { id: 'plain', name: 'Plain' }, { id: 's-paused', name: 'P' }];
const metadata = { 's-old': { scheduledTaskId: 'daily-check' }, 's-failed': { unread: true } };

test('sidebar-routines-model: NG entries, v4 rows (enabled tasks, newest first), T4 marks and o4 markable ids', () => {
  const entries = Model.routineRunEntries(rows, { sessions, metadata, state: {} });
  const byId = Object.fromEntries(entries.map((entry) => [entry.item.ref.id, entry]));
  assert.equal(byId['s-live'].item.liveStatus, 'running');
  assert.equal(byId['s-failed'].item.hasError, true);
  assert.equal(byId['s-failed'].item.isUnread, true);
  const list = Model.sidebarRoutineRows(rows, entries);
  assert.deepEqual(list.map((row) => row.id), ['daily-check', 'weekly'], 'a disabled routine with no live run is left out; newest activity first');
  const daily = list[0];
  assert.equal(daily.mark, 'running', 'a live run');
  assert.equal(daily.unreadCount, 1);
  assert.deepEqual(daily.markableIds, ['s-failed']);
  assert.equal(list[1].mark, null);
  // Awaiting wins over everything; a failed newest unread run is an error.
  assert.equal(Model.routineRowMark([{ liveStatus: 'awaiting' }, { liveStatus: 'running' }]), 'awaiting');
  assert.equal(Model.routineRowMark([{ liveStatus: 'idle', hasError: true, isUnread: true }]), 'error');
  assert.equal(Model.routineRowMark([{ liveStatus: 'idle', isUnread: true }]), 'ready');
  // A disabled routine shows while a run of it is live (JK's group).
  const live = Model.sidebarRoutineRows([{ ...rows[2], runs: [{ threadId: 's-paused', startedAt: now, status: 'running' }] }],
    Model.routineRunEntries([{ ...rows[2], runs: [{ threadId: 's-paused', startedAt: now, status: 'running' }] }], { sessions }));
  assert.deepEqual(live.map((row) => row.id), ['paused']);
  assert.equal(Model.hasCodeRoutines(rows), true);
  assert.equal(Model.hasCodeRoutines([rows[2]]), false);
  const runTasks = Model.routineRunTasks(entries);
  assert.equal(runTasks.get('s-live'), 'daily-check');
  assert.deepEqual(Model.withoutRoutineRuns(sessions, runTasks).map((session) => session.id), ['plain']);
  assert.equal(Model.withoutRoutineRuns(sessions, new Map()), sessions);
});

test('sections layout: the routines section sits between Pinned and Sessions only while shown, folded by its own flag', () => {
  const hidden = buildSidebarSections({ sections: defaultSections, sessions: [], preferences: {} });
  assert.equal(hidden.layout.some((entry) => entry.kind === 'routines'), false, 'shown: false by default');
  const sections = defaultSections.map((section) => section.kind === 'routines' ? { ...section, shown: true, collapsed: false } : section);
  const shown = buildSidebarSections({ sections, sessions: [], preferences: {} });
  assert.deepEqual(shown.layout.map((entry) => entry.kind), ['pinned', 'routines', 'sessions']);
  assert.equal(sectionFoldTarget(shown.layout, 'routines')?.kind, 'routines');
  assert.equal(sectionsFoldedKeys(shown.layout).has('routines'), false);
  const folded = buildSidebarSections({ sections: sections.map((section) => section.kind === 'routines' ? { ...section, collapsed: true } : section), sessions: [], preferences: {} });
  assert.equal(sectionsFoldedKeys(folded.layout).has('routines'), true);
});

test('SidebarRoutineRows: the code-current rows (clock icon, status glyph, More), and the empty line', () => {
  Rows.resetCodeRoutineRows(rows);
  const value = { sessions, metadata, state: {}, selectedId: 'weekly' };
  const html = renderToStaticMarkup(h(Rows.SidebarRoutinesProvider, { value }, h(Rows.SidebarRoutineRows, {})));
  assert.match(html, /data-row-key="routine:daily-check"[^>]*data-routine-id="daily-check"/);
  assert.match(html, /data-routine-id="weekly" data-selected="focused"/);
  assert.match(html, /data-status-mark="running"/);
  assert.match(html, /Daily check/);
  assert.match(html, /Weekly report/);
  assert.doesNotMatch(html, /Paused/);
  assert.match(html, /aria-label="More options for Daily check"/);
  Rows.resetCodeRoutineRows([]);
  assert.match(renderToStaticMarkup(h(Rows.SidebarRoutineRows, {})), /No routines yet/);
  Rows.resetCodeRoutineRows(null);
  assert.equal(renderToStaticMarkup(h(Rows.SidebarRoutineRows, {})), '', 'nothing until the list arrives');
});

test('runs-pane-model: the session’s task, its runs newest first, split by isRunning (oA sA)', () => {
  assert.equal(Runs.runsPaneTaskId('s-old', { rows, sessions, metadata }), 'daily-check');
  assert.equal(Runs.runsPaneTaskId('s-live', { rows, sessions, metadata }), 'daily-check', 'from the task runs');
  assert.equal(Runs.runsPaneTaskId('plain', { rows, sessions, metadata }), null);
  const model = Runs.runsPaneModel('s-failed', { rows, sessions, metadata });
  assert.equal(model.task.displayName, 'Daily check');
  assert.deepEqual(model.runs.map((run) => run.sessionId), ['s-live', 's-failed', 's-old']);
  assert.deepEqual(model.running.map((run) => run.sessionId), ['s-live']);
  assert.deepEqual(model.runs.map(Runs.runStatus), ['running', 'failed', 'succeeded']);
  const gone = Runs.runsPaneModel('s-old', { rows: [], sessions, metadata });
  assert.equal(gone.scheduledTaskId, 'daily-check');
  assert.equal(gone.task, null);
  assert.deepEqual(gone.runs.map((run) => run.sessionId), ['s-old']);
  assert.equal(Runs.sessionHasRuns('s-old', { sessions, metadata }), true);
  assert.equal(Runs.sessionHasRuns('plain', { sessions, metadata }), false);
  assert.equal(Runs.runsTaskIdName('daily-check'), 'Daily check');
});

test('Runs pane markup: host pane chrome, header with Details, Running / Completed sections; not a routine run', () => {
  const html = renderToStaticMarkup(h(Pane.RunsBody, { sessionId: 's-failed', rows, sessions, metadata, state: {}, onOpenTask: () => {} }));
  assert.match(html, /class="srp-task-name">Daily check</);
  assert.match(html, />Details</);
  assert.match(html, /<h3 class="srp-heading">Running<\/h3>/);
  assert.match(html, /<h3 class="srp-heading">Completed<\/h3>/);
  assert.equal((html.match(/class="srp-run"/g) ?? []).length, 3);
  assert.match(html, /aria-current="page" data-status="failed"/);
  const second = renderToStaticMarkup(h(Pane.RunsBody, { sessionId: 's-failed', rows, sessions, metadata, state: {}, paneIndex: 1, onOpenTask: () => {} }));
  assert.doesNotMatch(second, />Details</, 'no Details link in a split view’s second pane');
  const pane = renderToStaticMarkup(h(Pane.SourceRunsPane, { sessionId: 'plain', sessions, metadata }));
  assert.match(pane, /class="source-file-panel detail-panel srp-pane" data-pane-kind="runs"/);
  assert.match(pane, /data-pane-header="runs"/);
  assert.match(pane, /Not a routine run/);
});

test('the Runs pane kind, its View options row and the wiring', () => {
  assert.ok(PANE_KINDS.includes('runs'));
  const items = titlebarViewOptionsItems({ session: true, hasRuns: true, panes: new Set() });
  assert.deepEqual(items.at(-1), { ...items.at(-1), kind: 'runs', label: 'Runs', icon: 'Clock', checked: false });
  assert.equal(titlebarViewOptionsItems({ session: true, panes: new Set() }).some((item) => item.kind === 'runs'), false);
  const main = source('src/main.jsx');
  assert.match(main, /hasRuns: mode === "code" && !!menu\.data && sessionHasRuns\(menu\.data\.id, \{ sessions, metadata: sessionMetadata \}\)/);
  assert.match(main, /\) : tileId === "runs" \? \(/);
  assert.match(main, /if \(tileId === "runs"\) return false;/);
  assert.match(main, /<SidebarRoutinesProvider value=\{sidebarRoutinesHost\}><div\n/);
  assert.match(source('src/source-sidebar-sections.jsx'), /if \(entry\.kind === 'routines'\) return <RoutinesSection/);
  assert.match(source('src/source-sidebar.jsx'), /withoutRoutineRuns\(listedSidebarSessions\(sourceSessions, sessionMetadata, engine\), routineRunsHidden\)/);
});
