'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFile, execFileSync, spawn } = require('node:child_process');
const { loginShellProxy, loginShellVariables, proxyEnv, shellVariables } = require('./proxy-env.cjs');
const { hostPath } = require('./host-path.cjs');
const { getEnvValue, killTree, resolveWindowsCommand, setEnvKey, windowsSpawn } = require('./process-tree.cjs');
const { renameSyncRetry } = require('./fs-paths.cjs');

const PMSET_OWNER = 'OpenClaudeDesktop';
const WAKE_SUDOERS_PATH = '/etc/sudoers.d/openclaude-wake';
const WAKE_LEAD_MS = 20_000;          // Wake macOS 20s before 5h reset so Wi-Fi reconnects in time
const RESET_GRACE_MS = 10_000;        // Query /usage 10s after resetsAt to avoid boundary races
const PRE_WAKE_WINDOW_MS = 45_000;    // Hold temporary prevent-app-suspension if within 45s of check
const RESUME_SETTLE_MS = 4_000;       // Wait 4s after system resume before querying network
const MAX_HOLD_MS = 90_000;           // Hard upper bound for any temporary prevent-app-suspension lock
const WAKE_COOLDOWN_MS = 10 * 60_000; // Minimum gap between consecutive wakeup prompts
const FALLBACK_POLL_MS = 15 * 60_000; // Fallback poll when resetsAt is unknown
const MAX_TIMER_CHUNK_MS = 30 * 60_000;
const USAGE_TIMEOUT_MS = 15_000;
const USAGE_SETTLE_MS = 50;
const WAKE_PROMPT_TIMEOUT_MS = 35_000;
const KILL_GRACE_MS = 250;
const TRANSIENT_RETRY_DELAYS_MS = [10_000, 20_000];
const DEFAULT_WAKE_MODEL = 'gemini-4-hydrogen-low';
const DEFAULT_WAKE_PROMPT = 'hi';

const ANTIGRAVITY_SHELL_ENV = Object.freeze([
  'HTTP_PROXY', 'HTTPS_PROXY', 'ALL_PROXY', 'NO_PROXY',
  'GEMINI_API_KEY', 'GOOGLE_API_KEY', 'GOOGLE_CLOUD_PROJECT', 'GOOGLE_CLOUD_PROJECT_ID',
  'GOOGLE_CLOUD_LOCATION', 'GOOGLE_APPLICATION_CREDENTIALS', 'GOOGLE_GEMINI_BASE_URL',
]);

