// ui-display-bugcheck-20261210 D-07 (g6-sidebar-toggle). In a narrow window, hovering the titlebar "Show sidebar" trigger opened
// the peek card and the click that followed closed it again; View › Hide/Show Sidebar always read "Hide Sidebar" there.
// 1. The official usePeekHover (shared-140 Km) arms sidebar-layout's private km when the hover opens the peek, and the sliced
//    trigger fO's onClick `ip(e.detail) || i()` (Am) swallows the next pointer click while narrow. The host's peekHover
//    answered Km without arming km, so the click ran toggleCollapsed (closes a narrow peek). It now arms km through Bm.
// 2. The official zR reports {enabled, open: !FS} to the menu (RR → reportSidebarMenuState); the host slot was a no-op and
//    main.cjs labelled the item from the stored preference only. The host now reports "sidebar-menu-state" and main.cjs labels
//    the item from the focused main window's report (app-menu.cjs sidebarMenuState / sidebarMenuOpen).
// Real modules through Vite SSR (the official store and the sliced sidebar-layout are the ones the GUI links).
import './support/official-dom-at-load.mjs';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import appMenu from '../electron/app-menu.cjs';
import { setLocale } from '../electron/i18n/index.mjs';

const app = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let server, Host, Layout, Y;
before(async () => {
  server = await createServer({ configFile: false, root: app, plugins: [react()], server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom', logLevel: 'error' });
  Host = await server.ssrLoadModule('/src/frame-sidebar-host.jsx');
  Layout = await server.ssrLoadModule('/src/generated/frame-sidebar/sidebar-layout.mjs');
  Y = (await server.ssrLoadModule('/src/cds-core.mjs')).store_shared92_Y;
});
after(async () => { await server?.close(); });

const trigger = { id: '', contains: () => true };
const enter = (currentTarget = trigger, pointerType = 'mouse') => Host.peekHover.onEnter({ pointerType, currentTarget, target: {} });
function narrowClosed() {
  const frame = Y.getState();
  frame.setIsNarrowViewport(true);
  if (Y.getState().hovering) Y.getState().setHovering(false);
  Layout.Am(1); // drop any km left from an earlier case
  assert.equal(Y.getState().hovering, false);
}

test('D-07: a hover-opened narrow peek survives the click on the trigger (Am swallows it once), as the official Km', () => {
  narrowClosed();
  enter();
  assert.equal(Y.getState().hovering, true, 'the hover opens the peek');
  // fO onClick: `ip(e.detail) || i()` with a pointer click (detail 1)
  assert.equal(Layout.Am(1), true, 'the click after the hover is swallowed: toggleCollapsed does not run');
  assert.equal(Y.getState().hovering, true);
  assert.equal(Layout.Am(1), false, 'only once: the second click toggles (closes) the peek');
  Y.getState().toggleCollapsed();
  assert.equal(Y.getState().hovering, false);
});

test('D-07: a keyboard press (detail 0) and a non-mouse enter are not swallowed; entering the card disarms km', () => {
  narrowClosed();
  enter();
  assert.equal(Layout.Am(0), false, 'Enter / Space on the trigger (detail 0) still toggles');
  Layout.Am(1);
  narrowClosed();
  enter(trigger, 'touch');
  assert.equal(Layout.Am(1), false, 'a touch enter does not arm km');
  narrowClosed();
  enter();
  enter({ id: 'frame-peek-popover', contains: () => true }); // the pointer moved into the card
  assert.equal(Y.getState().hovering, true);
  assert.equal(Layout.Am(1), false, 'after the card was entered, the next trigger click toggles');
});

test('D-07: the zR slot reports sidebar-menu-state; unmount reports closed', () => {
  const calls = [];
  const previous = globalThis.window;
  globalThis.window = { desktop: { call: (kind, payload) => { calls.push([kind, payload]); return Promise.resolve(); } } };
  try {
    Host.reportSidebarMenuState(true, false);
    Host.reportSidebarMenuState(false, false);
  } finally { if (previous === undefined) delete globalThis.window; else globalThis.window = previous; }
  assert.deepEqual(calls, [['sidebar-menu-state', { enabled: true, open: false }], ['sidebar-menu-state', { enabled: false, open: false }]]);
  const host = fs.readFileSync(path.join(app, 'src/frame-sidebar-host.jsx'), 'utf8');
  assert.match(host, /useNativeSidebarMenuToggle: \["host", useSidebarMenuReport\]/);
  assert.match(host, /useEffect\(\(\) => \(\) => reportSidebarMenuState\(false, false\), \[\]\)/);
});

test('D-07: View › Hide/Show Sidebar follows the report (narrow / peek → Show), the preference only before a report', () => {
  const { sidebarMenuState, sidebarMenuOpen, appMenuTemplate } = appMenu;
  assert.equal(sidebarMenuState(null), null);
  assert.deepEqual(sidebarMenuState({ enabled: true, open: true }), { enabled: true, open: true });
  assert.deepEqual(sidebarMenuState({ enabled: false, open: true }), { enabled: false, open: false });
  // narrow window, preference "expanded": the report says closed
  assert.equal(sidebarMenuOpen(sidebarMenuState({ enabled: true, open: false }), false), false);
  assert.equal(sidebarMenuOpen(sidebarMenuState({ enabled: true, open: true }), true), true);
  assert.equal(sidebarMenuOpen(null, false), true);
  assert.equal(sidebarMenuOpen(null, true), false);
  const label = (sidebarOpen) => appMenuTemplate({ sidebarOpen, emit: () => {} }).find((m) => m.label === 'View' || m.label === '显示' || m.label === '视图')
    ?.submenu.find((item) => /Sidebar|边栏/.test(item.label ?? ''))?.label;
  try {
    setLocale('en-US');
    assert.equal(label(sidebarMenuOpen(sidebarMenuState({ enabled: true, open: false }), false)), 'Show Sidebar');
    assert.equal(label(sidebarMenuOpen(sidebarMenuState({ enabled: true, open: true }), false)), 'Hide Sidebar');
    setLocale('zh-CN');
    assert.equal(label(sidebarMenuOpen(sidebarMenuState({ enabled: true, open: false }), false)), '显示侧边栏');
    assert.equal(label(sidebarMenuOpen(sidebarMenuState({ enabled: true, open: true }), false)), '隐藏侧边栏');
  } finally { setLocale('en-US'); }
  const main = fs.readFileSync(path.join(app, 'electron/main.cjs'), 'utf8');
  assert.match(main, /sidebarOpen: sidebarMenuOpen\(sidebarMenu, config\?\.sidebarCollapsed\)/);
  assert.match(main, /case "sidebar-menu-state": return setSidebarMenuState\(p, windowRegistry\.windowForSender\(e\.sender\)\);/);
  assert.match(main, /sidebarMenu = windowRegistry\.getState\(window, "sidebar"\) \?\? null;/);
});
