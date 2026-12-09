// Comprehensive parity tests for the Antigravity → OpenCode feature sync:
//   1. Command summary (v2 shell schema description inject/strip, projection description & processId, 1.x pending skip)
//   2. To Do List (projection.plan() for todowrite / code_desktop_update_plan / code_desktop_wrap_up, v2 subagent MAIN_ONLY_TOOLS strip)
//   3. Progress narration (OPENCODE_PROGRESS_NOTE for all models, KV-cache safe splitSessionText, subagent/workflow/custom exclusions)
//   4. Compaction (1.x + 2.x compactInstructions injection, preTokens/postTokens computation, 1.x summary usage fill)
//   5. v2 contextUsage (contextBreakdown in runtime/prompts/<id>.json + codeDesktop/contextUsage/read)
//   6. v2 backgroundTerminals (thread/backgroundTerminals/list & terminate via V2Api /api/shell)
//   7. v2 rateLimits + RateLimitWatch (http.response x-codex-* & anthropic-ratelimit-unified-* capture, readRateLimits, push on change)
//   8. v2 MCP Elicitation (form-mode & URL-mode schema conversion, answer formatting, and end-to-end card bridging)
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { EventEmitter } from 'node:events'
import { PassThrough } from 'node:stream'
import { pathToFileURL } from 'node:url'
import { FLAVORS, withApi } from '../packages/opencode-bridge/src/flavor.js'
import { Bridge, LiveThread, OPENCODE_PROGRESS_NOTE, opencodeNeedsProgressNote } from '../packages/opencode-bridge/src/index.js'
import { Projector, describeShellCommand, toolItem } from '../packages/opencode-bridge/src/projection.js'
import { pluginSource } from '../packages/opencode-bridge/src/plugin.js'
import { PLUGIN_ID, pluginSourceV2, splitSessionText } from '../packages/opencode-bridge/src/v2/plugin.js'
import { MAIN_ONLY_APP_TOOLS, rewriteAppToolReminder } from '../packages/opencode-bridge/src/app-tools.js'
import { wildcardMatch } from '../packages/opencode-bridge/src/policy.js'
import { promptBodyV2, promptInputV2 } from '../packages/opencode-bridge/src/v2/live.js'
import { RateLimitWatch } from '../packages/opencode-bridge/src/rate-limit-watch.js'
import { DECLINED_V2, DISMISSED_V2, elicitationAnswerV2, elicitationSchemaOfFormV2 } from '../packages/opencode-bridge/src/v2/asks.js'
import { toV1Messages } from '../packages/opencode-bridge/src/v2/history.js'
import { createV2Fake, noClaude } from './fixtures/v2-fake.mjs'
import { assistant, compaction, idle, text, user } from './fixtures/v2-history.mjs'

const made = []
const tmp = () => {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'ocb-parity-')))
  made.push(dir)
  return dir
}
test.after(() => { for (const dir of made) fs.rmSync(dir, { recursive: true, force: true }) })

const OC2 = withApi(FLAVORS.opencode, 'v2')
const MODEL = { id: 'claude-sonnet-4-5', providerID: 'anthropic', limit: { context: 200000, output: 16000 } }

async function loadPluginV1(state) {
  const file = path.join(state, `plugin-v1-${Math.random().toString(36).slice(2)}.mjs`)
  fs.writeFileSync(file, pluginSource())
  const prev = process.env.CODE_DESKTOP_OPENCODE_STATE
  process.env.CODE_DESKTOP_OPENCODE_STATE = state
  try {
    const mod = await import(pathToFileURL(file).href)
    return await mod.CodeDesktop()
  } finally {
    if (prev === undefined) delete process.env.CODE_DESKTOP_OPENCODE_STATE
    else process.env.CODE_DESKTOP_OPENCODE_STATE = prev
  }
}

async function loadPluginV2(state) {
  const dir = path.join(state, 'opencode-plugin', PLUGIN_ID)
  fs.mkdirSync(dir, { recursive: true })
  const file = path.join(dir, `index-${Math.random().toString(36).slice(2)}.mjs`)
  fs.writeFileSync(file, pluginSourceV2())
  return (await import(pathToFileURL(file).href)).default
}

function fakeCtxV2(state, { sessions = {}, options = {} } = {}) {
  const hooks = {}
  const transforms = {}
  const registration = { dispose: async () => {} }
  const domain = (name) => ({ hook: async (hook, callback, opts) => { (hooks[`${name}.${hook}`] ??= []).push({ callback, opts }); return registration } })
  return {
    hooks,
    transforms,
    ctx: {
      options: { state, wrapper: path.join(state, 'runtime', 'shell-v2', 'zsh'), ...options },
      location: { directory: '/work', project: {} },
      session: { ...domain('session'), get: async ({ sessionID }) => { if (!sessions[sessionID]) throw new Error('not found'); return sessions[sessionID] } },
      tool: domain('tool'),
      permission: domain('permission'),
      shell: domain('shell'),
      mcp: { transform: async (callback) => { transforms.mcp = callback; return registration } },
    },
  }
}

const writeRuntime = (state, id, value) => {
  fs.mkdirSync(path.join(state, 'runtime', 'sessions'), { recursive: true })
  fs.writeFileSync(path.join(state, 'runtime', 'sessions', `${id}.json`), JSON.stringify(value))
}
const fire = async (hooks, name, event) => { for (const { callback } of hooks[name] ?? []) await callback(event); return event }
const instructionPart = (sources) => ({ type: 'text', text: sources.map((source) => source.text).join('\n\n'), metadata: { experimental: { instructions: sources } } })

function fakeChild() {
  const child = new EventEmitter()
  child.stdin = new PassThrough()
  child.stdout = new PassThrough()
  child.stderr = new PassThrough()
  child.pid = 4321
  child.exitCode = null
  child.kill = (signal) => { setImmediate(() => { if (child.exitCode === null) { child.exitCode = -1; child.emit('exit', null, signal) } }); return true }
  child.stdin.on('finish', () => setImmediate(() => { if (child.exitCode === null) { child.exitCode = 0; child.emit('exit', 0, null) } }))
  setImmediate(() => child.stdout.write(JSON.stringify({ url: 'http://127.0.0.1:4096' }) + '\n'))
  return child
}

const until = async (condition, what = 'condition', ms = 3000) => {
  const end = Date.now() + ms
  while (!condition()) {
    if (Date.now() > end) throw new Error(`timed out waiting for ${what}`)
    await new Promise((resolve) => setTimeout(resolve, 2))
  }
}
const settle = (ms = 20) => new Promise((resolve) => setTimeout(resolve, ms))

async function v2Bridge() {
  const fake = createV2Fake({ cwd: '/home' })
  fake.state.models = [{ id: 'claude-sonnet-4-5', providerID: 'anthropic', name: 'Claude Sonnet 4.5', capabilities: { tools: true, input: ['text'], output: ['text'] }, variants: [], cost: [{ input: 3, output: 15 }], limit: { context: 200000, output: 16000 }, enabled: true }]
  fake.state.providers = [{ id: 'anthropic', name: 'Anthropic', activation: 'enabled', package: 'aisdk:@ai-sdk/anthropic' }]
  fake.state.defaultModel = fake.state.models[0]
  fake.state.agents = [{ id: 'build', name: 'Build', mode: 'primary', permissions: [] }]
  const home = tmp()
  const bridge = new Bridge({
    flavor: OC2,
    binary: '/opt/opencode',
    stateDir: path.join(home, 'state'),
    env: { HOME: home, XDG_DATA_HOME: path.join(home, 'data'), XDG_CONFIG_HOME: path.join(home, 'xdg'), SHELL: '/bin/zsh', PATH: '/usr/bin:/bin' },
    input: new PassThrough(),
    output: new PassThrough(),
  })
  bridge.v2.fetch = fake.fetch
  bridge.v2.claude = noClaude()
  bridge.v2.spawn = (command, args, options) => { fake.serve(options.env); return fakeChild() }
  bridge.v2.claimMs = 60
  bridge.v2.resyncMs = 1
  const notes = []
  bridge.notify = (method, params) => notes.push({ method, params })
  bridge.log = () => {}
  const cards = []
  let seqNo = 0
  bridge.transport.request = (method, params) => {
    const card = { id: ++seqNo, method, params }
    card.promise = new Promise((resolve, reject) => { card.answer = resolve; card.reject = reject })
    cards.push(card)
    return { id: card.id, promise: card.promise }
  }
  bridge.transport.abandon = (id, why) => {
    const card = cards.find((entry) => entry.id === id)
    if (card && !card.withdrawn) { card.withdrawn = why; card.reject(new Error(why)) }
    return true
  }
  let initialResync = false
  const origResync = bridge.resync.bind(bridge)
  bridge.resync = () => { initialResync = true; return origResync() }
  await bridge.ensureServer()
  await until(() => fake.openStreams > 0 && initialResync, 'the event stream')
  await settle(10)
  return { bridge, fake, home, notes, cards }
}

