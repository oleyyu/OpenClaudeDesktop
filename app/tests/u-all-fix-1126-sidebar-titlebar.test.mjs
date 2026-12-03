// U-ALL-FIX-1126 sidebar-titlebar lane (analysis/chat-cowork-1to1-20261126/DECISIONS.md Q3 / Q4 / Q5 / new item 6):
// the hub-look host answer, the Cowork title menu rows, the account menu padding, the chatIn3p boot answer.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  HUB_LOOK_ACCOUNT_FEATURES, HUB_LOOK_GROWTHBOOK, hubLookFlag, hubLookGrowthBookClient, installHubLookAccountFeatures,
} from '../src/frame-sidebar-hub-look.mjs';
import { COWORK_TITLE_ARCHIVE_MESSAGES, coworkTitleMenuEntries, coworkTitleOpenInRows } from '../src/source-titlebar-cowork-menu-model.mjs';
import { chatTitleMenuEntries } from '../src/chat-starred-model.mjs';

const root = path.resolve(import.meta.dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

test('Q5: the hub look answers exactly the two GrowthBook features and marble_heron', () => {
  assert.deepEqual(Object.keys(HUB_LOOK_GROWTHBOOK).sort(), ['__gb__1174351393', '__gb__2436273311']);
  assert.equal(hubLookFlag('__gb__2436273311'), true);
  assert.equal(hubLookFlag('1174351393'), true);
  assert.equal(hubLookFlag('__gb__4201401477'), undefined);
  assert.equal(hubLookFlag(undefined), undefined);
  const payload = hubLookGrowthBookClient.getFeatures();
  assert.deepEqual(payload['2436273311'], { defaultValue: true });
  assert.deepEqual(payload['1174351393'], { defaultValue: true });
  assert.equal(Object.keys(payload).length, 2);
  assert.deepEqual(HUB_LOOK_ACCOUNT_FEATURES, [{ feature: 'chat', status: 'available' }, { feature: 'marble_heron', status: 'available' }]);
});

test('Q5: the account features document is written once, and never over a written one', () => {
  let state = { data: undefined };
  const store = { getState: () => state, setState: (next) => { state = { ...state, ...next }; } };
  assert.equal(installHubLookAccountFeatures(store, 7), true);
  assert.deepEqual(state, { data: { features: HUB_LOOK_ACCOUNT_FEATURES }, fresh: true, settled: true, updatedAt: 7 });
  assert.equal(installHubLookAccountFeatures(store, 8), false);
  assert.equal(state.updatedAt, 7);
  assert.equal(installHubLookAccountFeatures(null), false);
});

test('Q5: the nav host routes the hub look through the official inputs', () => {
  const src = read('src/frame-sidebar-nav-host.jsx');
  assert.match(src, /useGrowthBook: \["gate", \(\) => hubLookGrowthBookClient\]/);
  assert.match(src, /installHubLookAccountFeatures\(officialAccountFeaturesStore\)/);
  assert.match(read('src/frame-sidebar-host.jsx'), /hubLookFlag\(/);
});

test('Q3: chatIn3p is supported at boot and Chat sessions carry sessionType "chat"', () => {
  assert.match(read('electron/preload.cjs'), /exposeInMainWorld\("desktopBootFeatures", \{ chatIn3p: \{ status: "supported" \} \}\)/);
  assert.match(read('src/frame-sidebar-nav-host.jsx'), /meta\?\.surface === "chat" \? \{ sessionType: "chat" \} : \{\}/);
});

test('new#6: the Cowork title menu is fm with Archive (or Unarchive) ahead of Delete', () => {
  const keys = (entries) => entries.map((entry) => entry.key);
  assert.deepEqual(keys(coworkTitleMenuEntries()),
    ['schedule', 'turn-into-skill', 'commands-after', 'star', 'rename', 'lifecycle-before', 'archive', 'delete']);
  const archive = coworkTitleMenuEntries().find((entry) => entry.key === 'archive');
  assert.deepEqual(archive, { kind: 'item', key: 'archive', testId: 'archive-session-trigger', icon: 'Archive', shortcut: 'a',
    message: COWORK_TITLE_ARCHIVE_MESSAGES.archive, action: 'archive' });
  assert.deepEqual(COWORK_TITLE_ARCHIVE_MESSAGES.archive, { defaultMessage: 'Archive', id: 'NOMnBofwOT' });
  const unarchive = coworkTitleMenuEntries({ archived: true, unarchiving: true }).find((entry) => entry.key === 'unarchive');
  assert.equal(unarchive.shortcut, undefined);
  assert.equal(unarchive.disabled, true);
  assert.equal(unarchive.testId, 'unarchive-session-trigger');
  // No Delete offered: the lifecycle separator still leads the archive row.
  assert.deepEqual(keys(coworkTitleMenuEntries({ canDelete: false })).slice(-2), ['lifecycle-before', 'archive']);
  // canArchive false is the Chat list itself.
  assert.deepEqual(coworkTitleMenuEntries({ canArchive: false }), chatTitleMenuEntries());
});

test('new#6: the host Open in rows: New window, a separator, editors, Terminal, Finder', () => {
  const calls = [];
  const rows = coworkTitleOpenInRows({ session: { id: 's', cwd: '/tmp/x' }, editors: [{ type: 'vscode', name: 'VS Code' }],
    windowActions: { onOpenWindow: (s) => calls.push(['window', s.id]) }, act: (...args) => calls.push(args) });
  assert.deepEqual(rows.map((row) => row.key), ['window', 'separator', 'editor:vscode', 'terminal', 'finder']);
  rows[0].run(); rows[2].run(); rows[4].run();
  assert.deepEqual(calls, [['window', 's'], ['open-in-editor', { type: 'vscode' }], ['reveal-folder']]);
  assert.deepEqual(coworkTitleOpenInRows({ session: { id: 's' }, act: () => {} }), []);
});

test('new#6: main.jsx gives a Cowork title the CDS title menu and keeps the host rows after the official group', () => {
  const main = read('src/main.jsx');
  assert.match(main, /titleMenu=\{\(mode === "chat" \|\| mode === "cowork"\) && session \?/);
  assert.match(main, /if \(mode === "cowork"\) \{[\s\S]{0,400}<SourceCoworkTitleMenu/);
  assert.match(read('src/source-titlebar.jsx'), /titleMenuSurface = surface === "code" \|\| surface === "chat" \|\| surface === "cowork"/);
  const menu = read('src/source-titlebar-cowork-menu.jsx');
  assert.match(menu, /<CdsDropdown\.Separator \/>\s*<CdsDropdown\.Group data-host-boundary="cowork-title">/);
});

test('Q4: the account menu padding follows shared-19 Ph and reaches the Learn more submenu', async () => {
  const src = read('src/frame-sidebar-host.jsx');
  const body = src.slice(src.indexOf('export function accountMenuCollisionTop'), src.indexOf('\n}', src.indexOf('export function accountMenuCollisionTop')) + 2);
  const accountMenuCollisionTop = new Function(`${body.replace('export ', '')}; return accountMenuCollisionTop;`)();
  assert.equal(accountMenuCollisionTop({ needsTrafficLightPadding: true }), 45);
  assert.equal(accountMenuCollisionTop({ windowsOrLinux: true }), 36);
  assert.equal(accountMenuCollisionTop({ windowsOrLinux: true, incognito: true }), 45);
  assert.equal(accountMenuCollisionTop({}), 0);
  assert.match(src, /collisionAvoidance=\{ACCOUNT_SUBMENU_COLLISION_AVOIDANCE\} collisionPadding=\{collisionPadding\}/);
  assert.match(src, /ACCOUNT_SUBMENU_COLLISION_AVOIDANCE = Object\.freeze\(\{ side: "shift" \}\)/);
  assert.match(read('src/main.jsx'), /<AccountSubmenuPopup className="min-w-\[208px\]">/);
});

test('the dead .st-toolbar .st-title rules are gone from source-titlebar.css', () => {
  assert.doesNotMatch(read('src/source-titlebar.css'), /\.st-toolbar \.st-title\s*[{:]/);
});

// ---- fix2 (U-ALL-FIX-1126 second pass) ----
test('fix2 finding 1: the nav reads the account features document through shared-0 D0 (chatSurfaceAllowed)', () => {
  const src = read('src/frame-sidebar-nav-host.jsx');
  assert.match(src, /useManagedConfig: \["host", useAccountFeaturesDocument\]/);
  assert.match(src, /useSyncExternalStore\(officialAccountFeaturesStore\.subscribe, readAccountFeatures, readAccountFeatures\)/);
  assert.doesNotMatch(src, /NO_MANAGED_CONFIG/);
  assert.ok(HUB_LOOK_ACCOUNT_FEATURES.some((entry) => entry.feature === 'chat' && entry.status === 'available'));
});

test('fix2 Q5: the Cowork Scheduled destination inputs (yukon_silver_clocks, the Cowork support status)', async () => {
  const hub = await import('../src/frame-sidebar-hub-look.mjs');
  assert.equal(hub.hubLookFlag('yukon_silver_clocks'), true);
  assert.equal(hub.hubLookFlag('__gb__3353525254'), true);
  assert.equal(hub.hubLookFlag('chilling_sloth_clocks'), undefined);
  assert.deepEqual({ ...hub.HOST_COWORK_STATUS }, { loading: false, considerEnabledForNonUI: true, featureGateEnabled: true, status: 'supported',
    unsupportedCode: undefined, localizedUnsupportedStringFromDesktop: undefined });
  assert.match(read('src/frame-sidebar-nav-body.jsx'), /<CoworkSupportStatusContext\.Provider value=\{HOST_COWORK_STATUS\}><HubSidebarFirstLook>/);
});

test('fix2 Q2: a Chat title is $ie (session-title-split, session copy)', () => {
  const src = read('src/source-titlebar.jsx');
  assert.match(src, /const titleSplitKind = "session";/);
  assert.match(src, /aria-label=\{t\("Session name"\)\}/);
  assert.doesNotMatch(src, /rename chat", \{ name: title \}/);
});

test('fix2 Q16: palette session glyphs and the send row follow c01b6d4ec / c2771e1f6', async () => {
  const palette = read('src/source-sidebar-palette.jsx');
  assert.match(palette, /meta\?\.surface === "chat" \? "ChatSimple" : meta\?\.surface === "cowork" \? "Tasks" : "Code"/);
  assert.match(palette, /if \(surface === "chat"\) return \{ label: "New chat", icon: "ChatAdd" \};/);
  assert.match(palette, /if \(surface === "cowork"\) return \{ label: "New task", icon: "Tasks" \};/);
  assert.match(palette, /<Glyph name=\{paletteSessionGlyph\(metadata\[session\.id\]\)\} dot=\{dot\} \/>/);
});

test('fix2 read state: the host metadata reaches the official Cowork readState (shared-2 XH), and a read goes back', async () => {
  const { coworkReadState, readStateMarkedRead, readStateUnread } = await import('../src/frame-sidebar-read-state.mjs');
  const first = coworkReadState({ 'cw-rich': { unread: true }, a: { unread: true, explicitUnread: true }, b: { unread: false } }, null, 100);
  assert.deepEqual(first, { initializedAt: 100, sessions: { 'cw-rich': 0, a: 0 }, explicitUnread: { a: true } });
  assert.equal(readStateUnread(first, 'cw-rich'), true);
  assert.equal(readStateUnread(first, 'b'), false);
  assert.equal(coworkReadState({ 'cw-rich': { unread: true }, a: { unread: true, explicitUnread: true } }, first, 200), first);
  const afterRead = coworkReadState({ a: { unread: true } }, first, 300);
  assert.deepEqual(afterRead, { initializedAt: 100, sessions: { 'cw-rich': 300, a: 0 }, explicitUnread: {} });
  // shared-2 VH (mark read): the watermark moves to now and explicitUnread drops the id
  assert.deepEqual(readStateMarkedRead(first, { ...first, sessions: { ...first.sessions, 'cw-rich': 500 } }), ['cw-rich']);
  assert.deepEqual(readStateMarkedRead(first, first), []);
  assert.deepEqual(readStateMarkedRead(null, first), []);
  // readOnly (after a write the host did not make): clears a watermark 0 the metadata has read, never re-adds one
  const marked = { ...first, sessions: { ...first.sessions, 'cw-rich': 500 } };
  assert.equal(coworkReadState({ 'cw-rich': { unread: true }, a: { unread: true, explicitUnread: true } }, marked, 600, { readOnly: true }), marked);
  assert.deepEqual(coworkReadState({}, first, 700, { readOnly: true }), { initializedAt: 100, sessions: { 'cw-rich': 700, a: 700 }, explicitUnread: {} });
  assert.equal(coworkReadState({}, null, 700, { readOnly: true }), null);
  assert.match(read('src/frame-sidebar-nav-host.jsx'), /if \(mirroredMetadata\) syncCoworkReadState\(mirroredMetadata, \{ readOnly: true \}\);/);
  const host = read('src/frame-sidebar-nav-host.jsx');
  assert.match(host, /syncUnread\(value\.sessionMetadata\); syncCoworkReadState\(value\.sessionMetadata\);/);
  assert.match(host, /store_shared2_wH as officialCoworkReadStore/);
  assert.match(host, /unread: meta\?\.unread === true,/);
});
