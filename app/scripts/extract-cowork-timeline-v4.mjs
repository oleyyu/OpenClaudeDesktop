// Cowork / Chat turn timeline, 4.16336.0 (U-ALL-FIX-1126, 11-24 REPORT §4 item 8 "BU/Px timeline"; chat-conversation-r4-04,
// cowork-r4-10): the official assistant-turn timeline of cc1aae219 sliced into src/generated/cowork-timeline-v4.
//
//   cc1aae219-BbSf__8R  HU  TurnTimeline  (chunk-internal; `var HU = w(BU)`): the message renderer JY draws every assistant
//                       turn's blocks through it (`m(HU,{animateFirstLabel:X,blocks:$r,…,renderBlock:Or,…})`): the status pill
//                       ("Thought for …s" / the steps summary, FU/IU), the collapsible timeline of tool / thinking blocks
//                       (c05b96c7f Xi = Px: maxVisibleTools folding, ghost eviction, timeline-fade-in/out) and the done
//                       indicator. Each block is drawn by the caller's renderBlock (official: JY's Or, per block type).
//
// Not in this graph (closure evidence, WORKING_LINE_EXPLORE dry runs 2026-11-26, cowork/fix/notes.md):
//   - cc1aae219 VG (present_files → the "Shared files" deliverable card, onOpenWiggleFile / onDownloadAll): 68 chunks, 4740
//     bindings (shared-0 1029, shared-62 613, shared-183 601, shared-92 396, shared-123 309 …: the claude.ai file, query,
//     router and Drive graph), ~1300 of them cds-core-held copies.
//   - cc1aae219 MR (file-card-stack → IR → WL "Open in {app}" / Show in Finder / Google Drive): 60 chunks, same app graph.
//   Both stay host boundaries until that graph is sliced (cds-core / Prep work), see the lane notes.
//
// Machinery: the shared runSlicer engine (scripts/extract-working-line.mjs), sourceContract scripts/official-4.16336.0.mjs,
// sharedGraph 'cds-core' (CDS names are cds-core publicNames; a binding cds-core holds without one is sliced again only when
// it is not module state). Roots are located by AST: the one top-level declaration of its chunk whose raw text contains the
// probe and whose prettier form carries every feature, under its reviewed local and export alias, with its raw sha256 pinned.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import * as official from './official-4.16336.0.mjs';
import { runSlicer, readSource, featureText, assertFeatures } from './extract-working-line.mjs';
import { ports6 } from './official-6-ports.mjs';
import { portsLive, mergeRewrites } from './official-live-ports.mjs';
// claude-6.28899.6-1to1-20261130 lane cowork, item cowork-13 (FIDELITY POLICY 3): the 6.28899.6 file-kind change (shared-31
// G_ / M_ / N_) ported onto this 4.16336.0 cut of shared-9 mT as cited runSlicer rewrites (scripts/cowork-6-ports.mjs).
import { fileKindPorts6 } from './cowork-6-ports.mjs';

const root = path.resolve(import.meta.dirname, '..');
const generatedRoot = path.join(root, 'src/generated');
export const COWORK_TIMELINE_V4_OUTPUT = 'src/generated/cowork-timeline-v4';
const ADAPTER_FILE = 'src/source-cowork-timeline-v4-adapters.jsx';
const sha = bytes => createHash('sha256').update(bytes).digest('hex');

// The cds-core graph this area was reviewed against (cds-core wave cc3, the same manifest chat-messages-v4 pins).
export const CDS_CORE_MANIFEST_SHA256 = '07bebd7b6e8a871a2404f11e616d3fcd51ab01ccc18bdbb5cd3fa755d1bd66e9';

export const ROW = 'cc1aae219-BbSf__8R.js';
export const TIMELINE = 'c05b96c7f-3na38kSt.js';
const TARGETS = { [ROW]: 'turn-timeline.mjs', [TIMELINE]: 'timeline-blocks.mjs' };
const target = file => TARGETS[file] ?? `${/^(shared-\d+|shared-frame|vendor-[a-z]+|c[0-9a-f]+)-/.exec(file)[1]}.mjs`;

