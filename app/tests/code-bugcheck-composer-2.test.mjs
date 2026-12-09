// code-bugcheck-20261208 composer-2: a persisted draft's folder chip (Add › Add folder) survives a restore — main.cjs
// inspectAttachments (its source, run as is) hands a folder back as one, so the draft keeps it and the next write too.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
const A = await import('../src/composer-attachments-model.mjs');
const D = await import('../src/composer-draft-store.mjs');

function inspectAttachments() {
  const src = fs.readFileSync(new URL('../electron/main.cjs', import.meta.url), 'utf8');
  const start = src.indexOf('async function inspectAttachments(paths)'), end = src.indexOf('async function stageAttachment(payload)');
  const mime = src.match(/const MIME_BY_EXTENSION = (\{[^\n]*\});/)[1];
  const ctx = { fs, path };
  vm.createContext(ctx);
  vm.runInContext(`const MIME_BY_EXTENSION = ${mime};\n${src.slice(start, end)}\nthis.inspect = inspectAttachments;`, ctx);
  return ctx.inspect;
}

test('a draft with a file and a folder chip comes back with both, and is stored with both again', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cb-c2-')), work = path.join(tmp, 'work');
  try {
    fs.mkdirSync(path.join(work, 'sub'), { recursive: true });
    fs.writeFileSync(path.join(work, 'notes.txt'), 'hi');
    let entries = A.stageFiles([], [{ name: 'notes.txt', path: path.join(work, 'notes.txt'), type: '' }], { imagesAllowed: true }).entries;
    entries = A.stageFiles(entries, [{ name: 'sub', path: path.join(work, 'sub'), type: '', isDirectory: true }], { imagesAllowed: true }).entries;
    const store = new Map();
    const storage = { get length() { return store.size; }, key: (i) => [...store.keys()][i] ?? null, getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
    const key = D.draftKey('S1');
    D.persistDraft(storage, key, { text: 'draft', attachments: entries, mentions: [] });
    const stored = D.readPersistedDraft(storage, key);
    const inspected = JSON.parse(JSON.stringify(await inspectAttachments()(stored.attachments.filter((entry) => entry.kind !== 'snippet').map((ref) => ref.path))));
    assert.deepEqual(inspected.map((file) => [file.name, file.isDirectory === true]), [['notes.txt', false], ['sub', true]]);
    const restored = A.stageFiles([], inspected, { imagesAllowed: true }).entries;
    assert.deepEqual(restored.map((entry) => [entry.name, entry.kind, entry.isDirectory === true, entry.status]), [['notes.txt', 'file', false, 'ready'], ['sub', 'file', true, 'ready']]);
    D.persistDraft(storage, key, { text: stored.text, attachments: restored, mentions: stored.mentions });
    assert.deepEqual(D.readPersistedDraft(storage, key).attachments.map((ref) => [ref.name, ref.isDirectory === true]), [['notes.txt', false], ['sub', true]]);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});