function stubV1Bridge() {
  const dir = tmp()
  const notes = []
  const bridge = new Bridge({
    flavor: FLAVORS.opencode,
    binary: '/usr/bin/opencode',
    stateDir: dir,
    env: { HOME: dir, XDG_DATA_HOME: path.join(dir, 'data'), XDG_CONFIG_HOME: path.join(dir, 'xdg'), SHELL: '/bin/zsh', PATH: '/usr/bin:/bin' },
    input: new PassThrough(),
    output: new PassThrough(),
  })
  bridge.notify = (method, params) => notes.push({ method, params })
  bridge.log = () => {}
  bridge.api = async () => ({})
  return { bridge, notes }
}

// ------------------------------------------------------------------ 1. Command summary

test('1. command summary: v2 plugin injects shell description schema and strips description in tool.execute.before', async () => {
  const state = tmp()
  const plugin = await loadPluginV2(state)
  const { ctx, hooks } = fakeCtxV2(state)
  await plugin.setup(ctx)
  writeRuntime(state, 'ses_cmd', { root: 'ses_cmd', cwd: '/work' })

  const contextEvent = await fire(hooks, 'session.context', {
    sessionID: 'ses_cmd',
    agent: 'build',
    model: MODEL,
    system: [{ type: 'text', text: 'System.' }],
    messages: [],
    options: {},
    tools: {
      shell: {
        description: 'Run a shell command',
        input: { type: 'object', properties: { command: { type: 'string' } }, required: ['command'] },
      },
      read: {
        description: 'Read a file',
        input: { type: 'object', properties: { path: { type: 'string' } }, required: ['path'] },
      },
    },
  })
  assert.equal(contextEvent.tools.shell.input.properties.description.type, 'string')
  assert.match(contextEvent.tools.shell.input.properties.description.description, /3-8 word/i)
  assert.deepEqual(contextEvent.tools.shell.input.required, ['description', 'command'])
  assert.match(contextEvent.tools.shell.description, /imperative 'description'/i)
  assert.equal('description' in contextEvent.tools.read.input.properties, false)

  // claude-agent provider must not have shell schema mutated.
  const claudeEvent = await fire(hooks, 'session.context', {
    sessionID: 'ses_cmd',
    agent: 'build',
    model: { id: 'sonnet', providerID: 'claude-agent' },
    system: [],
    messages: [],
    options: {},
    tools: { shell: { input: { type: 'object', properties: { command: { type: 'string' } }, required: ['command'] } } },
  })
  assert.equal('description' in claudeEvent.tools.shell.input.properties, false)

  // tool.execute.before strips description from shell input before execution, leaving other tools untouched.
  const shellExec = await fire(hooks, 'tool.execute.before', {
    tool: 'shell',
    input: { command: 'git status', description: 'Check git status', timeout: 5000 },
  })
  assert.deepEqual(shellExec.input, { command: 'git status', timeout: 5000 })
  assert.equal('description' in shellExec.input, false)

  const readExec = await fire(hooks, 'tool.execute.before', {
    tool: 'read',
    input: { filePath: '/work/a.js', description: 'Keep on non-shell tool' },
  })
  assert.deepEqual(readExec.input, { filePath: '/work/a.js', description: 'Keep on non-shell tool' })

  // OpenCode's own input repair removes the undeclared description before tool.execute.before, so whether the model
  // passed it is read in the context hook from the call's original input; the next tool result carries the reminder.
  const shellTools = () => ({ shell: { description: 'Run a shell command', input: { type: 'object', properties: { command: { type: 'string' } }, required: ['command'] } } })
  const step = (id, input) => [
    { id, role: 'assistant', content: [{ type: 'tool-call', id: `call_${id}`, name: 'shell', input }] },
    { role: 'tool', content: [{ type: 'tool-result', id: `call_${id}`, name: 'shell' }] },
  ]
  const afterStep = async (messages) => {
    await fire(hooks, 'session.context', { sessionID: 'ses_cmd', agent: 'build', model: MODEL, system: [], messages, options: {}, tools: shellTools() })
    await fire(hooks, 'tool.execute.before', { id: 'call_next', sessionID: 'ses_cmd', tool: 'shell', input: { command: 'echo next' } })
    return fire(hooks, 'tool.execute.after', { id: 'call_next', sessionID: 'ses_cmd', tool: 'shell', status: 'completed', result: { content: [{ type: 'text', text: 'next\n' }] } })
  }
  const prompt = { id: 'msg_u', role: 'user', content: [{ type: 'text', text: 'go' }] }
  const afterPresent = await afterStep([prompt, ...step('msg_a1', { command: 'echo ok', description: 'Print ok' })])
  assert.equal(afterPresent.result.content.length, 1)
  const afterMissing = await afterStep([prompt, ...step('msg_a1', { command: 'echo ok', description: 'Print ok' }), ...step('msg_a2', { command: 'echo hi' })])
  assert.equal(afterMissing.result.content.length, 2)
  assert.match(afterMissing.result.content[1].text, /<system-reminder>.*required 'description' parameter/i)
})

test('1. command summary: projection.js maps shell input.description, fallback summaries, and background-only processId', () => {
  // True background shell (background: true) exposes processId; explicit description wins.
  const bgPart = {
    id: 'msg_a1:tool:call_1',
    type: 'tool',
    tool: 'shell',
    callID: 'call_1',
    state: {
      status: 'running',
      input: { command: 'npm test', description: '  Run unit tests  ', cwd: 'sub', background: true },
      metadata: { shellID: 'sh_bg_42', status: 'running' },
    },
  }
  const bgItem = toolItem(bgPart, { threadId: 'ses_1', cwd: '/work', api: 'v2' })
  assert.equal(bgItem.type, 'commandExecution')
  assert.equal(bgItem.command, 'npm test')
  assert.equal(bgItem.description, 'Run unit tests')
  assert.equal(bgItem.processId, 'sh_bg_42')
  assert.equal(bgItem.cwd, '/work/sub')
  assert.equal(bgItem.status, 'inProgress')

  // Pipe-fed PTY / macOS app binary / osascript / log-truncate fallbacks and tool-reminder stripping.
  assert.equal(
    describeShellCommand("cd /tmp && printf 'q\\n' | /Applications/Clipboard.app/Contents/MacOS/Clipboard tui 2>&1 | sed 's/x//g' | head -60"),
    'Run Clipboard tui',
  )
  assert.equal(
    describeShellCommand("cd /tmp && printf 'q\\n' | script -q /dev/null /Applications/Clipboard.app/Contents/MacOS/Clipboard tui 2>&1 | sed 's/x//g' | tail -70"),
    'Run Clipboard tui',
  )
  assert.equal(
    describeShellCommand(': > ~/Library/Logs/Clipboard.log; /Applications/Clipboard.app/Contents/MacOS/Clipboard start'),
    'Run Clipboard start',
  )
  assert.equal(
    describeShellCommand("osascript -e 'tell application \"System Events\" to key code 0'"),
    'Run AppleScript',
  )
  const strippedItem = toolItem(
    {
      id: 'msg_a1:tool:call_rem',
      type: 'tool',
      tool: 'shell',
      state: {
        status: 'completed',
        input: { command: 'echo hi' },
        output: "hi\n\n<system-reminder>Next time you call 'shell', always include the required 'description' parameter.</system-reminder>",
        metadata: { exit: 0 },
      },
    },
    { threadId: 'ses_1', cwd: '/work', api: 'v2' },
  )
  assert.equal(strippedItem.aggregatedOutput, 'hi')

  // Ordinary foreground shell with metadata.shellID (status: 'completed', no background: true) keeps processId: null
  // and synthesizes a clean imperative fallback description when the model omitted description.
  const fgPart = {
    id: 'msg_a1:tool:call_2',
    type: 'tool',
    tool: 'shell',
    callID: 'call_2',
    state: {
      status: 'completed',
      input: { command: 'cd /work/LDBShotLow && ./tools/notarize.sh > /tmp/nlog2 2>&1; echo exit=$?; tail -6 /tmp/nlog2' },
      metadata: { shellID: 'sh_fg_99', status: 'completed', exit: 0 },
    },
  }
  const fgItem = toolItem(fgPart, { threadId: 'ses_1', cwd: '/work', api: 'v2' })
  assert.equal(fgItem.processId, null)
  assert.equal(fgItem.description, 'Run notarize.sh')

  // Sensitive commands must never leak secrets in fallback descriptions.
  const secretItem = toolItem({
    id: 'msg_a1:tool:call_3',
    type: 'tool',
    tool: 'shell',
    callID: 'call_3',
    state: { status: 'completed', input: { command: 'cat ~/.ssh/id_rsa' }, metadata: { exit: 0 } },
  }, { threadId: 'ses_1', cwd: '/work', api: 'v2' })
  assert.equal(secretItem.description, undefined)
})

