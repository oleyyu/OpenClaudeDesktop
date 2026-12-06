// Pure model and reactive stores for long-press multi-select in the left sidebar (v0.1 classic sidebar).
// Works uniformly across Code, Cowork, and Chat rows (both raw v0.1 session IDs and prefixed "<mode>:<id>" keys).

import {
  clearSelection,
  createSelection,
  selectRange as selectSelectionRange,
  toggleSelection,
} from "./sidebar-selection.mjs";

export const LONG_PRESS_MS = 420;
export const LONG_PRESS_MOVE_TOLERANCE = 6;
export const SESSION_ROW_KEY_RE = /^(code|cowork|chat):(.+)$/;
export const NON_SESSION_ROW_KEY_RE = /^(epitaxy-project|scheduled-task|project|label|routine|group):/i;

const INTERACTIVE_SUBTARGET_SELECTOR = [
  "[data-row-controls]",
  "[data-row-action]",
  ".df-family-handle",
  '[aria-haspopup="menu"]',
  "input",
  "textarea",
  "select",
  '[contenteditable]:not([contenteditable="false"])',
].join(", ");

const SELECTABLE_ROW_SELECTOR = "[data-source-session-id], [data-row-key]";

/** Parse a sidebar row's key into { kind, id }, or null for non-conversation rows. */
export function parseSessionRowKey(rowKey, { kind = "code" } = {}) {
  if (typeof rowKey !== "string") return null;
  const trimmed = rowKey.trim();
  if (!trimmed || trimmed === "__new-session-drag-source__") return null;
  const prefixed = SESSION_ROW_KEY_RE.exec(trimmed);
  if (prefixed) return { kind: prefixed[1], id: prefixed[2] };
  if (NON_SESSION_ROW_KEY_RE.test(trimmed)) return null;
  return { kind: kind || "code", id: trimmed };
}

/** Extract unique conversation session IDs from a Set/Iterable of row keys. */
export function extractSelectedSessionIds(selectedKeys, { kind = "code" } = {}) {
  const ids = [];
  const seen = new Set();
  for (const key of selectedKeys ?? []) {
    const parsed = parseSessionRowKey(key, { kind });
    if (!parsed || seen.has(parsed.id)) continue;
    seen.add(parsed.id);
    ids.push(parsed.id);
  }
  return ids;
}

/** Whether a pointer/click target belongs to a row's secondary control (e.g., "..." button, fold handle, or rename input). */
export function isInteractiveRowSubtarget(target) {
  return !!(target && typeof target.closest === "function" && target.closest(INTERACTIVE_SUBTARGET_SELECTOR));
}

function rowElementExcluded(row) {
  if (!row) return true;
  if (row.classList?.contains?.("source-session-rename")) return true;
  if (typeof row.hasAttribute === "function" && row.hasAttribute("data-alias")) return true;
  return false;
}

function surfaceOfAside(aside) {
  const surface = typeof aside?.getAttribute === "function" ? aside.getAttribute("data-surface") : "";
  return surface === "cowork" || surface === "chat" ? surface : "code";
}

/** Locate the closest selectable conversation row element within `aside` for an event target. */
export function findSelectableRow(target, aside) {
  if (!target || typeof target.closest !== "function" || !aside) return null;
  const row = target.closest(SELECTABLE_ROW_SELECTOR);
  if (!row || !aside.contains(row) || rowElementExcluded(row)) return null;
  const rowKey = row.getAttribute("data-row-key") ?? row.getAttribute("data-source-session-id") ?? "";
  const parsed = parseSessionRowKey(rowKey, { kind: surfaceOfAside(aside) });
  if (!parsed) return null;
  return { element: row, rowKey, kind: parsed.kind, id: parsed.id };
}

/** Collect visible selectable conversation row keys in DOM order inside `aside`. */
export function collectVisibleRowKeys(aside) {
  if (!aside || typeof aside.querySelectorAll !== "function") return [];
  const surface = surfaceOfAside(aside);
  const keys = [];
  const seen = new Set();
  for (const node of aside.querySelectorAll(SELECTABLE_ROW_SELECTOR)) {
    if ("offsetParent" in node && node.offsetParent === null) continue;
    if (rowElementExcluded(node)) continue;
    const rowKey = node.getAttribute("data-row-key") ?? node.getAttribute("data-source-session-id") ?? "";
    if (!parseSessionRowKey(rowKey, { kind: surface }) || seen.has(rowKey)) continue;
    seen.add(rowKey);
    keys.push(rowKey);
  }
  return keys;
}

