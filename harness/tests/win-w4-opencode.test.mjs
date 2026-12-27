// W4 OpenCode Bridge v1 & v2 Windows runtime & security unit tests.
// Covers R1:D5-01..11, R1:D6-01 (opencode-bridge portion), R2:12, R2:34, R3:04, and BOM-safe JSON.
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { EventEmitter } from 'node:events'
import { PassThrough } from 'node:stream'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { FLAVORS, detectApi, withApi } from '../packages/opencode-bridge/src/flavor.js'
import { Bridge, capabilitiesFor } from '../packages/opencode-bridge/src/index.js'
import { BridgeConfig, parseJsonc, readJson, writeAtomic } from '../packages/opencode-bridge/src/config.js'
import { BridgeConfigV2, anchorConfig, mergeConfigEntries, pluginIdOf } from '../packages/opencode-bridge/src/v2/config.js'
import { shellWrapper } from '../packages/opencode-bridge/src/sandbox.js'
import { shellWrapperV2, writeSandboxV2 } from '../packages/opencode-bridge/src/v2/sandbox.js'
import { pluginSource } from '../packages/opencode-bridge/src/plugin.js'
import { pluginSourceV2 } from '../packages/opencode-bridge/src/v2/plugin.js'
import { AgentServerV2, serverEnvV2 } from '../packages/opencode-bridge/src/v2/server.js'
import { promptInputV2 } from '../packages/opencode-bridge/src/v2/live.js'
import { ClaudeCode, knownClaudePaths } from '../packages/opencode-bridge/src/v2/claude.js'
import { allowedExternalDirs, configRules, decide, sessionRules, wildcardMatch, withinRoots } from '../packages/opencode-bridge/src/policy.js'
import { sessionRulesV2 } from '../packages/opencode-bridge/src/v2/rules.js'
import { decideV2, matchGlobalElicitationThreadV2 } from '../packages/opencode-bridge/src/v2/asks.js'
import { restoreFilesV2 } from '../packages/opencode-bridge/src/v2/restore-files.js'
import { pluginNameV2 } from '../packages/opencode-bridge/src/v2/extensions.js'
import { acquireFirstStart, v2Paths } from '../packages/opencode-bridge/src/v2/db.js'
import { Projector } from '../packages/opencode-bridge/src/projection.js'
import { ThreadStore } from '../packages/opencode-bridge/src/store.js'
import { storedCredentials } from '../packages/opencode-bridge/src/credentials.js'
import { stdioMcpEnv } from '../packages/opencode-bridge/src/mcp-tools.js'
import { expandHomePath, pathInside, pathInsideReal, pathKey, remotePathRefused, sameRealHostPath, toFileUrl } from '../packages/opencode-bridge/src/win-paths.js'
import { coreCapabilities, coreSandboxed } from '../../app/electron/core-registry.mjs'
import { clampCoworkRequest } from '../../app/electron/cowork-runtime/approval-policy.mjs'

const made = []
const tmp = () => {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'ocb-win-w4-')))
  made.push(dir)
  return dir
}
test.after(() => { for (const dir of made) fs.rmSync(dir, { recursive: true, force: true }) })

const OC2 = withApi(FLAVORS.opencode, 'v2')

async function withPlatform(platform, fn) {
  const desc = Object.getOwnPropertyDescriptor(process, 'platform')
  Object.defineProperty(process, 'platform', { value: platform, configurable: true })
  try { return await fn() } finally { Object.defineProperty(process, 'platform', desc) }
}

