import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from './icons';
import { SourceDisclosure } from './source-disclosure.jsx';
import { SourceSettingsButton } from './source-settings-button.jsx';
import { SourceStorageMeter } from './source-storage-meter.jsx';
import { SourceTimestamp } from './source-timestamp.jsx';
import { SourceDialog } from './source-dialog.jsx';
import { SourceSegments } from './source-segments.jsx';
import { useSourceToasts } from './source-toast.jsx';
import { StorageKinds, StorageCleanupDialog } from './source-settings-pages.jsx';
import { CdsCheckbox } from './cds-core.mjs';
import { AREA_DETAILS, WORKFLOW_LOG_WINDOWS, areaDescription, formatBytes, scanProgressText, scanStatus, storageAreas, totalNote,
  workflowConfirmLabel, workflowEmptyText, workflowOutcome, workflowRunningText, workflowSummary, workflowWindowLabel } from './storage-usage-model.mjs';
import { t } from '../electron/i18n/index.mjs';
import './source-storage.css';

// Settings › Storage, the newest official dialog (18.57950.2 c71860c77 PL "Storage" / "Space Claude uses on this
// computer.", gS/Id state, YM body, hr/_P rows, uS Details, wA/JS scan line, footer Open folder + Refresh/Stop) over
// OpenClaude Desktop's own report (main "storage-usage", electron/storage-usage.cjs): Code sessions and worktrees
// (Clean up inactive sessions…, main code-cleanup-*), Workflow runs (Clear old run logs…), Attachments, Imported chats,
// Engine data (shown only) and App caches and logs (Clear cache and restart…). The props are the host Settings
// dialog's ({call, settingsRoot, onClose}), as the previous StorageDialog's.

// cR: a settings row (label, description, control) with a below slot.
function StorageRow({ label, description, control, below }) {
  const labelId = useId(), descriptionId = useId();
  return <div className="ss-row ss-storage-row" role="group" aria-labelledby={labelId} aria-describedby={description ? descriptionId : undefined} data-settings-row="">
    <div className="ss-row-top"><div className="ss-row-copy"><div id={labelId} className="text-body"><span className="settings-row-title">{label}</span></div>
      {description && <div id={descriptionId} data-settings-desc="">{description}</div>}</div>
      {control && <div className="ss-control">{control}</div>}</div>
    {below && <div className="ss-row-below">{below}</div>}
  </div>;
}
// uS: the 'Details' trigger (named for its area) with the area's action beside it; the panel holds the breakdown.
function StorageDetails({ label, action, hasBreakdown, children }) {
  if (!hasBreakdown) return action ? <div className="ssu-details-actions">{action}</div> : null;
  return <SourceDisclosure className="ss-storage-details ssu-details" label={t('Details')} ariaLabel={label} after={action ? <div className="ssu-details-action">{action}</div> : null}>{children}</SourceDisclosure>;
}
const Size = ({ bytes, atLeast = false }) => <span className="ss-storage-size">{atLeast ? <><span className="ssu-muted">{t('At least')}</span> {formatBytes(bytes)}</> : formatBytes(bytes)}</span>;

