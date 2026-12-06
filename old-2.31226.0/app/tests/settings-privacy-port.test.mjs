import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import zh from '../electron/i18n/zh-CN/index.mjs';
import { PALETTE_SETTINGS_SECTIONS } from '../src/sidebar-palette-model.mjs';

// port-v01-shell: Settings › Privacy (0.3 source-settings-privacy.jsx, by way of the 0.2 port) on 0.1. Only the page,
// its dialog and its "chat-export" calls are this lane's: the service (electron/chat-export.mjs) and main.cjs's
// "chat-export" case belong to the chat lane, so here desktopCall is a stub speaking the port/v02-merged 4c9a9374
// interface (begin → conversation / fail → finish). The page and dialog are server-rendered through vite (portals
// inline, effects not run).
const app = path.resolve(import.meta.dirname, '..');
const local = file => fs.readFileSync(path.join(app, file), 'utf8');
createRequire(path.join(app, 'package.json'))('react-dom').createPortal = children => children;
globalThis.innerWidth = 1200;
globalThis.document ??= { body: { nodeType: 1 }, documentElement: { dataset: {} } };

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

test('wiring: the nav lists Privacy after General, the palette too; zh-CN for every string', () => {
  assert.match(local('src/source-settings.jsx'), /\{id:'preferences',label:'General'[^\n]*\n(?:  \/\/[^\n]*\n)*  \{id:'privacy',label:'Privacy',icon:'LockShield',group:'Settings',[^\n]*page:SourceSettingsPrivacy\},\n/);
  assert.deepEqual(PALETTE_SETTINGS_SECTIONS.slice(0, 4).map(([id]) => id), ['preferences', 'privacy', 'usage', 'memory']);
  const C = Privacy.PRIVACY_COPY;
  for (const value of [...Object.values(C), ...Privacy.EXPORT_PERIOD_SEGMENTS.map(entry => entry.label)])
    assert.ok(typeof zh[value] === 'string' && zh[value], value);
});
