// Server rendering of the Preview pane (src/source-preview-pane.jsx) in each state it can paint first.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';

let server, P;
before(async () => {
  server = await createServer({ configFile: false, root: path.resolve(import.meta.dirname, '..'), plugins: [react()],
    server: { middlewareMode: true, hmr: false, ws: false, watch: null }, appType: 'custom', logLevel: 'error' });
  P = await server.ssrLoadModule('/src/source-preview-pane.jsx');
});
after(() => server?.close());

const base = { sessionId: 't1', cwd: '/work', url: '', title: '', loading: false, error: null, hasPage: false, canGoBack: false, canGoForward: false, devtools: false,
  viewport: { preset: 'responsive', width: null, height: null, colorScheme: 'system', setByAgent: false }, hostId: null, servers: [], consoleErrors: 0,
  launch: { exists: false, error: null, problems: [], configs: [], autoVerify: true } };
const render = (state, props = {}) => renderToStaticMarkup(React.createElement(P.SourcePreviewPane, { sessionId: 't1', desktop: null, initialState: state, ...props }));

test('header: Dev servers and Browser settings (6.28899.6 cadf264af#C), the URL field and the navigation group', () => {
  const html = render(base, { onAttachScreenshot: () => {}, onAskAgent: () => {} });
  assert.match(html, /<aside class="source-file-panel detail-panel spv-pane" aria-label="Browser" data-preview-surface="start">/);
  assert.match(html, /aria-label="Browser settings"/);
  assert.match(html, /aria-label="Dev servers"/);
  assert.match(html, /aria-label="Page URL"/);
  assert.match(html, /role="group" aria-label="Navigation"/);
  for (const label of ['Back', 'Forward', 'Reload']) assert.match(html, new RegExp(`aria-label="${label}"`));
  assert.doesNotMatch(html, /cursor:\s*pointer/);
});

test('cf580efe9 Xr: the Dev servers trigger hides with no server to list and no Add server', () => {
  assert.doesNotMatch(render(base), /aria-label="Dev servers"/, 'no launch.json, nothing running, the agent cannot be asked');
  assert.match(render(base), /aria-label="Browser settings"/);
  const configured = { ...base, launch: { ...base.launch, exists: true, configs: [{ name: 'web', port: 5173, url: 'http://localhost:5173', attach: false }] } };
  assert.match(render(configured), /aria-label="Dev servers"/, 'a configured server keeps it');
  assert.match(render(base, { onAskAgent: () => {} }), /aria-label="Dev servers"/, 'Add server keeps it');
});

test('cf580efe9 gr: without a launch.json the start page is the Globe, Browse with, and the Detect dev server link', () => {
  const html = render(base, { onAskAgent: () => {} });
  assert.match(html, /data-preview-start="empty"/);
  assert.match(html, /<div role="status" class="flex h-full w-full items-center justify-center overflow-y-auto p-lg">/);
  assert.match(html, /class="flex w-full max-w-\[420px\] flex-col items-center gap-md text-center"/);
  assert.match(html, /<p class="m-0 max-w-\[36ch\] text-body text-primary">Browse with \S+<\/p>/);
  assert.match(html, /<p class="m-0 max-w-\[44ch\] text-footnote text-muted">Type a URL or ask \S+ to open a site\. \S+ can read, click, and type\.<\/p>/);
  // W14-code r5 cleanup css5-settings-button-replica: shared-frame CdsButton (cf580efe9 :853 g ghost xxs → data-cds-ghost, data-step="1").
  assert.match(html, /<span>Preview your app instead\?<\/span><button type="button" data-cds="Button" data-cds-ghost="" data-step="1"[^>]*>(?:(?!<\/button>).)*<span class="inline-flex min-w-0 items-center gap-1 ">Detect dev server<\/span><\/button>/);
  assert.doesNotMatch(html, /Ask DeepSeek|Preview your app<|data-variant="primary"[^>]*>Detect/);
  // Si t.length === 0: a launch.json with no configurations is the same start page ("Use this" appends to it); one
  // that doesn't parse keeps the list view with its error.
  const empty = render({ ...base, launch: { ...base.launch, exists: true } }, { onAskAgent: () => {} });
  assert.match(empty, /data-preview-start="empty"/);
  assert.match(empty, /Detect dev server/);
  const broken = render({ ...base, launch: { ...base.launch, exists: true, error: 'Unexpected token' } });
  assert.match(broken, /data-preview-start="servers"/);
  assert.match(broken, /Unexpected token/);
  const noAgent = render(base);
  assert.match(noAgent, /Browse with/);
  assert.doesNotMatch(noAgent, /Preview your app instead\?|Detect dev server/, 'the link needs an agent to ask');
});

