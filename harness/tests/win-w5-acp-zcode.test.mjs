import test from 'node:test'
import assert from 'node:assert/strict'
import EventEmitter from 'node:events'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import {
  stripWinExtendedPrefix,
  isDevicePath,
  isUncPath,
  pathKey,
  remotePathRefused,
  realPath,
  insideRoots,
  pathsOf,
  decide,
  sessionGrant,
} from '../packages/acp-bridge/src/permissions.js'
import { ClientServices } from '../packages/acp-bridge/src/client-services.js'
import { ThreadProjector } from '../packages/acp-bridge/src/projection.js'
import { detectAdapter } from '../packages/acp-bridge/src/agents/index.js'
import { createOverlay, settleOverlay, overlayMarker } from '../packages/acp-bridge/src/overlay.js'
import { readJsonFile, writeJsonFile } from '../packages/acp-bridge/src/catalog.js'
import { noBrowserShim, withoutBrowser } from '../packages/acp-bridge/src/no-browser.js'
import { renameSyncRetry } from '../packages/acp-bridge/src/store.js'
import antigravity, {
  antigravityConfigDir,
  credScopeFile,
  clearAntigravityRateLimitCache,
} from '../packages/acp-bridge/src/agents/antigravity.js'

const mkTmp = (prefix = 'w5-acp-') => fs.mkdtempSync(path.join(os.tmpdir(), prefix))

// ---------------------------------------------------------------------------
// R1:D4-09 — Windows case/separator-insensitive pathKey, insideRoots, approvedPaths, sessionGrant
// ---------------------------------------------------------------------------
test('R1:D4-09: pathKey and insideRoots compare Windows paths case/separator-insensitively and handle D:\\ drive root', () => {
  assert.equal(stripWinExtendedPrefix('\\\\?\\C:\\Users\\Alice\\file.txt'), 'C:\\Users\\Alice\\file.txt')
  assert.equal(stripWinExtendedPrefix('\\\\?\\UNC\\corp\\share\\a.txt'), '\\\\corp\\share\\a.txt')
  assert.equal(stripWinExtendedPrefix('\\\\.\\PhysicalDrive0'), '\\\\.\\PhysicalDrive0')

  assert.equal(pathKey('C:/Users/Alice/Repo/', 'win32'), 'c:\\users\\alice\\repo')
  assert.equal(pathKey('c:\\USERS\\alice\\repo', 'win32'), 'c:\\users\\alice\\repo')
  assert.equal(pathKey('D:\\', 'win32'), 'd:\\')
  assert.equal(pathKey('d:/', 'win32'), 'd:\\')

  // Case + slash differences inside workspace root
  assert.equal(
    insideRoots(['c:/users/ALICE/repo/src/app.js'], ['C:\\Users\\Alice\\Repo'], { platform: 'win32' }),
    true,
  )
  // Drive root D:\ must NOT double separator into d:\\
  assert.equal(
    insideRoots(['d:/project/file.ts'], ['D:\\'], { platform: 'win32' }),
    true,
  )
  assert.equal(
    insideRoots(['D:\\'], ['d:/'], { platform: 'win32' }),
    true,
  )
  assert.equal(
    insideRoots(['E:\\project\\file.ts'], ['D:\\'], { platform: 'win32' }),
    false,
  )
  // Prefix collision must NOT match sibling directory
  assert.equal(
    insideRoots(['C:\\Users\\Alice\\Repo2\\a.js'], ['C:\\Users\\Alice\\Repo'], { platform: 'win32' }),
    false,
  )
  // macOS remains case-sensitive
  assert.equal(
    insideRoots(['/Users/alice/repo/a.js'], ['/Users/Alice/repo'], { platform: 'darwin' }),
    false,
  )
})

