// Regression tests for app/electron/process-tree.cjs and app/electron/batch-file.cjs:
// - P0 cmd.exe injection & argument corruption (universal double-escaping, /v:off, trailing dots/spaces, CR/LF)
// - P1 case-insensitive Windows env manipulation (pathKey, getEnvValue, setEnvKey, deleteEnvKey, normalizeWinEnv, quoted PATH)
// - P2 batch-file.cjs standard Windows env-var substitutions and pure-ASCII env-var indirection (batchEnvLauncher)
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const {
  killTree,
  resolveWindowsCommand,
  windowsSpawn,
  escapeArgument,
  pathKey,
  getEnvValue,
  setEnvKey,
  deleteEnvKey,
  normalizeWinEnv,
} = require('../electron/process-tree.cjs');
const {
  batchValue,
  batchPath,
  batchFile,
  batchEnvLauncher,
  PROFILE_VARIABLES,
} = require('../electron/batch-file.cjs');

const ASCII = /^[\x00-\x7f]*$/;

function simulateCmdPass(line) {
  let out = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (!inQuotes && ch === '^' && i + 1 < line.length) {
      out += line[++i];
      continue;
    }
    if (ch === '"') inQuotes = !inQuotes;
    out += ch;
  }
  return { out, inQuotes };
}

test('process-tree windowsSpawn: double-escapes ALL .cmd/.bat shims with /d /s /v:off /c and sanitizes CR/LF', () => {
  const files = new Set([
    'C:\\Users\\Alice\\AppData\\Roaming\\npm\\codex.cmd',
    'C:\\Program Files\\nodejs\\npm.cmd',
    'C:\\Program Files\\nodejs\\npx.cmd',
    'C:\\Tools\\helper.bat',
    'D:\\proj\\node_modules\\.bin\\vite.cmd',
    'C:\\Program Files\\nodejs\\node.exe',
  ]);
  const exists = (file) => files.has(file);
  const env = {
    Path: '"C:\\Program Files\\nodejs";C:\\Users\\Alice\\AppData\\Roaming\\npm;C:\\Tools',
    PATHEXT: '.COM;.EXE;.BAT;.CMD',
    ComSpec: 'C:\\Windows\\System32\\cmd.exe',
  };

  // .exe launches directly with no cmd.exe wrapping.
  const nodeLaunch = windowsSpawn('node', ['-e', 'console.log(1)'], { env }, { platform: 'win32', exists });
  assert.equal(nodeLaunch.command, 'C:\\Program Files\\nodejs\\node.exe');
  assert.deepEqual(nodeLaunch.args, ['-e', 'console.log(1)']);
  assert.equal(nodeLaunch.options.windowsVerbatimArguments, undefined);

  // Global codex.cmd with TOML quoted args, parentheses, &calc injection attempt, !VAR!, and CR/LF.
  const codexArgs = [
    '-c',
    'mcp_servers.code_desktop.command="C:\\Program Files (x86)\\OpenClaude\\node.exe"',
    '-c',
    'model_providers.codedesktop={name="Custom",base_url="https://host/v1?a=1&calc.exe"}',
    'bang=!PATH!',
    'multi\r\n&calc.exe\nwhoami\rdir',
  ];
  const codexLaunch = windowsSpawn('codex', codexArgs, { env }, { platform: 'win32', exists });
  assert.equal(codexLaunch.command, 'C:\\Windows\\System32\\cmd.exe');
  assert.deepEqual(codexLaunch.args.slice(0, 4), ['/d', '/s', '/v:off', '/c']);
  assert.equal(codexLaunch.options.windowsVerbatimArguments, true);
  assert.equal(codexLaunch.options.windowsHide, true);

  const cmdLine = codexLaunch.args[4];
  assert.equal(/[\r\n]/.test(cmdLine), false, 'CR/LF must never split cmd.exe /c');
  const pass1 = simulateCmdPass(cmdLine.slice(1, -1));
  assert.equal(pass1.inQuotes, false, 'outer cmd pass must keep quote mode balanced/off');
  assert.ok(pass1.out.includes('^&calc.exe'), pass1.out);
  assert.ok(pass1.out.includes('^!PATH^!'), pass1.out);
  assert.ok(pass1.out.includes('^(x86^)'), pass1.out);

  // Global npm.cmd, npx.cmd, .bat, and node_modules\.bin\.cmd all double-escape with /v:off.
  for (const [cmd, expectedPath] of [
    ['npm', 'C:\\Program^ Files\\nodejs\\npm.cmd'],
    ['npx', 'C:\\Program^ Files\\nodejs\\npx.cmd'],
    ['helper', 'C:\\Tools\\helper.bat'],
    ['D:\\proj\\node_modules\\.bin\\vite.cmd', 'D:\\proj\\node_modules\\.bin\\vite.cmd'],
  ]) {
    const out = windowsSpawn(cmd, ['a="b&calc"'], { env }, { platform: 'win32', exists });
    assert.deepEqual(out.args.slice(0, 4), ['/d', '/s', '/v:off', '/c']);
    assert.ok(out.args[4].startsWith(`"${expectedPath} `), `${cmd}: ${out.args[4]}`);
    assert.ok(out.args[4].includes('^^^&calc'), `${cmd}: ${out.args[4]}`);
  }

  // Trailing spaces/dots on .cmd/.bat extensions cannot bypass cmd.exe escaping.
  const dotCmd = 'C:\\Users\\Alice\\AppData\\Roaming\\npm\\codex.cmd. ';
  const trailing = windowsSpawn(dotCmd, ['a="b&calc"'], { env }, { platform: 'win32', exists: (f) => f === dotCmd || files.has(f) });
  assert.equal(trailing.command, 'C:\\Windows\\System32\\cmd.exe');
  assert.deepEqual(trailing.args.slice(0, 4), ['/d', '/s', '/v:off', '/c']);
  assert.ok(trailing.args[4].startsWith('"C:\\Users\\Alice\\AppData\\Roaming\\npm\\codex.cmd '));
  assert.ok(trailing.args[4].includes('^^^&calc'));

  // macOS/Linux behavior is completely unchanged.
  assert.deepEqual(windowsSpawn('codex', codexArgs, { env }, { platform: 'darwin', exists }), {
    command: 'codex',
    args: codexArgs,
    options: { env },
  });
  assert.deepEqual(windowsSpawn('codex', ['--version'], { cwd: '/tmp' }, { platform: 'linux', exists }), {
    command: 'codex',
    args: ['--version'],
    options: { cwd: '/tmp' },
  });
});

