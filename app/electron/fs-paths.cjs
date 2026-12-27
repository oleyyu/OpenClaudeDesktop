"use strict";
// File-system path helpers that differ on Windows, for the main-process file / git / preview / terminal modules.
//
// Windows paths are case-insensitive (C:\Repo and c:\repo are one folder), take "\" and "/" alike, may come back as
// 8.3 short names (C:\Users\RUNNER~1) or with \\?\ extended prefixes or git's forward slashes (C:/repo), and a root
// ends in a separator (C:\) where other folders don't. macOS keeps its exact-string behaviour here, as before.
//
// renameSync / rename: replacing an existing file on Windows fails with EPERM / EBUSY / EACCES for a moment while
// an antivirus scanner, the search indexer or an editor holds it open; a few short retries get past that.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const api = (platform) => (platform === "win32" ? path.win32 : path.posix);

/**
 * Strip Windows extended-length path prefixes returned by Win32 / fs.realpathSync.native:
 *   `\\?\UNC\server\share\...` -> `\\server\share\...`
 *   `\\?\C:\...` (or `//?/C:/...`) -> `C:\...` (or `C:/...`)
 * Device namespace paths (`\\.\...`, `\\?\Volume{...}`, `\\?\GLOBALROOT\...`, `\\?\pipe\...`) are left untouched.
 */
function stripWinExtendedPrefix(value) {
  if (typeof value !== "string" || !value) return "";
  const unc = /^[\\/]{2}\?[\\/]UNC[\\/](.*)$/i.exec(value);
  if (unc) return "\\\\" + unc[1];
  const drive = /^[\\/]{2}\?[\\/]([A-Za-z]:(?:[\\/].*)?)$/.exec(value);
  if (drive) return drive[1];
  return value;
}

/** The path in the form two paths are compared in: resolved, and on Windows lower-cased with "\" separators. */
function comparable(value, { platform = process.platform } = {}) {
  if (typeof value !== "string" || !value) return "";
  const input = platform === "win32" ? stripWinExtendedPrefix(value) : value;
  const resolved = api(platform).resolve(input);
  return platform === "win32" ? resolved.toLowerCase() : resolved;
}

/**
 * Canonical comparison key for a host path:
 * - On win32: strips `\\?\` / `\\?\UNC\`, converts `/` -> `\`, normalizes via `path.win32.normalize`,
 *   strips trailing `\` except for roots (`C:\`, `\\server\share\`, `\`), and lowercases.
 * - On non-win32: `path.posix.normalize` with trailing `/` stripped except for `/`, case-preserved.
 */
