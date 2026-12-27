// Pure shared model for Antigravity Remote Agents (`agy --remote-agent`) cloud environments and CLI sessions.
// Lives under app/electron/ so both the Electron main process (packaged builds) and the Vite renderer import the same module.

export const ANTIGRAVITY_CLOUD_DEFAULT_ID = 'cloud:antigravity';
export const ANTIGRAVITY_CLOUD_STAR_KEY = 'cloud:antigravity';
export const ANTIGRAVITY_CLOUD_WORKER_PREFIX = 'antigravity:remote-agent';
export const ANTIGRAVITY_CLOUD_DEFAULT_LABEL = 'Antigravity Cloud';
export const PERSISTED_CLOUD_SESSIONS_VERSION = 1;

const CLOUD_SESSION_ID_RE = /^agy-cloud-[a-f0-9]{12,24}$/;
const VALID_EFFORTS = new Set(['none', 'low', 'medium', 'high', 'xhigh', 'max']);
const VALID_PERMISSIONS = new Set(['default', 'ask', 'auto', 'plan', 'acceptEdits', 'accept-edits', 'bypass']);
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
const MAX_LABEL_LENGTH = 256;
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
  if (clean.startsWith('-') || clean.length > MAX_PROJECT_LENGTH || clean.includes('\0') || /[\r\n]/.test(clean)) return null;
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
    if (!project || project.startsWith('-') || project.length > MAX_PROJECT_LENGTH || project.includes('\0') || /[\r\n]/.test(project)) {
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
  const cleanModel = rawModel && !rawModel.startsWith('-') && rawModel.length <= MAX_LABEL_LENGTH && !/[\x00-\x1f\x7f]/.test(rawModel)
    ? rawModel
    : '';
  const rawEffort = typeof effort === 'string' ? effort.trim().toLowerCase() : '';
  const validEffort = VALID_EFFORTS.has(rawEffort) ? rawEffort : '';

  if (cleanModel) {
    // Strip any `-high`/`-xhigh` suffix on effort-suffixed model families when pairing with explicit `--effort`,
    // while preserving base model names like `qwen-max`.
    const modelArg = validEffort && EFFORT_VARIANT_MODEL_RE.test(cleanModel)
      ? cleanModel.replace(EFFORT_SUFFIX_RE, '') || cleanModel
      : cleanModel;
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
  const nonPersonal = /api\s*key|adc|application\s+default|enterprise|vertex|service\s*account|workspace/i.test(method);
  const isPersonalGoogle = !nonPersonal && (/google\s*oauth/i.test(method) || account.includes('@'));
  return { signedIn: true, account, isPersonalGoogle };
}

/** Normalize CLI spinner live-status strings so trailing ASCII `...` maps cleanly to Unicode `…` for zh-CN lookup. */
export function normalizeCloudLiveStatusKey(raw) {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  return trimmed.replace(/\.{3}$/, '…');
}

function sanitizeBoundedString(raw, maxLen = MAX_LABEL_LENGTH) {
  if (typeof raw !== 'string') return '';
  const clean = raw.replace(/[\x00-\x1f\x7f]+/g, ' ').trim();
  if (!clean) return '';
  return clean.length > maxLen ? clean.slice(0, maxLen) : clean;
}

/** Validate and normalize a persisted Cloud session descriptor loaded from `antigravity-cloud-sessions.json`. */
export function normalizePersistedCloudSession(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const id = typeof raw.id === 'string' ? raw.id.trim() : '';
  if (!CLOUD_SESSION_ID_RE.test(id)) return null;
  const rawConvId = typeof raw.conversationId === 'string' ? raw.conversationId.trim() : '';
  const conversationId = rawConvId && UUID_RE.test(rawConvId) ? rawConvId : '';
  const conversationTitle = sanitizeBoundedString(raw.conversationTitle, MAX_LABEL_LENGTH);
  const environmentId = sanitizeBoundedString(raw.environmentId, MAX_LABEL_LENGTH) || ANTIGRAVITY_CLOUD_DEFAULT_ID;
  const environmentName = sanitizeBoundedString(raw.environmentName, MAX_LABEL_LENGTH) || ANTIGRAVITY_CLOUD_DEFAULT_LABEL;
  const rawProject = sanitizeBoundedString(raw.project, MAX_PROJECT_LENGTH);
  const project = rawProject && !rawProject.startsWith('-') ? rawProject : '';
  const repos = normalizeCloudRepos(raw.repos);
  const title = sanitizeBoundedString(raw.title, MAX_LABEL_LENGTH) || conversationTitle || environmentName || project || ANTIGRAVITY_CLOUD_DEFAULT_LABEL;
  const customTitle = raw.customTitle === true;
  let model = null;
  if (typeof raw.model === 'string') {
    const cleanModel = sanitizeBoundedString(raw.model, MAX_LABEL_LENGTH);
    if (cleanModel && !cleanModel.startsWith('-')) model = cleanModel;
  } else if (raw.model && typeof raw.model === 'object' && !Array.isArray(raw.model)) {
    const modelId = sanitizeBoundedString(raw.model.id, MAX_LABEL_LENGTH);
    const displayName = sanitizeBoundedString(raw.model.display_name || raw.model.displayName, MAX_LABEL_LENGTH);
    const modelEffort = sanitizeBoundedString(raw.model.effort, 32).toLowerCase();
    if (modelId || displayName) {
      model = {
        id: modelId || displayName,
        display_name: displayName || modelId,
        ...(VALID_EFFORTS.has(modelEffort) ? { effort: modelEffort } : {}),
      };
    }
  }
  const rawEffort = sanitizeBoundedString(raw.effort, 32).toLowerCase();
  const effort = VALID_EFFORTS.has(rawEffort) ? rawEffort : '';
  const rawPerm = sanitizeBoundedString(raw.permission, 32);
  const permission = VALID_PERMISSIONS.has(rawPerm) ? (rawPerm === 'auto' ? 'default' : rawPerm) : '';
  const planTier = sanitizeBoundedString(raw.planTier, MAX_LABEL_LENGTH);
  const account = sanitizeBoundedString(raw.account, MAX_LABEL_LENGTH);
  const now = Date.now();
  const createdAt = Number.isFinite(Number(raw.createdAt)) && Number(raw.createdAt) > 0 ? Math.trunc(Number(raw.createdAt)) : now;
  const lastActivityAt = Number.isFinite(Number(raw.lastActivityAt)) && Number(raw.lastActivityAt) > 0 ? Math.trunc(Number(raw.lastActivityAt)) : createdAt;
  return {
    id,
    conversationId,
    conversationTitle,
    title,
    customTitle,
    environmentId,
    environmentName,
    project,
    repos,
    model,
    effort,
    permission,
    planTier,
    account,
    createdAt,
    lastActivityAt,
  };
}

function parseIsoTimestampSec(raw) {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    const sec = raw > 1e12 ? Math.floor(raw / 1000) : Math.floor(raw);
    return sec > 0 ? sec : null;
  }
  if (typeof raw !== 'string' || !raw.trim()) return null;
  const ms = Date.parse(raw.trim());
  if (!Number.isFinite(ms) || ms <= 0) return null;
  return Math.floor(ms / 1000);
}

