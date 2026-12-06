import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

// port-v01-shell: a plugin's Settings tab (0.3 source-plugin-settings-tab.jsx + electron/plugin-options.cjs, official
// 3.6556.2 c24c8737b ol / yc / bc) on 0.1, drawn with 0.1's own parts. Backend tests are 0.3's (w10-plugin-settings-tab);
// the tab and panel are server-rendered through vite.
const require = createRequire(import.meta.url);
const app = path.resolve(import.meta.dirname, '..');
const count = (text, needle) => text.split(needle).length - 1;
createRequire(path.join(app, 'package.json'))('react-dom').createPortal = children => children;
globalThis.document ??= { body: { nodeType: 1 }, documentElement: { dataset: {} } };

function pluginDir(manifest) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'plugin-options-'));
  fs.mkdirSync(path.join(dir, '.claude-plugin'));
  fs.writeFileSync(path.join(dir, '.claude-plugin', 'plugin.json'), JSON.stringify(manifest));
  return dir;
}
const MANIFEST = { name: 'weather', userConfig: {
  apiKey: { type: 'string', title: 'API key', description: 'Your key', required: true, sensitive: true },
  units: { type: 'string', title: 'Units', options: ['metric', 'imperial'], default: 'metric' },
  verbose: { type: 'boolean', title: 'Verbose' },
  city: { type: 'string', title: 'City' },
  retries: { type: 'number', title: 'Retries' },
} };

