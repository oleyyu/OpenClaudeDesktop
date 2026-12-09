import './support/official-dom-at-load.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { dataUrlToBlob, fetchLocalMedia } from '../src/local-media-url.mjs';

const PNG_BYTES = Buffer.from([
  137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0, 0, 0, 31, 21, 196,
  137, 0, 0, 0, 13, 73, 68, 65, 84, 120, 156, 99, 248, 207, 192, 240, 31, 0, 5, 0, 1, 255, 137, 153, 61, 29, 0, 0, 0,
  0, 73, 69, 78, 68, 174, 66, 96, 130,
]);
const PNG_DATA_URL = `data:image/png;base64,${PNG_BYTES.toString('base64')}`;

test('dataUrlToBlob and fetchLocalMedia decode claude-media://v/… via media:data-url IPC', async () => {
  const blob = dataUrlToBlob(PNG_DATA_URL);
  assert.ok(blob instanceof Blob);
  assert.equal(blob.type, 'image/png');
  assert.deepEqual(Buffer.from(await blob.arrayBuffer()), PNG_BYTES);
  assert.equal(dataUrlToBlob('not-a-data-url'), null);

  const calls = [];
  const res = await fetchLocalMedia('claude-media://v/abc123?v=1', {
    call: async (action, payload) => {
      calls.push([action, payload]);
      return { dataUrl: PNG_DATA_URL, name: 'shot.png', mime: 'image/png' };
    },
  });
  assert.deepEqual(calls, [['media:data-url', { url: 'claude-media://v/abc123?v=1' }]]);
  assert.equal(res.ok, true);
  assert.equal(res.status, 200);
  const loaded = await res.blob();
  assert.equal(loaded.type, 'image/png');
  assert.deepEqual(Buffer.from(await loaded.arrayBuffer()), PNG_BYTES);

  const missing = await fetchLocalMedia('claude-media://v/missing?v=1', { call: async () => null });
  assert.equal(missing.ok, false);
  assert.equal(missing.status, 404);

  assert.equal(await fetchLocalMedia('/api/frame/123'), null, 'non-local URLs are left to the caller');
});

test('source-code-transcript-adapters fetchAsDocumentAccount reads claude-media:// via media:data-url and still refuses claude.ai API paths', async (t) => {
  const app = path.resolve(import.meta.dirname, '..');
  const { createServer } = await import('vite');
  const react = (await import('@vitejs/plugin-react')).default;
  const server = await createServer({
    configFile: false,
    root: app,
    plugins: [react()],
    server: { middlewareMode: true, hmr: false, watch: null },
    appType: 'custom',
    logLevel: 'error',
  });
  t.after(() => server.close());

  const prevDesktop = globalThis.desktop;
  const calls = [];
  globalThis.desktop = {
    call: async (action, payload) => {
      calls.push([action, payload]);
      return { dataUrl: PNG_DATA_URL, name: 'pasted.png', mime: 'image/png' };
    },
  };
  t.after(() => { globalThis.desktop = prevDesktop; });

  const adapters = await server.ssrLoadModule('/src/source-code-transcript-adapters.jsx');
  const mediaRes = await adapters.fetchAsDocumentAccount('claude-media://v/tok1?v=42');
  assert.equal(mediaRes.ok, true);
  assert.deepEqual(calls, [['media:data-url', { url: 'claude-media://v/tok1?v=42' }]]);
  const mediaBlob = await mediaRes.blob();
  assert.equal(mediaBlob.type, 'image/png');
  assert.deepEqual(Buffer.from(await mediaBlob.arrayBuffer()), PNG_BYTES);

  await assert.rejects(
    () => adapters.fetchAsDocumentAccount('/api/frame/doc-1?org=org-1'),
    (error) => error?.name === 'Unavailable' && /claude\.ai API/.test(error.message),
  );
});

test('preview-element-transcript (3.6556.2 and v4) resolves claude-media:// via media:data-url instead of raw fetch', async () => {
  const fs = await import('node:fs');
  const app = path.resolve(import.meta.dirname, '..');
  for (const rel of [
    'src/generated/code-editor/preview-element-transcript.mjs',
    'src/generated/code-editor-v4/preview-element-transcript.mjs',
  ]) {
    const code = fs.readFileSync(path.join(app, rel), 'utf8');
    assert.match(code, /media:data-url/, `${rel} must read claude-media:// via media:data-url`);
    assert.match(code, /startsWith\(["']claude-media:\/\/["']\)/, `${rel} must intercept claude-media:// before fetch()`);
  }
});

test('SourceToolImages keeps exact SSR markup and attaches context menu handling', async (t) => {
  const app = path.resolve(import.meta.dirname, '..');
  const { createServer } = await import('vite');
  const react = (await import('@vitejs/plugin-react')).default;
  const server = await createServer({
    configFile: false,
    root: app,
    plugins: [react()],
    server: { middlewareMode: true, hmr: false, watch: null },
    appType: 'custom',
    logLevel: 'error',
  });
  t.after(() => server.close());

  const { SourceToolImages } = await server.ssrLoadModule('/src/source-tool-images.jsx');
  const html = renderToStaticMarkup(React.createElement(SourceToolImages, {
    images: ['claude-media://v/tok1?v=1'],
    itemId: 'shot',
  }));
  assert.ok(
    html.endsWith('<div class="stimg" data-tool-images-for="shot"><button type="button" class="stimg-button" aria-label="View screenshot"><img src="claude-media://v/tok1?v=1" alt="" class="stimg-img" draggable="false"/></button></div>'),
    html,
  );
});
