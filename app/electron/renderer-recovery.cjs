// Renderer crash diagnostics and bounded auto-reload guard for webContents "render-process-gone".
const nodeFs = require("node:fs");
const path = require("node:path");

const DEFAULT_WINDOW_MS = 60_000;
const DEFAULT_MAX_RELOADS = 3;
const DEFAULT_MAX_LOG_BYTES = 512 * 1024;
const MAX_ERROR_MESSAGE_CHARS = 2_048;
const MAX_ERROR_STACK_CHARS = 16_384;

function isRecoverableReason(reason) {
  return reason !== "clean-exit";
}

function truncateString(value, maxChars) {
  if (typeof value !== "string" || !value) return null;
  return value.length <= maxChars ? value : `${value.slice(0, maxChars)}…[truncated]`;
}

function appendBoundedJsonl({ fs, file, record, maxLogBytes }) {
  if (!file) return false;
  try {
    const line = `${JSON.stringify(record)}\n`;
    const lineBytes = Buffer.byteLength(line, "utf8");
    fs.mkdirSync(path.dirname(file), { recursive: true });
    try {
      const stat = fs.statSync(file);
      if (stat.size + lineBytes > maxLogBytes) {
        const prev = fs.readFileSync(file, "utf8");
        const targetKeep = Math.max(0, Math.floor(maxLogBytes / 2));
        const keep = targetKeep > 0 ? prev.slice(-targetKeep) : "";
        const cut = keep.indexOf("\n");
        fs.writeFileSync(file, cut >= 0 ? keep.slice(cut + 1) : "");
      }
    } catch {
      // File does not exist yet.
    }
    fs.appendFileSync(file, line);
    return true;
  } catch {
    return false;
  }
}

function sanitizeLogMetadata(metadata) {
  if (!metadata || typeof metadata !== "object") return undefined;
  const out = {};
  for (const [key, value] of Object.entries(metadata)) {
    if (key === "sessionId" || key === "source" || key === "component" || key === "render_error_class" || key === "componentStack") continue;
    if (value === undefined) continue;
    if (typeof value === "boolean" || typeof value === "number" || value === null) {
      out[key] = value;
    } else if (typeof value === "string") {
      out[key] = truncateString(value, 512);
    }
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function createRenderErrorLogger({
  logFile = null,
  fs = nodeFs,
  now = () => Date.now(),
  maxLogBytes = DEFAULT_MAX_LOG_BYTES,
} = {}) {
  function logPath() {
    return typeof logFile === "function" ? logFile() : logFile;
  }

  function record({ windowKey = "main", sessionId = null, error = null, metadata = null } = {}) {
    const timestamp = now();
    const meta = metadata && typeof metadata === "object" ? metadata : {};
    const errObj = error && typeof error === "object" ? error : { message: typeof error === "string" ? error : "" };
    const resolvedSessionId = typeof meta.sessionId === "string" && meta.sessionId
      ? meta.sessionId
      : typeof sessionId === "string" && sessionId
        ? sessionId
        : null;
    const entry = {
      at: new Date(timestamp).toISOString(),
      windowKey: typeof windowKey === "string" && windowKey ? windowKey : "main",
      sessionId: resolvedSessionId,
      source: truncateString(meta.source, 128) || "render_error_boundary",
      component: truncateString(meta.component, 128),
      errorClass: truncateString(meta.render_error_class, 64) || "render",
      name: truncateString(errObj.name, 128) || "Error",
      message: truncateString(errObj.message, MAX_ERROR_MESSAGE_CHARS) || "",
      stack: truncateString(errObj.stack, MAX_ERROR_STACK_CHARS),
      ...(typeof meta.componentStack === "string" && meta.componentStack
        ? { componentStack: truncateString(meta.componentStack, MAX_ERROR_STACK_CHARS) }
        : {}),
      ...(typeof errObj.cause === "string" && errObj.cause
        ? { cause: truncateString(errObj.cause, MAX_ERROR_MESSAGE_CHARS) }
        : {}),
    };
    const extra = sanitizeLogMetadata(meta);
    if (extra) entry.metadata = extra;
    const ok = appendBoundedJsonl({ fs, file: logPath(), record: entry, maxLogBytes });
    return { ok, record: entry };
  }

  return { record };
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
    return appendBoundedJsonl({ fs, file: logPath(), record, maxLogBytes });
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
  createRenderErrorLogger,
};
