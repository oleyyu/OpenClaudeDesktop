// Pure model and reactive mode store for long-press multi-select in the left sidebar.
// Works uniformly across Code ("code:<id>"), Cowork ("cowork:<id>"), and Chat ("chat:<id>") rows.

export const LONG_PRESS_MS = 420;
export const LONG_PRESS_MOVE_TOLERANCE = 6;
export const SESSION_ROW_KEY_RE = /^(code|cowork|chat):(.+)$/;

const INTERACTIVE_SUBTARGET_SELECTOR = [
  "[data-row-controls]",
  "[data-row-action]",
  '[aria-haspopup="menu"]',
  "input",
  "textarea",
  "select",
  '[contenteditable]:not([contenteditable="false"])',
].join(", ");

/** Parse a sidebar row's data-row-key into { kind, id }, or null for non-conversation rows. */
export function parseSessionRowKey(rowKey) {
  if (typeof rowKey !== "string") return null;
  const match = SESSION_ROW_KEY_RE.exec(rowKey);
  return match ? { kind: match[1], id: match[2] } : null;
}

/** Extract unique conversation session IDs from a Set/Iterable of row keys. */
export function extractSelectedSessionIds(selectedKeys) {
  const ids = [];
  const seen = new Set();
  for (const key of selectedKeys ?? []) {
    const parsed = parseSessionRowKey(key);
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
  const row = target.closest("[data-row-key]");
  if (!row || !aside.contains(row)) return null;
  const rowKey = row.getAttribute("data-row-key") ?? "";
  const parsed = parseSessionRowKey(rowKey);
  if (!parsed) return null;
  return { element: row, rowKey, kind: parsed.kind, id: parsed.id };
}

/** Collect visible selectable conversation row keys in DOM order inside `aside`. */
export function collectVisibleRowKeys(aside) {
  if (!aside || typeof aside.querySelectorAll !== "function") return [];
  const keys = [];
  const seen = new Set();
  for (const node of aside.querySelectorAll("[data-row-key]")) {
    if ("offsetParent" in node && node.offsetParent === null) continue;
    const rowKey = node.getAttribute("data-row-key") ?? "";
    if (!parseSessionRowKey(rowKey) || seen.has(rowKey)) continue;
    seen.add(rowKey);
    keys.push(rowKey);
  }
  return keys;
}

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

/** Whether a session row represents a remote Antigravity Cloud session. */
export function isCloudSession(session) {
  return !!(session && (session.isCloud === true || String(session.id || "").startsWith("cloud:")));
}

/** Compute available bulk actions and targets for the currently selected conversation IDs. */
export function computeBulkBarState({
  selectedIds = [],
  sessionsById = new Map(),
  sessionMetadata = {},
  mode = "code",
  isPinned = null,
  isUnread = null,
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
  const unreadOf = (session) => (typeof isUnread === "function" ? !!isUnread(session.id) : sessionMetadata[session.id]?.unread === true || session.isUnread === true);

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

  // Cloud sessions do not have local archive state; never send cloud:* rows into local archive/unarchive RPCs.
  const isArchivable = (session) => !isCloudSession(session) && (mode === "code" || sessionMetadata[session.id]?.surface !== "chat");
  const archivableSelected = selectedSessions.filter(isArchivable);
  const archived = archivableSelected.filter(archivedOf);
  const activeArchivable = archivableSelected.filter((session) => !archivedOf(session));
  const archiveAction = archivableSelected.length === 0 ? null
    : archived.length === archivableSelected.length
      ? { action: "unarchive", targets: archived }
      : activeArchivable.length > 0
        ? { action: "archive", targets: activeArchivable }
        : null;

  const deleteAction = count > 0
    ? {
        action: "delete",
        targets: selectedSessions,
        allCloud: selectedSessions.every(isCloudSession),
        hasCloud: selectedSessions.some(isCloudSession),
      }
    : null;

  return {
    count,
    selectedSessions,
    pinAction,
    readAction,
    archiveAction,
    deleteAction,
  };
}
