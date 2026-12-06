// Settings › Privacy (port-v01-shell, from 0.3 source-settings-privacy.jsx; logic as the 0.2 port). Drawn with 0.1's own
// settings parts (SettingRow, SourceSettingsButton, SourceSegments, SourceDialog), not the 0.3 / 4.16336.0 slices:
//   - "Where your conversations go": a quiet card with the facts of this app (the official desktop page shows a
//     provider card from claude.ai here; this app has no account, so the card says where the chats really live);
//   - "Export data": the row's secondary sm button opens the export dialog (official uL / lYe / cYe): Conversations from
//     All / 30 days / 90 days / Custom (Custom: a From / To pair of date fields, 180 days back to today by default; Export
//     stays disabled while the range is invalid), "Export will include" › Your conversations.
//     Export closes the dialog first, then runs the one export service Chats › Export also uses ("chat-export" host call,
//     electron/chat-export.mjs, ported by the chat lane; interface as port/v02-merged 4c9a9374): begin (main asks for the
//     folder; null when canceled) → conversation / fail per chat → finish.
import React, { useEffect, useId, useRef, useState } from 'react';
import { SettingRow } from './source-settings-kit.jsx';
import { SourceSettingsButton } from './source-settings-button.jsx';
import { SourceSegments } from './source-segments.jsx';
import { SourceDialog, SourceDialogFooter } from './source-dialog.jsx';
import { useSourceToasts } from './source-toast.jsx';
import { Icon } from './icons';
import { loadThreadHistory, readParams } from './thread-history-model.mjs';
import { shownThread, shownTurns } from './composer-attachments-model.mjs';
import { transcriptMarkdown } from './slash-actions-model.mjs';
import { rpcResult } from './rpc-error.mjs';
import { coreName } from '../electron/core-registry.mjs';
import { t } from '../electron/i18n/index.mjs';
import './source-settings-privacy.css';

export const PRIVACY_COPY = Object.freeze({
  title: 'Privacy',
  whereTitle: 'Where your conversations go',
  whereLocal: 'Your conversations are saved on this computer, by the agent core that runs them.',
  whereProvider: 'What you send in a session goes to the model provider that core is set up with, under that provider’s terms.',
  whereProviderNamed: 'What you send in a session goes to the model provider {core} is set up with, under that provider’s terms.',
  whereNoCloud: 'OpenClaude Desktop has no account and keeps no copy of your conversations anywhere else.',
  exportData: 'Export data',
  exportDescription: 'Save your Chat conversations to a folder on this computer, as Markdown and JSON.',
  conversationsFrom: 'Conversations from',
  conversationsPeriod: 'Conversations period',
  from: 'Start date',
  to: 'End date',
  invalidRange: 'Choose a valid date range.',
  willInclude: 'Export will include',
  yourConversations: 'Your conversations',
  cancel: 'Cancel',
  export: 'Export',
  started: 'Export started',
  finished: 'Exported {count} conversations',
});
export const EXPORT_PERIOD_SEGMENTS = Object.freeze([
  Object.freeze({ value: 'all', label: 'All' }),
  Object.freeze({ value: '30d', label: '30 days' }),
  Object.freeze({ value: '90d', label: '90 days' }),
  Object.freeze({ value: 'custom', label: 'Custom' }),
]);
const LOCAL_DAY = /^\d{4}-\d{2}-\d{2}$/;
/** A date as the local day "YYYY-MM-DD". */
export function localDay(date) {
  const pad = value => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}
/** cYe `c`: 180 days before `today` (a local day). */
export function defaultRangeStart(today) {
  const date = new Date(`${today}T00:00:00`);
  date.setDate(date.getDate() - 180);
  return localDay(date);
}
/** c1751bc30 SIe: both days set, from ≤ to, neither after maxDate. */
export function isValidDateRange({ fromDate, toDate, maxDate }) {
  if (!LOCAL_DAY.test(fromDate ?? '') || !LOCAL_DAY.test(toDate ?? '')) return false;
  if (fromDate > toDate) return false;
  return !maxDate || (fromDate <= maxDate && toDate <= maxDate);
}
const SETTINGS_LAYER = Object.freeze({ base: 520, z: 520 });