function winPathKey(value, { platform = process.platform } = {}) {
  if (typeof value !== "string" || !value) return "";
  if (platform !== "win32") {
    const norm = path.posix.normalize(value);
    return norm.length > 1 && norm.endsWith("/") ? norm.replace(/\/+$/, "") : norm;
  }
  const stripped = stripWinExtendedPrefix(value).replace(/\//g, "\\");
  const norm = path.win32.normalize(stripped);
  const root = path.win32.parse(norm).root;
  const trimmed = norm.length > root.length && norm.endsWith("\\") ? norm.slice(0, -1) : norm;
  return trimmed.toLowerCase();
}

/** realpath (Windows: also expands 8.3 short names), else the path as given (a missing file). */
function realOr(value, { realpath = fs.realpathSync.native } = {}) {
  try { return realpath(value); } catch { return value; }
}

/**
 * Canonical real path (sync): on Windows prefers `fsModule.realpathSync.native` (falls back to `realpathSync`),
 * strips `\\?\`, and for nonexistent leaves resolves the longest existing ancestor and joins the remainder.
 */
function realFormSync(value, { platform = process.platform, fsModule = fs } = {}) {
  if (typeof value !== "string" || !value) return "";
  const pApi = api(platform);
  const raw = platform === "win32" ? stripWinExtendedPrefix(value) : value;
  const fn = platform === "win32"
    ? (fsModule?.realpathSync?.native || fsModule?.realpathSync)
    : (fsModule?.realpathSync || fsModule?.realpathSync?.native);
  const strip = (s) => (platform === "win32" ? stripWinExtendedPrefix(s) : s);
  if (typeof fn !== "function") return pApi.normalize(raw);
  try { return strip(fn(raw)); } catch { /* walk ancestors */ }
  let cur = pApi.normalize(raw);
  if (cur !== raw) {
    try { return strip(fn(cur)); } catch { /* walk ancestors */ }
  }
  const tail = [];
  while (true) {
    const parent = pApi.dirname(cur);
    const base = pApi.basename(cur);
    if (parent === cur) return pApi.normalize(raw);
    if (base) tail.unshift(base);
    cur = parent;
    try {
      const realAncestor = strip(fn(cur));
      return tail.length ? pApi.join(realAncestor, ...tail) : realAncestor;
    } catch { /* keep climbing */ }
  }
}

/** Async equivalent of `realFormSync`. */
async function realForm(value, { platform = process.platform, fsPromises = fs.promises } = {}) {
  if (typeof value !== "string" || !value) return "";
  const pApi = api(platform);
  const raw = platform === "win32" ? stripWinExtendedPrefix(value) : value;
  const fn = platform === "win32"
    ? (fsPromises?.realpath?.native || fsPromises?.realpath)
    : (fsPromises?.realpath || fsPromises?.realpath?.native);
  const strip = (s) => (platform === "win32" ? stripWinExtendedPrefix(s) : s);
  if (typeof fn !== "function") return pApi.normalize(raw);
  try { return strip(await fn(raw)); } catch { /* walk ancestors */ }
  let cur = pApi.normalize(raw);
  if (cur !== raw) {
    try { return strip(await fn(cur)); } catch { /* walk ancestors */ }
  }
  const tail = [];
  while (true) {
    const parent = pApi.dirname(cur);
    const base = pApi.basename(cur);
    if (parent === cur) return pApi.normalize(raw);
    if (base) tail.unshift(base);
    cur = parent;
    try {
      const realAncestor = strip(await fn(cur));
      return tail.length ? pApi.join(realAncestor, ...tail) : realAncestor;
    } catch { /* keep climbing */ }
  }
}

/** Expand leading `~`, `~/`, and (on Windows) `~\` against `home`. */
function expandHomePath(value, { home = os.homedir(), platform = process.platform } = {}) {
  if (typeof value !== "string" || !value) return "";
  if (typeof home !== "string" || !home) return value;
  if (value === "~") return home;
  if (value.startsWith("~/") || (platform === "win32" && value.startsWith("~\\"))) {
    const rest = value.slice(2);
    return rest ? api(platform).join(home, rest) : home;
  }
  return value;
}

/** True when a and b name the same folder or file (Windows: case-insensitively, either separator). */
function samePath(a, b, { platform = process.platform } = {}) {
  const left = comparable(a, { platform });
  return !!left && left === comparable(b, { platform });
}

/** Compare two host paths using `winPathKey` (Windows: case/separator-insensitive, `\\?\`-stripped; non-win32: exact normalized). */
function sameHostPath(a, b, { platform = process.platform } = {}) {
  const left = winPathKey(a, { platform });
  return !!left && left === winPathKey(b, { platform });
}

/** samePath after following links and short names on both sides (a missing path compares as written). */
function sameRealPath(a, b, { platform = process.platform, realpath = fs.realpathSync.native } = {}) {
  if (samePath(a, b, { platform })) return true;
  return samePath(realOr(a, { realpath }), realOr(b, { realpath }), { platform });
}

/** `folder` followed by one separator, without doubling the one a root (/, C:\) already ends with. */
function withTrailingSeparator(folder, { platform = process.platform } = {}) {
  const sep = api(platform).sep;
  if (typeof folder !== "string" || !folder) return sep;
  return /[\\/]$/.test(folder) && (platform === "win32" || folder.endsWith("/")) ? folder : folder + sep;
}

/** True when `file` is `root` or inside it (lexically; Windows: case-insensitive, either separator). */
function pathInside(root, file, { platform = process.platform } = {}) {
  const p = api(platform);
  if (typeof root !== "string" || typeof file !== "string" || !p.isAbsolute(root) || !p.isAbsolute(file)) return false;
  const base = comparable(root, { platform }), target = comparable(file, { platform });
  if (base === target) return true;
  return target.startsWith(withTrailingSeparator(base, { platform }));
}

/**
 * True when `target` is equal to `root` or strictly inside `root`.
 * Handles Windows drive roots (`D:\` -> prefix `d:\`, never `d:\\`), UNC share roots, `\\?\`, mixed `/` and `\`,
 * and case-insensitivity on `win32`; exact case-sensitive containment on non-`win32`.
 */
function isInsideRoot(target, root, { platform = process.platform } = {}) {
  if (typeof target !== "string" || typeof root !== "string" || !target || !root) return false;
  const pApi = api(platform);
  const rawTarget = platform === "win32" ? stripWinExtendedPrefix(target) : target;
  const rawRoot = platform === "win32" ? stripWinExtendedPrefix(root) : root;
  if (!pApi.isAbsolute(rawTarget) || !pApi.isAbsolute(rawRoot)) return false;
  const rootKey = winPathKey(rawRoot, { platform });
  const targetKey = winPathKey(rawTarget, { platform });
  if (!rootKey || !targetKey) return false;
  if (targetKey === rootKey) return true;
  const sep = pApi.sep;
  const prefix = rootKey.endsWith(sep) ? rootKey : rootKey + sep;
  return targetKey.startsWith(prefix);
}

/** pathInside after realpath of both sides (each as written when it doesn't exist). */
function pathInsideReal(root, file, { platform = process.platform, realpath = fs.realpathSync.native } = {}) {
  return pathInside(realOr(root, { realpath }), realOr(file, { realpath }), { platform });
}

/** An absolute path by this host's rules (Windows: C:\…, C:/…, \\server\share, \…; macOS: /…). */
function isAbsoluteHostPath(value, { platform = process.platform } = {}) {
  return typeof value === "string" && !!value && api(platform).isAbsolute(value);
}

/**
 * Windows: a Win32 device namespace path (`\\.\...`, `//./...`, `\\?\pipe\...`, `\\?\Volume{...}`, `\\?\GLOBALROOT\...`,
 * `\\?\PhysicalDrive0`, etc. — excluding extended local drive paths `\\?\C:\...` and extended UNC `\\?\UNC\...`).
 * Always false on non-win32.
 */
function isDevicePath(value, { platform = process.platform } = {}) {
  if (platform !== "win32" || typeof value !== "string") return false;
  if (/^[\\/]{2}\.(?:[\\/]|$)/.test(value)) return true;
  if (/^[\\/]{2}\?(?:[\\/]|$)/.test(value)) {
    if (/^[\\/]{2}\?[\\/]UNC(?:[\\/]|$)/i.test(value)) return false;
    if (/^[\\/]{2}\?[\\/][A-Za-z]:(?:[\\/]|$)/.test(value)) return false;
    return true;
  }
  return false;
}

/**
 * Windows: a UNC or device path — \\server\share, //server/share, \\?\…, \\?\UNC\…, \\.\… (either separator). Opening
 * one, even a realpath or stat, makes Windows contact that host (SMB, then WebDAV) and authenticate as the user, which
 * hands it the account's NTLM hash before any containment check can refuse the path. Never on other hosts: "//x" is
 * just "/x" there.
 */
function isUncPath(value, { platform = process.platform } = {}) {
  return platform === "win32" && typeof value === "string" && /^[\\/]{2}/.test(value);
}

/**
 * True when a path from the renderer, a page or the model must be refused before any fs call: on Windows, any device
 * namespace (`\\.\...`, `//./...`, `\\?\...` device paths), raw `\\?\...` extended prefix, or UNC path — as given or
 * resolved against `base` — that isn't lexically inside a trusted root that is itself on a share (`base` or one of
 * `roots`: a workspace opened from \\server\share, or a mapped drive realpath'd to one). Other hosts: always false.
 */
function remotePathRefused(value, { base, roots = [], platform = process.platform } = {}) {
  if (platform !== "win32" || typeof value !== "string") return false;
  if (isDevicePath(value, { platform })) return true;
  if (/^[\\/]{2}\?(?:[\\/]|$)/.test(value)) return true;
  const cleanBase = typeof base === "string" && base && !isDevicePath(base, { platform })
    ? stripWinExtendedPrefix(base)
    : (typeof base === "string" ? base : "");
  const resolved = cleanBase ? path.win32.resolve(cleanBase, value) : value;
  if (isDevicePath(resolved, { platform })) return true;
  if (!isUncPath(value, { platform }) && !isUncPath(resolved, { platform })) return false;
  return ![base, ...roots].some((root) => {
    if (typeof root !== "string" || !root || isDevicePath(root, { platform })) return false;
    const cleanRoot = stripWinExtendedPrefix(root);
    return isUncPath(cleanRoot, { platform }) && !isDevicePath(cleanRoot, { platform }) && pathInside(cleanRoot, resolved, { platform });
  });
}

/** remotePathRefused as an Error to throw (`label` names the path in the message). */
function assertLocalPath(value, options = {}, label = value) {
  if (remotePathRefused(value, options)) throw new Error(`${label} is a network or device path (\\\\server\\share), which isn’t opened here.`);
  return value;
}

const RESERVED_WIN_NAME = /^(?:CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])$/i;
const ILLEGAL_WIN_CHARS_RE = /[<>:"/\\|?*\x00-\x1f]/g;

/**
 * True when `name` is a Windows DOS reserved device name (`CON`, `PRN`, `AUX`, `NUL`, `COM1`–`COM9`, `LPT1`–`LPT9`),
 * case-insensitively, with or without extensions, NTFS ADS colons, or trailing dots/spaces.
 */
function isReservedWindowsName(name) {
  if (typeof name !== "string") return false;
  const trimmed = name.replace(/[. ]+$/, "");
  if (!trimmed) return false;
  const stem = trimmed.split(/[.:]/, 1)[0].replace(/ +$/, "");
  return RESERVED_WIN_NAME.test(stem);
}

/**
 * Sanitize a single filename segment so it is safe on Windows NTFS/FAT filesystems:
 * removes `< > : " / \ | ? *` (including NTFS ADS colons), control chars `\x00-\x1f`, trailing dots/spaces,
 * falls back to `fallback` (default `"file"`) if empty, and prefixes reserved DOS device names with `_`.
 */
function sanitizeWindowsFilename(name, fallback = "file") {
  const cleanPiece = (raw) => (typeof raw === "string" ? raw : "")
    .replace(ILLEGAL_WIN_CHARS_RE, "")
    .replace(/[. ]+$/, "");
  let safeFallback = cleanPiece(fallback) || "file";
  if (isReservedWindowsName(safeFallback)) safeFallback = `_${safeFallback}`;
  let cleaned = cleanPiece(name);
  if (!cleaned) return safeFallback;
  if (isReservedWindowsName(cleaned)) cleaned = `_${cleaned}`;
  return cleaned;
}

const RETRY_CODES = new Set(["EPERM", "EBUSY", "EACCES"]);
const RETRY_DELAYS = [20, 50, 100, 200, 400];
const sleepSync = (ms) => { try { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms); } catch { /* no wait */ } };