test('R1:D4-09: sessionGrant normalizes Windows casing and slashes in execute/edit grant keys', () => {
  const g1 = sessionGrant(
    { kind: 'execute', rawInput: { command: 'npm test', cwd: 'C:\\Users\\Alice\\Repo' } },
    { cwd: 'C:\\Users\\Alice\\Repo', roots: ['C:\\Users\\Alice\\Repo'], platform: 'win32' },
  )
  const g2 = sessionGrant(
    { kind: 'execute', rawInput: { command: 'npm test', cwd: 'c:/users/ALICE/repo/' } },
    { cwd: 'c:\\users\\alice\\repo', roots: ['c:/users/alice/repo'], platform: 'win32' },
  )
  assert.equal(g1.grantable, true)
  assert.equal(g1.key, g2.key)

  const e1 = sessionGrant(
    { kind: 'edit', name: 'write_file', rawInput: { path: 'c:/users/ALICE/repo/a.js' } },
    { cwd: 'C:\\Users\\Alice\\Repo', roots: [], platform: 'win32' },
  )
  const e2 = sessionGrant(
    { kind: 'edit', name: 'write_file', rawInput: { path: 'C:\\Users\\Alice\\Repo\\b.js' } },
    { cwd: 'c:\\users\\alice\\repo', roots: [], platform: 'win32' },
  )
  assert.equal(e1.grantable, true)
  assert.equal(e1.key, e2.key)
})

// ---------------------------------------------------------------------------
// R2:11 — Windows UNC/device path guards BEFORE any fs call
// ---------------------------------------------------------------------------
test('R2:11: remotePathRefused refuses Windows UNC/device/extended paths and allows only trusted share subpaths', () => {
  for (const dangerous of [
    '\\\\attacker\\share\\secret.txt',
    '//attacker/share/secret.txt',
    '\\\\?\\UNC\\attacker\\share\\secret.txt',
    '\\\\?\\C:\\Windows\\win.ini',
    '\\\\.\\PhysicalDrive0',
    '//./pipe/docker_engine',
    '\\\\?\\Volume{01234567-89ab-cdef-0123-456789abcdef}\\a',
  ]) {
    assert.equal(
      remotePathRefused(dangerous, { base: 'C:\\Users\\Alice\\Repo', roots: ['C:\\Users\\Alice\\Repo'], platform: 'win32' }),
      true,
      `expected refused: ${dangerous}`,
    )
  }

  assert.equal(isDevicePath('\\\\.\\COM1', 'win32'), true)
  assert.equal(isDevicePath('\\\\?\\pipe\\foo', 'win32'), true)
  assert.equal(isDevicePath('\\\\?\\C:\\foo', 'win32'), false)
  assert.equal(isUncPath('//server/share/a', 'win32'), true)

  // Local path allowed
  assert.equal(remotePathRefused('C:\\Users\\Alice\\Repo\\a.js', { base: 'C:\\Users\\Alice\\Repo', platform: 'win32' }), false)

  // UNC path inside a trusted UNC workspace root is allowed; sibling share is refused
  assert.equal(
    remotePathRefused('\\\\corp\\share\\repo\\src\\a.js', { base: '\\\\corp\\share\\repo', platform: 'win32' }),
    false,
  )
  assert.equal(
    remotePathRefused('\\\\corp\\share\\other\\a.js', { base: '\\\\corp\\share\\repo', platform: 'win32' }),
    true,
  )
  assert.equal(
    remotePathRefused('\\\\evil\\share\\a.js', { base: '\\\\corp\\share\\repo', platform: 'win32' }),
    true,
  )

  // macOS unchanged: leading // is just a POSIX path
  assert.equal(remotePathRefused('//server/share/file', { base: '/Users/alice', platform: 'darwin' }), false)
})

