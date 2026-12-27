import './support/official-dom-at-load.mjs';
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React, { act } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createRoot } from 'react-dom/client';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import { withPreviewDom, reactProps } from './fixtures/preview-r3b-dom.mjs';

const app = path.resolve(import.meta.dirname, '..');
const h = React.createElement;

let server, TitlebarUi, RailUi, ContextV4, ContextAdapters, UnifiedModel, UnifiedTabs, ChordModel, I18n;
before(async () => {
  server = await createServer({
    configFile: false,
    root: app,
    plugins: [react()],
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    appType: 'custom',
    logLevel: 'error',
  });
  I18n = await server.ssrLoadModule('/electron/i18n/index.mjs');
  I18n.setLocale('en-US');
  TitlebarUi = await server.ssrLoadModule('/src/source-titlebar.jsx');
  RailUi = await server.ssrLoadModule('/src/source-session-rail.jsx');
  ContextV4 = await server.ssrLoadModule('/src/source-session-rail-context-v4.jsx');
  ContextAdapters = await server.ssrLoadModule('/src/source-session-rail-context-adapters.jsx');
  UnifiedModel = await server.ssrLoadModule('/src/unified-tab-bar-model.mjs');
  UnifiedTabs = await server.ssrLoadModule('/src/source-unified-tabs.jsx');
  ChordModel = await server.ssrLoadModule('/src/session-chord-model.mjs');
});

after(async () => {
  I18n?.setLocale('en-US');
  await server?.close();
});

const renderTitlebar = (props) => renderToStaticMarkup(h(TitlebarUi.SourceTitlebar, {
  surface: 'code',
  section: 'new',
  session: { id: 'cloud:c1', name: 'Deploy Check', cwd: '' },
  loading: false,
  terminalAvailable: true,
  previewAvailable: true,
  filesAvailable: true,
  panes: new Set(),
  ...props,
}));

const cloudOriginFixture = (over = {}) => ({
  sessionId: 'c1',
  status: 'connected',
  statusLabel: 'Connected',
  environmentName: 'Prod Cloud',
  primaryRepo: 'acme/api',
  extraRepoCount: 1,
  branch: 'main',
  repos: [
    { key: 'acme/api', branch: 'main' },
    { key: 'acme/web', branch: 'dev' },
  ],
  pillTooltip: 'Prod Cloud · acme/api (main), acme/web (dev)',
  ...over,
});

// ---------------------------------------------------------------------------
// F029, F124, F036: SourceTitlebar, CloudOriginGutter, multi-repo pill & cloudSpawn
// ---------------------------------------------------------------------------
test('F029/F124/F036: CloudOriginGutter stays visible in railMode; Cloud pill yields only when railOnScreen is true; Local unchanged', () => {
  // railMode=true, railOnScreen=true: CloudOriginGutter stays visible with live-482626 attributes; Cloud repo pill yields.
  const dockedVisible = renderTitlebar({
    railMode: true,
    railOnScreen: true,
    cloudOrigin: cloudOriginFixture(),
  });
  assert.match(dockedVisible, /data-testid="epitaxy-origin-gutter"/);
  assert.match(dockedVisible, /data-slot="origin-glyph"/);
  assert.match(dockedVisible, /data-testid="epitaxy-origin-indicator"/);
  assert.match(dockedVisible, /aria-label="Cloud · Connected"/);
  assert.doesNotMatch(dockedVisible, /data-testid="epitaxy-origin-label"/, 'redundant Cloud repo pill yields while rail is on screen');
  assert.doesNotMatch(dockedVisible, /aria-label="Local"/);

  // railMode=true, railOnScreen=false: BOTH CloudOriginGutter AND Cloud repo pill render, with non-clipping + 1 sibling.
  const railHidden = renderTitlebar({
    railMode: true,
    railOnScreen: false,
    cloudOrigin: cloudOriginFixture(),
  });
  assert.match(railHidden, /data-testid="epitaxy-origin-gutter"/);
  assert.match(railHidden, /data-slot="origin-glyph"/);
  assert.match(railHidden, /data-testid="epitaxy-origin-indicator"/);
  assert.match(railHidden, /data-testid="epitaxy-origin-label">acme\/api<\/span>/);
  assert.match(railHidden, /class="shrink-0 text-muted-as-secondary group-data-\[pills-compact\]\/lead:sr-only" data-testid="epitaxy-origin-extra-count">\+ 1<\/span>/);
  assert.doesNotMatch(railHidden, /acme\/api \+1/, '+N must sit outside truncated primaryRepo label');

  // Local session in railMode=true (cloudOrigin null) preserves exact empty spacer behavior.
  const localRail = renderTitlebar({
    session: { id: 'local-1', name: 'Local Task', cwd: '/tmp/work' },
    railMode: true,
    railOnScreen: false,
    cloudOrigin: null,
  });
  assert.doesNotMatch(localRail, /epitaxy-origin-gutter|epitaxy-origin-indicator|epitaxy-origin-label|st-folder/);
  assert.match(localRail, /<span class="ps-md shrink-0"><\/span>/);
});

