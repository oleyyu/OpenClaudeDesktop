// v01-fix G1: finalizeActiveConnection handed importSections its config object, and the import wrote Codex's Pinned id
// (codexPinnedSectionId) and the custom groups onto it once threadSection/list answered. main.cjs's "settings" handler
// (and the workflow tool's updateConfig) replace config with a shallow copy, so a Settings save during the listing left
// the import on a discarded object: the sidebar-state main then emitted and the config it saved had no Codex Pinned
// section and no Codex groups until the next connect. main now passes a getter, read once the listing answers.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
const sections = createRequire(import.meta.url)('../electron/codex-sections.cjs');

const main = fs.readFileSync(new URL('../electron/main.cjs', import.meta.url), 'utf8');

function owner(list, onList = () => {}) {
  return { serverInfo: { engine: 'codex', capabilities: {} }, request: async (method) => {
    if (method === 'threadSection/list') { await onList(); return { data: list, nextCursor: null }; }
    return {};
  } };
}
const LIST = [{ id: 'sec-pin', name: 'Pinned' }, { id: 'sec-a', name: 'Auth work' }];

test('main.cjs hands importSections a getter for its config, not the object', () => {
  const start = main.indexOf('async function finalizeActiveConnection(');
  const text = main.slice(start, main.indexOf('\n}\n', start));
  assert.match(text, /codexSections\.importSections\(owner, \(\) => config\)\.then\(/);
});

test('a Settings save during threadSection/list keeps the import in the live config', async () => {
  const world = { config: { sessionMetadata: {} } };
  // main.cjs "settings": config = {...settingsPatch(config, p), ...desktopPatch(p)} (preferences.mjs: { ...config }).
  const codex = owner(LIST, () => { world.config = { ...world.config, sidebarWidth: 300 }; });
  assert.equal(await sections.importSections(codex, () => world.config), true);
  assert.equal(world.config.codexPinnedSectionId, 'sec-pin');
  assert.deepEqual(world.config.customGroups.map((group) => [group.name, group.codexSectionId]), [['Auth work', 'sec-a']]);
  assert.equal(world.config.sidebarWidth, 300, 'the Settings change is kept');
});

test('groups replaced in the live config during the listing are the ones the import extends', async () => {
  const world = { config: { customGroups: [{ id: 'g1', name: 'Docs' }], sessionMetadata: {} } };
  // A shallow copy, then a group rename (sidebar-sections-store.mjs maps customGroups to a new array).
  const codex = owner(LIST, () => { world.config = { ...world.config, customGroups: [{ id: 'g1', name: 'Docs v2' }] }; });
  assert.equal(await sections.importSections(codex, () => world.config), true);
  assert.deepEqual(world.config.customGroups.map((group) => [group.id === 'g1' ? 'g1' : 'new', group.name, group.codexSectionId ?? null]),
    [['g1', 'Docs v2', null], ['new', 'Auth work', 'sec-a']]);
});

test('a plain config object still works (tests and older callers)', async () => {
  const config = { customGroups: [], sessionMetadata: {} };
  assert.equal(await sections.importSections(owner(LIST), config), true);
  assert.equal(config.codexPinnedSectionId, 'sec-pin');
  assert.equal(config.customGroups.length, 1);
});
