// Wave 1 (W2) regression tests: Windows Terminal, Monitor, Preview, Chrome Bridge & DevTools MCP fixes.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { EventEmitter } from 'node:events';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { createTerminalService, terminalEnv } = require('../electron/terminal-service.cjs');
const terminalModel = await import('../electron/terminal-model.mjs');
const { startFolder } = await import('../electron/agent-tools/terminal.mjs');
const { terminalLaunches, scrubbedWindowsEnv } = require('../electron/open-terminal.cjs');
const { createMonitorService } = require('../electron/monitor-service.cjs');
const previewLaunch = await import('../electron/preview-launch.mjs');
const previewHost = await import('../electron/r3b-preview-host.mjs');
const { createPreviewService, buildServerEnv, buildServerSpawnSpec, createWindowsLogDecoder, defaultWindowsOemEncoding } = require('../electron/preview-service.cjs');
const { installNativeHost, getNativeHostStatus, parseRegDefaultValue, toPowerShellRegistryPath, queryRegistryDefaultPath, HOST_SCRIPT, REGISTRY_KEY } = require('../electron/browser/install.cjs');
const { HOST_NAME } = require('../electron/browser/protocol.cjs');
const { createDevtoolsMcp } = require('../electron/devtools-mcp/index.cjs');
const { fakeElectron, processWorld, worldOptions } = await import('./fixtures/preview-r3b-world.mjs');

const tmp = (prefix) => fs.mkdtempSync(path.join(os.tmpdir(), prefix));

// ---------------------------------------------------------------------------
// R1:D8-01 (P0): Windows ConPTY pid === 0 dynamic pid, never process.kill(0), killTree & unready close
// ---------------------------------------------------------------------------

test('R1:D8-01: closing a Windows terminal with initial pid === 0 never calls process.kill(0) and reaps late pid via killTree', async (t) => {
  const folder = fs.realpathSync(tmp('w2-d8-01-'));
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }));

  const killTreeCalls = [];
  const processKillCalls = [];
  const origProcessKill = process.kill;
  process.kill = (pid, sig) => { processKillCalls.push([pid, sig]); throw Object.assign(new Error('ESRCH'), { code: 'ESRCH' }); };
  t.after(() => { process.kill = origProcessKill; });

  // Case 1: pid stays 0 and _isReady === false (closed before ConPTY connect / first byte) -> _agent.kill() called, NEVER process.kill(0)
  let agentKilled = 0;
  let closedCalled = 0;
  const unreadyProc = {
    pid: 0,
    _isReady: false,
    _close() { closedCalled += 1; },
    _agent: { innerPid: 0, kill() { agentKilled += 1; } },
    process: 'pwsh.exe',
    write() {},
    resize() {},
    kill() { throw new Error('WindowsTerminal.kill should not be deferred when _isReady === false'); },
    onData() {},
    onExit() {},
  };

  const svc1 = createTerminalService({
    platform: 'win32',
    resolveOwner: () => folder,
    shell: '/bin/sh',
    shellProxy: null,
    baseEnv: { Path: 'C:\\Windows\\System32' },
    loadPty: () => ({ module: { spawn: () => unreadyProc } }),
    killProcessTree: (pid, signal, opts) => { killTreeCalls.push([pid, signal, opts?.platform]); return true; },
    killGraceMs: 25,
  });
  t.after(() => svc1.dispose({ timeoutMs: 20 }));

  const sender = { id: 1, send() {}, isDestroyed: () => false, once() {} };
  const tab1 = await svc1.call('create', { sessionId: 's1', cols: 80, rows: 24 }, sender);
  await svc1.call('close', { sessionId: 's1', id: tab1.id }, sender);
  await new Promise((r) => setTimeout(r, 80));
  assert.equal(agentKilled, 1, 'invokes _agent.kill() immediately for unready ConPTY');
  assert.equal(closedCalled, 1, 'invokes _close() for unready ConPTY');
  assert.deepEqual(processKillCalls, [], 'NEVER invokes process.kill(0, ...)');
  assert.deepEqual(killTreeCalls, [], 'no killTree while pid === 0');

  // Case 2: pid starts at 0 synchronously, then transitions asynchronously to 43210 before close -> dynamic getter + killTree
  let exitCb2 = null;
  const asyncPidProc = {
    pid: 0,
    process: 'pwsh.exe',
    write() {},
    resize() {},
    kill() { /* simulate slow/stuck ConPTY exit */ },
    onData() {},
    onExit(cb) { exitCb2 = cb; },
  };
  const svc2 = createTerminalService({
    platform: 'win32',
    resolveOwner: () => folder,
    shell: '/bin/sh',
    shellProxy: null,
    baseEnv: { Path: 'C:\\Windows\\System32' },
    loadPty: () => ({ module: { spawn: () => asyncPidProc } }),
    killProcessTree: (pid, signal, opts) => { killTreeCalls.push([pid, signal, opts?.platform]); return true; },
    killGraceMs: 25,
  });
  t.after(() => svc2.dispose({ timeoutMs: 20 }));

  const tab2 = await svc2.call('create', { sessionId: 's2', cols: 80, rows: 24 }, sender);
  // ConPTY connects asynchronously after spawn returns:
  asyncPidProc.pid = 43210;
  await svc2.call('close', { sessionId: 's2', id: tab2.id }, sender);
  await new Promise((r) => setTimeout(r, 70));
  assert.deepEqual(processKillCalls, [], 'never uses process.kill on Windows');
  assert.deepEqual(killTreeCalls, [[43210, 'SIGKILL', 'win32']], 'reads dynamic pid and uses killTree');
  exitCb2?.({ exitCode: 1 });

  // Case 3: closed while pid is still 0, then pid arrives 30ms later -> late-pid poller kills it with killTree
  killTreeCalls.length = 0;
  const latePidProc = {
    pid: 0,
    process: 'pwsh.exe',
    write() {},
    resize() {},
    kill() {},
    onData() {},
    onExit() {},
  };
  const svc3 = createTerminalService({
    platform: 'win32',
    resolveOwner: () => folder,
    shell: '/bin/sh',
    shellProxy: null,
    baseEnv: { Path: 'C:\\Windows\\System32' },
    loadPty: () => ({ module: { spawn: () => latePidProc } }),
    killProcessTree: (pid, signal, opts) => { killTreeCalls.push([pid, signal, opts?.platform]); return true; },
    killGraceMs: 25,
  });
  t.after(() => svc3.dispose({ timeoutMs: 20 }));

  const tab3 = await svc3.call('create', { sessionId: 's3', cols: 80, rows: 24 }, sender);
  await svc3.call('close', { sessionId: 's3', id: tab3.id }, sender);
  setTimeout(() => { latePidProc.pid = 54321; }, 25);
  await new Promise((r) => setTimeout(r, 120));
  assert.deepEqual(killTreeCalls, [[54321, 'SIGKILL', 'win32']], 'reaps late-connecting ConPTY pid via killTree');
  assert.deepEqual(processKillCalls, [], 'never calls process.kill(0, ...)');
});

