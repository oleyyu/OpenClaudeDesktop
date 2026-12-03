// Renderer crash diagnostics and bounded auto-reload guard for webContents "render-process-gone".
const nodeFs = require("node:fs");
const path = require("node:path");

const DEFAULT_WINDOW_MS = 60_000;
const DEFAULT_MAX_RELOADS = 3;
const DEFAULT_MAX_LOG_BYTES = 512 * 1024;

function isRecoverableReason(reason) {
  return reason !== "clean-exit";
}

function createRendererRecovery({
  logFile = null,
  fs = nodeFs,
  now = () => Date.now(),
  windowMs = DEFAULT_WINDOW_MS,
  maxAutoReloads = DEFAULT_MAX_RELOADS,
  maxLogBytes = DEFAULT_MAX_LOG_BYTES,
} = {}) {
  const history = new Map(); // windowKey -> number[] timestamps

  function logPath() {
    return typeof logFile === "function" ? logFile() : logFile;
  }

  function writeCrashLog(record) {
    const file = logPath();
    if (!file) return false;
    try {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      try {
        const stat = fs.statSync(file);
        if (stat.size >= maxLogBytes) {
          const prev = fs.readFileSync(file, "utf8");
          const keep = prev.slice(-Math.floor(maxLogBytes / 2));
          const cut = keep.indexOf("\n");
          fs.writeFileSync(file, cut >= 0 ? keep.slice(cut + 1) : keep);
        }
      } catch {
        // File does not exist yet.
      }
      fs.appendFileSync(file, `${JSON.stringify(record)}\n`);
      return true;
    } catch {
      return false;
    }
  }

  function observe({ windowKey = "main", reason = "unknown", exitCode = null, sessionId = null, memory = null } = {}) {
    const timestamp = now();
    const record = {
      at: new Date(timestamp).toISOString(),
      windowKey,
      reason: typeof reason === "string" ? reason : "unknown",
      exitCode: Number.isInteger(exitCode) ? exitCode : null,
      sessionId: typeof sessionId === "string" && sessionId ? sessionId : null,
      ...(memory && typeof memory === "object" ? { memory } : {}),
    };
    writeCrashLog(record);
    if (!isRecoverableReason(record.reason)) {
      return { shouldReload: false, recentCount: 0, record };
    }
    const cutoff = timestamp - windowMs;
    const recent = (history.get(windowKey) || []).filter((at) => at >= cutoff);
    recent.push(timestamp);
    history.set(windowKey, recent);
    return {
      shouldReload: recent.length <= maxAutoReloads,
      recentCount: recent.length,
      record,
    };
  }

  function reset(windowKey) {
    if (windowKey === undefined) history.clear();
    else history.delete(windowKey);
  }

  return { observe, reset };
}

module.exports = {
  isRecoverableReason,
  createRendererRecovery,
};
