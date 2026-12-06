// Chat lane (0.3 → 0.1 port, 0.3 source-settings-privacy.jsx ExportDataDialog, as 0.2 ported it): export Chat
// conversations from a date range. The logic is 0.3's (chat-export-model.mjs, electron/chat-export.mjs, the one
// "chat-export" service Settings › Privacy shares); the controls are 0.1's own: the Chats page header's icon action
// (the 2.31226.0 PageHeader iconActions slot the Projects page gives its Sort menu), a 2.31226.0 SourceDialog in
// comfortable density with the segmented control (SourceSegments) for "Conversations from", the generated TextInput the
// Projects dialogs use (as native date inputs) for Custom, and the footer's Cancel / Export.
import React, { useEffect, useRef, useState } from 'react';
import { SourceDialog } from './source-dialog.jsx';
import { SourceSettingsButton as Button } from './source-settings-button.jsx';
import { SourceSegments } from './source-segments.jsx';
import { yy as TextInput } from './generated/current-chat/shared-frame-DVFSKIcx.js';
import { CHAT_EXPORT_COPY, EXPORT_PERIOD_SEGMENTS, defaultRangeStart, isValidRange, localDay, runChatExport } from './chat-export-model.mjs';
import { t, tn } from '../electron/i18n/index.mjs';
import './source-chat-lane.css';

/** The dialog. onExport(period, range) runs after it closes (range for "custom"). count(period, range) → Promise<{count}>. */
export function SourceChatExportDialog({ onClose, onExport, count, today: todayProp }) {
  const today = todayProp ?? localDay(new Date());
  const [period, setPeriod] = useState('all');
  const [from, setFrom] = useState(() => defaultRangeStart(today)), [to, setTo] = useState(today);
  const [matches, setMatches] = useState(null);
  const invalid = period === 'custom' && !isValidRange({ from, to, today });
  useEffect(() => {
    if (invalid || !count) { setMatches(null); return undefined; }
    let live = true;
    Promise.resolve(count(period, period === 'custom' ? { from, to } : null)).then((result) => { if (live) setMatches(Number.isFinite(result?.count) ? result.count : null); }, () => { if (live) setMatches(null); });
    return () => { live = false; };
  }, [period, from, to, invalid]);
  return <SourceDialog title={t(CHAT_EXPORT_COPY.title)} density="comfortable" className="chat-export-dialog" onClose={onClose}
    footer={<><Button variant="ghost" onClick={onClose}>{t(CHAT_EXPORT_COPY.cancel)}</Button>
      <Button variant="primary" disabled={invalid || matches === 0} data-testid="export-confirm-button"
        onClick={() => { onClose(); onExport(period, period === 'custom' ? { from, to } : null); }}>{t(CHAT_EXPORT_COPY.export)}</Button></>}>
    <SourceChatExportForm period={period} onPeriod={setPeriod} from={from} onFrom={setFrom} to={to} onTo={setTo} today={today}
      invalid={invalid} matches={matches} />
  </SourceDialog>;
}

/** The dialog's body (the period segments, the Custom range, what the export holds); SourceChatExportDialog owns the state. */
export function SourceChatExportForm({ period, onPeriod, from, onFrom, to, onTo, today, invalid = false, matches = null }) {
  const countText = matches === null ? null : matches === 0 ? t(CHAT_EXPORT_COPY.countNone) : tn(matches, CHAT_EXPORT_COPY.countOne, CHAT_EXPORT_COPY.countOther);
  return <>
    <div className="chat-export-body flex flex-col gap-lg pt-3">
      <div className="chat-export-row">
        <span className="text-body" id="chat-export-period">{t(CHAT_EXPORT_COPY.conversationsFrom)}</span>
        <SourceSegments label={t(CHAT_EXPORT_COPY.conversationsPeriod)} value={period} onChange={onPeriod}
          options={EXPORT_PERIOD_SEGMENTS.map((entry) => ({ value: entry.value, label: t(entry.label) }))} />
      </div>
      {period === 'custom' && <div className="chat-export-range" data-chat-export-range="">
        <label className="flex flex-col gap-sm text-body">{t(CHAT_EXPORT_COPY.startDate)}
          <TextInput type="date" value={from} max={to || today} aria-invalid={invalid || undefined} onChange={(event) => onFrom(event.target.value)} /></label>
        <label className="flex flex-col gap-sm text-body">{t(CHAT_EXPORT_COPY.endDate)}
          <TextInput type="date" value={to} min={from || undefined} max={today} aria-invalid={invalid || undefined} onChange={(event) => onTo(event.target.value)} /></label>
      </div>}
      {invalid && <p role="alert" className="text-danger text-sm">{t(CHAT_EXPORT_COPY.invalidRange)}</p>}
      <section className="flex flex-col gap-sm">
        <h3 className="text-body font-medium text-primary">{t(CHAT_EXPORT_COPY.willInclude)}</h3>
        <ul role="list" className="chat-export-points text-body text-secondary">
          <li>{t(CHAT_EXPORT_COPY.yourConversations)}{countText && <span className="text-muted" data-chat-export-count={matches}> · {countText}</span>}</li>
        </ul>
        <p className="text-sm text-muted">{t(CHAT_EXPORT_COPY.notIncognito)}</p>
      </section>
    </div>
  </>;
}

/**
 * The Chats page's export: { iconAction (PageHeader iconActions entry), dialog }. ctx: call(action, params), rpc(method,
 * params), notify(message), notifyError(message).
 */
export function useChatExport(ctx) {
  const [open, setOpen] = useState(false), [busy, setBusy] = useState(false);
  const live = useRef(ctx);
  live.current = ctx;
  const start = async (period, range) => {
    setBusy(true);
    try {
      const done = await runChatExport(live.current.call, live.current.rpc, { period, range, onStarted: () => live.current.notify(t(CHAT_EXPORT_COPY.started)) });
      if (done) live.current.notify([tn(done.exported, CHAT_EXPORT_COPY.doneOne, CHAT_EXPORT_COPY.doneOther),
        done.failed > 0 ? tn(done.failed, CHAT_EXPORT_COPY.failedOne, CHAT_EXPORT_COPY.failedOther) : ''].filter(Boolean).join(' '));
    } catch (failure) {
      live.current.notifyError(failure?.message || String(failure));
    } finally { setBusy(false); }
  };
  // The 2.31226.0 PageHeader icon action (cf35aed38 J): without `items` it is a ghost icon button (onClick), held
  // disabled with its reason while an export runs.
  const iconAction = live.current.call ? { key: 'export', icon: 'Download', label: t(CHAT_EXPORT_COPY.iconLabel),
    ...(busy ? { disabledReason: t(CHAT_EXPORT_COPY.started) } : {}), onClick: () => setOpen(true) } : null;
  const dialog = open ? <SourceChatExportDialog onClose={() => setOpen(false)} onExport={(period, range) => { void start(period, range); }}
    count={(period, range) => live.current.call('chat-export', { op: 'count', period, ...(range ?? {}) })} /> : null;
  return { iconAction, dialog, busy, open: () => setOpen(true) };
}
