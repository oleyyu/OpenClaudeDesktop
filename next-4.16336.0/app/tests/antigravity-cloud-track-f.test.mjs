import './support/official-dom-at-load.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { event as fakeEvent, find as findNode, mount, withEnvironment } from './fixtures/split-tiles-fake-dom.mjs';

import {
  CLOUD_DRAFTS_STORAGE_KEY,
  createCloudSessionStore,
  createSplitViewStore,
} from '../src/split-view-store.mjs';
import {
  emptySplit,
  restoreSplit,
  splitLayout,
} from '../src/split-view-model.mjs';
import { environmentDeleteTargets } from '../src/environment-delete-model.mjs';
import { CHIN_MENU_KINDS, resolveChinRequest } from '../src/chin-shortcuts.mjs';

const APP = path.resolve(import.meta.dirname, '..');
const read = (rel) => fs.readFileSync(path.join(APP, rel), 'utf8');

function createMemoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
    dump: () => Object.fromEntries(map),
  };
}

// ---- 1. Shared Cloud Session Store & Split View Store (F023, F025, F044, F045, F075, F077, F085, F113) ----
test('createCloudSessionStore shares live sessions, drafts, picker hints, per-session sending, queues, unread, pins, restartGen & tokenTotals across panes', () => {
  const storage = createMemoryStorage();
  const store = createCloudSessionStore({ storage });

  let notifications = 0;
  const off = store.subscribe(() => { notifications += 1; });

  // Sessions sorted deterministically by createdAt, id.
  store.setSessions([
    { id: 'c2', createdAt: 200, status: 'running' },
    { id: 'c1', createdAt: 100, status: 'running' },
  ]);
  store.setLoaded(true);
  assert.deepEqual(store.getSnapshot().sessions.map((s) => s.id), ['c1', 'c2']);
  assert.equal(store.getSnapshot().loaded, true);

  // Drafts persist to localStorage and survive rehydration / pane moves (F085).
  store.setDraft('c1', 'hello cloud');
  store.setDraft('c1', (prev) => `${prev} world`);
  assert.equal(store.getSnapshot().drafts.c1, 'hello cloud world');
  const rehydrated = createCloudSessionStore({ storage });
  assert.equal(rehydrated.getSnapshot().drafts.c1, 'hello cloud world');

  // Picker hints survive across pane moves (F085).
  store.setPickerHint('c1', '/projects');
  assert.equal(store.getSnapshot().pickerHints.c1, '/projects');
  store.clearPickerHint('c1');
  assert.equal(store.getSnapshot().pickerHints.c1, undefined);

  // Per-session sending isolates c1 from c2 (F025).
  store.setSending('c1', true);
  assert.equal(store.getSnapshot().sending.c1, true);
  assert.equal(store.getSnapshot().sending.c2, undefined);

  // noteRestarted tracks restart generation and clears stopping/sending/restarting (F075).
  store.setStopping('c1', true);
  store.setRestarting('c1', true);
  store.noteRestarted('c1', 3);
  assert.equal(store.getSnapshot().restartGen.c1, 3);
  assert.equal(store.getSnapshot().stopping.c1, undefined);
  assert.equal(store.getSnapshot().sending.c1, undefined);
  assert.equal(store.getSnapshot().restarting.c1, undefined);

  // Unread preserves explicit flag when later implicit markUnread fires (F044).
  store.markUnread('c2', { explicit: true });
  store.markUnread('c2', { explicit: false });
  assert.deepEqual(store.getSnapshot().unreadIds.c2, { unread: true, explicitUnread: true });
  store.markRead('c2');
  assert.equal(store.getSnapshot().unreadIds.c2, undefined);

  // Queued follow-ups support enqueue, reorder, cancel, popLast, dequeue, and clear (F023).
  const q1 = store.enqueueFollowUp('c1', 'first follow-up');
  const q2 = store.enqueueFollowUp('c1', 'second follow-up');
  const q3 = store.enqueueFollowUp('c1', 'third follow-up');
  assert.equal(q1.input[0].text, 'first follow-up');
  store.reorderFollowUps('c1', q3.id, q1.id);
  assert.deepEqual(store.getSnapshot().queuedFollowUps.c1.map((e) => e.id), [q3.id, q1.id, q2.id]);
  const popped = store.popLastFollowUp('c1');
  assert.equal(popped.id, q2.id);
  const cancelled = store.cancelFollowUp('c1', q1.id);
  assert.equal(cancelled.id, q1.id);
  const dequeued = store.dequeueFollowUp('c1');
  assert.equal(dequeued.id, q3.id);
  assert.equal(store.getSnapshot().queuedFollowUps.c1, undefined);

  // Pins sync cleanly with cloud: prefix normalization (F045).
  store.setPinned('cloud:c1', true);
  assert.equal(store.getSnapshot().pinnedIds.c1, true);
  store.syncPinnedIds(new Set(['cloud:c2']));
  assert.deepEqual(store.getSnapshot().pinnedIds, { c2: true });

  // Token totals track high-water marks (F113).
  store.recordTokenTotals('c1', { total_input_tokens: 1200, total_output_tokens: 400, cached_input_tokens: 200 }, 'gemini-2.5-pro');
  store.recordTokenTotals('c1', { total_input_tokens: 900, total_output_tokens: 600 }, 'gemini-2.5-pro');
  assert.deepEqual(store.getSnapshot().tokenTotals.c1, {
    inputTokens: 1200,
    outputTokens: 600,
    cachedInputTokens: 200,
    totalTokens: 1600,
    modelId: 'gemini-2.5-pro',
  });

  // Shared auth status and sign-in state sync across primary & secondary Split View panes (Contract #9).
  assert.equal(store.getSnapshot().status, null);
  assert.equal(store.getSnapshot().signingIn, false);
  const authStatus = { available: true, signedIn: false, isPersonalGoogle: false, account: null };
  store.setStatus(authStatus);
  assert.deepEqual(store.getSnapshot().status, authStatus);
  store.setSigningIn(true);
  assert.equal(store.getSnapshot().signingIn, true);
  // Secondary pane signing in completes/cancels via primary pane status event -> both clear signingIn and get fresh status.
  const cancelledStatus = { available: true, signedIn: true, isPersonalGoogle: false, account: 'eng@corp.example' };
  store.setStatus(cancelledStatus);
  store.setSigningIn(false);
  assert.deepEqual(store.getSnapshot().status, cancelledStatus);
  assert.equal(store.getSnapshot().signingIn, false);

  // removeSession clears every map and removes persisted draft from storage (without wiping shared auth status).
  store.removeSession('c1');
  assert.deepEqual(store.getSnapshot().sessions.map((s) => s.id), ['c2']);
  assert.equal(store.getSnapshot().drafts.c1, undefined);
  assert.equal(storage.getItem(CLOUD_DRAFTS_STORAGE_KEY), null);
  assert.deepEqual(store.getSnapshot().status, cancelledStatus);

  // reset wipes store cleanly, including status and signingIn.
  store.setSigningIn(true);
  store.reset();
  assert.deepEqual(store.getSnapshot().sessions, []);
  assert.equal(store.getSnapshot().loaded, false);
  assert.equal(store.getSnapshot().status, null);
  assert.equal(store.getSnapshot().signingIn, false);
  assert.ok(notifications > 0);
  off();
});

test('createSplitViewStore.shownSessionIds & restoreSplit honor explicit options.primary for cloud:* layouts (F035, F085, F090)', () => {
  // restoreSplit deduplicates caller-provided options.primary even before side 0 commits reportSide.
  const saved = {
    panes: [
      { sessionId: 'cloud:agy-1', col: 1, row: 0 },
      { sessionId: 'cloud:agy-2', col: 2, row: 0 },
    ],
    colWeights: [1, 1, 1],
    rowSplit: 0.5,
    active: 1,
  };
  const restored = restoreSplit(emptySplit, saved, {
    known: (id) => id === 'cloud:agy-1' || id === 'cloud:agy-2',
    primary: 'cloud:agy-1',
  });
  assert.equal(restored.state.open, true);
  assert.deepEqual(restored.state.panes.map((p) => p.initial), ['cloud:agy-2']);
  assert.deepEqual(restored.state.sides.slice(1).map((s) => s.current), ['cloud:agy-2']);
  assert.deepEqual(splitLayout(restored.state)?.split?.panes?.map((p) => p.sessionId), ['cloud:agy-2']);

  // Fallback to state.sides[0].current when options.primary is omitted stays intact.
  const splitStore = createSplitViewStore();
  splitStore.reportSide(0, { current: 'cloud:agy-1', title: 'Cloud One' });
  splitStore.open('cloud:agy-2');
  splitStore.reportSide(1, { current: 'cloud:agy-2', title: 'Cloud Two' });
  assert.deepEqual([...splitStore.shownSessionIds()].sort(), ['cloud:agy-1', 'cloud:agy-2']);
  const layout = splitLayout(splitStore.getState());
  assert.equal(layout.current, 'cloud:agy-1');
  assert.deepEqual(layout.split?.panes?.map((p) => p.sessionId), ['cloud:agy-2']);
});

