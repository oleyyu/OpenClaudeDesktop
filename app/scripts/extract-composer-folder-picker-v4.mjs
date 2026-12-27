// Cowork folder picker, 4.16336.0 source contract (composer lane, U-ALL-FIX-1126 新增第 8 题 "UY/LY 文件夹选择器": the
// official folder / project picker the Cowork composer chin renders, cut from the frozen 4.16336.0 snapshot into its own
// graph src/generated/composer-folder-picker-v4 (a new graph: no existing area's manifest changes).
//
//   cowork-folder-picker.mjs  shared-8-BqfCbkJd LY (no export alias; shared-8 UY and shared-19 nw → Xc call it) as
//                       CoworkFolderPicker: the trigger (CdsButton with the selection label `{name} +{more}`, the folder /
//                       project / git icon, the caret, the selection chip's "Remove {label}" press, the collapsed
//                       icon-only variant with its count badge, the "Add folder" locked variant) inside its CDS Dropdown
//                       Root / Tooltip, the sr-only "Removed {name}" status, and its popup (shared-5 YJ, a lazy
//                       CoworkFolderPickerPopup entry whose loading frame qJ / BJ is sliced too). Its own closure: FY, IY,
//                       RY, oU / sU (font-class filter), shared-92 mk (path basename) / xC (interface font), shared-5 the
//                       popup contexts WJ / GJ and the lazy entry JJ (cds-core's lazy-component factory W$).
//
// Machinery: the shared runSlicer engine (scripts/extract-working-line.mjs, unchanged):
//   - sourceContract scripts/official-4.16336.0.mjs; sharedGraph 'cds-core' (CdsButton / CdsIcon / CdsTooltip /
//     CdsDropdown / CdsSkeleton, the lazy entry factory, the bo menu-open context), its reviewed manifest sha256 pinned;
//   - linkedAreas (D1): routines-shared-v4 (React Compiler memo helpers, shared-0 wI), code-composer-v4 (shared-frame I2 /
//     Z5), session-rail-kit-v4 (memo helpers, shared-123 v$ the lazy-handle hook), files-changes-v4. Every binding one of
//     them holds and exports is imported from it, never cut again;
//   - host boundaries as localAdapters (file#local -> the export of src/source-composer-folder-picker-adapters.jsx):
//       vendor-intl q / Gt     the host intl (useHostIntl / HostFormattedMessage, cds-core-adapter.mjs) — zh copy;
//       shared-5 HJ            the popup chunk loader (`import("./c2b3e8506-DDera_r-.js")`): the official popup chunk
//                              (c2b3e8506 ke, 132 bindings of search / filter / project rows / trust dialogs over the
//                              claude.ai project service) is not cut; the host popup lists its own folders;
//       shared-0 BO            `globalThis["claude.web"]?.FileSystem`: the host answers whether it can browse for a folder.
// The root is located on the official AST: the only top-level declaration of its chunk whose raw text has the probe and
// whose prettier form carries every feature, its raw declaration sha256 pinned (ROOT_PINS). No pin is ever refreshed by a
// script (`--locate` prints them for review).
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import * as official from './official-4.16336.0.mjs';
import { runSlicer, readSource, featureText, assertFeatures } from './extract-working-line.mjs';
import { rewrite6 } from './official-6-picks.mjs';
import { portsLive, mergeRewrites } from './official-live-ports.mjs';

const root = path.resolve(import.meta.dirname, '..');
const generatedRoot = path.join(root, 'src/generated');
export const FOLDER_PICKER_V4_OUTPUT = 'src/generated/composer-folder-picker-v4';
export const ADAPTER_FILE = 'src/source-composer-folder-picker-adapters.jsx';
const sha = bytes => createHash('sha256').update(bytes).digest('hex');

// The cds-core graph this area was reviewed against.
export const CDS_CORE_MANIFEST_SHA256 = '07bebd7b6e8a871a2404f11e616d3fcd51ab01ccc18bdbb5cd3fa755d1bd66e9';

export const PICKER = 'shared-8-BqfCbkJd.js';
const SHARED5 = 'shared-5-u8kha2eH.js';
const SHARED0 = 'shared-0-CnnWnVrT.js';

