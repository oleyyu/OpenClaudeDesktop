// The whole session log for /export (codeDesktop/sessionLog/export): the official client's ZIP of the session, its
// sub-agent sessions and their attachments (dsh-session-log-export), written to a path the app's save dialog chose.
// Written to a temporary file beside it first, so a failed export never leaves a partial .zip.
//
// On Windows:
//   - dsh-session-log-export's mediaEntryPath emits `media/sha256:<hex>.<ext>`, whose `:` is illegal on NTFS and
//     breaks Explorer / Expand-Archive (and `fileEntryPath` leaves `[<>:"|?*]` / DOS reserved names unsanitized).
//     We stream `sessionLogZipEntries` through fflate with Windows-safe entry paths while keeping macOS verbatim.
//   - Replacing an existing `.zip` retries transient EPERM / EBUSY / EACCES sharing errors (renameRetry).
import { randomUUID } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { Zip, ZipDeflate } from 'fflate'
import { RpcError } from './transport.js'
import { renameRetry, sanitizeWindowsSegment } from './win-fs.js'

const PUSH_CHUNK_CODE_UNITS = 65536
const PUSH_CHUNK_BYTES = 65536
const RESPONSE_HIGH_WATER_MARK_BYTES = 65536

let exporter = null
async function loadExporter() {
  exporter ??= import('@deepseek-ai/dsh-session-log-export').catch(() => null)
  return exporter
}

/**
 * Rewrite one session-log ZIP entry path so it extracts cleanly on Windows:
 *   - `media/sha256:<hex>.<ext>` -> `media/<hex>.<ext>` (matching `fileEntryPath`'s digest stripping);
 *   - every path segment has Windows-illegal chars (`<>:"/\|?*`, control chars), trailing dots/spaces, and
 *     reserved DOS device names neutralized;
 *   - optional `seen` Set prevents case-insensitive entry collisions inside one archive.
 */
export function sanitizeZipEntryPath(entryPath, seen) {
  const rawSegments = String(entryPath ?? '').split('/').filter((segment) => segment.length > 0)
  const segments = rawSegments.map((segment, index) => {
    const value = index === 1 && rawSegments[0] === 'media'
      ? segment.replace(/^sha256:/iu, '')
      : segment
    return sanitizeWindowsSegment(value, 'file')
  })
  const base = segments.length > 0 ? segments.join('/') : 'file'
  if (!(seen instanceof Set)) return base
  let candidate = base
  let suffix = 1
  while (seen.has(candidate.toLowerCase())) {
    suffix += 1
    const slash = base.lastIndexOf('/')
    const dir = slash >= 0 ? base.slice(0, slash + 1) : ''
    const leaf = slash >= 0 ? base.slice(slash + 1) : base
    const dot = leaf.lastIndexOf('.')
    candidate = dot > 0
      ? `${dir}${leaf.slice(0, dot)}_${suffix}${leaf.slice(dot)}`
      : `${dir}${leaf}_${suffix}`
  }
  seen.add(candidate.toLowerCase())
  return candidate
}

class CapacityGate {
  releasePending = undefined

  async wait(controller, signal) {
    signal?.throwIfAborted()
    if (controller.desiredSize === null || controller.desiredSize > 0) return
    await new Promise((resolve) => {
      const release = () => {
        this.releasePending = undefined
        signal?.removeEventListener('abort', release)
        resolve()
      }
      this.releasePending = release
      signal?.addEventListener('abort', release, { once: true })
    })
    signal?.throwIfAborted()
  }

  pulled() {
    this.releasePending?.()
  }
}

async function pushArtifactChunks(deflate, content, controller, capacity, signal) {
  const encoder = new TextEncoder()
  let offset = 0
  let finalChunk
  do {
    signal?.throwIfAborted()
    let end = Math.min(offset + PUSH_CHUNK_CODE_UNITS, content.length)
    if (end < content.length && end - offset > 1) {
      const last = content.charCodeAt(end - 1)
      if (last >= 0xd800 && last <= 0xdbff) end -= 1
    }
    finalChunk = end >= content.length
    deflate.push(encoder.encode(content.slice(offset, end)), finalChunk)
    offset = end
    await capacity.wait(controller, signal)
  } while (!finalChunk)
}

async function pushBinaryChunks(deflate, data, controller, capacity, signal) {
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data)
  let offset = 0
  do {
    signal?.throwIfAborted()
    const end = Math.min(offset + PUSH_CHUNK_BYTES, bytes.byteLength)
    const finalChunk = end >= bytes.byteLength
    deflate.push(bytes.subarray(offset, end), finalChunk)
    offset = end
    await capacity.wait(controller, signal)
  } while (offset < bytes.byteLength)
}

