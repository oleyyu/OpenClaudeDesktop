// A Cowork session on a core that runs one code_desktop server per folder (OpenCode: agent-tools-opencode.mjs). That
// server names no session when it lists the tools (the session comes with each call), so the host used to list it as a
// Code session and the Cowork tools never reached the model. A local-core Cowork session's thread runs in a folder of
// its own (<userData>/cowork-sessions/<storage>/host-cwd, core-cowork.mjs), so a server started there is that session's:
// its list is the Cowork surface's, from the first list on (before the thread exists and main wrote its metadata).
// Which session a call acts on, and whether that session may use the tool, is still decided per call.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { applyChatContext, sessionSurfaceResolver } from '../electron/chat-context.mjs';
import * as coreCowork from '../electron/cowork-runtime/core-cowork.mjs';

const require = createRequire(import.meta.url);
const { createAgentToolsHost } = require('../electron/agent-tools-host.cjs');
const SERVER = new URL('../electron/agent-tools-server.mjs', import.meta.url).pathname;
const AGENT_SESSION_KEY = 'mcp_servers.code_desktop.env.CODE_DESKTOP_AGENT_SESSION';
const quiet = { warn() {}, log() {} };

// The real stdio server, started the way a core starts it: in a folder, with the app's channel in its environment.
function mcp(env, cwd) {
  const child = spawn(process.execPath, [SERVER], { cwd, env: { PATH: process.env.PATH, ...env }, stdio: ['pipe', 'pipe', 'pipe'] });
  const lines = readline.createInterface({ input: child.stdout });
  const pending = new Map();
  let seq = 0;
  lines.on('line', (line) => { const message = JSON.parse(line); if (message.id != null && pending.has(message.id)) { pending.get(message.id)(message); pending.delete(message.id); } });
  const request = (method, params) => new Promise((resolve) => { const id = ++seq; pending.set(id, resolve); child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n'); });
  return { child, request, close: () => new Promise((resolve) => { child.once('exit', resolve); child.stdin.end(); }) };
}
const names = (list) => list.map((entry) => entry.name);
async function served(host, t, { cwd, session = '', env = {} }) {
  const server = mcp({ ...host.launchEnv(), ...(session ? { CODE_DESKTOP_AGENT_SESSION: session } : {}), ...env }, cwd);
  t.after(() => server.child.kill());
  await server.request('initialize', {});
  return server;
}
const listed = async (server) => names((await server.request('tools/list', {})).result.tools);

// The app data folder as the app names it (os.tmpdir() is a symbolic link on macOS, where the server reports its real
// folder), a Cowork session's storage in it (main.cjs requestRpc: created before the core is asked), a project folder.
async function fixture(t) {
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'cowork-folder-'));
  const project = fs.mkdtempSync(path.join(os.tmpdir(), 'cowork-folder-project-'));
  t.after(() => { for (const dir of [userData, project]) fs.rmSync(dir, { recursive: true, force: true }); });
  const storage = await coreCowork.createCoworkStorage(userData);
  return { userData, project, storage };
}

const COWORK_ONLY = ['request_cowork_directory', 'allow_cowork_file_delete', 'present_files', 'launch_code_session', 'save_skill', 'create_scheduled_task', 'list_scheduled_tasks'];
const CHAT_ONLY = ['artifacts', 'conversation_search', 'recent_chats'];

