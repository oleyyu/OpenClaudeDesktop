// First-message latency optimizations for Antigravity (`agy acp`):
// 1. codeDesktop/prewarm warms a matching spare (including writableRoots / additionalFolders) before first send,
//    thread/start + turn/start hit it with zero Turn-1 restart, and turn/start cancels the deferred post-create spare
//    spawn so Turn 1 never competes with a fresh cold `agy acp` boot.
// 2. Multi-slot LRU spare pool (MAX_SPARES = 2) keeps two distinct launch profiles (e.g. Code Auto + Chat read-only)
//    warm simultaneously.
// 3. Pipelined takeSpare sends session/new without blocking on an in-flight warm-up session/list.
// 4. startHost() reuses a matching warm spare on thread/resume (zero cold spawn on existing threads too).
// 5. listAgentSessions() reuses an already-live spare/thread host instead of spawning a duplicate utility process.
// 6. HTTP-capable agents (`mcpCapabilities.http: true`) receive the zero-spawn Streamable HTTP `code_desktop` entry.
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { PassThrough } from 'node:stream'
import { serve } from '../packages/acp-bridge/src/server.js'
import { LineTransport } from '../packages/acp-bridge/src/transport.js'
import { adapterById } from '../packages/acp-bridge/src/agents/index.js'
import { SESSION_CONFIG_KEY, sessionToken } from '../packages/acp-bridge/src/app-tools.js'

const antigravity = adapterById('antigravity')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

function makeFakeAgy(tmp, { logFile, listDelayMs = 0, httpMcp = false } = {}) {
  const fakeBin = path.join(tmp, 'agy')
  fs.writeFileSync(fakeBin, `#!/usr/bin/env node
import fs from 'node:fs'
import readline from 'node:readline'
const note = (entry) => fs.appendFileSync(${JSON.stringify(logFile)}, JSON.stringify({ pid: process.pid, at: Date.now(), ...entry }) + '\\n')
note({ event: 'spawn', cwd: process.cwd() })
const send = (obj) => process.stdout.write(JSON.stringify(obj) + '\\n')
let n = 0
readline.createInterface({ input: process.stdin }).on('line', (line) => {
  if (!line.trim()) return
  const msg = JSON.parse(line)
  if (msg.id == null) return
  note({ event: msg.method, cwd: msg.params?.cwd ?? null, mcpServers: msg.params?.mcpServers ?? null, configId: msg.params?.configId ?? null, value: msg.params?.value ?? null, sessionId: msg.params?.sessionId ?? null })
  if (msg.method === 'initialize') {
    send({ jsonrpc: '2.0', id: msg.id, result: {
      protocolVersion: 1,
      agentCapabilities: {
        loadSession: true,
        sessionCapabilities: { list: {}, close: {}, resume: {}, additionalDirectories: {} },
        ${httpMcp ? 'mcpCapabilities: { http: true },' : ''}
      },
      authMethods: [],
    } })
  } else if (msg.method === 'session/list') {
    const reply = () => send({ jsonrpc: '2.0', id: msg.id, result: { sessions: [] } })
    if (${Number(listDelayMs)} > 0) setTimeout(reply, ${Number(listDelayMs)})
    else reply()
  } else if (msg.method === 'session/new') {
    const sid = 'sess-' + process.pid + '-' + (++n)
    send({ jsonrpc: '2.0', id: msg.id, result: {
      sessionId: sid,
      modes: { currentModeId: 'default', availableModes: [{ id: 'default', name: 'Default' }, { id: 'plan', name: 'Plan' }] },
      configOptions: [
        { id: 'model', category: 'model', currentValue: 'gemini-4-neon', options: [{ value: 'gemini-4-neon', name: 'Gemini 4 Neon' }] },
        { id: 'thought_level', category: 'thought_level', currentValue: 'high', options: [{ value: 'high', name: 'High' }, { value: 'xhigh', name: 'XHigh' }] },
      ],
    } })
  } else if (msg.method === 'session/resume') {
    send({ jsonrpc: '2.0', id: msg.id, result: {
      modes: { currentModeId: 'default', availableModes: [{ id: 'default', name: 'Default' }, { id: 'plan', name: 'Plan' }] },
      configOptions: [
        { id: 'model', category: 'model', currentValue: 'gemini-4-neon', options: [{ value: 'gemini-4-neon', name: 'Gemini 4 Neon' }] },
        { id: 'thought_level', category: 'thought_level', currentValue: 'high', options: [{ value: 'high', name: 'High' }, { value: 'xhigh', name: 'XHigh' }] },
      ],
    } })
  } else if (msg.method === 'session/set_config_option') {
    send({ jsonrpc: '2.0', id: msg.id, result: {
      configOptions: [
        { id: 'model', category: 'model', currentValue: 'gemini-4-neon', options: [{ value: 'gemini-4-neon', name: 'Gemini 4 Neon' }] },
        { id: 'thought_level', category: 'thought_level', currentValue: msg.params?.value || 'high', options: [{ value: 'high', name: 'High' }, { value: 'xhigh', name: 'XHigh' }] },
      ],
    } })
  } else if (msg.method === 'session/prompt') {
    send({ jsonrpc: '2.0', method: 'session/update', params: { sessionId: msg.params.sessionId, update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'ok' } } } })
    send({ jsonrpc: '2.0', id: msg.id, result: { stopReason: 'end_turn' } })
  } else {
    send({ jsonrpc: '2.0', id: msg.id, result: {} })
  }
})
`, { mode: 0o755 })
  return fakeBin
}

