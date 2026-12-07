/**
 * OpenClaude Desktop custom system prompt (Settings → Instructions → Global instructions).
 *
 * When the user's global instructions are set, they ARE the system prompt:
 * the app sends them as params.codeDesktop.customization.systemPrompt
 * (string | null, customization.js stores it on the thread's ref) and an
 * agent-scoped 'system-prompt/assemble' listener replaces every assembled
 * section (Harness identity, deployment persona prefix/suffix, tool guidance,
 * harness source, web surface …) with that text. Kept after it, in their
 * assembled order, are only sections that carry the session's own input:
 *   - code-desktop:custom-instructions   project instructions (instructions.js)
 *   - code-desktop:developer-instructions a client's thread/start developerInstructions (structured.js)
 *   - tool:structured_output             a turn's outputSchema capture (structured.js)
 * The last two exist only for workflow agents / structured turns.
 *
 * Tools are still sent as API tool schemas (assembly.tools is untouched). The
 * runtime contexts the harness adds as user-role messages (approval:policy,
 * sandbox:policy, subagent:delegation) are dropped too: with a custom prompt
 * nothing the system wrote reaches the model. The policies are still enforced.
 *
 * {{name}} in the user's text is replaced by the assembly variable of that
 * name when it has a value (model, provider, cwd); anything else stays
 * literal, so a stray {{…}} never fails a turn. The listener reads the ref at
 * every assembly, so a change applies from the next model step. Subagent
 * children (their own scopes) get the root thread's custom prompt too
 * (installSubagentSystemPrompt): no built-in prose reaches them either; they
 * keep their definition's role text (deployment:persona-prefix, the agent
 * file's body or a workflow agent's persona) and structured-output capture.
 *
 * codeDesktop/systemPrompt/preview runs the same assembly for a loaded
 * thread (its agent scope) or, without one, the global layer with the
 * route's variables (systemPromptPreview below).
 */
import { scopeOf } from '@deepseek-ai/dsh-scope'
import { renderPrompt } from '@deepseek-ai/dsh-system-prompt'
import { INSTRUCTIONS_SECTION, PREVIEW_CUSTOM } from './instructions.js'

export const SYSTEM_PROMPT_SECTION = 'code-desktop:system-prompt'
export const EFFICIENCY_GUIDANCE_SECTION = 'code-desktop:efficiency-guidance'

/**
 * Static efficiency guidance injected on root interactive DeepSeek Harness sessions.
 * Fixed literal text (no dynamic paths/timestamps) placed cleanly in `assembly.sections`
 * so KV-cache prefixes remain 100% stable across turns. Omitted on subagents, side-questions,
 * workflow agents, and replaced completely when the user sets a custom `systemPrompt`.
 */
export const HARNESS_EFFICIENCY_NOTE = [
  'Subagent, workflow & context efficiency:',
  '- Prefer scoped, lean subagents: use `subagent_worker` (zero MCP/UI schema overhead, no nested delegation) for focused coding, research, or test tasks that do not need OpenClaude Desktop preview or MCP tools, or fresh `subagent` (no parent history bloat) when preview/terminal MCP tools are needed; reserve `subagent_fork` for cases where reusing the parent conversation prefix actually saves work.',
  '- Extract shared context once: before launching parallel subagents or `Workflow` agents that rely on the same reference diff or spec, write a scoped patch or summary file once in the parent (`git diff -- <paths>`) and pass its path and target line anchors instead of having every worker run full-repo `git diff`.',
  '- Scope large outputs without losing detail: pass explicit paths to `git diff -- <paths>` to exclude unrelated worktree noise; locate relevant sections in large files or spilled outputs with `grep -n` / `rg -n` and read targeted line ranges instead of paging blindly; batch multi-file discovery and issue independent reads/edits in parallel.',
  '- Subagent & workflow-agent exception: background subagents and workflow agents skip main-conversation UI tools (`update_plan`, `wrap_up`, `mark_chapter`, `spawn_task`) and return concise structured findings directly to the parent.',
].join('\n')

