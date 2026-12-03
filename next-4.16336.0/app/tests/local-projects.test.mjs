import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { localProjects, applyProjectContext } from '../electron/local-projects.mjs';

test('local projects survive serialization and reopen their actual folder without changing Code cwd', async t => {
  const dataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'local-projects-'));
  t.after(() => fs.rm(dataDir, { recursive: true, force: true }));
  const config = { cwd: '/original/code', surfaceFolders: { chat: '/chat' } };
  const options = { dataDir };
  const project = await localProjects(config, { action: 'create', name: ' Research ', description: 'Sources' }, options);
  assert.equal(project.name, 'Research');
  assert.equal((await fs.stat(project.cwd)).isDirectory(), true);
  const restored = JSON.parse(JSON.stringify(config));
  await fs.writeFile(path.join(project.cwd, 'notes.txt'), 'keep this');
  assert.deepEqual(await localProjects(restored, { action: 'list' }, options), [project]);
  await localProjects(restored, { action: 'open', id: project.id }, options);
  assert.equal(restored.surfaceFolders.cowork, project.cwd);
  assert.equal(restored.surfaceFolders.chat, '/chat');
  assert.equal(restored.cwd, '/original/code');
  assert.equal(await fs.readFile(path.join(project.cwd, 'notes.txt'), 'utf8'), 'keep this');
});

test('project creation rejects invalid fields and unapproved folders without creating a record', async () => {
  const config = {};
  const options = { dataDir: '/unused', approveFolder() { throw new Error('Unknown workspace directory.'); } };
  await assert.rejects(localProjects(config, { action: 'create', name: '' }, options), /project name/);
  await assert.rejects(localProjects(config, { action: 'create', name: 'x', description: 'x'.repeat(4001) }, options), /too long/);
  await assert.rejects(localProjects(config, { action: 'create', name: 'x', folder: '/unapproved' }, options), /Unknown workspace/);
  await assert.rejects(localProjects(config, { action: 'create', name: 'x', folder: { path: '/unapproved' } }, options), /Choose a directory/);
  await assert.rejects(localProjects(config, { action: 'open', id: 'missing' }, options), /not found/);
  assert.equal(config.localProjects, undefined);
});


test('project edits validate atomically and preserve the working folder', async () => {
  const project = { id: 'p', name: 'Before', cwd: '/original', updatedAt: 'old' };
  const config = { localProjects: [project] };
  const options = { now: () => 'new' };
  await assert.rejects(localProjects(config, { action: 'update', id: 'p', name: 'After', instructions: 'x'.repeat(16001) }, options), /instructions/);
  assert.equal(project.name, 'Before');
  const result = await localProjects(config, { action: 'update', id: 'p', name: 'After', instructions: ' Cite sources ', isStarred: true, cwd: '/ignored' }, options);
  assert.deepEqual(result, { id: 'p', name: 'After', cwd: '/original', updatedAt: 'new', instructions: 'Cite sources', isStarred: true });
});

test('explicit project identity distinguishes shared folders, strips host metadata and restores instructions', () => {
  const config = { localProjects: [{ id: 'a', cwd: '/shared', instructions: 'A' }, { id: 'b', cwd: '/shared', instructions: 'B' }], sessionMetadata: { thread: { projectId: 'b' } } };
  const start = { cwd: '/shared', codeDesktop: { projectId: 'b', tools: ['read'] }, developerInstructions: 'Surface' };
  assert.equal(applyProjectContext(config, 'thread/start', start, 'cowork').id, 'b');
  assert.deepEqual(start.codeDesktop, { tools: ['read'] });
  assert.equal(start.developerInstructions, 'Surface\n\nProject instructions:\nB');
  const resume = { threadId: 'thread' };
  applyProjectContext(config, 'thread/resume', resume, null);
  assert.equal(resume.developerInstructions, 'Project instructions:\nB');
  assert.equal(applyProjectContext(config, 'thread/start', { cwd: '/shared' }, 'cowork'), null);
  assert.throws(() => applyProjectContext(config, 'thread/start', { cwd: '/wrong', codeDesktop: { projectId: 'b' } }, 'cowork'), /does not match/);
  assert.throws(() => applyProjectContext(config, 'thread/start', { cwd: '/shared', codeDesktop: { projectId: 'b' } }, 'code'), /does not match/);
});

// library-fix Q7 / Q8: official wr / eR Archive, Unarchive and Delete; the c52b32660 ge preview's read-only read.
test('archive hides a project, delete removes only its record, and knowledge-read changes nothing', async t => {
  const dataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'local-projects-'));
  t.after(() => fs.rm(dataDir, { recursive: true, force: true }));
  const config = { threadIds: ['a', 'b'], sessionMetadata: { a: { surface: 'chat' }, b: { surface: 'cowork', title: 'Keep' } } };
  const options = { dataDir, now: () => 'T' };
  const project = await localProjects(config, { action: 'create', name: 'Keep files' }, options);
  await fs.writeFile(path.join(project.cwd, 'notes.txt'), 'mine');
  const added = await localProjects(config, { action: 'knowledge-add-text', id: project.id, title: 'Brief', content: 'Hello knowledge' }, options);
  const fileId = added.added[0].id;
  const read = await localProjects(config, { action: 'knowledge-read', id: project.id, fileId }, options);
  assert.equal(read.content, 'Hello knowledge');
  assert.equal(read.file.id, fileId);
  await assert.rejects(localProjects(config, { action: 'knowledge-read', id: project.id, fileId: '../x' }, options), /File not found/);
  assert.equal((await localProjects(config, { action: 'archive', id: project.id }, options)).archivedAt, 'T');
  assert.equal(Object.hasOwn(await localProjects(config, { action: 'unarchive', id: project.id }, options), 'archivedAt'), false);
  await localProjects(config, { action: 'assign', id: project.id, threadId: 'b' }, options);
  config.projectOrder = ['other', project.id];
  const removed = await localProjects(config, { action: 'delete', id: project.id }, options);
  assert.deepEqual(removed, { removed: project.id, clearedThreadIds: ['b'] });
  assert.deepEqual(config.localProjects, []);
  assert.deepEqual(config.projectOrder, ['other']);
  assert.deepEqual(config.sessionMetadata.b, { surface: 'cowork', title: 'Keep' });
  assert.equal(applyProjectContext(config, 'thread/resume', { threadId: 'b' }, 'cowork'), null);
  // Never the disk: the project folder and the knowledge copy stay.
  assert.equal(await fs.readFile(path.join(project.cwd, 'notes.txt'), 'utf8'), 'mine');
  assert.equal((await fs.readdir(path.join(dataDir, 'project-knowledge', project.id, 'text'))).length, 1);
  await assert.rejects(localProjects(config, { action: 'delete', id: project.id }, options), /not found/);
});

