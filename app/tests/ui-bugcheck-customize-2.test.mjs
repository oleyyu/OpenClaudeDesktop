// ui-bugcheck-20261209 customize-2: Settings › Customize › Plugins › a plugin › Skills › a skill. A failed skill switch
// write showed its red error under the skill; going back, opening the same skill again, another plugin's skill, or
// leaving the plugin kept that stale error on screen (PluginsPage held toggleError page-wide and never reset it when the
// open skill or plugin changed; the Skills page does). The real PluginsPage is mounted in the R3b fake DOM over a stub
// store and backend call; nothing is started, no network, no Electron.
import { releaseLoadDocument } from './support/official-dom-at-load.mjs';
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import { withPreviewDom, reactProps } from './fixtures/preview-r3b-dom.mjs';

let server, M, I18n;
before(async () => {
  server = await createServer({ configFile: false, root: path.resolve(import.meta.dirname, '..'), plugins: [react()],
    server: { middlewareMode: true, hmr: false, ws: false, watch: null }, appType: 'custom', logLevel: 'error' });
  I18n = await server.ssrLoadModule('/electron/i18n/index.mjs');
  I18n.setLocale('en-US');
  M = await server.ssrLoadModule('/src/source-customize.jsx');
  releaseLoadDocument();
});
after(() => server?.close());

const flush = async (times = 8) => { for (let i = 0; i < times; i++) await act(async () => { await new Promise(resolve => setImmediate(resolve)); }); };
const fire = (node, name = 'onClick', arg) => act(async () => {
  reactProps(node)[name]?.(arg ?? { preventDefault() {}, stopPropagation() {}, currentTarget: node, target: node, button: 0, detail: 1, defaultPrevented: false });
});

const CWD = '/fixture';
const skillA = { id: 'a', name: 'alpha-skill', skillName: 'alpha-skill', description: 'Alpha skill', path: '/p1/skills/alpha/SKILL.md', scope: 'user', enabled: true, pluginId: 'p1' };
const skillB = { id: 'b', name: 'beta-skill', skillName: 'beta-skill', description: 'Beta skill', path: '/p2/skills/beta/SKILL.md', scope: 'user', enabled: true, pluginId: 'p2' };
const plugin = (id, name) => ({ id, name, pluginName: id, marketplacePath: '/market', enabled: true, installed: true, source: 'local' });
const details = {
  p1: { name: 'p1', skills: [{ name: skillA.name, description: skillA.description, path: skillA.path, enabled: true }] },
  p2: { name: 'p2', skills: [{ name: skillB.name, description: skillB.description, path: skillB.path, enabled: true }] },
};

function makeStore() {
  let failWrites = true;
  const snapshot = {
    skills: { skills: [skillA, skillB], errors: [], status: 'ready', error: '', cwd: CWD },
    plugins: { rows: [plugin('p1', 'Alpha Plugin'), plugin('p2', 'Beta Plugin')], status: 'ready', error: '', cwd: CWD },
    mcp: { rows: [], status: 'ready', error: '', cwd: CWD, threadId: null },
    pluginOps: { install: null },
  };
  const listeners = new Set();
  return {
    getSnapshot: () => snapshot, subscribe: (listener) => { listeners.add(listener); return () => listeners.delete(listener); },
    loadSkills() {}, loadPlugins() {}, loadMcp() {}, loadPluginCatalog() {}, loadMarketplaces() {},
    async setSkillEnabled() { if (failWrites) throw new Error('failed to update skill settings: fixture refused the write'); },
    heal() { failWrites = false; },
  };
}
const call = async ({ operation, pluginName }) => {
  if (operation === 'plugin-read') return { plugin: details[pluginName] };
  if (operation === 'skill-file') return { content: '# skill\n' };
  return null;
};

test('customize-2: a failed plugin-skill switch error does not follow the user to the same or another skill', async () => {
  await withPreviewDom(async (dom) => {
    const store = makeStore();
    const host = dom.document.body.appendChild(dom.document.createElement('div'));
    const root = createRoot(host);
    await act(async () => root.render(React.createElement(M.SourceCustomize, { section: 'customize-plugins', store, cwd: CWD, call, core: 'codex' })));
    await flush();
    const errors = () => host.querySelectorAll('.cz-error').map((node) => node.textContent);
    const skillHeading = () => host.querySelector('[data-cz-detail="skill"] h2')?.textContent ?? null;
    const openPlugin = async (name) => {
      const button = host.querySelector(`button[aria-label="View ${name}"]`);
      assert.ok(button, `the ${name} row has a View button`);
      await fire(button); await flush();
      const tab = host.querySelectorAll('[data-cz-detail="plugin"] [role="tab"]').find((node) => node.textContent === 'Skills');
      assert.ok(tab, 'the plugin page has a Skills tab');
      await fire(tab); await flush();
    };
    const openSkill = async (name) => {
      const item = host.querySelectorAll('[data-cz-detail="plugin"] button.cz-plugin-item').find((node) => node.textContent.includes(name));
      assert.ok(item, `the Skills tab lists ${name}`);
      await fire(item); await flush();
      assert.equal(skillHeading(), name);
    };
    const back = async (detail) => { await fire(host.querySelector(`[data-cz-detail="${detail}"] .cz-drill-header button`)); await flush(); };

    await openPlugin('Alpha Plugin');
    await openSkill('alpha-skill');
    assert.deepEqual(errors(), []);
    const toggle = host.querySelector('[data-cz-detail="skill"] [role="switch"]');
    assert.ok(toggle, 'the skill detail has its switch');
    await fire(toggle); await flush();
    assert.deepEqual(errors(), ['failed to update skill settings: fixture refused the write'], 'the failed write is reported on the skill it was made on');
    store.heal();

    // Back to the plugin, then the same skill again: nothing was attempted, so no error.
    await back('skill');
    assert.equal(host.querySelector('[data-cz-detail="plugin"]') !== null, true);
    await openSkill('alpha-skill');
    assert.deepEqual(errors(), [], 'reopening the skill does not show the earlier failure');

    // A failure, then another plugin's skill that was never toggled.
    store.setSkillEnabled = async () => { throw new Error('failed to update skill settings: fixture refused the write'); };
    await fire(host.querySelector('[data-cz-detail="skill"] [role="switch"]')); await flush();
    assert.equal(errors().length, 1);
    await back('skill');
    await back('plugin');
    await openPlugin('Beta Plugin');
    await openSkill('beta-skill');
    assert.deepEqual(errors(), [], 'another plugin\'s skill does not carry the earlier failure');

    await act(async () => root.unmount());
  });
});
