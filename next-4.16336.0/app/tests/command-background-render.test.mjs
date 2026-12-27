// Run in background on a running Bash card (4.16336.0 turn-mark Yo / Xo): the official running footer draws the button
// for a tool id the turn-mark host context (Do, read by Uo()) lists in liveRunningBackgroundableToolIds, which
// source-code-transcript.jsx now provides (command-background-model.mjs). SSR in middleware mode; turn-mark's Bash body
// (xd) is exposed to the test by a transform, since rows start collapsed in SSR.
import './support/official-dom-at-load.mjs'; // cds-core (wave cc3) / chat-renderer-v4 read `document` / DOMParser at load
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';

const app = path.resolve(import.meta.dirname, '..');

// The official app is client-rendered (no SSR): stores read with useSyncExternalStore and no getServerSnapshot, and a
// window. SSR here takes the client snapshot as the server one, with a minimal window / document (as
// tests/cowork-live-generated.test.mjs does).
{
  const internals = React.__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE;
  let dispatcher;
  renderToStaticMarkup(React.createElement(function Capture() { dispatcher = internals.H; return null; }));
  const useStore = dispatcher.useSyncExternalStore;
  dispatcher.useSyncExternalStore = (subscribe, getSnapshot, getServerSnapshot) => useStore(subscribe, getSnapshot, getServerSnapshot ?? getSnapshot);
}


let server, TM;
before(async () => {
  server = await createServer({ configFile: false, root: app, plugins: [react(), { name: 'expose-bash-body', transform(code, id) { if (id.endsWith('/generated/transcript-rows/turn-mark.mjs')) return code + '\nexport { xd as __BashBody };\n'; } }],
    server: { middlewareMode: true, hmr: false, ws: false, watch: null }, appType: 'custom', logLevel: 'error' });
  const i18n = await server.ssrLoadModule('/electron/i18n/index.mjs');
  i18n.setLocale?.('en-US');
  await server.ssrLoadModule('/src/source-code-transcript.jsx'); // the renderer's module graph, as the app loads it
  TM = await server.ssrLoadModule('/src/generated/transcript-rows/turn-mark.mjs');
  globalThis.document ??= { body: { nodeType: 1 }, head: { appendChild() {}, querySelector: () => null }, createElement: () => ({ relList: { supports: () => false }, setAttribute() {}, style: {} }),
    querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, removeEventListener() {}, documentElement: { dataset: {}, getAttribute: () => null }, cookie: '' };
  globalThis.window ??= { document: globalThis.document, navigator: { userAgent: 'Mozilla/5.0 (Macintosh)' }, addEventListener() {}, removeEventListener() {},
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }), location: { href: 'file:///', pathname: '/', search: '' } };
});
after(() => server?.close());

// The expanded running Bash body (turn-mark xd → yd → Zo, the footer with Yo) inside the context the transcript provides.
test('official Bash body: the running footer draws Run in background for a tool id the host context lists', () => {
  const tool = { id: 'c1', name: 'Bash', status: 'running', input: { command: 'sleep 600' }, startedAt: Date.now() - 84000 };
  const clicks = [];
  const live = { sessionId: 's1', liveRunningToolIds: new Set(['c1']) };
  const body = (value) => renderToStaticMarkup(React.createElement(TM.TranscriptLiveScopeContext.Provider, { value: live },
    React.createElement(TM.Do.Provider, { value }, React.createElement(TM.__BashBody, { tool }))));
  const on = body({ liveRunningBackgroundableToolIds: new Set(['c1']), backgroundRunningTools: (...args) => clicks.push(args) });
  assert.match(on, />Run in background</);
  assert.doesNotMatch(body({}), /Run in background/);
  assert.doesNotMatch(body({ liveRunningBackgroundableToolIds: new Set(['other']), backgroundRunningTools: () => {} }), /Run in background/);
});
