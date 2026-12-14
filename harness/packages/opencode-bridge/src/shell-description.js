// Shared with the desktop's Codex transcript. Keep this module browser-safe.
// Shell paths here use POSIX separators, including on a remote host.
function basename(value) {
  let end = value.length
  while (end && value[end - 1] === '/') end--
  return value.slice(value.lastIndexOf('/', end - 1) + 1, end)
}

const SENSITIVE_CMD = /(?:^|[\s"'=/:_-])(?:\.env\b|\.ssh\b|\.aws\b|\.gnupg\b|id_rsa|id_ed25519|keychain|secret|token|password|passwd|api[_-]?key|authorization:|bearer\s)/i

function safeBase(raw) {
  let cleaned = String(raw ?? '').trim().replace(/^['"]|['"]$/g, '')
  // Trailing shell punctuation, cut by hand: `/[;,)&|>]+$/` is quadratic on a long run of it that is not at the end.
  let end = cleaned.length
  while (end > 0 && ';,)&|>'.includes(cleaned[end - 1])) end--
  cleaned = cleaned.slice(0, end)
  if (!cleaned || cleaned.startsWith('-') || cleaned.startsWith('$') || SENSITIVE_CMD.test(cleaned)) return null
  const base = basename(cleaned)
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
  const head = basename(rawHead).toLowerCase()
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
      // Skip option values so git -C app status describes status, not app.
      let index = 0
      while (rest[index]?.startsWith('-')) {
        index += rest[index] === '-C' || rest[index] === '-c' ? 2 : 1
      }
      const sub = rest[index] ?? ''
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