test('1. command summary: OpenCode 1.x onPart skips empty pending bash parts and emits item/started once running arrives', () => {
  const { bridge, notes } = stubV1Bridge()
  const thread = new LiveThread(bridge, { info: { id: 'ses_v1', directory: '/work' } })
  thread.activeTurn = { id: 'msg_u1', startedMs: 1000, kind: 'turn' }
  thread.turnOf.set('msg_a1', 'msg_u1')
  thread.projector.upsertMessage({ id: 'msg_a1', role: 'assistant', parentID: 'msg_u1', time: { created: 1001 } })

  // Pending bash part with empty input (args still streaming) is skipped.
  thread.onPart({
    id: 'prt_bash_1',
    sessionID: 'ses_v1',
    messageID: 'msg_a1',
    type: 'tool',
    tool: 'bash',
    callID: 'call_bash_1',
    state: { status: 'pending', input: {} },
  })
  assert.equal(notes.filter((note) => note.method === 'item/started').length, 0)

  // Pending todowrite part with empty input is also skipped.
  thread.onPart({
    id: 'prt_todo_1',
    sessionID: 'ses_v1',
    messageID: 'msg_a1',
    type: 'tool',
    tool: 'todowrite',
    callID: 'call_todo_1',
    state: { status: 'pending', input: {} },
  })
  assert.equal(notes.filter((note) => note.method === 'item/started').length, 0)

  // Once running arrives with real command + description, item/started emits with both.
  thread.onPart({
    id: 'prt_bash_1',
    sessionID: 'ses_v1',
    messageID: 'msg_a1',
    type: 'tool',
    tool: 'bash',
    callID: 'call_bash_1',
    state: { status: 'running', input: { command: 'git diff --stat', description: 'Inspect changed files' } },
  })
  const started = notes.filter((note) => note.method === 'item/started')
  assert.equal(started.length, 1)
  assert.equal(started[0].params.item.type, 'commandExecution')
  assert.equal(started[0].params.item.command, 'git diff --stat')
  assert.equal(started[0].params.item.description, 'Inspect changed files')
})

// ------------------------------------------------------------------ 2. To Do List

test('2. To Do List: projector.plan() handles todowrite (completed only, prefers metadata.todos), update_plan (full + incremental), and wrap_up', () => {
  const projector = new Projector({ threadId: 'ses_plan', cwd: '/work', mcpServers: () => ['code_desktop'] })
  projector.upsertMessage({ id: 'msg_u1', role: 'user', time: { created: 1 } })
  projector.upsertMessage({ id: 'msg_a1', role: 'assistant', parentID: 'msg_u1', time: { created: 2 } })

  // Incomplete todowrite is ignored.
  projector.upsertPart({
    id: 'p1', messageID: 'msg_a1', type: 'tool', tool: 'todowrite',
    state: { status: 'running', input: { todos: [{ content: 'Not yet', status: 'in_progress' }] } },
  })
  assert.equal(projector.plan(), null)

  // Completed todowrite prefers metadata.todos over input.todos and marks cancelled as abandoned.
  projector.upsertPart({
    id: 'p1', messageID: 'msg_a1', type: 'tool', tool: 'todowrite',
    state: {
      status: 'completed',
      input: { todos: [{ content: 'From input', status: 'pending' }] },
      metadata: {
        todos: [
          { content: 'From metadata 1', status: 'completed' },
          { content: 'From metadata 2', status: 'in_progress' },
          { content: 'Dropped step', status: 'cancelled' },
        ],
      },
    },
  })
  assert.deepEqual(projector.plan(), [
    { step: 'From metadata 1', status: 'completed' },
    { step: 'From metadata 2', status: 'inProgress' },
    { step: 'Dropped step', status: 'completed', codeDesktop: { state: 'abandoned' } },
  ])

  // code_desktop_update_plan with items missing or invalid scope is ignored (rejected by ccd_turn handler).
  projector.upsertPart({
    id: 'p2_missing_scope', messageID: 'msg_a1', type: 'tool', tool: 'code_desktop_update_plan',
    state: {
      status: 'completed',
      input: {
        items: [{ content: 'Should be ignored', status: 'in_progress' }],
      },
    },
  })
  projector.upsertPart({
    id: 'p2_invalid_scope', messageID: 'msg_a1', type: 'tool', tool: 'code_desktop_update_plan',
    state: {
      status: 'completed',
      input: {
        scope: 'invalid_scope',
        items: [{ content: 'Also ignored', status: 'in_progress' }],
      },
    },
  })
  assert.deepEqual(projector.plan(), [
    { step: 'From metadata 1', status: 'completed' },
    { step: 'From metadata 2', status: 'inProgress' },
    { step: 'Dropped step', status: 'completed', codeDesktop: { state: 'abandoned' } },
  ])

  // code_desktop_update_plan full replacement with valid scope.
  projector.upsertPart({
    id: 'p2', messageID: 'msg_a1', type: 'tool', tool: 'code_desktop_update_plan',
    state: {
      status: 'completed',
      input: {
        scope: 'first_task',
        items: [
          { content: 'Step 1', status: 'in_progress' },
          { content: 'Step 2', status: 'pending' },
          { content: 'Step 3', status: 'pending' },
          { content: 'Step 4', status: 'pending' },
        ],
      },
    },
  })
  assert.deepEqual(projector.plan(), [
    { step: 'Step 1', status: 'inProgress' },
    { step: 'Step 2', status: 'pending' },
    { step: 'Step 3', status: 'pending' },
    { step: 'Step 4', status: 'pending' },
  ])

  // Incremental advance completes Step 1 and starts Step 2.
  projector.upsertPart({
    id: 'p3', messageID: 'msg_a1', type: 'tool', tool: 'code_desktop_update_plan',
    state: { status: 'completed', input: { advance: true } },
  })
  assert.deepEqual(projector.plan(), [
    { step: 'Step 1', status: 'completed' },
    { step: 'Step 2', status: 'inProgress' },
    { step: 'Step 3', status: 'pending' },
    { step: 'Step 4', status: 'pending' },
  ])

  // Incremental done + start (1-based indices).
  projector.upsertPart({
    id: 'p4', messageID: 'msg_a1', type: 'tool', tool: 'code_desktop_update_plan',
    state: { status: 'completed', input: { done: [2], start: 3 } },
  })
  assert.deepEqual(projector.plan(), [
    { step: 'Step 1', status: 'completed' },
    { step: 'Step 2', status: 'completed' },
    { step: 'Step 3', status: 'inProgress' },
    { step: 'Step 4', status: 'pending' },
  ])

  // code_desktop_wrap_up completes all remaining steps.
  projector.upsertPart({
    id: 'p5', messageID: 'msg_a1', type: 'tool', tool: 'code_desktop_wrap_up',
    state: { status: 'completed', input: {} },
  })
  assert.deepEqual(projector.plan(), [
    { step: 'Step 1', status: 'completed' },
    { step: 'Step 2', status: 'completed' },
    { step: 'Step 3', status: 'completed' },
    { step: 'Step 4', status: 'completed' },
  ])
})