// B39 (cf580efe9 Si pn = cf550b864 c): the New session page's browser ("home:<folder>") has no session, so no agent:
// "Browse the web" / "Type a URL to open a site.", no Detect dev server, and Browser tools off doesn't replace it.
test('cf580efe9 Si pn: the New session page browser says Browse the web', () => {
  const landing = { ...base, sessionId: 'home:/work' };
  const html = render(landing, { sessionId: 'home:/work' });
  assert.match(html, /data-preview-start="empty"/);
  assert.match(html, /<p class="m-0 max-w-\[36ch\] text-body text-primary">Browse the web<\/p>/);
  assert.match(html, /<p class="m-0 max-w-\[44ch\] text-footnote text-muted">Type a URL to open a site\.<\/p>/);
  assert.doesNotMatch(html, /Browse with|Detect dev server/);
  assert.match(html, /aria-label="Page URL"/);
  const off = render(landing, { sessionId: 'home:/work', agentUsesPreview: false });
  assert.match(off, /Browse the web/);
  assert.doesNotMatch(off, /data-preview-start="setting-off"/);
  assert.equal(P.isLandingPreview('home:/work'), true);
  assert.equal(P.isLandingPreview('t1'), false);
});

test('cf580efe9 Or setting-off: the preview setting off shows Browser tools are turned off with Turn on', () => {
  const html = render(base, { agentUsesPreview: false, onTurnOnAgentPreview: () => {} });
  assert.match(html, /data-preview-start="setting-off"/);
  // w12b TPT-8 / panes-07 (6.28899.6 fix2): cc0a875c8-DDCwgnzc.js#u — the grid shell, the [data-pane-placeholder] column
  // (--placeholder-pad, before/after spacers) and the role=status content column.
  assert.match(html, /<div class="grid h-full min-h-0 grid-cols-1 grid-rows-1 rounded-\[inherit\] [^"]*"><div data-pane-placeholder="" class="col-start-1 row-start-1 flex flex-col overflow-x-hidden overflow-y-auto scroll-py-2 px-lg text-center outline-none focus-visible:isolate before:min-h-2 before:flex-\[1_1_var\(--placeholder-pad\)\] after:min-h-2 after:flex-\[1_1_var\(--placeholder-pad\)\]" style="--placeholder-pad:var\(--cds-pad-lg\)"><div role="status" class="flex flex-col items-center gap-md">/);
  assert.match(html, /<p class="max-w-\[36ch\] text-pretty break-words text-body text-primary">Browser tools are turned off<\/p>/);
  assert.match(html, /<p class="max-w-\[36ch\] text-pretty break-words text-footnote text-muted-as-secondary">They let /);
  assert.match(html, /They let \S+ start your dev server and open pages here\./);
  assert.match(html, /<button type="button" data-cds="Button" class="[^"]*"><span aria-hidden="true" class="[^"]*"><span data-cds-part="paint" class="[^"]* bg-fill-secondary [^"]*"><\/span><\/span><span class="inline-flex min-w-0 items-center gap-1 ">Turn on Browser tools<\/span><\/button>/);
  const configured = { ...base, launch: { ...base.launch, exists: true, configs: [{ name: 'web', port: 5173, url: 'http://localhost:5173', attach: false }] } };
  assert.match(render(configured, { agentUsesPreview: false }), /data-preview-start="setting-off"/);
});

