// Audit 2026-12-08, DeepSeek Harness bridge (analysis/audit-opencode-deepseek-20261208/REPORT.md P2-26 … P2-32):
// in-process checks on the real registries (cordis, dsh-tools, dsh-system-prompt, dsh-mcp-resources) plus one run of
// the real core against a scripted model.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import http from 'node:http'
import net from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { Context } from '@deepseek-ai/cordis'
import SystemPrompt, { renderPrompt } from '@deepseek-ai/dsh-system-prompt'
import Tools, { defineTool } from '@deepseek-ai/dsh-tools'
import McpResources from '@deepseek-ai/dsh-mcp-resources'
import { resolveChildDepth } from '@deepseek-ai/dsh-subagent'
import { createScope } from '@deepseek-ai/dsh-scope'
import { LineTransport } from '../packages/acp-bridge/src/transport.js'
import { SUBAGENT_WORKER_EXCLUDED_TOOLS, SUBAGENT_WORKER_TOOL, installSubagentWorker, workerMaxDepth } from '../packages/codex-app-server/src/subagents.js'
import { installLightweightSubagentIsolation, isLightweightSubagentScope, sessionToken, shareAppTools } from '../packages/codex-app-server/src/app-tools.js'
import {
  EFFICIENCY_GUIDANCE_SECTION, HARNESS_EFFICIENCY_NOTE, efficiencyVisibility, harnessEfficiencyNote, installEfficiencyGuidance,
  retainedSystemPrompts, sentSystemPrompts, systemPromptPreview,
} from '../packages/codex-app-server/src/system-prompt.js'
import { createCustomRef, installCustomization } from '../packages/codex-app-server/src/customization.js'
import { hideWorkflowTool } from '../packages/codex-app-server/src/structured.js'
import { contextUsageCounts } from '../packages/codex-app-server/src/context-usage.js'
import { ThreadProjector, projectHistory } from '../packages/codex-app-server/src/projection.js'

const root = path.resolve(import.meta.dirname, '..')
const SRC = path.join(root, 'packages/codex-app-server/src')
const SERVER_SCRIPT = path.resolve(root, '../app/electron/agent-tools-server.mjs')
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
async function until(check, label, ms = 60000) {
  const end = Date.now() + ms
  for (;;) {
    const value = check()
    if (value) return value
    if (Date.now() > end) throw new Error(`timed out waiting for ${label}`)
    await sleep(40)
  }
}
const mkTool = (name, tag = 'gen1', description = name) => defineTool({
  name, description, parameters: {}, execute: async () => ({ tag }),
  output: { schema: { type: 'json' }, render: () => [{ type: 'text', text: tag }] },
})
/** Runs `body(ctx)` inside a context that has the real system-prompt and tools registries. */
async function withRegistries(body, { resources = false } = {}) {
  const rootCtx = new Context()
  await rootCtx.plugin(SystemPrompt, { includeHarnessIdentity: false, personaPrefix: 'Root persona.', personaSuffix: 'End.' })
  await rootCtx.plugin(Tools)
  if (resources) await rootCtx.plugin(McpResources)
  return new Promise((resolve, reject) => rootCtx.plugin({
    inject: ['systemPrompt', 'tools', ...(resources ? ['mcpResources'] : [])],
    apply: async (ctx) => { try { resolve(await body(ctx)) } catch (error) { reject(error) } },
  }))
}
const agentOf = (id, header = {}) => ({ options: {}, session: { id, header: { cwd: '/w', ...header } } })
const childOf = (id) => agentOf(id, { origin: 'subagent', parentSession: 'root', delegationDepth: 1 })

// ------------------------------------------------------------------ P2-31

// The text every default session was sent before the note became a function (commit a38277fa): a default session's
// system prompt must not change by one byte (KV cache).
const NOTE_BEFORE = [
  'Subagent, workflow & context efficiency:',
  '- Prefer scoped, lean subagents: use `subagent_worker` (zero MCP/UI schema overhead, no nested delegation) for focused coding, research, or test tasks that do not need OpenClaude Desktop preview or MCP tools, or fresh `subagent` (no parent history bloat) when preview/terminal MCP tools are needed; reserve `subagent_fork` for cases where reusing the parent conversation prefix actually saves work.',
  '- Extract shared context once: before launching parallel subagents or `Workflow` agents that rely on the same reference diff or spec, write a scoped patch or summary file once in the parent (`git diff -- <paths>`) and pass its path and target line anchors instead of having every worker run full-repo `git diff`.',
  '- Scope large outputs without losing detail: pass explicit paths to `git diff -- <paths>` to exclude unrelated worktree noise; locate relevant sections in large files or spilled outputs with `grep -n` / `rg -n` and read targeted line ranges instead of paging blindly; batch multi-file discovery and issue independent reads/edits in parallel.',
  '- Subagent & workflow-agent exception: background subagents and workflow agents skip main-conversation UI tools (`update_plan`, `wrap_up`, `mark_chapter`, `spawn_task`) and return concise structured findings directly to the parent.',
].join('\n')

test('P2-31 the efficiency note with every delegation tool available is byte-identical to the old static text', () => {
  assert.equal(HARNESS_EFFICIENCY_NOTE, NOTE_BEFORE)
  assert.equal(harnessEfficiencyNote(), NOTE_BEFORE)
  assert.equal(harnessEfficiencyNote({ worker: true, subagent: true, fork: true, workflow: true }), NOTE_BEFORE)
  assert.equal(createHash('sha256').update(HARNESS_EFFICIENCY_NOTE).digest('hex'), '4383a8a266542904d3a37ea9629bca24dfb12a4ffb4cd873db4688c9ac36ec9a')
})

