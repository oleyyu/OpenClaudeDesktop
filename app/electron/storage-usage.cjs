// Settings › Storage (official 18.57950.2 c71860c77 PL/gS/Id/YM "Storage" dialog: Disk space used, areas with a
// "… storage by kind" breakdown, "Measuring {done} of {total} worktrees · {files} · {size} so far", Stop / Refresh,
// Open folder) over what OpenClaude Desktop 0.3 really keeps on this computer:
//   code        Code sessions and worktrees: the app's own worktrees (config.worktreeDirectories; used by a session or
//               not) and the per-session files under <userData>/sessions
//   workflows   Workflow runs: <userData>/workflows/<run> records; their logs (events.jsonl + origin.json) can be cleared
//               for finished runs (clearWorkflowLogs below)
//   attachments Attachments: pasted images staged under <userData>/attachments (shown only: their references live in
//               each core's own history, which can't all be read here, so none is proven unused)
//   imports     Imported chats: <userData>/imports (shown only)
//   engines     Engine data: <userData>/cores/<core> and the DeepSeek Harness profile (<userData>/harness), per core
//               (shown only: removing it would break that core's sessions)
//   app         App caches and logs: Chromium caches (web cache), preview panes' partitions, logs, everything else
// Measuring is async (fs.promises, every directory awaits), can be stopped, reports progress, never follows symlinks,
// and reads no file contents. Electron-free: main.cjs passes the folders, the config and the hooks, so it is tested.
'use strict';
const nodeFs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { pathInside } = require('./fs-paths.cjs');
const { folderKey, sameWorktreePath } = require('./worktrees.cjs');

const DAY = 24 * 60 * 60 * 1000;
const ENTRY_LIMIT = 2000000;
const STAT_BATCH = 64;
const PROGRESS_MS = 120;
const PLAN_TTL = 10 * 60 * 1000;
const TAIL_BYTES = 256 * 1024;
const WORKFLOW_WINDOWS = Object.freeze([0, 7, 30, 90]);
const SETTLED = new Set(['completed', 'failed', 'stopped']);
const RUN_ID = /^(?:[a-f0-9-]{36}|wf_[a-z0-9-]{6,})$/;
// settings-pages.cjs webCache: index.chunk cfi (Cache, Code Cache, GPUCache, Dawn*Cache) plus Chromium's other caches.
const WEB_CACHE = new Set(['Cache', 'Code Cache', 'GPUCache', 'Shared Dictionary', 'Service Worker', 'blob_storage']);
const webCache = (name) => WEB_CACHE.has(name) || /^Dawn.*Cache$/.test(name);
const within = (file, root, platform = process.platform) => (
  platform === 'win32' ? pathInside(root, file, { platform }) : (file === root || file.startsWith(root + path.sep))
);

/** Stopped measuring: the caller's stop() or a newer measure(). */
class Stopped extends Error { constructor() { super('Stopped measuring.'); this.code = 'stopped'; } }

/**
 * Walk one root without following symlinks; each regular file's size goes to bucket(segments below the root) (null:
 * not counted). Other measured roots nested inside are skipped. A missing root is empty, not incomplete.
 */
async function walk(root, { io, skip = [], bucket, scan, platform = process.platform }) {
  const totals = new Map();
  const add = (key, size) => { if (key !== null && key !== undefined) totals.set(key, (totals.get(key) || 0) + size); };
  let incomplete = false, files = 0;
  let stat;
  try { stat = await io.lstat(root); } catch (error) { return { totals, incomplete: error?.code !== 'ENOENT', exists: false, files }; }
  if (stat.isFile()) { add(bucket([]), stat.size); scan.file(stat.size); return { totals, incomplete, exists: true, files: 1 }; }
  if (!stat.isDirectory()) return { totals, incomplete, exists: false, files };
  const todo = [{ directory: root, segments: [] }];
  while (todo.length) {
    scan.check();
    if (scan.visited >= ENTRY_LIMIT) { incomplete = true; break; }
    const { directory, segments } = todo.pop();
    let entries;
    try { entries = await io.readdir(directory, { withFileTypes: true }); } catch { incomplete = true; continue; }
    const regular = [];
    for (const entry of entries) {
      scan.visited++;
      const target = path.join(directory, entry.name), next = [...segments, entry.name];
      if (entry.isSymbolicLink() || skip.some((other) => within(target, other, platform))) continue;
      if (entry.isDirectory()) todo.push({ directory: target, segments: next });
      else if (entry.isFile()) regular.push({ target, next });
    }
    for (let index = 0; index < regular.length; index += STAT_BATCH) {
      scan.check();
      await Promise.all(regular.slice(index, index + STAT_BATCH).map(async ({ target, next }) => {
        try {
          // Recheck the entry: a file replaced by a symlink meanwhile is not followed.
          const file = await io.lstat(target);
          if (!file.isFile()) return;
          add(bucket(next), file.size); files++; scan.file(file.size);
        } catch { incomplete = true; }
      }));
    }
  }
  return { totals, incomplete, exists: true, files };
}