test('F124/F036: CloudOriginGutter status tones (connecting pulse, working accent, waiting warning, disconnected danger) and 18px outside panels', () => {
  const connecting = renderTitlebar({
    cloudOrigin: cloudOriginFixture({ status: 'connecting', statusLabel: 'Starting…' }),
  });
  assert.match(connecting, /text-accent animate-pulse motion-reduce:animate-none/);
  assert.match(connecting, /aria-label="Cloud · Starting…"/);

  const working = renderTitlebar({
    cloudOrigin: cloudOriginFixture({ status: 'working', statusLabel: 'Working' }),
  });
  assert.match(working, /class="text-accent" data-slot="origin-glyph" data-testid="epitaxy-origin-indicator"/);

  const waiting = renderTitlebar({
    cloudOrigin: cloudOriginFixture({ status: 'waitingForYou', statusLabel: 'Needs input' }),
  });
  assert.match(waiting, /class="text-warning" data-slot="origin-glyph"/);

  const disconnected = renderTitlebar({
    cloudOrigin: cloudOriginFixture({ status: 'disconnected', statusLabel: 'Disconnected' }),
  });
  assert.match(disconnected, /class="text-danger" data-slot="origin-glyph"/);

  // Outside panels (session popout header): icon renders at 18px optical size (customSize={18} -> 1.125rem).
  const popoutCloud = renderTitlebar({
    popoutWindow: { alwaysOnTop: false, onDock() {}, onTogglePin() {} },
    cloudOrigin: cloudOriginFixture(),
  });
  assert.match(popoutCloud, /data-slot="origin-glyph" data-testid="epitaxy-origin-indicator"/);
  assert.match(popoutCloud, /data-testid="epitaxy-origin-indicator"><span[^>]*data-cds="Icon"[^>]*font-size:calc\(1\.125rem \* var\(--cds-rem-scale, 1\)\)/);
});

test('F036: cloudSpawn renders remote TitlebarSpawnLead during Cloud session start without flashing local pane toggles', () => {
  const html = renderTitlebar({
    session: null,
    spawning: false,
    spawn: null,
    cloudOrigin: null,
    cloudSpawn: { id: 'cloud-start:default', type: 'remote', repoInfo: { name: 'acme/api' } },
  });
  assert.doesNotMatch(html, /New session/, 'draft static title hidden while Cloud starts');
  assert.match(html, /role="status"/);
  assert.match(html, /Loading session/);
  assert.match(html, /data-slot="origin-glyph" data-testid="epitaxy-origin-indicator"/);
  assert.match(html, /animate-pulse/);
  assert.match(html, /data-slot="title-ghost"/);
  assert.doesNotMatch(html, /aria-label="Terminal"|aria-label="Browser"|aria-label="Files"|aria-label="Changes"/, 'zero local pane toggles flash during cloudSpawn');
});

// ---------------------------------------------------------------------------
// F030: SourceCloudSessionTitleMenu (iconless CDS style, hotkeys, disabledReason)
// ---------------------------------------------------------------------------
test('F030: SourceCloudSessionTitleMenu renders iconless CDS groups, Open in › New window, Export, separated Transcript view, and disabledReason', () => {
  const html = renderToStaticMarkup(h(TitlebarUi.SourceCloudSessionTitleMenu, {
    session: { id: 'cloud:c1', name: 'Deploy Check' },
    canSlash: false,
    restarting: true,
    settingsItems: h('div', { 'data-testid': 'transcript-view-sub' }, 'Transcript view'),
    onClose() {},
    onOpenWindow() {},
    onRename() {},
    onExport() {},
    onEditEnvironment() {},
    onOpenProjects() {},
    onOpenResume() {},
    onRestart() {},
    onCloseSession() {},
  }));
  assert.match(html, /data-cloud-title-menu=""/);
  assert.doesNotMatch(html, /data-cds-icon-row=""/, 'uniform iconless CDS title menu prevents 22px misalignment');
  assert.match(html, /Open in/);
  assert.match(html, /Rename/);
  assert.match(html, /Export/);
  assert.match(html, /data-testid="transcript-view-sub"/);
  assert.match(html, /Edit cloud environment/);
  assert.match(html, /Manage remote projects \(\/projects\)/);
  assert.match(html, /Switch remote conversation \(\/resume\)/);
  assert.match(html, /data-cds-disabled-reason="">Session is disconnected<\/span>/);
  assert.match(html, /Restarting…/);
  assert.match(html, /data-cds-disabled-reason="">Restarting…<\/span>/);
  assert.match(html, /data-variant="danger"[^>]*>.*Close session/s);
  assert.doesNotMatch(html, /Close split view/);
  assert.doesNotMatch(html, /Restart cloud session/);
});

