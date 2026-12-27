import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import { ionSource } from '../scripts/official-3.6556.2.mjs';
import { ionSource as ionSource4 } from '../scripts/official-4.16336.0.mjs';

// w13-chatfn-artifacts (research/w13-chatfn.md A3–A5, chatfn-27/28/31): the transcript chip, the artifact panel and the
// library's Chat items, rendered with react-dom/server under Vite SSR. Official chunks are read as text, never executed.
const app = path.resolve(import.meta.dirname, '..');
const official = (prefix) => fs.readFileSync(path.join(ionSource, fs.readdirSync(ionSource).find((name) => name.startsWith(prefix) && name.endsWith('.js'))), 'utf8');
const local = (rel) => fs.readFileSync(path.join(app, rel), 'utf8');
const h = React.createElement;

// The panel's cds-core parts and the 4.16336.0 library graph touch `document` when they evaluate (the stub
// tests/narrow-layout-session-fixes.test.mjs uses for the same session / editor vendors).
globalThis.document ??= { cookie: '', body: { nodeType: 1, style: {} }, head: { appendChild() {}, querySelector: () => null },
  documentElement: { dataset: {}, style: {}, getAttribute: () => null, hasAttribute: () => false, querySelector: () => null, appendChild() {} }, createElement: () => ({ setAttribute() {}, appendChild() {}, remove() {}, style: {} }),
  querySelector: () => null, querySelectorAll: () => [], getElementById: () => null, addEventListener() {}, removeEventListener() {} };
globalThis.window ??= { navigator: { userAgent: 'Mozilla/5.0 (Macintosh)' }, location: { pathname: '/', search: '', hash: '', href: 'app://local/' },
  addEventListener() {}, removeEventListener() {},
  matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }) };
globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
// The host body's markdown preview (source-chat-markdown → chat-renderer-v4 ca129fbf3) builds hast-util-from-dom's
// DOMParser at load, and its Code view measures the root font size on a probe element it later removes (transcript-rows
// Oo / ko); same stand-ins as tests/chat-renderer-v4.test.mjs.
globalThis.DOMParser ??= class { parseFromString() { throw Error('DOMParser.parseFromString used'); } };
globalThis.getComputedStyle ??= () => ({ lineHeight: '20px' });

let server, i18n, panel, gen;
before(async () => {
  server = await createServer({ configFile: false, root: app, plugins: [react()],
    server: { middlewareMode: true, hmr: false, ws: false, watch: null }, appType: 'custom', logLevel: 'error' });
  i18n = await server.ssrLoadModule('/electron/i18n/index.mjs');
  i18n.setLocale('en-US');
  // The generated header's useIsDesktopApp (shared-0 FH) is the frame graph's boundary; main.jsx installs it through
  // frame-sidebar-host.jsx (`options.platform === live.platform`, "mac" here), as tests/chat-artifact-panel-v4.test.mjs.
  const frame = await server.ssrLoadModule('/src/frame-sidebar-adapter.mjs');
  frame.installFrameSidebarHost({ useIsDesktopApp: (options) => (options?.platform ? options.platform === 'mac' : true) });
  panel = await server.ssrLoadModule('/src/source-chat-artifact-panel.jsx');
  // library-pages-r1-01: the library host mounts the 4.16336.0 graph (was the 3.6556.2 artifact-library).
  gen = await server.ssrLoadModule('/src/generated/artifact-library-v4/index.mjs');
});
after(() => server?.close());

const pending = () => new Promise(() => {});
const artifact = (patch = {}) => ({ threadId: 't1', id: 'report', key: 'chat:t1:report', title: 'Quarterly report', type: 'text/markdown', extension: 'md',
  starred: false, version: 2, shown: 2, versions: [{ n: 1, command: 'create' }, { n: 2, command: 'update' }], content: '# Hello', inProject: false, ...patch });
const CHIP_CLASS = 'my-3 w-full border-0.5 rounded-[var(--msg-block-radius,0.5rem)] overflow-hidden font-sans flex items-center gap-2 px-3 py-2.5 text-start hover:bg-surface-0 transition-colors compact:my-1.5 compact:px-2 compact:py-1.5';

