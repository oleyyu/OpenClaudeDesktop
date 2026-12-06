// Computer use's backend choice (Settings › This computer › System › Computer use › Backend; config.computerUseBackend):
//   "openclaude"     (default; unset or unknown reads as it) — the built-in native module (native.cjs, computer_use.node)
//                    does everything, exactly as before this setting existed.
//   "agent-desktop"  — https://github.com/vercel-labs/agent-desktop (Apache-2.0, a separately installed CLI:
//                    `npm install -g agent-desktop` or `brew install agent-desktop`) delivers the input.
//
// The seam is native.call(method, params): service.cjs reaches the OS only through it, so createBackendNative wraps the
// built-in module and the model-facing tools, their grants, approval cards, full-screen takeover, glow, save-panel guard
// and screenshots stay what they are. With agent-desktop chosen:
//   • Observation, capture and the safety probes stay on the built-in module (PASSTHROUGH): screenshots keep the
//     granted-apps-only capture filter (agent-desktop's screenshot would show every app and the menu bar), and the
//     probes keep feeding the gates (secure input, screen lock, the user's own input, the frontmost app, hit tests).
//   • The screen-wide input goes to the agent-desktop CLI (HANDLERS): hidMove → mouse-move, hidClick → mouse-click,
//     hidDrag → drag, hidScroll → mouse-wheel (all --headed: they move the real cursor), hidKey → press,
//     hidType → find --state focused + type --stdin (agent-desktop types only into an element ref), openApp → launch.
//     Before each one the built-in module's posting-time gate is checked here (native GlobalInput.refusal(): secure
//     input, the user's input in the last 200 ms, the lock; for keys and text the approved frontmost pid as well).
//   • What agent-desktop can't do is refused, never done another way: the background app_* actions (Accessibility
//     presses, raw events to one window, AX scroll / key / type, window moves, menu presses), left_mouse_down (held
//     buttons fail closed there: hidMouseDown), hold_key (hidKeyHold), keys it has no name for (f13–f20, keypad, fn),
//     and any method this file doesn't know. The refusal is the coded error agent_desktop_unsupported.
//   • No agent-desktop on this computer → agent_desktop_missing, with the install commands; nothing falls back to the
//     built-in input.
//
// agent-desktop prints one JSON envelope per command on stdout ({version, ok, command, data} | {ok: false, error:
// {code, message, disposition}}). It runs as this app's child, so macOS checks Accessibility for this app (the
// responsible process), the grant the built-in computer use already needs.
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { spawn: nodeSpawn } = require("node:child_process");

const BACKENDS = Object.freeze(["openclaude", "agent-desktop"]);
const DEFAULT_BACKEND = "openclaude";
const INSTALL_HINT = "npm install -g agent-desktop (or brew install agent-desktop)";

/** The configured backend: "agent-desktop" only when chosen, else the built-in. */
function computerUseBackend(config) {
  return config?.computerUseBackend === "agent-desktop" ? "agent-desktop" : DEFAULT_BACKEND;
}
const validBackend = (value) => BACKENDS.includes(value);

function coded(code, message, details) {
  const error = new Error(message || code);
  error.code = code;
  if (details && typeof details === "object") error.details = details;
  return error;
}

// ── Finding and running the CLI ──────────────────────────────────────────────────────────────────────────────────────
/** Where a global npm / Homebrew / pnpm / bun install puts the command, besides PATH (a Finder launch has a short one). */
function extraDirs(home = os.homedir()) {
  return ["/opt/homebrew/bin", "/usr/local/bin", path.join(home, ".local/bin"), path.join(home, ".npm-global/bin"),
    path.join(home, ".bun/bin"), path.join(home, "Library/pnpm"), path.join(home, ".volta/bin"), path.join(home, ".yarn/bin")];
}
function isExecutable(file, access = fs.accessSync) {
  try { access(file, fs.constants.X_OK); return true; } catch { return false; }
}
/** The agent-desktop executable on PATH or in the usual install folders, or null. */
function findAgentDesktop({ pathValue = process.env.PATH, home = os.homedir(), access, platform = process.platform } = {}) {
  const name = platform === "win32" ? "agent-desktop.cmd" : "agent-desktop";
  const dirs = [...String(pathValue || "").split(platform === "win32" ? ";" : ":"), ...(platform === "win32" ? [] : extraDirs(home))];
  const seen = new Set();
  for (const dir of dirs) {
    if (!dir || seen.has(dir)) continue;
    seen.add(dir);
    const file = path.join(dir, name);
    if (isExecutable(file, access)) return file;
  }
  return null;
}

