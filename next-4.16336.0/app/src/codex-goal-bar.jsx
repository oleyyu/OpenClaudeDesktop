import React, { useState } from 'react';
import { t } from '../electron/i18n/index.mjs';
import { goalStatusLabel } from './goal-model.mjs';
import { CdsButton } from './cds-core.mjs';
import './codex-goal-bar.css';

export function CodexGoalBar({ goal, disabled, onAction, onEdit }) {
  const [busy, setBusy] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const active = goal.status === 'active';
  const run = async (action) => {
    if (disabled || busy) return;
    setBusy(true);
    try {
      await onAction(action);
    } finally {
      setBusy(false);
      setConfirmClear(false);
    }
  };
  return (
    <section className="codex-goal" aria-label={t('Goal')} data-state={goal.status}>
      <button
        className="codex-goal-text"
        type="button"
        aria-expanded={expanded}
        title={goal.objective}
        onClick={() => setExpanded(!expanded)}
      >
        <strong aria-live="polite">{goalStatusLabel(goal.status, goal)}</strong>
        <span>{goal.objective}</span>
      </button>
      <div className="codex-goal-actions">
        {confirmClear ? (
          <>
            <CdsButton size="sm" variant="ghost" disabled={busy} onClick={() => setConfirmClear(false)}>
              {t('Cancel')}
            </CdsButton>
            <CdsButton size="sm" variant="secondary" disabled={disabled || busy} onClick={() => run('clear')}>
              {t('Clear goal')}
            </CdsButton>
          </>
        ) : (
          <>
            {goal.status !== 'complete' && (
              <CdsButton
                size="sm"
                variant="secondary"
                disabled={disabled || busy}
                onClick={() => run(active ? 'pause' : 'resume')}
              >
                {active ? t('Pause') : t('Resume')}
              </CdsButton>
            )}
            <CdsButton size="sm" variant="ghost" disabled={disabled || busy} onClick={onEdit}>
              {t('Edit')}
            </CdsButton>
            <CdsButton size="sm" variant="ghost" disabled={disabled || busy} onClick={() => setConfirmClear(true)}>
              {t('Clear')}
            </CdsButton>
          </>
        )}
      </div>
    </section>
  );
}