/** fs.renameSync, retried a few times (under a second in all) on Windows' transient sharing errors. */
function renameSyncRetry(from, to, { platform = process.platform, rename = fs.renameSync, wait = sleepSync, delays = RETRY_DELAYS } = {}) {
  for (let attempt = 0; ; attempt += 1) {
    try { return rename(from, to); }
    catch (error) {
      if (platform !== "win32" || !RETRY_CODES.has(error?.code) || attempt >= delays.length) throw error;
      wait(delays[attempt]);
    }
  }
}

/** fs.promises.rename, retried the same way. */
async function renameRetry(from, to, { platform = process.platform, rename = fs.promises.rename, wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms)), delays = RETRY_DELAYS } = {}) {
  for (let attempt = 0; ; attempt += 1) {
    try { return await rename(from, to); }
    catch (error) {
      if (platform !== "win32" || !RETRY_CODES.has(error?.code) || attempt >= delays.length) throw error;
      await wait(delays[attempt]);
    }
  }
}

/** Strip a leading UTF-8/UTF-16 Byte Order Mark (`\uFEFF`) from text. */
function stripBom(text) {
  if (typeof text !== "string") return "";
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}

function decodeUtf16Be(bytes) {
  try { return new TextDecoder("utf-16be").decode(bytes); } catch {
    const even = bytes.length - (bytes.length % 2);
    const copy = Buffer.from(bytes.subarray(0, even));
    copy.swap16();
    return copy.toString("utf16le") + (bytes.length % 2 ? "\uFFFD" : "");
  }
}