test('F030: SourceCloudSessionTitleMenu dispatches capture-phase r/e/1 hotkeys and ignores editable targets & modifiers', async () => {
  await withPreviewDom(async (dom) => {
    const calls = [];
    const host = dom.document.body.appendChild(dom.document.createElement('div'));
    const root = createRoot(host);
    // Track document capture listeners directly so fake-DOM event dispatch exercises the real listener.
    const captureListeners = [];
    const origAdd = dom.document.addEventListener.bind(dom.document);
    const origRemove = dom.document.removeEventListener.bind(dom.document);
    dom.document.addEventListener = (type, fn, opts) => {
      if (type === 'keydown' && opts === true) captureListeners.push(fn);
      return origAdd(type, fn, opts);
    };
    dom.document.removeEventListener = (type, fn, opts) => {
      const idx = captureListeners.indexOf(fn);
      if (type === 'keydown' && opts === true && idx >= 0) captureListeners.splice(idx, 1);
      return origRemove(type, fn, opts);
    };
    const fireKey = (key, extra = {}) => {
      const ev = {
        key,
        defaultPrevented: false,
        isComposing: false,
        repeat: false,
        ctrlKey: false,
        metaKey: false,
        altKey: false,
        target: dom.document.body,
        preventDefault() { this.defaultPrevented = true; },
        stopPropagation() {},
        ...extra,
      };
      for (const fn of [...captureListeners]) fn(ev);
      return ev;
    };
    try {
      await act(async () => {
        root.render(h(TitlebarUi.SourceCloudSessionTitleMenu, {
          session: { id: 'cloud:c1', name: 'Deploy Check' },
          canSlash: true,
          restarting: false,
          onClose: () => calls.push('close'),
          onOpenWindow: (s) => calls.push(['open-window', s.id]),
          onRename: () => calls.push('rename'),
          onExport: () => calls.push('export'),
          onRestart: () => calls.push('restart'),
          onCloseSession: () => calls.push('close-session'),
        }));
      });
      assert.equal(captureListeners.length, 1, 'capture-phase keydown listener registered');

      // Pressing 'r' invokes onClose + onRename and prevents default.
      const evR = fireKey('r');
      assert.equal(evR.defaultPrevented, true);
      assert.deepEqual(calls, ['close', 'rename']);

      // Pressing 'e' invokes onClose + onExport.
      calls.length = 0;
      const evE = fireKey('e');
      assert.equal(evE.defaultPrevented, true);
      assert.deepEqual(calls, ['close', 'export']);

      // Modifier keys are ignored.
      calls.length = 0;
      const evMeta = fireKey('r', { metaKey: true });
      assert.equal(evMeta.defaultPrevented, false);
      assert.deepEqual(calls, []);

      // Editable targets are ignored.
      const input = dom.document.createElement('input');
      input.closest = (sel) => (sel.includes('input') ? input : null);
      const origElement = globalThis.Element;
      globalThis.Element = input.constructor;
      try {
        const evInput = fireKey('r', { target: input });
        assert.equal(evInput.defaultPrevented, false);
        assert.deepEqual(calls, []);
      } finally {
        globalThis.Element = origElement;
      }

      // Opening the 'Open in' submenu enables digit '1' -> onOpenWindow.
      const submenuTrigger = host.find((node) => node.getAttribute?.('data-label') === 'Open in');
      assert.ok(submenuTrigger, 'Open in submenu trigger rendered');
      await act(async () => {
        reactProps(submenuTrigger).onClick({ preventDefault() {}, stopPropagation() {} });
      });
      calls.length = 0;
      const ev1 = fireKey('1');
      assert.equal(ev1.defaultPrevented, true);
      assert.deepEqual(calls, ['close', ['open-window', 'cloud:c1']]);
    } finally {
      await act(async () => { root.unmount(); });
    }
  });
});

// ---------------------------------------------------------------------------
// F033: View options model keeps Cloud clean (only folded Terminal)
// ---------------------------------------------------------------------------
test('F033: titlebarViewOptionsItems scopes Cloud to folded Terminal only', () => {
  const hidden = ChordModel.titlebarViewOptionsItems({
    surface: 'code',
    session: true,
    cloud: true,
    terminalAvailable: true,
    cloudTerminalAvailable: true,
    previewAvailable: true,
    filesAvailable: true,
    sideChatAvailable: true,
    hasTasks: true,
    hasPlan: true,
    hasRuns: true,
    panes: new Set(['terminal']),
    hiddenCount: 1,
  });
  assert.deepEqual(hidden.map((i) => [i.kind, i.checked]), [['terminal', true]]);

  const wide = ChordModel.titlebarViewOptionsItems({
    surface: 'code',
    session: true,
    cloud: true,
    terminalAvailable: true,
    cloudTerminalAvailable: true,
    previewAvailable: true,
    filesAvailable: true,
    sideChatAvailable: true,
    hasTasks: true,
    hasPlan: true,
    hasRuns: true,
    panes: new Set(),
    hiddenCount: 0,
  });
  assert.deepEqual(wide, []);
});

