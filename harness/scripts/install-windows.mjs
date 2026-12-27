// The harness's Windows dependencies: package.windows.json / package-lock.windows.json, kept beside the macOS pair
// (package.json / package-lock.json) so neither platform's change touches the other's.
//
//   node harness/scripts/install-windows.mjs     installs them into harness/node_modules (developing on Windows)
//   writeWindowsManifests(dir)                   the pair under npm's own names (app/scripts/package-win.mjs)
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const harness = path.resolve(import.meta.dirname, '..');
const PAIR = { 'package.json': 'package.windows.json', 'package-lock.json': 'package-lock.windows.json' };

export function verifyWindowsVendorTarballs(harnessDir = harness) {
  const manifestPath = path.join(harnessDir, 'package.windows.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const missing = [];
  for (const [name, spec] of Object.entries(manifest.dependencies || {})) {
    if (typeof spec !== 'string' || !spec.startsWith('file:')) continue;
    const rel = spec.slice('file:'.length);
    const full = path.resolve(harnessDir, rel);
    if (!fs.existsSync(full)) missing.push(`${name} -> ${rel}`);
  }
  if (missing.length > 0) {
    throw new Error(
      `Missing ${missing.length} vendored harness package(s) referenced by harness/package.windows.json:\n` +
      missing.slice(0, 10).map((line) => `  - ${line}`).join('\n') +
      (missing.length > 10 ? `\n  … and ${missing.length - 10} more` : ''),
    );
  }
  return true;
}

export function writeWindowsManifests(dir, harnessDir = harness) {
  for (const [name, windows] of Object.entries(PAIR)) fs.copyFileSync(path.join(harnessDir, windows), path.join(dir, name));
}

export async function applyStagedHarnessPatches(nodeModulesDir, harnessDir = harness) {
  if (!nodeModulesDir || !fs.existsSync(nodeModulesDir)) {
    return { applied: false, modulePath: null, result: null };
  }
  // Never mutate a shared symlinked checkout node_modules directory in place.
  if (fs.lstatSync(nodeModulesDir).isSymbolicLink()) {
    return { applied: false, modulePath: null, result: null, skippedSymlink: true };
  }
  const candidates = [
    path.join(harnessDir, 'packages', 'codex-app-server', 'src', 'win-dsh-patches.js'),
    path.join(harnessDir, 'packages', 'codex-app-server', 'src', 'win-dsh-patches.mjs'),
    path.join(harnessDir, 'scripts', 'win-dsh-patches.mjs'),
    path.join(harnessDir, 'scripts', 'win-dsh-patches.js'),
    path.join(harnessDir, 'bin', 'win-dsh-patches.mjs'),
    path.join(harnessDir, 'bin', 'win-dsh-patches.js'),
  ];
  for (const candidate of candidates) {
    if (!fs.existsSync(candidate)) continue;
    const mod = await import(pathToFileURL(candidate).href);
    if (typeof mod?.patchStagedHarnessNodeModules === 'function') {
      const result = await mod.patchStagedHarnessNodeModules(nodeModulesDir);
      if (Array.isArray(result?.errors) && result.errors.length > 0) {
        const detail = result.errors.map((e) => `${e.file}: ${e.error}`).join('; ');
        throw new Error(`Windows harness staging patch errors (${candidate}): ${detail}`);
      }
      return { applied: true, modulePath: candidate, result };
    }
  }
  return { applied: false, modulePath: null, result: null };
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  if (process.platform !== 'win32') throw new Error('Windows only: run `npm install` in harness/ on this platform.');
  verifyWindowsVendorTarballs(harness);
  // npm reads only its own file names: they hold the Windows pair while it runs, then the checkout's are put back.
  const kept = Object.keys(PAIR).map((name) => [name, fs.readFileSync(path.join(harness, name))]);
  try {
    writeWindowsManifests(harness);
    execFileSync('npm.cmd', ['ci', '--no-audit', '--no-fund'], { cwd: harness, stdio: 'inherit', shell: true });
    await applyStagedHarnessPatches(path.join(harness, 'node_modules'), harness);
  } finally {
    for (const [name, bytes] of kept) fs.writeFileSync(path.join(harness, name), bytes);
  }
}
