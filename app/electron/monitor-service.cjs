// Claude Code's Monitor for every core without its own (agent-tools/monitor.mjs): a shell command that runs in the
// background, outside the core, whose every stdout line is an event the model is told about — modeled on Claude Code
// 2.1.280 (uhn/d8n: lines batched for 200 ms, 500 characters a line and 3000 a batch, a rate limit that suppresses a
// flood and stops a monitor that keeps flooding for 30 s; c$e: "stream ended" / "script failed (exit N)"; ixn: the one
// notice at expiry). Events reach the session as Claude's <task-notification> once it is idle (deliver, main.cjs:
// workflow-tool-service.cjs notice). The Background tasks pane lists a session's monitors and stops one (list/stop).
//
// No sandbox: a monitor runs as the user (their login shell, PATH and credentials), so the tool asks first (the
// terminal-command card) unless the session runs in Bypass permissions.
const { spawn } = require("node:child_process");
const crypto = require("node:crypto");
const path = require("node:path");
const { killTree, normalizeWinEnv } = require("./process-tree.cjs");

const isCmdShell = (program) => /(^|[\\/])cmd(\.exe)?$/i.test(String(program || ""));

const LINE_MAX = 500;
const BATCH_MAX = 3000;
const BATCH_MS = 200;
const BUFFER_MAX = 1024 * 1024;
const TAIL_MAX = 64 * 1024;
// The rate limit: a burst of BUCKET events, then one every REFILL_MS; suppressed for FLOOD_MS on end → stopped.
const BUCKET = 10;
const REFILL_MS = 2000;
const FLOOD_MS = 30_000;
const DEFAULT_TIMEOUT_MS = 300_000;
const MAX_TIMEOUT_MS = 3_600_000;
const CAP_TIMEOUT_MS = 1_800_000;
const MAX_PER_SESSION = 8;
const KEEP_FINISHED = 20;

const xml = (text) => String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
/** Claude's ki(): the <task-notification> text (tags on their own lines, then the body). */
function taskNotification({ taskId, toolUseId, status, summary, body = "" }) {
  let head = "<task-notification>";
  for (const [tag, value] of [["task-id", taskId], ["tool-use-id", toolUseId], ["status", status], ["summary", summary]]) if (value) head += `\n<${tag}>${value}</${tag}>`;
  return `${head}${body}\n</task-notification>`;
}
/** zt(ms, {hideTrailingZeros}): "5m", "30m", "1h", "45s". */
function duration(ms) {
  const seconds = Math.round(ms / 1000);
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60), rest = seconds % 60;
  if (minutes < 60) return rest ? `${minutes}m ${rest}s` : `${minutes}m`;
  const hours = Math.floor(minutes / 60), mins = minutes % 60;
  return mins ? `${hours}h ${mins}m` : `${hours}h`;
}
/** The deadline a call asks for, as Claude caps it: default 5 minutes, at most 30 (an hour is accepted and capped). */
function monitorTimeout(value) {
  if (value === undefined || value === null) return DEFAULT_TIMEOUT_MS;
  if (!Number.isInteger(value) || value < 1000) throw new Error("timeout_ms must be a whole number of milliseconds, at least 1000.");
  if (value > MAX_TIMEOUT_MS) throw new Error(`timeout_ms must be ≤ ${MAX_TIMEOUT_MS}`);
  return Math.min(value, CAP_TIMEOUT_MS);
}

/** d8n: stdout as trimmed lines, batched; flush(final) also takes an unterminated last line. */
function lineBatcher(onBatch, { schedule = (fn) => { const timer = setTimeout(fn, BATCH_MS); return () => clearTimeout(timer); } } = {}) {
  let buffer = "", lines = [], cancel = null;
  const clip = (line) => (line.length > LINE_MAX ? `${line.slice(0, LINE_MAX)}...(truncated)` : line);
  function take(final) {
    if (cancel) { cancel(); cancel = null; }
    if (final && buffer.trim()) { lines.push(clip(buffer.trim())); buffer = ""; }
    if (!lines.length) return undefined;
    let text = lines.join("\n");
    if (text.length > BATCH_MAX) text = `${text.slice(0, BATCH_MAX)}\n...(truncated)`;
    lines = [];
    return text;
  }
  function flush(final = false) { const text = take(final); if (text !== undefined) onBatch(text); }
  function onData(chunk) {
    buffer += chunk;
    if (buffer.length > BUFFER_MAX) buffer = buffer.slice(-BUFFER_MAX);
    let newline;
    while ((newline = buffer.indexOf("\n")) !== -1) {
      const line = buffer.slice(0, newline).trim();
      buffer = buffer.slice(newline + 1);
      if (line) lines.push(clip(line));
    }
    if (lines.length && !cancel) cancel = schedule(() => { cancel = null; flush(false); });
  }
  return { onData, flush, drain: () => take(true) };
}

