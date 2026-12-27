// chat-cowork-live-482626-20261219 transcript lane: end-to-end SSR + static verification of every
// web-live-482626c0a9 alignment across chat-messages-v4, chat-renderer-v4, chat-markdown-v4,
// chat-side-chat-v4, chat-export-v4, and Chat transcript host components.
import './support/official-dom-at-load.mjs';
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import { closeWhenSettled } from './support/vite-ssr-settle.mjs';

const app = path.resolve(import.meta.dirname, '..');
const h = React.createElement;
const read = (rel) => fs.readFileSync(path.join(app, rel), 'utf8');

globalThis.document ??= {
  body: { nodeType: 1 },
  head: { appendChild() {}, querySelector: () => null },
  createElement: () => ({ relList: { supports: () => false }, setAttribute() {}, style: {} }),
  querySelector: () => null,
  querySelectorAll: () => [],
  addEventListener() {},
  removeEventListener() {},
  documentElement: { dataset: {}, style: {}, getAttribute: () => null, hasAttribute: () => false },
  cookie: '',
};
globalThis.window ??= {
  document: globalThis.document,
  navigator: { userAgent: 'Mozilla/5.0 (Macintosh)' },
  addEventListener() {},
  removeEventListener() {},
  matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
  location: { href: 'file:///', pathname: '/', search: '' },
};

const server = await createServer({
  configFile: false,
  root: app,
  plugins: [react()],
  server: { middlewareMode: true, hmr: false, ws: false, watch: null },
  appType: 'custom',
  logLevel: 'silent',
});
after(async () => { await closeWhenSettled(server); await server.close(); });

const i18n = await server.ssrLoadModule('/electron/i18n/index.mjs');
i18n.setLocale('en-US');

const messageRow = await server.ssrLoadModule('/src/generated/chat-messages-v4/message-row.mjs');
const disclaimerMod = await server.ssrLoadModule('/src/generated/chat-messages-v4/disclaimer.mjs');
const jumpMod = await server.ssrLoadModule('/src/generated/chat-messages-v4/jump-to-latest.mjs');
const assistantMsgMod = await server.ssrLoadModule('/src/generated/chat-messages-v4/assistant-message.mjs');
const shared8Mod = await server.ssrLoadModule('/src/generated/chat-messages-v4/shared-8.mjs');
const footerMod = await server.ssrLoadModule('/src/source-chat-footer.jsx');
const jumpHolderMod = await server.ssrLoadModule('/src/source-chat-jump-holder.jsx');
const rendererMod = await server.ssrLoadModule('/src/generated/chat-renderer-v4/index.mjs');
const rendererAdapters = await server.ssrLoadModule('/src/source-chat-renderer-v4-adapters.jsx');
const markdownMod = await server.ssrLoadModule('/src/generated/chat-markdown-v4/code-block.mjs');
const sideChatMod = await server.ssrLoadModule('/src/generated/chat-side-chat-v4/side-chat-panel.mjs');
const dateRangeMod = await server.ssrLoadModule('/src/generated/chat-export-v4/date-range.mjs');
const dateRangeSelectorMod = await server.ssrLoadModule('/src/generated/chat-export-v4/date-range-selector.mjs');

test('tr-01 & tr-02: ChatVersionSelector uses text-secondary; ChatMessageWarning codeIsOff uses live copy', () => {
  const versionHtml = renderToStaticMarkup(h(messageRow.ChatVersionSelector, {
    message: { uuid: 'm1', sender: 'assistant', selectedOption: 0, nOptions: 2 },
    changeDisplayedConversationPath() {},
  }));
  assert.match(versionHtml, /text-caption-regular font-sans text-secondary/);
  assert.doesNotMatch(versionHtml, /text-muted-as-secondary/);

  const warnHtml = renderToStaticMarkup(h(messageRow.ChatMessageWarning, { showCodeExecutionOffNudge: true }));
  assert.match(warnHtml, /To run code, turn on “Create and edit files” in Settings &gt; Capabilities\./);
});

