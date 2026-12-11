// D-06 (ui-display-bugcheck-20261210): the Files unified tab strip and its "+" menu rendered an empty 16px icon slot
// for Changes / Terminal / Plan because the names ("FileDiff", "Terminal", "Documentation") are not in the CDS glyph
// table, and CdsIcon silently renders an empty span for unknown names. Official map (ion-dist cc44b66a7 `M`):
// diff → ChangesPlusMinus, terminal → CommandLinePrompt, plan → Checklist.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { UNIFIED_TAB_ICONS, buildUnifiedTabs, unifiedCreateMenuItems } from '../src/unified-tab-bar-model.mjs';

const SHARED_FRAME = fileURLToPath(new URL('../src/generated/cds-core/shared-frame.mjs', import.meta.url));

function cdsGlyphTable() {
  const src = fs.readFileSync(SHARED_FRAME, 'utf8');
  const start = src.indexOf('icons: {');
  assert.ok(start > 0, 'CDS glyph table found in shared-frame.mjs');
  const end = src.indexOf('\n  }', start);
  const table = new Map();
  for (const m of src.slice(start, end).matchAll(/^\s+([A-Za-z0-9_]+): (\d+),?$/gm)) table.set(m[1], Number(m[2]));
  assert.ok(table.size > 100, `glyph table parsed (${table.size} names)`);
  return table;
}

test('D-06: Changes / Terminal / Plan use the official CDS icon names', () => {
  assert.equal(UNIFIED_TAB_ICONS.changes, 'ChangesPlusMinus');
  assert.equal(UNIFIED_TAB_ICONS.terminal, 'CommandLinePrompt');
  assert.equal(UNIFIED_TAB_ICONS.plan, 'Checklist');
});

test('D-06: every unified tab and "+" menu icon resolves to a real CDS glyph', () => {
  const glyphs = cdsGlyphTable();
  const tabs = buildUnifiedTabs({
    openPanes: new Set(['preview', 'tasks', 'changes', 'terminal', 'plan']),
    fileTabs: [{ path: 'docs/a.md', preview: false }],
    includeNewTab: false,
  });
  const newTab = buildUnifiedTabs({ openPanes: new Set(), includeNewTab: true });
  const menu = unifiedCreateMenuItems({ canOpenPlan: true });
  assert.deepEqual(menu.map((i) => i.kind), ['preview', 'tasks', 'files', 'changes', 'terminal', 'plan']);
  const used = [
    ...tabs.map((tab) => [`tab ${tab.id}`, tab.icon]),
    ...newTab.map((tab) => [`tab ${tab.id}`, tab.icon]),
    ...menu.map((item) => [`menu ${item.kind}`, item.icon]),
    ...Object.entries(UNIFIED_TAB_ICONS).map(([k, v]) => [`UNIFIED_TAB_ICONS.${k}`, v]),
  ];
  const missing = used.filter(([, name]) => !glyphs.has(name));
  assert.deepEqual(missing, [], 'icon names missing from the CDS glyph table render as an empty span');
  const byId = Object.fromEntries(tabs.map((tab) => [tab.id, tab.icon]));
  assert.equal(byId['pane:changes'], 'ChangesPlusMinus');
  assert.equal(byId['pane:terminal'], 'CommandLinePrompt');
  assert.equal(byId['pane:plan'], 'Checklist');
});
