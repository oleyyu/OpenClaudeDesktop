import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import zh from '../electron/i18n/zh-CN/index.mjs';
import { setLocale } from '../electron/i18n/index.mjs';
import { browserLabel, defaultBrowserName, refreshDefaultBrowserName, resetDefaultBrowserName, subscribeDefaultBrowserName } from '../src/default-browser-name.mjs';
import { messageMenu } from '../src/transcript-context-menu-model.mjs';
import { announcePolite, sidebarToggleAnnouncement, subscribeAnnouncements } from '../src/live-announcer-model.mjs';
import { titlebarSpawnLeadProps, titlebarSpawnSource } from '../src/titlebar-spawn-lead-model.mjs';
import { hoverApprovalDecisions, sessionPendingRequests, sidebarHoverCardState } from '../src/sidebar-hover-card-model.mjs';

// port-v01-shell: shell features ported from 0.3 onto 0.1 (by way of the 0.2 port) — the default browser's name, the
// polite announcer, the titlebar's spawn lead and the Code sidebar's session hover card, drawn with 0.1's own parts.
const app = path.resolve(import.meta.dirname, '..');
const local = file => fs.readFileSync(path.join(app, file), 'utf8');
const require = createRequire(path.join(app, 'package.json'));
const { cleanBrowserName, createDefaultBrowserName, DEFAULT_BROWSER_NAME_CACHE_MS } = require('./electron/default-browser-name.cjs');
require('react-dom').createPortal = children => children;
globalThis.innerWidth = 1200;
globalThis.document ??= { body: { nodeType: 1 }, documentElement: { dataset: {}, getAttribute: () => null } };
const tick = () => new Promise(resolve => setImmediate(resolve));

const command = (id, threadId = 't1', text = 'rm -rf build') => ({ id, method: 'item/commandExecution/requestApproval', params: { threadId, turnId: 'u1', itemId: `i${id}`, command: text, cwd: '/tmp' } });

// ---------------------------------------------------------------- default browser name
test('main: the https handler name loses ".app"; empty, long, url:, .desktop/.exe and path-like names are null', () => {
  assert.equal(cleanBrowserName(' Google Chrome.app '), 'Google Chrome');
  assert.equal(cleanBrowserName('Safari'), 'Safari');
  for (const raw of ['', '   ', 'x'.repeat(41), 'url:foo', 'firefox.desktop', 'chrome.exe', '/Applications/Arc.app', 'a\\b', null, undefined]) assert.equal(cleanBrowserName(raw), null, String(raw));
});

test('main: the name is read at most once per 30 s, and a failing read is null with a warning', () => {
  let now = 1000, reads = 0, warned = 0;
  const read = createDefaultBrowserName({ app: { getApplicationNameForProtocol: () => { reads++; return 'Arc.app'; } }, now: () => now });
  assert.equal(read(), 'Arc'); assert.equal(read(), 'Arc'); assert.equal(reads, 1);
  now += DEFAULT_BROWSER_NAME_CACHE_MS; assert.equal(read(), 'Arc'); assert.equal(reads, 2);
  const failing = createDefaultBrowserName({ app: { getApplicationNameForProtocol: () => { throw new Error('nope'); } }, warn: () => { warned++; } });
  assert.equal(failing(), null); assert.equal(warned, 1);
});

test('renderer: the label is generic until the bridge names a browser; only a change notifies; no overlapping requests', async () => {
  resetDefaultBrowserName();
  assert.equal(browserLabel(), 'Open in default browser');
  let calls = 0, notified = 0;
  const bridge = { call: (action) => { assert.equal(action, 'default-browser-name'); calls++; return Promise.resolve('Safari'); } };
  const unsubscribe = subscribeDefaultBrowserName(() => notified++);
  refreshDefaultBrowserName(bridge); refreshDefaultBrowserName(bridge);
  assert.equal(calls, 1, 'one request at a time');
  await tick();
  assert.equal(defaultBrowserName(), 'Safari'); assert.equal(notified, 1);
  assert.equal(browserLabel(), 'Open in Safari');
  refreshDefaultBrowserName(bridge); await tick();
  assert.equal(notified, 1, 'the same name does not notify');
  refreshDefaultBrowserName({ call: () => Promise.resolve(null) }); await tick();
  assert.equal(browserLabel(), 'Open in default browser'); assert.equal(notified, 2);
  refreshDefaultBrowserName({}); refreshDefaultBrowserName(undefined); // no bridge: nothing
  unsubscribe(); resetDefaultBrowserName();
});

