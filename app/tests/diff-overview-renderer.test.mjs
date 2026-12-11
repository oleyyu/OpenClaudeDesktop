// Diff overview ("Explain changes"): the renderer's model (src/diff-overview-model.mjs) and SSR of the button, the card
// and the drawing (src/source-diff-overview.jsx) under vite. Synthetic diffs only.
import './support/official-dom-at-load.mjs';
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import { cardState, createOverviewStore, diffMark, overviewFiles, requestFiles, runExplain, refusalSource, missesEdits } from '../src/diff-overview-model.mjs';

const appRoot = new URL('..', import.meta.url).pathname;
const el = React.createElement;
let server, View, Core;
before(async () => {
  server = await createServer({ configFile: false, root: appRoot, server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom', logLevel: 'error' });
  View = await server.ssrLoadModule('/src/source-diff-overview.jsx');
  Core = await server.ssrLoadModule('/src/cds-core.mjs');
});
after(async () => { await server?.close(); });

const PATCH = [
  'diff --git a/src/upload.js b/src/upload.js', 'index 1111111..2222222 100644', '--- a/src/upload.js', '+++ b/src/upload.js',
  '@@ -1,3 +1,4 @@', ' export function upload(file) {', '-  return send(file);', '+  const result = retry(() => send(file));', '+  return result;', ' }',
  'diff --git a/old.txt b/new.txt', 'similarity index 100%', 'rename from old.txt', 'rename to new.txt',
  'diff --git a/logo.png b/logo.png', 'new file mode 100644', 'index 0000000..3333333', 'Binary files /dev/null and b/logo.png differ', '',
].join('\n');

test('files: sections become the view files; withheld comparison files are listed without a patch', () => {
  const files = overviewFiles(PATCH, [{ filename: 'src/big.js', status: 'modified', additions: 900, deletions: 10 }]);
  assert.deepEqual(files.map((file) => [file.filePath, file.rawFile.status, file.rawFile.additions, file.rawFile.deletions]),
    [['src/upload.js', 'modified', 2, 1], ['new.txt', 'renamed', 0, 0], ['logo.png', 'added', 0, 0], ['src/big.js', 'modified', 900, 10]]);
  assert.ok(files[0].rawFile.patch.startsWith('@@ -1,3 +1,4 @@'));
  assert.equal(files[1].rawFile.previous_filename, 'old.txt');
  assert.match(files[2].rawFile.patch, /^new file mode/m);
  assert.equal(files[3].rawFile.patch, '');
  assert.equal(missesEdits(files), true);
});

test('files sent to main: withheld patches read through fetchPatch, long ones cut', async () => {
  const files = overviewFiles(PATCH, [{ filename: 'src/big.js', status: 'modified', additions: 900, deletions: 10 }]);
  const sent = await requestFiles(files, async (file) => (file.filePath === 'src/big.js' ? `@@ -1 +1 @@\n${'+x\n'.repeat(40000)}` : null));
  const big = sent.find((file) => file.path === 'src/big.js');
  assert.equal(big.patch.length, 65536);
  assert.equal(big.patchCut, true);
  assert.deepEqual(sent.find((file) => file.path === 'new.txt'), { path: 'new.txt', previousPath: 'old.txt', change: 'renamed', additions: 0, deletions: 0,
    patch: 'similarity index 100%\nrename from old.txt\nrename to new.txt', patchCut: false }, 'a metadata-only change keeps its header lines');
});

test('mark: the same diff keeps its mark, a changed patch changes it', () => {
  const files = overviewFiles(PATCH);
  assert.equal(diffMark(files), diffMark(overviewFiles(PATCH)));
  assert.notEqual(diffMark(files), diffMark(overviewFiles(PATCH.replace('retry(() => send(file))', 'retry(() => send(file), 3)'))));
});

test('card state (zf): reading, explain, update, out of date, refusals', () => {
  const settled = { settled: true };
  assert.deepEqual(cardState({ runId: 'r' }, settled), { hasCard: true, caption: 'reading', action: 'cancel' });
  assert.deepEqual(cardState({}, settled), { hasCard: false, caption: undefined, refusal: undefined, action: 'explain' });
  assert.deepEqual(cardState({ overview: {} }, settled), { hasCard: true, caption: 'byClaude', refusal: undefined });
  assert.deepEqual(cardState({ overview: {} }, { settled: true, outOfDate: true }), { hasCard: true, caption: 'outOfDate', refusal: undefined, action: 'update' });
  assert.deepEqual(cardState({ refused: { status: 'unavailable' } }, settled), { hasCard: true, caption: undefined, refusal: 'unavailable' });
  assert.deepEqual(cardState({ refused: { status: 'failed' } }, settled), { hasCard: true, caption: undefined, refusal: 'failed', action: 'explain' });
  assert.deepEqual(cardState({ refused: { status: 'nothingToRead' } }, { settled: true, asRefused: false }), { hasCard: false, caption: undefined, refusal: undefined, action: 'explain' });
  assert.equal(refusalSource('failed', { action: 'explain' }), 'Couldn’t explain these changes.');
  assert.equal(refusalSource('failed', { met: 'overload' }), 'The model is overloaded. Try again in a moment.');
  assert.equal(refusalSource('unavailable'), 'DeepSeek can’t explain changes in this session.');
});

test('run: an overview lands with its mark; a refusal opens the card; a dropped run cancels in main', async () => {
  const store = createOverviewStore(), files = overviewFiles(PATCH), calls = [];
  let listener = null;
  const text = { summary: 'Uploads retry', scenes: [], notFullyRead: [] };
  const call = async (action, params) => {
    calls.push([action, params]);
    listener?.({ kind: 'diff-overview', runId: params.runId, event: 'checking' });
    assert.equal(store.read('k').checking, true);
    return { status: 'ok', text };
  };
  assert.equal(await runExplain({ store, key: 'k', runId: 'r1', sessionId: 's1', files, call, subscribe: (handler) => { listener = handler; return () => { listener = null; }; } }), 'ok');
  assert.equal(calls[0][0], 'diff-overview-explain');
  assert.equal(calls[0][1].threadId, 's1');
  assert.equal(calls[0][1].files.length, 3);
  const entry = store.read('k');
  assert.equal(entry.runId, undefined);
  assert.deepEqual(entry.overview.text, text);
  assert.equal(entry.overview.mark, diffMark(files));
  assert.deepEqual(entry.overview.paths, ['src/upload.js', 'new.txt', 'logo.png']);

  await runExplain({ store, key: 'k2', runId: 'r2', sessionId: 's1', files, call: async () => ({ status: 'unavailable' }) });
  assert.deepEqual({ ...store.read('k2').refused, mark: undefined }, { status: 'unavailable', runId: 'r2', mark: undefined, met: undefined });
  assert.equal(store.read('k2').open, true);

  const cancels = [];
  let release;
  const slow = (action, params) => { if (action === 'diff-overview-cancel') { cancels.push(params.runId); return Promise.resolve(); } return new Promise((resolve) => { release = resolve; }); };
  const running = runExplain({ store, key: 'k3', runId: 'r3', sessionId: 's1', files, call: slow });
  await new Promise((resolve) => setTimeout(resolve, 1));
  store.update('k3', ({ overview, open }) => ({ overview, open })); // Cancel (dropRun)
  release({ status: 'cancelled' });
  assert.equal(await running, 'cancelled');
  assert.deepEqual(cancels, ['r3']);
});

test('store: overviews persist (at most 30) and come back closed', () => {
  const saved = new Map(), storage = { getItem: (key) => saved.get(key) ?? null, setItem: (key, value) => saved.set(key, value) };
  const store = createOverviewStore({ storage });
  store.update('a', () => ({ open: true, overview: { id: 'x', text: { summary: 'S' }, paths: ['p'], mark: 'm' } }));
  const again = createOverviewStore({ storage });
  assert.deepEqual(again.read('a'), { open: false, overview: { id: 'x', text: { summary: 'S' }, paths: ['p'], mark: 'm' } });
});

// ---- SSR ----------------------------------------------------------------------------------------------------------------

const TEXT = {
  summary: 'A failed upload tries `retry` by itself', scope: 'Behind a flag',
  scenes: [{ when: { text: 'The connection drops', place: { path: 'src/upload.js', line: 1, side: 'additions' } },
    before: [{ text: 'The upload stops', place: { path: 'src/upload.js', line: 2, side: 'deletions' } }],
    now: [{ text: 'It tries again', condition: 'if online', place: { path: 'src/upload.js', line: 2, side: 'additions' } }, { text: 'The upload finishes' }] }],
  notFullyRead: ['logo.png'], fromSession: true,
};
const html = (node) => renderToStaticMarkup(el(Core.CdsRoot, { className: 'contents' }, node));

test('drawing: title with code, scope chip, situation → Before / Now steps, proof links, file notes', () => {
  const markup = html(el(View.DiffOverviewBody, { text: TEXT, paths: ['src/upload.js', 'new.txt', 'logo.png'], inDiff: new Set(['src/upload.js', 'new.txt', 'logo.png']),
    listCut: true, goTo: () => {}, dispute: () => {} }));
  assert.match(markup, /A failed upload tries <code dir="ltr" class="font-mono-ui text-code">retry<\/code> by itself/);
  assert.match(markup, />Behind a flag</);
  assert.match(markup, /class="dov-scene" data-cols="2"/);
  assert.match(markup, /<button type="button" class="dov-box press-states" data-kind="situation"/);
  assert.match(markup, /class="dov-tag" data-kind="gone">Before</);
  assert.match(markup, /class="dov-tag" data-kind="new">Now</);
  assert.match(markup, /<div class="dov-box" data-kind="new">.*The upload finishes/, 'a step without a place is no link');
  assert.match(markup, /if online/);
  assert.match(markup, /stroke-dasharray="4 3"/);
  assert.match(markup, /Not fully read:.*1 file/);
  assert.match(markup, />1 other file</);
  assert.match(markup, /DeepSeek didn’t see all of the changed files\./);
  assert.match(markup, /aria-label="Not what I meant"/);
});

function Harness({ store, files, settled = true, place = 'pane', turn = null, button = false }) {
  const overview = View.useDiffOverview({ entryKey: 'k', sessionId: 's1', view: { files, settled }, turn, store, call: async () => ({}) });
  overview.paths = files.map((file) => file.filePath);
  return button ? el(View.DiffOverviewButton, { overview }) : el(View.DiffOverviewCard, { overview, sessionId: 's1', place });
}
const card = (entry, extra = {}) => {
  const store = createOverviewStore(), files = overviewFiles(PATCH);
  if (entry) store.update('k', () => (typeof entry === 'function' ? entry(files) : entry));
  return html(el(Harness, { store, files, ...extra }));
};

test('button: Explain changes (counts toward usage), then Show overview', () => {
  assert.match(card(null, { button: true }), /aria-label="Explain changes"[^>]*aria-description="Counts toward your usage\."/);
  assert.match(card((files) => ({ open: false, overview: { id: 'x', text: TEXT, paths: ['src/upload.js'], mark: diffMark(files) } }), { button: true }), /aria-label="Show overview"/);
});

test('card: reading (with retry), ready (from the session), out of date, refusals, closed', () => {
  const reading = card({ open: true, runId: 'r' });
  assert.match(reading, />Overview</);
  assert.match(reading, /Reading the diff…/);
  assert.match(reading, />Cancel</);
  assert.match(reading, /aria-label="Close overview"/);
  assert.match(reading, /aria-busy="true"/);
  assert.match(card({ open: true, runId: 'r', checking: true }), /Checking the explanation…/);
  assert.match(card({ open: true, runId: 'r', retry: { attempt: 2, maxRetries: 5 } }), /Retrying \(2\/5\)/);
  const ready = card((files) => ({ open: true, overview: { id: 'x', text: TEXT, paths: ['src/upload.js'], mark: diffMark(files) } }));
  assert.match(ready, /By DeepSeek, from this session and the diff/);
  assert.doesNotMatch(ready, />Update</);
  const stale = card({ open: true, overview: { id: 'x', text: { ...TEXT, fromSession: false }, paths: ['src/upload.js'], mark: 'old' } });
  assert.match(stale, /Out of date/);
  assert.match(stale, />Update</);
  const nothing = card((files) => ({ open: true, refused: { status: 'nothingToRead', runId: 'r', mark: diffMark(files) } }));
  assert.match(nothing, /role="alert"[^>]*>There’s nothing to explain\. Overviews leave out images, CSV files, very large files, and some files that may contain secrets\./);
  const refused = card((files) => ({ open: true, refused: { status: 'unavailable', runId: 'r', mark: diffMark(files) } }));
  assert.match(refused, /DeepSeek can’t explain changes in this session\. Ask DeepSeek about these changes instead\./);
  assert.doesNotMatch(refused, />Try again</);
  const failed = card((files) => ({ open: true, refused: { status: 'failed', runId: 'r', mark: diffMark(files), met: 'no response' } }));
  assert.match(failed, /Couldn’t get a response\. Check your connection, then try again\./);
  assert.match(failed, />Try again</);
  assert.doesNotMatch(card((files) => ({ open: false, overview: { id: 'x', text: TEXT, paths: ['src/upload.js'], mark: diffMark(files) } })), /dov-root/, 'a closed card draws nothing');
  assert.match(card({ open: true, runId: 'r' }, { place: 'turn' }), /class="dov-root" data-place="turn"/);
});

test('turn overview: the Explain action under a turn with edits', () => {
  const markup = html(el(View.SourceTurnOverview, { sessionId: 's1', turnId: 't1', patch: () => PATCH, latest: true }));
  assert.match(markup, />Explain</);
  assert.match(markup, /class="dov-turn-actions"/);
  assert.doesNotMatch(html(el(View.SourceTurnOverview, { sessionId: null, turnId: 't1', patch: () => PATCH })), /dov-turn/);
});