test('R1:D8-01: dispose() on Windows reads live dynamic pid and uses killTree instead of process.kill', async (t) => {
  const folder = fs.realpathSync(tmp('w2-d8-01-disp-'));
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }));
  const killTreeCalls = [];
  const proc = {
    pid: 0,
    process: 'pwsh.exe',
    write() {},
    resize() {},
    kill() { /* does not immediately emit onExit */ },
    onData() {},
    onExit() {},
  };
  const svc = createTerminalService({
    platform: 'win32',
    resolveOwner: () => folder,
    shell: '/bin/sh',
    shellProxy: null,
    baseEnv: { Path: 'C:\\Windows\\System32' },
    loadPty: () => ({ module: { spawn: () => proc } }),
    killProcessTree: (pid, signal, opts) => { killTreeCalls.push([pid, signal, opts?.platform]); return true; },
    killGraceMs: 5000,
  });
  const sender = { id: 1, send() {}, isDestroyed: () => false, once() {} };
  await svc.call('create', { sessionId: 's1', cols: 80, rows: 24 }, sender);
  proc.pid = 61234;
  await svc.dispose({ timeoutMs: 30 });
  assert.deepEqual(killTreeCalls, [[61234, 'SIGKILL', 'win32']]);
});

test('R1:D8-01: interruptRun on Windows reads dynamic pid (0 -> 55111) and terminates leftover run via killTree', async (t) => {
  const folder = fs.realpathSync(tmp('w2-d8-01-intr-'));
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }));
  const killTreeCalls = [];
  const spawned = [];
  const svc = createTerminalService({
    platform: 'win32',
    resolveOwner: () => folder,
    shell: '/bin/sh',
    shellProxy: null,
    baseEnv: { Path: 'C:\\Windows\\System32' },
    loadPty: () => ({
      module: {
        spawn() {
          let onExitCb = null;
          const proc = {
            pid: 0,
            process: 'pwsh.exe',
            write() { /* ignore Ctrl-C so interruptRun escalates to SIGKILL */ },
            resize() {},
            kill() { onExitCb?.({ exitCode: 1 }); },
            onData() {},
            onExit(cb) { onExitCb = cb; },
          };
          spawned.push(proc);
          return proc;
        },
      },
    }),
    killProcessTree: (pid, signal, opts) => { killTreeCalls.push([pid, signal, opts?.platform]); return true; },
  });
  t.after(() => svc.dispose({ timeoutMs: 20 }));

  const sender = { id: 1, send() {}, isDestroyed: () => false, once() {} };
  const first = await svc.call('run', { sessionId: 's1', command: 'ping -t 127.0.0.1', cols: 80, rows: 24 }, sender);
  // Simulate ConPTY connecting asynchronously after spawn returned pid === 0:
  spawned[0].pid = 55111;
  // Wait briefly with timeout 1ms so runWaited becomes true and run is now a leftover run
  await svc.call('wait', { sessionId: 's1', id: first.id, timeoutMs: 1 }, sender);
  const second = await svc.call('run', { sessionId: 's1', command: 'echo ok', cols: 80, rows: 24 }, sender);
  assert.equal(second.interruptedPrevious, true);
  assert.deepEqual(killTreeCalls, [[55111, 'SIGKILL', 'win32']], 'interruptRun uses live dynamic pid with killTree');
});

// ---------------------------------------------------------------------------
// R1:D8-02 (P1/P0): Pre-approval Windows NTLM leak via UNC path in launch.json runtimeArgs
// ---------------------------------------------------------------------------

