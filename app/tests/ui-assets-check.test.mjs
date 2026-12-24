// The Windows package is refused unless it carries the UI assets the macOS build made (scripts/ui-assets-check.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { ASSET_PATHS, COPY_HELP, checkUiAssets } from '../scripts/ui-assets-check.mjs';

const sha = (text) => createHash('sha256').update(text).digest('hex');
function folder(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ui-assets-')); t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const files = { 'assets/v1/index.css': 'official', 'reference/player.js': 'player', 'assets/official-4.16-restated.css': 'restated', 'assets/legacy-utilities.css': 'legacy' };
  for (const [name, text] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true }); fs.writeFileSync(path.join(dir, name), text); }
  fs.writeFileSync(path.join(dir, 'ui-provenance.json'), JSON.stringify({ files: ['assets/v1/index.css', 'reference/player.js'].map((name) => ({ output: `public/${name}`, outputSha256: sha(files[name]) })) }));
  fs.writeFileSync(path.join(dir, 'official-4.16-restated.json'), JSON.stringify({ outputSha256: sha('restated') }));
  fs.writeFileSync(path.join(dir, 'style-compatibility.json'), JSON.stringify({ outputSha256: sha('legacy') }));
  return dir;
}

test('the macOS assets pass', (t) => {
  assert.deepEqual(checkUiAssets(folder(t)), { ok: true, problems: [] });
});

test('a stand-in sheet, a missing file or a missing record is named', (t) => {
  const dir = folder(t);
  fs.writeFileSync(path.join(dir, 'assets/legacy-utilities.css'), '/* placeholder */');
  fs.rmSync(path.join(dir, 'reference/player.js'));
  assert.deepEqual(checkUiAssets(dir).problems, ['reference/player.js is missing', "assets/legacy-utilities.css is not the macOS build's file"]);
  fs.rmSync(path.join(dir, 'ui-provenance.json'));
  assert.ok(checkUiAssets(dir).problems.includes('ui-provenance.json is missing or lists no files'));
});

test('the help names every path to copy', () => {
  for (const name of ASSET_PATHS) assert.ok(COPY_HELP.includes(`app/public/${name}`), name);
});
