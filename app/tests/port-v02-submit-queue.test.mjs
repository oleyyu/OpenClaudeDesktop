import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { settleHeldStart, holdStartWhileBranchCheck } from '../src/r4h-glue-decisions.mjs';
import { dropHeldSubmit, heldStartReleaseWaits, heldSubmitQueued, heldTextStep, holdSubmitWhileInFlight, inFlightSubmitStep,
  releaseHeldSubmitStep, trackHeldStartText } from '../src/composer-submit-queue.mjs';

// 0.3 → 0.2 port (code lane): the held submit's edit drop and the hold behind a send in flight (src/composer-submit-queue.mjs,
// after ui-v3's module of the same name). The official 2.42304.0 composer (c227f4d5e OP) has both rules; read from the
// shipped text only (never executed).
const officialV2 = new URL('../../reference/installed-2.42304.0-20261017/ion-dist/assets/v1/', import.meta.url);
const occurrences = (text, needle) => text.split(needle).length - 1;

test('2.42304.0 OP: an edit drops the held submit, a send in flight holds the next one, gs waits for both', async () => {
  const composer = await fs.readFile(new URL('c227f4d5e-Ba-r--Rl.js', officialV2), 'utf8');
  for (const needle of [
    'pt.current!==null&&pt.current.text!==e&&gt()',
    'if(x||ft.current)return e?.machineSend||X.isEmpty&&!_t.current?!1:(pt.current={opts:',
    'e===null||e.targetKey!==C||ot.current||ft.current||(gt(),Mi(e.opts))',
  ]) assert.equal(occurrences(composer, needle), 1, needle);
});

test('model: the text drop, the release gate and the in-flight step', () => {
  assert.equal(heldTextStep({ held: null, text: 'x' }), 'none');
  assert.equal(heldTextStep({ held: { key: 'k' }, text: 'x' }), 'stamp');
  assert.equal(heldTextStep({ held: { key: 'k', text: 'x' }, text: 'x' }), 'keep');
  assert.equal(heldTextStep({ held: { key: 'k', text: 'x' }, text: 'xy' }), 'drop');
  assert.equal(releaseHeldSubmitStep({ held: null, key: 'k' }), 'none');
  assert.equal(releaseHeldSubmitStep({ held: { targetKey: 'j' }, key: 'k' }), 'wait');
  assert.equal(releaseHeldSubmitStep({ held: { targetKey: 'k' }, key: 'k', disabled: true }), 'wait');
  assert.equal(releaseHeldSubmitStep({ held: { targetKey: 'k' }, key: 'k', inFlight: true }), 'wait');
  assert.equal(releaseHeldSubmitStep({ held: { targetKey: 'k' }, key: 'k' }), 'release');
  assert.equal(inFlightSubmitStep({ inFlight: null, text: 'a' }), 'send');
  assert.equal(inFlightSubmitStep({ inFlight: { text: 'a' }, text: 'a' }), 'refuse', 'the text in flight again');
  assert.equal(inFlightSubmitStep({ inFlight: { text: 'a' }, text: '', empty: true }), 'refuse', 'an empty composer');
  assert.equal(inFlightSubmitStep({ inFlight: { text: 'a' }, text: 'b', machine: true }), 'refuse', 'a machine send');
  assert.equal(inFlightSubmitStep({ inFlight: { text: 'a' }, text: 'b' }), 'hold');
  assert.equal(heldSubmitQueued({ current: null }), false);
  assert.equal(heldSubmitQueued({ current: { key: 'k' } }), true);
});

// The host's held start (main.jsx heldStart + the bump that re-renders the busy Send and re-runs the settle effect).
function host() {
  const heldStart = { current: null }, sent = [];
  let revision = 0;
  return { heldStart, sent, bump: () => { revision += 1; }, get revision() { return revision; }, send: async (opts) => { sent.push(opts); } };
}

test('rule 1: an edit while a Home start waits for the branch check drops it; the unchanged draft goes out', () => {
  const edited = host();
  assert.equal(holdStartWhileBranchCheck({ current: null, pending: true, priority: 'later', key: 'K', heldStart: edited.heldStart, bumpHeldStart: edited.bump }), true);
  assert.equal(trackHeldStartText({ heldStart: edited.heldStart, text: 'start this' }), 'stamp');
  assert.equal(settleHeldStart({ heldStart: edited.heldStart, pending: true, key: 'K', branchSwitch: null, send: edited.send }), 'wait');
  assert.equal(trackHeldStartText({ heldStart: edited.heldStart, text: 'start this!' }), 'drop');
  assert.equal(settleHeldStart({ heldStart: edited.heldStart, pending: false, key: 'K', branchSwitch: null, send: edited.send }), 'none');
  assert.deepEqual(edited.sent, [], 'the edited draft stays unsent');

  const kept = host();
  holdStartWhileBranchCheck({ current: null, pending: true, priority: 'later', key: 'K', heldStart: kept.heldStart, bumpHeldStart: kept.bump });
  trackHeldStartText({ heldStart: kept.heldStart, text: 'start this' });
  assert.equal(trackHeldStartText({ heldStart: kept.heldStart, text: 'start this' }), 'keep');
  assert.equal(settleHeldStart({ heldStart: kept.heldStart, pending: false, key: 'K', branchSwitch: null, send: kept.send }), 'release');
  assert.deepEqual(kept.sent, [{ priority: 'later' }]);
});