// ---------------------------------------------------------------------------
// F031/F125: unified-tab-bar-model, SourceUnifiedTabBar & FilePanel forwarding
// ---------------------------------------------------------------------------
test('F031/F125: buildUnifiedTabs allowedPanes & scopedUnifiedCreateOptions block local-only panes in Cloud', () => {
  const cloudTabs = UnifiedModel.buildUnifiedTabs({
    openPanes: new Set(['preview', 'tasks', 'changes', 'terminal', 'plan']),
    fileTabs: [{ path: '/work/src/index.js' }],
    includeNewTab: true,
    includeEmptyFilesTab: false,
    allowedPanes: new Set(['files', 'terminal']),
  });
  assert.deepEqual(cloudTabs.map((t) => t.id), ['pane:terminal', 'file:/work/src/index.js']);

  // Default allowedPanes=null keeps full local behavior unchanged.
  const localTabs = UnifiedModel.buildUnifiedTabs({
    openPanes: new Set(['changes', 'terminal']),
    fileTabs: [{ path: '/work/src/index.js' }],
    includeNewTab: true,
  });
  assert.deepEqual(localTabs.map((t) => t.id), ['pane:new-tab', 'pane:changes', 'pane:terminal', 'file:/work/src/index.js']);

  // scopedUnifiedCreateOptions for Cloud exposes only Terminal (or empty when unavailable).
  const cloudCreateOpts = UnifiedModel.scopedUnifiedCreateOptions({ cloud: true, terminalAvailable: true, canOpenPlan: true });
  assert.deepEqual(cloudCreateOpts, {
    canOpenBrowser: false,
    canOpenTasks: false,
    canOpenFiles: false,
    canOpenChanges: false,
    canOpenTerminal: true,
    canOpenPlan: false,
  });
  assert.deepEqual(UnifiedModel.unifiedCreateMenuItems(cloudCreateOpts).map((i) => i.kind), ['terminal']);
  assert.deepEqual(UnifiedModel.unifiedCreateMenuItems(UnifiedModel.scopedUnifiedCreateOptions({ cloud: true, terminalAvailable: false })), []);

  // Local scopedUnifiedCreateOptions preserves all enabled panes.
  const localCreateOpts = UnifiedModel.scopedUnifiedCreateOptions({ cloud: false, terminalAvailable: true, canOpenPlan: true });
  assert.deepEqual(UnifiedModel.unifiedCreateMenuItems(localCreateOpts).map((i) => i.kind), ['preview', 'tasks', 'files', 'changes', 'terminal', 'plan']);
});

test('F031/F125: SourceUnifiedTabBar hides + when no creatable Cloud tabs and gates Open in new window via canPopOutTab', async () => {
  const noAddHtml = renderToStaticMarkup(h(UnifiedTabs.SourceUnifiedTabBar, {
    tabs: [{ id: 'file:/w/a.js', kind: 'file', pane: 'files', path: '/w/a.js', label: 'a.js', icon: 'File' }],
    activeId: 'file:/w/a.js',
    createOptions: UnifiedModel.scopedUnifiedCreateOptions({ cloud: true, terminalAvailable: false }),
    onCreateTab() {},
  }));
  assert.doesNotMatch(noAddHtml, /data-unified-tab-add/, '+ menu button hides when Cloud has zero creatable panes');

  // Verify FilePanel in source-session.jsx forwards allowedPanes and canPopOutTab cleanly.
  const sessionSrc = fs.readFileSync(path.join(app, 'src/source-session.jsx'), 'utf8');
  assert.match(sessionSrc, /allowedPanes:\s*unifiedTabBar\.allowedPanes\s*\?\?\s*null/);
  assert.match(sessionSrc, /allowedPanes=\{unifiedTabBar\.allowedPanes\s*\?\?\s*null\}/);
  assert.match(sessionSrc, /canPopOutTab=\{canPopOutUnifiedTab\}/);

  // Verify mounted context menu omits "Open in new window" when canPopOutTab returns false.
  await withPreviewDom(async (dom) => {
    const host = dom.document.body.appendChild(dom.document.createElement('div'));
    const root = createRoot(host);
    let popped = 0;
    const tabs = [
      { id: 'file:/w/a.js', kind: 'file', pane: 'files', path: '/w/a.js', label: 'a.js', icon: 'File', closable: true },
      { id: 'pane:terminal', kind: 'terminal', pane: 'terminal', label: 'Terminal', icon: 'CommandLinePrompt', closable: true },
    ];
    try {
      await act(async () => {
        root.render(h(UnifiedTabs.SourceUnifiedTabBar, {
          tabs,
          activeId: 'file:/w/a.js',
          onPopOut: () => { popped++; },
          canPopOutTab: () => false,
          onClose() {},
        }));
      });
      const tabNode = host.find((n) => n.getAttribute?.('data-unified-tab-id') === 'pane:terminal');
      assert.ok(tabNode, 'terminal tab rendered');
      await act(async () => {
        reactProps(tabNode).onContextMenu({ preventDefault() {}, stopPropagation() {}, currentTarget: tabNode });
      });
      const text = dom.document.body.textContent || '';
      assert.doesNotMatch(text, /Open in new window/, 'popout item suppressed when canPopOutTab returns false');
      assert.equal(popped, 0);
    } finally {
      await act(async () => { root.unmount(); });
    }
  });
});

