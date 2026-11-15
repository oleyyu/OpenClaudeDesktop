/**
 * codeDesktop/thread/import: a conversation from another coding agent (OpenClaude Desktop's Import Chat History,
 * app/electron/chat-import) as a native Harness session the user continues here.
 *
 * The messages arrive already flattened to text (chat-import convert.mjs toDshSeed: tool calls and results folded into
 * the assistant's text, injected context and opaque reasoning dropped). They become the seed of a new session, the
 * way thread/fork seeds one (fork.js, dsh-session buildForkSeed): an exact, closed event prefix followed by the
 * `session/end-seed {inherited: true}` marker, with `inheritedEventCount` naming the cut. The header is seeded but
 * names no `parentSession`, so the thread is no fork (subagents.js threadLineage) and nothing hides the history
 * (index.js inheritedHistoryFor: only sub-agents hide it).
 *
 * Every turn has the shape the agent loop logs (dsh-agent-loop turn()/step()): `turn/start`, `step/start`, the human
 * `user/message` (source.kind 'user': a prompt bubble and the Codex turn id `turn-<message id>`, projection.js),
 * one settled `assistant/message` (`stream: []`, dsh-session assertAssistantSettlementShape), `step/end` and
 * `turn/end {reason: completed}`. That satisfies dsh-session's invariant checker (types/invariant.js validateEvent):
 * contiguous seqs from 0, one open turn and step at a time numbered 1.., step-scoped messages inside their step, and no
 * tool/call or tool/result at all, so no orphan pair. The first step also reserves surface node 0 with an empty
 * `system/message`, as the loop's first prompt does (SystemPromptProjection: "the first prompt, even empty, reserves
 * surface node 0"), so the system prompt the next live step renders replaces that node instead of landing after the
 * imported history.
 *
 * @module @code-desktop/dsh-codex-app-server/thread-import
 */

import { createAssistantMessage, createSystemMessage, createUserMessage } from '@deepseek-ai/dsh-llm'
import { invalidParams } from './transport.js'

// Hard bounds on one request (the app trims long conversations first: chat-import targets.mjs).
export const IMPORT_MAX_MESSAGES = 5000
export const IMPORT_MAX_CHARS = 4_000_000
// The prompt that opens a conversation whose first recorded message is the assistant's.
export const IMPORT_OPENING = '(Continuing a conversation imported from another coding agent.)'
const FIELD_MAX = 1000

/**
 * The request's messages as alternating turns: roles user / assistant only, blank texts dropped, consecutive messages
 * of one role joined (one prompt, one reply per turn), and a conversation that starts with a reply opened by
 * IMPORT_OPENING. A trailing prompt keeps no reply.
 * @param {unknown} raw params.messages
 * @returns {Array<{role: 'user' | 'assistant', text: string, ts?: number}>}
 * @throws INVALID_PARAMS for a missing, oversized or empty conversation
 */
export function importMessages(raw) {
  if (!Array.isArray(raw)) throw invalidParams('messages must be an array of {role, text}.')
  if (raw.length > IMPORT_MAX_MESSAGES) throw invalidParams(`An imported conversation can have at most ${IMPORT_MAX_MESSAGES} messages.`)
  let chars = 0
  const out = []
  for (const message of raw) {
    const role = message?.role
    if (role !== 'user' && role !== 'assistant') continue
    const text = typeof message.text === 'string' ? message.text.trim() : ''
    if (!text) continue
    chars += text.length
    if (chars > IMPORT_MAX_CHARS) throw invalidParams('The imported conversation is too long.')
    const ts = Number.isSafeInteger(message.ts) && message.ts > 0 ? message.ts : undefined
    const last = out.at(-1)
    if (last?.role === role) last.text += `\n\n${text}`
    else out.push({ role, text, ...(ts ? { ts } : {}) })
  }
  if (!out.length) throw invalidParams('The imported conversation has no messages.')
  if (out[0].role === 'assistant') out.unshift({ role: 'user', text: IMPORT_OPENING, ...(out[0].ts ? { ts: out[0].ts } : {}) })
  return out
}

/**
 * The seed events of an imported session.
 * @param {Array<{role: 'user' | 'assistant', text: string, ts?: number}>} messages importMessages' output
 * @param {{ provider: string, model: string, now?: number }} route the assistant messages' source (the new thread's route)
 * @returns {{ seed: object[], inheritedEventCount: number }} the events plus the inherited marker; the count excludes the marker
 */
export function importSeed(messages, { provider, model, now = Date.now() }) {
  if (typeof provider !== 'string' || !provider || typeof model !== 'string' || !model) throw new Error('importSeed needs the thread route (provider and model).')
  const events = []
  // Event times never go backwards and never pass now (a source clock ahead of this one).
  let clock = 0
  const timeOf = (ts) => {
    clock = Math.max(clock, Math.min(Number.isSafeInteger(ts) && ts > 0 ? ts : now, now))
    return clock
  }
  const push = (type, data, time, surface = false) => {
    events.push({ type, seq: events.length, time, data, ...(surface ? { surfaceOp: 'append' } : {}) })
  }
  let turn = 0
  for (let index = 0; index < messages.length; index++) {
    const prompt = messages[index]
    if (prompt.role !== 'user') continue
    const reply = messages[index + 1]?.role === 'assistant' ? messages[index + 1] : null
    turn += 1
    const started = timeOf(prompt.ts)
    push('turn/start', { turn }, started)
    push('step/start', { turn, step: 1 }, started)
    if (turn === 1) push('system/message', { turn, step: 1, message: createSystemMessage('') }, started, true)
    push('user/message', createUserMessage({ content: [{ type: 'text', text: prompt.text }], source: { kind: 'user' } }), started, true)
    const ended = reply ? timeOf(reply.ts) : started
    if (reply) {
      const message = createAssistantMessage({ content: [{ type: 'text', text: reply.text }], source: { provider, model } })
      push('assistant/message', { turn, step: 1, message, stream: [] }, ended, true)
    }
    push('step/end', { turn, step: 1 }, ended)
    push('turn/end', { turn, reason: { kind: 'completed' } }, ended)
  }
  const inheritedEventCount = events.length
  push('session/end-seed', { inherited: true }, clock || now)
  return { seed: events, inheritedEventCount }
}

/**
 * The provenance the bridge keeps with the thread (store.js threads.json `importedFrom`): plain short strings and an
 * import time, nothing else from the request.
 * @param {unknown} value params.importedFrom
 * @param {number} [now]
 * @returns {{ source: string, sourceId?: string, title?: string, sourcePath?: string, importedAt: number } | null}
 */
export function importedFromOf(value, now = Date.now()) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const text = (field) => (typeof value[field] === 'string' && value[field].trim() ? value[field].trim().slice(0, FIELD_MAX) : undefined)
  const source = text('source')
  if (!source) return null
  const out = { source }
  for (const field of ['sourceId', 'title', 'sourcePath']) {
    const entry = text(field)
    if (entry) out[field] = entry
  }
  out.importedAt = Number.isSafeInteger(value.importedAt) && value.importedAt > 0 ? value.importedAt : now
  return out
}
