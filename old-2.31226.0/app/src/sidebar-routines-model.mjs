// 0.3 → 0.2 port (code lane, fork A): the data behind the Code sidebar's Routines section. The logic follows 0.3
// src/sidebar-routines-model.mjs (3.6556.2 shared-21 NG / Q4 / v4 / T4 / o4); the section itself is drawn with the 0.2
// sidebar's own pieces (source-sidebar-routines.jsx). Pure functions; the run store rows are code-routine-model.mjs
// codeRoutineSessions over the local-routines list.
//
//   routineRunEntries(rows, ctx)  shared-21 NG: every routine run as { scheduledTaskId, isArchived, item } with the list
//                                 item shared-11 xC builds for a CCD session (liveStatus awaiting / running / idle,
//                                 hasError, isUnread …).
//   sidebarRoutineRows(rows, ctx) shared-21 v4 over the host's tasks: one row per Code routine — the enabled ones, plus a
//                                 disabled one while a run of it is live (JK's "group") — newest activity first, each with
//                                 its runs, the unread runs a Mark all as read may clear (o4 markableIds: unread and not
//                                 running) and the row's status mark (T4 / py: awaiting, error, running, ready).
//   routineRunTasks(entries)      sessionId → scheduledTaskId of every run (pw: a run is no Sessions row).
//   hasCodeRoutines(rows)         shared-52 Uh navHasCodeRoutinesByOrg: an enabled Code routine exists (Show › Routines).
import { codeRoutineSessions } from './code-routine-model.mjs';

const finite = (value) => Number.isFinite(value);
const timeMs = (value) => finite(value) ? value : typeof value === 'string' && finite(Date.parse(value)) ? Date.parse(value) : undefined;

export function routineRunEntries(rows, { sessions = [], metadata = {}, state = {} } = {}) {
  return codeRoutineSessions(rows, { sessions, metadata, state }).map((run) => {
    const pending = Array.isArray(run.pendingToolPermissions) ? run.pendingToolPermissions.length : 0;
    const liveStatus = pending > 0 ? 'awaiting' : run.isRunning ? 'running' : 'idle';
    const isUnread = metadata?.[run.sessionId]?.unread === true;
    const updatedAtMs = finite(run.lastActivityAt) ? run.lastActivityAt : finite(run.createdAt) ? run.createdAt : 0;
    const createdAtMs = finite(run.createdAt) ? run.createdAt : updatedAtMs;
    return {
      scheduledTaskId: run.scheduledTaskId,
      isArchived: run.isArchived === true,
      item: {
        ref: { kind: 'code', id: run.sessionId },
        title: run.title || null,
        updatedAtMs,
        createdAtMs,
        liveStatus,
        isRunning: liveStatus !== 'idle',
        isResponding: run.isRunning === true,
        hasPendingApproval: pending > 0,
        hasError: !!run.error,
        ...(run.error && { error: run.error }),
        pendingPermissions: +(liveStatus === 'awaiting'),
        hasCompleted: isUnread,
        isUnread,
        isStarred: false,
      },
    };
  });
}

/** shared-11 Xb over sessionMetadata: unread is the stored flag, explicit the stored explicitUnread. */
export function routineUnreadState(metadata) {
  const unreadIds = [], explicitUnreadIds = [];
  for (const [id, meta] of Object.entries(metadata ?? {})) {
    if (meta?.unread !== true) continue;
    unreadIds.push(id);
    if (meta.explicitUnread === true) explicitUnreadIds.push(id);
  }
  return { unreadIds, explicitUnreadIds };
}

/** T4 for one routine: awaiting (a run waits for an approval), error (the newest run failed and is unread), running
 * (a run is live), ready (a run finished unread), else null. */
export function routineRowMark(runs) {
  const list = Array.isArray(runs) ? runs : [];
  if (list.some((run) => run.liveStatus === 'awaiting')) return 'awaiting';
  const newest = list[0];
  if (newest && newest.hasError && newest.isUnread && !newest.isRunning) return 'error';
  if (list.some((run) => run.liveStatus === 'running')) return 'running';
  if (list.some((run) => run.isUnread && !run.isRunning)) return 'ready';
  return null;
}

/** _4: a routine's recency — its newest run's activity, its last run, else when it was created. */
function routineRecency(task, runs) {
  const best = Math.max(timeMs(task.lastRunAt) ?? -Infinity, runs[0]?.updatedAtMs || -Infinity);
  return Number.isFinite(best) ? best : timeMs(task.createdAt) ?? 0;
}

/** v4 over the local-routines rows and the run entries. Archived runs are kept out of the counts and the mark. */
export function sidebarRoutineRows(rows, entries = []) {
  const byTask = new Map();
  for (const entry of entries ?? []) {
    if (entry.isArchived) continue;
    if (!byTask.has(entry.scheduledTaskId)) byTask.set(entry.scheduledTaskId, []);
    byTask.get(entry.scheduledTaskId).push(entry.item);
  }
  const out = [];
  for (const task of Array.isArray(rows) ? rows : []) {
    if (!task || typeof task.id !== 'string') continue;
    if (task.kind !== undefined && task.kind !== 'code') continue;
    const runs = (byTask.get(task.id) ?? []).slice().sort((a, b) => b.updatedAtMs - a.updatedAtMs);
    const live = runs.some((run) => run.isRunning);
    if (task.enabled !== true && !live) continue;
    const unread = runs.filter((run) => run.isUnread);
    out.push({
      id: task.id,
      name: typeof task.name === 'string' && task.name.trim() ? task.name : null,
      enabled: task.enabled === true,
      runs,
      unreadCount: unread.length,
      markableIds: unread.filter((run) => run.liveStatus !== 'running').map((run) => run.ref.id),
      newestRunId: runs[0]?.ref.id ?? null,
      mark: routineRowMark(runs),
      errorLabel: runs[0]?.hasError ? runs[0].error ?? null : null,
      recencyMs: routineRecency(task, runs),
    });
  }
  return out.sort((a, b) => b.recencyMs - a.recencyMs);
}

/** pw: sessionId → scheduledTaskId of every run, so the Sessions list can leave runs to the Routines section. */
export function routineRunTasks(entries) {
  return new Map((entries ?? []).map((entry) => [entry.item.ref.id, entry.scheduledTaskId]));
}

/** The sessions minus the routine runs (only while the Routines section shows them). */
export function withoutRoutineRuns(sessions, runTasks) {
  if (!runTasks?.size || !Array.isArray(sessions)) return sessions;
  const kept = sessions.filter((session) => !runTasks.has(session?.id));
  return kept.length === sessions.length ? sessions : kept;
}

/** shared-52 Uh: an enabled Code routine exists. */
export function hasCodeRoutines(rows) {
  return (Array.isArray(rows) ? rows : []).some((task) => task?.enabled === true && (task.kind === undefined || task.kind === 'code'));
}

/** The routines section's own fold key and data-row-key prefix in the sidebar. */
export const ROUTINES_SECTION_KEY = 'routines';
export const routineRowKey = (id) => `routine:${id}`;
