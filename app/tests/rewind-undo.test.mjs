// Undo rewind and the Code rewind in main (electron/rewind-undo.cjs, electron/rewind-actions.cjs) over a fake core
// client: the held conversation cut, the filtered reads, the cut sent before the next message, Undo rewind, the
// per-core choices (Code only on a core with rewindCodeOnly, an atomic code + conversation revert on rewindFiles), the
// refusals (new files, side chats) and the partial results. No Electron, no real core.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { createRewindUndo, installRewindUndo, filterResult } = require('../electron/rewind-undo.cjs');
const { createRewindActions } = require('../electron/rewind-actions.cjs');

const EXPECTED = { connectionId: 'c1', connectionEpoch: 1 };
const turn = (id, status = 'completed') => ({ id, status, items: [] });

// A core: thread/turns/list (newest first, paged by 2), thread/read, thread/items/list, thread/revert (cuts its turns),
// codeDesktop/thread/restoreFiles (scripted), backgroundTerminals (scripted), turn/start (adds a turn).
function fakeCore({ turns = ['t1', 't2', 't3'], capabilities = {}, restore = null, background = [], revertError = null } = {}) {
  const calls = [];
  class Client {
    constructor() {
      this.serverInfo = { capabilities };
      this.connection = { approvalConnectionId: 'c1', approvalConnectionEpoch: 1, closed: false };
      this.turns = turns.map((id) => turn(id));
      this.listeners = [];
    }
    on(name, fn) { if (name === 'event') this.listeners.push(fn); }
    emit(name, event) { for (const fn of this.listeners) fn(event); return true; }
    async request(method, params) {
      calls.push([method, structuredClone(params)]);
      switch (method) {
        case 'thread/read': return { thread: { id: params.threadId, historyMode: 'paginated', ...(params.includeTurns ? { turns: this.turns } : {}) } };
        case 'thread/resume': return { thread: { id: params.threadId, turns: this.turns }, initialTurnsPage: { data: [...this.turns].reverse(), nextCursor: null } };
        case 'thread/turns/list': {
          const all = [...this.turns].reverse(), start = params.cursor ? Number(params.cursor) : 0;
          const data = all.slice(start, start + 2);
          return { data, nextCursor: start + 2 < all.length ? String(start + 2) : null };
        }
        case 'thread/items/list': return { data: this.turns.map((one) => ({ turnId: one.id, item: { id: `${one.id}-i` } })) };
        case 'thread/revert': {
          if (revertError) throw revertError;
          const index = this.turns.findIndex((one) => one.id === params.beforeTurnId);
          if (index < 0) throw Object.assign(new Error('Unknown beforeTurnId.'), { code: -32602 });
          this.turns = this.turns.slice(0, index);
          return { thread: { id: params.threadId } };
        }
        case 'codeDesktop/thread/restoreFiles': {
          if (!restore) throw Object.assign(new Error('Method not found'), { code: -32601 });
          return restore(params);
        }
        case 'thread/backgroundTerminals/list': return { data: background };
        case 'turn/start': { this.turns.push(turn(`t${this.turns.length + 1}`)); return { turn: this.turns.at(-1) }; }
        default: return {};
      }
    }
  }
  return { Client, calls };
}

function setup(options = {}) {
  const { Client, calls } = fakeCore(options);
  const config = { threadIds: ['s1', 'side'], sessionMetadata: options.metadata ?? {}, threadMetadata: { side: { name: 'Docs pass' } } };
  const events = [], saves = [], reverted = [];
  const undo = createRewindUndo({ getConfig: () => config, save: () => saves.push(structuredClone(config.rewindUndo)), emit: (e) => events.push(e) });
  installRewindUndo(Client, undo);
  const client = new Client();
  const working = new Set(options.working ?? []);
  const actions = createRewindActions({ getClient: () => client, getConfig: () => config, undo, reserveMessage: () => () => {},
    working: (id) => working.has(id), onReverted: (id) => reverted.push(id) });
  return { client, calls, config, events, saves, undo, actions, reverted };
}
const methods = (calls) => calls.map(([method]) => method);

