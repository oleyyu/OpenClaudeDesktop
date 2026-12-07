import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import http from 'node:http'
import net from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { Context } from '@deepseek-ai/cordis'
import SystemPrompt, { renderPrompt } from '@deepseek-ai/dsh-system-prompt'
import Tools, { defineTool } from '@deepseek-ai/dsh-tools'
import { createScope } from '@deepseek-ai/dsh-scope'
import { LineTransport } from '../packages/acp-bridge/src/transport.js'
import {
  SIDE_QUESTION_CHUNK_SIZE as ACP_CHUNK_SIZE,
  SIDE_QUESTION_MAX_CONTEXT as ACP_MAX_CONTEXT,
  SIDE_QUESTION_PROMPT_PREFIX,
  sessionTranscript as acpSessionTranscript,
  sideQuestionPrompt as acpSideQuestionPrompt,
  sideQuestionSuffixBytes,
} from '../packages/acp-bridge/src/side-question.js'
import {
  SIDE_QUESTION_CHUNK_SIZE as DSH_CHUNK_SIZE,
  SIDE_QUESTION_MAX_CONTEXT as DSH_MAX_CONTEXT,
  runSideQuestion,
  sessionTranscript as dshSessionTranscript,
  sideQuestionMessages,
  sideQuestionPrompt as dshSideQuestionPrompt,
} from '../packages/codex-app-server/src/side-question.js'
import {
  SUBAGENT_DENIED_APP_TOOL_NAMES,
  SUBAGENT_TURN_TOOLS,
  boundedReady,
  installAppTools,
  isSubagentAllowedAppTool,
  isWorkflowMemberScope,
  markWorkflowMemberScope,
  sessionToken,
  shareAppTools,
} from '../packages/codex-app-server/src/app-tools.js'
import { createCustomRef, installCustomization } from '../packages/codex-app-server/src/customization.js'
import { installSubagentSystemPrompt, orderAssemblyTools } from '../packages/codex-app-server/src/system-prompt.js'
import { createWorkflowExecutions } from '../packages/codex-app-server/src/workflow-execution.js'

const root = path.resolve(import.meta.dirname, '..')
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

// ---------------------------------------------------------------------------
// Rank 5: Prefix-first /btw layout, single trailing question, maxBytes safety,
//         16 KB step-aligned head eviction, and multi-turn message caching
// ---------------------------------------------------------------------------

test('Rank 5 (acp-bridge): <session_transcript> leads at offset 0, question appears once at tail, and maxBytes never clips the trailing question', () => {
  const transcript = 'User: Inspect src/auth.js\n\nAssistant: Validated JWT expiry.'
  const history = [{ question: 'Which file?', answer: 'src/auth.js' }]
  const question1 = 'What did it validate?'
  const question2 = 'Any edge cases?'

  const p1 = acpSideQuestionPrompt({ transcript, history, question: question1 })
  const p2 = acpSideQuestionPrompt({ transcript, history, question: question2 })

  assert.ok(p1.startsWith('<session_transcript>\n'), 'transcript starts at byte 0')
  assert.ok(p1.endsWith(`${SIDE_QUESTION_PROMPT_PREFIX}${question1}`), 'question placed at tail')
  assert.equal(p1.split(question1).length - 1, 1, 'question is not duplicated')

  // Shared KV-cache prefix across consecutive /btw calls with different questions:
  const sharedPrefix = `<session_transcript>\n${transcript}\n</session_transcript>\n\n<earlier_side_questions>\nQ: Which file?\nA: src/auth.js\n</earlier_side_questions>\n\n${SIDE_QUESTION_PROMPT_PREFIX}`
  assert.ok(p1.startsWith(sharedPrefix))
  assert.ok(p2.startsWith(sharedPrefix))

  // Exact UTF-8 suffix reservation under tight maxBytes with multi-byte CJK + emoji question:
  const turns = [{ items: Array.from({ length: 40 }, (_, i) => ({ type: 'agentMessage', text: `turn-${i}: ${'缓存前缀测试'.repeat(400)}` })) }]
  const cjkQuestion = '为什么刚才的请求这么慢 🚀？请检查原因。'
  const cjkHistory = [{ question: '之前问了什么？', answer: '检查了会话上下文预算。' }]
  const maxBytes = 40_000

  const fitted = acpSessionTranscript(turns, undefined, { maxBytes, history: cjkHistory, question: cjkQuestion })
  const promptFromTranscript = acpSideQuestionPrompt({ transcript: fitted.text, history: cjkHistory, question: cjkQuestion })
  assert.ok(Buffer.byteLength(promptFromTranscript, 'utf8') <= maxBytes, `expected <= ${maxBytes} bytes, got ${Buffer.byteLength(promptFromTranscript, 'utf8')}`)
  assert.ok(promptFromTranscript.endsWith(`${SIDE_QUESTION_PROMPT_PREFIX}${cjkQuestion}`), 'trailing question survives byte cap intact')
  assert.equal(
    Buffer.byteLength(promptFromTranscript, 'utf8'),
    Buffer.byteLength(fitted.text, 'utf8') + sideQuestionSuffixBytes({ history: cjkHistory, question: cjkQuestion }),
  )

  // Direct maxBytes passed to sideQuestionPrompt also protects trailing question:
  const rawLong = acpSessionTranscript(turns).text
  const promptDirect = acpSideQuestionPrompt({ transcript: rawLong, history: cjkHistory, question: cjkQuestion, maxBytes: 25_000 })
  assert.ok(Buffer.byteLength(promptDirect, 'utf8') <= 25_000)
  assert.ok(promptDirect.endsWith(`${SIDE_QUESTION_PROMPT_PREFIX}${cjkQuestion}`))
})