test('the real tools: a shared server in a Cowork session’s folder lists the Cowork tools; in a project folder, a Code session’s', async (t) => {
  const { userData, project, storage } = await fixture(t);
  const config = { sessionMetadata: {} }; // the thread doesn't exist yet: main writes its metadata after thread/start answered
  const host = createAgentToolsHost({ resolveSession: () => null, tmpRoot: fs.mkdtempSync(path.join(os.tmpdir(), 'cowork-folder-host-')), logger: quiet });
  host.provide('sessionSurface', sessionSurfaceResolver(() => config, { userData }));
  await host.start();
  t.after(() => host.stop());

  const cowork = await served(host, t, { cwd: storage.hostCwd });
  const coworkList = await listed(cowork);
  for (const name of [...COWORK_ONLY, 'project_knowledge_search']) assert.ok(coworkList.includes(name), `${name} is listed to the Cowork session`);
  for (const name of [...CHAT_ONLY, 'SendUserFile']) assert.ok(!coworkList.includes(name), `${name} stays out of Cowork`);
  // Once main recorded the session, the same server's list is the same.
  config.sessionMetadata['thread-cowork'] = { surface: 'cowork', engine: 'local-core', cowork: { storage: storage.id, folders: [] } };
  assert.deepEqual(await listed(cowork), coworkList);
  await cowork.close();

  // A Code session's folder, and folders of the app's that are no session's host-cwd: a Code session's list.
  const everything = names(host.listTools());
  const codeList = names(host.sessionToolLists('thread-code').tools);
  for (const name of [...COWORK_ONLY, ...CHAT_ONLY, 'project_knowledge_search']) assert.ok(everything.includes(name) && !codeList.includes(name), name);
  assert.ok(codeList.includes('SendUserFile'));
  for (const cwd of [project, storage.outputs, storage.root, path.dirname(storage.root), userData]) {
    const code = await served(host, t, { cwd });
    assert.deepEqual(await listed(code), codeList, cwd);
    await code.close();
  }
});

const tool = (name) => ({ name, description: name, inputSchema: { type: 'object', properties: {} }, handler: async (args, ctx) => `${name} for ${ctx.sessionId}` });
const MODULES = [
  { group: 'everywhere', tools: [tool('everywhere_tool')] },
  { group: 'cowork', surfaces: ['cowork'], tools: [tool('cowork_tool')] },
  { group: 'chat', surfaces: ['chat'], tools: [tool('chat_tool')] },
  { group: 'knowledge', surfaces: ['chat', 'cowork'], tools: [tool('knowledge_tool')] },
  { group: 'files', surfaces: ['chat', 'code'], tools: [tool('files_tool')] },
  { group: 'later', surfaces: ['cowork'], tools: [tool('later_cowork_tool')] },
];
const COWORK_LIST = ['everywhere_tool', 'cowork_tool', 'knowledge_tool', 'later_cowork_tool'];
const CODE_LIST = ['everywhere_tool', 'files_tool'];

async function modelHost(t, { deferred = [] } = {}) {
  const dirs = await fixture(t);
  const sessions = { 'thread-cowork': dirs.storage.hostCwd, 'thread-code': dirs.project };
  const config = { sessionMetadata: { 'thread-cowork': { surface: 'cowork', engine: 'local-core', cowork: { storage: dirs.storage.id, folders: [] } }, 'thread-code': { surface: 'code' } } };
  const host = createAgentToolsHost({
    modules: MODULES, tmpRoot: fs.mkdtempSync(path.join(os.tmpdir(), 'cowork-folder-host-')), logger: quiet, deferredGroups: () => deferred,
    resolveSession: (id, meta) => { const key = id ?? meta.threadId; return Object.hasOwn(sessions, key ?? '') ? { id: key, cwd: sessions[key] } : null; },
  });
  host.provide('sessionSurface', sessionSurfaceResolver(() => config, { userData: dirs.userData }));
  await host.start();
  t.after(() => host.stop());
  // OpenCode 2.x names the calling session in each call's _meta; the bridge's runtime files map it to the app thread.
  const runtime = fs.mkdtempSync(path.join(os.tmpdir(), 'cowork-folder-runtime-'));
  t.after(() => fs.rmSync(runtime, { recursive: true, force: true }));
  fs.mkdirSync(path.join(runtime, 'sessions'));
  for (const [id, thread] of [['ses_cowork', 'thread-cowork'], ['ses_code', 'thread-code']])
    fs.writeFileSync(path.join(runtime, 'sessions', `${id}.json`), JSON.stringify({ appTools: { prefix: 'code_desktop_', session: thread }, cwd: sessions[thread] }));
  return { ...dirs, host, config, env: { CODE_DESKTOP_OPENCODE_RUNTIME: runtime } };
}
const from = (session) => ({ 'ai.opencode/sessionID': session });

