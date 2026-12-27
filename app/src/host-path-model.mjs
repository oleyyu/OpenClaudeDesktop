// Host filesystem paths in the renderer, for macOS and Windows alike. The main process hands the renderer native
// paths: `/Users/me/proj/src/a.ts` on macOS, `C:\Users\me\proj\src\a.ts` on Windows (git-derived ones may read
// `C:/Users/me/proj`, and the drive letter's case varies). Workspace-relative paths (Files pane tabs, diff paths)
// are always '/'-joined in the renderer.
//
// A path is "Windows style" when it starts with a drive letter (`C:\`, `C:/`, `c:`) on any host, or — on a Windows
// host only — when it is a UNC path (`\\server\share`) or starts with a separator of either kind. Only Windows-style
// paths split on '\' and compare case-insensitively; a POSIX path gives exactly the result it always did (a '\' is
// an ordinary filename character there). Every function takes `{ windows }` (default: this host is Windows) so the
// Windows behaviour is testable on a Mac.
//
// Pure JS (zero Node builtins) so it works identically in both Vite renderer and Electron main.

export function isWindowsHost(nav = globalThis.navigator) {
  if (!nav) return false;
  const platform = String(nav.platform || nav.userAgent || "");
  return !/Mac|iPhone|iPad/.test(platform) && /Win/i.test(platform);
}

const DRIVE = /^[A-Za-z]:(?:[\\/]|$)/;
const UNC = /^[\\/]{2}[^\\/]/;

function normalizeOptions(options) {
  if (typeof options === "boolean") return { windows: options };
  if (options && typeof options === "object") {
    if ("windows" in options) return options;
    if ("platform" in options) return { ...options, windows: options.platform === "win32" };
  }
  return options;
}

const hostWindows = (options) => {
  const opts = normalizeOptions(options);
  return opts && "windows" in opts ? !!opts.windows : isWindowsHost();
};

function stripExtended(text) {
  if (typeof text !== "string" || !text) return "";
  const unc = /^[\\/]{2}\?[\\/]UNC[\\/](.*)$/i.exec(text);
  if (unc) return "\\\\" + unc[1];
  const drive = /^[\\/]{2}\?[\\/]([A-Za-z]:(?:[\\/].*)?)$/.exec(text);
  if (drive) return drive[1];
  return text;
}

/**
 * True when `value` is formatted as a Windows path: a drive-letter path (`C:\`, `C:/`, `C:`),
 * a `\\...` UNC / extended / device path on any host, or (when running on / configured as Windows)
 * a `//server/share` path or any path containing `\`.
 */
export function isWindowsPath(value, options) {
  if (typeof value !== "string" || !value) return false;
  if (DRIVE.test(value) || value.startsWith("\\\\")) return true;
  return hostWindows(options) && (UNC.test(value) || value.startsWith("\\") || value.includes("\\"));
}

/** "win" for a Windows-style path, "posix" otherwise. */
export function pathStyle(value, options) {
  const text = String(value ?? "");
  if (DRIVE.test(text)) return "win";
  if (hostWindows(options) && (UNC.test(text) || /^[\\/]/.test(text) || text.includes("\\"))) return "win";
  return "posix";
}
const isWin = (value, options) => pathStyle(value, options) === "win";

/** An absolute path: `/…` on POSIX; `C:\…`, `C:/…`, `\\server\share…` (and, on Windows, `\…`) on Windows. */
export function isAbsolutePath(value, options) {
  if (typeof value !== "string" || !value) return false;
  if (/^[A-Za-z]:[\\/]/.test(value)) return true;
  if (value.startsWith("/")) return true;
  return hostWindows(options) && value.startsWith("\\");
}

/**
 * True when `value` is an absolute host path on either Windows (`C:\…`, `C:/…`, `\\server\share…`, `\\?\C:\…`,
 * and `\…` on Windows) or POSIX (`/…`). Rejects drive-relative paths like `C:foo`.
 */
