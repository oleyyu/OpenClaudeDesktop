/**
 * Claude Code tool calls → ACP tool_call fields (kind, title, locations, content, rawInput, _meta).
 *
 * Every call carries _meta.claudeCode.toolName (and _meta.toolName, which server.js's plan-exit check reads), so the
 * bridge adapter can classify it (Task/Agent → sub-agent, …). Edit/Write/MultiEdit carry ACP diff blocks with the
 * whole file before and after when the file can be read, else the edited snippet.
 */

import fs from 'node:fs'
import path from 'node:path'

const MAX_DIFF_FILE = 2 * 1024 * 1024

const str = (value) => (typeof value === 'string' && value ? value : null)
const isRecord = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value)

function readText(file) {
  try {
    const stat = fs.statSync(file)
    if (!stat.isFile() || stat.size > MAX_DIFF_FILE) return undefined
    return fs.readFileSync(file, 'utf8')
  } catch (error) {
    return error?.code === 'ENOENT' ? null : undefined
  }
}

function abs(file, cwd) {
  if (!str(file)) return null
  return path.isAbsolute(file) || !cwd ? file : path.resolve(cwd, file)
}

/** old_string → new_string applied to `text` (null when old_string isn't there). */
function applyEdit(text, edit) {
  const oldString = typeof edit?.old_string === 'string' ? edit.old_string : null
  const newString = typeof edit?.new_string === 'string' ? edit.new_string : ''
  if (oldString === null || text === null || text === undefined) return null
  if (oldString === '') return text === '' ? newString : null
  if (!text.includes(oldString)) return null
  return edit.replace_all ? text.split(oldString).join(newString) : text.replace(oldString, () => newString)
}

/** The ACP diff blocks for an edit-family call (read when the call is announced, i.e. before it runs). */
export function diffContent(name, input, cwd) {
  const file = abs(input?.file_path ?? input?.notebook_path, cwd)
  if (!file) return []
  if (name === 'Write') {
    const before = readText(file)
    return [{ type: 'diff', path: file, oldText: before === undefined ? null : before, newText: typeof input.content === 'string' ? input.content : '' }]
  }
  const edits = name === 'MultiEdit' ? (Array.isArray(input.edits) ? input.edits : []) : name === 'Edit' ? [input] : []
  if (!edits.length) return []
  const before = readText(file)
  if (typeof before === 'string') {
    let after = before
    for (const edit of edits) {
      const next = applyEdit(after, edit)
      if (next === null) { after = null; break }
      after = next
    }
    if (after !== null) return [{ type: 'diff', path: file, oldText: before, newText: after, _meta: { kind: 'modify' } }]
  }
  return edits.map((edit) => ({ type: 'diff', path: file, oldText: String(edit.old_string ?? ''), newText: String(edit.new_string ?? ''), _meta: { kind: 'modify' } }))
}

const short = (text, max = 80) => {
  const line = String(text ?? '').replace(/\s+/g, ' ').trim()
  return line.length > max ? `${line.slice(0, max - 1)}…` : line
}

/**
 * The ACP fields for a Claude tool call.
 * @returns {{ kind: string, title: string, locations: Array<{path: string, line?: number}>, content: any[], rawInput: object, _meta: object }}
 */
