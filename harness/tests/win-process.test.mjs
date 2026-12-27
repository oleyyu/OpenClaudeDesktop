// The bridges' Windows process helpers (src/win-process.js, one copy per bridge). Everything runs with an injected
// platform / file check / spawn, so nothing here starts a process or needs Windows.
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { EventEmitter } from 'node:events'
import {
  deleteEnvKey, escapeArgument, getEnvValue, isOwnElectron, killTree, launchEnv, normalizeWinEnv, npmShimTarget,
  parentWatch, pathKey, platformSpawn, POWERSHELL_EXIT_EPILOGUE, POWERSHELL_PREAMBLE, resolveWindowsCommand, setEnvKey,
  windowsPowerShell, windowsShell, windowsSpawn,
} from '../packages/acp-bridge/src/win-process.js'

const COPIES = ['acp-bridge', 'opencode-bridge', 'zcode-bridge'].map((name) => new URL(`../packages/${name}/src/win-process.js`, import.meta.url))
const FILES = new Set([
  'C:\\npm\\npx.cmd',
  'C:\\npm\\npm.cmd',
  'C:\\Users\\me\\AppData\\Roaming\\npm\\codex.cmd',
  'C:\\Tools\\rg.exe',
  'C:\\Tools\\run.bat',
  'D:\\w\\node_modules\\.bin\\tsc.cmd',
  'C:\\Program Files\\PowerShell\\7\\pwsh.exe',
])
const exists = (file) => FILES.has(file)
const ENV = { Path: 'C:\\Windows;"C:\\npm";C:\\Tools', PATHEXT: '.COM;.EXE;.BAT;.CMD' }

// Minimal cmd.exe caret-unescaping pass (outside double quotes, `^X` becomes literal `X`). Used to verify that
// double-escaped arguments survive pass 1 (outer cmd.exe /d /s /v:off /c) without leaving unescaped quotes or `&`.
function simulateCmdPass(line) {
  let out = ''
  let inQuotes = false
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (!inQuotes && ch === '^' && i + 1 < line.length) {
      out += line[++i]
      continue
    }
    if (ch === '"') inQuotes = !inQuotes
    out += ch
  }
  return { out, inQuotes }
}

test('every bridge carries the same win-process.js (a bridge ships alone, so none imports another)', () => {
  const [first, ...rest] = COPIES.map((url) => fs.readFileSync(url, 'utf8'))
  for (const text of rest) assert.equal(text, first)
})

test('resolveWindowsCommand: PATH (spelled Path, quoted dirs) × PATHEXT, relative and absolute names', () => {
  assert.equal(resolveWindowsCommand('npx', { env: ENV, exists }), 'C:\\npm\\npx.cmd')
  assert.equal(resolveWindowsCommand('rg', { env: ENV, exists }), 'C:\\Tools\\rg.exe')
  assert.equal(resolveWindowsCommand('rg.exe', { env: ENV, exists }), 'C:\\Tools\\rg.exe')
  assert.equal(resolveWindowsCommand('node_modules\\.bin\\tsc', { env: ENV, cwd: 'D:\\w', exists }), 'D:\\w\\node_modules\\.bin\\tsc.cmd')
  assert.equal(resolveWindowsCommand('C:/npm/npx', { env: ENV, exists }), 'C:\\npm\\npx.cmd')
  assert.equal(resolveWindowsCommand('missing', { env: ENV, exists }), null)
  assert.equal(resolveWindowsCommand('', { env: ENV, exists }), null)
})

