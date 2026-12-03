// A Cowork session on the connected core keeps its own prompt when it is resumed.
//
// The renderer resumes a session with no developer instructions (main.jsx: thread id, permission params, history
// paging), and the core keeps the ones it has. But main adds to a Cowork resume what it adds to the start — the
// project's instructions, memory and project knowledge (local-projects.mjs applyProjectContext, chat-context.mjs), and on
// a core without customization the user's own instructions (instructions-service.cjs) — and that text went out as the
// developer instructions by itself. A core takes developerInstructions as the whole text (opencode-bridge index.js
// applyParams), so after the first resume the Cowork prompt (the outputs folder, the connected folders, how to hand over
// files) was gone, and the last part of the system prompt had changed: every request after it missed the prompt cache.
//
// core-cowork.mjs decorateCoworkResume / keepCoworkResume put the Cowork prompt where the session's thread/start put it,
// so a resume sends the same developer text as the start while memory, project and folders are the same — and still
// sends none when there is nothing else to say.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { applyChatContext } from '../electron/chat-context.mjs';
import { memoryPaths } from '../electron/chat-memory.mjs';
import { applyProjectContext } from '../electron/local-projects.mjs';
import { coworkInstructions, surfaceInstructions, takeSurface } from '../electron/surface-policy.mjs';
import { addSessionFolder, sessionGrants } from '../electron/cowork-runtime/folder-policy.mjs';
import { applyCoworkPromptBudget } from '../electron/cowork-runtime/prompt-budget.mjs';
import { createCoworkStorage, decorateCoworkResume, decorateCoworkStart, keepCoworkPrompt, keepCoworkResume } from '../electron/cowork-runtime/core-cowork.mjs';

const require = createRequire(import.meta.url);
const { composeInstructions, decorateCoreParams } = require('../electron/instructions-service.cjs');
const MAIN = fs.readFileSync(new URL('../electron/main.cjs', import.meta.url), 'utf8');
const clone = (value) => structuredClone(value);

// serverInfo of the cores a Cowork session runs on: a bridge takes the user's instructions as codeDesktop.customization,
// Codex (native) as developer instructions.
const OPENCODE = { engine: 'opencode', engineVersion: '2.2.5', capabilities: { toolSelection: true, permissionHints: true, customization: true } };
const CODEX = { engine: 'codex', capabilities: {} };
const NO_INSTRUCTIONS = { enabled: false, global: '', projects: {} };

async function fixture(t, { memory = null, projectMemory = null, project = null } = {}) {
  // The app data folder, as main names it (real path: a folder grant is judged by it).
  const dataDir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'cowork-resume-')));
  const work = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'cowork-resume-work-')));
  t.after(() => { for (const dir of [dataDir, work]) fs.rmSync(dir, { recursive: true, force: true }); });
  const docs = path.join(work, 'Docs'), more = path.join(work, 'More');
  for (const dir of [docs, more]) fs.mkdirSync(dir);
  const paths = memoryPaths(dataDir);
  fs.mkdirSync(paths.projects, { recursive: true });
  if (memory) fs.writeFileSync(paths.global, memory);
  const config = { sessionMetadata: {}, threadMetadata: {}, localProjects: [], ...(memory || projectMemory ? { chatMemory: { enabled: true } } : {}) };
  if (project) {
    config.localProjects.push({ id: 'proj-1', name: 'Reports', cwd: docs, instructions: project });
    if (projectMemory) fs.writeFileSync(path.join(paths.projects, 'proj-1.md'), projectMemory);
  }
  return { dataDir, docs, more, config };
}