export function isAbsHostPath(value, options) {
  if (typeof value !== "string" || !value) return false;
  if (/^[A-Za-z]:[\\/]/.test(value)) return true;
  if (value.startsWith("\\\\") && value.length > 2) return true;
  if (value.startsWith("/")) return true;
  return hostWindows(options) && value.startsWith("\\");
}

const SEPARATORS = { win: /[\\/]+/, posix: /\/+/ };
const segments = (text, style) => text.split(SEPARATORS[style]).filter(Boolean);

// The '/'-relative remainder of a path ("." and ".." resolved); null when ".." climbs above its start.
function resolveSegments(parts) {
  const out = [];
  for (const part of parts) { if (part === "..") out.pop(); else if (part && part !== ".") out.push(part); }
  return out;
}

/**
 * The absolute path with "." / ".." resolved and repeated separators collapsed. POSIX: `/a/b` exactly as the old
 * renderer normalizers built it (".." above the root stays at the root). Windows: backslashes, an upper-case drive
 * letter (`C:\a\b`, `C:\` for the drive root), `\\server\share\a` for UNC. Non-absolute input is returned with only
 * the separators tidied ('/' joined).
 */
export function normalizePath(value, options) {
  const raw = String(value ?? "");
  const text = isWindowsPath(raw, options) ? stripExtended(raw) : raw;
  if (!isWin(text, options) && !isWindowsPath(text, options)) {
    if (!text.startsWith("/")) return resolveSegments(text.split("/")).join("/");
    return "/" + resolveSegments(text.split("/")).join("/");
  }
  const drive = /^([A-Za-z]):/.exec(text);
  if (drive) return `${drive[1].toUpperCase()}:\\` + resolveSegments(segments(text.slice(2), "win")).join("\\");
  if (UNC.test(text)) {
    const [server, share, ...rest] = segments(text, "win");
    const resolved = resolveSegments(rest);
    return `\\\\${server}${share ? `\\${share}` : ""}` + (resolved.length ? "\\" + resolved.join("\\") : "");
  }
  if (/^[\\/]/.test(text)) return "\\" + resolveSegments(segments(text, "win")).join("\\");
  return resolveSegments(segments(text, "win")).join("/");
}

/** `relative` resolved against `base` (relative input only; an absolute `relative` is just normalized). */
export function joinPath(base, relative, options) {
  const rel = String(relative ?? "");
  if (isAbsolutePath(rel, options)) return normalizePath(rel, options);
  const root = String(base ?? "");
  return normalizePath(isWin(root, options) ? `${root}\\${rel}` : `${root}/${rel}`, options);
}

/**
 * Join `rel` onto `base` using the path's native separator (`\` for Windows-style paths, `/` for POSIX paths)
 * and normalize `.` / `..` segments. If `rel` is itself absolute, returns normalized `rel`.
 */
export function joinHostPath(base, rel, options) {
  const opts = normalizeOptions(options);
  const baseText = typeof base === "string" ? base : "";
  const relText = typeof rel === "string" ? rel : "";
  if (!baseText) return relText ? normalizePath(isWindowsPath(relText, opts) ? stripExtended(relText) : relText, opts) : "";
  if (!relText) return normalizePath(isWindowsPath(baseText, opts) ? stripExtended(baseText) : baseText, opts);
  const cleanBase = isWindowsPath(baseText, opts) ? stripExtended(baseText) : baseText;
  const cleanRel = isWindowsPath(relText, opts) ? stripExtended(relText) : relText;
  if (isAbsHostPath(cleanRel, opts)) return normalizePath(cleanRel, opts);
  const win = isWindowsPath(cleanBase, opts) || (opts && "windows" in opts ? !!opts.windows : isWindowsHost());
  if (win) {
    const combined = `${cleanBase}\\${cleanRel}`;
    if (isAbsHostPath(cleanBase, { windows: true })) return normalizePath(combined, { windows: true });
    return resolveSegments(combined.split(/[\\/]+/).filter(Boolean)).join("\\");
  }
  return joinPath(cleanBase, cleanRel, { windows: false });
}

