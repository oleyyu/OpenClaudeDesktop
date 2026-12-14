// Pure shared model for Antigravity Remote Agents (`agy --remote-agent`) cloud environments and CLI sessions.
// Lives under app/electron/ so both the Electron main process (packaged builds) and the Vite renderer import the same module.

export const ANTIGRAVITY_CLOUD_DEFAULT_ID = 'cloud:antigravity';
export const ANTIGRAVITY_CLOUD_STAR_KEY = 'cloud:antigravity';
export const ANTIGRAVITY_CLOUD_WORKER_PREFIX = 'antigravity:remote-agent';
export const ANTIGRAVITY_CLOUD_DEFAULT_LABEL = 'Antigravity Cloud';

const VALID_EFFORTS = new Set(['none', 'low', 'medium', 'high', 'xhigh', 'max']);
const EFFORT_SUFFIX_RE = /-(?:none|low|medium|high|xhigh|max)$/i;
const EFFORT_VARIANT_MODEL_RE = /^(?:gemini|claude|gpt|o[134])-/i;
const DISPLAY_EFFORT_PAREN_RE = /\s*\((none|minimal|low|medium|high|xhigh|max)\)\s*$/i;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const GITHUB_OWNER_RE = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/;
const GITHUB_REPO_RE = /^[A-Za-z0-9._-]{1,100}$/;
const GITHUB_HTTPS_RE = /^(?:https?:\/\/)?(?:www\.)?github\.com\/([^/?#\s]+\/[^/?#\s]+?)(?:\.git)?(?:[/?#].*)?$/i;
const GITHUB_SSH_RE = /^(?:ssh:\/\/)?git@github\.com[:/]([^/?#\s]+\/[^/?#\s]+?)(?:\.git)?\/?$/i;
const MAX_PROJECT_LENGTH = 200;
const MAX_BRANCH_LENGTH = 200;
const MAX_REPOS = 20;
const MAX_ARGV_PROMPT_CHARS = 32768;

/** Normalize a GitHub URL or `owner/repo` string into canonical `owner/repo`, or null if invalid. */
export function normalizeGitHubRepoKey(raw) {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.includes('\0')) return null;
  let candidate = trimmed;
  const httpsMatch = GITHUB_HTTPS_RE.exec(trimmed);
  if (httpsMatch) {
    candidate = httpsMatch[1];
  } else {
    const sshMatch = GITHUB_SSH_RE.exec(trimmed);
    if (sshMatch) candidate = sshMatch[1];
  }
  candidate = candidate.replace(/\.git$/i, '').replace(/^\/+|\/+$/g, '');
  const parts = candidate.split('/');
  if (parts.length !== 2) return null;
  const [owner, repo] = parts;
  if (!owner || !repo || owner === '.' || owner === '..' || repo === '.' || repo === '..') return null;
  if (!GITHUB_OWNER_RE.test(owner) || !GITHUB_REPO_RE.test(repo)) return null;
  return `${owner}/${repo}`;
}

/** Normalize an optional git branch name for a cloud repo entry. */
export function normalizeCloudBranch(raw) {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > MAX_BRANCH_LENGTH || /[\0\r\n\s]/.test(trimmed)) return '';
  return trimmed;
}

/** Normalize and deduplicate a list of cloud repository entries `{ key, branch? }`. */
export function normalizeCloudRepos(repos) {
  if (!Array.isArray(repos)) return [];
  const seen = new Set();
  const out = [];
  for (const entry of repos) {
    if (!entry || typeof entry !== 'object') continue;
    const key = normalizeGitHubRepoKey(entry.key);
    if (!key) continue;
    const lower = key.toLowerCase();
    if (seen.has(lower)) continue;
    seen.add(lower);
    const branch = normalizeCloudBranch(entry.branch);
    out.push(branch ? { key, branch } : { key });
    if (out.length >= MAX_REPOS) break;
  }
  return out;
}

/** Encode an optional Antigravity remote project name/ID into the v4 `target.worker.id` string. */
export function encodeAntigravityCloudWorkerId(project = '') {
  const clean = typeof project === 'string' ? project.trim() : '';
  if (!clean) return ANTIGRAVITY_CLOUD_WORKER_PREFIX;
  if (clean.length > MAX_PROJECT_LENGTH || clean.includes('\0') || /[\r\n]/.test(clean)) return null;
  try {
    return `${ANTIGRAVITY_CLOUD_WORKER_PREFIX}:${encodeURIComponent(clean)}`;
  } catch {
    return null;
  }
}

/** Parse a v4 `target.worker` object for Antigravity Remote Agents metadata. */
export function parseAntigravityCloudWorker(worker) {
  if (!worker || typeof worker !== 'object' || worker.type !== 'environment' || typeof worker.id !== 'string') {
    return { isAntigravityCloud: false, project: '' };
  }
  if (worker.id === ANTIGRAVITY_CLOUD_WORKER_PREFIX) {
    return { isAntigravityCloud: true, project: '' };
  }
  const prefix = `${ANTIGRAVITY_CLOUD_WORKER_PREFIX}:`;
  if (!worker.id.startsWith(prefix)) {
    return { isAntigravityCloud: false, project: '' };
  }
  const encoded = worker.id.slice(prefix.length);
  if (!encoded) return { isAntigravityCloud: false, project: '' };
  try {
    const project = decodeURIComponent(encoded).trim();
    if (!project || project.length > MAX_PROJECT_LENGTH || project.includes('\0') || /[\r\n]/.test(project)) {
      return { isAntigravityCloud: false, project: '' };
    }
    return { isAntigravityCloud: true, project };
  } catch {
    return { isAntigravityCloud: false, project: '' };
  }
}

/** Build a v4 cloud environment target (`readEnvironmentRecord`-compatible) for Antigravity Remote Agents. */
export function buildAntigravityCloudTarget({ project = '', repos = [] } = {}) {
  const workerId = encodeAntigravityCloudWorkerId(project);
  if (!workerId) return null;
  return {
    kind: 'cloud',
    worker: { type: 'environment', id: workerId },
    repos: normalizeCloudRepos(repos),
  };
}

/** Validate a v4 `target` object as an Antigravity Remote Agents cloud target. */
export function isAntigravityCloudTarget(target) {
  if (!target || typeof target !== 'object' || target.kind !== 'cloud') return false;
  const parsed = parseAntigravityCloudWorker(target.worker);
  if (!parsed.isAntigravityCloud) return false;
  if (!Array.isArray(target.repos) || target.repos.length > MAX_REPOS) return false;
  return target.repos.every((entry) => {
    if (!entry || typeof entry !== 'object') return false;
    if (!normalizeGitHubRepoKey(entry.key)) return false;
    if (entry.branch !== undefined) {
      if (typeof entry.branch !== 'string') return false;
      if (entry.branch.trim() !== '' && !normalizeCloudBranch(entry.branch)) return false;
    }
    return true;
  });
}

/** Whether a saved environment row (or virtual default id) represents an Antigravity cloud environment. */
export function isAntigravityCloudEnvironment(environment) {
  if (environment === ANTIGRAVITY_CLOUD_DEFAULT_ID) return true;
  if (!environment || typeof environment !== 'object') return false;
  return environment.id === ANTIGRAVITY_CLOUD_DEFAULT_ID || isAntigravityCloudTarget(environment.target);
}

/** Extract project name and normalized repos from an Antigravity cloud environment record (or default virtual id). */
export function cloudEnvironmentDetails(environment) {
  if (!environment || environment === ANTIGRAVITY_CLOUD_DEFAULT_ID || environment.id === ANTIGRAVITY_CLOUD_DEFAULT_ID) {
    const customName = typeof environment === 'object' && typeof environment.name === 'string' && environment.name.trim()
      ? environment.name.trim()
      : ANTIGRAVITY_CLOUD_DEFAULT_LABEL;
    return { id: ANTIGRAVITY_CLOUD_DEFAULT_ID, name: customName, project: '', repos: [], isDefault: true };
  }
  const { project } = parseAntigravityCloudWorker(environment.target?.worker);
  const repos = normalizeCloudRepos(environment.target?.repos);
  return {
    id: environment.id,
    name: typeof environment.name === 'string' && environment.name.trim() ? environment.name.trim() : ANTIGRAVITY_CLOUD_DEFAULT_LABEL,
    project,
    repos,
    isDefault: false,
  };
}

/** Short human-readable summary of a cloud environment for tooltips/subtitles. */
export function cloudEnvironmentSubtitle(environment) {
  const { project, repos } = cloudEnvironmentDetails(environment);
  const parts = [];
  if (project) parts.push(project);
  if (repos.length === 1) parts.push(repos[0].branch ? `${repos[0].key}@${repos[0].branch}` : repos[0].key);
  else if (repos.length > 1) parts.push(`${repos[0].key} +${repos.length - 1}`);
  return parts.join(' · ');
}

/**
 * Build the exact argv list for `agy --remote-agent`.
 * Remote Agents does NOT support `--mode auto` (only `plan`, `accept-edits`, or default/turbo),
 * so `auto` and `default` intentionally omit `--mode` and honor the user's remote permission preset.
 */
export function buildAntigravityRemoteArgs({
  project = '',
  newProject = false,
  continueLatest = false,
  conversationId = '',
  prompt = '',
  model = '',
  effort = '',
  permission = '',
  settingsPath = '',
} = {}) {
  const args = ['--remote-agent'];
  const cleanSettings = typeof settingsPath === 'string' ? settingsPath.trim() : '';
  if (cleanSettings && !/[\0\r\n]/.test(cleanSettings)) {
    args.push('--settings', cleanSettings);
  }
  const cleanConv = typeof conversationId === 'string' ? conversationId.trim() : '';
  const rawProject = typeof project === 'string' ? project.trim() : '';
  const cleanProject = rawProject && !rawProject.startsWith('-') && rawProject.length <= MAX_PROJECT_LENGTH && !/[\0\r\n]/.test(rawProject)
    ? rawProject
    : '';

  if (cleanConv && UUID_RE.test(cleanConv)) {
    args.push('--conversation', cleanConv);
  } else if (continueLatest) {
    args.push('--continue');
    if (cleanProject) {
      args.push('--project', cleanProject);
    }
  } else if (newProject) {
    args.push('--new-project');
  } else if (cleanProject) {
    args.push('--project', cleanProject);
  }

  const rawModel = typeof model === 'string' ? model.trim() : '';
  const rawEffort = typeof effort === 'string' ? effort.trim().toLowerCase() : '';
  const validEffort = VALID_EFFORTS.has(rawEffort) ? rawEffort : '';

  if (rawModel && !rawModel.startsWith('-') && !/[\0\r\n]/.test(rawModel)) {
    // Strip any `-high`/`-xhigh` suffix on effort-suffixed model families when pairing with explicit `--effort`,
    // while preserving base model names like `qwen-max`.
    const modelArg = validEffort && EFFORT_VARIANT_MODEL_RE.test(rawModel)
      ? rawModel.replace(EFFORT_SUFFIX_RE, '') || rawModel
      : rawModel;
    args.push('--model', modelArg);
  }
  if (validEffort) {
    args.push('--effort', validEffort);
  }

  const perm = typeof permission === 'string' ? permission.trim() : '';
  if (perm === 'plan') {
    args.push('--mode', 'plan');
  } else if (perm === 'acceptEdits' || perm === 'accept-edits') {
    args.push('--mode', 'accept-edits');
  } else if (perm === 'bypass') {
    args.push('--dangerously-skip-permissions');
  }

  const rawPrompt = typeof prompt === 'string' ? prompt.trim() : '';
  if (rawPrompt && !rawPrompt.includes('\0')) {
    const cleanPrompt = rawPrompt.length > MAX_ARGV_PROMPT_CHARS ? rawPrompt.slice(0, MAX_ARGV_PROMPT_CHARS) : rawPrompt;
    args.push('--prompt-interactive', cleanPrompt);
  }

  return args;
}

/** Build a short title for a cloud terminal session from its prompt or environment name. */
export function cloudSessionTitle({ prompt = '', environmentName = '', project = '', continueLatest = false } = {}) {
  const cleanPrompt = typeof prompt === 'string' ? prompt.replace(/\s+/g, ' ').trim() : '';
  if (cleanPrompt) return cleanPrompt.length > 60 ? `${cleanPrompt.slice(0, 59)}…` : cleanPrompt;
  if (continueLatest) return environmentName || project || ANTIGRAVITY_CLOUD_DEFAULT_LABEL;
  return environmentName || project || ANTIGRAVITY_CLOUD_DEFAULT_LABEL;
}

/** Parse `agy login --status` stdout/stderr into `{ signedIn, account, isPersonalGoogle }`. */
export function parseAgyLoginStatus(output = '') {
  const clean = String(output || '')
    .replace(/\x1b\[[0-9;?]*[ -/]*[@-~]/g, '')
    .replace(/\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)/g, '')
    .trim();
  if (!clean) return { signedIn: false, account: null, isPersonalGoogle: false };
  if (/\bnot\s+signed\s+in\b/i.test(clean)) {
    return { signedIn: false, account: null, isPersonalGoogle: false };
  }
  const match = /signed in as\s+([^\s(]+)(?:\s*\(([^)]+)\))?/i.exec(clean);
  if (!match) return { signedIn: false, account: null, isPersonalGoogle: false };
  const account = match[1].trim().replace(/[.,;:!?]+$/, '');
  if (!account) return { signedIn: false, account: null, isPersonalGoogle: false };
  const method = (match[2] || '').trim();
  const isPersonalGoogle = /google\s*oauth/i.test(method) || (!/api\s*key|adc|enterprise/i.test(method) && account.includes('@'));
  return { signedIn: true, account, isPersonalGoogle };
}

/**
 * Resolve `agy --remote-agent` statusLine model metadata (e.g. `Gemini 4 Neon (Medium)`)
 * against OpenClaude's loaded model catalog so the Composer chin renders localized effort chips
 * (e.g. `Gemini 4 Neon  推理：中`) instead of raw English `(Medium)`.
 */
export function resolveCloudComposerModel(sessionModel, catalogModels = [], fallbackModel = null, fallbackEffort = null) {
  if (!sessionModel || typeof sessionModel !== 'object' || (!sessionModel.id && !sessionModel.display_name)) {
    return { model: fallbackModel, effort: fallbackEffort };
  }
  const rawDisplay = typeof sessionModel.display_name === 'string' && sessionModel.display_name.trim()
    ? sessionModel.display_name.trim()
    : String(sessionModel.id || '').trim();
  const parenMatch = DISPLAY_EFFORT_PAREN_RE.exec(rawDisplay);
  const baseName = parenMatch ? rawDisplay.slice(0, parenMatch.index).trim() : rawDisplay;
  const rawEffort = typeof sessionModel.effort === 'string' && sessionModel.effort.trim()
    ? sessionModel.effort.trim().toLowerCase()
    : (parenMatch ? parenMatch[1].toLowerCase() : '');
  const resolvedEffort = rawEffort || fallbackEffort || undefined;
  const normalizedBase = baseName.toLowerCase();
  const normalizedId = String(sessionModel.id || '').trim().toLowerCase();

  const matched = Array.isArray(catalogModels)
    ? catalogModels.find((entry) => {
        if (!entry || typeof entry !== 'object') return false;
        const entryId = String(entry.model || entry.id || '').trim().toLowerCase();
        const entryName = String(entry.displayName || '').trim().toLowerCase();
        return (
          (normalizedId && entryId === normalizedId) ||
          (normalizedBase && entryName === normalizedBase) ||
          (normalizedBase && entryId === normalizedBase)
        );
      }) ?? null
    : null;

  if (matched) {
    const hasLevels = Array.isArray(matched.supportedReasoningEfforts) && matched.supportedReasoningEfforts.length > 0;
    return {
      model: hasLevels || !resolvedEffort
        ? matched
        : { ...matched, supportedReasoningEfforts: [{ reasoningEffort: resolvedEffort }] },
      effort: resolvedEffort,
    };
  }

  return {
    model: {
      model: sessionModel.id || baseName,
      displayName: baseName || rawDisplay,
      defaultReasoningEffort: resolvedEffort,
      ...(resolvedEffort ? { supportedReasoningEfforts: [{ reasoningEffort: resolvedEffort }] } : {}),
    },
    effort: resolvedEffort,
  };
}

/** Slash commands that open interactive full-screen TUI pickers/dialogs in `agy --remote-agent`. */
export const INTERACTIVE_CLOUD_SLASH_COMMANDS = Object.freeze([
  '/projects',
  '/resume',
  '/config',
  '/settings',
  '/credentials',
  '/permissions',
  '/mcp',
  '/help',
  '/login',
  '/logout',
  '/theme',
  '/statusline',
  '/agents',
  '/plugins',
  '/skills',
  '/diff',
  '/rewind',
  '/voice',
]);

/** Whether a submitted input invokes an interactive TUI picker best shown in Terminal view. */
export function isInteractiveCloudSlashCommand(text) {
  if (typeof text !== 'string') return false;
  const trimmed = text.trim();
  if (!trimmed.startsWith('/')) return false;
  const parts = trimmed.split(/\s+/);
  const head = parts[0].toLowerCase();
  if (INTERACTIVE_CLOUD_SLASH_COMMANDS.includes(head)) return true;
  // Bare `/model` and `/effort` without arguments open an interactive selector in agy.
  if (parts.length === 1 && (head === '/model' || head === '/effort')) return true;
  return false;
}
