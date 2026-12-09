// chat-cowork-bugcheck-20261206 #9 / #10 / #12 / #28 / #43: a Chat version (Retry / Edit, electron/chat-branches.mjs
// create-variant) is the same conversation — it keeps the parent's project, incognito mark, Memory switch, Web search /
// Research switches, tool selection and the artifacts made before the fork point; turn orders come from
// thread/turns/list (no deprecated thread/read includeTurns on Codex); a group whose root is gone is cleaned up; a switch
// changed mid-conversation reaches the next turn/start as a hidden reminder. Fake cores only; nothing listens or spawns.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createChatBranches } from '../electron/chat-branches.mjs';
import { createChatArtifactStore } from '../electron/chat-artifact-store.mjs';
import { incognitoLeftovers } from '../electron/chat-incognito-model.mjs';
import { applyChatContext, resetSwitchReminders, RESEARCH_OFF_REMINDER, WEB_SEARCH_OFF_REMINDER } from '../electron/chat-context.mjs';
import { RESEARCH_INSTRUCTIONS } from '../electron/chat-tools-store.mjs';
import { surfaceSessions } from '../electron/surface-policy.mjs';
import { hiddenChatVersion } from '../electron/chat-branches-model.mjs';

function harness({ pager = true, root = {} } = {}) {
  const config = { threadIds: ['r'], archivedThreadIds: [], threadMetadata: { r: { name: 'Trip' } },
    sessionMetadata: { r: { surface: 'chat', ...root } }, chatMemory: { enabled: true, threads: { r: false } },
    chatTools: { defaults: {}, threads: { r: { enabled_web_search: false, compass_mode: 'advanced' } } }, threadTools: { r: { disabled: ['web_search'] } } };
  const turns = { r: [{ id: 't0', startedAt: 100 }, { id: 't1', startedAt: 200 }, { id: 't2', startedAt: 300 }] };
  const calls = [], live = [], deleted = [];
  let n = 0;
  const fork = async (payload) => {
    const id = `v${++n}`, source = turns[payload.threadId];
    turns[id] = source.slice(0, source.findIndex((turn) => turn.id === payload.lastTurnId) + 1).map((turn) => ({ ...turn, id: `${id}-${turn.id}` }));
    config.threadIds = [id, ...config.threadIds];
    config.sessionMetadata[id] = { surface: config.sessionMetadata[payload.threadId].surface, additionalFolders: [], forkedFrom: payload.threadId };
    return { thread: { id } };
  };
  const request = async (method, params) => {
    calls.push([method, params]);
    if (method === 'thread/turns/list' && pager) return { data: [...(turns[params.threadId] ?? [])].reverse(), nextCursor: null };
    if (method === 'thread/turns/list') { const error = new Error('thread/turns/list is not supported yet'); error.code = -32601; throw error; }
    if (method === 'thread/read') return { thread: { id: params.threadId, turns: turns[params.threadId] ?? [] } };
    throw new Error(`unexpected ${method}`);
  };
  const deleteThread = async (id) => { deleted.push(id); config.threadIds = config.threadIds.filter((known) => known !== id); delete config.sessionMetadata[id]; };
  return { config, turns, calls, live, deleted, request, fork, deleteThread };
}

