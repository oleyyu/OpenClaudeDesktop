import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { createDragPinHintStore, dragPinHintContext } from '../src/drag-pin-hint-model.mjs';

// 0.3 → 0.1 port (code lane; after port-v02): shared-52 maybeShowDragPinHint's four "don't show" facts — collapsed, docked beside Computer
// Use (isCuDocked), a narrow viewport (isNarrowViewport) and a drawer route (isRouteDrilldown) — from the host sidebar.
const memory = () => { const map = new Map(); return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, String(v)) }; };

test('dragPinHintContext maps the sidebar props onto shared-52 fields; the host has no drawer routes', () => {
  assert.deepEqual(dragPinHintContext({}), { collapsed: false, isCuDocked: false, isNarrowViewport: false, isRouteDrilldown: false });
  assert.deepEqual(dragPinHintContext({ collapsed: 1, narrowViewport: true, cuDocked: true }),
    { collapsed: true, isCuDocked: true, isNarrowViewport: true, isRouteDrilldown: false });
  assert.equal(dragPinHintContext({ routeDrilldown: true }).isRouteDrilldown, true);
});

test('a menu pin shows the coachmark only when none of the four facts holds; a suppressed ask is not "seen"', () => {
  for (const facts of [{ collapsed: true }, { cuDocked: true }, { narrowViewport: true }, { routeDrilldown: true }]) {
    const storage = memory(), store = createDragPinHintStore({ storage: () => storage });
    store.maybeShowDragPinHint(dragPinHintContext(facts));
    assert.equal(store.getShown(), false, JSON.stringify(facts));
    assert.equal(store.getState().seenDragPinHint, false, 'still unseen: the next pin in a wide sidebar shows it');
    store.maybeShowDragPinHint(dragPinHintContext({}));
    assert.equal(store.getShown(), true);
  }
});

test('wiring: main.jsx hands the sidebar the narrow viewport (0.1 has no Computer Use dock); the menu pin asks with all four facts', async () => {
  const main = await fs.readFile(new URL('../src/main.jsx', import.meta.url), 'utf8');
  assert.ok(main.includes('narrowViewport={narrowViewport}'));
  assert.ok(!main.includes('cuDocked='), 'cuDocked stays at its false default');
  const sidebar = await fs.readFile(new URL('../src/source-sidebar.jsx', import.meta.url), 'utf8');
  assert.ok(sidebar.includes('collapsed, narrowViewport = false, cuDocked = false, onCollapse,'));
  assert.ok(sidebar.includes('if (args[0] === "pin") dragPinHintStore.maybeShowDragPinHint(dragPinHintContext({ collapsed, narrowViewport, cuDocked }));'));
});