test('2. To Do List: v2 plugin strips MAIN_ONLY_TOOLS for custom subagents (inherited or root !== id) while preserving them on root', async () => {
  const state = tmp()
  const plugin = await loadPluginV2(state)
  const appTools = { name: 'code_desktop', command: ['node', 'tools.mjs'], devtools: 'chrome-devtools' }
  const { ctx, hooks } = fakeCtxV2(state, {
    options: { appTools },
    sessions: {
      ses_child_inherited: { id: 'ses_child_inherited', parentID: 'ses_root', metadata: { codeDesktop: { root: 'ses_root' } } },
    },
  })
  await plugin.setup(ctx)

  writeRuntime(state, 'ses_root', { root: 'ses_root', cwd: '/work', appTools: { prefix: 'code_desktop_', session: 'ses_root' } })
  writeRuntime(state, 'ses_child_explicit', { root: 'ses_root', cwd: '/work', appTools: { prefix: 'code_desktop_', session: 'ses_root' } })

  const makeTools = () => ({
    read: {},
    edit: {},
    code_desktop_update_plan: {},
    code_desktop_wrap_up: {},
    code_desktop_show_widget: {},
    code_desktop_read_me: {},
    code_desktop_SendUserFile: {},
    code_desktop_ReportFindings: {},
    code_desktop_AskUserQuestion: {},
    code_desktop_CronList: {},
    code_desktop_Monitor: {},
    code_desktop_preview_screenshot: {},
    'chrome-devtools_click': {},
  })

  // Root keeps MAIN_ONLY_TOOLS.
  const rootEvent = await fire(hooks, 'session.context', {
    sessionID: 'ses_root', agent: 'build', model: MODEL, system: [], messages: [], options: {}, tools: makeTools(),
  })
  assert.ok('code_desktop_update_plan' in rootEvent.tools)
  assert.ok('code_desktop_wrap_up' in rootEvent.tools)
  assert.ok('code_desktop_show_widget' in rootEvent.tools)
  assert.ok('code_desktop_SendUserFile' in rootEvent.tools)
  assert.ok('code_desktop_preview_screenshot' in rootEvent.tools)

  // Custom subagent via inherited runtime (no own runtime file yet) loses expanded MAIN_ONLY_TOOLS, keeps preview tools.
  const inheritedEvent = await fire(hooks, 'session.context', {
    sessionID: 'ses_child_inherited', agent: 'custom-researcher', model: MODEL, system: [], messages: [], options: {}, tools: makeTools(),
  })
  for (const name of MAIN_ONLY_APP_TOOLS) assert.equal(`code_desktop_${name}` in inheritedEvent.tools, false)
  assert.ok('code_desktop_preview_screenshot' in inheritedEvent.tools)
  assert.ok('chrome-devtools_click' in inheritedEvent.tools)

  // Custom subagent with explicit runtime file where root !== id also loses expanded MAIN_ONLY_TOOLS.
  const explicitEvent = await fire(hooks, 'session.context', {
    sessionID: 'ses_child_explicit', agent: 'custom-worker', model: MODEL, system: [], messages: [], options: {}, tools: makeTools(),
  })
  assert.equal('code_desktop_update_plan' in explicitEvent.tools, false)
  assert.equal('code_desktop_wrap_up' in explicitEvent.tools, false)
  assert.equal('code_desktop_show_widget' in explicitEvent.tools, false)
  assert.equal('code_desktop_ReportFindings' in explicitEvent.tools, false)
  assert.ok('code_desktop_preview_screenshot' in explicitEvent.tools)

  // Built-in `worker` subagent drops ALL code_desktop_* and chrome-devtools_* schemas (zero app MCP overhead) while keeping edit/read.
  const workerEvent = await fire(hooks, 'session.context', {
    sessionID: 'ses_child_explicit', agent: 'worker', model: MODEL, system: [], messages: [], options: {}, tools: makeTools(),
  })
  assert.deepEqual(Object.keys(workerEvent.tools), ['read', 'edit'])
})

test('2. To Do List: 1.x onPart skips empty pending code_desktop_update_plan and code_desktop_wrap_up until args arrive; v2 emitChangesV2 announces them in order, then again with their args', () => {
  // OpenCode 1.x onPart: skips pending update_plan / wrap_up with empty or session-only input.
  const { bridge: bridgeV1, notes: notesV1 } = stubV1Bridge()
  bridgeV1.appTools = { name: 'code_desktop', command: 'node', args: [], env: {} }
  const threadV1 = new LiveThread(bridgeV1, { info: { id: 'ses_plan_v1', directory: '/work' } })
  threadV1.activeTurn = { id: 'msg_u1', startedMs: 1000, kind: 'turn' }
  threadV1.turnOf.set('msg_a1', 'msg_u1')
  threadV1.projector.upsertMessage({ id: 'msg_a1', role: 'assistant', parentID: 'msg_u1', time: { created: 1001 } })

  for (const part of [
    { id: 'prt_up_1', sessionID: 'ses_plan_v1', messageID: 'msg_a1', type: 'tool', tool: 'code_desktop_update_plan', callID: 'c1', state: { status: 'pending', input: {} } },
    { id: 'prt_up_2', sessionID: 'ses_plan_v1', messageID: 'msg_a1', type: 'tool', tool: 'code_desktop_update_plan', callID: 'c2', state: { status: 'pending', input: { __code_desktop_session: 'ses_plan_v1' } } },
    { id: 'prt_wu_1', sessionID: 'ses_plan_v1', messageID: 'msg_a1', type: 'tool', tool: 'code_desktop_wrap_up', callID: 'c3', state: { status: 'pending', input: {} } },
    { id: 'prt_wu_2', sessionID: 'ses_plan_v1', messageID: 'msg_a1', type: 'tool', tool: 'code_desktop_wrap_up', callID: 'c4', state: { status: 'pending', input: { __code_desktop_session: 'ses_plan_v1' } } },
  ]) {
    threadV1.onPart(part)
  }
  assert.equal(notesV1.filter((n) => n.method === 'item/started').length, 0)

  // Once real args arrive (running for update_plan, running for wrap_up), item/started fires with real arguments.
  threadV1.onPart({
    id: 'prt_up_1', sessionID: 'ses_plan_v1', messageID: 'msg_a1', type: 'tool', tool: 'code_desktop_update_plan', callID: 'c1',
    state: { status: 'running', input: { scope: 'first_task', items: [{ content: 'Audit bridge', status: 'in_progress' }] } },
  })
  threadV1.onPart({
    id: 'prt_wu_1', sessionID: 'ses_plan_v1', messageID: 'msg_a1', type: 'tool', tool: 'code_desktop_wrap_up', callID: 'c3',
    state: { status: 'running', input: { recap: 'Audited bridge and verified tests.' } },
  })
  const startedV1 = notesV1.filter((n) => n.method === 'item/started')
  assert.equal(startedV1.length, 2)
  assert.equal(startedV1[0].params.item.tool, 'update_plan')
  assert.equal(startedV1[0].params.item.arguments.scope, 'first_task')
  assert.equal(startedV1[1].params.item.tool, 'wrap_up')
  assert.equal(startedV1[1].params.item.arguments.recap, 'Audited bridge and verified tests.')

  // OpenCode 2.x emitChangesV2 (audit P2-20): a pending plan tool is announced at once, without arguments, so the live
  // order is the reload's; it is announced again when its arguments are in.
  const dir = tmp()
  const notesV2 = []
  const bridgeV2 = new Bridge({
    flavor: OC2,
    binary: '/usr/bin/opencode',
    stateDir: dir,
    env: { HOME: dir, XDG_DATA_HOME: path.join(dir, 'data'), XDG_CONFIG_HOME: path.join(dir, 'xdg'), SHELL: '/bin/zsh', PATH: '/usr/bin:/bin' },
    input: new PassThrough(),
    output: new PassThrough(),
  })
  bridgeV2.notify = (method, params) => notesV2.push({ method, params })
  bridgeV2.log = () => {}
  bridgeV2.appTools = { name: 'code_desktop', command: 'node', args: [], env: {} }
  const threadV2 = new LiveThread(bridgeV2, { info: { id: 'ses_plan_v2', directory: '/work' } })
  threadV2.activeTurn = { id: 'msg_u1', startedMs: 1000, kind: 'turn' }
  threadV2.turnOf.set('msg_a1', 'msg_u1')
  threadV2.projector.upsertMessage({ id: 'msg_a1', role: 'assistant', parentID: 'msg_u1', time: { created: 1001 } })

  threadV2.projector.upsertPart({
    id: 'msg_a1:tool:call_up', messageID: 'msg_a1', type: 'tool', tool: 'code_desktop_update_plan', callID: 'call_up',
    state: { status: 'pending', input: {} },
  })
  threadV2.projector.upsertPart({
    id: 'msg_a1:tool:call_wu', messageID: 'msg_a1', type: 'tool', tool: 'code_desktop_wrap_up', callID: 'call_wu',
    state: { status: 'pending', input: {} },
  })
  threadV2.emitChangesV2([
    { messageID: 'msg_a1', partID: 'msg_a1:tool:call_up' },
    { messageID: 'msg_a1', partID: 'msg_a1:tool:call_wu' },
  ])
  assert.deepEqual(notesV2.filter((n) => n.method === 'item/started').map((n) => n.params.item.arguments), [{}, {}])

  // Once called/running with real args, emitChangesV2 emits item/started again with them.
  threadV2.projector.upsertPart({
    id: 'msg_a1:tool:call_up', messageID: 'msg_a1', type: 'tool', tool: 'code_desktop_update_plan', callID: 'call_up',
    state: { status: 'running', input: { scope: 'continuation', items: [{ content: 'Run tests', status: 'in_progress' }] } },
  })
  threadV2.projector.upsertPart({
    id: 'msg_a1:tool:call_wu', messageID: 'msg_a1', type: 'tool', tool: 'code_desktop_wrap_up', callID: 'call_wu',
    state: { status: 'running', input: { recap: 'All checks passed.' } },
  })
  threadV2.emitChangesV2([
    { messageID: 'msg_a1', partID: 'msg_a1:tool:call_up' },
    { messageID: 'msg_a1', partID: 'msg_a1:tool:call_wu' },
  ])
  const startedV2 = notesV2.filter((n) => n.method === 'item/started').slice(2)
  assert.equal(startedV2.length, 2)
  assert.equal(startedV2[0].params.item.arguments.scope, 'continuation')
  assert.equal(startedV2[1].params.item.arguments.recap, 'All checks passed.')
})

