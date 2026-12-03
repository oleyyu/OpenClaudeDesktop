// Regression tests for Wave A code-transcript 6.28899.6 ports (code-01/03/06/07/08/09/10/13/15/16/17/33/34/35).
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
const read = (rel) => fs.readFileSync(path.join(app, rel), 'utf8');

let server, FileTool, TurnEdits, R3b, Feed, WorkingLineMod, TurnStatusMod, SummaryCard, I18nCt, I18nSess;
before(async () => {
  server = await createServer({
    configFile: false,
    root: app,
    plugins: [react()],
    server: { middlewareMode: true, hmr: false, watch: null },
    appType: 'custom',
    logLevel: 'error',
  });
  FileTool = await server.ssrLoadModule('/src/file-tool-model.mjs');
  TurnEdits = await server.ssrLoadModule('/src/turn-edits-model.mjs');
  R3b = await server.ssrLoadModule('/src/source-r3b-transcript.jsx');
  Feed = await server.ssrLoadModule('/src/source-code-feed.jsx');
  WorkingLineMod = await server.ssrLoadModule('/src/source-working-line.jsx');
  TurnStatusMod = await server.ssrLoadModule('/src/generated/working-line/turn-status.mjs');
  SummaryCard = await server.ssrLoadModule('/src/generated/r3b-transcript/summary-card.mjs');
  I18nCt = (await import('../electron/i18n/zh-CN/code-transcript.mjs')).default;
  I18nSess = (await import('../electron/i18n/zh-CN/session.mjs')).default;
});
after(async () => { await server?.close(); });

test('code-10: changePreview / turnEdits count hunk +/- lines even when hunk header count mismatches body', () => {
  const diff = '--- a/style.css\n+++ b/style.css\n@@ -1 +1,4 @@\n-body { background: #fff; }\n+:root { --bg: #fff; }\n+@media (prefers-color-scheme: dark) { :root { --bg: #111; } }\n+body { background: var(--bg); }\n';
  const preview = FileTool.changePreview({ kind: { type: 'update' }, path: '/w/style.css', diff });
  assert.equal(preview.fallback, true);
  assert.equal(preview.added, 3);
  assert.equal(preview.removed, 1);
  const map = TurnEdits.turnEdits([{
    id: 's-e', turnId: 's-turn', type: 'fileChange', status: 'completed',
    changes: [{ path: '/w/style.css', kind: { type: 'update' }, diff }],
  }]);
  const summary = map.get('s-turn');
  assert.equal(summary.additions, 3);
  assert.equal(summary.deletions, 1);
  assert.equal(summary.files[0].additions, 3);
  assert.equal(summary.files[0].deletions, 1);
});

test('code-35: TranscriptUnavailable supports folderMissing and ageLimitedByOrg (cf74bc599#dM)', () => {
  const normal = renderToStaticMarkup(React.createElement(R3b.SourceTranscriptUnavailable, { sessionId: 's1', title: 'Demo' }));
  assert.match(normal, /Session not found on disk/);
  assert.match(normal, /Send a message to start fresh in this directory\./);

  const missing = renderToStaticMarkup(React.createElement(R3b.SourceTranscriptUnavailable, { sessionId: 's1', title: 'Demo', folderMissing: true }));
  assert.match(missing, /Session not found on disk/);
  assert.doesNotMatch(missing, /Send a message to start fresh in this directory\./);

  const expiredMissing = renderToStaticMarkup(React.createElement(R3b.SourceTranscriptUnavailable, {
    sessionId: 's1', title: 'Demo', ageLimitedByOrg: true, folderMissing: true,
  }));
  assert.match(expiredMissing, /Earlier messages may have expired/);
  assert.match(expiredMissing, /You can archive or delete the session\./);
  assert.doesNotMatch(expiredMissing, /Send a message to start fresh/);
});

test('code-06: TurnStatus and summary-card DisclosureCaret render CaretDownSmall + -rotate-90 + group/status-line + data-cds-row-subject', () => {
  const closedStatus = renderToStaticMarkup(React.createElement(TurnStatusMod.TurnStatus, {
    state: 'done', label: 'Read', meta: 'style.css', open: false, onOpenChange() {},
  },
    React.createElement(TurnStatusMod.TurnStatusStep, { key: 'a', state: 'done', label: 'Read', meta: 'style.css' }),
    React.createElement(TurnStatusMod.TurnStatusStep, { key: 'b', state: 'done', label: 'Edit', meta: 'style.css' }),
  ));
  assert.match(closedStatus, /group\/status-line/);
  assert.match(closedStatus, /data-cds-row-subject=""/);
  assert.match(closedStatus, /-rotate-90 page-rtl:rotate-90/);
  assert.doesNotMatch(closedStatus, /CaretRightFilled/);

  const stepHtml = renderToStaticMarkup(React.createElement(TurnStatusMod.TurnStatusStep, {
    state: 'done', label: 'Read', meta: 'style.css', open: true, onOpenChange() {},
  }, React.createElement('div', null, 'body')));
  assert.match(stepHtml, /data-cds-row-subject=""/);
  assert.match(stepHtml, /data-open=""/);

  const openCaret = renderToStaticMarkup(React.createElement(SummaryCard.DisclosureCaret, { expanded: true }));
  assert.match(openCaret, /data-open=""/);
  assert.doesNotMatch(openCaret, /-rotate-90/);
  const closedCaret = renderToStaticMarkup(React.createElement(SummaryCard.DisclosureCaret, { expanded: false }));
  assert.match(closedCaret, /-rotate-90 page-rtl:rotate-90/);
});