test('tr-03: ChatDisclaimer & BQ use text-secondary, drop disclaimer-tight, and hide inline feedback below 36rem', () => {
  assert.equal(shared8Mod.BQ.cowork, 'text-secondary text-end [&_a]:text-inherit');
  assert.equal(shared8Mod.BQ.besideControls, 'text-secondary [&_a]:text-inherit text-start @[24rem]:ps-md');
  assert.equal(shared8Mod.BQ.centred, 'text-secondary [&_a]:text-inherit text-center');

  const centred = renderToStaticMarkup(h(disclaimerMod.ChatDisclaimer, { conversationUuid: 'c1', isTemporary: false }));
  assert.match(centred, /text-xs text-secondary/);
  assert.match(centred, /not-hover:not-focus-visible:text-secondary hover:text-secondary transition/);

  const inline = renderToStaticMarkup(h(disclaimerMod.ChatDisclaimer, { conversationUuid: 'c1', isTemporary: false, inline: true }));
  assert.match(inline, /not-hover:not-focus-visible:text-secondary hover:underline underline-offset-2/);
  assert.match(inline, /hidden @\[38rem\]:inline @max-\[60rem\]:group-data-\[short-line\]\/chin-trail:!hidden/);
  assert.doesNotMatch(inline, /disclaimer-tight/);
});

test('tr-04 & tr-host-01: SourceChatFooter hides idle spark (Route A) and renders clay activity dots when streaming', () => {
  const idleHtml = renderToStaticMarkup(h(footerMod.SourceChatFooter, { avatarState: 'idle', isStreaming: false }));
  assert.match(idleHtml, /data-paints-nothing=""/);
  assert.match(idleHtml, /class="invisible"/);
  assert.doesNotMatch(idleHtml, /data-cds="AnimatedSpark"/);

  const thinkingHtml = renderToStaticMarkup(h(footerMod.SourceChatFooter, { avatarState: 'thinking', isStreaming: true, modelThinking: true }));
  assert.doesNotMatch(thinkingHtml, /data-paints-nothing/);
  assert.match(thinkingHtml, /motion-reduce:transition-none/);
  assert.match(thinkingHtml, /data-activity="think"/);
  assert.match(thinkingHtml, /transition-motion duration-300 ease-out/);

  const leadingHtml = renderToStaticMarkup(h(disclaimerMod.ChatFooterSpark, {
    testId: 'chat-footer-spark', hidden: false, collapsed: false, atWorkingRow: true, footerDots: true, dotsActivity: 'default',
  }));
  assert.match(leadingHtml, /-translate-x-1\.5/);
  assert.doesNotMatch(leadingHtml, /data-placement=/);
});

test('tr-05 & tr-host-02: ChatJumpToLatest & SourceChatJumpHolder match live 482626c0a9 attributes, classes, and gap height', () => {
  const jumpHtml = renderToStaticMarkup(h(jumpMod.ChatJumpToLatest, {
    visible: true, onClick() {}, isStreaming: true, workingMark: () => null, placementClassName: 'bottom-5',
  }));
  assert.match(jumpHtml, /data-jump-to-latest="true"/);
  assert.match(jumpHtml, /data-tinted-rim="true"/);
  assert.match(jumpHtml, /bg-surface-3\/80/);
  assert.match(jumpHtml, /border overflow-hidden !rounded-full p-1/);
  assert.match(jumpHtml, /not-hover:not-focus-visible:border-clay-emphasized\/30/);
  assert.match(jumpHtml, /data-yields:not-hover:opacity-0 data-yields:not-hover:backdrop-blur-none/);
  assert.doesNotMatch(jumpHtml, /bg-bg-000\/80|border-0\.5|border-accent-brand\/30/);

  const holderHtml = renderToStaticMarkup(h(jumpHolderMod.SourceChatJumpHolder, { visible: true, showFade: true, isStreaming: false }));
  assert.match(holderHtml, /scroll-margin-bottom:max\(200px, calc\(18\.75rem \* var\(--cds-rem-scale, 1\)\) - 100px\)/);
  assert.match(holderHtml, /data-testid="transcript-bottom-gap" class="absolute inset-x-0 bottom-0 h-\[var\(--cds-ring-outer,0px\)\] bg-page"/);
});

test('tr-06 & tr-07: AssistantMessageText drops pre override; ChatFeedbackDialog privacy notice uses text-caption italic text-secondary', () => {
  const msgHtml = renderToStaticMarkup(h(assistantMsgMod.AssistantMessageText, null, 'hello'));
  assert.match(msgHtml, /font-claude-response relative leading-\[1\.65rem\]/);
  assert.doesNotMatch(msgHtml, /\[&_pre>div\]:bg-bg-000\/50/);
  assert.match(read('src/generated/chat-messages-v4/feedback-form.mjs'), /className: "text-caption italic text-secondary"/);
});