test('2. To Do List: 1.x root interactive session with appTools denies redundant todowrite while sessions without appTools keep it', () => {
  const disabledV1 = (rules, tool) => {
    const last = rules.findLast((rule) => wildcardMatch(tool, rule.permission))
    return last?.pattern === '*' && last.action === 'deny'
  }

  // With appTools configured + interactive root session -> todowrite denied, code_desktop_update_plan allowed.
  const { bridge: withApp } = stubV1Bridge()
  withApp.appTools = { name: 'code_desktop', command: 'node', args: [], env: {} }
  const rootWithApp = new LiveThread(withApp, { info: { id: 'ses_root_app', directory: '/work' } })
  const rulesWithApp = rootWithApp.rules()
  assert.equal(disabledV1(rulesWithApp, 'todowrite'), true)
  assert.equal(disabledV1(rulesWithApp, 'code_desktop_update_plan'), false)

  // If user explicitly disabled code_desktop_update_plan, native todowrite stays available.
  rootWithApp.tools = { disabled: ['code_desktop_update_plan'], disabledServers: [] }
  const rulesWithPlanDisabled = rootWithApp.rules()
  assert.equal(disabledV1(rulesWithPlanDisabled, 'code_desktop_update_plan'), true)
  assert.equal(disabledV1(rulesWithPlanDisabled, 'todowrite'), false)

  // Without appTools configured -> todowrite stays allowed.
  const { bridge: noApp } = stubV1Bridge()
  const rootNoApp = new LiveThread(noApp, { info: { id: 'ses_root_noapp', directory: '/work' } })
  const rulesNoApp = rootNoApp.rules()
  assert.equal(disabledV1(rulesNoApp, 'todowrite'), false)
})

test('2. To Do List: rewriteAppToolReminder translates mcp__code_desktop__ inside <system-reminder> for 1.x and 2.x while leaving normal user text untouched', async () => {
  const appTools = { name: 'code_desktop', command: 'node', args: [], env: {} }
  const reminder = '<system-reminder>\nKeep the list current: call mcp__code_desktop__update_plan {"advance": true} and then mcp__code_desktop__wrap_up.\n</system-reminder>'
  const normalUser = 'Please explain how mcp__code_desktop__update_plan and mcp__code_desktop__wrap_up work.'

  // Direct helper behavior.
  const rewritten = rewriteAppToolReminder(reminder, appTools)
  assert.match(rewritten, /code_desktop_update_plan/)
  assert.match(rewritten, /code_desktop_wrap_up/)
  assert.equal(rewritten.includes('mcp__code_desktop__'), false)
  assert.equal(rewriteAppToolReminder(normalUser, appTools), normalUser)
  assert.equal(rewriteAppToolReminder(reminder, null), reminder)

  // The helper takes one input item (audit P2-8): only the app's own whole-item reminder is rewritten, never a block
  // inside a longer text (the user's paste). Joined inputs go through promptBodyV2 below.
  const mixed = `${reminder}\n\n${normalUser}`
  assert.equal(rewriteAppToolReminder(mixed, appTools), mixed)

  // 1.x LiveThread.prototype.parts rewrites reminder items without touching normal user items.
  const { bridge: bridgeV1 } = stubV1Bridge()
  bridgeV1.appTools = appTools
  const threadV1 = new LiveThread(bridgeV1, { info: { id: 'ses_rem_v1', directory: '/work' } })
  const { parts } = await threadV1.parts([
    { type: 'text', text: reminder },
    { type: 'text', text: normalUser },
  ])
  assert.equal(parts[0].text, rewritten)
  assert.equal(parts[1].text, normalUser)

  // 2.x promptBodyV2 rewrites reminder block while leaving normal user text untouched.
  const bodyV2 = promptBodyV2(promptInputV2([
    { type: 'text', text: reminder },
    { type: 'text', text: normalUser },
  ]), { appTools })
  assert.equal(bodyV2.text, `${rewritten}\n\n${normalUser}`)
})

// ------------------------------------------------------------------ 3. Progress narration

