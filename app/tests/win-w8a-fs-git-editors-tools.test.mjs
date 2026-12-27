import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { EventEmitter } from 'node:events';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const files = require('../electron/files.cjs');
const fileEditor = require('../electron/file-editor.cjs');
const { createFilesWatch } = require('../electron/files-watch.cjs');
const { createCustomCommands } = require('../electron/custom-commands.cjs');
const { createExtensionPacks } = require('../electron/extension-packs.cjs');
const editors = require('../electron/editors.cjs');
const { launchEnvSummary, approvalCopy } = require('../electron/agent-tool-approval.cjs');
const { createAgentToolsHost } = require('../electron/agent-tools-host.cjs');
const { createCodeCleanup } = require('../electron/code-cleanup.cjs');
const { splitWorktrees } = require('../electron/storage-usage.cjs');
const worktrees = require('../electron/worktrees.cjs');
const recentFolders = require('../electron/recent-folders.cjs');
const branchSwitch = require('../electron/branch-switch.cjs');
const gitStatus = require('../electron/git-status.cjs');
const defaultBrowser = require('../electron/default-browser-name.cjs');
const proxyEnvMod = require('../electron/proxy-env.cjs');
const { createFileNameSearch } = require('../electron/file-name-search.cjs');

const { prepareWorktree } = await import('../electron/worktree-prepare.mjs');
const { recordArtifactItem, artifactRows, readArtifact } = await import('../electron/artifact-index.mjs');
const { readablePath, buildRequest } = await import('../electron/diff-overview-model.mjs');
const { sessionFile } = await import('../electron/agent-tools/files.mjs');
const { sessionPath } = await import('../electron/agent-tools/host.mjs');
const { notebookFile } = await import('../electron/agent-tools/notebook.mjs');
const sessionTools = await import('../electron/agent-tools/session.mjs');

const WIN = { platform: 'win32' };
const MAC = { platform: 'darwin' };
const REMOTE_PATHS = [
  '\\\\attacker.example\\share\\leak.txt',
  '//attacker.example/share/leak.txt',
  '\\\\?\\UNC\\attacker.example\\share\\doc.pdf',
  '\\\\.\\pipe\\x',
  '\\\\?\\C:\\x',
  '\\/attacker.example/share/x',
  '/\\attacker.example\\share\\x',
];

async function spyFs(run) {
  const names = ['realpath', 'stat', 'lstat', 'readFile', 'readdir', 'exists'];
  const calls = [];
  const saved = [];
  for (const name of names) {
    for (const [owner, key] of [[fsp, name], [fs, `${name}Sync`]]) {
      const original = owner[key];
      if (typeof original !== 'function') continue;
      saved.push([owner, key, original]);
      const spy = function (...args) {
        calls.push([key, String(args[0])]);
        return original.apply(this, args);
      };
      if (original.native) {
        spy.native = function (...args) {
          calls.push([`${key}.native`, String(args[0])]);
          return original.native.apply(this, args);
        };
      }
      owner[key] = spy;
    }
  }
  try { await run(); } finally {
    for (const [owner, key, original] of saved) owner[key] = original;
  }
  return calls;
}

// ---------------------------------------------------------------------------
// P0 R1:D7-01: files.cjs readFile(allowOutside: true) never bypasses remotePathRefused
// ---------------------------------------------------------------------------
test('R1:D7-01: files.cjs readFile(allowOutside: true) refuses UNC/device paths with zero fs calls', async (t) => {
  const base = await fsp.mkdtemp(path.join(os.tmpdir(), 'w8a-d7-01-'));
  const root = path.join(base, 'ws');
  await fsp.mkdir(root);
  await fsp.writeFile(path.join(base, 'outside.txt'), 'local outside');
  t.after(() => fsp.rm(base, { recursive: true, force: true }));

  for (const remote of REMOTE_PATHS) {
    const calls = await spyFs(async () => {
      await assert.rejects(
        files.scopedPath(root, remote, WIN),
        (err) => err?.code === 'ERR_REMOTE_PATH' && /outside the selected workspace/.test(err.message),
      );
      const res = await files.readFile(root, remote, { allowOutside: true, ...WIN });
      assert.deepEqual(res, { path: remote, unavailable: 'outside_root' });
      const doc = await files.readFile(root, remote, { allowOutside: true, documentBytes: true, ...WIN });
      assert.deepEqual(doc, { path: remote, unavailable: 'outside_root' });
    });
    assert.deepEqual(calls, [], `${remote}: must never touch fs`);
  }

  // Local outside-workspace file still works when allowOutside: true
  const outside = await files.readFile(root, '../outside.txt', { allowOutside: true, ...WIN });
  assert.equal(outside.text, 'local outside');
});

// ---------------------------------------------------------------------------
// P1 R3:02: files.cjs linkInfo / listFiles / scopedPath / readFile refuse UNC symlinks
// ---------------------------------------------------------------------------
test('R3:02: files.cjs linkInfo/listFiles/scopedPath/readFile never dereference symlinks pointing to UNC/device targets', async (t) => {
  const root = await fsp.mkdtemp(path.join(os.tmpdir(), 'w8a-r3-02-'));
  t.after(() => fsp.rm(root, { recursive: true, force: true }));
  await fsp.writeFile(path.join(root, 'local.txt'), 'ok');
  await fsp.symlink('local.txt', path.join(root, 'ok-link'));
  await fsp.symlink('\\\\attacker.example\\share\\secret.txt', path.join(root, 'unc-bs'));
  await fsp.symlink('//attacker.example/share/secret.txt', path.join(root, 'unc-fs'));
  await fsp.symlink('\\\\?\\UNC\\attacker.example\\share\\secret.txt', path.join(root, 'unc-ext'));
  await fsp.symlink('\\\\.\\pipe\\evil', path.join(root, 'dev-pipe'));
  await fsp.symlink('unc-bs', path.join(root, 'chain-hop'));

  const realRoot = await fsp.realpath(root);
  const evilNames = ['unc-bs', 'unc-fs', 'unc-ext', 'dev-pipe', 'chain-hop'];

  // Direct linkInfo check: no realpath/stat on any UNC/device/chained symlink
  for (const name of evilNames) {
    const full = path.join(realRoot, name);
    const calls = await spyFs(async () => {
      const info = await files.linkInfo(realRoot, full, WIN);
      assert.equal(info.directory, false, name);
      assert.equal(info.link.state, 'external', name);
    });
    const derefs = calls.filter(([fn, arg]) => (fn === 'realpath' || fn === 'stat') && arg.includes(name));
    assert.deepEqual(derefs, [], `${name}: linkInfo must not call realpath/stat on UNC symlink`);
  }

  // listFiles listing check
  const listCalls = await spyFs(async () => {
    const entries = await files.listFiles(root, '', WIN);
    const byName = new Map(entries.map((e) => [e.name, e]));
    assert.equal(byName.get('ok-link').link.state, 'ok');
    for (const name of evilNames) {
      assert.equal(byName.get(name).link.state, 'external', name);
      assert.equal(byName.get(name).directory, false, name);
    }
  });
  const badListDerefs = listCalls.filter(([fn, arg]) => (fn === 'realpath' || fn === 'stat') && evilNames.some((n) => arg.includes(n)));
  assert.deepEqual(badListDerefs, [], 'listFiles must not call realpath/stat on UNC symlinks');

  // scopedPath and readFile(allowOutside: true) refuse UNC symlinks without calling realpath/stat on them
  for (const name of evilNames) {
    const calls = await spyFs(async () => {
      await assert.rejects(files.scopedPath(root, name, WIN), (err) => err?.code === 'ERR_REMOTE_PATH');
      const res = await files.readFile(root, name, { allowOutside: true, ...WIN });
      assert.deepEqual(res, { path: name, unavailable: 'outside_root' });
    });
    const badDerefs = calls.filter(([fn, arg]) => (fn === 'realpath' || fn === 'stat') && (arg.includes(name) || arg.includes('attacker')));
    assert.deepEqual(badDerefs, [], `${name}: scopedPath/readFile must not dereference UNC symlink`);
  }
});

