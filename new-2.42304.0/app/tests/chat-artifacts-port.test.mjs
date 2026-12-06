// 0.3 → 0.2 port (lane artifacts): the Chat `artifacts` tool, its local versioned store, the panel's IPC, the library's
// "chat" rows and the agent tools host's per-surface listing.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { createChatArtifactStore, chatArtifactRequest, chatLibraryRecords, printDocument, STORE_DIR } from '../electron/chat-artifact-store.mjs';
import * as artifactsTool from '../electron/agent-tools/chat-artifacts.mjs';
import { chatThreadKnown, pinChatLibraryRecord, projectOfSession, withChatLibraryRecords } from '../electron/chat-artifacts-host.mjs';
import { ARTIFACT_TYPES, artifactActions, artifactExtension, artifactReadFailure, artifactRenderer, artifactToolCall, artifactVersionRows,
  chatArtifactKey, parseChatArtifactKey, withArtifactChips } from '../src/chat-artifact-model.mjs';

const require = createRequire(import.meta.url);
const { createAgentToolsHost } = require('../electron/agent-tools-host.cjs');
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'chat-artifacts-port-'));
const clock = () => { let at = 1_000; return () => (at += 1); };

test('model: types, extensions, renderers, menu actions and version rows', () => {
  assert.equal(artifactExtension({ type: ARTIFACT_TYPES.Code, language: 'python' }), 'py');
  assert.equal(artifactExtension({ type: ARTIFACT_TYPES.Code, language: 'Python' }), 'txt');
  assert.equal(artifactExtension({ type: 'nope' }), 'txt');
  assert.deepEqual(artifactRenderer({ type: ARTIFACT_TYPES.Html }), { kind: 'html', preview: true, sandbox: 'allow-scripts' });
  assert.equal(artifactRenderer({ type: ARTIFACT_TYPES.React }).codeOnly, 'react');
  assert.deepEqual(artifactActions({ type: ARTIFACT_TYPES.Markdown }, { inProject: true }).map((row) => row.id), ['download', 'addToProject', 'downloadAsPdf']);
  assert.deepEqual(artifactActions({ type: ARTIFACT_TYPES.Svg, content: '<svg></svg>' }).map((row) => row.id), ['download', 'copyAsImage']);
  assert.deepEqual(artifactVersionRows([{ n: 1 }, { n: 2 }, { n: 3 }], 2).map((row) => [row.n, row.current, row.latest]), [[3, false, true], [2, true, false], [1, false, false]]);
  assert.equal(chatArtifactKey('t-1', 'doc'), 'chat:t-1:doc');
  assert.deepEqual(parseChatArtifactKey('chat:t-1:doc'), { threadId: 't-1', id: 'doc' });
  assert.equal(parseChatArtifactKey('["a","b"]'), null);
});

test('model: an `artifacts` call is read from mcp / dynamic tool items, and a Chat splits tool groups around it', () => {
  const call = { id: 'i1', type: 'mcpToolCall', server: 'code_desktop', tool: 'artifacts', status: 'completed', arguments: JSON.stringify({ command: 'update', id: 'doc', title: 'Doc' }) };
  assert.deepEqual(artifactToolCall(call), { id: 'doc', command: 'update', updated: true, failed: false, title: 'Doc' });
  assert.equal(artifactToolCall({ ...call, server: 'other' }), null);
  assert.equal(artifactToolCall({ ...call, arguments: { id: '../x' } }), null);
  assert.equal(artifactToolCall({ type: 'dynamicToolCall', tool: 'mcp__code_desktop__artifacts', arguments: { id: 'x' } }).command, 'create');
  const a = { id: 'a', type: 'commandExecution' }, b = { id: 'b', type: 'commandExecution' }, c = { id: 'c', type: 'commandExecution' };
  const rows = withArtifactChips([{ ...a, type: 'fileToolGroup', toolGroup: [a, b, call, c] }]);
  assert.deepEqual(rows.map((row) => row.type === 'fileToolGroup' ? row.toolGroup.map((member) => member.id) : row.id), [['a', 'b'], 'i1', 'c']);
});

