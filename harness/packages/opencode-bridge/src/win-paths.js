/**
 * Windows-aware file-system path, UNC/device-path guard, file-URL, BOM-safe JSON,
 * and retried atomic rename helpers for opencode-bridge (zero dependencies, pure ESM).
 *
 * On macOS / Linux (`platform !== 'win32'`), path comparisons keep their exact
 * case-sensitive POSIX semantics and UNC/device-path checks return false.
 */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const pathApi = (platform) => (platform === 'win32' ? path.win32 : path.posix)

/**
 * Strip Windows extended-length path prefixes returned by Win32 / fs.realpathSync.native:
 *   `\\?\UNC\server\share\...` -> `\\server\share\...`
 *   `\\?\C:\...` (or `//?/C:/...`) -> `C:\...` (or `C:/...`)
 * Device namespace paths (`\\.\...`, `\\?\Volume{...}`, `\\?\pipe\...`) are left untouched.
 */
export function stripWinExtendedPrefix(value) {
  if (typeof value !== 'string' || !value) return ''
  const unc = /^[\\/]{2}\?[\\/]UNC[\\/](.*)$/i.exec(value)
  if (unc) return '\\\\' + unc[1]
  const drive = /^[\\/]{2}\?[\\/]([A-Za-z]:(?:[\\/].*)?)$/.exec(value)
  if (drive) return drive[1]
  return value
}

/** True when `value` is a Windows-style absolute path (`C:\...`, `C:/...`, `\\server\share`). */
export function isWindowsStylePath(value) {
  return typeof value === 'string' && (/^[A-Za-z]:[\\/]/.test(value) || /^\\\\/.test(value))
}

/** True when `value` is an absolute path under `platform`. */
export function isAbsoluteHostPath(value, { platform = process.platform } = {}) {
  return typeof value === 'string' && Boolean(value) && pathApi(platform).isAbsolute(value)
}

/**
 * Canonical comparison key for a host path:
 * - On win32: strips `\\?\` / `\\?\UNC\`, converts `/` -> `\`, normalizes via `path.win32.normalize`,
 *   strips trailing `\` except for roots (`C:\`, `\\server\share\`, `\`), and lowercases.
 * - On non-win32: `path.posix.normalize` with trailing `/` stripped except for `/`, case-preserved.
 */
