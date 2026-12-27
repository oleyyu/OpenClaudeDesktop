import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import { closeWhenSettled } from './support/vite-ssr-settle.mjs';
import { extractCoworkTimelineV4, ROOTS, ROOT_PINS, INNER, HOST_ADAPTERS, ADAPTER_PINS, LINKED_AREAS, CDS_CORE_MANIFEST_SHA256 } from '../scripts/extract-cowork-timeline-v4.mjs';

// U-ALL-FIX-1126 (11-24 REPORT §4 item 8, chat-conversation-r4-04 / cowork-r4-10): the official assistant-turn timeline
// (cc1aae219 HU = w(BU), with c05b96c7f Px) sliced into src/generated/cowork-timeline-v4. Source checks: manifest, the
// generator's --check, AST-located pinned roots, adapters, D1 links (framer-motion is working-line-v4's, shared-5 Presence
// is code-composer-v4's) and the official call site; SSR: the timeline draws the caller's renderBlock output.
const app = path.resolve(import.meta.dirname, '..');
const ion = path.resolve(app, '../reference/snapshots/claude-4.16336.0-20261104/ion-dist');
const local = rel => fs.readFileSync(path.join(app, rel), 'utf8');
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const h = React.createElement;
const out = 'src/generated/cowork-timeline-v4';
const manifest = JSON.parse(local(`${out}/manifest.json`));
const provenance = JSON.parse(local(`${out}/provenance.json`));

// The same DOM stand-ins as tests/chat-messages-v4.test.mjs (cds-core's official vendor-markdown touches document at load).
globalThis.document ??= { body: { nodeType: 1 }, head: { appendChild() {}, querySelector: () => null }, createElement: () => ({ relList: { supports: () => false }, setAttribute() {}, style: {} }),
  querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, removeEventListener() {}, documentElement: { dataset: {}, style: {}, getAttribute: () => null, hasAttribute: () => false }, cookie: '' };
globalThis.window ??= { document: globalThis.document, navigator: { userAgent: 'Mozilla/5.0 (Macintosh)' }, addEventListener() {}, removeEventListener() {},
  matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }), location: { href: 'file:///', pathname: '/', search: '' } };

const server = await createServer({ configFile: false, root: app, plugins: [react()],
  server: { middlewareMode: true, hmr: false, ws: false, watch: null }, appType: 'custom', logLevel: 'silent' });
after(async () => { await closeWhenSettled(server); await server.close(); });
const i18n = await server.ssrLoadModule('/electron/i18n/index.mjs');
i18n.setLocale('en-US');
let gen = null, loadError = null;
try { gen = await server.ssrLoadModule(`/${out}/index.mjs`); } catch (error) { loadError = error; }

test('manifest: 4.16336.0 snapshot, cds-core shared graph, linked areas, chunk and module hashes; --check', async () => {
  assert.equal(manifest.referenceVersion, '4.16336.0');
  assert.equal(manifest.generator, 'scripts/extract-cowork-timeline-v4.mjs');
  assert.equal(manifest.adapterModule, 'src/source-cowork-timeline-v4-adapters.jsx');
  assert.equal(manifest.sharedGraph, 'cds-core');
  assert.deepEqual(manifest.linkedAreas, LINKED_AREAS);
  assert.equal(provenance.sharedGraph.manifestSha256, CDS_CORE_MANIFEST_SHA256);
  for (const mod of manifest.modules) {
    assert.equal(mod.sourceSha256, sha(fs.readFileSync(path.join(ion, 'assets/v1', mod.source))), mod.source);
    assert.equal(mod.sha256, sha(local(`${out}/${mod.target}`)), mod.target);
  }
  await extractCoworkTimelineV4({ check: true });
});

test('roots, inner declarations and adapters: AST-located and pinned', () => {
  // was: only HU. fix2 (cowork-r4-10, the closest safe variant of Q10) adds the delivered-file card pieces.
  assert.deepEqual(provenance.roots.map(r => `${r.file}#${r.local}=${r.name}${r.export ? `/${r.export}` : ''}`), ['cc1aae219-BbSf__8R.js#HU=TurnTimeline',
    'cc1aae219-BbSf__8R.js#MH=fileActionLabel', 'cc1aae219-BbSf__8R.js#kR=fileCardStackClassName', 'cc1aae219-BbSf__8R.js#ER=fileKindLabels/yn',
    'shared-9-BgdM6Y1f.js#mT=fileKind/F', 'shared-9-BgdM6Y1f.js#fT=fileDisplayName/P', 'shared-38-DyF0_Fim.js#Wa=FileTypeSeparator/k']);
  for (const r of provenance.roots) assert.equal(r.declarationSha256, ROOT_PINS[`${r.file}#${r.local}`]);
  assert.deepEqual(provenance.inner.map(i => i.key), Object.keys(INNER));
  assert.deepEqual(provenance.adapters.map(a => a.original), Object.keys(HOST_ADAPTERS));
  for (const a of provenance.adapters) assert.equal(a.declarationSha256, ADAPTER_PINS[a.original]);
  assert.deepEqual(Object.keys(ROOTS), ['cc1aae219-BbSf__8R.js', 'shared-9-BgdM6Y1f.js', 'shared-38-DyF0_Fim.js']);
  // The Shared files card (VG), the file card stack (MR) and the desktop OpenActions (xi) are recorded host boundaries.
  assert.deepEqual(Object.keys(provenance.hostBoundaries), ['cc1aae219-BbSf__8R.js#VG', 'cc1aae219-BbSf__8R.js#MR', 'c86bf9d9f-CfZbvpoT.js#xi']);
});