// w13-close-chat-messages (chatui-artifact-inline review low 4): the chip is cc1aae219's Cowork chip — its click selects a
// Cowork artifact — and Chat rows draw the artifact block, so the panel module no longer carries a copy of it.
test('chip: cc1aae219’s "Created / Updated artifact: {id}" chip is the Cowork one; the host keeps no dead copy', () => {
  const cc1 = official('cc1aae219-');
  assert.ok(cc1.includes(`className:"${CHIP_CLASS}"`), 'the official chip classes');
  assert.ok(cc1.includes('type:"SELECT_COWORK_ARTIFACT",id:u,opener:"chip"'), 'the chip opens a Cowork artifact');
  assert.equal(panel.ChatArtifactToolCard, undefined);
  assert.doesNotMatch(local('src/source-chat-artifact-panel.jsx'), /ChatArtifactToolCard|data-testid="chat-artifact-card"/);
  assert.doesNotMatch(local('src/main.jsx'), /ChatArtifactToolCard/);
});

// U-ALL-FIX-1126 Q16 (lane artifact-panel): the header is now the generated 4.16336.0 cbaae0d6d Sr
// (src/generated/chat-artifact-panel-v4, tests/chat-artifact-panel-v4.test.mjs) inside ArtifactDetail fr's region and body
// wrappers. Was: the 3.6 stop-gap — a <section> with the ca2ef848d file-detail classes, a host <h2> title, a host
// `chat-artifact-panel-header … ps-3 pe-2` row, a host version menu, a `!rounded-lg` Copy split button and the
// `flex-1 min-h-0 bg-surface-3 overflow-auto` body; none of those is in the official 4.16336.0 pane.
test('panel: fr’s region and body classes, Sr’s Mac-app header row, v{n} · Latest, the Copy split button and Close; no title row', () => {
  const cba = fs.readFileSync(path.join(ionSource4, fs.readdirSync(ionSource4).find((name) => name.startsWith('cbaae0d6d-') && name.endsWith('.js'))), 'utf8');
  for (const copy of ['["bg-surface-3 flex h-full flex-col relative outline-none",Je]', 'className:"relative flex min-h-0 w-full flex-1 flex-col rounded-b"',
    'defaultMessage:"Artifact panel{title}",id:"+1j1W0j1Pv"', 'defaultMessage:"Switch artifact version, currently version {versionNum}"',
    '`v${e}`', 'children:"\\u00B7"', '"data-testid":"artifact-version-trigger"', 'defaultMessage:"Latest",id:"adThp5MDl0"', 'defaultMessage:"Copy options",id:"2kvXTlOKnF"', 'defaultMessage:"Close artifact",id:"92qI2JZM2l"'])
    assert.ok(cba.includes(copy), copy);
  const html = renderToStaticMarkup(h(panel.SourceChatArtifactPanel, { call: pending, threadId: 't1', artifactId: 'report', initialData: artifact() }));
  // web-live-482626c0a9 cbaae0d6d-C567Gs40.js#Ci: bg-ground + sr-only data-panel-heading (was: bg-surface-3 and no <h2>)
  assert.ok(html.startsWith('<div role="region" tabindex="-1" aria-label="Artifact panel: Quarterly report" data-testid="chat-artifact-panel" data-artifact-type="text/markdown" class="chat-artifact-panel own-scroll-layer-host bg-ground flex h-full flex-col relative outline-none relative after:pointer-events-none'), html.slice(0, 300));
  assert.match(html, /<h2 class="sr-only outline-none" tabindex="-1" data-panel-heading="">Artifact panel<\/h2>/);
  // web-live-482626c0a9 cbaae0d6d-C567Gs40.js#Xr: composed aria-label & text-secondary dot (was: currently version 2 & text-muted-as-secondary)
  assert.match(html, /aria-label="Switch artifact version, v2, Latest"/);
  assert.match(html, /data-testid="artifact-version-trigger"/);
  assert.match(html, />v2<span class="text-secondary">·<\/span>Latest</);
  assert.match(html, /<div data-pane-corner-row="" class="pe-2 ps-3 flex items-center justify-between gap-2 select-none shadow-\[0px_1px_0px_0px_theme\(colors\.border-300\)\] draggable" style="height:52px">/);
  assert.match(html, />Copy</);
  assert.match(html, /aria-label="Copy options"/, 'the split button’s menu half (cbaae0d6d menuLabel)');
  assert.doesNotMatch(html, /!rounded-lg/);
  assert.match(html, /aria-label="Close artifact"/);
  assert.match(html, /<div class="relative flex min-h-0 w-full flex-1 flex-col rounded-b" data-focus-region="artifact" data-focus-region-label="Quarterly report">/); // w13-chatui-artifact-inline: Jump to artifact (ca1d33d05 tn label)
  assert.doesNotMatch(html, /Publish artifact|Share artifact/);
  assert.doesNotMatch(html, /data-testid="chat-artifact-safety"/, 'the safety note is for HTML');
  const one = renderToStaticMarkup(h(panel.SourceChatArtifactPanel, { call: pending, threadId: 't1', artifactId: 'report', initialData: artifact({ versions: [{ n: 1 }], shown: 1, version: 1 }) }));
  assert.doesNotMatch(one, /artifact-version-trigger|Switch artifact version/, 'cbaae0d6d draws the version menu only past one version (a > 1)');
  const loading = renderToStaticMarkup(h(panel.SourceChatArtifactPanel, { call: pending, threadId: 't1', artifactId: 'report' }));
  // claude-6.28899.6-1to1 chat-24: cbaae0d6d-DDAoi368.js#Nr with K undefined: the root is `go` (hidden), no role /
  // tabIndex / aria-label, and no loading pane (its "Loading artifact" is only the rich sandbox cover).
  assert.ok(loading.startsWith('<div data-testid="chat-artifact-panel" class="absolute opacity-0 w-0 h-0 overflow-hidden pointer-events-none">'), loading.slice(0, 200));
  assert.doesNotMatch(loading, /Loading artifact/);
  assert.match(loading, /data-focus-region="artifact" data-focus-region-label="Artifact"/); // ca1d33d05 tn: no title → "Artifact" (07/fBlW5U3)
});

