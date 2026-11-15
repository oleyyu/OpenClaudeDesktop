// A Cowork session that can no longer take messages (port of the 0.3 rule, ui-v3 src/source-cowork-session-states.jsx;
// official 2.42304.0 c21f11e6d BD "cowork-session-ended-notice" with zD and CoworkSessionView's reason). Pure: plain node
// imports it in tests; src/source-cowork-session-states.jsx renders the notice in place of the composer.
//
// Reasons: an archived local session is "archived" (it can be unarchived here, so the notice reads "This task is
// archived" with "Unarchive task" and a secondary "New task"); a session the runtime reports as failed (thread status
// systemError) is "failed" ("This task has ended" with "New task"). The read-only and organization / role reasons come
// from a claude.ai plan or admin policy; this host has no account, so they never occur.

/** The ended reason of a Cowork session row, or undefined while it can take messages. `liveStatus` is the thread's
 * latest thread/status/changed (newer than the status the list row was read with). */
export function coworkSessionEndedReason(session, liveStatus) {
  if (!session) return undefined;
  const current = liveStatus ?? session.status;
  const status = typeof current === 'string' ? current : current?.type;
  if (session.archived === true) return 'archived';
  return status === 'systemError' ? 'failed' : undefined;
}

/** The notice copy for a reason (English source strings; the component translates them). */
export function coworkEndedNoticeCopy(reason, { canRestore = false } = {}) {
  if (reason === 'archived') return {
    title: 'This task is archived',
    body: canRestore ? 'It can’t take new messages while archived. Unarchive it to keep working here, or start a new task.'
      : 'It can’t take new messages any more. Start a new task to continue.',
    restore: canRestore,
  };
  if (reason === 'failed') return { title: 'This task has ended', body: 'It can’t take new messages any more. Start a new task to continue.', restore: false };
  return null;
}
