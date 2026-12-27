import './support/official-dom-at-load.mjs'; // U-ALL-FIX-1126 integration: cds-core (wave cc3) reads document at load
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';

// w10-curchat-composer (CC-01, research/w10-curchat.md §0.1 / §3; surfaces-prod-3 composer moved it on to 4.16336.0, below):
// the Chat / Cowork card was the 3.6556.2 CDS
// ChatComposer — shared-5-Bg6ZMqvt vm with its parts Sm (`Header: Mp, Attachments: rs, Actions: hp, PrimaryAction: sf,
// Chin: Ap, Overlay: jp, Tray: Pp`) and shared-26-CGuBxVt9 io / lo / Qa — from the code-composer slice the Code card
// already renders, no longer the 2.31226.0 current-chat shared-5 Rf / Wd / ef / tf / yd / ai / Br copy.
const app = path.resolve(import.meta.dirname, '..');
const repo = path.resolve(app, '..');
const officialShared5 = fs.readFileSync(path.join(repo,
  'reference/snapshots/claude-3.6556.2-20261025-192807/ion-dist/assets/v1/shared-5-Bg6ZMqvt.js'), 'utf8');
const generatedShell = fs.readFileSync(path.join(app, 'src/generated/code-composer/chat-composer-shell.mjs'), 'utf8');
// surfaces-prod-3 composer (host cutover): the card now renders the 4.16336.0 ChatComposer — shared-5-u8kha2eH _m with its
// parts xm (code-composer-v4 chat-composer-shell.mjs), shared-26-B-POtn5S's editor box, the layout context cds-core's
// shared-26 Mp — inside gD's card holder (shared-9). The 3.6556.2 slice above stays pinned as the legacy graph.
const official4Shared5 = fs.readFileSync(path.join(repo,
  'reference/snapshots/claude-4.16336.0-20261104/ion-dist/assets/v1/shared-5-u8kha2eH.js'), 'utf8');
const official4Shared3 = fs.readFileSync(path.join(repo,
  'reference/snapshots/claude-4.16336.0-20261104/ion-dist/assets/v1/shared-3-IQTrO7Gx.js'), 'utf8');
const generated4Shell = fs.readFileSync(path.join(app, 'src/generated/code-composer-v4/chat-composer-shell.mjs'), 'utf8');
const host = fs.readFileSync(path.join(app, 'src/source-chat-composer.jsx'), 'utf8');

let server, C;
before(async () => {
  server = await createServer({ configFile: false, root: app, plugins: [react()],
    server: { middlewareMode: true, hmr: false, ws: false, watch: null }, appType: 'custom', logLevel: 'error' });
  C = await server.ssrLoadModule('/src/source-chat-composer.jsx');
});
after(() => server?.close());

const noop = () => {};
const Input = ({ inputRef, ...rest }) => React.createElement('div', rest);
const render = props => renderToStaticMarkup(React.createElement(C.SourceChatComposer, {
  editorNode: React.createElement(Input, { className: 'sc-input', contentEditable: true, placeholder: 'How can I help you today?' }),
  draft: '', scope: 'chat:fixture', mode: 'chat', onMode: noop, onMenu: noop, onStop: noop, onFolder: noop,
  disabled: false, busy: false, sending: false, canSend: false, showStop: false,
  model: { model: 'fixture', displayName: 'Fixture' }, permission: 'ask', workdir: '/tmp/fixture', ...props }));
const classOf = (html, marker) => {
  const at = html.indexOf(marker);
  assert.ok(at >= 0, `${marker} rendered`);
  const tag = html.slice(html.lastIndexOf('<', at), html.indexOf('>', at));
  return tag.match(/class="([^"]*)"/)?.[1] ?? '';
};

// Class runs the 3.6556.2 parts write (hp leading / trailing columns, Ap's chin, vm's attachments clip). Each must be in
// the official chunk and in the generated slice, so the SSR match below proves the DOM comes from the 3.6556.2 shell.
const officialRuns = [
  'absolute bottom-0 start-0 flex shrink-0 items-center gap-xs pe-1.5 compact:pe-1.5 comfortable:pe-2',
  'absolute bottom-0 end-0 flex max-w-[calc(100%_-_var(--cmp-lead-w))] shrink-0 items-center justify-end gap-xs ps-1.5 compact:ps-1.5 comfortable:ps-2',
  'relative z-0 overflow-clip px-2 -mx-2 pt-2 -mt-2',
  'ms-auto flex min-w-0 items-center gap-1 ps-2',
];

