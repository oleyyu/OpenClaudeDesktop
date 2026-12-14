import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import readline from 'node:readline'
import { PassThrough } from 'node:stream'
import { pathToFileURL } from 'node:url'
import { FLAVORS, withApi } from '../packages/opencode-bridge/src/flavor.js'
import { Projector } from '../packages/opencode-bridge/src/projection.js'
import { Bridge, LiveThread } from '../packages/opencode-bridge/src/index.js'
import { LiveAdapterV2 } from '../packages/opencode-bridge/src/v2/live.js'
import { pluginSourceV2 } from '../packages/opencode-bridge/src/v2/plugin.js'
import { apply as applyCodexAppServer } from '../packages/codex-app-server/src/index.js'

const MIMO_FLAVOR = FLAVORS.mimo ?? Object.values(FLAVORS).find((f) => f?.id === 'mimo') ?? { ...FLAVORS.opencode, id: 'mimo', name: 'MiMo Code' }

const tempDirs = []
function makeTmp(prefix = 'power-bridges-') {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), prefix)))
  tempDirs.push(dir)
  return dir
}
test.after(() => {
  for (const dir of tempDirs) fs.rmSync(dir, { recursive: true, force: true })
})

function createStubBridge(flavor = FLAVORS.opencode, apiHandler = async () => ({})) {
  const home = makeTmp()
  const bridge = new Bridge({
    flavor,
    binary: '',
    stateDir: path.join(home, 'state'),
    env: { HOME: home, XDG_DATA_HOME: path.join(home, 'data') },
    input: new PassThrough(),
    output: new PassThrough(),
  })
  const calls = []
  const notifications = []
  bridge.notify = (method, params) => notifications.push({ method, params })
  bridge.api = async (method, route, options) => {
    calls.push({ method, route, ...options })
    return apiHandler(method, route, options)
  }
  return { bridge, calls, notifications, home }
}

// ------------------------------------------------------------------ (a) commandExecution prevTail append vs overwrite

test('commandExecution output streaming: prevTail detects incremental appends in O(1) and resets cleanly on \\r overwrites', () => {
  const { bridge } = createStubBridge()
  const thread = new LiveThread(bridge, { info: { id: 'ses_cmd', directory: '/w' } })
  const events = []
  thread.emit = (method, params) => events.push({ method, params })

  const makeCmdItem = (aggregatedOutput) => ({
    type: 'commandExecution',
    id: 'part_cmd_1',
    command: 'python train.py',
    cwd: '/w',
    processId: null,
    status: 'inProgress',
    commandActions: [{ type: 'unknown', command: 'python train.py' }],
    aggregatedOutput,
    exitCode: null,
    durationMs: null,
  })

  // 1. Initial item start (null output).
  thread.emitItem('turn_1', makeCmdItem(null), { done: false })
  assert.equal(events.length, 1)
  assert.equal(events[0].method, 'item/started')
  assert.equal(events[0].params.item.aggregatedOutput, null)

  // 2. First output chunk.
  const chunk1 = 'Epoch 1: [##        ] 20%'
  thread.emitItem('turn_1', makeCmdItem(chunk1), { done: false })
  assert.equal(events.length, 2)
  assert.equal(events[1].method, 'item/commandExecution/outputDelta')
  assert.equal(events[1].params.delta, chunk1)

  // 3. Long incremental append (> 64 chars so prevTail anchors on the last 64 chars).
  const chunk2 = chunk1 + '\n' + 'x'.repeat(120)
  thread.emitItem('turn_1', makeCmdItem(chunk2), { done: false })
  assert.equal(events.length, 3)
  assert.equal(events[2].method, 'item/commandExecution/outputDelta')
  assert.equal(events[2].params.delta, '\n' + 'x'.repeat(120))
  assert.equal(thread.items.get('part_cmd_1').prevTail, 'x'.repeat(64))
  assert.equal(thread.items.get('part_cmd_1').len, chunk2.length)

  // 4. Another incremental append after > 64 chars.
  const chunk3 = chunk2 + '\nstep-ok'
  thread.emitItem('turn_1', makeCmdItem(chunk3), { done: false })
  assert.equal(events.length, 4)
  assert.equal(events[3].method, 'item/commandExecution/outputDelta')
  assert.equal(events[3].params.delta, '\nstep-ok')

  // 5. Terminal \r overwrite that is LONGER than state.len (would trigger tautological startsWith bug before!).
  const overwrittenLonger = 'Epoch 1: [########  ] 80%\n' + 'y'.repeat(150)
  assert.ok(overwrittenLonger.length > chunk3.length)
  thread.emitItem('turn_1', makeCmdItem(overwrittenLonger), { done: false })
  assert.equal(events.length, 5)
  assert.equal(events[4].method, 'item/started', 'overwrite replaces item aggregatedOutput instead of appending corrupted delta')
  assert.equal(events[4].params.item.aggregatedOutput, overwrittenLonger)
  assert.equal(thread.items.get('part_cmd_1').len, overwrittenLonger.length)
  assert.equal(thread.items.get('part_cmd_1').prevTail, 'y'.repeat(64))

  // 6. Incremental append resumes cleanly from the new anchor after overwrite.
  const afterOverwrite = overwrittenLonger + '\nresumed-delta'
  thread.emitItem('turn_1', makeCmdItem(afterOverwrite), { done: false })
  assert.equal(events.length, 6)
  assert.equal(events[5].method, 'item/commandExecution/outputDelta')
  assert.equal(events[5].params.delta, '\nresumed-delta')

  // 7. Terminal \r overwrite that SHRINKS total output length.
  const overwrittenShorter = 'Epoch 1: 100% done'
  thread.emitItem('turn_1', makeCmdItem(overwrittenShorter), { done: false })
  assert.equal(events.length, 7)
  assert.equal(events[6].method, 'item/started')
  assert.equal(events[6].params.item.aggregatedOutput, overwrittenShorter)
  assert.equal(thread.items.get('part_cmd_1').len, overwrittenShorter.length)
  assert.equal(thread.items.get('part_cmd_1').prevTail, overwrittenShorter)

  // 8. Final append on completion.
  const finalOut = overwrittenShorter + '\nFinished.\n'
  thread.emitItem('turn_1', { ...makeCmdItem(finalOut), status: 'completed', exitCode: 0 }, { done: true })
  assert.equal(events.length, 9)
  assert.equal(events[7].method, 'item/commandExecution/outputDelta')
  assert.equal(events[7].params.delta, '\nFinished.\n')
  assert.equal(events[8].method, 'item/completed')
  assert.equal(events[8].params.item.aggregatedOutput, finalOut)
})

