import { registerCodexPack } from './codex-pack.mjs';
registerCodexPack();

import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import EventEmitter from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const {
  createAntigravityCloudService,
  buildCloudEnv,
  fitWindowsCloudArgs,
  createBridgeDir,
} = require('../electron/antigravity-cloud-service.cjs');
const { windowsSpawn } = require('../electron/process-tree.cjs');
const {
  findAgyBinary,
  createAgyRunner,
} = require('../electron/antigravity-wakeup.cjs');
const { createCoreManager } = require('../electron/core-manager.cjs');

const mkTmp = (prefix = 'w5-app-') => fs.mkdtempSync(path.join(os.tmpdir(), prefix));

// ---------------------------------------------------------------------------
// R1:D4-02 — Antigravity Cloud stopProc() dynamic pid + no 'SIGTERM' on node-pty win32 + killTree
// ---------------------------------------------------------------------------
test('R1:D4-02: Antigravity Cloud stopProc calls WindowsTerminal.kill() without signal, reads dynamic pid, and invokes killTree', async () => {
  const killCalls = [];
  const taskkillCalls = [];
  let ptyInst = null;

  const fakeWinPty = {
    spawn(binary, args, opts) {
      let dataCb = null;
      let exitCb = null;
      ptyInst = {
        // Mimic node-pty WindowsTerminal: pid starts as 0 until async _completePtyConnection
        pid: 0,
        binary,
        args,
        opts,
        write() {},
        resize() {},
        kill(signal) {
          killCalls.push({ signal, argCount: arguments.length });
          if (signal) throw new Error('Signals not supported on windows.');
        },
        onData(cb) { dataCb = cb; },
        onExit(cb) { exitCb = cb; },
        _emitExit: (code) => exitCb?.({ exitCode: code, signal: null }),
        _emitData: (chunk) => dataCb?.(chunk),
      };
      return ptyInst;
    },
  };

  const svc = createAntigravityCloudService({
    platform: 'win32',
    findBinary: () => 'C:\\Users\\Alice\\.local\\bin\\agy.exe',
    shellProxy: async () => ({}),
    baseEnv: { Path: 'C:\\Windows\\System32', USERPROFILE: 'C:\\Users\\Alice' },
    loadPty: () => ({ module: fakeWinPty }),
    enableBridge: false,
    killTreeRun: (cmd, args) => taskkillCalls.push([cmd, ...args]),
  });

  // Case 1: pid transitions asynchronously from 0 -> 4242 before closeSession
  const started = await svc.start({ prompt: 'hello' });
  assert.equal(ptyInst.pid, 0);
  ptyInst.pid = 4242; // async ConPTY connection completed
  svc.close({ id: started.session.id });

  assert.equal(killCalls.length, 1);
  assert.equal(killCalls[0].signal, undefined, 'must NOT pass SIGTERM to WindowsTerminal.kill()');
  assert.equal(killCalls[0].argCount, 0);
  assert.deepEqual(taskkillCalls, [['taskkill', '/pid', '4242', '/T', '/F']]);

  // Case 2: early close while pid is still 0 -> calls kill() without signal, does NOT crash or call taskkill(0)
  killCalls.length = 0;
  taskkillCalls.length = 0;
  const startedEarly = await svc.start({ prompt: 'early' });
  assert.equal(ptyInst.pid, 0);
  svc.close({ id: startedEarly.session.id });

  assert.equal(killCalls.length, 1);
  assert.equal(killCalls[0].signal, undefined);
  assert.deepEqual(taskkillCalls, []);

  svc.dispose();

  // Case 3 (FIXREV-17): async 4-arg killTreeRun runs taskkill /T /F BEFORE proc.kill() so child tree isn't orphaned
  const order = [];
  let finishTaskkill = null;
  const fakeAsyncPty = {
    spawn(binary, args, opts) {
      return {
        pid: 9876,
        binary,
        args,
        opts,
        write() {},
        resize() {},
        kill(signal) {
          order.push('proc.kill');
          if (signal) throw new Error('Signals not supported on windows.');
        },
        onData() {},
        onExit() {},
      };
    },
  };
  const asyncSvc = createAntigravityCloudService({
    platform: 'win32',
    findBinary: () => 'C:\\Users\\Alice\\AppData\\Roaming\\npm\\agy.cmd',
    shellProxy: async () => ({}),
    baseEnv: { Path: 'C:\\Windows\\System32', USERPROFILE: 'C:\\Users\\Alice' },
    loadPty: () => ({ module: fakeAsyncPty }),
    enableBridge: false,
    killTreeRun: (cmd, args, opts, cb) => {
      order.push(`taskkill:${args.join(' ')}`);
      finishTaskkill = cb;
    },
  });
  const startedAsync = await asyncSvc.start({ prompt: 'tree' });
  asyncSvc.close({ id: startedAsync.session.id });
  assert.deepEqual(order, ['taskkill:/pid 9876 /T /F'], 'proc.kill() must wait until taskkill finishes walking tree');
  assert.equal(typeof finishTaskkill, 'function');
  finishTaskkill();
  assert.deepEqual(order, ['taskkill:/pid 9876 /T /F', 'proc.kill']);
  asyncSvc.dispose();
});