// A comparison key: normalized, case-folded for Windows-style paths.
export function pathKey(value, options) {
  const normal = normalizePath(value, options);
  return isWin(value, options) || isWindowsPath(value, options) ? normal.toLowerCase() : normal;
}

/** Same path (Windows: either separator, any case). */
export function samePath(a, b, options) {
  if (typeof a !== "string" || typeof b !== "string") return false;
  return pathKey(a, options) === pathKey(b, options);
}

/**
 * Compare two host paths for equality. `win` may be a boolean, `{ windows }`, `{ platform }`, or omitted.
 * Windows paths compare case- and separator-insensitively with `\\?\` stripped; POSIX paths compare case-sensitively.
 */
export function sameHostPath(a, b, win) {
  if (typeof a !== "string" || typeof b !== "string" || !a || !b) return false;
  const opts = normalizeOptions(win);
  const winMode = opts && "windows" in opts
    ? (!!opts.windows || isWindowsPath(a, opts) || isWindowsPath(b, opts))
    : (isWindowsPath(a, opts) || isWindowsPath(b, opts) || isWindowsHost());
  if (!winMode) {
    return normalizePath(a, { windows: false }) === normalizePath(b, { windows: false });
  }
  const na = normalizePath(stripExtended(a), { windows: true });
  const nb = normalizePath(stripExtended(b), { windows: true });
  return na.toLowerCase() === nb.toLowerCase();
}

/**
 * `path` relative to `root`, '/'-joined, when it lies strictly inside it; "" when it is the root itself; null when
 * it is outside (or either is not absolute). POSIX keeps the old prefix rule (root "/" contains nothing).
 */
export function relativeTo(root, path, options) {
  if (!isAbsolutePath(root, options) || !isAbsolutePath(path, options)) return null;
  const winRoot = isWin(root, options), winPath = isWin(path, options);
  if (winRoot !== winPath) return null;
  const base = normalizePath(root, options), full = normalizePath(path, options);
  if (!winRoot) {
    if (full === base) return "";
    return full.startsWith(base + "/") ? full.slice(base.length + 1) : null;
  }
  const baseKey = base.toLowerCase(), fullKey = full.toLowerCase();
  if (fullKey === baseKey) return "";
  const prefix = baseKey.endsWith("\\") ? baseKey : baseKey + "\\";
  return fullKey.startsWith(prefix) ? full.slice(prefix.length).replace(/\\/g, "/") : null;
}

/** `path` is `root` or inside it. */
export function isInsidePath(root, path, { orEqual = true, ...options } = {}) {
  const rest = relativeTo(root, path, options);
  return rest !== null && (orEqual || rest !== "");
}

/**
 * True when `target` is equal to `root` or strictly inside `root`. `win` may be a boolean, `{ windows }`,
 * `{ platform }`, or omitted. Handles drive roots (`D:\` -> prefix `d:\`, never `d:\\`), POSIX root `/`,
 * UNC roots, `\\?\`, mixed `/` and `\`, and case-insensitivity on Windows.
 */
export function isInsideHostRoot(target, root, win) {
  if (typeof target !== "string" || typeof root !== "string" || !target || !root) return false;
  const opts = normalizeOptions(win);
  const cleanTarget = isWindowsPath(target, opts) ? stripExtended(target) : target;
  const cleanRoot = isWindowsPath(root, opts) ? stripExtended(root) : root;
  if (!isAbsHostPath(cleanTarget, opts) || !isAbsHostPath(cleanRoot, opts)) return false;
  const explicitWin = opts && "windows" in opts ? !!opts.windows : isWindowsHost();
  const winTarget = isWindowsPath(cleanTarget, opts) || explicitWin;
  const winRoot = isWindowsPath(cleanRoot, opts) || explicitWin;
  if (winTarget !== winRoot) return false;
  if (!winRoot) {
    const base = normalizePath(cleanRoot, { windows: false });
    const full = normalizePath(cleanTarget, { windows: false });
    if (full === base) return true;
    const prefix = base.endsWith("/") ? base : base + "/";
    return full.startsWith(prefix);
  }
  const base = normalizePath(cleanRoot, { windows: true }).toLowerCase();
  const full = normalizePath(cleanTarget, { windows: true }).toLowerCase();
  if (full === base) return true;
  const prefix = base.endsWith("\\") ? base : base + "\\";
  return full.startsWith(prefix);
}

