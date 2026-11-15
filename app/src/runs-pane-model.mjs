// 0.3 → 0.2 port (code lane, fork A): the Runs pane of a local session a scheduled routine started, and the View
// options menu's Runs row. Logic as 0.3 src/runs-pane-model.mjs (3.6556.2 cccc2cf0a oA / sA, c73f45bc3 f_); the pane is
// drawn with 0.2's own pane chrome (source-runs-pane.jsx).
//
// The task of a session is read from its metadata (routine-runner.mjs writes sessionMetadata.scheduledTaskId when a
// Code run attaches) or its session record, else from the task whose runs name it; its runs are code-routine-model.mjs
// codeRoutineSessions over the local-routines list. A session keeps its task id after the task is deleted, so the
// runs its metadata names are still listed (the task itself then reads null).
import { codeRoutineSessions, codeScheduledTask } from './code-routine-model.mjs';

/** The session's scheduled task id, or null for a session no routine started. */
export function runsPaneTaskId(sessionId, { rows = [], sessions = [], metadata = {} } = {}) {
  if (!sessionId) return null;
  const own = metadata?.[sessionId]?.scheduledTaskId ?? (sessions ?? []).find((session) => session?.id === sessionId)?.scheduledTaskId;
  if (typeof own === 'string' && own) return own;
  const task = (rows ?? []).find((row) => (row?.runs ?? []).some((run) => run?.threadId === sessionId));
  return task?.id ?? null;
}

/** c73f45bc3 f_ (local): the View options menu lists Runs only for a session a routine started. */
export function sessionHasRuns(sessionId, { rows = [], sessions = [], metadata = {} } = {}) {
  return runsPaneTaskId(sessionId, { rows, sessions, metadata }) !== null;
}

// oA sA: newest first by lastActivityAt, else createdAt.
const newestFirst = (a, b) => (b.lastActivityAt ?? b.createdAt ?? 0) - (a.lastActivityAt ?? a.createdAt ?? 0);

/** oA: the task id, the task (null while the list loads or once it is deleted) and its runs, newest first, split into
 * running / completed. `rows` is the local-routines list (null while it loads). */
export function runsPaneModel(sessionId, { rows = null, sessions = [], metadata = {}, state = {} } = {}) {
  const list = Array.isArray(rows) ? rows : [];
  const scheduledTaskId = runsPaneTaskId(sessionId, { rows: list, sessions, metadata });
  if (!scheduledTaskId) return { scheduledTaskId: null, task: null, runs: [], running: [], completed: [] };
  const row = list.find((task) => task?.id === scheduledTaskId) ?? null;
  const store = codeRoutineSessions(row ? list : [...list, { id: scheduledTaskId, runs: [] }], { sessions, metadata, state });
  const runs = store.filter((entry) => entry.scheduledTaskId === scheduledTaskId).sort(newestFirst);
  return {
    scheduledTaskId,
    task: row ? codeScheduledTask(row) : null,
    loading: !Array.isArray(rows),
    runs,
    running: runs.filter((entry) => entry.isRunning),
    completed: runs.filter((entry) => !entry.isRunning),
  };
}

/** cA: "running", "failed" or "succeeded". */
export const runStatus = (entry) => (entry?.isRunning ? 'running' : entry?.error ? 'failed' : 'succeeded');

/** The task's name when it is gone: its id with dashes as spaces, first letter upper case (shared-2 DE). */
export function runsTaskIdName(id) {
  return String(id ?? '').replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase());
}
