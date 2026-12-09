// code-bugcheck-20261208 settings-lifecycle-3: a restart (Clear cache and restart, Cowork's Copy and restart) is
// registered with app.relaunch() only once the quit goes ahead; a quit the user cancels (still-working box Cancel, or
// Keep editing) doesn't restart the app at the next plain ⌘Q.
import test from 'node:test';
import assert from 'node:assert/strict';
import { tick, world } from './code-bugcheck-settings-lifecycle-common.mjs';

test('a restart whose quit the user cancels does not restart the app at a later quit', async () => {
  const w = world();
  w.relaunchAfterQuit(); await tick(); // the still-working box → Cancel
  assert.deepEqual(w.workDialogs, ['DeepSeek is still working']);
  assert.equal(w.relaunches, 0);
  w.setRunning(0);
  w.app.quit(); await tick(200);
  assert.equal(w.shutdown.state, 'complete');
  assert.equal(w.relaunches, 0, 'a plain quit later does not relaunch');
});

test('a restart held by Keep editing is dropped too; a restart that goes ahead relaunches once', async () => {
  const held = world();
  held.running = 0; held.dirty = ['c.txt']; held.fileAnswers = [0];
  held.relaunchAfterQuit(); await tick();
  assert.equal(held.fileDialogs, 1);
  held.dirty = [];
  held.app.quit(); await tick(200);
  assert.equal(held.relaunches, 0);

  const ok = world();
  ok.workAnswers = [1]; // Wait for DeepSeek: the restart goes ahead once the work ends
  ok.relaunchAfterQuit(); await tick();
  assert.equal(ok.relaunches, 0);
  ok.setRunning(0); await tick(200);
  assert.equal(ok.shutdown.state, 'complete');
  assert.equal(ok.relaunches, 1);
});