// 4.16336.0 runs the card's parts write (_m's action columns, jp's chin, the attachments clip). Each is one official
// literal in shared-5-u8kha2eH and in the generated slice; the flow columns of the multiline card are the official
// tailwind-merge (Be) of the absolute column with the multiline override, as rendered.
const official4Runs = {
  leading: 'absolute bottom-0 start-0 flex shrink-0 items-center gap-xs pe-[var(--cds-gap-xs)]',
  trailing: 'absolute bottom-0 end-0 flex pointer-events-none max-w-[min(100%,calc(100%_-_var(--cmp-lead-w)_+_2*var(--cds-gap-xs)))] shrink-0 items-center justify-end gap-xs ps-[var(--cds-gap-xs)] *:pointer-events-auto',
  flowLeading: 'relative z-[1] -me-[calc(2*var(--cds-gap-xs))] max-w-full *:pointer-events-auto',
  flowTrailing: 'relative ms-auto min-w-0 max-w-max shrink grow basis-[min-content]',
  flowRow: 'relative flex flex-wrap items-end min-h-control -mt-[var(--cds-h-control)]',
  chin: 'relative z-0 overflow-clip px-2 -mx-2 pt-2 -mt-2',
  chinTrailing: 'ms-auto flex min-w-0 items-center gap-1 ps-2',
};
const renderedFlow = {
  leading: 'bottom-0 start-0 flex shrink-0 items-center gap-xs pe-[var(--cds-gap-xs)] relative z-[1] -me-[calc(2*var(--cds-gap-xs))] max-w-full *:pointer-events-auto',
  trailing: 'bottom-0 end-0 flex pointer-events-none items-center justify-end gap-xs ps-[var(--cds-gap-xs)] *:pointer-events-auto relative ms-auto min-w-0 max-w-max shrink grow basis-[min-content]',
};

test('the host card imports the 4.16336.0 code-composer-v4 shell, not current-chat, the 3.6556.2 shell or the host Attachments stand-in', () => {
  assert.doesNotMatch(host, /generated\/current-chat\//);
  assert.match(host, /from '\.\/generated\/code-composer-v4\/chat-composer-shell\.mjs'/);
  assert.match(host, /from '\.\/generated\/code-composer-v4\/chat-composer-layout\.mjs'/);
  assert.match(host, /^import \{ ChatComposerLayoutContext as Layout \} from '\.\/cds-core\.mjs';$/m);
  assert.doesNotMatch(host, /generated\/code-composer\//);
  assert.doesNotMatch(host, /generated\/view-tabs\//);
  assert.match(host, /const \{ Actions, Attachments, Chin, Overlay \} = ChatComposerParts;/);
  assert.doesNotMatch(host, /from '\.\/source-chat-adapters\.jsx'/);
  // E41: the card is in the composer graph; it must not reach the view-tabs facade.
  assert.doesNotMatch(host, /generated\/view-tabs\/index\.js/);
  // The ideaPreviewClass line belongs to the chat area (cross-lane, left as is).
  assert.match(host, /import \{ ideaPreviewClass \} from '\.\/generated\/chat\//);
});

test('the code-composer slice is 3.6556.2 shared-5 vm / Sm and shared-26 io / lo / Qa', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(app, 'src/generated/code-composer/manifest.json'), 'utf8'));
  assert.equal(manifest.referenceVersion, '3.6556.2');
  const sources = Object.fromEntries(manifest.modules.map(module => [module.target, module.source]));
  assert.equal(sources['chat-composer-shell.mjs'], 'shared-5-Bg6ZMqvt.js');
  assert.equal(sources['chat-composer-layout.mjs'], 'shared-26-CGuBxVt9.js');
  assert.match(generatedShell, /vm as ChatComposerShell,\s*Sm as ChatComposerParts,/);
  assert.match(officialShared5, /Header:\w+,Attachments:\w+,Actions:\w+,PrimaryAction:\w+,Chin:\w+,Overlay:\w+,Tray:\w+/);
  for (const run of officialRuns) {
    assert.ok(officialShared5.includes(run), `official shared-5 has ${run}`);
    assert.ok(generatedShell.includes(run), `generated shell has ${run}`);
  }
  // jp (Overlay) pads with the logical pe-, the 2.31226.0 tf's pr- is gone from the official chunk.
  assert.ok(!officialShared5.includes('pr-[var(--cmp-trail-w,0px)]'));
});

test('the code-composer-v4 slice is 4.16336.0 shared-5 _m / xm and shared-26 editor box; the runs are official literals', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(app, 'src/generated/code-composer-v4/manifest.json'), 'utf8'));
  assert.equal(manifest.referenceVersion, '4.16336.0');
  const sources = Object.fromEntries(manifest.modules.map(module => [module.target, module.source]));
  assert.equal(sources['chat-composer-shell.mjs'], 'shared-5-u8kha2eH.js');
  assert.equal(sources['chat-composer-layout.mjs'], 'shared-26-B-POtn5S.js');
  assert.match(generated4Shell, /_m as ChatComposerShell,\s*xm as ChatComposerParts,/);
  for (const [name, run] of Object.entries(official4Runs)) {
    assert.equal(official4Shared5.split(run).length - 1, 1, `official shared-5 has ${name}`);
    assert.ok(generated4Shell.includes(run), `generated shell has ${name}`);
  }
  assert.ok(!official4Shared5.includes('pr-[var(--cmp-trail-w,0px)]'));
});