// ------------------------------------------------------------------ (b) thread/list codeDesktop.parentThreadId pre-filtering

test('opencode-bridge thread/list pre-filters by codeDesktop.parentThreadId (1.x, MiMo actors, and 2.x parentID query)', async () => {
  // 1. OpenCode 1.x / MiMo: pre-filters before coldThread construction and filters loaded MiMo actors.
  const sessionsV1 = [
    { id: 'ses_root_1', directory: '/w', title: 'Root 1', time: { created: 1000, updated: 5000 } },
    { id: 'ses_child_1a', parentID: 'ses_root_1', directory: '/w', title: 'Child 1A', time: { created: 2000, updated: 4000 } },
    { id: 'ses_child_2a', parentID: 'ses_root_2', directory: '/w', title: 'Child 2A', time: { created: 3000, updated: 4500 } },
  ]
  const { bridge: bridgeV1 } = createStubBridge(MIMO_FLAVOR, async (method, route) => {
    if (method === 'GET' && route === '/experimental/session') return { body: sessionsV1, headers: new Map() }
    return []
  })
  const root1 = new LiveThread(bridgeV1, { info: { id: 'ses_root_1', directory: '/w' } })
  const root2 = new LiveThread(bridgeV1, { info: { id: 'ses_root_2', directory: '/w' } })
  const actor1 = new LiveThread(bridgeV1, { info: { id: 'ses_root_1~act1', parentID: 'ses_root_1', directory: '/w', title: 'Actor 1' }, root: root1, parent: root1, actor: 'act1' })
  const actor2 = new LiveThread(bridgeV1, { info: { id: 'ses_root_2~act2', parentID: 'ses_root_2', directory: '/w', title: 'Actor 2' }, root: root2, parent: root2, actor: 'act2' })
  bridgeV1.children.set(actor1.id, actor1)
  bridgeV1.children.set(actor2.id, actor2)

  const coldBuilt = []
  const origColdThread = bridgeV1.coldThread.bind(bridgeV1)
  bridgeV1.coldThread = (info) => {
    coldBuilt.push(info.id)
    return origColdThread(info)
  }

  const resV1 = await bridgeV1.listThreads({
    sourceKinds: ['subAgent', 'subAgentThreadSpawn'],
    codeDesktop: { parentThreadId: 'ses_root_1' },
  })
  assert.deepEqual(resV1.data.map((t) => t.id).sort(), ['ses_child_1a', 'ses_root_1~act1'])
  assert.deepEqual(coldBuilt, ['ses_child_1a'], 'coldThread skipped for non-matching parent sessions')

  // 2. OpenCode 2.x: passes parentID: parentThreadId in listThreadsPagedV2 query and pre-filters accept().
  const { bridge: bridgeV2 } = createStubBridge(withApi(FLAVORS.opencode, 'v2'))
  const pageQueries = []
  const sessionsQueries = []
  bridgeV2.v2Api = async () => ({
    page: async (route, options) => {
      pageQueries.push({ route, ...options })
      return {
        data: [
          { id: 'ses_v2_c1', parentID: 'ses_v2_p1', location: { directory: '/w' }, title: 'V2 Child 1', time: { created: 1000, updated: 3000 } },
          { id: 'ses_v2_c2', parentID: 'ses_v2_p2', location: { directory: '/w' }, title: 'V2 Child 2', time: { created: 1000, updated: 2000 } },
        ],
        next: null,
      }
    },
    sessions: async (query) => {
      sessionsQueries.push(query)
      return [
        { id: 'ses_v2_c1', parentID: 'ses_v2_p1', location: { directory: '/w' }, title: 'V2 Child 1', time: { created: 1000, updated: 3000 } },
        { id: 'ses_v2_c2', parentID: 'ses_v2_p2', location: { directory: '/w' }, title: 'V2 Child 2', time: { created: 1000, updated: 2000 } },
      ]
    },
  })

  const resV2Paged = await bridgeV2.listThreads({
    sourceKinds: ['subAgent', 'subAgentThreadSpawn'],
    codeDesktop: { parentThreadId: 'ses_v2_p1' },
  })
  assert.equal(pageQueries.length, 1)
  assert.equal(pageQueries[0].query.parentID, 'ses_v2_p1')
  assert.deepEqual(resV2Paged.data.map((t) => t.id), ['ses_v2_c1'])

  const resV2Created = await bridgeV2.listThreads({
    sourceKinds: ['subAgent', 'subAgentThreadSpawn'],
    sortKey: 'createdAt',
    codeDesktop: { parentThreadId: 'ses_v2_p1' },
  })
  assert.equal(sessionsQueries.length, 1)
  assert.equal(sessionsQueries[0].parentID, 'ses_v2_p1')
  assert.deepEqual(resV2Created.data.map((t) => t.id), ['ses_v2_c1'])
})

