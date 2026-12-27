import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import { closeWhenSettled } from './support/vite-ssr-settle.mjs';
import { extractChatArtifactPanelV4, ROOTS, HOST_ADAPTERS, CDS_CORE_MANIFEST_SHA256, LINKED_AREAS } from '../scripts/extract-chat-artifact-panel-v4.mjs';

// U-ALL-FIX-1126 Q16 (lane artifact-panel): the 4.16336.0 Chat artifact pane header, cbaae0d6d Sr, cut into
// src/generated/chat-artifact-panel-v4 (scripts/extract-chat-artifact-panel-v4.mjs) and drawn by
// src/source-chat-artifact-panel.jsx inside ArtifactDetail's region / body wrappers. Manifest, --check, the official chunk
// text, D1 links, and SSR of the host panel through Vite with what the host feeds Sr.
const app = path.resolve(import.meta.dirname, '..');
const ion = path.resolve(app, '../reference/snapshots/claude-4.16336.0-20261104/ion-dist');
const official = name => fs.readFileSync(path.join(ion, 'assets/v1', name), 'utf8');
const local = rel => fs.readFileSync(path.join(app, rel), 'utf8');
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const h = React.createElement;
const out = 'src/generated/chat-artifact-panel-v4';
const manifest = JSON.parse(local(`${out}/manifest.json`));
const provenance = JSON.parse(local(`${out}/provenance.json`));
const cba = official('cbaae0d6d-BUmgN0PM.js');

// The same DOM stand-ins as tests/chat-artifact-card-v4.test.mjs (official vendor-markdown makes an element at load).
// body.style: the host Code view's CodeMirror (code-editor-current) reads `document.body.style.tabSize` at load.
globalThis.document ??= { body: { nodeType: 1, style: {} }, head: { appendChild() {}, querySelector: () => null }, createElement: () => ({ relList: { supports: () => false }, setAttribute() {}, remove() {}, style: {} }),
  querySelector: () => null, querySelectorAll: () => [], getElementById: () => null, addEventListener() {}, removeEventListener() {}, documentElement: { dataset: {}, style: {}, getAttribute: () => null, hasAttribute: () => false, querySelector: () => null, appendChild() {} }, cookie: '' };
globalThis.window ??= { document: globalThis.document, navigator: { userAgent: 'Mozilla/5.0 (Macintosh)' }, addEventListener() {}, removeEventListener() {},
  matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }), location: { href: 'file:///', pathname: '/', search: '' } };
globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
// The host body's markdown preview (source-chat-markdown → chat-renderer-v4 ca129fbf3) builds hast-util-from-dom's
// DOMParser at load (`var pe = new DOMParser()`); same stand-in as tests/chat-renderer-v4.test.mjs.
// The host Code view (source-file-viewer SourceFilePierreCode → transcript-rows ko) measures the line height.
globalThis.getComputedStyle ??= () => ({ lineHeight: '20px' });
globalThis.DOMParser ??= class { parseFromString() { throw Error('DOMParser.parseFromString used'); } };

let server, panel, gen;
before(async () => {
  server = await createServer({ configFile: false, root: app, plugins: [react()],
    server: { middlewareMode: true, hmr: false, ws: false, watch: null }, appType: 'custom', logLevel: 'error' });
  const i18n = await server.ssrLoadModule('/electron/i18n/index.mjs');
  i18n.setLocale('en-US');
  // FH's answer is the frame graph's useIsDesktopApp (frame-sidebar-adapter.mjs); main.jsx installs it through
  // frame-sidebar-host.jsx (`options.platform === live.platform`, "mac" here). Same install as composer-session-chin-v4.
  const frame = await server.ssrLoadModule('/src/frame-sidebar-adapter.mjs');
  frame.installFrameSidebarHost({ useIsDesktopApp: (options) => (options?.platform ? options.platform === 'mac' : true) });
  gen =await server.ssrLoadModule(`/${out}/index.mjs`);
  panel = await server.ssrLoadModule('/src/source-chat-artifact-panel.jsx');
});
after(async () => { await closeWhenSettled(server); await server.close(); });