test('Rank 5 (acp-bridge & codex-app-server): 16,384-char whole-line chunk eviction keeps >200K prefix byte-identical across incremental turns and preserves surrogate pairs', () => {
  assert.equal(ACP_CHUNK_SIZE, 16_384)
  assert.equal(DSH_CHUNK_SIZE, 16_384)

  const makeTurn = (idx) => ({
    items: [
      { type: 'userMessage', content: [{ type: 'text', text: `Turn ${idx} question: ${'x'.repeat(400)}` }] },
      { type: 'agentMessage', text: `Turn ${idx} answer: ${'y'.repeat(400)}` },
    ],
  })

  // Build an initial >200K-char session (~205K chars):
  const turns = Array.from({ length: 240 }, (_, i) => makeTurn(i))
  const acpBase = acpSessionTranscript(turns)
  const dshBase = dshSessionTranscript(turns)
  assert.equal(acpBase.truncated, true)
  assert.equal(dshBase.truncated, true)
  assert.ok(acpBase.text.length <= ACP_MAX_CONTEXT)
  assert.ok(dshBase.text.length <= DSH_MAX_CONTEXT)
  // Whole-line snap: right after '[earlier part omitted]\n\n', text begins cleanly on an item boundary ('User: ' or 'Assistant: ').
  assert.match(acpBase.text, /^\[earlier part omitted\]\n\n(?:User|Assistant): /)
  assert.match(dshBase.text, /^\[earlier part omitted\]\n\n(?:User|Assistant): /)

  // Append 5 incremental turns (~4,300 chars total < remaining ~11K headroom in current 16KB chunk):
  // Every turn must preserve 100% of the prior transcript as an exact prefix!
  let prevAcp = acpBase.text
  let prevDsh = dshBase.text
  for (let extra = 240; extra < 245; extra++) {
    turns.push(makeTurn(extra))
    const nextAcp = acpSessionTranscript(turns)
    const nextDsh = dshSessionTranscript(turns)
    assert.ok(nextAcp.text.length <= ACP_MAX_CONTEXT)
    assert.ok(nextDsh.text.length <= DSH_MAX_CONTEXT)
    assert.ok(nextAcp.text.startsWith(prevAcp), `acp transcript at turn ${extra} must extend previous transcript without shifting head cut`)
    assert.ok(nextDsh.text.startsWith(prevDsh), `dsh transcript at turn ${extra} must extend previous transcript without shifting head cut`)
    prevAcp = nextAcp.text
    prevDsh = nextDsh.text
  }

  // Grow past the next 16KB boundary (+25 more turns ~ 21,500 chars): steps cleanly once to a new whole-line boundary, then stabilizes again.
  for (let extra = 245; extra < 270; extra++) turns.push(makeTurn(extra))
  const steppedAcp = acpSessionTranscript(turns)
  const steppedDsh = dshSessionTranscript(turns)
  assert.ok(steppedAcp.text.length <= ACP_MAX_CONTEXT)
  assert.ok(steppedDsh.text.length <= DSH_MAX_CONTEXT)
  assert.match(steppedAcp.text, /^\[earlier part omitted\]\n\n(?:User|Assistant): /)
  assert.match(steppedDsh.text, /^\[earlier part omitted\]\n\n(?:User|Assistant): /)
  turns.push(makeTurn(270))
  assert.ok(acpSessionTranscript(turns).text.startsWith(steppedAcp.text))
  assert.ok(dshSessionTranscript(turns).text.startsWith(steppedDsh.text))

  // Surrogate pair safety on single-line astral emoji text with no newlines:
  const emojiTurns = [{ items: [{ type: 'agentMessage', text: '😀'.repeat(1800) }] }]
  for (const limit of [25, 26, 101, 102, 500, 501]) {
    const a = acpSessionTranscript(emojiTurns, limit).text
    const d = dshSessionTranscript(emojiTurns, limit).text
    assert.equal(a.isWellFormed(), true, `acp output must be well-formed UTF-16 at limit=${limit}`)
    assert.equal(d.isWellFormed(), true, `dsh output must be well-formed UTF-16 at limit=${limit}`)
  }
})