test('process-tree escapeArgument: preserves single/double escaping and sanitizes CR/LF', () => {
  assert.equal(escapeArgument('say "hi"'), '^"say^ \\^"hi\\^"^"');
  assert.equal(escapeArgument('a\\'), '^"a\\\\^"');
  assert.equal(escapeArgument('plain'), '^"plain^"');
  assert.equal(escapeArgument('x\ny'), '^"x^ y^"');
  assert.equal(escapeArgument('x\r\ny', true), '^^^"x^^^ y^^^"');
  assert.equal(escapeArgument('x\ry', true), '^^^"x^^^ y^^^"');
});

test('process-tree env helpers: case-insensitive last-wins on win32, exact on macOS/Linux', () => {
  assert.equal(pathKey({ Path: 'C:\\Windows', PATH: 'C:\\Users\\Alice\\.local\\bin;C:\\Windows' }), 'PATH');
  assert.equal(pathKey({ PATH: 'C:\\first', Path: 'C:\\second' }), 'Path');
  assert.equal(pathKey(null), 'PATH');

  const mixed = { Path: 'C:\\Windows', PATH: 'C:\\Users\\Alice\\.local\\bin;C:\\Windows' };
  assert.equal(getEnvValue(mixed, 'PATH', 'win32'), 'C:\\Users\\Alice\\.local\\bin;C:\\Windows');
  assert.equal(getEnvValue(mixed, 'Path', 'win32'), 'C:\\Users\\Alice\\.local\\bin;C:\\Windows');
  assert.equal(getEnvValue(mixed, 'Path', 'darwin'), 'C:\\Windows');
  assert.equal(getEnvValue(mixed, 'PATH', 'darwin'), 'C:\\Users\\Alice\\.local\\bin;C:\\Windows');
  assert.equal(getEnvValue(mixed, 'path', 'darwin'), undefined);

  // setEnvKey removes colliding variants on win32 and deletes on undefined.
  const e1 = { Path: 'C:\\old', FOO: '1' };
  setEnvKey(e1, 'PATH', 'C:\\new', 'win32');
  assert.deepEqual(e1, { Path: 'C:\\new', FOO: '1' });

  const e2 = { Path: 'C:\\old', PATH: 'C:\\mid', path: 'C:\\other', FOO: '1' };
  setEnvKey(e2, 'PATH', 'C:\\final', 'win32');
  assert.deepEqual(e2, { PATH: 'C:\\final', FOO: '1' });
  setEnvKey(e2, 'PATH', undefined, 'win32');
  assert.deepEqual(e2, { FOO: '1' });

  // Non-win32 remains case-sensitive.
  const mac = { Path: 'a', PATH: 'b' };
  setEnvKey(mac, 'PATH', 'c', 'darwin');
  assert.deepEqual(mac, { Path: 'a', PATH: 'c' });
  deleteEnvKey(mac, 'path', 'darwin');
  assert.deepEqual(mac, { Path: 'a', PATH: 'c' });
  deleteEnvKey(mac, 'PATH', 'darwin');
  assert.deepEqual(mac, { Path: 'a' });

  // normalizeWinEnv deduplicates without mutating input.
  const src = { Path: 'C:\\old', A: '1', PATH: 'C:\\new', Temp: 'C:\\t1', TEMP: undefined };
  const norm = normalizeWinEnv(src, 'win32');
  assert.deepEqual(norm, { A: '1', PATH: 'C:\\new' });
  assert.equal(src.Path, 'C:\\old');
  assert.equal(normalizeWinEnv(src, 'darwin'), src);
});

