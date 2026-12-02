// Moving a session to another core (multi-core sidebar: drag a row onto a core). The main-process half: a running core's
// thread/read turns as an ImportedSession (electron/chat-import/thread-session.mjs), and electron/chat-import/index.cjs
// capture → import {capture} over the real converters and import strategies against fake cores. Synthetic sessions only.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { CORE_SOURCES, coreSource, itemsOfTurns, movedTurns, sessionFromThread } from '../electron/chat-import/thread-session.mjs';
import * as convert from '../electron/chat-import/convert.mjs';

const require = createRequire(import.meta.url);
const { createChatImport } = require('../electron/chat-import/index.cjs');

const user = (id, value) => ({ type: 'userMessage', id, content: [{ type: 'text', text: value, text_elements: [] }] });
const agent = (id, value) => ({ type: 'agentMessage', id, text: value, phase: null });
const thread = (id, turns, extra = {}) => ({ id, name: 'Fix the build', preview: 'Why does the build fail?', cwd: '/work/app', createdAt: 1764200000, updatedAt: 1764203600,
  cliVersion: '0.166.0', modelProvider: 'openai', turns, ...extra });

test('every core maps to its chat-import source; an unknown core keeps its id', () => {
  assert.equal(coreSource('codex'), 'codex');
  assert.equal(coreSource('deepseek'), 'dsh');
  for (const core of ['gemini', 'kimi', 'qwen', 'opencode', 'mimo', 'minimax', 'zcode']) assert.equal(CORE_SOURCES[core], core);
  assert.equal(coreSource('someagent'), 'someagent');
  assert.equal(coreSource(''), '');
});

test('Codex thread items become the neutral items: messages, reasoning, every tool with its result, compaction', () => {
  const items = itemsOfTurns([
    { id: 't0', items: [
      { type: 'userMessage', id: 'u0', content: [{ type: 'text', text: 'Why does the build fail?' }, { type: 'localImage', path: '/tmp/shot.png' }, { type: 'mention', name: 'app.js', path: '/work/app/app.js' }] },
      { type: 'reasoning', id: 'r0', summary: ['Looking at the log'], content: [] },
      { type: 'commandExecution', id: 'c0', command: 'npm run build', cwd: '/work/app', status: 'failed', aggregatedOutput: 'Error: missing dep', exitCode: 1 },
      { type: 'fileChange', id: 'f0', status: 'completed', changes: [{ path: '/work/app/package.json', kind: { type: 'update', move_path: null }, diff: '@@ -1,1 +1,1 @@\n-a\n+b\n' }] },
      { type: 'mcpToolCall', id: 'm0', server: 'docs', tool: 'search', status: 'completed', arguments: { q: 'dep' }, result: { content: [{ type: 'text', text: 'found' }] }, error: null },
      { type: 'webSearch', id: 'w0', query: 'npm missing dep', action: { type: 'search', query: 'npm missing dep' } },
      { type: 'dynamicToolCall', id: 'd0', tool: 'Workflow', arguments: { name: 'x' }, contentItems: [{ type: 'inputText', text: 'ran' }], success: true, status: 'completed' },
      agent('a0', 'Fixed: the dependency was missing.'),
      { type: 'enteredReviewMode', id: 'x0', review: 'r' },
    ] },
    { id: 't1', items: [{ type: 'contextCompaction', id: 'k0', codeDesktop: { summary: 'Earlier: fixed the build.' } }, user('u1', 'Thanks'), { type: 'plan', id: 'p1', text: '1. ship' }] },
  ]);
  assert.deepEqual(items.map((item) => item.seq), items.map((_, index) => index), 'numbered in order');
  assert.deepEqual(items.map((item) => item.kind), ['user', 'reasoning', 'tool_call', 'tool_result', 'tool_call', 'tool_result', 'tool_call', 'tool_result', 'tool_call', 'tool_result',
    'tool_call', 'tool_result', 'assistant', 'compaction', 'user', 'assistant']);
  assert.deepEqual(items[0].parts, [{ text: 'Why does the build fail?' }, { image: { mime: null, path: '/tmp/shot.png' } }, { text: '[mention: /work/app/app.js]' }]);
  assert.deepEqual(items[2].tool, { callId: 'move-c0', name: 'shell', rawArgs: 'npm run build', args: { command: 'npm run build', cwd: '/work/app' }, category: 'shell' });
  assert.deepEqual(items[3].result, { callId: 'move-c0', text: 'Error: missing dep', isError: true, exitCode: 1 });
  assert.equal(items[4].tool.category, 'edit');
  assert.equal(items[4].tool.args.changes[0].path, '/work/app/package.json');
  assert.deepEqual(items[6].tool.mcp, { server: 'docs', tool: 'search' });
  assert.equal(items[7].result.text, 'found');
  assert.deepEqual(items[8].tool.args, { query: 'npm missing dep' });
  assert.equal(items[11].result.text, 'ran');
  assert.deepEqual(items[13].compaction, { summary: 'Earlier: fixed the build.' });
  assert.deepEqual(items[15].parts, [{ text: '1. ship' }]);
});