test('resolveWindowsCommand: picks LAST Path/PATH override, case-insensitive PATHEXT, and quoted PATH entries with semicolons', () => {
  const files = new Set([
    'C:\\venv\\Scripts\\mcp-tool.exe',
    'C:\\Program Files\\a;b\\bin\\tool.cmd',
    'C:\\Program Files\\nodejs\\npm.cmd',
  ])
  const has = (file) => files.has(file)
  const overridden = { Path: 'C:\\Windows\\System32', PATH: 'C:\\venv\\Scripts;C:\\Windows\\System32', pathext: '.EXE;.CMD' }
  assert.equal(resolveWindowsCommand('mcp-tool', { env: overridden, exists: has }), 'C:\\venv\\Scripts\\mcp-tool.exe')

  // Quoted directory containing a semicolon and empty quoted segments do not corrupt lookup.
  const quoted = { Path: '""; ; "C:\\Program Files\\a;b\\bin";"C:\\Program Files\\nodejs"' }
  assert.equal(resolveWindowsCommand('tool', { env: quoted, exists: has }), 'C:\\Program Files\\a;b\\bin\\tool.cmd')
  assert.equal(resolveWindowsCommand('npm', { env: quoted, exists: has }), 'C:\\Program Files\\nodejs\\npm.cmd')
})

test('pathKey / getEnvValue / setEnvKey / deleteEnvKey / normalizeWinEnv: case-insensitive on win32, exact elsewhere', () => {
  assert.equal(pathKey({ Path: 'C:\\old', PATH: 'C:\\new' }), 'PATH')
  assert.equal(pathKey({ PATH: 'C:\\first', Path: 'C:\\second' }), 'Path')
  assert.equal(pathKey({}), 'PATH')

  const dup = { Path: 'C:\\old', PATH: 'C:\\new', ComSpec: 'C:\\old\\cmd.exe', COMSPEC: 'C:\\new\\cmd.exe' }
  assert.equal(getEnvValue(dup, 'PATH', 'win32'), 'C:\\new')
  assert.equal(getEnvValue(dup, 'path', 'win32'), 'C:\\new')
  assert.equal(getEnvValue(dup, 'ComSpec', 'win32'), 'C:\\new\\cmd.exe')
  assert.equal(getEnvValue(dup, 'Path', 'darwin'), 'C:\\old')
  assert.equal(getEnvValue(dup, 'PATH', 'darwin'), 'C:\\new')
  assert.equal(getEnvValue(dup, 'path', 'darwin'), undefined)

  const winTarget = { Path: 'C:\\old', path: 'C:\\older', FOO: '1' }
  setEnvKey(winTarget, 'PATH', 'C:\\updated', 'win32')
  assert.deepEqual(winTarget, { path: 'C:\\updated', FOO: '1' })
  setEnvKey(winTarget, 'PATH', 'C:\\v2', 'win32')
  assert.equal(getEnvValue(winTarget, 'PATH', 'win32'), 'C:\\v2')
  assert.equal(Object.keys(winTarget).filter((k) => k.toUpperCase() === 'PATH').length, 1)
  setEnvKey(winTarget, 'PATH', undefined, 'win32')
  assert.deepEqual(winTarget, { FOO: '1' })

  const macTarget = { Path: 'a', PATH: 'b' }
  setEnvKey(macTarget, 'PATH', 'c', 'darwin')
  assert.deepEqual(macTarget, { Path: 'a', PATH: 'c' })
  deleteEnvKey(macTarget, 'PATH', 'darwin')
  assert.deepEqual(macTarget, { Path: 'a' })

  const winDel = { Path: 'a', PATH: 'b', path: 'c', KEEP: '1' }
  deleteEnvKey(winDel, 'path', 'win32')
  assert.deepEqual(winDel, { KEEP: '1' })

  const norm = normalizeWinEnv({ Path: 'C:\\old', FOO: '1', PATH: 'C:\\new', Drop: 'x', DROP: undefined }, 'win32')
  assert.deepEqual(norm, { FOO: '1', PATH: 'C:\\new' })
  assert.equal(normalizeWinEnv(dup, 'darwin'), dup)
})

