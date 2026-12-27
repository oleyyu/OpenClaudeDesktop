import './support/dom-parser-at-load.mjs';
import './support/official-dom-at-load.mjs';
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';

import { parseCloudRepoInfo, sessionPageRecord, sessionPageRecords } from '../src/sessions-page-model.mjs';
import { currentSidebarSession } from '../src/sidebar-session-current-model.mjs';
import { computeBulkBarState, isCloudSession } from '../src/sidebar-longpress-multiselect-model.mjs';
import { connectSessionCycleGroups, connectV4CycleGroups, sessionCycleGroupStore } from '../src/session-cycle-adapters.mjs';
import { filterPaletteActions, paletteActions, paletteSessionMeta, paletteSessions } from '../src/sidebar-palette-model.mjs';
import { cloudTelemetryToPlanLimits, summarizeCloudSessionUsage } from '../src/usage-cost-model.mjs';
import { planUsageSummary, usagePresentation } from '../electron/usage-model.mjs';
import { ANTIGRAVITY_CLOUD_DEFAULT_ID, ANTIGRAVITY_CLOUD_WORKER_PREFIX } from '../electron/antigravity-cloud-model.mjs';
import { settingsSearch } from '../src/settings-model.mjs';
import { setLocale as setNodeLocale } from '../electron/i18n/index.mjs';
import { longPressMultiSelectStore } from '../src/sidebar-longpress-multiselect-model.mjs';
import { withPreviewDom } from './fixtures/preview-r3b-dom.mjs';
import { createRoot } from 'react-dom/client';

const app = path.resolve(import.meta.dirname, '..');
createRequire(path.join(app, 'package.json'))('react-dom').createPortal = (children) => children;
globalThis.innerWidth = 1200;

let React, renderServerMarkup, el;
let SIDEBAR_CYCLE_LIST, V4_SIDEBAR_CYCLE_ROOT, createSessionCycler, sidebarCycleButtons, cycleExpandsGroupAttribute, rowAliasAttribute;
const renderToStaticMarkup = (element) => {
  const internals = React.__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE;
  const descriptor = Object.getOwnPropertyDescriptor(internals, 'H');
  const wrapped = new WeakMap();
  let raw = internals.H;
  const wrap = (d) => {
    if (!d?.useSyncExternalStore) return d;
    if (!wrapped.has(d)) wrapped.set(d, { ...d, useSyncExternalStore: (subscribe, get, serverSnap) => d.useSyncExternalStore(subscribe, get, serverSnap ?? get) });
    return wrapped.get(d);
  };
  Object.defineProperty(internals, 'H', { configurable: true, enumerable: descriptor.enumerable, get: () => wrap(raw), set: (d) => { raw = d; } });
  try { return renderServerMarkup(element); }
  finally { Object.defineProperty(internals, 'H', { ...descriptor, value: raw }); }
};