test('cf580efe9 fr / dr: detected servers, a blocked one, the save error and Back to browsing', () => {
  const candidates = [
    { name: 'dev', runtimeExecutable: 'pnpm', runtimeArgs: ['run', 'dev'], port: 5173, framework: 'vite', validation: { status: 'ok' } },
    { name: 'start', runtimeExecutable: 'bun', runtimeArgs: ['run', 'start'], port: 3000, framework: 'unknown', validation: { status: 'blocked', reason: 'runner-not-allowed' } },
  ];
  const html = renderToStaticMarkup(React.createElement(P.PreviewServerDetection, { candidates, busy: false, addError: 'name-exists', onUse() {}, onBack() {} }));
  assert.match(html, /Dev server detected\. This command runs in your shell when the preview starts\./);
  assert.match(html, /class="flex w-full max-w-\[420px\] flex-col gap-1\.25"/);
  assert.match(html, /<div class="text-footnote text-muted">Vite · port 5173<\/div><code class="block break-words text-code text-primary select-all">pnpm run dev<\/code>/);
  assert.match(html, /<div class="text-footnote text-muted">port 3000<\/div><code class="block truncate text-code text-primary">bun run start<\/code><div class="mt-\[2px\] text-footnote text-danger">Runner isn’t a recognized package manager<\/div>/);
  assert.equal(html.match(/>Use this</g)?.length, 1, 'only the usable candidate has Use this');
  assert.match(html, /<p role="alert" class="text-footnote text-danger">A server with this name already exists in \.claude\/launch\.json\.<\/p>/);
  assert.match(html, /Your choice is saved to \.claude\/launch\.json in this project\./);
  assert.match(html, /<button type="button" class="group inline-flex items-center gap-0\.75 border-0 bg-transparent p-0 text-footnote text-muted">.*Back to browsing<\/span><\/button>/);
  const busy = renderToStaticMarkup(React.createElement(P.PreviewServerDetection, { candidates, busy: true, addError: null, onUse() {}, onBack() {} }));
  assert.match(busy, /<button type="button" disabled="" data-cds="Button" class="[^"]*">(?:(?!<\/button>).)* bg-fill-secondary (?:(?!<\/button>).)*<span class="inline-flex min-w-0 items-center gap-1 ">Use this<\/span><\/button>/);
  assert.doesNotMatch(busy, /role="alert"/);
  const prompt = renderToStaticMarkup(React.createElement(P.PreviewStartPrompt, { onSetUp() {}, detectionActive: true, detection: 'DETECTION' }));
  assert.doesNotMatch(prompt, /Browse with|Detect dev server/, 'detectionActive replaces the prompt');
  assert.match(prompt, /DETECTION/);
});

test('configured servers list with Run / Stop and the launch.json hint', () => {
  const html = render({ ...base, launch: { ...base.launch, exists: true, configs: [{ name: 'web', port: 5173, url: 'http://localhost:5173', attach: false }, { name: 'api', port: 8080, url: 'http://localhost:8080', attach: false }] },
    servers: [{ name: 'api', port: 8080, url: 'http://localhost:8080', status: 'running', error: null }] });
  assert.match(html, /data-preview-start="servers"/);
  assert.match(html, /aria-label="Run web"/);
  assert.match(html, /aria-label="Stop api"/);
  assert.match(html, /:5173/);
  assert.match(html, /Open a server to preview your app, or enter a URL\./);
  assert.match(html, /Edit this list in \.claude\/launch\.json\./);
});

