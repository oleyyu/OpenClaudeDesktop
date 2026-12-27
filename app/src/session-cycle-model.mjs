// Session cycling (Go > Previous/Next Session, ⌘⇧[ / ⌘⇧], Ctrl+Tab / Ctrl+Shift+Tab, ⌥↑ / ⌥↓) over the 2.42304.0
// originals (R3-sidebar2, cov7-02). shared-16 qp (exported `G`) is a hook over the desktop's stores; its pieces are
// generated into generated/code-current/session-cycle-*.mjs and this module is the host form of the hook body:
//   - a(e, t, a) → step(): tm (the list) / the 50 ms repeat swallow (Wp) / the position step (sessionCycleStep, the
//     3.6556.2 Pg step arrow `m`, w10-ccres-cycle-step; 2.42304.0 qp `p`: from the last step's row by row key (zg → Rg
//     when its button left the DOM), else from the selected row, or 0 on a draft, skipping the aria-current="page" row
//     on a fresh step) / rm while the step lands in a folded group / the record {mode, button, rowKey, pos, at} / home
//     or open;
//   - s (keydown): Jp modifier keys reset the held sequence, am picks the chord (alt_arrow behind its gate), ze() and
//     Yp (the focus guard) end it, a consumed step preventDefaults (the caller does);
//   - c (keyup) / l (blur) end it; onCycleSession (the Go menu) is one fresh step;
//   - 3.6556.2 Pg adds a capture-phase window mousedown (`x`: `!e.ctrlKey&&!e.metaKey&&!e.altKey&&s(null)`): a click
//     without a modifier ends a held sequence (mousedown below; main.jsx adds the window listener with {capture: true}).
//     Pg's other addition, Ctrl+Tab cycling a pane's tab strip first, is behind the new GrowthBook gate _g()
//     (__gb__320800483, off here: R15/D29), so the chord keeps cycling sessions.
// Host differences: there is one session list (mode is recorded but every mode reads it); position 0 opens Home (r[c]
// push) unless Home already shows a draft (`f`), there is no draft parked in a split pane (openDraftInPane) and no
// telemetry (ni); the alt_arrow chord's GrowthBook gate (shared-16 Up: __gb__1817753866) reads the host table, where it
// is not listed (W14-code r4 gates-r4-09: E81 / E95 over D41 — 1817753866 is not in the desktop's 3P defaults Uon, so it
// is off and ⌥↑ / ⌥↓ do not cycle sessions, as on the 3P desktop).
// R4i-sidebar SI1: a folded bucket's rows stay in bC's `hidden` container (source-sidebar-sections.jsx BucketRows), so
// tm lists them and a step can enter a folded group: rm unfolds a drawsOpenRows one, the sidebar's yS the others.
import { sessionCycleRepeatMs, isCycleModifierKey, cycleBlockedByFocus, sessionCycleChord } from './generated/code-current/session-cycle-chords.mjs';
import { cycleExpandsGroupAttribute, cycleRowKey, expandCycleGroup, openCycleButton, rowAliasAttribute } from './generated/code-current/session-cycle-rows.mjs';
import { sessionCycleStep } from './generated/code-current/session-cycle-step.mjs';
import { hostGrowthBookFlag } from './host-growthbook.mjs';

 // Wp
// shared-16 Up() = D("__gb__1817753866") (3.6556.2 Tg: `function Tg(){return J("__gb__1817753866")}`). Uon (asar
// jPKPzV-P) has no entry for it, so the 3P desktop answers off; the host table does not list it (gates-r4-09, E81).
export const SESSION_CYCLE_ALT_ARROW = hostGrowthBookFlag("__gb__1817753866");

/** The host list tm walks (`.dframe-recents-by-mode [data-kind="<mode>"]` officially). */
export const SIDEBAR_CYCLE_LIST = ".source-sidebar .df-session-list";
export const V4_SIDEBAR_CYCLE_ROOT = "aside.dframe-sidebar .dframe-recents-by-mode";

// A Code row's main button carries data-selected itself (generated sidebar-row-view KT, as officially); the Home rows'
// host JSX keeps it on the row, so the row is read when the button has none.
const selectedOf = (button) => button.getAttribute("data-selected") ?? button.closest?.("[data-row-key]")?.getAttribute("data-selected") ?? null;

function isVisiblePane(node) {
  if (!node) return false;
  if (node.hasAttribute?.("hidden")) return false;
  if (node.style?.display === "none") return false;
  const inlineStyle = node.getAttribute?.("style");
  if (typeof inlineStyle === "string" && /(?:^|;)\s*display\s*:\s*none\b/i.test(inlineStyle)) return false;
  if (typeof globalThis.getComputedStyle === "function") {
    try {
      if (globalThis.getComputedStyle(node)?.display === "none") return false;
    } catch {}
  }
  return true;
}

function directKindPanes(container) {
  if (!container) return [];
  const children = container.children ? Array.from(container.children) : [];
  return children.filter((node) => typeof node?.getAttribute === "function" && node.getAttribute("data-kind"));
}

