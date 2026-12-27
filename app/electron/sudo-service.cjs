// Encrypted sudo password store and privileged command runner for OpenClaude Desktop.
// - Password is encrypted with Electron safeStorage in <userData>/sudo-password.bin (mode 0600),
//   never written to config JSON, never returned to the renderer, never placed in argv/env/logs,
//   and scrubbed from captured stdout/stderr/errors before anything leaves this module.
// - Requires Settings opt-in (config.allowModelSudo === true) plus a saved password.
const fs = require("node:fs");
const path = require("node:path");
const { spawn: nodeSpawn } = require("node:child_process");

const SUDO_PASSWORD_FILE = "sudo-password.bin";
const MAX_OUTPUT_BYTES = 256 * 1024;
const DEFAULT_TIMEOUT_MS = 60_000;
const MIN_TIMEOUT_MS = 1_000;
const MAX_TIMEOUT_MS = 300_000;
const VERIFY_TIMEOUT_MS = 10_000;
const MAX_PASSWORD_CHARS = 1024;
const SAFE_ENV_KEYS = ["HOME", "USER", "LOGNAME", "SHELL", "LANG", "LC_ALL", "LC_CTYPE", "TMPDIR"];
const DEFAULT_PATH = "/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin";

let policyModule = null;
const loading = import("./sudo-policy.mjs").then((module) => { policyModule ??= module; }, () => {});
function policy() {
  if (policyModule) return policyModule;
  throw new Error("Sudo policy module is not loaded yet.");
}

function defaultSudoBinary() {
  return fs.existsSync("/usr/bin/sudo") ? "/usr/bin/sudo" : "sudo";
}

function sanitizedEnv(baseEnv = process.env, stripKeys = []) {
  const drop = new Set((stripKeys ?? []).map((key) => String(key)));
  const out = { TERM: "dumb" };
  for (const key of SAFE_ENV_KEYS) {
    if (drop.has(key)) continue;
    if (typeof baseEnv[key] === "string" && baseEnv[key]) out[key] = baseEnv[key];
  }
  const pathParts = [];
  for (const raw of [DEFAULT_PATH, baseEnv.PATH]) {
    if (typeof raw !== "string") continue;
    for (const part of raw.split(path.delimiter)) {
      if (part && !pathParts.includes(part)) pathParts.push(part);
    }
  }
  out.PATH = pathParts.join(path.delimiter) || DEFAULT_PATH;
  return out;
}

function appendCapped(chunks, totalRef, chunk, limit = MAX_OUTPUT_BYTES) {
  const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk));
  if (totalRef.bytes >= limit) {
    totalRef.truncated = true;
    return;
  }
  const remaining = limit - totalRef.bytes;
  if (buf.length > remaining) {
    chunks.push(buf.subarray(0, remaining));
    totalRef.bytes += remaining;
    totalRef.truncated = true;
    return;
  }
  chunks.push(buf);
  totalRef.bytes += buf.length;
}

function killProcessGroup(child, sig) {
  if (!child?.pid) return;
  try {
    if (process.platform !== "win32") process.kill(-child.pid, sig);
    else child.kill(sig);
  } catch {
    try { child.kill(sig); } catch {}
  }
}

