// Chat lane (0.3 → 0.2 port, 0.3 source-settings-privacy.jsx ExportDataDialog): export Chat conversations from a date
// range. The logic is 0.3's (chat-export-model.mjs, electron/chat-export.mjs); the controls are 0.2's own: the Chats
// page header's icon action (CdsPage iconActions, the slot the 2.42304.0 pages give their Sort menu), an ActionDialog
// with the 2.42304.0 segmented control (SourceSegments) for "Conversations from", the 2.42304.0 field family
// (EnvironmentField / Label / TextInput) as native date inputs for Custom, and the dialog footer's Cancel / Export.
// Settings is another lane's page, so the entry lives on the Chats page.
import React, { useEffect, useRef, useState } from 'react';
import { ActionDialog } from './source-session-actions.jsx';
import { SourceDialogFooter } from './source-dialog.jsx';
import { SourceSettingsButton } from './source-settings-button.jsx';
import { SourceSegments } from './source-segments.jsx';
import { EnvironmentField as Field, EnvironmentLabel as Label, EnvironmentTextInput as TextInput } from './generated/code-current/environment-field-controls.mjs';
import { CHAT_EXPORT_COPY, EXPORT_PERIOD_SEGMENTS, defaultRangeStart, isValidRange, localDay, runChatExport } from './chat-export-model.mjs';
import { t, tn } from '../electron/i18n/index.mjs';
import './source-chat-lane.css';

/** The dialog. onExport(period, range) runs after it closes (range for "custom"). count(period, range) → Promise<{count}>. */
export function SourceChatExportDialog(props) {
  return <ActionDialog title={t(CHAT_EXPORT_COPY.title)} className="chat-export-dialog" onClose={props.onClose}><SourceChatExportForm {...props} /></ActionDialog>;
}

/** The dialog's body and footer. */
export function SourceChatExportForm({ onClose, onExport, count, today: todayProp }) {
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
  const countText = matches === null ? null : matches === 0 ? t(CHAT_EXPORT_COPY.countNone) : tn(matches, CHAT_EXPORT_COPY.countOne, CHAT_EXPORT_COPY.countOther);
  return <>
    <div className="chat-export-body">
      <div className="chat-export-row">
        <span className="chat-export-label" id="chat-export-period">{t(CHAT_EXPORT_COPY.conversationsFrom)}</span>
        <SourceSegments label={t(CHAT_EXPORT_COPY.conversationsPeriod)} value={period} onChange={setPeriod}
          options={EXPORT_PERIOD_SEGMENTS.map((entry) => ({ value: entry.value, label: t(entry.label) }))} />
      </div>
      {period === 'custom' && <div className="chat-export-range" data-chat-export-range="">
        <Field className="gap-sm" invalid={invalid || undefined}>
          <Label>{t(CHAT_EXPORT_COPY.startDate)}</Label>
          <TextInput type="date" value={from} max={to || today} onChange={(event) => setFrom(event.target.value)} />
        </Field>
        <Field className="gap-sm" invalid={invalid || undefined}>
          <Label>{t(CHAT_EXPORT_COPY.endDate)}</Label>
          <TextInput type="date" value={to} min={from || undefined} max={today} onChange={(event) => setTo(event.target.value)} />
        </Field>
      </div>}
      {invalid && <p role="alert" className="chat-export-error">{t(CHAT_EXPORT_COPY.invalidRange)}</p>}
      <section className="chat-export-include">
        <h3 className="chat-export-heading">{t(CHAT_EXPORT_COPY.willInclude)}</h3>
        <ul role="list" className="chat-export-points">
          <li>{t(CHAT_EXPORT_COPY.yourConversations)}{countText && <span className="chat-export-count text-muted" data-chat-export-count={matches}> · {countText}</span>}</li>
        </ul>
        <p className="chat-export-muted">{t(CHAT_EXPORT_COPY.notIncognito)}</p>
      </section>
    </div>
    <SourceDialogFooter>
      <SourceSettingsButton onClick={onClose}>{t(CHAT_EXPORT_COPY.cancel)}</SourceSettingsButton>
      <SourceSettingsButton variant="primary" disabled={invalid || matches === 0} data-testid="export-confirm-button"
        onClick={() => { onClose(); onExport(period, period === 'custom' ? { from, to } : null); }}>{t(CHAT_EXPORT_COPY.export)}</SourceSettingsButton>
    </SourceDialogFooter>
  </>;
}

/**
 * The Chats page's export: { iconAction (CdsPage iconActions entry), dialog }. ctx: call(action, params), rpc(method,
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
  const iconAction = live.current.call ? { key: 'export', icon: 'Download', label: t(CHAT_EXPORT_COPY.iconLabel),
    ...(busy ? { disabledReason: t(CHAT_EXPORT_COPY.started) } : {}), onClick: () => setOpen(true) } : null;
  const dialog = open ? <SourceChatExportDialog onClose={() => setOpen(false)} onExport={(period, range) => { void start(period, range); }}
    count={(period, range) => live.current.call('chat-export', { op: 'count', period, ...(range ?? {}) })} /> : null;
  return { iconAction, dialog, busy };
}
