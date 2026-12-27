import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
// w13-coworkui-panel: the 3.6556.2 session activity panel (c21f11e6d AT) over the sections the W13 lanes generated —
// cowork-progress (vT Progress, xT Outputs / Working folder, kT / Bb dialogs, cc5a62f6f F / L / contexts), cowork-runs
// (Ew Runs, eT Upcoming), cowork-live (hb Claude in Chrome, bb Computer use, pb the running signal) and cowork-context
// (TT Context) — and the home column, layout table and greeting (scripts/extract-cowork-home.mjs).
// chat-cowork-1to1 r1 (cowork-r1-01): cut over to the 4.16336.0 graphs — c21f11e6d-Cyj5xu_D xE over lE Progress,
// fE Outputs, the folder instructions dialog, cc5a62f6f h / contexts / s (cowork-progress-v4), gT Runs / WT Upcoming
// (cowork-runs-v4), jb Claude in Chrome / Ib Computer use (cowork-live-v4) and gE Context (cowork-context-v4). 4.16 has no
// file browser dialog (Bb, a REMOVED_ROOT) and no running-signal hook (pb): xE reads the pending flags inline.
// web-live-482626c0a9 c78a6fb39-C2kdf7MW.js#Ul/#Qc: Cowork activity panel dropped cardLayout and always renders
// flatLayout (MergedContext=true, SectionToggleDisplayContext="hover" when >1 sections, vertical rail TodoList).
import { CoworkProgressSection as ProgressSection, CoworkOutputsSection as OutputsSection, CoworkPanel as Panel,
  CoworkFolderInstructionsDialog as FolderInstructionsDialog,
  CoworkPanelMergedContext as MergedContext, CoworkPanelLayoutContext as LayoutContext,
  coworkPanelFlatLayout as flatLayout } from './generated/cowork-progress-v4/index.mjs';
// cc5a62f6f (xE's Zg): the section-header toggle display context, by its published name.
import { CoworkPanelSectionToggleContext as SectionToggleDisplayContext } from './generated/cowork-progress-v4/index.mjs';
import { CoworkRunsSection as RunsSection, CoworkUpcomingSection as UpcomingSection } from './generated/cowork-runs-v4/index.mjs';
import { CoworkBrowserSection as BrowserSection, CoworkComputerUseSection as ComputerUseSection,
  useCoworkBrowserActivityText, useCoworkBrowserScreenshot } from './generated/cowork-live-v4/index.mjs';
import { CoworkContextSection as ContextSection } from './generated/cowork-context-v4/index.mjs';
// xE `h(ce, { delay: 300, closeDelay: 150 })`: ce is the 4.16336.0 cds-core CdsTooltipProvider (shared-frame ld).
// cowork-r2-09 (6.28899.6 ce5658dc8-Bq4Y0bZt.js#vh/#yh): CdsSkeleton for the transcript-loading placeholder panel.
import { CdsSkeleton, CdsTooltipProvider } from './cds-core.mjs';
// chat-home-r3-02: shared-23 TT's column (shared-18 uO with Se's classes) from the 4.16336.0 graph (was 3.6556.2 cowork-home).
import { NewPageColumn, newPageColumn } from './generated/home-chat-cowork/new-page-column.mjs';
import { homeLayout } from './generated/home-chat-cowork/shared-19.mjs';
import { SourceChatGreeting, newPageLayoutVariant } from './source-chat-home.jsx';
import { FileSystem } from './source-cowork-progress-v3-adapters.jsx';
import { CoworkRunsHost } from './source-cowork-runs-adapters.jsx';
import { coworkLiveActivity, coworkLiveSectionProps, COMPUTER_USE_CARD_GATE } from './source-cowork-live-adapters.jsx';
import { coworkContextActivityClick } from './source-cowork-context-adapters.jsx';
import { RoutinesSharedHost } from './source-routines-shared-adapters.jsx';
import { useLocalRoutines } from './use-local-routines.jsx';
import { coworkOutputsData, coworkFolderExpanded, toggleCoworkFolder } from './cowork-outputs-model.mjs';
import { coworkContextData } from './cowork-context-model.mjs';
import { coworkRunsData, coworkRunsRoute } from './cowork-runs-model.mjs';
import { coworkHomeState } from './cowork-home-model.mjs';
import { itemDeliverables } from './deliverable-records.mjs';
import { groupFileTools } from './file-tool-model.mjs';
import { planStepStatus } from './source-plan-checklist.jsx';
import { drawerOverChat } from './tile-layout-model.mjs';
import { coworkOverlayDrawerStep } from './r4h-glue-decisions.mjs';
import { t } from '../electron/i18n/index.mjs';
import './source-surfaces.css';

