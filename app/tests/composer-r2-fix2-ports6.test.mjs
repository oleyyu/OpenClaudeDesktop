// composer lane, claude-6.28899.6-1to1-20261130 r2-fix2: 6.28899.6 changes ported (with citation) onto the composer areas'
// 4.16336.0 / 3.6556.2 cuts — the send cell's hint ref (c5259f582 Sv / mv), the Chat + menu's switch rows (index Dcn / Lsn),
// and the composer notice stack and card (shared-26 mw / dw / iw / aw / ow / uw / lw). Nothing of the official chunks is
// executed; the generated slices are (react-dom/server).
import './support/official-dom-at-load.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const { createServer } = await import('vite');
const { default: react } = await import('@vitejs/plugin-react');
const React = (await import('react')).default;
const { renderToStaticMarkup } = await import('react-dom/server');
const server = await createServer({ configFile: false, root, plugins: [react()], server: { middlewareMode: true, hmr: false, ws: false, watch: null }, appType: 'custom', logLevel: 'error' });
test.after(() => server.close());
const load = (file) => server.ssrLoadModule(file);
const h = React.createElement;

test('composer-11: the send cell takes mv as its ref (data-hint-over-cell on the closest .epitaxy-prompt), recorded as 6.28899.6 rewrites', () => {
  const cell = read('src/generated/code-composer-v4/composer-send-cell.mjs');
  assert.match(cell, /let e = De \? markHintOverCell : void 0,/);
  assert.match(cell, /"data-testid": "code-prompt-send-cell",\s*ref: e,/);
  assert.doesNotMatch(cell, /"data-hint-over-cell": e/);
  assert.match(cell, /function markHintOverCell\(e\) \{\s*let t = e\?\.closest\("\.epitaxy-prompt"\);\s*return \(\s*t\?\.setAttribute\("data-hint-over-cell", ""\),\s*\(\) => t\?\.removeAttribute\("data-hint-over-cell"\)\s*\);\s*\}/);
  const manifest = JSON.parse(read('src/generated/code-composer-v4/manifest.json'));
  assert.equal(manifest.referenceVersion, '4.16336.0');
  const whys = manifest.rewrites.map((r) => r.why);
  for (const cite of ['c5259f582-C--kx-wE.js#Sv (composer-11)', 'c5259f582-C--kx-wE.js#mv (composer-11)', 'c73f45bc3-VNFl2JQP.js#u_ (composer-14)', 'c73f45bc3-VNFl2JQP.js#l_ (composer-14)'])
    assert.ok(whys.some((why) => why.includes(cite)), cite);
});

