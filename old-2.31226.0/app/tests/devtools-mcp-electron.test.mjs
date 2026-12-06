// Opt-in (it starts Electron, hidden windows only): DEVTOOLS_ELECTRON=1 node --test tests/devtools-mcp-electron.test.mjs
// The bundled chrome-devtools-mcp 1.13.0, started as the app starts it for a core, debugging a real preview page through
// devtools-mcp/cdp-proxy.cjs (fixtures/devtools-mcp-electron.cjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const app = new URL('..', import.meta.url).pathname;
const electron = path.join(app, 'node_modules/.bin/electron');
const skip = process.env.DEVTOOLS_ELECTRON !== '1' ? 'set DEVTOOLS_ELECTRON=1 to run the Electron chrome-devtools-mcp check' : !fs.existsSync(electron) ? 'electron is not installed' : false;

test('chrome-devtools-mcp debugs the preview’s own tabs through the proxy', { skip, timeout: 240000 }, () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'devtools-electron-test-'));
  try {
    const run = spawnSync(electron, [path.join(app, 'tests/fixtures/devtools-mcp-electron.cjs')], { cwd: app, encoding: 'utf8', timeout: 230000, env: { ...process.env, DEVTOOLS_TEST_TMP: tmp, ELECTRON_RUN_AS_NODE: '' } });
    const line = run.stdout.split('\n').find((text) => text.startsWith('{'));
    assert.ok(line, `no result from Electron: ${run.stderr.slice(-2000)}`);
    const { ok, results: r, error } = JSON.parse(line);
    assert.ok(ok, error ?? r?.error);
    for (const [name, outcome] of Object.entries(r.ran)) assert.equal(outcome, 'ok', name);
    for (const name of ['list_pages', 'take_snapshot', 'list_console_messages', 'get_console_message', 'list_network_requests', 'get_network_request', 'evaluate_script', 'click', 'performance_start_trace', 'performance_stop_trace', 'navigate_page', 'new_page', 'close_page'])
      assert.ok(r.ran[name], `${name} ran`);
    assert.equal(r.badToken, 403);
    // Only the preview page: the app's own window (title APP MAIN WINDOW) is not a page.
    assert.match(r.listPages, /^## Pages\n1: DevTools fixture 42 \(http:\/\/127\.0\.0\.1:\d+\/\) \[selected\]$/);
    assert.doesNotMatch(r.listPages, /APP MAIN WINDOW/);
    assert.match(r.snapshot, /button "Press me"/);
    assert.match(r.console, /\[error\] fixture boot error/);
    assert.match(r.consoleDetail, /at boot \(original\.ts:3:3\)/, 'source-mapped stack');
    assert.match(r.network, /GET http:\/\/127\.0\.0\.1:\d+\/api\/data\?x=1 \[200\]/);
    assert.match(r.networkDetail, /### Response Body\n\{"answer":42,"secret":"body-visible"\}/);
    assert.match(r.evaluate, /"title":"DevTools fixture 42"/);
    assert.match(r.afterClick, /clicked 1/);
    assert.match(r.traceStop, /The performance trace has been stopped/);
    assert.match(r.outside.text, /didn’t allow opening example\.com/);
    assert.equal(r.tabsAfterNew, 2);
    assert.equal(r.tabsAfterClose, 1);
    assert.match(r.definition.args.join(' '), /harness\/node_modules\/chrome-devtools-mcp\/.*chrome-devtools-mcp\.js --wsEndpoint ws:\/\/127\.0\.0\.1:\d+\/devtools\/browser\/<token> --no-usage-statistics --no-performance-crux/);
    assert.equal(r.definition.env.ELECTRON_RUN_AS_NODE, '1');
    // The preview's own console saw the page once per load, not the replay chrome-devtools-mcp's Runtime.enable caused.
    assert.deepEqual(r.previewConsoleBefore, ['error:fixture boot error']);
    assert.deepEqual(r.previewConsoleAfter, ['error:fixture boot error', 'error:fixture boot error', 'log:button clicked']);
    assert.deepEqual({ clients: r.afterExit.clients, openPages: r.afterExit.openPages }, { clients: 0, openPages: 0 });
    assert.ok(r.afterExit.resets.includes('Target.setAutoAttach'), 'the client’s auto-attach is undone when it leaves');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
