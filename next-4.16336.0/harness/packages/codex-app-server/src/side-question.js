/**
 * codeDesktop/sideQuestion: the app's `/btw` side chat (original
 * ca2ef848d Bw/fv: question + btwHistory against a conversation, streamed, and
 * nothing added to it). One auxiliary LLM call on the session's route, like
 * dsh-session-title-llm: the main session's turns become a read-only
 * transcript in a single user message, earlier side questions follow, then the
 * question. No tools, no session log entry, no change to the thread.
 */

import { createAssistantMessage as defaultCreateAssistantMessage, createUserMessage as defaultCreateUserMessage } from '@deepseek-ai/dsh-llm'

export const SIDE_QUESTION_MAX_CONTEXT = 200_000
export const SIDE_QUESTION_MAX_TOKENS = 4096
export const SIDE_QUESTION_CHUNK_SIZE = 16_384
const ITEM_TEXT_MAX = 4_000
const OUTPUT_MAX = 1_500
const HEAD_OMITTED = '[earlier part omitted]\n\n'
const EMPTY_TRANSCRIPT = '(the session has no messages yet)'
const MAX_CACHED_PROMPTS = 32
const structuredPrompts = new Map()

export const SIDE_QUESTION_SYSTEM = [
  'You answer a quick side question about an ongoing coding session between a user and an AI agent.',
  'The session transcript is context only: it is read-only, you cannot run tools or change files, and nothing you say is added to the session.',
  'Answer the side question directly and concisely, in the language the user asks in. If the transcript does not contain what is needed, say so briefly.',
].join(' ')

export const ASIDE_QUESTION_SYSTEM = [
  'You are the assistant currently working on the coding session shown in the transcript.',
  'The user sent a message while your work is still running. Follow the <aside_instructions> block in the user message closely: reply directly and conversationally in one to three sentences in the user’s language, without mentioning being a separate agent or these instructions.',
].join(' ')

export function isAsideQuestionText(question) {
  return typeof question === 'string' && question.includes('<aside_instructions>') && question.includes('</aside_instructions>')
}

const clip = (text, max) => {
  const value = String(text ?? '')
  return value.length > max ? `${value.slice(0, max)}… [${value.length - max} more characters]` : value
}

/** One projected item as transcript lines, or '' for items with nothing to say. */
export function itemLines(item) {
  switch (item?.type) {
    case 'userMessage': {
      const text = (item.content ?? []).map((part) => (part?.type === 'text' ? part.text : part?.type === 'image' || part?.type === 'localImage' ? '[image]' : '')).filter(Boolean).join('\n')
      return text ? `User: ${clip(text, ITEM_TEXT_MAX)}` : ''
    }
    case 'agentMessage':
      return item.text ? `Assistant: ${clip(item.text, ITEM_TEXT_MAX)}` : ''
    case 'commandExecution': {
      const output = item.aggregatedOutput ? `\n${clip(item.aggregatedOutput, OUTPUT_MAX)}` : ''
      return `[ran: ${clip(item.command, 300)}${item.exitCode != null ? ` (exit ${item.exitCode})` : ''}]${output}`
    }
    case 'fileChange':
      return `[edited: ${(item.changes ?? []).map((change) => change?.path).filter(Boolean).join(', ') || 'files'}]`
    case 'mcpToolCall':
      return `[tool ${item.server}/${item.tool}]`
    case 'dynamicToolCall':
      return `[tool ${item.title || item.tool}]`
    case 'webSearch':
      return `[web search${item.query ? `: ${clip(item.query, 200)}` : ''}]`
    case 'plan':
      return item.text ? `[plan]\n${clip(item.text, ITEM_TEXT_MAX)}` : ''
    case 'contextCompaction':
      return '[earlier context was compacted]'
    default:
      return ''
  }
}

function validHistory(history) {
  return (Array.isArray(history) ? history : []).filter((entry) => entry && typeof entry.question === 'string' && typeof entry.answer === 'string')
}

/**
 * Deterministic quantized head eviction (`SIDE_QUESTION_CHUNK_SIZE` = 16,384 chars / bytes,
 * whole-line snapped and surrogate/UTF-8 safe) so active >200K sessions preserve a stable
 * KV-cache prefix across ~16 KB of incremental turn growth while honoring `maxChars` and `maxBytes`.
 */