test('composer-09: the Web search and Research rows say their new state and focus nothing (6.28899.6 Dcn / Lsn), as cited ports', async () => {
  const { chatAddMenu } = await load('/src/generated/chat-composer-menus/add-menu.mjs');
  assert.deepEqual(chatAddMenu.items.webSearch, { type: 'checkbox', icon: 'Globe', closeOnClick: true, saysNewState: true, focusesNothing: true });
  assert.deepEqual(chatAddMenu.items.research, { type: 'checkbox', icon: 'Research', closeOnClick: true, saysNewState: true, focusesNothing: true });
  assert.deepEqual(chatAddMenu.items.webSearchBlocked, { type: 'checkbox', icon: 'Lock', checked: false, disabled: true, closeOnClick: false });
  const manifest = JSON.parse(read('src/generated/chat-composer-menus/manifest.json'));
  assert.equal(manifest.referenceVersion, '4.16336.0');
  assert.deepEqual(manifest.ports6.map((p) => p.binding), ['shared-33-DtdykY0y.js#Cq', 'shared-33-DtdykY0y.js#_q']);
  assert.ok(manifest.ports6.every((p) => p.portVersion === '6.28899.6' && /index-BGZ9T-YP\.js#(Dcn|Lsn) \(composer-09\)/.test(p.why)));
  const host = read('src/source-chat-tools-menu.jsx');
  for (const s of ["onKeyDown={holdKeyDoesNotRetoggle}", "label={label} checked={checked}", "announcePolite(t(row.checked ? 'Turned off {name}' : 'Turned on {name}', { name: row.label }))",
    "onFocus={entry.onFocus} onBlur={entry.onBlur} onPointerDown={entry.onPointerDown}", "const ELEMENT_ICON_CLASS = 'flex size-full items-center justify-center';"])
    assert.ok(host.includes(s), s);
  const { t } = await import('../electron/i18n/index.mjs');
  const zh = (await import('../electron/i18n/zh-CN/surfaces.mjs')).default;
  assert.equal(zh['Turned on {name}'], '已开启{name}');
  assert.equal(zh['Turned off {name}'], '已关闭{name}');
  assert.equal(typeof t, 'function');
});

test('composer-20: the notice stack is mw (landing label, group/notices outline-none, no tabIndex, the live region focus ring)', async () => {
  const { ChatComposerNotices } = await load('/src/generated/composer-notices/composer-notices.mjs');
  const banner = (key, extra = {}) => ({ key, dismissible: true, content: { kind: 'banner', tone: 'warning', copy: `Copy ${key}` }, ...extra });
  const html = renderToStaticMarkup(h(ChatComposerNotices, { items: [banner('a')], onDismiss: () => {} }));
  assert.match(html, /^<div data-cds="ChatComposerNotices" data-cds-dock-group="" data-cds-landing-label="Notices" class="group\/notices w-full outline-none">/);
  assert.doesNotMatch(html, /tabindex/i);
  assert.match(html, /<div role="status" aria-live="polite" aria-atomic="false" class="relative after:pointer-events-none after:absolute after:inset-x-0 after:top-0 after:bottom-\[var\(--cds-gap-xs\)\] after:rounded-composer after:content-\[&#x27;&#x27;\] group-focus-visible\/notices:after:z-\[1\] group-focus-visible\/notices:after:shadow-focus group-focus-visible\/notices:after:outline-hidden">/);
  assert.match(html, /in-data-cds-dock-masked:bg-ground/);
  // was: assert.doesNotMatch(html, /bg-page/) — the inner 4.16 cds-core CdsBanner carries stacks:bg-page;
  // assert the outer notice stack / dock card itself never emits bg-page (only bg-ground).
  assert.doesNotMatch(html.slice(0, html.indexOf('data-cds="Banner"')), /bg-page/);
  assert.doesNotMatch(html, /in-data-cds-dock-masked:bg-page/);
  assert.match(html, /Copy a/);
  const generated = read('src/generated/composer-notices/composer-notices.mjs');
  assert.match(generated, /function noticesLandFocus\(e\) \{/);
  // was: single-line regex; generator formats composer-notices.mjs with prettier line breaks.
  assert.match(generated, /e\.setAttribute\(\s*"aria-label",\s*e\.getAttribute\("data-cds-landing-label"\) \?\? "",?\s*\)/);
  assert.match(generated, /function noticeLeavingDismiss\(\) \{\}/);
  assert.match(generated, /a === 0 \? void 0 : a === 1 \? noticeLeavingDismiss : \(\) => o\(t\.key\)/);
  assert.match(generated, /busy: typeof n\.busy == "boolean" \? n\.busy : void 0/);
  const manifest = JSON.parse(read('src/generated/composer-notices/manifest.json'));
  assert.equal(manifest.referenceVersion, '3.6556.2');
  // was: assert.ok(manifest.rewrites.every((r) => /^6\.28899\.6 shared-26-HtKWSjuR\.js#\w+ \(composer-20\)/.test(r.why)), 'every rewrite cites 6.28899.6 shared-26');
  // composer-20 now also ports c8d7a2567-B7Y7deuv.js#z_/#Jy/#Xy and c8f4a9082-BnxaLu9t.js#e into code-notice-slots.mjs.
  assert.ok(manifest.rewrites.every((r) => /^6\.28899\.6 (shared-26-HtKWSjuR|c8d7a2567-B7Y7deuv|c8f4a9082-BnxaLu9t)\.js#\w+ \(composer-20\)/.test(r.why)), 'every rewrite cites 6.28899.6');
  const slots = await load('/src/generated/composer-notices/code-notice-slots.mjs');
  assert.deepEqual(slots.CODE_NOTICE_SLOT_ORDER, [
    'ops', 'accountNotice', 'paused', 'environment', 'acorn', 'credits', 'workflow', 'eagerCookie',
    'limit', 'tokenLimit', 'refusal', 'sleep', 'keptAwake', 'bridge', 'hostSandbox', 'repository', 'credentialNudge',
  ]);
  assert.deepEqual(slots.tailSessionNotice({ pausedNotice: { message: 'Paused' } }), { message: 'Paused' });
  assert.deepEqual(slots.tailSessionNotice({ movedModelNotice: { message: 'Moved' } }), { message: 'Moved' });
  const Notices = await load('/src/source-session-notices.jsx');
  assert.equal(Notices.COMPOSER_NOTICE_FALLBACKS.messageBox, 'Couldn’t load part of the message box.');
  assert.equal(Notices.COMPOSER_NOTICE_FALLBACKS.notice, 'Couldn’t load a notice.');
  assert.equal(Notices.COMPOSER_NOTICE_FALLBACKS.slashCommands, 'Couldn’t load slash commands.');
  assert.equal(Notices.COMPOSER_NOTICE_FALLBACKS.notices, 'Notices');
  // code-12 (6.28899.6 cac57de41#kY): bare notice returns only message without row chrome.
  assert.equal(renderToStaticMarkup(h(Notices.SourceSessionNoticeRow, { notice: { message: 'Bare msg', actions: [], focusComposer() {} }, bare: true })), 'Bare msg');
  // panes-17b (6.28899.6 c8d7a2567#KS): InlineBand drops usage tiers, kind="info" uses accent blue, voiced switches role note/status.
  const RailAdapters = await load('/src/source-session-rail-adapters.jsx');
  const plainBand = renderToStaticMarkup(h(RailAdapters.InlineBand, { kind: 'exceeded', message: 'No gauge' }));
  assert.doesNotMatch(plainBand, /UsageGauge/);
  assert.match(plainBand, /role="status" aria-live="polite"/);
  const voicedBand = renderToStaticMarkup(h(RailAdapters.BandVoicedContext.Provider, { value: () => {} }, h(RailAdapters.InlineBand, { kind: 'info', icon: 'Info', message: 'Info band' })));
  assert.match(voicedBand, /role="note"/);
  assert.doesNotMatch(voicedBand, /aria-live="polite"/);
  assert.match(voicedBand, /text-accent/);
});