test('D1: framer-motion and shared-5 Presence are linked, never sliced a second time', () => {
  const sources = manifest.modules.map(m => m.source);
  assert.ok(!sources.some(s => /^vendor-motion-/.test(s)), 'vendor-motion is working-line-v4\'s');
  assert.ok(!sources.some(s => /^shared-5-/.test(s)), 'shared-5 Presence is code-composer-v4\'s');
  assert.ok(!sources.some(s => /^vendor-icons-/.test(s)), 'the phosphor IconContext is cowork-scheduled-v4\'s');
  const row = local(`${out}/turn-timeline.mjs`);
  assert.match(row, /import \{ ul as Mu, fd as ju \} from "\.\.\/working-line-v4\/vendor-motion\.mjs";/);
  assert.match(local(`${out}/timeline-blocks.mjs`), /from "\.\.\/code-composer-v4\/chat-composer-presence\.mjs"/);
});

test('SSR: TurnTimeline loads and draws the caller\'s blocks through renderBlock', () => {
  assert.equal(loadError, null, `cowork-timeline-v4 must load: ${String(loadError?.message).slice(0, 300)}`);
  const blocks = [
    { type: 'thinking', thinking: 'plan' },
    { type: 'tool_use', id: 't1', name: 'web_search', input: { query: 'market size' } },
    { type: 'tool_use', id: 't2', name: 'bash', input: { command: 'ls' } },
  ];
  const renderBlock = (block) => h('span', { 'data-block': `${block.type}:${block.name ?? ''}` }, block.name ?? block.type);
  const html = renderToStaticMarkup(h(gen.TurnTimeline, { blocks, isStreaming: true, turnIsOver: false, renderBlock, statusText: 'Searching the web' }));
  // While streaming, Px's window keeps the last maxVisibleTools (3) non-thinking blocks visible; thinking folds.
  assert.match(html, /data-block="tool_use:web_search"/);
  assert.match(html, /data-block="tool_use:bash"/);
  assert.doesNotMatch(html, /data-block="thinking:"/);
});

// cowork-r4-10 fix2: the host's delivered-file cards are MR's stack (kR) with one official ArtifactBlock (shared-38 qa)
// per file, its type line from ER / mT / fT / Wa and the group named by MH("present") — en-US and zh-CN.
test('SSR: the delivered files are the official file-card stack of ArtifactBlocks, named "Shared files"', async () => {
  assert.equal(loadError, null);
  // web-live-482626c0a9 shared-984-DsbUuEVo.js#so: always pb-2 pt-4 when !compact (was: py-2 when layout !== "sheet").
  assert.equal(gen.fileCardStackClassName('classic', false), 'flex flex-col gap-2 pb-2 pt-4 ps-[var(--msg-block-inset,0.5rem)]');
  assert.deepEqual(gen.fileDisplayName('research_report.md', gen.fileKind('research_report.md')), { displayName: 'Research report', displayExt: 'MD' });
  assert.equal(gen.fileKind('budget.xlsx'), 'spreadsheet');
  const D = await server.ssrLoadModule('/src/source-deliverables.jsx');
  const item = { id: 'd1', type: 'dynamicToolCall', tool: 'present', codeDesktop: { deliverables: [{ path: '/w/out/research_report.md' }, { path: '/w/out/budget.xlsx' }] } };
  const html = renderToStaticMarkup(h(D.SourceDeliverables, { item, sessionKey: 's' }));
  // web-live-482626c0a9 shared-984-DsbUuEVo.js#so: pb-2 pt-4 (was: py-2).
  assert.match(html, /^<div class="flex flex-col gap-2 pb-2 pt-4 ps-\[var\(--msg-block-inset,0\.5rem\)\]" data-testid="file-card-stack" data-transcript-item-id="d1" data-deliverables="" role="group" aria-label="Shared files">/);
  assert.equal(html.split('data-testid="file-card-block"').length - 1, 2);
  assert.match(html, /<div data-transcript-stays-put="" data-deliverable="\/w\/out\/research_report\.md"><div data-testid="file-card-block" class="group\/artifact-block /);
  assert.match(html, /data-testid="file-card-open"[^>]*aria-label="View Research report"/);
  assert.match(html, />Research report<\/div><div class="text-xs line-clamp-1 text-text-400 opacity-100 transition-opacity duration-200">Document<span class="opacity-50"> · <\/span>MD/);
  assert.match(html, />Spreadsheet<span class="opacity-50"> · <\/span>XLSX/);
  assert.match(html, /<div class="flex min-w-0 items-center justify-center gap-2 shrink-0"><button type="button" data-cds="Button"/);
  assert.doesNotMatch(html, /Files from this turn|sdl-card/);
  i18n.setLocale('zh-CN');
  try {
    const zh = renderToStaticMarkup(h(D.SourceDeliverables, { item, sessionKey: 's' }));
    assert.match(zh, /aria-label="已共享文件"/);
    assert.match(zh, />文档<span class="opacity-50"> · <\/span>MD/);
  } finally { i18n.setLocale('en-US'); }
  // The Code renderer (its transcript scope hands rows renderAttachedFiles) keeps the host card.
  const { TranscriptToolScope } = await server.ssrLoadModule('/src/transcript-tool-scope.mjs');
  const code = renderToStaticMarkup(h(TranscriptToolScope.Provider, { value: { renderAttachedFiles: () => null } }, h(D.SourceDeliverables, { item, sessionKey: 's' })));
  assert.match(code, /class="source-message sdl-root"[^>]*aria-label="Files from this turn"/);
  assert.doesNotMatch(code, /file-card-stack/);
  // A failed present has no actions.
  assert.doesNotMatch(renderToStaticMarkup(h(D.SourceDeliverables, { item, sessionKey: 's', failed: true })), /data-cds="Button"/);
});
