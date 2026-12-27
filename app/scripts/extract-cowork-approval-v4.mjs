// Cowork tool approval card, 4.16336.0 source contract (claude-4.16336.0-migrate-20261104, round2 unit cowork-approval):
// the same two semantic roots extract-cowork-approval.mjs cuts from 3.6556.2 into src/generated/cowork-approval, cut from
// the frozen 4.16336.0 snapshot into the isolated graph src/generated/cowork-approval-v4. The 3.6556.2 generator, its
// output, its adapters and its tests are untouched (staged double output; no production switch:
// src/source-cowork-approval.jsx keeps reading src/generated/cowork-approval until productionSwitchNotBeforeBatch 10).
//
// 4.16336.0 moved the roots (3.6556.2 chunk#local -> 4.16336.0 chunk#local, same export alias):
//   c96142a4d-BISHCy1R#Je -> c96142a4d-DqOQjECe#gt  ToolApprovalCard (export i). React Compiler slots 198 -> 193; new
//                                                  props consentBody / consentInputs / requestSummary / sentence /
//                                                  connectorId / toolDetails / toolUseId …, the Gmail file-ask rows
//                                                  (lazy c237667f6), the MCP tool details pane (cfbacea79 k).
//   c14f706e5-BnmRTX8N#wt -> c14f706e5-Bqtc_XFV#Zt  ToolApprovalActions (export t). Same rungs ("Allow for this task",
//                                                  "Allow for all scheduled runs", "Allow once", "Deny", "More allow
//                                                  options"); slots 272 -> see ROOTS features.
//
// Machinery: the shared runSlicer engine (scripts/extract-working-line.mjs, not changed here):
//   - sourceContract scripts/official-4.16336.0.mjs; sharedGraph 'cds-core' (pinned manifest sha256, wave 6);
//   - linkedAreas (D1): every binding a linked 4.16336.0 graph already holds and exports is imported from it;
//   - host boundaries as localAdapters (file#local): the 4.16336.0 locals of the services the 3.6556.2 graph adapts
//     (telemetry, the notify opt-in, the chat composer, the MCP app view resource, the connector lookup, the claude.ai
//     file opener, the approval place check chunk), plus the account / GrowthBook / analytics / intl hooks the sibling
//     Cowork -v4 graphs adapt for the same bindings. src/source-cowork-approval-v4-adapters.jsx re-exports existing host
//     adapters where the 4.16336.0 contract is unchanged and defines the answers whose official shape changed. Each
//     original is pinned by features and by its raw declaration sha256 (ADAPTER_PINS).
// Roots are located on the official AST: each root is the only top-level declaration of its chunk whose raw text has the
// probe and whose prettier form carries every feature, under the reviewed local and export alias, with its raw
// declaration sha256 pinned (ROOT_PINS). No pin is ever refreshed by a script.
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
export const COWORK_APPROVAL_V4_OUTPUT = 'src/generated/cowork-approval-v4';
const ADAPTER_FILE = 'src/source-cowork-approval-v4-adapters.jsx';
const sha = bytes => createHash('sha256').update(bytes).digest('hex');

// The cds-core graph this area was reviewed against (cds-core wave 6).
export const CDS_CORE_MANIFEST_SHA256 = '07bebd7b6e8a871a2404f11e616d3fcd51ab01ccc18bdbb5cd3fa755d1bd66e9';

export const CARD = 'c96142a4d-DqOQjECe.js';
export const ACTIONS = 'c14f706e5-Bqtc_XFV.js';
// U-ALL-FIX-1126 Q11 (cowork lane): the generic approval decision row the host approval cards draw (src/source-approval-card.jsx,
// 3.6556.2 cowork-approval shared-10 FS / IS / OS): 4.16336.0 shared-26 cT (export Vf) / lT (chunk-internal) / eT (export Xf).
// The chunk was already in this closure (Zt / gt read cT); these roots only give the three their semantic exports.
export const DECISIONS = 'shared-26-B-POtn5S.js';

// ── Roots: file -> local -> { name, export (the chunk's own alias), probe (raw), features (prettier form) } ───────────
export const ROOTS = {
  [CARD]: {
    gt: { name: 'ToolApprovalCard', export: 'i', probe: 'consentInputsScrollThemselves:',
      features: ['let $ = J9(193),', 'approvalData: g,', 'defaultMessage: "Claude wants to use {toolName}",', 'id: "ZNLjFNb5bD",',
        'defaultMessage: "Claude wants to use {toolName} from {integrationName}",', 'if (g.promptSuppressed) return null;'] },
  },
  [ACTIONS]: {
    Zt: { name: 'ToolApprovalActions', export: 't', probe: 'onAllowForAllScheduledRuns:',
      features: ['submitToolApproval:', 'onAllowForThisTask:', 'onAllowForAllScheduledRuns:',
        'defaultMessage: "Allow for this task",', 'defaultMessage: "More allow options",'] },
  },
  [DECISIONS]: {
    cT: { name: 'ApprovalActions', export: 'Vf', probe: 'allowGraceMs:',
      features: ['let $ = J9(54),', 'deny: t,', 'allows: n,', 'digitsForPersistent: i,', 'allowGraceMs: f,', 'endDecisions: p,',
        'hideHintsAfterFrameFocus: h,', 'A = y ? "flex-col w-full" : "items-start",'] },
    lT: { name: 'ApprovalActionButton', export: null, probe: 'describedById:',
      features: ['let $ = J9(81),', 'chordHidden: c,', 'digitHidden: m,', 'enterFocusTarget: v,', 'describedById: D,', 'busyLabel: H,'] },
    eT: { name: 'useApprovalAllowArm', export: 'Xf', probe: 'realmRef:',
      features: ['let $ = J9(23),', '{ armKey: t, realmRef: n, graceMs: r, enabled: i } = e,', 'o = r !== void 0 && r > 0 ? r : 400,'] },
  },
};
// Reviewed pins: raw declaration sha256 (official bytes) of every root (`--locate` prints them; never refreshed by a script).
export const ROOT_PINS = {
  [`${CARD}#gt`]: '6c1d887cde11f5d60b56ea32ecc8116148aee62386b6a309d4aa5d42a0173083',
  [`${ACTIONS}#Zt`]: '4e15dd4819a23d86ca482efea49716561a7b816750c718d91c32ddc60ac5e115',
  [`${DECISIONS}#cT`]: 'a6e5712fd6d7f9f1a4de584ac8b739b57bddaaa559cbceef77b936271fadbfd9',
  [`${DECISIONS}#lT`]: 'daec5a0a78a8afd7544f09da7bd3f05ef6588c54871f1e0f070a461e05c34e0a',
  [`${DECISIONS}#eT`]: '084b76483c15d9bf98c1f52233850699d1d1c95e761fbb77f43bfd4c181397f4',
};