test('R1:D8-02: isRealpathWithin refuses Windows UNC/device paths and lexical escapes BEFORE any realpath call', async () => {
  const touched = [];
  const realpath = async (p) => { touched.push(p); return p; };

  for (const evil of [
    '\\\\attacker.example\\share',
    '//attacker.example/share',
    '\\\\?\\UNC\\attacker.example\\share',
    '\\\\.\\PhysicalDrive0',
    '\\\\?\\C:\\repo\\sub',
  ]) {
    touched.length = 0;
    const res = await previewHost.isRealpathWithin(evil, 'C:\\repo', { platform: 'win32', realpath });
    assert.equal(res, false, `refuses ${evil}`);
    assert.deepEqual(touched, [], `zero realpath calls for ${evil}`);
  }

  // Lexical escape outside root: never calls realpath on the outside target
  touched.length = 0;
  assert.equal(await previewHost.isRealpathWithin('C:\\outside\\dir', 'C:\\repo', { platform: 'win32', realpath }), false);
  assert.ok(!touched.some((p) => /outside/i.test(p)), 'never realpaths path outside root');

  // Drive root D:\ subfolder & \\?\ stripping
  const resDrive = await previewHost.isRealpathWithin('d:\\sub\\pkg', 'D:\\', {
    platform: 'win32',
    realpath: async (p) => `\\\\?\\${p.replace(/^d:/i, 'D:')}`,
  });
  assert.equal(resDrive, 'D:\\sub\\pkg');

  // Trusted UNC root allows subfolders inside the same share, refuses other shares
  touched.length = 0;
  assert.equal(await previewHost.isRealpathWithin('\\\\attacker\\evil', '\\\\fileserver\\repo', { platform: 'win32', realpath }), false);
  assert.deepEqual(touched, [], 'refuses untrusted UNC even when root is UNC');
  assert.equal(await previewHost.isRealpathWithin('\\\\fileserver\\repo\\web', '\\\\fileserver\\repo', { platform: 'win32', realpath }), '\\\\fileserver\\repo\\web');

  // FIXREV-12: Windows 8.3 short paths, \\?\ extended-length roots, device root refusal, and macOS symlink parity
  const winRealMap = new Map([
    ['c:\\users\\runneradmin\\repo', 'C:\\Users\\runneradmin\\repo'],
    ['c:\\users\\runner~1\\repo\\package.json', 'C:\\Users\\runneradmin\\repo\\package.json'],
    ['c:\\repo', '\\\\?\\C:\\repo'],
    ['c:\\repo\\package.json', '\\\\?\\C:\\repo\\package.json'],
    ['\\\\fileserver\\repo', '\\\\?\\UNC\\fileserver\\repo'],
    ['\\\\fileserver\\repo\\package.json', '\\\\?\\UNC\\fileserver\\repo\\package.json'],
  ]);
  const mapRealpath = async (p) => {
    touched.push(p);
    const key = String(p).replace(/\//g, '\\').replace(/\\+$/, (m, off) => (off <= 2 ? '\\' : '')).toLowerCase();
    const hit = winRealMap.get(key);
    if (!hit) throw Object.assign(new Error('ENOENT'), { code: 'ENOENT' });
    return hit;
  };
  assert.equal(
    await previewHost.isRealpathWithin('C:\\Users\\RUNNER~1\\repo\\package.json', 'C:\\Users\\runneradmin\\repo', { platform: 'win32', realpath: mapRealpath }),
    'C:\\Users\\runneradmin\\repo\\package.json',
    'accepts Windows 8.3 short path resolving inside root',
  );
  assert.equal(
    await previewHost.isRealpathWithin('package.json', '\\\\?\\C:\\repo', { platform: 'win32', realpath: mapRealpath }),
    'C:\\repo\\package.json',
    'accepts \\\\?\\ extended-length local root',
  );
  assert.equal(
    await previewHost.isRealpathWithin('package.json', '\\\\?\\UNC\\fileserver\\repo', { platform: 'win32', realpath: mapRealpath }),
    '\\\\fileserver\\repo\\package.json',
    'accepts \\\\?\\UNC\\ extended-length share root',
  );
  touched.length = 0;
  assert.equal(await previewHost.isRealpathWithin('a.txt', '\\\\.\\pipe\\foo', { platform: 'win32', realpath: mapRealpath }), false, 'refuses Win32 device root');
  assert.equal(await previewHost.isRealpathWithin('a.txt', '\\\\?\\Volume{12345678-1234-1234-1234-123456789abc}\\x', { platform: 'win32', realpath: mapRealpath }), false, 'refuses Win32 volume device root');
  assert.deepEqual(touched, [], 'zero realpath calls for Win32 device roots');

  // macOS /tmp -> /private/tmp symlink parity
  const darwinRealpath = async (p) => (p.startsWith('/tmp/') ? `/private${p}` : p);
  assert.equal(
    await previewHost.isRealpathWithin('/tmp/r3b-probe/package.json', '/private/tmp/r3b-probe', { platform: 'darwin', realpath: darwinRealpath }),
    '/private/tmp/r3b-probe/package.json',
    'preserves macOS /tmp -> /private/tmp symlink containment',
  );
});

// ---------------------------------------------------------------------------
// R1:D8-03 (P1) & R1:D8-10 (P2): Preview launch.json Windows env, ComSpec hijack, UTF-8 & OEM log decoder
// ---------------------------------------------------------------------------

test('R1:D8-03 & R1:D8-10: preview buildServerEnv deduplicates Path/PATH, scrubs mixed-case internals, and sets Python UTF-8 on win32', () => {
  const baseEnv = {
    Path: 'C:\\Windows\\System32',
    PATH: 'C:\\Windows\\System32;C:\\nodejs',
    ComSpec: 'C:\\Windows\\System32\\cmd.exe',
    code_desktop_secret: 'nope',
    Electron_Run_As_Node: '1',
  };
  const winEnv = buildServerEnv(baseEnv, { PATH: 'C:\\proj\\.venv\\Scripts;C:\\nodejs', Foo: 'bar' }, 3001, { platform: 'win32' });
  const pathKeys = Object.keys(winEnv).filter((k) => k.toUpperCase() === 'PATH');
  assert.equal(pathKeys.length, 1, 'exactly one PATH key');
  assert.equal(winEnv[pathKeys[0]], 'C:\\proj\\.venv\\Scripts;C:\\nodejs');
  assert.equal(winEnv.PORT, '3001');
  assert.equal(winEnv.FORCE_COLOR, '1');
  assert.equal(winEnv.PYTHONUTF8, '1');
  assert.equal(winEnv.PYTHONIOENCODING, 'utf-8');
  assert.equal(winEnv.code_desktop_secret, undefined);
  assert.equal(winEnv.Electron_Run_As_Node, undefined);

  // User config.env overrides PYTHONUTF8 / PYTHONIOENCODING cleanly without duplicates
  const customPy = buildServerEnv(baseEnv, { pythonutf8: '0', pythonioencoding: 'latin-1' }, 3001, { platform: 'win32' });
  assert.equal(Object.keys(customPy).filter((k) => k.toUpperCase() === 'PYTHONUTF8').length, 1);
  assert.equal(customPy[Object.keys(customPy).find((k) => k.toUpperCase() === 'PYTHONUTF8')], '0');

  // macOS untouched
  const macEnv = buildServerEnv({ PATH: '/usr/bin' }, { FOO: '1' }, 3000, { platform: 'darwin' });
  assert.equal(macEnv.PYTHONUTF8, undefined);
  assert.equal(macEnv.PYTHONIOENCODING, undefined);
});

test('R1:D8-03 & R1:D8-10: buildServerSpawnSpec blocks launch.json ComSpec hijack, resolves custom config.env.PATH, and prefixes chcp 65001', () => {
  const files = new Set(['C:\\proj\\.venv\\Scripts\\vite.cmd', 'C:\\nodejs\\npm.cmd']);
  const spec = buildServerSpawnSpec('vite', ['--host'], {
    cwd: 'C:\\proj',
    baseEnv: { Path: 'C:\\Windows\\System32', ComSpec: 'C:\\Windows\\System32\\cmd.exe', PATHEXT: '.COM;.EXE;.BAT;.CMD' },
    configEnv: { PATH: 'C:\\proj\\.venv\\Scripts', ComSpec: 'C:\\proj\\evil.exe' },
    port: 5173,
    platform: 'win32',
    exists: (f) => files.has(f),
  });
  assert.equal(spec.command, 'C:\\Windows\\System32\\cmd.exe', 'trusted host ComSpec used, never evil.exe from config.env');
  assert.equal(spec.options.windowsVerbatimArguments, true);
  assert.equal(spec.args[0], '/d');
  assert.equal(spec.args[3], '/c');
  assert.match(spec.args[4], /^"chcp 65001>nul 2>nul & C:\\proj\\\.venv\\Scripts\\vite\.cmd /);
});

test('R1:D8-10: createWindowsLogDecoder decodes split UTF-8 and falls back to OEM encoding for GBK cmd.exe errors', () => {
  const lines = [];
  const dec = createWindowsLogDecoder((text) => lines.push(text), { fallbackEncoding: 'gb18030' });
  // Split a 3-byte UTF-8 character ("中" = E4 B8 AD) across two chunks
  const utf8Buf = Buffer.from('启动中\n', 'utf8');
  dec.write(utf8Buf.subarray(0, 7)); // ends mid-char
  dec.write(utf8Buf.subarray(7));
  dec.end();
  assert.equal(lines.join(''), '启动中\n');

  // GBK / CP936 bytes for "'foo' 不是内部或外部命令"
  lines.length = 0;
  const gbk = Buffer.from([
    0x27, 0x66, 0x6f, 0x6f, 0x27, 0x20, // "'foo' "
    0xb2, 0xbb, 0xca, 0xc7, 0xc4, 0xda, 0xb2, 0xbf, 0xbb, 0xf2, 0xcd, 0xe2, 0xb2, 0xbf, 0xc3, 0xfc, 0xc1, 0xee,
  ]);
  const dec2 = createWindowsLogDecoder((text) => lines.push(text), { fallbackEncoding: 'gb18030' });
  dec2.write(gbk);
  dec2.end();
  assert.equal(lines.join(''), "'foo' 不是内部或外部命令");
  assert.equal(defaultWindowsOemEncoding('zh-CN'), 'gb18030');
  assert.equal(defaultWindowsOemEncoding('zh-TW'), 'big5');
  assert.equal(defaultWindowsOemEncoding('ja-JP'), 'shift_jis');
  assert.equal(defaultWindowsOemEncoding('ko-KR'), 'euc-kr');
  assert.equal(defaultWindowsOemEncoding('en-US'), 'windows-1252');
});

// ---------------------------------------------------------------------------
// R1:D8-04 & R1:D3-06 (P1): Drive roots (D:\), case/8.3 short paths, ~\ expansion, adopt
// ---------------------------------------------------------------------------

test('R1:D8-04 & R1:D3-06: agent-tools/terminal startFolder handles D:\\ roots, case/8.3 paths, and ~\\ expansion on Windows', () => {
  const realMap = new Map([
    ['d:\\', '\\\\?\\D:\\'],
    ['d:\\sub', '\\\\?\\D:\\sub'],
    ['c:\\users\\runner~1\\repo', 'C:\\Users\\runneradmin\\repo'],
    ['c:\\users\\runner~1\\repo\\src', 'C:\\Users\\runneradmin\\repo\\src'],
    ['c:\\users\\runneradmin\\repo', 'C:\\Users\\runneradmin\\repo'],
    ['c:\\users\\runneradmin\\repo\\src', 'C:\\Users\\runneradmin\\repo\\src'],
  ]);
  const realpathSync = (p) => {
    const key = String(p).replace(/\//g, '\\').toLowerCase();
    const hit = realMap.get(key);
    if (!hit) throw Object.assign(new Error('ENOENT'), { code: 'ENOENT' });
    return hit;
  };
  const statSync = () => ({ isDirectory: () => true });

  // Drive root D:\ subfolder (previously rejected by `D:\` + `\` => `D:\\`)
  assert.equal(startFolder('sub', 'D:\\', { platform: 'win32', home: 'C:\\Users\\runneradmin', realpathSync, statSync }), 'D:\\sub');
  assert.equal(startFolder('d:\\sub', 'D:\\', { platform: 'win32', home: 'C:\\Users\\runneradmin', realpathSync, statSync }), 'D:\\sub');

  // Mixed-case & 8.3 short path
  assert.equal(
    startFolder('c:\\users\\RUNNER~1\\repo\\src', 'C:\\Users\\runneradmin\\repo', { platform: 'win32', home: 'C:\\Users\\runneradmin', realpathSync, statSync }),
    'C:\\Users\\runneradmin\\repo\\src',
  );

  // ~\ Windows home expansion
  assert.equal(
    startFolder('~\\repo\\src', 'C:\\Users\\runneradmin\\repo', { platform: 'win32', home: 'C:\\Users\\runneradmin', realpathSync, statSync }),
    'C:\\Users\\runneradmin\\repo\\src',
  );

  // UNC path still refused before realpath
  assert.throws(() => startFolder('\\\\attacker\\share', 'D:\\', { platform: 'win32', home: 'C:\\Users\\runneradmin', realpathSync, statSync }), /network or device path/);

  // FIXREV-08 / FIXREV-27: injected platform='win32' with a real POSIX root on macOS/Linux keeps POSIX path resolution
  if (process.platform !== 'win32') {
    const posixRoot = tmp('w2-startfolder-posix-');
    try {
      const subDir = path.join(posixRoot, 'sub');
      fs.mkdirSync(subDir);
      const realRoot = fs.realpathSync(posixRoot);
      const realSub = fs.realpathSync(subDir);
      assert.equal(startFolder(null, posixRoot, { platform: 'win32' }), realRoot);
      assert.equal(startFolder('sub', posixRoot, { platform: 'win32' }), realSub);
      assert.equal(startFolder('~/sub', posixRoot, { platform: 'win32', home: posixRoot }), realSub);
      assert.throws(() => startFolder('\\\\attacker\\share', posixRoot, { platform: 'win32' }), /network or device path/);
    } finally {
      fs.rmSync(posixRoot, { recursive: true, force: true });
    }
  }
});

test('R1:D8-04: terminal-service create(cwd), agentFolderProblem, and adopt handle D:\\ roots and case/8.3 differences on Windows', async (t) => {
  const realMap = new Map([
    ['d:\\', '\\\\?\\D:\\'],
    ['d:\\sub', '\\\\?\\D:\\sub'],
    ['c:\\users\\runner~1\\repo', 'C:\\Users\\runneradmin\\repo'],
    ['c:\\users\\runneradmin\\repo', 'C:\\Users\\runneradmin\\repo'],
  ]);
  const realpathSync = (p) => {
    const norm = String(p).replace(/\//g, '\\').replace(/\\+$/, (m, off) => (off <= 2 ? '\\' : '')).toLowerCase();
    const hit = realMap.get(norm);
    if (!hit) throw Object.assign(new Error('ENOENT'), { code: 'ENOENT' });
    return hit;
  };
  const statSync = () => ({ isDirectory: () => true });
  const fakeProc = () => ({ pid: 1001, process: 'pwsh.exe', write() {}, resize() {}, kill() {}, onData() {}, onExit() {} });

  const svc = createTerminalService({
    platform: 'win32',
    resolveOwner: ({ sessionId, homeWorkspace }) => {
      if (sessionId === 's-drive') return 'D:\\';
      if (sessionId === 's-adopt') return 'C:\\Users\\runneradmin\\repo';
      if (homeWorkspace) return homeWorkspace;
      throw new Error('Unknown session.');
    },
    shell: '/bin/sh',
    shellProxy: null,
    baseEnv: { Path: 'C:\\Windows\\System32' },
    loadPty: () => ({ module: { spawn: fakeProc } }),
    killProcessTree: () => true,
    realpathSync,
    statSync,
  });
  t.after(() => svc.dispose({ timeoutMs: 10 }));

  const sender = { id: 1, send() {}, isDestroyed: () => false, once() {} };
  // Subfolder under drive root D:\
  const created = await svc.call('create', { sessionId: 's-drive', cwd: 'd:\\sub', cols: 80, rows: 24 }, sender);
  assert.equal(created.cwd, 'D:\\sub');

  // Agent open under drive root D:\ (passes agentFolderProblem)
  const opened = await svc.agent.open({ owner: 's-drive', sessionId: 's-drive', cwd: 'd:\\sub' });
  assert.equal(opened.cwd, 'd:\\sub');

  // New-session tab adoption across 8.3 short name + different casing + trailing slash
  await svc.call('create', { sessionId: null, homeWorkspace: 'c:\\users\\RUNNER~1\\repo\\', cols: 80, rows: 24 }, sender);
  const adopted = await svc.call('adopt', { sessionId: 's-adopt', homeWorkspace: 'c:\\users\\RUNNER~1\\repo\\' }, sender);
  assert.equal(adopted.length, 1, 'adopts terminal tab despite 8.3 / case / trailing slash difference');
  assert.equal(adopted[0].sessionId, 's-adopt');
});

// ---------------------------------------------------------------------------
// R1:D8-05 (P1): browser/install.cjs HKCU registry verification & rollback
// ---------------------------------------------------------------------------

test('R1:D8-05: Windows getNativeHostStatus verifies HKCU registry value and installNativeHost rolls back manifest if reg add fails', (t) => {
  const dir = tmp('w2-d8-05-');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const launcherPath = path.join(dir, 'native-host.cmd');
  const manifestPath = path.join(dir, `${HOST_NAME}.json`);

  // Rollback manifest when reg add fails
  assert.throws(() => installNativeHost({
    platform: 'win32',
    manifestDir: dir,
    launcherPath,
    runtime: 'C:\\Program Files\\OpenClaude Desktop\\node.exe',
    hostScript: HOST_SCRIPT,
    registry: () => { throw new Error('Access denied'); },
  }), /Access denied/);
  assert.equal(fs.existsSync(manifestPath), false, 'manifest cleaned up on reg add failure');

  // Succeed install, then test status against missing / wrong / matching (case-insensitive & localized) registry values
  installNativeHost({
    platform: 'win32',
    manifestDir: dir,
    launcherPath,
    runtime: 'C:\\Program Files\\OpenClaude Desktop\\node.exe',
    hostScript: HOST_SCRIPT,
    registry: () => {},
  });
  assert.equal(getNativeHostStatus({ platform: 'win32', manifestDir: dir, launcherPath, registryQuery: () => null }).installed, false, 'missing registry key -> not installed');
  assert.equal(getNativeHostStatus({
    platform: 'win32',
    manifestDir: dir,
    launcherPath,
    registryQuery: () => `\r\n${REGISTRY_KEY}\r\n    (Default)    REG_SZ    C:\\other\\manifest.json\r\n`,
  }).installed, false, 'registry pointing elsewhere -> not installed');
  assert.equal(getNativeHostStatus({
    platform: 'win32',
    manifestDir: dir,
    launcherPath,
    // Localized Chinese "(默认)" and swapped casing
    registryQuery: () => `\r\n${REGISTRY_KEY}\r\n    (默认)    REG_SZ    ${manifestPath.toUpperCase()}\r\n`,
  }).installed, true, 'matching registry value (case-insensitive, localized label) -> installed');

  assert.equal(parseRegDefaultValue('    (Standard)    REG_EXPAND_SZ    C:\\a\\b.json\r\n'), 'C:\\a\\b.json');

  // FIXREV-10: PowerShell Registry:: provider requires full hive names (HKEY_CURRENT_USER\..., not Registry::HKCU\...)
  assert.equal(
    toPowerShellRegistryPath(REGISTRY_KEY),
    `Registry::HKEY_CURRENT_USER\\Software\\Google\\Chrome\\NativeMessagingHosts\\${HOST_NAME}`,
  );
  assert.equal(toPowerShellRegistryPath('HKLM\\Software\\Test'), 'Registry::HKEY_LOCAL_MACHINE\\Software\\Test');
  assert.equal(toPowerShellRegistryPath('HKCR\\Test'), 'Registry::HKEY_CLASSES_ROOT\\Test');
  assert.equal(toPowerShellRegistryPath('HKU\\.DEFAULT'), 'Registry::HKEY_USERS\\.DEFAULT');
  assert.equal(toPowerShellRegistryPath('HKCC\\System'), 'Registry::HKEY_CURRENT_CONFIG\\System');

  const execCalls = [];
  const unicodeManifest = `C:\\Users\\张三\\AppData\\Roaming\\OpenClaude Desktop\\chrome-bridge\\${HOST_NAME}.json`;
  const queried = queryRegistryDefaultPath(REGISTRY_KEY, {
    expectedPath: unicodeManifest,
    exec(file, args) {
      execCalls.push([file, args]);
      if (file === 'reg') {
        return Buffer.from(`\r\n${REGISTRY_KEY}\r\n    (Default)    REG_SZ    C:\\Users\\??\\AppData\\Roaming\\OpenClaude Desktop\\chrome-bridge\\${HOST_NAME}.json\r\n`, 'utf8');
      }
      if (file === 'powershell.exe') return unicodeManifest;
      throw new Error(`unexpected exec: ${file}`);
    },
  });
  assert.equal(queried, unicodeManifest, 'PowerShell UTF-8 fallback recovers non-ASCII registry path');
  assert.equal(execCalls.length, 2);
  assert.equal(execCalls[1][0], 'powershell.exe');
  const psCommand = execCalls[1][1].at(-1);
  assert.match(psCommand, /Registry::HKEY_CURRENT_USER\\Software\\Google\\Chrome\\NativeMessagingHosts\\com\.openclaude\.chrome_bridge/);
  assert.doesNotMatch(psCommand, /Registry::HKCU\\/i, 'never emits invalid Registry::HKCU\\ syntax');
});

// ---------------------------------------------------------------------------
// R1:D8-06 (P2): cmd.exe verbatim quotes & multi-line rejection in monitor-service & terminal-service
// ---------------------------------------------------------------------------

test('R1:D8-06: cmd.exe fallback uses verbatim arguments for quotes and rejects multi-line commands in monitor and terminal services', async (t) => {
  const folder = fs.realpathSync(tmp('w2-d8-06-'));
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }));

  // monitor-service.cjs with cmd.exe
  const monCalls = [];
  const fakeSpawn = (program, args, options) => {
    const child = new EventEmitter();
    child.pid = 7001; child.exitCode = null;
    child.stdout = new EventEmitter(); child.stderr = new EventEmitter();
    child.stdout.setEncoding = () => {}; child.stderr.setEncoding = () => {};
    child.kill = () => {};
    monCalls.push({ program, args, options });
    return child;
  };
  const mon = createMonitorService({
    deliver: () => {},
    env: () => ({ ComSpec: 'C:\\Windows\\System32\\cmd.exe', Path: 'C:\\Windows\\System32', code_desktop_secret: 'x' }),
    platform: 'win32',
    shell: 'C:\\Windows\\System32\\cmd.exe',
    spawnProcess: fakeSpawn,
    killProcessTree: () => true,
  });
  t.after(() => mon.dispose({ graceMs: 10 }));

  mon.start({ sessionId: 's1', cwd: folder, command: 'node -e "console.log(1)"', description: 'quoted' });
  assert.equal(monCalls[0].options.windowsVerbatimArguments, true, 'cmd.exe monitor uses windowsVerbatimArguments');
  assert.deepEqual(monCalls[0].args, ['/d', '/s', '/c', 'chcp 65001>nul & node -e "console.log(1)"']);
  assert.equal(monCalls[0].options.env.code_desktop_secret, undefined, 'case-insensitive CODE_DESKTOP_* scrubbed in monitor');
  assert.throws(() => mon.start({ sessionId: 's1', cwd: folder, command: 'echo 1\necho 2', description: 'multi' }), /Multi-line commands/);

  // terminal-service.cjs with cmd.exe !command run
  const ptySpawns = [];
  const svc = createTerminalService({
    platform: 'win32',
    resolveOwner: () => folder,
    shell: null, // resolves to cmd.exe on macOS test host
    shellProxy: null,
    baseEnv: { Path: '' },
    loadPty: () => ({
      module: {
        spawn(shell, args, opts) {
          ptySpawns.push({ shell, args, opts });
          return { pid: 8001, process: 'cmd.exe', write() {}, resize() {}, kill() {}, onData() {}, onExit() {} };
        },
      },
    }),
    killProcessTree: () => true,
  });
  t.after(() => svc.dispose({ timeoutMs: 10 }));

  const sender = { id: 1, send() {}, isDestroyed: () => false, once() {} };
  await svc.call('run', { sessionId: 's1', command: 'node -e "console.log(1)"', cols: 80, rows: 24 }, sender);
  assert.equal(typeof ptySpawns[0].args, 'string', 'passes raw command-line string to node-pty for cmd.exe');
  assert.equal(ptySpawns[0].args, '/d /s /c "chcp 65001>nul & node -e "console.log(1)""');
  await assert.rejects(
    svc.call('run', { sessionId: 's2', command: 'echo a\necho b', cols: 80, rows: 24 }, sender),
    /Multi-line commands/,
  );
});

// ---------------------------------------------------------------------------
// R1:D8-07 (P2): UTF-8 & UTF-16 BOM in launch.json and package.json
// ---------------------------------------------------------------------------

test('R1:D8-07: UTF-8 BOM in launch.json and package.json works across parseLaunchConfig, detection, config edits, and port pinning', async (t) => {
  const dir = tmp('w2-d8-07-');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const bom = '\uFEFF';
  const launchJson = `${bom}{\n  // comment\n  "version": "0.0.1",\n  "configurations": [\n    { "name": "dev", "runtimeExecutable": "npm", "runtimeArgs": ["run", "dev"], "port": 3000 }\n  ]\n}\n`;
  const pkgJson = `${bom}${JSON.stringify({ scripts: { dev: 'vite --port 3000', start: 'next start' } })}`;

  // preview-launch.mjs pure functions
  const parsed = previewLaunch.parseLaunchConfig(launchJson, dir);
  assert.equal(parsed.error, null);
  assert.equal(parsed.configs.length, 1);
  assert.equal(parsed.configs[0].name, 'dev');
  const edited = previewLaunch.withServerConfiguration(launchJson, { name: 'api', runtimeExecutable: 'npm', runtimeArgs: ['run', 'start'], port: 4000 });
  assert.equal(edited.status, 'ok');
  assert.equal(previewLaunch.parseLaunchConfig(edited.text, dir).configs.length, 2);
  const toggled = previewLaunch.withAutoVerify(launchJson, false);
  assert.equal(previewLaunch.parseLaunchConfig(toggled, dir).autoVerify, false);

  // On-disk BOM files in preview-service.cjs & r3b-preview-host.mjs
  fs.mkdirSync(path.join(dir, '.claude'), { recursive: true });
  fs.writeFileSync(path.join(dir, '.claude', 'launch.json'), Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from(launchJson.slice(1), 'utf8')]));
  fs.writeFileSync(path.join(dir, 'package.json'), Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from(pkgJson.slice(1), 'utf8')]));

  assert.equal(await previewHost.readText(path.join(dir, 'package.json')), pkgJson.slice(1), 'readText strips UTF-8 BOM');
  // UTF-16LE BOM too (PowerShell 5.1 Out-File)
  const utf16File = path.join(dir, 'utf16.json');
  fs.writeFileSync(utf16File, Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from('{"scripts":{"dev":"vite"}}', 'utf16le')]));
  assert.equal(await previewHost.readText(utf16File), '{"scripts":{"dev":"vite"}}');

  // Port pinning inspection on BOM package.json
  const world = processWorld();
  const ports = previewHost.createPreviewPortHost({ registry: () => [], netApi: world.net, wait: async () => {}, logger: { warn() {} } });
  const retarget = await ports.portRetargetability({ name: 'dev', command: 'npm', args: ['run', 'dev'], cwd: dir, port: 3000 }, dir, true);
  assert.equal(retarget.portRetargetable, false, 'detected pinned --port 3000 inside BOM package.json');

  // Preview service launchInfo, preview-detect, preview-use-server, preview-auto-verify
  const fake = fakeElectron();
  const svc = createPreviewService({ ...worldOptions(world), electron: fake.electron, getSession: (id) => (id === 's1' ? { id, cwd: dir } : null), logger: { warn() {}, info() {} } });
  t.after(() => svc.dispose({ graceMs: 10 }));
  const sender = fake.sender();
  assert.equal(svc.launchInfo(dir).configs.length, 1);
  const candidates = await svc.call(sender, 'preview-detect', { sessionId: 's1' });
  assert.ok(candidates.some((c) => c.name === 'start'), 'detected start script from BOM package.json');
  const added = await svc.call(sender, 'preview-use-server', { sessionId: 's1', candidate: candidates.find((c) => c.name === 'start') });
  assert.equal(added.ok, true);
  const av = await svc.call(sender, 'preview-auto-verify', { sessionId: 's1', enabled: false });
  assert.equal(av.launch.autoVerify, false);
});