test('panel: HTML shows the A5 note and runs in the sandboxed frame; React / Mermaid stay code with a note', () => {
  const s7 = official('shared-7-');
  assert.ok(s7.includes('defaultMessage:"Artifacts are user-generated and may contain unverified or potentially unsafe content."'));
  const page = renderToStaticMarkup(h(panel.SourceChatArtifactPanel, { call: pending, threadId: 't1', artifactId: 'page', initialData: artifact({ id: 'page', type: 'text/html', extension: 'html', content: '<h1>x</h1>' }) }));
  assert.match(page, /data-testid="chat-artifact-safety">Artifacts are user-generated and may contain unverified or potentially unsafe content\.<\/p>/);
  assert.match(page, /data-file-preview="html"/);
  const viewer = local('src/source-file-viewer.jsx');
  const frame = /<iframe ref=\{iframe\}[^>]*>/.exec(viewer)?.[0] ?? '';
  assert.match(frame, /sandbox="allow-scripts"/);
  assert.doesNotMatch(frame, /allow-same-origin/);
  assert.match(local('electron/file-preview-frame.cjs'), /"connect-src 'none'"/, 'the frame’s scripts cannot fetch');
  assert.match(local('src/source-chat-artifact-panel.jsx'), /previewFrame=\{renderer\?\.kind === 'html' \? previewFrame : null\}/);
  const jsx = renderToStaticMarkup(h(panel.SourceChatArtifactPanel, { call: pending, threadId: 't1', artifactId: 'app', initialData: artifact({ id: 'app', type: 'application/vnd.ant.react', extension: 'tsx', content: 'export default () => <p/>' }) }));
  assert.match(jsx, /data-testid="chat-artifact-code-only">React artifacts are shown as code here\.<\/p>/);
  const chart = renderToStaticMarkup(h(panel.SourceChatArtifactPanel, { call: pending, threadId: 't1', artifactId: 'flow', initialData: artifact({ id: 'flow', type: 'application/vnd.ant.mermaid', extension: 'mermaid', content: 'graph TD; A-->B' }) }));
  assert.match(chart, /Mermaid diagrams are shown as code here\./);
});

