// Settings › System › Computer use (src/source-settings-computer-use.jsx): the official section's title, badge,
// description and "Enable computer use" switch; the local Allowed apps chips drawn as the official Denied apps block
// (c71860c77 Xr); the Teach mode entry with whether teach mode can run here; the rows below the switch only while it is on.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';

const app = path.resolve(import.meta.dirname, '..');
let server, mod, React, render;
before(async () => {
  React = (await import('react')).default;
  ({ renderToStaticMarkup: render } = await import('react-dom/server'));
  const { createServer } = await import('vite'), react = (await import('@vitejs/plugin-react')).default;
  server = await createServer({ configFile: false, root: app, plugins: [react()],
    server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom', logLevel: 'error' });
  mod = await server.ssrLoadModule('/src/source-settings-computer-use.jsx');
});
after(() => server?.close());

const row = (id, label, description, control) => ({ id, label, description, control });
const group = (config = {}, extra = {}) => mod.computerUseSettingsGroup({ row, config, shownValue: (key, saved) => saved, save() {}, grants: [], revoke() {}, busy: false, preferredMode: 'background', onPreferredMode() {}, ...extra });

test('the official section: Computer use, a Beta badge, the cloud note, the switch on by default', () => {
  const on = group();
  assert.deepEqual([on.tab, on.title, on.badge], ['general', 'Computer use', 'Beta']);
  assert.equal(on.description, 'Not available in cloud sessions.');
  assert.deepEqual(on.rows.map((r) => r.id), ['agentComputerUse', 'computer-use-preferred-mode', 'computerUseAutoUnhide', 'computerUseBackend', 'computer-use-allowed-apps', 'computer-use-teach']);
  assert.equal(on.rows[0].description, 'Let DeepSeek use the apps you allow.');
  for (const r of on.rows) assert.ok(!r.description || r.description.length <= 70, `one short line: ${r.id}`);
  assert.equal(on.rows[0].label, 'Enable computer use');
  assert.match(render(on.rows[0].control), /data-cds="Switch"[^>]*|aria-checked="true"/);
  const off = group({ agentComputerUse: false });
  assert.deepEqual(off.rows.map((r) => r.id), ['agentComputerUse'], 'off: only the switch');
  assert.match(render(off.rows[0].control), /aria-checked="false"/);
});

test('Mode (official c71860c77 ii preferred mode): one row, a line for the chosen mode only, the segmented control in its control slot', () => {
  const preferred = group().rows.find((r) => r.id === 'computer-use-preferred-mode');
  assert.equal(preferred.label, 'Mode');
  assert.equal(preferred.description, 'Works in the background; asks before taking over your screen.');
  assert.equal(group({}, { preferredMode: 'full_control' }).rows.find((r) => r.id === 'computer-use-preferred-mode').description, 'Takes over your screen, mouse and keyboard without asking.');
  assert.equal(preferred.below, undefined, 'nothing below the row');
  const bg = render(preferred.control);
  assert.match(bg, /^<div[^>]*data-cds="SegmentedControl"[^>]*aria-label="Mode"/);
  assert.match(bg, /aria-label="Background"[^>]*aria-checked="true"/);
  assert.match(bg, /aria-label="Full control"/);
  assert.doesNotMatch(bg, /<p/, 'no per-mode paragraph');
  const full = render(React.createElement(mod.ComputerUsePreferredMode, { mode: 'full_control', onChange() {} }));
  assert.match(full, /aria-label="Full control"[^>]*aria-checked="true"/);
});

test('Allowed apps: the Denied apps chips with a ghost xxs X per app, and the empty text', () => {
  const removed = [];
  const html = render(React.createElement(mod.ComputerUseAllowedApps, { apps: [{ bundleId: 'com.apple.finder', displayName: 'Finder' }, { bundleId: 'com.example.x' }], onRemove: (id) => removed.push(id) }));
  assert.match(html, /^<div class="flex flex-wrap gap-1\.5" data-computer-use-allowed="">/);
  assert.equal((html.match(/class="bg-surface-0 border-border-300 flex items-center gap-1\.5 rounded-md border px-2 py-1 text-sm"/g) || []).length, 2);
  assert.match(html, /<span class="text-primary">Finder<\/span>/);
  assert.match(html, /<span class="text-primary">com\.example\.x<\/span>/, 'no name: the bundle id');
  assert.match(html, /<button[^>]*aria-label="Remove Finder from allowed apps"[^>]*data-variant="ghost"[^>]*data-flush="end"[^>]*data-size="xxs"[^>]*data-cds-icon-only=""/);
  const empty = render(React.createElement(mod.ComputerUseAllowedApps, { apps: [], onRemove() {} }));
  assert.equal(empty, '<p class="text-footnote text-secondary">None yet. DeepSeek asks before using an app.</p>');
  const allowedRow = group({}, { grants: null }).rows.find((r) => r.id === 'computer-use-allowed-apps');
  assert.equal(allowedRow.description, null, 'no description: the chips (or the empty line) say it');
  assert.match(render(allowedRow.below), /None yet/, 'still loading reads as none');
});

test('Teach mode: no control (the official Settings has no teach entry); the text says whether it can run here', () => {
  const teach = group().rows.find((r) => r.id === 'computer-use-teach');
  assert.equal(teach.label, 'Teach mode');
  assert.equal(teach.control, null);
  assert.doesNotMatch(teach.description, /Not available in this build/);
  assert.equal(teach.description, 'Ask DeepSeek to show you how, step by step.', 'still reading: available');
  assert.equal(group({}, { teachStatus: 'available' }).rows.at(-1).description, 'Ask DeepSeek to show you how, step by step.');
  assert.equal(group({}, { teachStatus: 'permissions' }).rows.at(-1).description, 'Needs Accessibility and Screen Recording permission.');
  assert.equal(group({}, { teachStatus: 'unavailable' }).rows.at(-1).description, 'Not available on this computer.');
});

test('Unhide apps when Claude finishes (official chicagoAutoUnhide, c71860c77 ii): after Mode, the official label, a short line, a switch on unless turned off', () => {
  const rows = group().rows;
  const unhide = rows[2];
  assert.equal(unhide.id, 'computerUseAutoUnhide');
  assert.equal(unhide.label, 'Unhide apps when DeepSeek finishes');
  assert.equal(unhide.description, 'Restores apps hidden during full control.');
  assert.match(render(unhide.control), /aria-checked="true"/, 'unset reads as on');
  assert.match(render(group({ computerUseAutoUnhide: false }).rows[2].control), /aria-checked="false"/);
  const saved = [];
  const control = group({}, { save: (key, value) => saved.push([key, value]) }).rows[2].control;
  control.props.onChange(false);
  assert.deepEqual(saved, [['computerUseAutoUnhide', false]]);
});

test('Backend (local row): Built-in by default, agent-desktop as the other choice, drawn like Notification sound; a one-line status only with agent-desktop', () => {
  const backend = (config = {}, extra = {}) => group(config, extra).rows.find((r) => r.id === 'computerUseBackend');
  const plain = backend();
  assert.equal(plain.label, 'Backend');
  assert.equal(plain.description, 'What sends the clicks and keystrokes.');
  assert.equal(plain.below, undefined, 'the built-in: no status line');
  const html = render(plain.control);
  assert.match(html, /^<div class="sselect sselect-width-160" data-cds="Combobox">/);
  assert.match(html, /aria-label="Backend"[^>]*data-value="openclaude"/);
  assert.match(html, /<span class="sselect-value">Built-in<\/span>/);
  assert.deepEqual(plain.control.props.items.map((item) => [item.value, item.label, item.description]), [['openclaude', 'Built-in', undefined], ['agent-desktop', 'agent-desktop', 'Full-screen input only']]);
  assert.equal(backend({ computerUseBackend: 'nonsense' }).control.props.value, 'openclaude', 'an unknown saved value reads as the built-in');
  const saved = [];
  backend({}, { save: (key, value) => saved.push([key, value]) }).control.props.onChange('agent-desktop');
  assert.deepEqual(saved, [['computerUseBackend', 'agent-desktop']]);
  assert.deepEqual(group({ agentComputerUse: false, computerUseBackend: 'agent-desktop' }).rows.map((r) => r.id), ['agentComputerUse'], 'hidden with computer use off');

  const opened = [];
  const chosen = (status, onOpenPermission = () => opened.push(1)) => render(backend({ computerUseBackend: 'agent-desktop' }, { agentDesktopStatus: status, onOpenPermission }).below);
  assert.match(chosen(null), /data-agent-desktop-status="checking"[^>]*>.*data-tone="checking".*Checking agent-desktop…/);
  const missing = chosen({ installed: false });
  assert.match(missing, /data-agent-desktop-status="missing".*data-tone="missing".*agent-desktop isn’t installed<\/span><code class="cu-status-code">npm i -g agent-desktop<\/code>/);
  assert.doesNotMatch(missing, /<button/);
  const ready = chosen({ installed: true, path: '/opt/homebrew/bin/agent-desktop', version: '1.2.0', permissions: { accessibility: 'granted' } });
  assert.match(ready, /data-agent-desktop-status="installed" title="\/opt\/homebrew\/bin\/agent-desktop">.*data-tone="ready".*agent-desktop 1\.2\.0 is ready/, 'the path in the tooltip, not the sentence');
  assert.doesNotMatch(ready, /<button/);
  const denied = chosen({ installed: true, path: '/x/agent-desktop', version: null, permissions: { accessibility: 'denied' } });
  assert.match(denied, /data-tone="permission".*agent-desktop needs Accessibility permission.*<button[^>]*>.*Open Settings<\/span><\/button>/);
  const element = backend({ computerUseBackend: 'agent-desktop' }, { agentDesktopStatus: { installed: true, permissions: { accessibility: 'denied' } }, onOpenPermission: () => opened.push(1) }).below;
  assert.equal(typeof element.props.onOpenPermission, 'function');
  element.props.onOpenPermission();
  assert.deepEqual(opened, [1]);
  assert.doesNotMatch(chosen({ installed: true, permissions: { accessibility: 'denied' } }, null), /<button/, 'no opener: no button');
  assert.equal(mod.agentDesktopStatusText({ installed: false }), 'agent-desktop isn’t installed · npm i -g agent-desktop');
  assert.equal(mod.computerUseBackendValue('agent-desktop'), 'agent-desktop');
  assert.equal(mod.computerUseBackendValue(undefined), 'openclaude');
});
