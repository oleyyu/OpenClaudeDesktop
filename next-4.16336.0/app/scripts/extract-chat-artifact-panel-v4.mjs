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
import { portsLive, mergeRewrites } from './official-live-ports.mjs';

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
  // claude-6.28899.6-1to1-20261130 chat-12 (still live in 482626c0a9): div.contents[data-testid=artifact-pane-actions] and
  // "Shared" message id 2P6QfR3+3Q. (artifact-detail-close, Refresh disabled/Loading…, and B_ in-data-keep-idle-overlays
  // were superseded in live 482626c0a9 and replaced by portsLive below.)
  const HEADER = `${DETAIL}#Sr`;
  const rewrites = mergeRewrites(
    await ports6([
      { item: 'chat-12', official: 'cbaae0d6d-DDAoi368.js#Hr', binding: HEADER,
        from: 'i(s,{children:[oe,se,T,a,ce]})', to: 'i(s,{children:[oe,se,r("div",{className:"contents","data-testid":"artifact-pane-actions",children:T}),a,ce]})',
        evidence: ['i("div",{className:"contents","data-testid":"artifact-pane-actions",children:ie})', 'n(t,{children:[se,le,z,a,ue]})'],
        why: 'the copy split button sits in div.contents[data-testid=artifact-pane-actions]' },
      { item: 'chat-12', official: 'cbaae0d6d-DDAoi368.js#Hr', binding: HEADER,
        from: 'r(J,{defaultMessage:"Shared",id:"kWI6zXRaHY"})', to: 'r(J,{defaultMessage:"Shared",id:"2P6QfR3+3Q"})',
        evidence: ['i(G,{defaultMessage:"Shared",id:"2P6QfR3+3Q"})'], why: '"Shared" message id' },
    ]),
    // chat-cowork-live-482626-20261219 (library lane): align ArtifactHeader (Sr/yr/Er/Dn/kn/gr), focus ring (B_),
    // and SVG rasterization (c20cdd8b7#d) to claude.ai 482626c0a9.
    await portsLive([
      { item: 'lib-panel-01', official: 'cbaae0d6d-C567Gs40.js#Zr', binding: `${DETAIL}#yr`,
        from: 'yr=480', to: 'yr=504', evidence: ['Yr(504+'],
        why: 'narrow header breakpoint raised from 480 to 504' },
      { item: 'lib-panel-02', official: 'cbaae0d6d-C567Gs40.js#Xr', binding: HEADER,
        from: 'className:"text-muted-as-secondary",children:"\\u00B7"',
        to: 'className:"text-secondary",children:"\\u00B7"',
        evidence: ['I("span","text-secondary","\\u00B7")'],
        why: 'version separator dot uses text-secondary' },
      { item: 'lib-panel-03', official: 'cbaae0d6d-C567Gs40.js#Zr', binding: HEADER,
        from: 'menuLabel:l,label:g,onPrimaryClick:Pe',
        to: 'menuLabel:l,busyLabel:nt,label:g,onPrimaryClick:Pe',
        evidence: ['busyLabel:S,label:I("span","relative"'],
        why: 'Copy split button receives busyLabel ("Preparing…")' },
      { item: 'lib-panel-04', official: 'cbaae0d6d-C567Gs40.js#Zr', binding: HEADER,
        from: 'p=J5($,208,Ke,q,Ze,Xe,a,o,s,c,u,d,f)?K5($,208,Ke,q,Ze,Xe,a,o,s,c,u,d,f,i(b.Popup,{align:"end",children:[a,o,s,c,u,q,Ke,d,f,Ze,Xe]})):$[219]',
        to: 'p=i(b.Popup,{align:"end",children:[a,o,s,c,u,q,Ke,ue?.show?r(b.Item,{onClick:Ae,children:r(J,{defaultMessage:"Copy to project",id:"Xmf/Sp7n9T"})},"add-to-project"):null,d,f,Ze,Xe]})',
        evidence: ['b(Qe,{onClick:Z.Y(T),children:ue}),h,'],
        why: 'narrow More options menu includes Copy to project via shared export items' },
      { item: 'lib-panel-05a', official: 'cbaae0d6d-C567Gs40.js#$r', binding: HEADER,
        from: 'icon:"ArrowClockwise",busy:_,onClick:v,',
        to: 'icon:"ArrowClockwise",onClick:v,',
        evidence: ['icon:n,"aria-label":r,onClick:i'],
        why: 'Refresh button drops busy/Loading… disabled state' },
      { item: 'lib-panel-05b', official: 'cbaae0d6d-C567Gs40.js#Qr', binding: HEADER,
        from: 'Ye&&r(b.Item,{disabled:_,onClick:v,children:r(J,{defaultMessage:"Refresh",id:"rELDbByu8U"})},"refresh")',
        to: 'Ye&&r(b.Item,{onClick:v,children:r(J,{defaultMessage:"Refresh",id:"rELDbByu8U"})},"refresh")',
        evidence: ['b(Qe,{onClick:i,children:r},n)'],
        why: 'narrow Refresh menu item is not disabled by sandbox loading' },
      { item: 'lib-panel-06', official: 'cbaae0d6d-C567Gs40.js#Br', binding: `${DETAIL}#Er`,
        from: 'case K.Code:return W[e.type].extension(e)??null',
        to: 'case K.Code:return W[e.type].extension(e)?.toUpperCase()??null',
        evidence: ['Fr[t.type]??Xn(t).toUpperCase()'],
        why: 'Code download label uppercases the file extension' },
      { item: 'lib-panel-07', official: 'cbaae0d6d-C567Gs40.js#Ci', binding: `${FOCUS}#B_`,
        from: '"relative after:pointer-events-none after:absolute after:inset-0 after:rounded-[inherit] after:opacity-0 after:inset-ring-2 after:inset-ring-fill-accent after:outline-2 after:-outline-offset-2 after:outline-transparent after:transition-opacity after:duration-fast motion-reduce:after:transition-none [&[data-escape-landing]:focus]:after:opacity-100"',
        to: '"relative after:pointer-events-none after:absolute after:inset-0 after:rounded-[inherit] after:invisible after:opacity-0 after:inset-ring-2 after:inset-ring-fill-accent after:outline-2 after:-outline-offset-2 after:outline-transparent after:transition-[opacity,visibility] after:duration-fast motion-reduce:after:transition-none [&[data-escape-landing]:focus]:after:[visibility:inherit] [&[data-escape-landing]:focus]:after:opacity-100 [&[data-escape-landing=around]:focus-within]:after:[visibility:inherit] [&[data-escape-landing=around]:focus-within]:after:opacity-100 pointer-coarse:after:[visibility:inherit]"',
        evidence: ['"relative after:pointer-events-none after:absolute after:inset-0 after:rounded-[inherit] after:invisible after:opacity-0 after:inset-ring-2 after:inset-ring-fill-accent after:outline-2 after:-outline-offset-2 after:outline-transparent after:transition-[opacity,visibility] after:duration-fast motion-reduce:after:transition-none [&[data-escape-landing]:focus]:after:[visibility:inherit] [&[data-escape-landing]:focus]:after:opacity-100 [&[data-escape-landing=around]:focus-within]:after:[visibility:inherit] [&[data-escape-landing=around]:focus-within]:after:opacity-100 pointer-coarse:after:[visibility:inherit]"'],
        why: 'escape-landing focus ring uses data-escape-landing=around:focus-within instead of in-data-keep-idle-overlays' },
      { item: 'lib-panel-08a', official: 'cbaae0d6d-C567Gs40.js#Hr', binding: `${DETAIL}#Dn`,
        from: 'function Dn(e){let $=J9(61),{conversationUuid:l,currentArtifact:u,hasMenuOpen:f,setHasMenuOpen:p,popupHostOutsideToolbar:v,triggerKeepsItsBox:ee}=e,b=ee!==void 0&&ee,x=_(),S=Be(),te=g(null),w=J1($,0,p)?K1($,0,p,()=>{p(!1)}):$[1],T=V(l),E=Ze(),D=J1($,2,T)?K1($,2,T,Object.values(T).reverse().sort(On)):$[3],[O,ne]=o(u),k=J1($,4,E)?K1($,4,E,e=>{queueMicrotask(()=>{let t=e.versions[e.versions.length-1];E({type:"SELECT_ARTIFACT",id:e.id,versionUuid:t.uuid,toolUseId:t.toolUseId})})}):$[5],A=J3($,6,D,w,k)?K3($,6,D,w,k,e=>{w();let t=D[e];ne(t),k(t)}):$[9],j=Ft(),M=ot();if(D.length<2)return null;let N=J1($,10,p)?K1($,10,p,e=>p(e)):$[11],P=J1($,12,x)?K1($,12,x,Pt("inline-end",x)):$[13],F=J2($,14,f,M)?K2($,14,f,M,f?"":M.formatMessage({defaultMessage:"Switch between artifacts",id:"mYiLqlDMdl"})):$[16],re=!b&&"both",I=J1($,17,M)?K1($,17,M,M.formatMessage({defaultMessage:"Switch between artifacts",id:"mYiLqlDMdl"})):$[18],ie=J2($,19,I,re)?K2($,19,I,re,r(c,{render:r(y,{variant:"ghost",iconOnly:!0,icon:"ListBullet",tooltip:!1,flush:re,"aria-label":I})})):$[21],ae=J3($,22,ie,P,F)?K3($,22,ie,P,F,r(C,{side:P,content:F,delay:800,children:ie})):$[25],oe=J0($,26)?K0($,26,r("span",{ref:te,className:"absolute"})):$[26],se=v??te,ce=J1($,27,S)?K1($,27,S,{zIndex:S}):$[28],le=J2($,29,O,k)?K2($,29,O,k,r("ul",{className:`\n                relative\n                w-max max-w-[var(--available-width)]\n                overflow-y-auto\n                max-h-[min(var(--available-height),var(--dropdown-max-height))]\n                flex flex-col gap-1\n                py-2 pe-3\n              `,onMouseLeave:()=>k(O)})):$[31],ue;if(J5($,32,j,D,O,x,M,k,A)){let e=J5($,40,j,O,x,M,k,A)?K5($,40,j,O,x,M,k,A,(e,t)=>{let a=e.type?j[e.type]:null,o=O.id===e.id,c=M.formatMessage({defaultMessage:"versions",id:"bhuRmwJBaN"}),l=e.versions.length>1?`${e.versions.length}`:"",u=e.versions.length>1&&a?" \\u00B7 ":"";return r("li",{className:"animate-artifact-list-row motion-reduce:animate-none",style:{animationDelay:`${t*35}ms`},role:"none",children:i(m,{className:n("bg-surface-popover border-0.5 can-focus","flex flex-col py-2 ps-3 pe-4 w-full max-w-72 mb-px rounded-lg overflow-hidden","text-sm text-start transition duration-300 drop-shadow-[0_2px_8px_color-mix(in_srgb,var(--cds-black)_8%,transparent)] dark:drop-shadow-[0_2px_8px_color-mix(in_srgb,var(--cds-black)_16%,transparent)]",o?"border-accent-100 shadow-[0_0_0_1px_var(--cds-fill-accent)]":"text-secondary-control hover:text-primary border-strong hover:border-accent-100 focus-within:border-accent-100 focus-within:text-primary"),onClick:()=>A(t),onMouseEnter:()=>{k(e)},"aria-label":`${e.title}${a?`, ${a}`:""}${l?`, ${l} ${c}`:""}`,children:[r("div",{dir:x==="rtl"?"auto":void 0,className:"line-clamp-2",children:e.title}),i("span",{className:"text-secondary",children:[e.versions.length>1?i(s,{children:[l," ",c]}):null,u?r(s,{children:u}):null,a]})]},e.id)},e.id)}):$[46];ue=D.map(e),K5($,32,j,D,O,x,M,k,A,ue)}else ue=$[39];let L=J2($,47,le,ue)?K2($,47,le,ue,r(h,{render:le,children:ue})):$[49],de=J2($,50,ce,L)?K2($,50,ce,L,r(t,{align:"start",style:ce,children:L})):$[52],fe=J2($,53,se,de)?K2($,53,se,de,r(d,{container:se,children:de})):$[55];return J4($,56,f,ae,fe,N)?K4($,56,f,ae,fe,N,i(a,{open:f,onOpenChange:N,children:[ae,oe,fe]})):$[60]}',
        to: 'function Dn(e){let{conversationUuid:l,currentArtifact:u,hasMenuOpen:f,setHasMenuOpen:p,triggerKeepsItsBox:ee}=e,T=V(l),E=Ze(),D=Object.values(T).reverse().sort(On),j=Ft(),M=ot();if(D.length<2)return null;let I=M.formatMessage({defaultMessage:"Switch between artifacts",id:"mYiLqlDMdl"}),o=M.formatMessage({defaultMessage:"versions",id:"bhuRmwJBaN"}),n=u?.id;return i(b.Root,{open:f,onOpenChange:p,sheetTitle:I,children:[r(b.Trigger,{render:r(y,{variant:"ghost",iconOnly:!0,icon:"ListBullet",className:ee?"ms-1":void 0,"aria-label":I})}),r(b.Popup,{children:r(b.Group,{children:D.map(e=>{let{id:t,title:a,type:s,versions:c}=e,{uuid:l,toolUseId:u}=c[c.length-1],d=c.length>1&&`${c.length} ${o}`;return r(b.Item,{checked:t===n,checkedRole:"radio",labelDir:"auto",description:[d,j[s]].filter(Boolean).join(" \\u00B7 "),"aria-label":[a,j[s],d].filter(Boolean).join(", "),onClick:()=>E({type:"SELECT_ARTIFACT",id:t,versionUuid:l,toolUseId:u}),children:a},t)})})})]})} ',
        evidence: ['checkedRole:"radio",labelDir:"auto"', 'sheetTitle:e', 'icon:"ListBullet"'],
        why: 'Artifact switcher rebuilt on standard CdsDropdown with radio items, labelDir=auto, description, and sheetTitle' },
      { item: 'lib-panel-08b', official: 'cbaae0d6d-C567Gs40.js#Hr', binding: `${DETAIL}#kn`,
        from: 'e.conversationUuid===t.conversationUuid&&e.hasMenuOpen===t.hasMenuOpen',
        to: 'e.conversationUuid===t.conversationUuid&&e.currentArtifact?.id===t.currentArtifact?.id&&e.hasMenuOpen===t.hasMenuOpen',
        evidence: ['{conversationUuid:t,currentArtifactId:n}=e'],
        why: 'switcher memo compares currentArtifact.id so radio checked state updates on switch' },
      { item: 'lib-panel-09a', official: 'cbaae0d6d-C567Gs40.js#Rr', binding: `${DETAIL}#gr`,
        from: '{mutateAsync:o,data:s,reset:c}=pt(t??""),l=s!==void 0,{addError:u}=Le()',
        to: '{mutateAsync:o,data:s,reset:c}=pt(t??""),l=!1,{addError:u,addSuccess:__addSuccess}=Le(),__intl=ot()',
        evidence: ['{addApiError:c,addSuccess:l}=pe()'],
        why: 'Copy to project reads addSuccess and keeps menu item enabled instead of locking for 12s' },
      { item: 'lib-panel-09b', official: 'cbaae0d6d-C567Gs40.js#Rr', binding: `${DETAIL}#gr`,
        from: 'await o({file_name:`${n.title}.${W[n.type].extension()}`,content:n.versions[i].resultState??""})',
        to: 'await o({file_name:`${n.title}.${W[n.type].extension()}`,content:n.versions[i].resultState??""}),__addSuccess(__intl.formatMessage({defaultMessage:"Copied to project",id:"KYVs6Ta+VU"}))',
        evidence: ['l(k(o,"Copied to project","KYVs6T"))'],
        why: 'Copy to project announces success toast ("Copied to project")' },
      { item: 'lib-panel-09c', official: 'cbaae0d6d-C567Gs40.js#Rr', binding: HEADER,
        from: 'ue?.show?je?r(b.Item,{disabled:!0,children:r(J,{defaultMessage:"Copied to project",id:"KYVs6Ta+VU"})},"added-to-project"):r(b.Item,{onClick:Ae,children:r(J,{defaultMessage:"Copy to project",id:"Xmf/Sp7n9T"})},"add-to-project"):null',
        to: 'ue?.show?r(b.Item,{onClick:Ae,children:r(J,{defaultMessage:"Copy to project",id:"Xmf/Sp7n9T"})},"add-to-project"):null',
        evidence: ['F(Y,"Copy to project","Xmf/Sp")'],
        why: 'Copy to project menu item stays enabled and always displays "Copy to project"' },
      { item: 'lib-panel-10', official: 'c20cdd8b7-BOhmieZF.js#i', binding: `${RASTER}#d`,
        from: 'if(l===null||t(l)||n(l))return null;',
        to: 'if(l===null||t(l)||n(l)||/<foreignObject/i.test(e))return null;',
        evidence: ['/<foreignObject/i.test(i)'],
        why: 'reject SVGs containing <foreignObject> before rasterization' },
      { item: 'lib-panel-10b', official: 'c20cdd8b7-BOhmieZF.js#i', binding: `${RASTER}#d`,
        from: 'return l.setAttribute("width",String(p)),l.setAttribute("height",String(m)),{source:new XMLSerializer().serializeToString(l),width:p,height:m}',
        to: 'l.setAttribute("width",String(p)),l.setAttribute("height",String(m));let __inf=e=>Array.from(e).flatMap(e=>{let t="cssRules"in e&&typeof globalThis.CSSRuleList=="function"&&e.cssRules instanceof globalThis.CSSRuleList?__inf(e.cssRules):[];return e instanceof CSSStyleRule&&(e.style.animationIterationCount||e.style.animation.replace(/\\([^()]*\\)/g,"")).split(",").every(e=>e.includes("infinite"))?[e.selectorText,...t]:t}),__sel=`:not(:is(${[\'[style*="infinite"]\',...Array.from(l.ownerDocument?.styleSheets??[]).flatMap(e=>{try{return __inf(e.cssRules)}catch{return[]}})].join()}))`;for(let e of l.querySelectorAll("style"))e.append(`${__sel} { animation-delay: -1000000s !important; transition: none !important }`);for(let e of l.querySelectorAll("animate, animateTransform, animateMotion, set")){let t=/^[+-]?[\\d.]+(?:m?s)?$/.test(e.getAttribute("dur")??"");!/^[+-]?[\\d.]+(?:m?s)?$/.test(e.getAttribute("begin")??"0")||["end","repeatCount","repeatDur"].some(t=>e.hasAttribute(t))||!t&&e.localName!=="set"||(!t||e.getAttribute("fill")==="freeze"?(e.setAttribute("dur","1000s"),e.setAttribute("begin","-999.999s"),e.setAttribute("fill","freeze")):e.remove())}return{source:new XMLSerializer().serializeToString(l),width:p,height:m}',
        evidence: ['animation-delay: -1000000s !important; transition: none !important', 'animate, animateTransform, animateMotion, set'],
        why: 'freeze finite CSS and SMIL animations before serializing SVG to PNG' },
      { item: 'lib-panel-11', official: 'cbaae0d6d-C567Gs40.js#Xr', binding: HEADER,
        from: 'let t=e===void 0?B.formatMessage({defaultMessage:"Switch artifact version",id:"QRpL6J6Txn"}):B.formatMessage({defaultMessage:"Switch artifact version, currently version {versionNum}",id:"ig8B3bgm/r"},{versionNum:e})',
        to: 'let __f=B.formatMessage({defaultMessage:"Switch artifact version",id:"QRpL6J6Txn"}),__l=!Je&&o===a-1?B.formatMessage({defaultMessage:"Latest",id:"adThp5MDl0"}):void 0,t=e===void 0?__f:[`v${e}`,__l].reduce((t,s)=>s?.trim()?B.formatMessage({defaultMessage:"{name}, {detail}",id:"0w62mf"},{name:t,detail:s}):t,__f)',
        evidence: ['f=k(e,"Switch artifact version","QRpL6J")', 'e=p?Je(e,f,p,l):f'],
        why: 'version trigger aria-label composes Switch artifact version, v{n}[, Latest] via {name}, {detail}' },
      // C27 (2026-12-25): official Zr renders shared-55#c7 -> shared-37#nY -> shared-frame#ng (.cds-toolbar-row.cds-toolbar-line,
      // height 45px = --toolbar-lined-h, pad 8/8/9 + 1px divider) instead of 4.16 hn() with inline height: 52px (mI).
      { item: 'lib-panel-12a', official: 'shared-37-C-jfYABJ.js#nY', binding: `${DETAIL}#hn`,
        from: 'function hn(e){let t=e?[A,"draggable"]:null;return{className:n("pe-2 ps-3 flex items-center justify-between gap-2 select-none",t??"py-2"),boxClassName:n("select-none",t),inPanel:t?"artifact in the Mac app":"artifact",leadClassName:"flex min-w-0 flex-1 items-center gap-2"}}',
        to: 'function hn(e){let t=e?["draggable"]:null;return{className:n("cds-toolbar-row cds-toolbar-line flex items-center justify-between select-none",t),boxClassName:n("select-none",t),inPanel:t?"artifact in the Mac app":"artifact",leadClassName:"flex min-w-0 flex-1 items-center gap-1"}}',
        evidence: ['"cds-toolbar-line"', '"cds-toolbar-row"'],
        why: 'panel header row uses cds-toolbar-row cds-toolbar-line (45px lined toolbar) instead of legacy shadow/52px Mac row' },
      { item: 'lib-panel-12b', official: 'cbaae0d6d-C567Gs40.js#Zr', binding: HEADER,
        from: 'ft=V?oe:void 0,',
        to: 'ft=void 0,',
        evidence: ['keepsLine:s'],
        why: 'drop legacy inline height: 52px (mI) so ArtifactHeader aligns to the 45px --toolbar-lined-h Chat titlebar' },
    ]),
  );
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