test('#10 / #43: a Retry keeps the project, incognito (live), the Memory switch, the chat switches and the tool selection', async () => {
  const h = harness({ root: { projectId: 'p1', incognito: true } });
  const service = createChatBranches({ getConfig: () => h.config, save: () => {}, fork: h.fork, request: h.request, noteLive: (id) => h.live.push(id) });
  const { thread } = await service.run({ operation: 'create-variant', threadId: 'r', turnId: 't2', permission: 'default' });
  assert.deepEqual(h.config.sessionMetadata.v1, { surface: 'chat', additionalFolders: [], projectId: 'p1', incognito: true, chatBranchOf: 'r' });
  assert.deepEqual(h.live, ['v1'], 'the chat history service deletes it like the incognito root');
  assert.equal(h.config.chatMemory.threads.v1, false);
  assert.deepEqual(h.config.chatTools.threads.v1, { enabled_web_search: false, compass_mode: 'advanced' });
  assert.deepEqual(h.config.threadTools.v1, { disabled: ['web_search'] });
  assert.notEqual(h.config.threadTools.v1, h.config.threadTools.r, 'a copy, not the parent’s object');
  assert.equal(thread.id, 'v1');
  // A plain chat's version: nothing to inherit, nothing noted live.
  const plain = harness();
  plain.config.chatMemory = { enabled: true, threads: {} }; plain.config.chatTools = { defaults: {}, threads: {} }; plain.config.threadTools = {};
  const other = createChatBranches({ getConfig: () => plain.config, save: () => {}, fork: plain.fork, request: plain.request, noteLive: (id) => plain.live.push(id) });
  await other.run({ operation: 'create-variant', threadId: 'r', turnId: 't1', permission: 'default' });
  assert.deepEqual(plain.config.sessionMetadata.v1, { surface: 'chat', additionalFolders: [], chatBranchOf: 'r' });
  assert.deepEqual(plain.live, []);
  assert.deepEqual(plain.config.chatMemory.threads, {});
  assert.deepEqual(plain.config.threadTools, {});
});

test('#12: turn orders come from thread/turns/list; a core without it is read with thread/read includeTurns', async () => {
  const h = harness();
  const service = createChatBranches({ getConfig: () => h.config, save: () => {}, fork: h.fork, request: h.request });
  await service.run({ operation: 'create-variant', threadId: 'r', turnId: 't2', permission: 'default' });
  const listed = await service.run({ operation: 'list', threadId: 'v1' });
  assert.deepEqual(listed.turnIds, ['v1-t0', 'v1-t1']);
  assert.ok(!h.calls.some(([method, params]) => method === 'thread/read' && params.includeTurns === true));
  const bridge = harness({ pager: false });
  const legacy = createChatBranches({ getConfig: () => bridge.config, save: () => {}, fork: bridge.fork, request: bridge.request });
  await legacy.run({ operation: 'create-variant', threadId: 'r', turnId: 't2', permission: 'default' });
  assert.deepEqual(bridge.calls.map(([method]) => method), ['thread/turns/list', 'thread/read']);
  assert.equal(bridge.config.chatBranches.r.members[1].anchor, 2);
});

