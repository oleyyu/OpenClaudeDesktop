// Native 0.1 Saved Environment dialog (zero 0.2 generated slice imports).
// Uses 0.1's SourceDialog, SourceDialogFooter, SourceConfirmationDialog, SourceSettingsButton,
// SourceSelect, SourceSettingsCheckbox, Icon, and electron/generated/environment-presets.mjs.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Icon } from './icons';
import { SourceDialog, SourceDialogFooter, SourceConfirmationDialog } from './source-dialog.jsx';
import { SourceSettingsButton as Button } from './source-settings-button.jsx';
import { SourceSelect } from './source-select.jsx';
import { SourceSettingsCheckbox } from './source-settings-checkbox.jsx';
import { availableEnvironmentName, sameEnvironmentName } from '../electron/generated/environment-presets.mjs';
import { environmentBasename } from '../electron/generated/environment-basename.mjs';
import { environmentParent } from '../electron/generated/environment-parent.mjs';
import { environmentDefaultBranch, environmentFolderRoot, environmentGitInfo } from './saved-environment-model.mjs';
import { t } from '../electron/i18n/index.mjs';
import './source-saved-environment-dialog.css';

function initialDraft(editing, initialTarget, initialSettings) {
  const target = editing?.target ?? initialTarget ?? {};
  const settings = editing?.settings ?? initialSettings ?? {};
  return {
    name: editing?.name ?? '',
    nameDirty: typeof editing?.name === 'string' && editing.name.length > 0,
    folder: typeof target?.cwd === 'string' && target.cwd ? target.cwd : null,
    additionalFolders: Array.isArray(target?.additionalFolders) ? target.additionalFolders.filter(Boolean) : [],
    settings: { worktree: settings.worktree === true, ...(settings.branch ? { branch: settings.branch } : {}) },
  };
}

