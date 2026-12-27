// Chat knowledge, 4.16336.0 source contract (claude-4.16336.0-migrate-20261104, account2 batch 6, region chat-knowledge):
// the same semantic roots scripts/extract-chat-knowledge.mjs cuts from 3.6556.2 into src/generated/chat-knowledge (the
// claude.ai project knowledge tiles, capacity bar, "Add files" menu and text dialog, and the memory preview the Chat
// project page and Settings > Memory render), cut from the frozen 4.16336.0 snapshot into the isolated graph
// src/generated/chat-knowledge-v4. The 3.6556.2 output is untouched (staged double output; no production switch:
// src/source-project-knowledge.jsx and src/source-settings-memory.jsx keep importing src/generated/chat-knowledge).
//
//   shared-36-fqRFYwOb  U_  KnowledgeFileThumbnail   (3.6556.2 shared-7 mD)
//                       rv  KnowledgeFileTag         (3.6556.2 shared-7 OD)
//                       b_  knowledgeFileTagName     (3.6556.2 shared-7 GE)
//   shared-4-C_EiQb9h   Yj  formatKnowledgeFileSize  (3.6556.2 shared-3 FD)
//   c52b32660-CmYsbpbF  be  KnowledgeCapacityBar     (3.6556.2 c52b32660 ge; chunk-internal)
//                       Ae  useKnowledgeRemovalFocus (4.16336.0 only; chunk-internal; library-pages r4-04)
//   c618e4d0c-CCZCj1Yk  y   useKnowledgeSelection    (4.16336.0 only; c52b32660 Te's selection state; library-pages r4-03)
//                       x   KnowledgeSelectionToolbar (4.16336.0 only; Te's "{count} selected" toolbar)
//   cf2f34ee4-CGe8SQnD  vi  AddTextContentDialog     (3.6556.2 cf2f34ee4 kr; chunk-internal)
//                       si  createTextContentDraft   (3.6556.2 cf2f34ee4 vr; chunk-internal)
//                       oi  KnowledgeAddMenu         (3.6556.2 cf2f34ee4 _r)
//   cffc9ea71-Do_Jrd6d  C   MemoryPreviewContent     (3.6556.2 cffc9ea71 w)
//
// Machinery: the shared runSlicer engine (scripts/extract-working-line.mjs, not changed here):
//   - sourceContract scripts/official-4.16336.0.mjs (vendor-frame React aliases checked against their declarators);
//   - sharedGraph 'cds-core' (CDS names are cds-core publicNames; cds-core module state without a publicName stops
//     generation, D46); the reviewed cds-core manifest sha256 is pinned (CDS_CORE_MANIFEST_SHA256);
//   - linkedAreas (D1, account2/plan.json chat-knowledge `linked`: code-routines-v4, routines-shared-v4, sessions-page-v4,
//     working-line-v4, plus the 4.16336.0 graphs the plan lists as owners of this closure's bindings): every binding one
//     of them holds and exports is imported from it, never cut again. proposal-group-v4 is not linked: the closure only
//     reaches its c25d7186f chart palette (pure, two bindings), and that graph is still waiting on a code-start-v4 patch;
//   - host boundaries as localAdapters (file#local): the same official services the 3.6556.2 graph adapts, now in their
//     4.16336.0 chunks/locals (the knowledge hooks moved shared-4 -> shared-4, shared-182 -> shared-212, shared-156 ->
//     shared-183, the tile route shared-52 hz -> shared-62 KM, the GitHub sync modal shared-7 qk -> shared-36 Mb), plus the
//     4.16336.0-only memory edit limits (shared-212 cB / sB, GrowthBook claudeai_saffron_frontend). The starter-project
//     tooltip ($r, 3.6556.2 cf2f34ee4 ur, the chat-projects host adapter) and the react-intl / errors / feature-flag
//     services are the existing host adapters. src/source-chat-knowledge-v4-adapters.jsx answers them, re-exporting the
//     3.6556.2 host adapter where the official contract is unchanged. Each original is pinned by features and by its raw
//     declaration sha256 (ADAPTER_PINS).
// Roots are located on the official AST: each root is the only top-level declaration of its chunk whose raw text has the
// probe and whose prettier form carries every feature, under the reviewed local, with its raw declaration sha256 pinned
// (ROOT_PINS). No pin is ever refreshed by a script.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import * as official from './official-4.16336.0.mjs';
import { runSlicer, readSource, featureText, assertFeatures } from './extract-working-line.mjs';
import { portsLive, mergeRewrites } from './official-live-ports.mjs';

const root = path.resolve(import.meta.dirname, '..');
const generatedRoot = path.join(root, 'src/generated');
export const CHAT_KNOWLEDGE_V4_OUTPUT = 'src/generated/chat-knowledge-v4';
const ADAPTER_FILE = 'src/source-chat-knowledge-v4-adapters.jsx';
const sha = bytes => createHash('sha256').update(bytes).digest('hex');

// The cds-core graph this area was reviewed against (cds-core wave 6).
export const CDS_CORE_MANIFEST_SHA256 = '07bebd7b6e8a871a2404f11e616d3fcd51ab01ccc18bdbb5cd3fa755d1bd66e9';

const S4 = 'shared-4-C_EiQb9h.js', S36 = 'shared-36-fqRFYwOb.js', S25 = 'shared-25-D-aF0gt9.js', S62 = 'shared-62-DoCqVpIq.js';
const S183 = 'shared-183-B2N6Zy4J.js', S212 = 'shared-212-BHMAi0oa.js';
const S8 = 'shared-8-BqfCbkJd.js', S123 = 'shared-123-1Hc1RTKl.js', SELECT = 'c618e4d0c-CCZCj1Yk.js';
const CAPACITY = 'c52b32660-CmYsbpbF.js', ADD = 'cf2f34ee4-CGe8SQnD.js', MEMORY = 'cffc9ea71-Do_Jrd6d.js', INTL = official.vendorIntl;

