/**
 * codeDesktop/sideQuestion: the app's `/btw` side chat — a question over the
 * session's context that never enters the session. On ACP agents without a
 * native side question the bridge asks a throwaway session (no tools, the
 * system prompt below) whose only input is the thread's transcript, built here
 * from the bridge's own projection (the same transcript rules as the DeepSeek
 * bridge's side-question.js).
 */

export const SIDE_QUESTION_MAX_CONTEXT = 200_000
export const SIDE_QUESTION_MAX_TOKENS = 4096
export const SIDE_QUESTION_CHUNK_SIZE = 16_384
const ITEM_TEXT_MAX = 4_000
const OUTPUT_MAX = 1_500
const HEAD_OMITTED = '[earlier part omitted]\n\n'
const EMPTY_TRANSCRIPT = '(the session has no messages yet)'
export const SIDE_QUESTION_PROMPT_PREFIX = 'Side question (answer it from the session transcript above): '
export const ASIDE_PROMPT_PREFIX = 'Message typed by the user while you are working (reply immediately per the instructions inside):\n'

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

function earlierBlock(earlier) {
  return earlier.length ? `<earlier_side_questions>\n${earlier.map((entry) => `Q: ${entry.question}\nA: ${entry.answer}`).join('\n\n')}\n</earlier_side_questions>` : ''
}

/**
 * UTF-8 byte overhead of everything outside the transcript body in `sideQuestionPrompt`
 * (`<session_transcript>` wrapper, optional `<earlier_side_questions>`, separators, and trailing question).
 */
export function sideQuestionSuffixBytes({ history = [], question = '' } = {}) {
  const earlier = earlierBlock(validHistory(history))
  const wrapperBytes = Buffer.byteLength('<session_transcript>\n\n</session_transcript>', 'utf8')
  const historyBytes = earlier ? 2 + Buffer.byteLength(earlier, 'utf8') : 0
  const prefix = isAsideQuestionText(question) ? ASIDE_PROMPT_PREFIX : SIDE_QUESTION_PROMPT_PREFIX
  const questionBytes = 2 + Buffer.byteLength(`${prefix}${question ?? ''}`, 'utf8')
  return wrapperBytes + historyBytes + questionBytes
}

/**
 * Deterministic quantized head eviction (`SIDE_QUESTION_CHUNK_SIZE` = 16,384 chars / bytes,
 * whole-line snapped and surrogate/UTF-8 safe) so active >200K sessions preserve a stable
 * KV-cache prefix across ~16 KB of incremental turn growth while strictly honoring `maxChars` and `maxBytes`.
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
 * When `history` or `question` is supplied alongside `maxBytes`, reserves their exact UTF-8 byte
 * length plus wrappers so byte-clipping agents never truncate the trailing question.
 * @returns {{text: string, messages: number, truncated: boolean}}
 */
export function sessionTranscript(turns, max = SIDE_QUESTION_MAX_CONTEXT, { maxBytes = null, history, question } = {}) {
  const lines = []
  let messages = 0
  for (const turn of turns ?? []) for (const item of turn?.items ?? []) {
    const line = itemLines(item)
    if (!line) continue
    if (item.type === 'userMessage' || item.type === 'agentMessage') messages++
    lines.push(line)
  }
  const raw = lines.join('\n\n')
  const hasTrailing = history !== undefined || question !== undefined
  const effectiveMaxBytes = Number.isFinite(maxBytes) && maxBytes > 0
    ? (hasTrailing ? Math.max(1, maxBytes - sideQuestionSuffixBytes({ history: history ?? [], question: question ?? '' })) : maxBytes)
    : Infinity
  const { text, truncated } = evictHeadChunked(raw, { maxChars: max, maxBytes: effectiveMaxBytes })
  return { text, messages, truncated }
}

/**
 * Prefix-first single user message: `<session_transcript>`, optional `<earlier_side_questions>`,
 * then the side question once at the tail so transcript + history prefixes hit KV cache across `/btw` calls.
 * When `maxBytes` is provided, reserves the trailing suffix bytes before slicing `<session_transcript>`
 * so byte-clipping agents never truncate the trailing question.
 */
export function sideQuestionPrompt({ transcript, history = [], question, maxBytes = null }) {
  let earlier = validHistory(history)
  let body = transcript || EMPTY_TRANSCRIPT
  if (Number.isFinite(maxBytes) && maxBytes > 0) {
    while (earlier.length && sideQuestionSuffixBytes({ history: earlier, question }) + Buffer.byteLength(HEAD_OMITTED, 'utf8') > maxBytes) {
      earlier = earlier.slice(1)
    }
    const transcriptBudget = Math.max(1, maxBytes - sideQuestionSuffixBytes({ history: earlier, question }))
    if (Buffer.byteLength(body, 'utf8') > transcriptBudget) {
      const rawBody = body.startsWith(HEAD_OMITTED) ? body.slice(HEAD_OMITTED.length) : body
      body = evictHeadChunked(rawBody, { maxBytes: transcriptBudget }).text
    }
  }
  const parts = [`<session_transcript>\n${body}\n</session_transcript>`]
  const earlierText = earlierBlock(earlier)
  if (earlierText) parts.push(earlierText)
  const prefix = isAsideQuestionText(question) ? ASIDE_PROMPT_PREFIX : SIDE_QUESTION_PROMPT_PREFIX
  parts.push(`${prefix}${question}`)
  return parts.join('\n\n')
}
