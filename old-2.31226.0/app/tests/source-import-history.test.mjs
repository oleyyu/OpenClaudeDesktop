// Code › Import history (ported from the 0.3 line): the dialog's model (src/import-history-model.mjs: names, filter,
// groups, labels, preview rows, the import flow), the dialog server-rendered in this generation's own controls from a
// seeded state (effects don't run under renderToStaticMarkup), the Code sidebar row and the ⌘K action, the main.jsx
// wiring, and zh-CN coverage of every string the dialog, its model and the row use.
// Fixtures are synthetic; no real chat content.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import {
  ALL_SOURCES, NEEDS_CORE_SWITCH, PENDING_IMPORT_KEY, defaultCore, folderName, groupSessions, importErrorCode, importWarnings, importedNotice,
  installedCores, messageCountLabel, previewRows, relativeTimeLabel, resumePendingImport, runImport, savePendingImport, scannedLocations,
  sessionTitle, sourceFilters, sourceLabel, takePendingImport, toMillis,
} from '../src/import-history-model.mjs';
import { setLocale } from '../electron/i18n/index.mjs';
import { paletteActions } from '../src/sidebar-palette-model.mjs';
import zh from '../electron/i18n/zh-CN/index.mjs';

const app = path.resolve(import.meta.dirname, '..');
createRequire(path.join(app, 'package.json'))('react-dom').createPortal = children => children;
globalThis.innerWidth = 1200;
globalThis.document ??= { body: { nodeType: 1 }, documentElement: { dataset: {}, getAttribute: () => null } };
let server, React, render, load;
before(async () => {
  React = (await import('react')).default;
  ({ renderToStaticMarkup: render } = await import('react-dom/server'));
  const { createServer } = await import('vite'), react = (await import('@vitejs/plugin-react')).default;
  server = await createServer({ configFile: false, root: app, plugins: [react()], server: { middlewareMode: true, hmr: false, ws: false, watch: null }, appType: 'custom', logLevel: 'error' });
  load = (file) => server.ssrLoadModule(file);
});
after(() => server?.close());

// 2026-11-01 15:00 local.
const NOW = new Date(2026, 10, 1, 15, 0, 0).getTime();
const HOUR = 3600e3, DAY = 24 * HOUR;
const SOURCES = [
  { source: 'codex', label: 'Codex', available: true, experimental: false, roots: ['/fixture/home/.codex'] },
  { source: 'claude-code', label: 'Claude Code', available: true, experimental: false, roots: ['/fixture/home/.claude/projects'] },
  { source: 'gemini', label: 'Gemini CLI', available: true, experimental: true, roots: ['/fixture/home/.gemini/tmp'] },
  { source: 'cursor', label: 'Cursor', available: false, experimental: true, roots: [] },
];
const summary = (fields) => ({ sourcePath: '/fixture/x', gitBranch: null, model: null, archived: false, parentId: null, isSubagent: false, fidelity: 'full', experimental: false, warnings: [], ...fields });
const SESSIONS = [
  summary({ key: 'codex:a1', source: 'codex', sourceId: 'a1', title: 'Fix the parser', firstPrompt: 'please fix', cwd: '/fixture/work/parser', createdAt: NOW - 3 * HOUR, updatedAt: NOW - 2 * HOUR, messageCount: 12, gitBranch: 'main', model: 'gpt-fixture' }),
  summary({ key: 'claude-code:b2', source: 'claude-code', sourceId: 'b2', title: '', firstPrompt: '  Add a\nlogin page  ', cwd: '/fixture/work/web/', createdAt: NOW - DAY - HOUR, updatedAt: NOW - DAY - HOUR }),
  summary({ key: 'gemini:c3', source: 'gemini', sourceId: 'c3', title: 'Old notes', firstPrompt: '', cwd: '', createdAt: NOW - 40 * DAY, updatedAt: NOW - 40 * DAY, messageCount: 1, experimental: true, fidelity: 'partial' }),
];
const TURNS = [
  { id: 't1', status: 'completed', items: [
    { type: 'userMessage', id: 'u1', content: [{ type: 'text', text: 'Fix the parser please' }, { type: 'localImage', path: '/fixture/a.png' }] },
    { type: 'reasoning', id: 'r1', summary: ['hidden'] },
    { type: 'commandExecution', id: 'c1', command: 'npm   test', status: 'completed' },
    { type: 'fileChange', id: 'f1', changes: [{ path: '/fixture/work/parser/src/lex.js', kind: 'update' }] },
    { type: 'mcpToolCall', id: 'm1', server: 'docs', tool: 'search' },
    { type: 'agentMessage', id: 'a1', text: 'Fixed the lexer.' },
  ] },
  { id: 't2', status: 'completed', items: [{ type: 'contextCompaction', id: 'k1' }, { type: 'webSearch', id: 'w1', query: 'tokenizer' }] },
];
const CORES = { selected: 'codex', cores: [{ id: 'deepseek', name: 'DeepSeek Harness', installed: true }, { id: 'codex', name: 'Codex', installed: true }, { id: 'kimi', name: 'Kimi Code', installed: false }] };