/**
 * Parse `agy usage --json` stdout (or already-parsed object) into OpenClaude Desktop's canonical
 * `rateLimits` snapshot (`{ rateLimits, rateLimitsByLimitId, description?, fetchedAt }`).
 */
export function parseAgyUsageJson(raw) {
  let payload = raw;
  if (typeof payload === 'string') {
    const trimmed = payload.trim();
    if (!trimmed) return null;
    try { payload = JSON.parse(trimmed); } catch { return null; }
  }
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return null;
  let summary = payload;
  if (summary.command?.data && typeof summary.command.data === 'object') summary = summary.command.data;
  if (summary.response && typeof summary.response === 'object') summary = summary.response;
  if (summary.quotaSummary && typeof summary.quotaSummary === 'object') summary = summary.quotaSummary;
  if (summary.quota_summary && typeof summary.quota_summary === 'object') summary = summary.quota_summary;
  if (!summary || typeof summary !== 'object') return null;

  const rawGroups = Array.isArray(summary.groups) ? summary.groups : [];
  const parsedGroups = [];
  let description = '';
  for (const group of rawGroups) {
    if (!group || typeof group !== 'object') continue;
    const name = sanitizeBoundedString(group.displayName ?? group.display_name ?? group.name ?? '', MAX_LABEL_LENGTH) || 'Antigravity';
    const buckets = Array.isArray(group.buckets) ? group.buckets : [];
    const entry = { name, primary: null, secondary: null };
    for (const bucket of buckets) {
      if (!bucket || typeof bucket !== 'object') continue;
      if (!description && typeof bucket.description === 'string' && bucket.description.trim()) {
        description = sanitizeBoundedString(bucket.description, 400);
      }
      const fracRaw = bucket.remainingFraction ?? bucket.remaining_fraction;
      const frac = typeof fracRaw === 'number' ? fracRaw : Number(fracRaw);
      if (!Number.isFinite(frac)) continue;
      const clampedFrac = Math.max(0, Math.min(1, frac));
      const usedPercent = Math.max(0, Math.min(100, Math.round((1 - clampedFrac) * 1000) / 10));
      const resetsAt = parseIsoTimestampSec(bucket.resetTime ?? bucket.reset_time);
      const win = String(bucket.window ?? bucket.displayName ?? bucket.display_name ?? bucket.name ?? bucket.bucketId ?? bucket.bucket_id ?? '').toLowerCase();
      if (/5[\s_-]?h|five[\s_-]?hour/.test(win)) {
        entry.primary = { usedPercent, windowDurationMins: 300, resetsAt };
      } else if (/week|7[\s_-]?d|7[\s_-]?day/.test(win)) {
        entry.secondary = { usedPercent, windowDurationMins: 10080, resetsAt };
      } else if (!entry.primary) {
        entry.primary = { usedPercent, windowDurationMins: null, resetsAt };
      } else if (!entry.secondary) {
        entry.secondary = { usedPercent, windowDurationMins: null, resetsAt };
      }
    }
    if (entry.primary || entry.secondary) parsedGroups.push(entry);
  }
  if (!parsedGroups.length) return null;

  const slug = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'other';
  const reachedOf = (entry) => (
    (Number.isFinite(entry?.primary?.usedPercent) && entry.primary.usedPercent >= 100) ||
    (Number.isFinite(entry?.secondary?.usedPercent) && entry.secondary.usedPercent >= 100)
      ? 'rate_limit_reached'
      : null
  );
  // Keep Gemini Models first as the base plan bucket so usage-model.mjs maps it to the primary session/weekly rows.
  const ordered = [...parsedGroups].sort((a, b) => (/gemini/i.test(b.name) ? 1 : 0) - (/gemini/i.test(a.name) ? 1 : 0));
  const rateLimitsByLimitId = {};
  let firstSnapshot = null;
  for (const g of ordered) {
    const limitId = `antigravity-${slug(g.name)}`;
    const reached = reachedOf(g);
    const snap = {
      limitId,
      limitName: g.name,
      primary: g.primary,
      secondary: g.secondary,
      planType: null,
      credits: null,
      ...(reached ? { rateLimitReachedType: reached } : {}),
    };
    rateLimitsByLimitId[limitId] = snap;
    if (!firstSnapshot) firstSnapshot = snap;
  }

  return {
    rateLimits: firstSnapshot,
    rateLimitsByLimitId,
    ...(description ? { description } : {}),
    fetchedAt: Date.now(),
  };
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
  '/plugin',
  '/usage',
  '/tasks',
  '/hooks',
  '/artifact',
  '/skills',
  '/diff',
  '/rewind',
  '/voice',
]);

