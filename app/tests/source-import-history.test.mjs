// Code › Import Chat History: the page model (src/import-history-model.mjs: names, filter, groups, labels, core picker,
// preview rows, the import flow with its core switch and the pending import across the reload), the page server-rendered
// from a fake desktop:call "chat-import" (effects don't run, so the view is fed what the fake returns), the sidebar /
// palette swap of the Code Artifacts row, the main.jsx route, and zh-CN coverage of the page's strings.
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
    assert.equal(importWarnings({ warnings: ['secrets-redacted'], redacted: 1 })[0], '有 1 处疑似密钥（如 API key）已对模型隐藏。');
  } finally { setLocale('en'); }
});

test('page: header, source filter with Experimental, grouped rows, preview and the Continue footer', async () => {
  const { ImportHistoryView } = await load('/src/source-import-history.jsx');
  const { call } = fakeCall();
  const sources = await call('chat-import', { op: 'sources' });
  const { sessions, counts } = await call('chat-import', { op: 'list', limit: 500 });
  const preview = { key: 'codex:a1', ...await call('chat-import', { op: 'preview', key: 'codex:a1' }) };
  const cores = installedCores(await call('cores', { op: 'list' }), 'deepseek');
  const selected = sessions[0];
  const html = render(React.createElement(ImportHistoryView, { sources, sessions, counts, selected, preview, cores, core: 'deepseek', currentCore: 'deepseek', now: NOW }));
  const plain = text(html);
  assert.match(html, /^<div class="surface-import-history cds-root" data-density="comfortable">/);
  assert.match(html, /data-cds="Page"/);
  assert.match(plain, /Import Chat History/);
  assert.match(plain, /Bring in conversations from other coding agents and continue them here\./);
  assert.match(html, /<button aria-label="Search conversations" type="button" data-cds="Button" data-variant="ghost" data-cds-icon-only=""/, 'the Page search (collapsed until opened)');
  // Filter: All + the three available sources, Gemini flagged Experimental; Cursor (unavailable) left out.
  const filters = [...html.matchAll(/<button[^>]*role="radio"[^>]*data-source="([^"]+)"[^>]*>(.*?)<\/button>/g)].map((m) => [m[1], text(m[2])]);
  assert.deepEqual(filters, [['all', 'All 3'], ['codex', 'Codex 1'], ['claude-code', 'Claude Code 1'], ['gemini', 'Gemini CLI Experimental 1']]);
  assert.match(html, /role="radio" aria-checked="true" class="import-history-filter" data-source="all"/);
  // Rows: grouped, newest first; a selected option, roving tabindex, title or first prompt, badge, folder, time, count.
  assert.deepEqual([...html.matchAll(/class="import-history-group-label"[^>]*>([^<]+)</g)].map((m) => m[1]), ['Today', 'Yesterday', 'Older']);
  const rows = [...html.matchAll(/<div role="option"[^>]*data-session-key="([^"]+)"[^>]*>(.*?)<\/span><\/span><\/div>/g)].map((m) => [m[1], text(m[2])]);
  assert.deepEqual(rows, [['codex:a1', 'Fix the parser Codex parser 2h ago 12 messages'], ['claude-code:b2', 'Add a login page Claude Code web 1d ago'], ['gemini:c3', `Old notes Gemini CLI ${relativeTimeLabel(NOW - 40 * DAY, NOW)} 1 message`]]);
  assert.match(html, /<div role="option" aria-selected="true" tabindex="0" class="import-history-row" data-session-key="codex:a1"/);
  assert.match(html, /<div role="option" aria-selected="false" tabindex="-1" class="import-history-row" data-session-key="claude-code:b2"/);
  // Preview: bubbles and one-line tools; the truncation note.
  const items = [...html.matchAll(/<li class="import-history-item" data-kind="(\w+)">(.*?)<\/li>/gs)].map((m) => [m[1], text(m[2])]);
  assert.deepEqual(items.map(([kind]) => kind), ['user', 'tool', 'tool', 'tool', 'assistant', 'note', 'tool']);
  assert.deepEqual(items[0], ['user', 'Fix the parser please [Image]']);
  assert.match(plain, /The preview shows the beginning of this conversation\. Long conversations are trimmed to their most recent part for the model\./);
  assert.doesNotMatch(plain, /all of it is imported/);
  assert.doesNotMatch(html, /source-transcript/, 'not SourceTranscript');
  // Footer: the core picker (running core), Continue in it, and the copy note.
  assert.match(html, /role="combobox" aria-label="Continue with"[^>]*data-value="deepseek"/);
  assert.match(html, /<button[^>]*data-variant="primary"[^>]*>(?:<[^>]+>)*Continue in DeepSeek Harness/);
  assert.match(plain, /Imported conversations are copied; the originals are not changed\./);
  assert.match(plain, /Long conversations are trimmed to their most recent part for the model\./);
  assert.match(plain, /Likely secrets such as API keys and tokens are hidden from the model\./);
  assert.doesNotMatch(plain, /starts first/);
  assert.doesNotMatch(html, /Show more/);
  // Another core picked: it says the switch happens first.
  const other = text(render(React.createElement(ImportHistoryView, { sources, sessions, selected, preview, cores, core: 'codex', currentCore: 'deepseek', now: NOW })));
  assert.match(other, /Continue in Codex/);
  assert.match(other, /Codex starts first; the core running now stops\./);
});

