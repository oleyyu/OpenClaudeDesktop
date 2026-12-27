// Main-process PTY host for Antigravity Remote Agents (`agy --remote-agent`).
// Runs the locally installed `agy` binary in a real PTY (node-pty, with /usr/bin/script fallback)
// using the user's local personal Google OAuth sign-in, without any embedded browser or webview.
"use strict";

const crypto = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFile, spawn } = require("node:child_process");
const { findAgyBinary } = require("./antigravity-wakeup.cjs");
const { electronNodeBinary } = require("./electron-node.cjs");
const { loginShellProxy, proxyEnv } = require("./proxy-env.cjs");

const MAX_SCROLLBACK_CHARS = 512 * 1024;
const MAX_WRITE_CHARS = 64 * 1024;
const FLUSH_MS = 10;
const SNAPSHOT_DEBOUNCE_MS = 45;
const QUESTION_REDRAW_MS = 220;
const RESIZE_WINDOW_MS = 2000;
const STATUS_POLL_MS = 280;
const PASTE_ENTER_DELAY_MS = 60;
const PROMPT_NAV_ENTER_DELAY_MS = 35;
const PROMPT_TEXT_INPUT_DELAY_MS = 80;
const PROMPT_RESPOND_HOLD_MS = 1500;
const PROMPT_TOGGLE_HOLD_MS = 400;
const KILL_GRACE_MS = 1200;
const SHELL_PROXY_WAIT_MS = 400;
const STATUS_CACHE_MS = 15_000;
const STATUS_ERROR_CACHE_MS = 2_000;
const USAGE_CACHE_MS = 60_000;
const LOGIN_TIMEOUT_MS = 120_000;
const SUBMIT_GRACE_MS = 15_000;
const PROGRESS_EMIT_THROTTLE_MS = 1_000;
const MAX_SESSIONS = 16;
const MAX_PERSISTED_SESSIONS = 32;
const PERSISTED_SESSIONS_VERSION = 1;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const VALID_EFFORTS = new Set(["none", "low", "medium", "high", "xhigh", "max"]);
const VALID_PERMISSIONS = new Set(["default", "ask", "auto", "plan", "acceptEdits", "accept-edits", "bypass"]);
const CLOUD_CYCLE_ORDER = Object.freeze(["ask", "acceptEdits", "plan"]);
const MODE_CYCLE_STEP_DELAY_MS = 60;
const MODE_CYCLE_POLL_MS = 30;
const MODE_CYCLE_SETTLE_MS = 450;
const GITHUB_OWNER_RE = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/;
const GITHUB_REPO_RE = /^[A-Za-z0-9._-]{1,100}$/;
const MAX_NOTICE_LENGTH = 1024;

let ptyLoad = null;
function loadNodePty() {
  if (!ptyLoad) {
    try { ptyLoad = { module: require("node-pty") }; }
    catch (error) { ptyLoad = { error: String(error?.message || error) }; }
  }
  return ptyLoad;
}

const MAX_PROJECT_LENGTH = 200;
const MAX_LABEL_LENGTH = 256;
const MAX_RESPOND_OPTION_INDEX = 50;

function asParams(value) {
  return value && typeof value === "object" && !Array.isArray(value) ? value : {};
}

function sanitizePastePrompt(raw) {
  const bounded = raw.length > MAX_WRITE_CHARS ? raw.slice(0, MAX_WRITE_CHARS) : raw;
  return bounded
    .replace(/\r\n/g, "\n")
    .replace(/\x1b\[[0-9;?]*[ -/]*[@-~]/g, "")
    .replace(/\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)/g, "")
    .replace(/[\x1b\r\0]/g, "")
    .trim();
}

function clampSize(cols, rows) {
  const c = Number.isFinite(Number(cols)) ? Math.max(20, Math.min(400, Math.floor(Number(cols)))) : 100;
  const r = Number.isFinite(Number(rows)) ? Math.max(5, Math.min(200, Math.floor(Number(rows)))) : 30;
  return { cols: c, rows: r };
}

function isCloudSessionId(id) {
  return typeof id === "string" && /^agy-cloud-[a-f0-9]{12,24}$/.test(id);
}

function sanitizeLabel(raw, maxLen = MAX_LABEL_LENGTH) {
  if (typeof raw !== "string") return "";
  const clean = raw.replace(/[\x00-\x1f\x7f]+/g, " ").trim();
  if (!clean) return "";
  return clean.length > maxLen ? clean.slice(0, maxLen) : clean;
}

function validateConversationId(raw) {
  if (typeof raw !== "string") return "";
  const trimmed = raw.trim();
  return trimmed && UUID_RE.test(trimmed) ? trimmed : "";
}

function validateModelArg(raw) {
  const clean = sanitizeLabel(raw, MAX_LABEL_LENGTH);
  return clean && !clean.startsWith("-") ? clean : "";
}

function validateEffortArg(raw) {
  const clean = sanitizeLabel(raw, 32).toLowerCase();
  return VALID_EFFORTS.has(clean) ? clean : "";
}

function validatePermissionArg(raw) {
  const clean = sanitizeLabel(raw, 32);
  if (!VALID_PERMISSIONS.has(clean)) return "";
  return clean === "auto" ? "default" : clean;
}

function normalizeCloudPermissionTarget(raw) {
  const clean = sanitizeLabel(raw, 32);
  if (!clean) return "";
  if (clean === "ask" || clean === "default") return "ask";
  if (clean === "acceptEdits" || clean === "accept-edits") return "acceptEdits";
  if (clean === "plan") return "plan";
  if (clean === "bypass") return "bypass";
  return "";
}

function mapTelemetryCycleMode(raw) {
  if (typeof raw !== "string") return "";
  const clean = raw.trim().toLowerCase();
  if (!clean || clean === "default" || clean === "ask") return "ask";
  if (clean === "accept-edits" || clean === "acceptedits") return "acceptEdits";
  if (clean === "plan") return "plan";
  return "";
}

function promptFingerprint(prompt) {
  if (!prompt || typeof prompt !== "object") return "";
  const opts = Array.isArray(prompt.options)
    ? prompt.options.map((o) => `${o?.label || ""}:${o?.checked === true ? "1" : o?.checked === false ? "0" : ""}`).join("|")
    : "";
  return [
    prompt.kind || "",
    prompt.questionIndex ?? "",
    prompt.questionCount ?? "",
    prompt.title || "",
    prompt.body || "",
    prompt.optionsPending ? "1" : "0",
    prompt.multiSelect ? "1" : "0",
    prompt.expectsTextInput ? "1" : "0",
    prompt.expectsYesNo ? "1" : "0",
    opts,
  ].join("\0");
}

// Cursor, checked state and VT offsets change while a single card is open.
// Include command / diff details even when every option has the same label.
function promptBaseFingerprint(prompt) {
  if (!prompt) return "";
  return JSON.stringify([
    prompt.kind, prompt.title, prompt.body, prompt.detail, prompt.reason, prompt.warning, prompt.authUrl,
    prompt.questionIndex, prompt.questionCount, prompt.optionsPending, prompt.multiSelect,
    prompt.expectsTextInput, prompt.expectsYesNo, prompt.writeInOptionIndex, prompt.feedbackOptionIndex,
    prompt.submitOptionIndex, prompt.options?.map(o => [o.index, o.label, o.description, o.isSubmitRow]),
  ]);
}

function findMultiSelectSubmitIndex(prompt) {
  if (!prompt?.multiSelect || !Array.isArray(prompt.options)) return -1;
  if (Number.isInteger(prompt.submitOptionIndex) && prompt.submitOptionIndex >= 0 && prompt.submitOptionIndex < prompt.options.length) {
    return prompt.submitOptionIndex;
  }
  return prompt.options.findIndex((o) => o && (o.isSubmitRow === true || /^submit\b/i.test(String(o.label || "").trim())));
}

function normalizePersistedReposSync(repos) {
  if (!Array.isArray(repos)) return [];
  const seen = new Set();
  const out = [];
  for (const entry of repos) {
    if (!entry || typeof entry !== "object" || typeof entry.key !== "string") continue;
    const key = entry.key.trim();
    const parts = key.split("/");
    if (parts.length !== 2 || !GITHUB_OWNER_RE.test(parts[0]) || !GITHUB_REPO_RE.test(parts[1])) continue;
    const lower = key.toLowerCase();
    if (seen.has(lower)) continue;
    seen.add(lower);
    const branch = typeof entry.branch === "string" && entry.branch.trim() && entry.branch.trim().length <= 200 && !/[\0\r\n\s]/.test(entry.branch.trim())
      ? entry.branch.trim()
      : "";
    out.push(branch ? { key, branch } : { key });
    if (out.length >= 20) break;
  }
  return out;
}

