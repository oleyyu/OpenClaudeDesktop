// Chat lane (0.3 → 0.2 port; 0.3 tests/chat-export.test.mjs without its artifacts / memory / official-snapshot parts):
// Chats › Export chats, written to a local folder (electron/chat-export.mjs), the renderer's runner
// (src/chat-export-model.mjs) and the dialog (src/source-chat-export.jsx). The export runs into a temporary folder; no
// browser, Electron or core.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import { createChatExport, exportCandidates, exportRange, conversationFileName, conversationRecord, EXPORT_FILE } from '../electron/chat-export.mjs';
import { CHAT_EXPORT_COPY, EXPORT_PERIOD_SEGMENTS, defaultRangeStart, isValidRange, localDay, runChatExport } from '../src/chat-export-model.mjs';
import { transcriptMarkdown } from '../src/slash-actions-model.mjs';
import zh from '../electron/i18n/zh-CN/index.mjs';

const app = path.resolve(import.meta.dirname, '..');
const local = file => fs.readFileSync(path.join(app, file), 'utf8');
const NOW = Date.parse('2026-10-28T12:00:00Z');
const DAY = 24 * 60 * 60;

function fixtureConfig() {
  const s = NOW / 1000;
  return {
    threadIds: ['c1', 'c2', 'k1', 'x1', 'v1'], archivedThreadIds: ['c3'],
    threadMetadata: { c1: { name: 'Trip plan', createdAt: s - 2 * DAY, updatedAt: s - DAY }, c2: { preview: 'Old question', updatedAt: s - 60 * DAY },
      c3: { name: 'Archived/one', updatedAt: s - 3 * DAY, historyMode: 'legacy' }, k1: { name: 'Code' }, x1: { name: 'Secret', updatedAt: s }, v1: { name: 'Trip plan', updatedAt: s - 2 } },
    sessionMetadata: { c1: { surface: 'chat' }, c2: { surface: 'chat' }, c3: { surface: 'chat' }, k1: {}, x1: { surface: 'chat', incognito: true }, v1: { surface: 'chat', chatBranchOf: 'c1' } },
  };
}
const day = value => localDay(new Date(NOW - value * DAY * 1000));

test('exportCandidates: Chat sessions, never Code or incognito, newest first, within the period', () => {
  const config = fixtureConfig();
  assert.deepEqual(exportCandidates(config, { now: NOW }).map(thread => thread.id), ['v1', 'c1', 'c3', 'c2']);
  assert.deepEqual(exportCandidates(config, { now: NOW, period: '30d' }).map(thread => thread.id), ['v1', 'c1', 'c3']);
  assert.deepEqual(exportCandidates(config, { now: NOW, period: '90d' }).map(thread => thread.id), ['v1', 'c1', 'c3', 'c2']);
  assert.equal(exportCandidates(config, { now: NOW }).find(thread => thread.id === 'v1').branchOf, 'c1');
  assert.equal(exportCandidates(config, { now: NOW }).find(thread => thread.id === 'c3').archived, true);
});

test('custom period: from 00:00 of the first day to 00:00 after the last day, local time; invalid ranges refused', () => {
  const end = new Date('2026-10-27T00:00:00'); end.setDate(end.getDate() + 1);
  assert.deepEqual(exportRange({ period: 'custom', from: '2026-10-01', to: '2026-10-27' }), { since: new Date('2026-10-01T00:00:00').getTime(), until: end.getTime() });
  assert.equal(exportRange({ period: 'custom', from: '2026-10-27', to: '2026-10-01' }), null);
  assert.equal(exportRange({ period: 'custom', from: '', to: '2026-10-01' }), null);
  const config = fixtureConfig();
  assert.deepEqual(exportCandidates(config, { now: NOW, period: 'custom', from: day(3), to: day(1) }).map(thread => thread.id), ['c1', 'c3']);
  assert.deepEqual(exportCandidates(config, { now: NOW, period: 'custom', from: day(70), to: day(50) }).map(thread => thread.id), ['c2']);
  const target = fs.mkdtempSync(path.join(os.tmpdir(), 'chat-export-range-out-'));
  try {
    const service = createChatExport({ getConfig: () => config, now: () => NOW });
    assert.throws(() => service.run({ op: 'begin', dir: target, period: 'custom', from: day(1), to: day(3) }), /Choose a valid date range/);
    assert.deepEqual(service.run({ op: 'count', period: 'custom', from: day(3), to: day(1) }), { count: 2, valid: true }, 'the dialog’s count');
    assert.deepEqual(service.run({ op: 'count', period: 'custom', from: day(1), to: day(3) }), { count: 0, valid: false });
    const begun = service.run({ op: 'begin', dir: target, period: 'custom', from: day(70), to: day(50) });
    assert.deepEqual(begun.threads.map(thread => thread.id), ['c2']);
    service.run({ op: 'fail', exportId: begun.exportId, threadId: 'c2', reason: 'x' });
    service.run({ op: 'finish', exportId: begun.exportId });
    const summary = JSON.parse(fs.readFileSync(path.join(begun.path, EXPORT_FILE), 'utf8'));
    assert.deepEqual([summary.period, summary.conversations_from, summary.conversations_to], ['custom', day(70), day(50)]);
    assert.equal('artifacts' in summary || 'memory' in summary, false, '0.2 has no artifacts or memory store');
  } finally { fs.rmSync(target, { recursive: true, force: true }); }
});

