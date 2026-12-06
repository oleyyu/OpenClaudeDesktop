// Pure model and reactive stores for long-press multi-select in the left sidebar (v0.2).
// Works uniformly across v0.2's native sidebar rows (data-source-session-id / data-row-key)
// in Code, Cowork, and Chat modes, as well as prefixed row keys ("code:<id>", "cowork:<id>", "chat:<id>").

import {
  clearSelection,
  createSelection,
  pruneSelection,
  selectRange as rangeSelect,
  setSelection,
  toggleSelection,
} from "./sidebar-selection.mjs";

export const LONG_PRESS_MS = 420;
export const LONG_PRESS_MOVE_TOLERANCE = 6;
export const SESSION_ROW_KEY_RE = /^(code|cowork|chat):(.+)$/;
export const NON_SESSION_ROW_KEY_RE = /^(routine|epitaxy-project|scheduled-task|project|label|section|group|nav):/;

const INTERACTIVE_SUBTARGET_SELECTOR = [
  "[data-row-controls]",
  "[data-row-action]",
  '[aria-haspopup="menu"]',
  "input",
  "textarea",
  "select",
  '[contenteditable]:not([contenteditable="false"])',
].join(", ");

/**
 * Parse a sidebar row's data-row-key into { kind, id }, or null for non-conversation rows.
 * Supports both prefixed keys ("code:<id>", "cowork:<id>", "chat:<id>") and v0.2's raw session IDs.
 */
export function parseSessionRowKey(rowKey, defaultKind = "code") {
  if (typeof rowKey !== "string") return null;
  const trimmed = rowKey.trim();
  if (!trimmed) return null;
  const match = SESSION_ROW_KEY_RE.exec(trimmed);
  if (match) return { kind: match[1], id: match[2] };
  if (NON_SESSION_ROW_KEY_RE.test(trimmed)) return null;
  return { kind: defaultKind, id: trimmed };
}

/** Extract unique conversation session IDs from a Set/Iterable of row keys. */
export function extractSelectedSessionIds(selectedKeys, defaultKind = "code") {
  const ids = [];
  const seen = new Set();
  for (const key of selectedKeys ?? []) {
    const parsed = parseSessionRowKey(key, defaultKind);
    if (!parsed || seen.has(parsed.id)) continue;
    seen.add(parsed.id);
    ids.push(parsed.id);
  }
  return ids;
}

/** Whether a pointer/click target belongs to a row's secondary control (e.g., "..." button or rename input). */
export function isInteractiveRowSubtarget(target) {
  return !!(target && typeof target.closest === "function" && target.closest(INTERACTIVE_SUBTARGET_SELECTOR));
}

/** Locate the closest selectable conversation row element within `aside` for an event target. */
export function findSelectableRow(target, aside) {
  if (!target || typeof target.closest !== "function" || !aside) return null;
  const row = target.closest("[data-source-session-id], [data-row-key]");
  if (!row || !aside.contains(row)) return null;
  if (row.getAttribute("data-routine-id")) return null;
  const surface = aside.getAttribute?.("data-surface") || "code";
  const sourceId = row.getAttribute("data-source-session-id");
  const rowKey = row.getAttribute("data-row-key") ?? sourceId ?? "";
  if (sourceId) {
    return { element: row, rowKey: rowKey || sourceId, kind: surface, id: sourceId };
  }
  const parsed = parseSessionRowKey(rowKey, surface);
  if (!parsed) return null;
  return { element: row, rowKey, kind: parsed.kind, id: parsed.id };
}

/** Collect visible selectable conversation row keys in DOM order inside `aside`. */
export function collectVisibleRowKeys(aside) {
  if (!aside || typeof aside.querySelectorAll !== "function") return [];
  const keys = [];
  const seen = new Set();
  const surface = aside.getAttribute?.("data-surface") || "code";
  for (const node of aside.querySelectorAll("[data-source-session-id], [data-row-key]")) {
    if ("offsetParent" in node && node.offsetParent === null) continue;
    if (node.getAttribute("data-routine-id")) continue;
    const sourceId = node.getAttribute("data-source-session-id");
    const rowKey = node.getAttribute("data-row-key") ?? sourceId ?? "";
    if (!sourceId && !parseSessionRowKey(rowKey, surface)) continue;
    if (!rowKey || seen.has(rowKey)) continue;
    seen.add(rowKey);
    keys.push(rowKey);
  }
  return keys;
}

/** External selection store backed by v0.2's pure sidebar-selection.mjs helpers. */
export function createLongPressSelectionStore() {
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
      setState((prev) => rangeSelect(prev, anchor, target, orderedKeys, domain)),
    replace: (keys, domain = "") => {
      const list = [...(keys ?? [])];
      const next = setSelection(state, list, domain);
      setState({ ...next, anchorKey: list[0] ?? null });
    },
    prune: (existingKeys) => setState((prev) => pruneSelection(prev, existingKeys)),
    clear: () => setState((prev) => clearSelection(prev)),
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

export const longPressSelectionStore = createLongPressSelectionStore();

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
