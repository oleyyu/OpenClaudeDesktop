import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { createAgentToolsHost, sessionTokenFor } = require('../electron/agent-tools-host.cjs');
const quiet = { warn() {}, info() {}, log() {}, error() {} };

function makeHost(extra = {}) {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'cd-http-mcp-'));
  const echo = { name: 'echo', description: 'Echo text.', inputSchema: { type: 'object', properties: { text: { type: 'string' } } }, handler: async (args, ctx) => `${ctx.sessionId}:${args.text}` };
  const secret = { name: 'secret_tool', description: 'Deferred tool.', inputSchema: { type: 'object', properties: {} }, handler: async (_args, ctx) => `secret:${ctx.sessionId}` };
  const host = createAgentToolsHost({
    tmpRoot,
    logger: quiet,
    resolveSession: (named) => (named === 'thread-a' || named === 'thread-b' ? { id: named, cwd: tmpRoot } : null),
    deferredGroups: () => ['deferred'],
    modules: [
      { group: 'eager', tools: [echo] },
      { group: 'deferred', tools: [secret] },
    ],
    ...extra,
  });
  return { host, tmpRoot };
}

test('agent-tools-host loopback Streamable HTTP MCP: auth, isolation, tools/list, tools/call, load_tools SSE, DELETE', async (t) => {
  const { host, tmpRoot } = makeHost();
  await host.start();
  t.after(() => { host.stop(); fs.rmSync(tmpRoot, { recursive: true, force: true }); });

  const env = host.launchEnv();
  assert.match(env.CODE_DESKTOP_AGENT_TOOLS_HTTP_URL, /^http:\/\/127\.0\.0\.1:\d+\/mcp$/);
  const urlA = `${env.CODE_DESKTOP_AGENT_TOOLS_HTTP_URL}/thread-a`;
  const tokA = sessionTokenFor(env.CODE_DESKTOP_AGENT_TOOLS_TOKEN, 'thread-a');
  const tokB = sessionTokenFor(env.CODE_DESKTOP_AGENT_TOOLS_TOKEN, 'thread-b');

  // Security: rejects unauthenticated, wrong-session token, Origin header, and unknown paths.
  assert.equal((await fetch(urlA, { method: 'POST', body: '{}' })).status, 401);
  assert.equal((await fetch(urlA, { method: 'POST', headers: { Authorization: `Bearer ${tokB}` }, body: '{}' })).status, 401);
  assert.equal((await fetch(urlA, { method: 'POST', headers: { Authorization: `Bearer ${tokA}`, Origin: 'https://evil.example' }, body: '{}' })).status, 403);
  assert.equal((await fetch(`${env.CODE_DESKTOP_AGENT_TOOLS_HTTP_URL}/a/b`, { method: 'POST', headers: { Authorization: `Bearer ${tokA}` }, body: '{}' })).status, 404);

  const post = (body, extraHeaders = {}) => fetch(urlA, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${tokA}`,
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
      'X-Code-Desktop-Cwd': encodeURIComponent(tmpRoot),
      ...extraHeaders,
    },
    body: JSON.stringify(body),
  });

  // server/discover -> JSON-RPC -32601 Method not found
  const disc = await (await post({ jsonrpc: '2.0', id: 1, method: 'server/discover', params: {} })).json();
  assert.equal(disc.error?.code, -32601);

  // initialize -> Mcp-Session-Id + capabilities + instructions
  const initRes = await post({ jsonrpc: '2.0', id: 2, method: 'initialize', params: { protocolVersion: '2025-11-25' } });
  assert.equal(initRes.status, 200);
  const sid = initRes.headers.get('mcp-session-id');
  assert.ok(sid && sid.length > 8);
  const initJson = await initRes.json();
  assert.equal(initJson.result.capabilities.tools.listChanged, true);
  assert.ok(initJson.result.instructions.length > 0);

  // notifications/initialized -> 202
  const notifRes = await post({ jsonrpc: '2.0', method: 'notifications/initialized', params: {} }, { 'Mcp-Session-Id': sid });
  assert.equal(notifRes.status, 202);

  // tools/list -> eager + load_tools (not secret_tool yet)
  const list1 = await (await post({ jsonrpc: '2.0', id: 3, method: 'tools/list', params: {} }, { 'Mcp-Session-Id': sid })).json();
  const names1 = list1.result.tools.map((tool) => tool.name);
  assert.deepEqual(names1, ['echo', 'load_tools']);

  // tools/call -> invokes tool scoped to thread-a
  const call1 = await (await post({ jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'echo', arguments: { text: 'hi' } } }, { 'Mcp-Session-Id': sid })).json();
  assert.equal(call1.result.content[0].text, 'thread-a:hi');

  // load_tools -> Streamable HTTP SSE carrying notifications/tools/list_changed + result
  const loadRes = await post({ jsonrpc: '2.0', id: 5, method: 'tools/call', params: { name: 'load_tools', arguments: { groups: ['deferred'] } } }, { 'Mcp-Session-Id': sid });
  assert.match(loadRes.headers.get('content-type') || '', /text\/event-stream/);
  const sseText = await loadRes.text();
  assert.match(sseText, /"method":"notifications\/tools\/list_changed"/);
  assert.match(sseText, /Loaded deferred: secret_tool/);

  // Subsequent tools/list & sessionToolLists reflect loaded deferred tool
  const list2 = await (await post({ jsonrpc: '2.0', id: 6, method: 'tools/list', params: {} }, { 'Mcp-Session-Id': sid })).json();
  assert.deepEqual(list2.result.tools.map((tool) => tool.name), ['echo', 'load_tools', 'secret_tool']);
  assert.ok(host.sessionToolLists('thread-a').tools.some((tool) => tool.name === 'secret_tool'));

  // Calling newly loaded tool works
  const call2 = await (await post({ jsonrpc: '2.0', id: 7, method: 'tools/call', params: { name: 'secret_tool', arguments: {} } }, { 'Mcp-Session-Id': sid })).json();
  assert.equal(call2.result.content[0].text, 'secret:thread-a');

  // DELETE cleans up connection
  const delRes = await fetch(urlA, { method: 'DELETE', headers: { Authorization: `Bearer ${tokA}`, 'Mcp-Session-Id': sid } });
  assert.equal(delRes.status, 204);
  assert.equal(host.connectionCount, 0);
});
