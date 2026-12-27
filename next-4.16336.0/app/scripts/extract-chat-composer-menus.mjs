// w13-chatui-composer-tools (research/w13-chatui.md §1.6 K2/K3/K5, research/w13-chatfn.md §1.5 C1/C2/C8; plan-w13
// 「#### w13-chatui-composer-tools」): extract the originals the Chat card's + button and + menu are built on, now from
// 4.16336.0 (regions-chat). Root keys keep their 3.6556.2 names; each root is located in 4.16336.0 by its features alone
// and the manifest records the real local: kF→TP, iN→Wj, oN→Kj, sN→qj, cN→Jj, Yj (new), lN→Xj (export Ia) in
// shared-8-BqfCbkJd.js; na→Ia, ra→La, ia→Ra, Js→Vc, Ws→Rc, Fs→kc, ks→wc, Es→xc, Ms→Ec in c752b32f8-NSBu06gO.js;
// Tz→Cq (export n), yz→_q (export s) in shared-33-DtdykY0y.js (3.6556.2: shared-5); the trigger testid shared-1 S_ is
// shared-1-D1bGaTaN.js _p; Ms's maxVisibleItems comes from shared-212-BHMAi0oa.js _W (3.6556.2: shared-182 es).
// 4.16336.0 changes: the slot groups gain artifactFile / artifactDrive, sN / cN gain artifactDrive, lN takes a sixth
// argument (Js passes `ge(nn())`, nn = shared-8 kN: the offered-files context && its gate) that also drops Yj
// (designSystem), and the project slot loses its onOpenChange analytics. The notes below keep the 3.6556.2 names.
// Nothing here executes desktop runtime code; chunks are read, prettier-formatted and parsed (Babel scope analysis) only.
//
//   shared-8 kF              the + trigger: CdsButton `"data-chorus-callout": "attach"`, iconOnly, icon "Add", ghost,
//                            aria-label "Add files, connectors, and more" (OnsnuZtVJO), tooltip off, class "ms-0.5", in a
//                            CdsTooltip (side "bottom", shortcut "/", no content while the menu is open). Its testid is
//                            shared-1 S_ ("chat-input-attach", imported as Qd) — resolved through the import, not guessed.
//   shared-8 iN/oN/sN/cN/lN  the + menu's slot groups [base, tools, modes] and the filter that drops slots for agent mode /
//                            session hosts / per-chat-tools-unavailable (exported as Wi; c752b32f8 Js calls it as `dr`).
//                            Sliced verbatim (closed over themselves).
//   c752b32f8 na/ra/ia       the + menu testid table (add-menu-upload-file … add-menu-web-search) and its applier,
//                            sliced verbatim.
//   c752b32f8 Js             the assembly `[...base, separator-tools, ...tools, separator-modes, ...modes]` (separator
//                            labels picked; the slot object's keys are checked against iN, and `dr`/`ra` against lN/ra).
//   c752b32f8 Ws / Fs / ks   the uploadFile / screenshot / project slot descriptors (type, icon, copy) — picked literals.
//   c752b32f8 Es / Ms        (w13-chatfn-tools review 补做) the project slot's popup ks renders through As → Ms: Es's search
//                            labels and empty / failure rows, its chat project row ({type:"checkbox", icon:"Projects",
//                            closeOnClick}) and Ms's maxVisibleItems (shared-182 es, resolved through the import) —
//                            picked literals; the host (src/source-chat-project-popup.jsx) feeds them the local projects.
//   shared-5 Tz / yz         the webSearch / research slot descriptors (checkbox, Globe / Lock / Research icons, copy and
//                            research's disabled reasons) — picked literals.
// K3 / K5 (the separate tools menu and the style picker the plan names) are not extracted: 3.6556.2 has neither in the
// Chat composer (c9b54eb90 pe is the org/project tools hook, Extended thinking is a model-selector thinking mode, and the
// style ids are voice mode's / Code's output style); tests/w13-chat-composer-tools.test.mjs locks that evidence.
// Roots are found by stable features only (R2/E5): message ids, data-* values, class strings, literal tables.
//
// D0: own generator, own output folder (src/generated/chat-composer-menus), own scripts/verify-gen-chat-composer-menus.mjs.
// The host (src/source-chat-tools-menu.jsx) renders the trigger with the view-tabs CdsButton / CdsTooltip (E41: concrete
// shared-frame file, the card is in the composer graph) and the menu rows with the host SourceMenu; nothing generated
// here imports anything.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { parsers } from '../../tools/node_modules/prettier/plugins/babel.mjs';
import { format } from '../../tools/node_modules/prettier/index.mjs';
import babel from '../../tools/node_modules/playwright/lib/transform/babelBundle.js';
import { referenceVersion, referenceSnapshot, ionSource as source, looseFeature } from './official-4.16336.0.mjs';
import { ports6, portVersion } from './official-6-ports.mjs';
import { portsLive, portVersion as livePortVersion } from './official-live-ports.mjs';

const root = path.resolve(import.meta.dirname, '..');
const output = path.join(root, 'src/generated/chat-composer-menus');
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const SHARED1 = 'shared-1-D1bGaTaN.js';
const SHARED5 = 'shared-33-DtdykY0y.js';
const SHARED8 = 'shared-8-BqfCbkJd.js';
const SHARED212 = 'shared-212-BHMAi0oa.js';
const ADD = 'c752b32f8-NSBu06gO.js';
const I = '[\\w$]+';
const STR = '"((?:[^"\\\\]|\\\\.)*)"';
// A react-intl descriptor, single- or multi-line as prettier printed it; emitted in canonical one-line form.
const descriptor = id => new RegExp(`\\{\\s*defaultMessage: ${STR},\\s*id: "(${id.replace(/[+/]/g, '\\$&')})",?\\s*\\}`);