/** Sections that survive a custom system prompt: the session's own input, never built-in prose. */
export const KEPT_SECTIONS = Object.freeze([INSTRUCTIONS_SECTION, 'code-desktop:developer-instructions', 'tool:structured_output'])
const KEPT = new Set(KEPT_SECTIONS)
/** A subagent also keeps the role its definition gives it. */
export const SUBAGENT_KEPT_SECTIONS = Object.freeze([...KEPT_SECTIONS, 'deployment:persona-prefix'])
const SUBAGENT_KEPT = new Set(SUBAGENT_KEPT_SECTIONS)
export { PREVIEW_CUSTOM }

/**
 * Bridge-side check of the app's value: a non-blank string (NUL removed,
 * newlines normalized, trimmed, never capped), else null.
 * @param {unknown} value
 * @returns {string | null}
 */
export function normalizeSystemPrompt(value) {
  if (typeof value !== 'string') return null
  const text = value.replace(/\0/g, '').replace(/\r\n?/g, '\n').trim()
  return text || null
}

/**
 * {{name}} → variables[name] when it is a string; everything else is literal.
 * @param {string} text
 * @param {Record<string, string | undefined>} [variables]
 */
export function interpolateLoose(text, variables = {}) {
  return text.replace(/\{\{([a-z][a-z0-9_]*)\}\}/g, (match, name) => (Object.hasOwn(variables, name) && typeof variables[name] === 'string' ? variables[name] : match))
}

const compareCodeUnits = (a, b) => (a < b ? -1 : a > b ? 1 : 0)

/**
 * Deterministic server-block ordering for `assembly.tools`:
 *   1. Built-in / non-MCP tools in exact registration order
 *   2. Non-`code_desktop` MCP tools sorted deterministically by `(serverName, toolName)`
 *   3. `code_desktop` MCP tools LAST, in exact `listTools()` registration order
 *      (`[...eagerTools, load_tools, ...loadedGroups]`), so `load_tools` tail-appends
 *      at the very end of `assembly.tools` without invalidating any preceding KV-cache prefix.
 * Returns the original `tools` array reference when already in canonical order.
 */
export function orderAssemblyTools(tools, registrationOrder = null, { codeDesktopServer = 'code_desktop' } = {}) {
  if (!Array.isArray(tools) || tools.length <= 1) return tools
  const indexByName = new Map()
  if (Array.isArray(registrationOrder) && registrationOrder.length > 0) {
    for (let i = 0; i < registrationOrder.length; i++) {
      const entry = registrationOrder[i]
      const name = typeof entry === 'string' ? entry : entry?.name
      if (typeof name === 'string' && !indexByName.has(name)) indexByName.set(name, i)
    }
  }
  const baseOffset = indexByName.size
  for (let i = 0; i < tools.length; i++) {
    const name = tools[i]?.name
    if (typeof name === 'string' && !indexByName.has(name)) indexByName.set(name, baseOffset + i)
  }

  const codeDesktopPrefix = `mcp__${codeDesktopServer}__`
  const builtins = []
  const otherMcp = []
  const codeDesktop = []

  for (let i = 0; i < tools.length; i++) {
    const tool = tools[i]
    const name = typeof tool?.name === 'string' ? tool.name : ''
    const regIndex = indexByName.get(name) ?? (baseOffset + i)
    if (!name.startsWith('mcp__')) {
      builtins.push({ tool, regIndex })
    } else if (name.startsWith(codeDesktopPrefix)) {
      codeDesktop.push({ tool, regIndex })
    } else {
      const rest = name.slice(5)
      const sep = rest.indexOf('__')
      const serverName = sep >= 0 ? rest.slice(0, sep) : rest
      const toolName = sep >= 0 ? rest.slice(sep + 2) : ''
      otherMcp.push({ tool, serverName, toolName })
    }
  }

  builtins.sort((a, b) => a.regIndex - b.regIndex)
  otherMcp.sort((a, b) => compareCodeUnits(a.serverName, b.serverName) || compareCodeUnits(a.toolName, b.toolName) || compareCodeUnits(a.tool.name, b.tool.name))
  codeDesktop.sort((a, b) => a.regIndex - b.regIndex)

  const ordered = [
    ...builtins.map((entry) => entry.tool),
    ...otherMcp.map((entry) => entry.tool),
    ...codeDesktop.map((entry) => entry.tool),
  ]
  return ordered.every((tool, index) => tool === tools[index]) ? tools : ordered
}