/**
 * One export: main asks for the folder and lists the chats ("begin"); each chat's full history is read the way /export
 * reads it (thread/read, loadThreadHistory, shownThread / shownTurns, transcriptMarkdown) and handed over; "finish"
 * writes conversations.json. null when the folder picker was canceled.
 */
export async function runChatExport(desktopCall, { period = 'all', range = null, includeCowork = false, onStarted } = {}) {
  const begun = await desktopCall('chat-export', { op: 'begin', period, ...(period === 'custom' && range ? { from: range.from, to: range.to } : {}), includeCowork });
  if (!begun?.exportId) return null;
  onStarted?.(begun);
  const rpc = (method, params = {}) => Promise.resolve(desktopCall('rpc', { method, params })).then(rpcResult);
  for (const thread of begun.threads ?? []) {
    try {
      const read = await rpc('thread/read', readParams(thread.id, thread));
      const history = await loadThreadHistory(rpc, { threadId: thread.id, thread: read.thread });
      if (history.truncated || history.unavailable) throw new Error('Conversation history is incomplete.');
      const turns = shownTurns(history.turns);
      await desktopCall('chat-export', { op: 'conversation', exportId: begun.exportId, threadId: thread.id, markdown: transcriptMarkdown(shownThread(read.thread), turns), turns });
    } catch (error) {
      await desktopCall('chat-export', { op: 'fail', exportId: begun.exportId, threadId: thread.id, reason: error?.message || String(error) });
    }
  }
  return desktopCall('chat-export', { op: 'finish', exportId: begun.exportId });
}

/** The "Where your conversations go" card. `core`: the running core's display name, when known. */
export function PrivacyFactsCard({ core = null }) {
  const points = [t(PRIVACY_COPY.whereLocal), core ? t(PRIVACY_COPY.whereProviderNamed, { core }) : t(PRIVACY_COPY.whereProvider), t(PRIVACY_COPY.whereNoCloud)];
  return <div className="spv-card" data-privacy-facts="">
    <div className="spv-card-head"><Icon name="LockShield" size={16} className="spv-card-icon"/><span className="text-body spv-card-title">{t(PRIVACY_COPY.whereTitle)}</span></div>
    <ul role="list" className="spv-points">{points.map(point => <li key={point}><Icon name="Check" size={12} className="spv-point-icon"/><span>{point}</span></li>)}</ul>
  </div>;
}

function DateField({ label, value, max, onChange, invalid }) {
  const id = useId();
  return <label className="spv-date" htmlFor={id}><span className="spv-date-label">{label}</span>
    <input id={id} type="date" className="spv-date-input" value={value} max={max} aria-invalid={invalid || undefined} data-invalid={invalid ? '' : undefined}
      onChange={event => onChange(event.target.value)}/></label>;
}

