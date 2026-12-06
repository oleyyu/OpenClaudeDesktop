import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import zh from '../electron/i18n/zh-CN/index.mjs';
import { providerForModel, providerWithoutModel } from '../electron/prefs/model-settings.mjs';
import { PALETTE_SETTINGS_SECTIONS } from '../src/sidebar-palette-model.mjs';

// port-v01-shell: Settings › Memory on 0.1 (0.3's chat-memory backend by way of the 0.2 port, a page drawn with 0.1's
// settings parts) and
// Settings › Models › Remove model (0.3's provider-remove-model). Pages are server-rendered through vite (portals inline,
// effects not run); the provider op runs against a temporary folder.
const app = path.resolve(import.meta.dirname, '..');
const local = file => fs.readFileSync(path.join(app, file), 'utf8');
const require = createRequire(path.join(app, 'package.json'));
require('react-dom').createPortal = children => children;
globalThis.innerWidth = 1200;
globalThis.document ??= { body: { nodeType: 1 }, documentElement: { dataset: {}, getAttribute: () => null } };

let server, React, render, Memory, i18n;
before(async () => {
  React = require('react');
  render = require('react-dom/server').renderToStaticMarkup;
  const { createServer } = await import('vite'), react = (await import('@vitejs/plugin-react')).default;
  server = await createServer({ configFile: false, root: app, plugins: [react()], server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom', logLevel: 'error' });
  Memory = await server.ssrLoadModule('/src/source-settings-memory.jsx');
  i18n = await server.ssrLoadModule('/electron/i18n/index.mjs');
});
after(async () => { i18n?.setLocale('en-US'); await server?.close(); });

const STATE = (settings, memory = { memory: '', controls: [], updated_at: null }, synthesizing = false) => ({ settings: { enabled: false, paused: false, referenceChats: true, threads: {}, ...settings }, memory, synthesizing });
const page = (state, boot = {}) => render(React.createElement(Memory.SourceSettingsMemory, { desktopCall: async () => state, boot, initialState: state }));

test('Settings nav and palette: Memory after Usage (2.31226.0 shared-19: id memory, icon Memory)', () => {
  const settings = local('src/source-settings.jsx');
  const usage = settings.indexOf("{id:'usage',label:'Usage'"), memory = settings.indexOf("{id:'memory',label:'Memory',icon:'Memory',group:'Settings'");
  assert.ok(usage > 0 && memory > usage && memory < settings.indexOf("{id:'theme',label:'Theme'"));
  assert.match(settings, /page:SourceSettingsMemory\}/);
  assert.deepEqual(PALETTE_SETTINGS_SECTIONS.slice(0, 4).map(([id]) => id), ['preferences', 'privacy', 'usage', 'memory']);
  const ion = path.resolve(app, '../reference/installed-2.31226.0-20261012/ion-dist/assets/v1');
  const shared19 = fs.readFileSync(path.join(ion, fs.readdirSync(ion).find(name => name.startsWith('shared-19-'))), 'utf8');
  assert.ok(shared19.includes('id:"memory",href:"/customize/memory"') && shared19.includes('testId:"memory-settings"'));
});

test('SSR off: both switches, the first-time description, no summary row; the local note', () => {
  const html = page(STATE({}));
  assert.ok(html.includes('data-settings-memory=""'));
  assert.ok(html.includes('Search and reference chats') && html.includes('Allow Claude to search for relevant details in past chats.'));
  assert.ok(html.includes('Generate memory from chat history'));
  assert.ok(html.includes('Memory includes your entire chat history with Claude.'), 'never chosen');
  assert.ok(html.includes('Memory is kept on this computer'));
  assert.equal(html.includes('data-memory-summary'), false, 'the summary row only while memory is on');
  assert.match(html, /role="switch"[^>]*aria-checked="true"[^>]*aria-label="Search and reference chats"|aria-label="Search and reference chats"[^>]*aria-checked="true"/);
});

test('SSR on: the chosen description, "No memory yet" or "View and manage memory · Updated …"', () => {
  const empty = page(STATE({ enabled: true, userSetting: true }));
  assert.ok(empty.includes('This setting controls memory for both chats and projects.'));
  assert.match(empty, /data-memory-summary="empty"[\s\S]*Chat memory[\s\S]*No memory yet/);
  const writing = page(STATE({ enabled: true, userSetting: true }, undefined, true));
  assert.ok(writing.includes('Writing memory…'));
  const full = page(STATE({ enabled: true, userSetting: true }, { memory: '## Work\n- Builds desktop apps', controls: [], updated_at: '2026-11-10T08:00:00Z' }), { coworkEnabled: true });
  assert.match(full, /<button type="button" data-memory-summary=""[^>]*>[\s\S]*View and manage memory[\s\S]*Updated Nov 10, 2026/);
  assert.ok(full.includes('and Cowork sessions. This setting also applies to projects.'));
  // Paused reads as off: no summary.
  assert.equal(page(STATE({ enabled: false, paused: true, userSetting: false })).includes('data-memory-summary'), false);
});

test('SSR dialogs: Turn off (Pause / Reset radios), Manage memory (summary, edit field, Manage edits) and the edits view', () => {
  const off = render(React.createElement(Memory.MemoryTurnOffDialog, { open: true, onClose() {}, onConfirm: async () => {} }));
  assert.ok(off.includes('Turn off memory'));
  assert.match(off, /role="radio" aria-checked="true" data-value="pause"/);
  assert.match(off, /role="radio" aria-checked="false" data-value="reset"/);
  assert.ok(off.includes('This will permanently delete all memories, including project memories.'));
  const memory = { memory: '## Work\n- Builds **desktop** apps', controls: ['I like cats'], updated_at: '2026-11-10T08:00:00Z' };
  const manage = render(React.createElement(Memory.MemoryManageDialog, { open: true, onClose() {}, memory, busy: false, onControls() {} }));
  assert.ok(manage.includes('Manage memory') && manage.includes('This summary is regenerated each night'));
  assert.ok(manage.includes('<strong>desktop</strong>'), 'the memory is Markdown');
  assert.match(manage, /aria-label="Tell Claude what to remember or forget"[^>]*placeholder="Tell Claude what to remember or forget..."|placeholder="Tell Claude what to remember or forget..."[^>]*aria-label="Tell Claude what to remember or forget"/);
  assert.match(manage, /Manage edits[\s\S]*smem-count">1</);
  const busy = render(React.createElement(Memory.MemoryManageDialog, { open: true, onClose() {}, memory, busy: true, onControls() {} }));
  assert.ok(busy.includes('Updating memory...'));
  const edits = render(React.createElement(Memory.MemoryManageDialog, { open: true, onClose() {}, memory, busy: false, onControls() {}, initialView: 'edits' }));
  assert.ok(edits.includes('Back to memory') && edits.includes('Clear edits') && edits.includes('aria-label="Remove edit"') && edits.includes('I like cats'));
  const maxed = render(React.createElement(Memory.MemoryManageDialog, { open: true, onClose() {}, memory: { ...memory, controls: Array.from({ length: Memory.MAX_EDITS }, (_, i) => `e${i}`) }, busy: false, onControls() {} }));
  assert.ok(maxed.includes('placeholder="Maximum edits reached"'));
  assert.equal(render(React.createElement(Memory.MemoryManageDialog, { open: true, onClose() {}, memory: { memory: '' }, onControls() {} })), '', 'nothing to manage without a memory');
});

test('zh-CN: every Memory string resolves, and the page renders in Chinese', () => {
  const block = local('src/source-settings-memory.jsx');
  const copy = block.slice(block.indexOf('export const MEMORY_COPY'), block.indexOf('});', block.indexOf('export const MEMORY_COPY')));
  const keys = [...copy.matchAll(/: '((?:[^'\\]|\\.)*)',/g)].map(match => match[1]);
  assert.ok(keys.length >= 30);
  for (const key of keys) assert.ok(zh[key], key);
  i18n.setLocale('zh-CN');
  try {
    const html = page(STATE({ enabled: true, userSetting: true }, { memory: 'x', controls: [], updated_at: '2026-11-10T08:00:00Z' }));
    assert.ok(html.includes('搜索并引用聊天') && html.includes('根据聊天记录生成记忆') && html.includes('查看和管理记忆') && html.includes('记忆保存在这台电脑上'));
  } finally { i18n.setLocale('en-US'); }
});

test('the backend: settings, Pause, Reset and an edit through the same run() Settings calls', async () => {
  const { createChatMemory, memoryPaths } = await import('../electron/chat-memory.mjs');
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'memory-port-'));
  const config = { threadIds: ['c1'], archivedThreadIds: [], sessionMetadata: { c1: { surface: 'chat' } }, threadMetadata: { c1: { name: 'Trip', updatedAt: 100 } } };
  const prompts = [];
  const memory = createChatMemory({ dataDir, getConfig: () => config, save() {},
    request: async () => ({ thread: { turns: [{ id: 't', items: [{ type: 'userMessage', content: [{ type: 'text', text: 'I live in Oslo' }] }, { type: 'agentMessage', text: 'Noted.' }] }] } }),
    hidden: { run: async prompt => { prompts.push(prompt); return '- Lives in Oslo'; }, observe: () => false } });
  try {
    let state = await memory.run({ op: 'state' });
    assert.deepEqual([state.settings.enabled, state.settings.referenceChats, state.memory.memory], [false, true, '']);
    state = await memory.run({ op: 'settings', enabled: true });
    for (let i = 0; i < 20 && !prompts.length; i++) await new Promise(resolve => setImmediate(resolve));
    for (let i = 0; i < 20 && (await memory.run({ op: 'state' })).synthesizing; i++) await new Promise(resolve => setImmediate(resolve));
    state = await memory.run({ op: 'state' });
    assert.equal(state.memory.memory, '- Lives in Oslo');
    assert.ok(prompts[0].includes('I live in Oslo'), 'a Chat session is read');
    state = await memory.run({ op: 'controls', controls: ['Forget where I live'] });
    assert.deepEqual(state.memory.controls, ['Forget where I live']);
    assert.ok(prompts.at(-1).includes('Forget where I live'));
    state = await memory.run({ op: 'turn-off', reset: false });
    assert.deepEqual([state.settings.enabled, state.settings.paused, state.memory.memory], [false, true, '- Lives in Oslo']);
    state = await memory.run({ op: 'turn-off', reset: true });
    assert.equal(state.memory.memory, '');
    assert.equal(fs.existsSync(memoryPaths(dataDir).root), false);
  } finally { fs.rmSync(dataDir, { recursive: true, force: true }); }
});

