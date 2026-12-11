import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import * as chatsPage from '../src/chats-page-model.mjs';
import * as starred from '../src/chat-starred-model.mjs';
import { chatModelMenuGroups, CHAT_MODEL_MENU_MESSAGES } from '../src/chat-model-menu-model.mjs';
import zh from '../electron/i18n/zh-CN/index.mjs';

// Chat lane, 0.3 → 0.1 port: the parts 0.1 builds itself (no 0.2 counterpart): the Chats page in 0.1's 2.31226.0 Page
// parts, the chat row / title menu (0.3 desktop frame) in 0.1's SourceMenu rows, the Chat variant of 0.1's model menu.
const app = path.resolve(import.meta.dirname, '..');
const local = (file) => fs.readFileSync(path.join(app, file), 'utf8');

let server, page;
before(async () => {
  server = await createServer({ configFile: false, root: app, plugins: [react()], server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom', logLevel: 'error' });
  page = await server.ssrLoadModule('/src/source-chats-page.jsx');
});
after(() => server?.close());

test('Chats page records: title, summary, starred (= pinned), running, unread, archived counts', () => {
  const sessions = [
    { id: 'a', name: 'Garden plan', preview: 'tomatoes', updatedAt: 10 },
    { id: 'b', name: 'Trip', preview: 'Trip', updatedAt: 30 },
    { id: 'c', name: 'Old', updatedAt: 5, archived: true },
    { id: 'd', name: 'Code', updatedAt: 50 },
    { id: 'v', name: 'Hidden version', updatedAt: 60 },
  ];
  const metadata = { a: { surface: 'chat', pinned: true, unread: true }, b: { surface: 'chat' }, c: { surface: 'chat' }, d: { surface: 'code' },
    v: { surface: 'chat', chatBranchOf: 'b' } };
  const rows = chatsPage.chatsPageRows(sessions, { metadata, state: { active: { b: 'turn-1' } } });
  assert.deepEqual(rows.map((row) => row.id), ['b', 'a']);
  const [trip, garden] = rows;
  assert.equal(trip.running, true);
  assert.equal(garden.starred, true);
  assert.equal(garden.unread, true);
  assert.equal(garden.summary, 'tomatoes');
  assert.equal(garden.updatedAtMs, 10_000);
  assert.equal(garden.hostSession, sessions[0]);
  assert.deepEqual(chatsPage.chatsPageCounts(sessions, metadata), { active: 2, archived: 1 });
});

test('SSR: the Chats page in 0.1 Page parts: header, search, Filter / Export icon actions, rows with ⋯, the empty states', () => {
  const sessions = [{ id: 'a', name: 'Garden plan', preview: 'tomatoes', updatedAt: Date.now() / 1000 }, { id: 'd', name: 'Code', updatedAt: 1 }];
  const metadata = { a: { surface: 'chat', pinned: true }, d: { surface: 'code' } };
  const html = renderToStaticMarkup(React.createElement(page.SourceChatsPage, { sessions, metadata, call() {}, onSessionMenu() {} }));
  assert.match(html, /data-cds="PageHeader" data-band="tall-frame"/);
  assert.match(html, /<h1[^>]*>Chats<\/h1>/);
  assert.match(html, /You have 1 previous chat</);
  assert.match(html, /aria-label="Search your chats"/);
  assert.match(html, /aria-label="Filter chats" aria-haspopup="menu"/);
  assert.match(html, /aria-label="Export chats"/);
  assert.match(html, />New chat</);
  assert.match(html, /data-chat-id="a"/);
  assert.doesNotMatch(html, /data-chat-id="d"/, 'Code sessions are not chats');
  assert.match(html, /href="#chat-session\/a" data-primary="true" class="chats-page-link" aria-label="Garden plan"/);
  assert.match(html, /aria-label="Pinned"/);
  assert.match(html, /tomatoes/);
  assert.match(html, /aria-label="More options for Garden plan"/);
  const empty = renderToStaticMarkup(React.createElement(page.SourceChatsPage, { sessions: [], metadata: {}, call() {} }));
  assert.match(empty, /No chats yet/);
  assert.match(empty, /Start a conversation and it will show up here\./);
  assert.doesNotMatch(empty, /previous chat/);
  assert.doesNotMatch(renderToStaticMarkup(React.createElement(page.SourceChatsPage, { sessions, metadata })), /Export chats/, 'no host call, no export');
});

test('chat row menu: 0.3 desktop frame order and letters; the title menu; delete copy', () => {
  const keys = (entries) => entries.filter((entry) => entry.kind !== 'separator').map((entry) => entry.key);
  assert.deepEqual(keys(starred.chatRowMenuEntries({ starred: false, canDelete: true })), ['read', 'star', 'rename', 'delete']);
  assert.deepEqual(keys(starred.chatRowMenuEntries({ starred: true, unread: true, canDelete: true, pinnedIndex: 1, pinnedCount: 3 })),
    ['read', 'star', 'rename', 'move-up', 'move-down', 'delete']);
  assert.deepEqual(keys(starred.chatRowMenuEntries({ starred: false, running: true, canDelete: true })), ['star', 'rename', 'delete'], 'a running chat hides the read state');
  assert.deepEqual([...starred.chatRowHotkeys(starred.chatRowMenuEntries({ starred: true, canDelete: true }))], [['u', 'mark-unread'], ['p', 'unpin'], ['r', 'rename'], ['d', 'delete']]);
  assert.deepEqual(keys(starred.chatTitleMenuEntries({ starred: false, canDelete: true })), ['star', 'rename', 'delete']);
  for (const entry of starred.chatRowMenuEntries({ starred: true, unread: true, canDelete: true, pinnedIndex: 0, pinnedCount: 2 }))
    if (entry.message) assert.ok(zh[entry.message.defaultMessage], entry.message.defaultMessage);
  assert.ok(zh['Delete chat'] && zh['Are you sure you want to delete this chat?']);
});

test('wiring: the sidebar and the Chats page ⋯ use the chat menu; delete says "Delete chat"', async () => {
  const sidebar = local('src/source-sidebar.jsx');
  assert.match(sidebar, /chat=\{mode === "chat" && !menu\.multi\}/);
  assert.match(sidebar, /if \(chat\) \{\n\s+const menu = chatSessionMenu\(/);
  const { deleteConfirmCopy } = await server.ssrLoadModule('/src/source-sidebar.jsx');
  const copy = deleteConfirmCopy([{ id: 'a', name: 'Garden plan' }], { chat: true });
  assert.equal(copy.title, 'Delete chat');
  assert.match(String(copy.description ?? copy.body ?? copy.message ?? ''), /delete this chat/);
  const main = local('src/main.jsx');
  assert.match(main, /if \(sessionSurface\(menu\.data\.id, sessionMetadata\) === "chat"\) return <SourceSidebarSessionMenu chat /);
  assert.match(main, /chat=\{sessionSurface\(menu\.data\.id, sessionMetadata\) === "chat" \/\* Chat lane: 0\.3's chat title menu \*\/\}/);
  assert.match(main, /chat: sessionSurface\(shownConfirmDelete\.value\.id, sessionMetadata\) === "chat"/);
  // A version's first turn goes out as a fixed turn with the retried files.
  assert.match(main, /resend: \(text, entries\) => sendFixedTurn\(text, attachmentInputs\(entries \?\? \[\], \{ fileMentions: coreTakesFileMentions\(boot\?\.core\) \}\)\)/);
});

test('Chat model menu: an open chat lists its model and moves the rest under More models; a dropped model gets the legacy header', () => {
  const models = [{ model: 'a', displayName: 'A' }, { model: 'b', displayName: 'B' }, { model: 'c', displayName: 'C' }, { model: 'd', displayName: 'D' }, { model: 'e', displayName: 'E' }];
  const ids = (list) => list.map((model) => model.model);
  const fresh = chatModelMenuGroups({ models, selected: 'b', isNewConversation: true });
  assert.deepEqual(ids(fresh.main), ['a', 'b', 'c', 'd']);
  assert.deepEqual(fresh.more.map(ids), [['e']]);
  assert.equal(fresh.legacy, null);
  const open = chatModelMenuGroups({ models, selected: 'b', isNewConversation: false });
  assert.deepEqual(ids(open.main), ['b']);
  assert.deepEqual(open.more.map(ids), [['a', 'c', 'd'], ['e']]);
  const dropped = chatModelMenuGroups({ models: [...models, { id: 'gone', model: 'gone', unsupported: true }], selected: 'gone', defaultModel: 'c', isNewConversation: false });
  assert.equal(dropped.legacy, 'gone');
  assert.equal(dropped.current.model, 'c');
  assert.deepEqual(ids(dropped.main), ['c']);
  assert.equal(chatModelMenuGroups({ models, selected: 'gone', isNewConversation: true }).legacy, null, 'a new chat has no legacy model');
  assert.equal(zh[CHAT_MODEL_MENU_MESSAGES.legacyModel], '{legacyModel} 已不再可用，新回复将使用 {defaultModel}。');
  const menu = local('src/source-model-menu.jsx');
  assert.match(menu, /chatGroups\?\.legacy && <SourceMenu\.Header/);
  assert.match(local('src/main.jsx'), /chat=\{mode === "chat" \? \{ isNewConversation: !current \} : null\}/);
  // The Chat card has no effort chip: the model menu carries 0.3's Effort submenu.
  assert.match(menu, /\{chatGroups && <ChatEffortSubmenu \{\.\.\.\(effort \?\? \{\}\)\} \/>\}/);
  assert.match(menu, /hint=\{selected\?\.name\} data-chat-effort-trigger=""/);
  assert.match(local('src/main.jsx'), /effort=\{mode === "chat" \? \{ levels: markDefaultEffort\(efforts, chosen\?\.defaultReasoningEffort\), value: effort, onPick: pickEffort \} : null\}/);
  assert.equal(zh.Effort, '推理强度');
});

test('wiring: Chats nav row, page route, add menu rows, incognito greeting and notices, the tools catalog in Chat', () => {
  const main = local('src/main.jsx');
  // The + menu's last rows: the Chat tools, then the watch-and-record row when it is available (both 33ab56e1).
  assert.match(main, /\{chatTools\.rows\(\)\}\n\s+\{watchRecord\.available && \([\s\S]{0,400}?\n\s+\)\}\n\s+<\/>\n\s+\);\n\s+case "titlebar":/);
  assert.match(main, /<SourceSurfaceGreeting name=\{boot\?\.config\?\.displayName\} incognito=\{chatLane\.incognitoDraft\} \/>\}\n\s+\{chatLane\.incognitoDraft && <SourceIncognitoNotice \/>\}/);
  assert.match(main, /\{chatLane\.incognitoSession && <SourceIncognitoNotice inConversation \/>\}/);
  assert.match(main, /\(menu\?\.kind !== "add" && mode !== "chat"\) \|\| !toolSelection/);
  assert.match(main, /\.\.\.\(startParams\.codeDesktop\?\.incognito \? \{ incognito: true \} : \{\}\)/);
  assert.match(main, /\{chatLane\.dialog\}/);
  assert.match(local('src/source-surfaces.jsx'), /incognito \? t\('You’re incognito'\)/);
});