// ── Roots: file -> local -> { name, export (the chunk's own alias, null: chunk-internal), probe (raw), features } ──────
export const ROOTS = {
  [S36]: {
    U_: { name: 'KnowledgeFileThumbnail', export: 'Aa', probe: '"data-testid":"file-thumbnail"',
      features: ['"data-testid": "file-thumbnail",', '"file-thumbnail-fade-in flex-1 min-w-0 overflow-hidden text-start",', 'handleClick: r,'] },
    rv: { name: 'KnowledgeFileTag', export: 'Ma', probe: 'text-text-300 text-[11px] leading-[13px]',
      features: ['{ tagName: t, tooltipText: n, className: r } = e,', '"uppercase truncate font-sans text-text-300 text-[11px] leading-[13px]",'] },
    b_: { name: 'knowledgeFileTagName', export: 'Ha', probe: '.slice(1):"text"',
      features: ['kl({ imagesEnabled: !0 }).includes(t[0].toLowerCase())', '? t[0].slice(1)', ': "text";'] },
    // library-fix2 Q8. S_: c52b32660 ge's card click (`ae(u)`): in selection mode the click toggles the card, else it runs
    // handleClick or opens the preview (isPreviewOpen / setIsPreviewOpen drive Y).
    S_: { name: 'useKnowledgeCardPreview', export: 'Ua', probe: 'isPreviewOpen:a,setIsPreviewOpen:o',
      features: ['n && r ? r(!i, !1) : t ? t() : o(!0);', 'isPreviewOpen: a,', 'setIsPreviewOpen: o,'] },
  },
  [S4]: {
    Yj: { name: 'formatKnowledgeFileSize', export: 'xt', probe: 'unitDisplay:n==="short"&&',
      features: ['unitDisplay: n === "short" && a === 0 ? "long" : n,', 'return r ? Jo(e.locale, o) : o;'] },
  },
  // be: the capacity bar the knowledge list leads with: progressbar, "{pctUsed}% of project capacity used", the Info
  // "Learn more about project knowledge" button, "Search mode", the at-capacity line.
  [CAPACITY]: {
    be: { name: 'KnowledgeCapacityBar', export: null, probe: 'barvY20yMi',
      features: ['{ size: i, projectUuid: a, tooltipContent: o } = r,', 'defaultMessage: "{pctUsed}% of project capacity used",', 'id: "barvY20yMi",',
        'href: "https://support.anthropic.com/en/articles/9517075-what-are-projects",', 'defaultMessage: "Learn more about project knowledge",',
        't(O, { defaultMessage: "Search mode", id: "BIYQtyYBdw" }),'] },
    // library-pages r4-04. Ae: Te's focus hand-off after a removal or on leaving selection mode: the next card's
    // `[role="checkbox"]`, else the "Add files" button (it waits for the alertdialog to disconnect).
    Ae: { name: 'useKnowledgeRemovalFocus', export: null, probe: 'addFilesButtonRef:i}=e',
      features: ['isInSelectionMode: t,', 'gridRef: n,', 'toolbarRef: r,', 'addFilesButtonRef: i,', `let e = d.activeElement?.closest('[role="alertdialog"]'),`,
        't.observe(d.body, { childList: !0, subtree: !0 });'] },
    // library-fix2 Q8. Y: the knowledge file preview c52b32660 ge opens (`t(Y,{doc:a,isOpen:p,onClose:v})`): Dialog
    // Root / Popup size 3xl, Header showClose with the file name, c90ba2a6f's rich / raw toggle for HTML / SVG / Mermaid /
    // CSV / TSV / Markdown, and c9260427e P (pe) in "h-[70vh] overflow-hidden rounded border bg-surface-0".
    Y: { name: 'KnowledgeFilePreviewDialog', export: null, probe: 'h-[70vh] overflow-hidden rounded border bg-surface-0',
      features: ['{ doc: i, isOpen: a, onClose: o } = e,', 't(u.Header, { showClose: !0, children: i.file_name }),', '"h-[70vh] overflow-hidden rounded border bg-surface-0",',
        'n(u.Popup, { size: "3xl", children: [m, y] })'] },
  },
  // library-pages r4-03. c52b32660 Te's multi-select: y keeps the selected { uuid, type } items (shift-range, select all,
  // the selection mode) and x is its toolbar (the select-all Checkbox, "{count} selected", Trash delete, X cancel).
  [SELECT]: {
    y: { name: 'useKnowledgeSelection', export: 'n', probe: 'selectAllScope',
      features: ['i = n?.rangeItems ?? e,', 'a = n?.selectAllScope ?? e,', 'selectedItems: m,', 'handleSelect: x,', 'selectAllItems: S,', 'isInSelectionMode: w,', 'toggleSelectMode: C,'] },
    x: { name: 'KnowledgeSelectionToolbar', export: 't', probe: 'N0IAIYom8U',
      features: ['handleSelectAll: h,', 'handleCancel: _,', 'handleDeleteSelected: v,', 'defaultMessage: "<format>{count}</format> selected",', 'id: "N0IAIYom8U",',
        'id: "TmuLafn4Jw",', 'className: "group/menu flex items-center rounded-lg w-full gap-2.5",'] },
  },
  [ADD]: {
    // library-21: vi (the "Add text content" dialog) is a host boundary now (HOST_ADAPTERS, the 6.28899.6 cdeaafbfc#Za port).
    // oi's draft (`[S] = s(si)`): a store of { title, content } the dialog edits and a save resets (S.setState(_i)).
    si: { name: 'createTextContentDraft', export: null, probe: 'return Ne(ci)', features: ['return Ne(ci);'] },
    oi: { name: 'KnowledgeAddMenu', export: 'm', probe: 'callerIdentifier:"project"',
      features: ['K0($, 0, { callerIdentifier: "project", toggleGithubModalOpen: E })', 'defaultMessage: "Error saving text content",',
        '"data-testid": "project-doc-upload",', 'i(vi, { isOpen: C, onClose: ne, draft: S, onSave: W }),'] },
  },
  [MEMORY]: {
    C: { name: 'MemoryPreviewContent', export: 'n', probe: 'bottomCTA:s',
      features: ['modalView: i,', 'setModalView: o,', 'bottomCTA: s,', 'onAfterUpdate: u,', 'd = v(t ? "project" : "account"),'] },
  },
};
// 3.6556.2 outputs of this area with no 4.16336.0 counterpart cut here (provenance.json `notPorted`).
export const NOT_PORTED = [
  { previous: '3.6556.2 helper modules (shared-52, shared-5, shared-78, shared-182, shared-2, shared-25, shared-frame To, …)',
    why: 'sliced inside the closure under their 4.16336.0 chunks and locals, or linked from the 4.16336.0 graph that holds them; this graph exports only the semantic roots' },
  { previous: 'viewTabsCopies shared-frame-6jtSkIit.js#To (3.6556.2 manifest)', why: 'no copy: the CDS names this closure reads are cds-core publicNames (sharedGraph cds-core)' },
];
// Reviewed pins: raw declaration sha256 (official bytes) of every root (`--locate` prints them; never refreshed by a script).
export const ROOT_PINS = {
  'shared-36-fqRFYwOb.js#U_': '463c9bdff33f115a0ca70754be8a0ac85c04c8ca7134c0be300bc29d1e9bdab2',
  'shared-36-fqRFYwOb.js#rv': '4014e8b2fd78db9b031d2a015f42e54cf6dbfd242f6214af0692dd1942034ac7',
  'shared-36-fqRFYwOb.js#b_': 'c6c1105a79081362f5bc7c8c14847cd2cf6c87e22b5f821716de42a8b24ac569',
  'shared-36-fqRFYwOb.js#S_': '027c296d69c8cb0b1cf6e5ff442882685056c42f7595a47203fa118c84a590f7',
  'shared-4-C_EiQb9h.js#Yj': '432764bef2402e1d02bdd9aa334156911dedeee41f17c3c989c5f5b8d044fe42',
  'c52b32660-CmYsbpbF.js#be': 'ec0b3afaea9239b4ce4a611cca6870c0e13e57d930ca6b4c28e614ca6a29b31b',
  'c52b32660-CmYsbpbF.js#Ae': 'bd500440f3ad3beef5786b1dbba87e3619990de84bca0eab4718a0c036300e03',
  'c52b32660-CmYsbpbF.js#Y': '56a28bf417df33585045ee281bfd329ed5da084e82aed70300419e720a446462',
  'c618e4d0c-CCZCj1Yk.js#y': '0044d2019685f43c20ec3182713a63dbdfe0df33f457d2ffc5c4ebaa6ad9bbfa',
  'c618e4d0c-CCZCj1Yk.js#x': '32ddd6b61aeb4efaecc299be78bbe8d990b01a6ad021e739438b4fe21cd77009',
  'cf2f34ee4-CGe8SQnD.js#si': 'f7442f5f359b941b4f5f7c15b653385587b5efa8561bef11eaa4b4e72eea97b9',
  'cf2f34ee4-CGe8SQnD.js#oi': '7399fa6860f9f9105799a690243c575d820aad948885e39f7d70f6effa8e344d',
  'cffc9ea71-Do_Jrd6d.js#C': '39449f2ecdab8b4510af93ecd3a96ed8e29cad1c539ff50a4c27394b18052d21',
};