function fakeCall(overrides = {}) {
  const calls = [];
  const call = async (action, params = {}) => {
    calls.push([action, params]);
    const handler = overrides[`${action}:${params.op}`];
    if (handler) return handler(params, calls);
    if (action === 'chat-import' && params.op === 'sources') return SOURCES.map(({ source, label, available, experimental, roots }) => ({ source, label, available, experimental, roots }));
    if (action === 'chat-import' && params.op === 'list') return { sessions: SESSIONS, counts: { codex: 1, 'claude-code': 1, gemini: 1 }, total: 3, hasMore: false };
    if (action === 'chat-import' && params.op === 'preview') return { session: SESSIONS.find((s) => s.key === params.key), turns: TURNS, truncated: true };
    if (action === 'chat-import' && params.op === 'import') return { threadId: 'thread-new', strategy: 'inject', warnings: [], sessionMetadata: { importedFrom: { strategy: 'inject' } } };
    if (action === 'cores' && params.op === 'list') return CORES;
    throw new Error(`unexpected ${action} ${params.op}`);
  };
  return { call, calls };
}
function memoryStorage() {
  const map = new Map();
  return { map, getItem: (k) => (map.has(k) ? map.get(k) : null), setItem: (k, v) => map.set(k, String(v)), removeItem: (k) => map.delete(k) };
}
const text = (html) => html.replace(/<[^>]*>/g, ' ').replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/[-]/g, ' ').replace(/\s+/g, ' ').trim();

test('model: source names, filters (available only, experimental flagged, counts) and scanned locations', () => {
  assert.equal(sourceLabel('dsh'), 'DeepSeek Harness');
  assert.equal(sourceLabel('codex', [{ source: 'codex', label: 'Codex CLI' }]), 'Codex CLI', "main's label wins");
  assert.equal(sourceLabel('mystery'), 'mystery');
  const filters = sourceFilters(SOURCES, SESSIONS);
  assert.deepEqual(filters.map((f) => [f.value, f.label, f.experimental, f.count]),
    [[ALL_SOURCES, 'All', false, 3], ['codex', 'Codex', false, 1], ['claude-code', 'Claude Code', false, 1], ['gemini', 'Gemini CLI', true, 1]]);
  // main's per-source counts (the whole store for the search, not only the page shown).
  assert.deepEqual(sourceFilters(SOURCES, { codex: 812, gemini: 4 }).map((f) => f.count), [816, 812, 0, 4]);
  assert.deepEqual(scannedLocations(SOURCES).map((p) => [p.label, p.roots]), [['Codex', ['/fixture/home/.codex']], ['Claude Code', ['/fixture/home/.claude/projects']], ['Gemini CLI', ['/fixture/home/.gemini/tmp']], ['Cursor', []]]);
});

test('model: titles, folders, timestamps, relative-time and count labels', () => {
  assert.equal(sessionTitle(SESSIONS[0]), 'Fix the parser');
  assert.equal(sessionTitle(SESSIONS[1]), 'Add a login page', 'first prompt on one line');
  assert.equal(sessionTitle({}), 'Untitled conversation');
  assert.equal([...sessionTitle({ title: 'x'.repeat(300) })].length, 120);
  assert.equal(folderName('/fixture/work/web/'), 'web');
  assert.equal(folderName(''), '');
  assert.equal(toMillis(1_700_000_000), 1_700_000_000_000, 'seconds');
  assert.equal(toMillis(1_700_000_000_123), 1_700_000_000_123, 'ms');
  assert.equal(toMillis('2026-11-01T00:00:00.000Z'), Date.parse('2026-11-01T00:00:00.000Z'));
  assert.equal(toMillis(null), null);
  assert.equal(relativeTimeLabel(NOW - 20e3, NOW), 'Just now');
  assert.equal(relativeTimeLabel(NOW - 5 * 60e3, NOW), '5m ago');
  assert.equal(relativeTimeLabel(NOW - 2 * HOUR, NOW), '2h ago');
  assert.equal(relativeTimeLabel(NOW - 3 * DAY, NOW), '3d ago');
  assert.match(relativeTimeLabel(NOW - 40 * DAY, NOW), /2026/);
  assert.equal(relativeTimeLabel(null, NOW), '');
  assert.equal(messageCountLabel(1), '1 message');
  assert.equal(messageCountLabel(12), '12 messages');
  assert.equal(messageCountLabel(undefined), '');
});

