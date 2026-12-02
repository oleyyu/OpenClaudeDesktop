/**
 * Claude Code's own session store: $CLAUDE_CONFIG_DIR (or ~/.claude)/projects/<cwd slug>/<session id>.jsonl.
 *
 *   slug          the cwd with every non-alphanumeric character turned into '-' (very long paths may be shortened
 *                 by Claude Code, so a session is also found by scanning every project folder for <id>.jsonl)
 *   entries       one JSON object per line: user / assistant (Anthropic message + uuid/parentUuid/isSidechain/cwd/
 *                 timestamp), attachment, system, custom-title {customTitle}, agent-name, ai-title {aiTitle},
 *                 summary {summary}, last-prompt, and bookkeeping lines (api-request*, queue-operation, …)
 *   conversation  the parentUuid chain ending at the last message (compaction continues via logicalParentUuid)
 */

import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { toolCallFields, planEntries, resultUpdate } from './tools.js'

const HEAD_BYTES = 256 * 1024
const TAIL_BYTES = 256 * 1024

export function configDir(env = process.env) {
  return env.CLAUDE_CONFIG_DIR || path.join(env.HOME || os.homedir(), '.claude')
}

export function projectsDir(env = process.env) {
  return path.join(configDir(env), 'projects')
}

export const cwdSlug = (cwd) => String(cwd).replace(/[^a-zA-Z0-9]/g, '-')

/** The session's transcript file, or null. */
export function findSessionFile(env, sessionId, cwd) {
  if (!/^[0-9a-f-]{8,}$/i.test(String(sessionId ?? ''))) return null
  const root = projectsDir(env)
  if (cwd) {
    const direct = path.join(root, cwdSlug(cwd), `${sessionId}.jsonl`)
    if (fs.existsSync(direct)) return direct
  }
  let dirs = []
  try { dirs = fs.readdirSync(root) } catch { return null }
  for (const dir of dirs) {
    const file = path.join(root, dir, `${sessionId}.jsonl`)
    if (fs.existsSync(file)) return file
  }
  return null
}

function readChunk(file, start, length) {
  const fd = fs.openSync(file, 'r')
  try {
    const buffer = Buffer.alloc(length)
    const read = fs.readSync(fd, buffer, 0, length, start)
    return buffer.subarray(0, read).toString('utf8')
  } finally {
    fs.closeSync(fd)
  }
}

function parseLines(text, { dropFirst = false, dropLast = false } = {}) {
  const lines = text.split('\n')
  if (dropFirst) lines.shift()
  if (dropLast) lines.pop()
  const out = []
  for (const line of lines) {
    if (!line.trim()) continue
    try { out.push(JSON.parse(line)) } catch {}
  }
  return out
}

/** Text of a user message as the user typed it, or null for tool results, meta lines and local-command echoes. */
export function userText(entry) {
  if (entry?.type !== 'user' || entry.isMeta || entry.isSidechain) return null
  const content = entry.message?.content
  let text = null
  if (typeof content === 'string') text = content
  else if (Array.isArray(content)) {
    if (content.some((block) => block?.type === 'tool_result')) return null
    text = content.filter((block) => block?.type === 'text').map((block) => block.text ?? '').join('\n')
  }
  if (!text || !text.trim()) return null
  const command = /<command-name>([^<]*)<\/command-name>/.exec(text)
  if (command) {
    const args = /<command-args>([\s\S]*?)<\/command-args>/.exec(text)?.[1]?.trim()
    return `${command[1].trim()}${args ? ` ${args}` : ''}`
  }
  if (/^\s*<(local-command-stdout|local-command-stderr|local-command-caveat|system-reminder|bash-stdout|bash-stderr)>/.test(text)) return null
  return text
}

/** {sessionId, cwd, title, updatedAt, createdAt, preview} for one transcript, or null when it holds no prompt. */
export function sessionSummary(file) {
  let stat
  try { stat = fs.statSync(file) } catch { return null }
  const head = readChunk(file, 0, Math.min(stat.size, HEAD_BYTES))
  const headEntries = parseLines(head, { dropLast: stat.size > HEAD_BYTES })
  const tailEntries = stat.size > HEAD_BYTES ? parseLines(readChunk(file, Math.max(0, stat.size - TAIL_BYTES), Math.min(stat.size, TAIL_BYTES)), { dropFirst: true }) : []
  const all = [...headEntries, ...tailEntries]
  let cwd = null
  let firstPrompt = null
  let createdAt = null
  let title = null
  let aiTitle = null
  let summary = null
  let lastPrompt = null
  for (const entry of all) {
    if (!cwd && typeof entry.cwd === 'string' && !entry.isSidechain) cwd = entry.cwd
    if (!createdAt && typeof entry.timestamp === 'string') createdAt = entry.timestamp
    if (!firstPrompt) firstPrompt = userText(entry)
    if (entry.type === 'custom-title' && typeof entry.customTitle === 'string' && entry.customTitle.trim()) title = entry.customTitle.trim()
    if (entry.type === 'ai-title' && typeof entry.aiTitle === 'string' && entry.aiTitle.trim()) aiTitle = entry.aiTitle.trim()
    if (entry.type === 'summary' && typeof entry.summary === 'string' && entry.summary.trim()) summary = entry.summary.trim()
    if (entry.type === 'last-prompt' && typeof entry.lastPrompt === 'string') lastPrompt = entry.lastPrompt
  }
  if (!firstPrompt && !title && !lastPrompt) return null
  const preview = (firstPrompt ?? lastPrompt ?? '').replace(/\s+/g, ' ').trim()
  return {
    sessionId: path.basename(file, '.jsonl'),
    cwd,
    title: title ?? aiTitle ?? summary ?? (preview ? (preview.length > 100 ? `${preview.slice(0, 99)}…` : preview) : null),
    updatedAt: new Date(stat.mtimeMs).toISOString(),
    createdAt: createdAt ?? new Date(stat.birthtimeMs || stat.mtimeMs).toISOString(),
    preview: preview.slice(0, 300),
  }
}

