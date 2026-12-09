// files-git-4: quitting (dispose) while a dev server is still starting (spawnEnv's login-shell read, or the port probe)
// must not spawn its process afterwards: it would run detached, outlive the app and hold its port.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { processWorld, worldOptions, fakeElectron } from './fixtures/preview-r3b-world.mjs';

const require = createRequire(import.meta.url);
const { createPreviewService } = require('../electron/preview-service.cjs');

test('files-git-4: a server still in spawnEnv when the service is disposed never spawns', async (t) => {
  const world = processWorld();
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'cb-fg4-'));
  t.after(() => { for (const c of world.children) c.kill(); fs.rmSync(cwd, { recursive: true, force: true }); });
  fs.mkdirSync(path.join(cwd, '.claude'));
  fs.writeFileSync(path.join(cwd, 'server.js'), '');
  fs.writeFileSync(path.join(cwd, '.claude/launch.json'), JSON.stringify({ version: '0.0.1', configurations: [{ name: 'web', runtimeExecutable: process.execPath, runtimeArgs: ['server.js'], port: 43111 }] }));
  let releaseEnv; let envAsked = false;
  const envGate = new Promise((resolve) => { releaseEnv = resolve; });
  const fake = fakeElectron();
  const instance = createPreviewService({ ...worldOptions(world), electron: fake.electron, getSession: (id) => ({ id, cwd }), logger: { warn() {} },
    spawnEnv: async () => { envAsked = true; await envGate; return { ...process.env }; } });
  const start = instance.call(fake.sender(), 'preview-server-start', { sessionId: 's1', name: 'web' }).catch((e) => ({ error: e.message }));
  for (let i = 0; !envAsked && i < 400; i++) await new Promise((r) => setTimeout(r, 5));
  assert.ok(envAsked, 'the start reached spawnEnv');
  await instance.dispose({ graceMs: 20 });
  releaseEnv();
  const result = await start;
  await new Promise((r) => setTimeout(r, 50));
  assert.deepEqual(world.children.filter((c) => !c.killed && c.exitCode === null), []);
  assert.notEqual(result?.ok, true);
});
