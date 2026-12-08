// Audit 2026-12-08 backport for 0.1 DeepSeek Harness (P2-26, P2-30, P2-32):
// in-process checks on the real registries (cordis, dsh-tools, dsh-system-prompt, dsh-scope)
// and the real bridge modules (index.js, projection.js, system-prompt.js).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { Context } from '@deepseek-ai/cordis'
import SystemPrompt, { renderPrompt } from '@deepseek-ai/dsh-system-prompt'
import Tools, { defineTool } from '@deepseek-ai/dsh-tools'
import { createScope } from '@deepseek-ai/dsh-scope'
import {
  retainedSystemPrompts, sentSystemPrompts, systemPromptPreview,
} from '../packages/codex-app-server/src/system-prompt.js'
import { createCustomRef, installCustomization } from '../packages/codex-app-server/src/customization.js'
import { hideWorkflowTool } from '../packages/codex-app-server/src/structured.js'
import { isWorkflowTool } from '../packages/codex-app-server/src/workflows.js'
import { isToolDenied } from '../packages/codex-app-server/src/tool-gate.js'
import { childDecision, rootThreadFor } from '../packages/codex-app-server/src/approval.js'
import { ThreadProjector, projectHistory } from '../packages/codex-app-server/src/projection.js'

const root = path.resolve(import.meta.dirname, '..')
const SRC = path.join(root, 'packages/codex-app-server/src')

const mkTool = (name, tag = 'ok', description = name) => defineTool({
  name, description, parameters: {}, execute: async () => ({ tag }),
  output: { schema: { type: 'json' }, render: () => [{ type: 'text', text: tag }] },
})

/** Runs `body(ctx)` inside a context with the real system-prompt and tools registries. */
async function withRegistries(body) {
  const rootCtx = new Context()
  await rootCtx.plugin(SystemPrompt, { includeHarnessIdentity: false, personaPrefix: 'Root persona.', personaSuffix: 'End.' })
  await rootCtx.plugin(Tools)
  return new Promise((resolve, reject) => rootCtx.plugin({
    inject: ['systemPrompt', 'tools'],
    apply: async (ctx) => { try { resolve(await body(ctx)) } catch (error) { reject(error) } },
  }))
}

const agentOf = (id, header = {}) => ({ options: {}, session: { id, header: { cwd: '/w', ...header } } })
const childOf = (id, parentSession = 'root') => agentOf(id, { origin: 'subagent', parentSession, delegationDepth: 1 })

// ------------------------------------------------------------------ P2-26