// Minimal DOM helper matching session-cycle-model.test.mjs for v4 sidebar cycle/jump tests.
function splitTop(text, separator) {
  const parts = []; let depth = 0, quote = null, start = 0;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (quote) { if (ch === quote) quote = null; continue; }
    if (ch === '"' || ch === "'") quote = ch;
    else if (ch === '[' || ch === '(') depth += 1;
    else if (ch === ']' || ch === ')') depth -= 1;
    else if (depth === 0 && (separator === ' ' ? /\s/.test(ch) : ch === separator)) { parts.push(text.slice(start, i)); start = i + 1; }
  }
  parts.push(text.slice(start));
  return parts.map((p) => p.trim()).filter(Boolean);
}
function compound(text) {
  const tests = []; let rest = text;
  const tag = /^[a-zA-Z][\w-]*/.exec(rest);
  if (tag) { const name = tag[0].toUpperCase(); tests.push((node) => node.tagName === name); rest = rest.slice(tag[0].length); }
  while (rest) {
    let m;
    if ((m = /^\.([\w-]+)/.exec(rest))) { const cls = m[1]; tests.push((node) => (node.getAttribute('class') ?? '').split(/\s+/).includes(cls)); }
    else if ((m = /^\[([\w-]+)(?:(\^?=)"([^"]*)")?\]/.exec(rest))) {
      const [, name, op, value] = m;
      tests.push((node) => node.hasAttribute(name) && (op === undefined || (op === '=' ? node.getAttribute(name) === value : node.getAttribute(name).startsWith(value))));
    } else if ((m = /^:not\((.*?)\)(?=$|[.[:])/.exec(rest))) { const inner = compound(m[1]); tests.push((node) => !inner(node)); }
    else throw Error(`selector ${text}`);
    rest = rest.slice(m[0].length);
  }
  return (node) => tests.every((check) => check(node));
}
function matcher(selector) {
  const alternatives = splitTop(selector, ',').map((complex) => splitTop(complex, ' ').map(compound));
  return (node) => alternatives.some((chain) => {
    if (!chain.at(-1)(node)) return false;
    let at = node.parent, idx = chain.length - 2;
    while (idx >= 0 && at) { if (chain[idx](at)) idx -= 1; at = at.parent; }
    return idx < 0;
  });
}
class FakeEl {
  constructor(tag, attrs = {}, children = []) {
    this.tagName = tag.toUpperCase(); this.nodeType = 1; this.attrs = new Map(Object.entries(attrs)); this.children = []; this.parent = null; this.log = null;
    for (const child of children) this.append(child);
  }
  append(child) { child.parent = this; this.children.push(child); child.inherit(this.log); return child; }
  inherit(log) { this.log = log; for (const child of this.children) child.inherit(log); }
  getAttribute(name) { return this.attrs.has(name) ? String(this.attrs.get(name)) : null; }
  hasAttribute(name) { return this.attrs.has(name); }
  get isConnected() { let at = this; while (at.parent) at = at.parent; return at.root === true; }
  matches(selector) { return matcher(selector)(this); }
  closest(selector) { const m = matcher(selector); for (let at = this; at; at = at.parent) if (m(at)) return at; return null; }
  *walk() { for (const child of this.children) { yield child; yield* child.walk(); } }
  querySelectorAll(selector) { const m = matcher(selector); return [...this.walk()].filter(m); }
  querySelector(selector) { return this.querySelectorAll(selector)[0] ?? null; }
  scrollIntoView() { this.log?.push(`scroll:${this.getAttribute('data-name')}`); }
  click() { this.log?.push(`click:${this.getAttribute('data-name')}`); }
}
const h = (tag, attrs, ...children) => new FakeEl(tag, attrs ?? {}, children.flat());
function makeDoc(body, log = []) {
  const root = h('html', {}, body); root.root = true; root.inherit(log);
  return { root, log, documentElement: root, activeElement: null, querySelector: (s) => root.querySelector(s), querySelectorAll: (s) => root.querySelectorAll(s) };
}

function renderHook(fn) {
  let result;
  function Probe() { result = fn(); return null; }
  renderToStaticMarkup(el(Probe));
  return result;
}

let server, NavHost, AwaitingBody, SessionsPage, SessionsRow, SidebarUi, PaletteUi, UsageUi, AccountUi, SettingsUi, CoresUi, CdsCore, NavShared57, NavShared92, NavShared20, CodeRowSelection, SsrI18n, SsrLongPressStore;
before(async () => {
  React = (await import('react')).default;
  el = React.createElement;
  ({ renderToStaticMarkup: renderServerMarkup } = await import('react-dom/server'));
  ({ SIDEBAR_CYCLE_LIST, V4_SIDEBAR_CYCLE_ROOT, createSessionCycler, sidebarCycleButtons } = await import('../src/session-cycle-model.mjs'));
  ({ cycleExpandsGroupAttribute, rowAliasAttribute } = await import('../src/generated/code-current/session-cycle-rows.mjs'));
  server = await createServer({
    configFile: false,
    root: app,
    plugins: [react()],
    server: { middlewareMode: true, hmr: false, watch: null },
    appType: 'custom',
    logLevel: 'error',
  });
  await server.ssrLoadModule('/src/frame-sidebar-host.jsx');
  await server.ssrLoadModule('/src/frame-sidebar-nav-body.jsx');
  NavHost = await server.ssrLoadModule('/src/frame-sidebar-nav-host.jsx');
  NavShared57 = await server.ssrLoadModule('/src/generated/frame-sidebar-nav/shared-57.mjs');
  NavShared92 = await server.ssrLoadModule('/src/generated/frame-sidebar-nav/shared-92.mjs');
  NavShared20 = await server.ssrLoadModule('/src/generated/frame-sidebar-nav/shared-20.mjs');
  CodeRowSelection = (await server.ssrLoadModule('/src/generated/code-current-v4/chunk-shared-6.mjs')).XS;
  SsrLongPressStore = (await server.ssrLoadModule('/src/sidebar-longpress-multiselect-model.mjs')).longPressMultiSelectStore;
  SsrI18n = await server.ssrLoadModule('/electron/i18n/index.mjs');
  AwaitingBody = await server.ssrLoadModule('/src/frame-sidebar-nav-awaiting-body.jsx');
  SessionsPage = await server.ssrLoadModule('/src/source-sessions-page.jsx');
  SessionsRow = await server.ssrLoadModule('/src/generated/code-current-v4/sessions-page-row.mjs');
  SidebarUi = await server.ssrLoadModule('/src/source-sidebar.jsx');
  PaletteUi = await server.ssrLoadModule('/src/source-sidebar-palette.jsx');
  UsageUi = await server.ssrLoadModule('/src/source-usage.jsx');
  AccountUi = await server.ssrLoadModule('/src/source-account-settings.jsx');
  SettingsUi = await server.ssrLoadModule('/src/source-settings.jsx');
  CoresUi = await server.ssrLoadModule('/src/source-settings-cores.jsx');
  CdsCore = await server.ssrLoadModule('/src/cds-core.mjs');
});
after(async () => {
  setNodeLocale('en-US');
  SsrI18n?.setLocale('en-US');
  await server?.close();
});
function setBothLocales(loc) {
  setNodeLocale(loc);
  SsrI18n?.setLocale(loc);
}

// ---- 1. Nav Host & Body (F040, F041, F044, F045, F108, Contracts #11, #12, #17, Correction #7/#8) ----------
test('Nav Host: NATIVE_REMOTE_NAV_BADGE, canonical /epitaxy/cloud%3A<id> routing, and legacy fallback', () => {
  assert.equal(NavHost.NATIVE_REMOTE_NAV_BADGE, true);
  assert.equal(
    NavHost.officialPathname({ mode: 'code', section: 'new', current: null, cloudSessionId: 'agy-cloud-123' }),
    '/epitaxy/cloud%3Aagy-cloud-123',
  );
  assert.equal(NavHost.officialPathname({ mode: 'code', section: 'new', current: null, cloudSessionId: null }), '/epitaxy');

  const calls = [];
  const actions = { openSurface: (...a) => calls.push(['openSurface', ...a]), openRoutines() {}, openSection() {}, openSettings() {}, showSessionsPage() {} };
  assert.equal(NavHost.officialPathToHostRoute('/epitaxy/cloud%3Aagy-cloud-123', actions, { mode: 'code' }), true);
  assert.equal(NavHost.officialPathToHostRoute('/epitaxy/cloud/agy-cloud-legacy', actions, { mode: 'code' }), true);
  assert.deepEqual(calls, [
    ['openSurface', 'code', 'cloud:agy-cloud-123'],
    ['openSurface', 'code', 'cloud:agy-cloud-legacy'],
  ]);
});

test('Nav Host: syncLocalSessions forwards Cloud remote fields and syncUnread writes Cloud unread back cleanly', async () => {
  const bridge = NavHost.HOST_ANSWERS.LocalSessions[1];
  const pendingAction = {
    tool_name: 'AskUserQuestion',
    request_id: 'cloud-prompt',
    tool_use_id: 'cloud-prompt',
    action_description: 'Approve tool call',
    input: { questions: [{ header: 'Approval', question: 'Run ls?', multiSelect: false, options: [{ label: 'Allow' }] }] },
  };
  const events = [];
  const off = bridge.onOnEvent((ev) => events.push(ev));
  try {
    const record = {
      sessionId: 'cloud:agy-cloud-e1',
      title: 'Cloud Feature',
      createdAt: 1700000000000,
      lastActivityAt: 1700000100000,
      cwd: '',
      isArchived: false,
      environmentName: 'Prod Cloud',
      repos: [{ key: 'acme/api', branch: 'main' }],
      lastUserMessage: 'Deploy service',
      taskSummary: 'Running checks',
      error: 'Connection dropped',
      errorCategory: 'network_error',
      errorAt: 1700000200000,
      pendingAction,
    };
    NavHost.syncLocalSessions({ localSessionsState: 'loading', localSessions: [], cloudLocalSessions: [record] });
    const published = await bridge.getSession('cloud:agy-cloud-e1');
    assert.equal(published.sessionType, 'remote');
    assert.deepEqual(published.repoInfo, { owner: 'acme', name: 'api', branch: 'main' });
    assert.equal(published.environmentName, 'Prod Cloud');
    assert.equal(published.lastUserMessage, 'Deploy service');
    assert.equal(published.taskSummary, 'Running checks');
    assert.equal(published.error, 'Connection dropped');
    assert.equal(published.errorCategory, 'network_error');
    assert.equal(published.errorAt, 1700000200000);
    assert.deepEqual(published.pendingAction, pendingAction);

    // Re-syncing identical nested record emits no redundant session_updated event.
    events.length = 0;
    NavHost.syncLocalSessions({ localSessionsState: 'loading', localSessions: [], cloudLocalSessions: [{ ...record, repos: [{ key: 'acme/api', branch: 'main' }], pendingAction: structuredClone(pendingAction) }] });
    assert.deepEqual(events, []);
  } finally {
    off();
  }

  // Unread sync & write-back for cloud:* IDs (Contract #11).
  const writes = [];
  renderToStaticMarkup(el(NavHost.FrameSidebarNavHost, {
    value: { mode: 'code', section: null, current: null, localSessions: [], sessionMetadata: {}, updateSessionMetadata: (...args) => writes.push(args) },
  }, null));
  NavHost.syncUnread({ 'local-1': { unread: true } }, { 'agy-cloud-u1': { unread: true, explicitUnread: true }, 'cloud:agy-cloud-u2': { unread: true } });
  assert.deepEqual(CdsCore.store_shared8_Y_.getState().unreadIds, ['local-1', 'cloud:agy-cloud-u1', 'cloud:agy-cloud-u2']);
  assert.deepEqual(CdsCore.store_shared8_Y_.getState().explicitUnreadIds, ['cloud:agy-cloud-u1']);
  assert.deepEqual(writes, []);
  CdsCore.store_shared8_Y_.getState().markRead('cloud:agy-cloud-u1');
  CdsCore.store_shared8_Y_.getState().markUnreadExplicit('cloud:agy-cloud-u3');
  assert.deepEqual(writes, [
    ['cloud:agy-cloud-u1', { unread: false }, undefined],
    ['cloud:agy-cloud-u3', { unread: true }, { automatic: false }],
  ]);
  NavHost.syncUnread({});
});

test('Nav Host & Body: clearCloudPin, pruneStaleCloudPins, jump hints bridge, and Cmd-click popout unblocked', () => {
  const starred = new Set(['local-pin', 'cloud:live-1', 'cloud:stale-1', 'cloud:stale-2']);
  NavHost.provideNavPins({
    get: (id) => starred.has(id),
    set: (id, value) => { if (value) starred.add(id); else starred.delete(id); },
    list: () => [...starred],
  });
  assert.equal(NavHost.clearCloudPin('stale-1'), true);
  assert.equal(starred.has('cloud:stale-1'), false);
  assert.equal(NavHost.clearCloudPin('stale-1'), false);
  const pruned = NavHost.pruneStaleCloudPins(new Set(['live-1']));
  assert.deepEqual(pruned, ['cloud:stale-2']);
  assert.deepEqual([...starred].sort(), ['cloud:live-1', 'local-pin']);

  // Jump hints setter reaches shared-57 RC store.
  NavHost.provideNavJumpHints((map) => NavShared57.RC?.setState?.({ hintsByRowKey: map }));
  NavHost.setNavJumpHints({ 'code:cloud:live-1': 1 });
  assert.deepEqual(NavShared57.RC.getState().hintsByRowKey, { 'code:cloud:live-1': 1 });
  NavHost.setNavJumpHints(null);
  assert.equal(NavShared57.RC.getState().hintsByRowKey, null);

  // frame-sidebar-nav-body.jsx source checks (Mandatory Correction #7).
  const bodySrc = fs.readFileSync(path.join(app, 'src/frame-sidebar-nav-body.jsx'), 'utf8');
  assert.doesNotMatch(bodySrc, /modClick && sessionId\.startsWith\("cloud:"\)/);
  assert.match(bodySrc, /provideNavPins\(\{ get: codeSessionStarred, set: setCodeSessionStarred, list: codeStarredIds \}\)/);
  assert.match(bodySrc, /provideNavJumpHints\(/);
});

// ---- 2. Awaiting Hover Card (F042, F129, Contract #8 & #10) -------------------------------------------------
test('Awaiting Hover Card: CloudAwaitingHoverCardBody renders prompt details, options, cancel/escAllowed, reply & auth forms', () => {
  const trustHtml = renderToStaticMarkup(el(AwaitingBody.CloudAwaitingHoverCardBody, {
    cloudId: 'agy-1',
    prompt: {
      kind: 'trust',
      title: 'Do you trust this workspace?',
      body: '/workspace/acme-api',
      selectedIndex: 0,
      options: [
        { index: 0, label: 'Yes, trust workspace', selected: true },
        { index: 1, label: 'No, exit' },
      ],
      denyOptionIndex: 1,
      escAllowed: true,
    },
    onRespond: () => {},
    onOpen: () => {},
  }));
  assert.match(trustHtml, /data-cloud-awaiting-hover-card=""/);
  assert.match(trustHtml, /data-prompt-kind="trust"/);
  assert.match(trustHtml, /Trust workspace/);
  assert.match(trustHtml, /Do you trust this workspace\?/);
  assert.match(trustHtml, /\/workspace\/acme-api/);
  assert.match(trustHtml, /Yes, trust workspace/);
  assert.match(trustHtml, /No, exit/);
  assert.doesNotMatch(trustHtml, /data-cloud-hover-cancel=""/, 'no duplicate Cancel when explicit Deny/No option exists');

  // Approval without explicit deny adds Cancel when escAllowed !== false, omits when escAllowed === false.
  const withCancel = renderToStaticMarkup(el(AwaitingBody.CloudAwaitingHoverCardBody, {
    cloudId: 'agy-2',
    prompt: { kind: 'approval', title: 'Run npm test?', options: [{ index: 0, label: 'Allow once' }], escAllowed: true },
    onRespond: () => {},
  }));
  assert.match(withCancel, /Approval required/);
  assert.match(withCancel, /data-cloud-hover-cancel=""/);

  const noEsc = renderToStaticMarkup(el(AwaitingBody.CloudAwaitingHoverCardBody, {
    cloudId: 'agy-2',
    prompt: { kind: 'approval', title: 'Run npm test?', options: [{ index: 0, label: 'Allow once' }], escAllowed: false },
    onRespond: () => {},
  }));
  assert.doesNotMatch(noEsc, /data-cloud-hover-cancel=""/);

  // Open-ended question renders inline quick reply form.
  const replyHtml = renderToStaticMarkup(el(AwaitingBody.CloudAwaitingHoverCardBody, {
    cloudId: 'agy-3',
    prompt: { kind: 'question', title: 'Which branch should I push to?', options: [], expectsTextInput: true },
    onRespond: () => {},
    onSendReply: () => {},
  }));
  assert.match(replyHtml, /data-cloud-hover-reply=""/);
  assert.match(replyHtml, /Reply…/);
  assert.match(replyHtml, /Send reply/);

  // Auth code prompt renders authorization code input aligned with CloudPendingPromptCard (not fallback open row).
  const authHtml = renderToStaticMarkup(el(AwaitingBody.CloudAwaitingHoverCardBody, {
    cloudId: 'agy-4',
    prompt: { kind: 'auth', title: 'Paste code from Google', options: [], expectsTextInput: true },
    onRespond: () => {},
    onSendReply: () => {},
    onOpen: () => {},
  }));
  assert.match(authHtml, /Sign in required/);
  assert.match(authHtml, /placeholder="Paste authorization code…"/);
  assert.match(authHtml, /aria-label="Authorization code"/);
  assert.match(authHtml, /data-cloud-hover-reply=""/);
  assert.doesNotMatch(authHtml, /data-cloud-hover-fallback=""/);

  // Browser-only OAuth prompt (authUrl, expectsTextInput: false, expectsYesNo: false, options: []) must NEVER render
  // a verification-code reply input even when hoverCard supplies onSendReply; renders fallback Open row instead.
  const browserAuthHtml = renderToStaticMarkup(el(AwaitingBody.CloudAwaitingHoverCardBody, {
    cloudId: 'agy-4b',
    prompt: {
      kind: 'auth',
      title: 'Finish signing in in your browser',
      authUrl: 'https://accounts.google.com/o/oauth2/auth?client_id=test',
      options: [],
      expectsTextInput: false,
      expectsYesNo: false,
    },
    onRespond: () => {},
    onSendReply: () => {},
    onOpen: () => {},
  }));
  assert.match(browserAuthHtml, /Sign in required/);
  assert.doesNotMatch(browserAuthHtml, /data-cloud-hover-reply=""/);
  assert.doesNotMatch(browserAuthHtml, /Paste authorization code…|Paste verification code…/);
  assert.match(browserAuthHtml, /data-cloud-hover-fallback=""/);
  assert.match(browserAuthHtml, /Open the session to respond/);
  assert.match(browserAuthHtml, /data-cloud-hover-open=""/);
  assert.match(browserAuthHtml, />Open</);

  // Auth [y/N] prompt renders Yes/No action buttons (not inline reply or fallback row).
  const authYesNoHtml = renderToStaticMarkup(el(AwaitingBody.CloudAwaitingHoverCardBody, {
    cloudId: 'agy-4c',
    prompt: {
      kind: 'auth',
      title: 'Continue sign-in?',
      options: [{ index: 0, label: 'Yes', selected: true }, { index: 1, label: 'No' }],
      denyOptionIndex: 1,
      expectsTextInput: false,
      expectsYesNo: true,
    },
    onRespond: () => {},
    onSendReply: () => {},
    onOpen: () => {},
  }));
  assert.match(authYesNoHtml, /data-cloud-hover-actions=""/);
  assert.doesNotMatch(authYesNoHtml, /data-cloud-hover-reply=""/);
  assert.doesNotMatch(authYesNoHtml, /data-cloud-hover-fallback=""/);

  // Non-auth prompt with no options, expectsTextInput: false, and no onSendReply falls back to Open row.
  const noReplyFallbackHtml = renderToStaticMarkup(el(AwaitingBody.CloudAwaitingHoverCardBody, {
    cloudId: 'agy-4d',
    prompt: { kind: 'question', title: 'Review details in session', options: [], expectsTextInput: false },
    onRespond: () => {},
    onOpen: () => {},
  }));
  assert.doesNotMatch(noReplyFallbackHtml, /data-cloud-hover-reply=""/);
  assert.match(noReplyFallbackHtml, /data-cloud-hover-fallback=""/);
  assert.match(noReplyFallbackHtml, /data-cloud-hover-open=""/);

  // optionsPending renders loading note instead of fake actions or fallback row.
  const pendingHtml = renderToStaticMarkup(el(AwaitingBody.CloudAwaitingHoverCardBody, {
    cloudId: 'agy-5',
    prompt: { kind: 'approval', title: 'Preparing tool approval', options: [], optionsPending: true },
    onRespond: () => {},
    onOpen: () => {},
  }));
  assert.match(pendingHtml, /Loading options…/);
  assert.doesNotMatch(pendingHtml, /data-cloud-hover-reply=""/);
  assert.doesNotMatch(pendingHtml, /data-cloud-hover-fallback=""/);

  // AwaitingHoverCardBody routes cloud:* via host hoverCard.cloudPromptFor, falling back when null.
  const routed = renderToStaticMarkup(
    el(NavHost.FrameSidebarNavHostContext.Provider, {
      value: {
        hoverCard: {
          cloudPromptFor: (id) => (id === 'cloud:agy-9' ? { cloudId: 'agy-9', prompt: { kind: 'approval', title: 'Approve deploy', options: [{ index: 0, label: 'Allow' }] } } : null),
          respondCloud: () => {},
          sendReply: () => {},
        },
      },
    }, el(AwaitingBody.AwaitingHoverCardBody, { data: { id: 'cloud:agy-9' } })),
  );
  assert.match(routed, /Approve deploy/);
  assert.match(routed, /data-cloud-awaiting-hover-card=""/);

  const fallback = renderToStaticMarkup(
    el(NavHost.FrameSidebarNavHostContext.Provider, {
      value: { hoverCard: { cloudPromptFor: () => null, requestsFor: () => [] } },
    }, el(AwaitingBody.AwaitingHoverCardBody, { data: { id: 'cloud:agy-missing', sessionStatus: 'requires_action' } })),
  );
  assert.match(fallback, /Awaiting input/);
  assert.match(fallback, /Open the session to respond/);
});

// ---- 3. Sessions Page & Current Sidebar Model (F038, F121, F109, F041, F043, F128) --------------------------
test('Sessions Page & Current Model: Cloud status, errorCategory, safe remote, repoInfo, and non-blocking load', () => {
  assert.deepEqual(parseCloudRepoInfo({ isCloud: true, repos: [{ key: 'acme/web', branch: 'feat' }] }), { owner: 'acme', name: 'web', branch: 'feat' });
  assert.deepEqual(parseCloudRepoInfo({ isCloud: true, project: 'Backend' }), { owner: '', name: 'Backend' });
  assert.deepEqual(parseCloudRepoInfo({ isCloud: true, environmentName: 'Antigravity Cloud' }, { fallbackToCloud: true }), { owner: '', name: 'Antigravity Cloud' });
  assert.equal(parseCloudRepoInfo({ isCloud: true, environmentName: 'Antigravity Cloud' }, { fallbackToCloud: false }), undefined);
  assert.equal(parseCloudRepoInfo({ id: 'local-1', cwd: '/tmp' }), undefined);

  const runningRec = sessionPageRecord({ id: 'cloud:c1', isCloud: true, name: 'Run CI', cloudResponding: true, repos: [{ key: 'acme/ci' }], remote: true, updatedAt: 1700000000 });
  assert.equal(runningRec.liveStatus, 'running');
  assert.equal(runningRec.source.data.remote, undefined, 'never pass boolean true for remote into SidebarStatusGlyph');
  assert.deepEqual(runningRec.source.data.repoInfo, { owner: 'acme', name: 'ci' });
  assert.equal(runningRec.source.data.cloudId, 'c1');

  const awaitingRec = sessionPageRecord({ id: 'cloud:c2', isCloud: true, name: 'Ask user', cloudPendingPrompt: true, updatedAt: 1700000000 });
  assert.equal(awaitingRec.liveStatus, 'awaiting');
  assert.equal(awaitingRec.source.data.pendingPermissions, 1);

  const cleanExitRec = sessionPageRecord({ id: 'cloud:c3', isCloud: true, name: 'Done', status: 'exited', exitCode: 0, updatedAt: 1700000000 });
  assert.equal(cleanExitRec.hasError, true);
  assert.equal(cleanExitRec.source.data.errorCategory, 'network_error');

  const failedRec = sessionPageRecord({ id: 'cloud:c4', isCloud: true, name: 'Failed', status: 'exited', exitCode: 1, error: 'Crash', updatedAt: 1700000000 });
  assert.equal(failedRec.hasError, true);
  assert.equal(failedRec.source.data.errorCategory, 'generic');

  const unreadView = currentSidebarSession({ id: 'cloud:c5', isCloud: true, isUnread: true }, {}, {});
  assert.equal(unreadView.unread, true);
  assert.equal(unreadView.mark, 'ready');

  // Official SessionsPageRow renders Cloud rows without throwing and shows repoInfo & status.
  const rowHtml = renderToStaticMarkup(el(SessionsRow.SessionsPageRow, { session: runningRec, lowerQuery: '', showArchivedBadge: false, textFirstRows: true }));
  assert.match(rowHtml, /acme\/ci/);
  assert.match(rowHtml, /Running/);

  // SourceSessionsPage shows Cloud rows even when local core loading/loadFailed are true.
  const cloudSession = { id: 'cloud:c1', isCloud: true, name: 'Cloud Active Task', cloudResponding: true, repos: [{ key: 'acme/ci' }], updatedAtMs: Date.now() };
  const pageHtml = renderToStaticMarkup(el(SessionsPage.SourceSessionsPage, {
    sessions: [cloudSession],
    loading: true,
    loadFailed: true,
    onSessionMenu() {},
  }));
  assert.match(pageHtml, /Cloud Active Task/);
  assert.match(pageHtml, /acme\/ci/);
  assert.doesNotMatch(pageHtml, /aria-busy="true"/);

  // openRowMenu defensively populates cloudId for Cloud rows while preserving exact identity for local rows.
  const opened = [];
  const localSession = { id: 'loc-1', name: 'Local Task', updatedAtMs: Date.now() };
  const records = sessionPageRecords([cloudSession, localSession]);
  assert.equal(records[0].hostSession, cloudSession);
  assert.equal(records[1].hostSession, localSession);
  // Exercise openRowMenu directly through a lightweight hook fixture.
  let capturedOpen;
  function CaptureHost() {
    const tree = SessionsPage.SourceSessionsPage({ sessions: [cloudSession, localSession], onSessionMenu: (...a) => opened.push(a) });
    capturedOpen = tree.props.children.props.value;
    return null;
  }
  renderToStaticMarkup(el(CaptureHost));
  const anchor = { id: 'a' };
  capturedOpen('cloud:c1', anchor, 'first');
  capturedOpen('loc-1', anchor, undefined);
  assert.equal(opened[0][0].cloudId, 'c1');
  assert.equal(opened[0][0].isCloud, true);
  assert.equal(opened[1][0], localSession, 'local row preserves exact object identity');
});

// ---- 4. Cloud Row Menu & Bulk Multi-Select (F039, F045, F046, R35) ------------------------------------------
test('SourceSidebarCloudSessionMenu: iconless root CDS menu parity, Pin/Unpin, Mark unread/busy, restarting disabled, New window', () => {
  const html = renderToStaticMarkup(el(SidebarUi.SourceSidebarCloudSessionMenu, {
    session: { id: 'cloud:agy-m1', title: 'Cloud Task' },
    windowActions: {
      splitItem: () => ({ kind: 'open' }),
      onOpenSplit: () => {},
      onOpenWindow: () => {},
    },
    canEditEnvironment: true,
    pinned: true,
    unread: false,
    busy: true,
    restarting: true,
    onClose: () => {},
    onTogglePin: () => {},
    onToggleUnread: () => {},
    onRename: () => {},
    onEditEnvironment: () => {},
    onRestart: () => {},
    onCloseSession: () => {},
  }));
  assert.match(html, /data-cloud-session-menu=""/);
  assert.doesNotMatch(html, /class="smenu-icon"/, 'R35: root Cloud sidebar context menu items must be uniformly iconless to match local SourceSidebarSessionMenu and SourceCloudSessionTitleMenu');
  assert.match(html, /Unpin/);
  assert.match(html, /Mark as unread/);
  assert.match(html, /Rename/);
  assert.match(html, /Edit cloud environment/);
  assert.match(html, /Restarting…/);
  assert.match(html, /Close session/);
  assert.doesNotMatch(html, /Archive|Finder|VS Code|Worktree/);

  // Verify nested Open in submenu keeps uniform PaneRight/ArrowUpRight icons while root items are iconless.
  const sidebarSrc = fs.readFileSync(path.join(app, 'src/source-sidebar.jsx'), 'utf8');
  const menuSlice = sidebarSrc.slice(
    sidebarSrc.indexOf('export function SourceSidebarCloudSessionMenu'),
    sidebarSrc.indexOf('export function SessionKeepAwakeItem'),
  );
  assert.match(menuSlice, /icon="PaneRight" data-testid="open-in-split-trigger"[\s\S]{0,120}\{t\("Split view"\)\}/);
  assert.match(menuSlice, /icon="ArrowUpRight" data-testid="open-in-new-window-trigger"[\s\S]{0,140}\{t\("New window"\)\}/);
  assert.doesNotMatch(menuSlice, /SubmenuTrigger\s+icon=/);
  assert.doesNotMatch(menuSlice, /icon="(?:Pin|PinSlash|Eye|EyeSlash|Edit|Settings|ArrowClockwise|Disconnect|Cloud)"/);
});

test('Multi-select model & menu: Cloud-only hides Archive/Set model and mixed scopes local-only RPCs', () => {
  const c1 = { id: 'cloud:c1', isCloud: true, name: 'Cloud 1' };
  const c2 = { id: 'cloud:c2', isCloud: true, name: 'Cloud 2' };
  const l1 = { id: 'local-1', name: 'Local 1', cwd: '/tmp' };
  const byId = new Map([[c1.id, c1], [c2.id, c2], [l1.id, l1]]);

  assert.equal(isCloudSession(c1), true);
  assert.equal(isCloudSession(l1), false);

  const cloudOnly = computeBulkBarState({
    selectedIds: ['cloud:c1', 'cloud:c2'],
    sessionsById: byId,
    isPinned: (id) => id === 'cloud:c1',
    isUnread: (id) => id === 'cloud:c2',
  });
  assert.equal(cloudOnly.count, 2);
  assert.equal(cloudOnly.archiveAction, null, 'Cloud-only selection must hide Archive');
  assert.deepEqual(cloudOnly.pinAction, { action: 'pin', targets: [c2] });
  assert.deepEqual(cloudOnly.readAction, { action: 'mark-read', targets: [c2] });
  assert.equal(cloudOnly.deleteAction.allCloud, true);
  assert.equal(cloudOnly.deleteAction.hasCloud, true);

  const mixed = computeBulkBarState({
    selectedIds: ['cloud:c1', 'local-1'],
    sessionsById: byId,
  });
  assert.equal(mixed.count, 2);
  assert.deepEqual(mixed.archiveAction, { action: 'archive', targets: [l1] }, 'Mixed archive targets local rows only');
  assert.equal(mixed.deleteAction.allCloud, false);
  assert.equal(mixed.deleteAction.hasCloud, true);

  // SourceSidebarSessionMenu multi SSR: Cloud-only vs Mixed.
  const cloudMultiHtml = renderToStaticMarkup(el(SidebarUi.SourceSidebarSessionMenu, {
    session: c1,
    onAction() {},
    onClose() {},
    multi: {
      count: 2,
      sessions: [c1, c2],
      models: [{ id: 'm1', name: 'Model 1' }],
      pin: { count: 1, sessions: [c2] },
      unpin: { count: 1, sessions: [c1] },
      onBulk() {},
    },
  }));
  assert.match(cloudMultiHtml, /Close 2/);
  assert.doesNotMatch(cloudMultiHtml, /Archive|Set model|Delete 2/);

  const mixedMultiHtml = renderToStaticMarkup(el(SidebarUi.SourceSidebarSessionMenu, {
    session: c1,
    onAction() {},
    onClose() {},
    multi: {
      count: 2,
      sessions: [c1, l1],
      models: [{ id: 'm1', name: 'Model 1' }],
      onBulk() {},
    },
  }));
  assert.match(mixedMultiHtml, /Set model for 1/);
  assert.match(mixedMultiHtml, /Archive 1/);
  assert.match(mixedMultiHtml, /Delete 2/);
});

// ---- 5. Session Cycling & Jump Hints (F107, F032, F108) ----------------------------------------------------
test('Session Cycling & Jump Hints: v4 sidebar discovery, aria-current active Cloud row, folded v4 groups, and list root resolver', () => {
  assert.equal(SIDEBAR_CYCLE_LIST, '.source-sidebar .df-session-list');
  assert.equal(V4_SIDEBAR_CYCLE_ROOT, 'aside.dframe-sidebar .dframe-recents-by-mode');

  const v4Row = (key, { current = false, alias = false } = {}) => h(
    'div',
    { 'data-row-key': key, 'data-jump-hint-row': '', ...(alias ? { [rowAliasAttribute]: key } : {}) },
    h('a', { 'data-row-main-button': '', 'data-name': key, ...(current ? { 'aria-current': 'page' } : {}), ...(alias ? { [rowAliasAttribute]: key } : {}) }),
  );
  const foldedBucket = h('div', { hidden: '', [cycleExpandsGroupAttribute]: 'grp-folded' }, v4Row('code:local-folded'));
  const genuinelyHidden = h('div', { hidden: '' }, v4Row('code:hidden-row'));
  const v4Aside = h('aside', { class: 'dframe-sidebar' },
    h('div', { class: 'dframe-recents-by-mode' },
      h('div', { 'data-kind': 'code' },
        v4Row('code:cloud:agy-1', { current: true }),
        v4Row('code:local-1'),
        v4Row('code:local-alias', { alias: true }),
        foldedBucket,
        genuinelyHidden,
      ),
      h('div', { 'data-kind': 'cowork' }, v4Row('cowork:cw-1')),
    ),
  );
  const doc = makeDoc(h('body', {}, v4Aside));

  const codeResult = sidebarCycleButtons(doc, 'code');
  assert.deepEqual(codeResult.buttons.map((b) => b.getAttribute('data-name')), ['code:cloud:agy-1', 'code:local-1', 'code:local-folded']);
  assert.equal(codeResult.selectedIdx, 0, 'recognizes aria-current="page" on active Cloud row');

  // Chat mode falls back to merged [data-kind="cowork"] pane.
  const chatResult = sidebarCycleButtons(doc, 'chat');
  assert.deepEqual(chatResult.buttons.map((b) => b.getAttribute('data-name')), ['cowork:cw-1']);

  // resolveSidebarListRoot locates v4 panes cleanly for jump hints / archive chord.
  assert.equal(SidebarUi.resolveSidebarListRoot({ current: null }, true, 'code', doc).getAttribute('data-kind'), 'code');
  assert.equal(SidebarUi.resolveSidebarListRoot({ current: null }, true, 'chat', doc).getAttribute('data-kind'), 'cowork');

  // Session cycler steps cleanly from active Cloud row (atHome = false) -> next row -> folded -> Home.
  const opened = [];
  let wentHome = 0;
  const cycler = createSessionCycler({
    rows: (m) => sidebarCycleButtons(doc, m),
    open: (btn) => opened.push(btn.getAttribute('data-name')),
    home: () => { wentHome += 1; },
    atHome: () => false,
    mode: () => 'code',
    now: () => 1000,
  });
  assert.equal(cycler.cycle({ dir: 1 }, false), true);
  assert.deepEqual(opened, ['code:local-1']);
  assert.equal(cycler.cycle({ dir: 1 }, false), true);
  assert.deepEqual(opened, ['code:local-1', 'code:local-folded']);
  assert.equal(cycler.cycle({ dir: 1 }, false), true);
  assert.equal(wentHome, 1);

  // connectV4CycleGroups bridges officialFrameStore collapsedGroups & collapsed sections into sessionCycleGroupStore.
  let expandedKeys = [];
  let expandedSections = [];
  const fakeFrameStore = {
    getState: () => ({
      collapsedGroups: ['grp-a'],
      activeGroupScope: 'local',
      codeSidebarByScope: { local: { sections: [{ id: 'sec-1', collapsed: true }, { id: 'sec-2', collapsed: false }] } },
      expandGroup: (k) => expandedKeys.push(k),
      setSectionView: (id, patch) => expandedSections.push([id, patch]),
    }),
  };
  const disconnectV4 = connectV4CycleGroups(fakeFrameStore);
  try {
    const snap = sessionCycleGroupStore.getState();
    assert.deepEqual(snap.collapsedGroups.sort(), ['grp-a', 'sec-1']);
    snap.expandGroup('grp-a');
    snap.expandGroup('sec-1');
    assert.deepEqual(expandedKeys, ['grp-a', 'sec-1']);
    assert.deepEqual(expandedSections, [['sec-1', { collapsed: false }]]);
  } finally {
    disconnectV4();
  }
  // Legacy connectSessionCycleGroups still works when v4 is disconnected.
  const offLegacy = connectSessionCycleGroups({ collapsedGroups: () => ['legacy-g'], expandGroup: () => {} });
  try {
    assert.deepEqual(sessionCycleGroupStore.getState().collapsedGroups, ['legacy-g']);
  } finally {
    offLegacy();
  }
});

// ---- 6. Command Palette (F110, F041, F044, Contract #15) ---------------------------------------------------
test('Command Palette: Cloud search fields, badge/subtitle/exited SSR, and isolated cloudSession actions', () => {
  const nowSec = Math.floor(Date.now() / 1000);
  const cloudRunning = {
    id: 'cloud:agy-p1', isCloud: true, name: 'Deploy Auth', environmentName: 'Prod Cloud', project: 'CoreAPI',
    repos: [{ key: 'acme/auth-service', branch: 'release-v2' }, { key: 'acme/shared' }],
    status: 'running', isUnread: true, updatedAt: nowSec,
  };
  const cloudExitedClean = {
    id: 'cloud:agy-p2', isCloud: true, name: 'Old Run', environmentName: 'Antigravity Cloud',
    status: 'exited', exitCode: 0, updatedAt: nowSec - 60,
  };
  const cloudFailed = {
    id: 'cloud:agy-p3', isCloud: true, name: 'Crashed Run', environmentName: 'Staging Cloud',
    status: 'exited', exitCode: 1, error: 'OOM', updatedAt: nowSec - 120,
  };
  const local = { id: 'loc-p1', name: 'Local Bugfix', cwd: '/repo', updatedAt: nowSec - 200 };
  const all = [cloudRunning, cloudExitedClean, cloudFailed, local];

  assert.deepEqual(paletteSessions({ sessions: all, query: 'prod cloud' }).map((s) => s.id), ['cloud:agy-p1']);
  assert.deepEqual(paletteSessions({ sessions: all, query: 'CoreAPI' }).map((s) => s.id), ['cloud:agy-p1']);
  assert.deepEqual(paletteSessions({ sessions: all, query: 'auth-service' }).map((s) => s.id), ['cloud:agy-p1']);
  assert.deepEqual(paletteSessions({ sessions: all, query: 'release-v2' }).map((s) => s.id), ['cloud:agy-p1']);
  assert.deepEqual(paletteSessions({ sessions: all, query: 'cloud' }).map((s) => s.id), ['cloud:agy-p1', 'cloud:agy-p2', 'cloud:agy-p3']);

  assert.deepEqual(paletteSessionMeta(cloudRunning), { isCloud: true, subtitle: 'acme/auth-service +1 · Prod Cloud', exited: false, failed: false });
  assert.deepEqual(paletteSessionMeta(cloudExitedClean), { isCloud: true, subtitle: 'Antigravity Cloud', exited: true, failed: false });
  assert.deepEqual(paletteSessionMeta(cloudFailed), { isCloud: true, subtitle: 'Staging Cloud', exited: true, failed: true });
  assert.equal(paletteSessionMeta(local), null);

  // SSR renders Cloud badge, highlighted subtitle, unread status, and exited/ended badges.
  const html = renderToStaticMarkup(el(PaletteUi.SourceSidebarPalette, {
    open: true, inline: true, entry: 'search', query: '',
    sessions: all, folders: ['/repo'], actions: [], setQuery() {}, onClose() {},
  }));
  assert.match(html, /data-cloud-badge=""/);
  assert.match(html, /acme\/auth-service \+1 · Prod Cloud/);
  assert.match(html, /Unread response/);
  assert.match(html, /data-cloud-ended=""[^>]*>Ended/);
  assert.match(html, /text-danger/);
  assert.match(html, /Disconnected/);
  assert.match(html, /Session exited/);

  // paletteActions separate cloudSession param (Contract #15).
  const ran = [];
  const cloudActs = paletteActions({
    onNew() {},
    onOpenSettings() {},
    cloudSession: {
      id: 'agy-p1', title: 'Deploy Auth', status: 'running', restarting: false, canSlash: true, canEditEnvironment: true,
      onAction: (cmd) => ran.push(cmd),
    },
  });
  const ids = cloudActs.filter((a) => a.group === 'session').map((a) => a.id);
  assert.deepEqual(ids, [
    'rename_cloud_session',
    'edit_cloud_environment',
    'open_cloud_terminal',
    'cloud_remote_projects',
    'cloud_remote_resume',
    'restart_cloud_session',
    'close_cloud_session',
    'new_code_session_from_current',
  ]);
  assert.equal(cloudActs.find((a) => a.id === 'edit_cloud_environment').icon, 'Settings');
  for (const id of ids) cloudActs.find((a) => a.id === id).run();
  assert.deepEqual(ran, ['rename', 'edit-environment', 'terminal', 'projects', 'resume', 'restart', 'close', 'new-from-current']);

  // Restarting + non-slashable Cloud session hides restart & slash commands cleanly.
  const restartingIds = paletteActions({
    cloudSession: { id: 'agy-p2', status: 'exited', restarting: true, canEditEnvironment: false, onAction() {} },
  }).filter((a) => a.group === 'session').map((a) => a.id);
  assert.deepEqual(restartingIds, ['rename_cloud_session', 'open_cloud_terminal', 'close_cloud_session', 'new_code_session_from_current']);

  // Settings palette search finds Code via "environments" and Account via "Google OAuth".
  assert.ok(filterPaletteActions(cloudActs, 'environments').some((a) => a.id === 'settings:code'));
  assert.ok(filterPaletteActions(cloudActs, 'google oauth').some((a) => a.id === 'settings:account'));
});

// ---- 7. Usage, Account, Settings & Cores (F113, F117, Contracts #7 & #14) ----------------------------------
test('Usage cost model: cloudTelemetryToPlanLimits & summarizeCloudSessionUsage', () => {
  assert.equal(cloudTelemetryToPlanLimits(null), null);
  assert.equal(cloudTelemetryToPlanLimits({ groups: [] }), null);
  assert.equal(cloudTelemetryToPlanLimits({ five_hour: { used_percentage: 'bad' } }), null);

  // Groups payload (agy statusLine / usage --json style) orders Gemini first & parses reset times.
  const futureIso = new Date(Date.now() + 3600_000).toISOString();
  const grouped = cloudTelemetryToPlanLimits({
    quotaSummary: {
      groups: [
        { displayName: 'Claude and GPT models', buckets: [{ window: '7_day', remaining_fraction: 0.5, reset_time: futureIso }] },
        { displayName: 'Gemini Models', buckets: [{ window: '5_hour', remainingFraction: 0.25, resetTime: futureIso }, { window: 'weekly', used_percentage: 40, resetTime: futureIso }] },
      ],
    },
  }, { planTier: 'Google AI Pro' });
  assert.ok(grouped);
  assert.equal(grouped.rateLimits.limitName, 'Gemini Models');
  assert.equal(grouped.rateLimits.planType, 'Google AI Pro');
  assert.equal(grouped.rateLimits.primary.usedPercent, 75);
  assert.equal(grouped.rateLimits.primary.windowDurationMins, 300);
  assert.equal(grouped.rateLimits.secondary.usedPercent, 40);
  assert.equal(grouped.rateLimits.secondary.windowDurationMins, 10080);
  const summary = planUsageSummary(grouped);
  assert.equal(summary.plan, 'Google AI Pro');
  assert.equal(summary.top.used, 75);
  assert.equal(usagePresentation({ limits: grouped }).rows.length, 3);

  // Flat window payload clamps >100% and marks rateLimitReachedType.
  const flat = cloudTelemetryToPlanLimits({
    five_hour: { used_percentage: 120, resets_at: Math.floor(Date.now() / 1000) + 1800 },
    weekly: { remaining_fraction: 0.6 },
  });
  assert.equal(flat.rateLimits.primary.usedPercent, 100);
  assert.equal(flat.rateLimits.secondary.usedPercent, 40);
  assert.equal(flat.rateLimits.rateLimitReachedType, 'rate_limit_reached');

  // summarizeCloudSessionUsage aggregates deduplicated sessions across models.
  assert.equal(summarizeCloudSessionUsage([], {}), null);
  const usage = summarizeCloudSessionUsage(
    [
      { id: 'c1', model: 'gemini-4-neon' },
      { id: 'c1', model: 'gemini-4-neon' },
      { id: 'c2', model: 'claude-opus-5-5' },
      { id: 'c3', model: 'gemini-4-neon' },
    ],
    {
      c1: { telemetry: { model: { id: 'gemini-4-neon', display_name: 'Gemini 4 Neon' }, context_window: { total_input_tokens: 12000, total_output_tokens: 3000, cached_input_tokens: 4000 } } },
      c2: { telemetry: { model: 'claude-opus-5-5', context_window: { total_input_tokens: 4000, total_output_tokens: 1000 } } },
      c3: { telemetry: { context_window: { total_input_tokens: 0, total_output_tokens: 0 } } },
    },
  );
  assert.equal(usage.sessionCount, 2);
  assert.equal(usage.inputTokens, 16000);
  assert.equal(usage.outputTokens, 4000);
  assert.equal(usage.cachedInputTokens, 4000);
  assert.equal(usage.totalTokens, 20000);
  assert.deepEqual(usage.models.map((m) => [m.key, m.tokens, m.share]), [
    ['gemini-4-neon', 15000, 1],
    ['claude-opus-5-5', 5000, 5000 / 15000],
  ]);
});

test('SourceUsage & CloudUsageSection SSR render live Cloud token usage', () => {
  const cloudUsage = {
    totalTokens: 20000, inputTokens: 16000, outputTokens: 4000, cachedInputTokens: 4000, sessionCount: 2,
    models: [{ key: 'gemini-4-neon', name: 'Gemini 4 Neon', tokens: 15000, share: 1 }],
  };
  const sectionHtml = renderToStaticMarkup(el(UsageUi.CloudUsageSection, { cloudUsage }));
  assert.match(sectionHtml, /data-cloud-usage=""/);
  assert.match(sectionHtml, /Cloud sessions/);
  assert.match(sectionHtml, /2 sessions/);
  assert.match(sectionHtml, /Gemini Neon/);
  assert.match(sectionHtml, /20k/i);

  const pageHtml = renderToStaticMarkup(el(UsageUi.SourceUsage, {
    readUsage: async () => ({}),
    initialData: { limits: null, cloudUsage, tokenUsageError: 'local failed' },
    engine: 'antigravity',
  }));
  assert.match(pageHtml, /data-cloud-usage=""/);
  assert.doesNotMatch(pageHtml, /Couldn’t load daily usage/);
});

test('SourceAccountSettings: Antigravity Google email, Subscription plan (never bare Plan), and Cloud OAuth states', () => {
  const antigravityEngine = { engine: 'antigravity', capabilities: { remoteAgents: true } };

  const readyRows = renderHook(() => AccountUi.useAccountSettings({
    snapshot: { account: { type: 'oauth' } },
    auth: { phase: 'idle' },
    connected: true,
    busy: false,
    engine: antigravityEngine,
    cloudStatus: { available: true, signedIn: true, account: 'dev@gmail.com', isPersonalGoogle: true, planTier: 'Google AI Ultra' },
    onRefreshCloudStatus: () => {},
    onLogin: () => {},
  }));
  assert.equal(readyRows.find((r) => r.id === 'account').description, 'dev@gmail.com');
  const planRow = readyRows.find((r) => r.id === 'plan');
  assert.equal(planRow.label, 'Subscription plan', 'Contract #7: must use Subscription plan, never bare Plan');
  assert.equal(planRow.description, 'Google AI Ultra');
  const cloudRow = readyRows.find((r) => r.id === 'antigravity-cloud');
  assert.equal(cloudRow.label, 'Antigravity Cloud');
  assert.match(cloudRow.description, /Ready · signed in as dev@gmail\.com/);

  // API key mode without personal Google OAuth explains limitation and offers Sign in with Google.
  const apiKeyRows = renderHook(() => AccountUi.useAccountSettings({
    snapshot: { account: { type: 'apiKey' }, codeDesktop: { detail: 'From GEMINI_API_KEY' } },
    auth: { phase: 'idle' },
    connected: true,
    busy: false,
    engine: antigravityEngine,
    cloudStatus: { available: true, signedIn: false, account: null, isPersonalGoogle: false },
    onLogin: () => {},
  }));
  const apiCloudRow = apiKeyRows.find((r) => r.id === 'antigravity-cloud');
  assert.match(apiCloudRow.description, /personal Google account sign-in/);
  assert.match(renderToStaticMarkup(apiCloudRow.control), /Sign in with Google/);

  // Non-personal Google account warns clearly.
  const corpRows = renderHook(() => AccountUi.useAccountSettings({
    snapshot: { account: { type: 'oauth' } },
    auth: { phase: 'idle' },
    connected: true,
    busy: false,
    engine: antigravityEngine,
    cloudStatus: { available: true, signedIn: true, account: 'eng@corp.example', isPersonalGoogle: false },
    onLogin: () => {},
  }));
  assert.match(corpRows.find((r) => r.id === 'antigravity-cloud').description, /isn’t a personal Google account/);

  // CLI unavailable explains how to install agy.
  const missingCliRows = renderHook(() => AccountUi.useAccountSettings({
    snapshot: { account: null },
    auth: { phase: 'idle' },
    connected: true,
    busy: false,
    engine: antigravityEngine,
    cloudStatus: { available: false, signedIn: false },
  }));
  assert.match(missingCliRows.find((r) => r.id === 'antigravity-cloud').description, /Install Antigravity CLI/);

  // F101 / Contract #7 regression: Subscription plan is used unconditionally across Antigravity, non-Cloud bridge, and Codex cores.
  const antigravityPlanTypeRows = renderHook(() => AccountUi.useAccountSettings({
    snapshot: { account: { type: 'oauth', planType: 'pro' } },
    auth: { phase: 'idle' },
    connected: true,
    busy: false,
    engine: antigravityEngine,
  }));
  assert.equal(antigravityPlanTypeRows.find((r) => r.id === 'plan').label, 'Subscription plan');

  const nonCloudBridgeRows = renderHook(() => AccountUi.useAccountSettings({
    snapshot: { account: { type: 'apiKey', planType: 'pro' } },
    auth: { phase: 'idle' },
    connected: true,
    busy: false,
    engine: 'opencode',
  }));
  assert.equal(nonCloudBridgeRows.find((r) => r.id === 'plan').label, 'Subscription plan');

  const bridgeProviderListRows = renderHook(() => AccountUi.useAccountSettings({
    snapshot: { account: { type: 'oauth', planType: 'OpenAI, GitHub Copilot' } },
    auth: { phase: 'idle' },
    connected: true,
    busy: false,
    engine: 'opencode',
  }));
  assert.equal(bridgeProviderListRows.find((r) => r.id === 'plan').label, 'Signed in with');

  const codexRows = renderHook(() => AccountUi.useAccountSettings({
    snapshot: { account: { type: 'chatgpt', email: 'dev@example.com', planType: 'plus' }, requiresOpenaiAuth: true },
    auth: { phase: 'idle' },
    connected: true,
    busy: false,
    engine: 'codex',
  }));
  const codexPlanRow = codexRows.find((r) => r.id === 'plan');
  assert.equal(codexPlanRow.label, 'Subscription plan');
  assert.equal(codexPlanRow.description, 'Plus');

  const accountSrc = fs.readFileSync(path.join(app, 'src/source-account-settings.jsx'), 'utf8');
  assert.doesNotMatch(accountSrc, /t\(['"]Plan['"]\)/, 'source-account-settings.jsx must never use bare t("Plan")');
});

test('SourceSettings & SourceCoresSettings: forwards all 8 Cloud props, renders Environments on Code, and guards cloudBusy core switch', () => {
  const antigravityBoot = { connected: true, models: [], core: { engine: 'antigravity', capabilities: { remoteAgents: true } }, account: { account: { type: 'oauth' } }, auth: { phase: 'idle' } };
  const savedEnvironments = {
    selectedId: 'env-cloud-1',
    environments: [
      { id: 'env-cloud-1', name: 'Prod API', target: { kind: 'cloud', worker: { type: 'environment', id: `${ANTIGRAVITY_CLOUD_WORKER_PREFIX}:Backend` }, repos: [{ key: 'acme/api', branch: 'main' }] } },
      { id: 'env-local-1', name: 'Local Repo', target: { kind: 'local', cwd: '/Users/dev/app' } },
    ],
  };
  const cloudStatus = { available: true, signedIn: true, account: 'dev@gmail.com', isPersonalGoogle: true, planTier: 'Google AI Pro' };
  const cloudUsage = { totalTokens: 12000, inputTokens: 10000, outputTokens: 2000, cachedInputTokens: 0, sessionCount: 1, models: [{ key: 'gemini-4-neon', name: 'Gemini 4 Neon', tokens: 12000, share: 1 }] };

  const codeHtml = renderToStaticMarkup(el(SettingsUi.SourceSettings, {
    open: true,
    config: { threadIds: [] },
    model: 'm', effort: 'medium', permission: 'ask',
    boot: antigravityBoot, busy: false, coreBusy: false, cloudBusy: true,
    cloudStatus, onRefreshCloudStatus() {},
    savedEnvironments, onSelectEnvironment() {}, onEditEnvironment() {}, onDeleteEnvironment() {},
    cloudUsage,
    initialSection: 'code',
    desktopCall: async () => ({}), onSave: async () => ({}), onClose() {},
  }));
  assert.match(codeHtml, /Environments/);
  assert.match(codeHtml, /data-setting-id="env-antigravity-cloud-default"/);
  assert.match(codeHtml, /data-setting-id="env-env-cloud-1"/);
  assert.match(codeHtml, /Prod API/);
  assert.match(codeHtml, /Backend · acme\/api@main/);
  assert.match(codeHtml, /Default/);
  assert.match(codeHtml, /data-setting-id="env-env-local-1"/);
  assert.match(codeHtml, /Local Repo/);
  assert.match(codeHtml, /New cloud environment/);
  assert.match(codeHtml, /New environment/);

  // Account page shows Google email & Subscription plan forwarded through SourceSettings.
  const accountHtml = renderToStaticMarkup(el(SettingsUi.SourceSettings, {
    open: true, config: { threadIds: [] }, model: 'm', effort: 'medium', permission: 'ask',
    boot: antigravityBoot, busy: false, cloudStatus, onRefreshCloudStatus() {},
    initialSection: 'account', desktopCall: async () => ({}), onSave: async () => ({}), onClose() {},
  }));
  assert.match(accountHtml, /dev@gmail\.com/);
  assert.match(accountHtml, /Subscription plan/);
  assert.match(accountHtml, /Google AI Pro/);

  // Usage page renders forwarded cloudUsage immediately.
  const usageHtml = renderToStaticMarkup(el(SettingsUi.SourceSettings, {
    open: true, config: { threadIds: [] }, model: 'm', effort: 'medium', permission: 'ask',
    boot: antigravityBoot, busy: false, cloudUsage,
    initialSection: 'usage', desktopCall: async () => ({}), onSave: async () => ({}), onClose() {},
  }));
  assert.match(usageHtml, /data-cloud-usage=""/);
  assert.match(usageHtml, /Cloud sessions/);

  // Verify settingsSearch handles Environments rows safely (plain string labels, zero JSX crash).
  const envSearchHits = settingsSearch(
    [{ id: 'code', label: 'Code', icon: 'Code', keywords: ['environments', 'cloud'] }],
    [{ tab: 'code', title: 'Environments', rows: [{ id: 'env-1', label: 'Prod API', searchLabel: 'Prod API cloud environment remote agent' }] }],
    'cloud',
  );
  assert.ok(envSearchHits.length > 0);
  assert.equal(typeof envSearchHits[0].label, 'string');

  // Verify SourceCoresSettings accepts cloudBusy and guards switching when cloudBusy is true.
  const coresSrc = fs.readFileSync(path.join(app, 'src/source-settings-cores.jsx'), 'utf8');
  assert.match(coresSrc, /cloudBusy = false/);
  assert.match(coresSrc, /if \(cloudBusy\)/);
  assert.match(coresSrc, /Active cloud sessions are running or waiting for your input/);
  const coresHtml = renderToStaticMarkup(el(CoresUi.SourceCoresSettings, {
    boot: antigravityBoot, busy: false, coreBusy: false, cloudBusy: true, desktopCall: async () => ({ cores: [] }),
  }));
  assert.match(coresHtml, /Agent cores/);
});

// ---- 8. Phase 4 Regression Suite (R36, R37, R45, R46, R48, R49, R54) ----------------------------------------
test('R48: sidebar Cloud Environment filter is gated off on non-Antigravity cores and flips on reactively for Antigravity/live Cloud', () => {
  const prevFlag = globalThis.__openclaudeCloudFilterEnabled;
  const prevStore = CdsCore.store_shared92_Y.getState().hostCloudFilterEnabled;
  try {
    // Non-Antigravity core (cloudEnabled: false, no cloud sessions): "remote" omitted from AI/NI/FI.
    NavHost.setCloudFilterEnabled(false);
    assert.equal(globalThis.__openclaudeCloudFilterEnabled, false);
    assert.equal(CdsCore.store_shared92_Y.getState().hostCloudFilterEnabled, false);
    assert.equal(NavShared92.AI().includes('remote'), false, 'non-Antigravity core must not list remote/Cloud in Environment filter');
    assert.equal(NavShared92.NI([], 'remote'), false);
    assert.deepEqual(NavShared92.FI(['remote'], false, true), [], 'stale persisted remote filter must be dropped on non-Antigravity cores');

    // FrameSidebarNavHost with cloudEnabled: true turns Cloud filter on.
    renderToStaticMarkup(el(NavHost.FrameSidebarNavHost, {
      value: { mode: 'code', section: null, current: null, localSessions: [], sessionMetadata: {}, cloudEnabled: true },
    }, null));
    assert.equal(globalThis.__openclaudeCloudFilterEnabled, true);
    assert.equal(NavShared92.AI().includes('remote'), true);
    assert.equal(NavShared92.NI(['remote'], 'remote'), true);
    assert.deepEqual(NavShared92.FI(['remote'], false, true), ['remote']);

    // FrameSidebarNavHost with cloudEnabled: false and no cloudLocalSessions flips it back off.
    renderToStaticMarkup(el(NavHost.FrameSidebarNavHost, {
      value: { mode: 'code', section: null, current: null, localSessions: [], cloudLocalSessions: [], sessionMetadata: {}, cloudEnabled: false },
    }, null));
    assert.equal(globalThis.__openclaudeCloudFilterEnabled, false);
    assert.equal(NavShared92.AI().includes('remote'), false);

    // Non-empty cloudLocalSessions still enables Cloud filter even if cloudEnabled is omitted.
    NavHost.syncLocalSessions({
      localSessionsState: 'loaded',
      localSessions: [],
      cloudLocalSessions: [{ sessionId: 'cloud:agy-live-1', title: 'Live', createdAt: 1, lastActivityAt: 1, cwd: '', isArchived: false }],
    });
    assert.equal(globalThis.__openclaudeCloudFilterEnabled, true);
    assert.equal(CdsCore.store_shared92_Y.getState().hostCloudFilterEnabled, true);
    assert.equal(NavShared92.AI().includes('remote'), true);

    // Generated shared-20 zD/qD subscribe reactively to hostCloudFilterEnabled so core switches invalidate React Compiler caches.
    const shared20Src = fs.readFileSync(path.join(app, 'src/generated/frame-sidebar-nav/shared-20.mjs'), 'utf8');
    assert.match(shared20Src, /function zD\(\)[\s\S]{0,300}hostCloudFilterEnabled/);
    assert.match(shared20Src, /function qD\(\)[\s\S]{0,400}hostCloudFilterEnabled/);
  } finally {
    NavHost.setCloudFilterEnabled(prevFlag === true);
    if (prevStore !== undefined) CdsCore.store_shared92_Y.setState({ hostCloudFilterEnabled: prevStore });
  }
});

test('R49: CloudAwaitingHoverCardBody localizes prompt title, body/detail/reason, warning, numbered option labels, and input aria-labels in zh-CN', () => {
  try {
    setBothLocales('zh-CN');
    const approvalHtml = renderToStaticMarkup(el(AwaitingBody.CloudAwaitingHoverCardBody, {
      cloudId: 'agy-zh-1',
      prompt: {
        kind: 'approval',
        title: 'Run this command?',
        body: 'Accessing workspace: /repo/app',
        reason: 'Reason: Inspect git status',
        warning: 'Do you want to proceed?',
        selectedIndex: 0,
        options: [
          { index: 0, label: '1. Yes, allow once', selected: true },
          { index: 1, label: '2. No, deny' },
        ],
        escAllowed: true,
      },
      onRespond: () => {},
      onOpen: () => {},
    }));
    assert.match(approvalHtml, /要运行此命令吗？/);
    assert.match(approvalHtml, /正在访问工作区：\/repo\/app/);
    assert.match(approvalHtml, /要继续吗？/);
    assert.match(approvalHtml, /是，允许一次/);
    assert.match(approvalHtml, /否，拒绝/);
    assert.doesNotMatch(approvalHtml, /Run this command\?|Yes, allow once|No, deny|Accessing workspace:|Do you want to proceed\?/);
    assert.doesNotMatch(approvalHtml, /data-cloud-hover-cancel=""/, 'stripped "2. No, deny" must be detected as explicit deny');

    const authHtml = renderToStaticMarkup(el(AwaitingBody.CloudAwaitingHoverCardBody, {
      cloudId: 'agy-zh-2',
      prompt: { kind: 'auth', title: 'Sign in required', body: 'Then paste the authorization code from the page:', options: [], expectsTextInput: true },
      onRespond: () => {},
    }));
    assert.match(authHtml, /然后粘贴页面上的授权码：/);
    assert.match(authHtml, /placeholder="粘贴授权码…"/);
    assert.match(authHtml, /aria-label="授权码"/);
    assert.doesNotMatch(authHtml, /aria-label="[^"]*…"/);

    const replyHtml = renderToStaticMarkup(el(AwaitingBody.CloudAwaitingHoverCardBody, {
      cloudId: 'agy-zh-3',
      prompt: { kind: 'question', title: 'Input required', options: [], expectsTextInput: true },
      onRespond: () => {},
    }));
    assert.match(replyHtml, /placeholder="回复…"/);
    assert.match(replyHtml, /aria-label="回复"/);
  } finally {
    setBothLocales('en-US');
  }
});

test('R45: v4ArchiveShortcut stands down when v4 codeRowSelection or longPressMultiSelectStore is active and legacy deduplicates keys', async () => {
  const sidebarSrc = fs.readFileSync(path.join(app, 'src/source-sidebar.jsx'), 'utf8');
  assert.match(sidebarSrc, /const keys = \[\.\.\.new Set\(/, 'legacy archiveShortcut restores Set deduplication');

  await withPreviewDom(async (dom) => {
    const { act } = React;
    const host = dom.document.body.appendChild(dom.document.createElement('div'));
    // Build a minimal v4 sidebar DOM with two Code rows so v4ArchiveShortcut can locate `current` and its neighbour.
    const aside = dom.document.createElement('aside');
    aside.setAttribute('class', 'dframe-sidebar');
    const recents = dom.document.createElement('div');
    recents.setAttribute('class', 'dframe-recents-by-mode');
    recents.setAttribute('data-mode', 'code');
    const codePane = dom.document.createElement('div');
    codePane.setAttribute('data-kind', 'code');
    const clicked = [];
    for (const id of ['loc-1', 'loc-2']) {
      const row = dom.document.createElement('div');
      row.setAttribute('data-jump-hint-row', '');
      row.setAttribute('data-row-key', `code:${id}`);
      const btn = dom.document.createElement('button');
      btn.setAttribute('data-row-main-button', '');
      btn.scrollIntoView = () => {};
      btn.click = () => { clicked.push(id); };
      row.appendChild(btn);
      codePane.appendChild(row);
    }
    recents.appendChild(codePane);
    aside.appendChild(recents);
    dom.document.body.appendChild(aside);

    const keyListeners = [];
    const origAdd = dom.window.addEventListener.bind(dom.window);
    const origRemove = dom.window.removeEventListener.bind(dom.window);
    dom.window.addEventListener = (type, fn, opts) => {
      if (type === 'keydown') keyListeners.push(fn);
      return origAdd(type, fn, opts);
    };
    dom.window.removeEventListener = (type, fn, opts) => {
      const i = keyListeners.indexOf(fn);
      if (type === 'keydown' && i >= 0) keyListeners.splice(i, 1);
      return origRemove(type, fn, opts);
    };
    if (typeof dom.document.getElementById !== 'function') dom.document.getElementById = () => null;
    if (typeof globalThis.CSS === 'undefined') globalThis.CSS = { escape: (s) => String(s) };

    const actions = [];
    const root = createRoot(host);
    const fireArchiveChord = () => {
      const ev = {
        key: 'Backspace',
        code: 'Backspace',
        metaKey: true,
        shiftKey: true,
        ctrlKey: false,
        altKey: false,
        repeat: false,
        defaultPrevented: false,
        target: dom.document.body,
        preventDefault() { this.defaultPrevented = true; },
      };
      for (const fn of [...keyListeners]) fn(ev);
      return ev;
    };
    try {
      await act(async () => {
        root.render(el(SidebarUi.SourceSidebar, {
          slot: 'overlays',
          mode: 'code',
          section: 'new',
          current: 'loc-1',
          sessions: [
            { id: 'loc-1', name: 'One', cwd: '/tmp', updatedAt: 10 },
            { id: 'loc-2', name: 'Two', cwd: '/tmp', updatedAt: 9 },
          ],
          state: { active: {} },
          sessionMetadata: {},
          onSessionAction: (action, session) => { actions.push([action, session.id]); return Promise.resolve(); },
        }));
      });

      // 1. v4 codeRowSelection has selected rows -> ⌘⇧⌫ must NOT archive active Local Code session.
      CodeRowSelection.setState({ selectedKeys: new Set(['code:loc-2']), anchorKey: 'code:loc-2', anchorDomain: 'code' });
      const evSelected = fireArchiveChord();
      assert.equal(evSelected.defaultPrevented, false);
      assert.deepEqual(actions, []);
      CodeRowSelection.getState().clear();

      // 2. longPressMultiSelectStore is active -> ⌘⇧⌫ must NOT archive active Local Code session.
      SsrLongPressStore.enter('code');
      const evLongPress = fireArchiveChord();
      assert.equal(evLongPress.defaultPrevented, false);
      assert.deepEqual(actions, []);
      SsrLongPressStore.exit();

      // 3. No multi-selection -> ⌘⇧⌫ archives active Local Code session normally and selects neighbour.
      const evNormal = fireArchiveChord();
      assert.equal(evNormal.defaultPrevented, true);
      await Promise.resolve();
      await Promise.resolve();
      assert.deepEqual(actions, [['archive', 'loc-1']]);
      assert.deepEqual(clicked, ['loc-2']);
    } finally {
      CodeRowSelection.getState().clear();
      SsrLongPressStore.exit();
      longPressMultiSelectStore.exit();
      await act(async () => { root.unmount(); });
    }
  });
});

test('R46: resolveCycleList & resolveSidebarListRoot respect data-mode, direct child panes, and display:none (React Activity)', () => {
  const v4Row = (key) => h(
    'div',
    { 'data-row-key': key, 'data-jump-hint-row': '' },
    h('a', { 'data-row-main-button': '', 'data-name': key }),
  );
  // Real HostSidebarNavBody order: ["chat", "cowork", "code"], with inactive panes hidden via display: none !important (NO [hidden] attr),
  // plus a nested [data-kind="epitaxy-projects"] inside [data-kind="code"].
  const chatPane = h('div', { 'data-kind': 'chat', style: 'display: none !important' }, v4Row('chat:c-1'));
  chatPane.style = { display: 'none' };
  const coworkPane = h('div', { 'data-kind': 'cowork', style: 'display: none !important' }, v4Row('cowork:cw-1'));
  coworkPane.style = { display: 'none' };
  const nestedProjects = h('div', { 'data-kind': 'epitaxy-projects' }, v4Row('code:nested-proj'));
  const codePane = h('div', { 'data-kind': 'code' }, nestedProjects, v4Row('code:loc-1'), v4Row('code:loc-2'));

  const aside = h('aside', { class: 'dframe-sidebar' },
    h('div', { class: 'dframe-recents-by-mode', 'data-mode': 'code' }, chatPane, coworkPane, codePane),
  );
  const doc = makeDoc(h('body', {}, aside));

  // Omitting mode (as createSessionChordArchiveCommit does) must return Code buttons, NEVER hidden Chat pane!
  const omitted = sidebarCycleButtons(doc);
  assert.deepEqual(omitted.buttons.map((b) => b.getAttribute('data-name')), ['code:nested-proj', 'code:loc-1', 'code:loc-2']);
  assert.equal(SidebarUi.resolveSidebarListRoot({ current: null }, true, null, doc), codePane);

  // Even without data-mode attribute, display:none on chat & cowork skips them and selects direct child [data-kind="code"].
  const noModeAside = h('aside', { class: 'dframe-sidebar' },
    h('div', { class: 'dframe-recents-by-mode' }, chatPane, coworkPane, codePane),
  );
  const noModeDoc = makeDoc(h('body', {}, noModeAside));
  assert.equal(SidebarUi.resolveSidebarListRoot({ current: null }, true, null, noModeDoc), codePane);
  assert.deepEqual(sidebarCycleButtons(noModeDoc).buttons.map((b) => b.getAttribute('data-name')), ['code:nested-proj', 'code:loc-1', 'code:loc-2']);

  // Computed-style display:none (CSS rule hiding inactive panes without inline style or [hidden]) is also respected.
  const cssHiddenChat = h('div', { 'data-kind': 'chat' }, v4Row('chat:css-hidden'));
  const cssVisibleCode = h('div', { 'data-kind': 'code' }, v4Row('code:css-visible'));
  const cssDoc = makeDoc(h('body', {}, h('aside', { class: 'dframe-sidebar' },
    h('div', { class: 'dframe-recents-by-mode' }, cssHiddenChat, cssVisibleCode),
  )));
  const origGetComputedStyle = globalThis.getComputedStyle;
  globalThis.getComputedStyle = (node) => ({ display: node === cssHiddenChat ? 'none' : 'block' });
  try {
    assert.deepEqual(sidebarCycleButtons(cssDoc).buttons.map((b) => b.getAttribute('data-name')), ['code:css-visible']);
    assert.equal(SidebarUi.resolveSidebarListRoot({ current: null }, true, null, cssDoc), cssVisibleCode);
  } finally {
    globalThis.getComputedStyle = origGetComputedStyle;
  }
});

test('R36 & R54: raw Cloud sessions parse repoInfo, default Cloud labels localize in zh-CN and never stick after switching to en-US', () => {
  // Raw antigravity-cloud-service.cjs session (id: agy-cloud-<hex>, NO isCloud/sessionType/"cloud:" prefix).
  const rawBound = {
    id: 'agy-cloud-1a2b3c4d5e6f',
    environmentId: ANTIGRAVITY_CLOUD_DEFAULT_ID,
    environmentName: 'Antigravity Cloud',
    repos: [{ key: 'acme/api', branch: 'main' }],
  };
  assert.deepEqual(parseCloudRepoInfo(rawBound), { owner: 'acme', name: 'api', branch: 'main' });

  const rawUnbound = {
    id: 'agy-cloud-deadbeef1234',
    environmentId: ANTIGRAVITY_CLOUD_DEFAULT_ID,
    environmentName: 'Antigravity Cloud',
  };

  try {
    // zh-CN: no raw English "Antigravity Cloud" or "Cloud", and no spurious sidebar subtitle for unbound default Cloud.
    setBothLocales('zh-CN');
    assert.deepEqual(parseCloudRepoInfo(rawUnbound, { fallbackToCloud: true }), { owner: '', name: 'Antigravity 云端' });
    assert.equal(parseCloudRepoInfo(rawUnbound, { fallbackToCloud: false }), undefined);
    assert.equal(
      parseCloudRepoInfo({ id: 'cloud:agy-1', isCloud: true, environmentName: 'Antigravity 云端' }, { fallbackToCloud: false }),
      undefined,
      'R36: already-localized zh-CN default environment name must not leak as sidebar repo subtitle',
    );
    assert.deepEqual(parseCloudRepoInfo({ isCloud: true }, { fallbackToCloud: true }), { owner: '', name: '云端' });

    const navZh = NavHost.normalizeCloudNavRecord({
      sessionId: 'cloud:agy-zh',
      environmentName: 'Antigravity 云端',
      repoInfo: { owner: '', name: 'Antigravity 云端' },
    });
    assert.equal(navZh.environmentName, 'Antigravity 云端');
    assert.equal(navZh.repoInfo, undefined);

    assert.equal(paletteSessionMeta({ isCloud: true, environmentName: 'Antigravity Cloud' }).subtitle, 'Antigravity 云端');

    const usageZh = summarizeCloudSessionUsage(
      [{ id: 'c1' }],
      { c1: { telemetry: { context_window: { total_input_tokens: 100, total_output_tokens: 50 } } } },
    );
    assert.equal(usageZh.models[0].name, 'Antigravity 云端');

    const usageHtmlZh = renderToStaticMarkup(el(UsageUi.CloudUsageSection, {
      cloudUsage: { totalTokens: 150, inputTokens: 100, outputTokens: 50, sessionCount: 1, models: [{ key: 'antigravity-cloud', name: 'Antigravity Cloud', tokens: 150, share: 1 }] },
    }));
    assert.match(usageHtmlZh, /Antigravity 云端/);
    assert.doesNotMatch(usageHtmlZh, />Antigravity Cloud</);

    // Switch back to en-US: legacy persisted "Antigravity 云端" must render as "Antigravity Cloud", never stick in zh-CN!
    setBothLocales('en-US');
    assert.deepEqual(parseCloudRepoInfo({ isCloud: true, environmentName: 'Antigravity 云端' }, { fallbackToCloud: true }), { owner: '', name: 'Antigravity Cloud' });
    assert.equal(parseCloudRepoInfo({ isCloud: true, environmentName: 'Antigravity 云端' }, { fallbackToCloud: false }), undefined);

    const navEn = NavHost.normalizeCloudNavRecord({
      sessionId: 'cloud:agy-en',
      environmentName: 'Antigravity 云端',
      repoInfo: { owner: '', name: 'Antigravity 云端' },
    });
    assert.equal(navEn.environmentName, 'Antigravity Cloud');
    assert.equal(navEn.repoInfo, undefined);

    assert.equal(paletteSessionMeta({ isCloud: true, environmentName: 'Antigravity 云端' }).subtitle, 'Antigravity Cloud');

    const usageHtmlEn = renderToStaticMarkup(el(UsageUi.CloudUsageSection, {
      cloudUsage: { totalTokens: 150, inputTokens: 100, outputTokens: 50, sessionCount: 1, models: [{ key: 'antigravity-cloud', name: 'Antigravity 云端', tokens: 150, share: 1 }] },
    }));
    assert.match(usageHtmlEn, /Antigravity Cloud/);
    assert.doesNotMatch(usageHtmlEn, /Antigravity 云端/);
  } finally {
    setBothLocales('en-US');
  }
});

test('R37: Settings Cloud & Environments wrap multi-button bars at <=639px and align env-new with sibling leading rows', () => {
  const antigravityBoot = { connected: true, models: [], core: { engine: 'antigravity', capabilities: { remoteAgents: true } }, account: { account: { type: 'oauth' } }, auth: { phase: 'idle' } };
  const codeWithCloudHtml = renderToStaticMarkup(el(SettingsUi.SourceSettings, {
    open: true,
    config: { threadIds: [] },
    model: 'm', effort: 'medium', permission: 'ask',
    boot: antigravityBoot, busy: false,
    savedEnvironments: { selectedId: ANTIGRAVITY_CLOUD_DEFAULT_ID, environments: [] },
    onSelectEnvironment() {}, onEditEnvironment() {}, onDeleteEnvironment() {},
    initialSection: 'code',
    desktopCall: async () => ({}), onSave: async () => ({}), onClose() {},
  }));
  const envNewRow = codeWithCloudHtml.split('data-setting-id="env-new"')[1]?.slice(0, 120) ?? '';
  assert.match(envNewRow, /data-leading=""/, 'R37: env-new must carry data-leading="" to align with sibling Environment rows above it');

  // Non-Cloud core with zero saved environments has no leading sibling rows, so env-new stays flush-left.
  const codexBoot = { connected: true, models: [], core: { engine: 'codex', capabilities: {} }, account: { account: null }, auth: { phase: 'idle' } };
  const codeEmptyHtml = renderToStaticMarkup(el(SettingsUi.SourceSettings, {
    open: true,
    config: { threadIds: [] },
    model: 'm', effort: 'medium', permission: 'ask',
    boot: codexBoot, busy: false,
    savedEnvironments: { selectedId: null, environments: [] },
    onEditEnvironment() {},
    initialSection: 'code',
    desktopCall: async () => ({}), onSave: async () => ({}), onClose() {},
  }));
  const envNewEmptyRow = codeEmptyHtml.split('data-setting-id="env-new"')[1]?.slice(0, 120) ?? '';
  assert.doesNotMatch(envNewEmptyRow, /data-leading=""/);

  const accountCss = fs.readFileSync(path.join(app, 'src/source-account-settings.css'), 'utf8');
  assert.match(accountCss, /@media\(max-width:639px\)[\s\S]*\[data-setting-id=antigravity-cloud\][\s\S]*\[data-setting-id\^=env-\][\s\S]*flex-wrap:wrap/);
  assert.match(accountCss, /@media\(max-width:639px\)[\s\S]*\[data-leading\]>\.ss-row-top>\.ss-control\{padding-inline-start:44px\}/);
});

test('R20: CloudAwaitingHoverCardBody renders 0-based parsed questionIndex as 1-based and clamps out-of-range values', async () => {
  const { createVtScreen, extractCloudTranscript } = await import('../electron/antigravity-cloud-parser.mjs');
  for (const [num, expectedIdx] of [[1, 0], [3, 2]]) {
    const vt = createVtScreen({ cols: 100, rows: 25 });
    vt.write(
      `Question ${num} of 3\r\n` +
      'Choose deployment region:\r\n' +
      '  > 1. us-central1\r\n' +
      '    2. europe-west1\r\n' +
      '  ↑/↓ Navigate · enter Confirm · esc to cancel\r\n',
    );
    const snap = extractCloudTranscript(vt, { telemetry: { agent_state: 'working' }, running: true });
    assert.equal(snap.pendingPrompt?.questionIndex, expectedIdx);
    const html = renderToStaticMarkup(el(AwaitingBody.CloudAwaitingHoverCardBody, {
      cloudId: `agy-q-${num}`,
      prompt: snap.pendingPrompt,
      onRespond: () => {},
      onOpen: () => {},
    }));
    assert.ok(html.includes(`>${num}/3<`), `Expected ${num}/3 in hover card, got ${html}`);
  }
  const clampedHigh = renderToStaticMarkup(el(AwaitingBody.CloudAwaitingHoverCardBody, {
    cloudId: 'agy-q-high',
    prompt: { kind: 'question', title: 'High', questionIndex: 3, questionCount: 3, options: [{ index: 0, label: 'OK' }] },
    onRespond: () => {},
  }));
  assert.match(clampedHigh, />3\/3</);
  assert.doesNotMatch(clampedHigh, />4\/3</);
  const clampedLow = renderToStaticMarkup(el(AwaitingBody.CloudAwaitingHoverCardBody, {
    cloudId: 'agy-q-low',
    prompt: { kind: 'question', title: 'Low', questionIndex: -3, questionCount: 3, options: [{ index: 0, label: 'OK' }] },
    onRespond: () => {},
  }));
  assert.match(clampedLow, />1\/3</);
});