test('model: recency groups newest first', () => {
  const groups = groupSessions([...SESSIONS].reverse(), NOW);
  assert.deepEqual(groups.map((g) => [g.key, g.label, g.sessions.map((s) => s.key)]),
    [['today', 'Today', ['codex:a1']], ['yesterday', 'Yesterday', ['claude-code:b2']], ['older', 'Older', ['gemini:c3']]]);
});

test('model: core picker lists installed cores (running one always) and defaults to the running core', () => {
  const cores = installedCores(CORES, 'deepseek');
  assert.deepEqual(cores, [{ id: 'deepseek', name: 'DeepSeek Harness' }, { id: 'codex', name: 'Codex' }]);
  assert.equal(defaultCore(cores, 'deepseek', 'codex'), 'deepseek');
  assert.equal(defaultCore(cores, null, 'codex'), 'codex');
  assert.equal(defaultCore(cores, 'gone', null), 'deepseek');
  assert.deepEqual(installedCores({}, 'kimi', (id) => `Name ${id}`), [{ id: 'kimi', name: 'Name kimi' }], 'no list: the running core');
});

test('model: preview rows are user/assistant bubbles and one line per tool; reasoning left out', () => {
  assert.deepEqual(previewRows(TURNS).map((r) => [r.kind, r.text]), [
    ['user', 'Fix the parser please\n[Image]'], ['tool', 'npm test'], ['tool', 'Edited lex.js'], ['tool', 'docs · search'],
    ['assistant', 'Fixed the lexer.'], ['note', 'Earlier messages were summarized'], ['tool', 'Searched “tokenizer”'],
  ]);
  assert.deepEqual(previewRows(null), []);
});

test('model: needs-core-switch is read from a resolved code, an error field, Error.code or the message', () => {
  assert.equal(importErrorCode({ code: NEEDS_CORE_SWITCH, target: 'codex' }), NEEDS_CORE_SWITCH);
  assert.equal(importErrorCode({ error: NEEDS_CORE_SWITCH }), NEEDS_CORE_SWITCH);
  assert.equal(importErrorCode(Object.assign(new Error('x'), { code: NEEDS_CORE_SWITCH })), NEEDS_CORE_SWITCH);
  assert.equal(importErrorCode(new Error('needs-core-switch: start Codex first')), NEEDS_CORE_SWITCH);
  assert.equal(importErrorCode({ threadId: 't' }), null);
  assert.equal(importErrorCode(new Error('disk full')), null);
});

test('import: into the running core it is one import call', async () => {
  const { call, calls } = fakeCall();
  const switched = [];
  const result = await runImport({ call, key: 'codex:a1', target: 'deepseek', currentCore: 'deepseek', jobId: 'import-j1', pageLoad: 'P1', switchCore: async (id) => { switched.push(id); } });
  assert.deepEqual(result, { threadId: 'thread-new', strategy: 'inject', warnings: [], trimmed: null, redacted: 0, sessionMetadata: { importedFrom: { strategy: 'inject' } } });
  assert.deepEqual(calls, [['chat-import', { op: 'import', key: 'codex:a1', jobId: 'import-j1', pageLoad: 'P1', target: 'deepseek' }]]);
  assert.deepEqual(switched, []);
});

