// W7 regression tests: Windows win-host Rust build/CRT, DPI/Win32/input parsing, dictation lifecycle & BOM/JSONL
// buffering, Windows mic-denied IPC codes, Computer Use honest gating & schema normalization, Windows tray left-click,
// and Windows Quick Entry global shortcut registration.
import test from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const appDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const { createWinHost, argsFor } = require("../electron/win-host.cjs");
const { createDictation } = require("../electron/dictation.cjs");
const { createMenuBar } = require("../electron/menu-bar.cjs");
const { createVoiceHotkeys, WINDOWS_DEFAULT_QUICK_ENTRY_ACCELERATORS } = require("../electron/voice-hotkeys.cjs");
const { createNative, normalizeWinHostResult } = require("../electron/computer-use/native.cjs");
const { createComputerUse } = require("../electron/computer-use/service.cjs");
const { actionGate } = require("../electron/computer-use/guards.cjs");
const { createGrants, tierFor, validBundleId } = require("../electron/computer-use/grants.cjs");
const { pasteChordFor } = require("../electron/computer-use/clipboard.cjs");
const { createAppResolver } = require("../electron/computer-use/apps.cjs");

import {
  resolveTarget,
  cargoArgs,
  outputExePath,
  isPeBinary,
  gnuLinkerFor,
  checkToolchain,
  buildWinHost,
} from "../native/win-host/build.mjs";

function makeFakeChild(pid = 9001) {
  const child = new EventEmitter();
  child.pid = pid;
  child.exitCode = null;
  child.killed = false;
  child.stdin = { ended: false, end() { this.ended = true; } };
  child.kill = () => { child.killed = true; };
  return child;
}

// --- R1:D2-01 + R2:31: JSONL partial-flush buffering, partial hypotheses, quotes/backslashes ---

test("R2:31: pumpEvents waits for trailing newline before parsing partial-flush JSONL lines and keeps quotes/backslashes", async () => {
  let spawnedDir = null;
  const child = makeFakeChild(4101);
  const execFileImpl = (_file, args, _opts, done) => {
    if (args[0] === "speech-availability") {
      done(null, JSON.stringify({ ok: true, result: { locales: ["en-US", "zh-CN"] } }), "");
      return;
    }
    done(null, JSON.stringify({ ok: true, result: {} }), "");
  };
  const spawnImpl = (_file, args) => {
    spawnedDir = args[1];
    return child;
  };
  const host = createWinHost({
    file: "win-host.exe",
    platform: "win32",
    existsSync: () => true,
    execFileImpl,
    spawnImpl,
    killTreeImpl: () => true,
  });

  const started = JSON.parse(await host.call("dictationStart", { locale: "en-US" }));
  assert.equal(started.ok, true);
  assert.ok(spawnedDir && fs.existsSync(spawnedDir));
  const eventsPath = path.join(spawnedDir, "events.jsonl");

  // Simulate a partial line flush (no trailing newline yet).
  fs.writeFileSync(eventsPath, '{"kind":"final","text":"say \\"hello');
  const mid = JSON.parse(await host.call("dictationDrain", {})).result;
  assert.equal(mid.committed, "", "incomplete line must not be consumed or skipped");
  assert.equal(mid.state, "recording");

  // Finish flushing the line with newline and a partial hypothesis following it.
  fs.appendFileSync(eventsPath, '\\" C:\\\\temp"}\n{"kind":"partial","text":"next words"}\n');
  const after = JSON.parse(await host.call("dictationDrain", {})).result;
  assert.equal(after.committed, 'say "hello" C:\\temp');
  assert.equal(after.partial, "next words");
  assert.equal(after.text, 'say "hello" C:\\temp next words');

  // Clean shutdown: child writes idle and exits -> temp dir is deleted.
  fs.appendFileSync(eventsPath, '{"kind":"idle"}\n');
  child.exitCode = 0;
  child.emit("exit", 0, null);
  const done = JSON.parse(await host.call("dictationDrain", {})).result;
  assert.equal(done.state, "idle");
  assert.equal(done.committed, 'say "hello" C:\\temp');
  assert.equal(fs.existsSync(spawnedDir), false, "temp dictation dir must be deleted after exit");
});