test('3. progress narration: enabled for all models, KV-cache safe under splitSessionText, excluded from subagents', () => {
  for (const model of ['anthropic/claude-sonnet-4-5', 'openai/gpt-5', 'deepseek/deepseek-chat', 'google/gemini-2.5-pro', 'qwen/qwen3-coder']) {
    assert.equal(opencodeNeedsProgressNote(model), true, model)
  }
  assert.equal(opencodeNeedsProgressNote(''), false)
  assert.equal(opencodeNeedsProgressNote(null), false)

  // Includes both progress narration and subagent/context efficiency guidance; free of path / leading-slash tokens so v2 splitSessionText keeps the entire note in split.fixed.
  assert.match(OPENCODE_PROGRESS_NOTE, /^Working visibly in OpenClaude Desktop:/m)
  assert.match(OPENCODE_PROGRESS_NOTE, /`code_desktop_update_plan`/)
  assert.match(OPENCODE_PROGRESS_NOTE, /"first_task"/)
  assert.match(OPENCODE_PROGRESS_NOTE, /"continuation"/)
  assert.match(OPENCODE_PROGRESS_NOTE, /"new_task"/)
  assert.match(OPENCODE_PROGRESS_NOTE, /\{ "advance": true \}/)
  assert.match(OPENCODE_PROGRESS_NOTE, /^Subagent & context efficiency:/m)
  assert.match(OPENCODE_PROGRESS_NOTE, /`explore`/)
  assert.match(OPENCODE_PROGRESS_NOTE, /`worker`/)
  assert.match(OPENCODE_PROGRESS_NOTE, /`general`/)
  assert.match(OPENCODE_PROGRESS_NOTE, /git diff -- <paths>/)
  const split = splitSessionText(OPENCODE_PROGRESS_NOTE)
  assert.equal(split.own, '', 'OPENCODE_PROGRESS_NOTE must stay out of split.own for stablePrefix KV-cache safety')
  assert.equal(split.fixed, OPENCODE_PROGRESS_NOTE)

  // Runtime injection: present for root thread across models, absent for subagents.
  const { bridge } = stubV1Bridge()
  bridge.appTools = { name: 'code_desktop', command: 'node', args: [], env: {}, instructions: 'App tools.' }
  const readRuntime = (id) => JSON.parse(fs.readFileSync(path.join(bridge.config.runtimeDir, 'sessions', `${id}.json`), 'utf8'))

  const root = new LiveThread(bridge, { info: { id: 'ses_gpt', directory: '/w' } })
  root.model = 'openai/gpt-5'
  root.custom = { systemPrompt: null, instructions: null, developer: null, modelParams: null }
  root.writeRuntime()
  assert.equal(readRuntime('ses_gpt').instructions, OPENCODE_PROGRESS_NOTE)

  const sub = new LiveThread(bridge, { info: { id: 'ses_sub', parentID: 'ses_gpt', directory: '/w' }, root })
  sub.model = 'openai/gpt-5'
  sub.custom = { systemPrompt: null, instructions: null, developer: null, modelParams: null }
  sub.writeRuntime()
  assert.equal(readRuntime('ses_sub').instructions, null)
})

// ------------------------------------------------------------------ 4. Compaction

test('4. compaction: compactInstructions injected by both 1.x and 2.x plugins', async () => {
  // 1.x plugin: experimental.session.compacting
  const state1 = tmp()
  const plugin1 = await loadPluginV1(state1)
  writeRuntime(state1, 'ses_c1', { root: 'ses_c1', cwd: '/work', compactInstructions: '  Preserve API migration decisions.  ' })
  const out1 = { context: ['existing'] }
  await plugin1['experimental.session.compacting']({ sessionID: 'ses_c1' }, out1)
  assert.deepEqual(out1.context, ['existing', 'Preserve API migration decisions.'])

  // 2.x plugin: session.compaction
  const state2 = tmp()
  const plugin2 = await loadPluginV2(state2)
  const { ctx, hooks } = fakeCtxV2(state2)
  await plugin2.setup(ctx)
  writeRuntime(state2, 'ses_c2', { root: 'ses_c2', cwd: '/work', compactInstructions: 'Focus on failing test logs.' })
  const evt2 = await fire(hooks, 'session.compaction', { sessionID: 'ses_c2', system: [{ type: 'text', text: 'Default compaction.' }] })
  assert.equal(evt2.system.length, 2)
  assert.match(evt2.system[1].text, /Focus on failing test logs\./)
})

test('4. compaction: projection computes preTokens and postTokens (1.x and 2.x) and 1.x info.summary does not overwrite last context fill with pre-compaction input', () => {
  // 1.x history: before compaction (80k total), compaction + summary message (80k input, 1.5k output), after compaction (12k input, 500 output).
  const p1 = new Projector({ threadId: 'ses_1x', cwd: '/work', api: 'v1' })
  p1.upsertMessage({ id: 'm_u1', role: 'user', time: { created: 1 } })
  p1.upsertPart({ id: 'p_u1', messageID: 'm_u1', type: 'text', text: 'Analyze repo' })
  p1.upsertMessage({
    id: 'm_a1', role: 'assistant', parentID: 'm_u1', time: { created: 2, completed: 3 },
    tokens: { input: 60000, output: 2000, reasoning: 0, cache: { read: 18000, write: 0 } },
  })
  p1.upsertPart({ id: 'p_a1', messageID: 'm_a1', type: 'text', text: 'Done.' })

  p1.upsertMessage({ id: 'm_c1', role: 'user', time: { created: 4 } })
  p1.upsertPart({ id: 'p_c1', messageID: 'm_c1', type: 'compaction' })
  p1.upsertMessage({
    id: 'm_sum', role: 'assistant', parentID: 'm_c1', summary: true, time: { created: 5, completed: 6 },
    tokens: { input: 78000, output: 1500, reasoning: 0, cache: { read: 0, write: 0 } },
  })
  p1.upsertPart({ id: 'p_sum', messageID: 'm_sum', type: 'text', text: 'Compacted summary.' })

  // Immediately after summary (before next non-summary assistant turn), usage().last reflects summaryOut (1500), NOT 79500.
  const usageRightAfterSummary = p1.usage()
  assert.equal(usageRightAfterSummary.last.totalTokens, 1500)
  assert.equal(usageRightAfterSummary.last.inputTokens, 1500)

  // Next non-summary turn after compaction.
  p1.upsertMessage({ id: 'm_u2', role: 'user', time: { created: 7 } })
  p1.upsertPart({ id: 'p_u2', messageID: 'm_u2', type: 'text', text: 'Continue' })
  p1.upsertMessage({
    id: 'm_a2', role: 'assistant', parentID: 'm_u2', time: { created: 8, completed: 9 },
    tokens: { input: 10000, output: 500, reasoning: 0, cache: { read: 2000, write: 0 } },
  })
  p1.upsertPart({ id: 'p_a2', messageID: 'm_a2', type: 'text', text: 'Continuing.' })

  const turns1 = p1.turns()
  const compactItem1 = turns1.flatMap((t) => t.items).find((item) => item.type === 'contextCompaction')
  assert.equal(compactItem1.preTokens, 80000)
  assert.equal(compactItem1.postTokens, 12000)
  assert.equal(compactItem1.codeDesktop.summary, 'Compacted summary.')

  // 2.x history via toV1Messages.
  const rawV2 = [
    user('msg_u1', 1, 'hello'),
    assistant('msg_a1', 2, [text('reply 1')], { tokens: { input: 45000, output: 1000, reasoning: 0, cache: { read: 4000, write: 0 } } }),
    idle('msg_i1', 3),
    compaction('msg_c1', 4, { status: 'completed', summary: 'V2 compacted summary' }),
    idle('msg_i2', 5),
    user('msg_u2', 6, 'next'),
    assistant('msg_a2', 7, [text('reply 2')], { tokens: { input: 6000, output: 400, reasoning: 0, cache: { read: 2000, write: 0 } } }),
    idle('msg_i3', 8),
  ]
  const p2 = new Projector({ threadId: 'ses_2x', cwd: '/work', api: 'v2' })
  p2.load(toV1Messages(rawV2, 'ses_2x'))
  const turns2 = p2.turns()
  const compactItem2 = turns2.flatMap((t) => t.items).find((item) => item.type === 'contextCompaction')
  assert.equal(compactItem2.preTokens, 50000)
  assert.equal(compactItem2.postTokens, 8000)
  assert.equal(compactItem2.codeDesktop.summary, 'V2 compacted summary')
})

// ------------------------------------------------------------------ 5. v2 contextUsage (contextBreakdown)