function registrationNamesFor(agentCtx, context) {
  let toolsService
  try {
    toolsService = typeof agentCtx?.get === 'function' ? agentCtx.get('tools') : agentCtx?.tools
  } catch {
    return null
  }
  if (typeof toolsService?.schemas !== 'function') return null
  try {
    const scope = context?.scope ?? context?.agent ?? (() => { try { return scopeOf(agentCtx) } catch { return undefined } })()
    return toolsService.schemas(scope).map((tool) => tool.name)
  } catch {
    return null
  }
}

function withOrderedTools(assembly, agentCtx, context) {
  if (!assembly || !Array.isArray(assembly.tools) || assembly.tools.length <= 1) return assembly
  const ordered = orderAssemblyTools(assembly.tools, registrationNamesFor(agentCtx, context))
  return ordered === assembly.tools ? assembly : { ...assembly, tools: ordered }
}

/**
 * The assembly with a custom system prompt applied (unchanged without one).
 * @param {import('@deepseek-ai/dsh-system-prompt').PromptAssembly} assembly
 * @param {{ systemPrompt?: string | null } | undefined} custom
 */
export function applySystemPrompt(assembly, custom, keep = KEPT) {
  const systemPrompt = normalizeSystemPrompt(custom?.systemPrompt)
  if (!systemPrompt || !assembly) return assembly
  const kept = (assembly.sections ?? []).filter((section) => keep.has(section.name))
  return {
    ...assembly,
    sections: [{ name: SYSTEM_PROMPT_SECTION, text: interpolateLoose(systemPrompt, assembly.variables), interpolate: false }, ...kept],
    contexts: [],
  }
}

/**
 * Registers the static efficiency guidance section on a root interactive agent's scope.
 * Placed right after `TOOL_SUBAGENT` (and before `MCP_SERVERS` / `DEPLOYMENT_PERSONA_SUFFIX`),
 * with `interpolate: false`, so the KV-cache prefix stays byte-identical across turns.
 * Not in `KEPT_SECTIONS`, so a custom `systemPrompt` replaces it completely.
 * @param {import('@deepseek-ai/cordis').Context} agentCtx
 * @param {string} [text]
 * @returns {() => void}
 */
export function installEfficiencyGuidance(agentCtx, text = HARNESS_EFFICIENCY_NOTE) {
  const systemPrompt = typeof agentCtx?.get === 'function' ? agentCtx.get('systemPrompt') : agentCtx?.systemPrompt
  if (!systemPrompt || typeof systemPrompt.section !== 'function' || typeof text !== 'string' || !text) return () => {}
  const baseOrder = typeof systemPrompt.getSectionOrder === 'function'
    ? systemPrompt.getSectionOrder('TOOL_SUBAGENT')
    : 2800
  const order = Number.isFinite(baseOrder) ? baseOrder + 50 : 2850
  const dispose = systemPrompt.section({
    name: EFFICIENCY_GUIDANCE_SECTION,
    order,
    interpolate: false,
    text,
  })
  return typeof dispose === 'function' ? dispose : () => {}
}

/**
 * Agent-scoped listener: scope-filtered dispatch means only this agent's
 * assemblies reach it. Prepended so it has the last word over listeners
 * registered after it.
 * @param {import('@deepseek-ai/cordis').Context} agentCtx
 * @param {{ systemPrompt?: string | null }} ref
 * @returns {() => void}
 */
export function installSystemPrompt(agentCtx, ref) {
  if (typeof agentCtx?.on !== 'function') return () => {}
  const dispose = agentCtx.on('system-prompt/assemble', async (_assembly, context, next) => {
    const assembly = withOrderedTools(await next(), agentCtx, context)
    return applySystemPrompt(assembly, context?.[PREVIEW_CUSTOM] ?? ref)
  }, { prepend: true })
  return typeof dispose === 'function' ? dispose : () => {}
}

/**
 * A subagent's scope (any depth): the root thread's custom prompt replaces its built-in sections the same way, read
 * from the root's ref at every assembly; its definition's role text stays (SUBAGENT_KEPT_SECTIONS).
 * @param {import('@deepseek-ai/cordis').Context} childCtx
 * @param {{ systemPrompt?: string | null }} rootRef
 * @returns {() => void}
 */