test('P2-26 a sub-agent of a root with Dynamic workflows off gets neither the Workflow tool nor its guidance', async () => {
  const index = fs.readFileSync(path.join(SRC, 'index.js'), 'utf8')
  const createdMatches = [...index.matchAll(/ctx\.on\('agent\/created',\s*\(\{\s*agent\s*\}\)\s*=>\s*\{[\s\S]*?\n  \}\)/g)]
  const gateBlock = createdMatches.find((m) => m[0].includes('hideWorkflowTool') && m[0].includes('workflowGate'))?.[0]
  assert.ok(gateBlock, 'index.js registers an agent/created workflow-gate listener')
  const declStart = index.lastIndexOf('const ', index.lastIndexOf('\n', index.indexOf(gateBlock)))
  const gateSnippet = index.slice(declStart, index.indexOf(gateBlock) + gateBlock.length)

  const out = await withRegistries(async (ctx) => {
    for (const name of ['bash', 'read', 'subagent', 'subagent_fork', 'Workflow']) ctx.tools.register(mkTool(name))
    ctx.systemPrompt.section({ name: 'tool:Workflow', order: ctx.systemPrompt.getSectionOrder('TOOL_WORKFLOW'), text: 'Use the Workflow tool ONLY when the user explicitly asks for a workflow.' })
    const names = (agent) => ctx.tools.schemas(agent).map((tool) => tool.name)
    const prompt = async (agent) => renderPrompt(await ctx.systemPrompt.assemble({ agent, scope: agent }))

    const rootOn = agentOf('root-on')
    createScope(ctx, rootOn)
    const rootOff = agentOf('root-off')
    const rootOffScope = createScope(ctx, rootOff)
    const workflowGate = hideWorkflowTool(rootOffScope.ctx)
    const threads = new Map([
      ['root-on', { id: 'root-on', workflowGate: null }],
      ['root-off', { id: 'root-off', workflowGate }],
    ])

    let onAgentCreated
    new Function('ctx', 'rootThreadFor', 'threads', 'headerOf', 'hideWorkflowTool', 'logger', 'errorChain', gateSnippet)(
      { on: (_event, fn) => { onAgentCreated = fn } },
      rootThreadFor,
      threads,
      () => undefined,
      hideWorkflowTool,
      { warn: () => {} },
      (e) => String(e),
    )

    const on = childOf('sub-on', 'root-on')
    on.ctx = createScope(ctx, on).ctx
    onAgentCreated({ agent: on })

    const off = childOf('sub-off', 'root-off')
    off.ctx = createScope(ctx, off).ctx
    onAgentCreated({ agent: off })

    return {
      on: names(on),
      off: names(off),
      onPrompt: await prompt(on),
      offPrompt: await prompt(off),
      offRuns: Boolean(ctx.tools.resolveExecution('Workflow', off, false)),
    }
  })

  assert.ok(out.on.includes('Workflow'), 'Dynamic workflows on: what a sub-agent is sent is unchanged')
  assert.match(out.onPrompt, /Workflow tool ONLY/)
  assert.deepEqual(out.off, ['bash', 'read', 'subagent', 'subagent_fork'])
  assert.doesNotMatch(out.offPrompt, /Workflow tool ONLY/)
  assert.equal(out.offRuns, false)

  // Verify the real tools/pre-execute hook refuses built-in Workflow, its aliases, and code_desktop Workflow for sub-agents
  const preStart = index.indexOf("ctx.on('tools/pre-execute'")
  const preEnd = index.indexOf('\n  })\n', preStart) + 5
  let preExecute
  new Function(
    'ctx', 'byAgent', 'rootThreadFor', 'threads', 'headerOf', 'isToolDenied', 'isWorkflowTool', 'childDecision', 'askChild', 'acceptsEdit', 'parseArguments', 'askWorkflow', 'preExecuteDecision',
    index.slice(preStart, preEnd),
  )(
    { on: (_name, fn) => { preExecute = fn } },
    () => undefined,
    rootThreadFor,
    new Map([['root-on', { id: 'root-on', permission: { approvalPolicy: 'on-request', sandbox: 'workspace-write', mode: 'auto', extraRoots: [] }, tools: { current: null }, cwd: '/w' }]]),
    () => undefined,
    isToolDenied,
    isWorkflowTool,
    childDecision,
    async () => ({ kind: 'ask' }),
    async () => false,
    (x) => x,
    async () => ({ kind: 'ask' }),
    async () => 'next',
  )
  const subAgent = childOf('sub-exec', 'root-on')
  for (const name of ['Workflow', 'RunWorkflow', 'workflow', 'mcp__code_desktop__Workflow']) {
    const decision = await preExecute({ agent: subAgent, name, arguments: '{}', callId: `c-${name}` }, () => Promise.resolve(undefined))
    assert.equal(decision?.kind, 'deny', `sub-agent pre-execute denies ${name}`)
    assert.match(decision?.reason ?? '', /A sub-agent can’t start a dynamic workflow/)
  }
  const allowed = await preExecute({ agent: subAgent, name: 'read', arguments: '{}', callId: 'c-read' }, () => Promise.resolve(undefined))
  assert.equal(allowed, undefined, 'non-workflow sub-agent tool passes through')

  assert.ok(index.includes("if (!thread && (exec.name === 'mcp__code_desktop__Workflow' || isWorkflowTool(exec.name))) return Promise.resolve({ kind: 'deny'"))
  assert.ok(index.includes('if (rootThreadFor(agent, threads, headerOf)?.workflowGate) hideWorkflowTool(agent.ctx)'))
})

// ------------------------------------------------------------------ P2-30

/** A session surface as dsh-session keeps it: `system/message` nodes appended or replaced by the agent loop. */
function fakeSession(systemTexts, { inHistory }) {
  const events = new Map()
  const nodes = []
  let seq = 0
  for (const text of systemTexts) {
    events.set(++seq, { type: 'system/message', data: { message: { role: 'system', content: text === '' ? [] : [{ type: 'text', text }] } } })
    nodes.push(seq)
  }
  events.set(++seq, { type: 'user/message', data: { content: [{ type: 'text', text: 'hi' }] } })
  nodes.push(seq)
  return {
    surface: { nodes },
    eventAt: (at) => events.get(at),
    requestContext: () => (inHistory
      ? { provider: 'deepseek', model: 'deepseek-flash', systemPromptUpdate: 'in-history' }
      : { provider: 'deepseek', model: 'deepseek-v4-pro' }),
  }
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
    const agent = { ...agentOf('a-preview'), session: { id: 'x', header: { cwd: '/w' } } }
    installCustomization(createScope(ctx, agent).ctx, createCustomRef(), { catalog: undefined })
    const builtIn = renderPrompt(await ctx.systemPrompt.assemble({ agent, scope: agent }))
    const run = (history, custom) => systemPromptPreview(
      { systemPrompt: ctx.systemPrompt, assembleContextFor: (target) => ({ agent: target, scope: target }) },
      { agent: Object.assign(agent, { session: { id: 'x', header: { cwd: '/w' }, ...history(builtIn) } }), cwd: '/w', route: {}, custom },
    )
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

// ------------------------------------------------------------------ P2-32

let seq = 0
const ev = (type, data) => ({ type, data, seq: ++seq, time: 1_000_000 + seq })
function continuableLog({ settled = false } = {}) {
  return [
    ev('turn/start', { turn: 1 }),
    ev('user/message', { id: 'u1', content: [{ type: 'text', text: 'go' }], source: { kind: 'user' } }),
    ev('tool/call', { turn: 1, step: 1, callId: 'w1', name: 'subagent', arguments: JSON.stringify({ description: 'Audit deps', prompt: 'p' }) }),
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
