import { releaseLoadDocument } from './support/official-dom-at-load.mjs';
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import React, { act, useSyncExternalStore } from 'react';
import { createRoot } from 'react-dom/client';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import { withPreviewDom, reactProps } from './fixtures/preview-r3b-dom.mjs';
import { createTileLayoutStore, emptySessionEntry, sanitizeSessionEntry } from '../src/tile-layout-store.mjs';

const app = path.resolve(import.meta.dirname, '..');

let server, S, I18n;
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
  S = await server.ssrLoadModule('/src/source-session.jsx');
  releaseLoadDocument();
});
after(() => server?.close());

const h = React.createElement;
const click = (node) => act(async () => {
  reactProps(node).onClick?.({
    preventDefault() {},
    stopPropagation() {},
    currentTarget: node,
    target: node,
    button: 0,
    detail: 1,
    defaultPrevented: false,
  });
});

function memoryStorage() {
  const data = new Map();
  return {
    getItem: (k) => (data.has(k) ? data.get(k) : null),
    setItem: (k, v) => data.set(k, String(v)),
    removeItem: (k) => data.delete(k),
  };
}

test('tile-layout-store persists unifiedNewTabHidden per session', () => {
  assert.equal(emptySessionEntry().unifiedNewTabHidden, false);
  assert.equal(sanitizeSessionEntry({}).unifiedNewTabHidden, false);
  assert.equal(sanitizeSessionEntry({ unifiedNewTabHidden: true }).unifiedNewTabHidden, true);
  assert.equal(sanitizeSessionEntry({ unifiedNewTabHidden: 'yes' }).unifiedNewTabHidden, false);

  const storage = memoryStorage();
  const store = createTileLayoutStore({ storage });
  store.setSession('s1', { unifiedNewTabHidden: true });
  const reloaded = createTileLayoutStore({ storage });
  assert.equal(reloaded.getSession('s1')?.unifiedNewTabHidden, true);
});

test('clicking X on the synthetic New tab closes and removes it from the unified tab bar', async () => {
  await withPreviewDom(async (dom) => {
    const host = dom.document.body.appendChild(dom.document.createElement('div'));
    const storage = memoryStorage();
    const store = createTileLayoutStore({ storage });
    const closedPanes = [];
    const openedPanes = [];

    function Harness() {
      const tileState = useSyncExternalStore(store.subscribe, store.getState);
      const entry = tileState.sessions.s1 ?? emptySessionEntry();
      return h(S.SourceFilePanel, {
        sessionId: 's1',
        cwd: '/tmp/work',
        tab: 'files',
        view: entry,
        onViewChange: (patch) => store.setSession('s1', patch),
        unifiedTabBar: {
          openPanes: new Set(['chat', 'files']),
          customOrder: entry.unifiedTabOrder ?? [],
          onOrderChange: (unifiedTabOrder) => store.setSession('s1', { unifiedTabOrder }),
          onSelectPane: (kind) => openedPanes.push(kind),
          onClosePane: (kind) => closedPanes.push(kind),
          onCreateTab: (kind) => openedPanes.push(kind),
          expanded: false,
          onToggleExpand: () => {},
          createOptions: {},
        },
        onClose: () => {},
      });
    }

    const root = createRoot(host);
    await act(async () => { root.render(h(Harness)); });

    const newTab = host.querySelector('[data-unified-tab-id="pane:new-tab"]');
    assert.ok(newTab, 'New tab is rendered initially when preview pane is not open');
    const closeBtn = newTab.querySelector('.sut-tab-close');
    assert.ok(closeBtn, 'New tab has a close (X) button');

    await click(closeBtn);

    assert.equal(host.querySelector('[data-unified-tab-id="pane:new-tab"]'), null, 'New tab is removed after clicking X');
    assert.equal(store.getSession('s1')?.unifiedNewTabHidden, true, 'dismissal is persisted in session tile state');
    assert.deepEqual(closedPanes, [], 'closing synthetic New tab does not call onClosePane for unopened preview');
    assert.deepEqual(openedPanes, [], 'clicking X does not activate/open preview');

    await act(async () => { root.unmount(); });
  });
});

test('closing an open preview tab removes it without resurrecting synthetic New tab', async () => {
  await withPreviewDom(async (dom) => {
    const host = dom.document.body.appendChild(dom.document.createElement('div'));
    const storage = memoryStorage();
    const store = createTileLayoutStore({ storage });
    let openPanes = new Set(['chat', 'files', 'preview']);
    const listeners = new Set();
    const closePane = (kind) => {
      openPanes = new Set([...openPanes].filter((id) => id !== kind));
      if (kind === 'preview') store.setSession('s1', { unifiedNewTabHidden: true });
      for (const fn of listeners) fn();
    };

    function Harness() {
      const tileState = useSyncExternalStore(store.subscribe, store.getState);
      const panes = useSyncExternalStore((fn) => { listeners.add(fn); return () => listeners.delete(fn); }, () => openPanes);
      const entry = tileState.sessions.s1 ?? emptySessionEntry();
      return h(S.SourceFilePanel, {
        sessionId: 's1',
        cwd: '/tmp/work',
        tab: 'files',
        view: entry,
        onViewChange: (patch) => store.setSession('s1', patch),
        unifiedTabBar: {
          openPanes: panes,
          customOrder: entry.unifiedTabOrder ?? [],
          onOrderChange: (unifiedTabOrder) => store.setSession('s1', { unifiedTabOrder }),
          onSelectPane: () => {},
          onClosePane: closePane,
          onCreateTab: () => {},
          expanded: false,
          onToggleExpand: () => {},
          createOptions: {},
        },
        onClose: () => {},
      });
    }

    const root = createRoot(host);
    await act(async () => { root.render(h(Harness)); });

    const previewTab = host.querySelector('[data-unified-tab-id="pane:preview"]');
    assert.ok(previewTab, 'open preview pane renders pane:preview tab');
    const closeBtn = previewTab.querySelector('.sut-tab-close');
    await click(closeBtn);

    assert.equal(host.querySelector('[data-unified-tab-id="pane:preview"]'), null, 'pane:preview tab is gone');
    assert.equal(host.querySelector('[data-unified-tab-id="pane:new-tab"]'), null, 'synthetic New tab does not reappear');

    await act(async () => { root.unmount(); });
  });
});