// --- R1:D2-02: dictation lifecycle (unexpected exit, hung stop, cancel tree kill, dispose on win32) ---

test("R1:D2-02: unexpected win-host speech-run exit unwedges recording state and cleans up temp dir", async () => {
  let spawnedDir = null;
  const child = makeFakeChild(4201);
  const host = createWinHost({
    file: "win-host.exe",
    platform: "win32",
    existsSync: () => true,
    execFileImpl: (_f, _a, _o, done) => done(null, JSON.stringify({ ok: true, result: { locales: ["en-US"] } }), ""),
    spawnImpl: (_f, args) => { spawnedDir = args[1]; return child; },
    killTreeImpl: () => true,
  });

  await host.call("dictationStart", { locale: "en-US" });
  assert.ok(fs.existsSync(spawnedDir));
  child.exitCode = 1;
  child.emit("exit", 1, null);

  const drained = JSON.parse(await host.call("dictationDrain", {})).result;
  assert.equal(drained.state, "error");
  assert.match(drained.error, /speech_exited_1/);
  assert.equal(fs.existsSync(spawnedDir), false, "temp dir deleted on unexpected exit");
});

test("R1:D2-02: hung dictationStop and dictationCancel terminate the process tree and delete temp dir", async () => {
  const dirs = [];
  const killed = [];
  const children = [];
  const host = createWinHost({
    file: "win-host.exe",
    platform: "win32",
    existsSync: () => true,
    execFileImpl: (_f, _a, _o, done) => done(null, JSON.stringify({ ok: true, result: { locales: ["en-US"] } }), ""),
    spawnImpl: (_f, args) => {
      dirs.push(args[1]);
      const c = makeFakeChild(4300 + children.length);
      children.push(c);
      return c;
    },
    killTreeImpl: (pid, signal, opts) => { killed.push({ pid, signal, platform: opts.platform }); return true; },
    stopTimeoutMs: 40,
    cancelGraceMs: 40,
  });

  // 1) Hung stop -> stopTimeoutMs fires, kills tree, transitions to idle, cleans dir.
  await host.call("dictationStart", { locale: "en-US" });
  await host.call("dictationStop", {});
  assert.equal(JSON.parse(await host.call("dictationDrain", {})).result.state, "finishing");
  await new Promise((r) => setTimeout(r, 90));
  const afterStop = JSON.parse(await host.call("dictationDrain", {})).result;
  assert.equal(afterStop.state, "idle");
  assert.equal(killed[0].pid, 4300);
  assert.equal(killed[0].platform, "win32");
  assert.equal(fs.existsSync(dirs[0]), false);

  // 2) Cancel with immediate: true -> kills tree and deletes dir synchronously.
  await host.call("dictationStart", { locale: "en-US" });
  await host.call("dictationCancel", { immediate: true });
  assert.equal(killed[1].pid, 4301);
  assert.equal(fs.existsSync(dirs[1]), false);
});

test("R1:D2-02: dictation.cjs dispose() cancels active Windows dictation immediately", async () => {
  const calls = [];
  const native = {
    async call(method, params) {
      calls.push({ method, params });
      if (method === "dictationStart") return { session: 5, locale: "en-US", engine: "sapi", rev: 1 };
      if (method === "dictationWait") return new Promise(() => {}); // pending
      return { cancelled: true };
    },
  };
  const service = createDictation({
    native,
    systemPreferences: { getMediaAccessStatus: () => "granted" },
    platform: "win32",
  });
  await service.call({ op: "start", locale: "en-US" });
  service.dispose();
  const cancelCall = calls.find((c) => c.method === "dictationCancel");
  assert.ok(cancelCall, "dispose() must cancel active session on win32");
  assert.deepEqual(cancelCall.params, { immediate: true });
});

// --- R1:D2-08: Windows microphone-denied check & IPC error code preservation ---