test('import: another core switches first; a reload leaves it pending and the reloaded page finishes it', async () => {
  const storage = memoryStorage();
  const { call, calls } = fakeCall();
  const switched = [];
  const pending = await runImport({ call, key: 'claude-code:b2', target: 'codex', targetName: 'Codex', title: 'Add a login page', currentCore: 'deepseek', storage,
    jobId: 'import-j2', pageLoad: 'P1', switchCore: async (id) => { switched.push(id); return { reload: true, b: { connected: true } }; }, now: () => NOW });
  assert.deepEqual(pending, { pending: true });
  assert.deepEqual(switched, ['codex']);
  assert.deepEqual(calls, [], 'nothing imported before the reload');
  assert.deepEqual(JSON.parse(storage.getItem(PENDING_IMPORT_KEY)), { key: 'claude-code:b2', target: 'codex', targetName: 'Codex', title: 'Add a login page', jobId: 'import-j2', pageLoad: 'P1', at: NOW });
  // The page that saved it never resumes it itself (its own runImport owns it).
  const started = [];
  assert.equal(await resumePendingImport({ call, storage, currentCore: 'codex', pageLoad: 'P1', now: () => NOW + 1000 }), null);
  assert.ok(storage.getItem(PENDING_IMPORT_KEY), 'left in place');
  // After the reload (a new page load), on Codex: the same job id, so main runs it once.
  const done = await resumePendingImport({ call, storage, currentCore: 'codex', pageLoad: 'P2', onStart: (entry) => started.push(entry.title), now: () => NOW + 5000 });
  assert.equal(done.threadId, 'thread-new');
  assert.equal(done.title, 'Add a login page');
  assert.deepEqual(started, ['Add a login page'], 'a visible status before the import call');
  assert.deepEqual(calls, [['chat-import', { op: 'import', key: 'claude-code:b2', jobId: 'import-j2', pageLoad: 'P2', target: 'codex' }]]);
  assert.equal(storage.getItem(PENDING_IMPORT_KEY), null, 'consumed');
  assert.equal(await resumePendingImport({ call, storage, currentCore: 'codex', pageLoad: 'P3' }), null, 'only once');
});

test('import: a switch without a reload imports at once (exactly once, even for a window that started disconnected)', async () => {
  const storage = memoryStorage();
  const { call, calls } = fakeCall();
  // A window that started disconnected: its resume hook runs when the switch connects it, during runImport.
  let resumed = null;
  const result = await runImport({ call, key: 'codex:a1', target: 'kimi', currentCore: 'deepseek', storage, pageLoad: 'P1',
    switchCore: async () => { resumed = await resumePendingImport({ call, storage, currentCore: 'kimi', pageLoad: 'P1' }); return { reload: false, b: { connected: true } }; } });
  assert.equal(resumed, null, 'the resume path only takes a previous page load\'s entry');
  assert.equal(result.threadId, 'thread-new');
  assert.equal(calls.length, 1);
  assert.equal(storage.getItem(PENDING_IMPORT_KEY), null);
  await assert.rejects(runImport({ call, key: 'codex:a1', target: 'kimi', targetName: 'Kimi Code', currentCore: 'deepseek', storage, switchCore: async () => ({ reload: false, b: { connected: false } }) }),
    /Couldn’t switch to Kimi Code to continue this conversation\./);
  assert.equal(storage.getItem(PENDING_IMPORT_KEY), null);
  await assert.rejects(runImport({ call, key: 'codex:a1', target: 'kimi', currentCore: 'deepseek', storage, switchCore: async () => { throw new Error('download first'); } }), /download first/);
  assert.equal(storage.getItem(PENDING_IMPORT_KEY), null);
});

test('import: main answering needs-core-switch runs the core switch and retries once', async () => {
  for (const answer of [() => ({ code: NEEDS_CORE_SWITCH, target: 'codex' }), () => { throw new Error('needs-core-switch'); }]) {
    let attempts = 0;
    const { call, calls } = fakeCall({ 'chat-import:import': () => (++attempts === 1 ? answer() : { threadId: 'thread-2', strategy: 'resume' }) });
    const switched = [];
    const result = await runImport({ call, key: 'codex:a1', target: 'codex', currentCore: 'codex', storage: memoryStorage(), switchCore: async (id) => { switched.push(id); return { reload: false, b: { connected: true } }; } });
    assert.deepEqual([result.threadId, result.strategy], ['thread-2', 'resume']);
    assert.deepEqual(switched, ['codex']);
    assert.equal(calls.length, 2);
  }
  const { call } = fakeCall({ 'chat-import:import': () => ({ code: NEEDS_CORE_SWITCH }) });
  await assert.rejects(runImport({ call, key: 'k:1', target: 'codex', targetName: 'Codex', currentCore: 'codex', switchCore: async () => ({ reload: false }) }), /Couldn’t switch to Codex/);
  const empty = fakeCall({ 'chat-import:import': () => ({}) });
  await assert.rejects(runImport({ call: empty.call, key: 'k:1' }), /The conversation couldn’t be imported\./);
});