// ── Roots: file -> local -> { name, export (the chunk's own alias, null: chunk-internal), probe (raw), features } ──────
// Deliverable card pieces (cowork-r4-10 fix2, the closest safe variant of Q10 while VG / MR stay out of reach): the copy,
// the stack class and the type line the official file card stack draws, each a small self-contained declaration.
//   MH  the file-action label ("Sharing files" / "Shared files" for the present action, HG / WG's row text)
//   kR  MR's file-card-stack className (`flex flex-col gap-2` + `py-2` + the message block inset)
//   ER  hR's kind -> { IconComponent, label } table ("Document", "Spreadsheet", "Presentation" …)
//   shared-9 mT / fT  hR's Dg (file kind by name) and Mg (displayName / displayExt)
//   shared-38 Wa  hR's bg, the " · " separator between kind label and extension
export const SHARED9 = 'shared-9-BgdM6Y1f.js';
export const SHARED38 = 'shared-38-DyF0_Fim.js';
export const ROOTS = {
  [ROW]: {
    HU: { name: 'TurnTimeline', export: null, probe: 'HU=w(BU)', features: ['var HU = w(BU);'] },
    MH: { name: 'fileActionLabel', export: null, probe: 'function MH(e,t,n,r){switch(e){case"create"',
      features: ['case "present":', 'defaultMessage: "Sharing files"', 'defaultMessage: "Shared files"'] },
    kR: { name: 'fileCardStackClassName', export: null, probe: 'function kR(e,t){return p("flex flex-col gap-2"',
      features: ['"ps-[var(--msg-block-inset,0.5rem)]"', '(e === "sheet" ? "pb-2 pt-4" : "py-2")'] },
    ER: { name: 'fileKindLabels', export: 'yn', probe: 'function ER(){return{code:{IconComponent:yR',
      features: ['defaultMessage: "Document"', 'defaultMessage: "Spreadsheet"', 'defaultMessage: "Presentation"'] },
  },
  [SHARED9]: {
    mT: { name: 'fileKind', export: 'F', probe: 'function mT(e){if(e==="SKILL.md")return"skill"', features: ['if (e === "SKILL.md") return "skill";'] },
    fT: { name: 'fileDisplayName', export: 'P', probe: 'function fT(e,t){return dT(t)', features: ['displayExt: null'] },
  },
  [SHARED38]: {
    Wa: { name: 'FileTypeSeparator', export: 'k', probe: 'function Wa(){return _e()==="sheet"?Va:Ha}', features: ['return _e() === "sheet" ? Va : Ha;'] },
  },
};
export const ROOT_PINS = {
  'cc1aae219-BbSf__8R.js#HU': '3b6ad2e32adedb471e570d1acd476ca4164d747cd34982408c294a00060517a3',
  'cc1aae219-BbSf__8R.js#MH': 'be09dd68b1c067fe9f16d5bb0a7519349e7d1f926b74b5aec899dbd19a93a260',
  'cc1aae219-BbSf__8R.js#kR': 'c850131977de5f6d83cfd4788b50eaaa779954a92685844ecf534d2fa15a0469',
  'cc1aae219-BbSf__8R.js#ER': '9ee4775092ec300faa4dafbc8c59b5745857cb379d55a0c12cc862542ce53376',
  'shared-9-BgdM6Y1f.js#mT': 'b5119bd0472bc1a673867fc499e19d96ca5fceabc08a4b2b4e897c7250f9395e',
  'shared-9-BgdM6Y1f.js#fT': '070e1f113173b71153f3e1036aa2a07c4fdd878a3ae0b642052bd98e94fa2436',
  'shared-38-DyF0_Fim.js#Wa': 'e27e4766a12742531808e8a0ff4011478834e75ffdd57b0266d5e8ff2c6c2bdd',
};

