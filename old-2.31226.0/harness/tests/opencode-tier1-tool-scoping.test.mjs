// Tier-1 Rank 3 regression tests for opencode-bridge tool schema scoping:
//   (a) `/btw` throwaway side-question sessions omit 100% of tool schemas (`*` -> deny);
//   (b) sessionless threads (ephemeral helper threads, explicit `appTools: false`, workflow agents, or runtime files
//       without `appTools.session`) automatically deny global `code_desktop_*` and `chrome-devtools_*` MCP schemas
//       without mutating main interactive sessions;
//   (c) `explore` subagents statically deny `code_desktop_*` and `chrome-devtools_*` (preserving user permissions), and
//       `general` subagents statically deny strictly root-session `mainOnly` / `ccd_turn` / `load_tools` tools while
//       keeping preview, terminal, and verification tools available.
import test from 'node:test'
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { PassThrough } from 'node:stream'
import { pathToFileURL } from 'node:url'
import { FLAVORS, withApi } from '../packages/opencode-bridge/src/flavor.js'
import {
  MAIN_ONLY_APP_TOOLS,
  WORKER_SUBAGENT_DESCRIPTION,
  appToolsServer,
  devtoolsServer,
  globalAppMcpServers,
  mainOnlyAppToolNames,
  opencodeSubagentOverlay,
  subagentAppToolDenies,
} from '../packages/opencode-bridge/src/app-tools.js'
import { SUBAGENT_DENIED_APP_TOOL_NAMES } from '../packages/codex-app-server/src/subagents.js'
import { SIDE_QUESTION_TOOLS, denyRules, effectiveToolSelection } from '../packages/opencode-bridge/src/tools.js'
import { BridgeConfig } from '../packages/opencode-bridge/src/config.js'
import { evaluateRules, wildcardMatch } from '../packages/opencode-bridge/src/policy.js'
import { Bridge, subagentNameOf } from '../packages/opencode-bridge/src/index.js'
import { PLUGIN_ID, dropDisabledTools, pluginSourceV2 } from '../packages/opencode-bridge/src/v2/plugin.js'
import { childRulesV2, sessionRulesV2 } from '../packages/opencode-bridge/src/v2/rules.js'
import { createV2Fake, noClaude } from './fixtures/v2-fake.mjs'

const made = []
const tmp = (prefix = 'ocb-tier1-') => {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), prefix)))
  made.push(dir)
  return dir
}
test.after(() => {
  for (const dir of made) fs.rmSync(dir, { recursive: true, force: true })
})

const OC2 = withApi(FLAVORS.opencode, 'v2')
const WS = `ws://127.0.0.1:61234/devtools/browser/${'cd'.repeat(32)}`
const APP_TOOLS_ENV = {
  CODE_DESKTOP_AGENT_TOOLS_SERVER: JSON.stringify({
    name: 'code_desktop',
    command: '/Apps/OpenClaude Desktop',
    args: ['/Apps/agent-tools-server.mjs'],
    env: { ELECTRON_RUN_AS_NODE: '1' },
    instructions: 'Verifying changes in the preview: use screenshot.',
  }),
  CODE_DESKTOP_AGENT_TOOLS_SOCKET: '/tmp/cd-tools-tier1/s',
  CODE_DESKTOP_AGENT_TOOLS_TOKEN: 'tier1-secret-token',
  CODE_DESKTOP_DEVTOOLS_MCP_SERVER: JSON.stringify({
    name: 'chrome-devtools',
    command: '/Apps/OpenClaude Desktop',
    args: ['/Apps/chrome-devtools-mcp.js', '--wsEndpoint', WS, '--no-usage-statistics'],
    env: { ELECTRON_RUN_AS_NODE: '1' },
  }),
}

// OpenCode 1.x Permission.disabled: last matching rule has pattern '*' and action 'deny'.
const disabledV1 = (rules, tool) => {
  const last = rules.findLast((rule) => wildcardMatch(tool, rule.permission))
  return last?.pattern === '*' && last.action === 'deny'
}
// OpenCode 2.x whollyDisabled: last matching rule has resource '*' and effect 'deny'.
const disabledV2 = (rules, action) => {
  const last = rules.findLast((rule) => wildcardMatch(action, rule.action))
  return last?.resource === '*' && last.effect === 'deny'
}
const evaluateV2 = (rules, action, resource = '*') =>
  rules.findLast((rule) => wildcardMatch(action, rule.action) && wildcardMatch(resource, rule.resource))?.effect ?? 'ask'

async function loadV2Plugin(state) {
  const dir = path.join(state, 'opencode-plugin', PLUGIN_ID)
  fs.mkdirSync(dir, { recursive: true })
  const file = path.join(dir, `index-${Math.random().toString(36).slice(2)}.js`)
  fs.writeFileSync(file, pluginSourceV2())
  return (await import(pathToFileURL(file).href)).default
}

function fakeV2PluginCtx(state, { appTools = null, sessions = {}, initialAgents = [] } = {}) {
  const hooks = {}
  const agentTransforms = []
  const agents = new Map(initialAgents.map((agent) => [agent.id, structuredClone(agent)]))
  const registration = { dispose: async () => {} }
  const domain = (name) => ({
    hook: async (hook, callback) => {
      ;(hooks[`${name}.${hook}`] ??= []).push(callback)
      return registration
    },
  })
  // Matches OpenCode 2.2.5's Agent.Info.default + AgentEditor contract (packages/core/src/agent.ts & plugin/host.ts).
  const defaultAgent = (id) => ({
    id,
    name: id,
    request: { settings: {}, headers: {}, body: {} },
    mode: 'primary',
    hidden: false,
    permissions: [
      { action: '*', resource: '*', effect: 'allow' },
      { action: 'read', resource: '*.env', effect: 'ask' },
      { action: 'read', resource: '*.env.*', effect: 'ask' },
      { action: 'read', resource: '*.env.example', effect: 'allow' },
    ],
  })
  const editor = {
    list: () => [...agents.values()],
    get: (id) => agents.get(id),
    default: () => {},
    update: (id, fn) => {
      const current = agents.get(id) ?? defaultAgent(id)
      if (!agents.has(id)) agents.set(id, current)
      fn(current)
      current.id = id
    },
    remove: (id) => agents.delete(id),
  }
  return {
    hooks,
    agents,
    agentTransforms,
    ctx: {
      options: { state, wrapper: path.join(state, 'runtime', 'shell-v2', 'zsh'), appTools },
      location: { directory: '/work', project: {} },
      session: {
        ...domain('session'),
        get: async ({ sessionID }) => {
          if (!sessions[sessionID]) throw new Error('not found')
          return sessions[sessionID]
        },
      },
      agent: {
        transform: async (callback) => {
          agentTransforms.push(callback)
          callback(editor)
          return registration
        },
      },
      tool: domain('tool'),
      permission: domain('permission'),
      shell: domain('shell'),
      mcp: { transform: async () => registration },
    },
  }
}