async function pushStreamChunks(deflate, chunks, controller, capacity, signal) {
  for await (const chunk of chunks) {
    signal?.throwIfAborted()
    if (chunk.byteLength === 0) continue
    deflate.push(chunk, false)
    await capacity.wait(controller, signal)
  }
  signal?.throwIfAborted()
  deflate.push(new Uint8Array(), true)
  await capacity.wait(controller, signal)
}

/** Stream `sessionLogZipEntries` into a ZIP whose entry paths are Windows-safe. */
export function streamWindowsSafeSessionLogZip(entries, { level = 6, signal } = {}) {
  const consumerAbort = new AbortController()
  const producerSignal = signal ? AbortSignal.any([signal, consumerAbort.signal]) : consumerAbort.signal
  let zip
  let terminated = false
  const capacity = new CapacityGate()
  const terminateZip = () => {
    if (!zip || terminated) return
    terminated = true
    zip.terminate()
  }
  return new ReadableStream({
    start(controller) {
      const archive = new Zip((error, data, final) => {
        if (error) {
          controller.error(error)
          return
        }
        if (data.byteLength > 0) controller.enqueue(data)
        if (final) controller.close()
      })
      zip = archive
      ;(async () => {
        const seen = new Set()
        try {
          for await (const entry of entries) {
            producerSignal.throwIfAborted()
            const safePath = sanitizeZipEntryPath(entry.path, seen)
            const deflate = new ZipDeflate(safePath, { level })
            archive.add(deflate)
            if ('content' in entry) await pushArtifactChunks(deflate, entry.content, controller, capacity, producerSignal)
            else if ('data' in entry) await pushBinaryChunks(deflate, entry.data, controller, capacity, producerSignal)
            else await pushStreamChunks(deflate, entry.chunks, controller, capacity, producerSignal)
          }
          archive.end()
        } catch (error) {
          terminateZip()
          controller.error(error instanceof Error ? error : new Error(String(error)))
        }
      })()
    },
    pull() {
      capacity.pulled()
    },
    cancel(reason) {
      consumerAbort.abort(reason instanceof Error ? reason : new Error('session log export stream cancelled'))
      terminateZip()
    },
  }, {
    highWaterMark: RESPONSE_HIGH_WATER_MARK_BYTES,
    size: (chunk) => chunk.byteLength,
  })
}

/** Whether the runtime has the services the export reads (session query, persistence, attachments). */
export function sessionLogExportReady(ctx) {
  return Boolean(ctx.get('sessionQuery') && ctx.get('sessionPersistence') && ctx.get('attachments'))
}

export async function exportSessionLog(ctx, sessionId, target, { platform = process.platform, exporterModule, renameOptions } = {}) {
  const module = exporterModule ?? await loadExporter()
  if (!module || !sessionLogExportReady(ctx)) throw new RpcError(-32601, 'This core can’t export session logs.')
  const deps = module.sessionLogExportDeps(ctx)
  const controller = new AbortController()
  await module.flushLiveSessionLog(deps, sessionId, controller.signal)
  const root = await module.readSessionLogText(deps.sessionPersistence, sessionId, controller.signal)
  if (root === undefined) throw new RpcError(-32600, 'This session has no stored log yet.')
  const temp = path.join(path.dirname(target), `.${path.basename(target)}.${process.pid}.${randomUUID().slice(0, 8)}.partial`)
  try {
    const exportDeps = { sessionQuery: deps.sessionQuery, sessionPersistence: deps.sessionPersistence, attachments: deps.attachments, sessions: deps.sessions }
    const level = module.DEFAULT_SESSION_LOG_COMPRESSION_LEVEL ?? 6
    const stream = platform === 'win32' && typeof module.sessionLogZipEntries === 'function'
      ? streamWindowsSafeSessionLogZip(module.sessionLogZipEntries(exportDeps, root, sessionId, true, controller.signal), { level, signal: controller.signal })
      : module.streamSessionLogZip(exportDeps, root, sessionId, true, level, controller.signal)
    await pipeline(Readable.fromWeb(stream), fs.createWriteStream(temp, { mode: 0o600 }))
    await renameRetry(temp, target, { platform, ...renameOptions })
  } catch (error) {
    controller.abort()
    try { fs.rmSync(temp, { force: true }) } catch {}
    throw error instanceof RpcError ? error : new RpcError(-32000, `The session log couldn’t be exported: ${error?.message ?? error}`)
  }
  return { path: target, bytes: fs.statSync(target).size, filename: module.sessionLogZipFilename(sessionId) }
}
