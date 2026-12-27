// Windows file-system and path helpers for codex-app-server and harness/bin/profile.mjs
// (self-contained inside harness so packaged resources/harness never reaches into app.asar).
//
// Matches app/electron/fs-paths.cjs semantics:
//   - Windows paths compare case-insensitively with `/` and `\` unified and `\\?\` / `\\?\UNC\` stripped.
//   - Non-Windows hosts preserve exact POSIX case-sensitive path comparisons.
//   - Windows file replaces retry transient EPERM / EBUSY / EACCES sharing errors (AV scanner, indexer, concurrent core).
import fs from 'node:fs'
import { posix, win32 } from 'node:path'

const api = (platform) => (platform === 'win32' ? win32 : posix)

/**
 * Strip Windows extended-length prefixes returned by Win32 / realpathSync.native:
 *   `\\?\UNC\server\share\...` -> `\\server\share\...`
 *   `\\?\C:\...` (or `//?/C:/...`) -> `C:\...` (or `C:/...`)
 * Device namespace paths (`\\.\...`, `\\?\Volume{...}`, `\\?\pipe\...`, `\\?\GLOBALROOT\...`) stay untouched.
 */
export function stripWinExtendedPrefix(value) {
  if (typeof value !== 'string' || !value) return ''
  const unc = /^[\\/]{2}\?[\\/]UNC[\\/](.*)$/i.exec(value)
  if (unc) return `\\\\${unc[1]}`
  const drive = /^[\\/]{2}\?[\\/]([A-Za-z]:(?:[\\/].*)?)$/.exec(value)
  if (drive) return drive[1]
  return value
}

/**
 * Canonical comparison key for a host path:
 * - On win32: strips `\\?\` / `\\?\UNC\`, normalizes `/` to `\`, strips trailing `\` except roots (`C:\`, `\\srv\sh\`), lowercases.
 * - On non-win32: `posix.normalize` with trailing `/` stripped except `/`, case-preserved.
 */
export function winPathKey(value, { platform = process.platform } = {}) {
  if (typeof value !== 'string' || !value) return ''
  if (platform !== 'win32') {
    const norm = posix.normalize(value)
    return norm.length > 1 && norm.endsWith('/') ? norm.replace(/\/+$/, '') : norm
  }
  const stripped = stripWinExtendedPrefix(value).replaceAll('/', '\\')
  const norm = win32.normalize(stripped)
  const root = win32.parse(norm).root
  const trimmed = norm.length > root.length && norm.endsWith('\\') ? norm.slice(0, -1) : norm
  return trimmed.toLowerCase()
}

/** Resolved comparison form: on win32 strips `\\?\`, resolves via win32.resolve, lowercases; elsewhere posix.resolve. */
export function comparableHostPath(value, { platform = process.platform } = {}) {
  if (typeof value !== 'string' || !value) return ''
  const input = platform === 'win32' ? stripWinExtendedPrefix(value) : value
  const resolved = api(platform).resolve(input)
  return platform === 'win32' ? resolved.toLowerCase() : resolved
}

/** Whether two paths name the same host path (Windows: case/separator-insensitive, `\\?\`-stripped; elsewhere exact). */
export function sameHostPath(a, b, { platform = process.platform } = {}) {
  const left = comparableHostPath(a, { platform })
  return Boolean(left) && left === comparableHostPath(b, { platform })
}

/**
 * Windows: true for Win32 device namespace paths (`\\.\...`, `//./...`, `\\?\Volume{...}`, `\\?\pipe\...`, etc.,
 * excluding extended drive `\\?\C:\...` and extended UNC `\\?\UNC\...`). Always false on non-win32.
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

/** Windows: true for UNC or device paths (`\\server\share`, `//server/share`, `\\?\...`, `\\.\...`). False elsewhere. */
export function isUncPath(value, { platform = process.platform } = {}) {
  return platform === 'win32' && typeof value === 'string' && /^[\\/]{2}/.test(value)
}