async function runContextHook(hooks, event) {
  for (const fn of hooks['session.context'] ?? []) await fn(event)
  return event
}

function fakeChild() {
  const child = new EventEmitter()
  child.stdin = new PassThrough()
  child.stdout = new PassThrough()
  child.stderr = new PassThrough()
  child.pid = 4321
  child.exitCode = null
  child.kill = (signal) => {
    setImmediate(() => {
      if (child.exitCode === null) {
        child.exitCode = -1
        child.emit('exit', null, signal)
      }
    })
    return true
  }
  child.stdin.on('finish', () =>
    setImmediate(() => {
      if (child.exitCode === null) {
        child.exitCode = 0
        child.emit('exit', 0, null)
      }
    }),
  )
  setImmediate(() => child.stdout.write(JSON.stringify({ url: 'http://127.0.0.1:4096' }) + '\n'))
  return child
}

const until = async (condition, what = 'condition', ms = 3000) => {
  const end = Date.now() + ms
  while (!condition()) {
    if (Date.now() > end) throw new Error(`timed out waiting for ${what}`)
    await new Promise((resolve) => setTimeout(resolve, 5))
  }
}

test('MAIN_ONLY_APP_TOOLS stays in sync with mainOnly + group="turn" + Codex subagent denylist + root-only UI tools while keeping preview/terminal tools allowed', async () => {
  const dir = path.resolve(import.meta.dirname, '../../app/electron/agent-tools')
  const discovered = []
  for (const file of fs.readdirSync(dir).filter((name) => name.endsWith('.mjs')).sort()) {
    const mod = await import(pathToFileURL(path.join(dir, file)).href)
    for (const tool of mod.tools ?? []) {
      if (tool.mainOnly === true || mod.group === 'turn') discovered.push(tool.name)
    }
  }
  discovered.push('load_tools')
  for (const required of discovered) {
    assert.equal(MAIN_ONLY_APP_TOOLS.includes(required), true, `${required} must be in MAIN_ONLY_APP_TOOLS`)
  }
  const expectedParity = [...new Set([...discovered, ...SUBAGENT_DENIED_APP_TOOL_NAMES, 'show_widget', 'read_me', 'SendUserFile'])].sort()
  assert.deepEqual([...MAIN_ONLY_APP_TOOLS].sort(), expectedParity)
  assert.equal(new Set(MAIN_ONLY_APP_TOOLS).size, MAIN_ONLY_APP_TOOLS.length, 'no duplicate entries')
  for (const allowed of ['preview_start', 'screenshot', 'read_page', 'run_in_terminal', 'read_terminal', 'list_sessions']) {
    assert.equal(MAIN_ONLY_APP_TOOLS.includes(allowed), false, `${allowed} must remain available to general subagents`)
  }
  const server = appToolsServer(APP_TOOLS_ENV)
  const devtools = devtoolsServer(APP_TOOLS_ENV)
  assert.deepEqual(globalAppMcpServers(server, devtools), ['code_desktop', 'chrome-devtools'])
  assert.deepEqual(subagentAppToolDenies('explore', server, devtools), ['code_desktop_*', 'chrome-devtools_*'])
  assert.deepEqual(subagentAppToolDenies('worker', server, devtools), ['code_desktop_*', 'chrome-devtools_*'])
  assert.deepEqual(subagentAppToolDenies('general', server, devtools), mainOnlyAppToolNames(server))
  assert.deepEqual(subagentAppToolDenies('custom-agent', server, devtools, { isSubagent: true }), mainOnlyAppToolNames(server))
  assert.deepEqual(subagentAppToolDenies('build', server, devtools), [])
  assert.deepEqual(subagentAppToolDenies('explore', null, null), [])
  assert.deepEqual(subagentAppToolDenies('worker', null, null), [])
})

test('subagentNameOf extracts agent ids from 2.x info.agent and 1.x/MiMo (@agent[ subagent]) titles', () => {
  assert.equal(subagentNameOf({ agent: 'explore', title: 'Anything' }), 'explore')
  assert.equal(subagentNameOf({ agent: 'general', title: 'Anything' }), 'general')
  assert.equal(subagentNameOf({ title: 'Search auth handlers (@explore subagent)' }), 'explore')
  assert.equal(subagentNameOf({ title: 'Verify login UI (@general subagent)' }), 'general')
  assert.equal(subagentNameOf({ title: 'Actor task (@explore)' }), 'explore')
  assert.equal(subagentNameOf({ title: 'Regular session title' }), null)
})

