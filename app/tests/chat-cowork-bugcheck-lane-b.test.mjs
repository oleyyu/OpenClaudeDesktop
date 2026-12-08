import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createChatMemory } from '../electron/chat-memory.mjs';

// 2026-12-06 Chat & Cowork bug check, lane B: #4 (sleep / kept-awake band render loop, React #185), #11 (a Chat version's
// "Forked from" line), #27 (⌘K content search skipped Cowork tasks on cores without thread/search).
const app = path.resolve(import.meta.dirname, '..');
const main = fs.readFileSync(path.join(app, 'src/main.jsx'), 'utf8');

test('#4: the session bands get one stable focusComposer (an inline arrow re-made the bands’ notice on every App render)', () => {
  assert.match(main, /const focusBandComposer = useCallback\(\(\) => textarea\.current\?\.focus\(\), \[\]\);/);
  const start = main.indexOf('<SourceSessionBands ');
  const bands = main.slice(start, main.indexOf('/>', main.indexOf('inlineSink=', start)));
  assert.match(bands, /focusComposer=\{focusBandComposer\}/);
  assert.doesNotMatch(bands, /focusComposer=\{\s*\(/);
});

test('#11: a Chat version (chatBranchOf) takes the root’s lineage, not its core thread’s forkedFromId', () => {
  const block = main.slice(main.indexOf('const branchRoot = '), main.indexOf('<SourceForkLineage parentTitle='));
  assert.match(block, /sessionMetadata\[current\]\?\.chatBranchOf/);
  assert.match(block, /sessionParentId\(lineageOf, sessionMetadata\)/);
});

test('#27: the Cowork home searches conversations too', () => {
  assert.match(main, /coreSupports\(boot\?\.core, "threadSearch"\) \|\| mode === "chat" \|\| mode === "cowork"\)\) \{ setSearchMatches\(null\); return; \}/);
  assert.match(main, /deepSearch=\{!!boot\?\.connected && \(coreSupports\(boot\?\.core, "threadSearch"\) \|\| mode === "chat" \|\| mode === "cowork"\)\}/);
});

test('#27: history.search (the palette’s thread-search fallback) covers chats and Cowork tasks, never Code or incognito; past-chats stay chats', async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lane-b-history-'));
  const config = {
    threadIds: ['c1', 'w1', 'k1', 'i1'], archivedThreadIds: [],
    sessionMetadata: { c1: { surface: 'chat' }, w1: { surface: 'cowork' }, k1: { surface: 'code' }, i1: { surface: 'chat', incognito: true } },
    threadMetadata: { c1: { name: 'Hiking', updatedAt: 1 }, w1: { name: 'Report', updatedAt: 2 }, k1: { name: 'Tests', updatedAt: 3 }, i1: { name: 'Secret', updatedAt: 4 } },
    chatMemory: { enabled: true, referenceChats: true },
  };
  const said = { c1: 'zebracorn trail', w1: 'zebracorn figures deck', k1: 'zebracorn code', i1: 'zebracorn secret' };
  try {
    const memory = createChatMemory({ dataDir, getConfig: () => config, hidden: { run: async () => '', observe: () => false }, coworkEnabled: () => true,
      request: async (method, params) => {
        return { thread: { id: params.threadId, turns: [{ id: 't', items: [{ type: 'userMessage', content: [{ type: 'text', text: said[params.threadId] }] }, { type: 'agentMessage', text: 'ok' }] }] } }; } });
    const hits = (await memory.history.search('zebracorn', { n: 100 })).map((match) => match.id).sort();
    assert.deepEqual(hits, ['c1', 'w1']);
    const past = (await memory.pastChats({ id: 'other' }).search('zebracorn', { n: 100 })).map((match) => match.id);
    assert.deepEqual(past, ['c1']);
  } finally { fs.rmSync(dataDir, { recursive: true, force: true }); }
});