test('a tool still running has its call and no result; empty items are left out', () => {
  const items = itemsOfTurns([{ id: 't', items: [{ type: 'commandExecution', id: 'c', command: 'sleep 9', status: 'inProgress', aggregatedOutput: '' }, agent('a', '  '), user('u', ''), { type: 'fileChange', id: 'f', changes: [] }] }]);
  assert.deepEqual(items.map((item) => item.kind), ['tool_call']);
});

test('the moved session keeps the display prefix of an earlier import, once', () => {
  const prefix = [{ id: 'p0', items: [user('pu', 'Old question'), agent('pa', 'Old answer')] }];
  const own = [{ id: 't0', items: [user('u0', 'New question')] }];
  assert.deepEqual(movedTurns(own, prefix).map((turn) => turn.id), ['p0', 't0']);
  assert.deepEqual(movedTurns(own, null).map((turn) => turn.id), ['t0']);
  // A core that already answers with the imported history itself: not twice.
  const shown = [{ id: 't0', items: [user('u0', 'Old question')] }];
  assert.deepEqual(movedTurns(shown, prefix).map((turn) => turn.id), ['t0']);
});

test('sessionFromThread: the summary names the source core, the thread id, title, folder and times', () => {
  const session = sessionFromThread(thread('cx-1', [{ id: 't0', items: [user('u0', 'Why does the build fail?'), agent('a0', 'A missing dependency.')] }]), { core: 'codex' });
  assert.equal(session.key, 'codex:cx-1');
  assert.deepEqual([session.source, session.sourceId, session.title, session.cwd, session.messageCount], ['codex', 'cx-1', 'Fix the build', '/work/app', 2]);
  assert.equal(session.createdAt, 1764200000000);
  assert.equal(session.firstPrompt, 'Why does the build fail?');
  assert.equal(sessionFromThread(thread('ds-1', []), { core: 'deepseek' }).source, 'dsh');
  assert.throws(() => sessionFromThread({ turns: [] }, { core: 'codex' }), /couldn’t be read/);
  assert.throws(() => sessionFromThread(thread('x', []), { core: '' }), /unknown/);
  // Through the real converters: the history a target core gets as its own messages, and the handoff transcript.
  const seed = convert.toDshSeed(session).messages;
  assert.deepEqual(seed.map((message) => [message.role, message.text]), [['user', 'Why does the build fail?'], ['assistant', 'A missing dependency.']]);
  assert.match(convert.toTranscriptText(session).text, /^Conversation imported from Codex\nTitle: Fix the build/);
});

// ---------------------------------------------------------------- desktop:call "chat-import" capture / import {capture}

function harness({ threads = {}, prefixes = {}, metadata = {} } = {}) {
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'core-move-'));
  const config = { threadIds: Object.keys(threads), threadMetadata: {}, sessionMetadata: { ...metadata } };
  for (const [threadId, turns] of Object.entries(prefixes)) {
    fs.mkdirSync(path.join(userDataDir, 'imports'), { recursive: true });
    fs.writeFileSync(path.join(userDataDir, 'imports', `${threadId}.json`), JSON.stringify({ version: 1, threadId, turns }));
  }
  const cores = {
    codex: { id: 'codex', capabilities: {} },
    deepseek: { id: 'deepseek', capabilities: { threadImport: true, customization: true } },
    minimax: { id: 'minimax', capabilities: {} },
  };
  const state = { core: 'codex', reads: [], imports: [], starts: [], saved: 0 };
  let started = 0;
  const chat = createChatImport({
    home: '/home', env: {}, userDataDir, getConfig: () => config, save: () => { state.saved++; }, defaultCwd: () => '/fallback',
    getCore: async () => ({ ...cores[state.core], owner: `conn-${state.core}`, contextWindow: 128000 }),
    rpc: async (method, params, owner, options) => {
      if (method === 'thread/start') { state.starts.push([owner, params, options ?? null]); const id = `${state.core}-new-${++started}`; config.threadIds.unshift(id); return { thread: { id } }; }
      if (method === 'thread/name/set') return {};
      throw new Error(`unexpected rpc ${method}`);
    },
    request: async (method, params, owner) => {
      state.reads.push([method, params, owner]);
      const found = threads[params.threadId];
      if (!found) throw new Error('no such thread');
      if (method === 'thread/read') return { thread: params.includeTurns ? found : { ...found, turns: [] } };
      // A paginated thread (Codex 0.155+): two turns a page, the second turn served without its items.
      if (method === 'thread/turns/list') {
        const from = params.cursor ? Number(params.cursor) : 0;
        const data = found.turns.slice(from, from + 2).map((turn, index) => (from + index === 1 ? { ...turn, items: [], itemsView: 'summary' } : { ...turn, itemsView: 'full' }));
        return { data, nextCursor: from + 2 < found.turns.length ? String(from + 2) : null };
      }
      if (method === 'thread/items/list') {
        const turn = found.turns.find((entry) => entry.id === params.turnId);
        const from = params.cursor ? Number(params.cursor) : 0;
        return { data: turn.items.slice(from, from + 1).map((item) => ({ turnId: turn.id, item })), nextCursor: from + 1 < turn.items.length ? String(from + 1) : null };
      }
      throw new Error(`unexpected request ${method}`);
    },
    importThread: async (params, owner) => { state.imports.push([params, owner]); const id = `${state.core}-imported-${++started}`; config.threadIds.unshift(id); return { thread: { id } }; },
    loadModules: async () => ({ catalog: { listSources: async () => [], listSessions: async () => [], readSession: async () => { throw new Error('not used'); } },
      convert, targets: await import('../electron/chat-import/targets.mjs') }),
  });
  return { chat, config, state, userDataDir, cleanup: () => fs.rmSync(userDataDir, { recursive: true, force: true }) };
}