// Top-level declarations located by features (all must match exactly one declaration of the chunk).
const roots = {
  kF: { source: SHARED8, features: ['"data-chorus-callout": "attach"', 'id: "OnsnuZtVJO"', 'tooltip: !1'] },
  // 4.16336.0 adds the artifactFile / artifactDrive slots (c752b32f8 Js fills them only when shared-8 kN — the offered
  // context and its gate — is on), the artifactDrive members of sN / cN, and Yj (dropped when that flag is on).
  iN: { source: SHARED8, features: ['["uploadFile", "artifactFile", "artifactDrive", "addPeople", "googleDrive", "addFolder", "teach", "screenshot", "shareScreen", "project", "github",',
    '["skills", "connectors", "designSystem", "plugins", "devices"]', '["haystack", "research", "webSearch", "memory", "permissionMode"]'] },
  oN: { source: SHARED8, features: ['new Set(["project", "github", ...', '.filter((e) => e !== "memory" && e !== "permissionMode")'] },
  sN: { source: SHARED8, features: ['new Set(["designSystem", "googleDrive", "artifactDrive"])'] },
  cN: { source: SHARED8, features: ['"googleDrive", "artifactDrive", "teach", "haystack", "memory"]'] },
  // No 3.6556.2 counterpart: the key is the 4.16336.0 local.
  Yj: { source: SHARED8, features: ['= new Set(["designSystem"])'] },
  lN: { source: SHARED8, exportAlias: 'Ia', features: ['return r && !o(t) ? [n(t, r)] : [];', 'return [s(iN[0]), s(iN[1]), s(iN[2])];',
    '(e, t, n = (e, t) => t, r = !1, i = !1, a = !1)', '(a && Yj.has(e)) || (t && oN.has(e)) || (r && sN.has(e)) || (i && cN.has(e))'] },
  na: { source: ADD, features: ['uploadFile: "add-menu-upload-file"', 'screenshot: "add-menu-screenshot"', 'webSearch: "add-menu-web-search"'] },
  ra: { source: ADD, features: ['for (let e of Object.keys(na))', 'n && r && (t[e] = ia(n, r));'] },
  ia: { source: ADD, features: ['case "toggle":', 'case "submenu":', 'return { ...e, testId: t };'] },
  Js: { source: ADD, features: ['"separator-tools"', '"separator-modes"', '"composer.plus_menu.upload_file"', '"composer.plus_menu.web_search"'] },
  Ws: { source: ADD, features: ['id: "vVSGqeakjA"', 'icon: "Attachment"', 'focusesNothing: !0'] },
  // composer U-ALL-FIX-1126 (new#1): shared-8 wM (export Ta), the addFolder slot Js reads (`O = cn()`, an agent / Cowork
  // route): "Add folder" (lhYeghbH/7) as a FolderPlus button row; disabled with a reason, or hidden (null) without a route.
  wM: { source: SHARED8, exportAlias: 'Ta', features: ['id: "lhYeghbH/7"', 'icon: "FolderPlus"', 'disabled: !0,', 'tooltip: ', 'addPendingFolder: s,'] },
  Fs: { source: ADD, features: ['id: "fVVgugcqfW"', 'id: "uGOETn5bfV"', '"screenshot.png"'] },
  ks: { source: ADD, features: ['id: "VTbz0vOf5i"', 'icon: "Projects"'] },
  Es: { source: ADD, features: ['id: "x1GW6kgtFG"', 'id: "C1IFDydllb"', 'id: "gkvdf7tU5r"', 'id: "ld45uLSco8"'] },
  Ms: { source: ADD, features: ['{ popup: t } = e,', 'leadingRows: i, rows: a, maxVisibleItems:'] },
  Tz: { source: SHARED5, exportAlias: 'n', features: ['id: "0/w13aoHrd"', 'icon: "Globe"', 'icon: "Lock"'] },
  yz: { source: SHARED5, exportAlias: 's', features: ['id: "C5I8J3lxs3"', 'icon: "Research"', 'id: "CzjOV5rgPZ"', 'id: "WyiVeak7w5"'] },
  // r2 chat-home-r2-01 (4.16336.0 keys = locals): the + menu's own CDS Dropdown. shared-8 wP renders `Q.Root {open,
  // onOpenChange, sheetTitle: "Add"}` around `Q.Trigger render: TP` and `Q.Popup {align, side, sideOffset,
  // collisionPadding, className, ...bP}`; bP = Dt(vP.handle.id) is shared-0 _b's `{ "data-perf-overlay": id }` with vP's
  // entry id. c752b32f8 ga / _a / ba / Sa / Aa / Da / ka / ja draw the rows on the CDS Dropdown parts (ha: the submenu
  // popups' perf attribute) — their classes, tooltip sides / offsets and popup frame are picked literals below.
  wP: { source: SHARED8, features: ['sheetTitle: ', 'id: "alWu/MbgXB"', 'collisionPadding: 10', '"max-h-[min(var(--available-height),24rem)]"'] },
  vP: { source: SHARED8, features: ['id: "composer_add_menu"', 'tier: "T1"', 'pick: (e) => e.MenuItems'] },
  bP: { source: SHARED8, features: ['(vP.handle.id)'] },
  ha: { source: ADD, features: ['("composer_add_menu")'] },
  ga: { source: ADD, features: ['e.type === "section-header"', '"flex h-control items-center gap-xs px-2.5"', 'hoverable: !0'] },
  _a: { source: ADD, features: ['case "connector-tool":', 'focusesNothing: y,', 'case "toggle-submenu":'] },
  ba: { source: ADD, features: ['"renderPopup" in i', 'hintDir: "auto"', 'openOnHover: l,'] },
  Sa: { source: ADD, features: ['collisionPadding: 10', 'SearchablePopup', 'footerItems: p'] },
  Aa: { source: ADD, features: ['{ label: t, subtitle: i } = e', '"flex min-w-0 flex-col"'] },
  Da: { source: ADD, features: ['"block truncate"', 'scrollWidth > '] },
  ka: { source: ADD, features: ['"truncate text-footnote text-muted-as-secondary"', '{ text: t } = e'] },
  ja: { source: ADD, features: ['labelDir: "auto"', 'sourcePluginTitle: p', 'onMouseLeave: C'] },
  // chat-cowork-1to1 r3 (chat-home-r3-01): ma, the inert switch _a's "toggle" row trails with.
  ma: { source: ADD, features: ['{ checked: t, disabled: r } = e', '"pointer-events-none inline-flex items-center"', 'inert: !0'] },
};
// Sliced verbatim, in this order (dependencies first); each may only read the others in its chunk's group.
const sliced = { [SHARED8]: ['iN', 'oN', 'sN', 'cN', 'Yj', 'lN'], [ADD]: ['na', 'ia', 'ra'] };