test('a held rewind: the core keeps its turns, reads answer without them, the record survives in config', async () => {
  const { client, calls, config, events, saves, actions } = setup();
  const result = await actions.rewind({ threadId: 's1', beforeTurnId: 't2', restore: 'conversation', undoable: true, text: 'second', expected: EXPECTED });
  assert.equal(result.status, 'done');
  assert.equal(result.held.beforeTurnId, 't2');
  assert.equal(result.held.turns, 2);
  assert.ok(!methods(calls).includes('thread/revert'), 'nothing was cut on the core yet');
  assert.deepEqual(client.turns.map((one) => one.id), ['t1', 't2', 't3']);
  assert.deepEqual(config.rewindUndo.s1.hiddenTurnIds, ['t2', 't3']);
  assert.equal(saves.length, 1);
  assert.deepEqual(events.at(-1), { kind: 'rewind-undo', threadId: 's1', hold: result.held, reason: 'held' });
  // Every read of the session through any client of the class is filtered.
  assert.deepEqual((await client.request('thread/read', { threadId: 's1', includeTurns: true })).thread.turns.map((one) => one.id), ['t1']);
  const resumed = await client.request('thread/resume', { threadId: 's1' });
  assert.deepEqual(resumed.thread.turns.map((one) => one.id), ['t1']);
  assert.deepEqual(resumed.initialTurnsPage.data.map((one) => one.id), ['t1']);
  assert.deepEqual((await client.request('thread/turns/list', { threadId: 's1' })).data.map((one) => one.id), [], 'the newest page held only t3, t2');
  assert.deepEqual((await client.request('thread/items/list', { threadId: 's1' })).data.map((one) => one.turnId), ['t1']);
  assert.deepEqual((await client.request('thread/items/list', { threadId: 's1', turnId: 't3' })).data, []);
  // Another session is untouched.
  assert.equal((await client.request('thread/read', { threadId: 'side', includeTurns: true })).thread.turns.length, 3);
});

test('the next message sends the held cut first; Undo rewind then answers sent', async () => {
  const { client, calls, config, events, actions, undo } = setup();
  await actions.rewind({ threadId: 's1', beforeTurnId: 't2', restore: 'conversation', undoable: true, expected: EXPECTED });
  calls.length = 0;
  await client.request('turn/start', { threadId: 's1', input: [] });
  assert.deepEqual(methods(calls), ['thread/revert', 'turn/start']);
  assert.deepEqual(calls[0][1], { threadId: 's1', beforeTurnId: 't2' });
  assert.deepEqual(client.turns.map((one) => one.id), ['t1', 't2'], 't2, t3 cut, then the new turn');
  assert.equal(config.rewindUndo.s1, undefined);
  assert.equal(events.at(-1).reason, 'sent');
  assert.equal(undo.has('s1'), false);
  assert.deepEqual(await actions.undoRewind({ threadId: 's1', expected: EXPECTED }), { outcome: 'sent' });
});

test('every method that lets the agent read the conversation commits; two at once share one cut', async () => {
  const { client, calls, actions } = setup();
  await actions.rewind({ threadId: 's1', beforeTurnId: 't3', restore: 'conversation', undoable: true, expected: EXPECTED });
  calls.length = 0;
  await Promise.all([client.request('thread/fork', { threadId: 's1' }), client.request('thread/compact/start', { threadId: 's1' })]);
  assert.equal(methods(calls).filter((method) => method === 'thread/revert').length, 1);
  assert.deepEqual(methods(calls).slice(1).sort(), ['thread/compact/start', 'thread/fork']);
});