const UUID_RE = /\b([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\b/i;

function pad2(value) {
  return String(value).padStart(2, '0');
}

/**
 * Format a timestamp (ms) into pmset's local 24-hour "MM/dd/yy HH:mm:ss" format.
 */
function formatPmsetDateTime(ms) {
  const date = new Date(ms);
  if (!Number.isFinite(date.getTime())) return null;
  const month = pad2(date.getMonth() + 1);
  const day = pad2(date.getDate());
  const year = pad2(date.getFullYear() % 100);
  const hours = pad2(date.getHours());
  const minutes = pad2(date.getMinutes());
  const seconds = pad2(date.getSeconds());
  return `${month}/${day}/${year} ${hours}:${minutes}:${seconds}`;
}

/**
 * Least-privilege sudoers rule allowing only OpenClaudeDesktop pmset wake scheduling/cancellation.
 */
function buildPmsetWakeSudoersRule(user) {
  if (typeof user !== 'string' || !/^[a-zA-Z0-9._-]+$/.test(user)) {
    throw new Error('Invalid macOS username for wake schedule permission.');
  }
  const tsPattern = '[0-9][0-9]/[0-9][0-9]/[0-9][0-9] [0-9][0-9]\\:[0-9][0-9]\\:[0-9][0-9]';
  return `${user} ALL=(root) NOPASSWD: /usr/bin/pmset schedule wake ${tsPattern} ${PMSET_OWNER}, /usr/bin/pmset schedule cancel wake ${tsPattern} ${PMSET_OWNER}`;
}

/**
 * Parse `agy -p /usage` TSV (or space-aligned TTY fallback) output for the Gemini Models bucket.
 * Returns `{ groupName, fiveHour, weekly }` or null if Gemini quota rows are absent.
 */
function parseAntigravityGeminiQuota(text) {
  if (typeof text !== 'string' || !text.trim()) return null;
  let groupName = null;
  let fiveHour = null;
  let weekly = null;

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    let parts;
    if (line.includes('\t')) {
      parts = line.split('\t').map((s) => s.trim());
    } else {
      const m = /^(.+?)\s{2,}(.+?)\s{2,}(\d+(?:\.\d+)?)%(?:\s{2,}(.+))?$/.exec(line);
      if (!m) continue;
      parts = [m[1].trim(), m[2].trim(), `${m[3]}%`, (m[4] || '').trim()];
    }
    if (parts.length < 3) continue;
    const [group, label, pctStr, resetStr = ''] = parts;
    if (!/gemini/i.test(group)) continue;
    const pctMatch = /^(\d+(?:\.\d+)?)%$/.exec(pctStr);
    if (!pctMatch) continue;
    const remainingPercent = Number(pctMatch[1]);
    if (!Number.isFinite(remainingPercent)) continue;
    const clampedRemaining = Math.max(0, Math.min(100, remainingPercent));
    const usedPercent = Math.max(0, Math.min(100, Math.round((100 - clampedRemaining) * 10) / 10));
    const parsedReset = resetStr ? Date.parse(resetStr) : NaN;
    // Antigravity outputs 1970-01-01T00:00:00Z (epoch 0) when a window has not been started yet.
    const resetsAt = Number.isFinite(parsedReset) && parsedReset > 86_400_000 ? Math.floor(parsedReset / 1000) : null;
    const entry = { remainingPercent: clampedRemaining, usedPercent, resetsAt };
    const lower = label.toLowerCase();
    groupName = group;
    if (/five[\s-]?hour|5[\s-]?h/.test(lower)) fiveHour = entry;
    else if (/week|7[\s-]?day/.test(lower)) weekly = entry;
  }

  if (!fiveHour) return null;
  return { groupName: groupName || 'Gemini Models', fiveHour, weekly };
}

/**
 * Decide whether the Antigravity Gemini 5-hour window needs a wake-up message right now.
 */
function evaluateWakeUpQuota(quota, nowMs = Date.now()) {
  if (!quota?.fiveHour) {
    return { action: 'skip', reason: 'unavailable', resetsAt: null, nextCheckAt: null };
  }
  const nowSec = Math.floor(nowMs / 1000);
  if (quota.weekly && quota.weekly.remainingPercent <= 0) {
    const nextCheckAt = Number.isFinite(quota.weekly.resetsAt) && quota.weekly.resetsAt > nowSec
      ? quota.weekly.resetsAt * 1000 + RESET_GRACE_MS
      : null;
    return { action: 'skip', reason: 'weekly_exhausted', resetsAt: quota.weekly.resetsAt ?? null, nextCheckAt };
  }
  const { remainingPercent, resetsAt } = quota.fiveHour;
  if (Number.isFinite(resetsAt) && resetsAt > nowSec) {
    return {
      action: 'wait',
      reason: 'countdown_active',
      resetsAt,
      nextCheckAt: resetsAt * 1000 + RESET_GRACE_MS,
    };
  }
  if ((remainingPercent >= 100 && resetsAt === null) || (Number.isFinite(resetsAt) && resetsAt <= nowSec)) {
    return { action: 'wakeup', reason: 'refreshed', resetsAt: null, nextCheckAt: null };
  }
  return { action: 'skip', reason: 'already_used', resetsAt: null, nextCheckAt: null };
}

/**
 * Extract a conversation/session UUID from `agy -p --output-format json` stdout if present.
 */
function extractConversationId(output) {
  if (typeof output !== 'string' || !output.trim()) return null;
  const lines = output.trim().split(/\r?\n/).reverse();
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed.startsWith('{') || !trimmed.endsWith('}')) continue;
    try {
      const parsed = JSON.parse(trimmed);
      for (const key of ['conversation_id', 'conversationId', 'session_id', 'sessionId']) {
        const val = parsed?.[key];
        if (typeof val === 'string' && UUID_RE.test(val)) return val.match(UUID_RE)[1].toLowerCase();
      }
    } catch {}
  }
  return null;
}

function findAgyBinary({ env = process.env, existsSync = fs.existsSync, homedir = os.homedir, platform = process.platform } = {}) {
  const isWin = platform === 'win32';
  const hasCustomExists = existsSync !== fs.existsSync;
  const fileExists = (candidate) => {
    try {
      if (hasCustomExists) return Boolean(existsSync(candidate));
      return fs.statSync(candidate).isFile();
    } catch {
      return false;
    }
  };
  const rawOverride = getEnvValue(env, 'AGY_BINARY', platform);
  const override = typeof rawOverride === 'string' && rawOverride.trim() ? rawOverride.trim() : null;
  if (override && fileExists(override)) return override;
  if (isWin) {
    const home = getEnvValue(env, 'USERPROFILE', 'win32') || getEnvValue(env, 'HOME', 'win32') || homedir();
    const appData = getEnvValue(env, 'APPDATA', 'win32') || path.win32.join(home, 'AppData', 'Roaming');
    const candidates = [
      path.win32.join(home, '.local', 'bin', 'agy.exe'),
      path.win32.join(home, '.local', 'bin', 'agy.cmd'),
      path.win32.join(appData, 'npm', 'agy.cmd'),
    ];
    for (const candidate of candidates) {
      if (fileExists(candidate)) return candidate;
    }
    return resolveWindowsCommand('agy', { env: env || {}, exists: fileExists });
  }
  const home = env?.HOME || homedir();
  const candidates = [
    path.join(home, '.local', 'bin', 'agy'),
    '/opt/homebrew/bin/agy',
    '/usr/local/bin/agy',
  ];
  for (const candidate of candidates) {
    if (fileExists(candidate)) return candidate;
  }
  const pathDirs = String(env?.PATH || '').split(path.delimiter).filter(Boolean);
  for (const dir of pathDirs) {
    const candidate = path.join(dir, 'agy');
    if (fileExists(candidate)) return candidate;
  }
  return null;
}