test('#9: a version gets the artifact versions made before its fork point, its turns renamed; the library lists the shown version only', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'chat-version-artifacts-'));
  try {
    const h = harness();
    const store = createChatArtifactStore({ dataDir: dir, visible: (id) => !hiddenChatVersion(id, h.config.sessionMetadata) });
    await store.apply('r', { command: 'create', id: 'notes', title: 'Notes', type: 'text/markdown', content: 'alpha' }, { turnId: 't0' });
    await store.apply('r', { command: 'update', id: 'notes', old_str: 'alpha', new_str: 'beta' }, { turnId: 't1' });
    await store.apply('r', { command: 'create', id: 'late', title: 'Late', type: 'text/plain', content: 'made in t2' }, { turnId: 't2' });
    await store.apply('r', { command: 'update', id: 'notes', old_str: 'beta', new_str: 'gamma' }, { turnId: 't2' });
    const service = createChatBranches({ getConfig: () => h.config, save: () => {}, fork: h.fork, request: h.request, artifacts: () => store });
    // Retry the reply of t2: the version holds t0 and t1, so "notes" v1 + v2 and no "late".
    await service.run({ operation: 'create-variant', threadId: 'r', turnId: 't2', permission: 'default' });
    const rows = await store.list('v1');
    assert.deepEqual(rows.map((row) => [row.id, row.version]), [['notes', 2]]);
    assert.equal((await store.read('v1', 'notes')).content, 'beta');
    assert.equal((await store.read('v1', 'notes', 1)).content, 'alpha');
    // The retried reply edits what its history shows; the parent keeps its own versions.
    await store.apply('v1', { command: 'update', id: 'notes', old_str: 'beta', new_str: 'delta' }, { turnId: 'v1-t2' });
    assert.equal((await store.read('v1', 'notes')).version, 3);
    assert.equal((await store.read('r', 'notes')).content, 'gamma');
    // A version of the version (Retry of v1's t1) keeps notes v1 only: its rows' turns were moved to v1's own turns.
    await service.run({ operation: 'create-variant', threadId: 'v1', turnId: 'v1-t1', permission: 'default' });
    assert.deepEqual((await store.list('v2')).map((row) => [row.id, row.version]), [['notes', 1]]);
    // Retrying the first reply (no turn before it) inherits nothing.
    const first = harness();
    const firstStore = createChatArtifactStore({ dataDir: path.join(dir, 'first') });
    await firstStore.apply('r', { command: 'create', id: 'a', title: 'A', type: 'text/plain', content: 'x' }, { turnId: 't0' });
    const firstService = createChatBranches({ getConfig: () => first.config, save: () => {}, fork: first.fork, request: async (method, params) => method === 'thread/revert' ? {} : first.request(method, params), artifacts: () => firstStore });
    await firstService.run({ operation: 'create-variant', threadId: 'r', turnId: 't0', permission: 'default' });
    assert.deepEqual(await firstStore.list('v1'), []);
    // Rows written before turns were recorded: kept when older than the retried turn's start.
    const legacy = harness();
    let clock = 250_000;
    const legacyStore = createChatArtifactStore({ dataDir: path.join(dir, 'legacy'), now: () => clock });
    await legacyStore.apply('r', { command: 'create', id: 'old', title: 'Old', type: 'text/plain', content: 'one' });
    clock = 350_000;
    await legacyStore.apply('r', { command: 'rewrite', id: 'old', content: 'two' });
    const legacyService = createChatBranches({ getConfig: () => legacy.config, save: () => {}, fork: legacy.fork, request: legacy.request, artifacts: () => legacyStore });
    await legacyService.run({ operation: 'create-variant', threadId: 'r', turnId: 't2', permission: 'default' }); // t2 started at 300 s
    assert.deepEqual((await legacyStore.list('v1')).map((row) => [row.id, row.version]), [['old', 1]]);
    // The library (listAll) lists the shown version's artifacts only (main.cjs: visible = not a hidden Chat version).
    assert.deepEqual([...new Set((await store.listAll()).map((row) => row.threadId))], ['v2']);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('#43: a group whose root is gone is dissolved without deleting anything; incognito versions are swept by their own mark', async () => {
  const h = harness({ root: { incognito: true } });
  const service = createChatBranches({ getConfig: () => h.config, save: () => {}, fork: h.fork, request: h.request, deleteThread: h.deleteThread });
  await service.run({ operation: 'create-variant', threadId: 'r', turnId: 't2', permission: 'default' });
  // The window opened v1: the renderer deletes the incognito root it left (incognitoLeft), then the cascade prunes.
  await h.deleteThread('r');
  const pruned = await service.run({ operation: 'prune' });
  assert.deepEqual(pruned.removed, []);
  assert.deepEqual(h.config.chatBranches, {});
  assert.deepEqual(h.config.sessionMetadata.v1, { surface: 'chat', additionalFolders: [], incognito: true });
  assert.deepEqual(incognitoLeftovers(h.config, new Set(['v1'])), [], 'live this run');
  assert.deepEqual(incognitoLeftovers(h.config), ['v1'], 'the next launch deletes it');
  // An unmarked version whose root is gone (a version left by an incognito chat before this fix, or a plain chat whose
  // root was removed from the sidebar): never deleted for lack of a mark — the group dissolves and it is a chat again.
  const old = harness();
  const oldService = createChatBranches({ getConfig: () => old.config, save: () => {}, fork: old.fork, request: old.request, deleteThread: old.deleteThread });
  await oldService.run({ operation: 'create-variant', threadId: 'r', turnId: 't2', permission: 'default' });
  old.config.threadIds = old.config.threadIds.filter((id) => id !== 'r');
  assert.deepEqual(incognitoLeftovers(old.config), []);
  assert.deepEqual((await oldService.run({ operation: 'prune' })).removed, []);
  assert.deepEqual(old.deleted, []);
  assert.deepEqual(old.config.chatBranches, {});
  assert.deepEqual(surfaceSessions(old.config.threadIds.map((id) => ({ id })), 'chat', old.config.sessionMetadata).map((s) => s.id), ['v1']);
  // A plain conversation whose root is shown and kept is never touched.
  const kept = harness();
  const keptService = createChatBranches({ getConfig: () => kept.config, save: () => {}, fork: kept.fork, request: kept.request, deleteThread: kept.deleteThread });
  await keptService.run({ operation: 'create-variant', threadId: 'r', turnId: 't2', permission: 'default' });
  assert.deepEqual((await keptService.run({ operation: 'prune' })).removed, []);
  assert.deepEqual(incognitoLeftovers(kept.config), []);
});

test('#28: a Research / Web search switch changed since the thread was resumed reaches its next turn/start as a hidden reminder', async () => {
  resetSwitchReminders();
  const config = { sessionMetadata: { c: { surface: 'chat' }, k: { surface: 'code' } }, chatTools: { defaults: {}, threads: { c: { enabled_web_search: true } } } };
  const turn = (threadId) => ({ threadId, input: [{ type: 'text', text: 'hi', text_elements: [] }] });
  await applyChatContext(config, 'thread/resume', { threadId: 'c' }, null, { contributors: [] });
  const same = turn('c');
  await applyChatContext(config, 'turn/start', same, null, { contributors: [] });
  assert.equal(same.input.length, 1, 'nothing changed');
  config.chatTools.threads.c = { enabled_web_search: true, compass_mode: 'advanced' };
  const research = turn('c');
  await applyChatContext(config, 'turn/start', research, null, { contributors: [] });
  assert.equal(research.input.length, 2);
  assert.equal(research.input[1].text, `<system-reminder>\n${RESEARCH_INSTRUCTIONS}\n</system-reminder>`);
  const again = turn('c');
  await applyChatContext(config, 'turn/start', again, null, { contributors: [] });
  assert.equal(again.input.length, 1, 'said once');
  config.chatTools.threads.c = { enabled_web_search: false, compass_mode: null };
  const off = turn('c');
  await applyChatContext(config, 'turn/start', off, null, { contributors: [] });
  assert.equal(off.input[1].text, `<system-reminder>\n${RESEARCH_OFF_REMINDER}\n\n${WEB_SEARCH_OFF_REMINDER}\n</system-reminder>`);
  // A thread first seen at its turn/start (just started) only records; a Code session is never touched.
  const fresh = { sessionMetadata: { n: { surface: 'chat' } }, chatTools: { defaults: {}, threads: { n: { compass_mode: 'advanced' } } } };
  const first = turn('n');
  await applyChatContext(fresh, 'turn/start', first, null, { contributors: [] });
  assert.equal(first.input.length, 1);
  const code = turn('k');
  await applyChatContext(config, 'turn/start', code, null, { contributors: [] });
  assert.equal(code.input.length, 1);
});

test('host wiring: main.cjs gives the versions service the artifact store and the live incognito note; the tool records its turn', () => {
  const main = fs.readFileSync(path.resolve(import.meta.dirname, '../electron/main.cjs'), 'utf8');
  assert.match(main, /artifacts: \(\) => chatArtifacts, noteLive: \(threadId\) => chatHistory\.noteLive\(threadId\)/);
  assert.match(main, /chatArtifacts\.apply\(session\.id, args, \{ turnId: liveWork\.turnOf\(session\.id\) \}\)/);
  assert.match(main, /createChatArtifactStore\(\{ dataDir: app\.getPath\('userData'\), visible: \(id\) => !hiddenChatVersion\(id, config\.sessionMetadata\) \}\)/);
});