// Literal picks: [name, root, pattern, group names, count]; each pattern must match `count` times (identically).
const picks = [
  ['messages.addFilesConnectorsAndMore', 'kF', descriptor('OnsnuZtVJO'), ['message']],
  ['trigger.button', 'kF', new RegExp(`${I}\\(${I}, \\{\\s*"data-testid": (${I}),\\s*\\.\\.\\.${I},\\s*"data-chorus-callout": ${STR},\\s*iconOnly: !0,\\s*icon: ${I},\\s*variant: ${STR},\\s*"aria-label": ${I},\\s*tooltip: !1,\\s*disabled: ${I},\\s*"aria-busy": ${I},\\s*className: ${I},\\s*\\}\\)`), ['testIdBinding', 'callout', 'variant']],
  ['trigger.icon', 'kF', new RegExp(`${I} = ${I} === void 0 \\? ${STR} : ${I},`), ['value']],
  ['trigger.className', 'kF', new RegExp(`${I}\\(\\$, \\d+, ${I}, ${I}\\(${STR}, ${I}\\)\\)`), ['value']],
  ['trigger.shortcut', 'kF', new RegExp(`${I} = ${I} \\? void 0 : ${STR},`), ['value']],
  ['trigger.tooltip', 'kF', new RegExp(`${I}\\(${I}, \\{ content: ${I}, side: ${STR}, shortcut: ${I}, children: ${I} \\}\\)`), ['side']],
  ['separators', 'Js', new RegExp(`\\[\\s*\\.\\.\\.${I},\\s*\\.\\.\\.\\(${I}\\.length > 0 \\? \\[\\{ type: "separator", label: ${STR} \\}, \\.\\.\\.${I}\\] : \\[\\]\\),\\s*\\.\\.\\.\\(${I}\\.length > 0 \\? \\[\\{ type: "separator", label: ${STR} \\}, \\.\\.\\.${I}\\] : \\[\\]\\),\\s*\\]`), ['tools', 'modes']],
  // 4.16336.0: lN's sixth argument is the artifact-file-rows flag (`y = ge(nn())`, nn = shared-8 kN).
  ['assembly', 'Js', new RegExp(`\\[${I}, ${I}, ${I}\\] = (${I})\\(\\s*(${I})\\(\\{([\\s\\S]*?)\\}\\),\\s*${I},\\s*${I},\\s*${I},\\s*${I},\\s*(${I}),\\s*\\)`), ['split', 'testIds', 'slots', 'artifactRows']],
  ['messages.addFilesOrPhotos', 'Ws', descriptor('vVSGqeakjA'), ['message']],
  ['items.uploadFile', 'Ws', new RegExp(`\\{\\s*type: ${STR},\\s*label: ${I},\\s*icon: ${STR},\\s*onAction: ${I},\\s*focusesNothing: !0,\\s*shortcut: ${I},\\s*\\}`), ['type', 'icon']],
  ['messages.addFolder', 'wM', descriptor('lhYeghbH/7'), ['message']],
  ['items.addFolder', 'wM', new RegExp(`\\{\\s*type: ${STR},\\s*label: ${I},\\s*icon: ${STR},\\s*onAction: ${I},?\\s*\\}`), ['type', 'icon'], 2],
  ['messages.takeAScreenshot', 'Fs', descriptor('fVVgugcqfW'), ['message']],
  ['messages.couldNotCaptureScreen', 'Fs', descriptor('uGOETn5bfV'), ['message']],
  ['items.screenshot', 'Fs', new RegExp(`\\{ type: ${STR}, label: ${I}, icon: ${STR}, onAction: ${I} \\}`), ['type', 'icon']],
  ['messages.addToProject', 'ks', descriptor('VTbz0vOf5i'), ['message']],
  // 4.16336.0 drops the slot's onOpenChange (3.6556.2 js: the row_shown / open analytics).
  ['items.project', 'ks', new RegExp(`\\{ type: ${STR}, icon: ${STR}, label: ${I}, renderPopup: ${I} \\}`), ['type', 'icon']],
  ['messages.searchOrCreateProject', 'Es', descriptor('x1GW6kgtFG'), ['message']],
  ['messages.searchProjects', 'Es', descriptor('C1IFDydllb'), ['message']],
  ['messages.noMatches', 'Es', descriptor('96GJ5wSQam'), ['message']],
  ['messages.noProjectsYet', 'Es', descriptor('gkvdf7tU5r'), ['message']],
  ['messages.noProjectsAvailable', 'Es', descriptor('UN4PP2vYc0'), ['message']],
  ['messages.failedToLoadProjects', 'Es', descriptor('ld45uLSco8'), ['message']],
  ['items.projectRow', 'Es', new RegExp(`\\{\\s*type: ${STR},\\s*label: ${I}\\.project\\.name,\\s*subtitle: ${I}\\.project\\.creator\\.full_name,\\s*onAction: \\(\\) => void ${I}\\(${I}\\.project\\.uuid, ${I}\\.project\\.name\\),\\s*icon: ${STR},\\s*checked: ${I}\\.project\\.uuid === ${I},\\s*closeOnClick: !0,\\s*\\}`), ['type', 'icon']],
  ['items.projectNotice', 'Es', new RegExp(`\\{ type: ${STR}, label: ${I}, disabled: !0 \\}`), ['type'], 2],
  ['projectPopup', 'Ms', new RegExp(`${I}\\(\\{ search: ${I}, items: ${I}, leadingRows: ${I}, rows: ${I}, maxVisibleItems: (${I}) \\}\\)`), ['maxVisibleBinding']],
  ['messages.webSearch', 'Tz', descriptor('0/w13aoHrd'), ['message'], 2],
  ['items.webSearch', 'Tz', new RegExp(`\\{\\s*type: ${STR},\\s*label: ${I},\\s*icon: ${STR},\\s*checked: ${I},\\s*disabled: ${I},\\s*onAction: ${I},\\s*tooltip: ${I},\\s*closeOnClick: !0,\\s*\\.\\.\\.${I},\\s*\\}`), ['type', 'icon']],
  ['items.webSearchBlocked', 'Tz', new RegExp(`\\{\\s*type: ${STR},\\s*label: ${I},\\s*icon: ${STR},\\s*checked: !1,\\s*disabled: !0,\\s*closeOnClick: !1,\\s*tooltip: ${I},\\s*\\}`), ['type', 'icon']],
  ['messages.research', 'yz', descriptor('C5I8J3lxs3'), ['message']],
  ['messages.researchNeedsSearchTool', 'yz', descriptor('CzjOV5rgPZ'), ['message']],
  ['messages.researchNeedsSearchIntegration', 'yz', descriptor('WyiVeak7w5'), ['message']],
  ['items.research', 'yz', new RegExp(`\\{\\s*type: ${STR},\\s*label: ${I},\\s*icon: ${STR},\\s*checked: ${I},\\s*disabled: ${I},\\s*tooltip: ${I},\\s*onAction: ${I},\\s*closeOnClick: !0,\\s*\\.\\.\\.${I},\\s*\\}`), ['type', 'icon']],
  // r2 chat-home-r2-01: wP's Root / Popup and the c752b32f8 row renderers (numbers are converted after the picks).
  ['messages.add', 'wP', descriptor('alWu/MbgXB'), ['message']],
  ['popup.props', 'wP', new RegExp(`${I}\\(${I}\\.Popup, \\{\\s*align: ${STR},\\s*side: ${STR},\\s*sideOffset: (\\d+),\\s*collisionPadding: (\\d+),\\s*className: ${STR},\\s*\\.\\.\\.(${I}),\\s*children:`), ['align', 'side', 'sideOffset', 'collisionPadding', 'className', 'perfBinding']],
  ['popup.root', 'wP', new RegExp(`${I}\\(${I}\\.Root, \\{ open: ${I}, onOpenChange: ${I}, sheetTitle: (${I}), children: \\[${I}, ${I}\\] \\}\\)`), ['sheetTitleBinding']],
  ['popup.perfId', 'vP', new RegExp(`entry: \\{\\s*id: ${STR},`), ['value']],
  ['popup.perfCall', 'bP', new RegExp(`^${I} = (${I})\\(${I}\\.handle\\.id\\)$`), ['helper']],
  ['rows.submenuPerf', 'ha', new RegExp(`^${I} = (${I})\\(${STR}\\)$`), ['helper', 'id']],
  ['rows.loadingIcon', 'ga', new RegExp(`${I}\\(\\$, \\d+, ${I}\\(${I}, \\{ width: (\\d+), height: (\\d+) \\}\\)\\)`), ['width', 'height']],
  ['rows.loadingRow', 'ga', new RegExp(`className: ${STR},\\s*children: \\[\\s*${I},\\s*${I}\\("span", \\{ "aria-hidden": !0, className: ${STR}, children: ${I}\\(${I}, \\{ width: (\\d+), height: (\\d+) \\}\\) \\}\\),`), ['className', 'labelClass', 'labelWidth', 'labelHeight']],
  ['rows.tooltip', 'ga', new RegExp(`hoverable: !0,\\s*content: ${I},\\s*side: ${I}\\(${STR}, ${I}\\),\\s*sideOffset: (\\d+),\\s*children: ${I}\\("div", \\{ children:`), ['side', 'sideOffset']],
  ['rows.groupClass', '_a', new RegExp(`${I}\\(\\$, \\d+, ${I}, ${I}\\(${STR}, ${I}\\)\\) : \\$\\[`), ['value'], 2],
  ['rows.subtitleStackClass', 'Aa', new RegExp(`${I}\\("span", \\{ className: ${STR}, children: \\[${I}\\(${I}, \\{ text: ${I} \\}\\), ${I}\\(${I}, \\{ text: ${I} \\}\\)\\] \\}\\)`), ['value']],
  ['rows.labelClass', 'Da', new RegExp(`${I}\\(${I}, ${I}, ${I}\\(${STR}, ${I}\\)\\)\\)`), ['value']],
  ['rows.labelTooltip', 'Da', new RegExp(`multiline: !0,\\s*className: ${STR},\\s*content: ${I},\\s*side: ${I},\\s*align: ${STR},`), ['className', 'align']],
  ['rows.labelTooltipSide', 'Da', new RegExp(`${I}\\(\\$, \\d+, ${I}, ${I}\\(${STR}, ${I}\\)\\) : \\$\\[`), ['value']],
  ['rows.subtitleClass', 'ka', new RegExp(`${I}\\(${I}, ${I}, ${STR}\\)\\) : \\$\\[`), ['value']],
  ['rows.submenuAlign', 'ba', new RegExp(`${I} = ${I} === void 0 \\? ${STR} : ${I},\\s*\\[${I}, ${I}\\] = ${I}\\(${I} === !0\\)`), ['value']],
  ['rows.submenuHintDir', 'ba', new RegExp(`hintDir: ${STR},`), ['value']],
  ['rows.submenuPopup', 'Sa', new RegExp(`\\{ \\.\\.\\.${I}, align: ${I}, collisionPadding: (\\d+), className: ${I}, maxVisibleItems: ${I}, footer: ${I} \\}`), ['collisionPadding']],
  ['rows.submenuMaxVisible', 'Sa', new RegExp(`${I}\\?\\.includes\\(${STR}\\) \\? void 0 : \\(${I} \\?\\? ([\\d.]+)\\)`), ['classHint', 'defaultCount']],
  // chat-cowork-1to1 r3 (chat-home-r3-01): _a's `case "toggle"` (read from that case alone, `_aToggle`): base-ui
  // Menu.CheckboxItem (vendor-frame `on`) {data-testid, checked, closeOnClick (default false), onClick (none while
  // toggleDisabled), aria-disabled (toggleDisabled), className t(k({variant}), "group", cursorDefault && …), disabled} around
  // [icon span (CdsIcon size auto), label stack (Oa + ka), trailing span (suffix + ma)]; ma is the inert switch.
  ['rows.toggle.closeOnClick', '_aToggle', new RegExp(`closeOnClick: (${I}),\\s*testId: ${I},\\s*\\} = e,\\s*${I} = \\1 !== void 0 && \\1,\\s*${I} = (${I}) \\? void 0 : ${I},\\s*${I} = \\2 \\|\\| void 0,`), ['binding', 'toggleDisabled']],
  ['rows.toggle.item', '_aToggle', new RegExp(`${I}\\((${I})\\(\\{ variant: ${STR} \\}\\), ${STR}, ${I} && ${STR}\\)`), ['classHelper', 'variant', 'groupClass', 'cursorDefaultClass']],
  ['rows.toggle.icon', '_aToggle', new RegExp(`${I}\\("span", \\{\\s*className: ${STR},\\s*children: typeof ${I} == "string" \\? ${I}\\((${I}), \\{ name: ${I}, size: ${STR} \\}\\) : ${I},\\s*\\}\\)`), ['className', 'iconBinding', 'size']],
  ['rows.toggle.stacks', '_aToggle', new RegExp(`${I}\\("span", \\{ className: ${STR}, children: \\[${I}, ${I}\\] \\}\\)[\\s\\S]*?${I}\\((${I}), \\{ checked: ${I}, disabled: ${I} \\}\\)[\\s\\S]*?${I}\\("span", \\{ className: ${STR}, children: \\[${I}, ${I}\\] \\}\\)`), ['labelStackClass', 'switchComponent', 'trailingClass']],
  ['rows.toggle.element', '_aToggle', new RegExp(`${I}\\((${I}), \\{\\s*"data-testid": ${I},\\s*checked: ${I},\\s*closeOnClick: ${I},\\s*onClick: ${I},\\s*"aria-disabled": ${I},\\s*className: ${I},\\s*disabled: ${I},\\s*children: \\[${I}, ${I}, ${I}\\],\\s*\\}\\)`), ['itemComponent']],
  ['rows.toggle.switch', 'ma', new RegExp(`${I}\\("div", \\{\\s*"aria-hidden": ${STR},\\s*className: ${STR},\\s*children: ${I}\\("span", \\{\\s*inert: !0,\\s*className: ${STR},\\s*children: ${I}\\((${I}), \\{ size: ${STR}, checked: ${I}, disabled: ${I} \\}\\),\\s*\\}\\),\\s*\\}\\)`), ['ariaHidden', 'frameClass', 'inertClass', 'switchBinding', 'size']],
  ['rows.skill', 'ja', new RegExp(`labelDir: ${STR},\\s*ref: ${I},\\s*icon: ${I},\\s*hint: ${I},\\s*hintDir: ${STR},`), ['labelDir', 'hintDir']],
];