test('(a) /btw side-question sessions deny all tools (* -> deny) in 1.x PATCH rules and v2 plugin tool filtering', async () => {
  assert.deepEqual(denyRules(SIDE_QUESTION_TOOLS, FLAVORS.opencode), [{ permission: '*', pattern: '*', action: 'deny' }])
  for (const tool of ['read', 'bash', 'edit', 'code_desktop_screenshot', 'chrome-devtools_list_pages', 'github_search']) {
    assert.equal(disabledV1(denyRules(SIDE_QUESTION_TOOLS, FLAVORS.opencode), tool), true, tool)
  }
  const stepTools = { read: {}, code_desktop_screenshot: {}, 'chrome-devtools_list_pages': {} }
  dropDisabledTools(stepTools, SIDE_QUESTION_TOOLS)
  assert.deepEqual(stepTools, {})

  // End-to-end 1.x sideQuestion fork: PATCHes * -> deny before prompt_async, writes runtime without appTools, and cleans up.
  const home = tmp('ocb-tier1-btw-')
  const cwd = path.join(home, 'w')
  fs.mkdirSync(cwd)
  const bridge = new Bridge({
    flavor: FLAVORS.opencode,
    binary: '',
    stateDir: path.join(home, 'state'),
    env: { HOME: home, ...APP_TOOLS_ENV },
    input: new PassThrough(),
    output: new PassThrough(),
  })
  bridge.config.write()
  const order = []
  let capturedRuntime = null
  bridge.notify = () => {}
  bridge.api = async (method, route, options) => {
    order.push({ method, route, body: options?.body })
    if (method === 'GET' && route === '/config/providers') {
      return { providers: [{ id: 'anthropic', name: 'Anthropic', models: { 'claude-sonnet-4-5': { id: 'claude-sonnet-4-5', name: 'Sonnet', tool_call: true } } }], default: { anthropic: 'claude-sonnet-4-5' } }
    }
    if (method === 'GET' && route === '/session/ses_parent') return { id: 'ses_parent', directory: cwd, title: 'Parent' }
    if (method === 'GET' && route === '/session/ses_parent/message') return []
    if (method === 'GET' && route === '/agent') return [{ name: 'build', mode: 'primary', native: true }]
    if (method === 'POST' && route === '/session/ses_parent/fork') return { id: 'ses_side_fork', directory: cwd, title: 'Fork' }
    if (method === 'GET' && route === '/session/ses_side_fork/message') {
      return order.some((entry) => entry.route === '/session/ses_side_fork/prompt_async')
        ? [{ info: { id: 'msg_a1', role: 'assistant' }, parts: [{ type: 'text', text: 'Concise side answer.' }] }]
        : []
    }
    if (method === 'PATCH' && route === '/session/ses_side_fork') {
      capturedRuntime = JSON.parse(fs.readFileSync(path.join(bridge.config.runtimeDir, 'sessions', 'ses_side_fork.json'), 'utf8'))
      return {}
    }
    if (method === 'POST' && route === '/session/ses_side_fork/prompt_async') {
      setImmediate(() => {
        bridge.onEvent({ type: 'message.updated', properties: { sessionID: 'ses_side_fork', info: { id: 'msg_a1', sessionID: 'ses_side_fork', role: 'assistant' } } })
        bridge.onEvent({ type: 'message.part.updated', properties: { sessionID: 'ses_side_fork', part: { id: 'prt_1', sessionID: 'ses_side_fork', messageID: 'msg_a1', type: 'text', text: 'Concise side answer.', time: { start: 1, end: 2 } } } })
        bridge.onEvent({ type: 'session.idle', properties: { sessionID: 'ses_side_fork' } })
      })
      return {}
    }
    return {}
  }
  const res = await bridge.sideQuestion({ threadId: 'ses_parent', question: 'What happened?', requestId: 'req-btw-1' })
  assert.equal(res.text, 'Concise side answer.')
  assert.equal(capturedRuntime.appTools, undefined, '/btw fork runtime must never carry appTools.session')
  assert.equal(capturedRuntime.sideQuestion, true)
  assert.deepEqual(capturedRuntime.tools, SIDE_QUESTION_TOOLS)
  const patchIdx = order.findIndex((entry) => entry.method === 'PATCH' && entry.route === '/session/ses_side_fork')
  const promptIdx = order.findIndex((entry) => entry.method === 'POST' && entry.route === '/session/ses_side_fork/prompt_async')
  assert.ok(patchIdx >= 0 && promptIdx > patchIdx, 'PATCH * -> deny must complete before prompt_async')
  assert.deepEqual(order[patchIdx].body.permission, [{ permission: '*', pattern: '*', action: 'deny' }])
  assert.equal(fs.existsSync(path.join(bridge.config.runtimeDir, 'sessions', 'ses_side_fork.json')), false, 'cleaned up after answer')
})

test('(b) tools.js denyRules & effectiveToolSelection deny code_desktop_* and chrome-devtools_* when lacking appTools.session, leaving interactive sessions untouched', () => {
  const appTools = appToolsServer(APP_TOOLS_ENV)
  const devtools = devtoolsServer(APP_TOOLS_ENV)

  // Sessionless (no appToolsSession, or runtime without appTools.session): denies both global MCP servers.
  const sessionlessRules = denyRules({ disabled: ['webfetch'], disabledServers: [] }, FLAVORS.opencode, {
    appTools,
    devtools,
    runtime: { root: 'ses_helper', cwd: '/w' },
  })
  assert.deepEqual(sessionlessRules, [
    { permission: 'webfetch', pattern: '*', action: 'deny' },
    { permission: 'code_desktop_*', pattern: '*', action: 'deny' },
    { permission: 'chrome-devtools_*', pattern: '*', action: 'deny' },
  ])

  // Interactive session (appToolsSession present): selection is completely untouched.
  assert.equal(effectiveToolSelection(null, { appTools, devtools, appToolsSession: 'ses_main' }), null)
  assert.deepEqual(
    denyRules({ disabled: ['webfetch'], disabledServers: [] }, FLAVORS.opencode, {
      appTools,
      devtools,
      runtime: { root: 'ses_main', appTools: { prefix: 'code_desktop_', session: 'ses_main' } },
    }),
    [{ permission: 'webfetch', pattern: '*', action: 'deny' }],
  )

  // Without appTools configured: nothing added even without a session.
  assert.deepEqual(denyRules(null, FLAVORS.opencode, { appTools: null, appToolsSession: null }), [])
})