// main.cjs requestRpc for a Cowork thread/start on the connected core, in its order: project, context, the Cowork
// decoration, the prompt budget, the user's instructions, keepCoworkPrompt; then what main records for the session.
async function start({ config, dataDir }, { threadId = 'thread-cowork', cwd, folders = [], projectId = null, core = OPENCODE, instructions = NO_INSTRUCTIONS } = {}) {
  const params = { cwd, model: 'm', sandbox: 'workspace-write', developerInstructions: surfaceInstructions('cowork'),
    codeDesktop: { surface: 'cowork', permissionMode: 'auto', afterPlan: 'auto', ...(projectId ? { projectId } : {}) } };
  const surface = takeSurface(params);
  const project = applyProjectContext(config, 'thread/start', params, surface);
  await applyChatContext(config, 'thread/start', params, surface, { dataDir, project });
  const storage = await createCoworkStorage(dataDir);
  const connected = decorateCoworkStart(params, { storage, folders }).folders;
  applyCoworkPromptBudget('thread/start', params, { started: true, metadata: config.sessionMetadata, core });
  decorateCoreParams('thread/start', params, { engine: core, cwd: params.cwd, read: (dir) => composeInstructions({ prefs: instructions, cwd: dir }) });
  keepCoworkPrompt(params, { storage, folders: connected });
  config.sessionMetadata[threadId] = { surface: 'cowork', engine: 'local-core', ...(project ? { projectId: project.id } : {}), cowork: { storage: storage.id, folders: connected } };
  config.threadMetadata[threadId] = { cwd: storage.hostCwd };
  return { params, storage, threadId };
}

// What the renderer sends to resume a session (main.jsx: threadPermissionParams + thread-history-model resumeParams).
const rendererResume = (threadId) => ({ threadId, approvalsReviewer: 'user', approvalPolicy: 'on-request', sandbox: 'workspace-write',
  codeDesktop: { permissionMode: 'auto', afterPlan: 'auto' }, excludeTurns: true, initialTurnsPage: { limit: 20, sortDirection: 'desc', itemsView: 'full' } });

// main.cjs requestRpc for a thread/resume, in the same order.
async function resume({ config, dataDir }, { threadId = 'thread-cowork', core = OPENCODE, instructions = NO_INSTRUCTIONS } = {}) {
  const params = rendererResume(threadId);
  const surface = takeSurface(params);
  const project = applyProjectContext(config, 'thread/resume', params, surface);
  await applyChatContext(config, 'thread/resume', params, surface, { dataDir, project });
  const added = clone(params); // what the request looked like before this fix touched it
  const state = decorateCoworkResume(params, { metadata: config.sessionMetadata, userData: dataDir, grants: sessionGrants });
  applyCoworkPromptBudget('thread/resume', params, { metadata: config.sessionMetadata, core });
  decorateCoreParams('thread/resume', params, { engine: core, cwd: config.threadMetadata[threadId]?.cwd, read: (dir) => composeInstructions({ prefs: instructions, cwd: dir }) });
  keepCoworkResume(params, state);
  return { params, added, state };
}
const bytes = (text) => Buffer.from(text, 'utf8');

test('memory on: the resume sends the very developer text the start sent (the Cowork prompt first, then the memory)', async (t) => {
  const env = await fixture(t, { memory: 'The user prefers short answers.\n' });
  const started = await start(env, { cwd: env.docs, folders: [env.docs] });
  const text = started.params.developerInstructions;
  const prompt = coworkInstructions({ outputsDir: started.storage.outputs, folders: [env.docs] });
  assert.ok(text.startsWith(prompt) && text.includes('<userMemories>') && text.includes('The user prefers short answers.'));
  assert.ok(text.includes(started.storage.outputs) && text.includes(`Connected folders:\n- ${env.docs}`));

  const resumed = await resume(env);
  // What main added by itself: the memory block alone (what used to be sent, replacing the session's prompt).
  assert.ok(resumed.added.developerInstructions.startsWith('Below is what you remember about the user'));
  assert.ok(!resumed.added.developerInstructions.includes(started.storage.outputs));
  // Now: byte for byte the start's text.
  assert.ok(bytes(resumed.params.developerInstructions).equals(bytes(text)), 'the same bytes as thread/start');
  // …and a second resume, the same again.
  assert.equal((await resume(env)).params.developerInstructions, text);
  // Everything else on the request is what it was (the prompt budget's hints aside, which a resume carries anyway).
  const { developerInstructions, ...rest } = resumed.params;
  const expected = rendererResume('thread-cowork');
  assert.deepEqual(rest, { ...expected, codeDesktop: { ...expected.codeDesktop, tools: { disabled: ['browser'], disabledServers: ['chrome-devtools'] }, skillCatalog: 'compact', customization: { systemPrompt: null, instructions: null } } });
});

