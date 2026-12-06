// 0.3 → 0.2 port (lane artifacts): a local project's knowledge (electron/project-knowledge.mjs), its project_knowledge_search
// tool, and Chat sessions in projects (local-projects.mjs: knowledge-*, assign / unassign, applyProjectContext for Chat,
// projectKnowledgeContext).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import * as knowledge from '../electron/project-knowledge.mjs';
import * as tool from '../electron/agent-tools/project-knowledge.mjs';
import { localProjects, applyProjectContext, projectKnowledgeContext, PROJECT_SURFACES } from '../electron/local-projects.mjs';

async function fixture(t) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'project-knowledge-port-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const dataDir = path.join(root, 'userData'), source = path.join(root, 'source');
  await fs.mkdir(source, { recursive: true });
  const write = async (name, body) => { const file = path.join(source, name); await fs.writeFile(file, body); return file; };
  return { dataDir, source, write };
}

test('knowledge files are copied with their text, listed, measured and removed', async (t) => {
  const { dataDir, write } = await fixture(t);
  const notes = await write('notes.md', '# Billing\n\nInvoices are sent monthly.');
  const result = await knowledge.addKnowledge(dataDir, 'p1', [notes, await write('data.csv', 'a,b\n1,2\n')], { now: () => 'T' });
  assert.deepEqual(result.added.map(entry => [entry.name, entry.type, entry.chars]), [['notes.md', 'md', 37], ['data.csv', 'csv', 8]]);
  assert.equal(knowledge.knowledgeDir(dataDir, 'p1'), path.join(dataDir, 'project-knowledge', 'p1'));
  assert.equal(result.stats.count, 2);
  const listed = await knowledge.listKnowledge(dataDir, 'p1');
  await knowledge.removeKnowledge(dataDir, 'p1', listed[0].id);
  assert.deepEqual((await knowledge.listKnowledge(dataDir, 'p1')).map(entry => entry.name), ['data.csv']);
  await assert.rejects(knowledge.removeKnowledge(dataDir, 'p1', '../index.json'), /File not found/);
  assert.equal(await fs.readFile(notes, 'utf8'), '# Billing\n\nInvoices are sent monthly.', 'the user’s file stays');
});

test('refusals: bad paths, binary, empty, capacity; a PDF goes through document-convert (merged from the Chat lane): a broken one is unreadable', async (t) => {
  const { dataDir, source, write } = await fixture(t);
  const result = await knowledge.addKnowledge(dataDir, 'p', ['relative.md', path.join(source, 'missing.md'), source,
    await write('blob.txt', Buffer.from([0x61, 0, 0x62])), await write('empty.md', '  \n'), await write('scan.pdf', '%PDF-1.4')]);
  assert.deepEqual(result.failed.map(entry => entry.reason), ['invalid', 'not_found', 'not_file', 'unsupported', 'empty', 'unreadable']);
  const big = await write('big.txt', 'x'.repeat(240));
  const capped = await knowledge.addKnowledge(dataDir, 'p', [big, big], { capacity: 100 });
  assert.deepEqual(capped.failed, [{ name: 'big.txt', reason: 'capacity' }]);
  const converted = await knowledge.addKnowledge(dataDir, 'q', [await write('brief.docx', 'zip')], { convert: async () => ({ ok: true, text: 'Converted', pages: null, truncated: false }) });
  assert.equal(converted.added[0].chars, 9, 'a converter, when there is one, is used');
});

test('search: BM25 over passages, CJK included; the tool searches the calling session’s project', async (t) => {
  const docs = [
    { entry: { id: 'a', name: 'pricing.md', addedAt: '1' }, text: 'Our pricing has three tiers.\n\nThe enterprise tier includes SSO and audit logs.' },
    { entry: { id: 'b', name: 'faq.md', addedAt: '2' }, text: 'Refunds are processed within 5 days.\n\n退款将在五个工作日内处理。' },
  ];
  assert.equal(knowledge.searchPassages(docs, 'enterprise SSO')[0].name, 'pricing.md');
  assert.deepEqual(knowledge.searchPassages(docs, '退款').map(result => result.name), ['faq.md']);
  const search = tool.tools.find(entry => entry.name === 'project_knowledge_search');
  assert.deepEqual(tool.surfaces, ['chat', 'cowork']);
  const ctx = { projectKnowledge: { project: async () => ({ id: 'p' }), search: async () => [{ name: 'faq.md', passage: 1, text: 'Refunds…' }] } };
  assert.equal(await search.handler({ query: 'refunds' }, ctx), '[1] faq.md (passage 1)\nRefunds…');
  await assert.rejects(search.handler({ query: 'x' }, { projectKnowledge: { project: async () => null, search: async () => [] } }), /isn’t in a project/);
});

async function setup(t) {
  const { dataDir } = await fixture(t);
  const config = { threadIds: ['chat-1', 'cowork-1', 'code-1'], archivedThreadIds: ['chat-old'],
    sessionMetadata: { 'chat-1': { surface: 'chat', pinned: true }, 'cowork-1': { surface: 'cowork' }, 'code-1': { surface: 'code' }, 'chat-old': { surface: 'chat' } } };
  const project = await localProjects(config, { action: 'create', name: 'Billing' }, { dataDir });
  await localProjects(config, { action: 'update', id: project.id, instructions: 'Answer in bullet points.' }, { dataDir });
  return { dataDir, config, project };
}

