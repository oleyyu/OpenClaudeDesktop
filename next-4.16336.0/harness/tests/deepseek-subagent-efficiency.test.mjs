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
  SUBAGENT_DENIED_APP_TOOL_NAMES,
  SUBAGENT_WORKER_EXCLUDED_TOOLS,
  SUBAGENT_WORKER_PERSONA,
  SUBAGENT_WORKER_TOOL,
  installSubagentWorker,
  isSubagentAllowedAppTool,
} from '../packages/codex-app-server/src/subagents.js'
import {
  installLightweightSubagentIsolation,
  isLightweightSubagentScope,
  isWorkflowMemberScope,
  markLightweightSubagentScope,
  sessionToken,
  shareAppTools,
} from '../packages/codex-app-server/src/app-tools.js'
import {
  EFFICIENCY_GUIDANCE_SECTION,
  HARNESS_EFFICIENCY_NOTE,
  applySystemPrompt,
  harnessEfficiencyNote,
  installEfficiencyGuidance,
  installSubagentSystemPrompt,
  orderAssemblyTools,
  systemPromptPreview,
} from '../packages/codex-app-server/src/system-prompt.js'
import { applyCustomization, createCustomRef, installCustomization } from '../packages/codex-app-server/src/customization.js'
import { completeToolItem, toolItem } from '../packages/codex-app-server/src/projection.js'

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

const mkTool = (name) => defineTool({
  name,
  description: name,
  parameters: {},
  execute: async () => ({}),
  output: { schema: { type: 'object', additionalProperties: false }, render: () => [{ type: 'text', text: 'ok' }] },
})

// ---------------------------------------------------------------------------
// 1. Tighter subagent code_desktop denylist
// ---------------------------------------------------------------------------

test('SUBAGENT_DENIED_APP_TOOL_NAMES excludes show_widget, read_me, and SendUserFile while keeping preview/terminal tools', () => {
  for (const denied of ['show_widget', 'read_me', 'SendUserFile']) {
    assert.equal(SUBAGENT_DENIED_APP_TOOL_NAMES.has(denied), true, `${denied} must be denied on subagents`)
    assert.equal(isSubagentAllowedAppTool(`mcp__code_desktop__${denied}`), false)
  }
  for (const allowed of ['preview_start', 'navigate', 'screenshot', 'read_page', 'read_terminal', 'run_in_terminal', 'ping']) {
    assert.equal(isSubagentAllowedAppTool(`mcp__code_desktop__${allowed}`), true, `${allowed} must remain allowed on general subagents`)
  }
})

// ---------------------------------------------------------------------------
// 2. Zero-MCP lightweight worker (`subagent_worker`) unit & projection tests
// ---------------------------------------------------------------------------

test('projection: subagent_worker projects identically to subagent as collabAgentToolCall spawnAgent', () => {
  const item = toolItem({
    callId: 'call_w1',
    name: SUBAGENT_WORKER_TOOL,
    args: { description: 'Audit auth module', prompt: 'Inspect src/auth.js lines 1-80' },
    threadId: 'root-1',
  })
  assert.equal(item.type, 'collabAgentToolCall')
  assert.equal(item.tool, 'spawnAgent')
  assert.equal(item.status, 'inProgress')
  assert.equal(item.senderThreadId, 'root-1')
  assert.equal(item.description, 'Audit auth module')
  assert.equal(item.prompt, 'Inspect src/auth.js lines 1-80')

  const started = completeToolItem(item, {
    name: SUBAGENT_WORKER_TOOL,
    args: {},
    result: { content: [{ type: 'text', text: 'started subagent child-w1' }], isError: false },
    durationMs: 12,
  })
  assert.equal(started.status, 'completed')
  assert.deepEqual(started.receiverThreadIds, ['child-w1'])
  assert.equal(started.agentsStates['child-w1']?.status, 'running')
})

