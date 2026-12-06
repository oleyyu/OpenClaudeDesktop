// port-v01 (0.3 → 0.1 Code page, send queue; after port-v02-submit-queue): the held submit's edit drop and the hold behind
// a send in flight (src/composer-submit-queue.mjs, after ui-v3's module of the same name). 0.1 had no held submit: a
// submit while a send was in flight was dropped by send()'s `sending` return.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { dropHeldSubmit, heldSubmitQueued, heldTextStep, holdSubmitWhileInFlight, inFlightSubmitStep, releaseHeldSubmitStep,
  settleHeldSubmit, trackHeldSubmitText } from '../src/composer-submit-queue.mjs';

test('model: the text drop, the release gate and the in-flight step', () => {
  assert.equal(heldTextStep({ held: null, text: 'x' }), 'none');
  assert.equal(heldTextStep({ held: { text: 'x' }, text: 'x' }), 'keep');
  assert.equal(heldTextStep({ held: { text: 'x' }, text: 'xy' }), 'drop');
  assert.equal(releaseHeldSubmitStep({ held: null, text: 'x' }), 'none');
  assert.equal(releaseHeldSubmitStep({ held: { text: 'x' }, text: 'y' }), 'drop');
  assert.equal(releaseHeldSubmitStep({ held: { text: 'x' }, text: 'x', disabled: true }), 'wait');
  assert.equal(releaseHeldSubmitStep({ held: { text: 'x' }, text: 'x', inFlight: true }), 'wait');
  assert.equal(releaseHeldSubmitStep({ held: { text: 'x' }, text: 'x' }), 'release');
  assert.equal(inFlightSubmitStep({ inFlight: null, text: 'a' }), 'send');
  assert.equal(inFlightSubmitStep({ inFlight: { text: 'a' }, text: 'a' }), 'refuse', 'the text in flight again');
  assert.equal(inFlightSubmitStep({ inFlight: { text: 'a' }, text: '', empty: true }), 'refuse');
  assert.equal(inFlightSubmitStep({ inFlight: { text: 'a' }, text: 'b', machine: true }), 'refuse');
  assert.equal(inFlightSubmitStep({ inFlight: { text: 'a' }, text: 'b' }), 'hold');
});

test('rule 2: a submit of other text while a send is in flight is held, waits for the send, then goes out once', () => {
  const heldSubmit = { current: null }, sent = [];
  let bumps = 0;
  const bump = () => bumps++;
  assert.equal(holdSubmitWhileInFlight({ inFlight: { text: 'first' }, priority: 'now', text: 'second', heldSubmit, bump }), 'hold');
  assert.deepEqual(heldSubmit.current, { priority: 'now', text: 'second' });
  assert.equal(heldSubmitQueued(heldSubmit), true);
  assert.equal(settleHeldSubmit({ heldSubmit, text: 'second', inFlight: true, release: (held) => sent.push(held), bump }), 'wait');
  assert.equal(settleHeldSubmit({ heldSubmit, text: 'second', disabled: true, release: (held) => sent.push(held), bump }), 'wait');
  assert.equal(settleHeldSubmit({ heldSubmit, text: 'second', release: (held) => sent.push(held), bump }), 'release');
  assert.deepEqual(sent, [{ priority: 'now', text: 'second' }]);
  assert.equal(heldSubmit.current, null);
  assert.equal(settleHeldSubmit({ heldSubmit, text: 'second', release: (held) => sent.push(held), bump }), 'none');
  assert.equal(sent.length, 1, 'released once');
  assert.equal(bumps, 2);
  // Nothing in flight: send() goes on.
  assert.equal(holdSubmitWhileInFlight({ inFlight: null, priority: 'now', text: 'x', heldSubmit, bump }), 'send');
});

test('rule 1: an edit or a failed send drops the held submit; the edited draft stays unsent', () => {
  const heldSubmit = { current: { priority: 'now', text: 'second' } }, sent = [];
  assert.equal(trackHeldSubmitText({ heldSubmit, text: 'second' }), 'keep');
  assert.equal(trackHeldSubmitText({ heldSubmit, text: 'second!' }), 'drop');
  assert.equal(heldSubmit.current, null);
  assert.equal(settleHeldSubmit({ heldSubmit, text: 'second!', release: (held) => sent.push(held) }), 'none');
  assert.deepEqual(sent, []);
  heldSubmit.current = { priority: 'now', text: 'b' };
  let bumped = 0;
  assert.equal(dropHeldSubmit({ heldSubmit, bump: () => bumped++ }), true);
  assert.equal(dropHeldSubmit({ heldSubmit, bump: () => bumped++ }), false);
  assert.equal(bumped, 1);
});

test('wiring: main.jsx tracks edits, holds in send(), clears in finally, drops on failure; the composer shows it busy', async () => {
  const main = await fs.readFile(new URL('../src/main.jsx', import.meta.url), 'utf8');
  assert.match(main, /useEffect\(\(\) => \{ if \(trackHeldSubmitText\(\{ heldSubmit, text: draft \}\) === "drop"\) bumpHeldSubmit\(\); \}, \[draft\]\);/);
  assert.match(main, /settleHeldSubmit\(\{ heldSubmit, text: draft, disabled: !boot\?\.connected \|\| loading, inFlight: !!sendInFlight\.current \|\| sending \|\| actionPending,/);
  assert.match(main, /if \(holdSubmitWhileInFlight\(\{ inFlight: sendInFlight\.current, priority, text: draft,/);
  assert.match(main, /if \(sendInFlight\.current === inFlight\) sendInFlight\.current = null; setSending\(false\);/);
  assert.equal(main.split('dropHeldSubmit({ heldSubmit, bump: bumpHeldSubmit });').length - 1, 2, 'a failed send and a Discard back into the composer');
  assert.match(main, /submitHeld=\{heldSubmitQueued\(heldSubmit\)\}/);
  const composer = await fs.readFile(new URL('../src/source-composer.jsx', import.meta.url), 'utf8');
  assert.match(composer, /submitHeld = false, holdWhileSending = false/);
  assert.match(composer, /\(!sending \|\| holdWhileSending\)/);
});