export const homeScrollClass = newPageColumn.scrollClass;
// chat-cowork-1to1 r3 (chat-home-r3-02): 4.16336.0 shared-23 TT — the scroll column (scrollClass) holds shared-18 uO (Cl)
// with Se = u(columnClass, `${pS(variant).columnTopOffsetClass} ${Jx}`, hT = false, yk) (generated/home-chat-cowork/
// new-page-column.mjs). The notes below are the 3.6556.2 history of the same call; the class strings are byte-equal.
// 3.6556.2 shared-23 new page: the scrolling viewport (homeScrollClass) holds shared-18 AC (Gd) with
// o("relative flex flex-col items-center gap-6 max-sm:!px-1 md:px-14", `${zg(n).columnTopOffsetClass} ${mg}`, NC, cu)
// — the new-page layout (shared-19 rS / nS), the banner offset (shared-19 Rx, mg) and the dock height (shared-5 HS, cu).
// The layout is "classic" (w11-sweep-curchat, E53): shared-23 WC takes `n === void 0 ? zl : n` with zl = shared-2 M1
// "classic", shared-2 B1 reads data-new-page-layout / the new-page-layout-latch (both "classic" unless set), and "home"
// is the GrowthBook new_page_home arm (shared-3 `flag:"__gb__1085985672",label:"new_page_home"`; shared-21 hD
// homeLayoutLive needs a.gateOn), off by default here (D29/D31). integration-3 review-0 P1: the user's official 4.16336.0
// draws the home arm, so the column takes the same ruling as the greeting (source-chat-home.jsx newPageLayoutVariant,
// host switch local_new_page_home) from the 4.16336.0 table (shared-19 pS; its classic / home column offsets are byte-equal
// to 3.6556.2's). Local transcripts keep their own scroll host.
const homeVariant = homeLayout(newPageLayoutVariant);
export function SourceSurfaceHome({ active, children }) {
  if (!active) return children;
  return <NewPageColumn className={`surface-home-column ${newPageColumn.columnClass} ${homeVariant.columnTopOffsetClass} ${newPageColumn.bannerOffsetClass} ${newPageColumn.dockHeightClass}`}>
    {children}
  </NewPageColumn>;
}

// w13-close-cowork-ui (chatui-home-01): the Cowork new page greets with the same shared-23 Fy as Chat. 3.6556.2 has one
// new page for both tabs (shared-23 UC, which also takes coworkTabLoadReportedRef) and one greeting call site,
// `c(Fy,{incognitoModeEnabled:u,planBadge:null,layout:e.greetingLockup})`; the "new-start-heading" host replaces it only
// for the hub start host (`x=_&&y?"hub":null`, a remote arm). Fy's text is Dy, whose only table lookup is
// `dy(…,"chat",l)` (no "cowork" lookup anywhere in ion-dist), so the Cowork greeting is the Chat one: "You’re here!"
// unless the local greeting table has a chat slot (source-chat-home.jsx, the same HomeGreeting in the same classic seat).
// 3.6556.2 has no `{name} returns!` (en-US 0 hits); a caller's `name` is not shown.
export function SourceSurfaceGreeting({ name, core = null, incognito } = {}) {
  return <SourceChatGreeting name={name} core={core} incognito={incognito} />;
}