test('memory off and no project (what a resume has been): no developer instructions are sent, on any core', async (t) => {
  const env = await fixture(t);
  await start(env, { cwd: env.docs, folders: [env.docs] });
  for (const core of [OPENCODE, CODEX]) {
    const resumed = await resume(env, { core });
    assert.ok(!Object.hasOwn(resumed.params, 'developerInstructions'), `${core.engine}: the core keeps the prompt it has`);
    assert.ok(!Object.hasOwn(resumed.added, 'developerInstructions'));
    // The fix changes nothing of such a request.
    const untouched = rendererResume('thread-cowork');
    applyCoworkPromptBudget('thread/resume', untouched, { metadata: env.config.sessionMetadata, core });
    decorateCoreParams('thread/resume', untouched, { engine: core, cwd: env.config.threadMetadata['thread-cowork'].cwd, read: (dir) => composeInstructions({ prefs: NO_INSTRUCTIONS, cwd: dir }) });
    assert.deepEqual(resumed.params, untouched, core.engine);
  }
  // A caller that resumes with an empty text of its own gets it back as it sent it.
  const empty = { threadId: 'thread-cowork', developerInstructions: '' };
  keepCoworkResume(empty, decorateCoworkResume(empty, { metadata: env.config.sessionMetadata, userData: env.dataDir, grants: sessionGrants }));
  assert.deepEqual(empty, { threadId: 'thread-cowork', developerInstructions: '' });
});

test('a project session: its instructions and its own memory follow the Cowork prompt, in the start’s order', async (t) => {
  const env = await fixture(t, { project: 'Write reports in British English.', projectMemory: 'The quarterly report is due on Fridays.\n' });
  const started = await start(env, { cwd: env.docs, folders: [env.docs], projectId: 'proj-1' });
  const text = started.params.developerInstructions;
  const prompt = coworkInstructions({ outputsDir: started.storage.outputs, folders: [env.docs] });
  const order = [prompt, 'Project instructions:\nWrite reports in British English.', '<projectMemories>'].map((part) => text.indexOf(part));
  assert.deepEqual(order, [...order].sort((a, b) => a - b));
  assert.ok(order.every((index) => index >= 0) && order[0] === 0);
  const resumed = await resume(env);
  assert.equal(resumed.added.developerInstructions.indexOf('Project instructions:'), 0, 'main adds the project’s text and memory, not the prompt');
  assert.ok(bytes(resumed.params.developerInstructions).equals(bytes(text)), 'the same bytes as thread/start');
});

test('the folders are the session’s connected folders now: one added since the start is listed, nothing else moves', async (t) => {
  const env = await fixture(t, { memory: 'The user prefers short answers.\n' });
  const started = await start(env, { cwd: env.docs, folders: [env.docs] });
  env.config.sessionMetadata['thread-cowork'] = addSessionFolder(env.config.sessionMetadata['thread-cowork'], env.more);
  const resumed = await resume(env);
  const before = `Connected folders:\n- ${env.docs}`, after = `Connected folders:\n- ${env.docs}\n- ${env.more}`;
  assert.ok(started.params.developerInstructions.includes(before) && !started.params.developerInstructions.includes(env.more));
  assert.equal(resumed.params.developerInstructions, started.params.developerInstructions.replace(before, () => after));
  // A session that started with no folder and still has none: "No folder is connected to this task yet." both times.
  const bare = await fixture(t, { memory: 'The user prefers short answers.\n' });
  const none = await start(bare, { cwd: bare.docs, folders: [] });
  assert.ok(none.params.developerInstructions.includes('No folder is connected to this task yet.'));
  assert.equal((await resume(bare)).params.developerInstructions, none.params.developerInstructions);
});

