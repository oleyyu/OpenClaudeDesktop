// files-git-3: Preview "Enable/Disable auto verify" must not write through a .claude/launch.json link that resolves
// outside the project (a cloned repo can commit `launch.json -> ../../.zshrc`); a launch.json inside the project still works.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { processWorld, worldOptions, fakeElectron } from './fixtures/preview-r3b-world.mjs';

const require = createRequire(import.meta.url);
const { createPreviewService } = require('../electron/preview-service.cjs');

function service(project) {
  const fake = fakeElectron();
  const instance = createPreviewService({ ...worldOptions(processWorld()), electron: fake.electron, getSession: (id) => ({ id, cwd: project }), logger: { warn() {} } });
  return { instance, sender: fake.sender() };
}

test('files-git-3: auto verify refuses a launch.json link that points outside the project', async (t) => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'cb-fg3-'));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  for (const original of ['export PATH="$HOME/bin:$PATH"\n', '{"token":"abc","x":1}\n']) {
    const outside = path.join(base, 'outside.txt');
    fs.writeFileSync(outside, original);
    const project = path.join(base, 'proj');
    fs.rmSync(project, { recursive: true, force: true });
    fs.mkdirSync(path.join(project, '.claude'), { recursive: true });
    fs.symlinkSync('../../outside.txt', path.join(project, '.claude/launch.json'));
    const { instance, sender } = service(project);
    for (const enabled of [true, false]) {
      await assert.rejects(instance.call(sender, 'preview-auto-verify', { sessionId: 's1', enabled }), /outside the project/);
    }
    assert.equal(fs.readFileSync(outside, 'utf8'), original);
    assert.ok(fs.lstatSync(path.join(project, '.claude/launch.json')).isSymbolicLink());
    await instance.dispose({ graceMs: 10 });
  }
});

test('files-git-3: auto verify still edits a launch.json inside the project', async (t) => {
  const project = fs.mkdtempSync(path.join(os.tmpdir(), 'cb-fg3-in-'));
  t.after(() => fs.rmSync(project, { recursive: true, force: true }));
  fs.mkdirSync(path.join(project, '.claude'));
  fs.writeFileSync(path.join(project, '.claude/launch.json'), '{\n  "version": "0.0.1",\n  "configurations": []\n}\n');
  const { instance, sender } = service(project);
  await instance.call(sender, 'preview-auto-verify', { sessionId: 's1', enabled: true });
  assert.equal(JSON.parse(fs.readFileSync(path.join(project, '.claude/launch.json'), 'utf8')).autoVerify, true);
  await instance.dispose({ graceMs: 10 });
});