test('codex-app-server thread/list pre-filters header.parentSession before constructing coldRow or folding untitled transcripts', async () => {
  const stateDir = makeTmp('codex-parent-filter-')
  const input = new PassThrough()
  const output = new PassThrough()

  const coldConstructedIds = []
  const trackHeader = (raw) => Object.defineProperty({ ...raw }, 'createdAt', {
    enumerable: true,
    get() {
      coldConstructedIds.push(raw.id)
      return raw.createdAt
    },
  })

  const headers = [
    trackHeader({ id: 'sess_parent_1', cwd: '/w', createdAt: 1000 }),
    trackHeader({ id: 'sess_child_1a', cwd: '/w', origin: 'subagent', parentSession: 'sess_parent_1', createdAt: 2000 }),
    trackHeader({ id: 'sess_child_2a', cwd: '/w', origin: 'subagent', parentSession: 'sess_parent_2', createdAt: 3000 }),
    trackHeader({ id: 'sess_child_2b', cwd: '/w', origin: 'subagent', parentSession: 'sess_parent_2', createdAt: 4000 }),
  ]

  const titleSnapshotReads = []

  const services = {
    sessionQuery: {
      listSessions: async () => headers.map((header) => ({ header, live: false })),
      readTitleSnapshots: async (ids) => {
        titleSnapshotReads.push(...ids)
        return ids.map((sessionId) => ({ sessionId, title: `Title of ${sessionId}` }))
      },
    },
    sessionProjectionCache: {},
    sessionProjections: {
      get: () => ({}),
    },
  }

  const ctx = {
    codeDesktopIo: { input, output },
    logger: () => ({ warn: () => {}, info: () => {}, error: () => {}, debug: () => {} }),
    llm: {
      listProviders: () => [],
      listModels: async () => [],
    },
    agents: { get: () => undefined, list: () => [] },
    sessions: { get: () => undefined },
    sessionPersistence: {
      list: async () => headers.map((header) => ({ header, revision: 1 })),
      stat: async () => ({ revision: 1 }),
    },
    permissionPresets: {},
    get: (name) => services[name],
    on: () => () => {},
    inject: (deps, fn) => {
      if (deps.every((dep) => services[dep])) fn(ctx)
      return () => {}
    },
    effect: () => () => {},
  }

  applyCodexAppServer(ctx, { provider: 'deepseek-official', model: 'deepseek-chat', stateDir })

  const rl = readline.createInterface({ input: output })
  const nextResponse = (expectedId) => new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timed out waiting for codex-app-server response')), 3000)
    const onLine = (line) => {
      if (!line.trim()) return
      const msg = JSON.parse(line)
      if (msg.id === expectedId) {
        clearTimeout(timer)
        rl.off('line', onLine)
        resolve(msg)
      }
    }
    rl.on('line', onLine)
  })

  try {
    const pending = nextResponse(1)
    input.write(JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method: 'thread/list',
      params: {
        sourceKinds: ['subAgent', 'subAgentThreadSpawn'],
        codeDesktop: { parentThreadId: 'sess_parent_1' },
      },
    }) + '\n')
    const response = await pending
    assert.equal(response.error, undefined)
    assert.deepEqual(response.result.data.map((t) => t.id), ['sess_child_1a'])
    assert.equal(response.result.data[0].parentThreadId, 'sess_parent_1')

    // Verify coldRow construction and untitled transcript folds NEVER ran for sess_parent_2's children or root!
    assert.deepEqual([...new Set(coldConstructedIds)], ['sess_child_1a'])
    assert.deepEqual(titleSnapshotReads, ['sess_child_1a'])
  } finally {
    rl.close()
    input.end()
  }
})

// ------------------------------------------------------------------ (c1) v2/live.js O(1) streaming delta updates