test('pending import: stale, malformed or landed on another core is not run', async () => {
  const storage = memoryStorage();
  savePendingImport(storage, { key: 'codex:a1', target: 'codex', pageLoad: 'P0' }, NOW);
  assert.equal(takePendingImport(storage, NOW, undefined, { pageLoad: 'P0' }), null, 'the page load that saved it');
  assert.equal(takePendingImport(storage, NOW + 10 * 60e3, undefined, { pageLoad: 'P1' }), null, 'older than five minutes');
  assert.equal(storage.getItem(PENDING_IMPORT_KEY), null, 'a stale entry is dropped');
  storage.setItem(PENDING_IMPORT_KEY, '{nope');
  assert.equal(takePendingImport(storage, NOW, undefined, { pageLoad: 'P1' }), null);
  savePendingImport(storage, { key: 'codex:a1', target: 'codex', targetName: 'Codex', pageLoad: 'P0' }, NOW);
  const { call, calls } = fakeCall();
  await assert.rejects(resumePendingImport({ call, storage, currentCore: 'deepseek', pageLoad: 'P1', now: () => NOW }), /Couldn’t switch to Codex/);
  assert.deepEqual(calls, []);
  assert.equal(importedNotice({ strategy: 'handoff' }, 'Kimi Code'), 'Kimi Code received the earlier conversation as context.');
  assert.equal(importedNotice({ strategy: 'native', warnings: [] }), '');
});

test('notices: warning codes become sentences (zh-CN too), never raw codes; a trimmed import says how much was kept', () => {
  const result = { strategy: 'handoff', warnings: ['truncated', 'secrets-redacted', 'inject-failed', 'title-not-set', 'no-display-history', 'mystery-code', 'native-failed: boom'], trimmed: { kept: 40, total: 300 }, redacted: 3 };
  const lines = importWarnings(result, 'Codex');
  assert.deepEqual(lines, [
    'This conversation is long: Codex got the most recent 40 of 300 parts.',
    '3 likely secrets (such as API keys) were hidden from the model.',
    'Codex couldn’t take the history directly, so it received the conversation as context instead.',
    'The new session kept its default title.',
    'The earlier messages can’t be shown in this session, but Codex has them.',
  ]);
  const notice = importedNotice(result, 'Codex');
  assert.doesNotMatch(notice, /truncated|secrets-redacted|inject-failed|title-not-set|mystery|boom|native-failed/);
  assert.doesNotMatch(notice, /received the earlier conversation as context\./, 'the fallback sentence already says it');
  assert.equal(importWarnings({ warnings: ['truncated'] }, 'Kimi')[0], 'This conversation is long: Kimi got only its most recent part.');
  assert.equal(importWarnings({ warnings: ['fork-failed'] })[0], 'The original session couldn’t be forked, so a copy was imported instead.');
  setLocale('zh-CN');
  try {
    assert.equal(importWarnings({ warnings: ['truncated'], trimmed: { kept: 2, total: 9 } }, 'Codex')[0], '这个对话较长：Codex 只收到了最近的 2 段（共 9 段）。');
    assert.equal(importWarnings({ warnings: ['secrets-redacted'], redacted: 1 })[0], '有 1 处疑似密钥（如 API 密钥）已对模型隐藏。');
  } finally { setLocale('en'); }
});


// ── The dialog (source-import-history.jsx) ─────────────────────────────────────────────────────────────────────────────
// The dialog groups by the real clock (groupSessions' default now), so its rows are dated from it: one a second ago, one
// two hours before today began, one forty days back.
const DAY_START = new Date().setHours(0, 0, 0, 0);
const DATED = [Date.now() - 1000, DAY_START - 2 * HOUR, DAY_START - 40 * DAY];
const LIVE = SESSIONS.map((session, index) => ({ ...session, createdAt: DATED[index], updatedAt: DATED[index] }));
const LIST = { sessions: LIVE, total: 3, counts: { codex: 1, 'claude-code': 1, gemini: 1 }, hasMore: false };
const dialog = async (props = {}) => {
  const { ImportHistoryDialog } = await load('/src/source-import-history.jsx');
  return render(React.createElement(ImportHistoryDialog, { open: true, desktopCall: fakeCall().call, coreLabel: 'Codex', onClose() {}, ...props }));
};

