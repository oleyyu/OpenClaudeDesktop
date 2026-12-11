// v01-fix G1: main.cjs's "local-projects" handed localProjects its config object. create stats (a chosen folder) or
// makes (its own folder) the project's folder and then set config.localProjects; open stats the folder and then set
// config.surfaceFolders. main's "settings" handler (and the workflow tool's updateConfig) replace config with a shallow
// copy, so a Settings save during those awaits left the new project, or Cowork's folder, on a discarded object: the
// live config and the save() main runs next had neither. main now passes getConfig, read after the awaits; create also
// keeps a project another create added meanwhile (it used to write the list it read before its await).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { localProjects } from '../electron/local-projects.mjs';

const main = fs.readFileSync(new URL('../electron/main.cjs', import.meta.url), 'utf8');

function tempDir(t) {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'local-projects-live-')));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}
// main.cjs "settings": config = {...settingsPatch(config, p), ...desktopPatch(p)} (preferences.mjs: { ...config }).
const settingsSave = (world) => { world.config = { ...world.config, sidebarWidth: 300 }; };

test('main.cjs hands localProjects a getter for its config', () => {
  const start = main.indexOf('case "local-projects": {');
  const text = main.slice(start, main.indexOf('\n      case ', start + 1));
  assert.match(text, /await localProjects\(config, p, \{\n\s+getConfig: \(\) => config,/);
});

for (const folder of [false, true]) {
  test(`a Settings save while create ${folder ? 'checks the chosen folder' : 'makes the project folder'} keeps the project in the live config`, async (t) => {
    const dataDir = tempDir(t), chosen = folder ? tempDir(t) : null;
    const world = { config: { localProjects: [{ id: 'old', name: 'Old', cwd: '/old' }] } };
    const pending = localProjects(world.config, { action: 'create', name: 'Research', ...(chosen ? { folder: chosen } : {}) }, { dataDir, getConfig: () => world.config });
    settingsSave(world); // localProjects is now awaiting fs.stat / fs.mkdir
    const project = await pending;
    assert.deepEqual(world.config.localProjects.map((entry) => entry.id), ['old', project.id]);
    if (chosen) assert.equal(project.cwd, chosen);
    assert.equal(world.config.sidebarWidth, 300, 'the Settings change is kept');
  });
}

test('a Settings save while open checks the folder still makes it Cowork\'s folder in the live config', async (t) => {
  const dataDir = tempDir(t), cwd = tempDir(t);
  const world = { config: { localProjects: [{ id: 'p', name: 'P', cwd }], surfaceFolders: { chat: '/chat' } } };
  const pending = localProjects(world.config, { action: 'open', id: 'p' }, { dataDir, getConfig: () => world.config, now: () => 'later' });
  settingsSave(world); // localProjects is now awaiting fs.stat
  await pending;
  assert.deepEqual(world.config.surfaceFolders, { chat: '/chat', cowork: cwd });
  assert.equal(world.config.localProjects[0].updatedAt, 'later');
  assert.equal(world.config.sidebarWidth, 300);
});

test('two creates at once both stay in the list', async (t) => {
  const dataDir = tempDir(t);
  const config = {};
  const [a, b] = await Promise.all([localProjects(config, { action: 'create', name: 'A' }, { dataDir }), localProjects(config, { action: 'create', name: 'B' }, { dataDir })]);
  assert.deepEqual(config.localProjects.map((entry) => entry.id).sort(), [a.id, b.id].sort());
});