function groupAlive(pid) {
  if (process.platform === "win32" || !Number.isInteger(pid) || pid <= 0) return false;
  try { process.kill(-pid, 0); return true; } catch (error) { return error?.code === "EPERM"; }
}
function signalGroup(child, signal) {
  if (!child) return;
  if (process.platform !== "win32" && Number.isInteger(child.pid) && child.pid > 0) {
    try { process.kill(-child.pid, signal); return; } catch { /* fall through */ }
  }
  if (child.exitCode === null || child.exitCode === undefined) {
    if (child.signalCode === null || child.signalCode === undefined) {
      try { child.kill(signal); } catch { /* gone */ }
    }
  }
}

/**
 * @param {object} o
 * @param {(threadId: string, notification: string) => (void|Promise<void>)} o.deliver  a <task-notification> for the session
 * @param {(event: object) => void} [o.emit]   {kind: "monitors", sessionId, monitors} as a session's list changes
 * @param {() => object} [o.env]               the environment commands run with (the app's, without core secrets)
 * @param {string} [o.shell]                   the login shell that runs them (Windows: the terminal's choice, pwsh →
 *                                             Windows PowerShell → cmd.exe, terminal-service.cjs resolveWindowsShell)
 * @param {() => number} [o.now]
 * @param {() => (string|null)} [o.currentCore]
 * @param {string} [o.platform]                process.platform (tests)
 */
