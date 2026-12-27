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
const { batchFile, batchPath } = require("./batch-file.cjs");
const { electronNodeBinary } = require("./electron-node.cjs");
const { deleteEnvKey, getEnvValue, killTree, normalizeWinEnv, setEnvKey, windowsSpawn } = require("./process-tree.cjs");
const { loginShellProxy, proxyEnv } = require("./proxy-env.cjs");

const MAX_SCROLLBACK_CHARS = 512 * 1024;
const MAX_WRITE_CHARS = 64 * 1024;
const FLUSH_MS = 10;
const SNAPSHOT_DEBOUNCE_MS = 45;
const STATUS_POLL_MS = 280;
const PASTE_ENTER_DELAY_MS = 60;
const PROMPT_NAV_ENTER_DELAY_MS = 35;
const KILL_GRACE_MS = 1200;
const SHELL_PROXY_WAIT_MS = 400;
const STATUS_CACHE_MS = 15_000;
const SUBMIT_GRACE_MS = 15_000;
const MAX_SESSIONS = 16;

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

/**
 * Environment for `agy --remote-agent`:
 * - Inherits user environment + ~/.local/bin, /opt/homebrew/bin, /usr/local/bin on PATH
 * - Applies login-shell proxy settings (agy Go binary honors HTTP_PROXY/HTTPS_PROXY/ALL_PROXY/NO_PROXY)
 * - Strips Electron/OpenClaude internal variables AND API-key/ADC overrides because `--remote-agent`
 *   requires personal Google Account OAuth sign-in (GEMINI_API_KEY is explicitly unsupported).
 */
const MAX_WIN_COMMAND_LINE_CHARS = 32000;
const MAX_WIN_CMD_LINE_CHARS = 8000;
const BATCH_FILE_RE = /\.(cmd|bat)[. ]*$/i;

function win32QuoteArg(arg) {
  const s = String(arg);
  const hasLopsided = (s[0] !== '"') !== (s[s.length - 1] !== '"');
  const hasNoQuotes = s[0] !== '"' && s[s.length - 1] !== '"';
  const quote = s === "" || ((s.includes(" ") || s.includes("\t")) && s.length > 1 && (hasLopsided || hasNoQuotes));
  let out = quote ? '"' : "";
  let bs = 0;
  for (let i = 0; i < s.length; i += 1) {
    const ch = s[i];
    if (ch === "\\") {
      bs += 1;
    } else if (ch === '"') {
      out += "\\".repeat(bs * 2 + 1) + '"';
      bs = 0;
    } else {
      out += "\\".repeat(bs) + ch;
      bs = 0;
    }
  }
  out += "\\".repeat(quote ? bs * 2 : bs);
  if (quote) out += '"';
  return out;
}

function measureWinCommandLine(binary, args, env) {
  if (BATCH_FILE_RE.test(binary)) {
    const launch = windowsSpawn(binary, args, { env }, { platform: "win32", exists: () => true });
    return win32QuoteArg(launch.command).length + 1 + launch.args.join(" ").length;
  }
  const argv = [binary, ...args];
  let total = 0;
  for (let i = 0; i < argv.length; i += 1) {
    if (i > 0) total += 1;
    total += win32QuoteArg(argv[i]).length;
  }
  return total;
}

/**
 * Ensure `[binary, ...args]` fits within Windows CreateProcessW's 32,767-character command-line limit
 * (or cmd.exe's 8,191-character limit for `.cmd`/`.bat` wrappers, leaving headroom for quoting/escaping).
 * Unchanged off Windows.
 */
function fitWindowsCloudArgs(binary, args, { platform = process.platform, env = process.env, maxCommandLine = MAX_WIN_COMMAND_LINE_CHARS } = {}) {
  if (platform !== "win32" || !Array.isArray(args)) return args;
  const limit = BATCH_FILE_RE.test(binary) ? Math.min(maxCommandLine, MAX_WIN_CMD_LINE_CHARS) : maxCommandLine;
  if (measureWinCommandLine(binary, args, env) <= limit) return args;
  const idx = args.indexOf("--prompt-interactive");
  if (idx < 0 || idx + 1 >= args.length || typeof args[idx + 1] !== "string") return args;
  const prompt = args[idx + 1];
  const next = [...args];
  const fits = (len) => {
    next[idx + 1] = prompt.slice(0, len);
    return measureWinCommandLine(binary, next, env) <= limit;
  };
  let lo = 0;
  let hi = prompt.length;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (fits(mid)) lo = mid;
    else hi = mid - 1;
  }
  // Avoid splitting a UTF-16 surrogate pair.
  if (lo > 0 && lo < prompt.length) {
    const code = prompt.charCodeAt(lo - 1);
    if (code >= 0xd800 && code <= 0xdbff) lo -= 1;
  }
  if (lo <= 0) {
    next.splice(idx, 2);
    return next;
  }
  next[idx + 1] = prompt.slice(0, lo);
  return next;
}