test('dialog: titled Import history; sources with counts, rows by day with a checkbox each, the preview, the footer', async () => {
  const preview = { key: 'codex:a1', session: LIVE[0], rows: previewRows(TURNS), truncated: true };
  const html = await dialog({ seed: { sources: SOURCES, list: LIST, focus: LIVE[0], preview, selected: [LIVE[0], LIVE[1]] } });
  const shown = text(html);
  assert.match(html, /class="[^"]*session-action-dialog import-history-dialog/);
  assert.match(html, /data-dialog-size="2xl"/);
  assert.match(shown, /^Import Chats\b/);
  assert.match(shown, /Pick conversations from other coding agents on this Mac and continue them in Codex\. The originals are not changed\./);
  // Sources: All and each available source (Cursor is not), with main's counts.
  const sources = [...html.matchAll(/<button type="button" class="ih-source" aria-pressed="(true|false)">(.*?)<\/button>/gs)].map((m) => [m[1], text(m[2])]);
  assert.deepEqual(sources, [['true', 'All 3'], ['false', 'Codex 1'], ['false', 'Claude Code 1'], ['false', 'Gemini CLI Experimental 1']]);
  // Real logos (brand-logos.mjs through SourceBrandLogo), not letter tiles.
  for (const brand of ['codex', 'claudecode', 'geminicli']) assert.match(html, new RegExp(`<span class="sbl ih-logo"[^>]*data-brand="${brand}"[^>]*><span class="sbl-mark"><svg`));
  assert.doesNotMatch(html, /class="ih-tile"[^>]*>[A-Z][a-zA-Z]<\/span>/, 'no initials tile for a source with a logo');
  // The search box: a div (never a <label>, which .session-action-dialog stacks), icon and input side by side.
  assert.match(html, /<div class="ih-search"><span aria-hidden="true" data-cds="Icon"[^>]*>[^<]*<\/span><input type="search" aria-label="Search conversations" placeholder="Search conversations…"/);
  assert.doesNotMatch(html, /<label/);
  // Rows: grouped by day, each a checkbox (this generation's SourceSettingsCheckbox) and a button that previews it.
  assert.deepEqual([...html.matchAll(/<h3 class="ih-group">([^<]*)<\/h3>/g)].map((m) => m[1]), ['Today', 'Yesterday', 'Older']);
  const rows = [...html.matchAll(/<div class="ih-row" data-import-key="([^"]*)"((?: data-(?:focused|selected)="true")*)>(.*?)<\/button><\/div>/gs)];
  assert.deepEqual(rows.map((m) => [m[1], m[2].trim()]), [['codex:a1', 'data-focused="true" data-selected="true"'], ['claude-code:b2', 'data-selected="true"'], ['gemini:c3', '']]);
  assert.match(rows[0][3], /<span class="sscb ih-check" data-cds="Checkbox" data-checked=""><input aria-label="Select “Fix the parser”"[^>]*type="checkbox" class="sscb-input" checked=""\/>/);
  assert.match(rows[2][3], /<span class="sscb ih-check" data-cds="Checkbox"><input aria-label="Select “Old notes”"[^>]*type="checkbox" class="sscb-input"\/>/);
  assert.match(text(rows[0][3]), /Fix the parser Codex parser /, 'title, source and folder');
  assert.match(text(rows[1][3]), /Add a login page Claude Code web /);
  assert.match(html, /aria-label="Select all"/);
  assert.match(shown, /Select all 3 conversations/);
  // The preview of the focused conversation: read-only bubbles and one line per tool.
  assert.match(html, /<div class="ih-bubble" data-kind="user"><bdi>Fix the parser please\n\[Image\]<\/bdi><\/div>/);
  assert.match(html, /<div class="ih-bubble" data-kind="assistant"><bdi>Fixed the lexer\.<\/bdi><\/div>/);
  assert.equal((html.match(/<p class="ih-tool">/g) ?? []).length, 4);
  assert.ok(!shown.includes('hidden'), 'reasoning is left out');
  assert.match(shown, /12 messages/);
  assert.match(shown, /The preview shows the beginning of this conversation\./);
  // The footer: what is selected, and an Import button that says how many.
  const footer = text(html.match(/<footer class="ih-footer">(.*)<\/footer>/s)[1]);
  assert.equal(footer, '2 selected Clear Cancel Import 2 conversations');
});

test('dialog: nothing selected keeps Import off; an imported conversation is marked; the settings import shows only when offered', async () => {
  const sessionMetadata = { 'thread-9': { importedFrom: { source: 'codex', sourceId: 'a1', strategy: 'inject' } } };
  const html = await dialog({ seed: { sources: SOURCES, list: LIST }, sessionMetadata });
  const importButton = html.match(/<footer class="ih-footer">.*(<button[^>]*>)(?:(?!<button).)*<\/footer>/s)[1];
  assert.match(importButton, /data-variant="primary"/);
  assert.match(importButton, /disabled=""/);
  assert.match(text(html.match(/<footer class="ih-footer">(.*)<\/footer>/s)[1]), /^Cancel Import$/);
  assert.equal((html.match(/<span class="ih-badge">Imported<\/span>/g) ?? []).length, 1);
  assert.match(text(html), /Select a conversation to preview it\./);
  assert.doesNotMatch(html, /Import Claude Code settings…/);
  assert.match(await dialog({ seed: { sources: SOURCES, list: LIST }, onImportSettings() {} }), /Import Claude Code settings…/);
  // Before main answers: looking; an empty answer: the empty state.
  assert.match(text(await dialog()), /Looking for conversations on this Mac…/);
  assert.match(text(await dialog({ seed: { sources: SOURCES, list: { sessions: [], total: 0, counts: {}, hasMore: false } } })), /No conversations found/);
});