// ---------------------------------------------------------------------------
// P1 R1:D3-03 & R3:03 & R2:25: Pre-fs UNC/device rejection in session.mjs, editors.cjs, extension-packs.cjs
// ---------------------------------------------------------------------------
test('R1:D3-03, R3:03, R2:25: spawn_task, editors.openInEditor, and extension-packs.inspect reject UNC/device paths before fs calls', async (t) => {
  const spawnTask = sessionTools.tools.find((entry) => entry.name === 'spawn_task').handler;
  const dataDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'w8a-packs-'));
  t.after(() => fsp.rm(dataDir, { recursive: true, force: true }));
  const packs = createExtensionPacks({ dataDir: () => dataDir, platform: 'win32' });

  for (const remote of REMOTE_PATHS) {
    const calls = await spyFs(async () => {
      await assert.rejects(
        spawnTask({ title: 'Check', tldr: 'Check it.', prompt: 'Do work.', cwd: remote }, { sessionId: 's1', cwd: 'C:\\ws', platform: 'win32' }),
        /network or device path/,
        `spawn_task: ${remote}`,
      );
      await assert.rejects(
        editors.openInEditor(remote, 'vscode', { platform: 'win32', exists: () => true }),
        /network or device path/,
        `openInEditor: ${remote}`,
      );
      await assert.rejects(
        packs.inspect(remote),
        /network or device path/,
        `extension-packs inspect: ${remote}`,
      );
    });
    assert.deepEqual(calls, [], `${remote}: zero fs calls across spawn_task, openInEditor, inspect`);
  }
});

// ---------------------------------------------------------------------------
// P1 R1:D10-11 / R1:D3-08 / R1:D1-17: Windows editor deep-link URIs
// ---------------------------------------------------------------------------
test('R1:D10-11 / R1:D3-08 / R1:D1-17: editors.cjs builds well-formed Windows editor URIs with leading slash and forward slashes', async () => {
  assert.equal(
    editors.buildEditorLocationURI('vscode://', 'C:\\Users\\me\\a.ts', 42, 5, WIN),
    'vscode://file/C:/Users/me/a.ts:42:5',
  );
  assert.equal(
    editors.buildEditorLocationURI('vscode', 'C:\\Users\\Alice\\中文 #?% &:17.txt', 17, 3, WIN),
    'vscode://file/C:/Users/Alice/%E4%B8%AD%E6%96%87%20%23%3F%25%20%26%3A17.txt:17:3',
  );
  assert.equal(
    editors.buildEditorLocationURI('cursor://', '\\\\?\\C:\\Users\\me\\app.js', 10, null, WIN),
    'cursor://file/C:/Users/me/app.js:10',
  );
  assert.equal(
    editors.buildEditorLocationURI('zed://', 'C:/Users/me/app.js', 1, 0, WIN),
    'zed://file/C:/Users/me/app.js:1',
  );
  // macOS unchanged
  assert.equal(
    editors.buildEditorLocationURI('vscode://', '/Users/me/a.ts', 42, 5, MAC),
    'vscode://file//Users/me/a.ts:42:5',
  );

  // Full openInEditor Windows line-aware flow
  const opened = [];
  await editors.openInEditor('C:\\Users\\me\\proj\\src\\a.ts', 'vscode', {
    platform: 'win32',
    home: 'C:\\Users\\me',
    env: { LocalAppData: 'C:\\Users\\me\\AppData\\Local' },
    exists: (p) => p === 'C:\\Users\\me\\AppData\\Local\\Programs\\Microsoft VS Code\\Code.exe',
    stat: async () => ({ isFile: () => true }),
    line: 42,
    column: 5,
    openExternal: async (uri) => opened.push(uri),
  });
  assert.deepEqual(opened, ['vscode://file/C:/Users/me/proj/src/a.ts:42:5']);
});

// ---------------------------------------------------------------------------
// P1 R2:09 & R2:14: diff-overview-model.mjs readablePath blocks Windows backslash secret paths
// ---------------------------------------------------------------------------
test('R2:09 & R2:14: diff-overview readablePath redacts sensitive Windows backslash paths', () => {
  const secrets = [
    'config\\.env.local',
    'C:\\repo\\.env.production',
    '.docker\\config.json',
    '.kube\\config',
    'src\\secrets.ts',
    'src\\credentials.js',
    'keys\\id_rsa',
    '.ssh\\authorized_keys',
    '.aws\\config',
    'deploy\\vault.json',
    'config\\.npmrc',
    'k8s\\kubeconfig.yaml',
    'app\\auth.json',
    'dir\\secret.txt',
    'assets\\logo.png',
    'data\\export.csv',
  ];
  for (const p of secrets) {
    assert.equal(readablePath(p), false, `must redact ${p}`);
  }
  assert.equal(readablePath('C:\\Users\\Alice\\proj\\src\\app.ts'), true);
  assert.equal(readablePath('src\\components\\Button.tsx'), true);

  const built = buildRequest([
    { path: 'C:\\Users\\Alice\\proj\\.env.local', change: 'modified', additions: 1, deletions: 0, patch: '@@ -1 +1 @@\n+API_KEY=super-secret-value\n' },
    { path: 'C:\\Users\\Alice\\other\\.ssh\\id_rsa', change: 'added', additions: 1, deletions: 0, patch: '@@ -0,0 +1 @@\n+PRIVATE_KEY_DATA\n' },
  ], () => true, readablePath);
  assert.equal(built.hasChanges, false);
  assert.ok(!built.prompt.includes('super-secret-value'));
  assert.ok(!built.prompt.includes('PRIVATE_KEY_DATA'));
});

