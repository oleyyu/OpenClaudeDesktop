/**
 * The plugin the bridge installs for OpenCode 2.x (../plugin.js is 1.x's and MiMo's: v2 loads no 1.x hook factory,
 * core/src/plugin/module.ts). v2 takes a configured local plugin only as a directory, so it is
 * <state>/opencode-plugin/code-desktop/index.js, named in OPENCODE_CONFIG_CONTENT (config.js) with the options
 *   { state, wrapper, appTools: {name, command, environment, env, timeout} | null }
 * The module is `export default {id, setup}` and imports nothing beyond node:fs / node:path (no npm install). It reads
 * the same per-session file as 1.x's (<state>/runtime/sessions/<id>.json, index.js writeRuntime) at every hook; a
 * sub-agent without one yet borrows its root's at once (v2 children inherit `metadata.codeDesktop.root`, or walk
 * `parentID`), project instructions excepted. Hooks (packages/plugin/src/promise/*.ts, core/src/plugin/hooks.ts):
 *
 *   session prompt         waits (≤10 s) for the session's file (and its rulesApplied, when the bridge marks it), unless
 *                          it is a sub-agent whose root has one; a sub-agent without its own sandbox file gets a pointer
 *                          to its root (<state>/runtime/sandbox/<id>.root): the shell wrapper reads the root's profile
 *                          at each command, so the root's mode changes reach it (sandbox.js)
 *   session context        (primary steps; the same shaping runs for `generate`, a side question's request, and for
 *                          `compaction`, so all three send the same system prompt and tools) a custom system prompt replaces OpenCode's prompt ({{model}}, {{provider}},
 *                          {{cwd}} filled in), keeping only the Code Mode catalog, MCP and skill guidance from the
 *                          instruction sources (without them those tools can't be used); project instructions are
 *                          appended; per-model temperature / maxTokens; the default and final prompt are recorded for
 *                          the preview. claude-agent runs Claude Code's own preset and only appends: there the custom
 *                          prompt is its agent role (options.claudeCodeAgent) and the instructions go in
 *                          options.claudeCodeInstructions; it takes no temperature. Before any of that, the session's
 *                          prompt budget switches (runtime `tools` and `skillCatalog`, written only when set): the
 *                          turned-off tools still in the step's list leave it (dropDisabledTools: the ruleset can't
 *                          take out a tool v2 checks under another action than its name, as every browser_* tool is
 *                          under `browser`), and "compact" lists each skill by id with the first sentence of its
 *                          description (compactSkillCatalog), the same bytes at every step. Last, `stablePrefix`
 *                          (not under claude-agent), in two forms:
 *                            "tools" or true: the step's tools keep the order the session first saw them in
 *                              (stableToolOrder; <state>/runtime/tools/<id>.json, the session's own, so it outlives
 *                              the agent server and the bridge, and both forms read and write the same file).
 *                              OpenCode sorts its tools by name, so one that appears mid-session (load_tools, a server
 *                              connecting late) would land between the others and change every definition after it.
 *                              Under "tools" nothing else happens: the system prompt and the messages are a session's
 *                              without the hint, byte for byte
 *                            true only: what only this session has also leaves the system prompt (OpenCode's date and
 *                              environment sources and whatever follows them, and the paragraphs of the instructions
 *                              that name an absolute path: splitSessionText) and opens the first user message in a
 *                              <system-reminder>, which OpenCode's prompt tells the model to follow. Every session then
 *                              sends the same system prompt and tool definitions, so a provider's prefix cache can
 *                              serve one session's to the next whichever of the two it lays out first (Chat
 *                              Completions providers put the tools after the system prompt: a folder named in it ends
 *                              the shared prefix before any tool). With no user message to open, the text stays last
 *                              in the system prompt; a part another plugin rewrote is left as it is. Where the model
 *                              reads its folder changes with this form, which no real model has been checked with
 *   permission evaluate    the session's policy (runtime `policy`: mode, planDirs, agentDirs, roots, grants, noUser):
 *                          a read-only mode refuses file edits outside the plan folders, saved "always" rules
 *                          included; an allow only a saved "always" rule gives (a TUI's, same data folder: v2 adds
 *                          them after every session rule) asks again, so the bridge decides it; plan, workspace and
 *                          agent folders need no card; an "Allow for this session" grant answers an ask; an agent
 *                          nobody answers is refused with a reason instead of a card. These refusals are the policy's:
 *                          in-process, no ask, so none of v2's reject-the-whole-batch (v2/asks.js answers the asks)
 *   shell create.before    the shell is the sandbox wrapper, whatever a project's `shell` says (second line: the
 *                          wrapper is also `shell` in OPENCODE_CONFIG_CONTENT and $SHELL)
 *   mcp transform          servers turned off in Customize › Connectors (<state>/mcp.json `disabled`) are disabled (v2
 *                          drops 1.x's {enabled:false} override); OpenClaude Desktop's own server is set with
 *                          codemode:false (its tools stay direct tools), over any same-named one; mcp.json's
 *                          `disabled` changing reloads MCP (mcp.reload), since the config files don't change then and
 *                          v2 reruns transforms only on config.updated
 *
 * OpenClaude Desktop's own tools name the calling session without the plugin: 1.x's hidden argument (SESSION_ARG) would
 * be dropped by v2's input decode for a schema with additionalProperties:false (core/src/tool/runtime.ts), while v2 sends
 * the session in every MCP call's `_meta` (app/electron/agent-tools-opencode.mjs reads it with the runtime files).
 * A hook never throws: v2 turns a failed Promise hook into a defect of the step.
 */

import { DEFAULT_DEVTOOLS_NAME, MAIN_ONLY_APP_TOOLS, WORKER_SUBAGENT_DESCRIPTION } from '../app-tools.js'

export const PLUGIN_ID = 'code-desktop'
export const PLUGIN_ENTRY = 'index.js'
/** The instruction sources (session/context.ts) a custom system prompt keeps. */
export const KEPT_INSTRUCTIONS = Object.freeze(['core/codemode', 'core/mcp-guidance', 'core/skill-guidance'])

/**
 * A skill's description in the compact catalog: the first sentence of its first line, at most `max` characters (cut
 * between words, then an ellipsis). The same description always gives the same text.
 * This function, compactSkillCatalog and dropDisabledTools are copied into the generated plugin as they are written
 * here (toString), so each uses only its arguments (the plugin hands compactSkillCatalog this function itself).
 */
