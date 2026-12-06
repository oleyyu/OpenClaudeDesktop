// Settings › Memory (ported to 0.2 from 0.3 source-settings-memory.jsx; port-v02-shell). The memory lives on this
// computer (main: electron/chat-memory.mjs, desktop:call "chat-memory"); nothing goes to an account. The rows follow the
// official c6bba3086 page, which 2.42304.0 ships as well:
//   "Search and reference chats" (switch; the Chat-only past-chat tools, agent-tools/past-chats.mjs)
//   "Generate memory from chat history" (switch; turning it off opens "Turn off memory": Pause / Reset), with the summary
//   row below it while memory is on: "Chat memory · No memory yet", or "View and manage memory · Updated {time}", which
//   opens "Manage memory" (official cffc9ea71: the summary, "Tell Claude what to remember or forget", "Manage edits").
// 0.3 draws the manage view with its sliced 4.16336.0 MemoryPreviewContent; 0.2 has no such slice, so the dialog is drawn
// here with 0.2's own parts (SourceDialog, SourceSettingsButton, the settings rows) and the official copy and structure.
// The official "Learn more" links go to claude.ai help pages about the account memory; the sentences end before them.
import React, { useEffect, useRef, useState } from 'react';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { SettingRow } from './source-settings-kit.jsx';
import { SourceSettingsButton } from './source-settings-button.jsx';
import { SourceSwitch } from './source-switch.jsx';
import { SourceDialog, SourceDialogFooter } from './source-dialog.jsx';
import { Icon } from './icons';
import { getLocale, t } from '../electron/i18n/index.mjs';
import './source-settings-memory.css';

const SETTINGS_LAYER = Object.freeze({ base: 520, z: 520 });
// chat-memory.mjs MAX_CONTROLS / CONTROL_MAX_CHARS (main cleans them again).
export const MAX_EDITS = 30;
export const EDIT_MAX_CHARS = 500;
export const MEMORY_COPY = Object.freeze({
  title: 'Memory',
  referenceLabel: 'Search and reference chats',
  referenceDescription: 'Allow Claude to search for relevant details in past chats.',
  generateLabel: 'Generate memory from chat history',
  // En's description: userSetting undefined (never chosen) / chosen; with Cowork available.
  generateFirst: 'Allow Claude to remember relevant context from your chats. Memory includes your entire chat history with Claude.',
  generateFirstCowork: 'Allow Claude to remember relevant context from your chats and Cowork sessions. Memory includes your entire chat history with Claude.',
  generateChosen: 'Allow Claude to remember relevant context from your chats. This setting controls memory for both chats and projects.',
  generateChosenCowork: 'Allow Claude to remember relevant context from your chats and Cowork sessions. This setting also applies to projects.',
  local: 'Memory is kept on this computer and written by your connected core. Code sessions are never used.',
  chatMemory: 'Chat memory',
  noMemory: 'No memory yet',
  writing: 'Writing memory…',
  viewAndManage: 'View and manage memory',
  updated: 'Updated {time}',
  turnOff: 'Turn off memory',
  pause: 'Pause memory',
  pauseDescription: 'Claude keeps its existing memory but won’t use memory or make new memories.',
  reset: 'Reset memory',
  resetDescription: 'This will permanently delete all memories, including project memories. This can’t be undone.',
  cancel: 'Cancel',
  manage: 'Manage memory',
  manageDescription: 'Here’s what Claude remembers about you! This summary is regenerated each night and does not include projects, which have their own specific memory.',
  updating: 'Updating memory...',
  editLabel: 'Tell Claude what to remember or forget',
  editPlaceholder: 'Tell Claude what to remember or forget...',
  maxEdits: 'Maximum edits reached',
  submit: 'Submit',
  manageEdits: 'Manage edits',
  backToMemory: 'Back to memory',
  saveChanges: 'Save changes',
  clearEdits: 'Clear edits',
  removeEdit: 'Remove edit',
  allEditsCleared: 'All edits cleared',
  settingError: 'Couldn’t update memory setting. Please try again.',
  regenerateError: 'Couldn’t regenerate memory right now',
});

