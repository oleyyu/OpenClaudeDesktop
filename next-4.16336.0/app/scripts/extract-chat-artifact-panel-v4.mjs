// Chat artifact panel, 4.16336.0 (U-ALL-FIX-1126 Q16, lane artifact-panel): the pane header of cbaae0d6d ArtifactDetail
// (fr, export ArtifactDetail), cut from the frozen 4.16336.0 snapshot into src/generated/chat-artifact-panel-v4.
//
//   cbaae0d6d-BUmgN0PM  Sr  ArtifactHeader  The header ArtifactDetail draws as its first child (`r(Sr, { conversationUuid,
//                           versionCount, selectedVersion, artifact, canRenderNormal, canOnlyRenderRaw,
//                           canOnlyRenderNormal, viewing, setViewing, showRaw, canRefresh, … handleVersionSelect })`):
//                           the artifact switcher kn (ListBullet trigger "Switch between artifacts", the
//                           animate-artifact-list-row popover), the Preview / Code SegmentedControl ("Artifact view"),
//                           the version menu ("v{n} · Latest", "Switch artifact version, currently version {versionNum}",
//                           radio items "Version {versionNum}"), Refresh, the Copy SplitDropdownButton ("Copy options":
//                           Copy with citations / Copy as image / Copy to project / Download as {fileType} / Download as
//                           PDF), Close ("Close artifact"), and under 480px of header the "More options for artifact"
//                           menu instead (Nr). The row is the pane header cab779feb T (ErrorBoundary-free classic row
//                           while no unified pane chrome context is provided) with hn()'s class / style.
//   shared-2-CsjIBQD8   B_  ARTIFACT_PANEL_FOCUS_RING (export _v): the escape-landing focus ring ArtifactDetail adds to
//                           its region (`n(["bg-surface-3 flex h-full flex-col relative outline-none", Je])`).
//   c20cdd8b7-D2YdPENr  f   rasterizeSvgToPng: the lazy chunk ce187ccc8 H ("Copy as image") imports; emitted under its
//                           own file name so the official specifier resolves.
//
// ArtifactDetail itself (fr) is not cut: its body is the claude.ai artifact sandbox (claudeusercontent iframes, MCP
// servers, publishing, sharing, storage, comments), none of which exists locally. The host
// (src/source-chat-artifact-panel.jsx) renders fr's region and body wrappers with fr's classes and props, feeds Sr the
// props fr computes (from the local artifact store) and keeps its own file viewer in the body.
//
// Machinery: the shared runSlicer engine (scripts/extract-working-line.mjs): sourceContract official-4.16336.0.mjs,
// sharedGraph 'cds-core' (reviewed manifest sha pinned), linkedAreas (D1), host boundaries as localAdapters (file#local),
// each original pinned by features and by its raw declaration sha256. No pin is ever refreshed by a script (`--locate`
// prints them for review).
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import * as official from './official-4.16336.0.mjs';
import { runSlicer, readSource, featureText, assertFeatures } from './extract-working-line.mjs';
import { ports6 } from './official-6-ports.mjs';

const root = path.resolve(import.meta.dirname, '..');
const generatedRoot = path.join(root, 'src/generated');
export const CHAT_ARTIFACT_PANEL_V4_OUTPUT = 'src/generated/chat-artifact-panel-v4';
export const ADAPTER_FILE = 'src/source-chat-artifact-panel-v4-adapters.jsx';
const sha = bytes => createHash('sha256').update(bytes).digest('hex');

// The cds-core graph this area was reviewed against (wave cc3, U-ALL-FIX-1126 prep).
export const CDS_CORE_MANIFEST_SHA256 = '07bebd7b6e8a871a2404f11e616d3fcd51ab01ccc18bdbb5cd3fa755d1bd66e9';

export const DETAIL = 'cbaae0d6d-BUmgN0PM.js';
export const FOCUS = 'shared-2-CsjIBQD8.js';
export const RASTER = 'c20cdd8b7-D2YdPENr.js';

