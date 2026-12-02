import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { PassThrough } from 'node:stream'
import { EventEmitter } from 'node:events'
import claudeCode, {
  CLAUDE_ACP_SHIM,
  claudeSessionMeta,
  claudeModelRows,
  claudeContextWindow,
  claudeMcpServers,
  claudeSessionFiles,
  forgetClaudeStatus,
  parseAuthStatus,
  versionAtLeast,
} from '../packages/acp-bridge/src/agents/claude-code.js'
import { detectAdapter, adapterById, agentProgram, commandLine, agentVersion } from '../packages/acp-bridge/src/agents/index.js'
import { serve } from '../packages/acp-bridge/src/server.js'
import { SESSION_CONFIG_KEY } from '../packages/acp-bridge/src/app-tools.js'

const SIGNED_IN = JSON.stringify({ loggedIn: true, authMethod: 'claude.ai', apiProvider: 'firstParty', email: 'someone@example.com', orgName: 'Example Org', subscriptionType: 'max', loginExpiresAt: '2099-01-01T00:00:00.000Z' })
const SIGNED_OUT = JSON.stringify({ loggedIn: false, authMethod: 'none', apiProvider: 'firstParty', loginExpiresAt: null })

/** An execFileSync stand-in: answers by args, records each call. */
function fakeExecSync(answers, calls = []) {
  return (command, args) => {
    calls.push([command, ...args])
    const key = args.join(' ')
    const answer = answers[key]
    if (answer instanceof Error) throw answer
    if (answer === undefined) throw Object.assign(new Error(`unexpected ${key}`), { stdout: '' })
    return answer
  }
}

const ctxFor = (extra = {}) => ({
  env: { HOME: '/nonexistent-home', PATH: '/usr/bin:/bin' },
  program: { binary: CLAUDE_ACP_SHIM, runner: 'node', node: '/opt/homebrew/bin/node', version: '', agentBinary: '/opt/homebrew/bin/claude', agentRunner: '' },
  log: () => {},
  ...extra,
})

test('claude-code adapter: detection by id, by the claude binary name, and by Claude Code --help', () => {
  assert.equal(adapterById('claude-code')?.id, 'claude-code')
  assert.equal(detectAdapter({ CODE_DESKTOP_ACP_AGENT: 'claude-code' })?.id, 'claude-code')
  assert.equal(detectAdapter({ CODE_DESKTOP_CORE_ID: 'claude-code' })?.id, 'claude-code')
  assert.equal(detectAdapter({ CODE_DESKTOP_AGENT_BINARY: '/opt/homebrew/bin/claude' })?.id, 'claude-code')
  assert.match('Usage: claude [options] [command] [prompt]\n\nClaude Code - starts an interactive session by default, use -p/--print for', claudeCode.helpPattern)
  assert.doesNotMatch('Usage: gemini [options]', claudeCode.helpPattern)
})

test('claude-code command line: node runs the ACP shim with --claude <the real claude>; --version asks claude itself', () => {
  const env = { CODE_DESKTOP_AGENT_BINARY: '/opt/homebrew/bin/claude', CODE_DESKTOP_NODE_BINARY: '/opt/homebrew/bin/node', PATH: '/usr/bin' }
  const program = agentProgram(env, claudeCode)
  assert.equal(program.binary, CLAUDE_ACP_SHIM)
  assert.ok(CLAUDE_ACP_SHIM.endsWith(path.join('acp-bridge', 'bin', 'claude-acp.mjs')))
  assert.equal(program.runner, 'node')
  assert.equal(program.agentBinary, '/opt/homebrew/bin/claude')
  const launch = claudeCode.launch({ env, program }, {})
  assert.deepEqual(commandLine(program, launch.args), { command: '/opt/homebrew/bin/node', args: [CLAUDE_ACP_SHIM, '--claude', '/opt/homebrew/bin/claude'] })
  // claude's own folder first on the agent's PATH.
  assert.equal(launch.env.PATH.split(':')[0], '/opt/homebrew/bin')
  // Not installed: nothing to put the shim in front of (the bridge then says Claude Code is not installed).
  assert.equal(agentProgram({ PATH: '' }, claudeCode).binary, null)
  // A test or pack shim override.
  assert.equal(agentProgram({ ...env, CODE_DESKTOP_CLAUDE_ACP_SHIM: '/tmp/fake-shim.mjs' }, claudeCode).binary, '/tmp/fake-shim.mjs')
  // Other adapters keep their own program.
  assert.equal(agentProgram({ CODE_DESKTOP_AGENT_BINARY: '/x/agy' }, adapterById('antigravity')).binary, '/x/agy')
})