/** Decode a Buffer / Uint8Array / ArrayBuffer to a string, handling UTF-8, UTF-16 LE, and UTF-16 BE BOMs cleanly. */
function decodeTextWithBom(buffer) {
  if (typeof buffer === "string") return stripBom(buffer);
  if (!buffer) return "";
  const bytes = buffer instanceof Uint8Array
    ? buffer
    : ArrayBuffer.isView(buffer)
      ? new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength)
      : buffer instanceof ArrayBuffer
        ? new Uint8Array(buffer)
        : Buffer.from(buffer);
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    return Buffer.from(bytes.buffer, bytes.byteOffset + 3, bytes.byteLength - 3).toString("utf8");
  }
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
    return Buffer.from(bytes.buffer, bytes.byteOffset + 2, bytes.byteLength - 2).toString("utf16le");
  }
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    return decodeUtf16Be(bytes.subarray(2));
  }
  return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString("utf8");
}

module.exports = {
  stripWinExtendedPrefix,
  comparable,
  winPathKey,
  realOr,
  realFormSync,
  realForm,
  expandHomePath,
  samePath,
  sameHostPath,
  sameRealPath,
  withTrailingSeparator,
  pathInside,
  isInsideRoot,
  pathInsideReal,
  isAbsoluteHostPath,
  isDevicePath,
  isUncPath,
  remotePathRefused,
  assertLocalPath,
  isReservedWindowsName,
  sanitizeWindowsFilename,
  renameSyncRetry,
  renameRetry,
  stripBom,
  decodeTextWithBom,
};