test("R1:D2-08: dictation.cjs refuses denied/restricted microphone on Windows and preserves error code in message for IPC", async () => {
  const nativeCalls = [];
  const native = {
    async call(method, params) {
      nativeCalls.push({ method, params });
      if (method === "dictationStart") {
        const err = new Error("Windows speech recognition has no recognizer for that language.");
        err.code = "unsupported_locale";
        throw err;
      }
      return {};
    },
  };

  for (const status of ["denied", "restricted"]) {
    const svc = createDictation({
      native,
      systemPreferences: { getMediaAccessStatus: () => status },
      platform: "win32",
    });
    await assert.rejects(
      svc.call({ op: "start", locale: "en-US" }),
      (error) => error.code === "microphone_denied" && /\bmicrophone_denied\b/.test(error.message),
      `expected microphone_denied error code + IPC-safe message when status=${status}`,
    );
  }
  assert.equal(nativeCalls.length, 0, "must not spawn win-host when microphone is denied/restricted on Windows");

  // Native error codes from dictationStart also carry [code] in error.message across IPC.
  const grantedSvc = createDictation({
    native,
    systemPreferences: { getMediaAccessStatus: () => "granted" },
    platform: "win32",
  });
  await assert.rejects(
    grantedSvc.call({ op: "start", locale: "fr-FR" }),
    (error) => error.code === "unsupported_locale" && /\bunsupported_locale\b/.test(error.message),
  );
});

// --- R1:D2-03: Windows Computer Use honest capability gating & schema compatibility ---