test('manifest: 4.16336.0 snapshot, cds-core shared graph, linked areas, chunk and module hashes; --check', async () => {
  assert.equal(manifest.referenceVersion, '4.16336.0');
  assert.equal(manifest.generator, 'scripts/extract-chat-artifact-panel-v4.mjs');
  assert.equal(manifest.adapterModule, 'src/source-chat-artifact-panel-v4-adapters.jsx');
  assert.equal(manifest.sharedGraph, 'cds-core');
  assert.deepEqual(manifest.linkedAreas, LINKED_AREAS);
  assert.equal(provenance.sharedGraph.manifestSha256, CDS_CORE_MANIFEST_SHA256);
  assert.equal(sha(fs.readFileSync(path.join(app, 'src/generated/cds-core/manifest.json'))), CDS_CORE_MANIFEST_SHA256);
  for (const mod of manifest.modules) {
    assert.equal(mod.sourceSha256, sha(fs.readFileSync(path.join(ion, 'assets/v1', mod.source))), mod.source);
    assert.equal(mod.sha256, sha(local(`${out}/${mod.target}`)), mod.target);
  }
  await extractChatArtifactPanelV4({ check: true });
});

test('roots: Sr (ArtifactHeader), the region focus ring B_ and the lazy rasterizeSvgToPng, AST-located and pinned', () => {
  assert.deepEqual(provenance.roots.map(r => `${r.file}#${r.local}=${r.name}`), ['cbaae0d6d-BUmgN0PM.js#Sr=ArtifactHeader',
    'shared-2-CsjIBQD8.js#B_=ARTIFACT_PANEL_FOCUS_RING', 'c20cdd8b7-D2YdPENr.js#f=rasterizeSvgToPng']);
  assert.ok(provenance.roots.every(r => r.pinned));
  for (const [file, rs] of Object.entries(ROOTS)) for (const spec of Object.values(rs)) assert.ok(official(file).includes(spec.probe), `${file} ${spec.name}`);
  for (const r of provenance.roots) assert.notEqual(gen[r.name], undefined, r.name);
  // ce187ccc8 H ("Copy as image") imports the rasterizer lazily under its own file name; the official specifier resolves.
  assert.match(local(`${out}/ce187ccc8.mjs`), /await import\("\.\/c20cdd8b7-D2YdPENr\.js"\)/);
  assert.ok(fs.existsSync(path.join(app, out, 'c20cdd8b7-D2YdPENr.js')));
  // ArtifactDetail (fr) is not cut: its body is the claude.ai sandbox.
  assert.ok(provenance.notCut['cbaae0d6d-BUmgN0PM.js#fr']);
});

test('host boundaries: each adapted original pinned; the adapter module exports every adapted name', () => {
  assert.deepEqual(provenance.adapters.map(a => `${a.original.replace(/-[\w-]{8}\.js#/, '#')}=${a.name}`), [
    'shared-0#FH=useIsDesktopApp', 'vendor-intl#q=useIntl', 'vendor-intl#Gt=FormattedMessage', 'shared-62#OT=useAnalytics', 'shared-62#rP=useErrors',
    'shared-31#Jm=useChatTranscriptCapability', 'shared-153#PY=useConversationArtifacts', 'shared-2#cC=useArtifactDrawerDispatch',
    'shared-212#GQ=useArtifactProjectCopy', 'c5a04f8c8#y=useArtifactExportDownload', 'c80476347#y=saveMarkdownArtifactAsPdf',
    'cbfba4a4c#d=useArtifactShareBlockedReason', 'ce187ccc8#Q=HtmlReviewCommentAnchor', 'vendor-frame#be=hostReactDom', 'vendor-frame#i=loadHostReact', 'vendor-frame#ce=hostJsxRuntime']);
  assert.ok(provenance.adapters.every(a => a.pinned));
  assert.equal(Object.keys(HOST_ADAPTERS).length, provenance.adapters.length);
  for (const m of manifest.modules) for (const i of m.imports.filter(i => i.kind === 'adapter')) assert.equal(i.from, '../../source-chat-artifact-panel-v4-adapters.jsx');
});