test('process-tree resolveWindowsCommand & windowsSpawn: uses last PATH override and quoted PATH entries', () => {
  const files = new Set([
    'C:\\Users\\Alice\\.local\\bin\\codex.cmd',
    'C:\\Program Files\\nodejs\\npm.cmd',
    'C:\\Program Files\\a;b\\bin\\tool.exe',
  ]);
  const exists = (file) => files.has(file);
  const env = {
    Path: 'C:\\Windows\\System32',
    PATH: 'C:\\Users\\Alice\\.local\\bin;"C:\\Program Files\\nodejs";"C:\\Program Files\\a;b\\bin";""',
    pathext: '.EXE;.CMD',
    ComSpec: 'C:\\old\\cmd.exe',
    COMSPEC: 'C:\\Windows\\System32\\cmd.exe',
  };

  assert.equal(resolveWindowsCommand('codex', { env, exists }), 'C:\\Users\\Alice\\.local\\bin\\codex.cmd');
  assert.equal(resolveWindowsCommand('npm', { env, exists }), 'C:\\Program Files\\nodejs\\npm.cmd');
  assert.equal(resolveWindowsCommand('tool', { env, exists }), 'C:\\Program Files\\a;b\\bin\\tool.exe');

  const launch = windowsSpawn('codex', ['app-server'], { env }, { platform: 'win32', exists });
  assert.equal(launch.command, 'C:\\Windows\\System32\\cmd.exe');
  assert.equal('Path' in launch.options.env, false);
  assert.equal(launch.options.env.PATH, env.PATH);
  assert.equal('ComSpec' in launch.options.env, false);
  assert.equal(launch.options.env.COMSPEC, 'C:\\Windows\\System32\\cmd.exe');
  assert.equal(env.Path, 'C:\\Windows\\System32', 'caller env is not mutated');
});

test('process-tree killTree: taskkill /T /F on win32, ignores invalid pids', () => {
  const calls = [];
  assert.equal(killTree(99, 'SIGTERM', { platform: 'win32', run: (...args) => calls.push(args.slice(0, 3)) }), true);
  assert.deepEqual(calls, [['taskkill', ['/pid', '99', '/T', '/F'], { windowsHide: true }]]);
  assert.equal(killTree(0, 'SIGTERM', { platform: 'win32', run: () => calls.push('bad') }), false);
  assert.equal(calls.length, 1);
});

test('batch-file: standard Windows env-var substitutions, case-insensitive lookup, literal %, and caller vars', () => {
  for (const name of ['LOCALAPPDATA', 'APPDATA', 'USERPROFILE', 'ProgramFiles', 'ProgramFiles(x86)', 'ProgramData', 'TEMP']) {
    assert.ok(PROFILE_VARIABLES.includes(name), `PROFILE_VARIABLES includes ${name}`);
  }

  const env = {
    USERPROFILE: 'C:\\Users\\张三',
    APPDATA: 'C:\\Users\\张三\\AppData\\Roaming',
    LOCALAPPDATA: 'C:\\Users\\张三\\AppData\\Local',
    Temp: 'C:\\Users\\张三\\AppData\\Local\\Temp',
    PROGRAMFILES: 'D:\\程序\\Program Files',
    'ProgramFiles(x86)': 'D:\\程序\\Program Files (x86)',
    ProgramData: 'D:\\数据\\ProgramData',
    OPENCLAUDE_ROOT: 'D:\\工具\\OpenClaude Desktop',
  };

  assert.equal(batchValue('C:\\Users\\张三\\AppData\\Local\\Temp\\bridge\\statusline.js', env), '%TEMP%\\bridge\\statusline.js');
  assert.equal(batchValue('D:\\程序\\Program Files\\OpenClaude\\100%\\node.exe', env), '%ProgramFiles%\\OpenClaude\\100%%\\node.exe');
  assert.equal(batchValue('D:\\程序\\Program Files (x86)\\Tool\\a.exe', env), '%ProgramFiles(x86)%\\Tool\\a.exe');
  assert.equal(batchValue('D:\\数据\\ProgramData\\OpenClaude\\cfg.json', env), '%ProgramData%\\OpenClaude\\cfg.json');
  assert.equal(batchPath('D:\\工具\\OpenClaude Desktop\\node.exe', env, { vars: ['OPENCLAUDE_ROOT'] }), '"%OPENCLAUDE_ROOT%\\node.exe"');
  // Literal % escaped in unmatched non-ASCII path too.
  assert.equal(batchValue('E:\\工具\\100%\\a.exe', env), 'E:\\工具\\100%%\\a.exe');
  // Duplicate env keys: last match wins.
  assert.equal(batchValue('D:\\新临时\\x.js', { TEMP: 'C:\\old', Temp: 'D:\\新临时' }), '%TEMP%\\x.js');
});