test('(b) 1.x interactive vs sessionless (ephemeral) threads: interactive keeps all tools, sessionless denies code_desktop_* and chrome-devtools_*', async () => {
  const home = tmp('ocb-tier1-v1-threads-')
  const cwd = path.join(home, 'w')
  fs.mkdirSync(cwd)
  const bridge = new Bridge({
    flavor: FLAVORS.opencode,
    binary: '',
    stateDir: path.join(home, 'state'),
    env: { HOME: home, XDG_DATA_HOME: path.join(home, 'data'), ...APP_TOOLS_ENV },
    input: new PassThrough(),
    output: new PassThrough(),
  })
  bridge.config.write()
  const patches = new Map()
  let seq = 0
  bridge.notify = () => {}
  bridge.api = async (method, route, options) => {
    if (method === 'POST' && route === '/session') return { id: `ses_${++seq}`, directory: cwd, title: options?.body?.title ?? 'Session' }
    if (method === 'PATCH' && /^\/session\/ses_\d+$/.test(route) && options?.body?.permission) {
      const id = route.slice('/session/'.length)
      patches.set(id, [...(patches.get(id) ?? []), options.body.permission])
    }
    if (method === 'GET' && route === '/config') return {}
    if (method === 'GET' && route === '/experimental/session') {
      return [...bridge.threads.values()].map((t) => ({ id: t.id, directory: t.cwd, title: 'Named session', time: { created: 1, updated: 2 } }))
    }
    return {}
  }

  // 1. Main interactive user session (with Refuseless/DeepSeek model): keeps appTools.session, progress note, and allows code_desktop_*.
  const interactive = await bridge.createThread({ cwd, model: 'deepseek/deepseek-reasoner', approvalPolicy: 'on-request', sandbox: 'workspace-write' })
  const mainRuntime = JSON.parse(fs.readFileSync(path.join(bridge.config.runtimeDir, 'sessions', `${interactive.id}.json`), 'utf8'))
  assert.deepEqual(mainRuntime.appTools, { prefix: 'code_desktop_', session: interactive.id })
  assert.match(mainRuntime.instructions ?? '', /Working visibly in OpenClaude Desktop/)
  const mainRules = patches.get(interactive.id).at(-1)
  assert.equal(patches.get(interactive.id).length, 1, 'computed once with no startup race')
  assert.equal(evaluateRules(mainRules, 'code_desktop_screenshot', '*'), 'allow')
  assert.equal(disabledV1(mainRules, 'code_desktop_screenshot'), false)
  assert.equal(disabledV1(mainRules, 'chrome-devtools_list_pages'), false)

  // 2. Ephemeral helper thread (e.g. chat-memory synthesis): no appTools.session, no progress note, denies global MCP servers, hidden from thread/list, keeps ephemeral:false for thread/delete cleanup.
  const helper = await bridge.createThread({ cwd, model: 'deepseek/deepseek-reasoner', approvalPolicy: 'never', sandbox: 'read-only', ephemeral: true })
  const helperRuntime = JSON.parse(fs.readFileSync(path.join(bridge.config.runtimeDir, 'sessions', `${helper.id}.json`), 'utf8'))
  assert.equal(helperRuntime.appTools, undefined)
  assert.equal(helperRuntime.instructions, null, 'no progress note on sessionless helper threads')
  const helperRules = patches.get(helper.id).at(-1)
  assert.equal(disabledV1(helperRules, 'code_desktop_screenshot'), true)
  assert.equal(disabledV1(helperRules, 'code_desktop_Workflow'), true)
  assert.equal(disabledV1(helperRules, 'chrome-devtools_list_pages'), true)
  assert.equal(disabledV1(helperRules, 'read'), false, 'read stays available if needed')
  assert.equal(helper.threadObject().ephemeral, false, 'preserves thread/delete cleanup contract for bridged callers')
  const listed = await bridge.listThreads({ limit: 50 })
  assert.deepEqual(listed.data.map((t) => t.id), [interactive.id], 'ephemeral helper thread stays out of thread/list')
})

test('(c) 1.x BridgeConfig.overlay(): static agent.explore and agent.general permissions preserve user & EXTRA permissions and builtin agent scope', async () => {
  const home = tmp('ocb-tier1-v1-cfg-')
  fs.mkdirSync(path.join(home, '.config', 'opencode'), { recursive: true })
  fs.writeFileSync(
    path.join(home, '.config', 'opencode', 'opencode.jsonc'),
    `{
      // Existing user subagent customizations
      "agent": {
        "explore": { "permission": { "webfetch": "deny" } },
        "general": { "permission": { "bash": { "*": "ask", "npm test*": "allow" } } }
      }
    }`,
  )
  const config = new BridgeConfig({
    flavor: FLAVORS.opencode,
    stateDir: path.join(home, 'state'),
    env: {
      HOME: home,
      XDG_CONFIG_HOME: path.join(home, '.config'),
      PATH: process.env.PATH,
      SHELL: '/bin/sh',
      ...APP_TOOLS_ENV,
      CODE_DESKTOP_OPENCODE_CONFIG_EXTRA: JSON.stringify({
        agent: { explore: { model: 'anthropic/claude-haiku-4-5', permission: { codesearch: 'deny' } } },
      }),
    },
  })
  const overlay = config.overlay()
  assert.deepEqual(overlay.agent.explore, {
    model: 'anthropic/claude-haiku-4-5',
    permission: {
      webfetch: 'deny',
      codesearch: 'deny',
      'code_desktop_*': 'deny',
      'chrome-devtools_*': 'deny',
    },
  })
  const expectedGeneralDenies = Object.fromEntries(mainOnlyAppToolNames(appToolsServer(APP_TOOLS_ENV)).map((tool) => [tool, 'deny']))
  assert.deepEqual(overlay.agent.general, {
    permission: {
      bash: { '*': 'ask', 'npm test*': 'allow' },
      ...expectedGeneralDenies,
    },
  })
  assert.deepEqual(overlay.agent.worker, {
    mode: 'subagent',
    description: WORKER_SUBAGENT_DESCRIPTION,
    permission: {
      question: 'deny',
      task: 'deny',
      'code_desktop_*': 'deny',
      'chrome-devtools_*': 'deny',
    },
  })
  assert.equal(overlay.agent.general.permission.code_desktop_screenshot, undefined)
  assert.equal(overlay.agent.general.permission['chrome-devtools_*'], undefined)

  // String shorthand and user worker customizations are preserved rather than clobbered.
  const shorthandOverlay = opencodeSubagentOverlay(appToolsServer(APP_TOOLS_ENV), devtoolsServer(APP_TOOLS_ENV), {
    explore: { permission: 'deny' },
    general: { permission: 'ask' },
    worker: { description: 'Custom coding worker', model: 'openai/gpt-5', permission: 'ask' },
  })
  assert.equal(shorthandOverlay.explore.permission['*'], 'deny')
  assert.equal(shorthandOverlay.explore.permission['code_desktop_*'], 'deny')
  assert.equal(shorthandOverlay.general.permission['*'], 'ask')
  assert.equal(shorthandOverlay.general.permission.code_desktop_update_plan, 'deny')
  assert.equal(shorthandOverlay.general.permission.code_desktop_show_widget, 'deny')
  assert.equal(shorthandOverlay.worker.mode, 'subagent')
  assert.equal(shorthandOverlay.worker.description, 'Custom coding worker')
  assert.equal(shorthandOverlay.worker.model, 'openai/gpt-5')
  assert.equal(shorthandOverlay.worker.permission['*'], 'ask')
  assert.equal(shorthandOverlay.worker.permission.question, 'deny')
  assert.equal(shorthandOverlay.worker.permission.task, 'deny')
  assert.equal(shorthandOverlay.worker.permission['code_desktop_*'], 'deny')
  assert.equal(shorthandOverlay.worker.permission['chrome-devtools_*'], 'deny')

  // User global config worker customizations and CODE_DESKTOP_OPENCODE_CONFIG_EXTRA worker fields survive overlay merge.
  const workerHome = tmp('ocb-tier1-v1-worker-')
  fs.mkdirSync(path.join(workerHome, '.config', 'opencode'), { recursive: true })
  fs.writeFileSync(
    path.join(workerHome, '.config', 'opencode', 'opencode.jsonc'),
    `{
      "agent": {
        "worker": { "description": "User worker", "model": "anthropic/claude-sonnet-4-5", "permission": { "webfetch": "deny" } }
      }
    }`,
  )
  const workerCfg = new BridgeConfig({
    flavor: FLAVORS.opencode,
    stateDir: path.join(workerHome, 'state'),
    env: {
      HOME: workerHome,
      XDG_CONFIG_HOME: path.join(workerHome, '.config'),
      PATH: process.env.PATH,
      SHELL: '/bin/sh',
      ...APP_TOOLS_ENV,
      CODE_DESKTOP_OPENCODE_CONFIG_EXTRA: JSON.stringify({
        agent: { worker: { permission: { codesearch: 'deny' } } },
      }),
    },
  })
  assert.deepEqual(workerCfg.overlay().agent.worker, {
    mode: 'subagent',
    description: 'User worker',
    model: 'anthropic/claude-sonnet-4-5',
    permission: {
      webfetch: 'deny',
      codesearch: 'deny',
      question: 'deny',
      task: 'deny',
      'code_desktop_*': 'deny',
      'chrome-devtools_*': 'deny',
    },
  })

  // Without appTools env (or in workflow runner mode), no `agent` key is injected.
  const plain = new BridgeConfig({ flavor: FLAVORS.opencode, stateDir: path.join(home, 'plain'), env: { HOME: home, PATH: process.env.PATH, SHELL: '/bin/sh' } })
  assert.equal(plain.overlay().agent, undefined)
  const runner = new BridgeConfig({
    flavor: FLAVORS.opencode,
    stateDir: path.join(home, 'runner'),
    env: { HOME: home, PATH: process.env.PATH, SHELL: '/bin/sh', ...APP_TOOLS_ENV, CODE_DESKTOP_WORKFLOW_RUNNER: '1' },
  })
  assert.equal(runner.overlay().agent, undefined)
  assert.equal(runner.overlay().mcp, undefined)

  // agents/list still marks untouched explore & general as 'builtin' even when GET /config includes the bridge's own overlay.
  const cleanHome = tmp('ocb-tier1-agents-list-')
  const bridge = new Bridge({
    flavor: FLAVORS.opencode,
    binary: '',
    stateDir: path.join(cleanHome, 'state'),
    env: { HOME: cleanHome, ...APP_TOOLS_ENV },
    input: new PassThrough(),
    output: new PassThrough(),
  })
  const cleanOverlay = bridge.config.overlay()
  bridge.api = async (method, route) => {
    if (method === 'GET' && route === '/agent') {
      return [
        { name: 'build', mode: 'primary', native: true },
        { name: 'explore', mode: 'subagent', native: true },
        { name: 'general', mode: 'subagent', native: true },
        { name: 'worker', mode: 'subagent', native: false },
      ]
    }
    if (method === 'GET' && route === '/config') return cleanOverlay
    return {}
  }
  const listed = await bridge.agentsList({ cwd: cleanHome })
  assert.deepEqual(
    listed.agents.map((a) => [a.name, a.scope]),
    [
      ['build', 'builtin'],
      ['explore', 'builtin'],
      ['general', 'builtin'],
      ['worker', 'builtin'],
    ],
  )
})