test('Rank 5 (codex-app-server): multi-turn /btw follow-ups emit alternating user/assistant messages with identical prefix blocks', async () => {
  const seenCalls = []
  const llm = {
    async *stream(options) {
      seenCalls.push(options)
      yield { type: 'text-delta', index: 0, text: `ans-${seenCalls.length}` }
      yield { type: 'finish', reason: { kind: 'stop' } }
    },
  }
  const route = { provider: 'deepseek-official', model: 'deepseek-chat' }
  const transcript = 'User: Refactor cache\n\nAssistant: Updated side-question.js.'

  // Turn 1: no prior /btw history
  const prompt1 = dshSideQuestionPrompt({ transcript, history: [], question: 'What changed?' })
  await runSideQuestion({ llm, route, prompt: prompt1 })
  assert.equal(seenCalls[0].messages.length, 1)
  assert.equal(seenCalls[0].messages[0].role, 'user')
  assert.deepEqual(seenCalls[0].messages[0].content, [
    { type: 'text', text: `<session_transcript>\n${transcript}\n</session_transcript>` },
    { type: 'text', text: 'Side question: What changed?' },
  ])

  // Turn 2: 1 prior Q&A pair -> messages[0] is byte-identical to Turn 1's messages[0]!
  const history2 = [{ question: 'What changed?', answer: 'ans-1' }]
  const prompt2 = dshSideQuestionPrompt({ transcript, history: history2, question: 'Why 16KB?' })
  await runSideQuestion({ llm, route, prompt: prompt2 })
  assert.deepEqual(
    seenCalls[1].messages.map((m) => ({ role: m.role, content: m.content })),
    [
      { role: 'user', content: seenCalls[0].messages[0].content },
      { role: 'assistant', content: [{ type: 'text', text: 'ans-1' }] },
      { role: 'user', content: [{ type: 'text', text: 'Side question: Why 16KB?' }] },
    ],
  )

  // Turn 3: 2 prior Q&A pairs -> messages[0..2] match Turn 2's messages[0..2]!
  const history3 = [...history2, { question: 'Why 16KB?', answer: 'ans-2' }]
  const msgs3 = sideQuestionMessages({ transcript, history: history3, question: 'Any tool schemas?' })
  assert.equal(msgs3.length, 5)
  assert.deepEqual(
    msgs3.slice(0, 3).map((m) => ({ role: m.role, content: m.content })),
    seenCalls[1].messages.map((m) => ({ role: m.role, content: m.content })),
  )
  assert.deepEqual(msgs3[3].content, [{ type: 'text', text: 'ans-2' }])
  assert.deepEqual(msgs3[4].content, [{ type: 'text', text: 'Side question: Any tool schemas?' }])
})

// ---------------------------------------------------------------------------
// Rank 6: Await devtools-mcp alongside code_desktop & deterministic server-block ordering
// ---------------------------------------------------------------------------

test('Rank 6: installAppTools awaits both code_desktop and chrome-devtools fibers inside boundedReady', async () => {
  let codeDesktopUp = false
  let devtoolsUp = false
  const server = { name: 'code_desktop', command: '/bin/node', args: ['/fake/server.mjs'], env: { CODE_DESKTOP_AGENT_TOOLS_SOCKET: '/tmp/s', CODE_DESKTOP_AGENT_TOOLS_TOKEN: 'secret' } }
  const env = { CODE_DESKTOP_DEVTOOLS_MCP_SERVER: JSON.stringify({ name: 'chrome-devtools', command: '/bin/node', args: ['/fake/devtools.cjs'], env: {} }) }

  const agentCtx = {
    plugin({ name }) {
      if (name === 'code-desktop-agent-tools') {
        return sleep(15).then(() => { codeDesktopUp = true })
      }
      if (name === 'code-desktop-devtools-mcp') {
        return sleep(90).then(() => { devtoolsUp = true })
      }
      return Promise.resolve()
    },
  }

  const ready = boundedReady(installAppTools(agentCtx, server, { session: 'sess-1', cwd: '/tmp', env, logger: { warn() {} } }), 2000)
  await sleep(35)
  assert.equal(codeDesktopUp, true, 'code_desktop settled first')
  assert.equal(devtoolsUp, false, 'chrome-devtools still starting')
  await ready
  assert.equal(devtoolsUp, true, 'boundedReady waited until chrome-devtools settled too')

  // A stuck server still respects the bounded timeout without rejecting:
  const hungCtx = { plugin: () => new Promise(() => {}) }
  const start = Date.now()
  await boundedReady(installAppTools(hungCtx, server, { session: 'sess-hung', cwd: '/tmp', env, logger: { warn() {} } }), 60)
  assert.ok(Date.now() - start < 1000, 'bounded timeout released promptly')
})