test('D1: nothing a linked area holds is cut again; no second React / ReactDOM', () => {
  const held = new Map();
  for (const area of manifest.linkedAreas) {
    const m = JSON.parse(local(`src/generated/${area}/manifest.json`));
    for (const mod of m.modules) for (const b of mod.bindings ?? []) held.set(`${path.basename(mod.source ?? '')}#${typeof b === 'string' ? b : b.name}`, area);
  }
  const own = manifest.modules.flatMap(mod => mod.bindings.map(b => `${mod.source}#${b.name}`));
  assert.deepEqual(own.filter(k => held.has(k) && !k.startsWith('vendor-frame')), [], 'nothing a linked area holds is cut again');
  const vf = local(`${out}/vendor-frame.mjs`);
  assert.doesNotMatch(vf, /__REACT_DEVTOOLS_GLOBAL_HOOK__/, 'react-dom is the host’s (hostReactDom), never sliced');
  assert.match(vf, /hostReactDom as be/);
  assert.match(vf, /loadHostReact as i/);
  assert.match(vf, /hostJsxRuntime as ce/);
  assert.doesNotMatch(vf, /useActionState = function|react\.transitional\.element/, 'React and its JSX runtime are the host’s, never sliced');
});

const summary = (patch = {}) => ({ threadId: 't1', id: 'report', title: 'Quarterly report', type: 'text/markdown', extension: 'md', version: 2,
  versions: [{ n: 1, command: 'create', createdAtMs: 1 }, { n: 2, command: 'update', createdAtMs: 2 }], updatedAtMs: 2, ...patch });
const shown = (patch = {}) => ({ ...summary(), shown: 2, content: '# Hello', inProject: false, ...patch });
const render = (props) => renderToStaticMarkup(h(panel.SourceChatArtifactPanel, { call: () => new Promise(() => {}), threadId: 't1', artifactId: 'report', ...props }));

