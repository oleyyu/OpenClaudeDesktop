// A local project's rail on its page (0.3 source-project-knowledge.jsx's logic; this generation's look): the
// instructions card and the project knowledge (electron/project-knowledge.mjs through local-projects knowledge-*).
//   - Instructions: the project's instructions (a preview) with Edit, or the prompt to add some.
//   - Files: the capacity line ("{pctUsed}% of project capacity used", Search mode past the inline size), the file rows
//     with Remove, and the Add menu — "Upload from device" (main's own open dialog: knowledge-add) and "Add text content"
//     (a title and the text: knowledge-add-text). Files dropped on the section reach main as { name, bytes }
//     (knowledge-add-content). Refusals are listed under the section with the official copy.
import React, { useCallback, useEffect, useState } from 'react';
import { HostMenuButton } from './source-chat-adapters.jsx';
import { SourceSettingsButton as Button } from './source-settings-button.jsx';
import { yy as TextInput } from './generated/current-chat/shared-frame-DVFSKIcx.js';
import { $v as TextArea } from './generated/chat/shared-frame-C_2npUJq.js';
import { SourceDialog } from './source-dialog.jsx';
import { Icon } from './icons';
import { fileKindIcon } from './file-kind-icon.mjs';
import { t, getLocale } from '../electron/i18n/index.mjs';
import './source-project-knowledge.css';

export const KNOWLEDGE_COPY = Object.freeze({
  files: 'Files',
  addFiles: 'Add files',
  uploadFromDevice: 'Upload from device',
  addText: 'Add text content',
  empty: 'Add text, Markdown, code or data files to reference in this project.',
  used: '{pctUsed}% of project capacity used',
  searchMode: 'Search mode',
  searchModeHint: 'The files are too large to include whole: they are searched when relevant.',
  exceeds: 'Project knowledge exceeds maximum. Remove files to continue.',
  uploadExceeds: 'Failed to upload file {filename}. Project knowledge exceeds maximum. Remove files to continue.',
  uploadFailed: 'Failed to upload file {filename}',
  unsupported: 'File type not supported here: {filename}',
  tooLarge: '{filename} is too large to add.',
  deleteFailed: 'Something went wrong while deleting. Refresh the page and try again',
});
/** A file larger than this is not read in the renderer (project-knowledge.mjs MAX_FILE_BYTES refuses it in main too). */
export const KNOWLEDGE_FILE_MAX_BYTES = 32 * 1024 * 1024;

/** The message for one file knowledge-add could not take (local-projects knowledge-add `failed`). */
export function knowledgeFailureMessage({ name, reason }) {
  if (reason === 'capacity') return t(KNOWLEDGE_COPY.uploadExceeds, { filename: name });
  if (reason === 'unsupported') return t(KNOWLEDGE_COPY.unsupported, { filename: name });
  if (reason === 'too_large') return t(KNOWLEDGE_COPY.tooLarge, { filename: name });
  return t(KNOWLEDGE_COPY.uploadFailed, { filename: name });
}

/** A knowledge file's text size, as the official card's subtitle (characters → "1.2K characters"). */
export function knowledgeSize(chars, locale = getLocale()) {
  if (!Number.isFinite(chars)) return '';
  const count = new Intl.NumberFormat(locale, { notation: chars >= 1000 ? 'compact' : 'standard', maximumFractionDigits: 1 }).format(chars);
  return t('{count} characters', { count });
}

