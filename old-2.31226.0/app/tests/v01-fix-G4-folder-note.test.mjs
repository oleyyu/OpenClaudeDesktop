// v0.1 fix G4 (port of next-4.16336.0 code-bugcheck-composer-1): the "Additional workspace directories for this task"
// part composerInput adds to a session with extra folders is context for the model: the user bubble, the queue
// preview, Edit in composer, Rewind (which puts the message back in the composer) and a restored steer leave it out.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const Q = await import('../src/queued-messages-model.mjs');
const A = await import('../src/composer-attachments-model.mjs');
const S = await import('../src/slash-actions-model.mjs');

const note = { type: 'text', text: `${Q.FOLDER_NOTE_PREFIX}/tmp/other-folder`, text_elements: [] };
const input = [{ type: 'text', text: 'queued message text', text_elements: [] }, note];

test('Edit in composer and the queue preview keep only the user’s words', () => {
  assert.equal(Q.editableDraft({ input }).text, 'queued message text');
  assert.equal(Q.previewText(input), 'queued message text');
  assert.equal(Q.steerInputText(input), 'queued message text');
});

test('the transcript bubble (shownUserItem / shownUserItems) leaves the folder note out', () => {
  const item = { type: 'userMessage', id: 'u1', content: input };
  assert.deepEqual(A.shownUserItem(item).content.map((part) => part.text), ['queued message text']);
  const [shown] = A.shownUserItems([item]);
  assert.deepEqual(shown.content.map((part) => part.text), ['queued message text']);
  // A steer still counts as landed once the transcript shows it (both sides without the note).
  assert.equal(Q.steerTextCount([shown], Q.steerInputText(input)), 1);
  assert.equal(Q.steerTextCount([item], Q.steerInputText(input)), 1);
});

test('Rewind to here puts only the user’s words back in the composer', () => {
  const item = { type: 'userMessage', id: 'u1', turnId: 't1', content: input };
  assert.deepEqual(S.rewindChoices(A.shownTurns([{ id: 't1', items: [item] }])), [{ id: 't1', text: 'queued message text' }]);
});

test('composerInput writes the note with the shared prefix the readers recognise', () => {
  const main = fs.readFileSync(new URL('../src/main.jsx', import.meta.url), 'utf8');
  assert.match(main, /\.\.\.\(additionalFolders\.length \? \[\{ type: "text", text: FOLDER_NOTE_PREFIX \+ additionalFolders\.join\("\\n"\), text_elements: \[\] \}\] : \[\]\),/);
  assert.equal(Q.FOLDER_NOTE_PREFIX, 'Additional workspace directories for this task:\n');
});
