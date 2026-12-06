import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { createChatExport, exportCandidates, exportRange, conversationFileName, conversationRecord, threadMessages, EXPORT_FILE } from '../electron/chat-export.mjs';
import { transcriptMarkdown } from '../src/slash-actions-model.mjs';
import zh from '../electron/i18n/zh-CN/index.mjs';
import { PALETTE_SETTINGS_SECTIONS } from '../src/sidebar-palette-model.mjs';

// port-v02-shell: Settings › Privacy (0.3 source-settings-privacy.jsx + electron/chat-export.mjs) on 0.2. The export runs
// into a temporary folder; the page and dialog are server-rendered through vite (portals inline, effects not run).
const app = path.resolve(import.meta.dirname, '..');
const local = file => fs.readFileSync(path.join(app, file), 'utf8');
createRequire(path.join(app, 'package.json'))('react-dom').createPortal = children => children;
globalThis.innerWidth = 1200;
globalThis.document ??= { body: { nodeType: 1 }, documentElement: { dataset: {} } };
const NOW = Date.parse('2026-10-28T12:00:00Z');
const DAY = 24 * 60 * 60;

function fixtureConfig() {
  const s = NOW / 1000;
  return {
    threadIds: ['c1', 'c2', 'w1', 'k1', 'x1', 'v1'], archivedThreadIds: ['c3'],
    threadMetadata: { c1: { name: 'Trip plan', createdAt: s - 2 * DAY, updatedAt: s - DAY }, c2: { preview: 'Old question', updatedAt: s - 60 * DAY },
      c3: { name: 'Archived/one', updatedAt: s - 3 * DAY, historyMode: 'legacy' }, w1: { name: 'Task', updatedAt: s - DAY }, k1: { name: 'Code' }, x1: { name: 'Secret', updatedAt: s }, v1: { name: 'Trip plan', updatedAt: s - 2 } },
    sessionMetadata: { c1: { surface: 'chat', projectId: 'p1' }, c2: { surface: 'chat' }, c3: { surface: 'chat' }, w1: { surface: 'cowork' }, k1: {}, x1: { surface: 'chat', incognito: true },
      v1: { surface: 'chat', chatBranchOf: 'c1' } },
    localProjects: [{ id: 'p1', name: 'Travel' }],
  };
}

test('exportCandidates: Chat sessions (Cowork when asked), never Code or incognito, newest first, within the period', () => {
  const config = fixtureConfig();
  assert.deepEqual(exportCandidates(config, { now: NOW }).map(thread => thread.id), ['v1', 'c1', 'c3', 'c2']);
  assert.deepEqual(exportCandidates(config, { now: NOW, includeCowork: true }).map(thread => thread.id), ['v1', 'c1', 'w1', 'c3', 'c2']);
  assert.deepEqual(exportCandidates(config, { now: NOW, period: '30d' }).map(thread => thread.id), ['v1', 'c1', 'c3']);
  assert.deepEqual(exportCandidates(config, { now: NOW, period: 'bogus' }).length, 4);
  const c1 = exportCandidates(config, { now: NOW }).find(thread => thread.id === 'c1');
  assert.deepEqual(c1, { id: 'c1', title: 'Trip plan', surface: 'chat', createdAt: NOW - 2 * DAY * 1000, updatedAt: NOW - DAY * 1000, archived: false, historyMode: null, projectId: 'p1', projectName: 'Travel' });
  assert.equal(exportCandidates(config, { now: NOW }).find(thread => thread.id === 'v1').branchOf, 'c1');
});

test('custom period: from 00:00 of the first day to 00:00 after the last day, local time; invalid ranges refused', () => {
  const end = new Date('2026-10-27T00:00:00'); end.setDate(end.getDate() + 1);
  assert.deepEqual(exportRange({ period: 'custom', from: '2026-10-01', to: '2026-10-27' }), { since: new Date('2026-10-01T00:00:00').getTime(), until: end.getTime() });
  assert.equal(exportRange({ period: 'custom', from: '2026-10-27', to: '2026-10-01' }), null);
  assert.equal(exportRange({ period: 'custom', from: '', to: '2026-10-01' }), null);
  assert.deepEqual(exportRange({ period: '30d' }, NOW), { since: NOW - 30 * DAY * 1000, until: null });
});