export function generateDescription({ chosen, cowork }) {
  return t(chosen ? (cowork ? MEMORY_COPY.generateChosenCowork : MEMORY_COPY.generateChosen) : (cowork ? MEMORY_COPY.generateFirstCowork : MEMORY_COPY.generateFirst));
}
export function memoryUpdatedLabel(updatedAt, locale = getLocale()) {
  const date = typeof updatedAt === 'string' ? new Date(updatedAt) : null;
  if (!date || Number.isNaN(date.getTime())) return null;
  let time;
  try { time = new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(date); } catch { time = date.toISOString().slice(0, 10); }
  return t(MEMORY_COPY.updated, { time });
}

/** The summary row under "Generate memory from chat history" (only while memory is on). */
export function MemorySummary({ loading, memory, synthesizing, onOpen }) {
  if (loading) return <div className="smem-summary" data-memory-summary="loading" role="status"><span className="smem-summary-title">{t('Loading')}</span></div>;
  if (!memory?.memory) return <div className="smem-summary" data-memory-summary="empty" role={synthesizing ? 'status' : undefined}>
    <span className="smem-summary-copy"><span className="smem-summary-title">{t(MEMORY_COPY.chatMemory)}</span>
      <span className="smem-summary-note">{' · '}{t(synthesizing ? MEMORY_COPY.writing : MEMORY_COPY.noMemory)}</span></span>
  </div>;
  const updated = memoryUpdatedLabel(memory.updated_at);
  return <button type="button" onClick={onOpen} data-memory-summary="" className="cds-reset smem-summary smem-summary-button">
    <span className="smem-summary-copy"><span className="smem-summary-title">{t(MEMORY_COPY.viewAndManage)}</span>
      {updated && <span className="smem-summary-note">{' · '}{updated}</span>}</span>
    <Icon name="CaretRight" size={16} className="smem-summary-caret"/>
  </button>;
}

/** "Turn off memory": Pause (keep) or Reset (delete everything), as two radio cards. */
export function MemoryTurnOffDialog({ open, onClose, onConfirm }) {
  const [choice, setChoice] = useState('pause'), [busy, setBusy] = useState(false), [error, setError] = useState('');
  useEffect(() => { if (open) { setChoice('pause'); setError(''); } }, [open]);
  const options = [{ value: 'pause', label: t(MEMORY_COPY.pause), description: t(MEMORY_COPY.pauseDescription) },
    { value: 'reset', label: t(MEMORY_COPY.reset), description: t(MEMORY_COPY.resetDescription) }];
  const move = (event, index) => {
    if (!['ArrowDown', 'ArrowRight', 'ArrowUp', 'ArrowLeft'].includes(event.key)) return;
    event.preventDefault();
    const next = options[(index + (['ArrowDown', 'ArrowRight'].includes(event.key) ? 1 : -1) + options.length) % options.length];
    setChoice(next.value);
    event.currentTarget.parentElement?.querySelector(`[data-value="${next.value}"]`)?.focus();
  };
  return <SourceDialog open={open} size="md" layer={SETTINGS_LAYER} title={t(MEMORY_COPY.turnOff)} onClose={() => { if (!busy) onClose(); }} className="memory-turn-off-dialog">
    <div role="radiogroup" aria-label={t(MEMORY_COPY.turnOff)} className="smem-radios">
      {options.map((option, index) => <button key={option.value} type="button" role="radio" aria-checked={choice === option.value} data-value={option.value}
        data-checked={choice === option.value ? '' : undefined} tabIndex={choice === option.value ? 0 : -1} disabled={busy}
        className="cds-reset smem-radio" onClick={() => setChoice(option.value)} onKeyDown={event => move(event, index)}>
        <span className="smem-radio-indicator" aria-hidden="true"/>
        <span className="smem-radio-copy"><span className="smem-radio-label">{option.label}</span><span className="smem-radio-description">{option.description}</span></span>
      </button>)}
    </div>
    {error && <p className="ss-error" role="alert">{error}</p>}
    <SourceDialogFooter>
      <SourceSettingsButton variant="secondary" disabled={busy} onClick={onClose}>{t(MEMORY_COPY.cancel)}</SourceSettingsButton>
      <SourceSettingsButton variant={choice === 'reset' ? 'danger' : 'primary'} busy={busy} onClick={async () => {
        setBusy(true); setError('');
        try { await onConfirm(choice); onClose(); } catch { setError(t(MEMORY_COPY.settingError)); } finally { setBusy(false); }
      }}>{t(choice === 'pause' ? MEMORY_COPY.pause : MEMORY_COPY.reset)}</SourceSettingsButton>
    </SourceDialogFooter>
  </SourceDialog>;
}