test('Rank 6: system-prompt assembly enforces [...builtinsInRegOrder, ...otherMcpSorted, ...codeDesktopInListToolsOrder] across startup races and load_tools', async () => {
  const makeSchema = (name) => ({ name, description: `desc:${name}`, parameters: { type: 'object', properties: {} } })

  // Direct unit check on orderAssemblyTools:
  const registrationOrder = [
    'bash', 'read', 'Workflow', 'subagent',
    'mcp__code_desktop__screenshot', 'mcp__code_desktop__navigate', 'mcp__code_desktop__load_tools',
    'mcp__zeta__beta', 'mcp__zeta__alpha',
    'mcp__chrome-devtools__select_page', 'mcp__chrome-devtools__list_pages',
  ]
  const preSortedByDsh = registrationOrder.map(makeSchema).sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
  const ordered = orderAssemblyTools(preSortedByDsh, registrationOrder)
  assert.deepEqual(ordered.map((t) => t.name), [
    // 1. Builtins in exact registration order (NOT alphabetical: bash, read, Workflow, subagent)
    'bash', 'read', 'Workflow', 'subagent',
    // 2. Non-code_desktop MCP servers sorted deterministically by (server, tool)
    'mcp__chrome-devtools__list_pages', 'mcp__chrome-devtools__select_page',
    'mcp__zeta__alpha', 'mcp__zeta__beta',
    // 3. code_desktop LAST in exact listTools() registration order (screenshot before navigate, load_tools at end)
    'mcp__code_desktop__screenshot', 'mcp__code_desktop__navigate', 'mcp__code_desktop__load_tools',
  ])

  // Real Cordis + dsh-tools + dsh-system-prompt registry test:
  // Verify startup order flip (code_desktop first vs chrome-devtools first) AND mid-session load_tools tail-append!
  async function assembleWithOrder(codeDesktopFirst) {
    const rootCtx = new Context()
    await rootCtx.plugin(SystemPrompt, { includeHarnessIdentity: false, personaPrefix: 'Agent.', personaSuffix: 'Done.' })
    await rootCtx.plugin(Tools)
    return new Promise((resolve, reject) => rootCtx.plugin({
      inject: ['systemPrompt', 'tools'],
      apply: async (ctx) => {
        try {
          const reg = (target, name) => target.register(defineTool({ name, description: name, parameters: {}, execute: async () => ({}), output: { schema: { type: 'object', additionalProperties: false }, render: () => [{ type: 'text', text: 'ok' }] } }))
          // Register built-ins in non-alphabetical order:
          for (const b of ['bash', 'read', 'Workflow', 'edit']) reg(ctx.tools, b)

          const agent = { options: { provider: 'deepseek-official', model: 'deepseek-chat' }, session: { header: { cwd: '/w' } } }
          const scope = createScope(ctx, agent)
          const ref = createCustomRef()
          installCustomization(scope.ctx, ref, {})
          const scopedTools = scope.ctx.get('tools')

          const registerCodeDesktop = (names) => names.map((n) => reg(scopedTools, `mcp__code_desktop__${n}`))
          const registerDevtools = () => ['select_page', 'list_pages'].map((n) => reg(scopedTools, `mcp__chrome-devtools__${n}`))

          let cdDisposers
          if (codeDesktopFirst) {
            cdDisposers = registerCodeDesktop(['screenshot', 'navigate', 'load_tools'])
            registerDevtools()
          } else {
            registerDevtools()
            cdDisposers = registerCodeDesktop(['screenshot', 'navigate', 'load_tools'])
          }

          const step1 = (await ctx.systemPrompt.assemble({ agent, scope: agent })).tools.map((t) => t.name)

          // Simulate load_tools re-syncing code_desktop with AskUserQuestion + Monitor appended at tail of listTools():
          for (const d of cdDisposers) d()
          cdDisposers = registerCodeDesktop(['screenshot', 'navigate', 'load_tools', 'AskUserQuestion', 'Monitor'])
          const step2 = (await ctx.systemPrompt.assemble({ agent, scope: agent })).tools.map((t) => t.name)

          resolve({ step1, step2 })
        } catch (err) { reject(err) }
      },
    }))
  }

  const runA = await assembleWithOrder(true)
  const runB = await assembleWithOrder(false)
  assert.deepEqual(runA.step1, runB.step1, 'tool order is 100% invariant to MCP startup/reconnect completion order')
  assert.deepEqual(runA.step1, [
    'bash', 'read', 'Workflow', 'edit',
    'mcp__chrome-devtools__list_pages', 'mcp__chrome-devtools__select_page',
    'mcp__code_desktop__screenshot', 'mcp__code_desktop__navigate', 'mcp__code_desktop__load_tools',
  ])
  // Step 2 after load_tools preserves 100% of Step 1's tools prefix and appends newly loaded tools strictly at the very end!
  assert.deepEqual(runA.step2.slice(0, runA.step1.length), runA.step1, '100% of pre-load_tools prefix preserved')
  assert.deepEqual(runA.step2.slice(runA.step1.length), [
    'mcp__code_desktop__AskUserQuestion', 'mcp__code_desktop__Monitor',
  ])
})

// ---------------------------------------------------------------------------
// Rank 8: Static filtered shareAppTools snapshot for subagents & omit on workflows
// ---------------------------------------------------------------------------