// --- The session activity panel (w13-coworkui-panel; cwui-10 / cwui-12) --------------------------------------------
// 3.6556.2 c21f11e6d AT (readable :11590-13030), the arm this host takes. headerHosted (`o`, Ya.headerHosted = CM(…))
// is false here: CM is `hasHeader && (eligible || treated) || hasHeader && rowsRuled && …`, where eligible is the hub
// gate (shared-78 lv: marble_heron / dusky_lapwing / __gb__1174351393), treated is GrowthBook __gb__615224538 (aP) and
// rowsRuled is the "panels" fizzy-lake part (shared-4 vm) — all off (R15 / E12). So the panel is the docked column:
//   - ht (the floating / shrinking arms ft / ut / pt all need `o`) is false, so `gt(e, t = "24rem")` is
//     `{ maxContentHeight: t }` and the Panel does not shrink its sections;
//   - the section-header toggles show `wi = o ? (xi <= 1 ? "none" : "hover") : "always"`;
//   - the layout is Gh = `o ? ng : Yh` = Yh (cc5a62f6f S, the card layout), merged into one card (qh true);
//   - the Panel chrome is `vt = ht ? void 0 : o ? Uh : Se ? Qp : Qh` with Se the desktop frame: Qp, shared-16 Nc;
//   - the in-panel toggle (`!Oe && …`, Oe = `!a && !o && (Se || xe)`) is not rendered: the title bar has it.
// web-live-482626c0a9 c78a6fb39-C2kdf7MW.js#Ul/#Qc: old cardLayout / "always" toggle arm was removed in live;
// the activity panel always uses flatLayout + hover-revealed toggles (when >1 section, here Progress/Outputs/Context >= 3)
// + vertical rail TodoList (c4038fd41).
const headerHosted = true;
const PANEL_WIDTH = '20rem'; // aT
// web-live-482626c0a9 c78a6fb39#Qc/#Tf & c51a27321#Pe (Cowork C27): flush edge-to-edge panel column (320px, border-s
// border-divider, bg-surface-1) with no floating card chrome / border-radius / shadow; inner section hairlines stay.
const PANEL_CHROME = undefined;
const sectionHeight = (_count, fallback = '24rem') => ({ maxContentHeight: fallback }); // gt with ht false
const sectionToggles = headerHosted ? 'hover' : 'always'; // web-live-482626c0a9 c78a6fb39-C2kdf7MW.js#Ul: P = s > 1 ? "hover" : "none"
// shared-52 nk: a folder's display name (AT si = `Tn(oe[0]) || oe[0]` for one selected folder).
const folderName = folder => {
  const trimmed = folder.replace(/[\\/]$/, '');
  const at = Math.max(trimmed.lastIndexOf('/'), trimmed.lastIndexOf('\\'));
  return at === -1 ? trimmed : trimmed.slice(at + 1);
};
const noCall = async () => [];
// w13-close-cowork-ui (coworkui-panel-04): AT takes `onRevealStep: F, canRevealStep: I` from its caller and hands the Context
// section `Bt = F && (e => { F(e), Rt() })` with `canRevealStep: I`. A Context row's step is the transcript item that made it
// (cowork-context-model.mjs ids: the item id, or `<item id>:<path>` for a memory file change), found by the row's
// data-transcript-item-id; a row whose item is not on screen (a collapsed tool group) can't be revealed and opens its file.
export function coworkStepRow(root, stepId) {
  if (!root?.querySelector || typeof stepId !== 'string' || !stepId) return null;
  const find = id => root.querySelector(`.transcript [data-transcript-item-id="${CSS.escape(id)}"]`);
  const path = stepId.indexOf(':/'), colon = path > 0 ? path : stepId.indexOf(':');
  return find(stepId) ?? (colon > 0 ? find(stepId.slice(0, colon)) : null);
}
/** Scroll a Context row's step into view and focus it (as the plan review's "Open plan" does). True when it was found. */
export function revealCoworkStep(root, stepId) {
  const row = coworkStepRow(root, stepId);
  if (!row) return false;
  row.scrollIntoView({ block: 'start' });
  if (!row.hasAttribute('tabindex')) row.setAttribute('tabindex', '-1');
  row.focus({ preventScroll: true });
  return true;
}
// cowork-n-02 (fix2): a Context row's step can sit folded inside a collapsed tool group (only the group's head row, the
// group's first member id, is on screen). The step is then revealed through its group: the group row is expanded (its
// own disclosure button), scrolled to and focused, and once the members are drawn the step row itself is revealed.
// (Official xE Zo opens the row's own detail drawer for skill / MCP / web search rows; the host has none — boundary.)
/** True when the step's row is drawn but sits under a `hidden` ancestor (a tool group folded again after it was open). */
export function coworkStepHidden(root, stepId) {
  const row = coworkStepRow(root, stepId);
  return !!row?.closest?.('[hidden]');
}
const stepBaseId = stepId => { const path = stepId.indexOf(':/'), colon = path > 0 ? path : stepId.indexOf(':'); return colon > 0 ? stepId.slice(0, colon) : stepId; };
export function coworkStepGroupHead(items, stepId) {
  if (!Array.isArray(items) || typeof stepId !== 'string' || !stepId) return null;
  const base = stepBaseId(stepId);
  for (const row of groupFileTools(items)) {
    const members = Array.isArray(row?.toolGroup) ? row.toolGroup : null;
    if (members?.some(member => member?.id === stepId || member?.id === base)) return members[0]?.id ?? row.id ?? null;
  }
  return null;
}
/**
 * Unfold the collapsed tool group that holds `stepId` and reveal the step (`reveal(stepId)`). The group's head row (the
 * group's first displayed member, `data-tool-group`) is tried first when `head` names it; every other collapsed group is
 * opened in turn (its own disclosure button, flushed synchronously) and folded back when the step is not in it.
 * True when the step was revealed.
 */
export function revealFoldedCoworkStep(root, stepId, { reveal, find = coworkStepRow, head = null, flush = run => run() } = {}) {
  if (!root?.querySelectorAll || typeof stepId !== 'string' || !stepId || typeof reveal !== 'function') return false;
  const groups = [...root.querySelectorAll('.transcript [data-tool-group]')];
  const first = head ? groups.filter(group => group.getAttribute('data-tool-group') === head) : [];
  for (const group of [...first, ...groups.filter(group => !first.includes(group))]) {
    const trigger = group.querySelector('button[aria-expanded="false"]');
    if (!trigger) continue;
    flush(() => trigger.click());
    if (find(root, stepId)) { reveal(stepId); return true; }
    flush(() => trigger.click());
  }
  return false;
}
/**
 * The unfolded group grows the transcript after the reveal ran: the transcript's own resize handling (stick to bottom /
 * hold place) then moves the scroll back, leaving the revealed row off screen. Reveal it again once that layout has run
 * (two frames, and once more after a short settle), as long as the step row still holds the focus the reveal gave it.
 */