/**
 * Runs agent-desktop commands. env(): the environment to run it with (main.cjs: the login shell's PATH, so the npm
 * launcher finds node). Each run → the parsed envelope; a missing binary → agent_desktop_missing; a run that printed no
 * envelope → agent_desktop_failed. opId (optional) lets abort(opId) stop that run.
 */
function createAgentDesktopRunner({ env = async () => process.env, find = findAgentDesktop, spawn = nodeSpawn, timeoutMs = 15000, home } = {}) {
  const running = new Map();
  async function resolve() {
    const environment = await env();
    const file = find({ pathValue: environment?.PATH, ...(home ? { home } : {}) });
    return { file, environment };
  }
  async function run(args, { stdin, timeout = timeoutMs, opId } = {}) {
    const { file, environment } = await resolve();
    if (!file) throw coded("agent_desktop_missing", `agent-desktop isn't installed on this computer (it was not found on PATH, /opt/homebrew/bin or /usr/local/bin). Install it with ${INSTALL_HINT}, or switch Settings › Computer use › Backend back to OpenClaude.`);
    return new Promise((done, fail) => {
      let child;
      try { child = spawn(file, args, { env: environment, stdio: ["pipe", "pipe", "pipe"] }); }
      catch (error) { fail(coded("agent_desktop_failed", `agent-desktop couldn't be started: ${error?.message ?? error}`)); return; }
      let stdout = "", stderr = "", timedOut = false, settled = false;
      const timer = setTimeout(() => { timedOut = true; try { child.kill("SIGKILL"); } catch {} }, timeout);
      const entry = { child, aborted: false };
      if (opId !== undefined) running.set(opId, entry);
      const finish = (fn, value) => { if (settled) return; settled = true; clearTimeout(timer); if (opId !== undefined && running.get(opId) === entry) running.delete(opId); fn(value); };
      child.stdout?.on("data", (chunk) => { stdout += chunk; });
      child.stderr?.on("data", (chunk) => { stderr += chunk; });
      child.on("error", (error) => finish(fail, error?.code === "ENOENT"
        ? coded("agent_desktop_missing", `agent-desktop isn't installed on this computer (${file} could not be run). Install it with ${INSTALL_HINT}.`)
        : coded("agent_desktop_failed", `agent-desktop couldn't be started: ${error?.message ?? error}`)));
      child.on("close", (status) => {
        if (entry.aborted) return finish(done, { ok: false, aborted: true, error: { code: "ABORTED", message: "Stopped." } });
        if (timedOut) return finish(fail, coded("agent_desktop_failed", `agent-desktop ${args.find((a) => !a.startsWith("-")) ?? ""} didn't answer within ${timeout} ms and was stopped. What it did before that isn't known.`, { delivery: "unknown" }));
        const envelope = parseEnvelope(stdout);
        if (!envelope) return finish(fail, coded("agent_desktop_failed", `agent-desktop exited (${status}) without a JSON answer${stderr.trim() ? `: ${stderr.trim().slice(0, 300)}` : "."}`));
        finish(done, envelope);
      });
      if (child.stdin) {
        child.stdin.on("error", () => {});
        if (typeof stdin === "string") child.stdin.end(stdin); else child.stdin.end();
      }
    });
  }
  return {
    run,
    resolve,
    /** Stop the run started with this opId (the Esc stop, a Stop button): its envelope reads as aborted. */
    abort(opId) {
      const stop = (entry) => { entry.aborted = true; try { entry.child.kill("SIGKILL"); } catch {} };
      if (opId === undefined || opId === null) { for (const entry of running.values()) stop(entry); return; }
      const entry = running.get(opId);
      if (entry) stop(entry);
    },
    /**
     * For Settings: {installed, path, version, permissions: {accessibility, screen_recording}} (states as agent-desktop
     * reports them), or {installed: false, install}. Never throws.
     */
    async status() {
      let file = null;
      try { ({ file } = await resolve()); } catch {}
      if (!file) return { installed: false, install: INSTALL_HINT };
      const out = { installed: true, path: file, version: null, permissions: null };
      try {
        const version = await run(["version"], { timeout: 8000 });
        if (version?.ok) out.version = typeof version.data === "string" ? version.data : version.data?.version ?? version.version ?? null;
      } catch (error) { out.error = String(error?.message ?? error); }
      try {
        const perms = await run(["permissions"], { timeout: 8000 });
        if (perms?.ok && perms.data && typeof perms.data === "object") {
          out.permissions = { accessibility: perms.data.accessibility?.state ?? null, screen_recording: perms.data.screen_recording?.state ?? null };
        }
      } catch {}
      return out;
    },
  };
}
/** The last line of stdout that is a JSON object (the envelope; logs go to stderr). */
function parseEnvelope(stdout) {
  const lines = String(stdout || "").trim().split(/\r?\n/).reverse();
  for (const line of lines) {
    const text = line.trim();
    if (!text.startsWith("{")) continue;
    try { const value = JSON.parse(text); if (value && typeof value === "object") return value; } catch {}
  }
  return null;
}

