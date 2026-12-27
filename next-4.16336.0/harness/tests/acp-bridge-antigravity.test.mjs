import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { PassThrough } from 'node:stream'
import antigravity, {
  ANTIGRAVITY_PROGRESS_NOTE,
  antigravityProxyEnv,
  antigravitySessionMeta,
  antigravityModelRows,
  antigravitySubagentChildren,
  antigravityToolName,
  antigravityToolPlan,
  antigravityWorkflowRun,
  clearAntigravityRateLimitCache,
  parseAntigravityContextBreakdown,
  parseAntigravityStepUsage,
  parseAntigravityUsageOutput,
  readAntigravityContextBreakdown,
  readAntigravityMaxStepIdx,
  readAntigravitySessionUsage,
  savedAntigravityKey,
} from '../packages/acp-bridge/src/agents/antigravity.js'
import { detectAdapter, adapterById } from '../packages/acp-bridge/src/agents/index.js'
import { serve } from '../packages/acp-bridge/src/server.js'

test('antigravity adapter detection by explicit id and agy binary name', () => {
  assert.equal(adapterById('antigravity')?.id, 'antigravity')
  assert.equal(detectAdapter({ CODE_DESKTOP_ACP_AGENT: 'antigravity' })?.id, 'antigravity')
  assert.equal(detectAdapter({ CODE_DESKTOP_AGENT_BINARY: '/Users/someone/.local/bin/agy' })?.id, 'antigravity')
})

test('antigravityProxyEnv aligns upper/lower case and keeps loopback in NO_PROXY', () => {
  assert.deepEqual(antigravityProxyEnv({}), {})
  const env = antigravityProxyEnv({ https_proxy: 'http://127.0.0.1:7890', NO_PROXY: 'internal.local' })
  assert.equal(env.HTTPS_PROXY, 'http://127.0.0.1:7890')
  assert.equal(env.https_proxy, 'http://127.0.0.1:7890')
  assert.match(env.NO_PROXY, /internal\.local/)
  assert.match(env.NO_PROXY, /127\.0\.0\.1/)
  assert.match(env.NO_PROXY, /localhost/)
  assert.equal(env.no_proxy, env.NO_PROXY)
})

test('antigravitySessionMeta builds _meta.antigravity.systemPrompt.append', () => {
  assert.equal(antigravitySessionMeta({}), null)
  assert.deepEqual(antigravitySessionMeta({ systemPrompt: 'Base', appendPrompt: 'Extra' }), {
    antigravity: { systemPrompt: { append: 'Base\n\nExtra' } },
  })
  assert.deepEqual(antigravitySessionMeta({ appendPrompt: 'Only append' }), {
    antigravity: { systemPrompt: { append: 'Only append' } },
  })
})

test('parseAntigravityUsageOutput parses agy -p /usage TSV into plan limit buckets', () => {
  const sample = [
    'Gemini Models\tWeekly Limit Remaining\t98%\t2026-12-08T13:01:14Z',
    'Gemini Models\tFive Hour Limit Remaining\t91%\t2026-12-01T18:01:14Z',
    'Claude and GPT models\tWeekly Limit Remaining\t100%\t1970-01-01T00:00:00Z',
    'Claude and GPT models\tFive Hour Limit Remaining\t100%\t1970-01-01T00:00:00Z',
  ].join('\n')
  const snap = parseAntigravityUsageOutput(sample)
  assert.equal(snap.limitId, 'antigravity')
  assert.equal(snap.limitName, 'Gemini Models')
  assert.equal(snap.primary.usedPercent, 9)
  assert.equal(snap.primary.windowDurationMins, 300)
  assert.equal(snap.primary.resetsAt, Math.floor(Date.parse('2026-12-01T18:01:14Z') / 1000))
  assert.equal(snap.secondary.usedPercent, 2)
  assert.equal(snap.secondary.windowDurationMins, 10080)
  assert.equal(snap.secondary.resetsAt, Math.floor(Date.parse('2026-12-08T13:01:14Z') / 1000))
  assert.equal(snap.extra.length, 1)
  assert.equal(snap.extra[0].limitName, 'Claude and GPT models')
  assert.equal(snap.extra[0].primary.usedPercent, 0)
  assert.equal(snap.extra[0].primary.resetsAt, null)
  assert.equal(snap.extra[0].secondary.usedPercent, 0)
  assert.equal(snap.extra[0].secondary.resetsAt, null)
})

test('antigravityModelRows puts orchestrator models in overflow and others in main', () => {
  const rows = antigravityModelRows([
    { id: 'gemini-4-neon', isDefault: true },
    { id: 'gemini-helium', isDefault: false },
    { id: 'claude-sonnet-5-5', isDefault: false },
    { id: 'gemini-pro-orchestrator-neon', isDefault: false },
  ])
  assert.deepEqual(rows.map((r) => [r.id, r.section]), [
    ['gemini-4-neon', 'main'],
    ['gemini-helium', 'main'],
    ['claude-sonnet-5-5', 'main'],
    ['gemini-pro-orchestrator-neon', 'overflow'],
  ])
})

test('antigravity fallbackModels and modelEfforts cover Gemini Helium reasoning levels', () => {
  assert.ok(antigravity.fallbackModels().some((model) => model.id === 'gemini-helium' && model.name === 'Gemini Helium'))
  assert.deepEqual(antigravity.modelEfforts('gemini-helium'), {
    efforts: [
      { id: 'low', name: 'Low' },
      { id: 'medium', name: 'Medium' },
      { id: 'high', name: 'High' },
      { id: 'xhigh', name: 'Extra' },
    ],
    defaultEffort: 'high',
  })
  assert.deepEqual(antigravity.modelEfforts('gemini-4-carbon')?.efforts.map((e) => e.id), ['low', 'medium', 'high'])
  assert.deepEqual(antigravity.modelEfforts('gemini-pro-orchestrator-neon'), { efforts: [], defaultEffort: null })
})

