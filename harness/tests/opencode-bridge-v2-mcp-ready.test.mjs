// OpenCode 2.x bridge: a folder's MCP servers and its first prompt. A folder OpenCode loaded just now connects its MCP
// servers in the background (core/src/mcp/index.ts reconcile: "Initial connections stay asynchronous"; GET /api/mcp
// lists them `pending` meanwhile), the tool registry takes a connected server's tools in 100 ms later (tool/mcp.ts
// debounces mcp.tools.changed), and a step runs with the tools registered when it starts (session/context.ts select).
// A prompt sent meanwhile ran without OpenClaude Desktop's own tools and without every connector's: the whole first turn
// of a CoWork session, whose folder is always new. So the bridge waits before a folder's first prompt (mcpReadyV2):
// none pending, then the registry's delay; bounded, never an error, and nothing more is asked of a folder seen ready
// until its servers change or it is loaded again.
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { EventEmitter } from 'node:events'
import { PassThrough } from 'node:stream'
import { FLAVORS, withApi } from '../packages/opencode-bridge/src/flavor.js'
import { Bridge } from '../packages/opencode-bridge/src/index.js'
import { createV2Fake, noClaude } from './fixtures/v2-fake.mjs'

const made = []
const tmp = () => { const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'ocb-v2-mcp-ready-'))); made.push(dir); return dir }
test.after(() => { for (const dir of made) fs.rmSync(dir, { recursive: true, force: true }) })
const OC2 = withApi(FLAVORS.opencode, 'v2')
/** The fake registry's delay after a server connected (tool/mcp.ts: 100 ms), and the bridge's wait for it, scaled down. */
const REGISTRY_MS = 30
const SETTLE_MS = 60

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

/**
 * A started v2 Bridge on the fake. `sent`: what the folder's MCP side looked like when each prompt reached OpenCode
 * ({pending: the servers still connecting, tools: the servers whose tools the registry had}).
 */
async function v2Bridge() {
  const fake = createV2Fake({ cwd: '/home' })
  fake.state.models = [{ id: 'claude-x', providerID: 'anthropic', name: 'Claude X', capabilities: { tools: true, input: ['text'], output: ['text'] }, variants: [], cost: [{ input: 3, output: 15 }], limit: { context: 200000, output: 32000 }, enabled: true }]
  fake.state.providers = [{ id: 'anthropic', name: 'Anthropic', activation: 'enabled', package: 'aisdk:@ai-sdk/anthropic' }]
  fake.state.defaultModel = fake.state.models[0]
  fake.state.agents = [{ id: 'build', name: 'Build', mode: 'primary', permissions: [] }]
  const home = tmp()
  const bridge = new Bridge({ flavor: OC2, binary: '/opt/opencode', stateDir: path.join(home, 'state'), env: { HOME: home, XDG_DATA_HOME: path.join(home, 'data'), XDG_CONFIG_HOME: path.join(home, 'xdg'), SHELL: '/bin/zsh', PATH: '/usr/bin:/bin' }, input: new PassThrough(), output: new PassThrough() })
  /** The tool registry: the servers whose tools a step would get. */
  const registry = new Set()
  const sent = []
  let failMcp = false
  bridge.v2.fetch = async (input, init) => {
    const request = input instanceof Request ? input : new Request(input, init)
    const { pathname } = new URL(request.url)
    if (request.method === 'GET' && pathname === '/api/mcp' && failMcp) return new Response(JSON.stringify({ _tag: 'UnknownError', message: 'boom' }), { status: 500, headers: { 'content-type': 'application/json' } })
    if (request.method === 'POST' && /\/(prompt|command)$/.test(pathname)) sent.push({ pending: fake.state.mcp.filter((server) => server.status.status === 'pending').map((server) => server.name), tools: [...registry].sort() })
    return fake.fetch(input, init)
  }
  bridge.v2.claude = noClaude()
  bridge.v2.spawn = (command, args, options) => { fake.serve(options.env); return fakeChild() }
  bridge.v2.claimMs = 60
  bridge.v2.resyncMs = 1
  bridge.v2.mcpPollMs = 5
  bridge.v2.mcpSettleMs = SETTLE_MS
  const notes = []
  bridge.notify = (method, params) => notes.push({ method, params })
  const logs = []
  bridge.log = (line) => logs.push(line)
  await bridge.ensureServer()
  await until(() => fake.openStreams > 0, 'the event stream')
  await new Promise((resolve) => setTimeout(resolve, 10))
  /** A folder loaded now: its servers pending, each connected after its delay, its tools registered REGISTRY_MS later. */
  const boot = (servers, directory = '/w') => {
    fake.state.mcp = Object.keys(servers).map((name) => ({ name, status: { status: 'pending' } }))
    for (const [name, ms] of Object.entries(servers)) {
      if (ms === null) continue
      setTimeout(() => {
        fake.state.mcp = fake.state.mcp.map((server) => (server.name === name ? { name, status: { status: 'connected' } } : server))
        fake.emit('mcp.status.changed', { server: name }, { location: { directory } })
        setTimeout(() => registry.add(name), REGISTRY_MS)
      }, ms)
    }
  }
  return { bridge, fake, home, notes, logs, sent, registry, boot, failMcp: (on) => { failMcp = on } }
}

