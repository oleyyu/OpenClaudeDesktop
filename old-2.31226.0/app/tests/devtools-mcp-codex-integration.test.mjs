// Opt-in: the real Codex binary gets chrome-devtools-mcp from the app's launch (codex.cjs setDevtoolsLaunch →
// `-c mcp_servers.chrome_devtools.*`), lists it as connected and calls list_pages on a real preview page, client- and
// model-side, without an approval prompt. Run with
//   CODEX_INTEGRATION=1 [CODEX_INTEGRATION_BINARY=~/.local/bin/codex] node --test tests/devtools-mcp-codex-integration.test.mjs
// (Electron, hidden windows only; fresh HOME / CODEX_HOME; a 127.0.0.1 dummy Responses endpoint: fixtures/devtools-mcp-codex.cjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const app = new URL('..', import.meta.url).pathname;
const electron = path.join(app, 'node_modules/.bin/electron');
const binary = process.env.CODEX_INTEGRATION_BINARY || path.join(os.homedir(), '.local/bin/codex');
const skip = process.env.CODEX_INTEGRATION !== '1' ? 'set CODEX_INTEGRATION=1 to run against the real Codex binary' : !fs.existsSync(binary) ? `no Codex binary at ${binary}` : !fs.existsSync(electron) ? 'electron is not installed' : false;

test('Codex runs chrome-devtools-mcp over the preview and calls list_pages', { skip, timeout: 240000 }, () => {
  fs.mkdirSync('/private/tmp/claude-501', { recursive: true });
  const tmp = fs.mkdtempSync(path.join('/private/tmp/claude-501', 'devtools-codex-test-'));
  try {
    const run = spawnSync(electron, [path.join(app, 'tests/fixtures/devtools-mcp-codex.cjs')], { cwd: app, encoding: 'utf8', timeout: 230000, env: { ...process.env, DEVTOOLS_TEST_TMP: tmp, CODEX_INTEGRATION_BINARY: binary, ELECTRON_RUN_AS_NODE: '' } });
    const line = run.stdout.split('\n').find((text) => text.startsWith('{'));
    assert.ok(line, `no result from Electron: ${run.stderr.slice(-2000)}`);
    const { ok, results: r, error } = JSON.parse(line);
    assert.ok(ok, error ?? r?.error);
    assert.ok(r.spawnArgs.some((arg) => /^mcp_servers\.chrome_devtools\.args=.*--wsEndpoint","ws:\/\/127\.0\.0\.1:\d+\/devtools\/browser\/<token>"/.test(arg)));
    assert.ok(r.spawnArgs.includes('shell_environment_policy.set.CODE_DESKTOP_DEVTOOLS_MCP_SERVER=""'));
    assert.equal(r.status.runtimeStatus, 'connected');
    for (const name of ['list_pages', 'take_snapshot', 'list_console_messages', 'list_network_requests', 'evaluate_script', 'performance_start_trace']) assert.ok(r.status.tools.includes(name), name);
    assert.match(r.direct, /1: Codex devtools fixture \(http:\/\/127\.0\.0\.1:\d+\/\) \[selected\]/);
    assert.equal(r.turnStatus, 'completed');
    assert.deepEqual(r.items.map((item) => [item.server, item.tool, item.status]), [['chrome_devtools', 'list_pages', 'completed']]);
    assert.match(r.items[0].text, /Codex devtools fixture/);
    assert.ok(r.requests[0].namespaces.includes('mcp__chrome_devtools'), 'the model saw the chrome_devtools tools');
    assert.ok(!r.serverRequests.includes('mcpServer/elicitation/request'), 'no MCP approval prompt');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