/** cffc9ea71 T + E + O: the summary, the edit field and the "Manage edits" entry. */
function MemorySynthesis({ memory, busy, onEdit, onManageEdits }) {
  const [draft, setDraft] = useState('');
  const edits = memory?.controls ?? [], full = edits.length >= MAX_EDITS;
  const submit = () => { const text = draft.trim(); if (!text || busy || full) return; setDraft(''); onEdit([...edits, text]); };
  return <div className="smem-synthesis" data-memory-view="synthesis">
    <div className="smem-memory" aria-busy={busy || undefined}>
      {busy ? <div className="smem-updating" role="status">{t(MEMORY_COPY.updating)}</div>
        : <div className="smem-memory-text"><Markdown remarkPlugins={[remarkGfm]} skipHtml>{memory?.memory ?? ''}</Markdown></div>}
    </div>
    <form className="smem-edit" onSubmit={event => { event.preventDefault(); submit(); }}>
      <input data-cds="TextInput" className="cds-input cds-reset smem-edit-input" value={draft} maxLength={EDIT_MAX_CHARS} disabled={busy || full}
        aria-label={t(MEMORY_COPY.editLabel)} placeholder={t(full ? MEMORY_COPY.maxEdits : MEMORY_COPY.editPlaceholder)} onChange={event => setDraft(event.target.value)}/>
      <SourceSettingsButton type="submit" variant="primary" icon="ArrowRight" iconOnly aria-label={t(MEMORY_COPY.submit)} disabled={!draft.trim() || busy || full}/>
    </form>
    {edits.length > 0 && <button type="button" className="cds-reset smem-manage-edits" onClick={onManageEdits}>
      <span>{t(MEMORY_COPY.manageEdits)}</span>
      <span className="smem-manage-edits-end"><span className="smem-count">{edits.length}</span><Icon name="CaretRight" size={16}/></span>
    </button>}
  </div>;
}

/** cffc9ea71 k: the edits, each with Remove edit; Clear edits, then Save changes once something changed. */
function MemoryEdits({ edits = [], busy, onBack, onSave }) {
  const [list, setList] = useState(edits), [dirty, setDirty] = useState(false);
  return <div className="smem-edits" data-memory-view="edits">
    <div className="smem-edits-bar">
      <SourceSettingsButton variant="ghost" icon="CaretLeft" flush onClick={onBack}>{t(MEMORY_COPY.backToMemory)}</SourceSettingsButton>
      {dirty ? <SourceSettingsButton variant="primary" disabled={busy} onClick={() => { onSave(list); setDirty(false); }}>{t(MEMORY_COPY.saveChanges)}</SourceSettingsButton>
        : <SourceSettingsButton variant="ghost" icon="ArrowCounterClockwise" disabled={busy || !list.length} onClick={() => { setList([]); setDirty(true); }}>{t(MEMORY_COPY.clearEdits)}</SourceSettingsButton>}
    </div>
    {list.length ? <ul className="smem-edit-list">{list.map((text, index) => <li key={`${index}:${text}`} className="smem-edit-item">
        <p>{text}</p>
        <SourceSettingsButton variant="ghost" size="sm" icon="Trash" iconOnly disabled={busy} aria-label={t(MEMORY_COPY.removeEdit)}
          onClick={() => { setList(value => value.filter((_, at) => at !== index)); setDirty(true); }}/>
      </li>)}</ul>
      : <div className="smem-edits-empty">{t(MEMORY_COPY.allEditsCleared)}</div>}
  </div>;
}

/** "Manage memory" (official c274117ff O): the summary view or the edits view, in one lg dialog. */
export function MemoryManageDialog({ open, onClose, memory, busy, error, onControls, initialView = 'synthesis' }) {
  const [view, setView] = useState(initialView);
  useEffect(() => { if (open) setView(initialView); }, [open]);
  if (!memory?.memory) return null;
  return <SourceDialog open={open} size="lg" layer={SETTINGS_LAYER} title={t(view === 'synthesis' ? MEMORY_COPY.manage : MEMORY_COPY.manageEdits)}
    description={t(MEMORY_COPY.manageDescription)} showClose={!busy} onClose={() => { if (!busy) onClose(); }} className="memory-manage-dialog">
    {view === 'synthesis'
      ? <MemorySynthesis memory={memory} busy={busy === true} onEdit={onControls} onManageEdits={() => setView('edits')}/>
      : <MemoryEdits edits={memory.controls ?? []} busy={busy === true} onBack={() => setView('synthesis')} onSave={controls => { onControls(controls); setView('synthesis'); }}/>}
    {error && <p className="ss-error" role="alert">{error}</p>}
  </SourceDialog>;
}