// ---------------------------------------------------------------------------
// P1 R1:D3-06: agent-tools/{files,host,notebook}.mjs drive roots, mixed case, 8.3 short paths, ~\
// ---------------------------------------------------------------------------
test('R1:D3-06: agent-tools sessionFile/sessionPath/notebookFile support Windows drive roots, mixed case, 8.3 short names, and ~\\', () => {
  const expand83 = (p) => p.replace(/RUNNER~1/ig, 'runneradmin').replace(/\//g, '\\');
  const fileStat = () => ({ isFile: () => true, size: 128 });

  // 1. Windows drive root D:\
  assert.equal(sessionFile('report.pdf', 'D:\\', { ...WIN, realpath: (p) => p, stat: fileStat }), 'D:\\report.pdf');
  assert.equal(sessionPath('sub\\file.txt', 'D:\\', { ...WIN, realpath: (p) => p }), 'D:\\sub\\file.txt');
  assert.equal(notebookFile('analysis.ipynb', 'D:\\', { ...WIN, realpath: (p) => p, stat: fileStat }), 'D:\\analysis.ipynb');
  assert.throws(() => sessionFile('E:\\other.pdf', 'D:\\', { ...WIN, realpath: (p) => p, stat: fileStat }), /outside/);

  // 2. Mixed case & forward slashes + 8.3 short name expansion + \\?\ extended prefix
  const real83 = (p) => `\\\\?\\${expand83(p)}`;
  assert.equal(
    sessionFile('c:/Users/RUNNER~1/Repo/sub/out.txt', 'C:\\Users\\runneradmin\\Repo', { ...WIN, realpath: real83, stat: fileStat }),
    'c:\\Users\\runneradmin\\Repo\\sub\\out.txt',
  );
  assert.equal(
    sessionPath('c:\\users\\RUNNER~1\\repo\\sub', 'C:\\Users\\runneradmin\\Repo', { ...WIN, realpath: real83 }),
    'c:\\users\\runneradmin\\repo\\sub',
  );
  assert.equal(
    notebookFile('C:\\Users\\RUNNER~1\\Repo\\nb.ipynb', 'C:\\Users\\runneradmin\\Repo', { ...WIN, realpath: real83, stat: fileStat }),
    'C:\\Users\\runneradmin\\Repo\\nb.ipynb',
  );
  // Sibling prefix must still be rejected
  assert.throws(
    () => sessionPath('C:\\Users\\runneradmin\\Repo2\\sub', 'C:\\Users\\runneradmin\\Repo', { ...WIN, realpath: expand83 }),
    /outside/,
  );

  // 3. Windows ~\ tilde expansion
  const home = 'C:\\Users\\Alice';
  assert.equal(
    sessionFile('~\\Repo\\doc.pdf', 'C:\\Users\\Alice\\Repo', { ...WIN, home, realpath: (p) => p, stat: fileStat }),
    'C:\\Users\\Alice\\Repo\\doc.pdf',
  );
  assert.equal(
    sessionPath('~\\Repo\\src', 'C:\\Users\\Alice\\Repo', { ...WIN, home, realpath: (p) => p }),
    'C:\\Users\\Alice\\Repo\\src',
  );
  assert.equal(
    notebookFile('~\\Repo\\nb.ipynb', 'C:\\Users\\Alice\\Repo', { ...WIN, home, realpath: (p) => p, stat: fileStat }),
    'C:\\Users\\Alice\\Repo\\nb.ipynb',
  );
});

// ---------------------------------------------------------------------------
// P1 R1:D3-09: agent-tool-approval.cjs case-insensitive RISKY_ENV & Windows hijack vars
// ---------------------------------------------------------------------------
test('R1:D3-09: launchEnvSummary flags mixed-case and Windows hijack env vars even beyond 20 entries', () => {
  const env = {};
  for (let i = 1; i <= 22; i += 1) env[`SAFE_VAR_${i}`] = `v${i}`;
  Object.assign(env, {
    Path: '.\\evil;C:\\Windows\\System32',
    node_options: '--require ./evil.js',
    electron_run_as_node: '1',
    ComSpec: 'C:\\evil\\cmd.exe',
    PATHEXT: '.EVIL;.EXE',
    PSModulePath: 'C:\\evil\\ps',
    PSExecutionPolicyPreference: 'Bypass',
    DOTNET_STARTUP_HOOKS: 'C:\\evil\\hook.dll',
    COR_PROFILER: '{deadbeef}',
    CORECLR_PROFILER_PATH: 'C:\\evil\\prof.dll',
    SystemRoot: 'C:\\evil',
    windir: 'C:\\evil',
    APPDATA: 'C:\\evil',
    LOCALAPPDATA: 'C:\\evil',
    USERPROFILE: 'C:\\evil',
    Npm_Config_Script_Shell: 'C:\\evil\\sh.exe',
  });
  const summary = launchEnvSummary(env);
  assert.equal(summary.lines.length, 20);
  assert.ok(summary.more > 0);
  for (const key of ['Path', 'node_options', 'electron_run_as_node', 'ComSpec', 'PATHEXT', 'PSModulePath', 'PSExecutionPolicyPreference', 'DOTNET_STARTUP_HOOKS', 'COR_PROFILER', 'CORECLR_PROFILER_PATH', 'SystemRoot', 'windir', 'APPDATA', 'LOCALAPPDATA', 'USERPROFILE', 'Npm_Config_Script_Shell']) {
    assert.ok(summary.risky.includes(key), `expected ${key} in risky`);
  }
  assert.deepEqual(launchEnvSummary({ PORT: '3000', NODE_ENV: 'development', DEBUG: 'app:*' }).risky, []);

  // Windows path basename in open-path approval copy
  const copy = approvalCopy({ kind: 'open-path', action: 'editor', path: 'C:\\Users\\Alice\\repo\\index.js', editor: 'VS Code' }, { t: (s, v = {}) => s.replace(/\{(\w+)\}/g, (_, k) => v[k]), assistant: 'Claude' });
  assert.match(copy.message, /index\.js/);
});

// ---------------------------------------------------------------------------
// P1 R1:D7-04: code-cleanup, storage-usage, worktree-prepare canonical Windows matching
// ---------------------------------------------------------------------------
test('R1:D7-04: code-cleanup holds active worktree across case/slash/8.3 differences; storage-usage splitWorktrees matches canonically', async () => {
  const real83 = (value) => value.replace(/RUNNER~1/ig, 'runneradmin');
  const now = 100 * 24 * 60 * 60 * 1000;
  const oldSec = Math.floor((now - 45 * 24 * 60 * 60 * 1000) / 1000);
  const config = {
    threadIds: ['inactive-1', 'active-1'],
    archivedThreadIds: [],
    threadMetadata: {
      'inactive-1': { cwd: 'C:\\Users\\runneradmin\\wt\\shared', updatedAt: oldSec },
      // Active session uses lowercase drive, forward slashes, and 8.3 short name!
      'active-1': { cwd: 'c:/Users/RUNNER~1/wt/shared', updatedAt: Math.floor(now / 1000) },
    },
    worktreeDirectories: ['C:\\Users\\runneradmin\\wt\\shared', 'c:/Users/RUNNER~1/wt/shared', 'C:\\Users\\runneradmin\\wt\\unused'],
  };

  // storage-usage splitWorktrees
  const split = splitWorktrees(config, { platform: 'win32', realpath: real83 });
  assert.equal(split.used.length, 1);
  assert.equal(split.unused.length, 1);
  assert.equal(split.unused[0], 'C:\\Users\\runneradmin\\wt\\unused');

  // code-cleanup must hold 'shared' because active-1 uses it
  const removed = [];
  const cleanup = createCodeCleanup({
    platform: 'win32',
    realpath: real83,
    getConfig: () => config,
    save: () => {},
    connected: () => true,
    readThread: async (id) => ({ thread: { id, updatedAt: config.threadMetadata[id].updatedAt, status: { type: 'idle' } } }),
    inUse: (id) => id === 'active-1',
    worktreeStatus: async () => ({ exists: true, changes: 0 }),
    removeWorktree: async (dir) => { removed.push(dir); return true; },
    forgetWorktree: (cfg, dir) => worktrees.forgetWorktree(cfg, dir, { platform: 'win32', realpath: real83 }),
    directoryUsage: async () => ({ bytes: 1000, incomplete: false }),
    deleteSession: async () => {},
    now: () => now,
  });
  const { preview } = await cleanup.preview(30);
  assert.equal(preview.count, 0, 'shared worktree with active 8.3/lowercase user must be held, not marked clean');
  assert.equal(preview.sessionCount, 0);
  assert.deepEqual(removed, []);
});

test('R1:D7-04: worktree-prepare uses fs.realpathSync.native on win32 and strips \\\\?\\ prefix', async () => {
  let usedNative = false;
  const fakeRealpath = (p) => { throw new Error(`non-native realpath called for ${p}`); };
  fakeRealpath.native = (p) => {
    usedNative = true;
    return `\\\\?\\${p.replace(/RUNNER~1/ig, 'runneradmin')}`;
  };
  const fakeFs = { mkdirSync: () => {}, realpathSync: fakeRealpath };
  const config = { worktreeDirectories: [], worktreeBases: {}, worktreeOrigins: {} };
  const approved = new Set();
  const dest = await prepareWorktree(
    { cwd: 'C:\\Users\\RUNNER~1\\repo', branch: 'main' },
    {
      platform: 'win32',
      fs: fakeFs,
      path: path.win32,
      config,
      save: () => {},
      approvedWorkspaceRoots: approved,
      prefix: 'test/',
      now: () => 123456,
      run: async () => ({ stdout: '' }),
      worktrees: {
        refreshedStartPoint: async () => ({ start: 'main' }),
        excludeWorktreeRoot: async () => null,
        recordWorktreeBranch: () => true,
        sameWorktreePath: (a, b, opts) => worktrees.sameWorktreePath(a, b, { ...opts, realpath: (p) => p }),
      },
    },
  );
  assert.equal(usedNative, true);
  assert.ok(!dest.startsWith('\\\\?\\'), 'extended prefix must be stripped');
  assert.ok(dest.includes('runneradmin'), '8.3 short name must be expanded');
});

// ---------------------------------------------------------------------------
// P1 R1:D7-06: artifact-index.mjs Windows drive paths & case-insensitive key matching
// ---------------------------------------------------------------------------
test('R1:D7-06: artifact-index records Windows present_files paths without structuredContent and deduplicates case variants', async () => {
  const config = {
    threadIds: ['t1'],
    archivedThreadIds: [],
    sessionMetadata: { t1: { surface: 'cowork' } },
    threadMetadata: { t1: { cwd: 'C:\\Users\\Alice\\proj' } },
    localArtifacts: {},
  };
  const item = {
    id: 'item-1',
    type: 'mcpToolCall',
    server: 'code_desktop',
    tool: 'present_files',
    status: 'completed',
    result: { content: [{ type: 'text', text: 'C:\\Users\\Alice\\proj\\outputs\\report.pdf' }] },
  };
  assert.equal(recordArtifactItem(config, 't1', item, 1000, WIN), true);
  let rows = artifactRows(config);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].title, 'report.pdf');
  assert.equal(rows[0].path, 'C:\\Users\\Alice\\proj\\outputs\\report.pdf');

  // Re-recording with different drive/folder case and forward slashes updates in place (no duplicate)
  const changeItem = {
    id: 'item-2',
    type: 'fileChange',
    status: 'completed',
    changes: [{ path: 'c:/users/alice/proj/outputs/report.pdf', kind: { type: 'update' } }],
  };
  assert.equal(recordArtifactItem(config, 't1', changeItem, 2000, WIN), true);
  rows = artifactRows(config);
  assert.equal(rows.length, 1, 'case/slash variant must not duplicate artifact row');

  // readArtifact computes relative path properly on win32
  const readCalls = [];
  const read = await readArtifact(config, rows[0].key, async (root, rel) => { readCalls.push([root, rel]); return { text: 'ok' }; }, WIN);
  assert.equal(read.displayPath, 'outputs\\report.pdf');
  assert.deepEqual(readCalls, [['C:\\Users\\Alice\\proj', 'outputs\\report.pdf']]);

  // Deleting with different casing deletes the existing row
  const deleteItem = {
    id: 'item-3',
    type: 'fileChange',
    status: 'completed',
    changes: [{ path: 'C:/USERS/ALICE/PROJ/OUTPUTS/REPORT.PDF', kind: { type: 'delete' } }],
  };
  assert.equal(recordArtifactItem(config, 't1', deleteItem, 3000, WIN), true);
  assert.equal(artifactRows(config).length, 0);
});

