// code-bugcheck-20261208 composer-4: a code block's "Run in terminal and send output" (and a '!command') sends the
// command's output alone — the composer's unsent snippets, attachments, mentions or Saved draft neither go with it nor
// leave the composer. (GUI check: analysis/code-bugcheck-20261208/fixes/g4-sidebar/probes/composer-4-probe.mjs.)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const main = fs.readFileSync(new URL('../src/main.jsx', import.meta.url), 'utf8');
const body = (name) => { const from = main.indexOf(`function ${name}(`); assert.ok(from > 0, name); return main.slice(from, main.indexOf('\n  }\n', from)); };

test('sendShellOutput builds its input from the output text and the folder note only', () => {
  const send = body('sendShellOutput');
  assert.doesNotMatch(send, /composerInput\(/);
  assert.match(send, /input = shellOutputInput\(withInterruptedPreviousNote\(shellOutputMessage\(command, result\), result\)\);/);
  const input = body('shellOutputInput');
  for (const composerState of ['attachments', 'mentions', 'snippetText', 'withHeldText', 'selectedElementInputs', 'attachmentInputs', 'draft'])
    assert.doesNotMatch(input, new RegExp(`\\b${composerState}\\b`), composerState);
  // Evaluated as written: the output text, then the session's additional-folder note.
  const make = new Function('additionalFolders', 'FOLDER_NOTE_PREFIX', `${input}\n}\nreturn shellOutputInput;`);
  assert.deepEqual(make([], 'N:\n')('out'), [{ type: 'text', text: 'out', text_elements: [] }]);
  assert.deepEqual(make(['/a', '/b'], 'N:\n')('out').map((part) => part.text), ['out', 'N:\n/a\n/b']);
});