export function shortSkillDescription(description, max = 160) {
  const line = String(description ?? '').split(/\r?\n/).map((part) => part.trim()).find(Boolean) ?? ''
  const text = line.replace(/\s+/g, ' ')
  // A sentence ends at . ! ? before a space (not after an abbreviation or a lone letter), or at a CJK full stop.
  const ends = /[.!?](?=\s)|[\u3002\uff01\uff1f]/g
  let sentence = text
  for (let match; (match = ends.exec(text));) {
    if (match[0] === '.' && /(?:^|[\s(])(?:e\.g|i\.e|etc|vs|cf|[A-Za-z])$/.test(text.slice(0, match.index))) continue
    sentence = text.slice(0, match.index + 1)
    break
  }
  if (sentence.length <= max) return sentence
  let cut = sentence.slice(0, max - 1)
  // Never half of a surrogate pair.
  if (/[\ud800-\udbff]$/.test(cut)) cut = cut.slice(0, -1)
  const space = cut.lastIndexOf(' ')
  if (space >= max / 2) cut = cut.slice(0, space)
  return cut.replace(/[\s,;:\u3001\uff0c\uff1b\uff1a(\uff08-]+$/, '') + '\u2026'
}

/**
 * codeDesktop.skillCatalog "compact": OpenCode 2.x's skill list in a system text (core/src/skill/instructions.ts:
 * <available_skills> with a five-line <skill> entry each: id, name, description) with one line per skill,
 *   <skill id="…" name="…">first sentence of the description</skill>      (name only when it isn't the id)
 * and one line before the list saying the descriptions are shortened. Every skill stays, in OpenCode's order, under
 * the id the skill tool loads it by. Everything around the list is kept byte for byte, and a text without the list, or
 * with one that isn't exactly that shape (another OpenCode's, or this function's own output), is returned as it is.
 */
export function compactSkillCatalog(text, shorten = shortSkillDescription) {
  if (typeof text !== 'string') return text
  const open = '<available_skills>\n'
  const close = '\n</available_skills>'
  const start = text.indexOf(open)
  const end = start < 0 ? -1 : text.indexOf(close, start)
  if (end < start + open.length) return text
  const body = text.slice(start + open.length, end)
  const entry = / {2}<skill>\n {4}<id>([^\n]*)<\/id>\n {4}<name>([^\n]*)<\/name>\n {4}<description>([\s\S]*?)<\/description>\n {2}<\/skill>(?:\n|$)/y
  const attribute = (value) => value.replace(/&/g, '&amp;').replace(/"/g, '&quot;')
  const lines = []
  let at = 0
  while (at < body.length) {
    entry.lastIndex = at
    const match = entry.exec(body)
    if (!match) return text
    lines.push('  <skill id="' + attribute(match[1]) + '"' + (match[2] === match[1] ? '' : ' name="' + attribute(match[2]) + '"') + '>' + shorten(match[3]) + '</skill>')
    at = entry.lastIndex
  }
  if (!lines.length) return text
  const note = 'Each skill is listed by its ID with a shortened description; load a skill to read the rest.\n'
  return text.slice(0, start) + note + open + lines.join('\n') + close + text.slice(end + close.length)
}

/**
 * The session's turned-off tools (tools.js selection `disabled`) still in a step's tool list leave it, by exact name:
 * v2 takes a tool out of the request by the action it is checked under (core/src/tool.ts whollyDisabled), which for
 * every browser_* tool is `browser` and for opencode_worktree_remove `edit`, not its name, so the selection's deny rule
 * never matches those. A dropped tool is not in the request and v2 refuses a call of it ("not available for this
 * request"). Servers (`disabledServers`) are the ruleset's: their `<server>_*` deny matches every tool of theirs.
 */
export function dropDisabledTools(tools, selection) {
  if (!tools || typeof tools !== 'object' || !selection || typeof selection !== 'object' || !Array.isArray(selection.disabled)) return
  if (selection.disabled.includes('*')) { for (const name of Object.keys(tools)) delete tools[name]; return }
  for (const name of selection.disabled) if (typeof name === 'string' && Object.prototype.hasOwnProperty.call(tools, name)) delete tools[name]
}

/**
 * codeDesktop.stablePrefix true: a session's instructions (the user's custom instructions, the app's developer prompt) by
 * paragraph: `own` the paragraphs that name an absolute path (/a/b, ~/a, C:\a: the session's folders), `fixed` the
 * others, each in their order. A URL, "and/or" and 1/2 are no paths. Copied into the generated plugin as written here.
 */
export function splitSessionText(text) {
  const fixed = []
  const own = []
  for (const paragraph of typeof text === 'string' ? text.split(/\n{2,}/) : []) {
    if (!paragraph.trim()) continue
    const path = /(?:^|[\s"'(\[<=])(?:~?\/[^\s"')\]>]|[A-Za-z]:[\\\/][^\s"')\]>])/.test(paragraph)
    ;(path ? own : fixed).push(paragraph)
  }
  return { fixed: fixed.join('\n\n'), own: own.join('\n\n') }
}

/**
 * codeDesktop.stablePrefix "tools" or true: a step's tools in the order the session first saw them. `known`: the names seen so far, in
 * that order (the session's <state>/runtime/tools/<id>.json). The tools already known keep their places, new ones
 * follow in OpenCode's order, and a known tool missing from this step (turned off) keeps its place for when it is back.
 * Answers { tools: the same definitions under keys in that order, order: known + the new names, changed: order grew }.
 * OpenCode builds the request's tool list from the keys of the hook's object (session/model-request.ts) and sorts its
 * own by name (tool.ts snapshot). A name JavaScript puts first whatever the insertion order (an integer) can't be
 * placed: the object is then answered as it came. Copied into the generated plugin as written here.
 */
export function stableToolOrder(tools, known) {
  const saved = Array.isArray(known) ? known.filter((name) => typeof name === 'string') : []
  if (!tools || typeof tools !== 'object' || Array.isArray(tools)) return { tools, order: saved, changed: false }
  const seen = new Set(saved)
  const order = [...saved]
  for (const name of Object.keys(tools)) if (!seen.has(name)) { seen.add(name); order.push(name) }
  const wanted = order.filter((name) => Object.prototype.hasOwnProperty.call(tools, name))
  const next = {}
  for (const name of wanted) next[name] = tools[name]
  if (Object.keys(next).join('\n') !== wanted.join('\n')) return { tools, order: saved, changed: false }
  return { tools: next, order, changed: order.length !== saved.length }
}

export function pluginSourceV2() {
  return `// Generated by OpenClaude Desktop (harness/packages/opencode-bridge/src/v2/plugin.js). Do not edit.
import fs from "node:fs"
import path from "node:path"

const KEPT = new Set(${JSON.stringify(KEPT_INSTRUCTIONS)})
const MAIN_ONLY_TOOLS = ${JSON.stringify(MAIN_ONLY_APP_TOOLS)}
const WORKER_DESCRIPTION = ${JSON.stringify(WORKER_SUBAGENT_DESCRIPTION)}
const DEFAULT_DEVTOOLS = ${JSON.stringify(DEFAULT_DEVTOOLS_NAME)}
const CLAUDE_AGENT = "claude-agent"
const READ_ONLY = "This mode cannot change files."
const REMOTE_PATH = "Network (UNC) and Windows device paths (\\\\\\\\server\\\\share, \\\\\\\\.\\\\...) are blocked outside the workspace."
const NO_USER = "Not allowed here: this needs the user\\u2019s approval. This agent runs without approvals and can\\u2019t ask the user, so continue without it."
const SHELL_SECRET_ENV = [
  "CODE_DESKTOP_AGENT_TOOLS_SOCKET",
  "CODE_DESKTOP_AGENT_TOOLS_TOKEN",
  "CODE_DESKTOP_AGENT_TOOLS_HTTP_URL",
  "CODE_DESKTOP_AGENT_TOOLS_SERVER",
  "CODE_DESKTOP_DEVTOOLS_MCP_SERVER",
  "CODE_DESKTOP_DEVTOOLS_MCP_WS",
]
const SHELL_SECRET_SET = new Set(SHELL_SECRET_ENV)
const FILE_TOOLS = new Set(["read", "glob", "grep", "list", "view_image", "edit", "write", "patch", "apply_patch", "multiedit", "notebook_edit"])
const PERMISSION_FILE_ACTIONS = new Set(["external_directory", ...FILE_TOOLS])
const RETRY_CODES = new Set(["EPERM", "EBUSY", "EACCES"])
const RETRY_DELAYS = [20, 50, 100, 200, 400]
const pauseSync = (ms) => { try { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms) } catch {} }
const stripBom = (text) => (typeof text === "string" && text.charCodeAt(0) === 0xfeff ? text.slice(1) : String(text || ""))
const safe = (id) => String(id).replace(/[^A-Za-z0-9_-]/g, "_")
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const isRecord = (value) => !!value && typeof value === "object" && !Array.isArray(value)
const strings = (list) => (Array.isArray(list) ? list.filter((item) => typeof item === "string" && item) : [])
function renameRetrySync(from, to) {
  for (let attempt = 0; ; attempt += 1) {
    try { fs.renameSync(from, to); return }
    catch (error) {
      if (process.platform !== "win32" || !RETRY_CODES.has(error && error.code) || attempt >= RETRY_DELAYS.length) throw error
      pauseSync(RETRY_DELAYS[attempt])
    }
  }
}
function writeAtomicFile(target, text) {
  fs.mkdirSync(path.dirname(target), { recursive: true })
  const temp = target + "." + process.pid + "." + Math.random().toString(36).slice(2) + ".tmp"
  try {
    fs.writeFileSync(temp, text)
    renameRetrySync(temp, target)
    return true
  } catch {
    try { fs.rmSync(temp, { force: true }) } catch {}
    return false
  }
}
function scrubShellSecrets(target) {
  if (!isRecord(target)) return
  if (process.platform === "win32") {
    for (const key of Object.keys(target)) if (SHELL_SECRET_SET.has(key.toUpperCase())) target[key] = ""
    for (const key of Object.keys(process.env)) if (SHELL_SECRET_SET.has(key.toUpperCase())) target[key] = ""
  }
  for (const key of SHELL_SECRET_ENV) target[key] = ""
}
function stripWinPrefix(value) {
  if (typeof value !== "string" || !value) return ""
  const unc = /^[\\\\/]{2}\\?[\\\\/]UNC[\\\\/](.*)$/i.exec(value)
  if (unc) return "\\\\\\\\" + unc[1]
  const drv = /^[\\\\/]{2}\\?[\\\\/]([A-Za-z]:(?:[\\\\/].*)?)$/.exec(value)
  if (drv) return drv[1]
  return value
}
function normPath(value) {
  if (typeof value !== "string" || !value) return ""
  if (process.platform === "win32") {
    const clean = stripWinPrefix(value).replace(/\\//g, "\\\\")
    const norm = path.win32.resolve(clean)
    const root = path.win32.parse(norm).root
    const trimmed = norm.length > root.length && norm.endsWith("\\\\") ? norm.slice(0, -1) : norm
    return trimmed.toLowerCase()
  }
  return path.resolve(value)
}
function isDevicePath(value) {
  if (process.platform !== "win32" || typeof value !== "string") return false
  if (/^[\\\\/]{2}\\.(?:[\\\\/]|$)/.test(value)) return true
  if (/^[\\\\/]{2}\\?(?:[\\\\/]|$)/.test(value)) {
    if (/^[\\\\/]{2}\\?[\\\\/]UNC(?:[\\\\/]|$)/i.test(value)) return false
    if (/^[\\\\/]{2}\\?[\\\\/][A-Za-z]:(?:[\\\\/]|$)/.test(value)) return false
    return true
  }
  return false
}
function isUncPath(value) {
  return process.platform === "win32" && typeof value === "string" && /^[\\\\/]{2}/.test(value)
}
function rawFileTargets(args, tool) {
  const out = []
  for (const key of ["filePath", "file_path", "path", "directory", "dir", "cwd", "root", "notebook_path"]) {
    if (args && typeof args[key] === "string" && args[key]) out.push(args[key])
  }
  if (tool === "glob" && args && typeof args.pattern === "string" && args.pattern) out.push(args.pattern)
  const patch = args && (args.patchText || args.patch_text || args.patch)
  if (typeof patch === "string") {
    for (const line of patch.split("\\n")) {
      const match = /^\\*\\*\\* (?:Add File|Update File|Delete File|Move to): (.+)$/.exec(line.trim())
      if (match) out.push(match[1].trim())
    }
  }
  return out
}
function interpolate(text, vars) {
  return text.replace(/\\{\\{([a-z][a-z0-9_]*)\\}\\}/g, (match, name) => (typeof vars[name] === "string" ? vars[name] : match))
}
function paramsFor(table, model) {
  if (!isRecord(table) || !model) return undefined
  for (const key of [(model.providerID || "") + "/" + (model.id || ""), model.id]) {
    if (typeof key === "string" && Object.prototype.hasOwnProperty.call(table, key) && isRecord(table[key])) return table[key]
  }
  return undefined
}
// OpenCode's wildcard match (\`*\` any run, \`?\` one character, a trailing " *" also matches nothing; Windows normalizes \\ and case).
function wildcard(value, pattern) {
  const text = String(value ?? "").replaceAll("\\\\", "/")
  let source = String(pattern ?? "").replaceAll("\\\\", "/").replace(/[.+^\${}()|[\\]\\\\]/g, "\\\\$&").replace(/\\*/g, ".*").replace(/\\?/g, ".")
  if (source.endsWith(" .*")) source = source.slice(0, -3) + "( .*)?"
  return new RegExp("^" + source + "$", process.platform === "win32" ? "si" : "s").test(text)
}
// OpenCode's evaluate: the last rule matching both, else ask.
const evaluate = (rules, action, resource) => (rules.findLast((rule) => isRecord(rule) && wildcard(action, rule.action) && wildcard(resource, rule.resource)) || { effect: "ask" }).effect
function inside(file, dirs) {
  if (typeof file !== "string" || !file) return false
  const target = normPath(file)
  if (!target) return false
  const sep = process.platform === "win32" ? "\\\\" : path.sep
  return dirs.some((dir) => {
    if (typeof dir !== "string" || !dir) return false
    const base = normPath(dir)
    if (!base) return false
    return target === base || target.startsWith(base.endsWith(sep) ? base : base + sep)
  })
}
function remotePathRefused(value, cwd, roots) {
  if (process.platform !== "win32" || typeof value !== "string" || !value) return false
  const clean = value.replace(/[\\\\/]\\*+$/, "")
  if (isDevicePath(clean)) return true
  if (/^[\\\\/]{2}\\?(?:[\\\\/]|$)/.test(clean)) return true
  const cleanBase = typeof cwd === "string" && cwd && !isDevicePath(cwd) ? stripWinPrefix(cwd) : ""
  const resolved = cleanBase ? path.win32.resolve(cleanBase, clean) : clean
  if (isDevicePath(resolved)) return true
  if (!isUncPath(clean) && !isUncPath(resolved)) return false
  const trusted = [cwd, ...(Array.isArray(roots) ? roots : [])].filter((root) => typeof root === "string" && root && isUncPath(stripWinPrefix(root)) && !isDevicePath(root))
  return !trusted.some((root) => inside(resolved, [root]))
}
// The texts a custom prompt keeps from OpenCode's instruction part(s) (metadata.experimental.instructions).
function keptInstructions(system) {
  const texts = []
  for (const part of system.slice(1)) {
    const sources = part && part.metadata && part.metadata.experimental && part.metadata.experimental.instructions
    for (const source of Array.isArray(sources) ? sources : []) if (source && KEPT.has(source.key) && typeof source.text === "string" && source.text) texts.push(source.text)
  }
  return texts.join("\\n\\n")
}
// The prompt budget switches (plugin.js shortSkillDescription, compactSkillCatalog, dropDisabledTools: the same source).
const shortSkillDescription = ${shortSkillDescription.toString()}
const compactSkillCatalogWith = ${compactSkillCatalog.toString()}
const compactSkillCatalog = (text) => compactSkillCatalogWith(text, shortSkillDescription)
const dropDisabledTools = ${dropDisabledTools.toString()}
const splitSessionText = ${splitSessionText.toString()}
const stableToolOrder = ${stableToolOrder.toString()}
// OpenCode's instruction sources that are one session's (core/src/instructions/builtins.ts): the date and the
// environment block with the folder. session/context.ts orders the sources from most to least shared, so whatever
// follows the first of them (the session's own entries) is the session's too.
const SESSION_SOURCES = new Set(["core/date", "core/environment"])
// codeDesktop.stablePrefix true: the session's own text out of event.system and into the first user message. Returns the
// text it put there, or null (nothing to move, or no user message: then it is the system prompt's last part).
function stabilize(event, instructions) {
  const joined = (list) => list.map((source) => (source && typeof source.text === "string" ? source.text : "")).join("\\n\\n")
  const own = []
  const parts = []
  for (const part of Array.isArray(event.system) ? event.system : []) {
    const sources = part && part.metadata && part.metadata.experimental && part.metadata.experimental.instructions
    const at = Array.isArray(sources) ? sources.findIndex((source) => source && SESSION_SOURCES.has(source.key)) : -1
    // Only a part whose text is still its sources' (nobody rewrote it) is taken apart.
    if (at < 0 || part.text !== joined(sources)) { parts.push(part); continue }
    own.push(joined(sources.slice(at)))
    if (at > 0) parts.push({ ...part, text: joined(sources.slice(0, at)), metadata: { ...part.metadata, experimental: { ...part.metadata.experimental, instructions: sources.slice(0, at) } } })
  }
  const split = splitSessionText(instructions)
  if (split.fixed) parts.push({ type: "text", text: split.fixed })
  if (split.own) own.push(split.own)
  event.system = parts
  if (!own.length) return null
  const text = own.join("\\n\\n")
  const list = Array.isArray(event.messages) ? event.messages : []
  const index = list.findIndex((message) => message && message.role === "user" && Array.isArray(message.content))
  if (index < 0) { event.system = [...parts, { type: "text", text }]; return null }
  // A new message object and a new list: OpenCode's own are not written to. The line break keeps the user's text
  // apart where a provider's format joins a message's texts.
  const tail = "<system-reminder>\\n" + text + "\\n</system-reminder>\\n"
  event.messages = list.map((message, position) => (position === index ? { ...message, content: [{ type: "text", text: tail }, ...message.content] } : message))
  return tail
}
// A system part with its skill list shortened: its text, and the sources a custom prompt keeps (keptInstructions). The
// part itself when there is nothing to shorten.
function compactPart(part) {
  if (!part || typeof part.text !== "string" || part.text.indexOf("<available_skills>") < 0) return part
  const text = compactSkillCatalog(part.text)
  if (text === part.text) return part
  const sources = part.metadata && part.metadata.experimental && part.metadata.experimental.instructions
  if (!Array.isArray(sources)) return { ...part, text }
  const instructions = sources.map((source) => (source && typeof source.text === "string" ? { ...source, text: compactSkillCatalog(source.text) } : source))
  return { ...part, text, metadata: { ...part.metadata, experimental: { ...part.metadata.experimental, instructions } } }
}

export default {
  id: ${JSON.stringify(PLUGIN_ID)},
  setup: async (ctx) => {
    const options = isRecord(ctx && ctx.options) ? ctx.options : {}
    const STATE = typeof options.state === "string" && options.state ? options.state : process.env.CODE_DESKTOP_OPENCODE_STATE || ""
    if (!STATE) return
    const file = (kind, id, ext) => path.join(STATE, "runtime", kind, safe(id) + (ext || ".json"))
    const readJson = (target) => { try { return JSON.parse(stripBom(fs.readFileSync(target, "utf8"))) } catch { return null } }
    const read = (id) => (id ? readJson(file("sessions", id)) : null)
    const ready = (value) => isRecord(value) && value.rulesApplied !== false
    async function waitFor(id, ms) {
      const end = Date.now() + ms
      for (;;) {
        const value = read(id)
        if (ready(value) || Date.now() > end) return value
        await sleep(40)
      }
    }
    function write(kind, id, value) {
      return writeAtomicFile(file(kind, id), JSON.stringify(value))
    }
    // A sub-agent's root: inherited metadata, else up the parentID chain (the root is the session without a parent).
    const roots = new Map()
    async function rootOf(id) {
      if (roots.has(id)) return roots.get(id)
      let current = id
      for (let depth = 0; depth < 8; depth++) {
        let info = null
        try { info = await ctx.session.get({ sessionID: current }) } catch { break }
        if (isRecord(info) && isRecord(info.data) && info.data.id) info = info.data
        const meta = isRecord(info) && isRecord(info.metadata) && isRecord(info.metadata.codeDesktop) ? info.metadata.codeDesktop : null
        if (meta && typeof meta.root === "string" && meta.root) { roots.set(id, meta.root); return meta.root }
        const parent = isRecord(info) && typeof info.parentID === "string" && info.parentID ? info.parentID : null
        if (!parent) break
        current = parent
      }
      const root = current === id ? null : current
      roots.set(id, root)
      return root
    }
    // The session's own ruleset (the bridge's, PATCHed), or null when it has none.
    async function sessionRules(id) {
      let info = null
      try { info = await ctx.session.get({ sessionID: id }) } catch { return null }
      if (isRecord(info) && isRecord(info.data) && info.data.id) info = info.data
      return isRecord(info) && Array.isArray(info.permissions) && info.permissions.length ? info.permissions : null
    }
    async function inheritedConfig(id) {
      const root = await rootOf(id)
      const inherited = root ? read(root) : null
      return inherited ? { ...inherited, instructions: null, inherited: true } : null
    }
    // The session's runtime file, or its root's at once (minus the root's own project instructions); \`wait\` ms only
    // for a file not ready yet (rulesApplied:false), or when neither the session nor a root has one.
    async function config(id, wait) {
      const own = read(id)
      if (own && (ready(own) || !wait)) return own
      if (!own) {
        const inherited = await inheritedConfig(id)
        if (inherited || !wait) return inherited
      }
      return (await waitFor(id, wait)) || (await inheritedConfig(id))
    }
    // A sub-agent without its own sandbox file points at its root's (the wrapper follows it per command).
    function pointSandbox(id, root) {
      writeAtomicFile(file("sandbox", id, ".root"), String(root))
    }

    await ctx.session.hook("prompt", async (event) => {
      try {
        const id = event && event.sessionID
        if (!id) return
        const root = read(id) ? null : await rootOf(id)
        if (root && !fs.existsSync(file("sandbox", id, ".sb"))) pointSandbox(id, root)
        // A sub-agent waits briefly for its own file (the bridge writes it after PATCHing the child's rules, so the
        // file means the rules are in); without one in time it runs on its root's (config). Anything else waits for its own.
        if (root && ready(read(root))) { await waitFor(id, 1500); return }
        await waitFor(id, 10000)
      } catch {}
    })

    const app = isRecord(options.appTools) && typeof options.appTools.name === "string" && Array.isArray(options.appTools.command) ? options.appTools : null
    const devtoolsName = app ? (typeof app.devtools === "string" && app.devtools ? app.devtools : DEFAULT_DEVTOOLS) : null
    const mcpPrefix = (server) => String(server).replace(/[^a-zA-Z0-9_-]/g, "_") + "_"
    const MCP_FILE = path.join(STATE, "mcp.json")
    const RATE_LIMITS_FILE = path.join(STATE, "runtime", "rate-limits.json")
    const mcpServers = new Set()
    if (app && app.name) mcpServers.add(app.name)
    if (devtoolsName) mcpServers.add(devtoolsName)

    const toolSchemaChars = new WeakMap()
    function schemaCharsOf(input) {
      if (!input) return 2
      if (typeof input === "object") {
        const cached = toolSchemaChars.get(input)
        if (cached !== undefined) return cached
        let len = 0
        try {
          len = JSON.stringify(input).length
          toolSchemaChars.set(input, len)
        } catch {}
        return len
      }
      try { return JSON.stringify(input).length } catch { return 0 }
    }

    let mcpCacheKey = ""
    let mcpCacheValue = null
    function readMcpConfig() {
      let stat
      try { stat = fs.statSync(MCP_FILE) } catch {
        mcpCacheKey = ""
        mcpCacheValue = null
        return null
      }
      const cacheKey = stat.ino + ":" + stat.mtimeMs + ":" + stat.ctimeMs + ":" + stat.size
      if (cacheKey === mcpCacheKey) return mcpCacheValue
      const parsed = readJson(MCP_FILE)
      if (parsed !== null) {
        mcpCacheKey = cacheKey
        mcpCacheValue = parsed
      } else {
        mcpCacheKey = ""
        mcpCacheValue = null
      }
      return parsed
    }

    const MAX_PROMPT_CACHE = 256
    const lastWrittenPrompts = new Map()
    function rememberWrittenPrompt(id, serialized) {
      if (lastWrittenPrompts.has(id)) lastWrittenPrompts.delete(id)
      else if (lastWrittenPrompts.size >= MAX_PROMPT_CACHE) {
        const oldest = lastWrittenPrompts.keys().next().value
        if (oldest !== undefined) lastWrittenPrompts.delete(oldest)
      }
      lastWrittenPrompts.set(id, serialized)
    }

    const QUOTA_REFRESH_MS = 5 * 60 * 1000
    const lastWrittenQuotas = new Map()
    const toResetMs = (epoch) => (typeof epoch === "number" && Number.isFinite(epoch) ? (epoch > 1e12 ? epoch : epoch * 1000) : null)
    function sameQuotaWindow(a, b) {
      if (a === b) return true
      if (!a || !b) return false
      if (a.usedPercent !== b.usedPercent || a.windowDurationMins !== b.windowDurationMins) return false
      const aMs = toResetMs(a.resetsAt)
      const bMs = toResetMs(b.resetsAt)
      if (aMs === null || bMs === null) return aMs === bMs
      return Math.abs(aMs - bMs) <= 5000
    }
    function sameProviderQuota(prev, next) {
      if (!prev || !next) return false
      if (typeof prev.updatedAt !== "number" || typeof next.updatedAt !== "number") return false
      if (next.updatedAt < prev.updatedAt || next.updatedAt - prev.updatedAt >= QUOTA_REFRESH_MS) return false
      return prev.planType === next.planType
        && sameQuotaWindow(prev.primary, next.primary)
        && sameQuotaWindow(prev.secondary, next.secondary)
    }

    // Sessions whose newest shell call came without a description, with the assistant message it is in (seen in the
    // context hook, from the call's original input: by tool.execute.before OpenCode's own input repair has already
    // removed the undeclared key), and the message each session was last reminded about (once per message).
    const missingShellDescription = new Map()
    const shellDescriptionReminded = new Map()
    const needsProgressNudge = new Set()
    const lastMsgCount = new Map()
    const nudgedAtCount = new Map()
    const hasVisibleTextPart = (content) => {
      if (typeof content === "string") return content.trim().length > 0
      if (!Array.isArray(content)) return false
      return content.some((part) => part && part.type === "text" && typeof part.text === "string" && part.text.trim().length > 0)
    }
    const hasToolPart = (content) => Array.isArray(content) && content.some((part) => part && (part.type === "tool" || part.type === "tool-call"))
    const countTrailingSilentSteps = (messages) => {
      let streak = 0
      for (let i = messages.length - 1; i >= 0; i--) {
        const msg = messages[i]
        if (!msg) continue
        const role = msg.role || msg.type
        if (role === "tool") continue
        if (role !== "assistant") break
        const content = msg.content
        if (hasVisibleTextPart(content)) break
        if (hasToolPart(content)) streak++
      }
      return streak
    }

    // The session's shaping of a model request: the same for a step (context), a side question (generate) and a
    // compaction, so all three send the same system prompt and tool definitions (one prefix cache). Only a step
    // (kind "primary") keeps the reminder state, takes the per-model parameters and records the prompt preview.
    async function shape(event, kind) {
      try {
        const primary = kind === "primary"
        const id = event.sessionID
        const model = event.model || {}
        const claude = model.providerID === CLAUDE_AGENT
        let system = Array.isArray(event.system) ? event.system : []
        const before = system.map((part) => (part && typeof part.text === "string" ? part.text : ""))
        const runtime = await config(id, 2000)
        if (!isRecord(event.options)) event.options = {}
        // The session's prompt budget switches; a session without them is left exactly as OpenCode built it.
        if (runtime && isRecord(runtime.tools)) dropDisabledTools(event.tools, runtime.tools)
        const agent = typeof event.agent === "string" ? event.agent : null
        const isSubagent = Boolean(runtime && (runtime.inherited === true || (typeof runtime.root === "string" && runtime.root && runtime.root !== id)))
        const hasAppSession = isRecord(runtime) && isRecord(runtime.appTools) && typeof runtime.appTools.session === "string" && Boolean(runtime.appTools.session)
        if (app && isRecord(event.tools)) {
          if (!hasAppSession || agent === "explore" || agent === "worker") {
            const prefixes = [mcpPrefix(app.name), mcpPrefix(devtoolsName)]
            for (const name of Object.keys(event.tools)) if (prefixes.some((prefix) => name.startsWith(prefix))) delete event.tools[name]
          } else if (agent === "general" || isSubagent) {
            const prefix = mcpPrefix(app.name)
            for (const tool of MAIN_ONLY_TOOLS) delete event.tools[prefix + tool]
          } else {
            // Root OpenClaude Desktop session: hide redundant native todowrite when code_desktop_update_plan is offered
            // so the model sees one canonical task-list tool (old todowrite sessions still replay via projection.js).
            const prefix = mcpPrefix(app.name)
            if (Object.prototype.hasOwnProperty.call(event.tools, prefix + "update_plan")) delete event.tools.todowrite
          }
        }
        if (primary && id && !claude && app && hasAppSession && !isSubagent && agent !== "explore" && agent !== "worker" && !(runtime && typeof runtime.systemPrompt === "string" && runtime.systemPrompt) && Array.isArray(event.messages)) {
          const msgLen = event.messages.length
          lastMsgCount.set(id, msgLen)
          const streak = countTrailingSilentSteps(event.messages)
          // Fewer messages than at the last reminder: the history was compacted, so that count means nothing now.
          if (msgLen < (nudgedAtCount.get(id) || 0)) nudgedAtCount.delete(id)
          const lastNudge = nudgedAtCount.get(id) || 0
          if (streak >= 5 && msgLen - lastNudge >= 6) needsProgressNudge.add(id)
          else if (streak === 0) needsProgressNudge.delete(id)
        }
        // Friendly command summary on shell tool calls: added to schema & top-level tool description here (persisted in Tool.Called) and stripped in tool execute.before.
        if (!claude && isRecord(event.tools) && isRecord(event.tools.shell) && isRecord(event.tools.shell.input) && isRecord(event.tools.shell.input.properties) && !("description" in event.tools.shell.input.properties)) {
          const inputSchema = event.tools.shell.input
          const nextProperties = {
            description: {
              type: "string",
              description: "REQUIRED: brief 3-8 word imperative phrase describing what this command does (e.g. 'Check git status', 'Build and package app', 'Search capture handlers').",
            },
            ...inputSchema.properties,
          }
          const nextRequired = Array.isArray(inputSchema.required)
            ? (inputSchema.required.includes("description") ? inputSchema.required : ["description", ...inputSchema.required])
            : ["description", "command"]
          event.tools.shell.input = { ...inputSchema, properties: nextProperties, required: nextRequired }
          if (typeof event.tools.shell.description === "string" && !/imperative ['"]description['"]/.test(event.tools.shell.description)) {
            event.tools.shell.description = "Always pass a concise 3-8 word imperative 'description' summarizing what the command does (e.g. 'Check git status', 'Build app', 'Run unit tests'). " + event.tools.shell.description
          }
        }
        // Whether the session's newest shell call (within the last messages) came without the description: read from
        // the call's input as the model sent it. The next tool result carries the reminder, once per such message.
        if (primary && id && !claude && isRecord(event.tools) && isRecord(event.tools.shell) && Array.isArray(event.messages)) {
          let missed = null
          for (let i = event.messages.length - 1; i >= 0 && i >= event.messages.length - 64; i--) {
            const message = event.messages[i]
            if (!message || message.role !== "assistant" || !Array.isArray(message.content)) continue
            const calls = message.content.filter((part) => part && part.type === "tool-call" && part.name === "shell" && isRecord(part.input))
            if (!calls.length) continue
            if (calls.some((part) => !(typeof part.input.description === "string" && part.input.description.trim().length > 0))) missed = typeof message.id === "string" && message.id ? message.id : "#" + i
            break
          }
          if (missed && shellDescriptionReminded.get(id) !== missed) missingShellDescription.set(id, missed)
          else missingShellDescription.delete(id)
        }
        // stablePrefix, not under claude-agent (which runs Claude Code's own prompt). "tools" and true: the tools in the
        // order this session first saw them. true alone (stable, below): the session's own text behind what every
        // session sends. Any other value is no hint.
        const stable = !claude && !!runtime && runtime.stablePrefix === true
        const stableTools = stable || (!claude && !!runtime && runtime.stablePrefix === "tools")
        if (stableTools && id && isRecord(event.tools)) {
          const saved = readJson(file("tools", id))
          const ordered = stableToolOrder(event.tools, saved && saved.order)
          event.tools = ordered.tools
          if (ordered.changed) write("tools", id, { order: ordered.order })
        }
        if (runtime && runtime.skillCatalog === "compact") {
          system = system.map(compactPart)
          event.system = system
          if (claude && typeof event.options.claudeCodeInstructions === "string") event.options.claudeCodeInstructions = compactSkillCatalog(event.options.claudeCodeInstructions)
        }
        const vars = { model: model.id || "", provider: model.providerID || "", cwd: (runtime && runtime.cwd) || (ctx.location && ctx.location.directory) || "" }
        const custom = runtime && typeof runtime.systemPrompt === "string" && runtime.systemPrompt ? interpolate(runtime.systemPrompt, vars) : null
        const instructions = runtime && typeof runtime.instructions === "string" && runtime.instructions ? runtime.instructions : null
        let tail
        if (claude) {
          if (custom) event.options.claudeCodeAgent = custom
          const base = custom ? keptInstructions(system) : event.options.claudeCodeInstructions
          if (custom || instructions) event.options.claudeCodeInstructions = [base, instructions].filter((text) => typeof text === "string" && text).join("\\n\\n")
        } else {
          if (custom) {
            const kept = keptInstructions(system)
            event.system = [{ type: "text", text: custom }, ...(kept ? [{ type: "text", text: kept }] : [])]
          }
          if (stable) tail = stabilize(event, instructions) || undefined
          else if (instructions) event.system = [...(Array.isArray(event.system) ? event.system : []), { type: "text", text: instructions }]
        }
        const params = paramsFor(runtime && runtime.modelParams, model)
        if (primary && params && typeof params.temperature === "number" && !claude) event.options.temperature = params.temperature
        if (primary && params && typeof params.maxTokens === "number") event.options.maxTokens = params.maxTokens
        if (id && primary) {
          const categories = {}
          const addCat = (cat, tokens) => { if (tokens > 0) categories[cat] = { tokens: (categories[cat] ? categories[cat].tokens : 0) + tokens } }
          const tokensOf = (chars) => (chars > 0 ? Math.ceil(chars / 4) : 0)
          for (const part of Array.isArray(event.system) ? event.system : []) {
            if (!part) continue
            const sources = part.metadata && part.metadata.experimental && Array.isArray(part.metadata.experimental.instructions) ? part.metadata.experimental.instructions : null
            if (sources && sources.length) {
              for (const source of sources) {
                if (!source || typeof source.text !== "string" || !source.text) continue
                const t = tokensOf(source.text.length)
                if (source.key === "core/instructions") addCat("memoryFiles", t)
                else if (source.key === "core/skill-guidance") addCat("skills", t)
                else if (source.key === "core/mcp-guidance") addCat("mcpServerInstructions", t)
                else addCat("systemPrompt", t)
              }
            } else if (typeof part.text === "string" && part.text) {
              addCat("systemPrompt", tokensOf(part.text.length))
            }
          }
          const mcpTools = []
          const knownServers = new Set(mcpServers)
          const mcpConfig = readMcpConfig()
          if (isRecord(mcpConfig) && isRecord(mcpConfig.servers)) {
            for (const serverName of Object.keys(mcpConfig.servers)) if (serverName) knownServers.add(serverName)
          }
          const serverPrefixes = [...knownServers].map((server) => ({ server, prefix: mcpPrefix(server) })).sort((a, b) => b.prefix.length - a.prefix.length)
          for (const [name, tool] of Object.entries(isRecord(event.tools) ? event.tools : {})) {
            if (!isRecord(tool)) continue
            const schemaChars = schemaCharsOf(tool.input)
            const chars = name.length + (typeof tool.description === "string" ? tool.description.length : 0) + schemaChars
            const t = tokensOf(chars)
            if (!t) continue
            const matched = serverPrefixes.find((entry) => name.startsWith(entry.prefix))
            if (matched) {
              addCat("mcpTools", t)
              mcpTools.push({ name: name.slice(matched.prefix.length) || name, serverName: matched.server, tokens: t, isLoaded: true })
            } else {
              addCat("systemTools", t)
            }
          }
          // The hook's model is {id, providerID, variant}, without limits: the bridge works the threshold out with
          // OpenCode's formula and writes it in the session's own runtime file (not a sub-agent's borrowed one).
          const autoCompactThreshold = runtime && runtime.inherited !== true && Number.isFinite(runtime.autoCompactThreshold) && runtime.autoCompactThreshold > 0 ? runtime.autoCompactThreshold : 0
          const contextBreakdown = Object.keys(categories).length > 0 ? {
            categories,
            memoryFiles: [],
            mcpTools,
            agents: [],
            measure: "opencode-v2-context",
            ...(autoCompactThreshold > 0 ? { autoCompactThreshold, autocompactSource: "core" } : {}),
          } : undefined
          const promptSnapshot = {
            model: (model.providerID || "") + "/" + (model.id || ""), default: before,
            final: (Array.isArray(event.system) ? event.system : []).map((part) => (part && typeof part.text === "string" ? part.text : "")), custom: Boolean(custom),
            tools: Object.keys(isRecord(event.tools) ? event.tools : {}),
            // stablePrefix: what went to the first user message instead (gone again once the hint is).
            tail,
            ...(contextBreakdown ? { contextBreakdown } : {}),
            ...(claude ? { claudeCode: { agent: event.options.claudeCodeAgent ?? null, instructions: event.options.claudeCodeInstructions ?? null } } : {}),
          }
          const serializedPrompt = JSON.stringify(promptSnapshot)
          const promptTarget = file("prompts", id)
          if (lastWrittenPrompts.get(id) === serializedPrompt && fs.existsSync(promptTarget)) {
            rememberWrittenPrompt(id, serializedPrompt)
          } else {
            const previous = readJson(promptTarget) || {}
            if (write("prompts", id, { ...previous, at: Date.now(), ...promptSnapshot })) {
              rememberWrittenPrompt(id, serializedPrompt)
            }
          }
        }
      } catch {}
    }

    await ctx.session.hook("context", (event) => shape(event, "primary"))
    await ctx.session.hook("generate", (event) => shape(event, "generate"))

    await ctx.session.hook("compaction", async (event) => {
      await shape(event, "compaction")
      try {
        const id = event && event.sessionID
        if (!id) return
        const runtime = await config(id, 2000)
        const compactInstructions = runtime && typeof runtime.compactInstructions === "string" ? runtime.compactInstructions.trim() : ""
        if (!compactInstructions) return
        if (!Array.isArray(event.system)) event.system = []
        event.system.push({ type: "text", text: "Additional compaction instructions from the user:\\n" + compactInstructions })
      } catch {}
    })

    // Whether the assistant message a tool call belongs to already has visible text (the session's stored messages;
    // asked only when a progress reminder is waiting). False when it can't be told.
    async function stepHasVisibleText(sid, messageID) {
      try {
        if (typeof messageID !== "string" || !messageID || typeof ctx.session.context !== "function") return false
        let list = await ctx.session.context({ sessionID: sid })
        if (isRecord(list) && Array.isArray(list.data)) list = list.data
        const message = Array.isArray(list) ? list.findLast((item) => item && item.id === messageID) : null
        return Boolean(message && hasVisibleTextPart(message.content))
      } catch { return false }
    }

    if (ctx.tool && typeof ctx.tool.hook === "function") {
      await ctx.tool.hook("execute.before", async (event) => {
        if (process.platform === "win32" && event && isRecord(event.input) && FILE_TOOLS.has(event.tool)) {
          const runtime = read(event.sessionID)
          const cwd = (runtime && ((isRecord(runtime.policy) && runtime.policy.cwd) || runtime.cwd)) || (ctx.location && ctx.location.directory) || ""
          const roots = (runtime && isRecord(runtime.policy) && runtime.policy.roots) || []
          if (rawFileTargets(event.input, event.tool).some((target) => remotePathRefused(target, cwd, roots))) {
            event.cancel = true
            event.cancelReason = REMOTE_PATH
            throw new Error(REMOTE_PATH)
          }
        }
        try {
          if (event && event.tool === "shell" && isRecord(event.input)) {
            // Normally gone already (OpenCode's input repair runs first); whether it was passed is the context hook's to tell.
            if ("description" in event.input) {
              const { description: _description, ...rest } = event.input
              event.input = rest
            }
          }
        } catch {}
      })
      await ctx.tool.hook("execute.after", async (event) => {
        try {
          const sid = event && typeof event.sessionID === "string" ? event.sessionID : null
          const completed = Boolean(event && event.status === "completed" && isRecord(event.result))
          const missedDesc = Boolean(sid && completed && missingShellDescription.has(sid))
          if (missedDesc) { shellDescriptionReminded.set(sid, missingShellDescription.get(sid)); missingShellDescription.delete(sid) }
          let nudgeProgress = Boolean(sid && needsProgressNudge.delete(sid))
          if (!completed) return
          // The model wrote visible text in this very step (beside the tool call): nothing to remind it of.
          if (nudgeProgress && (await stepHasVisibleText(sid, event.messageID))) nudgeProgress = false
          if (!missedDesc && !nudgeProgress) return
          const notes = []
          if (missedDesc) notes.push("Next time you call 'shell', always include the required 'description' parameter (a brief 3-8 word imperative summary like 'Build app' or 'Verify TUI layout').")
          if (nudgeProgress) {
            nudgedAtCount.set(sid, lastMsgCount.get(sid) || 0)
            notes.push("You have run several tool steps with no visible status text; before your next milestone tool call, write one brief sentence (10-20 words) in the user's language summarizing progress.")
          }
          const reminder = { type: "text", text: "<system-reminder>" + notes.join(" ") + "</system-reminder>" }
          const existing = Array.isArray(event.result.content) ? event.result.content : []
          event.result = { ...event.result, content: [...existing, reminder] }
        } catch {}
      })
    }

    await ctx.session.hook("http.response", async (event) => {
      try {
        const headers = event && event.response && event.response.headers
        if (!headers) return
        const getHeader = (name) => {
          if (typeof headers.get === "function") return headers.get(name)
          const lower = name.toLowerCase()
          for (const [k, v] of Object.entries(headers)) if (k.toLowerCase() === lower) return typeof v === "string" ? v : null
          return null
        }
        const num = (value) => {
          if (typeof value !== "string" || !value.trim()) return null
          const parsed = Number(value)
          return Number.isFinite(parsed) ? parsed : null
        }
        const resetEpoch = (raw, afterSec, nowMs) => {
          if (typeof raw === "string" && raw.trim()) {
            const numeric = Number(raw)
            if (Number.isFinite(numeric) && numeric > 0) return Math.floor(numeric > 1e12 ? numeric / 1000 : numeric)
            const parsed = Date.parse(raw)
            if (!Number.isNaN(parsed)) return Math.floor(parsed / 1000)
          }
          const delta = num(afterSec)
          if (delta !== null && delta >= 0) return Math.floor(nowMs / 1000) + Math.round(delta)
          return null
        }
        const codexPrimary = num(getHeader("x-codex-primary-used-percent"))
        const codexSecondary = num(getHeader("x-codex-secondary-used-percent"))
        const anth5h = num(getHeader("anthropic-ratelimit-unified-5h-utilization"))
        const anth7d = num(getHeader("anthropic-ratelimit-unified-7d-utilization"))
        if (codexPrimary === null && codexSecondary === null && anth5h === null && anth7d === null) return
        const now = Date.now()
        const providerID = event.model && typeof event.model.providerID === "string" && event.model.providerID ? event.model.providerID : (codexPrimary !== null || codexSecondary !== null ? "openai" : "anthropic")
        let primary = null
        let secondary = null
        let planType = null
        const captured = {}
        if (codexPrimary !== null || codexSecondary !== null) {
          for (const key of [
            "x-codex-primary-used-percent", "x-codex-secondary-used-percent",
            "x-codex-primary-window-minutes", "x-codex-secondary-window-minutes",
            "x-codex-primary-reset-at", "x-codex-secondary-reset-at",
            "x-codex-primary-reset-after-seconds", "x-codex-secondary-reset-after-seconds",
            "x-codex-plan-type",
          ]) {
            const val = getHeader(key)
            if (val !== null) captured[key] = val
          }
          planType = getHeader("x-codex-plan-type") || null
          if (codexPrimary !== null) {
            primary = {
              usedPercent: Math.max(0, Math.min(100, Math.round(codexPrimary * 10) / 10)),
              windowDurationMins: num(getHeader("x-codex-primary-window-minutes")),
              resetsAt: resetEpoch(getHeader("x-codex-primary-reset-at"), getHeader("x-codex-primary-reset-after-seconds"), now),
            }
          }
          if (codexSecondary !== null) {
            secondary = {
              usedPercent: Math.max(0, Math.min(100, Math.round(codexSecondary * 10) / 10)),
              windowDurationMins: num(getHeader("x-codex-secondary-window-minutes")),
              resetsAt: resetEpoch(getHeader("x-codex-secondary-reset-at"), getHeader("x-codex-secondary-reset-after-seconds"), now),
            }
          }
        } else {
          for (const key of [
            "anthropic-ratelimit-unified-5h-utilization", "anthropic-ratelimit-unified-5h-reset",
            "anthropic-ratelimit-unified-7d-utilization", "anthropic-ratelimit-unified-7d-reset",
            "anthropic-ratelimit-unified-status",
          ]) {
            const val = getHeader(key)
            if (val !== null) captured[key] = val
          }
          const toPercent = (value) => Math.max(0, Math.min(100, Math.round((value <= 1 ? value * 100 : value) * 10) / 10))
          if (anth5h !== null) {
            primary = {
              usedPercent: toPercent(anth5h),
              windowDurationMins: 300,
              resetsAt: resetEpoch(getHeader("anthropic-ratelimit-unified-5h-reset"), null, now),
            }
          }
          if (anth7d !== null) {
            secondary = {
              usedPercent: toPercent(anth7d),
              windowDurationMins: 10080,
              resetsAt: resetEpoch(getHeader("anthropic-ratelimit-unified-7d-reset"), null, now),
            }
          }
        }
        const quotaCandidate = { updatedAt: now, planType, primary, secondary }
        if (sameProviderQuota(lastWrittenQuotas.get(providerID), quotaCandidate) && fs.existsSync(RATE_LIMITS_FILE)) return
        const existing = readJson(RATE_LIMITS_FILE)
        const providers = isRecord(existing) && isRecord(existing.providers) ? { ...existing.providers } : {}
        const snapshot = { providerID, updatedAt: now, planType, primary, secondary, headers: captured }
        providers[providerID] = snapshot
        const payload = { updatedAt: now, providerID, planType, primary, secondary, providers }
        writeAtomicFile(RATE_LIMITS_FILE, JSON.stringify(payload))
        if (lastWrittenQuotas.size >= 64 && !lastWrittenQuotas.has(providerID)) {
          const oldestProvider = lastWrittenQuotas.keys().next().value
          if (oldestProvider !== undefined) lastWrittenQuotas.delete(oldestProvider)
        }
        lastWrittenQuotas.set(providerID, quotaCandidate)
      } catch {}
    })

    await ctx.permission.hook("evaluate", async (event) => {
      try {
        if (!event || event.effect === "deny") return
        const policy = ((await config(event.sessionID)) || {}).policy
        const cwd = (isRecord(policy) && typeof policy.cwd === "string" && policy.cwd) || (ctx.location && ctx.location.directory) || "/"
        const resources = strings(event.resources)
        // Windows: block UNC shares and Win32 device paths outside trusted UNC workspace roots in EVERY mode.
        if (process.platform === "win32" && PERMISSION_FILE_ACTIONS.has(event.action)
          && resources.some((resource) => remotePathRefused(resource, cwd, isRecord(policy) ? policy.roots : []))) {
          event.effect = "deny"
          event.message = REMOTE_PATH
          return
        }
        if (!isRecord(policy) || policy.mode === "bypass") return
        const pApi = process.platform === "win32" ? path.win32 : path
        const absolute = (resource) => pApi.resolve(cwd, String(resource).replace(/[\\\\/]\\*+$/, ""))
        const planDirs = strings(policy.planDirs).filter((dir) => pApi.isAbsolute(dir))
        const readOnly = policy.readOnly === true
        if (event.action === "edit" && readOnly) {
          if (resources.length && resources.map(absolute).every((target) => inside(target, planDirs))) return
          event.effect = "deny"
          event.message = READ_ONLY
          return
        }
        // The session's ruleset comes after the agent's and starts with the bridge's \`* * ask\`: it alone gives what the configured rules give.
        if (event.effect === "allow") {
          const rules = await sessionRules(event.sessionID)
          if (rules && (resources.length ? resources : ["*"]).some((resource) => evaluate(rules, event.action, resource) !== "allow")) event.effect = "ask"
        }
        if (event.effect !== "ask") return
        if (event.action === "external_directory" && resources.length) {
          const targets = resources.map(absolute)
          if (targets.every((target) => inside(target, planDirs))) { event.effect = "allow"; return }
          const own = [cwd, ...strings(policy.roots), ...strings(policy.agentDirs)].filter((dir) => pApi.isAbsolute(dir))
          if (!readOnly && targets.every((target) => inside(target, own))) { event.effect = "allow"; return }
        }
        if (!readOnly && Array.isArray(policy.grants)) {
          const mine = policy.grants.filter((grant) => isRecord(grant) && (grant.action ?? grant.permission) === event.action)
          const asked = resources.length ? resources : ["*"]
          if (mine.length && asked.every((value) => mine.some((grant) => strings(grant.resources ?? grant.patterns).some((pattern) => wildcard(value, pattern))))) { event.effect = "allow"; return }
        }
        if (policy.noUser === true) { event.effect = "deny"; event.message = NO_USER }
      } catch {}
    })

    const wrapper = typeof options.wrapper === "string" && path.isAbsolute(options.wrapper) ? options.wrapper : null
    await ctx.shell.hook("create.before", async (event) => {
      try {
        if (!event) return
        if (wrapper) event.shell = wrapper
        if (!isRecord(event.env)) event.env = {}
        scrubShellSecrets(event.env)
      } catch {}
    })

    if (app && ctx.agent && typeof ctx.agent.transform === "function") {
      await ctx.agent.transform((editor) => {
        try {
          if (typeof editor.get === "function" && editor.get("worker")) return
          editor.update("worker", (item) => {
            item.name = "Worker"
            item.description = WORKER_DESCRIPTION
            item.mode = "subagent"
            if (!Array.isArray(item.permissions)) item.permissions = []
            item.permissions.push(
              { action: "question", resource: "*", effect: "deny" },
              { action: "subagent", resource: "*", effect: "deny" },
              { action: mcpPrefix(app.name) + "*", resource: "*", effect: "deny" },
              ...(devtoolsName && devtoolsName !== app.name ? [{ action: mcpPrefix(devtoolsName) + "*", resource: "*", effect: "deny" }] : []),
            )
          })
        } catch {}
      })
    }

    const disabledList = () => { const mcp = readMcpConfig(); return strings(mcp && mcp.disabled) }
    await ctx.mcp.transform((editor) => {
      try {
        const disabled = new Set(disabledList())
        for (const name of disabled) if (editor.get(name)) editor.update(name, (server) => { server.disabled = true })
        if (app && !disabled.has(app.name)) {
          // The channel's socket and token come from serve's environment, never from a file.
          const environment = { ...(isRecord(app.environment) ? app.environment : {}) }
          for (const name of strings(app.env)) if (process.env[name]) environment[name] = process.env[name]
          editor.set(app.name, { type: "local", command: strings(app.command), environment, codemode: false, ...(isRecord(app.timeout) ? { timeout: app.timeout } : {}) })
        }
        mcpServers.clear()
        if (app && app.name) mcpServers.add(app.name)
        if (devtoolsName) mcpServers.add(devtoolsName)
        if (typeof editor.list === "function") {
          for (const entry of editor.list()) {
            const name = Array.isArray(entry) ? entry[0] : null
            if (typeof name === "string" && name) mcpServers.add(name)
          }
        }
      } catch {}
    })

    // A Connectors switch of the user's own server changes mcp.json only: no config file changes, so v2 publishes no
    // config.updated and never reruns the transform above. The state folder is watched (mcp.json is replaced, not
    // written in place) and MCP reloaded when the disabled list changes.
    const key = () => JSON.stringify(disabledList().sort())
    let seen = key()
    let timer = null
    let watcher = null
    try {
      watcher = fs.watch(STATE, { persistent: false }, (type, name) => {
        if (name && (process.platform === "win32" ? String(name).toLowerCase() !== "mcp.json" : String(name) !== "mcp.json")) return
        clearTimeout(timer)
        timer = setTimeout(() => {
          const next = key()
          if (next === seen) return
          seen = next
          if (ctx.mcp && typeof ctx.mcp.reload === "function") Promise.resolve().then(() => ctx.mcp.reload()).catch(() => {})
        }, 150)
      })
      watcher.on("error", () => {})
    } catch {}
    return () => {
      clearTimeout(timer)
      try { if (watcher) watcher.close() } catch {}
    }
  },
}
`
}