test('a page: the URL shows host and path, the skip link explains F6, the start page is gone', () => {
  const html = render({ ...base, hasPage: true, url: 'http://localhost:5173/about?x=1', title: 'App', canGoBack: true, viewport: { ...base.viewport, preset: 'mobile', width: 375, height: 812 } });
  assert.match(html, /data-preview-surface="page"/);
  assert.match(html, /aria-label="Page URL"/);
  // 3.6556.2 cf550b864-hZr1-4Cn: `t("span",{className:"text-primary",children:Q.host}),Q.suffix&&t("span",
  // {className:"text-muted-as-secondary",children:Q.suffix})` (2.42304.0 used text-muted).
  assert.match(html, /<span class="text-primary">localhost:5173<\/span><span class="text-muted-as-secondary">\/about\?x=1<\/span>/);
  assert.match(html, /press F6 or Ctrl\+F6 to move back out/);
  assert.match(html, /Mobile · 375 × 812/);
  assert.doesNotMatch(html, /data-preview-start/);
});

test('a load failure, and a page another pane shows (an empty viewport, no notice — as 2.2553.1)', () => {
  const failed = render({ ...base, hasPage: true, url: 'http://localhost:3000/', error: { code: '-102', description: 'ERR_CONNECTION_REFUSED', url: 'http://localhost:3000/' } });
  // W14-code r4 r4pa-c04 (E95): the failure is the main process's data: error page inside the tab (3.6556.2 jPKPzV-P
  // Idi / Pdi, preview-service.cjs previewErrorPage), so the pane shows the page surface; the host overlay
  // (.spv-error, Restart {serverName} / Reload) is gone.
  assert.match(failed, /data-preview-surface="page"/);
  assert.doesNotMatch(failed, /spv-error|Couldn’t load this preview|Nothing is answering|data-preview-restart/);
  const elsewhere = render({ ...base, hasPage: true, url: 'http://localhost:3000/', hostId: 'another-pane' });
  assert.match(elsewhere, /data-preview-surface="page"/);
  assert.match(elsewhere, /<span class="text-primary">localhost:3000<\/span>/, 'the header still drives the shared page');
  assert.doesNotMatch(elsewhere, /another pane|Show here|data-preview-start/);
});

test('the loading state before main answers', () => {
  const html = render(null);
  assert.match(html, /data-preview-surface="loading"/);
  assert.match(html, /aria-label="Loading preview"/);
});

test('header: Select element follows navigation and needs a page and a composer', () => {
  const page = { ...base, hasPage: true, url: 'http://localhost:5173/' };
  const html = render(page, { onAttachElement: () => {} });
  assert.match(html, /aria-label="Select element"/);
  assert.ok(html.indexOf('aria-label="Forward"') < html.indexOf('aria-label="Select element"'));
  // W14-code r6 R6DC-02: the button is CdsButton now, whose class list names aria-disabled / data-[disabled] variants.
  assert.doesNotMatch(html.match(/<button[^>]*aria-label="Select element"[^>]*>/)[0], / disabled=""/);
  assert.match(render(page).match(/<button[^>]*aria-label="Select element"[^>]*>/)[0], /disabled=""/);
  assert.match(render(base, { onAttachElement: () => {} }).match(/<button[^>]*aria-label="Select element"[^>]*>/)[0], /disabled=""/);
});