/**
 * Single source of truth for Antigravity Cloud (`agy --remote-agent`) slash commands consumed by
 * Tracks B & C (`source-composer-add-menu.jsx`, `source-composer.jsx`, `source-antigravity-cloud.jsx`).
 * Includes all `INTERACTIVE_CLOUD_SLASH_COMMANDS` + `/model`, `/effort`, `/btw`; never `/compact`.
 * Every `icon` name is verified in `app/src/generated/icons.json`.
 */
export const CLOUD_SLASH_CATALOG = Object.freeze([
  Object.freeze({ id: 'projects', command: '/projects', label: 'Projects & repositories', description: 'Browse or switch remote projects', argumentHint: '', icon: 'Folder', interactive: true, featured: true }),
  Object.freeze({ id: 'resume', command: '/resume', label: 'Resume conversation', description: 'Resume an existing remote conversation', argumentHint: '', icon: 'History', interactive: true, featured: true }),
  Object.freeze({ id: 'model', command: '/model', label: 'Switch model', description: 'Change the model for this cloud session', argumentHint: '[model-id]', icon: 'Lightning', interactive: true, featured: true }),
  Object.freeze({ id: 'effort', command: '/effort', label: 'Reasoning effort', description: 'Set the reasoning effort level', argumentHint: '[level]', icon: 'Sliders', interactive: true, featured: true }),
  Object.freeze({ id: 'permissions', command: '/permissions', label: 'Permissions', description: 'Review or change tool permission rules', argumentHint: '', icon: 'LockShield', interactive: true, featured: true }),
  Object.freeze({ id: 'btw', command: '/btw', label: 'Side question', description: 'Ask a quick side question inline', argumentHint: '<question>', icon: 'Chat', interactive: false, featured: true }),
  Object.freeze({ id: 'credentials', command: '/credentials', label: 'Credentials', description: 'Manage remote credentials and tokens', argumentHint: '', icon: 'Key', interactive: true, featured: true }),
  Object.freeze({ id: 'mcp', command: '/mcp', label: 'Connectors', description: 'View or configure remote MCP servers', argumentHint: '', icon: 'Connectors', interactive: true, featured: true }),
  Object.freeze({ id: 'config', command: '/config', label: 'Configuration', description: 'Open Antigravity CLI configuration', argumentHint: '', icon: 'Settings', interactive: true, featured: true }),
  Object.freeze({ id: 'settings', command: '/settings', label: 'Settings', description: 'Open Antigravity CLI settings', argumentHint: '', icon: 'Settings', interactive: true, featured: false }),
  Object.freeze({ id: 'diff', command: '/diff', label: 'Show changes', description: 'Inspect file diffs in the remote workspace', argumentHint: '', icon: 'GitDiff', interactive: true, featured: false }),
  Object.freeze({ id: 'rewind', command: '/rewind', label: 'Rewind conversation', description: 'Rewind the session to an earlier point', argumentHint: '', icon: 'ArrowReturn', interactive: true, featured: false }),
  Object.freeze({ id: 'agents', command: '/agents', label: 'Agents', description: 'Manage remote subagents', argumentHint: '', icon: 'Agent', interactive: true, featured: false }),
  Object.freeze({ id: 'usage', command: '/usage', label: 'Usage', description: 'View model quota usage', argumentHint: '', icon: 'Sliders', interactive: true, featured: false }),
  Object.freeze({ id: 'tasks', command: '/tasks', label: 'Tasks', description: 'View background tasks', argumentHint: '', icon: 'History', interactive: true, featured: false }),
  Object.freeze({ id: 'artifact', command: '/artifact', label: 'Artifacts', description: 'Review remote artifacts', argumentHint: '', icon: 'BookClosed', interactive: true, featured: false }),
  Object.freeze({ id: 'hooks', command: '/hooks', label: 'Hooks', description: 'Manage hook configurations for tool events', argumentHint: '', icon: 'Settings', interactive: true, featured: false }),
  Object.freeze({ id: 'plugin', command: '/plugin', label: 'Plugins', description: 'Manage CLI plugins', argumentHint: '', icon: 'Plugin', interactive: true, featured: false }),
  Object.freeze({ id: 'skills', command: '/skills', label: 'Skills', description: 'Browse available CLI skills', argumentHint: '', icon: 'BookClosed', interactive: true, featured: false }),
  Object.freeze({ id: 'theme', command: '/theme', label: 'Theme', description: 'Change the CLI color theme', argumentHint: '', icon: 'Palette', interactive: true, featured: false }),
  Object.freeze({ id: 'statusline', command: '/statusline', label: 'Status line', description: 'Configure the CLI status line', argumentHint: '', icon: 'Bottombar', interactive: true, featured: false }),
  Object.freeze({ id: 'voice', command: '/voice', label: 'Voice', description: 'Configure CLI voice input', argumentHint: '', icon: 'Microphone', interactive: true, featured: false }),
  Object.freeze({ id: 'login', command: '/login', label: 'Sign in', description: 'Sign in to Antigravity with Google', argumentHint: '', icon: 'User', interactive: true, featured: false }),
  Object.freeze({ id: 'logout', command: '/logout', label: 'Sign out', description: 'Sign out of Antigravity CLI', argumentHint: '', icon: 'Logout', interactive: true, featured: false }),
  Object.freeze({ id: 'help', command: '/help', label: 'Help', description: 'Show Antigravity CLI help', argumentHint: '', icon: 'Help', interactive: true, featured: false }),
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
