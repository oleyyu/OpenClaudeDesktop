// ui-bugcheck routines-1: the Code Routines page's cds-core links (the card's Card.Link, the card menu's Edit item; both
// shared-frame fa) navigate through CdsRouterContext. SourceCodeRoutines must provide it, or the links fall back to a
// plain <a href> that main.cjs will-navigate drops (click / Enter / Edit did nothing). The Edit link's ?edit=true must
// reach the page's search and the window's own location (cdbc75b4b Qt reads both before it opens the edit form), and is
// cleared again by Qt's router replace over the window path (shared-18 XW).
// Vite SSR with the generated page replaced by a probe that records the two contexts it is rendered in.
import './support/official-dom-at-load.mjs';
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';

const ROOT = path.resolve(import.meta.dirname, '..');
const PROBE = '\0ui-bugcheck-routines-1-page';
const probePage = {
  name: 'probe-code-routines-page',
  enforce: 'pre',
  resolveId(source, importer) {
    if (source === './generated/code-routines-v4/index.mjs' && importer?.endsWith('/src/source-code-routines.jsx')) return PROBE;
    return null;
  },
  load(id) {
    if (id !== PROBE) return null;
    return `import React from 'react';
import { CdsRouterContext } from '/src/cds-core.mjs';
import { RoutinesSharedHost } from '/src/source-routines-shared-adapters.jsx';
export function CodeRoutinesPage(props) {
  globalThis.__routinesProbe = { router: React.useContext(CdsRouterContext), shared: React.useContext(RoutinesSharedHost), props };
  return null;
}`;
  },
};
let server, page, model;
before(async () => {
  server = await createServer({ configFile: false, root: ROOT, plugins: [probePage, react()],
    server: { middlewareMode: true, hmr: false, ws: false, watch: null }, appType: 'custom', logLevel: 'error' });
  page = await server.ssrLoadModule('/src/source-code-routines.jsx');
  model = await server.ssrLoadModule('/src/code-routine-model.mjs');
});
after(async () => { delete globalThis.__routinesProbe; await server?.close(); });

// The renderer window's location / history (app://localhost/index.html), replaceState rewriting the location as Chromium does.
function withWindow(fn, search = '') {
  const saved = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const location = { pathname: '/index.html', search, hash: '', get href() { return `app://localhost${this.pathname}${this.search}${this.hash}`; } };
  const replaced = [];
  const history = { state: { __TSR_key: 'k' }, replaceState(state, _title, url) {
    replaced.push({ state, url });
    const next = new URL(url, location.href);
    location.pathname = next.pathname; location.search = next.search; location.hash = next.hash;
  } };
  Object.defineProperty(globalThis, 'window', { value: { location, history }, configurable: true, writable: true });
  try { return fn({ location, history, replaced }); }
  finally { if (saved) Object.defineProperty(globalThis, 'window', saved); else delete globalThis.window; }
}
const render = (props) => {
  delete globalThis.__routinesProbe;
  renderToStaticMarkup(React.createElement(page.SourceCodeRoutines, { call: async () => [], subscribe: () => () => {}, ...props }));
  return globalThis.__routinesProbe;
};

test('routines-1: the Edit link keeps its ?edit=true (other query keys still dropped)', () => {
  assert.deepEqual(model.routineHrefTarget('/code/routines/t1?edit=true'), { id: 't1', search: '?edit=true' });
  assert.deepEqual(model.routineHrefTarget('/scheduled-task/t%201?edit=true#x'), { id: 't 1', search: '?edit=true' });
  assert.deepEqual(model.routineHrefTarget('/code/routines/t1?tab=1'), { id: 't1' });
  assert.deepEqual(model.routineHrefTarget('/code/routines/t1'), { id: 't1' });
});

test('routines-1: the page is rendered under a CdsRouterContext whose navigate selects the card\'s task', () => {
  const selected = [];
  const probe = render({ onSelect: (id) => selected.push(id) });
  assert.ok(probe, 'the page rendered');
  assert.equal(typeof probe.router?.navigate, 'function', 'CdsRouterContext is provided (Card.Link / Edit item navigate through it)');
  withWindow(({ location, replaced }) => {
    probe.router.navigate('/code/routines/task-1');
    assert.deepEqual(selected, ['task-1']);
    assert.equal(location.search, '', 'a plain card link adds no query');
    assert.equal(replaced.length, 0);
  });
});

test('routines-1: the Edit item mirrors ?edit=true into the window (Qt Zt) and Qt\'s clear removes it again', () => {
  const selected = [];
  const probe = render({ onSelect: (id) => selected.push(id) });
  withWindow(({ location, history, replaced }) => {
    probe.router.navigate('/code/routines/task-1?edit=true');
    assert.deepEqual(selected, ['task-1']);
    assert.equal(location.search, '?edit=true');
    assert.equal(location.pathname, '/index.html', 'no navigation: the window path stays');
    assert.deepEqual(replaced[0].state, { __TSR_key: 'k' }, 'history.state is kept');
    // shared-18 XW: router.replace(`${pathname}${rest}${hash}`) once the form opened.
    probe.shared.navigate(`${location.pathname}${location.hash}`, { replace: true });
    assert.equal(location.search, '');
    assert.deepEqual(selected, ['task-1'], 'the clear does not change the selection');
  });
});

test('routines-1: only the routine keys are mirrored; the window\'s other query is left alone', () => {
  const probe = render({ onSelect() {} });
  withWindow(({ location }) => {
    probe.router.navigate('/code/routines/task-1?edit=true');
    assert.equal(new URLSearchParams(location.search).get('edit'), 'true');
    assert.equal(new URLSearchParams(location.search).get('popout'), 'x');
    probe.shared.navigate('/index.html', { replace: true });
    assert.equal(location.search, '?popout=x');
  }, '?popout=x');
});

test('routines-1: the page search carries edit=true only for the task it was pushed with', () => {
  // The search lives in the host's state; a fresh render (no push yet) has none, whatever is selected.
  const probe = render({ selectedId: 'task-1', onSelect() {} });
  assert.equal(probe.shared.search, '');
  assert.equal(probe.shared.pathname, '/code/routines/task-1');
});
