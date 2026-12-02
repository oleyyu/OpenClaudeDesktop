// Antigravity's prompt budget (cores/antigravity.mjs deferAppToolGroups, main.cjs agentToolsDeferred): agy sends every
// tool definition with each model request, so besides the usual deferred groups the Terminal pane's tools, the user's
// other sessions, Reveal/Open in editor and PushNotification wait behind load_tools. The preview tools stay listed: agy
// (1.5.21) can call a tool load_tools added only from its next turn, and verification runs inside the turn.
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

test('Antigravity: the extra deferred groups, wired in main.cjs', () => {
  const caps = coreCapabilities({ engine: 'antigravity' });
  assert.equal(caps.deferAppTools, true);
  assert.deepEqual([...caps.deferAppToolGroups], ['terminal', 'sessions', 'host', 'notify']);
  assert.ok(!caps.deferAppToolGroups.includes('preview'));
  for (const id of ['deepseek-harness', 'opencode', 'mimo']) assert.equal(coreCapabilities({ engine: id }).deferAppToolGroups, undefined, id);
  const main = fs.readFileSync(new URL('../electron/main.cjs', import.meta.url), 'utf8');
  assert.match(main, /capabilities\.deferAppToolGroups/);
});

test('Antigravity: a session lists the preview tools and loads the terminal ones on demand', async (t) => {
  const caps = coreCapabilities({ engine: 'antigravity' });
  const deferred = [...new Set([...BASE, ...caps.deferAppToolGroups])];
  const host = createAgentToolsHost({
    resolveSession: () => null, tmpRoot: fs.mkdtempSync(path.join(os.tmpdir(), 'agy-app-tools-')), logger: quiet,
    isGroupEnabled: (group) => group !== 'computer-use', isToolListed: (tool) => !caps.nativeTools.includes(tool.native), deferredGroups: () => deferred,
  });
  await host.start();
  t.after(() => host.stop());
  const { tools } = host.sessionToolLists('thread-agy');
  const names = tools.map((tool) => tool.name);
  for (const name of ['preview_start', 'read_page', 'update_plan', 'wrap_up', 'show_widget', 'load_tools']) assert.ok(names.includes(name), name);
  for (const name of ['run_in_terminal', 'list_sessions', 'reveal_path', 'open_in_editor', 'PushNotification', 'Workflow']) assert.ok(!names.includes(name), name);
  const load = tools.find((tool) => tool.name === 'load_tools');
  assert.match(JSON.stringify(load), /terminal/);
});