// ── Host boundaries: file#local -> { name (export of the adapter module), from, features } ─────────────────────────
const RS = 'src/source-routines-shared-adapters.jsx', RC = 'src/source-routine-cowork-adapters.jsx', V3 = 'src/source-cowork-progress-v3-adapters.jsx';
const OLD = 'src/source-cowork-approval-adapters.jsx', HERE = ADAPTER_FILE, CT = 'src/source-code-transcript-adapters.jsx';
export const HOST_ADAPTERS = {
  // Intl / GrowthBook / account / analytics (routines-shared-v4, cowork-progress-v4 and cowork-scheduled-v4 adapt the
  // same bindings with the same host adapters).
  'vendor-intl-BJgYK7RA.js#q': { name: 'useIntl', from: RS, features: ['return (Mt(e), e);'] },
  'vendor-intl-BJgYK7RA.js#Gt': { name: 'FormattedMessage', from: RS, features: ['var Gt = a(Wt, Ut);'] },
  'shared-25-D-aF0gt9.js#ko': { name: 'useFeatureIsOn', from: RS, features: ['return go(J1($, 0, e) ? K1($, 0, e, H(e)) : $[1]).on;'] },
  // A second GrowthBook flag read (`Ho(e).on`): c9d6d9802 t, the MCP app frame-domain gate. GrowthBook is off (D29 / D31).
  'shared-25-D-aF0gt9.js#Vo': { name: 'useFeatureIsOn', from: RS, features: ['return Ho(e).on;'] },
  'shared-62-DoCqVpIq.js#OT': { name: 'useAnalytics', from: RS, features: ['return ZS;'] },
  'shared-62-DoCqVpIq.js#rP': { name: 'useErrors', from: RS, features: ['let e = k(qN);', 'Error("Must be called within ErrorsProvider"),'] },
  'shared-0-CnnWnVrT.js#H': { name: 'trackEvent', from: RC, features: ['var H = P(Zw, N.O11Y_INTERNALS);'] },
  'shared-0-CnnWnVrT.js#qB': { name: 'reportError', from: RC, features: ['var qB = P(JB, N.O11Y_INTERNALS);'] },
  // 3.6556.2 shared-156 iw: the connector lookup over the claude.ai MCP store (cowork-progress-v4 adapts the same GT).
  'shared-183-B2N6Zy4J.js#GT': { name: 'useConnectorLookup', from: RC, features: ['return X(WT);'] },
  'shared-36-fqRFYwOb.js#Db': { name: 'ConnectorServerIcon', from: RC, features: ['"connector-icon-globe-fallback"'] },
  // 3.6556.2 shared-6 lb: opening a claude.ai file a tool request carries (cowork-progress-v4 adapts the same Sf).
  'shared-6-2QYRw_Wv.js#Sf': { name: 'useDownloadOutput', from: V3, features: ['bf(e, i, "files_api"),', 's = a.replace("computer://", "");'] },
  // 3.6556.2 cc2d75ce6 l: the composer the card's keys share (same contract: getComposerDom / isOwnComposer /
  // hasComposerPopup / hasComposerDraft / isDictationLive / dictationOwnsEscape).
  'cc2d75ce6-7rduZGF6.js#u': { name: 'useToolApprovalComposer', from: OLD, features: ['{ promptInputRef: e, hasAttachments: n, queuedMessages: r } = t(),',
    '{ isDictationLive: l, dictationOwnsEscape: u } = a(),', 'hasComposerDraft: f,'] },
  // 3.6556.2 c14f706e5 mt: the "Get notified when you're needed" opt-in. 4.16336.0 Vt returns null on the desktop client
  // (`s = x()`, shared-0 FH isDesktopApp: `if (s || !c || u || !d) return null`), as the 3.6556.2 local Cowork card.
  [`${ACTIONS}#Vt`]: { name: 'ToolApprovalNotifyOptIn', from: OLD, features: ['{ telemetry: n, coworkHost: i, placement: a, stacked: o } = e,',
    's = x(),', 'if (s || !c || u || !d) return null;', 'let f = d.surface === "external" ? Ut : Ht;'] },
  // 3.6556.2 shared-10 rS: the lazily loaded approval place check (cd69aaa10 createPlaceCheck). Its consumers read
  // `kw.pending` / `kw.lastOutcome` as before; this host never loads it.
  'shared-26-B-POtn5S.js#kw': { name: 'approvalPlaceCheckChunk', from: OLD, features: ['id: "approval_place_check",', 'import("./cd69aaa10-Bskx99dL.js")',
    '((Dw = t.createPlaceCheck), (Mw = !1), (Nw = void 0));'] },
  // W7-D5 (cds-wave7/survey/round3-decisions.json, W7-D1 write integrity): shared-26 Fw / Hw and shared-62 Ha assign
  // cds-core module state this graph imports read-only (Fw: Nw; Hw: Mw; Ha: Pa, and through Va also Na / Ma / za), so their
  // original bodies would throw TypeError when they run. cds-core cannot take them in wave 7 (Fw / Hw reach kw, whose
  // cd69aaa10 chunk imports four shared chunks and is not a verbatim lazy chunk; Ha is already a host boundary of
  // cowork-live-v4 and mcp-app-card-v4), so they are host boundaries here, answered with the outcome the originals have
  // under this graph's other host answers: kw is approvalPlaceCheckChunk (never loaded: `pending` false, no outcome,
  // warm() does nothing), so Fw only stamps Nw (read by Hw behind `kw.pending`) and calls warm("open"); Hw neither sets Mw
  // (no "failed" / "declined" outcome) nor reaches its listener loop. Ha is the same loadPublicSuffixList cowork-live-v4
  // answers it with (the public-suffix chunk is not served: no favicon URL, Ja returns undefined); Va and the verbatim
  // cd668e25e chunk are no longer reached.
  'shared-26-B-POtn5S.js#Fw': { name: 'warmApprovalPlaceCheck', from: HERE, features: ['(kw.pending || (Nw = performance.now()), kw.warm("open"));'] },
  'shared-26-B-POtn5S.js#Hw': { name: 'settleApprovalPlaceCheck', from: HERE, features: ['((e === "failed" || e === "declined") && (Mw = !0), Fw());',
    'let t = kw.pending && Nw !== void 0 && performance.now() - Nw >= Pw;', 'if (Mw || t) for (let e of Iw) e();'] },
  'shared-62-DoCqVpIq.js#Ha': { name: 'loadPublicSuffixList', from: CT, features: ['return typeof window > "u" ? Promise.resolve() : ((Pa ??= Va()), Pa);'] },
  // 3.6556.2 shared-1 fR: the tool's MCP app view resource. 4.16336.0 cb3e475a7 H answers its constant `ie` (now with
  // readFailed) unless the claudeai_mcp_tool_details gate is on (`p = c && !!o && !!a && !u`, c = N() = useFeatureIsOn(M)).
  'cb3e475a7-DVRcQh8O.js#H': { name: 'useToolAppResource', from: HERE, features: ['{ serverUuid: a, resourceUri: o, tool: s } = h(v(i)),', 'p = c && !!o && !!a && !u,',
    'readFailed: W,', ': ie,'] },
  // shared-153 ZU / $U: whether the conversation restricts an action, and why (`D(LU)`, LU = createContext(kU), kU an
  // empty Set). Zt asks for "respondToElicitation". No host renders LU's provider, so both read the default: nothing
  // restricted (ZU false; $U = tW(undefined), undefined). LU is module state frame-sidebar-nav slices without exporting
  // it (D1: not cut again here); round2 cds-core-requests.json asks for it as a publicName so the readers can be cut.
  'shared-153-DMw2VzSq.js#ZU': { name: 'useConversationRestricts', from: HERE, features: ['t = D(LU);', 'QU(t, e)', ') !== void 0;'] },
  'shared-153-DMw2VzSq.js#$U': { name: 'useConversationRestrictionReason', from: HERE, features: ['t = D(LU);', 'return tW('] },
  // The Gmail file-ask rows (lazy c237667f6), shown only for a remote Gmail connector tool (`it`: server.type "remote"
  // and a gmail url); no remote connector exists here (useConnectorLookup is empty), so P stays undefined.
  [`${CARD}#at`]: { name: 'GmailFileAskRows', from: HERE, features: ['id: "unnamed_gmail_file_ask_rows",', 'pick: (e) => e.GmailFileAskRows,'] },
};
// Reviewed pins: raw declaration sha256 of every adapted original (the ones sibling graphs also adapt carry the same pin).
export const ADAPTER_PINS = {
  'vendor-intl-BJgYK7RA.js#q': 'edf793bc7b87ae9a38cea39d25d752a5bcfef1d492e06a2219e120311feaaec0',
  'vendor-intl-BJgYK7RA.js#Gt': 'bde2ec1630e0a679fa4135cf75389568e77fa98fdcb08519af8104d5306ff5b5',
  'shared-25-D-aF0gt9.js#ko': 'e464cf91ab4b3e69b54bd9ab46a2b248691395fd4fb7d28be593006226268ffa',
  'shared-25-D-aF0gt9.js#Vo': 'c93fc13ae9ab4c65c395e8ab7df041fe5572bc6e2005f75fd584c2d35f69fded',
  'shared-62-DoCqVpIq.js#OT': '3c633717a8860b212c950b6eae2980d9f443be740871672219540c921d1525e1',
  'shared-62-DoCqVpIq.js#rP': '8cc2e61ff0e38fe5049f326f836c21d0376246138aa501f16e392a882f9a8129',
  'shared-0-CnnWnVrT.js#H': 'e13bfb51ca0c80f098c73bedd739282ad7ea49e70db956178d06103fc7ca872b',
  'shared-0-CnnWnVrT.js#qB': '9786ddc2b863b95c734f9b0cf48201ae2302e49d990a43e9c6ffba102914843f',
  'shared-183-B2N6Zy4J.js#GT': '60aac22a6b69a7f2ba3f06ce5889debcdd70f931cb83eb4fd43b39b6ba952e4e',
  'shared-36-fqRFYwOb.js#Db': '9c394533d20e4a6fbbe28762552bb5868d66398c282cbea4f004122870745482',
  'shared-6-2QYRw_Wv.js#Sf': 'bdf3c0f65f134b4306627f70d3e4a68fc399570596e4fc37e7bb892c8ab557f4',
  'cc2d75ce6-7rduZGF6.js#u': 'b6b47f4a68eb2027ea85b7aaafbfd929cb9c5ab6e57ed002f7831831709d6dd3',
  [`${ACTIONS}#Vt`]: 'eb66da74ddc849bb9996401a330517e9be7ad4e544ecd74ceffe0646d00b4d65',
  'shared-26-B-POtn5S.js#kw': '19eda88b184c28f279bfa6278776acd3b7e7e39201ca0062f94cae3298750ccd',
  'shared-26-B-POtn5S.js#Fw': 'dcee8ba1939bae05829bae46c76b0c97352205135de036b9f65ebd9f59b1c6e6',
  'shared-26-B-POtn5S.js#Hw': 'fd12cc9168befa2275ee87f9b192bc93c7993a4d68b59484a44d2ad007fc91ad',
  'shared-62-DoCqVpIq.js#Ha': 'acb67cbb0d761657c236cc3960f84cf8f5e20d8576fbbd9786b8ad98f1e3f00e',
  'cb3e475a7-DVRcQh8O.js#H': '01a9597bc68692258eb009bf08fc559f0c7b1401dbe20fa836499eeba16f496c',
  'shared-153-DMw2VzSq.js#ZU': '2c70227a9cb2a8e7cdbd5c2e9735d19b0b319bf76f920b2a1bbae610a812b6f0',
  'shared-153-DMw2VzSq.js#$U': '16b145ac6475e135494bf5b4208c88cf29e9433124af531f4e8f1a6d3f9ba84c',
  [`${CARD}#at`]: '269b4ab0ccac7fd55ed037139ccf82ef32fdcadfbfd86127722eab8fe0d5896e',
};
for (const key of Object.keys(HOST_ADAPTERS)) if (ADAPTER_PINS[key] === undefined) throw Error(`adapter ${key}: no reviewed pin`);