// ── Roots: file -> local -> { name, exports (the chunk's own aliases, [] chunk-internal), probe (raw), features } ───────
export const ROOTS = {
  [DETAIL]: {
    Sr: { name: 'ArtifactHeader', exports: [], probe: 'defaultMessage:"Close artifact",id:"92qI2JZM2l"',
      features: ['canOnlyRenderNormal: d,', 'handleVersionSelect: pe,', 'defaultMessage: "Artifact view",', 'defaultMessage: "Switch between artifacts",',
        '"data-testid": "artifact-version-trigger",', 'defaultMessage: "More options for artifact",', 'defaultMessage: "Copy options",',
        'Nr((H ? br : yr) + (I === "manage" ? xr : 0))', 'r(kn, {'] },
  },
  [FOCUS]: {
    B_: { name: 'ARTIFACT_PANEL_FOCUS_RING', exports: ['_v'], probe: 'B_="relative after:pointer-events-none',
      features: ['[&[data-escape-landing]:focus]:after:opacity-100'] },
  },
  [RASTER]: {
    f: { name: 'rasterizeSvgToPng', exports: ['rasterizeSvgToPng'], probe: 'Source is not a rasterizable SVG',
      features: ['"Source is not a rasterizable SVG"', 'URL.createObjectURL(r);'] },
  },
};
// Reviewed pins: raw declaration sha256 (official bytes) of every root.
export const ROOT_PINS = {
  'cbaae0d6d-BUmgN0PM.js#Sr': '73b6aea9506440528687a5362e3e81350578bd9a4c45f849670296c687350c36',
  'shared-2-CsjIBQD8.js#B_': '49070c54d20dc070845b3c2184c315f701844932d4ed3112b9aab37b2ad09700',
  'c20cdd8b7-D2YdPENr.js#f': 'b2f4e086894a65273d6e064155b54be8a23f86ce76af1d5094bf631bf7ae58ba',
};