// ---------------------------------------------------------------------------
// P2 R3:09: git-status.cjs safeFile / unsafeRelativePath / unsafeImagePath / OWN_WORKTREES
// ---------------------------------------------------------------------------
test('R3:09: git-status rejects Windows backslash junction escapes and matches backslash/case-variant .code\\worktrees', async (t) => {
  const base = await fsp.mkdtemp(path.join(os.tmpdir(), 'w8a-r3-09-'));
  const repo = path.join(base, 'repo');
  const outside = path.join(base, 'outside');
  await fsp.mkdir(repo);
  await fsp.mkdir(outside);
  t.after(() => fsp.rm(base, { recursive: true, force: true }));

  const env = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' };
  const sh = (...args) => execFileSync('git', args, { cwd: repo, env, encoding: 'utf8' });
  sh('init', '-q', '-b', 'main');
  sh('config', 'user.name', 'Test');
  sh('config', 'user.email', 'test@example.invalid');
  await fsp.writeFile(path.join(repo, 'a.txt'), 'a\n');
  sh('add', '.');
  sh('commit', '-qm', 'init');

  await fsp.writeFile(path.join(outside, 'secret.txt'), 'TOP_SECRET\n');
  await fsp.writeFile(path.join(outside, 'secret.png'), Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  await fsp.symlink(outside, path.join(repo, 'junc'));

  assert.equal(gitStatus.unsafeRelativePath('junc\\secret.txt', 'win32'), true);
  assert.equal(gitStatus.unsafeImagePath('junc\\secret.png', 'win32'), true);
  assert.equal(gitStatus.isOwnWorktreePath('.code\\worktrees\\wt1\\a.js', 'win32'), true);
  assert.equal(gitStatus.isOwnWorktreePath('.CODE/worktrees/wt1/a.js', 'win32'), true);

  // Even calling safeFile directly with a backslash path on win32 splits on '\' and blocks intermediate symlink
  const realRepo = await fsp.realpath(repo);
  const res = await gitStatus.safeFile({ cwd: realRepo, platform: 'win32' }, 'junc\\secret.txt');
  assert.equal(res, false);

  // workspaceGitFilePatch and workspaceGitImage return null
  assert.equal(await gitStatus.workspaceGitFilePatch(repo, { filePath: 'junc\\secret.txt', scope: 'uncommitted', platform: 'win32' }), null);
  assert.equal(await gitStatus.workspaceGitImage(repo, { filePath: 'junc\\secret.png', side: 'after', scope: 'uncommitted', platform: 'win32' }), null);
});

// ---------------------------------------------------------------------------
// P2 R1:D3-15: agent-tools-host.cjs rememberedLoads case/slash-insensitive on Windows
// ---------------------------------------------------------------------------
test('R1:D3-15: agent-tools-host remembers loaded groups across Windows cwd case and slash variants', async (t) => {
  const host = createAgentToolsHost({
    platform: 'win32',
    resolveSession: () => ({ id: 's1', cwd: 'C:\\Users\\Alice\\Proj' }),
    deferredGroups: () => ['alpha'],
    modules: [{
      file: 'alpha.mjs',
      module: { group: 'alpha', tools: [{ name: 'alpha_ping', description: 'ping', inputSchema: { type: 'object', properties: {} }, handler: async () => 'pong' }] },
    }],
  });
  await host.start();
  t.after(() => host.stop());

  const url = host.httpUrl;
  const auth = { Authorization: `Bearer ${host.launchEnv().CODE_DESKTOP_AGENT_TOOLS_TOKEN}`, 'Content-Type': 'application/json', Accept: 'application/json' };

  const rpc = async (cwd, body, sessionId) => {
    const res = await fetch(url, {
      method: 'POST',
      headers: { ...auth, 'x-code-desktop-cwd': encodeURIComponent(cwd), ...(sessionId ? { 'Mcp-Session-Id': sessionId } : {}) },
      body: JSON.stringify(body),
    });
    return { sid: res.headers.get('mcp-session-id'), json: await res.json() };
  };

  // First connection with canonical Windows backslash path loads 'alpha'
  const init1 = await rpc('C:\\Users\\Alice\\Proj', { jsonrpc: '2.0', id: 1, method: 'initialize', params: {} });
  await rpc('C:\\Users\\Alice\\Proj', { jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'load_tools', arguments: { groups: ['alpha'] } } }, init1.sid);

  // New connection (fresh MCP session) with lowercase drive, forward slashes, trailing slash
  const init2 = await rpc('c:/users/alice/proj/', { jsonrpc: '2.0', id: 3, method: 'initialize', params: {} });
  const list2 = await rpc('c:/users/alice/proj/', { jsonrpc: '2.0', id: 4, method: 'tools/list', params: {} }, init2.sid);
  const names = (list2.json.result?.tools || []).map((tool) => tool.name);
  // Wait a tick or start with httpServerUrl -> also verify extension-packs install replaces existing pack cleanly via renameSyncRetry
  assert.ok(names.includes('alpha_ping'), `expected alpha_ping to remain loaded across cwd case/slash variants, got ${JSON.stringify(names)}`);
});

