// Antigravity's prompt budget (cores/antigravity.mjs deferAppToolGroups, main.cjs agentToolsDeferred): agy sends every
// tool definition with each model request, so besides the usual deferred groups the Terminal pane's tools, the user's
// other sessions, Reveal/Open in editor and PushNotification wait behind load_tools. The preview and visualize tools stay
// listed: agy (1.5.21) can call a tool load_tools added only from its next turn.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { coreCapabilities } from '../electron/core-registry.mjs';

const require = createRequire(import.meta.url);
const { createAgentToolsHost } = require('../electron/agent-tools-host.cjs');
const BASE = ['workflow', 'monitor', 'schedule', 'findings', 'notebook', 'window', 'browser'];
const quiet = { warn() {}, info() {}, log() {}, error() {} };

test('deferring cores (Antigravity, DeepSeek, OpenCode): extra deferred groups wired in main.cjs; Codex stays empty', () => {
  for (const engine of ['antigravity', 'deepseek-harness', 'opencode']) {
    const caps = coreCapabilities({ engine });
    assert.equal(caps.deferAppTools, true, engine);
    assert.deepEqual([...caps.deferAppToolGroups], ['terminal', 'sessions', 'host', 'notify'], engine);
    assert.ok(!caps.deferAppToolGroups.includes('preview'), engine);
    assert.ok(!caps.deferAppToolGroups.includes('visualize'), engine);
  }
  for (const spec of [{ engine: 'codex' }, {}, null]) {
    const caps = coreCapabilities(spec);
    assert.ok(!caps.deferAppTools, JSON.stringify(spec));
    assert.equal(caps.deferAppToolGroups, undefined, JSON.stringify(spec));
  }
  const main = fs.readFileSync(new URL('../electron/main.cjs', import.meta.url), 'utf8');
  assert.match(main, /capabilities\.deferAppToolGroups/);
});

test('deferring cores: a session lists preview and visualize tools eagerly and loads terminal/sessions/host/notify on demand', async (t) => {
  for (const engine of ['antigravity', 'deepseek-harness', 'opencode']) {
    const caps = coreCapabilities({ engine });
    const deferred = [...new Set([...BASE, ...caps.deferAppToolGroups])];
    const host = createAgentToolsHost({
      resolveSession: () => null, tmpRoot: fs.mkdtempSync(path.join(os.tmpdir(), `${engine}-app-tools-`)), logger: quiet,
      isGroupEnabled: (group) => group !== 'computer-use', isToolListed: (tool) => !caps.nativeTools.includes(tool.native), deferredGroups: () => deferred,
    });
    await host.start();
    t.after(() => host.stop());
    const { tools } = host.sessionToolLists(`thread-${engine}`);
    const names = tools.map((tool) => tool.name);
    for (const name of ['preview_start', 'read_page', 'update_plan', 'wrap_up', 'show_widget', 'read_me', 'load_tools']) assert.ok(names.includes(name), `${engine}: ${name}`);
    for (const name of ['run_in_terminal', 'list_sessions', 'reveal_path', 'open_in_editor', 'PushNotification']) assert.ok(!names.includes(name), `${engine}: ${name}`);
    const load = tools.find((tool) => tool.name === 'load_tools');
    for (const group of ['terminal', 'sessions', 'host', 'notify']) assert.ok(load.inputSchema.properties.groups.items.enum.includes(group), `${engine}: ${group}`);
    assert.match(load.description, /^- notify: PushNotification:/m);
  }
});