test('windowsSpawn: an .exe runs directly, ALL .cmd/.bat double-escape under cmd.exe /d /s /v:off /c; unchanged off Windows', () => {
  const exe = windowsSpawn('rg', ['x'], { env: ENV }, { platform: 'win32', exists })
  assert.equal(exe.command, 'C:\\Tools\\rg.exe')
  assert.deepEqual(exe.args, ['x'])
  assert.equal(exe.options.windowsHide, true)
  assert.equal(exe.options.windowsVerbatimArguments, undefined)

  // Global npx.cmd: double-escaped + /v:off (same as node_modules\.bin shims).
  const cmd = windowsSpawn('npx', ['-y', 'a b&c'], { env: { ...ENV, ComSpec: 'C:\\Windows\\System32\\cmd.exe' } }, { platform: 'win32', exists })
  assert.equal(cmd.command, 'C:\\Windows\\System32\\cmd.exe')
  assert.deepEqual(cmd.args, ['/d', '/s', '/v:off', '/c', '"C:\\npm\\npx.cmd ^^^"-y^^^" ^^^"a^^^ b^^^&c^^^""'])
  assert.equal(cmd.options.windowsVerbatimArguments, true)
  assert.equal(cmd.options.windowsHide, true)

  // node_modules\.bin shim also double-escapes with /v:off.
  const shim = windowsSpawn('node_modules\\.bin\\tsc', ['%P%'], { env: ENV, cwd: 'D:\\w' }, { platform: 'win32', exists })
  assert.deepEqual(shim.args.slice(0, 4), ['/d', '/s', '/v:off', '/c'])
  assert.equal(shim.args[4], '"D:\\w\\node_modules\\.bin\\tsc.cmd ^^^"^^^%P^^^%^^^""')

  // .bat files also double-escape with /v:off.
  const bat = windowsSpawn('run', ['a&b'], { env: ENV }, { platform: 'win32', exists })
  assert.deepEqual(bat.args.slice(0, 4), ['/d', '/s', '/v:off', '/c'])
  assert.equal(bat.args[4], '"C:\\Tools\\run.bat ^^^"a^^^&b^^^""')

  // Unknown name: passed through, so spawn still reports ENOENT.
  assert.equal(windowsSpawn('nope', [], { env: ENV }, { platform: 'win32', exists }).command, 'nope')

  const mac = windowsSpawn('npx', ['-y'], { env: ENV }, { platform: 'darwin', exists })
  assert.deepEqual(mac, { command: 'npx', args: ['-y'], options: { env: ENV } })
})

test('windowsSpawn P0 regression: global codex.cmd/npm.cmd, trailing dots/spaces, embedded quotes + &calc, !VAR!, and CR/LF', () => {
  const codexPath = 'C:\\Users\\me\\AppData\\Roaming\\npm\\codex.cmd'
  const tomlArg = 'mcp_servers.code_desktop.command="C:\\Program Files (x86)\\OpenClaude\\node.exe"'
  const injectArg = 'model_providers.custom={base_url="https://host/v1?a=1&calc.exe",bang="!PATH!"}'
  const newlineArg = 'line1\r\n&calc.exe\n|whoami\r&echo'

  const launch = windowsSpawn(codexPath, ['-c', tomlArg, '-c', injectArg, newlineArg], { env: ENV }, { platform: 'win32', exists })
  assert.deepEqual(launch.args.slice(0, 4), ['/d', '/s', '/v:off', '/c'])
  const rawLine = launch.args[4]
  assert.equal(/[\r\n]/.test(rawLine), false, 'raw CR/LF must never reach cmd.exe /c')

  // Simulate pass 1 (outer cmd.exe /d /s /v:off /c stripping outer quotes and one caret layer):
  const inner = rawLine.slice(1, -1)
  const pass1 = simulateCmdPass(inner)
  assert.equal(pass1.inQuotes, false, 'pass 1 must stay out of quote mode')
  // Every quote and `&` after pass 1 is STILL caret-escaped for pass 2 inside codex.cmd!
  assert.ok(pass1.out.includes('^&calc.exe'), pass1.out)
  assert.ok(pass1.out.includes('^!PATH^!'), pass1.out)
  assert.ok(pass1.out.includes('^(x86^)'), pass1.out)

  // Trailing dots and spaces on .cmd/.bat paths still route through cmd.exe with double-escaping.
  for (const variant of [`${codexPath}.`, `${codexPath} `, `${codexPath}. . `]) {
    const trailing = windowsSpawn(variant, ['k="v&calc"'], { env: ENV }, { platform: 'win32', exists: (f) => f === variant || FILES.has(f) })
    assert.equal(trailing.command, 'cmd.exe')
    assert.deepEqual(trailing.args.slice(0, 4), ['/d', '/s', '/v:off', '/c'])
    assert.ok(trailing.args[4].startsWith(`"${codexPath} `), trailing.args[4])
    assert.ok(trailing.args[4].includes('^^^&calc'), trailing.args[4])
  }

  // Global npm.cmd also double-escapes.
  const npm = windowsSpawn('npm', ['run', 'a="b&calc"'], { env: ENV }, { platform: 'win32', exists })
  assert.deepEqual(npm.args.slice(0, 4), ['/d', '/s', '/v:off', '/c'])
  assert.ok(npm.args[4].includes('^^^&calc'), npm.args[4])
})