test('page: Continue is off without a selection and busy while importing; main\'s search and source answer is shown as is', async () => {
  const { ImportHistoryView } = await load('/src/source-import-history.jsx');
  const cores = installedCores(CORES, 'codex');
  const idle = render(React.createElement(ImportHistoryView, { sources: SOURCES, sessions: SESSIONS, cores, core: 'codex', currentCore: 'codex', now: NOW }));
  assert.match(idle, /<button[^>]*disabled=""[^>]*data-variant="primary"|<button[^>]*data-variant="primary"[^>]*disabled=""/);
  assert.match(text(idle), /Select a conversation to preview it\./);
  const busy = render(React.createElement(ImportHistoryView, { sources: SOURCES, sessions: SESSIONS, selected: SESSIONS[0], preview: { key: 'codex:a1', loading: true }, cores, core: 'codex', currentCore: 'codex', importing: true, now: NOW }));
  assert.match(busy, /aria-busy="true"/);
  assert.match(text(busy), /Loading preview…/);
  const searched = render(React.createElement(ImportHistoryView, { sources: SOURCES, sessions: [], counts: {}, query: 'nothing-like-this', cores, core: 'codex', now: NOW }));
  assert.match(text(searched), /No conversations match “nothing-like-this”/);
  assert.match(searched, /import-history-footer/, 'a search with no match is not the empty state');
  const gemini = render(React.createElement(ImportHistoryView, { sources: SOURCES, sessions: [SESSIONS[2]], counts: { codex: 900, gemini: 1 }, source: 'gemini', hasMore: true, cores, core: 'codex', now: NOW }));
  assert.deepEqual([...gemini.matchAll(/data-session-key="([^"]+)"/g)].map((m) => m[1]), ['gemini:c3']);
  const filters = [...gemini.matchAll(/<button[^>]*role="radio"[^>]*data-source="([^"]+)"[^>]*>(.*?)<\/button>/g)].map((m) => [m[1], text(m[2])]);
  assert.deepEqual(filters.map(([value, label]) => [value, label.split(' ').at(-1)]), [['all', '901'], ['codex', '900'], ['claude-code', '0'], ['gemini', '1']]);
  assert.match(gemini, /role="radio" aria-checked="true" class="import-history-filter" data-source="gemini"/);
  assert.match(text(gemini), /Show more/);
});

test('page: scanning state first, then the empty state with the scanned locations', async () => {
  const { SourceImportHistory, ImportHistoryView } = await load('/src/source-import-history.jsx');
  const { call } = fakeCall();
  // The container before its effects: still scanning.
  const scanning = render(React.createElement(SourceImportHistory, { call, currentCore: 'deepseek', storage: memoryStorage() }));
  assert.match(scanning, /role="status" class="import-history-scanning/);
  assert.match(text(scanning), /Looking for conversations on this Mac…/);
  assert.doesNotMatch(scanning, /import-history-footer/);
  const empty = render(React.createElement(ImportHistoryView, { sources: SOURCES, sessions: [], cores: [], now: NOW }));
  const plain = text(empty);
  assert.match(plain, /No conversations found/);
  assert.match(plain, /OpenClaude looked in these places:/);
  for (const root of ['/fixture/home/.codex', '/fixture/home/.claude/projects', '/fixture/home/.gemini/tmp']) assert.ok(empty.includes(`<code>${root}</code>`), root);
  assert.doesNotMatch(empty, /import-history-footer/);
  const failed = render(React.createElement(ImportHistoryView, { sources: SOURCES, sessions: [], error: 'scan failed', now: NOW }));
  assert.match(failed, /role="alert"[^>]*>scan failed/);
  assert.match(text(failed), /Try again/);
});

test('sidebar palette: Code lists Import Chat History where Cowork keeps Artifacts', () => {
  const sections = [];
  const code = paletteActions({ surface: 'code', setSection: (s) => sections.push(s) });
  assert.ok(!code.some((row) => row.id === 'artifacts'));
  const row = code.find((entry) => entry.id === 'import-history');
  assert.deepEqual([row.label, row.icon, row.group], ['Import Chat History', 'History', 'navigation']);
  row.run();
  assert.deepEqual(sections, ['import-history']);
  const cowork = paletteActions({ surface: 'cowork', setSection() {} });
  assert.ok(cowork.some((entry) => entry.id === 'artifacts') && !cowork.some((entry) => entry.id === 'import-history'));
  const sidebar = readFileSync(path.join(app, 'src/source-sidebar.jsx'), 'utf8');
  assert.match(sidebar, /\["Import Chat History", "History", "import-history"\]/);
  assert.match(sidebar, /\["Artifacts", "Artifacts", "artifacts"\], \["Scheduled"/, 'cowork rows unchanged');
  assert.match(sidebar, /paletteActions\(\{ surface: mode,/);
});

test('main.jsx: the Code route mounts the page; the Code Artifacts FilePanel fallback is gone', () => {
  const main = readFileSync(path.join(app, 'src/main.jsx'), 'utf8');
  assert.match(main, /section === 'import-history' && mode === 'code' \? <SourceImportHistory call=\{call\} currentCore=\{importCore\}[^>]*onSwitchCore=\{switchCore\}[^>]*onOpenThread=\{\(id\) => navigate\(id\)\} onImported=\{importDone\} toast=\{importToast\} \/>/s);
  assert.match(main, /useResumePendingImport\(\{ call, connected: !!boot\?\.connected, currentCore: importCore, coreLabel: importCoreLabel, onOpenThread: \(id\) => navigate\(id\), onImported: importDone/);
  assert.doesNotMatch(main, /searchPane="artifacts"/);
  assert.doesNotMatch(main, /Browse project/);
  assert.match(main, /section === 'artifacts' && mode !== 'code' \? <SourceArtifactLibrary/, 'cowork artifacts library stays');
});

test('zh-CN: every string the page, its model and the palette row use has an entry', () => {
  const missing = [];
  for (const file of ['src/source-import-history.jsx', 'src/import-history-model.mjs']) {
    const source = readFileSync(path.join(app, file), 'utf8');
    for (const match of source.matchAll(/\bt\((["'])((?:\\.|(?!\1).)*)\1/g)) if (!Object.hasOwn(zh, match[2])) missing.push(`${file}: ${match[2]}`);
    for (const match of source.matchAll(/\btn\([^,]+,\s*(["'])((?:\\.|(?!\1).)*)\1,\s*(["'])((?:\\.|(?!\3).)*)\3/g))
      for (const key of [match[2], match[4]]) if (!Object.hasOwn(zh, key)) missing.push(`${file}: ${key}`);
  }
  assert.deepEqual(missing, []);
  assert.equal(zh['Import Chat History'], '导入聊天记录');
  assert.equal(zh['Continue in {core}'], '在 {core} 中继续');
});