test('rule 2: a submit of other text while a send is in flight is held, waits for the send, then goes out once', () => {
  const h = host(), key = 'S';
  const inFlight = { text: 'first' };
  assert.equal(holdSubmitWhileInFlight({ inFlight, priority: 'next', key, text: 'first', heldStart: h.heldStart, bumpHeldStart: h.bump }), 'refuse');
  assert.equal(h.heldStart.current, null);
  assert.equal(holdSubmitWhileInFlight({ inFlight, priority: 'next', key, text: 'second', heldStart: h.heldStart, bumpHeldStart: h.bump }), 'hold');
  assert.deepEqual(h.heldStart.current, { priority: 'next', key, text: 'second' });
  assert.equal(h.revision, 1, 'the busy Send re-renders');
  assert.equal(heldSubmitQueued(h.heldStart), true);
  // The text is stamped already: the same draft keeps it, the settle effect waits while the send runs.
  assert.equal(trackHeldStartText({ heldStart: h.heldStart, text: 'second' }), 'keep');
  assert.equal(heldStartReleaseWaits({ heldStart: h.heldStart, pending: false, key, inFlight: true }), true);
  assert.equal(heldStartReleaseWaits({ heldStart: h.heldStart, pending: false, key, disabled: true }), true);
  // The send is over: the settle effect releases it, once.
  assert.equal(heldStartReleaseWaits({ heldStart: h.heldStart, pending: false, key }), false);
  assert.equal(settleHeldStart({ heldStart: h.heldStart, pending: false, key, branchSwitch: null, send: h.send }), 'release');
  assert.deepEqual(h.sent, [{ priority: 'next' }]);
  assert.equal(settleHeldStart({ heldStart: h.heldStart, pending: false, key, branchSwitch: null, send: h.send }), 'none');
  assert.equal(h.sent.length, 1);
});

test('rule 2: an edit, another session, or a failed send drops the held submit; a drop is never held back', () => {
  const edited = host();
  holdSubmitWhileInFlight({ inFlight: { text: 'a' }, priority: 'next', key: 'S', text: 'b', heldStart: edited.heldStart, bumpHeldStart: edited.bump });
  assert.equal(trackHeldStartText({ heldStart: edited.heldStart, text: 'b2' }), 'drop');
  assert.equal(edited.heldStart.current, null);

  const moved = host();
  holdSubmitWhileInFlight({ inFlight: { text: 'a' }, priority: 'next', key: 'S', text: 'b', heldStart: moved.heldStart, bumpHeldStart: moved.bump });
  assert.equal(heldStartReleaseWaits({ heldStart: moved.heldStart, pending: false, key: 'T', inFlight: true }), false, 'the key drop is not gated');
  assert.equal(settleHeldStart({ heldStart: moved.heldStart, pending: false, key: 'T', branchSwitch: null, send: moved.send }), 'drop');
  assert.deepEqual(moved.sent, []);

  const failed = host();
  holdSubmitWhileInFlight({ inFlight: { text: 'a' }, priority: 'next', key: 'S', text: 'b', heldStart: failed.heldStart, bumpHeldStart: failed.bump });
  assert.equal(dropHeldSubmit({ heldStart: failed.heldStart, bumpHeldStart: failed.bump }), true);
  assert.equal(failed.revision, 2);
  assert.equal(dropHeldSubmit({ heldStart: failed.heldStart, bumpHeldStart: failed.bump }), false, 'nothing held: no bump');
  assert.equal(failed.revision, 2);
});

test('wiring: main.jsx stamps / drops before the settle effect, holds in send(), clears in finally, drops on failure', async () => {
  const jsx = await fs.readFile(new URL('../src/main.jsx', import.meta.url), 'utf8');
  const track = '    if (trackHeldStartText({ heldStart, text: draft }) === "drop") bumpHeldStart();\n  }, [draft, heldRevision]);';
  const gate = 'if (heldStartReleaseWaits({ heldStart, pending: startBranchCheckPending(), key: heldStartKeyNow(), branchSwitch, disabled: !boot?.connected || loading, inFlight: sending || actionPending })) return;';
  const settle = 'settleHeldStart({ heldStart, pending: startBranchCheckPending(), key: heldStartKeyNow(), branchSwitch, send });';
  for (const needle of [track, gate, settle,
    'if (holdSubmitWhileInFlight({ inFlight: sendInFlight.current, priority, key: heldStartKeyNow(), text: draft, empty: !draft && !attachments.length, heldStart, bumpHeldStart }) !== "send") return;',
    'if (!stay) { setSending(true); sendInFlight.current = inFlight; }',
    '} else { if (sendInFlight.current === inFlight) sendInFlight.current = null; setSending(false); }',
    'submitHeld={heldSubmitQueued(heldStart)}',
    'holdWhileSending={!!sendInFlight.current && !actionPending}',
  ]) assert.equal(occurrences(jsx, needle), 1, needle);
  assert.ok(jsx.indexOf(track) < jsx.indexOf(gate) && jsx.indexOf(gate) < jsx.indexOf(settle), 'stamp, then gate, then settle');
  assert.equal(occurrences(jsx, 'dropHeldSubmit({ heldStart, bumpHeldStart });'), 2, 'a failed send and text put back');
  const composer = await fs.readFile(new URL('../src/source-composer.jsx', import.meta.url), 'utf8');
  assert.equal(occurrences(composer, '(!sending || holdWhileSending) && editable'), 1);
  assert.equal(occurrences(composer, 'submitQueued={sending || submitHeld}'), 1);
});