async function loadV1Plugin(state, { replaceArgs = false } = {}) {
  const dir = tmp()
  const file = path.join(dir, `plugin-v1-${Math.random().toString(36).slice(2)}.mjs`)
  fs.writeFileSync(file, pluginSource({ replaceArgs }))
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

async function loadV2Plugin(state, { wrapper = null, location = 'C:\\work', sessionRulesList = null } = {}) {
  const dir = tmp()
  const file = path.join(dir, `plugin-v2-${Math.random().toString(36).slice(2)}.mjs`)
  fs.writeFileSync(file, pluginSourceV2())
  const mod = await import(pathToFileURL(file).href)
  const hooks = new Map()
  const addHook = (domain) => (name, fn) => hooks.set(`${domain}.${name}`, fn)
  const ctx = {
    options: { state, wrapper, appTools: null },
    location: { directory: location },
    session: { hook: addHook('session'), get: async () => ({ permissions: sessionRulesList ?? [] }) },
    permission: { hook: addHook('permission') },
    shell: { hook: addHook('shell') },
    tool: { hook: addHook('tool') },
    mcp: { transform: async () => {}, reload: async () => {} },
    agent: { transform: async () => {} },
  }
  const cleanup = await mod.default.setup(ctx)
  return { hooks, cleanup }
}

// ---------------------------------------------------------------- R1:D5-01 (P0)

test('R1:D5-01: serverEnvV2, sandbox wrappers, and workflow configs scrub agent-tools & DevTools secrets', () => {
  const base = {
    PATH: 'C:\\Windows\\System32',
    code_desktop_agent_tools_server: '{"name":"code_desktop"}',
    CODE_DESKTOP_AGENT_TOOLS_HTTP_URL: 'http://127.0.0.1:45678/mcp',
    CODE_DESKTOP_DEVTOOLS_MCP_SERVER: '{"name":"chrome-devtools","args":["--wsEndpoint","ws://127.0.0.1:9999/secret"]}',
    CODE_DESKTOP_AGENT_TOOLS_SOCKET: '\\\\.\\pipe\\cd-tools',
    CODE_DESKTOP_AGENT_TOOLS_TOKEN: 'master-token',
    CODE_DESKTOP_DEVTOOLS_MCP_WS: 'ws://127.0.0.1:9999/secret',
  }
  const env = serverEnvV2({ base, password: 'pw', platform: 'win32' })
  assert.equal('code_desktop_agent_tools_server' in env, false)
  assert.equal('CODE_DESKTOP_AGENT_TOOLS_SERVER' in env, false)
  assert.equal('CODE_DESKTOP_AGENT_TOOLS_HTTP_URL' in env, false)
  assert.equal('CODE_DESKTOP_DEVTOOLS_MCP_SERVER' in env, false)
  // Interactive serve still keeps socket/token/ws so OpenCode resolves {env:...} for code_desktop / chrome-devtools MCP.
  assert.equal(env.CODE_DESKTOP_AGENT_TOOLS_TOKEN, 'master-token')
  assert.equal(env.CODE_DESKTOP_DEVTOOLS_MCP_WS, 'ws://127.0.0.1:9999/secret')

  // Workflow runners never mount app tools or DevTools: ALL 6 secret vars must be scrubbed.
  const wfEnv = serverEnvV2({ base: { ...base, CODE_DESKTOP_WORKFLOW_RUNNER: '1' }, password: 'pw', platform: 'win32' })
  for (const key of ['CODE_DESKTOP_AGENT_TOOLS_SOCKET', 'CODE_DESKTOP_AGENT_TOOLS_TOKEN', 'CODE_DESKTOP_AGENT_TOOLS_HTTP_URL', 'CODE_DESKTOP_AGENT_TOOLS_SERVER', 'CODE_DESKTOP_DEVTOOLS_MCP_SERVER', 'CODE_DESKTOP_DEVTOOLS_MCP_WS']) {
    assert.equal(key in wfEnv, false, `workflow runner env must not leak ${key}`)
  }

  // BridgeConfig / BridgeConfigV2 for workflow runner omit channel secrets from write().
  const state = tmp()
  const runnerEnv = {
    CODE_DESKTOP_WORKFLOW_RUNNER: '1',
    CODE_DESKTOP_AGENT_TOOLS_SERVER: JSON.stringify({ name: 'code_desktop', command: 'node', args: ['s.mjs'], env: {} }),
    CODE_DESKTOP_AGENT_TOOLS_SOCKET: '\\\\.\\pipe\\cd-tools',
    CODE_DESKTOP_AGENT_TOOLS_TOKEN: 'master-token',
    CODE_DESKTOP_DEVTOOLS_MCP_SERVER: JSON.stringify({ name: 'chrome-devtools', command: 'node', args: ['--wsEndpoint', 'ws://127.0.0.1:9999/tok'], env: {} }),
  }
  const cfg1 = new BridgeConfig({ flavor: FLAVORS.opencode, stateDir: state, env: runnerEnv, platform: 'win32' }).write()
  const cfg2 = new BridgeConfigV2({ flavor: OC2, stateDir: state, env: runnerEnv, platform: 'win32' }).write()
  for (const out of [cfg1, cfg2]) {
    assert.equal('CODE_DESKTOP_AGENT_TOOLS_TOKEN' in out, false)
    assert.equal('CODE_DESKTOP_AGENT_TOOLS_SOCKET' in out, false)
    assert.equal('CODE_DESKTOP_DEVTOOLS_MCP_WS' in out, false)
  }

  // POSIX sandbox wrappers unset all 6 secrets too.
  for (const script of [shellWrapper(), shellWrapperV2({ sandboxDir: '/tmp/sb' })]) {
    for (const key of ['CODE_DESKTOP_AGENT_TOOLS_SOCKET', 'CODE_DESKTOP_AGENT_TOOLS_TOKEN', 'CODE_DESKTOP_AGENT_TOOLS_HTTP_URL', 'CODE_DESKTOP_AGENT_TOOLS_SERVER', 'CODE_DESKTOP_DEVTOOLS_MCP_SERVER', 'CODE_DESKTOP_DEVTOOLS_MCP_WS']) {
      assert.match(script, new RegExp(`\\b${key}\\b`), `wrapper must unset ${key}`)
    }
  }
})

test('R1:D5-01: v2 shell.create.before and v1 shell.env actively scrub all 6 secrets on Windows (incl. case variants & Bypass)', async () => {
  const state = tmp()
  const secrets = [
    'CODE_DESKTOP_AGENT_TOOLS_SOCKET',
    'CODE_DESKTOP_AGENT_TOOLS_TOKEN',
    'CODE_DESKTOP_AGENT_TOOLS_HTTP_URL',
    'CODE_DESKTOP_AGENT_TOOLS_SERVER',
    'CODE_DESKTOP_DEVTOOLS_MCP_SERVER',
    'CODE_DESKTOP_DEVTOOLS_MCP_WS',
  ]
  const prevLower = process.env.code_desktop_agent_tools_token
  process.env.code_desktop_agent_tools_token = 'leaked-lower'
  try {
    await withPlatform('win32', async () => {
      // v2 plugin with wrapper: null (Windows has no $SHELL wrapper)
      const { hooks, cleanup } = await loadV2Plugin(state, { wrapper: null })
      try {
        const event = {
          command: 'npm test',
          cwd: 'C:\\work',
          shell: 'powershell.exe',
          env: { PATH: 'C:\\Windows', CODE_DESKTOP_AGENT_TOOLS_TOKEN: 'master', Code_Desktop_Devtools_Mcp_Ws: 'ws://127.0.0.1:9999/secret' },
        }
        await hooks.get('shell.create.before')(event)
        assert.equal(event.env.PATH, 'C:\\Windows')
        assert.equal(event.env.Code_Desktop_Devtools_Mcp_Ws, '')
        assert.equal(event.env.code_desktop_agent_tools_token, '')
        for (const key of secrets) assert.equal(event.env[key], '', `v2 shell.create.before must clear ${key}`)
      } finally { cleanup?.() }

      // v1 plugin in Bypass (danger-full-access) mode must still clear all 6 secrets
      fs.mkdirSync(path.join(state, 'runtime', 'sessions'), { recursive: true })
      fs.writeFileSync(path.join(state, 'runtime', 'sessions', 'ses_bypass.json'), JSON.stringify({ sandbox: { mode: 'danger-full-access' } }))
      const v1Hooks = await loadV1Plugin(state)
      const out = { env: { KEEP: '1', CODE_DESKTOP_AGENT_TOOLS_TOKEN: 'master', code_desktop_devtools_mcp_ws: 'ws://127.0.0.1:1/tok' } }
      await v1Hooks['shell.env']({ sessionID: 'ses_bypass' }, out)
      assert.equal(out.env.KEEP, '1')
      assert.equal(out.env.CODE_DESKTOP_SANDBOX, 'none')
      assert.equal(out.env.code_desktop_devtools_mcp_ws, '')
      assert.equal(out.env.code_desktop_agent_tools_token, '')
      for (const key of secrets) assert.equal(out.env[key], '', `v1 shell.env must clear ${key}`)
    })
  } finally {
    if (prevLower === undefined) delete process.env.code_desktop_agent_tools_token
    else process.env.code_desktop_agent_tools_token = prevLower
  }
})

// ---------------------------------------------------------------- R1:D5-02 + R1:D6-01 (P0)

test('R1:D5-02 & R1:D6-01: capabilitiesFor reports sandbox:false, sandboxNetwork:false on win32 and triggers Cowork O-41 clamping', () => {
  const winV2 = capabilitiesFor(OC2, 'v2', { platform: 'win32' })
  const winV1 = capabilitiesFor(FLAVORS.opencode, 'v1', { platform: 'win32' })
  assert.equal(winV2.sandbox, false)
  assert.equal(winV2.sandboxNetwork, false)
  assert.equal(winV1.sandbox, false)
  assert.equal(winV1.sandboxNetwork, false)

  // macOS behavior unchanged
  const macV2 = capabilitiesFor(OC2, 'v2', { platform: 'darwin' })
  assert.equal('sandbox' in macV2, false)
  assert.equal(macV2.sandboxNetwork, 'policy')

  // coreCapabilities & coreSandboxed recognize reported sandbox:false over descriptor implies
  const serverInfo = { engine: 'opencode', capabilities: winV2 }
  assert.equal(coreSandboxed(serverInfo), false)
  assert.equal(coreCapabilities(serverInfo).sandbox, false)
  assert.equal(coreCapabilities(serverInfo).sandboxNetwork, false)

  // Cowork O-41 clamps Auto and Bypass on Windows OpenCode to Ask (untrusted)
  const autoParams = { approvalPolicy: 'on-request', sandboxPolicy: { type: 'workspaceWrite', writableRoots: [] }, codeDesktop: { permissionMode: 'auto' } }
  assert.equal(clampCoworkRequest('turn/start', autoParams, { sandboxed: coreSandboxed(serverInfo) }), 'auto')
  assert.equal(autoParams.approvalPolicy, 'untrusted')
  assert.equal(autoParams.codeDesktop.permissionMode, 'ask')

  const bypassParams = { approvalPolicy: 'never', sandboxPolicy: { type: 'dangerFullAccess' }, codeDesktop: { permissionMode: 'bypass' } }
  assert.equal(clampCoworkRequest('turn/start', bypassParams, { sandboxed: coreSandboxed(serverInfo) }), 'bypassPermissions')
  assert.equal(bypassParams.approvalPolicy, 'untrusted')
  assert.equal(bypassParams.codeDesktop.permissionMode, 'ask')
})

// ---------------------------------------------------------------- R1:D5-03 (P1)

test('R1:D5-03: AgentServerV2 uses platformSpawn (windowsHide, cmd.exe for .cmd, strips ELECTRON_RUN_AS_NODE), non-workspace cwd, parentWatch, and killTree on win32', async () => {
  const spawned = []
  const watched = []
  const unwatched = []
  const killed = []
  const fakeParentWatch = { watch: (pid) => watched.push(pid), unwatch: (pid) => unwatched.push(pid) }
  const fakeKillTree = (pid, signal) => { killed.push({ pid, signal }); return true }
  const makeChild = () => {
    const child = new EventEmitter()
    child.pid = 7777
    child.exitCode = null
    child.stdin = new PassThrough()
    child.stdout = new PassThrough()
    child.stderr = new PassThrough()
    child.kill = () => true
    return child
  }
  let currentChild = null
  const server = new AgentServerV2({
    flavor: OC2,
    binary: 'C:\\Tools\\opencode.cmd',
    env: { USERPROFILE: 'C:\\Users\\Alice', HOME: '', ELECTRON_RUN_AS_NODE: '1', ComSpec: 'C:\\Windows\\System32\\cmd.exe' },
    platform: 'win32',
    electron: '34.0.0',
    exists: (f) => f.toLowerCase() === 'c:\\tools\\opencode.cmd',
    parentWatch: fakeParentWatch,
    killTree: fakeKillTree,
    timing: { ready: 2000, stopGrace: 20, killAfter: 20 },
    spawn: (command, args, options) => {
      spawned.push({ command, args, options })
      currentChild = makeChild()
      setImmediate(() => currentChild.stdout.write('{"url":"http://127.0.0.1:41234"}\n'))
      return currentChild
    },
    fetch: async () => new Response(JSON.stringify({ version: '2.2.5' }), { status: 200 }),
  })
  await server.start()
  assert.equal(spawned.length, 1)
  assert.equal(spawned[0].command, 'C:\\Windows\\System32\\cmd.exe')
  assert.deepEqual(spawned[0].args.slice(0, 4), ['/d', '/s', '/v:off', '/c'])
  assert.equal(spawned[0].options.windowsHide, true)
  assert.equal(spawned[0].options.windowsVerbatimArguments, true)
  assert.equal(spawned[0].options.cwd, 'C:\\Users\\Alice')
  assert.equal('ELECTRON_RUN_AS_NODE' in spawned[0].options.env, false)
  assert.deepEqual(watched, [7777])

  // Stop without child exiting on stdin EOF triggers killTree on Windows
  await server.stop()
  assert.ok(killed.some((entry) => entry.pid === 7777), 'stop() must invoke killTree on win32')
  currentChild.emit('exit', 0, null)
  assert.deepEqual(unwatched, [7777])
})

// ---------------------------------------------------------------- R1:D5-04 (P1)

test('R1:D5-04: detectApi wraps .cmd binaries through platformSpawn with windowsHide and strips ELECTRON_RUN_AS_NODE on win32', async () => {
  const calls = []
  const exec = (command, args, options, cb) => {
    calls.push({ command, args, options })
    setImmediate(() => cb(null, 'opencode v2.2.5\n', ''))
  }
  const detected = await detectApi(FLAVORS.opencode, 'C:\\Users\\Alice\\scoop\\shims\\opencode.cmd', {
    env: { ComSpec: 'C:\\Windows\\System32\\cmd.exe', ELECTRON_RUN_AS_NODE: '1' },
    exec,
    platform: 'win32',
    electron: '34.0.0',
    exists: (f) => f.toLowerCase().endsWith('opencode.cmd'),
  })
  assert.equal(detected.api, 'v2')
  assert.equal(detected.version, '2.2.5')
  assert.equal(calls.length, 1)
  assert.equal(calls[0].command, 'C:\\Windows\\System32\\cmd.exe')
  assert.deepEqual(calls[0].args.slice(0, 4), ['/d', '/s', '/v:off', '/c'])
  assert.equal(calls[0].options.windowsHide, true)
  assert.equal('ELECTRON_RUN_AS_NODE' in calls[0].options.env, false)
})

// ---------------------------------------------------------------- R1:D5-05 (P1)

test('R1:D5-05: toFileUrl and promptInputV2 emit valid RFC 8089 file:///C:/... URIs for Windows paths with CJK/spaces/#/?', () => {
  const winImg = 'C:\\Users\\张三\\Desktop\\shot #1?.png'
  const uri = toFileUrl(winImg, { platform: 'win32' })
  assert.equal(uri, 'file:///C:/Users/%E5%BC%A0%E4%B8%89/Desktop/shot%20%231%3F.png')
  assert.doesNotThrow(() => new URL(uri))
  assert.equal(fileURLToPath(uri, { windows: true }), winImg)

  const prompt = promptInputV2([
    { type: 'localImage', path: winImg },
    { type: 'mention', path: 'D:\\repo\\src\\app.ts' },
  ])
  assert.deepEqual(prompt.files, [
    { uri: 'file:///C:/Users/%E5%BC%A0%E4%B8%89/Desktop/shot%20%231%3F.png', name: 'shot #1?.png' },
    { uri: 'file:///D:/repo/src/app.ts', name: 'app.ts' },
  ])
})

// ---------------------------------------------------------------- R1:D5-06 (P1)

test('R1:D5-06: ClaudeCode discovers Windows claude.exe / claude.cmd via PATH & USERPROFILE, wraps .cmd via platformSpawn, and uses killTree', async () => {
  // Known paths with USERPROFILE and APPDATA
  const paths = knownClaudePaths('C:\\Users\\Alice', { platform: 'win32', env: { APPDATA: 'C:\\Users\\Alice\\AppData\\Roaming' } })
  assert.ok(paths.includes('C:\\Users\\Alice\\.local\\bin\\claude.exe'))
  assert.ok(paths.includes('C:\\Users\\Alice\\AppData\\Roaming\\npm\\claude.cmd'))
  assert.ok(paths.every((p) => path.win32.isAbsolute(p)))

  // No relative paths even if home is empty
  const noHomePaths = knownClaudePaths('', { platform: 'win32', env: { APPDATA: 'C:\\Users\\Alice\\AppData\\Roaming' } })
  assert.ok(noHomePaths.every((p) => path.win32.isAbsolute(p)))

  // 1. Discover claude.exe via Windows PATH (spelled `Path`, `;` separated) when HOME is unset
  const pathClaude = new ClaudeCode({
    platform: 'win32',
    homedir: () => 'C:\\Users\\Alice',
    env: { USERPROFILE: 'C:\\Users\\Alice', Path: 'C:\\Windows\\System32;C:\\CustomBin', PATHEXT: '.COM;.EXE;.BAT;.CMD' },
    executable: (f) => typeof f === 'string' && f.toLowerCase() === 'c:\\custombin\\claude.exe',
    readHead: () => 'MZ',
  })
  assert.equal(pathClaude.home(), 'C:\\Users\\Alice')
  const foundPath = await pathClaude.locate()
  assert.equal(foundPath?.path, 'C:\\CustomBin\\claude.exe')
  assert.equal(foundPath?.source, 'path')

  // 2. Discover %APPDATA%\npm\claude.cmd via knownClaudePaths and run version/auth/startLogin through platformSpawn + killTree
  const execCalls = []
  const spawnCalls = []
  const killed = []
  const cmdPath = 'C:\\Users\\Alice\\AppData\\Roaming\\npm\\claude.cmd'
  const nodeExe = 'C:\\Program Files\\nodejs\\node.exe'
  const cmdClaude = new ClaudeCode({
    platform: 'win32',
    electron: '34.0.0',
    homedir: () => 'C:\\Users\\Alice',
    env: {
      USERPROFILE: 'C:\\Users\\Alice',
      APPDATA: 'C:\\Users\\Alice\\AppData\\Roaming',
      Path: 'C:\\Program Files\\nodejs',
      ComSpec: 'C:\\Windows\\System32\\cmd.exe',
      ELECTRON_RUN_AS_NODE: '1',
    },
    executable: (f) => [cmdPath.toLowerCase(), nodeExe.toLowerCase()].includes(String(f).toLowerCase()),
    readHead: () => '#!/usr/bin/env node\n',
    killTree: (pid, signal) => { killed.push({ pid, signal }); return true },
    exec: (command, args, options, cb) => {
      execCalls.push({ command, args, options })
      const out = args.join(' ').includes('--version') ? '2.1.320 (Claude Code)\n' : '\uFEFF{"loggedIn":true,"email":"a@b.com"}'
      setImmediate(() => cb(null, out, ''))
    },
    spawn: (command, args, options) => {
      spawnCalls.push({ command, args, options })
      const child = new EventEmitter()
      child.pid = 8888
      child.exitCode = null
      child.signalCode = null
      child.stdout = new PassThrough()
      child.stderr = new PassThrough()
      child.stdin = new PassThrough()
      child.kill = () => true
      setImmediate(() => child.stdout.write('visit: https://claude.ai/login/xyz\n'))
      return child
    },
  })
  const foundKnown = await cmdClaude.locate()
  assert.equal(foundKnown?.path, cmdPath)
  assert.equal(foundKnown?.source, 'known')
  assert.equal(foundKnown?.node, nodeExe, 'nodeFor resolves node.exe from PATH, never OpenClaude Desktop.exe under Electron')

  const ver = await cmdClaude.version(foundKnown)
  assert.equal(ver.version, '2.1.320')
  assert.equal(ver.tooOld, false)
  assert.equal(execCalls[0].command, 'C:\\Windows\\System32\\cmd.exe')
  assert.equal(execCalls[0].options.windowsHide, true)
  assert.equal('ELECTRON_RUN_AS_NODE' in execCalls[0].options.env, false)

  const auth = await cmdClaude.authStatus({ found: foundKnown })
  assert.equal(auth.loggedIn, true, 'BOM-prefixed auth status JSON parses cleanly')

  const login = await cmdClaude.startLogin(foundKnown)
  assert.equal(login.url, 'https://claude.ai/login/xyz')
  assert.equal(spawnCalls[0].command, 'C:\\Windows\\System32\\cmd.exe')
  assert.equal(spawnCalls[0].options.windowsHide, true)
  login.stop()
  assert.deepEqual(killed, [{ pid: 8888, signal: 'SIGTERM' }])
})

// ---------------------------------------------------------------- R1:D5-07 (P1)

test('R1:D5-07: ownPluginV2, bridgePluginV2, pathInsideReal, and mergeConfigEntries handle Windows case, slashes, and 8.3 short paths', async () => {
  // 8.3 short-path canonicalization via fsImpl.realpathSync.native
  const fakeFs = {
    realpathSync: Object.assign(
      (p) => p, // non-native preserves 8.3 short name (Windows Node behavior)
      {
        native: (p) => String(p).replace(/ZHANGS~1/i, '张三'),
      },
    ),
  }
  assert.equal(
    pathInsideReal(
      'c:\\Users\\ZHANGS~1\\AppData\\Roaming\\OpenClaude\\opencode-plugin\\code-desktop',
      'C:/Users/张三/AppData/Roaming/OpenClaude/opencode-plugin/code-desktop/index.js',
      { platform: 'win32', fsImpl: fakeFs },
    ),
    true,
  )

  // mergeConfigEntries excludes OPENCODE_CONFIG case- and separator-insensitively on win32
  const merged = mergeConfigEntries(
    [
      { type: 'document', path: 'C:\\Users\\Alice\\.config\\opencode\\opencode.json', info: { permissions: [{ action: 'bash', resource: '*', effect: 'deny' }] } },
      { type: 'document', path: 'c:/users/alice/appdata/roaming/state/config-v2/opencode.json', info: { permissions: [{ action: 'skill', resource: 'x', effect: 'deny' }] } },
    ],
    { exclude: ['C:\\Users\\Alice\\AppData\\Roaming\\state\\config-v2\\opencode.json'], platform: 'win32' },
  )
  assert.equal(merged.documents, 1)
  assert.deepEqual(merged.config.permissions, [{ action: 'bash', resource: '*', effect: 'deny' }])

  // ownPluginV2 & bridgePluginV2 on win32
  await withPlatform('win32', async () => {
    const state = tmp()
    const bridge = new Bridge({ flavor: OC2, binary: 'opencode.exe', stateDir: state, env: {}, input: new PassThrough(), output: new PassThrough() })
    bridge.config.pluginDir = 'c:\\Users\\Alice\\AppData\\Roaming\\state\\opencode-plugin\\code-desktop'
    bridge.stateDir = 'c:\\Users\\Alice\\AppData\\Roaming\\state'
    const plugin = { id: 'code-desktop', source: { type: 'local', path: 'C:/Users/Alice/AppData/Roaming/state/opencode-plugin/code-desktop/index.js' }, state: { status: 'active' } }
    assert.equal(bridge.ownPluginV2(plugin), true)
    assert.equal(bridge.bridgePluginV2(plugin), true)
    const status = bridge.bridgePluginStatusV2([
      { id: 'opencode.provider.opencode', source: { type: 'builtin' }, state: { status: 'active' } },
      plugin,
    ])
    assert.equal(status.ok, true)
  })
})

// ---------------------------------------------------------------- R1:D5-08 (P1)

test('R1:D5-08: allowedExternalDirs, withinRoots, wildcardMatch, v1/v2 plugins, and planTextV2 handle Windows separators and case', async () => {
  // 1. allowedExternalDirs strips Windows \* globs
  const dirs = allowedExternalDirs([
    { permission: 'external_directory', action: 'allow', pattern: 'C:\\Users\\Alice\\.local\\share\\opencode\\tool-output\\*' },
    { permission: 'external_directory', action: 'allow', pattern: 'D:/Refs/docs/*' },
  ], { platform: 'win32' })
  assert.deepEqual(dirs, ['C:\\Users\\Alice\\.local\\share\\opencode\\tool-output', 'D:/Refs/docs'])

  // 2. withinRoots & wildcardMatch are case- and separator-insensitive on win32 (and drive-root safe)
  assert.equal(withinRoots('c:/users/alice/.opencode/plan/plan.md', ['C:\\Users\\Alice\\.opencode\\plan'], { platform: 'win32' }), true)
  assert.equal(withinRoots('D:\\src\\index.ts', ['D:\\'], { platform: 'win32' }), true)
  assert.equal(wildcardMatch('c:/users/alice/.opencode/plan/p.md', 'C:\\Users\\Alice\\.opencode\\plan\\*', { platform: 'win32' }), true)

  // 3. v2 plugin permission.evaluate on win32
  const state = tmp()
  await withPlatform('win32', async () => {
    const sessDir = path.join(state, 'runtime', 'sessions')
    fs.mkdirSync(sessDir, { recursive: true })
    // Plan mode (readOnly) writing plan file with different drive case & slashes
    fs.writeFileSync(path.join(sessDir, 'ses_plan.json'), JSON.stringify({
      policy: {
        mode: 'plan',
        readOnly: true,
        cwd: 'C:\\Users\\Alice\\repo',
        planDirs: ['C:\\Users\\Alice\\.opencode\\plan'],
        agentDirs: ['C:\\Users\\Alice\\tool-output'],
        roots: [],
        grants: [],
      },
    }))
    // Ask mode with session grant & agentDirs
    fs.writeFileSync(path.join(sessDir, 'ses_ask.json'), JSON.stringify({
      policy: {
        mode: 'ask',
        readOnly: false,
        cwd: 'C:\\Users\\Alice\\repo',
        planDirs: ['C:\\Users\\Alice\\.opencode\\plan'],
        agentDirs: ['C:\\Users\\Alice\\tool-output'],
        roots: [],
        grants: [{ action: 'edit', resources: ['C:\\Users\\Alice\\repo\\src\\*'] }],
      },
    }))

    const { hooks, cleanup } = await loadV2Plugin(state, { location: 'C:\\Users\\Alice\\repo' })
    try {
      const planEdit = { sessionID: 'ses_plan', action: 'edit', resources: ['c:/users/alice/.opencode/plan/my-plan.md'], effect: 'allow' }
      await hooks.get('permission.evaluate')(planEdit)
      assert.equal(planEdit.effect, 'allow', 'Plan mode must allow writing to plan folder despite drive-case/slash difference')

      const planExt = { sessionID: 'ses_plan', action: 'external_directory', resources: ['c:\\users\\alice\\.opencode\\plan\\*'], effect: 'ask' }
      await hooks.get('permission.evaluate')(planExt)
      assert.equal(planExt.effect, 'allow', 'Plan mode must auto-allow external_directory on plan folder with \\* suffix')

      const agentExt = { sessionID: 'ses_ask', action: 'external_directory', resources: ['c:/users/alice/tool-output/*'], effect: 'ask' }
      await hooks.get('permission.evaluate')(agentExt)
      assert.equal(agentExt.effect, 'allow', 'Ask mode must auto-allow external_directory on agentDirs across slash/case difference')

      const granted = { sessionID: 'ses_ask', action: 'edit', resources: ['c:/users/alice/repo/src/index.ts'], effect: 'ask' }
      await hooks.get('permission.evaluate')(granted)
      assert.equal(granted.effect, 'allow', 'Session grant with Windows backslashes must match forward-slash/lowercase resource')
    } finally { cleanup?.() }

    // 4. v1 plugin inPlanFolder on win32
    fs.writeFileSync(path.join(sessDir, 'ses_v1plan.json'), JSON.stringify({
      cwd: 'C:\\Users\\Alice\\repo',
      editGuard: { cwd: 'C:\\Users\\Alice\\repo', planDirs: ['C:\\Users\\Alice\\.opencode\\plan'] },
    }))
    const v1Hooks = await loadV1Plugin(state)
    const out = { args: { filePath: 'c:/users/alice/.opencode/plan/plan.md' } }
    await v1Hooks['tool.execute.before']({ tool: 'write', sessionID: 'ses_v1plan' }, out)
    assert.equal(out.cancel, undefined, 'v1 edit guard must allow plan folder write across drive-case/slash difference')

    // 5. projection.js planTextV2 finds plan file even with forward slashes on win32
    const planDir = path.join(tmp(), '.opencode', 'plan')
    fs.mkdirSync(planDir, { recursive: true })
    const planFile = path.join(planDir, 'my-plan.md')
    fs.writeFileSync(planFile, '# Ship Windows Fixes\n')
    const projector = new Projector({ api: 'v2' })
    const fakeWinPlanPath = 'C:/Users/Alice/.opencode/plan/my-plan.md'
    // Verify the path predicate matches forward-slash Windows plan paths on win32
    const realRead = fs.readFileSync
    fs.readFileSync = (p, enc) => (p === fakeWinPlanPath ? '# Ship Windows Fixes\n' : realRead(p, enc))
    try {
      const text = projector.planTextV2({
        id: 't1',
        items: [{ type: 'fileChange', status: 'completed', changes: [{ path: fakeWinPlanPath }] }],
      })
      assert.equal(text, '# Ship Windows Fixes\n')
    } finally { fs.readFileSync = realRead }
  })
})

// ---------------------------------------------------------------- R1:D5-09 (P1)

test('R1:D5-09: drive-root restoreFilesV2, ~\\ home expansion, MCP elicitation, accountEventV2, and case-insensitive path matching', async () => {
  // 1. expandHomePath supports ~\ on win32
  assert.equal(expandHomePath('~\\project\\sub', { home: 'C:\\Users\\Alice', platform: 'win32' }), 'C:\\Users\\Alice\\project\\sub')
  assert.equal(expandHomePath('~/project', { home: 'C:\\Users\\Alice', platform: 'win32' }), 'C:\\Users\\Alice\\project')
  assert.equal(expandHomePath('~\\project', { home: '/Users/alice', platform: 'darwin' }), '~\\project', 'macOS unchanged')

  // 2. restoreFilesV2 works at Windows drive root D:\ (no D:\\ bug) and case-insensitive expectedFiles
  const filesWritten = new Map()
  const fakeFs = {
    realpathSync: Object.assign((p) => p, { native: (p) => p }),
    statSync: (p) => {
      if (p.toLowerCase() === 'd:\\.git') return { isDirectory: () => true }
      return { mode: 0o644 }
    },
    readFileSync: (p) => Buffer.from(`restored:${p}`),
    mkdirSync: () => {},
    writeFileSync: (p, data) => filesWritten.set(p, data.toString()),
    rmSync: () => {},
  }
  const fakeApi = {
    get: async () => ({ revert: null }),
    post: async () => ({ files: [{ file: 'foo.txt' }] }),
    delete: async () => ({}),
  }
  const result = await restoreFilesV2({
    api: fakeApi,
    readMessages: async () => [
      { id: 'm1', type: 'user' },
      { id: 'm2', type: 'assistant', snapshot: { start: 'abc', files: ['foo.txt'] } },
    ],
    sessionID: 'ses_1',
    messageID: 'm1',
    cwd: 'D:\\',
    expectedFiles: ['d:/foo.txt'],
    fsImpl: fakeFs,
    platform: 'win32',
  })
  assert.equal(result.refused, undefined, 'case/slash difference in expectedFiles must not trigger refused:newFiles')
  assert.deepEqual(result.restored, ['D:\\foo.txt'], 'drive root D:\\ must not skip files due to D:\\\\')
  assert.equal(filesWritten.get('D:\\foo.txt'), 'restored:D:\\foo.txt')

  // 3. matchGlobalElicitationThreadV2 matches across drive-case and slash differences on win32
  const mockThread = { id: 't1', cwd: 'C:\\Users\\Alice\\Repo', closed: false, busy: true, lastActivity: 100 }
  const matched = matchGlobalElicitationThreadV2({ threads: new Map([['t1', mockThread]]), children: new Map() }, 'c:/users/alice/repo', 'linear', { platform: 'win32' })
  assert.equal(matched, mockThread)

  // 4. accountEventV2 matches homeDir across case/slash differences on win32
  await withPlatform('win32', async () => {
    const state = tmp()
    const bridge = new Bridge({ flavor: OC2, binary: 'opencode.exe', stateDir: state, env: { USERPROFILE: 'C:\\Users\\Alice' }, input: new PassThrough(), output: new PassThrough() })
    let notified = 0
    bridge.accountUpdatedV2 = () => { notified += 1 }
    bridge.accountEventV2({ type: 'provider.updated', directory: 'c:/users/alice' })
    assert.equal(notified, 1, 'accountEventV2 must accept case/slash-differing home directory on win32')
  })

  // 5. pathInside handles drive root D:\ cleanly (skillsListV2, etc.)
  assert.equal(pathInside('D:\\', 'd:/skills/my-skill/SKILL.md', { platform: 'win32' }), true)
  assert.equal(sameRealHostPath('C:\\Users\\Alice\\Repo', 'c:/users/alice/repo/', { platform: 'win32' }), true)

  // 6. listThreads matches cwdFilter across Windows drive-case and slash differences
  await withPlatform('win32', async () => {
    const state = tmp()
    const bridge = new Bridge({ flavor: FLAVORS.opencode, binary: 'opencode.exe', stateDir: state, env: { USERPROFILE: 'C:\\Users\\Alice' }, input: new PassThrough(), output: new PassThrough() })
    bridge.listThreadsPaged = async ({ accept }) => {
      const s1 = accept({ id: 'ses_win1', directory: 'C:\\Users\\Alice\\Repo', title: 'Hello', time: { created: 100, updated: 200 } })
      const s2 = accept({ id: 'ses_win2', directory: 'D:\\Other', title: 'Other', time: { created: 100, updated: 150 } })
      return { items: [s1, s2].filter(Boolean), next: null }
    }
    const listed = await bridge.listThreads({ cwd: 'c:/users/alice/repo', limit: 10 })
    assert.deepEqual(listed.data.map((t) => t.id), ['ses_win1'], 'listThreads must match cwdFilter across drive-case and slash style on win32')
  })
})

// ---------------------------------------------------------------- R2:12 (P1)

test('R2:12: OpenCode Bridge v1 & v2 block Windows UNC and device paths across all modes, rulesets, and plugins (while allowing trusted UNC cwd)', async () => {
  const uncPaths = [
    '\\\\attacker\\share\\secret.txt',
    '//attacker/share/secret.txt',
    '\\\\attacker\\share\\*',
    '//attacker/share/*',
    '\\\\?\\UNC\\attacker\\share\\secret.txt',
    '\\\\.\\pipe\\evil',
    '//./PhysicalDrive0',
    '\\\\?\\Volume{01234567-89ab-cdef-0123-456789abcdef}\\x',
  ]

  // 1. remotePathRefused blocks every UNC/device path outside trusted UNC roots on win32, and allows nothing to break on darwin
  for (const target of uncPaths) {
    assert.equal(remotePathRefused(target, { base: 'C:\\repo', platform: 'win32' }), true, `win32 must refuse ${target}`)
    assert.equal(remotePathRefused(target, { base: '/repo', platform: 'darwin' }), false, `darwin must keep POSIX semantics for ${target}`)
  }
  assert.equal(remotePathRefused('\\\\corp\\share\\proj\\src\\a.ts', { base: '\\\\corp\\share\\proj', platform: 'win32' }), false, 'files inside trusted UNC workspace are allowed')
  assert.equal(remotePathRefused('\\\\corp\\share\\other\\a.ts', { base: '\\\\corp\\share\\proj', platform: 'win32' }), true, 'sibling path outside trusted UNC workspace is blocked')

  // 2. policy.js decide() and v2/asks.js decideV2() reject UNC external_directory + read/glob/grep/list in EVERY mode
  for (const mode of ['auto', 'ask', 'acceptEdits', 'plan', 'chat', 'review', 'bypass']) {
    const perm = { mode, approvalPolicy: mode === 'bypass' ? 'never' : 'on-request', sandbox: mode === 'plan' ? 'read-only' : 'workspace-write', extraRoots: [] }
    for (const target of ['\\\\attacker\\share\\*', '//attacker/share/*', '\\\\.\\pipe\\foo']) {
      const v1Dec = decide(perm, { permission: 'external_directory', patterns: [target] }, { tool: 'read', readTools: ['read', 'glob', 'grep', 'list'], cwd: 'C:\\repo', platform: 'win32' })
      assert.equal(v1Dec.action, 'reject', `v1 decide must reject UNC external_directory in ${mode} for ${target}`)
      const v2Dec = decideV2(perm, { action: 'external_directory', resources: [target] }, { tool: 'read', cwd: 'C:\\repo', platform: 'win32' })
      assert.equal(v2Dec.action, 'reject', `v2 decideV2 must reject UNC external_directory in ${mode} (never flip to allow!) for ${target}`)
    }
  }

  // 3. sessionRules & sessionRulesV2 include UNC/device deny rules on win32, none on darwin
  const winRulesV1 = sessionRules({ mode: 'auto' }, { readTools: ['read', 'glob', 'grep', 'list'], cwd: 'C:\\repo', platform: 'win32' })
  assert.ok(winRulesV1.some((r) => r.permission === 'read' && r.action === 'deny' && r.pattern === '\\\\*'))
  assert.ok(winRulesV1.some((r) => r.permission === 'read' && r.action === 'deny' && r.pattern === '//*'))
  const macRulesV1 = sessionRules({ mode: 'auto' }, { readTools: ['read', 'glob', 'grep', 'list'], cwd: '/repo', platform: 'darwin' })
  assert.equal(macRulesV1.some((r) => r.pattern === '//*'), false)

  const winRulesV2 = sessionRulesV2({ home: 'C:\\Users\\Alice', dataDir: 'C:\\Users\\Alice\\.local\\share\\opencode', cwd: 'C:\\repo', platform: 'win32' })
  assert.ok(winRulesV2.some((r) => r.action === 'read' && r.effect === 'deny' && r.resource === '\\\\*'))
  assert.ok(winRulesV2.some((r) => r.action === 'external_directory' && r.effect === 'deny' && r.resource === '//*'))

  // 4. v2 plugin permission.evaluate & tool.execute.before AND v1 plugin tool.execute.before block UNC/device paths on win32
  const state = tmp()
  await withPlatform('win32', async () => {
    fs.mkdirSync(path.join(state, 'runtime', 'sessions'), { recursive: true })
    fs.writeFileSync(path.join(state, 'runtime', 'sessions', 'ses_u.json'), JSON.stringify({
      cwd: 'C:\\repo',
      policy: { mode: 'bypass', readOnly: false, cwd: 'C:\\repo', planDirs: [], agentDirs: [], roots: [], grants: [] },
    }))
    const { hooks, cleanup } = await loadV2Plugin(state, { location: 'C:\\repo' })
    try {
      const ev = { sessionID: 'ses_u', action: 'read', resources: ['\\\\attacker\\share\\secret.txt'], effect: 'allow' }
      await hooks.get('permission.evaluate')(ev)
      assert.equal(ev.effect, 'deny', 'v2 permission.evaluate must deny UNC read even in bypass mode')

      const evDev = { sessionID: 'ses_u', action: 'external_directory', resources: ['//./PhysicalDrive0'], effect: 'allow' }
      await hooks.get('permission.evaluate')(evDev)
      assert.equal(evDev.effect, 'deny', 'v2 permission.evaluate must deny Win32 device paths')

      await assert.rejects(
        hooks.get('tool.execute.before')({ sessionID: 'ses_u', tool: 'read', input: { filePath: '//attacker/share/secret.txt' } }),
        /Network \(UNC\) and Windows device paths/,
      )
    } finally { cleanup?.() }

    const v1Hooks = await loadV1Plugin(state, { replaceArgs: false })
    await assert.rejects(
      v1Hooks['tool.execute.before']({ tool: 'read', sessionID: 'ses_u' }, { args: { filePath: '\\\\attacker\\share\\secret.txt' } }),
      /Network \(UNC\) and Windows device paths/,
    )
    const mimoHooks = await loadV1Plugin(state, { replaceArgs: true })
    const mimoOut = { args: { path: '//attacker/share/dir' } }
    await mimoHooks['tool.execute.before']({ tool: 'glob', sessionID: 'ses_u' }, mimoOut)
    assert.equal(mimoOut.cancel, true)

    // FIXREV-15: glob's `pattern` argument is also guarded against UNC/device paths in v1 and v2 (while grep regexes stay allowed)
    const { hooks: hooksGlob, cleanup: cleanupGlob } = await loadV2Plugin(state, { location: 'C:\\repo' })
    try {
      await assert.rejects(
        hooksGlob.get('tool.execute.before')({ sessionID: 'ses_u', tool: 'glob', input: { pattern: '\\\\attacker\\share\\*.txt' } }),
        /Network \(UNC\) and Windows device paths/,
      )
      await assert.rejects(
        hooksGlob.get('tool.execute.before')({ sessionID: 'ses_u', tool: 'glob', input: { pattern: '//attacker/share/*.txt' } }),
        /Network \(UNC\) and Windows device paths/,
      )
      await assert.rejects(
        hooksGlob.get('tool.execute.before')({ sessionID: 'ses_u', tool: 'glob', input: { pattern: '\\\\.\\pipe\\*' } }),
        /Network \(UNC\) and Windows device paths/,
      )
      // Normal relative glob pattern and grep regex starting with \\ are NOT blocked
      await hooksGlob.get('tool.execute.before')({ sessionID: 'ses_u', tool: 'glob', input: { pattern: '**/*.ts' } })
      await hooksGlob.get('tool.execute.before')({ sessionID: 'ses_u', tool: 'grep', input: { pattern: '\\\\foo' } })
    } finally { cleanupGlob?.() }

    await assert.rejects(
      v1Hooks['tool.execute.before']({ tool: 'glob', sessionID: 'ses_u' }, { args: { pattern: '\\\\attacker\\share\\*.txt' } }),
      /Network \(UNC\) and Windows device paths/,
    )
    const mimoGlobPatOut = { args: { pattern: '//attacker/share/*.txt' } }
    await mimoHooks['tool.execute.before']({ tool: 'glob', sessionID: 'ses_u' }, mimoGlobPatOut)
    assert.equal(mimoGlobPatOut.cancel, true)
    // grep regex starting with \\ is NOT falsely blocked on v1 either
    const v1GrepOut = { args: { pattern: '\\\\foo' } }
    await v1Hooks['tool.execute.before']({ tool: 'grep', sessionID: 'ses_u' }, v1GrepOut)
    assert.equal(v1GrepOut.cancel, undefined)
  })
})

test('FIXREV-14: trusted Windows UNC workspace carves out read/list/glob/grep, edit, and external_directory while blocking untrusted UNC and device paths', () => {
  const evalV2 = (rules, action, resource) =>
    rules.findLast((r) => wildcardMatch(action, r.action, { platform: 'win32' }) && wildcardMatch(resource, r.resource, { platform: 'win32' }))?.effect ?? 'ask'
  const evalV1 = (rules, perm, pat) =>
    rules.findLast((r) => wildcardMatch(perm, r.permission, { platform: 'win32' }) && wildcardMatch(pat, r.pattern, { platform: 'win32' }))?.action ?? 'ask'

  const cwd = '\\\\srv\\share\\proj'
  const extra = '\\\\srv\\extra\\lib'

  // v1 (modeRules: false)
  const v1Rules = sessionRules({ mode: 'auto' }, { readTools: ['read', 'glob', 'grep', 'list'], cwd, roots: [extra], platform: 'win32' })
  assert.equal(evalV1(v1Rules, 'read', '\\\\srv\\share\\proj\\a.ts'), 'allow')
  assert.equal(evalV1(v1Rules, 'read', '//srv/share/proj/a.ts'), 'allow')
  assert.equal(evalV1(v1Rules, 'read', '\\\\srv\\share\\proj\\.env'), 'ask')
  assert.equal(evalV1(v1Rules, 'read', '\\\\srv\\share\\proj\\.env.example'), 'allow')
  assert.equal(evalV1(v1Rules, 'list', '\\\\srv\\share\\proj'), 'allow')
  assert.equal(evalV1(v1Rules, 'list', '//srv/share/proj'), 'allow')
  assert.equal(evalV1(v1Rules, 'glob', '\\\\srv\\share\\proj'), 'allow')
  assert.equal(evalV1(v1Rules, 'edit', '\\\\srv\\share\\proj\\a.ts'), 'ask')
  assert.equal(evalV1(v1Rules, 'edit', '//srv/share/proj/a.ts'), 'ask')
  assert.equal(evalV1(v1Rules, 'edit', '\\\\srv\\extra\\lib\\b.ts'), 'ask')
  assert.equal(evalV1(v1Rules, 'external_directory', '\\\\srv\\share\\proj'), 'ask')
  assert.equal(evalV1(v1Rules, 'external_directory', '//srv/share/proj/sub'), 'ask')
  // Untrusted UNC, prefix collision, device, and \\?\ paths remain denied
  for (const perm of ['read', 'glob', 'grep', 'list', 'edit', 'external_directory']) {
    assert.equal(evalV1(v1Rules, perm, '\\\\evil\\share\\a.ts'), 'deny', `v1 ${perm} must deny untrusted UNC`)
    assert.equal(evalV1(v1Rules, perm, '//evil/share/a.ts'), 'deny', `v1 ${perm} must deny forward-slash untrusted UNC`)
    assert.equal(evalV1(v1Rules, perm, '\\\\srv\\share\\proj2\\a.ts'), 'deny', `v1 ${perm} must deny sibling prefix collision`)
    assert.equal(evalV1(v1Rules, perm, '\\\\.\\pipe\\foo'), 'deny', `v1 ${perm} must deny device path`)
    assert.equal(evalV1(v1Rules, perm, '\\\\?\\UNC\\srv\\share\\proj\\a.ts'), 'deny', `v1 ${perm} must deny \\\\?\\UNC path`)
  }
  // Native exact-separator checks (ensure both \ and / patterns exist in the ruleset for OpenCode's native matcher)
  assert.ok(v1Rules.some((r) => r.permission === 'edit' && r.action === 'ask' && r.pattern === '//srv/share/proj/*'))
  assert.ok(v1Rules.some((r) => r.permission === 'list' && r.action === 'allow' && r.pattern === '\\\\srv\\share\\proj'))

  // v1 (modeRules: true — MiMo)
  const mimoAuto = sessionRules({ mode: 'auto' }, { readTools: ['read', 'glob', 'grep', 'list'], modeRules: true, cwd, roots: [extra], platform: 'win32' })
  assert.equal(evalV1(mimoAuto, 'edit', '\\\\srv\\share\\proj\\a.ts'), 'allow')
  assert.equal(evalV1(mimoAuto, 'external_directory', '\\\\srv\\extra\\lib\\b.ts'), 'allow')
  assert.equal(evalV1(mimoAuto, 'external_directory', '\\\\srv\\share\\proj'), 'ask')
  assert.equal(evalV1(mimoAuto, 'edit', '\\\\evil\\share\\a.ts'), 'deny')

  const mimoBypass = sessionRules({ mode: 'bypass' }, { readTools: ['read', 'glob', 'grep', 'list'], modeRules: true, cwd, roots: [extra], platform: 'win32' })
  assert.equal(evalV1(mimoBypass, 'edit', '\\\\srv\\share\\proj\\a.ts'), 'allow')
  assert.equal(evalV1(mimoBypass, 'external_directory', '\\\\srv\\share\\proj'), 'allow')
  assert.equal(evalV1(mimoBypass, 'edit', '\\\\evil\\share\\a.ts'), 'deny')

  const mimoPlan = sessionRules({ mode: 'plan' }, { readTools: ['read', 'glob', 'grep', 'list'], modeRules: true, cwd, roots: [extra], platform: 'win32' })
  assert.equal(evalV1(mimoPlan, 'edit', '\\\\srv\\share\\proj\\a.ts'), 'ask')
  assert.equal(evalV1(mimoPlan, 'external_directory', '\\\\srv\\extra\\lib\\b.ts'), 'ask')

  // v2 (sessionRulesV2)
  const v2Rules = sessionRulesV2({ home: 'C:\\Users\\Alice', dataDir: 'C:\\Users\\Alice\\.local\\share\\opencode', cwd, roots: [extra], platform: 'win32' })
  assert.equal(evalV2(v2Rules, 'read', '\\\\srv\\share\\proj\\a.ts'), 'allow')
  assert.equal(evalV2(v2Rules, 'read', '//srv/share/proj/a.ts'), 'allow')
  assert.equal(evalV2(v2Rules, 'read', '\\\\srv\\share\\proj\\.env'), 'ask')
  assert.equal(evalV2(v2Rules, 'read', '\\\\srv\\share\\proj\\.env.example'), 'allow')
  assert.equal(evalV2(v2Rules, 'glob', '\\\\srv\\share\\proj'), 'allow')
  assert.equal(evalV2(v2Rules, 'glob', '//srv/share/proj'), 'allow')
  assert.equal(evalV2(v2Rules, 'edit', '\\\\srv\\share\\proj\\a.ts'), 'ask')
  assert.equal(evalV2(v2Rules, 'edit', '//srv/share/proj/a.ts'), 'ask')
  assert.equal(evalV2(v2Rules, 'edit', '\\\\srv\\extra\\lib\\b.ts'), 'ask')
  assert.equal(evalV2(v2Rules, 'external_directory', '\\\\srv\\share\\proj'), 'ask')
  assert.equal(evalV2(v2Rules, 'external_directory', '//srv/share/proj/sub'), 'ask')
  for (const action of ['read', 'glob', 'grep', 'edit', 'external_directory']) {
    assert.equal(evalV2(v2Rules, action, '\\\\evil\\share\\a.ts'), 'deny', `v2 ${action} must deny untrusted UNC`)
    assert.equal(evalV2(v2Rules, action, '//evil/share/a.ts'), 'deny', `v2 ${action} must deny forward-slash untrusted UNC`)
    assert.equal(evalV2(v2Rules, action, '\\\\srv\\share\\proj2\\a.ts'), 'deny', `v2 ${action} must deny sibling prefix collision`)
    assert.equal(evalV2(v2Rules, action, '\\\\.\\pipe\\foo'), 'deny', `v2 ${action} must deny device path`)
    assert.equal(evalV2(v2Rules, action, '\\\\?\\UNC\\srv\\share\\proj\\a.ts'), 'deny', `v2 ${action} must deny \\\\?\\UNC path`)
  }
  assert.ok(v2Rules.some((r) => r.action === 'edit' && r.effect === 'ask' && r.resource === '//srv/share/proj/*'))
  assert.ok(v2Rules.some((r) => r.action === 'glob' && r.effect === 'allow' && r.resource === '\\\\srv\\share\\proj'))
})

// ---------------------------------------------------------------- R3:04 (P1)

test('R3:04: stdioMcpEnv scrubs CODE_DESKTOP_* secrets and ELECTRON_RUN_AS_NODE case-insensitively before spawning third-party MCP servers', () => {
  const env = stdioMcpEnv(
    {
      PATH: 'C:\\Windows\\System32',
      HOME: 'C:\\Users\\Alice',
      CODE_DESKTOP_AGENT_TOOLS_TOKEN: 'master-secret',
      code_desktop_agent_tools_socket: '\\\\.\\pipe\\cd',
      CODE_DESKTOP_AGENT_TOOLS_HTTP_URL: 'http://127.0.0.1:45678/mcp',
      CODE_DESKTOP_AGENT_TOOLS_SERVER: '{"name":"code_desktop"}',
      CODE_DESKTOP_DEVTOOLS_MCP_SERVER: '{"ws":"ws://127.0.0.1:9999/secret"}',
      CODE_DESKTOP_DEVTOOLS_MCP_WS: 'ws://127.0.0.1:9999/secret',
      CODE_DESKTOP_PROVIDER_KEY_CUSTOM: 'sk-secret-provider-key',
      code_desktop_provider_key_openai: 'sk-lower-key',
      ELECTRON_RUN_AS_NODE: '1',
      electron_run_as_node: '1',
    },
    { CUSTOM_MCP_FLAG: 'yes' },
    { platform: 'win32' },
  )
  assert.equal(env.PATH, 'C:\\Windows\\System32')
  assert.equal(env.CUSTOM_MCP_FLAG, 'yes')
  for (const key of Object.keys(env)) {
    assert.equal(/^CODE_DESKTOP_/i.test(key), false, `third-party MCP env must not inherit ${key}`)
    assert.equal(/^ELECTRON_RUN_AS_NODE$/i.test(key), false, `third-party MCP env must not inherit ${key}`)
  }
})

// ---------------------------------------------------------------- R1:D5-10 (P2)

test('R1:D5-10: anchorConfig, pluginIdOf, pluginNameV2, and configRules support Windows relative paths (.\\, ..\\), ~\\, and C:\\...', async () => {
  const anchored = anchorConfig(
    {
      plugins: ['.\\plugins\\my-plugin', ['..\\shared-plugin', { debug: true }], '-disabled-one'],
      instructions: ['..\\AGENTS.md'],
      skills: ['.\\skills'],
      providers: { custom: { settings: { apiKey: '{file:~\\secret.txt}', cert: '{file:cert.pem}' } } },
    },
    'C:\\Users\\Alice\\.config\\opencode',
    { platform: 'win32' },
  )
  assert.equal(anchored.plugins[0], 'C:\\Users\\Alice\\.config\\opencode\\plugins\\my-plugin')
  assert.deepEqual(anchored.plugins[1], ['C:\\Users\\Alice\\.config\\shared-plugin', { debug: true }])
  assert.equal(anchored.plugins[2], '-disabled-one')
  assert.equal(anchored.instructions[0], 'C:\\Users\\Alice\\.config\\AGENTS.md')
  assert.equal(anchored.skills[0], 'C:\\Users\\Alice\\.config\\opencode\\skills')
  assert.equal(anchored.providers.custom.settings.apiKey, '{file:~\\secret.txt}', '{file:~\\...} must not be corrupted')
  assert.equal(anchored.providers.custom.settings.cert, '{file:C:\\Users\\Alice\\.config\\opencode\\cert.pem}')

  assert.equal(pluginIdOf('C:\\Users\\Alice\\state\\opencode-plugin\\code-desktop\\'), 'code-desktop')
  assert.equal(pluginNameV2('C:\\Users\\Alice\\plugins\\my-plugin\\'), 'my-plugin')
  assert.equal(pluginNameV2('C:\\Users\\Alice\\plugins\\helper.ts'), 'helper')

  const rules = configRules({ read: { '~\\secrets\\*': 'deny', '%USERPROFILE%\\keys\\*': 'deny' } }, { home: 'C:\\Users\\Alice', platform: 'win32' })
  assert.deepEqual(rules.map((r) => r.pattern), ['C:\\Users\\Alice\\secrets\\*', 'C:\\Users\\Alice\\keys\\*'])

  // v1 pluginsInstalled: filters out bridge plugin with Windows backslash and classifies C:\...\my-plugin.js as local
  await withPlatform('win32', async () => {
    const state = tmp()
    const bridge = new Bridge({ flavor: FLAVORS.opencode, binary: 'opencode.exe', stateDir: state, env: { USERPROFILE: 'C:\\Users\\Alice' }, input: new PassThrough(), output: new PassThrough() })
    bridge.mergedConfig = async () => ({
      plugin: ['C:\\Users\\Alice\\state\\config\\plugin\\code-desktop.js', 'C:\\Users\\Alice\\plugins\\my-local.js', 'acme-plugin@1.2.3'],
    })
    const installed = (await bridge.pluginsInstalled()).marketplaces[0].plugins
    assert.equal(installed.some((p) => p.id.endsWith('code-desktop.js')), false, 'v1 bridge plugin with \\ must be hidden')
    const local = installed.find((p) => p.id === 'C:\\Users\\Alice\\plugins\\my-local.js')
    assert.equal(local?.source?.type, 'local')
    assert.equal(local?.name, 'my-local')
    assert.equal(local?.version, null)
    const npmPkg = installed.find((p) => p.id === 'acme-plugin@1.2.3')
    assert.equal(npmPkg?.source?.type, 'npm')
    assert.equal(npmPkg?.version, '1.2.3')
  })
})

// ---------------------------------------------------------------- R1:D5-11 & BOM-safe JSON (P2)

test('R1:D5-11 & BOM: writeAtomic/writeSandboxV2 retry Windows EPERM/EBUSY and clean up temp; ThreadStore reschedules failed flush; BOM JSON parses cleanly', async () => {
  const dir = tmp()
  const target = path.join(dir, 'config.json')
  let attempts = 0
  writeAtomic(target, '{"ok":true}\n', 0o600, {
    platform: 'win32',
    wait: () => {},
    rename: (from, to) => {
      attempts += 1
      if (attempts < 3) throw Object.assign(new Error('locked'), { code: attempts === 1 ? 'EPERM' : 'EBUSY' })
      fs.renameSync(from, to)
    },
  })
  assert.equal(attempts, 3)
  assert.deepEqual(readJson(target, null), { ok: true })

  // Terminal failure cleans up stray .tmp file
  const failTarget = path.join(dir, 'fail.json')
  assert.throws(() => writeAtomic(failTarget, '{}', 0o600, {
    platform: 'win32',
    wait: () => {},
    delays: [1, 1],
    rename: () => { throw Object.assign(new Error('perm'), { code: 'EPERM' }) },
  }), /perm/)
  assert.equal(fs.readdirSync(dir).some((name) => name.endsWith('.tmp')), false, 'failed writeAtomic must remove stray .tmp file')

  // writeSandboxV2 retries EBUSY on win32
  let sbAttempts = 0
  const sbFile = writeSandboxV2(path.join(dir, 'sb'), 'ses_1', { mode: 'read-only', network: false }, {
    platform: 'win32',
    wait: () => {},
    rename: (from, to) => {
      sbAttempts += 1
      if (sbAttempts === 1) throw Object.assign(new Error('busy'), { code: 'EBUSY' })
      fs.renameSync(from, to)
    },
  })
  assert.equal(sbAttempts, 2)
  assert.ok(fs.existsSync(sbFile))

  // ThreadStore reschedules flush on transient error instead of silently dropping metadata
  const storeDir = tmp()
  let failOnce = true
  const store = new ThreadStore(storeDir, {
    platform: 'win32',
    writeFile: (file, data, mode) => {
      if (failOnce) { failOnce = false; throw Object.assign(new Error('busy'), { code: 'EBUSY' }) }
      writeAtomic(file, data, mode)
    },
  })
  store.update('ses_retry', { cwd: 'C:\\repo', name: 'Keep me' })
  store.flush()
  assert.equal(store.dirty.size, 1, 'dirty entry must remain after transient flush failure')
  assert.ok(store.timer !== null, 'a retry flush timer must be scheduled')
  await new Promise((resolve) => setTimeout(resolve, 180))
  assert.equal(store.dirty.size, 0, 'retry flush must persist dirty metadata')
  assert.equal(JSON.parse(fs.readFileSync(path.join(storeDir, 'threads.json'), 'utf8')).ses_retry.name, 'Keep me')

  // BOM-safe JSON parsing across readJson, parseJsonc, ThreadStore, and storedCredentials
  const bomFile = path.join(dir, 'bom.json')
  fs.writeFileSync(bomFile, '\uFEFF{"anthropic":{"type":"api","key":"sk-ant"}}\n')
  assert.deepEqual(readJson(bomFile, null), { anthropic: { type: 'api', key: 'sk-ant' } })
  assert.deepEqual(parseJsonc('\uFEFF{ "a": 1, /* comment */ }'), { a: 1 })
  assert.deepEqual(storedCredentials(bomFile), { anthropic: 'api' })
  const bomStoreDir = tmp()
  fs.writeFileSync(path.join(bomStoreDir, 'threads.json'), '\uFEFF{"ses_bom":{"name":"BOM Thread"}}')
  assert.equal(new ThreadStore(bomStoreDir).get('ses_bom').name, 'BOM Thread')
})

// ---------------------------------------------------------------- R2:34 (P2)

test('R2:34: acquireFirstStart treats Windows EPERM as lock contention and restores fresh locks via rename fallback when linkSync fails', async () => {
  // 1. EPERM on Windows while another process holds/unlinks lock must wait (retry), NOT proceed unlocked!
  const state1 = tmp()
  const paths1 = v2Paths(state1)
  fs.mkdirSync(paths1.dir, { recursive: true })
  let openCalls = 0
  const fakeFs1 = {
    ...fs,
    openSync: (p, flags, mode) => {
      openCalls += 1
      if (openCalls <= 2) throw Object.assign(new Error('EPERM'), { code: 'EPERM' })
      return fs.openSync(p, flags, mode)
    },
  }
  const release1 = await acquireFirstStart(state1, { platform: 'win32', pollMs: 5, waitMs: 1000, fsImpl: fakeFs1 })
  assert.equal(openCalls, 3, 'must retry on Windows EPERM contention instead of returning unlocked immediately')
  assert.ok(fs.existsSync(paths1.lock), 'lock must actually be acquired after contention clears')
  release1()
  assert.equal(fs.existsSync(paths1.lock), false)

  // 2. Non-NTFS (FAT32/exFAT) where linkSync throws EPERM: stale takeover racing a fresh holder must restore the fresh lock!
  const state2 = tmp()
  const paths2 = v2Paths(state2)
  fs.mkdirSync(paths2.dir, { recursive: true })
  // Initial stale lock (dead PID 999999)
  fs.writeFileSync(paths2.lock, JSON.stringify({ pid: 999999, stamp: 'stale-stamp' }))
  const freshLockPayload = JSON.stringify({ pid: process.pid, stamp: 'fresh-holder-stamp' })
  let takeoverRaced = false
  const fakeFs2 = {
    ...fs,
    renameSync: (from, to) => {
      // Simulate another live bridge replacing the stale lock with a fresh one right before our rename wins
      if (!takeoverRaced && from === paths2.lock) {
        takeoverRaced = true
        fs.writeFileSync(paths2.lock, freshLockPayload)
      }
      fs.renameSync(from, to)
    },
    linkSync: () => { throw Object.assign(new Error('not supported on FAT32'), { code: 'EPERM' }) },
  }
  const logs = []
  const release2 = await acquireFirstStart(state2, {
    platform: 'win32',
    pollMs: 10,
    waitMs: 50,
    alive: (pid) => pid === process.pid,
    log: (line) => logs.push(line),
    fsImpl: fakeFs2,
  })
  release2()
  assert.equal(takeoverRaced, true)
  assert.ok(fs.existsSync(paths2.lock), 'fresh holder lock must NOT be destroyed when linkSync fails on FAT32/exFAT')
  assert.equal(JSON.parse(fs.readFileSync(paths2.lock, 'utf8')).stamp, 'fresh-holder-stamp')
})