const requests = (fake, method, pathname, from = 0) => fake.state.requests.slice(from).filter((request) => request.method === method && request.path === pathname)
const startThread = async (bridge, cwd = '/w') => bridge.threads.get((await bridge.handle('thread/start', { cwd, model: 'anthropic/claude-x' })).thread.id)
const turn = (bridge, threadId, text = 'hi') => bridge.handle('turn/start', { threadId, input: [{ type: 'text', text }] })
/** The turn's execution over, so the thread takes the next one. */
const finish = async (fake, live) => {
  fake.emit('session.execution.started', { sessionID: live.id })
  fake.emit('session.execution.succeeded', { sessionID: live.id })
  await until(() => !live.activeTurn && !live.busy, 'the turn ended')
}

test('a new folder: the first prompt waits for its MCP servers and for their tools, so the first turn has them', async () => {
  const { bridge, fake, sent, boot } = await v2Bridge()
  try {
    const live = await startThread(bridge)
    // The session is created, then (as in CoWork: a new folder per session) the first turn at once, servers connecting.
    boot({ code_desktop: 30, 'chrome-devtools': 70 })
    const started = Date.now()
    const { turn: first } = await turn(bridge, live.id)
    assert.equal(sent.length, 1)
    assert.deepEqual(sent[0].pending, [], 'no server was still connecting when the prompt was sent')
    assert.deepEqual(sent[0].tools, ['chrome-devtools', 'code_desktop'], 'the registry had every server\'s tools when the prompt was sent')
    assert.ok(Date.now() - started >= 70 + REGISTRY_MS, `sent after ${Date.now() - started} ms`)
    assert.ok(requests(fake, 'GET', '/api/mcp').every((request) => request.headers?.['x-opencode-directory'] === undefined || decodeURIComponent(request.headers['x-opencode-directory']) === '/w'))
    assert.equal(requests(fake, 'POST', `/api/session/${live.id}/prompt`)[0].body.id, first.id)
    assert.deepEqual(fake.state.violations, [])
  } finally { await bridge.stop() }
})

test('a folder seen ready is not asked again: its later turns send at once, without GET /api/mcp', async () => {
  const { bridge, fake, sent, boot } = await v2Bridge()
  try {
    const live = await startThread(bridge)
    boot({ code_desktop: 20 })
    await turn(bridge, live.id)
    await finish(fake, live)
    const from = fake.state.requests.length
    bridge.v2.mcpSettleMs = 2000
    const started = Date.now()
    await turn(bridge, live.id, 'again')
    assert.ok(Date.now() - started < 1000, `the second turn waited ${Date.now() - started} ms`)
    assert.equal(requests(fake, 'GET', '/api/mcp', from).length, 0)
    assert.equal(sent.length, 2)
    // Another session in the same folder: nothing asked either.
    const other = await startThread(bridge)
    await turn(bridge, other.id)
    assert.equal(requests(fake, 'GET', '/api/mcp', from).length, 0)
  } finally { await bridge.stop() }
})