// ── agent-desktop's names ────────────────────────────────────────────────────────────────────────────────────────────
// Key names of agent-desktop's macOS keyboard map (crates/macos/src/input/keyboard/keyboard_map.rs, v1.2.0).
const AD_KEYS = new Set(["return", "enter", "escape", "esc", "tab", "space", "delete", "backspace", "forwarddelete", "home", "end",
  "pageup", "pagedown", "left", "right", "down", "up", ..."abcdefghijklmnopqrstuvwxyz0123456789",
  ...Array.from({ length: 12 }, (_, i) => `f${i + 1}`), "comma", "period", "slash", "semicolon", "quote", "leftbracket",
  "rightbracket", "backslash", "minus", "equal", "grave", "cmd", "shift", "alt", "ctrl"]);
// keys.cjs displayChord names → agent-desktop's.
const KEY_NAMES = { forward_delete: "forwarddelete", ",": "comma", ".": "period", "/": "slash", ";": "semicolon", "'": "quote",
  "[": "leftbracket", "]": "rightbracket", "\\": "backslash", "-": "minus", "=": "equal", "`": "grave" };
const MODIFIER_NAMES = { cmd: "cmd", meta: "cmd", command: "cmd", shift: "shift", alt: "alt", option: "alt", ctrl: "ctrl", control: "ctrl" };
// mouse-click --modifiers takes shift, meta, ctrl, alt.
const CLICK_MODIFIERS = { cmd: "meta", meta: "meta", command: "meta", shift: "shift", alt: "alt", option: "alt", ctrl: "ctrl", control: "ctrl" };
const BUTTONS = new Set(["left", "right", "middle"]);