test('a core without customization (Codex): the user’s own instructions come in the start’s order too', async (t) => {
  // Instructions added after the app's text (no custom system prompt of the user's: a project override only).
  const env = await fixture(t, { memory: 'The user prefers short answers.\n' });
  const appended = { enabled: true, global: '', projects: {} };
  const read = (cwd) => composeInstructions({ prefs: appended, cwd, fileText: 'Keep file names lowercase.', filePath: path.join(cwd, '.code-desktop', 'instructions.md') });
  // The same composition for start and resume (instructions-service reads it for the thread's folder both times).
  const replay = (method, params) => decorateCoreParams(method, params, { engine: CODEX, cwd: '/host-cwd', read });
  const startParams = { cwd: env.docs, developerInstructions: surfaceInstructions('cowork'), codeDesktop: { surface: 'cowork' } };
  takeSurface(startParams);
  await applyChatContext(env.config, 'thread/start', startParams, 'cowork', { dataDir: env.dataDir });
  const storage = await createCoworkStorage(env.dataDir);
  const connected = decorateCoworkStart(startParams, { storage, folders: [env.docs] }).folders;
  replay('thread/start', startParams);
  keepCoworkPrompt(startParams, { storage, folders: connected });
  env.config.sessionMetadata.codex = { surface: 'cowork', engine: 'local-core', cowork: { storage: storage.id, folders: connected } };
  const resumeParams = rendererResume('codex');
  await applyChatContext(env.config, 'thread/resume', resumeParams, null, { dataDir: env.dataDir });
  const state = decorateCoworkResume(resumeParams, { metadata: env.config.sessionMetadata, userData: env.dataDir, grants: sessionGrants });
  replay('thread/resume', resumeParams);
  keepCoworkResume(resumeParams, state);
  const prompt = coworkInstructions({ outputsDir: storage.outputs, folders: [env.docs] });
  assert.ok(startParams.developerInstructions.startsWith(prompt) && startParams.developerInstructions.endsWith('Keep file names lowercase.'));
  assert.ok(bytes(resumeParams.developerInstructions).equals(bytes(startParams.developerInstructions)));

  // The user's own system prompt is the whole prompt (it replaces the developer instructions): the Cowork prompt is put
  // back after it on a start (keepCoworkPrompt), and the same way on a resume — with memory, and with nothing else.
  for (const memory of ['The user prefers short answers.\n', null]) {
    const custom = await fixture(t, { memory });
    const prefs = { enabled: true, global: 'You are Ada. Answer in one paragraph.', projects: {} };
    for (const core of [CODEX, { engine: 'some-native-core', capabilities: {} }]) {
      const threadId = `thread-${core.engine}`;
      const started = await start(custom, { threadId, cwd: custom.docs, folders: [custom.docs], core, instructions: prefs });
      const resumed = await resume(custom, { threadId, core, instructions: prefs });
      const own = coworkInstructions({ outputsDir: started.storage.outputs, folders: [custom.docs] });
      assert.ok(started.params.developerInstructions.endsWith(own), `${core.engine}: the start keeps the Cowork prompt`);
      assert.ok(bytes(resumed.params.developerInstructions).equals(bytes(started.params.developerInstructions)), `${core.engine} memory ${memory ? 'on' : 'off'}`);
      assert.equal(resumed.params.baseInstructions, started.params.baseInstructions);
    }
  }
  // Codex with the user's instructions off and nothing else to add: no developer instructions, as before.
  const quiet = await fixture(t);
  await start(quiet, { cwd: quiet.docs, folders: [quiet.docs], core: CODEX });
  assert.ok(!Object.hasOwn((await resume(quiet, { core: CODEX })).params, 'developerInstructions'));
});

