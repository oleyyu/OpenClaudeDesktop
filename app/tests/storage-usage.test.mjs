// Settings › Storage, newest official dialog over OpenClaude's own areas: electron/storage-usage.cjs (measuring, stop,
// progress, Clear old run logs and its proof), src/storage-usage-model.mjs (copy) and the dialog rows under SSR.
// Everything runs on a temp fake userData and temp folders; no git, no network, no Electron.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { closeWhenSettled } from './support/vite-ssr-settle.mjs';

const app = path.resolve(import.meta.dirname, '..');
const require = createRequire(path.join(app, 'package.json'));
const { createStorageUsage, codeSessions, splitWorktrees } = require('./electron/storage-usage.cjs');
const model = await import('../src/storage-usage-model.mjs');

const DAY = 86400000;
const temp = () => fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'oc-storage-')));
const write = (file, bytes) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, typeof bytes === 'number' ? Buffer.alloc(bytes, 97) : bytes); };
const NOW = Date.UTC(2026, 11, 10);

/** A run record as workflow-service.cjs leaves it: origin.json (start), events.jsonl, meta.json (latest state). */
function run(root, id, { status = 'completed', sequence = 5, lastSequence = sequence, lastType = 'settled', completedAt = NOW - 40 * DAY, events = 300, name = id } = {}) {
  const dir = path.join(root, 'workflows', id);
  const meta = { id, threadId: 'thread-a', status, sequence, name, startedAt: completedAt - 1000, completedAt, workflowProgress: [{ type: 'workflow_agent', agentId: `agent-${id}` }] };
  write(path.join(dir, 'origin.json'), JSON.stringify({ id, threadId: 'thread-a', status: 'running', sequence: 0, name }));
  const lines = [];
  for (let n = 1; n < lastSequence; n++) lines.push(JSON.stringify({ sequence: n, at: completedAt - 1000 + n, event: { type: 'log', text: 'x'.repeat(Math.max(0, Math.floor(events / lastSequence))) } }));
  lines.push(JSON.stringify({ sequence: lastSequence, at: completedAt, event: { type: lastType, status } }));
  write(path.join(dir, 'events.jsonl'), lines.join('\n') + '\n');
  write(path.join(dir, 'meta.json'), JSON.stringify(meta));
  write(path.join(dir, 'journal.jsonl'), JSON.stringify({ agentId: `agent-${id}` }) + '\n');
  write(path.join(dir, 'result.json'), JSON.stringify({ ok: true }));
  return meta;
}

function fixture() {
  const userData = temp(), outside = temp();
  write(path.join(userData, 'attachments', 'mx1-aa-image.png'), 1000);
  write(path.join(userData, 'attachments', 'mx2-bb-image.png'), 500);
  write(path.join(userData, 'imports', 'chat-1.json'), 700);
  write(path.join(userData, 'cores', 'opencode', 'state', 'db'), 4000);
  write(path.join(userData, 'cores', 'antigravity', 'state', 'x.json'), 2000);
  write(path.join(userData, 'harness', 'providers.json'), 30);
  write(path.join(userData, 'Cache', 'Cache_Data', 'f'), 900);
  write(path.join(userData, 'GPUCache', 'data_0'), 100);
  write(path.join(userData, 'DawnWebGPUCache', 'data_1'), 50);
  write(path.join(userData, 'Partitions', 'preview', 'Cookies'), 60);
  write(path.join(userData, 'logs', 'renderer-errors.log'), 40);
  write(path.join(userData, 'sessions', 'thread-a', 'workflows', 'budgets', 'b.json'), 20);
  write(path.join(userData, 'preferences.json'), 10);
  run(userData, 'wf_old0001', { events: 3000 });
  const used = path.join(outside, 'repo', '.code', 'worktrees', 'used'), unused = path.join(outside, 'repo', '.code', 'worktrees', 'unused');
  write(path.join(used, 'src', 'a.js'), 3000);
  write(path.join(unused, 'b.js'), 1500);
  // A symlink to a big folder is never followed.
  write(path.join(outside, 'big', 'blob'), 50000);
  fs.symlinkSync(path.join(outside, 'big'), path.join(used, 'link'));
  const logs = path.join(outside, 'Logs');
  write(path.join(logs, 'main.log'), 80);
  const config = {
    threadIds: ['thread-a', 'thread-b', 'cowork-1'], archivedThreadIds: ['thread-c'],
    threadMetadata: { 'thread-a': { cwd: used }, 'thread-b': { cwd: path.join(outside, 'repo') } },
    sessionMetadata: { 'cowork-1': { surface: 'cowork' } },
    worktreeDirectories: [used, unused],
  };
  return { userData, outside, used, unused, logs, config };
}