test('claude-code agentVersion runs the real claude, not the shim', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-ver-'))
  try {
    const claude = path.join(tmp, 'claude')
    fs.writeFileSync(claude, '#!/bin/sh\necho "2.1.322 (Claude Code)"\n', { mode: 0o755 })
    const program = agentProgram({ CODE_DESKTOP_AGENT_BINARY: claude, CODE_DESKTOP_CLAUDE_ACP_SHIM: path.join(tmp, 'missing-shim.mjs') }, claudeCode)
    assert.equal(agentVersion(program, { PATH: '/usr/bin:/bin' }), '2.1.322 (Claude Code)')
  } finally { fs.rmSync(tmp, { recursive: true, force: true }) }
})

test('claude-code auth status parsing and the minimum version', () => {
  assert.deepEqual(parseAuthStatus('not json'), { loggedIn: null })
  const status = parseAuthStatus(SIGNED_IN)
  assert.equal(status.loggedIn, true)
  assert.equal(status.email, 'someone@example.com')
  assert.equal(status.loginExpiresAt, Date.parse('2099-01-01T00:00:00.000Z'))
  assert.equal(parseAuthStatus(SIGNED_OUT).loginExpiresAt, null)
  assert.equal(versionAtLeast('2.1.322 (Claude Code)'), true)
  assert.equal(versionAtLeast('2.1.248'), true)
  assert.equal(versionAtLeast('2.1.247'), false)
  assert.equal(versionAtLeast('garbage'), false)
})

test('claude-code account: claude.ai sign-in, signed out, API key env, too old (mocked claude)', () => {
  forgetClaudeStatus()
  const calls = []
  let ctx = ctxFor({ execFileSync: fakeExecSync({ 'auth status --json': SIGNED_IN, '--version': '2.1.322 (Claude Code)\n' }, calls) })
  const signedIn = claudeCode.account(ctx)
  assert.equal(signedIn.kind, 'oauth')
  assert.equal(signedIn.email, 'someone@example.com')
  assert.equal(signedIn.plan, 'max')
  assert.equal(signedIn.perToken, false)
  assert.equal(signedIn.hint, undefined)
  // The real claude ran, never the shim; the status is cached.
  assert.ok(calls.every(([command]) => command === '/opt/homebrew/bin/claude'))
  claudeCode.account(ctx)
  assert.equal(calls.filter((call) => call.includes('status')).length, 1)

  forgetClaudeStatus()
  // Signed out: claude exits non-zero with the JSON on stdout.
  ctx = ctxFor({ execFileSync: fakeExecSync({ 'auth status --json': Object.assign(new Error('exit 1'), { stdout: SIGNED_OUT }), '--version': '2.1.322' }) })
  const out = claudeCode.account(ctx)
  assert.equal(out.kind, null)
  assert.equal(out.hint, 'Sign in with Claude.')

  forgetClaudeStatus()
  ctx = ctxFor({ env: { HOME: '/nonexistent-home', ANTHROPIC_API_KEY: 'sk-ant-test' }, execFileSync: fakeExecSync({ 'auth status --json': SIGNED_IN, '--version': '2.1.322' }) })
  const key = claudeCode.account(ctx)
  assert.equal(key.kind, 'apiKey')
  assert.equal(key.perToken, true)
  assert.match(key.detail, /ANTHROPIC_API_KEY/)

  forgetClaudeStatus()
  ctx = ctxFor({ execFileSync: fakeExecSync({ 'auth status --json': SIGNED_IN, '--version': '2.0.1 (Claude Code)' }) })
  assert.match(claudeCode.account(ctx).hint, /too old/)

  forgetClaudeStatus()
  ctx = ctxFor({ execFileSync: fakeExecSync({ 'auth status --json': JSON.stringify({ loggedIn: true, authMethod: 'claude.ai', loginExpiresAt: '2000-01-01T00:00:00Z' }), '--version': '2.1.322' }) })
  assert.match(claudeCode.account(ctx).hint, /ended/)
  forgetClaudeStatus()
})