test('(c) 1.x childCreated subagents: explore denies all global MCP tools; general denies strictly mainOnly/ccd_turn/load_tools and keeps preview/verification tools', async () => {
  const home = tmp('ocb-tier1-v1-subagents-')
  const cwd = path.join(home, 'w')
  fs.mkdirSync(cwd)
  const bridge = new Bridge({
    flavor: FLAVORS.opencode,
    binary: '',
    stateDir: path.join(home, 'state'),
    env: { HOME: home, XDG_DATA_HOME: path.join(home, 'data'), ...APP_TOOLS_ENV },
    input: new PassThrough(),
    output: new PassThrough(),
  })
  bridge.config.write()
  const patches = new Map()
  bridge.notify = () => {}
  bridge.api = async (method, route, options) => {
    if (method === 'POST' && route === '/session') return { id: 'ses_root', directory: cwd, title: 'Main' }
    if (method === 'PATCH' && options?.body?.permission) patches.set(route.slice('/session/'.length), options.body.permission)
    if (method === 'GET' && route === '/config') return {}
    return {}
  }

  const root = await bridge.createThread({ cwd, approvalPolicy: 'on-request', sandbox: 'workspace-write' })
  await bridge.childCreated({ id: 'ses_explore', parentID: root.id, directory: cwd, title: 'Find callers (@explore subagent)', permission: [] })
  await bridge.childCreated({ id: 'ses_worker', parentID: root.id, directory: cwd, title: 'Implement fix (@worker subagent)', permission: [] })
  await bridge.childCreated({ id: 'ses_general', parentID: root.id, directory: cwd, title: 'Verify UI (@general subagent)', permission: [] })

  const exploreRules = patches.get('ses_explore')
  assert.equal(disabledV1(exploreRules, 'code_desktop_screenshot'), true)
  assert.equal(disabledV1(exploreRules, 'code_desktop_Workflow'), true)
  assert.equal(disabledV1(exploreRules, 'chrome-devtools_list_pages'), true)
  assert.equal(evaluateRules(exploreRules, 'read', 'src/index.js'), 'allow')

  const workerRules = patches.get('ses_worker')
  assert.equal(disabledV1(workerRules, 'code_desktop_screenshot'), true)
  assert.equal(disabledV1(workerRules, 'code_desktop_preview_start'), true)
  assert.equal(disabledV1(workerRules, 'code_desktop_Workflow'), true)
  assert.equal(disabledV1(workerRules, 'chrome-devtools_list_pages'), true)
  assert.equal(evaluateRules(workerRules, 'read', 'src/index.js'), 'allow')

  const generalRules = patches.get('ses_general')
  for (const denied of mainOnlyAppToolNames(bridge.appTools)) {
    assert.equal(disabledV1(generalRules, denied), true, `${denied} must be denied on general subagent`)
  }
  for (const allowed of ['code_desktop_screenshot', 'code_desktop_preview_start', 'code_desktop_read_terminal', 'code_desktop_run_in_terminal', 'code_desktop_read_page']) {
    assert.equal(disabledV1(generalRules, allowed), false, `${allowed} must remain enabled on general subagent`)
    assert.equal(evaluateRules(generalRules, allowed, '*'), 'allow', `${allowed} stays allowed`)
  }
  assert.equal(disabledV1(generalRules, 'chrome-devtools_list_pages'), false, 'chrome-devtools stays available to general subagent')
})