test('measure: every OpenClaude area, exact bytes, worktree progress, symlinks not followed', async () => {
  const f = fixture(), progress = [];
  const usage = createStorageUsage({ userData: f.userData, logs: [f.logs], getConfig: () => f.config, now: () => NOW,
    coreLabel: id => ({ opencode: 'OpenCode', antigravity: 'Antigravity', deepseek: 'DeepSeek Harness' })[id], onProgress: scan => progress.push(scan) });
  const report = await usage.measure();
  const area = id => report.areas.find(entry => entry.id === id), kind = (id, kindId) => area(id).kinds.find(entry => entry.id === kindId)?.bytes;
  assert.deepEqual(report.areas.map(entry => entry.id), ['code', 'workflows', 'attachments', 'imports', 'engines', 'app']);
  assert.equal(report.incomplete, false); assert.equal(report.stopped, false);
  assert.equal(area('code').sessionCount, 3, 'open + archived, the Cowork session left out');
  assert.equal(area('code').worktreeCount, 2);
  assert.equal(kind('code', 'worktrees'), 3000, 'the used worktree; its symlinked folder is not counted');
  assert.equal(kind('code', 'unusedWorktrees'), 1500);
  assert.equal(kind('code', 'sessionFiles'), 20);
  const wf = path.join(f.userData, 'workflows', 'wf_old0001'), size = name => fs.statSync(path.join(wf, name)).size;
  assert.equal(kind('workflows', 'logs'), size('events.jsonl') + size('origin.json'));
  assert.equal(kind('workflows', 'summaries'), size('meta.json') + size('journal.jsonl') + size('result.json'));
  assert.equal(area('workflows').runCount, 1);
  assert.equal(area('attachments').bytes, 1500); assert.equal(area('attachments').fileCount, 2);
  assert.equal(area('imports').bytes, 700); assert.equal(area('imports').fileCount, 1);
  assert.deepEqual(area('engines').kinds.map(entry => [entry.id, entry.label, entry.bytes]), [['opencode', 'OpenCode', 4000], ['antigravity', 'Antigravity', 2000], ['deepseek', 'DeepSeek Harness', 30]]);
  assert.deepEqual(area('app').kinds.map(entry => [entry.id, entry.bytes]), [['web', 1050], ['panes', 60], ['logs', 120], ['other', 10]]);
  assert.equal(report.bytes, report.areas.reduce((sum, entry) => sum + entry.bytes, 0));
  assert.equal(report.computedAt, NOW);
  const last = progress.at(-1);
  assert.equal(last.worktreesTotal, 2); assert.equal(last.worktreesDone, 2); assert.equal(last.stopped, false);
  assert.ok(progress.some(scan => scan.current === 'used'), 'the folder being measured is named (its base name only)');
  assert.ok(last.files >= 15 && last.bytes > 0);
});

test('measure: stop() ends it with what was measured, as a lower bound; a newer measure supersedes', async () => {
  const f = fixture();
  const usage = createStorageUsage({ userData: f.userData, logs: [], getConfig: () => f.config, now: () => NOW });
  const pending = usage.measure();
  assert.equal(usage.measuring, true);
  assert.equal(usage.stop(), true);
  const stopped = await pending;
  assert.equal(stopped.stopped, true); assert.equal(stopped.incomplete, true);
  assert.equal(usage.measuring, false); assert.equal(usage.stop(), false);
  const first = usage.measure(), second = usage.measure();
  assert.equal((await first).stopped, true);
  assert.equal((await second).stopped, false);
});