// ── Host boundaries: file#local -> { name (export of the adapter module), from (host module it re-exports, or null
// when the adapter module answers it itself), features, why } ──────────────────────────────────────────────────────────
const CK = 'src/source-chat-knowledge-adapters.jsx', RS = 'src/source-routines-shared-adapters.jsx', PV3 = 'src/source-project-v3-adapters.jsx';
export const HOST_ADAPTERS = {
  // react-intl, the errors provider and GrowthBook feature flags (the routines-shared host services every 4.16336.0
  // region re-exports; useFeatureIsOn answers off: cf2f34ee4 di's nebula_drift_enabled MCP sources stay hidden, E49).
  [`${INTL}#q`]: { name: 'useIntl', from: RS, features: ['return (Mt(e), e);'] },
  [`${INTL}#Gt`]: { name: 'FormattedMessage', from: RS, features: ['var Gt = a(Wt, Ut);'] },
  // library-13b: the routines-shared errors plus `announce` (6.28899.6 shared-206 _x, the polite live region), declared by the
  // adapter module (the rewritten oi announces "File added to project" through it).
  [`${S62}#rP`]: { name: 'useErrors', from: null, features: ['Error("Must be called within ErrorsProvider"),'] },
  // library-21 (port with citation): cf2f34ee4 vi, the "Add text content" dialog, is answered by the adapter module's port of
  // 6.28899.6 cdeaafbfc-C3V2Bw1l.js#Za / #Qa (discard confirmation shared-8#jk, saving state, error banner, title checks);
  // 4.16336.0's own vi / yi have none of these and cds-core (4.16336.0) cannot link the 6.28899.6 closure.
  [`${ADD}#vi`]: { name: 'AddTextContentDialog', from: null,
    features: ['{ isOpen: t, onClose: n, draft: r, onSave: a } = e,', 'defaultMessage: "Add text content",', 'id: "wgxHbQ7D69",', 'size: "lg",'] },
  [`${S25}#ko`]: { name: 'useFeatureIsOn', from: RS, features: ['return go(J1($, 0, e) ? K1($, 0, e, H(e)) : $[1]).on;'] },
  // cffc9ea71 C's memory services (3.6556.2 c274117ff _, shared-182 $k / iA, c89efce1a rc): this machine's memory
  // (electron/chat-memory.mjs) through ChatMemoryHostContext, unchanged contracts.
  ['c274117ff-CGNUUDgh.js#_']: { name: 'useChatMemoryAvailable', from: CK, features: ['e === "project" && n === "disabled_by_user" && r === !0'] },
  [`${S212}#Oz`]: { name: 'useChatMemoryQuery', from: CK, features: ['/api/organizations/${a}/memory?project_uuid=${e}', 'c = !!(e && t?.includeProjectImport),'] },
  [`${S212}#Rz`]: { name: 'useUpdateChatMemoryControls', from: CK, features: ['skipAutoResynthesize: r,', 'onChainSuccess: i,'] },
  ['c89efce1a-CleBUUAy.js#Mu']: { name: 'ChatMemoryMarkdown', from: CK, features: ['blockCitations: i,', 'normalizationMode: o,'] },
  // 4.16336.0 only: cffc9ea71 T's edit limits (GrowthBook dynamic config claudeai_saffron_frontend max_control_chars /
  // max_num_controls). No GrowthBook here: the official defaults (100 / 10) the config read falls back to.
  [`${S212}#cB`]: { name: 'useMemoryMaxControlChars', from: null, features: ['return Er("claudeai_saffron_frontend", "max_control_chars", 100, Qr);'] },
  [`${S212}#sB`]: { name: 'useMemoryMaxControls', from: null, features: ['return Er("claudeai_saffron_frontend", "max_num_controls", 10, Qr);'] },
  // cf2f34ee4 oi (the knowledge rail's "Add files" control) and di (its dropdown): the local project's services
  // (3.6556.2 shared-182 QW / yz, shared-156 tj / XA / wS, shared-4 Nb / kb / Qb, shared-7 qk, cf2f34ee4 Er / ur).
  [`${S212}#GQ`]: { name: 'useCreateKnowledgeText', from: CK, features: ['["create_project_doc", { orgUuid: i, projectUuid: e }]'] },
  [`${S212}#RW`]: { name: 'useKnowledgeProject', from: CK, features: ['placeholderFromLists: i,', 'refetchInterval: s,'] },
  [`${S183}#nN`]: { name: 'useKnowledgeGithubAvailable', from: CK, features: ['return rN() === !0;'] },
  [`${S183}#ZM`]: { name: 'useKnowledgeGithubAuth', from: CK, features: ['callerIdentifier: t,', 'toggleGithubModalOpen: n,'] },
  [`${S183}#rw`]: { name: 'useKnowledgeMcpServers', from: CK, features: ['remoteServers: t ? e.remoteServers : ew,'] },
  [`${ADD}#hi`]: { name: 'KnowledgeMcpSourceItems', from: CK, features: ['mcpServers: t,', 'setIsUploadingMcpSync: l,', 'if (t.length === 0) return null;'] },
  [`${S36}#Mb`]: { name: 'KnowledgeGithubSyncModal', from: CK, features: ['K1($, 0, e, f(Ab.Component, { ...e }))'] },
  [`${ADD}#$r`]: { name: 'ExampleProjectTooltip', from: PV3, features: ['n.push("/projects/create");', 'id: "aod9/juMdU",'] },
  [`${S4}#QI`]: { name: 'useKnowledgeTokens', from: CK, features: ['r = xn(XI, !!e && !t && !n),'] },
  [`${S4}#JI`]: { name: 'useKnowledgeCapacity', from: CK, features: ['n = on("project_knowledge_limit", "limit", zI, qn);'] },
  [`${S4}#_L`]: { name: 'useKnowledgeFileUpload', from: CK, features: ['{ projectUuid: t, onError: n, onSuccess: r } = e,', '{ mutateAsync: c } = Vf(t),'] },
  // c52b32660 be's search-mode services: the rollout (GrowthBook claude_ai_project_bananagrams) is off without GrowthBook.
  [`${S4}#KI`]: { name: 'useKnowledgeSearchRollout', from: CK, features: ['let e = Gt("claude_ai_project_bananagrams"),', 'n = Me("project_knowledge_search").isAvailable;'] },
  [`${S4}#mL`]: { name: 'useKnowledgeSearchThreshold', from: CK, features: ['if (n) return n.project_knowledge_search_threshold;'] },
  [`${S4}#qI`]: { name: 'useKnowledgeSearchActive', from: CK, features: ['if (n !== void 0) return !!(t && n.use_project_knowledge_search);'] },
  // library-pages r4-03. c618e4d0c x (the selection toolbar) reads the claude.ai "move to project" services for its
  // Projects button, drawn only with handleMoveToProject (the conversation lists pass it; c52b32660 Te does not): the
  // projects entitlement (shared-212 zU) and the move feature (shared-8 FA) answer off, the lazy MoveToProjectModal
  // handle (c618e4d0c g) is absent and its preload props (shared-123 v$) are empty.
  [`${S212}#zU`]: { name: 'useProjectsEntitlement', from: null, features: ['Er("claude_ai_projects_limits", "max_free_projects", 0, Qr),'] },
  [`${S8}#FA`]: { name: 'useMoveToProjectAvailable', from: null, features: ['n = J1($, 0, t) ? K1($, 0, t, { enabled: t, untilSettled: !0 }) : $[1],'] },
  [`${S123}#v$`]: { name: 'useLazyModalPreloadProps', from: null, features: ['e?.preload("intent");', 't = { onPointerEnter: n, onFocus: n, onPointerDown: n }'] },
  [`${SELECT}#g`]: { name: 'moveToProjectModalHandle', from: null, features: ['g = h.handle'] },
  // library-fix2 Q8: c52b32660 Y's body, c9260427e P (`pe`): the project doc's text through the claude.ai doc query
  // (shared-212 li) into cb5bb65ab's file viewer (a 3600-binding closure of renderers and lazy chunks). Here the text
  // comes from local-projects knowledge-read (main, read-only) and the host file viewer draws it in the same slot, with
  // P's "Failed to load file." on a refusal.
  ['c9260427e-CQ_106hh.js#P']: { name: 'KnowledgeDocPreview', from: null, features: ['docUuid: r.uuid,', 'defaultMessage: "Failed to load file.",', '{ ...t, content: p, isLoading: g, error: _, onRetry: m },'] },
  // library-fix2 Q8: shared-153 rt (Y's file-type read) reads Hw (a file name's lower-case extension). files-changes-v4
  // cuts Hw without exporting it, and exporting it there would move the files-changes-v4 manifest fourteen other graphs
  // pin; the adapter answers the same two lines.
  ['shared-153-DMw2VzSq.js#Hw']: { name: 'fileExtension', from: null, features: ['let t = e.lastIndexOf(".");', 'return t < 0 ? "" : e.slice(t + 1).toLowerCase();'] },
  // shared-36 U_'s link resolution (3.6556.2 shared-52 hz): a url's claude.ai in-app route; none here.
  [`${S62}#KM`]: { name: 'knowledgeTileAppRoute', from: CK, features: ['let t = ze(e);', 'return t === null ? null : VM(t);'] },
};
// Reviewed pins: raw declaration sha256 of every adapted original.
export const ADAPTER_PINS = {
  'vendor-intl-BJgYK7RA.js#q': 'edf793bc7b87ae9a38cea39d25d752a5bcfef1d492e06a2219e120311feaaec0',
  'vendor-intl-BJgYK7RA.js#Gt': 'bde2ec1630e0a679fa4135cf75389568e77fa98fdcb08519af8104d5306ff5b5',
  'shared-62-DoCqVpIq.js#rP': '8cc2e61ff0e38fe5049f326f836c21d0376246138aa501f16e392a882f9a8129',
  'shared-25-D-aF0gt9.js#ko': 'e464cf91ab4b3e69b54bd9ab46a2b248691395fd4fb7d28be593006226268ffa',
  'c274117ff-CGNUUDgh.js#_': 'fb853975d5c0e866c23482e09c02e0785f26858553b2e761fbb8fba1847bdfba',
  'shared-212-BHMAi0oa.js#Oz': 'dc1fb761c90a74da91e5385f9e5efcb2fb58c004149fa020c033a09514f4fb4a',
  'shared-212-BHMAi0oa.js#Rz': '7b75719b08c33a5e4986a49cf63c0bbecd34c5d8349cf69ca80e79b8f224e404',
  'c89efce1a-CleBUUAy.js#Mu': '5ecd5b925fb6e7537506abd250cb08d47fa423c3a8524f99eb15af104ebdc6b4',
  'shared-212-BHMAi0oa.js#cB': 'fd80baa2541aff202e279bd05bb54ccaf4104ba772537927ce985f3b36eee4dd',
  'shared-212-BHMAi0oa.js#sB': '1a08384bed559f28b9c982602ca698e3a39f1dc5c88ef34180e423235c9ff4e3',
  'shared-212-BHMAi0oa.js#GQ': '3675fed5eb2b47afe449d26d8c2c96b8cbf5e614c2811b0a0672f421106cbf4b',
  'shared-212-BHMAi0oa.js#RW': '9c3d713161e38989622847a9bf02c86cc1c557b2f3d75f3262d919efa689f048',
  'shared-183-B2N6Zy4J.js#nN': '905aded1f3c7de1f12349f107236b696c1fce9a42f8bfa5a3ae63371ab133c88',
  'shared-183-B2N6Zy4J.js#ZM': 'cf22a8ac0e9a9f952a174e5dbe091a72f5b465f9c5ab06ef04b717cf0535baab',
  'shared-183-B2N6Zy4J.js#rw': '58aa041e37ef0943bf8f69b747c251a1b687b66334e5e7635369714d6004d358',
  'cf2f34ee4-CGe8SQnD.js#hi': 'eacd44750e6b74038a73331145bf6f87dedd827fbdef35073fcf0facfebedeca',
  'shared-36-fqRFYwOb.js#Mb': '2d801a255c7327c5c2fb0eca41ae12d161ef1bceced1c9d56395bbf581b8b7f0',
  'cf2f34ee4-CGe8SQnD.js#$r': '1094d50cb033710a7551d83fa38c502823c20d1ae70748193af1fab3a3275fe6',
  'shared-4-C_EiQb9h.js#QI': '3fef896e41bb4586e5437069d362d69b5f648c14e73fab4bfc5363277910347a',
  'shared-4-C_EiQb9h.js#JI': '20639199186a1dcc14e222f75c15dc2b8883d288010539fdb283f37a2d39e2c7',
  'shared-4-C_EiQb9h.js#_L': '66fc77da1d2c938f7824d2f9a74cb45aec2b222b66dee2c9da9191fa91f85a42',
  'shared-4-C_EiQb9h.js#KI': 'c8d34ad237c1535e9cb2c79dc556815d9fc20a28bf35d46d99bb361041372032',
  'shared-4-C_EiQb9h.js#mL': '0ba00dbe497af0242486e53c09f006cac6a1ff439af29c0739e8ac44afeda556',
  'shared-4-C_EiQb9h.js#qI': 'fd16036b8e653e505d49b777943082154e9be5cc5364212bac98a09ef4b652f0',
  'shared-62-DoCqVpIq.js#KM': '7fc4660dcb1552460be9e8eb9c01cad130751e6aaca9701b93788dd3692ad76b',
  'shared-212-BHMAi0oa.js#zU': '3e468af8d113c9b9377a72458c30e8a6b962c5f250fd2a9fb70ac3b476061a59',
  'shared-8-BqfCbkJd.js#FA': '5d1a3909b5c85a4f079435c7575ccbaf9afd1a1a13fb65e940817322196c7904',
  'shared-123-1Hc1RTKl.js#v$': '3be75e03b2215693f82f37876d28322ad5e5dfdafe7e3125dcb4cb773b6a6b39',
  'c618e4d0c-CCZCj1Yk.js#g': '8f7984c0110b80bb7228e0f69027d7e0eddb9798502138bc0a266d41f14eba19',
  'c9260427e-CQ_106hh.js#P': 'bc0bbb5a2d25ac17b3a6d703de7387c7992c12e902ba1a3b791ba3859723c0c3',
  'shared-153-DMw2VzSq.js#Hw': '56b1ba3227cd4b14458c0f09613c37fecb41095e555962162893ab136cf6364a',
  'cf2f34ee4-CGe8SQnD.js#vi': 'c396eed84df175bc4f09031d98b47f3db021f4bf47a0a824a5e63f3e9a82dc14',
};
for (const key of Object.keys(HOST_ADAPTERS)) if (!ADAPTER_PINS[key]) throw Error(`adapter ${key}: no reviewed pin`);