test('the transcript link menu names the browser; zh-CN has both labels', async () => {
  resetDefaultBrowserName();
  const labels = () => messageMenu({ linkHref: 'https://example.com', canOpenInBrowser: true, messageText: 'x' }).filter(entry => entry.id === 'open-link').map(entry => entry.label);
  assert.deepEqual(labels(), ['Open in default browser']);
  refreshDefaultBrowserName({ getDefaultBrowserName: () => 'Firefox' }); await tick();
  assert.deepEqual(labels(), ['Open in Firefox']);
  resetDefaultBrowserName();
  assert.equal(zh['Open in {browserName}'], '在 {browserName} 中打开');
  assert.ok(zh['Open in default browser']);
  // Every place 0.1 offers "Open in default browser" now names the browser, and main answers the call (popouts too).
  // (0.1's preview address bar has no open-in-browser button, so it has nothing to rename.)
  assert.doesNotMatch(local('src/source-preview-address.jsx'), /onOpenExternal|Open in default browser/);
  for (const file of ['src/source-preview-tabs.jsx', 'src/source-preview-link-chooser.jsx']) {
    assert.match(local(file), /useDefaultBrowserLabel/, file);
    assert.doesNotMatch(local(file), /t\('Open in default browser'\)/, file);
  }
  const main = local('electron/main.cjs');
  assert.match(main, /case "default-browser-name": return defaultBrowserName\(\);/);
  assert.match(main, /const POPOUT_ACTIONS = new Set\(\[[^\]]*"default-browser-name"\]\)/);
});

// ---------------------------------------------------------------- polite announcer
test('announcer: empty text is ignored; each announcement counts up; listeners unsubscribe', () => {
  const heard = [];
  const off = subscribeAnnouncements(message => heard.push(message));
  announcePolite(''); announcePolite(undefined);
  announcePolite('One'); announcePolite('One');
  off(); announcePolite('Two');
  assert.deepEqual(heard.map(message => message.text), ['One', 'One']);
  assert.equal(heard[1].count, heard[0].count + 1);
});