function AddTextDialog({ onClose, onSave }) {
  const [title, setTitle] = useState(''), [content, setContent] = useState('');
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  async function save() {
    if (busy || !title.trim() || !content.trim()) return;
    setBusy(true); setError('');
    try { await onSave({ title, content }); onClose(); }
    catch (failure) { setError(failure?.message || t('Error saving text content')); setBusy(false); }
  }
  return <SourceDialog title={t(KNOWLEDGE_COPY.addText)} density="comfortable" size="lg" onClose={busy ? undefined : onClose}
    footer={<><Button variant="ghost" disabled={busy} onClick={onClose}>{t('Cancel')}</Button><Button variant="primary" busy={busy} disabled={busy || !title.trim() || !content.trim()} onClick={save}>{t('Add content')}</Button></>}>
    <form className="surface-project-form flex flex-col gap-lg pt-3" onSubmit={event => { event.preventDefault(); save(); }} data-knowledge-text-dialog="">
      <label className="flex flex-col gap-sm text-body">{t('Title')}<TextInput size="lg" autoFocus required maxLength={200} value={title} onChange={event => setTitle(event.target.value)} placeholder={t('Name your content')} disabled={busy} /></label>
      <label className="flex flex-col gap-sm text-body">{t('Content')}<TextArea resize="y" rows={10} value={content} onChange={event => setContent(event.target.value)} placeholder={t('Type or paste in content…')} disabled={busy} /></label>
      {error && <p role="alert" className="text-danger text-body">{error}</p>}
    </form>
  </SourceDialog>;
}