// D1 owners (account2/plan.json chat-knowledge `linked` + `owners.alreadyOwnedByAppGraphs`), the area that slices a
// binding listed last (working-line-v4 for the compiler helpers, as sessions-page-v4 links them).
// The plan's other owners (settings-nav, code-editor-current-v4, r3b-transcript-v4, cowork-scheduled-v4) hold nothing this
// closure reads once the host boundaries above are in place (an unused linked area stops generation, see artifacts()).
// (files-changes-v4 left in wave 7: the one binding read there, shared-frame Qo cdsRem, is cds-core's publicName
// state_sharedframe_Qo since cds-integrate/wave7, so it links cds-core.)
// library-pages r4-04: files-changes-v4 is linked again for c52b32660 Ae's shared-25 vd (ownerWindowOrGlobal, its
// owner-window.mjs, as sessions-page-v4 links it). Listed first, so every binding another linked area also holds
// (zustand's createStore) keeps coming from that area.
// ── 6.28899.6 ports (claude-6.28899.6-1to1-20261130 library lane; port-with-citation, FIDELITY POLICY 3) ───────────────
// cds-core stays 4.16336.0 (foundation-handoff.json cdsCore), so this area keeps its 4.16336.0 closure and provenance;
// each rewrite below reproduces one 6.28899.6 change inside the sliced 4.16336.0 declaration and cites the 6.28899.6
// chunk#local it comes from (runSlicer cfg.rewrites: exact once-only substrings, recorded in the manifest).
export const REWRITES_6 = {
  // library-18: 6.28899.6 shared-31-BVA5hc9B.js#wg (KnowledgeFileThumbnail). The text preview drops the textSize
  // variants for one caption style, clamped by whether a tag is shown (wg `m?"line-clamp-5":"line-clamp-6"`, m = tag;
  // here p = tag, so the memo key trades the dropped textSize for it); the title and initials sizes, the foot action
  // container and the root's data-size="xs" follow wg.
  'shared-36-fqRFYwOb.js#U_': [
    { from: 'W=J5($,9,z,I,_,j,R,N,s,c,U,M,l,o)?K5($,9,z,I,_,j,R,N,s,c,U,M,l,o,', to: 'W=J5($,9,z,I,_,j,R,N,s,c,U,p,l,o)?K5($,9,z,I,_,j,R,N,s,c,U,p,l,o,',
      why: '6.28899.6 shared-31#wg: the preview memo is keyed on the tag (m), not a text size (library-18).' },
    { from: 'd("file-thumbnail-fade-in flex-1 min-w-0 overflow-hidden text-start",M==="medium"?"text-[11px] line-clamp-[7] leading-[14.5px] text-text-200 break-words":"text-[8px] text-text-500/80 break-all line-clamp-[6]")',
      to: 'd("file-thumbnail-fade-in flex-1 min-w-0 text-start text-caption leading-tight text-secondary wrap-anywhere",p?"line-clamp-5":"line-clamp-6")',
      why: '6.28899.6 shared-31#wg: one caption-sized preview, 5 lines beside a tag, else 6 (library-18).' },
    { from: '"file-thumbnail-fade-in text-[12px] break-words"', to: '"file-thumbnail-fade-in text-footnote break-words"',
      why: '6.28899.6 shared-31#wg: the title is text-footnote (library-18).' },
    { from: '"file-thumbnail-fade-in text-[10px] break-words text-text-500"', to: '"file-thumbnail-fade-in text-[calc(0.625rem*var(--cds-rem-scale,1))] break-words text-text-500"',
      why: '6.28899.6 shared-31#wg: the subtitle scales with --cds-rem-scale (library-18).' },
    { from: '"absolute end-2.5 bottom-2 flex"', to: '"absolute end-0 bottom-0 m-pad-lg flex h-control-nested items-center"',
      why: '6.28899.6 shared-31#wg: the foot action sits in a control-height row on the pad-lg margin (library-18).' },
    { from: 'm("div",{className:"group/thumbnail","data-testid":"file-thumbnail"', to: 'm("div",{className:"group/thumbnail","data-size":"xs","data-testid":"file-thumbnail"',
      why: '6.28899.6 shared-31#wg: the thumbnail root carries data-size="xs" (library-18).' },
    // library-18 (fix2): wg's outer wrapper is `G=p("relative",(A||R)&&"file-thumbnail-at-once")`, A the showsAtOnce prop
    // and R `C(To)` (useState with shared-31's To initializer: true while the page has seen no pointerdown / keydown /
    // click and no active user activation), so thumbnails painted before any interaction skip the fade-in (loaded
    // shared-styles `.file-thumbnail-at-once .file-thumbnail-fade-in{animation:none}`). The 4.16 footAction local `g`
    // shadows the chunk's useState alias, so it is renamed; the cache grows by wg's G slot pair and its J2 return.
    { from: 'function U_(e){let $=J9(69),', to: 'function U_(e){let $=J9(74),',
      why: '6.28899.6 shared-31#wg: two more cache slots for the wrapper class G and the J2 return (library-18).' },
    { from: 'footAction:g,', to: 'footAction:__foot,',
      why: '6.28899.6 shared-31#wg reads useState (`C(To)`); the 4.16 footAction local g shadows that alias here (library-18).' },
    { from: 'subtitleLines:k,accessibleName:A}=e,', to: 'subtitleLines:k,showsAtOnce:__A,accessibleName:A}=e,[__R]=g(()=>{try{let e=navigator.userActivation,t=performance.eventCounts;return typeof t?.get=="function"?!t.get("pointerdown")&&!t.get("keydown")&&!t.get("click")&&e?.isActive!==!0:e?.hasBeenActive===!1}catch{return!1}}),__W=(__A||__R)&&"file-thumbnail-at-once",__G=J1($,69,__W)?K1($,69,__W,d("relative",__W)):$[70],',
      why: '6.28899.6 shared-31#wg: showsAtOnce (A), R = `C(To)` (shared-31 To), W = `(A||R)&&"file-thumbnail-at-once"`, G = `p("relative",W)` (library-18).' },
    { from: 'ne=J1($,63,g)?K1($,63,g,g&&', to: 'ne=J1($,63,__foot)?K1($,63,__foot,__foot&&',
      why: '6.28899.6 shared-31#wg: the foot action (renamed footAction local, library-18).' },
    { from: 'items-center",children:g})):$[64];return J3($,65,J,te,ne)?K3($,65,J,te,ne,f("div",{"data-find-omitted":"",className:"relative",children:m("div",{className:"group/thumbnail","data-size":"xs","data-testid":"file-thumbnail",children:[J,te,ne]})})):$[68]',
      to: 'items-center",children:__foot})):$[64];let __ae=J3($,65,J,te,ne)?K3($,65,J,te,ne,m("div",{className:"group/thumbnail","data-size":"xs","data-testid":"file-thumbnail",children:[J,te,ne]})):$[68];return J2($,71,__G,__ae)?K2($,71,__G,__ae,f("div",{"data-find-omitted":"",className:__G,children:__ae})):$[73]',
      why: '6.28899.6 shared-31#wg: `ae` is the group/thumbnail root and the return wraps it in `u("div",{"data-find-omitted":"",className:G,children:ae})` (library-18).' },
  ],
  // library-23: 6.28899.6 shared-*#dx (formatKnowledgeFileSize): divide by 1000 while the value rounds to >= 1000; bytes
  // spelled out ("long"), larger units "short"; the third argument is an options object (isolate defaults on).
  'shared-4-C_EiQb9h.js#Yj': [
    { from: 'function Yj(e,t,n="narrow",{isolate:r=!0}={}){let i=1e3,a=t<i?0:Math.min(Jj.length-1,Math.floor(Math.log(t)/Math.log(i))),o=e.formatNumber(t/i**a,{style:"unit",unit:Jj[a],unitDisplay:n==="short"&&a===0?"long":n,maximumFractionDigits:a===0?0:1});return r?Jo(e.locale,o):o}',
      to: 'function Yj(e,t,n={}){let r=t,i=0;for(;r>=999.95&&i<Jj.length-1;)r/=1e3,i+=1;let a=e.formatNumber(r,{style:"unit",unit:Jj[i],unitDisplay:i===0?"long":"short",maximumFractionDigits:i===0?0:1});return n==="short"||n.isolate!==!1?Jo(e.locale,a):a}',
      why: '6.28899.6 dx: "38 bytes" / "2.4 kB" instead of 4.16336.0\'s narrow "38B" / "2.4kB" (library-23).' },
  ],
  // library-19: 6.28899.6 cdeaafbfc-C3V2Bw1l.js#_a (KnowledgeCapacityBar): no border-border-300 on the track, forced-colors
  // fills, and the claude.com help URL. (_a's pending skeleton reads bt(n).pending, which the local token count never
  // reports; not ported.)
  'c52b32660-CmYsbpbF.js#be': [
    { from: '"bg-neutral-30 rounded-full p-px border-border-300 border-0.5 relative"', to: '"bg-neutral-30 rounded-full p-px border-0.5 relative"',
      why: '6.28899.6 cdeaafbfc#_a: the track has no border-border-300 (library-19).' },
    { from: '"h-1.5 w-full rounded-full transition-[transform,background-color] rtl:[--_dir:1]"', to: '"h-1.5 w-full rounded-full transition-[transform,background-color] rtl:[--_dir:1] forced-colors:bg-[color:Highlight]"',
      why: '6.28899.6 cdeaafbfc#_a: forced-colors fill (library-19).' },
    { from: '"absolute top-1/2 w-1.5 h-1.5 bg-fill-primary rounded-full mix-blend-normal"', to: '"absolute top-1/2 w-1.5 h-1.5 bg-fill-primary forced-colors:bg-[color:HighlightText] rounded-full mix-blend-normal"',
      why: '6.28899.6 cdeaafbfc#_a: forced-colors threshold dot (library-19).' },
    { from: '"https://support.anthropic.com/en/articles/9517075-what-are-projects"', to: '"https://support.claude.com/articles/9517075-what-are-projects"',
      why: '6.28899.6 cdeaafbfc#_a: help article URL (library-19).' },
    { from: '"w-1.5 h-1.5 bg-fill-primary rounded-full"', to: '"w-1.5 h-1.5 bg-fill-primary forced-colors:bg-[color:CanvasText] rounded-full"',
      why: '6.28899.6 cdeaafbfc#_a: forced-colors search-mode dot (library-19).' },
  ],
  // library-20: 6.28899.6 c618e4d0c-x7Hpi5w3.js#p + #f (KnowledgeSelectionToolbar / its select-all checkbox): the checkbox
  // is always shown (no opacity-0 hover wrapper, no group/menu root) and the tooltip is empty while there is nothing to
  // select. (#p's `actions` slot replaces handleMoveToProject, which this host never passes.)
  'c618e4d0c-CCZCj1Yk.js#x': [
    { from: 'K2($,0,s,c,s<c?t(f,{defaultMessage:"Select all",id:"94Fg25VD0N"}):t(f,{defaultMessage:"Deselect all",id:"Spd88Hdc8Z"}))',
      to: 'K2($,0,s,c,c>0&&(s<c?t(f,{defaultMessage:"Select all",id:"94Fg25VD0N"}):t(f,{defaultMessage:"Deselect all",id:"Spd88Hdc8Z"})))',
      why: '6.28899.6 c618e4d0c#f: no tooltip text while the list is empty (library-20).' },
    { from: 'k=s>0?"opacity-100 transition-opacity":"opacity-0 group-hover/menu:opacity-100 group-focus-within/menu:opacity-100 transition-opacity",', to: 'k=void 0,',
      why: '6.28899.6 c618e4d0c#f has no hover-reveal class for the checkbox (library-20; also frees the restated group/menu rules).' },
    { from: 'K2($,12,k,P,t("div",{className:k,children:P}))', to: 'K2($,12,k,P,P)',
      why: '6.28899.6 c618e4d0c#f: the checkbox is not wrapped in the hover-only opacity div (library-20).' },
    { from: 'n("div",{className:"group/menu flex items-center rounded-lg w-full gap-2.5",', to: 'n("div",{className:"flex items-center rounded-lg w-full gap-2.5",',
      why: '6.28899.6 c618e4d0c#p: the root drops group/menu (library-20).' },
  ],
  // library-45: 6.28899.6 c52b32660-CdTHYhl8.js#zt (useKnowledgeRemovalFocus, 4.16336.0 #Ae): with no card left to land on
  // the hand-off goes to Add files, or, when that button is :disabled, to its closest [data-cds-disabled-reason-wrapper];
  // only a :focus-visible landing scrolls the card (else the target) into view (block "nearest").
  'c52b32660-CmYsbpbF.js#Ae': [
    { from: '(a===null||a===o||[r.current,...s].some(e=>e?.contains(a)))&&((c.current?.isConnected?c.current:Oe(n.current).find(e=>!s.includes(e)))?.querySelector(De)??i?.current)?.focus()',
      to: 'if(a===null||a===o||[r.current,...s].some(e=>e?.contains(a))){let e=c.current?.isConnected?c.current:Oe(n.current).find(e=>!s.includes(e)),t=i?.current,r=e?.querySelector(De)??(t?.matches(":disabled")?t.closest("[data-cds-disabled-reason-wrapper]"):t);r?.focus({preventScroll:!0}),r?.matches(":focus-visible")&&(e??r).scrollIntoView({block:"nearest"})}',
      why: '6.28899.6 c52b32660#zt: disabled Add files hands focus to its disabled-reason wrapper; scroll only on a focus-visible landing (library-45).' },
  ],
  // library-22 / library-21 / library-13b: 6.28899.6 cdeaafbfc-C3V2Bw1l.js#Ra (KnowledgeAddMenu, 4.16336.0 oi). Saving text
  // content keeps the dialog open while it runs (isSaving; 4.16336.0 closed it first), closes it once saved, announces
  // "File added to project" (Fe = shared-206 _x, "project-upload": the polite live region, not a toast), and on failure
  // shows "Error saving text content" in the dialog (saveError) while it is still mounted with the same content, else as
  // an error toast (I = addError; Je, the log-only call, is a console line here). Closing clears saveError (#ue); the
  // dialog's finalFocus is the Add files trigger's disabled-reason wrapper while knowledge is over its limit (#de).
  'cf2f34ee4-CGe8SQnD.js#oi': [
    { from: '{addError:D}=ve()', to: '{addError:D,announce:__announce}=ve()',
      why: '6.28899.6 cdeaafbfc#Ra reads the announcer (Fe, shared-206 _x) beside addError (library-22 / library-13b).' },
    { from: '[T,E]=s(!1),', to: '[T,E]=s(!1),[__saving,__setSaving]=s(!1),[__saveError,__setSaveError]=s(null),',
      why: '6.28899.6 cdeaafbfc#Ra: `[T,E]=_(!1)` (isSaving) and `[D,O]=_(null)` (saveError) (library-21).' },
    { from: 'async e=>{let{title:t,content:n}=e;w(!1),a(!0);let r=z(t);try{await O({file_name:t,content:n}),S.setState(_i)}catch(e){let t=e;D(b.formatMessage({defaultMessage:"Error saving text content",id:"qi2JMfCKsu"}),{error:t,messageForLogging:"Error saving text content"})}r(),a(!1)}',
      to: 'async e=>{let{title:t,content:n}=e;__setSaveError(null),__setSaving(!0),a(!0);let r=z(t);try{await O({file_name:t,content:n}),S.setState(_i),w(!1),__announce(b.formatMessage({defaultMessage:"File added to project",id:"aXguBORPUO"}),"project-upload")}catch(e){let t=e,__msg=b.formatMessage({defaultMessage:"Error saving text content",id:"qi2JMfCKsu"});x.current!==null&&S.getState().content===n?(console.warn("Error saving text content"),__setSaveError(__msg)):D(__msg,{error:t,messageForLogging:"Error saving text content"})}r(),__setSaving(!1),a(!1)}',
      why: '6.28899.6 cdeaafbfc#Ra ie: save with the dialog open, close on success, announce, inline saveError on failure (library-21 / library-22).' },
    { from: 'ne=J0($,39)?K0($,39,()=>w(!1)):$[39]', to: 'ne=J0($,39)?K0($,39,()=>{w(!1),__setSaveError(null)}):$[39]',
      why: '6.28899.6 cdeaafbfc#Ra ue: closing clears saveError (library-21).' },
    { from: 're=J3($,40,W,C,S)?K3($,40,W,C,S,i(vi,{isOpen:C,onClose:ne,draft:S,onSave:W})):$[43]',
      to: 're=i(vi,{isOpen:C,isSaving:__saving,saveError:__saveError,onClose:ne,draft:S,onSave:W,finalFocus:I?()=>y?.current?.closest("[data-cds-disabled-reason-wrapper]"):void 0})',
      why: '6.28899.6 cdeaafbfc#Ra: Za gets isSaving, saveError and finalFocus (de: the over-limit trigger\'s disabled-reason wrapper; Ra\'s buttonRef F is the trigger the caller\'s triggerRef y names here) (library-21).' },
  ],
};
const LINKED_AREAS = ['files-changes-v4', 'chat-markdown-v4', 'code-routines-v4', 'sessions-page-v4', 'routines-shared-v4', 'working-line-v4'];
const target = file => `${/^(shared-\d+|shared-frame|vendor-[a-z0-9]+|c[0-9a-f]+|preload-helper|rolldown-runtime)-/.exec(file)[1]}.mjs`;
// The originals the roots read, one module per chunk (listing a chunk the closure never enters, or entering one not
// listed, stops generation).
export const CHUNKS = [
  // library-21: shared-18 (nG, vi's focus-on-open) is no longer entered: vi is a host boundary.
  'shared-1-D1bGaTaN.js', 'shared-33-DtdykY0y.js', S62, 'shared-123-1Hc1RTKl.js', S212,
  'c2b3583e6-DpQHiUus.js', 'c25d7186f-CHE_J2eY.js', 'c16bfbf9c-CBM88VeA.js', 'cfd4cc7c0-CdtTXAlA.js', 'c6bd2cd90-XoCcpz_l.js',
  'c90ba2a6f-r3CBfrDN.js',
  'shared-153-DMw2VzSq.js',
];
const modules = () => [
  ...Object.entries(ROOTS).map(([file, roots]) => ({
    source: file, target: target(file), internal: Object.values(roots).some(r => r.export === null),
    exports: Object.fromEntries(Object.entries(roots).map(([local, r]) => [local, r.name])),
    features: Object.fromEntries(Object.entries(roots).map(([local, r]) => [local, r.features])),
  })),
  ...CHUNKS.filter(source => !ROOTS[source]).map(source => ({ source, target: target(source) })),
];