test('lightweight worker scope strips all MCP tools/sections, skips shareAppTools, and preserves orderAssemblyTools + KV-cache prefix', async () => {
  const rootCtx = new Context()
  await rootCtx.plugin(SystemPrompt, { includeHarnessIdentity: false, personaPrefix: 'Root persona.', personaSuffix: 'End.' })
  await rootCtx.plugin(Tools)

  const outcome = await new Promise((resolve, reject) => rootCtx.plugin({
    inject: ['systemPrompt', 'tools'],
    apply: async (ctx) => {
      try {
        // Register builtins + a global user MCP server tool + global mcp:* instructions:
        for (const name of ['bash', 'read', 'subagent', 'subagent_fork', SUBAGENT_WORKER_TOOL, 'Workflow', 'present']) {
          ctx.tools.register(mkTool(name))
        }
        ctx.tools.register(mkTool('mcp__github__list_prs'))
        ctx.tools.register(mkTool('mcp__github__get_pr'))
        ctx.systemPrompt.section({
          name: 'mcp:github',
          order: ctx.systemPrompt.getSectionOrder('MCP_SERVERS'),
          interpolate: false,
          text: '### MCP server: github\nUse github tools.',
        })

        // Root thread has code_desktop tools:
        const rootAgent = { options: { provider: 'deepseek-official', model: 'deepseek-chat' }, session: { id: 'root-1', header: { cwd: '/w' } } }
        const rootScope = createScope(ctx, rootAgent)
        const customRef = createCustomRef()
        installCustomization(rootScope.ctx, customRef, { efficiencyGuidance: true })
        const rootTools = rootScope.ctx.get('tools')
        for (const raw of ['screenshot', 'navigate', 'show_widget', 'read_me', 'SendUserFile']) {
          rootTools.register(mkTool(`mcp__code_desktop__${raw}`))
        }

        // 1. Lightweight worker child (with SUBAGENT_WORKER_EXCLUDED_TOOLS applied as spawn/continuable does):
        const workerAgent = { options: { provider: 'deepseek-official', model: 'deepseek-chat' }, session: { id: 'worker-1', header: { origin: 'subagent', parentSession: 'root-1', cwd: '/w' } } }
        const workerScope = createScope(ctx, workerAgent)
        workerScope.ctx.get('tools').restrict({ exclude: [...SUBAGENT_WORKER_EXCLUDED_TOOLS] })
        assert.equal(isLightweightSubagentScope(workerScope.ctx), true)
        assert.equal(isWorkflowMemberScope(workerScope.ctx), false)
        installLightweightSubagentIsolation(workerScope.ctx)
        installSubagentSystemPrompt(workerScope.ctx, customRef)
        const workerShared = shareAppTools(workerScope.ctx, rootScope.ctx, { name: 'code_desktop' })
        assert.equal(workerShared, true, 'shareAppTools returns true so caller does not spawn a fallback server')

        const workerStep1 = await ctx.systemPrompt.assemble({ agent: workerAgent, scope: workerAgent })
        // Simulate a late-connecting global MCP tool arriving mid-flight:
        ctx.tools.register(mkTool('mcp__linear__list_issues'))
        const workerStep2 = await ctx.systemPrompt.assemble({ agent: workerAgent, scope: workerAgent })

        // Verify worker guard blocks any MCP call:
        const guardDenial = ctx.tools.guardReason({ name: 'mcp__github__list_prs', agent: workerAgent })
        const builtinGuard = ctx.tools.guardReason({ name: 'bash', agent: workerAgent })

        // 2. Regular subagent keeps allowed code_desktop tools (screenshot, navigate) while dropping show_widget/read_me/SendUserFile:
        const regAgent = { options: { provider: 'deepseek-official', model: 'deepseek-chat' }, session: { id: 'reg-1', header: { origin: 'subagent', parentSession: 'root-1', cwd: '/w' } } }
        const regScope = createScope(ctx, regAgent)
        assert.equal(isLightweightSubagentScope(regScope.ctx), false)
        installSubagentSystemPrompt(regScope.ctx, customRef)
        shareAppTools(regScope.ctx, rootScope.ctx, { name: 'code_desktop' })
        const regTools = (await ctx.systemPrompt.assemble({ agent: regAgent, scope: regAgent })).tools.map((t) => t.name)

        // 3. Explicit markLightweightSubagentScope also skips shareAppTools:
        const explicit = {}
        markLightweightSubagentScope(explicit)
        assert.equal(isLightweightSubagentScope(explicit), true)
        assert.equal(shareAppTools(explicit, rootScope.ctx, { name: 'code_desktop' }), true)

        // 4. Workflow member is NOT misclassified as lightweight worker:
        const wfAgent = { options: { provider: 'deepseek-official', model: 'deepseek-chat' }, session: { id: 'wf-1', header: { origin: 'subagent', parentSession: 'root-1', cwd: '/w' } } }
        const wfScope = createScope(ctx, wfAgent)
        wfScope.ctx.get('tools').restrict({ exclude: ['subagent', 'subagent_fork', SUBAGENT_WORKER_TOOL, 'Workflow', 'RunWorkflow', 'SendUserMessage'] })
        assert.equal(isWorkflowMemberScope(wfScope.ctx), true)
        assert.equal(isLightweightSubagentScope(wfScope.ctx), false)

        resolve({
          workerTools1: workerStep1.tools.map((t) => t.name),
          workerTools2: workerStep2.tools.map((t) => t.name),
          workerPrompt1: renderPrompt(workerStep1),
          workerPrompt2: renderPrompt(workerStep2),
          guardDenial,
          builtinGuard,
          regTools,
        })
      } catch (error) {
        reject(error)
      }
    },
  }))

  assert.deepEqual(outcome.workerTools1, ['bash', 'read'], 'worker sees only non-orchestration builtin tools (zero MCP, zero delegation)')
  assert.deepEqual(outcome.workerTools2, outcome.workerTools1, 'late-connecting global MCP tools never pollute or invalidate worker tool prefix')
  assert.equal(outcome.workerPrompt1, outcome.workerPrompt2, 'worker prompt stays byte-identical across turns')
  assert.doesNotMatch(outcome.workerPrompt1, /MCP server: github/, 'worker drops global mcp:* server instructions')
  assert.doesNotMatch(outcome.workerPrompt1, /Subagent, workflow & context efficiency/, 'worker omits root efficiency guidance')
  assert.equal(typeof outcome.guardDenial, 'string')
  assert.equal(outcome.builtinGuard, undefined)

  // Regular subagent kept screenshot/navigate and dropped show_widget/read_me/SendUserFile:
  const regCodeDesktop = outcome.regTools.filter((n) => n.startsWith('mcp__code_desktop__'))
  assert.deepEqual(regCodeDesktop, ['mcp__code_desktop__screenshot', 'mcp__code_desktop__navigate'])
})