// ---------------------------------------------------------------------------
// F079: RailContextUsage suppresses windowOnly breakdown prompt for Cloud/remote
// ---------------------------------------------------------------------------
test('F079: RailContextUsage hides "Send a message to see the breakdown." on remote/Cloud sessions while preserving Local behavior', () => {
  const renderContext = (hostValue, sessionRef, extra = {}) => renderToStaticMarkup(
    h(ContextAdapters.SessionRailContextHostContext.Provider, { value: hostValue },
      h(ContextV4.RailContextUsage, {
        sessionRef,
        modelId: 'gemini-2.5-pro',
        presentation: 'inline',
        inlineOpen: true,
        ...extra,
      })),
  );

  const cloudHost = {
    usage: { last: { totalTokens: 262144 }, modelContextWindow: 1048576 },
    core: { engine: 'antigravity' },
    modelId: 'gemini-2.5-pro',
    running: false,
    connected: true,
    fresh: false,
    breakdownUnavailable: true,
    onCompact: undefined,
  };
  const cloudHtml = renderContext(cloudHost, { id: 'cloud:c1', type: 'remote' }, { onCompact: undefined });
  assert.match(cloudHtml, /25% used/);
  assert.match(cloudHtml, /role="progressbar"[^>]*aria-valuenow="25"/);
  assert.doesNotMatch(cloudHtml, /Send a message to see the breakdown\./);
  assert.doesNotMatch(cloudHtml, /Compact session/, 'Cloud never wires /compact');
  assert.doesNotMatch(cloudHtml, /until auto-compact/, 'antigravity engine does not leak Codex 90% auto-compact');

  // Even without breakdownUnavailable flag, remote sessionRef suppresses windowOnly prompt.
  const remoteWithoutFlag = renderContext({ ...cloudHost, breakdownUnavailable: undefined }, { id: 'cloud:c1', type: 'remote' });
  assert.doesNotMatch(remoteWithoutFlag, /Send a message to see the breakdown\./);

  // Active Cloud session without usage yet (fresh=false) -> "Send a message to see context usage."
  const noDataHtml = renderContext({ ...cloudHost, usage: null, fresh: false }, { id: 'cloud:c1', type: 'remote' });
  assert.match(noDataHtml, /Send a message to see context usage\./);

  // Brand-new empty Cloud session (fresh=true) -> "0% used".
  const freshHtml = renderContext({ ...cloudHost, usage: null, fresh: true }, { id: 'cloud:c1', type: 'remote' });
  assert.match(freshHtml, /0% used/);

  // Local session keeps windowOnly prompt untouched.
  const localHtml = renderContext(
    { usage: { last: { totalTokens: 120000 }, modelContextWindow: 200000 }, core: { engine: 'codex' }, modelId: 'gpt-x', running: false, connected: true },
    { id: 'local-1', type: 'local' },
    { onCompact() {} },
  );
  assert.match(localHtml, /60% used/);
  assert.match(localHtml, /Send a message to see the breakdown\./);
});

// ---------------------------------------------------------------------------
// F078, F112, F080, F087, F131, F101, F106: CloudSessionRailHostView & formatCloudQuota
// ---------------------------------------------------------------------------
test('F078/F112: formatCloudQuota parses percentage, fraction, used_percentage, string, and empty quota shapes safely', () => {
  assert.equal(RailUi.formatCloudQuota(null), null);
  assert.equal(RailUi.formatCloudQuota(undefined), null);
  assert.equal(RailUi.formatCloudQuota('   '), null);
  assert.equal(RailUi.formatCloudQuota({}), null);
  assert.equal(RailUi.formatCloudQuota([]), null);
  assert.deepEqual(RailUi.formatCloudQuota('80% remaining'), { summary: '80% remaining', usedPct: null, detail: undefined });
  assert.deepEqual(RailUi.formatCloudQuota({ remaining_percentage: 72.4, reset_time: 'in 2h' }), { summary: '72% remaining', usedPct: 28, detail: 'in 2h' });
  assert.deepEqual(RailUi.formatCloudQuota({ remaining_fraction: 0.65 }), { summary: '65% remaining', usedPct: 35, detail: undefined });
  assert.deepEqual(RailUi.formatCloudQuota({ used_percentage: 85, quota_note: 'Resets daily' }), { summary: '15% remaining', usedPct: 85, detail: 'Resets daily' });
  assert.deepEqual(RailUi.formatCloudQuota({ remaining_percentage: 140 }), { summary: '100% remaining', usedPct: 0, detail: undefined });
  assert.deepEqual(RailUi.formatCloudQuota({ remaining_percentage: -5 }), { summary: '0% remaining', usedPct: 100, detail: undefined });
});