const declarations = src => [...new Set([...src.top.values()].filter(entry => entry.kind !== 'import'))];
const rawText = (src, entry) => src.code.slice(entry.node.start, entry.node.end);
async function carries(src, entry, features) {
  try { assertFeatures('', await featureText(src, entry), features); return true; } catch { return false; }
}

// AST location of every root (unique declaration carrying its features, under the reviewed local, export alias as
// reviewed, raw declaration sha256 as pinned).
export async function locateRoots(cache = new Map(), { report = false } = {}) {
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
      const declarationSha256 = sha(rawText(src, hits[0]));
      const pin = ROOT_PINS[`${file}#${local}`];
      if (!report) {
        if (alias !== spec.export) throw Error(`${file}#${local}: export alias ${alias}, reviewed ${spec.export}`);
        if (!pin) throw Error(`${file}#${local}: no reviewed pin`);
        if (pin !== declarationSha256) throw Error(`${file}#${local}: declaration ${declarationSha256} differs from the reviewed pin ${pin}`);
      }
      found.push({ file, local, name: spec.name, export: alias, declarationSha256 });
    }
  }
  return found;
}

// Every adapted original: a declaration of its chunk carrying its features, its raw sha256 as pinned.
export async function pinAdapters(cache = new Map(), { report = false } = {}) {
  const out = [];
  for (const [key, spec] of Object.entries(HOST_ADAPTERS)) {
    const [file, local] = key.split('#');
    const src = await readSource(file, cache, official.ionSource);
    const entry = src.top.get(local);
    if (!entry || entry.kind === 'import') throw Error(`adapter ${key} is not a declaration`);
    assertFeatures(`adapter ${key}`, await featureText(src, entry), spec.features);
    const declarationSha256 = sha(rawText(src, entry));
    const pin = ADAPTER_PINS[key];
    if (!report) {
      if (!pin) throw Error(`adapter ${key}: no reviewed pin`);
      if (pin !== declarationSha256) throw Error(`adapter ${key}: declaration ${declarationSha256} differs from the reviewed pin ${pin}`);
    }
    out.push({ original: key, name: spec.name, hostAdapter: spec.from ?? ADAPTER_FILE, declarationSha256 });
  }
  return out;
}