test('5. v2 contextUsage: plugin writes contextBreakdown into runtime/prompts/<id>.json and Bridge serves codeDesktop/contextUsage/read', async () => {
  const { bridge, home } = await v2Bridge()
  try {
    const state = bridge.config.stateDir
    const plugin = await loadPluginV2(state)
    const appTools = { name: 'code_desktop', command: ['node', 'tools.mjs'], devtools: 'chrome-devtools' }
    const { ctx, hooks } = fakeCtxV2(state, { options: { appTools } })
    await plugin.setup(ctx)

    // Register a custom MCP server in mcp.json so its tools are categorized as mcpTools.
    fs.mkdirSync(state, { recursive: true })
    fs.writeFileSync(path.join(state, 'mcp.json'), JSON.stringify({ servers: { linear: { type: 'remote', url: 'https://linear.example' } }, disabled: [] }))
    // autoCompactThreshold: the bridge's figure in the runtime file (the hook's model carries no limits in real OpenCode).
    writeRuntime(state, 'ses_ctx', { root: 'ses_ctx', cwd: '/work', appTools: { prefix: 'code_desktop_', session: 'ses_ctx' }, autoCompactThreshold: 170000 })

    const sources = [
      { key: 'core/instructions', text: 'M'.repeat(400) },
      { key: 'core/skill-guidance', text: 'S'.repeat(200) },
      { key: 'core/mcp-guidance', text: 'I'.repeat(160) },
      { key: 'core/environment', text: 'E'.repeat(120) },
    ]
    await fire(hooks, 'session.context', {
      sessionID: 'ses_ctx',
      agent: 'build',
      model: MODEL,
      system: [{ type: 'text', text: 'P'.repeat(800) }, instructionPart(sources)],
      messages: [],
      options: {},
      tools: {
        shell: { description: 'Run shell', input: { type: 'object', properties: { command: { type: 'string' } } } },
        linear_list_issues: { description: 'List issues', input: { type: 'object', properties: {} } },
        code_desktop_update_plan: { description: 'Update plan', input: { type: 'object', properties: {} } },
      },
    })

    const promptFile = JSON.parse(fs.readFileSync(path.join(state, 'runtime', 'prompts', 'ses_ctx.json'), 'utf8'))
    const bd = promptFile.contextBreakdown
    assert.ok(bd, 'contextBreakdown written to prompts/<id>.json')
    assert.equal(bd.measure, 'opencode-v2-context')
    assert.equal(bd.autocompactSource, 'core')
    assert.equal(bd.autoCompactThreshold, 170000)
    assert.equal(bd.categories.memoryFiles.tokens, 100)
    assert.equal(bd.categories.skills.tokens, 50)
    assert.equal(bd.categories.mcpServerInstructions.tokens, 40)
    assert.equal(bd.categories.systemPrompt.tokens, 230) // 800/4 + 120/4
    assert.ok(bd.categories.systemTools.tokens > 0)
    assert.ok(bd.categories.mcpTools.tokens > 0)
    assert.ok(bd.mcpTools.some((entry) => entry.serverName === 'linear' && entry.name === 'list_issues' && entry.isLoaded === true))
    assert.ok(bd.mcpTools.some((entry) => entry.serverName === 'code_desktop' && entry.name === 'update_plan'))

    // RPC read returns the exact breakdown; unknown thread returns empty shape.
    const read = await bridge.handle('codeDesktop/contextUsage/read', { threadId: 'ses_ctx' })
    assert.deepEqual(read, bd)
    const missing = await bridge.handle('codeDesktop/contextUsage/read', { threadId: 'ses_none' })
    assert.deepEqual(missing, { categories: {}, memoryFiles: [], mcpTools: [], agents: [] })
  } finally {
    await bridge.stop()
  }
})

// ------------------------------------------------------------------ 6. v2 backgroundTerminals

test('6. v2 backgroundTerminals: list filters by sessionID and running status, terminate sends DELETE /api/shell/:id', async () => {
  const { bridge, fake } = await v2Bridge()
  try {
    const { thread } = await bridge.handle('thread/start', { cwd: '/w', model: 'anthropic/claude-sonnet-4-5' })
    const sid = thread.id
    fake.state.shells = [
      { id: 'sh_1', command: 'npm run dev', cwd: '/w', pid: 9001, status: 'running', time: { started: 1700000100000 }, metadata: { sessionID: sid } },
      { id: 'sh_done', command: 'npm test', cwd: '/w', pid: 9002, status: 'completed', exit: 0, time: { started: 1700000000000, completed: 1700000050000 }, metadata: { sessionID: sid } },
      { id: 'sh_other', command: 'sleep 99', cwd: '/w', pid: 9003, status: 'running', time: { started: 1700000100000 }, metadata: { sessionID: 'ses_other' } },
    ]

    const listed = await bridge.handle('thread/backgroundTerminals/list', { threadId: sid })
    assert.deepEqual(listed, {
      data: [{
        itemId: 'sh_1',
        processId: 'sh_1',
        command: 'npm run dev',
        cwd: '/w',
        osPid: 9001,
        codeDesktop: { startedAtMs: 1700000100000 },
      }],
      nextCursor: null,
    })

    await bridge.handle('thread/backgroundTerminals/terminate', { threadId: sid, processId: 'sh_1' })
    assert.deepEqual(fake.state.deletedShells, [{ id: 'sh_1', directory: '/w' }])
    const after = await bridge.handle('thread/backgroundTerminals/list', { threadId: sid })
    assert.deepEqual(after.data, [])
    await assert.rejects(bridge.handle('thread/backgroundTerminals/terminate', { threadId: sid }), /processId is required/)
    assert.deepEqual(fake.state.violations, [])
  } finally {
    await bridge.stop()
  }
})

// ------------------------------------------------------------------ 7. v2 rateLimits + RateLimitWatch

test('7. v2 rateLimits + RateLimitWatch: http.response captures x-codex-* and anthropic-ratelimit-unified-* headers, readRateLimits & watch push changed buckets', async () => {
  const { bridge, fake } = await v2Bridge()
  try {
    const state = bridge.config.stateDir
    const plugin = await loadPluginV2(state)
    const { ctx, hooks } = fakeCtxV2(state)
    await plugin.setup(ctx)

    // Capture x-codex-* via Headers object.
    await fire(hooks, 'session.http.response', {
      model: { providerID: 'openai', id: 'gpt-5' },
      response: {
        headers: new Headers({
          'x-codex-primary-used-percent': '42.5',
          'x-codex-primary-window-minutes': '300',
          'x-codex-primary-reset-at': '1800000000',
          'x-codex-secondary-used-percent': '18',
          'x-codex-secondary-window-minutes': '10080',
          'x-codex-plan-type': 'pro',
        }),
      },
    })

    // Capture anthropic-ratelimit-unified-* via plain object headers.
    await fire(hooks, 'session.http.response', {
      model: { providerID: 'anthropic', id: 'claude-sonnet-4-5' },
      response: {
        headers: {
          'anthropic-ratelimit-unified-5h-utilization': '0.65',
          'anthropic-ratelimit-unified-5h-reset': '1800003600',
          'anthropic-ratelimit-unified-7d-utilization': '0.22',
        },
      },
    })

    const saved = JSON.parse(fs.readFileSync(path.join(state, 'runtime', 'rate-limits.json'), 'utf8'))
    assert.equal(saved.providers.openai.primary.usedPercent, 42.5)
    assert.equal(saved.providers.openai.primary.windowDurationMins, 300)
    assert.equal(saved.providers.openai.primary.resetsAt, 1800000000)
    assert.equal(saved.providers.openai.secondary.usedPercent, 18)
    assert.equal(saved.providers.openai.planType, 'pro')
    assert.equal(saved.providers.anthropic.primary.usedPercent, 65)
    assert.equal(saved.providers.anthropic.primary.windowDurationMins, 300)
    assert.equal(saved.providers.anthropic.secondary.usedPercent, 22)
    assert.equal(saved.providers.anthropic.secondary.windowDurationMins, 10080)

    // Also provide OpenCode Go usage limits from GET /api/experimental/usage/limits.
    fake.state.usageLimits = {
      planType: 'go',
      rolling: { usedPercent: 30, windowDurationMins: 300, resetsAt: 1800007200 },
      weekly: { usedPercent: 12, windowDurationMins: 10080, resetsAt: 1800600000 },
    }
    const read = await bridge.handle('account/rateLimits/read', {})
    assert.equal(read.rateLimits.limitId, 'opencode-go')
    assert.equal(read.rateLimits.primary.usedPercent, 30)
    assert.equal(read.rateLimitsByLimitId.openai.primary.usedPercent, 42.5)
    assert.equal(read.rateLimitsByLimitId.anthropic.primary.usedPercent, 65)
    assert.deepEqual(fake.state.violations, [])
  } finally {
    await bridge.stop()
  }

  // RateLimitWatch pushes account/rateLimits/updated only when a bucket changes.
  const pushed = []
  let current = {
    rateLimits: { limitId: 'openai', primary: { usedPercent: 40, windowDurationMins: 300, resetsAt: 1800000000 }, secondary: null },
    rateLimitsByLimitId: {
      openai: { limitId: 'openai', primary: { usedPercent: 40, windowDurationMins: 300, resetsAt: 1800000000 }, secondary: null },
      anthropic: { limitId: 'anthropic', primary: { usedPercent: 20, windowDurationMins: 300, resetsAt: 1800001000 }, secondary: null },
    },
  }
  let clock = 100_000
  const watch = new RateLimitWatch({
    read: async () => current,
    notify: (method, params) => pushed.push({ method, params }),
    minIntervalMs: 30_000,
    now: () => clock,
  })
  watch.observe(current)
  await watch.refresh()
  assert.equal(pushed.length, 0, 'unchanged buckets emit nothing')

  // Mutate only anthropic bucket → only anthropic is pushed.
  current = {
    ...current,
    rateLimitsByLimitId: {
      ...current.rateLimitsByLimitId,
      anthropic: { limitId: 'anthropic', primary: { usedPercent: 55, windowDurationMins: 300, resetsAt: 1800001000 }, secondary: null },
    },
  }
  await watch.refresh()
  assert.equal(pushed.length, 1)
  assert.equal(pushed[0].method, 'account/rateLimits/updated')
  assert.equal(pushed[0].params.rateLimits.limitId, 'anthropic')
  assert.equal(pushed[0].params.rateLimits.primary.usedPercent, 55)

  // Urgent rateLimitExceeded triggers immediate refresh even inside minIntervalMs window.
  clock += 1000
  current = {
    ...current,
    rateLimits: { limitId: 'openai', primary: { usedPercent: 100, windowDurationMins: 300, resetsAt: 1800000000 }, secondary: null },
    rateLimitsByLimitId: {
      ...current.rateLimitsByLimitId,
      openai: { limitId: 'openai', primary: { usedPercent: 100, windowDurationMins: 300, resetsAt: 1800000000 }, secondary: null },
    },
  }
  watch.turnCompleted({ error: { codexErrorInfo: 'rateLimitExceeded' } })
  await until(() => pushed.length === 2, 'urgent rate-limit push')
  assert.equal(pushed[1].params.rateLimits.limitId, 'openai')
  assert.equal(pushed[1].params.rateLimits.primary.usedPercent, 100)
  watch.stop()
})