function buildCloudEnv(base = process.env, { shellProxy = {}, version = "", strip = [], platform = process.platform } = {}) {
  const env = {};
  const isWin = platform === "win32";
  const rawStripped = [
    "GEMINI_API_KEY",
    "GOOGLE_API_KEY",
    "GOOGLE_GEMINI_BASE_URL",
    "AGY_ADC_AUTH",
    ...(Array.isArray(strip) ? strip.filter((k) => typeof k === "string") : []),
  ];
  const stripped = new Set(isWin ? rawStripped.map((k) => k.toUpperCase()) : rawStripped);
  const internalRe = isWin ? /^(?:ELECTRON_|CODE_DESKTOP_)/i : /^(?:ELECTRON_|CODE_DESKTOP_)/;
  const source = isWin ? normalizeWinEnv(base || {}, "win32") : (base || {});
  for (const [key, value] of Object.entries(source)) {
    if (typeof value !== "string" || value.includes("\0")) continue;
    if (internalRe.test(key) || stripped.has(isWin ? key.toUpperCase() : key)) continue;
    env[key] = value;
  }
  const pathKey = isWin ? (Object.keys(env).find((k) => k.toLowerCase() === "path") || "Path") : "PATH";
  const delimiter = isWin ? ";" : ":";
  const homeDir = isWin
    ? (getEnvValue(env, "USERPROFILE", "win32") || getEnvValue(env, "HOME", "win32") || os.homedir())
    : (env.HOME || env.USERPROFILE || os.homedir());
  const extra = isWin
    ? [path.win32.join(homeDir, ".local", "bin")]
    : [path.join(homeDir, ".local", "bin"), "/opt/homebrew/bin", "/usr/local/bin"];
  const fallbackPath = isWin ? "" : "/usr/bin:/bin:/usr/sbin:/sbin";
  const parts = (env[pathKey] || fallbackPath).split(delimiter).filter(Boolean);
  const hasPart = isWin
    ? (entry) => parts.some((p) => p.toLowerCase() === entry.toLowerCase())
    : (entry) => parts.includes(entry);
  env[pathKey] = [...extra.filter((entry) => !hasPart(entry)), ...parts].join(delimiter);
  for (const [k, v] of Object.entries(proxyEnv(env, shellProxy))) {
    setEnvKey(env, k, v, platform);
  }
  setEnvKey(env, "TERM", "xterm-256color", platform);
  setEnvKey(env, "COLORTERM", "truecolor", platform);
  setEnvKey(env, "TERM_PROGRAM", "CodeDesktop", platform);
  setEnvKey(env, "AGY_CLI_OSC94", "on", platform);
  if (version) setEnvKey(env, "TERM_PROGRAM_VERSION", String(version), platform);
  if (!isWin && !env.LANG && !env.LC_ALL && !env.LC_CTYPE) env.LANG = "en_US.UTF-8";
  deleteEnvKey(env, "TERM_SESSION_ID", platform);
  deleteEnvKey(env, "NO_COLOR", platform);
  return env;
}