export function SourceSavedEnvironmentDialog({
  editing = null,
  initialTarget = null,
  initialSettings = {},
  environments = [],
  recentFolders = [],
  call,
  onSave,
  onDelete,
  onDeleteAsk,
  onClose,
  onVariables,
}) {
  const [opening] = useState(() => initialDraft(editing, initialTarget, initialSettings));
  const [draft, setDraft] = useState(opening);
  const [busy, setBusy] = useState(false);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState('');
  const [confirm, setConfirm] = useState(null);
  const [repository, setRepository] = useState(null);
  const nameRef = useRef(null);
  const askEpoch = useRef(0);

  useEffect(() => () => { askEpoch.current += 1; }, []);

  useEffect(() => {
    let live = true;
    setRepository(null);
    if (draft.folder && call) {
      call('workspace-info', { cwd: draft.folder })
        .then(info => { if (live) setRepository({ ...info, cwd: draft.folder }); }, reason => { if (live) setError(reason.message); });
    }
    return () => { live = false; };
  }, [draft.folder, call]);

  const change = next => { setDraft(prev => ({ ...prev, ...next })); setError(''); };
  const changeSettings = next => { setDraft(prev => ({ ...prev, settings: { ...prev.settings, ...next } })); setError(''); };

  const target = draft.folder ? { kind: 'local', cwd: draft.folder, ...(draft.additionalFolders.length ? { additionalFolders: draft.additionalFolders } : {}) } : null;
  const takenNames = environments.filter(row => row.id !== editing?.id).map(row => row.name);
  const name = draft.nameDirty
    ? draft.name
    : availableEnvironmentName(environmentBasename(draft.folder ?? ''), target ?? { kind: 'local', cwd: '' }, takenNames);
  const duplicate = takenNames.some(other => sameEnvironmentName(other, name));
  const valid = !!target && !!name.trim() && !duplicate;
  const dirty = JSON.stringify(draft) !== JSON.stringify(opening);

  const repo = repository?.cwd === draft.folder ? repository : null;
  const gitInfo = environmentGitInfo(repo);
  const branches = useMemo(() => {
    const list = Array.isArray(repo?.branches) ? [...repo.branches] : [];
    if (draft.settings.branch && !list.includes(draft.settings.branch)) list.unshift(draft.settings.branch);
    return list;
  }, [repo, draft.settings.branch]);

  const worktree = draft.settings.worktree === true;
  const notRepo = environmentFolderRoot(repo, draft.folder) === null && !worktree && !draft.settings.branch;
  const defaultBr = environmentDefaultBranch(gitInfo, repo?.branches ?? []);

  const branchItems = useMemo(() => [
    { value: '', label: worktree ? (defaultBr ? t('Default ({branch})', { branch: defaultBr }) : t('Default branch')) : (gitInfo?.branch ? t('Current ({branch})', { branch: gitInfo.branch }) : t('Current branch')) },
    ...branches.map(br => ({ value: br, label: br })),
  ], [branches, worktree, defaultBr, gitInfo?.branch]);

  const addFolder = async path => {
    if (!call) return;
    try {
      const folder = await call('folder', { additional: true, ...(path ? { path } : {}) });
      if (!folder) return;
      setDraft(prev => !prev.folder
        ? { ...prev, folder }
        : { ...prev, additionalFolders: [...new Set([...prev.additionalFolders, folder])].filter(dir => dir !== prev.folder) });
    } catch (reason) { setError(reason.message); }
  };

  const removeFolder = index => {
    if (index === 0) {
      const [next, ...rest] = draft.additionalFolders;
      change(next === undefined ? { folder: null } : { folder: next, additionalFolders: rest });
    } else {
      change({ additionalFolders: draft.additionalFolders.filter((_, i) => i !== index - 1) });
    }
  };

  const requestClose = () => { if (!busy) { if (dirty) setConfirm('discard'); else onClose?.(); } };

  const save = async () => {
    if (!valid || busy) return;
    setBusy(true); setError('');
    try { await onSave?.({ name: name.trim(), target, settings: draft.settings }); onClose?.(); }
    catch (reason) { setError(reason.message); setConfirm(null); }
    finally { setBusy(false); }
  };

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
    try { await onDelete?.(editing.id); onClose?.(); }
    catch (reason) { setError(reason.message); setConfirm(null); }
    finally { setBusy(false); }
  };

  const listed = [...(draft.folder ? [draft.folder] : []), ...draft.additionalFolders];
  const recentChoices = recentFolders.filter(row => row?.path && !listed.includes(row.path));

  return (
    <>
      <SourceDialog
        title={t(editing ? 'Edit environment' : 'New environment')}
        size="md"
        className="saved-environment-dialog"
        initialFocusRef={editing ? nameRef : undefined}
        onClose={requestClose}
        showClose={!busy}
      >
        <form className="sed-form" onSubmit={event => { event.preventDefault(); void save(); }}>
          <label className="sed-field">
            <span className="sed-label-row">
              <span className="sed-label">{t('Name')}</span>
              {duplicate && <span className="sed-error-inline" role="alert">{t('Another environment has this name.')}</span>}
            </span>
            <input
              ref={nameRef}
              type="text"
              className="sed-input"
              value={name}
              placeholder={t('My app')}
              disabled={busy}
              onChange={event => change({ name: event.target.value, nameDirty: true })}
              onFocus={editing ? event => event.currentTarget.select() : undefined}
              autoComplete="off"
            />
          </label>

          <div className="sed-field">
            <div className="sed-label-row">
              <span className="sed-label">{t('Folders')}</span>
              <div className="sed-folder-add">
                {recentChoices.length > 0 && (
                  <SourceSelect
                    label={t('Add recent folder')}
                    value=""
                    items={[{ value: '', label: t('Recent…') }, ...recentChoices.map(r => ({ value: r.path, label: environmentBasename(r.path) || r.path, description: environmentParent(r.path) || undefined }))]}
                    onChange={val => { if (val) void addFolder(val); }}
                  />
                )}
                <Button size="sm" variant="secondary" disabled={busy} onClick={() => void addFolder()}>
                  {t('Choose…')}
                </Button>
              </div>
            </div>
            {draft.folder ? (
              <div className="sed-folder-list">
                <div className="sed-folder-row">
                  <Icon name="Folder" size={14} className="sed-folder-icon" />
                  <span className="sed-folder-name" title={draft.folder}>{environmentBasename(draft.folder) || draft.folder}</span>
                  <Button size="sm" variant="ghost" iconOnly icon="X" aria-label={t('Remove folder')} onClick={() => removeFolder(0)} />
                </div>
                {draft.additionalFolders.map((folder, index) => (
                  <div key={folder} className="sed-folder-row">
                    <Icon name="Folder" size={14} className="sed-folder-icon" />
                    <span className="sed-folder-name" title={folder}>{environmentBasename(folder) || folder}</span>
                    <Button size="sm" variant="ghost" iconOnly icon="X" aria-label={t('Remove folder')} onClick={() => removeFolder(index + 1)} />
                  </div>
                ))}
              </div>
            ) : (
              <div className="sed-empty">{t('Choose a folder to create an environment.')}</div>
            )}
          </div>

          {draft.folder && (
            <div className="sed-git-opts">
              {notRepo ? (
                <div className="sed-note">{t('Not a Git repository')}</div>
              ) : (
                <>
                  {branches.length > 0 && (
                    <div className="sed-opt-row">
                      <span className="sed-label">{t('Branch')}</span>
                      <SourceSelect label={t('Branch')} value={draft.settings.branch ?? ''} items={branchItems} onChange={val => changeSettings({ branch: val || undefined })} />
                    </div>
                  )}
                  <SourceSettingsCheckbox
                    label={t('Start in a new worktree')}
                    checked={worktree}
                    disabled={busy}
                    onChange={checked => changeSettings({ worktree: checked })}
                  />
                </>
              )}
            </div>
          )}

          {onVariables && (
            <div className="sed-note">
              {t('Environment variables apply to every local session.')}{' '}
              <button type="button" className="saved-environment-link" onClick={onVariables}>{t('Edit')}</button>
            </div>
          )}

          {error && <div className="sed-error" role="alert">{error}</div>}

          <SourceDialogFooter align={editing ? 'between' : 'end'}>
            {editing && (
              <Button variant="ghost" className="text-danger" disabled={busy} busy={checking} onClick={() => { if (!checking) askDelete(); }}>
                {t('Delete environment')}
              </Button>
            )}
            <div className="sed-footer-actions">
              <Button variant="secondary" disabled={busy} onClick={requestClose}>{t('Cancel')}</Button>
              <Button variant="primary" busy={busy} disabled={!valid || busy} type="submit">
                {t(editing ? 'Save' : 'Create environment')}
              </Button>
            </div>
          </SourceDialogFooter>
        </form>
      </SourceDialog>

      {confirm === 'delete' && (
        <SourceConfirmationDialog
          title={t('Delete environment?')}
          body={t('“{name}” will be deleted. Sessions started from it are kept. This can’t be undone.', { name: editing.name })}
          confirmLabel={t('Delete environment')}
          confirmVariant="danger"
          pending={busy}
          onCancel={() => setConfirm(null)}
          onConfirm={remove}
          layer={{ base: 100, z: 180 }}
        />
      )}

      {confirm === 'discard' && (
        <SourceDialog
          alert
          size="sm"
          title={t(valid ? (editing ? 'Save changes?' : 'Add this environment?') : 'Discard unsaved changes?')}
          description={valid ? undefined : t('Your changes haven’t been saved and will be lost.')}
          showClose={false}
          onClose={() => { if (!busy) setConfirm(null); }}
          layer={{ base: 100, z: 180 }}
        >
          <SourceDialogFooter align="between">
            <Button variant="danger" disabled={busy} onClick={onClose}>{t('Discard')}</Button>
            <div className="sed-footer-actions">
              <Button variant="secondary" disabled={busy} onClick={() => setConfirm(null)}>{t('Keep editing')}</Button>
              {valid && <Button variant="primary" busy={busy} disabled={busy} onClick={save}>{t(editing ? 'Save' : 'Add environment')}</Button>}
            </div>
          </SourceDialogFooter>
        </SourceDialog>
      )}
    </>
  );
}
