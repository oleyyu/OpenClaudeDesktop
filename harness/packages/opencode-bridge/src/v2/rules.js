/**
 * OpenCode 2.x session rulesets (PATCH /api/session/:id {permissions}, POST /api/session {permissions}): what
 * policy.js sessionRules is on 1.x, in v2's shape and names. A rule is {action, resource, effect}; v2 evaluates
 * merge(agent.permissions, session.permissions) plus saved allows, last match wins, then the plugin's
 * permission.evaluate (v2/plugin.js) answers from the thread's mode. So, as on 1.x, the ruleset is the same in every
 * mode and every non-read call asks:
 *
 *   * * ask; the read tools allow (read, glob, grep, todowrite, question, skill, webfetch, websearch, subagent);
 *   .env behind a card; OpenClaude Desktop's own tools allow; v2's plan folder (~/.opencode/plan: edit allow, and
 *   external_directory allow, which the plan agent itself doesn't grant); the folders v2 no longer allows by itself
 *   (tool-output, shell output, skills, references: external_directory allow); `execute * deny` (Code Mode off: MCP
 *   and app tools are direct tools, so an approval's source.id names the real call); turned-off skills by name and
 *   id (and OpenCode's own browser skill for a thread whose selection turns off every browser tool: session.js
 *   rulesV2); the user's own config denies (and the exceptions carved out of them) after the bridge's; the tool
 *   selection's denies under v2's names; `question * deny` when nobody answers; `subagent * deny` for a workflow agent.
 *
 * A rule whose action ends on `resource '*' effect deny` takes the tool out of the request (core/src/tool.ts
 * whollyDisabled): the selection, `question`, `subagent` and `execute` denies do. Under claude-agent a changed tool
 * list restarts its Claude process, so these are decided when the session is created and change only with the thread.
 *
 * Sub-agent sessions inherit their parent's permissions (the bridge's ruleset), which would lift their agent's own
 * limits (general's question / subagent deny, explore's read-only list): childRulesV2 appends the agent's rules after
 * the root's, its denies as they are, its allows only for the read tools (the rest ask), then the root's own denies
 * again (an agent's allow never brings back what the root took away), and `question * deny`.
 */
import path from 'node:path'
import { subagentAppToolDenies } from '../app-tools.js'
import { userOverrides, wildcardMatch } from '../policy.js'
import { denyRules } from '../tools.js'
import { isAbsoluteHostPath, isDevicePath, isUncPath } from '../win-paths.js'

export const READ_TOOLS_V2 = Object.freeze(['read', 'glob', 'grep', 'todowrite', 'question', 'skill', 'webfetch', 'websearch', 'subagent'])
// The tool selection names 1.x tools too: their v2 permission (edit, write, patch and apply_patch share `edit`).
const RENAMED = { bash: 'shell', task: 'subagent', apply_patch: 'edit', multiedit: 'edit', write: 'edit', patch: 'edit' }
// Agent.Info.default's base rules (schema/src/agent.ts): every agent's, so not what makes one agent different.
const AGENT_BASE = ['*\u0000*\u0000allow', 'read\u0000*.env\u0000ask', 'read\u0000*.env.*\u0000ask', 'read\u0000*.env.example\u0000allow']

/**
 * OpenCode 2.2.5's browser tools (packages/plugin-browser: Browser.Operations, each registered under the `browser`
 * permission), as a model request names them. They drive the OpenCode desktop app's browser, which only that app
 * attaches to a session: here every call answers "[browser.disconnected] No desktop browser is connected".
 */
export const BROWSER_TOOLS_V2 = Object.freeze(['browser_back', 'browser_check', 'browser_click', 'browser_console', 'browser_cpu_analyze', 'browser_cpu_start', 'browser_cpu_stop', 'browser_dialog', 'browser_drag', 'browser_evaluate',
  'browser_files_drop', 'browser_files_get', 'browser_files_list', 'browser_files_upload', 'browser_fill', 'browser_fill_form', 'browser_find', 'browser_forward', 'browser_frames', 'browser_heap_compare', 'browser_heap_object',
  'browser_heap_query', 'browser_heap_snapshot', 'browser_heap_summary', 'browser_hover', 'browser_lighthouse', 'browser_navigate', 'browser_network_get', 'browser_network_list', 'browser_press', 'browser_preview', 'browser_reload',
  'browser_screenshot', 'browser_scroll', 'browser_select', 'browser_snapshot', 'browser_stop', 'browser_tabs_close', 'browser_tabs_focus', 'browser_tabs_list', 'browser_tabs_open', 'browser_trace_analyze', 'browser_trace_start',
  'browser_trace_stop', 'browser_wait'])