test('P2-31 a tool the session does not have is not recommended', () => {
  const noWorker = harnessEfficiencyNote({ worker: false })
  assert.doesNotMatch(noWorker, /subagent_worker/)
  assert.match(noWorker, /use fresh `subagent` \(no parent history bloat\); reserve `subagent_fork`/)
  const noWorkflow = harnessEfficiencyNote({ workflow: false })
  assert.doesNotMatch(noWorkflow, /`Workflow`|workflow agents|workflow-agent/)
  assert.match(noWorkflow, /before launching parallel subagents that rely/)
  assert.match(noWorkflow, /- Subagent exception: background subagents skip/)
  const noDelegation = harnessEfficiencyNote({ worker: false, subagent: false, fork: false })
  assert.doesNotMatch(noDelegation, /subagent_worker|`subagent`|subagent_fork|parallel subagents|background subagents/)
  assert.match(noDelegation, /before launching `Workflow` agents that rely/)
  assert.match(noDelegation, /- Workflow-agent exception: workflow agents skip/)
  const none = harnessEfficiencyNote({ worker: false, subagent: false, fork: false, workflow: false })
  assert.deepEqual(none.split('\n').map((line) => line.slice(0, 22)), ['Subagent, workflow & c', '- Scope large outputs '])
  // every variant is a deterministic function of the visibility alone
  assert.equal(harnessEfficiencyNote({ worker: false }), noWorker)
})

test('P2-31 efficiencyVisibility reads the assembly: listed tools, the deferred workflow group, and depth 0', () => {
  const all = ['bash', 'subagent', 'subagent_fork', 'subagent_worker', 'Workflow'].map((name) => ({ name }))
  assert.deepEqual(efficiencyVisibility(all), { worker: true, subagent: true, fork: true, workflow: true })
  assert.deepEqual(efficiencyVisibility(all, { maxDepth: 1 }), { worker: true, subagent: true, fork: true, workflow: true })
  assert.deepEqual(efficiencyVisibility(all, { maxDepth: 0 }), { worker: false, subagent: false, fork: false, workflow: true })
  assert.deepEqual(efficiencyVisibility([{ name: 'bash' }, { name: 'subagent' }]), { worker: false, subagent: true, fork: false, workflow: false })
  // OpenClaude Desktop's engine: its Workflow tool, loaded or still offered by load_tools
  assert.equal(efficiencyVisibility([{ name: 'mcp__code_desktop__Workflow' }]).workflow, true)
  const loader = (groups) => ({ name: 'mcp__code_desktop__load_tools', description: `Load more of OpenClaude Desktop's tools into this session. To keep each request small, these groups are loaded only when you ask for them:\n${groups.map((group) => `- ${group}: tools`).join('\n')}\nCall this with the groups you need.` })
  assert.equal(efficiencyVisibility([loader(['monitor', 'workflow', 'schedule'])]).workflow, true)
  assert.equal(efficiencyVisibility([loader(['monitor', 'schedule'])]).workflow, false)
  assert.deepEqual(efficiencyVisibility(undefined), { worker: false, subagent: false, fork: false, workflow: false })
})

test('P2-31 the installed section follows the session: default bytes unchanged, hidden tools and depth 0 drop out', async () => {
  const out = await withRegistries(async (ctx) => {
    for (const name of ['bash', 'read', 'subagent', 'subagent_fork', SUBAGENT_WORKER_TOOL, 'Workflow']) ctx.tools.register(mkTool(name))
    ctx.systemPrompt.section({ name: 'tool:Workflow', order: ctx.systemPrompt.getSectionOrder('TOOL_WORKFLOW'), text: 'Workflow guidance.' })
    const noteOf = async (agent) => (await ctx.systemPrompt.assemble({ agent, scope: agent })).sections.find((section) => section.name === EFFICIENCY_GUIDANCE_SECTION)?.text
    const full = agentOf('full')
    installCustomization(createScope(ctx, full).ctx, createCustomRef(), { efficiencyGuidance: true })
    const first = await noteOf(full)
    const again = await noteOf(full)

    const gated = agentOf('gated')
    const gatedScope = createScope(ctx, gated)
    installCustomization(gatedScope.ctx, createCustomRef(), { efficiencyGuidance: true })
    const stop = hideWorkflowTool(gatedScope.ctx)                 // LiveThread.gateWorkflows: Dynamic workflows off
    const off = await noteOf(gated)
    stop()
    const backOn = await noteOf(gated)
    const disposeWorker = gatedScope.ctx.get('tools').restrict({ deny: [SUBAGENT_WORKER_TOOL] })   // tool-gate.js: the session turned it off
    const noWorker = await noteOf(gated)
    disposeWorker()

    // Settings › Sub-agents maxDepth 0: every delegation call is refused, so none is recommended.
    const depthless = agentOf('depthless')
    const depthScope = createScope(ctx, depthless)
    let depth = 0
    const stopNote = installEfficiencyGuidance({
      get: (name) => (name === 'subagents' ? { resolveMaxDepth: () => depth } : depthScope.ctx.get(name)),
      on: (...args) => depthScope.ctx.on(...args),
    })
    const atZero = await noteOf(depthless)
    depth = 2
    const atTwo = await noteOf(depthless)
    stopNote()

    // A caller's own text is sent as given.
    const own = agentOf('own')
    installEfficiencyGuidance(createScope(ctx, own).ctx, 'OWN NOTE')
    return { first, again, off, backOn, noWorker, atZero, atTwo, own: await noteOf(own) }
  })
  assert.equal(out.first, NOTE_BEFORE, 'default session: the same bytes as before')
  assert.equal(out.again, out.first)
  assert.equal(out.off, harnessEfficiencyNote({ workflow: false }))
  assert.equal(out.backOn, NOTE_BEFORE)
  assert.equal(out.noWorker, harnessEfficiencyNote({ worker: false }))
  assert.equal(out.atZero, harnessEfficiencyNote({ worker: false, subagent: false, fork: false }))
  assert.equal(out.atTwo, NOTE_BEFORE)
  assert.equal(out.own, 'OWN NOTE')
})

// ------------------------------------------------------------------ P2-26