// ── Root: file -> local -> { name, export (the chunk's own alias, null: unexported), probe (raw), features (prettier) } ──
export const ROOTS = {
  [PICKER]: {
    LY: { name: 'CoworkFolderPicker', export: null, probe: 'selectedChatProjectUuids:c',
      features: ['selectedFolders: t,', 'pinnedTargets: n,', 'recentTargets: r,', 'plainTrigger: M,', 'selectionChip: j,',
        'ne = w === void 0 || w,', 'oU("text-[14px]/[1.4] font-[430] [font-variation-settings:normal]")',
        'id: "o3cG7RdT6E"', 'id: "jOJqwS0LAj"', 'id: "2tMSoo6B83"', '"data-testid": "cowork-folder-select-badge"',
        '"data-picker-label": !0,', 'g(Q.Trigger, { render: xt })', 'b(Q.Root, {', 'modal: !1,'] },
  },
};
export const ROOT_PINS = {
  'shared-8-BqfCbkJd.js#LY': 'c351974a06880326d469a8db05fb560a23c96b3dabe5542e059f32934cd45e22',
};

// ── Host boundaries: file#local -> { name (export of the adapter module), features } ─────────────────────────────────
export const HOST_ADAPTERS = {
  [`${official.vendorIntl}#q`]: { name: 'useHostIntl', features: ['let e = l(K);', 'return (Mt(e), e);'] },
  [`${official.vendorIntl}#Gt`]: { name: 'HostFormattedMessage', features: ['Gt = a(Wt, Ut)'] },
  [`${SHARED5}#HJ`]: { name: 'loadCoworkFolderPickerPopup', features: ['import("./c2b3e8506-DDera_r-.js")'] },
  [`${SHARED0}#BO`]: { name: 'coworkFolderBridge', features: ['globalThis["claude.web"]?.FileSystem'] },
};
export const ADAPTER_PINS = {
  [`${official.vendorIntl}#q`]: 'edf793bc7b87ae9a38cea39d25d752a5bcfef1d492e06a2219e120311feaaec0',
  [`${official.vendorIntl}#Gt`]: 'bde2ec1630e0a679fa4135cf75389568e77fa98fdcb08519af8104d5306ff5b5',
  [`${SHARED5}#HJ`]: 'd48bbb802ef273d2365c998ef80ad138cbae1451af8438a3e656fa39e83e66eb',
  [`${SHARED0}#BO`]: '488875013f25e15f8cb15e1e79a7a68302af07c36824f9bc9b36b345672313d8',
};
for (const key of Object.keys(HOST_ADAPTERS)) if (!Object.hasOwn(ADAPTER_PINS, key)) throw Error(`adapter ${key}: no reviewed pin`);

const linkedCopies = {};
// pass 2 Core (U-ALL-FIX-1126, D1): shared-92 mk (path basename) has one 4.16336.0 owner, r3b-tasks (path-basename.mjs exports
// it as pathBasename; r3b-tasks-subtask asserts no other graph cuts it), so it is linked from there, not cut again.
// (was: ['routines-shared-v4', 'code-composer-v4', 'files-changes-v4', 'session-rail-kit-v4'])
export const LINKED_AREAS = ['routines-shared-v4', 'code-composer-v4', 'files-changes-v4', 'session-rail-kit-v4', 'r3b-tasks'];
const modules = [
  { source: PICKER, target: 'cowork-folder-picker.mjs', exports: { LY: 'CoworkFolderPicker' }, internal: true, features: { LY: ROOTS[PICKER].LY.features } },
  // The originals the root reads that no linked graph exports, one module per chunk.
  { source: SHARED5, target: 'shared-5.mjs' },
  { source: 'shared-92-BOgyxePb.js', target: 'shared-92.mjs' },
];

// Pinned on the minified bytes (each exactly once): UY (the Cowork composer's picker) renders LY with showOutline off and
// the "Work in a project or folder" placeholder; shared-19 nw (the hub home's project slot) reaches LY through Xc.
const rawCallSites = [
  { source: PICKER, role: 'shared-8 UY: the Cowork picker renders LY without an outline, placeholder eTP2WIUJLu',
    features: ['showOutline:!1,multiSelect:', 'defaultMessage:"Work in a project or folder",id:"eTP2WIUJLu"'] },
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
    out.push({ original: key, name: spec.name, hostAdapter: ADAPTER_FILE, declarationSha256, pinned: pin !== null });
  }
  return out;
}