// Pure bindings a linked area slices without exporting, cut again here (d1-lib classifies none of them as module state).
const linkedCopies = {
  // frame-sidebar-nav shared-1.mjs / shared-183.mjs: the MCP URL-key check fU reads and the URL host parser of the
  // connector lookups (functions and constant regexes / numbers no declaration writes).
  'shared-1-D1bGaTaN.js#cU': 'whether a remote connector tool name is URL-keyed (mcp__<segment>__<tool>), pure',
  'shared-183-B2N6Zy4J.js#Hb': 'http(s) URL -> host, pure', 'shared-183-B2N6Zy4J.js#Bb': 'trim ASCII control / space, pure',
  'shared-183-B2N6Zy4J.js#Tb': 'constant regex /[\\t\\r\\n]/g (lastIndex only within replace)', 'shared-183-B2N6Zy4J.js#Eb': 'constant regex /[/?#]/',
  'shared-183-B2N6Zy4J.js#Vb': 'host[:port] / [ipv6] split, pure', 'shared-183-B2N6Zy4J.js#zb': 'IPv6 literal test, pure',
  'shared-183-B2N6Zy4J.js#Rb': 'IPv6 group count, pure', 'shared-183-B2N6Zy4J.js#Pb': 'constant IPv4 regex', 'shared-183-B2N6Zy4J.js#Nb': 'constant hex group regex',
  'shared-183-B2N6Zy4J.js#Ob': 'constant digits regex', 'shared-183-B2N6Zy4J.js#Db': 'constant host characters regex',
  'shared-183-B2N6Zy4J.js#qU': 'focus hops predicate, pure', 'shared-183-B2N6Zy4J.js#GU': 'active element hops through shadow roots, pure DOM read',
  'shared-183-B2N6Zy4J.js#UU': 'constant hop limit 32',
  // question-card-v4 shared-183.mjs / shared-26.mjs: the focus-trap / modal readers of the card's keys.
  'shared-183-B2N6Zy4J.js#fG': 'which inert / modal element blocks an element, pure DOM read', 'shared-183-B2N6Zy4J.js#SG': 'open modal dialogs of a document, pure DOM read',
  'shared-183-B2N6Zy4J.js#FW': 'whether a focus hop matches, pure', 'shared-183-B2N6Zy4J.js#_G': 'outermost approval card root of an element, pure DOM read',
  'shared-183-B2N6Zy4J.js#rG': 'constant attribute selector string',
  'shared-26-B-POtn5S.js#JC': 'whether a fullscreen / app cover is up: reads qC.getState() (the store itself is linked, not cut)',
  // approval-titles-v4 shared-123: a membership test over a constant Set no declaration writes.
  'shared-123-1Hc1RTKl.js#eD': 'membership in the constant $E set, pure',
};
export const LINKED_AREAS = ['approval-landing-v4', 'approval-titles-v4', 'code-composer-v4', 'code-routines-v4', 'cowork-scheduled-v4', 'files-changes-v4',
  'proposal-group-v4', 'question-card-v4', 'routines-shared-v4', 'session-rail-kit-v4',
  // D1 owners of module state this closure reaches: the claude.ai connector stores (shared-183 X / Z) and their readers
  // (shared-1 fU, shared-183 dE), the grapheme limiter (shared-2 eB over qz) — frame-sidebar-nav; the render error
  // boundary (shared-26 Ds) — r3b-transcript-v4; the motion config context (vendor-motion C) — working-line-v4.
  { area: 'frame-sidebar-nav', modules: ['shared-183.mjs', 'shared-1.mjs', 'shared-2.mjs'] },
  { area: 'r3b-transcript-v4', modules: ['render-error-boundary.mjs'] },
  { area: 'working-line-v4', modules: ['vendor-motion.mjs'] },
];
const target = file => `${/^(shared-\d+|shared-frame|vendor-[a-z]+|c[0-9a-f]+)-/.exec(file)[1]}.mjs`;
// The originals the roots read that no linked area, adapter or cds-core publicName answers, one module per chunk (listing
// a chunk the closure never enters, or entering one not listed, stops generation).
export const MODULE_CHUNKS = [
  'c115330e7-DYN6DBtZ.js', 'c18ec48ef-f4vXxMAu.js', 'c1c09f50f-BJqjgbXX.js', 'c3b2e82df-BjgqsML2.js', 'c504dd339-C5HYPVOD.js', 'c57108ec0-vtCtw5E5.js',
  'c7f8992b4-B-8WHHV9.js', 'c7ff9ff39-Dm_ZbIVX.js', 'c83a467b7-ClpLdZFf.js', 'c872a4b94-fvKGQcFW.js', 'c9d6d9802-DYBH81aC.js', 'ca28d617b-CPfKF8E0.js',
  'ca55c5368-hP8eX3td.js', 'cb3e475a7-DVRcQh8O.js', 'cb50b3202-wMiGsFCo.js', 'cc2d75ce6-7rduZGF6.js', 'ccbc7e432-DK6QVgWB.js', 'ceb33a220-DKpZ8l1W.js',
  'cef5c410f-CltsPYHI.js', 'cfbacea79-D3vYxuG4.js',
  'shared-0-CnnWnVrT.js', 'shared-1-D1bGaTaN.js', 'shared-123-1Hc1RTKl.js', 'shared-153-DMw2VzSq.js', 'shared-183-B2N6Zy4J.js', 'shared-212-BHMAi0oa.js',
  'shared-26-B-POtn5S.js', 'shared-31-C9BqSSuD.js', 'shared-33-DtdykY0y.js', 'shared-36-fqRFYwOb.js', 'shared-38-DyF0_Fim.js', 'shared-4-C_EiQb9h.js',
  'shared-6-2QYRw_Wv.js', 'shared-62-DoCqVpIq.js', 'shared-92-BOgyxePb.js', official.sharedFrame,
];
const modules = [
  ...Object.entries(ROOTS).map(([file, roots]) => ({
    source: file, target: target(file), internal: Object.values(roots).some(r => r.export === null),
    exports: Object.fromEntries(Object.entries(roots).map(([local, r]) => [local, r.name])),
    features: Object.fromEntries(Object.entries(roots).map(([local, r]) => [local, r.features])),
  })),
  ...MODULE_CHUNKS.filter(source => !(source in ROOTS)).map(source => ({ source, target: target(source) })),
];

// Pinned on the minified bytes (each exactly once): how the transcript and Cowork's permission card mount the roots.
const rawCallSites = [
  { source: 'cc1aae219-BbSf__8R.js', role: 'The transcript tool block imports gt (export i as $E) and renders it for a pending permission with the approvalData',
    features: ['import{a as ZE,c as QE,i as $E,n as eD,r as tD,t as nD}from"./c96142a4d-DqOQjECe.js"', 'm($E,{toolName:b||n.name,rawToolName:n.name,integrationName:T,iconUrl:x,input:'] },
  { source: 'ca44d5dae-BRuZQyqX.js', role: 'Cowork permission card: Allow for this task off a scheduled task / main offer, Allow for all scheduled runs in a run, and the notify opt-in host only for an external ask or a remote session',
    features: ['onAllowForThisTask:_n||vn||Si?Bi:void 0', 'onAllowForAllScheduledRuns:Di?zi:void 0',
      'surface:"external",toolUseId:t,chatId:o}:si?{surface:"cowork_remote",toolUseId:t,chatId:o}:void 0'] },
  { source: CARD, role: 'gt words Deny (decline only on the chromeless notice surface)', features: ['gn=O?"decline":"deny"'] },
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
    out.push({ original: key, name: spec.name, hostAdapter: spec.from, declarationSha256, pinned: pin !== null });
  }
  return out;
}

// The host adapter module exports exactly the adapted names: each re-exported from the host adapter that documents it, or
// (from: HERE) defined in the module itself.
async function assertAdapterModule() {
  const text = await fs.readFile(path.join(root, ADAPTER_FILE), 'utf8');
  const exported = new Map();
  for (const m of text.matchAll(/export \{([^}]*)\} from "\.\/([\w.-]+)";/g))
    for (const name of m[1].split(',').map(s => s.trim()).filter(Boolean)) exported.set(name, `src/${m[2]}`);
  for (const m of text.matchAll(/^export (?:const|function) ([\w$]+)/gm)) exported.set(m[1], HERE);
  const wanted = new Map(Object.values(HOST_ADAPTERS).map(a => [a.name, a.from]));
  for (const [name, from] of wanted) if (exported.get(name) !== from) throw Error(`${ADAPTER_FILE}: ${name} is not ${from === HERE ? 'defined here' : `re-exported from ${from}`}`);
  for (const name of exported.keys()) if (!wanted.has(name)) throw Error(`${ADAPTER_FILE}: ${name} is not an adapter of this graph`);
  if (/from "\.\/generated\//.test(text)) throw Error(`${ADAPTER_FILE}: must not import generated code`);
  for (const [name, from] of wanted) {
    if (from === HERE) continue;
    const host = await fs.readFile(path.join(root, from), 'utf8');
    if (!new RegExp(`export (?:const|function|async function) ${name}\\b|export \\{[^}]*\\b${name}\\b[^}]*\\}`).test(host)) throw Error(`${from} does not export ${name}`);
  }
}

async function cdsCorePin() {
  const now = sha(await fs.readFile(path.join(generatedRoot, 'cds-core/manifest.json')));
  if (now !== CDS_CORE_MANIFEST_SHA256)
    throw Error(`cds-core manifest is ${now}, not the reviewed ${CDS_CORE_MANIFEST_SHA256}: re-run, review the cowork-approval-v4 closure and update CDS_CORE_MANIFEST_SHA256`);
  return now;
}

// What this graph links: a whole area by its manifest sha256; a module-restricted link by the linked modules' sha256.
async function linkedPins() {
  const out = {};
  for (const link of LINKED_AREAS) {
    const area = typeof link === 'string' ? link : link.area;
    const bytes = await fs.readFile(path.join(generatedRoot, area, 'manifest.json'));
    if (typeof link === 'string') { out[area] = sha(bytes); continue; }
    const manifest = JSON.parse(bytes.toString());
    out[area] = Object.fromEntries(link.modules.map(t => [t, manifest.modules.find(m => m.target === t)?.sha256 ?? null]));
  }
  return out;
}

export function coworkApprovalV4Config() {
  return {
    name: 'cowork approval (4.16336.0)', generator: 'extract-cowork-approval-v4.mjs', output: path.join(root, COWORK_APPROVAL_V4_OUTPUT),
    adapterModule: '../../source-cowork-approval-v4-adapters.jsx', adapterFile: ADAPTER_FILE, adapters: {},
    localAdapters: Object.fromEntries(Object.entries(HOST_ADAPTERS).map(([key, a]) => [key, { name: a.name, features: a.features }])),
    modules, rawCallSites, linkedCopies, sharedGraph: 'cds-core', generatedRoot, sourceContract: official, linkedAreas: LINKED_AREAS,
    referenceVersion: official.referenceVersion, referenceSnapshot: official.referenceSnapshot, source: official.ionSource,
    vendor: { [official.vendorFrame]: official.reactAliases },
    // wave 7 (W7-D5): shared-62 Ha is a host boundary (loadPublicSuffixList), so Va and its lazily loaded public-suffix
    // chunk (cd668e25e, copied verbatim before) are no longer reached; no lazyVerbatim.
  };
}