const codexThread = thread('cx-1', [
  { id: 't0', items: [user('u0', 'Why does the build fail?'), { type: 'commandExecution', id: 'c0', command: 'npm run build', status: 'completed', aggregatedOutput: 'ok', exitCode: 0 }, agent('a0', 'It builds now.')] },
  { id: 't1', items: [user('u1', 'Thanks'), agent('a1', 'Any time.')] },
]);

test('capture on the running core, then import {capture} on the target core: a native session holding the history', async () => {
  const h = harness({ threads: { 'cx-1': codexThread } });
  try {
    const captured = await h.chat.call({ op: 'capture', threadId: 'cx-1' });
    assert.match(captured.captureId, /^capture-[0-9a-f-]{36}$/);
    assert.deepEqual({ ...captured, captureId: null }, { captureId: null, core: 'codex', title: 'Fix the build', turns: 2 });
    assert.deepEqual(h.state.reads, [['thread/read', { threadId: 'cx-1', includeTurns: false }, 'conn-codex'], ['thread/read', { threadId: 'cx-1', includeTurns: true }, 'conn-codex']],
      'read on the core that owns it: a thread without historyMode (legacy, a bridge) with its turns');
    // Still on Codex: the page has to switch first.
    const early = await h.chat.call({ op: 'import', capture: captured.captureId, target: 'deepseek', jobId: 'job-12345678' });
    assert.deepEqual(early, { code: 'needs-core-switch', target: 'deepseek', core: 'codex', message: 'Switch to deepseek before importing.' });
    h.state.core = 'deepseek';
    const result = await h.chat.call({ op: 'import', capture: captured.captureId, target: 'deepseek', jobId: 'job-12345678' });
    assert.equal(result.strategy, 'native');
    assert.equal(result.threadId, 'deepseek-imported-1');
    const [[params, owner]] = h.state.imports;
    assert.equal(owner, 'conn-deepseek');
    assert.equal(params.title, 'Fix the build');
    assert.deepEqual(params.importedFrom, { source: 'codex', sourceId: 'cx-1', title: 'Fix the build', sourcePath: '' });
    assert.deepEqual(params.messages.map((message) => message.role), ['user', 'assistant', 'user', 'assistant']);
    assert.match(params.messages[1].text, /\[Tool: shell\]\nnpm run build\n\[Result\]\nok\n\nIt builds now\./);
    const record = h.config.sessionMetadata['deepseek-imported-1'].importedFrom;
    assert.deepEqual({ ...record, importedAt: 0 }, { source: 'codex', sourceId: 'cx-1', title: 'Fix the build', importedAt: 0, strategy: 'native', fromCore: 'codex' });
    // The same job asked again (a reloaded page) gets the same answer, not a second session.
    assert.deepEqual(await h.chat.call({ op: 'import', capture: captured.captureId, target: 'deepseek', jobId: 'job-12345678' }), result);
    assert.equal(h.state.imports.length, 1);
    // The capture is used up: a new import of it is refused.
    await assert.rejects(h.chat.call({ op: 'import', capture: captured.captureId, target: 'deepseek', jobId: 'job-99999999' }), /no longer ready to move/);
    // The original is left as it was.
    assert.ok(h.config.threadIds.includes('cx-1'));
    assert.equal(h.config.sessionMetadata['cx-1'], undefined);
  } finally { h.cleanup(); }
});