/** The export dialog. onExport(period, range) runs after the dialog closes (range for "custom"). */
// The dialog's body and footer. initialPeriod / initialRange: where it opens (tests; the page always opens it on All).
// onExport(period, range) runs after onClose (range for "custom").
export function ExportDataForm({ onClose, onExport, today: todayProp, initialPeriod = 'all', initialRange = null }) {
  const today = todayProp ?? localDay(new Date());
  const [period, setPeriod] = useState(initialPeriod), [fromDate, setFromDate] = useState(initialRange?.from ?? null), [toDate, setToDate] = useState(initialRange?.to ?? null);
  const from = fromDate ?? defaultRangeStart(today), to = toDate ?? today;
  const customRangeInvalid = period === 'custom' && !isValidDateRange({ fromDate: from, toDate: to, maxDate: today });
  return <>
    <div className="spv-dialog-body">
      <SettingRow row={{ id: 'export-conversations-from', label: t(PRIVACY_COPY.conversationsFrom),
        control: <SourceSegments label={t(PRIVACY_COPY.conversationsPeriod)} value={period} onChange={setPeriod}
          options={EXPORT_PERIOD_SEGMENTS.map(entry => ({ value: entry.value, label: t(entry.label) }))}/> }}/>
      {period === 'custom' && <div className="spv-range" data-export-range="">
        <DateField label={t(PRIVACY_COPY.from)} value={from} max={today} invalid={customRangeInvalid} onChange={setFromDate}/>
        <DateField label={t(PRIVACY_COPY.to)} value={to} max={today} invalid={customRangeInvalid} onChange={setToDate}/>
        {customRangeInvalid && <p className="spv-range-error" role="alert">{t(PRIVACY_COPY.invalidRange)}</p>}
      </div>}
      <section className="spv-include">
        <h3 className="text-body">{t(PRIVACY_COPY.willInclude)}</h3>
        <ul role="list" className="spv-points"><li><Icon name="Check" size={12} className="spv-point-icon"/><span>{t(PRIVACY_COPY.yourConversations)}</span></li></ul>
      </section>
    </div>
    <SourceDialogFooter>
      <SourceSettingsButton variant="secondary" onClick={onClose}>{t(PRIVACY_COPY.cancel)}</SourceSettingsButton>
      <SourceSettingsButton variant="primary" disabled={customRangeInvalid} data-testid="export-confirm-button" onClick={() => { onClose(); onExport(period, period === 'custom' ? { from, to } : null); }}>{t(PRIVACY_COPY.export)}</SourceSettingsButton>
    </SourceDialogFooter>
  </>;
}

/** The export dialog (a fresh form each time it opens). */
export function ExportDataDialog({ open, onClose, onExport, today }) {
  return <SourceDialog open={open} size="md" layer={SETTINGS_LAYER} title={t(PRIVACY_COPY.exportData)} onClose={onClose} className="export-data-dialog">
    {open && <ExportDataForm onClose={onClose} onExport={onExport} today={today}/>}
  </SourceDialog>;
}

/** Settings › Privacy (a settings `page`: it gets SourceSettings' pageProps). Cowork tasks are exported with the chats while Cowork is on. */
export function SourceSettingsPrivacy({ desktopCall, boot, initialOpen = false }) {
  const [open, setOpen] = useState(initialOpen), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const toasts = useSourceToasts?.() ?? null;
  const live = useRef(true);
  useEffect(() => { live.current = true; return () => { live.current = false; }; }, []);
  const core = boot?.core ? (() => { try { return coreName(boot.core); } catch { return null; } })() : null;
  const exportData = async (period, range) => {
    setBusy(true); setError('');
    try {
      const done = await runChatExport(desktopCall, { period, range, includeCowork: boot?.coworkEnabled === true, onStarted: () => toasts?.add(t(PRIVACY_COPY.started)) });
      if (done && Number.isFinite(done.exported)) toasts?.add(t(PRIVACY_COPY.finished, { count: String(done.exported) }));
    } catch (failure) {
      if (live.current) setError(t(failure?.message || 'The request failed.'));
    } finally { if (live.current) setBusy(false); }
  };
  const row = { id: 'export-data', label: t(PRIVACY_COPY.exportData), description: t(PRIVACY_COPY.exportDescription),
    control: <SourceSettingsButton variant="secondary" size="sm" busy={busy} disabled={typeof desktopCall !== 'function'} onClick={() => setOpen(true)}>{t(PRIVACY_COPY.exportData)}</SourceSettingsButton>,
    below: error ? <span className="ss-row-error" role="alert">{error}</span> : null };
  return <section className="ss-group" data-settings-privacy="">
    <h3 tabIndex={-1} className="text-heading-semibold settings-row-title">{t(PRIVACY_COPY.title)}</h3>
    <PrivacyFactsCard core={core}/>
    <div className="settings-group-dividers"><SettingRow row={row}/></div>
    <ExportDataDialog open={open} onClose={() => setOpen(false)} onExport={(period, range) => { void exportData(period, range); }}/>
  </section>;
}
