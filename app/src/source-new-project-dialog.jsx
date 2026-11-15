// The New project dialog, shared by the Projects page and the places a session's project picker offers "New project…"
// (source-project-menu.jsx; 0.3 source-new-project-dialog.jsx: the typed name filled in, and once the project exists the
// caller moves the session into it). The form is this generation's own (2.42304.0 SourceDialog, TextInput, TextArea):
// name, description and an optional working folder (electron/local-projects.mjs create).
import React, { useState } from 'react';
import { SourceSettingsButton as Button } from './source-settings-button.jsx';
import { yy as TextInput } from './generated/current-chat/shared-frame-DVFSKIcx.js';
import { $v as TextArea } from './generated/chat/shared-frame-C_2npUJq.js';
import { SourceDialog } from './source-dialog.jsx';
import { t } from '../electron/i18n/index.mjs';

/** call: main's desktop call; onCreated(project) after local-projects create answered (may be async). */
export function SourceNewProjectDialog({ call, initialName = '', onClose, onCreated }) {
  const [name, setName] = useState(initialName), [description, setDescription] = useState(''), [folder, setFolder] = useState('');
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  async function create() {
    if (busy || !name.trim()) return;
    setBusy(true); setError('');
    try { await onCreated(await call('local-projects', { action: 'create', name, description, folder })); }
    catch (failure) { setError(failure.message); setBusy(false); }
  }
  async function chooseFolder() {
    try { const value = await call('folder', { additional: true }); if (value) setFolder(value); }
    catch (failure) { setError(failure.message); }
  }
  return <SourceDialog title={t('New project')} density="comfortable" onClose={busy ? undefined : onClose}
    footer={<><Button variant="ghost" disabled={busy} onClick={onClose}>{t('Cancel')}</Button><Button variant="primary" busy={busy} disabled={busy || !name.trim()} onClick={create}>{t('Create project')}</Button></>}>
    <form className="surface-project-form flex flex-col gap-lg pt-3" onSubmit={event => { event.preventDefault(); create(); }} data-new-project-dialog="">
      <label className="flex flex-col gap-sm text-body">{t('Name')}<TextInput size="lg" autoFocus required maxLength={200} value={name} onChange={event => setName(event.target.value)} placeholder={t('Billing migration')} disabled={busy} /></label>
      <label className="flex flex-col gap-sm text-body">{t('Description')}<TextArea resize="y" rows={3} maxLength={4000} value={description} onChange={event => setDescription(event.target.value)} disabled={busy} /></label>
      <div className="flex flex-col gap-sm text-body"><span>{t('Working folder')}</span><Button variant="secondary" icon="Folder" disabled={busy} onClick={chooseFolder}>{folder || t('Choose folder…')}</Button></div>
      {error && <p role="alert" className="text-danger text-body">{error}</p>}
    </form>
  </SourceDialog>;
}