for (const [name, props, form] of [['new chat', {}, 'new'], ['new cowork', { mode: 'cowork' }, 'new'],
  ['reply', { current: true }, 'reply']]) {
  test(`${name}: the ChatComposer root and parts are the 4.16336.0 shell's`, () => {
    const outer = render(props);
    // gD: the card holder div (shared-9 `data-composer-card-holder`, "relative in-data-cds-dock-masked:bg-page"), inside
    // gO's root chain (composer U-ALL-FIX-1126 chat-home-r4-10 + fix2 verifier #1: div[role=presentation][data-cds-dock-group]
    // > fieldset[data-perf-region=composer][data-cds-dock-group] > div[data-cds-dock-group]); the old "holder first"
    // assertion predates that chain.
    const chain = '<div role="presentation" data-cds-dock-group=""><fieldset class="flex w-full min-w-0 flex-col" data-perf-region="composer" data-cds-dock-group=""><div class="flex w-full min-w-0 flex-col" data-cds-dock-group="">';
    assert.ok(outer.startsWith(chain), 'gO / dO root chain first');
    // web-live-482626c0a9 shared-562-D9UCPkKT.js#aS (portsLive): holder uses bg-ground (was: in-data-cds-dock-masked:bg-page).
    const holder = '<div class="relative in-data-cds-dock-masked:bg-ground" data-composer-card-holder="">';
    assert.ok(outer.slice(chain.length).startsWith(holder), 'gD holder inside the chain');
    const html = outer.slice(chain.length + holder.length);
    assert.ok(html.startsWith('<div data-cds="ChatComposer"'), '_m root right inside');
    assert.match(html, /^<div data-cds="ChatComposer" data-cds-dock-group=""/, '_m root carries the dock group attribute');
    if (form === 'reply') assert.match(html, /^<div[^>]*data-form="reply"/);
    else assert.doesNotMatch(html.slice(0, html.indexOf('>')), /data-form=/, 'form "new" writes no data-form');
    assert.match(classOf(html, 'data-cds="ChatComposer"'), /source-chat-composer cds-root/);
    for (const part of ['ChatComposerEditor', 'ChatComposerActions', 'ChatComposerChin'])
      assert.equal(html.split(`data-cds="${part}"`).length - 1, 1, `one ${part}`);
    // The new card is multiline (gD `multiline`): _m lays the columns in the flow row; the reply card keeps them absolute.
    if (form === 'new') {
      assert.ok(html.includes(`class="${official4Runs.flowRow} gap-y-[var(--cmp-gap-y)] pointer-events-none"`), 'multiline actions row');
      assert.ok(html.includes(`class="${renderedFlow.leading}"`), '_m leading column (Add) in the flow');
      assert.ok(html.includes(`class="${renderedFlow.trailing}"`), '_m trailing column (send) in the flow');
    } else {
      assert.ok(html.includes(official4Runs.trailing), '_m trailing column (send) is the 4.16336.0 logical-inset run');
      assert.ok(!html.includes(official4Runs.flowRow));
    }
    assert.ok(html.includes(official4Runs.chin), 'jp chin root');
    // composer fix2 (U-ALL-FIX-1126 新增第 2 题): the new Chat page's chin is shared-19 Aw — `Chin {open, children: div row}`,
    // no leading / trailing slot (the model and the permission slot sit in the row's FQ end); Cowork and replies keep the
    // trailing slot. (Before the hub chin every card had the trailing slot.)
    if (name === 'new chat') {
      assert.ok(!html.includes(official4Runs.chinTrailing), 'Aw: no jp trailing slot');
      assert.ok(html.includes('<div class="flex min-w-0 flex-1 items-center gap-2">'), 'Aw row');
    } else assert.ok(html.includes(official4Runs.chinTrailing), 'jp chin trailing slot (model / permission)');
    assert.doesNotMatch(html, /pr-\[var\(--cmp-trail-w,0px\)\]/);
    assert.doesNotMatch(html, /absolute bottom-0 (?:left|right)-0 /, 'no 2.31226.0 physical-inset action columns');
    assert.doesNotMatch(html, /data-cds="ChatComposerAttachments"/);
    // lo / Qa: the editor box keeps the local editor inside and the minLines floor.
    const editor = classOf(html, 'data-cds="ChatComposerEditor"');
    assert.match(editor, /^w-full max-h-96 min-h-\[var\(--cmp-row-h\)\] overflow-y-auto break-words /);
    assert.match(editor, /source-chat-editor/);
    if (form === 'new') assert.match(html, /data-cds="ChatComposerEditor"[^>]*style="min-height:calc\(2lh \+ 2 \* var\(--cmp-row-py\)\)"/);
  });
}