test('Undo rewind: the turns are shown again, nothing is sent to the core, and the text comes back', async () => {
  const { client, calls, config, events, actions } = setup();
  await actions.rewind({ threadId: 's1', beforeTurnId: 't2', restore: 'conversation', undoable: true, text: 'second', expected: EXPECTED });
  const undone = await actions.undoRewind({ threadId: 's1', expected: EXPECTED });
  assert.deepEqual(undone, { outcome: 'undone', text: 'second' });
  assert.equal(config.rewindUndo.s1, undefined);
  assert.equal(events.at(-1).reason, 'undone');
  assert.ok(!methods(calls).includes('thread/revert'));
  assert.equal((await client.request('thread/read', { threadId: 's1', includeTurns: true })).thread.turns.length, 3);
});

test('Undo rewind: a session whose turns are gone answers gone; a working session busy; a changed connection throws', async () => {
  const gone = setup();
  await gone.actions.rewind({ threadId: 's1', beforeTurnId: 't2', restore: 'conversation', undoable: true, expected: EXPECTED });
  gone.client.turns = [turn('t1')];
  assert.deepEqual(await gone.actions.undoRewind({ threadId: 's1', expected: EXPECTED }), { outcome: 'gone' });
  assert.equal(gone.events.at(-1).reason, 'gone');
  const busy = setup({ working: ['s1'] });
  await busy.actions.rewind({ threadId: 's1', beforeTurnId: 't2', restore: 'conversation', undoable: true, expected: EXPECTED });
  assert.deepEqual(await busy.actions.undoRewind({ threadId: 's1', expected: EXPECTED }), { outcome: 'busy' });
  await assert.rejects(busy.actions.undoRewind({ threadId: 's1', expected: { connectionId: 'other', connectionEpoch: 1 } }), /This session changed/);
});

test('a turn the core starts by itself ends the hold; a deleted session drops it', async () => {
  const { client, config, events, actions } = setup();
  await actions.rewind({ threadId: 's1', beforeTurnId: 't2', restore: 'conversation', undoable: true, expected: EXPECTED });
  client.emit('event', { kind: 'notification', method: 'turn/started', params: { threadId: 's1', turn: { id: 'tx' } } });
  assert.equal(config.rewindUndo.s1, undefined);
  assert.equal(events.at(-1).reason, 'turn');
  await actions.rewind({ threadId: 's1', beforeTurnId: 't2', restore: 'conversation', undoable: true, expected: EXPECTED });
  client.emit('event', { kind: 'notification', method: 'thread/deleted', params: { threadId: 's1' } });
  assert.equal(events.at(-1).reason, 'deleted');
});

test('no hold where it can’t be undone: a resend, or background terminals still running', async () => {
  const resend = setup();
  const result = await resend.actions.rewind({ threadId: 's1', beforeTurnId: 't2', restore: 'conversation', undoable: false, expected: EXPECTED });
  assert.equal(result.held, null);
  assert.deepEqual(resend.client.turns.map((one) => one.id), ['t1']);
  assert.deepEqual(resend.reverted, ['s1']);
  const background = setup({ background: [{ processId: 'p1', status: 'running' }] });
  const plan = await background.actions.plan({ threadId: 's1', beforeTurnId: 't2', expected: EXPECTED });
  assert.equal(plan.undo, false);
  const held = await background.actions.rewind({ threadId: 's1', beforeTurnId: 't2', restore: 'conversation', undoable: true, expected: EXPECTED });
  assert.equal(held.held, null);
  assert.deepEqual(background.client.turns.map((one) => one.id), ['t1']);
});

test('a second rewind while one is held sends the first cut, then holds the new one', async () => {
  const { client, config, actions } = setup({ turns: ['t1', 't2', 't3', 't4'] });
  await actions.rewind({ threadId: 's1', beforeTurnId: 't4', restore: 'conversation', undoable: true, expected: EXPECTED });
  await actions.rewind({ threadId: 's1', beforeTurnId: 't2', restore: 'conversation', undoable: true, expected: EXPECTED });
  assert.deepEqual(client.turns.map((one) => one.id), ['t1', 't2', 't3']);
  assert.deepEqual(config.rewindUndo.s1.hiddenTurnIds, ['t2', 't3']);
});

