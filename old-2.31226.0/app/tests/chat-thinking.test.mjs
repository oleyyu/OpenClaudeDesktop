// Chat lane (0.3 → 0.2 port): a Chat conversation's thought labelled by its duration ("Thought for 12s"), from
// src/chat-thinking-model.mjs, drawn by source-session.jsx's thought row inside ChatThinkingSurface (main.jsx).
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import { chatThinkingLabel, chatThoughtState, thinkingDurationLabel, thinkingDurationMs } from '../src/chat-thinking-model.mjs';
import zh from '../electron/i18n/zh-CN/index.mjs';

const app = path.resolve(import.meta.dirname, '..');
const read = (file) => fs.readFileSync(path.join(app, file), 'utf8');

test('the duration label: seconds, minutes, hours, and "Thought process" without a duration', () => {
  assert.equal(thinkingDurationMs(1000, 13400), 12400);
  assert.equal(thinkingDurationMs('2026-01-01T00:00:00Z', '2026-01-01T00:00:05Z'), 5000);
  assert.equal(thinkingDurationMs(5, 5), undefined, 'no time passed');
  assert.equal(thinkingDurationMs(null, 5), undefined);
  assert.equal(thinkingDurationLabel(400), undefined, 'rounds to 0 s');
  assert.equal(thinkingDurationLabel(12400), 'Thought for 12s');
  assert.equal(thinkingDurationLabel(60_000), 'Thought for 1m');
  assert.equal(thinkingDurationLabel(125_000), 'Thought for 2m 5s');
  assert.equal(thinkingDurationLabel(3_600_000), 'Thought for 1h');
  assert.equal(thinkingDurationLabel(3_900_000), 'Thought for 1h 5m');
  assert.equal(chatThinkingLabel([{ startedAtMs: 1000, completedAtMs: 13_400 }]), 'Thought for 12s');
  assert.equal(chatThinkingLabel([{ startedAtMs: 0, completedAtMs: 4000 }, { startedAtMs: 10_000, completedAtMs: 20_000 }]), 'Thought for 14s', 'a run sums');
  assert.equal(chatThinkingLabel({ id: 'replayed' }), 'Thought process', 'history without lifecycle times');
  assert.equal(chatThoughtState({ startedAtMs: 1 }, true), 'busy');
  assert.equal(chatThoughtState({ startedAtMs: 1, completedAtMs: 2 }, true), 'done');
  assert.equal(chatThoughtState({ startedAtMs: 1 }, false), 'done');
  for (const key of ['Thought for {seconds}s', 'Thought for {minutes}m {seconds}s', 'Thought for {minutes}m', 'Thought for {hours}h {minutes}m', 'Thought for {hours}h', 'Thought process'])
    assert.equal(typeof zh[key], 'string', key);
});

let server, S, surface;
before(async () => {
  server = await createServer({ configFile: false, root: app, plugins: [react()],
    server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom', logLevel: 'error' });
  S = await server.ssrLoadModule('/src/source-session.jsx');
  surface = await server.ssrLoadModule('/src/chat-thinking-surface.mjs');
});
after(() => server?.close());

test('SSR: in Chat a thought is a folded step named by its duration, shown in the Normal view too; Code keeps its rows', () => {
  const thought = { id: 'r', type: 'reasoning', turnId: 't', summary: ['Weigh **both**'], startedAtMs: 1000, completedAtMs: 13_400 };
  const render = (props, chat = true) => renderToStaticMarkup(React.createElement(surface.ChatThinkingSurface.Provider, { value: chat },
    React.createElement(S.SourceMessage, { item: thought, sessionKey: 's', transcriptView: 'normal', ...props })));
  const step = render({});
  assert.match(step, /data-cds="TurnStatusStep"/);
  assert.match(step, /aria-expanded="false"[^>]*><span class="source-step-label ">Thought for 12s<\/span>/, 'folded until opened');
  assert.match(step, /source-chat-thought/);
  assert.match(render({ item: { ...thought, completedAtMs: undefined } }), />Thought process<\/span>/);
  const open = render({ transcriptView: 'verbose' });
  assert.match(open, /aria-expanded="true"/, 'Verbose opens it');
  assert.match(open, /<div class="source-reasoning-step-text"><bdi>Weigh both<\/bdi><\/div>/);
  assert.match(open, /aria-label="Thinking actions"><button aria-label="Copy as quote"/);
  assert.equal(render({}, false), '', 'Code: hidden in the Normal view as before');
  assert.match(render({ transcriptView: 'thinking' }, false), /source-reasoning-block/, 'Code: the classic block as before');
  assert.equal(render({ item: { ...thought, summary: [' '] } }), '', 'a blank thought renders nothing');
});

test('wiring: main.jsx provides the Chat surface around the transcript rows', () => {
  const main = read('src/main.jsx');
  assert.ok(main.includes('<ChatThinkingSurface.Provider value={mode === "chat"}>'));
  assert.ok(main.includes('</ChatThinkingSurface.Provider>\n                  </SourceForgeRepoContext.Provider>'));
});