// The adapter module exports every adapted name (and nothing the graph does not adapt, besides the host context).
async function assertAdapterModule() {
  const text = await fs.readFile(path.join(root, ADAPTER_FILE), 'utf8');
  const exported = new Set();
  for (const m of text.matchAll(/export (?:const|function|async function) ([\w$]+)/g)) exported.add(m[1]);
  for (const m of text.matchAll(/export \{([^}]*)\} from "[^"]+";/g)) for (const n of m[1].split(',').map(s => s.trim()).filter(Boolean)) exported.add(n);
  const wanted = new Set(Object.values(HOST_ADAPTERS).map(a => a.name));
  for (const name of wanted) if (!exported.has(name)) throw Error(`${ADAPTER_FILE} does not export ${name}`);
  for (const name of exported) if (!wanted.has(name) && name !== 'FolderPickerHostContext') throw Error(`${ADAPTER_FILE}: ${name} is not an adapter of this graph`);
}

async function cdsCorePin() {
  const now = sha(await fs.readFile(path.join(generatedRoot, 'cds-core/manifest.json')));
  if (now !== CDS_CORE_MANIFEST_SHA256)
    throw Error(`cds-core manifest is ${now}, not the reviewed ${CDS_CORE_MANIFEST_SHA256}: re-run, review the composer-folder-picker-v4 closure and update CDS_CORE_MANIFEST_SHA256`);
  return now;
}

export function folderPickerV4Config() {
  return {
    name: 'cowork folder picker (4.16336.0)', generator: 'extract-composer-folder-picker-v4.mjs', output: path.join(root, FOLDER_PICKER_V4_OUTPUT),
    adapterModule: '../../source-composer-folder-picker-adapters.jsx', adapterFile: ADAPTER_FILE, adapters: {},
    localAdapters: Object.fromEntries(Object.entries(HOST_ADAPTERS).map(([key, a]) => [key, { name: a.name, features: a.features }])),
    modules, callSites: [], rawCallSites, linkedCopies, sharedGraph: 'cds-core', generatedRoot, sourceContract: official, linkedAreas: LINKED_AREAS,
    referenceVersion: official.referenceVersion, referenceSnapshot: official.referenceSnapshot, source: official.ionSource,
    vendor: { [official.vendorFrame]: official.reactAliases },
  };
}
export const probeConfig = folderPickerV4Config;