function startBridge({ tmp, fakeBin, env = {} }) {
  const toS = new PassThrough()
  const toC = new PassThrough()
  const server = serve({
    input: toS,
    output: toC,
    adapter: antigravity,
    log: () => {},
    env: {
      PATH: process.env.PATH,
      HOME: tmp,
      CODE_DESKTOP_ACP_AGENT: 'antigravity',
      CODE_DESKTOP_AGENT_BINARY: fakeBin,
      CODE_DESKTOP_AGENT_VERSION: '1.5.32',
      CODE_DESKTOP_BRIDGE_STATE: path.join(tmp, 'state'),
      ...env,
    },
  })
  const notes = []
  const client = new LineTransport(toC, toS, {
    onRequest: async () => ({ decision: 'accept' }),
    onNotification: (method, params) => notes.push({ method, params }),
    log: () => {},
  })
  client.start()
  const call = (method, params = {}) => client.call(method, params, 30000)
  const waitForNote = async (match, timeoutMs = 10000) => {
    const end = Date.now() + timeoutMs
    while (Date.now() < end) {
      const found = notes.find((n) => match(n.method, n.params))
      if (found) return found.params
      await sleep(15)
    }
    throw new Error('timed out waiting for notification')
  }
  return { server, call, notes, waitForNote, close: () => server.shutdown() }
}

