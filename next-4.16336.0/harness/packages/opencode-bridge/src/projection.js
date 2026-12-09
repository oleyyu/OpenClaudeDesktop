/**
 * OpenCode session history → Codex turns and items, and live SSE events →
 * Codex notifications.
 *
 *   thread           OpenCode session (ses_…)
 *   turn             one user message (its id) and every assistant message whose
 *                    parentID is it; a steered message (turn/steer) and OpenCode's
 *                    synthetic user messages (plan_exit's "Execute the plan") join the
 *                    turn that was running
 *   userMessage      the user message's parts (or the Codex input the bridge remembered)
 *   agentMessage     text part              reasoning   reasoning part
 *   commandExecution bash, and read/glob/grep/list as file-tool rows (commandActions)
 *   imageView        view_image (MiMo), or a read that returned an image, once it completed
 *   fileChange       edit / write / apply_patch / multiedit / notebook_edit (unified diffs)
 *   mcpToolCall      <server>_<tool> of a configured MCP server
 *   webSearch        webfetch / websearch / codesearch
 *   collabAgentToolCall  task (OpenCode) / actor spawn|run (MiMo): the child session
 *                    is a spawned thread (parentThreadId)
 *   dynamicToolCall  everything else (todowrite as todo_write, question as
 *                    ask_user_question, plan_exit as exit_plan_mode, skill …)
 *   exec (MiMo)      on GPT models MiMo offers only `exec` (a script calling tools): the
 *                    script is a dynamicToolCall `exec`, and each tool it called (its
 *                    metadata.sub_parts) is an item of its own, id `<part id>:<seq>`
 *   contextCompaction  a compaction part (thread/compact/start, auto-compaction)
 *   enteredReviewMode / exitedReviewMode  a review/start turn (the bridge marks it)
 *
 * OpenCode 2.x (Projector api 'v2'): its history comes as 1.x-shaped entries (v2/history.js), in the server's order;
 * turns are grouped by position (v2/history.js attributeTurns), outcomes come from its idle messages and its fixed
 * error types (errorInfoOfV2); its tools are shell / subagent / patch (an `execute` call, which the bridge's sessions
 * never make with Code Mode off by v2/rules.js, is a plain tool row), and edit / patch report FileDiff {file, patch,
 * status}. Its live events reach the same entries through v2/live.js.
 */
import fs from 'node:fs'
import path from 'node:path'
import { SESSION_ARG } from './app-tools.js'
import { attributeTurns, beforeRevert } from './v2/history.js'
import { importedItems } from './import-display.js'

const seconds = (ms) => (Number.isFinite(ms) ? Math.floor(ms / 1000) : null)
const EDIT_TOOLS = new Set(['edit', 'write', 'apply_patch', 'patch', 'multiedit', 'notebook_edit'])
const SEARCH_TOOLS = new Set(['grep', 'glob', 'codesearch_local'])
const WEB_TOOLS = new Set(['webfetch', 'websearch', 'codesearch'])
const RENAMED = { todowrite: 'todo_write', question: 'ask_user_question', plan_exit: 'exit_plan_mode' }
const DEFAULT_TITLES = [/^New session - \d{4}-\d\d-\d\dT/, /^Untitled$/, /^Child session - /]

export const isDefaultTitle = (title) => typeof title !== 'string' || !title.trim() || DEFAULT_TITLES.some((pattern) => pattern.test(title))
const str = (value) => (typeof value === 'string' ? value : null)

/** A tool input field under its camelCase (OpenCode) or snake_case (MiMo) name. */
const field = (input, ...names) => {
  for (const name of names) if (input && input[name] !== undefined && input[name] !== null) return input[name]
  return undefined
}

/**
 * OpenCode token counts → Codex TokenUsageBreakdown. OpenCode counts reasoning apart from output; Codex's outputTokens
 * includes it (reasoningOutputTokens is the thinking part), as the other cores report it and Usage (usage.js) counts it.
 */
export function tokenBreakdown(tokens) {
  const input = tokens?.input ?? 0
  const read = tokens?.cache?.read ?? 0
  const write = tokens?.cache?.write ?? 0
  const output = tokens?.output ?? 0
  const reasoning = tokens?.reasoning ?? 0
  const inputTokens = input + read + write
  return { totalTokens: tokens?.total ?? inputTokens + output + reasoning, inputTokens, cachedInputTokens: read, cacheWriteInputTokens: write, outputTokens: output + reasoning, reasoningOutputTokens: reasoning }
}

export function addBreakdown(total, add) {
  for (const key of Object.keys(add)) total[key] = (total[key] ?? 0) + add[key]
  return total
}

export const emptyBreakdown = () => ({ totalTokens: 0, inputTokens: 0, cachedInputTokens: 0, cacheWriteInputTokens: 0, outputTokens: 0, reasoningOutputTokens: 0 })

/** A unified diff for content written to a new file. */
export function addedFileDiff(file, content) {
  const lines = String(content ?? '').split('\n')
  if (lines.at(-1) === '') lines.pop()
  return `--- /dev/null\n+++ ${file}\n@@ -0,0 +1,${lines.length} @@\n${lines.map((line) => `+${line}`).join('\n')}\n`
}