test('P2-26 a sub-agent of a root with Dynamic workflows off gets neither the Workflow tool nor its guidance', async () => {
  const out = await withRegistries(async (ctx) => {
    for (const name of ['bash', 'read', 'subagent', 'subagent_fork', SUBAGENT_WORKER_TOOL, 'Workflow']) ctx.tools.register(mkTool(name))
    ctx.systemPrompt.section({ name: 'tool:Workflow', order: ctx.systemPrompt.getSectionOrder('TOOL_WORKFLOW'), text: 'Use the Workflow tool ONLY when the user explicitly asks for a workflow.' })
    const names = (agent) => ctx.tools.schemas(agent).map((tool) => tool.name)
    const prompt = async (agent) => renderPrompt(await ctx.systemPrompt.assemble({ agent, scope: agent }))
    const on = childOf('sub-on')
    createScope(ctx, on)
    const off = childOf('sub-off')
    hideWorkflowTool(createScope(ctx, off).ctx)                    // index.js agent/created, root.workflowGate set
    return { on: names(on), off: names(off), onPrompt: await prompt(on), offPrompt: await prompt(off), offRuns: Boolean(ctx.tools.resolveExecution('Workflow', off, false)) }
  })
  assert.ok(out.on.includes('Workflow'), 'Dynamic workflows on: what a sub-agent is sent is unchanged')
  assert.match(out.onPrompt, /Workflow tool ONLY/)
  assert.deepEqual(out.off, ['bash', 'read', 'subagent', 'subagent_fork', SUBAGENT_WORKER_TOOL])
  assert.doesNotMatch(out.offPrompt, /Workflow tool ONLY/)
  assert.equal(out.offRuns, false)
  // the bridge's pre-execute hook refuses the built-in tool for a sub-agent, and hides it at agent/created
  const index = fs.readFileSync(path.join(SRC, 'index.js'), 'utf8')
  assert.ok(index.includes("if (!thread && (exec.name === 'mcp__code_desktop__Workflow' || isWorkflowTool(exec.name))) return Promise.resolve({ kind: 'deny'"))
  assert.ok(index.includes('if (rootThreadFor(agent, threads, headerOf)?.workflowGate) hideWorkflowTool(agent.ctx)'))
})

// ------------------------------------------------------------------ P2-27

test('P2-27 subagent_worker is never deeper than one level and follows Settings › Sub-agents maxDepth', async () => {
  assert.equal(workerMaxDepth({ resolveMaxDepth: () => 0 }), 0)
  assert.equal(workerMaxDepth({ resolveMaxDepth: () => 1 }), 1)
  assert.equal(workerMaxDepth({ resolveMaxDepth: () => 8 }), 1)
  assert.equal(workerMaxDepth({ resolveMaxDepth: () => undefined }), 1, 'provider-managed depth keeps the one-level cap')
  assert.equal(workerMaxDepth({ resolveMaxDepth: () => { throw new Error('bad setting') } }), 1)
  assert.equal(workerMaxDepth({}), 1)
  assert.equal(workerMaxDepth(undefined), 1)

  for (const [setting, callerDepth, expected] of [[0, 0, /exceeds maxDepth 0/], [1, 0, 'child@1'], [2, 0, 'child@1'], [2, 1, /exceeds maxDepth 1/], [8, 1, /exceeds maxDepth 1/]]) {
    let worker
    // dsh-subagent's own depth check on the request the tool builds.
    const subagents = {
      resolveMaxDepth: (configured) => configured ?? setting,
      getProvider: () => ({ name: 'spawn', prepareContinuable() {} }),
      async startContinuable({ request }) { return { childId: `child@${resolveChildDepth(request.parent, request.maxDepth)}` } },
      async start() { throw new Error('unused') },
    }
    const dispose = installSubagentWorker({ get: (name) => ({ tools: { register(definition) { worker = definition; return () => {} } }, subagents })[name], on: () => () => {} })
    const parent = { id: 'p', options: {}, session: { header: callerDepth ? { delegationDepth: callerDepth } : {} } }
    const result = await worker.execute({ description: 'x', prompt: 'y' }, { agent: parent, signal: new AbortController().signal }).then((value) => value.subagentId, (error) => error.message)
    if (typeof expected === 'string') assert.equal(result, expected, `setting ${setting}, caller depth ${callerDepth}`)
    else assert.match(result, expected, `setting ${setting}, caller depth ${callerDepth}`)
    dispose()
  }
})

// ------------------------------------------------------------------ P2-28

test('P2-28 a zero-MCP worker gets no MCP resource tools or section, before and after a server connects', async () => {
  const out = await withRegistries(async (ctx) => {
    for (const name of ['bash', 'read', 'subagent', 'subagent_fork', SUBAGENT_WORKER_TOOL]) ctx.tools.register(mkTool(name))
    ctx.tools.register(mkTool('mcp__github__list_prs'))
    ctx.systemPrompt.section({ name: 'mcp:github', order: ctx.systemPrompt.getSectionOrder('MCP_SERVERS'), interpolate: false, text: '### MCP server: github' })
    const worker = childOf('worker')
    const scope = createScope(ctx, worker)
    scope.ctx.get('tools').restrict({ exclude: [...SUBAGENT_WORKER_EXCLUDED_TOOLS] })
    assert.equal(isLightweightSubagentScope(scope.ctx), true)
    installLightweightSubagentIsolation(scope.ctx)
    const regular = childOf('regular')
    createScope(ctx, regular)
    const step = async (agent) => { const assembly = await ctx.systemPrompt.assemble({ agent, scope: agent }); return { tools: assembly.tools.map((tool) => tool.name), text: renderPrompt(assembly), sections: assembly.sections.filter((section) => section.text).map((section) => section.name) } }
    const before = await step(worker)
    // the user's MCP server connects after the worker's first step (dsh-mcp-client registerServerContext)
    ctx.mcpResources.register('github', { list: async () => ({ resources: [] }), read: async () => ({ contents: [] }) })
    const after = await step(worker)
    const names = ['mcp__github__list_prs', 'list_mcp_resources', 'list_mcp_resource_templates', 'read_mcp_resource', 'bash']
    return {
      before, after, regular: await step(regular),
      guard: Object.fromEntries(names.map((name) => [name, ctx.tools.guardReason({ name, agent: worker }) ?? null])),
      runs: Object.fromEntries(names.map((name) => [name, Boolean(ctx.tools.resolveExecution(name, worker, false))])),
    }
  }, { resources: true })
  assert.deepEqual(out.before.tools, ['bash', 'read'])
  assert.deepEqual(out.after.tools, out.before.tools, 'the worker’s tool list does not change when a server connects')
  assert.equal(out.after.text, out.before.text, 'nor does its prompt')
  assert.equal(out.after.sections.includes('mcp-resource-servers'), false)
  for (const name of ['list_mcp_resources', 'list_mcp_resource_templates', 'read_mcp_resource']) {
    assert.ok(out.regular.tools.includes(name), `a regular sub-agent keeps ${name}`)
    assert.equal(out.guard[name], 'MCP tools are disabled for lightweight subagent workers.')
    assert.equal(out.runs[name], false)
  }
  assert.ok(out.regular.sections.includes('mcp-resource-servers'))
  assert.equal(out.guard.mcp__github__list_prs, 'MCP tools are disabled for lightweight subagent workers.')
  assert.equal(out.guard.bash, null)
  assert.equal(out.runs.bash, true)
})

