import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { normalizeSelection } from '../electron/prefs/tool-profiles.mjs';
import { renderSessionEvents } from '../electron/agent-tools/sessions.mjs';
import { userMessageActions } from '../src/message-actions-model.mjs';
import { rewindChoices } from '../src/slash-actions-model.mjs';
import { shownTurns } from '../src/composer-attachments-model.mjs';
import { messageMenu } from '../src/transcript-context-menu-model.mjs';

// Chat & Cowork bugcheck 2026-12-06, cross-version fixes in 0.1:
//   #10 a fork drops the parent's Add › Tools selection (and projectId),
//   #12 list_events reads a session with thread/read includeTurns:true (Codex deprecation notice card),
//   #13 Rewind to here on a message steered into a running turn removes the turn's original prompt too.

const require = createRequire(import.meta.url);
const { createSessionOperations } = require('../electron/session-operations.cjs');
const APP = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const mainCjs = fs.readFileSync(path.join(APP, 'electron/main.cjs'), 'utf8');
const mainJsx = fs.readFileSync(path.join(APP, 'src/main.jsx'), 'utf8');

function forkFixture(config) {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'v01-fork-tools-'));
  const turns = { root: ['t1', 't2'], plain: ['t9'] };
  const owner = {
    connection: { closed: false, approvalConnectionId: 1, approvalConnectionEpoch: 1 }, approvalSnapshot: () => ({ closed: false }),
    serverInfo: { engine: 'deepseek', capabilities: { toolSelection: true, permissionHints: true } },
    async request(method, params) {
      if (method === 'thread/read') return { thread: { id: params.threadId, cwd, status: { type: 'idle' }, historyMode: 'paginated' } };
      if (method === 'thread/turns/list') return { data: [...turns[params.threadId]].reverse().map((id) => ({ id, status: 'completed', items: [] })) };
      if (method === 'configRequirements/read' || method === 'thread/name/set') return {};
      if (method === 'thread/fork') { const id = `fork${Object.keys(turns).length}`; turns[id] = [...turns[params.threadId]]; return { thread: { id, cwd, historyMode: 'paginated' } }; }
      throw new Error(`unexpected ${method}`);
    },
  };
  for (const id of ['root', 'plain']) config.threadMetadata[id] = { id, cwd };
  const ops = createSessionOperations({ getClient: () => owner, getConfig: () => config, save: () => {}, emit: () => {}, decorateThread: (m, p) => p, onThreadCreated: () => {} });
  return { ops, done: () => fs.rmSync(cwd, { recursive: true, force: true }) };
}
const expected = { connectionId: 1, connectionEpoch: 1 };

test('#10 a fork keeps the parent’s turned-off tools and project, as a copy', async () => {
  const config = { threadIds: ['root', 'plain'], archivedThreadIds: [], threadMetadata: {},
    sessionMetadata: { root: { surface: 'code', projectId: 'p1' }, plain: { surface: 'code' } },
    threadTools: { root: { disabled: ['bash', 'webfetch'], disabledServers: [] } } };
  const { ops, done } = forkFixture(config);
  try {
    const fork = await ops.run({ operation: 'fork', threadId: 'root', lastTurnId: 't1', permission: 'auto', mode: 'code', expected });
    const id = fork.thread.id;
    // main.cjs sends normalizeSelection(config.threadTools[id]) with the fork's thread/resume and turn/start.
    assert.deepEqual(normalizeSelection(config.threadTools[id]), normalizeSelection(config.threadTools.root));
    assert.deepEqual(fork.threadTools, normalizeSelection(config.threadTools.root), 'the renderer mirrors it into boot.config');
    assert.equal(config.sessionMetadata[id].projectId, 'p1');
    assert.equal(config.sessionMetadata[id].forkedFrom, 'root');
    config.threadTools[id].disabled.push('edit');
    assert.deepEqual(config.threadTools.root.disabled, ['bash', 'webfetch'], 'the fork owns its own copy');
    const plain = await ops.run({ operation: 'fork', threadId: 'plain', permission: 'auto', mode: 'code', expected });
    assert.equal(Object.hasOwn(config.threadTools, plain.thread.id), false, 'all tools on: nothing saved');
    assert.equal(plain.threadTools, undefined);
    assert.equal(Object.hasOwn(config.sessionMetadata[plain.thread.id], 'projectId'), false);
  } finally { done(); }
});

test('#10 both renderer fork handlers mirror the copied selection', () => {
  const mirrors = mainJsx.match(/if \(result\.threadTools\) setBoot\(value => value\?\.config \? \{ \.\.\.value, config: \{ \.\.\.value\.config, threadTools: \{ \.\.\.value\.config\.threadTools, \[fork\.id\]: result\.threadTools \} \} \} : value\);/g) ?? [];
  assert.equal(mirrors.length, 2, 'performOperation (/fork, /cd) and sessionAction fork (sidebar, Fork from here)');
});