/** Every session (newest first), or those of one cwd. */
export function listSessions(env, { cwd = null } = {}) {
  const root = projectsDir(env)
  let dirs = []
  try { dirs = fs.readdirSync(root, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => entry.name) } catch { return [] }
  if (cwd) {
    const slug = cwdSlug(cwd)
    // Shortened slugs (long paths) still start with the slug's first 100 characters.
    dirs = dirs.filter((dir) => dir === slug || (slug.length > 200 && dir.startsWith(slug.slice(0, 100))))
  }
  const rows = []
  for (const dir of dirs) {
    let files = []
    try { files = fs.readdirSync(path.join(root, dir)).filter((name) => /^[0-9a-f-]{36}\.jsonl$/i.test(name)) } catch { continue }
    for (const name of files) {
      const row = sessionSummary(path.join(root, dir, name))
      if (!row) continue
      if (cwd && row.cwd && path.resolve(row.cwd) !== path.resolve(cwd)) continue
      rows.push(row)
    }
  }
  rows.sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))
  return rows
}

/** The conversation's entries in order (main thread only, following the last message's parent chain). */
export function conversationEntries(file) {
  let text
  try { text = fs.readFileSync(file, 'utf8') } catch { return [] }
  const entries = parseLines(text)
  const byUuid = new Map()
  let leaf = null
  for (const entry of entries) {
    if (typeof entry.uuid !== 'string' || entry.isSidechain) continue
    byUuid.set(entry.uuid, entry)
    if (entry.type === 'user' || entry.type === 'assistant') leaf = entry
  }
  if (!leaf) return []
  const chain = []
  const seen = new Set()
  let node = leaf
  while (node && !seen.has(node.uuid)) {
    seen.add(node.uuid)
    chain.push(node)
    const parent = node.parentUuid ?? node.logicalParentUuid ?? null
    node = parent ? byUuid.get(parent) : null
  }
  return chain.reverse()
}

/**
 * ACP session/update notifications replaying a transcript: user_message_chunk, agent_message_chunk,
 * agent_thought_chunk, tool_call (+ tool_call_update with the result), plan (TodoWrite).
 */
export function replayUpdates(file, { cwd } = {}) {
  const updates = []
  const names = new Map()
  for (const entry of conversationEntries(file)) {
    if (entry.type === 'user') {
      const content = entry.message?.content
      if (Array.isArray(content) && content.some((block) => block?.type === 'tool_result')) {
        for (const block of content) {
          if (block?.type !== 'tool_result') continue
          const name = names.get(block.tool_use_id)
          if (name === undefined || name === 'TodoWrite') continue
          updates.push(resultUpdate(block.tool_use_id, name, block, undefined))
        }
        continue
      }
      const text = userText(entry)
      if (text) updates.push({ sessionUpdate: 'user_message_chunk', content: { type: 'text', text } })
      if (Array.isArray(content)) {
        for (const block of content) {
          if (block?.type === 'image' && block.source?.type === 'base64') updates.push({ sessionUpdate: 'user_message_chunk', content: { type: 'image', mimeType: block.source.media_type, data: block.source.data } })
        }
      }
      continue
    }
    if (entry.type !== 'assistant') continue
    const blocks = Array.isArray(entry.message?.content) ? entry.message.content : []
    for (const block of blocks) {
      if (block?.type === 'text' && block.text) updates.push({ sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: block.text } })
      else if (block?.type === 'thinking' && block.thinking) updates.push({ sessionUpdate: 'agent_thought_chunk', content: { type: 'text', text: block.thinking } })
      else if (block?.type === 'tool_use' && typeof block.id === 'string') {
        names.set(block.id, block.name)
        if (block.name === 'TodoWrite') {
          updates.push({ sessionUpdate: 'plan', entries: planEntries(block.input) })
          continue
        }
        // History: no file reads for diffs (the file has changed since); the edit's own strings stand in.
        const fields = toolCallFields(block.name, block.input, { cwd: entry.cwd ?? cwd, withDiff: false })
        if (fields.kind === 'edit') fields.content = editSnippet(block.name, block.input, entry.cwd ?? cwd)
        updates.push({ sessionUpdate: 'tool_call', toolCallId: block.id, status: 'pending', ...fields })
      }
    }
  }
  return updates
}

function editSnippet(name, input, cwd) {
  const file = typeof input?.file_path === 'string' ? (path.isAbsolute(input.file_path) || !cwd ? input.file_path : path.resolve(cwd, input.file_path)) : null
  if (!file) return []
  if (name === 'Write') return [{ type: 'diff', path: file, oldText: null, newText: String(input.content ?? '') }]
  const edits = name === 'MultiEdit' ? (Array.isArray(input.edits) ? input.edits : []) : name === 'Edit' ? [input] : []
  return edits.map((edit) => ({ type: 'diff', path: file, oldText: String(edit.old_string ?? ''), newText: String(edit.new_string ?? ''), _meta: { kind: 'modify' } }))
}
