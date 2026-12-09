// code-bugcheck-20261208 settings-lifecycle-2: a pane window (Files / Changes / Plan / Tasks / Terminal / side chat /
// btw) whose renderer crashes is logged and reloaded like the main and session windows; a reloaded side chat takes the
// conversation it last handed back. (GUI check: analysis/code-bugcheck-20261208/fixes/g4-sidebar/probes/lifecycle-2-probe.mjs.)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const main = fs.readFileSync(new URL('../electron/main.cjs', import.meta.url), 'utf8');
const block = (start, end) => { const from = main.indexOf(start); assert.ok(from >= 0, start); return main.slice(from, main.indexOf(end, from)); };

test('openPopout wires render-process-gone to renderer recovery with its own page query', () => {
  const open = block('async function openPopout(', '\n}\n');
  const handler = /window\.webContents\.on\("render-process-gone", \(_event, details\) => handleRendererGone\(window, details, \(\) => loadAppPage\(window, query\)\)\);/.exec(open);
  assert.ok(handler, 'openPopout listens for render-process-gone');
  assert.ok(open.indexOf('const query =') < handler.index, 'the reload uses the query of the first load');
  assert.ok(handler.index < open.indexOf('await loadAppPage(window, query);'), 'listening before the first load');
});

test('popout-state seeds a reloaded side chat with its latest handback', () => {
  const state = block('case "popout-state": {', 'case "popout-handback"');
  assert.ok(state.indexOf('if (entry.handback) entry.seed = entry.handback;') >= 0);
  assert.ok(state.indexOf('if (entry.handback) entry.seed = entry.handback;') < state.indexOf('...(entry.seed ? { seed: entry.seed } : {})'));
});
