// ui-display-bugcheck 12-10, group g4-menus: D-04 (composer popups on the official popover surface in dark) and
// D-10 (a launch's first session menu near the bottom clipped "Continue in").
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { positionMenu } from '../src/menu-model.mjs';

const src = (name) => fs.readFileSync(path.join(import.meta.dirname, '..', 'src', name), 'utf8');

test('D-04: every SourceMenu portal carries the inline --cds-page-bg: var(--cds-surface-3), not only official-density ones', () => {
  const menu = src('source-menu.jsx');
  const line = menu.split('\n').find((row) => /const portalStyle = /.test(row));
  assert.ok(line, 'portalStyle declared');
  // The official CSS rule [data-cds-portal][style*="var(--cds-surface-3)"] keys on this inline value.
  assert.match(line, /"--cds-page-bg": "var\(--cds-surface-3\)"/);
  assert.doesNotMatch(line, /officialPortal \?/, 'the surface is not gated on officialPortal');
  // Density stays as it was: compact unless the root names one.
  assert.match(menu, /const menuDensity = density \?\? parentTree\?\.density \?\? "compact";/);
});

test('D-04: the usage popover portal carries the popover surface style', () => {
  const popover = src('source-popover.jsx');
  assert.match(popover, /className="sp-portal cds-root" data-cds-portal=""[^\n]*\n\s*style=\{\{ "--cds-portal-z": layer\.z, "--cds-layer-base": layer\.layerBase, "--cds-page-bg": "var\(--cds-surface-3\)" \}\}/);
});

test('D-04: the @ mention list and the / slash menu sit on [data-surface=popover]', () => {
  const mention = src('source-mention-dropdown.jsx');
  assert.match(mention, /className="cds-root smd-positioner"[^>]*data-surface="popover"/);
  assert.match(mention, /"--cds-page-bg": "var\(--cds-surface-3\)"/);
  const slash = src('source-slash-menu.jsx');
  assert.match(slash, /className="source-slash-menu cds-root" data-surface="popover"/);
  assert.match(slash, /'--cds-page-bg':'var\(--cds-surface-3\)'/);
});

test('D-04: the official stylesheet maps those hooks to the popover surface', () => {
  const dir = path.join(import.meta.dirname, '..', 'public', 'assets', 'v1');
  const css = fs.readdirSync(dir).filter((name) => name.endsWith('.css')).map((name) => fs.readFileSync(path.join(dir, name), 'utf8')).join('\n');
  const at = css.indexOf('[data-cds-portal][style*="var(--cds-surface-3)"]');
  assert.ok(at >= 0, 'portal inline-style hook present');
  const rule = css.slice(at, css.indexOf('}', at) + 1);
  assert.match(rule, /\[data-surface=popover\]/);
  assert.match(rule, /\{--cds-surface-3:var\(--cds-surface-popover\)\}$/);
});

test('D-10: the menu positioner measures the popup unclamped before choosing a side', () => {
  const menu = src('source-menu.jsx');
  assert.match(menu, /^const UNCLAMPED_MEASURE_HEIGHT = \d{5,};$/m, 'constant defined at module level');
  const place = menu.slice(menu.indexOf('const place = () => {'), menu.indexOf('place();\n    const observer'));
  const unclamp = place.indexOf('positioner.style.setProperty("--available-height", `${UNCLAMPED_MEASURE_HEIGHT}px`)');
  const measure = place.indexOf('const size = (hold ? positioner : popup).getBoundingClientRect()');
  const clampAgain = place.indexOf('positioner.style.setProperty("--available-height", `${result.availableHeight}px`)');
  assert.ok(unclamp >= 0 && measure > unclamp && clampAgain > measure, 'unclamp → measure → set the real available height');
});

test('D-10: a 346px menu with 327px below and more above flips to the top (the grown session menu)', () => {
  const viewport = { width: 1324, height: 847 };
  const anchor = { left: 68, right: 68, top: 517, bottom: 517, width: 0, height: 0 };
  const grown = positionMenu({ anchor, size: { width: 229, height: 346 }, viewport, sideOffset: -5, alignOffset: 2 });
  assert.equal(grown.side, 'top');
  assert.ok(grown.top + 346 <= viewport.height - 8);
  // Measured at the old clamp (327 = spaceBelow) it never flipped: the bug the unclamped measure removes.
  assert.equal(positionMenu({ anchor, size: { width: 229, height: 327 }, viewport, sideOffset: -5, alignOffset: 2 }).side, 'bottom');
});

test('D-10: the cores list behind "Continue in" is fetched on connect, not only when a core was added', () => {
  const main = src('main.jsx');
  assert.match(main, /useEffect\(\(\) => \{ if \(boot\?\.connected\) void loadMoveCores\(\)\.catch\(\(\) => \{\}\); \}/);
  assert.doesNotMatch(main, /if \(boot\?\.connected && sidebarCores\.length\) void loadMoveCores\(\)/);
});