// ── Host boundaries: file#local -> { name (export of the adapter module), features } ─────────────────────────────────
export const HOST_ADAPTERS = {
  // The platform fact (DI = mac, >=0.9.0 picks the Mac app's draggable 52px header row, hn()): the frame-sidebar host's
  // answer, so the header reads the same platform as the frame.
  'shared-0-CnnWnVrT.js#FH': { name: 'useIsDesktopApp', features: ['wI(window.navigator.userAgent, { version: t, platform: n })'] },
  // react-intl useIntl / FormattedMessage over the local catalog (routines-shared adapters).
  'vendor-intl-BJgYK7RA.js#q': { name: 'useIntl', features: ['return (Mt(e), e);'] },
  'vendor-intl-BJgYK7RA.js#Gt': { name: 'FormattedMessage', features: ['var Gt = a(Wt, Ut);'] },
  // No telemetry (D17); toasts through the host's toast stack (routines-shared adapters).
  'shared-62-DoCqVpIq.js#OT': { name: 'useAnalytics', features: ['return ZS;'] },
  'shared-62-DoCqVpIq.js#rP': { name: 'useErrors', features: ['"Must be called within ErrorsProvider"'] },
  // A transcript capability (`toolResultMarkersTrusted`: the version label is the stored version number).
  'shared-31-C9BqSSuD.js#Jm': { name: 'useChatTranscriptCapability', features: ['return T(qm)[e] === !0;'] },
  // The conversation's artifacts (the switcher's rows): this Chat's local artifact store.
  'shared-153-DMw2VzSq.js#PY': { name: 'useConversationArtifacts', features: ['(t) => NY(t, e).artifacts'] },
  // The artifact drawer's dispatch (the switcher's SELECT_ARTIFACT): the host opens that artifact.
  'shared-2-CsjIBQD8.js#cC': { name: 'useArtifactDrawerDispatch', features: ['return x(eC);'] },
  // The project document upload ("Copy to project"): the local project's knowledge (main chat-artifacts add-to-project).
  'shared-212-BHMAi0oa.js#GQ': { name: 'useArtifactProjectCopy', features: ['["create_project_doc", { orgUuid: i, projectUuid: e }]'] },
  // The signed-download hook (SVG download): no download signing here, its "off" branch (a plain blob download).
  'c5a04f8c8-BzgeiYHs.js#y': { name: 'useArtifactExportDownload', features: ['event_key: "claudeai.ochre_wren.download_sign",', 'v(d, a, x);'] },
  // "Download as PDF" of a markdown artifact: the host prints the rendered markdown through main (chat-artifacts print-pdf).
  'c80476347-CgXzVo0x.js#y': { name: 'saveMarkdownArtifactAsPdf', features: ['"Only markdown artifacts can be saved as PDF"', 'n.getElementById("markdown-artifact")'] },
  // Why sharing is off for this account (claude.ai organisation settings): sharing is never offered here (E59).
  'cbfba4a4c-B1rU2bzz.js#d': { name: 'useArtifactShareBlockedReason', features: ['"Your organization has turned off artifact sharing."'] },
  // The HTML review comment coach mark (claude.ai HTML review): no HTML review here, never shown.
  'ce187ccc8-ByJKr_oT.js#Q': { name: 'HtmlReviewCommentAnchor', features: ['{ anchor: n, commentMode: r, panelOpen: i } = e,'] },
  // Framework identity: vendor-frame's react-dom namespace (the base-ui Menu portal of the switcher) is the host's ReactDOM,
  // one instance with cds-core-adapter.mjs (as titlebar-frame-v4 / frame-sidebar-v4 answer the same binding).
  'vendor-frame-BckkO60Y.js#be': { name: 'hostReactDom', features: ['e(me())'] },
  // The same for React itself and its JSX runtime: base-ui's use-sync-external-store shim (`xe`) and the Menu parts call
  // vendor-frame's `i()` / `ce` directly; sliced, they would be a second React whose dispatcher is never set (was: the
  // first cut held vendor-frame r / i / se / ce, and Sr's switcher threw "reading 'useSyncExternalStore'" under SSR).
  'vendor-frame-BckkO60Y.js#i': { name: 'loadHostReact', features: ['t.exports = r();'] },
  'vendor-frame-BckkO60Y.js#ce': { name: 'hostJsxRuntime', features: ['t.exports = se();'] },
};
export const ADAPTER_PINS = {
  'shared-0-CnnWnVrT.js#FH': '48c5ac390eae53e7b9a93536657c342305c74ce97cafa85a7f0f17dd88cbec31',
  'vendor-intl-BJgYK7RA.js#q': 'edf793bc7b87ae9a38cea39d25d752a5bcfef1d492e06a2219e120311feaaec0',
  'vendor-intl-BJgYK7RA.js#Gt': 'bde2ec1630e0a679fa4135cf75389568e77fa98fdcb08519af8104d5306ff5b5',
  'shared-62-DoCqVpIq.js#OT': '3c633717a8860b212c950b6eae2980d9f443be740871672219540c921d1525e1',
  'shared-62-DoCqVpIq.js#rP': '8cc2e61ff0e38fe5049f326f836c21d0376246138aa501f16e392a882f9a8129',
  'shared-31-C9BqSSuD.js#Jm': '2f6652b613dee4ff3af4fe067818447e3c3794a1d25f6444c2815a3964e71b77',
  'shared-153-DMw2VzSq.js#PY': 'c870eedfcd4b2606cdf44be93d209030818e4d76a6bb8b6f56ca93e573fe9c9f',
  'shared-2-CsjIBQD8.js#cC': '72d5fda3d6ed982b54d8520648b1a5a9f3f576493e95915d7f8f9ff405bd447f',
  'shared-212-BHMAi0oa.js#GQ': '3675fed5eb2b47afe449d26d8c2c96b8cbf5e614c2811b0a0672f421106cbf4b',
  'c5a04f8c8-BzgeiYHs.js#y': '487c1caedba145be7dd8fae5a4d3b679b3150c9d4e7c02dd00973b402f0bfa5a',
  'c80476347-CgXzVo0x.js#y': 'ffd730041742a467c776aacf4ad21953082a30f45ad193cbfd480c53ab312548',
  'cbfba4a4c-B1rU2bzz.js#d': '0d08b5eb9a98c56701c8ef9048e019e288ddd253a9cdf5d3d540adae4e2660e7',
  'ce187ccc8-ByJKr_oT.js#Q': 'c072622f76655437012d81f925dd5002012eeacf99b774b5639254ec1a4a5631',
  'vendor-frame-BckkO60Y.js#be': 'df9ebd70a1e36bc76da3b5bfa4cd477c993fd9390af376a309db7af5768577a6',
  'vendor-frame-BckkO60Y.js#i': '69d92900b7ac779d0a4e2748bf56f4c9ad1427aa17b3327085ee70e03e26dcba',
  'vendor-frame-BckkO60Y.js#ce': '461f5f38a003bd6487ff4524212ad7350e68a8bb2415717fcb2ef533be66e9c8',
};
for (const key of Object.keys(HOST_ADAPTERS)) if (!(key in ADAPTER_PINS)) throw Error(`adapter ${key}: no reviewed pin`);

