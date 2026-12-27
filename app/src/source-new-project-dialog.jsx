// library-46 (6.28899.6 cc955ede6-Dmg_vJXr.js#J/#Y/#me/#X/#ge/#ve/#Q/#xe + c259d3b84-Da1S9iqd.js#de/#R):
// Multi-step SpaceOnboardingModal ("Create a new project" chooser → "Start a new project" / "Use an existing folder")
// over cds-core primitives and the host's local-projects IPC (create with name/instructions/folder + optional
// knowledge-add-content upload for attached files). When opened with an initialName (e.g. from a session's project
// picker "Create {name}"), skips the chooser directly into "Start a new project" with the typed name filled in.
import React, { useEffect, useRef, useState } from 'react';
import {
  CdsButton,
  CdsField,
  CdsFieldLabel,
  CdsIcon,
  CdsOverflowTooltip,
  CdsTextAreaField,
  CdsTextInput,
  CdsTextInputField,
  CdsTooltip,
} from './cds-core.mjs';
import { SourceDialog, SourceDialogFooter } from './source-dialog.jsx';
import { useSourceToasts } from './source-toast.jsx';
import { knowledgeFailureMessage, knowledgeUnreadableMessage } from './source-project-knowledge.jsx';
import { t } from '../electron/i18n/index.mjs';

const KNOWLEDGE_MAX_FILE_BYTES = 32 * 1024 * 1024;

function folderBasename(folderPath) {
  const trimmed = String(folderPath ?? '').replace(/[/\\]+$/, '');
  const parts = trimmed.split(/[/\\]/);
  return parts[parts.length - 1] || trimmed;
}

// web-live-482626c0a9 cc955ede6-BZqL6u1U.js#me: chooser option card button (icon box text-primary, description/caret text-secondary).
function ChoiceCard({ icon, title, description, onClick }) {
  return <button
    type="button"
    onClick={onClick}
    className="flex items-center gap-3 rounded-xl border bg-surface-3 px-4 py-3.5 text-start transition-colors hover:border-strong hover:layers-1-fill-ghost-hover group"
  >
    <div className="flex items-center justify-center w-10 h-10 rounded-lg border bg-surface-1 text-primary flex-shrink-0">
      {icon}
    </div>
    <div className="flex flex-col min-w-0 flex-1">
      <span className="text-body font-medium text-primary">{title}</span>
      <span className="text-caption text-secondary">{description}</span>
    </div>
    <CdsIcon name="CaretRight" size="sm" className="text-secondary group-hover:text-primary flex-shrink-0 transition-colors" />
  </button>;
}

// web-live-482626c0a9 cc955ede6-BZqL6u1U.js#ve: "Choose project location" label row with "About project storage" Info tooltip (text-secondary).
function LocationLabel({ children }) {
  return <div className="flex h-lh items-center justify-between text-body leading-none">
    <CdsFieldLabel>{children}</CdsFieldLabel>
    <CdsTooltip multiline content={t('Choose where to save this project on your computer.')}>
      <button
        type="button"
        aria-label={t('About project storage')}
        className="text-secondary hover:text-primary transition-colors"
      >
        <CdsIcon name="Info" size="sm" />
      </button>
    </CdsTooltip>
  </div>;
}

// web-live-482626c0a9 cc955ede6-BZqL6u1U.js#ge: project location selector field (bg-surface-popover + duration-fast + text-secondary).
function ProjectLocationField({ location, spaceName, onChoose, disabled }) {
  const trimmedName = spaceName.trim();
  const displayPath = location ? (trimmedName ? `${location.replace(/[/\\]+$/, '')}/${trimmedName}` : location) : '';
  return <CdsField>
    <LocationLabel>{t('Choose project location')}</LocationLabel>
    <button
      type="button"
      onClick={onChoose}
      disabled={disabled}
      className="flex items-center gap-2 w-full rounded-lg border bg-surface-popover px-3 py-2.5 text-body text-secondary text-start hover:border-strong transition-colors duration-fast"
    >
      <CdsIcon name="FolderPlus" size="md" className="flex-shrink-0 text-secondary" />
      <span className="truncate flex-1">{displayPath || t('Select a folder...')}</span>
    </button>
  </CdsField>;
}

// web-live-482626c0a9 cc955ede6-BZqL6u1U.js#xe: memory indicator in the "Start a new project" footer (text-secondary when off).
function MemoryStatus({ enabled }) {
  const tip = enabled
    ? t('Claude will remember context across conversations in this project. Turn this off in settings.')
    : t('Turn on memory in settings to let Claude remember context in this project.');
  const cls = `inline-flex items-center gap-1.5 text-caption cursor-default rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-fill-accent ${enabled ? 'text-accent-100' : 'text-secondary'}`;
  return <CdsTooltip multiline content={tip}>
    <span tabIndex={0} role="status" className={cls}>
      <CdsIcon name="Memory" size="sm" className="flex-shrink-0" />
      {enabled ? t('Memory is on') : t('Memory is off')}
    </span>
  </CdsTooltip>;
}