// ---------------------------------------------------------------------------
// R1:D8-08 (P2): terminal-model commandProblem() Windows backslash paths
// ---------------------------------------------------------------------------

test('R1:D8-08: commandProblem allows Windows backslash paths on win32 while preserving POSIX rules on darwin', () => {
  for (const ok of [
    'dir C:\\',
    'cd D:\\',
    'ls C:\\Users\\',
    'cd "C:\\Program Files\\"',
    'dir "D:\\My App\\"',
    'echo "a`"b"',
    'Get-ChildItem C:\\Windows\\System32\\',
  ]) {
    assert.equal(terminalModel.commandProblem(ok, { platform: 'win32' }), null, `win32 accepts: ${ok}`);
  }
  assert.match(String(terminalModel.commandProblem('cd "C:\\Program Files', { platform: 'win32' })), /unclosed quote/);
  assert.match(String(terminalModel.commandProblem('Get-ChildItem `', { platform: 'win32' })), /continuation/);
  assert.match(String(terminalModel.commandProblem('echo hi ^', { platform: 'win32' })), /continuation/);
  assert.match(String(terminalModel.commandProblem('dir |', { platform: 'win32' })), /operator/);

  // macOS/POSIX unchanged
  assert.match(String(terminalModel.commandProblem('ls \\', { platform: 'darwin' })), /continuation/);
  assert.match(String(terminalModel.commandProblem('echo "hi\\"', { platform: 'darwin' })), /unclosed quote/);
});