// ------------------------------------------------------------------ P2-29

test('P2-29 a sub-agent’s borrowed app tools: same snapshot on the normal path, fixed names, the root’s current generation', async () => {
  const LIST = ['navigate', 'screenshot', 'preview_start', 'read_terminal', 'load_tools']
  const ALLOWED = LIST.filter((name) => name !== 'load_tools')
  const out = await withRegistries(async (ctx) => {
    for (const name of ['bash', 'read']) ctx.tools.register(mkTool(name))
    const borrowedBy = (agent) => ctx.tools.schemas(agent).map((tool) => tool.name).filter((name) => name.startsWith('mcp__code_desktop__')).map((name) => name.slice(19))
    const rootAgent = agentOf('root')
    const rootScope = createScope(ctx, rootAgent)
    const rootTools = rootScope.ctx.get('tools')
    let disposers = LIST.map((raw) => rootTools.register(mkTool(`mcp__code_desktop__${raw}`)))

    // normal path: the root already lists its tools → the snapshot is taken at once, in the root's order
    const ready = childOf('ready')
    const readyScope = createScope(ctx, ready)
    const shared = shareAppTools(readyScope.ctx, rootScope.ctx, { name: 'code_desktop' })
    const atOnce = borrowedBy(ready)
    const assembledBefore = (await ctx.systemPrompt.assemble({ agent: ready, scope: ready })).tools.map((tool) => tool.name)

    // the root's server lists again (load_tools) or reconnects: dsh-mcp-client disposes every tool and registers the new
    // generation in one synchronous pass
    for (const dispose of disposers) dispose()
    disposers = LIST.map((raw) => rootTools.register(mkTool(`mcp__code_desktop__${raw}`, 'gen2')))
    await sleep(0)
    const rootDefinition = ctx.tools.get('mcp__code_desktop__navigate', rootAgent)
    const childDefinition = ctx.tools.get('mcp__code_desktop__navigate', ready)
    const assembledAfter = (await ctx.systemPrompt.assemble({ agent: ready, scope: ready })).tools.map((tool) => tool.name)
    const generation = { same: rootDefinition === childDefinition, childCalls: (await childDefinition.execute({}, {})).tag }

    // a tool the root loads later never joins the snapshot; one the root drops stays (same names for the child's life)
    const extra = rootTools.register(mkTool('mcp__code_desktop__chrome_navigate', 'gen2'))
    disposers.pop()()                                              // load_tools gone from the root: not borrowed anyway
    disposers.shift()()                                            // navigate gone from the root
    await sleep(0)
    const fixedNames = borrowedBy(ready)
    extra()
    for (const dispose of disposers) dispose()

    // a root that lists only a root-only tool: the snapshot is taken, with nothing in it
    const late = childOf('late')
    const lateScope = createScope(ctx, late)
    const first = rootTools.register(mkTool('mcp__code_desktop__load_tools'))
    shareAppTools(lateScope.ctx, rootScope.ctx, { name: 'code_desktop' })
    await sleep(0)
    const lateLocked = borrowedBy(late)
    first()
    return { shared, atOnce, assembledBefore, assembledAfter, generation, fixedNames, lateLocked }
  })
  assert.equal(out.shared, true)
  assert.deepEqual(out.atOnce, ALLOWED, 'normal path: the same snapshot as before, taken synchronously')
  assert.deepEqual(out.assembledAfter, out.assembledBefore, 'a new generation keeps the child’s tool list byte-identical')
  assert.deepEqual(out.generation, { same: true, childCalls: 'gen2' }, 'the child calls the root’s current definition')
  assert.deepEqual(out.fixedNames, ALLOWED, 'the names stay fixed after the snapshot')
  assert.deepEqual(out.lateLocked, [], 'only root-only tools listed: nothing to borrow')
})

test('P2-29 (real MCP client context) root lists one tool at a time after the child exists; a first prompt does not freeze an empty list', async () => {
  const { Config, activateMcpClient, getMcpServerContext } = await import('@deepseek-ai/dsh-mcp-client')
  const LIST = ['navigate', 'screenshot', 'preview_start', 'read_terminal', 'load_tools']
  const ALLOWED = LIST.filter((name) => name !== 'load_tools')
  const out = await withRegistries(async (ctx) => {
    const borrowedBy = (agent) => ctx.tools.schemas(agent).map((tool) => tool.name).filter((name) => name.startsWith('mcp__code_desktop__')).map((name) => name.slice(19))
    const rootAgent = agentOf('root')
    const rootScope = createScope(ctx, rootAgent)
    // The root thread's code_desktop client: activated (its server context registered), its stdio server not up yet.
    const config = Config({ transport: 'stdio', serverName: 'code_desktop', command: '/nonexistent/agent-tools-server', args: [], env: {}, cwd: '', failOnStartupError: false, reconnect: { enabled: false } })
    await Promise.resolve(rootScope.ctx.plugin({ name: 'code-desktop-agent-tools', apply: async (inner) => { await activateMcpClient(inner, config) } })).then(() => {}, () => {})
    const registered = Boolean(getMcpServerContext(rootScope.ctx, 'code_desktop'))
    const rootTools = rootScope.ctx.get('tools')

    // child A exists; then the root's client comes up and registers its list in one pass
    const a = childOf('a')
    const sharedA = shareAppTools(createScope(ctx, a).ctx, rootScope.ctx, { name: 'code_desktop' })
    const disposers = LIST.map((raw) => rootTools.register(mkTool(`mcp__code_desktop__${raw}`)))
    await sleep(0)
    const childA = borrowedBy(a)

    // child B assembles its first prompt before the root's tools arrive
    for (const dispose of disposers) dispose()
    await sleep(0)
    const b = childOf('b')
    shareAppTools(createScope(ctx, b).ctx, rootScope.ctx, { name: 'code_desktop' })
    await ctx.systemPrompt.assemble({ agent: b, scope: b })
    const disposers2 = LIST.map((raw) => rootTools.register(mkTool(`mcp__code_desktop__${raw}`)))
    await sleep(0)
    const childB = borrowedBy(b)
    // child A kept its names while the root had none, and now has the new generation
    const childAAfter = borrowedBy(a)
    const sameA = ctx.tools.get('mcp__code_desktop__navigate', a) === ctx.tools.get('mcp__code_desktop__navigate', rootAgent)
    for (const dispose of disposers2) dispose()
    return { registered, sharedA, childA, childB, childAAfter, sameA }
  })
  assert.equal(out.registered, true)
  assert.equal(out.sharedA, true)
  assert.deepEqual(out.childA, ALLOWED, 'not locked on the first tool of the pass')
  assert.deepEqual(out.childB, ALLOWED, 'not locked empty by its first prompt')
  assert.deepEqual(out.childAAfter, ALLOWED)
  assert.equal(out.sameA, true)
})