// c259d3b84-Da1S9iqd.js#de: "Add files" drop zone + chosen file list (staged for knowledge-add-content).
function FileDropArea({ files, onFilesChange, disabled }) {
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef(null);
  const addList = incoming => {
    const list = Array.from(incoming ?? []).filter(file => file && typeof file.name === 'string' && file.name);
    if (!list.length) return;
    const seen = new Set(files.map(f => `${f.name}:${f.size}:${f.lastModified}`));
    const next = list.filter(f => !seen.has(`${f.name}:${f.size}:${f.lastModified}`));
    if (next.length) onFilesChange([...files, ...next]);
  };
  const removeAt = index => onFilesChange(files.filter((_, i) => i !== index));
  const openPicker = () => { if (!disabled) inputRef.current?.click(); };
  return <div className="flex flex-col gap-2">
    <input
      ref={inputRef}
      type="file"
      multiple
      className="hidden"
      disabled={disabled}
      onChange={event => { addList(event.target.files); event.target.value = ''; }}
    />
    {files.length > 0 && <div className="flex flex-col gap-1">
      {files.map((file, index) => <div key={`${file.name}-${file.size}-${index}`} className="flex items-center gap-sm rounded border border-alpha-2 py-1.5 ps-3 pe-1.5">
        {/* web-live-482626c0a9 cc955ede6-BZqL6u1U.js#Q: file icon uses text-secondary */}
        <CdsIcon name="File" size="sm" className="shrink-0 text-secondary" />
        <CdsOverflowTooltip className="flex-1 text-body text-secondary">{file.name}</CdsOverflowTooltip>
        <CdsButton
          iconOnly
          icon="X"
          variant="ghost"
          size="sm"
          aria-label={t('Remove {fileName}', { fileName: file.name })}
          onClick={() => removeAt(index)}
          disabled={disabled}
          className="shrink-0"
        />
      </div>)}
    </div>}
    <div
      role="button"
      tabIndex={disabled ? -1 : 0}
      aria-disabled={disabled}
      onClick={disabled ? undefined : openPicker}
      onKeyDown={event => {
        if (!disabled && (event.key === 'Enter' || event.key === ' ')) {
          event.preventDefault();
          openPicker();
        }
      }}
      onDragOver={event => { event.preventDefault(); event.stopPropagation(); if (!disabled) setDragging(true); }}
      onDragLeave={event => { event.preventDefault(); event.stopPropagation(); setDragging(false); }}
      onDrop={event => {
        event.preventDefault();
        event.stopPropagation();
        setDragging(false);
        if (!disabled) addList(event.dataTransfer?.files);
      }}
      // web-live-482626c0a9 cc955ede6-BZqL6u1U.js#Q: dropzone idle tone uses text-secondary
      className={`flex items-center justify-center gap-sm rounded border border-dashed px-3 py-6 text-body transition-colors duration-fast ${dragging ? 'border-accent bg-fill-ghost-hover text-secondary' : 'border-alpha-3 text-secondary hover:bg-fill-ghost-hover hover:text-primary'} ${disabled ? 'opacity-50' : ''}`}
    >
      <CdsIcon name="Add" size="sm" />
      <span>{t('Drop files here or click to browse')}</span>
    </div>
  </div>;
}

// Uploads the staged files as the project page's drop path does (source-projects.jsx handleFiles): each file is read on
// its own, so one unreadable or oversize file leaves the others in; answers the messages for what stayed behind.
async function attachSelectedFiles(call, projectId, files) {
  const messages = [], payload = [];
  for (const file of files) {
    if (file.size > KNOWLEDGE_MAX_FILE_BYTES) { messages.push(knowledgeFailureMessage({ name: file.name, reason: 'too_large' })); continue; }
    try { payload.push({ name: file.name, bytes: new Uint8Array(await file.arrayBuffer()) }); }
    catch { messages.push(knowledgeUnreadableMessage(file.name)); }
  }
  if (payload.length) {
    try {
      const result = await call('local-projects', { action: 'knowledge-add-content', id: projectId, files: payload });
      messages.push(...(result?.failed ?? []).map(knowledgeFailureMessage));
    } catch (failure) { messages.push(failure?.message || knowledgeFailureMessage({ name: '', reason: 'failed' })); }
  }
  return messages;
}