test('current sketch host renders the 3.6556.2 canvas, the tool/shape/color/width toolbar and the host actions', async () => {
  const S = await server.ssrLoadModule('/src/source-preview-sketch.jsx');
  const html = renderToStaticMarkup(React.createElement(S.SourcePreviewSketch, { backdrop: null, onCancel() {}, onAttach() {} }));
  // 3.6556.2 c23255574-B0Bkz_WU toolbar: `role:"group","aria-label":kt,"data-sketch-tools":!0` holds Pen, the Shapes
  // menu (`i(Oe,{label:At,current:Lt,…pinnedOpen:I==="shape"…})`) and Text; Ink color and Line width are menus too
  // (`pinnedOpen:I==="color"` / `I==="width"`), so Line/Arrow/Rectangle/Ellipse and the swatches only render in their
  // popups and the triggers carry the current pick as aria-description.
  assert.match(html, /role="group" aria-label="Annotation tool" data-sketch-tools="true"/);
  for (const label of ['Pen', 'Text', 'Close']) assert.match(html, new RegExp(`<button[^>]*aria-label="${label}"`));
  assert.match(html, /<button[^>]*aria-pressed="true" aria-label="Pen"/);
  assert.match(html, /aria-label="Shapes" aria-description="Rectangle"[^>]*aria-haspopup="menu"/);
  assert.match(html, /aria-label="Ink color" aria-description="Red"[^>]*aria-haspopup="menu"/);
  assert.match(html, /aria-label="Line width" aria-description="Medium"[^>]*aria-haspopup="menu"/);
  for (const label of ['Line', 'Arrow', 'Rectangle', 'Ellipse', 'Red', 'Blue', 'Green', 'Black', 'White']) assert.doesNotMatch(html, new RegExp(`aria-label="${label}"`), `${label} is a menu item`);
  // `let it=T||ue||E` (can clear / undo / redo): with nothing drawn the Undo/Redo/Clear all group is not rendered.
  for (const label of ['Undo', 'Redo', 'Clear all']) assert.doesNotMatch(html, new RegExp(`aria-label="${label}"`), `${label} waits for a mark`);
  assert.match(html, /aria-label="Sketch canvas"/);
  // w11-sweep-rest: the panel is view-tabs' CdsSurface (shared-frame cg): `b("div",{ref:t,"data-cds":"Surface",
  // "data-surface":i,...a,className:c,style:l,…})`, style `{...sg(eg[i]),...o}` with the --cds-focus-shadow pair.
  assert.match(html, /data-cds="Surface" data-surface="panel" data-layout="full" class="rounded-card bg-surface-2 shadow-panel-sm/);
  assert.match(html, /style="--cds-page-bg:var\(--cds-surface-2\);--cds-focus-shadow:inset 0 0 0 1px var\(--cds-page-bg\)[^"]*;--cds-focus-shadow-danger:/);
  // Close is `i(p,{variant:"ghost",iconOnly:!0,icon:"X","aria-label":Kt,onClick:G})`, no text child.
  assert.doesNotMatch(html, />Close</);
  // cda4f50bb-BYPh13KQ: `n(re,{variant:"primary",disabled:Y,onClick:ht,children:q})`, q "Add to chat", disabled with
  // "Nothing to add yet" until there is a mark.
  assert.match(html, /<button type="button" disabled=""[^>]*>(?:(?!<\/button>).)*>Add to chat<\/span><\/button><span id="[^"]+" hidden="" data-cds-disabled-reason="">Nothing to add yet<\/span>/);
});

test('cf580efe9 yr: the start failure card — Warning, title, the meta and last-line chip, Copy and Try again', () => {
  const failed = { ...base, launch: { ...base.launch, exists: true, configs: [{ name: 'web', port: 5173, url: 'http://localhost:5173', attach: false }] },
    servers: [{ name: 'web', port: 5173, url: 'http://localhost:5173', status: 'failed', error: { code: 'timeout', message: 'x' } }] };
  const html = render(failed);
  assert.match(html, /data-preview-surface="failed"/);
  assert.match(html, /<div role="status" class="flex h-full w-full items-center justify-center overflow-y-auto p-lg"><div class="flex w-full max-w-\[400px\] flex-col items-center gap-md text-center">/);
  assert.match(html, /class="text-disabled"/);
  assert.match(html, /<p class="m-0 text-body text-primary">Dev server failed to start<\/p>/);
  assert.match(html, /<div class="flex w-full min-w-0 items-center gap-\[4px\] rounded bg-alpha-1 py-xs pl-md pr-xs text-left"><span class="min-w-0 flex-1 truncate text-code text-muted"><span class="font-sans text-footnote text-muted">Error details were sent to \S+ · <\/span>The dev server didn’t answer in time\.<\/span>/,
    'the agent\'s own preview_start failed: the meta, then the last line');
  assert.match(html, /aria-label="Copy error log"/);
  assert.match(html, /<button type="button" data-cds="Button" class="[^"]*" data-preview-start-retry="">(?:(?!<\/button>).)* bg-fill-secondary (?:(?!<\/button>).)*<span class="inline-flex min-w-0 items-center gap-1 ">Try again<\/span>/);
  // cf580efe9 :955-963: the copy chip is a size base ghost iconOnly g with className shrink-0.
  assert.match(html, /<button type="button" data-cds="Button" data-cds-icon-only="" data-cds-ghost="" class="[^"]* shrink-0" aria-label="Copy error log"/);
  assert.doesNotMatch(html, /data-variant="primary"|Ask DeepSeek/);
  const held = render({ ...failed, servers: [{ ...failed.servers[0], error: { code: 'port-held', heldPort: 5173, message: 'x' } }] });
  assert.match(held, /<p class="m-0 text-footnote text-muted">Port 5173 is already in use by a dev server in another session\. Stop that server, then try again\.<\/p>/);
  assert.doesNotMatch(held, /Copy error log/, 'no chip for a held port');
});