// ------------------------------------------------------------------ 8. v2 MCP Elicitation

test('8. v2 MCP elicitation: schema conversion, answer formatting, and end-to-end form-mode & URL-mode bridging', async () => {
  const fields = [
    { key: 'name', type: 'string', title: 'Name', description: 'Project name', required: true, minLength: 2, maxLength: 64, pattern: '^[a-z-]+$' },
    { key: 'env', type: 'string', options: [{ value: 'dev', label: 'Development' }, { value: 'prod', label: 'Production' }], required: true },
    { key: 'region', type: 'string', options: [{ value: 'us' }, { value: 'eu' }] },
    { key: 'retries', type: 'integer', minimum: 0, maximum: 5, default: 2 },
    { key: 'ratio', type: 'number', minimum: 0, maximum: 1 },
    { key: 'confirm', type: 'boolean', title: 'Confirm', default: false },
    { key: 'tags', type: 'multiselect', minItems: 1, maxItems: 3, options: [{ value: 'a', label: 'Alpha' }, { value: 'b', label: 'Beta' }] },
    { key: 'secret_hidden', type: 'string', hidden: true },
    { key: 'ext', type: 'external', url: 'https://auth.example' },
  ]
  const schema = elicitationSchemaOfFormV2(fields)
  assert.equal(schema.type, 'object')
  assert.deepEqual(schema.required, ['name', 'env'])
  assert.deepEqual(schema.properties.name, { title: 'Name', description: 'Project name', type: 'string', minLength: 2, maxLength: 64, pattern: '^[a-z-]+$' })
  assert.deepEqual(schema.properties.env, { type: 'string', oneOf: [{ const: 'dev', title: 'Development' }, { const: 'prod', title: 'Production' }] })
  assert.deepEqual(schema.properties.region, { type: 'string', enum: ['us', 'eu'] })
  assert.deepEqual(schema.properties.retries, { type: 'integer', minimum: 0, maximum: 5, default: 2 })
  assert.deepEqual(schema.properties.ratio, { type: 'number', minimum: 0, maximum: 1 })
  assert.deepEqual(schema.properties.confirm, { title: 'Confirm', default: false, type: 'boolean' })
  assert.deepEqual(schema.properties.tags, { type: 'array', items: { anyOf: [{ const: 'a', title: 'Alpha' }, { const: 'b', title: 'Beta' }] }, minItems: 1, maxItems: 3 })
  assert.equal('secret_hidden' in schema.properties, false)
  assert.equal('ext' in schema.properties, false)

  const formatted = elicitationAnswerV2(fields, {
    name: 'demo-app',
    env: 'prod',
    retries: '3.9',
    ratio: '0.75',
    confirm: true,
    tags: ['a', 'b'],
    ext: true,
    unknown: 'ignored',
  })
  assert.deepEqual(formatted, { name: 'demo-app', env: 'prod', retries: 3, ratio: 0.75, confirm: true, tags: ['a', 'b'] })

  // End-to-end form-mode & URL-mode elicitation through v2Bridge.
  const { bridge, fake, cards } = await v2Bridge()
  try {
    const { thread } = await bridge.handle('thread/start', { cwd: '/w', model: 'anthropic/claude-sonnet-4-5' })
    const sid = thread.id
    const formFields = [
      { key: 'token', type: 'string', title: 'Token', required: true },
      { key: 'count', type: 'integer', minimum: 1 },
      { key: 'enabled', type: 'boolean' },
    ]
    const formAsk = fake.form({
      sessionID: sid,
      metadata: { kind: 'mcp-elicitation', server: 'github', message: 'Enter GitHub settings' },
      fields: formFields,
    })
    await until(() => cards.length === 1, 'form-mode elicitation card')
    assert.equal(cards[0].method, 'mcpServer/elicitation/request')
    assert.equal(cards[0].params.mode, 'form')
    assert.equal(cards[0].params.serverName, 'github')
    assert.equal(cards[0].params.message, 'Enter GitHub settings')
    assert.deepEqual(cards[0].params.requestedSchema.required, ['token'])
    cards[0].answered = true
    cards[0].answer({ action: 'accept', content: { token: 'ghp_123', count: '4', enabled: true } })
    await until(() => fake.state.formReplies.length === 1, 'form-mode elicitation reply')
    assert.deepEqual(fake.state.formReplies[0], { sessionID: sid, formID: formAsk.id, answer: { token: 'ghp_123', count: 4, enabled: true } })

    // Decline cancels with DECLINED_V2.
    const declinedAsk = fake.form({
      sessionID: sid,
      metadata: { kind: 'mcp-elicitation', server: 'github', message: 'Decline me' },
      fields: [{ key: 'ok', type: 'external', url: 'https://github.com/login' }],
    })
    await until(() => cards.length === 2, 'url-mode elicitation card')
    assert.equal(cards[1].params.mode, 'url')
    assert.equal(cards[1].params.url, 'https://github.com/login')
    cards[1].answered = true
    cards[1].answer({ action: 'decline' })
    await until(() => fake.state.formCancels.length === 1, 'declined elicitation cancel')
    assert.equal(fake.state.formCancels[0].formID, declinedAsk.id)
    assert.equal(fake.state.formCancels[0].message, DECLINED_V2)

    // Dismiss (cancel) cancels with DISMISSED_V2.
    const dismissedAsk = fake.form({
      sessionID: sid,
      metadata: { kind: 'mcp-elicitation', server: 'github', message: 'Dismiss me' },
      fields: [{ key: 'note', type: 'string' }],
    })
    await until(() => cards.length === 3, 'dismissed elicitation card')
    cards[2].answered = true
    cards[2].answer({ action: 'cancel' })
    await until(() => fake.state.formCancels.length === 2, 'dismissed elicitation cancel')
    assert.equal(fake.state.formCancels[1].formID, dismissedAsk.id)
    assert.equal(fake.state.formCancels[1].message, DISMISSED_V2)
    assert.deepEqual(fake.state.violations, [])
  } finally {
    await bridge.stop()
  }
})