const readLog = (logFile) => (fs.existsSync(logFile) ? fs.readFileSync(logFile, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [])
const waitFor = async (check, timeoutMs = 10000) => {
  const end = Date.now() + timeoutMs
  while (Date.now() < end) {
    if (check()) return
    await sleep(20)
  }
  throw new Error('timed out waiting for condition')
}

test('prewarm + thread/start with writableRoots & effort + turn/start hits spare with zero Turn-1 restart and zero competing spawn', async () => {
  const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'agy-fast-1-')))
  const folderA = path.join(tmp, 'proj-a')
  const extraDir = path.join(tmp, 'extra')
  fs.mkdirSync(folderA)
  fs.mkdirSync(extraDir)
  const logFile = path.join(tmp, 'log.jsonl')
  const fakeBin = makeFakeAgy(tmp, { logFile })
  const b = startBridge({ tmp, fakeBin })
  try {
    const init = await b.call('initialize', { clientInfo: { name: 'test', version: '0.1.0' } })
    assert.equal(init.capabilities.prewarm, true, 'antigravity advertises prewarm capability')

    // Proactively prewarm Home target with additionalFolders (writableRoots).
    const pre = await b.call('codeDesktop/prewarm', {
      cwd: folderA,
      approvalPolicy: 'on-request',
      sandbox: 'workspace-write',
      codeDesktop: { permissionMode: 'auto', afterPlan: 'auto', writableRoots: [folderA, extraDir] },
    })
    assert.equal(pre.warming, true)
    await waitFor(() => readLog(logFile).some((e) => e.event === 'session/list'))
    const sparePid = readLog(logFile).find((e) => e.event === 'spawn').pid

    // thread/list reuses the warm spare instead of spawning a duplicate utility agy acp process!
    await b.call('thread/list', {})
    assert.equal(new Set(readLog(logFile).filter((e) => e.event === 'spawn').map((e) => e.pid)).size, 1, 'thread/list reused spare without spawning utility host')

    // First message: thread/start carries effort & writableRoots, immediately followed by turn/start.
    const started = await b.call('thread/start', {
      cwd: folderA,
      model: 'gemini-4-neon',
      effort: 'xhigh',
      approvalPolicy: 'on-request',
      sandbox: 'workspace-write',
      codeDesktop: { permissionMode: 'auto', afterPlan: 'auto', writableRoots: [folderA, extraDir] },
    })
    assert.ok(started.thread.id.startsWith(`sess-${sparePid}-`), 'thread/start claimed the prewarmed spare')

    const { turn } = await b.call('turn/start', {
      threadId: started.thread.id,
      cwd: folderA,
      model: 'gemini-4-neon',
      effort: 'xhigh',
      approvalPolicy: 'on-request',
      sandboxPolicy: { type: 'workspaceWrite', writableRoots: [folderA, extraDir], networkAccess: true },
      codeDesktop: { permissionMode: 'auto', afterPlan: 'auto' },
      input: [{ type: 'text', text: 'hello', text_elements: [] }],
    })
    const completed = await b.waitForNote((m, p) => m === 'turn/completed' && p.turn?.id === turn.id)
    assert.equal(completed.turn.status, 'completed')

    // Must NOT have restarted the host on Turn 1 (zero session/resume calls, same pid handled session/prompt).
    const entries = readLog(logFile)
    assert.equal(entries.filter((e) => e.event === 'session/resume').length, 0, 'no Turn-1 host restart when writableRoots matches')
    const promptEntry = entries.find((e) => e.event === 'session/prompt')
    assert.equal(promptEntry.pid, sparePid, 'Turn 1 prompt ran on the prewarmed spare process')
    // Effort was applied via session/set_config_option before prompt.
    assert.ok(entries.some((e) => e.pid === sparePid && e.event === 'session/set_config_option' && e.configId === 'thought_level' && e.value === 'xhigh'))
  } finally {
    await b.close()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('multi-slot LRU spare pool keeps Code Auto and Chat read-only warm simultaneously and startHost reuses spare on thread/resume', async () => {
  const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'agy-fast-2-')))
  const folderA = path.join(tmp, 'proj-a')
  fs.mkdirSync(folderA)
  const logFile = path.join(tmp, 'log.jsonl')
  const fakeBin = makeFakeAgy(tmp, { logFile })
  const b = startBridge({ tmp, fakeBin })
  let savedId = null
  try {
    await b.call('initialize', { clientInfo: { name: 'test', version: '0.1.0' } })
    // Warm BOTH Code Auto (workspace-write) and Chat (read-only).
    await b.call('codeDesktop/prewarm', { cwd: folderA, approvalPolicy: 'on-request', sandbox: 'workspace-write', codeDesktop: { permissionMode: 'auto', afterPlan: 'auto' } })
    await b.call('codeDesktop/prewarm', { cwd: folderA, approvalPolicy: 'on-request', sandbox: 'read-only', codeDesktop: { permissionMode: 'chat', afterPlan: 'auto' } })
    await waitFor(() => new Set(readLog(logFile).filter((e) => e.event === 'session/list').map((e) => e.pid)).size === 2)
    const warmPids = new Set(readLog(logFile).filter((e) => e.event === 'spawn').map((e) => e.pid))
    assert.equal(warmPids.size, 2)

    // Start a Code Auto thread -> hits one of the two prewarmed spares without spawning a 3rd process.
    const autoThread = await b.call('thread/start', { cwd: folderA, approvalPolicy: 'on-request', sandbox: 'workspace-write', codeDesktop: { permissionMode: 'auto', afterPlan: 'auto' } })
    const autoUsedPid = Number(autoThread.thread.id.split('-')[1])
    assert.ok(warmPids.has(autoUsedPid), 'Code Auto hit its warm spare')
    savedId = autoThread.thread.id

    // Immediately start a Chat thread -> STILL hits the OTHER prewarmed spare (not evicted by Code Auto)!
    const chatThread = await b.call('thread/start', { cwd: folderA, approvalPolicy: 'on-request', sandbox: 'read-only', codeDesktop: { permissionMode: 'chat', afterPlan: 'auto' } })
    const chatUsedPid = Number(chatThread.thread.id.split('-')[1])
    assert.ok(warmPids.has(chatUsedPid) && chatUsedPid !== autoUsedPid, 'Chat read-only still hit its own warm spare')
  } finally {
    await b.close()
  }

  // Reopen bridge: prewarm Auto spare, then thread/resume savedId -> startHost must claim that warm spare!
  const logFile2 = path.join(tmp, 'log2.jsonl')
  const fakeBin2 = makeFakeAgy(tmp, { logFile: logFile2 })
  const b2 = startBridge({ tmp, fakeBin: fakeBin2 })
  try {
    await b2.call('initialize', { clientInfo: { name: 'test', version: '0.1.0' } })
    await b2.call('codeDesktop/prewarm', { cwd: folderA, approvalPolicy: 'on-request', sandbox: 'workspace-write', codeDesktop: { permissionMode: 'auto', afterPlan: 'auto' } })
    await waitFor(() => readLog(logFile2).some((e) => e.event === 'session/list'))
    const warmPid = readLog(logFile2).find((e) => e.event === 'spawn').pid

    await b2.call('thread/resume', { threadId: savedId, cwd: folderA, approvalPolicy: 'on-request', sandbox: 'workspace-write', codeDesktop: { permissionMode: 'auto', afterPlan: 'auto' } })
    await waitFor(() => readLog(logFile2).some((e) => e.event === 'session/resume' && e.sessionId === savedId))
    const resumed = readLog(logFile2).find((e) => e.event === 'session/resume' && e.sessionId === savedId)
    assert.equal(resumed.pid, warmPid, 'thread/resume startHost claimed the warm spare instead of cold-spawning')
  } finally {
    await b2.close()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('pipelined takeSpare does not block session/new behind a slow in-flight warm-up session/list', async () => {
  const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'agy-fast-3-')))
  const logFile = path.join(tmp, 'log.jsonl')
  // Fake agent delays session/list by 1500ms, while session/new answers immediately.
  const fakeBin = makeFakeAgy(tmp, { logFile, listDelayMs: 1500 })
  const b = startBridge({ tmp, fakeBin })
  try {
    await b.call('initialize', { clientInfo: { name: 'test', version: '0.1.0' } })
    await b.call('codeDesktop/prewarm', { cwd: tmp, approvalPolicy: 'on-request', sandbox: 'workspace-write', codeDesktop: { permissionMode: 'auto' } })
    await waitFor(() => readLog(logFile).some((e) => e.event === 'session/list'))
    const sparePid = readLog(logFile).find((e) => e.event === 'spawn').pid

    const t0 = Date.now()
    const started = await b.call('thread/start', { cwd: tmp, approvalPolicy: 'on-request', sandbox: 'workspace-write', codeDesktop: { permissionMode: 'auto' } })
    const elapsed = Date.now() - t0
    assert.ok(started.thread.id.startsWith(`sess-${sparePid}-`), 'claimed the warming spare')
    assert.ok(elapsed < 1000, `pipelined session/new returned in ${elapsed}ms without waiting for 1500ms session/list`)
  } finally {
    await b.close()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('HTTP-capable agent (mcpCapabilities.http: true) gets zero-spawn Streamable HTTP code_desktop entry with scoped Bearer token', async () => {
  const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'agy-fast-4-')))
  const folder = path.join(tmp, '项目 dir')
  fs.mkdirSync(folder)
  const logFile = path.join(tmp, 'log.jsonl')
  const fakeBin = makeFakeAgy(tmp, { logFile, httpMcp: true })
  const startTok = 'start-00000000-0000-4000-8000-000000000099'
  const b = startBridge({
    tmp,
    fakeBin,
    env: {
      CODE_DESKTOP_AGENT_TOOLS_SERVER: JSON.stringify({ name: 'code_desktop', command: '/Apps/Helper', args: ['/Apps/agent-tools-server.mjs'], env: { ELECTRON_RUN_AS_NODE: '1' } }),
      CODE_DESKTOP_AGENT_TOOLS_SOCKET: '/tmp/cd-tools-test/s',
      CODE_DESKTOP_AGENT_TOOLS_TOKEN: 'master-secret',
      CODE_DESKTOP_AGENT_TOOLS_HTTP_URL: 'http://127.0.0.1:45678/mcp',
    },
  })
  try {
    await b.call('initialize', { clientInfo: { name: 'test', version: '0.1.0' } })
    await b.call('thread/start', { cwd: folder, config: { [SESSION_CONFIG_KEY]: startTok } })
    const created = readLog(logFile).find((e) => e.event === 'session/new')
    assert.equal(created.mcpServers.length, 1)
    assert.deepEqual(created.mcpServers[0], {
      type: 'http',
      name: 'code_desktop',
      url: `http://127.0.0.1:45678/mcp/${encodeURIComponent(startTok)}`,
      headers: [
        { name: 'Authorization', value: `Bearer ${sessionToken('master-secret', startTok)}` },
        { name: 'X-Code-Desktop-Cwd', value: encodeURIComponent(folder) },
      ],
    })
  } finally {
    await b.close()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})
