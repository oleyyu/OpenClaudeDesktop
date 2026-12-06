// A Cowork session that can no longer take messages shows the ended notice in place of the composer (Cowork port of the
// 0.3 session states, ui-v3 src/source-cowork-session-states.jsx). 0.3 renders the 3.6556.2 slice; 0.1 draws the
// 2.31226.0 notice itself, c21f11e6d BD: `div[data-testid=cowork-session-ended-notice]` "flex flex-col gap-4 rounded-t-xl
// border-0.5 bg-surface-1 p-6 font-sans text-secondary sm:flex-row sm:items-center sm:justify-between" with the title
// (text-heading font-medium text-primary), the explanation (text-pretty), and Unarchive task (primary, busy while it runs)
// and New task (secondary next to Unarchive, else primary). The rule is cowork-session-states-model.mjs.
import React, { useState } from 'react';
import { SourceSettingsButton } from './source-settings-button.jsx';
import { coworkEndedNoticeCopy, coworkSessionEndedReason } from './cowork-session-states-model.mjs';
import { t } from '../electron/i18n/index.mjs';

export function SourceCoworkSessionEndedNotice({ reason, onRestore, onNewTask, onError }) {
  const [busy, setBusy] = useState(false);
  const copy = coworkEndedNoticeCopy(reason, { canRestore: !!onRestore });
  if (!copy) return null;
  const restore = async () => {
    if (!onRestore || busy) return;
    setBusy(true);
    try { await onRestore(); } catch (error) { onError?.(error); } finally { setBusy(false); }
  };
  return <div data-testid="cowork-session-ended-notice" role="status"
    className="flex flex-col gap-4 rounded-t-xl border-0.5 bg-surface-1 p-6 font-sans text-secondary sm:flex-row sm:items-center sm:justify-between">
    <div className="flex flex-col gap-1">
      <div className="text-heading font-medium text-primary">{t(copy.title)}</div>
      <div className="text-pretty">{t(copy.body)}</div>
    </div>
    <div className="flex items-center gap-3">
      {copy.restore && <SourceSettingsButton variant="primary" busy={busy} onClick={restore}>{t('Unarchive task')}</SourceSettingsButton>}
      <SourceSettingsButton variant={copy.restore ? 'secondary' : 'primary'} onClick={() => onNewTask?.()}>{t('New task')}</SourceSettingsButton>
    </div>
  </div>;
}

/** The composer slot of a Cowork session: the ended notice while it can't take messages, else `children`. `session` is
 * the Cowork session row (undefined outside Cowork, where the slot always renders `children`). */
export function SourceCoworkSessionStates({ session, status, onUnarchive, onNewTask, onError, children = null }) {
  const reason = coworkSessionEndedReason(session, status);
  if (!reason) return children;
  return <div className="px-2 md:px-0" data-cowork-session-ended={reason}>
    <SourceCoworkSessionEndedNotice key={session.id} reason={reason} onError={onError} onNewTask={onNewTask}
      onRestore={reason === 'archived' && onUnarchive ? () => onUnarchive(session) : undefined} />
  </div>;
}