export async function extractCoworkApprovalV4({ check = false, dryRun = false } = {}) {
  const cdsCore = await cdsCorePin();
  const cache = new Map();
  const roots = await locateRoots(cache);
  const adapters = await pinAdapters(cache);
  if (!dryRun) {
    for (const r of roots) if (!r.pinned) throw Error(`root ${r.file}#${r.local}: unpinned (review it with --locate)`);
    for (const a of adapters) if (!a.pinned) throw Error(`adapter ${a.original}: unpinned (review it with --locate)`);
  }
  await assertAdapterModule();
  const linked = await linkedPins();
  const cfg = {
    ...coworkApprovalV4Config(),
    async artifacts(m) {
      return {
        'index.mjs': `// Semantic names for the cowork-approval roots (${official.referenceVersion}); generated by extract-cowork-approval-v4.mjs.\n`
          + Object.entries(ROOTS).map(([file, rs]) => `export { ${Object.keys(rs).map(l => rs[l].name).join(', ')} } from "./${target(file)}";`).join('\n') + '\n',
        'provenance.json': JSON.stringify({
          referenceVersion: official.referenceVersion, referenceSnapshot: official.referenceSnapshot, generator: 'scripts/extract-cowork-approval-v4.mjs',
          previous: { generator: 'scripts/extract-cowork-approval.mjs', output: 'src/generated/cowork-approval', referenceVersion: official.previousVersion,
            roots: { ToolApprovalCard: 'c96142a4d-BISHCy1R.js#Je', ToolApprovalActions: 'c14f706e5-BnmRTX8N.js#wt' } },
          isolatedGraph: { productionOutput: 'src/generated/cowork-approval', productionSwitchNotBeforeBatch: 10, consumers: ['src/source-cowork-approval.jsx'] },
          sharedGraph: { area: 'cds-core', manifestSha256: cdsCore }, linkedAreas: linked,
          roots, removedRoots: [], adapters, linkedCopies,
          imports: m.modules.flatMap(mod => (mod.imports ?? []).filter(i => i.kind && i.kind !== 'generated' && i.kind !== 'verbatim').map(i => ({ module: mod.target, local: i.local, kind: i.kind, from: i.from, name: i.name, via: i.via }))),
        }, null, 2) + '\n',
      };
    },
  };
  return runSlicer({ ...cfg, rewrites: mergeRewrites(await ports6(PORTS_6), await portsLive(PORTS_LIVE)) }, { check, dryRun });
}