export function StorageUsageDialog({ call, settingsRoot, onClose }) {
  const [state, setState] = useState({ value: null, loading: true, error: false, stoppedEmpty: false });
  const [scan, setScan] = useState(null);
  const [stopRequested, setStopRequested] = useState(false);
  const [finished, setFinished] = useState(null);
  const [revision, setRevision] = useState(0);
  const [cleanup, setCleanup] = useState(null); // 'code' | 'workflows'
  const root = useRef(null), title = useId(), description = useId(), callRef = useRef(call);
  callRef.current = call;
  useEffect(() => window.desktop?.onEvent?.(event => {
    if (event?.kind === 'storage-usage-progress' && Number.isFinite(event.files)) setScan({ worktreesDone: event.worktreesDone || 0, worktreesTotal: event.worktreesTotal || 0, files: event.files, bytes: event.bytes || 0, current: event.current });
  }) ?? undefined, []);
  useEffect(() => {
    let live = true;
    setState(current => ({ ...current, loading: true, error: false }));
    setScan(null); setStopRequested(false); setFinished(null);
    Promise.resolve().then(() => callRef.current('storage-usage')).then(value => {
      if (!live) return;
      setStopRequested(false); setScan(null);
      // A measure stopped before anything was read keeps the last report (or says so).
      if (value?.stopped && !(value.bytes > 0)) { setState(current => ({ ...current, loading: false, stoppedEmpty: !current.value })); setFinished('stopped'); return; }
      setState({ value, loading: false, error: false, stoppedEmpty: false }); setFinished(value?.stopped ? 'stopped' : 'done');
    }, () => { if (live) { setScan(null); setStopRequested(false); setState(current => ({ ...current, loading: false, error: true })); } });
    return () => { live = false; };
  }, [revision]);
  // Closing while measuring stops it (official Id: the scan ends with the dialog).
  useEffect(() => () => { Promise.resolve().then(() => callRef.current('storage-usage-stop')).catch(() => {}); }, []);
  useEffect(() => {
    const previous = document.activeElement, parent = settingsRoot?.current, wasInert = parent?.inert;
    if (parent) parent.inert = true;
    parent?.setAttribute('data-nested-dialog-open', '');
    root.current?.focus({ preventScroll: true });
    return () => { if (parent) { parent.inert = wasInert; parent.removeAttribute('data-nested-dialog-open'); } if (previous?.isConnected) previous.focus({ preventScroll: true }); };
  }, [settingsRoot]);
  const keyboard = event => {
    if (event.nativeEvent.isComposing || cleanup) return;
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); onClose(); }
    if (event.key !== 'Tab') return;
    const controls = [...root.current.querySelectorAll('button:not(:disabled), summary, [tabindex="0"]')].filter(element => element.getClientRects().length);
    const first = controls[0], last = controls.at(-1), active = document.activeElement;
    if (event.shiftKey && (active === first || active === root.current)) { event.preventDefault(); last?.focus(); }
    else if (!event.shiftKey && (active === last || active === root.current)) { event.preventDefault(); first?.focus(); }
  };
  const stop = () => { setStopRequested(true); Promise.resolve().then(() => callRef.current('storage-usage-stop')).catch(() => {}); };
  const refresh = () => { root.current?.focus({ preventScroll: true }); setRevision(value => value + 1); };
  const reveal = () => { Promise.resolve().then(() => callRef.current('reveal-settings')).catch(() => {}); };
  const clearCache = () => { Promise.resolve().then(() => callRef.current('clear-cache-restart')).catch(() => {}); };
  const measuring = state.loading, value = state.value;
  const status = scanStatus({ measuring, scan, stopRequested, hasValue: !!value, finished });
  return <>{createPortal(<div className="ss-backdrop ss-storage-backdrop" onMouseDown={event => { if (event.target === event.currentTarget && !cleanup) onClose(); }}>
    <section className="ss-storage-dialog ssu-dialog" ref={root} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby={title} aria-describedby={description} onKeyDown={keyboard}>
      <header className="ss-storage-header"><h2 id={title}>{t('Storage')}</h2><p id={description}>{t('Space Claude uses on this computer.')}</p><button className="ss-close" aria-label={t('Close')} onClick={onClose}><Icon name="X" size={16}/></button></header>
      <div className="ss-storage-content" aria-busy={measuring || undefined}>
        {value ? <StorageUsageRows value={value} measuring={measuring} scan={scan} stopRequested={stopRequested}
          onCodeCleanup={() => setCleanup('code')} onWorkflowCleanup={() => setCleanup('workflows')} onClearCache={clearCache}/>
          : <StorageUsageLoading measuring={measuring} scan={scan} stopRequested={stopRequested} error={state.error} stopped={state.stoppedEmpty}/>}
      </div>
      <span role="status" className="sr-only">{status}</span>
      <footer>
        <SourceSettingsButton className="ssp-button" variant="ghost" icon="Folder" onClick={reveal}>{t('Open folder')}</SourceSettingsButton>
        {measuring ? <SourceSettingsButton className="ssp-button" icon="StopFilled" busy={stopRequested} disabled={stopRequested} onClick={stop}>{t('Stop')}</SourceSettingsButton>
          : <SourceSettingsButton className="ssp-button" icon="ArrowClockwise" onClick={refresh}>{t('Refresh')}</SourceSettingsButton>}
      </footer>
    </section>
  </div>, document.body)}
  <StorageCleanupDialog open={cleanup === 'code'} call={call} onClose={() => setCleanup(null)} onDone={() => setRevision(current => current + 1)}/>
  <WorkflowLogsDialog open={cleanup === 'workflows'} call={call} onClose={() => setCleanup(null)} onDone={() => setRevision(current => current + 1)}/></>;
}