// Browser globals the official closure reads that the slicer's global list does not name, each with where.
export const EXTRA_GLOBALS = {
  XMLSerializer: 'c20cdd8b7 rasterizeSvgToPng (official): serialises the cleaned <svg> before drawing it on a canvas',
};

// D1: bindings these graphs already hold and export are imported from them, never cut again.
export const LINKED_AREAS = ['code-composer-v4', 'cowork-scheduled-v4', 'session-rail-kit-v4', 'cowork-progress-v4', 'routines-shared-v4', 'chat-projects-v4', 'titlebar-frame'];
const target = file => (file === RASTER ? RASTER : `${/^(shared-\d+|shared-frame|vendor-[a-z]+|preload-helper|c[0-9a-f]+)-/.exec(file)[1]}.mjs`);
// The originals the closure reads, one module per chunk (a chunk the closure never enters, or one it enters unlisted,
// stops generation).
export const CLOSURE_CHUNKS = ['shared-9-BgdM6Y1f.js', 'shared-153-DMw2VzSq.js', 'shared-frame-CJdE5Ria.js', 'shared-38-DyF0_Fim.js', 'cd1d8a6ac-cRrts978.js',
  'cab779feb-1YT__Vy8.js', 'shared-0-CnnWnVrT.js', 'shared-3-IQTrO7Gx.js', 'vendor-markdown-CoTLcoVs.js', 'c64576bc5-Bo1NRbRT.js', 'shared-31-C9BqSSuD.js',
  'shared-25-D-aF0gt9.js', 'ce187ccc8-ByJKr_oT.js', 'shared-62-DoCqVpIq.js', 'c5aa3a89e-CKJmmblC.js', 'cbfba4a4c-B1rU2bzz.js', 'shared-19-UalAfDtn.js',
  'vendor-frame-BckkO60Y.js'];
const modules = [
  ...Object.entries(ROOTS).map(([file, roots]) => ({
    source: file, target: target(file), internal: Object.values(roots).some(r => r.exports.length === 0),
    exports: Object.fromEntries(Object.entries(roots).map(([local, r]) => [local, r.name === 'rasterizeSvgToPng' ? 'rasterizeSvgToPng' : r.name])),
    features: Object.fromEntries(Object.entries(roots).map(([local, r]) => [local, r.features])),
  })),
  ...CLOSURE_CHUNKS.filter(source => !ROOTS[source]).map(source => ({ source, target: target(source) })),
];

// Pinned on the minified bytes (each exactly once): how ArtifactDetail draws the header and its region.
const rawCallSites = [
  { source: DETAIL, role: 'ArtifactDetail draws Sr with the props the host feeds it',
    features: ['r(Sr,{conversationUuid:ia,versionCount:Ji,selectedVersion:X,artifact:q,canRenderNormal:yi,canOnlyRenderRaw:gi,canOnlyRenderNormal:_i,viewing:ce,setViewing:le,showRaw:bi,canRefresh:vi,'] },
  { source: DETAIL, role: 'ArtifactDetail region: role region, aria "Artifact panel{title}", tabIndex -1, bg-surface-3 classes with the focus ring',
    features: ['["bg-surface-3 flex h-full flex-col relative outline-none",Je]', 'defaultMessage:"Artifact panel{title}",id:"+1j1W0j1Pv"'] },
  { source: DETAIL, role: 'ArtifactDetail body wrapper (the host keeps its file viewer inside it)',
    features: ['className:"relative flex min-h-0 w-full flex-1 flex-col rounded-b"', 'className:"relative flex min-h-0 w-full flex-1 flex-col",children:r(ln,'] },
  { source: DETAIL, role: 'the render capabilities ArtifactDetail computes (Text raw only, Markdown / Code normal only, Html / React refreshable)',
    features: ['gi=q?.type===K.Text,_i=q?.type===K.Markdown||q?.type===K.Code,vi=q?.type===K.Html||q?.type===K.React'] },
];

const declarations = src => [...new Set([...src.top.values()].filter(entry => entry.kind !== 'import'))];
const rawText = (src, entry) => src.code.slice(entry.node.start, entry.node.end);
async function carries(src, entry, features) {
  try { assertFeatures('', await featureText(src, entry), features); return true; } catch { return false; }
}

