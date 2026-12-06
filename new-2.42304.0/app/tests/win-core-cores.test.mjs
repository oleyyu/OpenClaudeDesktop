// Windows behaviour of core installs and detection (core-registry releaseAsset, core-manager.cjs, archive-extract.cjs,
// extension-packs.cjs), checked on any host through the injectable platform.
import { registerCodexPack } from './codex-pack.mjs';
registerCodexPack();
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { coreById, releaseAsset } from '../electron/core-registry.mjs';

const require = createRequire(import.meta.url);
const { createCoreManager, findBinary, releaseProblem } = require('../electron/core-manager.cjs');
const { extractCommand, windowsTar } = require('../electron/archive-extract.cjs');
const { validatePack, BUNDLED_DIR } = require('../electron/extension-packs.cjs');
const tmp = (prefix) => fs.mkdtempSync(path.join(os.tmpdir(), prefix));

test('releases are picked per OS: Windows gets a Windows build, a portable Node package, or nothing — never a Mac binary', () => {
  const codex = coreById('codex');
  assert.equal(releaseAsset(codex, 'arm64', 'darwin').name, 'codex-aarch64-apple-darwin.tar.gz', 'macOS unchanged');
  assert.equal(releaseAsset(codex, 'x64', 'darwin').name, 'codex-x86_64-apple-darwin.tar.gz');
  const win = releaseAsset(codex, 'x64', 'win32');
  assert.equal(win.name, 'codex-x86_64-pc-windows-msvc.exe.tar.gz');
  assert.equal(win.url, 'https://github.com/openai/codex/releases/download/rust-v0.162.1/codex-x86_64-pc-windows-msvc.exe.tar.gz');
  assert.equal(releaseAsset(codex, 'arm64', 'win32').name, 'codex-aarch64-pc-windows-msvc.exe.tar.gz');
  const asset = releaseAsset(coreById('opencode'), 'x64', 'win32');
  assert.equal(asset?.name, 'opencode-windows-x64.zip', 'opencode');
  assert.equal(asset.type, 'zip', 'opencode');
  assert.equal(releaseProblem(asset, coreById('opencode')), null, 'opencode release is installable');
  // Node packages run anywhere: the same tarball on every OS.
  const nodeCore = { agent: { release: { version: '1.0.0', runner: 'node', assets: { any: { url: 'https://example.test/pkg.tgz', name: 'pkg.tgz', type: 'tgz' } } } } };
  assert.equal(releaseAsset(nodeCore, 'x64', 'win32')?.name, releaseAsset(nodeCore, 'x64', 'darwin')?.name);
  // A macOS-only core returns null on Windows and Linux.
  const macOnly = { agent: { release: { version: '1.0.0', assets: { 'darwin-arm64': { url: 'https://example.test/mac.dmg', name: 'mac.dmg', type: 'dmg' } } } } };
  assert.equal(releaseAsset(macOnly, 'arm64', 'win32'), null);
  assert.equal(releaseAsset(macOnly, 'x64', 'linux'), null);
});

test('the bundled Codex pack still validates with its Windows release keys', () => {
  const { core } = validatePack(path.join(BUNDLED_DIR, 'codex'));
  assert.ok(core.agent.release.assets['win32-x64']);
});

test('Windows archives unpack with System32\\tar.exe (bsdtar), never a tar from PATH; macOS keeps tar/ditto', () => {
  const env = { SystemRoot: 'C:\\Windows' };
  assert.equal(windowsTar(env), 'C:\\Windows\\System32\\tar.exe');
  assert.deepEqual(extractCommand('zip', 'C:\\d\\a.zip', 'C:\\d\\out', { platform: 'win32', env }), { file: 'C:\\Windows\\System32\\tar.exe', args: ['-xf', 'C:\\d\\a.zip', '-C', 'C:\\d\\out'] });
  assert.deepEqual(extractCommand('tar.gz', 'a.tgz', 'o', { platform: 'win32', env }).args, ['-xf', 'a.tgz', '-C', 'o']);
  assert.equal(extractCommand('dmg', 'a', 'o', { platform: 'win32', env }), null);
  assert.deepEqual(extractCommand('zip', 'a.zip', 'o', { platform: 'darwin' }), { file: 'ditto', args: ['-x', '-k', 'a.zip', 'o'] });
  assert.deepEqual(extractCommand('tar.gz', 'a.tgz', 'o', { platform: 'darwin' }), { file: 'tar', args: ['-xzf', 'a.tgz', '-C', 'o'] });
});

