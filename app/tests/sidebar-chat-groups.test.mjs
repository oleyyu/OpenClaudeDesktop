import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';

// bugcheck-20261206 #44: Chat and Cowork lists always group by date, so custom groups are Code's only. Creating one from a
// Chat/Cowork row stored it out of sight and switched Code's shared groupBy to custom; those entries are now Code-only.
let server, SourceSidebar;
before(async () => {
  server = await createServer({ configFile: false, root: path.resolve(import.meta.dirname, '..'), plugins: [react()],
    server: { middlewareMode: true, hmr: false, ws: false, watch: null }, appType: 'custom', logLevel: 'error' });
  ({ SourceSidebar } = await server.ssrLoadModule('/src/source-sidebar.jsx'));
});
after(async () => { await server?.close(); });

const now = Math.floor(Date.now() / 1000);
const thread = (id) => ({ id, name: 'Session ' + id, cwd: '/fixture/work', createdAt: now, updatedAt: now });
const render = (mode) => renderToStaticMarkup(React.createElement(SourceSidebar, { mode, sessions: [thread('s1'), thread('s2')],
  knownFolders: ['/fixture/work'], customGroups: [{ id: 'g1', name: 'Repro group' }], onCreateGroup: async () => {},
  onSessionAction: async () => {}, onGroupAction: async () => {}, sidebarPreferences: { groupBy: 'custom', status: 'active' },
  sessionMetadata: { s1: { surface: mode, customGroupId: 'g1' }, s2: { surface: mode } } }));

test('Code shows custom groups and its New group button', () => {
  const html = render('code');
  assert.match(html, /Repro group/);
  assert.match(html, /source-create-group/);
});

for (const mode of ['chat', 'cowork']) test(`${mode} list has no custom-group entries`, () => {
  const html = render(mode);
  assert.doesNotMatch(html, /Repro group/);
  assert.doesNotMatch(html, /source-create-group/);
});