test('Rank 8 (unit): shareAppTools snapshots allowed tools once, drops root-only UI/turn-plan/load_tools/ReportFindings + serverInstructions, and skips workflow members', async () => {
  for (const denied of ['update_plan', 'wrap_up', 'load_tools', 'ReportFindings', 'show_widget', 'read_me', 'SendUserFile', 'Workflow', 'AskUserQuestion', 'EnterPlanMode', 'ExitPlanMode', 'RequestCredential', 'ScheduleWakeup', 'Monitor', 'MonitorStop', 'CronCreate', 'set_session_title', 'mark_chapter', 'start_session', 'hand_off_to_session', 'list_start_targets', 'send_message', 'SendMessage']) {
    assert.equal(SUBAGENT_DENIED_APP_TOOL_NAMES.has(denied), true, `${denied} must be denied for subagents`)
    assert.equal(isSubagentAllowedAppTool(`mcp__code_desktop__${denied}`), false)
  }
  for (const turnTool of SUBAGENT_TURN_TOOLS) assert.equal(isSubagentAllowedAppTool(turnTool), false)
  for (const allowed of ['ping', 'navigate', 'screenshot', 'read_page', 'read_terminal']) {
    assert.equal(isSubagentAllowedAppTool(`mcp__code_desktop__${allowed}`), true, `${allowed} must remain allowed for subagents`)
  }

  const rootCtx = new Context()
  await rootCtx.plugin(SystemPrompt, { includeHarnessIdentity: false, personaPrefix: 'Root persona.', personaSuffix: 'End.' })
  await rootCtx.plugin(Tools)

  const outcome = await new Promise((resolve, reject) => rootCtx.plugin({
    inject: ['systemPrompt', 'tools'],
    apply: async (ctx) => {
      try {
        const mkTool = (name) => defineTool({ name, description: name, parameters: {}, execute: async () => ({}), output: { schema: { type: 'object', additionalProperties: false }, render: () => [{ type: 'text', text: 'ok' }] } })
        ctx.tools.register(mkTool('bash'))
        ctx.tools.register(mkTool('read'))

        const rootAgent = { options: { provider: 'deepseek-official', model: 'deepseek-chat' }, session: { id: 'root-1', header: { cwd: '/w' } } }
        const rootScope = createScope(ctx, rootAgent)
        const customRef = createCustomRef()
        installCustomization(rootScope.ctx, customRef, {})
        const rootScopedTools = rootScope.ctx.get('tools')

        // Root has allowed tools + root-only tools + mcp:code_desktop serverInstructions:
        for (const raw of ['navigate', 'screenshot', 'ping', 'load_tools', 'ReportFindings', 'update_plan', 'wrap_up', 'AskUserQuestion', 'Monitor', 'Workflow']) {
          rootScopedTools.register(mkTool(`mcp__code_desktop__${raw}`))
        }
        rootScope.ctx.get('systemPrompt').section({
          name: 'mcp:code_desktop',
          order: ctx.systemPrompt.getSectionOrder('MCP_SERVERS'),
          interpolate: false,
          text: '### MCP server: code_desktop\n\nRoot-only delegation & load_tools instructions.',
        })

        // 1. Spawn a regular subagent and shareAppTools:
        const subAgent = { options: { provider: 'deepseek-official', model: 'deepseek-chat' }, session: { id: 'sub-1', header: { origin: 'subagent', parentSession: 'root-1', cwd: '/w' } } }
        const subScope = createScope(ctx, subAgent)
        installSubagentSystemPrompt(subScope.ctx, customRef)
        const shared = shareAppTools(subScope.ctx, rootScope.ctx, { name: 'code_desktop' })
        assert.equal(shared, true)

        const subStep1 = await ctx.systemPrompt.assemble({ agent: subAgent, scope: subAgent })
        const subTools1 = subStep1.tools.map((t) => t.name)
        const subPrompt1 = renderPrompt(subStep1)

        // 2. Root calls load_tools mid-flight, adding NotebookEdit + Chrome tools to rootScope:
        rootScopedTools.register(mkTool('mcp__code_desktop__NotebookEdit'))
        rootScopedTools.register(mkTool('mcp__code_desktop__chrome_navigate'))

        const rootAfterLoad = (await ctx.systemPrompt.assemble({ agent: rootAgent, scope: rootAgent })).tools.map((t) => t.name)
        const subTools2 = (await ctx.systemPrompt.assemble({ agent: subAgent, scope: subAgent })).tools.map((t) => t.name)

        // 3. Spawn a headless workflow member agent (with dsh-workflow-ptc's CHILD_TOOL_EXCLUSIONS):
        const wfAgent = { options: { provider: 'deepseek-official', model: 'deepseek-chat' }, session: { id: 'wf-child-1', header: { origin: 'subagent', parentSession: 'root-1', cwd: '/w' } } }
        const wfScope = createScope(ctx, wfAgent)
        wfScope.ctx.get('tools').restrict({ exclude: ['subagent', 'Workflow', 'RunWorkflow', 'SendUserMessage'] })
        assert.equal(isWorkflowMemberScope(wfScope.ctx), true)
        const wfShared = shareAppTools(wfScope.ctx, rootScope.ctx, { name: 'code_desktop' })
        const wfTools = (await ctx.systemPrompt.assemble({ agent: wfAgent, scope: wfAgent })).tools.map((t) => t.name)

        // 4. Also verify workflow-execution.js marks manual workflow children automatically:
        const listeners = new Map()
        const mockEngine = {
          start() {
            const p = Promise.withResolvers()
            return { id: 'wf_manual', attemptId: 'att_1', meta: { name: 'm', description: 'd' }, result: p.promise, resolve: p.resolve, cancel() { p.resolve({ value: null, stopReason: 'cancelled' }) }, async dispose() { p.resolve({ value: null, stopReason: 'cancelled' }) } }
          },
        }
        const wfExec = createWorkflowExecutions({
          get: (n) => (n === 'workflowEngine' ? mockEngine : undefined),
          on: (n, fn) => { const s = listeners.get(n) ?? new Set(); s.add(fn); listeners.set(n, s); return () => s.delete(fn) },
          sessions: { async flush() {} },
        }, () => {})
        await wfExec.start({ id: 'root-1', agent: { status: 'idle', session: { id: 'root-1', header: { cwd: '/w' } } } }, { script: 'export const meta={name:"m",description:"d"}; return 1' })
        const manualMemberCtx = {}
        const manualMember = { ctx: manualMemberCtx, session: { id: 'wf-manual-child', header: { origin: 'subagent', parentSession: 'root-1' } } }
        for (const fn of listeners.get('agent/created') ?? []) fn({ agent: manualMember })
        assert.equal(isWorkflowMemberScope(manualMemberCtx), true)
        await wfExec.dispose()

        // Explicit markWorkflowMemberScope check:
        const explicitCtx = {}
        markWorkflowMemberScope(explicitCtx)
        assert.equal(shareAppTools(explicitCtx, rootScope.ctx, { name: 'code_desktop' }), true)

        resolve({ subTools1, subTools2, subPrompt1, rootAfterLoad, wfShared, wfTools })
      } catch (err) { reject(err) }
    },
  }))

  // Subagent received ONLY allowed tools, in exact registration order:
  assert.deepEqual(outcome.subTools1, [
    'bash', 'read',
    'mcp__code_desktop__navigate', 'mcp__code_desktop__screenshot', 'mcp__code_desktop__ping',
  ])
  // Subagent did NOT receive root-only mcp:code_desktop instructions:
  assert.doesNotMatch(outcome.subPrompt1, /MCP server: code_desktop/)
  // Root saw newly loaded tools, while active subagent's tool list stayed 100% IMMUTABLE!
  assert.ok(outcome.rootAfterLoad.includes('mcp__code_desktop__NotebookEdit'))
  assert.deepEqual(outcome.subTools2, outcome.subTools1, 'subagent tools array must not mutate when root loads tools')
  // Workflow member received ZERO code_desktop tools, while shareAppTools returned true to prevent fallback server spawn:
  assert.equal(outcome.wfShared, true)
  assert.deepEqual(outcome.wfTools, ['bash', 'read'])
})

