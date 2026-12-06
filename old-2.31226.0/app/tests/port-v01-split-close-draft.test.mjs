import test from 'node:test';
import assert from 'node:assert/strict';
import { splitCommand } from '../src/split-close-command.mjs';
import { registerSplitDraft, pendingDiscardDraft, settleDiscardDraft } from '../src/discard-draft-model.mjs';

// 0.3 → 0.1 port (code lane; after port-v02): View › Split View › Close Split View (and ⌃⌘W) close the focused side through
// closeSplitSide, so a side holding an unsent new-session draft asks Discard draft? first (shared-16 bv closePane).

function fakeStore(state) {
  const calls = [];
  return { calls, getState: () => state, close: (side) => { calls.push(['close', side]); }, command: (name) => { calls.push(['command', name]); return true; } };
}
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

test('splitCommand: other commands go to the store; close with no split is not taken', () => {
  const store = fakeStore({ open: false, active: 0 });
  assert.equal(splitCommand(store, 'focus-next'), true);
  assert.deepEqual(store.calls, [['command', 'focus-next']]);
  assert.equal(splitCommand(store, 'close'), false);
  assert.equal(store.calls.length, 1);
});

test('splitCommand close: no draft closes at once; a draft asks and Keep editing leaves the side open', async () => {
  const clean = fakeStore({ open: true, active: 1 });
  assert.equal(splitCommand(clean, 'close'), true);
  await tick();
  assert.deepEqual(clean.calls, [['close', 1]]);

  let discarded = 0;
  const off = registerSplitDraft(2, () => ({ text: 'unsent idea', start() {}, discard() { discarded += 1; } }));
  try {
    const drafty = fakeStore({ open: true, active: 2 });
    assert.equal(splitCommand(drafty, 'close'), true);
    await tick();
    assert.ok(pendingDiscardDraft(), 'the question is open');
    assert.deepEqual(drafty.calls, [], 'nothing closed while it asks');
    settleDiscardDraft(pendingDiscardDraft(), 'cancel');
    await tick();
    assert.deepEqual(drafty.calls, []);
    splitCommand(drafty, 'close');
    await tick();
    settleDiscardDraft(pendingDiscardDraft(), 'discard');
    await tick();
    assert.equal(discarded, 1);
    assert.deepEqual(drafty.calls, [['close', 2]]);
  } finally { off(); }
});

test('wiring: the split view host sends menu commands and the chord through splitCommand', async () => {
  const { readFile } = await import('node:fs/promises');
  const jsx = await readFile(new URL('../src/source-split-view.jsx', import.meta.url), 'utf8');
  assert.ok(jsx.includes('if (event?.kind === "split-view" && SPLIT_COMMANDS.includes(event.command)) splitCommand(store, event.command);'));
  assert.ok(jsx.includes('if (splitCommand(store, command)) event.preventDefault();'));
});