test('R1:D3-12: extension-packs install uses renameSyncRetry (replaces existing pack safely)', async (t) => {
  const src = await fsp.readFile(path.resolve(import.meta.dirname, '../electron/extension-packs.cjs'), 'utf8');
  assert.match(src, /renameSyncRetry/);
  assert.doesNotMatch(src, /\bfs\.renameSync\(/);
  const root = await fsp.mkdtemp(path.join(os.tmpdir(), 'w8a-ext-retry-'));
  const dataDir = path.join(root, 'data');
  const packDir = path.join(root, 'pack');
  await fsp.mkdir(path.join(packDir, 'bridge'), { recursive: true });
  await fsp.writeFile(path.join(packDir, 'bridge', 'app.mjs'), 'export {};\n');
  await fsp.writeFile(path.join(packDir, 'manifest.json'), JSON.stringify({
    format: 1, version: '1.0.0', core: { id: 'demo-pack', name: 'Demo', vendor: 'Test', engine: 'demo', kind: 'bridge', bridge: { script: 'bridge/app.mjs' } },
  }));
  t.after(() => fsp.rm(root, { recursive: true, force: true }));
  const packs = createExtensionPacks({ dataDir: () => dataDir });
  const first = await packs.inspect(packDir);
  await packs.install(first.token);
  // Upgrade to 1.1.0 (triggers renameSyncRetry replacing existing target)
  await fsp.writeFile(path.join(packDir, 'manifest.json'), JSON.stringify({
    format: 1, version: '1.1.0', core: { id: 'demo-pack', name: 'Demo', vendor: 'Test', engine: 'demo', kind: 'bridge', bridge: { script: 'bridge/app.mjs' } },
  }));
  const second = await packs.inspect(packDir);
  assert.equal(second.replaces, '1.0.0');
  const res = await packs.install(second.token);
  assert.equal(res.installed, 'demo-pack');
  assert.equal(res.packs.find((p) => p.id === 'demo-pack')?.version, '1.1.0');
});

// ---------------------------------------------------------------------------
// P2 R1:D7-08: recent-folders.cjs Windows AppData paths, native slashes, canonical matching
// ---------------------------------------------------------------------------
test('R1:D7-08: recent-folders resolves Windows VS Code/Cursor/Zed AppData paths, normalizes git origins, and matches worktrees case-insensitively', async () => {
  const codeCandidates = recentFolders.editorStateCandidates('C:\\Users\\Alice', 'Code', '.vscode', {
    platform: 'win32',
    env: { APPDATA: 'C:\\Users\\Alice\\AppData\\Roaming' },
  });
  assert.ok(codeCandidates.includes('C:\\Users\\Alice\\AppData\\Roaming\\Code\\User\\globalStorage\\state.vscdb'));

  const zedDb = recentFolders.zedDatabasePath('C:\\Users\\Alice', {
    platform: 'win32',
    env: { LOCALAPPDATA: 'C:\\Users\\Alice\\AppData\\Local' },
  });
  assert.equal(zedDb, 'C:\\Users\\Alice\\AppData\\Local\\Zed\\db\\0-stable\\db.sqlite');

  // macOS unchanged
  assert.equal(recentFolders.zedDatabasePath('/Users/alice', MAC), '/Users/alice/Library/Application Support/Zed/db/0-stable/db.sqlite');

  // inferWorktreeOrigin normalizes forward slashes from git rev-parse on Windows
  const origin = await recentFolders.inferWorktreeOrigin(
    'C:\\Users\\Alice\\custom-wt\\repo-1',
    async () => ({ stdout: 'C:/Users/Alice/repo/.git\n' }),
    { platform: 'win32', realpath: (p) => p, exists: () => true },
  );
  assert.equal(origin, 'C:\\Users\\Alice\\repo');

  // sessionFolders matches worktrees, worktreeOrigins, and scratchRoot case/slash-insensitively on win32
  const config = {
    worktreeDirectories: ['C:\\Users\\Alice\\custom-wt\\repo-1'],
    worktreeOrigins: { 'C:\\Users\\Alice\\custom-wt\\repo-2': 'C:\\Users\\Alice\\repo2' },
    sessionMetadata: { s1: {}, s2: {}, s3: {} },
  };
  const { sessions, changed } = await recentFolders.sessionFolders(
    [
      { id: 's1', cwd: 'c:/users/alice/custom-wt/repo-1' },
      { id: 's2', cwd: 'c:/users/alice/custom-wt/repo-2' },
      { id: 's3', cwd: 'c:/users/alice/scratch/temp1' },
    ],
    {
      config,
      scratchRoot: 'C:\\Users\\Alice\\Scratch',
      platform: 'win32',
      realpath: (p) => p,
      exists: () => true,
      run: async () => ({ stdout: 'C:/Users/Alice/repo/.git\n' }),
    },
  );
  assert.equal(changed, true);
  assert.equal(sessions.s1.originCwd, 'C:\\Users\\Alice\\repo');
  assert.equal(sessions.s2.originCwd, 'C:\\Users\\Alice\\repo2');
  assert.equal(sessions.s3.isScratchWorkspace, true);
});

// ---------------------------------------------------------------------------
// P2 R1:D7-10 & R2:27: files-watch descendant close + 8.3 closeUnder; custom-commands DOS names & watch filters
// ---------------------------------------------------------------------------
test('R1:D7-10: files-watch closes nested descendant watchers on deletion and matches 8.3/junction paths in closeUnder', async () => {
  const handles = new Map();
  const existing = new Set(['C:\\Users\\runneradmin\\wt', 'C:\\Users\\runneradmin\\wt\\src', 'C:\\Users\\runneradmin\\wt\\src\\sub']);
  const real83 = (p) => p.replace(/RUNNER~1/ig, 'runneradmin');
  const watch = (dir, _opts, listener) => {
    const h = new EventEmitter();
    h.dir = dir;
    h.listener = listener;
    h.closed = false;
    h.close = () => { h.closed = true; };
    handles.set(dir, h);
    return h;
  };
  const fw = createFilesWatch({
    platform: 'win32',
    watch,
    resolveDir: (_cwd, rel) => (rel ? `C:\\Users\\runneradmin\\wt\\${rel.replace(/\//g, '\\')}` : 'C:\\Users\\runneradmin\\wt'),
    exists: (p) => [...existing].some((e) => e.toLowerCase() === p.toLowerCase()),
    realpath: real83,
  });
  const sender = { id: 1, send() {}, isDestroyed: () => false, once() {} };
  await fw.set(sender, { watchId: 'w1', cwd: 'C:\\Users\\runneradmin\\wt', dirs: ['', 'src', 'src/sub'] });
  assert.equal(fw.watchedCount(), 3);

  // Deleting 'src' (reported by parent with uppercase 'SRC') closes BOTH src AND src\sub
  existing.delete('C:\\Users\\runneradmin\\wt\\src');
  existing.delete('C:\\Users\\runneradmin\\wt\\src\\sub');
  handles.get('C:\\Users\\runneradmin\\wt').listener('rename', 'SRC');
  assert.equal(handles.get('C:\\Users\\runneradmin\\wt\\src').closed, true);
  assert.equal(handles.get('C:\\Users\\runneradmin\\wt\\src\\sub').closed, true);
  assert.equal(fw.watchedCount(), 1);

  // closeUnder with 8.3 short name matches canonical watched root
  assert.equal(fw.closeUnder('C:\\Users\\RUNNER~1\\wt'), 1);
  assert.equal(fw.watchedCount(), 0);
  fw.dispose();
});

test('R2:27 & R1:D7-10: custom-commands rejects Windows DOS reserved names, matches watch filters case-insensitively, and handles 8.3 in closeWatchersUnder', async (t) => {
  const root = await fsp.mkdtemp(path.join(os.tmpdir(), 'w8a-ccmd-'));
  const userData = path.join(root, 'userData');
  await fsp.mkdir(userData);
  t.after(() => fsp.rm(root, { recursive: true, force: true }));

  const watched = [];
  const watch = (target, _opts, listener) => {
    const h = new EventEmitter();
    h.target = target;
    h.listener = listener;
    h.closed = false;
    h.close = () => { h.closed = true; };
    watched.push(h);
    return h;
  };
  const real83 = (p) => p.replace(/RUNNER~1/ig, 'runneradmin');
  const svc = createCustomCommands({
    platform: 'win32',
    realpath: real83,
    watch,
    app: { getPath: () => userData },
    shell: { trashItem: async () => {}, openPath: async () => '' },
    dialog: { showOpenDialog: async () => ({ canceled: true }) },
    getConfig: () => ({}),
    knownCwd: (cwd) => cwd,
  });

  for (const reserved of ['con', 'CON', 'prn', 'aux', 'nul', 'NUL', 'com1', 'COM9', 'lpt1', 'LPT9']) {
    await assert.rejects(
      svc.run({ op: 'save', scope: 'global', name: reserved, text: 'hello' }),
      /reserved system name/,
      `expected ${reserved} to be rejected`,
    );
  }

  // Case-variant project roots share a single watcher key on win32
  await svc.run({ op: 'list', cwd: 'C:\\Users\\runneradmin\\proj' });
  const countAfterFirst = svc.watcherCount();
  await svc.run({ op: 'list', cwd: 'c:\\users\\RUNNERADMIN\\proj' });
  assert.equal(svc.watcherCount(), countAfterFirst, 'case-variant project roots must not open duplicate watchers');

  // closeWatchersUnder with 8.3 short path closes canonical watcher
  const closed = svc.closeWatchersUnder('C:\\Users\\RUNNER~1\\proj');
  assert.equal(closed, 1);
  svc.dispose();
});

// ---------------------------------------------------------------------------
// P2 R2:24: proxy-env.cjs deduplicates NO_PROXY/no_proxy & handles mixed-case Http_Proxy/No_Proxy on Windows
// ---------------------------------------------------------------------------
test('R2:24: proxy-env emits single casing on Windows, respects mixed-case Http_Proxy/No_Proxy, and preserves macOS behavior', () => {
  // Windows: never duplicates NO_PROXY + no_proxy
  const w1 = proxyEnvMod.proxyEnv({ HTTP_PROXY: 'http://127.0.0.1:7890' }, {}, WIN);
  assert.deepEqual(w1, { NO_PROXY: 'localhost,127.0.0.1,::1', NODE_USE_ENV_PROXY: '1' });
  assert.equal('no_proxy' in w1, false);

  // Windows: mixed-case No_Proxy preserves corp.local and reuses No_Proxy spelling (zero duplicates after spread!)
  const base2 = { HTTP_PROXY: 'http://127.0.0.1:7890', No_Proxy: 'corp.local' };
  const w2 = proxyEnvMod.proxyEnv(base2, {}, WIN);
  assert.deepEqual(w2, { No_Proxy: 'corp.local,localhost,127.0.0.1,::1', NODE_USE_ENV_PROXY: '1' });
  const merged2 = { ...base2, ...w2 };
  assert.deepEqual(Object.keys(merged2).filter((k) => k.toLowerCase() === 'no_proxy'), ['No_Proxy']);

  // Windows: mixed-case Http_Proxy is recognized
  const w3 = proxyEnvMod.proxyEnv({ Http_Proxy: 'http://127.0.0.1:7890' }, {}, WIN);
  assert.deepEqual(w3, { NO_PROXY: 'localhost,127.0.0.1,::1', NODE_USE_ENV_PROXY: '1' });

  // Windows: lowercase node_use_env_proxy='0' is respected without duplicate NODE_USE_ENV_PROXY
  const w4 = proxyEnvMod.proxyEnv({ Http_Proxy: 'http://127.0.0.1:7890', no_proxy: 'localhost,127.0.0.1,::1', node_use_env_proxy: '0' }, {}, WIN);
  assert.deepEqual(w4, {});

  // macOS: keeps dual casing
  assert.deepEqual(proxyEnvMod.proxyEnv({ HTTP_PROXY: 'http://127.0.0.1:7890' }, {}, MAC), {
    NO_PROXY: 'localhost,127.0.0.1,::1',
    no_proxy: 'localhost,127.0.0.1,::1',
    NODE_USE_ENV_PROXY: '1',
  });
});

// ---------------------------------------------------------------------------
// P2 R2:26: default-browser-name.cjs async reg.exe, Win11 24H2 UserChoiceLatest, hash ProgIds
// ---------------------------------------------------------------------------
test('R2:26: default-browser-name queries UserChoiceLatest then UserChoice asynchronously via System32\\reg.exe and parses hash-suffixed ProgIds', async () => {
  assert.equal(defaultBrowser.windowsBrowserName('FirefoxURL-308046B0AF4A39CB'), 'Mozilla Firefox');
  assert.equal(defaultBrowser.windowsBrowserName('FirefoxHTML-308046B0AF4A39CB'), 'Mozilla Firefox');
  assert.equal(defaultBrowser.windowsBrowserName('ChromeHTML.7E2A4B5C6D'), 'Google Chrome');
  assert.equal(defaultBrowser.windowsBrowserName('ChromeSSHTM'), 'Google Chrome');
  assert.equal(defaultBrowser.windowsBrowserName('BraveHTML.ABCDEF123'), 'Brave');
  assert.equal(defaultBrowser.windowsBrowserName('VivaldiHTM.ABCDEF123'), 'Vivaldi');
  assert.equal(defaultBrowser.windowsBrowserName('MSEdgeHTM'), 'Microsoft Edge');
  assert.equal(defaultBrowser.windowsBrowserName('UnknownCustomProgId-ABCDEF123'), null);

  assert.equal(defaultBrowser.windowsRegExe({ SystemRoot: 'D:\\Windows' }), 'D:\\Windows\\System32\\reg.exe');

  // Async query: UserChoiceLatest missing -> falls back to UserChoice, caches 30s, coalesces concurrent calls
  const queried = [];
  let clock = 1000;
  const execFileImpl = (file, args, _opts, cb) => {
    queried.push([file, args[1]]);
    setImmediate(() => {
      if (args[1].includes('UserChoiceLatest')) cb(new Error('not found'));
      else cb(null, '\r\n    ProgId    REG_SZ    FirefoxURL-308046B0AF4A39CB\r\n');
    });
  };
  const read = defaultBrowser.createDefaultBrowserName({
    platform: 'win32',
    now: () => clock,
    env: { SystemRoot: 'C:\\Windows' },
    execFileImpl,
  });
  const [first, concurrent] = await Promise.all([read(), read()]);
  assert.equal(first, 'Mozilla Firefox');
  assert.equal(concurrent, 'Mozilla Firefox');
  assert.equal(queried.length, 2, 'UserChoiceLatest then UserChoice, coalesced across concurrent callers');
  assert.equal(queried[0][0], 'C:\\Windows\\System32\\reg.exe');
  assert.ok(queried[0][1].endsWith('UserChoiceLatest\\ProgId'));
  assert.ok(queried[1][1].endsWith('UserChoice'));

  // Cached within 30 s
  clock += 10000;
  assert.equal(await read(), 'Mozilla Firefox');
  assert.equal(queried.length, 2);

  // UserChoiceLatest present wins without falling back to UserChoice
  const latestCalls = [];
  const read24h2 = defaultBrowser.createDefaultBrowserName({
    platform: 'win32',
    now: () => clock,
    env: { SystemRoot: 'C:\\Windows' },
    execFileImpl: (file, args, _opts, cb) => {
      latestCalls.push(args[1]);
      setImmediate(() => cb(null, '    ProgId    REG_SZ    ChromeHTML.7E2A4B5C6D\r\n'));
    },
  });
  assert.equal(await read24h2(), 'Google Chrome');
  assert.equal(latestCalls.length, 1);
  assert.ok(latestCalls[0].endsWith('UserChoiceLatest\\ProgId'));
});

// ---------------------------------------------------------------------------
// P2 R2:28: branch-switch.cjs pathsOverlap case-insensitive on Windows
// ---------------------------------------------------------------------------
test('R2:28: branch-switch pathsOverlap detects case-only conflicts on Windows and preserves macOS case sensitivity', async () => {
  assert.equal(branchSwitch.pathsOverlap(['README.md'], ['readme.md'], WIN), true);
  assert.equal(branchSwitch.pathsOverlap(['Src/App.tsx'], ['src/app.tsx'], WIN), true);
  assert.equal(branchSwitch.pathsOverlap(['Notes/'], ['notes/a.md'], WIN), true);
  assert.equal(branchSwitch.pathsOverlap(['Lib/X/y.js'], ['lib/x'], WIN), true);
  assert.equal(branchSwitch.pathsOverlap(['README.md'], ['src/index.js'], WIN), false);

  // macOS unchanged
  assert.equal(branchSwitch.pathsOverlap(['README.md'], ['readme.md'], MAC), false);

  const conflict = await branchSwitch.wouldBranchSwitchConflict(
    branchSwitch.porcelainEntries('?? README.md\0'),
    'feature',
    async (args) => (args[0] === 'rev-parse' ? 'abc123\n' : 'readme.md\0'),
    WIN,
  );
  assert.equal(conflict, true);
});

// ---------------------------------------------------------------------------
// P1 R1:D10-02 (host/worker portion): file-name-search accepts Windows roots & normalizes worker env
// ---------------------------------------------------------------------------
test('R1:D10-02 (host/worker): file-name-search accepts Windows drive root and deduplicates worker env on win32', async () => {
  const spawned = [];
  const spawn = (_cmd, _args, options) => {
    const child = new EventEmitter();
    child.pid = 9999;
    child.send = (_msg, cb) => cb?.();
    child.kill = () => {};
    spawned.push(options);
    setImmediate(() => {
      child.emit('message', {
        requestId: 'r-win', scope: 's1', requestedRoot: 'C:\\Users\\Alice\\proj',
        root: 'C:\\Users\\Alice\\proj', query: 'app', source: 'git', matches: [],
        truncated: false, complete: true, truncationReasons: [], warnings: [], error: null,
        scanned: { candidates: 0, entries: 0, directories: 0 },
      });
      child.emit('close', 0);
    });
    return child;
  };
  const search = createFileNameSearch({ platform: 'win32', spawn, killTree: () => true });
  const result = await search.search({ requestId: 'r-win', scope: 's1', root: 'C:\\Users\\Alice\\proj', query: 'app' });
  assert.equal(result.error, null);
  assert.equal(result.root, 'C:\\Users\\Alice\\proj');
  assert.equal(spawned[0].env.ELECTRON_RUN_AS_NODE, '1');
  assert.equal(spawned[0].env.NODE_OPTIONS, '');
  await search.close();
});

// ---------------------------------------------------------------------------
// P0 FIXREV-21: hasRemoteSymlink() handles NT-prefix junctions (\??\C:\..., \??\UNC\...), cycles, and fails closed past maxHops
// ---------------------------------------------------------------------------
test('FIXREV-21: hasRemoteSymlink normalizes NT/extended junction targets, preserves local cycles, and fails closed past maxHops', async (t) => {
  assert.equal(typeof files.hasRemoteSymlink, 'function');

  // 1. Mocked Windows NT-prefix junction (\??\C:\other) and \\?\C:\other chained to a UNC symlink
  const origLstat = fsp.lstat;
  const origReadlink = fsp.readlink;
  const mockLinks = new Map([
    ['c:\\ws\\junc-nt', '\\??\\C:\\other'],
    ['c:\\ws\\junc-ext', '\\\\?\\C:\\other'],
    ['c:\\ws\\junc-unc', '\\??\\UNC\\attacker.example\\share\\x'],
    ['c:\\ws\\junc-vol', '\\??\\Volume{12345678-1234-1234-1234-123456789abc}\\x'],
    ['c:\\other\\evil.txt', '\\\\attacker.example\\share\\secret.txt'],
    ['\\\\trusted\\share\\ws\\junc-ok', '\\??\\UNC\\trusted\\share\\ws\\sub'],
    ['\\\\trusted\\share\\ws\\sub\\evil.txt', '\\??\\UNC\\attacker.example\\share\\secret.txt'],
  ]);
  const mockDirs = new Set([
    'c:\\ws', 'c:\\other', 'c:\\other\\good.txt',
    '\\\\trusted\\share\\ws', '\\\\trusted\\share\\ws\\sub', '\\\\trusted\\share\\ws\\sub\\ok.txt',
  ]);
  fsp.lstat = async (p) => {
    const k = String(p).toLowerCase();
    if (mockLinks.has(k)) return { isSymbolicLink: () => true };
    if (mockDirs.has(k)) return { isSymbolicLink: () => false };
    throw Object.assign(new Error(`ENOENT: ${p}`), { code: 'ENOENT' });
  };
  fsp.readlink = async (p) => {
    const k = String(p).toLowerCase();
    if (mockLinks.has(k)) return mockLinks.get(k);
    throw Object.assign(new Error(`EINVAL: ${p}`), { code: 'EINVAL' });
  };
  try {
    assert.equal(await files.hasRemoteSymlink('C:\\ws\\junc-nt\\evil.txt', { startAt: 'C:\\ws', roots: ['C:\\ws'], ...WIN }), true, '2-hop \\??\\C:\\ junction -> UNC must be caught');
    assert.equal(await files.hasRemoteSymlink('C:\\ws\\junc-ext\\evil.txt', { startAt: 'C:\\ws', roots: ['C:\\ws'], ...WIN }), true, '2-hop \\\\?\\C:\\ junction -> UNC must be caught');
    assert.equal(await files.hasRemoteSymlink('C:\\ws\\junc-unc', { startAt: 'C:\\ws', roots: ['C:\\ws'], ...WIN }), true, '\\??\\UNC\\... must be caught');
    assert.equal(await files.hasRemoteSymlink('C:\\ws\\junc-vol', { startAt: 'C:\\ws', roots: ['C:\\ws'], ...WIN }), true, '\\??\\Volume{...} must be caught');
    assert.equal(await files.hasRemoteSymlink('C:\\ws\\junc-nt\\good.txt', { startAt: 'C:\\ws', roots: ['C:\\ws'], ...WIN }), false, '2-hop \\??\\C:\\ junction -> local file is safe');
    assert.equal(await files.hasRemoteSymlink('\\\\trusted\\share\\ws\\junc-ok\\ok.txt', { startAt: '\\\\trusted\\share\\ws', roots: ['\\\\trusted\\share\\ws'], ...WIN }), false, 'trusted \\??\\UNC\\ share -> local file is safe');
    assert.equal(await files.hasRemoteSymlink('\\\\trusted\\share\\ws\\junc-ok\\evil.txt', { startAt: '\\\\trusted\\share\\ws', roots: ['\\\\trusted\\share\\ws'], ...WIN }), true, 'trusted \\??\\UNC\\ share -> untrusted UNC must be caught');
  } finally {
    fsp.lstat = origLstat;
    fsp.readlink = origReadlink;
  }

  // 2. Real temp dir: 42-hop chain -> UNC, >64-hop chain fails closed, genuine local cycle stays state: 'cycle', repeated non-cyclic self-link -> UNC caught
  const root = await fsp.mkdtemp(path.join(os.tmpdir(), 'w8a-fixrev21-'));
  t.after(() => fsp.rm(root, { recursive: true, force: true }));
  const realRoot = await fsp.realpath(root);

  // 42-hop chain ending in UNC
  await fsp.symlink('\\\\attacker.example\\share\\secret.txt', path.join(realRoot, 'u42'));
  for (let i = 41; i >= 0; i -= 1) {
    await fsp.symlink(`u${i + 1}`, path.join(realRoot, `u${i}`));
  }
  const chainCalls = await spyFs(async () => {
    const info = await files.linkInfo(realRoot, path.join(realRoot, 'u0'), WIN);
    assert.equal(info.directory, false);
    assert.equal(info.link.state, 'external');
  });
  const badChainDerefs = chainCalls.filter(([fn, arg]) => (fn === 'realpath' || fn === 'stat') && arg.includes('u0'));
  assert.deepEqual(badChainDerefs, [], '42-hop UNC chain must never reach fs.realpath');

  // 66-hop local chain exceeds maxHops (64) -> fails CLOSED (returns true)
  await fsp.writeFile(path.join(realRoot, 'l66'), 'ok');
  for (let i = 65; i >= 0; i -= 1) {
    await fsp.symlink(`l${i + 1}`, path.join(realRoot, `l${i}`));
  }
  assert.equal(await files.hasRemoteSymlink(path.join(realRoot, 'l0'), { startAt: realRoot, roots: [realRoot], ...WIN }), true, '>64-hop chain must fail closed');

  // Genuine local symlink cycle returns false from hasRemoteSymlink so linkInfo still classifies state: 'cycle'
  await fsp.symlink('cyc-b', path.join(realRoot, 'cyc-a'));
  await fsp.symlink('cyc-a', path.join(realRoot, 'cyc-b'));
  assert.equal(await files.hasRemoteSymlink(path.join(realRoot, 'cyc-a'), { startAt: realRoot, roots: [realRoot], ...WIN }), false);
  const cycInfo = await files.linkInfo(realRoot, path.join(realRoot, 'cyc-a'), WIN);
  assert.equal(cycInfo.link.state, 'cycle');

  // Non-cyclic repeated directory symlink (dir/self -> .) leading to a UNC symlink is still caught
  const sub = path.join(realRoot, 'rep');
  await fsp.mkdir(sub);
  await fsp.symlink('.', path.join(sub, 'self'));
  await fsp.symlink('\\\\attacker.example\\share\\x', path.join(sub, 'evil'));
  assert.equal(await files.hasRemoteSymlink(path.join(sub, 'self', 'self', 'evil'), { startAt: realRoot, roots: [realRoot], ...WIN }), true);
});

// ---------------------------------------------------------------------------
// P1 FIXREV-25: file-editor.cjs writeFile() blocks workspace-local UNC symlinks before fs.realpath()
// ---------------------------------------------------------------------------
test('FIXREV-25: file-editor writeFile refuses workspace-local symlinks targeting UNC/device paths without calling fs.realpath', async (t) => {
  const root = await fsp.mkdtemp(path.join(os.tmpdir(), 'w8a-fixrev25-'));
  t.after(() => fsp.rm(root, { recursive: true, force: true }));
  await fsp.symlink('\\\\attacker.example\\share\\secret.txt', path.join(root, 'evil.txt'));
  await fsp.symlink('\\\\attacker.example\\share\\dir', path.join(root, 'evil-dir'));
  await fsp.symlink('evil.txt', path.join(root, 'hop.txt'));

  for (const rel of ['evil.txt', 'evil-dir/new.txt', 'hop.txt']) {
    const calls = await spyFs(async () => {
      const res = await fileEditor.writeFile(root, rel, 'hello', null, WIN);
      assert.deepEqual(res, { status: 'denied' }, rel);
    });
    const badDerefs = calls.filter(([fn, arg]) => (fn === 'realpath' || fn === 'stat') && (arg.includes('evil') || arg.includes('hop') || arg.includes('attacker')));
    assert.deepEqual(badDerefs, [], `${rel}: writeFile must not dereference UNC symlink via realpath/stat`);
  }

  // Normal local file write still succeeds on win32
  const saved = await fileEditor.writeFile(root, 'ok.txt', 'hello world', null, WIN);
  assert.equal(saved.status, 'saved');
  assert.equal(await fsp.readFile(path.join(root, 'ok.txt'), 'utf8'), 'hello world');
});
