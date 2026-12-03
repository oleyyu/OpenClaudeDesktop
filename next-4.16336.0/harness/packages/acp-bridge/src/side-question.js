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
const ITEM_TEXT_MAX = 4_000
const OUTPUT_MAX = 1_500

export const SIDE_QUESTION_SYSTEM = [
  'You answer a quick side question about an ongoing coding session between a user and an AI agent.',
  'The session transcript is context only: it is read-only, you cannot run tools or change files, and nothing you say is added to the session.',
  'Answer the side question directly and concisely, in the language the user asks in. If the transcript does not contain what is needed, say so briefly.',
].join(' ')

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

/**
 * The main session as plain text, newest kept when it is too long.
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
  let text = lines.join('\n\n'), truncated = false
  if (text.length > max) { text = `[earlier part omitted]\n\n${text.slice(text.length - max)}`; truncated = true }
  // A byte budget too (an agent that cuts its input by bytes: CJK text is 3 bytes a character), newest kept.
  if (Number.isFinite(maxBytes) && maxBytes > 0 && Buffer.byteLength(text) > maxBytes) {
    const head = '[earlier part omitted]\n\n'
    const body = truncated ? text.slice(head.length) : text
    const room = Math.max(0, maxBytes - Buffer.byteLength(head))
    const bytes = Buffer.from(body)
    text = `${head}${bytes.subarray(bytes.length - room).toString('utf8').replace(/^�+/, '')}`
    truncated = true
  }
  return { text, messages, truncated }
}

/**
 * The single user message: the question, transcript, earlier side Q&A, then the question again. Named first as well, so
 * an agent that cuts a long message's end (Antigravity keeps about 192 KB of it) still knows what was asked.
 */
export function sideQuestionPrompt({ transcript, history = [], question }) {
  const parts = [`Side question (answer it from the session transcript below): ${question}`,
    `<session_transcript>\n${transcript || '(the session has no messages yet)'}\n</session_transcript>`]
  const earlier = history.filter((entry) => entry && typeof entry.question === 'string' && typeof entry.answer === 'string')
  if (earlier.length) parts.push(`<earlier_side_questions>\n${earlier.map((entry) => `Q: ${entry.question}\nA: ${entry.answer}`).join('\n\n')}\n</earlier_side_questions>`)
  parts.push(`Side question: ${question}`)
  return parts.join('\n\n')
}