// Cited 6.28899.6 ports (claude-6.28899.6-1to1-20261130, lane cowork, item cowork-10; FIDELITY POLICY 3,
// scripts/official-6-ports.mjs -> runSlicer rewrites). cds-core stays 4.16336.0 and most of the 6.28899.6 closure
// (c96142a4d Yn 11.9k -> 20.7k, c1d9698b9 Te / I) has no 4.16 counterpart to link, so the card keeps its 4.16 cut; these
// reproduce the reviewed changes that are plain text on the 4.16 declarations. Not ported (blocked on the whole-closure
// regeneration shared with chat / code): the Details fold and its loading / error / region copy, the summary-more-below
// fade, data-question-stop*, the organization data notice and its three GrowthBook gates, besideDeny / primaryEnds /
// denyLast / shortLabels ordering, and #I's hintsFirst container query (keycaps hidden under 725px).
export const PORTS_6 = [
  { item: 'cowork-10', official: 'c96142a4d-DjB3_Xhf.js#Yn', binding: `${CARD}#gt`,
    from: 'className:p("group",dt,w?"text-center":"text-start",Mn)',
    to: 'className:p("group",dt,"[clip-path:inset(min(-0.5em,-6px)_-100vmax_min(-0.35em,-6px))]",w?"text-center":"text-start",Mn)',
    evidence: ['className:_("group","text-balance text-body font-medium text-primary","[clip-path:inset(min(-0.5em,-6px)_-100vmax_min(-0.35em,-6px))]",k?"text-center":"text-start",Oa)'],
    why: 'the expandable title clips to its own line box vertically (focus ring and descenders), unbounded horizontally' },
  { item: 'cowork-10', official: 'c96142a4d-DjB3_Xhf.js#Yn', binding: `${CARD}#gt`,
    from: 'n("p",{...kn,className:p(dt,w?"text-center":"text-start",Mn)',
    to: 'n("p",{...kn,className:p(dt,"[clip-path:inset(min(-0.5em,-6px)_-100vmax_min(-0.35em,-6px))]",w?"text-center":"text-start",Mn)',
    evidence: ['i("p",{...wa,className:_("text-balance text-body font-medium text-primary","[clip-path:inset(min(-0.5em,-6px)_-100vmax_min(-0.35em,-6px))]",k?"text-center":"text-start",Oa)'],
    why: 'the plain title gets the same clip-path' },
  { item: 'cowork-10', official: 'c14f706e5-xZFRdYWD.js#rr', binding: `${ACTIONS}#Zt`,
    from: 'Ask them to turn it on in Organization settings \\u2192 Cowork.",id:"fFWsPykd/G"',
    to: 'Ask them to turn it on in Organization settings \\u2192 Capabilities \\u2192 Tool approvals.",id:"K9j0QoAkRz"',
    why: 'the admin-disabled tooltip points at Capabilities → Tool approvals' },
  { item: 'cowork-r2-03', official: 'cfbacea79-CgLdQy2F.js#X', binding: 'cfbacea79-D3vYxuG4.js#k',
    from: 'defaultMessage:"The whole schema",id:"gjXeU4pt4s"',
    to: 'defaultMessage:"Schema",id:"gWyfkOhTxM"',
    why: '6.28899.6 shortens "The whole schema" to "Schema"' },
  { item: 'cowork-r2-03', official: 'cfbacea79-CgLdQy2F.js#X', binding: 'cfbacea79-D3vYxuG4.js#k',
    from: 'defaultMessage:"The whole schema, as this page holds it",id:"lWPYyc8l8D"',
    to: 'defaultMessage:"Raw schema",id:"ELfwYAS65K"',
    why: '6.28899.6 shortens "The whole schema, as this page holds it" to "Raw schema"' },
  // Wave B (cowork-r2-03): remaining 6.28899.6 ports across c14f706e5#Ft, cef5c410f#y/#x, cfbacea79#k/#le/#z/#Y,
  // c3b2e82df#V, shared-36#bb/#xb, and ccbc7e432#S.
  { item: 'cowork-r2-03', official: 'c14f706e5-xZFRdYWD.js#Wn', binding: `${ACTIONS}#Ft`,
    from: '"data-testid":"approval-file-inputs-unnamed-warning",children:t(p,{variant:"warning",role:"none"',
    to: '"data-testid":"approval-file-inputs-unnamed-warning",children:t(p,{variant:"urgent",role:"none"',
    evidence: ['"data-testid":"approval-file-inputs-unnamed-warning",children:i(ee,{variant:"urgent",role:"none"'],
    why: 'unnamed file inputs warning banner uses urgent variant instead of warning' },
  { item: 'cowork-r2-03', official: 'cef5c410f-LfpQaG53.js#b', binding: 'cef5c410f-CltsPYHI.js#y',
    from: '{icon:a,truncate:s,capped:c,wraps:l,keepChars:u,keepEmojiForm:p,text:m}=i',
    to: '{icon:a,truncate:s,capped:c,wraps:l,keepChars:u,keepEmojiForm:p,hint:mh,text:m}=i',
    evidence: ['{icon:o,truncate:s,capped:c,wraps:l,keepChars:f,keepEmojiForm:p,hint:m,text:h}=i'],
    why: 'inline value chip accepts hint wrapper callback' },
  { item: 'cowork-r2-03', official: 'cef5c410f-LfpQaG53.js#b', binding: 'cef5c410f-CltsPYHI.js#y',
    from: 'M=h&&"min-w-0 truncate",N=J1($,16,M)?K1($,16,M,e("[unicode-bidi:plaintext]",M)):$[17],P=J3($,18,S,j,N)?K3($,18,S,j,N,t("span",{ref:E,style:j,className:N,children:S})):$[21]',
    to: 'M=h&&"min-w-0 truncate",Nh=h&&mh&&"has-[>button]:overflow-visible",N=e("[unicode-bidi:plaintext]",M,Nh),Ph=mh?mh(S):S,P=t("span",{ref:E,style:j,className:N,children:Ph})',
    evidence: ['N=g&&m&&"has-[>button]:overflow-visible"', 'F=m?m(C):C'],
    why: 'inline value chip allows hinted button overflow and wraps text via hint()' },
  { item: 'cowork-r2-03', official: 'cef5c410f-LfpQaG53.js#b', binding: 'cef5c410f-CltsPYHI.js#y',
    from: 'let e=E.current;return e!==null&&e.scrollWidth>e.clientWidth',
    to: 'let e=E.current?.querySelector("button")??E.current;return e!==null&&e.scrollWidth>e.clientWidth',
    evidence: ['let e=E.current?.querySelector("button")??E.current;return e!==null&&e.scrollWidth>e.clientWidth'],
    why: 'truncation tooltip measures inner hinted button when present' },
  { item: 'cowork-r2-03', official: 'cef5c410f-LfpQaG53.js#S', binding: 'cef5c410f-CltsPYHI.js#x',
    from: '{title:r,titleIcon:i,badge:a,summary:o,details:l,detailsOpen:d,onDetailsOpenChange:f,footer:m,className:h,titleClassName:g,"data-testid":_}=e,v=_===void 0?"hub-approval-card":_,y=l!=null&&typeof l!="boolean",b=o!=null&&typeof o!="boolean",x=a!=null&&typeof a!="boolean",S=m!=null&&typeof m!="boolean",C;if(J5($,0,d,y,r,g,i)){let e=u("text-heading text-primary text-start","ps-1",g),a=i!=null,o=J2($,6,a,i)?K2($,6,a,i,a?t("span",{className:"me-xs inline-flex h-[1lh] shrink-0 items-center self-start text-secondary",children:i}):null):$[8];C=y?t(s.Trigger,{render:n("button",{type:"button",className:u(e,"cds-reset flex min-w-0 max-w-full items-baseline select-none self-start rounded border-0 outline-none transition-shadow duration-fast focus-visible:shadow-focus focus-visible:outline-hidden"),children:[o,t("span",{className:"min-w-0 max-w-full overflow-x-clip text-balance",children:r}),t("span",{className:"ms-1 inline-flex h-[1lh] shrink-0 items-center self-start",children:t(c,{name:"CaretDown",size:"xs",rotate:d?0:-90,className:"text-secondary transition-transform duration-fast motion-reduce:transition-none"})})]})}):a?n("p",{className:u(e,"flex min-w-0 max-w-full items-baseline"),children:[o,t("span",{className:"min-w-0 max-w-full overflow-x-clip text-balance",children:r})]}):t("p",{className:u("min-w-0 max-w-full overflow-x-clip text-balance",e),children:r}),K5($,0,d,y,r,g,i,C)}else C=$[5];let w=C,T=J2($,9,a,x)?K2($,9,a,x,x?t("div",{className:"flex min-w-0 max-w-full pt-xs",children:a}):null):$[11],E=J2($,12,b,o)?K2($,12,b,o,b?t("div",{className:u("pt-xs text-body text-secondary","ps-1"),children:o}):null):$[14],D=J2($,15,m,S)?K2($,15,m,S,S?t("div",{"data-size":"sm",className:"pt-md empty:hidden",children:m}):null):$[17],O=J1($,18,h)?K1($,18,h,u(p,"px-md py-md font-sans text-body text-primary transition-shadow duration-base ease-out hover:shadow-panel-md focus-within:shadow-panel-md motion-reduce:transition-none",h)):$[19],k=J5($,20,T,l,d,D,y,f,E,w)?K5($,20,T,l,d,D,y,f,E,w,y?n(s.Root,{className:"flex min-w-0 flex-col",open:d,onOpenChange:f,children:[w,T,E,t(s.Panel,{className:"w-full",children:t("div",{className:"pt-sm",children:l})}),D]}):n("div",{className:"flex min-w-0 flex-col",children:[w,T,E,D]})):$[28];return J3($,29,O,k,v)?K3($,29,O,k,v,t("div",{"data-testid":v,"data-surface":"popover",className:O,children:k})):$[32]',
    to: '{title:r,detailsLabel:dl6,titleIcon:i,titleIconOnTop:it6,badge:a,summary:o,details:l,detailsOpen:d,onDetailsOpenChange:f,detailsFold:df6,footer:m,within:wi6,className:h,titleClassName:g,"data-testid":_}=e,itOn=it6!==void 0&&it6,dfOn=df6===void 0||df6,v=_===void 0?"hub-approval-card":_,y=l!=null&&typeof l!="boolean",b=o!=null&&typeof o!="boolean",x=a!=null&&typeof a!="boolean",S=m!=null&&typeof m!="boolean",kp6="min-w-0 max-w-full overflow-x-clip text-balance [clip-path:inset(min(-0.5em,-6px)_-100vmax_min(-0.35em,-6px))]",e6=u("text-heading text-primary text-start","ps-[var(--hub-card-text-indent,--spacing(1))]",g),a6=i!=null,o6=a6&&!itOn?t("span",{className:"me-xs inline-flex h-[1lh] shrink-0 items-center self-start text-secondary",children:i}):null,M6=a6&&itOn?t("div",{className:u("mb-sm flex min-h-control items-center","ps-[var(--hub-card-text-indent,--spacing(1))]"),children:i}):null,d6=y?"div":"p",A6=y&&dfOn,C=A6&&dl6===void 0?t(s.Trigger,{render:n("button",{type:"button",className:u(e6,"cds-reset flex min-w-0 max-w-full items-baseline select-none self-start rounded border-0 outline-none transition-shadow duration-fast focus-visible:shadow-focus focus-visible:outline-hidden"),children:[o6,t("span",{className:kp6,children:r}),t("span",{className:"ms-1 inline-flex h-[1lh] shrink-0 items-center self-start",children:t(c,{name:"CaretDown",size:"xs",rotate:d?0:-90,className:"text-secondary transition-transform duration-fast motion-reduce:transition-none"})})]})}):a6?n("p",{className:u(e6,"flex min-w-0 max-w-full items-baseline"),children:[o6,t("span",{className:kp6,children:r})]}):t(d6,{className:u(kp6,e6),children:r}),w=C,P6=A6&&dl6!==void 0?t(s.Trigger,{render:n("button",{type:"button",className:u("cds-reset mt-sm flex items-center gap-xs self-start rounded border-0 text-body text-secondary outline-none transition-shadow duration-fast focus-visible:shadow-focus focus-visible:outline-hidden","ps-[var(--hub-card-text-indent,--spacing(1))]"),children:[t(c,{name:"CaretRight",size:"xs",rotate:d?90:0,className:"transition-transform duration-fast motion-reduce:transition-none"}),dl6]})}):null,T=x?t("div",{className:"flex min-w-0 max-w-full pt-xs",children:a}):null,E=b?t("div",{className:u("pt-xs text-body text-secondary","ps-[var(--hub-card-text-indent,--spacing(1))]"),children:o}):null,D=S?t("div",{"data-size":"sm",className:"pt-md empty:hidden",children:m}):null,z6=wi6?"":void 0,B6=!wi6&&"px-md py-md",O=u(p,B6,"font-sans text-body text-primary transition-shadow duration-base ease-out hover:shadow-panel-md focus-within:shadow-panel-md motion-reduce:transition-none",h),k=y?n(s.Root,{className:"flex min-w-0 flex-col",open:d,onOpenChange:f,children:[M6,w,T,E,P6,t(s.Panel,{className:"w-full",children:t("div",{className:"pt-sm",children:l})}),D]}):n("div",{className:"flex min-w-0 flex-col",children:[M6,w,T,E,D]}),H6=wi6?wi6(k):k;return t("div",{"data-testid":v,"data-surface":"popover","data-scrolls-inside":z6,className:O,children:H6})',
    evidence: [
      'k="min-w-0 max-w-full overflow-x-clip text-balance [clip-path:inset(min(-0.5em,-6px)_-100vmax_min(-0.35em,-6px))]"',
      '"ps-[var(--hub-card-text-indent,--spacing(1))]"',
      '"mb-sm flex min-h-control items-center"',
      'name:"CaretRight",size:"xs",rotate:m?90:0',
      '"data-scrolls-inside":z',
    ],
    why: 'Details card shell adopts --hub-card-text-indent, title clip-path, titleIconOnTop row, CaretRight detailsLabel fold trigger, and within/data-scrolls-inside' },
  { item: 'cowork-r2-03', official: 'cfbacea79-CgLdQy2F.js#X', binding: 'cfbacea79-D3vYxuG4.js#k',
    from: 't("span",{id:S,className:"text-sm font-normal text-secondary [unicode-bidi:plaintext] [text-align:-webkit-match-parent] supports-[text-align:match-parent]:[text-align:match-parent]",children:_})',
    to: 't("span",{id:S,title:_,className:"line-clamp-2 break-words text-sm font-normal text-secondary [unicode-bidi:plaintext] [text-align:-webkit-match-parent] supports-[text-align:match-parent]:[text-align:match-parent]",children:_})',
    evidence: ['title:w', '"line-clamp-2 break-words text-sm font-normal text-secondary [unicode-bidi:plaintext] [text-align:-webkit-match-parent] supports-[text-align:match-parent]:[text-align:match-parent]"'],
    why: 'tool details heading clamps to two lines with title tooltip' },
  { item: 'cowork-r2-03', official: 'cfbacea79-CgLdQy2F.js#X', binding: 'cfbacea79-D3vYxuG4.js#k',
    from: 'className:"flex items-center w-fit text-xs text-muted-as-secondary hover:text-secondary-control mt-0.5"',
    to: 'className:"flex items-center w-fit max-w-full text-start text-xs text-muted-as-secondary hover:text-secondary-control mt-0.5"',
    evidence: ['className:"flex items-center w-fit max-w-full text-start text-xs text-muted-as-secondary hover:text-secondary-control mt-0.5"'],
    why: 'inputs fold button caps width and aligns text start' },
  { item: 'cowork-r2-03', official: 'cfbacea79-CgLdQy2F.js#X', binding: 'cfbacea79-D3vYxuG4.js#k',
    from: 't("span",{className:"[unicode-bidi:plaintext]",children:g.formatMessage({defaultMessage:"{count, plural, one {Takes # input} other {Takes # inputs}}: {preview}"',
    to: 't("span",{className:"line-clamp-2 break-words [unicode-bidi:plaintext]",children:g.formatMessage({defaultMessage:"{count, plural, one {Takes # input} other {Takes # inputs}}: {preview}"',
    evidence: ['r("span",{className:"line-clamp-2 break-words [unicode-bidi:plaintext]"'],
    why: 'inputs preview clamps to two lines' },
  { item: 'cowork-r2-03', official: 'cfbacea79-CgLdQy2F.js#X', binding: 'cfbacea79-D3vYxuG4.js#k',
    from: 'className:e("pt-2 pb-3 flex flex-col gap-1.5 ps-4",u&&"opacity-50")',
    to: 'className:e("overflow-y-auto focus-visible:-outline-offset-2 pt-2 pb-3 flex flex-col gap-1.5 ps-4 max-h-64",u&&"opacity-50")',
    evidence: ['className:a("pt-2 pb-3 flex flex-col gap-1.5 ps-4 max-h-64",p&&"opacity-50")'],
    why: 'expanded inputs list scrolls within max-h-64' },
  { item: 'cowork-r2-03', official: 'cfbacea79-CgLdQy2F.js#X', binding: 'cfbacea79-D3vYxuG4.js#k',
    from: 'className:"text-xs font-mono text-secondary bg-surface-1 px-1 py-0.5 rounded shrink-0 [unicode-bidi:plaintext]"',
    to: 'className:"text-xs font-mono text-secondary bg-surface-1 px-1 py-0.5 rounded min-w-0 [overflow-wrap:anywhere] [unicode-bidi:plaintext]"',
    evidence: ['className:"text-xs font-mono text-secondary bg-surface-1 px-1 py-0.5 rounded min-w-0 [overflow-wrap:anywhere] [unicode-bidi:plaintext]"'],
    why: 'parameter name wraps anywhere instead of overflowing' },
  { item: 'cowork-r2-03', official: 'cfbacea79-CgLdQy2F.js#X', binding: 'cfbacea79-D3vYxuG4.js#k',
    from: 'className:"text-xs font-mono text-muted-as-secondary italic shrink-0 [unicode-bidi:plaintext]"',
    to: 'className:"text-xs font-mono text-muted-as-secondary italic min-w-0 [overflow-wrap:anywhere] [unicode-bidi:plaintext]"',
    evidence: ['className:"text-xs font-mono text-muted-as-secondary italic min-w-0 [overflow-wrap:anywhere] [unicode-bidi:plaintext]"'],
    why: 'parameter type wraps anywhere instead of overflowing' },
  { item: 'cowork-r2-03', official: 'cfbacea79-CgLdQy2F.js#at', binding: 'cfbacea79-D3vYxuG4.js#le',
    from: 'e=>t("span",{className:"text-xs text-muted-as-secondary bg-surface-1 border px-1.5 py-0.5 rounded [overflow-wrap:anywhere] [unicode-bidi:plaintext]",children:Object.hasOwn(I,e)?i.formatMessage(I[e]):b(e).slice(0,h)},e)):$[5];o=r.map(e)',
    to: 'e=>t("span",{className:`text-xs bg-surface-1 border px-1.5 py-0.5 rounded [overflow-wrap:anywhere] [unicode-bidi:plaintext] ${Object.hasOwn(I,e)?"text-primary font-medium":"text-muted-as-secondary font-mono"}`,"data-stands-out":Object.hasOwn(I,e)||void 0,children:Object.hasOwn(I,e)?i.formatMessage(I[e]):b(e).slice(0,h)},e)):$[5];o=[...r.filter(k6=>Object.hasOwn(I,k6)),...r.filter(k6=>!Object.hasOwn(I,k6))].map(e)',
    evidence: ['[...n.filter(s),...n.filter(e=>!s(e))]', '"data-stands-out":Object.hasOwn(je,e)||void 0'],
    why: 'known device permission pills sort first with data-stands-out emphasis and unknown pills use font-mono' },
  { item: 'cowork-r2-03', official: 'cfbacea79-CgLdQy2F.js#at', binding: 'cfbacea79-D3vYxuG4.js#le',
    from: 'n("div",{className:"flex items-center gap-1.5 flex-wrap",children:[a,o]})',
    to: 'n("div",{className:"overflow-y-auto focus-visible:-outline-offset-2 flex items-center gap-1.5 flex-wrap max-h-24",children:[a,o]})',
    evidence: ['className:"flex items-center gap-1.5 flex-wrap max-h-24"'],
    why: 'permission pills container caps height at max-h-24 with scroll' },
  { item: 'cowork-r2-03', official: 'cfbacea79-CgLdQy2F.js#Z', binding: 'cfbacea79-D3vYxuG4.js#z',
    from: 'moreNotShown:{defaultMessage:"{remaining, plural, one {# more not shown} other {# more not shown}}",id:"XclDiIZuhL"},fewer:',
    to: 'moreNotShown:{defaultMessage:"{remaining, plural, one {# more not shown} other {# more not shown}}",id:"XclDiIZuhL"},count:{defaultMessage:"{count, plural, one {# website} other {# websites}}",id:"k7vlia6NBl"},fewer:',
    evidence: ['count:{defaultMessage:"{count, plural, one {# website} other {# websites}}",id:"k7vlia6NBl"}'],
    why: 'adds website count message for expanded site lists' },
  { item: 'cowork-r2-03', official: 'cfbacea79-CgLdQy2F.js#lt', binding: 'cfbacea79-D3vYxuG4.js#Y',
    from: '{sentence:u,entries:d,titleId:f}=ee',
    to: '{sentence:u,entries:d,titleId:f,openAtFirst:oaf,whole:wh,uncapped:uc,short:sh}=ee',
    evidence: ['{sentence:u,entries:f,budgeted:p,titleId:m,openAtFirst:h,whole:g,uncapped:ee,short:_}=c'],
    why: 'site list accepts openAtFirst, whole, uncapped, and short display controls' },
  { item: 'cowork-r2-03', official: 'cfbacea79-CgLdQy2F.js#lt', binding: 'cfbacea79-D3vYxuG4.js#Y',
    from: 'let r=D&&"max-h-60 overflow-y-auto";J1($,36,r)?(L=e("text-caption text-muted-as-secondary [overflow-wrap:anywhere]",r),K1($,36,r,L)):L=$[37]',
    to: 'let r=D&&(sh?"max-h-24":"max-h-60"),rv=D&&"overflow-y-auto",rf=D&&(uc||wh||oaf)&&"scroll-fade-y focus-visible:[mask-image:none]";L=e("text-caption text-muted-as-secondary [overflow-wrap:anywhere]",r,rv,rf)',
    evidence: ['B=P&&(b?"max-h-24":"max-h-60")', 'H=F&&"scroll-fade-y focus-visible:[mask-image:none]"'],
    why: 'expanded site list uses scroll-fade-y mask and optional max-h-24 short cap' },
  { item: 'cowork-r2-03', official: 'cfbacea79-CgLdQy2F.js#lt', binding: 'cfbacea79-D3vYxuG4.js#Y',
    from: 'children:[P,V,H]',
    to: 'children:[D&&(uc||wh||oaf)&&n(a,{children:[p.formatMessage(z.count,{count:d.length}),t("span",{"aria-hidden":"true",children:" \\u00B7 "})]}),P,V,H]',
    evidence: ['x.formatMessage(Z.count,{count:f.length})'],
    why: 'prepends {count} websites prefix when expanded in openAtFirst/whole/uncapped mode' },
  { item: 'cowork-r2-03', official: 'ca55c5368-Cjz72_sU.js#X', binding: 'c3b2e82df-BjgqsML2.js#V',
    from: '{rows:r,rowRoles:i,rowGap:a,servedSpacing:o,shrinkWrapped:s}=n',
    to: '{rows:r,rowRoles:i,rowGap:a,servedSpacing:o,shrinkWrapped:s,stackEveryRow:sr,renderLabel:rl}=n',
    evidence: ['{rows:r,rowRoles:i,rowGap:a,servedSpacing:o,shrinkWrapped:s,stackEveryRow:c,renderLabel:l}=t'],
    why: 'consent details table accepts stackEveryRow and renderLabel' },
  { item: 'cowork-r2-03', official: 'ca55c5368-Cjz72_sU.js#X', binding: 'c3b2e82df-BjgqsML2.js#V',
    from: 'y=`font-sans ${v} font-normal text-muted`,b=`min-w-0 break-words font-sans ${v} text-primary`',
    to: 'y=sr===!0?"font-sans text-footnote font-normal text-secondary forced-colors:text-[color:GrayText]":`font-sans ${v} font-normal text-muted`,b=`min-w-0 break-words font-sans ${sr===!0?"text-body":v} text-primary`',
    evidence: ['g=c===!0?"font-sans text-footnote font-normal text-secondary forced-colors:text-[color:GrayText]":`font-sans ${h} font-normal text-muted`', '_=`min-w-0 break-words font-sans ${c===!0?"text-body":h} text-primary`'],
    why: 'stacked every-row table renders text-footnote labels and text-body values' },
  { item: 'cowork-r2-03', official: 'ca55c5368-Cjz72_sU.js#X', binding: 'c3b2e82df-BjgqsML2.js#V',
    from: '_=a!=="tight"&&(f?l.some(xe):h);x=_||void 0,S=`grid ${p?"@container ":""}${s?"grid-cols-[fit-content(12em)_minmax(0,1fr)]":"grid-cols-[fit-content(33%)_minmax(0,1fr)]"} gap-x-6 ${_?"gap-y-3":"gap-y-1.5"}`',
    to: '_=a!=="tight"&&(f?l.some(xe):h||sr===!0);x=_||void 0,S=`grid ${p?"@container ":""}${s?"grid-cols-[fit-content(12em)_minmax(0,1fr)]":"grid-cols-[fit-content(33%)_minmax(0,1fr)]"} gap-x-6 ${sr===!0?"":_?"gap-y-3":"gap-y-1.5"}`',
    evidence: ['w=a!=="tight"&&(m?p.some(Sn):C||c===!0)', '${c===!0?"":w?"gap-y-3":"gap-y-1.5"}'],
    why: 'stacked every-row table drops grid gap-y in favor of per-row vertical padding' },
  { item: 'cowork-r2-03', official: 'ca55c5368-Cjz72_sU.js#X', binding: 'c3b2e82df-BjgqsML2.js#V',
    from: 'x=!m&&(s||c&&h&&!Me(o,!0))',
    to: 'x=!m&&(s||sr===!0||c&&h&&!Me(o,!0))',
    evidence: ['y=!S&&(s||c===!0||u&&C&&!Ze(o,!0))'],
    why: 'stackEveryRow stacks each table row vertically' },
  { item: 'cowork-r2-03', official: 'ca55c5368-Cjz72_sU.js#X', binding: 'c3b2e82df-BjgqsML2.js#V',
    from: 'e("bdi",{children:a})}),w=',
    to: 'e("bdi",{children:rl?rl(a,r):a})}),w=',
    evidence: ['n("bdi",{children:l?l(a,r):a})'],
    why: 'supports custom renderLabel renderer on table labels' },
  { item: 'cowork-r2-03', official: 'ca55c5368-Cjz72_sU.js#X', binding: 'c3b2e82df-BjgqsML2.js#V',
    from: 'return x?t("div",{"data-stacked":!0,className:"col-span-2 flex min-w-0 flex-col gap-1",children:[C,w]},r)',
    to: 'return x?t("div",{"data-stacked":!0,className:`col-span-2 flex min-w-0 flex-col ${sr===!0?`gap-y-xs py-sm first:pt-0 last:pb-0 ${r>0?"border-t-[0.5px]":""}`:"gap-1"}`,children:[C,w]},r)',
    evidence: ['`gap-y-xs py-sm first:pt-0 last:pb-0 ${r>0?"border-t-[0.5px]":""}`'],
    why: 'stacked rows use gap-y-xs py-sm and 0.5px top dividers when stackEveryRow is on' },
  { item: 'cowork-r2-03', official: 'shared-36-BYpoDCvt.js#sw', binding: 'shared-36-fqRFYwOb.js#bb',
    from: '{size:t,className:n,children:r}=e',
    to: '{size:t,className:n,children:r,"aria-hidden":ah}=e',
    evidence: ['{size:t,className:n,children:r,"aria-hidden":i}=e'],
    why: 'icon tile wrapper accepts aria-hidden' },
  { item: 'cowork-r2-03', official: 'shared-36-BYpoDCvt.js#sw', binding: 'shared-36-fqRFYwOb.js#bb',
    from: 'return J3($,5,r,o,s)?K3($,5,r,o,s,f("div",{style:o,className:s,children:r})):$[8]',
    to: 'return f("div",{"aria-hidden":ah,style:o,className:s,children:r})',
    evidence: ['y("div",{"aria-hidden":i,style:s,className:c,children:r})'],
    why: 'forwards aria-hidden to icon tile root div' },
  { item: 'cowork-r2-03', official: 'shared-36-BYpoDCvt.js#cw', binding: 'shared-36-fqRFYwOb.js#xb',
    from: 'f("p",{className:"font-sans shrink-0 leading-tight",children:l})',
    to: 'f("span",{dir:"auto",className:"font-sans shrink-0 leading-tight",children:l})',
    evidence: ['y("span",{dir:"auto",className:"font-sans shrink-0 leading-tight",children:l})'],
    why: 'monogram letter renders inside span dir="auto" instead of p' },
  { item: 'cowork-r2-03', official: 'ccbc7e432-B49W6Hmz.js#ze', binding: 'ccbc7e432-DK6QVgWB.js#S',
    from: 'a.dictationOwnsEscape?.()&&a.isDictationLive?.()',
    to: 'a.isDictationLive?.()&&a.dictationOwnsEscape?.(n)',
    evidence: ['i.isDictationLive?.()&&i.dictationOwnsEscape?.(r)'],
    why: 'passes keydown event to dictationOwnsEscape after checking isDictationLive' },
  { item: 'cowork-r2-03', official: 'ccbc7e432-B49W6Hmz.js#ze', binding: 'ccbc7e432-DK6QVgWB.js#S',
    from: '||g(t.activeElement,a.isOwnComposer))return;',
    // bugcheck-20261206 #5: not the imported asElementNode `ee`: the handler's own later `let ee` shadows it, so the guard
    // threw in the temporal dead zone on every Escape and the card's Deny (Esc) never ran. activeElement is an Element or null.
    to: '||!!t.activeElement?.closest?.("[data-popup-open]")||g(t.activeElement,a.isOwnComposer))return;',
    evidence: ['Fe(r,t.activeElement)'],
    why: 'yields Escape when focus is inside an open popup ([data-popup-open])' },
];