async function readSource(name, cache) {
  if (cache.has(name)) return cache.get(name);
  const bytes = await fs.readFile(path.join(source, name));
  // printWidth 120, as analysis tools/fmt.mjs (the readable copies the picks were written against).
  const code = await format(bytes.toString(), { parser: 'babel', printWidth: 120 });
  const ast = parsers.babel.parse(code, {});
  let program;
  babel.traverse(ast, { Program(p) { program = p; } });
  const exported = new Map(ast.program.body.filter(n => n.type === 'ExportNamedDeclaration' && !n.source)
    .flatMap(n => n.specifiers.map(s => [s.exported.name, s.local.name])));
  // local -> { imported, from } for every named import.
  const imported = new Map(ast.program.body.filter(n => n.type === 'ImportDeclaration')
    .flatMap(n => n.specifiers.filter(s => s.type === 'ImportSpecifier').map(s => [s.local.name, { imported: s.imported.name, from: n.source.value.replace(/^\.\//, '') }])));
  const record = { name, bytes, code, program, exported, imported };
  cache.set(name, record);
  return record;
}
const textOf = (src, p) => src.code.slice(p.node.start, p.node.end);
function findRoot(src, key, { features, exportAlias }) {
  const tests = features.map(f => looseFeature(f));
  const hits = Object.entries(src.program.scope.bindings).filter(([, b]) =>
    (b.path.isFunctionDeclaration() || b.path.isVariableDeclarator()) && tests.every(t => t.test(textOf(src, b.path))));
  if (hits.length !== 1) throw Error(`${src.name}: root ${key} matched ${hits.length} declarations (${hits.map(([n]) => n).join(', ')})`);
  const [local, binding] = hits[0];
  if (exportAlias && src.exported.get(exportAlias) !== local) throw Error(`${src.name}: ${exportAlias} no longer exports root ${key} (${local})`);
  return { local, path: binding.path, text: textOf(src, binding.path) };
}
const unescape = value => JSON.parse(`"${value}"`);
function setPath(target, dotted, value) {
  const keys = dotted.split('.');
  let at = target;
  for (const key of keys.slice(0, -1)) at = at[key] ??= {};
  at[keys.at(-1)] = value;
}

export async function extractChatComposerMenus({ check = false } = {}) {
  const cache = new Map();
  const found = {};
  for (const [key, spec] of Object.entries(roots)) {
    const src = await readSource(spec.source, cache);
    found[key] = { ...findRoot(src, key, spec), source: spec.source, src };
  }
  // Sliced declarations are closed over their group: they read no binding of the chunk outside it.
  for (const [chunk, keys] of Object.entries(sliced)) {
    const locals = new Set(keys.map(key => found[key].local));
    for (const key of keys) {
      const { src, path: p } = found[key];
      const free = Object.entries(src.program.scope.bindings).filter(([name, b]) => !locals.has(name)
        && b.referencePaths.some(q => q.node.start >= p.node.start && q.node.end <= p.node.end));
      if (free.length) throw Error(`${chunk} ${key} is no longer closed (reads ${free.map(([n]) => n).join(', ')})`);
    }
  }
  const allSliced = Object.values(sliced).flat().map(key => found[key].local);
  if (new Set(allSliced).size !== allSliced.length) throw Error(`sliced locals collide across chunks: ${allSliced.join(', ')}`);

  // chat-home-r3-01: _a's "toggle" case alone (from `case "toggle": {` to the next case), so its picks cannot hit another row kind.
  {
    const text = found._a.text, start = text.indexOf('case "toggle": {'), end = text.indexOf('case "toggle-submenu":');
    if (start < 0 || end < start || text.indexOf('case "toggle": {', start + 1) !== -1) throw Error(`${ADD} _a no longer has one "toggle" case before "toggle-submenu"`);
    found._aToggle = { ...found._a, text: text.slice(start, end) };
  }
  const data = {}, pickRecords = [];
  for (const [name, rootKey, pattern, groups, count = 1] of picks) {
    const text = found[rootKey].text;
    const all = [...text.matchAll(new RegExp(pattern.source, `${pattern.flags}g`))];
    if (all.length !== count) throw Error(`pick ${name}: ${all.length} matches in ${rootKey} (${found[rootKey].source}), expected ${count}`);
    if (new Set(all.map(m => JSON.stringify(m.slice(1)))).size !== 1) throw Error(`pick ${name}: the ${count} matches differ`);
    const match = all[0];
    pickRecords.push({ name, root: rootKey, source: found[rootKey].source, sha256: sha(match[0]) });
    if (groups.length === 1 && groups[0] === 'message') {
      setPath(data, name, `{ defaultMessage: ${JSON.stringify(unescape(match[1]))}, id: ${JSON.stringify(match[2])} }`);
      continue;
    }
    if (groups.length === 1 && groups[0] === 'value') {
      setPath(data, name, unescape(match[1]));
      continue;
    }
    setPath(data, name, Object.fromEntries(groups.map((group, i) => [group, match[i + 1]])));
  }
  for (const item of Object.values(data.items)) for (const [k, v] of Object.entries(item)) item[k] = unescape(v);
  // The flag literals the item patterns above require verbatim (`focusesNothing: !0`, `closeOnClick: !0`, the blocked
  // web-search row's `checked: !1, disabled: !0, closeOnClick: !1`).
  Object.assign(data.items.uploadFile, { focusesNothing: true });
  Object.assign(data.items.webSearch, { closeOnClick: true });
  Object.assign(data.items.webSearchBlocked, { checked: false, disabled: true, closeOnClick: false });
  Object.assign(data.items.research, { closeOnClick: true });
  // composer-09 r2-fix2 (claude-6.28899.6-1to1-20261130, FIDELITY POLICY 3, ported with citation): cds-core stays 4.16336.0,
  // so these literals keep their 4.16336.0 picks; 6.28899.6 changed the two switch rows' descriptors (index-BGZ9T-YP.js Dcn
  // web search, Lsn research — 4.16336.0 shared-33 Cq / _q) to also say `saysNewState: !0, focusesNothing: !0`: a pick
  // announces "Turned on / off {name}" (shared-8 tD) and leaves focus where it was. ports6 checks each 6.28899.6 fragment
  // against the cited declaration; the manifest records them as `ports6`.
  const switchPorts = await ports6([
    { item: 'composer-09', official: 'index-BGZ9T-YP.js#Dcn', binding: `${SHARED5}#Cq`,
      from: 'icon:"Globe",checked:n,disabled:p,onAction:u,tooltip:o,closeOnClick:!0,...m}',
      to: 'icon:"Globe",checked:n,disabled:p,onAction:u,tooltip:o,closeOnClick:!0,saysNewState:!0,focusesNothing:!0,...m}',
      why: 'the web search switch row says its new state and focuses nothing' },
    { item: 'composer-09', official: 'index-BGZ9T-YP.js#Lsn', binding: `${SHARED5}#_q`,
      from: 'icon:"Research",checked:n,disabled:r,tooltip:g,onAction:m,closeOnClick:!0,...s}',
      to: 'icon:"Research",checked:n,disabled:r,tooltip:g,onAction:m,closeOnClick:!0,saysNewState:!0,focusesNothing:!0,...v}',
      why: 'the research switch row says its new state and focuses nothing' },
  ]);
  Object.assign(data.items.webSearch, { saysNewState: true, focusesNothing: true });
  Object.assign(data.items.research, { saysNewState: true, focusesNothing: true });
  Object.assign(data.items.projectRow, { closeOnClick: true });
  Object.assign(data.items.projectNotice, { disabled: true });
  for (const k of ['callout', 'variant']) data.trigger.button[k] = unescape(data.trigger.button[k]);
  data.trigger.tooltip.side = unescape(data.trigger.tooltip.side);
  data.separators = { tools: unescape(data.separators.tools), modes: unescape(data.separators.modes) };

  // E5: the trigger's testid is the shared-1 constant kF imports (Qd => S_), resolved through the import declaration.
  const s8 = found.kF.src;
  const testIdImport = s8.imported.get(data.trigger.button.testIdBinding);
  if (!testIdImport || testIdImport.from !== SHARED1) throw Error(`kF data-testid ${data.trigger.button.testIdBinding} is not a ${SHARED1} import`);
  const s1 = await readSource(SHARED1, cache);
  const testIdLocal = s1.exported.get(testIdImport.imported);
  const testIdBinding = testIdLocal && s1.program.scope.bindings[testIdLocal];
  const testIdInit = testIdBinding?.path.isVariableDeclarator() ? testIdBinding.path.node.init : null;
  if (testIdInit?.type !== 'StringLiteral') throw Error(`${SHARED1} ${testIdImport.imported} (${testIdLocal}) is no longer a string constant`);
  if (testIdInit.value !== 'chat-input-attach') throw Error(`${SHARED1} ${testIdLocal} is now ${JSON.stringify(testIdInit.value)}`);
  data.trigger.button.testId = testIdInit.value;
  delete data.trigger.button.testIdBinding;
  // E5: Js splits through shared-8's lN (imported as Wi) after applying c752b32f8's ra, and passes exactly iN's slots.
  const add = found.Js.src;
  const splitImport = add.imported.get(data.assembly.split);
  if (!splitImport || splitImport.from !== SHARED8 || s8.exported.get(splitImport.imported) !== found.lN.local)
    throw Error(`Js no longer splits its slots with ${SHARED8} ${found.lN.local}`);
  if (data.assembly.testIds !== found.ra.local) throw Error(`Js no longer applies the testids with ${found.ra.local}`);
  // iN read from its AST (an array of string arrays), not evaluated.
  const groupsNode = found.iN.path.node.init;
  if (groupsNode?.type !== 'ArrayExpression' || !groupsNode.elements.every(g => g?.type === 'ArrayExpression' && g.elements.every(e => e?.type === 'StringLiteral')))
    throw Error(`${SHARED8} ${found.iN.local} is no longer an array of slot-name arrays`);
  const slotKeys = groupsNode.elements.flatMap(g => g.elements.map(e => e.value));
  let at = 0;
  for (const key of slotKeys) {
    const next = data.assembly.slots.indexOf(`\n${' '.repeat(10)}${key}:`, at);
    if (next < 0) throw Error(`Js slot ${key} missing or out of iN order`);
    at = next;
  }
  const topKeys = [...data.assembly.slots.matchAll(/\n {10}(\w+):/g)].map(m => m[1]);
  if (JSON.stringify(topKeys) !== JSON.stringify(slotKeys)) throw Error(`Js slot keys ${topKeys.join(',')} differ from iN`);
  // E5 (4.16336.0): lN's sixth argument is `<flag> = <memo>(<kN>())`, kN being shared-8's offered-context && gate hook.
  const flagCall = [...found.Js.text.matchAll(new RegExp(`(?<![\\w$])${data.assembly.artifactRows.replace(/[$]/g, '\\$&')} = ${I}\\((${I})\\(\\)\\),`, 'g'))];
  if (flagCall.length !== 1) throw Error(`Js artifact-rows flag ${data.assembly.artifactRows}: ${flagCall.length} assignments`);
  const flagImport = add.imported.get(flagCall[0][1]);
  const flagLocal = flagImport?.from === SHARED8 ? s8.exported.get(flagImport.imported) : null;
  const flagPath = flagLocal && s8.program.scope.bindings[flagLocal]?.path;
  if (!flagPath?.isFunctionDeclaration() || !looseFeature('let e = L(DN), t = ta(Bd); return e && t;').test(textOf(s8, flagPath)))
    throw Error(`Js artifact-rows flag no longer reads ${SHARED8} kN (offered context && gate): ${flagCall[0][1]}`);
  const artifactRowsResolved = { source: SHARED8, export: flagImport.imported, local: flagLocal, sha256: sha(textOf(s8, flagPath)) };
  delete data.assembly;
  // E5: Ms's maxVisibleItems is the shared-182 number constant c752b32f8 imports (es), read from its declaration.
  const maxImport = add.imported.get(data.projectPopup.maxVisibleBinding);
  if (!maxImport || maxImport.from !== SHARED212) throw Error(`Ms maxVisibleItems ${data.projectPopup.maxVisibleBinding} is not a ${SHARED212} import`);
  const s212 = await readSource(SHARED212, cache);
  const maxLocal = s212.exported.get(maxImport.imported);
  const maxInit = maxLocal && s212.program.scope.bindings[maxLocal]?.path.isVariableDeclarator() ? s212.program.scope.bindings[maxLocal].path.node.init : null;
  if (maxInit?.type !== 'NumericLiteral') throw Error(`${SHARED212} ${maxImport.imported} (${maxLocal}) is no longer a number constant`);
  data.items.project.maxVisibleItems = maxInit.value;
  const projectPopupResolved = { source: SHARED212, export: maxImport.imported, local: maxLocal, value: maxInit.value };
  delete data.projectPopup;

  // r2 chat-home-r2-01: wP's Root takes the "Add" message as its sheetTitle, its Popup spreads bP, and bP / c752b32f8 ha
  // are shared-0's `_b` (`function (e) { return { [attr]: e }; }`, attr a string constant) over the menu's perf id.
  const esc = value => value.replace(/[$]/g, '\\$&');
  if (!new RegExp(`(?<![\\w$])${esc(data.popup.root.sheetTitleBinding)} = [^;]{0,80}formatMessage\\(\\{ defaultMessage: "Add", id: "alWu/MbgXB" \\}\\)`).test(found.wP.text))
    throw Error(`wP Root sheetTitle ${data.popup.root.sheetTitleBinding} is no longer the "Add" message`);
  if (data.popup.props.perfBinding !== found.bP.local) throw Error(`wP Popup spreads ${data.popup.props.perfBinding}, not ${found.bP.local}`);
  if (!new RegExp(`\\(${esc(found.vP.local)}\\.handle\\.id\\)$`).test(found.bP.text)) throw Error(`${found.bP.local} no longer reads ${found.vP.local}.handle.id`);
  const perfAttribute = async (src, helper) => {
    const imp = src.imported.get(helper);
    if (!imp || !/^shared-0-/.test(imp.from)) throw Error(`${src.name} perf helper ${helper} is not a shared-0 import`);
    const s0 = await readSource(imp.from, cache);
    const local = s0.exported.get(imp.imported);
    const fn = local && s0.program.scope.bindings[local]?.path;
    const body = fn?.isFunctionDeclaration() ? textOf(s0, fn).match(new RegExp(`^function ${esc(local)}\\((${I})\\) \\{\\s*return \\{ \\[(${I})\\]: \\1 \\};\\s*\\}$`)) : null;
    if (!body) throw Error(`shared-0 ${imp.imported} (${local}) is no longer \`{ [attr]: e }\``);
    const attr = s0.program.scope.bindings[body[2]]?.path;
    if (attr?.node.init?.type !== 'StringLiteral') throw Error(`shared-0 ${body[2]} is no longer a string constant`);
    return { name: attr.node.init.value, resolved: { source: imp.from, export: imp.imported, local, attr: body[2], sha256: sha(textOf(s0, fn)) } };
  };
  const popupPerf = await perfAttribute(s8, data.popup.perfCall.helper);
  const submenuPerf = await perfAttribute(add, data.rows.submenuPerf.helper);
  const num = value => { const n = Number(value); if (!Number.isFinite(n)) throw Error(`not a number: ${value}`); return n; };
  let perfResolvedToggle = null;
  const p = data.popup.props, r = data.rows;
  data.popup = { align: unescape(p.align), side: unescape(p.side), sideOffset: num(p.sideOffset), collisionPadding: num(p.collisionPadding),
    className: unescape(p.className), perfAttribute: { name: popupPerf.name, value: unescape(data.popup.perfId) } };
  data.rows = {
    loading: { className: unescape(r.loadingRow.className), labelClass: unescape(r.loadingRow.labelClass),
      icon: { width: num(r.loadingIcon.width), height: num(r.loadingIcon.height) }, label: { width: num(r.loadingRow.labelWidth), height: num(r.loadingRow.labelHeight) } },
    tooltip: { hoverable: true, side: unescape(r.tooltip.side), sideOffset: num(r.tooltip.sideOffset) },
    groupClass: r.groupClass, subtitleStackClass: r.subtitleStackClass, labelClass: r.labelClass, subtitleClass: r.subtitleClass,
    labelTooltip: { multiline: true, className: unescape(r.labelTooltip.className), align: unescape(r.labelTooltip.align), side: r.labelTooltipSide },
    submenu: { align: r.submenuAlign, hintDir: r.submenuHintDir, collisionPadding: num(r.submenuPopup.collisionPadding),
      maxVisibleClassHint: unescape(r.submenuMaxVisible.classHint), maxVisibleItems: num(r.submenuMaxVisible.defaultCount),
      perfAttribute: { name: submenuPerf.name, value: unescape(r.submenuPerf.id) } },
    skill: { labelDir: unescape(r.skill.labelDir), hintDir: unescape(r.skill.hintDir) },
  };
  // chat-home-r3-01 (E5): the toggle row's parts are the cds-core published bindings the host imports — k = shared-frame tc
  // (cdsMenuItemClass), l = vendor-frame on (BaseMenuCheckboxItem), the icon = shared-frame lf (CdsIcon), ma's switch = shared-frame
  // oa (CdsSwitch) — each resolved through its import, then through the official export to the cds-core publicName's local.
  {
    const t = r.toggle, add = found._a.src;
    if (t.stacks.switchComponent !== found.ma.local) throw Error(`_a toggle trails ${t.stacks.switchComponent}, not the located ma (${found.ma.local})`);
    if (t.closeOnClick.binding === t.closeOnClick.toggleDisabled) throw Error('_a toggle closeOnClick / toggleDisabled bindings collide');
    const cds = JSON.parse(await fs.readFile(path.join(root, 'src/generated/cds-core/manifest.json'), 'utf8')).publicNames;
    const toggleParts = { classHelper: [t.item.classHelper, 'cdsMenuItemClass'], itemComponent: [t.element.itemComponent, 'BaseMenuCheckboxItem'],
      icon: [t.icon.iconBinding, 'CdsIcon'], switch: [t.switch.switchBinding, 'CdsSwitch'] };
    const resolvedToggle = {};
    for (const [part, [binding, publicName]] of Object.entries(toggleParts)) {
      const imp = add.imported.get(binding), entry = cds[publicName];
      if (!imp || !entry || imp.from !== entry.file) throw Error(`_a toggle ${part} ${binding} is not an import of ${entry?.file ?? publicName}`);
      const official = await fs.readFile(path.join(source, imp.from), 'utf8');
      const alias = new RegExp(`[,{]${entry.local.replace(/\$/g, '\\$')} as ${imp.imported.replace(/\$/g, '\\$')}[,}]`);
      if (!alias.test(official)) throw Error(`_a toggle ${part}: ${imp.from} ${imp.imported} is not ${publicName} (${entry.local})`);
      resolvedToggle[part] = { source: imp.from, export: imp.imported, local: entry.local, publicName };
    }
    data.rows.toggle = { itemComponent: 'BaseMenuCheckboxItem', variant: unescape(t.item.variant), groupClass: unescape(t.item.groupClass),
      cursorDefaultClass: unescape(t.item.cursorDefaultClass), closeOnClickDefault: false,
      iconClass: unescape(t.icon.className), iconSize: unescape(t.icon.size), labelStackClass: unescape(t.stacks.labelStackClass),
      trailingClass: unescape(t.stacks.trailingClass),
      switch: { ariaHidden: unescape(t.switch.ariaHidden), frameClass: unescape(t.switch.frameClass), inertClass: unescape(t.switch.inertClass), size: unescape(t.switch.size) } };
    perfResolvedToggle = resolvedToggle;
  }
  const perfResolved = { popup: popupPerf.resolved, submenu: submenuPerf.resolved };

  // chat-cowork-live-482626-20261219 (composer lane, port-with-citation; cds-core stays 4.16336.0):
  // live web-live-482626c0a9 updates + menu popup max-height/data-counted-menu (shared-984 rg), row subtitle class
  // (shared-974 O0: block text-footnote text-secondary), and toggle cursor-default class (shared-974 lq).
  const livePorts = await portsLive([
    { item: 'CMP-07-popup-class', official: 'shared-984-DsbUuEVo.js#rg', binding: `${SHARED8}#wP`,
      from: 'max-h-[min(var(--available-height),24rem)]', to: 'max-h-[min(24rem,var(--available-height))]',
      evidence: ['className:"max-h-[min(24rem,var(--available-height))]"'],
      why: 'live rg popup max-height orders 24rem before var(--available-height)' },
    { item: 'CMP-07-counted-menu', official: 'shared-984-DsbUuEVo.js#rg', binding: `${SHARED8}#wP`,
      from: '"composer_add_menu"', to: '"data-counted-menu":"plus"',
      evidence: ['"data-counted-menu":"plus"'],
      why: 'live rg popup marks data-counted-menu="plus"' },
    { item: 'CMP-07-subtitle-class', official: 'shared-974-Cd4SWtBq.js#O0', binding: `${ADD}#ka`,
      from: 'truncate text-footnote text-muted-as-secondary', to: 'block text-footnote text-secondary',
      evidence: ['"block text-footnote text-secondary"'],
      why: 'live O0 row subtitle uses block text-footnote text-secondary (text-muted-as-secondary removed)' },
    { item: 'CMP-07-cursor-default', official: 'shared-974-Cd4SWtBq.js#lq', binding: `${ADD}#_a`,
      from: '!cursor-default', to: 'cursor-default',
      evidence: ['e.toggleDisabled&&"cursor-default"'],
      why: 'live lq toggleDisabled cursor class is unprefixed cursor-default' },
  ]);
  data.popup.className = 'max-h-[min(24rem,var(--available-height))]';
  data.popup.countedMenu = 'plus';
  data.rows.subtitleClass = 'block text-footnote text-secondary';
  data.rows.toggle.cursorDefaultClass = 'cursor-default';

  const literal = value => typeof value === 'string' && value.startsWith('{ defaultMessage') ? value : JSON.stringify(value);
  const objectText = obj => `{ ${Object.entries(obj).map(([k, v]) => `${JSON.stringify(k)}: ${v && typeof v === 'object' ? objectText(v) : literal(v)}`).join(', ')} }`;
  const header = (sources) => `// Original Claude Desktop ${referenceVersion} code and literals from ${sources}; generated by extract-chat-composer-menus.mjs.\n// Edit the extractor, never this file.\n`;
  const declText = key => found[key].path.isVariableDeclarator() ? `var ${found[key].text};` : found[key].text;
  // Header names: the real 4.16336.0 locals (key = local, or 3.6556.2 key → local where they differ).
  const L = keys => keys.map(key => (found[key].local === key ? key : `${key}→${found[key].local}`));
  const slotsText = await format(`${header(`${SHARED8} ${L(sliced[SHARED8]).join(', ')} and ${ADD} ${L(sliced[ADD]).join(', ')} (sliced)`)}` +
    `${[...sliced[SHARED8], ...sliced[ADD]].map(declText).join('\n')}\n` +
    `export { ${found.iN.local} as addMenuSlotGroups, ${found.lN.local} as splitAddMenuSlots, ${found.na.local} as addMenuTestIds, ${found.ra.local} as withAddMenuTestIds };\n`, { parser: 'babel' });
  const menu = { trigger: { ...data.trigger.button, icon: data.trigger.icon, className: data.trigger.className, tooltipSide: data.trigger.tooltip.side, shortcut: data.trigger.shortcut },
    separators: data.separators, items: data.items, popup: data.popup, rows: data.rows };
  const menuText = await format(`${header(`${SHARED8} ${L(['kF', 'wP', 'vP', 'bP']).join(' / ')}, ${SHARED1} ${testIdLocal}, ${ADD} ${L(['Js', 'Ws', 'Fs', 'ks', 'Es', 'Ms', 'ha', 'ga', '_a', 'ba', 'Sa', 'Aa', 'Da', 'ka', 'ja']).join(' / ')}, ${SHARED212} ${maxLocal} and ${SHARED5} ${L(['Tz', 'yz']).join(' / ')} (picked literals)`)}` +
    `const chatAddMenuMessages = Object.freeze(${objectText(data.messages)});\n` +
    `const chatAddMenu = Object.freeze(${objectText(menu)});\n` +
    `export { chatAddMenuMessages, chatAddMenu };\n`, { parser: 'babel' });
  const files = { 'add-menu-slots.mjs': slotsText, 'add-menu.mjs': menuText };
  const manifest = { referenceVersion, referenceSnapshot, generator: 'scripts/extract-chat-composer-menus.mjs', hostModule: 'src/source-chat-tools-menu.jsx',
    roots: Object.fromEntries(Object.entries(found).filter(([key]) => Object.hasOwn(roots, key)).map(([key, f]) => [key, { source: f.source, local: f.local, sourceSha256: sha(f.src.bytes), sha256: sha(f.text), features: roots[key].features }])),
    resolved: { perfAttributes: perfResolved, artifactFileRows: artifactRowsResolved, triggerTestId: { source: SHARED1, export: testIdImport.imported, local: testIdLocal, value: data.trigger.button.testId }, projectMaxVisibleItems: projectPopupResolved, toggleRow: perfResolvedToggle },
    modules: [
      { target: 'add-menu-slots.mjs', sources: [SHARED8, ADD], sha256: sha(slotsText), sliced: Object.values(sliced).flat(),
        exports: ['addMenuSlotGroups', 'splitAddMenuSlots', 'addMenuTestIds', 'withAddMenuTestIds'] },
      { target: 'add-menu.mjs', sources: [SHARED8, SHARED1, ADD, SHARED5, SHARED212], sha256: sha(menuText), exports: ['chatAddMenuMessages', 'chatAddMenu'] },
    ],
    picks: pickRecords,
    ports6: Object.entries(switchPorts).flatMap(([binding, list]) => list.map(r => ({ binding, portVersion, why: r.why, fromSha256: sha(r.from), toSha256: sha(r.to), to: r.to }))),
    portsLive: Object.entries(livePorts).flatMap(([binding, list]) => list.map(r => ({ binding, portVersion: livePortVersion, why: r.why, fromSha256: sha(r.from), toSha256: sha(r.to), to: r.to }))) };
  files['manifest.json'] = JSON.stringify(manifest, null, 2) + '\n';
  if (check) {
    const present = (await fs.readdir(output).catch(() => [])).sort(), expected = Object.keys(files).sort();
    if (JSON.stringify(present) !== JSON.stringify(expected)) throw Error(`chat composer menus output set changed: ${present.join(',')}. Run scripts/extract-chat-composer-menus.mjs.`);
    for (const [name, text] of Object.entries(files))
      if (await fs.readFile(path.join(output, name), 'utf8') !== text) throw Error(`chat composer menus source mismatch: ${name}. Run scripts/extract-chat-composer-menus.mjs.`);
  } else {
    await fs.mkdir(output, { recursive: true });
    for (const name of await fs.readdir(output)) if (!(name in files)) await fs.rm(path.join(output, name));
    for (const [name, text] of Object.entries(files)) await fs.writeFile(path.join(output, name), text);
  }
  console.log(`${check ? 'Verified' : 'Extracted'} chat composer menus (${Object.keys(roots).length} original ${referenceVersion} roots, ${pickRecords.length} picks).`);
  return manifest;
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await extractChatComposerMenus({ check: process.argv.includes('--check') });