test('installSubagentWorker mounts subagent_worker on spawn provider and passes zero-MCP exclusions, persona, and maxDepth=1', async () => {
  const registered = new Map()
  const continuableCalls = []
  const foregroundCalls = []
  const provider = {
    name: 'spawn',
    prepareContinuable: async () => ({}),
  }
  const fakeCtx = {
    get(name) {
      if (name === 'tools') return { register(def) { registered.set(def.name, def); return () => registered.delete(def.name) } }
      if (name === 'subagents') {
        return {
          getProvider: (p) => (p === 'spawn' ? provider : undefined),
          startContinuable: async (spec) => { continuableCalls.push(spec); return { childId: 'child-bg-1' } },
          start: async (p, req) => {
            foregroundCalls.push({ provider: p, req })
            return {
              id: 'child-fg-1',
              result: Promise.resolve({ stopReason: 'completed', output: [{ type: 'text', text: 'fg result' }] }),
              dispose: async () => {},
            }
          },
        }
      }
      return undefined
    },
    on: () => () => {},
  }

  const dispose = installSubagentWorker(fakeCtx)
  const tool = registered.get(SUBAGENT_WORKER_TOOL)
  assert.ok(tool, 'subagent_worker registered')
  assert.equal(tool.isConcurrencySafe({ description: 'Check logs', prompt: 'Inspect app.log' }), true)

  // Default call (continuable background):
  const parent = { id: 'root-1' }
  const bg = await tool.execute({ description: 'Check logs', prompt: 'Inspect app.log' }, { agent: parent, signal: new AbortController().signal })
  assert.deepEqual(bg, { kind: 'continuable', subagentId: 'child-bg-1' })
  assert.equal(continuableCalls.length, 1)
  assert.equal(continuableCalls[0].provider, 'spawn')
  assert.equal(continuableCalls[0].request.maxDepth, 1)
  assert.equal(continuableCalls[0].request.persona, SUBAGENT_WORKER_PERSONA)
  assert.deepEqual(continuableCalls[0].request.toolFilter, { exclude: [...SUBAGENT_WORKER_EXCLUDED_TOOLS] })
  assert.deepEqual(tool.output.render({}, bg), [{ type: 'text', text: 'started subagent child-bg-1' }])

  // Foreground call (`run_in_background: false`):
  const fg = await tool.execute({ description: 'Run unit check', prompt: 'Run test', run_in_background: false }, { agent: parent, signal: new AbortController().signal })
  assert.deepEqual(fg, { kind: 'foreground', runId: 'child-fg-1', output: [{ type: 'text', text: 'fg result' }] })
  assert.equal(foregroundCalls.length, 1)
  assert.equal(foregroundCalls[0].req.maxDepth, 1)
  assert.deepEqual(tool.output.render({}, fg), [{ type: 'text', text: 'fg result' }])

  dispose()
  assert.equal(registered.has(SUBAGENT_WORKER_TOOL), false)
})