test("R1:D2-03: Windows Computer Use probe reports unsupported honestly and normalizes implemented schemas", async () => {
  const seenArgs = [];
  const replies = {
    ping: { platform: "win32", version: "0.1.0" },
    "list-windows": {
      windows: [{ windowId: 101, id: 101, pid: 55, app: "Notepad", bundleId: "Notepad", title: "Doc", x: 10, y: 20, width: 800, height: 600, visible: true, minimized: false, onScreen: true }],
    },
    displays: {
      displays: [{ id: 1, device: "\\\\.\\DISPLAY1", x: 0, y: 0, width: 2560, height: 1440, primary: true, scale: 1.5 }],
    },
    focus: { focused: 101 },
    click: { x: 120, y: 240, button: "left", count: 1 },
    drag: { from: [10, 20], to: [30, 40] },
    key: { sent: "ctrl+a" },
  };
  const host = createWinHost({
    file: "win-host.exe",
    platform: "win32",
    existsSync: () => true,
    execFileImpl: (_f, args, _o, done) => {
      seenArgs.push(args);
      done(null, JSON.stringify({ ok: true, result: replies[args[0]] ?? {} }), "");
    },
  });

  // argsFor supports service.cjs parameter shapes as well as direct shapes, and never passes "undefined".
  assert.equal(argsFor("focusWindow", {}), null);
  assert.deepEqual(argsFor("focusWindow", { windowId: 101 }), ["focus", "101"]);
  assert.deepEqual(argsFor("rawClick", { screenPt: { x: 120, y: 240 }, button: "left", count: 1 }), ["click", "120", "240", "left", "1"]);
  assert.deepEqual(argsFor("drag", { points: [{ screenPt: { x: 10, y: 20 } }, { screenPt: { x: 30, y: 40 } }] }), ["drag", "10", "20", "30", "40"]);
  assert.deepEqual(argsFor("rawKey", { combo: "ctrl+a" }), ["key", "ctrl+a"]);

  const native = createNative({ platform: "win32", winHost: host });
  const probe = await native.call("probe");
  assert.equal(probe.axTrusted, false);
  assert.equal(probe.screenCapture, false);
  assert.equal(probe.accessibility, false);
  assert.equal(probe.computerUseSupported, false);
  assert.equal(actionGate(probe, "left_click"), "unsupported_platform");

  // FIXREV-33: service.cjs computer-use:probe returns ok:true with honest unsupported metadata when win-host.exe answers
  // (so Settings UI does not falsely tell the user win-host.exe is missing), while missing win-host.exe still returns native_unavailable.
  const service = createComputerUse({ native, platform: "win32", log: { info() {}, warn() {}, debug() {} } });
  const ipcProbe = await service.call("computer-use:probe", {});
  assert.equal(ipcProbe.ok, true);
  assert.equal(ipcProbe.result.computerUseSupported, false);
  assert.equal(ipcProbe.result.axTrusted, false);
  assert.equal(ipcProbe.result.screenCapture, false);
  assert.equal(ipcProbe.result.reasonCode, "unsupported_platform");

  const missingHost = createWinHost({ file: "missing-win-host.exe", platform: "win32", existsSync: () => false });
  const missingNative = createNative({ platform: "win32", winHost: missingHost });
  const missingService = createComputerUse({ native: missingNative, platform: "win32", log: { info() {}, warn() {}, debug() {} } });
  const missingProbe = await missingService.call("computer-use:probe", {});
  assert.equal(missingProbe.ok, false);
  assert.equal(missingProbe.error.code, "native_unavailable");

  // Implemented native mappings return service.cjs-compatible schemas.
  const listed = await native.call("listWindows", { bundleId: "Notepad" });
  assert.ok(Array.isArray(listed.windows));
  assert.equal(listed.windows[0].window_id, 101);
  assert.deepEqual(listed.windows[0].bounds, { x: 10, y: 20, width: 800, height: 600 });
  assert.equal(listed.windows[0].is_minimized, false);

  const displays = await native.call("listDisplays");
  assert.equal(displays.displays[0].displayId, 1);
  assert.deepEqual(displays.displays[0].bounds, { x: 0, y: 0, width: 2560, height: 1440 });
  assert.equal(displays.displays[0].isMain, true);
  assert.equal(displays.displays[0].scaleFactor, 1.5);
  // FIXREV-32: win-host reports physical pixels under PMv2 — never double-scale pixelWidth/pixelHeight.
  assert.equal(displays.displays[0].pixelWidth, 2560);
  assert.equal(displays.displays[0].pixelHeight, 1440);

  const focused = await native.call("focusWindow", { windowId: 101 });
  assert.equal(focused.outcome, "ok");
  // FIXREV-31: focused must remain boolean true (not overwritten by numeric HWND 101).
  assert.strictEqual(focused.focused, true);
  assert.equal(focused.window_id, 101);
  const clicked = normalizeWinHostResult("rawClick", { delivered: 99, outcome: "raw", x: 1, y: 2 });
  assert.strictEqual(clicked.outcome, "ok");
  assert.strictEqual(clicked.delivered, true);

  // apps.cjs converts unsupported_method into unsupported_platform on win32.
  const apps = createAppResolver({
    platform: "win32",
    enumerate: async () => { throw Object.assign(new Error("win-host has no Windows equivalent for listApps yet."), { code: "unsupported_method" }); },
  });
  await assert.rejects(apps.list(), (err) => err.code === "unsupported_platform");

  // grants.cjs tiers & validation for Windows process names, preserving macOS strictness.
  assert.equal(tierFor("chrome"), "read");
  assert.equal(tierFor("msedge.exe"), "read");
  assert.equal(tierFor("WindowsTerminal"), "click");
  assert.equal(tierFor("Code - Insiders"), "click");
  assert.equal(tierFor("sublime_text"), "click");
  assert.equal(tierFor("Notepad"), "full");
  assert.equal(validBundleId("Code - Insiders", "win32"), true);
  assert.equal(validBundleId("sublime_text", "win32"), true);
  assert.equal(validBundleId("not a bundle id", "darwin"), false);
  const winGrants = createGrants({ platform: "win32" });
  assert.deepEqual(winGrants.grant(["chrome", "Code - Insiders", "Notepad"]).map((g) => [g.bundleId, g.tier]), [
    ["chrome", "read"],
    ["Code - Insiders", "click"],
    ["Notepad", "full"],
  ]);

  // clipboard.cjs paste chord uses ctrl+v on Windows and cmd+v on macOS.
  assert.deepEqual(pasteChordFor("win32"), { modifiers: ["ctrl"], keys: ["v"] });
  assert.deepEqual(pasteChordFor("darwin"), { modifiers: ["cmd"], keys: ["v"] });
});

