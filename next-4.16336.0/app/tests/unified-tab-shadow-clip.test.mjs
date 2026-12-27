import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const readSrc = (rel) => fs.readFileSync(path.join(ROOT, 'src', rel), 'utf8');

function extractRuleBody(css, selector) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`${escaped}\\s*\\{([^}]*)\\}`, 'm');
  const match = css.match(re);
  return match ? match[1] : null;
}

test('SourceUnifiedTabBar .sut-strip reserves vertical and horizontal padding so active tab box-shadow is not clipped by overflow-x: auto', () => {
  const css = readSrc('source-unified-tabs.css');
  const strip = extractRuleBody(css, '.sut-strip');
  assert.ok(strip, '.sut-strip rule exists');

  // CSS forces overflow-y: auto/hidden whenever overflow-x: auto is set; zero block padding clips
  // .sut-tab[data-selected]'s outer box-shadow (0 0 1px ..., 0 1px 3px ...) flat at top and bottom.
  assert.doesNotMatch(strip, /padding-block\s*:\s*0\b/, '.sut-strip must not zero out block padding');
  const padMatch = strip.match(/\bpadding\s*:\s*(\d+)px\s+(\d+)px\s*;/);
  assert.ok(padMatch, '.sut-strip sets explicit block and inline shadow clearance padding');
  const padBlock = Number(padMatch[1]);
  const padInline = Number(padMatch[2]);
  assert.ok(padBlock >= 5, `block padding (${padBlock}px) covers 1px y-offset + 3px blur radius`);
  assert.ok(padInline >= 4, `inline padding (${padInline}px) covers 3px blur radius at strip ends`);

  const marginMatch = strip.match(/\bmargin\s*:\s*-(\d+)px\s+-(\d+)px\s*;/);
  assert.ok(marginMatch, '.sut-strip compensates padding with matching negative margin to preserve layout');
  assert.equal(Number(marginMatch[1]), padBlock);
  assert.equal(Number(marginMatch[2]), padInline);
});

test('SourceViewTabBar selected tab overrides overflow-clip so underlay --pane-tab-shadow is visible', () => {
  const css = readSrc('source-view-tabs.css');
  const selected = extractRuleBody(css, '.source-view-tabs [data-vtb-id][data-selected]');
  assert.ok(selected, '.source-view-tabs [data-vtb-id][data-selected] rule exists');
  assert.match(selected, /\boverflow\s*:\s*visible\s*;/);
});