// ---------------------------------------------------------------------------
// 3. HARNESS_EFFICIENCY_NOTE system prompt guidance & invariants
// ---------------------------------------------------------------------------

test('HARNESS_EFFICIENCY_NOTE: present on root interactive threads, deterministic across turns, absent on custom systemPrompt and subagents', async () => {
  assert.match(HARNESS_EFFICIENCY_NOTE, /subagent_worker/)
  assert.match(HARNESS_EFFICIENCY_NOTE, /subagent_fork/)
  assert.match(HARNESS_EFFICIENCY_NOTE, /git diff -- <paths>/)
  assert.match(HARNESS_EFFICIENCY_NOTE, /update_plan/)

  const rootCtx = new Context()
  await rootCtx.plugin(SystemPrompt, {
    includeHarnessIdentity: false,
    personaPrefix: 'You are a coding agent ({{model}}).',
    personaSuffix: 'Your working directory is {{cwd}}.',
  })

  const outcome = await new Promise((resolve, reject) => rootCtx.plugin({
    inject: ['systemPrompt'],
    apply: async (ctx) => {
      try {
        ctx.systemPrompt.variable('model', (c) => c.agent?.options.model)
        ctx.systemPrompt.variable('provider', (c) => c.agent?.options.provider)
        ctx.systemPrompt.variable('cwd', (c) => c.agent?.session.header.cwd)
        ctx.systemPrompt.section({ name: 'tool:subagent', order: ctx.systemPrompt.getSectionOrder('TOOL_SUBAGENT'), text: 'Subagent guidance.' })

        const rootAgent = { options: { provider: 'deepseek-official', model: 'deepseek-chat' }, session: { header: { cwd: '/repo' } } }
        const rootScope = createScope(ctx, rootAgent)
        const ref = createCustomRef()
        installCustomization(rootScope.ctx, ref, { efficiencyGuidance: true })

        const turn1 = await ctx.systemPrompt.assemble({ agent: rootAgent, scope: rootAgent })
        const turn2 = await ctx.systemPrompt.assemble({ agent: rootAgent, scope: rootAgent })

        // Subagent child on its own scope must NOT inherit root's efficiency guidance:
        const subAgent = { options: { provider: 'deepseek-official', model: 'deepseek-chat' }, session: { header: { origin: 'subagent', cwd: '/repo' } } }
        const subScope = createScope(ctx, subAgent)
        installSubagentSystemPrompt(subScope.ctx, ref)
        const subAssembly = await ctx.systemPrompt.assemble({ agent: subAgent, scope: subAgent })

        // Custom systemPrompt completely replaces built-in sections including efficiency guidance:
        applyCustomization(ref, { codeDesktop: { customization: { systemPrompt: 'Custom only {{model}}.' } } })
        const customAssembly = await ctx.systemPrompt.assemble({ agent: rootAgent, scope: rootAgent })

        // systemPromptPreview matches both custom and default accurately:
        const contextFor = (agent) => ({ agent, scope: agent })
        const previewCustomRes = await systemPromptPreview({ systemPrompt: ctx.systemPrompt, assembleContextFor: contextFor }, {
          agent: rootAgent, cwd: '/repo', route: {}, custom: { systemPrompt: 'Preview custom.', instructions: null },
        })
        const previewDefaultRes = await systemPromptPreview({ systemPrompt: ctx.systemPrompt, assembleContextFor: contextFor }, {
          agent: rootAgent, cwd: '/repo', route: {}, custom: { systemPrompt: null, instructions: null },
        })

        // Direct applySystemPrompt also strips EFFICIENCY_GUIDANCE_SECTION:
        const directStripped = applySystemPrompt(turn1, { systemPrompt: 'Direct custom.' })

        resolve({
          turn1Sections: turn1.sections.map((s) => s.name),
          turn1Text: renderPrompt(turn1),
          turn2Text: renderPrompt(turn2),
          subSections: subAssembly.sections.map((s) => s.name),
          subText: renderPrompt(subAssembly),
          customSections: customAssembly.sections.map((s) => s.name),
          customText: renderPrompt(customAssembly),
          previewCustomRes,
          previewDefaultRes,
          directStrippedSections: directStripped.sections.map((s) => s.name),
        })
      } catch (error) {
        reject(error)
      }
    },
  }))

  assert.equal(outcome.turn1Text, outcome.turn2Text, 'efficiency guidance keeps rendered prompt byte-identical across turns')
  assert.ok(outcome.turn1Sections.includes(EFFICIENCY_GUIDANCE_SECTION))
  assert.ok(
    outcome.turn1Sections.indexOf('tool:subagent') < outcome.turn1Sections.indexOf(EFFICIENCY_GUIDANCE_SECTION)
      && outcome.turn1Sections.indexOf(EFFICIENCY_GUIDANCE_SECTION) < outcome.turn1Sections.indexOf('deployment:persona-suffix'),
    `expected efficiency section between tool:subagent and deployment:persona-suffix: ${outcome.turn1Sections.join(', ')}`,
  )
  // This registry has no delegation tools: the note recommends none (audit-fix-deepseek.test.mjs covers the full text).
  const SHOWN_NOTE = harnessEfficiencyNote({ worker: false, subagent: false, fork: false, workflow: false })
  assert.ok(outcome.turn1Text.includes(SHOWN_NOTE))
  assert.equal(outcome.subSections.includes(EFFICIENCY_GUIDANCE_SECTION), false, 'subagent must not receive root efficiency guidance')
  assert.equal(outcome.subText.includes(HARNESS_EFFICIENCY_NOTE), false)
  assert.equal(outcome.customSections.includes(EFFICIENCY_GUIDANCE_SECTION), false, 'custom systemPrompt replaces efficiency guidance')
  assert.equal(outcome.customText, 'Custom only deepseek-chat.')
  assert.equal(outcome.directStrippedSections.includes(EFFICIENCY_GUIDANCE_SECTION), false)
  assert.equal(outcome.previewCustomRes.text, 'Preview custom.')
  assert.ok(outcome.previewCustomRes.defaultText.includes(SHOWN_NOTE))
  assert.ok(outcome.previewDefaultRes.text.includes(SHOWN_NOTE))

  // No-op safety without systemPrompt service:
  const noop = installEfficiencyGuidance({})
  assert.equal(typeof noop, 'function')
  noop()

  // orderAssemblyTools keeps subagent_worker deterministic in builtins block before MCP tools:
  const regOrder = ['bash', 'read', 'subagent', 'subagent_fork', SUBAGENT_WORKER_TOOL, 'mcp__code_desktop__ping']
  const ordered = orderAssemblyTools([...regOrder].reverse().map((name) => ({ name })), regOrder)
  assert.deepEqual(ordered.map((t) => t.name), regOrder)
})

