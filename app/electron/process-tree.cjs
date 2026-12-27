"use strict";
// Process helpers that differ on Windows, shared by every module that spawns or stops programs.
//
// killTree: macOS/Linux signal the process group (-pid) when the child was spawned detached, else the pid; Windows has
// neither groups nor signals (SIGTERM is TerminateProcess of that one process), so `taskkill /T /F` ends the whole tree
// (npm → node → vite, cmd → the program it ran), which nothing else would.
//
// windowsSpawn: what spawn() needs on Windows for a program named the way a Mac user names it. Node finds only
// .exe/.com on PATH by itself, and refuses .cmd/.bat without a shell (CVE-2024-27980, EINVAL), yet npm, npx, pnpm,
// yarn and every npm-installed CLI (codex, gemini, opencode…) are .cmd shims there. The name is resolved through
// PATH × PATHEXT; any .cmd/.bat runs under `cmd.exe /d /s /v:off /c` with every argument double-escaped for cmd
// (cross-spawn / BatBadBut rules, because batch files re-parse `%*` once more) and raw CR/LF sanitized.
const fs = require("node:fs");
const path = require("node:path");
const { execFile } = require("node:child_process");

const fileExists = (file) => { try { return fs.statSync(file).isFile(); } catch { return false; } };

function killTree(pid, signal = "SIGTERM", { platform = process.platform, group = false, run = execFile } = {}) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  if (platform === "win32") {
    try { run("taskkill", ["/pid", String(pid), "/T", "/F"], { windowsHide: true }, () => {}); return true; } catch { return false; }
  }
  try { process.kill(group ? -pid : pid, signal); return true; }
  catch { try { process.kill(pid, signal); return true; } catch { return false; } }
}

function findEnvKey(env, name, platform = process.platform) {
  if (!env || typeof env !== "object" || typeof name !== "string" || !name) return undefined;
  if (platform !== "win32") return Object.prototype.hasOwnProperty.call(env, name) ? name : undefined;
  const target = name.toUpperCase();
  const keys = Object.keys(env);
  for (let i = keys.length - 1; i >= 0; i--) {
    if (keys[i].toUpperCase() === target) return keys[i];
  }
  return undefined;
}

const pathKey = (env) => findEnvKey(env, "PATH", "win32") || "PATH";

/** Value of env[name]: on win32, the LAST case-insensitive match (respecting `{ ...process.env, PATH }` overrides); exact elsewhere. */
function getEnvValue(env, name, platform = process.platform) {
  if (!env || typeof env !== "object" || typeof name !== "string" || !name) return undefined;
  if (platform !== "win32") return Object.prototype.hasOwnProperty.call(env, name) ? env[name] : undefined;
  const key = findEnvKey(env, name, "win32");
  return key !== undefined ? env[key] : undefined;
}

/** Delete `name` from `env` (all case-variants on win32; exact key elsewhere) and return `env`. */
function deleteEnvKey(env, name, platform = process.platform) {
  if (!env || typeof env !== "object" || typeof name !== "string" || !name) return env;
  if (platform !== "win32") {
    delete env[name];
    return env;
  }
  const target = name.toUpperCase();
  for (const key of Object.keys(env)) {
    if (key.toUpperCase() === target) delete env[key];
  }
  return env;
}

/** Set `name` on `env` (removing colliding case-variants on win32, or deleting when `value === undefined`) and return `env`. */
function setEnvKey(env, name, value, platform = process.platform) {
  if (!env || typeof env !== "object" || typeof name !== "string" || !name) return env;
  if (value === undefined) return deleteEnvKey(env, name, platform);
  if (platform !== "win32") {
    env[name] = value;
    return env;
  }
  const target = name.toUpperCase();
  const existing = Object.prototype.hasOwnProperty.call(env, name) ? name : findEnvKey(env, name, "win32");
  const key = existing || name;
  for (const k of Object.keys(env)) {
    if (k !== key && k.toUpperCase() === target) delete env[k];
  }
  env[key] = value;
  return env;
}