export function pathKey(value, { platform = process.platform } = {}) {
  if (typeof value !== 'string' || !value) return ''
  if (platform !== 'win32') {
    const norm = path.posix.normalize(value)
    return norm.length > 1 && norm.endsWith('/') ? norm.replace(/\/+$/, '') : norm
  }
  const stripped = stripWinExtendedPrefix(value).replace(/\//g, '\\')
  const norm = path.win32.normalize(stripped)
  const root = path.win32.parse(norm).root
  const trimmed = norm.length > root.length && norm.endsWith('\\') ? norm.slice(0, -1) : norm
  return trimmed.toLowerCase()
}

/** Resolved comparable form of a path (lowercased with `\` on win32; resolved POSIX elsewhere). */
export function comparablePath(value, { platform = process.platform } = {}) {
  if (typeof value !== 'string' || !value) return ''
  if (platform !== 'win32') return path.posix.resolve(value)
  const input = stripWinExtendedPrefix(value)
  return pathKey(path.win32.resolve(input), { platform: 'win32' })
}

/**
 * Canonical real path (sync): on Windows prefers `fsImpl.realpathSync.native` (expanding 8.3 short
 * names and canonicalizing drive/folder casing), strips `\\?\`, and for nonexistent leaves resolves
 * the longest existing ancestor and joins the remainder.
 */
export function realFormSync(value, { platform = process.platform, fsImpl = fs } = {}) {
  if (typeof value !== 'string' || !value) return ''
  const pApi = pathApi(platform)
  const raw = platform === 'win32' ? stripWinExtendedPrefix(value) : value
  const fn = platform === 'win32'
    ? (fsImpl?.realpathSync?.native || fsImpl?.realpathSync)
    : (fsImpl?.realpathSync || fsImpl?.realpathSync?.native)
  const strip = (s) => (platform === 'win32' ? stripWinExtendedPrefix(s) : s)
  if (typeof fn !== 'function') return pApi.resolve(raw)
  try { return strip(fn(raw)) } catch {}
  let cur = pApi.resolve(raw)
  if (cur !== raw) {
    try { return strip(fn(cur)) } catch {}
  }
  const tail = []
  for (;;) {
    const parent = pApi.dirname(cur)
    const base = pApi.basename(cur)
    if (parent === cur) return pApi.resolve(raw)
    if (base) tail.unshift(base)
    cur = parent
    try {
      const realAncestor = strip(fn(cur))
      return tail.length ? pApi.join(realAncestor, ...tail) : realAncestor
    } catch {}
  }
}

/** True when `a` and `b` name the same path lexically (case/separator-insensitive on win32). */
export function sameHostPath(a, b, { platform = process.platform } = {}) {
  if (typeof a !== 'string' || typeof b !== 'string' || !a || !b) return false
  const left = comparablePath(a, { platform })
  return Boolean(left) && left === comparablePath(b, { platform })
}

/** True when `a` and `b` name the same path lexically or after resolving symlinks / 8.3 short names. */
export function sameRealHostPath(a, b, { platform = process.platform, fsImpl = fs } = {}) {
  if (sameHostPath(a, b, { platform })) return true
  if (typeof a !== 'string' || typeof b !== 'string' || !a || !b) return false
  return sameHostPath(realFormSync(a, { platform, fsImpl }), realFormSync(b, { platform, fsImpl }), { platform })
}

/** Append one trailing separator without doubling drive/share/POSIX roots (`D:\`, `/`). */
export function withTrailingSep(folder, { platform = process.platform } = {}) {
  const sep = pathApi(platform).sep
  if (typeof folder !== 'string' || !folder) return sep
  if (platform === 'win32') return /[\\/]$/.test(folder) ? folder : folder + sep
  return folder.endsWith('/') ? folder : folder + sep
}

/**
 * True when `target` is equal to `root` or strictly inside `root`.
 * Handles Windows drive roots (`D:\` -> prefix `d:\`, never `d:\\`), UNC share roots, `\\?\`,
 * mixed `/` and `\`, and case-insensitivity on `win32`; exact case-sensitive containment elsewhere.
 */
export function pathInside(root, target, { platform = process.platform } = {}) {
  if (typeof root !== 'string' || typeof target !== 'string' || !root || !target) return false
  const pApi = pathApi(platform)
  const rawRoot = platform === 'win32' ? stripWinExtendedPrefix(root) : root
  const rawTarget = platform === 'win32' ? stripWinExtendedPrefix(target) : target
  if (!pApi.isAbsolute(rawRoot) || !pApi.isAbsolute(rawTarget)) return false
  const rootKey = pathKey(rawRoot, { platform })
  const targetKey = pathKey(rawTarget, { platform })
  if (!rootKey || !targetKey) return false
  if (targetKey === rootKey) return true
  const sep = pApi.sep
  const prefix = rootKey.endsWith(sep) ? rootKey : rootKey + sep
  return targetKey.startsWith(prefix)
}

/** `pathInside` lexically, or after canonicalizing symlinks / Windows 8.3 short names on both sides. */
export function pathInsideReal(root, target, { platform = process.platform, fsImpl = fs } = {}) {
  if (pathInside(root, target, { platform })) return true
  if (typeof root !== 'string' || typeof target !== 'string' || !root || !target) return false
  return pathInside(realFormSync(root, { platform, fsImpl }), realFormSync(target, { platform, fsImpl }), { platform })
}

/** Expand leading `~`, `~/`, and (on Windows) `~\` against `home`. */
export function expandHomePath(value, { home = os.homedir(), platform = process.platform } = {}) {
  if (typeof value !== 'string' || !value) return ''
  if (typeof home !== 'string' || !home) return value
  if (value === '~') return home
  if (value.startsWith('~/') || (platform === 'win32' && value.startsWith('~\\'))) {
    const rest = value.slice(2)
    return rest ? pathApi(platform).join(home, rest) : home
  }
  return value
}

/**
 * Windows: a Win32 device namespace path (`\\.\...`, `//./...`, `\\?\pipe\...`, `\\?\Volume{...}`,
 * `\\?\GLOBALROOT\...`, etc. — excluding extended local drive paths `\\?\C:\...` and extended UNC `\\?\UNC\...`).
 * Always false on non-win32.
 */
export function isDevicePath(value, { platform = process.platform } = {}) {
  if (platform !== 'win32' || typeof value !== 'string') return false
  if (/^[\\/]{2}\.(?:[\\/]|$)/.test(value)) return true
  if (/^[\\/]{2}\?(?:[\\/]|$)/.test(value)) {
    if (/^[\\/]{2}\?[\\/]UNC(?:[\\/]|$)/i.test(value)) return false
    if (/^[\\/]{2}\?[\\/][A-Za-z]:(?:[\\/]|$)/.test(value)) return false
    return true
  }
  return false
}

/**
 * Windows: a UNC or device path (`\\server\share`, `//server/share`, `\\?\...`, `\\.\...`).
 * Opening one makes Windows attempt SMB/WebDAV NTLM authentication. Always false on non-win32.
 */
export function isUncPath(value, { platform = process.platform } = {}) {
  return platform === 'win32' && typeof value === 'string' && /^[\\/]{2}/.test(value)
}

/**
 * True when a path must be refused before any fs call on Windows: any device namespace, raw `\\?\`
 * prefix, or UNC path (as given or resolved against `base`) that isn't lexically inside a trusted
 * root that is itself on a UNC share (`base` or one of `roots`). Always false on non-win32.
 */
export function remotePathRefused(value, { base, roots = [], platform = process.platform } = {}) {
  if (platform !== 'win32' || typeof value !== 'string' || !value) return false
  const clean = value.replace(/[\\/]\*+$/, '')
  if (isDevicePath(clean, { platform })) return true
  if (/^[\\/]{2}\?(?:[\\/]|$)/.test(clean)) return true
  const cleanBase = typeof base === 'string' && base && !isDevicePath(base, { platform })
    ? stripWinExtendedPrefix(base)
    : (typeof base === 'string' ? base : '')
  const resolved = cleanBase ? path.win32.resolve(cleanBase, clean) : clean
  if (isDevicePath(resolved, { platform })) return true
  if (!isUncPath(clean, { platform }) && !isUncPath(resolved, { platform })) return false
  return ![base, ...roots].some((root) => {
    if (typeof root !== 'string' || !root || isDevicePath(root, { platform })) return false
    const cleanRoot = stripWinExtendedPrefix(root)
    return isUncPath(cleanRoot, { platform }) && !isDevicePath(cleanRoot, { platform }) && pathInside(cleanRoot, resolved, { platform })
  })
}

export const REMOTE_PATH_REASON = 'Network (UNC) and Windows device paths (\\\\server\\share, \\\\.\\...) are blocked outside the workspace.'

/** Convert a local file path to a valid RFC 8089 `file:` URL (preserving `data:` and `file:` URIs). */
export function toFileUrl(file, { platform = process.platform } = {}) {
  const value = String(file ?? '')
  if (/^(?:data|file):/i.test(value)) return value
  const win = platform === 'win32' || isWindowsStylePath(value)
  const resolved = win ? path.win32.resolve(value) : path.posix.resolve(value)
  return pathToFileURL(resolved, { windows: win }).href
}

/** Strip a leading UTF-8/UTF-16 BOM (`\uFEFF`) from text. */
export function stripBom(text) {
  if (typeof text !== 'string') return ''
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text
}

/** Parse JSON after stripping any leading UTF-8/UTF-16 BOM. */
export function parseJsonBom(text) {
  return JSON.parse(stripBom(text))
}

const RETRY_CODES = new Set(['EPERM', 'EBUSY', 'EACCES'])
const RETRY_DELAYS = [20, 50, 100, 200, 400]
const sleepSync = (ms) => { try { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms) } catch {} }

/** `fs.renameSync` retried on Windows transient sharing/AV errors (`EPERM`/`EBUSY`/`EACCES`). */
export function renameSyncRetry(from, to, { platform = process.platform, rename = fs.renameSync, wait = sleepSync, delays = RETRY_DELAYS } = {}) {
  for (let attempt = 0; ; attempt += 1) {
    try { return rename(from, to) }
    catch (error) {
      if (platform !== 'win32' || !RETRY_CODES.has(error?.code) || attempt >= delays.length) throw error
      wait(delays[attempt])
    }
  }
}
