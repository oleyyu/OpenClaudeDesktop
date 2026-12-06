// 0.3 → 0.2 port: the nested sessions question's store, copy and timing (pure; source-nested-sessions-confirm.jsx draws it).
// From 0.3 source-nested-sessions-confirm.jsx (3.6556.2 shared-20 PA / FA / IA, ca674e66a).
import { t } from "../electron/i18n/index.mjs";

// shared-20 MA: how long "all" waits for checkAll before it answers anyway.
export const NESTED_CHECK_DEADLINE_MS = 6000;

// shared-20 IA's descriptors (3.6556.2 messages-shared-20), formatted with the local catalog's react-intl.
export const NESTED_SESSIONS_MESSAGES = Object.freeze({
  archiveNamed: { id: "rRvonVlblb", defaultMessage: "“{sessionTitle}” has {count, plural, one {a nested session} other {# nested sessions}}. Archive only this one and {count, plural, one {it moves} other {they move}} to the top level." },
  deleteNamed: { id: "sRMUaFT32i", defaultMessage: "“{sessionTitle}” has {count, plural, one {a nested session} other {# nested sessions}}. Delete only this one and {count, plural, one {it moves} other {they move}} to the top level. This can’t be undone." },
  archiveUnnamed: { id: "RbpU5T0BsV", defaultMessage: "This session has {count, plural, one {a nested session} other {# nested sessions}}. Archive only this one and {count, plural, one {it moves} other {they move}} to the top level." },
  deleteUnnamed: { id: "ORGsUuPnMo", defaultMessage: "This session has {count, plural, one {a nested session} other {# nested sessions}}. Delete only this one and {count, plural, one {it moves} other {they move}} to the top level. This can’t be undone." },
  bound: { id: "wCLSAv7FiB", defaultMessage: "{count, plural, one {One of them depends on this session’s checkout} other {# of them depend on this session’s checkout}} and can’t stay on {count, plural, one {its} other {their}} own." },
  working: { id: "G1uB+fnj7o", defaultMessage: "{workingCount, plural, one {A nested session is still working and stops if you archive it too.} other {# nested sessions are still working and stop if you archive them too.}}" },
  // c48ea26ad X: a failed move to the top level calls the action off.
  deleteMoveFailed: { id: "3A4UmmpZB2", defaultMessage: "Couldn’t move {count, plural, one {a nested session} other {# nested sessions}} to the top level, so the session wasn’t deleted. Try again." },
  archiveMoveFailed: { id: "d8suG8Ad49", defaultMessage: "Couldn’t move {count, plural, one {a nested session} other {# nested sessions}} to the top level, so the session wasn’t archived. Try again." },
});

let queue = [];
let nextId = 0;
const listeners = new Set();
const emit = () => { for (const listener of [...listeners]) listener(); };
export const subscribeNestedSessions = (listener) => { listeners.add(listener); return () => listeners.delete(listener); };
const snapshot = () => queue[0] ?? null;


/** FA: open the question; resolves "only" | "all" | null. A newer request settles the open one with null. */
export function askNestedSessions({ action, sessionTitle, nestedCount, boundCount = 0, workingCount = 0, checkAll }) {
  return new Promise((resolve) => {
    const older = queue;
    queue = [{ id: nextId++, action, sessionTitle, nestedCount, boundCount, workingCount, checkAll: typeof checkAll === "function" ? checkAll : undefined, resolve }];
    emit();
    for (const entry of older) entry.resolve(null);
  });
}
/** The open request (tests). */
export const pendingNestedSessions = snapshot;
/** Answer the open request (tests and the dialog). */
export function settleNestedSessions(entry, answer) {
  if (!queue.includes(entry)) return;
  queue = queue.filter((item) => item !== entry);
  emit();
  entry.resolve(answer);
}

/** IA: the description, joined by spaces. `intl`: a react-intl formatter over the local catalog
 * (source-code-start-adapters.jsx createStartIntl; passed in, since that chunk is not plain-node loadable). */
export function nestedSessionsDescription({ action, sessionTitle, nestedCount: count, boundCount = 0, workingCount = 0 }, intl) {
  const remove = action === "delete", title = typeof sessionTitle === "string" ? sessionTitle.trim() : "";
  const values = { sessionTitle: title, count };
  const m = NESTED_SESSIONS_MESSAGES;
  const parts = [intl.formatMessage(title ? remove ? m.deleteNamed : m.archiveNamed : remove ? m.deleteUnnamed : m.archiveUnnamed, values)];
  if (boundCount > 0) parts.push(intl.formatMessage(m.bound, { count: boundCount }));
  if (!remove && workingCount > 0) parts.push(intl.formatMessage(m.working, { workingCount }));
  return parts.join(" ");
}

/** The footer's "all" label: "Archive 2 sessions" / "Archive all {count} sessions" (count = nested + 1). */
export function nestedSessionsAllLabel(action, total) {
  if (action === "delete") return total === 2 ? t("Delete {count} sessions", { count: total }) : t("Delete all {count} sessions", { count: total });
  return total === 2 ? t("Archive {count} sessions", { count: total }) : t("Archive all {count} sessions", { count: total });
}

/** shared-46 ID: `answer` once `promise` settles or at the deadline, whichever comes first; returns the cancel. */
export function settleAfterCheck(promise, { deadlineMs = NESTED_CHECK_DEADLINE_MS, answer, schedule = setTimeout, cancel = clearTimeout }) {
  let done = false;
  const finish = () => { if (done) return; done = true; cancel(timer); answer(); };
  const timer = schedule(finish, deadlineMs);
  Promise.resolve(promise).then(finish, finish);
  return () => { done = true; cancel(timer); };
}