// The host adapter module exports exactly the adapted names: re-exported from the host adapter that documents it, or
// (from: null) declared by the module itself.
async function assertAdapterModule() {
  const text = await fs.readFile(path.join(root, ADAPTER_FILE), 'utf8');
  const reexported = new Map(), own = new Set();
  for (const m of text.matchAll(/export \{([^}]*)\} from "\.\/([\w.-]+)";/g))
    for (const part of m[1].split(',').map(s => s.trim()).filter(Boolean)) reexported.set(part.split(/\s+as\s+/).pop(), `src/${m[2]}`);
  for (const m of text.matchAll(/^export (?:const|function|async function|class) ([\w$]+)/gm)) own.add(m[1]);
  const wanted = new Map(Object.values(HOST_ADAPTERS).map(a => [a.name, a.from]));
  for (const [name, from] of wanted) {
    if (from === null ? !own.has(name) : reexported.get(name) !== from) throw Error(`${ADAPTER_FILE}: ${name} is not ${from === null ? 'declared' : `re-exported from ${from}`}`);
  }
  for (const name of [...reexported.keys(), ...own]) if (!wanted.has(name)) throw Error(`${ADAPTER_FILE}: ${name} is not an adapter of this graph`);
  for (const [name, from] of wanted) {
    if (from === null) continue;
    const host = await fs.readFile(path.join(root, from), 'utf8');
    if (!new RegExp(`export (?:const|function|async function|class) ${name.replace('$', '\\$')}\\b|export \\{[^}]*\\b${name}\\b[^}]*\\}`).test(host)) throw Error(`${from} does not export ${name}`);
  }
}