/**
 * The skill that plugin registers beside its tools (plugin-browser/src/skill.ts: id `browser`, name "Browser", embedded
 * at /builtin/browser.md), "listed only while a desktop browser is attached, like the tools themselves": the plugin
 * denies `browser *` and `skill browser` on every agent together, and the bridge's ruleset (`* * ask`, `skill * allow`)
 * lifts both. A skill of the user's own under that id is a file somewhere else, and is not this one.
 */
export const BROWSER_SKILL_V2 = Object.freeze({ id: 'browser', path: '/builtin/browser.md' })
export const isKernelBrowserSkillV2 = (skill) => skill?.id === BROWSER_SKILL_V2.id && skill?.path === BROWSER_SKILL_V2.path
/** Whether a tool selection (tools.js) turns off every browser tool: the `browser` action itself, or each tool by name. */
export function browserGroupOffV2(selection) {
  const disabled = Array.isArray(selection?.disabled) ? selection.disabled : null
  if (!disabled) return false
  return disabled.includes('browser') || BROWSER_TOOLS_V2.every((name) => disabled.includes(name))
}

const rule = (action, effect, resource = '*') => ({ action, resource, effect })
const isRule = (entry) => !!entry && typeof entry.action === 'string' && typeof entry.resource === 'string' && ['allow', 'ask', 'deny'].includes(entry.effect)
// policy.js userOverrides reads 1.x's {permission, pattern, action}.
const toV1 = (entry) => ({ permission: entry.action, pattern: entry.resource, action: entry.effect })
const fromV1 = (entry) => rule(entry.permission, entry.action, entry.pattern)

/** v2's plan folder (core/src/plugin/plan.ts: <home>/.opencode/plan). */
export const planDirV2 = (home) => path.join(home, '.opencode', 'plan')

/**
 * The ruleset of a root thread's session.
 * @param {{ home: string, dataDir: string, externalDirs?: string[], appToolsPrefix?: string, tools?: object | null,
 *   flavor?: object, skills?: string[], userRules?: object[], noUser?: boolean, workflowAgent?: boolean }} options
 *   dataDir: v2's data folder (<XDG_DATA_HOME>/opencode); externalDirs: skill and reference folders; tools: the
 *   thread's tool selection (tools.js); skills: turned-off skills' names and ids; userRules: the permissions of the
 *   user's own config documents, in order (v2 shape)
 */