test("FIXREV-34: Windows createGrants and service.cjs compare refuse (selfBundleIds), denied, and app keys case-insensitively", async () => {
  const deniedList = ["chrome", "MsEdge.exe"];
  const grants = createGrants({
    refuse: ["openclaude desktop"],
    denied: () => deniedList,
    platform: "win32",
  });
  const granted = grants.grant(["OpenClaude Desktop", "OpenClaude Desktop.exe", "Chrome", "msedge", "Notepad"]);
  assert.deepEqual(granted.map((g) => g.bundleId), ["Notepad"]);
  assert.equal(grants.has("OpenClaude Desktop"), false);
  assert.equal(grants.has("Chrome"), false);
  assert.equal(grants.denies("Chrome"), true);
  assert.equal(grants.denies("msedge"), true);
  assert.equal(grants.has("notepad"), true);
  assert.equal(grants.has("NOTEPAD.EXE"), true);
  assert.equal(grants.tierOf("notepad"), "full");
  assert.equal(grants.revoke("notepad.exe"), true);
  assert.equal(grants.has("Notepad"), false);

  // macOS stays strictly case-sensitive.
  const macGrants = createGrants({
    refuse: ["com.example.Self"],
    denied: () => ["com.google.Chrome"],
    platform: "darwin",
  });
  assert.deepEqual(macGrants.grant(["com.example.Self", "com.google.Chrome", "com.apple.Notes"]).map((g) => g.bundleId), ["com.apple.Notes"]);
  assert.equal(macGrants.has("com.apple.notes"), false);
  assert.equal(macGrants.has("com.apple.Notes"), true);

  // service.cjs selfBundleIds checks (isSelfApp, frontmostTierGate, hitTest) match case-insensitively on win32.
  const fakeNative = {
    async call(method) {
      if (method === "frontmostApp") return { bundleId: "OpenClaude Desktop", pid: 42 };
      if (method === "pointOwner") return { owner: { bundleId: "OpenClaude Desktop", ownerName: "OpenClaude Desktop", layer: 0 } };
      return {};
    },
  };
  const service = createComputerUse({
    native: fakeNative,
    selfBundleIds: ["openclaude desktop"],
    platform: "win32",
    log: { info() {}, warn() {}, debug() {} },
  });
  assert.equal(service.isSelfApp("OpenClaude Desktop"), true);
  assert.equal(service.isSelfApp("OPENCLAUDE DESKTOP.EXE"), true);
  const frontGate = await service.frontmostTierGate("s1", "type");
  assert.equal(frontGate.reasonCode, "self_frontmost");
  const hit = await service.hitTest("s1", { x: 10, y: 10 }, "left_click");
  assert.equal(hit.reasonCode, "hit_test_self_intercept");
});

// --- R1:D2-05 + R3:05: build.mjs cross-target selection, static CRT config, PE check, holdAwake exit ---

