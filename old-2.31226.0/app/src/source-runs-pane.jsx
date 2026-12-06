// Native 0.1 Runs pane for scheduled routine sessions (zero src/generated/ imports).
import React, { useMemo } from 'react';
import { Icon } from './icons';
import { SourceSettingsButton } from './source-settings-button.jsx';
import { runsPaneModel, runsTaskIdName, runStatus } from './runs-pane-model.mjs';
import { t, tn } from '../electron/i18n/index.mjs';
import './source-runs-pane.css';

function formatRunTime(ms) {
  if (!Number.isFinite(ms) || ms <= 0) return '';
  try {
    return new Date(ms).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

export function SourceRunsPane({
  sessionId,
  rows = null,
  sessions = [],
  metadata = {},
  state = {},
  onOpenSession,
  onRunNow,
  onOpenRoutine,
  controls = null,
}) {
  const model = useMemo(
    () => runsPaneModel(sessionId, { rows, sessions, metadata, state }),
    [sessionId, rows, sessions, metadata, state],
  );
  const title = model.task?.displayName || (model.scheduledTaskId ? runsTaskIdName(model.scheduledTaskId) : t('Runs'));

  const renderRun = (entry) => {
    const status = runStatus(entry);
    const active = entry.sessionId === sessionId;
    return (
      <button
        key={entry.sessionId}
        type="button"
        className={`srp-row${active ? ' srp-row-active' : ''}`}
        data-run-status={status}
        onClick={() => onOpenSession?.(entry.sessionId)}
      >
        <span className={`srp-dot srp-dot-${status}`} aria-label={status} />
        <span className="srp-row-copy">
          <span className="srp-row-title">{entry.title || formatRunTime(entry.createdAt) || entry.sessionId}</span>
          <span className="srp-row-meta">{formatRunTime(entry.lastActivityAt ?? entry.createdAt)}</span>
        </span>
      </button>
    );
  };

  return (
    <aside className="source-file-panel detail-panel srp-pane" aria-label={t('Runs')} data-runs-pane={model.scheduledTaskId ?? ''}>
      <header className="source-pane-header srp-header">
        <div className="srp-head-title">
          <Icon name="Clock" size={14} className="srp-head-icon" />
          <span className="srp-title" title={title}>{title}</span>
        </div>
        <div className="srp-head-actions">
          {model.task && onRunNow && (
            <SourceSettingsButton size="sm" variant="secondary" onClick={() => onRunNow(model.task.id)}>
              {t('Run now')}
            </SourceSettingsButton>
          )}
          {model.task && onOpenRoutine && (
            <SourceSettingsButton size="sm" variant="ghost" onClick={() => onOpenRoutine(model.task.id)}>
              {t('Edit')}
            </SourceSettingsButton>
          )}
          {controls}
        </div>
      </header>
      <div className="srp-body">
        {model.loading ? (
          <div className="srp-empty">{t('Loading runs…')}</div>
        ) : model.runs.length === 0 ? (
          <div className="srp-empty">{t('No runs yet.')}</div>
        ) : (
          <>
            {model.running.length > 0 && (
              <div className="srp-group">
                <div className="srp-group-label">{t('Running')} · {model.running.length}</div>
                {model.running.map(renderRun)}
              </div>
            )}
            {model.completed.length > 0 && (
              <div className="srp-group">
                <div className="srp-group-label">{tn(model.completed.length, '{count} completed run', '{count} completed runs', { count: model.completed.length })}</div>
                {model.completed.map(renderRun)}
              </div>
            )}
          </>
        )}
      </div>
    </aside>
  );
}