test('dialog: the import run lists every picked conversation with its own state, notes and Open', async () => {
  const run = { order: LIVE, finished: true, status: { 'codex:a1': 'done', 'claude-code:b2': 'failed' },
    results: { 'codex:a1': { threadId: 'thread-new', strategy: 'handoff', warnings: ['title-not-set'] } }, errors: { 'claude-code:b2': 'The core refused the request.' } };
  const html = await dialog({ seed: { sources: SOURCES, list: LIST, run } });
  const shown = text(html);
  assert.match(html, /<div class="ih-body" data-view="run">/);
  assert.match(shown, /Imported 1 conversation into Codex 1 conversation couldn’t be imported\./);
  assert.match(html, /role="progressbar" aria-valuemin="0" aria-valuemax="3" aria-valuenow="2"/);
  const rows = [...html.matchAll(/<li class="ih-run-row" data-state="([a-z]+)">(.*?)<\/li>/gs)].map((m) => [m[1], text(m[2])]);
  assert.deepEqual(rows, [
    ['done', 'Fix the parser Codex The new session kept its default title. Open'],
    ['failed', 'Add a login page Claude Code The core refused the request.'],
    ['skipped', 'Old notes Not imported'],
  ]);
  assert.equal(text(html.match(/<footer class="ih-footer">(.*)<\/footer>/s)[1]), 'Import more Done');
  // Mid-run: the spinner row, the rest waiting, and only "Stop after this one".
  const busy = await dialog({ seed: { sources: SOURCES, list: LIST, run: { order: LIVE, finished: false, status: { 'codex:a1': 'done', 'claude-code:b2': 'running', 'gemini:c3': 'waiting' }, results: { 'codex:a1': { threadId: 't', warnings: [] } }, errors: {} } } });
  assert.match(text(busy), /Importing 2 of 3…/);
  assert.deepEqual([...busy.matchAll(/<li class="ih-run-row" data-state="([a-z]+)">/g)].map((m) => m[1]), ['done', 'running', 'waiting']);
  assert.equal(text(busy.match(/<footer class="ih-footer">(.*)<\/footer>/s)[1]), 'Stop after this one');
});

test('dialog helpers: the imported keys of the session metadata, initials for a source without a logo, the logo map', async () => {
  const { importedKeys, sourceInitials, SOURCE_BRANDS } = await load('/src/source-import-history.jsx');
  const { BRAND_SVGS } = await load('/src/brand-logos.mjs');
  assert.deepEqual([...importedKeys({ a: { importedFrom: { source: 'codex', sourceId: 'x' } }, b: { pinned: true }, c: { importedFrom: { source: 'dsh' } } })], ['codex:x']);
  assert.deepEqual([sourceInitials('Claude Code'), sourceInitials('Codex'), sourceInitials('')], ['CC', 'Co', '?']);
  for (const [source, brand] of Object.entries(SOURCE_BRANDS)) assert.ok(typeof BRAND_SVGS[brand] === 'string' && BRAND_SVGS[brand].startsWith('<svg'), `${source} → ${brand} has a logo`);
});

// ── The entry: the Code sidebar's row and the ⌘K action ────────────────────────────────────────────────────────────────
test('sidebar: Code shows Import history under Customize when the host gives the action; Cowork and a host without it do not', async () => {
  const { SourceSidebar } = await load('/src/source-sidebar.jsx');
  const now = Math.floor(Date.now() / 1000);
  const rowsOf = (props) => [...render(React.createElement(SourceSidebar, { sessions: [{ id: 's1', name: 'Session', cwd: '/fixture/work', createdAt: now, updatedAt: now }], knownFolders: ['/fixture/work'], current: null, section: 'new', ...props }))
    .matchAll(/<button[^>]*class="source-sidebar-nav-row group"[^>]*>(?:(?!<\/button>).)*<\/button>/gs)].map((m) => m[0]);
  const names = (rows) => rows.map((row) => row.match(/<span>([^<]+)<\/span>/)[1]);
  const code = rowsOf({ mode: 'code', onImportHistory() {} });
  assert.deepEqual(names(code), ['New', 'Artifacts', 'Routines', 'Customize', 'Import Chats']);
  assert.match(code.at(-1), /data-host-nav-item="import"/);
  assert.doesNotMatch(code.at(-1), /data-selected/);
  assert.deepEqual(names(rowsOf({ mode: 'code' })), ['New', 'Artifacts', 'Routines', 'Customize']);
  assert.ok(!names(rowsOf({ mode: 'cowork', onImportHistory() {} })).includes('Import Chats'));
});