export async function extractFolderPickerV4({ check = false, dryRun = false } = {}) {
  const cdsCore = await cdsCorePin();
  const cache = new Map();
  const roots = await locateRoots(cache);
  const adapters = await pinAdapters(cache);
  for (const r of roots) if (!r.pinned) throw Error(`root ${r.file}#${r.local}: unpinned (review it with --locate)`);
  for (const a of adapters) if (!a.pinned) throw Error(`adapter ${a.original}: unpinned (review it with --locate)`);
  await assertAdapterModule();
  const linked = {};
  for (const area of LINKED_AREAS) linked[area] = sha(await fs.readFile(path.join(generatedRoot, area, 'manifest.json')));
  // Composer lane, 6.28899.6 1:1 run (composer-19, port-with-citation: cds-core stays 4.16336.0, this graph cannot be
  // re-sliced from 6.28899.6): shared-49-Ucjo_u1E.js zx (4.16336.0 LY) draws the selection badge with text-on-accent (was
  // text-oncolor-100) and the outlined trigger with "border bg-surface-3 text-secondary" (was "border border-border-300 …").
  // zx's new "Added {name}" / "Removed {name}" status announcement is logic, not a literal: not ported here.
  const zx = { file: 'shared-49-Ucjo_u1E.js', local: 'zx', pin: '8e6a58bf578994506ba099fc9457523e9c0ff1c4398c75419a98a361c3c2af9e' };
  const rewrites = { 'shared-8-BqfCbkJd.js#LY': [
    await rewrite6({ ...zx, evidence: 'leading-none text-on-accent ring-1 ring-bg-000' },
      { from: 'leading-none text-oncolor-100 ring-1 ring-bg-000', to: 'leading-none text-on-accent ring-1 ring-bg-000', why: 'composer-19 badge text colour' }),
    await rewrite6({ ...zx, evidence: 'className:`relative ${le?"border bg-surface-3 text-secondary":""}`' },
      { from: 'className:`relative ${ne?"border border-border-300 bg-surface-3 text-secondary":""}`', to: 'className:`relative ${ne?"border bg-surface-3 text-secondary":""}`', why: 'composer-19 outlined wrapper border' }),
    await rewrite6({ ...zx, evidence: 'justify-between ${le?"border bg-surface-3 text-secondary":Se}' },
      { from: 'justify-between ${ne?"border border-border-300 bg-surface-3 text-secondary":ue}', to: 'justify-between ${ne?"border bg-surface-3 text-secondary":ue}', why: 'composer-19 outlined trigger border' }),
    // Round 2 (composer-19): zx's yt writes "Added {name}" (u1vrTXK3EB) into its sr-only role=status span (state pt / mt,
    // a repeat gets a trailing no-break space so it is read again) and hands the popup that announcer as
    // focusAfterProjectPick (St = () => bt(xt)). Here the announcer is LY's own status state (at / ot, the span 4.16336.0
    // already draws for "Removed {name}") and takes the picked project's name from the host popup, because the host popup
    // (c2b3e8506 je is not cut) calls it at close time, before LY re-renders with the new selection label (xt). zx's
    // focusInput (vt, shared-33 bo) is the host popup's (FolderPickerHostContext focusInput), called right after.
    await rewrite6({ ...zx, evidence: ['xe.formatMessage({defaultMessage:"Added {name}",id:"u1vrTXK3EB"},{name:e});mt(e=>e===t?`${t}\\u00a0`:t)', 'focusAfterProjectPick:St,onClose:Me'] },
      { from: 'menuOpen:pe,onClose:we}', to: 'menuOpen:pe,focusAfterProjectPick:e=>{let t=Z.formatMessage({defaultMessage:"Added {name}",id:"u1vrTXK3EB"},{name:e});ot(e=>e===t?`${t}\\u00a0`:t)},onClose:we}',
        why: 'composer-19 "Added {name}" status after a project pick' }),
  ] };
  // chat-cowork-live-482626-20261219 (CMP-09, port-with-citation; cds-core stays 4.16336.0):
  // live dt (shared-767) draws its trigger caret through shared-frame-CnPzUlNh.js#gi ("shrink-0 opacity-60", "-me-0.5"),
  // dropping the removed "text-muted-as-secondary" class on both CaretDown instances of LY.
  const rewritesLive = await portsLive([
    { item: 'CMP-09-caret-inline', official: 'shared-frame-CnPzUlNh.js#gi', binding: `${PICKER}#LY`,
      from: 'name:"CaretDown",customSize:12,className:"text-muted-as-secondary"',
      to: 'name:"CaretDown",size:"sm",className:"shrink-0 opacity-60 -me-0.75"',
      evidence: ['>=4?"sm":"xs"', '"shrink-0 opacity-60"', '"-me-0.75"'],
      why: 'live menu-caret gi on a base-size button is the sm glyph with shrink-0 opacity-60 -me-0.75 (xs / -me-0.5 is for small buttons)' },
    { item: 'CMP-09-caret-trailing', official: 'shared-frame-CnPzUlNh.js#gi', binding: `${PICKER}#LY`,
      from: 'name:"CaretDown",customSize:12,className:"ms-1 me-1 text-muted-as-secondary"',
      to: 'name:"CaretDown",customSize:12,className:"ms-1 me-1 shrink-0 opacity-60"',
      evidence: ['"shrink-0 opacity-60"'],
      why: 'live menu-caret gi uses shrink-0 opacity-60 instead of removed text-muted-as-secondary' },
  ]);
  const cfg = {
    ...folderPickerV4Config(),
    rewrites: mergeRewrites(rewrites, rewritesLive),
    async artifacts(m) {
      return {
        'index.mjs': `// Semantic name for the Cowork folder picker root (${official.referenceVersion}); generated by extract-composer-folder-picker-v4.mjs.\n`
          + 'export { CoworkFolderPicker } from "./cowork-folder-picker.mjs";\n',
        'provenance.json': JSON.stringify({
          referenceVersion: official.referenceVersion, referenceSnapshot: official.referenceSnapshot, generator: 'scripts/extract-composer-folder-picker-v4.mjs',
          previous: { host: 'src/source-chat-composer.jsx (host ghost Button "Work in a project or folder" + SourceMenu folder popup)' },
          sharedGraph: { area: 'cds-core', manifestSha256: cdsCore }, linkedAreas: linked,
          roots, adapters, linkedCopies,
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
  } else await extractFolderPickerV4({ check: process.argv.includes('--check'), dryRun: process.argv.includes('--dry-run') });
}