test('LiveAdapterV2 updates streaming text and reasoning deltas in-place in O(1) without re-projecting completed tool outputs', () => {
  const projector = new Projector({ threadId: 'ses_live', cwd: '/w', meta: {}, mcpServers: () => [], api: 'v2' })
  const adapter = new LiveAdapterV2(projector, { sessionID: 'ses_live' })

  let writeCalls = 0
  const origWrite = adapter.write.bind(adapter)
  adapter.write = (id) => {
    writeCalls++
    return origWrite(id)
  }

  adapter.apply({ type: 'session.inbox.enqueued', data: { inboxID: 'msg_u1', item: { type: 'user', payload: { text: 'Explain' } } }, created: 100 })
  adapter.apply({ type: 'session.inbox.delivered', data: { inboxID: 'msg_u1' }, created: 101 })
  adapter.apply({ type: 'session.step.started', data: { assistantMessageID: 'msg_s1', agent: 'build', model: { id: 'm', providerID: 'p' }, started: 102 }, created: 102 })

  // Complete a large tool call in the same step before streaming reasoning & text.
  adapter.apply({ type: 'session.tool.input.started', data: { assistantMessageID: 'msg_s1', id: 'call_big', name: 'shell' }, created: 103 })
  adapter.apply({ type: 'session.tool.called', data: { assistantMessageID: 'msg_s1', id: 'call_big', input: { command: 'cat big.log' } }, created: 104 })
  adapter.apply({
    type: 'session.tool.success',
    data: { assistantMessageID: 'msg_s1', id: 'call_big', content: [{ type: 'text', text: 'L'.repeat(50_000) }], metadata: { exit: 0 } },
    created: 105,
  })

  // Stream 15 reasoning deltas: write() runs on .started and .ended, 0 times on deltas.
  adapter.apply({ type: 'session.reasoning.started', data: { assistantMessageID: 'msg_s1', ordinal: 0 }, created: 106 })
  const projectedToolBefore = projector.messages.get('msg_s1').parts[0]
  assert.equal(projectedToolBefore.type, 'tool')
  const writesBeforeReasoningDeltas = writeCalls
  for (let i = 0; i < 15; i++) {
    const changes = adapter.apply({ type: 'session.reasoning.delta', data: { assistantMessageID: 'msg_s1', ordinal: 0, delta: `r${i} ` }, created: 107 + i })
    assert.deepEqual(changes, [{ messageID: 'msg_s1', partID: 'msg_s1:reasoning:0' }])
  }
  assert.equal(writeCalls, writesBeforeReasoningDeltas, 'zero full toV1Message writes during reasoning.delta stream')
  assert.equal(projector.messages.get('msg_s1').parts[0], projectedToolBefore, 'completed tool part was not re-allocated during reasoning deltas')
  assert.equal(projector.messages.get('msg_s1').parts[1].text, Array.from({ length: 15 }, (_, i) => `r${i} `).join(''))

  adapter.apply({ type: 'session.reasoning.ended', data: { assistantMessageID: 'msg_s1', ordinal: 0, text: 'Final reasoning.' }, created: 130 })
  assert.equal(writeCalls, writesBeforeReasoningDeltas + 1, 'full write runs on reasoning.ended boundary')

  // Stream 20 text deltas: write() runs on .started and .ended, 0 times on deltas.
  adapter.apply({ type: 'session.text.started', data: { assistantMessageID: 'msg_s1', ordinal: 0 }, created: 131 })
  const projectedToolBeforeText = projector.messages.get('msg_s1').parts[0]
  const writesBeforeTextDeltas = writeCalls
  for (let i = 0; i < 20; i++) {
    const changes = adapter.apply({ type: 'session.text.delta', data: { assistantMessageID: 'msg_s1', ordinal: 0, delta: `w${i} ` }, created: 132 + i })
    assert.deepEqual(changes, [{ messageID: 'msg_s1', partID: 'msg_s1:text:0' }])
  }
  assert.equal(writeCalls, writesBeforeTextDeltas, 'zero full toV1Message writes during text.delta stream')
  assert.equal(projector.messages.get('msg_s1').parts[0], projectedToolBeforeText, 'completed tool part was not re-allocated during text deltas')
  const expectedStreamedText = Array.from({ length: 20 }, (_, i) => `w${i} `).join('')
  assert.equal(projector.messages.get('msg_s1').parts[2].text, expectedStreamedText)

  // Fallback check: if projector entry is absent, delta falls back cleanly to full write().
  projector.messages.delete('msg_s1')
  adapter.apply({ type: 'session.text.delta', data: { assistantMessageID: 'msg_s1', ordinal: 0, delta: 'tail' }, created: 155 })
  assert.equal(writeCalls, writesBeforeTextDeltas + 1)
  assert.equal(projector.messages.get('msg_s1').parts[2].text, expectedStreamedText + 'tail')

  adapter.apply({ type: 'session.text.ended', data: { assistantMessageID: 'msg_s1', ordinal: 0, text: expectedStreamedText + 'tail!' }, created: 160 })
  adapter.apply({ type: 'session.step.ended', data: { assistantMessageID: 'msg_s1', finish: 'stop', cost: 0.01, tokens: { input: 10, output: 20 } }, created: 161 })
  adapter.apply({ type: 'session.execution.succeeded', data: {}, created: 162 })

  const turns = projector.turns()
  assert.equal(turns.length, 1)
  assert.equal(turns[0].status, 'completed')
  assert.equal(turns[0].items.find((item) => item.type === 'agentMessage')?.text, expectedStreamedText + 'tail!')
  assert.deepEqual(turns[0].items.find((item) => item.type === 'reasoning')?.summary, ['Final reasoning.'])
})

