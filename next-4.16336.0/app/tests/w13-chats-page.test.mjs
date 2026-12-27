// w13-chatui-chats-page (chatui-S3 / S5 / S6): the Chat / Cowork list page. The page follows web-live-482626c0a9
// c03be4f3b#q (cf2a44518 ChatsPageClient), "Chats and tasks"; each check pins the live text and the model or markup the
// host produces. was: 3.6556.2 c623cddd3 H, the "Chats" / "Tasks" page with an Active / Archived / All filter and a Fuse
// search. The chat delete dialog (shared-11 OE / EE, shared-78 gv) and the sidebar's View all still pin 3.6556.2.
import './support/official-dom-at-load.mjs'; // U-ALL-FIX-1126 integration: cds-core (wave cc3) reads document at load
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup as renderServerMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import { ionSource } from '../scripts/official-3.6556.2.mjs';
import { ionSource as liveSource } from '../scripts/official-live-482626c0a9.mjs';
import { chatsPageRows, filterChatsPageRows, chatsSelectionTargets, chatDeleteDialogCopy, deleteChats,
  chatDeleteOutcomeToasts, chatsPageHref, chatIdFromPageHref, chatsPageKind, chatsPageSurfaces, chatSearchSnippet, searchChatsPageRows,
  searchRanges, sortChatsPageRows, selectChatsRange, chatsRowNeedsAttention, runChatsBulk, chatsBulkToasts, chatsMoveToast, CHATS_PAGE_DEFAULT_FILTER,
  CHATS_PAGE_MESSAGES, CHATS_SEARCH_DEBOUNCE_MS, CHATS_ANNOUNCE_DELAY_MS, CHATS_ANNOUNCE_CLEAR_MS } from '../src/chats-page-model.mjs';
import zh from '../electron/i18n/zh-CN/index.mjs';

const root = new URL('..', import.meta.url).pathname;
const read = name => fs.readFileSync(path.join(ionSource, name), 'utf8');
const live = name => fs.readFileSync(path.join(liveSource, name), 'utf8');
const page = live('c03be4f3b-DWNcbQcL.js'), actions = live('c157492f9-MrRHbyoN.js'), range = live('ca3da9891-AONXoNe6.js'), split = live('cb5a8eb56-CPotmgBh.js'),
  shared11 = read('shared-11-_AVGLHEz.js'), shared78 = read('shared-78-D5Fw2h0a.js'), palette = read('c2771e1f6-C1UCZLNP.js'), shared21 = read('shared-21-R7LldJ05.js');
const enUS = JSON.parse(fs.readFileSync(path.join(ionSource, '../../i18n/en-US.json'), 'utf8'));
const count = (text, needle) => text.split(needle).length - 1;
const src = name => fs.readFileSync(path.join(root, name), 'utf8');

const now = Date.UTC(2026, 9, 28, 12);
const metadata = { a: { surface: 'chat' }, b: { surface: 'chat' }, c: { surface: 'cowork' }, z: { surface: 'chat' } };
const sessions = [
  { id: 'a', name: 'Trip planning', preview: 'hotels in Kyoto', updatedAt: now / 1000 - 60 },
  { id: 'b', name: 'Recipe ideas', preview: 'a pasta for a trip', updatedAt: now / 1000 - 120, archived: true },
  { id: 'c', name: 'Trip cowork task', updatedAt: now / 1000 },
  { id: 'd', name: 'Trip code session', updatedAt: now / 1000 },
  { id: 'a', name: 'duplicate', updatedAt: 1 },
];
let intl, messages;