// What each refused method is (and what to use instead), for the agent's message.
const UNSUPPORTED_WHAT = {
  hidMouseDown: ["Holding the mouse button down (left_mouse_down)", "agent-desktop refuses held buttons; use left_click_drag instead"],
  hidKeyHold: ["Holding a key (hold_key)", "agent-desktop refuses held keys; use key instead"],
  axClick: ["Background clicks (app_click)"], rawClick: ["Background clicks (app_click)"],
  axType: ["Background typing (app_type)"], rawType: ["Background typing (app_type)"],
  axKey: ["Background keys (app_key)"], rawKey: ["Background keys (app_key)"],
  axScroll: ["Background scrolling (app_scroll)"], drag: ["Background drags (app_drag)"],
  focusWindow: ["Focusing a window in the background (app_focus)"], menu: ["Pressing menu items (app_menu)"],
  showWindowBehindTheFrontWindow: ["Bringing a window back (app_bring_to_current_space)"],
  bringWindowToActiveSpace: ["Bringing a window back (app_bring_to_current_space)"],
  activatePid: ["Activating an app"],
};
const BACKGROUND_STEP = "agent-desktop drives the screen-wide tools only: call app_release, then use screenshot, left_click, type, key, scroll and the other screen-wide tools (they take over the screen with the user's approval).";
function unsupported(method, extra) {
  const [what, hint] = UNSUPPORTED_WHAT[method] ?? [`"${method}"`];
  const why = extra ?? hint;
  return coded("agent_desktop_unsupported", `${what} isn't available with the agent-desktop computer-use backend${why ? `: ${why}` : ""}.${/\(app_/.test(what) ? ` ${BACKGROUND_STEP}` : ""}`,
    { backend: "agent-desktop", method });
}

// Built-in methods that stay on the built-in module: reads, captures, the gates' probes, this app's own overlays and
// recorders, and the cleanup calls that never act (hidMouseUp lets go of a button only this module could have pressed;
// hidKeyAbort stops only its own keys).
const PASSTHROUGH = new Set(["probe", "frontmostApp", "listWindows", "listDisplays", "cursorPosition", "pointOwner", "windowOwner",
  "captureScreen", "captureWindow", "listApps", "prepareDisplay", "unhideApps", "previewHideSet", "savePanelProbe",
  "saveSheetFolderAndParents", "hidState", "hidMouseUp", "hidKeyAbort", "keyCodeKnown",
  "setPhantomCursor", "hidePhantomCursor", "phantomCursorState", "showWindowHighlight", "hideWindowHighlight", "windowHighlightState",
  "watchRecordStart", "watchRecordStop", "watchRecordNowT", "watchRecordFrame", "watchRecordDrain", "watchRecordClear",
  "voiceoverStart", "voiceoverStop", "voiceoverPreviewStart", "voiceoverPreviewStop", "voiceoverDrain", "voiceoverDevices", "voiceoverAvailability"]);

const TYPING_WINDOW = 0.2; // seconds: native SessionState.typingWindow
const xy = (point) => `${Number(point.x)},${Number(point.y)}`;
function checkPoint(params, name = "point") {
  const p = params?.[name];
  if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) throw coded("invalid_params", `${name} must be {x, y} in global screen points`);
  return { x: p.x, y: p.y };
}
const graphemes = (text) => {
  try { return [...new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(text)].length; } catch { return [...text].length; }
};

/** An envelope that isn't ok → the coded error the tools answer with (delivery kept: it may have partly happened). */
function envelopeError(envelope, what) {
  const error = envelope?.error ?? {};
  const code = typeof error.code === "string" ? error.code : "UNKNOWN";
  const delivery = error.disposition?.delivery ?? "unknown";
  const happened = delivery === "not_delivered" ? " Nothing was sent." : delivery === "unknown" ? " Whether anything was sent isn't known: take a screenshot before retrying." : " Part of it may have been sent: take a screenshot before retrying.";
  const message = `agent-desktop refused ${what} (${code}): ${error.message || "no message"}.${happened}`;
  const details = { backend: "agent-desktop", agentDesktopCode: code, delivery };
  if (code === "PERM_DENIED") return coded("agent_desktop_permission", `${message} Turn on Accessibility (and, for screenshots, Screen Recording) for OpenClaude Desktop in System Settings › Privacy & Security; agent-desktop runs as part of it.`, details);
  if (code === "ACTION_NOT_SUPPORTED" || code === "PLATFORM_NOT_SUPPORTED") return coded("agent_desktop_unsupported", message, details);
  if (code === "POLICY_DENIED") return coded("agent_desktop_refused", message, details);
  return coded("agent_desktop_failed", message, details);
}

