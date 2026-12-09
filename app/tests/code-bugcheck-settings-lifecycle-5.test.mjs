// code-bugcheck-20261208 settings-lifecycle-5: "Quit anyway" / "Wait for DeepSeek" let one quit through; when Keep
// editing holds that quit, the next ⌘Q with a session still working asks again instead of quitting at once.
import test from 'node:test';
import assert from 'node:assert/strict';
import { tick, world } from './code-bugcheck-settings-lifecycle-common.mjs';

test('Keep editing after "Quit anyway" leaves the work guard asking at the next quit', async () => {
  const w = world();
  w.dirty = ['a.txt'];
  w.fileAnswers = [1, 0]; // Discard, then (after Quit anyway re-quits) Keep editing
  w.workAnswers = [0]; // Quit anyway
  w.app.quit(); await tick();
  assert.equal(w.quitDone, false);
  assert.deepEqual(w.workDialogs, ['DeepSeek is still working']);
  w.dirty = [];
  w.workAnswers = [2]; // Cancel
  w.app.quit(); await tick();
  assert.equal(w.workDialogs.length, 2, 'asked again while the session still works');
  assert.equal(w.quitDone, false);
  assert.equal(w.shutdown.state, 'idle');
});

test('Keep editing when "Wait for DeepSeek" quits by itself leaves the work guard asking at the next quit', async () => {
  const w = world();
  w.dirty = ['b.txt'];
  w.fileAnswers = [1, 0];
  w.workAnswers = [1]; // Wait for DeepSeek
  w.app.quit(); await tick();
  assert.equal(w.quitGuard.waiting, true);
  w.setRunning(0); await tick();
  assert.equal(w.quitDone, false, 'Keep editing held the automatic quit');
  w.dirty = []; w.setRunning(1);
  w.app.quit(); await tick();
  assert.equal(w.workDialogs.length, 2);
  assert.equal(w.quitDone, false);
});