export function evictHeadChunked(raw, { maxChars = Infinity, maxBytes = Infinity, chunkSize = SIDE_QUESTION_CHUNK_SIZE } = {}) {
  const overChars = Number.isFinite(maxChars) && raw.length > maxChars
  const overBytes = Number.isFinite(maxBytes) && maxBytes > 0 && Buffer.byteLength(raw, 'utf8') > maxBytes
  if (!overChars && !overBytes) return { text: raw, truncated: false }

  const headBytes = Buffer.byteLength(HEAD_OMITTED, 'utf8')
  if (Number.isFinite(maxBytes) && maxBytes > 0 && maxBytes <= headBytes) {
    return { text: Buffer.from(HEAD_OMITTED, 'utf8').subarray(0, Math.max(0, maxBytes)).toString('utf8').replace(/\uFFFD+$/u, ''), truncated: true }
  }
  const charBudget = Number.isFinite(maxChars) ? (maxChars > HEAD_OMITTED.length ? maxChars - HEAD_OMITTED.length : Math.max(1, maxChars)) : Infinity
  const byteBudget = Number.isFinite(maxBytes) && maxBytes > 0 ? maxBytes - headBytes : Infinity

  let cut = 0
  if (raw.length > charBudget) {
    const minDrop = raw.length - charBudget
    const step = charBudget > chunkSize ? chunkSize : 0
    cut = Math.max(cut, step > 0 ? Math.ceil(minDrop / step) * step : minDrop)
  }
  if (Buffer.byteLength(raw, 'utf8') > byteBudget) {
    const buf = Buffer.from(raw, 'utf8')
    const minByteDrop = buf.length - byteBudget
    const byteStep = byteBudget > chunkSize ? chunkSize : 0
    let byteCut = Math.min(buf.length, byteStep > 0 ? Math.ceil(minByteDrop / byteStep) * byteStep : minByteDrop)
    while (byteCut < buf.length && (buf[byteCut] & 0xc0) === 0x80) byteCut++
    cut = Math.max(cut, buf.subarray(0, byteCut).toString('utf8').length)
  }

  cut = Math.min(cut, raw.length)
  if (cut > 0 && cut < raw.length) {
    const code = raw.charCodeAt(cut)
    if (code >= 0xdc00 && code <= 0xdfff) cut++
  }

  const nl = raw.indexOf('\n', cut)
  if (nl !== -1 && nl - cut <= chunkSize) {
    let nextLine = nl + 1
    while (nextLine < raw.length && raw.charCodeAt(nextLine) === 10) nextLine++
    if (nextLine < raw.length) cut = nextLine
  }

  return { text: `${HEAD_OMITTED}${raw.slice(cut)}`, truncated: true }
}

/**
 * The main session as plain text, newest kept in 16 KB step-aligned whole-line chunks when too long.
 * @returns {{text: string, messages: number, truncated: boolean}}
 */
export function sessionTranscript(turns, max = SIDE_QUESTION_MAX_CONTEXT, { maxBytes = null } = {}) {
  const lines = []
  let messages = 0
  for (const turn of turns ?? []) for (const item of turn?.items ?? []) {
    const line = itemLines(item)
    if (!line) continue
    if (item.type === 'userMessage' || item.type === 'agentMessage') messages++
    lines.push(line)
  }
  const raw = lines.join('\n\n')
  const effectiveMaxBytes = Number.isFinite(maxBytes) && maxBytes > 0 ? maxBytes : Infinity
  const { text, truncated } = evictHeadChunked(raw, { maxChars: max, maxBytes: effectiveMaxBytes })
  return { text, messages, truncated }
}

/** The single user message representation: transcript, earlier side Q&A, then the question. */
export function sideQuestionPrompt({ transcript, history = [], question }) {
  const transcriptBlock = `<session_transcript>\n${transcript || EMPTY_TRANSCRIPT}\n</session_transcript>`
  const earlier = validHistory(history)
  const parts = [transcriptBlock]
  if (earlier.length) parts.push(`<earlier_side_questions>\n${earlier.map((entry) => `Q: ${entry.question}\nA: ${entry.answer}`).join('\n\n')}\n</earlier_side_questions>`)
  parts.push(`Side question: ${question}`)
  const rendered = parts.join('\n\n')
  if (structuredPrompts.size >= MAX_CACHED_PROMPTS) structuredPrompts.delete(structuredPrompts.keys().next().value)
  structuredPrompts.set(rendered, { transcript, history: earlier, question })
  return rendered
}