test('plan: Code only and the file list on a rewindCodeOnly core; atomic file restore on rewindFiles; nothing on the others', async () => {
  const files = ['/repo/a.js', '/repo/b.js'];
  const codeOnly = setup({ capabilities: { rewindFiles: true, rewindCodeOnly: true }, restore: (params) => ({ files, ...(params.dryRun ? {} : { restored: files }) }) });
  assert.deepEqual(await codeOnly.actions.plan({ threadId: 's1', beforeTurnId: 't2', expected: EXPECTED }),
    { codeOnly: true, rewindFiles: true, undo: true, files, codeOff: null, sideChatWorking: null });
  assert.deepEqual(codeOnly.calls.find(([method]) => method === 'codeDesktop/thread/restoreFiles')[1], { threadId: 's1', beforeTurnId: 't2', dryRun: true });
  const atomic = setup({ capabilities: { rewindFiles: true } });
  assert.deepEqual(await atomic.actions.plan({ threadId: 's1', beforeTurnId: 't2', expected: EXPECTED }),
    { codeOnly: false, rewindFiles: true, undo: true, files: null, codeOff: null, sideChatWorking: null });
  const plain = setup();
  assert.deepEqual(await plain.actions.plan({ threadId: 's1', beforeTurnId: 't2', expected: EXPECTED }),
    { codeOnly: false, rewindFiles: false, undo: true, files: null, codeOff: null, sideChatWorking: null });
});

test('Code and conversation on a rewindCodeOnly core: files restored, conversation held (undoable); Code only keeps the conversation', async () => {
  const files = ['/repo/a.js'];
  const both = setup({ capabilities: { rewindCodeOnly: true }, restore: () => ({ files, restored: files }) });
  const result = await both.actions.rewind({ threadId: 's1', beforeTurnId: 't2', restore: 'both', undoable: true, expectedFiles: files, expected: EXPECTED });
  assert.equal(result.status, 'done');
  assert.ok(result.held);
  assert.deepEqual(both.calls.find(([method]) => method === 'codeDesktop/thread/restoreFiles')[1], { threadId: 's1', beforeTurnId: 't2', expectedFiles: files });
  assert.ok(!methods(both.calls).includes('thread/revert'));
  const code = setup({ capabilities: { rewindCodeOnly: true }, restore: () => ({ files, restored: files }) });
  const only = await code.actions.rewind({ threadId: 's1', beforeTurnId: 't2', restore: 'code', undoable: true, expectedFiles: files, expected: EXPECTED });
  assert.deepEqual(only, { status: 'done', restore: 'code', held: null, files });
  assert.equal(code.config.rewindUndo?.s1, undefined);
  assert.deepEqual(code.client.turns.map((one) => one.id), ['t1', 't2', 't3']);
});

test('Code and conversation on a rewindFiles-only core: one atomic thread/revert with restoreFiles, not held', async () => {
  const { calls, actions, config } = setup({ capabilities: { rewindFiles: true } });
  const result = await actions.rewind({ threadId: 's1', beforeTurnId: 't2', restore: 'both', undoable: true, expected: EXPECTED });
  assert.equal(result.held, null);
  assert.deepEqual(calls.find(([method]) => method === 'thread/revert')[1], { threadId: 's1', beforeTurnId: 't2', codeDesktop: { restoreFiles: true } });
  assert.equal(config.rewindUndo?.s1, undefined);
  await assert.rejects(actions.rewind({ threadId: 's1', beforeTurnId: 't1', restore: 'code', expected: EXPECTED }), /can’t restore code/);
});