test('findBinary on Windows takes <name>.exe or Codex\'s triple-named .exe, not a sibling helper', () => {
  const dir = tmp('win-find-');
  try {
    fs.mkdirSync(path.join(dir, 'bin'));
    fs.writeFileSync(path.join(dir, 'codex-command-runner-x86_64-pc-windows-msvc.exe'), '');
    fs.writeFileSync(path.join(dir, 'bin', 'codex-x86_64-pc-windows-msvc.exe'), '');
    fs.writeFileSync(path.join(dir, 'codex'), '');
    assert.equal(findBinary(dir, 'codex', 'win32'), path.join(dir, 'bin', 'codex-x86_64-pc-windows-msvc.exe'));
    assert.equal(findBinary(dir, 'codex', 'darwin'), path.join(dir, 'codex'), 'macOS unchanged');
    const other = tmp('win-find-');
    fs.writeFileSync(path.join(other, 'OpenCode.EXE'), '');
    assert.equal(findBinary(other, 'opencode', 'win32'), path.join(other, 'OpenCode.EXE'));
    fs.rmSync(other, { recursive: true, force: true });
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

function manager({ data, home, env = {}, platform = 'win32' }) {
  return createCoreManager({ dataDir: () => data, getConfig: () => ({}), save: () => {}, home, env, platform, arch: 'x64', nodeBinary: () => 'C:\\Program Files\\nodejs\\node.exe',
    fetchImpl: () => { throw new Error('no network'); } });
}

test('Windows detection: a program is an .exe/.cmd that exists (no exec bit), system paths split on ";"', async () => {
  const root = tmp('win-detect-');
  const macOnlyPack = { id: 'maconly', name: 'MacOnly', engine: 'maconly', kind: 'bridge', available: true, agent: { binary: 'maconly', release: { version: '1.0.0', assets: { 'darwin-arm64': { url: 'https://example.test/m.dmg', name: 'm.dmg', type: 'dmg' } } } } };
  registerCodexPack([macOnlyPack]);
  try {
    const data = path.join(root, 'data'), home = path.join(root, 'home');
    fs.mkdirSync(data); fs.mkdirSync(home);
    const noExt = path.join(root, 'opencode'), exe = path.join(root, 'opencode.exe');
    fs.writeFileSync(noExt, '', { mode: 0o755 });
    fs.writeFileSync(exe, '', { mode: 0o644 });
    const list = await manager({ data, home, env: { CODE_DESKTOP_CORE_SYSTEM_PATHS: `${noExt};${exe}` } }).list();
    const oc = list.cores.find((row) => row.id === 'opencode');
    assert.equal(oc.systemInstall, exe, 'the extension-less file is skipped, the .exe found though it has no exec bit');
    assert.equal(oc.release.url.endsWith('/opencode-windows-x64.zip'), true);
    const mo = list.cores.find((row) => row.id === 'maconly');
    assert.equal(mo.release, null);
    // macOS reads the same variable split on ":" and needs the exec bit.
    const mac = await manager({ data, home, env: { CODE_DESKTOP_CORE_SYSTEM_PATHS: `${exe}:${noExt}` }, platform: 'darwin' }).list();
    assert.equal(mac.cores.find((row) => row.id === 'opencode').systemInstall, noExt);
  } finally { registerCodexPack([]); fs.rmSync(root, { recursive: true, force: true }); }
});

test('Windows: a core with no Windows release says so instead of downloading a Mac build', async () => {
  const root = tmp('win-norelease-');
  const macOnlyPack = { id: 'maconly', name: 'MacOnly', engine: 'maconly', kind: 'bridge', available: true, agent: { binary: 'maconly', release: { version: '1.0.0', assets: { 'darwin-arm64': { url: 'https://example.test/m.dmg', name: 'm.dmg', type: 'dmg' } } } } };
  registerCodexPack([macOnlyPack]);
  try {
    const data = path.join(root, 'data'), home = path.join(root, 'home');
    fs.mkdirSync(data); fs.mkdirSync(home);
    await assert.rejects(manager({ data, home }).install('maconly'), /no Windows release of this core/);
  } finally { registerCodexPack([]); fs.rmSync(root, { recursive: true, force: true }); }
});

test('Windows terminal shims are <name>.cmd batch files; a stale one goes', () => {
  const root = tmp('win-shims-');
  const nodePack = { id: 'nodecli', name: 'NodeCLI', engine: 'nodecli', kind: 'bridge', available: true, agent: { binary: 'nodecli', release: { version: '1.0.0', runner: 'node', assets: { any: { url: 'https://example.test/n.tgz', name: 'n.tgz', type: 'tgz' } } } } };
  registerCodexPack([nodePack]);
  try {
    const data = path.join(root, 'data'), home = path.join(root, 'home');
    const native = path.join(data, 'cores', 'opencode', '2.1.1', 'opencode.exe');
    fs.mkdirSync(path.dirname(native), { recursive: true });
    fs.writeFileSync(native, '');
    fs.writeFileSync(path.join(data, 'cores', 'opencode', 'manifest.json'), JSON.stringify({ version: '2.1.1', binary: 'opencode.exe' }));
    const script = path.join(data, 'cores', 'nodecli', '1.0.0', 'package', 'cli-entry.js');
    fs.mkdirSync(path.dirname(script), { recursive: true });
    fs.writeFileSync(script, '');
    fs.writeFileSync(path.join(data, 'cores', 'nodecli', 'manifest.json'), JSON.stringify({ version: '1.0.0', binary: 'package/cli-entry.js', runner: 'node' }));
    const cores = manager({ data, home });
    const dir = cores.terminalShims(path.join(data, 'terminal-bin'));
    assert.deepEqual(fs.readdirSync(dir).sort(), ['nodecli.cmd', 'opencode.cmd']);
    const oc = fs.readFileSync(path.join(dir, 'opencode.cmd'), 'utf8');
    assert.match(oc, /^@echo off\r\n/);
    assert.ok(oc.includes(`"${native}" %*\r\n`), oc);
    const nc = fs.readFileSync(path.join(dir, 'nodecli.cmd'), 'utf8');
    assert.ok(nc.includes(`"C:\\Program Files\\nodejs\\node.exe" "${script}" %*\r\n`), nc);
    assert.doesNotMatch(nc, /ELECTRON_RUN_AS_NODE/, 'only set when the Node is this app\'s Electron');
    assert.doesNotMatch(nc, /#!\/bin\/sh/);
    fs.writeFileSync(path.join(dir, 'stale.cmd'), 'x');
    cores.terminalShims(dir);
    assert.equal(fs.existsSync(path.join(dir, 'stale.cmd')), false);
    assert.equal(fs.existsSync(path.join(dir, 'opencode.cmd')), true);
  } finally { registerCodexPack([]); fs.rmSync(root, { recursive: true, force: true }); }
});

test('codexBinary splits CODE_DESKTOP_CORE_SYSTEM_PATHS on ";" on Windows', () => {
  const { codexBinary } = require('../electron/codex.cjs');
  const root = tmp('win-codexbin-');
  try {
    const exe = path.join(root, 'codex.exe');
    fs.writeFileSync(exe, '');
    assert.equal(codexBinary({ platform: 'win32', env: { CODE_DESKTOP_CORE_SYSTEM_PATHS: `${path.join(root, 'nope.exe')};${exe}` } }), exe);
    assert.equal(codexBinary({ platform: 'darwin', env: { CODE_DESKTOP_CORE_SYSTEM_PATHS: `${path.join(root, 'nope')}:${exe}` } }), exe);
    assert.equal(codexBinary({ platform: 'win32', env: { CODE_DESKTOP_CORE_SYSTEM_PATHS: '' } }), null);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});