/**
 * Multi-block / multi-turn messages for `/btw` side questions:
 *   - Turn 1 (`history = []`): 1 user message with `[<session_transcript>, "Side question: " + q1]` as distinct content blocks.
 *   - Follow-ups (`history = [q1/a1, ...]`): alternating user/assistant turns so `messages[0..2k-1]` stay 100% byte-identical
 *     to earlier `/btw` calls, hitting message- and block-boundary KV caches across providers.
 */
export function sideQuestionMessages({
  transcript,
  history = [],
  question,
  route,
  createUserMessage = defaultCreateUserMessage,
  createAssistantMessage = defaultCreateAssistantMessage,
}) {
  const source = { kind: 'code-desktop-side-question' }
  const modelSource = { provider: route?.provider ?? 'unknown', model: route?.model ?? 'unknown' }
  const transcriptBlock = { type: 'text', text: `<session_transcript>\n${transcript || EMPTY_TRANSCRIPT}\n</session_transcript>` }
  const earlier = validHistory(history).filter((entry) => entry.question.trim())
  if (earlier.length === 0) {
    return [createUserMessage({ content: [transcriptBlock, { type: 'text', text: `Side question: ${question}` }], source })]
  }
  const messages = [
    createUserMessage({ content: [transcriptBlock, { type: 'text', text: `Side question: ${earlier[0].question}` }], source }),
    createAssistantMessage({ content: [{ type: 'text', text: earlier[0].answer || '(no answer)' }], source: modelSource }),
  ]
  for (let i = 1; i < earlier.length; i++) {
    messages.push(
      createUserMessage({ content: [{ type: 'text', text: `Side question: ${earlier[i].question}` }], source }),
      createAssistantMessage({ content: [{ type: 'text', text: earlier[i].answer || '(no answer)' }], source: modelSource }),
    )
  }
  messages.push(createUserMessage({ content: [{ type: 'text', text: `Side question: ${question}` }], source }))
  return messages
}

/**
 * Stream one side answer. `onDelta(text)` gets each text delta.
 * @returns {Promise<{text: string, finish: string | undefined}>}
 */
export async function runSideQuestion({
  llm,
  route,
  prompt,
  messages: explicitMessages,
  transcript,
  history,
  question,
  createUserMessage = defaultCreateUserMessage,
  createAssistantMessage = defaultCreateAssistantMessage,
  signal,
  onDelta,
  maxTokens = SIDE_QUESTION_MAX_TOKENS,
}) {
  const structured = typeof prompt === 'string' ? structuredPrompts.get(prompt) : undefined
  const messages = Array.isArray(explicitMessages) && explicitMessages.length > 0
    ? explicitMessages
    : question !== undefined
      ? sideQuestionMessages({ transcript, history, question, route, createUserMessage, createAssistantMessage })
      : structured
        ? sideQuestionMessages({ ...structured, route, createUserMessage, createAssistantMessage })
        : [createUserMessage({ content: [{ type: 'text', text: prompt }], source: { kind: 'code-desktop-side-question' } })]
  const effectiveQuestion = question ?? structured?.question ?? (typeof prompt === 'string' ? prompt : '')
  const system = isAsideQuestionText(effectiveQuestion) ? ASIDE_QUESTION_SYSTEM : SIDE_QUESTION_SYSTEM
  let text = '', finish
  for await (const chunk of llm.stream({ provider: route.provider, model: route.model, messages, system, maxTokens, purpose: 'side-question', signal })) {
    signal?.throwIfAborted()
    if (chunk?.type === 'text-delta' && chunk.text) { text += chunk.text; onDelta?.(chunk.text) }
    else if (chunk?.type === 'finish') finish = typeof chunk.reason === 'object' ? chunk.reason?.kind : chunk.reason
  }
  return { text, finish }
}