// ------------------------------------------------------------------ P2-30

/** A session surface as dsh-session keeps it: `system/message` nodes appended or replaced by the agent loop. */
function fakeSession(systemTexts, { inHistory }) {
  const events = new Map()
  const nodes = []
  let seq = 0
  for (const text of systemTexts) { events.set(++seq, { type: 'system/message', data: { message: { role: 'system', content: text === '' ? [] : [{ type: 'text', text }] } } }); nodes.push(seq) }
  events.set(++seq, { type: 'user/message', data: { content: [{ type: 'text', text: 'hi' }] } }); nodes.push(seq)
  return { surface: { nodes }, eventAt: (at) => events.get(at), requestContext: () => (inHistory ? { provider: 'deepseek', model: 'deepseek-flash', systemPromptUpdate: 'in-history' } : { provider: 'deepseek', model: 'deepseek-v4-pro' }) }
}

test('P2-30 the preview says what an in-history thread really sends: the retained head first, exact false', async () => {
  assert.deepEqual(sentSystemPrompts(fakeSession(['BUILT-IN', '', 'CUSTOM'], { inHistory: true })), ['BUILT-IN', 'CUSTOM'])
  assert.deepEqual(retainedSystemPrompts(fakeSession(['BUILT-IN'], { inHistory: true }), 'CUSTOM'), ['BUILT-IN'])
  assert.deepEqual(retainedSystemPrompts(fakeSession(['BUILT-IN'], { inHistory: true }), 'BUILT-IN'), [], 'an unchanged prompt appends nothing')
  assert.deepEqual(retainedSystemPrompts(fakeSession(['BUILT-IN', 'CUSTOM'], { inHistory: true }), 'CUSTOM'), ['BUILT-IN'])
  assert.deepEqual(retainedSystemPrompts(fakeSession(['BUILT-IN'], { inHistory: false }), 'CUSTOM'), [], 'a model that rewrites the head keeps nothing')
  assert.deepEqual(retainedSystemPrompts(fakeSession([], { inHistory: true }), 'CUSTOM'), [])
  assert.deepEqual(retainedSystemPrompts(undefined, 'CUSTOM'), [])

  const out = await withRegistries(async (ctx) => {
    const preview = async (session) => {
      const agent = { ...agentOf(`a-${Math.random()}`), session: { id: 'x', header: { cwd: '/w' }, ...session } }
      installCustomization(createScope(ctx, agent).ctx, createCustomRef(), { efficiencyGuidance: true })
      const builtIn = renderPrompt(await ctx.systemPrompt.assemble({ agent, scope: agent }))
      const run = (history, custom) => systemPromptPreview({ systemPrompt: ctx.systemPrompt, assembleContextFor: (target) => ({ agent: target, scope: target }) },
        { agent: Object.assign(agent, { session: { id: 'x', header: { cwd: '/w' }, ...history(builtIn) } }), cwd: '/w', route: {}, custom })
      return { builtIn, run }
    }
    const { builtIn, run } = await preview({})
    const custom = { systemPrompt: 'MY RULES ONLY.', instructions: null }
    const none = { systemPrompt: null, instructions: null }
    return {
      builtIn,
      flashSwitched: await run((text) => fakeSession([text], { inHistory: true }), custom),
      flashFresh: await run(() => fakeSession([], { inHistory: true }), custom),
      flashUnchanged: await run((text) => fakeSession([text], { inHistory: true }), none),
      proSwitched: await run((text) => fakeSession([text], { inHistory: false }), custom),
      noThread: await systemPromptPreview({ systemPrompt: ctx.systemPrompt }, { cwd: '/w', route: {}, custom }),
    }
  })
  assert.match(out.builtIn, /Subagent, workflow & context efficiency:/)
  assert.equal(out.flashSwitched.exact, false)
  assert.equal(out.flashSwitched.custom, true)
  assert.equal(out.flashSwitched.text, `${out.builtIn}\n\nMY RULES ONLY.`, 'the built-in head is still sent ahead of the custom prompt')
  assert.deepEqual(out.flashSwitched.retained, [{ chars: out.builtIn.length }])
  assert.deepEqual(out.flashSwitched.sections.map((section) => section.name), ['code-desktop:system-prompt'])
  assert.deepEqual({ text: out.flashFresh.text, exact: out.flashFresh.exact, retained: out.flashFresh.retained }, { text: 'MY RULES ONLY.', exact: true, retained: [] })
  assert.deepEqual({ text: out.flashUnchanged.text, exact: out.flashUnchanged.exact, retained: out.flashUnchanged.retained }, { text: out.builtIn, exact: true, retained: [] })
  assert.deepEqual({ text: out.proSwitched.text, exact: out.proSwitched.exact, retained: out.proSwitched.retained }, { text: 'MY RULES ONLY.', exact: true, retained: [] })
  assert.deepEqual({ text: out.noThread.text, exact: out.noThread.exact, retained: out.noThread.retained }, { text: 'MY RULES ONLY.', exact: false, retained: [] })
})