// ------------------------------------------------------------------ (c2) v2/plugin.js disk I/O deduplication

test('pluginSourceV2 deduplicates tool schema WeakMap stringify, MCP_FILE mtimeMs:size reads, prompts/<id>.json writes, and rate-limits.json writes', async () => {
  const state = makeTmp('plugin-v2-dedup-')
  fs.mkdirSync(path.join(state, 'runtime', 'sessions'), { recursive: true })
  fs.writeFileSync(
    path.join(state, 'runtime', 'sessions', 'ses_p1.json'),
    JSON.stringify({ root: 'ses_p1', cwd: '/w', systemPrompt: null, instructions: 'Be concise.', rulesApplied: true }),
  )
  const mcpPath = path.join(state, 'mcp.json')
  fs.writeFileSync(mcpPath, JSON.stringify({ servers: { alpha: { type: 'local', command: ['echo'] } }, disabled: [] }))

  const pluginFile = path.join(state, 'plugin-v2.mjs')
  fs.writeFileSync(pluginFile, pluginSourceV2())
  const { default: plugin } = await import(pathToFileURL(pluginFile).href + `?t=${Date.now()}`)

  const origReadFileSync = fs.readFileSync
  const origRenameSync = fs.renameSync
  let mcpReads = 0
  let promptWrites = 0
  let rateLimitWrites = 0
  const promptsPath = path.join(state, 'runtime', 'prompts', 'ses_p1.json')
  const rateLimitsPath = path.join(state, 'runtime', 'rate-limits.json')

  fs.readFileSync = function patchedReadFileSync(target, ...rest) {
    if (String(target) === mcpPath) mcpReads++
    return origReadFileSync.call(this, target, ...rest)
  }
  fs.renameSync = function patchedRenameSync(oldPath, newPath) {
    if (String(newPath) === promptsPath) promptWrites++
    if (String(newPath) === rateLimitsPath) rateLimitWrites++
    return origRenameSync.call(this, oldPath, newPath)
  }

  let dispose
  try {
    const sessionHooks = new Map()
    dispose = await plugin.setup({
      options: { state },
      location: { directory: '/w' },
      session: {
        get: async ({ sessionID }) => ({ id: sessionID, permissions: [] }),
        hook: async (name, fn) => { sessionHooks.set(name, fn) },
      },
      tool: { hook: async () => {} },
      permission: { hook: async () => {} },
      shell: { hook: async () => {} },
      mcp: { transform: async () => {}, reload: async () => {} },
    })

    const contextHook = sessionHooks.get('context')
    const httpResponseHook = sessionHooks.get('http.response')
    assert.equal(typeof contextHook, 'function')
    assert.equal(typeof httpResponseHook, 'function')

    // Shared tool schema object with a toJSON spy to count JSON.stringify executions.
    let schemaStringifyCount = 0
    const sharedSchema = {
      type: 'object',
      properties: { query: { type: 'string', description: 'Search query' } },
      required: ['query'],
      toJSON() {
        schemaStringifyCount++
        return { type: this.type, properties: this.properties, required: this.required }
      },
    }

    const makeContextEvent = (extraTools = {}) => ({
      sessionID: 'ses_p1',
      model: { id: 'claude-sonnet-4-5', providerID: 'anthropic' },
      system: [{ type: 'text', text: 'Base system prompt.' }],
      messages: [{ role: 'user', content: [{ type: 'text', text: 'hello' }] }],
      tools: {
        grep: { description: 'Search files', input: sharedSchema },
        alpha_ping: { description: 'Ping alpha MCP', input: sharedSchema },
        ...extraTools,
      },
      options: {},
    })

    // Step 1: mcp.json was read once during setup and reused via mtimeMs:size cache; single stringify of sharedSchema; initial write of prompts/ses_p1.json.
    await contextHook(makeContextEvent())
    assert.equal(schemaStringifyCount, 1, 'sharedSchema stringified once via WeakMap even across 2 tools sharing it')
    assert.equal(mcpReads, 1, 'mcp.json read once on cold cache')
    assert.equal(promptWrites, 1, 'prompts/ses_p1.json written on step 1')
    const firstPromptDoc = JSON.parse(origReadFileSync(promptsPath, 'utf8'))
    assert.equal(firstPromptDoc.contextBreakdown.mcpTools[0].serverName, 'alpha')

    // Step 2 & Step 3 (unchanged prompt, tools, and mcp.json): 0 schema stringifies, 0 mcp.json reads, 0 prompt rewrites!
    await new Promise((resolve) => setTimeout(resolve, 10))
    await contextHook(makeContextEvent())
    await contextHook(makeContextEvent())
    assert.equal(schemaStringifyCount, 1, 'WeakMap prevented re-stringifying unchanged tool.input schema')
    assert.equal(mcpReads, 1, 'mtimeMs:size cache prevented re-reading unchanged mcp.json')
    assert.equal(promptWrites, 1, 'identical serialized prompt skipped synchronous atomic rewrite')
    assert.equal(JSON.parse(origReadFileSync(promptsPath, 'utf8')).at, firstPromptDoc.at)

    // Step 4: update mcp.json (new size/mtime) and add a new tool -> mcp.json re-read once and prompts/ses_p1.json updated.
    fs.writeFileSync(
      mcpPath,
      JSON.stringify({ servers: { alpha: { type: 'local' }, beta_srv: { type: 'local', command: ['echo', 'b'] } }, disabled: [] }),
    )
    const secondSchema = { type: 'object', properties: { id: { type: 'number' } } }
    await contextHook(makeContextEvent({ beta_srv_lookup: { description: 'Lookup beta', input: secondSchema } }))
    assert.equal(mcpReads, 2, 'modified mcp.json re-read once')
    assert.equal(promptWrites, 2, 'changed tool set triggered prompt file update')
    const updatedPromptDoc = JSON.parse(origReadFileSync(promptsPath, 'utf8'))
    assert.ok(updatedPromptDoc.contextBreakdown.mcpTools.some((t) => t.serverName === 'beta_srv'))

    // Rate-limit deduplication tests: percentages/windows match and resetsAt drift <= 5000ms skips synchronous rewrite.
    const fireCodexRateHeaders = (headers, providerID = 'openai') => httpResponseHook({
      model: { providerID, id: 'gpt-5' },
      response: { headers },
    })

    await fireCodexRateHeaders({
      'x-codex-plan-type': 'pro',
      'x-codex-primary-used-percent': '22.5',
      'x-codex-primary-window-minutes': '300',
      'x-codex-primary-reset-at': '1700003600',
      'x-codex-secondary-used-percent': '45.0',
      'x-codex-secondary-window-minutes': '10080',
      'x-codex-secondary-reset-at': '1700600000',
    })
    assert.equal(rateLimitWrites, 1, 'initial rate-limits.json write')

    // Drift of +4s (4000ms) on primary and -5s (5000ms) on secondary -> both <= 5000ms, skipped!
    await fireCodexRateHeaders({
      'x-codex-plan-type': 'pro',
      'x-codex-primary-used-percent': '22.5',
      'x-codex-primary-window-minutes': '300',
      'x-codex-primary-reset-at': '1700003604',
      'x-codex-secondary-used-percent': '45.0',
      'x-codex-secondary-window-minutes': '10080',
      'x-codex-secondary-reset-at': '1700599995',
    })
    assert.equal(rateLimitWrites, 1, 'resetsAt drift <= 5000ms skipped rewrite')

    // Drift of +6s (6000ms > 5000ms) -> triggers rewrite!
    await fireCodexRateHeaders({
      'x-codex-plan-type': 'pro',
      'x-codex-primary-used-percent': '22.5',
      'x-codex-primary-window-minutes': '300',
      'x-codex-primary-reset-at': '1700003606',
      'x-codex-secondary-used-percent': '45.0',
      'x-codex-secondary-window-minutes': '10080',
      'x-codex-secondary-reset-at': '1700600000',
    })
    assert.equal(rateLimitWrites, 2, 'resetsAt drift > 5000ms triggered rewrite')

    // Percentage change -> triggers rewrite!
    await fireCodexRateHeaders({
      'x-codex-plan-type': 'pro',
      'x-codex-primary-used-percent': '23.0',
      'x-codex-primary-window-minutes': '300',
      'x-codex-primary-reset-at': '1700003606',
      'x-codex-secondary-used-percent': '45.0',
      'x-codex-secondary-window-minutes': '10080',
      'x-codex-secondary-reset-at': '1700600000',
    })
    assert.equal(rateLimitWrites, 3, 'usedPercent change triggered rewrite')

    // Independent providerID tracking (anthropic vs openai).
    await httpResponseHook({
      model: { providerID: 'anthropic', id: 'claude-sonnet-4-5' },
      response: {
        headers: {
          'anthropic-ratelimit-unified-5h-utilization': '0.15',
          'anthropic-ratelimit-unified-5h-reset': '1700007200',
          'anthropic-ratelimit-unified-7d-utilization': '0.30',
          'anthropic-ratelimit-unified-7d-reset': '1700600000',
        },
      },
    })
    assert.equal(rateLimitWrites, 4, 'first anthropic quota written')

    await httpResponseHook({
      model: { providerID: 'anthropic', id: 'claude-sonnet-4-5' },
      response: {
        headers: {
          'anthropic-ratelimit-unified-5h-utilization': '0.15',
          'anthropic-ratelimit-unified-5h-reset': '1700007203',
          'anthropic-ratelimit-unified-7d-utilization': '0.30',
          'anthropic-ratelimit-unified-7d-reset': '1700599998',
        },
      },
    })
    assert.equal(rateLimitWrites, 4, 'anthropic quota within 5000ms drift skipped')

    // Periodic updatedAt refresh (>= 5m) & deleted-file recovery so Bridge 15m RATE_LIMIT_FRESH_MS never expires active quotas.
    const realDateNow = Date.now
    let fakeNow = realDateNow()
    Date.now = () => fakeNow
    try {
      // Advance 5 minutes with unchanged fixed-epoch anthropic headers -> refreshes updatedAt on disk.
      fakeNow += 5 * 60 * 1000
      await httpResponseHook({
        model: { providerID: 'anthropic', id: 'claude-sonnet-4-5' },
        response: {
          headers: {
            'anthropic-ratelimit-unified-5h-utilization': '0.15',
            'anthropic-ratelimit-unified-5h-reset': '1700007200',
            'anthropic-ratelimit-unified-7d-utilization': '0.30',
            'anthropic-ratelimit-unified-7d-reset': '1700600000',
          },
        },
      })
      assert.equal(rateLimitWrites, 5, 'periodic 5m refresh rewrites rate-limits.json even when fixed quota headers are unchanged')
      const refreshedDoc = JSON.parse(origReadFileSync(rateLimitsPath, 'utf8'))
      assert.equal(refreshedDoc.providers.anthropic.updatedAt, fakeNow)

      // Within the new 5m window (+4m), unchanged headers are skipped again.
      fakeNow += 4 * 60 * 1000
      await httpResponseHook({
        model: { providerID: 'anthropic', id: 'claude-sonnet-4-5' },
        response: {
          headers: {
            'anthropic-ratelimit-unified-5h-utilization': '0.15',
            'anthropic-ratelimit-unified-5h-reset': '1700007200',
            'anthropic-ratelimit-unified-7d-utilization': '0.30',
            'anthropic-ratelimit-unified-7d-reset': '1700600000',
          },
        },
      })
      assert.equal(rateLimitWrites, 5, 'unchanged quota within <5m refresh window is still deduplicated')

      // Delete rate-limits.json while still inside the <5m refresh window -> immediately recovers file on next response.
      fs.unlinkSync(rateLimitsPath)
      assert.equal(fs.existsSync(rateLimitsPath), false)
      await httpResponseHook({
        model: { providerID: 'anthropic', id: 'claude-sonnet-4-5' },
        response: {
          headers: {
            'anthropic-ratelimit-unified-5h-utilization': '0.15',
            'anthropic-ratelimit-unified-5h-reset': '1700007200',
            'anthropic-ratelimit-unified-7d-utilization': '0.30',
            'anthropic-ratelimit-unified-7d-reset': '1700600000',
          },
        },
      })
      assert.equal(rateLimitWrites, 6, 'missing rate-limits.json recovered immediately despite unchanged quota within <5m')
      assert.equal(fs.existsSync(rateLimitsPath), true)
      assert.equal(JSON.parse(origReadFileSync(rateLimitsPath, 'utf8')).providers.anthropic.updatedAt, fakeNow)
    } finally {
      Date.now = realDateNow
    }
  } finally {
    fs.readFileSync = origReadFileSync
    fs.renameSync = origRenameSync
    if (typeof dispose === 'function') dispose()
  }
})

