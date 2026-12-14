import React, { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { SourceDialog, SourceDialogFooter, SourceConfirmationDialog } from './source-dialog.jsx';
// W14-code r6 R6DC-02: ca690a791's footer / confirm buttons are shared-frame Uu (E41 direct import), not the host replica.
import { CdsButton as Button, CdsIcon, CdsTextLink } from './cds-core.mjs'; // 4.16336.0 host wiring (frame): cds-core Button (Xu), TextLink (Lg)
import { EnvironmentField as Field, EnvironmentLabel as Label, EnvironmentFieldError as FieldError, EnvironmentTextInput as TextInput } from './generated/code-current/environment-field-controls.mjs';
import { EnvironmentFooter } from './generated/code-current/environment-form-layout.mjs';
import { EnvironmentFolderField, EnvironmentFolderList, EnvironmentEmptyFolders, EnvironmentFolderRow, EnvironmentFolderControls, environmentAddFolderSelect } from './generated/code-current/environment-folder-view.mjs';
import { environmentDraft, environmentDraftDirty, environmentTarget, environmentBranchOrder, environmentDefaultBranch, environmentBranchLabel,
  environmentNotRepositoryNote, withoutFolderSettings, environmentDialogClass, environmentLabelClass, environmentFolderLabelClass,
  pinnedPopupHeightProperty, useCenteredEnvironmentHeight } from './generated/code-current/environment-dialog-model.mjs';
import { availableEnvironmentName, sameEnvironmentName } from '../electron/generated/environment-presets.mjs';
import { environmentBasename } from '../electron/generated/environment-basename.mjs';
import { environmentParent } from '../electron/generated/environment-parent.mjs';
import {
  ANTIGRAVITY_CLOUD_DEFAULT_LABEL,
  ANTIGRAVITY_CLOUD_WORKER_PREFIX,
  encodeAntigravityCloudWorkerId,
  normalizeCloudBranch,
  normalizeGitHubRepoKey,
  parseAntigravityCloudWorker,
} from '../electron/antigravity-cloud-model.mjs';
import { environmentFolderRoot, environmentGitInfo } from './saved-environment-model.mjs';
import { StartMessage, useStartIntl } from './source-code-start-adapters.jsx';
import { EnvironmentSelect } from './source-environment-folder-adapters.jsx';
import { t } from '../electron/i18n/index.mjs';
import './source-saved-environment-dialog.css';

const DEFAULT_CLOUD_WORKER = `environment:${ANTIGRAVITY_CLOUD_WORKER_PREFIX}`;

function cloudProjectFromWorker(cloudWorker) {
  if (typeof cloudWorker !== 'string' || !cloudWorker.startsWith('environment:')) return '';
  return parseAntigravityCloudWorker({ type: 'environment', id: cloudWorker.slice('environment:'.length) }).project;
}

// ca690a791 fn, local kind (2.42304.0), with folderCheckouts off (the host saves no per-folder checkouts) and saveScoped
// off. When cloudEnabled is true (Antigravity core) or when editing a saved cloud environment, the dialog also supports
// creating and editing Antigravity Remote Agents cloud environments (target.kind === 'cloud').
export function SourceSavedEnvironmentDialog({ editing = null, initialTarget, initialSettings = {}, environments = [], recentFolders = [], recentRepos = [], cloudEnabled = false, call, onSave, onDelete, onDeleteAsk, onClose, onVariables }) {
  const supportsCloud = cloudEnabled || editing?.target?.kind === 'cloud' || initialTarget?.kind === 'cloud';
  const [opening] = useState(() => {
    const kinds = supportsCloud ? ['local', 'cloud'] : ['local'];
    const base = environmentDraft(editing?.target ?? initialTarget, kinds, editing?.settings ?? initialSettings, editing?.name);
    if (base.kind === 'cloud' && !base.cloudWorker) {
      return { ...base, cloudWorker: DEFAULT_CLOUD_WORKER };
    }
    return base;
  });
  const [draft, setDraft] = useState(opening), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const [confirm, setConfirm] = useState(null), [repository, setRepository] = useState(null);
  const [popup, setPopup] = useState(null);
  const [kindRecenter, setKindRecenter] = useState(false);
  const [repoInput, setRepoInput] = useState('');
  const [repoBranchInput, setRepoBranchInput] = useState('');
  const [repoError, setRepoError] = useState('');
  // Ot's view is `${kind} ${page}`; the host has the main page only (environment variables open their own dialog).
  // When switching between Local and Cloud kinds, briefly toggle `open` so useCenteredEnvironmentHeight drops the
  // shorter kind's pinned height and re-centers cleanly instead of shifting downward off-center.
  useCenteredEnvironmentHeight({ popup, open: !kindRecenter, view: `${draft.kind} main` });
  useLayoutEffect(() => {
    if (!kindRecenter) return;
    if (popup) {
      popup.style.removeProperty('height');
      popup.style.removeProperty('margin-top');
      popup.style.removeProperty(pinnedPopupHeightProperty);
    }
    setKindRecenter(false);
  }, [kindRecenter, popup]);
  const nameRef = useRef(null), intl = useStartIntl(), descriptionId = useId();
  const isCloud = draft.kind === 'cloud';
  const remoteProject = isCloud ? cloudProjectFromWorker(draft.cloudWorker) : '';
  const change = next => { setDraft(previous => ({ ...previous, ...next })); setError(''); };
  const changeSettings = next => { setDraft(previous => ({ ...previous, settings: { ...previous.settings, ...next } })); setError(''); };
  const switchKind = nextKind => {
    if (editing || nextKind === draft.kind || !supportsCloud) return;
    setError('');
    setRepoError('');
    setKindRecenter(true);
    setDraft(previous => ({
      ...previous,
      kind: nextKind,
      cloudWorker: nextKind === 'cloud' ? (previous.cloudWorker || DEFAULT_CLOUD_WORKER) : previous.cloudWorker,
    }));
  };
  const setRemoteProject = value => {
    const encoded = encodeAntigravityCloudWorkerId(value);
    if (!encoded) {
      setError(t('Remote project name cannot contain line breaks or exceed 200 characters.'));
      return;
    }
    change({ cloudWorker: `environment:${encoded}` });
  };
  const target = environmentTarget(draft, false, false);
  const takenNames = environments.filter(row => row.id !== editing?.id).map(row => row.name);
  const cloudBaseName = useMemo(() => {
    if (remoteProject) return remoteProject;
    const firstRepo = draft.repos[0]?.key;
    if (firstRepo) return firstRepo.split('/').pop() || firstRepo;
    return t(ANTIGRAVITY_CLOUD_DEFAULT_LABEL);
  }, [remoteProject, draft.repos]);
  const name = draft.nameDirty
    ? draft.name
    : isCloud
      ? availableEnvironmentName(cloudBaseName, target ?? { kind: 'cloud', worker: { type: 'environment', id: ANTIGRAVITY_CLOUD_WORKER_PREFIX }, repos: [] }, takenNames)
      : availableEnvironmentName(environmentBasename(draft.folder ?? ''), target ?? { kind: 'local', cwd: '' }, takenNames);
  const duplicate = takenNames.some(other => sameEnvironmentName(other, name));
  const valid = !!target && !!name.trim() && !duplicate;
  const dirty = environmentDraftDirty(opening, draft) || (opening.kind !== draft.kind);
  const repo = !isCloud && repository?.cwd === draft.folder ? repository : null;
  const gitInfo = environmentGitInfo(repo);
  const branches = useMemo(() => environmentBranchOrder(repo?.branches ?? [], draft.settings.branch), [repo, draft.settings.branch]);
  // fn li / di / fi / pi for a local folder (no variant, no WSL): the worktree choice, the "Not a Git repository" note
  // when the folder is known to be outside a repository, the inline branch picker and the Worktree checkbox.
  const worktree = draft.settings.worktree ?? false;
  const note = !isCloud && environmentFolderRoot(repo, draft.folder) === null && draft.settings.worktree !== true && !draft.settings.branch
    ? environmentNotRepositoryNote(intl) : undefined;
  const branch = !isCloud && note === undefined && branches.length > 0 ? {
    value: draft.settings.branch ?? '',
    ...environmentBranchLabel(intl, { worktree, defaultBranch: environmentDefaultBranch(gitInfo, repo?.branches ?? [], 'local'), headBranch: gitInfo?.branch }),
    branches, typed: false,
    searchLabel: intl.formatMessage({ defaultMessage: 'Search branches…', id: 'NNBHaPuMiG' }),
    // 3.6556.2 ca690a791 I / Ht: the branch picker's empty state.
    emptyMessage: intl.formatMessage({ defaultMessage: 'No matching branches', id: 'ueb6I/aqiQ' }),
    onChange: value => changeSettings({ branch: value || undefined }),
  } : undefined;
  const worktreeBox = !isCloud && note === undefined ? { checked: worktree, onChange: checked => changeSettings({ worktree: checked }) } : undefined;
  useEffect(() => {
    if (isCloud) return undefined;
    let live = true;
    setRepository(null);
    if (draft.folder) call('workspace-info', { cwd: draft.folder }).then(info => { if (live) setRepository({ ...info, cwd: draft.folder }); }, reason => { if (live) setError(reason.message); });
    return () => { live = false; };
  }, [draft.folder, call, isCloud]);
  const requestClose = () => { if (!busy) dirty ? setConfirm('discard') : onClose(); };
  const save = async () => {
    if (!valid || busy) return;
    setBusy(true); setError('');
    try { await onSave({ name: name.trim(), target, settings: isCloud ? {} : draft.settings }); onClose(); }
    catch (reason) { setError(reason.message); setConfirm(null); }
    finally { setBusy(false); }
  };
  // W14-code r2 closeout-2 (fr2-09): ca690a791 I `Ii`. With onDeleteAsk (cc43287c9 Wa → c6aeda0b7 runEnvironmentDelete)
  // the Delete environment button is busy ("Checking sessions…", Pi === Mi.n) while it looks for sessions started from
  // the environment; it answers true when it handled the delete (its own question, or a cancel), else the plain confirm
  // (mr(!0)) follows. `Ei` invalidates the answer once the dialog goes (the effect cleanup `Ei.current += 1`).
  const [checking, setChecking] = useState(false), askEpoch = useRef(0);
  useEffect(() => () => { askEpoch.current += 1; }, []);
  const askDelete = () => {
    if (!editing || !onDeleteAsk) { setConfirm('delete'); return; }
    const epoch = askEpoch.current, current = () => askEpoch.current === epoch;
    setChecking(true);
    const settle = handled => { if (!current()) return; setChecking(false); if (!handled) setConfirm('delete'); };
    onDeleteAsk(editing, onClose, current).then(settle, () => settle(false));
  };
  const remove = async () => {
    if (busy) return;
    setBusy(true); setError('');
    try { await onDelete(editing.id); onClose(); }
    catch (reason) { setError(reason.message); setConfirm(null); }
    finally { setBusy(false); }
  };
  const addFolder = async path => {
    try {
      const folder = await call('folder', { additional: true, ...(path ? { path } : {}) });
      if (!folder) return;
      setDraft(previous => !previous.folder ? { ...previous, folder }
        : { ...previous, additionalFolders: [...new Set([...previous.additionalFolders, folder])].filter(dir => dir !== previous.folder) });
    } catch (reason) { setError(reason.message); }
  };
  // fn ji (primary) and St's onRemove (additional): the next folder is promoted with its own settings dropped; the
  // primary settings stay because folderCheckouts is off.
  const removeFolder = index => {
    if (index === 0) {
      const [next, ...rest] = draft.additionalFolders;
      change(next === undefined ? { folder: null } : { folder: next, additionalFolders: rest, folderSettings: withoutFolderSettings(draft.folderSettings, next) });
    } else {
      const folder = draft.additionalFolders[index - 1];
      change({ additionalFolders: draft.additionalFolders.filter((_, i) => i !== index - 1), folderSettings: withoutFolderSettings(draft.folderSettings, folder) });
    }
  };
  const addCloudRepo = (rawKey, rawBranch = '') => {
    const key = normalizeGitHubRepoKey(rawKey);
    if (!key) {
      setRepoError(t('Enter a GitHub repository like owner/repo or a github.com URL.'));
      return false;
    }
    if (draft.repos.some(entry => entry.key.toLowerCase() === key.toLowerCase())) {
      setRepoError(t('This repository is already added.'));
      return false;
    }
    const cleanBranch = normalizeCloudBranch(rawBranch);
    setRepoError('');
    change({ repos: [...draft.repos, { key, branch: cleanBranch }] });
    return true;
  };
  const handleAddCloudRepo = () => {
    if (addCloudRepo(repoInput, repoBranchInput)) {
      setRepoInput('');
      setRepoBranchInput('');
    }
  };
  const removeCloudRepo = key => {
    setRepoError('');
    change({ repos: draft.repos.filter(entry => entry.key !== key) });
  };
  const suggestedRepos = useMemo(() => {
    if (!isCloud || !Array.isArray(recentRepos) || !recentRepos.length) return [];
    const existing = new Set(draft.repos.map(entry => entry.key.toLowerCase()));
    const seen = new Set();
    const out = [];
    for (const entry of recentRepos) {
      const key = normalizeGitHubRepoKey(typeof entry === 'string' ? entry : entry?.key);
      if (!key) continue;
      const lower = key.toLowerCase();
      if (existing.has(lower) || seen.has(lower)) continue;
      seen.add(lower);
      out.push({ key, branch: typeof entry === 'object' ? normalizeCloudBranch(entry?.branch) : '' });
      if (out.length >= 6) break;
    }
    return out;
  }, [isCloud, recentRepos, draft.repos]);
  const folderName = path => environmentBasename(path) || path;
  // fn Er: the recent folders not already listed; a basename shared by two recent folders gets its parent folder as the
  // row's description (shared-18 An). The host rows carry no displayName.
  const addItems = useMemo(() => {
    const listed = [...(draft.folder ? [draft.folder] : []), ...draft.additionalFolders], counts = new Map();
    for (const { path } of recentFolders) { const name = environmentBasename(path); counts.set(name, (counts.get(name) ?? 0) + 1); }
    return recentFolders.filter(row => !listed.includes(row.path)).map(row => {
      const label = row.displayName ?? environmentBasename(row.path), shared = !row.displayName && (counts.get(label) ?? 0) > 1;
      return { value: row.path, label, description: shared ? environmentParent(row.path) ?? undefined : undefined };
    });
  }, [recentFolders, draft.folder, draft.additionalFolders]);
  // ca690a791 Ln(e, t, n, r) `if (!(e > 0)) return t > 0 ? n : r` with (addItems.length, draft.folder ?
  // recentFolders.length : 0, "No other recent folders" zOtgVycaRs, "No recent folders" 3Y7pYU5W5A).
  const addEmptyMessage = addItems.length > 0 ? undefined : draft.folder && recentFolders.length > 0
    ? intl.formatMessage({ defaultMessage: 'No other recent folders', id: 'zOtgVycaRs' })
    : intl.formatMessage({ defaultMessage: 'No recent folders', id: '3Y7pYU5W5A' });
  return <>
    <SourceDialog title={t(editing ? 'Edit environment' : 'New environment')} size="md" density="comfortable" className={`saved-environment-dialog ${environmentDialogClass}`}
      popupRef={setPopup} initialFocusRef={editing ? nameRef : undefined} onClose={requestClose} showClose={!busy}>
      <form className="contents" onSubmit={event => { event.preventDefault(); void save(); }}>
        <div className="flex flex-1 flex-col pt-md in-data-cds-fizzy:pt-0 min-h-0">
          <div className="flex flex-1 flex-col gap-md min-h-0">
            {supportsCloud && !editing && (
              <div className="sed-kind-tabs" role="group" aria-label={t('Environment type')}>
                <button type="button" className="sed-kind-tab" data-testid="env-dialog-kind-local" aria-pressed={!isCloud} disabled={busy} onClick={() => switchKind('local')}>
                  <CdsIcon name="Laptop" size="sm" />
                  <span>{t('Local')}</span>
                </button>
                <button type="button" className="sed-kind-tab" data-testid="env-dialog-kind-cloud" aria-pressed={isCloud} disabled={busy} onClick={() => switchKind('cloud')}>
                  <CdsIcon name="Cloud" size="sm" />
                  <span>{t('Cloud')}</span>
                </button>
              </div>
            )}
            <Field className="gap-sm" invalid={duplicate || undefined} disabled={busy}>
              <div className={environmentLabelClass}><Label>{t('Name')}</Label>{duplicate && <FieldError match role="alert" className="ms-auto">{t('Another environment has this name.')}</FieldError>}</div>
              <TextInput ref={nameRef} size="lg" value={name} placeholder={t(isCloud ? 'My cloud project' : 'My app')} onChange={event => change({ name: event.target.value, nameDirty: true })}
                onFocus={editing ? event => event.currentTarget.select() : undefined} autoComplete="off" data-1p-ignore="true" data-lpignore="true" />
            </Field>
            <div className="flex flex-1 flex-col min-h-0" data-testid="environment-kind-fields" tabIndex={-1}>
              <div className="-mx-pad-xl flex min-h-[6rem] flex-1 flex-col overflow-y-auto overflow-x-hidden scroll-fade-y px-xl pt-3 supports-[min-height:calc-size(auto,size)]:min-h-[calc-size(min-content,min(size,6rem))] -mt-3 mb-0 gap-md pb-lg">
                {isCloud ? <>
                  <Field className="gap-sm" disabled={busy}>
                    <div className={environmentLabelClass}><Label>{t('Remote project')}</Label></div>
                    <TextInput size="lg" value={remoteProject} placeholder={t('Default remote project (auto)')} data-testid="env-dialog-cloud-project"
                      onChange={event => setRemoteProject(event.target.value)} autoComplete="off" data-1p-ignore="true" data-lpignore="true" />
                  </Field>
                  <EnvironmentFolderField label={t('GitHub repositories')} labelClassName={environmentFolderLabelClass}>
                    <div className="flex flex-col gap-sm">
                      <div className="sed-cloud-repo-form">
                        <TextInput size="md" value={repoInput} placeholder="owner/repo" aria-label={t('GitHub repository')} data-testid="env-dialog-cloud-repo"
                          onChange={event => { setRepoInput(event.target.value); if (repoError) setRepoError(''); }}
                          onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); handleAddCloudRepo(); } }}
                          autoComplete="off" data-1p-ignore="true" data-lpignore="true" />
                        <div className="sed-cloud-repo-branch">
                          <TextInput size="md" value={repoBranchInput} placeholder={t('Branch')} aria-label={t('Branch (optional)')} data-testid="env-dialog-cloud-branch"
                            onChange={event => setRepoBranchInput(event.target.value)}
                            onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); handleAddCloudRepo(); } }}
                            autoComplete="off" data-1p-ignore="true" data-lpignore="true" />
                        </div>
                        <Button variant="secondary" size="md" type="button" disabled={busy || !repoInput.trim()} onClick={handleAddCloudRepo} data-testid="env-dialog-cloud-repo-add">{t('Add')}</Button>
                      </div>
                      {repoError && <div className="text-footnote text-danger" role="alert">{repoError}</div>}
                      {suggestedRepos.length > 0 && (
                        <div className="sed-cloud-suggestions">
                          {suggestedRepos.map(item => (
                            <button key={item.key} type="button" className="sed-cloud-suggestion" disabled={busy}
                              onClick={() => addCloudRepo(item.key, item.branch)}>
                              <CdsIcon name="Add" size="xs" />
                              <span>{item.key}{item.branch ? `@${item.branch}` : ''}</span>
                            </button>
                          ))}
                        </div>
                      )}
                      {draft.repos.length > 0 ? (
                        <EnvironmentFolderList>
                          {draft.repos.map(entry => (
                            <EnvironmentFolderRow key={entry.key} icon="Github" name={entry.key} title={entry.branch ? `${entry.key}@${entry.branch}` : entry.key}
                              end={<div className="flex min-h-7 items-center gap-xs">
                                {entry.branch && <span className="sed-cloud-repo-branch-tag">{entry.branch}</span>}
                                <Button variant="ghost" iconOnly icon="X" size="xs" aria-label={t('Remove {item}', { item: entry.key })} onClick={() => removeCloudRepo(entry.key)} />
                              </div>} />
                          ))}
                        </EnvironmentFolderList>
                      ) : (
                        <EnvironmentEmptyFolders>{t('Optional. Attach repositories to keep track of them, or bind them inside the cloud session with /projects.')}</EnvironmentEmptyFolders>
                      )}
                    </div>
                  </EnvironmentFolderField>
                  <div className="empty:hidden"><p className="pt-xs text-footnote text-muted-as-secondary" id={descriptionId}>
                    {t('Runs agy --remote-agent on Google’s cloud using your signed-in personal Google account (AI Pro / Ultra). Use /projects inside the session to connect GitHub or Drive resources.').split(/(agy --remote-agent)/g).map((part, i) => (
                      part === 'agy --remote-agent' ? <span key={i} className="whitespace-nowrap">{part}</span> : part
                    ))}
                  </p></div>
                </> : <>
                  <EnvironmentFolderField label={t('Folders')} labelClassName={environmentFolderLabelClass}
                    add={<EnvironmentSelect {...environmentAddFolderSelect} aria-label={intl.formatMessage({ defaultMessage: 'Add', id: '2/2yg+qAwp' })} items={addItems}
                      onChange={path => { if (path !== null) void addFolder(path); }} emptyMessage={addEmptyMessage}
                      footer={({ close }) => <EnvironmentSelect.FooterAction icon="Folder" aria-label={intl.formatMessage({ defaultMessage: 'Choose a folder', id: 'YjjTU9NztP' })}
                        onClick={() => { close(); void addFolder(); }}><StartMessage defaultMessage="Choose…" id="8tJfYE1sr+" /></EnvironmentSelect.FooterAction>} />}>
                    {draft.folder ? <EnvironmentFolderList>
                      <EnvironmentFolderRow icon="Folder" name={environmentBasename(draft.folder)} title={draft.folder}
                        end={<EnvironmentFolderControls label={environmentBasename(draft.folder)} note={note} branch={branch} worktree={worktreeBox} onRemove={() => removeFolder(0)} />} />
                      {draft.additionalFolders.map((folder, index) => <EnvironmentFolderRow key={folder} icon="Folder" name={folderName(folder)} title={folder}
                        end={<EnvironmentFolderControls label={folderName(folder)} onRemove={() => removeFolder(index + 1)} />} />)}
                    </EnvironmentFolderList> : <EnvironmentEmptyFolders>{intl.formatMessage({ defaultMessage: 'Choose the folder the session starts in.', id: 'fe35lQuqJN' })}</EnvironmentEmptyFolders>}
                  </EnvironmentFolderField>
                  {/* ca690a791 Sn (localVariablesElsewhere: the host keeps its variables global): one rich-text p whose <link> is
                      the CDS TextLink, in `empty:hidden`. */}
                  <div className="empty:hidden"><p className="pt-xs text-footnote text-muted-as-secondary" id={descriptionId}>{intl.formatMessage({
                    defaultMessage: 'Environment variables apply to every local session. <link>Edit</link>', id: '/j5fP/x1iw' },
                    { link: chunks => <CdsTextLink onClick={onVariables}>{chunks}</CdsTextLink> })}</p></div>
                </>}
                {error && <div className="text-footnote text-danger" role="alert">{error}</div>}
              </div>
              <EnvironmentFooter align={editing ? 'between' : 'end'}>
                {editing && <Button variant="ghost" className="text-danger" disabled={busy} busy={checking}
                  busyLabel={intl.formatMessage({ defaultMessage: 'Checking sessions…', id: 'lWUSXi8ySN' })} onClick={askDelete}>{t('Delete environment')}</Button>}
                <div className="flex gap-sm"><Button variant="secondary" disabled={busy} onClick={requestClose}>{t('Cancel')}</Button><Button variant="primary" busy={busy} disabled={!valid || busy} type="submit">{t(editing ? 'Save' : 'Create environment')}</Button></div>
              </EnvironmentFooter>
            </div>
          </div>
        </div>
      </form>
    </SourceDialog>
    {confirm === 'delete' && <SourceConfirmationDialog title={t('Delete environment?')} body={t('“{name}” will be deleted. Sessions started from it are kept. This can’t be undone.', { name: editing.name })}
      confirmLabel={t('Delete environment')} confirmVariant="danger" pending={busy} onCancel={() => setConfirm(null)} onConfirm={remove} layer={{ base: 100, z: 180 }} />}
    {/* ca690a791 Ut: verb "create" asks "Create this environment?" (Cm1C4zvHZs) with "Create environment" (XAHe3+PZvG),
        an edit "Save changes?" (oXIjcLZWxh) with "Save" (jvo0vs3nF0); without a valid save it is the Discard confirm. */}
    {confirm === 'discard' && <SourceDialog alert size="sm" density="compact" title={t(valid ? (editing ? 'Save changes?' : 'Create this environment?') : 'Discard unsaved changes?')}
      description={valid ? undefined : t('Your changes haven’t been saved and will be lost.')} showClose={false} onClose={() => { if (!busy) setConfirm(null); }} layer={{ base: 100, z: 180 }}>
      <SourceDialogFooter align="between"><Button variant="danger" disabled={busy} onClick={onClose}>{t('Discard')}</Button><div className="flex items-center gap-sm"><Button variant="secondary" data-autofocus="" disabled={busy} onClick={() => setConfirm(null)}>{t('Keep editing')}</Button>
        {valid && <Button variant="primary" busy={busy} disabled={busy} onClick={save}>{t(editing ? 'Save' : 'Create environment')}</Button>}</div></SourceDialogFooter></SourceDialog>}
  </>;
}
