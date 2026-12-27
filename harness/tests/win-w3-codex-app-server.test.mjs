// Focused Windows runtime & security tests for W3 (DeepSeek Harness / codex-app-server & harness/bin/profile.mjs).
// Runs cross-platform with injected `platform: 'win32'` (and verifies macOS preservation under `'darwin'`).
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { readFile } from 'node:fs/promises'
import { unzipSync, strFromU8 } from 'fflate'
import { initializeCapabilities } from '../packages/codex-app-server/src/index.js'
import {
  REMOTE_PATH_REFUSAL,
  SessionGrants,
  acceptsEdit,
  approvalDecision,
  canonicalTarget,
  extraRootsOf,
  preExecuteDecision,
  remotePathArgument,
  withinRoots,
  writesInsideRoots,
} from '../packages/codex-app-server/src/approval.js'
import CodeDesktopFileSystem from '../packages/codex-app-server/src/sandbox-fs.js'
import {
  appToolsServer,
  consumeAppToolsEnv,
  devtoolsServer,
  installAppTools,
  scrubAppToolsEnv,
} from '../packages/codex-app-server/src/app-tools.js'
import {
  installUserCommandEnv,
  normalizeMcpStdioParams,
  sensitiveAppEnvKeys,
  userCommandSpec,
  wrapMcpStdioTransport,
  wrapSubprocessService,
} from '../packages/codex-app-server/src/subprocess-env.js'
import { ThreadStore } from '../packages/codex-app-server/src/store.js'
import { UsageCache } from '../packages/codex-app-server/src/usage.js'
import {
  exportSessionLog,
  sanitizeZipEntryPath,
  streamWindowsSafeSessionLogZip,
} from '../packages/codex-app-server/src/session-log-export.js'
import { latestThreadIn } from '../packages/codex-app-server/src/catalog.js'
import { cwdKey } from '../packages/codex-app-server/src/list.js'
import { canonicalizeLocalSpec, pluginRequest } from '../packages/codex-app-server/src/plugins.js'
import {
  createWorkflowExecutions,
  resolvePrivateSourceFile,
  wrapWorkflowEngineForWindows,
} from '../packages/codex-app-server/src/workflow-execution.js'
import {
  isRemotePathRefused,
  renameRetry,
  renameSyncRetry,
  stripWinExtendedPrefix,
  winPathKey,
} from '../packages/codex-app-server/src/win-fs.js'
import { prepareProfile } from '../bin/profile.mjs'
import { coreSandboxed } from '../../app/electron/core-registry.mjs'
import { clampCoworkRequest } from '../../app/electron/cowork-runtime/approval-policy.mjs'

const mkTmp = (prefix) => fs.mkdtempSync(path.join(os.tmpdir(), prefix))

