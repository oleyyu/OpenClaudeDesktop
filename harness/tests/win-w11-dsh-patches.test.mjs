import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { EventEmitter } from 'node:events'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { createRequire } from 'node:module'
import {
  DSH_WIN_PATCH_TARGETS,
  WIN_PWSH_ENCODING_PREAMBLE,
  WIN_PWSH_EXIT_EPILOGUE,
  installWinDshModuleHooks,
  installWinDshRuntimePatches,
  killTreeWinAsync,
  patchStagedHarnessNodeModules,
  transformDshModuleSource,
  wrapMcpStdioTransportClose,
  wrapPwshExecutorForWindows,
} from '../packages/codex-app-server/src/win-dsh-patches.js'

const HARNESS_ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..')
const NODE_MODULES = path.join(HARNESS_ROOT, 'node_modules')
const VENDOR_DIR = path.join(HARNESS_ROOT, 'vendor-packages')

function withPlatform(targetPlatform, fn) {
  const desc = Object.getOwnPropertyDescriptor(process, 'platform')
  Object.defineProperty(process, 'platform', { value: targetPlatform, configurable: true })
  try {
    const res = fn()
    if (res && typeof res.then === 'function') {
      return res.finally(() => Object.defineProperty(process, 'platform', desc))
    }
    Object.defineProperty(process, 'platform', desc)
    return res
  } catch (error) {
    Object.defineProperty(process, 'platform', desc)
    throw error
  }
}

function makeTempDir(prefix = 'win-w11-dsh-') {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix))
}

