import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import * as incognito from '../electron/chat-incognito-model.mjs';
import { surfaceSessions } from '../electron/surface-policy.mjs';
import * as feedbackModel from '../electron/chat-feedback-model.mjs';
import { createChatFeedbackStore } from '../electron/chat-feedback.mjs';
import { createChatHistory } from '../electron/chat-history.mjs';
import * as chatsPage from '../src/chats-page-model.mjs';
import zh from '../electron/i18n/zh-CN/index.mjs';
import zhChat from '../electron/i18n/zh-CN/chat.mjs';

// Chat lane, 0.3 → 0.2 port: incognito chats, locally kept Good / Bad ratings, Retry / versions and the Chats page.
// Models and stores run here; the renderer wiring is checked as source text (no browser, Electron or core).
const app = path.resolve(import.meta.dirname, '..');
const local = (file) => fs.readFileSync(path.join(app, file), 'utf8');

test('incognito model: only a Chat starts incognito; leaving it marks it; leftovers are the chats no window holds', () => {
  const metadata = { a: { surface: 'chat', incognito: true }, b: { surface: 'chat' }, c: { surface: 'cowork', incognito: true } };
  assert.equal(incognito.isIncognitoSession('a', metadata), true);
  assert.equal(incognito.isIncognitoSession('b', metadata), false);
  assert.equal(incognito.isIncognitoSession(null, metadata), false);
  assert.equal(incognito.incognitoStart({ incognito: true }, 'chat'), true);
  assert.equal(incognito.incognitoStart({ incognito: true }, 'cowork'), false);
  assert.equal(incognito.incognitoStart({}, 'chat'), false);
  assert.deepEqual(incognito.withIncognito({ surface: 'chat', projectId: 'p' }, { surface: 'chat', incognito: true }), { surface: 'chat', projectId: 'p', incognito: true });
  assert.deepEqual(incognito.withIncognito({ surface: 'code', incognito: true }, { surface: 'code', incognito: true }), { surface: 'code' });
  assert.equal(incognito.incognitoLeft('a', 'b', metadata), 'a');
  assert.equal(incognito.incognitoLeft('a', 'a', metadata), null);
  assert.equal(incognito.incognitoLeft('b', null, metadata), null);
  const config = { threadIds: ['a', 'b', 'x'], archivedThreadIds: ['c'], sessionMetadata: { ...metadata, x: { surface: 'chat', incognito: true } } };
  assert.deepEqual(incognito.incognitoLeftovers(config), ['a', 'x', 'c']);
  assert.deepEqual(incognito.incognitoLeftovers(config, new Set(['x'])), ['a', 'c']);
});

test('incognito chats and hidden versions are in no Chat list; Code lists are untouched', () => {
  const sessions = [{ id: 'a' }, { id: 'b' }, { id: 'v' }, { id: 'k' }];
  const metadata = { a: { surface: 'chat', incognito: true }, b: { surface: 'chat' }, v: { surface: 'chat' }, chatBranches: undefined };
  assert.deepEqual(surfaceSessions(sessions, 'chat', metadata).map((s) => s.id), ['b', 'v']);
  assert.deepEqual(surfaceSessions(sessions, 'code', metadata).map((s) => s.id), ['k']);
  assert.match(local('electron/surface-policy.mjs'), /!hiddenChatVersion\([^)]*\) && !isIncognitoSession\(/);
});