test('measure: no worktrees, no workflow folder: only the areas that exist', async () => {
  const userData = temp();
  write(path.join(userData, 'Cache', 'f'), 10);
  const report = await createStorageUsage({ userData, getConfig: () => ({ threadIds: [] }) }).measure();
  assert.deepEqual(report.areas.map(entry => entry.id), ['code', 'app']);
  assert.equal(report.areas[0].sessionCount, 0);
});

test('helpers: Code sessions skip Cowork; worktrees split by whether a session works in them', () => {
  const f = fixture();
  assert.deepEqual(codeSessions(f.config), ['thread-a', 'thread-b', 'thread-c']);
  assert.deepEqual(splitWorktrees(f.config), { used: [f.used], unused: [f.unused] });
});

test('Clear old run logs: only finished runs whose meta.json holds their last event; running ones never', async () => {
  const userData = temp(), running = new Set(['wf_inmemory1']);
  const old = run(userData, 'wf_old0001', { events: 5000, name: 'Big review' });
  run(userData, 'wf_failed01', { status: 'failed', events: 800 });
  run(userData, 'wf_recent01', { completedAt: NOW - 2 * DAY });
  run(userData, 'wf_running1', { status: 'running', lastType: 'log' });
  run(userData, 'wf_inmemory1', {});
  run(userData, 'wf_lagging1', { sequence: 4, lastSequence: 5 }); // events.jsonl ran past meta.json: not proven
  run(userData, 'wf_nosettle', { lastType: 'log' });
  write(path.join(userData, 'workflows', 'not-a-run', 'meta.json'), '{}');
  const usage = createStorageUsage({ userData, getConfig: () => ({}), now: () => NOW, isWorkflowRunning: id => running.has(id) });
  const { preview } = await usage.previewWorkflowLogs(30);
  const wf = id => path.join(userData, 'workflows', id), size = (id, name) => fs.statSync(path.join(wf(id), name)).size;
  const bytes = id => size(id, 'events.jsonl') + size(id, 'origin.json');
  assert.equal(preview.count, 2);
  assert.equal(preview.bytes, bytes('wf_old0001') + bytes('wf_failed01'));
  assert.deepEqual(preview.examples.map(entry => entry.title), ['Big review', 'wf_failed01'], 'largest first');
  assert.equal(preview.runningCount, 2, 'the running record and the run the service still runs');
  assert.equal((await usage.previewWorkflowLogs(0)).preview.count, 3, 'Any includes the recent one');
  await assert.rejects(usage.previewWorkflowLogs(12), /Unknown cleanup window/);

  const again = (await usage.previewWorkflowLogs(30)).preview;
  // Changed since the preview: meta.json rewritten (a resume), so it is kept.
  const failedMeta = JSON.parse(fs.readFileSync(path.join(wf('wf_failed01'), 'meta.json'), 'utf8'));
  fs.writeFileSync(path.join(wf('wf_failed01'), 'meta.json'), JSON.stringify({ ...failedMeta, note: 'changed' }));
  const expected = bytes('wf_old0001');
  const result = await usage.clearWorkflowLogs(again.token);
  assert.deepEqual(result, { cleared: 1, kept: 1, failed: 0, bytes: expected });
  assert.equal(fs.existsSync(path.join(wf('wf_old0001'), 'events.jsonl')), false);
  assert.equal(fs.existsSync(path.join(wf('wf_old0001'), 'origin.json')), false);
  for (const name of ['meta.json', 'journal.jsonl', 'result.json']) assert.ok(fs.existsSync(path.join(wf('wf_old0001'), name)), `${name} stays`);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(wf('wf_old0001'), 'meta.json'), 'utf8')), old);
  for (const id of ['wf_failed01', 'wf_recent01', 'wf_running1', 'wf_inmemory1', 'wf_lagging1', 'wf_nosettle'])
    assert.ok(fs.existsSync(path.join(wf(id), 'events.jsonl')) && fs.existsSync(path.join(wf(id), 'origin.json')), `${id} untouched`);
  // A plan runs once; an unknown token does nothing.
  assert.equal((await usage.clearWorkflowLogs(again.token)).errorCode, 'expired');
  assert.equal((await usage.clearWorkflowLogs('nope')).errorCode, 'expired');
});