test('F078/F112: formatCloudQuota unwraps nested agy envelopes, prefers Gemini 5h buckets, and parses nested window keys', () => {
  // Wave 1 `agy usage --json` command.data envelope: prefers Gemini Models over Claude, and 5h over weekly.
  assert.deepEqual(
    RailUi.formatCloudQuota({
      command: {
        data: {
          groups: [
            {
              name: 'Claude and GPT models',
              buckets: [
                { window: '5h', remaining_fraction: 0.75, reset_time: '2026-12-21T10:00:00Z' },
                { window: 'weekly', remaining_fraction: 0.9, reset_time: '2026-12-28T00:00:00Z' },
              ],
            },
            {
              name: 'Gemini Models',
              buckets: [
                { window: 'weekly', remaining_fraction: 1.0, reset_time: '1970-01-01T00:00:00Z' },
                { window: '5h', remaining_fraction: 0.6, reset_time: '2026-12-21T08:00:00Z', description: 'Gemini quota' },
              ],
            },
          ],
        },
      },
    }),
    { summary: '60% remaining', usedPct: 40, detail: '2026-12-21T08:00:00Z' },
  );

  // ConnectRPC response.quotaSummary envelope with camelCase fields (Track E / harness shape).
  assert.deepEqual(
    RailUi.formatCloudQuota({
      response: {
        quotaSummary: {
          groups: [
            { displayName: 'Claude and GPT models', buckets: [{ window: '7_day', remaining_fraction: 0.5, reset_time: '2026-12-28T00:00:00Z' }] },
            {
              displayName: 'Gemini Models',
              buckets: [
                { window: 'weekly', used_percentage: 40, resetTime: '2026-12-28T00:00:00Z' },
                { window: '5_hour', remainingFraction: 0.25, resetTime: '2026-12-21T08:00:00Z' },
              ],
            },
          ],
        },
      },
    }),
    { summary: '25% remaining', usedPct: 75, detail: '2026-12-21T08:00:00Z' },
  );

  // quota_summary snake_case envelope + epoch-0 reset placeholder falls back to bucket description.
  assert.deepEqual(
    RailUi.formatCloudQuota({
      quota_summary: {
        groups: [
          {
            display_name: 'Gemini Models',
            buckets: [{ display_name: 'Five Hour Limit Remaining', usedPercent: 18, reset_time: '1970-01-01T00:00:00Z', description: 'Gemini 5h window' }],
          },
        ],
      },
    }),
    { summary: '82% remaining', usedPct: 18, detail: 'Gemini 5h window' },
  );

  // Direct groups payload with Gemini weekly-only falls back cleanly to weekly; invalid Gemini falls back to valid group.
  assert.deepEqual(
    RailUi.formatCloudQuota({
      groups: [
        { name: 'Gemini Models', buckets: [{ window: '7_day', remainingFraction: 0.85, resetTime: '2026-12-28T00:00:00Z' }] },
      ],
    }),
    { summary: '85% remaining', usedPct: 15, detail: '2026-12-28T00:00:00Z' },
  );
  assert.deepEqual(
    RailUi.formatCloudQuota({
      groups: [
        { name: 'Gemini Models', buckets: [{ window: '5_hour', remainingFraction: 'bad' }] },
        { name: 'Claude Models', buckets: [{ window: '5_h', remaining_fraction: 0.5, reset_time: '1970-01-01T00:00:00Z' }] },
      ],
    }),
    { summary: '50% remaining', usedPct: 50, detail: undefined },
  );

  // Nested window keys: five_hour / fiveHour / session / primary preferred over weekly / seven_day / sevenDay / secondary.
  const resetSec = Math.floor(Date.parse('2026-12-21T08:00:00Z') / 1000);
  assert.deepEqual(
    RailUi.formatCloudQuota({
      five_hour: { used_percentage: 120, resets_at: resetSec },
      weekly: { remaining_fraction: 0.6 },
    }),
    { summary: '0% remaining', usedPct: 100, detail: '2026-12-21T08:00:00.000Z' },
  );
  assert.deepEqual(
    RailUi.formatCloudQuota({
      weekly: { remaining_fraction: 0.9 },
      fiveHour: { usedPercent: 30, resetsAt: '2026-12-21T09:30:00Z' },
    }),
    { summary: '70% remaining', usedPct: 30, detail: '2026-12-21T09:30:00Z' },
  );
  assert.deepEqual(
    RailUi.formatCloudQuota({
      session: { remainingFraction: 0.72, resetTime: 'in 3h' },
    }),
    { summary: '72% remaining', usedPct: 28, detail: 'in 3h' },
  );
  assert.deepEqual(
    RailUi.formatCloudQuota({
      primary: { remaining_fraction: 0.45, resets_at: 0 },
    }),
    { summary: '45% remaining', usedPct: 55, detail: undefined },
  );
  assert.deepEqual(
    RailUi.formatCloudQuota({
      five_hour: { used_percentage: 'bad' },
      weekly: { remaining_fraction: 0.6, reset_time: '2026-12-28T00:00:00Z' },
    }),
    { summary: '60% remaining', usedPct: 40, detail: '2026-12-28T00:00:00Z' },
  );
  assert.deepEqual(
    RailUi.formatCloudQuota({
      seven_day: { used_percentage: 22, resetsAt: resetSec * 1000 },
    }),
    { summary: '78% remaining', usedPct: 22, detail: '2026-12-21T08:00:00.000Z' },
  );
  assert.deepEqual(
    RailUi.formatCloudQuota({
      sevenDay: { usedPercent: 15 },
    }),
    { summary: '85% remaining', usedPct: 15, detail: undefined },
  );
  assert.deepEqual(
    RailUi.formatCloudQuota({
      secondary: { remaining_fraction: 0.9 },
    }),
    { summary: '90% remaining', usedPct: 10, detail: undefined },
  );

  // Empty / invalid nested shapes still return null cleanly.
  assert.equal(RailUi.formatCloudQuota({ groups: [] }), null);
  assert.equal(RailUi.formatCloudQuota({ quotaSummary: { groups: [{ displayName: 'Gemini', buckets: [] }] } }), null);
  assert.equal(RailUi.formatCloudQuota({ five_hour: { used_percentage: 'bad' } }), null);
});

