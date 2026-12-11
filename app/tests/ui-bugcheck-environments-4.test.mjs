// ui-bugcheck-20261209 environments-4: "Edit local environment" fills its textarea with serializeEnvironment(stored) and
// saves parseEnvironmentText(text). A value holding both ' and " (JSON with an apostrophe) or ' and a literal \n was
// written as "…" with \" escapes the parser never undoes, so every open-and-save added a layer of backslashes.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseEnvironmentText, serializeEnvironment, validateEnvironmentText,
} from '../electron/prefs/local-environment.mjs';

// The dialog's round trip: open (serialize) → Save changes (strict validate, then parse).
function openAndSave(values, extra = '') {
  const text = serializeEnvironment(values) + extra;
  assert.equal(validateEnvironmentText(text, { checkManagedVars: true }), undefined, `textarea refused:\n${text}`);
  return parseEnvironmentText(text);
}

test('environments-4: a value with both quote kinds survives repeated open-and-save unchanged', () => {
  const stored = { HEADERS_JSON: `{"x-team":"it's me"}`, B: '1' };
  let current = stored;
  for (let round = 1; round <= 3; round++) {
    current = openAndSave(current, `\nC${round}=2`);
    assert.equal(current.HEADERS_JSON, stored.HEADERS_JSON, `round ${round}`);
    assert.deepEqual(JSON.parse(current.HEADERS_JSON), { 'x-team': "it's me" });
  }
});

test("environments-4: ' together with a literal \\n or \\r stays literal", () => {
  const values = { P: "it's C:\\new", R: "it's C:\\repo", BOTH: `it's "q" in C:\\new` };
  assert.deepEqual(openAndSave(values), values);
});

test('environments-4: values the source already wrote keep their form', () => {
  assert.equal(serializeEnvironment({ A: 'production', B: 'a#b', C: "it's", D: 'say "hi"' }),
    "A=production\nB='a#b'\nC=\"it's\"\nD='say \"hi\"'");
  assert.equal(serializeEnvironment({ J: `{"a":"it's"}` }), 'J=`{"a":"it\'s"}`');
});

test('environments-4: every value the dialog can save reads back the same after reopening (seeded fuzz)', () => {
  let seed = 20261209;
  const random = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  const alphabet = ['a', 'b', ' ', "'", '"', '`', '\\', 'n', 'r', '\n', '$', '#', '=', '{', '}'];
  let checked = 0;
  for (let i = 0; i < 4000; i++) {
    const length = 1 + Math.floor(random() * 10);
    let body = '';
    for (let j = 0; j < length; j++) body += alphabet[Math.floor(random() * alphabet.length)];
    const quote = ['', "'", '"', '`'][Math.floor(random() * 4)];
    const text = `K=${quote}${body}${quote}\nZ=1`;
    if (validateEnvironmentText(text, { checkManagedVars: true }) !== undefined) continue;
    const saved = parseEnvironmentText(text);
    assert.deepEqual(openAndSave(saved), saved, `typed ${JSON.stringify(text)}`);
    assert.deepEqual(openAndSave(openAndSave(saved)), saved, `second reopen of ${JSON.stringify(text)}`);
    checked++;
  }
  assert.ok(checked > 1000, `only ${checked} samples saved`);
});