export function toolCallFields(name, input, { cwd, parentToolUseId = null, withDiff = true } = {}) {
  const args = isRecord(input) ? input : {}
  const meta = { toolName: name, claudeCode: { toolName: name, ...(parentToolUseId ? { parentToolUseId } : {}) } }
  const base = { rawInput: args, _meta: meta, locations: [], content: [] }
  const file = abs(args.file_path ?? args.notebook_path ?? args.path, cwd)
  switch (name) {
    case 'Read': {
      const line = Number.isInteger(args.offset) ? args.offset : undefined
      return { ...base, kind: 'read', title: file ? `Read ${file}${args.offset ? ` (from line ${args.offset})` : ''}` : 'Read', locations: file ? [{ path: file, ...(line ? { line } : {}) }] : [] }
    }
    case 'Write':
      return { ...base, kind: 'edit', title: file ? `Write ${file}` : 'Write', locations: file ? [{ path: file }] : [], content: withDiff ? diffContent(name, args, cwd) : [] }
    case 'Edit':
    case 'MultiEdit':
      return { ...base, kind: 'edit', title: file ? `Edit ${file}` : 'Edit', locations: file ? [{ path: file }] : [], content: withDiff ? diffContent(name, args, cwd) : [] }
    case 'NotebookEdit':
      return { ...base, kind: 'edit', title: file ? `Edit notebook ${file}` : 'Edit notebook', locations: file ? [{ path: file }] : [] }
    case 'Bash':
      return { ...base, kind: 'execute', title: str(args.command) ? short(args.command, 120) : 'Bash', content: str(args.description) ? [{ type: 'content', content: { type: 'text', text: args.description } }] : [] }
    case 'BashOutput':
    case 'TaskOutput':
      return { ...base, kind: 'execute', title: 'Read background output' }
    case 'KillShell':
    case 'KillBash':
    case 'TaskStop':
      return { ...base, kind: 'execute', title: 'Stop background task' }
    case 'Glob':
      return { ...base, kind: 'search', title: `Find ${args.pattern ?? ''}${args.path ? ` in ${args.path}` : ''}`.trim(), locations: file ? [{ path: file }] : [] }
    case 'Grep':
      return { ...base, kind: 'search', title: `grep ${args.pattern ?? ''}${args.path ? ` ${args.path}` : ''}`.trim(), locations: file ? [{ path: file }] : [] }
    case 'LS':
      return { ...base, kind: 'search', title: file ? `List ${file}` : 'List', locations: file ? [{ path: file }] : [] }
    case 'WebFetch':
      return { ...base, kind: 'fetch', title: str(args.url) ? `Fetch ${args.url}` : 'Fetch' }
    case 'WebSearch':
      return { ...base, kind: 'fetch', title: str(args.query) ? `Search: ${short(args.query)}` : 'Web search' }
    case 'Task':
    case 'Agent':
      return { ...base, kind: 'think', title: str(args.description) ?? str(args.subagent_type) ?? 'Agent', content: str(args.prompt) ? [{ type: 'content', content: { type: 'text', text: args.prompt } }] : [] }
    case 'ExitPlanMode':
      return { ...base, kind: 'switch_mode', title: 'Ready to code?', content: str(args.plan) ? [{ type: 'content', content: { type: 'text', text: args.plan } }] : [] }
    case 'EnterPlanMode':
      return { ...base, kind: 'switch_mode', title: 'Enter plan mode' }
    case 'TodoWrite':
      return { ...base, kind: 'think', title: 'Update the task list' }
    case 'Skill':
      return { ...base, kind: 'other', title: str(args.skill) ? `Skill ${args.skill}` : 'Skill' }
    case 'AskUserQuestion':
      return { ...base, kind: 'other', title: 'Ask the user' }
    default: {
      const mcp = /^mcp__(.+?)__(.+)$/.exec(name)
      if (mcp) {
        meta.claudeCode.mcpServer = mcp[1]
        meta.claudeCode.mcpTool = mcp[2]
        return { ...base, kind: 'other', title: `${mcp[1]}: ${mcp[2]}` }
      }
      return { ...base, kind: 'other', title: name }
    }
  }
}

/** TodoWrite input → ACP plan entries. */
export function planEntries(input) {
  const todos = Array.isArray(input?.todos) ? input.todos : []
  const status = { pending: 'pending', in_progress: 'in_progress', completed: 'completed' }
  return todos
    .filter((todo) => todo && typeof todo.content === 'string')
    .map((todo) => ({ content: todo.content, status: status[todo.status] ?? 'pending', priority: todo.priority === 'high' || todo.priority === 'low' ? todo.priority : 'medium' }))
}

/** A tool_result block's content as text. */
export function resultText(content) {
  if (typeof content === 'string') return content
  if (Array.isArray(content)) return content.map((block) => (block?.type === 'text' ? block.text ?? '' : block?.type === 'image' ? '[image]' : '')).filter(Boolean).join('\n')
  return ''
}

/**
 * The tool_call_update for a finished call (a tool_result block). Edit-family successes keep their diff (no new
 * content: the bridge's fileChange item is built from the diff); everything else gets the result text.
 */
export function resultUpdate(toolUseId, name, block, toolUseResult) {
  const failed = block?.is_error === true
  const text = resultText(block?.content)
  const update = { sessionUpdate: 'tool_call_update', toolCallId: toolUseId, status: failed ? 'failed' : 'completed' }
  if (toolUseResult !== undefined) update.rawOutput = toolUseResult
  const editFamily = name === 'Edit' || name === 'Write' || name === 'MultiEdit' || name === 'NotebookEdit'
  if (!editFamily || failed) update.content = text ? [{ type: 'content', content: { type: 'text', text } }] : []
  if (name === 'Bash' && !failed && text) update.content = [{ type: 'content', content: { type: 'text', text } }]
  return update
}
