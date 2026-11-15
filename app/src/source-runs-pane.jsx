// 0.3 → 0.2 port (code lane, fork A): the Runs pane of a local session a scheduled routine started — the routine's
// name and schedule with a Details link to its Routines page, then its runs (Running, Completed), newest first, each
// opening its session with this pane. Logic as 0.3 src/source-runs-pane.jsx (3.6556.2 cccc2cf0a Xk → oA / uA / dA /
// fA / cA → mA / gA / _A / vA / bA); the look is 0.2's: the host pane chrome (.source-file-panel with its
// .source-pane-header, like Background tasks), 0.2's Icon glyphs and CSS tokens in source-runs-pane.css, and the values
// the 2.42304.0 Routines page itself uses — the schedule text (c511d59b8), the run status icons (c10bdd6e8), the empty
// state (cc0a875c8), relative times (shared-2 LC) and the minute clock (shared-156 OB).
import React from 'react';
import { r as scheduleText } from './generated/code-routines/c511d59b8-Bagcxfmb.mjs';
import { e as RUN_STATUS } from './generated/code-routines/c10bdd6e8-Dsd2w7_R.mjs';
import { f as EmptyState } from './generated/code-routines/cc0a875c8-DJjH3aQ_.mjs';
import { LC as relativeTime, NE as taskDisplayName } from './generated/routines-shared/shared-2-Cb74JByF.mjs';
import { OB as useMinuteClock } from './generated/routines-shared/shared-156-Bikz018e.mjs';
import { CdsPulse } from './generated/view-tabs/shared-frame-BfjMqbuN.js';
import { Icon } from './icons.jsx';
import { useIntl } from './source-routines-shared-adapters.jsx';
import { useCodeRoutineRows } from './source-sidebar-routines.jsx';
import { runStatus, runsPaneModel, runsTaskIdName } from './runs-pane-model.mjs';
import './source-runs-pane.css';
import { t } from '../electron/i18n/index.mjs';

// gA: the run's status glyph (a pulse while it runs).
function RunStatusIcon({ status }) {
  if (status === 'running') return <CdsPulse />;
  const { icon, className } = RUN_STATUS[status] ?? RUN_STATUS.succeeded;
  return <Icon name={icon} size={12} className={className} {...(status === 'failed' ? { role: 'img', 'aria-label': t('Failed'), 'aria-hidden': undefined } : {})} />;
}

// _A.
const runStatusText = (status) => status === 'running' ? t('Running') : status === 'failed' ? t('Failed')
  : status === 'cancelled' ? t('Cancelled') : t('Completed');

// cA → mA: a run row. ⌘/Ctrl-click and ⌥-click go to onOpen with the event (new window / split view in main.jsx).
export function RunRow({ run, isCurrent, onOpen }) {
  const intl = useIntl();
  const now = useMinuteClock();
  const at = run.createdAt ?? run.lastActivityAt ?? now;
  const status = runStatus(run);
  return <li className="srp-run-item">
    <button type="button" className="srp-run" aria-current={isCurrent ? 'page' : undefined} data-status={status}
      title={run.error && status === 'failed' ? run.error : undefined}
      onClick={(event) => onOpen?.(run.sessionId, event)}>
      <span className="srp-run-icon" aria-hidden={status === 'failed' ? undefined : 'true'}><RunStatusIcon status={status} /></span>
      <span className="srp-run-text">
        <span className="srp-run-when">{relativeTime(new Date(at), now, intl, 'past')}</span>
        <span className="srp-run-state">{runStatusText(status)}</span>
      </span>
      <Icon name="CaretRight" size={16} className="srp-run-caret" />
    </button>
  </li>;
}

// fA: a section, none without runs.
function RunsSection({ heading, runs, renderRow }) {
  if (runs.length === 0) return null;
  return <section className="srp-section">
    <h3 className="srp-heading">{heading}</h3>
    <ul className="srp-list">{runs.map(renderRow)}</ul>
  </section>;
}

// bA.
function NotRoutineRun() {
  return <EmptyState icon="Clock" title={t('Not a routine run')}
    body={t('This session wasn’t started from a routine. Open a session that a routine started to see its run history here.')} />;
}

// oA (uA the header, dA the Details link: not in a split view's second pane).
export function RunsBody({ sessionId, rows, sessions, metadata, state, paneIndex = 0, onOpenRun, onOpenTask }) {
  const intl = useIntl();
  const { scheduledTaskId, task, runs, running, completed } = runsPaneModel(sessionId, { rows, sessions, metadata, state });
  const now = useMinuteClock(!!task?.fireAt);
  if (!scheduledTaskId) return <NotRoutineRun />;
  const schedule = task?.cronExpression || task?.fireAt ? scheduleText(task.cronExpression, intl, { fireAt: task.fireAt, nowMs: now }) : null;
  const name = task ? taskDisplayName(task) : runsTaskIdName(scheduledTaskId);
  const row = (run) => <RunRow key={run.sessionId} run={run} isCurrent={run.sessionId === sessionId} onOpen={onOpenRun} />;
  return <div className="srp-scroller">
    <header className="srp-task">
      <div className="srp-task-text">
        <div className="srp-task-line">
          <h2 className="srp-task-name">{name}</h2>
          <span className="srp-badge"><Icon name="Laptop" size={12} />{t('Local')}</span>
        </div>
        {schedule && <p className="srp-schedule">{schedule}</p>}
        {!task && rows && <p className="srp-schedule">{t('This routine was deleted.')}</p>}
      </div>
      {task && paneIndex === 0 && onOpenTask && <button type="button" className="srp-details" onClick={() => onOpenTask(scheduledTaskId)}>{t('Details')}</button>}
    </header>
    {runs.length === 0 ? <p className="srp-empty">{t('No runs yet')}</p> : <>
      <RunsSection heading={t('Running')} runs={running} renderRow={row} />
      <RunsSection heading={t('Completed')} runs={completed} renderRow={row} />
    </>}
  </div>;
}

/** The pane: the host pane chrome (title, the tile's drag handle and controls), then the runs body. Escape closes it. */
export function SourceRunsPane({ sessionId, sessions = [], metadata = {}, state = {}, paneIndex = 0, onOpenRun, onOpenTask, onClose,
  headerCenter = null, controls = null }) {
  const rows = useCodeRoutineRows();
  const title = t('Runs');
  return <aside className="source-file-panel detail-panel srp-pane" data-pane-kind="runs" aria-label={title}
    onKeyDown={(event) => {
      if (event.key === 'Escape' && !event.defaultPrevented && !event.target.closest?.('[role="menu"]')) { event.preventDefault(); event.stopPropagation(); onClose?.(); }
    }}>
    <header className="source-pane-header" data-pane-header="runs">
      <span className="srp-title">{title}</span>{headerCenter}{controls}
    </header>
    <div className="srp-body" role="group" aria-label={title}>
      {sessionId ? <RunsBody sessionId={sessionId} rows={rows} sessions={sessions} metadata={metadata} state={state} paneIndex={paneIndex}
        onOpenRun={onOpenRun} onOpenTask={onOpenTask} /> : <NotRoutineRun />}
    </div>
  </aside>;
}