test('panel: ArtifactDetail region, Sr in the Mac-app row (hn), version menu, Copy split button, Close; markdown has no view toggle', () => {
  // The official strings the SSR below is compared with.
  for (const text of ['["bg-surface-3 flex h-full flex-col relative outline-none",Je]', 'defaultMessage:"Artifact panel{title}",id:"+1j1W0j1Pv"',
    '"pe-2 ps-3 flex items-center justify-between gap-2 select-none",t??"py-2"', 'gn="flex py-0.5 empty:hidden"', 'className:"flex items-center flex-1 gap-2"',
    'className:"flex gap-2 items-center"', 'icon:"CaretDown",iconPosition:"end","data-testid":"artifact-version-trigger"', 'icon:"X",onClick:Ee,"aria-label":ut',
    '_i=q?.type===K.Markdown||q?.type===K.Code', 'className:"relative flex min-h-0 w-full flex-1 flex-col rounded-b"'])
    assert.ok(cba.includes(text), text);
  const shared0 = official('shared-0-CnnWnVrT.js');
  assert.ok(shared0.includes('gI="shadow-[0px_1px_0px_0px_theme(colors.border-300)]"') && shared0.includes('mI={height:52}') && shared0.includes('DI={...EI,platform:"mac"}'));
  const md = render({ initialData: shown(), initialList: [summary(), summary({ id: 'page', title: 'Landing page', type: 'text/html', versions: [{ n: 1, createdAtMs: 3 }], updatedAtMs: 3 })] });
  // web-live-482626c0a9 cbaae0d6d-C567Gs40.js#Ci: bg-ground (was: bg-surface-3)
  assert.match(md, /^<div role="region" tabindex="-1" aria-label="Artifact panel: Quarterly report" data-testid="chat-artifact-panel" data-artifact-type="text\/markdown" class="chat-artifact-panel own-scroll-layer-host bg-ground flex h-full flex-col relative outline-none relative after:pointer-events-none after:absolute after:inset-0 after:rounded-\[inherit\] after:invisible /);
  // web-live-482626c0a9 cbaae0d6d-C567Gs40.js#Ci: sr-only data-panel-heading heading before header (was: assert.doesNotMatch(md, /<h2 /))
  assert.match(md, /<h2 class="sr-only outline-none" tabindex="-1" data-panel-heading="">Artifact panel<\/h2>/);
  // hn(true) in the desktop app on a Mac (useIsDesktopApp DI): no py-2, the border shadow and `draggable`, 52px tall.
  assert.match(md, /<div data-pane-corner-row="" class="pe-2 ps-3 flex items-center justify-between gap-2 select-none shadow-\[0px_1px_0px_0px_theme\(colors\.border-300\)\] draggable" style="height:52px">/);
  assert.match(md, /aria-label="Switch between artifacts"/, 'two artifacts: the switcher');
  assert.match(md, /<div class="flex items-center flex-1 gap-2">/);
  assert.doesNotMatch(md, /aria-label="Artifact view"/, 'Markdown renders normal only (_i)');
  // web-live-482626c0a9 cbaae0d6d-C567Gs40.js#Xr + shared-170#pev: composed aria-label (was: Switch artifact version, currently version 2)
  assert.match(md, /aria-label="Switch artifact version, v2, Latest"/);
  assert.match(md, /data-testid="artifact-version-trigger"/);
  assert.match(md, /aria-label="Copy options"/);
  assert.match(md, /aria-label="Close artifact"/);
  assert.doesNotMatch(md, /!rounded-lg/, 'the split button is the official one (no host !rounded-lg)');
  assert.doesNotMatch(md, /Publish|Share|Clear storage|Manage connectors/);
  assert.match(md, /<div class="relative flex min-h-0 w-full flex-1 flex-col rounded-b" data-focus-region="artifact" data-focus-region-label="Quarterly report"><div class="relative flex min-h-0 w-full flex-1 flex-col">/);
});

test('panel: HTML gets Preview / Code and Refresh; one artifact, one version: no switcher, no version menu', () => {
  const page = render({ artifactId: 'page', initialData: shown({ id: 'page', title: 'Landing page', type: 'text/html', extension: 'html', content: '<h1>x</h1>', shown: 1, versions: [{ n: 1, createdAtMs: 1 }] }),
    initialList: [summary({ id: 'page', title: 'Landing page', type: 'text/html', versions: [{ n: 1, createdAtMs: 1 }] })] });
  assert.match(page, /aria-label="Artifact view"/);
  assert.match(page, /aria-label="Refresh"/);
  assert.doesNotMatch(page, /Switch between artifacts|artifact-version-trigger/);
  assert.match(page, /data-testid="chat-artifact-safety"/);
  const code = render({ artifactId: 'app', initialData: shown({ id: 'app', title: 'App', type: 'application/vnd.ant.react', extension: 'tsx', content: 'x', shown: 1, versions: [{ n: 1 }] }), initialList: [] });
  assert.doesNotMatch(code, /aria-label="Artifact view"/, 'React has no local renderer: raw only');
  assert.match(code, /React artifacts are shown as code here\./);
  const loading = render({});
  // claude-6.28899.6-1to1 chat-24 (was: assert.match(loading, /Loading artifact…/)):
  // 6.28899.6 cbaae0d6d-DDAoi368.js#Nr draws no loading pane while no artifact is shown; the root collapses with `go`.
  assert.match(loading, /data-testid="chat-artifact-panel" class="absolute opacity-0 w-0 h-0 overflow-hidden pointer-events-none"/);
  assert.doesNotMatch(loading, /Loading artifact…/);
  assert.doesNotMatch(loading, /role="region"/, 'fr has no region until the artifact is there');
});

test('main.jsx hands the panel the switcher’s selection', () => {
  assert.match(local('src/main.jsx'), /onSelect=\{\(id\) => setChatArtifact\(\{ threadId: current, id, version: null \}\)\}/);
});