test('windowsSpawn normalizes duplicate Path/PATH keys in options.env on win32 without mutating caller env', () => {
  const callerEnv = { Path: 'C:\\Windows', PATH: 'C:\\npm;C:\\Windows', ComSpec: 'C:\\old\\cmd.exe', COMSPEC: 'C:\\Windows\\System32\\cmd.exe' }
  const launch = windowsSpawn('npx', ['-y'], { env: callerEnv }, { platform: 'win32', exists })
  assert.equal(launch.command, 'C:\\Windows\\System32\\cmd.exe')
  assert.ok(launch.args[4].startsWith('"C:\\npm\\npx.cmd '))
  assert.equal('Path' in launch.options.env, false)
  assert.equal(launch.options.env.PATH, 'C:\\npm;C:\\Windows')
  assert.equal('ComSpec' in launch.options.env, false)
  assert.equal(launch.options.env.COMSPEC, 'C:\\Windows\\System32\\cmd.exe')
  // Caller object untouched.
  assert.equal(callerEnv.Path, 'C:\\Windows')
})

test('escapeArgument: quotes, trailing backslashes, cmd metacharacters, and CR/LF sanitization', () => {
  assert.equal(escapeArgument('say "hi"'), '^"say^ \\^"hi\\^"^"')
  assert.equal(escapeArgument('a\\'), '^"a\\\\^"')
  assert.equal(escapeArgument('plain'), '^"plain^"')
  assert.equal(escapeArgument('a\nb'), '^"a^ b^"')
  assert.equal(escapeArgument('a\r\nb'), '^"a^ b^"')
  assert.equal(escapeArgument('a\rb', true), '^^^"a^^^ b^^^"')
})

test('launchEnv / isOwnElectron: ELECTRON_RUN_AS_NODE only for this same Electron; untouched without Electron', () => {
  const deps = { electron: '39.0.0', execPath: 'C:\\Program Files\\OpenClaude\\OpenClaude.exe', platform: 'win32' }
  assert.equal(isOwnElectron('c:/program files/openclaude/openclaude.exe', deps), true)
  assert.equal(isOwnElectron('C:\\Tools\\rg.exe', deps), false)
  assert.equal(isOwnElectron(deps.execPath, { ...deps, electron: undefined }), false)
  const env = { ELECTRON_RUN_AS_NODE: '1', PATH: 'x' }
  assert.deepEqual(launchEnv('C:\\Tools\\electron.exe', env, deps), { PATH: 'x' })
  assert.deepEqual(launchEnv(deps.execPath, { PATH: 'x' }, deps), { PATH: 'x', ELECTRON_RUN_AS_NODE: '1' })
  assert.equal(launchEnv('anything', env, { electron: '' }), env)
  // Deduplicates Path/PATH on win32 in launchEnv.
  assert.deepEqual(launchEnv('C:\\Tools\\rg.exe', { Path: 'old', PATH: 'new', ELECTRON_RUN_AS_NODE: '1' }, deps), { PATH: 'new' })
  // platformSpawn: the env first, then the Windows resolution.
  const launch = platformSpawn('rg', [], { env: { ...ENV, ELECTRON_RUN_AS_NODE: '1' } }, { ...deps, exists })
  assert.equal(launch.command, 'C:\\Tools\\rg.exe')
  assert.equal('ELECTRON_RUN_AS_NODE' in launch.options.env, false)
})