test('store: create → update → rewrite make versions; a later create may change the type; ids and threads are checked', async () => {
  const dataDir = tmp();
  const store = createChatArtifactStore({ dataDir, now: clock() });
  const first = await store.apply('thr', { command: 'create', id: 'report', title: 'Report', type: ARTIFACT_TYPES.Markdown, content: '# One\nalpha beta' });
  assert.equal(first.created, true);
  assert.ok(fs.existsSync(path.join(dataDir, STORE_DIR, 'thr', 'report', 'v1.md')));
  await store.apply('thr', { command: 'update', id: 'report', old_str: 'alpha', new_str: 'gamma' });
  await assert.rejects(store.apply('thr', { command: 'update', id: 'report', old_str: 'missing', new_str: 'x' }), /wasn’t found/);
  await store.apply('thr', { command: 'rewrite', id: 'report', content: 'a a' });
  await assert.rejects(store.apply('thr', { command: 'update', id: 'report', old_str: 'a', new_str: 'b' }), /appears 2 times/);
  const latest = await store.read('thr', 'report');
  assert.equal(latest.shown, 3);
  assert.deepEqual(latest.versions.map((row) => [row.n, row.command]), [[1, 'create'], [2, 'update'], [3, 'rewrite']]);
  assert.equal((await store.read('thr', 'report', 2)).content, '# One\ngamma beta');
  await store.apply('thr', { command: 'create', id: 'report', type: ARTIFACT_TYPES.Code, language: 'python', content: 'print(1)' });
  assert.equal((await store.read('thr', 'report')).extension, 'py');
  assert.equal((await store.read('thr', 'report', 1)).extension, 'md');
  await assert.rejects(store.apply('thr', { command: 'create', id: '../x', content: 'x' }), /id of letters/);
  await assert.rejects(store.apply('../evil', { command: 'create', id: 'x', content: 'x' }), /can’t keep artifacts/);
  await Promise.all([1, 2, 3].map((n) => store.apply('thr', { command: 'create', id: 'many', type: ARTIFACT_TYPES.Text, content: `v${n}` })));
  assert.deepEqual((await store.read('thr', 'many')).versions.map((row) => row.n), [1, 2, 3]);
});

