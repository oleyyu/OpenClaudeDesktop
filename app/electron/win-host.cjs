// Windows native host: runs native/win-host/build/win-host.exe (Rust, native/win-host/) — the Windows backend for
// the components the macOS build gets from Swift native modules and macOS-only commands.
//
// The executable answers every command with one JSON envelope {ok:true,result} or {ok:false,error:{code,message}},
// the same shape the computer_use.node add-on uses. In the packaged app it is unpacked beside app.asar (a child
// process cannot run from inside the archive).
"use strict";
const { execFile, execFileSync, spawn } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { killTree } = require("./process-tree.cjs");

const EXE = path.join(__dirname, "..", "native", "win-host", "build", "win-host.exe");
const unpacked = (file = EXE) => file.replace(/app\.asar(?=[\\/])/, "app.asar.unpacked");
// Packaged: win-host.exe is a resource beside app.asar (scripts/package-win.mjs --extra-resource); dev: native/win-host/build.
const CANDIDATES = [unpacked(), ...(process.resourcesPath ? [path.join(process.resourcesPath, "win-host.exe")] : [])];
const findExe = (existsSync = fs.existsSync) => CANDIDATES.find((file) => existsSync(file)) ?? unpacked();

function coded(code, message) {
  const error = new Error(message || code);
  error.code = code;
  return error;
}

/** Map a computer-use style method call to win-host arguments, or null when Windows has no equivalent yet. */
function argsFor(method, params = {}) {
  switch (method) {
    case "probe": return ["ping"];
    case "listWindows": return params.bundleId ? ["list-windows"] : ["list-windows"];
    case "frontmostApp": return ["front"];
    case "cursorPosition": return ["cursor"];
    case "listDisplays": return ["displays"];
    case "focusWindow": return params.windowId !== undefined && params.windowId !== null && params.windowId !== "" ? ["focus", String(params.windowId)] : null;
    case "cursorMove": return ["set-cursor", String(params.x), String(params.y)];
    case "rawType": return ["type", String(params.text ?? "")];
    case "rawKey": return ["key", String(params.combo ?? params.key ?? params.chord ?? "")];
    case "rawClick": {
      const x = params.screenPt?.x ?? params.x ?? 0;
      const y = params.screenPt?.y ?? params.y ?? 0;
      return ["click", String(x), String(y), String(params.button ?? "left"), String(params.count ?? 1)];
    }
    case "scroll": return ["scroll", String(params.x ?? 0), String(params.y ?? 0), String(params.deltaY ?? params.dy ?? 0)];
    case "drag": {
      const pts = Array.isArray(params.points) && params.points.length >= 2 ? params.points : null;
      const from = (pts ? (pts[0]?.screenPt ?? pts[0]) : null) ?? params.from ?? params.start ?? {};
      const to = (pts ? (pts[pts.length - 1]?.screenPt ?? pts[pts.length - 1]) : null) ?? params.to ?? params.end ?? {};
      return ["drag", String(from.x ?? params.x1 ?? 0), String(from.y ?? params.y1 ?? 0), String(to.x ?? params.x2 ?? 0), String(to.y ?? params.y2 ?? 0)];
    }
    default: return null;
  }
}