// Inner declarations the roots must still reach, with their prettier features.
export const INNER = {
  // BU: the timeline body HU memoises (readable cc1aae219 23207).
  'cc1aae219-BbSf__8R.js#BU': ['blocks: t,', 'isStreaming: n,', 'statusText: r,', 'turnIsOver: i,', 'turnMayResume: a,', 'renderBlock: o,',
    'maxVisibleTools: b,', 'previewThinking: S,', 'statusPillSummarySuffix: B,', 'groupFooter: H,', 'collapsedFooter: U,', 'pe = b === void 0 ? 3 : b,'],
  // c05b96c7f Xi (Px, export Xi): the visible-block window (needsUserInput keeps approvals / AskUserQuestion visible).
  'c05b96c7f-3na38kSt.js#Xi': ['renderBlock: n,', 'isTimelineExpanded: i,', 'fadeOnStatusChange: a,', 't.name === "AskUserQuestion"', 'u(Zi, {'],
  // c05b96c7f qi: thinking blocks fold unless previewThinking, the last maxVisibleTools non-text blocks stay visible.
  'c05b96c7f-3na38kSt.js#qi': ['if (s === "thinking" && !t.previewThinking?.(o)) continue;', 'let c = t.needsUserInput(o);'],
};

// ── Host boundaries: file#local -> { name (export of the adapter module), from, features } ───────────────────────────────
const RS = 'src/source-routines-shared-adapters.jsx';
export const HOST_ADAPTERS = {
  // react-intl useIntl / FormattedMessage over the local catalog (the same boundary chat-messages-v4 uses).
  'vendor-intl-BJgYK7RA.js#q': { name: 'useIntl', from: RS, features: ['return (Mt(e), e);'] },
  'vendor-intl-BJgYK7RA.js#Gt': { name: 'FormattedMessage', from: RS, features: ['var Gt = a(Wt, Ut);'] },
};
export const ADAPTER_PINS = {
  'vendor-intl-BJgYK7RA.js#q': 'edf793bc7b87ae9a38cea39d25d752a5bcfef1d492e06a2219e120311feaaec0',
  'vendor-intl-BJgYK7RA.js#Gt': 'bde2ec1630e0a679fa4135cf75389568e77fa98fdcb08519af8104d5306ff5b5',
};

// D1 (one copy of module state): framer-motion (vendor-motion AnimatePresence ul / motion fd and their 577-binding
// closure) is working-line-v4's; linked, never sliced a second time.
export const LINKED_AREAS = [
  { area: 'working-line-v4', modules: ['vendor-motion.mjs'] },
  // shared-5 Ud (Presence, with its lazy motion context and registry) is code-composer-v4's (chat-composer-presence.mjs).
  { area: 'code-composer-v4', modules: ['chat-composer-presence.mjs'] },
  // vendor-icons a (the phosphor IconContext) / o (IconBase) behind ER's icons are cowork-scheduled-v4's.
  { area: 'cowork-scheduled-v4', modules: ['vendor-icons-Ik4Kjn0I.mjs'] },
];
const linkedCopies = {};

const SUPPORT = ['shared-frame-CJdE5Ria.js', 'shared-0-CnnWnVrT.js', 'shared-25-D-aF0gt9.js', 'shared-183-B2N6Zy4J.js',
  'shared-1-D1bGaTaN.js', 'shared-153-DMw2VzSq.js', 'shared-212-BHMAi0oa.js', 'shared-2-CsjIBQD8.js', TIMELINE];
const modules = [
  ...Object.entries(ROOTS).map(([file, roots]) => ({
    source: file, target: target(file), internal: Object.values(roots).some(r => r.export === null),
    exports: Object.fromEntries(Object.entries(roots).map(([local, r]) => [local, r.name])),
    features: Object.fromEntries(Object.entries(roots).map(([local, r]) => [local, r.features])),
  })),
  ...SUPPORT.map(source => ({ source, target: target(source) })),
];