// ---------------------------------------------------------------------------
// 4. End-to-end DeepSeek core test:
//    - Root interactive session has HARNESS_EFFICIENCY_NOTE and `subagent_worker`
//    - Custom systemPrompt strips HARNESS_EFFICIENCY_NOTE
//    - `subagent_worker` child gets ZERO MCP tools (`code_desktop`, `chrome-devtools`),
//      zero nested delegation tools, no root efficiency guidance, and projects as `spawnAgent`
//    - Regular `subagent` keeps preview tools (`screenshot`, `navigate`) and drops `show_widget`/`read_me`/`SendUserFile`
//    - Workflow member excludes `subagent_worker` too
// ---------------------------------------------------------------------------

test('e2e DeepSeek core: subagent_worker zero-MCP isolation, tightened denylist, and HARNESS_EFFICIENCY_NOTE', { timeout: 180000 }, async () => {
  const home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'cdt-ds-eff-')))
  const workspace = path.join(home, 'w')
  fs.mkdirSync(workspace)

  const token = 'eff-secret'
  const socketPath = path.join(home, 's')
  const openSockets = new Set()
  const hellos = []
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
          hellos.push(msg.session)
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
                { name: 'show_widget', description: 'Root widget', inputSchema: { type: 'object', properties: {} } },
                { name: 'read_me', description: 'Root widget docs', inputSchema: { type: 'object', properties: {} } },
                { name: 'SendUserFile', description: 'Root deliverable', inputSchema: { type: 'object', properties: {} } },
                { name: 'update_plan', description: 'Root plan', inputSchema: { type: 'object', properties: {} } },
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
    const hasTool = (name) => (body.tools ?? []).some((t) => t.name === name)
    const block = !answered && lastText.includes('RUN_WORKER_BG') && hasTool(SUBAGENT_WORKER_TOOL)
      ? { type: 'tool_use', id: `toolu_${requests.length}`, name: SUBAGENT_WORKER_TOOL, input: { description: 'bg worker scan', prompt: 'WORKER_BG_MARKER_PROMPT' } }
      : !answered && lastText.includes('RUN_WORKER') && hasTool(SUBAGENT_WORKER_TOOL)
        ? { type: 'tool_use', id: `toolu_${requests.length}`, name: SUBAGENT_WORKER_TOOL, input: { description: 'inspect worker', prompt: 'WORKER_MARKER_PROMPT', run_in_background: false } }
        : !answered && lastText.includes('RUN_GENERAL_SUBAGENT') && hasTool('subagent')
          ? { type: 'tool_use', id: `toolu_${requests.length}`, name: 'subagent', input: { description: 'inspect preview', prompt: 'GENERAL_SUBAGENT_MARKER' } }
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
      DEEPSEEK_BASE_URL: `http://127.0.0.1:${modelServer.address().port}`, DEEPSEEK_API_KEY: 'sk-eff-test',
      CODE_DESKTOP_AGENT_TOOLS_SERVER: JSON.stringify({ name: 'code_desktop', command: process.execPath, args: [SERVER_SCRIPT], env: {} }),
      CODE_DESKTOP_AGENT_TOOLS_SOCKET: socketPath, CODE_DESKTOP_AGENT_TOOLS_TOKEN: token,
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
    await call('initialize', { clientInfo: { name: 'eff_test', title: 'test', version: '0.0.0' }, capabilities: { experimentalApi: true } }, 120000)
    client.notify('initialized', {})
    const models = await call('model/list', {})
    const modelId = models.data.find((entry) => entry.isDefault)?.id ?? models.data[0]?.id

    const { thread } = await call('thread/start', { cwd: workspace, model: modelId, approvalPolicy: 'never', sandbox: 'workspace-write' })

    // 1. Root Turn 1: has HARNESS_EFFICIENCY_NOTE and subagent_worker tool:
    const { turn: t1 } = await call('turn/start', { threadId: thread.id, input: [{ type: 'text', text: 'ROOT_CHECK_1', text_elements: [] }] })
    await until(() => notes.some((n) => n.method === 'turn/completed' && n.params.turn.id === t1.id), 'turn1 completed')
    const rootReq1 = requests.find((r) => JSON.stringify(r.messages).includes('ROOT_CHECK_1'))
    assert.ok(rootReq1, 'captured root turn 1')
    const rootSys1 = JSON.stringify(rootReq1.system ?? '')
    assert.ok(rootSys1.includes('Subagent, workflow & context efficiency:'), 'root interactive thread receives HARNESS_EFFICIENCY_NOTE')
    assert.ok((rootReq1.tools ?? []).some((t) => t.name === SUBAGENT_WORKER_TOOL), 'root interactive thread exposes subagent_worker')

    // 2. Spawn zero-MCP worker (`subagent_worker`):
    const { turn: tWorker } = await call('turn/start', { threadId: thread.id, input: [{ type: 'text', text: 'RUN_WORKER', text_elements: [] }] })
    await until(() => notes.some((n) => n.method === 'turn/completed' && n.params.turn.id === tWorker.id), 'worker parent turn completed')
    const workerReq = await until(() => requests.find((r) => JSON.stringify(r.messages[0]?.content ?? '').includes('WORKER_MARKER_PROMPT')), 'worker LLM request')
    const workerTools = (workerReq.tools ?? []).map((t) => t.name)
    assert.ok(workerTools.includes('bash'), 'worker keeps builtin tools')
    assert.deepEqual(workerTools.filter((n) => n.startsWith('mcp__')), [], 'worker has ZERO MCP tools')
    for (const excluded of ['subagent', 'subagent_fork', SUBAGENT_WORKER_TOOL, 'Workflow', 'present']) {
      assert.equal(workerTools.includes(excluded), false, `worker excludes ${excluded}`)
    }
    const workerSys = JSON.stringify(workerReq.system ?? '')
    assert.ok(workerSys.includes('lightweight coding and research worker'), 'worker receives worker persona')
    assert.ok(!workerSys.includes('Subagent, workflow & context efficiency:'), 'worker omits root efficiency guidance')
    assert.ok(!workerSys.includes('Root-only code_desktop instructions'), 'worker omits code_desktop serverInstructions')
    assert.deepEqual(hellos, [thread.id], 'worker spawned no fallback code_desktop stdio server')

    // Projection check: subagent_worker projected as collabAgentToolCall spawnAgent!
    const workerCollabItem = notes.find((n) => n.method === 'item/started' && n.params.item?.type === 'collabAgentToolCall' && n.params.item.description === 'inspect worker')?.params.item
    assert.equal(workerCollabItem?.tool, 'spawnAgent')

    // 2b. Continuable background `subagent_worker` (default `run_in_background: true`) also gets zero MCP tools:
    const { turn: tWorkerBg } = await call('turn/start', { threadId: thread.id, input: [{ type: 'text', text: 'RUN_WORKER_BG', text_elements: [] }] })
    await until(() => notes.some((n) => n.method === 'turn/completed' && n.params.turn.id === tWorkerBg.id), 'bg worker parent turn completed')
    const bgWorkerReq = await until(() => requests.find((r) => JSON.stringify(r.messages[0]?.content ?? '').includes('WORKER_BG_MARKER_PROMPT')), 'bg worker LLM request')
    const bgWorkerTools = (bgWorkerReq.tools ?? []).map((t) => t.name)
    assert.ok(bgWorkerTools.includes('bash'), 'bg worker keeps builtin tools')
    assert.deepEqual(bgWorkerTools.filter((n) => n.startsWith('mcp__')), [], 'bg worker has ZERO MCP tools')
    for (const excluded of ['subagent', 'subagent_fork', SUBAGENT_WORKER_TOOL, 'Workflow', 'present']) {
      assert.equal(bgWorkerTools.includes(excluded), false, `bg worker excludes ${excluded}`)
    }
    assert.deepEqual(hellos, [thread.id], 'bg worker spawned no fallback code_desktop stdio server')

    // 3. Regular `subagent`: keeps preview tools (`screenshot`, `navigate`) and omits `show_widget`, `read_me`, `SendUserFile`, `update_plan`:
    const { turn: tSub } = await call('turn/start', { threadId: thread.id, input: [{ type: 'text', text: 'RUN_GENERAL_SUBAGENT', text_elements: [] }] })
    await until(() => notes.some((n) => n.method === 'turn/completed' && n.params.turn.id === tSub.id), 'general subagent parent turn completed')
    const generalReq = await until(() => requests.find((r) => JSON.stringify(r.messages[0]?.content ?? '').includes('GENERAL_SUBAGENT_MARKER')), 'general subagent request')
    const generalMcpTools = (generalReq.tools ?? []).map((t) => t.name).filter((n) => n.startsWith('mcp__'))
    assert.deepEqual(generalMcpTools, ['mcp__code_desktop__screenshot', 'mcp__code_desktop__navigate'])
    assert.ok(!JSON.stringify(generalReq.system ?? '').includes('Subagent, workflow & context efficiency:'), 'general subagent omits root efficiency guidance')

    // 4. Workflow member excludes `subagent_worker` and omits root efficiency guidance:
    const wfRun = await call('codeDesktop/workflow/startScript', {
      threadId: thread.id,
      script: 'export const meta={name:"wf-eff",description:"Check workflow exclusions"}; return await agent("WF_EFF_MARKER")',
    })
    await call('codeDesktop/workflow/scriptResult', { threadId: thread.id, runId: wfRun.runId, attemptId: wfRun.attemptId })
    await call('codeDesktop/workflow/releaseScript', { threadId: thread.id, runId: wfRun.runId, attemptId: wfRun.attemptId })
    const wfReq = await until(() => requests.find((r) => JSON.stringify(r.messages[0]?.content ?? '').includes('WF_EFF_MARKER')), 'workflow member request')
    const wfTools = (wfReq.tools ?? []).map((t) => t.name)
    assert.equal(wfTools.includes(SUBAGENT_WORKER_TOOL), false, 'workflow member excludes subagent_worker')
    assert.deepEqual(wfTools.filter((n) => n.startsWith('mcp__')), [], 'workflow member has zero MCP tools')
    assert.ok(!JSON.stringify(wfReq.system ?? '').includes('Subagent, workflow & context efficiency:'), 'workflow member omits root efficiency guidance')

    // 5. Thread started with a custom systemPrompt strips HARNESS_EFFICIENCY_NOTE completely:
    const { thread: customThread } = await call('thread/start', {
      cwd: workspace,
      model: modelId,
      approvalPolicy: 'never',
      sandbox: 'workspace-write',
      codeDesktop: { customization: { systemPrompt: 'ONLY_CUSTOM_SYSTEM_PROMPT' } },
    })
    const { turn: tCustom } = await call('turn/start', {
      threadId: customThread.id,
      input: [{ type: 'text', text: 'CUSTOM_PROMPT_CHECK', text_elements: [] }],
    })
    await until(() => notes.some((n) => n.method === 'turn/completed' && n.params.turn.id === tCustom.id), 'custom prompt turn completed')
    const customReq = requests.find((r) => JSON.stringify(r.messages).includes('CUSTOM_PROMPT_CHECK'))
    const customSys = JSON.stringify(customReq.system ?? '')
    assert.ok(customSys.includes('ONLY_CUSTOM_SYSTEM_PROMPT'), `got customSys=${customSys.slice(0, 400)}`)
    assert.ok(!customSys.includes('Subagent, workflow & context efficiency:'), 'custom systemPrompt completely strips efficiency guidance')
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
