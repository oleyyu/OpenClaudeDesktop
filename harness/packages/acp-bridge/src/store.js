/**
 * The bridge's own data in CODE_DESKTOP_BRIDGE_STATE (one folder per core):
 *
 *   index.json            thread id (= ACP session id) → metadata: cwd, name,
 *                         archived, deleted, created/updated, model, effort,
 *                         lineage, the thread's OpenClaude Desktop settings
 *                         (permission, tools, customization)
 *   threads/<id>.json     the thread's Codex turns as the bridge projected them
 *                         (history after a restart without replaying the agent)
 *   usage.json            token ledger by local day and model (usage.js)
 *   cache.json            agent facts worth keeping between runs (models)
 *   threads/<id>/         per-thread launch files (system prompt, settings overlay)
 *
 * Every write is a temp file + rename, so a crash never leaves half a file.
 */

import fs from 'node:fs'
import path from 'node:path'

function readJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')) } catch { return fallback }
}

function readIndex(file) {
  let text
  try {
    text = fs.readFileSync(file, 'utf8')
  } catch (error) {
    if (error?.code === 'ENOENT') return { ok: true, missing: true, threads: {} }
    return { ok: false, corrupt: true }
  }
  try {
    const parsed = JSON.parse(text)
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed) && parsed.threads && typeof parsed.threads === 'object' && !Array.isArray(parsed.threads)) {
      return { ok: true, missing: false, threads: parsed.threads }
    }
  } catch {}
  return { ok: false, corrupt: true }
}

function backupCorrupt(file) {
  try {
    if (!fs.existsSync(file) || !fs.statSync(file).isFile()) return
    const target = fs.existsSync(`${file}.corrupt`) ? `${file}.${Date.now()}.corrupt` : `${file}.corrupt`
    fs.copyFileSync(file, target)
  } catch {}
}

export const BACKUP_THROTTLE_MS = 30_000
const backupLastWriteAt = new Map()

const RETRY_CODES = new Set(['EPERM', 'EBUSY', 'EACCES'])
const RETRY_DELAYS = [20, 50, 100, 200, 400]
const sleepSync = (ms) => { try { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms) } catch {} }

/** fs.renameSync with brief retries on Windows' transient sharing errors (AV/indexer/concurrent reader). */
export function renameSyncRetry(from, to, { platform = process.platform, rename = fs.renameSync, wait = sleepSync, delays = RETRY_DELAYS } = {}) {
  for (let attempt = 0; ; attempt += 1) {
    try { return rename(from, to) } catch (error) {
      if (platform !== 'win32' || !RETRY_CODES.has(error?.code) || attempt >= delays.length) throw error
      wait(delays[attempt])
    }
  }
}

let tempSeq = 0
export function writeAtomicText(file, text) {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  const temp = `${file}.${process.pid}.${Date.now()}.${++tempSeq}.tmp`
  try {
    fs.writeFileSync(temp, text)
    renameSyncRetry(temp, file)
  } catch (error) {
    try { fs.rmSync(temp, { force: true }) } catch {}
    throw error
  }
}

export function shouldWriteBackup(backupFile, { force = false, now = Date.now() } = {}) {
  if (force) return true
  const key = path.resolve(backupFile)
  const lastAt = backupLastWriteAt.get(key)
  return lastAt === undefined || now - lastAt >= BACKUP_THROTTLE_MS || !fs.existsSync(backupFile)
}

export function writeBackupText(backupFile, text, now = Date.now()) {
  const key = path.resolve(backupFile)
  if (backupLastWriteAt.size >= 512 && !backupLastWriteAt.has(key)) {
    backupLastWriteAt.delete(backupLastWriteAt.keys().next().value)
  }
  writeAtomicText(backupFile, text)
  backupLastWriteAt.set(key, now)
}

export function writeJson(file, value) {
  const text = JSON.stringify(value)
  writeAtomicText(file, text)
  return text
}

const safeId = (id) => {
  const raw = String(id ?? '')
  if (!raw) return '~empty'
  const encoded = raw.replace(/[^A-Za-z0-9._-]/g, (ch) => `~${ch.charCodeAt(0).toString(16)}`)
  if (encoded === '.' || encoded === '..' || encoded.startsWith('.')) {
    return encoded.replace(/^\.+/, (dots) => '~2e'.repeat(dots.length))
  }
  return encoded
}