// YM (t.status !== "ready"): Disk space used with the scan line or the error, then each area's label with a skeleton.
function StorageUsageLoading({ measuring, scan, stopRequested, error, stopped }) {
  const line = stopRequested ? t('Stopping…') : scan ? scanProgressText(scan) : null;
  return <div className="settings-group-dividers ss-storage-rows">
    <StorageRow label={t('Disk space used')}
      description={measuring ? <span className="ssu-scan">{line ?? <i className="ssu-skeleton ssu-skeleton-line"/>}{scan?.current && <span className="ssu-scan-name" dir="ltr">{scan.current}</span>}</span>
        : stopped ? t('Stopped before anything was measured.') : error ? t('Couldn’t calculate storage. Try again.') : null}
      below={measuring ? <div className="ssu-skeleton-group" aria-hidden="true"><i className="ssu-skeleton ssu-skeleton-bar"/><i className="ssu-skeleton ssu-skeleton-line"/></div> : null}/>
    {['Code sessions and worktrees', 'Workflow runs', 'Engine data', 'App caches and logs'].map(label => <StorageRow key={label} label={t(label)}
      description={measuring ? (label === 'App caches and logs' ? t('Web cache, browser panes and logs.') : <i className="ssu-skeleton ssu-skeleton-line" aria-hidden="true"/>) : t('Not measured.')}/>)}
  </div>;
}

export function StorageUsageRows({ value, measuring = false, scan = null, stopRequested = false, onCodeCleanup, onWorkflowCleanup, onClearCache }) {
  const areas = storageAreas(value);
  const when = <SourceTimestamp dateMs={value.computedAt} className="ss-storage-when"/>;
  const line = stopRequested ? t('Stopping…') : scan && measuring ? scanProgressText(scan) : null;
  const withWhen = (text) => { const at = text.indexOf('{when}'); return at < 0 ? text : <>{text.slice(0, at)}{when}{text.slice(at + 6)}</>; };
  const note = totalNote(value);
  return <div className="settings-group-dividers ss-storage-rows">
    <StorageRow label={t('Disk space used')}
      description={<>{line ?? withWhen(measuring ? t('Measuring again… Last checked {when}.') : t('Checked {when}.'))}{note && <>{' '}{!line && <br/>}{note}</>}</>}
      control={<span className="ss-storage-size ss-storage-total-size">{value.incomplete ? <><span className="ssu-muted">{t('At least')}</span> {formatBytes(value.bytes)}</> : formatBytes(value.bytes)}</span>}
      below={<div className="ss-storage-meter ssu-meter">
        <SourceStorageMeter areas={areas} formatValue={formatBytes}/>
        <ul role="list" className="ss-storage-legend">{areas.map(item => <li key={item.id}><i data-area={item.id}/><span>{item.label}</span><span>{formatBytes(item.bytes)}</span></li>)}</ul>
      </div>}/>
    {areas.map(area => {
      const [detailsLabel, barLabel] = AREA_DETAILS[area.id] ?? [];
      const kinds = area.kinds.filter(kind => kind.bytes > 0);
      const action = area.id === 'code' && onCodeCleanup && (area.sessionCount ?? 0) > 0
        ? <SourceSettingsButton className="ssp-button" variant="secondary" size="sm" onClick={onCodeCleanup}>{t('Clean up inactive sessions…')}</SourceSettingsButton>
        : area.id === 'workflows' && onWorkflowCleanup && (area.kinds.find(kind => kind.id === 'logs')?.bytes ?? 0) > 0
          ? <SourceSettingsButton className="ssp-button" variant="secondary" size="sm" onClick={onWorkflowCleanup}>{t('Clear old run logs…')}</SourceSettingsButton>
          : area.id === 'app' && onClearCache
            ? <SourceSettingsButton className="ssp-button" variant="secondary" size="sm" onClick={onClearCache}>{t('Clear cache and restart…')}</SourceSettingsButton>
            : null;
      const below = detailsLabel ? <StorageDetails label={t(detailsLabel)} action={action} hasBreakdown={kinds.length > 0}>
        <StorageKinds label={t(barLabel)} color={area.color} items={area.kinds}/>
      </StorageDetails> : null;
      return <StorageRow key={area.id} label={area.label} description={areaDescription(area)} control={<Size bytes={area.bytes}/>} below={below}/>;
    })}
  </div>;
}