function runExecFile(file, args, options = {}, { platform = process.platform, execFileImpl = execFile } = {}) {
  return new Promise((resolve, reject) => {
    const launch = windowsSpawn(file, args, { ...(platform === 'win32' ? { windowsHide: true } : {}), ...options }, { platform });
    execFileImpl(launch.command, launch.args, launch.options, (error, stdout, stderr) => {
      if (error) {
        error.stdout = stdout;
        error.stderr = stderr;
        reject(error);
      } else {
        resolve({ stdout: String(stdout ?? ''), stderr: String(stderr ?? '') });
      }
    });
  });
}

async function checkWakeScheduleSudoPermission({ run = runExecFile, platform = process.platform } = {}) {
  if (platform !== 'darwin') return false;
  try {
    await run('/usr/bin/sudo', ['-n', '-l', '/usr/bin/pmset', 'schedule', 'wake', '01/01/30 00:00:00', PMSET_OWNER], { timeout: 4000 });
    await run('/usr/bin/sudo', ['-n', '-l', '/usr/bin/pmset', 'schedule', 'cancel', 'wake', '01/01/30 00:00:00', PMSET_OWNER], { timeout: 4000 });
    return true;
  } catch {
    return false;
  }
}

async function ensureWakeScheduleSudoPermission({ run = runExecFile, platform = process.platform, user = os.userInfo().username, t = (s) => s } = {}) {
  if (platform !== 'darwin') return false;
  if (await checkWakeScheduleSudoPermission({ run, platform })) return true;
  let rule;
  try {
    rule = buildPmsetWakeSudoersRule(user);
  } catch {
    throw new Error(t('Unable to configure macOS wake schedule permissions.'));
  }
  const shellCmd = `printf '%s\\n' '${rule}' > ${WAKE_SUDOERS_PATH} && chmod 0440 ${WAKE_SUDOERS_PATH} && /usr/sbin/visudo -cf ${WAKE_SUDOERS_PATH}`;
  const escaped = shellCmd.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
  try {
    await run('/usr/bin/osascript', ['-e', `do shell script "${escaped}" with administrator privileges`]);
  } catch {
    throw new Error(t('Administrator permission is required to wake your Mac from sleep for 5-hour token wake-up.'));
  }
  return true;
}

function createDarwinWakeScheduler({ run = runExecFile, execSync = execFileSync } = {}) {
  return {
    checkPermission: () => checkWakeScheduleSudoPermission({ run, platform: 'darwin' }),
    async schedule(dateTimeLabel) {
      if (!dateTimeLabel) return false;
      try {
        await run('/usr/bin/sudo', ['-n', '/usr/bin/pmset', 'schedule', 'wake', dateTimeLabel, PMSET_OWNER], { timeout: 5000 });
        return true;
      } catch {
        return false;
      }
    },
    async cancel(dateTimeLabel, { sync = false } = {}) {
      if (!dateTimeLabel) return;
      if (sync) {
        try {
          execSync('/usr/bin/sudo', ['-n', '/usr/bin/pmset', 'schedule', 'cancel', 'wake', dateTimeLabel, PMSET_OWNER], { stdio: 'ignore', timeout: 3000 });
        } catch {}
        return;
      }
      try {
        await run('/usr/bin/sudo', ['-n', '/usr/bin/pmset', 'schedule', 'cancel', 'wake', dateTimeLabel, PMSET_OWNER], { timeout: 5000 });
      } catch {}
    },
  };
}

const NOOP_WAKE_SCHEDULER = {
  checkPermission: async () => false,
  schedule: async () => false,
  cancel: async () => {},
};