test('batch-file batchEnvLauncher: pure-ASCII wrappers via standard roots or env-var indirection (no chcp 65001)', () => {
  const env = {
    USERPROFILE: 'C:\\Users\\张三',
    LOCALAPPDATA: 'C:\\Users\\张三\\AppData\\Local',
    TEMP: 'C:\\Users\\张三\\AppData\\Local\\Temp',
  };

  // Standard root (TEMP): pure ASCII, zero extra env needed, zero chcp.
  const underTemp = batchEnvLauncher({
    command: 'C:\\Users\\张三\\AppData\\Local\\Programs\\node.exe',
    args: ['C:\\Users\\张三\\AppData\\Local\\Temp\\statusline.js'],
    env,
    setEnv: { ELECTRON_RUN_AS_NODE: '1' },
  });
  assert.ok(ASCII.test(underTemp.content), underTemp.content);
  assert.doesNotMatch(underTemp.content, /chcp/);
  assert.deepEqual(underTemp.env, {});
  assert.ok(underTemp.content.includes('set "ELECTRON_RUN_AS_NODE=1"'));
  assert.ok(underTemp.content.includes('"%LOCALAPPDATA%\\Programs\\node.exe" "%TEMP%\\statusline.js" %*'));

  // Outside all standard roots: uses env-var indirection so the .cmd stays 100% pure ASCII with zero chcp.
  const portable = batchEnvLauncher({
    command: 'D:\\工具\\OpenClaude Desktop\\OpenClaude Desktop.exe',
    args: ['D:\\工具\\100% 插件\\host.cjs'],
    env,
    setEnv: {
      ELECTRON_RUN_AS_NODE: '1',
      OPENCLAUDE_BRIDGE_DIR: 'D:\\工具\\bridge',
    },
    varPrefix: 'OPENCLAUDE_HOST',
  });
  assert.ok(ASCII.test(portable.content), portable.content);
  assert.doesNotMatch(portable.content, /chcp/);
  assert.deepEqual(portable.env, {
    OPENCLAUDE_BRIDGE_DIR: 'D:\\工具\\bridge',
    OPENCLAUDE_HOST_PROGRAM: 'D:\\工具\\OpenClaude Desktop\\OpenClaude Desktop.exe',
    OPENCLAUDE_HOST_ARG_0: 'D:\\工具\\100% 插件\\host.cjs',
  });
  assert.ok(portable.content.includes('if not defined OPENCLAUDE_HOST_PROGRAM'));
  assert.ok(portable.content.includes('"%OPENCLAUDE_HOST_PROGRAM%" "%OPENCLAUDE_HOST_ARG_0%" %*'));

  // alwaysIndirection produces a static ASCII launcher even for ASCII paths.
  const staticLauncher = batchEnvLauncher({
    command: 'C:\\App\\OpenClaude.exe',
    args: ['C:\\App\\script.js'],
    alwaysIndirection: true,
    forwardArgs: false,
  });
  assert.ok(ASCII.test(staticLauncher.content));
  assert.deepEqual(staticLauncher.env, {
    OPENCLAUDE_CMD_PROGRAM: 'C:\\App\\OpenClaude.exe',
    OPENCLAUDE_CMD_ARG_0: 'C:\\App\\script.js',
  });
  assert.ok(staticLauncher.content.includes('"%OPENCLAUDE_CMD_PROGRAM%" "%OPENCLAUDE_CMD_ARG_0%"\r\n'));

  // Direct batchFile still keeps chcp 65001 fallback when caller embeds raw non-ASCII lines.
  const rawFallback = batchFile(['@echo off', 'setlocal', '"D:\\工具\\a.exe" %*']);
  assert.match(rawFallback, /chcp 65001 >nul/);
});
