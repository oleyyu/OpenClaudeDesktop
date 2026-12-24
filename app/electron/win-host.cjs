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
    case "focusWindow": return ["focus", String(params.windowId)];
    case "cursorMove": return ["set-cursor", String(params.x), String(params.y)];
    case "rawType": return ["type", String(params.text ?? "")];
    case "rawKey": return ["key", String(params.key ?? params.chord ?? "")];
    case "rawClick": return ["click", String(params.x ?? 0), String(params.y ?? 0), String(params.button ?? "left"), String(params.count ?? 1)];
    case "scroll": return ["scroll", String(params.x ?? 0), String(params.y ?? 0), String(params.deltaY ?? params.dy ?? 0)];
    case "drag": {
      const from = params.from ?? params.start ?? {};
      const to = params.to ?? params.end ?? {};
      return ["drag", String(from.x ?? params.x1 ?? 0), String(from.y ?? params.y1 ?? 0), String(to.x ?? params.x2 ?? 0), String(to.y ?? params.y2 ?? 0)];
    }
    default: return null;
  }
}

function createWinHost({ file = findExe(), execFileImpl = execFile, existsSync = fs.existsSync, platform = process.platform } = {}) {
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
    const child = spawn(file, ["wake", "on", ...(display ? ["display"] : [])], { windowsHide: true, stdio: ["pipe", "ignore", "ignore"] });
    child.on("error", () => {});
    return { active: true, stop() { try { child.stdin.end(); } catch {} try { child.kill(); } catch {} } };
  }
  // --- Dictation (Windows speech recognition, win-host speech-run + System.Speech). One session at a time; the Rust
  // helper writes events (final phrases, idle, error) to <dir>/events.jsonl and stops when <dir>/control appears.
  const dict = { session: null, dir: null, child: null, linesSeen: 0, rev: 0, state: "idle", committed: "", partial: "", error: null, locale: null, counter: 0 };
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const snapshot = () => ({ state: dict.state, session: dict.session, rev: dict.rev, engine: "sapi",
    text: [dict.committed, dict.partial].filter(Boolean).join(" "), committed: dict.committed, partial: dict.partial, level: 0,
    ...(dict.error ? { error: dict.error } : {}) });
  function pumpEvents() {
    if (!dict.dir) return;
    let raw = "";
    try { raw = fs.readFileSync(path.join(dict.dir, "events.jsonl"), "utf8"); } catch { return; }
    raw = raw.replace(/\uFEFF/g, ""); // PowerShell 5.1 Add-Content -Encoding UTF8 writes a byte order mark
    const lines = raw.split(/\r?\n/).filter((line) => line.trim());
    if (lines.length < dict.linesSeen) dict.linesSeen = 0;
    for (let i = dict.linesSeen; i < lines.length; i++) {
      let event = null;
      try { event = JSON.parse(lines[i]); } catch { continue; }
      if (event?.kind === "final" && typeof event.text === "string" && event.text) {
        dict.committed = [dict.committed, event.text].filter(Boolean).join(" ");
        dict.partial = "";
        dict.rev += 1;
      } else if (event?.kind === "idle") {
        if (dict.state === "recording" || dict.state === "finishing") dict.state = "idle";
        dict.rev += 1;
      } else if (event?.kind === "error") {
        dict.state = "error";
        dict.error = String(event.message || "speech_error");
        dict.rev += 1;
      }
    }
    dict.linesSeen = lines.length;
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
      if (dict.state === "recording" || dict.state === "finishing") await handleDictation("dictationCancel", {});
      const available = await dictationAvailability(params);
      if (!available.available) throw coded(available.reason || "native_unavailable", available.reason === "no_recognizer" ? "Windows speech recognition has no installed language." : "Windows speech recognition has no recognizer for that language.");
      dict.counter += 1;
      dict.session = (Date.now() % 1_000_000) * 100 + (dict.counter % 100);
      dict.dir = path.join(os.tmpdir(), `openclaude-dictation-${process.pid}-${dict.session}`);
      fs.mkdirSync(dict.dir, { recursive: true });
      dict.linesSeen = 0; dict.committed = ""; dict.partial = ""; dict.error = null; dict.locale = available.locale;
      dict.state = "recording"; dict.rev += 1;
      dict.child = spawn(file, ["speech-run", dict.dir, available.locale || ""], { windowsHide: true, stdio: "ignore" });
      dict.child.on("error", () => {});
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
      if (dict.dir) { try { fs.writeFileSync(path.join(dict.dir, "control"), "stop"); } catch {} }
      if (dict.state === "recording") { dict.state = "finishing"; dict.rev += 1; }
      return { stopped: true };
    }
    if (method === "dictationCancel") {
      const dir = dict.dir;
      if (dir) {
        try { fs.writeFileSync(path.join(dir, "control"), "cancel"); } catch {}
        // The helper (PowerShell) wakes from its loop on the control file, then the folder can go. Keep the control file
        // until then, or the helper would wait forever.
        setTimeout(() => { try { fs.rmSync(dir, { recursive: true, force: true }); } catch {} }, 15_000).unref?.();
      }
      pumpEvents();
      dict.state = "idle"; dict.rev += 1;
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
      if (method === "probe") result = { ...result, secureInput: false, screenLocked: false, userActivelyTyping: false, accessibility: true };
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