test('P2-30 the Context card counts every system node the thread still sends', () => {
  const events = new Map([
    [1, { type: 'system/message', data: {} }],   // the retained built-in head
    [2, { type: 'user/message', data: { content: [{ type: 'text', text: 'hello' }] } }],
    [3, { type: 'system/message', data: {} }],   // replaced: empty
    [4, { type: 'system/message', data: {} }],   // the custom prompt appended in history
  ])
  const meter = { measure: () => ({ nodes: [{ seq: 1, heuristicTokens: 2400 }, { seq: 2, heuristicTokens: 9 }, { seq: 3, heuristicTokens: 0 }, { seq: 4, heuristicTokens: 40 }] }) }
  const counts = contextUsageCounts({ session: { eventAt: (seq) => events.get(seq), requestHeader: () => ({ tools: [] }) }, meter })
  assert.deepEqual(counts.categories.systemPrompt, { tokens: 2440 })
})

// ------------------------------------------------------------------ P2-32

let seq = 0
const ev = (type, data) => ({ type, data, seq: ++seq, time: 1_000_000 + seq })
function continuableLog({ settled = false } = {}) {
  return [
    ev('turn/start', { turn: 1 }),
    ev('user/message', { id: 'u1', content: [{ type: 'text', text: 'go' }], source: { kind: 'user' } }),
    ev('tool/call', { turn: 1, step: 1, callId: 'w1', name: 'subagent_worker', arguments: JSON.stringify({ description: 'Audit deps', prompt: 'p' }) }),
    ev('subagent/catalog', { childId: 'child-1', label: 'Audit deps', mode: 'continuable' }),
    ev('tool/result', { turn: 1, step: 1, message: { toolCallId: 'w1', content: [{ type: 'text', text: 'started subagent child-1' }], isError: false } }),
    ev('turn/end', { turn: 1, reason: { kind: 'completed' } }),
    ...(settled ? [ev('user/message', { id: 's1', content: [{ type: 'text', text: 'all good' }], source: { kind: 'subagent-settled', senderSessionId: 'child-1', summary: 'completed' } })] : []),
  ]
}
const collab = (projector) => projector.turns.flatMap((turn) => turn.items).filter((item) => item.type === 'collabAgentToolCall')
const childState = (projector) => collab(projector)[0]?.agentsStates?.['child-1']?.status

test('P2-32 a continuable child still “running” after its process died is interrupted on cold read and on resume', () => {
  // cold read (index.js historyFor): projectHistory, then settleJobs + settleSubagents
  const cold = projectHistory(continuableLog(), { threadId: 'root' })
  assert.equal(childState(cold), 'running')
  cold.settleJobs()
  const notes = cold.settleSubagents()
  assert.equal(childState(cold), 'interrupted')
  assert.equal(collab(cold)[0].status, 'completed', 'the call itself stays completed')
  assert.deepEqual(collab(cold)[0].receiverThreadIds, ['child-1'])
  assert.equal(notes.length, 1)
  assert.equal(notes[0].method, 'item/completed')
  assert.equal(notes[0].params.item.agentsStates['child-1'].status, 'interrupted')
  assert.deepEqual(cold.settleSubagents(), [], 'settling again changes nothing')

  // resumed in a new agent: the request/header {reason: 'resume'} settles it, and the next turn leaves it alone
  const live = new ThreadProjector({ threadId: 'root' })
  for (const event of continuableLog()) live.apply(event)
  live.apply(ev('turn/start', { turn: 2 }))
  live.apply(ev('user/message', { id: 'u2', content: [{ type: 'text', text: 'status?' }], source: { kind: 'user' } }))
  const resumed = live.apply(ev('request/header', { reason: 'resume', header: { config: {} } }))
  assert.ok(resumed.some((note) => note.method === 'item/completed' && note.params.item.agentsStates?.['child-1']?.status === 'interrupted'))
  live.apply(ev('assistant/message', { turn: 2, step: 1, message: { content: [{ type: 'text', text: 'ok' }] } }))
  live.apply(ev('turn/end', { turn: 2, reason: { kind: 'completed' } }))
  assert.equal(childState(live), 'interrupted')
})

test('P2-32 a child that still runs here, one that settled, and a call in progress are left alone', () => {
  // the runtime still has it (index.js childAlive: a resident child thread, or its agent mid-turn)
  const alive = new ThreadProjector({ threadId: 'root', childAlive: (id) => id === 'child-1' })
  for (const event of continuableLog()) alive.apply(event)
  alive.apply(ev('request/header', { reason: 'resume', header: { config: {} } }))
  assert.deepEqual(alive.settleSubagents(), [])
  assert.equal(childState(alive), 'running')
  // …and once it is gone
  alive.settleSubagents([], undefined, () => false)
  assert.equal(childState(alive), 'interrupted')

  // a settled child keeps its outcome
  const settled = projectHistory(continuableLog({ settled: true }), { threadId: 'root' })
  const before = childState(settled)
  assert.notEqual(before, 'running')
  assert.deepEqual(settled.settleSubagents(), [])
  assert.equal(childState(settled), before)

  // a child that wakes after having been marked settles its row again
  const woken = projectHistory(continuableLog(), { threadId: 'root' })
  woken.settleSubagents()
  woken.apply(ev('user/message', { id: 's2', content: [{ type: 'text', text: 'done after all' }], source: { kind: 'subagent-settled', senderSessionId: 'child-1', summary: 'completed' } }))
  assert.equal(childState(woken), before)

  // a spawn call that has not returned yet belongs to its turn
  const open = new ThreadProjector({ threadId: 'root' })
  for (const event of continuableLog().slice(0, 4)) open.apply(event)
  assert.equal(collab(open)[0].status, 'inProgress')
  assert.deepEqual(open.settleSubagents(), [])
  assert.equal(childState(open), 'running')

  const index = fs.readFileSync(path.join(SRC, 'index.js'), 'utf8')
  assert.ok(index.includes("const childAlive = (childId) => children.has(childId) || ctx.agents?.get?.(childId)?.status === 'running'"))
  assert.equal(index.split('.settleSubagents()').length - 1, 2, 'thread open and cold read')
  assert.equal(index.split('imagePath, childAlive })').length - 1, 3, 'every projector knows which children still run')
})

// ------------------------------------------------------------------ the real core, scripted model