// library-46: 6.28899.6 cc955ede6 SpaceOnboardingModal (instructions on create + multi-step chooser/create-new/existing-folder).
test('library-46: create accepts optional instructions and validates length atomically', async t => {
  const dataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'local-projects-46-'));
  t.after(() => fs.rm(dataDir, { recursive: true, force: true }));
  const config = {};
  await assert.rejects(localProjects(config, { action: 'create', name: 'Too long', instructions: 'x'.repeat(16001) }, { dataDir }), /instructions/);
  assert.equal(config.localProjects, undefined);
  const created = await localProjects(config, { action: 'create', name: 'Briefing', instructions: '  Be concise.  ' }, { dataDir });
  assert.equal(created.instructions, 'Be concise.');
  const params = { cwd: created.cwd, codeDesktop: { projectId: created.id } };
  applyProjectContext(config, 'thread/start', params, 'chat');
  assert.equal(params.developerInstructions, 'Project instructions:\nBe concise.');
});

test('library-46: SpaceOnboardingBody renders 6.28899.6 chooser, create-new, and existing-folder steps (SSR)', async t => {
  await import('./support/official-dom-at-load.mjs');
  const { createServer } = await import('vite');
  const { default: react } = await import('@vitejs/plugin-react');
  const React = await import('react');
  const { renderToStaticMarkup } = await import('react-dom/server');
  const appRoot = new URL('..', import.meta.url).pathname;
  const server = await createServer({ root: appRoot, plugins: [react()], logLevel: 'silent', server: { middlewareMode: true } });
  t.after(() => server.close());
  const mod = await server.ssrLoadModule('/src/source-new-project-dialog.jsx');
  const h = React.createElement;
  const baseProps = {
    hasChooser: true,
    name: '',
    setName() {},
    instructions: '',
    setInstructions() {},
    folder: '',
    onChooseFolder() {},
    files: [],
    setFiles() {},
    memoryOn: true,
    busy: false,
    error: '',
    onSelectStep() {},
    onBack() {},
    onClose() {},
    onSubmit() {},
  };

  const chooserMeta = mod.onboardingDialogMeta('chooser', true);
  assert.equal(chooserMeta.title, 'Create a new project');
  assert.match(chooserMeta.description, /Files and instructions stay in a folder on your computer/);
  const chooserHtml = renderToStaticMarkup(h(mod.SpaceOnboardingBody, { ...baseProps, step: 'chooser' }));
  assert.match(chooserHtml, /Start from scratch/);
  assert.match(chooserHtml, /Set up a new folder with instructions and files\./);
  assert.match(chooserHtml, /Use an existing folder/);
  assert.match(chooserHtml, /Give Claude a folder you already work from\./);

  const createMeta = mod.onboardingDialogMeta('create-new', true);
  assert.equal(createMeta.title, 'Start a new project');
  const createHtml = renderToStaticMarkup(h(mod.SpaceOnboardingBody, { ...baseProps, step: 'create-new' }));
  assert.match(createHtml, /placeholder="Project name"/);
  assert.match(createHtml, /Tell Claude how to work in this project \(optional\)/);
  assert.match(createHtml, /Add files/);
  assert.match(createHtml, /Drop files here or click to browse/);
  assert.match(createHtml, /Choose project location/);
  assert.match(createHtml, /aria-label="About project storage"/);
  assert.match(createHtml, /Select a folder\.\.\./);
  assert.match(createHtml, /Memory is on/);
  assert.match(createHtml, />Back<\/span><\/button>/);
  assert.match(createHtml, />Create<\/span><\/button>/);
  assert.doesNotMatch(createHtml, /Billing migration/);

  const existingMeta = mod.onboardingDialogMeta('existing-folder', true);
  assert.equal(existingMeta.title, 'Use an existing folder');
  assert.match(existingMeta.description, /Claude will remember context across chats\./);
  const existingEmptyHtml = renderToStaticMarkup(h(mod.SpaceOnboardingBody, { ...baseProps, step: 'existing-folder' }));
  assert.match(existingEmptyHtml, /Choose folder/);
  const existingPickedHtml = renderToStaticMarkup(h(mod.SpaceOnboardingBody, { ...baseProps, step: 'existing-folder', folder: '/tmp/work', name: 'work' }));
  assert.match(existingPickedHtml, /Local folder/);
  assert.match(existingPickedHtml, /Change/);
  assert.match(existingPickedHtml, /Create project/);
});
