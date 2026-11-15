// port-v02 (0.3 → 0.2, 0.3 session-operation-toast.mjs, W14-code r3 css3-operation-status-band): Code mode draws no
// session-action strip. The official 2.42304.0 desktop has none either (its en-US.json carries no "Conversation
// compacted", "Session forked", "Compacting conversation…" or "Reviewing code…"): compaction in progress is the working
// line's "Compacting session…", a review is the transcript's review turn and findings card, a fork is caec4a2d4 lr's
// 400 ms-delayed info toast "Forking session…" (VT/e+bRysY). What the strip still carried that nothing else shows — a
// session action that failed, or that the core never confirmed — becomes a toast (a failure: danger). Chat keeps the strip.
import { cleanErrorReason, ACTION_ERROR_COPY } from './action-error-model.mjs';

// caec4a2d4 `Xn = 400`: the delay before the fork info toast.
export const FORK_TOAST_DELAY_MS = 400;

// session-operations.cjs completeTurn: an interrupted turn ends its task with 'Task stopped.' — the user's own Stop,
// which the transcript already shows; no toast for it.
export const OPERATION_STOPPED = 'Task stopped.';

// A failed fork or compact is the official addError copy, the core's own error only in the log — caec4a2d4 fork
// onError `s ?? formatMessage("Couldn’t fork this session.", nGtjMsYWZD)`, c6b8adeaf no() "Couldn’t start compacting."
// (j49tT4QevF). A review has no official failure toast, so it keeps the core's text or the fallback.
export const COMPACT_FAILED = 'Couldn’t start compacting.';
export const OPERATION_FAILURE_COPY = Object.freeze({ fork: ACTION_ERROR_COPY.fork, compact: COMPACT_FAILED });

/** The toast an operation event asks for, or null: { message, variant, dismiss, log } (dismiss: clear the operation
 * from state; an unconfirmed one keeps its lock until the core answers, so it stays; log: the raw reason an official
 * copy replaced). `translate` turns the official copy into the shown text. */
export function operationFailureToast(operation, fallback, translate = (text) => text) {
  if (!operation || (operation.phase !== 'failed' && operation.phase !== 'unknown')) return null;
  if (operation.phase === 'failed' && operation.error === OPERATION_STOPPED) return { message: null, variant: null, dismiss: true };
  const reason = cleanErrorReason(operation.error || '');
  if (operation.phase === 'failed' && Object.hasOwn(OPERATION_FAILURE_COPY, operation.operation)) return { message: translate(OPERATION_FAILURE_COPY[operation.operation]), variant: 'danger', dismiss: true, log: reason || null };
  const message = reason || fallback;
  return operation.phase === 'failed' ? { message, variant: 'danger', dismiss: true } : { message, variant: 'warning', dismiss: false };
}

/** A failure the session-action call also threw is reported by that call's caller; the event must not toast the same
 * text a second time. */
export function operationFailureReported(operation, thrown) {
  return typeof thrown === 'string' && thrown !== '' && cleanErrorReason(operation?.error || '') === cleanErrorReason(thrown);
}

/** caec4a2d4 lr: the fork's info toast after FORK_TOAST_DELAY_MS, closed when the fork settles. Returns the stop. */
export function startForkingToast(toasts, label, { schedule = setTimeout, cancel = clearTimeout } = {}) {
  if (!toasts) return () => {};
  let id = null;
  const timer = schedule(() => { id = toasts.add(label, { variant: 'neutral', timeout: Infinity, dedupe: false }); }, FORK_TOAST_DELAY_MS);
  return () => { cancel(timer); if (id !== null) toasts.close(id); };
}