test('Clear old run logs: a run that starts again after the preview is left alone', async () => {
  const userData = temp(), running = new Set();
  run(userData, 'wf_old0001', {});
  const usage = createStorageUsage({ userData, getConfig: () => ({}), now: () => NOW, isWorkflowRunning: id => running.has(id) });
  const { preview } = await usage.previewWorkflowLogs(0);
  running.add('wf_old0001');
  assert.deepEqual(await usage.clearWorkflowLogs(preview.token), { cleared: 0, kept: 1, failed: 0, bytes: 0 });
  assert.ok(fs.existsSync(path.join(userData, 'workflows', 'wf_old0001', 'events.jsonl')));
});

test('Clear old run logs: workflow-service loads a cleared run exactly as before (Tasks card, Resume, agent threads)', async () => {
  const userData = temp(), root = path.join(userData, 'workflows'), id = 'wf_real0001', dir = path.join(root, id);
  // The record as workflow-service.cjs writes it: origin.json at start, one events.jsonl line and a meta.json persist per
  // event (the real reducer, src/workflow-progress-model.mjs).
  const { workflowEvent } = await import('../src/workflow-progress-model.mjs');
  const startedAt = NOW - 40 * DAY;
  let state = { id, threadId: 'thread-a', status: 'running', sequence: 0, name: 'Real run', startedAt, workflowProgress: [] };
  write(path.join(dir, 'origin.json'), JSON.stringify(state));
  const events = [{ type: 'phase', title: 'Review' }, { type: 'start', id: 'a1', kind: 'agent', label: 'Reviewer', phase: 'Review' },
    { type: 'end', id: 'a1', status: 'completed' }, { type: 'settled', status: 'completed', result: 'ok' }];
  const lines = [];
  events.forEach((event, index) => { const at = startedAt + 1000 * (index + 1); state = workflowEvent(state, event, at); lines.push(JSON.stringify({ sequence: state.sequence, at, event })); });
  write(path.join(dir, 'events.jsonl'), lines.join('\n') + '\n');
  write(path.join(dir, 'meta.json'), JSON.stringify(state));
  write(path.join(dir, 'journal.jsonl'), JSON.stringify({ agentId: 'agent-thread-1' }) + '\n');
  const { createWorkflowService } = require('./electron/workflow-service.cjs');
  const plain = value => JSON.parse(JSON.stringify(value));
  const load = async () => {
    const service = createWorkflowService({ root, getConfig: () => ({ threadIds: ['thread-a'] }), emit() {}, enabled: () => true });
    await service.ready;
    return { run: plain(service.get(id)), agents: [...service.agentIds()].sort() };
  };
  const before = await load();
  assert.equal(before.run.status, 'completed');
  const usage = createStorageUsage({ userData, getConfig: () => ({}), now: () => NOW, isWorkflowRunning: () => false });
  const { preview } = await usage.previewWorkflowLogs(0);
  assert.equal(preview.count, 1);
  assert.equal((await usage.clearWorkflowLogs(preview.token)).cleared, 1);
  assert.equal(fs.existsSync(path.join(dir, 'events.jsonl')) || fs.existsSync(path.join(dir, 'origin.json')), false);
  const afterClear = await load();
  assert.deepEqual(afterClear, before, 'the same run and the same hidden agent threads');
});