const sum = (map) => [...map.values()].reduce((total, bytes) => total + bytes, 0);
const resolveAll = (list, options = {}) => {
  const platform = options.platform ?? process.platform;
  const pApi = platform === 'win32' ? path.win32 : path;
  const seen = new Set(), out = [];
  for (const dir of Array.isArray(list) ? list : []) {
    if (typeof dir !== 'string' || !pApi.isAbsolute(dir)) continue;
    const key = folderKey(dir, options);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(platform === 'win32' ? pApi.resolve(dir) : path.resolve(dir));
  }
  return out;
};

/** The Code sessions the app lists (open and archived), Cowork sessions excluded. */
function codeSessions(config) {
  const ids = [...new Set([...(config?.threadIds || []), ...(config?.archivedThreadIds || [])].filter((id) => typeof id === 'string' && id))];
  return ids.filter((id) => config?.sessionMetadata?.[id]?.surface !== 'cowork');
}
/** The app's worktree folders a session (open or archived) works in, and the rest. */
function splitWorktrees(config, options = {}) {
  const platform = options.platform ?? process.platform;
  const used = new Set([...(config?.threadIds || []), ...(config?.archivedThreadIds || [])]
    .map((id) => config?.threadMetadata?.[id]?.cwd).filter((cwd) => typeof cwd === 'string' && cwd).map((cwd) => folderKey(cwd, options)));
  const all = resolveAll(config?.worktreeDirectories, options);
  const isUsed = (dir) => {
    const key = folderKey(dir, options);
    if (used.has(key)) return true;
    return platform === 'win32' && [...used].some((cwd) => pathInside(key, cwd, { platform: 'win32' }));
  };
  return { used: all.filter(isUsed), unused: all.filter((dir) => !isUsed(dir)) };
}

/**
 * deps:
 *   userData                   app.getPath('userData') (CODE_DESKTOP_DATA honoured by main)
 *   logs                       other log folders (app.getPath('logs'), crash dumps)
 *   getConfig()                the app config
 *   coreLabel(id)              a core id's display name
 *   isWorkflowRunning(id)      the workflow service still runs it (in memory)
 *   onProgress(scan)           {worktreesDone, worktreesTotal, files, bytes, current, stopped}
 *   io                         fs.promises (tests pass a fake)
 *   now                        Date.now
 */