/**
 * Inner step body exported separately so SSR tests can inspect each SpaceOnboardingModal step directly.
 */
export function SpaceOnboardingBody({
  step,
  hasChooser,
  name,
  setName,
  instructions,
  setInstructions,
  folder,
  onChooseFolder,
  files,
  setFiles,
  memoryOn,
  busy,
  error,
  onSelectStep,
  onBack,
  onClose,
  onSubmit,
  nameRef,
  onNameManualEdit,
}) {
  if (step === 'chooser') {
    // cc955ede6-Dmg_vJXr.js#Y: two option cards ("Start from scratch", "Use an existing folder").
    return <div className="grid auto-rows-fr gap-2" data-new-project-dialog="" data-onboarding-step="chooser">
      <ChoiceCard
        icon={<CdsIcon name="Add" size="md" bold />}
        title={t('Start from scratch')}
        description={t('Set up a new folder with instructions and files.')}
        onClick={() => onSelectStep('create-new')}
      />
      <ChoiceCard
        icon={<CdsIcon name="Folder" size="md" />}
        title={t('Use an existing folder')}
        description={t('Give Claude a folder you already work from.')}
        onClick={() => onSelectStep('existing-folder')}
      />
    </div>;
  }

  if (step === 'existing-folder') {
    // cc955ede6-Dmg_vJXr.js#Q + c259d3b84-Da1S9iqd.js#R: folder chooser first, then Name/Instructions/Add files.
    const canSubmit = !busy && !!name.trim() && !!folder;
    return <form
      className="surface-project-form flex flex-col gap-md"
      onSubmit={event => { event.preventDefault(); onSubmit(); }}
      data-new-project-dialog=""
      data-onboarding-step="existing-folder"
    >
      {folder ? <CdsField>
        <CdsFieldLabel>{t('Local folder')}</CdsFieldLabel>
        <div className="flex items-center gap-sm">
          <CdsTextInput dir="ltr" value={folder} readOnly className="min-w-0 flex-1" />
          <CdsButton type="button" variant="secondary" onClick={onChooseFolder} disabled={busy}>{t('Change')}</CdsButton>
        </div>
      </CdsField> : <CdsButton type="button" variant="secondary" onClick={onChooseFolder} disabled={busy} className="w-full">
        {t('Choose folder')}
      </CdsButton>}
      <div className={folder ? 'contents' : 'hidden'}>
        <CdsTextInputField
          ref={nameRef}
          required
          maxLength={200}
          label={t('Name')}
          value={name}
          onChange={event => { setName(event.target.value); onNameManualEdit?.(); }}
          placeholder={t('Project name')}
          disabled={busy}
        />
        <CdsTextAreaField
          label={t('Instructions')}
          rows={3}
          maxLength={16000}
          value={instructions}
          onChange={event => setInstructions(event.target.value)}
          placeholder={t('Tell Claude how to work in this project (optional)')}
          disabled={busy}
        />
        <CdsField>
          <CdsFieldLabel>{t('Add files')}</CdsFieldLabel>
          <FileDropArea files={files} onFilesChange={setFiles} disabled={busy} />
        </CdsField>
      </div>
      {error && <p role="alert" className="text-danger text-body">{error}</p>}
      <SourceDialogFooter className={`flex-row justify-end gap-sm ${!folder && !hasChooser ? 'hidden' : ''}`}>
        <CdsButton variant="secondary" type="button" onClick={hasChooser ? onBack : onClose} disabled={busy}>
          {hasChooser ? t('Back') : t('Cancel')}
        </CdsButton>
        {folder && <CdsButton variant="primary" type="submit" disabled={!canSubmit} busy={busy} busyLabel={t('Creating project…')}>
          {t('Create project')}
        </CdsButton>}
      </SourceDialogFooter>
    </form>;
  }

  // cc955ede6-Dmg_vJXr.js#X: "Start a new project" form.
  const canSubmit = !busy && !!name.trim();
  return <form
    className="surface-project-form flex flex-col gap-md"
    onSubmit={event => { event.preventDefault(); onSubmit(); }}
    data-new-project-dialog=""
    data-onboarding-step="create-new"
  >
    <CdsTextInputField
      ref={nameRef}
      required
      autoFocus
      maxLength={200}
      label={t('Name')}
      value={name}
      onChange={event => setName(event.target.value)}
      placeholder={t('Project name')}
      disabled={busy}
    />
    <CdsTextAreaField
      label={t('Instructions')}
      rows={3}
      maxLength={16000}
      value={instructions}
      onChange={event => setInstructions(event.target.value)}
      placeholder={t('Tell Claude how to work in this project (optional)')}
      disabled={busy}
    />
    <CdsField>
      <CdsFieldLabel>{t('Add files')}</CdsFieldLabel>
      <FileDropArea files={files} onFilesChange={setFiles} disabled={busy} />
    </CdsField>
    <ProjectLocationField location={folder} spaceName={name} onChoose={onChooseFolder} disabled={busy} />
    {error && <p role="alert" className="text-danger text-body">{error}</p>}
    <SourceDialogFooter className="flex-row items-center">
      {memoryOn !== null && <MemoryStatus enabled={memoryOn} />}
      <div className="ms-auto flex gap-sm">
        <CdsButton variant="secondary" type="button" onClick={hasChooser ? onBack : onClose} disabled={busy}>
          {hasChooser ? t('Back') : t('Cancel')}
        </CdsButton>
        <CdsButton variant="primary" type="submit" disabled={!canSubmit} busy={busy} busyLabel={t('Working…')}>
          {t('Create')}
        </CdsButton>
      </div>
    </SourceDialogFooter>
  </form>;
}