test('model: scan line, area descriptions, run-log outcomes', () => {
  assert.equal(model.scanProgressText({ worktreesDone: 1, worktreesTotal: 3, files: 1234, bytes: 2048 }), 'Measuring 1 of 3 worktrees · 1234 files · 2 KB so far');
  assert.equal(model.scanProgressText({ worktreesDone: 0, worktreesTotal: 0, files: 1, bytes: 0 }), '1 file · 0 B so far');
  assert.equal(model.scanStatus({ measuring: true, scan: null, hasValue: true }), 'Refreshing…');
  assert.equal(model.scanStatus({ measuring: false, finished: 'stopped' }), 'Stopped measuring.');
  assert.equal(model.scanStatus({ measuring: true, stopRequested: true }), 'Stopping…');
  assert.equal(model.areaDescription({ id: 'code', sessionCount: 3, worktreeCount: 2 }), '3 sessions and 2 worktrees.');
  assert.equal(model.areaDescription({ id: 'code', sessionCount: 1, worktreeCount: 0 }), '1 session.');
  assert.equal(model.areaDescription({ id: 'workflows', runCount: 7 }), 'Records of 7 workflow runs: logs, summaries and results.');
  assert.equal(model.formatBytes(32101207), '30.6 MB');
  assert.deepEqual(model.workflowOutcome({ cleared: 2, kept: 1, failed: 0, bytes: 2048 }), { success: 'Cleared the logs of 2 runs (2 KB).', error: '1 run was left alone (running or changed since).' });
  assert.deepEqual(model.workflowOutcome({ errorCode: 'expired' }), { retry: true });
  assert.equal(model.workflowConfirmLabel(1), 'Clear logs of 1 run');
  assert.equal(model.workflowWindowLabel(0), 'Any'); assert.equal(model.workflowWindowLabel(30), '30+ days');
  const areas = model.storageAreas({ areas: [{ id: 'app', label: 'App caches and logs', bytes: 1, kinds: [] }, { id: 'engines', label: 'Engine data', bytes: 2, kinds: [{ id: 'opencode', label: 'OpenCode', core: 'opencode', bytes: 2 }] }] });
  assert.deepEqual(areas.map(area => [area.id, area.color]), [['engines', 'var(--cds-chart-categorical-3)'], ['app', 'var(--cds-chart-muted)']]);
});