// Clear old run logs: the official cleanup dialog's shape (kh/eo: segmented windows, summary, examples, acknowledgement,
// confirm with a count, toasts) over main's storage-workflow-logs-preview / -clear. A run's summary, result and journal
// stay, so it still shows in Tasks and can be resumed; only finished runs whose meta.json holds their last event are offered.
const WORKFLOW_LAYER = Object.freeze({ base: 540, z: 540 });
export function WorkflowLogsDialog({ open, call, onClose, onDone }) {
  const toasts = useSourceToasts();
  const [days, setDays] = useState(WORKFLOW_LOG_WINDOWS[2]);
  const [state, setState] = useState({ status: 'loading' });
  const [acknowledged, setAcknowledged] = useState(false);
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState('');
  const request = useRef(0), callRef = useRef(call), cancelButton = useRef(null), summaryId = useId();
  callRef.current = call;
  const load = windowDays => {
    const mine = ++request.current;
    setState({ status: 'loading' }); setAcknowledged(false);
    Promise.resolve().then(() => callRef.current('storage-workflow-logs-preview', { window: windowDays })).then(value => {
      if (mine === request.current) setState(value?.preview ? { status: 'ready', preview: value.preview } : { status: 'error' });
    }, () => { if (mine === request.current) setState({ status: 'error' }); });
  };
  useEffect(() => { if (!open) return undefined; setDays(WORKFLOW_LOG_WINDOWS[2]); setNotice(''); setPending(false); load(WORKFLOW_LOG_WINDOWS[2]); return () => { request.current++; }; }, [open]);
  const preview = state.status === 'ready' ? state.preview : null;
  const report = (message, variant) => { if (!message) return; if (toasts) toasts.add(message, { variant }); else setNotice(message); };
  const close = () => { if (!pending) onClose(); };
  const confirm = () => {
    if (!preview || pending || !(preview.count > 0) || !acknowledged) return;
    setPending(true);
    Promise.resolve().then(() => callRef.current('storage-workflow-logs-clear', { token: preview.token })).then(result => {
      setPending(false);
      const outcome = workflowOutcome(result);
      if (outcome.retry) { load(days); return; }
      report(outcome.success, 'neutral'); report(outcome.error, 'danger');
      onClose(); onDone();
    }, () => { setPending(false); report(t('Couldn’t clear the run logs. Try again.'), 'danger'); onDone(); });
  };
  const example = entry => t('{title} · {size}', { title: entry.title || t('Untitled'), size: formatBytes(entry.bytes) });
  return <SourceDialog open={open} size="md" showClose={false} title={t('Clear old run logs')} layer={WORKFLOW_LAYER} className="ss-cleanup-dialog"
    aria-describedby={preview?.count > 0 ? summaryId : undefined} initialFocusRef={cancelButton} onClose={close}
    footer={<>
      <SourceSettingsButton ref={cancelButton} variant="secondary" data-autofocus="" disabled={pending} onClick={close}>{t('Cancel')}</SourceSettingsButton>
      <SourceSettingsButton variant="danger" busy={pending} aria-label={pending ? t('Clearing…') : undefined}
        disabled={!pending && !(preview?.count > 0 && acknowledged)} onClick={confirm}>{workflowConfirmLabel(preview?.count ?? 0)}</SourceSettingsButton>
    </>}>
    <div className="ss-cleanup-body" aria-busy={state.status === 'loading' || undefined}>
      <SourceSegments size="sm" label={t('Time since the run finished')} value={days} onChange={value => { const next = Number(value); setDays(next); load(next); }}
        options={WORKFLOW_LOG_WINDOWS.map(value => ({ value, label: workflowWindowLabel(value), disabled: pending }))}/>
      {state.status === 'loading' && <div className="ss-cleanup-loading"><p className="ss-cleanup-loading-label">{t('Checking workflow runs…')}</p><div className="ss-cleanup-skeleton" aria-hidden="true"><i/><i/></div></div>}
      {state.status === 'error' && <p className="ss-cleanup-text">{t('Couldn’t check the workflow runs. Try again.')}</p>}
      {preview && preview.count === 0 && <p className="ss-cleanup-text">{workflowEmptyText(days)}{preview.runningCount > 0 && <> {workflowRunningText(preview.runningCount)}</>}</p>}
      {preview && preview.count > 0 && <>
        <p id={summaryId} className="ss-cleanup-summary">{workflowSummary(preview, formatBytes(preview.bytes))}
          <span>{t('Each run’s summary, result and journal stay, so it still shows in Tasks and can be resumed.')}</span></p>
        <ul role="list" className="ss-cleanup-examples">
          {preview.examples.map((entry, index) => <li key={index}>{example(entry)}</li>)}
          {preview.count > preview.examples.length && <li>{t('and {count} more', { count: preview.count - preview.examples.length })}</li>}
        </ul>
        {preview.runningCount > 0 && <p className="ss-cleanup-text">{workflowRunningText(preview.runningCount)}</p>}
        <CdsCheckbox checked={acknowledged} disabled={pending} onCheckedChange={checked => setAcknowledged(checked === true)} label={t('I understand cleared run logs can’t be recovered')}/>
      </>}
    </div>
    {notice && <p role="status" className="ss-cleanup-notice">{notice}</p>}
  </SourceDialog>;
}