/**
 * The native object service.cjs, ax-helper.cjs and the rest take (native.cjs shape: {file, available, loadError, call}).
 * backend(): "openclaude" | "agent-desktop", read on every call, so a change in Settings applies from the next action.
 */
function createBackendNative({ base, backend = () => DEFAULT_BACKEND, runner = createAgentDesktopRunner(), now = () => Date.now(), log = console } = {}) {
  let lastOwnInput = -Infinity; // when the last agent-desktop input command finished (ms)
  const send = async (args, what, options) => {
    try {
      const envelope = await runner.run(args, options);
      if (envelope?.aborted) return { aborted: true };
      if (envelope?.ok !== true) throw envelopeError(envelope, what);
      return envelope;
    } finally { lastOwnInput = now(); }
  };
  /**
   * The built-in module's posting-time gate (GlobalInput.refusal() + DisplayKeys stop()): a reasonCode, or null.
   * agent-desktop posts through the HID system state, so its own last events reset the user-idle timer; an idle time
   * that our own last command explains is not the user's input.
   */
  const gate = async ({ frontPid } = {}) => {
    const probe = await base.call("probe");
    if (probe?.secureInput === true) return { reasonCode: "secure_input_active" };
    const idle = probe?.secondsSinceUserInput;
    if (typeof idle === "number" && idle < TYPING_WINDOW && (now() - lastOwnInput) / 1000 > idle + 0.05) return { reasonCode: "user_actively_typing" };
    if (probe?.screenLocked === true) return { reasonCode: "screen_locked" };
    if (Number.isInteger(frontPid)) {
      const front = await base.call("frontmostApp").catch(() => null);
      if (front?.pid !== frontPid) return { reasonCode: "delivery_focus_check_failed", frontmostBundleId: front?.bundleId ?? null };
    }
    return null;
  };
  const refused = (stop, extra = {}) => ({ outcome: "unsupported", delivered: false, ...stop, ...extra, backend: "agent-desktop" });
  const aborted = new Set();
  const isAborted = (opId) => opId !== undefined && aborted.has(opId);

  const HANDLERS = {
    async hidMove(params) {
      const to = checkPoint(params);
      const stop = await gate();
      if (stop) return refused(stop);
      const from = await base.call("cursorPosition").catch(() => null);
      await send(["--headed", "mouse-move", `--xy=${xy(to)}`], "the mouse move");
      return { outcome: "ok", delivered: true, dragging: false, ...(from ? { from } : {}), to, backend: "agent-desktop" };
    },
    async hidClick(params) {
      const at = checkPoint(params);
      const button = params.button ?? "left";
      if (!BUTTONS.has(button)) throw coded("invalid_params", "button must be left, right or middle");
      const count = Number.isInteger(params.count) ? params.count : 1;
      if (count < 1 || count > 100) throw coded("invalid_params", "count must be 1–100");
      const mods = [];
      for (const name of params.modifiers ?? []) {
        const mapped = CLICK_MODIFIERS[String(name).toLowerCase()];
        if (!mapped) throw unsupported("hidClick", `agent-desktop can't hold "${name}" during a click (it knows cmd, shift, alt, ctrl)`);
        if (!mods.includes(mapped)) mods.push(mapped);
      }
      const stop = await gate();
      if (stop) return refused(stop);
      await send(["--headed", "mouse-click", `--xy=${xy(at)}`, "--button", button, "--count", String(count), ...mods.flatMap((m) => ["--modifiers", m])], "the click");
      return { outcome: "ok", delivered: true, clicksDelivered: count, at, backend: "agent-desktop" };
    },
    async hidDrag(params) {
      const to = checkPoint(params, "to");
      const from = params.from ? checkPoint(params, "from") : await base.call("cursorPosition");
      const stop = await gate();
      if (stop) return refused(stop);
      await send(["--headed", "drag", `--from-xy=${xy(from)}`, `--to-xy=${xy(to)}`], "the drag");
      return { outcome: "ok", delivered: true, from: { x: from.x, y: from.y }, to, backend: "agent-desktop" };
    },
    async hidScroll(params) {
      const at = checkPoint(params);
      const dx = params.dx, dy = params.dy;
      if (![dx, dy].every((v) => Number.isInteger(v) && Math.abs(v) <= 100)) throw coded("invalid_params", "dx and dy must be integers in [-100, 100]");
      const stop = await gate();
      if (stop) return refused(stop);
      // Built-in: dy > 0 scrolls down; agent-desktop's mouse-wheel: --dy > 0 scrolls up (both in wheel lines). With
      // both 0 agent-desktop would scroll 3 lines down by default, so nothing is sent.
      if (dx !== 0 || dy !== 0) await send(["--headed", "mouse-wheel", `--x=${at.x}`, `--y=${at.y}`, `--dx=${dx}`, `--dy=${-dy}`], "the scroll");
      return { outcome: "ok", delivered: true, at, dx, dy, backend: "agent-desktop" };
    },
    async hidKey(params) {
      const times = Number.isInteger(params.repeat) ? params.repeat : 1;
      const mods = [];
      for (const name of params.modifiers ?? []) {
        const mapped = MODIFIER_NAMES[String(name).toLowerCase()];
        if (!mapped) throw unsupported("hidKey", `agent-desktop has no "${name}" modifier (it knows cmd, shift, alt, ctrl)`);
        if (!mods.includes(mapped)) mods.push(mapped);
      }
      const keys = (params.keys ?? []).map((key) => KEY_NAMES[key] ?? String(key).toLowerCase());
      const unknown = keys.filter((key) => !AD_KEYS.has(key));
      if (unknown.length) throw unsupported("hidKey", `agent-desktop has no key named ${unknown.map((k) => `"${k}"`).join(", ")} (it knows letters, digits, punctuation, return, tab, escape, space, delete, forward_delete, arrows, home, end, pageup, pagedown and f1–f12)`);
      // A lone modifier is pressed as that key; shift+down+down (keys.cjs allows several navigation keys) one by one.
      const combos = keys.length ? keys.map((key) => [...mods, key].join("+")) : [mods.join("+")];
      if (!combos[0]) throw coded("invalid_params", "nothing to press");
      let pressed = 0;
      for (let i = 0; i < times; i++) {
        if (isAborted(params.opId)) return refused({ reasonCode: "aborted" }, { delivered: pressed > 0, pressed, times });
        const stop = await gate({ frontPid: params.frontPid });
        if (stop) return refused(stop, { delivered: pressed > 0, pressed, times });
        for (const combo of combos) {
          const answer = await send(["press", combo], `the key ${combo}`, { opId: params.opId });
          if (answer.aborted) return refused({ reasonCode: "aborted" }, { delivered: true, pressed, times });
        }
        pressed += 1;
      }
      return { outcome: "ok", delivered: true, pressed, times, backend: "agent-desktop" };
    },
    async hidType(params) {
      if (typeof params.text !== "string") throw coded("invalid_params", "text must be a string");
      const total = graphemes(params.text);
      if (!params.text) return { outcome: "ok", delivered: false, typed: 0, total: 0, backend: "agent-desktop" };
      if (Buffer.byteLength(params.text, "utf8") > 10000) throw unsupported("hidType", "agent-desktop types at most 10,000 bytes per call; split the text");
      const stop = await gate({ frontPid: params.frontPid });
      if (stop) return refused(stop, { typed: 0, total });
      // agent-desktop types into an element ref, not "wherever the keyboard is": the focused element of the app in front,
      // looked up in its main window. Unscoped, `find --state focused` reads whatever app agent-desktop thinks is focused,
      // and `--app` alone is AMBIGUOUS_TARGET with two windows (both seen on macOS 27, v1.2.0). agent-desktop's window id
      // is "w-" + the CGWindowID the built-in listWindows returns, which is fast (its own list-windows takes ~2 s).
      const front = await base.call("frontmostApp").catch(() => null);
      const listed = front?.bundleId ? ((await base.call("listWindows", { bundleId: front.bundleId }).catch(() => null))?.windows ?? []) : [];
      const usable = listed.filter((w) => Number.isInteger(w.window_id) && !w.is_minimized && !w.is_hidden && !w.is_off_space && !w.is_auxiliary);
      const window = usable.find((w) => w.is_main) ?? (usable.length === 1 ? usable[0] : null);
      if (!window) {
        throw unsupported("hidType", `agent-desktop types only into the focused element of a window, and no main window of ${front?.bundleId ? `"${front.bundleId}"` : "the app in front"} was found. Click into the text field first (left_click), then type again`);
      }
      const found = await send(["find", "--window-id", `w-${window.window_id}`, "--state", "focused", "--first"], "finding the focused element");
      const ref = found.data?.match?.ref_id;
      if (typeof ref !== "string" || !ref) {
        throw unsupported("hidType", "agent-desktop types only into an element that has keyboard focus, and the app in front reports none. Click the text field first (left_click), then type again");
      }
      if (isAborted(params.opId)) return refused({ reasonCode: "aborted" }, { typed: 0, total });
      const again = await gate({ frontPid: params.frontPid });
      if (again) return refused(again, { typed: 0, total });
      const answer = await send(["type", ref, "--stdin"], "the typing", { stdin: params.text, opId: params.opId, timeout: Math.min(120000, 10000 + 40 * total) });
      if (answer.aborted) return refused({ reasonCode: "aborted" }, { delivered: true, typed: 0, total });
      return { outcome: "ok", delivered: true, typed: total, total, backend: "agent-desktop" };
    },
    async openApp(params) {
      if (typeof params.bundleId !== "string" || !params.bundleId) throw coded("invalid_params", "bundleId is required");
      const activates = params.activates !== false;
      const answer = await send(["launch", params.bundleId, ...(activates ? ["--activate"] : []), "--timeout", "15000"], `opening ${params.bundleId}`);
      return { bundleId: params.bundleId, pid: Number.isInteger(answer.data?.pid) ? answer.data.pid : null, wasRunning: null, activates, backend: "agent-desktop" };
    },
  };

  return {
    file: base.file,
    available: () => (typeof base.available === "function" ? base.available() : true),
    loadError: () => (typeof base.loadError === "function" ? base.loadError() : null),
    backend: () => (backend() === "agent-desktop" ? "agent-desktop" : DEFAULT_BACKEND),
    async call(method, params = {}) {
      if (backend() !== "agent-desktop") return base.call(method, params);
      if (method === "hidKeyAbort") {
        if (params?.opId !== undefined) { aborted.add(params.opId); setTimeout(() => aborted.delete(params.opId), 60000).unref?.(); }
        runner.abort(params?.opId);
        return base.call(method, params);
      }
      if (PASSTHROUGH.has(method) || (method === "menu" && params?.mode === "list")) return base.call(method, params);
      const handler = Object.hasOwn(HANDLERS, method) ? HANDLERS[method] : null;
      if (!handler) throw unsupported(method);
      try { return await handler(params ?? {}); }
      catch (error) { if (error?.code?.startsWith?.("agent_desktop_")) log.warn?.(`[computer-use] agent-desktop ${method}: ${error.message}`); throw error; }
    },
  };
}

module.exports = { BACKENDS, DEFAULT_BACKEND, INSTALL_HINT, computerUseBackend, validBackend, findAgentDesktop, createAgentDesktopRunner,
  createBackendNative, parseEnvelope, PASSTHROUGH, AD_KEYS };