/** The Files section. `initial` ({files, stats}) paints first (SSR tests); the list call still refreshes it. */
export function SourceProjectKnowledge({ project, call, initial = null }) {
  const [files, setFiles] = useState(initial?.files ?? null), [stats, setStats] = useState(initial?.stats ?? null);
  const [busy, setBusy] = useState(false), [errors, setErrors] = useState([]), [adding, setAdding] = useState(false), [dragging, setDragging] = useState(false);
  const apply = useCallback(result => { if (Array.isArray(result?.files)) setFiles(result.files); if (result?.stats) setStats(result.stats); }, []);
  useEffect(() => {
    let active = true;
    call('local-projects', { action: 'knowledge-list', id: project.id }).then(result => { if (active) apply(result); }, error => { if (active) setErrors([error.message]); });
    return () => { active = false; };
  }, [call, project.id, apply]);
  async function run(task) {
    if (busy) return;
    setBusy(true); setErrors([]);
    try { await task(); } finally { setBusy(false); }
  }
  const added = result => { apply(result); setErrors((result?.failed ?? []).map(knowledgeFailureMessage)); };
  const upload = () => run(async () => { try { added(await call('local-projects', { action: 'knowledge-add', id: project.id })); } catch (error) { setErrors([error.message]); } });
  const drop = picked => run(async () => {
    const messages = [], payload = [];
    for (const file of Array.from(picked ?? [])) {
      if (file.size > KNOWLEDGE_FILE_MAX_BYTES) messages.push(knowledgeFailureMessage({ name: file.name, reason: 'too_large' }));
      else payload.push({ name: file.name, bytes: new Uint8Array(await file.arrayBuffer()) });
    }
    try {
      if (payload.length) { const result = await call('local-projects', { action: 'knowledge-add-content', id: project.id, files: payload }); apply(result); messages.push(...(result?.failed ?? []).map(knowledgeFailureMessage)); }
    } catch (error) { messages.push(error.message); }
    setErrors(messages);
  });
  const addText = async ({ title, content }) => {
    const result = await call('local-projects', { action: 'knowledge-add-text', id: project.id, title, content });
    apply(result);
    if (!result?.added?.length) throw new Error(result?.failed?.[0]?.reason === 'capacity' ? knowledgeFailureMessage(result.failed[0]) : t('Error saving text content'));
  };
  const remove = file => run(async () => {
    try { apply(await call('local-projects', { action: 'knowledge-remove', id: project.id, fileId: file.id })); }
    catch { setErrors([t(KNOWLEDGE_COPY.deleteFailed)]); }
  });
  const list = files ?? [];
  const pct = Math.min(100, stats?.pctUsed ?? 0);
  return <section className="project-rail-card" aria-labelledby={`project-files-${project.id}`} data-project-knowledge="" data-dragging={dragging || undefined}
    onDragOver={event => { if (event.dataTransfer?.types?.includes('Files')) { event.preventDefault(); setDragging(true); } }}
    onDragLeave={event => { if (!event.currentTarget.contains(event.relatedTarget)) setDragging(false); }}
    onDrop={event => { if (!event.dataTransfer?.files?.length) return; event.preventDefault(); setDragging(false); drop(event.dataTransfer.files); }}>
    <header className="project-rail-header">
      <h2 id={`project-files-${project.id}`} className="project-rail-title">{t(KNOWLEDGE_COPY.files)}</h2>
      <HostMenuButton variant="ghost" size="sm" iconOnly icon="Add" align="end" aria-label={t(KNOWLEDGE_COPY.addFiles)} disabled={busy || stats?.over} busy={busy} items={[
        { key: 'upload', label: t(KNOWLEDGE_COPY.uploadFromDevice), icon: 'FileUpload', onSelect: upload },
        { key: 'text', label: t(KNOWLEDGE_COPY.addText), icon: 'TextT', onSelect: () => setAdding(true) },
      ]} />
    </header>
    {files === null ? <div className="project-knowledge-placeholder" aria-busy="true" />
      : !list.length ? <div className="project-knowledge-empty">{t(KNOWLEDGE_COPY.empty)}</div>
      : <>
        <div className="project-knowledge-capacity" data-over={stats?.over || undefined}>
          <div className="project-knowledge-capacity-line">
            <span>{t(KNOWLEDGE_COPY.used, { pctUsed: stats?.pctUsed ?? 0 })}</span>
            {stats?.searchMode && <span className="project-knowledge-badge" title={t(KNOWLEDGE_COPY.searchModeHint)}><Icon name="Search" size={12} />{t(KNOWLEDGE_COPY.searchMode)}</span>}
          </div>
          <div className="project-knowledge-meter" role="progressbar" aria-label={t('Project knowledge capacity')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
            <span style={{ width: `${Math.max(pct, 1)}%` }} />
          </div>
        </div>
        <ul className="project-knowledge-list" aria-label={t('Project knowledge')}>
          {list.map(file => <li key={file.id} className="project-knowledge-row" data-knowledge-file={file.id}>
            <span className="project-knowledge-icon" aria-hidden="true"><Icon name={fileKindIcon(file.name)} size={16} /></span>
            <span className="project-knowledge-copy"><span className="project-knowledge-name" title={file.name}>{file.name}</span>
              <span className="project-knowledge-meta">{[file.type ? file.type.toUpperCase() : null, knowledgeSize(file.chars)].filter(Boolean).join(' · ')}</span></span>
            <Button variant="ghost" size="sm" iconOnly icon="X" iconSize={14} aria-label={t('Remove {name}', { name: file.name })} disabled={busy} onClick={() => remove(file)} />
          </li>)}
        </ul>
      </>}
    {stats?.over && <p role="alert" className="project-rail-error">{t(KNOWLEDGE_COPY.exceeds)}</p>}
    {errors.map((message, index) => <p key={index} role="alert" className="project-rail-error">{message}</p>)}
    {adding && <AddTextDialog onClose={() => setAdding(false)} onSave={addText} />}
  </section>;
}

/** The project page's rail: instructions, then the knowledge. onEditInstructions opens the page's instructions dialog. */
export function SourceProjectRail({ project, call, onEditInstructions, initialKnowledge = null }) {
  const instructions = (project.instructions ?? '').trim();
  return <aside className="surface-project-rail" aria-label={t('Project knowledge')}>
    <section className="project-rail-card" aria-labelledby={`project-instructions-${project.id}`}>
      <header className="project-rail-header">
        <h2 id={`project-instructions-${project.id}`} className="project-rail-title">{t('Instructions')}</h2>
        <Button variant="ghost" size="sm" iconOnly icon={instructions ? 'Edit' : 'Add'} aria-label={t(instructions ? 'Edit instructions' : 'Add instructions')} onClick={onEditInstructions} />
      </header>
      {instructions ? <p className="project-instructions-preview">{instructions}</p>
        : <p className="project-knowledge-empty project-instructions-empty">{t('Add instructions to tailor responses in this project.')}</p>}
    </section>
    <SourceProjectKnowledge project={project} call={call} initial={initialKnowledge} />
  </aside>;
}