function createAgyRunner({
  findBinary = findAgyBinary,
  spawnImpl = spawn,
  execFileImpl = execFile,
  getShellProxy = loginShellProxy,
  getShellVars = loginShellVariables,
  platform = process.platform,
  killTreeRun = undefined,
} = {}) {
  let cachedEnvPromise = null;
  async function buildEnv() {
    if (!cachedEnvPromise) {
      cachedEnvPromise = Promise.all([
        Promise.resolve().then(() => getShellProxy()).catch(() => ({})),
        Promise.resolve().then(() => getShellVars(ANTIGRAVITY_SHELL_ENV)).catch(() => ({})),
      ]).then(([sp, sv]) => {
        const merged = {
          ...process.env,
          ...proxyEnv(process.env, sp),
          ...shellVariables(process.env, sv, ANTIGRAVITY_SHELL_ENV),
        };
        const currentPath = getEnvValue(merged, 'PATH', platform) || '';
        const extraPath = platform === 'win32'
          ? [
              path.win32.join(getEnvValue(merged, 'USERPROFILE', 'win32') || os.homedir(), '.local', 'bin'),
              path.win32.join(getEnvValue(merged, 'APPDATA', 'win32') || path.win32.join(os.homedir(), 'AppData', 'Roaming'), 'npm'),
              currentPath,
            ]
          : [path.join(os.homedir(), '.local', 'bin'), '/opt/homebrew/bin', '/usr/local/bin', currentPath];
        setEnvKey(merged, 'PATH', hostPath(extraPath, { platform }), platform);
        setEnvKey(merged, 'NO_COLOR', '1', platform);
        return merged;
      });
    }
    return cachedEnvPromise;
  }

  function spawnCollect(binary, args, { env, timeoutMs, parseEarly }) {
    const isWin = platform === 'win32';
    const detached = !isWin;
    return new Promise((resolve, reject) => {
      let stdout = '';
      let stderr = '';
      let settled = false;
      let exited = false;
      let settleTimer = null;
      let timeoutTimer = null;
      let killTimer = null;
      let child;

      const isAlive = () => Boolean(child && child.pid && !exited && child.exitCode === null && child.signalCode === null);
      const signalChild = (sig) => {
        if (!isAlive()) return;
        if (isWin) {
          killTree(child.pid, sig, { platform: 'win32', ...(killTreeRun ? { run: killTreeRun } : {}) });
          return;
        }
        if (detached && child.pid) {
          try { process.kill(-child.pid, sig); return; } catch {}
        }
        try { child.kill(sig); } catch {}
      };
      const killGracefully = () => {
        if (!isAlive()) return;
        signalChild('SIGTERM');
        if (isAlive() && !killTimer) {
          killTimer = setTimeout(() => {
            killTimer = null;
            if (!isAlive()) return;
            if (isWin) { try { child.kill(); } catch {} return; }
            signalChild('SIGKILL');
          }, KILL_GRACE_MS);
          killTimer.unref?.();
        }
      };
      const finish = (err, result, killChild = false) => {
        if (settled) return;
        settled = true;
        clearTimeout(settleTimer);
        clearTimeout(timeoutTimer);
        settleTimer = null;
        timeoutTimer = null;
        if (killChild) killGracefully();
        if (err) reject(err);
        else resolve(result);
      };

      try {
        const launch = windowsSpawn(
          binary,
          args,
          { cwd: os.tmpdir(), env, stdio: ['ignore', 'pipe', 'pipe'], detached, ...(isWin ? { windowsHide: true } : {}) },
          { platform },
        );
        child = spawnImpl(launch.command, launch.args, launch.options);
      } catch (error) {
        reject(error);
        return;
      }

      child.unref?.();
      timeoutTimer = setTimeout(() => {
        const err = new Error('Antigravity CLI timed out.');
        err.code = 'ETIMEDOUT';
        finish(err, null, true);
      }, timeoutMs);
      timeoutTimer.unref?.();

      child.stdout?.on('data', (chunk) => {
        if (settled) return;
        stdout += chunk.toString('utf8');
        if (stdout.length > (1 << 20)) {
          finish(null, { stdout, stderr, code: 0 }, true);
          return;
        }
        if (parseEarly && parseEarly(stdout)) {
          clearTimeout(settleTimer);
          settleTimer = setTimeout(() => finish(null, { stdout, stderr, code: 0 }, true), USAGE_SETTLE_MS);
          settleTimer.unref?.();
        }
      });
      child.stderr?.on('data', (chunk) => {
        stderr = (stderr + chunk.toString('utf8')).slice(-8192);
      });
      child.on('error', (error) => { exited = true; clearTimeout(killTimer); finish(error); });
      child.on('close', (code) => {
        exited = true;
        clearTimeout(killTimer);
        if (settled) return;
        if (code === 0 || (parseEarly && parseEarly(stdout))) {
          finish(null, { stdout, stderr, code: code ?? 0 });
        } else {
          const detail = stderr.trim().split(/\r?\n/).find(Boolean) || stdout.trim().split(/\r?\n/).find(Boolean) || `exit ${code}`;
          const err = new Error(detail.slice(0, 240));
          err.code = code;
          err.stderr = stderr;
          err.stdout = stdout;
          finish(err);
        }
      });
    });
  }

  return {
    isAvailable: () => Boolean(findBinary()),
    async readQuota() {
      const binary = findBinary();
      if (!binary) throw new Error('Antigravity CLI (agy) is not installed.');
      const env = await buildEnv();
      const { stdout } = await spawnCollect(binary, ['-p', '/usage', '--print-timeout', '15s'], {
        env,
        timeoutMs: USAGE_TIMEOUT_MS,
        parseEarly: parseAntigravityGeminiQuota,
      });
      return parseAntigravityGeminiQuota(stdout);
    },
    async sendWakeUp({ model = DEFAULT_WAKE_MODEL, prompt = DEFAULT_WAKE_PROMPT } = {}) {
      const binary = findBinary();
      if (!binary) throw new Error('Antigravity CLI (agy) is not installed.');
      const env = await buildEnv();
      const baseArgs = ['-p', prompt, '--disable-slash-commands', '--output-format', 'json', '--print-timeout', '30s'];
      const candidates = model
        ? [
            [...baseArgs, '--model', model],
            [...baseArgs, '--model', model.replace(/-(?:low|medium|high|xhigh|max)$/i, ''), '--effort', 'low'],
            [...baseArgs, '--effort', 'low'],
          ]
        : [[...baseArgs, '--effort', 'low']];
      let res = null;
      let lastErr = null;
      for (let i = 0; i < candidates.length; i++) {
        try {
          res = await spawnCollect(binary, candidates[i], { env, timeoutMs: WAKE_PROMPT_TIMEOUT_MS });
          lastErr = null;
          break;
        } catch (error) {
          lastErr = error;
          const msg = String(error?.stderr || error?.message || '');
          if (i === candidates.length - 1 || !/model|effort|unknown|not found|invalid/i.test(msg)) throw error;
        }
      }
      if (lastErr) throw lastErr;
      const conversationId = extractConversationId(res.stdout);
      if (conversationId) {
        // Best-effort cleanup of the throwaway wake-up conversation so disk/history stay clean.
        void runExecFile(binary, ['conversations', 'clean', '-y', conversationId], { env, cwd: os.tmpdir(), timeout: 8000 }, { platform, execFileImpl }).catch(() => {});
      }
      return { conversationId };
    },
  };
}