export async function locateRoots(cache = new Map()) {
  const found = [];
  for (const [file, roots] of Object.entries(ROOTS)) {
    const src = await readSource(file, cache, official.ionSource);
    for (const [local, spec] of Object.entries(roots)) {
      const hits = [];
      for (const entry of declarations(src)) if (rawText(src, entry).includes(spec.probe) && await carries(src, entry, spec.features)) hits.push(entry);
      if (hits.length !== 1) throw Error(`${file} ${local} (${spec.name}): ${hits.length} top-level declarations carry its features, expected 1`);
      const names = [...src.top].filter(([, entry]) => entry === hits[0]).map(([name]) => name);
      if (!names.includes(local)) throw Error(`${file}: the declaration carrying ${spec.name}'s features is ${names.join(', ')}, not ${local}`);
      const aliases = [...src.exported].filter(([, l]) => l === local).map(([a]) => a).sort();
      if (JSON.stringify(aliases) !== JSON.stringify([...spec.exports].sort())) throw Error(`${file}#${local}: export aliases ${aliases.join(',')}, reviewed ${spec.exports.join(',')}`);
      const declarationSha256 = sha(rawText(src, hits[0]));
      const pin = ROOT_PINS[`${file}#${local}`];
      if (pin === undefined) throw Error(`${file}#${local}: no reviewed pin`);
      if (pin !== null && pin !== declarationSha256) throw Error(`${file}#${local}: declaration ${declarationSha256} differs from the reviewed pin ${pin}`);
      found.push({ file, local, name: spec.name, exports: aliases, declarationSha256, pinned: pin !== null });
    }
  }
  return found;
}

export async function pinAdapters(cache = new Map()) {
  const out = [];
  for (const [key, spec] of Object.entries(HOST_ADAPTERS)) {
    const [file, local] = key.split('#');
    const src = await readSource(file, cache, official.ionSource);
    const entry = src.top.get(local);
    if (!entry || entry.kind === 'import') throw Error(`adapter ${key} is not a declaration`);
    assertFeatures(`adapter ${key}`, await featureText(src, entry), spec.features);
    const declarationSha256 = sha(rawText(src, entry));
    const pin = ADAPTER_PINS[key];
    if (pin !== null && pin !== declarationSha256) throw Error(`adapter ${key}: declaration ${declarationSha256} differs from the reviewed pin ${pin}`);
    out.push({ original: key, name: spec.name, declarationSha256, pinned: pin !== null });
  }
  return out;
}