test('file names and records', () => {
  assert.equal(conversationFileName('Archived/one: "x"?', 'c3'), 'Archived one x (c3).md');
  assert.equal(conversationFileName('', 'abcdefghijk'), 'Conversation (abcdefgh).md');
  const record = conversationRecord({ id: 'c1', title: 'T', surface: 'chat', createdAt: 0, updatedAt: 1000 }, { file: 'T (c1).md', turns: [{ id: 't1', items: [
    { type: 'userMessage', content: [{ type: 'text', text: 'Hi<system-reminder>x</system-reminder>\n\n<document name="a.pdf" path="/a.pdf" source="attachment">\nbody\n</document>' }] }, { type: 'agentMessage', text: 'Hello' }] }] });
  assert.deepEqual(record.chat_messages, [{ sender: 'human', text: 'Hi', turn_id: 't1' }, { sender: 'assistant', text: 'Hello', turn_id: 't1' }]);
  assert.equal(record.transcript, 'conversations/T (c1).md');
});

test('the renderer runner reads each chat and hands it over; a chat that can’t be read is counted; the folder is written', async () => {
  const target = fs.mkdtempSync(path.join(os.tmpdir(), 'chat-export-out-'));
  try {
    const config = fixtureConfig();
    const service = createChatExport({ getConfig: () => config, now: () => NOW });
    assert.throws(() => service.run({ op: 'begin', dir: 'relative' }), /Choose a folder to export to\./);
    assert.throws(() => service.run({ op: 'nope' }), /Unknown export operation\./);
    const desktopCall = async (action, params) => {
      assert.equal(action, 'chat-export');
      return service.run(params.op === 'begin' ? { ...params, dir: target } : params);
    };
    const turns = { c1: [{ id: 't1', items: [{ id: 'u', type: 'userMessage', content: [{ type: 'text', text: 'Where to?' }] }, { id: 'a', type: 'agentMessage', text: 'Kyoto.' }] }] };
    const rpc = async (method, params) => {
      if (params.threadId === 'c2') throw new Error('gone');
      if (method === 'thread/read') return { thread: { id: params.threadId, name: config.threadMetadata[params.threadId]?.name, historyMode: params.threadId === 'c3' ? 'legacy' : undefined, turns: turns[params.threadId] ?? [] } };
      if (method === 'thread/turns/list') return { data: (turns[params.threadId] ?? []).map(({ items, ...turn }) => ({ ...turn, items })), nextCursor: null };
      if (method === 'thread/items/list') return { data: [], nextCursor: null };
      throw new Error(`unexpected ${method}`);
    };
    let started = null;
    const done = await runChatExport(desktopCall, rpc, { period: 'all', onStarted: (begun) => { started = begun; } });
    assert.ok(started.path.startsWith(path.join(target, 'OpenClaude export ')));
    assert.equal(done.path, started.path);
    assert.equal(done.exported + done.failed, 4);
    assert.ok(done.failed >= 1, 'c2 could not be read');
    const summary = JSON.parse(fs.readFileSync(path.join(done.path, EXPORT_FILE), 'utf8'));
    assert.equal(summary.app, 'OpenClaude Desktop');
    assert.ok(summary.failed.some(entry => entry.uuid === 'c2' && entry.reason === 'gone'));
    assert.equal(summary.conversations.some(entry => entry.uuid === 'x1') || summary.failed.some(entry => entry.uuid === 'x1'), false, 'incognito never');
    const c1 = summary.conversations.find(entry => entry.uuid === 'c1');
    assert.ok(c1, 'c1 exported');
    assert.equal(fs.readFileSync(path.join(done.path, c1.transcript), 'utf8'), transcriptMarkdown({ id: 'c1', name: 'Trip plan' }, turns.c1));
    // Canceling the folder picker: no export.
    assert.equal(await runChatExport(async () => null, rpc, { period: 'all' }), null);
    // Cancel removes what was written.
    const second = service.run({ op: 'begin', dir: target });
    assert.deepEqual(service.run({ op: 'cancel', exportId: second.exportId }), { canceled: true });
    assert.equal(fs.existsSync(second.path), false);
  } finally { fs.rmSync(target, { recursive: true, force: true }); }
});

