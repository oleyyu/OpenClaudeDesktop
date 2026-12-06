// Cross-surface permission resolution (v0.1 native source-bypass-permission.jsx + main.jsx).
// Navigating from Chat or Cowork into a Code session must resolve forSession(id, cwd, targetSurface)
// against targetSurface rather than the departing surface's stale render mode.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';

const app = path.resolve(import.meta.dirname, '..');
const local = (rel) => fs.readFileSync(path.join(app, rel), 'utf8');
const count = (text, needle) => text.split(needle).length - 1;

let server, Bypass;
before(async () => {
  server = await createServer({
    configFile: false,
    root: app,
    plugins: [react()],
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    appType: 'custom',
    logLevel: 'error',
  });
  Bypass = await server.ssrLoadModule('/src/source-bypass-permission.jsx');
});
after(async () => { await server?.close(); });

test('cross-surface forSession: navigating from Chat or Cowork into a Code session preserves its Bypass mode', () => {
  let hook;
  function Probe({ surface, enabled = true }) {
    hook = Bypass.useBypassPermission({
      permission: 'bypass',
      enabled,
      mode: surface,
      sessionKey: 'chatSession',
      cwd: '/r/a',
      connectionKey: 'c',
      onChange: () => {},
    });
    return null;
  }
  renderToString(React.createElement(Probe, { surface: 'chat' }));
  // While the current render is still in Chat/Cowork, openSession(..., targetSurface='code') queries forSession(id, cwd, 'code').
  assert.equal(hook.permission, 'auto', 'Bypass is not active on the Chat surface itself');
  assert.equal(hook.forSession('codeSession', '/r/a'), 'auto', 'defaults to current render surface when omitted');
  assert.equal(hook.forSession('codeSession', '/r/a', 'code'), 'bypass', 'preserves Bypass when targeting a Code session from Chat');
  assert.equal(hook.forSession('codeSession', '/r/a', 'cowork'), 'auto', 'Cowork target still clamps remembered Bypass to Auto');

  // With the opt-in disabled, even a Code target clamps remembered Bypass to Auto.
  renderToString(React.createElement(Probe, { surface: 'chat', enabled: false }));
  assert.equal(hook.forSession('codeSession', '/r/a', 'code'), 'auto', 'opt-in off clamps Bypass even for Code target');

  const main = local('src/main.jsx');
  assert.equal(count(main, 'bypassMode.forSession(id, known?.cwd || cwd, targetSurface)'), 2, 'openSession and ensureResumed pass targetSurface');
  assert.equal(count(main, 'bypassMode.forSession(target.id, target.cwd, targetSurface)'), 1, 'fork passes targetSurface');
});
