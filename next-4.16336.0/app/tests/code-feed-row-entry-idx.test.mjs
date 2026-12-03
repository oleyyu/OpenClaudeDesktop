// claude-6.28899.6-1to1 lane code fix2 (code-33): the Code feed puts each lP row under the entry lP's `rowEntryIdx`
// names (d7 → Aat), not the row's own builtEntryIdx. lP keeps a previous row object when kind / id / entry match (ZN → XN
// "user" ignores builtEntryIdx), so after a local send drawn as entry 0 the session's echoed first message is put before
// it and the kept row still says builtEntryIdx 0; grouped by that, both rows fell under entry 0 and the list warned
// "two children with the same key `local-send:…`".
import './support/official-dom-at-load.mjs';
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';

const app = path.resolve(import.meta.dirname, '..');
let server, Feed, Generated;
before(async () => {
  server = await createServer({ configFile: false, root: app, plugins: [react()],
    server: { middlewareMode: true, hmr: false, ws: false, watch: null }, appType: 'custom', logLevel: 'error' });
  Feed = await server.ssrLoadModule('/src/source-code-feed.jsx');
  Generated = await server.ssrLoadModule('/src/generated/code-transcript/code-transcript.mjs');
});
after(() => server?.close());

const user = (id, text) => ({ id, author: 'user', sourceUuid: id, turnId: null,
  rows: [{ id, type: 'userMessage', content: [{ type: 'text', text }] }], items: [{ kind: 'text', text }] });

test('code-33: an entry kept from the previous build is grouped by rowEntryIdx, not its stale builtEntryIdx', () => {
  const opts = { isResponding: true, hideLoader: true, rendererWholeTurns: false };
  const send = user('local-send:1:1', 'hello there');
  const first = Generated.buildFeedRows([send], opts, null);
  const echo = user('fe073d9b-8ae9-8659-86c3-fdca9e805ace', 'hello there');
  const second = Generated.buildFeedRows([echo, send], opts, first);
  const idxOf = (id) => second.rowEntryIdx[second.rows.findIndex((row) => row.id === id)];
  assert.equal(idxOf(echo.id), 0);
  assert.equal(idxOf(send.id), 1);
  // The precondition: lP's kept row still names entry 0 (the reason the host must read rowEntryIdx).
  assert.equal(second.rows.find((row) => row.id === send.id).builtEntryIdx, 0);
  const hostRows = [
    { id: echo.id, kind: 'user', article: true, entryIndex: 0, itemIds: [echo.id], render: () => 'echo', renderPart: () => 'part' },
    { id: send.id, kind: 'user', article: true, entryIndex: 1, itemIds: [send.id], render: () => 'send', renderPart: () => 'part' },
  ];
  const ids = Feed.feedEntryRows(hostRows, second).map((row) => row.id);
  assert.deepEqual(ids, [echo.id, send.id]);
  assert.equal(new Set(ids).size, ids.length);
});