test('plugin-options.cjs: reads userConfig from the manifest and answers the u2 shape (ccd only)', async () => {
  const { createPluginOptions, declaredOptions, pluginFolderFrom } = require('../electron/plugin-options.cjs');
  const dir = pluginDir(MANIFEST), storeDir = fs.mkdtempSync(path.join(os.tmpdir(), 'plugin-store-'));
  const store = createPluginOptions({ storePath: () => path.join(storeDir, 'plugin-options.json'), locate: async id => id === 'weather@local' ? dir : null });
  assert.equal(await store.get('weather@local', { mode: 'cloud' }), null, 'Eva: only the ccd context');
  assert.equal(await store.get('other', { mode: 'ccd' }), null, 'no folder → no tab');
  const view = await store.get('weather@local', { mode: 'ccd' });
  assert.deepEqual(Object.keys(view.schema), ['apiKey', 'units', 'verbose', 'city', 'retries']);
  assert.deepEqual(view.schema.apiKey, { type: 'string', title: 'API key', description: 'Your key', required: true, sensitive: true });
  assert.equal(view.schema.units.default, true, 'u2: a declared default reads as true');
  assert.deepEqual(view.choices, { units: ['metric', 'imperial'], verbose: ['true', 'false'] });
  assert.equal(view.inputs.units, 'metric');
  assert.equal(view.inputs.apiKey, '');
  assert.deepEqual(view.configured, []);
  assert.deepEqual(view.unconfigured, ['apiKey', 'units', 'verbose', 'city', 'retries']);
  // g: a manifest name with "@", no name or an empty userConfig gives no tab.
  assert.equal(declaredOptions({ name: 'a@b', userConfig: { x: {} } }), null);
  assert.equal(declaredOptions({ userConfig: { x: {} } }), null);
  assert.equal(declaredOptions({ name: 'a', userConfig: {} }), null);
  assert.equal(pluginFolderFrom({ marketplaces: [{ plugins: [{ id: 'p', installed: true, source: { type: 'local', path: dir } }] }] }, 'p'), dir);
  assert.equal(pluginFolderFrom({ marketplaces: [{ plugins: [{ id: 'p', source: { type: 'remote', path: dir } }] }] }, 'p'), null);
  assert.equal(pluginFolderFrom({ marketplaces: [{ plugins: [{ id: 'p', source: { type: 'local', path: 'relative' } }] }] }, 'p'), null);
});
test('plugin-options.cjs: saving follows F (consent for visible values, secrets hidden, limits, refusals)', async () => {
  const { createPluginOptions } = require('../electron/plugin-options.cjs');
  const dir = pluginDir(MANIFEST), storeDir = fs.mkdtempSync(path.join(os.tmpdir(), 'plugin-store-'));
  const asked = [];
  let reply = 'confirmed';
  const store = createPluginOptions({ storePath: () => path.join(storeDir, 'plugin-options.json'), locate: async () => dir,
    confirm: async request => { asked.push(request); return reply; }, seal: value => ({ sealed: `x${value}` }), unseal: value => typeof value?.sealed === 'string' ? value.sealed.slice(1) : undefined });
  const ccd = { mode: 'ccd' };
  assert.deepEqual(await store.set('weather@local', { nope: '1' }, ccd), { success: false, refused: { message: 'The plugin declares no such option.' } });
  assert.deepEqual(await store.set('weather@local', { apiKey: '' }, ccd), { success: true, saved: [] }, 'a blank secret keeps its value');
  assert.deepEqual(await store.set('weather@local', { city: 'x'.repeat(1001) }, ccd), { success: false, tooLong: { option: 'city', max: 1000 } });
  assert.deepEqual(await store.set('weather@local', { retries: 'many' }, ccd), { success: false, refused: { option: 'retries', message: '' } });
  // A secret alone after a press is saved without asking (y is skipped: `r && a.open.length === 0 && o === "no"`).
  assert.deepEqual(await store.set('weather@local', { apiKey: 'sk-1' }, ccd), { success: true, saved: ['apiKey'] });
  assert.equal(asked.length, 0);
  // Visible values ask first; Cancel saves nothing.
  reply = 'declined';
  assert.deepEqual(await store.set('weather@local', { city: 'Oslo' }, ccd), { success: false, unconfirmed: 'declined' });
  assert.equal(asked.length, 1);
  assert.deepEqual(asked[0].open, ['⁨City⁩: “⁦Oslo⁩”']);
  reply = 'confirmed';
  assert.deepEqual(await store.set('weather@local', { city: 'Oslo', units: 'imperial', verbose: 'true' }, ccd), { success: true, saved: ['units', 'verbose', 'city'] });
  const view = await store.get('weather@local', ccd);
  assert.deepEqual(view.configured, ['apiKey', 'units', 'verbose', 'city']);
  assert.deepEqual(view.unconfigured, ['retries']);
  assert.equal(view.inputs.city, 'Oslo');
  assert.equal(view.inputs.apiKey, '', 'a saved secret is never sent back');
  const saved = JSON.parse(fs.readFileSync(path.join(storeDir, 'plugin-options.json'), 'utf8'));
  assert.deepEqual(saved.plugins['weather@local'].values.apiKey, { sealed: 'xsk-1' }, 'secrets are sealed on disk');
  assert.equal(fs.statSync(path.join(storeDir, 'plugin-options.json')).mode & 0o777, 0o600);
  // An unchanged visible value is not asked about again.
  asked.length = 0;
  assert.deepEqual(await store.set('weather@local', { city: 'Oslo' }, ccd), { success: true, saved: [] });
  assert.equal(asked.length, 0);
  assert.deepEqual(await store.set('weather@local', { city: 'Oslo' }, { mode: 'cloud' }), { success: false });
});
test('plugin-options.cjs: the consent dialog is the original y (Cancel first and default, 700 ms dwell)', async () => {
  const { consentDialog } = require('../electron/plugin-options.cjs');
  const shown = [];
  let clock = 0;
  const ask = consentDialog({ showMessageBox: async (window, options) => { shown.push(options); clock += 800; return { response: 1 }; }, focusedWindow: () => ({}), appName: () => 'App', now: () => clock });
  assert.equal(await ask({ plugin: 'weather', open: ['City: “Oslo”'], secret: [], pressed: true }), 'confirmed');
  assert.deepEqual(shown[0], { type: 'question', title: 'App', message: 'Save these settings for the plugin “weather”?', detail: 'City: “Oslo”', buttons: ['Cancel', 'Save'], defaultId: 0, cancelId: 0, noLink: true });
  const fast = consentDialog({ showMessageBox: async () => ({ response: 1 }), focusedWindow: () => ({}), appName: () => 'App', now: () => 0 });
  assert.equal(await fast({ plugin: 'w', open: ['a'], secret: [], pressed: true }), 'unavailable', 'answered before it could be read');
  assert.equal(await consentDialog({ showMessageBox: async () => ({ response: 1 }), focusedWindow: () => null, appName: () => 'App' })({ plugin: 'w', open: [], secret: [], pressed: true }), 'unavailable');
});