test('palette: Import history is an action only where the host passes it, and runs it', () => {
  let ran = 0;
  const rows = paletteActions({ onNew() {}, setSection() {}, onImportHistory: () => { ran += 1; } });
  const row = rows.find((entry) => entry.id === 'import-history');
  assert.deepEqual([row.label, row.icon, row.group], ['Import Chats', 'ArrowInSquare', 'navigation']);
  row.run();
  assert.equal(ran, 1);
  assert.equal(paletteActions({ onNew() {}, setSection() {} }).some((entry) => entry.id === 'import-history'), false);
});

test('main.jsx: the row opens the dialog; an imported session shows its prefix and keeps prefix rows inert', () => {
  const main = readFileSync(path.join(app, 'src/main.jsx'), 'utf8');
  assert.match(main, /onImportHistory=\{mode === "code" && boot\?\.connected \? \(\) => \{ closePeek\(\); setMenu\(null\); setActionDialog\(\{ kind: "import-history" \}\); \} : undefined\}/);
  assert.match(main, /shownActionDialog\.value\?\.kind === "import-history" && <ImportHistoryDialog /);
  assert.equal((main.match(/withImportPrefix\(id, ?\{/g) ?? []).length, 3, 'load, resume and rewind hydrate through the prefix');
  assert.match(main, /turnEdits\(ownItems,/);
  assert.match(main, /row\.importedPrefix \|\| isImportedTurn\(row\.turnId\)\) return null;/);
  const session = readFileSync(path.join(app, 'src/source-session.jsx'), 'utf8');
  assert.match(session, /item\.type === "importedHistory"/);
});

test('display prefix: imported turns first, then the divider naming the source; a second pass adds nothing', async () => {
  const { withImportedPrefix, isImportedTurn, mayHaveImportedPrefix, IMPORTED_DIVIDER } = await load('/src/import-history-display.mjs');
  const thread = { id: 't', turns: [{ id: 'own-1', items: [{ type: 'userMessage', id: 'u' }] }] };
  const shown = withImportedPrefix(thread, { turns: TURNS, importedFrom: { source: 'codex', title: 'Fix the parser', strategy: 'inject' } });
  assert.deepEqual(shown.turns.map((turn) => turn.id), ['imported-0-t1', 'imported-1-t2', 'imported-divider', 'own-1']);
  assert.ok(shown.turns.slice(0, 3).every((turn) => isImportedTurn(turn.id) && turn.importedPrefix));
  assert.deepEqual(shown.turns[2].items.map((item) => [item.type, item.text]), [[IMPORTED_DIVIDER, 'Imported from Codex · Fix the parser']]);
  assert.equal(withImportedPrefix(shown, { turns: TURNS }), shown);
  assert.equal(withImportedPrefix(thread, { turns: [] }), thread);
  assert.deepEqual([mayHaveImportedPrefix({ importedFrom: { strategy: 'handoff' } }), mayHaveImportedPrefix({ importedFrom: { strategy: 'native' } }), mayHaveImportedPrefix({})], [true, false, false]);
});

test('zh-CN: the entry is 导入对话, and every string the dialog, its model, the divider and the row use has an entry', () => {
  assert.equal(zh['Import Chats'], '导入对话');
  const used = new Set();
  for (const file of ['src/source-import-history.jsx', 'src/import-history-model.mjs', 'src/import-history-display.mjs']) {
    const source = readFileSync(path.join(app, file), 'utf8');
    for (const match of source.matchAll(/\bt\(\s*"((?:[^"\\]|\\.)+)"/g)) used.add(match[1]);
    for (const match of source.matchAll(/\btn\(\s*[^,]+,\s*"((?:[^"\\]|\\.)+)",\s*"((?:[^"\\]|\\.)+)"/g)) { used.add(match[1]); used.add(match[2]); }
  }
  assert.ok(used.size > 60, `collected ${used.size} strings`);
  const missing = [...used].filter((key) => typeof zh[key] !== 'string' || !zh[key]);
  assert.deepEqual(missing, []);
});