// The host adapter module exports exactly the adapted names (its own or re-exported), and nothing else the graph names.
export async function assertAdapterModule() {
  const text = await fs.readFile(path.join(root, ADAPTER_FILE), 'utf8');
  const exported = new Set();
  for (const m of text.matchAll(/export \{([^}]*)\}(?: from (?:"[^"]+"|'[^']+'))?;/g))
    for (const name of m[1].split(',').map(s => s.trim().split(/\s+as\s+/).pop()).filter(Boolean)) exported.add(name);
  for (const m of text.matchAll(/export (?:const|function|async function) (\w+)/g)) exported.add(m[1]);
  for (const a of Object.values(HOST_ADAPTERS)) if (!exported.has(a.name)) throw Error(`${ADAPTER_FILE} does not export ${a.name}`);
  return [...exported].sort();
}

async function cdsCorePin() {
  const now = sha(await fs.readFile(path.join(generatedRoot, 'cds-core/manifest.json')));
  if (now !== CDS_CORE_MANIFEST_SHA256)
    throw Error(`cds-core manifest is ${now}, not the reviewed ${CDS_CORE_MANIFEST_SHA256}: re-run, review the chat-artifact-panel-v4 closure and update CDS_CORE_MANIFEST_SHA256`);
  return now;
}

export function chatArtifactPanelV4Config() {
  return {
    name: 'chat artifact panel (4.16336.0)', generator: 'extract-chat-artifact-panel-v4.mjs', output: path.join(root, CHAT_ARTIFACT_PANEL_V4_OUTPUT),
    adapterModule: '../../source-chat-artifact-panel-v4-adapters.jsx', adapterFile: ADAPTER_FILE, adapters: {},
    localAdapters: Object.fromEntries(Object.entries(HOST_ADAPTERS).map(([key, a]) => [key, { name: a.name, features: a.features }])),
    modules, rawCallSites, sharedGraph: 'cds-core', generatedRoot, sourceContract: official, linkedAreas: LINKED_AREAS, extraGlobals: EXTRA_GLOBALS,
    referenceVersion: official.referenceVersion, referenceSnapshot: official.referenceSnapshot, source: official.ionSource,
    vendor: { [official.vendorFrame]: official.reactAliases },
  };
}
export const probeConfig = chatArtifactPanelV4Config;

export async function extractChatArtifactPanelV4({ check = false, dryRun = false } = {}) {
  const cdsCore = await cdsCorePin();
  const cache = new Map();
  const roots = await locateRoots(cache);
  const adapters = await pinAdapters(cache);
  await assertAdapterModule();
  const linked = {};
  for (const area of LINKED_AREAS) linked[area] = sha(await fs.readFile(path.join(generatedRoot, area, 'manifest.json')));
  // claude-6.28899.6-1to1-20261130 chat-12 (FIDELITY POLICY 3; scripts/official-6-ports.mjs, runSlicer rewrites): 6.28899.6
  // cbaae0d6d-DDAoi368.js Hr (the artifact pane header, 4.16 Sr) wraps the copy split button in div.contents
  // [data-testid=artifact-pane-actions] and tests the close X as artifact-detail-close. Not ported: the "Loading…" busy /
  // disabled labels (they ride on 6-only state: Cn(S) for comment mode, the new previewHasLoaded prop for Refresh), the
  // Copy to project menu rows (no project copy backend here), the p1cgvix8 (Pe, row-hidden) branch (gate off), and the
  // "Shared" message id change (same copy).
  const HEADER = `${DETAIL}#Sr`;
  const rewrites = await ports6([
    { item: 'chat-12', official: 'cbaae0d6d-DDAoi368.js#Hr', binding: HEADER,
      from: 'i(s,{children:[oe,se,T,a,ce]})', to: 'i(s,{children:[oe,se,r("div",{className:"contents","data-testid":"artifact-pane-actions",children:T}),a,ce]})',
      evidence: ['i("div",{className:"contents","data-testid":"artifact-pane-actions",children:ie})', 'n(t,{children:[se,le,z,a,ue]})'],
      why: 'the copy split button sits in div.contents[data-testid=artifact-pane-actions]' },
    { item: 'chat-12', official: 'cbaae0d6d-DDAoi368.js#Hr', binding: HEADER,
      from: 'icon:"X",onClick:Ee,"aria-label":ut', to: 'icon:"X",onClick:Ee,"data-testid":"artifact-detail-close","aria-label":ut',
      evidence: ['icon:"X",onClick:ke,"data-testid":"artifact-detail-close","aria-label":Et'], why: 'the close X carries its test id' },
    // claude-6.28899.6-1to1 chat-12 (r2-fix): 6 Hr's Refresh is disabled with the reason "Loading…" while the sandbox loads a
    // preview that has not loaded yet, and busy only while one that had loaded refreshes (`disabled:_&&!v, busy:_&&v`, v the
    // new previewHasLoaded prop). Gate-off: no host passes previewHasLoaded (undefined), so this is 6's branch for it:
    // disabled while loading, never busy (the 4.16 memo slot keeps its deps; v is constant). The host passes
    // isSandboxLoading={false}, so the button draws as before until a sandbox exists. The comment toggle's busy / busyLabel
    // ride on 6-only Cn(S) and comment mode (no host) and are not ported. "Shared" moved to id 2P6QfR3+3Q (same copy).
    { item: 'chat-12', official: 'cbaae0d6d-DDAoi368.js#Hr', binding: HEADER,
      from: 'icon:"ArrowClockwise",busy:_,onClick:v,',
      to: 'icon:"ArrowClockwise",disabled:_,disabledReason:B.formatMessage({defaultMessage:"Loading\\u2026",id:"T4VxQNSBvZ"}),busy:!1,onClick:v,',
      evidence: ['icon:"ArrowClockwise",disabled:_&&!v,disabledReason:B.formatMessage({defaultMessage:"Loading\\u2026",id:"T4VxQNSBvZ"}),busy:_&&v,onClick:b,'],
      why: 'Refresh: disabled with "Loading…" while the sandbox loads (previewHasLoaded not provided)' },
    { item: 'chat-12', official: 'cbaae0d6d-DDAoi368.js#Hr', binding: HEADER,
      from: 'r(J,{defaultMessage:"Shared",id:"kWI6zXRaHY"})', to: 'r(J,{defaultMessage:"Shared",id:"2P6QfR3+3Q"})',
      evidence: ['i(G,{defaultMessage:"Shared",id:"2P6QfR3+3Q"})'], why: '"Shared" message id' },
    // claude-6.28899.6-1to1 chat-21 (fix2): 6.28899.6 cbaae0d6d-DDAoi368.js Nr (ArtifactDetail, the 4.16 fr whose region
    // the host draws) restates 4.16 B_ inline with the ring parked invisible (after:invisible, a visibility+opacity
    // transition) and made visible again on the escape landing, under in-data-keep-idle-overlays and on coarse pointers.
    { item: 'chat-21', official: 'cbaae0d6d-DDAoi368.js#Nr', binding: `${FOCUS}#B_`,
      from: '"relative after:pointer-events-none after:absolute after:inset-0 after:rounded-[inherit] after:opacity-0 after:inset-ring-2 after:inset-ring-fill-accent after:outline-2 after:-outline-offset-2 after:outline-transparent after:transition-opacity after:duration-fast motion-reduce:after:transition-none [&[data-escape-landing]:focus]:after:opacity-100"', to: '"relative after:pointer-events-none after:absolute after:inset-0 after:rounded-[inherit] after:invisible after:opacity-0 after:inset-ring-2 after:inset-ring-fill-accent after:outline-2 after:-outline-offset-2 after:outline-transparent after:transition-[opacity,visibility] after:duration-fast motion-reduce:after:transition-none [&[data-escape-landing]:focus]:after:[visibility:inherit] [&[data-escape-landing]:focus]:after:opacity-100 in-data-keep-idle-overlays:after:[visibility:inherit] pointer-coarse:after:[visibility:inherit]"', evidence: ['"own-scroll-layer-host bg-surface-3 flex h-full flex-col relative outline-none","relative after:pointer-events-none after:absolute after:inset-0 after:rounded-[inherit] after:invisible after:opacity-0 after:inset-ring-2 after:inset-ring-fill-accent after:outline-2 after:-outline-offset-2 after:outline-transparent after:transition-[opacity,visibility] after:duration-fast motion-reduce:after:transition-none [&[data-escape-landing]:focus]:after:[visibility:inherit] [&[data-escape-landing]:focus]:after:opacity-100 in-data-keep-idle-overlays:after:[visibility:inherit] pointer-coarse:after:[visibility:inherit]"'],
      why: 'the region focus ring is parked invisible and shown through visibility on the escape landing / keep-idle overlays / coarse pointers' },
  ]);
  const cfg = {
    ...chatArtifactPanelV4Config(),
    rewrites,
    async artifacts(m) {
      return {
        'index.mjs': `// Semantic names for the chat-artifact-panel roots (${official.referenceVersion}); generated by extract-chat-artifact-panel-v4.mjs.\n`
          + Object.entries(ROOTS).map(([file, rs]) => `export { ${Object.keys(rs).map(l => rs[l].name).join(', ')} } from "./${target(file)}";`).join('\n') + '\n',
        'provenance.json': JSON.stringify({
          referenceVersion: official.referenceVersion, referenceSnapshot: official.referenceSnapshot, generator: 'scripts/extract-chat-artifact-panel-v4.mjs',
          sharedGraph: { area: 'cds-core', manifestSha256: cdsCore }, linkedAreas: linked, roots, adapters,
          notCut: { [`${DETAIL}#fr`]: 'ArtifactDetail: the claude.ai artifact sandbox body; the host renders its region / body wrappers (rawCallSites) around its own file viewer' },
          imports: m.modules.flatMap(mod => mod.imports.filter(i => i.kind !== 'generated').map(i => ({ module: mod.target, local: i.local, kind: i.kind, from: i.from, name: i.name, via: i.via }))),
        }, null, 2) + '\n',
      };
    },
  };
  return runSlicer(cfg, { check, dryRun });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--locate')) {
    for (const f of await locateRoots()) console.log('root', `${f.file}#${f.local}`, f.declarationSha256, f.pinned ? 'pinned' : 'UNPINNED');
    for (const a of await pinAdapters()) console.log('adapter', a.original, a.declarationSha256, a.pinned ? 'pinned' : 'UNPINNED');
  } else await extractChatArtifactPanelV4({ check: process.argv.includes('--check'), dryRun: process.argv.includes('--dry-run') });
}