function checkModuleSyntax(source, filename = 'patched.mjs') {
  const dir = makeTempDir('win-w11-syntax-')
  const file = path.join(dir, filename)
  try {
    fs.writeFileSync(file, source, 'utf8')
    execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' })
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
}

function extractTarballFile(tgzName, innerPath) {
  return execFileSync('tar', ['-xOzf', path.join(VENDOR_DIR, tgzName), innerPath], {
    encoding: 'utf8',
  })
}

function resolveRealTargetFiles() {
  const files = []
  for (const target of DSH_WIN_PATCH_TARGETS) {
    if (target.relPath) {
      files.push({ target, relPath: target.relPath, fullPath: path.join(NODE_MODULES, target.relPath) })
    } else if (target.relDir && target.filePattern) {
      const dir = path.join(NODE_MODULES, target.relDir)
      const matches = fs.readdirSync(dir).filter((name) => target.filePattern.test(name)).sort()
      assert.ok(matches.length > 0, `expected files matching ${target.filePattern} in ${dir}`)
      for (const name of matches) {
        files.push({ target, relPath: `${target.relDir}/${name}`, fullPath: path.join(dir, name) })
      }
    }
  }
  return files
}

// ---------------------------------------------------------------------------
// 1. Strict macOS/Linux NO-OP invariants
// ---------------------------------------------------------------------------
test('macOS/Linux no-op: module hooks and runtime patches do nothing when platform !== win32', () => {
  let registerCalled = false
  const hook = installWinDshModuleHooks({
    platform: 'darwin',
    register() {
      registerCalled = true
      return { deregister() {} }
    },
  })
  assert.equal(hook.installed, false)
  assert.equal(registerCalled, false)
  hook.deregister()

  class FakeTransport {
    async close() { return 'orig' }
  }
  const origClose = FakeTransport.prototype.close
  const undoClose = wrapMcpStdioTransportClose(FakeTransport, { platform: 'darwin' })
  assert.equal(FakeTransport.prototype.close, origClose)
  undoClose()

  const fakeExecutor = { pwshPath: 'pwsh', argv: (s) => [s.command] }
  const origArgv = fakeExecutor.argv
  const undoPwsh = wrapPwshExecutorForWindows(fakeExecutor, { platform: 'linux' })
  assert.equal(fakeExecutor.argv, origArgv)
  undoPwsh()

  let injected = false
  const undoRuntime = installWinDshRuntimePatches(
    { inject() { injected = true } },
    { platform: 'darwin', TransportClass: FakeTransport },
  )
  assert.equal(injected, false)
  assert.equal(FakeTransport.prototype.close, origClose)
  undoRuntime()
})

// ---------------------------------------------------------------------------
// 2. Real node_modules + vendor-packages tarballs: anchor match, syntax check, idempotency
// ---------------------------------------------------------------------------
test('all 13 real vendored modules in harness/node_modules patch cleanly, pass node --check, and are idempotent', () => {
  const realFiles = resolveRealTargetFiles()
  assert.equal(realFiles.length, 13)
  for (const { target, relPath, fullPath } of realFiles) {
    const original = fs.readFileSync(fullPath, 'utf8')
    const first = transformDshModuleSource(pathToFileURL(fullPath).href, original)
    assert.equal(first.id, target.id, `id mismatch for ${relPath}`)
    assert.equal(first.patched, true, `expected ${relPath} to be patched`)
    assert.notEqual(first.source, original, `expected source change for ${relPath}`)
    checkModuleSyntax(first.source, `${target.id}.mjs`)

    // Idempotency: second pass is a strict no-op with identical bytes.
    const second = transformDshModuleSource(fullPath, first.source)
    assert.equal(second.id, target.id)
    assert.equal(second.patched, false)
    assert.equal(second.alreadyPatched, true)
    assert.equal(second.source, first.source)
  }
})

test('all vendor-packages/*.tgz variants (including newer 7ecf061b5148 subagent-spawn) patch cleanly and pass syntax check', () => {
  const tarballChecks = [
    ['deepseek-ai-dsh-claude-code-config-0.2.0-rc.2-1fe552270e2c.tgz', '@deepseek-ai/dsh-claude-code-config/lib/index.js'],
    ['deepseek-ai-dsh-fs-local-0.2.0-rc.2-654b9c379602.tgz', '@deepseek-ai/dsh-fs-local/lib/index.js'],
    ['deepseek-ai-dsh-fs-local-0.2.0-rc.2-203e578d9440.tgz', '@deepseek-ai/dsh-fs-local/lib/index.js'],
    ['deepseek-ai-dsh-subagent-spawn-in-process-0.2.0-rc.2-401e8bca3e16.tgz', '@deepseek-ai/dsh-subagent-spawn-in-process/lib/index.js'],
    ['deepseek-ai-dsh-subagent-spawn-in-process-0.2.0-rc.2-7ecf061b5148.tgz', '@deepseek-ai/dsh-subagent-spawn-in-process/lib/index.js'],
  ]
  for (const [tgz, relPath] of tarballChecks) {
    const original = extractTarballFile(tgz, 'package/lib/index.js')
    const first = transformDshModuleSource(`/staged/node_modules/${relPath}`, original)
    assert.equal(first.patched, true, `expected ${tgz} to patch cleanly`)
    checkModuleSyntax(first.source, `${tgz}.mjs`)
    const second = transformDshModuleSource(`/staged/node_modules/${relPath}`, first.source)
    assert.equal(second.patched, false)
    assert.equal(second.alreadyPatched, true)
    assert.equal(second.source, first.source)
  }
})

test('patchStagedHarnessNodeModules patches all 13 staged files idempotently with zero errors', () => {
  const stageDir = makeTempDir('win-w11-stage-')
  try {
    const realFiles = resolveRealTargetFiles()
    for (const { relPath, fullPath } of realFiles) {
      const dest = path.join(stageDir, relPath)
      fs.mkdirSync(path.dirname(dest), { recursive: true })
      fs.copyFileSync(fullPath, dest)
    }
    const run1 = patchStagedHarnessNodeModules(stageDir)
    assert.deepEqual(run1.errors, [])
    assert.deepEqual(run1.missing, [])
    assert.equal(run1.patched.length, 13)
    assert.equal(run1.alreadyPatched.length, 0)

    const run2 = patchStagedHarnessNodeModules(stageDir)
    assert.deepEqual(run2.errors, [])
    assert.deepEqual(run2.missing, [])
    assert.equal(run2.patched.length, 0)
    assert.equal(run2.alreadyPatched.length, 13)
  } finally {
    fs.rmSync(stageDir, { recursive: true, force: true })
  }
})

// ---------------------------------------------------------------------------
// 3. R2:02 & R2:18 — dsh-pwsh-local & dsh-subprocess-local runner.js
// ---------------------------------------------------------------------------
test('R2:02 & R2:18: patched dsh-pwsh-local preserves $LASTEXITCODE, sets InputEncoding + PS5.1 UTF-8, uses temp -File past 30k chars, and cleans up', async () => {
  const dir = makeTempDir('win-w11-pwsh-')
  try {
    const srcPath = path.join(NODE_MODULES, '@deepseek-ai/dsh-pwsh-local/lib/index.js')
    const patched = transformDshModuleSource(srcPath, fs.readFileSync(srcPath, 'utf8')).source
    // Rewrite bare @deepseek-ai imports to stub-free minimal harness paths by writing inside a temp dir with node_modules symlink?
    // Even simpler: copy inside a temp dir with symlink to harness/node_modules so ESM resolves workspace deps cleanly!
    fs.symlinkSync(NODE_MODULES, path.join(dir, 'node_modules'))
    const modFile = path.join(dir, 'pwsh-local.mjs')
    fs.writeFileSync(modFile, patched, 'utf8')

    // Load under simulated win32 so ENCODING_PREAMBLE evaluates its win32 branch.
    const mod = await withPlatform('win32', () => import(`${pathToFileURL(modFile).href}?win=1`))
    assert.ok(mod.ENCODING_PREAMBLE.includes('[Console]::InputEncoding = [System.Text.UTF8Encoding]::new($false)'))
    assert.ok(mod.ENCODING_PREAMBLE.includes("$PSDefaultParameterValues['*:Encoding'] = 'utf8'"))
    assert.ok(mod.ENCODING_PREAMBLE.includes('$global:LASTEXITCODE = 0'))

    const spawnedArgvs = []
    let finishSpawn
    const { Context } = await import('@deepseek-ai/cordis')
    const fakeCtx = new Context()
    fakeCtx.provide('subprocess', {
      spawn(spawnSpec) {
        spawnedArgvs.push(spawnSpec.argv)
        const done = new Promise((resolve) => { finishSpawn = resolve })
        const reader = { readFrom: () => ({ text: '', lossy: false, nextOffset: 0 }) }
        return { collected: { stdout: reader, stderr: reader }, done, terminate() {} }
      },
    })
    const mkVolatile = (v) => ({ get: () => v })
    const config = {
      cwd: mkVolatile('C:\\repo'),
      timeoutMs: mkVolatile(60000),
      maxTimeoutMs: mkVolatile(120000),
      maxOutputBytes: mkVolatile(64000),
      maxSpillBytes: mkVolatile(1024 * 1024),
      graceMs: mkVolatile(3000),
      pwshPath: mkVolatile('C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe'),
    }
    const exec = new mod.PwshLocalExecutor(fakeCtx, config)

    // Short command on win32: inline -Command with exit-code epilogue after newline (safe with trailing # comment).
    const shortSpec = { command: 'node .claude/hooks/block.js # guard', workdir: 'C:\\repo', timeoutMs: 5000, onExpiry: 'kill', stdoutMaxBytes: 64000 }
    const shortArgv = withPlatform('win32', () => exec.argv(shortSpec))
    assert.equal(shortArgv[4], '-Command')
    assert.ok(shortArgv[5].includes('node .claude/hooks/block.js # guard\nif (-not $?)'))
    assert.ok(shortArgv[5].includes('exit $LASTEXITCODE'))

    // Long command approaching Win32 32,767-char limit: switches to UTF-8 BOM temp .ps1 with -ExecutionPolicy Bypass -File and cleans up on completion.
    const longCmd = `Write-Output "${'x'.repeat(31000)}"`
    const longSpec = { command: longCmd, workdir: 'C:\\repo', timeoutMs: 5000, onExpiry: 'kill', stdoutMaxBytes: 64000 }
    const proc = await withPlatform('win32', () => exec.execute(longSpec))
    assert.equal(spawnedArgvs.length, 1)
    const longArgv = spawnedArgvs[0]
    assert.deepEqual(longArgv.slice(1, 7), ['-NoLogo', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File'])
    const tempScriptPath = longArgv[7]
    assert.ok(tempScriptPath.endsWith('.ps1'))
    assert.equal(fs.existsSync(tempScriptPath), true, 'temp .ps1 should exist while running')
    const rawBytes = fs.readFileSync(tempScriptPath)
    // Verify UTF-8 BOM (EF BB BF) for PowerShell 5.1 UTF-8 decoding
    assert.deepEqual([...rawBytes.subarray(0, 3)], [0xef, 0xbb, 0xbf])
    const scriptText = rawBytes.toString('utf8')
    assert.ok(scriptText.includes(longCmd))
    assert.ok(scriptText.includes('exit $LASTEXITCODE'))

    // Finish child -> temp .ps1 MUST be cleaned up!
    finishSpawn({ exitCode: 2, signal: null })
    const res = await proc.result()
    assert.equal(res.exitCode, 2)
    assert.equal(fs.existsSync(tempScriptPath), false, 'temp .ps1 must be deleted after process finishes')

    // On darwin: argv must NOT append the Windows epilogue or create temp files.
    const macArgv = withPlatform('darwin', () => exec.argv(longSpec))
    assert.equal(macArgv[4], '-Command')
    assert.ok(!macArgv[5].includes('$LASTEXITCODE'))
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('R2:18: dsh-subprocess-local/lib/runner.js maps Win32 error 206 (ERROR_FILENAME_EXCED_RANGE) to E2BIG', () => {
  const runnerPath = path.join(NODE_MODULES, '@deepseek-ai/dsh-subprocess-local/lib/runner.js')
  const patched = transformDshModuleSource(runnerPath, fs.readFileSync(runnerPath, 'utf8')).source
  assert.ok(patched.includes('[206, "E2BIG"]'))
})

test('R2:02 & R2:18 runtime fallback: wrapPwshExecutorForWindows wraps unpatched executor and cleans temp script', async () => {
  const dir = makeTempDir('win-w11-pwsh-wrap-')
  try {
    let settled
    const executor = {
      pwshPath: 'powershell.exe',
      argv(spec) { return [this.pwshPath, '-Command', spec.command] },
      async executeArgv(spec, argv) {
        return { argv, done: new Promise((resolve) => { settled = resolve }) }
      },
    }
    const undo = wrapPwshExecutorForWindows(executor, { platform: 'win32', maxCmdLineChars: 600, tempDir: dir })
    const shortArgv = executor.argv({ command: 'node guard.js' })
    assert.equal(shortArgv[4], '-Command')
    assert.ok(shortArgv[5].startsWith(WIN_PWSH_ENCODING_PREAMBLE))
    assert.ok(shortArgv[5].endsWith(WIN_PWSH_EXIT_EPILOGUE))

    const longSpec = { command: 'echo ' + 'a'.repeat(500) }
    const longArgv = executor.argv(longSpec)
    assert.equal(longArgv[6], '-File')
    const scriptPath = longArgv[7]
    assert.equal(fs.existsSync(scriptPath), true)
    const proc = await executor.executeArgv(longSpec, longArgv)
    settled()
    await proc.done
    await new Promise((r) => setTimeout(r, 10))
    assert.equal(fs.existsSync(scriptPath), false)

    undo()
    assert.deepEqual(executor.argv({ command: 'x' }), ['powershell.exe', '-Command', 'x'])
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

// ---------------------------------------------------------------------------
// 4. R1:D3-11, R2:16, R2:32 — dsh-claude-code-config
// ---------------------------------------------------------------------------
test('R1:D3-11, R2:16, R2:32: patched dsh-claude-code-config fixes Bash/pwsh hooks, win32 ancestor discovery, case/slash-insensitive Read deny rules, and plugin projectPath', async () => {
  const dir = makeTempDir('win-w11-ccc-')
  try {
    fs.symlinkSync(NODE_MODULES, path.join(dir, 'node_modules'))
    const srcPath = path.join(NODE_MODULES, '@deepseek-ai/dsh-claude-code-config/lib/index.js')
    const patched = transformDshModuleSource(srcPath, fs.readFileSync(srcPath, 'utf8')).source
    const modFile = path.join(dir, 'ccc.mjs')
    fs.writeFileSync(modFile, patched, 'utf8')
    const ccc = await import(`${pathToFileURL(modFile).href}?t=1`)

    // 1) claudeToolName("pwsh") -> "Bash" on win32, untouched on darwin.
    assert.equal(withPlatform('win32', () => ccc.claudeToolName('pwsh')), 'Bash')
    assert.equal(withPlatform('win32', () => ccc.claudeToolName('bash')), 'Bash')
    assert.equal(withPlatform('darwin', () => ccc.claudeToolName('pwsh')), 'pwsh')

    // 2) claudeDirectories walks all Windows ancestors up to C:\ instead of stopping at "."
    const fakeFsBasic = { processPathFromHostPath: (p) => `C:\\Users\\Alice\\.claude\\workflows` }
    const winDirs = withPlatform('win32', () => ccc.claudeDirectories(fakeFsBasic, 'workflows', 'C:\\Users\\Alice\\monorepo\\packages\\app'))
    assert.deepEqual(winDirs, [
      'C:\\Users\\Alice\\monorepo\\packages\\app\\.claude\\workflows',
      'C:\\Users\\Alice\\monorepo\\packages\\.claude\\workflows',
      'C:\\Users\\Alice\\monorepo\\.claude\\workflows',
      'C:\\Users\\Alice\\.claude\\workflows',
      'C:\\Users\\.claude\\workflows',
      'C:\\.claude\\workflows',
    ])
    // POSIX path still walks POSIX ancestors cleanly
    const posixFs = { processPathFromHostPath: () => '/Users/alice/.claude/workflows' }
    const macDirs = withPlatform('darwin', () => ccc.claudeDirectories(posixFs, 'workflows', '/Users/alice/repo/sub'))
    assert.deepEqual(macDirs, [
      '/Users/alice/repo/sub/.claude/workflows',
      '/Users/alice/repo/.claude/workflows',
      '/Users/alice/.claude/workflows',
      '/Users/.claude/workflows',
      '/.claude/workflows',
    ])

    // 3) claudeReadAllowed: case-insensitive NTFS deny rules, backslash rules, ~\, and cross-drive //D:/ rules
    const files = new Map()
    const keyOf = (p) => p.replaceAll('/', '\\').toLowerCase()
    const putJson = (p, obj) => files.set(keyOf(p), JSON.stringify(obj))
    const cwd = 'C:\\Users\\Alice\\Repo'
    const home = 'C:\\Users\\Alice'
    putJson(`${cwd}\\.claude\\settings.json`, {
      permissions: {
        deny: [
          'Read(.env)',
          'Read(Secrets/**)',
          'Read(.\\private\\**)',
          'Read(~\\.aws\\**)',
          'Read(//D:/vault/**)',
        ],
      },
    })
    const fakeWinFs = {
      processPathFromHostPath(hostPath) {
        if (hostPath === os.homedir()) return home
        if (hostPath.endsWith('.claude')) return `${home}\\.claude`
        return hostPath
      },
      async resolve(target, opts) {
        const resolved = path.win32.resolve(opts?.cwd ?? cwd, target)
        return { path: resolved }
      },
      processPath(target) { return target.path },
      async stat(target) {
        return files.has(keyOf(target.path)) ? { type: 'file' } : null
      },
      async readBytes(target) {
        return Buffer.from(files.get(keyOf(target.path)), 'utf8')
      },
      contains(root, target) {
        const rel = path.win32.relative(root.path, target.path)
        return rel === '' || (!rel.startsWith('..') && !path.win32.isAbsolute(rel))
      },
    }
    const signal = new AbortController().signal
    const baseOpts = { cwd, signal, additionalDirectories: [], privateDirectories: [], bypassPermissions: false }

    // Normal file in workspace is allowed
    assert.equal(await withPlatform('win32', () => ccc.claudeReadAllowed(fakeWinFs, [`${cwd}\\src\\index.js`], baseOpts)), true)
    // Case-variant .ENV denied by Read(.env)
    assert.equal(await withPlatform('win32', () => ccc.claudeReadAllowed(fakeWinFs, [`${cwd}\\.ENV`], baseOpts)), false)
    // Lowercase secrets/key.js denied by Read(Secrets/**)
    assert.equal(await withPlatform('win32', () => ccc.claudeReadAllowed(fakeWinFs, [`${cwd}\\secrets\\key.js`], baseOpts)), false)
    // Backslash pattern Read(.\private\**) denies private\token.txt
    assert.equal(await withPlatform('win32', () => ccc.claudeReadAllowed(fakeWinFs, [`${cwd}\\PRIVATE\\token.txt`], baseOpts)), false)
    // Backslash home pattern Read(~\.aws\**) denies C:\Users\Alice\.aws\credentials even under bypassPermissions
    assert.equal(await withPlatform('win32', () => ccc.claudeReadAllowed(fakeWinFs, [`${home}\\.AWS\\credentials`], { ...baseOpts, bypassPermissions: true })), false)
    // Cross-drive rule Read(//D:/vault/**) denies D:\VAULT\secret.txt even under bypassPermissions
    assert.equal(await withPlatform('win32', () => ccc.claudeReadAllowed(fakeWinFs, ['D:\\VAULT\\secret.txt'], { ...baseOpts, bypassPermissions: true })), false)
    // Unrelated D:\public\ok.txt is allowed when bypassPermissions is true
    assert.equal(await withPlatform('win32', () => ccc.claudeReadAllowed(fakeWinFs, ['D:\\public\\ok.txt'], { ...baseOpts, bypassPermissions: true })), true)

    // 4) claudePluginSources: matches projectPath case- and slash-insensitively on Windows
    putJson(`${home}\\.claude\\settings.json`, {
      enabledPlugins: { 'my-plugin@local': true },
    })
    putJson(`${home}\\.claude\\plugins\\installed_plugins.json`, {
      plugins: {
        'my-plugin@local': [
          {
            scope: 'project',
            projectPath: 'c:/users/alice/repo/',
            installPath: 'C:\\Users\\Alice\\.claude\\plugins\\cache\\my-plugin',
          },
        ],
      },
    })
    putJson('C:\\Users\\Alice\\.claude\\plugins\\cache\\my-plugin\\.claude-plugin\\plugin.json', {
      name: 'my-plugin',
    })
    const pluginSources = await withPlatform('win32', () => ccc.claudePluginSources(fakeWinFs, 'workflows', cwd, signal))
    assert.equal(pluginSources.length, 1)
    assert.equal(pluginSources[0].namespace, 'my-plugin')
    assert.equal(pluginSources[0].path.toLowerCase(), 'c:\\users\\alice\\.claude\\plugins\\cache\\my-plugin\\workflows')
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

// ---------------------------------------------------------------------------
// 5. R2:03 & R2:04 — dsh-subagent-spawn-in-process
// ---------------------------------------------------------------------------
test('R2:03 & R2:04: patched dsh-subagent-spawn-in-process maps Bash<->pwsh (disallowedTools/tools/allow/deny/clamp) and fixes win32 paths', async () => {
  const dir = makeTempDir('win-w11-subagent-')
  try {
    fs.symlinkSync(NODE_MODULES, path.join(dir, 'node_modules'))
    const srcPath = path.join(NODE_MODULES, '@deepseek-ai/dsh-subagent-spawn-in-process/lib/index.js')
    let patched = transformDshModuleSource(srcPath, fs.readFileSync(srcPath, 'utf8')).source
    // Export internal helpers in this test copy so we can verify every function directly!
    patched += '\nexport { matchesAgentTool, installWorkflowToolPolicy, loadAgentType, createAgentWorktree, preloadAgentSkills, readAgentMcpConfigs, resolveAgentMcpServers };\n'
    const modFile = path.join(dir, 'subagent-spawn.mjs')
    fs.writeFileSync(modFile, patched, 'utf8')
    const mod = await import(`${pathToFileURL(modFile).href}?t=1`)

    // --- R2:03 tests ---
    assert.equal(withPlatform('win32', () => mod.matchesAgentTool('Bash', 'pwsh')), true)
    assert.equal(withPlatform('win32', () => mod.matchesAgentTool('Bash(git:*)', 'pwsh')), true)
    assert.equal(withPlatform('darwin', () => mod.matchesAgentTool('Bash', 'pwsh')), false)

    const makeToolCtx = (toolNames) => {
      let restricted = null
      let guardFn = null
      const schemas = toolNames.map((name) => ({ name }))
      return {
        get restricted() { return restricted },
        get guardFn() { return guardFn },
        logger: { warn() {}, info() {} },
        root: { tools: { schemas: () => schemas } },
        tools: {
          schemas: () => schemas,
          restrict(arg) { restricted = arg },
          guard(fn) { guardFn = fn },
        },
      }
    }

    // disallowedTools: ['Bash'] MUST deny 'pwsh' on win32!
    const ctxDeny = makeToolCtx(['read', 'write', 'pwsh'])
    withPlatform('win32', () => mod.installWorkflowToolPolicy(ctxDeny, void 0, void 0, false, { disallowedTools: ['Bash'] }))
    assert.ok(ctxDeny.restricted.deny.includes('pwsh'), 'disallowedTools: Bash must deny pwsh on win32')

    // tools: ['Bash'] MUST allow 'pwsh' on win32 (not throw resolved to zero tools)!
    const ctxTools = makeToolCtx(['read', 'pwsh'])
    withPlatform('win32', () => mod.installWorkflowToolPolicy(ctxTools, void 0, void 0, false, { tools: ['Bash'] }))
    assert.deepEqual(ctxTools.restricted.allow, ['pwsh'])

    // strict workflow filter allow/deny: ['Bash'] MUST map to 'pwsh' without throwing unknown global tool!
    const ctxAllow = makeToolCtx(['read', 'pwsh'])
    withPlatform('win32', () => mod.installWorkflowToolPolicy(ctxAllow, { allow: ['Bash'] }, void 0, false))
    assert.deepEqual(ctxAllow.restricted.allow, ['pwsh'])

    const ctxFilterDeny = makeToolCtx(['read', 'pwsh'])
    withPlatform('win32', () => mod.installWorkflowToolPolicy(ctxFilterDeny, { deny: ['Bash'] }, void 0, false))
    assert.ok(ctxFilterDeny.restricted.deny.includes('pwsh'))

    // bashCommandClamp on win32 MUST bind to 'pwsh', deny mcp/workflow, and clamp pwsh commands!
    const ctxClamp = makeToolCtx(['read', 'pwsh', 'workflow', 'mcp__srv__run'])
    const clampCalls = []
    const fakeClamp = (cmd) => {
      clampCalls.push(cmd)
      return cmd.startsWith('git ') ? void 0 : 'Denied by clamp'
    }
    withPlatform('win32', () => mod.installWorkflowToolPolicy(ctxClamp, void 0, fakeClamp, false))
    assert.ok(!ctxClamp.restricted.deny.includes('pwsh'), 'pwsh must remain available for clamped commands')
    assert.ok(ctxClamp.restricted.deny.includes('workflow'))
    assert.ok(ctxClamp.restricted.deny.includes('mcp__srv__run'))
    assert.equal(ctxClamp.guardFn({ name: 'pwsh', arguments: { command: 'git status' } }), void 0)
    assert.equal(ctxClamp.guardFn({ name: 'pwsh', arguments: { command: 'rm -rf /' } }), 'Denied by clamp')
    assert.deepEqual(clampCalls, ['git status', 'rm -rf /'])

    // --- R2:04 tests ---
    const cwd = 'C:\\Users\\Alice\\Repo\\sub'
    const repoRoot = 'C:\\Users\\Alice\\Repo'
    const home = 'C:\\Users\\Alice'
    const files = new Map()
    const dirs = new Map()
    const keyOf = (p) => path.win32.resolve(p).toLowerCase()
    const addFile = (p, content) => {
      const full = path.win32.resolve(p)
      files.set(keyOf(full), content)
      const parent = path.win32.dirname(full)
      const list = dirs.get(keyOf(parent)) ?? new Map()
      list.set(path.win32.basename(full), { name: path.win32.basename(full), type: 'file', target: { path: full } })
      dirs.set(keyOf(parent), list)
    }
    const addDir = (p) => {
      const full = path.win32.resolve(p)
      if (!dirs.has(keyOf(full))) dirs.set(keyOf(full), new Map())
      const parent = path.win32.dirname(full)
      if (parent !== full) {
        const list = dirs.get(keyOf(parent)) ?? new Map()
        list.set(path.win32.basename(full), { name: path.win32.basename(full), type: 'directory', target: { path: full } })
        dirs.set(keyOf(parent), list)
      }
    }

    // Trusted project in .claude.json stored with forward slashes and lowercase drive!
    addFile(`${home}\\.claude.json`, JSON.stringify({
      projects: {
        'c:/users/alice/repo/sub': { hasTrustDialogAccepted: true },
        'c:/users/alice/repo': { hasTrustDialogAccepted: true },
      },
    }))
    addFile(`${home}\\.claude\\settings.json`, JSON.stringify({ enableAllProjectMcpServers: true }))
    // Ancestor .mcp.json in parent repoRoot (above cwd = Repo\sub)
    addFile(`${repoRoot}\\.mcp.json`, JSON.stringify({
      mcpServers: { parentSrv: { command: 'node', args: ['srv.js'] } },
    }))
    // Project agent with hooks & inline mcpServers
    addDir(`${cwd}\\.claude\\agents`)
    addFile(`${cwd}\\.claude\\agents\\checker.md`, [
      '---',
      'name: checker',
      'description: Checks stuff',
      'hooks:',
      '  PreToolUse:',
      '    - matcher: Bash',
      '      hooks:',
      '        - type: command',
      '          command: node check.js',
      'mcpServers:',
      '  - inlineSrv:',
      '      command: node',
      '      args: ["inline.js"]',
      '---',
      'You check code.',
    ].join('\n'))
    // Flat .md skill without explicit name in frontmatter
    addDir(`${cwd}\\.claude\\skills`)
    addFile(`${cwd}\\.claude\\skills\\review.md`, '---\ndescription: Review skill\n---\nReview carefully.')

    const fakeFs = {
      processPathFromHostPath(p) {
        if (p === os.homedir()) return home
        if (p.startsWith(os.homedir())) return path.win32.join(home, path.relative(os.homedir(), p))
        return path.win32.resolve(p)
      },
      async resolve(p, opts) {
        return { path: path.win32.resolve(opts?.cwd ?? cwd, p) }
      },
      processPath(t) { return t.path },
      async stat(t) {
        const k = keyOf(t.path)
        if (files.has(k)) return { type: 'file' }
        if (dirs.has(k)) return { type: 'directory' }
        return null
      },
      async listDir(t) {
        return [...(dirs.get(keyOf(t.path))?.values() ?? [])]
      },
      async readBytes(t) {
        return Buffer.from(files.get(keyOf(t.path)), 'utf8')
      },
    }
    const signal = new AbortController().signal
    const warnings = []
    const fakeCtx = {
      logger: { warn: (m) => warnings.push(m), info() {} },
      get(name) {
        if (name === 'fs') return fakeFs
        if (name === 'subprocess') {
          return {
            spawn(spec) {
              const out = spec.argv[1] === 'rev-parse' && spec.argv[2] === '--show-toplevel'
                ? 'C:/Users/Alice/Repo\n'
                : spec.argv[1] === 'rev-parse' ? 'deadbeef\n' : ''
              return {
                done: Promise.resolve({ exitCode: 0, signal: null }),
                collected: { stdout: { readFrom: () => ({ text: out }) }, stderr: { readFrom: () => ({ text: '' }) } },
                terminate() {},
                waitForExit: async () => {},
              }
            },
          }
        }
        return void 0
      },
    }

    // 1) loadAgentType trusts project agent hooks & inline mcpServers when .claude.json uses forward-slash/case-variant key
    const agentDef = await withPlatform('win32', () => mod.loadAgentType(fakeCtx, 'checker', cwd, signal))
    assert.ok(agentDef.hooks, 'project agent hooks should be trusted')
    assert.equal(agentDef.mcpServers.length, 1, 'inline mcpServers should be trusted')

    // 2) createAgentWorktree normalizes Git for Windows forward-slash root -> resolveAgentMcpServers accepts it!
    const wt = await withPlatform('win32', () => mod.createAgentWorktree(fakeCtx, cwd, signal))
    assert.ok(wt.cwd.includes('\\worktrees\\workflow-'), `expected backslash worktree path, got ${wt.cwd}`)
    const resolvedServers = await withPlatform('win32', () => mod.resolveAgentMcpServers(fakeCtx, agentDef.mcpServers, cwd, signal, wt.cwd))
    assert.equal(resolvedServers.length, 1, 'worktree MCP server must not be rejected as non-local execution world')

    // 3) readAgentMcpConfigs discovers ancestor .mcp.json from parent directory!
    const lookup = await withPlatform('win32', () => mod.readAgentMcpConfigs(fakeCtx, cwd, signal))
    assert.equal(lookup('parentSrv').length, 1, 'ancestor .mcp.json in parent repo root must be discovered')

    // 4) preloadAgentSkills loads unnamed flat .md skill and sets valid Windows resourceBase.path (not ".")
    const injectedMsgs = []
    const fakeChild = { inject: (msg) => injectedMsgs.push(msg) }
    await withPlatform('win32', () => mod.preloadAgentSkills(fakeCtx, fakeChild, ['review'], 'checker', cwd, signal))
    assert.equal(injectedMsgs.length, 1, 'unnamed flat review.md skill must load')
    const rendered = injectedMsgs[0].content[0].text
    assert.ok(rendered.includes('C:\\Users\\Alice\\Repo\\sub\\.claude\\skills'), `expected real resourceBase dir, got: ${rendered}`)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

// ---------------------------------------------------------------------------
// 6. R2:05 — dsh-agent-instructions
// ---------------------------------------------------------------------------
test('R2:05: patched dsh-agent-instructions stops at root on Windows case mismatch and never climbs to C:\\', async () => {
  const dir = makeTempDir('win-w11-inst-')
  try {
    fs.symlinkSync(NODE_MODULES, path.join(dir, 'node_modules'))
    const srcPath = path.join(NODE_MODULES, '@deepseek-ai/dsh-agent-instructions/lib/index.js')
    let patched = transformDshModuleSource(srcPath, fs.readFileSync(srcPath, 'utf8')).source
    // Bind path functions to path.win32 in this macOS test copy so we exercise true Win32 path semantics!
    patched = patched.replace(
      'import { basename, dirname, isAbsolute, join, relative, resolve } from "node:path";',
      'import { win32 as __win32Path } from "node:path";\nconst { basename, dirname, isAbsolute, join, relative, resolve } = __win32Path;',
    )
    patched += '\nexport { ancestorChain, descendantDirsBetween };\n'
    const modFile = path.join(dir, 'agent-instructions.mjs')
    fs.writeFileSync(modFile, patched, 'utf8')
    const mod = await import(`${pathToFileURL(modFile).href}?t=1`)

    const descendants = withPlatform('win32', () =>
      mod.descendantDirsBetween('C:\\Users\\Alice\\Repo', 'c:\\users\\alice\\repo\\sub\\nested\\file.ts'),
    )
    assert.deepEqual(descendants, [
      'C:\\Users\\Alice\\Repo\\sub',
      'C:\\Users\\Alice\\Repo\\sub\\nested',
    ])
    assert.ok(!descendants.some((d) => d.toLowerCase() === 'c:\\' || d.toLowerCase() === 'c:\\users'))

    const chain = withPlatform('win32', () =>
      mod.ancestorChain('C:\\Users\\Alice\\Repo', 'c:\\users\\alice\\repo\\sub'),
    )
    assert.equal(chain.length, 2)
    assert.equal(chain[0], 'C:\\Users\\Alice\\Repo')
    assert.equal(chain[1].toLowerCase(), 'c:\\users\\alice\\repo\\sub')

    // Outside workspace and other drive still return []
    assert.deepEqual(withPlatform('win32', () => mod.descendantDirsBetween('C:\\Users\\Alice\\Repo', 'c:\\users\\alice\\other\\file.ts')), [])
    assert.deepEqual(withPlatform('win32', () => mod.descendantDirsBetween('C:\\Users\\Alice\\Repo', 'D:\\other\\file.ts')), [])
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

// ---------------------------------------------------------------------------
// 7. R2:06 — StdioClientTransport.close() / _dispose() tree termination
// ---------------------------------------------------------------------------
test('R2:06: wrapMcpStdioTransportClose kills full process tree via taskkill /T /F, destroys stdio, and fires onclose exactly once', async () => {
  const calls = []
  class FakeStdioTransport {
    constructor(proc) {
      this._process = proc
      this._readBuffer = { clear() {} }
      this.onclose = null
    }
    async close() { throw new Error('original close should not run on win32') }
    async _dispose() { throw new Error('original _dispose should not run on win32') }
  }
  const undo = wrapMcpStdioTransportClose(FakeStdioTransport, {
    platform: 'win32',
    gracefulWaitMs: 20,
    closeWaitMs: 30,
    execFileImpl(cmd, args, opts, cb) {
      calls.push({ cmd, args, opts })
      cb(null)
    },
  })
  try {
    // Simulate a Windows cmd.exe shim whose grandchild holds stdout open (ignores stdin.end and never emits 'close' until killed/destroyed)
    const proc = new EventEmitter()
    proc.pid = 42424
    proc.exitCode = null
    proc.signalCode = null
    const destroyed = []
    proc.stdin = { end() {}, destroy() { destroyed.push('stdin') } }
    proc.stdout = { destroy() { destroyed.push('stdout') } }
    proc.stderr = { destroy() { destroyed.push('stderr') } }
    const kills = []
    proc.kill = (sig) => { kills.push(sig); proc.exitCode = 1 }

    const transport = new FakeStdioTransport(proc)
    let oncloseCount = 0
    transport.onclose = () => { oncloseCount += 1 }
    proc.on('close', () => { transport.onclose?.() })

    await transport.close()
    assert.equal(calls.length, 1)
    assert.equal(calls[0].cmd, 'taskkill')
    assert.deepEqual(calls[0].args, ['/pid', '42424', '/T', '/F'])
    assert.equal(calls[0].opts.windowsHide, true)
    assert.deepEqual(destroyed, ['stdin', 'stdout', 'stderr'])
    assert.equal(oncloseCount, 1)

    // Even if 'close' fires late after fallback, onclose MUST NOT double-fire!
    proc.emit('close', 1)
    assert.equal(oncloseCount, 1)
  } finally {
    undo()
  }

  // Invalid PID safely resolves false without spawning taskkill
  assert.equal(await killTreeWinAsync(0), false)
  assert.equal(await killTreeWinAsync(-1), false)

  // Verify source-patched @modelcontextprotocol/client/dist/stdio.mjs sets idempotency flag so runtime wrapper never double-wraps
  const stdioSrc = fs.readFileSync(path.join(NODE_MODULES, '@modelcontextprotocol/client/dist/stdio.mjs'), 'utf8')
  const stdioPatched = transformDshModuleSource('/node_modules/@modelcontextprotocol/client/dist/stdio.mjs', stdioSrc).source
  assert.ok(stdioPatched.includes('__winKillTree(processToClose.pid)'))
  assert.ok(stdioPatched.includes('__winKillTree(proc.pid)'))
  assert.ok(stdioPatched.includes('StdioClientTransport.prototype.close.__openclaudeWinClosePatched = true'))
})

// ---------------------------------------------------------------------------
// 8. R2:13 & R2:19 — dsh-fs-local
// ---------------------------------------------------------------------------
test('R2:13 & R2:19: patched dsh-fs-local tolerates non-ACL DACL/hardlink errors, uses ReplaceFileW flags=6, retries sharing violations, and falls back to rename', async () => {
  const dir = makeTempDir('win-w11-fslocal-')
  try {
    fs.symlinkSync(NODE_MODULES, path.join(dir, 'node_modules'))
    const srcPath = path.join(NODE_MODULES, '@deepseek-ai/dsh-fs-local/lib/index.js')
    let patched = transformDshModuleSource(srcPath, fs.readFileSync(srcPath, 'utf8')).source
    assert.ok(patched.includes('api.replaceFileW(toNamespacedPath(replaced), toNamespacedPath(replacement), null, 6, null, null)'))
    patched += '\nexport { writeFileAtomic, errnoCode };\n'
    const modFile = path.join(dir, 'fs-local.mjs')
    fs.writeFileSync(modFile, patched, 'utf8')
    const mod = await import(`${pathToFileURL(modFile).href}?t=1`)

    // Verify improved Win32 errno mapping
    assert.equal(mod.errnoCode(1), 'ENOTSUP')
    assert.equal(mod.errnoCode(50), 'ENOTSUP')
    assert.equal(mod.errnoCode(32), 'EBUSY')
    assert.equal(mod.errnoCode(1175), 'EBUSY')
    assert.equal(mod.errnoCode(1176), 'EBUSY')
    assert.equal(mod.errnoCode(2), 'ENOENT')
    assert.equal(mod.errnoCode(5), 'EACCES')

    const workDir = path.join(dir, 'work')
    fs.mkdirSync(workDir, { recursive: true })
    const signal = new AbortController().signal

    // Case 1: FAT32/exFAT/WSL overwrite — copyFileDacl throws Win32 50 (ERROR_NOT_SUPPORTED) and replaceFile throws Win32 50 -> falls back to rename and succeeds!
    const file1 = path.join(workDir, 'exfat-edit.txt')
    fs.writeFileSync(file1, 'old', 'utf8')
    let replaceAttempts = 0
    await mod.writeFileAtomic(file1, 'new-content', 0o644, signal, {
      platform: 'win32',
      winRetryDelays: [0, 0, 0],
      async copyFileDacl() {
        throw Object.assign(new Error('GetFileSecurityW ENOTSUP (Win32 50)'), { code: 'ENOTSUP', win32Code: 50 })
      },
      async replaceFile() {
        replaceAttempts++
        throw Object.assign(new Error('ReplaceFileW ENOTSUP (Win32 50)'), { code: 'ENOTSUP', win32Code: 50 })
      },
    })
    assert.equal(replaceAttempts, 1, 'ENOTSUP should fall back immediately without wasting retries')
    assert.equal(fs.readFileSync(file1, 'utf8'), 'new-content')

    // Case 2: NTFS transient sharing violation (Win32 32 / EBUSY) fails twice then succeeds on 3rd ReplaceFileW attempt!
    const file2 = path.join(workDir, 'ntfs-retry.txt')
    fs.writeFileSync(file2, 'v1', 'utf8')
    let sharingAttempts = 0
    await mod.writeFileAtomic(file2, 'v2', 0o644, signal, {
      platform: 'win32',
      winRetryDelays: [0, 0, 0],
      async copyFileDacl() {},
      async replaceFile(replaced, replacement) {
        sharingAttempts++
        if (sharingAttempts < 3) {
          throw Object.assign(new Error('ReplaceFileW EBUSY (Win32 32)'), { code: 'EBUSY', win32Code: 32 })
        }
        await fs.promises.rename(replacement, replaced)
      },
    })
    assert.equal(sharingAttempts, 3)
    assert.equal(fs.readFileSync(file2, 'utf8'), 'v2')

    // Case 3: FAT32/exFAT new-file creation (createIfAbsent) where CreateHardLinkW fails with EINVAL/Win32 1 -> falls back to atomic open('wx')!
    const file3 = path.join(workDir, 'exfat-create.txt')
    await mod.writeFileAtomic(file3, 'brand-new', void 0, signal, {
      platform: 'win32',
      async linkFile() {
        throw Object.assign(new Error('link EINVAL'), { code: 'EINVAL', win32Code: 1 })
      },
    }, { displayPath: 'exfat-create.txt' })
    assert.equal(fs.readFileSync(file3, 'utf8'), 'brand-new')

    // Case 4: Same createIfAbsent fallback MUST still fail with FS_NOT_OBSERVED if target already exists!
    await assert.rejects(
      () => mod.writeFileAtomic(file3, 'overwrite-attempt', void 0, signal, {
        platform: 'win32',
        async linkFile() {
          throw Object.assign(new Error('link EINVAL'), { code: 'EINVAL', win32Code: 1 })
        },
      }, { displayPath: 'exfat-create.txt' }),
      (err) => err?.code === 'FS_NOT_OBSERVED',
    )
    assert.equal(fs.readFileSync(file3, 'utf8'), 'brand-new')
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

// ---------------------------------------------------------------------------
// 9. R3:07 — dsh-app-boot ResolutionRouter & anchorInsertedPluginNames
// ---------------------------------------------------------------------------
test('R3:07: patched dsh-app-boot handles case/8.3 mismatches in startsWithin/findInterceptionLayer/sameResolution and .\\ / ..\\ in anchorInsertedPluginNames', async () => {
  const dir = makeTempDir('win-w11-boot-')
  try {
    fs.symlinkSync(NODE_MODULES, path.join(dir, 'node_modules'))
    const srcPath = path.join(NODE_MODULES, '@deepseek-ai/dsh-app-boot/lib/index.js')
    let patched = transformDshModuleSource(srcPath, fs.readFileSync(srcPath, 'utf8')).source
    // Bind path.win32 + 8.3 canonicalization stub so we exercise real Windows path semantics on macOS.
    patched = patched.replace(
      'import { basename, dirname, extname, isAbsolute, join, relative, resolve, sep, win32 } from "node:path";',
      'import { win32 } from "node:path";\nconst { basename, dirname, extname, isAbsolute, join, relative, resolve, sep } = win32;',
    )
    patched = patched.replace(
      'function __dshWinCanonical(value) {',
      'function __dshWinCanonical(value) {\n\tif (typeof value === "string" && value.includes("PROGRA~1\\\\MYPLUG~1")) return value.replace("PROGRA~1\\\\MYPLUG~1", "Program Files\\\\MyPlugin");',
    )
    patched += '\nexport { startsWithin, findInterceptionLayer, sameResolution, anchorInsertedPluginNames };\n'
    const modFile = path.join(dir, 'app-boot.mjs')
    fs.writeFileSync(modFile, patched, 'utf8')
    const boot = await import(`${pathToFileURL(modFile).href}?t=1`)

    // Case-mismatched Windows linked root
    const resolution = {
      profilePaths: ['C:\\Users\\Alice\\.dsh\\profiles\\'],
      profile: ['C:\\Users\\Alice\\.dsh\\code-desktop\\profile\\'],
      linkedPaths: ['C:\\Dev\\MyPlugin\\', 'C:\\Program Files\\MyPlugin\\'],
      installationPaths: ['C:\\App\\resources\\harness\\'],
    }
    assert.equal(withPlatform('win32', () => boot.startsWithin('c:\\dev\\myplugin\\index.js', resolution.linkedPaths)), true)
    assert.deepEqual(
      withPlatform('win32', () => boot.findInterceptionLayer('c:\\dev\\myplugin\\index.js', resolution)),
      { kind: 'linked' },
    )
    // 8.3 short-path matches canonical long path!
    assert.deepEqual(
      withPlatform('win32', () => boot.findInterceptionLayer('C:\\PROGRA~1\\MYPLUG~1\\index.js', resolution)),
      { kind: 'linked' },
    )
    // sameResolution is case- and 8.3-insensitive on win32
    assert.equal(
      withPlatform('win32', () => boot.sameResolution('C:\\PROGRA~1\\MYPLUG~1\\pkg', 'c:\\program files\\myplugin\\pkg')),
      true,
    )
    // On darwin, case mismatch stays case-sensitive!
    assert.equal(withPlatform('darwin', () => boot.startsWithin('c:\\dev\\myplugin\\index.js', resolution.linkedPaths)), false)

    // FIXREV-13: \\?\ extended-length, \\?\UNC\, reverse \\?\ treeRoot, and forward-slash paths normalize before profileChild() slice
    const profileRes = {
      profilePaths: ['C:\\Users\\Administrator\\profiles\\'],
      profile: ['C:\\Users\\Administrator\\profiles\\default\\'],
      linkedPaths: [],
      installationPaths: [],
    }
    const extLayer = withPlatform('win32', () => boot.findInterceptionLayer('\\\\?\\C:\\Users\\Administrator\\profiles\\default\\index.js', profileRes))
    assert.equal(extLayer?.kind, 'profile')
    assert.equal(extLayer?.active, true)
    assert.equal(extLayer?.localPrefix, 'C:\\Users\\Administrator\\profiles\\default\\')
    assert.equal(extLayer?.nativeAfter, 'C:\\Users\\Administrator\\profiles\\package.json')

    const fwdLayer = withPlatform('win32', () => boot.findInterceptionLayer('C:/Users/Administrator/profiles/default/index.js', profileRes))
    assert.equal(fwdLayer?.kind, 'profile')
    assert.equal(fwdLayer?.localPrefix, 'C:\\Users\\Administrator\\profiles\\default\\')
    assert.equal(fwdLayer?.nativeAfter, 'C:\\Users\\Administrator\\profiles\\package.json')

    const revExtLayer = withPlatform('win32', () => boot.findInterceptionLayer('C:\\Users\\Administrator\\profiles\\default\\index.js', {
      profilePaths: ['\\\\?\\C:\\Users\\Administrator\\profiles\\'],
      profile: ['\\\\?\\C:\\Users\\Administrator\\profiles\\default\\'],
      linkedPaths: [],
      installationPaths: [],
    }))
    assert.equal(revExtLayer?.kind, 'profile')
    assert.equal(revExtLayer?.localPrefix, 'C:\\Users\\Administrator\\profiles\\default\\')

    const uncExtLayer = withPlatform('win32', () => boot.findInterceptionLayer('\\\\?\\UNC\\srv\\share\\profiles\\default\\index.js', {
      profilePaths: ['\\\\srv\\share\\profiles\\'],
      profile: [],
      linkedPaths: [],
      installationPaths: [],
    }))
    assert.equal(uncExtLayer?.kind, 'profile')
    assert.equal(uncExtLayer?.localPrefix, '\\\\srv\\share\\profiles\\default\\')

    const activeOnlyLayer = withPlatform('win32', () => boot.findInterceptionLayer('C:/custom/profile/index.js', {
      profilePaths: [],
      profile: ['\\\\?\\C:\\custom\\profile\\'],
      linkedPaths: [],
      installationPaths: [],
    }))
    assert.equal(activeOnlyLayer?.kind, 'profile')
    assert.equal(activeOnlyLayer?.active, true)
    assert.equal(activeOnlyLayer?.localPrefix, 'C:\\custom\\profile\\')

    // anchorInsertedPluginNames anchors .\ and ..\ on win32, keeps bare package specifiers untouched
    const patches = [
      {
        insert: [
          { name: '.\\local-plugin.mjs' },
          { name: '..\\shared\\helper.mjs' },
          { name: '@deepseek-ai/dsh-tools' },
        ],
      },
    ]
    withPlatform('win32', () => boot.anchorInsertedPluginNames(patches, 'C:\\Users\\Alice\\.dsh\\profile\\cordis.patch.yml'))
    assert.ok(patches[0].insert[0].name.startsWith('file://'), `expected file URL, got ${patches[0].insert[0].name}`)
    assert.ok(patches[0].insert[1].name.startsWith('file://'), `expected file URL, got ${patches[0].insert[1].name}`)
    assert.equal(patches[0].insert[2].name, '@deepseek-ai/dsh-tools')
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

// ---------------------------------------------------------------------------
// 10. R3:08 — dsh-http-proxy, dsh-subprocess, dsh-subprocess-local, dsh-win32-process
// ---------------------------------------------------------------------------
test('R3:08: patched proxy/subprocess/win32-process stack deduplicates case-insensitive proxy env vars on win32', async () => {
  const dir = makeTempDir('win-w11-r308-')
  try {
    fs.symlinkSync(NODE_MODULES, path.join(dir, 'node_modules'))

    // 1) dsh-http-proxy: proxyEnvironmentForChild emits single uppercase keys on win32, both on darwin
    const proxyPath = path.join(NODE_MODULES, '@deepseek-ai/dsh-http-proxy/lib/index.js')
    const proxyPatched = transformDshModuleSource(proxyPath, fs.readFileSync(proxyPath, 'utf8')).source
    const proxyFile = path.join(dir, 'http-proxy.mjs')
    fs.writeFileSync(proxyFile, proxyPatched, 'utf8')
    const proxyMod = await import(`${pathToFileURL(proxyFile).href}?t=1`)

    const proxyKeys = ['http_proxy', 'HTTP_PROXY', 'Http_Proxy', 'https_proxy', 'HTTPS_PROXY', 'Https_Proxy', 'no_proxy', 'NO_PROXY', 'all_proxy', 'ALL_PROXY']
    const savedProxyEnv = Object.fromEntries(proxyKeys.map((k) => [k, process.env[k]]))
    for (const k of proxyKeys) delete process.env[k]

    const layeredEnv = (obj) => ({
      get(key) {
        return Object.hasOwn(obj, key) ? { value: obj[key] } : void 0
      },
    })

    const disposeProxy = await proxyMod.installProxyFromEnvironment(
      layeredEnv({ HTTP_PROXY: 'http://127.0.0.1:7890', https_proxy: 'http://127.0.0.1:7891', no_proxy: 'internal.local' }),
      () => {},
    )
    try {
      const winOverlay = withPlatform('win32', () => proxyMod.proxyEnvironmentForChild())
      assert.equal(winOverlay.HTTP_PROXY, 'http://127.0.0.1:7890')
      assert.equal(winOverlay.HTTPS_PROXY, 'http://127.0.0.1:7891')
      assert.ok(winOverlay.NO_PROXY.includes('internal.local'))
      assert.equal('http_proxy' in winOverlay, false, 'win32 must not emit duplicate http_proxy')
      assert.equal('https_proxy' in winOverlay, false, 'win32 must not emit duplicate https_proxy')
      assert.equal('no_proxy' in winOverlay, false, 'win32 must not emit duplicate no_proxy')

      // macOS keeps both casings unchanged
      const macOverlay = withPlatform('darwin', () => proxyMod.proxyEnvironmentForChild())
      assert.equal(macOverlay.http_proxy, 'http://127.0.0.1:7890')
      assert.equal(macOverlay.HTTP_PROXY, 'http://127.0.0.1:7890')
    } finally {
      await disposeProxy()
    }

    // 2) dsh-subprocess: scrubbedParentEnv deduplicates mixed-case proxy keys on win32
    const subPath = path.join(NODE_MODULES, '@deepseek-ai/dsh-subprocess/lib/index.js')
    let subPatched = transformDshModuleSource(subPath, fs.readFileSync(subPath, 'utf8')).source
    subPatched = subPatched.replace('@deepseek-ai/dsh-http-proxy', `${pathToFileURL(proxyFile).href}?t=1`)
    const subFile = path.join(dir, 'subprocess.mjs')
    fs.writeFileSync(subFile, subPatched, 'utf8')
    const subMod = await import(`${pathToFileURL(subFile).href}?t=1`)

    const disposeProxy2 = await proxyMod.installProxyFromEnvironment(layeredEnv({ HTTPS_PROXY: 'http://127.0.0.1:8443' }), () => {})
    try {
      process.env.Http_Proxy = 'http://stale:1111'
      process.env.http_proxy = 'http://stale:2222'
      process.env.Https_Proxy = 'http://stale:3333'
      process.env.https_proxy = 'http://stale:4444'
      const scrubbed = withPlatform('win32', () => subMod.scrubbedParentEnv())
      const httpKeys = Object.keys(scrubbed).filter((k) => k.toUpperCase() === 'HTTP_PROXY')
      const httpsKeys = Object.keys(scrubbed).filter((k) => k.toUpperCase() === 'HTTPS_PROXY')
      const noProxyKeys = Object.keys(scrubbed).filter((k) => k.toUpperCase() === 'NO_PROXY')
      assert.deepEqual(httpKeys, [], 'undefined HTTP_PROXY must delete mixed-case Http_Proxy and http_proxy')
      assert.deepEqual(httpsKeys, ['HTTPS_PROXY'], 'mixed-case Https_Proxy/https_proxy must collapse to single HTTPS_PROXY')
      assert.equal(scrubbed.HTTPS_PROXY, 'http://127.0.0.1:8443')
      assert.deepEqual(noProxyKeys, ['NO_PROXY'])

      // 2b) dsh-subprocess-local/lib/runner-launch-*.js childEnv deduplicates base env + overrides case-insensitively
      const subLocalLib = path.join(NODE_MODULES, '@deepseek-ai/dsh-subprocess-local/lib')
      const launchDir = path.join(dir, 'sublocal')
      fs.mkdirSync(launchDir, { recursive: true })
      for (const entry of fs.readdirSync(subLocalLib)) {
        if (!/^runner-launch-.*\.js$/.test(entry)) {
          fs.symlinkSync(path.join(subLocalLib, entry), path.join(launchDir, entry))
        }
      }
      const launchName = fs.readdirSync(subLocalLib).find((f) => /^runner-launch-.*\.js$/.test(f))
      const launchPath = path.join(subLocalLib, launchName)
      let launchPatched = transformDshModuleSource(launchPath, fs.readFileSync(launchPath, 'utf8')).source
      launchPatched = launchPatched.replace('from "@deepseek-ai/dsh-subprocess"', `from ${JSON.stringify(`${pathToFileURL(subFile).href}?t=1`)}`)
      const launchFile = path.join(launchDir, 'runner-launch.mjs')
      fs.writeFileSync(launchFile, launchPatched, 'utf8')
      const launchMod = await import(`${pathToFileURL(launchFile).href}?t=1`)
      const childRes = withPlatform('win32', () => launchMod.w({ https_proxy: 'http://override:9999' }))
      const childHttpsKeys = Object.keys(childRes).filter((k) => k.toUpperCase() === 'HTTPS_PROXY')
      assert.deepEqual(childHttpsKeys, ['https_proxy'])
      assert.equal(childRes.https_proxy, 'http://override:9999')
    } finally {
      await disposeProxy2()
      for (const k of proxyKeys) {
        if (savedProxyEnv[k] !== void 0) process.env[k] = savedProxyEnv[k]
        else delete process.env[k]
      }
    }

    // 3) dsh-win32-process: encodeWindowsEnvironment deduplicates colliding keys before UTF-16LE PEB block
    const win32ProcPath = path.join(NODE_MODULES, '@deepseek-ai/dsh-win32-process/lib/index.js')
    let win32Patched = transformDshModuleSource(win32ProcPath, fs.readFileSync(win32ProcPath, 'utf8')).source
    win32Patched += '\nexport { encodeWindowsEnvironment };\n'
    const win32File = path.join(dir, 'win32-process.mjs')
    fs.writeFileSync(win32File, win32Patched, 'utf8')
    const win32Mod = await import(`${pathToFileURL(win32File).href}?t=1`)

    const buf = win32Mod.encodeWindowsEnvironment({
      http_proxy: 'http://old:1',
      HTTP_PROXY: 'http://new:2',
      no_proxy: 'a',
      NO_PROXY: 'b',
      Removed: 'x',
      REMOVED: void 0,
      Path: 'C:\\Windows',
      PATH: 'C:\\Windows;C:\\Tools',
    })
    const entries = buf.toString('utf16le').replace(/\0\0$/, '').split('\0')
    assert.deepEqual(entries, [
      'HTTP_PROXY=http://new:2',
      'NO_PROXY=b',
      'PATH=C:\\Windows;C:\\Tools',
    ])
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

// ---------------------------------------------------------------------------
// 11. Live module.registerHooks integration test
// ---------------------------------------------------------------------------
test('installWinDshModuleHooks intercepts real ESM import via node:module registerHooks on win32', async () => {
  const dir = makeTempDir('win-w11-reghook-')
  try {
    fs.symlinkSync(NODE_MODULES, path.join(dir, 'node_modules'))
    const targetFile = path.join(dir, '@deepseek-ai', 'dsh-claude-code-config', 'lib', 'index.js')
    fs.mkdirSync(path.dirname(targetFile), { recursive: true })
    fs.copyFileSync(path.join(NODE_MODULES, '@deepseek-ai/dsh-claude-code-config/lib/index.js'), targetFile)

    const hook = installWinDshModuleHooks({ platform: 'win32' })
    assert.equal(hook.installed, true)
    try {
      const mod = await import(`${pathToFileURL(targetFile).href}?hooked=1`)
      assert.equal(withPlatform('win32', () => mod.claudeToolName('pwsh')), 'Bash')
    } finally {
      hook.deregister()
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})