test('file names and records: the title made safe, the id kept; hidden reminders are not what the user said', () => {
  assert.equal(conversationFileName('Archived/one: "x"?', 'c3'), 'Archived one x (c3).md');
  assert.equal(conversationFileName('', 'abcdefghijk'), 'Conversation (abcdefgh).md');
  const turns = [{ id: 't1', items: [{ type: 'userMessage', content: [{ type: 'text', text: 'Hi<system-reminder>x</system-reminder>' }] }, { type: 'agentMessage', text: 'Hello' }] }];
  assert.deepEqual(threadMessages(turns), [{ role: 'user', text: 'Hi', turnId: 't1' }, { role: 'assistant', text: 'Hello', turnId: 't1' }]);
  const record = conversationRecord({ id: 'c1', title: 'T', surface: 'chat', createdAt: 0, updatedAt: 1000 }, { file: 'T (c1).md', turns });
  assert.deepEqual(record.chat_messages, [{ sender: 'human', text: 'Hi', turn_id: 't1' }, { sender: 'assistant', text: 'Hello', turn_id: 't1' }]);
});

test('an export writes conversations.json and one Markdown file per chat; failures are counted; cancel removes the folder', () => {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'chat-export-data-')), target = fs.mkdtempSync(path.join(os.tmpdir(), 'chat-export-out-'));
  try {
    const config = fixtureConfig();
    const service = createChatExport({ dataDir: data, getConfig: () => config, now: () => NOW });
    assert.throws(() => service.run({ op: 'begin', dir: 'relative' }), /Choose a folder to export to\./);
    assert.throws(() => service.run({ op: 'nope' }), /Unknown export operation\./);
    const begun = service.run({ op: 'begin', dir: target, period: 'all' });
    assert.ok(begun.path.startsWith(path.join(target, 'OpenClaude export ')));
    assert.deepEqual(begun.threads.map(thread => thread.id), ['v1', 'c1', 'c3', 'c2']);
    const turns = [{ id: 't1', items: [{ type: 'userMessage', content: [{ type: 'text', text: 'Where to?' }] }, { type: 'agentMessage', text: 'Kyoto.' }] }];
    const markdown = transcriptMarkdown({ id: 'c1', name: 'Trip plan' }, turns);
    assert.throws(() => service.run({ op: 'conversation', exportId: begun.exportId, threadId: 'x1', markdown }), /isn’t part of this export/);
    assert.deepEqual(service.run({ op: 'conversation', exportId: begun.exportId, threadId: 'c1', markdown, turns }), { written: 'Trip plan (c1).md' });
    assert.deepEqual(service.run({ op: 'conversation', exportId: begun.exportId, threadId: 'v1', markdown: '# v1\n', turns: [] }), { written: 'Trip plan (v1).md' });
    assert.deepEqual(service.run({ op: 'fail', exportId: begun.exportId, threadId: 'c2', reason: 'Conversation history is incomplete.' }), { failed: 1 });
    assert.deepEqual(service.run({ op: 'finish', exportId: begun.exportId }), { path: begun.path, exported: 2, failed: 2 });
    assert.deepEqual(fs.readdirSync(path.join(begun.path, 'conversations')).sort(), ['Trip plan (c1).md', 'Trip plan (v1).md']);
    assert.equal(fs.readFileSync(path.join(begun.path, 'conversations', 'Trip plan (c1).md'), 'utf8'), markdown);
    const summary = JSON.parse(fs.readFileSync(path.join(begun.path, EXPORT_FILE), 'utf8'));
    assert.equal(summary.app, 'OpenClaude Desktop');
    assert.deepEqual(summary.failed.map(entry => [entry.uuid, entry.reason]), [['c2', 'Conversation history is incomplete.'], ['c3', 'not read']]);
    assert.deepEqual([summary.artifacts, summary.memory], [[], []], '0.2 keeps no chat artifacts or memory yet');
    assert.throws(() => service.run({ op: 'finish', exportId: begun.exportId }), /no longer running/);
    const second = service.run({ op: 'begin', dir: target, includeCowork: true });
    assert.ok(second.threads.some(thread => thread.id === 'w1'));
    assert.deepEqual(service.run({ op: 'cancel', exportId: second.exportId }), { canceled: true });
    assert.equal(fs.existsSync(second.path), false);
  } finally { fs.rmSync(data, { recursive: true, force: true }); fs.rmSync(target, { recursive: true, force: true }); }
});