test('Ranks 6 & 8 (e2e DeepSeek core): Turn 1 Step 1 awaits slow chrome-devtools, orders code_desktop last, preserves inline review ReportFindings, filters subagent tools, and omits code_desktop on workflow agents', { timeout: 180000 }, async () => {
  const home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'cdt-tier1-')))
  const workspace = path.join(home, 'w')
  fs.mkdirSync(workspace)

  // Fake slow chrome-devtools stdio MCP server (delays initialize by 150ms so an un-awaited server would miss Turn 1 Step 1):
  const fakeDevtoolsScript = path.join(home, 'fake-devtools-mcp.mjs')
  fs.writeFileSync(fakeDevtoolsScript, `#!/usr/bin/env node
import readline from 'node:readline'
const send = (msg) => process.stdout.write(JSON.stringify(msg) + '\\n')
readline.createInterface({ input: process.stdin }).on('line', (line) => {
  if (!line.trim()) return
  const req = JSON.parse(line)
  if (req.method === 'initialize') {
    setTimeout(() => {
      send({ jsonrpc: '2.0', id: req.id, result: { protocolVersion: '2024-11-05', capabilities: { tools: {} }, serverInfo: { name: 'chrome-devtools', version: '0.1.0' } } })
    }, 150)
  } else if (req.method === 'tools/list') {
    send({ jsonrpc: '2.0', id: req.id, result: { tools: [
      { name: 'select_page', description: 'Select preview tab', inputSchema: { type: 'object', properties: {} } },
      { name: 'list_pages', description: 'List preview tabs', inputSchema: { type: 'object', properties: {} } },
    ] } })
  } else if (req.id !== undefined) {
    send({ jsonrpc: '2.0', id: req.id, result: {} })
  }
})
`, { mode: 0o755 })

  // Fake app-tools unix socket serving both allowed tools and root-only tools:
  const token = 'tier1-secret'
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
          socket.write(JSON.stringify({ type: 'welcome', instructions: '### Root-only code_desktop instructions' }) + '\n')
          continue
        }
        if (msg.method === 'list') {
          socket.write(JSON.stringify({
            id: msg.id,
            result: {
              tools: [
                { name: 'screenshot', description: 'Preview screenshot', inputSchema: { type: 'object', properties: {} } },
                { name: 'navigate', description: 'Preview navigate', inputSchema: { type: 'object', properties: {} } },
                { name: 'ping', description: 'Test ping', inputSchema: { type: 'object', properties: {} } },
                { name: 'ReportFindings', description: 'Report review findings', inputSchema: { type: 'object', properties: {} } },
                { name: 'update_plan', description: 'Turn plan', inputSchema: { type: 'object', properties: {} } },
                { name: 'wrap_up', description: 'Turn wrap up', inputSchema: { type: 'object', properties: {} } },
                { name: 'AskUserQuestion', description: 'Root question', inputSchema: { type: 'object', properties: {} } },
                { name: 'Monitor', description: 'Root monitor', inputSchema: { type: 'object', properties: {} } },
                { name: 'load_tools', description: 'Lazy loader', inputSchema: { type: 'object', properties: {} } },
              ],
            },
          }) + '\n')
        } else if (msg.method === 'call') {
          socket.write(JSON.stringify({ id: msg.id, result: { content: [{ type: 'text', text: 'ok' }] } }) + '\n')
        }
      }
    })
  })
  await new Promise((resolve) => appServer.listen(socketPath, resolve))

  // Fake Anthropic-compatible LLM server recording every model request:
  const requests = []
  const modelServer = http.createServer(async (req, res) => {
    let raw = ''
    for await (const chunk of req) raw += chunk
    if (req.method !== 'POST' || !req.url.endsWith('/v1/messages')) {
      res.writeHead(404).end()
      return
    }
    const body = JSON.parse(raw)
    requests.push(body)
    const last = body.messages.at(-1)
    const answered = Array.isArray(last?.content) && last.content.some((b) => b.type === 'tool_result')
    const lastText = JSON.stringify(last?.content ?? '')
    const spawnSubagent = !answered && lastText.includes('RUN_SUBAGENT') && (body.tools ?? []).some((t) => t.name === 'subagent')
    const block = spawnSubagent
      ? { type: 'tool_use', id: `toolu_${requests.length}`, name: 'subagent', input: { description: 'inspect', prompt: 'SUBAGENT_MARKER_PROMPT' } }
      : { type: 'text', text: 'DONE_REPLY' }
    const id = `msg_${requests.length}`
    const usage = { input_tokens: 10, output_tokens: 4 }
    res.writeHead(200, { 'content-type': 'text/event-stream' })
    for (const [event, data] of [
      ['message_start', { type: 'message_start', message: { id, type: 'message', role: 'assistant', model: body.model, content: [], stop_reason: null, stop_sequence: null, usage } }],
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
      DEEPSEEK_BASE_URL: `http://127.0.0.1:${modelServer.address().port}`, DEEPSEEK_API_KEY: 'sk-tier1-test',
      CODE_DESKTOP_AGENT_TOOLS_SERVER: JSON.stringify({ name: 'code_desktop', command: process.execPath, args: [SERVER_SCRIPT], env: {} }),
      CODE_DESKTOP_AGENT_TOOLS_SOCKET: socketPath, CODE_DESKTOP_AGENT_TOOLS_TOKEN: token,
      CODE_DESKTOP_DEVTOOLS_MCP_SERVER: JSON.stringify({ name: 'chrome-devtools', command: process.execPath, args: [fakeDevtoolsScript], env: {} }),
    },
    stdio: ['pipe', 'pipe', 'pipe'],
  })
  child.stderr.on('data', (chunk) => stderr.push(String(chunk)))
  const notes = []
  const client = new LineTransport(child.stdout, child.stdin, {
    onRequest: async () => ({ decision: 'accept' }),
    onNotification: (method, params) => notes.push({ method, params }),
    log: () => {},
  })
  client.start()

  try {
    const call = (method, params, ms = 60000) => client.call(method, params, ms)
    await call('initialize', { clientInfo: { name: 'tier1_test', title: 'test', version: '0.0.0' }, capabilities: { experimentalApi: true } }, 120000)
    client.notify('initialized', {})
    const models = await call('model/list', {})
    const modelId = models.data.find((entry) => entry.isDefault)?.id ?? models.data[0]?.id

    // Immediately start Turn 1 right after thread/start — without sleeping!
    const { thread } = await call('thread/start', { cwd: workspace, model: modelId, approvalPolicy: 'never', sandbox: 'workspace-write' })
    const { turn: turn1 } = await call('turn/start', { threadId: thread.id, input: [{ type: 'text', text: 'FIRST_STEP_CHECK', text_elements: [] }] })
    await until(() => notes.some((n) => n.method === 'turn/completed' && n.params.turn.id === turn1.id), 'turn1 completed')

    const turn1Req = requests.find((r) => JSON.stringify(r.messages).includes('FIRST_STEP_CHECK'))
    assert.ok(turn1Req, 'captured Turn 1 Step 1 request')
    const turn1Tools = (turn1Req.tools ?? []).map((t) => t.name)

    // Rank 6 check 1: slow chrome-devtools (150ms) WAS awaited before Turn 1 Step 1!
    const dtListIdx = turn1Tools.indexOf('mcp__chrome-devtools__list_pages')
    const dtSelectIdx = turn1Tools.indexOf('mcp__chrome-devtools__select_page')
    assert.ok(dtListIdx >= 0 && dtSelectIdx >= 0, `chrome-devtools tools ready on Turn 1 Step 1: ${turn1Tools.join(',')}`)
    assert.ok(dtListIdx < dtSelectIdx, 'chrome-devtools tools sorted deterministically')

    // Rank 6 check 2: builtins -> chrome-devtools -> code_desktop LAST in exact listTools() order!
    const firstMcpIdx = turn1Tools.findIndex((n) => n.startsWith('mcp__'))
    assert.ok(turn1Tools.slice(firstMcpIdx).every((n) => n.startsWith('mcp__')), 'all builtins precede all MCP tools')
    const firstCodeDesktopIdx = turn1Tools.findIndex((n) => n.startsWith('mcp__code_desktop__'))
    assert.ok(dtSelectIdx < firstCodeDesktopIdx, 'non-code_desktop MCP tools precede code_desktop block')
    assert.deepEqual(turn1Tools.slice(firstCodeDesktopIdx), [
      'mcp__code_desktop__screenshot',
      'mcp__code_desktop__navigate',
      'mcp__code_desktop__ping',
      'mcp__code_desktop__ReportFindings',
      'mcp__code_desktop__update_plan',
      'mcp__code_desktop__wrap_up',
      'mcp__code_desktop__AskUserQuestion',
      'mcp__code_desktop__Monitor',
      'mcp__code_desktop__load_tools',
    ])

    // Rank 8 check 1: inline review/start keeps main-thread ReportFindings & identical tool prefix!
    const { turn: reviewTurn } = await call('review/start', { threadId: thread.id, target: { type: 'custom', instructions: 'INLINE_REVIEW_CHECK' } })
    await until(() => notes.some((n) => n.method === 'turn/completed' && n.params.turn.id === reviewTurn.id), 'review turn completed')
    const reviewReq = requests.find((r) => JSON.stringify(r.messages).includes('INLINE_REVIEW_CHECK'))
    assert.ok(reviewReq, 'captured inline review request')
    const reviewTools = (reviewReq.tools ?? []).map((t) => t.name)
    assert.ok(reviewTools.includes('mcp__code_desktop__ReportFindings'), 'inline review keeps ReportFindings')
    assert.deepEqual(reviewTools, turn1Tools, 'inline review does not churn main-thread tool schemas')

    // Rank 8 check 2: subagent receives only allowed code_desktop snapshot (no root-only schemas, no serverInstructions)!
    const { turn: subTurn } = await call('turn/start', { threadId: thread.id, input: [{ type: 'text', text: 'RUN_SUBAGENT', text_elements: [] }] })
    await until(() => notes.some((n) => n.method === 'turn/completed' && n.params.turn.id === subTurn.id), 'subagent parent turn completed')
    const subReq = await until(() => requests.find((r) => JSON.stringify(r.messages[0]?.content ?? '').includes('SUBAGENT_MARKER_PROMPT')), 'subagent LLM request')
    const subTools = (subReq.tools ?? []).map((t) => t.name)
    assert.deepEqual(subTools.filter((n) => n.startsWith('mcp__')), [
      'mcp__code_desktop__screenshot',
      'mcp__code_desktop__navigate',
      'mcp__code_desktop__ping',
    ])
    assert.ok(!JSON.stringify(subReq.system ?? '').includes('Root-only code_desktop instructions'), 'subagent omits root-only code_desktop serverInstructions')

    // Rank 8 check 3: headless workflow member agent receives ZERO code_desktop or chrome-devtools tools!
    const wfRun = await call('codeDesktop/workflow/startScript', {
      threadId: thread.id,
      script: 'export const meta={name:"wf-tier1",description:"Verify workflow tools"}; return await agent("WORKFLOW_MEMBER_MARKER_PROMPT")',
    })
    await call('codeDesktop/workflow/scriptResult', { threadId: thread.id, runId: wfRun.runId, attemptId: wfRun.attemptId })
    await call('codeDesktop/workflow/releaseScript', { threadId: thread.id, runId: wfRun.runId, attemptId: wfRun.attemptId })
    const wfReq = await until(() => requests.find((r) => JSON.stringify(r.messages[0]?.content ?? '').includes('WORKFLOW_MEMBER_MARKER_PROMPT')), 'workflow member LLM request')
    const wfTools = (wfReq.tools ?? []).map((t) => t.name)
    assert.ok(wfTools.includes('bash'), 'workflow member keeps builtin tools')
    assert.deepEqual(wfTools.filter((n) => n.startsWith('mcp__')), [], 'workflow member has zero code_desktop or chrome-devtools MCP tools')
  } catch (error) {
    error.message += `\n--- core stderr ---\n${stderr.join('').slice(-4000)}`
    throw error
  } finally {
    client.close?.()
    child.kill('SIGTERM')
    await sleep(250)
    for (const s of openSockets) s.destroy()
    appServer.close()
    modelServer.closeAllConnections?.()
    modelServer.close()
    fs.rmSync(home, { recursive: true, force: true })
  }
})