/**
 * Strip trailing path separators while preserving filesystem roots (`/` stays `/`, `C:\` stays `C:\`, `C:/` stays `C:/`).
 * On POSIX paths, trailing `\` is preserved as a normal filename character.
 */
export function stripTrailingHostSep(value, options) {
  if (typeof value !== "string" || !value) return "";
  const opts = normalizeOptions(options);
  const win = isWindowsPath(value, opts) || (opts && "windows" in opts ? !!opts.windows : isWindowsHost());
  if (!win) {
    if (/^\/+$/.test(value)) return "/";
    return value.replace(/\/+$/, "");
  }
  const driveRoot = /^([A-Za-z]:)([\\/])[\\/]*$/.exec(value);
  if (driveRoot) return driveRoot[1] + driveRoot[2];
  if (/^[\\/]+$/.test(value)) return value[0];
  return value.replace(/[\\/]+$/, "");
}

/** [directory with its trailing separator, base name], like diff-file-header splitPosixPath. */
export function splitPath(value, options) {
  const text = String(value ?? "");
  if (!isWin(text, options)) {
    const end = text.endsWith("/") ? text.length - 1 : text.length;
    const at = text.lastIndexOf("/", end - 1);
    return at < 0 ? ["", text] : [text.slice(0, at + 1), text.slice(at + 1)];
  }
  const end = /[\\/]$/.test(text) ? text.length - 1 : text.length;
  const at = Math.max(text.lastIndexOf("/", end - 1), text.lastIndexOf("\\", end - 1));
  if (at < 0) {
    const drive = /^[A-Za-z]:/.exec(text);
    return drive && text.length > 2 ? [drive[0], text.slice(2)] : ["", text];
  }
  return [text.slice(0, at + 1), text.slice(at + 1)];
}

/**
 * Split a host path into non-empty path segments (`/` and `\` on Windows-style paths; `/` only on POSIX paths).
 * Examples: `"C:\\Users\\me\\a.ts"` -> `["C:", "Users", "me", "a.ts"]`, `"/Users/me/a.ts"` -> `["Users", "me", "a.ts"]`.
 */
export function splitHostPath(value, options) {
  if (typeof value !== "string" || !value) return [];
  const opts = normalizeOptions(options);
  const win = isWindowsPath(value, opts) || (opts && "windows" in opts ? !!opts.windows : isWindowsHost());
  const cleaned = win ? stripExtended(value) : value;
  return cleaned.split(win ? /[\\/]+/ : /\/+/).filter(Boolean);
}

/** The last segment without trailing separators ("" for a root). */
export function pathBasename(value, options) {
  const text = String(value ?? "");
  const style = isWin(text, options) ? "win" : "posix";
  const parts = segments(text, style);
  const last = parts.at(-1) ?? "";
  return style === "win" && parts.length === 1 && /^[A-Za-z]:$/.test(last) ? "" : last;
}

/** The final path segment without trailing separators ("" for a root like `/` or `C:\`). */
export function hostBasename(value, options) {
  if (typeof value !== "string" || !value) return "";
  const opts = normalizeOptions(options);
  const win = isWindowsPath(value, opts) || (opts && "windows" in opts ? !!opts.windows : isWindowsHost());
  const cleaned = win ? stripExtended(value) : value;
  const parts = cleaned.split(win ? /[\\/]+/ : /\/+/).filter(Boolean);
  const last = parts.at(-1) ?? "";
  return win && parts.length === 1 && /^[A-Za-z]:$/.test(last) ? "" : last;
}