function renderCloudRail(cloudOverrides = {}, hostOverrides = {}) {
  const scopeStore = RailUi.createRailScopeStore();
  return renderToStaticMarkup(
    h(
      RailUi.SessionRailRow,
      {
        rail: {
          enabled: true,
          on: true,
          active: true,
          docked: true,
          raised: false,
          onScreen: true,
          fits: true,
          shown: true,
          railMode: true,
          sessionRef: { id: 'cloud:agy-c1', type: 'remote' },
          scopeStore,
          rowClassName: 'contents',
          panelBodyClassName: 'contents',
        },
        host: {
          mountKey: 'cloud:agy-c1',
          isPanelActive: true,
          readOnly: false,
          cloud: {
            environmentName: 'Prod Cloud',
            status: 'running',
            account: 'dev@gmail.com',
            planTier: 'Google AI Ultra',
            project: 'API',
            repos: [
              { key: 'acme/api', branch: 'main' },
              { key: 'acme/web', branch: 'dev' },
            ],
            quota: { remaining_percentage: 72, reset_time: 'in 2h' },
            onEditEnvironment() {},
            onOpenProjects() {},
            onOpenResume() {},
            onOpenExternal() {},
            context: {
              usage: { modelContextWindow: 1048576, last: { totalTokens: 262144 } },
              core: { engine: 'antigravity' },
              breakdownUnavailable: true,
              fresh: false,
              onCompact() { throw new Error('Cloud must never expose onCompact'); },
            },
            ...cloudOverrides,
          },
          ...hostOverrides,
        },
      },
      h(RailUi.SessionRailColumn, null),
    ),
  );
}