test('the preview overlay is the 4.16336.0 Overlay and attachments go through xm.Attachments (MessageAttachments)', () => {
  const html = render({ current: true, previewPrompt: 'Preview prompt',
    attachments: React.createElement('span', { className: 'fixture-attachment' }, 'file.txt') });
  const overlay = classOf(html, 'data-cds="ChatComposerOverlay"');
  assert.match(overlay, /^absolute inset-0 overflow-hidden /);
  assert.match(overlay, /pointer-events-none$/);
  assert.doesNotMatch(overlay, /pr-\[var\(--cmp-trail-w/);
  assert.match(html, /data-cds="ChatComposerOverlay"[^>]*><p class="[^"]*">Preview prompt<\/p>/);
  // 4.16336.0 shared-3 Al: the attachments row scrolls (one official literal), marked data-cds-composer-attachments-row.
  const row = 'flex items-end gap-xs *:shrink-0 overflow-x-auto overscroll-x-contain scroll-fade-x p-2 pt-2.5 pe-2.5 -m-2 -mt-2.5 -me-2.5';
  assert.equal(official4Shared3.split(row).length - 1, 1);
  assert.ok(html.includes(`<div data-cds="MessageAttachments" class="${row}" data-cds-composer-attachments-row=""><span class="fixture-attachment">file.txt</span></div>`));
  assert.match(html, /<div data-cds-composer-attachments-clip=""[^>]*><div data-cds-composer-attachments=""[^>]*><div data-cds="MessageAttachments" /);
  assert.ok(html.indexOf('data-cds-composer-attachments-clip') < html.indexOf('data-cds="ChatComposerEditor"'), 'attachments above the editor row');
});

// w13-chatui-composer-shell: the model control is now shared-8 $H's trigger, aria-label 'Model: {name}' (w13-chat-composer.test.mjs).
test('the chin keeps the host controls: Cowork folder or Add leading, model (+ Cowork permission) trailing', () => {
  const labels = html => {
    const chin = html.slice(html.indexOf('data-cds="ChatComposerChin"'));
    return [...chin.matchAll(/<button[^>]*aria-label="([^"]*)"/g)].map(match => match[1]);
  };
  // composer fix2 (U-ALL-FIX-1126 新增第 2 题, hub): the new page chin is kw's hub arms — Chat: FQ {model, beforeRing: Mw's
  // permission slot}; Cowork: leading [LY (no aria-label), dl "new-task"], trailing FQ. (The old E73 lists encoded the
  // pre-hub chin: nothing for Chat, the host folder button first for Cowork.)
  // 6.28899.6 shared-48 Ry (composer-02): the permission trigger is named by aria-labelledby → a hidden "Permission mode: {mode}" span, not aria-label.
  assert.deepEqual(labels(render({})), ['Model: Fixture']);
  assert.match(render({}), /<span hidden="" id="[^"]*-permission-label">Permission mode: [^<]+<\/span>/);
  assert.deepEqual(labels(render({ mode: 'cowork' })), ['Model: Fixture']);
  // modelUnderCard: Add stays inside the card's Actions; the reply chin keeps the model trigger (+ Cowork permission).
  // was: assert.deepEqual(labels(render({ current: true })), ['Add files, connectors, and more', 'Model: Fixture']);
  assert.deepEqual(labels(render({ current: true })), ['Model: Fixture']);
});