/** The parent directory ("" when there is none). */
export function pathDirname(value, options) {
  const [directory] = splitPath(String(value ?? "").replace(isWin(value, options) ? /(?<=.)[\\/]+$/ : /(?<=.)\/+$/, ""), options);
  if (!directory) return "";
  if (/^(?:[A-Za-z]:)?[\\/]$/.test(directory) || /^[A-Za-z]:$/.test(directory)) return directory;
  return directory.slice(0, -1);
}

/**
 * The parent directory of a host path, or `""` for a root (`/`, `C:\`, `\\server\share`) or bare filename.
 * Handles `\\?\`, drive paths, UNC shares, and POSIX paths cleanly on any host.
 */
export function hostDirname(value, options) {
  if (typeof value !== "string" || !value) return "";
  const opts = normalizeOptions(options);
  const win = isWindowsPath(value, opts) || (opts && "windows" in opts ? !!opts.windows : isWindowsHost());
  if (!win) {
    if (/^\/+$/.test(value)) return "";
    return pathDirname(value, { windows: false });
  }
  const cleaned = stripExtended(value);
  const trimmed = cleaned.replace(/(?<=.)[\\/]+$/, "");
  if (!trimmed || /^[A-Za-z]:$/.test(trimmed) || /^[\\/]$/.test(trimmed)) return "";
  if (UNC.test(trimmed) && trimmed.split(/[\\/]+/).filter(Boolean).length <= 2) return "";
  return pathDirname(cleaned, { windows: true });
}

/** A folder's display name: its base name, or the path itself for a root ("/", "C:\"). */
export function folderName(value, options) {
  return pathBasename(value, options) || String(value ?? "");
}

const encodePathSegments = (slashed) => slashed.split("/").map(encodeURIComponent).join("/");

/**
 * Convert an absolute host file path into a RFC 8089 `file://` URL.
 * - Windows drive paths (`C:\Users\me\100% #1?.png`, `c:/...`, `\\?\C:\...`) -> `file:///C:/Users/me/100%25%20%231%3F.png`
 * - Windows UNC paths (`\\server\share\a b.png`, `\\?\UNC\...`) -> `file://server/share/a%20b.png`
 * - POSIX paths (`/Users/me/a b#1?.png`) -> `file:///Users/me/a%20b%231%3F.png`
 * Properly percent-encodes `%`, `#`, `?`, spaces, and non-ASCII per path segment.
 */
export function filePathToUrl(filePath, options) {
  const raw = String(filePath ?? "");
  if (!raw) return "";
  const opts = normalizeOptions(options);
  const win = isWindowsPath(raw, opts) || isWin(raw, opts);
  if (!win) {
    const prefixed = raw.startsWith("/") ? raw : `/${raw}`;
    return `file://${encodePathSegments(prefixed)}`;
  }
  const text = stripExtended(raw);
  if (UNC.test(text)) {
    const [server, ...rest] = segments(text, "win");
    if (!server) return "file://";
    const encodedRest = rest.length ? "/" + rest.map(encodeURIComponent).join("/") : "";
    return `file://${encodeURIComponent(server)}${encodedRest}`;
  }
  const slashed = text.replace(/\\/g, "/");
  const drive = /^([A-Za-z]):(.*)$/.exec(slashed);
  if (drive) {
    const rest = drive[2] ? encodePathSegments(drive[2].startsWith("/") ? drive[2] : `/${drive[2]}`) : "/";
    return `file:///${drive[1].toUpperCase()}:${rest}`;
  }
  const rest = slashed.replace(/^\/+/, "");
  return `file:///${rest ? encodePathSegments(rest) : ""}`;
}