test('the dialog’s range rules: 180 days back to today; from ≤ to ≤ today', () => {
  assert.equal(defaultRangeStart('2026-10-28'), '2026-05-01');
  assert.equal(isValidRange({ from: '2026-10-01', to: '2026-10-28', today: '2026-10-28' }), true);
  assert.equal(isValidRange({ from: '2026-10-29', to: '2026-10-28', today: '2026-10-28' }), false);
  assert.equal(isValidRange({ from: '2026-10-01', to: '2026-10-29', today: '2026-10-28' }), false, 'not after today');
  assert.equal(isValidRange({ from: '', to: '2026-10-28', today: '2026-10-28' }), false);
  assert.deepEqual(EXPORT_PERIOD_SEGMENTS.map(entry => entry.value), ['all', '30d', '90d', 'custom']);
});

let server, Dialog;
before(async () => {
  server = await createServer({ configFile: false, root: app, plugins: [react()], server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom', logLevel: 'error' });
  Dialog = await server.ssrLoadModule('/src/source-chat-export.jsx');
});
after(() => server?.close());

test('SSR: the 0.1 dialog body: the segmented period, the Custom range, the include list; the SourceDialog footer', () => {
  const html = renderToStaticMarkup(React.createElement(Dialog.SourceChatExportForm, { period: 'custom', from: '2026-10-01', to: '2026-10-28', today: '2026-10-28', matches: 3 }));
  const source = local('src/source-chat-export.jsx');
  assert.ok(source.includes('<SourceDialog title={t(CHAT_EXPORT_COPY.title)} density="comfortable" className="chat-export-dialog"'));
  assert.ok(source.includes('data-testid="export-confirm-button"'));
  assert.match(html, /data-cds="SegmentedControl" role="radiogroup" aria-label="Conversations period"/);
  for (const label of ['All', '30 days', '90 days', 'Custom']) assert.match(html, new RegExp(`role="radio" aria-label="${label}"`), label);
  assert.match(html, /data-chat-export-range=""/);
  assert.match(html, /data-cds="TextInput" type="date" max="2026-10-28"/);
  assert.match(html, /Export will include/);
  assert.match(html, /Your conversations<span class="text-muted" data-chat-export-count="3"> · 3 chats in this range<\/span>/);
  assert.match(html, /Incognito chats aren’t included\./);
  const invalid = renderToStaticMarkup(React.createElement(Dialog.SourceChatExportForm, { period: 'custom', from: '2026-10-28', to: '2026-10-01', today: '2026-10-28', invalid: true }));
  assert.match(invalid, /role="alert"/);
  assert.doesNotMatch(renderToStaticMarkup(React.createElement(Dialog.SourceChatExportForm, { period: 'all', from: '', to: '', today: '2026-10-28' })), /data-chat-export-range/);
});

test('wiring: the Chats page’s header icon action and main.cjs’s folder picker', () => {
  const page = local('src/source-chats-page.jsx');
  assert.ok(page.includes("const exporter = useChatExport({ call, rpc,"));
  assert.ok(page.includes('iconActions={[filterAction, ...(exporter.iconAction ? [exporter.iconAction] : [])]}'));
  assert.ok(page.includes('{exporter.dialog}'));
  const hook = local('src/source-chat-export.jsx');
  assert.ok(hook.includes("icon: 'Download', label: t(CHAT_EXPORT_COPY.iconLabel)"));
  const main = local('src/main.jsx');
  assert.ok(main.includes('call={call} rpc={rpc} notify={(message) => toasts ? toasts.add(message, { variant: "neutral" }) : setError(message)}'));
  const cjs = local('electron/main.cjs');
  assert.ok(cjs.includes('case "chat-export": {'));
  assert.ok(cjs.includes('properties: ["openDirectory", "createDirectory"]'));
  assert.ok(cjs.includes('shell.showItemInFolder(path.join(done.path, "conversations.json"))'));
  for (const value of Object.values(CHAT_EXPORT_COPY)) assert.equal(typeof zh[value], 'string', value);
  for (const entry of EXPORT_PERIOD_SEGMENTS) assert.equal(typeof zh[entry.label], 'string', entry.label);
});