test('Code and Chat sessions, a Cowork VM session and an unknown thread: the resume is not touched', async (t) => {
  const env = await fixture(t, { memory: 'The user prefers short answers.\n' });
  const { storage } = await start(env, { cwd: env.docs, folders: [env.docs] });
  Object.assign(env.config.sessionMetadata, {
    'thread-code': { surface: 'code' }, 'thread-chat': { surface: 'chat' },
    'thread-vm': { surface: 'cowork', engine: 'vm', cowork: { storage: storage.id, folders: [env.docs] } },
    'thread-broken': { surface: 'cowork', engine: 'local-core', cowork: { storage: 'not-a-storage-id', folders: [] } },
  });
  for (const threadId of ['thread-code', 'thread-chat', 'thread-vm', 'thread-broken', 'thread-unknown']) {
    const params = rendererResume(threadId);
    await applyChatContext(env.config, 'thread/resume', params, null, { dataDir: env.dataDir });
    const before = clone(params), hint = params.codeDesktop;
    const state = decorateCoworkResume(params, { metadata: env.config.sessionMetadata, userData: env.dataDir, grants: sessionGrants });
    assert.equal(state, null, threadId);
    keepCoworkResume(params, state);
    assert.deepEqual(params, before, threadId);
    assert.equal(params.codeDesktop, hint);
    assert.deepEqual(Object.keys(params), Object.keys(before));
  }
  // A Chat resume still carries its memory by itself, as it always has.
  const chat = rendererResume('thread-chat');
  await applyChatContext(env.config, 'thread/resume', chat, null, { dataDir: env.dataDir });
  assert.ok(chat.developerInstructions.startsWith('Below is what you remember about the user'));
  // Nothing to resume, nothing to do.
  assert.equal(decorateCoworkResume(null, { metadata: env.config.sessionMetadata, userData: env.dataDir }), null);
  assert.equal(decorateCoworkResume({ threadId: 'thread-cowork' }, { metadata: env.config.sessionMetadata, userData: null }), null);
  assert.equal(keepCoworkResume(null, null), null);
});

test('main.cjs: a resume is decorated where a start is, and finished after the user’s instructions', () => {
  const at = (text) => { const index = MAIN.indexOf(text); assert.ok(index > 0, text); return index; };
  const decorate = 'const coworkResume = p.method === "thread/resume" ? require("./cowork-runtime/core-cowork.mjs").decorateCoworkResume(params, { metadata: config.sessionMetadata, userData: app.getPath("userData"), grants: require("./cowork-runtime/folder-policy.mjs").sessionGrants }) : null;';
  const keep = 'if (coworkResume) require("./cowork-runtime/core-cowork.mjs").keepCoworkResume(params, coworkResume);';
  assert.equal(MAIN.split(decorate).length, 2, 'once');
  assert.equal(MAIN.split(keep).length, 2, 'once');
  // After the project and context text were added, where a start gets its Cowork decoration, before the prompt budget.
  assert.ok(at('applyChatContext(config, p.method, params, requestedSurface') < at(decorate));
  assert.ok(at('} else if (coworkCore) cowork.decorateCoworkTurn(params,') < at(decorate));
  assert.ok(at(decorate) < at('const coworkBudget = require("./cowork-runtime/prompt-budget.mjs").applyCoworkPromptBudget(p.method, params,'));
  // After the user's instructions and a start's keepCoworkPrompt; before the request goes out.
  assert.ok(at('        instructionsService.decorate(p.method, params);') < at(keep));
  assert.ok(at('if (coworkStart) require("./cowork-runtime/core-cowork.mjs").keepCoworkPrompt(params, { storage: coworkStart, folders: coworkStart.folders });') < at(keep));
  assert.ok(at(keep) < at('result = await requester.request(p.method, params, 120000, expectedConnection ?? undefined);'));
});
