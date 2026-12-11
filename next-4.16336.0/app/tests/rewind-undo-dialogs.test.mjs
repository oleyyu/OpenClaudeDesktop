// The 18.57950.2 rewind surfaces in the renderer: the model's official copy and outcomes (src/rewind-flow-model.mjs),
// and SSR of the confirm (Code only, Rewind and send this edit?, This can’t be undone., the file list and the refusal
// notes) and of the 'Rewound here' marker with Undo rewind (src/source-session-actions.jsx). Node-only (SSR via Vite).
import './support/dom-parser-at-load.mjs';
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
import { createRequire } from 'node:module';
import { rewindCodeOffReason, rewindConfirmOutcome, rewindHoldMap, rewindRestoreItems, rewindRestoreNoteText, rewindResendDescription,
  rewindSideChatNotice, rewindUndoDescription, rewindUndoError } from '../src/rewind-flow-model.mjs';
import zh from '../electron/i18n/zh-CN/index.mjs';

createRequire(path.resolve(import.meta.dirname, '..', 'package.json'))('react-dom').createPortal = (children) => children;
globalThis.document ??= { cookie: '', body: { nodeType: 1, style: {} }, documentElement: { dataset: {}, style: {}, getAttribute: () => null, hasAttribute: () => false }, createElement: () => ({}) };
let server, Actions;
before(async () => {
  server = await createServer({ configFile: false, root: path.resolve(import.meta.dirname, '..'), plugins: [react()],
    server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom', logLevel: 'error' });
  Actions = await server.ssrLoadModule('/src/source-session-actions.jsx');
});
after(async () => { await server?.close(); });
const render = (element) => renderToStaticMarkup(element);
const el = React.createElement;
const noop = () => {};
test('model: Restore items — Code only only where offered and never on a resend', () => {
  assert.deepEqual(rewindRestoreItems().map((item) => item.value), ['both', 'conversation']);
  assert.deepEqual(rewindRestoreItems({ codeOnly: true }).map((item) => item.value), ['both', 'conversation', 'code']);
  assert.deepEqual(rewindRestoreItems({ codeOnly: true, resend: true }).map((item) => item.value), ['both', 'conversation']);
});

test('model: the copy (official 18.57950.2 wording) has zh-CN for every string', () => {
  const texts = [rewindUndoDescription(), rewindUndoError('sent'), rewindUndoError('gone'), rewindUndoError('x'), rewindCodeOffReason('sideChat'),
    rewindRestoreNoteText('newFiles'), rewindResendDescription(false), 'Rewound here', 'Undo rewind', 'Rewind and send this edit?', 'Rewind and send', 'Code restored',
    'Restored the code, but couldn’t rewind the conversation. Try rewinding again.',
    'These files are replaced or deleted. Later changes to them are lost, including yours. Commits stay in place.'];
  for (const text of texts) {
    assert.equal(typeof zh[text], 'string', `zh-CN: ${text}`);
  }
  assert.equal(rewindRestoreNoteText('failed', { tried: 'code' }), 'Couldn’t restore the code from this point. Try again.');
  assert.equal(rewindRestoreNoteText('failed'), 'Couldn’t restore the code from this point. You can try again, or choose “Conversation only”.');
  for (const text of [rewindRestoreNoteText('failed', { tried: 'code' }), rewindRestoreNoteText('failed'), rewindSideChatNotice('Docs'), rewindSideChatNotice(null)]) {
    const key = Object.keys(zh).find((one) => one === text || one.replace('{title}', 'Docs') === text);
    assert.ok(key, `zh-CN: ${text}`);
  }
  assert.equal(rewindSideChatNotice('Docs'), 'The side chat “Docs” was working in this folder, so nothing was rewound. You can stop it or wait for it to finish, then try again.');
  assert.equal(rewindResendDescription(true), 'Your edit replaces the original message and takes everything after it out of the conversation. This can’t be undone.');
});

test('model: main’s answers become the confirm’s next step', () => {
  assert.deepEqual(rewindConfirmOutcome({ status: 'refused', reason: 'newFiles', files: ['/n', '/a'] }, 'both'), { step: 'stay', restoreNote: 'newFiles', files: ['/n', '/a'] });
  assert.deepEqual(rewindConfirmOutcome({ status: 'failed', tried: 'code' }, 'code'), { step: 'stay', restoreNote: 'failed', tried: 'code' });
  assert.equal(rewindConfirmOutcome({ status: 'refused', reason: 'sideChatWorking', title: 'Docs' }, 'both').sideChatNotice, rewindSideChatNotice('Docs'));
  assert.deepEqual(rewindConfirmOutcome({ status: 'partial', reason: 'conversationFailed' }, 'both'),
    { step: 'close', toast: 'Restored the code, but couldn’t rewind the conversation. Try rewinding again.', variant: 'warning', reload: false });
  assert.deepEqual(rewindConfirmOutcome({ status: 'done' }, 'code'), { step: 'close', toast: 'Code restored', variant: 'neutral', reload: false });
  assert.deepEqual(rewindConfirmOutcome({ status: 'done' }, 'both'), { step: 'close', toast: null, variant: 'neutral', reload: true });
  assert.deepEqual(rewindHoldMap([{ threadId: 's1', beforeTurnId: 't2', at: 1 }, null, { threadId: 3 }]), { s1: { threadId: 's1', beforeTurnId: 't2', at: 1 } });
});

test('confirm: Code only, the file list and the new file note on a core that restores files alone', () => {
  const files = ['/repo/src/a.js', '/repo/src/new.js'];
  const html = render(el(Actions.RewindConfirmDialog, { targetText: 'Fix it', preview: { filesChanged: files }, files,
    restoreItems: rewindRestoreItems({ codeOnly: true }), onConfirm: async () => {}, onClose: noop }));
  assert.match(html, /<h2[^>]*>Rewind to this message\?<\/h2>/);
  assert.match(html, /2 files<\/span>/);
  assert.doesNotMatch(html, /rewind-confirm-diff/, 'no line counts without them');
  assert.match(html, /<ul class="rewind-confirm-paths"><li title="\/repo\/src\/a\.js">\/repo\/src\/a\.js<\/li><li title="\/repo\/src\/new\.js">/);
  assert.match(html, /These files are replaced or deleted\. Later changes to them are lost, including yours\. Commits stay in place\./);
  assert.doesNotMatch(html, /This can’t be undone\./);
  assert.match(html, />Rewind<\/span><\/button>/);
});

test('confirm: refusal and failure notes replace the count as an alert; This can’t be undone. when it can’t be held', () => {
  const files = ['/repo/new.js', '/repo/a.js'];
  const newer = render(el(Actions.RewindConfirmDialog, { targetText: 'x', preview: { filesChanged: files }, files, restoreNote: 'newFiles', onConfirm: async () => {}, onClose: noop }));
  assert.match(newer, /<span role="alert" class="rewind-confirm-alert">Other files changed, so nothing was rewound\. They’re first in the list\.<\/span>/);
  const failed = render(el(Actions.RewindConfirmDialog, { targetText: 'x', preview: { filesChanged: files }, files, restoreNote: 'failed', tried: 'both', onConfirm: async () => {}, onClose: noop }));
  assert.match(failed, /data-variant="danger">Couldn’t restore the code from this point\. You can try again, or choose “Conversation only”\.<\/span>/);
  const noUndo = render(el(Actions.RewindConfirmDialog, { targetText: 'x', preview: 'none', noUndo: true, onConfirm: async () => {}, onClose: noop }));
  assert.match(noUndo, /<p class="rewind-confirm-no-undo">This can’t be undone\.<\/p>/);
  assert.doesNotMatch(noUndo, /combobox/);
});

test('confirm: a side chat holds the select at Conversation only with the official reason', () => {
  const html = render(el(Actions.RewindConfirmDialog, { targetText: 'x', preview: { filesChanged: ['/a'], insertions: 1, deletions: 0 }, codeOff: 'sideChat', onConfirm: async () => {}, onClose: noop }));
  assert.match(html, /role="combobox" aria-label="Restore"[^>]*data-value="conversation"/);
  assert.match(html, /This chat can’t restore code because it shares its folder with the session it came from\. Ask Claude to undo its edits\./);
});

test('confirm: an edit’s resend — Rewind and send this edit?, no quote, no Code only, md, the resend description', () => {
  const html = render(el(Actions.RewindConfirmDialog, { targetText: 'edited text', resend: true, noUndo: true, preview: { filesChanged: ['/a'], insertions: 2, deletions: 1 },
    restoreItems: rewindRestoreItems({ codeOnly: true, resend: true }), onConfirm: async () => {}, onClose: noop }));
  assert.match(html, /<h2[^>]*>Rewind and send this edit\?<\/h2>/);
  assert.match(html, /Your edit replaces the original message and takes everything after it out of the conversation\. This can’t be undone\./);
  assert.doesNotMatch(html, /rewind-confirm-quote/);
  assert.match(html, />Rewind and send<\/span><\/button>/);
  assert.match(html, /1 file · <span class="tabular-nums rewind-confirm-diff"/);
});

test('marker: Rewound here · time with the Undo rewind link and its tooltip; disabled with the busy reason', () => {
  const html = render(el(Actions.RewindMarker, { at: Date.UTC(2026, 11, 10, 9, 5), onUndo: noop }));
  assert.match(html, /data-testid="rewind-marker"/);
  assert.match(html, /data-find-omitted=""/);
  assert.match(html, /Rewound here ·\u00a0/);
  assert.match(html, /Undo rewind/);
  assert.match(html, /aria-description="Brings back the messages this rewind took out of the conversation\. Your files stay as they are\. Undo works until you send your next message\."/);
  const busy = render(el(Actions.RewindMarker, { at: null, busyReason: 'Rewind is unavailable while Codex is working', onUndo: noop }));
  assert.doesNotMatch(busy, /aria-description=/);
  assert.match(busy, /disabled/);
});