/**
 * The file:// URL of an absolute local path. POSIX: `file:///Users/me/a%20b.png` (unchanged). Windows:
 * `file:///C:/Users/me/a%20b.png`, `file://server/share/a.png` for UNC. '%' / '#' / '?' are percent-encoded per segment.
 */
export function toFileUrl(path, options) {
  const text = String(path ?? "");
  if (!text) return "file://";
  return filePathToUrl(text, options);
}

/**
 * Decode a `file://` URL back to a host filesystem path, or `null` for non-`file://` or invalid URLs.
 * - `file:///C:/foo%20bar` -> `C:\foo bar` (strips leading `/` before `C:`)
 * - `file:///C:/` -> `C:\`
 * - `file://server/share/foo%20bar` -> `\\server\share\foo bar`
 * - `file:///Users/me/foo%20bar` -> `/Users/me/foo bar`
 * Rejects percent-encoded `/` (`%2F`), NUL (`%00`), and on Windows paths percent-encoded `\` (`%5C`).
 */
export function urlToFilePath(fileUrl) {
  if (typeof fileUrl !== "string" || !fileUrl) return null;
  let parsed;
  try { parsed = new URL(fileUrl); } catch { return null; }
  if (parsed.protocol !== "file:") return null;
  if (/%2f|%00/i.test(parsed.pathname)) return null;
  let decoded;
  try { decoded = decodeURIComponent(parsed.pathname); } catch { return null; }
  if (parsed.hostname) {
    if (/%5c/i.test(parsed.pathname)) return null;
    let host;
    try { host = decodeURIComponent(parsed.hostname); } catch { host = parsed.hostname; }
    return `\\\\${host}${decoded.replace(/\//g, "\\")}`;
  }
  if (/^\/[A-Za-z]:(?:\/|$)/.test(decoded)) {
    if (/%5c/i.test(parsed.pathname)) return null;
    const stripped = decoded.slice(1);
    return stripped.length === 2 ? `${stripped}\\` : stripped.replace(/\//g, "\\");
  }
  return decoded;
}

/**
 * Build an editor deep-link URI such as `vscode://file/C:/path/to/file.js:10:2` (Windows)
 * or `vscode://file/Users/me/path/to/file.js:10:2` (macOS/POSIX).
 * Accepts `scheme` with or without `://` (`"vscode"` or `"vscode://"`).
 */
export function editorFileUri(scheme, filePath, line, col) {
  const rawScheme = String(scheme ?? "").trim();
  const rawPath = String(filePath ?? "");
  if (!rawScheme || !rawPath) return "";
  const prefix = rawScheme.endsWith("://") ? rawScheme : `${rawScheme.replace(/:+$/, "")}://`;
  const validLine = Number.isInteger(line) && line > 0;
  const validCol = validLine && Number.isInteger(col) && col > 0;
  const suffix = validLine ? `:${line}${validCol ? `:${col}` : ""}` : "";
  if (isWindowsPath(rawPath)) {
    const text = stripExtended(rawPath);
    if (UNC.test(text)) {
      const parts = segments(text, "win").map(encodeURIComponent);
      return `${prefix}file//${parts.join("/")}${suffix}`;
    }
    const slashed = text.replace(/\\/g, "/");
    const drive = /^([A-Za-z]):(.*)$/.exec(slashed);
    if (drive) {
      const rest = drive[2] ? encodePathSegments(drive[2].startsWith("/") ? drive[2] : `/${drive[2]}`) : "/";
      return `${prefix}file/${drive[1]}:${rest}${suffix}`;
    }
    const rel = slashed.replace(/^\/+/, "");
    return `${prefix}file/${encodePathSegments(rel)}${suffix}`;
  }
  const encoded = encodePathSegments(rawPath);
  const leading = encoded.startsWith("/") ? encoded : `/${encoded}`;
  return `${prefix}file${leading}${suffix}`;
}