test('a folder with no MCP server, or only settled ones (failed, disabled, needs_auth), waits for nobody', async () => {
  const { bridge, fake, sent } = await v2Bridge()
  try {
    bridge.v2.mcpReadyMs = 5000
    bridge.v2.mcpSettleMs = 2000
    const live = await startThread(bridge)
    const started = Date.now()
    await turn(bridge, live.id)
    // No connected server: no tools the registry could still be taking in.
    fake.state.mcp = [{ name: 'broken', status: { status: 'failed', error: 'spawn ENOENT' } }, { name: 'off', status: { status: 'disabled' } }, { name: 'remote', status: { status: 'needs_auth', error: 'sign in' } }]
    const other = await startThread(bridge, '/elsewhere')
    await turn(bridge, other.id)
    assert.ok(Date.now() - started < 1000, `waited ${Date.now() - started} ms`)
    assert.equal(sent.length, 2)
    assert.deepEqual([...bridge.v2.mcpReady].sort(), ['/elsewhere', '/w'])
  } finally { await bridge.stop() }
})

test('a server that never connects: the prompt is sent at the cap (never refused, never hung), and the cap is paid once', async () => {
  const { bridge, fake, sent, logs, boot } = await v2Bridge()
  try {
    bridge.v2.mcpReadyMs = 80
    const live = await startThread(bridge)
    boot({ code_desktop: 10, stuck: null })
    const started = Date.now()
    await turn(bridge, live.id)
    const waited = Date.now() - started
    assert.ok(waited >= 80 && waited < 2000, `sent after ${waited} ms`)
    assert.deepEqual(sent[0].pending, ['stuck'], 'sent with the stuck server still connecting')
    assert.deepEqual(sent[0].tools, ['code_desktop'], 'the server that did connect had its tools registered')
    assert.ok(logs.some((line) => /mcp \/w: still connecting after \d+ ms: stuck/.test(line)), logs.join('\n'))
    await finish(fake, live)
    // Still connecting: the folder was waited for once, the next turn does not pay the cap again.
    bridge.v2.mcpReadyMs = 5000
    const from = fake.state.requests.length
    const again = Date.now()
    await turn(bridge, live.id, 'again')
    assert.ok(Date.now() - again < 2000, `the second turn waited ${Date.now() - again} ms`)
    assert.equal(requests(fake, 'GET', '/api/mcp', from).length, 0)
    assert.deepEqual(sent[1].pending, ['stuck'])
  } finally { await bridge.stop() }
})

test('a folder whose servers change (mcp.status.changed) or that is loaded again (location.shutdown) is waited for again; other folders are not', async () => {
  const { bridge, fake, sent, registry, boot } = await v2Bridge()
  try {
    const live = await startThread(bridge)
    const elsewhere = await startThread(bridge, '/elsewhere')
    boot({ code_desktop: 10 })
    await turn(bridge, live.id)
    await turn(bridge, elsewhere.id)
    await finish(fake, live)
    await finish(fake, elsewhere)
    assert.deepEqual([...bridge.v2.mcpReady].sort(), ['/elsewhere', '/w'])
    // A connector of /w reconnects (Customize › Connectors, a sign-in): only /w is waited for again.
    registry.clear()
    boot({ code_desktop: 30 })
    fake.emit('mcp.status.changed', { server: 'code_desktop' }, { location: { directory: '/w' } })
    await until(() => !bridge.v2.mcpReady.has('/w'), '/w dropped')
    assert.ok(bridge.v2.mcpReady.has('/elsewhere'))
    await turn(bridge, live.id, 'again')
    assert.deepEqual(sent.at(-1), { pending: [], tools: ['code_desktop'] })
    await finish(fake, live)
    // The location built again (an idle one evicted, a config reload): every folder is asked again.
    await until(() => bridge.v2.mcpReady.has('/w'), '/w ready again')
    fake.emit('location.shutdown', {}, { location: { directory: '/w' } })
    await until(() => bridge.v2.mcpReady.size === 0, 'every folder dropped')
  } finally { await bridge.stop() }
})

test('GET /api/mcp failing never fails the turn: the prompt is sent as before', async () => {
  const { bridge, sent, logs, failMcp } = await v2Bridge()
  try {
    const live = await startThread(bridge)
    failMcp(true)
    await turn(bridge, live.id)
    assert.equal(sent.length, 1)
    assert.ok(logs.some((line) => /^mcp ready \/w: /.test(line)), logs.join('\n'))
  } finally { await bridge.stop() }
})

test('review/start waits like a turn', async () => {
  const { bridge, sent, boot } = await v2Bridge()
  try {
    const live = await startThread(bridge)
    boot({ code_desktop: 30 })
    await bridge.handle('review/start', { threadId: live.id, target: { type: 'uncommittedChanges' } })
    assert.deepEqual(sent, [{ pending: [], tools: ['code_desktop'] }])
  } finally { await bridge.stop() }
})