function errorText(state) {
  const text = typeof state?.error === 'string' ? state.error : state?.error?.message ?? null
  // OpenCode's DeniedError appends the whole matching ruleset as JSON (permission/index.ts): the sentence alone is shown.
  return typeof text === 'string' ? text.replace(/\s*Here are some of the relevant rules\s*[[{][\s\S]*$/, '') : text
}
// OpenCode 2.x says why (state.errorType, set by v2/history.js only): a rule's or the user's rejection, with feedback or
// not, is permission.rejected; a card turned down with nothing to say is aborted 'The user declined this tool call'.
const declined = (state) => typeof state?.errorType === 'string'
  ? state.errorType === 'permission.rejected' || (state.errorType === 'aborted' && /declin/i.test(errorText(state) ?? ''))
  : /reject|denied|permission|dismissed|declin/i.test(errorText(state) ?? '') && /user|permission|rule/i.test(errorText(state) ?? '')

function statusOf(state, { failed = 'failed' } = {}) {
  if (state?.status === 'completed') return 'completed'
  if (state?.status === 'error') return declined(state) ? (failed === 'failed' ? 'failed' : 'declined') : 'failed'
  return 'inProgress'
}

function durationOf(state) {
  const start = state?.time?.start
  const end = state?.time?.end
  return Number.isFinite(start) && Number.isFinite(end) ? Math.max(0, end - start) : null
}

function changesOf(tool, input, metadata, cwd, askDiff, api = 'v1') {
  const abs = (file) => (typeof file === 'string' && file && !path.isAbsolute(file) && cwd ? path.resolve(cwd, file) : file)
  // OpenCode 2.x's FileDiff.Info: {file (relative to the location, or absolute outside it), patch, status}.
  if (api === 'v2' && Array.isArray(metadata?.files) && metadata.files.length) {
    return metadata.files.filter((file) => typeof file?.file === 'string').map((file) => ({
      path: abs(file.file),
      kind: file.status === 'added' ? { type: 'add' } : file.status === 'deleted' ? { type: 'delete' } : { type: 'update', move_path: null },
      diff: typeof file.patch === 'string' ? file.patch : '',
    }))
  }
  if (Array.isArray(metadata?.files) && metadata.files.length) {
    return metadata.files.map((file) => ({
      path: abs(file.movePath ?? file.filePath ?? file.relativePath),
      kind: file.type === 'add' ? { type: 'add' } : file.type === 'delete' ? { type: 'delete' } : { type: 'update', move_path: file.movePath ? abs(file.movePath) : null },
      diff: typeof file.patch === 'string' ? file.patch : file.diff ?? '',
    }))
  }
  const file = abs(field(input, 'filePath', 'file_path', 'path', 'notebook_path'))
  if (tool === 'write') {
    const exists = metadata?.exists === true
    const diff = str(metadata?.diff) ?? askDiff ?? (exists ? '' : addedFileDiff(file, field(input, 'content')))
    return file ? [{ path: file, kind: exists ? { type: 'update', move_path: null } : { type: 'add' }, diff }] : []
  }
  const diff = str(metadata?.diff) ?? str(metadata?.filediff?.patch) ?? askDiff
  if (!file) return []
  if (diff === null || diff === undefined) {
    const before = field(input, 'oldString', 'old_string')
    const after = field(input, 'newString', 'new_string')
    const synthetic = typeof after === 'string' ? `--- ${file}\n+++ ${file}\n@@ @@\n${String(before ?? '').split('\n').map((line) => `-${line}`).join('\n')}\n${after.split('\n').map((line) => `+${line}`).join('\n')}\n` : ''
    return [{ path: file, kind: { type: 'update', move_path: null }, diff: synthetic }]
  }
  return [{ path: file, kind: { type: 'update', move_path: null }, diff }]
}

// exec's script-only aliases (tool-script-ref.ts TOOL_SCRIPT_ALIASES).
const EXEC_ALIASES = { exec_command: 'bash' }

/** MiMo's `exec` script tool (tool/tool-script.ts): its nested calls live in state.metadata.sub_parts. */
export const isExecScript = (part) => part?.type === 'tool' && part.tool === 'exec' && (typeof part.state?.input?.code === 'string' || part.state?.metadata?.exec_schema !== undefined)

/**
 * An exec part's nested tool calls as tool parts of their own (id `<exec part id>:<seq>`, the nested
 * callID kept), in call order. MiMo republishes them while the script runs.
 */
export function execSubParts(part) {
  const subs = part?.state?.metadata?.sub_parts
  if (!Array.isArray(subs)) return []
  const seen = new Set()
  const out = []
  for (const sub of subs) {
    if (!sub || typeof sub !== 'object' || !Number.isInteger(sub.seq) || typeof sub.tool !== 'string' || !sub.tool || seen.has(sub.seq)) continue
    seen.add(sub.seq)
    out.push({
      id: `${part.id}:${sub.seq}`, type: 'tool', tool: EXEC_ALIASES[sub.tool] ?? sub.tool, callID: typeof sub.callID === 'string' ? sub.callID : `${part.callID}:${sub.seq}`,
      sessionID: part.sessionID, messageID: part.messageID, state: sub.state && typeof sub.state === 'object' ? sub.state : {}, execPartId: part.id, seq: sub.seq,
    })
  }
  return out.sort((a, b) => a.seq - b.seq)
}

/** The exec script itself: a tool row whose outcome is the script's (a code error fails it). */
function execItem(part) {
  const state = part.state ?? {}
  const metadata = state.metadata ?? {}
  const done = state.status === 'completed' || state.status === 'error'
  const outcome = typeof metadata.status === 'string' ? metadata.status : null
  const failed = state.status === 'error' || (state.status === 'completed' && outcome !== null && outcome !== 'completed')
  const output = typeof state.output === 'string' ? stripToolReminders(state.output) : errorText(state)
  return {
    type: 'dynamicToolCall', id: part.id, namespace: null, tool: 'exec', arguments: { code: state.input?.code ?? '' },
    status: done ? (failed ? 'failed' : 'completed') : 'inProgress',
    contentItems: done ? [{ type: 'inputText', text: output ?? '' }] : null, success: done ? !failed : null, durationMs: durationOf(state),
    ...(typeof state.title === 'string' && state.title ? { title: state.title } : {}),
  }
}

/**
 * One OpenCode tool part → a Codex item.
 * @param {object} part
 * @param {{ threadId: string, cwd: string, mcpServers?: string[], askDiffs?: Map<string, string>, children?: Map<string, string> }} context
 */
const SENSITIVE_CMD = /(?:^|[\s"'=/:_-])(?:\.env\b|\.ssh\b|\.aws\b|\.gnupg\b|id_rsa|id_ed25519|keychain|secret|token|password|passwd|api[_-]?key|authorization:|bearer\s)/i

function safeBase(raw) {
  let cleaned = String(raw ?? '').trim().replace(/^['"]|['"]$/g, '')
  // Trailing shell punctuation, cut by hand: `/[;,)&|>]+$/` is quadratic on a long run of it that is not at the end.
  let end = cleaned.length
  while (end > 0 && ';,)&|>'.includes(cleaned[end - 1])) end--
  cleaned = cleaned.slice(0, end)
  if (!cleaned || cleaned.startsWith('-') || cleaned.startsWith('$') || SENSITIVE_CMD.test(cleaned)) return null
  const base = path.basename(cleaned)
  return base && base !== '.' && base !== '..' && base !== '/' && base.length <= 48 ? base : null
}

function unwrapCommandTokens(tokens) {
  let list = tokens
  while (list.length > 0) {
    const first = list[0].toLowerCase()
    if (/^[A-Za-z_][A-Za-z0-9_]*=/.test(list[0])) { list = list.slice(1); continue }
    if (first === 'env' || first === 'nohup' || first === 'command' || first === 'exec' || first === 'time') {
      let i = 1
      while (i < list.length && (list[i].startsWith('-') || /^[A-Za-z_][A-Za-z0-9_]*=/.test(list[i]))) i++
      // `command -v node` looks a command up: it runs nothing.
      if (first === 'command' && list.slice(1, i).some((flag) => /^-[A-Za-z]*[vV]/.test(flag))) return []
      list = list.slice(i)
      continue
    }
    if (first === 'timeout' || first === 'gtimeout') {
      let i = 1
      while (i < list.length && list[i].startsWith('-')) i++
      if (i < list.length && /^\d+(?:\.\d+)?[smhd]?$/i.test(list[i])) i++
      list = list.slice(i)
      continue
    }
    if (first === 'caffeinate') {
      let i = 1
      while (i < list.length && list[i].startsWith('-')) i++
      list = list.slice(i)
      continue
    }
    if (first === 'script') {
      let i = 1
      while (i < list.length && list[i].startsWith('-')) i++
      // `script -q /dev/null <cmd...>` drops the transcript file argument before the wrapped command.
      if (i < list.length && (list[i] === '/dev/null' || list[i].endsWith('.log') || list[i].endsWith('.txt'))) i++
      if (i < list.length) { list = list.slice(i); continue }
      break
    }
    break
  }
  return list
}

/**
 * A stage's tokens without its output redirections (`> file`, `2>&1`, `>> log`), and whether one of them writes a
 * file (anything but /dev/null or another descriptor).
 */
function withoutOutputRedirects(tokens) {
  const out = []
  let writes = false
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i]
    const at = token[0] === "'" || token[0] === '"' ? -1 : token.indexOf('>')
    if (at < 0) { out.push(token); continue }
    const before = token.slice(0, at)
    // `2>`, `&>` and a bare `>` are the operator alone; `a>b` leaves its word.
    if (before && !/^(?:\d+|&)$/.test(before)) out.push(before)
    let target = token.slice(at + 1)
    while (target[0] === '>' || target[0] === '|') target = target.slice(1)
    if (!target && i + 1 < tokens.length) target = tokens[++i]
    target = target.replace(/^['"]|['"]$/g, '')
    if (target && !target.startsWith('&') && target !== '/dev/null') writes = true
  }
  return { tokens: out, writes }
}

/** The host of a URL argument (no path, query, fragment, user or port), or null. */
function urlHost(raw) {
  const authority = /^[a-z][a-z0-9+.-]*:\/\/([^/?#]*)/i.exec(raw)?.[1]
  if (!authority) return null
  const host = authority.slice(authority.lastIndexOf('@') + 1).replace(/:\d*$/, '')
  return /^[A-Za-z0-9.-]{1,64}$/.test(host) && !SENSITIVE_CMD.test(host) ? host : null
}

// Commands whose summary says "looked at": wrong once their output is written to a file or their input is a heredoc.
const READ_HEADS = new Set(['ls', 'll', 'exa', 'eza', 'grep', 'egrep', 'fgrep', 'rg', 'ag', 'find', 'fd', 'wc', 'cat', 'head', 'tail', 'less', 'sed', 'awk'])

function summarizeSingleSegment(segment, { heredoc = false } = {}) {
  const s = segment.trim()
  if (!s || /^#/.test(s) || s === ':' || /^:\s*>/.test(s)) return null
  const stripped = s.replace(/^(?:[A-Za-z_][A-Za-z0-9_]*=(?:'[^']*'|"[^"]*"|\S+)\s+)+/, '').trim()
  if (!stripped) return null
  const rawTokens = stripped.match(/(?:'[^']*'|"[^"]*"|\S+)/g) ?? []
  const { tokens, writes } = withoutOutputRedirects(unwrapCommandTokens(rawTokens))
  if (!tokens.length) return null
  const rawHead = tokens[0].replace(/^['"]|['"]$/g, '')
  const head = path.basename(rawHead).toLowerCase()
  const rest = tokens.slice(1)
  const positionals = rest.filter((t) => !t.startsWith('-') && !/^[<>|&]/.test(t) && !/^\d*[<>]/.test(t))
  const firstPositional = positionals[0]
  const lastPositional = positionals.at(-1)
  // `cat a > b`, `ls > files.txt`, `cat <<EOF`: the command writes, or prints what the script itself holds.
  if ((writes || heredoc) && READ_HEADS.has(head)) return null
  if (rawHead.startsWith('./') || rawHead.startsWith('../') || (/\/[^/\s]+\.(?:sh|mjs|js|ts|py|rb)$/i.test(rawHead))) {
    const script = safeBase(rawHead)
    if (script) return `Run ${script}`
  }
  switch (head) {
    case 'ls': case 'll': case 'exa': case 'eza': {
      const target = safeBase(lastPositional)
      return target ? `List ${target}` : 'List files'
    }
    case 'grep': case 'egrep': case 'fgrep': case 'rg': case 'ag': {
      const target = positionals.length >= 2 ? safeBase(positionals.at(-1)) : null
      return target ? `Search ${target}` : 'Search files'
    }
    case 'find': case 'fd': {
      // A find that deletes or runs a command on what it finds is not a search.
      if (rest.some((t) => /^(?:-delete|-exec|-execdir|-ok|-okdir|-fprint0?|-fprintf|-fls|-x|-X|--exec|--exec-batch)$/.test(t))) return null
      // find's folder comes before its first expression: never the value of one (`-name <pattern>`).
      let root = firstPositional
      if (head === 'find') {
        const expression = rest.findIndex((t) => t.startsWith('-') && !/^-[HLP]+$/.test(t))
        root = (expression < 0 ? rest : rest.slice(0, expression)).find((t) => !t.startsWith('-'))
      }
      const target = safeBase(root)
      return target ? `Find files in ${target}` : 'Find files'
    }
    case 'wc': {
      const target = safeBase(lastPositional)
      return target ? `Count lines in ${target}` : 'Count lines'
    }
    case 'cat': case 'head': case 'tail': case 'less': {
      const target = safeBase(lastPositional)
      return target ? `Inspect ${target}` : 'Inspect output'
    }
    case 'sed': case 'awk': {
      // Editing in place (`sed -i`, `--in-place`, gawk `-i inplace`) is no inspection.
      if (rest.some((t) => (/^-[A-Za-z]*i/.test(t) && !t.startsWith('--')) || t.startsWith('--in-place'))) return null
      // The last word is a file only after the script: alone, it is the script itself.
      const target = positionals.length >= 2 ? safeBase(lastPositional) : null
      return target ? `Inspect ${target}` : 'Process text'
    }
    case 'osascript': return 'Run AppleScript'
    case 'open': {
      // A URL shows its host alone: its path, query and fragment may carry a token or a reset code.
      const address = String(lastPositional ?? '').replace(/^['"]|['"]$/g, '')
      if (/^[a-z][a-z0-9+.-]*:/i.test(address)) {
        const host = urlHost(address)
        return host ? `Open ${host}` : 'Open item'
      }
      const target = safeBase(lastPositional)
      return target ? `Open ${target}` : 'Open item'
    }
    case 'defaults': {
      const sub = rest[0] ?? ''
      return sub === 'read' ? 'Read macOS defaults' : 'Update macOS defaults'
    }
    case 'git': {
      const sub = rest.find((t) => !t.startsWith('-')) ?? ''
      if (sub === 'status') return 'Check git status'
      if (sub === 'diff') return 'Check git diff'
      if (sub === 'log') return 'Check git log'
      if (sub === 'commit') return 'Create git commit'
      // A push that deletes or overwrites a remote branch is no plain sync.
      if (sub === 'push' && rest.some((t) => /^--(?:delete|force|force-with-lease|force-if-includes|mirror|prune)\b/.test(t) || (/^-[A-Za-z]*[dDf]/.test(t) && !t.startsWith('--')) || /^['"]?[:+]/.test(t))) return null
      if (sub === 'push' || sub === 'pull' || sub === 'fetch') return `Sync git (${sub})`
      if (sub === 'checkout' || sub === 'switch' || sub === 'branch') return 'Manage git branches'
      return sub && /^[a-z0-9-]+$/i.test(sub) ? `Run git ${sub}` : 'Run git command'
    }
    case 'npm': case 'pnpm': case 'yarn': case 'bun': {
      const sub = rest.find((t) => !t.startsWith('-')) ?? ''
      const script = sub === 'run' ? rest[rest.indexOf('run') + 1] : sub
      if (script === 'test') return 'Run tests'
      if (script === 'build') return 'Build project'
      if (script === 'install' || script === 'ci' || script === 'add') return 'Install dependencies'
      return script && /^[a-z0-9:_-]+$/i.test(script) ? `Run ${head} ${script}` : `Run ${head}`
    }
    case 'node': case 'python': case 'python3': case 'ruby': case 'bash': case 'sh': case 'zsh': {
      if (rest.includes('--test')) return 'Run tests'
      const script = rest.find((t) => !t.startsWith('-') && /\.(?:m?js|cjs|ts|py|rb|sh)$/i.test(t.replace(/^['"]|['"]$/g, '')))
      const name = safeBase(script)
      return name ? `Run ${name}` : `Run ${head} script`
    }
    case 'pytest': case 'jest': case 'vitest': case 'mocha': return 'Run tests'
    case 'cargo': case 'go': case 'swift': {
      const sub = rest.find((t) => !t.startsWith('-')) ?? ''
      if (sub === 'test') return 'Run tests'
      if (sub === 'build') return 'Build project'
      return sub ? `Run ${head} ${sub}` : `Run ${head}`
    }
    case 'xcodebuild': case 'clang': case 'gcc': case 'make': case 'cmake': return 'Build project'
    case 'codesign': return rest.some((t) => t === '--verify' || t === '-v') ? 'Verify code signature' : 'Sign app bundle'
    case 'xcrun': {
      const sub = rest[0] ?? ''
      if (sub === 'stapler') return 'Validate notarization staple'
      if (sub === 'notarytool') return 'Run Apple notarization'
      return sub ? `Run xcrun ${sub}` : 'Run xcrun'
    }
    case 'spctl': return 'Verify Gatekeeper signature'
    case 'hdiutil': {
      const sub = rest[0] ?? ''
      const dmg = rest.find((t) => /\.dmg['"]?$/i.test(t))
      const name = safeBase(dmg)
      if (sub === 'attach') return name ? `Mount ${name}` : 'Mount disk image'
      if (sub === 'detach') return 'Unmount disk image'
      if (sub === 'create') return name ? `Create ${name}` : 'Create disk image'
      return 'Inspect disk images'
    }
    case 'ditto': {
      const zip = rest.find((t) => /\.zip['"]?$/i.test(t))
      const name = safeBase(zip)
      if (name) return `Package ${name}`
      const app = rest.find((t) => /\.app['"]?$/i.test(t))
      const appName = safeBase(app)
      return appName ? `Copy ${appName}` : 'Copy files with ditto'
    }
    case 'pkill': case 'killall': {
      // `pkill -f <pattern>` matches whole command lines (hosts, users, credentials): the pattern is never shown.
      if (rest.some((t) => (/^-[A-Za-z]*f/.test(t) && !t.startsWith('--')) || t === '--full')) return 'Stop running process'
      const target = safeBase(lastPositional)
      return target && !/\s/.test(target) ? `Stop ${target} process` : 'Stop running process'
    }
    case 'ps': case 'pgrep': case 'lsof': return 'Check running processes'
    case 'curl': case 'wget': return 'Fetch remote endpoint'
    case 'tar': case 'zip': case 'unzip': return 'Archive or extract files'
    case 'mkdir': return 'Create directory'
    case 'rm': return 'Remove files'
    case 'cp': case 'mv': return 'Update files'
    default: {
      // Safe path-qualified executable invocation (e.g. `/Applications/Clipboard.app/Contents/MacOS/Clipboard tui`).
      if (rawHead.includes('/')) {
        const bin = safeBase(rawHead)
        if (bin) {
          // A subcommand comes right after the binary: a word after an option may be that option's value (`-p <password>`).
          const sub = rest[0] && rest[0] === firstPositional && /^[A-Za-z0-9._-]{1,24}$/.test(rest[0]) ? rest[0] : null
          return sub ? `Run ${bin} ${sub}` : `Run ${bin}`
        }
      }
      return null
    }
  }
}

const BOILERPLATE_HEAD = /^(?:set|cd|sleep|echo|printf|export|unset|true|false|mkdir|rm|pkill|killall|tail|head|grep|awk|sed|cut|tr|sort|uniq|tee|wc|yes|:)\b/i
const PIPE_FEEDER_HEAD = /^(?:printf|echo|yes|cat)\b/i
const PIPE_FILTER_HEAD = /^(?:sed|awk|head|tail|grep|egrep|fgrep|cut|tr|sort|uniq|tee|wc|col|perl)\b/i
// What may follow the summarized stage of a pipeline without changing what the pipeline does.
const PIPE_SAFE_SINK = /^(?:sed|awk|head|tail|grep|egrep|fgrep|rg|cut|tr|sort|uniq|tee|wc|col|column|perl|jq|yq|less|more|cat|nl|xxd|hexdump|od|base64|shasum|sha256sum|md5|md5sum|pbcopy|fold|rev|tac|fmt|paste|strings|json_pp|bat)\b/i
const CONTROL_HEAD = /^(?:for|while|if|then|else|fi|do|done)\b/

/**
 * The bridge plugin's own reminders (v2/plugin.js tool.execute.after: a missing shell `description`, the progress
 * nudge), appended to whichever tool result came next: never shown. Only a block that ends the output and opens with
 * one of the plugin's two texts is cut, so output that merely holds a `<system-reminder>` tag stays whole. One pass
 * from the end, no regular expression: linear in the output's length.
 */
const TOOL_REMINDER_OPEN = '<system-reminder>'
const TOOL_REMINDER_CLOSE = '</system-reminder>'
const TOOL_REMINDER_HEADS = [
  "Next time you call 'shell', always include the required 'description' parameter",
  'You have run several tool steps with no visible status text',
]
const isSpaceCode = (code) => code === 32 || (code >= 9 && code <= 13)
export function stripToolReminders(value) {
  if (typeof value !== 'string') return value
  let end = value.length
  for (;;) {
    let tail = end
    while (tail > 0 && isSpaceCode(value.charCodeAt(tail - 1))) tail--
    const close = tail - TOOL_REMINDER_CLOSE.length
    if (close < 0 || !value.startsWith(TOOL_REMINDER_CLOSE, close)) break
    const open = value.lastIndexOf(TOOL_REMINDER_OPEN, close)
    if (open < 0) break
    const body = open + TOOL_REMINDER_OPEN.length
    if (!TOOL_REMINDER_HEADS.some((head) => value.startsWith(head, body))) break
    end = open
    while (end > 0 && value.charCodeAt(end - 1) === 10) end--
  }
  return end === value.length ? value : value.slice(0, end)
}

/**
 * A command line as its `&&` / `||` / `;` / newline segments, each a list of pipeline stages. Quotes, `$(…)` and
 * backticks are kept whole (a separator inside them separates nothing), comments and heredoc bodies are dropped (a
 * heredoc's text is data, not commands; its segment says `heredoc`). One pass over the characters.
 * @returns {Array<{stages: string[], heredoc: boolean}>}
 */
function shellSegments(raw) {
  const segments = []
  const nest = []
  let stages = []
  let cur = ''
  let heredoc = false
  let pending = []
  let tokenStart = true
  const n = raw.length
  const endStage = () => { stages.push(cur); cur = ''; tokenStart = true }
  const endSegment = () => { endStage(); segments.push({ stages, heredoc }); stages = []; heredoc = false }
  for (let i = 0; i < n; i++) {
    const ch = raw[i]
    const top = nest.at(-1)
    if (top) {
      cur += ch
      if (top === "'") { if (ch === "'") nest.pop(); continue }
      if (ch === '\\' && i + 1 < n) { cur += raw[++i]; continue }
      if (top === '`') { if (ch === '`') nest.pop(); continue }
      if (top === '"') {
        if (ch === '"') nest.pop()
        else if (ch === '`') nest.push('`')
        else if (ch === '$' && raw[i + 1] === '(') { cur += raw[++i]; nest.push('(') }
        continue
      }
      // Inside $( … ).
      if (ch === ')') nest.pop()
      else if (ch === '(') nest.push('(')
      else if (ch === "'" || ch === '"' || ch === '`') nest.push(ch)
      continue
    }
    if (ch === '\\' && i + 1 < n) {
      if (raw[i + 1] === '\n') { i++; cur += ' '; tokenStart = true } else { cur += ch + raw[++i]; tokenStart = false }
      continue
    }
    if (ch === "'" || ch === '"' || ch === '`') { nest.push(ch); cur += ch; tokenStart = false; continue }
    if (ch === '$' && raw[i + 1] === '(') { nest.push('('); cur += '$('; i++; tokenStart = false; continue }
    if (ch === '#' && tokenStart) { while (i + 1 < n && raw[i + 1] !== '\n') i++; continue }
    if (ch === '<' && raw[i + 1] === '<') {
      if (raw[i + 2] === '<') { cur += '<<<'; i += 2; tokenStart = false; continue }
      // A heredoc: its delimiter (at most 64 characters are looked at), then its body after this line.
      let j = i + 2
      if (raw[j] === '-') j++
      while (j < n && (raw[j] === ' ' || raw[j] === '\t')) j++
      const limit = Math.min(n, j + 64)
      let word = ''
      if (raw[j] === "'" || raw[j] === '"') {
        let close = j + 1
        while (close < limit && raw[close] !== raw[j]) close++
        if (close < limit) { word = raw.slice(j + 1, close); j = close + 1 }
      } else {
        if (raw[j] === '\\') j++
        const start = j
        while (j < limit && !' \t\r\n;&|<>()'.includes(raw[j])) j++
        word = raw.slice(start, j)
      }
      if (word) { pending.push(word); heredoc = true; cur += ' '; i = j - 1; tokenStart = true; continue }
    }
    if (ch === '\r' && raw[i + 1] !== '\n') { cur += ' '; tokenStart = true; continue }
    if (ch === '\n' || ch === '\r') {
      if (ch === '\r') i++
      for (const word of pending) {
        while (i + 1 < n) {
          const start = i + 1
          let stop = raw.indexOf('\n', start)
          if (stop < 0) stop = n
          i = stop
          if (raw.slice(start, stop).trim() === word) break
        }
      }
      pending = []
      endSegment()
      continue
    }
    if (ch === ';') { endSegment(); continue }
    if (ch === '&' && raw[i + 1] === '&') { i++; endSegment(); continue }
    if (ch === '|' && raw[i - 1] !== '>') {
      if (raw[i + 1] === '|') { i++; endSegment() } else { if (raw[i + 1] === '&') i++; endStage() }
      continue
    }
    // A subshell's own parentheses: `(cd app && npm test)`.
    if ((ch === '(' && tokenStart) || ch === ')') { cur += ' '; tokenStart = true; continue }
    cur += ch
    tokenStart = ch === ' ' || ch === '\t'
  }
  endSegment()
  return segments
}

/**
 * Deterministic fallback command description used ONLY when the model omitted `input.description`
 * (e.g. historical sessions or fast models ignoring schema hints). Always returns a short imperative
 * verb phrase so the renderer's verb conjugator produces friendly "Checking …" / "Checked …" rows.
 */
export function describeShellCommand(command) {
  const raw = typeof command === 'string' ? command.trim() : ''
  if (!raw || SENSITIVE_CMD.test(raw)) return null
  const all = shellSegments(raw)
    .map((segment) => ({ heredoc: segment.heredoc, stages: segment.stages.map((stage) => stage.trim()).filter(Boolean) }))
    .filter((segment) => segment.stages.length)
  const segments = all.filter((segment) => !CONTROL_HEAD.test(segment.stages[0]))
  if (!segments.length) {
    // `for …; do <command>; done`: the loop's one command.
    const index = all.findIndex((segment) => /^do\s/.test(segment.stages[0]))
    const next = all[index + 1]
    if (index < 0 || (next && !/^done\b/.test(next.stages[0]))) return null
    return summarizeSingleSegment(all[index].stages[0].replace(/^do\s+/, ''), all[index])
  }
  const candidates = []
  for (const segment of segments) {
    const { stages } = segment
    // If stage 0 is a feeder like `printf 'q\n' | /Applications/App/App tui | sed ...`, inspect the target stage.
    let chosen = 0
    let summary = summarizeSingleSegment(stages[0], segment)
    if ((!summary || PIPE_FEEDER_HEAD.test(stages[0])) && stages.length > 1) {
      for (let i = 1; i < stages.length; i++) {
        if (PIPE_FILTER_HEAD.test(stages[i])) continue
        const stageSummary = summarizeSingleSegment(stages[i], segment)
        if (stageSummary) {
          chosen = i
          summary = stageSummary
          break
        }
      }
    }
    if (!summary) continue
    // What the pipeline feeds decides what it does (`curl … | sh`, `find … | xargs rm`): only plain filters may follow.
    if (stages.slice(chosen + 1).some((stage) => !PIPE_SAFE_SINK.test(stage))) continue
    const chosenStage = stages[chosen]
    const priority = BOILERPLATE_HEAD.test(chosenStage) ? 1 : 2
    candidates.push({ summary, priority })
  }
  if (!candidates.length) return null
  const best = candidates.find((c) => c.priority === 2) ?? candidates[0]
  return best.summary
}

export function toolItem(part, context) {
  const { threadId, cwd } = context
  const tool = part.tool
  const state = part.state ?? {}
  const input = state.input ?? {}
  const metadata = state.metadata ?? {}
  const id = part.id
  // Every tool's output, without the bridge plugin's reminders (appended to whichever result came next).
  const output = typeof state.output === 'string' ? stripToolReminders(state.output) : null
  const absolute = (file) => (typeof file === 'string' && file && !path.isAbsolute(file) && cwd ? path.resolve(cwd, file) : file)
  const base = { pluginId: null, scriptPath: null, processId: null, source: part.source === 'userShell' ? 'userShell' : 'agent', exitCode: null, durationMs: durationOf(state) }

  if (isExecScript(part)) return execItem(part)
  if (tool === 'bash' || tool === 'shell' || tool === 'exec') {
    const command = String(field(input, 'command', 'cmd', 'script') ?? state.title ?? '')
    const aggregated = stripToolReminders(output ?? str(metadata.output))
    const exit = Number.isInteger(metadata.exit) ? metadata.exit : null
    // OpenCode 2.x: a command cut off by its timeout or killed by a signal completes with no exit code
    // (metadata.timeout true / metadata.signal 'SIGKILL'): it failed.
    const killed = metadata.timeout === true || (typeof metadata.signal === 'string' && metadata.signal !== '')
    const explicitDescription = field(input, 'description', 'toolSummary', 'summary')
    const description = (typeof explicitDescription === 'string' && explicitDescription.trim())
      ? explicitDescription.trim()
      : describeShellCommand(command)
    // OpenCode 2.x emits metadata.shellID on every shell call; only expose processId for true background shells
    // so ordinary foreground commands never pollute the Background tasks panel.
    const isBackground = input?.background === true || metadata?.status === 'running'
    const processId = isBackground && typeof metadata?.shellID === 'string' && metadata.shellID.trim() ? String(metadata.shellID) : null
    return {
      type: 'commandExecution', id, ...base, ...(processId ? { processId } : {}), command, cwd: absolute(field(input, 'workdir', 'cwd')) ?? cwd ?? '',
      status: state.status === 'completed' ? ((exit !== null && exit !== 0) || killed ? 'failed' : 'completed') : statusOf(state, { failed: 'declined' }),
      commandActions: [{ type: 'unknown', command }], aggregatedOutput: aggregated ?? (state.status === 'error' ? errorText(state) : null), exitCode: exit,
      ...(description ? { description } : {}),
      shell: 'bash',
    }
  }
  if (tool === 'read' || tool === 'view_image') {
    const file = absolute(field(input, 'filePath', 'file_path', 'path'))
    // An image the agent looked at (MiMo view_image, or OpenCode's read returning an image attachment) ends as
    // Codex's imageView, the app's "Viewed image" card. It runs as a read row (an approval may point at it), and
    // status 'completed' replaces the row's inProgress when the same item completes as the card.
    if (state.status === 'completed' && file && path.isAbsolute(file) && viewedImage(tool, file, state, output)) return { type: 'imageView', id, path: file, status: 'completed' }
    const command = `Read ${file ?? ''}`.trim()
    return {
      type: 'commandExecution', id, ...base, command, cwd: cwd ?? '', status: statusOf(state),
      commandActions: [{ type: 'read', command, name: file ? path.basename(file) : '', path: file ?? '' }],
      aggregatedOutput: output ?? (state.status === 'error' ? errorText(state) : null),
    }
  }
  if (tool === 'list' || tool === 'ls') {
    const dir = absolute(field(input, 'path', 'dir')) ?? cwd
    const command = `List ${dir ?? ''}`.trim()
    return { type: 'commandExecution', id, ...base, command, cwd: cwd ?? '', status: statusOf(state), commandActions: [{ type: 'listFiles', command, path: dir ?? null }], aggregatedOutput: output }
  }
  if (SEARCH_TOOLS.has(tool)) {
    const query = field(input, 'pattern', 'query') ?? null
    const command = `${tool} ${query ?? ''}`.trim()
    return {
      type: 'commandExecution', id, ...base, command, cwd: cwd ?? '', status: statusOf(state),
      commandActions: [{ type: 'search', command, query, path: absolute(field(input, 'path')) ?? null, tool, arguments: input }],
      aggregatedOutput: output,
    }
  }
  if (EDIT_TOOLS.has(tool)) {
    const diagnostics = diagnosticsOf(metadata)
    return { type: 'fileChange', id, changes: changesOf(tool, input, metadata, cwd, context.askDiffs?.get(part.callID), context.api), status: statusOf(state, { failed: 'declined' }),
      ...(diagnostics.length ? { codeDesktop: { diagnostics } } : {}) }
  }
  if (WEB_TOOLS.has(tool)) {
    const url = str(field(input, 'url'))
    const query = str(field(input, 'query'))
    return {
      type: 'webSearch', id, query: url ?? query ?? tool,
      action: url ? { type: 'openPage', url } : { type: 'search', query, queries: query ? [query] : null },
      ...(state.status === 'completed' || state.status === 'error' ? { status: statusOf(state) } : { status: 'inProgress' }),
    }
  }
  // OpenCode 2.x's `subagent` {agent, description, prompt, model?: 'provider/model#variant', background?}: metadata
  // {sessionID, status} names the child session from the start; a background one completes at once with status running,
  // and how the child ended comes later in the parent's history (context.subagentOutcome), running until then.
  if (context.api === 'v2' && tool === 'subagent') {
    const child = str(metadata.sessionID) ?? context.children?.get(part.id) ?? null
    const background = state.status === 'completed' && metadata.status === 'running'
    const agentState = !child ? null : background ? context.subagentOutcome?.(child, part.messageID) ?? { status: 'running', message: null } : {
      status: state.status === 'completed' ? 'completed' : state.status === 'error' ? 'errored' : 'running',
      message: state.status === 'completed' ? output : state.status === 'error' ? errorText(state) : null,
    }
    return {
      type: 'collabAgentToolCall', id, tool: 'spawnAgent', status: state.status === 'completed' ? 'completed' : state.status === 'error' ? 'failed' : 'inProgress',
      senderThreadId: threadId, receiverThreadIds: child ? [child] : [], prompt: str(input.prompt), model: str(input.model)?.split('#')[0] ?? null,
      reasoningEffort: null, agentsStates: child ? { [child]: agentState } : {},
      ...(typeof input.description === 'string' ? { description: input.description } : {}),
      ...(typeof input.agent === 'string' ? { agentRole: input.agent } : {}),
    }
  }
  const actorOp = tool === 'actor' ? (input.operation ?? input) : null
  if (tool === 'task' && (input.subagent_type || input.prompt) || actorOp && ['spawn', 'run'].includes(actorOp.action)) {
    const args = actorOp ?? input
    // MiMo actors run inside the parent session: the child thread is <session>~<actor id>.
    const child = typeof metadata.actorId === 'string' && metadata.actorId ? actorThreadId(part.sessionID ?? threadId, metadata.actorId)
      : str(metadata.sessionId) ?? str(metadata.sessionID) ?? context.children?.get(part.id) ?? null
    let agentState = child ? { status: state.status === 'completed' ? 'completed' : state.status === 'error' ? 'errored' : 'running', message: state.status === 'completed' ? output : state.status === 'error' ? errorText(state) : null } : null
    // MiMo's `actor spawn` (its default) starts the sub-agent in the background and completes with an acknowledgement
    // ('Background sub-session started. actor_id: …'): the sub-agent's own state is how the actor ended (GET
    // /session/:id/actors, live actor.status, or its slice's last message), and running until something says it ended.
    if (child && actorOp?.action === 'spawn' && state.status === 'completed' && typeof metadata.actorId === 'string') {
      agentState = context.actorOutcome?.(metadata.actorId) ?? { status: 'running', message: null }
    }
    return {
      type: 'collabAgentToolCall', id, tool: 'spawnAgent', status: state.status === 'completed' ? 'completed' : state.status === 'error' ? 'failed' : 'inProgress',
      senderThreadId: threadId, receiverThreadIds: child ? [child] : [], prompt: str(args.prompt), model: metadata.model ? `${metadata.model.providerID}/${metadata.model.modelID}` : null,
      reasoningEffort: null, agentsStates: child ? { [child]: agentState } : {},
      ...(typeof args.description === 'string' ? { description: args.description } : {}),
      ...(typeof args.subagent_type === 'string' ? { agentRole: args.subagent_type } : {}),
    }
  }
  // MiMo's other actor operations (tool/actor.ts): wait / status on an actor, a message sent to one, a cancel. As Codex's
  // agent operations (wait, sendMessage, interruptAgent), tied to the actor's thread, so the app's translated rows and
  // the sub-agent's card link apply; `models` stays a plain tool row.
  if (actorOp && ACTOR_OPERATIONS[actorOp.action]) {
    const target = str(actorOp.action === 'send' ? actorOp.to_actor_id : actorOp.actor_id)
    const child = target && target !== 'main' ? actorThreadId(part.sessionID ?? threadId, target) : null
    const settled = state.status === 'completed' || state.status === 'error'
    const agentState = child ? (actorOp.action === 'send' ? null : state.status === 'completed' ? actorSnapshotState(output, metadata) : null) ?? context.actorOutcome?.(target) ?? null : null
    return {
      type: 'collabAgentToolCall', id, tool: ACTOR_OPERATIONS[actorOp.action], status: state.status === 'completed' ? 'completed' : state.status === 'error' ? 'failed' : 'inProgress',
      senderThreadId: threadId, receiverThreadIds: child ? [child] : [], prompt: actorOp.action === 'send' ? str(actorOp.content) : null, model: null,
      reasoningEffort: null, agentsStates: child && agentState ? { [child]: agentState } : {},
      ...(settled && state.status === 'error' ? { error: { message: errorText(state) ?? 'Tool failed.' } } : {}),
    }
  }
  // OpenCode's `invalid` tool (tool/invalid.ts): a call to a tool that doesn't exist, or with arguments that don't fit
  // its schema, rerouted there and "completed" with the reason. It is a failed call of the tool the model attempted
  // (input.tool), so OpenClaude Desktop's own tools keep their titles and every row reads as failed.
  if (tool === 'invalid') {
    const attempted = typeof input.tool === 'string' && input.tool.trim() ? input.tool.trim() : null
    const reason = (typeof input.error === 'string' && input.error.trim() ? input.error.trim() : null) ?? output ?? errorText(state) ?? 'The tool call was invalid.'
    const settled = state.status === 'completed' || state.status === 'error'
    const target = attempted ? mcpServerOf(attempted, context.mcpServers) : null
    if (target) {
      return {
        type: 'mcpToolCall', id, server: target.server, tool: target.tool, status: settled ? 'failed' : 'inProgress', arguments: {}, appContext: null, pluginId: null, readOnlyHint: null,
        result: null, error: settled ? { message: reason } : null, durationMs: durationOf(state),
      }
    }
    return {
      type: 'dynamicToolCall', id, namespace: null, tool: attempted ?? 'invalid', arguments: {}, status: settled ? 'failed' : 'inProgress',
      contentItems: settled ? [{ type: 'inputText', text: reason }] : null, success: settled ? false : null, durationMs: durationOf(state),
      codeDesktop: { invalidTool: true },
    }
  }
  const mcp = mcpServerOf(tool, context.mcpServers)
  if (mcp) {
    return {
      type: 'mcpToolCall', id, server: mcp.server, tool: mcp.tool, status: state.status === 'completed' ? 'completed' : state.status === 'error' ? 'failed' : 'inProgress',
      arguments: withoutSessionArg(input), appContext: null, pluginId: null, readOnlyHint: null,
      result: state.status === 'completed' ? { content: [{ type: 'text', text: output ?? '' }, ...attachmentContent(state.attachments)], structuredContent: null, _meta: null } : null,
      error: state.status === 'error' ? { message: errorText(state) ?? 'Tool failed.' } : null, durationMs: durationOf(state),
    }
  }
  const workflowRun = tool === 'workflow' ? mimoWorkflowRun(part, input, metadata, state, context) : null
  const name = RENAMED[tool] ?? tool
  const args = tool === 'todowrite' ? { todos: (input.todos ?? []).map((todo) => ({ content: todo.content, status: todo.status, priority: todo.priority })) } : withoutSessionArg(input)
  return {
    type: 'dynamicToolCall', id, namespace: null, tool: name, arguments: args, status: state.status === 'completed' ? 'completed' : state.status === 'error' ? 'failed' : 'inProgress',
    // The images a tool returned (OpenCode keeps them as the part's attachments) as Codex inputImage items.
    contentItems: state.status === 'completed' ? [{ type: 'inputText', text: output ?? '' }, ...attachmentContent(state.attachments).map((image) => ({ type: 'inputImage', imageUrl: `data:${image.mimeType};base64,${image.data}` }))]
      : state.status === 'error' ? [{ type: 'inputText', text: errorText(state) ?? '' }] : null,
    success: state.status === 'completed' ? true : state.status === 'error' ? false : null, durationMs: durationOf(state),
    ...(typeof state.title === 'string' && state.title ? { title: state.title } : {}),
    ...(workflowRun ? { workflowRun } : {}),
  }
}

/** MiMo actor operations shown as Codex agent operations (collabAgentToolCall tool). */
const ACTOR_OPERATIONS = { wait: 'wait', status: 'wait', send: 'sendMessage', cancel: 'interruptAgent' }
/** An actor wait/status/cancel result (its JSON snapshot, else the call's metadata) as an agentsStates entry, or null. */
function actorSnapshotState(output, metadata) {
  let snap = null
  try { snap = JSON.parse(output ?? '') } catch { snap = null }
  if (!snap || typeof snap !== 'object') snap = {}
  const state = snap.executionState ?? (metadata?.status === 'cancelled' ? 'cancelled' : null)
  const message = str(snap.result) ?? str(snap.error) ?? null
  switch (state) {
    case 'running': return { status: 'running', message: null }
    case 'completed': return { status: 'completed', message }
    case 'failed': return { status: 'errored', message }
    case 'cancelled': case 'stopped': return { status: 'interrupted', message }
  }
  if (snap.status === 'unknown' || metadata?.status === 'unknown') return { status: 'notFound', message: null }
  if (snap.status === 'pending') return { status: 'pendingInit', message: null }
  if (snap.status === 'running') return { status: 'running', message: null }
  return null
}

/** MiMo structure-node status (workflow/runtime.ts WorkflowNode) → the app's agent state. */
const NODE_STATE = { running: 'progress', succeeded: 'done', completed: 'done', failed: 'error', cancelled: 'skipped' }

/** A top-level MiMo run id (Identifier: 'wf_' + 26), the only runs MiMo resumes (POST /workflows/:runID/resume). */
export const MIMO_TOP_RUN = /^wf_[0-9A-Za-z-]{26}$/
/** MiMo's run-list status (workflow/persistence.ts RunSummary) → the app's run status. */
const RUN_STATUS = { running: 'running', completed: 'completed', failed: 'failed', cancelled: 'stopped' }
/** A call's end and the row's update this far apart: MiMo ran the run again after the call that started it ended. */
const RESUME_GAP_MS = 5000

/**
 * A MiMo `workflow` run (tool/workflow.ts, operation 'run') in the app's workflow run shape (app
 * workflow-progress-model.mjs; the DeepSeek core's workflows.js). Phases and agents come from the run's structure tree
 * (GET /workflows/:runID/structure, which the thread fetches while the run is live: one phase per phase() call, each
 * agent under the phase current when agent() was called, its model and duration) with each agent's tokens from its
 * actor's own messages; without it (MiMo restarted, the runtime no longer holds the run) from the part's transcript and
 * counters, phase-less since nothing says where they started. Status is the tool's own metadata.status (completed /
 * failed / cancelled), startedAt the part's time.start. The last log line is the summary while it runs.
 *
 * A run that goes on after its call ended follows MiMo's own run list (GET /workflows?sessionID=, context.workflowRuns:
 * status, counters, phase; its transcript from GET /workflows/:runID/transcript): a background start (async: true,
 * whose call returns the run id at once), a resume call no earlier call of the thread started (MiMo took it:
 * {"resumed":true}), and a settled run MiMo ran again (OpenClaude Desktop's Resume, the model's resume call, another client:
 * context.workflowResumed, or a row updated well after the call ended). Such a run is background, and stops through
 * MiMo's own tool (stopScope 'run': the bridge asks the model to cancel it). A run MiMo's list still has running but
 * no longer runs (it quit: context.workflowLive false) ended failed. A failed or stopped top-level run is resumable
 * (MiMo replays its journal). Other operations (status / wait / cancel) stay tool rows.
 * @param {{ workflowStructures?: Map<string, any[]>, workflowRuns?: Map<string, any>, workflowTranscripts?: Map<string, any[]>, workflowResumed?: Set<string>, workflowLive?: (runID: string) => boolean | undefined, workflowStarter?: (runID: string) => string | null, actorTokens?: (actorID: string) => number, firstSeen?: (key: string) => number, workflowSequence?: (key: string, run: object, floor: number) => number }} [context]
 */
export function mimoWorkflowRun(part, input, metadata, state, context = {}) {
  const operation = input?.operation ?? 'run'
  if (operation !== 'run' && operation !== 'resume') return null
  const resumeCall = operation === 'resume'
  const output = typeof state?.output === 'string' ? state.output : ''
  const runID = str(metadata?.runID) || (resumeCall ? str(input?.run_id) : null) || null
  if (resumeCall) {
    // The card of the call that started the run follows it again; a resume MiMo refused is a tool row.
    if (!runID || state?.status === 'error' || (state?.status === 'completed' && !/"resumed"\s*:\s*true/.test(output))) return null
    const starter = context.workflowStarter?.(runID)
    if (starter && starter !== part.id) return null
  }
  const background = resumeCall || input?.async === true
  // A background start that failed before MiMo named its run: a tool row.
  if (background && !runID) return null
  const key = runID ?? `call-${part.callID ?? part.id}`
  const meta = metadata?.status
  let status = meta === 'failed' ? 'failed' : meta === 'cancelled' ? 'stopped' : meta === 'completed' ? 'completed'
    : state?.status === 'error' ? (/abort|cancel|interrupt/i.test(String(state?.error ?? '')) ? 'stopped' : 'failed')
      // A finished call without a terminal status in its metadata: its output says how the run ended.
      : state?.status === 'completed' ? (/(?:^|\n)Error: [^\n]*\nrun_id: /.test(output) ? 'failed' : /(?:^|\n)Cancelled\.\nrun_id: /.test(output) ? 'stopped' : 'completed')
        : 'running'
  const row = runID ? context.workflowRuns?.get(runID) ?? null : null
  const callEnd = Number.isFinite(state?.time?.end) ? state.time.end : null
  const resumed = !background && status !== 'running' && Boolean(runID) && (context.workflowResumed?.has(runID) === true
    || (row !== null && callEnd !== null && Number.isFinite(row.updatedAt) && row.updatedAt > callEnd + RESUME_GAP_MS))
  const follow = background || resumed
  let interrupted = false
  if (follow) {
    if (row && RUN_STATUS[row.status]) status = RUN_STATUS[row.status]
    else if (background) status = state?.status === 'error' ? 'failed' : 'running'
    // MiMo's list keeps a run it quit with as running (persistence's row); this MiMo no longer runs it.
    if (status === 'running' && context.workflowLive?.(runID) === false) { status = 'failed'; interrupted = true }
  }
  const liveTranscript = follow && runID ? context.workflowTranscripts?.get(runID) : null
  const transcript = (Array.isArray(liveTranscript) ? liveTranscript : Array.isArray(metadata?.transcript) ? metadata.transcript : []).filter((entry) => entry && typeof entry.text === 'string')
  const progress = []
  const nodes = runID ? context.workflowStructures?.get(runID) : null
  let current = null
  let settledAgents = 0
  if (Array.isArray(nodes) && nodes.length) {
    const phases = new Map()
    for (const node of nodes) {
      if (node?.type !== 'phase') continue
      const entry = { type: 'workflow_phase', index: phases.size, title: String(node.title ?? '') }
      phases.set(node.id, entry)
      progress.push(entry)
    }
    let index = 0
    for (const node of nodes) {
      if (node?.type !== 'agent' && node?.type !== 'workflow') continue
      const phase = phases.get(node.phaseId)
      let agentState = NODE_STATE[node.status] ?? 'progress'
      // The run ended with the agent still going: cancelled with a stopped run, cut short with a failed one.
      if (agentState === 'progress' && status !== 'running') agentState = status === 'stopped' ? 'skipped' : 'error'
      const tokens = node.type === 'agent' && typeof node.actorID === 'string' ? context.actorTokens?.(node.actorID) ?? 0 : 0
      if (agentState !== 'progress') settledAgents++
      progress.push({
        type: 'workflow_agent', index: index++, id: String(node.id), label: str(node.type === 'workflow' ? node.name : node.label) || str(node.agentType) || 'Agent', state: agentState,
        ...(phase ? { phaseIndex: phase.index, phaseTitle: phase.title } : {}),
        ...(str(node.model) ? { model: node.model } : {}),
        ...(Number.isFinite(node.durationMs) ? { durationMs: node.durationMs } : {}),
        ...(tokens > 0 ? { tokens } : {}),
        ...(typeof node.actorID === 'string' ? { actorId: node.actorID } : {}),
        ...(agentState === 'error' ? { error: node.status === 'failed' ? 'Agent failed' : 'Workflow ended before completion' } : {}),
        ...(agentState === 'progress' ? { progressSupported: false } : {}),
      })
    }
    const title = str(follow && row ? row.currentPhase : metadata?.currentPhase)
    const visited = progress.filter((entry) => entry.type === 'workflow_phase')
    current = (title ? visited.findLast((entry) => entry.title === title)?.index : undefined) ?? (visited.length ? visited.length - 1 : null)
  } else {
    const phaseIndex = new Map()
    for (const entry of transcript) if (entry.kind === 'phase' && !phaseIndex.has(entry.text)) { phaseIndex.set(entry.text, phaseIndex.size); progress.push({ type: 'workflow_phase', index: phaseIndex.size - 1, title: entry.text }) }
    const phaseTitle = follow && row ? row.currentPhase : metadata?.currentPhase
    current = typeof phaseTitle === 'string' && phaseIndex.has(phaseTitle) ? phaseIndex.get(phaseTitle) : phaseIndex.size ? phaseIndex.size - 1 : null
    const counts = follow && row ? { running: row.running, succeeded: row.succeeded, failed: row.failed } : metadata?.counters && typeof metadata.counters === 'object' ? metadata.counters : {}
    const count = (value) => (Number.isInteger(value) && value > 0 ? value : 0)
    const running = status === 'running' ? 'progress' : status === 'stopped' ? 'skipped' : 'error'
    for (const [agentState, total] of [['done', count(counts.succeeded)], ['error', count(counts.failed)], [running, count(counts.running)]]) {
      for (let i = 0; i < total; i++) progress.push({ type: 'workflow_agent', index: progress.filter((entry) => entry.type === 'workflow_agent').length, id: `${agentState}-${i}`, label: 'Agent', state: agentState, ...(agentState === 'error' ? { error: 'Agent failed' } : {}) })
      if (agentState !== 'progress') settledAgents += total
    }
  }
  const startedAt = Number.isFinite(state?.time?.start) ? state.time.start : context.firstSeen?.(key)
  // A followed run ends when MiMo's row last changed, not when its call did.
  const endedAt = !follow ? callEnd : status === 'running' ? null : row && Number.isFinite(row.updatedAt) ? row.updatedAt : callEnd
  const name = str(input?.name) || (follow ? str(row?.name) : null) || 'workflow'
  const lastLog = [...transcript].reverse().find((entry) => entry.kind === 'log')?.text ?? null
  const failure = interrupted ? 'MiMo stopped before this workflow finished.'
    : follow && str(row?.error) ? row.error.split('\n')[0] : typeof state?.error === 'string' ? state.error : (status === 'failed' ? /(?:^|\n)Error: ([^\n]*)(?:\n[^\n]*)*?\nrun_id: /.exec(output)?.[1] : null) ?? null
  const totalTokens = progress.reduce((sum, entry) => sum + (entry.tokens || 0), 0)
  const run = {
    id: key, source: 'model', callId: part.callID ?? part.id, runId: runID,
    name, description: name, status, ...(Number.isFinite(startedAt) ? { startedAt } : {}), background: follow,
    ...(status !== 'running' ? { completedAt: endedAt ?? startedAt, durationMs: endedAt && Number.isFinite(startedAt) ? Math.max(0, endedAt - startedAt) : undefined } : {}),
    ...(status === 'running' && lastLog ? { summary: lastLog } : status === 'failed' ? { summary: failure ? failure.slice(0, 400) : 'Workflow failed' } : status === 'stopped' ? { summary: 'Stopped' } : {}),
    ...(current !== null && current !== undefined ? { currentPhase: current } : {}),
    // MiMo cancels a run only from its own workflow tool (operation 'cancel'; no route): a run in its turn stops with the
    // turn; one that goes on after its call (background, resumed) through a cancel the bridge asks the model for.
    stopScope: follow ? 'run' : 'turn',
    // MiMo replays a failed or stopped top-level run from its journal (codeDesktop/workflow/resume).
    ...(runID && MIMO_TOP_RUN.test(runID) && (status === 'failed' || status === 'stopped') ? { resumable: true } : {}),
    workflowProgress: progress,
    usage: { totalTokens },
  }
  // Monotonic, as the app keeps the run with the higher sequence: everything counted here only grows (transcript lines,
  // the ones a capped transcript omits included, agents seen and settled, the end); the thread's projector also bumps it
  // on any other change (tokens, durations).
  const omitted = transcript.reduce((sum, entry) => sum + (Number(/^…\((\d+) lines omitted\)$/.exec(entry.text)?.[1]) || 0), 0)
  const floor = transcript.length + omitted + progress.length + settledAgents + (status === 'running' ? 0 : 1)
  run.sequence = context.workflowSequence ? context.workflowSequence(key, run, floor) : floor
  return run
}

const IMAGE_FILE = /\.(png|jpe?g|gif|webp)$/i
/** A completed read / view_image call that showed the model an image (not a PDF or text). */
function viewedImage(tool, file, state, output) {
  const attachments = Array.isArray(state.attachments) ? state.attachments : []
  if (attachments.some((attachment) => String(attachment?.mime ?? '').startsWith('image/'))) return true
  if (attachments.length) return false
  // Attachments are left out of some histories: the tools' own success line, on an image file.
  return IMAGE_FILE.test(file) && (tool === 'view_image' ? /^Image viewed successfully/.test(output ?? '') : /^Image read successfully/.test(output ?? ''))
}

/**
 * A tool input without the session argument the plugin adds to OpenClaude Desktop's own tools (app-tools.js): older calls
 * still have it in their stored input (the plugin's tool.execute.after drops it from new ones).
 */
function withoutSessionArg(input) {
  return input && typeof input === 'object' && !Array.isArray(input) && SESSION_ARG in input ? Object.fromEntries(Object.entries(input).filter(([key]) => key !== SESSION_ARG)) : input
}

function attachmentContent(attachments) {
  const out = []
  for (const file of Array.isArray(attachments) ? attachments : []) {
    const match = /^data:([^;]+);base64,(.*)$/s.exec(file?.url ?? '')
    if (match && match[1].startsWith('image/')) out.push({ type: 'image', data: match[2], mimeType: match[1] })
  }
  return out
}

/** {server, tool} when a tool name is <sanitized server>_<tool> of a known server. */
export function mcpServerOf(name, servers = []) {
  if (typeof name !== 'string') return null
  let best = null
  for (const server of servers ?? []) {
    const prefix = `${String(server).replace(/[^a-zA-Z0-9_-]/g, '_')}_`
    if (name.startsWith(prefix) && (!best || prefix.length > best.prefix.length)) best = { server, tool: name.slice(prefix.length), prefix }
  }
  return best ? { server: best.server, tool: best.tool } : null
}

/** A MiMo actor's thread id, and back. */
export const actorThreadId = (sessionID, actorID) => `${sessionID}~${actorID}`

/**
 * GET /session/:id/message's slice query: MiMo lists only the main agent's slice unless `agent_id` names an actor (its
 * own slice) or is `*` (every slice); OpenCode has no slices (null: no query).
 */
/** An actor's lastError (MiMo records the whole stack) as one line, or null. */
export const actorErrorLine = (value) => (typeof value === 'string' && value.trim() ? value.trim().split('\n')[0].replace(/^Error:\s*/, '').slice(0, 500) || null : null)

export const messageSliceQuery = (flavor, actor = null) => (flavor?.id === 'mimo' ? { agent_id: actor || '*' } : null)
export function parseActorThreadId(id) {
  const index = typeof id === 'string' ? id.indexOf('~') : -1
  return index > 0 ? { sessionID: id.slice(0, index), actorID: id.slice(index + 1) } : null
}

const fileUrlPath = (url) => {
  try { return url.startsWith('file://') ? decodeURIComponent(new URL(url).pathname) : null } catch { return null }
}

/** A user message's parts → Codex UserInput[]. */
export function userContent(parts) {
  const content = []
  for (const part of parts ?? []) {
    if (part.type === 'text' && !part.synthetic && !part.ignored && part.text) content.push({ type: 'text', text: part.text, text_elements: [] })
    else if (part.type === 'file') {
      const file = fileUrlPath(part.url ?? '')
      if (String(part.mime ?? '').startsWith('image/')) content.push(file ? { type: 'localImage', path: file } : { type: 'image', url: part.url })
      else content.push({ type: 'mention', name: part.filename ?? (file ? path.basename(file) : 'file'), path: file ?? part.url ?? '' })
    } else if (part.type === 'agent' && part.name) content.push({ type: 'text', text: `@${part.name}`, text_elements: [] })
    else if (part.type === 'skill' && part.name) content.push({ type: 'skill', name: part.name, path: '' })
    else if (part.type === 'subtask' && part.prompt) content.push({ type: 'text', text: part.description ? `${part.description}` : part.prompt, text_elements: [] })
  }
  return content
}

/** A completed assistant message whose JSON answer is stored on info, outside its text parts. */
export function structuredMessageItem(info) {
  if (info.structured === undefined || !info.time?.completed) return null
  return { type: 'agentMessage', id: `${info.id}-structured`, text: JSON.stringify(info.structured), phase: null, memoryCitation: null, delivery: null, questions: null }
}

/**
 * The language-server errors OpenCode reported after an edit or write (tool/edit.ts, write.ts: metadata.diagnostics
 * {file: LSP Diagnostic[]}; the model reads the same errors as 'LSP errors detected'): [{path, line, column, message}],
 * errors only (severity 1), at most 20, as the edit card's Diagnostics list.
 */
export function diagnosticsOf(metadata) {
  const out = []
  const all = metadata?.diagnostics && typeof metadata.diagnostics === 'object' ? metadata.diagnostics : {}
  for (const [file, issues] of Object.entries(all)) {
    for (const issue of Array.isArray(issues) ? issues : []) {
      if (issue?.severity !== 1 || typeof issue.message !== 'string') continue
      out.push({ path: file, line: Number.isInteger(issue.range?.start?.line) ? issue.range.start.line + 1 : null, column: Number.isInteger(issue.range?.start?.character) ? issue.range.start.character + 1 : null, message: issue.message.slice(0, 500) })
      if (out.length >= 20) return out
    }
  }
  return out
}

const isSyntheticUser = (message) => message.parts.length > 0 && message.parts.every((part) => part.synthetic || part.type === 'compaction' || part.ignored)

/**
 * A prompt MiMo's scheduler fired (cron / loop: session/prompt.ts injectScheduledPrompt): its text part is synthetic
 * with metadata.origin {kind: 'cron', taskId, kindOfTask, firedAt}. {kind, taskId, kindOfTask, firedAt} or null.
 */
export function scheduledOrigin(message) {
  for (const part of message?.parts ?? []) {
    const origin = part?.metadata?.origin
    if (part?.type === 'text' && origin && typeof origin === 'object' && origin.kind === 'cron') {
      return { kind: 'cron', taskId: typeof origin.taskId === 'string' ? origin.taskId : null, kindOfTask: typeof origin.kindOfTask === 'string' ? origin.kindOfTask : null,
        firedAt: Number.isFinite(origin.firedAt) ? origin.firedAt : message.info?.time?.created ?? null }
    }
  }
  return null
}
const hasCompaction = (message) => message.parts.some((part) => part.type === 'compaction')

// A transport failure (no HTTP answer at all), as the AI SDK and Node report it.
const TRANSPORT_FAILURE = /ECONNREFUSED|ECONNRESET|ENOTFOUND|EAI_AGAIN|ETIMEDOUT|EHOSTUNREACH|ENETUNREACH|socket hang up|fetch failed|network error|Unable to connect/i

/**
 * An OpenCode message error → Codex TurnError. Only a failure that never got an HTTP answer is a
 * connection problem; a provider's 4xx answer says what was wrong with the request or account.
 */
export function errorInfoOf(error) {
  if (!error) return null
  const name = error.name ?? ''
  const data = error.data ?? {}
  const message = data.message ?? error.message ?? name ?? 'The turn failed.'
  const status = Number.isInteger(data.statusCode) ? data.statusCode : null
  let codexErrorInfo = 'other'
  if (name === 'ContextOverflowError' || /context|too long|maximum context/i.test(message)) codexErrorInfo = 'contextWindowExceeded'
  // MiMo's ended free API ('MiMo free API service has ended. Sign in or configure a third-party API.'): a sign-in fixes it.
  else if (name === 'ProviderAuthError' || status === 401 || status === 403 || /free API service has ended/i.test(message)) codexErrorInfo = 'unauthorized'
  // A 429 for a used-up plan quota (MiMo's 'quota of Token Plan has been exhausted') is a usage limit, not throttling.
  else if (status === 429 && /token plan|quota/i.test(message)) codexErrorInfo = 'usageLimitExceeded'
  else if (status === 429) codexErrorInfo = 'rateLimitExceeded'
  // Payment required: out of balance (MiMo 402 'Insufficient account balance'). additionalDetails BILLING tells the
  // app it is a balance to top up, not a limit that resets.
  else if (status === 402) return { message: String(message).slice(0, 4000), codexErrorInfo: 'usageLimitExceeded', additionalDetails: 'BILLING', misalignment: null }
  else if (status === 529 || (status === 503 && /overload/i.test(message))) codexErrorInfo = 'serverOverloaded'
  else if (status !== null && status >= 500) codexErrorInfo = 'internalServerError'
  // A request timeout is the one 4xx a retry can fix.
  else if (status === 408) codexErrorInfo = { httpConnectionFailed: { httpStatusCode: 408 } }
  // 400 / 404 (unknown model) / 413 / 422 …: the provider rejected the request.
  else if (status !== null && status >= 400) codexErrorInfo = 'badRequest'
  else if (name === 'APIError' || TRANSPORT_FAILURE.test(message)) codexErrorInfo = { httpConnectionFailed: { httpStatusCode: status } }
  return { message: String(message).slice(0, 4000), codexErrorInfo, additionalDetails: name || null, misalignment: null }
}

// OpenCode 2.x's usage-limit error types (session/to-session-error.ts): a plan or budget used up, not throttling.
const V2_USAGE_LIMITS = new Set(['provider.quota', 'provider.free-limit', 'provider.go-limit', 'provider.budget-limit', 'provider.model-budget-limit', 'provider.chatgpt-limit'])
// A stop, never an error: the user's interrupt, or a compaction cut short by one.
const V2_STOPS = new Set(['aborted', 'compaction.interrupted'])

/** Whether an OpenCode 2.x SessionError is an interruption (no turn error). */
export const v2Interrupted = (error) => V2_STOPS.has(error?.type)

/** OpenCode 2.x's provider for the user's own Claude Code (v2/account.js CLAUDE_ID). */
export const CLAUDE_AGENT = 'claude-agent'
// Claude Code 2.1.322's failures a new sign-in fixes, interactive and -p (the Agent SDK's) wordings: "OAuth token revoked
// · Please run /login", "Login reached its time limit · …", "Failed to authenticate: this login reached its time limit
// and cannot be renewed. Run `claude auth login` …", "Failed to authenticate: OAuth session expired and could not be
// refreshed", "Authentication required · Sign in again to continue", "Anthropic profile login expired · …", "Your
// organization has disabled API key authentication · …", and older ones ("Invalid API key · Please run /login", "OAuth
// token has expired", "Not logged in · Please run /login"). OpenCode's claude-agent rewrites "Please run /login" to "Run
// `claude auth login` in a terminal" and turns each into a plain error (type provider.unknown, no status).
const CLAUDE_SIGN_IN = /Please run \/login|Run `claude auth login`|Run \/login to sign in|login reached its time limit|Login expired|OAuth token (?:revoked|has expired|has been revoked)|OAuth session expired and could not be refreshed|Anthropic profile login expired|Re-authenticate your Anthropic profile|Sign in again (?:to continue|with your claude\.ai account)|organization has disabled API key authentication|Not logged in ·|Failed to authenticate\. API Error: 401\b/i
// Auth failures a new sign-in doesn't fix: another process refreshing the login, a full disk under ~/.claude, the
// network, a gateway (their texts may still mention /login: these win).
const CLAUDE_AUTH_TEMPORARY = /another Claude Code process is refreshing|Could not refresh your login: the disk|Failed to refresh OAuth token: the disk|This may be a temporary network issue|gateway could not authenticate with its upstream|signing in again won['’]t/i
// Texts only Claude Code writes, for a failure whose model is unknown (no step ran).
const CLAUDE_CODE_TEXT = /claude auth login|\/login\b|Claude Code|claude\.ai account|Anthropic profile|claude setup-token|CLAUDE_CODE_OAUTH_TOKEN|login reached its time limit/i

/** A failure's text → 'signIn' (Claude Code needs a new sign-in), 'temporary' (an auth hiccup: try again) or null. */
export function claudeAuthFailure(message) {
  const text = String(message ?? '')
  if (CLAUDE_AUTH_TEMPORARY.test(text)) return 'temporary'
  return CLAUDE_SIGN_IN.test(text) ? 'signIn' : null
}

/**
 * A TurnError of a Claude Code sign-in failure, marked for the app (codeDesktop.signInProvider 'claude-agent'): when the
 * failing turn ran a claude-agent model, or (no model known) its text is unmistakably Claude Code's. Others unchanged.
 */
export function markClaudeSignIn(error, providerID = null) {
  if (!error || error.codexErrorInfo !== 'unauthorized' || claudeAuthFailure(error.message) !== 'signIn') return error
  if (providerID ? providerID !== CLAUDE_AGENT : !CLAUDE_CODE_TEXT.test(error.message)) return error
  const own = error.codeDesktop && typeof error.codeDesktop === 'object' ? error.codeDesktop : {}
  return { ...error, codeDesktop: { ...own, signInProvider: CLAUDE_AGENT } }
}

/**
 * An OpenCode 2.x SessionError {type, message, status?, retryAfterMs?} → Codex TurnError, by its type first (null for
 * an interruption). additionalDetails is the type.
 */
export function errorInfoOfV2(error) {
  if (!error || v2Interrupted(error)) return null
  const type = typeof error.type === 'string' ? error.type : ''
  const message = error.message || type || 'The turn failed.'
  const status = Number.isInteger(error.status) ? error.status : null
  let codexErrorInfo = 'other'
  // Claude Code's own sign-in failures come as plain errors (provider.unknown): their text says it. Its temporary auth
  // failures stay retryable whatever their type.
  const claude = claudeAuthFailure(message)
  if (claude === 'signIn' || (claude !== 'temporary' && (type === 'provider.auth' || status === 401 || status === 403))) codexErrorInfo = 'unauthorized'
  else if (claude === 'temporary') codexErrorInfo = 'other'
  else if (V2_USAGE_LIMITS.has(type)) codexErrorInfo = 'usageLimitExceeded'
  else if (type === 'provider.rate-limit' || status === 429) codexErrorInfo = 'rateLimitExceeded'
  // 2.x compacts on an overflow itself: one that still fails says so only in its message.
  else if (/context|too long|maximum context/i.test(message)) codexErrorInfo = 'contextWindowExceeded'
  else if (status === 402) return { message: String(message).slice(0, 4000), codexErrorInfo: 'usageLimitExceeded', additionalDetails: 'BILLING', misalignment: null }
  else if (status === 529 || (status === 503 && /overload/i.test(message))) codexErrorInfo = 'serverOverloaded'
  else if (type === 'provider.internal' || (status !== null && status >= 500)) codexErrorInfo = 'internalServerError'
  else if (type === 'provider.timeout' || status === 408) codexErrorInfo = { httpConnectionFailed: { httpStatusCode: 408 } }
  else if (type === 'provider.transport') codexErrorInfo = { httpConnectionFailed: { httpStatusCode: status } }
  else if (['provider.invalid-request', 'provider.unsupported-operation', 'provider.no-route', 'provider.invalid-output'].includes(type) || (status !== null && status >= 400)) codexErrorInfo = 'badRequest'
  return { message: String(message).slice(0, 4000), codexErrorInfo, additionalDetails: type || null, misalignment: null }
}

/**
 * The thread's message store and its Codex view. `meta` carries the bridge's
 * own facts: steer message ids, remembered inputs, review turns.
 */
export class Projector {
  /**
   * @param {{ threadId: string, cwd: string, meta?: object, mcpServers?: () => string[], askDiffs?: Map<string, string> }} options
   */
  constructor({ threadId, cwd, meta = {}, mcpServers = () => [], askDiffs = new Map(), actor = null, api = 'v1', staticTokens = () => 0, keptTokens = null }) {
    this.threadId = threadId
    // OpenCode 2.x: the tokens every request carries whatever the conversation holds (system prompt, tools…), as the
    // thread's live estimate after a compaction counts them (v2/turns.js staticBreakdownTokensV2); 0 when unknown.
    this.staticTokens = staticTokens
    // What a completed compaction kept verbatim beside its summary, by its message id (v2/turns.js
    // compactionKeptTokensV2); null from it: unknown, so no estimate stands. Not given: the summary alone is counted.
    this.keptTokens = keptTokens
    // OpenCode 2.x: a Plan-mode turn's plan text, read once (turn id → text).
    this.planTexts = new Map()
    // The agent's HTTP API generation: 'v2' (OpenCode 2.x) keeps its messages in the server's order and groups turns by it.
    this.api = api
    // MiMo: the actor whose messages this view shows (null: the main agent's).
    this.actor = actor
    this.cwd = cwd
    this.meta = meta
    this.mcpServers = mcpServers
    this.askDiffs = askDiffs
    /** @type {Map<string, {info: any, parts: any[]}>} */
    this.messages = new Map()
    // MiMo: the other agents' slices of the same session (id → {info, parts}): their tokens (workflow agents) and how
    // each actor ended (actorStates), never this view's transcript.
    this.slices = new Map()
    // MiMo: actor id → {state, error} from GET /session/:id/actors and live actor.status (the thread sets it).
    this.actorStates = new Map()
    this.revert = null
    // task/actor part id → child session id (learned from session.created).
    this.children = new Map()
    // MiMo workflow runs: runID → structure nodes (the thread fetches them while a run is live), and per run its
    // first-seen time (a part with no time.start yet) and last projection with its sequence.
    this.workflowStructures = new Map()
    this.workflowSeen = new Map()
    this.workflowSeq = new Map()
    // MiMo's run list rows (runID → RunSummary) and full transcripts of the runs that go on after their call, the runs
    // it ran again since their call ended, and whether a run still runs in this MiMo (set by the thread; null: unknown).
    this.workflowRuns = new Map()
    this.workflowTranscripts = new Map()
    this.workflowResumed = new Set()
    this.workflowLive = null
  }

  /** runID → the id of the part whose card shows it: the first call that started it, else the first resume call. */
  workflowStarters() {
    const started = new Map()
    const resumed = new Map()
    for (const { parts } of this.ordered()) {
      for (const part of parts) {
        if (part?.type !== 'tool' || part.tool !== 'workflow') continue
        const input = part.state?.input ?? {}
        const operation = input.operation ?? 'run'
        if (operation === 'run' && typeof part.state?.metadata?.runID === 'string' && !started.has(part.state.metadata.runID)) started.set(part.state.metadata.runID, part.id)
        else if (operation === 'resume' && typeof input.run_id === 'string' && !resumed.has(input.run_id)) resumed.set(input.run_id, part.id)
      }
    }
    for (const [runID, id] of resumed) if (!started.has(runID)) started.set(runID, id)
    return started
  }

  load(list) {
    this.messages.clear()
    this.slices.clear()
    for (const entry of list ?? []) {
      if (!entry?.info?.id) continue
      // Another agent's slice of a MiMo session (its actors): kept for their tokens and outcome, never projected here.
      if (this.owns(entry.info)) this.messages.set(entry.info.id, { info: entry.info, parts: [...(entry.parts ?? [])] })
      else this.slices.set(entry.info.id, { info: entry.info, parts: [...(entry.parts ?? [])] })
    }
  }

  /** A message of another agent's slice that arrived live (MiMo routes it to the actor's own thread). */
  noteSlice(info, part = null) {
    if (!info?.id && !part?.messageID) return
    const id = info?.id ?? part.messageID
    const entry = this.slices.get(id) ?? { info: info ?? { id }, parts: [] }
    if (info) entry.info = info
    if (part?.id) {
      const index = entry.parts.findIndex((candidate) => candidate.id === part.id)
      if (index >= 0) entry.parts[index] = part
      else entry.parts.push(part)
    }
    this.slices.set(id, entry)
  }

  upsertMessage(info) {
    const entry = this.messages.get(info.id)
    if (entry) entry.info = info
    else this.messages.set(info.id, { info, parts: [] })
    return this.messages.get(info.id)
  }

  upsertPart(part) {
    const entry = this.messages.get(part.messageID) ?? this.upsertMessage({ id: part.messageID, sessionID: part.sessionID, role: 'assistant', time: { created: Date.now() } })
    const index = entry.parts.findIndex((candidate) => candidate.id === part.id)
    if (index >= 0) entry.parts[index] = part
    else entry.parts.push(part)
    return entry
  }

  appendDelta(messageID, partID, fieldName, delta) {
    const entry = this.messages.get(messageID)
    const part = entry?.parts.find((candidate) => candidate.id === partID)
    if (!part) return null
    part[fieldName] = (part[fieldName] ?? '') + delta
    return part
  }

  removeMessage(id) { this.messages.delete(id) }

  /** Whether a message belongs to this view (MiMo keeps sub-agent actors in the same session). */
  owns(info) {
    const agent = info?.agentID
    return this.actor ? agent === this.actor : !agent || agent === 'main'
  }

  ordered() {
    // OpenCode 2.x: as listed (seq order; live messages are appended), a staged revert hiding its message and after.
    if (this.api === 'v2') return beforeRevert([...this.messages.values()], this.revert)
    const list = [...this.messages.values()].filter((entry) => this.owns(entry.info))
    if (this.meta.repairedCreated) for (let i = 0; i < list.length; i++) {
      const entry = list[i]
      const created = this.meta.repairedCreated[entry.info.id]
      if (Number.isFinite(created)) list[i] = { ...entry, info: { ...entry.info, time: { ...entry.info.time, created } } }
    }
    list.sort((a, b) => (a.info.time?.created ?? 0) - (b.info.time?.created ?? 0) || (a.info.id < b.info.id ? -1 : a.info.id > b.info.id ? 1 : 0))
    if (this.revert?.messageID) return list.filter((entry) => entry.info.id < this.revert.messageID)
    return list
  }

  context() {
    let tokens = null
    let starters = null
    let subagents = null
    return {
      threadId: this.threadId, cwd: this.cwd, mcpServers: this.mcpServers(), askDiffs: this.askDiffs, children: this.children, api: this.api,
      workflowStructures: this.workflowStructures,
      workflowRuns: this.workflowRuns, workflowTranscripts: this.workflowTranscripts, workflowResumed: this.workflowResumed,
      workflowLive: (runID) => (this.workflowLive ? this.workflowLive(runID) : undefined),
      workflowStarter: (runID) => { starters ??= this.workflowStarters(); return starters.get(runID) ?? null },
      // A workflow agent's tokens: its actor's own assistant messages (MiMo keeps actors in the parent session).
      actorTokens: (actorID) => {
        if (!tokens) {
          tokens = new Map()
          for (const { info } of [...this.messages.values(), ...this.slices.values()]) {
            if (info?.role !== 'assistant' || !info.tokens || typeof info.agentID !== 'string') continue
            tokens.set(info.agentID, (tokens.get(info.agentID) ?? 0) + tokenBreakdown(info.tokens).totalTokens)
          }
        }
        return tokens.get(actorID) ?? 0
      },
      actorOutcome: (actorID) => this.actorOutcome(actorID),
      subagentOutcome: (childID, messageID) => { subagents ??= this.subagentOutcomes(); return subagents(childID, messageID) },
      firstSeen: (key) => { if (!this.workflowSeen.has(key)) this.workflowSeen.set(key, Date.now()); return this.workflowSeen.get(key) },
      workflowSequence: (key, run, floor) => {
        const body = JSON.stringify({ ...run, sequence: 0 })
        const last = this.workflowSeq.get(key)
        const sequence = !last ? floor : last.body === body ? Math.max(last.sequence, floor) : Math.max(last.sequence + 1, floor)
        this.workflowSeq.set(key, { body, sequence })
        return sequence
      },
    }
  }

  /**
   * How a MiMo actor (background sub-agent) stands, as a collabAgentToolCall agentsStates entry ({status, message}), or
   * null when nothing says: MiMo's own record (actorStates: executionState running | completed | failed | cancelled |
   * stopped, lastError) first, else its slice's last assistant message once it finished.
   */
  actorOutcome(actorID) {
    if (typeof actorID !== 'string' || !actorID) return null
    const own = [...this.slices.values(), ...this.messages.values()]
      .filter((entry) => entry.info?.agentID === actorID && entry.info.role === 'assistant')
      .sort((a, b) => (a.info.time?.created ?? 0) - (b.info.time?.created ?? 0) || (a.info.id < b.info.id ? -1 : a.info.id > b.info.id ? 1 : 0))
    const last = own.at(-1)
    const text = last ? (last.parts ?? []).filter((part) => part?.type === 'text' && !part.synthetic && typeof part.text === 'string').map((part) => part.text).join('').trim() || null : null
    const failure = last?.info?.error ? errorInfoOf(last.info.error)?.message ?? null : null
    const known = this.actorStates.get(actorID)
    switch (known?.state) {
      case 'running': return { status: 'running', message: null }
      case 'completed': return { status: 'completed', message: text }
      // The slice's own error reads better than the record's ('Error: Actor assistant failed: APIError' and a stack).
      case 'failed': return { status: 'errored', message: failure ?? known.error ?? null }
      case 'cancelled': case 'stopped': return { status: 'interrupted', message: known.error ?? null }
    }
    if (!last || !Number.isFinite(last.info.time?.completed)) return null
    if (last.info.error) return { status: 'errored', message: failure }
    return last.info.finish && last.info.finish !== 'tool-calls' && last.info.finish !== 'unknown' ? { status: 'completed', message: text } : null
  }

  /**
   * OpenCode 2.x: how a background sub-agent ended, as an agentsStates entry, from the synthetic message its end left in
   * this session (subagent-completion.ts: metadata {source: 'subagent', childID, state}, text `<subagent sessionID=…
   * state=…>\n{result}\n</subagent>`): the first one after the call's own message (a follow-up call to the same child
   * waits for the next one), or null.
   */
  subagentOutcomes() {
    const positions = new Map()
    const ends = new Map()
    this.ordered().forEach(({ info, parts }, index) => {
      positions.set(info?.id, index)
      const metadata = info?.type === 'synthetic' ? info.metadata : null
      if (metadata?.source !== 'subagent' || typeof metadata.childID !== 'string') return
      const text = (parts ?? []).filter((part) => part?.type === 'text' && typeof part.text === 'string').map((part) => part.text).join('\n')
      const message = (/^<subagent\b[^>]*>\n?([\s\S]*?)\n?<\/subagent>\s*$/.exec(text)?.[1] ?? text).trim() || null
      const status = metadata.state === 'completed' ? 'completed' : metadata.state === 'error' ? 'errored' : metadata.state === 'cancelled' ? 'interrupted' : null
      if (status) ends.set(metadata.childID, [...(ends.get(metadata.childID) ?? []), { index, status, message }])
    })
    return (childID, messageID) => {
      const after = positions.get(messageID) ?? -1
      const end = (ends.get(childID) ?? []).find((candidate) => candidate.index > after)
      return end ? { status: end.status, message: end.message } : null
    }
  }

  /** One part → its Codex item (null for parts with no item). */
  itemOf(part, message) {
    if (part.type === 'text') {
      if (part.synthetic || part.ignored || message.info.role !== 'assistant' || message.info.summary) return null
      return { type: 'agentMessage', id: part.id, text: part.text ?? '', phase: null, memoryCitation: null, delivery: null, questions: null }
    }
    if (part.type === 'reasoning') return { type: 'reasoning', id: part.id, summary: part.text ? [part.text] : [], content: [] }
    if (part.type === 'tool') return toolItem(this.api === 'v2' ? this.declinedV2(part) : part, this.context())
    if (part.type === 'compaction') {
      // OpenCode 2.x says how the compaction went (running | completed | failed): a failed one compacted nothing, and
      // says why (its message's error; none for one the user stopped). 1.x has no status: the item carries none.
      const status = part.status === 'running' ? 'inProgress' : part.status === 'completed' ? 'completed' : part.status === 'failed' ? 'failed' : null
      const reason = status === 'failed' ? errorInfoOfV2(message?.info?.error)?.message ?? null : null
      return { type: 'contextCompaction', id: part.id, ...(status ? { status } : {}), ...(reason ? { error: { message: reason } } : {}) }
    }
    return null
  }

  /**
   * OpenCode 2.x: a call the user turned down with nothing to say ended in an interrupt (v2/asks.js: v2's own decline
   * would end the execution as a shutdown), 'Tool execution interrupted'; the thread's `declined` names it.
   */
  declinedV2(part) {
    const declined = this.meta?.declined
    if (part.state?.status !== 'error' || !Array.isArray(declined) || !declined.includes(part.id)) return part
    return { ...part, state: { ...part.state, errorType: 'aborted', error: 'The user declined this tool call' } }
  }

  /**
   * An imported reply's text part (thread-import.js) as its blocks: prose and settled tool rows, along the thread's
   * importBlocks (import-display.js). null for every other part. History only: an imported part never streams.
   */
  importedItemsOf(part, message, seen) {
    const index = this.meta?.importBlocks
    if (!index || part.type !== 'text' || part.synthetic || part.ignored || message.info.role !== 'assistant' || message.info.summary) return null
    return importedItems(part.id, part.text, index, (id, text) => ({ type: 'agentMessage', id, text, phase: null, memoryCitation: null, delivery: null, questions: null }), seen)
  }

  /** One part → its Codex items: MiMo's exec script, then each tool it called. */
  itemsOf(part, message) {
    const item = this.itemOf(part, message)
    if (!item) return []
    if (!isExecScript(part)) return [item]
    const context = this.context()
    return [item, ...execSubParts(part).map((sub) => toolItem(sub, context))]
  }

  /**
   * Compute preTokens and postTokens for each compaction part in `ordered`:
   *   preTokens:  totalTokens of the last preceding non-summary assistant message with non-zero tokens
   *   postTokens: inputTokens of the first subsequent non-summary assistant message with non-zero tokens
   *               (only set when finite, >= 0, and strictly less than preTokens)
   */
  compactionMetrics(ordered) {
    const metrics = new Map()
    for (let i = 0; i < ordered.length; i++) {
      const compactions = (ordered[i].parts ?? []).filter((part) => part?.type === 'compaction')
      if (!compactions.length) continue
      let preTokens = 0
      for (let j = i - 1; j >= 0; j--) {
        const info = ordered[j]?.info
        if (info?.role !== 'assistant' || info?.summary || !info?.tokens) continue
        const total = tokenBreakdown(info.tokens).totalTokens
        if (total > 0) { preTokens = total; break }
      }
      let postTokens = null
      for (let k = i + 1; k < ordered.length; k++) {
        const info = ordered[k]?.info
        if (info?.role !== 'assistant' || info?.summary || !info?.tokens) continue
        const bd = tokenBreakdown(info.tokens)
        if (bd.totalTokens <= 0) continue
        if (preTokens > 0 && Number.isFinite(bd.inputTokens) && bd.inputTokens >= 0 && bd.inputTokens < preTokens) postTokens = bd.inputTokens
        break
      }
      for (const part of compactions) metrics.set(part.id, { preTokens, postTokens })
    }
    return metrics
  }

  /**
   * Codex turns. `active` is the open turn's id when the session is busy here.
   * @returns {Array<{id, items, status, error, startedAt, completedAt, durationMs, assistant: any[]}>}
   */
  turns({ busy = false } = {}) {
    if (this.api === 'v2') return this.turnsV2({ busy })
    const ordered = this.ordered()
    const compactions = this.compactionMetrics(ordered)
    const turns = []
    const importedRepliesSeen = new Map()
    const byUser = new Map()
    const steer = new Set(this.meta.steers ?? [])
    const reviews = this.meta.reviews ?? {}
    let current = null
    for (const message of ordered) {
      const info = message.info
      // An imported conversation the agent took only as one context message (thread-import.js fallback): the app shows
      // the imported turns itself.
      if (info.role === 'user' && info.id === this.meta.importTranscript) continue
      if (info.role === 'user') {
        // A scheduled prompt (MiMo cron / loop) is a turn of its own, though its text is synthetic.
        if (current && (steer.has(info.id) || (isSyntheticUser(message) && !hasCompaction(message) && !scheduledOrigin(message)))) {
          byUser.set(info.id, current)
          if (steer.has(info.id)) current.items.push(this.userItem(message))
          continue
        }
        current = { id: info.id, items: [], status: 'completed', error: null, startedAt: seconds(info.time?.created), completedAt: null, durationMs: null, startedMs: info.time?.created ?? null, assistant: [], review: reviews[info.id] ?? null }
        if (hasCompaction(message)) {
          current.compaction = true
          for (const part of message.parts) if (part.type === 'compaction') current.items.push({ type: 'contextCompaction', id: part.id })
        } else current.items.push(this.userItem(message))
        if (current.review) current.items.push({ type: 'enteredReviewMode', id: `${info.id}-review`, review: current.review.label ?? 'Review' })
        turns.push(current)
        byUser.set(info.id, current)
        continue
      }
      const turn = byUser.get(info.parentID) ?? current
      if (!turn) continue
      turn.assistant.push(message)
      for (const part of message.parts) turn.items.push(...(this.importedItemsOf(part, message, importedRepliesSeen) ?? this.itemsOf(part, message)))
      const structured = structuredMessageItem(info)
      if (structured) turn.items.push(structured)
      // The summary OpenCode wrote when it compacted (an assistant message with info.summary): what it now remembers,
      // shown under the compaction marker (codeDesktop.summary, as the DeepSeek bridge reports it).
      if (info.summary) {
        const text = message.parts.filter((part) => part.type === 'text' && !part.synthetic && !part.ignored && part.text).map((part) => part.text).join('\n\n').trim()
        const marker = turn.items.find((item) => item.type === 'contextCompaction')
        if (text && marker) marker.codeDesktop = { ...marker.codeDesktop, summary: [marker.codeDesktop?.summary, text].filter(Boolean).join('\n\n') }
      }
      if (info.time?.completed) turn.completedMs = Math.max(turn.completedMs ?? 0, info.time.completed)
      else if (!info.error) turn.incomplete = true
      if (info.error) {
        turn.status = info.error.name === 'MessageAbortedError' ? 'interrupted' : 'failed'
        turn.error = turn.status === 'failed' ? errorInfoOf(info.error) : null
      }
    }
    const last = turns.at(-1)
    for (const turn of turns) {
      if (turn === last && busy) { turn.status = 'inProgress'; turn.error = null }
      // A reply the agent never finished (the core stopped mid-turn), or a prompt that never got one.
      else if (turn.status === 'completed' && (turn.incomplete || (!turn.assistant.length && !turn.compaction))) turn.status = 'interrupted'
      turn.completedAt = turn.status === 'inProgress' ? null : seconds(turn.completedMs ?? turn.startedMs)
      turn.durationMs = turn.status === 'inProgress' || !turn.startedMs ? null : Math.max(0, (turn.completedMs ?? turn.startedMs) - turn.startedMs)
      if (turn.review && turn.status !== 'inProgress') {
        const text = [...turn.items].reverse().find((item) => item.type === 'agentMessage')?.text ?? ''
        turn.items.push({ type: 'exitedReviewMode', id: `${turn.id}-review-done`, review: text })
      }
      for (const item of turn.items) {
        if (item.type === 'contextCompaction') {
          const metrics = compactions.get(item.id)
          if (metrics) {
            if (metrics.preTokens > 0) item.preTokens = metrics.preTokens
            if (metrics.postTokens !== null) item.postTokens = metrics.postTokens
          }
        }
      }
      // An item still open in a finished turn (interrupted mid-call) closes with it.
      if (turn.status !== 'inProgress') for (const item of turn.items) if (item.status === 'inProgress') item.status = turn.status === 'completed' ? 'completed' : item.type === 'fileChange' || item.type === 'commandExecution' ? 'failed' : 'failed'
    }
    return turns
  }

  /**
   * OpenCode 2.x's turns (v2/history.js attributeTurns): a turn ends at its idle message, whose outcome is the turn's;
   * without one (the last turn still running, a run cut off by a shutdown, a queued prompt delivered in the same run)
   * its steps say how it ended, as on 1.x.
   */
  turnsV2({ busy = false } = {}) {
    const reviews = this.meta.reviews ?? {}
    const ordered = this.ordered()
    const compactions = this.compactionMetrics(ordered)
    const turns = attributeTurns(ordered, { steers: this.meta.steers ?? [] }).map((group) => {
      const startedMs = group.members[0]?.entry.info.time?.created ?? null
      const turn = { id: group.id, kind: group.kind, items: [], status: 'completed', error: null, startedAt: seconds(startedMs), completedAt: null, durationMs: null, startedMs, assistant: [], review: reviews[group.id] ?? null, idle: group.idle, closed: group.closed }
      let failure = null
      for (const { entry, role } of group.members) {
        const info = entry.info
        if (role === 'prompt' || role === 'steer') {
          turn.items.push(this.userItem(entry))
          if (role === 'prompt' && turn.review) turn.items.push({ type: 'enteredReviewMode', id: `${info.id}-review`, review: turn.review.label ?? 'Review' })
          continue
        }
        if (role === 'context') continue
        turn.worked = true
        if (role === 'compaction') {
          if (group.kind === 'compaction') turn.compaction = true
          for (const part of entry.parts) {
            const item = this.itemOf(part, entry)
            if (item && part.summary && info.status === 'completed') item.codeDesktop = { summary: part.summary }
            if (item) turn.items.push(item)
          }
        } else {
          if (role === 'step') turn.assistant.push(entry)
          for (const part of entry.parts) turn.items.push(...this.itemsOf(part, entry))
        }
        if (info.time?.completed) turn.completedMs = Math.max(turn.completedMs ?? 0, info.time.completed)
        // A step, compaction or shell still running ends the turn incomplete unless an idle message says otherwise.
        else if (!info.error && (role !== 'compaction' || info.status === 'running') && (role !== 'shell' || entry.parts[0]?.state?.status === 'running')) turn.incomplete = true
        // A failed step may be followed by one that went on: the last one decides.
        if (role === 'step' || role === 'compaction') failure = info.error ?? (role === 'step' ? null : failure)
      }
      if (failure) { turn.status = v2Interrupted(failure) ? 'interrupted' : 'failed'; turn.error = errorInfoOfV2(failure) }
      const idle = group.idle?.info
      if (idle) {
        turn.status = idle.outcome === 'failed' ? 'failed' : idle.outcome === 'interrupted' ? 'interrupted' : 'completed'
        turn.error = turn.status === 'failed' ? errorInfoOfV2(idle.error ?? failure) ?? { message: 'The turn failed.', codexErrorInfo: 'other', additionalDetails: null, misalignment: null } : null
        turn.incomplete = false
        if (Number.isFinite(idle.time?.created)) turn.completedMs = Math.max(turn.completedMs ?? 0, idle.time.created)
      }
      // A Claude Code sign-in failure says so (the model its last step ran, else the text alone).
      if (turn.error) turn.error = markClaudeSignIn(turn.error, group.members.findLast((member) => member.role === 'step')?.entry.info.providerID ?? null)
      // Plan mode's plan, as the live turn showed it (v2/asks.js planOfTurnV2): a turn the plan agent ran that succeeded.
      const plan = idle && turn.status === 'completed' && !this.actor && group.kind !== 'compaction' && group.kind !== 'shell'
        && group.members.findLast((member) => member.role === 'step')?.entry.info.agent === 'plan' ? this.planTextV2(turn) : ''
      if (plan.trim()) turn.items.push({ type: 'plan', id: `${turn.id}-plan`, text: plan })
      return turn
    })
    const last = turns.at(-1)
    for (const turn of turns) {
      // The user's own command, still running (the server records its end; no execution, so busy says nothing): the
      // last turn runs, an earlier one stays completed with its command item still running.
      if (turn.closed && turn.incomplete) { if (turn === last) turn.status = 'inProgress' }
      // Running here: the last turn, unless its run already ended (a new one has written nothing yet).
      else if (turn === last && busy && !turn.idle && !turn.closed) { turn.status = 'inProgress'; turn.error = null }
      // A reply the agent never finished (the core stopped mid-step), or a prompt that never got one.
      else if (!turn.idle && turn.status === 'completed' && (turn.incomplete || !turn.worked)) turn.status = 'interrupted'
      turn.completedAt = turn.status === 'inProgress' ? null : seconds(turn.completedMs ?? turn.startedMs)
      turn.durationMs = turn.status === 'inProgress' || !turn.startedMs ? null : Math.max(0, (turn.completedMs ?? turn.startedMs) - turn.startedMs)
      if (turn.review && turn.status !== 'inProgress') {
        const text = [...turn.items].reverse().find((item) => item.type === 'agentMessage')?.text ?? ''
        turn.items.push({ type: 'exitedReviewMode', id: `${turn.id}-review-done`, review: text })
      }
      for (const item of turn.items) {
        if (item.type === 'contextCompaction') {
          const metrics = compactions.get(item.id)
          if (metrics) {
            if (metrics.preTokens > 0) item.preTokens = metrics.preTokens
            if (metrics.postTokens !== null) item.postTokens = metrics.postTokens
          }
        }
      }
      if (turn.status !== 'inProgress' && !(turn.closed && turn.incomplete)) for (const item of turn.items) {
        if (item.status === 'inProgress' && !(item.type === 'commandExecution' && item.source === 'user')) {
          item.status = turn.status === 'completed' ? 'completed' : 'failed'
        }
      }
    }
    return turns
  }

  /**
   * OpenCode 2.x: the text of the plan a Plan-mode turn ended with, as planOfTurnV2 reads it live: the plan file the
   * turn wrote (a file under a `.opencode/plan` folder, the only place the plan agent may write), else its last answer.
   * The file is read once per turn: history holds the edits, not the text the file had when the turn ended.
   */
  planTextV2(turn) {
    if (this.planTexts.has(turn.id)) return this.planTexts.get(turn.id)
    const segment = `${path.sep}.opencode${path.sep}plan${path.sep}`
    let text = ''
    for (const item of [...turn.items].reverse()) {
      if (text || item.type !== 'fileChange' || item.status !== 'completed') continue
      for (const change of item.changes ?? []) {
        if (typeof change?.path !== 'string' || !path.isAbsolute(change.path) || !change.path.includes(segment)) continue
        try { text = fs.readFileSync(change.path, 'utf8') } catch {}
        if (text) break
      }
    }
    if (!text.trim()) text = [...turn.items].reverse().find((item) => item.type === 'agentMessage' && item.text?.trim())?.text ?? ''
    this.planTexts.set(turn.id, text)
    return text
  }

  userItem(message) {
    const remembered = this.meta.inputs?.[message.info.id]
    // A scheduled prompt shows its text (synthetic) and says where it came from (codeDesktop.origin, read by the app).
    const origin = scheduledOrigin(message)
    if (origin) return { type: 'userMessage', id: `${message.info.id}-user`, clientId: null,
      content: message.parts.filter((part) => part.type === 'text' && part.text).map((part) => ({ type: 'text', text: part.text, text_elements: [] })), codeDesktop: { origin } }
    return { type: 'userMessage', id: `${message.info.id}-user`, clientId: null, content: Array.isArray(remembered) ? remembered : userContent(message.parts) }
  }

  /** The Codex Turn object. */
  snapshot(turn, itemsView = 'full') {
    return {
      id: turn.id, items: itemsView === 'notLoaded' ? [] : turn.items, itemsView, status: turn.status, error: turn.error,
      startedAt: turn.startedAt, completedAt: turn.completedAt, durationMs: turn.durationMs,
    }
  }

  /** The last completed assistant step's usage and the running total. */
  usage() {
    const total = emptyBreakdown()
    let last = null
    let lastTurnId = null
    let model = null
    // OpenCode 2.x: a step names no user message; its turn is the one it was grouped into.
    const turnOf = this.api === 'v2' ? new Map(this.turnsV2().flatMap((turn) => turn.assistant.map((entry) => [entry.info.id, turn.id]))) : null
    for (const message of this.ordered()) {
      // OpenCode 2.x: a compaction that completed replaced the conversation the last step counted. Until the next
      // step says what the context really holds, the live estimate stands (v2/turns.js emitChangesV2: the static
      // part plus the summary at four characters a token, kept below what was there); nothing to estimate from: unknown.
      if (this.api === 'v2' && message.info.role === 'compaction' && message.info.status === 'completed') {
        const summary = (message.parts ?? []).find((part) => part?.type === 'compaction')?.summary
        const fixed = Number(this.staticTokens?.())
        const kept = typeof this.keptTokens === 'function' ? this.keptTokens(message.info.id) : 0
        const estimate = kept === null ? 0 : (Number.isFinite(fixed) && fixed > 0 ? Math.round(fixed) : 0) + (typeof summary === 'string' && summary ? Math.ceil(summary.length / 4) : 0) + (Number.isFinite(kept) && kept > 0 ? kept : 0)
        const before = last?.totalTokens > 0 ? last.totalTokens : null
        const after = estimate > 0 ? (before !== null && estimate >= before ? Math.max(0, before - 1) : estimate) : 0
        last = after > 0 ? { ...emptyBreakdown(), inputTokens: after, totalTokens: after } : null
        lastTurnId = null
        continue
      }
      if (message.info.role !== 'assistant' || !message.info.tokens) continue
      const breakdown = tokenBreakdown(message.info.tokens)
      if (!breakdown.totalTokens) continue
      addBreakdown(total, breakdown)
      if (message.info.summary) {
        const summaryOut = Number.isFinite(message.info.tokens?.output) && message.info.tokens.output > 0 ? message.info.tokens.output : breakdown.outputTokens
        if (summaryOut > 0) last = { ...emptyBreakdown(), inputTokens: summaryOut, totalTokens: summaryOut }
      } else {
        last = breakdown
      }
      lastTurnId = turnOf ? turnOf.get(message.info.id) ?? null : message.info.parentID ?? null
      model = message.info.providerID && message.info.modelID ? `${message.info.providerID}/${message.info.modelID}` : model
    }
    return { total, last, lastTurnId, model }
  }

  /** The latest plan from todowrite and/or code_desktop update_plan / wrap_up calls as a Codex plan. */
  plan() {
    const servers = this.mcpServers()
    let plan = null
    for (const message of this.ordered()) {
      for (const part of message.parts) {
        for (const tool of isExecScript(part) ? execSubParts(part) : [part]) {
          if (tool?.type !== 'tool') continue
          const status = tool.state?.status
          if (status && status !== 'completed') continue
          // A result that says it is an error (an MCP result's isError a core left "completed") changed no plan.
          if (tool.state?.isError === true || tool.state?.metadata?.isError === true) continue
          const kind = planToolKind(tool.tool, servers)
          if (!kind) continue
          if (kind === 'todowrite') {
            const todos = Array.isArray(tool.state?.metadata?.todos) ? tool.state.metadata.todos
              : Array.isArray(tool.state?.input?.todos) ? tool.state.input.todos : null
            if (todos) plan = planOf(todos)
          } else if (kind === 'update_plan') {
            plan = applyPlanUpdate(plan, tool.state?.input)
          } else if (kind === 'wrap_up') {
            if (Array.isArray(plan)) plan = plan.map((item) => (item.status === 'completed' ? item : { ...item, status: 'completed' }))
          }
        }
      }
    }
    return plan
  }

  /** Text preview: the first user text. */
  preview() {
    for (const message of this.ordered()) {
      if (message.info.role !== 'user') continue
      const text = userContent(message.parts).find((part) => part.type === 'text')?.text
      if (text) return text.slice(0, 200)
    }
    return ''
  }

  lastActivityMs() {
    let latest = null
    for (const message of this.messages.values()) {
      if (!this.owns(message.info)) continue
      const value = message.info.time?.completed ?? message.info.time?.created
      if (Number.isFinite(value) && (latest === null || value > latest)) latest = value
    }
    return latest
  }
}

/**
 * Classify a tool name as a plan/todo mutation tool ('todowrite' | 'update_plan' | 'wrap_up' | null).
 */
export function planToolKind(name, mcpServers = []) {
  if (typeof name !== 'string' || !name) return null
  if (name === 'todowrite') return 'todowrite'
  if (name === 'code_desktop_update_plan' || name === 'mcp__code_desktop__update_plan' || /(?:^|_)code_desktop_+update_plan$/.test(name)) return 'update_plan'
  if (name === 'code_desktop_wrap_up' || name === 'mcp__code_desktop__wrap_up' || /(?:^|_)code_desktop_+wrap_up$/.test(name)) return 'wrap_up'
  const mcp = mcpServerOf(name, mcpServers)
  if (mcp && (mcp.server === 'code_desktop' || mcp.server === 'mcp__code_desktop')) {
    if (mcp.tool === 'update_plan') return 'update_plan'
    if (mcp.tool === 'wrap_up') return 'wrap_up'
  }
  return null
}

const PLAN_SCOPES = new Set(['first_task', 'continuation', 'new_task'])

/** Apply an OpenClaude Desktop `code_desktop_update_plan` call over the running plan list. */
function applyPlanUpdate(current, input) {
  if (!input || typeof input !== 'object') return current
  if (Array.isArray(input.items)) {
    if (typeof input.scope !== 'string' || !PLAN_SCOPES.has(input.scope)) return current
    const next = []
    for (const entry of input.items) {
      if (!entry || typeof entry !== 'object') continue
      const content = typeof entry.content === 'string' ? entry.content.trim() : ''
      if (!content) continue
      const status = entry.status === 'in_progress' || entry.status === 'inProgress' ? 'inProgress'
        : entry.status === 'completed' ? 'completed' : 'pending'
      next.push({ step: content, status })
    }
    return next.length ? next : current
  }
  if (!Array.isArray(current)) return current
  const next = current.map((item) => ({ ...item }))
  const validIndex = (value) => typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= next.length
  if (Array.isArray(input.done)) {
    for (const idx of input.done) if (validIndex(idx)) next[idx - 1].status = 'completed'
  }
  if (validIndex(input.start)) next[input.start - 1].status = 'inProgress'
  if (input.advance === true || input.advance === 'true') {
    const cur = next.findIndex((item) => item.status === 'inProgress')
    if (cur >= 0) next[cur].status = 'completed'
    let nextIdx = next.findIndex((item, index) => index > cur && item.status === 'pending')
    if (nextIdx < 0) nextIdx = next.findIndex((item) => item.status === 'pending')
    if (nextIdx >= 0) next[nextIdx].status = 'inProgress'
  }
  return next
}

/**
 * OpenCode todos (todowrite statuses pending | in_progress | completed | cancelled) → Codex plan steps. Codex plan
 * steps are only pending / inProgress / completed: a cancelled todo is struck through like a finished one but marked
 * abandoned (codeDesktop.state, as taskPlanOf below), so it never reads as done.
 */
export function planOf(todos) {
  return (todos ?? []).filter((todo) => todo && typeof todo.content === 'string').map((todo) => {
    if (todo.status === 'cancelled') return { step: todo.content, status: 'completed', codeDesktop: { state: 'abandoned' } }
    return { step: todo.content, status: todo.status === 'completed' ? 'completed' : todo.status === 'in_progress' ? 'inProgress' : 'pending' }
  })
}

/**
 * MiMo's task list (GET /session/:id/task; task/schema.ts statuses open | in_progress | blocked | done |
 * abandoned) as a Codex plan. Codex plan steps are only pending / inProgress / completed: an abandoned task is
 * struck through like a finished one but says it was abandoned, and a blocked one stays pending, marked blocked.
 */
export function taskPlanOf(tasks) {
  return (Array.isArray(tasks) ? tasks : []).filter((task) => task && (task.summary || task.title)).map((task) => {
    const text = `${task.id ? `${task.id} ` : ''}${task.summary ?? task.title}`
    // codeDesktop.state: the app marks the step Abandoned / Blocked in the reader's language (source-plan-checklist).
    if (task.status === 'abandoned') return { step: text, status: 'completed', codeDesktop: { state: 'abandoned' } }
    if (task.status === 'blocked') return { step: text, status: 'pending', codeDesktop: { state: 'blocked' } }
    return { step: text, status: task.status === 'done' ? 'completed' : task.status === 'in_progress' ? 'inProgress' : 'pending' }
  })
}

/** All fileChange diffs of a turn, one unified diff. */
export function turnDiff(turn) {
  return turn.items.filter((item) => item.type === 'fileChange' && item.status !== 'declined').flatMap((item) => item.changes.map((change) => change.diff)).filter(Boolean).join('\n')
}
