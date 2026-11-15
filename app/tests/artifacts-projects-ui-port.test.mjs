// 0.3 → 0.2 port (lane artifacts), renderer side: the Chat artifact card and panel (source-chat-artifacts.jsx), the
// Artifacts library's Chat rows, the project page's instructions / knowledge rail (source-project-knowledge.jsx), the
// session and composer project menus (source-project-menu.jsx) and their wiring in main.jsx, the sidebar and composer.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';

const root = path.resolve(import.meta.dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
let server, A, K, M;
before(async () => {
  server = await createServer({ configFile: false, root, plugins: [react()],
    server: { middlewareMode: true, hmr: false, ws: false, watch: null }, appType: 'custom', logLevel: 'error' });
  A = await server.ssrLoadModule('/src/source-chat-artifacts.jsx');
  K = await server.ssrLoadModule('/src/source-project-knowledge.jsx');
  M = await server.ssrLoadModule('/src/source-project-menu.jsx');
});
after(() => server?.close());

const artifactCall = (args, { status = 'completed', text = 'Created artifact: doc (version 1, text/markdown).', id = 'call-1' } = {}) => ({
  id, turnId: 't1', type: 'mcpToolCall', server: 'code_desktop', tool: 'artifacts', status, arguments: args,
  result: status === 'completed' ? { content: [{ type: 'text', text }] } : null, error: null,
});
const never = () => new Promise(() => {});

test('card state: the version a call wrote, the latest version, writing / stopped', () => {
  const first = artifactCall({ id: 'doc', title: 'Plan', type: 'text/markdown', content: '# a' });
  const second = artifactCall({ id: 'doc', command: 'update', old_str: 'a', new_str: 'b' }, { id: 'call-2', text: 'Updated artifact: doc (version 2).' });
  assert.equal(A.artifactResultVersion(first), 1);
  assert.equal(A.artifactResultVersion(second), 2);
  const records = A.chatArtifactRecords([first, second]);
  assert.deepEqual(records.doc, { id: 'doc', title: 'Plan', type: 'text/markdown', latestVersion: 2 });
  // The older card opens its own version; the latest one opens the latest.
  assert.equal(A.artifactCardState(first, records).openVersion, 1);
  assert.equal(A.artifactCardState(second, records).openVersion, null);
  assert.equal(A.artifactCardState(second, records).title, 'Plan');
  assert.equal(A.artifactCardState(second, records).updated, true);
  assert.equal(A.artifactCardState(artifactCall({ id: 'doc' }, { status: 'inProgress' }), records).pending, true);
  assert.equal(A.artifactCardState(artifactCall({ id: 'doc' }, { status: 'interrupted' }), records).stopped, true);
  assert.equal(A.artifactCardState({ id: 'x', type: 'mcpToolCall', server: 'other', tool: 'artifacts', arguments: { id: 'doc' } }), null);
});

test('card: the deliverable card with the status line and Open / Close', () => {
  const item = artifactCall({ id: 'doc', title: 'Plan', type: 'text/markdown', content: '# a' });
  const closed = renderToStaticMarkup(React.createElement(A.SourceChatArtifactCard, { item, rows: [item] }));
  assert.match(closed, /class="source-message sdl-root"/);
  assert.match(closed, /data-chat-artifact="doc"/);
  assert.match(closed, /class="sdl-card chat-artifact-card"/);
  assert.match(closed, />Plan</);
  assert.match(closed, /Created artifact · Version 1/);
  assert.match(closed, /aria-expanded="false"[\s\S]*?>Open</);
  const open = renderToStaticMarkup(React.createElement(A.SourceChatArtifactCard, { item, rows: [item], selected: { id: 'doc', toolUseId: 'call-1' } }));
  assert.match(open, /chat-artifact-card is-open/);
  assert.match(open, />Close</);
  const pending = renderToStaticMarkup(React.createElement(A.SourceChatArtifactCard, { item: artifactCall({ id: 'doc', title: 'Plan' }, { status: 'inProgress' }), rows: [] }));
  assert.match(pending, /Writing artifact…/);
  assert.match(pending, /data-pending="true"/);
  assert.doesNotMatch(pending, /data-chat-artifact-open/);
});

test('panel: the artifact viewer header (title, versions, Preview / View source, Copy, more, Close) over the file viewer', () => {
  const data = { id: 'doc', title: 'Plan', type: 'text/markdown', content: '# Plan\n\nBody', shown: 2, versions: [{ n: 1 }, { n: 2 }], inProject: true };
  const html = renderToStaticMarkup(React.createElement(A.SourceChatArtifactPanel, { call: never, threadId: 't-1', artifactId: 'doc', initialData: data }));
  assert.match(html, /data-testid="chat-artifact-panel"/);
  assert.match(html, /class="chat-artifact-panel cds-root"/);
  assert.match(html, /data-testid="chat-artifact-panel-header"/);
  assert.match(html, />Plan</);
  assert.match(html, /data-testid="chat-artifact-versions"[^>]*aria-label="Version history, 2 versions"|aria-label="Version history, 2 versions"[^>]*data-testid="chat-artifact-versions"/);
  assert.match(html, /Version 2/);
  assert.match(html, /View source/);
  assert.match(html, /aria-label="Artifact options"/);
  assert.doesNotMatch(html, /chat-artifact-safety/);
  // One version: no version menu. HTML: the safety note. React: shown as code.
  const single = renderToStaticMarkup(React.createElement(A.SourceChatArtifactPanel, { call: never, threadId: 't-1', artifactId: 'page',
    initialData: { id: 'page', title: 'Page', type: 'text/html', content: '<p>x</p>', shown: 1, versions: [{ n: 1 }] } }));
  assert.doesNotMatch(single, /chat-artifact-versions/);
  assert.match(single, /data-testid="chat-artifact-safety"/);
  const reactArtifact = renderToStaticMarkup(React.createElement(A.SourceChatArtifactPanel, { call: never, threadId: 't-1', artifactId: 'app',
    initialData: { id: 'app', title: 'App', type: 'application/vnd.ant.react', content: 'export default () => null', shown: 1, versions: [{ n: 1 }] } }));
  assert.match(reactArtifact, /React artifacts are shown as code here\./);
  // Not loaded yet: the loading pane.
  assert.match(renderToStaticMarkup(React.createElement(A.SourceChatArtifactPanel, { call: never, threadId: 't-1', artifactId: 'doc' })), /Loading artifact…/);
});

test('knowledge: failure copy, sizes, the rail with instructions and files, capacity and Search mode', () => {
  assert.equal(K.knowledgeFailureMessage({ name: 'a.pdf', reason: 'unsupported' }), 'File type not supported here: a.pdf');
  assert.equal(K.knowledgeFailureMessage({ name: 'big.txt', reason: 'capacity' }), 'Failed to upload file big.txt. Project knowledge exceeds maximum. Remove files to continue.');
  assert.equal(K.knowledgeFailureMessage({ name: 'x.txt', reason: 'too_large' }), 'x.txt is too large to add.');
  assert.equal(K.knowledgeFailureMessage({ name: 'x.txt', reason: 'io' }), 'Failed to upload file x.txt');
  assert.equal(K.knowledgeSize(512, 'en-US'), '512 characters');
  assert.equal(K.knowledgeSize(1200, 'en-US'), '1.2K characters');
  const project = { id: 'p1', name: 'Billing', instructions: 'Answer in short sentences.' };
  const files = [{ id: 'f1', name: 'notes.md', type: 'md', chars: 1200 }];
  const html = renderToStaticMarkup(React.createElement(K.SourceProjectRail, { project, call: never,
    initialKnowledge: { files, stats: { pctUsed: 37, searchMode: true, over: false } } }));
  assert.match(html, /class="surface-project-rail"/);
  assert.match(html, />Instructions</);
  assert.match(html, /Answer in short sentences\./);
  assert.match(html, /aria-label="Edit instructions"/);
  assert.match(html, /data-project-knowledge=""/);
  assert.match(html, /37% of project capacity used/);
  assert.match(html, /Search mode/);
  assert.match(html, /aria-valuenow="37"/);
  assert.match(html, /data-knowledge-file="f1"/);
  assert.match(html, /notes\.md/);
  assert.match(html, /MD · 1\.2K characters/);
  assert.match(html, /aria-label="Remove notes\.md"/);
  assert.match(html, /aria-label="Add files"/);
  const empty = renderToStaticMarkup(React.createElement(K.SourceProjectRail, { project: { id: 'p2', name: 'Empty' }, call: never,
    initialKnowledge: { files: [], stats: { pctUsed: 0 } } }));
  assert.match(empty, /Add instructions to tailor responses in this project\./);
  assert.match(empty, /aria-label="Add instructions"/);
  assert.match(empty, /Add text, Markdown, code or data files to reference in this project\./);
  const over = renderToStaticMarkup(React.createElement(K.SourceProjectKnowledge, { project, call: never,
    initial: { files, stats: { pctUsed: 120, over: true } } }));
  assert.match(over, /Project knowledge exceeds maximum\. Remove files to continue\./);
  assert.match(over, /aria-valuenow="100"/);
});

test('project menus: rows, picks, surfaces and the store the host publishes', async () => {
  const projects = [{ id: 'a', name: 'Alpha', updatedAt: 1 }, { id: 'b', name: 'Beta', updatedAt: 3 }, { id: 'c', name: 'Gamma', updatedAt: 2 }];
  assert.deepEqual(M.projectPickerRows({ projects }).map((row) => row.id), ['b', 'c', 'a']);
  assert.deepEqual(M.projectPickerRows({ projects, currentProjectId: 'a' }).map((row) => row.id), ['a', 'b', 'c']);
  assert.deepEqual(M.projectPickerRows({ projects, query: 'gam' }).map((row) => row.id), ['c']);
  assert.deepEqual(M.projectPick('a', 'a'), { action: 'remove', projectId: 'a' });
  assert.deepEqual(M.projectPick('b', 'a'), { action: 'move', projectId: 'b' });
  assert.equal(M.projectSurface('chat'), true);
  assert.equal(M.projectSurface('cowork'), true);
  assert.equal(M.projectSurface('code'), false);
  assert.deepEqual(M.chatComposerProjectPicker({ draftProjectId: 'a' }), { sessionId: null, currentProjectId: 'a', onDraftProject: undefined });
  // Without the host the menus draw nothing; a Code session never gets them.
  M.projectMenuStore.set(null);
  assert.equal(renderToStaticMarkup(React.createElement(M.SessionProjectMenuItems, { session: { id: 's1' }, metadata: { surface: 'chat' } })), '');
  const calls = [];
  M.projectMenuStore.set({ projects, assign: (...args) => calls.push(['assign', ...args]), unassign: (...args) => calls.push(['unassign', ...args]), create: () => {} });
  assert.equal(renderToStaticMarkup(React.createElement(M.SessionProjectMenuItems, { session: { id: 's1' }, metadata: { surface: 'code' } })), '');
  const html = renderToStaticMarkup(React.createElement(M.SessionProjectMenuItems, { session: { id: 's1' }, metadata: { surface: 'chat', projectId: 'b' } }));
  assert.match(html, /data-testid="move-to-project-trigger"/);
  assert.match(html, /Change project/);
  assert.match(html, /data-testid="remove-from-project-trigger"/);
  assert.match(html, /Remove from project/);
  const fresh = renderToStaticMarkup(React.createElement(M.SessionProjectMenuItems, { session: { id: 's2' }, metadata: { surface: 'cowork' } }));
  assert.match(fresh, /Add to project/);
  assert.doesNotMatch(fresh, /remove-from-project-trigger/);
  M.projectMenuStore.set(null);
});

test('host: assign / unassign go through local-projects and hand main’s sidebar snapshot back (source)', () => {
  // The host's effect does not run under SSR; the GUI probe exercises it. Here: the request it sends and what it applies.
  const source = read('src/source-project-menu.jsx');
  assert.match(source, /call\('local-projects', \{ action, id: projectId, threadId: sessionId \}\)/);
  assert.match(source, /latest\.current\.onSidebarState\?\.\(result\.state\)/);
  assert.match(source, /assign: \(sessionId, projectId\) => run\('assign', sessionId, projectId\)/);
  assert.match(source, /unassign: \(sessionId, projectId\) => run\('unassign', sessionId, projectId\)/);
  // main answers assign / unassign with the sidebar snapshot (main.cjs local-projects).
  assert.match(read('electron/main.cjs'), /p\.action === 'assign' \|\| p\.action === 'unassign'\) \{[^\n]*return \{ \.\.\.result, state \}/);
});

test('wiring: main.jsx, the sidebar, the composer, the library and the project page', () => {
  const main = read('src/main.jsx');
  assert.match(main, /<SourceProjectMenuHost call=\{call\} projects=\{boot\?\.config\?\.localProjects\} onSidebarState=\{applySidebarState\}/);
  assert.match(main, /projectPicker=\{mode === "chat" && !current && section !== 'projects' \? chatComposerProjectPicker\(/);
  assert.match(main, /withArtifactChips\(\[row\]\)/);
  assert.match(main, /<SourceChatArtifactCard /);
  assert.match(main, /<SourceChatArtifactPanel key=/);
  // A menu's Escape bubbles through the portal: only an Escape inside the panel's own DOM closes it.
  assert.match(read('src/source-chat-artifacts.jsx'), /event\.key === 'Escape'[^\n]*root\.current\?\.contains\(event\.target\)/);
  const sidebar = read('src/source-sidebar.jsx');
  assert.match(sidebar, /<SessionProjectMenuItems session=\{session\} metadata=\{metadata\} onClose=\{onClose\} \/>/);
  assert.match(read('src/source-composer.jsx'), /projectPicker=\{projectPicker\}/);
  assert.match(read('src/source-chat-composer.jsx'), /<ChatComposerProjectItems picker=\{projectPicker\}/);
  const library = read('src/source-artifact-library.jsx');
  assert.match(library, /SourceChatArtifactPanel/);
  const projects = read('src/source-projects.jsx');
  assert.match(projects, /<SourceProjectRail project=\{project\} call=\{call\}/);
  assert.match(projects, /SourceNewProjectDialog/);
  // Every new string has its zh-CN entry in the lane's own dictionary.
  assert.match(read('electron/i18n/zh-CN/index.mjs'), /\.\.\.artifactsProjects/);
});

test('project drafts: the picker moves the draft and its old key forgets it; Chat ⇄ Cowork keeps a project page’s project', async () => {
  const { movedDraftMap, projectModeSwitch } = await import('../src/project-draft-model.mjs');
  const { persistDraft, readPersistedDraft } = await import('../src/composer-draft-store.mjs');
  const store = new Map();
  const storage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k),
    key: (i) => [...store.keys()][i] ?? null, get length() { return store.size; } };
  persistDraft(storage, 'chat', { text: 'half a question', attachments: [], mentions: [] });
  persistDraft(storage, 'chat:project-other', { text: 'kept', attachments: [], mentions: [] });
  const drafts = new Map([['chat', { text: 'stale', attachments: [], mentions: [] }], ['code', { text: 'code draft', attachments: [], mentions: [] }]]);
  const moved = movedDraftMap(drafts, storage, 'chat', 'chat:project-p1');
  assert.deepEqual([...moved.keys()], ['code']);
  assert.equal(readPersistedDraft(storage, 'chat'), null);
  assert.equal(readPersistedDraft(storage, 'chat:project-other')?.text, 'kept');
  // Same key, or no key: nothing moves.
  assert.equal(movedDraftMap(drafts, storage, 'chat:project-p1', 'chat:project-p1'), drafts);
  const projects = [{ id: 'p1', name: 'Billing', cwd: '/tmp/p1' }];
  assert.deepEqual(projectModeSwitch({ next: 'chat', section: 'projects', projectId: 'p1', projects }), { projectId: 'p1', cwd: '/tmp/p1', stay: true });
  assert.deepEqual(projectModeSwitch({ next: 'cowork', section: 'projects', projectId: 'p1', projects }), { projectId: 'p1', cwd: '/tmp/p1', stay: true });
  assert.equal(projectModeSwitch({ next: 'code', section: 'projects', projectId: 'p1', projects }).projectId, null);
  assert.equal(projectModeSwitch({ next: 'chat', section: 'new', projectId: 'p1', projects }).stay, false);
  assert.equal(projectModeSwitch({ next: 'chat', current: 's1', section: 'projects', projectId: 'p1', projects }).projectId, null);
  assert.equal(projectModeSwitch({ next: 'chat', section: 'projects', projectId: 'gone', projects }).projectId, null);
  const main = read('src/main.jsx');
  assert.match(main, /const kept = projectModeSwitch\(\{ next, current, section, projectId: projectDraftRef\.current/);
  assert.match(main, /navigate\(null, \{ surface: next, \.\.\.\(kept\.projectId \? \{ projectId: kept\.projectId \} : \{\}\) \}\);\n\s+if \(kept\.stay\) setSection\('projects'\);/);
  assert.match(main, /composerDrafts\.current = movedDraftMap\(composerDrafts\.current, browserStorage\(\), draftKey\(null, modeRef\.current, projectDraftRef\.current\)/);
  assert.match(main, /projectPicker=\{mode === "chat" && !current && section !== 'projects'/);
});

test('library: the Chat artifact panel has Back to artifacts there, not beside a chat', () => {
  const data = { id: 'doc', title: 'Plan', type: 'text/markdown', content: '# Plan', shown: 1, versions: [{ n: 1 }] };
  const inLibrary = renderToStaticMarkup(React.createElement(A.SourceChatArtifactPanel, { call: never, threadId: 't-1', artifactId: 'doc', initialData: data, onBack: () => {} }));
  assert.match(inLibrary, /Back to artifacts/);
  const inChat = renderToStaticMarkup(React.createElement(A.SourceChatArtifactPanel, { call: never, threadId: 't-1', artifactId: 'doc', initialData: data }));
  assert.doesNotMatch(inChat, /Back to artifacts/);
  assert.match(read('src/source-artifact-library.jsx'), /<SourceChatArtifactPanel [^\n]*\n\s+onClose=\{close\} onBack=\{close\}/);
});