test('claude-code login runs `claude auth login --claudeai` and reports its link and result; logout runs `claude auth logout`', async () => {
  forgetClaudeStatus()
  const spawned = []
  const child = new EventEmitter()
  child.stdout = new PassThrough()
  child.stderr = new PassThrough()
  child.stdin = new PassThrough()
  child.exitCode = null
  child.kill = () => { child.exitCode = 143; child.emit('exit', 143) }
  const ctx = ctxFor({ spawn: (command, args, options) => { spawned.push({ command, args, path: options.env.PATH }); return child } })
  const done = []
  const started = claudeCode.startLogin(ctx, { onDone: (success, error) => done.push([success, error]) })
  child.stdout.write('Opening browser to sign in…\nIf the browser didn\'t open, visit: https://claude.ai/oauth/authorize?code=true&state=abc\n')
  const result = await started
  assert.equal(result.url, 'https://claude.ai/oauth/authorize?code=true&state=abc')
  assert.deepEqual(spawned[0].args, ['auth', 'login', '--claudeai'])
  assert.equal(spawned[0].command, '/opt/homebrew/bin/claude')
  child.exitCode = 0
  child.emit('exit', 0)
  assert.deepEqual(done, [[true, null]])

  const execs = []
  await claudeCode.logout(ctxFor({ execFile: (command, args, options, callback) => { execs.push([command, ...args]); callback(null, '', '') } }))
  assert.deepEqual(execs, [['/opt/homebrew/bin/claude', 'auth', 'logout']])
  await assert.rejects(claudeCode.logout(ctxFor({ execFile: (command, args, options, callback) => callback(new Error('boom'), '', 'nope') })), /claude auth logout failed/)
})

test('claude-code session _meta, model rows, context window', () => {
  assert.equal(claudeSessionMeta({}), null)
  assert.deepEqual(claudeSessionMeta({ systemPrompt: 'Base', appendPrompt: 'Extra' }), { claudeCode: { systemPrompt: { append: 'Base\n\nExtra' } } })
  assert.deepEqual(claudeCode.sessionMeta(null, { appendPrompt: 'Only append' }), { claudeCode: { systemPrompt: { append: 'Only append' } } })
  assert.deepEqual(claudeModelRows([
    { id: 'default', isDefault: true }, { id: 'opus' }, { id: 'sonnet[1m]' }, { id: 'haiku' }, { id: 'claude-opus-4-1-20250805' },
  ]).map((row) => [row.id, row.section]), [
    ['default', 'main'], ['opus', 'main'], ['sonnet[1m]', 'main'], ['haiku', 'main'], ['claude-opus-4-1-20250805', 'overflow'],
  ])
  assert.equal(claudeContextWindow('sonnet[1m]'), 1_000_000)
  assert.equal(claudeContextWindow('opus'), 200_000)
  assert.equal(claudeCode.modelParams, false)
  assert.equal(claudeCode.spareHost, undefined, 'no warm spare process')
})

test('claude-code MCP servers (user, local, project), skills roots and session files under ~/.claude', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-files-'))
  try {
    const home = path.join(tmp, 'home')
    const project = path.join(tmp, 'work', 'repo')
    fs.mkdirSync(path.join(project, '.git'), { recursive: true })
    fs.mkdirSync(path.join(home, '.claude', 'projects', '-work-repo', 'sess-1234abcd'), { recursive: true })
    fs.writeFileSync(path.join(home, '.claude.json'), JSON.stringify({
      mcpServers: { github: { type: 'http', url: 'https://example.invalid/mcp' }, shared: { command: 'user-cmd' } },
      projects: { [project]: { mcpServers: { shared: { command: 'local-cmd' } } } },
    }))
    fs.writeFileSync(path.join(project, '.mcp.json'), JSON.stringify({ mcpServers: { db: { command: 'db-mcp', args: ['--x'] } } }))
    const servers = claudeMcpServers({ HOME: home }, project)
    assert.deepEqual(servers.map((server) => [server.name, server.source, server.command ?? server.url]), [
      ['shared', 'local', 'local-cmd'], ['db', 'project', 'db-mcp'], ['github', 'user', 'https://example.invalid/mcp'],
    ])
    assert.deepEqual(claudeMcpServers({ HOME: home, CLAUDE_CONFIG_DIR: path.join(tmp, 'other') }, null), [])

    const roots = claudeCode.skillRoots({ env: { HOME: home } }, project)
    assert.deepEqual(roots, [{ path: path.join(project, '.claude', 'skills'), scope: 'repo' }, { path: path.join(home, '.claude', 'skills'), scope: 'user' }])

    const dir = path.join(home, '.claude', 'projects', '-work-repo')
    fs.writeFileSync(path.join(dir, 'sess-1234abcd.jsonl'), '{}\n')
    fs.writeFileSync(path.join(dir, 'other-5678.jsonl'), '{}\n')
    assert.equal(claudeSessionFiles({ HOME: home }, 'sess-1234abcd').length, 2)
    assert.deepEqual(claudeSessionFiles({ HOME: home }, '../etc'), [], 'no path tricks')
    assert.equal(await claudeCode.deleteSession({ env: { HOME: home } }, 'sess-1234abcd'), true)
    assert.deepEqual(fs.readdirSync(dir), ['other-5678.jsonl'])
    assert.equal(await claudeCode.deleteSession({ env: { HOME: home } }, 'sess-1234abcd'), false)
  } finally { fs.rmSync(tmp, { recursive: true, force: true }) }
})