// ---- 2. SourceFindBar F034 terminal isolation + F086 Split View CSS.highlights ownership & onOpenChange ----
test('SourceFindBar yields Cmd+F/Cmd+G inside terminal panes (F034) and isolates CSS.highlights + per-pane onOpenChange (F086)', async () => {
  const src = read('src/source-find-bar.jsx');
  // F034: yields keyboard shortcuts to SourceTerminalFind inside .stp-pane and .acv-terminal-pane.
  assert.match(src, /if \(event\.target\?\.closest\?\.\("\.stp-pane, \.acv-terminal-pane"\)\) return;/);
  // F086: module-level CSS.highlights ownership, shortcuts gate, onOpenChange, and imperative isOpen().
  assert.match(src, /let activeHighlightOwner = null;/);
  assert.match(src, /if \(!latest\.current\.shortcuts\) return;/);
  assert.match(src, /activeHighlightOwner === ownerId \|\| activeHighlightOwner === null/);
  assert.match(src, /isOpen:\s*\(\)\s*=>\s*latest\.current\.open === true/);
  assert.match(src, /latest\.current\.onOpenChange\?\.\(true\)/);
  assert.match(src, /latest\.current\.onOpenChange\?\.\(false\)/);
  // Existing pinned lines preserved cleanly.
  assert.match(src, /if \(!enabled \|\| !shortcuts\) return undefined;/);
  assert.match(src, /if \(switched && latest\.current\.query\) \{ input\.current\.cancel\(\); runRef\.current\(latest\.current\.query, "new"\); \}/);
  assert.match(src, /useEffect\(\(\) => \(\) => \{ input\.current\?\.cancel\(\); paint\(\[\], -1\); \}, \[\]\);/);
  assert.match(src, /role="search" tabIndex=\{-1\} data-find-provider-scope=""/);
  assert.match(src, /pane\.closest\?\.\("\.split-host\[data-split\]"\)/);

  // Mounted DOM test: F034 Cmd+F yields inside .acv-terminal-pane / .stp-pane, opens outside,
  // and F086 active pane owns CSS.highlights while inactive Split View pane does not clobber it.
  const server = await createServer({
    configFile: false,
    root: APP,
    plugins: [react()],
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    appType: 'custom',
    logLevel: 'error',
  });
  const prevCSS = globalThis.CSS;
  const prevHighlightCtor = globalThis.Highlight;
  const prevMO = globalThis.MutationObserver;
  const prevHTMLElement = globalThis.HTMLElement;
  const prevRAF = globalThis.requestAnimationFrame;
  const prevCAF = globalThis.cancelAnimationFrame;
  try {
    const { SourceFindBar, FindBarErrorBoundary } = await server.ssrLoadModule('/src/source-find-bar.jsx');
    const { onRenderErrorReported } = await server.ssrLoadModule('/src/render-error-reporter.mjs');
    const html = renderToStaticMarkup(React.createElement(SourceFindBar, {
      enabled: true,
      shortcuts: true,
      sessionKey: 'cloud:agy-1',
      onOpenChange: () => {},
      getScope: () => null,
      scroll: { reveal: () => false },
    }));
    assert.equal(html, '');

    await withEnvironment({}, async (env) => {
      // Support comma-separated class selectors (".stp-pane, .acv-terminal-pane") in the fake DOM.
      const baseMatches = env.Element.prototype.matches;
      env.Element.prototype.matches = function matches(selector) {
        return String(selector).split(',').some((part) => baseMatches.call(this, part.trim()));
      };
      env.Element.prototype.select = function select() {};
      env.document.head = env.document.documentElement.appendChild(new env.Element('head'));
      env.document.getElementById = (id) => env.document.head.childNodes.find((n) => n.id === id) ?? null;
      env.window.requestAnimationFrame = (fn) => setTimeout(fn, 0);
      env.window.cancelAnimationFrame = (id) => clearTimeout(id);
      globalThis.requestAnimationFrame = env.window.requestAnimationFrame;
      globalThis.cancelAnimationFrame = env.window.cancelAnimationFrame;
      globalThis.MutationObserver = class { observe() {} disconnect() {} };
      globalThis.HTMLElement = env.Element;

      const highlightsMap = new Map();
      globalThis.CSS = { ...(prevCSS || {}), highlights: highlightsMap };
      globalThis.Highlight = class FakeHighlight {
        constructor(...ranges) { this.ranges = ranges; }
      };

      const scopeA = env.document.body.appendChild(new env.Element('div'));
      const termBox = env.document.body.appendChild(new env.Element('div'));
      termBox.className = 'acv-terminal-pane';
      const termInput = termBox.appendChild(new env.Element('div'));
      const localTermBox = env.document.body.appendChild(new env.Element('div'));
      localTermBox.className = 'stp-pane';
      const localTermInput = localTermBox.appendChild(new env.Element('div'));

      const openEvents = [];
      const refA = React.createRef();
      const refB = React.createRef();
      const view = await mount(env, React.createElement(React.Fragment, null,
        React.createElement(SourceFindBar, {
          ref: refA,
          enabled: true,
          shortcuts: true,
          sessionKey: 'cloud:agy-1',
          onOpenChange: (v) => openEvents.push(['A', v]),
          getScope: () => scopeA,
          scroll: { reveal: () => false },
        }),
        React.createElement(SourceFindBar, {
          ref: refB,
          enabled: true,
          shortcuts: false,
          sessionKey: 'cloud:agy-2',
          onOpenChange: (v) => openEvents.push(['B', v]),
          getScope: () => scopeA,
          scroll: { reveal: () => false },
        }),
      ));

      // F034: Cmd+F originating inside .acv-terminal-pane or .stp-pane must NOT open SourceFindBar.
      await view.run(() => {
        env.window.dispatchEvent(fakeEvent('keydown', { key: 'f', code: 'KeyF', metaKey: true, target: termInput }));
        env.window.dispatchEvent(fakeEvent('keydown', { key: 'f', code: 'KeyF', metaKey: true, target: localTermInput }));
      });
      assert.equal(refA.current.isOpen(), false, 'Cmd+F inside terminal panes yields to SourceTerminalFind');
      assert.equal(refB.current.isOpen(), false);
      assert.deepEqual(openEvents, []);

      // Cmd+F outside terminal panes opens ONLY the active pane's SourceFindBar (shortcuts=true).
      await view.run(() => {
        env.window.dispatchEvent(fakeEvent('keydown', { key: 'f', code: 'KeyF', metaKey: true, target: env.document.body }));
      });
      assert.equal(refA.current.isOpen(), true, 'Cmd+F outside terminal opens active pane FindBar');
      assert.equal(refB.current.isOpen(), false, 'inactive pane FindBar stays closed');
      assert.deepEqual(openEvents, [['A', true]]);

      // Closing pane A fires onOpenChange(false).
      await view.run(() => {
        refA.current.close();
      });
      assert.equal(refA.current.isOpen(), false);
      assert.deepEqual(openEvents, [['A', true], ['A', false]]);

      await view.unmount();

      // Mandatory Design Correction #10: FindBarErrorBoundary catches throws silently without
      // affecting sibling .conversation content or bubbling to an outer boundary, calls onError
      // to release held transcript rows, preserves child mounts across normal resetKey switches,
      // and resets automatically when resetKey changes after an error.
      const prevConsoleError = console.error;
      const reportedErrors = [];
      const offReport = onRenderErrorReported((payload) => reportedErrors.push(payload));
      console.error = () => {};
      try {
        let mountCount = 0;
        let outerCaught = false;
        let onErrorCount = 0;
        class OuterBoundary extends React.Component {
          constructor(props) { super(props); this.state = { caught: false }; }
          static getDerivedStateFromError() { outerCaught = true; return { caught: true }; }
          render() { return this.state.caught ? React.createElement('div', null, 'outer-fallback') : this.props.children; }
        }
        function FlakyFindChild({ shouldThrow, label }) {
          React.useEffect(() => { mountCount += 1; }, []);
          if (shouldThrow) throw new Error('Simulated find highlight crash');
          return React.createElement('span', { 'data-testid': 'find-child', 'data-label': label });
        }
        let setHarnessState = null;
        function Harness() {
          const [cfg, setCfg] = React.useState({ resetKey: 'local-1', shouldThrow: false, label: 'ok-1' });
          setHarnessState = setCfg;
          return React.createElement(OuterBoundary, null,
            React.createElement('div', { className: 'conversation' },
              React.createElement(FindBarErrorBoundary, {
                resetKey: cfg.resetKey,
                onError: () => { onErrorCount += 1; },
              }, React.createElement(FlakyFindChild, { shouldThrow: cfg.shouldThrow, label: cfg.label })),
              React.createElement('div', { 'data-testid': 'conversation-body' }),
            ),
          );
        }
        const findChild = () => findNode(env.container, (n) => n.getAttribute?.('data-testid') === 'find-child');
        const conversationBody = () => findNode(env.container, (n) => n.getAttribute?.('data-testid') === 'conversation-body');
        const boundaryView = await mount(env, React.createElement(Harness));
        assert.equal(mountCount, 1);
        assert.equal(findChild()?.getAttribute('data-label'), 'ok-1');
        assert.ok(conversationBody());

        // Normal Local <-> Cloud sessionKey switch must NOT remount the child inside FindBarErrorBoundary.
        await boundaryView.run(() => {
          setHarnessState({ resetKey: 'cloud:agy-1', shouldThrow: false, label: 'ok-cloud' });
        });
        assert.equal(mountCount, 1, 'normal resetKey switch keeps FindBar mounted');
        assert.equal(findChild()?.getAttribute('data-label'), 'ok-cloud');

        // Runtime throw inside Find child fails silently (renders null), does not trip OuterBoundary,
        // keeps sibling conversation intact, fires onError, and logs via reportRenderError.
        await boundaryView.run(() => {
          setHarnessState({ resetKey: 'cloud:agy-1', shouldThrow: true, label: 'boom' });
        });
        assert.equal(outerCaught, false, 'error must not escape FindBarErrorBoundary to RootErrorBoundary');
        assert.equal(onErrorCount, 1, 'onError releases held transcript rows');
        assert.equal(findChild(), null, 'FindBarErrorBoundary renders null after catching error');
        assert.ok(conversationBody(), 'sibling conversation layout stays intact');
        assert.ok(reportedErrors.some((entry) => entry.metadata?.component === 'FindBarErrorBoundary'));

        // Switching to a new sessionKey resets FindBarErrorBoundary cleanly.
        await boundaryView.run(() => {
          setHarnessState({ resetKey: 'local-2', shouldThrow: false, label: 'recovered' });
        });
        assert.equal(outerCaught, false);
        assert.equal(findChild()?.getAttribute('data-label'), 'recovered');
        assert.ok(conversationBody());

        await boundaryView.unmount();
      } finally {
        offReport();
        console.error = prevConsoleError;
      }
    });
  } finally {
    if (prevCSS === undefined) delete globalThis.CSS;
    else globalThis.CSS = prevCSS;
    if (prevHighlightCtor === undefined) delete globalThis.Highlight;
    else globalThis.Highlight = prevHighlightCtor;
    if (prevMO === undefined) delete globalThis.MutationObserver;
    else globalThis.MutationObserver = prevMO;
    if (prevHTMLElement === undefined) delete globalThis.HTMLElement;
    else globalThis.HTMLElement = prevHTMLElement;
    if (prevRAF === undefined) delete globalThis.requestAnimationFrame;
    else globalThis.requestAnimationFrame = prevRAF;
    if (prevCAF === undefined) delete globalThis.cancelAnimationFrame;
    else globalThis.cancelAnimationFrame = prevCAF;
    await server.close();
  }
});