// ---------------------------------------------------------------------------
// P0 R1:D3-01 & R1:D6-01 — Windows initialize reports sandbox: false so Cowork clamps to Ask
// ---------------------------------------------------------------------------
test('R1:D3-01 / R1:D6-01: initializeCapabilities reports sandbox: false on Windows and triggers Cowork O-41 clamp; macOS unchanged', async () => {
  const winCaps = initializeCapabilities({ platform: 'win32', pluginManage: true, sessionLogExport: true })
  assert.equal(winCaps.sandbox, false)
  assert.equal(winCaps.pluginManage, true)
  assert.equal(winCaps.sessionLogExport, true)

  const winServerInfo = { engine: 'deepseek-harness', capabilities: winCaps }
  assert.equal(coreSandboxed(winServerInfo), false)

  // Cowork Auto turn on Windows DeepSeek core is clamped to Ask mode (approvalPolicy: 'untrusted').
  const autoTurn = {
    threadId: 't1',
    approvalPolicy: 'on-request',
    sandboxPolicy: { type: 'workspaceWrite', writableRoots: ['C:\\ws'], networkAccess: false },
    codeDesktop: { permissionMode: 'auto' },
  }
  const clamped = clampCoworkRequest('turn/start', autoTurn, { sandboxed: coreSandboxed(winServerInfo) })
  assert.equal(clamped, 'auto')
  assert.equal(autoTurn.approvalPolicy, 'untrusted')
  assert.equal(autoTurn.codeDesktop.permissionMode, 'ask')

  // Cowork Bypass turn on Windows DeepSeek core is also clamped to Ask mode.
  const bypassTurn = {
    threadId: 't2',
    approvalPolicy: 'never',
    sandboxPolicy: { type: 'dangerFullAccess' },
    codeDesktop: { permissionMode: 'bypass' },
  }
  assert.equal(clampCoworkRequest('turn/start', bypassTurn, { sandboxed: coreSandboxed(winServerInfo) }), 'bypassPermissions')
  assert.equal(bypassTurn.approvalPolicy, 'untrusted')
  assert.equal(bypassTurn.sandboxPolicy.type, 'workspaceWrite')

  // macOS keeps sandbox undeclared (Seatbelt confines commands), so Cowork Auto is NOT clamped.
  const macCaps = initializeCapabilities({ platform: 'darwin', pluginManage: true })
  assert.equal(Object.hasOwn(macCaps, 'sandbox'), false)
  const macServerInfo = { engine: 'deepseek-harness', capabilities: macCaps }
  assert.equal(coreSandboxed(macServerInfo), null)
  const macAuto = {
    threadId: 't3',
    approvalPolicy: 'on-request',
    sandboxPolicy: { type: 'workspaceWrite', writableRoots: ['/ws'], networkAccess: false },
    codeDesktop: { permissionMode: 'auto' },
  }
  assert.equal(clampCoworkRequest('turn/start', macAuto, { sandboxed: coreSandboxed(macServerInfo) }), null)
  assert.equal(macAuto.approvalPolicy, 'on-request')

  // index.js initialize uses initializeCapabilities with shellPlatform().
  const source = await readFile(new URL('../packages/codex-app-server/src/index.js', import.meta.url), 'utf8')
  const initCase = source.slice(source.indexOf("case 'initialize':"), source.indexOf("case 'model/list':"))
  assert.match(initCase, /capabilities:\s*initializeCapabilities\(\{[\s\S]*platform:\s*shellPlatform\(\)/)
})

// ---------------------------------------------------------------------------
// P1 R1:D3-02 — present (and workflow/editor) UNC/device path guard + CodeDesktopFileSystem defense-in-depth
// ---------------------------------------------------------------------------
test('R1:D3-02: remotePathArgument refuses UNC and device paths in present tool args (plus workflow/editor) on Windows', () => {
  // present tool with UNC / forward-slash UNC / extended UNC / Win32 device paths.
  for (const bad of [
    '\\\\attacker.example\\share\\x.pdf',
    '//attacker.example/share/x.pdf',
    '\\\\?\\UNC\\attacker.example\\share\\x.pdf',
    '\\\\.\\pipe\\secret',
    '\\/attacker.example/share/x',
    ' \\\\attacker.example\\share\\x ',
  ]) {
    assert.equal(
      remotePathArgument({ toolName: 'present', args: { files: [{ path: 'C:\\ws\\ok.pdf' }, { path: bad }] }, cwd: 'C:\\ws', platform: 'win32' }),
      bad,
      `present should refuse ${bad}`,
    )
  }

  // Local and relative paths in present pass cleanly.
  assert.equal(
    remotePathArgument({ toolName: 'present', args: { files: [{ path: 'C:\\ws\\report.pdf' }, { path: 'out\\deck.pptx' }] }, cwd: 'C:\\ws', platform: 'win32' }),
    null,
  )

  // Session opened on a UNC share keeps its own files, but refuses sibling shares and device/extended prefixes.
  assert.equal(
    remotePathArgument({ toolName: 'present', args: { files: [{ path: '\\\\nas\\team\\ws\\report.pdf' }] }, cwd: '\\\\NAS\\team\\ws', platform: 'win32' }),
    null,
  )
  assert.equal(
    remotePathArgument({ toolName: 'present', args: { files: [{ path: '\\\\nas\\team\\other\\secret.pdf' }] }, cwd: '\\\\nas\\team\\ws', platform: 'win32' }),
    '\\\\nas\\team\\other\\secret.pdf',
  )
  assert.equal(
    remotePathArgument({ toolName: 'present', args: { files: [{ path: '\\\\?\\UNC\\nas\\team\\ws\\report.pdf' }] }, cwd: '\\\\nas\\team\\ws', platform: 'win32' }),
    '\\\\?\\UNC\\nas\\team\\ws\\report.pdf',
  )

  // Workflow scriptPath and str_replace_editor path are also covered.
  assert.equal(remotePathArgument({ toolName: 'Workflow', args: { scriptPath: '\\\\evil\\s\\wf.js' }, cwd: 'C:\\ws', platform: 'win32' }), '\\\\evil\\s\\wf.js')
  assert.equal(remotePathArgument({ toolName: 'str_replace_editor', args: { path: '//evil/s/a.txt' }, cwd: 'C:\\ws', platform: 'win32' }), '//evil/s/a.txt')

  // macOS untouched: "//etc/hosts" is just "/etc/hosts" on POSIX.
  assert.equal(remotePathArgument({ toolName: 'present', args: { files: [{ path: '//etc/hosts' }] }, cwd: '/ws', platform: 'darwin' }), null)
  assert.equal(isRemotePathRefused('//etc/hosts', { cwd: '/ws', platform: 'darwin' }), false)
})

test('R1:D3-02: CodeDesktopFileSystem blocks UNC and device paths in resolve/lstat on Windows before touching OS fs', async () => {
  const fsInstance = Object.create(CodeDesktopFileSystem.prototype)
  fsInstance.internals = { platform: 'win32' }
  fsInstance.config = { cwd: 'C:\\ws' }
  fsInstance.ctx = { sandboxPolicy: { resolve: () => ({ mode: 'workspace-write', workspaceRoot: 'C:\\ws' }) } }

  for (const bad of ['\\\\attacker.example\\share\\x', '//attacker.example/share/x', '\\\\.\\pipe\\x', '\\\\?\\UNC\\attacker\\s\\x']) {
    await assert.rejects(() => fsInstance.lstat(bad, { cwd: 'C:\\ws' }), (error) => error.code === 'FS_SANDBOX_DENIED' && error.message === REMOTE_PATH_REFUSAL)
    await assert.rejects(() => fsInstance.resolve(bad, { cwd: 'C:\\ws' }), (error) => error.code === 'FS_SANDBOX_DENIED' && error.message === REMOTE_PATH_REFUSAL)
  }
})

// ---------------------------------------------------------------------------
// P1 R2:08 — Scrub CODE_DESKTOP_DEVTOOLS_MCP_* & CODE_DESKTOP_AGENT_TOOLS_* secrets
// ---------------------------------------------------------------------------
test('R2:08: consumeAppToolsEnv parses configs once and scrubs CDP/agent-tools env vars case-insensitively on Windows', () => {
  const ws = `ws://127.0.0.1:61234/devtools/browser/${'ab'.repeat(32)}`
  const env = {
    PATH: 'C:\\Windows\\System32',
    code_desktop_agent_tools_server: JSON.stringify({ name: 'code_desktop', command: 'C:\\App\\OpenClaude.exe', args: ['tools.mjs'], env: { ELECTRON_RUN_AS_NODE: '1' } }),
    CODE_DESKTOP_AGENT_TOOLS_SOCKET: '\\\\.\\pipe\\cd-tools',
    code_desktop_agent_tools_token: 'master-secret-token',
    CODE_DESKTOP_AGENT_TOOLS_HTTP_URL: 'http://127.0.0.1:9999',
    code_desktop_devtools_mcp_server: JSON.stringify({ name: 'chrome-devtools', command: 'C:\\App\\OpenClaude.exe', args: ['devtools.js', '--wsEndpoint', ws], env: { ELECTRON_RUN_AS_NODE: '1' } }),
    CODE_DESKTOP_DEVTOOLS_MCP_WS: ws,
    CODE_DESKTOP_PROVIDER_KEY_CUSTOM: 'keep-me-for-readAccount',
  }

  // Case-insensitive lookup works on Windows before consumption.
  assert.equal(appToolsServer(env, { platform: 'win32' })?.name, 'code_desktop')
  assert.equal(devtoolsServer(env, { platform: 'win32' })?.args[2], ws)

  const { appTools, devtools } = consumeAppToolsEnv(env, { platform: 'win32' })
  assert.equal(appTools?.name, 'code_desktop')
  assert.equal(appTools?.env.CODE_DESKTOP_AGENT_TOOLS_TOKEN, 'master-secret-token')
  assert.equal(devtools?.name, 'chrome-devtools')
  assert.deepEqual(devtools?.args, ['devtools.js', '--wsEndpoint', ws])

  // All CODE_DESKTOP_DEVTOOLS_MCP_* and CODE_DESKTOP_AGENT_TOOLS_* keys (any casing) are purged from env.
  for (const key of Object.keys(env)) {
    assert.doesNotMatch(key, /^CODE_DESKTOP_(?:DEVTOOLS_MCP_|AGENT_TOOLS_)/i, `key ${key} should have been scrubbed`)
  }
  assert.equal(env.PATH, 'C:\\Windows\\System32')
  assert.equal(env.CODE_DESKTOP_PROVIDER_KEY_CUSTOM, 'keep-me-for-readAccount')

  // installAppTools uses the pre-parsed devtools object even though env no longer holds CODE_DESKTOP_DEVTOOLS_MCP_SERVER.
  const plugins = []
  const fakeCtx = { plugin: (def) => { plugins.push(def.name); return Promise.resolve() } }
  installAppTools(fakeCtx, appTools, { session: 's1', cwd: 'C:\\ws', devtools, env })
  assert.deepEqual(plugins, ['code-desktop-agent-tools', 'code-desktop-devtools-mcp'])

  // scrubAppToolsEnv works standalone on POSIX exact keys too.
  const posixEnv = { CODE_DESKTOP_DEVTOOLS_MCP_SERVER: '{}', CODE_DESKTOP_AGENT_TOOLS_TOKEN: 't', HOME: '/Users/me' }
  scrubAppToolsEnv(posixEnv, { platform: 'darwin' })
  assert.deepEqual(posixEnv, { HOME: '/Users/me' })
})

test('R2:08: subprocess-env tombstones sensitive CODE_DESKTOP_DEVTOOLS_MCP_* / AGENT_TOOLS_* vars even without Electron', () => {
  const env = {
    CODE_DESKTOP_DEVTOOLS_MCP_SERVER: '{"args":["--wsEndpoint","ws://127.0.0.1:1234/devtools/browser/secret"]}',
    code_desktop_devtools_mcp_ws: 'ws://127.0.0.1:1234/devtools/browser/secret',
    CODE_DESKTOP_AGENT_TOOLS_SOCKET: '\\\\.\\pipe\\x',
    NORMAL_VAR: 'ok',
  }
  assert.deepEqual(
    sensitiveAppEnvKeys(env, undefined, 'win32').sort(),
    ['CODE_DESKTOP_AGENT_TOOLS_SOCKET', 'CODE_DESKTOP_DEVTOOLS_MCP_SERVER', 'code_desktop_devtools_mcp_ws'].sort(),
  )

  // Non-Electron Windows Node: still injects subprocess wrapper when sensitive vars are present, without stripping ELECTRON_RUN_AS_NODE.
  const seen = []
  const service = { spawn(spec) { seen.push(spec); return 'ok' } }
  let injected = false
  installUserCommandEnv(
    {
      effect: () => {},
      inject: (deps, fn) => {
        injected = true
        fn({ get: () => service, effect: () => {} })
      },
    },
    { env, versions: {}, platform: 'win32', execPath: 'C:\\Program Files\\nodejs\\node.exe' },
  )
  assert.equal(injected, true)
  service.spawn({ argv: ['pwsh.exe', '-Command', 'dir'], env: { FOO: '1' } })
  assert.equal(Object.hasOwn(seen[0].env, 'CODE_DESKTOP_DEVTOOLS_MCP_SERVER'), true)
  assert.equal(seen[0].env.CODE_DESKTOP_DEVTOOLS_MCP_SERVER, undefined)
  assert.equal(Object.hasOwn(seen[0].env, 'code_desktop_devtools_mcp_ws'), true)
  assert.equal(seen[0].env.code_desktop_devtools_mcp_ws, undefined)
  assert.equal(Object.hasOwn(seen[0].env, 'CODE_DESKTOP_AGENT_TOOLS_SOCKET'), true)
  assert.equal(seen[0].env.CODE_DESKTOP_AGENT_TOOLS_SOCKET, undefined)
  assert.equal(Object.hasOwn(seen[0].env, 'ELECTRON_RUN_AS_NODE'), false)

  // Even spawning execPath itself still tombstones sensitive CDP/agent-tools vars while keeping ELECTRON_RUN_AS_NODE.
  const out = userCommandSpec(
    { argv: ['C:\\App\\OpenClaude.exe', 'runner.js'] },
    { execPath: 'C:\\App\\OpenClaude.exe', platform: 'win32', env },
  )
  assert.equal(Object.hasOwn(out.env, 'ELECTRON_RUN_AS_NODE'), false)
  assert.equal(Object.hasOwn(out.env, 'CODE_DESKTOP_DEVTOOLS_MCP_SERVER'), true)
  assert.equal(out.env.CODE_DESKTOP_DEVTOOLS_MCP_SERVER, undefined)

  // wrapSubprocessService respects explicit env override cleanly.
  const svc2 = { spawn(spec) { return spec } }
  const undo = wrapSubprocessService(svc2, { execPath: 'C:\\App\\OpenClaude.exe', platform: 'win32', env })
  const res = svc2.spawn({ argv: ['pwsh.exe'], env: { CODE_DESKTOP_DEVTOOLS_MCP_SERVER: 'explicit' } })
  assert.equal(res.env.CODE_DESKTOP_DEVTOOLS_MCP_SERVER, 'explicit')
  assert.equal(res.env.code_desktop_devtools_mcp_ws, undefined)
  undo()
})

// ---------------------------------------------------------------------------
// P2 R1:D3-14 — Stdio MCP server env normalization on Windows (ELECTRON_RUN_AS_NODE + Path/PATH)
// ---------------------------------------------------------------------------
test('R1:D3-14: normalizeMcpStdioParams & wrapMcpStdioTransport deduplicate Path/PATH and strip ELECTRON_RUN_AS_NODE on Windows', async () => {
  const execPath = 'C:\\App\\OpenClaude Desktop.exe'

  // Third-party stdio MCP server: Path (inherited) + PATH (user override) collapse to single uppercase PATH,
  // Temp/SystemRoot/ProgramFiles promote to uppercase (matching getDefaultEnvironment), ELECTRON_RUN_AS_NODE dropped,
  // and any leaked CODE_DESKTOP_DEVTOOLS_MCP_* / AGENT_TOOLS_* dropped.
  const userServer = normalizeMcpStdioParams({
    command: 'npx.cmd',
    args: ['-y', '@modelcontextprotocol/server-filesystem'],
    env: {
      Path: 'C:\\Windows\\System32',
      Temp: 'C:\\Temp',
      SystemRoot: 'C:\\Windows',
      ProgramFiles: 'C:\\Program Files',
      ELECTRON_RUN_AS_NODE: '1',
      CODE_DESKTOP_DEVTOOLS_MCP_SERVER: '{"args":["--wsEndpoint","ws://secret"]}',
      CODE_DESKTOP_AGENT_TOOLS_TOKEN: 'master',
      PATH: 'C:\\custom\\bin;C:\\Windows\\System32',
      Foo: 'old',
      FOO: 'new',
    },
  }, { execPath, platform: 'win32', stripRunAsNode: true })

  assert.equal(userServer.env.PATH, 'C:\\custom\\bin;C:\\Windows\\System32')
  assert.equal(Object.hasOwn(userServer.env, 'Path'), false)
  assert.equal(userServer.env.TEMP, 'C:\\Temp')
  assert.equal(Object.hasOwn(userServer.env, 'Temp'), false)
  assert.equal(userServer.env.SYSTEMROOT, 'C:\\Windows')
  assert.equal(userServer.env.PROGRAMFILES, 'C:\\Program Files')
  assert.equal(userServer.env.FOO, 'new')
  assert.equal(Object.hasOwn(userServer.env, 'Foo'), false)
  assert.equal(Object.hasOwn(userServer.env, 'ELECTRON_RUN_AS_NODE'), false)
  assert.equal(Object.hasOwn(userServer.env, 'CODE_DESKTOP_DEVTOOLS_MCP_SERVER'), false)
  assert.equal(Object.hasOwn(userServer.env, 'CODE_DESKTOP_AGENT_TOOLS_TOKEN'), false)

  // OpenClaude Desktop's own code_desktop server (same execPath + CODE_DESKTOP_AGENT_SESSION) keeps ELECTRON_RUN_AS_NODE and its session token.
  const ownServer = normalizeMcpStdioParams({
    command: 'c:/app/openclaude desktop.exe',
    args: ['agent-tools-server.mjs'],
    env: {
      ELECTRON_RUN_AS_NODE: '1',
      CODE_DESKTOP_AGENT_TOOLS_SOCKET: '\\\\.\\pipe\\s',
      CODE_DESKTOP_AGENT_TOOLS_TOKEN: 'session-hmac-token',
      CODE_DESKTOP_AGENT_SESSION: 'thread-1',
      CODE_DESKTOP_DEVTOOLS_MCP_SERVER: '{"leaked":true}',
    },
  }, { execPath, platform: 'win32', stripRunAsNode: true })
  assert.equal(ownServer.env.ELECTRON_RUN_AS_NODE, '1')
  assert.equal(ownServer.env.CODE_DESKTOP_AGENT_TOOLS_TOKEN, 'session-hmac-token')
  assert.equal(Object.hasOwn(ownServer.env, 'CODE_DESKTOP_DEVTOOLS_MCP_SERVER'), false)

  // wrapMcpStdioTransport wraps start() on win32 and restores cleanly on undo(); no-op on darwin.
  const startedWith = []
  class FakeTransport {
    constructor(params) { this._serverParams = params }
    async start() { startedWith.push(this._serverParams) }
  }
  const undo = wrapMcpStdioTransport(FakeTransport, { execPath, platform: 'win32', stripRunAsNode: true })
  const t = new FakeTransport({ command: 'python.exe', env: { Path: 'C:\\a', PATH: 'C:\\b', ELECTRON_RUN_AS_NODE: '1' } })
  await t.start()
  assert.deepEqual(startedWith[0].env, { PATH: 'C:\\b' })
  undo()
  const t2 = new FakeTransport({ command: 'python.exe', env: { Path: 'C:\\a', PATH: 'C:\\b', ELECTRON_RUN_AS_NODE: '1' } })
  await t2.start()
  assert.equal(startedWith[1].env.ELECTRON_RUN_AS_NODE, '1')

  // macOS untouched.
  const macParams = { command: 'python3', env: { PATH: '/usr/bin', ELECTRON_RUN_AS_NODE: '1' } }
  assert.equal(normalizeMcpStdioParams(macParams, { execPath, platform: 'darwin', stripRunAsNode: true }), macParams)
})

// ---------------------------------------------------------------------------
// P2 R1:D3-10 — Case-insensitive, separator-normalized, \\?\-stripped, D:\ drive-root safe approval & fs checks
// ---------------------------------------------------------------------------
test('R1:D3-10: withinRoots, canonicalTarget, extraRootsOf, writesInsideRoots, acceptsEdit handle Windows casing, slashes, \\\\?\\ and D:\\', async () => {
  // stripWinExtendedPrefix & winPathKey
  assert.equal(stripWinExtendedPrefix('\\\\?\\C:\\Users\\Alice\\repo'), 'C:\\Users\\Alice\\repo')
  assert.equal(stripWinExtendedPrefix('\\\\?\\UNC\\srv\\share\\a'), '\\\\srv\\share\\a')
  assert.equal(stripWinExtendedPrefix('\\\\.\\pipe\\x'), '\\\\.\\pipe\\x')
  assert.equal(winPathKey('\\\\?\\C:/Users/Alice/Repo/', { platform: 'win32' }), 'c:\\users\\alice\\repo')
  assert.equal(winPathKey('D:/', { platform: 'win32' }), 'd:\\')

  // withinRoots on Windows
  assert.equal(withinRoots('c:\\Repo\\src\\a.ts', ['C:\\repo'], { platform: 'win32' }), true)
  assert.equal(withinRoots('C:/repo/src/a.ts', ['c:\\Repo\\'], { platform: 'win32' }), true)
  assert.equal(withinRoots('\\\\?\\C:\\Repo\\deep\\file.ts', ['C:\\repo'], { platform: 'win32' }), true)
  assert.equal(withinRoots('\\\\?\\UNC\\srv\\share\\sub\\f.txt', ['\\\\SRV\\Share'], { platform: 'win32' }), true)
  assert.equal(withinRoots('d:\\file.txt', ['D:\\'], { platform: 'win32' }), true)
  assert.equal(withinRoots('D:\\sub\\file.txt', ['d:/'], { platform: 'win32' }), true)
  assert.equal(withinRoots('E:\\file.txt', ['D:\\'], { platform: 'win32' }), false)
  assert.equal(withinRoots('C:\\repo2\\a.ts', ['C:\\repo'], { platform: 'win32' }), false)
  assert.equal(withinRoots('C:\\repo\\..\\secret.txt', ['C:\\repo'], { platform: 'win32' }), false)
  assert.equal(withinRoots('\\\\.\\C:\\repo\\a.ts', ['C:\\repo'], { platform: 'win32' }), false)
  // macOS stays case-sensitive.
  assert.equal(withinRoots('/Repo/a.ts', ['/repo'], { platform: 'darwin' }), false)

  // canonicalTarget strips \\?\ returned by native realpath on win32.
  const winReal = async (p) => `\\\\?\\${p.replaceAll('/', '\\')}`
  assert.equal(await canonicalTarget('c:/Repo/sub/a.txt', winReal, { platform: 'win32' }), 'c:\\Repo\\sub\\a.txt')

  // extraRootsOf deduplicates case-insensitively and excludes cwd regardless of drive/folder casing or slashes.
  const fakeReal = async (p) => {
    if (p.toLowerCase().startsWith('c:\\repo')) return 'C:\\Repo'
    throw Object.assign(new Error('ENOENT'), { code: 'ENOENT' })
  }
  const extra = await extraRootsOf(
    ['C:\\Repo', 'c:/repo/', 'd:/Extra/', 'D:\\extra', '\\\\?\\D:\\Extra'],
    'c:\\repo',
    fakeReal,
    { platform: 'win32' },
  )
  assert.equal(extra.length, 1)
  assert.equal(extra[0].toLowerCase(), 'd:\\extra')

  // writesInsideRoots matches item.changes[0].path case/separator-insensitively against args.file_path.
  const call = {
    item: { type: 'fileChange', changes: [{ path: 'D:\\Extra\\notes.md', kind: { type: 'add' } }] },
    args: { file_path: 'd:/extra/notes.md' },
    cwd: 'C:\\Repo',
  }
  const identityReal = async (p) => p
  assert.equal(await writesInsideRoots(call, ['D:\\extra'], identityReal, { platform: 'win32' }), true)
  assert.equal(await writesInsideRoots(call, ['D:\\'], identityReal, { platform: 'win32' }), true)

  // approvalDecision allows extra-root write escalation on Windows across casing/slash differences.
  const decision = await approvalDecision({
    request: { callId: 'c1', toolName: 'write', reason: 'escalate sandbox to danger-full-access: outside cwd' },
    askedCalls: new Set(),
    permission: { approvalPolicy: 'on-request', sandbox: 'workspace-write', extraRoots: ['D:\\extra'] },
    item: call.item,
    args: call.args,
    cwd: 'c:/repo',
    grants: new SessionGrants(),
    platform: 'win32',
  }, identityReal)
  assert.deepEqual(decision, { kind: 'allow', origin: 'escalation', via: 'extra-root' })

  // acceptsEdit & preExecuteDecision auto-accept workspace/extra-root edits on Windows across casing/slash/drive-root.
  const acceptPerm = { approvalPolicy: 'untrusted', sandbox: 'workspace-write', mode: 'acceptEdits', extraRoots: ['D:\\'] }
  assert.equal(await acceptsEdit({ permission: acceptPerm, toolName: 'edit', args: { file_path: 'c:/REPO/src/index.js' }, cwd: 'C:\\repo', platform: 'win32' }, identityReal), true)
  assert.equal(await acceptsEdit({ permission: acceptPerm, toolName: 'write', args: { file_path: 'd:\\out.txt' }, cwd: 'C:\\repo', platform: 'win32' }, identityReal), true)
  assert.equal(await preExecuteDecision({ permission: acceptPerm, toolName: 'edit', args: { file_path: 'C:/Repo/a.ts' }, cwd: 'c:\\repo', platform: 'win32' }, identityReal), 'next')
})

// ---------------------------------------------------------------------------
// P1/P2 R1:D3-12 & R2:33 — Windows transient EPERM/EBUSY/EACCES rename retries + cleanup
// ---------------------------------------------------------------------------
test('R1:D3-12 / R2:33: renameSyncRetry & renameRetry retry transient Windows locks and never retry on macOS or ENOENT', async () => {
  const slept = []
  let calls = 0
  renameSyncRetry('a.tmp', 'a.json', {
    platform: 'win32',
    wait: (ms) => slept.push(ms),
    delays: [5, 10, 20],
    rename: () => {
      calls += 1
      if (calls === 1) throw Object.assign(new Error('locked'), { code: 'EPERM' })
      if (calls === 2) throw Object.assign(new Error('busy'), { code: 'EBUSY' })
    },
  })
  assert.equal(calls, 3)
  assert.deepEqual(slept, [5, 10])

  // Non-win32 fails immediately with zero retries.
  let macCalls = 0
  assert.throws(() => renameSyncRetry('a.tmp', 'a.json', {
    platform: 'darwin',
    wait: () => assert.fail('must not wait on darwin'),
    rename: () => { macCalls += 1; throw Object.assign(new Error('perm'), { code: 'EPERM' }) },
  }), { code: 'EPERM' })
  assert.equal(macCalls, 1)

  // Non-transient ENOENT fails immediately even on win32.
  let enoentCalls = 0
  assert.throws(() => renameSyncRetry('a.tmp', 'a.json', {
    platform: 'win32',
    wait: () => assert.fail('must not wait on ENOENT'),
    rename: () => { enoentCalls += 1; throw Object.assign(new Error('missing'), { code: 'ENOENT' }) },
  }), { code: 'ENOENT' })
  assert.equal(enoentCalls, 1)

  // Async renameRetry retries EACCES on win32.
  const asyncWaits = []
  let asyncCalls = 0
  await renameRetry('a.tmp', 'a.zip', {
    platform: 'win32',
    wait: async (ms) => { asyncWaits.push(ms) },
    delays: [5, 10],
    rename: async () => {
      asyncCalls += 1
      if (asyncCalls === 1) throw Object.assign(new Error('denied'), { code: 'EACCES' })
    },
  })
  assert.equal(asyncCalls, 2)
  assert.deepEqual(asyncWaits, [5])
})

test('R1:D3-12 / R2:33: ThreadStore, UsageCache and prepareProfile survive transient Windows EPERM/EBUSY and clean up temp files on fatal error', () => {
  const root = mkTmp('cd-w3-retry-')
  try {
    // 1. ThreadStore recovers from transient EPERM and cleans up temp on persistent error.
    let storeAttempts = 0
    const store = new ThreadStore(path.join(root, 'store'), {
      renameOptions: {
        platform: 'win32',
        wait: () => {},
        delays: [1, 1],
        rename: (from, to) => {
          storeAttempts += 1
          if (storeAttempts === 1) throw Object.assign(new Error('busy'), { code: 'EBUSY' })
          fs.renameSync(from, to)
        },
      },
    })
    store.update('t1', { workflowAgent: true })
    assert.equal(storeAttempts, 2)
    assert.equal(new ThreadStore(path.join(root, 'store')).get('t1').workflowAgent, true)

    const failingStore = new ThreadStore(path.join(root, 'store-fail'), {
      renameOptions: {
        platform: 'win32',
        wait: () => {},
        delays: [1],
        rename: () => { throw Object.assign(new Error('stuck'), { code: 'EPERM' }) },
      },
    })
    failingStore.update('t2', { name: 'lost' })
    const leftoverStore = fs.readdirSync(path.join(root, 'store-fail')).filter((f) => f.endsWith('.tmp'))
    assert.deepEqual(leftoverStore, [], 'failed ThreadStore flush cleans up its .tmp file')

    // 2. UsageCache recovers from transient EPERM and cleans up temp on fatal failure.
    let usageAttempts = 0
    const cache = new UsageCache(path.join(root, 'usage'), {
      renameOptions: {
        platform: 'win32',
        wait: () => {},
        delays: [1, 1],
        rename: (from, to) => {
          usageAttempts += 1
          if (usageAttempts === 1) throw Object.assign(new Error('perm'), { code: 'EPERM' })
          fs.renameSync(from, to)
        },
      },
    })
    cache.set('s1', 'rev1', { days: {}, turns: 0, longestTurnMs: 0, stats: { days: {}, models: {}, hours: Array(24).fill(0), firstPromptAt: null } })
    cache.flush()
    assert.equal(usageAttempts, 2)
    assert.equal(fs.existsSync(path.join(root, 'usage', 'usage-cache.json')), true)

    const failCache = new UsageCache(path.join(root, 'usage-fail'), {
      renameOptions: {
        platform: 'win32',
        wait: () => {},
        delays: [1],
        rename: () => { throw Object.assign(new Error('stuck'), { code: 'EPERM' }) },
      },
    })
    failCache.set('s1', 'rev1', { days: {}, turns: 0, longestTurnMs: 0 })
    failCache.flush()
    const leftoverUsage = fs.readdirSync(path.join(root, 'usage-fail')).filter((f) => f.endsWith('.tmp'))
    assert.deepEqual(leftoverUsage, [], 'failed UsageCache flush cleans up its .tmp file')

    // 3. prepareProfile retries transient EPERM on manifest repair and cleans up on fatal error.
    const template = path.join(root, 'template')
    const profileDir = path.join(root, 'profile')
    fs.mkdirSync(template)
    fs.writeFileSync(path.join(template, 'package.json'), JSON.stringify({ name: 't', private: true, dsh: { profile: { bundles: ['base', 'core'] } } }))
    fs.writeFileSync(path.join(template, 'cordis.yml'), '[]\n')
    fs.writeFileSync(path.join(template, 'cordis.patch.yml'), '[]\n')
    prepareProfile(profileDir, template)
    // Remove 'base' to force manifest repair on next prepareProfile call.
    fs.writeFileSync(path.join(profileDir, 'package.json'), JSON.stringify({ name: 't', private: true, dsh: { profile: { bundles: ['core'] } } }))
    let profileAttempts = 0
    prepareProfile(profileDir, template, {
      platform: 'win32',
      wait: () => {},
      delays: [1, 1],
      rename: (from, to) => {
        profileAttempts += 1
        if (profileAttempts === 1) throw Object.assign(new Error('locked'), { code: 'EPERM' })
        fs.renameSync(from, to)
      },
    })
    assert.equal(profileAttempts, 2)
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(profileDir, 'package.json'), 'utf8')).dsh.profile.bundles, ['base', 'core'])

    // Fatal rename error in prepareProfile still deletes its temp file before rethrowing.
    fs.writeFileSync(path.join(profileDir, 'package.json'), JSON.stringify({ name: 't', private: true, dsh: { profile: { bundles: ['core'] } } }))
    assert.throws(() => prepareProfile(profileDir, template, {
      platform: 'win32',
      wait: () => {},
      delays: [1],
      rename: () => { throw Object.assign(new Error('locked'), { code: 'EPERM' }) },
    }), { code: 'EPERM' })
    assert.deepEqual(fs.readdirSync(profileDir).filter((f) => f.endsWith('.tmp')), [])
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

// ---------------------------------------------------------------------------
// P2 R1:D3-15 — Windows case/separator-insensitive cwd matching in catalog & index
// ---------------------------------------------------------------------------
test('R1:D3-15: latestThreadIn, cwdKey and systemPrompt/preview match Windows cwds across drive/folder casing, slashes and \\\\?\\', async () => {
  assert.equal(cwdKey('\\\\?\\C:/Users/Alice/Repo/', 'win32'), 'c:\\users\\alice\\repo')
  assert.equal(cwdKey('c:\\users\\alice\\repo', 'win32'), 'c:\\users\\alice\\repo')

  const threads = [
    { id: 'older', cwd: 'c:/Users/Alice/Repo/', lastActivityMs: 10, permission: { sandbox: 'workspace-write' } },
    { id: 'newer', cwd: 'C:\\users\\alice\\repo', lastActivityMs: 25, permission: { sandbox: 'read-only' } },
    { id: 'closing', cwd: 'C:\\Users\\Alice\\Repo', lastActivityMs: 99, closing: Promise.resolve(), permission: { sandbox: 'danger-full-access' } },
    { id: 'other', cwd: 'C:\\Users\\Alice\\Other', lastActivityMs: 50 },
  ]
  assert.equal(latestThreadIn(threads, ['C:\\Users\\Alice\\Repo'], { platform: 'win32' })?.id, 'newer')
  assert.equal(latestThreadIn(threads, ['\\\\?\\c:\\USERS\\ALICE\\REPO\\'], { platform: 'win32' })?.id, 'newer')
  // macOS stays exact case-sensitive.
  assert.equal(latestThreadIn([{ id: 'm1', cwd: '/Users/Alice/Repo', lastActivityMs: 1 }], ['/users/alice/repo'], { platform: 'darwin' }), undefined)

  // Verify index.js wires cwdKey into systemPrompt/preview and shellPlatform into configPermission.
  const source = await readFile(new URL('../packages/codex-app-server/src/index.js', import.meta.url), 'utf8')
  const configPerm = source.slice(source.indexOf('async function configPermission'), source.indexOf('async function reloadMcpServers'))
  assert.match(configPerm, /latestThreadIn\(threads\.values\(\),\s*\[cwd,\s*resolved\],\s*\{\s*platform:\s*shellPlatform\(\)\s*\}\)/)
  const previewCase = source.slice(source.indexOf("case 'codeDesktop/systemPrompt/preview':"), source.indexOf("case 'codeDesktop/sideQuestion':"))
  assert.match(previewCase, /cwdKey\(candidate\.cwd,\s*platform\)/)
})

// ---------------------------------------------------------------------------
// P2 R3:06 — Windows-safe session log ZIP entry paths + renameRetry
// ---------------------------------------------------------------------------
test('R3:06: sanitizeZipEntryPath and exportSessionLog strip sha256: colons and illegal Windows chars on Windows', async () => {
  const hex = 'a'.repeat(64)
  assert.equal(sanitizeZipEntryPath(`media/sha256:${hex}.png`), `media/${hex}.png`)
  assert.equal(sanitizeZipEntryPath('files/ab/ab12/report:v1<final>?.pdf'), 'files/ab/ab12/report_v1_final__.pdf')
  assert.equal(sanitizeZipEntryPath('files/ab/ab12/CON.txt'), 'files/ab/ab12/_CON.txt')
  assert.equal(sanitizeZipEntryPath('files/ab/ab12/nul. '), 'files/ab/ab12/_nul')
  assert.equal(sanitizeZipEntryPath('session.v4.jsonl'), 'session.v4.jsonl')

  // Case-insensitive collision avoidance within one ZIP archive.
  const seen = new Set()
  assert.equal(sanitizeZipEntryPath('files/aa/digest/a:b.txt', seen), 'files/aa/digest/a_b.txt')
  assert.equal(sanitizeZipEntryPath('files/aa/digest/A?b.txt', seen), 'files/aa/digest/a_b_2.txt'.replace('a_b', 'A_b'))

  // End-to-end exportSessionLog on win32 produces a valid unzippable ZIP with zero colons or reserved names AND retries rename.
  const root = mkTmp('cd-w3-zip-')
  try {
    const target = path.join(root, 'export.zip')
    fs.writeFileSync(target, 'old-zip')
    const fakeModule = {
      DEFAULT_SESSION_LOG_COMPRESSION_LEVEL: 6,
      sessionLogExportDeps: () => ({ sessionQuery: {}, sessionPersistence: {}, attachments: {}, sessions: {} }),
      flushLiveSessionLog: async () => {},
      readSessionLogText: async () => '{"type":"session","id":"s1"}\n',
      sessionLogZipFilename: (id) => `dsh-session-${id}.zip`,
      async *sessionLogZipEntries() {
        yield { path: 'session.v4.jsonl', content: '{"type":"session","id":"s1"}\n' }
        yield { path: `media/sha256:${hex}.png`, data: new Uint8Array([137, 80, 78, 71]) }
        yield {
          path: `files/aa/${hex}/CON.txt`,
          chunks: (async function* () { yield new TextEncoder().encode('hello con') })(),
        }
        yield {
          path: `files/aa/${hex}/report:bad?.txt`,
          chunks: (async function* () { yield new TextEncoder().encode('hello file') })(),
        }
      },
      streamSessionLogZip: () => assert.fail('win32 path should stream sanitized entries via sessionLogZipEntries'),
    }
    const fakeCtx = { get: () => ({}) }
    let renameCalls = 0
    const result = await exportSessionLog(fakeCtx, 's1', target, {
      platform: 'win32',
      exporterModule: fakeModule,
      renameOptions: {
        wait: async () => {},
        delays: [1, 1],
        rename: async (from, to) => {
          renameCalls += 1
          if (renameCalls === 1) throw Object.assign(new Error('av lock'), { code: 'EBUSY' })
          await fs.promises.rename(from, to)
        },
      },
    })
    assert.equal(renameCalls, 2)
    assert.equal(result.path, target)
    assert.ok(result.bytes > 0)

    const entries = unzipSync(fs.readFileSync(target))
    const names = Object.keys(entries).sort()
    assert.deepEqual(names, [
      `files/aa/${hex}/_CON.txt`,
      `files/aa/${hex}/report_bad_.txt`,
      `media/${hex}.png`,
      'session.v4.jsonl',
    ])
    for (const name of names) assert.doesNotMatch(name, /[<>:"\\|?*]/, `ZIP entry must be Windows-safe: ${name}`)
    assert.equal(strFromU8(entries['session.v4.jsonl']), '{"type":"session","id":"s1"}\n')
    assert.deepEqual([...entries[`media/${hex}.png`]], [137, 80, 78, 71])
    assert.equal(strFromU8(entries[`files/aa/${hex}/_CON.txt`]), 'hello con')
    assert.equal(strFromU8(entries[`files/aa/${hex}/report_bad_.txt`]), 'hello file')

    // Standalone streamWindowsSafeSessionLogZip sanity check.
    const stream = streamWindowsSafeSessionLogZip((async function* () {
      yield { path: `media/sha256:${hex}.jpg`, data: new Uint8Array([1, 2, 3]) }
    })())
    const chunks = []
    for await (const chunk of stream) chunks.push(chunk)
    const standalone = unzipSync(Buffer.concat(chunks))
    assert.deepEqual(Object.keys(standalone), [`media/${hex}.jpg`])
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

// ---------------------------------------------------------------------------
// P2 R2:17 — dsh-workflow-ptc privateSourceFile Windows patch in workflow-execution.js
// ---------------------------------------------------------------------------
test('R2:17: resolvePrivateSourceFile & wrapWorkflowEngineForWindows resolve Windows private workflow scripts for sessionMirror', async () => {
  const journalSessionDir = 'C:\\Users\\Alice\\.dsh\\workflow-journals\\deadbeef'
  const engine = {
    sourceDirectories: () => [journalSessionDir],
    ctx: {
      get: (service) => (service === 'fs' ? { processPathFromHostPath: (host) => host } : undefined),
    },
    privateSourceFile() {
      // Upstream buggy behavior on Windows always returns undefined.
      return undefined
    },
  }
  const parent = { session: { id: 'sess-1', header: { cwd: 'C:\\Users\\Alice\\repo' } } }

  // Direct helper: matches Windows backslash, forward-slash, lowercase drive, and \\?\ extended spellings.
  assert.equal(
    resolvePrivateSourceFile(engine, parent, 'wf_1', `${journalSessionDir}\\wf_1\\my.js`, { platform: 'win32' }),
    'my.js',
  )
  assert.equal(
    resolvePrivateSourceFile(engine, parent, 'wf_1', 'c:/users/alice/.dsh/workflow-journals/deadbeef/wf_1/my.js', { platform: 'win32' }),
    'my.js',
  )
  // Non-private workspace script returns undefined (should not be mirrored).
  assert.equal(
    resolvePrivateSourceFile(engine, parent, 'wf_1', 'C:\\Users\\Alice\\repo\\scripts\\deploy.js', { platform: 'win32' }),
    undefined,
  )

  // wrapWorkflowEngineForWindows patches on win32 and restores cleanly; no-op on darwin.
  const macUndo = wrapWorkflowEngineForWindows(engine, { platform: 'darwin' })
  assert.equal(engine.privateSourceFile(parent, 'wf_1', `${journalSessionDir}\\wf_1\\my.js`), undefined)
  macUndo()

  const execs = createWorkflowExecutions({
    inject: (deps, fn) => { if (deps.includes('workflowEngine')) fn({ get: () => engine }) },
    get: (name) => (name === 'workflowEngine' ? engine : undefined),
  }, () => {}, { platform: 'win32' })
  assert.equal(engine.privateSourceFile(parent, 'wf_1', `${journalSessionDir}\\wf_1\\my.js`), 'my.js')
  assert.equal(engine.privateSourceFile(parent, 'wf_1', 'C:\\Users\\Alice\\other.js'), undefined)
  await execs.dispose()
  assert.equal(engine.privateSourceFile(parent, 'wf_1', `${journalSessionDir}\\wf_1\\my.js`), undefined)
})

// ---------------------------------------------------------------------------
// P2 R3:07 — Windows local plugin install spec canonicalization in plugins.js
// ---------------------------------------------------------------------------
test('R3:07: canonicalizeLocalSpec & pluginRequest canonicalize Windows local plugin paths before pnpm install', async () => {
  const fakeReal = (p) => {
    if (p.toLowerCase().includes('progra~1')) return 'C:\\Program Files\\MyPlugin'
    if (p.toLowerCase().includes('myplugin')) return '\\\\?\\C:\\Dev\\MyPlugin'
    throw Object.assign(new Error('ENOENT'), { code: 'ENOENT' })
  }

  // Bare, link:, file:, and 8.3 short paths are canonicalized to NTFS spelling without \\?\.
  assert.equal(canonicalizeLocalSpec('c:\\dev\\myplugin', { platform: 'win32', realpath: fakeReal }), 'C:\\Dev\\MyPlugin')
  assert.equal(canonicalizeLocalSpec('link:c:/dev/myplugin', { platform: 'win32', realpath: fakeReal }), 'link:C:\\Dev\\MyPlugin')
  assert.equal(canonicalizeLocalSpec('file:C:\\PROGRA~1\\myplugin', { platform: 'win32', realpath: fakeReal }), 'file:C:\\Program Files\\MyPlugin')
  // Missing path falls back to normalized path with uppercase drive letter.
  assert.equal(canonicalizeLocalSpec('d:/missing/plugin', { platform: 'win32', realpath: fakeReal }), 'D:\\missing\\plugin')

  // Registry specs, git URLs, HTTP tarballs, file:// URLs, and UNC paths are untouched (and UNC never calls realpath!).
  let realpathCalledOnUnc = false
  const guardReal = (p) => { realpathCalledOnUnc = true; return p }
  assert.equal(canonicalizeLocalSpec('\\\\attacker\\share\\plugin', { platform: 'win32', realpath: guardReal }), '\\\\attacker\\share\\plugin')
  assert.equal(realpathCalledOnUnc, false)
  for (const spec of ['dsh-plugin-x', '@scope/pkg@1.0.0', 'https://example.com/p.tgz', 'github:org/repo', 'file:///C:/dev/p']) {
    assert.equal(canonicalizeLocalSpec(spec, { platform: 'win32', realpath: guardReal }), spec)
  }

  // pluginRequest forwards canonicalized spec on win32; macOS leaves paths unchanged.
  const calls = []
  const manager = {
    inspect: async (spec) => { calls.push(['inspect', spec]); return { ok: true } },
    installBundle: async (spec) => { calls.push(['install', spec]); return { changed: true } },
  }
  await pluginRequest('codeDesktop/plugin/inspect', { spec: 'c:\\dev\\myplugin' }, manager, { platform: 'win32', realpath: fakeReal })
  await pluginRequest('codeDesktop/plugin/install', { spec: 'link:c:/dev/myplugin' }, manager, { platform: 'win32', realpath: fakeReal })
  await pluginRequest('codeDesktop/plugin/install', { spec: '/abs/plugin' }, manager, { platform: 'darwin', realpath: guardReal })
  assert.deepEqual(calls, [
    ['inspect', 'C:\\Dev\\MyPlugin'],
    ['install', 'link:C:\\Dev\\MyPlugin'],
    ['install', '/abs/plugin'],
  ])
})