/**
 * Windows: true when `value` is a UNC or device path that must be refused before any filesystem syscall
 * (opening one triggers outbound SMB/WebDAV NTLM authentication). A session opened on a share (`cwd` or `roots`
 * is itself a non-device UNC path) keeps lexical descendants of that share; device and `\\?\` paths are always refused.
 * Always false on non-win32.
 */
export function isRemotePathRefused(value, { cwd, roots = [], platform = process.platform } = {}) {
  if (platform !== 'win32' || typeof value !== 'string') return false
  const trimmed = value.trim()
  if (!trimmed) return false
  if (isDevicePath(trimmed, { platform }) || /^[\\/]{2}\?(?:[\\/]|$)/.test(trimmed)) return true
  if (!isUncPath(trimmed, { platform })) return false
  const target = win32.resolve(trimmed).toLowerCase()
  const allowedRoots = [cwd, ...(Array.isArray(roots) ? roots : [])]
  for (const root of allowedRoots) {
    if (typeof root !== 'string') continue
    const cleanRoot = root.trim()
    if (!cleanRoot || !isUncPath(cleanRoot, { platform }) || isDevicePath(cleanRoot, { platform }) || /^[\\/]{2}\?(?:[\\/]|$)/.test(cleanRoot)) continue
    const base = win32.resolve(cleanRoot).toLowerCase()
    const prefix = base.endsWith('\\') ? base : `${base}\\`
    if (target === base || target.startsWith(prefix)) return false
  }
  return true
}

const RESERVED_WIN_NAME = /^(?:CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])$/i
const ILLEGAL_WIN_SEGMENT_CHARS = /[<>:"/\\|?*\x00-\x1f\x7f]/g

/** True when `name` is a Windows reserved DOS device name (CON, PRN, AUX, NUL, COM1-9, LPT1-9). */
export function isReservedWindowsName(name) {
  if (typeof name !== 'string') return false
  const trimmed = name.replace(/[. ]+$/, '')
  if (!trimmed) return false
  const stem = trimmed.split(/[.:]/, 1)[0].replace(/ +$/, '')
  return RESERVED_WIN_NAME.test(stem)
}

/** Sanitize one filename/path segment so it is valid on Windows NTFS/FAT filesystems. */
export function sanitizeWindowsSegment(segment, fallback = 'file') {
  let cleaned = (typeof segment === 'string' ? segment : '')
    .replace(ILLEGAL_WIN_SEGMENT_CHARS, '_')
    .replace(/[. ]+$/, '')
  if (!cleaned || cleaned === '.' || cleaned === '..') cleaned = fallback
  if (isReservedWindowsName(cleaned)) cleaned = `_${cleaned}`
  return cleaned
}

const RETRY_CODES = new Set(['EPERM', 'EBUSY', 'EACCES'])
const RETRY_DELAYS = [20, 50, 100, 200, 400]

const sleepSync = (ms) => {
  try {
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms)
  } catch {
    // SharedArrayBuffer unavailable: fall through without blocking
  }
}

/** fs.renameSync with bounded Windows backoff on transient EPERM / EBUSY / EACCES sharing errors. */
export function renameSyncRetry(from, to, { platform = process.platform, rename = fs.renameSync, wait = sleepSync, delays = RETRY_DELAYS } = {}) {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return rename(from, to)
    } catch (error) {
      if (platform !== 'win32' || !RETRY_CODES.has(error?.code) || attempt >= delays.length) throw error
      wait(delays[attempt])
    }
  }
}

/** fs.promises.rename with bounded Windows backoff on transient EPERM / EBUSY / EACCES sharing errors. */
export async function renameRetry(from, to, { platform = process.platform, rename = fs.promises.rename, wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms)), delays = RETRY_DELAYS } = {}) {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await rename(from, to)
    } catch (error) {
      if (platform !== 'win32' || !RETRY_CODES.has(error?.code) || attempt >= delays.length) throw error
      await wait(delays[attempt])
    }
  }
}