test('refusals and partial results: new files, failed restore, side chats, conversation cut failing after the code', async () => {
  const newer = setup({ capabilities: { rewindCodeOnly: true }, restore: () => ({ refused: 'newFiles', files: ['/repo/new.js', '/repo/a.js'] }) });
  assert.deepEqual(await newer.actions.rewind({ threadId: 's1', beforeTurnId: 't2', restore: 'both', undoable: true, expectedFiles: ['/repo/a.js'], expected: EXPECTED }),
    { status: 'refused', reason: 'newFiles', files: ['/repo/new.js', '/repo/a.js'] });
  assert.equal(newer.config.rewindUndo?.s1, undefined, 'nothing was rewound');
  const failed = setup({ capabilities: { rewindCodeOnly: true }, restore: () => { throw new Error('snapshot missing'); } });
  assert.deepEqual(await failed.actions.rewind({ threadId: 's1', beforeTurnId: 't2', restore: 'code', expected: EXPECTED }), { status: 'failed', tried: 'code' });
  const child = setup({ capabilities: { rewindCodeOnly: true }, restore: () => ({ files: [] }),
    metadata: { s1: { spawnedFrom: { btw: true, sideSession: true, userFork: true, sessionId: 'parent' } } } });
  assert.deepEqual(await child.actions.rewind({ threadId: 's1', beforeTurnId: 't2', restore: 'both', expected: EXPECTED }), { status: 'refused', reason: 'sideChat' });
  assert.equal((await child.actions.plan({ threadId: 's1', beforeTurnId: 't2', expected: EXPECTED })).codeOff, 'sideChat');
  const sibling = setup({ capabilities: { rewindCodeOnly: true }, restore: () => ({ files: [] }), working: ['side'],
    metadata: { side: { spawnedFrom: { btw: true, sideSession: true, userFork: true, sessionId: 's1' } } } });
  assert.deepEqual(await sibling.actions.rewind({ threadId: 's1', beforeTurnId: 't2', restore: 'code', expected: EXPECTED }), { status: 'refused', reason: 'sideChatWorking', title: 'Docs pass' });
  // Conversation only is never refused for a side chat.
  assert.equal((await sibling.actions.rewind({ threadId: 's1', beforeTurnId: 't2', restore: 'conversation', expected: EXPECTED })).status, 'done');
  const partial = setup({ capabilities: { rewindCodeOnly: true }, restore: () => ({ files: ['/repo/a.js'], restored: ['/repo/a.js'] }), revertError: new Error('disk full') });
  const answer = await partial.actions.rewind({ threadId: 's1', beforeTurnId: 't2', restore: 'both', undoable: false, expected: EXPECTED });
  assert.equal(answer.status, 'partial');
  assert.equal(answer.reason, 'conversationFailed');
});

test('a stale connection or unknown session refuses before the core is asked', async () => {
  const { calls, actions } = setup();
  await assert.rejects(actions.rewind({ threadId: 's1', beforeTurnId: 't2', restore: 'conversation', expected: { connectionId: 'x', connectionEpoch: 1 } }), /This session changed/);
  await assert.rejects(actions.rewind({ threadId: 'nope', beforeTurnId: 't2', restore: 'conversation', expected: EXPECTED }), /This session changed/);
  assert.equal(calls.length, 0);
});

test('filterResult leaves unheld sessions and other methods as they are', () => {
  const result = { thread: { turns: [{ id: 'a' }] } };
  assert.equal(filterResult('thread/read', { threadId: 's' }, result, null), result);
  assert.equal(filterResult('model/list', {}, result, { hiddenTurnIds: ['a'] }), result);
});

test('main.cjs: the rewind cases go through rewind-actions; the hold is installed on CodexClient', async () => {
  const fs = await import('node:fs');
  const main = fs.readFileSync(new URL('../electron/main.cjs', import.meta.url), 'utf8');
  assert.match(main, /require\("\.\/rewind-undo\.cjs"\)\.installRewindUndo\(CodexClient, rewindUndo\);/);
  const slash = main.slice(main.indexOf('case "slash-rewind": {'), main.indexOf('const owner=client', main.indexOf('case "slash-rewind": {')));
  assert.ok(slash.indexOf('coworkSessions.owns') < slash.indexOf('if (typeof p.restore === "string") return rewindActions.rewind(p);'), 'the Cowork refusal runs first');
  assert.match(main, /case "rewind-plan": \{/);
  assert.match(main, /case "rewind-undo": \{\n\s+if \(p\.op === "list"\) return rewindActions\.list\(\);/);
});