/** Reactive external selection store backed by v0.1's immutable sidebar-selection model. */
export function createRowSelectionStore() {
  let state = createSelection();
  const listeners = new Set();
  const notify = () => {
    for (const listener of [...listeners]) {
      try { listener(state); } catch {}
    }
  };
  const setState = (patch) => {
    const next = typeof patch === "function" ? patch(state) : { ...state, ...patch };
    if (next === state) return;
    state = next;
    notify();
  };
  return {
    getState: () => state,
    setState,
    toggle: (key, domain = "") => setState((prev) => toggleSelection(prev, key, domain)),
    selectRange: (anchor, target, orderedKeys, domain = "") =>
      setState((prev) => selectSelectionRange(prev, anchor, target, orderedKeys, domain)),
    clear: () => setState((prev) => clearSelection(prev)),
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

export const sidebarRowSelectionStore = createRowSelectionStore();

/** Tiny external store tracking whether long-press multi-select mode is active. */
export function createLongPressMultiSelectStore() {
  let state = { active: false, mode: "" };
  const listeners = new Set();
  const notify = () => {
    for (const listener of [...listeners]) {
      try { listener(state); } catch {}
    }
  };
  return {
    getState: () => state,
    isActive: () => state.active,
    enter: (mode = "") => {
      if (state.active && state.mode === mode) return;
      state = { active: true, mode };
      notify();
    },
    exit: () => {
      if (!state.active && state.mode === "") return;
      state = { active: false, mode: "" };
      notify();
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

export const longPressMultiSelectStore = createLongPressMultiSelectStore();

/** Compute available bulk actions and targets for the currently selected conversation IDs. */
export function computeBulkBarState({
  selectedIds = [],
  sessionsById = new Map(),
  sessionMetadata = {},
  mode = "code",
  isPinned = null,
} = {}) {
  const selectedSessions = [];
  for (const id of selectedIds) {
    const session = sessionsById.get(id);
    if (!session || sessionMetadata[id]?.incognito) continue;
    selectedSessions.push(session);
  }
  const count = selectedSessions.length;
  const pinnedOf = (session) => (typeof isPinned === "function" ? !!isPinned(session.id) : !!sessionMetadata[session.id]?.pinned);
  const archivedOf = (session) => !!(sessionMetadata[session.id]?.archived ?? session.archived);
  const unreadOf = (session) => sessionMetadata[session.id]?.unread === true;

  const unpinned = selectedSessions.filter((session) => session.canPin !== false && !pinnedOf(session));
  const pinned = selectedSessions.filter((session) => session.canPin !== false && pinnedOf(session));
  const pinAction = count === 0 ? null
    : unpinned.length > 0 ? { action: "pin", targets: unpinned }
    : pinned.length > 0 ? { action: "unpin", targets: pinned }
    : null;

  const unread = selectedSessions.filter(unreadOf);
  const readAction = count === 0 ? null
    : unread.length > 0 ? { action: "mark-read", targets: unread }
    : { action: "mark-unread", targets: selectedSessions };

  const archived = selectedSessions.filter(archivedOf);
  const activeArchivable = selectedSessions.filter((session) => !archivedOf(session) && (mode === "code" || sessionMetadata[session.id]?.surface !== "chat"));
  const archiveAction = count === 0 ? null
    : archived.length === count && (mode === "code" || selectedSessions.some((session) => sessionMetadata[session.id]?.surface !== "chat"))
      ? { action: "unarchive", targets: archived }
      : activeArchivable.length > 0
        ? { action: "archive", targets: activeArchivable }
        : null;

  const deleteAction = count > 0 ? { action: "delete", targets: selectedSessions } : null;

  return {
    count,
    selectedSessions,
    pinAction,
    readAction,
    archiveAction,
    deleteAction,
  };
}