function createMonitorService({ deliver, emit = () => {}, env = () => process.env, shell = undefined, now = Date.now, spawnProcess = spawn, schedule = undefined,
  currentCore = () => null, platform = process.platform, killProcessTree = killTree } = {}) {
  if (typeof deliver !== "function") throw new Error("deliver is required.");
  const windows = platform === "win32";
  // Resolved at each start on Windows (the user may install PowerShell 7 while the app runs); terminal-service.cjs is
  // loaded only there.
  const shellFor = (environment) => {
    if (!windows) return shell || process.env.SHELL || "/bin/zsh";
    return shell || require("./terminal-service.cjs").resolveWindowsShell({ env: environment });
  };
  const shellArgs = (program, command) => (windows ? require("./terminal-service.cjs").windowsShellArgs(program, command) : ["-lc", command]);
  const monitors = new Map(); // id → record
  const activeCore = () => { try { const value = currentCore(); return typeof value === "string" && value ? value : null; } catch { return null; } };
  const view = (record) => ({ id: record.id, description: record.description, command: record.command, cwd: record.cwd, status: record.status, startedAt: record.startedAt,
    // OC "Stops in {duration}": when a running monitor's deadline ends it.
    ...(record.status === "running" && Number.isFinite(record.stopsAt) ? { stopsAt: record.stopsAt } : {}),
    ...(record.endedAt ? { durationMs: record.endedAt - record.startedAt } : {}), events: record.events, output: record.tail, ...(record.exitCode !== undefined ? { exitCode: record.exitCode } : {}) });
  const sessionList = (sessionId) => [...monitors.values()].filter((record) => record.sessionId === sessionId);
  const changed = (sessionId) => { try { emit({ kind: "monitors", sessionId, monitors: list(sessionId) }); } catch { /* best effort */ } };
  const send = (record, notification) => {
    const core = activeCore();
    if (record.core && core && record.core !== core) { finish(record, "core-switch"); return; }
    try { void Promise.resolve(deliver(record.sessionId, notification)).catch(() => {}); } catch { /* best effort */ }
  };
  const event = (record, text) => send(record, taskNotification({ taskId: record.id, summary: `Monitor event: "${xml(record.description)}"`, body: `\n<event>${xml(text)}</event>` }));

  // The last lines when the command ends count as an event unless the monitor is being rate-limited.
  const allowFinal = (record) => record.tokens > 0 || record.suppressed === 0;

  function prune(sessionId) {
    const finished = sessionList(sessionId).filter((record) => record.status !== "running");
    for (const record of finished.slice(0, Math.max(0, finished.length - KEEP_FINISHED))) monitors.delete(record.id);
  }

  function start({ sessionId, cwd, command, description, timeoutMs, toolUseId } = {}) {
    if (typeof sessionId !== "string" || !sessionId) throw new Error("This tool works only in an OpenClaude Desktop session.");
    if (typeof cwd !== "string" || !path.isAbsolute(cwd)) throw new Error("This session has no working folder.");
    if (sessionList(sessionId).filter((record) => record.status === "running").length >= MAX_PER_SESSION)
      throw new Error(`This session already has ${MAX_PER_SESSION} monitors running. Stop one with MonitorStop first.`);
    const deadline = monitorTimeout(timeoutMs);
    const id = `m${crypto.randomBytes(4).toString("hex")}`;
    let resolveClosed = () => {};
    const closedPromise = new Promise((resolve) => { resolveClosed = resolve; });
    const record = { id, sessionId, cwd, command, description, core: activeCore(), toolUseId: typeof toolUseId === "string" ? toolUseId : undefined, status: "running", startedAt: now(), events: 0, tail: "",
      tokens: BUCKET, refilledAt: now(), suppressed: 0, floodSince: undefined, closed: false, ioClosed: false, closedPromise, resolveClosed, stopCause: null, child: null, timer: null, killTimer: null };
    const append = (chunk) => { record.tail = (record.tail + chunk).slice(-TAIL_MAX); };
    const allow = () => {
      const at = now();
      record.tokens = Math.min(BUCKET, record.tokens + Math.floor((at - record.refilledAt) / REFILL_MS));
      if (record.tokens < BUCKET) record.refilledAt += Math.floor((at - record.refilledAt) / REFILL_MS) * REFILL_MS; else record.refilledAt = at;
      if (record.tokens <= 0) { record.suppressed += 1; record.lastSuppressedAt = at; record.floodSince ??= at; return false; }
      record.tokens -= 1;
      if (record.suppressed > 0) {
        event(record, `[${record.suppressed} events suppressed — output rate too high. Consider using MonitorStop to restart this monitor with a more selective filter.]`);
        record.suppressed = 0;
        // A flood that only paused for a token keeps its start (Claude's uhn): it ends after quiet for 3 refills.
        if (record.lastSuppressedAt !== undefined && at - record.lastSuppressedAt > REFILL_MS * 3) record.floodSince = undefined;
      }
      record.events += 1;
      return true;
    };
    const batcher = lineBatcher((text) => {
      if (record.closed) return;
      if (allow()) { event(record, text); return; }
      if (record.floodSince !== undefined && now() - record.floodSince > FLOOD_MS) {
        const suppressed = record.suppressed;
        finish(record, "flood");
        event(record, `[Monitor stopped — too much output (${suppressed} events suppressed over ${Math.round((now() - record.floodSince) / 1000)}s). Restart with a more selective source.]`);
      }
    }, schedule ? { schedule } : {});
    record.stopsAt = record.startedAt + deadline;
    record.batcher = batcher;
    let child;
    try {
      let environment = env();
      if (windows && environment && typeof environment === "object") {
        environment = normalizeWinEnv(environment, "win32");
        for (const key of Object.keys(environment)) {
          if (/^(?:CODE_DESKTOP_|ELECTRON_)/i.test(key)) delete environment[key];
        }
      }
      const program = shellFor(environment);
      const isCmd = windows && isCmdShell(program);
      if (isCmd && /[\r\n]/.test(String(command || ""))) {
        throw new Error("Multi-line commands aren’t supported when cmd.exe is the monitor shell; install PowerShell or pass a single-line command.");
      }
      // windowsHide: no console window for the shell on Windows (ignored elsewhere); detached gives it its own group
      // off Windows, where kill() signals that group. For cmd.exe, windowsVerbatimArguments prevents libuv from
      // MSVC-escaping `"` into `\"` (cmd.exe /d /s /c starts with `chcp ...`, not `"`, so internal quotes stay intact).
      child = spawnProcess(program, shellArgs(program, command), {
        cwd,
        env: environment,
        stdio: ["ignore", "pipe", "pipe"],
        detached: !windows,
        windowsHide: true,
        ...(isCmd ? { windowsVerbatimArguments: true } : {}),
      });
    } catch (error) { throw new Error(`The monitor couldn’t start: ${error?.message || error}`); }
    record.child = child;
    child.stdout?.setEncoding?.("utf8");
    child.stderr?.setEncoding?.("utf8");
    child.stdout?.on("data", (chunk) => { append(chunk); batcher.onData(chunk); });
    child.stderr?.on("data", (chunk) => append(chunk));
    child.on("error", (error) => { append(`\n${error?.message || error}\n`); exited(record, null, null); });
    child.on("close", (code, signal) => exited(record, code, signal));
    record.timer = setTimeout(() => {
      if (record.status !== "running") return;
      const events = record.events;
      finish(record, "timeout");
      event(record, events === 0
        ? `[Monitor expired after ${duration(deadline)} with no events delivered. Re-arm it if you still need the watch — and widen the filter if silence was unexpected.]`
        : `[Monitor expired after ${duration(deadline)} with ${events} ${events === 1 ? "event" : "events"} delivered. Re-arm it if you still need the watch.]`);
    }, deadline);
    record.timer.unref?.();
    monitors.set(id, record);
    prune(sessionId);
    changed(sessionId);
    return { taskId: id, timeoutMs: deadline };
  }

  const isAlive = (record) => {
    const child = record?.child;
    if (!child) return false;
    if (process.platform !== "win32" && Number.isInteger(child.pid) && child.pid > 0) return groupAlive(child.pid) || !record.ioClosed;
    return !record.ioClosed && (child.exitCode === null || child.exitCode === undefined) && (child.signalCode === null || child.signalCode === undefined);
  };
  function clearKillTimer(record) {
    if (!record.killTimer) return;
    clearTimeout(record.killTimer);
    record.killTimer = null;
  }
  function kill(record) {
    const child = record.child;
    // Windows: no groups or signals; taskkill /T /F ends the shell and everything it started.
    if (windows) {
      if (!child || (child.exitCode !== null && child.exitCode !== undefined)) return;
      if (!killProcessTree(child.pid, "SIGKILL", { platform })) { try { child.kill(); } catch { /* gone */ } }
      return;
    }
    if (!child || !isAlive(record)) return;
    signalGroup(child, "SIGTERM");
    if (record.killTimer) return;
    record.killTimer = setTimeout(() => {
      record.killTimer = null;
      if (!isAlive(record)) return;
      signalGroup(child, "SIGKILL");
    }, 3000);
    record.killTimer.unref?.();
  }
  /** Ends a running monitor for a cause (agent, user, timeout, flood, session, quit, core-switch); its exit tells the model nothing more. */
  function finish(record, cause) {
    if (record.status !== "running") return false;
    // Always drain the batcher so its timer is cancelled; deliver buffered lines unless flooding, quitting, or switching cores.
    const rest = record.batcher?.drain();
    if (cause !== "flood" && cause !== "quit" && cause !== "core-switch" && rest !== undefined && !record.closed) { record.events += 1; event(record, rest); }
    record.closed = true;
    record.stopCause = cause;
    record.status = "stopped";
    record.endedAt = now();
    clearTimeout(record.timer);
    kill(record);
    changed(record.sessionId);
    return true;
  }
  function exited(record, code, signal) {
    record.ioClosed = true;
    record.resolveClosed?.();
    if (!record.child?.pid || process.platform === "win32" || !groupAlive(record.child.pid)) clearKillTimer(record);
    if (record.status !== "running") { if (record.exitCode === undefined && Number.isInteger(code)) record.exitCode = code; return; }
    const rest = record.batcher?.drain();
    const delivered = rest !== undefined && !record.closed && allowFinal(record);
    record.closed = true;
    clearTimeout(record.timer);
    record.exitCode = Number.isInteger(code) ? code : undefined;
    record.endedAt = now();
    const failed = code !== 0;
    record.status = failed ? "failed" : "completed";
    const exit = code !== null && code !== undefined ? ` (exit ${code})` : signal ? ` (${signal})` : "";
    const summary = failed ? `Monitor "${xml(record.description)}" script failed${exit}` : record.events === 0 && !delivered ? `Monitor "${xml(record.description)}" ended without producing output${exit}` : `Monitor "${xml(record.description)}" stream ended`;
    if (delivered) record.events += 1;
    send(record, taskNotification({ taskId: record.id, toolUseId: record.toolUseId, status: failed ? "failed" : "completed", summary, body: delivered ? `\n<event>${xml(rest)}</event>` : "" }));
    changed(record.sessionId);
  }

  /** MonitorStop (the agent) or the Background tasks pane's Stop (the user): only the session's own monitors. */
  function stop(sessionId, id, { by = "agent" } = {}) {
    const record = monitors.get(id);
    if (!record || record.sessionId !== sessionId) throw new Error(`No monitor ${id} in this session.`);
    if (record.status !== "running") return { stopped: false, status: record.status };
    finish(record, by === "user" ? "user" : "agent");
    return { stopped: true, status: "stopped" };
  }
  function waitRecords(targets, graceMs) {
    if (!targets.length) return Promise.resolve();
    const waitOne = (record) => {
      if (!isAlive(record)) return Promise.resolve();
      const pid = process.platform !== "win32" && Number.isInteger(record.child?.pid) && record.child.pid > 0 ? record.child.pid : null;
      if (!pid) return record.closedPromise;
      return new Promise((resolve) => {
        let done = false;
        const finishWait = () => { if (done) return; done = true; clearInterval(poll); resolve(); };
        const check = () => { if (!groupAlive(pid) && record.ioClosed) finishWait(); };
        const poll = setInterval(check, 50);
        poll.unref?.();
        record.closedPromise.then(() => { if (!groupAlive(pid)) finishWait(); });
        check();
      });
    };
    let timer;
    const deadline = new Promise((resolve) => { timer = setTimeout(resolve, Math.max(0, graceMs)); timer.unref?.(); });
    return Promise.race([Promise.all(targets.map(waitOne)), deadline]).then(() => {
      clearTimeout(timer);
      for (const record of targets) {
        clearKillTimer(record);
        if (isAlive(record)) signalGroup(record.child, "SIGKILL");
      }
    });
  }
  function stopMatching(predicate, cause = "core-switch", { graceMs = 1500 } = {}) {
    const targets = [];
    for (const record of monitors.values()) {
      if (!predicate(record)) continue;
      if (record.status === "running") { finish(record, cause); targets.push(record); }
      else if (isAlive(record)) { kill(record); targets.push(record); }
    }
    return waitRecords(targets, graceMs);
  }
  function list(sessionId) { return sessionList(sessionId).map(view); }
  function runningSessions() { return [...new Set([...monitors.values()].filter((record) => record.status === "running").map((record) => record.sessionId))]; }
  function stopSession(sessionId, cause = "session") { let count = 0; for (const record of sessionList(sessionId)) if (finish(record, cause)) count += 1; return count; }
  function stopForeign(coreId, cause = "core-switch", options) { return stopMatching((record) => !coreId || !record.core || record.core !== coreId, cause, options); }
  function stopAll(cause = "core-switch", options) { return stopMatching(() => true, cause, options); }
  function dispose({ graceMs = 1500 } = {}) { return stopMatching(() => true, "quit", { graceMs }); }
  return { start, stop, list, runningSessions, stopSession, stopForeign, stopAll, dispose, get size() { return monitors.size; } };
}

module.exports = { createMonitorService, lineBatcher, monitorTimeout, taskNotification, monitorDuration: duration, DEFAULT_TIMEOUT_MS, MAX_TIMEOUT_MS, CAP_TIMEOUT_MS, MAX_PER_SESSION };
