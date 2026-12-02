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
  antigravityToolName,
  antigravityToolPlan,
  antigravityWorkflowRun,
  clearAntigravityRateLimitCache,
  parseAntigravityStepUsage,
  parseAntigravityUsageOutput,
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
    { id: 'claude-sonnet-5-5', isDefault: false },
    { id: 'gemini-pro-orchestrator-neon', isDefault: false },
  ])
  assert.deepEqual(rows.map((r) => [r.id, r.section]), [
    ['gemini-4-neon', 'main'],
    ['claude-sonnet-5-5', 'main'],
    ['gemini-pro-orchestrator-neon', 'overflow'],
  ])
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
  assert.match(ANTIGRAVITY_PROGRESS_NOTE, /update_steps/)
  assert.match(ANTIGRAVITY_PROGRESS_NOTE, /sparse|milestones/i)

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
    antigravity.classify({ _meta: { toolName: 'swarm' }, rawInput: { title: 'Audit Swarm', brief: 'Fan out' } }),
    { type: 'subagent', prompt: 'Fan out', label: 'Audit Swarm' },
  )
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
    assert.equal(init.capabilities.deleteHistory, false)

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
    assert.ok(elapsed < 1000, `expected early stdout resolution (<1000ms), got ${Math.round(elapsed)}ms`)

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