let server, Host, Sidebar;
before(async () => {
  server = await createServer({ configFile: false, root, plugins: [react()], server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom', logLevel: 'error' });
  Host = await server.ssrLoadModule('/src/source-chats-page.jsx');
  Sidebar = await server.ssrLoadModule('/src/source-sidebar.jsx');
  intl = (await server.ssrLoadModule('/src/source-code-start-adapters.jsx')).createStartIntl('en-US');
  // shared-78 Sv is a hook (useHubLook reads a context): read gv the way the page does, inside a render.
  const { sidebarMessages } = await server.ssrLoadModule('/src/generated/sessions-page/pure-shared-78.mjs');
  renderServerMarkup(React.createElement(function Capture() { messages = sidebarMessages(); return null; }));
});
after(() => server?.close());
// The table reads its row selection with useSyncExternalStore and no server snapshot (client-only); read it the way a
// client's first render does (as tests/sessions-page-render.test.mjs).
const render = (Component, props) => {
  const internals = React.__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE, descriptor = Object.getOwnPropertyDescriptor(internals, 'H'), wrapped = new WeakMap();
  let raw = internals.H;
  const wrap = d => { if (!d?.useSyncExternalStore) return d; if (!wrapped.has(d)) wrapped.set(d, { ...d, useSyncExternalStore: (s, g, sv) => d.useSyncExternalStore(s, g, sv ?? g) }); return wrapped.get(d); };
  Object.defineProperty(internals, 'H', { configurable: true, enumerable: descriptor.enumerable, get: () => wrap(raw), set: d => { raw = d; } });
  try { return renderServerMarkup(React.createElement(Component, props)); } finally { Object.defineProperty(internals, 'H', { ...descriptor, value: raw }); }
};

test('official: the chats route renders c03be4f3b q (ChatsPageClient); the chat delete copy lives in 3.6556.2 shared-78 gv', () => {
  assert.equal(count(page, 'function q(e){var $=G(J9),{reportsRecentsLoad:e=!1,codeScoped:t=!1'), 1);
  for (const needle of ['deleteTitle:{defaultMessage:"Delete chat?",id:"M16o5rLckO"}',
    'deleteTitleCount:{defaultMessage:"Delete {count, plural, one {# chat} other {# chats}}?",id:"u4UvexeGcg"}',
    'deleteBody:{defaultMessage:"Are you sure you want to delete this chat?",id:"eoF+zSJr4t"}',
    'deleted:{defaultMessage:"Chat deleted",id:"jw4hjzNcgG"}',
    'newConversation:{defaultMessage:"New chat",id:"bvVb6lsJ6+"}',
    'conversationsTab:{defaultMessage:"{kind, select, tasks {Tasks} chats {Chats} other {Chats and tasks}}",id:"vyCOis6eKd"}'])
    assert.equal(count(shared78, needle), 1, needle);
  // The generated slice carries the same table (only imported here, sessions-page owns it).
  assert.equal(messages.deleteTitle.defaultMessage, 'Delete chat?');
  assert.equal(messages.deleteTitleCount.id, 'u4UvexeGcg');
});

test('rows: once each, newest first; Cowork tasks join while Cowork is offered, Code sessions and scheduled runs never do', () => {
  const ids = rows => rows.map(row => `${row.ref.kind}:${row.ref.id}`);
  assert.deepEqual(ids(chatsPageRows(sessions, { metadata })), ['chat:a', 'chat:b']);
  assert.deepEqual(ids(chatsPageRows(sessions, { metadata, merged: true })), ['cowork:c', 'chat:a', 'chat:b']);
  // q `!(It(e)&&!vt(e.source.data))`: a scheduled run is on Scheduled, not here.
  assert.equal(count(page, '&&!(It(e)&&!vt(e.source.data))'), 1);
  assert.deepEqual(ids(chatsPageRows(sessions, { metadata: { ...metadata, c: { surface: 'cowork', scheduledTaskId: 't1' } }, merged: true })), ['chat:a', 'chat:b']);
  const [row] = chatsPageRows(sessions, { metadata: { a: { surface: 'chat', pinned: true, unread: true, projectId: 'p' } } });
  assert.deepEqual([row.title, row.summary, row.isPinned, row.isUnread, row.isBusy, row.isArchived, row.projectId], ['Trip planning', 'hotels in Kyoto', true, true, false, false, 'p']);
});

test('filter: All / Chat / Cowork / Archived with both kinds, All / Archived with chats only (q `j`, si)', () => {
  assert.equal(count(page, 'T=t?"code":"all"'), 1);
  assert.equal(count(page, 'N=S?["all","shared","archived"]:["all","chat","shared","cowork","code","archived"],j={all:!0,chat:!Ye&&!O&&!_,shared:_?_.sharesTasks:!Ye,cowork:!O&&!_,code:ve,archived:j}'), 1);
  assert.equal(count(page, 'si=O(b("all","All","qSMN00","chat","Chat","WTrOy3","shared","Shared","BK2rqN","cowork","Cowork","+MH0Vd","code","Code","9SUDux","archived","Archived","OHBd9p"))'.replace('9SUDux', '9SUDUx')), 1);
  // was: 3.6556.2 `var xe="active"`, Active / Archived / All.
  assert.equal(CHATS_PAGE_DEFAULT_FILTER, 'all');
  assert.deepEqual(chatsPageSurfaces(chatsPageKind(true)), ['all', 'chat', 'cowork', 'archived']);
  assert.deepEqual(chatsPageSurfaces(chatsPageKind(false)), ['all', 'archived']);
  const rows = chatsPageRows([...sessions, { id: 'z', name: 'Old task', updatedAt: 5, archived: true }], { metadata: { ...metadata, z: { surface: 'cowork' } }, merged: true });
  const ids = (filter, options) => filterChatsPageRows(rows, filter, options).map(row => row.ref.id);
  assert.deepEqual(ids('all'), ['c', 'a']);
  assert.deepEqual(ids('chat'), ['a']);
  assert.deepEqual(ids('cowork'), ['c']);
  assert.deepEqual(ids('archived'), ['b', 'z']);
  // q `Vt=P&&M==="all"&&!S`, Ti: a search over All also finds the archived tasks.
  assert.equal(count(page, 'Vt=P&&M==="all"&&!S'), 1);
  assert.equal(count(page, 'function Ti(e){return e.source.kind!=="cowork"||!e.source.data.isArchived||M(e.source.data)===void 0}'), 1);
  assert.deepEqual(ids('all', { searching: true }), ['c', 'a', 'z']);
});

test('search: every word must match; a chat also matches in its messages and shows where; 300 ms debounce', () => {
  // was: 3.6556.2 c2b74c150 (Fuse, threshold .35) over title .7 / summary .3.
  assert.equal(count(page, 'Pt=Ht(jt,300)'), 1);
  assert.equal(CHATS_SEARCH_DEBOUNCE_MS, 300);
  assert.equal(count(page, 'e.ref.kind==="chat"||fn(e.title,$i)'), 1);
  assert.doesNotMatch(src('src/chats-page-model.mjs'), /createFuzzySearch|code-routines/);
  const rows = chatsPageRows([{ id: 'a', name: 'Trip planning', preview: 'hotels', updatedAt: 3 }, { id: 'c', name: 'Trip cowork task', preview: 'pasta', updatedAt: 5 },
    { id: 'b', name: 'Recipe ideas', preview: 'a pasta for a trip', updatedAt: 9 }], { metadata, merged: true });
  const hits = query => searchChatsPageRows(rows, query);
  assert.deepEqual(hits('TRIP').map(row => row.ref.id), ['b', 'c', 'a']);
  assert.deepEqual(hits('task trip').map(row => row.ref.id), ['c']);
  assert.deepEqual(hits('pasta').map(row => row.ref.id), ['b'], 'a task matches by its title only');
  assert.deepEqual(hits('zzz'), []);
  // gi: chats by title, then the tasks, then the chats that only match in their messages; by date: newest first.
  assert.equal(count(page, 'return n===-1||r===-1?e:[...e.slice(0,r),...e.slice(n),...e.slice(r,n)]'), 1);
  assert.deepEqual(sortChatsPageRows(hits('trip'), { byType: true, query: 'trip' }).map(row => row.ref.id), ['a', 'c', 'b']);
  assert.deepEqual(sortChatsPageRows(hits('trip'), { query: 'trip' }).map(row => row.ref.id), ['b', 'c', 'a']);
  assert.equal(chatSearchSnippet(rows.find(row => row.ref.id === 'a'), 'trip'), null, 'the title already shows the match');
  assert.deepEqual(chatSearchSnippet(rows.find(row => row.ref.id === 'b'), 'trip'), { text: 'a pasta for a trip', matches: [{ start: 14, end: 18 }] });
  const long = chatSearchSnippet({ ref: { kind: 'chat', id: 'l' }, title: 'x', summary: `${'word '.repeat(60)}needle ${'tail '.repeat(60)}` }, 'needle');
  assert.match(long.text, /^…word .*needle.*…$/);
  assert.deepEqual(long.matches.map(({ start, end }) => long.text.slice(start, end)), ['needle']);
});

test('search: the bold ranges are the whole query, else its words, in order and without overlaps (Ii)', () => {
  assert.equal(count(page, 'l.titleMatches??Pt(u,n)??n.split(/\\s+/).flatMap(e=>Pt(u,e)??[])'), 1);
  assert.deepEqual(searchRanges('Trip planning', 'trip pl'), [{ start: 0, end: 7 }]);
  assert.deepEqual(searchRanges('Trip planning', 'plan trip'), [{ start: 0, end: 4 }, { start: 5, end: 9 }]);
  assert.deepEqual(searchRanges('planning', 'plan lann'), [{ start: 0, end: 5 }]);
  assert.deepEqual(searchRanges('Trip', ''), []);
});

test('selection: archive takes tasks, unarchive archived rows, pin and move what is not archived, mark what is not running', () => {
  // cb5a8eb56 on: chats (a), tasks (b), deletable tasks (c), archivable (d) and archived tasks (e).
  assert.equal(count(split, 'if(e?.ref.kind==="chat")a.push(e);else if(e?.ref.kind==="cowork"){o.push(e)'), 1);
  assert.equal(count(split, 'if(!e.source.data.isArchived)c.push(e)'), 1);
  const list = [{ id: 'a', name: 'chat', updatedAt: 4 }, { id: 'c', name: 'task', updatedAt: 3 }, { id: 'b', name: 'old chat', updatedAt: 2, archived: true }];
  const targets = (meta, keys = ['a', 'c', 'b']) => {
    const got = chatsSelectionTargets(keys, new Map(chatsPageRows(list, { metadata: { ...metadata, ...meta }, merged: true }).map(row => [row.ref.id, row])));
    return Object.fromEntries(Object.entries(got).map(([key, value]) => [key, Array.isArray(value) ? value.map(row => row.ref.id).join() : value]));
  };
  assert.deepEqual(targets({}), { rows: 'a,c,b', archive: 'c', unarchive: 'b', pin: 'a,c', unpin: '', markRead: '', markUnread: 'a,c,b', move: 'a,c', moveSkips: 1, sharedProjectId: null });
  const some = targets({ a: { surface: 'chat', pinned: true, unread: true, projectId: 'p' }, c: { surface: 'cowork', projectId: 'p' } }, ['a', 'c', 'gone']);
  assert.deepEqual([some.rows, some.pin, some.unpin, some.markRead, some.markUnread, some.sharedProjectId], ['a,c', '', 'a', 'a', '', 'p'], 'one pinned / unread row: the buttons undo');
});

test('selection: a shift-click takes, or drops, the range from the last row clicked (ca3da9891 de)', () => {
  assert.equal(count(range, 'if(r===-1||r===i)return v(e,n);t=t.slice(Math.min(r,i),Math.max(r,i)+1);return e.has(n)?ue(e,new Set(t)):L(e,t)'), 1);
  const keys = ['a', 'b', 'c', 'd', 'e'];
  const pick = (selected, clicked, anchor) => [...selectChatsRange(new Set(selected), keys, clicked, anchor)].sort().join('');
  assert.equal(pick(['b'], 'd', 'b'), 'bcd');
  assert.equal(pick(['d'], 'b', null), 'bcd', 'the only selected row stands in for a missing anchor');
  assert.equal(pick(['a', 'b', 'c', 'd'], 'c', 'a'), 'd');
  assert.equal(pick([], 'c', null), 'c');
});

test('bulk run: "{count} items archived", what failed apart, a cancelled row neither; the selection closes when all went', async () => {
  const rows = ['b', 'e', 'x'].map(id => ({ ref: { kind: 'cowork', id }, hostSession: { id } }));
  const outcome = await runChatsBulk(rows, session => (session.id === 'e' ? false : session.id === 'x' ? Promise.reject(new Error('busy')) : true));
  assert.deepEqual([outcome.done, outcome.explained, outcome.failed].map(list => list.map(row => row.ref.id).join()), ['b', 'e', 'x']);
  assert.equal(outcome.exit, false);
  assert.equal((await runChatsBulk(rows, () => true)).exit, true);
  assert.deepEqual(chatsBulkToasts(outcome, 'archive', intl), [{ message: '1 item archived', variant: 'neutral' }, { message: '1 item could not be archived.', variant: 'danger' }]);
  assert.equal(chatsBulkToasts({ done: [], failed: [1, 2] }, 'delete', intl, { canRetry: true })[0].message, '2 items could not be deleted. Try again.');
  assert.equal(chatsBulkToasts({ done: [1, 2], failed: [] }, 'unarchive', intl)[0].message, '2 items unarchived');
  assert.deepEqual(chatsMoveToast({ moved: 2, skipped: 0, targetName: 'Lab' }, intl), { message: 'Moved 2 to Lab', variant: 'neutral' });
  assert.equal(chatsMoveToast({ moved: 0, skipped: 1, targetName: 'Lab' }, intl).variant, 'danger');
  assert.equal(chatsMoveToast({ moved: 0, skipped: 0, targetName: 'Lab' }, intl), null);
});

test('row dot: running, waiting or unread; an archived row only when unread (Ii "Needs attention")', () => {
  assert.equal(count(page, '(t.isArchived?!!(t.hasCompleted&&t.isUnread):'), 1);
  assert.equal(count(page, 'fe("span","sr-only",x(k,"Needs attention","J8cAGG"))'), 1);
  const row = facts => ({ isArchived: false, isUnread: false, isBusy: false, ...facts });
  assert.deepEqual([{}, { isUnread: true }, { isBusy: true }, { isArchived: true, isBusy: true }, { isArchived: true, isUnread: true }].map(facts => chatsRowNeedsAttention(row(facts))),
    [false, true, true, false, true]);
});

test('delete copy: shared-11 OE picks deleteTitle / deleteBody for one chat and the Count forms for a bulk delete', () => {
  assert.equal(count(shared11, 'd.formatMessage(E?f.deleteTitleCount:f.deleteTitle,{count:ce})'), 1);
  assert.equal(count(shared11, 'd.formatMessage(E?f.deleteBodyCount:f.deleteBody,{count:ce})'), 1);
  assert.equal(count(shared11, 'E=!!(a&&a.length>0)'), 1);
  assert.equal(count(shared11, 'confirmLabel:he,confirmVariant:"danger"'), 1);
  assert.deepEqual(chatDeleteDialogCopy(intl, messages, { count: 1 }), {
    title: 'Delete chat?', description: 'Are you sure you want to delete this chat?', confirmLabel: 'Delete', confirmVariant: 'danger' });
  const bulk = chatDeleteDialogCopy(intl, messages, { count: 3, bulk: true });
  assert.equal(bulk.title, 'Delete 3 chats?');
  assert.equal(bulk.description, 'Are you sure you want to permanently delete these chats? This cannot be undone.');
  assert.equal(chatDeleteDialogCopy(intl, messages, { count: 1, bulk: true }).title, 'Delete 1 chat?');
  // The dialog (CdsConfirmationDialog, shared-frame Xc, OE's D) renders through a portal, so SSR shows nothing: pin
  // that the host hands it OE's copy and its Delete / danger confirm.
  assert.equal(count(src('src/source-chats-page.jsx'), 'title={words.title} description={words.description} confirmLabel={words.confirmLabel} confirmVariant={words.confirmVariant}'), 1);
});

test('delete run: each chat goes through the host delete (sessionAction "delete" → thread/delete); EE toasts', async () => {
  assert.equal(count(shared11, 'a.length>0&&t(r.formatMessage(i.deletedCount,{count:a.length}));let c=o.length-s.length;c>0&&n(r.formatMessage(i.deleteFailedCount,{count:c})'), 1);
  const rows = chatsPageRows(sessions, { metadata });
  const byId = new Map(rows.map(row => [row.ref.id, row]));
  const calls = [];
  const outcome = await deleteChats(['a', 'b', 'gone'], async session => {
    calls.push(session.id);
    if (session.id === 'b') return false;
    if (session.id === 'gone') throw new Error('Unknown session.');
    return true;
  }, byId);
  assert.deepEqual(calls, ['a', 'b', 'gone']);
  assert.equal(calls.length, 3);
  assert.deepEqual(outcome, { deleted: ['a'], notDeleted: ['b', 'gone'], explained: ['b'] });
  assert.deepEqual(chatDeleteOutcomeToasts(outcome, { intl, messages }), [
    { message: '1 chat deleted', variant: 'neutral' }, { message: 'Failed to delete 1 chat. You can try again.', variant: 'danger' }]);
  // main.jsx wires onDelete to sessionAction("delete", session) for the chat page; that case calls thread/delete.
  const main = src('src/main.jsx');
  assert.match(main, /<SourceChatsPage [^]*?onDelete=\{session => sessionAction\("delete", session\)\}/);
  assert.equal(count(main, 'perform: () => rpc("thread/delete", { threadId: target.id })'), 1);
});

test('hrefs: a chat row links to its local chat', () => {
  assert.equal(chatsPageHref('a b'), '#chat-session/a%20b');
  assert.equal(chatIdFromPageHref('#chat-session/a%20b'), 'a b');
  assert.equal(chatIdFromPageHref('#code-session/a'), null);
});

const props = { sessions, metadata, onDelete: () => true, onSessionMenu: () => {}, onOpen: () => {}, onNew: () => {} };
test('page: q\'s frame (title, Filter by, search, Select, New) over the chat rows', () => {
  assert.equal(count(page, 'contentGap:T,banner:e,title:_e,tabs:D,search:ht,status:o,iconActions:Ae,actions:j,titleActions:re,primaryActionCompactIcon:"Add",primaryAction:he'), 1);
  assert.equal(count(page, '{key:"filter",icon:"Filter",label:co,pressed:uo,items:lo}'), 1);
  assert.equal(count(page, 'variant:"primary",href:t?we:"/new",className:"df-link-card"'), 1);
  const html = render(Host.SourceChatsPage, props);
  assert.match(html, />Chats</);
  assert.match(html, /<button[^>]*aria-label="Search your activity"/);
  assert.match(html, /aria-label="Filter by"/);
  assert.match(html, /<button[^>]*data-cds="Button"[^>]*>(?:(?!<\/button>).)*>Select<\/span><\/button>/);
  // was: "New chat"; q says "New" for every kind.
  assert.match(html, /class="[^"]*df-link-card[^"]*"[^>]*>(?:(?!<\/button>).)*New</);
  assert.doesNotMatch(html, /New chat|New task/);
  // The archived chat waits for its filter; Cowork and Code sessions are not listed.
  assert.match(html, /aria-label="Select Trip planning"/);
  for (const name of ['Recipe ideas', 'Trip cowork task', 'Trip code session']) assert.equal(count(html, name), 0, name);
  assert.match(html, /href="#chat-session\/a"/);
  assert.match(html, /aria-label="More options for Trip planning"/);
  // Ii: the kind is only read out. was: 3.6556.2 Ee `flex min-h-8 items-center justify-between gap-md`.
  assert.match(html, /<div class="[^"]*flex min-h-9 items-center gap-3[^"]*">/);
  assert.match(html, /<span class="sr-only">Chat<\/span>/);
  assert.equal(count(html, 'text-muted'), 0, 'the live row and date take text-secondary');
});

test('page: with Cowork offered it is "Chats and tasks" over both kinds', () => {
  const html = render(Host.SourceChatsPage, { ...props, merged: true });
  assert.match(html, />Chats and tasks</);
  assert.match(html, /data-surface="cowork"/);
  assert.match(html, /Trip cowork task/);
  assert.match(html, /<span class="sr-only">Task<\/span>/);
  assert.doesNotMatch(html, /Trip code session/);
  const tasks = render(Host.SourceChatsPage, { ...props, merged: true, initialFilter: 'cowork' });
  assert.match(tasks, /Trip cowork task/);
  assert.doesNotMatch(tasks, /Trip planning/);
});

test('page: the empty states follow Fi; the Archived badge shows on what a search over All turns up', () => {
  assert.equal(count(page, 'x(k,"No activity yet.","NSk1hl")'), 1);
  const empty = render(Host.SourceChatsPage, { sessions: [], metadata });
  assert.match(empty, /No activity yet\./);
  assert.doesNotMatch(empty, />Select<\/span>/);
  const archived = render(Host.SourceChatsPage, { sessions, metadata, initialFilter: 'archived' });
  assert.match(archived, /Recipe ideas/);
  assert.doesNotMatch(archived, /Trip planning/);
  assert.match(render(Host.SourceChatsPage, { sessions: [], metadata, initialFilter: 'archived' }), /Nothing archived yet\./);
  assert.match(render(Host.SourceChatsPage, { sessions, metadata, initialQuery: 'zzz' }), /Nothing matches “zzz”/);
  const old = [{ id: 'c', name: 'Trip cowork task', updatedAt: 1, archived: true }];
  const found = render(Host.SourceChatsPage, { sessions: old, metadata, merged: true, initialQuery: 'trip' });
  assert.match(found, /<span class="font-semibold text-primary">Trip<\/span><span> cowork task<\/span>/);
  assert.match(found, />Archived</);
});

test('page source: the selection bar is q\'s, and the project picker hands its popup a render function', () => {
  for (const needle of ['g(v,"Exit selection","6Gx7Qz")', 'm(k,"{count} selected","NKPfmmHQdx",{count:Pa})', 'x(k,"Select all","94Fg25VD0N")', 'x(k,"Deselect all","Spd88H")'])
    assert.equal(count(page, needle), 1, needle);
  for (const id of ['recents-bulk-pin', 'recents-bulk-unpin', 'recents-bulk-mark-read', 'recents-bulk-mark-unread', 'recents-bulk-add-to-project', 'recents-bulk-archive', 'recents-bulk-delete']) {
    assert.equal(count(actions, `"${id}"`), 1, id);
    assert.ok(count(src('src/source-chats-page.jsx'), id) >= 1, id);
  }
  // 4.16336.0 shared-frame PD calls its children with the query even while the popup is closed: an element there took the
  // whole window down on Select.
  assert.match(src('src/source-chats-page.jsx'), /<CdsDropdown\.SearchablePopup [^\n]*>\n\s*\{query => \{/);
});

test('copy: each string is the live one under its id, and zh-CN has it', () => {
  const chunks = [page, actions, live('c06cf45c0-DCXaXfuR.js'), live('c64b53422-D_yxVRbs.js'), ...fs.readdirSync(liveSource).filter(name => /^shared-\d+-/.test(name)).map(live)];
  const spelled = text => JSON.stringify(text).replace(/[\u0080-\uffff]/g, char => `\\u${char.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0')}`);
  for (const [key, { defaultMessage, id }] of Object.entries(CHATS_PAGE_MESSAGES)) {
    assert.ok(zh[defaultMessage], `zh-CN ${key}`);
    if (id && !chunks.some(text => text.includes(`${spelled(defaultMessage)},"${id}`))) assert.equal(enUS[Object.keys(enUS).find(full => full.startsWith(id))], defaultMessage, key);
  }
  assert.equal(CHATS_ANNOUNCE_DELAY_MS, 500);
  assert.equal(CHATS_ANNOUNCE_CLEAR_MS, 4000);
  assert.equal(count(page, 'setTimeout(()=>r({search:e,words:i}),500)'), 1);
  assert.equal(count(page, 'setTimeout(()=>r({search:n.search,words:""}),4e3)'), 1);
});

test('S5: the Chat palette searches "Search chats and projects" (c2771e1f6), the sidebar field reads "Search" (shared-21 Hz)', async () => {
  assert.equal(count(palette, 'N.formatMessage({defaultMessage:"Search chats and projects",id:"XF3P/8YpTI"})'), 1);
  assert.equal(count(shared21, 'u("span",{"data-row-label":"",className:"min-w-0 flex-1 truncate",children:u(xf,{defaultMessage:"Search",id:"xmcVZ0BU63"})})'), 1);
  const { palettePlaceholder } = await server.ssrLoadModule('/src/sidebar-palette-model.mjs');
  assert.equal(palettePlaceholder('search', { surface: 'chat' }), 'Search chats and projects');
  assert.equal(palettePlaceholder('search', { surface: 'code' }), 'Search sessions and projects');
});

test('main.jsx: the sessions section has a Chat branch and the Chat sidebar gets View all (shared-21 nX: /chats off Code)', () => {
  assert.equal(count(shared21, 'var tX="/chats";function nX(e,t,n){let r=e==="code"?t:tX;'), 1);
  const main = src('src/main.jsx');
  // w13-close-chat-surface (E74): the Cowork rail views all too, and the page serves Chat and Cowork (merged when Cowork is
  // listed; tests/w13-close-chat-surface.test.mjs).
  assert.equal(count(main, 'onViewAllSessions={mode === "code" || mode === "chat" || mode === "cowork" ? showSessionsPage : undefined'), 1);
  assert.equal(count(main, "section === 'sessions' && (mode === 'chat' || mode === 'cowork') ? <SourceChatsPage "), 1);
  assert.equal(count(main, 'import { SourceChatsPage } from "./source-chats-page.jsx";'), 1);
});

test('sidebar: the Chat Recents list ends with shared-21 pX "View all", which opens the Chats page (review fix)', () => {
  // shared-21 pX / lX / sX (rX = Np + mp + row classes) and shared-18 Ss (bk) / Ds (vk = _k + hit-row-main).
  assert.equal(count(shared21, 'lX=bf({viewAll:{defaultMessage:"View all",id:"pFK6bJU0EM"}})'), 1);
  assert.equal(count(shared21, 'let o=`label:viewall:${r??"recents"}`'), 1);
  assert.equal(count(shared21, 'u("button",{type:"button",...fX,onClickCapture:uX,onClick:t,"data-row":"","data-roving-item":"",className:sX,children:s})'), 1);
  assert.equal(enUS.pFK6bJU0EM, 'View all');
  const shared18 = read('shared-18-D3y8YMFN.js');
  const bk = shared18.match(/bk="([^"]+)"/)[1], hk = shared18.match(/_k="([^"]+)"/)[1];
  assert.ok(shared18.includes('vk=`${_k} hit-row-main`'));
  assert.ok(/Ds as mp/.test(shared21) && /Ss as Np/.test(shared21));
  const rest = shared21.match(/rX=Np\+" "\+mp\+"([^"]+)"/)[1], pad = shared21.match(/sX=rX\+"([^"]+)"/)[1];
  const official = `${bk} ${hk} hit-row-main${rest}${pad}`;
  // shared-22 LT: the last bucket's appendRow is pX when onViewAll is set (off Code).
  assert.equal(count(read('shared-22-Bwn3sJTG.js'), 'o(Ib,{onViewAll:a,headerViewAll:D!==null,bucketKey:y})'), 1);
  const thread = (id, updatedAt) => ({ id, name: `Chat ${id}`, preview: '', createdAt: updatedAt, updatedAt });
  const props = { sessions: [thread('a', now / 1000 - 60), thread('b', now / 1000 - 9 * 86400)], knownFolders: [], mode: 'chat', onMode() {} };
  const views = [];
  const html = renderServerMarkup(React.createElement(Sidebar.SourceSidebar, { ...props, onViewAllSessions: (...args) => views.push(args) }));
  const rows = [...html.matchAll(/<div class="df-drag-shiftable" data-drag-key="label:viewall:([^"]+)"[^>]*><button type="button" data-row="" data-roving-item="" class="([^"]+)">View all<\/button><\/div>/g)];
  assert.equal(rows.length, 1, 'one View all row');
  assert.equal(rows[0][2], official, 'sX classes verbatim');
  // It closes the last bucket's rows: no session row follows it.
  assert.ok(!html.slice(html.indexOf('label:viewall:')).includes('data-row-main-button'));
  // No callback (Cowork today), or the Code list (its sections carry View all in their menu): no row.
  assert.ok(!renderServerMarkup(React.createElement(Sidebar.SourceSidebar, props)).includes('label:viewall:'));
  // The click opens the Chats page with no archived-only argument (main.jsx: showSessionsPage → section "sessions").
  const row = Sidebar.SourceSidebarViewAllRow({ bucketKey: 'older', onViewAll: (...args) => views.push(args) });
  row.props.children.props.onClick({});
  assert.deepEqual(views, [[]]);
  assert.equal(row.props['data-drag-key'], 'label:viewall:older');
  const sidebar = src('src/source-sidebar.jsx');
  assert.equal(count(sidebar, 'const viewAllGroupKey = !sectionsModel && mode !== "code" && onViewAllSessions ? displayed.filter((group) => group.kind !== "pinned").at(-1)?.key : undefined;'), 1);
});