test('a shared server in a Cowork session’s folder: the list is Cowork’s; each call is still judged by the session it names', async (t) => {
  const { host, storage, project, env } = await modelHost(t);
  const shared = await served(host, t, { cwd: storage.hostCwd, env });
  assert.deepEqual(await listed(shared), COWORK_LIST);
  const call = async (name, session) => (await shared.request('tools/call', { name, arguments: {}, ...(session ? { _meta: from(session) } : {}) })).result;
  assert.equal((await call('cowork_tool', 'ses_cowork')).content[0].text, 'cowork_tool for thread-cowork');
  assert.equal((await call('knowledge_tool', 'ses_cowork')).content[0].text, 'knowledge_tool for thread-cowork');
  // The folder gives the list only. A Code session calling through this server is refused the Cowork tool …
  const refused = await call('cowork_tool', 'ses_code');
  assert.equal(refused.isError, true);
  assert.match(refused.content[0].text, /^cowork_tool isn’t available in this session\.$/);
  assert.equal((await call('files_tool', 'ses_code')).content[0].text, 'files_tool for thread-code');
  // … the Cowork session is refused the tools of other surfaces, and a call naming no session acts on none.
  for (const name of ['chat_tool', 'files_tool']) {
    const other = await call(name, 'ses_cowork');
    assert.equal(other.isError, true, name);
    assert.match(other.content[0].text, /isn’t available in this session\.$/, name);
  }
  const nobody = await call('cowork_tool', null);
  assert.equal(nobody.isError, true);
  assert.match(nobody.content[0].text, /^This tool works only in an OpenClaude Desktop session\.$/);
  await shared.close();

  // A shared server in a project folder: a Code session's list, and the Cowork tool refused to the Code session.
  const code = await served(host, t, { cwd: project, env });
  assert.deepEqual(await listed(code), CODE_LIST);
  const codeCall = (await code.request('tools/call', { name: 'cowork_tool', arguments: {}, _meta: from('ses_code') })).result;
  assert.equal(codeCall.isError, true);
  assert.match(codeCall.content[0].text, /^cowork_tool isn’t available in this session\.$/);
  await code.close();
});

test('a server that names its session (Codex: one per thread) is listed by that session, whatever folder it runs in', async (t) => {
  const { host, config, storage, project } = await modelHost(t);
  // A Code thread whose server happens to run in a Cowork session's folder stays a Code session.
  const code = await served(host, t, { cwd: storage.hostCwd, session: 'thread-code' });
  assert.deepEqual(await listed(code), CODE_LIST);
  await code.close();
  // A Code thread/start's token, in that folder too.
  const params = { cwd: storage.hostCwd };
  await applyChatContext(config, 'thread/start', params, 'code', { contributors: [] });
  const identity = host.sessionIdentity(null);
  params.config = { [AGENT_SESSION_KEY]: identity };
  const starting = await served(host, t, { cwd: storage.hostCwd, session: identity });
  assert.deepEqual(await listed(starting), CODE_LIST);
  await starting.close();
  // A Cowork thread's own server in any folder is Cowork's, as before.
  const cowork = await served(host, t, { cwd: project, session: 'thread-cowork' });
  assert.deepEqual(await listed(cowork), COWORK_LIST);
  await cowork.close();
});