// ------------------------------------------------------------------ MiMo workflow SSE push + updatedAt transcript gating

test('MiMo workflow watching: immediate fetch on workflow.phase/finished, 2500ms fallback timer, and updatedAt transcript gating', async () => {
  const runID = 'wf_0123456789abcdefghijklmnop'
  let rowState = { runID, name: 'deploy', status: 'running', running: 1, succeeded: 0, failed: 0, updatedAt: 1000 }
  let structureFetches = 0
  let transcriptFetches = 0

  const { bridge } = createStubBridge(MIMO_FLAVOR, async (method, route) => {
    if (method === 'GET' && route === '/workflows') return [rowState]
    if (method === 'GET' && route === `/workflows/${runID}/structure`) {
      structureFetches++
      return { nodes: [{ id: 'p1', type: 'phase', title: 'Build' }, { id: 'a1', type: 'agent', phaseId: 'p1', label: 'Builder', status: rowState.status === 'running' ? 'running' : 'succeeded' }] }
    }
    if (method === 'GET' && route === `/workflows/${runID}/transcript`) {
      transcriptFetches++
      return { transcript: [{ kind: 'log', text: `log-${transcriptFetches}` }] }
    }
    return {}
  })

  const thread = new LiveThread(bridge, { info: { id: 'ses_wf', directory: '/w' } })
  thread.emit = () => {}
  thread.turnOf.set('msg_1', 'turn_1')

  // Seed a foreground running workflow part first to test SSE push on workflow.phase / workflow.finished + 2500ms timer.
  const fgPart = {
    id: 'part_wf_fg',
    messageID: 'msg_1',
    sessionID: 'ses_wf',
    type: 'tool',
    tool: 'workflow',
    callID: 'call_wf_fg',
    state: { status: 'running', input: { operation: 'run', name: 'deploy' }, metadata: { runID }, time: { start: 900 } },
  }
  thread.projector.load([{ info: { id: 'msg_1', sessionID: 'ses_wf', role: 'assistant', time: { created: 900 } }, parts: [fgPart] }])

  const origSetInterval = globalThis.setInterval
  const intervals = []
  globalThis.setInterval = (fn, ms, ...args) => {
    intervals.push(ms)
    return origSetInterval(fn, ms, ...args)
  }
  try {
    const fgItem = thread.projector.itemOf(fgPart, thread.projector.messages.get('msg_1'))
    thread.watchWorkflow(runID, fgPart, fgItem.workflowRun)
    assert.deepEqual(intervals, [2500], 'fallback polling timer relaxed to 2500ms')

    // Foreground workflow.phase triggers immediate fetchWorkflows([runID]).
    assert.equal(structureFetches, 0)
    thread.onWorkflowEvent('workflow.phase', { runID })
    await new Promise((resolve) => setTimeout(resolve, 10))
    assert.equal(structureFetches, 1, 'workflow.phase immediately triggered fetchWorkflows')

    // Background followed run: test updatedAt transcript gating across non-terminal vs terminal polls.
    const bgPart = {
      ...fgPart,
      state: { status: 'completed', input: { operation: 'run', name: 'deploy', async: true }, output: runID, metadata: { runID }, time: { start: 900, end: 950 } },
    }
    thread.projector.load([{ info: { id: 'msg_1', sessionID: 'ses_wf', role: 'assistant', time: { created: 900 } }, parts: [bgPart] }])
    const bgItem = thread.projector.itemOf(bgPart, thread.projector.messages.get('msg_1'))
    thread.watchWorkflow(runID, bgPart, bgItem.workflowRun)

    // Poll 1 (updatedAt: 1000, status: running) -> fetches structure + transcript.
    await thread.fetchWorkflows([runID])
    assert.equal(transcriptFetches, 1)

    // Poll 2 (updatedAt: 1000 unchanged, status: running) -> skips /transcript!
    await thread.fetchWorkflows([runID])
    assert.equal(transcriptFetches, 1, 'unchanged updatedAt on non-terminal workflow skipped /transcript')

    // Poll 3 (updatedAt: 2000 changed, status: running) -> fetches /transcript!
    rowState = { ...rowState, updatedAt: 2000 }
    await thread.fetchWorkflows([runID])
    assert.equal(transcriptFetches, 2, 'changed updatedAt fetched /transcript')

    // Poll 4 (updatedAt: 2000 unchanged, status: completed terminal via workflow.finished) -> fetches final /transcript!
    rowState = { ...rowState, status: 'completed', running: 0, succeeded: 1, updatedAt: 2000 }
    thread.onWorkflowEvent('workflow.finished', { runID })
    await new Promise((resolve) => setTimeout(resolve, 10))
    assert.equal(transcriptFetches, 3, 'terminal workflow status fetched final /transcript even with same updatedAt')
  } finally {
    globalThis.setInterval = origSetInterval
    thread.close('done')
  }
})