const rawCallSites = [
  { source: ROW, role: 'JY draws every assistant turn through HU (blocks, renderBlock, the status pill and the folded timeline)',
    features: ['m(HU,{animateFirstLabel:X,blocks:$r,expandable:mi,isStreaming:hi,turnIsOver:gi,turnMayResume:_i,renderBlock:Or,showSpark:vi,suppressWorkingStatus:ae,showDoneIndicator:yi,doneIndicatorSize:"md",maxVisibleTools:bi,',
      'statusPillClassName:"ps-[var(--msg-text-inset,0.5rem)] py-[var(--msg-pill-py,0.375rem)]",timelineClassName:"ps-[var(--msg-text-inset,0.5rem)]"', 'HU=w(BU)'] },
  { source: ROW, role: 'present_files blocks go to VG (the Shared files card, not in this graph: host boundary)',
    features: ['present_files"){ot=HG(i);break bb1}', 'ot=VG(i,{conversationUuid:k.conversationUuid,messageUuid:k.messageUuid,shareType:k.shareType,presentFiles:S,onOpenWiggleFile:k.onOpenWiggleFile'] },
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
      const alias = [...src.exported].find(([, l]) => l === local)?.[0] ?? null;
      if (alias !== spec.export) throw Error(`${file}#${local}: export alias ${alias}, reviewed ${spec.export}`);
      const declarationSha256 = sha(rawText(src, hits[0]));
      const pin = ROOT_PINS[`${file}#${local}`];
      if (pin === undefined) throw Error(`${file}#${local}: no reviewed pin`);
      if (pin !== null && pin !== declarationSha256) throw Error(`${file}#${local}: declaration ${declarationSha256} differs from the reviewed pin ${pin}`);
      found.push({ file, local, name: spec.name, export: alias, declarationSha256, pinned: pin !== null });
    }
  }
  return found;
}

async function checkInner(cache) {
  const out = [];
  for (const [key, features] of Object.entries(INNER)) {
    const [file, local] = key.split('#');
    const src = await readSource(file, cache, official.ionSource);
    const entry = src.top.get(local);
    if (!entry || entry.kind === 'import') throw Error(`inner ${key} is not a declaration`);
    assertFeatures(`inner ${key}`, await featureText(src, entry), features);
    out.push({ key, sha256: sha(rawText(src, entry)) });
  }
  return out;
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
    if (pin === undefined) throw Error(`adapter ${key}: no reviewed pin`);
    if (pin !== null && pin !== declarationSha256) throw Error(`adapter ${key}: declaration ${declarationSha256} differs from the reviewed pin ${pin}`);
    out.push({ original: key, name: spec.name, hostAdapter: spec.from ?? ADAPTER_FILE, declarationSha256, pinned: pin !== null });
  }
  return out;
}

// The host adapter module answers exactly the adapted names, each re-exported from the host adapter that documents it.
async function assertAdapterModule() {
  const text = await fs.readFile(path.join(root, ADAPTER_FILE), 'utf8');
  const exported = new Map();
  for (const m of text.matchAll(/export \{([^}]*)\} from "\.\/([\w.-]+)";/g))
    for (const name of m[1].split(',').map(s => s.trim()).filter(Boolean)) exported.set(name, `src/${m[2]}`);
  for (const m of text.matchAll(/^export (?:function|const) (\w+)/gm)) exported.set(m[1], null);
  const wanted = new Map(Object.values(HOST_ADAPTERS).map(a => [a.name, a.from]));
  for (const [name, from] of wanted) if (!exported.has(name) || exported.get(name) !== from)
    throw Error(`${ADAPTER_FILE}: ${name} is not ${from ? `re-exported from ${from}` : 'defined here'}`);
  for (const name of exported.keys()) if (!wanted.has(name)) throw Error(`${ADAPTER_FILE}: ${name} is not an adapter of this graph`);
}