function listEventsTurns(owner, config) {
  const m = mainCjs.match(/\n  turns: async \(id\) => \{[\s\S]*?\n  \},/);
  assert.ok(m, 'sessions.turns in main.cjs');
  const body = m[0].trim().replace(/import\((["'])\.\.\/src\/thread-history-model\.mjs\1\)/g,
    `import(${JSON.stringify(pathToFileURL(path.join(APP, 'src/thread-history-model.mjs')).href)})`);
  return new Function('client', 'agentToolSessionView', 'liveWork', 'config', `return ({ ${body} }).turns;`)(owner, () => ({}), { sessions: () => new Set() }, config);
}

test('#12 list_events reads a paginated session through turns/items pages, a legacy one in full', async () => {
  const calls = [];
  const second = { type: 'userMessage', id: 'pu2', content: [{ type: 'text', text: 'paged second' }] };
  const turnsOf = {
    pg: [{ id: 'p1', status: 'completed', itemsView: 'full', items: [{ type: 'userMessage', id: 'pu1', content: [{ type: 'text', text: 'paged hello' }] }, { type: 'agentMessage', id: 'pa1', text: 'paged reply' }] },
      { id: 'p2', status: 'completed', itemsView: 'summary', items: [] }],
    lg: [{ id: 'l1', status: 'completed', items: [{ type: 'userMessage', id: 'lu1', content: [{ type: 'text', text: 'legacy hello' }] }] }],
  };
  const owner = { async request(method, params) {
    calls.push(`${method}${params?.includeTurns ? ' includeTurns' : ''}`);
    if (method === 'thread/read') return { thread: { id: params.threadId, historyMode: params.threadId === 'lg' ? 'legacy' : 'paginated', ...(params.includeTurns ? { turns: turnsOf[params.threadId] } : {}) } };
    if (method === 'thread/turns/list') return { data: [...turnsOf[params.threadId]].reverse() };
    if (method === 'thread/items/list') return { data: params.turnId === 'p2' ? [{ turnId: 'p2', item: second }] : [] };
    throw new Error(`unexpected ${method}`);
  } };
  const turns = listEventsTurns(owner, { threadMetadata: { pg: { id: 'pg', historyMode: 'paginated' }, lg: { id: 'lg', historyMode: 'legacy' } } });
  const paged = renderSessionEvents(await turns('pg'));
  assert.deepEqual(calls.splice(0), ['thread/read', 'thread/turns/list', 'thread/items/list']);
  for (const text of ['paged hello', 'paged reply', 'paged second']) assert.match(paged, new RegExp(text));
  assert.match(renderSessionEvents(await turns('lg')), /legacy hello/);
  assert.deepEqual(calls, ['thread/read includeTurns'], 'a legacy thread keeps its full read (no notice there)');
});

test('#13 Rewind is only on a turn’s first user message; rewinding it refills the prompt and the steered follow-up', () => {
  const grab = (re, what) => { const hit = mainJsx.match(re); assert.ok(hit, what); return hit[1]; };
  const resolveTurnSrc = grab(/\n    (resolveTurn: \(itemId\) => \{[\s\S]*?\n    \}),\n/, 'resolveTurn');
  const onRewindToSrc = grab(/\n    (onRewindTo: current && [\s\S]*?: null),\n/, 'onRewindTo');
  const userActionsSrc = grab(/userActions=\{(item\.type === "userMessage"[\s\S]*?onForkFrom: transcriptActions\.onForkFrom \}\) : null)\} \/>/, 'hover userActions');
  const items = [
    { id: 'u1', type: 'userMessage', turnId: 'turn-1', content: [{ type: 'text', text: 'ORIGINAL_PROMPT' }] },
    { id: 'a1', type: 'agentMessage', turnId: 'turn-1', text: 'working' },
    { id: 'u2', type: 'userMessage', turnId: 'turn-1', content: [{ type: 'text', text: 'STEERED_FOLLOWUP' }] },
    { id: 'u3', type: 'userMessage', turnId: 'turn-2', content: [{ type: 'text', text: 'NEXT_PROMPT' }] },
  ];
  const rewinds = [];
  const scope = { items, current: 't', running: false, session: { id: 't' }, boot: { connected: true }, unsupportedMethods: [], state: { active: {} },
    isImportedTurn: () => false, requestRewind: (threadId, turnId, text) => rewinds.push({ turnId, text }), rewindChoices, shownTurns, userMessageActions,
    t: (s) => s, coreName: () => 'Codex', sessionAction: () => {}, actionFailed: () => () => {} };
  const names = Object.keys(scope), values = names.map((k) => scope[k]);
  const actions = new Function(...names, `return ({ ${resolveTurnSrc}, ${onRewindToSrc}, onForkFrom: () => {} });`)(...values);
  const hover = (item) => new Function(...names, 'item', 'transcriptActions', `return ${userActionsSrc};`)(...values, item, actions);
  const menu = (id) => { const turn = actions.resolveTurn(id); return messageMenu({ messageText: 'x', canRewind: !!(turn?.user && actions.onRewindTo), canFork: !!(turn?.turnId && actions.onForkFrom) }).map((e) => e?.id); };
  assert.equal(hover(items[2])?.rewind ?? null, null, 'no hover Rewind on the steered message');
  assert.equal(typeof hover(items[2])?.fork, 'function', 'Fork from here stays');
  assert.ok(!menu('u2').includes('rewind') && menu('u2').includes('fork'));
  assert.ok(menu('u1').includes('rewind') && menu('u3').includes('rewind'));
  hover(items[0]).rewind.onClick();
  hover(items[3]).rewind.onClick();
  assert.deepEqual(rewinds, [{ turnId: 'turn-1', text: 'ORIGINAL_PROMPT\n\nSTEERED_FOLLOWUP' }, { turnId: 'turn-2', text: 'NEXT_PROMPT' }]);
});