test('codex-app-server apply does not read un-injected ctx.codeDesktopIo directly on a strict Cordis Context proxy', async () => {
  const input = new PassThrough()
  const output = new PassThrough()
  const stateDir = makeTmp('codex-cordis-proxy-')
  const services = { codeDesktopIo: { input, output } }
  const target = {
    logger: () => ({ warn: () => {}, info: () => {}, error: () => {}, debug: () => {} }),
    llm: { listProviders: () => [], listModels: async () => [] },
    agents: { get: () => undefined, list: () => [] },
    sessions: { get: () => undefined },
    sessionPersistence: { list: async () => [], stat: async () => ({ revision: 1 }) },
    permissionPresets: {},
    get: (name) => services[name],
    on: () => () => {},
    inject: () => () => {},
    effect: () => () => {},
  }
  // Mirrors @deepseek-ai/cordis ReflectService.handler.get: un-declared properties throw instead of returning undefined.
  const strictCtx = new Proxy(target, {
    get(obj, prop, receiver) {
      if (typeof prop === 'symbol' || Object.hasOwn(obj, prop)) return Reflect.get(obj, prop, receiver)
      throw new Error(`cannot get property "${String(prop)}" without inject`)
    },
  })

  applyCodexAppServer(strictCtx, { provider: 'deepseek-official', model: 'deepseek-chat', stateDir })

  const rl = readline.createInterface({ input: output })
  try {
    const response = new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('initialize timed out')), 3000)
      rl.once('line', (line) => { clearTimeout(timer); resolve(JSON.parse(line)) })
    })
    input.write(JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { clientInfo: { name: 'test', version: '0.3.1' } } }) + '\n')
    const msg = await response
    assert.equal(msg.id, 1)
    assert.equal(msg.result?.engine, 'deepseek-harness')
  } finally {
    rl.close()
    input.end()
    output.end()
  }
})