function shellSingleQuote(value) {
  return `'${String(value).replace(/'/g, `'\\''`)}'`;
}

function escapeBatchValue(value) {
  return String(value).replace(/%/g, "%%").replace(/[\r\n\0"]/g, "");
}

function createBridgeDir({ platform = process.platform, execPath: customExecPath = null, env = process.env, baseDir = os.tmpdir() } = {}) {
  const dir = fs.mkdtempSync(path.join(baseDir, "openclaude-agy-cloud-"));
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
      'const retryCodes = new Set(["EPERM", "EBUSY", "EACCES"]);',
      'const delays = [20, 50, 100, 200, 400];',
      'const wait = (ms) => { try { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms); } catch {} };',
      'try {',
      '  const data = fs.readFileSync(0);',
      '  fs.writeFileSync(tmp, data, { mode: 0o600 });',
      '  for (let i = 0; ; i += 1) {',
      '    try { fs.renameSync(tmp, dst); break; }',
      '    catch (err) {',
      '      if (!retryCodes.has(err && err.code) || i >= delays.length) throw err;',
      '      wait(delays[i]);',
      '    }',
      '  }',
      '} catch {',
      '  try { fs.unlinkSync(tmp); } catch {}',
      '}',
      "",
    ].join("\n");
    fs.writeFileSync(scriptFile, scriptBody, { mode: 0o700 });
    const nodeBin = customExecPath || electronNodeBinary();
    const cmdLines = [
      "@echo off",
      "setlocal",
      ...(process.versions?.electron ? ['set "ELECTRON_RUN_AS_NODE=1"'] : []),
      'set "NODE_OPTIONS="',
      `${batchPath(nodeBin, env)} ${batchPath(scriptFile, env)}`,
    ];
    const cmdBody = batchFile(cmdLines);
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

function runExec(execFileImpl, file, args, options, { platform = process.platform, exists } = {}) {
  return new Promise((resolve) => {
    const launch = windowsSpawn(
      file,
      args,
      { ...(platform === "win32" ? { windowsHide: true } : {}), ...options },
      { platform, ...(exists ? { exists } : {}) },
    );
    execFileImpl(launch.command, launch.args, launch.options, (error, stdout, stderr) => {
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
    onChange = () => {},
    platform = process.platform,
    killTreeRun = undefined,
    exists = undefined,
  } = options;

  let modelPromise = null;
  let parserPromise = null;
  const getModel = () => (modelPromise ??= import("./antigravity-cloud-model.mjs"));
  const getParser = () => (parserPromise ??= import("./antigravity-cloud-parser.mjs"));

  const records = new Map();
  const subscribers = new Set();
  let disposed = false;
  let closeEpoch = 0;
  let pendingStarts = 0;
  let cachedStatus = null;
  let cachedStatusAt = 0;

  function clearRecordTimers(record) {
    if (record.flushTimer) {
      clearTimeout(record.flushTimer);
      record.flushTimer = null;
    }
    if (record.snapshotTimer) {
      clearTimeout(record.snapshotTimer);
      record.snapshotTimer = null;
    }
    if (record.inputTimer) {
      clearTimeout(record.inputTimer);
      record.inputTimer = null;
    }
    if (record.respondTimer) {
      clearTimeout(record.respondTimer);
      record.respondTimer = null;
    }
    if (record.scriptExitTimer) {
      clearTimeout(record.scriptExitTimer);
      record.scriptExitTimer = null;
    }
    record.inputQueue = [];
    record.inputBusy = false;
    record.respondInFlight = false;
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
    return {
      id: record.id,
      environmentId: record.environmentId,
      environmentName: record.environmentName,
      project: record.project,
      repos: record.repos,
      title: record.title,
      conversationId: tel?.conversation_id || null,
      conversationTitle: tel?.conversation_title || null,
      model: tel?.model || null,
      planTier: tel?.plan_tier || null,
      account: tel?.email || null,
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
      createdAt: record.createdAt,
      startedAt: record.startedAt ?? record.createdAt,
      lastActivityAt: record.lastActivityAt,
      cols: record.size.cols,
      rows: record.size.rows,
      args: [...record.args],
    };
  }

  function buildSnapshot(record) {
    const awaiting = isAwaitingFirstResponse(record);
    if (!record.parser || !record.vt) {
      return {
        items: [],
        turnErrors: {},
        turnTimes: { ...(record.turnTimes || {}) },
        activeTurnId: null,
        streamingItemId: null,
        responding: record.status === "running",
        agentState: record.telemetry?.agent_state || (record.status === "running" ? "initializing" : "idle"),
        liveStatusText: record.status === "running" ? "Connecting to Google Cloud…" : "",
        pendingPrompt: null,
        osc94: { state: "hidden", code: 0, progress: null },
        telemetry: record.telemetry || null,
      };
    }
    const snap = record.parser.extractCloudTranscript(record.vt, {
      telemetry: record.telemetry,
      optimisticPrompts: record.optimisticPrompts,
      sessionId: record.id,
      running: record.status === "running",
      awaitingFirstResponse: awaiting,
    });
    // Prune optimistic prompts once confirmed in parsed VT rows so old prompts can never resurrect after >4000 rows scroll off.
    if (Array.isArray(snap.confirmedOptimisticIds) && snap.confirmedOptimisticIds.length > 0 && record.optimisticPrompts.length > 0) {
      const confirmed = new Set(snap.confirmedOptimisticIds);
      record.optimisticPrompts = record.optimisticPrompts.filter((entry) => !entry?.id || !confirmed.has(entry.id));
    }
    // Track per-turn timestamps (Unix seconds) for native hover action bar timestamps.
    const nowSec = Math.floor(Date.now() / 1000);
    if (!record.turnTimes) record.turnTimes = {};
    const seenTurns = new Set();
    for (const item of snap.items) {
      if (!item?.turnId) continue;
      seenTurns.add(item.turnId);
      if (!record.turnTimes[item.turnId]) {
        record.turnTimes[item.turnId] = { startedAt: nowSec, completedAt: null };
      }
    }
    for (const turnId of seenTurns) {
      const entry = record.turnTimes[turnId];
      if (!entry || entry.completedAt !== null) continue;
      const isCurrentActive = snap.responding && snap.activeTurnId === turnId;
      const hasTurnResponse = snap.items.some((item) => item?.turnId === turnId && item.type !== "userMessage") || Boolean(snap.turnErrors?.[turnId]);
      if (!isCurrentActive && (hasTurnResponse || !snap.responding)) {
        entry.completedAt = nowSec;
      }
    }
    snap.turnTimes = { ...record.turnTimes };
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
    broadcast({ kind: "snapshot", id: record.id, session: sessionInfo(record), snapshot: record.snapshot });
  }

  function scheduleSnapshot(record) {
    if (disposed || !records.has(record.id)) return;
    if (record.snapshotTimer) return;
    record.snapshotTimer = setTimeout(() => {
      record.snapshotTimer = null;
      if (disposed || !records.has(record.id)) return;
      emitSnapshot(record);
    }, SNAPSHOT_DEBOUNCE_MS);
    record.snapshotTimer.unref?.();
  }

  function ingestTelemetry(record, payload) {
    if (!payload || typeof payload !== "object") return;
    record.telemetry = payload;
    const state = payload.agent_state;
    if (record.pendingSubmitAt) {
      if (state === "working" || state === "tool_use" || state === "reviewing") {
        record.sawActiveWorkForSubmit = true;
      } else if (state === "idle" && record.sawActiveWorkForSubmit) {
        record.pendingSubmitAt = 0;
        record.sawActiveWorkForSubmit = false;
      }
    }
    const convTitle = typeof payload.conversation_title === "string" ? payload.conversation_title.trim() : "";
    if (convTitle && convTitle !== record.title) {
      record.title = convTitle;
      publish(record);
    }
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
      const bridge = createBridgeDir({ platform, env: baseEnv ?? process.env });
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
    try { onChange(); } catch {}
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
    broadcast({ kind: "output", id: record.id, data, seq: record.outputSeq });
  }

  function append(record, data) {
    if (!data || disposed || !records.has(record.id)) return;
    const text = String(data);
    record.lastActivityAt = Date.now();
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
    return buildCloudEnv(baseEnv ?? process.env, { shellProxy: proxy, version, strip, platform });
  }

  function stopProc(record, signal = "SIGTERM") {
    const proc = record.proc;
    record.proc = null;
    if (!proc) return;
    const pid = proc.pid;
    if (platform === "win32") {
      if (Number.isInteger(pid) && pid > 0 && proc.allowSigkill !== false) {
        let killed = false;
        const finishKill = () => {
          if (killed) return;
          killed = true;
          try { proc.kill(); } catch {}
        };
        const timer = setTimeout(finishKill, 500);
        timer.unref?.();
        const done = () => { clearTimeout(timer); finishKill(); };
        const run = (cmd, args, opts) => {
          if (killTreeRun) {
            if (killTreeRun.length >= 4) killTreeRun(cmd, args, opts, done);
            else { killTreeRun(cmd, args, opts, done); done(); }
          } else {
            execFile(cmd, args, opts, done);
          }
        };
        if (!killTree(pid, "SIGKILL", { platform: "win32", run })) done();
      } else {
        try { proc.kill(); } catch {}
      }
      return;
    }
    try { proc.kill(signal); } catch {}
    if (Number.isInteger(pid) && pid > 0 && proc.allowSigkill !== false) {
      const target = proc.group ? -pid : pid;
      const timer = setTimeout(() => {
        try { process.kill(target, 0); process.kill(target, "SIGKILL"); } catch {}
      }, KILL_GRACE_MS);
      timer.unref?.();
    }
  }

  function startProcess(record, binary, env) {
    const generation = ++record.generation;
    const size = record.size;
    const cwd = fs.existsSync(os.homedir()) ? os.homedir() : os.tmpdir();
    const isWin = platform === "win32";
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
      publish(record);
      emitSnapshot(record);
    };

    let proc = null;
    if (pty?.module) {
      try {
        let ptyCommand = binary;
        let ptyArgs = record.args;
        if (isWin && BATCH_FILE_RE.test(binary)) {
          const launch = windowsSpawn(binary, record.args, { cwd, env }, { platform: "win32", ...(exists ? { exists } : {}) });
          ptyCommand = launch.command;
          ptyArgs = launch.options?.windowsVerbatimArguments ? launch.args.join(" ") : launch.args;
        }
        proc = pty.module.spawn(ptyCommand, ptyArgs, {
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
      record.proc = {
        get pid() { return proc.pid; },
        write: (data) => proc.write(data),
        resize: (c, r) => { try { proc.resize(c, r); } catch {} },
        kill: (signal) => (isWin ? proc.kill() : proc.kill(signal)),
        allowSigkill: pty.module?.allowSigkill !== false,
      };
      proc.onData((data) => {
        if (record.generation !== generation) return;
        append(record, data);
      });
      proc.onExit(({ exitCode, signal }) => exited(exitCode, signal));
      return;
    }

    // Fallback to /usr/bin/script on macOS/Linux when node-pty is unavailable.
    if (isWin) {
      record.backend = "none";
      record.error = pty?.error && pty.error !== "forced"
        ? `Interactive cloud terminal requires node-pty on Windows (${pty.error}).`
        : "Interactive cloud terminal requires node-pty on Windows.";
      append(record, `\r\n${record.error}\r\n`);
      exited(1, null);
      return;
    }
    record.backend = "script";
    record.error = pty?.error === "forced" ? null : pty?.error ?? null;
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
    record.proc = {
      pid: child.pid,
      group: true,
      write: (data) => { try { child.stdin?.write(data); } catch {} },
      resize: () => {},
      kill: signalGroup,
    };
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
      append(record, `\r\n${error.message}\r\n`);
      exited(null, null);
    });
    child.on("exit", (code, signal) => exited(status ?? code, status === null ? signal : null));
  }

  async function status(rawParams = {}) {
    const { force = false } = asParams(rawParams);
    const now = Date.now();
    if (!force && cachedStatus && now - cachedStatusAt < STATUS_CACHE_MS) {
      return { ...cachedStatus };
    }
    const binaryPath = findBinary({ env: baseEnv ?? process.env, platform });
    if (!binaryPath) {
      cachedStatus = {
        available: false,
        binaryPath: null,
        version: null,
        signedIn: false,
        account: null,
        isPersonalGoogle: false,
        error: "Antigravity CLI (agy) is not installed.",
      };
      cachedStatusAt = now;
      return { ...cachedStatus };
    }
    const env = await resolveEnv();
    const model = await getModel();
    const [verRes, loginRes] = await Promise.all([
      runExec(execFileImpl, binaryPath, ["--version"], { env, timeout: 5000 }, { platform, exists }),
      runExec(execFileImpl, binaryPath, ["login", "--status"], { env, timeout: 6000 }, { platform, exists }),
    ]);
    const cliVersion = verRes.stdout.trim().split(/\r?\n/).find(Boolean) || null;
    const parsedLogin = model.parseAgyLoginStatus(`${loginRes.stdout}\n${loginRes.stderr}`);
    cachedStatus = {
      available: true,
      binaryPath,
      version: cliVersion,
      signedIn: loginRes.ok && parsedLogin.signedIn,
      account: parsedLogin.account,
      isPersonalGoogle: parsedLogin.isPersonalGoogle,
      error: null,
    };
    cachedStatusAt = now;
    return { ...cachedStatus };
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
    broadcast({ kind: "removed", id: oldestExited.id });
    try { onChange(); } catch {}
    return true;
  }

  async function startSession(rawParams = {}) {
    const params = asParams(rawParams);
    if (disposed) throw new Error("The app is quitting.");
    const binary = findBinary({ env: baseEnv ?? process.env, platform });
    if (!binary) throw new Error("Antigravity CLI (agy) is not installed.");
    // Enforce MAX_SESSIONS atomically across concurrent async starts before awaiting anything.
    if (records.size + pendingStarts >= MAX_SESSIONS) {
      if (!evictOldestExited() || records.size + pendingStarts >= MAX_SESSIONS) {
        throw new Error("Too many cloud sessions are open. Close one before starting another.");
      }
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
        conversationId: typeof params.conversationId === "string" ? params.conversationId.trim() : "",
        prompt: typeof params.prompt === "string" ? params.prompt : "",
        model: typeof params.model === "string" ? params.model : "",
        effort: typeof params.effort === "string" ? params.effort : "",
        permission: typeof params.permission === "string" ? params.permission : "",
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
      const record = {
        id,
        environmentId,
        environmentName,
        project,
        repos,
        title,
        launchOpts: { ...launchOpts, prompt: "" },
        args: [],
        status: "running",
        exitCode: null,
        signal: null,
        backend: null,
        error: null,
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
        respondInFlight: false,
        scriptExitTimer: null,
        dirtyInputHint: false,
        generation: 0,
        restartSeq: 0,
        proc: null,
        parser,
        vt: parser.createVtScreen({ cols: initialSize.cols, rows: initialSize.rows }),
        telemetry: null,
        optimisticPrompts: initialPrompt ? [{ id: `${id}:opt:1`, text: initialPrompt }] : [],
        optimisticSeq: initialPrompt ? 1 : 0,
        turnTimes: {},
        pendingSubmitAt: initialPrompt ? now : 0,
        sawActiveWorkForSubmit: false,
        snapshot: null,
        bridge: null,
        statusWatcher: null,
        statusPollTimer: null,
        lastStatusRaw: "",
      };
      const bridge = setupBridge(record);
      record.args = fitWindowsCloudArgs(
        binary,
        model.buildAntigravityRemoteArgs({
          ...launchOpts,
          settingsPath: bridge?.settingsFile || "",
        }),
        { platform, env },
      );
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

  function attachSession(rawParams = {}) {
    const { id, cols, rows } = asParams(rawParams);
    const record = requireRecord(id);
    if (cols !== undefined || rows !== undefined) {
      const next = clampSize(cols, rows);
      if (next.cols !== record.size.cols || next.rows !== record.size.rows) {
        record.size = next;
        record.proc?.resize?.(next.cols, next.rows);
        record.vt?.resize?.(next.cols, next.rows);
      }
    }
    flush(record);
    readBridgeStatusFile(record);
    record.snapshot = buildSnapshot(record);
    return { session: sessionInfo(record), scrollback: scrollbackOf(record), seq: record.outputSeq || 0, snapshot: record.snapshot };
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
      record.size = next;
      record.proc?.resize?.(next.cols, next.rows);
      record.vt?.resize?.(next.cols, next.rows);
      scheduleSnapshot(record);
    }
    return { cols: record.size.cols, rows: record.size.rows };
  }

  const INPUT_CLEAR_ESC_DELAY_MS = 90;
  const INPUT_CLEAR_KILL_DELAY_MS = 45;

  function pumpInputQueue(record) {
    if (record.inputBusy) return;
    while (record.inputQueue.length > 0) {
      const entry = record.inputQueue.shift();
      if (disposed || !records.has(record.id) || record.generation !== entry.gen || record.status !== "running" || !record.proc) {
        record.inputQueue = [];
        return;
      }
      if (entry.immediate) {
        try {
          record.proc.write(entry.payload);
        } catch {}
        if (entry.onFlushed) {
          try { entry.onFlushed(); } catch {}
        }
        continue;
      }
      const waitMs = Number.isFinite(entry.delayMs) && entry.delayMs >= 0 ? entry.delayMs : PASTE_ENTER_DELAY_MS;
      const followUp = entry.thenWrite !== undefined ? entry.thenWrite : "\r";
      record.inputBusy = true;
      try {
        record.proc.write(entry.payload);
      } catch {
        record.inputBusy = false;
        continue;
      }
      record.inputTimer = setTimeout(() => {
        record.inputTimer = null;
        record.inputBusy = false;
        if (disposed || !records.has(record.id) || record.generation !== entry.gen || record.status !== "running" || !record.proc) {
          record.inputQueue = [];
          return;
        }
        if (followUp) {
          try { record.proc.write(followUp); } catch {}
        }
        if (entry.onFlushed) {
          try { entry.onFlushed(); } catch {}
        }
        pumpInputQueue(record);
      }, waitMs);
      record.inputTimer.unref?.();
      return;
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
    const needsInputClear = Boolean(record.dirtyInputHint || record.snapshot?.inputNotice || hasDirtyBottomInput(record));
    // Stage clearing dirty TUI input as separate timed writes: writing `\x1b\x15` in one chunk makes BubbleTea parse
    // it as unbound `Alt+Ctrl+U` instead of standalone Escape + line-kill, leaving `/compact` stuck in the input box.
    if (needsInputClear) {
      if (!record.snapshot?.responding) {
        record.inputQueue.push({ payload: "\x1b", delayMs: INPUT_CLEAR_ESC_DELAY_MS, thenWrite: "", gen });
      }
      record.inputQueue.push({ payload: "\x05\x15\x01\x0b", delayMs: INPUT_CLEAR_KILL_DELAY_MS, thenWrite: "", gen });
    }
    record.dirtyInputHint = !interactive && clean.startsWith("/");
    record.lastActivityAt = Date.now();
    if (interactive) {
      record.inputQueue.push({
        payload: `${clean}\r`,
        immediate: true,
        gen,
        onFlushed: () => scheduleSnapshot(record),
      });
      pumpInputQueue(record);
      return { ok: true, interactive: true, snapshot: record.snapshot };
    }
    if (!clean.startsWith("/")) {
      record.optimisticSeq += 1;
      record.optimisticPrompts.push({ id: `${record.id}:opt:${record.optimisticSeq}`, text: clean });
      record.pendingSubmitAt = Date.now();
      record.sawActiveWorkForSubmit = false;
      emitSnapshot(record);
    }
    // Serialize bracketed paste + CR per session so rapid double sends never interleave in the TUI buffer.
    record.inputQueue.push({ payload: `\x1b[200~${clean}\x1b[201~`, delayMs: PASTE_ENTER_DELAY_MS, thenWrite: "\r", gen });
    pumpInputQueue(record);
    return { ok: true, interactive: false, snapshot: record.snapshot };
  }

  function interruptSession(rawParams = {}) {
    const { id } = asParams(rawParams);
    const record = requireRecord(id);
    if (record.status !== "running" || !record.proc) return { ok: false };
    record.lastActivityAt = Date.now();
    record.pendingSubmitAt = 0;
    record.sawActiveWorkForSubmit = false;
    try {
      record.proc.write("\x1b");
      scheduleSnapshot(record);
      return { ok: true };
    } catch {
      return { ok: false };
    }
  }

  function respondPrompt(rawParams = {}) {
    const { id, optionIndex = 0, cancel = false } = asParams(rawParams);
    const record = requireRecord(id);
    if (record.status !== "running" || !record.proc) return { ok: false };
    record.lastActivityAt = Date.now();
    if (cancel) {
      if (record.respondTimer) {
        clearTimeout(record.respondTimer);
        record.respondTimer = null;
      }
      record.respondInFlight = false;
      try { record.proc.write("\x1b"); } catch { return { ok: false }; }
      scheduleSnapshot(record);
      return { ok: true };
    }
    // Deduplicate rapid double clicks while a nav+CR sequence is already in flight so cursor never overshoots.
    if (record.respondInFlight) {
      return { ok: true, deduped: true };
    }
    const prompt = record.snapshot?.pendingPrompt || buildSnapshot(record).pendingPrompt;
    const currentIdx = Number.isInteger(prompt?.selectedIndex) ? prompt.selectedIndex : 0;
    const optionCount = Array.isArray(prompt?.options) && prompt.options.length > 0 ? prompt.options.length : 0;
    const maxIdx = optionCount > 0 ? Math.min(MAX_RESPOND_OPTION_INDEX, optionCount - 1) : MAX_RESPOND_OPTION_INDEX;
    const rawTarget = Number(optionIndex);
    const targetIdx = Number.isInteger(rawTarget) ? Math.max(0, Math.min(maxIdx, rawTarget)) : 0;
    const delta = targetIdx - currentIdx;
    const gen = record.generation;
    record.respondInFlight = true;
    try {
      if (delta > 0) record.proc.write("\x1b[B".repeat(delta));
      else if (delta < 0) record.proc.write("\x1b[A".repeat(-delta));
      record.respondTimer = setTimeout(() => {
        record.respondTimer = null;
        record.respondInFlight = false;
        if (!disposed && records.has(record.id) && record.generation === gen && record.status === "running" && record.proc) {
          try { record.proc.write("\r"); } catch {}
          scheduleSnapshot(record);
        }
      }, PROMPT_NAV_ENTER_DELAY_MS);
      record.respondTimer.unref?.();
      return { ok: true };
    } catch {
      record.respondInFlight = false;
      return { ok: false };
    }
  }

  async function restartSession(rawParams = {}) {
    const params = asParams(rawParams);
    if (disposed) throw new Error("The app is quitting.");
    const record = requireRecord(params.id);
    const binary = findBinary({ env: baseEnv ?? process.env, platform });
    if (!binary) throw new Error("Antigravity CLI (agy) is not installed.");

    // Invalidate previous generation & claim a restart token SYNCHRONOUSLY BEFORE any await or SIGTERM
    // so the old process's async onData/onExit can never pollute scrollback or trap status="exited".
    record.generation += 1;
    const restartToken = ++record.restartSeq;
    clearRecordTimers(record);
    stopProc(record, "SIGTERM");
    cleanupBridge(record);

    record.chunks = [];
    record.kept = 0;
    record.pending = "";
    record.status = "running";
    record.exitCode = null;
    record.signal = null;
    record.error = null;
    record.telemetry = null;
    record.turnTimes = {};
    const restartNow = Date.now();
    record.startedAt = restartNow;
    record.lastActivityAt = restartNow;
    const restartPrompt = typeof params.prompt === "string" ? params.prompt.trim() : "";
    record.optimisticPrompts = restartPrompt ? [{ id: `${record.id}:opt:${++record.optimisticSeq}`, text: restartPrompt }] : [];
    record.pendingSubmitAt = restartPrompt ? restartNow : 0;
    record.sawActiveWorkForSubmit = false;
    record.dirtyInputHint = false;
    record.outputSeq = 0;
    if (params.cols !== undefined || params.rows !== undefined) {
      record.size = clampSize(params.cols, params.rows);
    }
    record.vt?.reset?.();
    record.vt?.resize?.(record.size.cols, record.size.rows);

    const [model, env] = await Promise.all([getModel(), resolveEnv()]);
    // Abort cleanly if close(), dispose(), or a newer restartSession() superseded this call during await.
    if (disposed || !records.has(record.id) || record.restartSeq !== restartToken) {
      throw new Error("Cloud session restart cancelled.");
    }

    const continueLatest = params.continueLatest === true;
    const conversationId = typeof params.conversationId === "string" ? params.conversationId.trim() : "";
    if (!continueLatest && !conversationId) {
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
      ...(typeof params.model === "string" ? { model: params.model } : {}),
      ...(typeof params.effort === "string" ? { effort: params.effort } : {}),
      ...(typeof params.permission === "string" ? { permission: params.permission } : {}),
    };
    record.args = fitWindowsCloudArgs(binary, model.buildAntigravityRemoteArgs(nextOpts), { platform, env });
    record.startedAt = Date.now();
    try {
      startProcess(record, binary, env);
    } catch (error) {
      clearRecordTimers(record);
      cleanupBridge(record);
      record.proc = null;
      record.status = "exited";
      record.error = String(error?.message || error);
      publish(record);
      emitSnapshot(record);
      throw error;
    }
    publish(record);
    emitSnapshot(record);
    return { session: sessionInfo(record), scrollback: scrollbackOf(record), snapshot: record.snapshot };
  }

  function closeSession(rawParams = {}) {
    const { id } = asParams(rawParams);
    const record = requireRecord(id);
    // Invalidate generation BEFORE stopProc() so async onData/onExit cannot resurrect a zombie session.
    record.generation += 1;
    record.restartSeq = (record.restartSeq || 0) + 1;
    record.status = "exited";
    clearRecordTimers(record);
    cleanupBridge(record);
    records.delete(id);
    stopProc(record, "SIGTERM");
    broadcast({ kind: "removed", id });
    try { onChange(); } catch {}
    return { closed: true, id };
  }

  function closeAll() {
    closeEpoch += 1;
    const ids = [...records.keys()];
    for (const id of ids) {
      const record = records.get(id);
      if (!record) continue;
      record.generation += 1;
      record.restartSeq = (record.restartSeq || 0) + 1;
      record.status = "exited";
      clearRecordTimers(record);
      cleanupBridge(record);
      records.delete(id);
      stopProc(record, "SIGTERM");
      broadcast({ kind: "removed", id });
    }
    if (ids.length > 0) {
      try { onChange(); } catch {}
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

  function dispose() {
    disposed = true;
    closeEpoch += 1;
    for (const record of records.values()) {
      record.generation += 1;
      record.restartSeq = (record.restartSeq || 0) + 1;
      record.status = "exited";
      clearRecordTimers(record);
      cleanupBridge(record);
      stopProc(record, "SIGTERM");
    }
    records.clear();
    subscribers.clear();
  }

  function install(ipcMain, { trustedSender = () => true } = {}) {
    ipcMain.handle("antigravity-cloud:call", async (event, op, rawParams = {}) => {
      if (!trustedSender(event)) throw new Error("Untrusted renderer.");
      subscribe(event.sender);
      const params = asParams(rawParams);
      switch (op) {
        case "status": return status(params);
        case "list": return listSessions();
        case "start": return startSession(params);
        case "attach": return attachSession(params);
        case "snapshot": return getSnapshot(params);
        case "send": return sendPrompt(params);
        case "interrupt": return interruptSession(params);
        case "respond": return respondPrompt(params);
        case "resize": return resizeSession(params);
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
    list: listSessions,
    start: startSession,
    attach: attachSession,
    snapshot: getSnapshot,
    send: sendPrompt,
    interrupt: interruptSession,
    respond: respondPrompt,
    resize: resizeSession,
    restart: restartSession,
    close: closeSession,
    closeAll,
    write,
    ingestTelemetryForTest: (id, payload) => ingestTelemetry(requireRecord(id), payload),
    runningCount,
    dispose,
    install,
  };
}

module.exports = {
  createAntigravityCloudService,
  buildCloudEnv,
  fitWindowsCloudArgs,
  clampSize,
  isCloudSessionId,
  createBridgeDir,
};