export function settleRevealedCoworkStep(stepId, reveal, { frame = typeof requestAnimationFrame === 'function' ? requestAnimationFrame : null,
  later = typeof setTimeout === 'function' ? setTimeout : null, focused = () => typeof document !== 'undefined'
    && [stepId, stepBaseId(stepId)].includes(document.activeElement?.getAttribute?.('data-transcript-item-id')), settleMs = 180 } = {}) {
  if (typeof reveal !== 'function') return;
  const again = () => { if (focused()) reveal(stepId); };
  frame?.(() => frame(again));
  later?.(again, settleMs);
}
const NO_ROWS = [];
const NO_STEPS = []; // a plan that is neither a list nor { plan: [...] }: one stable empty list, so the todos memo holds
const NO_GATES = {}; // GrowthBook / dynamic config answers for the sections: all off (R15)

// cc5a62f6f I (AT rg): `[flag, snap]` — snap() raises the flag for two animation frames (the section skips its
// open transition while it follows the panel's own expansion).
function useSeedSnap() {
  const [held, setHeld] = useState(false);
  useEffect(() => {
    if (!held) return;
    let inner = 0;
    const outer = requestAnimationFrame(() => { inner = requestAnimationFrame(() => setHeld(false)); });
    return () => { cancelAnimationFrame(outer); cancelAnimationFrame(inner); };
  }, [held]);
  return [held, () => setHeld(true)];
}

// AT's Progress expansion (readable :12240-12253): collapsed until the first todos arrive, then open unless they are
// all done; later, all-done collapses and new work reopens. (The conversation-change branch Et does not apply: the
// host keys the panel by session.)
function useProgressExpansion(todos, allDone) {
  const [open, setOpen] = useState(false);
  const [hadTodos, setHadTodos] = useState(false);
  const [disableTransition, snap] = useSeedSnap();
  if (todos.length > 0 && !hadTodos) {
    setHadTodos(true);
    if (!allDone !== open) { if (!disableTransition) snap(); setOpen(!allDone); }
  }
  const last = useRef(todos.length > 0 ? allDone : null);
  useEffect(() => {
    const previous = last.current;
    if (previous === null && todos.length === 0) return;
    last.current = allDone;
    if (previous === null) return;
    if (allDone && !previous) setOpen(false);
    else if (!allDone && previous && todos.length > 0) setOpen(true);
  }, [allDone, todos.length]);
  return { open, setOpen, disableTransition };
}

// AT's Outputs expansion (:11866 and :12228-12239): open from the start with several folders (or connected Office
// files, none here); then open once the session has outputs and close when they are gone. The transcript is hydrated
// (`Ui`), so the render-phase branch only records that outputs were seen.
function useOutputsExpansion(hasOutputs, multipleFolders) {
  const [open, setOpen] = useState(() => multipleFolders);
  const seen = useRef(false);
  useEffect(() => {
    if (hasOutputs && !seen.current) setOpen(true);
    else if (!hasOutputs && seen.current) setOpen(false);
    seen.current = hasOutputs;
  }, [hasOutputs]);
  return [open, setOpen];
}

/**
 * The Cowork session activity panel: AT's section order and conditions over this host's session.
 *   1 Runs (Ew)              `de && …` — the local scheduled task one of whose runs is this session
 *   2 Upcoming (eT)          always mounted; null without a future send_later trigger
 *   3 Progress (vT)          `hi = !m && (!u || fi || pi)`
 *   4 remote outputs (ST)    `Bn` — never: sessions are local (cwui-18)
 *   5 Outputs (xT)           `!Bn && gi`, `gi = !u || di`
 *   6 in-app browser (kb/Ab) `cr` — appFeatures.coworkBrowser, off here
 *   7 Claude in Chrome (hb)  always mounted; renders with browser activity
 *   8 Computer use (bb)      `Vn && …` — GrowthBook cowork_computer_use_side_panel_card; main.jsx turns it on
 *                            (COWORK_PANEL_GATES, E63 coworkui-panel-live-05 B, with E49 / E53)
 *   9 Context (TT)           `_i = !u || oi`
 *  10 extra section (yi)     `Ha(q) ? co()?.Section : null` — the runtime's own section (shared-6 Nv); none here
 * hideEmptySections (`u`) is false, so the emptyState branch (`Si = u && xi === 0`) never shows.
 */
