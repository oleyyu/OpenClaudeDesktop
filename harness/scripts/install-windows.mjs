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

export function writeWindowsManifests(dir) {
  for (const [name, windows] of Object.entries(PAIR)) fs.copyFileSync(path.join(harness, windows), path.join(dir, name));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.platform !== 'win32') throw new Error('Windows only: run `npm install` in harness/ on this platform.');
  // npm reads only its own file names: they hold the Windows pair while it runs, then the checkout's are put back.
  const kept = Object.keys(PAIR).map((name) => [name, fs.readFileSync(path.join(harness, name))]);
  try {
    writeWindowsManifests(harness);
    execFileSync('npm.cmd', ['ci', '--no-audit', '--no-fund'], { cwd: harness, stdio: 'inherit', shell: true });
  } finally {
    for (const [name, bytes] of kept) fs.writeFileSync(path.join(harness, name), bytes);
  }
}