async function cdsCorePin() {
  const now = sha(await fs.readFile(path.join(generatedRoot, 'cds-core/manifest.json')));
  if (now !== CDS_CORE_MANIFEST_SHA256)
    throw Error(`cds-core manifest is ${now}, not the reviewed ${CDS_CORE_MANIFEST_SHA256}: re-run, review the chat-knowledge-v4 closure and update CDS_CORE_MANIFEST_SHA256`);
  return now;
}

export function chatKnowledgeV4Config() {
  return {
    name: 'chat knowledge (4.16336.0)', generator: 'extract-chat-knowledge-v4.mjs', output: path.join(root, CHAT_KNOWLEDGE_V4_OUTPUT),
    adapterModule: '../../source-chat-knowledge-v4-adapters.jsx', adapterFile: ADAPTER_FILE, adapters: {},
    localAdapters: Object.fromEntries(Object.entries(HOST_ADAPTERS).map(([key, a]) => [key, { name: a.name, features: a.features }])),
    modules: modules(), rawCallSites: [], linkedCopies: {}, sharedGraph: 'cds-core', generatedRoot, sourceContract: official, linkedAreas: LINKED_AREAS,
    referenceVersion: official.referenceVersion, referenceSnapshot: official.referenceSnapshot, source: official.ionSource,
    vendor: { [official.vendorFrame]: official.reactAliases }, rewrites: REWRITES_6,
  };
}
// The probe (account2/chat-knowledge/prestage/tools/probe.mjs) explores the same configuration.
export const probeConfig = chatKnowledgeV4Config;