function normalizePersistedDescriptorSync(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const id = typeof raw.id === "string" ? raw.id.trim() : "";
  if (!isCloudSessionId(id)) return null;
  const rawConv = typeof raw.conversationId === "string" ? raw.conversationId.trim() : "";
  const conversationId = rawConv && UUID_RE.test(rawConv) ? rawConv : "";
  const conversationTitle = sanitizeLabel(raw.conversationTitle);
  const environmentId = sanitizeLabel(raw.environmentId) || "cloud:antigravity";
  const environmentName = sanitizeLabel(raw.environmentName) || "Antigravity Cloud";
  const rawProject = sanitizeLabel(raw.project, MAX_PROJECT_LENGTH);
  const project = rawProject && !rawProject.startsWith("-") ? rawProject : "";
  const repos = normalizePersistedReposSync(raw.repos);
  const title = sanitizeLabel(raw.title) || conversationTitle || environmentName || project || "Antigravity Cloud";
  const customTitle = raw.customTitle === true;
  let model = null;
  if (typeof raw.model === "string") {
    const clean = sanitizeLabel(raw.model);
    if (clean && !clean.startsWith("-")) model = clean;
  } else if (raw.model && typeof raw.model === "object" && !Array.isArray(raw.model)) {
    const mid = sanitizeLabel(raw.model.id);
    const dname = sanitizeLabel(raw.model.display_name || raw.model.displayName);
    const meff = sanitizeLabel(raw.model.effort, 32).toLowerCase();
    if (mid || dname) {
      model = { id: mid || dname, display_name: dname || mid, ...(VALID_EFFORTS.has(meff) ? { effort: meff } : {}) };
    }
  }
  const rawEffort = sanitizeLabel(raw.effort, 32).toLowerCase();
  const effort = VALID_EFFORTS.has(rawEffort) ? rawEffort : "";
  const permission = validatePermissionArg(raw.permission);
  const planTier = sanitizeLabel(raw.planTier);
  const account = sanitizeLabel(raw.account);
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

/**
 * Environment for `agy --remote-agent`:
 * - Inherits user environment + ~/.local/bin, /opt/homebrew/bin, /usr/local/bin on PATH
 * - Applies login-shell proxy settings (agy Go binary honors HTTP_PROXY/HTTPS_PROXY/ALL_PROXY/NO_PROXY)
 * - Strips Electron/OpenClaude internal variables AND API-key/ADC overrides because `--remote-agent`
 *   requires personal Google Account OAuth sign-in (GEMINI_API_KEY is explicitly unsupported).
 */
function buildCloudEnv(base = process.env, { shellProxy = {}, version = "", strip = [], platform = process.platform } = {}) {
  const env = {};
  const isWin = platform === "win32";
  const stripped = new Set([
    "GEMINI_API_KEY",
    "GOOGLE_API_KEY",
    "GOOGLE_GEMINI_BASE_URL",
    "AGY_ADC_AUTH",
    ...(Array.isArray(strip) ? strip.filter((k) => typeof k === "string") : []),
  ]);
  for (const [key, value] of Object.entries(base || {})) {
    if (typeof value !== "string" || value.includes("\0")) continue;
    if (/^(?:ELECTRON_|CODE_DESKTOP_)/.test(key) || stripped.has(key)) continue;
    env[key] = value;
  }
  const pathKey = isWin ? (Object.keys(env).find((k) => k.toLowerCase() === "path") || "Path") : "PATH";
  const delimiter = isWin ? ";" : ":";
  const homeDir = env.HOME || env.USERPROFILE || os.homedir();
  const extra = isWin
    ? [path.win32.join(homeDir, ".local", "bin")]
    : [path.join(homeDir, ".local", "bin"), "/opt/homebrew/bin", "/usr/local/bin"];
  const fallbackPath = isWin ? "" : "/usr/bin:/bin:/usr/sbin:/sbin";
  const parts = (env[pathKey] || fallbackPath).split(delimiter).filter(Boolean);
  env[pathKey] = [...extra.filter((entry) => !parts.includes(entry)), ...parts].join(delimiter);
  Object.assign(env, proxyEnv(env, shellProxy));
  env.TERM = "xterm-256color";
  env.COLORTERM = "truecolor";
  env.TERM_PROGRAM = "CodeDesktop";
  env.AGY_CLI_OSC94 = "on";
  if (version) env.TERM_PROGRAM_VERSION = String(version);
  if (!isWin && !env.LANG && !env.LC_ALL && !env.LC_CTYPE) env.LANG = "en_US.UTF-8";
  delete env.TERM_SESSION_ID;
  delete env.NO_COLOR;
  return env;
}

function shellSingleQuote(value) {
  return `'${String(value).replace(/'/g, `'\\''`)}'`;
}

function escapeBatchValue(value) {
  return String(value).replace(/%/g, "%%").replace(/[\r\n\0"]/g, "");
}

function createBridgeDir({ platform = process.platform, execPath: customExecPath = null } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "openclaude-agy-cloud-"));
  try { fs.chmodSync(dir, 0o700); } catch {}
  const statusFile = path.join(dir, "status.json");
  const statusTmp = path.join(dir, "status.json.tmp");
  const settingsFile = path.join(dir, "settings.json");
  const isWin = platform === "win32";
  let scriptFile;
  let statusCommand;

  if (isWin) {
    scriptFile = path.join(dir, "statusline.cjs");
    const cmdFile = path.join(dir, "statusline.cmd");
    const scriptBody = [
      '"use strict";',
      'const fs = require("node:fs");',
      `const tmp = ${JSON.stringify(statusTmp)} + "." + process.pid;`,
      `const dst = ${JSON.stringify(statusFile)};`,
      'try {',
      '  const data = fs.readFileSync(0);',
      '  fs.writeFileSync(tmp, data, { mode: 0o600 });',
      '  fs.renameSync(tmp, dst);',
      '} catch {',
      '  try { fs.unlinkSync(tmp); } catch {}',
      '}',
      "",
    ].join("\n");
    fs.writeFileSync(scriptFile, scriptBody, { mode: 0o700 });
    const nodeBin = customExecPath || electronNodeBinary();
    const cmdBody = [
      "@echo off",
      ...(process.versions?.electron ? ['set "ELECTRON_RUN_AS_NODE=1"'] : []),
      'set "NODE_OPTIONS="',
      `"${escapeBatchValue(nodeBin)}" "${escapeBatchValue(scriptFile)}"`,
      "",
    ].join("\r\n");
    fs.writeFileSync(cmdFile, cmdBody, { mode: 0o700 });
    statusCommand = `"${escapeBatchValue(cmdFile)}"`;
  } else {
    // Pure POSIX /bin/sh bridge: ~5-30ms latency, never spawns the foreground macOS .app binary,
    // works under Finder's minimal PATH=/usr/bin:/bin, hostile NODE_OPTIONS, and non-POSIX $SHELL (tcsh/fish).
    scriptFile = path.join(dir, "statusline.sh");
    const shBody = [
      "#!/bin/sh",
      "umask 077",
      `tmp=${shellSingleQuote(statusTmp)}".$$"`,
      `dst=${shellSingleQuote(statusFile)}`,
      'if /bin/cat > "$tmp"; then',
      '  /bin/mv -f "$tmp" "$dst"',
      "else",
      '  /bin/rm -f "$tmp"',
      "  exit 1",
      "fi",
      "",
    ].join("\n");
    fs.writeFileSync(scriptFile, shBody, { mode: 0o700 });
    statusCommand = `/bin/sh ${shellSingleQuote(scriptFile)}`;
  }

  const settingsBody = JSON.stringify({
    altScreenMode: "never",
    verbosity: "high",
    runningLightSpeed: "off",
    clearScrollbackOnResize: false,
    statusLine: {
      type: "command",
      command: statusCommand,
      enabled: true,
      stack_with_default: true,
    },
  });
  fs.writeFileSync(settingsFile, settingsBody, { mode: 0o600 });
  return { dir, statusFile, scriptFile, settingsFile, statusCommand };
}

function runExec(execFileImpl, file, args, options) {
  return new Promise((resolve) => {
    execFileImpl(file, args, options, (error, stdout, stderr) => {
      resolve({
        ok: !error,
        code: error?.code ?? 0,
        stdout: String(stdout ?? ""),
        stderr: String(stderr ?? ""),
        error,
      });
    });
  });
}

function createAntigravityCloudService(options = {}) {
  const {
    findBinary = findAgyBinary,
    shellProxy = loginShellProxy,
    baseEnv = null,
    stripEnv = null,
    version = "",
    loadPty = loadNodePty,
    forceScript = false,
    execFileImpl = execFile,
    spawnImpl = spawn,
    enableBridge = true,
    stateFile = null,
    onChange = () => {},
    onLifecycle = () => {},
  } = options;

  let modelPromise = null;
  let parserPromise = null;
  const getModel = () => (modelPromise ??= import("./antigravity-cloud-model.mjs"));
  const getParser = () => (parserPromise ??= import("./antigravity-cloud-parser.mjs"));

  const records = new Map();
  const subscribers = new Set();
  const stateListeners = new Set();
  let disposed = false;
  let closeEpoch = 0;
  let pendingStarts = 0;
  let cachedStatus = null;
  let cachedStatusAt = 0;
  let statusInFlight = null;
  let lastObservedPlanTier = null;
  let loginProc = null;
  let loginState = null;
  let loginTimer = null;
  let cachedUsage = null;
  let cachedUsageAt = 0;
  let usageInFlight = null;

  function notifyStateChange() {
    try { onChange(); } catch {}
    for (const listener of [...stateListeners]) {
      try { listener(); } catch {}
    }
  }

  function emitLifecycle(event) {
    try { onLifecycle(event); } catch {}
  }

  function invalidateUsageCache() {
    // A response from before the invalidation must not refill the current cache.
    usageInFlight = null;
    cachedUsage = null;
    cachedUsageAt = 0;
  }

  function clearRespondSequenceTimers(record) {
    if (record.respondTimer) {
      clearTimeout(record.respondTimer);
      record.respondTimer = null;
    }
    if (record.respondTextTimer) {
      clearTimeout(record.respondTextTimer);
      record.respondTextTimer = null;
    }
  }

  function resetRespondQueueState(record) {
    record.respondActionKey = "";
    record.respondQueue = [];
    record.respondMultiSelectActive = false;
    record.respondMultiSelectSubmitted = false;
    record.multiSelectCursor = -1;
    record.multiSelectPromptBaseKey = "";
  }

  function clearRecordTimers(record) {
    if (record.flushTimer) {
      clearTimeout(record.flushTimer);
      record.flushTimer = null;
    }
    if (record.snapshotTimer) {
      clearTimeout(record.snapshotTimer);
      record.snapshotTimer = null;
    }
    clearRespondSequenceTimers(record);
    if (record.respondHoldTimer) {
      clearTimeout(record.respondHoldTimer);
      record.respondHoldTimer = null;
    }
    if (record.scriptExitTimer) {
      clearTimeout(record.scriptExitTimer);
      record.scriptExitTimer = null;
    }
    cancelQueuedInput(record);
    record.respondInFlight = false;
    record.respondPromptKey = "";
    resetRespondQueueState(record);
  }

  function releaseRespondHold(record) {
    if (record.respondHoldTimer) {
      clearTimeout(record.respondHoldTimer);
      record.respondHoldTimer = null;
    }
    record.respondInFlight = false;
    record.respondPromptKey = "";
    resetRespondQueueState(record);
  }

  function armRespondHold(record, promptKey, holdMs = PROMPT_RESPOND_HOLD_MS) {
    if (record.respondHoldTimer) {
      clearTimeout(record.respondHoldTimer);
      record.respondHoldTimer = null;
    }
    record.respondInFlight = true;
    record.respondPromptKey = promptKey || "";
    record.respondToken = record.snapshot?.promptToken;
    const gen = record.generation;
    record.respondHoldTimer = setTimeout(() => {
      record.respondHoldTimer = null;
      if (record.generation !== gen) return;
      clearRespondSequenceTimers(record);
      record.respondInFlight = false;
      record.respondPromptKey = "";
      resetRespondQueueState(record);
      if (!disposed && records.has(record.id)) scheduleSnapshot(record);
    }, holdMs);
    record.respondHoldTimer.unref?.();
  }

  function serializeRecordForDisk(record) {
    const tel = record.telemetry || null;
    return {
      id: record.id,
      conversationId: tel?.conversation_id || record.conversationId || "",
      conversationTitle: tel?.conversation_title || record.conversationTitle || "",
      title: record.title || "",
      customTitle: Boolean(record.customTitle),
      environmentId: record.environmentId,
      environmentName: record.environmentName,
      project: record.project || "",
      repos: record.repos || [],
      model: tel?.model || record.persistedModel || record.launchOpts?.model || "",
      effort: record.launchOpts?.effort || "",
      permission: record.runtimePermission || record.launchOpts?.permission || "",
      planTier: tel?.plan_tier || record.planTier || "",
      account: tel?.email || record.account || "",
      createdAt: record.createdAt,
      lastActivityAt: record.lastActivityAt,
    };
  }

  function savePersistedState() {
    if (!stateFile) return;
    let tmp = null;
    try {
      const list = [...records.values()]
        .sort((a, b) => (a.createdAt - b.createdAt) || a.id.localeCompare(b.id))
        .slice(-MAX_PERSISTED_SESSIONS)
        .map(serializeRecordForDisk);
      fs.mkdirSync(path.dirname(stateFile), { recursive: true });
      tmp = `${stateFile}.tmp.${process.pid}.${crypto.randomBytes(6).toString("hex")}`;
      fs.writeFileSync(tmp, JSON.stringify({ version: PERSISTED_SESSIONS_VERSION, sessions: list }, null, 2), { mode: 0o600 });
      fs.renameSync(tmp, stateFile);
      tmp = null;
    } catch {
    } finally {
      if (tmp) {
        try { fs.unlinkSync(tmp); } catch {}
      }
    }
  }

  function loadPersisted({ broadcastAdded = false } = {}) {
    if (!stateFile) return 0;
    let parsed;
    try {
      const raw = fs.readFileSync(stateFile, "utf8");
      parsed = JSON.parse(raw);
    } catch {
      return 0;
    }
    if (!parsed || typeof parsed !== "object" || parsed.version !== PERSISTED_SESSIONS_VERSION || !Array.isArray(parsed.sessions)) {
      return 0;
    }
    let added = 0;
    for (const rawEntry of parsed.sessions) {
      const desc = normalizePersistedDescriptorSync(rawEntry);
      if (!desc || records.has(desc.id)) continue;
      if (desc.planTier && !lastObservedPlanTier) lastObservedPlanTier = desc.planTier;
      const modelStr = typeof desc.model === "string" ? desc.model : (desc.model?.id || "");
      const record = {
        id: desc.id,
        environmentId: desc.environmentId,
        environmentName: desc.environmentName,
        project: desc.project,
        repos: desc.repos,
        title: desc.title,
        customTitle: desc.customTitle,
        conversationId: desc.conversationId || null,
        conversationTitle: desc.conversationTitle || null,
        persistedModel: desc.model && typeof desc.model === "object" ? desc.model : null,
        planTier: desc.planTier || null,
        account: desc.account || null,
        resumable: true,
        launchOpts: {
          project: desc.project,
          newProject: false,
          continueLatest: false,
          conversationId: desc.conversationId || "",
          prompt: "",
          model: modelStr,
          effort: desc.effort || "",
          permission: desc.permission || "",
        },
        args: [],
        status: "exited",
        exitCode: 0,
        signal: null,
        backend: null,
        error: null,
        errorDetail: null,
        createdAt: desc.createdAt,
        startedAt: desc.createdAt,
        lastActivityAt: desc.lastActivityAt,
        size: clampSize(120, 50),
        chunks: [],
        kept: 0,
        pending: "",
        outputSeq: 0,
        flushTimer: null,
        snapshotTimer: null,
        inputTimer: null,
        inputQueue: [],
        inputBusy: false,
        respondTimer: null,
        respondHoldTimer: null,
        respondTextTimer: null,
        respondInFlight: false,
        respondPromptKey: "",
        respondActionKey: "",
        respondQueue: [],
        respondMultiSelectActive: false,
        respondMultiSelectSubmitted: false,
        multiSelectCursor: -1,
        multiSelectPromptBaseKey: "",
        scriptExitTimer: null,
        dirtyInputHint: false,
        clearedNoticeText: "",
        dismissedNotice: "",
        pendingClear: false,
        pendingAutoResumeTurn: false,
        lastHandledResetKey: null,
        generation: 0,
        restartSeq: 0,
        permissionSwitchSeq: 0,
        runtimePermission: null,
        sawTelemetryCycleMode: false,
        proc: null,
        parser: null,
        vt: null,
        idState: null,
        telemetry: null,
        optimisticPrompts: [],
        optimisticSeq: 0,
        optimisticTurnIds: new Set(),
        turnTimes: {},
        reasoningTimes: new Map(),
        seenTurnIds: new Set(),
        hasSettledIdle: false,
        resumedHistoryPending: Boolean(desc.conversationId),
        lastConversationId: desc.conversationId || null,
        pendingSubmitAt: 0,
        sawActiveWorkForSubmit: false,
        snapshot: null,
        bridge: null,
        statusWatcher: null,
        statusPollTimer: null,
        lastStatusRaw: "",
        lifecycleState: { working: false, activeTurnId: null, promptKey: "", lastProgressAt: 0 },
      };
      record.snapshot = buildSnapshot(record);
      records.set(desc.id, record);
      added += 1;
      if (broadcastAdded) {
        broadcast({ kind: "session", session: sessionInfo(record) });
      }
      if (records.size >= MAX_PERSISTED_SESSIONS) break;
    }
    if (added > 0 && broadcastAdded) notifyStateChange();
    return added;
  }

  function reloadPersisted() {
    return loadPersisted({ broadcastAdded: true });
  }

  function safeSend(sender, event) {
    if (!sender || sender.isDestroyed?.()) {
      subscribers.delete(sender);
      return;
    }
    try { sender.send("antigravity-cloud:event", event); }
    catch { subscribers.delete(sender); }
  }

  function broadcast(event) {
    for (const sender of [...subscribers]) safeSend(sender, event);
  }

  function subscribe(sender) {
    if (!sender || sender.isDestroyed?.()) return;
    if (!subscribers.has(sender)) {
      subscribers.add(sender);
      sender.once?.("destroyed", () => subscribers.delete(sender));
    }
  }

  function isAwaitingFirstResponse(record) {
    if (record.status !== "running" || !record.pendingSubmitAt) return false;
    if (record.sawActiveWorkForSubmit) return false;
    if (Date.now() - record.pendingSubmitAt > SUBMIT_GRACE_MS) {
      record.pendingSubmitAt = 0;
      return false;
    }
    return true;
  }

  function hasActiveCloudTurn(record, snap = record.snapshot) {
    if (!record || record.status !== "running") return false;
    const responding = snap
      ? Boolean(snap.responding)
      : Boolean(sessionInfo(record).responding);
    if (!responding) return false;
    const state = snap?.agentState || record.telemetry?.agent_state || "initializing";
    // R06: Do not treat a prompt-less `initializing` connection handshake as an active user turn.
    if (state !== "initializing") return true;
    if (record.pendingSubmitAt > 0 || (Array.isArray(record.optimisticPrompts) && record.optimisticPrompts.length > 0)) {
      return true;
    }
    const items = snap?.items;
    if (Array.isArray(items) && items.length > 0) {
      const lastItem = items[items.length - 1];
      if (lastItem?.type === "userMessage" && !snap?.turnErrors?.[lastItem.turnId]) return true;
      if (items.some((item) => item?.status === "inProgress")) return true;
    }
    return false;
  }

  function isRecordBypassMode(record) {
    if (!record) return false;
    if (record.launchOpts?.permission === "bypass") return true;
    return Array.isArray(record.args) && record.args.includes("--dangerously-skip-permissions");
  }

  function effectiveRecordPermission(record) {
    if (!record) return "";
    if (isRecordBypassMode(record)) return "bypass";
    if (record.runtimePermission) return record.runtimePermission;
    return normalizeCloudPermissionTarget(record.launchOpts?.permission);
  }

  function sessionInfo(record) {
    const tel = record.telemetry || null;
    const snap = record.snapshot || null;
    const fallbackState = tel?.agent_state || (record.status === "running" ? "initializing" : "idle");
    const agentState = record.status !== "running"
      ? "idle"
      : (snap?.agentState || fallbackState);
    const responding = record.status === "running" && (
      snap
        ? Boolean(snap.responding)
        : (
            agentState === "working" ||
            agentState === "tool_use" ||
            agentState === "reviewing" ||
            agentState === "authenticating" ||
            agentState === "initializing" ||
            isAwaitingFirstResponse(record)
          )
    );
    const conversationId = tel?.conversation_id || record.conversationId || null;
    const conversationTitle = tel?.conversation_title || record.conversationTitle || null;
    const permission = record.runtimePermission || validatePermissionArg(record.launchOpts?.permission);
    return {
      id: record.id,
      isCloud: true,
      environmentId: record.environmentId,
      environmentName: record.environmentName,
      project: record.project,
      repos: record.repos,
      title: record.title,
      customTitle: Boolean(record.customTitle),
      conversationId,
      conversationTitle,
      resumable: Boolean(record.resumable || (record.status === "exited" && conversationId)),
      model: tel?.model || record.persistedModel || null,
      permission,
      planTier: tel?.plan_tier || record.planTier || null,
      account: tel?.email || record.account || null,
      agentState,
      responding,
      toolConfirmationPending: tel?.tool_confirmation_pending === true,
      contextWindow: tel?.context_window || null,
      quota: tel?.quota || null,
      status: record.status,
      exitCode: record.exitCode,
      signal: record.signal,
      backend: record.backend,
      limited: record.backend === "script",
      error: record.error,
      ...(record.errorDetail ? { errorDetail: record.errorDetail } : {}),
      createdAt: record.createdAt,
      startedAt: record.startedAt ?? record.createdAt,
      lastActivityAt: record.lastActivityAt,
      cols: record.size.cols,
      rows: record.size.rows,
      args: [...record.args],
    };
  }

  function syncLifecycle(record, snap) {
    if (!record.lifecycleState) {
      record.lifecycleState = { working: false, activeTurnId: null, promptKey: "", lastProgressAt: 0 };
    }
    const lc = record.lifecycleState;
    const cloudKey = `cloud:${record.id}`;
    const nowWorking = hasActiveCloudTurn(record, snap);
    const wasWorking = lc.working;
    const activeTurnId = snap?.activeTurnId || lc.activeTurnId || `${record.id}:turn-1`;
    let workingChanged = false;

    if (!wasWorking && nowWorking) {
      const isAutoResume = record.pendingAutoResumeTurn === true;
      record.pendingAutoResumeTurn = false;
      lc.working = true;
      lc.activeTurnId = activeTurnId;
      lc.lastProgressAt = Date.now();
      workingChanged = true;
      emitLifecycle({
        kind: "turn-started",
        id: record.id,
        cloudKey,
        turnId: activeTurnId,
        title: record.title,
        environmentName: record.environmentName,
        conversationId: record.telemetry?.conversation_id || record.conversationId || null,
        ...(isAutoResume ? { isAutoResume: true } : {}),
      });
    } else if (wasWorking && nowWorking) {
      if (snap?.activeTurnId) lc.activeTurnId = snap.activeTurnId;
      const now = Date.now();
      if (now - lc.lastProgressAt >= PROGRESS_EMIT_THROTTLE_MS) {
        lc.lastProgressAt = now;
        emitLifecycle({
          kind: "turn-progress",
          id: record.id,
          cloudKey,
          turnId: lc.activeTurnId || activeTurnId,
        });
      }
    } else if (wasWorking && !nowWorking) {
      const doneTurnId = lc.activeTurnId || activeTurnId;
      lc.working = false;
      lc.activeTurnId = null;
      workingChanged = true;
      const hasErr = Boolean(snap?.turnErrors?.[doneTurnId]) || (record.status === "exited" && record.exitCode !== 0 && record.exitCode !== null);
      invalidateUsageCache();
      emitLifecycle({
        kind: "turn-completed",
        id: record.id,
        cloudKey,
        turnId: doneTurnId,
        status: hasErr ? "failed" : "completed",
        title: record.title,
        environmentName: record.environmentName,
      });
    }

    const nextPromptKey = record.status === "running" && snap?.pendingPrompt ? promptFingerprint(snap.pendingPrompt) : "";
    if (nextPromptKey && nextPromptKey !== lc.promptKey) {
      lc.promptKey = nextPromptKey;
      const pk = snap.pendingPrompt.kind;
      emitLifecycle({
        kind: "prompt-pending",
        id: record.id,
        cloudKey,
        promptKind: pk === "question" ? "question" : pk === "auth" ? "auth" : "permission",
        title: record.title,
        environmentName: record.environmentName,
        promptTitle: snap.pendingPrompt.title || "",
      });
    } else if (!nextPromptKey) {
      lc.promptKey = "";
    }

    if (workingChanged) notifyStateChange();
  }

  function buildSnapshot(record) {
    const awaiting = isAwaitingFirstResponse(record);
    if (!record.parser || !record.vt) {
      const liveStatusText = record.status === "running" ? "Connecting to Google Cloud…" : "";
      return {
        items: [],
        asides: [],
        turnErrors: {},
        turnTimes: { ...(record.turnTimes || {}) },
        activeTurnId: null,
        streamingItemId: null,
        streamingReasoningId: null,
        itemPhases: {},
        responding: record.status === "running",
        agentState: record.telemetry?.agent_state || (record.status === "running" ? "initializing" : "idle"),
        liveStatusText,
        liveStatusKey: liveStatusText,
        inputNotice: "",
        projectFallback: false,
        transcriptReset: false,
        resetKey: null,
        respondBusy: Boolean(record.respondInFlight),
        pendingPrompt: null,
        osc94: { state: "hidden", code: 0, progress: null },
        telemetry: record.telemetry || null,
      };
    }

    // F055: Reset turn/reasoning clock maps when conversation_id switches (e.g. `/resume` into a different conversation).
    const nextConvId = record.telemetry?.conversation_id || null;
    const changedConversation = nextConvId && record.lastConversationId && nextConvId !== record.lastConversationId;
    if (changedConversation) {
      record.turnTimes = {};
      record.reasoningTimes?.clear?.();
      record.seenTurnIds?.clear?.();
      record.optimisticTurnIds?.clear?.();
      record.optimisticPrompts = [];
      record.hasSettledIdle = false;
      record.resumedHistoryPending = true;
      record.idState?.reset?.();
    }
    if (nextConvId) {
      record.lastConversationId = nextConvId;
      record.conversationId = nextConvId;
    }

    const redrawing = !changedConversation && !record.pendingClear && Date.now() < record.resizeUntil;
    if (!redrawing) record.resizeQuestion = null;
    let snap = record.parser.extractCloudTranscript(record.vt, {
      previous: changedConversation || record.pendingClear ? null : record.resizeQuestion || record.snapshot,
      redrawing,
      telemetry: record.telemetry,
      optimisticPrompts: record.optimisticPrompts,
      sessionId: record.id,
      running: record.status === "running",
      awaitingFirstResponse: awaiting,
      idState: record.idState || null,
    });

    // F059: Reset turn/reasoning clocks cleanly ONCE per monotonic `resetKey` (or settled `pendingClear`),
    // then re-extract once with the freshly reset `idState` so the very first post-`/clear` snapshot has stable IDs.
    // agy repaints the whole splash and transcript with CSI 2J on SIGWINCH.
    // Still honor the VT cut, but keep clocks when a known turn was redrawn.
    const eraseChanged = snap.resetKey?.startsWith("erase:") && snap.resetKey !== record.lastHandledResetKey;
    if (eraseChanged && redrawing &&
        snap.items.some(item => item.type === "userMessage" && record.seenTurnIds.has(item.turnId))) {
      record.lastHandledResetKey = snap.resetKey;
    }
    if (eraseChanged || changedConversation) record.resizeUntil = 0;
    const hasNewResetKey = Boolean(snap.resetKey && snap.resetKey !== record.lastHandledResetKey);
    const pendingClearSettled = Boolean(record.pendingClear && !snap.inputNotice && snap.items.length === 0);
    if (hasNewResetKey || pendingClearSettled) {
      record.pendingClear = false;
      record.turnTimes = {};
      record.reasoningTimes?.clear?.();
      record.seenTurnIds?.clear?.();
      record.optimisticTurnIds?.clear?.();
      record.optimisticPrompts = [];
      record.resumedHistoryPending = false;
      record.idState?.reset?.();
      if (snap.resetKey) {
        record.lastHandledResetKey = snap.resetKey;
      }
      snap = record.parser.extractCloudTranscript(record.vt, {
        telemetry: record.telemetry,
        optimisticPrompts: record.optimisticPrompts,
        sessionId: record.id,
        running: record.status === "running",
        awaitingFirstResponse: awaiting,
        idState: record.idState || null,
      });
    }

    // F059: Honor server-side dismissed notice and clear tracked clearedNoticeText once notice disappears.
    if (record.dismissedNotice && snap.inputNotice === record.dismissedNotice) {
      snap.inputNotice = "";
    }
    if (!snap.inputNotice) {
      record.clearedNoticeText = "";
    }

    // Prune optimistic prompts once confirmed in parsed VT rows so old prompts can never resurrect after >4000 rows scroll off.
    if (Array.isArray(snap.confirmedOptimisticIds) && snap.confirmedOptimisticIds.length > 0 && record.optimisticPrompts.length > 0) {
      const confirmed = new Set(snap.confirmedOptimisticIds);
      record.optimisticPrompts = record.optimisticPrompts.filter((entry) => !entry?.id || !confirmed.has(entry.id));
    }

    // F055 & F056: Track per-turn timestamps (Unix seconds) + `startOutputTokens` for live turns only,
    // avoiding stamping bulk historical `/resume` turns with synthetic `nowSec`.
    const nowSec = Math.floor(Date.now() / 1000);
    const rawOutTokens = Number(record.telemetry?.context_window?.total_output_tokens);
    const curOutputTokens = Number.isFinite(rawOutTokens) && rawOutTokens >= 0 ? rawOutTokens : 0;
    if (!record.turnTimes) record.turnTimes = {};
    if (!record.seenTurnIds) record.seenTurnIds = new Set();
    if (!record.optimisticTurnIds) record.optimisticTurnIds = new Set();
    const visibleTurns = new Set();
    for (const item of snap.items) {
      if (!item?.turnId) continue;
      visibleTurns.add(item.turnId);
      if (!record.seenTurnIds.has(item.turnId)) {
        record.seenTurnIds.add(item.turnId);
        const isOptimistic = record.optimisticTurnIds.has(item.turnId);
        const isCurrentActive = snap.responding && snap.activeTurnId === item.turnId;
        const hasReplyOrError = snap.items.some((entry) => entry?.turnId === item.turnId && entry.type !== "userMessage") || Boolean(snap.turnErrors?.[item.turnId]);
        const isHistorical = !isOptimistic && !isCurrentActive && hasReplyOrError && (record.resumedHistoryPending || (!record.hasSettledIdle && !record.pendingSubmitAt));
        if (!isHistorical && !record.turnTimes[item.turnId]) {
          record.turnTimes[item.turnId] = { startedAt: nowSec, completedAt: null, startOutputTokens: curOutputTokens };
        }
      }
    }
    for (const turnId of visibleTurns) {
      const entry = record.turnTimes[turnId];
      if (!entry || entry.completedAt !== null) continue;
      const isCurrentActive = snap.responding && snap.activeTurnId === turnId;
      const hasTurnResponse = snap.items.some((item) => item?.turnId === turnId && item.type !== "userMessage") || Boolean(snap.turnErrors?.[turnId]);
      if (!isCurrentActive && (hasTurnResponse || !snap.responding)) {
        entry.completedAt = nowSec;
      }
    }
    if (!snap.responding && snap.items.length > 0) {
      record.hasSettledIdle = true;
      record.resumedHistoryPending = false;
    }
    snap.turnTimes = Object.fromEntries(Object.entries(record.turnTimes).map(([k, v]) => [k, { ...v }]));

    // F064: Track `startedAtMs` / `completedAtMs` on live reasoning items so Thinking elapsed/hold copy works.
    if (!record.reasoningTimes) record.reasoningTimes = new Map();
    const nowMs = Date.now();
    for (const item of snap.items) {
      if (item?.type !== "reasoning" || !item.id) continue;
      const isStreamingThis = snap.streamingReasoningId === item.id;
      let rt = record.reasoningTimes.get(item.id);
      if (isStreamingThis) {
        if (!rt) {
          rt = { startedAtMs: nowMs, completedAtMs: null };
          record.reasoningTimes.set(item.id, rt);
        }
        item.startedAtMs = rt.startedAtMs;
      } else if (rt) {
        if (rt.completedAtMs === null) rt.completedAtMs = nowMs;
        item.startedAtMs = rt.startedAtMs;
        item.completedAtMs = rt.completedAtMs;
      } else if (Number.isFinite(item.durationMs) && item.durationMs > 0) {
        rt = { startedAtMs: nowMs - item.durationMs, completedAtMs: nowMs };
        record.reasoningTimes.set(item.id, rt);
        item.startedAtMs = rt.startedAtMs;
        item.completedAtMs = rt.completedAtMs;
      }
    }

    // F066 / R12 / R18: Release respondInFlight lock once the prompt settles or changes,
    // NEVER while `respondTimer` or `respondTextTimer` still has queued PTY keystrokes to inject
    // (or while queued multi-select steps remain pending on the same prompt).
    // Once a multi-select submit has been sent (`respondMultiSelectSubmitted`), hold until `promptReplaced`
    // so an earlier toggle's `[x]` checkbox echo cannot prematurely clear `respondInFlight` via stale `step.promptKey`.
    const identity = promptBaseFingerprint(snap.pendingPrompt);
    if (identity !== record.promptIdentity || changedConversation || record.promptGeneration !== record.generation) {
      record.promptIdentity = identity;
      record.promptGeneration = record.generation;
      record.promptToken = identity ? crypto.randomUUID() : null;
    }
    snap.promptToken = record.promptToken;
    if (record.respondInFlight && record.respondPromptKey) {
      // A write-in may replace the list with a plain text field. A new card,
      // however, must never consume the previous card's keystrokes.
      if (record.respondToken !== snap.promptToken && (snap.pendingPrompt || snap.livePicker || !record.respondTextTimer)) {
        clearRespondSequenceTimers(record);
        releaseRespondHold(record);
      }
      const hasPendingTimers = Boolean(record.respondTimer || record.respondTextTimer);
      const nextKey = promptFingerprint(snap.pendingPrompt);
      const nextBaseKey = promptBaseFingerprint(snap.pendingPrompt);
      const promptReplaced = !snap.pendingPrompt || (
        record.respondMultiSelectActive
          ? nextBaseKey !== record.multiSelectPromptBaseKey
          : nextKey !== record.respondPromptKey
      );
      if (!hasPendingTimers && (promptReplaced || (!record.respondMultiSelectSubmitted && record.respondQueue.length === 0 && nextKey !== record.respondPromptKey))) {
        releaseRespondHold(record);
      }
    }
    snap.respondBusy = Boolean(record.respondInFlight);

    if (record.pendingSubmitAt) {
      const lastItem = snap.items[snap.items.length - 1] || null;
      const gotResponse = Boolean(snap.pendingPrompt) || (lastItem && lastItem.type !== "userMessage") || Boolean(lastItem?.turnId && snap.turnErrors?.[lastItem.turnId]);
      if (gotResponse) {
        record.pendingSubmitAt = 0;
        record.sawActiveWorkForSubmit = false;
      }
    }
    return snap;
  }

  function emitSnapshot(record) {
    if (record.snapshotTimer) {
      clearTimeout(record.snapshotTimer);
      record.snapshotTimer = null;
    }
    if (disposed || !records.has(record.id)) return;
    record.snapshot = buildSnapshot(record);
    syncLifecycle(record, record.snapshot);
    broadcast({ kind: "snapshot", id: record.id, session: sessionInfo(record), snapshot: record.snapshot });
  }

  function scheduleSnapshot(record) {
    if (disposed || !records.has(record.id)) return;
    if (record.snapshotTimer) return;
    const publishSnapshot = () => {
      record.snapshotTimer = null;
      if (disposed || !records.has(record.id)) return;
      const remaining = record.deferQuestionUntil - Date.now();
      if (record.resizeQuestion && remaining > 0 && !record.respondInFlight && !record.pendingClear) {
        record.snapshotTimer = setTimeout(publishSnapshot, remaining);
        record.snapshotTimer.unref?.();
        return;
      }
      emitSnapshot(record);
    };
    record.snapshotTimer = setTimeout(() => {
      // A redraw can span multiple node-pty reads. If a new chunk arrived
      // right at the timer boundary, allow one flush interval for its tail.
      // Bound the delay so continuous output never starves the transcript.
      if (Date.now() - record.lastPtyChunkAt < FLUSH_MS) {
        record.snapshotTimer = setTimeout(publishSnapshot, FLUSH_MS);
        record.snapshotTimer.unref?.();
      } else {
        publishSnapshot();
      }
    }, SNAPSHOT_DEBOUNCE_MS);
    record.snapshotTimer.unref?.();
  }

  function ingestTelemetry(record, payload) {
    if (!payload || typeof payload !== "object") return;
    record.telemetry = payload;
    let persistedDirty = false;
    const state = payload.agent_state;
    if (record.pendingSubmitAt) {
      if (state === "working" || state === "tool_use" || state === "reviewing") {
        record.sawActiveWorkForSubmit = true;
      } else if (state === "idle" && record.sawActiveWorkForSubmit) {
        record.pendingSubmitAt = 0;
        record.sawActiveWorkForSubmit = false;
      }
    }
    if (typeof payload.plan_tier === "string" && payload.plan_tier.trim()) {
      const tier = payload.plan_tier.trim();
      if (record.planTier !== tier) {
        record.planTier = tier;
        persistedDirty = true;
      }
      lastObservedPlanTier = tier;
    }
    if (typeof payload.email === "string" && payload.email.trim() && record.account !== payload.email.trim()) {
      record.account = payload.email.trim();
      persistedDirty = true;
    }
    if (payload.model && typeof payload.model === "object") {
      record.persistedModel = payload.model;
    }
    let permissionChanged = false;
    if (!isRecordBypassMode(record)) {
      const rawCycleMode = typeof payload.cycle_mode === "string" ? payload.cycle_mode.trim() : "";
      if (rawCycleMode) {
        const mapped = mapTelemetryCycleMode(rawCycleMode);
        if (mapped) {
          record.sawTelemetryCycleMode = true;
          if (record.runtimePermission !== mapped || record.launchOpts?.permission !== mapped) {
            record.runtimePermission = mapped;
            if (record.launchOpts) record.launchOpts.permission = mapped;
            persistedDirty = true;
            permissionChanged = true;
          }
        }
      } else if (record.sawTelemetryCycleMode) {
        if (record.runtimePermission !== "ask" || record.launchOpts?.permission !== "ask") {
          record.runtimePermission = "ask";
          if (record.launchOpts) record.launchOpts.permission = "ask";
          persistedDirty = true;
          permissionChanged = true;
        }
      }
    }
    if (typeof payload.conversation_id === "string" && payload.conversation_id.trim() && record.conversationId !== payload.conversation_id.trim()) {
      record.conversationId = payload.conversation_id.trim();
      persistedDirty = true;
    }
    const convTitle = typeof payload.conversation_title === "string" ? payload.conversation_title.trim() : "";
    let published = false;
    if (convTitle) {
      if (record.conversationTitle !== convTitle) {
        record.conversationTitle = convTitle;
        persistedDirty = true;
      }
      if (!record.customTitle && convTitle !== record.title) {
        record.title = convTitle;
        publish(record);
        published = true;
      }
    }
    if (persistedDirty) savePersistedState();
    if (permissionChanged && !published) publish(record);
    scheduleSnapshot(record);
  }

  function readBridgeStatusFile(record) {
    const file = record.bridge?.statusFile;
    if (!file) return;
    try {
      const raw = fs.readFileSync(file, "utf8");
      if (!raw || raw === record.lastStatusRaw) return;
      const parsed = JSON.parse(raw);
      record.lastStatusRaw = raw;
      ingestTelemetry(record, parsed);
    } catch {}
  }

  function cleanupBridge(record) {
    if (record.statusWatcher) {
      try { record.statusWatcher.close(); } catch {}
      record.statusWatcher = null;
    }
    if (record.statusPollTimer) {
      clearInterval(record.statusPollTimer);
      record.statusPollTimer = null;
    }
    if (record.bridge?.dir) {
      try { fs.rmSync(record.bridge.dir, { recursive: true, force: true }); } catch {}
    }
    record.bridge = null;
    record.lastStatusRaw = "";
  }

  function setupBridge(record) {
    cleanupBridge(record);
    if (!enableBridge) return null;
    try {
      const bridge = createBridgeDir();
      record.bridge = bridge;
      try {
        record.statusWatcher = fs.watch(bridge.dir, () => readBridgeStatusFile(record));
        record.statusWatcher.on?.("error", () => {});
      } catch {
        record.statusWatcher = null;
      }
      record.statusPollTimer = setInterval(() => {
        if (record.status !== "running") return;
        readBridgeStatusFile(record);
      }, STATUS_POLL_MS);
      record.statusPollTimer.unref?.();
      return bridge;
    } catch {
      record.bridge = null;
      return null;
    }
  }

  function publish(record) {
    if (disposed || !records.has(record.id)) return;
    broadcast({ kind: "session", session: sessionInfo(record) });
    notifyStateChange();
  }

  function flush(record) {
    if (record.flushTimer) {
      clearTimeout(record.flushTimer);
      record.flushTimer = null;
    }
    if (disposed || !records.has(record.id)) {
      record.pending = "";
      return;
    }
    if (!record.pending) return;
    const data = record.pending;
    record.pending = "";
    record.outputSeq = (record.outputSeq || 0) + 1;
    broadcast({ kind: "output", id: record.id, data, seq: record.outputSeq, generation: record.generation });
  }

  function append(record, data) {
    if (!data || disposed || !records.has(record.id)) return;
    const text = String(data);
    record.lastActivityAt = Date.now();
    record.lastPtyChunkAt = record.lastActivityAt;
    record.chunks.push(text);
    record.kept += text.length;
    while (record.kept > MAX_SCROLLBACK_CHARS && record.chunks.length > 1) {
      record.kept -= record.chunks.shift().length;
    }
    if (record.kept > MAX_SCROLLBACK_CHARS && record.chunks.length === 1) {
      record.chunks[0] = record.chunks[0].slice(-MAX_SCROLLBACK_CHARS);
      record.kept = record.chunks[0].length;
    }
    if (record.vt) {
      try { record.vt.write(text); } catch {}
      scheduleSnapshot(record);
    }
    record.pending += text;
    if (record.pending.length >= 32 * 1024) {
      flush(record);
    } else if (!record.flushTimer) {
      record.flushTimer = setTimeout(() => flush(record), FLUSH_MS);
      record.flushTimer.unref?.();
    }
  }

  function scrollbackOf(record) {
    return record.chunks.join("");
  }

  async function resolveEnv() {
    let proxy = {};
    if (typeof shellProxy === "function") {
      proxy = await Promise.race([
        Promise.resolve().then(shellProxy).catch(() => ({})),
        new Promise((resolve) => {
          const timer = setTimeout(() => resolve({}), SHELL_PROXY_WAIT_MS);
          timer.unref?.();
        }),
      ]) || {};
    }
    let strip = [];
    try { strip = typeof stripEnv === "function" ? stripEnv() || [] : []; } catch { strip = []; }
    return buildCloudEnv(baseEnv ?? process.env, { shellProxy: proxy, version, strip });
  }

  function stopProc(record, signal = "SIGTERM") {
    const proc = record.proc;
    record.proc = null;
    if (!proc) return null;
    if (proc.exited) return proc;
    try { proc.kill(signal); } catch {}
    const pid = proc.pid;
    if (Number.isInteger(pid) && pid > 0 && proc.allowSigkill !== false) {
      const target = proc.group ? -pid : pid;
      if (!proc.killTimer) {
        proc.killTimer = setTimeout(() => {
          proc.killTimer = null;
          if (proc.exited) return;
          try { process.kill(target, 0); process.kill(target, "SIGKILL"); } catch {}
        }, KILL_GRACE_MS);
        proc.killTimer.unref?.();
      }
    }
    return proc;
  }

  function startProcess(record, binary, env, { generation: explicitGeneration = null } = {}) {
    const generation = explicitGeneration !== null ? explicitGeneration : ++record.generation;
    const size = record.size;
    const cwd = fs.existsSync(os.homedir()) ? os.homedir() : os.tmpdir();
    let pty = forceScript ? { error: "forced" } : loadPty();

    const exited = (code, signal) => {
      if (disposed || !records.has(record.id) || record.generation !== generation || record.status === "exited") return;
      flush(record);
      readBridgeStatusFile(record);
      clearRecordTimers(record);
      cleanupBridge(record);
      record.proc = null;
      record.status = "exited";
      record.exitCode = Number.isInteger(code) ? code : null;
      record.signal = signal ?? null;
      record.lastActivityAt = Date.now();
      savePersistedState();
      publish(record);
      emitSnapshot(record);
    };

    let proc = null;
    if (pty?.module) {
      try {
        proc = pty.module.spawn(binary, record.args, {
          name: "xterm-256color",
          cols: size.cols,
          rows: size.rows,
          cwd,
          env,
          encoding: "utf8",
        });
      } catch (error) {
        pty = { error: String(error?.message || error) };
      }
    }

    if (proc) {
      record.backend = "pty";
      record.error = null;
      record.errorDetail = null;
      const procHandle = {
        pid: proc.pid,
        exited: false,
        killTimer: null,
        write: (data) => proc.write(data),
        resize: (c, r) => { try { proc.resize(c, r); } catch {} },
        kill: (signal) => proc.kill(signal),
        allowSigkill: pty.module?.allowSigkill !== false,
      };
      const markProcExited = () => {
        procHandle.exited = true;
        if (procHandle.killTimer) {
          clearTimeout(procHandle.killTimer);
          procHandle.killTimer = null;
        }
      };
      record.proc = procHandle;
      proc.onData((data) => {
        if (record.generation !== generation) return;
        append(record, data);
      });
      proc.onExit(({ exitCode, signal }) => {
        markProcExited();
        exited(exitCode, signal);
      });
      return;
    }

    // Fallback to /usr/bin/script on macOS/Linux when node-pty is unavailable.
    if (process.platform === "win32") {
      record.backend = "none";
      // F094: Keep `record.error` as the exact translatable message; keep technical cause in scrollback/errorDetail.
      record.error = "Interactive cloud terminal requires node-pty on Windows.";
      record.errorDetail = pty?.error && pty.error !== "forced" ? String(pty.error) : null;
      append(record, `\r\n${record.error}${record.errorDetail ? ` (${record.errorDetail})` : ""}\r\n`);
      exited(1, null);
      return;
    }
    record.backend = "script";
    // R53: Keep raw node-pty fallback diagnostics in `errorDetail`, never in user-facing `record.error`.
    record.error = null;
    record.errorDetail = pty?.error && pty.error !== "forced" ? String(pty.error) : null;
    const isLinux = process.platform === "linux";
    const darwinWrapper = `cat | { /usr/bin/script -q /dev/null /bin/sh -c 'stty rows "$1" cols "$2" 2>/dev/null; shift 2; exec "$0" "$@"' "$0" "$@" 3>&-; echo "$?" >&3; }`;
    // Pure POSIX single-quote loop preserves embedded newlines inside a single quoted string (unlike line-oriented sed).
    const linuxWrapper = `rows="$1"; cols="$2"; shift 2; q=""; apos="'"; for a in "$@"; do sq=""; rest="$a"; while :; do case "$rest" in *"$apos"*) sq="$sq\${rest%%"$apos"*}'\\\\''"; rest="\${rest#*"$apos"}" ;; *) sq="$sq$rest"; break ;; esac; done; q="$q '$sq'"; done; cat | { script -q -e -c "stty rows $rows cols $cols 2>/dev/null; exec$q" /dev/null 3>&-; echo "$?" >&3; }`;
    const spawnArgs = isLinux
      ? ["-c", linuxWrapper, "_", String(size.rows), String(size.cols), binary, ...record.args]
      : ["-c", darwinWrapper, binary, String(size.rows), String(size.cols), ...record.args];
    const child = spawnImpl("/bin/sh", spawnArgs, {
      cwd,
      env: { ...env, COLUMNS: String(size.cols), LINES: String(size.rows) },
      stdio: ["pipe", "pipe", "pipe", "pipe"],
      detached: true,
    });
    const signalGroup = (signal) => {
      try { process.kill(-child.pid, signal); }
      catch { try { child.kill(signal); } catch {} }
    };
    const procHandle = {
      pid: child.pid,
      group: true,
      exited: false,
      killTimer: null,
      write: (data) => { try { child.stdin?.write(data); } catch {} },
      resize: () => {},
      kill: signalGroup,
    };
    const markProcExited = () => {
      procHandle.exited = true;
      if (procHandle.killTimer) {
        clearTimeout(procHandle.killTimer);
        procHandle.killTimer = null;
      }
    };
    record.proc = procHandle;
    let status = null;
    child.stdout?.setEncoding?.("utf8");
    child.stderr?.setEncoding?.("utf8");
    child.stdout?.on("data", (data) => { if (record.generation === generation) append(record, data); });
    child.stderr?.on("data", (data) => { if (record.generation === generation) append(record, data); });
    child.stdio?.[3]?.on("data", (data) => {
      const code = Number.parseInt(String(data).trim(), 10);
      status = Number.isInteger(code) ? code : null;
      if (record.scriptExitTimer) clearTimeout(record.scriptExitTimer);
      record.scriptExitTimer = setTimeout(() => {
        record.scriptExitTimer = null;
        if (disposed || record.generation !== generation) return;
        exited(status, null);
        signalGroup("SIGHUP");
      }, 30);
      record.scriptExitTimer.unref?.();
    });
    child.stdio?.[3]?.on("error", () => {});
    child.stdin?.on("error", () => {});
    child.on("error", (error) => {
      markProcExited();
      append(record, `\r\n${error.message}\r\n`);
      exited(null, null);
    });
    child.on("exit", (code, signal) => {
      markProcExited();
      exited(status ?? code, status === null ? signal : null);
    });
  }

  async function status(rawParams = {}) {
    if (disposed) {
      return {
        available: false,
        binaryPath: null,
        version: null,
        signedIn: false,
        account: null,
        isPersonalGoogle: false,
        error: "The app is quitting.",
      };
    }
    const { force = false } = asParams(rawParams);
    // Focus refreshes must follow an in-progress sign-in check. A slower
    // process from a previous account must never repopulate the status cache.
    if (!force && statusInFlight) return statusInFlight;
    const cacheTtl = cachedStatus?.error ? STATUS_ERROR_CACHE_MS : STATUS_CACHE_MS;
    if (!force && cachedStatus && Date.now() - cachedStatusAt < cacheTtl) {
      return { ...cachedStatus };
    }
    const request = probeStatus().then(next => {
      if (request !== statusInFlight) return statusInFlight || { ...cachedStatus };
      if (!next.signedIn || !cachedStatus?.signedIn || cachedStatus.account !== next.account) invalidateUsageCache();
      cachedStatus = next;
      cachedStatusAt = Date.now();
      return { ...next };
    }).finally(() => {
      if (request === statusInFlight) statusInFlight = null;
    });
    statusInFlight = request;
    return request;
  }

  async function probeStatus() {
    const binaryPath = findBinary({ env: baseEnv ?? process.env });
    if (!binaryPath) {
      return {
        available: false,
        binaryPath: null,
        version: null,
        signedIn: false,
        account: null,
        isPersonalGoogle: false,
        error: "Antigravity CLI (agy) is not installed.",
        ...(lastObservedPlanTier ? { planTier: lastObservedPlanTier } : {}),
      };
    }
    const env = await resolveEnv();
    const model = await getModel();
    if (disposed) {
      return {
        available: false,
        binaryPath: null,
        version: null,
        signedIn: false,
        account: null,
        isPersonalGoogle: false,
        error: "The app is quitting.",
      };
    }
    const [verRes, loginRes] = await Promise.all([
      runExec(execFileImpl, binaryPath, ["--version"], { env, timeout: 5000 }),
      runExec(execFileImpl, binaryPath, ["login", "--status"], { env, timeout: 6000 }),
    ]);
    const cliVersion = verRes.stdout.trim().split(/\r?\n/).find(Boolean) || null;
    const combinedLogin = `${loginRes.stdout}\n${loginRes.stderr}`;
    const parsedLogin = model.parseAgyLoginStatus(combinedLogin);
    const isTimedOut = Boolean(loginRes.error?.killed || loginRes.error?.signal === "SIGTERM" || loginRes.code === "ETIMEDOUT");
    const isCleanSignedOut = /\bnot\s+signed\s+in\b/i.test(combinedLogin);
    const isExecFailure = !loginRes.ok && !isCleanSignedOut && !parsedLogin.signedIn && (isTimedOut || loginRes.code !== 1 || !combinedLogin.trim());

    // R53: Keep `error` as canonical translatable copy; place raw CLI stderr/exception text in `errorDetail`.
    let statusError = null;
    let statusErrorDetail = null;
    if (isTimedOut) {
      statusError = "Timed out checking Antigravity sign-in status.";
      statusErrorDetail = sanitizeLabel(loginRes.stderr || loginRes.error?.message || "", 200) || null;
    } else if (isExecFailure) {
      statusError = "Couldn’t check Antigravity sign-in status.";
      statusErrorDetail = sanitizeLabel(loginRes.stderr || loginRes.error?.message || "", 200) || null;
    }

    const signedIn = !statusError && loginRes.ok && parsedLogin.signedIn;
    const account = statusError ? null : parsedLogin.account;
    return {
      available: true,
      binaryPath,
      version: cliVersion,
      signedIn,
      account,
      isPersonalGoogle: statusError ? false : parsedLogin.isPersonalGoogle,
      error: statusError,
      ...(statusErrorDetail ? { errorDetail: statusErrorDetail } : {}),
      ...(lastObservedPlanTier ? { planTier: lastObservedPlanTier } : {}),
    };
  }

  function stopLoginProc({ suppressBroadcast = false } = {}) {
    if (loginTimer) {
      clearTimeout(loginTimer);
      loginTimer = null;
    }
    const state = loginState;
    if (!state || state.exited) {
      loginProc = null;
      loginState = null;
      return null;
    }
    if (suppressBroadcast) state.suppressBroadcast = true;
    try { state.child.kill("SIGTERM"); } catch {}
    if (!state.killTimer) {
      state.killTimer = setTimeout(() => {
        state.killTimer = null;
        if (state.exited) return;
        try { state.child.kill("SIGKILL"); } catch {}
        if (Number.isInteger(state.pid) && state.pid > 0) {
          try { process.kill(state.pid, "SIGKILL"); } catch {}
        }
        state.finalize();
      }, KILL_GRACE_MS);
      state.killTimer.unref?.();
    }
    return state;
  }

  // F006 / Contract 9 / R51: Non-blocking `agy login` launcher with personal OAuth env, SIGKILL escalation
  // on timeout/closeAll/dispose, and status broadcast only after the child exits cleanly.
  async function login() {
    if (disposed) return { started: false, error: "The app is quitting." };
    if (loginProc || (loginState && !loginState.exited)) return { started: true, alreadyRunning: true };
    const binaryPath = findBinary({ env: baseEnv ?? process.env });
    if (!binaryPath) return { started: false, error: "Antigravity CLI (agy) is not installed." };
    const env = await resolveEnv();
    if (disposed) return { started: false, error: "The app is quitting." };
    if (loginProc || (loginState && !loginState.exited)) return { started: true, alreadyRunning: true };
    try {
      const child = spawnImpl(binaryPath, ["login"], {
        env,
        stdio: ["ignore", "pipe", "pipe"],
      });
      let finished = false;
      const state = {
        child,
        pid: child.pid,
        exited: false,
        killTimer: null,
        suppressBroadcast: false,
        finalize() {
          if (finished) return;
          finished = true;
          state.exited = true;
          if (loginTimer) {
            clearTimeout(loginTimer);
            loginTimer = null;
          }
          if (state.killTimer) {
            clearTimeout(state.killTimer);
            state.killTimer = null;
          }
          if (loginProc === child) loginProc = null;
          if (loginState === state) loginState = null;
          cachedStatus = null;
          cachedStatusAt = 0;
          invalidateUsageCache();
          if (disposed || state.suppressBroadcast) return;
          void status({ force: true })
            .then((freshStatus) => {
              if (!disposed && !state.suppressBroadcast) broadcast({ kind: "status", status: freshStatus });
            })
            .catch(() => {});
        },
      };
      loginProc = child;
      loginState = state;
      loginTimer = setTimeout(() => {
        loginTimer = null;
        stopLoginProc({ suppressBroadcast: false });
      }, LOGIN_TIMEOUT_MS);
      loginTimer.unref?.();
      child.stdout?.resume?.();
      child.stderr?.resume?.();
      child.once?.("exit", () => state.finalize());
      child.once?.("error", () => state.finalize());
      return { started: true };
    } catch (error) {
      loginProc = null;
      loginState = null;
      return { started: false, error: String(error?.message || error) };
    }
  }

  // F113 / F118 / R51 / R53: Cached + deduplicated `agy usage --json` reader returning canonical OpenClaude rateLimits snapshot.
  async function usage(rawParams = {}) {
    if (disposed) {
      return { ok: false, limits: null, fetchedAt: null, error: "The app is quitting." };
    }
    const { force = false } = asParams(rawParams);
    const now = Date.now();
    if (!force && cachedUsage && now - cachedUsageAt < USAGE_CACHE_MS) {
      return { ...cachedUsage };
    }
    if (!force && usageInFlight) {
      return usageInFlight;
    }
    const run = (async () => {
      if (disposed) {
        return { ok: false, limits: null, fetchedAt: null, error: "The app is quitting." };
      }
      const binaryPath = findBinary({ env: baseEnv ?? process.env });
      if (!binaryPath) {
        return { ok: false, limits: null, fetchedAt: null, error: "Antigravity CLI (agy) is not installed." };
      }
      const [env, model] = await Promise.all([resolveEnv(), getModel()]);
      if (disposed) {
        return { ok: false, limits: null, fetchedAt: null, error: "The app is quitting." };
      }
      const res = await runExec(execFileImpl, binaryPath, ["usage", "--json"], { env, timeout: 10_000 });
      // An invalidated call may still resolve in a renderer awaiting its result.
      if (usageInFlight !== run) return { ok: false, stale: true, limits: null, fetchedAt: null };
      const limits = res.ok ? model.parseAgyUsageJson(res.stdout) : null;
      if (limits) {
        const result = { ok: true, limits, fetchedAt: limits.fetchedAt || Date.now(), error: null };
        if (usageInFlight === run) {
          cachedUsage = result;
          cachedUsageAt = Date.now();
        }
        return { ...result };
      }
      const errDetail = sanitizeLabel(res.stderr || res.error?.message || "", 200) || null;
      return {
        ok: false,
        limits: null,
        fetchedAt: null,
        error: "Couldn’t read Antigravity usage.",
        ...(errDetail ? { errorDetail: errDetail } : {}),
      };
    })();
    usageInFlight = run;
    try {
      return await run;
    } finally {
      if (usageInFlight === run) usageInFlight = null;
    }
  }

  function evictOldestExited() {
    const oldestExited = [...records.values()]
      .filter((entry) => entry.status === "exited")
      .sort((a, b) => a.lastActivityAt - b.lastActivityAt || a.createdAt - b.createdAt)[0];
    if (!oldestExited) return false;
    oldestExited.generation += 1;
    oldestExited.restartSeq = (oldestExited.restartSeq || 0) + 1;
    oldestExited.status = "exited";
    clearRecordTimers(oldestExited);
    cleanupBridge(oldestExited);
    stopProc(oldestExited, "SIGTERM");
    records.delete(oldestExited.id);
    savePersistedState();
    emitLifecycle({ kind: "session-closed", id: oldestExited.id, cloudKey: `cloud:${oldestExited.id}`, turnId: null, persisted: false });
    broadcast({ kind: "removed", id: oldestExited.id });
    notifyStateChange();
    return true;
  }

  async function startSession(rawParams = {}) {
    const params = asParams(rawParams);
    if (disposed) throw new Error("The app is quitting.");
    const binary = findBinary({ env: baseEnv ?? process.env });
    if (!binary) throw new Error("Antigravity CLI (agy) is not installed.");
    // R13 / R52: Evict oldest exited sessions in a loop so >MAX_SESSIONS persisted exited sessions never lock out creation.
    while (records.size + pendingStarts >= MAX_SESSIONS && evictOldestExited()) {
      // keep evicting exited records until under MAX_SESSIONS
    }
    if (records.size + pendingStarts >= MAX_SESSIONS) {
      throw new Error("Too many cloud sessions are open. Close one before starting another.");
    }
    const startEpoch = closeEpoch;
    pendingStarts += 1;
    try {
      const [model, parser] = await Promise.all([getModel(), getParser()]);
      if (disposed) throw new Error("The app is quitting.");
      if (closeEpoch !== startEpoch) throw new Error("Cloud session start cancelled.");

      const rawEnvId = typeof params.environmentId === "string" ? params.environmentId.trim() : "";
      const environmentId = rawEnvId && rawEnvId.length <= MAX_LABEL_LENGTH && !/[\0\r\n]/.test(rawEnvId)
        ? rawEnvId
        : model.ANTIGRAVITY_CLOUD_DEFAULT_ID;
      const rawEnvName = typeof params.environmentName === "string" ? params.environmentName.trim() : "";
      const environmentName = rawEnvName && !/[\0\r\n]/.test(rawEnvName)
        ? rawEnvName.slice(0, MAX_LABEL_LENGTH)
        : model.ANTIGRAVITY_CLOUD_DEFAULT_LABEL;
      const rawProject = typeof params.project === "string" ? params.project.trim() : "";
      const project = rawProject && !rawProject.startsWith("-") && rawProject.length <= MAX_PROJECT_LENGTH && !/[\0\r\n]/.test(rawProject)
        ? rawProject
        : "";
      const repos = model.normalizeCloudRepos(params.repos);
      const launchOpts = {
        project,
        newProject: params.newProject === true,
        continueLatest: params.continueLatest === true,
        conversationId: validateConversationId(params.conversationId),
        prompt: typeof params.prompt === "string" ? params.prompt : "",
        model: validateModelArg(params.model),
        effort: validateEffortArg(params.effort),
        permission: validatePermissionArg(params.permission),
      };
      const title = model.cloudSessionTitle({
        prompt: launchOpts.prompt,
        environmentName,
        project,
        continueLatest: launchOpts.continueLatest,
      });

      const env = await resolveEnv();
      if (disposed) throw new Error("The app is quitting.");
      if (closeEpoch !== startEpoch) throw new Error("Cloud session start cancelled.");

      let id;
      do id = `agy-cloud-${crypto.randomBytes(8).toString("hex")}`; while (records.has(id));

      const initialSize = clampSize(params.cols ?? 120, params.rows ?? 50);
      const initialPrompt = launchOpts.prompt.trim();
      const now = Date.now();
      const idState = parser.createCloudIdState(id);
      const optimisticPrompts = [];
      const optimisticTurnIds = new Set();
      if (initialPrompt) {
        const allocated = idState.allocateOptimisticTurn(initialPrompt);
        optimisticTurnIds.add(allocated.turnId);
        optimisticPrompts.push({ id: allocated.itemId, turnId: allocated.turnId, text: initialPrompt });
      }
      const record = {
        id,
        environmentId,
        environmentName,
        project,
        repos,
        title,
        customTitle: false,
        conversationId: launchOpts.conversationId || null,
        conversationTitle: null,
        persistedModel: null,
        planTier: null,
        account: null,
        resumable: false,
        launchOpts: { ...launchOpts, prompt: "" },
        args: [],
        status: "running",
        exitCode: null,
        signal: null,
        backend: null,
        error: null,
        errorDetail: null,
        createdAt: now,
        startedAt: now,
        lastActivityAt: now,
        size: initialSize,
        chunks: [],
        kept: 0,
        pending: "",
        outputSeq: 0,
        flushTimer: null,
        snapshotTimer: null,
        inputTimer: null,
        inputQueue: [],
        inputBusy: false,
        respondTimer: null,
        respondHoldTimer: null,
        respondTextTimer: null,
        respondInFlight: false,
        respondPromptKey: "",
        respondActionKey: "",
        respondQueue: [],
        respondMultiSelectActive: false,
        respondMultiSelectSubmitted: false,
        multiSelectCursor: -1,
        multiSelectPromptBaseKey: "",
        scriptExitTimer: null,
        dirtyInputHint: false,
        clearedNoticeText: "",
        dismissedNotice: "",
        pendingClear: false,
        pendingAutoResumeTurn: false,
        lastHandledResetKey: null,
        generation: 0,
        restartSeq: 0,
        permissionSwitchSeq: 0,
        runtimePermission: null,
        sawTelemetryCycleMode: false,
        proc: null,
        parser,
        vt: parser.createVtScreen({ cols: initialSize.cols, rows: initialSize.rows }),
        idState,
        telemetry: null,
        optimisticPrompts,
        optimisticSeq: initialPrompt ? 1 : 0,
        optimisticTurnIds,
        turnTimes: {},
        reasoningTimes: new Map(),
        seenTurnIds: new Set(),
        hasSettledIdle: false,
        resumedHistoryPending: Boolean(launchOpts.conversationId || launchOpts.continueLatest),
        lastConversationId: launchOpts.conversationId || null,
        pendingSubmitAt: initialPrompt ? now : 0,
        sawActiveWorkForSubmit: false,
        snapshot: null,
        bridge: null,
        statusWatcher: null,
        statusPollTimer: null,
        lastStatusRaw: "",
        lifecycleState: { working: false, activeTurnId: null, promptKey: "", lastProgressAt: 0 },
      };
      const bridge = setupBridge(record);
      record.args = model.buildAntigravityRemoteArgs({
        ...launchOpts,
        settingsPath: bridge?.settingsFile || "",
      });
      record.snapshot = buildSnapshot(record);
      records.set(id, record);
      try {
        startProcess(record, binary, env);
      } catch (error) {
        clearRecordTimers(record);
        cleanupBridge(record);
        records.delete(id);
        throw error;
      }
      savePersistedState();
      publish(record);
      emitSnapshot(record);
      return { session: sessionInfo(record), scrollback: scrollbackOf(record), snapshot: record.snapshot };
    } finally {
      pendingStarts = Math.max(0, pendingStarts - 1);
    }
  }

  function listSessions() {
    // Keep stable creation order so tabs and Home pills never jump on background activity.
    const sessions = [...records.values()]
      .sort((a, b) => (a.createdAt - b.createdAt) || a.id.localeCompare(b.id))
      .map(sessionInfo);
    return { sessions };
  }

  function requireRecord(id) {
    if (!isCloudSessionId(id)) throw new Error("Unknown cloud session.");
    const record = records.get(id);
    if (!record) throw new Error("Unknown cloud session.");
    return record;
  }

  function noteResize(record) {
    // The first SIGWINCH pass erases the form. The second paints it at
    // about 170ms. Defer renderer broadcasts only, not raw terminal data.
    const now = Date.now();
    record.resizeUntil = now + RESIZE_WINDOW_MS;
    record.resizeQuestion = record.snapshot?.pendingPrompt?.kind === "question" ? record.snapshot : null;
    if (record.resizeQuestion && !(record.deferQuestionUntil > now)) record.deferQuestionUntil = now + QUESTION_REDRAW_MS;
  }

  function attachSession(rawParams = {}) {
    const { id, cols, rows } = asParams(rawParams);
    const record = requireRecord(id);
    if (cols !== undefined || rows !== undefined) {
      const next = clampSize(cols, rows);
      if (next.cols !== record.size.cols || next.rows !== record.size.rows) {
        noteResize(record);
        record.size = next;
        record.proc?.resize?.(next.cols, next.rows);
        record.vt?.resize?.(next.cols, next.rows);
      }
    }
    flush(record);
    readBridgeStatusFile(record);
    record.snapshot = buildSnapshot(record);
    return {
      session: sessionInfo(record),
      scrollback: scrollbackOf(record),
      seq: record.outputSeq || 0,
      generation: record.generation || 0,
      startedAt: record.startedAt ?? record.createdAt,
      snapshot: record.snapshot,
    };
  }

  function getSnapshot(rawParams = {}) {
    const { id } = asParams(rawParams);
    const record = requireRecord(id);
    readBridgeStatusFile(record);
    record.snapshot = buildSnapshot(record);
    return { session: sessionInfo(record), snapshot: record.snapshot };
  }

  function resizeSession(rawParams = {}) {
    const { id, cols, rows } = asParams(rawParams);
    const record = requireRecord(id);
    const next = clampSize(cols, rows);
    if (next.cols !== record.size.cols || next.rows !== record.size.rows) {
      noteResize(record);
      record.size = next;
      record.proc?.resize?.(next.cols, next.rows);
      record.vt?.resize?.(next.cols, next.rows);
      scheduleSnapshot(record);
    }
    return { cols: record.size.cols, rows: record.size.rows };
  }

  function renameSession(rawParams = {}) {
    const { id, title } = asParams(rawParams);
    const record = requireRecord(id);
    const cleanTitle = sanitizeLabel(title, MAX_LABEL_LENGTH);
    if (!cleanTitle) throw new Error("Session title cannot be empty.");
    record.title = cleanTitle;
    record.customTitle = true;
    savePersistedState();
    publish(record);
    return { session: sessionInfo(record) };
  }

  function dismissNotice(rawParams = {}) {
    const { id, notice } = asParams(rawParams);
    const record = requireRecord(id);
    const rawTarget = typeof notice === "string" && notice.trim()
      ? notice.trim()
      : (record.snapshot?.inputNotice || "");
    const target = rawTarget ? sanitizeLabel(rawTarget, MAX_NOTICE_LENGTH) : "";
    if (target) record.dismissedNotice = target;
    emitSnapshot(record);
    return { ok: true };
  }

  const INPUT_CLEAR_ESC_DELAY_MS = 90;
  const INPUT_CLEAR_KILL_DELAY_MS = 45;

  function cancelQueuedInput(record) {
    if (record.inputTimer) {
      clearTimeout(record.inputTimer);
      record.inputTimer = null;
    }
    // The paste has already reached the CLI when Enter is at the head of
    // the queue. A modal may hide that buffer. Clear it on the next safe
    // submission, never by sending control keys into the modal itself.
    if (record.inputQueue[0]?.commitsPaste) record.dirtyInputHint = true;
    for (const entry of record.inputQueue) entry.resolve?.(false);
    record.inputQueue = [];
    record.inputBusy = false;
  }

  function pumpInputQueue(record) {
    if (record.inputBusy) return;
    while (record.inputQueue.length) {
      const entry = record.inputQueue[0];
      if (disposed || !records.has(record.id) || record.generation !== entry.gen || record.status !== "running" || !record.proc) {
        cancelQueuedInput(record);
        return;
      }
      // The PTY can display a new approval after the paste but before the
      // delayed Enter. Inspect the VT, not the last debounced IPC snapshot.
      try {
        const screen = buildSnapshot(record);
        if (screen.pendingPrompt || screen.livePicker || record.telemetry?.tool_confirmation_pending) {
          cancelQueuedInput(record);
          scheduleSnapshot(record);
          return;
        }
        record.proc.write(entry.payload);
      } catch {
        cancelQueuedInput(record);
        return;
      }
      if (record.inputQueue[0] !== entry) return; // synchronous exit
      record.inputQueue.shift();
      entry.resolve?.(true);
      if (entry.delayMs) {
        record.inputBusy = true;
        record.inputTimer = setTimeout(() => {
          record.inputTimer = null;
          record.inputBusy = false;
          pumpInputQueue(record);
        }, entry.delayMs);
        return;
      }
    }
  }

  function hasDirtyBottomInput(record) {
    if (!record?.vt || !record?.parser?.rowPlainText) return false;
    const rows = record.vt.getRows();
    if (!rows.length) return false;
    const start = Math.max(0, rows.length - 16);
    for (let i = rows.length - 1; i >= start; i--) {
      const text = record.parser.rowPlainText(rows[i]);
      const trimmed = text.trim();
      if (!trimmed) continue;
      if (/^>\s+\S/.test(trimmed)) {
        // Check if this is inside the bottom composer chrome (adjacent to a horizontal rule).
        const hasRuleAbove = i > 0 && /^─{20,}$/.test(record.parser.rowPlainText(rows[i - 1]).trim());
        let hasRuleBelow = false;
        for (let k = i + 1; k < Math.min(rows.length, i + 5); k++) {
          if (/^─{20,}$/.test(record.parser.rowPlainText(rows[k]).trim())) { hasRuleBelow = true; break; }
        }
        if (hasRuleAbove || hasRuleBelow) return true;
      }
      if (/^>\s*$/.test(trimmed)) return false;
    }
    return false;
  }

  async function sendPrompt(rawParams = {}) {
    const { id, text } = asParams(rawParams);
    const record = requireRecord(id);
    if (record.status !== "running" || !record.proc) {
      throw new Error("Cloud session is not running.");
    }
    const clean = typeof text === "string" ? sanitizePastePrompt(text) : "";
    if (!clean) return { ok: false, interactive: false, snapshot: record.snapshot };
    const gen = record.generation;
    const model = await getModel();
    // Re-verify lifecycle after await so a racing close/restart/exit never throws a TypeError on null proc.
    if (disposed || !records.has(record.id) || record.generation !== gen || record.status !== "running" || !record.proc) {
      throw new Error("Cloud session is not running.");
    }
    const interactive = model.isInteractiveCloudSlashCommand(clean);
    const activeNotice = record.snapshot?.inputNotice || "";
    const noticeNeedsClear = Boolean(activeNotice && activeNotice !== record.clearedNoticeText);
    const needsInputClear = Boolean(record.dirtyInputHint || noticeNeedsClear || hasDirtyBottomInput(record));
    // Stage clearing dirty TUI input as separate timed writes: writing `\x1b\x15` in one chunk makes BubbleTea parse
    // it as unbound `Alt+Ctrl+U` instead of standalone Escape + line-kill, leaving `/compact` stuck in the input box.
    if (needsInputClear) {
      if (!record.snapshot?.responding) {
        record.inputQueue.push({ payload: "\x1b", delayMs: INPUT_CLEAR_ESC_DELAY_MS, gen });
      }
      record.inputQueue.push({ payload: "\x05\x15\x01\x0b", delayMs: INPUT_CLEAR_KILL_DELAY_MS, gen });
    }
    // Acknowledge only after the last write. A cancelled or failed send
    // leaves the original renderer draft intact and creates no optimistic turn.
    const written = await new Promise(resolve => {
      if (!interactive) {
        record.inputQueue.push({ payload: `\x1b[200~${clean}\x1b[201~`, delayMs: PASTE_ENTER_DELAY_MS, gen });
      }
      record.inputQueue.push({ payload: interactive ? `${clean}\r` : "\r", commitsPaste: !interactive, gen, resolve });
      pumpInputQueue(record);
    });
    if (!written || record.generation !== gen || record.status !== "running") {
      return { ok: false, interactive, snapshot: record.snapshot };
    }
    if (noticeNeedsClear) record.clearedNoticeText = activeNotice;
    record.dirtyInputHint = !interactive && clean.startsWith("/");
    if (/^\/clear(?:\s|$)/i.test(clean)) record.pendingClear = true;
    record.lastActivityAt = Date.now();
    if (interactive) {
      scheduleSnapshot(record);
      return { ok: true, interactive: true, snapshot: record.snapshot };
    }
    if (!clean.startsWith("/")) {
      record.optimisticSeq += 1;
      if (record.idState) {
        const allocated = record.idState.allocateOptimisticTurn(clean);
        record.optimisticTurnIds.add(allocated.turnId);
        record.optimisticPrompts.push({ id: allocated.itemId, turnId: allocated.turnId, text: clean });
      } else {
        record.optimisticPrompts.push({ id: `${record.id}:opt:${record.optimisticSeq}`, text: clean });
      }
      record.pendingSubmitAt = Date.now();
      record.sawActiveWorkForSubmit = false;
      record.pendingAutoResumeTurn = false;
      emitSnapshot(record);
    }
    return { ok: true, interactive: false, snapshot: record.snapshot };
  }

  function dismissPicker(rawParams = {}) {
    const { id } = asParams(rawParams);
    const record = requireRecord(id);
    if (record.status !== "running" || !record.proc) return { ok: false };
    // Never send a stale Escape to a new approval or an executing turn.
    const fresh = buildSnapshot(record);
    if (!fresh.livePicker || fresh.artifactReview || fresh.pendingPrompt || record.telemetry?.tool_confirmation_pending) return { ok: false };
    return interruptSession({ id });
  }

  // Both the chat stop action and a raw terminal Escape invalidate any
  // keystrokes still scheduled against the screen that is being dismissed.
  function cancelPendingKeys(record) {
    cancelQueuedInput(record);
    clearRespondSequenceTimers(record);
    releaseRespondHold(record);
  }

  function interruptSession(rawParams = {}) {
    const { id } = asParams(rawParams);
    const record = requireRecord(id);
    if (record.status !== "running" || !record.proc) return { ok: false };
    record.lastActivityAt = Date.now();
    record.pendingSubmitAt = 0;
    record.sawActiveWorkForSubmit = false;
    cancelPendingKeys(record);
    try {
      record.proc.write("\x1b");
      scheduleSnapshot(record);
      return { ok: true };
    } catch {
      return { ok: false };
    }
  }

  // A redraw can precede the next renderer snapshot. Recheck the live VT
  // before each delayed key, including unnumbered command confirmations.
  function responseTargetChanged(record, { allowTextField = false } = {}) {
    const { pendingPrompt, livePicker } = record.parser.extractCloudTranscript(record.vt, { telemetry: record.telemetry });
    if (allowTextField && !pendingPrompt && !livePicker && !record.telemetry?.tool_confirmation_pending) return false;
    if (pendingPrompt && record.respondToken === record.promptToken &&
        promptBaseFingerprint(pendingPrompt) === record.promptIdentity) return false;
    clearRespondSequenceTimers(record);
    releaseRespondHold(record);
    scheduleSnapshot(record);
    return true;
  }

  // Never continue a navigation/answer sequence after a failed write.
  // In particular, a failed paste must not be followed by a bare Enter.
  function writeDelayedResponse(record, data) {
    try {
      record.proc.write(data);
      return true;
    } catch {
      clearRespondSequenceTimers(record);
      releaseRespondHold(record);
      scheduleSnapshot(record);
      return false;
    }
  }

  function executeMultiSelectStep(record, step, gen) {
    if (disposed || !records.has(record.id) || record.generation !== gen || record.status !== "running" || !record.proc) {
      clearRespondSequenceTimers(record);
      releaseRespondHold(record);
      return false;
    }
    clearRespondSequenceTimers(record);
    const currentIdx = record.multiSelectCursor >= 0 ? record.multiSelectCursor : (step.initialCursor >= 0 ? step.initialCursor : 0);

    const scheduleNextQueuedOrSnapshot = () => {
      if (disposed || !records.has(record.id) || record.generation !== gen || record.status !== "running" || !record.proc) {
        releaseRespondHold(record);
        return;
      }
      if (record.respondQueue.length > 0) {
        const nextStep = record.respondQueue.shift();
        record.respondTimer = setTimeout(() => {
          record.respondTimer = null;
          if (!responseTargetChanged(record)) executeMultiSelectStep(record, nextStep, gen);
        }, PROMPT_NAV_ENTER_DELAY_MS);
        record.respondTimer.unref?.();
      } else {
        scheduleSnapshot(record);
      }
    };

    if (step.kind === "submit") {
      record.respondMultiSelectActive = true;
      record.respondMultiSelectSubmitted = true;
      record.respondActionKey = "multi-submit";
      armRespondHold(record, step.promptKey, PROMPT_RESPOND_HOLD_MS);
      const submitIdx = Number.isInteger(step.submitIdx) ? step.submitIdx : -1;
      try {
        if (submitIdx >= 0 && submitIdx !== currentIdx) {
          const delta = submitIdx - currentIdx;
          record.multiSelectCursor = submitIdx;
          if (delta > 0) record.proc.write("\x1b[B".repeat(delta));
          else if (delta < 0) record.proc.write("\x1b[A".repeat(-delta));
          record.respondTimer = setTimeout(() => {
            record.respondTimer = null;
            if (disposed || !records.has(record.id) || record.generation !== gen || record.status !== "running" || !record.proc) {
              releaseRespondHold(record);
              return;
            }
            if (responseTargetChanged(record)) return;
            if (!writeDelayedResponse(record, "\r")) return;
            scheduleSnapshot(record);
          }, PROMPT_NAV_ENTER_DELAY_MS);
          record.respondTimer.unref?.();
        } else {
          record.proc.write("\r");
          scheduleSnapshot(record);
        }
        return true;
      } catch {
        clearRespondSequenceTimers(record);
        releaseRespondHold(record);
        return false;
      }
    }

    const delta = step.targetIdx - currentIdx;
    record.respondMultiSelectActive = true;
    record.multiSelectCursor = step.targetIdx;
    record.respondActionKey = `toggle:${step.targetIdx}`;
    armRespondHold(record, step.promptKey, PROMPT_TOGGLE_HOLD_MS);
    try {
      if (delta > 0) record.proc.write("\x1b[B".repeat(delta));
      else if (delta < 0) record.proc.write("\x1b[A".repeat(-delta));
      record.respondTimer = setTimeout(() => {
        record.respondTimer = null;
        if (disposed || !records.has(record.id) || record.generation !== gen || record.status !== "running" || !record.proc) {
          releaseRespondHold(record);
          return;
        }
        if (responseTargetChanged(record)) return;
        if (!writeDelayedResponse(record, " ")) return;
        scheduleNextQueuedOrSnapshot();
      }, PROMPT_NAV_ENTER_DELAY_MS);
      record.respondTimer.unref?.();
      return true;
    } catch {
      clearRespondSequenceTimers(record);
      releaseRespondHold(record);
      return false;
    }
  }

  function respondPrompt(rawParams = {}) {
    const {
      id,
      optionIndex = 0,
      cancel = false,
      toggleIndex,
      submitMultiSelect = false,
      text,
      authCode,
    } = asParams(rawParams);
    const record = requireRecord(id);
    if (record.status !== "running" || !record.proc) return { ok: false };
    record.lastActivityAt = Date.now();

    // F066: Always validate against fresh synchronous VT + bridge state before writing any bytes to PTY.
    readBridgeStatusFile(record);
    const fresh = buildSnapshot(record);
    record.snapshot = fresh;
    const prompt = fresh.pendingPrompt;
    if (!prompt || (Object.hasOwn(rawParams, "expectedPrompt") && rawParams.expectedPrompt !== fresh.promptToken)) {
      scheduleSnapshot(record);
      return { ok: false, stale: true };
    }

    const promptKey = promptFingerprint(prompt);
    const promptBaseKey = promptBaseFingerprint(prompt);
    const gen = record.generation;

    if (cancel === true) {
      if (prompt.escAllowed === false) return { ok: false, escDisallowed: true };
      clearRespondSequenceTimers(record);
      resetRespondQueueState(record);
      record.respondActionKey = "cancel";
      armRespondHold(record, promptKey, PROMPT_RESPOND_HOLD_MS);
      try {
        record.proc.write(prompt.expectsYesNo ? "n\r" : "\x1b");
      } catch {
        releaseRespondHold(record);
        return { ok: false };
      }
      scheduleSnapshot(record);
      return { ok: true };
    }

    if (Number.isInteger(toggleIndex) && (toggleIndex < 0 || toggleIndex >= prompt.options?.length)) {
      return { ok: false, stale: true };
    }
    const multiSubmitIdx = prompt.multiSelect === true ? findMultiSelectSubmitIndex(prompt) : -1;
    const isMultiSubmitAction = submitMultiSelect === true || (
      prompt.multiSelect === true
      && typeof authCode !== "string"
      && !Number.isInteger(toggleIndex)
      && !(typeof text === "string" && text.length > 0)
      && Number.isInteger(optionIndex)
      && multiSubmitIdx >= 0
      && optionIndex === multiSubmitIdx
    );

    const incomingActionKey = typeof authCode === "string"
      ? "authCode"
      : isMultiSubmitAction
        ? "multi-submit"
        : Number.isInteger(toggleIndex)
          ? `toggle:${toggleIndex}`
          : `opt:${optionIndex}:${typeof text === "string" ? text : ""}`;

    // R18: Queue sequential multi-select `toggleIndex` and `submitMultiSelect` (or explicit Submit row `optionIndex`)
    // actions on the same prompt instead of dropping them behind a 400ms toggle hold; deduplicate only identical
    // repeated actions, and explicitly reject distinct non-queueable actions with `{ ok: false, deduped: false }`.
    if (record.respondInFlight) {
      const sameMultiPrompt =
        prompt.multiSelect === true &&
        record.respondMultiSelectActive &&
        record.multiSelectPromptBaseKey === promptBaseKey;

      if (sameMultiPrompt && !record.respondMultiSelectSubmitted && (isMultiSubmitAction || Number.isInteger(toggleIndex))) {
        const initialCursor = Number.isInteger(prompt.selectedIndex) && prompt.selectedIndex >= 0 ? prompt.selectedIndex : 0;
        if (isMultiSubmitAction) {
          const step = { kind: "submit", submitIdx: multiSubmitIdx, promptKey, initialCursor };
          if (record.respondTimer) {
            record.respondMultiSelectSubmitted = true;
            record.respondActionKey = "multi-submit";
            record.respondQueue.push(step);
            return { ok: true };
          }
          return { ok: executeMultiSelectStep(record, step, gen) };
        }
        if (prompt.optionsPending || !Array.isArray(prompt.options) || prompt.options.length === 0) {
          return { ok: false, pending: true };
        }
        const targetIdx = Math.max(0, Math.min(prompt.options.length - 1, toggleIndex));
        if (prompt.options[targetIdx]?.isSubmitRow || (multiSubmitIdx >= 0 && targetIdx === multiSubmitIdx)) {
          const step = { kind: "submit", submitIdx: targetIdx, promptKey, initialCursor };
          if (record.respondTimer) {
            record.respondMultiSelectSubmitted = true;
            record.respondActionKey = "multi-submit";
            record.respondQueue.push(step);
            return { ok: true };
          }
          return { ok: executeMultiSelectStep(record, step, gen) };
        }
        const step = { kind: "toggle", targetIdx, promptKey, initialCursor };
        if (record.respondTimer) {
          record.respondQueue.push(step);
          return { ok: true };
        }
        return { ok: executeMultiSelectStep(record, step, gen) };
      }

      if (incomingActionKey === record.respondActionKey) {
        return { ok: true, deduped: true };
      }
      return { ok: false, deduped: false, busy: true };
    }

    // F070: OAuth / auth-code paste input (`{ authCode }`).
    if (typeof authCode === "string") {
      if (prompt.kind !== "auth" && !prompt.expectsTextInput) return { ok: false, stale: true };
      const cleanCode = sanitizePastePrompt(authCode).replace(/\n/g, "").trim();
      if (!cleanCode) return { ok: false };
      clearRespondSequenceTimers(record);
      resetRespondQueueState(record);
      record.respondActionKey = incomingActionKey;
      armRespondHold(record, promptKey, PROMPT_RESPOND_HOLD_MS);
      try {
        record.proc.write(`${cleanCode}\r`);
      } catch {
        releaseRespondHold(record);
        return { ok: false };
      }
      scheduleSnapshot(record);
      return { ok: true };
    }

    // F070 / R18 / R20: Multi-select `ask_question` submit (navigates to explicit Submit row when present).
    if (isMultiSubmitAction) {
      if (!prompt.multiSelect) return { ok: false, stale: true };
      clearRespondSequenceTimers(record);
      resetRespondQueueState(record);
      const initialCursor = Number.isInteger(prompt.selectedIndex) && prompt.selectedIndex >= 0 ? prompt.selectedIndex : 0;
      record.multiSelectPromptBaseKey = promptBaseKey;
      record.multiSelectCursor = initialCursor;
      const ok = executeMultiSelectStep(record, { kind: "submit", submitIdx: multiSubmitIdx, promptKey, initialCursor }, gen);
      return { ok };
    }

    // F070 / R18 / R20: Multi-select `ask_question` Space toggle (or Submit if target is an explicit Submit row).
    if (Number.isInteger(toggleIndex)) {
      if (!prompt.multiSelect) return { ok: false, stale: true };
      if (prompt.optionsPending || !Array.isArray(prompt.options) || prompt.options.length === 0) {
        return { ok: false, pending: true };
      }
      const initialCursor = Number.isInteger(prompt.selectedIndex) && prompt.selectedIndex >= 0 ? prompt.selectedIndex : 0;
      const targetIdx = Math.max(0, Math.min(prompt.options.length - 1, toggleIndex));
      clearRespondSequenceTimers(record);
      resetRespondQueueState(record);
      record.multiSelectPromptBaseKey = promptBaseKey;
      record.multiSelectCursor = initialCursor;
      const step = (prompt.options[targetIdx]?.isSubmitRow || (multiSubmitIdx >= 0 && targetIdx === multiSubmitIdx))
        ? { kind: "submit", submitIdx: targetIdx, promptKey, initialCursor }
        : { kind: "toggle", targetIdx, promptKey, initialCursor };
      return { ok: executeMultiSelectStep(record, step, gen) };
    }

    // F070: Standalone `[y/N]:` / `[Y/n]:` prompt.
    if (prompt.expectsYesNo) {
      const yes = Number(optionIndex) === 0;
      clearRespondSequenceTimers(record);
      resetRespondQueueState(record);
      record.respondActionKey = incomingActionKey;
      armRespondHold(record, promptKey, PROMPT_RESPOND_HOLD_MS);
      try {
        record.proc.write(yes ? "y\r" : "n\r");
      } catch {
        releaseRespondHold(record);
        return { ok: false };
      }
      scheduleSnapshot(record);
      return { ok: true };
    }

    // F066: Never send speculative arrow/Enter keystrokes while TUI options have not settled yet.
    if (prompt.optionsPending || !Array.isArray(prompt.options) || prompt.options.length === 0) {
      return { ok: false, pending: true };
    }

    const currentIdx = Number.isInteger(prompt.selectedIndex) && prompt.selectedIndex >= 0 ? prompt.selectedIndex : 0;
    const maxIdx = Math.min(MAX_RESPOND_OPTION_INDEX, prompt.options.length - 1);
    const rawTarget = Number(optionIndex);
    if (!Number.isInteger(rawTarget) || rawTarget < 0 || rawTarget > maxIdx) return { ok: false, stale: true };
    const targetIdx = rawTarget;
    const delta = targetIdx - currentIdx;
    const followUpText = typeof text === "string" ? sanitizePastePrompt(text) : "";
    clearRespondSequenceTimers(record);
    resetRespondQueueState(record);
    record.respondActionKey = incomingActionKey;
    armRespondHold(record, promptKey, PROMPT_RESPOND_HOLD_MS);

    try {
      if (delta > 0) record.proc.write("\x1b[B".repeat(delta));
      else if (delta < 0) record.proc.write("\x1b[A".repeat(-delta));
      record.respondTimer = setTimeout(() => {
        record.respondTimer = null;
        if (disposed || !records.has(record.id) || record.generation !== gen || record.status !== "running" || !record.proc) {
          releaseRespondHold(record);
          return;
        }
        if (responseTargetChanged(record)) return;
        if (!writeDelayedResponse(record, "\r")) return;
        if (followUpText) {
          record.respondTextTimer = setTimeout(() => {
            record.respondTextTimer = null;
            if (disposed || !records.has(record.id) || record.generation !== gen || record.status !== "running" || !record.proc || responseTargetChanged(record, { allowTextField: true })) return;
            if (!writeDelayedResponse(record, `\x1b[200~${followUpText}\x1b[201~`)) return;
            record.respondTextTimer = setTimeout(() => {
              record.respondTextTimer = null;
              if (disposed || !records.has(record.id) || record.generation !== gen || record.status !== "running" || !record.proc || responseTargetChanged(record, { allowTextField: true })) return;
              if (!writeDelayedResponse(record, "\r")) return;
              scheduleSnapshot(record);
            }, PASTE_ENTER_DELAY_MS);
            record.respondTextTimer.unref?.();
          }, PROMPT_TEXT_INPUT_DELAY_MS);
          record.respondTextTimer.unref?.();
        } else {
          scheduleSnapshot(record);
        }
      }, PROMPT_NAV_ENTER_DELAY_MS);
      record.respondTimer.unref?.();
      return { ok: true };
    } catch {
      clearRespondSequenceTimers(record);
      releaseRespondHold(record);
      return { ok: false };
    }
  }

  async function restartSession(rawParams = {}) {
    const params = asParams(rawParams);
    if (disposed) throw new Error("The app is quitting.");
    const record = requireRecord(params.id);
    const binary = findBinary({ env: baseEnv ?? process.env });
    if (!binary) throw new Error("Antigravity CLI (agy) is not installed.");

    // F115: Capture previous conversationId BEFORE clearing telemetry so Restart resumes the same remote conversation
    // unless `fresh: true` or explicit `continueLatest: true` is passed.
    const prevConversationId = validateConversationId(record.telemetry?.conversation_id || record.conversationId || "");

    // Invalidate previous generation & claim a restart token SYNCHRONOUSLY BEFORE any await or SIGTERM
    // so the old process's async onData/onExit can never pollute scrollback or trap status="exited".
    record.resizeUntil = 0;
    record.resizeQuestion = null;
    record.generation += 1;
    const restartToken = ++record.restartSeq;
    record.permissionSwitchSeq = (record.permissionSwitchSeq || 0) + 1;
    record.runtimePermission = null;
    record.sawTelemetryCycleMode = false;
    clearRecordTimers(record);
    stopProc(record, "SIGTERM");
    cleanupBridge(record);

    // R07: Reset lifecycleState on restart so stale turnId/conversationId/promptKey never carry across restarts,
    // and emit `turn-completed` (interrupted) if the previous process had an active turn.
    const wasWorkingBeforeRestart = Boolean(record.lifecycleState?.working);
    const prevTurnId = record.lifecycleState?.activeTurnId || null;
    record.lifecycleState = { working: false, activeTurnId: null, promptKey: "", lastProgressAt: 0 };
    if (wasWorkingBeforeRestart) {
      emitLifecycle({
        kind: "turn-completed",
        id: record.id,
        cloudKey: `cloud:${record.id}`,
        turnId: prevTurnId,
        status: "interrupted",
        title: record.title,
        environmentName: record.environmentName,
      });
      notifyStateChange();
    }

    record.chunks = [];
    record.kept = 0;
    record.pending = "";
    record.status = "running";
    record.exitCode = null;
    record.signal = null;
    record.error = null;
    record.errorDetail = null;
    record.telemetry = null;
    record.conversationTitle = null;
    record.resumable = false;
    record.turnTimes = {};
    record.reasoningTimes?.clear?.();
    record.seenTurnIds?.clear?.();
    record.optimisticTurnIds?.clear?.();
    record.hasSettledIdle = false;
    record.clearedNoticeText = "";
    record.dismissedNotice = "";
    record.pendingClear = false;
    record.pendingAutoResumeTurn = params.isAutoResume === true;
    record.lastHandledResetKey = null;
    const restartNow = Date.now();
    record.startedAt = restartNow;
    record.lastActivityAt = restartNow;
    const restartPrompt = typeof params.prompt === "string" ? params.prompt.trim() : "";
    record.pendingSubmitAt = restartPrompt ? restartNow : 0;
    record.sawActiveWorkForSubmit = false;
    record.dirtyInputHint = false;
    record.outputSeq = 0;
    if (params.cols !== undefined || params.rows !== undefined) {
      record.size = clampSize(params.cols, params.rows);
    }

    // R07: Guard the async pre-spawn phase so any non-cancelled rejection transitions `status` back to `"exited"`
    // rather than stranding `status = "running"` with `proc = null`.
    let model, parser, env;
    try {
      [model, parser, env] = await Promise.all([getModel(), getParser(), resolveEnv()]);
    } catch (error) {
      if (!disposed && records.has(record.id) && record.restartSeq === restartToken) {
        clearRecordTimers(record);
        cleanupBridge(record);
        record.proc = null;
        record.status = "exited";
        record.error = String(error?.message || error);
        record.pendingSubmitAt = 0;
        record.sawActiveWorkForSubmit = false;
        record.pendingAutoResumeTurn = false;
        savePersistedState();
        publish(record);
        emitSnapshot(record);
      }
      throw error;
    }
    // Abort cleanly if close(), dispose(), or a newer restartSession() superseded this call during await.
    if (disposed || !records.has(record.id) || record.restartSeq !== restartToken) {
      throw new Error("Cloud session restart cancelled.");
    }

    if (!record.parser || !record.vt) {
      record.parser = parser;
      record.vt = parser.createVtScreen({ cols: record.size.cols, rows: record.size.rows });
      record.idState = parser.createCloudIdState(record.id);
    } else {
      record.vt.reset();
      record.vt.resize(record.size.cols, record.size.rows);
      record.idState?.reset?.();
    }

    record.optimisticPrompts = [];
    if (restartPrompt) {
      const allocated = record.idState.allocateOptimisticTurn(restartPrompt);
      record.optimisticTurnIds.add(allocated.turnId);
      record.optimisticPrompts.push({ id: allocated.itemId, turnId: allocated.turnId, text: restartPrompt });
    }

    const fresh = params.fresh === true;
    const explicitConv = validateConversationId(params.conversationId);
    const continueLatest = !fresh && !explicitConv && params.continueLatest === true;
    const conversationId = fresh
      ? ""
      : explicitConv
        ? explicitConv
        : continueLatest
          ? ""
          : prevConversationId;

    record.conversationId = conversationId || null;
    record.lastConversationId = conversationId || null;
    record.resumedHistoryPending = Boolean(conversationId || continueLatest);

    if (!continueLatest && !conversationId && !record.customTitle) {
      record.title = model.cloudSessionTitle({
        prompt: restartPrompt,
        environmentName: record.environmentName,
        project: record.project,
        continueLatest: false,
      });
    }

    record.status = "running";
    const bridge = setupBridge(record);
    const nextOpts = {
      ...record.launchOpts,
      continueLatest,
      newProject: params.newProject === true,
      conversationId,
      prompt: typeof params.prompt === "string" ? params.prompt : "",
      settingsPath: bridge?.settingsFile || "",
      ...(typeof params.model === "string" ? { model: validateModelArg(params.model) } : {}),
      ...(typeof params.effort === "string" ? { effort: validateEffortArg(params.effort) } : {}),
      ...(typeof params.permission === "string" ? { permission: validatePermissionArg(params.permission) } : {}),
    };
    record.launchOpts = { ...nextOpts, prompt: "", settingsPath: "" };
    record.args = model.buildAntigravityRemoteArgs(nextOpts);
    record.startedAt = Date.now();
    // F075: Claim the new generation BEFORE broadcasting `restarted` and spawning the new PTY so every
    // subsequent `output` event carries the exact same generation as `restarted`.
    const nextGeneration = ++record.generation;
    record.snapshot = buildSnapshot(record);
    broadcast({
      kind: "restarted",
      id: record.id,
      startedAt: record.startedAt,
      generation: nextGeneration,
      session: sessionInfo(record),
      snapshot: record.snapshot,
    });
    try {
      startProcess(record, binary, env, { generation: nextGeneration });
    } catch (error) {
      clearRecordTimers(record);
      cleanupBridge(record);
      record.proc = null;
      record.status = "exited";
      record.error = String(error?.message || error);
      record.pendingSubmitAt = 0;
      record.sawActiveWorkForSubmit = false;
      record.pendingAutoResumeTurn = false;
      savePersistedState();
      publish(record);
      emitSnapshot(record);
      throw error;
    }
    savePersistedState();
    publish(record);
    emitSnapshot(record);
    return { session: sessionInfo(record), scrollback: scrollbackOf(record), snapshot: record.snapshot };
  }

  async function setPermission(rawParams = {}) {
    const params = asParams(rawParams);
    if (disposed) throw new Error("The app is quitting.");
    const record = requireRecord(params.id);
    const targetPerm = normalizeCloudPermissionTarget(params.permission);
    if (!targetPerm) {
      throw new Error("Unsupported cloud permission mode.");
    }
    readBridgeStatusFile(record);
    const currentPerm = effectiveRecordPermission(record) || "ask";
    if (currentPerm === targetPerm) {
      return {
        ok: true,
        mode: "noop",
        restarted: false,
        permission: targetPerm,
        session: sessionInfo(record),
        snapshot: record.snapshot,
      };
    }

    if (record.status !== "running" || !record.proc) {
      record.runtimePermission = targetPerm;
      record.launchOpts = { ...record.launchOpts, permission: targetPerm };
      savePersistedState();
      publish(record);
      return {
        ok: true,
        mode: "updated",
        restarted: false,
        permission: targetPerm,
        session: sessionInfo(record),
        snapshot: record.snapshot,
      };
    }

    const freshSnap = buildSnapshot(record);
    record.snapshot = freshSnap;
    if (freshSnap?.livePicker) throw new Error("Finish the selection in the terminal first.");
    if (freshSnap?.pendingPrompt || record.telemetry?.tool_confirmation_pending) {
      throw new Error("Respond to the prompt above first.");
    }

    // Entering or leaving `bypass` (`--dangerously-skip-permissions`) requires reconnecting
    // the same remote conversation with updated launch arguments.
    if (targetPerm === "bypass" || currentPerm === "bypass") {
      if (hasActiveCloudTurn(record, freshSnap)) {
        throw new Error("Wait for the current response to finish before switching Bypass permissions.");
      }
      const restarted = await restartSession({
        id: record.id,
        permission: targetPerm,
      });
      return {
        ok: true,
        mode: "restarted",
        restarted: true,
        permission: targetPerm,
        ...restarted,
      };
    }

    // Live in-session Shift+Tab cycling between `ask` -> `acceptEdits` -> `plan` -> `ask`.
    const gen = record.generation;
    const switchToken = ++record.permissionSwitchSeq;
    const fromIdx = CLOUD_CYCLE_ORDER.indexOf(currentPerm);
    const toIdx = CLOUD_CYCLE_ORDER.indexOf(targetPerm);
    const expectedSteps = (toIdx - fromIdx + CLOUD_CYCLE_ORDER.length) % CLOUD_CYCLE_ORDER.length;
    const waitWithBridge = Boolean(record.bridge?.statusFile && record.telemetry);

    const waitMs = (ms) => new Promise((resolve) => {
      const timer = setTimeout(resolve, ms);
      timer.unref?.();
    });

    const waitForCycleStep = async (prevMode) => {
      const deadline = Date.now() + MODE_CYCLE_SETTLE_MS;
      while (Date.now() < deadline) {
        await waitMs(MODE_CYCLE_POLL_MS);
        if (disposed || !records.has(record.id) || record.generation !== gen || record.permissionSwitchSeq !== switchToken || record.status !== "running" || !record.proc) {
          return { aborted: true, observed: false };
        }
        readBridgeStatusFile(record);
        const observedMode = record.sawTelemetryCycleMode
          ? (mapTelemetryCycleMode(record.telemetry?.cycle_mode) || "ask")
          : "";
        if (observedMode && observedMode !== prevMode) {
          return { aborted: false, observed: true, mode: observedMode };
        }
      }
      return { aborted: false, observed: false };
    };

    let sentSteps = 0;
    const maxSteps = CLOUD_CYCLE_ORDER.length;
    for (let step = 0; step < maxSteps; step++) {
      if (disposed || !records.has(record.id) || record.generation !== gen || record.permissionSwitchSeq !== switchToken || record.status !== "running" || !record.proc) {
        return {
          ok: false,
          cancelled: true,
          restarted: false,
          permission: effectiveRecordPermission(record) || "ask",
          session: sessionInfo(record),
          snapshot: record.snapshot,
        };
      }
      if (step > 0) {
        const current = buildSnapshot(record);
        if (current.livePicker) throw new Error("Finish the selection in the terminal first.");
        if (current.pendingPrompt || record.telemetry?.tool_confirmation_pending) throw new Error("Respond to the prompt above first.");
      }
      const prevMode = record.sawTelemetryCycleMode
        ? (mapTelemetryCycleMode(record.telemetry?.cycle_mode) || "ask")
        : currentPerm;
      try {
        record.proc.write("\x1b[Z");
      } catch {
        throw new Error("Couldn’t switch Cloud permission mode.");
      }
      sentSteps += 1;
      record.lastActivityAt = Date.now();

      if (waitWithBridge) {
        const settled = await waitForCycleStep(prevMode);
        if (settled.aborted) {
          return {
            ok: false,
            cancelled: true,
            restarted: false,
            permission: effectiveRecordPermission(record) || "ask",
            session: sessionInfo(record),
            snapshot: record.snapshot,
          };
        }
        if (settled.observed) {
          if (settled.mode === targetPerm) break;
          continue;
        }
      } else if (sentSteps < expectedSteps) {
        await waitMs(MODE_CYCLE_STEP_DELAY_MS);
      }

      if (sentSteps >= expectedSteps) break;
    }

    if (disposed || !records.has(record.id) || record.generation !== gen || record.permissionSwitchSeq !== switchToken) {
      return {
        ok: false,
        cancelled: true,
        restarted: false,
        permission: effectiveRecordPermission(record) || "ask",
        session: sessionInfo(record),
        snapshot: record.snapshot,
      };
    }

    const finalMode = waitWithBridge && record.sawTelemetryCycleMode && record.runtimePermission
      ? record.runtimePermission
      : targetPerm;
    record.runtimePermission = finalMode;
    record.launchOpts = { ...record.launchOpts, permission: finalMode };
    savePersistedState();
    publish(record);
    emitSnapshot(record);
    return {
      ok: true,
      mode: "cycled",
      restarted: false,
      steps: sentSteps,
      permission: finalMode,
      session: sessionInfo(record),
      snapshot: record.snapshot,
    };
  }

  function closeSession(rawParams = {}) {
    const { id } = asParams(rawParams);
    const record = requireRecord(id);
    const activeTurnId = record.lifecycleState?.activeTurnId || null;
    // Invalidate generation BEFORE stopProc() so async onData/onExit cannot resurrect a zombie session.
    record.resizeUntil = 0;
    record.resizeQuestion = null;
    record.generation += 1;
    record.restartSeq = (record.restartSeq || 0) + 1;
    record.status = "exited";
    record.pendingAutoResumeTurn = false;
    clearRecordTimers(record);
    cleanupBridge(record);
    records.delete(id);
    stopProc(record, "SIGTERM");
    savePersistedState();
    emitLifecycle({ kind: "session-closed", id, cloudKey: `cloud:${id}`, turnId: activeTurnId });
    broadcast({ kind: "removed", id });
    notifyStateChange();
    return { closed: true, id };
  }

  function closeAll({ persist = true } = {}) {
    closeEpoch += 1;
    // R51: Stop any running `agy login` subprocess on core switch so it never lingers or broadcasts stale status.
    stopLoginProc({ suppressBroadcast: true });
    if (persist) {
      savePersistedState();
    }
    const ids = [...records.keys()];
    for (const id of ids) {
      const record = records.get(id);
      if (!record) continue;
      const activeTurnId = record.lifecycleState?.activeTurnId || null;
      record.generation += 1;
      record.restartSeq = (record.restartSeq || 0) + 1;
      record.status = "exited";
      record.pendingAutoResumeTurn = false;
      clearRecordTimers(record);
      cleanupBridge(record);
      records.delete(id);
      stopProc(record, "SIGTERM");
      emitLifecycle({ kind: "session-closed", id, cloudKey: `cloud:${id}`, turnId: activeTurnId, persisted: Boolean(persist) });
      // R04: Include `persisted` so renderer core switches drop only ephemeral in-memory state without wiping drafts/pins/tiles.
      broadcast({ kind: "removed", id, persisted: Boolean(persist) });
    }
    if (!persist) {
      savePersistedState();
    }
    if (ids.length > 0) {
      notifyStateChange();
    }
    return { closed: ids.length };
  }

  function write(id, data) {
    if (!isCloudSessionId(id) || typeof data !== "string" || !data) return false;
    const record = records.get(id);
    if (!record || record.status !== "running" || !record.proc) return false;
    const chunk = data.length > MAX_WRITE_CHARS ? data.slice(0, MAX_WRITE_CHARS) : data;
    record.lastActivityAt = Date.now();
    if (!/[\r\n]$/.test(chunk) && /[^\x00-\x1f]/.test(chunk)) {
      record.dirtyInputHint = true;
    } else if (/[\r\n]$/.test(chunk) || chunk === "\x1b") {
      record.dirtyInputHint = false;
    }
    if (chunk === "\x1b") cancelPendingKeys(record);
    try {
      record.proc.write(chunk);
      return true;
    } catch {
      return false;
    }
  }

  function runningCount() {
    let count = 0;
    for (const record of records.values()) if (record.status === "running") count += 1;
    return count;
  }

  function activeWorkingIds() {
    const ids = [];
    for (const record of records.values()) {
      if (hasActiveCloudTurn(record, record.snapshot)) {
        ids.push(record.id);
      }
    }
    return ids;
  }

  function activeWorkingCount() {
    return activeWorkingIds().length;
  }

  function onStateChange(listener) {
    if (typeof listener !== "function") return () => {};
    stateListeners.add(listener);
    return () => stateListeners.delete(listener);
  }

  function notifySystemResume() {
    if (disposed) return;
    for (const record of records.values()) {
      if (record.status !== "running") continue;
      readBridgeStatusFile(record);
      emitSnapshot(record);
    }
  }

  function hasSession(id) {
    return typeof id === "string" && records.has(id);
  }

  function getTitle(id) {
    return typeof id === "string" ? (records.get(id)?.title || "") : "";
  }

  function allCloudKeys() {
    return [...records.keys()].map((id) => `cloud:${id}`);
  }

  function isWorking(id) {
    if (typeof id !== "string") return false;
    const record = records.get(id);
    return hasActiveCloudTurn(record, record?.snapshot);
  }

  function isAwaitingPrompt(id) {
    if (typeof id !== "string") return false;
    const record = records.get(id);
    return Boolean(record && record.status === "running" && (record.snapshot?.pendingPrompt || record.telemetry?.tool_confirmation_pending === true));
  }

  /** R51: Terminate every Cloud PTY and login subprocess; resolves once all exited or after `timeoutMs` (escalating to SIGKILL). */
  function dispose({ timeoutMs = 800 } = {}) {
    savePersistedState();
    disposed = true;
    closeEpoch += 1;
    const tracked = [];
    if (loginTimer) {
      clearTimeout(loginTimer);
      loginTimer = null;
    }
    if (loginState && !loginState.exited) {
      const state = loginState;
      state.suppressBroadcast = true;
      try { state.child.kill("SIGTERM"); } catch {}
      tracked.push({
        pid: state.pid,
        target: state.pid,
        isExited: () => state.exited,
        killHard: () => {
          if (state.killTimer) {
            clearTimeout(state.killTimer);
            state.killTimer = null;
          }
          try { state.child.kill("SIGKILL"); } catch {}
          if (Number.isInteger(state.pid) && state.pid > 0) {
            try { process.kill(state.pid, "SIGKILL"); } catch {}
          }
          state.finalize();
        },
      });
    } else {
      loginProc = null;
      loginState = null;
    }
    for (const record of records.values()) {
      record.generation += 1;
      record.restartSeq = (record.restartSeq || 0) + 1;
      record.status = "exited";
      record.pendingAutoResumeTurn = false;
      clearRecordTimers(record);
      cleanupBridge(record);
      const proc = stopProc(record, "SIGTERM");
      if (proc && !proc.exited && Number.isInteger(proc.pid) && proc.pid > 0 && proc.allowSigkill !== false) {
        const target = proc.group ? -proc.pid : proc.pid;
        tracked.push({
          pid: proc.pid,
          target,
          isExited: () => proc.exited,
          killHard: () => {
            if (proc.killTimer) {
              clearTimeout(proc.killTimer);
              proc.killTimer = null;
            }
            try { process.kill(target, "SIGKILL"); } catch {}
            proc.exited = true;
          },
        });
      }
    }
    records.clear();
    subscribers.clear();
    stateListeners.clear();

    if (!tracked.length) return Promise.resolve();
    return new Promise((resolve) => {
      const startedAt = Date.now();
      const check = () => {
        const alive = tracked.filter((item) => {
          if (item.isExited()) return false;
          if (!Number.isInteger(item.pid) || item.pid <= 0) return false;
          try { process.kill(item.target, 0); return true; } catch { return false; }
        });
        if (!alive.length || Date.now() - startedAt >= timeoutMs) {
          for (const item of alive) item.killHard();
          resolve();
        } else {
          const poll = setTimeout(check, 25);
          poll.unref?.();
        }
      };
      check();
    });
  }

  function install(ipcMain, { trustedSender = () => true } = {}) {
    ipcMain.handle("antigravity-cloud:call", async (event, op, rawParams = {}) => {
      if (!trustedSender(event)) throw new Error("Untrusted renderer.");
      subscribe(event.sender);
      const params = asParams(rawParams);
      switch (op) {
        case "status": return status(params);
        case "login": return login();
        case "usage": return usage(params);
        case "list": return listSessions();
        case "start": return startSession(params);
        case "attach": return attachSession(params);
        case "snapshot": return getSnapshot(params);
        case "send": return sendPrompt(params);
        case "interrupt": return interruptSession(params);
        case "dismissPicker": return dismissPicker(params);
        case "respond":
          if (!params.expectedPrompt) return { ok: false, stale: true };
          return respondPrompt(params);
        case "resize": return resizeSession(params);
        case "rename": return renameSession(params);
        case "dismissNotice": return dismissNotice(params);
        case "setPermission": return setPermission(params);
        case "restart": return restartSession(params);
        case "close": return closeSession(params);
        default: throw new Error("Unknown cloud terminal operation.");
      }
    });
    ipcMain.on("antigravity-cloud:write", (event, id, data) => {
      if (!trustedSender(event)) return;
      write(id, data);
    });
  }

  return {
    status,
    login,
    usage,
    invalidateUsageCache,
    list: listSessions,
    start: startSession,
    attach: attachSession,
    snapshot: getSnapshot,
    send: sendPrompt,
    interrupt: interruptSession,
    dismissPicker,
    respond: respondPrompt,
    resize: resizeSession,
    rename: renameSession,
    dismissNotice,
    setPermission,
    restart: restartSession,
    close: closeSession,
    closeAll,
    write,
    loadPersisted,
    reloadPersisted,
    ingestTelemetryForTest: (id, payload) => ingestTelemetry(requireRecord(id), payload),
    runningCount,
    activeWorkingCount,
    activeTurnCount: activeWorkingCount,
    workingCount: activeWorkingCount,
    activeWorkingIds,
    onStateChange,
    notifySystemResume,
    has: hasSession,
    hasSession,
    getTitle,
    allCloudKeys,
    isWorking,
    isAwaitingPrompt,
    get lastObservedPlanTier() {
      return lastObservedPlanTier;
    },
    dispose,
    install,
  };
}

module.exports = {
  createAntigravityCloudService,
  buildCloudEnv,
  clampSize,
  isCloudSessionId,
  createBridgeDir,
};