// Cited live 482626c0a9 ports (chat-cowork-live-482626-20261219, lane cowork-session; scripts/official-live-ports.mjs).
export const PORTS_LIVE = [
  // c14f706e5#Zt (live shared-80#qeH): dropdown hint uses text-secondary
  {
    item: 'cowork-session-approval-1',
    official: 'shared-80-Bq3s5JuP.js#qeH',
    binding: `${ACTIONS}#Zt`,
    from: 'className:"text-footnote text-muted-as-secondary",children:w',
    to: 'className:"text-footnote text-secondary",children:w',
    evidence: ['"text-footnote text-secondary"'],
    why: 'use text-secondary instead of text-muted-as-secondary on approval dropdown hint',
  },
  // c96142a4d#gt / #pt (live shared-80#yr / #qa): text-muted-as-secondary -> text-secondary
  {
    item: 'cowork-session-approval-2',
    official: 'shared-80-Bq3s5JuP.js#yr',
    binding: `${CARD}#gt`,
    from: 'className:"ps-1 text-body italic text-muted-as-secondary",children:y',
    to: 'className:"ps-1 text-body italic text-secondary",children:y',
    evidence: ['"text-body italic text-secondary"'],
    why: 'use text-secondary on expanded consentInputsNotice',
  },
  {
    item: 'cowork-session-approval-2',
    official: 'shared-80-Bq3s5JuP.js#yr',
    binding: `${CARD}#gt`,
    from: 'className:"text-body italic text-muted-as-secondary",children:y',
    to: 'className:"text-body italic text-secondary",children:y',
    evidence: ['"text-body italic text-secondary"'],
    why: 'use text-secondary on collapsed consentInputsNotice',
  },
  {
    item: 'cowork-session-approval-2',
    official: 'shared-80-Bq3s5JuP.js#qa',
    binding: `${CARD}#gt`,
    from: 'className:"text-muted-as-secondary transition-transform motion-reduce:transition-none"',
    to: 'className:"text-secondary transition-transform motion-reduce:transition-none"',
    evidence: ['name:"CaretRight",size:"sm",className:"text-secondary"'],
    why: 'use text-secondary on details CaretRight icon',
  },
  {
    item: 'cowork-session-approval-2',
    official: 'shared-80-Bq3s5JuP.js#qa',
    binding: `${CARD}#pt`,
    from: 'className:"text-muted-as-secondary"',
    to: 'className:"text-secondary"',
    evidence: ['className:"text-secondary"'],
    why: 'use text-secondary on tool approval card glyph icon',
  },
  // cef5c410f#x (live shared-55#cp): group/report container & title report-corner spacing
  {
    item: 'cowork-session-approval-3',
    official: 'shared-55-BXxG1-aZ.js#cp',
    binding: 'cef5c410f-CltsPYHI.js#x',
    from: 'e6=u("text-heading text-primary text-start","ps-[var(--hub-card-text-indent,--spacing(1))]",g)',
    to: 'e6=u("text-heading text-primary text-start","ps-[var(--hub-card-text-indent,--spacing(1))]","group-has-[[data-report-corner]]/report:me-8 group-has-[[data-report-corner]]/report:min-h-6",g)',
    evidence: ['"group-has-[[data-report-corner]]/report:me-8 group-has-[[data-report-corner]]/report:min-h-6"'],
    why: 'reserve corner clearance on hub-approval-card title when report corner is present',
  },
  {
    item: 'cowork-session-approval-3',
    official: 'shared-55-BXxG1-aZ.js#cp',
    binding: 'cef5c410f-CltsPYHI.js#x',
    from: 'k=y?n(s.Root,{className:"flex min-w-0 flex-col",open:d,onOpenChange:f,children:[M6,w,T,E,P6,t(s.Panel,{className:"w-full",children:t("div",{className:"pt-sm",children:l})}),D]}):n("div",{className:"flex min-w-0 flex-col",children:[M6,w,T,E,D]})',
    to: 'k=y?n(s.Root,{className:"group/report relative flex min-w-0 flex-col",open:d,onOpenChange:f,children:[M6,w,T,E,P6,t(s.Panel,{className:"w-full",children:t("div",{className:"pt-sm",children:l})}),D]}):n("div",{className:"group/report relative flex min-w-0 flex-col",children:[M6,w,T,E,D]})',
    evidence: ['"group/report relative flex min-w-0 flex-col"'],
    why: 'mark hub-approval-card inner stack as group/report relative container',
  },
  // c3b2e82df#V (live shared-31#p7): remove border-t-[0.5px] on stacked rows & use text-secondary for labels
  {
    item: 'cowork-session-approval-4',
    official: 'shared-31-QKey9fim.js#p7',
    binding: 'c3b2e82df-BjgqsML2.js#V',
    from: 'y=sr===!0?"font-sans text-footnote font-normal text-secondary forced-colors:text-[color:GrayText]":`font-sans ${v} font-normal text-muted`',
    to: 'y=sr===!0?"font-sans text-footnote font-normal text-secondary forced-colors:text-[color:GrayText]":`font-sans ${v} font-normal text-secondary`',
    evidence: ['`font-sans ${g} font-normal text-secondary`'],
    why: 'use text-secondary for non-stacked consent details table labels',
  },
  {
    item: 'cowork-session-approval-4',
    official: 'shared-31-QKey9fim.js#p7',
    binding: 'c3b2e82df-BjgqsML2.js#V',
    from: 'className:`col-span-2 flex min-w-0 flex-col ${sr===!0?`gap-y-xs py-sm first:pt-0 last:pb-0 ${r>0?"border-t-[0.5px]":""}`:"gap-1"}`',
    to: 'className:`col-span-2 flex min-w-0 flex-col ${sr===!0?"gap-y-xs py-sm first:pt-0 last:pb-0":"gap-1"}`',
    evidence: ['className:"col-span-2 flex min-w-0 flex-col gap-y-xs py-sm first:pt-0 last:pb-0"'],
    why: 'drop border-t-[0.5px] divider from stacked consent table rows',
  },
  // cfbacea79 (live shared-31#fy / #Ey / #Be): contrast-more:opacity-80 and 16x text-muted-as-secondary -> text-secondary
  {
    item: 'cowork-session-approval-5',
    official: 'shared-31-QKey9fim.js#fy',
    binding: 'cfbacea79-D3vYxuG4.js#k',
    from: 'e("text-xs text-muted-as-secondary leading-normal break-words [unicode-bidi:plaintext]',
    to: 'e("text-xs text-secondary leading-normal break-words [unicode-bidi:plaintext]',
    evidence: ['"text-xs text-secondary leading-normal break-words'],
    why: 'use text-secondary on tool description',
  },
  {
    item: 'cowork-session-approval-5',
    official: 'shared-31-QKey9fim.js#fy',
    binding: 'cfbacea79-D3vYxuG4.js#k',
    from: 'className:"w-fit text-xs text-muted-as-secondary hover:text-secondary-control"',
    to: 'className:"w-fit text-xs text-secondary hover:text-secondary-control"',
    evidence: ['className:"self-start text-secondary"'],
    why: 'use text-secondary on Show more/less toggle',
  },
  {
    item: 'cowork-session-approval-5',
    official: 'shared-31-QKey9fim.js#fy',
    binding: 'cfbacea79-D3vYxuG4.js#k',
    from: 'className:"flex items-center w-fit max-w-full text-start text-xs text-muted-as-secondary hover:text-secondary-control mt-0.5"',
    to: 'className:"flex items-center w-fit max-w-full text-start text-xs text-secondary hover:text-secondary-control mt-0.5"',
    evidence: ['text-xs text-secondary'],
    why: 'use text-secondary on Takes # inputs fold button',
  },
  {
    item: 'cowork-session-approval-5',
    official: 'shared-31-QKey9fim.js#fy',
    binding: 'cfbacea79-D3vYxuG4.js#k',
    from: 'ps-4 max-h-64",u&&"opacity-50")',
    to: 'ps-4 max-h-64",u&&"opacity-50 contrast-more:opacity-80")',
    evidence: ['"opacity-50 contrast-more:opacity-80"'],
    why: 'raise dimmed tool details opacity in forced/high contrast mode',
  },
  {
    item: 'cowork-session-approval-5',
    official: 'shared-31-QKey9fim.js#fy',
    binding: 'cfbacea79-D3vYxuG4.js#k',
    from: 'className:"text-xs font-mono text-muted-as-secondary italic min-w-0 [overflow-wrap:anywhere] [unicode-bidi:plaintext]"',
    to: 'className:"text-xs font-mono text-secondary italic min-w-0 [overflow-wrap:anywhere] [unicode-bidi:plaintext]"',
    evidence: ['text-xs text-secondary'],
    why: 'use text-secondary on parameter type',
  },
  {
    item: 'cowork-session-approval-5',
    official: 'shared-31-QKey9fim.js#fy',
    binding: 'cfbacea79-D3vYxuG4.js#k',
    from: 'className:"text-xs text-muted-as-secondary shrink-0"',
    to: 'className:"text-xs text-secondary shrink-0"',
    evidence: ['text-xs text-secondary'],
    why: 'use text-secondary on parameter required label',
  },
  {
    item: 'cowork-session-approval-5',
    official: 'shared-31-QKey9fim.js#fy',
    binding: 'cfbacea79-D3vYxuG4.js#k',
    from: 'className:"text-xs text-muted-as-secondary leading-normal [unicode-bidi:plaintext]"',
    to: 'className:"text-xs text-secondary leading-normal [unicode-bidi:plaintext]"',
    evidence: ['text-xs text-secondary'],
    why: 'use text-secondary on parameter description',
  },
  {
    item: 'cowork-session-approval-5',
    official: 'shared-31-QKey9fim.js#Be',
    binding: 'cfbacea79-D3vYxuG4.js#k',
    from: 'className:e("ps-4 pb-1 text-caption text-muted-as-secondary",u&&"opacity-50")',
    to: 'className:e("ps-4 pb-1 text-caption text-secondary",u&&"opacity-50 contrast-more:opacity-80")',
    evidence: ['"text-caption text-secondary"'],
    why: 'use text-secondary and contrast-more opacity on raw schema disclosure',
  },
  {
    item: 'cowork-session-approval-5',
    official: 'shared-31-QKey9fim.js#Be',
    binding: 'cfbacea79-D3vYxuG4.js#k',
    from: 'className:"text-caption text-muted-as-secondary",children:t(v,{defaultMessage:"The rest of this description',
    to: 'className:"text-caption text-secondary",children:t(v,{defaultMessage:"The rest of this description',
    evidence: ['"text-caption text-secondary"'],
    why: 'use text-secondary on truncated description notice',
  },
  {
    item: 'cowork-session-approval-5',
    official: 'shared-31-QKey9fim.js#Be',
    binding: 'cfbacea79-D3vYxuG4.js#k',
    from: 'className:"text-caption text-muted-as-secondary",children:t(v,{defaultMessage:"This text changed;',
    to: 'className:"text-caption text-secondary",children:t(v,{defaultMessage:"This text changed;',
    evidence: ['"text-caption text-secondary"'],
    why: 'use text-secondary on changed description notice',
  },
  {
    item: 'cowork-session-approval-5',
    official: 'shared-31-QKey9fim.js#Be',
    binding: 'cfbacea79-D3vYxuG4.js#k',
    from: 'className:"text-caption text-muted-as-secondary",children:t(v,{defaultMessage:"The rest of this schema',
    to: 'className:"text-caption text-secondary",children:t(v,{defaultMessage:"The rest of this schema',
    evidence: ['"text-caption text-secondary"'],
    why: 'use text-secondary on truncated schema notice',
  },
  {
    item: 'cowork-session-approval-5',
    official: 'shared-31-QKey9fim.js#Ey',
    binding: 'cfbacea79-D3vYxuG4.js#ce',
    from: 'className:"text-xs text-muted-as-secondary italic mt-0.5"',
    to: 'className:"text-xs text-secondary italic mt-0.5"',
    evidence: ['className:"text-xs text-secondary italic mt-0.5"'],
    why: 'use text-secondary on Loading details status text',
  },
  {
    item: 'cowork-session-approval-5',
    official: 'shared-31-QKey9fim.js#Be',
    binding: 'cfbacea79-D3vYxuG4.js#ce',
    from: 'animate-placeholder-reveal text-caption text-muted-as-secondary italic',
    to: 'animate-placeholder-reveal text-caption text-secondary italic',
    evidence: ['"text-caption text-secondary"'],
    why: 'use text-secondary on framesUnknown placeholder text',
  },
  {
    item: 'cowork-session-approval-5',
    official: 'shared-31-QKey9fim.js#Be',
    binding: 'cfbacea79-D3vYxuG4.js#q',
    from: 'className:"text-caption text-muted-as-secondary"',
    to: 'className:"text-caption text-secondary"',
    evidence: ['"text-caption text-secondary"'],
    why: 'use text-secondary on withheld device permissions notice',
  },
  {
    item: 'cowork-session-approval-5',
    official: 'shared-31-QKey9fim.js#Ey',
    binding: 'cfbacea79-D3vYxuG4.js#le',
    from: 'className:"text-xs text-muted-as-secondary",children:t(v,{defaultMessage:"Asks to use:"',
    to: 'className:"text-xs text-secondary",children:t(v,{defaultMessage:"Asks to use:"',
    evidence: ['text-xs text-secondary'],
    why: 'use text-secondary on Asks to use label',
  },
  {
    item: 'cowork-session-approval-5',
    official: 'shared-31-QKey9fim.js#Ey',
    binding: 'cfbacea79-D3vYxuG4.js#le',
    from: ':"text-muted-as-secondary font-mono"',
    to: ':"text-secondary font-mono"',
    evidence: ['text-xs text-secondary'],
    why: 'use text-secondary on unknown permission pill',
  },
  {
    item: 'cowork-session-approval-5',
    official: 'shared-31-QKey9fim.js#Be',
    binding: 'cfbacea79-D3vYxuG4.js#Y',
    from: '"text-caption text-muted-as-secondary [overflow-wrap:anywhere]"',
    to: '"text-caption text-secondary [overflow-wrap:anywhere]"',
    evidence: ['"text-caption text-secondary"'],
    why: 'use text-secondary on frame sites list',
  },
  // shared-26#cT/#lT (live shared-55#b5/#bF): data-approval-deny and data-approval-needs-aim
  {
    item: 'cowork-session-approval-6',
    official: 'shared-55-BXxG1-aZ.js#bF',
    binding: `${DECISIONS}#cT`,
    from: 'u(lT,{action:t,digit:1,',
    to: 'u(lT,{action:t,isDeny:!0,digit:1,',
    evidence: ['"data-approval-deny":y3(E)'],
    why: 'tag the deny action button with isDeny so ApprovalActionButton emits data-approval-deny',
  },
  {
    item: 'cowork-session-approval-6',
    official: 'shared-55-BXxG1-aZ.js#bF',
    binding: `${DECISIONS}#lT`,
    from: '{action:t,digit:n,showDigitKeycaps:r,',
    to: '{action:t,isDeny:_isDeny,digit:n,showDigitKeycaps:r,',
    evidence: ['"data-approval-deny":y3(E)', '"data-approval-needs-aim":y3(r.needsAim)'],
    why: 'accept isDeny prop on ApprovalActionButton',
  },
  {
    item: 'cowork-session-approval-6',
    official: 'shared-55-BXxG1-aZ.js#bF',
    binding: `${DECISIONS}#lT`,
    from: '"data-approval-variant":_,onKeyDown:L?rT:void 0,variant:_,"data-testid":R,className:l("max-w-full min-w-0",ye,a&&"w-full justify-center")',
    to: '"data-approval-variant":_,"data-approval-deny":_isDeny?"":void 0,"data-approval-needs-aim":t.needsAim?"":void 0,onKeyDown:L?rT:void 0,variant:_,"data-testid":R,className:l("max-w-full min-w-0",ye,a&&"w-full justify-center")',
    evidence: ['"data-approval-deny":y3(E)', '"data-approval-needs-aim":y3(r.needsAim)'],
    why: 'emit data-approval-deny and data-approval-needs-aim attributes on standard approval action button',
  },
];

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--locate')) {
    for (const f of await locateRoots()) console.log('root', `${f.file}#${f.local}`, f.declarationSha256, f.pinned ? 'pinned' : 'UNPINNED');
    for (const a of await pinAdapters()) console.log('adapter', a.original, a.declarationSha256, a.pinned ? 'pinned' : 'UNPINNED');
  } else await extractCoworkApprovalV4({ check: process.argv.includes('--check'), dryRun: process.argv.includes('--dry-run') });
}