function createStorageUsage(initial) {
  let deps = initial;
  let generation = 0, active = null, plan = null, clearing = false;
  const io = () => deps.io ?? nodeFs.promises;
  const now = () => (deps.now ?? Date.now)();
  const config = () => deps.getConfig?.() || {};

  async function measure() {
    if (active) active.stopped = true;
    const mine = { id: ++generation, stopped: false };
    active = mine;
    const progress = { worktreesDone: 0, worktreesTotal: 0, files: 0, bytes: 0, current: undefined, stopped: false };
    let last = 0;
    const report = (force) => {
      const at = Date.now();
      if (mine.id !== generation || (!force && at - last < PROGRESS_MS)) return;
      last = at;
      try { deps.onProgress?.({ ...progress }); } catch {}
    };
    const scan = {
      visited: 0,
      check() { if (mine.stopped || mine.id !== generation) throw new Stopped(); },
      file(size) { progress.files++; progress.bytes += size; report(false); },
    };
    const platform = deps.platform ?? process.platform;
    const pathOpts = { platform, ...(deps.realpath ? { realpath: deps.realpath } : {}) };
    const pApi = platform === 'win32' ? path.win32 : path;
    const userData = pApi.resolve(deps.userData);
    const current = config();
    const { used, unused } = splitWorktrees(current, pathOpts);
    const worktrees = [...used.map((dir) => ({ dir, used: true })), ...unused.map((dir) => ({ dir, used: false }))].filter(({ dir }) => !within(dir, userData, platform));
    progress.worktreesTotal = worktrees.length;
    const logRoots = resolveAll(deps.logs, pathOpts).filter((dir) => !within(dir, userData, platform));
    const worktreeRoots = worktrees.map(({ dir }) => dir);
    const skipFor = (root) => [...worktreeRoots, ...logRoots, userData].filter((other) => !sameWorktreePath(other, root, pathOpts) && within(other, root, platform));

    const buckets = { code: new Map(), workflows: new Map(), attachments: new Map(), imports: new Map(), engines: new Map(), app: new Map() };
    const counts = { attachments: 0, imports: 0, runs: new Set() };
    const put = (area, key, bytes) => buckets[area].set(key, (buckets[area].get(key) || 0) + bytes);
    let incomplete = false, stopped = false, worktreeCount = 0;
    const has = { workflows: false, attachments: false, imports: false, engines: false };
    try {
      report(true);
      // userData first (quick), then the worktrees with "Measuring N of M worktrees".
      const bucket = (parts) => {
        const top = parts[0];
        if (top === undefined) return 'app:other';
        if (top === 'attachments') { counts.attachments++; return 'attachments:files'; }
        if (top === 'imports') { counts.imports++; return 'imports:files'; }
        if (top === 'workflows') {
          if (parts.length >= 3 && RUN_ID.test(parts[1])) counts.runs.add(parts[1]);
          return parts.length === 3 && (parts[2] === 'events.jsonl' || parts[2] === 'origin.json') ? 'workflows:logs' : 'workflows:summaries';
        }
        if (top === 'cores') return parts.length >= 3 ? `engines:${parts[1]}` : 'engines:other';
        if (top === 'harness') return 'engines:deepseek';
        if (top === 'sessions') return 'code:sessionFiles';
        if (top === 'Partitions') return 'app:panes';
        if (top === 'logs' || top === 'Crashpad') return 'app:logs';
        if (webCache(top)) return 'app:web';
        return 'app:other';
      };
      const user = await walk(userData, { io: io(), skip: skipFor(userData), bucket, scan, platform });
      incomplete ||= user.incomplete;
      for (const [key, bytes] of user.totals) { const [area, kind] = key.split(':'); put(area, kind, bytes); }
      for (const name of ['workflows', 'attachments', 'imports']) {
        try { has[name] = (await io().lstat(path.join(userData, name))).isDirectory(); } catch {}
      }
      has.engines = buckets.engines.size > 0;
      for (const root of logRoots) {
        const result = await walk(root, { io: io(), skip: skipFor(root), bucket: () => 'logs', scan, platform });
        incomplete ||= result.incomplete;
        put('app', 'logs', sum(result.totals));
      }
      for (const { dir, used: inUse } of worktrees) {
        progress.current = pApi.basename(dir);
        report(true);
        const result = await walk(dir, { io: io(), skip: skipFor(dir), bucket: () => (inUse ? 'worktrees' : 'unusedWorktrees'), scan, platform });
        incomplete ||= result.incomplete;
        if (result.exists) worktreeCount++;
        for (const [key, bytes] of result.totals) put('code', key, bytes);
        progress.worktreesDone++;
        report(true);
      }
    } catch (error) {
      if (!(error instanceof Stopped)) throw error;
      stopped = true; incomplete = true;
    } finally {
      progress.current = undefined;
      progress.stopped = stopped;
      if (active === mine) active = null;
    }
    // A measure superseded by a newer one stays quiet: the newer one owns the progress line.
    if (mine.id === generation) report(true);
    const kinds = (area, list) => list.map(([id, label, extra]) => ({ id, label, bytes: buckets[area].get(id) || 0, ...extra }));
    const total = (list) => list.reduce((value, kind) => value + kind.bytes, 0);
    const areas = [];
    const sessions = codeSessions(current);
    const code = kinds('code', [['worktrees', 'Session worktrees'], ['unusedWorktrees', 'Worktrees no session uses'], ['sessionFiles', 'Session files']]);
    areas.push({ id: 'code', label: 'Code sessions and worktrees', bytes: total(code), sessionCount: sessions.length, worktreeCount, kinds: code });
    if (has.workflows) {
      const list = kinds('workflows', [['logs', 'Run logs'], ['summaries', 'Run summaries and results']]);
      areas.push({ id: 'workflows', label: 'Workflow runs', bytes: total(list), runCount: counts.runs.size, kinds: list });
    }
    if (has.attachments) areas.push({ id: 'attachments', label: 'Attachments', bytes: buckets.attachments.get('files') || 0, fileCount: counts.attachments, kinds: [] });
    if (has.imports) areas.push({ id: 'imports', label: 'Imported chats', bytes: buckets.imports.get('files') || 0, fileCount: counts.imports, kinds: [] });
    if (has.engines) {
      const ids = [...buckets.engines.keys()].sort((left, right) => (buckets.engines.get(right) || 0) - (buckets.engines.get(left) || 0));
      const list = ids.map((id) => ({ id, label: id === 'other' ? 'Other' : (safeLabel(id) ?? id), bytes: buckets.engines.get(id) || 0, ...(id === 'other' ? {} : { core: id }) }));
      areas.push({ id: 'engines', label: 'Engine data', bytes: total(list), kinds: list });
    }
    const app = kinds('app', [['web', 'Web cache'], ['panes', 'Browser panes'], ['logs', 'Logs'], ['other', 'Other']]);
    areas.push({ id: 'app', label: 'App caches and logs', bytes: total(app), kinds: app });
    return { computedAt: now(), bytes: areas.reduce((value, area) => value + area.bytes, 0), incomplete, stopped, areas };
  }
  function safeLabel(id) { try { const label = deps.coreLabel?.(id); return typeof label === 'string' && label ? label : null; } catch { return null; } }

  function stop() { if (active) { active.stopped = true; return true; } return false; }

  // ---- Workflow run logs ----------------------------------------------------------------------------------------
  // workflow-service.cjs loads a run from origin.json + events.jsonl when origin.json exists, else from meta.json (the
  // state it persists on every event). A finished run whose meta.json already holds its last event (same sequence, a
  // 'settled' event) loads the same without them, so its logs can go: the Tasks card, Resume (journal.jsonl) and the
  // agent threads it hides from Resume a session (journal / result / meta) all stay. origin.json goes first, so a crash
  // halfway still loads meta.json.
  const workflowsRoot = () => path.join(path.resolve(deps.userData), 'workflows');
  async function lastLine(file) {
    const handle = await io().open(file, 'r');
    try {
      const { size } = await handle.stat();
      if (size === 0) return { line: null, size };
      const length = Math.min(size, TAIL_BYTES), buffer = Buffer.alloc(length);
      await handle.read(buffer, 0, length, size - length);
      const lines = buffer.toString('utf8').split('\n').filter((line) => line.trim());
      // A line that started before the tail can't be read whole: unknown.
      if (!lines.length || (lines.length === 1 && length < size)) return { line: null, size };
      return { line: lines.at(-1), size };
    } finally { await handle.close(); }
  }
  async function fileSize(file) { try { const stat = await io().lstat(file); return stat.isFile() ? stat.size : 0; } catch { return 0; } }
  /** A run whose logs can be cleared, or the reason it can't ({clearable:false, reason}). */
  async function inspectRun(id, cutoff) {
    const directory = path.join(workflowsRoot(), id);
    let meta, metaStat;
    try { metaStat = await io().lstat(path.join(directory, 'meta.json')); meta = JSON.parse(await io().readFile(path.join(directory, 'meta.json'), 'utf8')); }
    catch { return { clearable: false, reason: 'unreadable' }; }
    if (meta?.id !== id || typeof meta.threadId !== 'string') return { clearable: false, reason: 'unreadable' };
    let running = meta.status === 'running';
    try { running ||= deps.isWorkflowRunning?.(id) === true; } catch { running = true; }
    if (running) return { clearable: false, reason: 'running' };
    if (!SETTLED.has(meta.status) || !Number.isInteger(meta.sequence)) return { clearable: false, reason: 'unsettled' };
    const finished = Number(meta.completedAt) || Number(meta.startedAt) || metaStat.mtimeMs;
    if (cutoff !== null && !(finished <= cutoff)) return { clearable: false, reason: 'recent' };
    const events = path.join(directory, 'events.jsonl'), origin = path.join(directory, 'origin.json');
    let tail;
    try { tail = await lastLine(events); } catch (error) { if (error?.code !== 'ENOENT') return { clearable: false, reason: 'unreadable' }; tail = null; }
    const originBytes = await fileSize(origin);
    if (!tail && originBytes === 0) return { clearable: false, reason: 'nothing' };
    if (tail) {
      if (tail.size === 0 && originBytes === 0) return { clearable: false, reason: 'nothing' };
      let entry = null;
      try { entry = tail.line ? JSON.parse(tail.line) : null; } catch {}
      // The proof: the record's last event is the settlement meta.json already holds.
      if (!entry || entry.sequence !== meta.sequence || entry.event?.type !== 'settled') return { clearable: false, reason: 'unproven' };
    } else if (originBytes > 0) return { clearable: false, reason: 'unproven' };
    const title = typeof meta.name === 'string' && meta.name.trim() ? meta.name.trim() : typeof meta.description === 'string' ? meta.description.trim().slice(0, 120) : '';
    return { clearable: true, id, title, finished, bytes: (tail?.size ?? 0) + originBytes, eventsSize: tail?.size ?? 0, metaMtime: metaStat.mtimeMs, metaSize: metaStat.size };
  }
  async function listRuns() {
    try { return (await io().readdir(workflowsRoot(), { withFileTypes: true })).filter((entry) => entry.isDirectory() && RUN_ID.test(entry.name)).map((entry) => entry.name); }
    catch { return []; }
  }
  /** {preview: {token, days, count, bytes, examples, runningCount}} for runs finished at least `days` ago (0: any). */
  async function previewWorkflowLogs(windowDays) {
    const days = Number(windowDays);
    if (!WORKFLOW_WINDOWS.includes(days)) throw new Error('Unknown cleanup window.');
    plan = null;
    const cutoff = days === 0 ? null : now() - days * DAY;
    const found = [];
    let runningCount = 0;
    for (const id of await listRuns()) {
      const run = await inspectRun(id, cutoff);
      if (run.clearable) found.push(run);
      else if (run.reason === 'running') runningCount++;
    }
    found.sort((left, right) => right.bytes - left.bytes);
    const token = crypto.randomUUID();
    plan = { token, days, createdAt: now(), runs: found };
    return { preview: { token, days, count: found.length, bytes: found.reduce((value, run) => value + run.bytes, 0),
      examples: found.slice(0, 5).map((run) => ({ title: run.title, bytes: run.bytes })), runningCount } };
  }
  /** Run a preview's plan once: {cleared, kept, failed, bytes} (kept: running again or changed since the preview). */
  async function clearWorkflowLogs(token) {
    if (clearing) return { cleared: 0, kept: 0, failed: 0, bytes: 0, errorCode: 'already-running' };
    const taken = plan && plan.token === token && now() - plan.createdAt < PLAN_TTL ? plan : null;
    plan = null;
    if (!taken) return { cleared: 0, kept: 0, failed: 0, bytes: 0, errorCode: 'expired' };
    clearing = true;
    let cleared = 0, kept = 0, failed = 0, bytes = 0;
    try {
      const cutoff = taken.days === 0 ? null : now() - taken.days * DAY;
      for (const planned of taken.runs) {
        const run = await inspectRun(planned.id, cutoff);
        if (!run.clearable || run.metaMtime !== planned.metaMtime || run.metaSize !== planned.metaSize || run.eventsSize !== planned.eventsSize) { kept++; continue; }
        const directory = path.join(workflowsRoot(), planned.id);
        try {
          await io().rm(path.join(directory, 'origin.json'), { force: true });
          await io().rm(path.join(directory, 'events.jsonl'), { force: true });
          cleared++; bytes += run.bytes;
        } catch { failed++; }
      }
    } finally { clearing = false; }
    return { cleared, kept, failed, bytes };
  }

  return {
    measure, stop, previewWorkflowLogs, clearWorkflowLogs,
    get measuring() { return !!active; },
    setDeps(next) { deps = { ...deps, ...next }; },
  };
}

// One instance per app (main.cjs asks on every call with fresh hooks).
let shared = null;
function storageUsageFor(deps) {
  if (!shared) shared = createStorageUsage(deps);
  else shared.setDeps(deps);
  return shared;
}

module.exports = { createStorageUsage, storageUsageFor, codeSessions, splitWorktrees, WORKFLOW_WINDOWS };