/** Return a copy of `env` with case-colliding keys deduplicated (last value wins) on win32; unchanged elsewhere. */
function normalizeWinEnv(env, platform = process.platform) {
  if (platform !== "win32" || !env || typeof env !== "object") return env;
  const out = {};
  const seen = new Map();
  for (const [key, value] of Object.entries(env)) {
    const upper = key.toUpperCase();
    const prev = seen.get(upper);
    if (prev !== undefined) delete out[prev];
    if (value === undefined) {
      seen.delete(upper);
    } else {
      seen.set(upper, key);
      out[key] = value;
    }
  }
  return out;
}

function splitWindowsPath(value) {
  const text = String(value || "");
  const dirs = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === ";" && !inQuotes) {
      const trimmed = current.trim();
      if (trimmed) dirs.push(trimmed);
      current = "";
    } else {
      current += ch;
    }
  }
  const trimmed = current.trim();
  if (trimmed) dirs.push(trimmed);
  return dirs;
}

/** The file a Windows command name runs (an absolute or relative path, or a name looked up on PATH with PATHEXT); null if none. */
function resolveWindowsCommand(command, { env = process.env, cwd = process.cwd(), exists = fileExists } = {}) {
  if (typeof command !== "string" || !command) return null;
  const exts = String(getEnvValue(env, "PATHEXT", "win32") || ".COM;.EXE;.BAT;.CMD")
    .split(";")
    .map((ext) => ext.trim().toLowerCase())
    .filter(Boolean);
  const withExt = (base) => {
    const trimmed = base.replace(/[. ]+$/, "");
    const direct = [];
    if (path.win32.extname(base) && exists(base)) direct.push(base);
    if (trimmed !== base && path.win32.extname(trimmed) && exists(trimmed)) direct.push(trimmed);
    return direct.concat(exts.map((ext) => base + ext)).find(exists) || null;
  };
  if (/[\\/]/.test(command) || path.win32.isAbsolute(command)) return withExt(path.win32.resolve(cwd, command));
  for (const dir of splitWindowsPath(getEnvValue(env, "PATH", "win32"))) {
    const found = withExt(path.win32.join(dir, command));
    if (found) return found;
  }
  return null;
}

const META = /([()\][%!^"`<>&|;, *?])/g;
const BATCH_FILE = /\.(cmd|bat)[. ]*$/i;
function escapeArgument(arg, doubleEscape) {
  let value = `${arg}`.replace(/\r\n|[\r\n]/g, " ");
  value = value.replace(/(?=(\\+?)?)\1"/g, '$1$1\\"');
  value = value.replace(/(?=(\\+?)?)\1$/, "$1$1");
  value = `"${value}"`.replace(META, "^$1");
  return doubleEscape ? value.replace(META, "^$1") : value;
}
const escapeCommand = (file) => String(file).replace(/\r\n|[\r\n]/g, "").replace(META, "^$1");

/**
 * spawn() arguments for `command args` on this host: unchanged off Windows; on Windows the resolved .exe, or
 * cmd.exe running the .cmd/.bat. Returns { command, args, options } (options gains windowsVerbatimArguments and
 * windowsHide for cmd.exe). A name that resolves to nothing is passed through, so spawn reports ENOENT as before.
 */
function windowsSpawn(command, args = [], options = {}, { platform = process.platform, exists = fileExists } = {}) {
  if (platform !== "win32") return { command, args, options };
  const normalizedEnv = options.env ? normalizeWinEnv(options.env, "win32") : undefined;
  const env = normalizedEnv || process.env;
  const baseOptions = normalizedEnv ? { windowsHide: true, ...options, env: normalizedEnv } : { windowsHide: true, ...options };
  const file = resolveWindowsCommand(command, { env, cwd: options.cwd || process.cwd(), exists });
  if (!file) return { command, args, options: baseOptions };
  if (!BATCH_FILE.test(file)) return { command: file, args, options: baseOptions };
  const batchTarget = path.win32.normalize(file).replace(/[. ]+$/, "");
  const line = [escapeCommand(batchTarget), ...args.map((arg) => escapeArgument(arg, true))].join(" ");
  return {
    command: getEnvValue(env, "ComSpec", "win32") || "cmd.exe",
    args: ["/d", "/s", "/v:off", "/c", `"${line}"`],
    options: { ...baseOptions, windowsVerbatimArguments: true },
  };
}

module.exports = {
  killTree,
  resolveWindowsCommand,
  windowsSpawn,
  escapeArgument,
  pathKey,
  getEnvValue,
  setEnvKey,
  deleteEnvKey,
  normalizeWinEnv,
};