test('IPC: only known Chat threads; export, preview frame, PDF, image and Add to project go through main', async () => {
  const dataDir = tmp();
  const store = createChatArtifactStore({ dataDir, now: clock() });
  await store.apply('chat1', { command: 'create', id: 'doc', title: 'My / Doc', type: ARTIFACT_TYPES.Markdown, content: '# Hi <b>' });
  await store.apply('chat1', { command: 'create', id: 'page', type: ARTIFACT_TYPES.Html, content: '<h1>x</h1>' });
  const out = path.join(dataDir, 'out');
  fs.mkdirSync(out);
  const calls = [];
  const deps = { store, known: (id) => id === 'chat1', projectOf: (id) => (id === 'chat1' ? { id: 'proj' } : null),
    saveDialog: async (options) => ({ canceled: false, filePath: path.join(out, options.defaultPath) }),
    printToPdf: async (html) => { calls.push(['pdf', html]); return Buffer.from('%PDF-1.4'); },
    writeImage: (dataUrl) => calls.push(['image', dataUrl.slice(0, 22)]),
    previewFrames: { register: (request) => { calls.push(['frame', request]); return { url: 'oc-file-preview://t/v1.html' }; } },
    addKnowledgeText: async (projectId, entry) => { calls.push(['knowledge', projectId, entry.name, entry.text]); return { added: [{ name: entry.name }], failed: [] }; } };
  await assert.rejects(chatArtifactRequest({ action: 'read', threadId: 'other', id: 'doc' }, deps), /isn’t available/);
  const read = await chatArtifactRequest({ action: 'read', threadId: 'chat1', id: 'doc' }, deps);
  assert.equal(read.inProject, true);
  assert.equal('file' in read || 'folder' in read, false, 'no store paths reach the renderer');
  assert.deepEqual(await chatArtifactRequest({ action: 'export', threadId: 'chat1', id: 'doc' }, deps), { saved: path.join(out, 'My Doc.md') });
  await chatArtifactRequest({ action: 'preview-frame', threadId: 'chat1', id: 'page' }, deps);
  assert.equal(calls.find((row) => row[0] === 'frame')[1].relative, 'v1.html');
  await chatArtifactRequest({ action: 'print-pdf', threadId: 'chat1', id: 'doc' }, deps);
  assert.match(calls.find((row) => row[0] === 'pdf')[1], /<pre># Hi &lt;b&gt;<\/pre>/);
  assert.match(printDocument({ title: 'T', html: '<h1>R</h1>' }), /default-src 'none'/);
  await assert.rejects(chatArtifactRequest({ action: 'copy-image', threadId: 'chat1', id: 'doc', dataUrl: 'javascript:alert(1)' }, deps), /Couldn’t copy image/);
  assert.deepEqual(await chatArtifactRequest({ action: 'copy-image', threadId: 'chat1', id: 'doc', dataUrl: 'data:image/png;base64,AAAA' }, deps), { copied: true });
  await chatArtifactRequest({ action: 'add-to-project', threadId: 'chat1', id: 'doc' }, deps);
  assert.deepEqual(calls.find((row) => row[0] === 'knowledge'), ['knowledge', 'proj', 'doc.md', '# Hi <b>']);
  await assert.rejects(chatArtifactRequest({ action: 'add-to-project', threadId: 'chat1', id: 'doc' }, { ...deps, projectOf: () => null }), /isn’t in a project/);
  // Read failures map to the two panel messages.
  assert.equal(artifactReadFailure(new Error('Artifact not found.')), 'This file is no longer available.');
  assert.equal(artifactReadFailure(new Error('EACCES')), 'Failed to load file content');
});

test('host helpers: Chat threads only, the library merge and a Chat row’s pin', async () => {
  const dataDir = tmp();
  const store = createChatArtifactStore({ dataDir, now: clock() });
  const config = { threadIds: ['c1', 'w1'], archivedThreadIds: ['c2'], sessionMetadata: { c1: { surface: 'chat', projectId: 'p' }, w1: { surface: 'cowork' }, c2: { surface: 'chat' } },
    localProjects: [{ id: 'p', name: 'P' }] };
  assert.equal(chatThreadKnown(config, 'c1'), true);
  assert.equal(chatThreadKnown(config, 'c2'), true);
  assert.equal(chatThreadKnown(config, 'w1'), false);
  assert.equal(chatThreadKnown(config, 'gone'), false);
  assert.equal(projectOfSession(config, 'c1').name, 'P');
  await store.apply('c1', { command: 'create', id: 'notes', title: 'Notes', type: ARTIFACT_TYPES.Markdown, content: 'x' });
  await store.apply('gone', { command: 'create', id: 'old', type: ARTIFACT_TYPES.Text, content: 'y' });
  const listed = await withChatLibraryRecords({ records: [{ key: '["w1","/a"]' }], incomplete: false }, config, store);
  assert.deepEqual(listed.records.map((row) => row.key), ['["w1","/a"]', 'chat:c1:notes']);
  assert.equal(listed.records[1].source, 'chat');
  const pinned = await pinChatLibraryRecord({ key: 'chat:c1:notes', starred: true }, config, store);
  assert.equal(pinned.starred, true);
  assert.equal(await pinChatLibraryRecord({ key: '["w1","/a"]' }, config, store), null);
  await assert.rejects(pinChatLibraryRecord({ key: 'chat:gone:old', starred: true }, config, store), /not found/);
  assert.deepEqual(chatLibraryRecords(await store.listAll((id) => id === 'c1')).map((row) => row.path), ['notes.md']);
});

test('agent tools host: the artifacts tool is listed and answered for Chat sessions only', async () => {
  const host = createAgentToolsHost({ resolveSession: (identity) => (identity ? { id: identity, cwd: null } : null), logger: { warn() {}, log() {} } });
  host.provide('sessionSurface', ({ id }) => (id === 'thread-chat' ? 'chat' : 'code'));
  const applied = [];
  host.provide('chatArtifacts', (session) => ({ apply: async (args) => { applied.push([session.id, args.id]); return { created: true, artifact: { id: args.id, version: 1, type: 'text/plain' } }; } }));
  await host.ready();
  const listed = (id) => host.sessionToolLists(id).tools.map((entry) => entry.name);
  assert.ok(listed('thread-chat').includes('artifacts'));
  assert.ok(!listed('thread-code').includes('artifacts'));
  assert.ok(listed('thread-code').includes('preview_start'), 'a module without surfaces is served everywhere');
  assert.ok(host.listTools().some((entry) => entry.name === 'artifacts'), 'the full list (no connection) has every tool');
  const args = { command: 'create', id: 'note', content: 'y' };
  assert.deepEqual(await host.call('thread-chat', { name: 'artifacts', arguments: args }), { content: [{ type: 'text', text: 'Created artifact: note (version 1, text/plain).' }] });
  await assert.rejects(host.call('thread-code', { name: 'artifacts', arguments: args }), /isn’t available in this session/);
  assert.deepEqual(applied, [['thread-chat', 'note']]);
  // A start token's surface is the one its thread/start asked for, before the thread exists.
  const token = host.sessionIdentity(null);
  host.noteSurface(token, 'chat');
  assert.ok(host.sessionToolLists(token).tools.some((entry) => entry.name === 'artifacts'));
  host.noteSurface(token, 'bogus');
  assert.equal(artifactsTool.surfaces.join(), 'chat');
});

test('main.cjs: the provides, the start / fork surface, the chat-artifacts case, the library merge and the delete cascade', () => {
  const main = fs.readFileSync(path.resolve(import.meta.dirname, '../electron/main.cjs'), 'utf8');
  assert.match(main, /agentTools\.provide\("sessionSurface"/);
  assert.match(main, /agentTools\.provide\("chatArtifacts"/);
  assert.match(main, /agentTools\.provide\("projectKnowledge"/);
  assert.match(main, /if \(p\.method === "thread\/start"\) agentTools\.noteSurface\(params\.config\?\.\[AGENT_SESSION_KEY\], requestedSurface\)/);
  assert.match(main, /if \(method === "thread\/fork"\) agentTools\.noteSurface\(identity/);
  assert.match(main, /case "chat-artifacts": \{/);
  assert.match(main, /withChatLibraryRecords\(result, config, store\)/);
  assert.match(main, /chatArtifactStore\(app\.getPath\("userData"\)\)\.deleteThread\(id\)/);
  // The main-side modules never import from src/ (the package drops it).
  for (const file of ['chat-artifact-store.mjs', 'chat-artifact-types.mjs', 'chat-artifacts-host.mjs', 'project-knowledge.mjs', 'agent-tools/chat-artifacts.mjs', 'agent-tools/project-knowledge.mjs'])
    assert.doesNotMatch(fs.readFileSync(path.resolve(import.meta.dirname, '../electron', file), 'utf8'), /from ['"]\.\.\/src\/|from ['"]\.\.\/\.\.\/src\//, file);
});