test("R1:D2-05 + R3:05: win-host build.mjs selects explicit Windows targets, validates toolchain/PE, and .cargo/config.toml sets +crt-static", () => {
  assert.equal(resolveTarget({ platform: "darwin", env: {} }), "x86_64-pc-windows-gnu");
  assert.equal(resolveTarget({ platform: "linux", env: {} }), "x86_64-pc-windows-gnu");
  assert.equal(resolveTarget({ platform: "darwin", env: { WIN_HOST_ARCH: "arm64" } }), "aarch64-pc-windows-gnullvm");
  assert.equal(resolveTarget({ platform: "linux", env: { WIN_HOST_ARCH: "arm64" } }), "aarch64-pc-windows-gnullvm");
  assert.equal(resolveTarget({ platform: "win32", env: {} }), "x86_64-pc-windows-msvc");
  assert.equal(resolveTarget({ platform: "win32", env: { WIN_HOST_ARCH: "arm64" } }), "aarch64-pc-windows-msvc");
  assert.equal(resolveTarget({ platform: "darwin", env: { WIN_HOST_TARGET: "x86_64-pc-windows-msvc" } }), "x86_64-pc-windows-msvc");
  assert.equal(resolveTarget({ platform: "darwin", env: { WIN_HOST_TARGET: "aarch64-pc-windows-gnullvm" } }), "aarch64-pc-windows-gnullvm");
  assert.throws(() => resolveTarget({ platform: "darwin", env: { WIN_HOST_TARGET: "aarch64-pc-windows-gnu" } }), /Windows Rust target triple/);
  assert.throws(() => resolveTarget({ platform: "darwin", env: { WIN_HOST_TARGET: "aarch64-apple-darwin" } }), /Windows Rust target triple/);

  assert.equal(gnuLinkerFor("x86_64-pc-windows-gnu"), "x86_64-w64-mingw32-gcc");
  assert.equal(gnuLinkerFor("aarch64-pc-windows-gnullvm"), "aarch64-w64-mingw32-clang");
  assert.equal(gnuLinkerFor("aarch64-pc-windows-gnu"), null);

  const args = cargoArgs({ root: "/repo/win-host", target: "x86_64-pc-windows-gnu" });
  assert.deepEqual(args, ["build", "--release", "--target", "x86_64-pc-windows-gnu", "--manifest-path", path.join("/repo/win-host", "Cargo.toml")]);
  assert.equal(outputExePath({ root: "/repo/win-host", target: "x86_64-pc-windows-gnu" }), path.join("/repo/win-host", "target", "x86_64-pc-windows-gnu", "release", "win-host.exe"));

  assert.equal(isPeBinary("win-host.exe", () => Buffer.from([0x4d, 0x5a, 0x90, 0x00])), true);
  assert.equal(isPeBinary("win-host", () => Buffer.from([0xcf, 0xfa, 0xed, 0xfe])), false, "Mach-O binary must be rejected");

  assert.throws(
    () => checkToolchain({
      target: "x86_64-pc-windows-gnu",
      platform: "darwin",
      env: {},
      exec: () => "aarch64-apple-darwin\n",
    }),
    /rustup target add x86_64-pc-windows-gnu/,
  );

  assert.throws(
    () => checkToolchain({
      target: "x86_64-pc-windows-gnu",
      platform: "darwin",
      env: {},
      exec: (cmd) => {
        if (cmd === "rustup") return "aarch64-apple-darwin\nx86_64-pc-windows-gnu\n";
        throw new Error("ENOENT");
      },
    }),
    /mingw-w64/,
  );

  assert.throws(
    () => checkToolchain({
      target: "aarch64-pc-windows-gnullvm",
      platform: "darwin",
      env: {},
      exec: (cmd) => {
        if (cmd === "rustup") return "aarch64-apple-darwin\naarch64-pc-windows-gnullvm\n";
        throw new Error("ENOENT");
      },
    }),
    /aarch64-w64-mingw32-clang[\s\S]*llvm-mingw/,
  );

  // buildWinHost supplies +crt-static via Cargo env var for gnullvm cross-builds.
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "winhost-build-"));
  try {
    let seenCargoEnv = null;
    const dest = buildWinHost({
      root: tmpRoot,
      platform: "darwin",
      env: { WIN_HOST_ARCH: "arm64" },
      exec: (cmd, _args, opts) => {
        if (cmd === "rustup") return "aarch64-pc-windows-gnullvm\n";
        if (cmd === "aarch64-w64-mingw32-clang") return "clang 19.0\n";
        if (cmd === "cargo") {
          seenCargoEnv = opts.env;
          const outFile = outputExePath({ root: tmpRoot, target: "aarch64-pc-windows-gnullvm" });
          fs.mkdirSync(path.dirname(outFile), { recursive: true });
          fs.writeFileSync(outFile, Buffer.from([0x4d, 0x5a, 0x90, 0x00]));
          return "";
        }
        throw new Error(`unexpected command ${cmd}`);
      },
    });
    assert.equal(seenCargoEnv.CARGO_TARGET_AARCH64_PC_WINDOWS_GNULLVM_RUSTFLAGS, "-C target-feature=+crt-static");
    assert.equal(fs.existsSync(dest), true);
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }

  const cargoConfig = fs.readFileSync(path.join(appDir, "native", "win-host", ".cargo", "config.toml"), "utf8");
  assert.match(cargoConfig, /\[target\.x86_64-pc-windows-msvc\][\s\S]*?\+crt-static/);
  assert.match(cargoConfig, /\[target\.aarch64-pc-windows-msvc\][\s\S]*?\+crt-static/);
  assert.match(cargoConfig, /\[target\.x86_64-pc-windows-gnu\][\s\S]*?\+crt-static/);
});