test('killTree: taskkill /T /F on Windows (no signal), nothing for a bad pid', () => {
  const calls = []
  const run = (...args) => { calls.push(args.slice(0, 3)) }
  assert.equal(killTree(1234, 'SIGKILL', { platform: 'win32', run }), true)
  assert.deepEqual(calls, [['taskkill', ['/pid', '1234', '/T', '/F'], { windowsHide: true }]])
  assert.equal(killTree(0, 'SIGKILL', { platform: 'win32', run }), false)
  assert.equal(killTree(-5, 'SIGKILL', { platform: 'win32', run }), false)
  assert.equal(calls.length, 1)
})

test('windowsPowerShell / windowsShell: pwsh 7 first, last PATH override, Bypass, UTF-8 preamble, and exit-code preservation', () => {
  const env = { ProgramFiles: 'C:\\Program Files', SystemRoot: 'C:\\Windows', Path: 'C:\\Windows' }
  assert.equal(windowsPowerShell({ env, exists }), 'C:\\Program Files\\PowerShell\\7\\pwsh.exe')
  assert.equal(windowsPowerShell({ env, exists: () => false }), 'C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe')
  assert.equal(windowsPowerShell({ env: { ...env, ProgramFiles: 'E:\\PF', Path: 'E:\\pw' }, exists: (file) => file === 'E:\\pw\\pwsh.exe' }), 'E:\\pw\\pwsh.exe')
  // Respects last PATH override and quoted PATH entries.
  assert.equal(
    windowsPowerShell({
      env: { programfiles: 'E:\\PF', systemroot: 'E:\\Win', Path: 'C:\\old', PATH: '"E:\\custom;pw"' },
      exists: (file) => file === 'E:\\custom;pw\\pwsh.exe',
    }),
    'E:\\custom;pw\\pwsh.exe',
  )

  const shell = windowsShell('git status', { env, exists })
  assert.equal(shell.command, 'C:\\Program Files\\PowerShell\\7\\pwsh.exe')
  assert.deepEqual(shell.args.slice(0, 6), ['-NoLogo', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command'])
  assert.equal(shell.args[6], `${POWERSHELL_PREAMBLE}$global:LASTEXITCODE = 0\ngit status\n${POWERSHELL_EXIT_EPILOGUE}`)

  // Trailing comment in user command cannot swallow the exit-code epilogue (separated by newline).
  const commented = windowsShell('rg foo # check matches', { env, exists })
  const lines = commented.args[6].split('\n')
  assert.equal(lines[1], 'rg foo # check matches')
  assert.equal(lines[2], POWERSHELL_EXIT_EPILOGUE)
})

test('npmShimTarget: both cmd-shim forms, executables, non-shims and missing targets', () => {
  const modern = '@ECHO off\r\nGOTO start\r\n:find_dp0\r\nSET dp0=%~dp0\r\nEXIT /b\r\n:start\r\nSETLOCAL\r\nCALL :find_dp0\r\n"%_prog%"  "%dp0%\\node_modules\\@google\\gemini-cli\\dist\\index.js" %*\r\n'
  const old = '@IF EXIST "%~dp0\\node.exe" (\r\n  "%~dp0\\node.exe"  "%~dp0\\node_modules\\kimi\\cli.js" %*\r\n)'
  const binary = '"%dp0%\\node_modules\\zcode\\bin\\zcode.exe" %*'
  const files = new Set(['C:\\npm\\node_modules\\@google\\gemini-cli\\dist\\index.js', 'C:\\npm\\node_modules\\kimi\\cli.js', 'C:\\npm\\node_modules\\zcode\\bin\\zcode.exe'])
  const texts = { 'C:\\npm\\gemini.cmd': modern, 'C:\\npm\\kimi.cmd': old, 'C:\\npm\\zcode.cmd': binary, 'C:\\npm\\other.cmd': '@echo hi' }
  const read = (file) => { if (!(file in texts)) throw new Error('ENOENT'); return texts[file] }
  const deps = { read, exists: (file) => files.has(file) }
  assert.deepEqual(npmShimTarget('C:\\npm\\gemini.cmd', deps), { file: 'C:\\npm\\node_modules\\@google\\gemini-cli\\dist\\index.js', node: true })
  assert.deepEqual(npmShimTarget('C:\\npm\\kimi.cmd', deps), { file: 'C:\\npm\\node_modules\\kimi\\cli.js', node: true })
  assert.deepEqual(npmShimTarget('C:\\npm\\zcode.cmd', deps), { file: 'C:\\npm\\node_modules\\zcode\\bin\\zcode.exe', node: false })
  assert.equal(npmShimTarget('C:\\npm\\other.cmd', deps), null)
  assert.equal(npmShimTarget('C:\\npm\\gone.cmd', deps), null)
  assert.equal(npmShimTarget('C:\\npm\\gemini.exe', deps), null)
  assert.equal(npmShimTarget('C:\\npm\\gemini.cmd', { read, exists: () => false }), null)
})

const fakeChild = () => {
  const child = new EventEmitter()
  child.lines = []
  child.stdin = Object.assign(new EventEmitter(), { write: (line) => child.lines.push(line), unref: () => { child.stdinUnref = true } })
  child.unref = () => { child.unref = true }
  return child
}

test('parentWatch: one hidden, unref\'d sentinel on Windows, fed +pid / -pid; a no-op elsewhere', () => {
  const spawned = []
  const child = fakeChild()
  const spawn = (...args) => { spawned.push(args); return child }
  const watch = parentWatch({ platform: 'win32', execPath: 'C:\\App\\App.exe', electron: '39.0.0', spawn })
  assert.equal(spawned.length, 0, 'nothing starts before the first watch')
  watch.unwatch(10)
  watch.watch(10)
  watch.watch(11)
  watch.unwatch(10)
  watch.watch(-1)
  assert.equal(spawned.length, 1)
  const [command, args, options] = spawned[0]
  assert.equal(command, 'C:\\App\\App.exe')
  assert.equal(args[0], '-e')
  assert.match(args[1], /taskkill/)
  assert.equal(options.windowsHide, true)
  assert.equal(options.env.ELECTRON_RUN_AS_NODE, '1')
  assert.deepEqual(options.stdio, ['pipe', 'ignore', 'ignore'])
  assert.deepEqual(child.lines, ['+10\n', '+11\n', '-10\n'])
  assert.equal(child.stdinUnref, true)
  assert.equal(watch.process, child)

  // A failed start never retries (and never throws).
  const failing = parentWatch({ platform: 'win32', execPath: 'x', spawn: () => { throw new Error('EPERM') } })
  failing.watch(5); failing.watch(6)
  assert.equal(failing.process, null)

  const mac = parentWatch({ platform: 'darwin', spawn: () => assert.fail('no sentinel off Windows') })
  mac.watch(10); mac.unwatch(10)
  assert.equal(mac.process, null)
})

test('the sentinel script parses as JavaScript and ends every still-listed tree when its stdin ends', async () => {
  const child = fakeChild()
  parentWatch({ platform: 'win32', execPath: 'x', electron: '', spawn: (...args) => { child.args = args; return child } }).watch(1)
  const source = child.args[1][1]
  // Run it against a fake process / require: taskkill calls are recorded instead of made.
  const killed = []
  const stdin = new EventEmitter()
  stdin.setEncoding = () => {}
  const fakeProcess = { stdin, exit: (code) => { killed.push(`exit ${code}`) } }
  const fakeRequire = () => ({ execFileSync: (file, args) => { killed.push(`${file} ${args.join(' ')}`) } })
  new Function('process', 'require', source)(fakeProcess, fakeRequire)
  stdin.emit('data', '+10\n+11\n-1')
  stdin.emit('data', '0\n+12\n')
  stdin.emit('end')
  stdin.emit('close')
  assert.deepEqual(killed, ['taskkill /pid 11 /T /F', 'taskkill /pid 12 /T /F', 'exit 0'])
})