test('R2:11: insideRoots, realPath, decide, and sessionGrant NEVER call fs on refused Windows UNC/device paths', () => {
  let fsTouched = 0
  const spyFs = {
    realpathSync: Object.assign(
      () => { fsTouched += 1; throw new Error('must not touch fs') },
      { native: () => { fsTouched += 1; throw new Error('must not touch fs') } },
    ),
    statSync: () => { fsTouched += 1; throw new Error('must not touch fs') },
    readFileSync: () => { fsTouched += 1; throw new Error('must not touch fs') },
  }

  const unc = '\\\\attacker\\share\\leak.txt'
  const dev = '\\\\.\\PhysicalDrive0'

  assert.equal(insideRoots([unc], ['C:\\Users\\Alice\\Repo'], { platform: 'win32', fsModule: spyFs }), false)
  assert.equal(insideRoots([dev], ['C:\\Users\\Alice\\Repo'], { platform: 'win32', fsModule: spyFs }), false)
  assert.equal(realPath(unc, { platform: 'win32', fsModule: spyFs }), unc)

  // decide() denies UNC/device even in bypass, plan, readOnly, and READ_KINDS!
  for (const mode of ['bypass', 'auto', 'ask', 'acceptEdits', 'plan', 'readOnly']) {
    for (const kind of ['read', 'search', 'edit', 'other']) {
      assert.equal(
        decide({ mode, kind, paths: [unc], roots: ['C:\\Users\\Alice\\Repo'], sandboxed: false, platform: 'win32' }),
        'deny',
        `decide(${mode}, ${kind}) must deny UNC`,
      )
    }
  }

  // sessionGrant() returns non-grantable WITHOUT calling statSync/readFileSync/realpathSync!
  const readGrant = sessionGrant(
    { kind: 'read', name: 'read_file', rawInput: { path: unc } },
    { cwd: 'C:\\Users\\Alice\\Repo', roots: [], platform: 'win32', fsModule: spyFs },
  )
  assert.deepEqual(readGrant, { key: null, grantable: false })

  const execGrant = sessionGrant(
    { kind: 'execute', name: 'bash', rawInput: { command: 'dir', cwd: '//attacker/share' } },
    { cwd: 'C:\\Users\\Alice\\Repo', roots: [], platform: 'win32', fsModule: spyFs },
  )
  assert.deepEqual(execGrant, { key: null, grantable: false })

  const editGrant = sessionGrant(
    { kind: 'edit', name: 'write_file', rawInput: { path: dev } },
    { cwd: 'C:\\Users\\Alice\\Repo', roots: [], platform: 'win32', fsModule: spyFs },
  )
  assert.deepEqual(editGrant, { key: null, grantable: false })

  assert.equal(fsTouched, 0, 'ZERO fs calls should occur for refused UNC/device paths')
  assert.deepEqual(pathsOf({ rawInput: { path: '//attacker/share/a.txt' } }, 'C:\\Users\\Alice', { platform: 'win32' }), ['//attacker/share/a.txt'])
})