export function installSubagentSystemPrompt(childCtx, rootRef) {
  if (typeof childCtx?.on !== 'function') return () => {}
  const dispose = childCtx.on('system-prompt/assemble', async (_assembly, context, next) => {
    const assembly = withOrderedTools(await next(), childCtx, context)
    return applySystemPrompt(assembly, rootRef, SUBAGENT_KEPT)
  }, { prepend: true })
  return typeof dispose === 'function' ? dispose : () => {}
}

/** Normalized preview values: { systemPrompt, instructions } from params.codeDesktop.customization. */
export function previewCustom(params, normalizeInstructions) {
  const custom = params?.codeDesktop?.customization
  const source = custom && typeof custom === 'object' && !Array.isArray(custom) ? custom : {}
  return { systemPrompt: normalizeSystemPrompt(source.systemPrompt), instructions: normalizeInstructions(source.instructions) }
}

const describe = (assembly) => (assembly.sections ?? []).filter((section) => section.text).map((section) => ({ name: section.name, chars: section.text.length }))

/**
 * codeDesktop/systemPrompt/preview: the exact rendered system prompt for the
 * app's values (text), plus the built-in default without customization,
 * rendered (defaultText) and with its {{variable}} references kept
 * (defaultTemplate, for "Start from the built-in default").
 *
 * With a thread (`agent`): the agent's real assembly, its scoped sections and
 * variables included; `exact: true`. Without one: the global layer with the
 * route's variables (provider, model, cwd) and the project instructions
 * appended; agent-scoped extras of a running session (plan policy, a
 * workflow's developer instructions) are absent; `exact: false`.
 *
 * @param {{ systemPrompt: any, assembleContextFor?: (agent: any) => object }} services
 * @param {{ agent?: any, cwd: string, route: { provider?: string, model?: string }, custom: { systemPrompt: string | null, instructions: string | null } }} input
 */
export async function systemPromptPreview({ systemPrompt, assembleContextFor }, { agent, cwd, route, custom }) {
  const none = { systemPrompt: null, instructions: null }
  let finalAssembly, defaultAssembly
  if (agent && assembleContextFor) {
    finalAssembly = await systemPrompt.assemble({ ...assembleContextFor(agent), [PREVIEW_CUSTOM]: custom })
    defaultAssembly = await systemPrompt.assemble({ ...assembleContextFor(agent), [PREVIEW_CUSTOM]: none })
  } else {
    const fill = (assembly, values) => {
      const variables = { ...assembly.variables }
      for (const [name, value] of Object.entries({ provider: route?.provider, model: route?.model, cwd })) if (variables[name] === undefined && typeof value === 'string') variables[name] = value
      const sections = values.instructions ? [...assembly.sections, { name: INSTRUCTIONS_SECTION, text: values.instructions, interpolate: false }] : assembly.sections
      const orderedTools = orderAssemblyTools(assembly.tools, registrationNamesFor(systemPrompt?.ctx, {}))
      return applySystemPrompt({ ...assembly, variables, sections, tools: orderedTools }, values)
    }
    const global = await systemPrompt.assemble({})
    finalAssembly = fill(global, custom)
    defaultAssembly = fill(global, none)
  }
  // The built-in prompt with every variable left as its {{name}} reference: "Start from the
  // built-in default" seeds the editor with it, so the model and folder stay live.
  const references = Object.fromEntries(Object.keys(defaultAssembly.variables ?? {}).map((name) => [name, `{{${name}}}`]))
  return {
    text: renderPrompt(finalAssembly),
    defaultText: renderPrompt(defaultAssembly),
    defaultTemplate: renderPrompt({ ...defaultAssembly, variables: references }),
    custom: Boolean(custom.systemPrompt),
    sections: describe(finalAssembly),
    tools: (finalAssembly.tools ?? []).map((tool) => tool.name),
    variables: { provider: finalAssembly.variables?.provider ?? null, model: finalAssembly.variables?.model ?? null, cwd: finalAssembly.variables?.cwd ?? null },
    exact: Boolean(agent),
  }
}
