// Quick Entry on 0.1 (electron/quick-entry, ported from 0.3 by way of the 0.2 port): the hand-written page after the
// official 2.31226.0 web Quick Entry, the window's rules (official QUICK_ENTRY window: requestDismiss / requestSkooch),
// the 0.1 switch (Settings › General › Quick Entry, off by default) that gates the shortcut and the menu bar click,
// the renderer's delivery through the composer and the wiring in main.cjs / main.jsx.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import { createRequire } from 'node:module';
import * as i18n from '../electron/i18n/index.mjs';
import { quickEntryComposerFree, quickEntryLeftDraft, quickEntryReady, quickEntryRequest, quickEntryWaitLeft, QUICK_ENTRY_WAIT_MS } from '../src/quick-entry-model.mjs';

const require = createRequire(import.meta.url);
const { quickEntryPage, WIDTH, HEIGHT, FONTS, SCRIPT } = require('../electron/quick-entry/page.cjs');
const { createQuickEntry, openPosition, skoochPosition, targetMenuTemplate, sendable } = require('../electron/quick-entry/window.cjs');
const { createMenuBar } = require('../electron/menu-bar.cjs');
const { createQuickEntryHost, quickEntryAccelerator, acceleratorLabel } = require('../electron/quick-entry/host.cjs');
const { desktopPatch, desktopPreferences } = require('../electron/desktop-settings.cjs');
const root = path.resolve(import.meta.dirname, '..');
const officialPage = path.resolve(root, '../reference/installed-2.31226.0-20261012/asar/.vite/renderer/quick_window/quick-window.html');

