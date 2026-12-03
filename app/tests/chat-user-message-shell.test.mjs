// chat-conversation r4-05 (chat-cowork-1to1-20261124 fix2): a Chat prompt row is cc1aae219's `div.sr > [h3, div.flex-col
// > Ff]` with Ff = cds-core UserMessage (shared-3 Bd) holding [Ff.Attachments, ar (div#xe[data-testid=user-message]),
// Ff.Actions]; collapsible, and the optimistic send's state mapped onto Ff's `state`. SSR through Vite, as the other tests.
import './support/official-dom-at-load.mjs'; // cds-core (wave cc3) / chat-renderer-v4 read `document` / DOMParser at load
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';

const h = React.createElement;
let server, SourceMessage, ChatThinkingSurface;
before(async () => {
  server = await createServer({ configFile: false, root: path.resolve(import.meta.dirname, '..'), plugins: [react()],
    server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom', logLevel: 'error' });
  const i18n = await server.ssrLoadModule('/electron/i18n/index.mjs'); i18n.setLocale('en-US');
  // The HumanTextBlock body (cds-core shared-60) asks shared-25 go for its GrowthBook features; the app installs the answers
  // in frame-sidebar-host.jsx (not loaded here): every feature off, no account.
  (await server.ssrLoadModule('/src/host-session-presets.mjs')).installHostSessionPresets({
    useGrowthBookFeature: () => ({ value: null, on: false, off: true, source: 'unknownFeature', ruleId: '' }), useCurrentAccount: () => null });
  ({ SourceMessage } = await server.ssrLoadModule('/src/source-session.jsx'));
  ({ ChatThinkingSurface } = await server.ssrLoadModule('/src/source-chat-thinking.jsx'));
});
after(async () => { await server?.close(); });

const chat = { onRetry: () => {}, onEdit: () => {}, versions: null, onVersion: () => {} };
const render = (item, surface = true) => renderToStaticMarkup(h(ChatThinkingSurface.Provider, { value: surface },
  h(SourceMessage, { sessionKey: 's', item, turnStart: true, userActions: { rewind: null, fork: null, chat } })));
const text = (t) => ({ type: 'text', text: t });
const image = { type: 'image', url: 'data:image/png;base64,AA==' };

test('a Chat prompt: row > h3 + flex column > UserMessage [attachments, user-message#id, actions]', () => {
  const html = render({ id: 'u1', type: 'userMessage', content: [text('Look'), image] });
  assert.match(html, /^<article class="source-message source-user-message mb-1 mt-\[var\(--msg-gap,1\.5rem\)\] group group\/message-row" data-chat-user-row=""[^>]*><h3 data-find-omitted="" class="sr-only select-none">You said: Look<\/h3><div class="flex flex-col items-end gap-1"><div data-cds="UserMessage" class="group\/message-row flex w-full min-w-0 flex-col gap-xs font-sans ms-auto items-end">/);
  assert.doesNotMatch(html, /source-user-group|UserMessageGroup|source-user-bubble|source-user-attachments/);
  const um = html.indexOf('data-cds="UserMessage"'), att = html.indexOf('data-cds="MessageAttachments"');
  const msg = html.indexOf('data-testid="user-message"'), acts = html.indexOf('data-testid="user-message-actions"');
  assert.ok(um < att && att < msg && msg < acts, 'Ff children in cc1aae219 order: ir, ar, zn');
  assert.match(html, /<div data-cds="MessageAttachments" class="flex w-full flex-wrap justify-end gap-xs empty:hidden" data-find-omitted="">/);
  assert.match(html, /<div id="[^"]+" data-testid="user-message" class="grid grid-cols-1 gap-2 relative \[&amp;_ul\]:!space-y-0 \[&amp;_ol\]:!space-y-0 \[&amp;_ul\]:ps-8 \[&amp;_ol\]:ps-8 \[--msg-block-radius:initial\]">/);
  assert.equal(html.split('data-cds="UserMessage"').length, 2, 'one UserMessage per prompt');
});

test('the optimistic send maps onto Ff state: sending → pending, failed (with text) → failed with Retry in the bubble', () => {
  const pending = render({ id: 'u2', type: 'userMessage', content: [text('Hi')], localDelivery: { status: 'sending', sentAt: Date.now() } });
  assert.match(pending, /data-cds="UserMessage" data-state="pending"/);
  assert.match(pending, /class="cds-user-message-body animate-pulse text-secondary motion-reduce:animate-none"/);
  const failed = render({ id: 'u3', type: 'userMessage', content: [text('Hi')], localDelivery: { status: 'failed', sentAt: Date.now(), onRetry() {}, onDiscard() {} } });
  assert.match(failed, /data-cds="UserMessage" data-state="failed"/);
  assert.match(failed, /<span class="text-danger">Failed to send<\/span>/);
  assert.doesNotMatch(failed, /epitaxy-failed-send/, 'the bubble draws the failure; the host footnote is only for a prompt without text');
});

test('the host long-text collapse stays off inside the UserMessage (Ff collapsible); a Code prompt keeps the host group', () => {
  assert.doesNotMatch(render({ id: 'u4', type: 'userMessage', content: [text('x'.repeat(5000))] }), /suc-show-more/);
  assert.match(render({ id: 'u5', type: 'userMessage', content: [text('Run it')] }, false), /<div class="source-user-group" data-cds="UserMessageGroup"><h2/);
});

// U-ALL-FIX-1126 (transcript lane): r4-05 ar = AD (cds-core HumanTextBlock, shared-60 P) draws the prompt's text as Markdown;
// cc1aae219 `Sr = !Qt && !Zt && … && zn`: a prompt without text keeps its toolbar after Ff (outside the UserMessage), with
// Copy disabled behind 7JQpzXcbtt; new#5 B: pending / failed rows keep the toolbar without Retry / Edit / versions.
test('a Chat prompt body is HumanTextBlock Markdown, not the host SourceUserText', () => {
  const html = render({ id: 'u6', type: 'userMessage', content: [text('- item one\n- item two\n\n**bold**')] });
  const body = html.slice(html.indexOf('data-testid="user-message"'), html.indexOf('data-testid="user-message-actions"'));
  assert.match(body, /<ul[^>]*>\s*<li[^>]*>item one<\/li>/);
  // HumanTextBlock's rule set (shared-11 he with shared-60's extraRules) keeps emphasis literal, as the official prompt does.
  assert.match(body, /<p class="whitespace-pre-wrap break-words" dir="ltr">\*\*bold\*\*<\/p>/);
  assert.doesNotMatch(body, /suc-text/);
});

test('an image-only Chat prompt: toolbar after the UserMessage, Copy disabled with the official reason', () => {
  const html = render({ id: 'u7', type: 'userMessage', content: [image] });
  const umEnd = html.indexOf('data-testid="user-message-actions"');
  assert.ok(umEnd > 0, 'an image-only prompt has a toolbar');
  assert.doesNotMatch(html, /data-testid="user-message"[ >]/, 'no text body (ar is empty)');
  // The toolbar is deferred (Ff.Actions defer): its buttons, the disabled Copy among them, mount on reveal (GUI evidence).
  assert.match(html, /data-testid="user-message-actions"[^>]*data-deferred=""/);
  const um = html.indexOf('data-cds="UserMessage"'), att = html.indexOf('data-cds="MessageAttachments"');
  assert.ok(um < att && att < umEnd);
});

test('pending and failed Chat prompts keep the toolbar without Retry / Edit (new#5 B)', () => {
  for (const localDelivery of [{ status: 'sending', sentAt: Date.now() }, { status: 'failed', sentAt: Date.now(), onRetry() {}, onDiscard() {} }]) {
    const html = render({ id: 'u8', type: 'userMessage', content: [text('Hi')], localDelivery });
    const acts = html.slice(html.indexOf('data-testid="user-message-actions"'));
    assert.ok(html.includes('data-testid="user-message-actions"'), localDelivery.status);
    assert.doesNotMatch(acts.slice(0, 4000), /aria-label="(Retry|Edit)"/, localDelivery.status);
  }
});

// transcript fix2: main.jsx renders pendingSends as <Message item={row} …> with no userActions (as the verifier found in the
// running app); cc1aae219 still hands zn (Timestamp + Copy) to Ff for E.pending / E.sendFailed. Rendered here exactly as
// main.jsx does, without injecting userActions.
test('pending and failed Chat prompts drawn as main.jsx does (no userActions) still get the toolbar', () => {
  for (const localDelivery of [{ status: 'sending', sentAt: Date.now() }, { status: 'failed', sentAt: Date.now(), onRetry() {}, onDiscard() {} }]) {
    const html = renderToStaticMarkup(h(ChatThinkingSurface.Provider, { value: true },
      h(SourceMessage, { sessionKey: 's', item: { id: 'p1', type: 'userMessage', content: [text('Hi')], localDelivery }, isStreaming: false, turnStart: true })));
    const um = html.indexOf('data-cds="UserMessage"'), acts = html.indexOf('data-testid="user-message-actions"');
    assert.ok(um >= 0 && acts > um, `${localDelivery.status}: zn inside Ff`);
    assert.doesNotMatch(html.slice(acts, acts + 4000), /aria-label="(Retry|Edit)"/, localDelivery.status);
  }
  // A Code (non-Chat) optimistic send keeps the host row, with no Chat toolbar.
  const code = renderToStaticMarkup(h(ChatThinkingSurface.Provider, { value: false },
    h(SourceMessage, { sessionKey: 's', item: { id: 'p2', type: 'userMessage', content: [text('Hi')], localDelivery: { status: 'sending', sentAt: Date.now() } }, isStreaming: false, turnStart: true })));
  assert.doesNotMatch(code, /data-testid="user-message-actions"/);
});

// fix4 (failed-toolbar): cc1aae219 `Fe = t.deferActions === !0 && !E.sendFailed && …` — a failed send's toolbar mounts at
// once (no deferred trigger, Copy in the DOM at rest); a pending send and a delivered prompt stay deferred.
test('a failed Chat send mounts its toolbar at once; pending and delivered rows stay deferred (official Fe !E.sendFailed)', () => {
  const draw = (item) => renderToStaticMarkup(h(ChatThinkingSurface.Provider, { value: true },
    h(SourceMessage, { sessionKey: 's', item, isStreaming: false, turnStart: true })));
  const toolbar = (html) => html.slice(html.indexOf('data-testid="user-message-actions"') - 200, html.indexOf('data-testid="user-message-actions"') + 4000);
  for (const content of [[text('Hi')], [image]]) {
    const failed = toolbar(draw({ id: 'f1', type: 'userMessage', content, localDelivery: { status: 'failed', sentAt: Date.now(), onRetry() {}, onDiscard() {} } }));
    assert.doesNotMatch(failed, /data-deferred/, 'failed: not deferred');
    assert.doesNotMatch(failed, /Show message actions/, 'failed: no deferred trigger');
    assert.match(failed, /data-testid="user-message-copy"/, 'failed: Copy mounted at rest');
    assert.doesNotMatch(failed, /aria-label="(Retry|Edit)"/, 'failed: new#5 B, no Retry / Edit in the toolbar');
  }
  const pending = toolbar(draw({ id: 'p3', type: 'userMessage', content: [text('Hi')], localDelivery: { status: 'sending', sentAt: Date.now() } }));
  assert.match(pending, /data-testid="user-message-actions"[^>]*data-deferred=""/, 'pending: deferred');
  const sent = toolbar(render({ id: 'd1', type: 'userMessage', content: [text('Hi')] }));
  assert.match(sent, /data-testid="user-message-actions"[^>]*data-deferred=""/, 'delivered: deferred');
});

// cc1aae219: jn = the prompt's text summary; Mn = jn ? "You said: {prompt}" / "You said" : null, Nn = fM(Mn) (undefined for
// null), so a prompt without text has no sr-only h3 and its toolbar keeps MessageActions' default "Show message actions".
test('an image-only Chat prompt has no "You said" heading and the default toolbar label (official Mn null)', () => {
  const html = render({ id: 'u9', type: 'userMessage', content: [image] });
  assert.doesNotMatch(html, /<h3[^>]*>You said/);
  assert.doesNotMatch(html, /Show message actions for/);
});
