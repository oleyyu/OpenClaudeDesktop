// Native 0.1 saved-environment helpers (zero 0.2 generated slice imports).

export function environmentDefaultBranch(gitInfo, branches = []) {
  if (gitInfo?.defaultBranch) return gitInfo.defaultBranch;
  if (Array.isArray(branches)) {
    if (branches.includes('main')) return 'main';
    if (branches.includes('master')) return 'master';
  }
  return gitInfo?.branch || undefined;
}

export function environmentGitInfo(repository) {
  if (!repository?.isRepo) return null;
  const branches = Array.isArray(repository.branches) ? repository.branches : [];
  const head = typeof repository.originHead === 'string' ? repository.originHead.replace(/^refs\/remotes\//, '').replace(/^origin\//, '') : '';
  return { branch: repository.branch || undefined, defaultBranch: head && branches.includes(head) ? head : undefined };
}

export function environmentFolderRoot(repository, folder) {
  if (!folder || repository?.cwd !== folder) return undefined;
  if (repository.isRepo) return folder;
  return repository.gitUnavailable ? undefined : null;
}

export function environmentWorkspace(repository, environment) {
  if (!repository?.isRepo || !environment) return repository;
  const branch = environment.settings?.branch
    || (environment.settings?.worktree ? environmentDefaultBranch(environmentGitInfo(repository), repository.branches ?? []) : undefined)
    || repository.branch;
  const saved = environment.settings?.branch;
  const check = !environment.settings?.worktree && typeof saved === 'string' && saved && saved !== repository.branch;
  return { ...repository, branch, checkedOut: repository.branch, ...(check ? { startBranchCheck: { branch: saved } } : {}) };
}