test('the page draws the 2.31226.0 quick window markup and sheet values, then the target and send buttons', () => {
  const page = quickEntryPage({ fontBase: 'file:///app/dist/assets/v1/' });
  assert.match(page, /<div class="container">\n<div class="app-logo"><svg width="18px" height="18px" viewBox="0 0 248 248"/);
  assert.match(page, /<textarea id="prompt-input" placeholder="What can I help you with today\?" maxlength="16384"><\/textarea>/);
  for (const rule of ['background: linear-gradient(#fff, #f5f5faf2)', 'background: linear-gradient(#403f3ef2, #292523)', 'border: 0.5px solid #0003; border-radius: 17px',
    'border-color: #fff3', 'width: 56px; height: 56px', 'font: normal 400 16px/150% var(--font-anthropic-sans)']) assert.ok(page.includes(rule), rule);
  // The official load handler's behaviour: skooch after 750 ms, Enter submits and clears, Escape (keyup) and a click
  // outside dismiss with nothing.
  assert.match(SCRIPT, /requestSkooch\?\.\(container\.scrollWidth, container\.scrollHeight\), 750\)/);
  assert.match(SCRIPT, /event\.key === "Enter" && !event\.shiftKey && !event\.altKey/);
  assert.match(SCRIPT, /const submit = \(\) => \{ quick\?\.requestDismiss\?\.\(input\.value\); input\.value = ""/);
  assert.match(SCRIPT, /addEventListener\("keyup", \(event\) => \{ if \(event\.key === "Escape"\) quick\?\.requestDismiss\?\.\(null\)/);
  assert.match(SCRIPT, /container\.append\(target, send\)/);
  // Fonts load from the app's own copies; without a base there is no @font-face (system fallback).
  for (const name of Object.values(FONTS)) assert.ok(page.includes(`url(file:///app/dist/assets/v1/${name})`));
  assert.ok(!quickEntryPage({}).includes('@font-face'));
  assert.equal(WIDTH, 760);
  assert.equal(HEIGHT, 470);
});

test('the page follows the installed 2.31226.0 quick window it was drawn from', { skip: !fs.existsSync(officialPage) }, () => {
  const html = fs.readFileSync(officialPage, 'utf8');
  for (const part of ['linear-gradient(#fff,#f5f5faf2)', 'linear-gradient(#403f3ef2,#292523)', 'border:.5px solid #0003;border-radius:17px', 'width:56px;height:56px',
    'id="prompt-input"', 'maxlength="16384"', 'fill="#D97757"']) assert.ok(html.includes(part), part);
  const spark = html.match(/<path\s+d="([^"]+)"/)[1];
  assert.ok(quickEntryPage({}).includes(spark), 'the same starburst path');
});

test('the fonts the page names ship with the app', { skip: !fs.existsSync(path.join(root, 'public/assets/v1')) }, () => {
  for (const name of Object.values(FONTS)) assert.ok(fs.existsSync(path.join(root, 'public/assets/v1', name)), name);
});


test('ngi: only a prompt longer than two characters is sent', () => {
  assert.equal(sendable('abc'), true);
  assert.equal(sendable('  ab  '), false);
  assert.equal(sendable(''), false);
  assert.equal(sendable(null), false);
});

test('Qhi / $hi: centred in the primary work area, or back on the saved monitor', () => {
  const primary = { label: 'Built-in', bounds: { x: 0, y: 0, width: 1470, height: 956 }, workArea: { x: 0, y: 38, width: 1470, height: 918 }, workAreaSize: { width: 1470, height: 918 } };
  assert.deepEqual(openPosition(null, [primary], primary), { x: 355, y: 262 });
  const saved = { absolutePointInWorkspace: { x: 100, y: 138 }, monitor: { label: 'Built-in', bounds: { width: 1470, height: 956 }, workArea: { width: 1470, height: 918 } }, relativePointFromMonitor: { x: 100, y: 100 } };
  assert.deepEqual(openPosition(saved, [primary], primary), { x: 100, y: 138 });
  // The monitor is gone: the same relative place on the primary display.
  const other = { ...saved, monitor: { label: 'External', bounds: { width: 2940, height: 1912 }, workArea: { width: 2940, height: 1836 } }, relativePointFromMonitor: { x: 1470, y: 918 } };
  assert.deepEqual(openPosition(other, [primary], primary), { x: 735, y: 38 + 459 });
});

test('requestSkooch moves a container that leaves the work area back inside it', () => {
  const workArea = { x: 0, y: 38, width: 1470, height: 918 };
  assert.equal(skoochPosition([355, 262], workArea, 760, 64), null);
  assert.deepEqual(skoochPosition([355, 900], workArea, 760, 200), { x: 355, y: 956 - 200 - 30 });
  assert.deepEqual(skoochPosition([1000, 262], workArea, 760, 64), { x: 1470 - 760 - 30, y: 262 });
});

test('the target menu: Send to new chat, then Recent and the chats', () => {
  const labels = { sendToNewChat: 'Send to new chat', recent: 'Recent' };
  assert.deepEqual(targetMenuTemplate({ chats: [], target: null, labels }).map((row) => row.label), ['Send to new chat']);
  const chats = [{ chatId: 'a', chatName: 'Alpha' }, { chatId: 'b', chatName: 'Beta' }];
  const rows = targetMenuTemplate({ chats, target: chats[1], labels });
  assert.deepEqual(rows.map((row) => [row.type ?? 'normal', row.label ?? '', row.checked ?? null, row.enabled ?? null]),
    [['checkbox', 'Send to new chat', false, null], ['separator', '', null, null], ['normal', 'Recent', null, false], ['checkbox', 'Alpha', false, null], ['checkbox', 'Beta', true, null]]);
});

function harness({ chats = [], canOpen = () => true } = {}) {
  const submitted = [], saved = [], windows = [], menus = [];
  const handlers = new Map();
  class FakeWindow extends EventEmitter {
    constructor(options) { super(); this.options = options; this.visible = false; this.position = [options.x, options.y]; this.sent = []; windows.push(this);
      this.webContents = { send: (channel, payload) => this.sent.push([channel, payload]), setWindowOpenHandler() {}, on() {}, focus() {} }; }
    isDestroyed() { return false; } isVisible() { return this.visible; }
    show() { this.visible = true; } hide() { if (!this.visible) return; this.visible = false; this.emit('hide'); }
    focus() {} setAlwaysOnTop(...args) { this.onTop = args; } setFullScreenable() {} setHiddenInMissionControl() {} invalidateShadow() {}
    getPosition() { return this.position; } setPosition(x, y) { this.position = [x, y]; }
    loadFile() { queueMicrotask(() => this.emit('ready-to-show')); return Promise.resolve(); }
    destroy() { this.emit('closed'); }
  }
  const display = { label: 'Built-in', bounds: { x: 0, y: 0, width: 1470, height: 956 }, workArea: { x: 0, y: 38, width: 1470, height: 918 }, workAreaSize: { width: 1470, height: 918 } };
  const quickEntry = createQuickEntry({
    BrowserWindow: FakeWindow, screen: { getAllDisplays: () => [display], getPrimaryDisplay: () => display, getDisplayNearestPoint: () => display },
    ipcMain: { handle: (channel, fn) => handlers.set(channel, fn), removeHandler: (channel) => handlers.delete(channel) },
    Menu: { buildFromTemplate: (template) => { const menu = { template, popup: ({ callback }) => { menus.push(menu); menu.close = callback; } }; return menu; } },
    fs: { writeFileSync() {}, unlinkSync() {} }, tmpdir: () => '/tmp', fontBase: 'file:///fonts/', t: (source) => source, locale: () => 'en-US', canOpen,
    getRecentChats: () => chats, getSavedPosition: () => saved.at(-1) ?? null, savePosition: (record) => saved.push(record), submit: (payload) => submitted.push(payload), platform: 'linux', log: {},
  });
  const invoke = (name, ...args) => handlers.get(`quick-entry:${name}`)({ sender: windows[0].webContents }, ...args);
  return { quickEntry, submitted, saved, windows, menus, handlers, invoke };
}
const settle = () => new Promise((resolve) => setImmediate(resolve));

test('the window follows Zhi: a floating panel, toggled, dismissed on blur, its position saved on hide', async () => {
  const h = harness();
  assert.equal(await h.quickEntry.toggle(), true);
  const [window] = h.windows;
  assert.deepEqual({ ...window.options, webPreferences: undefined, x: undefined, y: undefined }, { titleBarStyle: 'hidden', skipTaskbar: true, x: undefined, y: undefined, transparent: true,
    frame: false, hiddenInMissionControl: true, backgroundColor: '#00000000', hasShadow: true, resizable: false, minimizable: false, maximizable: false, type: 'panel', show: false,
    width: 760, height: 470, closable: false, webPreferences: undefined });
  assert.deepEqual(window.options.webPreferences.sandbox, true);
  assert.deepEqual(window.onTop, [true, 'pop-up-menu']);
  assert.equal(window.visible, true);
  assert.deepEqual(window.position, [355, 262]);
  // A second toggle dismisses; nothing is sent.
  assert.equal(await h.quickEntry.toggle(), true);
  assert.equal(window.visible, false);
  assert.equal(h.saved.at(-1).absolutePointInWorkspace.x, 355);
  await h.quickEntry.toggle();
  window.emit('blur');
  await settle();
  assert.equal(window.visible, false);
  assert.deepEqual(h.submitted, []);
  assert.equal(h.windows.length, 1, 'the window is created once and kept');
});

test('Enter sends to a new chat; the target menu sends to a recent chat and resets on hide', async () => {
  const h = harness({ chats: [{ chatId: 't1', chatName: 'First' }, { chatId: 't2', chatName: '' }, { chatId: 't1', chatName: 'dup' }] });
  await h.quickEntry.toggle();
  const [window] = h.windows;
  await h.invoke('requestDismiss', 'hi');
  await settle();
  assert.equal(window.visible, false);
  assert.deepEqual(h.submitted, [], 'a prompt under three characters only hides the bar');
  await h.quickEntry.toggle();
  await h.invoke('requestDismiss', 'hello there');
  await settle();
  assert.deepEqual(h.submitted, [{ text: 'hello there' }]);
  await h.quickEntry.toggle();
  const opened = h.invoke('openTargetMenu', { x: 10, y: 20 });
  const menu = h.menus.at(-1);
  assert.deepEqual(menu.template.map((row) => row.label ?? '-'), ['Send to new chat', '-', 'Recent', 'First', 'Untitled']);
  window.emit('blur');
  await settle();
  assert.equal(window.visible, true, 'the open menu does not dismiss the bar');
  menu.template[4].click();
  menu.close();
  await opened;
  assert.deepEqual((await h.invoke('getState')).target, { chatId: 't2', chatName: 'Untitled' });
  assert.deepEqual(window.sent.at(-1), ['quick-entry:state', await h.invoke('getState')]);
  await h.invoke('requestDismiss', 'and another thing');
  await settle();
  assert.deepEqual(h.submitted.at(-1), { text: 'and another thing', chatId: 't2' });
  assert.equal((await h.invoke('getState')).target, null);
  assert.deepEqual(await h.invoke('getInitialLocale'), { locale: 'en-US', messages: { S3MXlbjkax: 'What can I help you with today?' } });
  // Another web contents is not answered.
  assert.equal(await h.handlers.get('quick-entry:getState')({ sender: {} }), undefined);
});

test('Quick Entry that cannot open reports false, and the menu bar click then shows the app', async () => {
  const h = harness({ canOpen: () => false });
  assert.equal(await h.quickEntry.toggle(), false);
  assert.equal(h.windows.length, 0);
  const shown = [];
  const window = { isDestroyed: () => false, isMinimized: () => false, show: () => shown.push('show'), focus: () => shown.push('focus') };
  class Tray extends EventEmitter { setToolTip() {} isDestroyed() { return false; } destroy() {} }
  const trays = [];
  const bar = (quickEntry) => createMenuBar({ Tray: class extends Tray { constructor() { super(); trays.push(this); } }, Menu: {}, nativeImage: { createFromPath: () => ({}) }, app: { name: 'App' },
    iconPath: '', menuModel: {}, getWindow: () => window, getEnabled: () => true, getAccount: () => null, getClient: () => null, quickEntry });
  bar(() => Promise.resolve(false)).update();
  trays.at(-1).emit('click');
  await settle();
  assert.deepEqual(shown, ['show', 'focus']);
  shown.length = 0;
  bar(() => Promise.resolve(true)).update();
  trays.at(-1).emit('click');
  await settle();
  assert.deepEqual(shown, [], 'Quick Entry took the click');
  bar(undefined).update();
  trays.at(-1).emit('click');
  assert.deepEqual(shown, ['show', 'focus'], 'without Quick Entry the click shows the app at once');
});

test('0.1 switch: off by default; only while it is on are Alt+Space registered and the menu bar click taken', async () => {
  assert.equal(desktopPreferences({}).quickEntryEnabled, false);
  assert.deepEqual(desktopPatch({ quickEntryEnabled: true }), { quickEntryEnabled: true });
  assert.throws(() => desktopPatch({ quickEntryEnabled: 'yes' }), /Invalid desktop setting/);
  assert.equal(quickEntryAccelerator({}, 'darwin'), null, 'off by default');
  assert.equal(quickEntryAccelerator({ quickEntryEnabled: true }, 'darwin'), 'Alt+Space');
  assert.equal(quickEntryAccelerator({ quickEntryEnabled: true }, 'win32'), null, 'Alt+Space is the Windows window menu');
  assert.equal(quickEntryAccelerator({ quickEntryEnabled: true, quickEntryShortcut: 'off' }, 'darwin'), null);
  assert.equal(quickEntryAccelerator({ quickEntryEnabled: true, quickEntryShortcut: { accelerator: 'Control+Space' } }, 'darwin'), 'Control+Space');
  assert.equal(acceleratorLabel('Alt+Space', 'darwin'), '⌥ Space');
  assert.equal(acceleratorLabel('CommandOrControl+Shift+K', 'darwin'), '⌘⇧ K');
  assert.equal(acceleratorLabel('Alt+Space', 'win32'), 'Alt+Space');

  const config = {}, registered = new Map(), shown = [];
  let toggles = 0, hidden = 0, disposed = 0;
  const globalShortcut = { register: (accelerator, fn) => { registered.set(accelerator, fn); return true; }, unregister: (accelerator) => registered.delete(accelerator) };
  const fake = { toggle: async () => { toggles += 1; return true; }, hide: () => { hidden += 1; }, localeChanged() {}, dispose: () => { disposed += 1; }, window: () => 'qe-window' };
  const host = createQuickEntryHost({ globalShortcut, getConfig: () => config, create: () => fake, showApp: () => shown.push('app'), platform: 'darwin', log: {} });
  host.start();
  assert.equal(registered.size, 0, 'no shortcut while the switch is off');
  assert.equal(await host.toggle(), false, 'the menu bar click falls back to the app');
  assert.equal(toggles, 0);
  config.quickEntryEnabled = true;
  host.sync();
  assert.deepEqual([...registered.keys()], ['Alt+Space']);
  assert.equal(await host.toggle(), true);
  registered.get('Alt+Space')();
  await settle();
  assert.equal(toggles, 2);
  assert.equal(host.owns('qe-window'), true);
  config.quickEntryEnabled = false;
  host.sync();
  assert.equal(registered.size, 0, 'turned off: unregistered');
  assert.equal(hidden, 1, 'and a bar left open goes away');
  config.quickEntryEnabled = true;
  host.sync();
  host.dispose();
  assert.equal(registered.size, 0);
  assert.equal(disposed, 1);
  // A taken shortcut is reported, not thrown.
  const warned = [];
  const busy = createQuickEntryHost({ globalShortcut: { register: () => false, unregister() {} }, getConfig: () => ({ quickEntryEnabled: true }), create: () => fake, showApp() {}, platform: 'darwin', log: { warn: (message) => warned.push(message) } });
  busy.start();
  assert.match(warned[0], /Alt\+Space is taken/);
  assert.equal(busy.shortcut(), null);
});

test('Quick Entry copy has zh-CN, with the official zh-Hans placeholder', () => {
  const previous = i18n.getLocale();
  i18n.setLocale('zh-CN');
  try {
    assert.equal(i18n.t('What can I help you with today?'), '今天有什么可以帮您的？');
    for (const source of ['New Chat', 'Send to new chat', 'Recent', 'Send', 'Untitled', 'Keep chatting about...', 'Your Quick Entry message wasn’t sent. Try again.', 'Quick Entry',
      'Message OpenClaude Desktop from anywhere: press {shortcut}, or click its menu bar icon.', 'Message OpenClaude Desktop from anywhere: click its menu bar icon.'])
      assert.notEqual(i18n.t(source), source, source);
  } finally { i18n.setLocale(previous); }
});

test('the renderer delivers a prompt to a new session, or to a recent one once it is open and loaded, through an empty composer', () => {
  assert.equal(quickEntryRequest({ text: 'hi' }), null);
  assert.equal(quickEntryRequest(null), null);
  assert.deepEqual(quickEntryRequest({ text: 'hello', sessionId: '' }, 5), { text: 'hello', sessionId: null, at: 5 });
  const recent = quickEntryRequest({ text: 'hello', sessionId: 't1' }, 5);
  assert.equal(quickEntryReady(recent, { current: null, connected: true }), false, 'its session is not open yet');
  assert.equal(quickEntryReady(recent, { current: 't1', loading: true, connected: true }), false, 'still loading');
  assert.equal(quickEntryReady(recent, { current: 't1', connected: true }), true);
  assert.equal(quickEntryReady(quickEntryRequest({ text: 'hello' }), { current: 't9', connected: true }), false, '0.1: a new session waits for the new-session page');
  assert.equal(quickEntryReady(quickEntryRequest({ text: 'hello' }), { current: null, connected: true }), true);
  assert.equal(quickEntryReady(recent, { current: 't1', connected: false }), false);
  assert.equal(quickEntryReady(recent, { current: 't1', sending: true, connected: true }), false);
  assert.equal(quickEntryWaitLeft({ at: 0 }, 1000), QUICK_ENTRY_WAIT_MS - 1000);
  assert.equal(quickEntryWaitLeft({ at: 0 }, QUICK_ENTRY_WAIT_MS + 5), 0);
  // 0.1's send() sends the composer: only an empty one takes the prompt, so nothing else goes along with it.
  assert.equal(quickEntryComposerFree({ draft: '', attachments: [] }), true);
  assert.equal(quickEntryComposerFree({ draft: '  ', attachments: [] }), true);
  assert.equal(quickEntryComposerFree({ draft: 'half a thought', attachments: [] }), false);
  assert.equal(quickEntryComposerFree({ draft: '', attachments: [{ id: 'a' }] }), false);
  assert.equal(quickEntryLeftDraft('', 'hello'), 'hello');
  assert.equal(quickEntryLeftDraft('half a thought  ', 'hello'), 'half a thought\n\nhello');
  assert.equal(quickEntryLeftDraft('hello', 'hello'), 'hello', 'never doubled');
});

test('main.cjs, main.jsx and Settings wire Quick Entry through the existing paths', () => {
  const main = fs.readFileSync(path.join(root, 'electron/main.cjs'), 'utf8'), app = fs.readFileSync(path.join(root, 'src/main.jsx'), 'utf8');
  const settings = fs.readFileSync(path.join(root, 'src/source-settings.jsx'), 'utf8');
  assert.match(main, /getClient:\(\)=>client,[\s\S]{0,120}quickEntry:\(\)=>quickEntry\.toggle\(\)\}\);\n  menuBar\.update\(\);\n  quickEntry\.start\(\);/);
  assert.match(main, /windowRegistry\.send\(win, \{ kind: "quick-entry-submit", text, \.\.\.\(chatId \? \{ sessionId: chatId \} : \{\}\) \}\);/);
  assert.match(main, /case "quick-entry-toggle": return quickEntry\.toggle\(\);/);
  // The transparent bar keeps its own background when the theme changes.
  assert.match(main, /computerUseOwnOverlay = .*quickEntry\?\.owns\?\.\(window\)/);
  assert.match(main, /!window\.isDestroyed\(\) && !(?:computerUseOwnOverlay|quickEntry\.owns)\(window\)\) window\.setBackgroundColor/);
  assert.match(main, /menuBar\?\.update\(\);\n        quickEntry\.sync\(\);/);
  assert.match(main, /quickEntry\.dispose\(\);/);
  assert.match(main, /installAppMenu\(\); quickEntry\.localeChanged\(\); \}/);
  assert.match(app, /if \(e\.kind === "quick-entry-submit" && side === 0 && !PANE_WINDOW\) quickEntrySubmit\(e\);/);
  assert.match(app, /const quickEntrySubmit = useQuickEntry\(\{ send, navigate,/);
  assert.match(settings, /booleanRow\(QUICK_ENTRY_SETTING,label,description\)\)\(quickEntrySettingCopy\(isMacPlatform\(\)\)\)/);
});