test('(b) & (c) OpenCode 2.x end-to-end: zero startup PATCH race on interactive threads, sessionless MCP denial, and Step-1 static subagent tool scoping', async () => {
  const fake = createV2Fake({ cwd: '/home' })
  fake.state.models = [{ id: 'claude-x', providerID: 'anthropic', name: 'Claude X', capabilities: { tools: true, input: ['text'], output: ['text'] }, variants: [], cost: [], limit: { context: 200000, output: 32000 }, enabled: true }]
  fake.state.providers = [{ id: 'anthropic', name: 'Anthropic', activation: 'enabled', package: 'aisdk:@ai-sdk/anthropic' }]
  fake.state.defaultModel = fake.state.models[0]
  fake.state.agents = [
    { id: 'build', name: 'Build', mode: 'primary', permissions: [] },
    {
      id: 'explore',
      name: 'Explore',
      mode: 'subagent',
      permissions: [
        { action: '*', resource: '*', effect: 'allow' },
        { action: 'read', resource: '*.env', effect: 'ask' },
        { action: 'read', resource: '*.env.*', effect: 'ask' },
        { action: 'read', resource: '*.env.example', effect: 'allow' },
        { action: '*', resource: '*', effect: 'deny' },
        { action: 'read', resource: '*', effect: 'allow' },
        { action: 'glob', resource: '*', effect: 'allow' },
        { action: 'grep', resource: '*', effect: 'allow' },
      ],
    },
    {
      id: 'general',
      name: 'General',
      mode: 'subagent',
      permissions: [
        { action: '*', resource: '*', effect: 'allow' },
        { action: 'read', resource: '*.env', effect: 'ask' },
        { action: 'read', resource: '*.env.*', effect: 'ask' },
        { action: 'read', resource: '*.env.example', effect: 'allow' },
        { action: 'question', resource: '*', effect: 'deny' },
        { action: 'subagent', resource: '*', effect: 'deny' },
      ],
    },
    {
      id: 'worker',
      name: 'Worker',
      mode: 'subagent',
      description: WORKER_SUBAGENT_DESCRIPTION,
      permissions: [
        { action: '*', resource: '*', effect: 'allow' },
        { action: 'read', resource: '*.env', effect: 'ask' },
        { action: 'read', resource: '*.env.*', effect: 'ask' },
        { action: 'read', resource: '*.env.example', effect: 'allow' },
        { action: 'question', resource: '*', effect: 'deny' },
        { action: 'subagent', resource: '*', effect: 'deny' },
        { action: 'code_desktop_*', resource: '*', effect: 'deny' },
        { action: 'chrome-devtools_*', resource: '*', effect: 'deny' },
      ],
    },
  ]

  const home = tmp('ocb-tier1-v2-')
  const cwd = path.join(home, 'w')
  fs.mkdirSync(cwd)
  const bridge = new Bridge({
    flavor: OC2,
    binary: '/opt/opencode',
    stateDir: path.join(home, 'state'),
    env: {
      HOME: home,
      XDG_DATA_HOME: path.join(home, 'data'),
      XDG_CONFIG_HOME: path.join(home, 'xdg'),
      SHELL: '/bin/zsh',
      PATH: '/usr/bin:/bin',
      ...APP_TOOLS_ENV,
    },
    input: new PassThrough(),
    output: new PassThrough(),
  })
  bridge.v2.fetch = fake.fetch
  bridge.v2.claude = noClaude()
  bridge.v2.spawn = (_command, _args, options) => {
    fake.serve(options.env)
    return fakeChild()
  }
  const notes = []
  bridge.notify = (method, params) => notes.push({ method, params })
  await bridge.ensureServer()
  await until(() => fake.openStreams > 0, 'v2 event stream')

  try {
    // 1. Main interactive thread: POST /api/session has code_desktop_* allow, zero PATCHes needed during thread/start!
    const beforeStart = fake.state.requests.length
    const started = await bridge.handle('thread/start', {
      cwd,
      approvalPolicy: 'on-request',
      sandbox: 'workspace-write',
      codeDesktop: { stablePrefix: 'tools' },
    })
    const mainId = started.thread.id
    const mainCreate = fake.state.requests.slice(beforeStart).find((r) => r.method === 'POST' && r.path === '/api/session')
    const mainPatches = fake.state.requests.slice(beforeStart).filter((r) => r.method === 'PATCH' && r.path === `/api/session/${mainId}`)
    assert.equal(mainPatches.length, 0, 'no redundant PATCH on interactive v2 thread/start (no startup race)')
    assert.equal(evaluateV2(mainCreate.body.permissions, 'code_desktop_screenshot'), 'allow')
    assert.equal(disabledV2(mainCreate.body.permissions, 'code_desktop_screenshot'), false)
    assert.equal(disabledV2(mainCreate.body.permissions, 'chrome-devtools_list_pages'), false)

    // 2. Ephemeral helper thread on v2: POST /api/session immediately denies code_desktop_* and chrome-devtools_*, zero extra PATCH!
    const beforeHelper = fake.state.requests.length
    const helperStarted = await bridge.handle('thread/start', {
      cwd,
      approvalPolicy: 'never',
      sandbox: 'read-only',
      ephemeral: true,
    })
    const helperId = helperStarted.thread.id
    const helperCreate = fake.state.requests.slice(beforeHelper).find((r) => r.method === 'POST' && r.path === '/api/session')
    const helperPatches = fake.state.requests.slice(beforeHelper).filter((r) => r.method === 'PATCH' && r.path === `/api/session/${helperId}`)
    assert.equal(helperPatches.length, 0, 'sessionless v2 thread gets its MCP denies right in POST /api/session')
    assert.equal(disabledV2(helperCreate.body.permissions, 'code_desktop_screenshot'), true)
    assert.equal(disabledV2(helperCreate.body.permissions, 'chrome-devtools_list_pages'), true)
    const helperRuntime = JSON.parse(fs.readFileSync(path.join(bridge.config.runtimeDir, 'sessions', `${helperId}.json`), 'utf8'))
    assert.equal(helperRuntime.appTools, undefined)
    assert.deepEqual(helperRuntime.tools.disabledServers, ['code_desktop', 'chrome-devtools'])

    // 3. Explore, Worker & General subagents on v2: plugin registers `worker` via ctx.agent.transform, and BOTH Step-1 context hook AND childRulesV2 PATCH agree 100%!
    const exploreChild = fake.makeSession({ parentID: mainId, title: 'Search codebase', agent: 'explore' })
    const workerChild = fake.makeSession({ parentID: mainId, title: 'Edit and test module', agent: 'worker' })
    const generalChild = fake.makeSession({ parentID: mainId, title: 'Check preview', agent: 'general' })

    const plugin = await loadV2Plugin(bridge.stateDir)
    const pluginOptions = bridge.config.pluginOptions()
    const { ctx, hooks, agents } = fakeV2PluginCtx(bridge.stateDir, {
      appTools: pluginOptions.appTools,
      sessions: {
        [mainId]: fake.state.sessions.find((s) => s.id === mainId),
        [helperId]: fake.state.sessions.find((s) => s.id === helperId),
        [exploreChild.id]: exploreChild,
        [workerChild.id]: workerChild,
        [generalChild.id]: generalChild,
      },
    })
    await plugin.setup(ctx)

    // Built-in `worker` subagent registered via ctx.agent.transform with zero app MCP tools and no nested subagents.
    const registeredWorker = agents.get('worker')
    assert.ok(registeredWorker, 'v2 plugin must register built-in worker subagent via ctx.agent.transform')
    assert.equal(registeredWorker.name, 'Worker')
    assert.equal(registeredWorker.mode, 'subagent')
    assert.equal(registeredWorker.description, WORKER_SUBAGENT_DESCRIPTION)
    assert.equal(disabledV2(registeredWorker.permissions, 'question'), true)
    assert.equal(disabledV2(registeredWorker.permissions, 'subagent'), true)
    assert.equal(disabledV2(registeredWorker.permissions, 'code_desktop_screenshot'), true)
    assert.equal(disabledV2(registeredWorker.permissions, 'chrome-devtools_list_pages'), true)
    assert.equal(evaluateV2(registeredWorker.permissions, 'edit', '/w/a.js'), 'allow')

    // Never overwrite a user's existing custom `worker` agent.
    const customWorker = { id: 'worker', name: 'My Custom Worker', mode: 'subagent', description: 'User custom worker', permissions: [{ action: 'read', resource: '*', effect: 'allow' }] }
    const customCtx = fakeV2PluginCtx(bridge.stateDir, { appTools: pluginOptions.appTools, initialAgents: [customWorker] })
    await plugin.setup(customCtx.ctx)
    assert.deepEqual(customCtx.agents.get('worker'), customWorker, 'existing user worker agent must never be overwritten')

    // Without appTools configured, no `worker` transform is registered.
    const plainCtx = fakeV2PluginCtx(bridge.stateDir, { appTools: null })
    await plugin.setup(plainCtx.ctx)
    assert.equal(plainCtx.agents.get('worker'), undefined)

    // v2 agents/list marks `worker` as builtin (via BUILTIN_AGENTS_V2).
    const v2Listed = await bridge.agentsList({ cwd })
    assert.equal(v2Listed.agents.find((a) => a.name === 'worker')?.scope, 'builtin')

    const allTools = () => ({
      read: {},
      edit: {},
      grep: {},
      shell: {},
      code_desktop_screenshot: {},
      code_desktop_preview_start: {},
      code_desktop_Workflow: {},
      code_desktop_WorkflowStop: {},
      code_desktop_CronCreate: {},
      code_desktop_CronList: {},
      code_desktop_CronDelete: {},
      code_desktop_ReportFindings: {},
      code_desktop_AskUserQuestion: {},
      code_desktop_show_widget: {},
      code_desktop_read_me: {},
      code_desktop_SendUserFile: {},
      code_desktop_dismiss_task: {},
      code_desktop_mark_chapter: {},
      code_desktop_start_session: {},
      code_desktop_hand_off_to_session: {},
      code_desktop_list_start_targets: {},
      code_desktop_send_message: {},
      code_desktop_SendMessage: {},
      code_desktop_set_session_title: {},
      code_desktop_update_plan: {},
      code_desktop_wrap_up: {},
      code_desktop_load_tools: {},
      'chrome-devtools_list_pages': {},
      github_search: {},
    })

    // Step 1 BEFORE childCreated has even run: plugin already strips exact subagent tools so Step 1 == Step 2 (100% KV-cache hit)!
    const exploreStep1 = await runContextHook(hooks, { sessionID: exploreChild.id, agent: 'explore', model: { id: 'claude-x', providerID: 'anthropic' }, system: [], messages: [], tools: allTools() })
    assert.deepEqual(Object.keys(exploreStep1.tools), ['read', 'edit', 'grep', 'shell', 'github_search'])

    const workerStep1 = await runContextHook(hooks, { sessionID: workerChild.id, agent: 'worker', model: { id: 'claude-x', providerID: 'anthropic' }, system: [], messages: [], tools: allTools() })
    assert.deepEqual(Object.keys(workerStep1.tools), ['read', 'edit', 'grep', 'shell', 'github_search'])

    const generalStep1 = await runContextHook(hooks, { sessionID: generalChild.id, agent: 'general', model: { id: 'claude-x', providerID: 'anthropic' }, system: [], messages: [], tools: allTools() })
    assert.deepEqual(Object.keys(generalStep1.tools), [
      'read',
      'edit',
      'grep',
      'shell',
      'code_desktop_screenshot',
      'code_desktop_preview_start',
      'chrome-devtools_list_pages',
      'github_search',
    ])

    // Main interactive session keeps every tool!
    const mainStep1 = await runContextHook(hooks, { sessionID: mainId, agent: 'build', model: { id: 'claude-x', providerID: 'anthropic' }, system: [], messages: [], tools: allTools() })
    assert.deepEqual(Object.keys(mainStep1.tools), Object.keys(allTools()))

    // Sessionless helper session drops code_desktop_* and chrome-devtools_* while keeping other tools!
    const helperStep1 = await runContextHook(hooks, { sessionID: helperId, agent: 'build', model: { id: 'claude-x', providerID: 'anthropic' }, system: [], messages: [], tools: allTools() })
    assert.deepEqual(Object.keys(helperStep1.tools), ['read', 'edit', 'grep', 'shell', 'github_search'])

    // Now emit session.created for explore, worker, and general and verify childRulesV2 PATCHes the exact same denies, and Step 2 matches Step 1 byte-for-byte!
    const fromSub = fake.state.requests.length
    fake.emit('session.created', { sessionID: exploreChild.id, parentID: mainId, projectID: 'prj_fake', location: exploreChild.location, slug: 'e', title: exploreChild.title, agent: 'explore', version: '2.2.5' })
    fake.emit('session.created', { sessionID: workerChild.id, parentID: mainId, projectID: 'prj_fake', location: workerChild.location, slug: 'w', title: workerChild.title, agent: 'worker', version: '2.2.5' })
    fake.emit('session.created', { sessionID: generalChild.id, parentID: mainId, projectID: 'prj_fake', location: generalChild.location, slug: 'g', title: generalChild.title, agent: 'general', version: '2.2.5' })
    await until(() => fake.state.requests.slice(fromSub).filter((r) => r.method === 'PATCH' && r.path === `/api/session/${exploreChild.id}`).length === 1, 'explore PATCH')
    await until(() => fake.state.requests.slice(fromSub).filter((r) => r.method === 'PATCH' && r.path === `/api/session/${workerChild.id}`).length === 1, 'worker PATCH')
    await until(() => fake.state.requests.slice(fromSub).filter((r) => r.method === 'PATCH' && r.path === `/api/session/${generalChild.id}`).length === 1, 'general PATCH')

    const explorePatched = fake.state.requests.slice(fromSub).find((r) => r.method === 'PATCH' && r.path === `/api/session/${exploreChild.id}`).body.permissions
    assert.equal(disabledV2(explorePatched, 'code_desktop_screenshot'), true)
    assert.equal(disabledV2(explorePatched, 'chrome-devtools_list_pages'), true)
    assert.equal(evaluateV2(explorePatched, 'read', '/w/a.js'), 'allow')

    const workerPatched = fake.state.requests.slice(fromSub).find((r) => r.method === 'PATCH' && r.path === `/api/session/${workerChild.id}`).body.permissions
    assert.equal(disabledV2(workerPatched, 'code_desktop_screenshot'), true)
    assert.equal(disabledV2(workerPatched, 'code_desktop_preview_start'), true)
    assert.equal(disabledV2(workerPatched, 'chrome-devtools_list_pages'), true)
    assert.equal(disabledV2(workerPatched, 'question'), true)
    assert.equal(disabledV2(workerPatched, 'subagent'), true)
    assert.equal(disabledV2(workerPatched, 'edit'), false, 'worker keeps file edit capability')
    assert.equal(evaluateV2(workerPatched, 'read', '/w/a.js'), 'allow')

    const generalPatched = fake.state.requests.slice(fromSub).find((r) => r.method === 'PATCH' && r.path === `/api/session/${generalChild.id}`).body.permissions
    for (const denied of mainOnlyAppToolNames(bridge.appTools)) {
      assert.equal(disabledV2(generalPatched, denied), true, `${denied} disabled in v2 general childRulesV2`)
    }
    assert.equal(disabledV2(generalPatched, 'code_desktop_screenshot'), false)
    assert.equal(evaluateV2(generalPatched, 'code_desktop_screenshot'), 'allow')
    assert.equal(disabledV2(generalPatched, 'chrome-devtools_list_pages'), false)

    const exploreStep2 = await runContextHook(hooks, { sessionID: exploreChild.id, agent: 'explore', model: { id: 'claude-x', providerID: 'anthropic' }, system: [], messages: [], tools: allTools() })
    const workerStep2 = await runContextHook(hooks, { sessionID: workerChild.id, agent: 'worker', model: { id: 'claude-x', providerID: 'anthropic' }, system: [], messages: [], tools: allTools() })
    const generalStep2 = await runContextHook(hooks, { sessionID: generalChild.id, agent: 'general', model: { id: 'claude-x', providerID: 'anthropic' }, system: [], messages: [], tools: allTools() })
    assert.deepEqual(Object.keys(exploreStep2.tools), Object.keys(exploreStep1.tools), 'explore Step 1 and Step 2 tool order is 100% static')
    assert.deepEqual(Object.keys(workerStep2.tools), Object.keys(workerStep1.tools), 'worker Step 1 and Step 2 tool order is 100% static')
    assert.deepEqual(Object.keys(generalStep2.tools), Object.keys(generalStep1.tools), 'general Step 1 and Step 2 tool order is 100% static')
    assert.deepEqual(fake.state.violations, [])
  } finally {
    await bridge.stop()
  }

  // Pure unit check on sessionRulesV2 / childRulesV2 helpers.
  const rootRules = sessionRulesV2({ home: '/Users/me', dataDir: '/Users/me/.local/share/opencode', flavor: FLAVORS.opencode, appToolsPrefix: 'code_desktop_' })
  const exploreRules = childRulesV2(rootRules, [], { agent: 'explore', appTools: appToolsServer(APP_TOOLS_ENV), devtools: devtoolsServer(APP_TOOLS_ENV) })
  assert.equal(disabledV2(exploreRules, 'code_desktop_preview_start'), true)
  assert.equal(disabledV2(exploreRules, 'chrome-devtools_click'), true)
  const workerRules = childRulesV2(rootRules, [], { agent: 'worker', appTools: appToolsServer(APP_TOOLS_ENV), devtools: devtoolsServer(APP_TOOLS_ENV) })
  assert.equal(disabledV2(workerRules, 'code_desktop_preview_start'), true)
  assert.equal(disabledV2(workerRules, 'chrome-devtools_click'), true)
  assert.equal(disabledV2(workerRules, 'edit'), false)
  const generalRules = childRulesV2(rootRules, [], { agent: 'general', appTools: appToolsServer(APP_TOOLS_ENV), devtools: devtoolsServer(APP_TOOLS_ENV) })
  assert.equal(disabledV2(generalRules, 'code_desktop_Workflow'), true)
  assert.equal(disabledV2(generalRules, 'code_desktop_start_session'), true)
  assert.equal(disabledV2(generalRules, 'code_desktop_update_plan'), true)
  assert.equal(disabledV2(generalRules, 'code_desktop_load_tools'), true)
  assert.equal(disabledV2(generalRules, 'code_desktop_show_widget'), true)
  assert.equal(disabledV2(generalRules, 'code_desktop_ReportFindings'), true)
  assert.equal(disabledV2(generalRules, 'code_desktop_preview_start'), false)
  const customRules = childRulesV2(rootRules, [], { agent: 'custom-researcher', appTools: appToolsServer(APP_TOOLS_ENV), devtools: devtoolsServer(APP_TOOLS_ENV) })
  assert.equal(disabledV2(customRules, 'code_desktop_show_widget'), true)
  assert.equal(disabledV2(customRules, 'code_desktop_SendUserFile'), true)
  assert.equal(disabledV2(customRules, 'code_desktop_preview_start'), false)
})