test('R2:11: ClientServices.readTextFile and writeTextFile reject Windows UNC/device paths before any fs access', async () => {
  const dir = mkTmp('w5-cs-')
  try {
    const services = new ClientServices({
      platform: 'win32',
      profileFile: path.join(dir, 'agent.sb'),
      thread: () => ({ cwd: 'C:\\Users\\Alice\\Repo', permission: { mode: 'bypass', writableRoots: [] }, approvedPaths: new Map() }),
    })

    for (const bad of ['\\\\attacker\\share\\a.txt', '//attacker/share/a.txt', '\\\\?\\UNC\\attacker\\share\\a.txt', '\\\\.\\NUL']) {
      await assert.rejects(() => services.readTextFile({ path: bad }), /Refusing network or device path/)
      await assert.rejects(() => services.writeTextFile({ path: bad, content: 'x' }), /Refusing network or device path/)
    }

    // Even in Plan mode, writeTextFile refuses UNC before insideRoots/realPath
    const planServices = new ClientServices({
      platform: 'win32',
      profileFile: path.join(dir, 'agent.sb'),
      thread: () => ({ cwd: 'C:\\Users\\Alice\\Repo', permission: { mode: 'plan', writableRoots: [] } }),
    })
    await assert.rejects(() => planServices.writeTextFile({ path: '\\\\attacker\\share\\plan.md', content: 'x' }), /Refusing network or device path/)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

// ---------------------------------------------------------------------------
// R1:D4-15 — ClientServices.killAll() waits for taskkill on win32 + bridgeWatch
// ---------------------------------------------------------------------------
test('R1:D4-15: ClientServices watches child PIDs and killAll awaits async taskkill /T /F before fallback SIGKILL on win32', async () => {
  const dir = mkTmp('w5-killall-')
  try {
    const watched = []
    const unwatched = []
    const events = []
    let finishTaskkill = null

    class FakeChild extends EventEmitter {
      constructor(pid) {
        super()
        this.pid = pid
        this.stdout = new EventEmitter()
        this.stderr = new EventEmitter()
      }
      kill(sig) {
        events.push(`child.kill:${sig}`)
      }
    }

    let childRef = null
    const services = new ClientServices({
      platform: 'win32',
      profileFile: path.join(dir, 'agent.sb'),
      thread: () => ({ cwd: dir, permission: { mode: 'auto', writableRoots: [] } }),
      watch: {
        watch: (pid) => watched.push(pid),
        unwatch: (pid) => unwatched.push(pid),
      },
      spawn: () => {
        childRef = new FakeChild(999999) // non-existent PID, ensures no real process is touched
        return childRef
      },
      taskkill: (cmd, args, opts, cb) => {
        events.push(`taskkill:${args.join(' ')}`)
        finishTaskkill = () => {
          events.push('taskkill:done')
          childRef.stdout.emit('end')
          childRef.stderr.emit('end')
          childRef.emit('exit', 1, null)
          childRef.emit('close', 1, null)
          cb(null, '', '')
        }
      },
    })

    const { terminalId } = services.create({ command: 'echo hi', args: ['hi'] })
    assert.ok(terminalId)
    assert.deepEqual(watched, [999999])

    const killAllPromise = services.killAll(500)
    await new Promise((r) => setTimeout(r, 40))

    // Crucial: while taskkill is still running, child.kill('SIGKILL') must NOT have fired!
    assert.deepEqual(events, ['taskkill:/pid 999999 /T /F'])
    assert.equal(typeof finishTaskkill, 'function')

    finishTaskkill()
    await killAllPromise

    assert.deepEqual(events, ['taskkill:/pid 999999 /T /F', 'taskkill:done'])
    assert.deepEqual(unwatched, [999999])
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

// ---------------------------------------------------------------------------
// R1:D4-10 — projection.js diffChanged() emits valid a/<path> b/<path> on Windows
// ---------------------------------------------------------------------------
test('R1:D4-10: ThreadProjector.diffChanged emits leading slash after a/b for Windows drive paths', () => {
  const projector = new ThreadProjector({ threadId: 't1', cwd: 'C:\\Users\\Alice\\proj' })
  projector.startTurn({ id: 'turn-1', input: [{ type: 'text', text: 'edit' }] })
  const call = {
    toolCallId: 'call-1',
    title: 'edit_file',
    kind: 'edit',
    status: 'in_progress',
    rawInput: {
      Path: 'C:\\Users\\Alice\\proj\\foo.js',
      Target: 'const a = 1',
      Replacement: 'const a = 2',
    },
  }
  projector.apply({ sessionUpdate: 'tool_call', ...call })
  const notes = projector.apply({ sessionUpdate: 'tool_call_update', toolCallId: 'call-1', status: 'completed' })
  const diffNote = notes.find((n) => n.method === 'turn/diff/updated')
  assert.ok(diffNote)
  assert.match(diffNote.params.diff, /^diff --git a\/C:\\Users\\Alice\\proj\\foo\.js b\/C:\\Users\\Alice\\proj\\foo\.js\n/)
  assert.match(diffNote.params.diff, /--- a\/C:\\Users\\Alice\\proj\\foo\.js\n/)
  assert.match(diffNote.params.diff, /\+\+\+ b\/C:\\Users\\Alice\\proj\\foo\.js\n/)
  assert.doesNotMatch(diffNote.params.diff, /aC:\\/)
})

// ---------------------------------------------------------------------------
// R1:D4-17 — agents/index.js detectAdapter() passes unwrapped program.binary
// ---------------------------------------------------------------------------
test('R1:D4-17: detectAdapter passes unwrapped .js target (program.binary) instead of raw .cmd shim to node --help', () => {
  const seen = []
  const adapter = detectAdapter(
    {
      CODE_DESKTOP_AGENT_BINARY: 'C:\\Users\\Alice\\AppData\\Roaming\\npm\\custom-agent.cmd',
      CODE_DESKTOP_NODE_BINARY: 'C:\\Program Files\\nodejs\\node.exe',
    },
    {
      platform: 'win32',
      shimTarget: (shim) => {
        assert.equal(shim, 'C:\\Users\\Alice\\AppData\\Roaming\\npm\\custom-agent.cmd')
        return { file: 'C:\\Users\\Alice\\AppData\\Roaming\\npm\\node_modules\\pkg\\cli.js', node: true }
      },
      exists: () => false,
      execFileSync: (cmd, args) => {
        seen.push({ cmd, args })
        return 'Usage of agy - Antigravity CLI'
      },
    },
  )
  assert.equal(adapter?.id, 'antigravity')
  assert.equal(seen.length, 1)
  assert.equal(seen[0].cmd, 'C:\\Program Files\\nodejs\\node.exe')
  assert.deepEqual(seen[0].args, ['C:\\Users\\Alice\\AppData\\Roaming\\npm\\node_modules\\pkg\\cli.js', '--help'])
})

// ---------------------------------------------------------------------------
// R1:D4-19 — overlay.js Windows junction / hardlink / copy fallback
// ---------------------------------------------------------------------------
test('R1:D4-19: overlay.js uses junction for dirs, hardlink/copy fallback on file symlink EPERM, and settles back cleanly', () => {
  const root = mkTmp('w5-overlay-')
  try {
    const realHome = path.join(root, 'real')
    const overlayDir = path.join(root, 'overlay')
    fs.mkdirSync(path.join(realHome, 'plugins'), { recursive: true })
    fs.writeFileSync(path.join(realHome, 'plugins', 'p.txt'), 'plugin-data')
    fs.writeFileSync(path.join(realHome, 'creds.json'), JSON.stringify({ token: 'abc' }))
    fs.writeFileSync(path.join(realHome, 'copied.json'), JSON.stringify({ existing: 1 }))

    const symlinkTypes = []
    const eperm = () => Object.assign(new Error('EPERM'), { code: 'EPERM' })
    const exdev = () => Object.assign(new Error('EXDEV'), { code: 'EXDEV' })

    const fakeFs = {
      ...fs,
      symlinkSync: (target, dest, type) => {
        symlinkTypes.push({ dest: path.basename(dest), type })
        if (type === 'junction') {
          // Simulate Windows junction via real symlink on macOS
          return fs.symlinkSync(target, dest)
        }
        throw eperm()
      },
      linkSync: (src, dest) => {
        if (path.basename(dest) === 'copied.json') throw exdev()
        return fs.linkSync(src, dest)
      },
    }

    createOverlay(realHome, overlayDir, {
      files: { 'nested\\SYSTEM.md': 'custom prompt' },
      settle: true,
      platform: 'win32',
      fsOps: fakeFs,
    })

    // Directory used junction
    assert.ok(symlinkTypes.some((e) => e.dest === 'plugins' && e.type === 'junction'))
    assert.equal(fs.readFileSync(path.join(overlayDir, 'plugins', 'p.txt'), 'utf8'), 'plugin-data')
    // Backslash replaced file path worked
    assert.equal(fs.readFileSync(path.join(overlayDir, 'nested', 'SYSTEM.md'), 'utf8'), 'custom prompt')
    // creds.json fell back to hardlink (same inode!)
    assert.equal(fs.lstatSync(path.join(overlayDir, 'creds.json')).ino, fs.lstatSync(path.join(realHome, 'creds.json')).ino)
    // copied.json fell back to copy and was recorded in marker
    assert.equal(fs.readFileSync(path.join(overlayDir, 'copied.json'), 'utf8'), JSON.stringify({ existing: 1 }))
    const marker = JSON.parse(fs.readFileSync(overlayMarker(overlayDir), 'utf8'))
    assert.deepEqual(marker.copied, ['copied.json'])

    // Modify copied.json in overlay and create a brand new file; settleOverlay should sync both back without throwing EPERM!
    fs.writeFileSync(path.join(overlayDir, 'copied.json'), JSON.stringify({ added: 2 }))
    fs.writeFileSync(path.join(overlayDir, 'fresh.txt'), 'new-content')
    settleOverlay(realHome, overlayDir, null, { platform: 'win32', fsOps: fakeFs })

    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(realHome, 'copied.json'), 'utf8')), { existing: 1, added: 2 })
    assert.equal(fs.readFileSync(path.join(realHome, 'fresh.txt'), 'utf8'), 'new-content')
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

// ---------------------------------------------------------------------------
// R1:D4-21 — catalog.js UTF-8 BOM handling
// ---------------------------------------------------------------------------
test('R1:D4-21: catalog.js readJsonFile and writeJsonFile handle UTF-8 BOM JSON and JSONC files', () => {
  const dir = mkTmp('w5-bom-')
  try {
    const plain = path.join(dir, 'settings.json')
    fs.writeFileSync(plain, '\uFEFF{"mcpServers":{"demo":{"command":"node"}}}\n', 'utf8')
    assert.deepEqual(readJsonFile(plain, null), { mcpServers: { demo: { command: 'node' } } })

    const jsonc = path.join(dir, 'comments.json')
    fs.writeFileSync(jsonc, '\uFEFF{\n  // user comment\n  "theme": "dark",\n}\n', 'utf8')
    assert.deepEqual(readJsonFile(jsonc, null), { theme: 'dark' })

    writeJsonFile(jsonc, { theme: 'light' })
    const updated = fs.readFileSync(jsonc, 'utf8')
    assert.match(updated, /\/\/ user comment/)
    assert.deepEqual(readJsonFile(jsonc, null), { theme: 'light' })
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

// ---------------------------------------------------------------------------
// R2:35 — no-browser.js and antigravity.js launch() on Windows
// ---------------------------------------------------------------------------
test('R2:35: no-browser.js and antigravity.launch avoid POSIX shims, %TEMP% leaks, and duplicate PATH keys on Windows', () => {
  assert.equal(noBrowserShim({ platform: 'win32' }), null)
  const nb = withoutBrowser({ Path: 'C:\\Windows\\System32' }, { platform: 'win32' })
  assert.equal(nb.BROWSER, 'none')
  assert.equal(nb.Path, 'C:\\Windows\\System32')
  assert.equal(Object.prototype.hasOwnProperty.call(nb, 'PATH'), false)

  const launch = antigravity.launch({ env: { Path: 'C:\\Windows\\System32' }, platform: 'win32' }, {})
  assert.equal(launch.env.BROWSER, 'none')
  assert.equal(Object.prototype.hasOwnProperty.call(launch.env, 'PATH'), false)
})

// ---------------------------------------------------------------------------
// R1:D4-13 — antigravity.js backgroundProcesses / stopBackground / stopAllBackground on Windows
// ---------------------------------------------------------------------------
test('R1:D4-13: antigravity backgroundProcesses marks tasks non-stoppable and stopBackground does not falsely hide them on win32', () => {
  const thread = {
    id: 'thread-1',
    cwd: 'C:\\Users\\Alice\\Repo',
    agyPlatform: 'win32',
    host: { exited: false, child: { pid: 1234 } },
    agyHost: null,
    agyBackground: new Map([
      ['bg-1', { command: 'npm run dev', ended: false, startedAt: 1000 }],
    ]),
  }
  thread.agyHost = thread.host

  const listed = antigravity.backgroundProcesses(thread, { platform: 'win32' })
  assert.equal(listed.length, 1)
  assert.equal(listed[0].stoppable, false)

  const stopped = antigravity.stopBackground(thread, 'bg-1')
  assert.equal(stopped, false)
  assert.equal(thread.agyBackground.get('bg-1').ended, false, 'still-running task must NOT be marked ended')

  antigravity.stopAllBackground(thread)
  assert.equal(thread.agyBackground.get('bg-1').ended, false)
})

// ---------------------------------------------------------------------------
// R1:D4-14 — antigravity.js credScopeFile() and agentPaths() on Windows
// ---------------------------------------------------------------------------
test('R1:D4-14: antigravityConfigDir, credScopeFile, and agentPaths use %APPDATA%\\antigravity on win32 and ~/Library on darwin', () => {
  const winEnv = { APPDATA: 'C:\\Users\\Alice\\AppData\\Roaming', USERPROFILE: 'C:\\Users\\Alice' }
  assert.equal(antigravityConfigDir(winEnv, 'win32'), 'C:\\Users\\Alice\\AppData\\Roaming\\antigravity')
  assert.equal(credScopeFile(winEnv, 'win32'), 'C:\\Users\\Alice\\AppData\\Roaming\\antigravity\\credential-user-scope')
  const winPaths = antigravity.agentPaths(winEnv, 'win32')
  assert.ok(winPaths.includes('C:\\Users\\Alice\\AppData\\Roaming\\antigravity'))
  assert.ok(winPaths.includes('C:\\Users\\Alice\\.gemini\\antigravity-cli'))
  assert.ok(!winPaths.some((p) => p.includes('Library')))

  const macEnv = { HOME: '/Users/alice' }
  assert.equal(credScopeFile(macEnv, 'darwin'), '/Users/alice/Library/Application Support/antigravity/credential-user-scope')
})

// ---------------------------------------------------------------------------
// R1:D4-03 — antigravity.js startLogin on Windows (no symlinkSync, pure-ASCII browser.cmd, URL/fallback capture)
// ---------------------------------------------------------------------------
test('R1:D4-03: antigravity.startLogin on win32 avoids symlinkSync, uses pure-ASCII browser.cmd, captures stderr URL or waits cleanly', async () => {
  const stateDir = mkTmp('w5-login-')
  try {
    // 1. URL captured via capture file (simulating browser.cmd writing url.txt)
    let capturedHostOpts = null
    let resolveAuth = null
    class FakeHostCapture {
      constructor(opts) {
        capturedHostOpts = opts
        this.stderr = ''
        this.exited = false
      }
      async start() {}
      call(method) {
        assert.equal(method, 'authenticate')
        return new Promise((resolve) => { resolveAuth = resolve })
      }
      async stop() { this.exited = true }
      stderrTail() { return '' }
    }

    const doneEvents = []
    const startPromise = antigravity.startLogin(
      {
        stateDir,
        platform: 'win32',
        env: { Path: 'C:\\Windows\\System32' },
        commandLine: (args) => ({ command: 'C:\\agy\\agy.exe', args }),
        AgentHost: FakeHostCapture,
        winLoginWaitLoops: 10,
        winLoginPollMs: 10,
      },
      { onDone: (ok, err) => doneEvents.push({ ok, err }) },
    )

    // Wait briefly for host to start, then verify created files and write url.txt
    await new Promise((r) => setTimeout(r, 25))
    assert.ok(capturedHostOpts)
    // Pure-ASCII browser.cmd, NO POSIX open/xdg-open
    assert.match(capturedHostOpts.env.BROWSER, /browser\.cmd$/)
    assert.equal(fs.existsSync(path.join(capturedHostOpts.cwd, 'xdg-open')), false)
    assert.equal(fs.existsSync(path.join(capturedHostOpts.cwd, 'open')), false)
    const cmdText = fs.readFileSync(capturedHostOpts.env.BROWSER, 'utf8')
    assert.match(cmdText, /^[\x00-\x7f]*$/, 'browser.cmd must be pure ASCII')
    assert.equal(Object.prototype.hasOwnProperty.call(capturedHostOpts.env, 'PATH'), false, 'must keep Path key without duplicate PATH')
    assert.ok(capturedHostOpts.env.Path.includes(';C:\\Windows\\System32'))

    fs.writeFileSync(capturedHostOpts.env.OPENCLAUDE_LOGIN_CAPTURE_FILE, 'https://accounts.google.com/o/oauth2/auth?client_id=1&scope=openid\n')
    const result = await startPromise
    assert.equal(result.url, 'https://accounts.google.com/o/oauth2/auth?client_id=1&scope=openid')
    assert.equal(result.codeDesktop, undefined)
    resolveAuth()
    await new Promise((r) => setTimeout(r, 20))
    assert.deepEqual(doneEvents, [{ ok: true, err: undefined }])

    // 2. Native Windows browser launch (agy does not write capture or stderr) -> returns openedByAgent: true cleanly
    let resolveAuth2 = null
    class FakeHostNativeBrowser {
      constructor() {
        this.stderr = ''
        this.exited = false
      }
      async start() {}
      call() { return new Promise((resolve) => { resolveAuth2 = resolve }) }
      async stop() { this.exited = true }
      stderrTail() { return '' }
    }
    const doneEvents2 = []
    const nativeRes = await antigravity.startLogin(
      {
        stateDir,
        platform: 'win32',
        env: { Path: 'C:\\Windows\\System32' },
        commandLine: (args) => ({ command: 'C:\\agy\\agy.exe', args }),
        AgentHost: FakeHostNativeBrowser,
        winLoginWaitLoops: 2,
        winLoginPollMs: 5,
      },
      { onDone: (ok, err) => doneEvents2.push({ ok, err }) },
    )
    assert.equal(nativeRes.url, 'https://accounts.google.com/')
    assert.deepEqual(nativeRes.codeDesktop, { openedByAgent: true })
    resolveAuth2()
    await new Promise((r) => setTimeout(r, 20))
    assert.deepEqual(doneEvents2, [{ ok: true, err: undefined }])
  } finally {
    fs.rmSync(stateDir, { recursive: true, force: true })
  }
})

// ---------------------------------------------------------------------------
// R1:D4-06 — antigravity.js usage check uses platformSpawn, windowsHide, bridgeWatch, killTree
// ---------------------------------------------------------------------------
test('R1:D4-06: antigravity.rateLimits spawns agy -p /usage via platformSpawn (windowsHide, .cmd) and terminates with killTree on win32', async () => {
  const home = mkTmp('w5-usage-')
  try {
    const credDir = path.join(home, '.gemini', 'antigravity-cli', 'cache')
    fs.mkdirSync(credDir, { recursive: true })
    fs.writeFileSync(path.join(credDir, 'onboarding.json'), JSON.stringify({ onboardingComplete: true }))

    const spawnCalls = []
    const watched = []
    const unwatched = []
    const killed = []

    class FakeUsageChild extends EventEmitter {
      constructor(pid) {
        super()
        this.pid = pid
        this.exitCode = null
        this.signalCode = null
        this.stdout = new EventEmitter()
        this.stdout.unref = () => {}
        this.stdout.destroy = () => { this.stdout.destroyed = true }
      }
      unref() {}
      kill() { killed.push('single-pid-kill') }
    }

    const ctx = {
      platform: 'win32',
      env: { HOME: home, ComSpec: 'C:\\Windows\\System32\\cmd.exe' },
      exists: (f) => /agy\.cmd$/i.test(f),
      commandLine: (args) => ({ command: 'C:\\Users\\Alice\\AppData\\Roaming\\npm\\agy.cmd', args }),
      watch: { watch: (pid) => watched.push(pid), unwatch: (pid) => unwatched.push(pid) },
      taskkill: (cmd, args) => { killed.push([cmd, ...args]) },
      spawn: (cmd, args, opts) => {
        spawnCalls.push({ cmd, args, opts })
        const child = new FakeUsageChild(88811)
        // Emit valid TSV usage output right after listeners attach (triggers early killChild=true)
        setTimeout(() => {
          child.stdout.emit('data', Buffer.from('Gemini Models\t5-hour\t80%\t2099-01-01T00:00:00Z\n'))
          setTimeout(() => {
            child.exitCode = 0
            child.emit('exit', 0, null)
            child.emit('close', 0, null)
          }, 80)
        }, 10)
        return child
      },
    }

    clearAntigravityRateLimitCache(ctx)
    const snap = await antigravity.rateLimits(ctx, { force: true })
    assert.ok(snap, 'expected parsed rate limit snapshot')
    assert.equal(spawnCalls.length, 1)
    assert.equal(spawnCalls[0].cmd, 'C:\\Windows\\System32\\cmd.exe')
    assert.equal(spawnCalls[0].opts.windowsHide, true)
    assert.equal(spawnCalls[0].opts.windowsVerbatimArguments, true)
    assert.deepEqual(watched, [88811])
    assert.ok(killed.some((entry) => Array.isArray(entry) && entry[0] === 'taskkill' && entry.includes('88811') && entry.includes('/T')))
    await new Promise((r) => setTimeout(r, 120))
    assert.deepEqual(unwatched, [88811])
  } finally {
    fs.rmSync(home, { recursive: true, force: true })
  }
})

// ---------------------------------------------------------------------------
// renameSyncRetry in store.js
// ---------------------------------------------------------------------------
test('renameSyncRetry retries transient EPERM/EBUSY/EACCES on win32 and does not retry on darwin', () => {
  let attempts = 0
  const waits = []
  renameSyncRetry('a', 'b', {
    platform: 'win32',
    delays: [5, 10, 20],
    wait: (ms) => waits.push(ms),
    rename: () => {
      attempts += 1
      if (attempts < 3) throw Object.assign(new Error('EBUSY'), { code: 'EBUSY' })
    },
  })
  assert.equal(attempts, 3)
  assert.deepEqual(waits, [5, 10])

  let macAttempts = 0
  assert.throws(() => {
    renameSyncRetry('a', 'b', {
      platform: 'darwin',
      delays: [5, 10],
      wait: () => {},
      rename: () => {
        macAttempts += 1
        throw Object.assign(new Error('EBUSY'), { code: 'EBUSY' })
      },
    })
  }, /EBUSY/)
  assert.equal(macAttempts, 1)
})