export function onboardingDialogMeta(step, memoryOn = true) {
  if (step === 'chooser') {
    return {
      title: t('Create a new project'),
      description: t('A dedicated place for ongoing work, where context builds over time. Files and instructions stay in a folder on your computer.'),
    };
  }
  if (step === 'existing-folder') {
    const lead = t('Choose a folder and Claude will treat its files as project context. Add instructions to shape how Claude approaches the work.');
    const tail = memoryOn === true ? ` ${t('Claude will remember context across chats.')}` : '';
    return {
      title: t('Use an existing folder'),
      description: `${lead}${tail}`,
    };
  }
  return {
    title: t('Start a new project'),
    description: undefined,
  };
}

/** call: main's desktop call; onCreated(project) after local-projects create answered. */
export function SourceNewProjectDialog({ call, initialName = '', initialStep, onClose, onCreated }) {
  const hasPrefilledName = String(initialName ?? '').trim().length > 0;
  const defaultStep = initialStep ?? (hasPrefilledName ? 'create-new' : 'chooser');
  const hasChooser = defaultStep === 'chooser';
  const [step, setStep] = useState(defaultStep);
  const [name, setName] = useState(initialName);
  const [nameTouched, setNameTouched] = useState(hasPrefilledName);
  const [instructions, setInstructions] = useState('');
  const [folder, setFolder] = useState('');
  const [files, setFiles] = useState([]);
  const [memoryOn, setMemoryOn] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const nameRef = useRef(null);
  const toasts = useSourceToasts();

  useEffect(() => {
    let active = true;
    Promise.resolve(call?.('chat-memory', { op: 'state' }))
      .then(value => {
        if (!active || !value?.settings) return;
        setMemoryOn(value.settings.enabled === true && value.settings.paused !== true);
      })
      .catch(() => {});
    return () => { active = false; };
  }, [call]);

  async function chooseFolder() {
    try {
      const value = await call('folder', { additional: true });
      if (!value) return;
      setFolder(value);
      if (step === 'existing-folder' && !nameTouched) setName(folderBasename(value));
    } catch (failure) {
      setError(failure.message);
    }
  }

  async function create() {
    if (busy || !name.trim() || (step === 'existing-folder' && !folder)) return;
    setBusy(true);
    setError('');
    try {
      const project = await call('local-projects', {
        action: 'create',
        name,
        instructions,
        folder,
      });
      // The project exists either way; the files that didn't make it in are each named in an error toast (the dialog
      // closes on onCreated).
      const notices = files.length && project?.id ? await attachSelectedFiles(call, project.id, files) : [];
      for (const message of new Set(notices)) toasts?.add?.(message, { variant: 'danger' });
      await onCreated(project);
    } catch (failure) {
      setError(failure.message);
      setBusy(false);
    }
  }

  const meta = onboardingDialogMeta(step, memoryOn);

  return <SourceDialog
    title={meta.title}
    description={meta.description}
    size="md"
    density="comfortable"
    onClose={busy ? undefined : onClose}
  >
    <SpaceOnboardingBody
      step={step}
      hasChooser={hasChooser}
      name={name}
      setName={setName}
      instructions={instructions}
      setInstructions={setInstructions}
      folder={folder}
      onChooseFolder={chooseFolder}
      files={files}
      setFiles={setFiles}
      memoryOn={memoryOn}
      busy={busy}
      error={error}
      onSelectStep={next => { setError(''); setStep(next); }}
      onBack={() => { setError(''); setStep('chooser'); }}
      onClose={onClose}
      onSubmit={create}
      nameRef={nameRef}
      onNameManualEdit={() => setNameTouched(true)}
    />
  </SourceDialog>;
}