test('library: a Chat item (source "chat", markdown text) draws c69e9937a’s text cover; the host opens it in the panel', () => {
  const item = { key: 'chat:t1:report', source: 'chat', title: 'Quarterly report', description: '', artifactType: 'text/markdown', previewText: '# Revenue grew',
    href: '/artifacts/local/chat%3At1%3Areport', icon: 'Note', updatedAtMs: Date.now() - 36e5, starred: false, onNavigate() {}, onToggleStar() {} };
  const html = renderToStaticMarkup(h(gen.ArtifactLibraryPage, { title: 'Artifacts', items: [item], isLoading: false, searchQuery: '', layout: 'grid',
    search: { value: '', onChange() {}, onClear() {}, placeholder: 'Search artifacts...', label: 'Search your artifacts' }, viewToggle: { value: 'grid', onChange() {} } }));
  assert.match(html, /data-gallery-card="chat:t1:report"/);
  assert.match(html, /aria-label="Quarterly report"/);
  // The cover is drawn lazily (on view); its Chat branch is the official one: a published artifact, or markdown /
  // text / code with previewText, draws the text cover (generated 4.16336.0 cff9648a4 `r.source === "chat" && et(r)`;
  // 3.6556.2 c69e9937a `Ot(r)` before library-pages-r1-01).
  const cards = local('src/generated/artifact-library-v4/cff9648a4-G8f3hGry.mjs');
  assert.ok(cards.includes('if (r.source === "chat" && et(r)) {'));
  assert.ok(cards.includes('preview: r.previewText,'));
  const library = local('src/source-artifact-library.jsx');
  assert.match(library, /source: record\.source === 'chat' \? 'chat' : 'cowork'/);
  assert.match(library, /selectedRecord\?\.source === 'chat' \? <SourceChatArtifactPanel key=\{selectedRecord\.key\}/);
});

test('main.jsx: the chip replaces an artifacts call’s row in a Chat, and the panel mounts beside the conversation', () => {
  const main = local('src/main.jsx');
  // was: assert.ok(main.includes('transcriptView).flatMap((row) => (mode === "chat" ? withArtifactChips([row]) : [row]));')) before multi-line formatting in main.jsx
  assert.match(main, /transcriptView,?\s*\)\s*\.flatMap\(\(row\) => \(mode === "chat" \? withArtifactChips\(\[row\]\) : \[row\]\)\)/);
  assert.match(main, /artifactChip && !artifactChip\.failed \? <SourceTranscriptRowBoundary sessionId=\{current\} item=\{item\} kind="row">/);
  // w13-chatui-artifact-inline: the row is the official artifact block (tests/w13-chat-artifact-card.test.mjs), opening the panel.
  assert.match(main, /<SourceChatArtifactCard rows=\{displayedItems\} index=\{index\} threadId=\{current\}/);
  assert.match(main, /mode === 'chat' && current && section === 'new' && chatArtifact\?\.threadId === current && <SourceChatArtifactPanel/);
  // U-ALL-FIX-1126 Q16: the header's CDS parts come with the generated cbaae0d6d Sr (cds-core shared graph); was: the host
  // imported CdsButton / CdsDropdown / CdsIcon / CdsSplitDropdownButton from ./cds-core.mjs for its stop-gap header.
  const panelSource = local('src/source-chat-artifact-panel.jsx');
  assert.match(panelSource, /import \{ ArtifactHeader, ARTIFACT_PANEL_FOCUS_RING \} from '\.\/generated\/chat-artifact-panel-v4\/index\.mjs';/);
  assert.doesNotMatch(panelSource, /from '\.\/cds-core\.mjs'/);
  assert.doesNotMatch(panelSource, /generated\/view-tabs/);
});