// ---------------------------------------------------------------------------
// R1:D4-04 — Antigravity Cloud statusline.cmd uses batch-file.cjs + statusline.cjs rename retry
// ---------------------------------------------------------------------------
test('R1:D4-04: createBridgeDir uses batch-file.cjs for non-ASCII Windows paths and retries renameSync in statusline.cjs', () => {
  const root = mkTmp('w5-bridge-');
  try {
    // 1. Non-ASCII username temp folder under %TEMP% + ASCII execPath -> pure ASCII batch via %TEMP%
    const nonAsciiBase = path.join(root, '张三', 'AppData', 'Local', 'Temp');
    fs.mkdirSync(nonAsciiBase, { recursive: true });
    const bridge1 = createBridgeDir({
      platform: 'win32',
      baseDir: nonAsciiBase,
      execPath: 'C:\\Program Files\\OpenClaude Desktop\\OpenClaude Desktop.exe',
      env: { TEMP: nonAsciiBase },
    });
    const cmd1 = fs.readFileSync(path.join(bridge1.dir, 'statusline.cmd'), 'utf8');
    assert.match(cmd1, /setlocal/i);
    assert.match(cmd1, /%TEMP%/);
    assert.match(cmd1, /^[\x00-\x7f]*$/, 'statusline.cmd should be pure ASCII when paths resolve under %TEMP%');

    // 2. Non-ASCII install folder outside standard env vars -> batchFile wraps with chcp 65001 + restore
    const bridge2 = createBridgeDir({
      platform: 'win32',
      baseDir: root,
      execPath: 'D:\\工具\\OpenClaude Desktop\\OpenClaude Desktop.exe',
      env: {},
    });
    const cmd2 = fs.readFileSync(path.join(bridge2.dir, 'statusline.cmd'), 'utf8');
    assert.match(cmd2, /setlocal/i);
    assert.match(cmd2, /chcp 65001 >nul/);
    assert.match(cmd2, /CODE_DESKTOP_CP/);
    assert.match(cmd2, /exit \/b %CODE_DESKTOP_EXIT%/);

    // 3. statusline.cjs contains EPERM/EBUSY/EACCES renameSync retry loop
    const script = fs.readFileSync(bridge1.scriptFile, 'utf8');
    assert.match(script, /EPERM/);
    assert.match(script, /EBUSY/);
    assert.match(script, /EACCES/);
    assert.match(script, /Atomics\.wait/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

// ---------------------------------------------------------------------------
// R1:D4-05 — findAgyBinary() Windows installs + windowsSpawn/windowsHide/killTree
// ---------------------------------------------------------------------------
test('R1:D4-05: findAgyBinary finds Windows agy.exe, agy.cmd, %APPDATA%\\npm\\agy.cmd, and quoted PATH entries', () => {
  const envBase = {
    USERPROFILE: 'C:\\Users\\Alice',
    APPDATA: 'C:\\Users\\Alice\\AppData\\Roaming',
    Path: '"C:\\Program Files\\Custom Tools";C:\\Tools',
    PATHEXT: '.COM;.EXE;.BAT;.CMD',
  };

  assert.equal(
    findAgyBinary({
      platform: 'win32',
      env: envBase,
      existsSync: (p) => p === 'C:\\Users\\Alice\\.local\\bin\\agy.exe',
    }),
    'C:\\Users\\Alice\\.local\\bin\\agy.exe',
  );

  assert.equal(
    findAgyBinary({
      platform: 'win32',
      env: envBase,
      existsSync: (p) => p === 'C:\\Users\\Alice\\.local\\bin\\agy.cmd',
    }),
    'C:\\Users\\Alice\\.local\\bin\\agy.cmd',
  );

  assert.equal(
    findAgyBinary({
      platform: 'win32',
      env: envBase,
      existsSync: (p) => p === 'C:\\Users\\Alice\\AppData\\Roaming\\npm\\agy.cmd',
    }),
    'C:\\Users\\Alice\\AppData\\Roaming\\npm\\agy.cmd',
  );

  assert.equal(
    findAgyBinary({
      platform: 'win32',
      env: envBase,
      existsSync: (p) => p === 'C:\\Program Files\\Custom Tools\\agy.cmd',
    }),
    'C:\\Program Files\\Custom Tools\\agy.cmd',
  );
});

test('R1:D4-05: createAgyRunner and antigravity-cloud status() use windowsHide, windowsSpawn, and killTree on win32', async () => {
  const spawned = [];
  const execCalls = [];
  const taskkillCalls = [];

  class FakeChild extends EventEmitter {
    constructor(pid) {
      super()
      this.pid = pid;
      this.exitCode = null;
      this.signalCode = null;
      this.stdout = new EventEmitter();
      this.stderr = new EventEmitter();
    }
    unref() {}
    kill() {}
  }

  const runner = createAgyRunner({
    platform: 'win32',
    findBinary: () => 'C:\\Users\\Alice\\.local\\bin\\agy.exe',
    getShellProxy: async () => ({}),
    getShellVars: async () => ({}),
    killTreeRun: (cmd, args) => taskkillCalls.push([cmd, ...args]),
    spawnImpl: (cmd, args, opts) => {
      spawned.push({ cmd, args, opts });
      const child = new FakeChild(55501);
      setTimeout(() => {
        if (args.includes('/usage')) {
          child.stdout.emit('data', Buffer.from('Gemini Models\t5-hour\t100%\t1970-01-01T00:00:00Z\n'));
          setTimeout(() => { child.exitCode = 0; child.emit('close', 0); }, 80);
        } else {
          child.stdout.emit('data', Buffer.from('{"conversation_id":"12345678-1234-1234-1234-123456789abc"}\n'));
          child.exitCode = 0;
          child.emit('close', 0);
        }
      }, 10);
      return child;
    },
    execFileImpl: (cmd, args, opts, cb) => {
      execCalls.push({ cmd, args, opts });
      cb(null, '', '');
    },
  });

  const quota = await runner.readQuota();
  assert.equal(quota?.fiveHour?.remainingPercent, 100);
  assert.equal(spawned[0].opts.windowsHide, true);
  assert.deepEqual(taskkillCalls, [['taskkill', '/pid', '55501', '/T', '/F']]);

  const woke = await runner.sendWakeUp();
  assert.equal(woke.conversationId, '12345678-1234-1234-1234-123456789abc');
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(execCalls.length, 1);
  assert.equal(execCalls[0].opts.windowsHide, true);

  // Cloud service status() on win32 passes windowsHide: true and wraps .cmd
  const cloudExecCalls = [];
  const svc = createAntigravityCloudService({
    platform: 'win32',
    findBinary: () => 'C:\\Users\\Alice\\AppData\\Roaming\\npm\\agy.cmd',
    exists: (f) => /agy\.cmd$/i.test(f),
    shellProxy: async () => ({}),
    baseEnv: { Path: 'C:\\Windows\\System32', ComSpec: 'C:\\Windows\\System32\\cmd.exe' },
    execFileImpl: (cmd, args, opts, cb) => {
      cloudExecCalls.push({ cmd, args, opts });
      if (args.join(' ').includes('--version')) cb(null, 'agy 1.5.21\n', '');
      else cb(null, 'Signed in as alice@gmail.com (Google OAuth)\n', '');
    },
  });
  const st = await svc.status({ force: true });
  assert.equal(st.available, true);
  assert.equal(st.signedIn, true);
  assert.equal(cloudExecCalls.length, 2);
  for (const call of cloudExecCalls) {
    assert.equal(call.cmd, 'C:\\Windows\\System32\\cmd.exe');
    assert.equal(call.opts.windowsHide, true);
    assert.equal(call.opts.windowsVerbatimArguments, true);
  }
  svc.dispose();
});

// ---------------------------------------------------------------------------
// R1:D4-18 — Windows 32,767-char argv cap + case-insensitive buildCloudEnv stripping
// ---------------------------------------------------------------------------
test('R1:D4-18: fitWindowsCloudArgs caps argv under CreateProcessW 32767-char limit and buildCloudEnv strips case-insensitively on win32', () => {
  const binary = 'C:\\Users\\Alice\\.local\\bin\\agy.exe';
  const hugePrompt = 'A'.repeat(32768);
  const rawArgs = ['--remote-agent', '--settings', 'C:\\Users\\Alice\\AppData\\Local\\Temp\\s.json', '--prompt-interactive', hugePrompt];
  const fitted = fitWindowsCloudArgs(binary, rawArgs, { platform: 'win32' });
  const idx = fitted.indexOf('--prompt-interactive');
  assert.ok(idx >= 0);
  assert.ok(fitted[idx + 1].length < hugePrompt.length, 'prompt should be trimmed to fit CreateProcessW budget');
  assert.ok(binary.length + fitted.join(' ').length < 32767);

  // Quote-heavy prompt that expands under Win32 escaping also stays under 32,767
  const quoteHeavy = '"\\'.repeat(12000);
  const fittedQuotes = fitWindowsCloudArgs(binary, ['--remote-agent', '--prompt-interactive', quoteHeavy], { platform: 'win32' });
  assert.ok(fittedQuotes[2].length < quoteHeavy.length);

  // FIXREV-16: .cmd/.bat wrappers respect cmd.exe's 8,191-char limit (capped at 8,000), while .exe still gets 32,000
  const cmdBinary = 'C:\\Users\\Alice\\AppData\\Roaming\\npm\\agy.cmd';
  const cmdEnv = { ComSpec: 'C:\\Windows\\System32\\cmd.exe' };
  const cmdPrompt = 'hello world '.repeat(1200);
  const cmdArgs = ['--remote-agent', '--prompt-interactive', cmdPrompt];
  const fittedCmd = fitWindowsCloudArgs(cmdBinary, cmdArgs, { platform: 'win32', env: cmdEnv });
  assert.ok(fittedCmd[2].length < cmdPrompt.length, '.cmd wrapper must trim prompt for cmd.exe 8,191-char limit');
  const wrappedLaunch = windowsSpawn(cmdBinary, fittedCmd, { env: cmdEnv }, { platform: 'win32', exists: () => true });
  const wrappedLen = wrappedLaunch.command.length + 1 + wrappedLaunch.args.join(' ').length;
  assert.ok(wrappedLen <= 8000, `wrapped cmd.exe line must fit <= 8000 chars, got ${wrappedLen}`);
  // Same 15,000-char prompt on .exe stays untouched under CreateProcessW's 32,000-char budget
  const exeMed = ['--remote-agent', '--prompt-interactive', 'A'.repeat(15000)];
  assert.deepEqual(fitWindowsCloudArgs(binary, exeMed, { platform: 'win32' }), exeMed);

  // macOS untouched
  assert.deepEqual(fitWindowsCloudArgs('/usr/local/bin/agy', rawArgs, { platform: 'darwin' }), rawArgs);

  // buildCloudEnv case-insensitive stripping on win32
  const env = buildCloudEnv(
    {
      Path: 'C:\\Windows\\System32',
      USERPROFILE: 'C:\\Users\\Alice',
      gemini_api_key: 'secret-1',
      Google_Api_Key: 'secret-2',
      google_gemini_base_url: 'https://proxy.test',
      agy_adc_auth: '1',
      electron_run_as_node: '1',
      code_desktop_secret: 'nope',
      CUSTOM_STRIP: 'gone',
      SAFE_VAR: 'keep',
    },
    { platform: 'win32', strip: ['custom_strip'] },
  );
  assert.equal(env.gemini_api_key, undefined);
  assert.equal(env.Google_Api_Key, undefined);
  assert.equal(env.google_gemini_base_url, undefined);
  assert.equal(env.agy_adc_auth, undefined);
  assert.equal(env.electron_run_as_node, undefined);
  assert.equal(env.code_desktop_secret, undefined);
  assert.equal(env.CUSTOM_STRIP, undefined);
  assert.equal(env.SAFE_VAR, 'keep');
  assert.equal(env.PATH, undefined);
  assert.ok(env.Path.includes('C:\\Users\\Alice\\.local\\bin'));
});

// ---------------------------------------------------------------------------
// R1:D4-07 — core-manager.cjs Windows EPERM/EBUSY lock handling on update/reinstall/uninstall
// ---------------------------------------------------------------------------
function makeFakeWinRelease(dir, version) {
  // Use a bare binary Node .cjs script with type:'binary' + runner:'node' so the test exercises
  // core-manager's Windows lock/commit/uninstall logic cleanly cross-platform without requiring Windows tar.exe.
  const bytes = Buffer.from(`console.log("codex-cli ${version}");\n`, 'utf8');
  return {
    bytes,
    manifest: {
      version,
      type: 'binary',
      keep: 'dir',
      runner: 'node',
      binaryName: 'codex.cjs',
      binaryPath: 'codex.cjs',
      sha256: crypto.createHash('sha256').update(bytes).digest('hex'),
      size: bytes.length,
    },
  };
}

test('R1:D4-07: core-manager handles Windows EPERM/EBUSY on locked update, same-version reinstall, and uninstall without half-committed failure', async () => {
  const root = mkTmp('w5-cm-');
  try {
    const home = path.join(root, 'home');
    const data = path.join(root, 'data');
    fs.mkdirSync(home);
    fs.mkdirSync(data);
    const rel1 = makeFakeWinRelease(root, '0.155.1');
    const rel2 = makeFakeWinRelease(root, '0.156.0');
    let currentRelease = rel1;

    const releaseFile = path.join(root, 'release.json');
    const writeRelease = (r) => {
      currentRelease = r;
      fs.writeFileSync(releaseFile, JSON.stringify({ url: 'https://example.test/codex.tar.gz', ...r.manifest }));
    };
    writeRelease(rel1);

    const lockedPaths = new Set();
    const beforeMutateCalls = [];
    const choices = [];
    const events = [];
    const config = {};

    const manager = createCoreManager({
      dataDir: () => data,
      getConfig: () => config,
      save: () => {},
      emit: (e) => events.push(e),
      setCoreChoice: (c) => choices.push(c),
      deepseekScript: () => '/repo/deepseek.mjs',
      nodeBinary: () => process.execPath,
      fetchImpl: async () => new Response(currentRelease.bytes),
      arch: 'x64',
      home,
      platform: 'win32',
      env: { CODE_DESKTOP_CORE_RELEASE_MANIFEST: releaseFile, CODE_DESKTOP_CORE_SYSTEM_PATHS: '' },
      beforeMutate: async (id, op) => { beforeMutateCalls.push({ id, op }); },
      rmSyncImpl: (target, opts) => {
        if (lockedPaths.has(path.resolve(target))) {
          throw Object.assign(new Error('EPERM locked exe'), { code: 'EPERM' });
        }
        return fs.rmSync(target, opts);
      },
      renameSyncImpl: (from, to) => {
        if (lockedPaths.has(path.resolve(from))) {
          throw Object.assign(new Error('EBUSY locked dir'), { code: 'EBUSY' });
        }
        return fs.renameSync(from, to);
      },
    });

    // 1. Initial install 0.155.1 (fresh install -> beforeMutate not called)
    await manager.install('codex');
    await manager.select('codex');
    assert.equal(config.core, 'codex');
    assert.deepEqual(beforeMutateCalls, []);

    // 2. Lock 0.155.1 folder (simulating running codex.exe) and update to 0.156.0
    // FIXREV-18: cross-version upgrade MUST invoke beforeMutate('codex', 'install') before committing/cleaning old folder
    const v1Dir = path.join(data, 'cores', 'codex', '0.155.1');
    lockedPaths.add(path.resolve(v1Dir));
    writeRelease(rel2);
    const updateRes = await manager.install('codex');
    assert.deepEqual(beforeMutateCalls, [{ id: 'codex', op: 'install' }], 'cross-version upgrade must call beforeMutate');
    const updatedCodex = updateRes.cores.find((c) => c.id === 'codex');
    assert.equal(updatedCodex.version, '0.156.0');
    assert.equal(events.at(-1).phase, 'done', 'update must emit done and NOT fail when old folder is locked');
    assert.equal(choices.at(-1).agents.codex.version, '0.156.0', 'apply() must run after commit');
    assert.equal(fs.existsSync(v1Dir), true, 'locked old folder remains until process exits');

    // 3. Reinstall SAME version 0.156.0 while 0.156.0 folder is locked (EBUSY on renameSync)
    const v2Dir = path.join(data, 'cores', 'codex', '0.156.0');
    lockedPaths.add(path.resolve(v2Dir));
    const reinstallRes = await manager.install('codex');
    assert.equal(beforeMutateCalls.filter((c) => c.id === 'codex' && c.op === 'install').length, 2);
    const reinstalled = reinstallRes.cores.find((c) => c.id === 'codex');
    assert.equal(reinstalled.version, '0.156.0');
    assert.notEqual(path.dirname(reinstalled.path), v2Dir, 'reinstall stages into fallback revision folder when locked');
    assert.equal(events.at(-1).phase, 'done');

    // 4. Uninstall while revision folder is also locked -> removes manifest.json first, falls back to deepseek
    const revDir = path.dirname(reinstalled.path);
    lockedPaths.add(path.resolve(revDir));
    const uninstallRes = await manager.uninstall('codex');
    assert.ok(beforeMutateCalls.some((c) => c.id === 'codex' && c.op === 'uninstall'));
    assert.equal(config.core, 'deepseek', 'uninstall falls back to deepseek even when .exe folder is locked');
    assert.equal(uninstallRes.cores.find((c) => c.id === 'codex').appInstall, null);
    assert.equal(fs.existsSync(path.join(data, 'cores', 'codex', 'manifest.json')), false);

    // 5. Once process exits (locks released), next apply/install sweeps leftover old version folders cleanly!
    lockedPaths.clear();
    writeRelease(rel2);
    await manager.install('codex');
    const entriesAfterSweep = fs.readdirSync(path.join(data, 'cores', 'codex')).sort();
    assert.deepEqual(entriesAfterSweep, ['0.156.0', 'manifest.json']);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