test("R3:05: holdAwake reflects early win-host exit (e.g. STATUS_DLL_NOT_FOUND) instead of staying active=true", () => {
  const child = makeFakeChild(5101);
  const host = createWinHost({
    file: "win-host.exe",
    platform: "win32",
    existsSync: () => true,
    spawnImpl: () => child,
  });
  const handle = host.holdAwake({ display: true });
  assert.equal(handle.active, true);
  child.exitCode = 0xc0000135;
  child.emit("exit", 0xc0000135, null);
  assert.equal(handle.active, false);
});

// --- R1:D2-06: Windows system tray left-click restores hidden main window ---

test("R1:D2-06: Windows tray left-click restores main window via showMain even when quickEntry callback is wired", async () => {
  const trays = [];
  class FakeTray extends EventEmitter {
    constructor(image) { super(); this.image = image; trays.push(this); }
    setToolTip() {}
    isDestroyed() { return false; }
    destroy() {}
  }
  let winShown = 0;
  let winQeToggled = 0;
  const winBar = createMenuBar({
    Tray: FakeTray,
    Menu: {},
    nativeImage: { createFromPath: (p) => ({ p }) },
    app: { name: "OpenClaude Desktop" },
    iconPath: "C:\\app\\TrayIconWin.ico",
    menuModel: {},
    getWindow: () => null,
    getEnabled: () => true,
    getAccount: () => null,
    getClient: () => null,
    quickEntry: () => { winQeToggled += 1; return true; },
    platform: "win32",
    showMain: () => { winShown += 1; },
  });
  winBar.update();
  trays[0].emit("click");
  await new Promise((r) => setImmediate(r));
  assert.equal(winShown, 1, "Windows left click must call showMain");
  assert.equal(winQeToggled, 0, "Windows left click must NOT toggle Quick Entry");

  // macOS behavior preserved: left click still toggles Quick Entry when present.
  let macQeToggled = 0;
  const macBar = createMenuBar({
    Tray: FakeTray,
    Menu: {},
    nativeImage: { createFromPath: (p) => ({ p }) },
    app: { name: "OpenClaude Desktop" },
    iconPath: "/icons/TrayIconTemplate.png",
    menuModel: {},
    getWindow: () => null,
    getEnabled: () => true,
    getAccount: () => null,
    getClient: () => null,
    quickEntry: () => { macQeToggled += 1; return true; },
    platform: "darwin",
  });
  macBar.update();
  trays[1].emit("click");
  await new Promise((r) => setImmediate(r));
  assert.equal(macQeToggled, 1);
});

// --- R1:D2-07: Windows Quick Entry globalShortcut default & fallback ---