let server, React, render, dialog;
before(async () => {
  createRequire(path.join(app, 'package.json'))('react-dom').createPortal = children => children;
  globalThis.document ??= { cookie: '', body: { nodeType: 1 }, documentElement: { dataset: {}, dir: 'ltr', getAttribute: () => null, hasAttribute: () => false },
    createElement: () => ({ relList: { supports: () => false } }) };
  React = (await import('react')).default;
  ({ renderToStaticMarkup: render } = await import('react-dom/server'));
  const { createServer } = await import('vite'), react = (await import('@vitejs/plugin-react')).default;
  server = await createServer({ configFile: false, root: app, plugins: [react()], server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom', logLevel: 'error' });
  dialog = await server.ssrLoadModule('/src/source-storage-dialog.jsx');
});
after(() => closeWhenSettled(server));

const REPORT = { computedAt: NOW, bytes: 6000, incomplete: false, stopped: false, areas: [
  { id: 'code', label: 'Code sessions and worktrees', bytes: 3000, sessionCount: 3, worktreeCount: 1, kinds: [{ id: 'worktrees', label: 'Session worktrees', bytes: 3000 }, { id: 'unusedWorktrees', label: 'Worktrees no session uses', bytes: 0 }, { id: 'sessionFiles', label: 'Session files', bytes: 0 }] },
  { id: 'workflows', label: 'Workflow runs', bytes: 1000, runCount: 2, kinds: [{ id: 'logs', label: 'Run logs', bytes: 900 }, { id: 'summaries', label: 'Run summaries and results', bytes: 100 }] },
  { id: 'attachments', label: 'Attachments', bytes: 500, fileCount: 2, kinds: [] },
  { id: 'engines', label: 'Engine data', bytes: 1400, kinds: [{ id: 'opencode', label: 'OpenCode', core: 'opencode', bytes: 1400 }] },
  { id: 'app', label: 'App caches and logs', bytes: 100, kinds: [{ id: 'web', label: 'Web cache', bytes: 100 }] },
] };

test('dialog rows: Disk space used, each area with its size, details and actions (SSR)', () => {
  const html = render(React.createElement(dialog.StorageUsageRows, { value: REPORT, onCodeCleanup() {}, onWorkflowCleanup() {}, onClearCache() {} }));
  assert.match(html, /<span class="settings-row-title">Disk space used<\/span>/);
  assert.match(html, /Checked <time[^>]*class="source-timestamp ss-storage-when">/);
  assert.match(html, /class="ss-storage-size ss-storage-total-size">5\.9 KB</);
  for (const label of ['Code sessions and worktrees', 'Workflow runs', 'Attachments', 'Engine data', 'App caches and logs'])
    assert.ok(html.includes(`<span class="settings-row-title">${label}</span>`), label);
  assert.match(html, /3 sessions and 1 worktree\./);
  assert.match(html, />Clean up inactive sessions…<\/span><\/button>/);
  assert.match(html, />Clear old run logs…<\/span><\/button>/);
  assert.match(html, />Clear cache and restart…<\/span><\/button>/);
  assert.match(html, /aria-label="Engine data details"/);
  assert.match(html, /2 pasted images\. Kept, because conversations may still show them\./);
  assert.match(html, /<li><i data-area="engines"><\/i><span>Engine data<\/span><span>1\.4 KB<\/span><\/li>/);
  assert.doesNotMatch(html, /Remove unused attachments/, 'attachments are shown only');
  const lower = render(React.createElement(dialog.StorageUsageRows, { value: { ...REPORT, incomplete: true }, measuring: true, scan: { worktreesDone: 0, worktreesTotal: 1, files: 3, bytes: 10 } }));
  assert.match(lower, /Measuring 0 of 1 worktree · 3 files · 10 B so far/);
  assert.match(lower, /<span class="ssu-muted">At least<\/span> 5\.9 KB/);
  assert.match(lower, /Some folders weren’t measured, so the total could be higher\./);
  assert.doesNotMatch(lower, /Clean up inactive sessions/, 'no action without its handler');
});

test('wiring: Settings and the official desktop page open the new dialog; main has the storage cases', () => {
  const source = name => fs.readFileSync(path.join(app, name), 'utf8');
  for (const file of ['src/source-settings.jsx', 'src/source-settings-desktop.jsx'])
    assert.ok(source(file).includes("import { StorageUsageDialog as StorageDialog } from './source-storage-dialog.jsx';"), file);
  const main = source('electron/main.cjs');
  assert.match(main, /case "storage-usage": case "storage-usage-stop": case "storage-workflow-logs-preview": case "storage-workflow-logs-clear": \{/);
  assert.match(main, /onProgress:scan=>emit\(\{kind:"storage-usage-progress",\.\.\.scan\}\)/);
});

test('dialog shell: first measure shows the loading rows and Stop; Clear old run logs opens on 30+ days (SSR)', () => {
  const pending = () => new Promise(() => {});
  const html = render(React.createElement(dialog.StorageUsageDialog, { call: pending, settingsRoot: { current: null }, onClose() {} }));
  assert.match(html, /<h2 id="[^"]+">Storage<\/h2>/);
  assert.match(html, /<span class="settings-row-title">Disk space used<\/span>/);
  assert.match(html, /<span class="settings-row-title">Workflow runs<\/span>/);
  assert.match(html, /aria-busy="true"/);
  assert.match(html, />Open folder<\/span><\/button>/);
  assert.match(html, />Stop<\/span><\/button>/);
  assert.doesNotMatch(html, />Refresh<\/span>/);
  const logs = render(React.createElement(dialog.WorkflowLogsDialog, { open: true, call: pending, onClose() {}, onDone() {} }));
  assert.match(logs, /Clear old run logs/);
  assert.match(logs, /Checking workflow runs…/);
  for (const label of ['Any', '7+ days', '30+ days', '90+ days']) assert.ok(logs.includes(`>${label}<`), label);
});