test('announcer: ⌘B says "Side navigation shown/hidden" only when it changes what is shown (shared-21 JD)', () => {
  assert.equal(sidebarToggleAnnouncement({ collapsed: false }), 'Side navigation hidden');
  assert.equal(sidebarToggleAnnouncement({ collapsed: true }), 'Side navigation shown');
  // Collapsed but peeking: hiding the peek is not a change of the "shown" state (it was shown, stays… collapsed → shown).
  assert.equal(sidebarToggleAnnouncement({ collapsed: true, hovering: true }), null);
  assert.equal(sidebarToggleAnnouncement({ narrow: true, hovering: false }), 'Side navigation shown');
  assert.equal(sidebarToggleAnnouncement({ narrow: true, hovering: true }), 'Side navigation hidden');
  assert.equal(sidebarToggleAnnouncement({ collapsed: false, mounted: false }), null);
  assert.equal(zh['Side navigation shown'], '侧边导航已显示');
  assert.equal(zh['Side navigation hidden'], '侧边导航已隐藏');
  const main = local('src/main.jsx');
  assert.match(main, /<SourceLiveAnnouncer \/>/);
  assert.match(main, /announcePolite\(sidebarToggleAnnouncement\(/);
});

// ---------------------------------------------------------------- titlebar spawn lead
test('spawn lead: a spawn only with a token; a local origin named after the folder; the pill waits for a title', () => {
  assert.equal(titlebarSpawnSource({ spawnPhase: null, cwd: '/a' }), null);
  assert.equal(titlebarSpawnSource({ spawnPhase: { phase: 'worktree' } }), null);
  const spawn = titlebarSpawnSource({ spawnPhase: { token: 'wt-1', phase: 'worktree' }, cwd: '/Users/me/proj/' });
  assert.deepEqual(spawn, { id: 'wt-1', type: 'local', cwd: '/Users/me/proj/' });
  assert.equal(titlebarSpawnLeadProps({ spawn: null }), null);
  assert.deepEqual(titlebarSpawnLeadProps({ spawn }), { origin: { kind: 'local', label: 'proj' }, title: undefined, bare: false, pill: false });
  assert.equal(titlebarSpawnLeadProps({ spawn, title: 'Fix it' }).pill, true);
  assert.equal(titlebarSpawnLeadProps({ spawn, title: 'Fix it', railMode: true }).pill, false);
  assert.equal(titlebarSpawnLeadProps({ spawn: titlebarSpawnSource({ spawnPhase: { token: 'x' } }), title: 'T' }).pill, false, 'no folder, no pill');
});

// ---------------------------------------------------------------- sidebar hover card model
test('hover card: a session owns its own and its sub-agents\' requests; only an awaiting, unarchived row has a card', () => {
  const state = { approvals: [command(1, 't1'), command(2, 'child'), command(3, 'other')], threadParents: { child: 't1' } };
  assert.deepEqual(sessionPendingRequests(state, 't1').map(request => request.id), [1, 2]);
  assert.deepEqual(sessionPendingRequests(state, 'none'), []);
  assert.deepEqual(sidebarHoverCardState({ requests: [command(1)] }), { awaiting: true, disabled: false });
  assert.deepEqual(sidebarHoverCardState({ requests: [command(1)], archived: true }), { awaiting: false, disabled: true });
  assert.deepEqual(sidebarHoverCardState({ requests: [command(1)], suspended: true }), { awaiting: true, disabled: true });
  assert.deepEqual(sidebarHoverCardState({ requests: [] }), { awaiting: false, disabled: true });
});

test('hover card: Deny / Allow once for a command approval; a question has none', () => {
  assert.deepEqual(hoverApprovalDecisions(command(1)), { deny: { key: 'decline', label: 'Deny' }, allow: { key: 'accept', label: 'Allow once' } });
  assert.equal(hoverApprovalDecisions({ id: 9, method: 'item/tool/requestUserInput', params: { threadId: 't1', questions: [] } }), null);
  assert.equal(hoverApprovalDecisions(null), null);
  assert.equal(hoverApprovalDecisions({ id: 5, method: 'mcpServer/elicitation/request', params: { threadId: 't1', serverName: 's', message: 'm' } }), null);
});

// ---------------------------------------------------------------- SSR: the components
let server, React, render, Lead, Hover;
before(async () => {
  React = require('react');
  render = require('react-dom/server').renderToStaticMarkup;
  const { createServer } = await import('vite'), react = (await import('@vitejs/plugin-react')).default;
  server = await createServer({ configFile: false, root: app, plugins: [react()], server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom', logLevel: 'error' });
  Lead = await server.ssrLoadModule('/src/source-titlebar-spawn-lead.jsx');
  Hover = await server.ssrLoadModule('/src/source-sidebar-hover-card.jsx');
});
after(() => server?.close());

test('SSR spawn lead: status with the sr-only "Loading session", the local glyph and 0.1\'s title skeleton; the pill once titled', () => {
  const spawn = { id: 'wt-1', type: 'local', cwd: '/Users/me/proj' };
  const html = render(React.createElement(Lead.SourceTitlebarSpawnLead, { spawn }));
  assert.match(html, /^<div class="st-lead" data-spawn-lead=""><span role="status" class="st-spawn-lead"><span class="st-visually-hidden">Loading session<\/span><span class="st-origin"><span class="st-origin-glyph" aria-hidden="true">/);
  assert.match(html, /<span class="st-title-skeleton" aria-hidden="true"><\/span>/);
  assert.doesNotMatch(html, /st-folder|generated|title-ghost/);
  const titled = render(React.createElement(Lead.SourceTitlebarSpawnLead, { spawn, title: 'Fix it' }));
  assert.match(titled, /<span class="session-title st-title st-spawn-title">Fix it<\/span>/);
  assert.match(titled, /<span class="st-folder st-spawn-folder">.*<span class="st-folder-label" data-testid="epitaxy-origin-label">proj<\/span>/);
  assert.equal(render(React.createElement(Lead.SourceTitlebarSpawnLead, { spawn: null })), '');
  assert.match(local('src/source-titlebar.jsx'), /\) : surface === "code" && spawnLead \? \(\n\s*\/\/[^\n]*\n\s*<SourceTitlebarSpawnLead spawn=\{spawnLead\} compact=\{compact\} \/>/);
  assert.match(local('src/main.jsx'), /spawnLead=\{!current \? titlebarSpawnSource\(\{ spawnPhase, cwd \}\) : null\}/);
  // 0.1's own parts only: no 2.42304.0 generated slices.
  assert.doesNotMatch(local('src/source-titlebar-spawn-lead.jsx'), /generated\//);
});

test('SSR hover card: the title, the command, and Deny / Allow once through the approval ticket', () => {
  const request = command(1);
  const ticket = { key: 'k1', threadId: 't1' };
  const runtime = { subscribe: () => () => {}, revision: 0, ticketFor: value => (value === request ? ticket : null), snapshot: () => ({ phase: 'pending', busy: false, busyAction: null }) };
  const hover = { anchor: { getBoundingClientRect: () => ({ top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0 }) }, close() {}, cardProps: {} };
  const html = render(React.createElement(Hover.SidebarSessionHoverCard, { hover, title: 'Build fix', requests: [request, command(2)], runtime, respond: async () => ({ ok: true }) }));
  assert.match(html, /data-sidebar-hover-card=""><span class="hac-card-title">Build fix<\/span>/);
  assert.match(html, /<code class="hac-card-detail">rm -rf build<\/code>/);
  assert.match(html, /1 more waiting/);
  assert.match(html, /data-hover-decisions="">.*Deny.*Allow once/);
  // A question: the preview and Open session instead of decisions.
  const question = { id: 9, method: 'item/tool/requestUserInput', params: { threadId: 't1', questions: [{ id: 'q', header: 'H', question: 'Which one?', options: [] }] } };
  const asked = render(React.createElement(Hover.SidebarSessionHoverCard, { hover, title: 'Q', requests: [question], runtime, respond: async () => ({}), onOpenSession() {} }));
  assert.doesNotMatch(asked, /data-hover-decisions/);
  assert.match(asked, /Open the session to respond.*Open session/);
  assert.equal(render(React.createElement(Hover.SidebarSessionHoverCard, { hover: { anchor: null }, title: 'x', requests: [request] })), '');
  const sidebar = local('src/source-sidebar.jsx');
  assert.match(sidebar, /\{\.\.\.hover\.rowProps\(session\.id, !hoverState\.disabled\)\}/);
  assert.match(local('src/main.jsx'), /hoverCard=\{mode === "code" \? sidebarHoverCard : null\}/);
  setLocale('en-US');
});