function createAntigravityWakeUp({
  getConfig,
  powerSaveBlocker,
  powerMonitor,
  emit = () => {},
  stateFile = null,
  platform = process.platform,
  runner,
  wakeScheduler,
  now = Date.now,
  setTimer = setTimeout,
  clearTimer = clearTimeout,
  log = () => {},
} = {}) {
  const agy = runner ?? createAgyRunner();
  const scheduler = wakeScheduler ?? (platform === 'darwin' && !process.env.NODE_TEST_CONTEXT ? createDarwinWakeScheduler() : NOOP_WAKE_SCHEDULER);

  let disposed = false;
  let checkTimer = null;
  let preWakeTimer = null;
  let resumeTimer = null;
  let tempBlockerId = null;
  let tempBlockerCapTimer = null;
  let fallbackAcBlockerId = null;
  let inFlight = null;
  let consecutiveErrors = 0;

  let status = {
    state: 'disabled',
    fiveHourRemaining: null,
    weeklyRemaining: null,
    resetsAt: null,
    nextCheckAt: null,
    scheduledWakeAt: null,
    scheduledWakeLabel: null,
    lastCheckAt: null,
    lastWakeUpAt: null,
    lastError: null,
    systemSleepAuthorized: false,
  };

  function readPersisted() {
    if (!stateFile) return;
    try {
      const raw = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
      if (raw && typeof raw === 'object') {
        if (typeof raw.scheduledWakeLabel === 'string' && raw.scheduledWakeLabel) status.scheduledWakeLabel = raw.scheduledWakeLabel;
        if (Number.isFinite(raw.scheduledWakeAt)) status.scheduledWakeAt = raw.scheduledWakeAt;
        if (Number.isFinite(raw.lastWakeUpAt)) status.lastWakeUpAt = raw.lastWakeUpAt;
        if (Number.isFinite(raw.lastCheckAt)) status.lastCheckAt = raw.lastCheckAt;
        if (Number.isFinite(raw.resetsAt)) status.resetsAt = raw.resetsAt;
      }
    } catch {}
  }

  function persist() {
    if (!stateFile) return;
    try {
      fs.mkdirSync(path.dirname(stateFile), { recursive: true });
      const payload = {
        scheduledWakeAt: status.scheduledWakeAt,
        scheduledWakeLabel: status.scheduledWakeLabel,
        lastWakeUpAt: status.lastWakeUpAt,
        lastCheckAt: status.lastCheckAt,
        resetsAt: status.resetsAt,
      };
      const tmp = `${stateFile}.${process.pid}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(payload) + '\n', { mode: 0o600 });
      renameSyncRetry(tmp, stateFile, { platform });
    } catch {}
  }

  const isEnabled = () => getConfig?.()?.antigravityWakeUp === true;
  const isSystemSleepEnabled = () => platform === 'darwin' && getConfig?.()?.antigravityWakeUpSystemSleep !== false;

  function snapshot() {
    const supported = agy.isAvailable();
    return {
      supported,
      platform,
      enabled: isEnabled(),
      systemSleep: isSystemSleepEnabled(),
      systemSleepAuthorized: status.systemSleepAuthorized,
      state: !supported ? 'unavailable' : !isEnabled() ? 'disabled' : status.state,
      fiveHourRemaining: status.fiveHourRemaining,
      weeklyRemaining: status.weeklyRemaining,
      resetsAt: status.resetsAt,
      nextCheckAt: status.nextCheckAt,
      scheduledWakeAt: status.scheduledWakeAt,
      lastCheckAt: status.lastCheckAt,
      lastWakeUpAt: status.lastWakeUpAt,
      lastError: status.lastError,
    };
  }

  function publish() {
    if (disposed) return;
    emit({ kind: 'antigravity-wakeup-status', status: snapshot() });
  }

  function acquireTempBlocker() {
    if (disposed || !powerSaveBlocker) return;
    if (tempBlockerId === null) {
      tempBlockerId = powerSaveBlocker.start('prevent-app-suspension');
    }
    clearTimer(tempBlockerCapTimer);
    tempBlockerCapTimer = setTimer(() => {
      tempBlockerCapTimer = null;
      releaseTempBlocker();
    }, MAX_HOLD_MS);
    tempBlockerCapTimer?.unref?.();
  }

  function releaseTempBlocker() {
    clearTimer(tempBlockerCapTimer);
    tempBlockerCapTimer = null;
    if (tempBlockerId !== null && powerSaveBlocker) {
      try { powerSaveBlocker.stop(tempBlockerId); } catch {}
      tempBlockerId = null;
    }
  }

  // Only hold continuous AC prevent-app-suspension when pmset System Sleep Wake is NOT active.
  // When System Sleep Wake (pmset) IS active, Mac sleeps normally 99.9% of the time (~0% battery drain).
  function syncFallbackBlocker() {
    if (disposed || !powerSaveBlocker) return;
    const onBattery = typeof powerMonitor?.isOnBatteryPower === 'function' ? powerMonitor.isOnBatteryPower() : false;
    const hasPmsetSchedule = isSystemSleepEnabled() && status.systemSleepAuthorized && Number.isFinite(status.scheduledWakeAt);
    const needed = isEnabled() && agy.isAvailable() && !hasPmsetSchedule && !onBattery;
    if (needed && fallbackAcBlockerId === null) {
      fallbackAcBlockerId = powerSaveBlocker.start('prevent-app-suspension');
    } else if (!needed && fallbackAcBlockerId !== null) {
      try { powerSaveBlocker.stop(fallbackAcBlockerId); } catch {}
      fallbackAcBlockerId = null;
    }
  }

  function clearTimers() {
    clearTimer(checkTimer); checkTimer = null;
    clearTimer(preWakeTimer); preWakeTimer = null;
    clearTimer(resumeTimer); resumeTimer = null;
  }

  async function clearScheduledSystemWake({ sync = false } = {}) {
    const label = status.scheduledWakeLabel;
    status.scheduledWakeAt = null;
    status.scheduledWakeLabel = null;
    persist();
    if (label) {
      await scheduler.cancel(label, { sync });
    }
    syncFallbackBlocker();
  }

  async function scheduleNext(targetMs, { wakeFromSleep = true } = {}) {
    if (disposed || !isEnabled()) return;
    clearTimer(checkTimer); checkTimer = null;
    clearTimer(preWakeTimer); preWakeTimer = null;

    const current = now();
    const clampedTarget = Math.max(current + 5_000, targetMs);
    status.nextCheckAt = clampedTarget;

    // Schedule chunked JS timer (max 30 min per hop so clock/sleep drift never skips target).
    const delay = Math.min(Math.max(1_000, clampedTarget - current), MAX_TIMER_CHUNK_MS);
    checkTimer = setTimer(() => {
      checkTimer = null;
      if (disposed || !isEnabled()) return;
      const remaining = (status.nextCheckAt ?? 0) - now();
      if (remaining <= 1_500) {
        void checkNow({ reason: 'timer' });
      } else {
        void scheduleNext(status.nextCheckAt, { wakeFromSleep: false });
      }
    }, delay);
    checkTimer?.unref?.();

    // If check is soon (within 45s) while awake, hold temp assertion until it fires; otherwise arm pre-wake guard.
    const msUntilPreWake = clampedTarget - current - PRE_WAKE_WINDOW_MS;
    if (msUntilPreWake <= 0) {
      acquireTempBlocker();
    } else if (msUntilPreWake <= MAX_TIMER_CHUNK_MS) {
      preWakeTimer = setTimer(() => {
        preWakeTimer = null;
        if (!disposed && isEnabled()) acquireTempBlocker();
      }, msUntilPreWake);
      preWakeTimer?.unref?.();
    }

    if (wakeFromSleep && isSystemSleepEnabled()) {
      const wakeAtMs = Math.max(current + 30_000, clampedTarget - RESET_GRACE_MS - WAKE_LEAD_MS);
      const label = formatPmsetDateTime(wakeAtMs);
      if (label && label !== status.scheduledWakeLabel) {
        const previousLabel = status.scheduledWakeLabel;
        if (previousLabel) await scheduler.cancel(previousLabel);
        const ok = await scheduler.schedule(label);
        status.systemSleepAuthorized = ok || status.systemSleepAuthorized;
        if (ok) {
          status.scheduledWakeAt = wakeAtMs;
          status.scheduledWakeLabel = label;
          log(`[antigravity-wakeup] scheduled macOS wake at ${label}`);
        } else {
          status.scheduledWakeAt = null;
          status.scheduledWakeLabel = null;
          status.systemSleepAuthorized = await scheduler.checkPermission();
        }
        persist();
      }
    } else if (!isSystemSleepEnabled() && status.scheduledWakeLabel) {
      await clearScheduledSystemWake();
    }

    syncFallbackBlocker();
    publish();
  }

  async function runCheck({ reason = 'manual', retryOnTransient = false } = {}) {
    if (disposed) return snapshot();
    if (!isEnabled() && reason !== 'manual') return snapshot();
    if (!agy.isAvailable()) {
      status.state = 'unavailable';
      status.lastError = 'Antigravity CLI (agy) is not installed.';
      publish();
      return snapshot();
    }

    clearTimer(resumeTimer);
    resumeTimer = null;
    acquireTempBlocker();
    status.state = 'checking';
    status.lastError = null;
    publish();

    try {
      if (isSystemSleepEnabled()) {
        status.systemSleepAuthorized = await scheduler.checkPermission();
      }

      let quota = null;
      let lastReadError = null;
      const attempts = retryOnTransient ? TRANSIENT_RETRY_DELAYS_MS.length + 1 : 1;
      for (let attempt = 0; attempt < attempts; attempt++) {
        try {
          quota = await agy.readQuota();
          lastReadError = null;
          break;
        } catch (error) {
          lastReadError = error;
          if (attempt < attempts - 1 && !disposed) {
            await new Promise((resolve) => {
              const wait = setTimer(resolve, TRANSIENT_RETRY_DELAYS_MS[attempt]);
              wait?.unref?.();
            });
          }
        }
      }

      if (lastReadError) throw lastReadError;
      if (disposed) return snapshot();

      status.lastCheckAt = now();
      status.fiveHourRemaining = quota?.fiveHour?.remainingPercent ?? null;
      status.weeklyRemaining = quota?.weekly?.remainingPercent ?? null;
      status.resetsAt = quota?.fiveHour?.resetsAt ?? null;
      consecutiveErrors = 0;

      const decision = evaluateWakeUpQuota(quota, now());
      if (decision.action === 'wakeup' && isEnabled()) {
        const sinceLastWake = status.lastWakeUpAt ? now() - status.lastWakeUpAt : Infinity;
        if (sinceLastWake < WAKE_COOLDOWN_MS) {
          log('[antigravity-wakeup] skipping duplicate wake-up inside cooldown window');
          status.state = 'waiting';
          persist();
          await scheduleNext(now() + 2 * 60_000);
          return snapshot();
        }

        status.state = 'waking';
        publish();
        log(`[antigravity-wakeup] 5h Gemini quota refreshed (${reason}); sending minimal wake-up prompt`);
        await agy.sendWakeUp();
        if (disposed) return snapshot();

        status.lastWakeUpAt = now();
        persist();

        // Re-read quota to confirm the new 5-hour resetsAt and schedule next wake.
        let postQuota = null;
        try {
          postQuota = await agy.readQuota();
        } catch {}
        if (postQuota?.fiveHour) {
          status.fiveHourRemaining = postQuota.fiveHour.remainingPercent;
          status.weeklyRemaining = postQuota.weekly?.remainingPercent ?? status.weeklyRemaining;
          status.resetsAt = postQuota.fiveHour.resetsAt;
          status.lastCheckAt = now();
        }
        const postDecision = evaluateWakeUpQuota(postQuota, now());
        status.state = 'waiting';
        persist();
        emit({ kind: 'antigravity-wakeup-triggered', at: status.lastWakeUpAt, resetsAt: status.resetsAt });
        await scheduleNext(postDecision.nextCheckAt ?? (now() + FALLBACK_POLL_MS));
        return snapshot();
      }

      if (decision.action === 'wait' && isEnabled()) {
        status.state = 'waiting';
        persist();
        await scheduleNext(decision.nextCheckAt);
        return snapshot();
      }

      // Skip (unavailable / weekly exhausted / already used without reset timestamp / disabled manual check)
      status.state = isEnabled() ? 'idle' : 'disabled';
      if (decision.reason === 'weekly_exhausted') {
        status.lastError = 'Weekly Gemini quota is exhausted; wake-up paused until weekly reset.';
      }
      persist();
      if (isEnabled()) {
        await scheduleNext(decision.nextCheckAt ?? (now() + FALLBACK_POLL_MS));
      } else {
        publish();
      }
      return snapshot();
    } catch (error) {
      consecutiveErrors++;
      status.lastCheckAt = now();
      status.state = isEnabled() ? 'error' : 'disabled';
      status.lastError = error?.message || String(error);
      persist();
      if (isEnabled()) {
        const backoffMs = Math.min(30 * 60_000, 5 * 60_000 * Math.pow(2, Math.min(consecutiveErrors - 1, 3)));
        await scheduleNext(now() + backoffMs);
      } else {
        publish();
      }
      return snapshot();
    } finally {
      const keepForImminentCheck = !disposed && isEnabled() && Number.isFinite(status.nextCheckAt) && (status.nextCheckAt - now()) <= PRE_WAKE_WINDOW_MS;
      if (!keepForImminentCheck) releaseTempBlocker();
    }
  }

  function checkNow(options = {}) {
    if (inFlight) return inFlight;
    const p = Promise.resolve().then(() => runCheck(options)).finally(() => {
      if (inFlight === p) inFlight = null;
    });
    inFlight = p;
    return p;
  }

  function onResume() {
    if (disposed || !isEnabled()) return;
    const current = now();
    const dueSoon = !status.nextCheckAt || current >= status.nextCheckAt - PRE_WAKE_WINDOW_MS;
    const stale = !status.lastCheckAt || current - status.lastCheckAt >= 5 * 60_000;
    if (!dueSoon && !stale) return;
    // Immediately hold prevent-app-suspension so Dark Wake does not fall back asleep before Wi-Fi associates.
    acquireTempBlocker();
    clearTimer(resumeTimer);
    resumeTimer = null;
    const waitMs = Math.max(RESUME_SETTLE_MS, status.nextCheckAt ? Math.min(40_000, Math.max(0, status.nextCheckAt - current)) : RESUME_SETTLE_MS);
    resumeTimer = setTimer(() => {
      resumeTimer = null;
      if (!disposed && isEnabled()) {
        void checkNow({ reason: 'resume', retryOnTransient: true });
      } else {
        releaseTempBlocker();
      }
    }, waitMs);
    resumeTimer?.unref?.();
  }

  function onUnlock() {
    if (disposed || !isEnabled()) return;
    const current = now();
    if (!status.nextCheckAt || current >= status.nextCheckAt || status.lastError) {
      void checkNow({ reason: 'unlock' });
    }
  }

  function onPowerSourceChange() {
    syncFallbackBlocker();
  }

  async function sync() {
    if (disposed) return snapshot();
    if (!isEnabled()) {
      clearTimers();
      releaseTempBlocker();
      status.state = 'disabled';
      status.nextCheckAt = null;
      status.lastError = null;
      await clearScheduledSystemWake();
      publish();
      return snapshot();
    }
    if (!isSystemSleepEnabled() && status.scheduledWakeLabel) {
      await clearScheduledSystemWake();
    } else if (isSystemSleepEnabled()) {
      status.systemSleepAuthorized = await scheduler.checkPermission();
    }
    syncFallbackBlocker();
    return checkNow({ reason: 'sync' });
  }

  function start() {
    readPersisted();
    powerMonitor?.on?.('resume', onResume);
    powerMonitor?.on?.('unlock-screen', onUnlock);
    powerMonitor?.on?.('on-ac', onPowerSourceChange);
    powerMonitor?.on?.('on-battery', onPowerSourceChange);
    if (isEnabled()) {
      void sync();
    } else if (status.scheduledWakeLabel) {
      // Clean up any stale pmset wake left over from an earlier crash while feature is now off.
      void clearScheduledSystemWake();
    }
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    clearTimers();
    releaseTempBlocker();
    if (fallbackAcBlockerId !== null && powerSaveBlocker) {
      try { powerSaveBlocker.stop(fallbackAcBlockerId); } catch {}
      fallbackAcBlockerId = null;
    }
    powerMonitor?.removeListener?.('resume', onResume);
    powerMonitor?.removeListener?.('unlock-screen', onUnlock);
    powerMonitor?.removeListener?.('on-ac', onPowerSourceChange);
    powerMonitor?.removeListener?.('on-battery', onPowerSourceChange);
    // Cancel pending pmset wake synchronously on quit so the Mac does not wake up for an exited app.
    if (status.scheduledWakeLabel) {
      try { scheduler.cancel(status.scheduledWakeLabel, { sync: true }); } catch {}
      status.scheduledWakeAt = null;
      status.scheduledWakeLabel = null;
      persist();
    }
  }

  return {
    start,
    sync,
    checkNow,
    snapshot,
    dispose,
    // Exposed for unit tests
    _onResume: onResume,
    _onUnlock: onUnlock,
  };
}

module.exports = {
  PMSET_OWNER,
  WAKE_SUDOERS_PATH,
  WAKE_LEAD_MS,
  RESET_GRACE_MS,
  WAKE_COOLDOWN_MS,
  DEFAULT_WAKE_MODEL,
  formatPmsetDateTime,
  buildPmsetWakeSudoersRule,
  parseAntigravityGeminiQuota,
  evaluateWakeUpQuota,
  extractConversationId,
  findAgyBinary,
  createAgyRunner,
  checkWakeScheduleSudoPermission,
  ensureWakeScheduleSudoPermission,
  createAntigravityWakeUp,
};
