// Regression test for the queued/steered message receipt UI bug:
// 3.6556.2 c96d752d0 DI read Cr = Vo("panels") from view-tabs/shared-52 (Qm=[]), always false,
// activating the obsolete pre-panels branch (Tr = wr && !Cr) that rendered a faint lonely Check icon
// ($Te, "Unread") before [data-cds-reveal-on-hover] and forced revealedByHost / data-always-visible.
// Official live Claude Desktop (482626c0a9 c071f8783-BWqYDKSe.js#yp/#Iu/#fp and 2026-12-20 3701f3df63
// code-pack-17166-p2bTCEQo.js#kq/#RM/#Sq) always uses the panels receipt layout: no resting Check icon
// for unread queued/steered messages, restReceipt placed after [data-cds-reveal-on-hover], and
// text-caption text-secondary ps-sm receipt typography.
import './support/official-dom-at-load.mjs';
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';

const app = path.resolve(import.meta.dirname, '..');
const read = (file) => fs.readFileSync(path.join(app, file), 'utf8');

{
  const internals = React.__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE;
  let dispatcher;
  renderToStaticMarkup(React.createElement(function Capture() { dispatcher = internals.H; return null; }));
  const useStore = dispatcher.useSyncExternalStore;
  dispatcher.useSyncExternalStore = (subscribe, getSnapshot, getServerSnapshot) => useStore(subscribe, getSnapshot, getServerSnapshot ?? getSnapshot);
}

let server, C;
before(async () => {
  server = await createServer({
    configFile: false,
    root: app,
    appType: 'custom',
    logLevel: 'error',
    plugins: [react()],
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
  });
  const i18n = await server.ssrLoadModule('/electron/i18n/index.mjs');
  i18n.setLocale?.('en-US');
  C = await server.ssrLoadModule('/src/source-code-transcript.jsx');
});
after(async () => { await server?.close(); });

function render(props) {
  return renderToStaticMarkup(React.createElement(C.SourceCodeTranscript, {
    sessionId: 'q-fix-session',
    host: { cwd: '/repo', transcriptView: 'normal', pendingApprovalItemIds: new Set(), openFilePath() {}, openDiff() {} },
    items: [
      { id: 'u1', type: 'userMessage', turnId: 't1', content: [{ type: 'text', text: 'first' }] },
      { id: 'm1', type: 'agentMessage', turnId: 't1', text: '正在实现 Runner 运行时。' },
    ],
    responding: true,
    activeTurnId: 't1',
    ...props,
  }));
}

test('queued and steered user rows do not render the obsolete faint resting Check icon or force alwaysVisible', () => {
  const queuedHtml = render({
    asides: [{
      messageUuid: 'q-msg-1',
      question: '这个修完你就继续做Workflow防止卡死功能哈',
      status: 'pending',
      at: Date.UTC(2026, 11, 20, 11, 45),
    }],
  });
  assert.match(queuedHtml, /这个修完你就继续做Workflow防止卡死功能哈/);
  assert.match(queuedHtml, /data-local-user-row="waiting"/);
  assert.match(queuedHtml, /Queued\. Claude will read this after the current turn\./);
  assert.doesNotMatch(queuedHtml, /data-testid="epitaxy-receipt-at-rest"/);
  assert.doesNotMatch(queuedHtml, /aria-label="Unread"/);
  assert.doesNotMatch(queuedHtml, /data-always-visible=""/);

  const steerHtml = render({
    steers: [{
      id: 'st-msg-1',
      input: [{ type: 'text', text: 'STEER_WAITING_MSG' }],
    }],
  });
  assert.match(steerHtml, /STEER_WAITING_MSG/);
  assert.match(steerHtml, /data-local-user-row="waiting"/);
  assert.doesNotMatch(steerHtml, /data-testid="epitaxy-receipt-at-rest"/);
  assert.doesNotMatch(steerHtml, /aria-label="Unread"/);
  assert.doesNotMatch(steerHtml, /data-always-visible=""/);
});

test('code-transcript.mjs carries the live 482626c0a9 / 3701f3df63 receipt ports', () => {
  const gen = read('src/generated/code-transcript/code-transcript.mjs');
  assert.match(gen, /Cr = !0,/);
  assert.match(gen, /"text-caption text-secondary flex min-h-control items-center self-center ps-sm"/);
  assert.match(gen, /var ZTe =\s+"flex min-h-control items-center self-center text-caption text-secondary";/);
  assert.match(gen, /"data-testid": "epitaxy-row-words-end",\s+className:\s+"flex min-h-control items-center self-center pe-0\.5 text-caption text-secondary before:content-\['\\u00B7'\]"/);
  const manifest = JSON.parse(read('src/generated/code-transcript/manifest.json'));
  const portRewrites = (manifest.rewrites ?? []).filter((r) => String(r.why ?? '').includes('code-queued-receipt'));
  assert.equal(portRewrites.length, 5);
});