/** Settings › Memory. `initialState` (tests): a chat-memory state instead of reading it from main. */
export function SourceSettingsMemory({ desktopCall, boot, initialState = null }) {
  const [state, setState] = useState(initialState), [errors, setErrors] = useState({}), [turnOff, setTurnOff] = useState(false), [manage, setManage] = useState(false);
  const [updating, setUpdating] = useState(false), [manageError, setManageError] = useState('');
  const live = useRef(true);
  const read = () => Promise.resolve(desktopCall?.('chat-memory', { op: 'state' })).then(value => { if (live.current && value?.settings) setState(value); }, () => {});
  useEffect(() => {
    live.current = true;
    if (!initialState) void read();
    return () => { live.current = false; };
  }, []);
  // While main writes a memory (the first one after turning memory on), read the state again until it is done.
  useEffect(() => {
    if (initialState || !state?.synthesizing) return undefined;
    const timer = setTimeout(() => { void read(); }, 3000);
    return () => clearTimeout(timer);
  }, [state]);
  const settings = state?.settings ?? null;
  const active = !!settings && settings.enabled === true && settings.paused !== true;
  const cowork = boot?.coworkEnabled === true;
  // c6bba3086 En `userSetting === undefined`: the generate switch was never chosen.
  const chosen = settings?.userSetting !== undefined && settings?.userSetting !== null;
  const change = async (rowId, payload) => {
    setErrors(value => ({ ...value, [rowId]: null }));
    try { const next = await desktopCall('chat-memory', payload); if (live.current && next?.settings) setState(next); return next; }
    catch (error) { if (live.current) setErrors(value => ({ ...value, [rowId]: error?.message || String(error) })); throw error; }
  };
  const controls = async next => {
    setUpdating(true); setManageError('');
    try { const value = await desktopCall('chat-memory', { op: 'controls', controls: next }); if (live.current && value?.settings) setState(value); }
    catch { if (live.current) setManageError(t(MEMORY_COPY.regenerateError)); }
    finally { if (live.current) setUpdating(false); }
  };
  const rowError = id => errors[id] ? <span className="ss-row-error" title={errors[id]}>{t(MEMORY_COPY.settingError)}</span> : null;
  const rows = [
    { id: 'memory-reference-chats', label: t(MEMORY_COPY.referenceLabel), description: t(MEMORY_COPY.referenceDescription),
      control: <SourceSwitch label={t(MEMORY_COPY.referenceLabel)} checked={settings?.referenceChats === true} disabled={!settings}
        onChange={value => { void change('memory-reference-chats', { op: 'settings', referenceChats: value }).catch(() => {}); }}/>,
      below: rowError('memory-reference-chats') },
    { id: 'memory-generate', label: t(MEMORY_COPY.generateLabel), description: generateDescription({ chosen, cowork }),
      control: <SourceSwitch label={t(MEMORY_COPY.generateLabel)} checked={active} disabled={!settings}
        onChange={value => { if (value) void change('memory-generate', { op: 'settings', enabled: true }).catch(() => {}); else setTurnOff(true); }}/>,
      below: (rowError('memory-generate') || active) ? <>{rowError('memory-generate')}
        {active && <MemorySummary loading={!state} memory={state?.memory} synthesizing={state?.synthesizing === true} onOpen={() => setManage(true)}/>}</> : null },
  ];
  return <section className="ss-group" data-settings-memory="">
    <h3 tabIndex={-1} className="text-heading-semibold settings-row-title">{t(MEMORY_COPY.title)}</h3>
    <p className="text-footnote text-secondary ss-group-description">{t(MEMORY_COPY.local)}</p>
    <div className="settings-group-dividers">{rows.map(row => <SettingRow key={row.id} row={row}/>)}</div>
    <MemoryTurnOffDialog open={turnOff} onClose={() => setTurnOff(false)} onConfirm={choice => change('memory-generate', { op: 'turn-off', reset: choice === 'reset' })}/>
    <MemoryManageDialog open={manage} onClose={() => setManage(false)} memory={state?.memory} busy={updating || state?.synthesizing === true} error={manageError} onControls={controls}/>
  </section>;
}