export class ThreadStore {
  constructor(dir) {
    this.dir = dir
    this.indexFile = path.join(dir, 'index.json')
    this.backupFile = path.join(dir, 'index.json.bak')
    this.cacheFile = path.join(dir, 'cache.json')
    fs.mkdirSync(path.join(dir, 'threads'), { recursive: true })
    const index = readIndex(this.indexFile)
    if (index.ok) {
      this.threads = index.threads
      this.recoveredFromBackup = false
    } else {
      backupCorrupt(this.indexFile)
      const bak = readIndex(this.backupFile)
      this.threads = bak.ok && !bak.missing ? bak.threads : {}
      this.recoveredFromBackup = Boolean(bak.ok && !bak.missing)
    }
    this.cache = readJson(this.cacheFile, {})
    this.dirty = new Map()
    this.removed = new Set()
    this.timer = null
    this.pendingBackupText = null
  }

  get(id) {
    return this.threads[id] ?? {}
  }

  has(id) {
    return Object.hasOwn(this.threads, id)
  }

  update(id, patch) {
    const next = { ...this.threads[id], ...patch }
    for (const [key, value] of Object.entries(patch)) if (value === undefined) delete next[key]
    this.threads[id] = next
    const pending = this.dirty.get(id) ?? {}
    for (const [key, value] of Object.entries(patch)) pending[key] = value
    this.dirty.set(id, pending)
    this.schedule()
    return next
  }

  remove(id) {
    delete this.threads[id]
    this.dirty.delete(id)
    this.removed.add(id)
    this.schedule()
    try { fs.rmSync(this.historyFile(id), { force: true }) } catch {}
    try { fs.rmSync(this.threadDir(id), { recursive: true, force: true }) } catch {}
  }

  ids() {
    return Object.keys(this.threads)
  }

  schedule() {
    if (this.timer) return
    this.timer = setTimeout(() => this._flush(false), 50)
    this.timer.unref?.()
  }

  flush() {
    this._flush(true)
  }

  _flush(forceBackup = false) {
    clearTimeout(this.timer)
    this.timer = null
    if (!this.dirty.size && !this.removed.size && !this.recoveredFromBackup && fs.existsSync(this.indexFile)) {
      if (forceBackup && this.pendingBackupText !== null) {
        try {
          writeBackupText(this.backupFile, this.pendingBackupText)
          this.pendingBackupText = null
        } catch {}
      }
      return
    }
    const disk = readIndex(this.indexFile)
    let merged
    if (disk.ok && !disk.missing) {
      merged = { ...disk.threads }
    } else if (disk.corrupt) {
      backupCorrupt(this.indexFile)
      const bak = readIndex(this.backupFile)
      merged = bak.ok && !bak.missing ? { ...bak.threads } : { ...this.threads }
    } else {
      merged = { ...this.threads }
    }
    for (const id of this.removed) delete merged[id]
    for (const [id, patch] of this.dirty) {
      if (this.removed.has(id)) {
        if (Object.hasOwn(this.threads, id)) merged[id] = { ...this.threads[id] }
      } else {
        const next = { ...(merged[id] ?? this.threads[id] ?? {}), ...patch }
        for (const [key, value] of Object.entries(patch)) if (value === undefined) delete next[key]
        merged[id] = next
      }
    }
    const payload = { version: 1, threads: merged }
    const text = JSON.stringify(payload)
    try {
      writeAtomicText(this.indexFile, text)
      this.threads = merged
      this.dirty.clear()
      this.removed.clear()
      this.recoveredFromBackup = false
      const now = Date.now()
      if (shouldWriteBackup(this.backupFile, { force: forceBackup, now })) {
        try {
          writeBackupText(this.backupFile, text, now)
          this.pendingBackupText = null
        } catch {
          this.pendingBackupText = text
        }
      } else {
        this.pendingBackupText = text
      }
    } catch (error) {
      try { process.stderr.write(`acp-bridge: could not save ${this.indexFile}: ${error?.message ?? error}\n`) } catch {}
    }
  }

  _inThreadsDir(name) {
    const root = path.resolve(this.dir, 'threads')
    const target = path.resolve(root, name)
    if (target === root || !target.startsWith(root + path.sep)) {
      throw new Error(`Invalid thread path: ${name}`)
    }
    return target
  }

  historyFile(id) {
    return this._inThreadsDir(`${safeId(id)}.json`)
  }

  threadDir(id) {
    return this._inThreadsDir(safeId(id))
  }

  readHistory(id) {
    return readJson(this.historyFile(id), null)
  }

  writeHistory(id, history) {
    writeJson(this.historyFile(id), history)
  }

  setCache(key, value) {
    this.cache[key] = value
    try { writeJson(this.cacheFile, this.cache) } catch (error) {
      try { process.stderr.write(`acp-bridge: could not save ${this.cacheFile}: ${error?.message ?? error}\n`) } catch {}
    }
  }
}