export function sessionRulesV2({ home, dataDir, externalDirs = [], appToolsPrefix = '', tools = null, flavor, skills = [], userRules = [], noUser = false, workflowAgent = false, appTools = null, devtools = null, appToolsSession, cwd = '', roots = [], platform = process.platform }) {
  const pApi = platform === 'win32' ? path.win32 : path
  const rules = [rule('*', 'ask')]
  for (const tool of READ_TOOLS_V2) rules.push(rule(tool, 'allow'))
  rules.push(rule('read', 'ask', '*.env'), rule('read', 'ask', '*.env.*'), rule('read', 'allow', '*.env.example'))
  // Windows: never auto-allow UNC shares or Win32 device paths (prevents Net-NTLMv2 leaks via read/glob/grep),
  // while carving out trusted UNC workspace cwd/roots/externalDirs so read/glob/grep, edit, and external_directory keep working.
  if (platform === 'win32') {
    const trustedUncRoots = []
    const seen = new Set()
    for (const candidate of [cwd, ...(Array.isArray(roots) ? roots : []), ...(Array.isArray(externalDirs) ? externalDirs : [])]) {
      if (typeof candidate !== 'string' || !candidate) continue
      if (!isUncPath(candidate, { platform }) || isDevicePath(candidate, { platform }) || /^[\\/]{2}\?(?:[\\/]|$)/.test(candidate)) continue
      const bsRoot = path.win32.normalize(candidate).replace(/\\+$/, '')
      if (!/^\\\\[^\\]+\\[^\\]+/.test(bsRoot)) continue
      const key = bsRoot.toLowerCase()
      if (seen.has(key)) continue
      seen.add(key)
      const fwdRoot = bsRoot.replaceAll('\\', '/')
      trustedUncRoots.push({ bsRoot, fwdRoot, patterns: [bsRoot, `${bsRoot}\\*`, fwdRoot, `${fwdRoot}/*`] })
    }
    for (const action of ['read', 'glob', 'grep', 'edit', 'external_directory']) {
      rules.push(rule(action, 'deny', '\\\\*'), rule(action, 'deny', '//*'))
      for (const entry of trustedUncRoots) {
        if (['read', 'glob', 'grep'].includes(action)) {
          for (const pat of entry.patterns) rules.push(rule(action, 'allow', pat))
          if (action === 'read') {
            rules.push(
              rule('read', 'ask', `${entry.bsRoot}\\*.env`),
              rule('read', 'ask', `${entry.bsRoot}\\*.env.*`),
              rule('read', 'allow', `${entry.bsRoot}\\*.env.example`),
              rule('read', 'ask', `${entry.fwdRoot}/*.env`),
              rule('read', 'ask', `${entry.fwdRoot}/*.env.*`),
              rule('read', 'allow', `${entry.fwdRoot}/*.env.example`),
            )
          }
        } else {
          for (const pat of entry.patterns) rules.push(rule(action, 'ask', pat))
        }
      }
      rules.push(rule(action, 'deny', '\\\\.\\*'), rule(action, 'deny', '//./*'), rule(action, 'deny', '\\\\?\\*'), rule(action, 'deny', '//?/*'))
    }
  }
  if (appToolsPrefix) rules.push(rule(`${appToolsPrefix}*`, 'allow'))
  const plan = pApi.join(home, '.opencode', 'plan')
  rules.push(rule('edit', 'allow', pApi.join(plan, '*')), rule('external_directory', 'allow', pApi.join(plan, '*')))
  const dirs = [pApi.join(dataDir, 'tool-output'), pApi.join(dataDir, 'shell'), ...externalDirs]
  for (const dir of [...new Set(dirs)]) if (typeof dir === 'string' && isAbsoluteHostPath(dir, { platform })) rules.push(rule('external_directory', 'allow', pApi.join(dir, '*')))
  rules.push(rule('execute', 'deny'))
  for (const skill of [...new Set(skills)]) if (typeof skill === 'string' && skill) rules.push(rule('skill', 'deny', skill))
  const user = (Array.isArray(userRules) ? userRules : []).filter(isRule)
  rules.push(...userOverrides(user.map(toV1), rules.map(toV1)).map(fromV1))
  const deny = denyRules(tools, flavor, appTools ? { appTools, devtools, appToolsSession } : undefined).map((entry) => rule(RENAMED[entry.permission] ?? entry.permission, 'deny', entry.pattern))
  if (noUser) deny.push(rule('question', 'deny'))
  if (workflowAgent) deny.push(rule('subagent', 'deny'))
  const seen = new Set()
  for (const entry of deny) {
    const key = `${entry.action}\u0000${entry.resource}`
    if (!seen.has(key)) { seen.add(key); rules.push(entry) }
  }
  return rules
}

/**
 * A sub-agent session's ruleset: the root's, then its agent's own rules (Agent.Info.permissions, the base rules every
 * agent starts with left out): a deny as it is, an allow only for a read tool (anything else asks), then `question * deny`.
 */
export function childRulesV2(rootRules, agentRules = [], { agent = null, appTools = null, devtools = null } = {}) {
  const own = (Array.isArray(agentRules) ? agentRules : []).filter(isRule)
  // Only the leading copy: an agent may repeat them later on purpose (explore: `* * deny`, then .env behind a card again).
  let base = 0
  while (base < AGENT_BASE.length && base < own.length && `${own[base].action}\u0000${own[base].resource}\u0000${own[base].effect}` === AGENT_BASE[base]) base++
  own.splice(0, base)
  const extra = own.map((entry) => (entry.effect === 'allow' && !READ_TOOLS_V2.includes(entry.action) ? { ...entry, effect: 'ask' } : { ...entry }))
  const appDenies = subagentAppToolDenies(agent, appTools, devtools, { isSubagent: true }).map((action) => rule(action, 'deny'))
  // The last match wins, so an agent's allow (explore: webfetch, websearch, read…) would lift what the root took away
  // before it: a tool the user turned off, a deny of their own config. The root's denies therefore come again after
  // the agent's rules, with the exceptions the root carved out of them where the agent itself does not deny those.
  const firstDeny = extra.some((entry) => entry.effect === 'allow') ? rootRules.findIndex((entry) => entry.effect === 'deny') : -1
  // An exception comes again only where the agent's own last word on it is an allow or nothing: its deny, and the ask
  // its other allows became, stay above the root's allow as they were.
  const agentHolds = (entry) => { const last = extra.findLast((candidate) => wildcardMatch(entry.action, candidate.action) && wildcardMatch(entry.resource, candidate.resource)); return Boolean(last) && last.effect !== 'allow' }
  const again = firstDeny < 0 ? [] : rootRules.slice(firstDeny).filter((entry) => entry.effect === 'deny' || !agentHolds(entry))
  return [...rootRules, ...extra, ...again, ...appDenies, rule('question', 'deny')]
}