test('antigravity tool classification, update_steps plan projection, and run_workflow card projection', () => {
  assert.deepEqual(antigravity.clientCapabilities.elicitation, { form: {} })
  assert.equal(antigravityToolName({ _meta: { toolName: 'run_workflow' } }), 'run_workflow')
  assert.equal(antigravityToolName({ toolCallId: 'invoke_subagent-123' }), 'invoke_subagent')
  assert.equal(antigravityToolName({ toolCallId: 'call_12510615755937209774', title: 'Run update_steps' }), 'update_steps')
  assert.equal(antigravityToolName({ toolCallId: 'call_11246834638280512906', title: 'Run manage_task' }), 'manage_task')
  assert.equal(antigravityToolName({ toolCallId: 'call_2562686137024691322', title: 'Run mcp_code_desktop_list_sessions' }), 'mcp_code_desktop_list_sessions')
  assert.equal(antigravityToolName({ toolCallId: 'call_999', title: 'Run mcp_chrome-devtools_list_pages' }), 'mcp_chrome-devtools_list_pages')

  assert.deepEqual(
    antigravity.classify({ toolCallId: 'call_1', title: 'Run update_steps' }),
    { type: 'other', tool: 'update_steps' },
  )
  assert.deepEqual(
    antigravity.classify({ toolCallId: 'call_2', title: 'Run manage_task' }),
    { type: 'other', tool: 'manage_task' },
  )
  assert.deepEqual(
    antigravity.classify({ toolCallId: 'call_3', title: 'Run mcp_code_desktop_list_sessions' }, { mcpServerNames: () => ['code_desktop'] }),
    { type: 'mcp', server: 'code_desktop', tool: 'list_sessions' },
  )
  assert.deepEqual(
    antigravity.classify({ toolCallId: 'call_4', title: 'Run mcp_chrome-devtools_list_pages' }, { mcpServerNames: () => ['code_desktop'] }),
    { type: 'mcp', server: 'chrome-devtools', tool: 'list_pages' },
  )
  assert.equal(antigravity.appToolsInstructions(), ANTIGRAVITY_PROGRESS_NOTE)
  assert.match(ANTIGRAVITY_PROGRESS_NOTE, /Task list \(`update_steps`\)/)
  assert.match(ANTIGRAVITY_PROGRESS_NOTE, /collapsed from the user/i)
  assert.match(ANTIGRAVITY_PROGRESS_NOTE, /real milestones/i)
  assert.match(ANTIGRAVITY_PROGRESS_NOTE, /~5–6 tool rounds/i)
  assert.match(ANTIGRAVITY_PROGRESS_NOTE, /strictly ONE short sentence/i)
  assert.match(ANTIGRAVITY_PROGRESS_NOTE, /<subagent_reminder>/)
  assert.match(ANTIGRAVITY_PROGRESS_NOTE, /`finish` workflow-result tool/)
  assert.match(ANTIGRAVITY_PROGRESS_NOTE, /run_workflow/)
  assert.match(ANTIGRAVITY_PROGRESS_NOTE, /type_name="research"/)
  assert.match(ANTIGRAVITY_PROGRESS_NOTE, /define_subagent/)
  assert.match(ANTIGRAVITY_PROGRESS_NOTE, /EnableMCPTools:\s*false/)
  assert.match(ANTIGRAVITY_PROGRESS_NOTE, /"inherit"/)
  assert.match(ANTIGRAVITY_PROGRESS_NOTE, /\.system_generated\/steps\//)
  assert.match(ANTIGRAVITY_PROGRESS_NOTE, /StartLine/)
  assert.doesNotMatch(ANTIGRAVITY_PROGRESS_NOTE, /Model:\s*"flash"|model:\s*"flash"/)
  assert.doesNotMatch(ANTIGRAVITY_PROGRESS_NOTE, /keep it sparse|Stay silent/i)

  const planFromRunTitle = antigravityToolPlan({
    toolCallId: 'call_12510615755937209774',
    title: 'Run update_steps',
    rawInput: {
      steps: [
        { title: 'Inspect files', status: 'done' },
        { title: 'Edit bridge', status: 'in_progress' },
      ],
    },
  })
  assert.deepEqual(planFromRunTitle, [
    { content: 'Inspect files', status: 'completed', priority: 'medium' },
    { content: 'Edit bridge', status: 'in_progress', priority: 'medium' },
  ])

  assert.deepEqual(
    antigravity.classify({ _meta: { toolName: 'invoke_subagent' }, rawInput: { Role: 'Code Reviewer', Prompt: 'Check diff' } }),
    { type: 'subagent', prompt: 'Check diff', label: 'Code Reviewer' },
  )
  assert.deepEqual(
    antigravity.classify({ _meta: { toolName: 'swarm' }, rawInput: { action: 'add', name: 'worker-1', brief: 'Fan out' } }),
    { type: 'subagent', prompt: 'Fan out', label: 'worker-1' },
  )
  for (const action of ['status', 'models', 'title', 'kill', 'model']) {
    assert.deepEqual(
      antigravity.classify({ _meta: { toolName: 'swarm' }, rawInput: { action, title: 'Audit Swarm' } }),
      { type: 'other', tool: 'swarm' },
      `swarm(action: ${action}) is a control call, not a subagent launch`,
    )
  }
  assert.deepEqual(
    antigravity.classify({ _meta: { toolName: 'search_web' }, rawInput: { query: 'acp spec' } }),
    { type: 'webSearch' },
  )

  const plan = antigravityToolPlan({
    _meta: { toolName: 'update_steps' },
    rawInput: {
      steps: [
        { title: 'Inspect files', status: 'done' },
        { title: 'Edit adapter', status: 'in_progress' },
        { title: 'Old step', status: 'skipped' },
        { title: 'Broken step', status: 'failed' },
      ],
    },
  })
  assert.deepEqual(plan, [
    { content: 'Inspect files', status: 'completed', priority: 'medium' },
    { content: 'Edit adapter', status: 'in_progress', priority: 'medium' },
    { content: '~~Old step~~', status: 'completed', priority: 'medium' },
    { content: '[failed] Broken step', status: 'completed', priority: 'medium' },
  ])

  const call = {
    toolCallId: 'wf-1',
    _meta: { toolName: 'run_workflow' },
    rawInput: {
      Description: 'Review all modules',
      Script: 'with phase("Scan"):\n  pass\nwith phase("Aggregate"):\n  pass\n',
    },
  }
  const running = antigravityWorkflowRun(call, null, { time: 1000 })
  assert.equal(running.status, 'running')
  assert.equal(running.name, 'Review all modules')
  assert.deepEqual(running.workflowProgress.map((p) => p.title), ['Scan', 'Aggregate'])

  const done = antigravityWorkflowRun(call, running, { time: 2500, done: true, failed: false, output: 'All done' })
  assert.equal(done.status, 'completed')
  assert.equal(done.durationMs, 1500)
})

test('antigravity usage parsing from SQLite steps.metadata protobuf (offline synthetic DB)', async () => {
  const { DatabaseSync } = await import('node:sqlite')
  const encodeVarint = (n) => {
    const out = []
    let v = n
    while (v >= 0x80) { out.push((v & 0x7f) | 0x80); v = Math.floor(v / 128) }
    out.push(v)
    return Buffer.from(out)
  }
  const fieldVarint = (fn, val) => Buffer.concat([encodeVarint((fn << 3) | 0), encodeVarint(val)])
  const fieldBytes = (fn, buf) => Buffer.concat([encodeVarint((fn << 3) | 2), encodeVarint(buf.length), buf])

  const tsSec = 1796135259
  const usageMsg = Buffer.concat([
    fieldVarint(1, 1532),
    fieldVarint(2, 4000),   // uncached input
    fieldVarint(3, 900),    // total output
    fieldVarint(5, 30000),  // cached input
    fieldVarint(9, 350),    // reasoning output
    fieldVarint(10, 550),   // response output
  ])
  const metaBlob = Buffer.concat([
    fieldBytes(1, fieldVarint(1, tsSec)),
    fieldBytes(8, fieldVarint(1, tsSec + 2)),
    fieldBytes(9, usageMsg),
  ])

  const parsed = parseAntigravityStepUsage(metaBlob)
  assert.deepEqual(parsed, {
    inputTokens: 34000,
    cachedInputTokens: 30000,
    outputTokens: 900,
    reasoningOutputTokens: 350,
    startedAtMs: tsSec * 1000,
    completedAtMs: (tsSec + 2) * 1000,
  })

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-usage-'))
  try {
    const convDir = path.join(tmp, '.gemini', 'antigravity-cli', 'conversations')
    fs.mkdirSync(convDir, { recursive: true })
    const dbPath = path.join(convDir, 'sess-u1.db')
    const db = new DatabaseSync(dbPath)
    db.exec('CREATE TABLE steps (idx INTEGER PRIMARY KEY, metadata BLOB); CREATE TABLE gen_metadata (idx INTEGER PRIMARY KEY, data BLOB);')
    const genBlob = fieldBytes(3, fieldBytes(28, Buffer.from('gemini-4-neon-high')))
    db.prepare('INSERT INTO gen_metadata (idx, data) VALUES (0, ?)').run(genBlob)
    db.prepare('INSERT INTO steps (idx, metadata) VALUES (1, ?)').run(metaBlob)
    db.close()

    const ctx = { env: { HOME: tmp } }
    const turn = antigravity.turnUsage(null, { ctx, thread: { id: 'sess-u1', model: 'gemini-4-neon' }, since: (tsSec - 10) * 1000 })
    assert.equal(turn.model, 'gemini-4-neon')
    assert.equal(turn.usage.inputTokens, 34000)
    assert.equal(turn.usage.cachedInputTokens, 30000)
    assert.equal(turn.usage.outputTokens, 900)
    assert.equal(turn.usage.reasoningOutputTokens, 350)

    const ctxUsage = antigravity.contextUsage(ctx, 'sess-u1')
    assert.equal(ctxUsage.used, 34900)
    assert.equal(ctxUsage.cached, 30000)
    assert.equal(ctxUsage.reasoning, 350)

    const first = antigravity.usageRecords(ctx, null)
    assert.equal(first.records.length, 1)
    assert.equal(first.records[0].key, 'sess-u1:1')
    assert.equal(first.records[0].models['gemini-4-neon'].inputTokens, 34000)
    const second = antigravity.usageRecords(ctx, first.cursor)
    assert.equal(second.records.length, 0)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('antigravity account, connectProvider and logout (offline mock)', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-acct-'))
  try {
    const home = path.join(tmp, 'home')
    const stateDir = path.join(tmp, 'state')
    fs.mkdirSync(home, { recursive: true })
    const ctx = { env: { HOME: home }, stateDir, fetch: async () => ({ ok: true, status: 200 }) }

    assert.equal(antigravity.account(ctx).kind, null)

    await antigravity.connectProvider(ctx, { template: 'gemini-api-key', apiKey: 'AIza-test-key' })
    assert.equal(savedAntigravityKey(ctx), 'AIza-test-key')
    assert.equal(antigravity.account(ctx).kind, 'apiKey')
    assert.equal(antigravity.launch(ctx, { threadDir: path.join(tmp, 't1') }).env.GEMINI_API_KEY, 'AIza-test-key')

    await antigravity.logout(ctx)
    assert.equal(savedAntigravityKey(ctx), null)

    const credDir = path.join(home, 'Library', 'Application Support', 'antigravity')
    fs.mkdirSync(credDir, { recursive: true })
    fs.writeFileSync(path.join(credDir, 'credential-user-scope'), 'user\n')
    assert.equal(antigravity.account(ctx).kind, 'oauth')
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('acp-bridge with fake agy acp script: initialize, model/list, thread/start with _meta, thread/list, close', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-bridge-'))
  const fakeBin = path.join(tmp, 'agy')
  const stateDir = path.join(tmp, 'state')
  const metaLog = path.join(tmp, 'meta.json')
  fs.writeFileSync(fakeBin, `#!/usr/bin/env node
import fs from 'node:fs'
import readline from 'node:readline'
const rl = readline.createInterface({ input: process.stdin })
const send = (obj) => process.stdout.write(JSON.stringify(obj) + '\\n')
let closed = []
rl.on('line', (line) => {
  if (!line.trim()) return
  const msg = JSON.parse(line)
  if (msg.method === 'initialize') {
    send({
      jsonrpc: '2.0', id: msg.id, result: {
        protocolVersion: 1,
        agentInfo: { name: 'Antigravity ACP Server', version: '1.5.21' },
        agentCapabilities: {
          loadSession: true,
          promptCapabilities: { image: true, audio: false },
          sessionCapabilities: { resume: {}, close: {}, load: {}, list: {}, additionalDirectories: {} },
          auth: { logout: {} },
          _meta: { antigravity: { tier: true, systemPrompt: { append: true } } },
        },
        authMethods: [{ id: 'oauth-personal', name: 'Log in with Google' }, { id: 'gemini-api-key', name: 'Gemini API key' }],
      }
    })
  } else if (msg.method === 'session/new') {
    fs.writeFileSync(${JSON.stringify(metaLog)}, JSON.stringify(msg.params?._meta ?? null))
    send({
      jsonrpc: '2.0', id: msg.id, result: {
        sessionId: 'sess-agy-1',
        models: {
          currentModelId: 'gemini-4-neon-high',
          availableModels: [
            { modelId: 'gemini-4-neon-high', name: 'Gemini 4 Neon (High)' },
            { modelId: 'gemini-4-neon-low', name: 'Gemini 4 Neon (Low)' },
          ],
        },
        modes: { currentModeId: 'default', availableModes: [{ id: 'default', name: 'Default' }, { id: 'plan', name: 'Plan' }] },
        configOptions: [
          { id: 'model', name: 'Model', category: 'model', type: 'select', currentValue: 'gemini-4-neon', options: [
            { value: 'gemini-4-neon', name: 'Gemini 4 Neon' },
            { value: 'claude-sonnet-5-5', name: 'Claude Sonnet 5.5' },
          ] },
          { id: 'thought_level', name: 'Thinking Level', category: 'thought_level', type: 'select', currentValue: 'high', options: [
            { value: 'low', name: 'Low' }, { value: 'high', name: 'High' },
          ] },
        ],
      }
    })
  } else if (msg.method === 'session/set_config_option') {
    const val = msg.params?.value
    send({
      jsonrpc: '2.0', id: msg.id, result: {
        configOptions: [
          { id: 'model', name: 'Model', category: 'model', type: 'select', currentValue: val, options: [
            { value: 'gemini-4-neon', name: 'Gemini 4 Neon' },
            { value: 'claude-sonnet-5-5', name: 'Claude Sonnet 5.5' },
          ] },
          { id: 'thought_level', name: 'Thinking Level', category: 'thought_level', type: 'select', currentValue: 'medium', options: [
            { value: 'low', name: 'Low' }, { value: 'medium', name: 'Medium' }, { value: 'high', name: 'High' },
          ] },
        ],
      }
    })
  } else if (msg.method === 'session/list') {
    send({ jsonrpc: '2.0', id: msg.id, result: { sessions: [{ sessionId: 'sess-agy-existing', cwd: ${JSON.stringify(tmp)}, title: 'Existing Session', updatedAt: new Date().toISOString() }] } })
  } else if (msg.method === 'session/close') {
    closed.push(msg.params?.sessionId)
    send({ jsonrpc: '2.0', id: msg.id, result: {} })
  } else {
    send({ jsonrpc: '2.0', id: msg.id, result: {} })
  }
})
`, { mode: 0o755 })

  const input = new PassThrough()
  const output = new PassThrough()
  const server = serve({
    input,
    output,
    adapter: antigravity,
    env: {
      ...process.env,
      HOME: tmp,
      CODE_DESKTOP_ACP_AGENT: 'antigravity',
      CODE_DESKTOP_AGENT_BINARY: fakeBin,
      CODE_DESKTOP_AGENT_VERSION: '1.5.21',
      CODE_DESKTOP_BRIDGE_STATE: stateDir,
    },
    log: () => {},
  })

  let buf = ''
  const pending = new Map()
  output.on('data', (chunk) => {
    buf += chunk.toString()
    let idx
    while ((idx = buf.indexOf('\n')) !== -1) {
      const line = buf.slice(0, idx).trim()
      buf = buf.slice(idx + 1)
      if (!line) continue
      const msg = JSON.parse(line)
      if (msg.id && pending.has(msg.id)) {
        const p = pending.get(msg.id)
        pending.delete(msg.id)
        if (msg.error) p.reject(new Error(msg.error.message))
        else p.resolve(msg.result)
      }
    }
  })
  let seq = 1
  const call = (method, params = {}) => new Promise((resolve, reject) => {
    const id = seq++
    pending.set(id, { resolve, reject })
    input.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n')
  })

  try {
    const init = await call('initialize', { clientInfo: { name: 'test', version: '0.1.0' } })
    assert.equal(init.engine, 'antigravity')
    assert.equal(init.capabilities.deleteHistory, true)

    const models = await call('model/list', {})
    assert.deepEqual(models.data.map((m) => m.id), ['gemini-4-neon', 'claude-sonnet-5-5'])
    assert.ok(models.data[0].supportedReasoningEfforts.length >= 2)

    const started = await call('thread/start', {
      cwd: tmp,
      codeDesktop: { customization: { instructions: 'Always answer concisely.' } },
    })
    assert.equal(started.thread.id, 'sess-agy-1')
    const sentMeta = JSON.parse(fs.readFileSync(metaLog, 'utf8'))
    assert.deepEqual(sentMeta, { antigravity: { systemPrompt: { append: 'Always answer concisely.' } } })

    const listed = await call('thread/list', {})
    assert.ok(listed.data.some((t) => t.id === 'sess-agy-existing'))

    await call('thread/unsubscribe', { threadId: 'sess-agy-1' })
  } finally {
    await server.shutdown()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('antigravity rateLimits deduplicates in-flight spawns, persists disk cache, supports SWR and force refresh', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-rl-'))
  const home = path.join(tmp, 'home')
  const stateDir = path.join(tmp, 'state')
  const credDir = path.join(home, 'Library', 'Application Support', 'antigravity')
  fs.mkdirSync(credDir, { recursive: true })
  fs.writeFileSync(path.join(credDir, 'credential-user-scope'), 'user\n')
  const countFile = path.join(tmp, 'count.txt')
  const fakeAgy = path.join(tmp, 'agy')
  fs.writeFileSync(fakeAgy, `#!/usr/bin/env node
import fs from 'node:fs'
const n = (fs.existsSync(${JSON.stringify(countFile)}) ? Number(fs.readFileSync(${JSON.stringify(countFile)}, 'utf8')) : 0) + 1
fs.writeFileSync(${JSON.stringify(countFile)}, String(n))
setTimeout(() => {
  process.stdout.write('Gemini Models\\tFive Hour Limit Remaining\\t' + (100 - n * 5) + '%\\t2026-12-02T18:01:14Z\\n')
  process.stdout.write('Gemini Models\\tWeekly Limit Remaining\\t95%\\t2026-12-08T13:01:14Z\\n')
  // Deliberately stay alive for 2s to verify early stdout resolution doesn't wait for exit
  setTimeout(() => process.exit(0), 2000)
}, 40)
`, { mode: 0o755 })

  const refreshed = []
  const ctx = {
    env: { ...process.env, HOME: home },
    stateDir,
    commandLine: (args) => ({ command: fakeAgy, args }),
    onRateLimitsRefreshed: (snap) => refreshed.push(snap),
  }

  try {
    clearAntigravityRateLimitCache(ctx)
    const t0 = performance.now()
    // 1. Concurrent cold calls deduplicate into a single spawn and resolve well before the 2s exit delay.
    const [a, b] = await Promise.all([antigravity.rateLimits(ctx), antigravity.rateLimits(ctx)])
    const elapsed = performance.now() - t0
    assert.equal(a?.primary?.usedPercent, 5)
    assert.equal(b?.primary?.usedPercent, 5)
    assert.equal(Number(fs.readFileSync(countFile, 'utf8')), 1)
    assert.ok(elapsed < 1800, `expected early stdout resolution (<1800ms), got ${Math.round(elapsed)}ms`)

    // 2. Subsequent call within TTL hits cache with 0 spawns.
    const c = await antigravity.rateLimits(ctx)
    assert.equal(c?.primary?.usedPercent, 5)
    assert.equal(Number(fs.readFileSync(countFile, 'utf8')), 1)

    // 3. Stale disk cache returns immediately and triggers a background SWR refresh.
    const cacheFile = path.join(stateDir, 'antigravity-rate-limits.json')
    const saved = JSON.parse(fs.readFileSync(cacheFile, 'utf8'))
    saved.at = Date.now() - 120_000
    fs.writeFileSync(cacheFile, JSON.stringify(saved))
    // Clear only in-memory cache by resetting via another home? Simulate restart by touching memory via logout-free path:
    // Use force: false after writing stale entry and calling clearAntigravityRateLimitCache? No, that deletes the file.
    // Instead re-write stale file after clearing.
    clearAntigravityRateLimitCache(ctx)
    fs.writeFileSync(cacheFile, JSON.stringify(saved))
    const tSwr = performance.now()
    const swr = await antigravity.rateLimits(ctx)
    assert.equal(swr?.primary?.usedPercent, 5)
    assert.ok(performance.now() - tSwr < 100, 'stale disk cache returns immediately')
    // Wait for background refresh to complete and notify onRateLimitsRefreshed.
    for (let i = 0; i < 40 && refreshed.length < 2; i++) await new Promise((r) => setTimeout(r, 25))
    assert.equal(Number(fs.readFileSync(countFile, 'utf8')), 2)
    assert.equal(refreshed.at(-1)?.primary?.usedPercent, 10)

    // 4. Explicit force bypasses fresh cache and fetches live.
    const forced = await antigravity.rateLimits(ctx, { force: true })
    assert.equal(forced?.primary?.usedPercent, 15)
    assert.equal(Number(fs.readFileSync(countFile, 'utf8')), 3)
  } finally {
    clearAntigravityRateLimitCache(ctx)
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('antigravity spare host: a warm process (session/list) takes the next thread/start, with that thread\'s own _meta', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-spare-'))
  const fakeBin = path.join(tmp, 'agy')
  const log = path.join(tmp, 'log.jsonl')
  fs.writeFileSync(fakeBin, `#!/usr/bin/env node
import fs from 'node:fs'
import readline from 'node:readline'
const note = (entry) => fs.appendFileSync(${JSON.stringify(log)}, JSON.stringify({ pid: process.pid, ...entry }) + '\\n')
note({ event: 'spawn' })
const send = (obj) => process.stdout.write(JSON.stringify(obj) + '\\n')
let n = 0
readline.createInterface({ input: process.stdin }).on('line', (line) => {
  if (!line.trim()) return
  const msg = JSON.parse(line)
  if (msg.id == null) return
  note({ event: msg.method, meta: msg.params?._meta ?? null })
  if (msg.method === 'initialize') send({ jsonrpc: '2.0', id: msg.id, result: { protocolVersion: 1, agentCapabilities: { loadSession: true, sessionCapabilities: { list: {}, close: {}, resume: {} } }, authMethods: [] } })
  else if (msg.method === 'session/new') send({ jsonrpc: '2.0', id: msg.id, result: { sessionId: 'sess-' + process.pid + '-' + (++n), modes: { currentModeId: 'default', availableModes: [{ id: 'default', name: 'Default' }] } } })
  else if (msg.method === 'session/list') send({ jsonrpc: '2.0', id: msg.id, result: { sessions: [] } })
  else send({ jsonrpc: '2.0', id: msg.id, result: {} })
})
`, { mode: 0o755 })
  const input = new PassThrough()
  const output = new PassThrough()
  const server = serve({ input, output, adapter: antigravity, log: () => {},
    env: { ...process.env, HOME: tmp, CODE_DESKTOP_ACP_AGENT: 'antigravity', CODE_DESKTOP_AGENT_BINARY: fakeBin, CODE_DESKTOP_AGENT_VERSION: '1.5.21', CODE_DESKTOP_BRIDGE_STATE: path.join(tmp, 'state') } })
  let buf = ''
  const pending = new Map()
  output.on('data', (chunk) => {
    buf += chunk.toString()
    let idx
    while ((idx = buf.indexOf('\n')) !== -1) {
      const line = buf.slice(0, idx).trim()
      buf = buf.slice(idx + 1)
      if (!line) continue
      const msg = JSON.parse(line)
      if (msg.id && pending.has(msg.id)) { const p = pending.get(msg.id); pending.delete(msg.id); msg.error ? p.reject(new Error(msg.error.message)) : p.resolve(msg.result) }
    }
  })
  let seq = 1
  const call = (method, params = {}) => new Promise((resolve, reject) => { const id = seq++; pending.set(id, { resolve, reject }); input.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n') })
  const entries = () => fs.readFileSync(log, 'utf8').trim().split('\n').map((line) => JSON.parse(line))
  const waitFor = async (check) => { for (let i = 0; i < 200; i++) { if (check()) return; await new Promise((r) => setTimeout(r, 25)) } throw new Error('timed out') }
  try {
    await call('initialize', { clientInfo: { name: 'test', version: '0.1.0' } })
    const first = await call('thread/start', { cwd: tmp, codeDesktop: { customization: { instructions: 'First.' } } })
    // A second process starts and is warmed with session/list (no session is created on it).
    await waitFor(() => entries().some((e) => e.event === 'session/list' && !first.thread.id.startsWith(`sess-${e.pid}-`)))
    const sparePid = entries().find((e) => e.event === 'session/list' && !first.thread.id.startsWith(`sess-${e.pid}-`)).pid
    assert.equal(entries().filter((e) => e.pid === sparePid && e.event === 'session/new').length, 0)
    const second = await call('thread/start', { cwd: tmp, codeDesktop: { customization: { instructions: 'Second.' } } })
    assert.ok(second.thread.id.startsWith(`sess-${sparePid}-`), 'the warm spare served the second thread/start')
    const created = entries().find((e) => e.pid === sparePid && e.event === 'session/new')
    assert.deepEqual(created.meta, { antigravity: { systemPrompt: { append: 'Second.' } } })
    // A new spare warms for the next one; the first thread's process is not reused for it.
    await waitFor(() => new Set(entries().filter((e) => e.event === 'spawn').map((e) => e.pid)).size === 3)
  } finally {
    await server.shutdown()
  }
  // Shutdown stops every process, the spare included.
  const pids = [...new Set(entries().filter((e) => e.event === 'spawn').map((e) => e.pid))]
  await waitFor(() => pids.every((pid) => { try { process.kill(pid, 0); return false } catch { return true } }))
  fs.rmSync(tmp, { recursive: true, force: true })
})

test('antigravity spare host serves a New session in another folder (Bypass), never across folders in Auto (workspace-write)', async () => {
  const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'agy-spare-any-')))
  const folderA = path.join(tmp, 'project-a')
  const folderB = path.join(tmp, 'project-b')
  fs.mkdirSync(folderA)
  fs.mkdirSync(folderB)
  const fakeBin = path.join(tmp, 'agy')
  const log = path.join(tmp, 'log.jsonl')
  fs.writeFileSync(fakeBin, `#!/usr/bin/env node
import fs from 'node:fs'
import readline from 'node:readline'
const note = (entry) => fs.appendFileSync(${JSON.stringify(log)}, JSON.stringify({ pid: process.pid, ...entry }) + '\\n')
note({ event: 'spawn', cwd: process.cwd() })
const send = (obj) => process.stdout.write(JSON.stringify(obj) + '\\n')
let n = 0
readline.createInterface({ input: process.stdin }).on('line', (line) => {
  if (!line.trim()) return
  const msg = JSON.parse(line)
  if (msg.id == null) return
  note({ event: msg.method, cwd: msg.params?.cwd ?? null })
  if (msg.method === 'initialize') send({ jsonrpc: '2.0', id: msg.id, result: { protocolVersion: 1, agentCapabilities: { loadSession: true, sessionCapabilities: { list: {}, close: {}, resume: {} } }, authMethods: [] } })
  else if (msg.method === 'session/new') send({ jsonrpc: '2.0', id: msg.id, result: { sessionId: 'sess-' + process.pid + '-' + (++n), modes: { currentModeId: 'default', availableModes: [{ id: 'default', name: 'Default' }] } } })
  else if (msg.method === 'session/list') send({ jsonrpc: '2.0', id: msg.id, result: { sessions: [] } })
  else send({ jsonrpc: '2.0', id: msg.id, result: {} })
})
`, { mode: 0o755 })
  const input = new PassThrough()
  const output = new PassThrough()
  const server = serve({ input, output, adapter: antigravity, log: () => {},
    env: { ...process.env, HOME: tmp, CODE_DESKTOP_ACP_AGENT: 'antigravity', CODE_DESKTOP_AGENT_BINARY: fakeBin, CODE_DESKTOP_AGENT_VERSION: '1.5.30', CODE_DESKTOP_BRIDGE_STATE: path.join(tmp, 'state') } })
  let buf = ''
  const pending = new Map()
  output.on('data', (chunk) => {
    buf += chunk.toString()
    let idx
    while ((idx = buf.indexOf('\n')) !== -1) {
      const line = buf.slice(0, idx).trim()
      buf = buf.slice(idx + 1)
      if (!line) continue
      const msg = JSON.parse(line)
      if (msg.id && pending.has(msg.id)) { const p = pending.get(msg.id); pending.delete(msg.id); msg.error ? p.reject(new Error(msg.error.message)) : p.resolve(msg.result) }
    }
  })
  let seq = 1
  const call = (method, params = {}) => new Promise((resolve, reject) => { const id = seq++; pending.set(id, { resolve, reject }); input.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n') })
  const entries = () => (fs.existsSync(log) ? fs.readFileSync(log, 'utf8').trim().split('\n').filter(Boolean).map((line) => JSON.parse(line)) : [])
  const waitFor = async (check) => { for (let i = 0; i < 400; i++) { if (check()) return; await new Promise((r) => setTimeout(r, 25)) } throw new Error('timed out') }
  const pidOf = (threadId) => Number(threadId.split('-')[1])
  const warmSpareBesides = (used) => entries().find((e) => e.event === 'session/list' && !used.has(e.pid))?.pid
  const bypass = { approvalPolicy: 'never', sandbox: 'danger-full-access', codeDesktop: { permissionMode: 'bypass', afterPlan: 'bypass' } }
  const auto = { approvalPolicy: 'on-request', sandbox: 'workspace-write', codeDesktop: { permissionMode: 'auto', afterPlan: 'auto' } }
  try {
    await call('initialize', { clientInfo: { name: 'test', version: '0.1.0' } })
    // Bypass: the spare warmed in project A takes a New session in project B, and the session gets B as its folder.
    const first = await call('thread/start', { cwd: folderA, ...bypass })
    const used = new Set([pidOf(first.thread.id)])
    await waitFor(() => warmSpareBesides(used))
    const spareA = warmSpareBesides(used)
    assert.equal(entries().find((e) => e.pid === spareA && e.event === 'spawn').cwd, folderA)
    const second = await call('thread/start', { cwd: folderB, ...bypass })
    assert.equal(pidOf(second.thread.id), spareA, 'the warm spare served a New session in another folder')
    assert.equal(entries().find((e) => e.pid === spareA && e.event === 'session/new').cwd, folderB)
    used.add(spareA)
    // The next spare warms (Bypass, from project B); Auto doesn't take it either way.
    await waitFor(() => warmSpareBesides(used))
    used.add(warmSpareBesides(used))

    // Auto (workspace-write): the Seatbelt profile names the folder, so a spare warmed for B never serves A.
    const third = await call('thread/start', { cwd: folderB, ...auto })
    assert.ok(!used.has(pidOf(third.thread.id)), 'Auto never takes a Bypass spare')
    used.add(pidOf(third.thread.id))
    await waitFor(() => warmSpareBesides(used))
    const spareB = warmSpareBesides(used)
    assert.equal(entries().find((e) => e.pid === spareB && e.event === 'spawn').cwd, folderB)
    const fourth = await call('thread/start', { cwd: folderA, ...auto })
    assert.ok(pidOf(fourth.thread.id) !== spareB && !used.has(pidOf(fourth.thread.id)), 'an Auto spare stays with its own folder')
    // Same folder in Auto still reuses its spare.
    await waitFor(() => warmSpareBesides(new Set([...used, spareB, pidOf(fourth.thread.id)])))
    const spareA2 = warmSpareBesides(new Set([...used, spareB, pidOf(fourth.thread.id)]))
    const fifth = await call('thread/start', { cwd: folderA, ...auto })
    assert.equal(pidOf(fifth.thread.id), spareA2, 'an Auto spare serves a New session in its own folder')
  } finally {
    await server.shutdown()
  }
  const pids = [...new Set(entries().filter((e) => e.event === 'spawn').map((e) => e.pid))]
  await waitFor(() => pids.every((pid) => { try { process.kill(pid, 0); return false } catch { return true } }))
  fs.rmSync(tmp, { recursive: true, force: true })
})

// agy 1.5.21 (measured 12-02): run_command backgrounds after WaitMsBeforeAsync, session/prompt then waits for every
// background task (a new prompt releases it at once), session/cancel kills them. This fake does the same and writes
// conversations/<id>.db the way agy does (last step a finished planner response 15/3, run_command 132/2 while it runs).
test('antigravity background command: the turn ends once agy is idle, the command is a Background task, its end is a turn of its own', async () => {
  const { LineTransport } = await import('../packages/acp-bridge/src/transport.js')
  const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'agy-bg-')))
  const fakeBin = path.join(tmp, 'agy')
  const db = path.join(tmp, '.gemini', 'antigravity-cli', 'conversations', 'sess-bg.db')
  fs.mkdirSync(path.dirname(db), { recursive: true })
  fs.writeFileSync(fakeBin, `#!/usr/bin/env node
import readline from 'node:readline'
import { spawn } from 'node:child_process'
import { DatabaseSync } from 'node:sqlite'
const send = (obj) => process.stdout.write(JSON.stringify(obj) + '\\n')
const update = (u) => send({ jsonrpc: '2.0', method: 'session/update', params: { sessionId: 'sess-bg', update: u } })
const say = (text) => update({ sessionUpdate: 'agent_message_chunk', content: { type: 'text', text } })
const steps = []
const writeSteps = () => {
  const d = new DatabaseSync(${JSON.stringify(db)})
  d.exec('CREATE TABLE IF NOT EXISTS steps (idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, metadata BLOB)')
  d.exec('DELETE FROM steps')
  const insert = d.prepare('INSERT INTO steps (idx, step_type, status) VALUES (?, ?, ?)')
  steps.forEach((s, i) => insert.run(i, s[0], s[1]))
  d.close()
}
let open = []
let job = null
const release = () => { for (const id of open.splice(0)) send({ jsonrpc: '2.0', id, result: { stopReason: 'end_turn' } }) }
readline.createInterface({ input: process.stdin }).on('line', (line) => {
  if (!line.trim()) return
  const msg = JSON.parse(line)
  if (msg.method === 'initialize') return send({ jsonrpc: '2.0', id: msg.id, result: { protocolVersion: 1, agentCapabilities: { loadSession: true, promptCapabilities: {} }, authMethods: [] } })
  if (msg.method === 'session/new') return send({ jsonrpc: '2.0', id: msg.id, result: { sessionId: 'sess-bg' } })
  if (msg.method !== 'session/prompt') return msg.id != null && send({ jsonrpc: '2.0', id: msg.id, result: {} })
  const text = msg.params.prompt.map((b) => b.text ?? '').join('')
  if (text.includes('build')) {
    steps.push([14, 3], [15, 3], [132, 2])
    writeSteps()
    job = spawn('sleep', ['30'], { detached: true, stdio: 'ignore' })
    update({ sessionUpdate: 'tool_call', toolCallId: 'call_1', name: 'run_command', kind: 'execute', status: 'in_progress', title: 'sleep 30', rawInput: { CommandLine: 'sleep 30', WaitMsBeforeAsync: 500 } })
    open.push(msg.id)
    job.on('exit', () => {
      steps[2] = [132, 6]
      steps.push([101, 3], [15, 3])
      writeSteps()
      update({ sessionUpdate: 'tool_call_update', toolCallId: 'call_1', name: 'run_command', status: 'failed', title: 'sleep 30' })
      say('Build stopped.')
      setTimeout(release, 300)
    })
    setTimeout(() => { say('Started it in the background.'); steps.push([15, 3]); writeSteps() }, 600)
  } else if (open.length) {
    release()
    open.push(msg.id)
    say('PONG')
    steps.push([14, 3], [15, 3])
    writeSteps()
  } else {
    say('ok')
    send({ jsonrpc: '2.0', id: msg.id, result: { stopReason: 'end_turn' } })
  }
})
`, { mode: 0o755 })

  const toServer = new PassThrough()
  const toClient = new PassThrough()
  const server = serve({
    input: toServer, output: toClient, adapter: antigravity, log: () => {},
    env: { PATH: process.env.PATH, HOME: tmp, CODE_DESKTOP_AGENT_BINARY: fakeBin, CODE_DESKTOP_AGENT_VERSION: '1.5.21', CODE_DESKTOP_BRIDGE_STATE: path.join(tmp, 'state') },
  })
  const notes = []
  const client = new LineTransport(toClient, toServer, { onRequest: async () => ({}), onNotification: (method, params) => notes.push({ method, params }), log: () => {} })
  client.start()
  const call = (method, params) => client.call(method, params, 30000)
  const waitFor = async (match, timeoutMs = 15000) => {
    const end = Date.now() + timeoutMs
    for (;;) {
      const found = notes.find((note) => match(note.method, note.params))
      if (found) return found.params
      if (Date.now() > end) throw new Error('timed out waiting for a notification')
      await new Promise((resolve) => setTimeout(resolve, 20))
    }
  }
  const turn = async (threadId, text) => {
    const { turn: started } = await call('turn/start', { threadId, input: [{ type: 'text', text, text_elements: [] }] })
    return (await waitFor((method, params) => method === 'turn/completed' && params.turn.id === started.id)).turn
  }
  const sleepAlive = () => { try { return execSync("pgrep -f '^sleep 30$' || true").toString().trim() } catch { return '' } }
  const { execSync } = await import('node:child_process')
  try {
    const init = await call('initialize', {})
    assert.equal(init.capabilities.backgroundTerminals, true)
    const { thread } = await call('thread/start', { cwd: tmp })

    // The turn ends while agy still holds the prompt open; the command row settles with the background note.
    const first = await turn(thread.id, 'build it')
    assert.equal(first.status, 'completed')
    const command = notes.filter((note) => note.method === 'item/completed' && note.params.turnId === first.id).map((note) => note.params.item).find((item) => item.type === 'commandExecution')
    assert.equal(command?.status, 'completed')
    assert.match(JSON.stringify(command), /Background tasks/)
    assert.ok(sleepAlive(), 'the background command keeps running')
    let list = await call('thread/backgroundTerminals/list', { threadId: thread.id })
    assert.deepEqual(list.data.map((row) => [row.processId, row.command]), [['call_1', 'sleep 30']])

    // A new message while it runs: answered and ended the same way (agy holds that prompt too).
    const second = await turn(thread.id, 'ping')
    assert.equal(second.status, 'completed')
    assert.ok(notes.some((note) => note.method === 'item/completed' && note.params.turnId === second.id && note.params.item.type === 'agentMessage' && /PONG/.test(note.params.item.text)))

    // Stop from Background tasks: its process group ends, agy's report is a turn of its own, closed when the prompt returns.
    const seen = notes.length
    assert.deepEqual(await call('thread/backgroundTerminals/terminate', { threadId: thread.id, processId: 'call_1' }), { terminated: true })
    const report = await waitFor((method, params) => method === 'turn/completed' && notes.indexOf(notes.find((note) => note.params === params)) >= seen)
    assert.equal(report.turn.status, 'completed')
    assert.ok(notes.slice(seen).some((note) => note.method === 'item/completed' && note.params.item.type === 'agentMessage' && /Build stopped/.test(note.params.item.text)))
    assert.ok(!notes.slice(seen).some((note) => note.method === 'item/started' && note.params.item.type === 'commandExecution'), 'the late failed update stays out of the report turn')
    assert.equal(sleepAlive(), '')
    list = await call('thread/backgroundTerminals/list', { threadId: thread.id })
    assert.deepEqual(list.data, [])
  } finally {
    await server.shutdown()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('antigravity first turn keeps host in auto mode, initialize pre-warms spare, and dead spare falls back cleanly', async () => {
  const { LineTransport } = await import('../packages/acp-bridge/src/transport.js')
  const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'agy-fast-')))
  const stateDir = path.join(tmp, 'state')
  const fakeBin = path.join(tmp, 'agy')
  const log = path.join(tmp, 'log.jsonl')
  const failFlag = path.join(tmp, 'fail-next-new')
  fs.writeFileSync(fakeBin, `#!/usr/bin/env node
import fs from 'node:fs'
import readline from 'node:readline'
const note = (entry) => fs.appendFileSync(${JSON.stringify(log)}, JSON.stringify({ pid: process.pid, ...entry }) + '\\n')
note({ event: 'spawn' })
const send = (obj) => process.stdout.write(JSON.stringify(obj) + '\\n')
let n = 0
readline.createInterface({ input: process.stdin }).on('line', (line) => {
  if (!line.trim()) return
  const msg = JSON.parse(line)
  if (msg.id == null) return
  note({ event: msg.method })
  if (msg.method === 'initialize') send({ jsonrpc: '2.0', id: msg.id, result: { protocolVersion: 1, agentCapabilities: { loadSession: true, sessionCapabilities: { list: {}, close: {}, resume: {} } }, authMethods: [] } })
  else if (msg.method === 'session/list') send({ jsonrpc: '2.0', id: msg.id, result: { sessions: [] } })
  else if (msg.method === 'session/new') {
    if (fs.existsSync(${JSON.stringify(failFlag)})) {
      fs.rmSync(${JSON.stringify(failFlag)}, { force: true })
      send({ jsonrpc: '2.0', id: msg.id, error: { code: -32000, message: 'stale spare failed' } })
      return
    }
    send({ jsonrpc: '2.0', id: msg.id, result: { sessionId: 'sess-' + process.pid + '-' + (++n), modes: { currentModeId: 'default', availableModes: [{ id: 'default', name: 'Default' }] } } })
  } else if (msg.method === 'session/prompt') {
    send({ jsonrpc: '2.0', method: 'session/update', params: { sessionId: msg.params.sessionId, update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'OK' } } } })
    send({ jsonrpc: '2.0', id: msg.id, result: { stopReason: 'end_turn' } })
  } else send({ jsonrpc: '2.0', id: msg.id, result: {} })
})
`, { mode: 0o755 })

  // Seed index.json with a prior auto-mode session so initialize pre-warms a spare before the very first message.
  fs.mkdirSync(stateDir, { recursive: true })
  fs.writeFileSync(path.join(stateDir, 'index.json'), JSON.stringify({
    version: 1,
    threads: {
      'prior-session': {
        cwd: tmp,
        updatedAt: Date.now(),
        permission: { mode: 'auto', afterPlan: 'auto', approvalPolicy: 'on-request', sandbox: 'workspace-write', writableRoots: [tmp] },
      },
    },
  }))

  const toServer = new PassThrough()
  const toClient = new PassThrough()
  const server = serve({
    input: toServer, output: toClient, adapter: antigravity, log: () => {},
    env: { ...process.env, HOME: tmp, CODE_DESKTOP_ACP_AGENT: 'antigravity', CODE_DESKTOP_AGENT_BINARY: fakeBin, CODE_DESKTOP_AGENT_VERSION: '1.5.21', CODE_DESKTOP_BRIDGE_STATE: stateDir },
  })
  const notes = []
  const client = new LineTransport(toClient, toServer, { onRequest: async () => ({}), onNotification: (method, params) => notes.push({ method, params }), log: () => {} })
  client.start()
  const call = (method, params) => client.call(method, params, 30000)
  const entries = () => (fs.existsSync(log) ? fs.readFileSync(log, 'utf8').trim().split('\n').filter(Boolean).map((line) => JSON.parse(line)) : [])
  const waitFor = async (check, timeoutMs = 10000) => {
    const end = Date.now() + timeoutMs
    while (Date.now() < end) { if (check()) return; await new Promise((r) => setTimeout(r, 20)) }
    throw new Error('timed out')
  }
  try {
    await call('initialize', { clientInfo: { name: 'test', version: '0.1.0' } })
    // 1. initialize pre-warms a spare using the most recent session's cwd & permission (deduplicated writableRoots).
    await waitFor(() => entries().some((e) => e.event === 'session/list'))
    const prewarmedPid = entries().find((e) => e.event === 'session/list').pid

    // 2. First thread/start hits the pre-warmed spare immediately.
    const started = await call('thread/start', {
      cwd: tmp,
      approvalPolicy: 'on-request',
      sandbox: 'workspace-write',
      codeDesktop: { permissionMode: 'auto', afterPlan: 'auto' },
    })
    assert.ok(started.thread.id.startsWith(`sess-${prewarmedPid}-`), 'first thread/start reused the startup-warmed spare')

    // 3. First turn/start passes sandboxPolicy.writableRoots: [cwd] — must NOT restart the host (zero session/resume).
    const { turn } = await call('turn/start', {
      threadId: started.thread.id,
      cwd: tmp,
      approvalPolicy: 'on-request',
      sandboxPolicy: { type: 'workspaceWrite', writableRoots: [tmp], networkAccess: false },
      codeDesktop: { permissionMode: 'auto', afterPlan: 'auto' },
      input: [{ type: 'text', text: 'hi', text_elements: [] }],
    })
    await waitFor(() => notes.some((n) => n.method === 'turn/completed' && n.params.turn.id === turn.id))
    assert.equal(entries().filter((e) => e.event === 'session/resume').length, 0, 'first turn in auto mode must not restart host')
    assert.equal(entries().filter((e) => e.pid === prewarmedPid && e.event === 'session/prompt').length, 1)

    // 4. Wait for the next spare to warm, then force its session/new to fail: /clear's thread/start falls back to a fresh host cleanly.
    await waitFor(() => entries().some((e) => e.event === 'session/list' && e.pid !== prewarmedPid))
    const nextSparePid = entries().find((e) => e.event === 'session/list' && e.pid !== prewarmedPid).pid
    fs.writeFileSync(failFlag, '1')
    const cleared = await call('thread/start', {
      cwd: tmp,
      approvalPolicy: 'on-request',
      sandbox: 'workspace-write',
      codeDesktop: { permissionMode: 'auto', afterPlan: 'auto' },
    })
    assert.ok(cleared.thread.id && !cleared.thread.id.startsWith(`sess-${nextSparePid}-`), 'failed spare fell back to a fresh host')
  } finally {
    await server.shutdown()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('antigravity invoke_subagent: the call links the sub-agent conversation as a child thread, follows its state, and opens it with session/load', async () => {
  const { LineTransport } = await import('../packages/acp-bridge/src/transport.js')
  const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'agy-sub-')))
  const fakeBin = path.join(tmp, 'agy')
  const child = '1ca380e7-4c7b-47f7-a02c-5b110943476b'
  const conversations = path.join(tmp, '.gemini', 'antigravity-cli', 'conversations')
  fs.mkdirSync(conversations, { recursive: true })
  fs.writeFileSync(fakeBin, `#!/usr/bin/env node
import readline from 'node:readline'
import { DatabaseSync } from 'node:sqlite'
const send = (obj) => process.stdout.write(JSON.stringify(obj) + '\\n')
const update = (sessionId, u) => send({ jsonrpc: '2.0', method: 'session/update', params: { sessionId, update: u } })
const steps = (id, rows) => {
  const d = new DatabaseSync(${JSON.stringify(conversations)} + '/' + id + '.db')
  d.exec('CREATE TABLE IF NOT EXISTS steps (idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, metadata BLOB, step_payload BLOB)')
  d.exec('DELETE FROM steps')
  const insert = d.prepare('INSERT INTO steps (idx, step_type, status, step_payload) VALUES (?, ?, ?, ?)')
  rows.forEach((r, i) => insert.run(i, r[0], r[1], r[2] ? Buffer.from(r[2], 'latin1') : null))
  d.close()
}
const CHILD = ${JSON.stringify(child)}
readline.createInterface({ input: process.stdin }).on('line', (line) => {
  if (!line.trim()) return
  const msg = JSON.parse(line)
  if (msg.method === 'initialize') return send({ jsonrpc: '2.0', id: msg.id, result: { protocolVersion: 1, agentCapabilities: { loadSession: true, promptCapabilities: {} }, authMethods: [] } })
  if (msg.method === 'session/new') return send({ jsonrpc: '2.0', id: msg.id, result: { sessionId: 'sess-sub' } })
  if (msg.method === 'session/load' && msg.params.sessionId === CHILD) {
    update(CHILD, { sessionUpdate: 'tool_call', toolCallId: 'call_msg', name: 'send_message', status: 'completed', kind: 'other', title: 'Run send_message', rawInput: { Message: 'SUBAGENT-PONG', Recipient: 'sess-sub' } })
    update(CHILD, { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'SUBAGENT-PONG' } })
    return send({ jsonrpc: '2.0', id: msg.id, result: {} })
  }
  if (msg.method !== 'session/prompt') return msg.id != null && send({ jsonrpc: '2.0', id: msg.id, result: {} })
  const input = { Prompt: 'Reply with SUBAGENT-PONG.', Role: 'Echo Responder', TypeName: 'research' }
  // The parent's step names the call and the conversation it created (as agy's protobuf payload does).
  steps('sess-sub', [[14, 3], [15, 3], [132, 3, 'call_sub invoke_subagent "conversationId":  "' + CHILD + '"'], [15, 3]])
  steps(CHILD, [[101, 3]])
  update('sess-sub', { sessionUpdate: 'tool_call', toolCallId: 'call_sub', name: 'invoke_subagent', status: 'in_progress', kind: 'other', title: 'Run invoke_subagent', rawInput: input })
  update('sess-sub', { sessionUpdate: 'tool_call_update', toolCallId: 'call_sub', status: 'completed', content: process.env.FAKE_NO_RESULT ? [] : [{ type: 'content', content: { type: 'text', text: 'Created the following subagent:\\n  "conversationId":  "' + CHILD + '",' } }] })
  update('sess-sub', { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'Sub-agent launched.' } })
  setTimeout(() => send({ jsonrpc: '2.0', id: msg.id, result: { stopReason: 'end_turn' } }), 200)
  setTimeout(() => steps(CHILD, [[101, 3], [15, 3], [132, 3], [15, 3]]), 1500)
})
`, { mode: 0o755 })

  const start = (extraEnv = {}) => {
    const toServer = new PassThrough()
    const toClient = new PassThrough()
    const server = serve({
      input: toServer, output: toClient, adapter: antigravity, log: () => {},
      env: { PATH: process.env.PATH, HOME: tmp, CODE_DESKTOP_AGENT_BINARY: fakeBin, CODE_DESKTOP_AGENT_VERSION: '1.5.21', CODE_DESKTOP_BRIDGE_STATE: path.join(tmp, 'state'), ...extraEnv },
    })
    const notes = []
    const client = new LineTransport(toClient, toServer, { onRequest: async () => ({}), onNotification: (method, params) => notes.push({ method, params }), log: () => {} })
    client.start()
    const call = (method, params) => client.call(method, params, 30000)
    const waitFor = async (match, timeoutMs = 15000) => {
      const end = Date.now() + timeoutMs
      for (;;) {
        const found = notes.findLast((note) => match(note.method, note.params))
        if (found) return found.params
        if (Date.now() > end) throw new Error('timed out waiting for a notification')
        await new Promise((resolve) => setTimeout(resolve, 20))
      }
    }
    return { server, notes, call, waitFor }
  }
  const collab = (method, params, status) => method === 'item/completed' && params.item.type === 'collabAgentToolCall' && params.item.agentsStates?.[child]?.status === status

  try {
    for (const variant of ['result text', 'parent DB only']) {
      fs.rmSync(path.join(tmp, 'state'), { recursive: true, force: true })
      const { server, call, waitFor } = start(variant === 'parent DB only' ? { FAKE_NO_RESULT: '1' } : {})
      try {
        await call('initialize', {})
        const { thread } = await call('thread/start', { cwd: tmp })
        const { turn } = await call('turn/start', { threadId: thread.id, input: [{ type: 'text', text: 'delegate', text_elements: [] }] })
        await waitFor((method, params) => method === 'turn/completed' && params.turn.id === turn.id)
        // Linked while it runs, then followed until its conversation rests.
        const running = await waitFor((method, params) => collab(method, params, 'running'))
        assert.deepEqual(running.item.receiverThreadIds, [child], variant)
        const done = await waitFor((method, params) => collab(method, params, 'completed'))
        assert.deepEqual(Object.keys(done.item.agentsStates), [child], variant)
        // The panel's read: the child is a sub-agent thread of this session, its turns its own conversation.
        const read = await call('thread/read', { threadId: child, includeTurns: true })
        assert.equal(read.thread.id, child)
        const items = read.thread.turns.flatMap((t) => t.items)
        assert.ok(items.some((item) => item.type === 'agentMessage' && /SUBAGENT-PONG/.test(item.text)), variant)
      } finally {
        await server.shutdown()
      }
    }

    // A session saved before the link (its call names no child): reopened, the call is linked.
    const index = JSON.parse(fs.readFileSync(path.join(tmp, 'state', 'index.json'), 'utf8'))
    const parentId = Object.keys(index.threads).find((id) => !index.threads[id].subagent)
    const file = path.join(tmp, 'state', 'threads', `${parentId}.json`)
    const saved = JSON.parse(fs.readFileSync(file, 'utf8'))
    for (const t of saved.turns) for (const item of t.items) if (item.type === 'collabAgentToolCall') Object.assign(item, { receiverThreadIds: [], agentsStates: { [item.id]: { status: 'completed', message: null } } })
    fs.writeFileSync(file, JSON.stringify(saved))
    delete index.threads[child]
    fs.writeFileSync(path.join(tmp, 'state', 'index.json'), JSON.stringify(index))
    fs.rmSync(path.join(tmp, 'state', 'threads', `${child}.json`), { force: true })
    const { server, call } = start()
    try {
      await call('initialize', {})
      const resumed = await call('thread/resume', { threadId: parentId, cwd: tmp })
      const item = resumed.thread.turns.flatMap((t) => t.items).find((candidate) => candidate.type === 'collabAgentToolCall')
      assert.deepEqual(item.receiverThreadIds, [child])
      const read = await call('thread/read', { threadId: child, includeTurns: true })
      assert.ok(read.thread.turns.flatMap((t) => t.items).some((entry) => entry.type === 'agentMessage' && /SUBAGENT-PONG/.test(entry.text)))
    } finally {
      await server.shutdown()
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('side question transcript: a byte budget keeps the newest part whole, and the question leads and ends the prompt', async () => {
  const { sessionTranscript, sideQuestionPrompt } = await import('../packages/acp-bridge/src/side-question.js')
  const turns = [{ items: Array.from({ length: 30 }, (_, i) => ({ type: 'agentMessage', text: `${i}:${'中文'.repeat(1000)}` })) }]
  const plain = sessionTranscript(turns)
  assert.ok(Buffer.byteLength(plain.text) > 150_000)
  const fitted = sessionTranscript(turns, undefined, { maxBytes: 50_000 })
  assert.ok(Buffer.byteLength(fitted.text) <= 50_000)
  assert.equal(fitted.truncated, true)
  assert.match(fitted.text, /^\[earlier part omitted\]\n\n/)
  assert.ok(!fitted.text.includes('�'), 'no broken character where it was cut')
  assert.ok(fitted.text.endsWith(plain.text.slice(-200)), 'the newest part is kept')
  const prompt = sideQuestionPrompt({ transcript: 'User: hi', question: '慢吗？' })
  assert.ok(prompt.startsWith('<session_transcript>\nUser: hi\n</session_transcript>'))
  assert.ok(prompt.endsWith('Side question (answer it from the session transcript above): 慢吗？'))
})

test('antigravity /btw: the side session gets one message under agy\'s cut, with the question in it', async () => {
  const { LineTransport } = await import('../packages/acp-bridge/src/transport.js')
  const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'agy-btw-')))
  const fakeBin = path.join(tmp, 'agy')
  const seen = path.join(tmp, 'side-prompt.txt')
  fs.writeFileSync(fakeBin, `#!/usr/bin/env node
import readline from 'node:readline'
import fs from 'node:fs'
const send = (obj) => process.stdout.write(JSON.stringify(obj) + '\\n')
let n = 0
readline.createInterface({ input: process.stdin }).on('line', (line) => {
  if (!line.trim()) return
  const msg = JSON.parse(line)
  if (msg.method === 'initialize') return send({ jsonrpc: '2.0', id: msg.id, result: { protocolVersion: 1, agentCapabilities: { loadSession: true, promptCapabilities: {} }, authMethods: [] } })
  if (msg.method === 'session/new') return send({ jsonrpc: '2.0', id: msg.id, result: { sessionId: 'sess-' + (++n) } })
  if (msg.method !== 'session/prompt') return msg.id != null && send({ jsonrpc: '2.0', id: msg.id, result: {} })
  const sid = msg.params.sessionId
  const text = msg.params.prompt.map((b) => b.text ?? '').join('')
  const update = (u) => send({ jsonrpc: '2.0', method: 'session/update', params: { sessionId: sid, update: u } })
  if (text.includes('<session_transcript>')) {
    fs.writeFileSync(${JSON.stringify(seen)}, text)
    update({ sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'answered' } })
  } else {
    // A long CJK session: many messages, each near the transcript's per-item cap.
    for (let i = 0; i < 70; i++) {
      update({ sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: i + ':' + '中文'.repeat(1990) } })
      update({ sessionUpdate: 'tool_call', toolCallId: 'read_file-' + i, name: 'read_file', status: 'completed', kind: 'read', title: 'Run read_file', rawInput: {} })
    }
  }
  send({ jsonrpc: '2.0', id: msg.id, result: { stopReason: 'end_turn' } })
})
`, { mode: 0o755 })
  const toServer = new PassThrough()
  const toClient = new PassThrough()
  const server = serve({
    input: toServer, output: toClient, adapter: antigravity, log: () => {},
    env: { PATH: process.env.PATH, HOME: tmp, CODE_DESKTOP_AGENT_BINARY: fakeBin, CODE_DESKTOP_AGENT_VERSION: '1.5.21', CODE_DESKTOP_BRIDGE_STATE: path.join(tmp, 'state') },
  })
  const notes = []
  const client = new LineTransport(toClient, toServer, { onRequest: async () => ({}), onNotification: (method, params) => notes.push({ method, params }), log: () => {} })
  client.start()
  const call = (method, params) => client.call(method, params, 60000)
  try {
    await call('initialize', {})
    const { thread } = await call('thread/start', { cwd: tmp })
    const { turn } = await call('turn/start', { threadId: thread.id, input: [{ type: 'text', text: 'go', text_elements: [] }] })
    for (const end = Date.now() + 20000; !notes.some((note) => note.method === 'turn/completed' && note.params.turn.id === turn.id);) {
      if (Date.now() > end) throw new Error('turn did not end')
      await new Promise((resolve) => setTimeout(resolve, 20))
    }
    const question = '似乎消耗的时间比较长，是上游本身吗？'
    const answer = await call('codeDesktop/sideQuestion', { threadId: thread.id, question })
    assert.equal(answer.text, 'answered')
    assert.equal(answer.truncated, true)
    const sent = fs.readFileSync(seen, 'utf8')
    assert.ok(Buffer.byteLength(sent) <= 180_000, `sent ${Buffer.byteLength(sent)} bytes`)
    assert.ok(sent.startsWith('<session_transcript>\n'))
    assert.ok(sent.endsWith(`Side question (answer it from the session transcript above): ${question}`))
  } finally {
    await server.shutdown()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('antigravity relayed sub-agent calls: they go to the sub-agent\'s thread, the root turn ends while it works, a send_message wakes it', async () => {
  const { LineTransport } = await import('../packages/acp-bridge/src/transport.js')
  const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'agy-relay-')))
  const fakeBin = path.join(tmp, 'agy')
  const child = '2851bc6c-2671-4422-8855-66a0aa06fc26'
  const conversations = path.join(tmp, '.gemini', 'antigravity-cli', 'conversations')
  fs.mkdirSync(conversations, { recursive: true })
  fs.writeFileSync(fakeBin, `#!/usr/bin/env node
import readline from 'node:readline'
import { DatabaseSync } from 'node:sqlite'
const send = (obj) => process.stdout.write(JSON.stringify(obj) + '\\n')
const update = (sessionId, u) => send({ jsonrpc: '2.0', method: 'session/update', params: { sessionId, update: u } })
const steps = (id, rows) => {
  const d = new DatabaseSync(${JSON.stringify(conversations)} + '/' + id + '.db')
  d.exec('CREATE TABLE IF NOT EXISTS steps (idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, metadata BLOB, step_payload BLOB)')
  d.exec('DELETE FROM steps')
  const insert = d.prepare('INSERT INTO steps (idx, step_type, status, step_payload) VALUES (?, ?, ?, ?)')
  rows.forEach((r, i) => insert.run(i, r[0], r[1], r[2] ? Buffer.from(r[2], 'latin1') : null))
  d.close()
}
const CHILD = ${JSON.stringify(child)}
const ROOT = 'sess-root'
const relay = (id, extra) => update(ROOT, { toolCallId: CHILD + ':' + id, ...extra })
readline.createInterface({ input: process.stdin }).on('line', (line) => {
  if (!line.trim()) return
  const msg = JSON.parse(line)
  if (msg.method === 'initialize') return send({ jsonrpc: '2.0', id: msg.id, result: { protocolVersion: 1, agentCapabilities: { loadSession: true, promptCapabilities: {} }, authMethods: [] } })
  if (msg.method === 'session/new') return send({ jsonrpc: '2.0', id: msg.id, result: { sessionId: ROOT } })
  if (msg.method === 'session/load' && msg.params.sessionId === CHILD) {
    update(CHILD, { sessionUpdate: 'tool_call', toolCallId: 'call_cmd', name: 'run_command', status: 'completed', kind: 'execute', title: 'npm test', rawInput: { CommandLine: 'npm test' } })
    update(CHILD, { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'CHILD-DONE' } })
    return send({ jsonrpc: '2.0', id: msg.id, result: {} })
  }
  if (msg.method !== 'session/prompt') return msg.id != null && send({ jsonrpc: '2.0', id: msg.id, result: {} })
  const text = msg.params.prompt.map((b) => b.text ?? '').join('')
  const wake = text.includes('wake')
  const callId = wake ? 'call_wake' : 'call_sub'
  steps(ROOT, [[14, 3], [15, 3], [132, 3, callId + (wake ? ' send_message' : ' invoke_subagent "conversationId":  "' + CHILD + '"')], [15, 3]])
  steps(CHILD, [[101, 3], [15, 3], [132, 2]])
  if (wake) update(ROOT, { sessionUpdate: 'tool_call', toolCallId: callId, name: 'send_message', status: 'completed', kind: 'other', title: 'Run send_message', rawInput: { Message: 'go on', Recipient: CHILD } })
  else {
    update(ROOT, { sessionUpdate: 'tool_call', toolCallId: callId, name: 'invoke_subagent', status: 'in_progress', kind: 'other', title: 'Run invoke_subagent', rawInput: { Prompt: 'Run the tests.', Role: 'Test Runner' } })
    update(ROOT, { sessionUpdate: 'tool_call_update', toolCallId: callId, status: 'completed', content: [{ type: 'content', content: { type: 'text', text: 'Created the following subagent:\\n  "conversationId":  "' + CHILD + '",' } }] })
  }
  update(ROOT, { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: wake ? 'Woke it.' : 'Launched.' } })
  // agy relays the sub-agent's command and edit on the root session, and holds the root's prompt until it is done.
  // As real agy does: the relayed call shows pending, is asked about on the root session, then runs.
  setTimeout(() => {
    relay('call_cmd', { sessionUpdate: 'tool_call', name: 'run_command', status: 'pending', kind: 'execute', title: 'npm test', args: { CommandLine: 'npm test' } })
    send({ jsonrpc: '2.0', id: 'perm-' + callId, method: 'session/request_permission', params: { sessionId: ROOT, toolCall: { sessionUpdate: 'tool_call', toolCallId: CHILD + ':call_cmd', name: 'run_command', args: { CommandLine: 'npm test' }, status: 'pending', kind: 'execute', title: 'npm test' }, options: [{ optionId: 'allow', kind: 'allow_once', name: 'Allow' }, { optionId: 'reject', kind: 'reject_once', name: 'Reject' }] } })
  }, 200)
  setTimeout(() => {
    relay('call_cmd', { sessionUpdate: 'tool_call_update', name: 'run_command', status: 'in_progress', kind: 'execute', title: 'npm test', rawInput: { CommandLine: 'npm test' } })
    relay('call_edit', { sessionUpdate: 'tool_call', name: 'edit_file', status: 'completed', kind: 'edit', title: 'Edit a.js', rawInput: {}, locations: [{ path: '/tmp/a.js' }] })
  }, 300)
  setTimeout(() => {
    steps(CHILD, [[101, 3], [15, 3], [132, 3], [15, 3]])
    relay('call_cmd', { sessionUpdate: 'tool_call_update', status: 'completed' })
    update(ROOT, { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'The sub-agent finished.' } })
    send({ jsonrpc: '2.0', id: msg.id, result: { stopReason: 'end_turn' } })
  }, 5500)
})
`, { mode: 0o755 })

  const toServer = new PassThrough()
  const toClient = new PassThrough()
  const server = serve({
    input: toServer, output: toClient, adapter: antigravity, log: () => {},
    env: { PATH: process.env.PATH, HOME: tmp, CODE_DESKTOP_AGENT_BINARY: fakeBin, CODE_DESKTOP_AGENT_VERSION: '1.5.21', CODE_DESKTOP_BRIDGE_STATE: path.join(tmp, 'state') },
  })
  const notes = []
  const asked = []
  const client = new LineTransport(toClient, toServer, { onRequest: async (method, params) => { asked.push({ method, params }); return { decision: 'accept' } }, onNotification: (method, params) => notes.push({ method, params, at: Date.now() }), log: () => {} })
  client.start()
  const call = (method, params) => client.call(method, params, 30000)
  const waitFor = async (match, timeoutMs = 15000, from = 0) => {
    const end = Date.now() + timeoutMs
    for (;;) {
      const found = notes.slice(from).findLast((note) => match(note.method, note.params))
      if (found) return found
      if (Date.now() > end) throw new Error('timed out waiting for a notification')
      await new Promise((resolve) => setTimeout(resolve, 20))
    }
  }
  const relayedInRoot = (threadId) => notes.some((note) => note.params?.threadId === threadId && typeof note.params?.item?.id === 'string' && note.params.item.id.startsWith(child + ':'))
  const collab = (status) => (method, params) => method === 'item/completed' && params.item?.type === 'collabAgentToolCall' && params.item.agentsStates?.[child]?.status === status
  try {
    await call('initialize', {})
    const { thread } = await call('thread/start', { cwd: tmp })
    for (const [n, text] of [[1, 'delegate'], [2, 'wake it']]) {
      const from = notes.length
      const { turn } = await call('turn/start', { threadId: thread.id, input: [{ type: 'text', text, text_elements: [] }] })
      // The root's turn ends while the sub-agent works (agy still holds the prompt), and the sub-agent shows as running.
      const ended = await waitFor((method, params) => method === 'turn/completed' && params.turn.id === turn.id, 15000, from)
      const running = await waitFor(collab('running'), 15000, from)
      assert.ok(running.at <= ended.at + 3000, `round ${n}: running while the root turn ends`)
      const live = await call("thread/read", { threadId: child, includeTurns: true })
      assert.ok(live.thread.turns.flatMap((t) => t.items).some((item) => item.type === 'commandExecution'), `round ${n}: the relayed command is in the sub-agent's thread`)
      const done = await waitFor(collab('completed'), 15000, notes.indexOf(running))
      assert.ok(done.at > ended.at, `round ${n}: completed after it rests`)
      assert.equal(relayedInRoot(thread.id), false, `round ${n}: no relayed call in the root's turns`)
      assert.ok(!asked.some((entry) => entry.params?.threadId === thread.id), `round ${n}: a relayed call's approval is never the root's`)
      const rootRead = await call('thread/read', { threadId: thread.id, includeTurns: true })
      assert.ok(!rootRead.thread.turns.flatMap((t) => t.items).some((item) => String(item.id).startsWith(child + ':')), `round ${n}: the root's saved turns hold no relayed call`)
      const read = await call('thread/read', { threadId: child, includeTurns: true })
      assert.ok(read.thread.turns.flatMap((t) => t.items).some((item) => item.type === 'agentMessage' && /CHILD-DONE/.test(item.text)), `round ${n}: at rest it reads as its conversation`)
      await new Promise((resolve) => setTimeout(resolve, 300))
    }
  } finally {
    await server.shutdown()
  }

  // A session an earlier bridge saved with relayed calls in the root's turns: reopened, they are gone.
  try {
    const index = JSON.parse(fs.readFileSync(path.join(tmp, 'state', 'index.json'), 'utf8'))
    const rootId = Object.keys(index.threads).find((id) => !index.threads[id].subagent)
    const file = path.join(tmp, 'state', 'threads', `${rootId}.json`)
    const saved = JSON.parse(fs.readFileSync(file, 'utf8'))
    saved.turns[0].items.push({ type: 'commandExecution', id: `${child}:call_old`, command: 'npm test', status: 'completed', commandActions: [], aggregatedOutput: '', exitCode: 0, cwd: tmp, processId: null, durationMs: 1 })
    fs.writeFileSync(file, JSON.stringify(saved))
    const toServer2 = new PassThrough()
    const toClient2 = new PassThrough()
    const server2 = serve({ input: toServer2, output: toClient2, adapter: antigravity, log: () => {}, env: { PATH: process.env.PATH, HOME: tmp, CODE_DESKTOP_AGENT_BINARY: fakeBin, CODE_DESKTOP_AGENT_VERSION: '1.5.21', CODE_DESKTOP_BRIDGE_STATE: path.join(tmp, 'state') } })
    const client2 = new LineTransport(toClient2, toServer2, { onRequest: async () => ({}), onNotification: () => {}, log: () => {} })
    client2.start()
    try {
      await client2.call('initialize', {}, 30000)
      const resumed = await client2.call('thread/resume', { threadId: rootId, cwd: tmp }, 30000)
      assert.ok(!resumed.thread.turns.flatMap((t) => t.items).some((item) => String(item.id).startsWith(child + ':')))
    } finally {
      await server2.shutdown()
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('antigravitySubagentState: running, rested, errored, cancelled and left between steps', async () => {
  const { antigravitySubagentState } = await import('../packages/acp-bridge/src/agents/antigravity.js')
  const { DatabaseSync } = await import('node:sqlite')
  const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'agy-state-')))
  const dir = path.join(tmp, '.gemini', 'antigravity-cli', 'conversations')
  fs.mkdirSync(dir, { recursive: true })
  const make = (id, rows) => {
    const d = new DatabaseSync(path.join(dir, `${id}.db`))
    d.exec('CREATE TABLE steps (idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER)')
    rows.forEach((r, i) => d.prepare('INSERT INTO steps VALUES (?, ?, ?)').run(i, r[0], r[1]))
    d.close()
  }
  try {
    const env = { HOME: tmp }
    make('a', [[101, 3], [15, 3], [132, 1]]); assert.equal(antigravitySubagentState(env, 'a'), 'running')
    make('b', [[101, 3], [15, 3]]); assert.equal(antigravitySubagentState(env, 'b'), 'completed')
    make('c', [[101, 3], [132, 3], [17, 3]]); assert.equal(antigravitySubagentState(env, 'c'), 'errored')
    make('d', [[101, 3], [132, 6]]); assert.equal(antigravitySubagentState(env, 'd'), 'interrupted')
    // agy's in-generation statuses (seen live on a real sub-agent): its reply streaming (8), a tool call being formed (9).
    make('g', [[101, 3], [132, 3], [15, 8]]); assert.equal(antigravitySubagentState(env, 'g'), 'running', 'reply being generated')
    make('h', [[101, 3], [15, 3], [132, 9]]); assert.equal(antigravitySubagentState(env, 'h'), 'running', 'tool call being formed')
    // Status 7 is left behind in finished conversations: not at work.
    make('i', [[101, 3], [132, 7], [132, 3], [15, 3]]); assert.equal(antigravitySubagentState(env, 'i'), 'completed')
    make('e', [[101, 3], [15, 3], [132, 3]])
    assert.equal(antigravitySubagentState(env, 'e'), 'running', 'just written: the reply is on its way')
    assert.equal(antigravitySubagentState(env, 'e', { now: Date.now() + 600_000 }), 'completed', 'quiet for long: left there')
    assert.equal(antigravitySubagentState(env, 'missing'), null)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('antigravity restart: sub-agents an earlier bridge linked are followed again (cut off, then woken)', async () => {
  const { LineTransport } = await import('../packages/acp-bridge/src/transport.js')
  const { DatabaseSync } = await import('node:sqlite')
  const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'agy-relink-')))
  const fakeBin = path.join(tmp, 'agy')
  const child = '3a1b2c3d-1111-4222-8333-944455556666'
  const conversations = path.join(tmp, '.gemini', 'antigravity-cli', 'conversations')
  fs.mkdirSync(conversations, { recursive: true })
  const childDb = path.join(conversations, `${child}.db`)
  const setChild = (rows, ageMs = 0) => {
    const d = new DatabaseSync(childDb)
    d.exec('CREATE TABLE IF NOT EXISTS steps (idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, metadata BLOB, step_payload BLOB)')
    d.exec('DELETE FROM steps')
    rows.forEach((r, i) => d.prepare('INSERT INTO steps (idx, step_type, status) VALUES (?, ?, ?)').run(i, r[0], r[1]))
    d.close()
    if (ageMs) for (const name of [childDb, `${childDb}-wal`]) { try { const t = (Date.now() - ageMs) / 1000; fs.utimesSync(name, t, t) } catch {} }
  }
  fs.writeFileSync(fakeBin, `#!/usr/bin/env node
import readline from 'node:readline'
import { DatabaseSync } from 'node:sqlite'
const send = (obj) => process.stdout.write(JSON.stringify(obj) + '\\n')
const update = (sessionId, u) => send({ jsonrpc: '2.0', method: 'session/update', params: { sessionId, update: u } })
const steps = (id, rows) => {
  const d = new DatabaseSync(${JSON.stringify(conversations)} + '/' + id + '.db')
  d.exec('CREATE TABLE IF NOT EXISTS steps (idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, metadata BLOB, step_payload BLOB)')
  d.exec('DELETE FROM steps')
  const insert = d.prepare('INSERT INTO steps (idx, step_type, status, step_payload) VALUES (?, ?, ?, ?)')
  rows.forEach((r, i) => insert.run(i, r[0], r[1], r[2] ? Buffer.from(r[2], 'latin1') : null))
  d.close()
}
const CHILD = ${JSON.stringify(child)}
readline.createInterface({ input: process.stdin }).on('line', (line) => {
  if (!line.trim()) return
  const msg = JSON.parse(line)
  if (msg.method === 'initialize') return send({ jsonrpc: '2.0', id: msg.id, result: { protocolVersion: 1, agentCapabilities: { loadSession: true, promptCapabilities: {} }, authMethods: [] } })
  if (msg.method === 'session/new') return send({ jsonrpc: '2.0', id: msg.id, result: { sessionId: 'sess-root' } })
  if (msg.method !== 'session/prompt') return msg.id != null && send({ jsonrpc: '2.0', id: msg.id, result: {} })
  const ROOT = msg.params.sessionId
  const wake = msg.params.prompt.map((b) => b.text ?? '').join('').includes('wake')
  const callId = wake ? 'call_wake' : 'call_sub'
  steps(ROOT, [[14, 3], [132, 3, callId + (wake ? ' send_message' : ' invoke_subagent "conversationId": "' + CHILD + '"')], [15, 3]])
  steps(CHILD, [[101, 3], [15, 3], [132, 2]])
  if (wake) update(ROOT, { sessionUpdate: 'tool_call', toolCallId: callId, name: 'send_message', status: 'completed', kind: 'other', title: 'Run send_message', rawInput: { Message: 'go on', Recipient: CHILD } })
  else {
    update(ROOT, { sessionUpdate: 'tool_call', toolCallId: callId, name: 'invoke_subagent', status: 'in_progress', kind: 'other', title: 'Run invoke_subagent', rawInput: { Prompt: 'Run the tests.', Role: 'Test Runner' } })
    update(ROOT, { sessionUpdate: 'tool_call_update', toolCallId: callId, status: 'completed', content: [{ type: 'content', content: { type: 'text', text: '"conversationId":  "' + CHILD + '",' } }] })
  }
  update(ROOT, { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'ok' } })
  setTimeout(() => send({ jsonrpc: '2.0', id: msg.id, result: { stopReason: 'end_turn' } }), 300)
  if (wake) setTimeout(() => steps(CHILD, [[101, 3], [15, 3], [132, 3], [15, 3]]), 3000)
})
`, { mode: 0o755 })
  const env = { PATH: process.env.PATH, HOME: tmp, CODE_DESKTOP_AGENT_BINARY: fakeBin, CODE_DESKTOP_AGENT_VERSION: '1.5.21', CODE_DESKTOP_BRIDGE_STATE: path.join(tmp, 'state') }
  const open = () => {
    const toServer = new PassThrough(), toClient = new PassThrough(), notes = []
    const server = serve({ input: toServer, output: toClient, adapter: antigravity, log: () => {}, env })
    const client = new LineTransport(toClient, toServer, { onRequest: async () => ({}), onNotification: (method, params) => notes.push({ method, params }), log: () => {} })
    client.start()
    return { server, notes, call: (method, params) => client.call(method, params, 30000) }
  }
  const stateOf = (turns) => turns.flatMap((t) => t.items).find((item) => item.type === 'collabAgentToolCall')?.agentsStates?.[child]?.status
  const until = async (read, want, ms = 12000) => {
    const end = Date.now() + ms
    for (;;) { const got = await read(); if (got === want || Date.now() > end) return got; await new Promise((r) => setTimeout(r, 200)) }
  }
  try {
    let b = open()
    await b.call('initialize', {})
    const { thread } = await b.call('thread/start', { cwd: tmp })
    await b.call('turn/start', { threadId: thread.id, input: [{ type: 'text', text: 'delegate', text_elements: [] }] })
    assert.equal(await until(async () => stateOf((await b.call('thread/read', { threadId: thread.id, includeTurns: true })).thread.turns), 'running'), 'running')
    for (const [label, rows, age] of [['cut off (agy marked it cancelled)', [[101, 3], [15, 3], [132, 6]], 0], ['killed mid-step, quiet since', [[101, 3], [15, 3], [132, 2]], 120_000]]) {
      await b.server.shutdown()
      setChild(rows, age)
      b = open()
      await b.call('initialize', {})
      const resumed = await b.call('thread/resume', { threadId: thread.id, cwd: tmp })
      assert.equal(stateOf(resumed.thread.turns), 'interrupted', `${label}: its call no longer shows it running`)
      const read = await b.call('thread/read', { threadId: child, includeTurns: true })
      assert.notEqual(read.thread.status?.type, 'active', `${label}: its thread is not active`)
    }
    // The root wakes it (send_message): running again, then completed once it rests.
    await b.call('turn/start', { threadId: thread.id, input: [{ type: 'text', text: 'wake it', text_elements: [] }] })
    const readState = async () => stateOf((await b.call('thread/read', { threadId: thread.id, includeTurns: true })).thread.turns)
    assert.equal(await until(readState, 'running'), 'running', 'woken: running')
    assert.equal(await until(readState, 'completed'), 'completed', 'rested: completed')
    await b.server.shutdown()
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('antigravity relayed sub-agent calls: a busy sub-agent does not keep the idle root turn open', async () => {
  const { LineTransport } = await import('../packages/acp-bridge/src/transport.js')
  const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'agy-busy-')))
  const fakeBin = path.join(tmp, 'agy')
  const child = '4b2c3d4e-2222-4333-8444-a55566667777'
  const conversations = path.join(tmp, '.gemini', 'antigravity-cli', 'conversations')
  fs.mkdirSync(conversations, { recursive: true })
  fs.writeFileSync(fakeBin, `#!/usr/bin/env node
import readline from 'node:readline'
import { DatabaseSync } from 'node:sqlite'
const send = (obj) => process.stdout.write(JSON.stringify(obj) + '\\n')
const update = (sessionId, u) => send({ jsonrpc: '2.0', method: 'session/update', params: { sessionId, update: u } })
const steps = (id, rows) => {
  const d = new DatabaseSync(${JSON.stringify(conversations)} + '/' + id + '.db')
  d.exec('CREATE TABLE IF NOT EXISTS steps (idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, metadata BLOB, step_payload BLOB)')
  d.exec('DELETE FROM steps')
  const insert = d.prepare('INSERT INTO steps (idx, step_type, status, step_payload) VALUES (?, ?, ?, ?)')
  rows.forEach((r, i) => insert.run(i, r[0], r[1], r[2] ? Buffer.from(r[2], 'latin1') : null))
  d.close()
}
const CHILD = ${JSON.stringify(child)}
readline.createInterface({ input: process.stdin }).on('line', (line) => {
  if (!line.trim()) return
  const msg = JSON.parse(line)
  if (msg.method === 'initialize') return send({ jsonrpc: '2.0', id: msg.id, result: { protocolVersion: 1, agentCapabilities: { loadSession: true, promptCapabilities: {} }, authMethods: [] } })
  if (msg.method === 'session/new') return send({ jsonrpc: '2.0', id: msg.id, result: { sessionId: 'sess-root' } })
  if (msg.method !== 'session/prompt') return msg.id != null && send({ jsonrpc: '2.0', id: msg.id, result: {} })
  const ROOT = msg.params.sessionId
  steps(ROOT, [[14, 3], [132, 3, 'call_sub invoke_subagent "conversationId": "' + CHILD + '"'], [15, 3]])
  steps(CHILD, [[101, 3], [15, 3], [132, 2]])
  update(ROOT, { sessionUpdate: 'tool_call', toolCallId: 'call_sub', name: 'invoke_subagent', status: 'in_progress', kind: 'other', title: 'Run invoke_subagent', rawInput: { Prompt: 'Work.', Role: 'Worker' } })
  update(ROOT, { sessionUpdate: 'tool_call_update', toolCallId: 'call_sub', status: 'completed', content: [{ type: 'content', content: { type: 'text', text: '"conversationId":  "' + CHILD + '",' } }] })
  update(ROOT, { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'Launched; waiting.' } })
  // The sub-agent works on (its command reports progress every half second); agy holds the root's prompt meanwhile.
  update(ROOT, { sessionUpdate: 'tool_call', toolCallId: CHILD + ':call_cmd', name: 'run_command', status: 'in_progress', kind: 'execute', title: 'npm test', rawInput: { CommandLine: 'npm test' } })
  const tick = setInterval(() => update(ROOT, { sessionUpdate: 'tool_call_update', toolCallId: CHILD + ':call_cmd', status: 'in_progress', content: [{ type: 'content', content: { type: 'text', text: 'still running' } }] }), 500)
  setTimeout(() => {
    clearInterval(tick)
    steps(CHILD, [[101, 3], [15, 3], [132, 3], [15, 3]])
    update(ROOT, { sessionUpdate: 'tool_call_update', toolCallId: CHILD + ':call_cmd', status: 'completed' })
    send({ jsonrpc: '2.0', id: msg.id, result: { stopReason: 'end_turn' } })
  }, 9000)
})
`, { mode: 0o755 })
  const toServer = new PassThrough(), toClient = new PassThrough(), notes = []
  const server = serve({ input: toServer, output: toClient, adapter: antigravity, log: () => {}, env: { PATH: process.env.PATH, HOME: tmp, CODE_DESKTOP_AGENT_BINARY: fakeBin, CODE_DESKTOP_AGENT_VERSION: '1.5.21', CODE_DESKTOP_BRIDGE_STATE: path.join(tmp, 'state') } })
  const client = new LineTransport(toClient, toServer, { onRequest: async () => ({}), onNotification: (method, params) => notes.push({ method, params, at: Date.now() }), log: () => {} })
  client.start()
  try {
    await client.call('initialize', {}, 30000)
    const { thread } = await client.call('thread/start', { cwd: tmp }, 30000)
    const started = Date.now()
    const { turn } = await client.call('turn/start', { threadId: thread.id, input: [{ type: 'text', text: 'delegate', text_elements: [] }] }, 30000)
    let ended = null
    while (!ended && Date.now() - started < 12000) {
      ended = notes.find((note) => note.method === 'turn/completed' && note.params.turn.id === turn.id) ?? null
      await new Promise((resolve) => setTimeout(resolve, 50))
    }
    assert.ok(ended, 'the root turn ended')
    assert.ok(ended.at - started < 6000, `the root turn ended while the sub-agent worked (${ended.at - started} ms)`)
  } finally {
    await server.shutdown()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('antigravity relayed sub-agent calls: after a wake turn ends they do not reopen the root turn', async () => {
  const { LineTransport } = await import('../packages/acp-bridge/src/transport.js')
  const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'agy-reopen-')))
  const fakeBin = path.join(tmp, 'agy')
  const A = '6d4e5f60-4444-4555-8666-c77788889999'
  const B = '7e5f6071-5555-4666-8777-d8889999aaaa'
  const conversations = path.join(tmp, '.gemini', 'antigravity-cli', 'conversations')
  fs.mkdirSync(conversations, { recursive: true })
  fs.writeFileSync(fakeBin, `#!/usr/bin/env node
import readline from 'node:readline'
import { DatabaseSync } from 'node:sqlite'
const send = (obj) => process.stdout.write(JSON.stringify(obj) + '\\n')
const update = (sessionId, u) => send({ jsonrpc: '2.0', method: 'session/update', params: { sessionId, update: u } })
const steps = (id, rows) => {
  const d = new DatabaseSync(${JSON.stringify(conversations)} + '/' + id + '.db')
  d.exec('CREATE TABLE IF NOT EXISTS steps (idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, metadata BLOB, step_payload BLOB)')
  d.exec('DELETE FROM steps')
  const insert = d.prepare('INSERT INTO steps (idx, step_type, status, step_payload) VALUES (?, ?, ?, ?)')
  rows.forEach((r, i) => insert.run(i, r[0], r[1], r[2] ? Buffer.from(r[2], 'latin1') : null))
  d.close()
}
const A = ${JSON.stringify(A)}, B = ${JSON.stringify(B)}
readline.createInterface({ input: process.stdin }).on('line', (line) => {
  if (!line.trim()) return
  const msg = JSON.parse(line)
  if (msg.method === 'initialize') return send({ jsonrpc: '2.0', id: msg.id, result: { protocolVersion: 1, agentCapabilities: { loadSession: true, promptCapabilities: {} }, authMethods: [] } })
  if (msg.method === 'session/new') return send({ jsonrpc: '2.0', id: msg.id, result: { sessionId: 'sess-root' } })
  if (msg.method !== 'session/prompt') return msg.id != null && send({ jsonrpc: '2.0', id: msg.id, result: {} })
  const ROOT = msg.params.sessionId
  const launched = [[14, 3], [132, 3, 'call_a invoke_subagent "conversationId": "' + A + '"'], [132, 3, 'call_b invoke_subagent "conversationId": "' + B + '"'], [15, 3]]
  steps(ROOT, launched)
  steps(A, [[101, 3], [15, 3], [132, 2]])
  steps(B, [[101, 3], [15, 3], [132, 2]])
  for (const [id, child] of [['call_a', A], ['call_b', B]]) {
    update(ROOT, { sessionUpdate: 'tool_call', toolCallId: id, name: 'invoke_subagent', status: 'in_progress', kind: 'other', title: 'Run invoke_subagent', rawInput: { Prompt: 'Work.', Role: 'Worker' } })
    update(ROOT, { sessionUpdate: 'tool_call_update', toolCallId: id, status: 'completed', content: [{ type: 'content', content: { type: 'text', text: '"conversationId":  "' + child + '",' } }] })
  }
  update(ROOT, { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'Launched two; waiting.' } })
  // Both sub-agents work, relaying their calls on the root session; agy holds the root's prompt meanwhile.
  let n = 0
  const tick = setInterval(() => {
    n += 1
    for (const child of [A, B]) {
      if (child === A && n > 10) continue
      update(ROOT, { sessionUpdate: 'tool_call', toolCallId: child + ':call_' + n, name: 'run_command', status: 'in_progress', kind: 'execute', title: 'step ' + n, rawInput: { CommandLine: 'step ' + n } })
      update(ROOT, { sessionUpdate: 'tool_call_update', toolCallId: child + ':call_' + n, status: 'completed' })
    }
  }, 400)
  // At 5 s A reports back: the root wakes (a message step), says a line and goes idle again; B works on.
  setTimeout(() => {
    steps(A, [[101, 3], [15, 3], [132, 3], [15, 3]])
    steps(ROOT, [...launched, [101, 3], [15, 3]])
    update(ROOT, { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'A is done; waiting for B.' } })
  }, 5000)
  setTimeout(() => {
    clearInterval(tick)
    steps(B, [[101, 3], [15, 3], [132, 3], [15, 3]])
    send({ jsonrpc: '2.0', id: msg.id, result: { stopReason: 'end_turn' } })
  }, 22000)
})
`, { mode: 0o755 })
  const toServer = new PassThrough(), toClient = new PassThrough(), notes = []
  const server = serve({ input: toServer, output: toClient, adapter: antigravity, log: () => {}, env: { PATH: process.env.PATH, HOME: tmp, CODE_DESKTOP_AGENT_BINARY: fakeBin, CODE_DESKTOP_AGENT_VERSION: '1.5.21', CODE_DESKTOP_BRIDGE_STATE: path.join(tmp, 'state') } })
  const client = new LineTransport(toClient, toServer, { onRequest: async () => ({}), onNotification: (method, params) => notes.push({ method, params, at: Date.now() }), log: () => {} })
  client.start()
  try {
    await client.call('initialize', {}, 30000)
    const { thread } = await client.call('thread/start', { cwd: tmp }, 30000)
    const t0 = Date.now()
    await client.call('turn/start', { threadId: thread.id, input: [{ type: 'text', text: 'delegate', text_elements: [] }] }, 30000)
    await new Promise((resolve) => setTimeout(resolve, 19000))
    const root = notes.filter((note) => note.params?.threadId === thread.id && (note.method === 'turn/started' || note.method === 'turn/completed'))
    const timeline = root.map((note) => `${note.method}@${note.at - t0}`).join(' ')
    const started = root.filter((note) => note.method === 'turn/started')
    const completed = root.filter((note) => note.method === 'turn/completed')
    // The launch turn and A's wake turn, each closed; nothing since (B's relays are B's).
    assert.equal(started.length, 2, `two root turns (launch, wake): ${timeline}`)
    assert.equal(completed.length, 2, `both root turns ended while B works: ${timeline}`)
    assert.ok(completed[1].at - t0 < 12000, `the wake turn ended soon after the wake: ${timeline}`)
  } finally {
    await server.shutdown()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('antigravity sub-agent stats and Stop: a running sub-agent has an open turn and its tokens; Stop cancels it alone', async () => {
  const { LineTransport } = await import('../packages/acp-bridge/src/transport.js')
  const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'agy-stop-')))
  const fakeBin = path.join(tmp, 'agy')
  const child = '5c3d4e5f-3333-4444-8555-b66677778888'
  const conversations = path.join(tmp, '.gemini', 'antigravity-cli', 'conversations')
  const cancelLog = path.join(tmp, 'cancel.log')
  fs.mkdirSync(conversations, { recursive: true })
  fs.writeFileSync(fakeBin, `#!/usr/bin/env node
import readline from 'node:readline'
import fs from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
const send = (obj) => process.stdout.write(JSON.stringify(obj) + '\\n')
const update = (sessionId, u) => send({ jsonrpc: '2.0', method: 'session/update', params: { sessionId, update: u } })
// steps.metadata m.9 usage: 100 uncached input, 20 output, 50 cached input (170 tokens a model step).
const USAGE = Buffer.from([0x4a, 6, 0x10, 100, 0x18, 20, 0x28, 50])
const steps = (id, rows) => {
  const d = new DatabaseSync(${JSON.stringify(conversations)} + '/' + id + '.db')
  d.exec('CREATE TABLE IF NOT EXISTS steps (idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, metadata BLOB, step_payload BLOB)')
  d.exec('DELETE FROM steps')
  const insert = d.prepare('INSERT INTO steps (idx, step_type, status, metadata, step_payload) VALUES (?, ?, ?, ?, ?)')
  rows.forEach((r, i) => insert.run(i, r[0], r[1], r[0] === 15 ? USAGE : null, r[2] ? Buffer.from(r[2], 'latin1') : null))
  d.close()
}
const CHILD = ${JSON.stringify(child)}
let ROOT = null
readline.createInterface({ input: process.stdin }).on('line', (line) => {
  if (!line.trim()) return
  const msg = JSON.parse(line)
  if (msg.method === 'session/cancel') {
    fs.appendFileSync(${JSON.stringify(cancelLog)}, msg.params.sessionId + '\\n')
    // A call that was in flight when it stopped still reports in.
    setTimeout(() => update(ROOT, { sessionUpdate: 'tool_call_update', toolCallId: CHILD + ':call_late', status: 'completed', kind: 'execute', title: 'late', rawInput: { CommandLine: 'late' } }), 200)
    return
  }
  if (msg.method === 'initialize') return send({ jsonrpc: '2.0', id: msg.id, result: { protocolVersion: 1, agentCapabilities: { loadSession: true, promptCapabilities: {} }, authMethods: [] } })
  if (msg.method === 'session/new') return send({ jsonrpc: '2.0', id: msg.id, result: { sessionId: 'sess-root' } })
  if (msg.method !== 'session/prompt') return msg.id != null && send({ jsonrpc: '2.0', id: msg.id, result: {} })
  ROOT = msg.params.sessionId
  const wake = msg.params.prompt.map((b) => b.text ?? '').join('').includes('wake')
  const callId = wake ? 'call_wake' : 'call_sub'
  steps(ROOT, [[14, 3], [132, 3, callId + (wake ? ' send_message' : ' invoke_subagent "conversationId": "' + CHILD + '"')], [15, 3]])
  steps(CHILD, [[101, 3], [15, 3], [132, 2]])
  if (wake) update(ROOT, { sessionUpdate: 'tool_call', toolCallId: callId, name: 'send_message', status: 'completed', kind: 'other', title: 'Run send_message', rawInput: { Message: 'go on', Recipient: CHILD } })
  else {
    update(ROOT, { sessionUpdate: 'tool_call', toolCallId: callId, name: 'invoke_subagent', status: 'in_progress', kind: 'other', title: 'Run invoke_subagent', rawInput: { Prompt: 'Work.', Role: 'Worker' } })
    update(ROOT, { sessionUpdate: 'tool_call_update', toolCallId: callId, status: 'completed', content: [{ type: 'content', content: { type: 'text', text: '"conversationId":  "' + CHILD + '",' } }] })
  }
  update(ROOT, { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'ok' } })
  setTimeout(() => send({ jsonrpc: '2.0', id: msg.id, result: { stopReason: 'end_turn' } }), 300)
  if (wake) setTimeout(() => steps(CHILD, [[101, 3], [15, 3], [132, 3], [15, 3]]), 3000)
})
`, { mode: 0o755 })
  const toServer = new PassThrough(), toClient = new PassThrough(), notes = []
  const server = serve({ input: toServer, output: toClient, adapter: antigravity, log: () => {}, env: { PATH: process.env.PATH, HOME: tmp, CODE_DESKTOP_AGENT_BINARY: fakeBin, CODE_DESKTOP_AGENT_VERSION: '1.5.21', CODE_DESKTOP_BRIDGE_STATE: path.join(tmp, 'state') } })
  const client = new LineTransport(toClient, toServer, { onRequest: async () => ({}), onNotification: (method, params) => notes.push({ method, params }), log: () => {} })
  client.start()
  const call = (method, params) => client.call(method, params, 30000)
  const waitFor = async (match, from = 0, ms = 12000) => {
    const end = Date.now() + ms
    for (;;) {
      const found = notes.slice(from).find((note) => match(note.method, note.params))
      if (found) return found
      if (Date.now() > end) throw new Error('timed out waiting for a notification')
      await new Promise((resolve) => setTimeout(resolve, 20))
    }
  }
  const childTurn = (method, status) => (m, p) => m === method && p.threadId === child && (!status || p.turn?.status === status)
  const collab = (status) => (m, p) => m === 'item/completed' && p.item?.type === 'collabAgentToolCall' && p.item.agentsStates?.[child]?.status === status
  try {
    await call('initialize', {})
    const { thread } = await call('thread/start', { cwd: tmp })
    await call('turn/start', { threadId: thread.id, input: [{ type: 'text', text: 'delegate', text_elements: [] }] })
    // Running: an open turn on its thread (elapsed time, Stop) and its tokens.
    const started = await waitFor(childTurn('turn/started'))
    assert.ok(Number.isFinite(started.params.turn.startedAt), 'its turn has a start time')
    const usage = await waitFor((m, p) => m === 'thread/tokenUsage/updated' && p.threadId === child)
    assert.equal(usage.params.tokenUsage.total.totalTokens, 170, "its own conversation's tokens")
    // Stop: session/cancel on its conversation alone; stopped at once, its late call not shown, no new turn.
    const from = notes.length
    await call('turn/interrupt', { threadId: child, turnId: started.params.turn.id })
    const ended = await waitFor(childTurn('turn/completed', 'interrupted'), from)
    assert.ok(Number.isFinite(ended.params.turn.durationMs), 'its turn has a duration')
    await waitFor(collab('interrupted'), from)
    const cancelDeadline = Date.now() + 1500
    while (!fs.existsSync(cancelLog) || !fs.readFileSync(cancelLog, 'utf8').trim()) {
      if (Date.now() >= cancelDeadline) break
      await new Promise((resolve) => setTimeout(resolve, 25))
    }
    assert.deepEqual(fs.readFileSync(cancelLog, 'utf8').trim().split('\n'), [child], 'session/cancel named the sub-agent only')
    await new Promise((resolve) => setTimeout(resolve, 2600))
    assert.ok(!notes.slice(from).some((note) => childTurn('turn/started')(note.method, note.params)), 'its late relayed call opened no new turn')
    assert.ok(!notes.slice(from).some((note) => collab('running')(note.method, note.params)), 'it stays stopped')
    // The root wakes it: running again (a new turn), then completed.
    const woke = notes.length
    await call('turn/start', { threadId: thread.id, input: [{ type: 'text', text: 'wake it', text_elements: [] }] })
    await waitFor(collab('running'), woke)
    await waitFor(childTurn('turn/started'), woke)
    await waitFor(childTurn('turn/completed', 'completed'), woke)
    await waitFor(collab('completed'), woke)
  } finally {
    await server.shutdown()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})


test('antigravity run_workflow: its agents fill the workflow card, their relayed calls make no sub-agent threads', async () => {
  const { LineTransport } = await import('../packages/acp-bridge/src/transport.js')
  const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'agy-wf-')))
  const fakeBin = path.join(tmp, 'agy')
  const A = '3bb86b67-e8e0-41d4-ac38-8a16dc55614b', B = '7040e83c-1030-4372-82be-1089c286ba3a'
  const conversations = path.join(tmp, '.gemini', 'antigravity-cli', 'conversations')
  fs.mkdirSync(conversations, { recursive: true })
  fs.writeFileSync(fakeBin, `#!/usr/bin/env node
import readline from 'node:readline'
import { DatabaseSync } from 'node:sqlite'
const send = (obj) => process.stdout.write(JSON.stringify(obj) + '\\n')
const update = (sessionId, u) => send({ jsonrpc: '2.0', method: 'session/update', params: { sessionId, update: u } })
// protobuf, as agy writes it: [field, value] pairs; a string or nested pairs (length-delimited) or a number (varint).
const varint = (n) => { const out = []; do { let b = n % 128; n = Math.floor(n / 128); if (n) b |= 128; out.push(b) } while (n); return Buffer.from(out) }
const pb = (pairs) => Buffer.concat(pairs.map(([f, v]) => typeof v === 'number' ? Buffer.concat([varint(f * 8), varint(v)])
  : (() => { const body = Array.isArray(v) ? pb(v) : Buffer.from(v); return Buffer.concat([varint(f * 8 + 2), varint(body.length), body]) })()))
const steps = (id, rows) => {
  const d = new DatabaseSync(${JSON.stringify(conversations)} + '/' + id + '.db')
  d.exec('CREATE TABLE IF NOT EXISTS steps (idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, metadata BLOB, step_payload BLOB)')
  d.exec('DELETE FROM steps')
  const insert = d.prepare('INSERT INTO steps (idx, step_type, status, metadata, step_payload) VALUES (?, ?, ?, ?, ?)')
  rows.forEach((r, i) => insert.run(i, r[0], r[1], r[3] ?? null, r[2] ?? null))
  d.close()
}
const A = ${JSON.stringify(A)}, B = ${JSON.stringify(B)}, ROOT = 'sess-root'
const now = Math.floor(Date.now() / 1000)
const usage = (input, output, at) => pb([[1, [[1, at]]], [8, [[1, at + 2]]], [9, [[2, input], [3, output]]]])
const call = (id, name) => pb([[5, [[4, [[1, id], [2, name], [3, '{}']]]]]])
// headed false: agy has listed the agent before its phase's heading.
const record = (agents, headed = true) => pb([[5, [[4, [[1, 'call_wf'], [2, 'run_workflow']]]]], [140, [[2, [[3, [[5, 'Ran'], [9, [[1, 'Color check workflow']]],
  // As agy 1.5.21 lays it out: a phase's heading block, then a block of its agents.
  ...(headed ? [[10, [[1, '### Draft']]]] : []), [10, agents.filter((a) => a[0] === A).map((a) => [4, [[1, a[0]], [2, a[1]], [3, 'self']]])],
  ...(agents.some((a) => a[0] === B) ? [[10, [[1, '### Review']]], [10, [[4, [[1, B], [2, 'Reviewer'], [3, 'self']]]]]] : [])]]]]]]])
const relay = (owner, id, extra) => update(ROOT, { toolCallId: owner + ':' + id, ...extra })
readline.createInterface({ input: process.stdin }).on('line', (line) => {
  if (!line.trim()) return
  const msg = JSON.parse(line)
  if (msg.method === 'initialize') return send({ jsonrpc: '2.0', id: msg.id, result: { protocolVersion: 1, agentCapabilities: { loadSession: true, promptCapabilities: {} }, authMethods: [] } })
  if (msg.method === 'session/new') return send({ jsonrpc: '2.0', id: msg.id, result: { sessionId: ROOT } })
  if (msg.method !== 'session/prompt') return msg.id != null && send({ jsonrpc: '2.0', id: msg.id, result: {} })
  const script = 'phase("Draft")\\na = await agent("Pick a color.", schema={"type": "string"})\\nphase("Review")\\nb = await agent(f"Uppercase {a}.", schema={"type": "string"})\\nreturn b'
  update(ROOT, { sessionUpdate: 'tool_call', toolCallId: 'call_wf', name: 'run_workflow', status: 'in_progress', kind: 'other', title: 'Run run_workflow', rawInput: { Description: 'Color check', Script: script } })
  // The first agent starts: agy names it in the run's record, then it works (and relays its command, asked about on the root).
  steps(ROOT, [[14, 3], [15, 3], [132, 2, record([[A, 'Drafter']], false)]])
  setTimeout(() => steps(ROOT, [[14, 3], [15, 3], [132, 2, record([[A, 'Drafter']])]]), 1800)
  steps(A, [[14, 3], [15, 3, null, usage(1000, 50, now)], [132, 2, call('call_cmd', 'run_command')]])
  setTimeout(() => {
    relay(A, 'call_cmd', { sessionUpdate: 'tool_call', name: 'run_command', status: 'pending', kind: 'execute', title: 'ls', args: { CommandLine: 'ls' } })
    send({ jsonrpc: '2.0', id: 'perm-a', method: 'session/request_permission', params: { sessionId: ROOT, toolCall: { sessionUpdate: 'tool_call', toolCallId: A + ':call_cmd', name: 'run_command', args: { CommandLine: 'ls' }, status: 'pending', kind: 'execute', title: 'ls' }, options: [{ optionId: 'allow', kind: 'allow_once', name: 'Allow' }, { optionId: 'reject', kind: 'reject_once', name: 'Reject' }] } })
    relay(A, 'call_cmd', { sessionUpdate: 'tool_call_update', status: 'in_progress', rawInput: { CommandLine: 'ls' } })
  }, 300)
  // It finishes (its finish call), the second starts and finishes.
  setTimeout(() => {
    relay(A, 'call_cmd', { sessionUpdate: 'tool_call_update', status: 'completed' })
    steps(A, [[14, 3], [15, 3, null, usage(1000, 50, now)], [132, 3, call('call_cmd', 'run_command')], [15, 3, null, usage(1200, 30, now + 1)], [132, 3, call('call_fin', 'finish')]])
    steps(ROOT, [[14, 3], [15, 3], [132, 2, record([[A, 'Drafter'], [B, 'Reviewer']])]])
    steps(B, [[14, 3], [15, 2]])
  }, 2600)
  setTimeout(() => {
    steps(B, [[14, 3], [15, 3, null, usage(500, 10, now + 2)], [132, 3, call('call_fin', 'finish')]])
    steps(ROOT, [[14, 3], [15, 3], [132, 3, record([[A, 'Drafter'], [B, 'Reviewer']])], [15, 3]])
    update(ROOT, { sessionUpdate: 'tool_call_update', toolCallId: 'call_wf', status: 'completed', content: [{ type: 'content', content: { type: 'text', text: 'Workflow "Color check" completed.\\nOutput:\\nBLUE' } }] })
    update(ROOT, { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'It returned BLUE.' } })
    send({ jsonrpc: '2.0', id: msg.id, result: { stopReason: 'end_turn' } })
  }, 5200)
})
`, { mode: 0o755 })

  const env = { PATH: process.env.PATH, HOME: tmp, CODE_DESKTOP_AGENT_BINARY: fakeBin, CODE_DESKTOP_AGENT_VERSION: '1.5.21', CODE_DESKTOP_BRIDGE_STATE: path.join(tmp, 'state') }
  const toServer = new PassThrough()
  const toClient = new PassThrough()
  const server = serve({ input: toServer, output: toClient, adapter: antigravity, log: () => {}, env })
  const notes = []
  const asked = []
  const client = new LineTransport(toClient, toServer, { onRequest: async (method, params) => { asked.push({ method, params }); return { decision: 'accept' } }, onNotification: (method, params) => notes.push({ method, params, at: Date.now() }), log: () => {} })
  client.start()
  const call = (method, params) => client.call(method, params, 30000)
  const runs = () => notes.filter((note) => note.params?.item?.workflowRun).map((note) => note.params.item.workflowRun)
  const agentsOf = (run) => (run?.workflowProgress ?? []).filter((part) => part.type === 'workflow_agent')
  let rootId
  try {
    await call('initialize', {})
    const { thread } = await call('thread/start', { cwd: tmp })
    rootId = thread.id
    const { turn } = await call('turn/start', { threadId: thread.id, input: [{ type: 'text', text: 'run the color check', text_elements: [] }] })
    const end = Date.now() + 20000
    while (!notes.some((note) => note.method === 'turn/completed' && note.params.turn.id === turn.id)) {
      if (Date.now() > end) throw new Error('turn did not end')
      await new Promise((resolve) => setTimeout(resolve, 50))
    }
    // While it ran: the first agent at work in the card, under its phase, with its tokens.
    const live = runs().find((run) => run.status === 'running' && agentsOf(run).some((agent) => agent.id === A && agent.state === 'progress'))
    assert.ok(live, 'a running agent showed in the workflow card')
    const drafter = agentsOf(live).find((agent) => agent.id === A)
    assert.equal(drafter.label, 'Drafter')
    assert.ok(drafter.tokens >= 1050, `its tokens so far: ${drafter.tokens}`)
    // At the end: both agents done, in their phases, the run's tokens theirs.
    const last = runs().at(-1)
    assert.equal(last.status, 'completed')
    assert.deepEqual(agentsOf(last).map((agent) => [agent.label, agent.phaseTitle, agent.state]), [['Drafter', 'Draft', 'done'], ['Reviewer', 'Review', 'done']])
    assert.deepEqual(last.workflowProgress.filter((part) => part.type === 'workflow_phase').map((part) => part.title), ['Draft', 'Review'])
    assert.equal(last.usage.totalTokens, 1050 + 1230 + 510)
    // The agents are no sub-agent threads (no stray "Agent" rows in Background tasks), and their calls are in no turn.
    assert.ok(!notes.some((note) => note.method === 'thread/started' && [A, B].includes(note.params.thread?.id)), 'no thread for a workflow agent')
    const read = await call('thread/read', { threadId: thread.id, includeTurns: true })
    assert.ok(!read.thread.turns.flatMap((t) => t.items).some((item) => String(item.id).startsWith(A + ':')), 'no relayed call in the root')
    assert.ok(!notes.some((note) => note.params?.threadId === thread.id && note.method === 'item/started' && String(note.params.item?.id).startsWith(A + ':')), 'no relayed row')
  } finally {
    await server.shutdown()
  }

  // A session an earlier bridge saved: the run without agents, a stray thread made of an agent's relayed call.
  try {
    const indexFile = path.join(tmp, 'state', 'index.json')
    const index = JSON.parse(fs.readFileSync(indexFile, 'utf8'))
    index.threads[A] = { cwd: tmp, parentThreadId: rootId, createdAt: Date.now(), subagent: true, agentLabel: null }
    fs.writeFileSync(indexFile, JSON.stringify(index))
    const file = path.join(tmp, 'state', 'threads', `${rootId}.json`)
    const saved = JSON.parse(fs.readFileSync(file, 'utf8'))
    for (const item of saved.turns.flatMap((t) => t.items)) if (item.workflowRun) item.workflowRun.workflowProgress = item.workflowRun.workflowProgress.filter((part) => part.type !== 'workflow_agent')
    fs.writeFileSync(file, JSON.stringify(saved))
    await new Promise((resolve) => setTimeout(resolve, 300))
    const toServer2 = new PassThrough()
    const toClient2 = new PassThrough()
    const server2 = serve({ input: toServer2, output: toClient2, adapter: antigravity, log: () => {}, env })
    const client2 = new LineTransport(toClient2, toServer2, { onRequest: async () => ({}), onNotification: () => {}, log: () => {} })
    client2.start()
    try {
      await client2.call('initialize', {}, 30000)
      const resumed = await client2.call('thread/resume', { threadId: rootId, cwd: tmp }, 30000)
      const run = resumed.thread.turns.flatMap((t) => t.items).find((item) => item.workflowRun)?.workflowRun
      assert.deepEqual(agentsOf(run).map((agent) => [agent.label, agent.state]), [['Drafter', 'done'], ['Reviewer', 'done']], 'the saved run gets its agents')
      const listed = await client2.call('thread/list', {}, 30000)
      assert.ok(!(listed.data ?? []).some((row) => row.id === A), 'the stray agent thread is gone')
      await new Promise((resolve) => setTimeout(resolve, 300))
      assert.ok(!JSON.parse(fs.readFileSync(indexFile, 'utf8')).threads[A], 'and out of the index')
    } finally {
      await server2.shutdown()
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('antigravity run_workflow in the background: the turn ends while it runs, its card follows it to the end, Stop cancels it', async () => {
  const { LineTransport } = await import('../packages/acp-bridge/src/transport.js')
  const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'agy-wfbg-')))
  const fakeBin = path.join(tmp, 'agy')
  const A = '5c1e2a40-6f0b-4d8e-9a51-2b7c3d4e5f60', B = '9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d'
  const conversations = path.join(tmp, '.gemini', 'antigravity-cli', 'conversations')
  fs.mkdirSync(conversations, { recursive: true })
  fs.writeFileSync(fakeBin, `#!/usr/bin/env node
import readline from 'node:readline'
import { DatabaseSync } from 'node:sqlite'
const send = (obj) => process.stdout.write(JSON.stringify(obj) + '\\n')
const update = (sessionId, u) => send({ jsonrpc: '2.0', method: 'session/update', params: { sessionId, update: u } })
const varint = (n) => { const out = []; do { let b = n % 128; n = Math.floor(n / 128); if (n) b |= 128; out.push(b) } while (n); return Buffer.from(out) }
const pb = (pairs) => Buffer.concat(pairs.map(([f, v]) => typeof v === 'number' ? Buffer.concat([varint(f * 8), varint(v)])
  : (() => { const body = Array.isArray(v) ? pb(v) : Buffer.from(v); return Buffer.concat([varint(f * 8 + 2), varint(body.length), body]) })()))
const steps = (id, rows) => {
  const d = new DatabaseSync(${JSON.stringify(conversations)} + '/' + id + '.db')
  d.exec('CREATE TABLE IF NOT EXISTS steps (idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, metadata BLOB, step_payload BLOB)')
  d.exec('DELETE FROM steps')
  const insert = d.prepare('INSERT INTO steps (idx, step_type, status, metadata, step_payload) VALUES (?, ?, ?, ?, ?)')
  rows.forEach((r, i) => insert.run(i, r[0], r[1], r[3] ?? null, r[2] ?? null))
  d.close()
}
const A = ${JSON.stringify(A)}, B = ${JSON.stringify(B)}, ROOT = 'sess-root'
const now = Math.floor(Date.now() / 1000)
const usage = (input, output, at) => pb([[1, [[1, at]]], [8, [[1, at + 2]]], [9, [[2, input], [3, output]]]])
const call = (id, name) => pb([[5, [[4, [[1, id], [2, name], [3, '{}']]]]]])
const record = (callId, agents) => pb([[5, [[4, [[1, callId], [2, 'run_workflow']]]]], [140, [[2, [[3, [[5, 'Ran'],
  [10, [[1, '### Draft']]], [10, agents.filter((a) => a[0] === A).map((a) => [4, [[1, a[0]], [2, a[1]], [3, 'self']]])],
  ...(agents.some((a) => a[0] === B) ? [[10, [[1, '### Review']]], [10, [[4, [[1, B], [2, 'Reviewer'], [3, 'self']]]]]] : [])]]]]]]])
let held = null
readline.createInterface({ input: process.stdin }).on('line', (line) => {
  if (!line.trim()) return
  const msg = JSON.parse(line)
  if (msg.method === 'initialize') return send({ jsonrpc: '2.0', id: msg.id, result: { protocolVersion: 1, agentCapabilities: { loadSession: true, promptCapabilities: {} }, authMethods: [] } })
  if (msg.method === 'session/new') return send({ jsonrpc: '2.0', id: msg.id, result: { sessionId: ROOT } })
  // Cancel: the held prompt's workflow stops (agy ends its call), the prompt returns cancelled.
  if (msg.method === 'session/cancel') {
    if (!held) return
    update(ROOT, { sessionUpdate: 'tool_call_update', toolCallId: 'call_wf2', status: 'failed', content: [{ type: 'content', content: { type: 'text', text: 'Workflow cancelled.' } }] })
    send({ jsonrpc: '2.0', id: held, result: { stopReason: 'cancelled' } })
    held = null
    return
  }
  if (msg.method !== 'session/prompt') return msg.id != null && send({ jsonrpc: '2.0', id: msg.id, result: {} })
  const text = msg.params.prompt.map((p) => p.text ?? '').join(' ')
  const script = 'phase("Draft")\\na = await agent("Pick a color.")\\nphase("Review")\\nb = await agent(f"Uppercase {a}.")\\nreturn b'
  if (text.includes('stop test')) {
    // A second workflow, left running until Stop.
    update(ROOT, { sessionUpdate: 'tool_call', toolCallId: 'call_wf2', name: 'run_workflow', status: 'in_progress', kind: 'other', title: 'Run run_workflow', rawInput: { Description: 'Long run', Script: script } })
    steps(ROOT, [[14, 3], [15, 3], [132, 3, record('call_wf', [[A, 'Drafter'], [B, 'Reviewer']])], [15, 3], [14, 3], [132, 2, record('call_wf2', [])], [15, 3]])
    update(ROOT, { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'Started the long run.' } })
    held = msg.id
    return
  }
  update(ROOT, { sessionUpdate: 'tool_call', toolCallId: 'call_wf', name: 'run_workflow', status: 'in_progress', kind: 'other', title: 'Run run_workflow', rawInput: { Description: 'Color check', Script: script } })
  // agy backgrounds the run: the root's model answers and rests while the run_workflow step runs.
  steps(ROOT, [[14, 3], [15, 3], [132, 2, record('call_wf', [[A, 'Drafter']])], [15, 3]])
  steps(A, [[14, 3], [15, 3, null, usage(1000, 50, now)], [132, 2, call('call_cmd', 'run_command')]])
  update(ROOT, { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'The workflow is running in the background.' } })
  setTimeout(() => {
    steps(A, [[14, 3], [15, 3, null, usage(1000, 50, now)], [132, 3, call('call_cmd', 'run_command')], [15, 3, null, usage(1200, 30, now + 1)], [132, 3, call('call_fin', 'finish')]])
    steps(ROOT, [[14, 3], [15, 3], [132, 2, record('call_wf', [[A, 'Drafter'], [B, 'Reviewer']])], [15, 3]])
    steps(B, [[14, 3], [15, 2]])
  }, 3500)
  setTimeout(() => {
    steps(B, [[14, 3], [15, 3, null, usage(500, 10, now + 2)], [132, 3, call('call_fin', 'finish')]])
    steps(ROOT, [[14, 3], [15, 3], [132, 3, record('call_wf', [[A, 'Drafter'], [B, 'Reviewer']])], [15, 3]])
    update(ROOT, { sessionUpdate: 'tool_call_update', toolCallId: 'call_wf', status: 'completed', content: [{ type: 'content', content: { type: 'text', text: 'Workflow "Color check" completed.\\nOutput:\\nBLUE' } }] })
    update(ROOT, { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'It returned BLUE.' } })
    send({ jsonrpc: '2.0', id: msg.id, result: { stopReason: 'end_turn' } })
  }, 6000)
})
`, { mode: 0o755 })

  const env = { PATH: process.env.PATH, HOME: tmp, CODE_DESKTOP_AGENT_BINARY: fakeBin, CODE_DESKTOP_AGENT_VERSION: '1.5.21', CODE_DESKTOP_BRIDGE_STATE: path.join(tmp, 'state') }
  const toServer = new PassThrough()
  const toClient = new PassThrough()
  const server = serve({ input: toServer, output: toClient, adapter: antigravity, log: () => {}, env })
  const notes = []
  const client = new LineTransport(toClient, toServer, { onRequest: async () => ({ decision: 'accept' }), onNotification: (method, params) => notes.push({ method, params, at: Date.now() }), log: () => {} })
  client.start()
  const call = (method, params) => client.call(method, params, 30000)
  const runNotes = (callId) => notes.filter((note) => note.params?.item?.workflowRun?.callId === callId)
  const agentsOf = (run) => (run?.workflowProgress ?? []).filter((part) => part.type === 'workflow_agent')
  const until = async (what, check, ms = 20000) => {
    const end = Date.now() + ms
    while (!check()) { if (Date.now() > end) throw new Error(`timed out: ${what}`); await new Promise((resolve) => setTimeout(resolve, 50)) }
  }
  try {
    await call('initialize', {})
    const { thread } = await call('thread/start', { cwd: tmp })
    const { turn } = await call('turn/start', { threadId: thread.id, input: [{ type: 'text', text: 'run the color check', text_elements: [] }] })
    await until('the turn ends', () => notes.some((note) => note.method === 'turn/completed' && note.params.turn.id === turn.id))
    // The turn ended while the run ran (the user can go on): the card still running, in the background.
    const ended = notes.find((note) => note.method === 'turn/completed' && note.params.turn.id === turn.id)
    const before = runNotes('call_wf').filter((note) => note.at <= ended.at).at(-1).params.item.workflowRun
    assert.equal(before.status, 'running', 'the run still runs when its turn ends')
    assert.equal(before.background, true)
    // Its agents keep coming in, and its end settles the same card.
    await until('the run completes', () => runNotes('call_wf').some((note) => note.params.item.workflowRun.status === 'completed'))
    const last = runNotes('call_wf').at(-1).params.item.workflowRun
    assert.equal(last.status, 'completed')
    assert.deepEqual(agentsOf(last).map((agent) => [agent.label, agent.phaseTitle, agent.state]), [['Drafter', 'Draft', 'done'], ['Reviewer', 'Review', 'done']])
    assert.equal(last.usage.totalTokens, 1050 + 1230 + 510)
    assert.equal(new Set(runNotes('call_wf').map((note) => note.params.item.id)).size, 1, 'one card')
    // What agy says after (its report) is a turn of its own, which ends when the held prompt returns.
    await until('the report turn ends', () => notes.some((note) => note.method === 'turn/completed' && note.params.turn.id !== turn.id))
    let read = await call('thread/read', { threadId: thread.id, includeTurns: true })
    assert.equal(read.thread.turns.flatMap((t) => t.items).filter((item) => item.workflowRun).length, 1, 'no second card from the late call update')
    assert.ok(read.thread.turns.at(-1).items.some((item) => item.type === 'agentMessage' && /BLUE/.test(item.text)))
    assert.equal(read.thread.status?.type ?? 'idle', 'idle')

    // A second run, stopped from its card after its turn ended: the held prompt is cancelled, the card says stopped.
    const second = (await call('turn/start', { threadId: thread.id, input: [{ type: 'text', text: 'stop test', text_elements: [] }] })).turn
    await until('the second turn ends', () => notes.some((note) => note.method === 'turn/completed' && note.params.turn.id === second.id))
    assert.equal(runNotes('call_wf2').at(-1).params.item.workflowRun.status, 'running')
    assert.deepEqual(await call('codeDesktop/workflow/stop', { threadId: thread.id, runId: 'call-call_wf2' }), { status: 'stopping', scope: 'turn' })
    await until('the run stops', () => runNotes('call_wf2').at(-1).params.item.workflowRun.status !== 'running', 5000)
    assert.equal(runNotes('call_wf2').at(-1).params.item.workflowRun.status, 'stopped')
    read = await call('thread/read', { threadId: thread.id, includeTurns: true })
    assert.equal(read.thread.turns.flatMap((t) => t.items).filter((item) => item.workflowRun).length, 2)
  } finally {
    await server.shutdown()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('antigravity contextBreakdown parses gen_metadata sections and tool declarations from SQLite DB', async () => {
  const { DatabaseSync } = await import('node:sqlite')
  const varint = (n) => {
    const out = []
    let v = n
    do { let b = v & 0x7f; v = Math.floor(v / 128); if (v > 0) b |= 0x80; out.push(b) } while (v > 0)
    return Buffer.from(out)
  }
  const lenField = (field, data) => {
    const buf = Buffer.isBuffer(data) ? data : Buffer.from(String(data), 'utf8')
    return Buffer.concat([varint((field << 3) | 2), varint(buf.length), buf])
  }
  const section = (name, text) => Buffer.concat([lenField(1, name), lenField(2, text)])
  const tool = (name, desc, schema) => Buffer.concat([lenField(1, name), lenField(2, desc), lenField(3, schema)])

  const payload = Buffer.concat([
    lenField(1, 'fallback'),
    lenField(16, section('identity', 'x'.repeat(400))),
    lenField(16, section('guidelines', 'y'.repeat(400))),
    lenField(16, section('skills', 's'.repeat(800))),
    lenField(16, section('mcp_servers', 'm'.repeat(200))),
    lenField(8, tool('read_file', 'Reads a file.', '{"type":"object","properties":{"Path":{"type":"string"}}}')),
    lenField(8, tool('mcp_code_desktop_read_page', 'Read preview page.', '{"type":"object","properties":{"filter":{"type":"string"}}}')),
    lenField(8, tool('mcp_chrome-devtools_click', 'Click element.', '{"type":"object","properties":{"uid":{"type":"string"}}}')),
  ])
  const blob = lenField(1, payload)

  const parsed = parseAntigravityContextBreakdown(blob)
  assert.equal(parsed.measure, 'antigravity-gen-metadata')
  assert.equal(parsed.categories.systemPrompt.tokens, 200)
  assert.equal(parsed.categories.skills.tokens, 200)
  assert.equal(parsed.categories.mcpServerInstructions.tokens, 50)
  assert.ok(parsed.categories.systemTools.tokens > 0)
  assert.ok(parsed.categories.mcpTools.tokens > 0)
  assert.deepEqual(
    parsed.mcpTools.map((t) => [t.serverName, t.name, t.isLoaded]),
    [['code_desktop', 'read_page', true], ['chrome-devtools', 'click', true]],
  )

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-ctx-'))
  try {
    const convDir = path.join(tmp, '.gemini', 'antigravity-cli', 'conversations')
    fs.mkdirSync(convDir, { recursive: true })
    const db = new DatabaseSync(path.join(convDir, 'sess-1.db'))
    db.exec('CREATE TABLE gen_metadata (idx INTEGER PRIMARY KEY, data BLOB, size INTEGER)')
    db.prepare('INSERT INTO gen_metadata (idx, data, size) VALUES (0, ?, 0)').run(blob)
    db.prepare('INSERT INTO gen_metadata (idx, data, size) VALUES (1, ?, 0)').run(lenField(3, 'compact-row-without-f1'))
    db.close()

    const fromDb = readAntigravityContextBreakdown({ HOME: tmp }, 'sess-1')
    assert.deepEqual(fromDb, parsed)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('BUG-01: dbTouchedMs ignores 0-byte WAL files; antigravityAgentFacts respects settled/staleMs and quiet threshold', async () => {
  const {
    dbTouchedMs,
    antigravitySubagentState,
    antigravityAgentFacts,
  } = await import('../packages/acp-bridge/src/agents/antigravity.js')
  const { DatabaseSync } = await import('node:sqlite')
  const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'agy-bug01-')))
  const dir = path.join(tmp, '.gemini', 'antigravity-cli', 'conversations')
  fs.mkdirSync(dir, { recursive: true })
  const env = { HOME: tmp }
  try {
    // 1. WAL mode DB with stale mtime + fresh 0-byte -wal file must NOT self-poison as running.
    const file = path.join(dir, 'wal-sub.db')
    const db = new DatabaseSync(file)
    db.exec('PRAGMA journal_mode = WAL; CREATE TABLE steps (idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, metadata BLOB, step_payload BLOB)')
    db.prepare('INSERT INTO steps (idx, step_type, status) VALUES (0, 101, 3), (1, 132, 2)').run()
    db.close()
    const oldMs = Date.now() - 300_000
    const oldSec = oldMs / 1000
    fs.utimesSync(file, oldSec, oldSec)
    // Explicitly create a fresh 0-byte -wal file (as readOnly open creates).
    fs.writeFileSync(`${file}-wal`, Buffer.alloc(0))
    assert.ok(Math.abs(dbTouchedMs(file) - oldMs) < 2000, '0-byte -wal mtime is ignored')
    assert.equal(antigravitySubagentState(env, 'wal-sub', { staleMs: 60_000 }), 'interrupted', 'stale running step with 0-byte WAL settles as interrupted')

    // Non-empty WAL with fresh mtime IS counted.
    fs.writeFileSync(`${file}-wal`, Buffer.from('non-empty-wal-bytes'))
    assert.ok(Date.now() - dbTouchedMs(file) < 5000, 'non-empty -wal mtime is counted')
    assert.equal(antigravitySubagentState(env, 'wal-sub', { staleMs: 60_000 }), 'running')

    // 2. Agent ending on a tool call (not finish / not planner response): no permanent fake running.
    const deadFile = path.join(dir, 'dead-wf-agent.db')
    const db2 = new DatabaseSync(deadFile)
    db2.exec('CREATE TABLE steps (idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, metadata BLOB, step_payload BLOB)')
    db2.prepare('INSERT INTO steps (idx, step_type, status) VALUES (0, 101, 3), (1, 132, 3)').run()
    db2.close()
    const quietSec = (Date.now() - 250_000) / 1000
    fs.utimesSync(deadFile, quietSec, quietSec)
    assert.equal(antigravityAgentFacts(env, 'dead-wf-agent', { settled: true })?.state, 'completed', 'settled: true does not force running')
    assert.equal(antigravityAgentFacts(env, 'dead-wf-agent', { staleMs: 60_000 })?.state, 'completed', 'finite staleMs does not force running')
    assert.equal(antigravityAgentFacts(env, 'dead-wf-agent')?.state, 'completed', 'past SUBAGENT_QUIET_MS does not force running')
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('BUG-02 & BUG-09: workflow cancellation priority, durationMs on cut agents, missing-run undefined, DONE/CANCELLED step convergence, and restart settlement', async () => {
  const { antigravityWorkflowFromProgress } = await import('../packages/acp-bridge/src/agents/antigravity.js')
  const { LineTransport } = await import('../packages/acp-bridge/src/transport.js')
  const { DatabaseSync } = await import('node:sqlite')

  // 1. Unit checks on antigravityWorkflowRun, workflowInterrupted, workflowLost, antigravityWorkflowFromProgress.
  const baseCall = { toolCallId: 'wf-cancel', _meta: { toolName: 'run_workflow' }, rawInput: { Description: 'Cancel test' } }
  const running = {
    ...antigravityWorkflowRun(baseCall, null, { time: 1000 }),
    workflowProgress: [
      { type: 'workflow_agent', index: 1, id: 'a1', label: 'A1', state: 'progress', startedAt: 1200 },
    ],
  }
  const cancelledDespiteFailed = antigravityWorkflowRun(baseCall, running, { time: 3200, done: true, failed: true, cancelled: true, output: 'Error: failed' })
  assert.equal(cancelledDespiteFailed.status, 'stopped', 'cancelled takes precedence over failed')
  assert.equal(cancelledDespiteFailed.workflowProgress[0].state, 'error')
  assert.equal(cancelledDespiteFailed.workflowProgress[0].durationMs, 2000, 'cut agent gets durationMs')

  const interrupted = antigravity.workflowInterrupted(running, 4200)
  assert.equal(interrupted.status, 'stopped')
  assert.equal(interrupted.workflowProgress[0].durationMs, 3000)

  const lost = antigravity.workflowLost(running, 5200)
  assert.equal(lost.status, 'failed')
  assert.equal(lost.workflowProgress[0].durationMs, 4000)

  // Missing from DB -> undefined when running (activates server.js workflowLost path).
  assert.equal(antigravityWorkflowFromProgress(running, undefined, null, { time: 6000 }), undefined)
  // Step status DONE / CANCELLED even with empty groups converges run and fills durationMs.
  const doneFromStep = antigravityWorkflowFromProgress(running, { status: 3, groups: [] }, null, { time: 6200 })
  assert.equal(doneFromStep.status, 'completed')
  assert.equal(doneFromStep.completedAt, 6200)
  assert.equal(doneFromStep.durationMs, 5200)
  assert.equal(doneFromStep.workflowProgress[0].state, 'done')
  assert.equal(doneFromStep.workflowProgress[0].durationMs, 5000)

  const cancelledFromStep = antigravityWorkflowFromProgress(running, { status: 6, groups: [] }, null, { time: 7200 })
  assert.equal(cancelledFromStep.status, 'stopped')
  assert.equal(cancelledFromStep.workflowProgress[0].state, 'error')
  assert.equal(cancelledFromStep.workflowProgress[0].durationMs, 6000)

  // 2. Restart test: fillWorkflowAgents settles stale running workflows on disk and persists them.
  const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'agy-bug02-')))
  const stateDir = path.join(tmp, 'state')
  const convDir = path.join(tmp, '.gemini', 'antigravity-cli', 'conversations')
  fs.mkdirSync(path.join(stateDir, 'threads'), { recursive: true })
  fs.mkdirSync(convDir, { recursive: true })
  const varint = (n) => { const out = []; do { let b = n % 128; n = Math.floor(n / 128); if (n) b |= 128; out.push(b) } while (n); return Buffer.from(out) }
  const pb = (pairs) => Buffer.concat(pairs.map(([f, v]) => typeof v === 'number' ? Buffer.concat([varint(f * 8), varint(v)])
    : (() => { const body = Array.isArray(v) ? pb(v) : Buffer.from(v); return Buffer.concat([varint(f * 8 + 2), varint(body.length), body]) })()))
  const wfStep = (callId) => pb([[5, [[4, [[1, callId], [2, 'run_workflow']]]]], [140, [[2, [[3, [[5, 'Ran']]]]]]]])

  const db = new DatabaseSync(path.join(convDir, 'sess-wf-restart.db'))
  db.exec('CREATE TABLE steps (idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, metadata BLOB, step_payload BLOB)')
  // wf_done finished in DB (status 3); wf_stuck still running in DB (status 2) with no live host.
  db.prepare('INSERT INTO steps (idx, step_type, status, step_payload) VALUES (0, 132, 3, ?), (1, 132, 2, ?)').run(wfStep('wf_done'), wfStep('wf_stuck'))
  db.close()

  const fakeBin = path.join(tmp, 'agy')
  fs.writeFileSync(fakeBin, `#!/usr/bin/env node
import readline from 'node:readline'
const send = (o) => process.stdout.write(JSON.stringify(o) + '\\n')
readline.createInterface({ input: process.stdin }).on('line', (line) => {
  if (!line.trim()) return
  const m = JSON.parse(line)
  if (m.id == null) return
  if (m.method === 'initialize') send({ jsonrpc: '2.0', id: m.id, result: { protocolVersion: 1, agentCapabilities: { loadSession: true, sessionCapabilities: { resume: {} } }, authMethods: [] } })
  else send({ jsonrpc: '2.0', id: m.id, result: {} })
})
`, { mode: 0o755 })

  fs.writeFileSync(path.join(stateDir, 'index.json'), JSON.stringify({
    version: 1,
    threads: { 'sess-wf-restart': { cwd: tmp, createdAt: Date.now() - 10_000, updatedAt: Date.now() - 5000, preview: 'wf' } },
  }))
  fs.writeFileSync(path.join(stateDir, 'threads', 'sess-wf-restart.json'), JSON.stringify({
    turns: [{
      id: 't1',
      status: 'completed',
      startedAtMs: Date.now() - 10_000,
      completedAtMs: Date.now() - 5000,
      items: [
        { type: 'dynamicToolCall', id: 'wf_done', tool: 'run_workflow', status: 'completed', workflowRun: { id: 'call-wf_done', callId: 'wf_done', status: 'running', startedAt: Date.now() - 9000, workflowProgress: [{ type: 'workflow_agent', index: 1, id: 'ag1', label: 'Ag1', state: 'progress', startedAt: Date.now() - 8000 }] } },
        { type: 'dynamicToolCall', id: 'wf_stuck', tool: 'run_workflow', status: 'completed', workflowRun: { id: 'call-wf_stuck', callId: 'wf_stuck', status: 'running', startedAt: Date.now() - 9000, workflowProgress: [{ type: 'workflow_agent', index: 1, id: 'ag2', label: 'Ag2', state: 'progress', startedAt: Date.now() - 8000 }] } },
      ],
    }],
  }))

  const toServer = new PassThrough(), toClient = new PassThrough()
  const server = serve({
    input: toServer, output: toClient, adapter: antigravity, log: () => {},
    env: { PATH: process.env.PATH, HOME: tmp, CODE_DESKTOP_AGENT_BINARY: fakeBin, CODE_DESKTOP_AGENT_VERSION: '1.5.21', CODE_DESKTOP_BRIDGE_STATE: stateDir },
  })
  const client = new LineTransport(toClient, toServer, { onRequest: async () => ({}), onNotification: () => {}, log: () => {} })
  client.start()
  try {
    await client.call('initialize', {}, 30000)
    const resumed = await client.call('thread/resume', { threadId: 'sess-wf-restart', cwd: tmp }, 30000)
    const runs = resumed.thread.turns[0].items.map((item) => item.workflowRun)
    assert.equal(runs[0].status, 'completed', 'DB DONE workflow settled as completed on resume')
    assert.ok(Number.isFinite(runs[0].workflowProgress[0].durationMs))
    assert.equal(runs[1].status, 'stopped', 'orphaned DB RUNNING workflow settled as stopped on resume')
    assert.ok(Number.isFinite(runs[1].workflowProgress[0].durationMs))
    const persisted = JSON.parse(fs.readFileSync(path.join(stateDir, 'threads', 'sess-wf-restart.json'), 'utf8'))
    assert.deepEqual(persisted.turns[0].items.map((i) => i.workflowRun.status), ['completed', 'stopped'], 'settled statuses persisted to disk')
  } finally {
    await server.shutdown()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('BUG-03 & BUG-04: unsubscribe protects running delegates; closeThread and host crash settle delegates/workflows; orphaned delegate verified & interruptible', async () => {
  const { LineTransport } = await import('../packages/acp-bridge/src/transport.js')
  const { DatabaseSync } = await import('node:sqlite')
  const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'agy-bug0304-')))
  const stateDir = path.join(tmp, 'state')
  const convDir = path.join(tmp, '.gemini', 'antigravity-cli', 'conversations')
  fs.mkdirSync(convDir, { recursive: true })
  const childId = '7d1e2f3a-1111-4222-8333-444455556666'
  const fakeBin = path.join(tmp, 'agy')
  const pidLog = path.join(tmp, 'host.pid')
  fs.writeFileSync(fakeBin, `#!/usr/bin/env node
import fs from 'node:fs'
import readline from 'node:readline'
import { DatabaseSync } from 'node:sqlite'
fs.writeFileSync(${JSON.stringify(pidLog)}, String(process.pid))
const send = (o) => process.stdout.write(JSON.stringify(o) + '\\n')
const update = (sid, u) => send({ jsonrpc: '2.0', method: 'session/update', params: { sessionId: sid, update: u } })
const writeSteps = (id, rows) => {
  const d = new DatabaseSync(${JSON.stringify(convDir)} + '/' + id + '.db')
  d.exec('CREATE TABLE IF NOT EXISTS steps (idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, metadata BLOB, step_payload BLOB)')
  d.exec('DELETE FROM steps')
  rows.forEach((r, i) => d.prepare('INSERT INTO steps (idx, step_type, status, step_payload) VALUES (?, ?, ?, ?)').run(i, r[0], r[1], r[2] ? Buffer.from(r[2], 'latin1') : null))
  d.close()
}
const CHILD = ${JSON.stringify(childId)}
readline.createInterface({ input: process.stdin }).on('line', (line) => {
  if (!line.trim()) return
  const m = JSON.parse(line)
  if (m.method === 'initialize') return send({ jsonrpc: '2.0', id: m.id, result: { protocolVersion: 1, agentCapabilities: { loadSession: true, sessionCapabilities: { close: {} } }, authMethods: [] } })
  if (m.method === 'session/new') return send({ jsonrpc: '2.0', id: m.id, result: { sessionId: 'sess-life' } })
  if (m.method !== 'session/prompt') return m.id != null && send({ jsonrpc: '2.0', id: m.id, result: {} })
  const text = m.params.prompt.map((p) => p.text ?? '').join(' ')
  if (text.includes('crash')) { process.exit(1) }
  writeSteps('sess-life', [[14, 3], [132, 3, 'call_s invoke_subagent "conversationId": "' + CHILD + '"'], [15, 3]])
  writeSteps(CHILD, [[101, 3], [132, 2]])
  update('sess-life', { sessionUpdate: 'tool_call', toolCallId: 'call_s', name: 'invoke_subagent', status: 'in_progress', kind: 'other', title: 'Run invoke_subagent', rawInput: { Role: 'Worker', Prompt: 'Do work' } })
  update('sess-life', { sessionUpdate: 'tool_call_update', toolCallId: 'call_s', status: 'completed', content: [{ type: 'content', content: { type: 'text', text: '"conversationId": "' + CHILD + '"' } }] })
  update('sess-life', { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'Started worker.' } })
  send({ jsonrpc: '2.0', id: m.id, result: { stopReason: 'end_turn' } })
})
`, { mode: 0o755 })

  const env = { PATH: process.env.PATH, HOME: tmp, CODE_DESKTOP_AGENT_BINARY: fakeBin, CODE_DESKTOP_AGENT_VERSION: '1.5.21', CODE_DESKTOP_BRIDGE_STATE: stateDir }
  const openServer = () => {
    const toServer = new PassThrough(), toClient = new PassThrough(), notes = []
    const server = serve({ input: toServer, output: toClient, adapter: antigravity, log: () => {}, env })
    const client = new LineTransport(toClient, toServer, { onRequest: async () => ({}), onNotification: (method, params) => notes.push({ method, params }), log: () => {} })
    client.start()
    return { server, notes, call: (m, p) => client.call(m, p, 30000) }
  }
  const waitFor = async (check, ms = 10_000) => {
    const end = Date.now() + ms
    while (!check()) { if (Date.now() > end) throw new Error('timed out'); await new Promise((r) => setTimeout(r, 30)) }
  }

  let b = openServer()
  try {
    await b.call('initialize', {})
    const { thread } = await b.call('thread/start', { cwd: tmp })
    const { turn } = await b.call('turn/start', { threadId: thread.id, input: [{ type: 'text', text: 'go', text_elements: [] }] })
    await waitFor(() => b.notes.some((n) => n.method === 'turn/completed' && n.params.turn.id === turn.id))
    await waitFor(() => b.notes.some((n) => n.method === 'item/completed' && n.params.item?.agentsStates?.[childId]?.status === 'running'))

    // BUG-03: thread/unsubscribe must NOT kill host while delegate is running.
    const hostPid = Number(fs.readFileSync(pidLog, 'utf8').trim())
    await b.call('thread/unsubscribe', { threadId: thread.id })
    await new Promise((r) => setTimeout(r, 200))
    assert.doesNotThrow(() => process.kill(hostPid, 0), 'host stays alive after unsubscribe while delegate runs')

    // BUG-04: crash host -> delegate settles as interrupted immediately.
    const beforeCrash = b.notes.length
    process.kill(hostPid, 'SIGKILL')
    await waitFor(() => b.notes.slice(beforeCrash).some((n) => n.method === 'thread/status/changed' && n.params.threadId === childId && n.params.status?.type === 'idle'))
    const afterCrash = await b.call('thread/read', { threadId: childId })
    assert.equal(afterCrash.thread.status.type, 'idle', 'crashed host settles delegate to idle')
    await b.server.shutdown()

    // BUG-04 part 2: bridge restarted with unloaded root & stale delegateStatus:'running' in index.json.
    const orphanA = '8e2f3a4b-1111-4222-8333-444455556666'
    const orphanB = '9f3a4b5c-1111-4222-8333-444455556666'
    // orphanA DB is completed on disk; orphanB DB is still running (fresh mtime) and will be stopped via turn/interrupt.
    const dbA = new DatabaseSync(path.join(convDir, `${orphanA}.db`))
    dbA.exec('CREATE TABLE steps (idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER)')
    dbA.prepare('INSERT INTO steps VALUES (0, 101, 3), (1, 15, 3)').run()
    dbA.close()
    const dbB = new DatabaseSync(path.join(convDir, `${orphanB}.db`))
    dbB.exec('CREATE TABLE steps (idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER)')
    dbB.prepare('INSERT INTO steps VALUES (0, 101, 3), (1, 132, 2)').run()
    dbB.close()

    const idxFile = path.join(stateDir, 'index.json')
    const idx = JSON.parse(fs.readFileSync(idxFile, 'utf8'))
    idx.threads[orphanA] = { cwd: tmp, parentThreadId: thread.id, rootThreadId: thread.id, subagent: true, delegate: true, delegateStatus: 'running', preview: 'orphan A', createdAt: Date.now() - 5000, updatedAt: Date.now() - 5000 }
    idx.threads[orphanB] = { cwd: tmp, parentThreadId: thread.id, rootThreadId: thread.id, subagent: true, delegate: true, delegateStatus: 'running', preview: 'orphan B', createdAt: Date.now() - 5000, updatedAt: Date.now() - 5000 }
    fs.writeFileSync(idxFile, JSON.stringify(idx))

    b = openServer()
    await b.call('initialize', {})
    // Root is NOT loaded: thread/read on orphanA verifies DB and rewrites store to idle.
    const readA = await b.call('thread/read', { threadId: orphanA })
    assert.equal(readA.thread.status.type, 'idle', 'unloaded root orphan verified completed -> idle')
    await waitFor(() => JSON.parse(fs.readFileSync(idxFile, 'utf8')).threads[orphanA]?.delegateStatus === 'completed')
    assert.equal(JSON.parse(fs.readFileSync(idxFile, 'utf8')).threads[orphanA].delegateStatus, 'completed')

    // turn/interrupt on orphanB (unloaded root) clears delegateStatus to interrupted and notifies idle.
    const beforeInt = b.notes.length
    await b.call('turn/interrupt', { threadId: orphanB })
    await waitFor(() => b.notes.slice(beforeInt).some((n) => n.method === 'thread/status/changed' && n.params.threadId === orphanB && n.params.status?.type === 'idle'))
    await waitFor(() => JSON.parse(fs.readFileSync(idxFile, 'utf8')).threads[orphanB]?.delegateStatus === 'interrupted')
    assert.equal(JSON.parse(fs.readFileSync(idxFile, 'utf8')).threads[orphanB].delegateStatus, 'interrupted')
  } finally {
    await b.server.shutdown()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('BUG-06/07/18/19/22: replay flag in filterUpdate, dropped updates skip idle reset, live usage merges with usage_update, deferRestart stops bg, replayHistory restores historyPlan', async () => {
  const { LineTransport } = await import('../packages/acp-bridge/src/transport.js')
  const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'acp-common-fixes-')))
  const fakeBin = path.join(tmp, 'mock-agent')
  fs.writeFileSync(fakeBin, `#!/usr/bin/env node
import readline from 'node:readline'
const send = (o) => process.stdout.write(JSON.stringify(o) + '\\n')
readline.createInterface({ input: process.stdin }).on('line', (line) => {
  if (!line.trim()) return
  const m = JSON.parse(line)
  if (m.method === 'initialize') return send({ jsonrpc: '2.0', id: m.id, result: { protocolVersion: 1, agentCapabilities: { loadSession: true, sessionCapabilities: { list: {} } }, authMethods: [] } })
  if (m.method === 'session/new') return send({ jsonrpc: '2.0', id: m.id, result: { sessionId: 'sess-mock' } })
  if (m.method === 'session/list') return send({ jsonrpc: '2.0', id: m.id, result: { sessions: [{ sessionId: 'sess-replay', cwd: ${JSON.stringify(tmp)}, title: 'Replayed' }] } })
  if (m.method === 'session/load') {
    const sid = m.params.sessionId
    send({ jsonrpc: '2.0', method: 'session/update', params: { sessionId: sid, update: { sessionUpdate: 'user_message_chunk', content: { type: 'text', text: 'old prompt' } } } })
    send({ jsonrpc: '2.0', method: 'session/update', params: { sessionId: sid, update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'old reply' } } } })
    return send({ jsonrpc: '2.0', id: m.id, result: {} })
  }
  if (m.method === 'session/prompt') {
    const sid = m.params.sessionId
    send({ jsonrpc: '2.0', method: 'session/update', params: { sessionId: sid, update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'working...' } } } })
    setTimeout(() => {
      // Emit usage_update after liveTurnUsage has run: totalTokens must stay merged with liveUsage.
      send({ jsonrpc: '2.0', method: 'session/update', params: { sessionId: sid, update: { sessionUpdate: 'usage_update', used: 2500, size: 100000 } } })
    }, 250)
    // Emit dropped noisy updates every 100ms while prompt stays open: must not reset backgroundIdle timer.
    const dropTimer = setInterval(() => {
      send({ jsonrpc: '2.0', method: 'session/update', params: { sessionId: sid, update: { sessionUpdate: 'tool_call_update', toolCallId: 'bg_noisy', status: 'in_progress' } } })
    }, 100)
    setTimeout(() => {
      clearInterval(dropTimer)
      send({ jsonrpc: '2.0', id: m.id, result: { stopReason: 'end_turn' } })
    }, 3500)
    return
  }
  if (m.id != null) send({ jsonrpc: '2.0', id: m.id, result: {} })
})
`, { mode: 0o755 })

  const replayFlags = []
  let stopAllCount = 0
  let bgActive = true
  const mockAdapter = {
    id: 'mock',
    name: 'Mock',
    engine: 'mock',
    binaryNames: ['mock-agent'],
    clientCapabilities: { fs: {}, terminal: false },
    home: (env) => path.join(env.HOME, '.mock'),
    agentPaths: () => [],
    modeIds: { plan: 'plan', default: 'default' },
    liveUsageMs: 80,
    launch: () => ({ args: [], env: {} }),
    account: () => ({ kind: 'oauth', label: 'Mock' }),
    filterUpdate(update, _thread, opts) {
      replayFlags.push({ kind: update?.sessionUpdate, replay: opts?.replay })
      if (update?.toolCallId === 'bg_noisy') return { drop: true }
      return { update }
    },
    backgroundIdle() {
      return { calls: [] }
    },
    backgroundProcesses() {
      return bgActive ? [{ itemId: 'bg-1', processId: 'bg-1', command: 'sleep 99' }] : []
    },
    stopAllBackground() {
      stopAllCount++
      bgActive = false
    },
    liveTurnUsage() {
      return { usage: { inputTokens: 600, cachedInputTokens: 0, outputTokens: 150, reasoningOutputTokens: 0 }, contextUsed: 750 }
    },
    historyPlan(_ctx, id) {
      return id === 'sess-replay' ? [{ content: 'Restored step', status: 'completed' }] : null
    },
  }

  const toServer = new PassThrough(), toClient = new PassThrough(), notes = []
  const server = serve({
    input: toServer, output: toClient, adapter: mockAdapter, log: () => {},
    env: { PATH: process.env.PATH, HOME: tmp, CODE_DESKTOP_AGENT_BINARY: fakeBin, CODE_DESKTOP_AGENT_VERSION: '1.0.0', CODE_DESKTOP_BRIDGE_STATE: path.join(tmp, 'state') },
  })
  const client = new LineTransport(toClient, toServer, { onRequest: async () => ({}), onNotification: (m, p) => notes.push({ m, p, at: Date.now() }), log: () => {} })
  client.start()
  const waitFor = async (check, ms = 8000) => {
    const end = Date.now() + ms
    while (!check()) { if (Date.now() > end) throw new Error('timed out'); await new Promise((r) => setTimeout(r, 25)) }
  }
  try {
    await client.call('initialize', {}, 30000)
    // 1. replayHistory restores adapter.historyPlan.
    await client.call('thread/resume', { threadId: 'sess-replay', cwd: tmp }, 30000)
    await waitFor(() => notes.some((n) => n.m === 'turn/plan/updated' && n.p.threadId === 'sess-replay'))
    const planNote = notes.find((n) => n.m === 'turn/plan/updated' && n.p.threadId === 'sess-replay')
    assert.deepEqual(planNote.p.plan, [{ step: 'Restored step', status: 'completed' }])

    // 2. Live turn: usage_update merges liveUsage (does not drop totalTokens to 0), dropped updates do not reset backgroundIdle.
    const { thread } = await client.call('thread/start', { cwd: tmp }, 30000)
    const t0 = Date.now()
    const { turn } = await client.call('turn/start', { threadId: thread.id, input: [{ type: 'text', text: 'go', text_elements: [] }] }, 30000)
    await waitFor(() => notes.some((n) => n.m === 'turn/completed' && n.p.turn.id === turn.id))
    const doneAt = notes.find((n) => n.m === 'turn/completed' && n.p.turn.id === turn.id).at
    assert.ok(doneAt - t0 < 3200, `dropped noisy updates did not prevent backgroundIdle detach (${doneAt - t0}ms)`)
    const usageNotes = notes.filter((n) => n.m === 'thread/tokenUsage/updated' && n.p.threadId === thread.id)
    const afterUsageUpdate = usageNotes.find((n) => n.p.tokenUsage.total?.totalTokens === 750 && n.p.tokenUsage.last?.totalTokens === 2500 && n.p.tokenUsage.modelContextWindow === 100000)
    assert.ok(afterUsageUpdate, 'usage_update kept merged liveTurnUsage totals (750) alongside updated contextUsed (2500)')
    assert.ok(replayFlags.some((f) => f.replay === false), 'onUpdate passes { replay: false } to filterUpdate')

    // 3. Tighter permission mode triggers deferRestart -> calls stopAllBackground before restarting host.
    bgActive = true
    await client.call('turn/start', {
      threadId: thread.id,
      approvalPolicy: 'on-request',
      sandboxPolicy: { type: 'readOnly' },
      codeDesktop: { permissionMode: 'plan' },
      input: [{ type: 'text', text: 'tighter', text_elements: [] }],
    }, 30000)
    await waitFor(() => stopAllCount >= 1)
    assert.equal(stopAllCount, 1, 'deferRestart(tighter) called adapter.stopAllBackground')
  } finally {
    await server.shutdown()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('BUG-08: background command title refinement, cold-start DB fallback, and per-pgid binding/stop isolation', async () => {
  const { spawn } = await import('node:child_process')
  const { DatabaseSync } = await import('node:sqlite')
  const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'agy-bug08-')))
  const convDir = path.join(tmp, '.gemini', 'antigravity-cli', 'conversations')
  fs.mkdirSync(convDir, { recursive: true })
  const env = { HOME: tmp }
  const ctx = { env }

  // 1. Streaming command title refinement in filterUpdate.
  const thread = { id: 'sess-bg-refine', cwd: tmp, host: { exited: false, child: { pid: process.pid } } }
  antigravity.filterUpdate({ sessionUpdate: 'tool_call', toolCallId: 'c1', title: 'Run run_command', status: 'in_progress' }, thread)
  assert.equal(thread.agyCommands.get('c1')?.command, 'Run run_command')
  antigravity.filterUpdate({ sessionUpdate: 'tool_call_update', toolCallId: 'c1', status: 'in_progress', rawInput: { CommandLine: 'npm run dev --port 4000' } }, thread)
  assert.equal(thread.agyCommands.get('c1')?.command, 'npm run dev --port 4000')

  // 2. Cold-start fallback: unseen process + DB runningCommands === 0 (even with a running run_workflow) clears ghost.
  const varint = (n) => { const out = []; do { let b = n % 128; n = Math.floor(n / 128); if (n) b |= 128; out.push(b) } while (n); return Buffer.from(out) }
  const pb = (pairs) => Buffer.concat(pairs.map(([f, v]) => typeof v === 'number' ? Buffer.concat([varint(f * 8), varint(v)])
    : (() => { const body = Array.isArray(v) ? pb(v) : Buffer.from(v); return Buffer.concat([varint(f * 8 + 2), varint(body.length), body]) })()))
  const db = new DatabaseSync(path.join(convDir, 'sess-bg-refine.db'))
  db.exec('CREATE TABLE steps (idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, step_payload BLOB)')
  db.prepare('INSERT INTO steps VALUES (0, 132, 2, ?), (1, 15, 3, NULL)').run(pb([[5, [[4, [[1, 'wf1'], [2, 'run_workflow']]]]]]))
  db.close()

  antigravity.backgroundShown(thread, ['c1'])
  assert.equal(thread.agyBackground.get('c1')?.ended, false)
  assert.deepEqual(antigravity.backgroundProcesses(thread, ctx), [], 'cold-start DB runningCommands === 0 clears ghost command')
  assert.equal(thread.agyBackground.get('c1')?.ended, true)

  // 3. Two concurrent commands with the SAME prefix: bind distinct pgids and stop only the requested one.
  const child1 = spawn('sleep', ['35'], { detached: true, stdio: 'ignore' })
  const child2 = spawn('sleep', ['35'], { detached: true, stdio: 'ignore' })
  try {
    const t2 = { id: 'sess-concurrent', cwd: tmp, host: { exited: false, child: { pid: process.pid } } }
    antigravity.filterUpdate({ sessionUpdate: 'tool_call', toolCallId: 'cmdA', name: 'run_command', status: 'in_progress', rawInput: { CommandLine: 'sleep 35' } }, t2)
    antigravity.filterUpdate({ sessionUpdate: 'tool_call', toolCallId: 'cmdB', name: 'run_command', status: 'in_progress', rawInput: { CommandLine: 'sleep 35' } }, t2)
    antigravity.backgroundShown(t2, ['cmdA', 'cmdB'])
    const pgidA = t2.agyBackground.get('cmdA')?.pgid
    const pgidB = t2.agyBackground.get('cmdB')?.pgid
    assert.ok(Number.isInteger(pgidA) && Number.isInteger(pgidB) && pgidA !== pgidB, 'concurrent commands bind distinct pgids')
    assert.equal(antigravity.stopBackground(t2, 'cmdA'), true)
    await new Promise((r) => setTimeout(r, 150))
    const remaining = antigravity.backgroundProcesses(t2, ctx)
    assert.deepEqual(remaining.map((r) => r.processId), ['cmdB'], 'stopping cmdA leaves cmdB running')
    assert.equal(antigravity.stopBackground(t2, 'cmdB'), true)
    // Ghost entry with no matching live OS process returns true and marks ended.
    t2.agyBackground.set('ghost', { command: 'nonexistent-cmd-xyz', startedAt: Date.now(), ended: false })
    assert.equal(antigravity.stopBackground(t2, 'ghost'), true)
    assert.equal(t2.agyBackground.get('ghost').ended, true)
  } finally {
    try { process.kill(-child1.pid, 'SIGKILL') } catch {}
    try { process.kill(-child2.pid, 'SIGKILL') } catch {}
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('BUG-11 & BUG-12: delegateFacts, real startedAtMs, persisted agentStats/stoppable, and thread/resume re-announces live delegate', async () => {
  const { LineTransport } = await import('../packages/acp-bridge/src/transport.js')
  const { DatabaseSync } = await import('node:sqlite')
  const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'agy-bug1112-')))
  const stateDir = path.join(tmp, 'state')
  const convDir = path.join(tmp, '.gemini', 'antigravity-cli', 'conversations')
  fs.mkdirSync(convDir, { recursive: true })
  const childId = 'a1b2c3d4-1111-4222-8333-999988887777'
  const varint = (n) => { const out = []; do { let b = n % 128; n = Math.floor(n / 128); if (n) b |= 128; out.push(b) } while (n); return Buffer.from(out) }
  const pb = (pairs) => Buffer.concat(pairs.map(([f, v]) => typeof v === 'number' ? Buffer.concat([varint(f * 8), varint(v)])
    : (() => { const body = Array.isArray(v) ? pb(v) : Buffer.from(v); return Buffer.concat([varint(f * 8 + 2), varint(body.length), body]) })()))
  const startSec = Math.floor(Date.now() / 1000) - 25
  const usageBlob = pb([[1, [[1, startSec]]], [8, [[1, startSec + 5]]], [9, [[2, 400], [3, 120], [5, 100]]]])
  const genBlob = pb([[3, [[28, 'gemini-4-neon-high']]]])

  const dChild = new DatabaseSync(path.join(convDir, `${childId}.db`))
  dChild.exec('CREATE TABLE steps (idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, metadata BLOB, step_payload BLOB); CREATE TABLE gen_metadata (idx INTEGER PRIMARY KEY, data BLOB)')
  dChild.prepare('INSERT INTO gen_metadata (idx, data) VALUES (0, ?)').run(genBlob)
  dChild.prepare('INSERT INTO steps (idx, step_type, status, metadata) VALUES (0, 15, 3, ?), (1, 132, 2, NULL)').run(usageBlob)
  dChild.close()

  // Unit check on antigravity.delegateFacts.
  const facts = antigravity.delegateFacts({ env: { HOME: tmp } }, childId)
  assert.equal(facts.startedAtMs, startSec * 1000)
  assert.equal(facts.model, 'gemini-4-neon')
  assert.equal(facts.toolUses, 1)
  assert.equal(facts.tokens.inputTokens, 500)
  assert.equal(facts.tokens.outputTokens, 120)

  const fakeBin = path.join(tmp, 'agy')
  fs.writeFileSync(fakeBin, `#!/usr/bin/env node
import readline from 'node:readline'
const send = (o) => process.stdout.write(JSON.stringify(o) + '\\n')
const update = (sid, u) => send({ jsonrpc: '2.0', method: 'session/update', params: { sessionId: sid, update: u } })
const CHILD = ${JSON.stringify(childId)}
readline.createInterface({ input: process.stdin }).on('line', (line) => {
  if (!line.trim()) return
  const m = JSON.parse(line)
  if (m.method === 'initialize') return send({ jsonrpc: '2.0', id: m.id, result: { protocolVersion: 1, agentCapabilities: { loadSession: true, sessionCapabilities: { list: {} } }, authMethods: [] } })
  if (m.method === 'session/new') return send({ jsonrpc: '2.0', id: m.id, result: { sessionId: 'sess-stats' } })
  if (m.method !== 'session/prompt') return m.id != null && send({ jsonrpc: '2.0', id: m.id, result: {} })
  update('sess-stats', { sessionUpdate: 'tool_call', toolCallId: 'call_sub', name: 'invoke_subagent', status: 'in_progress', kind: 'other', title: 'Run invoke_subagent', rawInput: { Role: 'Analyst', Prompt: 'Check' } })
  update('sess-stats', { sessionUpdate: 'tool_call_update', toolCallId: 'call_sub', status: 'completed', content: [{ type: 'content', content: { type: 'text', text: '"conversationId": "' + CHILD + '"' } }] })
  update('sess-stats', { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'Launched.' } })
  send({ jsonrpc: '2.0', id: m.id, result: { stopReason: 'end_turn' } })
})
`, { mode: 0o755 })

  const toServer = new PassThrough(), toClient = new PassThrough(), notes = []
  const server = serve({
    input: toServer, output: toClient, adapter: antigravity, log: () => {},
    env: { PATH: process.env.PATH, HOME: tmp, CODE_DESKTOP_AGENT_BINARY: fakeBin, CODE_DESKTOP_AGENT_VERSION: '1.5.21', CODE_DESKTOP_BRIDGE_STATE: stateDir },
  })
  const client = new LineTransport(toClient, toServer, { onRequest: async () => ({}), onNotification: (m, p) => notes.push({ m, p }), log: () => {} })
  client.start()
  const waitFor = async (check, ms = 8000) => {
    const end = Date.now() + ms
    while (!check()) { if (Date.now() > end) throw new Error('timed out'); await new Promise((r) => setTimeout(r, 25)) }
  }
  try {
    await client.call('initialize', {}, 30000)
    const { thread } = await client.call('thread/start', { cwd: tmp }, 30000)
    await client.call('turn/start', { threadId: thread.id, input: [{ type: 'text', text: 'go', text_elements: [] }] }, 30000)
    await waitFor(() => notes.some((n) => n.m === 'turn/started' && n.p.threadId === childId))
    const firstChildTurn = notes.find((n) => n.m === 'turn/started' && n.p.threadId === childId)
    assert.equal(firstChildTurn.p.turn.startedAt, startSec, 'delegateLive uses DB startedAtMs instead of Date.now()')

    const readChild = await client.call('thread/read', { threadId: childId }, 30000)
    assert.equal(readChild.thread.codeDesktop?.stoppable, true)
    assert.equal(readChild.thread.codeDesktop?.agentStats?.startedAtMs, startSec * 1000)
    assert.equal(readChild.thread.model, 'gemini-4-neon')

    // Reconnect / resume on loaded thread re-announces live delegate turn/started and usage.
    const mark = notes.length
    await client.call('thread/resume', { threadId: thread.id, cwd: tmp }, 30000)
    await waitFor(() => notes.slice(mark).some((n) => n.m === 'turn/started' && n.p.threadId === childId))
    await waitFor(() => notes.slice(mark).some((n) => n.m === 'thread/tokenUsage/updated' && n.p.threadId === childId))
    const resumedChildTurn = notes.slice(mark).find((n) => n.m === 'turn/started' && n.p.threadId === childId)
    assert.equal(resumedChildTurn.p.turn.startedAt, startSec, 'resumed turn/started preserves original startedAt')
  } finally {
    await server.shutdown()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('BUG-13 & BUG-16: completeTurn settles inProgress plan steps; openThread settles stale inProgress history and plan', async () => {
  const { ThreadProjector } = await import('../packages/acp-bridge/src/projection.js')
  const { LineTransport } = await import('../packages/acp-bridge/src/transport.js')

  // 1. ThreadProjector.completeTurn settles inProgress plan steps to pending and emits turn/plan/updated.
  const proj = new ThreadProjector({ threadId: 't-plan', cwd: '/tmp' })
  proj.startTurn({ id: 'turn-1', input: [{ type: 'text', text: 'do it' }] })
  proj.apply({ sessionUpdate: 'plan', entries: [{ content: 'Step A', status: 'completed' }, { content: 'Step B', status: 'in_progress' }] })
  const notes = proj.completeTurn({ status: 'completed' })
  const planUpdate = notes.find((n) => n.method === 'turn/plan/updated')
  assert.ok(planUpdate, 'completeTurn emitted turn/plan/updated')
  assert.deepEqual(planUpdate.params.plan, [{ step: 'Step A', status: 'completed' }, { step: 'Step B', status: 'pending' }])

  // 2. openThread settles stale inProgress turn/item (excluding collabAgentToolCall) and plan from disk.
  const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'agy-bug1316-')))
  const stateDir = path.join(tmp, 'state')
  fs.mkdirSync(path.join(stateDir, 'threads'), { recursive: true })
  const fakeBin = path.join(tmp, 'agy')
  fs.writeFileSync(fakeBin, `#!/usr/bin/env node
import readline from 'node:readline'
const send = (o) => process.stdout.write(JSON.stringify(o) + '\\n')
readline.createInterface({ input: process.stdin }).on('line', (line) => {
  if (!line.trim()) return
  const m = JSON.parse(line)
  if (m.id == null) return
  if (m.method === 'initialize') send({ jsonrpc: '2.0', id: m.id, result: { protocolVersion: 1, agentCapabilities: { loadSession: true, sessionCapabilities: { resume: {} } }, authMethods: [] } })
  else send({ jsonrpc: '2.0', id: m.id, result: {} })
})
`, { mode: 0o755 })

  fs.writeFileSync(path.join(stateDir, 'index.json'), JSON.stringify({
    version: 1,
    threads: { 'sess-stale': { cwd: tmp, createdAt: Date.now() - 5000, updatedAt: Date.now() - 2000, preview: 'stale' } },
  }))
  fs.writeFileSync(path.join(stateDir, 'threads', 'sess-stale.json'), JSON.stringify({
    turns: [{
      id: 'turn-stale',
      status: 'inProgress',
      startedAtMs: Date.now() - 5000,
      completedAtMs: null,
      items: [
        { type: 'commandExecution', id: 'cmd-1', command: 'echo hi', status: 'inProgress', cwd: tmp, commandActions: [] },
        { type: 'collabAgentToolCall', id: 'collab-1', tool: 'spawnAgent', status: 'inProgress', senderThreadId: 'sess-stale', receiverThreadIds: [], agentsStates: {} },
      ],
    }],
    plan: [{ step: 'Done', status: 'completed' }, { step: 'Stuck', status: 'inProgress' }],
  }))

  const toServer = new PassThrough(), toClient = new PassThrough(), rpcNotes = []
  const server = serve({
    input: toServer, output: toClient, adapter: antigravity, log: () => {},
    env: { PATH: process.env.PATH, HOME: tmp, CODE_DESKTOP_AGENT_BINARY: fakeBin, CODE_DESKTOP_AGENT_VERSION: '1.5.21', CODE_DESKTOP_BRIDGE_STATE: stateDir },
  })
  const client = new LineTransport(toClient, toServer, { onRequest: async () => ({}), onNotification: (m, p) => rpcNotes.push({ m, p }), log: () => {} })
  client.start()
  try {
    await client.call('initialize', {}, 30000)
    const resumed = await client.call('thread/resume', { threadId: 'sess-stale', cwd: tmp }, 30000)
    assert.equal(resumed.thread.turns[0].status, 'interrupted')
    assert.equal(resumed.thread.turns[0].items[0].status, 'interrupted')
    assert.equal(resumed.thread.turns[0].items[1].status, 'inProgress', 'collabAgentToolCall preserved for linkSubagentItems')
    const saved = JSON.parse(fs.readFileSync(path.join(stateDir, 'threads', 'sess-stale.json'), 'utf8'))
    assert.equal(saved.turns[0].status, 'interrupted')
    assert.deepEqual(saved.plan, [{ step: 'Done', status: 'completed' }, { step: 'Stuck', status: 'pending' }])
  } finally {
    await server.shutdown()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('BUG-14: define_subagent classified as other; orphan relayed call registers as stoppable delegate; pollWorkflows cleans stray agent threads', async () => {
  const { LineTransport } = await import('../packages/acp-bridge/src/transport.js')
  const { DatabaseSync } = await import('node:sqlite')

  assert.deepEqual(
    antigravity.classify({ toolCallId: 'call_def', _meta: { toolName: 'define_subagent' }, rawInput: { Name: 'Helper' } }),
    { type: 'other', tool: 'define_subagent' },
  )

  const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'agy-bug14-')))
  const stateDir = path.join(tmp, 'state')
  const convDir = path.join(tmp, '.gemini', 'antigravity-cli', 'conversations')
  fs.mkdirSync(convDir, { recursive: true })
  const orphanChild = 'b2c3d4e5-1111-4222-8333-666655554444'
  const wfAgent = 'c3d4e5f6-1111-4222-8333-777766665555'
  const cancelLog = path.join(tmp, 'cancels.log')

  const fakeBin = path.join(tmp, 'agy')
  fs.writeFileSync(fakeBin, `#!/usr/bin/env node
import fs from 'node:fs'
import readline from 'node:readline'
import { DatabaseSync } from 'node:sqlite'
const send = (o) => process.stdout.write(JSON.stringify(o) + '\\n')
const update = (sid, u) => send({ jsonrpc: '2.0', method: 'session/update', params: { sessionId: sid, update: u } })
const varint = (n) => { const out = []; do { let b = n % 128; n = Math.floor(n / 128); if (n) b |= 128; out.push(b) } while (n); return Buffer.from(out) }
const pb = (pairs) => Buffer.concat(pairs.map(([f, v]) => typeof v === 'number' ? Buffer.concat([varint(f * 8), varint(v)])
  : (() => { const body = Array.isArray(v) ? pb(v) : Buffer.from(v); return Buffer.concat([varint(f * 8 + 2), varint(body.length), body]) })()))
const ORPHAN = ${JSON.stringify(orphanChild)}
const WF_AGENT = ${JSON.stringify(wfAgent)}
const writeSteps = (id, rows) => {
  const d = new DatabaseSync(${JSON.stringify(convDir)} + '/' + id + '.db')
  d.exec('CREATE TABLE IF NOT EXISTS steps (idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, metadata BLOB, step_payload BLOB)')
  d.exec('DELETE FROM steps')
  rows.forEach((r, i) => d.prepare('INSERT INTO steps (idx, step_type, status, step_payload) VALUES (?, ?, ?, ?)').run(i, r[0], r[1], r[2] ?? null))
  d.close()
}
readline.createInterface({ input: process.stdin }).on('line', (line) => {
  if (!line.trim()) return
  const m = JSON.parse(line)
  if (m.method === 'session/cancel') { fs.appendFileSync(${JSON.stringify(cancelLog)}, m.params.sessionId + '\\n'); return }
  if (m.method === 'initialize') return send({ jsonrpc: '2.0', id: m.id, result: { protocolVersion: 1, agentCapabilities: { loadSession: true, sessionCapabilities: { list: {} } }, authMethods: [] } })
  if (m.method === 'session/new') return send({ jsonrpc: '2.0', id: m.id, result: { sessionId: 'sess-orphan' } })
  if (m.method !== 'session/prompt') return m.id != null && send({ jsonrpc: '2.0', id: m.id, result: {} })
  // 1. Orphan relayed call with no invoke_subagent parent.
  writeSteps(ORPHAN, [[101, 3], [132, 2]])
  update('sess-orphan', { sessionUpdate: 'tool_call', toolCallId: ORPHAN + ':c1', name: 'run_command', status: 'in_progress', kind: 'execute', title: 'ls', rawInput: { CommandLine: 'ls' } })
  // 2. Workflow starts; relayed call from WF_AGENT arrives BEFORE root DB lists WF_AGENT, then DB lists it.
  update('sess-orphan', { sessionUpdate: 'tool_call', toolCallId: 'call_wf', name: 'run_workflow', status: 'in_progress', kind: 'other', title: 'Run run_workflow', rawInput: { Description: 'Race test' } })
  update('sess-orphan', { sessionUpdate: 'tool_call', toolCallId: WF_AGENT + ':c2', name: 'run_command', status: 'in_progress', kind: 'execute', title: 'pwd', rawInput: { CommandLine: 'pwd' } })
  setTimeout(() => {
    const rec = pb([[5, [[4, [[1, 'call_wf'], [2, 'run_workflow']]]]], [140, [[2, [[3, [[5, 'Ran'], [10, [[1, '### Phase']]], [10, [[4, [[1, WF_AGENT], [2, 'StepAgent'], [3, 'self']]]]]]]]]]]])
    writeSteps('sess-orphan', [[14, 3], [132, 2, rec]])
    writeSteps(WF_AGENT, [[14, 3], [132, 2]])
  }, 400)
  setTimeout(() => {
    update('sess-orphan', { sessionUpdate: 'tool_call_update', toolCallId: 'call_wf', status: 'completed', content: [{ type: 'content', content: { type: 'text', text: 'done' } }] })
    send({ jsonrpc: '2.0', id: m.id, result: { stopReason: 'end_turn' } })
  }, 2600)
})
`, { mode: 0o755 })

  const toServer = new PassThrough(), toClient = new PassThrough(), notes = []
  const server = serve({
    input: toServer, output: toClient, adapter: antigravity, log: () => {},
    env: { PATH: process.env.PATH, HOME: tmp, CODE_DESKTOP_AGENT_BINARY: fakeBin, CODE_DESKTOP_AGENT_VERSION: '1.5.21', CODE_DESKTOP_BRIDGE_STATE: stateDir },
  })
  const client = new LineTransport(toClient, toServer, { onRequest: async () => ({}), onNotification: (m, p) => notes.push({ m, p }), log: () => {} })
  client.start()
  const waitFor = async (check, ms = 10_000) => {
    const end = Date.now() + ms
    while (!check()) { if (Date.now() > end) throw new Error('timed out'); await new Promise((r) => setTimeout(r, 25)) }
  }
  try {
    await client.call('initialize', {}, 30000)
    const { thread } = await client.call('thread/start', { cwd: tmp }, 30000)
    await client.call('turn/start', { threadId: thread.id, input: [{ type: 'text', text: 'go', text_elements: [] }] }, 30000)
    await waitFor(() => notes.some((n) => n.m === 'thread/started' && n.p.thread?.id === orphanChild))
    const orphanRead = await client.call('thread/read', { threadId: orphanChild }, 30000)
    assert.equal(orphanRead.thread.codeDesktop?.stoppable, true, 'orphan relayed owner auto-registered as stoppable delegate')
    // Can be stopped via turn/interrupt.
    await client.call('turn/interrupt', { threadId: orphanChild }, 30000)
    await waitFor(() => notes.some((n) => n.m === 'thread/status/changed' && n.p.threadId === orphanChild && n.p.status?.type === 'idle'))
    await waitFor(() => fs.existsSync(cancelLog) && fs.readFileSync(cancelLog, 'utf8').includes(orphanChild))
    assert.match(fs.readFileSync(cancelLog, 'utf8'), new RegExp(orphanChild))
    // pollWorkflows cleans up the stray wfAgent thread created by the race.
    await waitFor(() => notes.some((n) => n.m === 'thread/status/changed' && n.p.threadId === wfAgent && n.p.status?.type === 'idle'))
    await waitFor(() => JSON.parse(fs.readFileSync(path.join(stateDir, 'index.json'), 'utf8')).threads[wfAgent] === undefined)
    const idx = JSON.parse(fs.readFileSync(path.join(stateDir, 'index.json'), 'utf8'))
    assert.equal(idx.threads[wfAgent], undefined, 'stray workflow agent thread removed from store')
  } finally {
    await server.shutdown()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('BUG-15 & BUG-20: antigravityBackgroundState filters tool names, schedule integrates with backgroundIdle, and liveTurnUsage returns cumulative usage + contextUsed', async () => {
  const { antigravityBackgroundState } = await import('../packages/acp-bridge/src/agents/antigravity.js')
  const { DatabaseSync } = await import('node:sqlite')
  const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'agy-bug1520-')))
  const convDir = path.join(tmp, '.gemini', 'antigravity-cli', 'conversations')
  fs.mkdirSync(convDir, { recursive: true })
  const env = { HOME: tmp }
  const ctx = { env }
  const varint = (n) => { const out = []; do { let b = n % 128; n = Math.floor(n / 128); if (n) b |= 128; out.push(b) } while (n); return Buffer.from(out) }
  const pb = (pairs) => Buffer.concat(pairs.map(([f, v]) => typeof v === 'number' ? Buffer.concat([varint(f * 8), varint(v)])
    : (() => { const body = Array.isArray(v) ? pb(v) : Buffer.from(v); return Buffer.concat([varint(f * 8 + 2), varint(body.length), body]) })()))
  const callBlob = (id, name) => pb([[5, [[4, [[1, id], [2, name]]]]]])
  const tsSec = Math.floor(Date.now() / 1000)
  const usageBlob = (uncached, out, cached, reason, at) => pb([[1, [[1, at]]], [8, [[1, at + 1]]], [9, [[2, uncached], [3, out], [5, cached], [9, reason]]]])

  try {
    const db = new DatabaseSync(path.join(convDir, 'sess-mix.db'))
    db.exec('CREATE TABLE steps (idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, metadata BLOB, step_payload BLOB)')
    db.prepare('INSERT INTO steps VALUES (0, 132, 2, NULL, ?), (1, 132, 2, NULL, ?), (2, 132, 2, NULL, ?), (3, 132, 2, NULL, ?), (4, 15, 3, ?, NULL), (5, 15, 3, ?, NULL)').run(
      callBlob('c1', 'run_command'),
      callBlob('c2', 'run_workflow'),
      callBlob('c3', 'schedule'),
      callBlob('c4', 'read_file'), // non-background tool must be ignored
      usageBlob(1000, 200, 500, 50, tsSec - 5),
      usageBlob(2000, 300, 1000, 80, tsSec),
    )
    db.close()

    const bg = antigravityBackgroundState(env, 'sess-mix')
    assert.deepEqual(bg, { idle: true, running: 3, runningCommands: 1, runningWorkflows: 1, runningSchedules: 1 })

    // schedule tracking + backgroundIdle + manage_task kill cleanup.
    const thread = { id: 'sess-mix' }
    antigravity.filterUpdate({ sessionUpdate: 'tool_call', toolCallId: 'sched-1', name: 'schedule', status: 'in_progress', rawInput: { DurationSeconds: 60, Prompt: 'Check' } }, thread)
    assert.equal(thread.agySchedules.size, 1)
    const idle = antigravity.backgroundIdle(ctx, thread)
    assert.ok(idle?.calls?.some((c) => c.toolCallId === 'sched-1'), 'active schedule call triggers backgroundIdle detach')
    antigravity.filterUpdate({ sessionUpdate: 'tool_call', toolCallId: 'kill-1', name: 'manage_task', status: 'completed', rawInput: { Action: 'kill', TaskId: 'sched-1' } }, thread)
    assert.equal(thread.agySchedules.size, 0, 'manage_task kill clears schedule')

    // BUG-20: liveTurnUsage returns cumulative usage and last step contextUsed.
    const live = antigravity.liveTurnUsage(ctx, { id: 'sess-mix' }, { since: (tsSec - 10) * 1000 })
    assert.deepEqual(live, {
      usage: { inputTokens: 4500, cachedInputTokens: 1500, outputTokens: 500, reasoningOutputTokens: 130 },
      contextUsed: 3300,
    })
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('BUG-23: retriable STEP_ERROR stays running, workflow agent ignores intermediate planner response until finish, and workflow progress recovers from transient error/done', async () => {
  const {
    antigravitySubagentState,
    antigravityAgentFacts,
    antigravityWorkflowFromProgress,
  } = await import('../packages/acp-bridge/src/agents/antigravity.js')
  const { DatabaseSync } = await import('node:sqlite')
  const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'agy-bug23-')))
  const dir = path.join(tmp, '.gemini', 'antigravity-cli', 'conversations')
  fs.mkdirSync(dir, { recursive: true })
  const env = { HOME: tmp }
  const varint = (n) => { const out = []; do { let b = n % 128; n = Math.floor(n / 128); if (n) b |= 128; out.push(b) } while (n); return Buffer.from(out) }
  const pb = (pairs) => Buffer.concat(pairs.map(([f, v]) => typeof v === 'number' ? Buffer.concat([varint(f * 8), varint(v)])
    : (() => { const body = Array.isArray(v) ? pb(v) : Buffer.from(v); return Buffer.concat([varint(f * 8 + 2), varint(body.length), body]) })()))
  const makeDb = (id, rows) => {
    const file = path.join(dir, `${id}.db`)
    const db = new DatabaseSync(file)
    db.exec('CREATE TABLE steps (idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, metadata BLOB, step_payload BLOB)')
    const ins = db.prepare('INSERT INTO steps (idx, step_type, status, step_payload) VALUES (?, ?, ?, ?)')
    rows.forEach((r, i) => ins.run(i, r[0], r[1], r[2] ?? null))
    db.close()
    return file
  }
  try {
    const now = Date.now()

    // 1. Transient retriable STEP_ERROR ("API error (attempt 1): stream reading error: unexpected EOF")
    makeDb('err-retry', [
      [14, 3, null],
      [17, 3, Buffer.from('API error (attempt 1): stream reading error: unexpected EOF', 'latin1')],
    ])
    assert.equal(antigravitySubagentState(env, 'err-retry', { now }), 'running', 'recent retriable API error stays running')
    assert.equal(antigravitySubagentState(env, 'err-retry', { now: now + 600_000 }), 'errored', 'retriable API error past quiet window settles as errored')
    assert.equal(antigravitySubagentState(env, 'err-retry', { now: now + 90_000, staleMs: 60_000 }), 'errored', 'retriable API error past staleMs settles as errored')

    makeDb('err-fatal', [
      [14, 3, null],
      [17, 3, Buffer.from('Fatal: invalid credentials', 'latin1')],
    ])
    assert.equal(antigravitySubagentState(env, 'err-fatal', { now }), 'errored', 'non-retriable STEP_ERROR immediately reports errored')

    // 2. Workflow agent (workflow: true) on intermediate STEP_PLANNER_RESPONSE vs finish call
    makeDb('wf-mid', [
      [14, 3, null],
      [15, 3, null],
    ])
    assert.equal(antigravityAgentFacts(env, 'wf-mid', { now, workflow: true })?.state, 'running', 'workflow agent on intermediate STEP_PLANNER_RESPONSE stays running while active')
    assert.equal(antigravityAgentFacts(env, 'wf-mid', { now, workflow: false })?.state, 'completed', 'non-workflow agent on STEP_PLANNER_RESPONSE still completes')
    assert.equal(antigravityAgentFacts(env, 'wf-mid', { now, workflow: true, settled: true })?.state, 'interrupted', 'settled workflow agent without finish settles interrupted, never green completed')
    assert.equal(antigravityAgentFacts(env, 'wf-mid', { now, workflow: true, staleMs: 60_000 })?.state, 'interrupted', 'finite staleMs workflow agent without finish settles interrupted')
    assert.equal(antigravityAgentFacts(env, 'wf-mid', { now: now + 600_000, workflow: true })?.state, 'running', 'live workflow agent past SUBAGENT_QUIET_MS without finish stays running (never flaps to interrupted)')

    const nonFinishTool = pb([[5, [[4, [[1, 'call_read'], [2, 'read_file'], [3, '{}']]]]]])
    makeDb('wf-cancelled-mid-tool', [
      [14, 3, null],
      [15, 3, null],
      [132, 3, nonFinishTool],
    ])
    assert.equal(antigravityAgentFacts(env, 'wf-cancelled-mid-tool', { now, workflow: true })?.state, 'running', 'active workflow agent after non-finish tool stays running')
    assert.equal(antigravityAgentFacts(env, 'wf-cancelled-mid-tool', { now: now + 600_000, workflow: true })?.state, 'running', 'live workflow agent after non-finish tool stays running past SUBAGENT_QUIET_MS')
    assert.equal(antigravityAgentFacts(env, 'wf-cancelled-mid-tool', { now, workflow: true, settled: true })?.state, 'interrupted', 'settled workflow agent ending on non-finish tool settles interrupted')
    assert.equal(antigravityAgentFacts(env, 'wf-cancelled-mid-tool', { now: now + 90_000, workflow: true, staleMs: 60_000 })?.state, 'interrupted', 'orphaned workflow agent ending on non-finish tool settles interrupted past staleMs')

    const finishPayload = pb([[5, [[4, [[1, 'call_fin'], [2, 'finish'], [3, '{}']]]]]])
    makeDb('wf-fin', [
      [14, 3, null],
      [15, 3, null],
      [132, 3, finishPayload],
    ])
    assert.equal(antigravityAgentFacts(env, 'wf-fin', { now, workflow: true })?.state, 'completed', 'workflow agent after finish call completes immediately')

    // 3. antigravityWorkflowFromProgress recovery when parent workflow is still STEP_STATUS_RUNNING (2)
    const foundRunning = {
      status: 2,
      groups: [{ title: 'Work', agents: [{ id: 'ag-1', label: 'Worker 1' }] }],
    }
    const baseRun = {
      id: 'call-wf',
      callId: 'wf',
      status: 'running',
      startedAt: 1000,
      sequence: 3,
      workflowProgress: [
        { type: 'workflow_phase', index: 0, title: 'Work' },
        {
          type: 'workflow_agent',
          index: 1,
          id: 'ag-1',
          childId: 'ag-1',
          label: 'Worker 1',
          phaseIndex: 0,
          phaseTitle: 'Work',
          state: 'error',
          error: 'Agent failed',
          startedAt: 1000,
          durationMs: 2000,
          tokens: 1000,
          toolCalls: 3,
        },
      ],
    }

    // 3a. Transient error -> running: recovers to progress and clears error/durationMs.
    const recovered = antigravityWorkflowFromProgress(
      baseRun,
      foundRunning,
      () => ({ state: 'running', tokens: 2500, toolCalls: 8, startedAt: 1000, lastAt: 5000 }),
      { time: 5200 },
    )
    assert.equal(recovered.sequence, 4)
    const agRecovered = recovered.workflowProgress.find((e) => e.id === 'ag-1')
    assert.equal(agRecovered.state, 'progress')
    assert.equal('error' in agRecovered, false, 'stale error cleared on recovery')
    assert.equal('durationMs' in agRecovered, false, 'stale durationMs cleared on recovery')
    assert.equal(agRecovered.tokens, 2500)
    assert.equal(agRecovered.toolCalls, 8)
    assert.equal(agRecovered.lastProgressAt, 5000)

    // 3b. Progress -> completed: transitions to done with final stats.
    const finished = antigravityWorkflowFromProgress(
      recovered,
      foundRunning,
      () => ({ state: 'completed', tokens: 4200, toolCalls: 12, startedAt: 1000, lastAt: 9000 }),
      { time: 9200 },
    )
    assert.equal(finished.sequence, 5)
    const agDone = finished.workflowProgress.find((e) => e.id === 'ag-1')
    assert.equal(agDone.state, 'done')
    assert.equal('error' in agDone, false)
    assert.equal(agDone.tokens, 4200)
    assert.equal(agDone.toolCalls, 12)
    assert.equal(agDone.durationMs, 8000)

    // 3c. Already done with unchanged tokens/toolCalls: stable, no sequence churn even if time advances or lastAt is null.
    const stable = antigravityWorkflowFromProgress(
      finished,
      foundRunning,
      () => ({ state: 'completed', tokens: 4200, toolCalls: 12, startedAt: 1000, lastAt: null }),
      { time: 15_000 },
    )
    assert.equal(stable, finished, 'unchanged done agent produces no sequence churn')

    // 3d. Direct error -> completed transition (recovered and finished between polls): clears error and marks done.
    const directDone = antigravityWorkflowFromProgress(
      baseRun,
      foundRunning,
      () => ({ state: 'completed', tokens: 3800, toolCalls: 10, startedAt: 1000, lastAt: 7000 }),
      { time: 7500 },
    )
    assert.equal(directDone.sequence, 4)
    const agDirect = directDone.workflowProgress.find((e) => e.id === 'ag-1')
    assert.equal(agDirect.state, 'done')
    assert.equal('error' in agDirect, false, 'stale error cleared when transitioning error -> done')
    assert.equal(agDirect.tokens, 3800)
    assert.equal(agDirect.toolCalls, 10)
    assert.equal(agDirect.durationMs, 6000)

    // 3e. Prematurely marked done -> running: recovers back to progress and clears durationMs.
    const reopened = antigravityWorkflowFromProgress(
      finished,
      foundRunning,
      () => ({ state: 'running', tokens: 5100, toolCalls: 15, startedAt: 1000, lastAt: 12_000 }),
      { time: 12_500 },
    )
    assert.equal(reopened.sequence, 6)
    const agReopened = reopened.workflowProgress.find((e) => e.id === 'ag-1')
    assert.equal(agReopened.state, 'progress')
    assert.equal('durationMs' in agReopened, false, 'stale durationMs cleared when reopening done -> progress')
    assert.equal(agReopened.tokens, 5100)
    assert.equal(agReopened.toolCalls, 15)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('AUDIT-05: rateLimit cache invalidated by epoch on logout/connectProvider/startLogin; in-flight SWR never writes back or notifies after logout', async () => {
  const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'agy-audit05-')))
  const home = path.join(tmp, 'home')
  const stateDir = path.join(tmp, 'state')
  const credDir = path.join(home, 'Library', 'Application Support', 'antigravity')
  fs.mkdirSync(credDir, { recursive: true })
  fs.writeFileSync(path.join(credDir, 'credential-user-scope'), 'user\n')
  const countFile = path.join(tmp, 'usage-count.txt')
  const loginReleaseFile = path.join(tmp, 'login-release')
  const fakeAgy = path.join(tmp, 'agy')
  fs.writeFileSync(fakeAgy, `#!/usr/bin/env node
import fs from 'node:fs'
import readline from 'node:readline'
import { execFileSync } from 'node:child_process'
if (process.argv.includes('/usage')) {
  const n = (fs.existsSync(${JSON.stringify(countFile)}) ? Number(fs.readFileSync(${JSON.stringify(countFile)}, 'utf8')) : 0) + 1
  fs.writeFileSync(${JSON.stringify(countFile)}, String(n))
  const delay = n === 2 ? 350 : 30
  setTimeout(() => {
    process.stdout.write('Gemini Models\\tFive Hour Limit Remaining\\t' + (100 - n * 10) + '%\\t2026-12-02T18:01:14Z\\n')
    process.stdout.write('Gemini Models\\tWeekly Limit Remaining\\t90%\\t2026-12-08T13:01:14Z\\n')
    setTimeout(() => process.exit(0), 100)
  }, delay)
} else {
  const send = (obj) => process.stdout.write(JSON.stringify(obj) + '\\n')
  readline.createInterface({ input: process.stdin }).on('line', (line) => {
    if (!line.trim()) return
    const msg = JSON.parse(line)
    if (msg.method === 'initialize') {
      send({ jsonrpc: '2.0', id: msg.id, result: { protocolVersion: 1, agentCapabilities: { auth: { logout: {} } }, authMethods: [{ id: 'oauth-personal' }] } })
    } else if (msg.method === 'authenticate') {
      if (process.env.BROWSER) {
        try { execFileSync(process.env.BROWSER, ['https://accounts.google.com/o/oauth2/test']) } catch {}
      }
      const timer = setInterval(() => {
        if (fs.existsSync(${JSON.stringify(loginReleaseFile)})) {
          clearInterval(timer)
          send({ jsonrpc: '2.0', id: msg.id, result: {} })
        }
      }, 20)
    } else if (msg.method === 'auth/logout') {
      send({ jsonrpc: '2.0', id: msg.id, result: {} })
    } else if (msg.id != null) {
      send({ jsonrpc: '2.0', id: msg.id, result: {} })
    }
  })
}
`, { mode: 0o755 })

  const refreshed = []
  const ctx = {
    env: { ...process.env, HOME: home },
    stateDir,
    commandLine: (args) => ({ command: fakeAgy, args }),
    onRateLimitsRefreshed: (snap) => refreshed.push(snap),
    fetch: async () => ({ ok: true, status: 200 }),
  }
  const cacheFile = path.join(stateDir, 'antigravity-rate-limits.json')

  try {
    clearAntigravityRateLimitCache(ctx)
    // 1. Seed fresh cache (fetch #1 -> usedPercent: 10).
    const first = await antigravity.rateLimits(ctx)
    assert.equal(first?.primary?.usedPercent, 10)
    assert.equal(fs.existsSync(cacheFile), true)
    assert.equal(refreshed.length, 1)

    // 2. Age cache into SWR window, trigger SWR background refresh (fetch #2 takes 350ms), then immediately logout.
    const saved = JSON.parse(fs.readFileSync(cacheFile, 'utf8'))
    saved.at = Date.now() - 120_000
    clearAntigravityRateLimitCache(ctx)
    fs.writeFileSync(cacheFile, JSON.stringify(saved))

    const swr = await antigravity.rateLimits(ctx)
    assert.equal(swr?.primary?.usedPercent, 10, 'stale cache returned while background refresh starts')
    // Wait until fake agy #2 has actually started running (countFile === 2), then logout while it is in flight.
    for (let i = 0; i < 60 && Number(fs.readFileSync(countFile, 'utf8')) < 2; i++) await new Promise((r) => setTimeout(r, 15))
    assert.equal(Number(fs.readFileSync(countFile, 'utf8')), 2, 'background SWR fetch #2 started before logout')
    await antigravity.logout(ctx)
    // Wait past the original 350ms fetch delay: neither disk cache nor onRateLimitsRefreshed may be updated.
    await new Promise((r) => setTimeout(r, 450))
    assert.equal(fs.existsSync(cacheFile), false, 'logout discarded in-flight SWR and kept disk cache deleted')
    assert.equal(refreshed.length, 1, 'in-flight SWR after logout did not push stale limits to UI')

    // 3. Re-populate cache, then switch to API key via connectProvider: cache must be cleared immediately.
    const third = await antigravity.rateLimits(ctx, { force: true })
    assert.equal(third?.primary?.usedPercent, 30)
    assert.equal(fs.existsSync(cacheFile), true)
    await antigravity.connectProvider(ctx, { template: 'gemini-api-key', apiKey: 'AIza-switch-key' })
    assert.equal(fs.existsSync(cacheFile), false, 'connectProvider clears stale OAuth rate-limit cache')

    // 4. Switch accounts directly via startLogin without prior logout: cache must be cleared on login success.
    fs.rmSync(path.join(stateDir, 'gemini-api-key.json'), { force: true })
    const fourth = await antigravity.rateLimits(ctx, { force: true })
    assert.equal(fourth?.primary?.usedPercent, 40)
    assert.equal(fs.existsSync(cacheFile), true)

    let loginDone = null
    const donePromise = new Promise((resolve) => {
      loginDone = (success, error) => resolve({ success, error })
    })
    const started = await antigravity.startLogin(ctx, { onDone: loginDone })
    assert.match(started.url, /^https:\/\/accounts\.google\.com/)
    fs.writeFileSync(loginReleaseFile, 'ok')
    const outcome = await donePromise
    assert.equal(outcome.success, true)
    assert.equal(fs.existsSync(cacheFile), false, 'startLogin success clears previous account disk rate-limit cache')
    const afterLogin = await antigravity.rateLimits(ctx)
    assert.equal(afterLogin?.primary?.usedPercent, 50, 'rateLimits after startLogin fetches fresh quota instead of old cache')
  } finally {
    clearAntigravityRateLimitCache(ctx)
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('AUDIT-06: steps.idx watermark prevents rapid/queued turns and timestamp-less steps from recounting prior turn tokens', async () => {
  const { DatabaseSync } = await import('node:sqlite')
  const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'agy-audit06-')))
  const convDir = path.join(tmp, '.gemini', 'antigravity-cli', 'conversations')
  fs.mkdirSync(convDir, { recursive: true })
  const env = { HOME: tmp }
  const ctx = { env }
  const varint = (n) => { const out = []; do { let b = n % 128; n = Math.floor(n / 128); if (n) b |= 128; out.push(b) } while (n); return Buffer.from(out) }
  const pb = (pairs) => Buffer.concat(pairs.map(([f, v]) => typeof v === 'number' ? Buffer.concat([varint(f * 8), varint(v)])
    : (() => { const body = Array.isArray(v) ? pb(v) : Buffer.from(v); return Buffer.concat([varint(f * 8 + 2), varint(body.length), body]) })()))
  const usageBlob = (uncached, out, cached, atSec = null) => pb([
    ...(atSec != null ? [[1, [[1, atSec]]], [8, [[1, atSec + 1]]]] : []),
    [9, [[2, uncached], [3, out], [5, cached]]],
  ])

  const dbPath = path.join(convDir, 'sess-wm.db')
  try {
    // Before DB exists: max step idx is -1.
    assert.equal(readAntigravityMaxStepIdx(env, 'sess-wm'), -1)

    const thread = { id: 'sess-wm', model: 'gemini-4-neon' }
    const t1Sec = 1_700_000_100
    antigravity.beforeTurn(ctx, thread)
    assert.equal(thread.agyTurnBaseIdx, -1)

    // Turn 1 writes idx=0 (with timestamp) and idx=1 (missing startedAtMs).
    let db = new DatabaseSync(dbPath)
    db.exec('CREATE TABLE steps (idx INTEGER PRIMARY KEY, metadata BLOB); CREATE TABLE gen_metadata (idx INTEGER PRIMARY KEY, data BLOB);')
    db.prepare('INSERT INTO steps (idx, metadata) VALUES (0, ?), (1, ?)').run(
      usageBlob(1000, 300, 200, t1Sec),
      usageBlob(500, 100, 0, null),
    )
    db.close()

    const turn1 = antigravity.turnUsage(null, { ctx, thread, since: t1Sec * 1000 })
    assert.equal(turn1?.usage?.outputTokens, 400)
    assert.equal(turn1?.usage?.inputTokens, 1700)
    assert.equal(thread.agySettledIdx, 1)

    // Cold fallback without watermark: missing startedAtMs must NOT bypass `since` filter.
    const cold = readAntigravitySessionUsage(env, 'sess-wm', { since: (t1Sec + 10) * 1000 })
    assert.deepEqual(cold?.entries, [], 'timestamp-less step is excluded when filtering by since without watermark')

    // Turn 2 starts 1.5s later (inside the old 2000ms grace window!) with NO new steps written yet.
    const t2Ms = t1Sec * 1000 + 1500
    antigravity.beforeTurn(ctx, thread)
    assert.equal(thread.agyTurnBaseIdx, 1)
    assert.equal(antigravity.liveTurnUsage(ctx, thread, { since: t2Ms }), null, 'queued Turn 2 liveTurnUsage does not recount Turn 1')
    assert.equal(antigravity.turnUsage(null, { ctx, thread, since: t2Ms }), null, 'interrupted Turn 2 turnUsage does not recount Turn 1')

    // Turn 2 produces idx=2: ONLY idx=2 is counted.
    db = new DatabaseSync(dbPath)
    db.prepare('INSERT INTO steps (idx, metadata) VALUES (2, ?)').run(usageBlob(2000, 120, 400, t1Sec + 2))
    db.close()
    const live2 = antigravity.liveTurnUsage(ctx, thread, { since: t2Ms })
    assert.equal(live2?.usage?.outputTokens, 120)
    assert.equal(live2?.usage?.inputTokens, 2400)
    const turn2 = antigravity.turnUsage(null, { ctx, thread, since: t2Ms })
    assert.equal(turn2?.usage?.outputTokens, 120)
    assert.equal(thread.agySettledIdx, 2)

    // Subsequent agentTurn without beforeTurn still respects agySettledIdx=2.
    assert.equal(antigravity.turnUsage(null, { ctx, thread, since: t2Ms + 500 }), null)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('RAIL-03: swarm control actions stay dynamicToolCall, swarm(add) binds single/multi workers without split identity, and survives restart + Stop', async () => {
  const { LineTransport } = await import('../packages/acp-bridge/src/transport.js')
  const { DatabaseSync } = await import('node:sqlite')
  const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'agy-rail03-')))
  const stateDir = path.join(tmp, 'state')
  const convDir = path.join(tmp, '.gemini', 'antigravity-cli', 'conversations')
  const cancelLog = path.join(tmp, 'cancel.log')
  fs.mkdirSync(convDir, { recursive: true })

  const w1 = '11111111-1111-4111-8111-111111111111'
  const w1Done = '11111111-2222-4111-8111-111111111112'
  const w2 = '22222222-2222-4222-8222-222222222222'
  const w3 = '33333333-3333-4333-8333-333333333333'

  // Unit check: multi-worker extraction & swarm control rejection.
  const multiCall = {
    toolCallId: 'call_swarm_multi',
    _meta: { toolName: 'swarm' },
    rawInput: { action: 'add', name: 'shard', tasks: ['a', 'b'], brief: 'Inspect' },
    content: [{
      type: 'content',
      content: {
        type: 'text',
        text: JSON.stringify({
          workers: [
            { name: 'shard-1', conversationId: w2 },
            { name: 'shard-2', conversationId: w3 },
          ],
        }),
      },
    }],
  }
  assert.deepEqual(antigravitySubagentChildren({ HOME: tmp }, 'sess-swarm', multiCall), [
    { id: w2, label: 'shard-1' },
    { id: w3, label: 'shard-2' },
  ])
  assert.equal(antigravity.subagentChild({ env: { HOME: tmp } }, { id: 'sess-swarm' }, { _meta: { toolName: 'swarm' }, rawInput: { action: 'status' }, content: [{ type: 'text', text: `"conversationId": "${w1}"` }] }), null)

  const fakeBin = path.join(tmp, 'agy')
  fs.writeFileSync(fakeBin, `#!/usr/bin/env node
import fs from 'node:fs'
import readline from 'node:readline'
import { DatabaseSync } from 'node:sqlite'
const send = (o) => process.stdout.write(JSON.stringify(o) + '\\n')
const update = (sid, u) => send({ jsonrpc: '2.0', method: 'session/update', params: { sessionId: sid, update: u } })
const writeSteps = (id, rows) => {
  const d = new DatabaseSync(${JSON.stringify(convDir)} + '/' + id + '.db')
  d.exec('CREATE TABLE IF NOT EXISTS steps (idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, metadata BLOB, step_payload BLOB)')
  d.exec('DELETE FROM steps')
  rows.forEach((r, i) => d.prepare('INSERT INTO steps (idx, step_type, status, step_payload) VALUES (?, ?, ?, ?)').run(i, r[0], r[1], r[2] ? Buffer.from(r[2], 'latin1') : null))
  d.close()
}
const W1 = ${JSON.stringify(w1)}
const W1_DONE = ${JSON.stringify(w1Done)}
const W2 = ${JSON.stringify(w2)}
const W3 = ${JSON.stringify(w3)}
readline.createInterface({ input: process.stdin }).on('line', (line) => {
  if (!line.trim()) return
  const m = JSON.parse(line)
  if (m.method === 'session/cancel') { fs.appendFileSync(${JSON.stringify(cancelLog)}, m.params.sessionId + '\\n'); return }
  if (m.method === 'initialize') return send({ jsonrpc: '2.0', id: m.id, result: { protocolVersion: 1, agentCapabilities: { loadSession: true, sessionCapabilities: { resume: {} } }, authMethods: [] } })
  if (m.method === 'session/new') return send({ jsonrpc: '2.0', id: m.id, result: { sessionId: 'sess-swarm' } })
  if (m.method === 'session/resume') return send({ jsonrpc: '2.0', id: m.id, result: { sessionId: m.params.sessionId } })
  if (m.method !== 'session/prompt') return m.id != null && send({ jsonrpc: '2.0', id: m.id, result: {} })
  // 1. Control call: swarm(action: 'status') must NOT become collabAgentToolCall.
  update('sess-swarm', { sessionUpdate: 'tool_call', toolCallId: 'call_status', name: 'swarm', status: 'completed', kind: 'other', title: 'Run swarm', rawInput: { action: 'status' }, content: [{ type: 'content', content: { type: 'text', text: 'No workers.' } }] })
  // 2. Two single-worker swarm(action: 'add') calls (W1 stays running across restart; W1_DONE completes before restart) + relayed call from W1.
  writeSteps('sess-swarm', [
    [14, 3],
    [132, 3, 'call_add1 swarm "conversationId": "' + W1 + '"'],
    [132, 3, 'call_add2 swarm "conversationId": "' + W1_DONE + '"'],
    [132, 3, 'call_add_multi swarm "conversationId": "' + W2 + '" "conversationId": "' + W3 + '"'],
    [15, 3],
  ])
  writeSteps(W1, [[101, 3], [132, 2]])
  writeSteps(W1_DONE, [[101, 3], [132, 2]])
  writeSteps(W2, [[101, 3], [132, 2]])
  writeSteps(W3, [[101, 3], [132, 2]])
  update('sess-swarm', { sessionUpdate: 'tool_call', toolCallId: 'call_add1', name: 'swarm', status: 'in_progress', kind: 'other', title: 'Run swarm', rawInput: { action: 'add', name: 'worker-1', brief: 'Audit files' } })
  update('sess-swarm', { sessionUpdate: 'tool_call_update', toolCallId: 'call_add1', status: 'completed', content: [{ type: 'content', content: { type: 'text', text: 'Added worker-1 (' + W1 + ')' } }] })
  update('sess-swarm', { sessionUpdate: 'tool_call', toolCallId: 'call_add2', name: 'swarm', status: 'in_progress', kind: 'other', title: 'Run swarm', rawInput: { action: 'add', name: 'worker-2', brief: 'Lint files' } })
  update('sess-swarm', { sessionUpdate: 'tool_call_update', toolCallId: 'call_add2', status: 'completed', content: [{ type: 'content', content: { type: 'text', text: 'Added worker-2 (' + W1_DONE + ')' } }] })
  // 3. Multi-worker swarm(action: 'add', tasks: ['a', 'b']) + relayed call from W3 (second worker).
  update('sess-swarm', { sessionUpdate: 'tool_call', toolCallId: 'call_add_multi', name: 'swarm', status: 'in_progress', kind: 'other', title: 'Run swarm', rawInput: { action: 'add', name: 'shard', tasks: ['a', 'b'], brief: 'Check' } })
  update('sess-swarm', { sessionUpdate: 'tool_call_update', toolCallId: 'call_add_multi', status: 'completed', content: [{ type: 'content', content: { type: 'text', text: JSON.stringify({ workers: [{ name: 'shard-1', conversationId: W2 }, { name: 'shard-2', conversationId: W3 }] }) } }] })
  update('sess-swarm', { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'Swarm launched.' } })
  setTimeout(() => {
    update('sess-swarm', { sessionUpdate: 'tool_call', toolCallId: W1 + ':read_file-1', name: 'read_file', status: 'completed', kind: 'read', title: 'Read a.js', rawInput: { Path: '/tmp/a.js' } })
    update('sess-swarm', { sessionUpdate: 'tool_call', toolCallId: W3 + ':read_file-2', name: 'read_file', status: 'completed', kind: 'read', title: 'Read b.js', rawInput: { Path: '/tmp/b.js' } })
  }, 100)
  setTimeout(() => send({ jsonrpc: '2.0', id: m.id, result: { stopReason: 'end_turn' } }), 300)
})
`, { mode: 0o755 })

  const env = { PATH: process.env.PATH, HOME: tmp, CODE_DESKTOP_AGENT_BINARY: fakeBin, CODE_DESKTOP_AGENT_VERSION: '1.5.21', CODE_DESKTOP_BRIDGE_STATE: stateDir }
  const openServer = () => {
    const toServer = new PassThrough(), toClient = new PassThrough(), notes = []
    const server = serve({ input: toServer, output: toClient, adapter: antigravity, log: () => {}, env })
    const client = new LineTransport(toClient, toServer, { onRequest: async () => ({}), onNotification: (m, p) => notes.push({ m, p }), log: () => {} })
    client.start()
    return { server, notes, call: (m, p) => client.call(m, p, 30000) }
  }
  const waitFor = async (check, ms = 10_000) => {
    const end = Date.now() + ms
    while (!check()) { if (Date.now() > end) throw new Error('timed out'); await new Promise((r) => setTimeout(r, 25)) }
  }

  let b = openServer()
  try {
    await b.call('initialize', {})
    const { thread } = await b.call('thread/start', { cwd: tmp })
    const { turn } = await b.call('turn/start', { threadId: thread.id, input: [{ type: 'text', text: 'swarm', text_elements: [] }] })
    await waitFor(() => b.notes.some((n) => n.m === 'turn/completed' && n.p.turn.id === turn.id))
    await waitFor(() => b.notes.some((n) => n.m === 'item/completed' && n.p.item?.id === 'call_add1' && n.p.item?.receiverThreadIds?.includes(w1)))
    await waitFor(() => b.notes.some((n) => n.m === 'item/completed' && n.p.item?.id === 'call_add2' && n.p.item?.receiverThreadIds?.includes(w1Done)))
    await waitFor(() => b.notes.some((n) => n.m === 'item/completed' && n.p.item?.id === 'call_add_multi' && n.p.item?.receiverThreadIds?.includes(w3)))

    const rootRead = await b.call('thread/read', { threadId: thread.id, includeTurns: true })
    const items = rootRead.thread.turns.flatMap((t) => t.items)
    const statusItem = items.find((item) => item.id === 'call_status')
    assert.equal(statusItem?.type, 'dynamicToolCall', 'swarm(status) is dynamicToolCall, not collabAgentToolCall')
    assert.equal(statusItem?.tool, 'swarm')
    const add1Item = items.find((item) => item.id === 'call_add1')
    assert.equal(add1Item?.type, 'collabAgentToolCall')
    assert.deepEqual(add1Item?.receiverThreadIds, [w1], 'swarm(add) binds single worker without split identity')
    const multiItem = items.find((item) => item.id === 'call_add_multi')
    assert.deepEqual(multiItem?.receiverThreadIds, [w2, w3], 'multi-worker swarm(add) links both workers in live session')

    const idxBefore = JSON.parse(fs.readFileSync(path.join(stateDir, 'index.json'), 'utf8'))
    assert.equal(idxBefore.threads[w1]?.agentLabel, 'worker-1')
    assert.equal(idxBefore.threads[w1Done]?.agentLabel, 'worker-2')
    assert.equal(idxBefore.threads[w3]?.agentLabel, 'shard-2')

    // Live Stop on swarm worker W1 must send session/cancel for W1 to agy and settle it to idle.
    const beforeLiveStop = b.notes.length
    await b.call('turn/interrupt', { threadId: w1 })
    await waitFor(() => b.notes.slice(beforeLiveStop).some((n) => n.m === 'thread/status/changed' && n.p.threadId === w1 && n.p.status?.type === 'idle'))
    await waitFor(() => fs.existsSync(cancelLog) && fs.readFileSync(cancelLog, 'utf8').includes(w1))
    assert.match(fs.readFileSync(cancelLog, 'utf8'), new RegExp(w1), 'turn/interrupt sends session/cancel for swarm worker to agy')

    // Restart bridge (same stateDir): mark W1_DONE completed on disk, resume root -> relinkDelegate settles it to idle.
    await b.server.shutdown()
    const dDone = new DatabaseSync(path.join(convDir, `${w1Done}.db`))
    dDone.exec('DELETE FROM steps')
    dDone.prepare('INSERT INTO steps (idx, step_type, status) VALUES (0, 101, 3), (1, 15, 3)').run()
    dDone.close()

    b = openServer()
    await b.call('initialize', {})
    await b.call('thread/resume', { threadId: thread.id, cwd: tmp })

    const readDone = await b.call('thread/read', { threadId: w1Done })
    assert.equal(readDone.thread.status?.type, 'idle', 'restarted bridge settles completed swarm worker to idle')
    const listed = await b.call('thread/list', { sourceKinds: ['subAgentThreadSpawn'] })
    const listedDone = listed.data.find((t) => t.id === w1Done)
    assert.equal(listedDone?.status?.type, 'idle', 'thread/list reports settled swarm worker as idle after restart')
    assert.equal(listedDone?.codeDesktop?.stoppable, true)
  } finally {
    await b.server.shutdown()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('antigravity /compact: exposes thread/compact/start + compactInstructions and forwards /compact [instructions]', async () => {
  const { LineTransport } = await import('../packages/acp-bridge/src/transport.js')
  assert.equal(antigravity.compactCommand, '/compact')
  assert.equal(antigravity.compactInstructions, true)
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-compact-test-'))
  const promptLog = path.join(tmp, 'prompts.jsonl')
  const fakeScript = path.join(tmp, 'fake-agy.mjs')
  fs.writeFileSync(fakeScript, `#!/usr/bin/env node
import fs from 'node:fs'
import readline from 'node:readline'
const rl = readline.createInterface({ input: process.stdin })
const send = (msg) => process.stdout.write(JSON.stringify(msg) + '\\n')
let sid = '11111111-1111-4111-8111-111111111111'
rl.on('line', (line) => {
  if (!line.trim()) return
  const msg = JSON.parse(line)
  if (msg.method === 'initialize') return send({ jsonrpc: '2.0', id: msg.id, result: { protocolVersion: 1, agentCapabilities: { loadSession: true } } })
  if (msg.method === 'session/new') return send({ jsonrpc: '2.0', id: msg.id, result: { sessionId: sid } })
  if (msg.method === 'session/prompt') {
    const text = (msg.params?.prompt ?? []).map((p) => p.text ?? '').join('')
    fs.appendFileSync(${JSON.stringify(promptLog)}, JSON.stringify(text) + '\\n')
    send({ jsonrpc: '2.0', method: 'session/update', params: { sessionId: sid, update: { sessionUpdate: 'usage_update', used: 14000, size: 1048576 } } })
    send({ jsonrpc: '2.0', method: 'session/update', params: { sessionId: sid, update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'Compacted summary reply' } } } })
    return send({ jsonrpc: '2.0', id: msg.id, result: { stopReason: 'end_turn' } })
  }
  if (msg.id !== undefined) send({ jsonrpc: '2.0', id: msg.id, result: {} })
})
`, { mode: 0o755 })

  const env = { PATH: process.env.PATH, HOME: tmp, CODE_DESKTOP_AGENT_BINARY: fakeScript, CODE_DESKTOP_AGENT_VERSION: '1.5.21', CODE_DESKTOP_BRIDGE_STATE: path.join(tmp, 'state') }
  const toServer = new PassThrough(), toClient = new PassThrough(), notes = []
  const server = serve({ input: toServer, output: toClient, adapter: antigravity, log: () => {}, env })
  const client = new LineTransport(toClient, toServer, { onRequest: async () => ({}), onNotification: (m, p) => notes.push({ m, p }), log: () => {} })
  client.start()
  const call = (m, p) => client.call(m, p, 30000)
  try {
    const init = await call('initialize', {})
    const caps = init?.codeDesktop?.capabilities ?? init?.capabilities ?? {}
    const unsupported = init?.codeDesktop?.unsupportedMethods ?? caps.unsupportedMethods ?? []
    assert.equal(unsupported.includes('thread/compact/start'), false, 'thread/compact/start must be supported for Antigravity')
    assert.equal(caps.compactInstructions, true, 'compactInstructions capability must be true')

    const { thread } = await call('thread/start', { cwd: tmp })
    await call('thread/compact/start', { threadId: thread.id, codeDesktop: { instructions: 'keep test status' } })
    const deadline = Date.now() + 5000
    while (Date.now() < deadline && !notes.some((n) => n.m === 'turn/completed' && n.p.threadId === thread.id)) {
      await new Promise((r) => setTimeout(r, 25))
    }
    const prompts = fs.readFileSync(promptLog, 'utf8').trim().split('\n').map((l) => JSON.parse(l))
    assert.deepEqual(prompts, ['/compact keep test status'])
    assert.ok(notes.some((n) => n.m === 'item/started' && n.p.item?.type === 'contextCompaction'), 'emits contextCompaction start')
    assert.ok(notes.some((n) => n.m === 'item/completed' && n.p.item?.type === 'contextCompaction'), 'emits contextCompaction completion')
    assert.ok(!notes.some((n) => n.m === 'item/completed' && n.p.item?.type === 'agentMessage'), 'suppresses raw compact text as agentMessage')
    assert.ok(notes.some((n) => n.m === 'thread/tokenUsage/updated' && n.p.tokenUsage?.contextUsed === 14000 || n.p.tokenUsage?.last?.totalTokens !== undefined || n.p.tokenUsage?.modelContextWindow === 1048576), 'publishes updated context usage')
  } finally {
    await server.shutdown()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('RAIL-06: /btw (sideQuestion) temporary session is marked hidden/deleted and filtered from thread/list', async () => {
  const { LineTransport } = await import('../packages/acp-bridge/src/transport.js')
  const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'agy-btw-leak-')))
  const stateDir = path.join(tmp, 'state')
  const sessionsFile = path.join(tmp, 'agent-sessions.json')
  const fakeBin = path.join(tmp, 'agy')
  fs.writeFileSync(fakeBin, `#!/usr/bin/env node
import fs from 'node:fs'
import readline from 'node:readline'
const send = (obj) => process.stdout.write(JSON.stringify(obj) + '\\n')
const sessionsFile = ${JSON.stringify(sessionsFile)}
const load = () => { try { return JSON.parse(fs.readFileSync(sessionsFile, 'utf8')) } catch { return [] } }
const save = (rows) => fs.writeFileSync(sessionsFile, JSON.stringify(rows))
readline.createInterface({ input: process.stdin }).on('line', (line) => {
  if (!line.trim()) return
  const msg = JSON.parse(line)
  if (msg.method === 'initialize') return send({ jsonrpc: '2.0', id: msg.id, result: { protocolVersion: 1, agentCapabilities: { loadSession: true, sessionCapabilities: { list: {} }, promptCapabilities: {} }, authMethods: [] } })
  if (msg.method === 'session/new') {
    const rows = load()
    const id = 'sess-' + (rows.length + 1)
    rows.push({ sessionId: id, cwd: msg.params?.cwd ?? '', title: 'title-' + id, preview: 'preview-' + id, updatedAt: new Date().toISOString() })
    save(rows)
    return send({ jsonrpc: '2.0', id: msg.id, result: { sessionId: id } })
  }
  if (msg.method === 'session/list') {
    return send({ jsonrpc: '2.0', id: msg.id, result: { sessions: load() } })
  }
  if (msg.method === 'session/prompt') {
    const sid = msg.params.sessionId
    send({ jsonrpc: '2.0', method: 'session/update', params: { sessionId: sid, update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'ok' } } } })
    return send({ jsonrpc: '2.0', id: msg.id, result: { stopReason: 'end_turn' } })
  }
  if (msg.id !== undefined) send({ jsonrpc: '2.0', id: msg.id, result: {} })
})
`, { mode: 0o755 })

  const toServer = new PassThrough(), toClient = new PassThrough()
  const notes = []
  const server = serve({
    input: toServer, output: toClient, adapter: { ...antigravity, spareHost: false }, log: () => {},
    env: { PATH: process.env.PATH, HOME: tmp, CODE_DESKTOP_AGENT_BINARY: fakeBin, CODE_DESKTOP_AGENT_VERSION: '1.5.21', CODE_DESKTOP_BRIDGE_STATE: stateDir },
  })
  const client = new LineTransport(toClient, toServer, { onRequest: async () => ({}), onNotification: (m, p) => notes.push({ m, p }), log: () => {} })
  client.start()
  const call = (m, p) => client.call(m, p, 30000)
  try {
    await call('initialize', {})
    const { thread } = await call('thread/start', { cwd: tmp })
    const { turn } = await call('turn/start', { threadId: thread.id, input: [{ type: 'text', text: 'hello', text_elements: [] }] })
    for (const end = Date.now() + 10000; !notes.some((n) => n.m === 'turn/completed' && n.p.turn.id === turn.id);) {
      if (Date.now() > end) throw new Error('turn did not complete')
      await new Promise((r) => setTimeout(r, 20))
    }
    const answer = await call('codeDesktop/sideQuestion', { threadId: thread.id, question: 'side check?' })
    assert.equal(answer.text, 'ok')

    // Simulate an older leaked historical side session and a discover session returned by session/list.
    const rows = JSON.parse(fs.readFileSync(sessionsFile, 'utf8'))
    assert.ok(rows.length >= 2, 'fake agent persisted the /btw session')
    const sideRow = rows.find((r) => r.sessionId !== thread.id)
    assert.ok(sideRow, 'found /btw session in agent session/list')
    rows.push(
      { sessionId: 'legacy-side-ghost', cwd: path.join(stateDir, 'side', 'old-uuid'), title: 'ghost', preview: 'ghost', updatedAt: new Date().toISOString() },
      { sessionId: 'legacy-discover-ghost', cwd: path.join(stateDir, 'discover'), title: 'disc', preview: 'disc', updatedAt: new Date().toISOString() },
    )
    fs.writeFileSync(sessionsFile, JSON.stringify(rows))

    const listed = await call('thread/list', {})
    const ids = listed.data.map((entry) => entry.id)
    assert.deepEqual(ids, [thread.id], 'thread/list must exclude /btw and discover temporary sessions')

    // Verify store persisted deleted+hidden for the /btw session and never imported the legacy ghosts.
    await new Promise((r) => setTimeout(r, 80))
    const idx = JSON.parse(fs.readFileSync(path.join(stateDir, 'index.json'), 'utf8'))
    assert.equal(idx.threads[sideRow.sessionId]?.deleted, true)
    assert.equal(idx.threads[sideRow.sessionId]?.hidden, true)
    assert.equal(idx.threads['legacy-side-ghost'], undefined)
    assert.equal(idx.threads['legacy-discover-ghost'], undefined)
  } finally {
    await server.shutdown()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('RAIL-03 e2e serve(): swarm multi-worker linking preserves siblings on stop/settle, and orphan delegates recover across restart', async () => {
  const { LineTransport } = await import('../packages/acp-bridge/src/transport.js')
  const { DatabaseSync } = await import('node:sqlite')
  const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'agy-rail03-e2e-')))
  const stateDir = path.join(tmp, 'state')
  const convDir = path.join(tmp, '.gemini', 'antigravity-cli', 'conversations')
  fs.mkdirSync(stateDir, { recursive: true })
  fs.mkdirSync(convDir, { recursive: true })
  const fakeBin = path.join(tmp, 'fake-agy-rail03.mjs')
  const cancelLog = path.join(tmp, 'cancels.log')
  const w1 = '11111111-1111-4111-8111-111111111111'
  const w2 = '22222222-2222-4222-8222-222222222222'
  const w3 = '33333333-3333-4333-8333-333333333333'
  const orphanDone = '44444444-4444-4444-8444-444444444444'
  const orphanLive = '55555555-5555-4555-8555-555555555555'

  const writeDb = (id, steps) => {
    const file = path.join(convDir, `${id}.db`)
    fs.rmSync(file, { force: true })
    const db = new DatabaseSync(file)
    db.exec('CREATE TABLE steps (idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, metadata BLOB, step_payload BLOB)')
    const ins = db.prepare('INSERT INTO steps VALUES (?, ?, ?, NULL, NULL)')
    steps.forEach(([t, s], i) => ins.run(i, t, s))
    db.close()
  }
  writeDb(w1, [[101, 3], [132, 2]])
  writeDb(w2, [[101, 3], [132, 2]])
  writeDb(w3, [[101, 3], [132, 2]])

  fs.writeFileSync(fakeBin, `#!${process.execPath}
import fs from 'node:fs'
import readline from 'node:readline'
const send = (m) => process.stdout.write(JSON.stringify(m) + '\\n')
const update = (sid, u) => send({ jsonrpc: '2.0', method: 'session/update', params: { sessionId: sid, update: u } })
const rl = readline.createInterface({ input: process.stdin })
rl.on('line', (line) => {
  if (!line.trim()) return
  const m = JSON.parse(line)
  if (m.method === 'session/cancel') { fs.appendFileSync(${JSON.stringify(cancelLog)}, (m.params?.sessionId || '') + '\\n'); return }
  if (m.method === 'initialize') return send({ jsonrpc: '2.0', id: m.id, result: { protocolVersion: 1, agentCapabilities: { loadSession: true }, authMethods: [] } })
  if (m.method === 'session/new') return send({ jsonrpc: '2.0', id: m.id, result: { sessionId: 'sess-swarm-root' } })
  if (m.method === 'session/load') return send({ jsonrpc: '2.0', id: m.id, result: {} })
  if (m.method === 'session/prompt') {
    const sid = m.params.sessionId
    update(sid, { sessionUpdate: 'tool_call', toolCallId: 'swarm_add_1', name: 'swarm', kind: 'other', status: 'in_progress', title: 'Run swarm', rawInput: { action: 'add', name: 'worker', n: 3, brief: 'parallel scan' } })
    // Only worker-1 sends a relayed tool call before swarm returns; workers 2 & 3 do not.
    update(sid, { sessionUpdate: 'tool_call', toolCallId: '${w1}:c1', name: 'run_command', kind: 'execute', status: 'in_progress', title: 'ls', rawInput: { CommandLine: 'ls' } })
    const text = 'Spawned workers:\\n- worker-1 ("conversationId": "${w1}")\\n- worker-2 ("conversationId": "${w2}")\\n- worker-3 ("conversationId": "${w3}")'
    update(sid, { sessionUpdate: 'tool_call_update', toolCallId: 'swarm_add_1', status: 'completed', content: [{ type: 'content', content: { type: 'text', text } }] })
    update(sid, { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'Swarm launched.' } })
    return send({ jsonrpc: '2.0', id: m.id, result: { stopReason: 'end_turn' } })
  }
  if (m.id !== undefined) send({ jsonrpc: '2.0', id: m.id, result: {} })
})
`, { mode: 0o755 })

  const startBridge = () => {
    const toServer = new PassThrough(), toClient = new PassThrough(), notes = []
    const server = serve({
      input: toServer, output: toClient, adapter: { ...antigravity, spareHost: false }, log: () => {},
      env: { PATH: process.env.PATH, HOME: tmp, CODE_DESKTOP_AGENT_BINARY: fakeBin, CODE_DESKTOP_AGENT_VERSION: '1.5.21', CODE_DESKTOP_BRIDGE_STATE: stateDir },
    })
    const client = new LineTransport(toClient, toServer, { onRequest: async () => ({}), onNotification: (m, p) => notes.push({ m, p }), log: () => {} })
    client.start()
    return { server, client, notes }
  }
  const waitFor = async (check, ms = 10_000) => {
    const end = Date.now() + ms
    while (!check()) { if (Date.now() > end) throw new Error('timed out'); await new Promise((r) => setTimeout(r, 25)) }
  }

  let first = startBridge()
  try {
    await first.client.call('initialize', {}, 30000)
    const { thread } = await first.client.call('thread/start', { cwd: tmp }, 30000)
    await first.client.call('turn/start', { threadId: thread.id, input: [{ type: 'text', text: 'launch swarm', text_elements: [] }] }, 30000)
    await waitFor(() => first.notes.some((n) => n.m === 'turn/completed' && n.p.threadId === thread.id))
    // (1) All 3 swarm workers must be linked via adapter.subagentChildren (even though w2 & w3 emitted no relayed calls).
    await waitFor(() => {
      const latest = [...first.notes].reverse().find((n) => n.m === 'item/completed' && n.p.item?.id === 'swarm_add_1')?.p.item
      return latest?.receiverThreadIds?.length === 3
    })
    let readRoot = await first.client.call('thread/read', { threadId: thread.id, includeTurns: true }, 30000)
    let swarmItem = readRoot.thread.turns.flatMap((t) => t.items).find((i) => i.id === 'swarm_add_1')
    assert.deepEqual([...swarmItem.receiverThreadIds].sort(), [w1, w2, w3])
    assert.equal(swarmItem.agentsStates[w1]?.status, 'running')
    assert.equal(swarmItem.agentsStates[w2]?.status, 'running')
    assert.equal(swarmItem.agentsStates[w3]?.status, 'running')

    // (2) Stopping w1 must preserve w2 & w3 in receiverThreadIds and agentsStates.
    await first.client.call('turn/interrupt', { threadId: w1 }, 30000)
    await waitFor(() => fs.existsSync(cancelLog) && fs.readFileSync(cancelLog, 'utf8').includes(w1))
    readRoot = await first.client.call('thread/read', { threadId: thread.id, includeTurns: true }, 30000)
    swarmItem = readRoot.thread.turns.flatMap((t) => t.items).find((i) => i.id === 'swarm_add_1')
    assert.deepEqual([...swarmItem.receiverThreadIds].sort(), [w1, w2, w3], 'stopping w1 must not wipe w2/w3')
    assert.equal(swarmItem.agentsStates[w1]?.status, 'interrupted')
    assert.equal(swarmItem.agentsStates[w2]?.status, 'running')
    assert.equal(swarmItem.agentsStates[w3]?.status, 'running')

    // Settle w2 in DB and wait for watchSubagents to converge it while keeping w1 & w3 intact.
    writeDb(w2, [[101, 3], [15, 3]])
    await waitFor(() => {
      const latest = [...first.notes].reverse().find((n) => n.m === 'item/completed' && n.p.item?.id === 'swarm_add_1')?.p.item
      return latest?.agentsStates?.[w2]?.status === 'completed'
    }, 10_000)
    readRoot = await first.client.call('thread/read', { threadId: thread.id, includeTurns: true }, 30000)
    swarmItem = readRoot.thread.turns.flatMap((t) => t.items).find((i) => i.id === 'swarm_add_1')
    assert.deepEqual([...swarmItem.receiverThreadIds].sort(), [w1, w2, w3])
    assert.equal(swarmItem.agentsStates[w1]?.status, 'interrupted')
    assert.equal(swarmItem.agentsStates[w2]?.status, 'completed')
    assert.equal(swarmItem.agentsStates[w3]?.status, 'running')
  } finally {
    await first.server.shutdown()
  }

  // (3) Historical orphan delegates (in index.json without any receiverThreadIds in parent history).
  writeDb(orphanDone, [[101, 3], [15, 3]])
  writeDb(orphanLive, [[101, 3], [132, 2]])
  const indexFile = path.join(stateDir, 'index.json')
  const idx = JSON.parse(fs.readFileSync(indexFile, 'utf8'))
  const now = Date.now()
  idx.threads[orphanDone] = { cwd: tmp, parentThreadId: 'sess-swarm-root', rootThreadId: 'sess-swarm-root', subagent: true, delegate: true, delegateStatus: 'running', createdAt: now - 5000, updatedAt: now - 5000 }
  idx.threads[orphanLive] = { cwd: tmp, parentThreadId: 'sess-swarm-root', rootThreadId: 'sess-swarm-root', subagent: true, delegate: true, delegateStatus: 'running', createdAt: now - 1000, updatedAt: now - 1000 }
  fs.writeFileSync(indexFile, JSON.stringify(idx, null, 2))
  fs.rmSync(cancelLog, { force: true })

  const second = startBridge()
  try {
    await second.client.call('initialize', {}, 30000)
    // Resume parent: linkSubagentItems recovers orphanDone (settles to completed/idle) and orphanLive (re-tracked).
    await second.client.call('thread/resume', { threadId: 'sess-swarm-root' }, 30000)
    const readDone = await second.client.call('thread/read', { threadId: orphanDone }, 30000)
    assert.equal(readDone.thread.status?.type, 'idle', 'finished orphan delegate verified idle')
    const readLive = await second.client.call('thread/read', { threadId: orphanLive }, 30000)
    assert.equal(readLive.thread.status?.type, 'active', 'still-running orphan delegate stays active')
    // Stopping orphanLive sends session/cancel on root host and settles it to idle.
    await second.client.call('turn/interrupt', { threadId: orphanLive }, 30000)
    await waitFor(() => fs.existsSync(cancelLog) && fs.readFileSync(cancelLog, 'utf8').includes(orphanLive))
    const readStopped = await second.client.call('thread/read', { threadId: orphanLive }, 30000)
    assert.equal(readStopped.thread.status?.type, 'idle', 'stopped orphan delegate settles to idle')
  } finally {
    await second.server.shutdown()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('AUDIT-02 e2e serve(): stopping a subagent or workflow aborts its pending approval requests in thread.pending', async () => {
  const { LineTransport } = await import('../packages/acp-bridge/src/transport.js')
  const { DatabaseSync } = await import('node:sqlite')
  const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'agy-audit02-e2e-')))
  const stateDir = path.join(tmp, 'state')
  const convDir = path.join(tmp, '.gemini', 'antigravity-cli', 'conversations')
  fs.mkdirSync(stateDir, { recursive: true })
  fs.mkdirSync(convDir, { recursive: true })
  const fakeBin = path.join(tmp, 'fake-agy-audit02.mjs')
  const outcomesLog = path.join(tmp, 'outcomes.jsonl')
  const subId = '66666666-6666-4666-8666-666666666666'
  const wfAgentId = '77777777-7777-4777-8777-777777777777'

  const varint = (n) => { const out = []; do { let b = n % 128; n = Math.floor(n / 128); if (n) b |= 128; out.push(b) } while (n); return Buffer.from(out) }
  const pb = (pairs) => Buffer.concat(pairs.map(([f, v]) => typeof v === 'number' ? Buffer.concat([varint(f * 8), varint(v)])
    : (() => { const body = Array.isArray(v) ? pb(v) : Buffer.from(v); return Buffer.concat([varint(f * 8 + 2), varint(body.length), body]) })()))
  const writeSteps = (id, rows) => {
    const file = path.join(convDir, `${id}.db`)
    fs.rmSync(file, { force: true })
    const db = new DatabaseSync(file)
    db.exec('CREATE TABLE steps (idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, metadata BLOB, step_payload BLOB)')
    const ins = db.prepare('INSERT INTO steps VALUES (?, ?, ?, NULL, ?)')
    rows.forEach(([t, s, payload], i) => ins.run(i, t, s, payload ?? null))
    db.close()
  }
  const wfRec = pb([[5, [[4, [[1, 'call_wf_1'], [2, 'run_workflow']]]]], [140, [[2, [[3, [[5, 'Running'], [10, [[1, '### Phase']]], [10, [[4, [[1, wfAgentId], [2, 'StepAgent'], [3, 'self']]]]]]]]]]]])
  writeSteps('sess-audit02', [[14, 3], [132, 2, wfRec]])
  writeSteps(subId, [[101, 3], [132, 2]])
  writeSteps(wfAgentId, [[14, 3], [132, 2]])

  fs.writeFileSync(fakeBin, `#!${process.execPath}
import fs from 'node:fs'
import readline from 'node:readline'
const send = (m) => process.stdout.write(JSON.stringify(m) + '\\n')
const update = (sid, u) => send({ jsonrpc: '2.0', method: 'session/update', params: { sessionId: sid, update: u } })
let promptId = null
let nextId = 100
const permKinds = new Map()
const rl = readline.createInterface({ input: process.stdin })
rl.on('line', (line) => {
  if (!line.trim()) return
  const m = JSON.parse(line)
  if (m.id != null && !m.method) {
    const tag = permKinds.get(m.id)
    if (tag) fs.appendFileSync(${JSON.stringify(outcomesLog)}, JSON.stringify({ tag, result: m.result }) + '\\n')
    return
  }
  if (m.method === 'session/cancel') {
    if (m.params?.sessionId === 'sess-audit02' && promptId != null) {
      const pid = promptId; promptId = null
      send({ jsonrpc: '2.0', id: pid, result: { stopReason: 'cancelled' } })
    }
    return
  }
  if (m.method === 'initialize') return send({ jsonrpc: '2.0', id: m.id, result: { protocolVersion: 1, agentCapabilities: { loadSession: true }, authMethods: [] } })
  if (m.method === 'session/new') return send({ jsonrpc: '2.0', id: m.id, result: { sessionId: 'sess-audit02' } })
  if (m.method === 'session/prompt') {
    const sid = m.params.sessionId
    promptId = m.id
    // Start a workflow and a relayed subagent call; both request command approval and wait.
    update(sid, { sessionUpdate: 'tool_call', toolCallId: 'call_wf_1', name: 'run_workflow', kind: 'other', status: 'in_progress', title: 'Run run_workflow', rawInput: { Description: 'Audit02 wf' } })
    const pSub = nextId++
    permKinds.set(pSub, 'subagent')
    send({ jsonrpc: '2.0', id: pSub, method: 'session/request_permission', params: {
      sessionId: sid,
      toolCall: { toolCallId: '${subId}:cmd1', name: 'run_command', kind: 'execute', title: 'echo sub', rawInput: { CommandLine: 'echo sub' } },
      options: [{ optionId: 'allow_once', kind: 'allow_once', name: 'Allow' }, { optionId: 'reject_once', kind: 'reject_once', name: 'Reject' }],
    } })
    const pWf = nextId++
    permKinds.set(pWf, 'workflow')
    send({ jsonrpc: '2.0', id: pWf, method: 'session/request_permission', params: {
      sessionId: sid,
      toolCall: { toolCallId: '${wfAgentId}:cmd2', name: 'run_command', kind: 'execute', title: 'echo wf', rawInput: { CommandLine: 'echo wf' } },
      options: [{ optionId: 'allow_once', kind: 'allow_once', name: 'Allow' }, { optionId: 'reject_once', kind: 'reject_once', name: 'Reject' }],
    } })
    return
  }
  if (m.id !== undefined) send({ jsonrpc: '2.0', id: m.id, result: {} })
})
`, { mode: 0o755 })

  const toServer = new PassThrough(), toClient = new PassThrough(), notes = [], requests = []
  const server = serve({
    input: toServer, output: toClient, adapter: { ...antigravity, spareHost: false }, log: () => {},
    env: { PATH: process.env.PATH, HOME: tmp, CODE_DESKTOP_AGENT_BINARY: fakeBin, CODE_DESKTOP_AGENT_VERSION: '1.5.21', CODE_DESKTOP_BRIDGE_STATE: stateDir },
  })
  // Never answer approval requests so they stay pending until aborted.
  const client = new LineTransport(toClient, toServer, {
    onRequest: (method, params, id) => { requests.push({ id, method, params }); return new Promise(() => {}) },
    onNotification: (m, p) => notes.push({ m, p }),
    log: () => {},
  })
  client.start()
  const waitFor = async (check, ms = 10_000) => {
    const end = Date.now() + ms
    while (!check()) { if (Date.now() > end) throw new Error('timed out'); await new Promise((r) => setTimeout(r, 25)) }
  }
  try {
    await client.call('initialize', {}, 30000)
    const { thread } = await client.call('thread/start', { cwd: tmp, approvalPolicy: 'untrusted' }, 30000)
    await client.call('turn/start', { threadId: thread.id, input: [{ type: 'text', text: 'run both', text_elements: [] }] }, 30000)
    await waitFor(() => requests.some((r) => r.params?.threadId === subId) && requests.some((r) => r.params?.threadId === thread.id))

    const subReq = requests.find((r) => r.params?.threadId === subId)
    const wfReq = requests.find((r) => r.params?.threadId === thread.id)

    // 1. Stop subagent alone: its pending approval must be aborted, while workflow approval stays open.
    await client.call('turn/interrupt', { threadId: subId }, 30000)
    await waitFor(() => notes.some((n) => n.m === 'serverRequest/resolved' && n.p.requestId === subReq.id))
    assert.equal(notes.some((n) => n.m === 'serverRequest/resolved' && n.p.requestId === wfReq.id), false, 'workflow approval must remain open when only subagent stops')

    // 2. Stop workflow: its pending approval must be aborted too.
    const readRoot = await client.call('thread/read', { threadId: thread.id, includeTurns: true }, 30000)
    const wfItem = readRoot.thread.turns.flatMap((t) => t.items).find((i) => i.workflowRun)
    assert.ok(wfItem?.workflowRun?.id)
    await client.call('codeDesktop/workflow/stop', { threadId: thread.id, runId: wfItem.workflowRun.id }, 30000)
    await waitFor(() => notes.some((n) => n.m === 'serverRequest/resolved' && n.p.requestId === wfReq.id))

    await waitFor(() => fs.existsSync(outcomesLog) && fs.readFileSync(outcomesLog, 'utf8').trim().split('\n').length >= 2)
    const outcomes = fs.readFileSync(outcomesLog, 'utf8').trim().split('\n').map((line) => JSON.parse(line))
    assert.equal(outcomes.find((o) => o.tag === 'subagent')?.result?.outcome?.outcome, 'cancelled')
    assert.equal(outcomes.find((o) => o.tag === 'workflow')?.result?.outcome?.outcome, 'cancelled')
  } finally {
    await server.shutdown()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('AUDIT-05 e2e serve(): accountChanged resets quotaWatch baseline and clears in-flight rateLimitsPending', async () => {
  const { LineTransport } = await import('../packages/acp-bridge/src/transport.js')
  const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'acp-audit05-e2e-')))
  const stateDir = path.join(tmp, 'state')
  fs.mkdirSync(stateDir, { recursive: true })
  const fakeBin = path.join(tmp, 'fake-agent-audit05.mjs')
  fs.writeFileSync(fakeBin, `#!${process.execPath}
import readline from 'node:readline'
const send = (m) => process.stdout.write(JSON.stringify(m) + '\\n')
const rl = readline.createInterface({ input: process.stdin })
rl.on('line', (line) => {
  if (!line.trim()) return
  const m = JSON.parse(line)
  if (m.method === 'initialize') return send({ jsonrpc: '2.0', id: m.id, result: { protocolVersion: 1, agentCapabilities: {}, authMethods: [] } })
  if (m.method === 'session/new') return send({ jsonrpc: '2.0', id: m.id, result: { sessionId: 'sess-a5' } })
  if (m.method === 'session/prompt') {
    send({ jsonrpc: '2.0', method: 'session/update', params: { sessionId: m.params.sessionId, update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'ok' } } } })
    return send({ jsonrpc: '2.0', id: m.id, result: { stopReason: 'end_turn' } })
  }
  if (m.id !== undefined) send({ jsonrpc: '2.0', id: m.id, result: {} })
})
`, { mode: 0o755 })

  let account = 'A'
  let releaseOldFetch = null
  let fetchCount = 0
  const adapter = {
    ...antigravity,
    spareHost: false,
    logout: async () => { account = 'B' },
    rateLimits: async () => {
      fetchCount += 1
      if (fetchCount === 1) return { limitId: 'acct', primary: { usedPercent: 42 } }
      if (fetchCount === 2) {
        // Slow in-flight request started under account A that resolves AFTER logout.
        await new Promise((resolve) => { releaseOldFetch = resolve })
        return { limitId: 'acct', primary: { usedPercent: 99 } }
      }
      // Account B happens to have the exact same percentage (42) as account A's old baseline.
      return { limitId: 'acct', primary: { usedPercent: 42 } }
    },
  }

  const toServer = new PassThrough(), toClient = new PassThrough(), notes = []
  const server = serve({
    input: toServer, output: toClient, adapter, log: () => {},
    env: { PATH: process.env.PATH, HOME: tmp, CODE_DESKTOP_AGENT_BINARY: fakeBin, CODE_DESKTOP_AGENT_VERSION: '1.5.21', CODE_DESKTOP_BRIDGE_STATE: stateDir },
  })
  const client = new LineTransport(toClient, toServer, { onRequest: async () => ({}), onNotification: (m, p) => notes.push({ m, p }), log: () => {} })
  client.start()
  const waitFor = async (check, ms = 10_000) => {
    const end = Date.now() + ms
    while (!check()) { if (Date.now() > end) throw new Error('timed out'); await new Promise((r) => setTimeout(r, 25)) }
  }
  try {
    await client.call('initialize', {}, 30000)
    // 1. Account A establishes quotaWatch.seen = 42.
    const first = await client.call('account/rateLimits/read', {}, 30000)
    assert.equal(first.rateLimits.primary.usedPercent, 42)

    // 2. Start a slow non-force read under Account A (occupies rateLimitsPending), then logout.
    const oldPending = client.call('account/rateLimits/read', {}, 30000)
    await waitFor(() => typeof releaseOldFetch === 'function')
    await client.call('account/logout', {}, 30000)

    // 3. Account B reads while oldPending is still in flight: must NOT reuse stale rateLimitsPending!
    const nextB = await client.call('account/rateLimits/read', {}, 30000)
    assert.equal(nextB.rateLimits.primary.usedPercent, 42)
    assert.equal(fetchCount, 3, 'new account bypassed stale rateLimitsPending')

    // 4. Release the stale Account A response (99%): must not pollute quotaWatch or trigger spurious update.
    releaseOldFetch()
    const oldResult = await oldPending
    assert.equal(oldResult.rateLimits.primary.usedPercent, 99)

    // 5. Reset again via logout and complete a turn without reading first: quotaWatch must NOT deduplicate against Account A's 42%.
    notes.length = 0
    await client.call('account/logout', {}, 30000)
    const { thread } = await client.call('thread/start', { cwd: tmp }, 30000)
    await client.call('turn/start', { threadId: thread.id, input: [{ type: 'text', text: 'hi', text_elements: [] }] }, 30000)
    await waitFor(() => notes.some((n) => n.m === 'account/rateLimits/updated' && n.p.rateLimits?.primary?.usedPercent === 42))
    assert.equal(notes.some((n) => n.m === 'account/rateLimits/updated' && n.p.rateLimits?.primary?.usedPercent === 99), false)
  } finally {
    await server.shutdown()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('antigravity ask_question elicitation folds q<n>_other into inline isOther without extra pages', async () => {
  const { LineTransport } = await import('../packages/acp-bridge/src/transport.js')
  const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'acp-agy-ask-')))
  const stateDir = path.join(tmp, 'state')
  fs.mkdirSync(stateDir, { recursive: true })
  const fakeBin = path.join(tmp, 'fake-agy-ask.mjs')
  fs.writeFileSync(fakeBin, `#!${process.execPath}
import readline from 'node:readline'
const send = (m) => process.stdout.write(JSON.stringify(m) + '\\n')
let reqId = 100
const pending = new Map()
const call = (method, params) => new Promise((resolve) => {
  const id = ++reqId
  pending.set(id, resolve)
  send({ jsonrpc: '2.0', id, method, params })
})
readline.createInterface({ input: process.stdin }).on('line', async (line) => {
  if (!line.trim()) return
  const m = JSON.parse(line)
  if (m.id != null && !m.method && pending.has(m.id)) {
    const fn = pending.get(m.id); pending.delete(m.id); fn(m.result); return
  }
  if (m.method === 'initialize') return send({ jsonrpc: '2.0', id: m.id, result: { protocolVersion: 1, agentCapabilities: {}, authMethods: [] } })
  if (m.method === 'session/new') return send({ jsonrpc: '2.0', id: m.id, result: { sessionId: 'sess-ask' } })
  if (m.method === 'session/prompt') {
    const sid = m.params.sessionId
    const prompt = (m.params.prompt || []).map((p) => p.text || '').join('')
    const singleSchema = {
      type: 'object',
      properties: {
        q1: {
          type: 'string',
          title: '改动要落在 OpenClaude Desktop 哪一代?',
          oneOf: [{ const: '1', title: 'v0.3' }, { const: '2', title: 'v0.2' }],
        },
        q1_other: {
          type: 'string',
          title: 'Other',
          description: 'Optional free-form answer to: 改动要落在 OpenClaude Desktop 哪一代?',
        },
      },
    }
    const multiSchema = {
      type: 'object',
      properties: {
        q1: {
          type: 'string',
          title: 'Pick one?',
          oneOf: [{ const: '1', title: 'Alpha' }, { const: '2', title: 'Beta' }],
        },
        q1_other: {
          type: 'string',
          title: 'Other',
          description: 'Optional free-form answer to: Pick one?',
        },
        q2: {
          type: 'array',
          title: 'Pick many?',
          items: { anyOf: [{ const: '1', title: 'X' }, { const: '2', title: 'Y' }] },
        },
        q2_other: {
          type: 'string',
          title: 'Other',
          description: 'Optional free-form answer to: Pick many?',
        },
      },
    }
    const answer = await call('elicitation/create', prompt === 'multi'
      ? { sessionId: sid, toolCallId: 'call-multi', mode: 'form', message: 'The agent has 2 questions.', requestedSchema: multiSchema }
      : { sessionId: sid, toolCallId: 'call-single', mode: 'form', message: 'The agent has a question.', requestedSchema: singleSchema })
    send({ jsonrpc: '2.0', method: 'session/update', params: { sessionId: sid, update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: JSON.stringify(answer) } } } })
    return send({ jsonrpc: '2.0', id: m.id, result: { stopReason: 'end_turn' } })
  }
  if (m.id !== undefined) send({ jsonrpc: '2.0', id: m.id, result: {} })
})
`, { mode: 0o755 })

  const requests = []
  let responder = () => ({})
  const toServer = new PassThrough(), toClient = new PassThrough(), notes = []
  const server = serve({
    input: toServer, output: toClient, adapter: { ...antigravity, spareHost: false }, log: () => {},
    env: { PATH: process.env.PATH, HOME: tmp, CODE_DESKTOP_AGENT_BINARY: fakeBin, CODE_DESKTOP_AGENT_VERSION: '1.5.23', CODE_DESKTOP_BRIDGE_STATE: stateDir },
  })
  const client = new LineTransport(toClient, toServer, {
    onRequest: async (method, params) => {
      requests.push({ method, params })
      return responder(method, params)
    },
    onNotification: (m, p) => notes.push({ m, p }),
    log: () => {},
  })
  client.start()
  const runTurn = async (threadId, text) => {
    const startIdx = notes.length
    const { turn } = await client.call('turn/start', { threadId, input: [{ type: 'text', text, text_elements: [] }] }, 30000)
    const end = Date.now() + 10_000
    while (!notes.slice(startIdx).some((n) => n.m === 'turn/completed' && n.p.turn.id === turn.id)) {
      if (Date.now() > end) throw new Error('turn timed out')
      await new Promise((r) => setTimeout(r, 20))
    }
    return notes.slice(startIdx).filter((n) => n.m === 'item/agentMessage/delta').map((n) => n.p.delta).join('')
  }
  try {
    await client.call('initialize', {}, 30000)
    const { thread } = await client.call('thread/start', { cwd: tmp }, 30000)

    // 1. Single question answered by selecting an option -> 1 question card (no extra Optional free-form page).
    responder = (method, params) => (method === 'item/tool/requestUserInput'
      ? { answers: { [params.questions[0].id]: { answers: ['v0.3'] } } }
      : {})
    const replyOption = JSON.parse(await runTurn(thread.id, 'single-option'))
    const req1 = requests.at(-1)
    assert.equal(req1.method, 'item/tool/requestUserInput')
    assert.equal(req1.params.questions.length, 1, 'single question must not split into 2 pages')
    assert.equal(req1.params.questions[0].id, 'q1')
    assert.equal(req1.params.questions[0].question, '改动要落在 OpenClaude Desktop 哪一代?')
    assert.equal(req1.params.questions[0].header, '')
    assert.equal(req1.params.questions[0].isOther, true)
    assert.equal(req1.params.questions[0].multiSelect, false)
    assert.deepEqual(req1.params.questions[0].options, [{ label: 'v0.3', description: '' }, { label: 'v0.2', description: '' }])
    assert.deepEqual(replyOption, { action: 'accept', content: { q1: '1' } })

    // 2. Single question answered via inline "Other" free text -> maps back to q1_other.
    responder = (method, params) => (method === 'item/tool/requestUserInput'
      ? { answers: { [params.questions[0].id]: { answers: ['都改'] } } }
      : {})
    const replyOther = JSON.parse(await runTurn(thread.id, 'single-other'))
    assert.deepEqual(replyOther, { action: 'accept', content: { q1_other: '都改' } })

    // 3. Two questions (single + multi) -> 2 pages (not 4), both with inline isOther.
    responder = (method, params) => (method === 'item/tool/requestUserInput'
      ? {
        answers: {
          [params.questions[0].id]: { answers: ['Beta'] },
          [params.questions[1].id]: { answers: ['X', 'extra'] },
        },
      }
      : {})
    const replyMulti = JSON.parse(await runTurn(thread.id, 'multi'))
    const req3 = requests.at(-1)
    assert.equal(req3.method, 'item/tool/requestUserInput')
    assert.equal(req3.params.questions.length, 2, 'two questions must not split into 4 pages')
    assert.deepEqual(req3.params.questions.map((q) => ({ id: q.id, question: q.question, header: q.header, isOther: q.isOther, multiSelect: q.multiSelect })), [
      { id: 'q1', question: 'Pick one?', header: '', isOther: true, multiSelect: false },
      { id: 'q2', question: 'Pick many?', header: '', isOther: true, multiSelect: true },
    ])
    assert.deepEqual(replyMulti, { action: 'accept', content: { q1: '2', q2: ['1'], q2_other: 'extra' } })
  } finally {
    await server.shutdown()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('multi-step delegateUsage separates cumulative total from last-step context fill and re-announces settled delegates on resume', async () => {
  const { LineTransport } = await import('../packages/acp-bridge/src/transport.js')
  const { DatabaseSync } = await import('node:sqlite')
  const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'agy-del-usage-')))
  const stateDir = path.join(tmp, 'state')
  const convDir = path.join(tmp, '.gemini', 'antigravity-cli', 'conversations')
  fs.mkdirSync(convDir, { recursive: true })
  const childId = 'd1e2f3a4-2222-4333-8444-aaaa99998888'
  const varint = (n) => { const out = []; do { let b = n % 128; n = Math.floor(n / 128); if (n) b |= 128; out.push(b) } while (n); return Buffer.from(out) }
  const pb = (pairs) => Buffer.concat(pairs.map(([f, v]) => typeof v === 'number' ? Buffer.concat([varint(f * 8), varint(v)])
    : (() => { const body = Array.isArray(v) ? pb(v) : Buffer.from(v); return Buffer.concat([varint(f * 8 + 2), varint(body.length), body]) })()))
  const t0 = Math.floor(Date.now() / 1000) - 30
  // Step 1: 400 uncached + 100 cached = 500 input, 50 output -> 550 step tokens
  const step1 = pb([[1, [[1, t0]]], [8, [[1, t0 + 3]]], [9, [[2, 400], [3, 50], [5, 100]]]])
  // Step 2: 200 uncached + 500 cached = 700 input, 80 output -> 780 step tokens (cumulative total = 1330, last = 780)
  const step2 = pb([[1, [[1, t0 + 5]]], [8, [[1, t0 + 9]]], [9, [[2, 200], [3, 80], [5, 500]]]])
  const genBlob = pb([[3, [[28, 'gemini-4-neon-xhigh']]]])

  const dChild = new DatabaseSync(path.join(convDir, `${childId}.db`))
  dChild.exec('CREATE TABLE steps (idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, metadata BLOB, step_payload BLOB); CREATE TABLE gen_metadata (idx INTEGER PRIMARY KEY, data BLOB)')
  dChild.prepare('INSERT INTO gen_metadata (idx, data) VALUES (0, ?)').run(genBlob)
  dChild.prepare('INSERT INTO steps (idx, step_type, status, metadata) VALUES (0, 15, 3, ?), (1, 132, 3, NULL), (2, 15, 3, ?)').run(step1, step2)
  dChild.close()

  const unit = antigravity.delegateUsage({ env: { HOME: tmp } }, childId)
  assert.deepEqual(unit.total, { inputTokens: 1200, cachedInputTokens: 600, outputTokens: 130, reasoningOutputTokens: 0 })
  assert.deepEqual(unit.last, { inputTokens: 700, cachedInputTokens: 500, outputTokens: 80, reasoningOutputTokens: 0 })
  assert.equal(unit.contextUsed, 780)
  assert.equal(unit.contextWindow, 1048576)

  const fakeBin = path.join(tmp, 'agy')
  fs.writeFileSync(fakeBin, `#!/usr/bin/env node
import readline from 'node:readline'
const send = (o) => process.stdout.write(JSON.stringify(o) + '\\n')
const update = (sid, u) => send({ jsonrpc: '2.0', method: 'session/update', params: { sessionId: sid, update: u } })
const CHILD = ${JSON.stringify(childId)}
readline.createInterface({ input: process.stdin }).on('line', (line) => {
  if (!line.trim()) return
  const m = JSON.parse(line)
  if (m.method === 'initialize') return send({ jsonrpc: '2.0', id: m.id, result: { protocolVersion: 1, agentCapabilities: { loadSession: true, sessionCapabilities: { list: {} } }, authMethods: [] } })
  if (m.method === 'session/new') return send({ jsonrpc: '2.0', id: m.id, result: { sessionId: 'sess-del-usage' } })
  if (m.method !== 'session/prompt') return m.id != null && send({ jsonrpc: '2.0', id: m.id, result: {} })
  update('sess-del-usage', { sessionUpdate: 'tool_call', toolCallId: 'call_sub', name: 'invoke_subagent', status: 'in_progress', kind: 'other', title: 'Run invoke_subagent', rawInput: { Role: 'Worker', Prompt: 'Port' } })
  update('sess-del-usage', { sessionUpdate: 'tool_call_update', toolCallId: 'call_sub', status: 'completed', content: [{ type: 'content', content: { type: 'text', text: '"conversationId": "' + CHILD + '"' } }] })
  send({ jsonrpc: '2.0', id: m.id, result: { stopReason: 'end_turn' } })
})
`, { mode: 0o755 })

  const toServer = new PassThrough(), toClient = new PassThrough(), notes = []
  const server = serve({
    input: toServer, output: toClient, adapter: antigravity, log: () => {},
    env: { PATH: process.env.PATH, HOME: tmp, CODE_DESKTOP_AGENT_BINARY: fakeBin, CODE_DESKTOP_AGENT_VERSION: '1.5.21', CODE_DESKTOP_BRIDGE_STATE: stateDir },
  })
  const client = new LineTransport(toClient, toServer, { onRequest: async () => ({}), onNotification: (m, p) => notes.push({ m, p }), log: () => {} })
  client.start()
  const waitFor = async (check, ms = 8000) => {
    const end = Date.now() + ms
    while (!check()) { if (Date.now() > end) throw new Error('timed out'); await new Promise((r) => setTimeout(r, 25)) }
  }
  try {
    await client.call('initialize', {}, 30000)
    const { thread } = await client.call('thread/start', { cwd: tmp }, 30000)
    await client.call('turn/start', { threadId: thread.id, input: [{ type: 'text', text: 'go', text_elements: [] }] }, 30000)
    await waitFor(() => notes.some((n) => n.m === 'thread/tokenUsage/updated' && n.p.threadId === childId))
    const firstUsage = notes.findLast((n) => n.m === 'thread/tokenUsage/updated' && n.p.threadId === childId)
    assert.equal(firstUsage.p.tokenUsage.total.totalTokens, 1330, 'cumulative total spans all steps')
    assert.equal(firstUsage.p.tokenUsage.last.totalTokens, 780, 'last reflects latest step context fill, never cumulative sum')
    assert.equal(firstUsage.p.tokenUsage.modelContextWindow, 1048576)

    // Settled delegate still re-announces usage on parent thread/resume so opening its transcript shows the context ring.
    const mark = notes.length
    await client.call('thread/resume', { threadId: thread.id, cwd: tmp }, 30000)
    await waitFor(() => notes.slice(mark).some((n) => n.m === 'thread/tokenUsage/updated' && n.p.threadId === childId))
    const resumedUsage = notes.slice(mark).findLast((n) => n.m === 'thread/tokenUsage/updated' && n.p.threadId === childId)
    assert.equal(resumedUsage.p.tokenUsage.total.totalTokens, 1330)
    assert.equal(resumedUsage.p.tokenUsage.last.totalTokens, 780)
    assert.equal(resumedUsage.p.tokenUsage.modelContextWindow, 1048576)
  } finally {
    await server.shutdown()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})


test('live workflow child waiting > SUBAGENT_QUIET_MS on CHECKPOINT, slow thinking, tool error, or retriable error never flaps Failed -> Running, while executor_metadata / settled / staleMs still resolve failures', async () => {
  const {
    antigravitySubagentState,
    antigravityAgentFacts,
    antigravityWorkflowRun,
  } = await import('../packages/acp-bridge/src/agents/antigravity.js')
  const { DatabaseSync } = await import('node:sqlite')
  const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'agy-wf-no-flap-')))
  const dir = path.join(tmp, '.gemini', 'antigravity-cli', 'conversations')
  fs.mkdirSync(dir, { recursive: true })
  const env = { HOME: tmp }
  const ctx = { env }

  const varint = (n) => {
    const out = []
    let v = n
    do {
      let b = v % 128
      v = Math.floor(v / 128)
      if (v) b |= 128
      out.push(b)
    } while (v)
    return Buffer.from(out)
  }
  const pb = (pairs) => Buffer.concat(pairs.map(([f, v]) => typeof v === 'number'
    ? Buffer.concat([varint(f * 8), varint(v)])
    : (() => {
        const body = Array.isArray(v) ? pb(v) : Buffer.from(v)
        return Buffer.concat([varint(f * 8 + 2), varint(body.length), body])
      })()))
  const callPayload = (id, name) => pb([[5, [[4, [[1, id], [2, name], [3, '{}']]]]]])
  const wfPayload = (callId, statusText, agents) => pb([
    [5, [[4, [[1, callId], [2, 'run_workflow']]]]],
    [140, [[2, [[3, [
      [5, statusText],
      [10, [[1, '### Stage 1: Parallel Subsystem Audits']]],
      [10, agents.map((a) => [4, [[1, a.id], [2, a.label], [3, a.type ?? 'Running · research']]])],
    ]]]]]],
  ])

  const setMtime = (file, ms) => {
    const sec = ms / 1000
    fs.utimesSync(file, sec, sec)
  }

  try {
    const now = Date.now()
    const quiet5mAgo = now - 300_000 // 5m > SUBAGENT_QUIET_MS (180s), matching 4m32s live CHECKPOINT repro

    // 1. Live repro of 5038c465: child ends step 95 (read_file DONE), waits 4m32s+ for auto-compaction CHECKPOINT (23)
    // and slow gemini-4-carbon-high PLANNER_RESPONSE (15) while parent run_workflow step is STEP_STATUS_RUNNING (2).
    const parentId = 'a01a1fe9-879e-4892-8179-ad2493d6f5b8'
    const auditorId = '5038c465-416a-44d1-9fbb-74f784bde964'
    const siblingCancelledId = 'be681510-7035-41a5-9e38-b5641f40bbea'

    const parentDbFile = path.join(dir, `${parentId}.db`)
    let pdb = new DatabaseSync(parentDbFile)
    pdb.exec('CREATE TABLE steps (idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, error_details BLOB, step_payload BLOB)')
    pdb.prepare('INSERT INTO steps VALUES (340, 132, 2, NULL, ?)').run(wfPayload('call_wf_live', 'Running', [
      { id: auditorId, label: 'Tool Output & Preview Payload Auditor', type: 'Running · research' },
      { id: siblingCancelledId, label: 'Cancelled Sibling', type: 'self' },
    ]))
    pdb.close()

    const auditorFile = path.join(dir, `${auditorId}.db`)
    let cdb = new DatabaseSync(auditorFile)
    cdb.exec('CREATE TABLE steps (idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, metadata BLOB, step_payload BLOB); CREATE TABLE executor_metadata (idx INTEGER PRIMARY KEY, data BLOB)')
    cdb.prepare('INSERT INTO steps (idx, step_type, status, step_payload) VALUES (0, 14, 3, NULL), (95, 132, 3, ?)').run(callPayload('c95', 'read_file'))
    cdb.close()
    setMtime(auditorFile, quiet5mAgo)

    // Sibling cancelled mid-workflow by Python asyncio.gather: last step is DONE tool call, but executor_metadata has f1=2 (cancelled), f3=25.
    const siblingFile = path.join(dir, `${siblingCancelledId}.db`)
    let sdb = new DatabaseSync(siblingFile)
    sdb.exec('CREATE TABLE steps (idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, metadata BLOB, step_payload BLOB); CREATE TABLE executor_metadata (idx INTEGER PRIMARY KEY, data BLOB)')
    sdb.prepare('INSERT INTO steps (idx, step_type, status, step_payload) VALUES (0, 14, 3, NULL), (25, 132, 3, ?)').run(callPayload('c25', 'run_command'))
    sdb.prepare('INSERT INTO executor_metadata VALUES (0, ?)').run(pb([[1, 2], [2, 6], [3, 25]]))
    sdb.close()

    // Direct facts check at +5m quiet: auditor stays 'running' (NEVER 'interrupted'); cancelled sibling is immediately 'interrupted'.
    assert.equal(antigravityAgentFacts(env, auditorId, { now, workflow: true })?.state, 'running', 'live workflow child waiting 5m before CHECKPOINT stays running')
    assert.equal(antigravitySubagentState(env, auditorId, { now, workflow: true }), 'running')
    assert.equal(antigravityAgentFacts(env, siblingCancelledId, { now, workflow: true })?.state, 'interrupted', 'executor_metadata f1=2 immediately marks cancelled workflow child interrupted')

    // Poll via workflowTasks + workflowFromTask (exact server.js live polling path).
    const baseCall = { toolCallId: 'call_wf_live', _meta: { toolName: 'run_workflow' }, rawInput: { Description: 'Audit lossless token-saving opportunities' } }
    let run = antigravityWorkflowRun(baseCall, null, { time: quiet5mAgo - 10_000 })
    let tasks = await antigravity.workflowTasks(ctx, null, parentId)
    run = antigravity.workflowFromTask(run, tasks, { time: now })
    const agAfter95 = run.workflowProgress.find((e) => e.id === auditorId)
    const sibState = run.workflowProgress.find((e) => e.id === siblingCancelledId)
    assert.equal(agAfter95.state, 'progress', 'workflow card keeps quiet live auditor in progress, never error/Failed')
    assert.equal(sibState.state, 'error', 'cancelled sibling immediately shows error')
    assert.equal(sibState.error, 'Stopped before completion')

    // Step 96 (STEP_CHECKPOINT = 23, status = 3) arrives and then model thinks ANOTHER 5 minutes before step 97!
    cdb = new DatabaseSync(auditorFile)
    cdb.prepare('INSERT INTO steps (idx, step_type, status, step_payload) VALUES (96, 23, 3, NULL)').run()
    cdb.close()
    setMtime(auditorFile, quiet5mAgo)
    assert.equal(antigravityAgentFacts(env, auditorId, { now, workflow: true })?.state, 'running', 'live workflow child waiting 5m after STEP_CHECKPOINT stays running')
    tasks = await antigravity.workflowTasks(ctx, null, parentId)
    run = antigravity.workflowFromTask(run, tasks, { time: now + 1000 })
    assert.equal(run.workflowProgress.find((e) => e.id === auditorId).state, 'progress', 'still progress after quiet STEP_CHECKPOINT')

    // Step 97 (intermediate STEP_PLANNER_RESPONSE = 15, status = 3) arrives and waits > 5m (e.g. awaiting async wakeup).
    cdb = new DatabaseSync(auditorFile)
    cdb.prepare('INSERT INTO steps (idx, step_type, status, step_payload) VALUES (97, 15, 3, NULL)').run()
    cdb.prepare('INSERT INTO executor_metadata VALUES (0, ?)').run(pb([[1, 4], [2, 10], [3, 97]])) // f1=4 normal reply yield, non-terminal for workflow
    cdb.close()
    setMtime(auditorFile, quiet5mAgo)
    assert.equal(antigravityAgentFacts(env, auditorId, { now, workflow: true })?.state, 'running', 'live workflow child after intermediate PLANNER_RESPONSE stays running past SUBAGENT_QUIET_MS')

    // Step 98 (`finish` tool call) completes the auditor in its own DB. While the parent workflow step still lists it as
    // "Running · research", the runner has not collected its result yet, so it stays in progress (activeTools=0) until
    // agy drops the "Running · " prefix in the parent workflow step.
    cdb = new DatabaseSync(auditorFile)
    cdb.prepare('INSERT INTO steps (idx, step_type, status, step_payload) VALUES (98, 132, 3, ?)').run(callPayload('c98', 'finish'))
    cdb.prepare('INSERT INTO executor_metadata VALUES (1, ?)').run(pb([[1, 8], [2, 1], [3, 98]]))
    cdb.close()
    tasks = await antigravity.workflowTasks(ctx, null, parentId)
    run = antigravity.workflowFromTask(run, tasks, { time: now + 2000 })
    assert.equal(run.workflowProgress.find((e) => e.id === auditorId).state, 'progress', 'stays in progress while parent workflow step still marks agent Running · research')
    assert.equal(run.workflowProgress.find((e) => e.id === auditorId).activeTools, 0, 'clears activeTools once child DB finishes so UI can flag Stalled if runner hangs')

    // Once agy collects the finish result and drops "Running · " from the agent entry, it transitions cleanly to done.
    pdb = new DatabaseSync(parentDbFile)
    pdb.prepare('UPDATE steps SET step_payload = ? WHERE idx = 340').run(wfPayload('call_wf_live', 'Running', [
      { id: auditorId, label: 'Tool Output & Preview Payload Auditor', type: 'research' },
      { id: siblingCancelledId, label: 'Cancelled Sibling', type: 'self' },
    ]))
    pdb.close()
    setMtime(parentDbFile, now + 2500)
    tasks = await antigravity.workflowTasks(ctx, null, parentId)
    run = antigravity.workflowFromTask(run, tasks, { time: now + 2500 })
    assert.equal(run.workflowProgress.find((e) => e.id === auditorId).state, 'done', 'transitions cleanly from progress -> done once runner drops Running prefix')

    // Late background-task notification after `finish` wakes the finished conversation for a stray normal reply (code=4):
    // must STAY 'completed' / 'done' and never regress to 'running' -> 'Stalled Xm'.
    cdb = new DatabaseSync(auditorFile)
    cdb.prepare('INSERT INTO steps (idx, step_type, status, step_payload) VALUES (99, 101, 3, NULL)').run()
    cdb.prepare('INSERT INTO steps (idx, step_type, status, step_payload) VALUES (100, 15, 3, NULL)').run()
    cdb.prepare('INSERT INTO executor_metadata VALUES (2, ?)').run(pb([[1, 4], [2, 1], [3, 100]]))
    cdb.close()
    setMtime(auditorFile, quiet5mAgo)
    assert.equal(antigravityAgentFacts(env, auditorId, { now, workflow: true })?.state, 'completed', 'post-finish stray reply keeps workflow agent completed instead of reverting to running/stalled')
    tasks = await antigravity.workflowTasks(ctx, null, parentId)
    run = antigravity.workflowFromTask(run, tasks, { time: now + 3000 })
    assert.equal(run.workflowProgress.find((e) => e.id === auditorId).state, 'done', 'workflowProgress keeps finished agent done after post-finish notification')

    // 2. Transient tool error (132, 7), transient planner error (15, 7), and retriable STEP_ERROR (17, 3) past SUBAGENT_QUIET_MS:
    // stay 'running' while workflow is live, and resolve to 'interrupted' / 'errored' when settled, staleMs-expired, or terminal.
    const makeQuietChild = (id, stepRows, emPayload = null) => {
      const f = path.join(dir, `${id}.db`)
      const d = new DatabaseSync(f)
      d.exec('CREATE TABLE steps (idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, step_payload BLOB); CREATE TABLE executor_metadata (idx INTEGER PRIMARY KEY, data BLOB)')
      stepRows.forEach(([idx, stype, status, pay]) => d.prepare('INSERT INTO steps VALUES (?, ?, ?, ?)').run(idx, stype, status, pay ?? null))
      if (emPayload) d.prepare('INSERT INTO executor_metadata VALUES (0, ?)').run(emPayload)
      d.close()
      setMtime(f, quiet5mAgo)
    }

    const toolErrId = '11111111-2222-4333-8444-555555555551'
    makeQuietChild(toolErrId, [
      [0, 14, 3, null],
      [127, 132, 7, callPayload('c127', 'manage_task')],
    ])
    assert.equal(antigravityAgentFacts(env, toolErrId, { now, workflow: true })?.state, 'running', 'failed tool call (132,7) stays running while live even past SUBAGENT_QUIET_MS')
    assert.equal(antigravityAgentFacts(env, toolErrId, { now, workflow: true, settled: true })?.state, 'interrupted', 'settled workflow child ending on failed tool call without finish settles interrupted')
    assert.equal(antigravityAgentFacts(env, toolErrId, { now, workflow: true, staleMs: 60_000 })?.state, 'interrupted', 'orphaned workflow child ending on failed tool call settles interrupted past staleMs')

    const retryErrId = '11111111-2222-4333-8444-555555555552'
    makeQuietChild(retryErrId, [
      [0, 14, 3, null],
      [52, 17, 3, pb([[24, [[3, [[1, 'Model produced invalid output.']]], [4, 1]]]])],
    ])
    assert.equal(antigravityAgentFacts(env, retryErrId, { now, workflow: true })?.state, 'running', 'retriable STEP_ERROR stays running while live past SUBAGENT_QUIET_MS')
    assert.equal(antigravityAgentFacts(env, retryErrId, { now, workflow: true, settled: true })?.state, 'errored', 'settled retriable STEP_ERROR resolves to errored')
    assert.equal(antigravityAgentFacts(env, retryErrId, { now, workflow: true, staleMs: 60_000 })?.state, 'errored', 'orphaned retriable STEP_ERROR past staleMs resolves to errored')

    const streamErrId = '11111111-2222-4333-8444-555555555553'
    makeQuietChild(streamErrId, [
      [0, 14, 3, null],
      [60, 15, 7, null],
    ])
    assert.equal(antigravityAgentFacts(env, streamErrId, { now, workflow: true })?.state, 'running', 'transient (15,7) planner error stays running while live')
    assert.equal(antigravityAgentFacts(env, streamErrId, { now, workflow: true, settled: true })?.state, 'errored', 'settled (15,7) planner error resolves to errored')

    const fatalErrId = '11111111-2222-4333-8444-555555555554'
    makeQuietChild(
      fatalErrId,
      [
        [0, 14, 3, null],
        [18, 17, 3, pb([[24, [[3, [[1, 'Agent execution terminated due to error.'], [2, 'API error (attempt 5): 503']]], [5, 1]]]])],
      ],
      pb([[1, 1], [2, 7], [3, 17]]),
    )
    assert.equal(antigravityAgentFacts(env, fatalErrId, { now, workflow: true })?.state, 'errored', 'terminal STEP_ERROR immediately resolves to errored even while parent workflow is running')

    // 3. Parent run_workflow step transitions to terminal status (6 = CANCELLED) in root DB before server.js passes settled: true:
    // workflowTasks automatically treats that workflow's agents as settled.
    const unsettledCancelChild = '11111111-2222-4333-8444-555555555555'
    const cancelChildFile = path.join(dir, `${unsettledCancelChild}.db`)
    const dCancel = new DatabaseSync(cancelChildFile)
    dCancel.exec('CREATE TABLE steps (idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, step_payload BLOB)')
    dCancel.prepare('INSERT INTO steps VALUES (0, 14, 3, NULL), (5, 132, 3, ?)').run(callPayload('c5', 'read_file'))
    dCancel.close()

    pdb = new DatabaseSync(parentDbFile)
    pdb.prepare('INSERT INTO steps VALUES (341, 132, 6, NULL, ?)').run(wfPayload('call_wf_cancelled', 'Canceled', [
      { id: unsettledCancelChild, label: 'Interrupted Worker', type: 'research' },
    ]))
    pdb.close()

    const cancelTasks = await antigravity.workflowTasks(ctx, null, parentId)
    assert.equal(cancelTasks.facts(unsettledCancelChild)?.state, 'interrupted', 'workflowTasks marks child of non-running root workflow step settled')
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('antigravity /compact while background run_workflow runs: detaches on finished STEP_CHECKPOINT without prematurely detaching mid-turn auto-compaction', async () => {
  const { DatabaseSync } = await import('node:sqlite')
  const { antigravityBackgroundState } = await import('../packages/acp-bridge/src/agents/antigravity.js')
  const { LineTransport } = await import('../packages/acp-bridge/src/transport.js')
  const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'agy-compact-bg-')))
  const convDir = path.join(tmp, '.gemini', 'antigravity-cli', 'conversations')
  fs.mkdirSync(convDir, { recursive: true })
  const env = { ...process.env, HOME: tmp }
  const ctx = { env }

  // Helper to encode protobuf fields for step_payload (`run_workflow` tool call)
  const varint = (n) => {
    const out = []
    let v = BigInt(n)
    while (v >= 0x80n) { out.push(Number((v & 0x7fn) | 0x80n)); v >>= 7n }
    out.push(Number(v))
    return Buffer.from(out)
  }
  const pbBytes = (field, buf) => {
    const b = Buffer.isBuffer(buf) ? buf : Buffer.from(String(buf), 'utf8')
    return Buffer.concat([varint((field << 3) | 2), varint(b.length), b])
  }
  const wfPayload = (callId) => pbBytes(5, pbBytes(4, Buffer.concat([pbBytes(1, callId), pbBytes(2, 'run_workflow')])))

  try {
    // 1. Unit checks: checkpointDone vs idle + normal auto-compaction guard + watermark guard.
    const unitId = '33333333-4444-4555-8666-777777777771'
    const unitDbFile = path.join(convDir, `${unitId}.db`)
    let db = new DatabaseSync(unitDbFile)
    db.exec('CREATE TABLE steps (idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, step_payload BLOB, metadata BLOB)')
    db.prepare('INSERT INTO steps VALUES (1, 132, 2, ?, NULL), (2, 15, 3, NULL, NULL), (3, 14, 3, NULL, NULL), (4, 23, 2, NULL, NULL)').run(wfPayload('wf-unit-1'))
    db.close()

    const runningCkState = antigravityBackgroundState(env, unitId)
    assert.deepEqual(runningCkState, { idle: false, running: 1, runningCommands: 0, runningWorkflows: 1, runningSchedules: 0 }, 'enumerable shape stays unchanged')
    assert.equal(runningCkState.checkpointDone, false, 'STEP_CHECKPOINT status=2 (running) is not checkpointDone')

    const baseThread = {
      id: unitId,
      agyEnv: env,
      agyIdleBaseIdx: 2,
      detachedWorkflows: new Map([['wf-unit-1', { toolCallId: 'wf-unit-1' }]]),
      compaction: { itemId: 'compaction-1', text: '' },
    }
    assert.equal(antigravity.backgroundIdle(ctx, baseThread), null, '/compact must not detach while STEP_CHECKPOINT is still running')

    // Mark STEP_CHECKPOINT done (status = 3)
    db = new DatabaseSync(unitDbFile)
    db.prepare('UPDATE steps SET status = 3 WHERE idx = 4').run()
    db.close()

    const doneCkState = antigravityBackgroundState(env, unitId)
    assert.equal(doneCkState.idle, false, 'idle stays false on STEP_CHECKPOINT so normal turns never detach on auto-compaction')
    assert.equal(doneCkState.checkpointDone, true, 'checkpointDone is true on STEP_CHECKPOINT status=3')

    // Normal turn (compaction: null) hitting auto-compaction mid-turn must NOT detach!
    assert.equal(
      antigravity.backgroundIdle(ctx, { ...baseThread, compaction: null }),
      null,
      'normal turn hitting mid-turn auto-compaction STEP_CHECKPOINT must NOT detach before STEP_PLANNER_RESPONSE',
    )
    // Stale checkpoint (lastIdx <= agyIdleBaseIdx) must NOT detach!
    assert.equal(
      antigravity.backgroundIdle(ctx, { ...baseThread, agyIdleBaseIdx: 4 }),
      null,
      'stale STEP_CHECKPOINT at or before agyIdleBaseIdx must NOT detach',
    )
    // Active /compact turn with advanced STEP_CHECKPOINT + running workflow DOES detach!
    assert.deepEqual(
      antigravity.backgroundIdle(ctx, baseThread),
      { calls: [] },
      '/compact with advanced finished STEP_CHECKPOINT and running workflow detaches cleanly',
    )
    // Suppressed-after-cancel compaction prompt also clears once STEP_CHECKPOINT finishes!
    assert.deepEqual(
      antigravity.backgroundIdle(ctx, { ...baseThread, compaction: null, prompt: null, detachedPrompt: { suppressedAfterCancel: true, compaction: true } }),
      { calls: [] },
      'suppressedAfterCancel compaction prompt clears once STEP_CHECKPOINT finishes',
    )

    // 2. End-to-end ACP bridge test: detached run_workflow + /compact + follow-up turn + Esc interrupt during/after checkpoint.
    const sid = '33333333-4444-4555-8666-777777777772'
    const dbFile = path.join(convDir, `${sid}.db`)
    db = new DatabaseSync(dbFile)
    db.exec('CREATE TABLE steps (idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, step_payload BLOB, metadata BLOB)')
    db.close()

    const finishCkFlag = path.join(tmp, 'finish-ck')
    const finishCk2Flag = path.join(tmp, 'finish-ck2')
    const cancelLog = path.join(tmp, 'cancels.jsonl')
    const wfPayloadHex = wfPayload('wf-live-1').toString('hex')
    const fakeAgy = path.join(tmp, 'fake-agy-compact-bg.mjs')
    fs.writeFileSync(fakeAgy, `#!/usr/bin/env node
import fs from 'node:fs'
import readline from 'node:readline'
import { DatabaseSync } from 'node:sqlite'

const dbFile = ${JSON.stringify(dbFile)}
const sid = ${JSON.stringify(sid)}
const finishCkFlag = ${JSON.stringify(finishCkFlag)}
const finishCk2Flag = ${JSON.stringify(finishCk2Flag)}
const cancelLog = ${JSON.stringify(cancelLog)}
const wfPayload = Buffer.from(${JSON.stringify(wfPayloadHex)}, 'hex')
const send = (msg) => process.stdout.write(JSON.stringify(msg) + '\\n')

let openPromptId = null
let stepIdx = 0
let ck1Idx = 0
let ck2Idx = 0
let compactCount = 0

function withDb(fn) {
  const d = new DatabaseSync(dbFile)
  try { return fn(d) } finally { d.close() }
}

const poll = setInterval(() => {
  if (ck1Idx && fs.existsSync(finishCkFlag)) {
    fs.unlinkSync(finishCkFlag)
    withDb((d) => { d.prepare('UPDATE steps SET status = 3 WHERE idx = ?').run(ck1Idx) })
    send({ jsonrpc: '2.0', method: 'session/update', params: { sessionId: sid, update: { sessionUpdate: 'usage_update', used: 22000, size: 1048576 } } })
    ck1Idx = 0
  }
  if (ck2Idx && fs.existsSync(finishCk2Flag)) {
    fs.unlinkSync(finishCk2Flag)
    withDb((d) => { d.prepare('UPDATE steps SET status = 3 WHERE idx = ?').run(ck2Idx) })
    ck2Idx = 0
  }
}, 20)
poll.unref?.()

readline.createInterface({ input: process.stdin }).on('line', (line) => {
  if (!line.trim()) return
  const msg = JSON.parse(line)
  if (msg.method === 'initialize') return send({ jsonrpc: '2.0', id: msg.id, result: { protocolVersion: 1, agentCapabilities: { loadSession: true }, authMethods: [] } })
  if (msg.method === 'session/new') return send({ jsonrpc: '2.0', id: msg.id, result: { sessionId: sid } })
  if (msg.method === 'session/cancel') {
    fs.appendFileSync(cancelLog, JSON.stringify({ at: Date.now() }) + '\\n')
    return
  }
  if (msg.method === 'session/prompt') {
    if (openPromptId !== null) {
      const prev = openPromptId
      openPromptId = null
      send({ jsonrpc: '2.0', id: prev, result: { stopReason: 'end_turn' } })
    }
    openPromptId = msg.id
    const text = (msg.params?.prompt ?? []).map((p) => p.text ?? '').join('')
    if (text.startsWith('/compact')) {
      compactCount += 1
      withDb((d) => {
        d.prepare('INSERT INTO steps VALUES (?, 14, 3, NULL, NULL)').run(++stepIdx)
        const idx = ++stepIdx
        d.prepare('INSERT INTO steps VALUES (?, 23, 2, NULL, NULL)').run(idx)
        if (compactCount === 1) ck1Idx = idx
        else ck2Idx = idx
      })
      // Keep openPromptId open because wf-live-1 is still running!
      return
    }
    if (text === 'start workflow') {
      withDb((d) => {
        d.prepare('INSERT INTO steps VALUES (?, 14, 3, NULL, NULL)').run(++stepIdx)
        d.prepare('INSERT INTO steps VALUES (?, 132, 2, ?, NULL)').run(++stepIdx, wfPayload)
        d.prepare('INSERT INTO steps VALUES (?, 15, 3, NULL, NULL)').run(++stepIdx)
      })
      send({ jsonrpc: '2.0', method: 'session/update', params: { sessionId: sid, update: { sessionUpdate: 'usage_update', used: 500000, size: 1048576 } } })
      send({
        jsonrpc: '2.0', method: 'session/update',
        params: {
          sessionId: sid,
          update: {
            sessionUpdate: 'tool_call',
            toolCallId: 'wf-live-1',
            _meta: { toolName: 'run_workflow' },
            title: 'Run run_workflow',
            kind: 'other',
            status: 'in_progress',
            rawInput: { Description: 'Background Audit', Script: 'phase("Audit")\\n' },
          },
        },
      })
      send({ jsonrpc: '2.0', method: 'session/update', params: { sessionId: sid, update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'Workflow started in background.' } } } })
      return
    }
    // Follow-up message while workflow still runs
    withDb((d) => {
      d.prepare('INSERT INTO steps VALUES (?, 14, 3, NULL, NULL)').run(++stepIdx)
      d.prepare('INSERT INTO steps VALUES (?, 15, 3, NULL, NULL)').run(++stepIdx)
    })
    send({ jsonrpc: '2.0', method: 'session/update', params: { sessionId: sid, update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'Follow-up after compact ok.' } } } })
    return
  }
  if (msg.id !== undefined) send({ jsonrpc: '2.0', id: msg.id, result: {} })
})
`, { mode: 0o755 })

    const toServer = new PassThrough(), toClient = new PassThrough(), notes = []
    const bridgeEnv = { PATH: process.env.PATH, HOME: tmp, CODE_DESKTOP_AGENT_BINARY: fakeAgy, CODE_DESKTOP_AGENT_VERSION: '1.5.29', CODE_DESKTOP_BRIDGE_STATE: path.join(tmp, 'state') }
    const server = serve({ input: toServer, output: toClient, adapter: { ...antigravity, spareHost: false }, log: () => {}, env: bridgeEnv })
    const client = new LineTransport(toClient, toServer, { onRequest: async () => ({}), onNotification: (m, p) => notes.push({ m, p }), log: () => {} })
    client.start()
    const call = (m, p) => client.call(m, p, 30000)
    const waitForNote = async (pred, timeoutMs = 6000) => {
      const deadline = Date.now() + timeoutMs
      while (Date.now() < deadline) {
        const hit = notes.find(pred)
        if (hit) return hit
        await new Promise((r) => setTimeout(r, 20))
      }
      throw new Error('Timed out waiting for notification')
    }
    try {
      await call('initialize', {})
      const { thread } = await call('thread/start', { cwd: tmp })

      // Turn 1: launch background workflow and let it detach.
      const t1 = await call('turn/start', { threadId: thread.id, input: [{ type: 'text', text: 'start workflow', text_elements: [] }] })
      await waitForNote((n) => n.m === 'turn/completed' && n.p.turn?.id === t1.turn.id)

      // Start /compact while wf-live-1 is still running!
      const beforeCompactIdx = notes.length
      await call('thread/compact/start', { threadId: thread.id })
      const compactStart = await waitForNote((n, i) => i >= beforeCompactIdx && n.m === 'turn/started' && n.p.threadId === thread.id)
      const compactTurnId = compactStart.p.turn.id

      // While STEP_CHECKPOINT is still status=2, /compact must stay running (wait 500ms > 300ms delay).
      await new Promise((r) => setTimeout(r, 500))
      assert.equal(
        notes.some((n) => n.m === 'turn/completed' && n.p.turn?.id === compactTurnId),
        false,
        '/compact must NOT complete before STEP_CHECKPOINT reaches status=3',
      )

      // Now finish STEP_CHECKPOINT in SQLite + emit reduced usage_update (keeping session/prompt open!).
      fs.writeFileSync(finishCkFlag, '1')
      const compactDone = await waitForNote((n) => n.m === 'turn/completed' && n.p.turn?.id === compactTurnId)
      assert.equal(compactDone.p.turn.status, 'completed', '/compact completes cleanly once STEP_CHECKPOINT finishes')
      assert.ok(
        notes.some((n) => n.m === 'item/completed' && n.p.turnId === compactTurnId && n.p.item?.type === 'contextCompaction'),
        'emits item/completed for contextCompaction',
      )
      assert.ok(
        notes.some((n) => n.m === 'thread/tokenUsage/updated' && n.p.tokenUsage?.last?.totalTokens === 22000),
        'publishes reduced post-compaction context usage',
      )
      assert.equal(fs.existsSync(cancelLog), false, 'must NOT send session/cancel (would kill detached workflow)')

      // Follow-up user turn immediately after detached /compact works and detaches cleanly!
      const t3 = await call('turn/start', { threadId: thread.id, input: [{ type: 'text', text: 'a', text_elements: [] }] })
      const t3Done = await waitForNote((n) => n.m === 'turn/completed' && n.p.turn?.id === t3.turn.id)
      assert.equal(t3Done.p.turn.status, 'completed', 'follow-up turn after detached /compact completes cleanly')

      // Second /compact interrupted mid-flight (STEP_CHECKPOINT still status=2): interrupts locally without session/cancel.
      const beforeCompact2 = notes.length
      await call('thread/compact/start', { threadId: thread.id })
      const compact2Start = await waitForNote((n, i) => i >= beforeCompact2 && n.m === 'turn/started' && n.p.threadId === thread.id)
      await new Promise((r) => setTimeout(r, 100))
      await call('turn/interrupt', { threadId: thread.id })
      const compact2Done = await waitForNote((n) => n.m === 'turn/completed' && n.p.turn?.id === compact2Start.p.turn.id)
      assert.equal(compact2Done.p.turn.status, 'interrupted', 'mid-flight /compact interrupt settles interrupted locally')
      assert.equal(fs.existsSync(cancelLog), false, 'mid-flight /compact interrupt with detached workflow must NOT send session/cancel')
      fs.writeFileSync(finishCk2Flag, '1')
      await new Promise((r) => setTimeout(r, 450))
    } finally {
      await server.shutdown()
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('thread/resume while background work runs on a live host does not tighten permissions or kill background work', async () => {
  const { LineTransport } = await import('../packages/acp-bridge/src/transport.js')
  const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'agy-resume-bg-')))
  const fakeBin = path.join(tmp, 'mock-agent')
  fs.writeFileSync(fakeBin, `#!/usr/bin/env node
import readline from 'node:readline'
const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity })
const send = (msg) => process.stdout.write(JSON.stringify(msg) + '\\n')
let seq = 0
rl.on('line', (line) => {
  if (!line.trim()) return
  const m = JSON.parse(line)
  if (m.method === 'initialize') return send({ jsonrpc: '2.0', id: m.id, result: { protocolVersion: 1, agentCapabilities: { loadSession: true } } })
  if (m.method === 'session/new') return send({ jsonrpc: '2.0', id: m.id, result: { sessionId: 'sess-bg-' + (++seq) } })
  if (m.method === 'session/load' || m.method === 'session/resume') return send({ jsonrpc: '2.0', id: m.id, result: {} })
  if (m.method === 'session/prompt') {
    send({ jsonrpc: '2.0', method: 'session/update', params: { sessionId: m.params.sessionId, update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'ok' } } } })
    return send({ jsonrpc: '2.0', id: m.id, result: { stopReason: 'end_turn' } })
  }
  if (m.id != null) send({ jsonrpc: '2.0', id: m.id, result: {} })
})
`, { mode: 0o755 })

  let stopAllCount = 0
  let bgActive = true
  let launchCount = 0
  const mockAdapter = {
    id: 'mock',
    name: 'Antigravity',
    engine: 'mock',
    binaryNames: ['mock-agent'],
    clientCapabilities: { fs: {}, terminal: false },
    home: (env) => path.join(env.HOME, '.mock'),
    agentPaths: () => [],
    modeIds: { plan: 'plan', default: 'default' },
    launch: () => { launchCount++; return { args: [], env: {} } },
    account: () => ({ kind: 'oauth', label: 'Mock' }),
    backgroundProcesses: () => (bgActive ? [{ itemId: 'wf-1', processId: 'wf-1', command: 'Workflow 2 (Implement & Code Review)' }] : []),
    stopAllBackground: () => { stopAllCount++; bgActive = false },
  }

  const toServer = new PassThrough(), toClient = new PassThrough(), notes = []
  const server = serve({
    input: toServer, output: toClient, adapter: mockAdapter, log: () => {},
    env: { PATH: process.env.PATH, HOME: tmp, CODE_DESKTOP_AGENT_BINARY: fakeBin, CODE_DESKTOP_AGENT_VERSION: '1.0.0', CODE_DESKTOP_BRIDGE_STATE: path.join(tmp, 'state') },
  })
  const client = new LineTransport(toClient, toServer, { onRequest: async () => ({}), onNotification: (m, p) => notes.push({ m, p }), log: () => {} })
  client.start()
  const waitFor = async (check, ms = 8000) => {
    const end = Date.now() + ms
    while (!check()) { if (Date.now() > end) throw new Error('timed out'); await new Promise((r) => setTimeout(r, 25)) }
  }
  try {
    await client.call('initialize', {}, 30000)
    // Start in Bypass (sandbox: none) so a subsequent Auto/Plan resume would look strictly tighter.
    const { thread } = await client.call('thread/start', {
      cwd: tmp,
      approvalPolicy: 'never',
      sandbox: 'danger-full-access',
      codeDesktop: { permissionMode: 'bypass' },
    }, 30000)
    const launchesAfterStart = launchCount

    // Simulate window reload (e.g. language switch) sending thread/resume with a stricter mode while background work runs.
    await client.call('thread/resume', {
      threadId: thread.id,
      approvalPolicy: 'on-request',
      sandbox: 'workspace-write',
      codeDesktop: { permissionMode: 'auto' },
    }, 30000)
    await new Promise((r) => setTimeout(r, 250))

    assert.equal(stopAllCount, 0, 'thread/resume must not stop running background work')
    assert.equal(launchCount, launchesAfterStart, 'thread/resume must not restart live host while background work runs')
    assert.equal(
      notes.some((n) => n.m === 'warning' && /stricter permission mode/i.test(String(n.p?.message ?? ''))),
      false,
      'thread/resume must not emit stricter permission mode restart warning',
    )

    // Explicit tightening on turn/start MUST still enforce the stricter mode and stop background work.
    await client.call('turn/start', {
      threadId: thread.id,
      approvalPolicy: 'on-request',
      sandboxPolicy: { type: 'readOnly' },
      codeDesktop: { permissionMode: 'plan' },
      input: [{ type: 'text', text: 'tighten explicitly', text_elements: [] }],
    }, 30000)
    await waitFor(() => stopAllCount >= 1)
    assert.equal(stopAllCount, 1, 'explicit turn/start with stricter permission mode still stops background work')
  } finally {
    await server.shutdown()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('workflow runner Running prefix prevents premature done/16-of-16 and nonFinalizingTasks respects masked RUNNING status', async () => {
  const { DatabaseSync } = await import('node:sqlite')
  const { default: antigravity, antigravityWorkflowRun, readAntigravityWorkflows } = await import('../packages/acp-bridge/src/agents/antigravity.js')
  const { workflowPhases } = await import('../../app/src/workflow-progress-model.mjs')
  const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'agy-wf-runner-state-')))
  const dir = path.join(tmp, '.gemini', 'antigravity-cli', 'conversations')
  fs.mkdirSync(dir, { recursive: true })
  const env = { HOME: tmp }
  const ctx = { env }

  const varint = (n) => {
    const out = []
    let v = BigInt(n)
    do { let b = Number(v & 0x7fn); v >>= 7n; if (v > 0n) b |= 0x80; out.push(b) } while (v > 0n)
    return Buffer.from(out)
  }
  const pb = (fields) => Buffer.concat(fields.map(([num, val]) => {
    if (typeof val === 'number') return Buffer.concat([varint((num << 3) | 0), varint(val)])
    const bytes = Array.isArray(val) ? pb(val) : Buffer.isBuffer(val) ? val : Buffer.from(String(val))
    return Buffer.concat([varint((num << 3) | 2), varint(bytes.length), bytes])
  }))
  const callPayload = (callId, name) => pb([[5, [[4, [[1, callId], [2, name]]]]]])
  const wfPayload = (callId, phaseTitle, agents) => pb([
    [5, [[4, [[1, callId], [2, 'run_workflow']]]]],
    [140, [[2, [[3, [
      [10, [[1, `### ${phaseTitle}`]]],
      ...agents.map((a) => [10, [[4, [[1, a.id], [2, a.label], [3, a.type]]]]]),
    ]]]]]],
  ])
  const setMtime = (f, ms) => { const s = ms / 1000; fs.utimesSync(f, s, s) }

  try {
    const now = Date.now()
    const finishedAt = now - 11 * 60_000
    const parentId = 'aaaaaaaa-1111-4222-8333-444444444441'
    const doneAgentId = 'bbbbbbbb-1111-4222-8333-444444444441'
    const hungAgentId = 'cccccccc-1111-4222-8333-444444444441'
    const maskedAgentId = 'dddddddd-1111-4222-8333-444444444441'

    const parentDbFile = path.join(dir, `${parentId}.db`)
    let pdb = new DatabaseSync(parentDbFile)
    pdb.exec('CREATE TABLE steps (idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, error_details BLOB, step_payload BLOB)')
    // Workflow 1: RUNNING (status=2), doneAgent has plain "research", hungAgent still has "Running · research" even after child finish.
    pdb.prepare('INSERT INTO steps VALUES (10, 132, 2, NULL, ?)').run(wfPayload('call_wf_hung', '5.1C Re-Verify', [
      { id: doneAgentId, label: 'VerifyFix CAND-001', type: 'research' },
      { id: hungAgentId, label: 'VerifyFix CAND-006', type: 'Running · research' },
    ]))
    // Workflow 2: DB step status=3 (STEP_STATUS_DONE) to exercise nonFinalizingTasks masking to RUNNING (2).
    pdb.prepare('INSERT INTO steps VALUES (20, 132, 3, NULL, ?)').run(wfPayload('call_wf_masked', 'Masked Phase', [
      { id: maskedAgentId, label: 'Masked Worker', type: 'Running · research' },
    ]))
    pdb.close()

    const writeFinishedChild = (id) => {
      const f = path.join(dir, `${id}.db`)
      const db = new DatabaseSync(f)
      db.exec('CREATE TABLE steps (idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, metadata BLOB, step_payload BLOB); CREATE TABLE executor_metadata (idx INTEGER PRIMARY KEY, data BLOB)')
      db.prepare('INSERT INTO steps (idx, step_type, status, step_payload) VALUES (0, 14, 3, NULL), (1, 132, 3, ?)').run(callPayload('c1', 'finish'))
      db.prepare('INSERT INTO executor_metadata VALUES (0, ?)').run(pb([[1, 8], [2, 1], [3, 1]]))
      db.close()
      setMtime(f, finishedAt)
    }
    writeFinishedChild(doneAgentId)
    writeFinishedChild(hungAgentId)

    // Masked child: quiet past SUBAGENT_QUIET_MS between steps (no finish) — live should be 'running', settled would be 'interrupted'.
    const maskedFile = path.join(dir, `${maskedAgentId}.db`)
    const mdb = new DatabaseSync(maskedFile)
    mdb.exec('CREATE TABLE steps (idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, metadata BLOB, step_payload BLOB); CREATE TABLE executor_metadata (idx INTEGER PRIMARY KEY, data BLOB)')
    mdb.prepare('INSERT INTO steps (idx, step_type, status, step_payload) VALUES (0, 14, 3, NULL), (1, 132, 3, ?)').run(callPayload('c1', 'read_file'))
    mdb.close()
    setMtime(maskedFile, finishedAt)

    const parsed = readAntigravityWorkflows(env, parentId)
    const hungAgents = parsed.get('call_wf_hung').groups[0].agents
    assert.equal(hungAgents.find((a) => a.id === doneAgentId)?.runnerState, undefined)
    assert.equal(hungAgents.find((a) => a.id === hungAgentId)?.runnerState, 'running')

    // 1. Live poll: doneAgent is done, hungAgent stays in progress (not falsely done!) and shows stalled in workflowPhases.
    const baseRun = antigravityWorkflowRun({ toolCallId: 'call_wf_hung', _meta: { toolName: 'run_workflow' }, rawInput: { Description: 'Test hung workflow' } }, null, { time: finishedAt - 300_000 })
    let tasks = await antigravity.workflowTasks(ctx, null, parentId)
    let run = antigravity.workflowFromTask(baseRun, tasks, { time: now })
    const doneEntry = run.workflowProgress.find((e) => e.id === doneAgentId)
    const hungEntry = run.workflowProgress.find((e) => e.id === hungAgentId)
    assert.equal(doneEntry.state, 'done')
    assert.equal(hungEntry.state, 'progress', 'hung agent with Running · research must not falsely report done')
    assert.equal(hungEntry.activeTools, 0)
    assert.equal(hungEntry.lastProgressAt, finishedAt)
    const phases = workflowPhases(run, now)
    assert.equal(phases[0].done, 1, 'phase done count is 1/2, not 2/2')
    assert.equal(phases[0].agents.find((a) => a.id === hungAgentId)?.displayState, 'stalled', 'hung agent surfaces as stalled after 90s')

    // 2. Reopening a persisted run where hungAgent was previously saved as done switches it back to progress.
    const stalePersistedRun = {
      ...run,
      workflowProgress: run.workflowProgress.map((e) => (e.id === hungAgentId ? { ...e, state: 'done', durationMs: 326_000 } : e)),
    }
    const reopened = antigravity.workflowFromTask(stalePersistedRun, tasks, { time: now + 1000 })
    assert.equal(reopened.workflowProgress.find((e) => e.id === hungAgentId).state, 'progress')
    assert.equal('durationMs' in reopened.workflowProgress.find((e) => e.id === hungAgentId), false)

    // 3. Once agy drops "Running · " in parent DB, hungAgent transitions to done.
    pdb = new DatabaseSync(parentDbFile)
    pdb.prepare('UPDATE steps SET step_payload = ? WHERE idx = 10').run(wfPayload('call_wf_hung', '5.1C Re-Verify', [
      { id: doneAgentId, label: 'VerifyFix CAND-001', type: 'research' },
      { id: hungAgentId, label: 'VerifyFix CAND-006', type: 'research' },
    ]))
    pdb.close()
    setMtime(parentDbFile, now + 2000)
    tasks = await antigravity.workflowTasks(ctx, null, parentId)
    run = antigravity.workflowFromTask(run, tasks, { time: now + 2000 })
    assert.equal(run.workflowProgress.find((e) => e.id === hungAgentId).state, 'done')

    // 4. nonFinalizingTasks masking (STEP_STATUS_DONE -> STEP_STATUS_RUNNING) keeps workflowFromTask in live (settled: false) mode.
    const maskedRun = antigravityWorkflowRun({ toolCallId: 'call_wf_masked', _meta: { toolName: 'run_workflow' }, rawInput: { Description: 'Masked' } }, null, { time: finishedAt - 60_000 })
    const patchedFound = new Map(tasks.found)
    patchedFound.set('call_wf_masked', { ...patchedFound.get('call_wf_masked'), status: 2 })
    const maskedNext = antigravity.workflowFromTask(maskedRun, { ...tasks, found: patchedFound }, { time: now })
    assert.equal(maskedNext.workflowProgress.find((e) => e.id === maskedAgentId).state, 'progress', 'masked STEP_STATUS_RUNNING entry reads live facts instead of stale settledIds')
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('antigravity deleteSession cascades run_workflow, invoke_subagent, nested children, and conversation_summaries links without touching siblings', async () => {
  const { DatabaseSync } = await import('node:sqlite')
  const {
    default: antigravity,
    collectAntigravityDescendantIds,
    removeAntigravitySessionFiles,
  } = await import('../packages/acp-bridge/src/agents/antigravity.js')

  const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'agy-delete-cascade-')))
  const home = path.join(tmp, '.gemini', 'antigravity-cli')
  const convDir = path.join(home, 'conversations')
  const annDir = path.join(home, 'annotations')
  const brainDir = path.join(home, 'brain')
  fs.mkdirSync(convDir, { recursive: true })
  fs.mkdirSync(annDir, { recursive: true })
  fs.mkdirSync(brainDir, { recursive: true })
  const env = { HOME: tmp }
  const ctx = { env }

  const varint = (n) => {
    const out = []
    let v = BigInt(n)
    do { let b = Number(v & 0x7fn); v >>= 7n; if (v > 0n) b |= 0x80; out.push(b) } while (v > 0n)
    return Buffer.from(out)
  }
  const pb = (fields) => Buffer.concat(fields.map(([num, val]) => {
    if (typeof val === 'number') return Buffer.concat([varint((num << 3) | 0), varint(val)])
    const bytes = Array.isArray(val) ? pb(val) : Buffer.isBuffer(val) ? val : Buffer.from(String(val))
    return Buffer.concat([varint((num << 3) | 2), varint(bytes.length), bytes])
  }))
  const wfPayload = (callId, phaseTitle, agents) => pb([
    [5, [[4, [[1, callId], [2, 'run_workflow']]]]],
    [140, [[2, [[3, [
      [10, [[1, `### ${phaseTitle}`]]],
      ...agents.map((a) => [10, [[4, [[1, a.id], [2, a.label], [3, a.type]]]]]),
    ]]]]]],
  ])
  const seedArtifacts = (id, steps = []) => {
    const dbFile = path.join(convDir, `${id}.db`)
    const db = new DatabaseSync(dbFile)
    db.exec('CREATE TABLE steps (idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, error_details BLOB, step_payload BLOB)')
    for (const [idx, type, status, payload] of steps) {
      db.prepare('INSERT INTO steps VALUES (?, ?, ?, NULL, ?)').run(idx, type, status, payload)
    }
    db.close()
    fs.writeFileSync(path.join(convDir, `${id}.db-wal`), 'wal')
    fs.writeFileSync(path.join(convDir, `${id}.db-shm`), 'shm')
    fs.writeFileSync(path.join(annDir, `${id}.pbtxt`), `title: "${id}"\n`)
    fs.mkdirSync(path.join(brainDir, id, 'scratch'), { recursive: true })
    fs.writeFileSync(path.join(brainDir, id, 'scratch', 'out.txt'), 'data')
  }

  try {
    const rootId = '11111111-1111-4111-8111-111111111111'
    const wfChildId = '22222222-2222-4222-8222-222222222222'
    const subChildId = '33333333-3333-4333-8333-333333333333'
    const grandChildId = '44444444-4444-4444-8444-444444444444'
    const summaryChildId = '55555555-5555-4555-8555-555555555555'
    const extraChildId = '66666666-6666-4666-8666-666666666666'
    const siblingId = '99999999-9999-4999-8999-999999999999'

    seedArtifacts(rootId, [
      [1, 132, 3, wfPayload('call_wf', 'Audit', [{ id: wfChildId, label: 'Auditor', type: 'research' }])],
      [2, 132, 3, Buffer.from(`call_sub invoke_subagent "conversationId": "${subChildId}"`)],
    ])
    seedArtifacts(wfChildId)
    seedArtifacts(subChildId, [
      [1, 132, 3, Buffer.from(`call_nested invoke_subagent "conversationId": "${grandChildId}"`)],
    ])
    seedArtifacts(grandChildId)
    seedArtifacts(summaryChildId)
    seedArtifacts(extraChildId)
    seedArtifacts(siblingId, [
      [1, 132, 3, Buffer.from(`read_file mentioning ${rootId}`)],
    ])

    // Summary DB link from root -> summaryChildId (and unrelated sibling -> null).
    const sdb = new DatabaseSync(path.join(home, 'conversation_summaries.db'))
    sdb.exec('CREATE TABLE conversation_summaries (conversation_id TEXT PRIMARY KEY, parent_conversation_id TEXT)')
    sdb.prepare('INSERT INTO conversation_summaries VALUES (?, ?)').run(rootId, '')
    sdb.prepare('INSERT INTO conversation_summaries VALUES (?, ?)').run(summaryChildId, rootId)
    sdb.prepare('INSERT INTO conversation_summaries VALUES (?, ?)').run(siblingId, '')
    sdb.close()

    // Non-UUID / traversal safety guard.
    assert.equal(removeAntigravitySessionFiles(env, '../outside'), false)
    assert.equal(removeAntigravitySessionFiles(env, 'not-a-uuid'), false)

    const descendants = collectAntigravityDescendantIds(env, rootId, [extraChildId]).sort()
    assert.deepEqual(descendants, [wfChildId, subChildId, grandChildId, summaryChildId, extraChildId].sort())

    // Deleting root removes root + all descendants, leaving sibling untouched.
    assert.equal(antigravity.deleteSession(ctx, rootId, tmp, { childIds: [extraChildId] }), true)
    for (const id of [rootId, wfChildId, subChildId, grandChildId, summaryChildId, extraChildId]) {
      assert.equal(fs.existsSync(path.join(convDir, `${id}.db`)), false, `${id}.db deleted`)
      assert.equal(fs.existsSync(path.join(convDir, `${id}.db-wal`)), false, `${id}.db-wal deleted`)
      assert.equal(fs.existsSync(path.join(convDir, `${id}.db-shm`)), false, `${id}.db-shm deleted`)
      assert.equal(fs.existsSync(path.join(annDir, `${id}.pbtxt`)), false, `${id}.pbtxt deleted`)
      assert.equal(fs.existsSync(path.join(brainDir, id)), false, `brain/${id} deleted`)
    }
    assert.equal(fs.existsSync(path.join(convDir, `${siblingId}.db`)), true, 'unrelated sibling kept')
    assert.equal(fs.existsSync(path.join(annDir, `${siblingId}.pbtxt`)), true, 'unrelated sibling annotation kept')
    assert.equal(fs.existsSync(path.join(brainDir, siblingId)), true, 'unrelated sibling brain kept')
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})