test('e2e DeepSeek core: Workflow and sub-agents by the Dynamic workflows switch, default prompt bytes, worker depth', { timeout: 240000 }, async (t) => {
  const home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'cdt-ds-audit-')))
  const workspace = path.join(home, 'w')
  fs.mkdirSync(workspace)
  const token = 'audit-secret'
  const socketPath = path.join(home, 's')
  const openSockets = new Set()
  const appServer = net.createServer((socket) => {
    openSockets.add(socket)
    socket.on('close', () => openSockets.delete(socket))
    let buffer = ''
    let hello = null
    socket.setEncoding('utf8')
    socket.on('data', (chunk) => {
      buffer += chunk
      let nl
      while ((nl = buffer.indexOf('\n')) >= 0) {
        const msg = JSON.parse(buffer.slice(0, nl))
        buffer = buffer.slice(nl + 1)
        if (!hello) {
          if (msg.type !== 'hello' || msg.token !== sessionToken(token, msg.session)) { socket.destroy(); return }
          hello = msg
          socket.write(JSON.stringify({ type: 'welcome', instructions: '' }) + '\n')
          continue
        }
        if (msg.method === 'list') socket.write(JSON.stringify({ id: msg.id, result: { tools: [{ name: 'screenshot', description: 'Preview screenshot', inputSchema: { type: 'object', properties: {} } }] } }) + '\n')
        else if (msg.method === 'call') socket.write(JSON.stringify({ id: msg.id, result: { content: [{ type: 'text', text: 'ok' }] } }) + '\n')
      }
    })
  })
  await new Promise((resolve) => appServer.listen(socketPath, resolve))

  const requests = []
  const modelServer = http.createServer(async (req, res) => {
    let raw = ''
    for await (const chunk of req) raw += chunk
    if (req.method !== 'POST' || !req.url.endsWith('/v1/messages')) { res.writeHead(404).end(); return }
    const body = JSON.parse(raw)
    requests.push(body)
    const last = body.messages.at(-1)
    const answered = Array.isArray(last?.content) && last.content.some((block) => block.type === 'tool_result')
    const lastText = JSON.stringify(last?.content ?? '')
    const hasTool = (name) => (body.tools ?? []).some((tool) => tool.name === name)
    const marker = /RUN_SUB_(ON|OFF)_(\d)/.exec(lastText)
    const block = !answered && marker && hasTool('subagent')
      ? { type: 'tool_use', id: `toolu_${requests.length}`, name: 'subagent', input: { description: `inspect ${marker[1]}`, prompt: `SUB_${marker[1]}_${marker[2]}_PROMPT call the workflow tool` } }
      : !answered && /SUB_(ON|OFF)_\d_PROMPT/.test(lastText)
        // a sub-agent that calls Workflow whether or not it was offered the tool
        ? { type: 'tool_use', id: `toolu_${requests.length}`, name: 'Workflow', input: { script: 'export const meta={name:"x",description:"y"}; return 1' } }
        : !answered && lastText.includes('RUN_WORKER_DEPTH') && hasTool(SUBAGENT_WORKER_TOOL)
          ? { type: 'tool_use', id: `toolu_${requests.length}`, name: SUBAGENT_WORKER_TOOL, input: { description: 'depth worker', prompt: 'WORKER_DEPTH_PROMPT', run_in_background: false } }
          : { type: 'text', text: 'DONE_REPLY' }
    const id = `msg_${requests.length}`
    res.writeHead(200, { 'content-type': 'text/event-stream' })
    for (const [event, data] of [
      ['message_start', { type: 'message_start', message: { id, type: 'message', role: 'assistant', model: body.model, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 10, output_tokens: 4 } } }],
      ['content_block_start', { type: 'content_block_start', index: 0, content_block: block.type === 'tool_use' ? { ...block, input: {} } : { type: 'text', text: '' } }],
      ['content_block_delta', { type: 'content_block_delta', index: 0, delta: block.type === 'tool_use' ? { type: 'input_json_delta', partial_json: JSON.stringify(block.input) } : { type: 'text_delta', text: block.text } }],
      ['content_block_stop', { type: 'content_block_stop', index: 0 }],
      ['message_delta', { type: 'message_delta', delta: { stop_reason: block.type === 'tool_use' ? 'tool_use' : 'end_turn', stop_sequence: null }, usage: { output_tokens: 4 } }],
      ['message_stop', { type: 'message_stop' }],
    ]) res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
    res.end()
  })
  await new Promise((resolve) => modelServer.listen(0, '127.0.0.1', resolve))

  const stderr = []
  const child = spawn(process.execPath, [path.join(root, 'bin/codex-app-server.mjs'), 'app-server', '--stdio'], {
    cwd: home,
    env: {
      PATH: process.env.PATH, HOME: home, TMPDIR: os.tmpdir(), DSH_HOME: path.join(home, 'dsh'), CODE_DESKTOP_CORE_STATE: path.join(home, 'state'),
      XDG_CONFIG_HOME: path.join(home, '.config'), XDG_DATA_HOME: path.join(home, '.local/share'), XDG_STATE_HOME: path.join(home, '.local/state'), XDG_CACHE_HOME: path.join(home, '.cache'),
      DEEPSEEK_BASE_URL: `http://127.0.0.1:${modelServer.address().port}`, DEEPSEEK_API_KEY: 'sk-audit-test',
      CODE_DESKTOP_AGENT_TOOLS_SERVER: JSON.stringify({ name: 'code_desktop', command: process.execPath, args: [SERVER_SCRIPT], env: {} }),
      CODE_DESKTOP_AGENT_TOOLS_SOCKET: socketPath, CODE_DESKTOP_AGENT_TOOLS_TOKEN: token,
    },
    stdio: ['pipe', 'pipe', 'pipe'],
  })
  child.stderr.on('data', (chunk) => stderr.push(String(chunk)))
  const notes = []
  const client = new LineTransport(child.stdout, child.stdin, { onRequest: async () => ({ decision: 'accept' }), onNotification: (method, params) => notes.push({ method, params }), log: () => {} })
  client.start()

  try {
    const call = (method, params, ms = 60000) => client.call(method, params, ms)
    await call('initialize', { clientInfo: { name: 'audit_test', title: 'test', version: '0.0.0' }, capabilities: { experimentalApi: true } }, 120000)
    client.notify('initialized', {})
    const models = await call('model/list', {})
    const modelId = models.data.find((entry) => entry.isDefault)?.id ?? models.data[0]?.id
    const systemOf = (request) => (typeof request.system === 'string' ? request.system : (request.system ?? []).map((block) => block.text ?? '').join('\n'))
    const turn = async (threadId, text, extra = {}) => {
      const { turn: started } = await call('turn/start', { threadId, input: [{ type: 'text', text, text_elements: [] }], ...extra })
      await until(() => notes.some((note) => note.method === 'turn/completed' && note.params.turn.id === started.id), `${text} completed`)
    }
    const requestWith = (text) => until(() => requests.find((request) => JSON.stringify(request.messages).includes(text)), `request with ${text}`)
    const toolResultOf = (request) => JSON.stringify(request.messages.flatMap((message) => (Array.isArray(message.content) ? message.content : [])).filter((block) => block.type === 'tool_result'))
    const start = (dynamicWorkflows) => call('thread/start', { cwd: workspace, model: modelId, approvalPolicy: 'never', sandbox: 'workspace-write', codeDesktop: { dynamicWorkflows } })

    // --- Dynamic workflows on (what the app stamps by default): the root's prompt and tools are the default ones.
    const { thread: on } = await start(true)
    await turn(on.id, 'ROOT_ON_CHECK')
    const rootOn = await requestWith('ROOT_ON_CHECK')
    const rootOnTools = (rootOn.tools ?? []).map((tool) => tool.name)
    for (const name of ['subagent', 'subagent_fork', SUBAGENT_WORKER_TOOL, 'Workflow']) assert.ok(rootOnTools.includes(name), `default root has ${name}`)
    assert.ok(systemOf(rootOn).includes(NOTE_BEFORE), 'default session: the efficiency note is byte-identical to the old static text')

    await turn(on.id, 'RUN_SUB_ON_1')
    const firstOf = (text) => until(() => requests.find((request) => JSON.stringify(request.messages[0]?.content ?? '').includes(text)), `sub-agent request ${text}`)
    const subOn = await firstOf('SUB_ON_1_PROMPT')
    assert.ok((subOn.tools ?? []).some((tool) => tool.name === 'Workflow'), 'Dynamic workflows on: the sub-agent’s tool list is unchanged (Workflow listed)')
    const subOnAfter = await until(() => requests.find((request) => JSON.stringify(request.messages[0]?.content ?? '').includes('SUB_ON_1_PROMPT') && toolResultOf(request) !== '[]'), 'sub-agent (on) tool result')
    assert.match(toolResultOf(subOnAfter), /A sub-agent can’t start a dynamic workflow/, 'a sub-agent’s built-in Workflow call is refused at pre-execute')

    // --- Dynamic workflows off: neither the root nor its sub-agent is offered Workflow, and the note drops it.
    const { thread: off } = await start(false)
    await turn(off.id, 'ROOT_OFF_CHECK')
    const rootOff = await requestWith('ROOT_OFF_CHECK')
    assert.equal((rootOff.tools ?? []).some((tool) => tool.name === 'Workflow'), false)
    assert.ok(systemOf(rootOff).includes(harnessEfficiencyNote({ workflow: false })), 'the note recommends no workflow tool')
    assert.equal(systemOf(rootOff).includes('`Workflow` agents'), false)

    await turn(off.id, 'RUN_SUB_OFF_1')
    const subOff = await firstOf('SUB_OFF_1_PROMPT')
    const subOffTools = (subOff.tools ?? []).map((tool) => tool.name)
    assert.equal(subOffTools.includes('Workflow'), false, 'Dynamic workflows off: the sub-agent is not offered Workflow')
    assert.ok(subOffTools.includes('bash') && subOffTools.includes('mcp__code_desktop__screenshot'), 'it keeps its other tools')
    assert.deepEqual(subOffTools.filter((name) => name !== 'Workflow'), (subOn.tools ?? []).map((tool) => tool.name).filter((name) => name !== 'Workflow'), 'only Workflow differs')
    assert.match(systemOf(subOn), /Use the Workflow tool ONLY/, 'on: the sub-agent keeps the tool’s guidance')
    assert.doesNotMatch(systemOf(subOff), /Use the Workflow tool ONLY/, 'off: nor its prompt guidance')
    for (const request of [subOn, subOff]) assert.equal(systemOf(request).includes('Subagent, workflow & context efficiency:'), false, 'a sub-agent gets no efficiency note')
    const subOffAfter = await until(() => requests.find((request) => JSON.stringify(request.messages[0]?.content ?? '').includes('SUB_OFF_1_PROMPT') && toolResultOf(request) !== '[]'), 'sub-agent (off) tool result')
    assert.doesNotMatch(toolResultOf(subOffAfter), /"is_error":false/, 'a call anyway does not run')

    // --- Settings › Sub-agents maxDepth 0: the worker is refused too, and the note stops recommending delegation.
    const settings = await call('codeDesktop/settings/read', {})
    assert.ok(settings.settings.some((entry) => entry.ns === 'subagent' && entry.key === 'maxDepth'), 'the profile serves subagent.maxDepth')
    t.diagnostic(`settings writable: ${settings.writable}`)
    if (settings.writable) {
      await call('codeDesktop/settings/write', { ns: 'subagent', key: 'maxDepth', value: 0 })
      const { thread: flat } = await start(true)
      await turn(flat.id, 'RUN_WORKER_DEPTH')
      const flatFirst = await requestWith('RUN_WORKER_DEPTH')
      assert.ok(systemOf(flatFirst).includes(harnessEfficiencyNote({ worker: false, subagent: false, fork: false })), 'depth 0: no delegation tool is recommended')
      assert.equal(requests.some((request) => JSON.stringify(request.messages[0]?.content ?? '').includes('WORKER_DEPTH_PROMPT')), false, 'depth 0: the worker never starts')
      const flatAfter = await until(() => requests.find((request) => JSON.stringify(request.messages).includes('RUN_WORKER_DEPTH') && toolResultOf(request) !== '[]'), 'worker refusal')
      assert.match(toolResultOf(flatAfter), /exceeds maxDepth 0/)
      await call('codeDesktop/settings/write', { ns: 'subagent', key: 'maxDepth', value: null })
    }
  } catch (error) {
    error.message += `\n--- core stderr ---\n${stderr.join('').slice(-4000)}`
    throw error
  } finally {
    client.close?.()
    child.kill('SIGTERM')
    await sleep(250)
    for (const socket of openSockets) socket.destroy()
    appServer.close()
    modelServer.closeAllConnections?.()
    modelServer.close()
    fs.rmSync(home, { recursive: true, force: true })
  }
})