// ---- 3. main.jsx TDZ Safety, Split View, Find Bar, Lifecycle & Shortcuts (F035, F037, F076, F077, F084-F091, F111, F115, F126, FX06) ----
test('main.jsx preserves TDZ declaration order and wires Split View, Find Bar, lifecycle, shortcuts & popout hydration', () => {
  const main = read('src/main.jsx');

  // TDZ guard on all 6 derived Cloud bindings inside App().
  const appStartIdx = main.indexOf('function App(');
  assert.ok(appStartIdx >= 0);
  const appBody = main.slice(appStartIdx);
  for (const name of [
    'antigravityCloudEnabled',
    'isDefaultCloudSelected',
    'selectedCloudEnvironment',
    'activeCloudSession',
    'activeCloudSnapshot',
    'cloudViewActive',
  ]) {
    const declRe = new RegExp(`\\bconst\\s+${name}\\s*=`);
    const declMatch = declRe.exec(appBody);
    assert.ok(declMatch, `${name} must be declared in App()`);
    const firstUseMatch = new RegExp(`\\b${name}\\b`).exec(appBody);
    assert.equal(firstUseMatch.index, declMatch.index + 'const '.length, `${name} must not be referenced before declaration`);
  }

  // frame-sidebar-v4.test.mjs:269 preserved cleanly.
  assert.match(main, /import \{ HostSidebarNavBody \} from "\.\/frame-sidebar-nav-body\.jsx";/);

  // Shared Cloud session store & cross-window cloudTitleStore sync.
  assert.match(main, /const cloudSessionStore = createCloudSessionStore\(\);/);
  assert.match(main, /window\.addEventListener\("storage",[\s\S]{0,200}CLOUD_TITLES_STORAGE_KEY/);
  assert.match(main, /cloudApi\.call\("rename", \{ id: cloudId, title: name\.trim\(\) \}\)/);

  // F076 / R02: splitDraftRead checks cloudViewActive & gated activeCloudSessionId while keeping discard body intact.
  assert.match(main, /splitDraftRead\.current = \(\) => \(current \|\| cloudViewActive \|\| \(antigravityCloudEnabled && activeCloudSessionId\) \|\| \(!draft\.trim\(\) && !attachments\.length\) \? null/);

  // F077: init() protects secondary Cloud pane mode & disconnected ACP Cloud initialSession.
  assert.match(main, /if \(!currentRef\.current && !activeCloudSessionIdRef\.current\)/);
  assert.match(main, /if \(side > 0 && initialSession && b\.connected\) \(navigateRef\.current \?\? navigate\)\(initialSession\);\n\s+else if \(side > 0 && typeof initialSession === "string" && initialSession\.startsWith\("cloud:"\)\) \(navigateRef\.current \?\? navigate\)\(initialSession\);/);

  // F090 & F115: focus fallback on exited Cloud pane + cloud:* layout restore + SESSION_POPOUT cloud hydration.
  assert.match(main, /\[data-testid="antigravity-cloud-exited-bar"\] button:not\(\[disabled\]\)/);
  assert.match(main, /const isKnownCloud = \(id\) => typeof id === "string" && id\.startsWith\("cloud:"\)/);
  assert.match(main, /if \(split\) splitStore\.restore\(split, \{ known \}\);/);
  assert.match(main, /layoutHasCloudSession\(pendingWindowLayout\.current\)/);

  // F086 + Mandatory Design Correction #10: single app-level SourceFindBar lifted above cloudViewActive ternary
  // inside FindBarErrorBoundary + findBar={null} on CloudView.
  assert.equal(main.split('<SourceFindBar ').length, 2, 'exactly one SourceFindBar mount in main.jsx');
  assert.match(main, /<FindBarErrorBoundary\s+resetKey=\{cloudViewActive \? `cloud:\$\{activeCloudSession\.id\}` : \(current \?\? "draft"\)\}\s+onError=\{\(\) => transcriptRef\.current\?\.releaseRows\?\.\(\)\}\s*>\s*<SourceFindBar ref=\{findBarRef\}/);
  assert.match(main, /sessionKey=\{cloudViewActive \? `cloud:\$\{activeCloudSession\.id\}` : \(current \?\? "draft"\)\}/);
  assert.match(main, /onOpenChange=\{\(isOpen\) => \{ if \(isOpen\) transcriptRef\.current\?\.holdAllRows\?\.\(\); else transcriptRef\.current\?\.releaseRows\?\.\(\); \}\}/);
  assert.match(main, /<SourceAntigravityCloudView[\s\S]{0,600}findBar=\{null\}/);

  // Contract #9 Split View auth status & signingIn synchronization via shared cloudSessionStore.
  assert.match(main, /status: cloudStatus,\s+signingIn: cloudSigningIn,/);
  assert.doesNotMatch(main, /const \[cloudStatus,\s*setCloudStatus\] = useState/);
  assert.doesNotMatch(main, /const \[cloudSigningIn,\s*setCloudSigningIn\] = useState/);
  assert.match(main, /if \(event\.kind === "status" && event\.status\) \{\s+cloudSessionStore\.setStatus\(event\.status\);\s+cloudSessionStore\.setSigningIn\(false\);/);
  assert.match(main, /if \(!cloudApi \|\| cloudSessionStore\.getSnapshot\(\)\.signingIn\) return;\s+cloudSessionStore\.setSigningIn\(true\);/);
  assert.match(main, /\.then\(\(res\) => \{ if \(res\) cloudSessionStore\.setStatus\(res\); return res; \}\)/);

  // F084/F126: Split View sidebar pathname guard.
  assert.match(main, /cloudSessionId: !splitView\.open && cloudViewActive \? activeCloudSession\.id : null/);

  // F089: Split View suggestion supports Cloud partners without wasting budget.
  assert.match(main, /const activeSplitTipSessionId = current \?\? \(cloudViewActive \? `cloud:\$\{activeCloudSession\.id\}` : null\);/);
  assert.match(main, /const partnerLive = typeof partner === "string"/);

  // F032/F035/F037/F107/F111/FX06: cycling, Cmd+W/Shift+Cmd+T/Shift+Cmd+N/Cmd+U/Cmd+O, history travel.
  assert.match(main, /cycleAtHome\.current = section === "new" && !current && !cloudViewActive;/);
  assert.match(main, /rows: \(m\) => sidebarCycleButtons\(document, m\),/);
  assert.match(main, /pushClosedSession\(stack, `cloud:\$\{activeCloudSession\.id\}`\)/);
  assert.match(main, /if \(command === "file-upload"\) \{\n\s+if \(menu \|\| actionDialog \|\| rename \|\| whatsNew \|\| layerOpen\(\) \|\| section !== "new" \|\| cloudViewActive \|\| cloudHomeSelected\) return;/);
  assert.match(main, /if \(modeRef\.current === "code"\) await savedEnvironments\.run\(\{ op: "select", id: null \}\);/);
});

// ---- 4. Cloud Home, Quiet Start, Env Picker, Auth & Active Cloud Session Wiring (Tracks B & C contracts) ----
test('main.jsx wires Track B Cloud Home/QuietStart/Env/Auth props and Track C Active Cloud/Terminal/Notices props', () => {
  const main = read('src/main.jsx');

  // Track B: Cloud Home composer & auth & Quiet Start & environment deletion.
  assert.match(main, /cloudAddMenuEntries\(\{\s*sessionActive: false,/);
  assert.match(main, /cloudOnly: true,\s*cloudCommands: cloudSlashCommandItems\(\{ includeInteractive: true \}\)/);
  assert.match(main, /permission=\{cloudHomeSelected \? \(cloudHomePermissionPending \? "default" : effectivePermission\) : \(boot \|\| initSettled \? effectivePermission : null\)\}/);
  assert.match(main, /permissionDisabled=\{cloudHomePermissionPending\}/);
  assert.match(main, /async function send\(\{ priority, title, text \} = \{\}\)/);
  assert.match(main, /const liveText = typeof text === "string" \? text : draft;/);
  assert.match(main, /<CloudEnvironmentStatusLine kind="missing"/);
  assert.match(main, /<CloudEnvironmentStatusLine kind="error"/);
  assert.match(main, /<CloudEnvironmentStatusLine kind="signed-out"/);
  assert.match(main, /<CloudEnvironmentStatusLine kind="non-personal"/);
  assert.match(main, /cloudApi\.call\("login"\)/);
  assert.match(main, /if \(event\.kind === "status" && event\.status\)/);
  assert.match(main, /if \(phase1Ready\) await phase1Ready\.catch\(\(\) => \{\}\);/);
  assert.match(main, /<SourceSavedEnvironmentMenu[\s\S]{0,600}cloudStatus=\{cloudStatus\}/);
  assert.match(main, /<SourceCodeQuietRows[\s\S]{0,600}cloudReady=\{[\s\S]{0,200}onContinueCloud=\{[\s\S]{0,200}onNewCloudProject=\{/);
  assert.match(main, /prompt\?\.kind === "trust" \|\| prompt\?\.kind === "approval" \|\| prompt\?\.kind === "auth" \? "permission" : "question"/);
  assert.match(main, /environmentDeleteTargets\(id, \{[\s\S]{0,450}cloudSessions: antigravityCloudEnabled \? cloudSessions : \[\],[\s\S]{0,450}isCloudRunning:/);
  assert.match(main, /if \(environmentEditor\.selectOnSave !== false\) await selectSavedEnvironment\(result\.environment\.id\);/);

  // Track C + Canonical Contracts #1 & #2: /btw allowed inline, onCompact undefined, full CloudView & CloudTerminalPane props.
  const sendPromptIdx = main.indexOf('const sendAntigravityCloudPrompt = async');
  const sendPromptEnd = main.indexOf('sendAntigravityCloudPromptRef.current = sendAntigravityCloudPrompt;', sendPromptIdx);
  const sendPromptBody = main.slice(sendPromptIdx, sendPromptEnd);
  assert.doesNotMatch(sendPromptBody, /\/btw/, 'Canonical Contract #1: sendAntigravityCloudPrompt must NOT block /btw');
  assert.doesNotMatch(main, /sendAntigravityCloudPrompt\([^)]*["']\/compact["']/, 'Canonical Contract #2: never emit /compact to Cloud');

  assert.match(main, /<SourceAntigravityCloudView[\s\S]{0,1800}queuedMessages=\{activeCloudQueued\}/);
  assert.match(main, /<SourceAntigravityCloudView[\s\S]{0,2000}usageNotice=\{cloudUsageNotice\}/);
  assert.match(main, /<SourceAntigravityCloudView[\s\S]{0,2200}sleepBandsConfig=\{boot\?\.config \?\? null\}/);
  assert.match(main, /cloudApi\.call\("dismissNotice", \{ id: activeCloudSession\.id, notice: activeCloudSnapshot\.inputNotice \}\)/);
  assert.match(main, /onRetryLastTurn=\{retryLastCloudTurn\}/);
  assert.match(main, /onStartNew=\{\(exited\) => void startAntigravityCloudSession\(\{ environment: resolveCloudSessionEnvironment\(exited \|\| activeCloudSession,/);
  assert.match(main, /<CloudTerminalPane[\s\S]{0,1200}startedAt=\{[\s\S]{0,300}status=\{activeCloudSession\.status\}[\s\S]{0,400}limited=\{activeCloudSession\.limited === true\}[\s\S]{0,600}onRestart=\{[\s\S]{0,300}onAttachSelection=\{/);
  assert.match(main, /if \(event\.kind === "restarted" && event\.id\)/);
});

// ---- 5. Titlebar, Menus, Unified Tabs, Rail, Sidebar, Hover Card, Multi-Select, Palette, Shortcuts, Settings & Usage (Tracks D & E contracts) ----
test('main.jsx wires Track D Titlebar/Menus/Tabs/Rail and Track E Sidebar/HoverCard/Palette/Settings/Usage contracts', () => {
  const main = read('src/main.jsx');

  // Track D + Contracts #3, #4, #5, #6, #7.
  assert.match(main, /railToggleRef=\{sessionRail\.railToggleRef\}\n\s+railMode=\{sessionRail\.railMode\}\n\s+railOnScreen=\{sessionRail\.onScreen\}/);
  assert.match(main, /cloudSpawn=\{!current && cloudStarting && selectedCloudDetails/);
  assert.match(main, /<SourceCloudSessionTitleMenu[\s\S]{0,800}onExport=\{\(\) => void exportCloudSession\(cs, target\)/);
  assert.match(main, /call\("slash-export", \{ threadId: `cloud:\$\{cloudId\}`, title, markdown \}\)/);
  const titlebarCase = main.slice(main.indexOf('case "titlebar":'), main.indexOf('case "session-title":'));
  assert.doesNotMatch(titlebarCase, /Manage remote projects \(\/projects\)/, 'Contract #5: removed duplicated isCloudTitlebar block');
  assert.match(titlebarCase, /\{!sessionArchived\(menu\.data\) && <>\n\s+\{\/\*[^*]*\*\/\}\n\s+\{\(railRows\.length > 0 \|\| viewRows\.length > 0\) && <SourceMenu\.Separator \/>\}\n\s+<SessionKeepAwakeGroup session=\{menu\.data\} metadata=\{sessionMetadata\[menu\.data\.id\]\} showIcons showGroupLabel/);
  assert.match(main, /label: origin\.account \? t\("Account"\) : t\("Subscription plan"\)/);
  assert.match(main, /allowedPanes: cloudViewActive \? \(effectiveTerminalAvailable \? \["files", "terminal"\] : \["files"\]\) : null/);
  assert.match(main, /createOptions: scopedUnifiedCreateOptions\(/);
  assert.match(main, /breakdownUnavailable: true,\s*onCompact: undefined,/);
  assert.match(main, /fresh: !activeCloudUsage && !\(activeCloudSnapshot\?\.items\?\.length > 0\),/);
  assert.match(main, /recentRepos: recentCloudRepos,\s*cloudEnabled: antigravityCloudEnabled,/);

  // Track E + Contracts #10, #11, #14, #15, #17.
  assert.match(main, /if \(NATIVE_REMOTE_NAV_BADGE \|\| !antigravityCloudEnabled/);
  assert.match(main, /sessionType: "remote",/);
  assert.match(main, /pruneStaleCloudPins\(cloudSessions\.map\(\(entry\) => entry\.id\)\)/);
  assert.match(main, /clearCloudPin\(id\)/);
  assert.match(main, /sessionMetadata: navSessionMetadata, cloudUnread: cloudUnreadIds, updateSessionMetadata,/);
  assert.match(main, /sidebarAttention: \(sessions \?\? \[\]\)\.some\([\s\S]{0,120}\|\| Object\.keys\(cloudUnreadIds\)\.length > 0 \? "newItems" : undefined/);
  assert.match(main, /cloudPromptFor:\s*\(id\)\s*=>/);
  assert.match(main, /respondCloud:\s*\(cloudId, opts\)\s*=>\s*respondAntigravityCloudPrompt\(cloudId, opts\)/);
  assert.match(main, /<SidebarLongPressMultiSelect[\s\S]{0,300}sessions=\{sidebarSessions\}[\s\S]{0,400}isUnread=\{/);
  assert.match(main, /cloudSession,\s*panes:/);
  assert.match(main, /sideChat=\{!cloudViewActive && commandContext\.sideQuestions !== false\}/);
  assert.match(main, /rewind=\{codeRewindServed\(current, boot\?\.core\?\.capabilities, sessionMetadata\)\}/);
  assert.match(main, /route=\{section === "new" \? \(cloudViewActive \? "code" : current \? sessionSurface\(current, sessionMetadata\) : null\) : null\}/);

  // Settings 8 Cloud props + coreBusy verbatim + FX01 core-switch cloud confirmation.
  const settingsBlock = main.slice(main.indexOf('<SourceSettings open={!!settings}'), main.indexOf('onReveal={target=>call("reveal-settings"', main.indexOf('<SourceSettings open={!!settings}')));
  assert.match(settingsBlock, /coreBusy=\{hasLiveWork\(state\) \|\| sending \|\| actionPending\}/);
  for (const prop of [
    'cloudBusy={hasLiveCloudWork(cloudSessions)}',
    'cloudStatus={antigravityCloudEnabled ? cloudStatus : null}',
    'onRefreshCloudStatus={antigravityCloudEnabled ? refreshCloudStatus : null}',
    'savedEnvironments={savedEnvironments}',
    'onSelectEnvironment={',
    'onEditEnvironment={',
    'onDeleteEnvironment={',
    'cloudUsage={cloudUsageSummary}',
  ]) {
    assert.ok(settingsBlock.includes(prop), `SourceSettings must pass ${prop}`);
  }
  assert.match(main, /const liveCloud = hasLiveCloudWork\(cloudSessionsRef\.current\) && !coreSupports\(/);
  assert.match(main, /shownActionDialog\.value\?\.kind === "close-cloud"/);
});

// ---- 6. Wave 3A Regressions: responding === false + pendingPrompt / toolConfirmationPending & starred cloud pins ----
test('Wave 3A: awaiting Cloud sessions (snap.responding === false + pendingPrompt / toolConfirmationPending) count as busy/running and starred pins are included in environmentDeleteHost', () => {
  const main = read('src/main.jsx');

  // Verify all three sites parenthesize the responding fallback and use logical OR `||` for awaiting prompt flags,
  // and environmentDeleteHost includes isNavCodeSessionStarred(`cloud:${cs.id}`) in pinnedIds.
  const envDeletePinnedRe = /pinnedIds: \[\.\.\.pinnedOrder, \.\.\.cloudSessions\.filter\(\(cs\) => !!cloudPinnedIds\[cs\.id\] \|\| !!isNavCodeSessionStarred\(`cloud:\$\{cs\.id\}`\)\)\.map\(\(cs\) => `cloud:\$\{cs\.id\}`\)\],/;
  const envDeleteRunningRe = /isCloudRunning: \(cloudId, cs\) => (cs\?\.status === "running" && !!\(\(cloudSnapshots\[cloudId\]\?\.responding \?\? cs\?\.responding\) \|\| cloudSnapshots\[cloudId\]\?\.pendingPrompt \|\| cs\?\.toolConfirmationPending\)),/;
  const sidebarMenuBusyRe = /const busy = (cs\?\.status === "running" && !!\(\(snap\?\.responding \?\? cs\?\.responding\) \|\| snap\?\.pendingPrompt \|\| cs\?\.toolConfirmationPending\));/;
  const unreadChordBusyRe = /const busy = (activeCloudSession\.status === "running" && !!\(\(activeCloudSnapshot\?\.responding \?\? activeCloudSession\.responding\) \|\| activeCloudSnapshot\?\.pendingPrompt \|\| activeCloudSession\.toolConfirmationPending\));/;

  assert.match(main, envDeletePinnedRe, 'environmentDeleteHost pinnedIds must include isNavCodeSessionStarred');
  const envMatch = envDeleteRunningRe.exec(main);
  const menuMatch = sidebarMenuBusyRe.exec(main);
  const chordMatch = unreadChordBusyRe.exec(main);
  assert.ok(envMatch, 'environmentDeleteHost isCloudRunning must parenthesize responding ?? before || pendingPrompt');
  assert.ok(menuMatch, 'SourceSidebarCloudSessionMenu busy must parenthesize responding ?? before || pendingPrompt');
  assert.ok(chordMatch, 'unread-session chord busy must parenthesize responding ?? before || pendingPrompt');

  // Evaluate the exact expressions from main.jsx across all truth-table states, especially
  // snap.responding === false + non-null pendingPrompt (which `false ?? pendingPrompt` used to short-circuit to false).
  const evalEnvRunning = new Function('cloudSnapshots', 'cloudId', 'cs', `return (${envMatch[1]});`);
  const evalMenuBusy = new Function('snap', 'cs', `return (${menuMatch[1]});`);
  const evalChordBusy = new Function('activeCloudSnapshot', 'activeCloudSession', `return (${chordMatch[1]});`);

  const cases = [
    {
      name: 'snap.responding === false with non-null pendingPrompt',
      cs: { id: 'c-await', status: 'running', responding: false, toolConfirmationPending: false, environmentId: 'env-1' },
      snap: { responding: false, pendingPrompt: { kind: 'approval', title: 'Run shell command?' } },
      expected: true,
    },
    {
      name: 'snap.responding === false with cs.toolConfirmationPending === true',
      cs: { id: 'c-tool', status: 'running', responding: false, toolConfirmationPending: true, environmentId: 'env-1' },
      snap: { responding: false, pendingPrompt: null },
      expected: true,
    },
    {
      name: 'snap.responding === false with stale cs.responding === true and no prompt',
      cs: { id: 'c-idle', status: 'running', responding: true, toolConfirmationPending: false, environmentId: 'env-1' },
      snap: { responding: false, pendingPrompt: null },
      expected: false,
    },
    {
      name: 'no snapshot yet, cs.responding === true',
      cs: { id: 'c-no-snap', status: 'running', responding: true, toolConfirmationPending: false, environmentId: 'env-1' },
      snap: null,
      expected: true,
    },
    {
      name: 'exited session with stale pendingPrompt',
      cs: { id: 'c-exit', status: 'exited', responding: false, toolConfirmationPending: true, environmentId: 'env-1' },
      snap: { responding: false, pendingPrompt: { kind: 'question', title: 'Choose?' } },
      expected: false,
    },
  ];

  for (const tc of cases) {
    const snapshots = tc.snap ? { [tc.cs.id]: tc.snap } : {};
    assert.equal(evalEnvRunning(snapshots, tc.cs.id, tc.cs), tc.expected, `isCloudRunning: ${tc.name}`);
    assert.equal(evalMenuBusy(tc.snap, tc.cs), tc.expected, `sidebar menu busy: ${tc.name}`);
    assert.equal(evalChordBusy(tc.snap, tc.cs), tc.expected, `unread chord busy: ${tc.name}`);
  }

  // Verify environmentDeleteTargets surfaces awaiting Cloud session as running: true
  // and pre-existing dframe-starred-code Cloud session as pinned: true.
  const cloudSessions = [
    { id: 'agy-await-1', status: 'running', responding: false, toolConfirmationPending: false, environmentId: 'env-cloud-1' },
    { id: 'agy-star-2', status: 'running', responding: false, toolConfirmationPending: false, environmentId: 'env-cloud-1' },
  ];
  const cloudSnapshots = {
    'agy-await-1': { responding: false, pendingPrompt: { kind: 'approval', title: 'Approve?' } },
    'agy-star-2': { responding: false, pendingPrompt: null },
  };
  const cloudPinnedIds = {};
  const starredSet = new Set(['cloud:agy-star-2']);
  const targets = environmentDeleteTargets('env-cloud-1', {
    sessions: [],
    cloudSessions,
    sessionMetadata: {},
    pinnedIds: cloudSessions
      .filter((cs) => !!cloudPinnedIds[cs.id] || starredSet.has(`cloud:${cs.id}`))
      .map((cs) => `cloud:${cs.id}`),
    isCloudRunning: (cloudId, cs) => evalEnvRunning(cloudSnapshots, cloudId, cs),
  });
  assert.equal(targets.size, 2);
  assert.equal(targets.get('cloud:agy-await-1')?.running, true);
  assert.equal(targets.get('cloud:agy-await-1')?.pinned, false);
  assert.equal(targets.get('cloud:agy-star-2')?.running, false);
  assert.equal(targets.get('cloud:agy-star-2')?.pinned, true);
});

// ---- 7. Wave 3 Final Fixes: cloudPinsHydratedRef, Cloud chin shortcuts (⇧⌘M/⇧⌘I/⇧⌘E), and requestCloseCloudSession ----
test('Wave 3 final fix 1: cloudPinsHydratedRef seeds cloudSessionStore.syncPinnedIds from pre-existing dframe-starred-code pins once on initial load and resets on disable', () => {
  const main = read('src/main.jsx');
  assert.match(main, /const cloudPinsHydratedRef = useRef\(false\);/);
  assert.match(main, /if \(side === 0 && boot !== null && !antigravityCloudEnabled\) \{\s+cloudPinsHydratedRef\.current = false;[\s\S]{0,200}cloudSessionStore\.reset\(\);/);
  const hydrateRe = /if \(!cloudPinsHydratedRef\.current\) \{\s+const starred = new Set\(\s+cloudSessions\s+\.filter\(\(entry\) => entry\?\.id && isNavCodeSessionStarred\(`cloud:\$\{entry\.id\}`\)\)\s+\.map\(\(entry\) => entry\.id\),\s+\);\s+cloudSessionStore\.syncPinnedIds\(starred\);\s+cloudPinsHydratedRef\.current = true;\s+\}/;
  assert.match(main, hydrateRe, 'initial load hydrates pre-existing starred Cloud pins into cloudSessionStore once');

  // Behavioral simulation of the hydration guard over a real createCloudSessionStore:
  const store = createCloudSessionStore({ storage: createMemoryStorage() });
  const preExistingStarred = new Set(['cloud:c1', 'cloud:stale']);
  const isNavCodeSessionStarred = (id) => preExistingStarred.has(id);
  const hydratedRef = { current: false };
  const runHydrateEffect = (sessions) => {
    if (!hydratedRef.current) {
      const starred = new Set(
        sessions
          .filter((entry) => entry?.id && isNavCodeSessionStarred(`cloud:${entry.id}`))
          .map((entry) => entry.id),
      );
      store.syncPinnedIds(starred);
      hydratedRef.current = true;
    }
  };
  runHydrateEffect([{ id: 'c1' }, { id: 'c2' }]);
  assert.deepEqual(store.getSnapshot().pinnedIds, { c1: true }, 'only live pre-starred Cloud session is seeded');
  // User unpins c1 and pins c2; a subsequent sessions refresh must NOT clobber store.pinnedIds.
  store.setPinned('c1', false);
  store.setPinned('c2', true);
  runHydrateEffect([{ id: 'c1' }, { id: 'c2' }, { id: 'c3' }]);
  assert.deepEqual(store.getSnapshot().pinnedIds, { c2: true }, 'hydration runs once per enable cycle');
});

test('Wave 3 final fix 2: Cloud chin shortcuts (⇧⌘M/⇧⌘I/⇧⌘E) guard activeCloudSnapshot?.pendingPrompt and route to desktop Model/Effort/Permission menus with terminal fallbacks', () => {
  const main = read('src/main.jsx');
  const startMarker = 'if (cloudViewActive) {';
  const startIdx = main.indexOf(startMarker, main.indexOf('function chin(e)'));
  assert.ok(startIdx > 0, 'cloudViewActive branch located inside chin()');
  const endMarker = 'if (command === "model" && isIncognitoSurface(mode)) return;';
  const endIdx = main.indexOf(endMarker, startIdx);
  assert.ok(endIdx > startIdx);
  const cloudChinBlock = main.slice(startIdx, endIdx).trim();

  assert.match(cloudChinBlock, /if \(activeCloudSnapshot\?\.pendingPrompt \|\| activeCloudSession\.status !== "running"\) return;/);
  assert.match(cloudChinBlock, /openMenu\("permission", trigger\)/);
  assert.match(cloudChinBlock, /openCloudTerminalAndSend\(activeCloudSession\.id, "\/permissions"\)/);
  assert.match(cloudChinBlock, /openCloudTerminalAndSend\(activeCloudSession\.id, command === "model" \? "\/model" : "\/effort"\)/);
  assert.match(cloudChinBlock, /openMenu\(CHIN_MENU_KINDS\[kind\], trigger, effortOpen \? \{ effortOpen: true \} : undefined\);/);

  // Evaluate the real cloudViewActive chin() branch across pendingPrompt, exited, desktop menu, and terminal fallback cases.
  const runCloudChin = new Function(
    'cloudViewActive', 'expandedTile', 'command', 'activeCloudSnapshot', 'activeCloudSession',
    'e', 'chinNode', 'openKind', 'closeMenu', 'openMenu', 'openCloudTerminalAndSend',
    'models', 'efforts', 'resolveChinRequest', 'PERMISSION_OPTIONS', 'bypassMode', 'CHIN_MENU_KINDS',
    cloudChinBlock,
  );
  const makeChinNode = ({ perm = { disabled: false }, model = { disabled: false }, effort = null } = {}) => ({
    querySelector(sel) {
      if (sel.includes('.sc-permission')) return perm;
      if (sel.includes('.sc-effort-trigger')) return effort;
      if (sel.includes('.sc-model-trigger')) return model;
      return null;
    },
  });
  const invoke = (overrides = {}) => {
    const calls = { prevented: 0, opened: [], closed: 0, terminal: [] };
    const ev = { repeat: false, preventDefault() { calls.prevented += 1; }, stopPropagation() {} };
    runCloudChin(
      true,
      overrides.expandedTile ?? null,
      overrides.command ?? 'model',
      overrides.snapshot ?? { pendingPrompt: null },
      overrides.session ?? { id: 'c1', status: 'running' },
      overrides.event ?? ev,
      overrides.chinNode ?? makeChinNode(),
      overrides.openKind ?? null,
      () => { calls.closed += 1; },
      (...args) => { calls.opened.push(args); },
      (...args) => { calls.terminal.push(args); },
      overrides.models ?? [{ id: 'gemini-2.5-pro' }],
      overrides.efforts ?? [{ reasoningEffort: 'low' }, { reasoningEffort: 'high' }],
      resolveChinRequest,
      [{ value: 'default' }, { value: 'acceptEdits' }],
      { available: false },
      CHIN_MENU_KINDS,
    );
    return calls;
  };

  // Pending approval/question prompt blocks all three chords (⇧⌘M, ⇧⌘I, ⇧⌘E) without preventing default or opening menus.
  for (const command of ['mode', 'model', 'effort']) {
    const blocked = invoke({ command, snapshot: { pendingPrompt: { kind: 'approval', title: 'Approve?' } } });
    assert.deepEqual(blocked, { prevented: 0, opened: [], closed: 0, terminal: [] }, `pendingPrompt blocks ${command}`);
  }
  // Exited session blocks chords too.
  assert.deepEqual(
    invoke({ command: 'model', session: { id: 'c1', status: 'exited' } }),
    { prevented: 0, opened: [], closed: 0, terminal: [] },
  );
  // Active running session with no pendingPrompt routes cleanly to desktop CDS menus.
  const modeOpen = invoke({ command: 'mode' });
  assert.equal(modeOpen.prevented, 1);
  assert.equal(modeOpen.opened.length, 1);
  assert.equal(modeOpen.opened[0][0], 'permission');
  assert.deepEqual(modeOpen.terminal, []);

  // Disabled permission trigger falls back to Terminal /permissions.
  const modeFallback = invoke({ command: 'mode', chinNode: makeChinNode({ perm: { disabled: true } }) });
  assert.deepEqual(modeFallback.terminal, [['c1', '/permissions']]);

  // ⇧⌘I opens desktop model menu when models exist; falls back to /model when models list is empty.
  const modelOpen = invoke({ command: 'model' });
  assert.equal(modelOpen.opened[0][0], 'model');
  assert.equal(modelOpen.opened[0][2], undefined);
  const modelFallback = invoke({ command: 'model', models: [] });
  assert.deepEqual(modelFallback.terminal, [['c1', '/model']]);

  // ⇧⌘E opens desktop model menu with { effortOpen: true } when effort lives in the model menu (Code composer placement).
  const effortInModel = invoke({ command: 'effort', chinNode: makeChinNode({ effort: null }) });
  assert.equal(effortInModel.opened[0][0], 'model');
  assert.deepEqual(effortInModel.opened[0][2], { effortOpen: true });
  // When a separate effort chip exists, ⇧⌘E opens the effort popover directly.
  const effortSeparate = invoke({ command: 'effort', chinNode: makeChinNode({ effort: { disabled: false } }) });
  assert.equal(effortSeparate.opened[0][0], 'effort');
  assert.equal(effortSeparate.opened[0][2], undefined);
});

test('Wave 3 final fix 3: requestCloseCloudSession resolves live session from cloudSessionsRef.current and uses (snap?.responding ?? live.responding)', () => {
  const main = read('src/main.jsx');
  const fnRe = /const requestCloseCloudSession = (\(\s*cs\s*\) => \{[\s\S]*?void closeAntigravityCloudSession\(live\.id\);\s*\});/;
  const match = fnRe.exec(main);
  assert.ok(match, 'requestCloseCloudSession definition found in main.jsx');
  assert.match(match[1], /const live = cloudSessionsRef\.current\.find\(\(entry\) => entry\.id === cs\.id\) \?\? cs;/);
  assert.match(match[1], /const activeWork = live\.status === "running" && !!\(\(snap\?\.responding \?\? live\.responding\) \|\| snap\?\.pendingPrompt \|\| live\.toolConfirmationPending\);/);

  const buildCloseFn = ({ liveSessions, snapshots }) => {
    const dialogs = [];
    const closed = [];
    const fn = new Function(
      'cloudSessionsRef', 'cloudSessionStore', 'setActionDialog', 'cloudSessionTitle', 'cloudTitles', 'closeAntigravityCloudSession',
      `return (${match[1]});`,
    )(
      { current: liveSessions },
      { getSnapshot: () => ({ snapshots }) },
      (dialog) => dialogs.push(dialog),
      (entry) => entry.title || entry.id,
      {},
      (id) => closed.push(id),
    );
    return { fn, dialogs, closed };
  };

  // Case 1: Stale caller arg claims exited/idle, but cloudSessionsRef.current has live running+responding session -> prompts confirm dialog with live session.
  {
    const live = { id: 'c1', title: 'Live Cloud', status: 'running', responding: true, toolConfirmationPending: false };
    const { fn, dialogs, closed } = buildCloseFn({ liveSessions: [live], snapshots: {} });
    fn({ id: 'c1', status: 'exited', responding: false });
    assert.deepEqual(closed, []);
    assert.equal(dialogs.length, 1);
    assert.equal(dialogs[0].kind, 'close-cloud');
    assert.equal(dialogs[0].session, live);
    assert.equal(dialogs[0].title, 'Live Cloud');
  }

  // Case 2: snap.responding === false overrides stale live.responding === true when no prompt is pending -> closes directly without confirmation.
  {
    const live = { id: 'c2', status: 'running', responding: true, toolConfirmationPending: false };
    const { fn, dialogs, closed } = buildCloseFn({
      liveSessions: [live],
      snapshots: { c2: { responding: false, pendingPrompt: null } },
    });
    fn({ id: 'c2', status: 'running', responding: true });
    assert.deepEqual(dialogs, []);
    assert.deepEqual(closed, ['c2']);
  }

  // Case 3: snap.responding === false with non-null snap.pendingPrompt -> activeWork is true, prompts confirmation dialog.
  {
    const live = { id: 'c3', title: 'Awaiting Cloud', status: 'running', responding: false, toolConfirmationPending: false };
    const { fn, dialogs, closed } = buildCloseFn({
      liveSessions: [live],
      snapshots: { c3: { responding: false, pendingPrompt: { kind: 'approval', title: 'Run?' } } },
    });
    fn({ id: 'c3', status: 'exited' });
    assert.deepEqual(closed, []);
    assert.equal(dialogs.length, 1);
    assert.equal(dialogs[0].session, live);
  }

  // Case 4: Exited live session closes directly even if stale toolConfirmationPending is true.
  {
    const live = { id: 'c4', status: 'exited', responding: false, toolConfirmationPending: true };
    const { fn, dialogs, closed } = buildCloseFn({
      liveSessions: [live],
      snapshots: { c4: { responding: true, pendingPrompt: { kind: 'question' } } },
    });
    fn({ id: 'c4', status: 'running', responding: true });
    assert.deepEqual(dialogs, []);
    assert.deepEqual(closed, ['c4']);
  }
});

// ---- 8. Phase 4 Worker D Regressions (R01, R02, R04, R06, R08-R11, R14, R15, R30, R34, R36, R41, R48, R53, R54, R56) ----
test('Phase 4 R04 & R11: cloudSessionStore preserves drafts on core switch and splitStore.toSideShowing routes Pane 1 actions', () => {
  const storage = createMemoryStorage();
  const store = createCloudSessionStore({ storage });
  store.setSessions([{ id: 'c1', createdAt: 100, status: 'running' }]);
  store.setDraft('c1', 'unsent cloud prompt');
  store.setPinned('c1', true);

  // R04: persisted core-switch removal drops ephemeral session entry but keeps persisted draft & pin.
  store.removeSession('c1', { preserveDraft: true });
  assert.deepEqual(store.getSnapshot().sessions, []);
  assert.equal(store.getSnapshot().drafts.c1, 'unsent cloud prompt');
  assert.equal(store.getSnapshot().pinnedIds.c1, true);
  assert.ok(storage.getItem(CLOUD_DRAFTS_STORAGE_KEY)?.includes('unsent cloud prompt'));

  // R04: default reset() preserves localStorage drafts and re-hydrates them when switching back.
  store.reset();
  assert.equal(store.getSnapshot().loaded, false);
  assert.equal(store.getSnapshot().drafts.c1, 'unsent cloud prompt');
  assert.ok(storage.getItem(CLOUD_DRAFTS_STORAGE_KEY)?.includes('unsent cloud prompt'));

  // Explicit reset({ clearPersistedDrafts: true }) still clears storage when requested.
  store.reset({ clearPersistedDrafts: true });
  assert.deepEqual(store.getSnapshot().drafts, {});
  assert.equal(storage.getItem(CLOUD_DRAFTS_STORAGE_KEY), null);

  // R11: splitStore.toSideShowing dispatches terminal focus & errors directly to the pane displaying cloud:<id>.
  const splitStore = createSplitViewStore();
  const calls = [];
  splitStore.register(0, {
    openCloudTerminal: (id, opts) => calls.push(['pane0-term', id, opts]),
    reportCloudError: (msg) => calls.push(['pane0-err', msg]),
  });
  splitStore.reportSide(0, { current: 'local-1', title: 'Local' });
  splitStore.open('cloud:c2');
  splitStore.register(1, {
    openCloudTerminal: (id, opts) => calls.push(['pane1-term', id, opts]),
    reportCloudError: (msg) => calls.push(['pane1-err', msg]),
  });
  splitStore.reportSide(1, { current: 'cloud:c2', title: 'Cloud Two' });

  assert.equal(splitStore.toSideShowing('cloud:c2', 'openCloudTerminal', 'c2', { pickerHint: '/projects' }), true);
  assert.equal(splitStore.toSideShowing('cloud:c2', 'reportCloudError', 'Send failed'), true);
  assert.equal(splitStore.toSideShowing('cloud:missing', 'reportCloudError', 'ignored'), false);
  assert.deepEqual(calls, [
    ['pane1-term', 'c2', { pickerHint: '/projects' }],
    ['pane1-err', 'Send failed'],
  ]);
});

test('Phase 4 R06, R08, R09, R10, R14, R15, R30, R34, R36, R41, R48, R53, R54: main.jsx invariants & extracted behavioral checks', () => {
  const main = read('src/main.jsx');

  // R01: Offline init passes cloudCapable into restorePendingWindowLayout so Cloud popouts & Split Views wait for cloudSessionsLoaded.
  assert.match(main, /const cloudCapable = coreSupports\(b\?\.core \?\? b\?\.config\?\.core \?\? latestRuntimeCore \?\? api\?\.appearance\?\.core, "remoteAgents"\);/);
  assert.match(main, /else if \(side === 0 && !b\.connected && pendingWindowLayout\.current !== undefined\) restorePendingWindowLayout\(\{ cloudCapable \}\);/);

  // R02: Core switch clears activeCloudSessionId on ALL panes (no side === 0 gate) and gates pendingCloudCurrent & squeezeLayout.
  assert.match(main, /useEffect\(\(\) => \{\s*if \(boot !== null && !antigravityCloudEnabled\) \{\s*closingCloudTargetRef\.current = null;\s*setActiveCloudSessionId\(null\);\s*\}\s*\}, \[boot !== null, antigravityCloudEnabled\]\);/);
  assert.match(main, /const pendingCloudCurrent = antigravityCloudEnabled && !cloudSessionsLoaded && mode === "code" && section === "new" && activeCloudSessionId \? `cloud:\$\{activeCloudSessionId\}` : null;/);
  assert.match(main, /const squeezeLayout = \(antigravityCloudEnabled && !current && mode === "code" && section === "new" && activeCloudSessionId\) \? cloudSqueezeLayout : localSqueezeLayout;/);

  // R04: removed event honors event.persisted and tileStore.prune keeps cloud:* keys while off-core.
  assert.match(main, /const persisted = event\.persisted === true;/);
  assert.match(main, /if \(!persisted\) cleanupCloudSessionUiState\(event\.id\);\s*cloudSessionStore\.removeSession\(event\.id, \{ preserveDraft: persisted \}\);/);
  assert.match(main, /const keepCloudTileKeys = \(!antigravityCloudEnabledRef\.current \|\| !cloudSessionsLoadedRef\.current\)/);

  // R06: isCloudTurnWorking ignores prompt-less initializing handshakes and accepts real turns.
  const workingMatch = /function isCloudTurnWorking\(sessionRecord, snapshot\) \{[\s\S]*?\n\}/.exec(main);
  assert.ok(workingMatch, 'isCloudTurnWorking defined in main.jsx');
  const isCloudTurnWorking = new Function(`${workingMatch[0]}; return isCloudTurnWorking;`)();
  assert.equal(isCloudTurnWorking({ status: 'running', responding: true, agentState: 'initializing' }, { agentState: 'initializing', responding: true, items: [] }), false);
  assert.equal(isCloudTurnWorking({ status: 'running', responding: true, agentState: 'initializing' }, { agentState: 'initializing', responding: true, items: [{ type: 'agentMessage', text: 'Previous turn' }] }), false);
  assert.equal(isCloudTurnWorking({ status: 'running', responding: true, agentState: 'initializing' }, { agentState: 'initializing', responding: true, items: [{ type: 'userMessage', turnId: 't1', text: 'New prompt' }] }), true);
  assert.equal(isCloudTurnWorking({ status: 'running', responding: true, agentState: 'working' }, { agentState: 'working', responding: true, items: [] }), true);

  // R08: extractLastCloudUserMessage supports maxChars=Infinity and retryLastCloudTurn passes it.
  const extractMatch = /function extractLastCloudUserMessage\(snap, \{ maxChars = 240 \} = \{\}\) \{[\s\S]*?\n\}/.exec(main);
  assert.ok(extractMatch, 'extractLastCloudUserMessage defined with maxChars option');
  const extractLastCloudUserMessage = new Function(`${extractMatch[0]}; return extractLastCloudUserMessage;`)();
  const longText = 'A'.repeat(350);
  const snapWithLong = { items: [{ type: 'userMessage', content: [{ type: 'text', text: longText }] }] };
  assert.equal(extractLastCloudUserMessage(snapWithLong), `${'A'.repeat(240)}…`);
  assert.equal(extractLastCloudUserMessage(snapWithLong, { maxChars: Infinity }), longText);
  assert.match(main, /const lastPrompt = extractLastCloudUserMessage\(activeCloudSnapshot, \{ maxChars: Infinity \}\);/);

  // R09: travel() stops as a no-op when skipping closed Cloud history hits the boundary on a live current entry,
  // and checks splitStore.sideShowing for Cloud targets.
  const travelIdx = main.indexOf('function travel(delta)');
  const travelBody = main.slice(travelIdx, main.indexOf('noteSessionSwitch(history[at]);', travelIdx) + 40);
  assert.match(travelBody, /if \(!isClosedCloudEntry\(history\[historyAt\]\)\) return;/);
  assert.match(travelBody, /const shownOn = splitStore\.getState\(\)\.open \? splitStore\.sideShowing\(history\[at\]\) : null;/);

  // R10: startAntigravityCloudSession captures origin navigation tokens and guards post-await mutations.
  assert.match(main, /const startSeq = loadSeq\.current;\s*const startMode = modeRef\.current;\s*const startCurrent = currentRef\.current;\s*const startCloudId = activeCloudSessionIdRef\.current;\s*const startSection = sectionRef\.current;/);
  assert.match(main, /const stillOnOrigin = \(\s*antigravityCloudEnabledRef\.current\s*&& loadSeq\.current === startSeq/);

  // R11: handleTurnTransition drains follow-ups on prevAwaiting -> idle too, and sendAntigravityCloudPrompt drains after sending clears.
  assert.match(main, /if \(isRunning && !isRawResponding && !isAwaiting && \(prevWorking \|\| prevRawResponding \|\| prevAwaiting\)\) \{\s*drainQueuedCloudFollowUp\(id, sessionRecord, snapshot\);/);
  assert.match(main, /if \(delivered && cloudSessionStore\.getSnapshot\(\)\.queuedFollowUps\[id\]\?\.length > 0\) \{\s*drainQueuedCloudFollowUpRef\.current\?\.\(id\);/);

  // R14: Pane 1 close target preservation, shared store restarting guard, and throwOnError on delete.
  assert.match(main, /closingCloudTargetRef\.current = \{ id, nextActive \};/);
  assert.match(main, /if \(cloudSessionStore\.getSnapshot\(\)\.restarting\[id\]\) return;/);
  assert.match(main, /return await closeAntigravityCloudSession\(target\.id\.slice\(6\), \{ throwOnError: true \}\);/);
  assert.match(main, /action === "delete" \? closeAntigravityCloudSession\(id\.slice\(6\), \{ throwOnError: true \}\)/);

  // R15: cloudHomeSelected gated on section === "new" && !current && !cloudViewActive && !activeCloudSessionId && deduplicated focus refresh.
  assert.match(main, /const cloudHomeSelected = antigravityCloudEnabled && mode === "code" && section === "new" && !current && !cloudViewActive && !activeCloudSessionId && !!selectedCloudEnvironment;/);
  assert.match(main, /if \(now - lastCloudFocusRefreshAt < 250\) return;/);

  // R30: SourcePermissionMenu receives cloudMode + cloudActive + cloudRunning + normalized Cloud permission,
  // switches live via setAntigravityCloudPermission, and routes /permissions to terminal.
  assert.match(main, /cloudPermissionOptions\(\{ bypassEnabled: bypassMode\.available \}\)/);
  assert.match(main, /<SourcePermissionMenu[\s\S]{0,400}cloudMode=\{cloudHomeSelected \|\| cloudViewActive\} cloudActive=\{cloudViewActive\} cloudRunning=/);
  assert.match(main, /value=\{cloudViewActive \? \(activeCloudSession\.permission \|\| inferCloudPermissionFromArgs\(activeCloudSession\.args\) \|\| "ask"\) : \(cloudHomeSelected \? cloudHomePermission : effectivePermission\)\}/);
  assert.match(main, /cloudApi\.call\("setPermission", \{ id, permission: normalizedNext \}\)/);
  assert.match(main, /if \(value === "\/permissions"\) \{\s*openCloudTerminalAndSend\(activeCloudSession\.id, "\/permissions"\);\s*\} else \{\s*void setAntigravityCloudPermission\(activeCloudSession\.id, value\);/);

  // R34: Titlebar cloud-repo menu aligns Copy items with icon="Copy" and uses muted hint="/projects" instead of primary trailing.
  const cloudRepoBlock = main.slice(main.indexOf('case "cloud-repo":'), main.indexOf('case "add":'));
  assert.match(cloudRepoBlock, /<SourceMenu\.Item icon="Copy"[\s\S]{0,160}\{t\("Copy repository"\)\}/);
  assert.match(cloudRepoBlock, /<SourceMenu\.Item icon="Copy"[\s\S]{0,160}\{t\("Copy branch name"\)\}/);
  assert.match(cloudRepoBlock, /<SourceMenu\.Item icon="Folder"[\s\S]{0,160}hint="\/projects"/);
  assert.doesNotMatch(cloudRepoBlock, /trailing="\/projects"/);

  // R36: parseCloudRepoInfo receives isCloud: true + environmentName in both cloudNavRecords and sidebarSessions.
  assert.match(main, /const repoInfo = parseCloudRepoInfo\(\{ \.\.\.cs, isCloud: true, environmentName \}, \{ fallbackToCloud: false \}\);/);
  assert.match(main, /const repoInfo = parseCloudRepoInfo\(\{ \.\.\.cs, isCloud: true, environmentName \}, \{ fallbackToCloud: true \}\);/);

  // R41: Normal submit reads draft directly so Local Code `!` bash mode preserves leading `!`.
  assert.match(main, /const liveText = typeof text === "string" \? text : draft;/);

  // R48: sidebarNavValue passes cloudEnabled: antigravityCloudEnabled || cloudSessions.length > 0.
  assert.match(main, /cloudLocalSessions: cloudNavRecords,\s*cloudEnabled: antigravityCloudEnabled \|\| cloudSessions\.length > 0,/);

  // R54: startAntigravityCloudSession always sends canonical ANTIGRAVITY_CLOUD_DEFAULT_LABEL for the default env,
  // and localizeCloudEnvironmentName handles legacy persisted "Antigravity 云端" when switching back to en-US.
  assert.match(main, /const launchEnvironmentName = details\.isDefault \? ANTIGRAVITY_CLOUD_DEFAULT_LABEL : details\.name;/);
  assert.match(main, /environmentName: launchEnvironmentName,/);
  assert.match(main, /lower === "antigravity 云端"/);
});

test('Phase 4 R53 & R56: zh-CN Cloud dictionary translates sign-in timeout & Allow shell command?, drops dead/duplicate keys, and aligns Restart copy', async () => {
  const { setLocale, t } = await import('../electron/i18n/index.mjs');
  const appZhSrc = read('electron/i18n/zh-CN/app.mjs');
  const settingsZhSrc = read('electron/i18n/zh-CN/settings.mjs');

  setLocale('zh-CN');
  try {
    assert.equal(t('Timed out checking Antigravity sign-in status.'), '检查 Antigravity 登录状态超时。');
    assert.equal(t('Allow shell command?'), '允许执行此 Shell 命令吗？');
    assert.equal(t('Don’t allow'), '不允许');
    assert.equal(t('Restart'), '重新启动');
    assert.equal(t('Restarting…'), '正在重新启动…');
    assert.equal(t('Cloud'), '云端');
    assert.equal(t('Working…'), '正在处理…');
    assert.equal(t('Signing in…'), '正在登录…');
    assert.equal(t('Trust workspace'), '信任工作区');
    assert.equal(t('Allow'), '允许');
    assert.equal(t('Deny'), '拒绝');
  } finally {
    setLocale('en-US');
  }

  // Dead straight-apostrophe key and unused near-duplicates removed from app.mjs.
  assert.doesNotMatch(appZhSrc, /'Don\\'t allow'\s*:/);
  assert.doesNotMatch(appZhSrc, /'Back to chat'\s*:/);
  assert.doesNotMatch(appZhSrc, /open terminal for \/projects and \/resume/);

  // Shadowed duplicate 'Restart' removed from settings.mjs.
  assert.doesNotMatch(settingsZhSrc, /^\s*'Restart'\s*:/m);

  // Zero cross-file duplicate keys in the Antigravity Cloud block of app.mjs.
  const cloudBlock = appZhSrc.slice(appZhSrc.indexOf('// Antigravity Cloud'));
  const keyRe = /^\s*(['"])((?:\\.|(?!\1).)+)\1\s*:/gm;
  const cloudKeys = [];
  let m;
  while ((m = keyRe.exec(cloudBlock))) {
    cloudKeys.push(m[2].replace(/\\'/g, "'").replace(/\\"/g, '"'));
  }
  const zhDir = path.join(APP, 'electron/i18n/zh-CN');
  const otherFiles = fs.readdirSync(zhDir).filter((f) => f.endsWith('.mjs') && f !== 'index.mjs' && f !== 'app.mjs');
  const collisions = [];
  for (const file of otherFiles) {
    const tbl = (await import(new URL(`../electron/i18n/zh-CN/${file}`, import.meta.url))).default;
    for (const k of cloudKeys) {
      if (Object.hasOwn(tbl, k)) collisions.push(`${file}: ${k}`);
    }
  }
  assert.deepEqual(collisions, [], `Cross-file duplicate Cloud keys in app.mjs: ${collisions.join(', ')}`);
});

test('a failed queued Cloud send retains both messages and stops draining until a new transition', async () => {
  const src = read('src/main.jsx');
  const store = createCloudSessionStore({storage:createMemoryStorage()});
  store.setSessions([{id:'c',status:'running'}]);
  const first=store.enqueueFollowUp('c','first');
  const second=store.enqueueFollowUp('c','second');
  const calls=[];
  let ok=false;
  const send={current:null}, drain={current:null};
  const wiring = src.slice(src.indexOf('    const drainQueuedCloudFollowUp ='),src.indexOf('    const handleTurnTransition ='))
    +src.slice(src.indexOf('  const sendAntigravityCloudPrompt ='),src.indexOf('  const openCloudTerminalAndSend ='));
  new Function('cloudSessionStore','sendAntigravityCloudPromptRef','drainQueuedCloudFollowUpRef','cloudApi','reportCloudErrorFor','t',
    wiring)(store,send,drain,{call:async (_,args)=>{calls.push(args.text);return {ok,snapshot:{responding:ok}};}},()=>{},s=>s);
  const tick=()=>new Promise(resolve=>setImmediate(resolve));
  drain.current('c');
  await tick();
  assert.deepEqual(calls,['first']);
  assert.deepEqual(store.getSnapshot().queuedFollowUps.c,[first,second]);
  ok=true;
  drain.current('c',null,{livePicker:true});
  await tick();
  assert.deepEqual(calls,['first']);
  drain.current('c');
  await tick();
  assert.deepEqual(calls,['first','first']);
  assert.deepEqual(store.getSnapshot().queuedFollowUps.c,[second]);
});

test('Cloud quota fallback only uses telemetry from the signed-in account',async()=>{
  const {cloudAccountQuota}=await import('../src/split-view-store.mjs');
  const account='new@example.org';
  const state={status:{signedIn:true,account},sessions:[
    {id:'old',account:'old@example.org',quota:{used:20}},
    {id:'new',account,quota:{used:70}},
  ],snapshots:{old:{telemetry:{email:'old@example.org',quota:{used:21}}}}};
  assert.equal(cloudAccountQuota(state,'old').quota.used,70);
  assert.equal(cloudAccountQuota({...state,status:{signedIn:false}},'old'),null);
  assert.equal(cloudAccountQuota({...state,sessions:state.sessions.slice(0,1)},'old'),null);
  state.snapshots.new={telemetry:{email:account,quota:{used:75}}};
  assert.equal(cloudAccountQuota(state,'new').quota.used,75);
});

test('Cloud terminal close from keyboard and Back to Chat goes through guarded dismissal', () => {
  const main=read('src/main.jsx');
  assert.ok(main.includes('cloudApi.call("dismissPicker", { id })'));
  assert.ok(main.includes('onBackToChat={closeCloudTerminal}'));
  assert.ok(main.includes('if (cloudViewActive) closeCloudTerminal();'));
  assert.ok(main.includes('promptToken: cloudSnapshots[cloudId].promptToken'));
});
