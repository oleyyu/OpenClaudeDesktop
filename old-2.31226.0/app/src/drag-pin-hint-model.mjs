// 0.3 → 0.1 port: the Pinned section's one-time drag-pin coachmark state (0.3 source-drag-pin-hint.jsx; 3.6556.2
// shared-52 :4191-4193, persisted unit ["seenDragPinHint"]). Pure; source-drag-pin-hint.jsx draws the coachmark.
//   maybeShowDragPinHint: seenDragPinHint || collapsed || docked / narrow || drilled down ? unchanged : showDragPinHint = true
//     — asked by a menu pin (shared-11 Nw);
//   markDragPinHintSeen: seenDragPinHint = true, showDragPinHint = false — on the coachmark's close and on a drag pin.
// seenDragPinHint persists in localStorage; the shown flag lives for the window, as the official one.
export const SEEN_DRAG_PIN_HINT_KEY = "openclaude.sidebar.seenDragPinHint";

export function createDragPinHintStore({ storage = () => globalThis.localStorage } = {}) {
  const readSeen = () => { try { return storage()?.getItem(SEEN_DRAG_PIN_HINT_KEY) === "true"; } catch { return false; } };
  const writeSeen = () => { try { storage()?.setItem(SEEN_DRAG_PIN_HINT_KEY, "true"); } catch {} };
  let state = { seenDragPinHint: null, showDragPinHint: false };
  const listeners = new Set();
  const current = () => (state.seenDragPinHint === null ? (state = { ...state, seenDragPinHint: readSeen() }) : state);
  const set = (next) => {
    if (next === state) return;
    state = next;
    for (const listener of [...listeners]) listener();
  };
  return Object.freeze({
    getState: current,
    getShown: () => current().showDragPinHint,
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
    maybeShowDragPinHint({ collapsed = false, isCuDocked = false, isNarrowViewport = false, isRouteDrilldown = false } = {}) {
      const s = current();
      if (s.seenDragPinHint || collapsed || isCuDocked || isNarrowViewport || isRouteDrilldown) return;
      set({ ...s, showDragPinHint: true });
    },
    markDragPinHintSeen() {
      const s = current();
      if (s.seenDragPinHint && !s.showDragPinHint) return;
      writeSeen();
      set({ seenDragPinHint: true, showDragPinHint: false });
    },
    /** Tests only: forget the in-memory state. */
    reset() { set({ seenDragPinHint: null, showDragPinHint: false }); },
  });
}
export const dragPinHintStore = createDragPinHintStore();

/**
 * The sidebar facts shared-52 maybeShowDragPinHint reads (`e.collapsed || Hg(e) || e.isRouteDrilldown`, Hg = `e.isCuDocked
 * || e.isNarrowViewport`), from the host sidebar's props: collapsed (main.jsx effectiveCollapsed), narrowViewport (the
 * narrow media query, shared-52 setIsNarrowViewport), cuDocked (computer-use-dock-state, shared-52 setIsCuDocked).
 * isRouteDrilldown is set only by drawer routes (shared-52 m_ with a widthThresholdPx); the host has none.
 */
export function dragPinHintContext({ collapsed = false, narrowViewport = false, cuDocked = false, routeDrilldown = false } = {}) {
  return { collapsed: !!collapsed, isCuDocked: !!cuDocked, isNarrowViewport: !!narrowViewport, isRouteDrilldown: !!routeDrilldown };
}

/** rM.dragPinHint `{kind, select, code {sessions} cowork {tasks} other {chats}}` as one English source string each. */
export function dragPinHintText(kind, translate) {
  return translate(kind === "code" ? "Tip: you can drag sessions here to pin them" : kind === "cowork" ? "Tip: you can drag tasks here to pin them" : "Tip: you can drag chats here to pin them");
}