function createSudoService({
  app,
  safeStorage,
  file,
  spawn = nodeSpawn,
  sudoBinary = defaultSudoBinary,
  isEnabled = () => false,
  getPlatform = () => process.platform,
  env = () => process.env,
  stripEnvKeys = () => [],
} = {}) {
  const storage = () => safeStorage ?? (safeStorage = require("electron").safeStorage);
  const target = () => file || path.join(app.getPath("userData"), SUDO_PASSWORD_FILE);
  const supported = () => getPlatform() === "darwin" || getPlatform() === "linux";

  function storageAvailable() {
    if (!supported()) return false;
    try { return storage()?.isEncryptionAvailable?.() === true; } catch { return false; }
  }

  function hasPassword() {
    try { return fs.existsSync(target()) && fs.statSync(target()).isFile(); } catch { return false; }
  }

  function readPassword() {
    const out = target();
    let data;
    try { data = fs.readFileSync(out); } catch (error) {
      if (error?.code === "ENOENT") return null;
      throw new Error("Couldn’t read the saved sudo password.");
    }
    if (!storageAvailable()) throw new Error("Secure storage is unavailable, so the saved sudo password can’t be read.");
    try {
      const value = storage().decryptString(data);
      return typeof value === "string" && value.length > 0 ? value : null;
    } catch {
      throw new Error("Couldn’t decrypt the saved sudo password. Allow OpenClaude Desktop keychain access, or save it again in Settings.");
    }
  }

  function writePassword(password) {
    if (!storageAvailable()) throw new Error("Secure storage is unavailable, so the sudo password can’t be saved.");
    const out = target();
    fs.mkdirSync(path.dirname(out), { recursive: true });
    const temp = `${out}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(temp, storage().encryptString(password), { mode: 0o600 });
    fs.renameSync(temp, out);
  }

  function status() {
    return {
      enabled: isEnabled() === true,
      hasPassword: hasPassword(),
      storageAvailable: storageAvailable(),
      platform: getPlatform(),
    };
  }

  function executeWithPassword({ args, password, cwd, signal, timeoutMs }) {
    return new Promise((resolve, reject) => {
      const { redactSecret, stripSudoPromptArtifact } = policy();
      const binary = typeof sudoBinary === "function" ? sudoBinary() : sudoBinary;
      const stdoutChunks = [], stderrChunks = [];
      const stdoutState = { bytes: 0, truncated: false }, stderrState = { bytes: 0, truncated: false };
      let settled = false, timedOut = false, aborted = false, killTimer = null, timer = null;
      let child;
      try {
        child = spawn(binary, args, {
          cwd,
          env: sanitizedEnv(env(), stripEnvKeys()),
          stdio: ["pipe", "pipe", "pipe"],
          detached: getPlatform() !== "win32",
        });
      } catch (error) {
        reject(new Error(redactSecret(error?.message || "Failed to start sudo.", password)));
        return;
      }

      const cleanup = () => {
        if (timer) { clearTimeout(timer); timer = null; }
        if (killTimer) { clearTimeout(killTimer); killTimer = null; }
        signal?.removeEventListener?.("abort", onAbort);
      };
      const terminate = () => {
        killProcessGroup(child, "SIGTERM");
        if (!killTimer) {
          killTimer = setTimeout(() => killProcessGroup(child, "SIGKILL"), 1500);
          killTimer.unref?.();
        }
      };
      const onAbort = () => {
        aborted = true;
        terminate();
      };
      if (signal?.aborted) {
        aborted = true;
        terminate();
      } else {
        signal?.addEventListener?.("abort", onAbort, { once: true });
      }
      timer = setTimeout(() => {
        timedOut = true;
        terminate();
      }, timeoutMs);
      timer.unref?.();

      child.stdout?.on("data", (chunk) => appendCapped(stdoutChunks, stdoutState, chunk));
      child.stderr?.on("data", (chunk) => appendCapped(stderrChunks, stderrState, chunk));
      child.stdin?.on("error", () => {});
      try {
        child.stdin?.write(`${password}\n`);
        child.stdin?.end();
      } catch {}

      child.on("error", (error) => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(new Error(redactSecret(error?.message || "Failed to run sudo.", password)));
      });
      child.on("close", (code, exitSignal) => {
        if (settled) return;
        settled = true;
        cleanup();
        const stdout = redactSecret(Buffer.concat(stdoutChunks).toString("utf8"), password);
        const stderr = stripSudoPromptArtifact(redactSecret(Buffer.concat(stderrChunks).toString("utf8"), password));
        resolve({
          exitCode: typeof code === "number" ? code : null,
          signal: exitSignal ?? null,
          stdout,
          stderr,
          truncated: stdoutState.truncated || stderrState.truncated,
          timedOut,
          aborted,
        });
      });
    });
  }

  async function verifyPassword(password, { signal } = {}) {
    await loading;
    if (!supported()) throw new Error("Running sudo commands is only supported on macOS and Linux.");
    const result = await executeWithPassword({
      args: ["-k", "-S", "-p", "", "-v"],
      password,
      cwd: undefined,
      signal,
      timeoutMs: VERIFY_TIMEOUT_MS,
    });
    if (result.timedOut) throw new Error("Timed out while verifying the sudo password.");
    if (result.aborted) throw new Error("Verification was cancelled.");
    if (result.exitCode !== 0) {
      throw new Error("Incorrect password, or sudo rejected it.");
    }
    return true;
  }

  async function savePassword(password, { verify = true, signal } = {}) {
    await loading;
    if (!supported()) throw new Error("Running sudo commands is only supported on macOS and Linux.");
    if (typeof password !== "string" || !password.length) throw new Error("Enter your password first.");
    if (password.length > MAX_PASSWORD_CHARS) throw new Error("Password is too long.");
    if (/[\0\r\n]/.test(password)) throw new Error("Password contains invalid characters.");
    if (!storageAvailable()) throw new Error("Secure storage is unavailable, so the sudo password can’t be saved.");
    if (verify !== false) await verifyPassword(password, { signal });
    writePassword(password);
    return { ok: true, hasPassword: true, storageAvailable: true };
  }

  function clearPassword() {
    fs.rmSync(target(), { force: true });
    return { ok: true, hasPassword: false, storageAvailable: storageAvailable() };
  }

  async function run({ command, cwd, signal, timeoutMs = DEFAULT_TIMEOUT_MS } = {}) {
    await loading;
    if (!supported()) throw new Error("Running sudo commands is only supported on macOS and Linux.");
    if (isEnabled() !== true) throw new Error("Allow models to run sudo commands is turned off in Settings.");
    const checked = policy().validateSudoCommand(command);
    if (!checked.ok) throw new Error(checked.error);
    const password = readPassword();
    if (!password) throw new Error("No sudo password is saved. Save it in Settings › Code › Sessions first.");
    if (signal?.aborted) throw new Error("The turn was stopped. Nothing was run.");
    let validCwd;
    if (typeof cwd === "string" && cwd.trim()) {
      if (!path.isAbsolute(cwd)) throw new Error("cwd must be an absolute path.");
      let stat;
      try { stat = fs.statSync(cwd); } catch { throw new Error("The session’s working folder doesn’t exist."); }
      if (!stat.isDirectory()) throw new Error("The session’s working folder is not a folder.");
      validCwd = cwd;
    }
    const clampedTimeout = Number.isFinite(timeoutMs) ? Math.min(MAX_TIMEOUT_MS, Math.max(MIN_TIMEOUT_MS, Math.round(timeoutMs))) : DEFAULT_TIMEOUT_MS;
    return executeWithPassword({
      args: ["-k", "-S", "-p", "", "--", "/bin/sh", "-c", checked.command],
      password,
      cwd: validCwd,
      signal,
      timeoutMs: clampedTimeout,
    });
  }

  return {
    status,
    hasPassword,
    isEnabled: () => isEnabled() === true,
    savePassword,
    clearPassword,
    verifyPassword,
    run,
    ready: () => loading,
  };
}

module.exports = { createSudoService, SUDO_PASSWORD_FILE, sanitizedEnv, MAX_OUTPUT_BYTES };