function createWinHost({
  file = findExe(),
  execFileImpl = execFile,
  spawnImpl = spawn,
  killTreeImpl = killTree,
  existsSync = fs.existsSync,
  platform = process.platform,
  stopTimeoutMs = 5_000,
  cancelGraceMs = 500,
} = {}) {
  let available = null;
  const isAvailable = () => {
    if (available !== null) return available;
    available = platform === "win32" && existsSync(file);
    return available;
  };
  /** run(args) → the parsed envelope's result, or throws coded(error.code, error.message). */
  function run(args, { timeout = 10_000 } = {}) {
    if (platform !== "win32") return Promise.reject(coded("unsupported_platform", "win-host runs on Windows only."));
    if (!isAvailable()) return Promise.reject(coded("native_unavailable", `win-host.exe is missing (${file}). Build it with: node native/win-host/build.mjs`));
    return new Promise((resolve, reject) => {
      execFileImpl(file, args, { windowsHide: true, timeout, maxBuffer: 8 << 20 }, (error, stdout, stderr) => {
        let envelope = null;
        try { envelope = JSON.parse(String(stdout || "").trim().split("\n").pop()); } catch { envelope = null; }
        if (envelope?.ok === true) { resolve(envelope.result); return; }
        if (envelope?.ok === false) {
          const failure = coded(envelope.error?.code || "internal", envelope.error?.message);
          reject(failure);
          return;
        }
        reject(coded("native_failed", error?.message || String(stderr || stdout || "win-host failed")));
      });
    });
  }
  /** Synchronous run for callers that cannot wait (window-vibrancy's show/hide answers): same envelope handling. */
  function runSync(args, { timeout = 10_000 } = {}) {
    if (platform !== "win32" || !isAvailable()) throw coded(isAvailable() ? "unsupported_platform" : "native_unavailable", "win-host.exe is not available.");
    let stdout = "";
    try { stdout = execFileSync(file, args, { windowsHide: true, timeout, encoding: "utf8" }); }
    catch (error) { stdout = String(error?.stdout || ""); }
    let envelope = null;
    try { envelope = JSON.parse(String(stdout || "").trim().split("\n").pop()); } catch { envelope = null; }
    if (envelope?.ok === true) return envelope.result;
    throw coded(envelope?.error?.code || "native_failed", envelope?.error?.message || "win-host failed");
  }
  /** Hold the system (or display) awake until the returned stop() is called (the helper blocks on stdin). */
  function holdAwake({ display = false } = {}) {
    if (!isAvailable()) return { stop() {}, active: false };
    const child = spawnImpl(file, ["wake", "on", ...(display ? ["display"] : [])], { windowsHide: true, stdio: ["pipe", "ignore", "ignore"] });
    let alive = true;
    child.on("error", () => { alive = false; });
    child.on("exit", () => { alive = false; });
    return {
      get active() { return alive && child.exitCode === null && !child.killed; },
      stop() {
        alive = false;
        try { child.stdin?.end(); } catch {}
        try { child.kill(); } catch {}
      },
    };
  }
  // --- Dictation (Windows speech recognition, win-host speech-run + System.Speech). One session at a time; the Rust
  // helper writes events (partial/final phrases, idle, error) to <dir>/events.jsonl and stops when <dir>/control appears.
  const dict = { session: null, dir: null, child: null, active: null, linesSeen: 0, rev: 0, state: "idle", committed: "", partial: "", error: null, locale: null, counter: 0 };
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const snapshot = () => ({ state: dict.state, session: dict.session, rev: dict.rev, engine: "sapi",
    text: [dict.committed, dict.partial].filter(Boolean).join(" "), committed: dict.committed, partial: dict.partial, level: 0,
    ...(dict.error ? { error: dict.error } : {}) });
  const removeDir = (dir) => {
    if (!dir) return;
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch {}
  };
  const clearSessionTimers = (s) => {
    if (!s) return;
    if (s.stopTimer) { clearTimeout(s.stopTimer); s.stopTimer = null; }
    if (s.cancelTimer) { clearTimeout(s.cancelTimer); s.cancelTimer = null; }
  };
  const terminateChild = (child) => {
    if (!child || child.exitCode !== null || child.killed) return;
    if (child.pid) {
      try { killTreeImpl(child.pid, "SIGKILL", { platform }); return; } catch {}
    }
    try { child.kill(); } catch {}
  };
  function pumpEvents({ finalFlush = false } = {}) {
    if (!dict.dir) return;
    let raw = "";
    try { raw = fs.readFileSync(path.join(dict.dir, "events.jsonl"), "utf8"); } catch { return; }
    raw = raw.replace(/\uFEFF/g, ""); // Strip any BOM if present
    const hasTrailingNewline = raw.endsWith("\n");
    const parts = raw.split(/\r?\n/);
    if (!hasTrailingNewline && !finalFlush) parts.pop();
    const lines = parts.filter((line) => line.trim());
    if (lines.length < dict.linesSeen) dict.linesSeen = 0;
    let nextSeen = dict.linesSeen;
    for (let i = dict.linesSeen; i < lines.length; i++) {
      let event = null;
      try {
        event = JSON.parse(lines[i]);
      } catch {
        // Incomplete trailing JSON line (mid-flush): retry it on the next poll instead of skipping permanently.
        if (!finalFlush && i === lines.length - 1) break;
        nextSeen = i + 1;
        continue;
      }
      nextSeen = i + 1;
      if (event?.kind === "partial" && typeof event.text === "string") {
        if (dict.partial !== event.text) {
          dict.partial = event.text;
          dict.rev += 1;
        }
      } else if (event?.kind === "final" && typeof event.text === "string" && event.text) {
        dict.committed = [dict.committed, event.text].filter(Boolean).join(" ");
        dict.partial = "";
        dict.rev += 1;
      } else if (event?.kind === "idle") {
        if (dict.state === "recording" || dict.state === "finishing") dict.state = "idle";
        dict.partial = "";
        dict.rev += 1;
      } else if (event?.kind === "error") {
        dict.state = "error";
        dict.error = String(event.message || "speech_error");
        dict.partial = "";
        dict.rev += 1;
      }
    }
    dict.linesSeen = nextSeen;
  }
  async function dictationAvailability(params = {}) {
    const { locales } = await run(["speech-availability"]);
    const installed = Array.isArray(locales) ? locales : [];
    const wanted = typeof params.locale === "string" && params.locale !== "auto" ? params.locale.toLowerCase() : null;
    let chosen = installed.length ? installed[0] : null;
    if (wanted) chosen = installed.find((l) => l.toLowerCase() === wanted) ?? installed.find((l) => l.toLowerCase().split("-")[0] === wanted.split(/[-_]/)[0]) ?? null;
    return {
      available: installed.length > 0 && !!chosen,
      reason: installed.length === 0 ? "no_recognizer" : (!chosen ? "unsupported_locale" : null),
      authorization: "granted", microphone: "granted", locale: chosen, engine: "sapi", installedLocales: installed, devices: [],
    };
  }
  async function handleDictation(method, params) {
    if (method === "dictationAvailability") return dictationAvailability(params);
    if (method === "dictationDevices") return { devices: [] };
    if (method === "dictationStart") {
      if (dict.state === "recording" || dict.state === "finishing" || dict.active) {
        await handleDictation("dictationCancel", { immediate: true });
      }
      const available = await dictationAvailability(params);
      if (!available.available) {
        const reason = available.reason || "native_unavailable";
        throw coded(reason, reason === "no_recognizer"
          ? "Windows speech recognition has no installed language."
          : "Windows speech recognition has no recognizer for that language.");
      }
      dict.counter += 1;
      const sessionId = (Date.now() % 1_000_000) * 100 + (dict.counter % 100);
      const dir = path.join(os.tmpdir(), `openclaude-dictation-${process.pid}-${sessionId}`);
      fs.mkdirSync(dir, { recursive: true });
      dict.session = sessionId;
      dict.dir = dir;
      dict.linesSeen = 0; dict.committed = ""; dict.partial = ""; dict.error = null; dict.locale = available.locale;
      dict.state = "recording"; dict.rev += 1;
      const child = spawnImpl(file, ["speech-run", dir, available.locale || ""], { windowsHide: true, stdio: "ignore" });
      const sessionState = { id: sessionId, dir, child, stopTimer: null, cancelTimer: null };
      dict.child = child;
      dict.active = sessionState;
      child.on("error", (err) => {
        clearSessionTimers(sessionState);
        if (dict.active === sessionState) {
          dict.child = null;
          dict.dir = null;
          dict.active = null;
          if (dict.state === "recording" || dict.state === "finishing") {
            dict.state = "error";
            dict.error = String(err?.code || err?.message || "speech_failed");
            dict.partial = "";
            dict.rev += 1;
          }
        }
        removeDir(dir);
      });
      child.on("exit", (code) => {
        clearSessionTimers(sessionState);
        if (dict.active === sessionState) {
          pumpEvents({ finalFlush: true });
          dict.child = null;
          dict.dir = null;
          dict.active = null;
          if (dict.state === "recording") {
            dict.state = "error";
            dict.error = dict.error || (typeof code === "number" && code !== 0 ? `speech_exited_${code}` : "speech_exited");
            dict.partial = "";
            dict.rev += 1;
          } else if (dict.state === "finishing") {
            if (code === 0 || code === null) {
              dict.state = "idle";
            } else {
              dict.state = "error";
              dict.error = dict.error || `speech_exited_${code}`;
            }
            dict.partial = "";
            dict.rev += 1;
          }
        }
        removeDir(dir);
      });
      return { session: dict.session, locale: available.locale, engine: "sapi", rev: dict.rev };
    }
    if (method === "dictationDrain") { pumpEvents(); return snapshot(); }
    if (method === "dictationWait") {
      const after = Number.isFinite(params.afterRev) ? params.afterRev : 0;
      const timeout = Math.min(Math.max(Number(params.timeoutMs) || 250, 20), 5_000);
      const deadline = Date.now() + timeout;
      pumpEvents();
      while (dict.rev <= after && Date.now() < deadline && (dict.state === "recording" || dict.state === "finishing")) {
        await sleep(40);
        pumpEvents();
      }
      return snapshot();
    }
    if (method === "dictationStop") {
      const s = dict.active;
      if (dict.dir) { try { fs.writeFileSync(path.join(dict.dir, "control"), "stop"); } catch {} }
      if (dict.state === "recording") { dict.state = "finishing"; dict.rev += 1; }
      if (s && !s.stopTimer) {
        s.stopTimer = setTimeout(() => {
          s.stopTimer = null;
          terminateChild(s.child);
          if (dict.active === s) {
            pumpEvents({ finalFlush: true });
            dict.child = null;
            dict.dir = null;
            dict.active = null;
            if (dict.state === "recording" || dict.state === "finishing") {
              dict.state = "idle";
              dict.partial = "";
              dict.rev += 1;
            }
          }
          removeDir(s.dir);
        }, stopTimeoutMs);
        s.stopTimer.unref?.();
      }
      return { stopped: true };
    }
    if (method === "dictationCancel") {
      const s = dict.active;
      const dir = s?.dir ?? dict.dir;
      const child = s?.child ?? dict.child;
      if (dir) {
        try { fs.writeFileSync(path.join(dir, "control"), "cancel"); } catch {}
      }
      pumpEvents();
      if (s) clearSessionTimers(s);
      dict.child = null;
      dict.dir = null;
      dict.active = null;
      dict.state = "idle";
      dict.partial = "";
      dict.rev += 1;
      if (params?.immediate === true) {
        terminateChild(child);
        removeDir(dir);
      } else if (!child || child.exitCode !== null || child.killed) {
        removeDir(dir);
      } else {
        const timer = setTimeout(() => {
          if (s) s.cancelTimer = null;
          terminateChild(child);
          removeDir(dir);
        }, cancelGraceMs);
        timer.unref?.();
        if (s) s.cancelTimer = timer;
      }
      return { cancelled: true };
    }
    throw coded("unknown_method", `Unknown dictation method: ${method}`);
  }

  /** The computer_use.node call contract: async (method, paramsJson) → JSON envelope string. */
  async function call(method, paramsJson) {
    const params = typeof paramsJson === "string" ? JSON.parse(paramsJson || "{}") : (paramsJson ?? {});
    if (typeof method === "string" && method.startsWith("dictation")) {
      try { return JSON.stringify({ ok: true, result: await handleDictation(method, params) }); }
      catch (error) { return JSON.stringify({ ok: false, error: { code: error?.code || "internal", message: error?.message || String(error) } }); }
    }
    const args = argsFor(method, params);
    if (!args) return JSON.stringify({ ok: false, error: { code: "unsupported_method", message: `win-host has no Windows equivalent for ${method} yet.` } });
    try {
      let result = await run(args);
      if (method === "probe") {
        result = {
          ...result,
          secureInput: false,
          screenLocked: false,
          userActivelyTyping: false,
          accessibility: false,
          axTrusted: false,
          screenCapture: false,
          computerUseSupported: false,
          capabilities: {
            dictation: true,
            windows: true,
            displays: true,
            focus: true,
            pointer: true,
            keyboard: true,
            accessibility: false,
            screenCapture: false,
            apps: false,
          },
        };
      }
      if (method === "listWindows") {
        result = Array.isArray(result) ? result : (result?.windows ?? []);
        if (params.bundleId) {
          const wanted = String(params.bundleId).toLowerCase();
          result = result.filter((row) => String(row.bundleId || row.app || "").toLowerCase() === wanted);
        }
      }
      return JSON.stringify({ ok: true, result });
    } catch (error) {
      return JSON.stringify({ ok: false, error: { code: error?.code || "internal", message: error?.message || String(error) } });
    }
  }
  return { file, available: isAvailable, call, run, runSync, holdAwake };
}

module.exports = { createWinHost, argsFor, unpacked, findExe, EXE, CANDIDATES };