test('a Chat thread/start in a project gets the project folder, instructions and knowledge', async (t) => {
  const { dataDir, config, project } = await setup(t);
  const source = path.join(dataDir, 'pricing.md');
  await fs.writeFile(source, 'Enterprise pricing is per seat.');
  const added = await localProjects(config, { action: 'knowledge-add', id: project.id }, { dataDir, pickFiles: async () => [source] });
  assert.deepEqual(added.added.map(entry => entry.name), ['pricing.md']);
  const params = { cwd: '/chat/home', codeDesktop: { projectId: project.id }, developerInstructions: 'Chat surface' };
  const found = applyProjectContext(config, 'thread/start', params, 'chat');
  assert.equal(params.cwd, project.cwd);
  assert.equal(params.codeDesktop, undefined);
  assert.equal(await projectKnowledgeContext(dataDir, found, params), true);
  assert.match(params.developerInstructions, /^Chat surface\n\nProject instructions:\nAnswer in bullet points\.\n\nProject knowledge: the user added these files to the project “Billing”\./);
  assert.match(params.developerInstructions, /<document name="pricing\.md">\nEnterprise pricing is per seat\.\n<\/document>/);
  assert.throws(() => applyProjectContext(config, 'thread/start', { cwd: project.cwd, codeDesktop: { projectId: project.id } }, 'code'), /does not match/);
  assert.throws(() => applyProjectContext(config, 'thread/start', { cwd: '/elsewhere', codeDesktop: { projectId: project.id } }, 'cowork'), /does not match/);
  const empty = { developerInstructions: 'x' };
  assert.equal(await projectKnowledgeContext(dataDir, { id: 'other', name: 'Other' }, empty), false);
  assert.equal(empty.developerInstructions, 'x');
  // The knowledge store can never be a project's folder.
  await assert.rejects(localProjects(config, { action: 'create', name: 'x', folder: path.join(dataDir, 'project-knowledge') }, { dataDir }), /Choose a directory/);
});

test('assign / unassign: only a known Chat or Cowork session; resume reads the project', async (t) => {
  const { dataDir, config, project } = await setup(t);
  assert.deepEqual(PROJECT_SURFACES, ['chat', 'cowork']);
  const other = await localProjects(config, { action: 'create', name: 'Research' }, { dataDir });
  assert.deepEqual(await localProjects(config, { action: 'assign', id: project.id, threadId: 'chat-1' }, { dataDir }),
    { threadId: 'chat-1', sessionMetadata: { surface: 'chat', pinned: true, projectId: project.id } });
  const resume = { threadId: 'chat-1' };
  assert.equal(applyProjectContext(config, 'thread/resume', resume, null).id, project.id);
  await localProjects(config, { action: 'assign', id: other.id, threadId: 'chat-1' }, { dataDir });
  await localProjects(config, { action: 'unassign', id: project.id, threadId: 'chat-1' }, { dataDir });
  assert.equal(config.sessionMetadata['chat-1'].projectId, other.id, 'removing from another project changes nothing');
  assert.deepEqual((await localProjects(config, { action: 'unassign', id: other.id, threadId: 'chat-1' }, { dataDir })).sessionMetadata, { surface: 'chat', pinned: true });
  await localProjects(config, { action: 'assign', id: project.id, threadId: 'cowork-1' }, { dataDir });
  await assert.rejects(localProjects(config, { action: 'assign', id: project.id, threadId: 'code-1' }, { dataDir }), /Only a chat or Cowork session/);
  await assert.rejects(localProjects(config, { action: 'assign', id: project.id, threadId: 'nope' }, { dataDir }), /Unknown session/);
});

test('knowledge actions: list, dialog add, text add, dropped content, remove', async (t) => {
  const { dataDir, config, project } = await setup(t);
  const empty = await localProjects(config, { action: 'knowledge-list', id: project.id }, { dataDir });
  assert.deepEqual(empty.files, []);
  assert.equal(empty.stats.capacity, 200000);
  assert.deepEqual((await localProjects(config, { action: 'knowledge-add', id: project.id }, { dataDir, pickFiles: async () => [] })).added, []);
  const text = await localProjects(config, { action: 'knowledge-add-text', id: project.id, title: ' notes ', content: 'Alpha' }, { dataDir });
  assert.deepEqual(text.files.map(entry => entry.name), ['notes']);
  const dropped = await localProjects(config, { action: 'knowledge-add-content', id: project.id, files: [{ name: 'a.txt', bytes: new TextEncoder().encode('Beta') }, { name: '../x.txt', bytes: new Uint8Array(1) }] }, { dataDir });
  assert.deepEqual(dropped.added.map(entry => entry.name), ['a.txt']);
  assert.deepEqual(dropped.failed, [{ name: '../x.txt', reason: 'invalid' }]);
  const removed = await localProjects(config, { action: 'knowledge-remove', id: project.id, fileId: text.files[0].id }, { dataDir });
  assert.deepEqual(removed.files.map(entry => entry.name), ['a.txt']);
});

test('main.cjs: local-projects passes the dialog, assign broadcasts the sidebar, project knowledge decorates both start paths', () => {
  const main = readFileSync(path.resolve(import.meta.dirname, '../electron/main.cjs'), 'utf8');
  assert.match(main, /pickFiles: async \(\) => \{ const r = await dialog\.showOpenDialog/);
  assert.match(main, /if \(p\.action === 'assign' \|\| p\.action === 'unassign'\) \{ config\.sidebarRevision/);
  assert.equal(main.match(/projectKnowledgeContext\(app\.getPath\('userData'\)/g)?.length, 2);
});