test('deferred groups: load_tools offers a shared server in a Cowork session’s folder the Cowork groups, and loads them', async (t) => {
  const { host, storage, project, env } = await modelHost(t, { deferred: ['later', 'files'] });
  const shared = await served(host, t, { cwd: storage.hostCwd, env });
  const before = (await shared.request('tools/list', {})).result.tools;
  assert.deepEqual(names(before), ['everywhere_tool', 'cowork_tool', 'knowledge_tool', 'load_tools']);
  assert.deepEqual(before.at(-1).inputSchema.properties.groups.items.enum, ['later']);
  const loading = shared.request('tools/call', { name: 'load_tools', arguments: { groups: ['later'] } });
  assert.deepEqual(await listed(shared), ['everywhere_tool', 'cowork_tool', 'knowledge_tool', 'load_tools', 'later_cowork_tool']);
  assert.match((await loading).result.content[0].text, /^Loaded later: later_cowork_tool\./);
  await shared.close();
  const code = await served(host, t, { cwd: project, env });
  const codeList = (await code.request('tools/list', {})).result.tools;
  assert.deepEqual(names(codeList), ['everywhere_tool', 'load_tools']);
  assert.deepEqual(codeList.at(-1).inputSchema.properties.groups.items.enum, ['files']);
  await code.close();
});

test('coworkHostCwdStorage: only a session’s host-cwd under one of Cowork’s storage roots names a storage', async (t) => {
  const { userData, storage } = await fixture(t);
  const { coworkHostCwdStorage } = coreCowork;
  assert.equal(coworkHostCwdStorage(storage.hostCwd, userData), storage.id);
  assert.equal(coworkHostCwdStorage(fs.realpathSync(storage.hostCwd), userData), storage.id, 'the folder as a process reports it (real path)');
  assert.equal(coworkHostCwdStorage(`${storage.hostCwd}${path.sep}`, userData), storage.id);
  for (const dir of [storage.outputs, storage.claude, storage.root, path.dirname(storage.root), userData, path.join(storage.hostCwd, 'sub'),
    path.join(path.dirname(storage.root), 'not-a-storage-id', 'host-cwd'), path.join(os.tmpdir(), storage.id, 'host-cwd'), 'host-cwd', '', null, undefined, 7, `${storage.hostCwd}\0`])
    assert.equal(coworkHostCwdStorage(dir, userData), null, String(dir));
  // A moved storage root (Settings › Cowork › Cowork files): the new root and the ones it was moved from all count.
  const moved = fs.mkdtempSync(path.join(os.tmpdir(), 'cowork-folder-moved-'));
  t.after(() => fs.rmSync(moved, { recursive: true, force: true }));
  await coreCowork.writeCoworkFilesPointer(userData, moved);
  const next = await coreCowork.createCoworkStorage(userData);
  assert.equal(path.dirname(next.root), moved);
  assert.equal(coworkHostCwdStorage(fs.realpathSync(next.hostCwd), userData), next.id);
  assert.equal(coworkHostCwdStorage(fs.realpathSync(storage.hostCwd), userData), storage.id, 'a session made before the move');
});

test('sessionSurface for a server that names no session: Cowork in a Cowork session’s host-cwd, else Code', async (t) => {
  const { userData, project, storage } = await fixture(t);
  const config = { sessionMetadata: { 'thread-chat': { surface: 'chat' } } };
  const resolve = sessionSurfaceResolver(() => config, { userData });
  assert.equal(resolve({ id: null, identity: null, cwd: fs.realpathSync(storage.hostCwd) }), 'cowork');
  assert.equal(resolve({ id: null, identity: null, cwd: project }), 'code');
  assert.equal(resolve({ id: null, identity: null, cwd: storage.outputs }), 'code');
  assert.equal(resolve({ id: null, identity: null }), 'code');
  // A session that is named is never judged by a folder (a tool call's ctx carries the session's cwd too).
  assert.equal(resolve({ id: 'thread-chat', identity: 'thread-chat', cwd: storage.hostCwd }), 'chat');
  assert.equal(resolve({ id: 'thread-unknown', cwd: storage.hostCwd }), 'code');
  // Without the app data folder (the resolver as it was called before): never Cowork by folder.
  assert.equal(sessionSurfaceResolver(() => config)({ id: null, identity: null, cwd: storage.hostCwd }), 'code');
});