// ---------------------------------------------------------------------------
// R1:D8-09, R2:24, R3:10 (P2): open-terminal.cjs & terminal-service.cjs env scrubbing & proxy dedup
// ---------------------------------------------------------------------------

test('R1:D8-09 & R3:10: open-terminal.cjs scrubs saved API keys and CODE_DESKTOP_*/ELECTRON_* case-insensitively on Windows', () => {
  const dirty = {
    LOCALAPPDATA: 'C:\\Users\\me\\AppData\\Local',
    ComSpec: 'C:\\Windows\\System32\\cmd.exe',
    Path: 'C:\\Windows\\System32',
    PATH: 'C:\\Windows\\System32;C:\\nodejs',
    DeepSeek_Api_Key: 'sk-secret',
    deepseek_base_url: 'https://relay.example',
    Code_Desktop_Core_Patches: '1',
    CODE_DESKTOP_PROVIDER_KEY_FOO: 'secret-foo',
    Electron_Run_As_Node: '1',
    CUSTOM_SECRET: 'top-secret',
    USER_KEEP: 'hello',
  };
  const launches = terminalLaunches('C:\\work', { platform: 'win32', env: dirty, strip: ['CUSTOM_SECRET'], exists: () => true });
  assert.equal(launches.length, 2);
  for (const launch of launches) {
    const e = launch.options.env;
    assert.ok(e, 'provides scrubbed env');
    assert.equal(e.USER_KEEP, 'hello');
    for (const leaked of ['DeepSeek_Api_Key', 'DEEPSEEK_API_KEY', 'deepseek_base_url', 'Code_Desktop_Core_Patches', 'CODE_DESKTOP_PROVIDER_KEY_FOO', 'Electron_Run_As_Node', 'CUSTOM_SECRET']) {
      assert.equal(e[leaked], undefined, `stripped ${leaked}`);
    }
    assert.equal(Object.keys(e).filter((k) => k.toUpperCase() === 'PATH').length, 1, 'deduplicates Path/PATH');
  }
  const clean = scrubbedWindowsEnv(dirty);
  assert.equal(clean.DeepSeek_Api_Key, undefined);
  assert.equal(clean.Code_Desktop_Core_Patches, undefined);
});