let server, Privacy, React, render;
before(async () => {
  React = (await import('react')).default;
  ({ renderToStaticMarkup: render } = await import('react-dom/server'));
  const { createServer } = await import('vite'), react = (await import('@vitejs/plugin-react')).default;
  server = await createServer({ configFile: false, root: app, plugins: [react()], server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom', logLevel: 'error' });
  Privacy = await server.ssrLoadModule('/src/source-settings-privacy.jsx');
});
after(() => server?.close());

test('Settings › Privacy: the facts card (naming the core when known), then the Export data row with a secondary sm button', () => {
  const html = render(React.createElement(Privacy.SourceSettingsPrivacy, { desktopCall: async () => null, boot: { core: { engine: 'deepseek' } } }));
  assert.match(html, /^<section class="ss-group" data-settings-privacy=""><h3 tabindex="-1" class="text-heading-semibold settings-row-title">Privacy<\/h3><div class="spv-card" data-privacy-facts="">/);
  assert.ok(html.includes('Where your conversations go'));
  assert.match(html, /model provider DeepSeek[^<]* is set up with/);
  assert.match(html, /data-setting-id="export-data"/);
  assert.match(html, /<span class="settings-row-title">Export data<\/span>/);
  assert.equal(render(React.createElement(Privacy.SourceSettingsPrivacy, { boot: {} })).includes('model provider that core is set up with'), true);
});

test('Export dialog: All / 30 days / 90 days / Custom, Export will include › Your conversations, Cancel / Export; Custom shows a date range', () => {
  const html = render(React.createElement(Privacy.ExportDataForm, { onClose() {}, onExport() {}, today: '2026-10-28' }));
  assert.match(html, /role="radiogroup" aria-label="Conversations period"/);
  assert.deepEqual([...html.matchAll(/role="radio" aria-label="([^"]+)"/g)].map(match => match[1]), ['All', '30 days', '90 days', 'Custom']);
  assert.ok(html.includes('Export will include') && html.includes('Your conversations'));
  assert.equal(html.includes('type="date"'), false);
  assert.match(html, /data-testid="export-confirm-button"/);
  const custom = render(React.createElement(Privacy.ExportDataForm, { onClose() {}, onExport() {}, today: '2026-10-28', initialPeriod: 'custom' }));
  assert.deepEqual([...custom.matchAll(/type="date"[^>]*value="([^"]+)"/g)].map(match => match[1]), ['2026-05-01', '2026-10-28'], '180 days back to today');
  assert.equal(/<button[^>]*disabled=""[^>]*data-testid="export-confirm-button"/.test(custom), false);
  const invalid = render(React.createElement(Privacy.ExportDataForm, { onClose() {}, onExport() {}, today: '2026-10-28', initialPeriod: 'custom', initialRange: { from: '2026-10-20', to: '2026-10-01' } }));
  assert.match(invalid, /<button[^>]*disabled=""[^>]*data-testid="export-confirm-button"|data-testid="export-confirm-button"[^>]*disabled=""/);
  assert.ok(invalid.includes('Choose a valid date range.'));
  assert.equal(Privacy.isValidDateRange({ fromDate: '2026-10-01', toDate: '2026-10-01', maxDate: '2026-10-28' }), true);
  assert.equal(Privacy.isValidDateRange({ fromDate: '2026-10-01', toDate: '2026-10-29', maxDate: '2026-10-28' }), false);
});

test('runChatExport reads each chat the way /export does and hands it over; an unreadable chat is reported as failed', async () => {
  const turns = [{ id: 't1', itemsView: 'full', items: [{ type: 'userMessage', content: [{ type: 'text', text: 'Hi' }] }, { type: 'agentMessage', text: 'Hello' }] }];
  const handed = [];
  const desktopCall = async (action, p) => {
    if (action === 'chat-export' && p.op === 'begin') return { exportId: 'e1', path: '/tmp/x', threads: [{ id: 'a', historyMode: 'legacy' }, { id: 'b' }, { id: 'c' }] };
    if (action === 'chat-export' && p.op === 'finish') return { path: '/tmp/x', exported: 2, failed: 1 };
    if (action === 'chat-export') { handed.push(p); return { ok: true }; }
    if (p.method === 'thread/read' && p.params.threadId === 'a') return { thread: { id: 'a', name: 'A', historyMode: 'legacy', turns } };
    if (p.method === 'thread/read' && p.params.threadId === 'b') return { thread: { id: 'b', preview: 'B' } };
    if (p.method === 'thread/turns/list' && p.params.threadId === 'b') return { data: turns, nextCursor: null };
    if (p.method === 'thread/read') return { __codeDesktopRpcError: { message: 'thread not found', code: -32600 } };
    throw new Error(`unexpected ${action} ${p.method}`);
  };
  let started = null;
  assert.deepEqual(await Privacy.runChatExport(desktopCall, { period: '30d', onStarted: begun => { started = begun.exportId; } }), { path: '/tmp/x', exported: 2, failed: 1 });
  assert.equal(started, 'e1');
  assert.deepEqual(handed.map(p => [p.op, p.threadId]), [['conversation', 'a'], ['conversation', 'b'], ['fail', 'c']]);
  assert.match(handed[0].markdown, /^# A\n/);
  assert.equal(handed[2].reason, 'thread not found');
  assert.equal(await Privacy.runChatExport(async () => null), null, 'the folder picker was canceled');
});

test('wiring: the nav lists Privacy after General, the palette too; main.cjs asks for the folder and shows the result; zh-CN for every string', () => {
  assert.match(local('src/source-settings.jsx'), /\{id:'preferences',label:'General'[^\n]*\n(?:  \/\/[^\n]*\n)*  \{id:'privacy',label:'Privacy',icon:'LockShield',group:'Settings',[^\n]*page:SourceSettingsPrivacy\},\n/);
  assert.deepEqual(PALETTE_SETTINGS_SECTIONS.slice(0, 4).map(([id]) => id), ['preferences', 'privacy', 'usage', 'memory']);
  const main = local('electron/main.cjs');
  const block = main.slice(main.indexOf('      case "chat-export": {'), main.indexOf('      case "chat-export": {') + 2000);
  assert.match(block, /createChatExport\(\{ dataDir: app\.getPath\("userData"\), getConfig: \(\) => config \}\)/);
  assert.match(block, /dialog\.showOpenDialog\(BrowserWindow\.fromWebContents\(e\.sender\) \?\? win, \{ title: i18n\.t\((?:p\.includeCowork === undefined \? "Export chats" : )?"Export data"\)/);
  assert.match(block, /includeCowork: p\.includeCowork === true && COWORK_ENABLED/);
  assert.match(block, /shell\.showItemInFolder\(path\.join\(done\.path, "conversations\.json"\)\)/);
  const C = Privacy.PRIVACY_COPY;
  for (const value of [...Object.values(C), ...Privacy.EXPORT_PERIOD_SEGMENTS.map(entry => entry.label)])
    assert.ok(typeof zh[value] === 'string' && zh[value], value);
});