test('code-08: group-status Z1e / BOe drop classic Needs approval / text-warning / data-tone=danger and add RTL plaintext bdi', () => {
  const gs = read('src/generated/transcript-rows/group-status.mjs');
  assert.doesNotMatch(gs, /defaultMessage:\s*"Needs approval"/);
  assert.doesNotMatch(gs, /data-tone/);
  assert.match(gs, /\[&:where\(:root\[dir=rtl\]_\*\)\]:\[unicode-bidi:plaintext\]/);
});

test('code-09: turn-edits-card drops lazy:!0 on Undo, Open artifact and file path tooltips', () => {
  const card = read('src/generated/r3b-transcript/turn-edits-card.mjs');
  assert.doesNotMatch(card, /\blazy:\s*!0/);
});

test('code-13: code-transcript More actions menus carry busyLabel Working… / Stopping…', () => {
  const ct = read('src/generated/code-transcript/code-transcript.mjs');
  assert.match(ct, /busyLabel:\s*i\.formatMessage\(\{\s*defaultMessage:\s*"Working\\u2026",\s*id:\s*"hsvAwBKpgC"/);
  assert.match(ct, /busyLabel:\s*i\.formatMessage\(\{\s*defaultMessage:\s*"Stopping\\u2026",\s*id:\s*"NACfNicI6z"/);
});

test('code-01 & code-03: compact: density variants removed, EpitaxyTransportContext provided, data-transcript-rest-row emitted', () => {
  const c80 = read('src/generated/code-transcript/c80ec48f8-D2IVcRNS.mjs');
  const c97 = read('src/generated/code-transcript/c97f58e7c-DyJy2DJt.mjs');
  const c4a = read('src/generated/code-transcript/c4a9ee384-RLCjceOL.mjs');
  const host = read('src/source-code-transcript.jsx');
  assert.doesNotMatch(c80, /compact:/);
  assert.doesNotMatch(c97, /compact:/);
  assert.match(c4a, /"data-transcript-rest-row":\s*p \? "" : void 0/);
  assert.match(host, /<EpitaxyTransportContext\.Provider value=\{NO_TRANSPORT\}>/);
});

test('code-15, code-16 & code-34: feedEmptyTitle, StartingMcpAnnouncer, --epitaxy-sticky-prompt-end, and zh-CN coverage', () => {
  const intl = { formatMessage: ({ defaultMessage }, vals = {}) => defaultMessage.replace(/\{(\w+)\}/g, (_, k) => String(vals[k] ?? '')) };
  assert.equal(Feed.feedEmptyTitle(intl, {}), 'No messages yet');
  assert.equal(Feed.feedEmptyTitle(intl, { sendsHeldWhy: 'aged' }), 'Nothing sent yet');
  assert.equal(Feed.feedEmptyTitle(intl, { earlierNotLoaded: true }), 'Earlier messages aren’t loaded yet');

  const mcpHtml = renderToStaticMarkup(React.createElement(Feed.StartingMcpAnnouncer, {
    sessionId: 's1', heldWaitingFor: 'mcp_servers', hostName: 'devbox', intl,
  }));
  assert.match(mcpHtml, /data-testid="starting-mcp-announcer"/);
  assert.match(mcpHtml, /Setting up your MCP servers on devbox…/);
  assert.equal(renderToStaticMarkup(React.createElement(Feed.StartingMcpAnnouncer, { sessionId: 's1', heldWaitingFor: null, intl })), '');

  assert.match(read('src/source-transcript.css'), /--epitaxy-sticky-prompt-end:\s*0px;/);

  for (const key of [
    'Nothing sent yet',
    'Earlier messages aren’t loaded yet',
    'Setting up your MCP servers on the host…',
    'Setting up your MCP servers on {host}…',
    'Scroll to the end of the message to enable Send.',
    'This held message can’t be edited — send it as-is or cancel it.',
    'This session is archived, so held messages won’t send. Unarchive it to send them.',
    'You hit your usage limit. Held messages will send when it resets.',
    'You hit your usage limit. Send anyway sends held messages now.',
    '{count, plural, one {# held message will send automatically} other {# held messages will send automatically}}',
  ]) assert.ok(typeof I18nCt[key] === 'string' && I18nCt[key].length > 0, `missing zh-CN code-transcript key: ${key}`);
  assert.ok(typeof I18nSess['This session’s history may have been removed under your organization’s retention policy. You can archive or delete the session.'] === 'string');
});

test('code-07: SourceWorkingLine renders TurnStatus row mode standalone without TurnStatusRowsProvider', () => {
  const html = renderToStaticMarkup(React.createElement(WorkingLineMod.SourceWorkingLine, {
    line: { isActuallyWorking: true, isStopping: false, waiting: 'model', isCompacting: false, apiRetry: null, elapsedSeconds: 0, turnStartTime: null, tokens: 0, thinking: null },
  }));
  assert.match(html, /data-testid="code-working-line"/);
  assert.match(html, /data-cds="TurnStatus"/);
});