async function cdsCorePin() {
  const now = sha(await fs.readFile(path.join(generatedRoot, 'cds-core/manifest.json')));
  if (now !== CDS_CORE_MANIFEST_SHA256)
    throw Error(`cds-core manifest is ${now}, not the reviewed ${CDS_CORE_MANIFEST_SHA256}: re-run, review the cowork-timeline-v4 closure and update CDS_CORE_MANIFEST_SHA256`);
  return now;
}

export function coworkTimelineV4Config() {
  return {
    name: 'turn timeline (4.16336.0)', generator: 'extract-cowork-timeline-v4.mjs', output: path.join(root, COWORK_TIMELINE_V4_OUTPUT),
    adapterModule: '../../source-cowork-timeline-v4-adapters.jsx', adapterFile: ADAPTER_FILE, adapters: {},
    localAdapters: Object.fromEntries(Object.entries(HOST_ADAPTERS).map(([key, a]) => [key, { name: a.name, features: a.features }])),
    modules, rawCallSites, linkedCopies, sharedGraph: 'cds-core', generatedRoot, sourceContract: official, linkedAreas: LINKED_AREAS,
    referenceVersion: official.referenceVersion, referenceSnapshot: official.referenceSnapshot, source: official.ionSource,
    vendor: { [official.vendorFrame]: official.reactAliases },
  };
}
export const probeConfig = coworkTimelineV4Config;