test("R1:D2-07: voice-hotkeys registers Windows-safe globalShortcut for default Quick Entry and falls back cleanly", async () => {
  const registered = new Map();
  const unregistered = [];
  let config = { quickEntryShortcut: "double-tap-option" };
  let toggled = 0;
  let blockFirst = false;

  const globalShortcut = {
    register(accel, cb) {
      if (blockFirst && accel === WINDOWS_DEFAULT_QUICK_ENTRY_ACCELERATORS[0]) return false;
      registered.set(accel, cb);
      return true;
    },
    unregister(accel) {
      registered.delete(accel);
      unregistered.push(accel);
    },
  };

  let nativeCalls = [];
  const hotkeys = createVoiceHotkeys({
    globalShortcut,
    BaseWindow: { getFocusedWindow: () => null },
    webContents: { getFocusedWebContents: () => null },
    getConfig: () => config,
    getNative: () => ({ call: async (m, p) => { nativeCalls.push([m, p]); return {}; } }),
    getDictation: () => null,
    getQuickEntry: () => null,
    hud: { show() {}, update() {}, hide() {}, dispose() {} },
    onToggleQuickEntry: () => { toggled += 1; },
    platform: "win32",
    log: { warn() {} },
  });

  await hotkeys.sync();
  assert.equal(hotkeys.status().quickEntryAccelerator, "Ctrl+Alt+Space");
  assert.equal(hotkeys.status().nativeTapSupported, false);
  assert.equal(nativeCalls.length, 0, "must not call macOS hotkeyMonitorConfigure on win32");
  registered.get("Ctrl+Alt+Space")();
  assert.equal(toggled, 1);

  // Turning off unregisters the Windows shortcut.
  config = { quickEntryShortcut: "off" };
  await hotkeys.sync();
  assert.equal(hotkeys.status().quickEntryAccelerator, null);
  assert.ok(unregistered.includes("Ctrl+Alt+Space"));

  // If Ctrl+Alt+Space is claimed by another app, falls back to Alt+Shift+Space.
  blockFirst = true;
  config = {};
  await hotkeys.sync();
  assert.equal(hotkeys.status().quickEntryAccelerator, "Alt+Shift+Space");

  // Custom accelerator works directly on Windows too.
  config = { quickEntryShortcut: { accelerator: "Ctrl+Shift+Space" } };
  await hotkeys.sync();
  assert.equal(hotkeys.status().quickEntryAccelerator, "Ctrl+Shift+Space");

  hotkeys.dispose();
});

// --- R1:D2-04 + R1:D2-09 + R1:D2-10: verify Rust Win32 invariants in source ---

test("R1:D2-04 + R1:D2-09 + R1:D2-10: win-host Rust sources include DPI awareness, cloaked filter, PrintWindow, IsIconic, Job Object", () => {
  const mainRs = fs.readFileSync(path.join(appDir, "native", "win-host", "src", "main.rs"), "utf8");
  const winRs = fs.readFileSync(path.join(appDir, "native", "win-host", "src", "win.rs"), "utf8");

  assert.match(mainRs, /win::enable_dpi_awareness\(\)/);
  assert.match(mainRs, /fn parse_coord\(/);
  assert.match(winRs, /SetProcessDpiAwarenessContext/);
  assert.match(winRs, /GetDpiForMonitor/);
  assert.match(winRs, /DWMWA_CLOAKED:\s*u32\s*=\s*14/);
  assert.match(winRs, /IsIconic\(h\)\s*!=\s*0/);
  assert.match(winRs, /AttachThreadInput/);
  assert.match(winRs, /PrintWindow\(h,\s*mem,\s*PW_RENDERFULLCONTENT\)/);
  assert.match(winRs, /KEYEVENTF_EXTENDEDKEY/);
  assert.match(winRs, /VkKeyScanW/);
  assert.match(winRs, /JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE/);
  // FIXREV-30: Console::OutputEncoding must be wrapped in try/catch in both speech_script_bytes and speech_availability.
  assert.match(winRs, /try \{\{ \[Console\]::OutputEncoding = New-Object System\.Text\.UTF8Encoding\(\$false\) \}\} catch \{\{\}\}/);
  assert.match(winRs, /try \{ \[Console\]::OutputEncoding = New-Object System\.Text\.UTF8Encoding\(\$false\) \} catch \{\}; \$OutputEncoding = New-Object System\.Text\.UTF8Encoding\(\$false\);/);
});