test('w11 sweep: mP(e) — a primary click or an activation key in the last 1.5 s, read once (EYn / DYn / mP)', () => {
  const { createGestureTracker } = require('../electron/plugin-options.cjs');
  const { EventEmitter } = require('node:events');
  let clock = 10000;
  const gestures = createGestureTracker({ now: () => clock }), contents = new EventEmitter();
  assert.equal(gestures.pressed(contents), false, 'not tracked yet');
  gestures.track(contents); gestures.track(contents);
  assert.equal(contents.listenerCount('input-event'), 1, 'one tracker per webContents');
  contents.emit('input-event', {}, { type: 'mouseDown' }); clock += 100; contents.emit('input-event', {}, { type: 'mouseUp' });
  clock += 1000;
  assert.equal(gestures.pressed(contents), true);
  assert.equal(gestures.pressed(contents), false, 'one press answers one save');
  contents.emit('input-event', {}, { type: 'mouseDown' }); contents.emit('input-event', {}, { type: 'mouseUp' }); clock += 1501;
  assert.equal(gestures.pressed(contents), false, 'older than 1.5 s');
  contents.emit('input-event', {}, { type: 'mouseDown', modifiers: ['rightButtonDown'] }); contents.emit('input-event', {}, { type: 'mouseUp', modifiers: ['rightButtonDown'] });
  assert.equal(gestures.pressed(contents), false, 'not the primary button');
  contents.emit('input-event', {}, { type: 'mouseDown' }); clock += 5001; contents.emit('input-event', {}, { type: 'mouseUp' });
  assert.equal(gestures.pressed(contents), false, 'a press held longer than 5 s is no click');
  contents.emit('before-input-event', {}, { type: 'keyDown', key: 'Enter', isAutoRepeat: true });
  assert.equal(gestures.pressed(contents), false, 'auto-repeat');
  contents.emit('before-input-event', {}, { type: 'keyDown', key: ' ' });
  assert.equal(gestures.pressed(contents), true);
  contents.emit('before-input-event', {}, { type: 'keyDown', key: 'a' });
  assert.equal(gestures.pressed(contents), false, 'not an activation key');
});