test('a core without a native import gets the conversation as a handoff with its display prefix', async () => {
  const h = harness({ threads: { 'cx-1': codexThread } });
  try {
    const { captureId } = await h.chat.call({ op: 'capture', threadId: 'cx-1' });
    h.state.core = 'minimax';
    const result = await h.chat.call({ op: 'import', capture: captureId, target: 'minimax' });
    assert.equal(result.strategy, 'handoff');
    const [[, params, options]] = h.state.starts;
    assert.equal(params.cwd, '/fallback', 'the session’s own folder is gone here');
    assert.match(options.appendInstructions, /imported from Codex \("Fix the build"\)/);
    const prefix = JSON.parse(fs.readFileSync(path.join(h.userDataDir, 'imports', `${result.threadId}.json`), 'utf8'));
    assert.equal(prefix.importedFrom.fromCore, 'codex');
    assert.deepEqual(prefix.turns.map((turn) => turn.items[0].content[0].text), ['Why does the build fail?', 'Thanks']);
  } finally { h.cleanup(); }
});

test('a session that was itself imported carries its earlier history along', async () => {
  const prefix = [{ id: 'p0', status: 'completed', items: [user('pu', 'Started on Gemini'), agent('pa', 'Sure.')] }];
  const h = harness({ threads: { 'cx-1': codexThread }, prefixes: { 'cx-1': prefix },
    metadata: { 'cx-1': { importedFrom: { source: 'gemini', sourceId: 'g-1', title: 'x', importedAt: 1, strategy: 'handoff' } } } });
  try {
    const captured = await h.chat.call({ op: 'capture', threadId: 'cx-1' });
    assert.equal(captured.turns, 3);
    h.state.core = 'deepseek';
    await h.chat.call({ op: 'import', capture: captured.captureId, target: 'deepseek' });
    assert.deepEqual(h.state.imports[0][0].messages.map((message) => message.text.split('\n')[0]), ['Started on Gemini', 'Sure.', 'Why does the build fail?', '[Tool: shell]', 'Thanks', 'Any time.']);
  } finally { h.cleanup(); }
});

test('capture refuses what is not a session of this app, an empty one; import refuses the same core and a bad capture id', async () => {
  const h = harness({ threads: { 'cx-1': codexThread, 'cx-empty': thread('cx-empty', []) } });
  try {
    await assert.rejects(h.chat.call({ op: 'capture', threadId: 'not-ours' }), /Unknown session/);
    await assert.rejects(h.chat.call({ op: 'capture', threadId: '../x' }), /Unknown session/);
    await assert.rejects(h.chat.call({ op: 'capture', threadId: 'cx-empty' }), /no messages to move/);
    const { captureId } = await h.chat.call({ op: 'capture', threadId: 'cx-1' });
    await assert.rejects(h.chat.call({ op: 'import', capture: captureId }), /already on this core/);
    await assert.rejects(h.chat.call({ op: 'import', capture: 'nope' }), /no longer ready to move/);
  } finally { h.cleanup(); }
});

test('a paginated Codex thread is read page by page, a turn served without items through thread/items/list', async () => {
  const paged = thread('cx-p', [
    { id: 't0', items: [user('u0', 'First'), agent('a0', 'One')] },
    { id: 't1', items: [user('u1', 'Second'), agent('a1', 'Two'), agent('a1b', 'Two, more')] },
    { id: 't2', items: [user('u2', 'Third'), agent('a2', 'Three')] },
  ], { historyMode: 'paginated' });
  const h = harness({ threads: { 'cx-p': paged } });
  try {
    const captured = await h.chat.call({ op: 'capture', threadId: 'cx-p' });
    assert.equal(captured.turns, 3);
    assert.deepEqual(h.state.reads.map(([method, params]) => `${method}${params.cursor ? `@${params.cursor}` : ''}${params.turnId ? `#${params.turnId}` : ''}`),
      ['thread/read', 'thread/turns/list', 'thread/turns/list@2', 'thread/items/list#t1', 'thread/items/list@1#t1', 'thread/items/list@2#t1']);
    assert.ok(h.state.reads.every(([method, params]) => method !== 'thread/read' || params.includeTurns === false), 'never the deprecated full read');
    h.state.core = 'deepseek';
    await h.chat.call({ op: 'import', capture: captured.captureId, target: 'deepseek' });
    assert.deepEqual(h.state.imports[0][0].messages.map((message) => message.text), ['First', 'One', 'Second', 'Two\n\nTwo, more', 'Third', 'Three']);
  } finally { h.cleanup(); }
});
