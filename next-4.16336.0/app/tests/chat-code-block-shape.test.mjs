// claude-6.28899.6-1to1 chat-14 (r2-fix): src/source-chat-code-block-shape.mjs reproduces 6.28899.6 shared-5 kp / xp / Ov
// and their patterns. The patterns are compared with the official declarations read statically (parsed, never run);
// the two tests are checked on fences of each shape.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { parsers } from '../../tools/node_modules/prettier/plugins/babel.mjs';
import * as official6 from '../scripts/official-6.28899.6.mjs';
import { OFFICIAL_PATTERNS, codeReadsAsTable, codeLinesInOwnDirection, isColumnLayoutLanguage, announceSidewaysScroll, ownDirectionLines, OWN_DIRECTION_LINE }
  from '../src/source-chat-code-block-shape.mjs';

const cooked = (node) => (node.type === 'StringLiteral' ? node.value : node.quasis.map((q) => q.value.cooked).join(''));
async function officialPattern(file, local) {
  const text = await fs.readFile(path.join(official6.ionSource, file), 'utf8');
  for (const node of parsers.babel.parse(text, {}).program.body) {
    if (node.type !== 'VariableDeclaration') continue;
    const d = node.declarations.find((x) => x.id.type === 'Identifier' && x.id.name === local);
    if (!d) continue;
    if (d.init.type === 'RegExpLiteral') return { source: d.init.pattern, flags: d.init.flags };
    // new RegExp([..strings..].join("|"), flags?)
    const [list, flags] = d.init.arguments;
    return { source: list.callee.object.elements.map(cooked).join('|'), flags: flags ? flags.value : '' };
  }
  throw Error(`${file}#${local} not found`);
}

test('ported patterns equal the 6.28899.6 declarations', async () => {
  for (const [ref, mine] of Object.entries(OFFICIAL_PATTERNS)) {
    const [file, local] = ref.split('#');
    const theirs = await officialPattern(file, local);
    assert.equal(mine.source, new RegExp(theirs.source, theirs.flags).source, ref);
    assert.equal(mine.flags, theirs.flags, ref);
  }
});

test('kp: a plain-text table reads as a table, prose and code do not', () => {
  assert.equal(codeReadsAsTable('Name     Size    Owner\nalpha    12 KB   ana\nbeta     3 KB    bo\n'), true);
  assert.equal(codeReadsAsTable('┌──────┬──────┐\n│ a    │ b    │\n└──────┴──────┘'), true);
  assert.equal(codeReadsAsTable('| a | b |\n|---|---|\n| 1 | 2 |'), true);
  assert.equal(codeReadsAsTable('just one line of text'), false);
  assert.equal(codeReadsAsTable('This is a sentence that goes on for a while.\nAnd another sentence that is also quite long here.\nThird long line of plain prose text right here.'), false);
  assert.equal(codeReadsAsTable('const a = 1;\nconst b = 2;'), false);
});

test('xp: plain-text RTL prose keeps each line in its own direction', () => {
  assert.equal(codeLinesInOwnDirection('שלום עולם\nזו שורה שנייה', ''), true);
  assert.equal(codeLinesInOwnDirection('مرحبا بالعالم', 'text'), true);
  assert.equal(codeLinesInOwnDirection('שלום עולם', 'python'), false);
  assert.equal(codeLinesInOwnDirection('hello world', ''), false);
  assert.equal(codeLinesInOwnDirection('x = "שלום"', ''), false);
  assert.equal(codeLinesInOwnDirection('', ''), false);
});

test('Ov: one span per line, newline kept, dir=auto', () => {
  assert.deepEqual(ownDirectionLines('a\nb\n'), ['a\n', 'b\n']);
  assert.deepEqual(OWN_DIRECTION_LINE, { dir: 'auto', className: 'block text-start', 'data-code-line-group': '' });
});

test('web-live-482626c0a9: wideBox table relaxation (shared-970#ba), plaintext/plain + inline # guard (shared-31#vw/#eE/#Rb), sideways scroll a11y (shared-55#hp)', () => {
  // wideBox: a >=75-char box-drawn diagram relaxes non-table prose line limit from 80 to 100 chars.
  const wideRow = '┌──────────────────────────┬──────────────────────────┬────────────────────────┐';
  const midRow = '│ Service A                │ Service B                │ Storage                │';
  const note85 = 'Note: this diagram caption has eighty-eight characters in total to test wideBox width.';
  assert.ok(note85.length > 80 && note85.length <= 100);
  assert.equal(codeReadsAsTable(`${wideRow}\n${midRow}\n${note85}\n${wideRow}`), true);

  // plaintext / plain languages now accepted for RTL own-direction prose; inline # comment rejected.
  assert.equal(codeLinesInOwnDirection('שלום עולם\nזו שורה שנייה', 'plaintext'), true);
  assert.equal(codeLinesInOwnDirection('مرحبا بالعالم', 'plain'), true);
  assert.equal(codeLinesInOwnDirection('שלום עולם # הערה', 'plaintext'), false);

  // COLUMN_LAYOUT_LANGUAGES (shared-31#Rb)
  for (const lang of ['text', 'txt', 'plaintext', 'plain', 'ascii', 'diagram', 'tree', 'output'])
    assert.equal(isColumnLayoutLanguage(lang), true, lang);
  for (const lang of ['', 'python', 'javascript', 'json'])
    assert.equal(isColumnLayoutLanguage(lang), false, lang);

  // announceSidewaysScroll (shared-55#hp): sets role="group" + aria-label on focus and clears on blur.
  const attrs = new Map();
  let blurHandler = null;
  const el = {
    hasAttribute: (k) => attrs.has(k),
    setAttribute: (k, v) => attrs.set(k, v),
    removeAttribute: (k) => attrs.delete(k),
    addEventListener: (ev, fn) => { if (ev === 'blur') blurHandler = fn; },
  };
  announceSidewaysScroll(el, 'Code, scrolls sideways');
  assert.equal(attrs.get('role'), 'group');
  assert.equal(attrs.get('aria-label'), 'Code, scrolls sideways');
  blurHandler();
  assert.equal(attrs.has('role'), false);
  assert.equal(attrs.has('aria-label'), false);
});