export async function extractChatKnowledgeV4({ check = false, dryRun = false } = {}) {
  const cdsCore = await cdsCorePin();
  const cache = new Map();
  const roots = await locateRoots(cache);
  const adapters = await pinAdapters(cache);
  await assertAdapterModule();
  const linked = {};
  for (const l of LINKED_AREAS) { const area = typeof l === 'string' ? l : l.area; linked[area] = sha(await fs.readFile(path.join(generatedRoot, area, 'manifest.json'))); }
  const liveRewrites = await portsLive([
    // chat-cowork-live-482626-20261219 (library lane): text-muted-as-secondary -> text-secondary, capacity tooltip side=bottom,
    // Add files busyLabel="Working…", MemoryPreviewContent bg-surface-popover + drop bg-bg-200/20 + focus-visible:outline-hidden.
    { item: 'lib-know-01a', official: 'shared-946-DzGm8up2.js#hx', binding: `${CAPACITY}#be`,
      from: 'H=x<100&&"text-muted-as-secondary"', to: 'H=x<100&&"text-secondary"',
      evidence: ['"flex gap-2 items-center text-xs text-secondary mt-2"'], why: 'capacity percentage uses text-secondary' },
    { item: 'lib-know-01b', official: 'shared-946-DzGm8up2.js#hx', binding: `${CAPACITY}#be`,
      from: 'className:"text-muted-as-secondary text-xs flex gap-1"', to: 'className:"text-secondary text-xs flex gap-1"',
      evidence: ['"flex gap-2 items-center text-xs text-secondary mt-2"'], why: 'search mode line uses text-secondary' },
    { item: 'lib-know-01c', official: 'shared-946-DzGm8up2.js#hx', binding: `${CAPACITY}#be`,
      from: 'className:"text-muted-as-secondary text-xs",children:t(O,{defaultMessage:"Remove an existing file',
      to: 'className:"text-secondary text-xs",children:t(O,{defaultMessage:"Remove an existing file',
      evidence: ['"text-secondary text-xs"'], why: 'full capacity hint uses text-secondary' },
    { item: 'lib-know-01d', official: 'shared-946-DzGm8up2.js#hx', binding: `${CAPACITY}#be`,
      from: 'side:ue("inline-start",f),content:o??t(O,{defaultMessage:"Project knowledge is currently limited',
      to: 'side:"bottom",content:o??t(O,{defaultMessage:"Project knowledge is currently limited',
      evidence: ['side:"bottom",content:aR(z,"Project knowledge is currently limited'], why: 'capacity info tooltip side is bottom' },
    { item: 'lib-know-02', official: 'c7b8b4635-Bbx3soUD.js#V', binding: `${SELECT}#x`,
      from: '"text-body-regular font-sans text-muted-as-secondary ms-3"',
      to: '"text-body-regular font-sans text-secondary ms-3"',
      evidence: ['"text-body-regular font-sans text-secondary"'], why: 'selection toolbar count uses text-secondary' },
    { item: 'lib-know-03a', official: 'cffc9ea71-BA7Qfli9.js#R', binding: `${MEMORY}#w`,
      from: '"border-border-300 border-0.5 rounded-xl flex flex-col relative bg-surface-3 overflow-hidden"',
      to: '"border rounded-xl relative bg-surface-popover overflow-hidden"',
      evidence: ['"border rounded-xl relative bg-surface-popover overflow-hidden"'], why: 'MemoryPreviewContent card uses border + bg-surface-popover' },
    { item: 'lib-know-03b', official: 'cffc9ea71-BA7Qfli9.js#R', binding: `${MEMORY}#w`,
      from: '"h-full px-5 py-4 pb-24 font-claude-response text-sm overflow-y-auto rounded-t-lg bg-bg-200/20"',
      to: '"h-full px-5 py-4 pb-24 font-claude-response text-sm overflow-y-auto rounded-t-lg"',
      evidence: ['"h-full px-5 py-4 pb-24 font-claude-response text-sm overflow-y-auto rounded-t-lg"'], why: 'MemoryPreviewContent drops bg-bg-200/20' },
    { item: 'lib-know-03c', official: 'cffc9ea71-BA7Qfli9.js#I', binding: `${MEMORY}#T`,
      from: '"cds-text-entry-floored text-muted-as-secondary leading-5 flex items-center ps-6 text-nowrap"',
      to: '"cds-text-entry-floored text-secondary leading-5 flex items-center ps-6 text-nowrap"',
      evidence: ['leading-5 text-secondary text-nowrap'], why: 'memory edit placeholder uses text-secondary' },
    { item: 'lib-know-03d', official: 'cffc9ea71-BA7Qfli9.js#z', binding: `${MEMORY}#T`,
      from: '"w-full bg-transparent text-primary hide-focus-ring h-full ps-6 pe-[3.5rem]"',
      to: '"w-full bg-transparent text-primary focus-visible:outline-hidden h-full ps-6 pe-[3.5rem]"',
      evidence: ['"w-full bg-transparent text-primary focus-visible:outline-hidden h-full"'], why: 'memory edit input uses focus-visible:outline-hidden' },
    { item: 'lib-know-03e', official: 'cffc9ea71-BA7Qfli9.js#V', binding: `${MEMORY}#D`,
      from: '"flex flex-row items-center text-muted-as-secondary text-body-regular px-3 h-10 border-0.5 rounded-xl"',
      to: '"flex flex-row items-center text-secondary text-body-regular px-3 h-10 border-0.5 rounded-xl"',
      evidence: ['"text-body text-secondary"'], why: 'memory edits cleared row uses text-secondary' },
    { item: 'lib-know-03f', official: 'cffc9ea71-BA7Qfli9.js#R', binding: `${MEMORY}#w`,
      from: '"text-primary opacity-50 text-caption-regular font-sans flex flex-col items-center gap-2"',
      to: '"text-secondary text-caption-regular font-sans flex flex-col items-center gap-2"',
      evidence: ['text-secondary text-caption-regular font-sans'], why: 'memory loading label uses text-secondary instead of text-primary opacity-50' },
    { item: 'lib-know-04a', official: 'cfe1b8ada-CTxbi8M9.js#Qn', binding: `${ADD}#di`,
      from: 'icon:C?"Add":void 0,busy:m,disabled:B,"data-testid":"project-doc-uploader-dropdown-trigger"',
      to: 'icon:C?"Add":void 0,busy:m,busyLabel:R.formatMessage({defaultMessage:"Working\\u2026",id:"hsvAwBKpgC"}),disabled:B,"data-testid":"project-doc-uploader-dropdown-trigger"',
      evidence: ['E(e,"Working\\u2026","hsvAwBKpgC")', 'busy:n,busyLabel:'], why: 'Add files labeled trigger receives busyLabel ("Working…")' },
    { item: 'lib-know-04b', official: 'cfe1b8ada-CTxbi8M9.js#Qn', binding: `${ADD}#di`,
      from: 'icon:i(L,{name:"Add",size:"sm"}),busy:m,disabled:B,"data-testid":"project-doc-uploader-dropdown-trigger"',
      to: 'icon:i(L,{name:"Add",size:"sm"}),busy:m,busyLabel:R.formatMessage({defaultMessage:"Working\\u2026",id:"hsvAwBKpgC"}),disabled:B,"data-testid":"project-doc-uploader-dropdown-trigger"',
      evidence: ['E(e,"Working\\u2026","hsvAwBKpgC")', 'busy:n,busyLabel:'], why: 'Add files icon-only trigger receives busyLabel ("Working…")' },
  ]);
  const cfg = {
    ...chatKnowledgeV4Config(),
    rewrites: mergeRewrites(REWRITES_6, liveRewrites),
    async artifacts(m) {
      // Every adapter is used (an unused entry would hide a binding that moved).
      const used = new Set(m.modules.flatMap(mod => mod.imports.filter(i => i.kind === 'adapter').map(i => `${i.via.includes('#') ? i.via.split('#')[0] : i.via.split(':')[0]}#${i.original}`)));
      const unused = Object.keys(HOST_ADAPTERS).filter(k => !used.has(k));
      if (unused.length) throw Error(`unused adapters: ${unused.join(', ')}`);
      // Every linked area is used (an unused one would pin a manifest this graph does not read).
      const reads = new Set(m.modules.flatMap(mod => mod.imports.filter(i => i.kind === 'linked').map(i => i.from.split('/')[1])));
      const idle = LINKED_AREAS.filter(a => !reads.has(a));
      if (idle.length) throw Error(`unused linked areas: ${idle.join(', ')}`);
      return {
        'index.mjs': `// Semantic names for the chat-knowledge roots (${official.referenceVersion}); generated by extract-chat-knowledge-v4.mjs.\n`
          + Object.entries(ROOTS).map(([file, rs]) => `export { ${Object.values(rs).map(r => r.name).join(', ')} } from "./${target(file)}";`).join('\n') + '\n',
        'provenance.json': JSON.stringify({
          referenceVersion: official.referenceVersion, referenceSnapshot: official.referenceSnapshot, generator: 'scripts/extract-chat-knowledge-v4.mjs',
          previous: { generator: 'scripts/extract-chat-knowledge.mjs', output: 'src/generated/chat-knowledge', referenceVersion: official.previousVersion },
          sharedGraph: { area: 'cds-core', manifestSha256: cdsCore }, linkedAreas: linked, roots, adapters, notPorted: NOT_PORTED,
        }, null, 2) + '\n',
      };
    },
  };
  return runSlicer(cfg, { check, dryRun });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--locate')) {
    for (const f of await locateRoots(new Map(), { report: true })) console.log('root', `${f.file}#${f.local}`, f.export, f.declarationSha256);
    for (const a of await pinAdapters(new Map(), { report: true })) console.log('adapter', a.original, a.declarationSha256);
  } else await extractChatKnowledgeV4({ check: process.argv.includes('--check'), dryRun: process.argv.includes('--dry-run') });
}
