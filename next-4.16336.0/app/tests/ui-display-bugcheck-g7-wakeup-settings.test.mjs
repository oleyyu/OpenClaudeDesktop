// ui-display-bugcheck-20261210 D-08 / D-09 (g7-wakeup-settings): the Antigravity 5-hour wake-up group.
// D-08: "Wake Mac from system sleep" only applies while the wake-up is on (antigravity-wakeup.cjs reads it only then), so
// while the parent switch is off the child is disabled, keeping its own value, like the official Computer use child
// (Unhide apps, `disabled: !v`). D-09: the group sits on the Usage page only for the Antigravity core; any other core's
// Usage page is about that core, so there it moves to Desktop app › System ('general') with a note that it works
// whichever core runs (the service itself is core-independent: main.cjs starts it at launch).
// Group data only; nothing opens a window (GUI check: analysis/ui-display-bugcheck-20261210/fixes/g7-wakeup-settings/probe.mjs).
import './support/official-dom-at-load.mjs';
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import zhSettings from '../electron/i18n/zh-CN/settings.mjs';

const app = path.resolve(import.meta.dirname, '..');
let server, W;
before(async () => {
  server = await createServer({ configFile: false, root: app, plugins: [react()], server: { middlewareMode: true, hmr: false, ws: false, watch: null }, appType: 'custom', logLevel: 'error' });
  W = await server.ssrLoadModule('/src/source-antigravity-wakeup.jsx');
});
after(() => server?.close());

const SettingSwitch = () => null;
const group = ({ config = {}, engine, status = { platform: 'darwin', supported: true } } = {}) => W.antigravityWakeUpGroup({
  config, shownValue: (key, value) => value, save: () => {}, status, checking: false, onCheckNow: () => {}, SettingSwitch, engine });
const switchOf = (g, id) => g.rows.find((row) => row.id === id)?.control?.props;

test('D-08: the system-sleep child is disabled while the wake-up is off, keeping its value', () => {
  const off = switchOf(group({ engine: 'antigravity' }), 'antigravityWakeUpSystemSleep');
  assert.equal(off.disabled, true, 'parent off → child disabled');
  assert.equal(off.checked, true, 'unset child keeps its default (on), drawn dimmed like the official Unhide apps');
  const on = switchOf(group({ engine: 'antigravity', config: { antigravityWakeUp: true } }), 'antigravityWakeUpSystemSleep');
  assert.equal(on.disabled, false, 'parent on → child usable');
  const unsupported = switchOf(group({ engine: 'antigravity', config: { antigravityWakeUp: true }, status: { platform: 'darwin', supported: false } }), 'antigravityWakeUpSystemSleep');
  assert.equal(unsupported.disabled, true, 'no agy → still disabled');
  assert.equal(switchOf(group({ engine: 'antigravity' }), 'antigravityWakeUp').disabled, false, 'the parent stays usable');
});

test('D-09: Usage only on the Antigravity core; Desktop app › System with a note elsewhere', () => {
  for (const engine of ['antigravity', { engine: 'antigravity', capabilities: {} }]) {
    const g = group({ engine });
    assert.equal(g.tab, 'usage');
    assert.equal(g.description, undefined);
  }
  for (const engine of [undefined, 'codex', 'opencode', 'deepseek', { engine: 'opencode' }, { capabilities: {} }]) {
    const g = group({ engine });
    assert.equal(g.tab, 'general', `engine ${JSON.stringify(engine)}`);
    assert.match(g.description, /whichever core is running/);
  }
  assert.equal(W.antigravityWakeUpTab('antigravity'), 'usage');
  assert.equal(W.antigravityWakeUpTab('codex'), 'general');
  assert.ok(zhSettings['Keeps your Antigravity quota on its 5-hour schedule whichever core is running.'], 'zh-CN copy for the note');
});

test('D-09: Settings passes the running core and reads the status on the page that draws the group', () => {
  const src = fs.readFileSync(path.join(app, 'src/source-settings.jsx'), 'utf8');
  assert.ok(/useAntigravityWakeUpStatus\(desktopCall,visibleHosts\.has\(antigravityWakeUpTab\(engine\)\)\)/.test(src), 'status read on the group page');
  assert.ok(/antigravityWakeUpGroup\(\{[^}]*SettingSwitch,engine\}\)/.test(src), 'group gets the running core');
});
