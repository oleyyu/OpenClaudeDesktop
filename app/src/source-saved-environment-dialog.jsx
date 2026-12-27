import React, { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { SourceDialog, SourceDialogFooter, SourceConfirmationDialog } from './source-dialog.jsx';
// W14-code r6 R6DC-02: ca690a791's footer / confirm buttons are shared-frame Uu (E41 direct import), not the host replica.
import { CdsButton as Button, CdsIcon, CdsTabs, CdsTextLink } from './cds-core.mjs'; // 4.16336.0 host wiring (frame): cds-core Button (Xu), Tabs (Ar), TextLink (Lg)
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

function validateRemoteProject(raw) {
  const value = typeof raw === 'string' ? raw : '';
  const trimmed = value.trim();
  if (!trimmed) return { valid: true, workerId: ANTIGRAVITY_CLOUD_WORKER_PREFIX, error: '' };
  if (/[\0\r\n]/.test(value) || trimmed.length > 200) {
    return { valid: false, workerId: null, error: t('Remote project name cannot contain line breaks or exceed 200 characters.') };
  }
  if (trimmed.startsWith('-')) {
    return { valid: false, workerId: null, error: t('Remote project name cannot start with “-”.') };
  }
  const workerId = encodeAntigravityCloudWorkerId(trimmed);
  if (!workerId) {
    return { valid: false, workerId: null, error: t('Remote project name cannot contain line breaks or exceed 200 characters.') };
  }
  return { valid: true, workerId, error: '' };
}

function localizeError(reason) {
  const message = reason?.message ? String(reason.message) : String(reason || '');
  return message ? t(message) : '';
}

// ca690a791 fn, local kind (2.42304.0), with folderCheckouts off (the host saves no per-folder checkouts) and saveScoped
// off. When cloudEnabled is true (Antigravity core) or when editing a saved cloud environment, the dialog also supports
// creating and editing Antigravity Remote Agents cloud environments (target.kind === 'cloud').
export function SourceSavedEnvironmentDialog({ editing = null, initialTarget, initialSettings = {}, environments = [], recentFolders = [], recentRepos = [], cloudEnabled = false, call, onSave, onDelete, onDeleteAsk, onClose, onVariables }) {
  const supportsCloud = cloudEnabled || editing?.target?.kind === 'cloud' || initialTarget?.kind === 'cloud';
  const [opening] = useState(() => {
    const kinds = supportsCloud ? ['local', 'cloud'] : ['local'];
    const base = environmentDraft(editing?.target ?? initialTarget, kinds, editing?.settings ?? initialSettings, editing?.name);
    if (base.kind === 'cloud') {
      const rawFallback = editing?.target?.project ?? initialTarget?.project;
      const fallbackProject = typeof rawFallback === 'string' ? rawFallback.trim() : '';
      if (!base.cloudWorker) {
        const encoded = fallbackProject ? encodeAntigravityCloudWorkerId(fallbackProject) : null;
        return { ...base, cloudWorker: `environment:${encoded || ANTIGRAVITY_CLOUD_WORKER_PREFIX}` };
      }
      if (base.cloudWorker === DEFAULT_CLOUD_WORKER && fallbackProject) {
        const encoded = encodeAntigravityCloudWorkerId(fallbackProject);
        if (encoded) return { ...base, cloudWorker: `environment:${encoded}` };
      }
    }
    return base;
  });
  const [draft, setDraft] = useState(opening), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const [confirm, setConfirm] = useState(null), [repository, setRepository] = useState(null);
  const [popup, setPopup] = useState(null);
  const [kindRecenter, setKindRecenter] = useState(false);
  const [remoteProjectInput, setRemoteProjectInput] = useState(() => (opening.kind === 'cloud' ? cloudProjectFromWorker(opening.cloudWorker) : ''));
  const [projectError, setProjectError] = useState('');
  const [repoInput, setRepoInput] = useState('');
  const [repoBranchInput, setRepoBranchInput] = useState('');
  const [repoError, setRepoError] = useState('');
  const [editingBranchKey, setEditingBranchKey] = useState(null);
  const [editingBranchDraft, setEditingBranchDraft] = useState('');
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
    if (editing || nextKind === draft.kind || !supportsCloud || busy) return;
    setError('');
    setRepoError('');
    setProjectError('');
    setEditingBranchKey(null);
    setEditingBranchDraft('');
    setKindRecenter(true);
    setDraft(previous => {
      if (nextKind === 'cloud') {
        const worker = previous.cloudWorker || DEFAULT_CLOUD_WORKER;
        setRemoteProjectInput(cloudProjectFromWorker(worker));
        return { ...previous, kind: 'cloud', cloudWorker: worker };
      }
      const nextWorker = opening.kind === 'local' && previous.cloudWorker === DEFAULT_CLOUD_WORKER && previous.repos.length === 0
        ? opening.cloudWorker
        : previous.cloudWorker;
      return { ...previous, kind: 'local', cloudWorker: nextWorker };
    });
  };
  const setRemoteProject = value => {
    setRemoteProjectInput(value);
    const checked = validateRemoteProject(value);
    if (!checked.valid) {
      setProjectError(checked.error);
      return;
    }
    setProjectError('');
    change({ cloudWorker: `environment:${checked.workerId}` });
  };
  const target = environmentTarget(draft, false, false);
  const reservedCloudNames = useMemo(() => {
    const names = new Set([ANTIGRAVITY_CLOUD_DEFAULT_LABEL, t(ANTIGRAVITY_CLOUD_DEFAULT_LABEL)]);
    return [...names].filter(Boolean);
  }, []);
  const takenNames = environments.filter(row => row.id !== editing?.id).map(row => row.name);
  const cloudAutoTakenNames = useMemo(() => [...takenNames, ...reservedCloudNames], [takenNames, reservedCloudNames]);
  const cloudBaseName = useMemo(() => {
    if (remoteProject) return remoteProject;
    const firstRepo = draft.repos[0]?.key;
    if (firstRepo) return firstRepo.split('/').pop() || firstRepo;
    return t('My cloud project');
  }, [remoteProject, draft.repos]);
  const name = draft.nameDirty
    ? draft.name
    : isCloud
      ? availableEnvironmentName(cloudBaseName, target ?? { kind: 'cloud', worker: { type: 'environment', id: ANTIGRAVITY_CLOUD_WORKER_PREFIX }, repos: [] }, cloudAutoTakenNames)
      : availableEnvironmentName(environmentBasename(draft.folder ?? ''), target ?? { kind: 'local', cwd: '' }, takenNames);
  const duplicate = takenNames.some(other => sameEnvironmentName(other, name));
  const reserved = isCloud
    && !(editing && reservedCloudNames.some(other => sameEnvironmentName(other, editing.name)))
    && reservedCloudNames.some(other => sameEnvironmentName(other, name));
  const nameInvalid = duplicate || reserved;
  const valid = !!target && !!name.trim() && !nameInvalid && !projectError;
  const uncommittedCloudEdit = isCloud && (
    repoInput.trim() !== ''
    || repoBranchInput.trim() !== ''
    || editingBranchKey !== null
    || remoteProjectInput.trim() !== remoteProject
  );
  const dirty = opening.kind === 'local' && draft.kind === 'cloud'
    ? (draft.cloudWorker !== DEFAULT_CLOUD_WORKER || draft.repos.length > 0 || draft.nameDirty || uncommittedCloudEdit)
    : (environmentDraftDirty(opening, draft) || (opening.kind !== draft.kind && !(opening.kind === 'cloud' && draft.kind === 'local' && !environmentDraftDirty(opening, draft))) || uncommittedCloudEdit);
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
    if (draft.folder) call('workspace-info', { cwd: draft.folder }).then(info => { if (live) setRepository({ ...info, cwd: draft.folder }); }, reason => { if (live) setError(localizeError(reason)); });
    return () => { live = false; };
  }, [draft.folder, call, isCloud]);
  const requestClose = () => { if (!busy) dirty ? setConfirm('discard') : onClose(); };
  const startEditBranch = entry => {
    if (busy) return;
    setRepoError('');
    setEditingBranchKey(entry.key);
    setEditingBranchDraft(entry.branch || '');
  };
  const cancelEditBranch = () => {
    setEditingBranchKey(null);
    setEditingBranchDraft('');
    setRepoError('');
  };
  const commitEditBranch = (key = editingBranchKey, raw = editingBranchDraft) => {
    if (!key) return { ok: true, repos: draft.repos };
    const trimmed = typeof raw === 'string' ? raw.trim() : '';
    const clean = normalizeCloudBranch(raw);
    if (trimmed && !clean) {
      setRepoError(t('Branch name cannot contain spaces or exceed 200 characters.'));
      return { ok: false, repos: draft.repos };
    }
    const nextRepos = draft.repos.map(entry => (entry.key === key ? { ...entry, branch: clean } : entry));
    setRepoError('');
    setEditingBranchKey(null);
    setEditingBranchDraft('');
    change({ repos: nextRepos });
    return { ok: true, repos: nextRepos };
  };
  const validateCloudRepoEntry = (rawKey, rawBranch = '', existingRepos = draft.repos) => {
    const key = normalizeGitHubRepoKey(rawKey);
    if (!key) {
      return { ok: false, error: t('Enter a GitHub repository like owner/repo or a github.com URL.') };
    }
    if (existingRepos.some(entry => entry.key.toLowerCase() === key.toLowerCase())) {
      return { ok: false, error: t('This repository is already added.') };
    }
    const trimmedBranch = typeof rawBranch === 'string' ? rawBranch.trim() : '';
    const cleanBranch = normalizeCloudBranch(rawBranch);
    if (trimmedBranch && !cleanBranch) {
      return { ok: false, error: t('Branch name cannot contain spaces or exceed 200 characters.') };
    }
    return { ok: true, entry: { key, branch: cleanBranch } };
  };
  const save = async () => {
    if (!valid || busy) return;
    let nextRepos = draft.repos;
    let nextDraft = draft;
    let nextTarget = target;
    if (isCloud) {
      const checkedProject = validateRemoteProject(remoteProjectInput);
      if (!checkedProject.valid) {
        setProjectError(checkedProject.error);
        setConfirm(null);
        return;
      }
      if (editingBranchKey !== null) {
        const committed = commitEditBranch(editingBranchKey, editingBranchDraft);
        if (!committed.ok) {
          setConfirm(null);
          return;
        }
        nextRepos = committed.repos;
      }
      if (repoInput.trim() !== '') {
        const added = validateCloudRepoEntry(repoInput, repoBranchInput, nextRepos);
        if (!added.ok) {
          setRepoError(added.error);
          setConfirm(null);
          return;
        }
        nextRepos = [...nextRepos, added.entry];
        setRepoInput('');
        setRepoBranchInput('');
        setRepoError('');
      } else if (repoBranchInput.trim() !== '') {
        setRepoError(t('Enter a GitHub repository like owner/repo or a github.com URL.'));
        setConfirm(null);
        return;
      }
      const nextWorker = `environment:${checkedProject.workerId}`;
      if (nextRepos !== draft.repos || nextWorker !== draft.cloudWorker) {
        nextDraft = { ...draft, cloudWorker: nextWorker, repos: nextRepos };
        nextTarget = environmentTarget(nextDraft, false, false);
        change({ cloudWorker: nextWorker, repos: nextRepos });
      }
    }
    if (!nextTarget) return;
    const finalName = nextDraft.nameDirty
      ? nextDraft.name
      : isCloud
        ? availableEnvironmentName(
            cloudProjectFromWorker(nextDraft.cloudWorker) || (nextRepos[0]?.key ? (nextRepos[0].key.split('/').pop() || nextRepos[0].key) : t('My cloud project')),
            nextTarget,
            cloudAutoTakenNames,
          )
        : name;
    setBusy(true); setError('');
    try { await onSave({ name: finalName.trim(), target: nextTarget, settings: isCloud ? {} : nextDraft.settings }); onClose(); }
    catch (reason) { setError(localizeError(reason)); setConfirm(null); }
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
    catch (reason) { setError(localizeError(reason)); setConfirm(null); }
    finally { setBusy(false); }
  };
  const addFolder = async path => {
    try {
      const folder = await call('folder', { additional: true, ...(path ? { path } : {}) });
      if (!folder) return;
      setDraft(previous => !previous.folder ? { ...previous, folder }
        : { ...previous, additionalFolders: [...new Set([...previous.additionalFolders, folder])].filter(dir => dir !== previous.folder) });
    } catch (reason) { setError(localizeError(reason)); }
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
    const result = validateCloudRepoEntry(rawKey, rawBranch, draft.repos);
    if (!result.ok) {
      setRepoError(result.error);
      return false;
    }
    setRepoError('');
    change({ repos: [...draft.repos, result.entry] });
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
    if (editingBranchKey === key) {
      setEditingBranchKey(null);
      setEditingBranchDraft('');
    }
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
              <CdsTabs.Root value={draft.kind} onValueChange={next => switchKind(next)}>
                <CdsTabs.List variant="underline" aria-label={t('Environment type')}>
                  <CdsTabs.Tab value="local" data-testid="env-dialog-kind-local" disabled={busy}>
                    <CdsIcon name="Laptop" size="sm" />
                    <span>{t('Local')}</span>
                  </CdsTabs.Tab>
                  <CdsTabs.Tab value="cloud" data-testid="env-dialog-kind-cloud" disabled={busy}>
                    <CdsIcon name="Cloud" size="sm" />
                    <span>{t('Cloud')}</span>
                  </CdsTabs.Tab>
                </CdsTabs.List>
              </CdsTabs.Root>
            )}
            <Field className="gap-sm" invalid={nameInvalid || undefined} disabled={busy}>
              <div className={environmentLabelClass}>
                <Label>{t('Name')}</Label>
                {nameInvalid && <FieldError match role="alert" className="ms-auto">{reserved ? t('This name is reserved.') : t('Another environment has this name.')}</FieldError>}
              </div>
              <TextInput ref={nameRef} size="lg" value={name} placeholder={t(isCloud ? 'My cloud project' : 'My app')} onChange={event => change({ name: event.target.value, nameDirty: true })}
                onFocus={editing ? event => event.currentTarget.select() : undefined} autoComplete="off" data-1p-ignore="true" data-lpignore="true" />
            </Field>
            <div className="flex flex-1 flex-col min-h-0" data-testid="environment-kind-fields" tabIndex={-1}>
              <div className="-mx-pad-xl flex min-h-[6rem] flex-1 flex-col overflow-y-auto overflow-x-hidden scroll-fade-y px-xl pt-3 supports-[min-height:calc-size(auto,size)]:min-h-[calc-size(min-content,min(size,6rem))] -mt-3 mb-0 gap-md pb-lg">
                {isCloud ? <>
                  <Field className="gap-sm" invalid={!!projectError || undefined} disabled={busy}>
                    <div className={environmentLabelClass}>
                      <Label>{t('Remote project')}</Label>
                      {projectError && <FieldError match role="alert" className="ms-auto">{projectError}</FieldError>}
                    </div>
                    <TextInput size="lg" value={remoteProjectInput} placeholder={t('Default remote project (auto)')} data-testid="env-dialog-cloud-project"
                      onChange={event => setRemoteProject(event.target.value)}
                      onBlur={() => { const trimmed = remoteProjectInput.trim(); if (trimmed !== remoteProjectInput && !projectError) setRemoteProjectInput(trimmed); }}
                      autoComplete="off" data-1p-ignore="true" data-lpignore="true" />
                  </Field>
                  <EnvironmentFolderField label={t('GitHub repositories')} optional labelClassName={environmentFolderLabelClass}>
                    <div className="flex flex-col gap-sm">
                      <Field className="gap-xs" invalid={!!repoError || undefined} disabled={busy}>
                        <div className="sed-cloud-repo-form">
                          <TextInput size="base" value={repoInput} placeholder="owner/repo" aria-label={t('GitHub repository')} data-testid="env-dialog-cloud-repo"
                            onChange={event => { setRepoInput(event.target.value); if (repoError) setRepoError(''); }}
                            onKeyDown={event => {
                              if (event.nativeEvent?.isComposing || event.keyCode === 229) return;
                              if (event.key === 'Enter' && (repoInput.trim() || repoBranchInput.trim())) { event.preventDefault(); handleAddCloudRepo(); }
                            }}
                            autoComplete="off" data-1p-ignore="true" data-lpignore="true" />
                          <div className="sed-cloud-repo-branch">
                            <TextInput size="base" value={repoBranchInput} placeholder={t('Branch')} aria-label={t('Branch (optional)')} data-testid="env-dialog-cloud-branch"
                              onChange={event => { setRepoBranchInput(event.target.value); if (repoError) setRepoError(''); }}
                              onKeyDown={event => {
                                if (event.nativeEvent?.isComposing || event.keyCode === 229) return;
                                if (event.key === 'Enter' && (repoInput.trim() || repoBranchInput.trim())) { event.preventDefault(); handleAddCloudRepo(); }
                              }}
                              autoComplete="off" data-1p-ignore="true" data-lpignore="true" />
                          </div>
                          <Button variant="secondary" size="base" type="button" disabled={busy || !repoInput.trim()} onClick={handleAddCloudRepo} data-testid="env-dialog-cloud-repo-add">{t('Add')}</Button>
                        </div>
                        {repoError && <FieldError match role="alert">{repoError}</FieldError>}
                      </Field>
                      {suggestedRepos.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-0.5">
                          {suggestedRepos.map(item => {
                            const label = item.branch ? `${item.key}@${item.branch}` : item.key;
                            return (
                              <Button
                                key={item.key}
                                variant="secondary"
                                size="xs"
                                icon="Add"
                                type="button"
                                disabled={busy}
                                className="max-w-full min-w-0"
                                title={label}
                                onClick={() => addCloudRepo(item.key, item.branch)}
                              >
                                <span className="truncate">{label}</span>
                              </Button>
                            );
                          })}
                        </div>
                      )}
                      {draft.repos.length > 0 ? (
                        <EnvironmentFolderList>
                          {draft.repos.map(entry => {
                            const editingBranch = editingBranchKey === entry.key;
                            return (
                              <EnvironmentFolderRow key={entry.key} icon="Github" name={entry.key} title={entry.key}
                                end={<div className="flex min-h-7 items-center gap-xs">
                                  {editingBranch ? (
                                    <div className="w-28 min-w-0">
                                      <TextInput
                                        size="xs"
                                        value={editingBranchDraft}
                                        placeholder={t('Default branch')}
                                        aria-label={t('Branch for {label}:', { label: entry.key })}
                                        data-testid="env-dialog-cloud-repo-branch-input"
                                        disabled={busy}
                                        autoFocus
                                        autoComplete="off"
                                        data-1p-ignore="true"
                                        data-lpignore="true"
                                        onChange={event => { setEditingBranchDraft(event.target.value); if (repoError) setRepoError(''); }}
                                        onBlur={() => { commitEditBranch(entry.key, editingBranchDraft); }}
                                        onKeyDown={event => {
                                          if (event.nativeEvent?.isComposing || event.keyCode === 229) return;
                                          if (event.key === 'Enter') {
                                            event.preventDefault();
                                            event.stopPropagation();
                                            commitEditBranch(entry.key, editingBranchDraft);
                                          } else if (event.key === 'Escape') {
                                            event.preventDefault();
                                            event.stopPropagation();
                                            cancelEditBranch();
                                          }
                                        }}
                                      />
                                    </div>
                                  ) : (
                                    <Button
                                      variant="ghost"
                                      size="xs"
                                      icon="GitBranch"
                                      type="button"
                                      disabled={busy}
                                      data-testid="env-dialog-cloud-repo-branch-edit"
                                      className="min-w-0 max-w-[10rem] shrink text-secondary"
                                      aria-label={t('Branch for {label}:', { label: entry.key })}
                                      onClick={() => startEditBranch(entry)}
                                    >
                                      <span className="truncate">{entry.branch || t('Default branch')}</span>
                                    </Button>
                                  )}
                                  <Button variant="ghost" iconOnly icon="X" size="xs" disabled={busy} aria-label={t('Remove {item}', { item: entry.key })} onClick={() => removeCloudRepo(entry.key)} />
                                </div>} />
                            );
                          })}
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
                {error && <Field invalid><FieldError match role="alert">{t(error)}</FieldError></Field>}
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