test('acp-bridge with a fake claude ACP shim: initialize, model/list, thread/start with _meta + mcpServers, thread/list, close', async () => {
  forgetClaudeStatus()
  const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'cc-bridge-')))
  const fakeClaude = path.join(tmp, 'bin', 'claude')
  const fakeShim = path.join(tmp, 'fake-claude-acp.mjs')
  const log = path.join(tmp, 'log.jsonl')
  fs.mkdirSync(path.dirname(fakeClaude), { recursive: true })
  // The real claude stand-in: only `--version` and `auth status --json` are asked of it directly.
  fs.writeFileSync(fakeClaude, `#!/bin/sh
case "$*" in
  "--version") echo "2.1.322 (Claude Code)" ;;
  "auth status --json") echo '${SIGNED_IN}' ;;
  *) exit 3 ;;
esac
`, { mode: 0o755 })
  const options = (current) => [
    { id: 'model', name: 'Model', category: 'model', type: 'select', currentValue: current, options: [
      { value: 'default', name: 'Default (recommended)' }, { value: 'opus', name: 'Opus' }, { value: 'haiku', name: 'Haiku' },
    ] },
    { id: 'effort', name: 'Effort', category: 'thought_level', type: 'select', currentValue: 'high', options: current === 'haiku'
      ? [{ value: 'low', name: 'Low' }, { value: 'high', name: 'High' }]
      : [{ value: 'low', name: 'Low' }, { value: 'medium', name: 'Medium' }, { value: 'high', name: 'High' }, { value: 'xhigh', name: 'Extra high' }] },
  ]
  fs.writeFileSync(fakeShim, `import fs from 'node:fs'
import readline from 'node:readline'
const note = (entry) => fs.appendFileSync(${JSON.stringify(log)}, JSON.stringify({ pid: process.pid, ...entry }) + '\\n')
note({ event: 'spawn', argv: process.argv.slice(2) })
const send = (obj) => process.stdout.write(JSON.stringify(obj) + '\\n')
const options = ${options.toString()}
let n = 0
readline.createInterface({ input: process.stdin }).on('line', (line) => {
  if (!line.trim()) return
  const msg = JSON.parse(line)
  if (msg.id == null) return
  note({ event: msg.method, params: msg.params ?? null })
  const reply = (result) => send({ jsonrpc: '2.0', id: msg.id, result })
  if (msg.method === 'initialize') reply({ protocolVersion: 1, agentInfo: { name: 'claude-acp', version: '0.0.0-test' },
    agentCapabilities: { loadSession: true, promptCapabilities: { image: true, embeddedContext: true }, mcpCapabilities: { http: true, sse: true }, sessionCapabilities: { list: {}, close: {} } },
    authMethods: [{ id: 'claude-ai', name: 'Claude account' }] })
  else if (msg.method === 'session/new') reply({ sessionId: '0f0f0f0f-0000-4000-8000-' + String(process.pid).padStart(6, '0') + String(++n).padStart(6, '0'),
    modes: { currentModeId: 'default', availableModes: [{ id: 'default', name: 'Default' }, { id: 'acceptEdits', name: 'Accept edits' }, { id: 'plan', name: 'Plan' }, { id: 'bypassPermissions', name: 'Bypass permissions' }] },
    configOptions: options('default') })
  else if (msg.method === 'session/set_config_option') reply({ configOptions: options(msg.params.value) })
  else if (msg.method === 'session/list') reply({ sessions: [{ sessionId: 'c1c1c1c1-0000-4000-8000-000000000001', cwd: ${JSON.stringify(tmp)}, title: 'Earlier Claude session', updatedAt: new Date().toISOString() }] })
  else reply({})
})
`)
  const input = new PassThrough()
  const output = new PassThrough()
  const server = serve({
    input, output, adapter: claudeCode, log: () => {},
    env: {
      ...process.env, HOME: tmp, PATH: '/usr/bin:/bin',
      CODE_DESKTOP_ACP_AGENT: 'claude-code', CODE_DESKTOP_AGENT_BINARY: fakeClaude, CODE_DESKTOP_AGENT_VERSION: '',
      CODE_DESKTOP_NODE_BINARY: process.execPath, CODE_DESKTOP_CLAUDE_ACP_SHIM: fakeShim, CODE_DESKTOP_BRIDGE_STATE: path.join(tmp, 'state'),
      CODE_DESKTOP_AGENT_TOOLS_SERVER: JSON.stringify({ name: 'code_desktop', command: process.execPath, args: ['/nonexistent/agent-tools.mjs'] }),
      CODE_DESKTOP_AGENT_TOOLS_SOCKET: path.join(tmp, 'tools.sock'), CODE_DESKTOP_AGENT_TOOLS_TOKEN: 'test-token',
    },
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
      if (msg.id && pending.has(msg.id)) { const p = pending.get(msg.id); pending.delete(msg.id); msg.error ? p.reject(new Error(msg.error.message)) : p.resolve(msg.result) }
    }
  })
  let seq = 1
  const call = (method, params = {}) => new Promise((resolve, reject) => { const id = seq++; pending.set(id, { resolve, reject }); input.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n') })
  const entries = () => fs.readFileSync(log, 'utf8').trim().split('\n').map((line) => JSON.parse(line))
  try {
    const init = await call('initialize', { clientInfo: { name: 'test', version: '0.1.0' } })
    assert.equal(init.engine, 'claude-code')
    assert.equal(init.engineVersion, '2.1.322 (Claude Code)', 'the version comes from claude, not the shim')
    assert.equal(init.codexHome, path.join(tmp, '.claude'))
    assert.equal(init.configPath, path.join(tmp, '.claude', 'settings.json'))
    assert.equal(init.capabilities.modelParams, false)
    assert.equal(init.capabilities.deleteHistory, true)
    assert.equal(init.capabilities.perTokenBilling, false)

    const account = await call('account/read', {})
    assert.equal(account.account.type, 'chatgpt')
    assert.equal(account.account.email, 'someone@example.com')
    assert.equal(account.codeDesktop.canSignIn, true)
    assert.equal(account.codeDesktop.canSignOut, true)

    const models = await call('model/list', {})
    assert.deepEqual(models.data.map((m) => m.id), ['default', 'opus', 'haiku'])
    assert.equal(models.data[0].isDefault, true)
    assert.deepEqual(models.data[0].supportedReasoningEfforts.map((e) => e.reasoningEffort), ['low', 'medium', 'high', 'xhigh'])
    assert.deepEqual(models.data.find((m) => m.id === 'haiku').supportedReasoningEfforts.map((e) => e.reasoningEffort), ['low', 'high'])

    // Every process is the shim under node with --claude <the real claude>.
    for (const entry of entries().filter((e) => e.event === 'spawn')) assert.deepEqual(entry.argv, ['--claude', fakeClaude])

    const started = await call('thread/start', { cwd: tmp, config: { [SESSION_CONFIG_KEY]: 'start-token-1' }, codeDesktop: { customization: { instructions: 'Always answer concisely.' } } })
    assert.match(started.thread.id, /^0f0f0f0f-/)
    const created = entries().filter((e) => e.event === 'session/new').at(-1)
    assert.equal(created.params.cwd, tmp)
    assert.equal(created.params._meta.claudeCode.systemPrompt.append.split('\n\n')[0], 'Always answer concisely.')
    assert.deepEqual(created.params.mcpServers.map((server) => server.name), ['code_desktop'])
    assert.ok(created.params.mcpServers[0].env.some((entry) => entry.name === 'CODE_DESKTOP_AGENT_SESSION' && entry.value === 'start-token-1'))

    const listed = await call('thread/list', {})
    assert.ok(listed.data.some((t) => t.id === 'c1c1c1c1-0000-4000-8000-000000000001'))

    await call('thread/unsubscribe', { threadId: started.thread.id })
    // Leaving the idle session closes it on the shim (session/close, sessionCapabilities.close).
    for (let i = 0; i < 80 && !entries().some((e) => e.event === 'session/close'); i++) await new Promise((r) => setTimeout(r, 25))
    assert.equal(entries().find((e) => e.event === 'session/close')?.params?.sessionId, started.thread.id)
  } finally {
    await server.shutdown()
    forgetClaudeStatus()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})