let server, Tab, React, render;
before(async () => {
  React = (await import('react')).default;
  ({ renderToStaticMarkup: render } = await import('react-dom/server'));
  const { createServer } = await import('vite'), react = (await import('@vitejs/plugin-react')).default;
  server = await createServer({ configFile: false, root: app, plugins: [react()], server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom', logLevel: 'error' });
  Tab = await server.ssrLoadModule('/src/source-plugin-settings-tab.jsx');
});
after(() => server?.close());

const OPTIONS = {
  schema: { apiKey: { type: 'string', title: 'API key', required: true, sensitive: true }, units: { type: 'string', title: 'Units', default: true }, verbose: { type: 'boolean', title: 'Verbose', description: 'More logs' }, region: { type: 'string', title: 'Region' } },
  inputs: { apiKey: '', units: 'metric', verbose: 'false', region: 'eu' },
  choices: { units: ['metric', 'imperial'], verbose: ['true', 'false'], region: ['eu', 'us', 'ap', 'sa', 'af', 'me'] },
  configured: [], unconfigured: ['apiKey', 'units', 'verbose', 'region'],
};

test('yc / vc: "Settings" with a warning "Needs setup" badge only while a required field is empty', () => {
  assert.equal(Tab.pluginOptionsNeedSetup(OPTIONS), true);
  assert.equal(Tab.pluginOptionsNeedSetup({ ...OPTIONS, unconfigured: ['units'] }), false);
  assert.equal(Tab.pluginOptionsNeedSetup({ ...OPTIONS, schema: { ...OPTIONS.schema, apiKey: { required: true, default: true } } }), false);
  const label = render(React.createElement(Tab.PluginSettingsTabLabel, { options: OPTIONS }));
  assert.equal(label, '<span class="cz-plugin-settings-label">Settings<span class="cz-badge" data-variant="warning" data-size="xs">Needs setup</span></span>');
  assert.doesNotMatch(render(React.createElement(Tab.PluginSettingsTabLabel, { options: { ...OPTIONS, unconfigured: [] } })), /Needs setup/);
  assert.equal(Tab.pluginOptionsShape({ schema: {}, inputs: {}, choices: {}, configured: [], unconfigured: [] }), null);
  assert.equal(Tab.pluginOptionsShape(null), null);
  assert.deepEqual(Tab.pluginSettingsTab(OPTIONS), { id: 'settings', label: 'Settings', description: '', items: [], options: OPTIONS });
  assert.equal(Tab.pluginSettingsTab(null), null);
});

test('bc: intro, setup notice, one field per schema entry (password, radios, checkbox, select) and a secondary Save', () => {
  const html = render(React.createElement(Tab.PluginSettingsPanel, { pluginId: 'weather@local', options: OPTIONS, save: async () => ({ success: true }) }));
  assert.match(html, /^<div class="cpo-panel" data-plugin-settings="weather@local"><form data-cds="Form" novalidate="" class="cpo-form">/i);
  assert.match(html, /<p class="cpo-intro">These values are saved on this computer and used only by new sessions that run on it, not by SSH, WSL, or cloud sessions\.<\/p>/);
  assert.match(html, /data-plugin-needs-setup=""[^]*Parts of this plugin won’t work until you fill in the required fields\./);
  assert.match(html, /API key \(required\)/);
  assert.match(html, /type="password"/);
  assert.match(html, /data-1p-ignore=""/);
  assert.match(html, /role="radiogroup" aria-label="Units"/);
  assert.equal(count(html, 'type="radio"'), 2, 'units: 2 choices → radios');
  assert.match(html, /data-cds="Checkbox"[^]*Verbose[^]*More logs/);
  assert.match(html, /class="sselect/, 'region: 6 choices → SourceSelect');
  assert.doesNotMatch(html.match(/<button[^>]*type="submit"[^>]*>/)?.[0] ?? '', /disabled=""/, 'the unconfigured choices make Save available');
  const quiet = render(React.createElement(Tab.PluginSettingsPanel, { pluginId: 'p', options: { schema: { city: { title: 'City' } }, inputs: { city: 'Oslo' }, choices: {}, configured: ['city'], unconfigured: [] }, save: async () => ({}) }));
  assert.match(quiet.match(/<button[^>]*type="submit"[^>]*>/)?.[0] ?? '', /disabled=""/);
  assert.doesNotMatch(quiet, /data-plugin-needs-setup/);
  const kept = render(React.createElement(Tab.PluginSettingsPanel, { pluginId: 'p', options: { ...OPTIONS, configured: ['apiKey'], unconfigured: ['units', 'verbose', 'region'] }, save: async () => ({}) }));
  assert.match(kept, /A value is saved and isn’t shown\. Leave this blank to keep it\./);
  assert.doesNotMatch(kept, /API key \(required\)/);
});

test('wiring: PluginDetail adds the Settings tab after its content tabs; main.cjs answers plugin-options; zh covers the copy', async () => {
  const customize = fs.readFileSync(path.join(app, 'src/source-customize.jsx'), 'utf8');
  assert.equal(count(customize, 'const pluginOptions = usePluginOptions(plugin.id, !!detail, pluginOptionsApi, cwd);'), 1);
  assert.equal(count(customize, 'const settings = detail ? pluginSettingsTab(pluginOptions.data) : null;'), 1);
  assert.equal(count(customize, "entry.id === 'settings' ? <PluginSettingsTabLabel options={entry.options} />"), 1);
  assert.equal(count(customize, "tab.id === 'settings' ? <PluginSettingsPanel key={plugin.id} pluginId={plugin.id} options={tab.options} save={pluginOptions.save} />"), 1);
  assert.equal(count(customize, 'serverBusy={serverBusy} cwd={cwd||null}/>'), 1);
  const main = fs.readFileSync(path.join(app, 'electron/main.cjs'), 'utf8');
  assert.equal(count(main, 'require("./plugin-options.cjs")'), 1);
  assert.equal(count(main, 'pluginOptions.gestures.track(e.sender); return p?.op === "set" ? pluginOptions.set(p.pluginId, p.values, p.pluginContext, { pressed: pluginOptions.gestures.pressed(e.sender), cwd: p.cwd }) : pluginOptions.get(p?.pluginId, p?.pluginContext, { cwd: p?.cwd });'), 1);
  assert.equal(count(main, 'locate: async (pluginId, cwd) => pluginFolderFrom(await customizeOperations.run({ operation: "plugins", cwd }), pluginId),'), 1);
  const { default: zh } = await import('../electron/i18n/zh-CN/index.mjs');
  for (const key of ['Settings', 'Needs setup', 'Couldn’t save changes. Try again.', 'Too many changes to save at once. Save a few settings at a time.',
    'Settings saved. New sessions will use them.', 'This value wasn’t accepted. Check it and try again.', 'Use {max} characters or fewer.', '{label} (required)',
    'A value is saved and isn’t shown. Leave this blank to keep it.', 'These values are saved on this computer and used only by new sessions that run on it, not by SSH, WSL, or cloud sessions.',
    'Parts of this plugin won’t work until you fill in the required fields.', 'Save', 'Cancel', 'and {count} more',
    'Choose {cancelLabel} unless you just pressed Save on a plugin’s Settings tab.', 'Save these settings for the plugin “{plugin}”?', '{title}: value hidden'])
    assert.ok(Object.hasOwn(zh, key), key);
  const source = fs.readFileSync(path.join(app, 'src/source-plugin-settings-tab.jsx'), 'utf8');
  assert.doesNotMatch(source, /cds-core|generated\/view-tabs|generated\/r4e-plugin/, '0.1 parts only');
});