export async function extractCoworkTimelineV4({ check = false, dryRun = false } = {}) {
  const cdsCore = await cdsCorePin();
  const cache = new Map();
  const roots = await locateRoots(cache);
  const inner = await checkInner(cache);
  const adapters = await pinAdapters(cache);
  await assertAdapterModule();
  const linked = {};
  for (const { area } of LINKED_AREAS) linked[area] = sha(await fs.readFile(path.join(generatedRoot, area, 'manifest.json')));
  const cfg = {
    ...coworkTimelineV4Config(),
    async artifacts(m) {
      for (const key of Object.keys(INNER)) {
        const [file, local] = key.split('#');
        if (!m.modules.some(mod => mod.source === file && mod.bindings.some(b => (typeof b === 'string' ? b : b.name) === local))) throw Error(`inner ${key} is no longer reached`);
      }
      return {
        'index.mjs': `// Semantic names for the turn timeline roots (${official.referenceVersion}); generated by extract-cowork-timeline-v4.mjs.\n`
          + Object.entries(ROOTS).map(([file, rs]) => `export { ${Object.values(rs).map(r => r.name).join(', ')} } from "./${target(file)}";`).join('\n') + '\n',
        'provenance.json': JSON.stringify({
          referenceVersion: official.referenceVersion, referenceSnapshot: official.referenceSnapshot, generator: 'scripts/extract-cowork-timeline-v4.mjs',
          sharedGraph: { area: 'cds-core', manifestSha256: cdsCore }, linkedAreas: linked, roots, inner, adapters,
          hostBoundaries: {
            'cc1aae219-BbSf__8R.js#VG': 'present_files Shared files card: closure 68 chunks / 4740 bindings (claude.ai file, query, router, Drive graph); host deliverable card stays',
            'cc1aae219-BbSf__8R.js#MR': 'file-card-stack (IR, WL Open in / Show in Finder / Google Drive): closure 60 chunks, same app graph; the host card (source-deliverables.jsx) draws its stack with kR, each file as shared-38 qa (chat-artifact-card-v4 ArtifactBlock) with ER / mT / fT / Wa type line',
            'c86bf9d9f-CfZbvpoT.js#xi': 'hR tn = LL().OpenActions (local_session open / reveal menu, 544 cache slots, desktop file graph): host Open + Show in Finder buttons in the official action slot',
          },
        }, null, 2) + '\n',
      };
    },
  };
  const rewrites = mergeRewrites(
    await ports6(fileKindPorts6()),
    await portsLive([
      {
        item: 'cowork-session-timeline-2',
        official: 'shared-984-DsbUuEVo.js#so',
        binding: `${ROW}#kR`,
        from: '!t&&(e==="sheet"?"pb-2 pt-4":"py-2")',
        to: '!t&&"pb-2 pt-4"',
        evidence: ['!e&&"pb-2 pt-4"'],
        why: 'always use pb-2 pt-4 on non-compact file card stack regardless of layout',
      },
      {
        item: 'cowork-session-timeline-3',
        official: 'c3e2391e3-CXAAoTAm.js#Uc',
        binding: `${ROW}#IU`,
        from: 'className:p("inline-flex shrink-0 opacity-0 transition-opacity duration-200 group-hover/status:opacity-100 group-focus-visible/status:opacity-100",W.working&&"text-secondary dark:text-[color:var(--muted-as-secondary,var(--cds-text-muted))]")',
        to: 'className:p("inline-flex shrink-0 opacity-0 transition-opacity duration-200 group-hover/status:opacity-100 group-focus-visible/status:opacity-100 touch:opacity-100",W.working&&"text-secondary")',
        evidence: ['group-focus-visible/status:opacity-100 touch:opacity-100",n.working&&"text-secondary"'],
        why: 'add touch:opacity-100 and use text-secondary on tool-status-caret',
      },
      {
        item: 'cowork-session-timeline-4',
        official: 'c3e2391e3-CXAAoTAm.js#Uc',
        binding: `${ROW}#IU`,
        from: 'se=ne?"text-text-300":"text-text-500",le=ne?"hover:text-text-200":"hover:text-text-300",ue=J2($,22,se,le)?K2($,22,se,le,p("group/status flex flex-1 min-w-0 items-center gap-2 py-1 text-sm text-start","cursor-pointer",se,le)):$[24],de=J1($,25,se)?K1($,25,se,p("group/status flex flex-1 min-w-0 items-center gap-2 py-1 text-sm text-start",se)):$[26],',
        to: 'se="text-secondary",le="",ue=J2($,22,se,le)?K2($,22,se,le,p("group/status flex flex-1 min-w-0 items-center gap-2 py-1 text-sm text-start text-secondary","cursor-pointer")):$[24],de=J1($,25,se)?K1($,25,se,p("group/status flex flex-1 min-w-0 items-center gap-2 py-1 text-sm text-start text-secondary")):$[26],',
        evidence: ['"group/status flex flex-1 min-w-0 items-center gap-2 py-1 text-sm text-start text-secondary","cursor-pointer"', '"group/status flex flex-1 min-w-0 items-center gap-2 py-1 text-sm text-start text-secondary"'],
        why: 'align tool-status-pill text color to text-secondary',
      },
      {
        item: 'cowork-session-timeline-5',
        official: 'c3e2391e3-CXAAoTAm.js#Uc',
        binding: `${ROW}#IU`,
        from: 'className:p("pt-1 motion-reduce:transition-none",ne?"opacity-100 transition-opacity duration-150":"opacity-0")',
        to: 'className:p("motion-reduce:transition-none",ne?"opacity-100 transition-opacity duration-150":"opacity-0")',
        evidence: ['"motion-reduce:transition-none",s?"opacity-100 transition-opacity duration-150":"opacity-0"'],
        why: 'remove pt-1 offset from tool-status-spark inner container',
      },
    ]),
  );
  return runSlicer({ ...cfg, rewrites }, { check, dryRun });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--locate')) {
    const cache = new Map();
    for (const f of await locateRoots(cache)) console.log('root', `${f.file}#${f.local}`, f.declarationSha256, f.pinned ? 'pinned' : 'UNPINNED');
    for (const i of await checkInner(cache)) console.log('inner', i.key, i.sha256);
    for (const a of await pinAdapters(cache)) console.log('adapter', a.original, a.declarationSha256, a.pinned ? 'pinned' : 'UNPINNED');
  } else await extractCoworkTimelineV4({ check: process.argv.includes('--check'), dryRun: process.argv.includes('--dry-run') });
}