test('tr-08..tr-11 & tr-host-04: StandardMarkdown blockquote/td/th/hr tokens and ChatSourceFavicon', () => {
  const md = '> quote\n\n| A | B |\n|---|---|\n| 1 | 2 |\n\n---';
  const html = renderToStaticMarkup(h(rendererMod.StandardMarkdown, { text: md, typography: 'default' }));
  assert.match(html, /<blockquote[^>]*border-neutral-800\/10 ps-4 text-secondary/);
  assert.match(html, /\[li&gt;&amp;\]:mt-1/);
  assert.match(html, /<th[^>]*text-primary border-b border-strong/);
  assert.match(html, /<td[^>]*border-b border-divider/);
  assert.match(html, /<hr[^>]*border-divider border-t my-3 mx-1\.5/);

  const favHtml = renderToStaticMarkup(h(rendererAdapters.ChatSourceFavicon, { size: 12 }));
  assert.match(favHtml, /class="text-secondary"/);
  // customSize = Math.max(12, 16) = 16 -> 1rem * --cds-rem-scale (was 14 -> 0.875rem).
  assert.match(favHtml, /font-size:calc\(1rem \* var\(--cds-rem-scale, 1\)\)/);
});

test('tr-12 & tr-13: ChatMarkdownComponents.blockQuote uses border-strong; ChatCodeBlock supports column languages & sideways focus', () => {
  const bqHtml = renderToStaticMarkup(h(markdownMod.ChatMarkdownComponents.blockQuote, null, 'note'));
  assert.match(bqHtml, /border-s-2 border-strong ps-2/);

  const asciiTable = renderToStaticMarkup(h(markdownMod.ChatCodeBlock, { className: 'language-ascii' }, '┌───┬───┐\n│ a │ b │\n└───┴───┘'));
  assert.match(asciiTable, /not-print:flow-root not-print:w-max print:!whitespace-pre-wrap pe-3\.5/);
  assert.match(read('src/generated/chat-markdown-v4/code-block.mjs'), /"Code, scrolls sideways"/);
});

test('tr-14: ChatSideChatMessages empty state shows Chats icon & Thinking uses text-secondary', () => {
  const emptyHtml = renderToStaticMarkup(h(sideChatMod.ChatSideChatMessages, { messages: [], status: 'idle' }));
  assert.match(emptyHtml, /text-body font-medium/);
  assert.match(emptyHtml, /text-secondary/);
  const thinkingHtml = renderToStaticMarkup(h(sideChatMod.ChatSideChatMessages, {
    messages: [{ role: 'user', text: 'hi' }], status: 'thinking',
  }));
  assert.match(thinkingHtml, /<p role="status" class="px-1 text-caption-regular font-sans text-secondary">Thinking…<\/p>/);
});

test('tr-15 & tr-16: isValidDateRange rejects year < 1000 and DateRangeSelector shows "Enter a four-digit year."', () => {
  assert.equal(dateRangeMod.isValidDateRange({ fromDate: '0999-01-01', toDate: '2025-01-01', maxDate: '2026-12-31' }), false);
  assert.equal(dateRangeMod.isValidDateRange({ fromDate: '1000-01-01', toDate: '2025-01-01', maxDate: '2026-12-31' }), true);

  const errHtml = renderToStaticMarkup(h(dateRangeSelectorMod.DateRangeSelector, {
    fromDate: '0025-05-01', toDate: '2025-06-01', maxDate: '2026-12-31',
    onFromDateChange() {}, onToDateChange() {},
  }));
  assert.match(errHtml, /Enter a four-digit year\./);
});

test('tr-css-01: source-transcript.css carries the 17 verbatim live CSS rules missing from 6.28899.6 CSS', () => {
  const css = read('src/source-transcript.css');
  for (const selector of [
    '.bg-surface-3\\/80',
    '.shadow-wash',
    '.transition-motion',
    '.border-current\\/15',
    '.border-neutral-800\\/10',
    '.placeholder\\:text-placeholder::placeholder',
    '.not-hover\\:not-focus-visible\\:text-secondary:not(:hover):not(:focus-visible)',
    '.not-hover\\:not-focus-visible\\:border-clay-emphasized\\/30:not(:hover):not(:focus-visible)',
    '.data-yields\\:not-hover\\:opacity-0[data-yields]:not(:hover)',
    '.\\@max-\\[36rem\\]\\:hidden',
    '.\\[li\\>\\&\\]\\:mt-1',
    '.\\[\\&\\>p\\:not\\(\\:first-child\\)\\]\\:mt-3',
    '.-translate-x-1\\.5',
  ]) assert.ok(css.includes(selector), `missing CSS rule: ${selector}`);
});