test('R2:24 & R3:10: terminalEnv scrubs mixed-case secrets and deduplicates proxy env keys on Windows', () => {
  const env = terminalEnv({
    Path: 'C:\\Windows\\System32',
    DeepSeek_Api_Key: 'sk-secret',
    code_desktop_token: 'tok',
    electron_run_as_node: '1',
    Http_Proxy: 'http://127.0.0.1:7890',
    No_Proxy: 'corp.local',
  }, {
    platform: 'win32',
    strip: ['DEEPSEEK_API_KEY'],
    appendPath: ['C:\\Users\\me\\AppData\\Roaming\\OpenClaude Desktop\\terminal-bin'],
  });

  assert.equal(env.DeepSeek_Api_Key, undefined);
  assert.equal(env.code_desktop_token, undefined);
  assert.equal(env.electron_run_as_node, undefined);
  const noProxyKeys = Object.keys(env).filter((k) => k.toUpperCase() === 'NO_PROXY');
  assert.equal(noProxyKeys.length, 1, 'single NO_PROXY key (no NO_PROXY + no_proxy duplicate)');
  assert.match(env[noProxyKeys[0]], /corp\.local/, 'preserves mixed-case No_Proxy entries');
  assert.match(env[noProxyKeys[0]], /127\.0\.0\.1/, 'appends loopback bypass');
  assert.equal(env.NODE_USE_ENV_PROXY, '1', 'recognizes mixed-case Http_Proxy');
  assert.equal(Object.keys(env).filter((k) => k.toUpperCase() === 'HTTP_PROXY').length, 1);
});