function resolveCycleList(root, mode) {
  if (!root?.querySelector) return null;
  const tryQuery = (selector, scope = root) => { try { return scope?.querySelector?.(selector) ?? null; } catch { return null; } };
  const tryQueryAll = (selector, scope = root) => { try { return typeof scope?.querySelectorAll === "function" ? Array.from(scope.querySelectorAll(selector)) : []; } catch { return []; } };

  const container = tryQuery(V4_SIDEBAR_CYCLE_ROOT) ?? tryQuery(".dframe-recents-by-mode");
  if (container) {
    const directPanes = directKindPanes(container);
    const effectiveMode = (typeof mode === "string" && mode) ? mode : (container.getAttribute?.("data-mode") || "");
    const findKind = (kind) => (
      directPanes.length > 0
        ? directPanes.find((node) => node.getAttribute("data-kind") === kind) ?? null
        : tryQuery(`[data-kind="${kind}"]`, container)
    );
    if (effectiveMode) {
      const direct = findKind(effectiveMode);
      if (isVisiblePane(direct)) return direct;
      if (effectiveMode === "chat") {
        const cowork = findKind("cowork");
        if (isVisiblePane(cowork)) return cowork;
      }
    }
    const visible = (directPanes.length > 0 ? directPanes : tryQueryAll("[data-kind]", container)).find(isVisiblePane);
    if (visible) return visible;
  }

  return tryQuery(SIDEBAR_CYCLE_LIST);
}

/** tm (shared-16) over the v4 sidebar (with legacy `.source-sidebar .df-session-list` fallback): {buttons, selectedIdx}; alias rows left out, focused first, else aria-current="page", else open. */
export function sidebarCycleButtons(root = globalThis.document, mode = null) {
  const list = resolveCycleList(root, mode);
  const rawButtons = list ? Array.from(list.querySelectorAll(`[data-row-main-button]:not([${rowAliasAttribute}])`)) : [];
  const buttons = rawButtons.filter((button) => {
    const hiddenAncestor = button.closest?.("[hidden]");
    if (!hiddenAncestor) return true;
    return !!button.closest?.(`[${cycleExpandsGroupAttribute}]`);
  });
  let selectedIdx = buttons.findIndex((button) => selectedOf(button) === "focused");
  if (selectedIdx === -1) selectedIdx = buttons.findIndex((button) => button.getAttribute("aria-current") === "page");
  if (selectedIdx === -1) selectedIdx = buttons.findIndex((button) => selectedOf(button) === "open");
  return { buttons, selectedIdx };
}

/**
 * qp over injected host access. rows(mode) → {buttons, selectedIdx} (tm); open(button) opens a row (default im, which
 * expands its group first and clicks it); home() opens the new-session page; atHome() is qp's `f` (Home shows a
 * new-session draft); blocked() is ze() (a modal layer or menu is open). keydown(event) returns whether the step was
 * consumed (the caller then preventDefaults); step(delta) is the Go menu's onCycleSession.
 */
export function createSessionCycler({
  rows = (c) => sidebarCycleButtons(globalThis.document, c), open = openCycleButton, home = () => {}, atHome = () => false, mode = () => "code",
  blocked = () => false, altArrow = SESSION_CYCLE_ALT_ARROW, now = () => performance.now(),
} = {}) {
  let last = null;
  // a: one step in `dir`; `repeat` is the key's auto-repeat.
  function cycle({ dir }, repeat = false) {
    const c = mode();
    const listed = rows(c).buttons.length;
    if (listed === 0) return false;
    const at = now();
    const held = last?.mode === c ? last : null;
    if (repeat && held && at - held.at < sessionCycleRepeatMs) return true;
    const draft = atHome() === true;
    const position = sessionCycleStep(held, c, draft, dir, rows);
    let [pos, button] = position();
    // rm expands the folded group the step landed in (flushSync) and the step is taken again over the new list. Host
    // guard: a group that stays folded (a sidebar that did not unfold it) ends the loop instead of spinning.
    for (let guard = listed + 1; button && guard > 0 && expandCycleGroup(button); guard -= 1) [pos, button] = position();
    last = { mode: c, button, rowKey: cycleRowKey(button), pos, at };
    if (!button && draft) return true;
    if (!button) { home(); return true; }
    button.scrollIntoView?.({ block: "nearest" });
    open(button);
    return true;
  }
  // s: the window keydown.
  function keydown(event) {
    if (isCycleModifierKey(event)) { if (!event.repeat) last = null; return false; }
    const chord = sessionCycleChord(event, altArrow);
    if (chord === null || event.defaultPrevented) { if (event.key !== "Shift") last = null; return false; }
    if (blocked() || cycleBlockedByFocus(event.target, chord.chord)) { last = null; return false; }
    return cycle(chord, event.repeat === true);
  }
  // c: releasing the modifier (or every modifier) ends a held sequence.
  function keyup(event) { if (isCycleModifierKey(event) || (!event.ctrlKey && !event.metaKey && !event.altKey)) last = null; }
  // Pg x: a capture-phase mousedown with no Ctrl/⌘/⌥ held ends the sequence.
  function mousedown(event) { if (!event.ctrlKey && !event.metaKey && !event.altKey) last = null; }
  // onCycleSession: one fresh step (none while a layer is open).
  function step(delta) {
    if (blocked()) return false;
    last = null;
    const consumed = cycle({ dir: delta, chord: "menu" }, false);
    last = null;
    return consumed;
  }
  return { cycle, keydown, keyup, mousedown, step, reset: () => { last = null; }, get last() { return last; } };
}