// web-live-482626c0a9 c78a6fb39#el (Cowork C34): count visible output artifacts for the titlebar activity toggle badge.
export function coworkActivityOutputsCount({ items = [], cwd, sessionId, gates = NO_GATES }) {
  const data = coworkOutputsData({ items, cwd, sessionId, deliverables: itemDeliverables, gates, fileSystem: FileSystem });
  return (data.outputResourcesActivity?.length ?? 0) + (data.scratchpadResourceActivity?.length ?? 0) + (data.nonFileOutputs?.length ?? 0);
}

export function SourceCoworkProgress({ call = noCall, sessionId, plan, items = [], cwd, running, sessions, metadata, state,
  scheduledTasks, gates = NO_GATES, onOpenFile, onOpenSession, onOpenRoutine, onRevealStep, canRevealStep, overlay = false, onCloseOverlay, shown = true, filesOpen = false, filesPath = null, onCloseFile, isTranscriptLoading = false }) {
  const steps = Array.isArray(plan) ? plan : plan?.plan ?? NO_STEPS;
  const todos = useMemo(() => steps.map(step => ({ ...step, content: step.content ?? step.step, status: planStepStatus(step.status) })), [steps]);
  const allTodosCompleted = todos.length > 0 && todos.every(step => step.status === 'completed'); // Qi
  const progress = useProgressExpansion(todos, allTodosCompleted);

  // Outputs (xT) over cowork-outputs-model.mjs (w13-coworkui-outputs).
  const outputs = useMemo(() => coworkOutputsData({ items, cwd, sessionId, deliverables: itemDeliverables, gates, fileSystem: FileSystem }),
    [items, cwd, sessionId, gates]);
  const hasOutputs = outputs.outputResourcesActivity.length > 0 || outputs.scratchpadResourceActivity.length > 0
    || outputs.hasConnectedOfficeFiles || outputs.hasMultipleFolders || outputs.nonFileOutputs.length > 0 || outputs.hasWorkingDocuments; // di
  const [outputsOpen, setOutputsOpen] = useOutputsExpansion(hasOutputs, outputs.hasMultipleFolders);
  const [folderState, setFolderState] = useState({}); // Cn
  const [scratchpadOpen, setScratchpadOpen] = useState(false); // vn
  const [officeOpen, setOfficeOpen] = useState(true); // xn
  const [instructionsOpen, setInstructionsOpen] = useState(false); // On
  const folders = outputs.userSelectedFolders;
  const workingFolderTitle = folders.length === 1 ? folderName(folders[0]) || folders[0] : null; // si
  // ca: reveal the first selected folder (the bridge's showInFolder); without one, the official opens the outputs
  // folder through openLocalFile, which this bridge does not have.
  const handleOpenFolder = event => { event?.stopPropagation?.(); if (folders.length > 0) FileSystem.showInFolder(folders[0]); };
  // Ca (Sa(e, "outputs_v2")): the official opens the file in the panel's drawer; here the host's file viewer, which takes
  // a `{ path }` reference (main.jsx openFileRef). 4.16336.0 xE Vi starts with `ft(!1)` (setIsOverlayOpen(false)): under
  // 768px the overlay closes before the file opens (cowork-r4-02 / r4-03).
  // 4.16336.0 xE Mi / Vi: the drawer's file is the rows' `selectedPath` (Mi = the SELECT_FILE item's path while the
  // drawer is expanded), and a click on that same file closes it (`e.path === Mi` → CLEAR_SELECTED). Here the drawer is
  // the host's Files tile: `filesOpen` says it is shown, `filesPath` is the file it shows (its active tab, which follows
  // a switch inside the tile — cowork-r4-02), `onCloseFile` closes it. Without a reported path, the file this panel last
  // opened there stands in.
  const [openedPath, setOpenedPath] = useState(null);
  useEffect(() => { if (!filesOpen) setOpenedPath(null); }, [filesOpen]);
  const selectedFile = filesOpen ? (filesPath ?? openedPath) : null;
  const openActivityFile = ref => {
    if (!ref?.path) return;
    if (ref.path === selectedFile && typeof onCloseFile === 'function') { setOpenedPath(null); onCloseFile(); return; }
    setOpenedPath(ref.path);
    onOpenFile?.(ref);
  };
  // Qo = Zo(e, "outputs_v2"): Zo's first step is `ft(!1)` for every row — the narrow overlay closes also when the row is
  // the open file and the click only closes the drawer (cowork-r4-03).
  const handleOutputsActivityClick = activity => {
    if (!activity?.filePath) return;
    onCloseOverlay?.();
    openActivityFile({ path: activity.filePath });
  };

  // Progress (vT): AT passes `disableTodoCommentAttachment: o` (the read-only flag, false for a live session); this host
  // has no composer attachment store for a todo comment (source-cowork-progress-v3-adapters.jsx useTodoCommentAttachment),
  // so it keeps the official disabled branch (host difference: no "Comment on this item").

  // Context (TT) over cowork-context-model.mjs (w13-coworkui-context).
  const context = useMemo(() => coworkContextData({ items, cwd, sessionId }), [items, cwd, sessionId]);
  const [contextOpen, setContextOpen] = useState(true); // gn = !collapseEmptyContext
  // xE's Context row handlers also start with `ft(!1)`; a row that does nothing here leaves the overlay open.
  // cowork-n-02 (fix2): a step folded in a collapsed tool group is revealable; the reveal unfolds its group first.
  // A group folded again after it was open keeps its members mounted under `hidden` (source-tool-group stg-body): such a
  // row is found but not on screen, so it counts as folded too.
  const stepShown = id => canRevealStep(id) && !coworkStepHidden(typeof document === 'undefined' ? null : document, id);
  const canRevealContextStep = typeof canRevealStep === 'function' ? id => canRevealStep(id) || !!coworkStepGroupHead(items, id) : canRevealStep;
  const revealContextStep = typeof onRevealStep === 'function' ? id => {
    if (typeof canRevealStep !== 'function' || stepShown(id)) { onRevealStep(id); return; }
    if (revealFoldedCoworkStep(typeof document === 'undefined' ? null : document, id, { reveal: onRevealStep, find: (_root, step) => stepShown(step),
      head: coworkStepGroupHead(items, id), flush: flushSync })) settleRevealedCoworkStep(id, onRevealStep);
  } : onRevealStep;
  const handleContextActivityClick = activity => coworkContextActivityClick(activity, { onRevealStep: revealContextStep, canRevealStep: canRevealContextStep, onOpenFile: openActivityFile,
    onBeforeAction: () => onCloseOverlay?.(), folders, onOpenFolderInstructions: sessionId && folders.length > 0 ? () => setInstructionsOpen(true) : undefined });

  // Runs / Upcoming (Ew / eT) over cowork-runs-model.mjs (w13-coworkui-runs).
  // The local Cowork routines (electron/local-routines.mjs); `scheduledTasks` is a list the caller already loaded.
  const { tasks: loadedTasks } = useLocalRoutines(call, 'cowork');
  const tasks = scheduledTasks ?? loadedTasks;
  const rows = useMemo(() => (sessions && state ? coworkHomeState(sessions, metadata ?? {}, state).rows : NO_ROWS), [sessions, metadata, state]);
  const runs = useMemo(() => coworkRunsData({ tasks: tasks ?? [], sessionId, rows, metadata: metadata ?? {}, items }), [tasks, sessionId, rows, metadata, items]);
  const [runsOpen, setRunsOpen] = useState(true); // nn
  const [upcomingOpen, setUpcomingOpen] = useState(true); // an
  const routes = useRef(null);
  routes.current = { onOpenSession, onOpenRoutine };
  const routinesHost = useMemo(() => ({ navigate: href => {
    const route = coworkRunsRoute(href);
    if (route?.kind === 'session') routes.current.onOpenSession?.(route.id);
    else if (route?.kind === 'scheduled-task') routes.current.onOpenRoutine?.(route.id);
  }, pathname: '', search: '', bridge: undefined, models: [] }), []);

  // Claude in Chrome / Computer use (hb / bb) over source-cowork-live-adapters.jsx (w13-coworkui-panel-live).
  const isSessionActive = !!running; // Wr = isTurnLive ?? isSessionActive
  const activity = useMemo(() => coworkLiveActivity(items), [items]);
  // db (Ir / Lr): the latest Chrome action's official title (Dd) and the current domain (w13-close-rail-regen).
  const browserText = useCoworkBrowserActivityText(activity.resourceActivity);
  // sb (AT `n = sb(W)`, w13-close-cowork-ui panel-live-02): the newest Claude in Chrome result image.
  const browserScreenshot = useCoworkBrowserScreenshot(activity.resourceActivity);
  const live = coworkLiveSectionProps(activity, { sessionId, isSessionActive, panelShown: shown, browserText, browserScreenshot });
  // 4.16336.0 xE: `isBrowserToolRunning: ra` / `isComputerUseToolRunning: aa` are the inline pending flags (an mcp_tool
  // event of that server without mcpToolResult) — no linger, no session gate (cowork-r1-07).
  const isBrowserToolRunning = activity.isBrowserToolPending; // ra
  const isComputerUseToolRunning = activity.isComputerUseToolPending; // aa
  const computerUseCard = gates[COMPUTER_USE_CARD_GATE] === true; // Vn

  // AT returns a fragment: the aside (`...oT`, data-activity-peek-zone; "h-full flex-shrink-0" with ht false, then
  // "relative z-20"; no overflow-hidden in the desktop frame while shown; width aT) and, beside it, the folder
  // instructions dialog (`Yr && !Bn && J && kT`). (4.16336.0 has no file browser dialog: 3.6556.2 Bb is a removed root.)
  // U-05 overlay (4.16336.0 AT, the session body under 768px, shared-6 Cg): `ht = isViewportNarrow && isOverlayOpen`
  // draws the backdrop `as` ("absolute inset-0 z-10 bg-neutral-50/20", a click closes) and the aside's `ln` arm
  // ("absolute end-[var(--df-ceded-gutter,0px)] top-0 z-20 bg-surface-3", stacks:bg-surface-2, shown: "shadow-xl
  // border-s border-strong"), no overflow-hidden; its inner column takes `ht ? "pe-2" : …`.
  // 4.16336.0 xE gs = f(ps, ms, overlay arm | "relative z-20", …) with `...XT` = { "data-activity-peek-zone": "" }: no
  // cds-root and no data-density on the aside (cowork-r1-08; the frame root above it is already comfortable).
  // chat-cowork-1to1 r2 (cowork-r2-04): xE always returns the aside (`sc` is unconditional); `shown` is its `cn`. Closed, it
  // keeps its arm's classes plus `overflow-hidden` (`(!qe || !cn) && !ht && !Qt`, qe the desktop frame), width 0
  // (`cn || Jt ? YT : 0`), inert and aria-hidden (`!cn || void 0`); the overlay arm's shadow / border is `cn && …`. Docked
  // and shown it gives way to a viewer (`fs`: un = !ln && !Qt && !X && lt && !bt, no selected item here). The backdrop `as`
  // is `ht && !X` (narrow and the overlay open) with no attribute of its own.
  // chat-cowork-1to1 fix4（窄屏覆盖层）: at 760 px a file in the Files tile left the chat tile 175 px wide and the 320 px
  // overlay, anchored to the chat tile's end, lost its left half. 4.16336.0 lays the drawer over the chat there (d7
  // over_chat) and never shows the narrow overlay over it (xE Dn closes the drawer before opening the overlay; Vi / Zo
  // close the overlay before opening a file): r4h-glue-decisions coworkOverlayDrawerStep over the measured tiles row.
  const asideRef = useRef(null);
  const overlayDrawer = useRef({ overlay: false, filesOpen: false });
  useLayoutEffect(() => {
    const now = { overlay: overlay && shown, filesOpen };
    const before = overlayDrawer.current;
    overlayDrawer.current = now;
    const aside = asideRef.current;
    const overChat = drawerOverChat({ viewportWidth: aside?.ownerDocument?.defaultView?.innerWidth,
      containerWidth: aside?.closest('.tiles-container')?.clientWidth });
    const step = coworkOverlayDrawerStep({ before, now, overChat });
    if (step === 'close-files') onCloseFile?.();
    else if (step === 'close-overlay') onCloseOverlay?.();
  }, [overlay, shown, filesOpen]);
  // web-live-482626c0a9 c78a6fb39#Qc/#Tf & c51a27321#Pe (Cowork C27 / C40):
  // - Non-overlay docked panel is a flush 320px column (`relative z-20 h-full flex-shrink-0 border-s border-divider bg-surface-1`)
  //   reaching directly from below the 45px titlebar to the bottom with no outer gutter, border-radius, or card shadow.
  // - Narrow overlay (<768px) drops the nested floating card shell and only paints a dark backdrop (`bg-backdrop`) below 640px (`max-sm:block`).
  const asideClass = ['h-full flex-shrink-0 draggable-none', ...(overlay
    ? ['absolute end-0 top-0 bottom-0 z-20 flex flex-col', shown && 'border-s border-divider bg-surface-1 shadow-field-drop']
    : ['relative z-20', shown && 'border-s border-divider bg-surface-1']), !shown && 'overflow-hidden'].filter(Boolean).join(' ');
  return <>{overlay && shown && <div data-plain-cover="" data-testid="hub-panel-backdrop" className="absolute inset-0 z-10 hidden bg-backdrop draggable-none max-sm:block" onClick={() => onCloseOverlay?.()} aria-hidden="true" />}
    <aside ref={asideRef} data-testid="activity-panel" data-plain-cover="" {...(!overlay && shown ? { 'data-gives-way-to-viewer': '' } : null)} data-activity-peek-zone="" className={asideClass}
    style={{ width: shown ? PANEL_WIDTH : 0, maxWidth: overlay ? '100%' : undefined }} inert={!shown || undefined} aria-hidden={!shown || undefined} data-motion-rest={!shown ? '' : undefined} aria-label={t('Session activity panel')}>
    <div className="flex flex-col h-full" style={{ width: PANEL_WIDTH, maxWidth: overlay && shown ? '100%' : undefined }}>
      <div className="overflow-y-auto flex-1 min-h-0">
        <div className="flex flex-col pb-4">
          {/* web-live-482626c0a9 c78a6fb39-C2kdf7MW.js#Ul: always flatLayout + hover toggles */}
          <MergedContext.Provider value={true}><SectionToggleDisplayContext.Provider value={sectionToggles}>
            <LayoutContext.Provider value={flatLayout}><CdsTooltipProvider delay={300} closeDelay={150}>
              <RoutinesSharedHost.Provider value={routinesHost}><CoworkRunsHost.Provider value={runs.host}>
                {/* cowork-r2-09 (6.28899.6 ce5658dc8-Bq4Y0bZt.js#xh/#vh/#yh): loading skeleton while transcript loads */}
                {isTranscriptLoading && <Panel chrome={PANEL_CHROME} className="animate-placeholder-reveal" busy={true}>
                  {[60, 56, 52].map((width, index) => <div key={index} aria-hidden={index > 0 || undefined} className="p-3">
                    <CdsSkeleton width={width} height={14} className="my-[3px]" />
                  </div>)}
                </Panel>}
                <Panel chrome={PANEL_CHROME} shrinkSections={false} hidden={isTranscriptLoading}>
                  {runs.scheduledTaskId && <RunsSection scheduledTaskId={runs.scheduledTaskId} currentSessionId={sessionId}
                    isExpanded={runsOpen} onToggle={() => setRunsOpen(!runsOpen)} />}
                  <UpcomingSection triggers={runs.triggers} isExpanded={upcomingOpen} onToggle={() => setUpcomingOpen(!upcomingOpen)} />
                  <ProgressSection todos={todos} allTodosCompleted={allTodosCompleted} isExpanded={progress.open} setIsExpanded={progress.setOpen}
                    disableTransition={progress.disableTransition} headerHostedToggle={headerHosted} conversationUuid={sessionId}
                    sessionId={sessionId} isSessionActive={isSessionActive} disableTodoCommentAttachment
                    {...sectionHeight(todos.length, todos.length > 0 ? '24rem' : '12rem')} />
                  <OutputsSection {...outputs} workingFolderTitle={workingFolderTitle} headerHostedToggle={headerHosted}
                    isArtifactsExpanded={outputsOpen} setIsArtifactsExpanded={setOutputsOpen} artifactsSeedSnap={false}
                    conversationUuid={sessionId} sessionId={sessionId}
                    handleOpenFolder={handleOpenFolder} setIsFolderInstructionsModalOpen={setInstructionsOpen}
                    handleOutputsActivityClick={handleOutputsActivityClick} panelShown={shown} selectedPath={selectedFile}
                    isFolderExpanded={(folder, index) => coworkFolderExpanded(folderState, folder, index)}
                    toggleFolder={(folder, index) => setFolderState(value => toggleCoworkFolder(value, folder, index))}
                    isScratchpadExpanded={scratchpadOpen} setIsScratchpadExpanded={setScratchpadOpen}
                    isOfficeFilesExpanded={officeOpen} setIsOfficeFilesExpanded={setOfficeOpen}
                    handleOpenWorkingDocument={() => {}} handleOpenWorkingDocDraft={() => {}} isTranscriptHydrated watercolorHeld={false}
                    {...sectionHeight(0)} />
                  <BrowserSection key={`browser-${sessionId}`} {...live.browser} isBrowserToolRunning={isBrowserToolRunning} />
                  {computerUseCard && <ComputerUseSection key={`cu-${sessionId}`} {...live.computerUse}
                    activityKey={undefined} isComputerUseToolRunning={isComputerUseToolRunning} />}
                  <ContextSection {...context} isContextExpanded={contextOpen} setIsContextExpanded={setContextOpen} contextSeedSnap={false}
                    conversationUuid={sessionId} headerHostedToggle={headerHosted} onRevealStep={revealContextStep} canRevealStep={canRevealContextStep}
                    handleContextActivityClick={handleContextActivityClick} selectedPath={selectedFile} />
                </Panel>
              </CoworkRunsHost.Provider></RoutinesSharedHost.Provider>
            </CdsTooltipProvider></LayoutContext.Provider>
          </SectionToggleDisplayContext.Provider></MergedContext.Provider>
        </div>
      </div>
    </div>
  </aside>
    {folders.length > 0 && sessionId && <FolderInstructionsDialog isOpen={instructionsOpen} setIsOpen={setInstructionsOpen}
      folderPath={folders[0]} sessionId={sessionId} />}
  </>;
}

// w13-coworkui-placeholder (cwui-09): 3.6556.2 has no "in development" page (no chunk or en-US.json carries the old
// placeholder copy); the Cowork home is always the official home, and an unavailable Cowork answers with the
// official availability reason when a task starts (electron/cowork-runtime/engine-policy.mjs, w13-coworkfn-engine).