test('cf580efe9 mr: the stopped card (name row, Restart, caption) and its nameless fallback', () => {
  const stopped = { ...base, hasPage: true, url: 'http://localhost:5173/', servers: [{ name: 'web', port: 5173, url: 'http://localhost:5173', status: 'stopped' }] };
  const html = render(stopped);
  assert.match(html, /data-preview-surface="stopped"/);
  // 2.42304.0 cf580efe9-b-DCvKJg Mr: logical insets and text-muted-as-secondary (no prior-snapshot pl-/pr- utilities).
  assert.match(html, /<div class="flex items-center gap-sm rounded bg-alpha-1 py-md ps-\[9px\] pe-md">/);
  assert.doesNotMatch(html, /pl-\[9px\]|text-muted">Stopped/);
  assert.match(html, /<span class="min-w-0 flex-1 truncate text-body text-secondary">web<\/span><span class="shrink-0 text-footnote text-muted-as-secondary">Stopped<\/span>/);
  assert.match(html, /<button type="button" data-cds="Button" data-step="1" class="[^"]* shrink-0" aria-label="Restart web">(?:(?!<\/button>).)* bg-fill-secondary /);
  assert.match(html, /<p class="m-0 text-center text-caption text-muted-as-secondary">The dev server stopped\. Restart it, or close the preview\.<\/p>/);
  assert.doesNotMatch(html, /Show start page/);
  const nameless = renderToStaticMarkup(React.createElement(P.PreviewStoppedCard, { serverLabel: '', onClose() {} }));
  assert.match(nameless, />Preview server stopped</);
  // panes-07 (6.28899.6 fix2): cf580efe9-CNaaXue_.js CzCebFlixl.
  assert.match(nameless, /Close and reopen the Browser to start it again\./);
  assert.match(nameless, /<span class="inline-flex min-w-0 items-center gap-1 ">Close<\/span>/);
});

test('cf580efe9 ri: the restored frame — grayscale image, backdrop, the stopped card on a panel with Show start page', () => {
  const html = renderToStaticMarkup(React.createElement(P.PreviewLastFrame, { jpegBase64: 'AAAA', serverLabel: 'web', onRestart() {}, onDismiss() {} }));
  assert.match(html, /data-testid="preview-last-frame"/);
  assert.match(html, /<img src="data:image\/jpeg;base64,AAAA" alt="The last page this preview showed before the app closed" draggable="false" class="pointer-events-none absolute inset-0 h-full w-full select-none object-cover object-top opacity-60 grayscale"\/>/);
  assert.match(html, /<div aria-hidden="true" class="absolute inset-0 bg-backdrop"><\/div>/);
  assert.match(html, /class="flex w-full max-w-\[400px\] flex-col gap-sm rounded-card bg-surface-panel p-lg shadow-popover pb-md"/);
  assert.match(html, /Showing the page from before the app closed\./);
  assert.match(html, /<button type="button" data-cds="Button" data-cds-ghost="" data-size="xs" class="[^"]* self-center">(?:(?!<\/button>).)*<span class="inline-flex min-w-0 items-center gap-1 ">Show start page<\/span>/);
  // The pane paints nothing for it until the frame is read (Pi loading).
  const pane = render({ ...base, lastFrame: { configName: 'web', savedAt: 1 } });
  assert.match(pane, /data-preview-surface="restored"/);
  assert.doesNotMatch(pane, /data-preview-start=|preview-last-frame/);
});

test('cf580efe9 bi / Or: a server the agent starts shows Setting up preview with its running tool', () => {
  const starting = { ...base, launch: { ...base.launch, exists: true, configs: [{ name: 'web', port: 5173, url: 'http://localhost:5173', attach: false }] },
    servers: [{ name: 'web', port: 5173, url: 'http://localhost:5173', status: 'starting' }] };
  const html = render(starting);
  assert.match(html, /data-preview-surface="starting"/);
  assert.match(html, /<div role="status" class="flex items-center gap-xs text-body text-secondary">.*<span>Setting up preview<\/span>/);
  assert.doesNotMatch(html, /data-preview-start="servers"/, 'the list is replaced');
  assert.match(render(starting, { runningToolLabel: 'Starting preview web' }), /<span>Starting preview web<\/span>/);
});

// W14-code r5 cleanup css5-settings-button-replica (cf580efe9 :3257-3270 server action, :3382-3389 See all): both are the
// shared-frame CdsButton with the official class lists; the host .spv-server-action / .spv-see-all restatements are gone.
test('cf580efe9 ServerList: the row action and See all are CdsButtons with the official classes', () => {
  const configs = Array.from({ length: 6 }, (_, i) => ({ name: `s${i}`, port: 3000 + i, url: `http://localhost:${3000 + i}`, attach: false }));
  const html = render({ ...base, launch: { ...base.launch, exists: true, configs } });
  const actions = html.match(/<button type="button" data-cds="Button" data-cds-icon-only="" data-size="sm" class="[^"]* min-w-8 shrink-0" aria-label="[^"]+"/g) ?? [];
  assert.equal(actions.length, 5, 'five visible rows, one sm iconOnly action each');
  assert.match(html, /<button type="button" data-cds="Button" data-cds-ghost="" data-step="1" class="[^"]* w-full text-muted hover:text-primary">(?:(?!<\/button>).)*>See all<\/span><\/button>/);
  assert.doesNotMatch(html, /spv-server-action|spv-see-all/);
});

// W14-code r6 r6pa-05: the server list is 3.6556.2 cf580efe9 pa / fa in their own class strings (no .spv-* restatement);
// css6-preview-focus-sentinel: the keyboard entry is the sr-only data-preview-focus-sentinel block before the viewport.
test('cf580efe9 pa / fa: the server rows, the :port detail and the captions are the official class strings', async () => {
  const fs = await import('node:fs');
  const official = fs.readFileSync(path.resolve(import.meta.dirname, '../../reference/snapshots/claude-3.6556.2-20261025-192807/ion-dist/assets/v1/cf580efe9-BFcQCjF9.js'), 'utf8');
  for (const piece of ['v=`shrink-0 ${_?"text-secondary-control":"text-secondary"}`', 'b=`min-w-0 flex-1 truncate text-body ${_?"text-secondary-control":"text-secondary"}`',
    'className:"shrink-0 text-footnote text-muted-as-secondary tabular-nums",children:t.detail',
    'T=`flex items-center gap-sm border-b py-md ps-[9px] pe-md last:border-b-0 focus-visible:outline-1 focus-visible:-outline-offset-1 focus-visible:outline-fill-accent ${_?"hover:bg-alpha-2 has-[:focus-visible]:bg-alpha-2":""}`',
    'className:"flex w-full flex-col rounded border max-h-[min(60vh,480px)] overflow-y-auto"', 'className:"m-0 max-w-[48ch] text-center text-footnote text-muted-as-secondary"',
    'className:"flex min-w-0 flex-1 items-center gap-sm border-0 bg-transparent p-0 text-start outline-none hide-focus-ring"',
    '"data-preview-focus-sentinel":"",className:"sr-only focus:not-sr-only focus:block focus:w-full focus:shrink-0 focus:bg-alpha-2 focus:text-start focus:text-caption focus:text-primary focus:shadow-focus"'])
    assert.ok(official.includes(piece), piece);
  const html = render({ ...base, launch: { ...base.launch, exists: true, configs: [{ name: 'web', port: 5173, url: 'http://localhost:5173', attach: false }, { name: 'api', port: 8080, url: 'http://localhost:8080', attach: false }] },
    servers: [{ name: 'api', port: 8080, url: 'http://localhost:8080', status: 'running', error: null }] });
  assert.match(html, /<div class="absolute inset-0" data-preview-start="servers"><div class="h-full w-full overflow-y-auto"><div class="flex min-h-full w-full flex-col items-center gap-lg p-lg"><div class="flex w-full flex-1 items-center justify-center"><div class="flex min-w-\[min\(400px,75%\)\] flex-col gap-sm">/);
  assert.match(html, /<ul role="list" class="flex w-full flex-col rounded border max-h-\[min\(60vh,480px\)\] overflow-y-auto" aria-label="Servers">/);
  // web is not running: secondary icon / name, no Open button; api runs: its row is the Open button, secondary-control.
  assert.match(html, /<li tabindex="-1" data-status="[^"]*" class="flex items-center gap-sm border-b py-md ps-\[9px\] pe-md last:border-b-0 focus-visible:outline-1 focus-visible:-outline-offset-1 focus-visible:outline-fill-accent "><span [^>]*class="shrink-0 text-secondary"[^>]*>[^<]*<\/span><span class="min-w-0 flex-1 truncate text-body text-secondary">web<\/span><span class="shrink-0 text-footnote text-muted-as-secondary tabular-nums">:5173<\/span>/);
  assert.match(html, /hover:bg-alpha-2 has-\[:focus-visible\]:bg-alpha-2"><button type="button" aria-label="Open api" class="flex min-w-0 flex-1 items-center gap-sm border-0 bg-transparent p-0 text-start outline-none hide-focus-ring"><span [^>]*class="shrink-0 text-secondary-control"[^>]*>[^<]*<\/span><span class="min-w-0 flex-1 truncate text-body text-secondary-control">api<\/span>/);
  assert.equal((html.match(/<p class="m-0 max-w-\[48ch\] text-center text-footnote text-muted-as-secondary">/g) || []).length, 2);
  assert.doesNotMatch(html, /spv-start-servers|spv-servers|spv-server|spv-start-caption/);
  const css = fs.readFileSync(path.resolve(import.meta.dirname, '../src/source-preview-pane.css'), 'utf8').replace(/\/\*[^]*?\*\//g, '');
  assert.doesNotMatch(css, /\.spv-start-servers|\.spv-servers|\.spv-server|\.spv-start-caption|\.spv-skip/);
});

test('cf580efe9 c: the preview focus sentinel is an sr-only block before the viewport, with the 6.28899.6 Browser page copy', () => {
  const html = render({ ...base, hasPage: true, url: 'http://localhost:5173/' });
  assert.match(html, /<button type="button" data-preview-focus-sentinel="" class="sr-only focus:not-sr-only focus:block focus:w-full focus:shrink-0 focus:bg-alpha-2 focus:text-start focus:text-caption focus:text-primary focus:shadow-focus">Browser page — press Enter to move into it\. Inside, press F6 or Ctrl\+F6 to move back out\.<\/button><div class="spv-body">/);
  assert.doesNotMatch(html, /spv-skip/);
});