test('Remove model: providerWithoutModel drops one id (its image mark and window); the last one drops the provider', () => {
  const provider = { route: 'gw', api: 'openai-completions', baseURL: 'https://gw.example.com/v1', models: ['a', 'b'], imageModels: ['a'], contextWindows: { a: 128000, b: 64000 } };
  assert.deepEqual(providerWithoutModel(provider, 'a'), { ...provider, models: ['b'], imageModels: [], contextWindows: { b: 64000 } });
  assert.equal(providerWithoutModel({ ...provider, models: ['a'] }, 'a'), null);
  assert.deepEqual(providerForModel([provider], { model: 'gw/b' }), { provider, id: 'b' });
  assert.deepEqual(providerForModel([provider], { model: 'a', provider: 'gw' }), { provider, id: 'a' });
  assert.equal(providerForModel([provider], { model: 'c' }), null);
});

test('Remove model: provider-remove-model keeps the key while models remain, and removes provider and key with the last', async (t) => {
  const { createModelSettings } = require('./electron/model-settings.cjs');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'models-remove-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const safeStorage = { isEncryptionAvailable: () => true, encryptString: text => Buffer.from(`enc:${Buffer.from(text).toString('base64')}`), decryptString: buffer => Buffer.from(String(buffer).slice(4), 'base64').toString() };
  const rows = new Map(), env = new Map();
  const profile = { setManagedRow: async (id, row) => { rows.set(id, row); }, removeManagedRow: async id => { rows.delete(id); }, setCoreEnv: (key, value) => { if (value == null) env.delete(key); else env.set(key, value); } };
  const deepseek = { serverInfo: { engine: 'deepseek-harness' }, start: async () => {}, request: async () => ({}) };
  const settings = createModelSettings({ getConfig: () => ({}), getClient: () => deepseek, getHarnessProfile: () => profile, safeStorage, dir });
  await settings.run({ op: 'provider-save', provider: { route: 'gw', baseURL: 'https://gw.example.com/v1', models: ['m1', 'm2'] }, apiKey: 'sk-secret' });
  await assert.rejects(settings.run({ op: 'provider-remove-model', route: 'gw', id: 'nope' }), /Unknown model/);
  await assert.rejects(settings.run({ op: 'provider-remove-model', route: 'other', id: 'm1' }), /Unknown model/);
  const one = await settings.run({ op: 'provider-remove-model', route: 'gw', id: 'm1' });
  assert.deepEqual(one.providers.map(item => [item.route, item.models, item.hasKey]), [['gw', ['m2'], true]]);
  assert.equal(env.get('CODE_DESKTOP_PROVIDER_KEY_GW'), 'sk-secret');
  const none = await settings.run({ op: 'provider-remove-model', route: 'gw', id: 'm2' });
  assert.deepEqual(none.providers, []);
  assert.equal(env.size, 0);
  assert.equal(rows.has('llm-pi-ai'), false);
});

test('Remove model: the model card row (Remove…, then Cancel / Delete, then Restart core) and its zh-CN copy', () => {
  const page = local('src/source-settings-models.jsx');
  assert.ok(page.includes("{ op: 'provider-remove-model', route: owner.provider.route, id: owner.id }"));
  assert.ok(page.includes('...removeRows(model, name),'));
  for (const key of ['Remove model', 'Remove…', 'Removed', 'Confirm removing {name}', 'Removed. Restart the core to apply.', 'Added with the {provider} provider',
    'Added with the {provider} provider. Removing it takes it out of the model menu after the core restarts.',
    'Added with the {provider} provider. It’s that provider’s only model, so the provider and its key are removed too.']) {
    assert.ok(page.includes(`t('${key}'`), key);
    assert.ok(zh[key], key);
  }
});
