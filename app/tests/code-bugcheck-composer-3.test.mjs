// code-bugcheck-20261208 composer-3: Home's persisted draft comes back at boot with its snippets (Excerpt / Quote), not
// only its text, so the next debounced write doesn't store it without them. (GUI check:
// analysis/code-bugcheck-20261208/fixes/g4-sidebar/probes/composer-3-probe.mjs.)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

test('the boot restore of the Home draft sets its snippet attachments with its text and mentions', () => {
  const main = fs.readFileSync(new URL('../src/main.jsx', import.meta.url), 'utf8');
  const from = main.indexOf('const stored = restorePersistedDraft(homeDraftKey);');
  assert.ok(from > 0);
  const branch = main.slice(from, main.indexOf('\n    }', from));
  assert.match(branch, /if \(stored\) \{ liveComposer\.current = stored; setDraft\(stored\.text\); setAttachments\(stored\.attachments\); setMentions\(stored\.mentions\); \}/);
  // restorePersistedDraft hands back the snippets as the attachments (file refs are staged separately and merged in
  // with a functional update, after these are set).
  const restore = main.slice(main.indexOf('function restorePersistedDraft(key) {'), main.indexOf('function rehydrateDraftAttachments('));
  assert.match(restore, /return \{ text: stored\.text, mentions: stored\.mentions, attachments: snippets \};/);
  assert.match(main.slice(main.indexOf('function rehydrateDraftAttachments(')), /setAttachments\(stage\(files\)\)/);
});