test('feedback model: put, clear (delete) and the 0.2 footer rating names', () => {
  const put = feedbackModel.putFeedback(feedbackModel.emptyFeedbackStore(), { threadId: 't', itemId: 'i', type: 'upvote', reason: 'ok', at: 1 });
  assert.equal(feedbackModel.ratingOfType(feedbackModel.threadFeedback(put, 't').i.type), 'positive');
  assert.equal(feedbackModel.ratingOfType('flag'), 'negative');
  assert.equal(feedbackModel.typeOfRating('positive'), 'upvote');
  assert.equal(feedbackModel.typeOfRating('negative'), 'flag');
  assert.equal(feedbackModel.typeOfRating(null), null);
  assert.deepEqual(feedbackModel.feedbackRequest({ operation: 'delete', threadId: 't', itemId: 'i' }), { operation: 'delete', threadId: 't', itemId: 'i' });
  assert.throws(() => feedbackModel.feedbackRequest({ operation: 'nope', threadId: 't' }), /Unknown feedback operation/);
  const cleared = feedbackModel.deleteFeedback(put, { threadId: 't', itemId: 'i' });
  assert.deepEqual(feedbackModel.threadFeedback(cleared, 't'), {});
  assert.equal(cleared.threads.t, undefined);
});

test('feedback store: kept in userData/chat-feedback.json, cleared by delete, forgotten with the chat', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'chat-feedback-'));
  try {
    const store = createChatFeedbackStore({ dataDir: () => dir, now: () => 5 });
    assert.deepEqual((await store.run({ operation: 'list', threadId: 't' })).data, {});
    const put = await store.run({ operation: 'put', threadId: 't', itemId: 'i', type: 'flag', reason: 'wrong' });
    assert.equal(put.data.i.type, 'flag');
    assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'chat-feedback.json'), 'utf8')).threads.t.i.type, 'flag');
    assert.deepEqual((await store.run({ operation: 'delete', threadId: 't', itemId: 'i' })).data, {});
    await store.run({ operation: 'put', threadId: 't', itemId: 'j', type: 'upvote' });
    await store.forget('t');
    assert.deepEqual((await store.run({ operation: 'list', threadId: 't' })).data, {});
    await assert.rejects(store.run({ operation: 'put', threadId: 't', itemId: 'i', type: 'bogus' }), /Invalid feedback/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('chat history: a deleted chat loses its ratings; incognito chats go on window close, on quit and in the sweep', async () => {
  const forgotten = [], deleted = [], pruned = [];
  const config = { threadIds: ['a', 'b', 'old'], archivedThreadIds: [], sessionMetadata: { a: { surface: 'chat', incognito: true }, b: { surface: 'chat', incognito: true }, old: { surface: 'chat', incognito: true } } };
  const history = createChatHistory({ getConfig: () => config, feedback: async () => ({ forget: (id) => forgotten.push(id) }),
    branches: async () => ({ run: (p) => pruned.push(p.operation) }), deleteThread: async (id) => deleted.push(id) });
  await history.cascade('x');
  assert.deepEqual(forgotten, ['x']);
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(pruned, ['prune']);
  const w1 = { isDestroyed: () => false }, w2 = { isDestroyed: () => false };
  history.noteLive('a', w1); history.noteLive('b', w2);
  // A leftover from an earlier run goes in the sweep; this run's chats stay.
  assert.deepEqual((await history.sweepIncognito()).deleted, ['old']);
  // Closing w1 deletes its chat, not the one w2 started.
  assert.deepEqual((await history.windowClosed(w1)).deleted, ['a']);
  assert.deepEqual((await history.quit({ budgetMs: 100 })).deleted, ['b']);
  assert.deepEqual(deleted, ['old', 'a', 'b']);
});

test('Chats page rows: Chat conversations only, newest first, title matches first, archived apart', () => {
  const sessions = [
    { id: 'a', name: 'Garden plan', preview: 'tomatoes', updatedAt: 10 },
    { id: 'b', name: 'Trip', preview: 'garden visit', updatedAt: 30 },
    { id: 'c', name: 'Secret', updatedAt: 40 },
    { id: 'd', name: 'Code thing', updatedAt: 50 },
    { id: 'e', name: 'Old', updatedAt: 5, archived: true },
  ];
  const metadata = { a: { surface: 'chat' }, b: { surface: 'chat' }, c: { surface: 'chat', incognito: true }, d: { surface: 'code' }, e: { surface: 'chat' } };
  const ids = (rows) => rows.map((row) => row.session?.id ?? row.id ?? row.ref?.id ?? row.data?.uuid);
  assert.deepEqual(ids(chatsPage.chatsPageRows(sessions, { metadata })), ['b', 'a']);
  assert.deepEqual(ids(chatsPage.chatsPageRows(sessions, { metadata, query: 'garden' })), ['a', 'b']);
  assert.deepEqual(ids(chatsPage.chatsPageRows(sessions, { metadata, filter: 'archived' })), ['e']);
  assert.deepEqual(chatsPage.CHATS_PAGE_FILTERS, ['chat', 'archived']);
  assert.equal(chatsPage.chatIdFromPageHref(chatsPage.chatsPageHref('a b')), 'a b');
});

test('renderer wiring: titlebar ghost, greeting, footer Retry / versions, Chats row and page, ⇧⌘I in Chat', () => {
  const main = local('src/main.jsx');
  assert.match(main, /const chatLane = useChatLane\(\{/);
  assert.match(main, /codeDesktop: chatLane\.startDesktop\(/);
  assert.match(main, /incognito=\{chatLane\.incognitoButton\}/);
  assert.match(main, /retry=\{lane\.retry \?\? null\} versions=\{lane\.versions \?\? null\}(?: notice=\{chatTools\.nudge\([^\n]+)?\n\s+rating=\{replyId \? [^\n]+ : lane\.rating \? lane\.rating : null\} \/><\/SourceTranscriptRowBoundary>;/);
  assert.match(main, /section === ['"]chats['"] && mode === ['"]chat['"] \? <SourceChatsPage/);
  assert.match(main, /if \(command === "model" && mode === "chat"\) return;/);
  // A Retry forks under the hood; its parent shows no "Session forked" strip.
  assert.match(main, /\{(?:mode !== "code" && )?operation && !\(operation\.operation === "fork" && chatLane\.hidesForkStatus\(current\)\) && <div className="session-operation-status"/);
  // Fork from here / a row's Fork / /fork open the fork after the render that holds its sessionMetadata (surface
  // chat), so a Chat fork stays in Chat; nothing navigates to the fork in the same tick.
  assert.doesNotMatch(main, /navigate\(fork\.id\)/);
  assert.equal(main.match(/setForkToOpen\(\{ id: fork\.id, /g)?.length, 2);
  assert.match(main, /useEffect\(\(\) => \{\n\s+if \(!forkToOpen\) return;\n\s+setForkToOpen\(null\);\n\s+if \(currentRef\.current !== forkToOpen\.from \|\| loadSeq\.current !== forkToOpen\.seq[^\n]*\n\s+navigate\(forkToOpen\.id\);/);
  assert.match(local('src/source-sidebar.jsx'), /mode === 'chat' \? \[\["Chats", "Chats", "chats"\]\]/);
  const titlebar = local('src/source-titlebar.jsx');
  assert.match(titlebar, /surface === "chat" && section === "new" && incognito/);
  assert.match(titlebar, /data-chat-incognito-toggle/);
  const footer = local('src/source-turn-footer.jsx');
  assert.match(footer, /t\("Previous version"\)/);
  assert.match(footer, /t\("Next version"\)/);
  assert.match(footer, /t\("Retry"\)/);
  assert.match(local('src/use-chat-lane.jsx'), /e\.code !== 'KeyI'/);
  const ipc = local('electron/main.cjs');
  assert.match(ipc, /case "chat-feedback":\n      case "chat-branches": \{/);
  assert.match(ipc, /void chatHistory\?\.cascade\(id\);/);
  assert.match(ipc, /await chatHistory\?\.quit\(\)\.catch\(\(\) => \{\}\);/);
});

test('every chat-lane string has a Chinese entry that wins in the merged dictionary', () => {
  for (const [key, value] of Object.entries(zhChat)) assert.equal(zh[key], value, key);
  for (const key of ['Incognito chat', 'Exit incognito', 'You’re incognito', 'Previous version', 'Next version', 'Feedback sent', 'Chats', 'Retry', 'Good response', 'Bad response', 'Submit'])
    assert.ok(zh[key], key);
});