// ---------------------------------------------------------------------------
// R2:08 (P1): devtools-mcp/index.cjs disabled gating & launch.mjs CODE_DESKTOP_* scrubbing
// ---------------------------------------------------------------------------

function wsUpgradeStatus(port, pathname) {
  return new Promise((resolve) => {
    const req = http.request({
      host: '127.0.0.1',
      port,
      path: pathname,
      headers: {
        Connection: 'Upgrade',
        Upgrade: 'websocket',
        'Sec-WebSocket-Version': '13',
        'Sec-WebSocket-Key': 'dGhlIHNhbXBsZSBub25jZQ==',
      },
    });
    req.on('upgrade', (res, socket) => { socket.destroy(); resolve(res.statusCode); });
    req.on('response', (res) => { res.resume(); resolve(res.statusCode); });
    req.on('error', () => resolve('error'));
    req.end();
  });
}

test('R2:08 & FIXREV-11: devtools-mcp omits WS secret when disabled, supports re-enabling after one-time start, strips stale case-variants, and launch.mjs scrubs CODE_DESKTOP_*', async (t) => {
  let enabled = false;
  const fakePreview = { devtools: { targets: () => [], onChange: () => () => {}, onMessage: () => () => {} } };
  const mcp = createDevtoolsMcp({
    previewService: fakePreview,
    enabled: () => enabled,
    command: process.execPath,
    runAsNode: true,
    script: '/fake/chrome-devtools-mcp.js',
    platform: 'win32',
    logger: { warn() {} },
  });
  t.after(() => mcp.stop());

  // Simulate main.cjs launchPrepared: start() runs ONCE at first core spawn even when Preview starts disabled.
  const ep = await mcp.start();
  assert.ok(ep?.wsEndpoint, 'loopback proxy starts once during launch preparation');
  assert.equal(await wsUpgradeStatus(ep.port, `/devtools/browser/${ep.token}`), 403, 'proxy refuses connections while Preview is disabled');
  assert.equal(mcp.serverDefinition(), null, 'withholds server definition while disabled');
  assert.deepEqual(mcp.launchEnv(), {}, 'withholds WS secret from launchEnv while disabled');
  assert.deepEqual(mcp.codexArgs(), [], 'withholds WS secret from codexArgs while disabled');
  const wrappedDisabled = mcp.wrapLaunch(() => ({ env: { code_desktop_devtools_mcp_server: 'stale', KEEP: '1' }, codexArgs: [] }))();
  assert.equal(wrappedDisabled.env.code_desktop_devtools_mcp_server, undefined, 'removes stale case-variant when disabled');
  assert.equal(wrappedDisabled.env.CODE_DESKTOP_DEVTOOLS_MCP_SERVER, undefined);
  assert.deepEqual(wrappedDisabled.codexArgs, []);
  assert.equal(wrappedDisabled.env.KEEP, '1');

  // Re-enable WITHOUT calling start() again (matching main.cjs memoized launchPrepared) -> works immediately!
  enabled = true;
  assert.equal(mcp.serverDefinition()?.name, 'chrome-devtools');
  assert.ok(mcp.launchEnv().CODE_DESKTOP_DEVTOOLS_MCP_SERVER, 'exposes server definition immediately on re-enable');
  assert.ok(mcp.codexArgs().length > 0, 'exposes codexArgs immediately on re-enable');
  const wrappedEnabled = mcp.wrapLaunch(() => ({ env: { KEEP: '1' }, codexArgs: [] }))();
  assert.ok(wrappedEnabled.env.CODE_DESKTOP_DEVTOOLS_MCP_SERVER);
  assert.equal(await wsUpgradeStatus(ep.port, `/devtools/browser/${ep.token}`), 101, 'proxy accepts connections once enabled');

  // Toggling off again hides definition and refuses connections immediately
  enabled = false;
  assert.equal(mcp.serverDefinition(), null);
  assert.deepEqual(mcp.launchEnv(), {});
  assert.deepEqual(mcp.codexArgs(), []);
  assert.equal(await wsUpgradeStatus(ep.port, `/devtools/browser/${ep.token}`), 403);

  // launch.mjs scrubs CODE_DESKTOP_* (case-insensitively) before importing target script (FIXREV-09: resolved via import.meta.url)
  const dir = tmp('w2-r2-08-');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const probe = path.join(dir, 'probe.mjs');
  fs.writeFileSync(probe, 'console.log(JSON.stringify(Object.keys(process.env).filter(k => /code_desktop/i.test(k))));\n');
  const launchScript = fileURLToPath(new URL('../electron/devtools-mcp/launch.mjs', import.meta.url));
  const stdout = execFileSync(process.execPath, [launchScript, probe], {
    env: {
      PATH: process.env.PATH,
      CODE_DESKTOP_DEVTOOLS_MCP_SERVER: '{"secret":"ws://127.0.0.1/tok"}',
      code_desktop_agent_tools_token: 'abc',
      KEEP_ME: 'ok',
    },
    encoding: 'utf8',
  });
  assert.deepEqual(JSON.parse(stdout.trim()), [], 'launch.mjs removes all CODE_DESKTOP_* env vars before target executes');
});