test('F078/F087/F131/F101/F106: CloudSessionRailHostView uses v4 slots, shows Quota Usage card, extra-repo branch, Subscription plan, overflow tooltips, and Restart on disconnect', () => {
  const html = renderCloudRail();
  assert.match(html, /Environment/);
  assert.match(html, /Prod Cloud/);
  assert.match(html, /dev@gmail\.com \(Google AI Ultra\)/);
  // Overflow tooltips on Account & Project values (F106).
  assert.match(html, /overflow-x-clip text-ellipsis[^>]*>dev@gmail\.com \(Google AI Ultra\)<\/span>/);
  assert.match(html, /overflow-x-clip text-ellipsis[^>]*>API<\/span>/);
  // Official addFolder `+` button for multi-repo session (retires deprecated saveEnvironment `/projects` row).
  assert.match(html, /aria-label="Projects &amp; repositories"/);
  assert.doesNotMatch(html, /\/projects/, 'deprecated saveEnvironment /projects row retired in favor of official addFolder');
  // Extra-repo inline branch chip (F087).
  assert.match(html, /acme\/web/);
  assert.match(html, />dev<\/span>/, 'extra-repo branch rendered visibly inline via BranchChipV4');
  // Resume conversation row uses v4 primitives + CDS disabled:opacity-disabled and matches Projects & repositories without raw /resume CLI suffix (R38).
  assert.match(html, /Resume conversation/);
  assert.match(html, /min-w-0 flex-1 truncate text-start text-secondary">Resume conversation<\/span>/);
  assert.doesNotMatch(html, />\/resume<\/span>/, 'R38: CloudSessionRailHostView must not leak raw /resume CLI suffix');
  assert.match(html, /disabled:opacity-disabled/);
  assert.doesNotMatch(html, /disabled:opacity-50/);
  // Usage card renders Quota row + RailPctMeter (F078/F112).
  assert.match(html, /data-rail-card="plugin:cloud-usage"/);
  assert.match(html, /Usage/);
  assert.match(html, /Quota/);
  assert.match(html, /data-testid="rail-meter"/);
  assert.match(html, /72% remaining/);
  // Context card suppresses windowOnly prompt AND enforces onCompact=undefined.
  assert.match(html, /25% used/);
  assert.doesNotMatch(html, /Send a message to see the breakdown\./);
  assert.doesNotMatch(html, /Compact session/);

  // Empty repos renders full official addFolder row with BookClosed icon and "Projects & repositories".
  const emptyRepoHtml = renderCloudRail({ repos: [], quota: null });
  assert.match(emptyRepoHtml, /Projects &amp; repositories/);
  assert.doesNotMatch(emptyRepoHtml, /data-rail-card="plugin:cloud-usage"/);

  // Nested agy quotaSummary.groups[].buckets[] payload renders Usage/Quota card cleanly (cross-track schema parity).
  const nestedQuotaHtml = renderCloudRail({
    quota: {
      quotaSummary: {
        groups: [
          { displayName: 'Claude and GPT models', buckets: [{ window: '5_hour', remainingFraction: 0.9 }] },
          {
            displayName: 'Gemini Models',
            buckets: [
              { window: 'weekly', used_percentage: 40, resetTime: '2026-12-28T00:00:00Z' },
              { window: '5_hour', remainingFraction: 0.25, resetTime: '2026-12-21T08:00:00Z' },
            ],
          },
        ],
      },
    },
  });
  assert.match(nestedQuotaHtml, /data-rail-card="plugin:cloud-usage"/);
  assert.match(nestedQuotaHtml, /data-testid="rail-meter"/);
  assert.match(nestedQuotaHtml, /25% remaining/);

  // Plan tier without account uses t("Subscription plan"), NEVER t("Plan") (Canonical Contract #7 / F101).
  const planOnlyHtml = renderCloudRail({ account: '', planTier: 'Google AI Ultra' });
  assert.match(planOnlyHtml, /Subscription plan/);
  assert.doesNotMatch(planOnlyHtml, />Plan<\/span>/);

  // Disconnected Cloud session exposes Restart session recovery button and disables it while restarting.
  const disconnectedHtml = renderCloudRail({
    status: 'disconnected',
    restarting: false,
    onRestart() {},
  });
  assert.match(disconnectedHtml, /Restart session/);
  assert.doesNotMatch(disconnectedHtml, /Resume conversation/);

  const restartingHtml = renderCloudRail({
    status: 'disconnected',
    restarting: true,
    onRestart() {},
  });
  assert.match(restartingHtml, /Restarting…/);
  assert.match(restartingHtml, /disabled=""/);
});

test('F080: Editing a saved Cloud environment from the Session Rail writes editEnvironmentRequest onto scopeStore without calling global onEditEnvironment', async () => {
  await withPreviewDom(async (dom) => {
    const baseStyle = dom.window.getComputedStyle;
    dom.window.getComputedStyle = (node) => ({ ...baseStyle(node), animationName: 'none', animationDuration: '0s', transitionDuration: '0s' });
    globalThis.getComputedStyle = dom.window.getComputedStyle;
    if (typeof dom.document.getElementById !== 'function') dom.document.getElementById = (id) => dom.document.querySelector(`[id="${id}"]`);
    Object.assign(dom.window, { setTimeout, clearTimeout, setInterval, clearInterval });

    const scopeStore = RailUi.createRailScopeStore();
    const host = dom.document.body.appendChild(dom.document.createElement('div'));
    const root = createRoot(host);
    const savedEnv = { id: 'cloud-env-1', name: 'Prod Cloud', target: { kind: 'cloud', repos: [{ key: 'acme/api', branch: 'main' }] }, settings: {} };
    let globalFallbackCalls = 0;
    const renderRail = (envId) => h(
      RailUi.SessionRailRow,
      {
        rail: {
          enabled: true,
          on: true,
          active: true,
          docked: true,
          raised: false,
          onScreen: true,
          fits: true,
          shown: true,
          railMode: true,
          sessionRef: { id: 'cloud:agy-c80', type: 'remote' },
          scopeStore,
          rowClassName: 'contents',
          panelBodyClassName: 'contents',
        },
        host: {
          mountKey: 'cloud:agy-c80',
          isPanelActive: true,
          readOnly: false,
          savedEnvironments: [savedEnv],
          recentRepos: [{ key: 'acme/api', branch: 'main' }],
          cloudEnabled: true,
          updateEnvironment: async () => {},
          cloud: {
            environmentId: envId,
            environmentName: 'Prod Cloud',
            status: 'running',
            repos: [{ key: 'acme/api', branch: 'main' }],
            onEditEnvironment: () => { globalFallbackCalls++; },
          },
        },
      },
      h(RailUi.SessionRailColumn, null),
    );
    try {
      // Saved Cloud environment -> routes through scopeStore.editEnvironmentRequest (in-place edit via SessionRailSaveEnvironment).
      await act(async () => { root.render(renderRail('cloud-env-1')); });
      const editBtn = host.find((n) => n.localName === 'button' && n.getAttribute?.('aria-label') === 'Edit cloud environment');
      assert.ok(editBtn, 'Edit cloud environment button rendered');
      await act(async () => { reactProps(editBtn).onClick({}); });
      assert.equal(scopeStore.getState().editEnvironmentRequest, 'cloud-env-1');
      assert.equal(globalFallbackCalls, 0, 'must not mutate global Home environment selection via fallback editor');

      // Virtual/unsaved default Cloud environment -> falls back cleanly to cloud.onEditEnvironment.
      scopeStore.setState({ editEnvironmentRequest: null });
      await act(async () => { root.render(renderRail('antigravity-cloud-default')); });
      const editDefaultBtn = host.find((n) => n.localName === 'button' && n.getAttribute?.('aria-label') === 'Edit cloud environment');
      assert.ok(editDefaultBtn);
      await act(async () => { reactProps(editDefaultBtn).onClick({}); });
      assert.equal(scopeStore.getState().editEnvironmentRequest, null);
      assert.equal(globalFallbackCalls, 1);
    } finally {
      await act(async () => { root.unmount(); });
    }
  });
});
