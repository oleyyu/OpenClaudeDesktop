import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { outputSnapshot, changedOutputs, snapshot, changed, SCAN_ENTRIES, SCAN_STATS, MAX_DELIVERABLES } from '../electron/cowork-runtime/deliverables.mjs';
import * as outputs from '../electron/cowork-runtime/outputs.mjs';

// The outputs folder of a VM-engine session is <the user's folder>/outputs: it keeps every earlier task's files, so the
// scan of one turn has to find what that turn made among them (deliverables.mjs), within a bound.
function folder(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cowork-deliverables-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  return root;
}
const old = (dir, count) => { fs.mkdirSync(dir, { recursive: true }); for (let i = 0; i < count; i++) fs.writeFileSync(path.join(dir, `a${String(i).padStart(4, '0')}.txt`), 'x'); };

test('a turn\'s new and rewritten files are found among hundreds of earlier outputs; unchanged files and links are not', t => {
  const cwd = folder(t), out = path.join(cwd, 'outputs');
  old(out, 520); old(path.join(out, 'earlier'), 30);
  const baseline = outputSnapshot(cwd);
  fs.writeFileSync(path.join(out, 'zz-new-report.docx'), 'new');
  fs.writeFileSync(path.join(out, 'a0519.txt'), 'rewritten');
  fs.writeFileSync(path.join(out, 'earlier', 'chart.png'), 'png');
  fs.symlinkSync('/etc/hosts', path.join(out, 'link-to-file'));
  fs.symlinkSync('/etc', path.join(out, 'link-to-folder'));
  // Level by level, names sorted: the folder's own files, then its subfolders'.
  assert.deepEqual(changedOutputs(cwd, baseline), [
    { path: path.join(out, 'a0519.txt'), title: 'a0519.txt' },
    { path: path.join(out, 'zz-new-report.docx'), title: 'zz-new-report.docx' },
    { path: path.join(out, 'earlier', 'chart.png'), title: 'chart.png' }]);
  assert.deepEqual(changedOutputs(cwd, outputSnapshot(cwd)), []);
});

test('the default engine\'s turn card uses the same scan', t => {
  const dir = path.join(folder(t), 'outputs');
  old(dir, 520);
  const tracker = outputs.createTurnDeliverables({ outputsOf: id => id === 'thread-cw' ? dir : null, newId: () => 'item-present' });
  tracker.observe({ method: 'turn/started', params: { threadId: 'thread-cw', turn: { id: 'turn-1' } } });
  fs.writeFileSync(path.join(dir, 'zz-new-report.docx'), 'new');
  const events = tracker.observe({ method: 'turn/completed', params: { threadId: 'thread-cw', turn: { id: 'turn-1', status: 'completed' } } });
  assert.deepEqual(events.at(-1)?.params.item.codeDesktop.deliverables, [{ path: path.join(dir, 'zz-new-report.docx'), title: 'zz-new-report.docx' }]);
  assert.equal(outputs.snapshot, snapshot); assert.equal(outputs.changed, changed);
  assert.equal(outputs.SCAN_ENTRIES, SCAN_ENTRIES);
});

test('one turn reports a bounded number of files', t => {
  const cwd = folder(t), out = path.join(cwd, 'outputs');
  fs.mkdirSync(out);
  const baseline = outputSnapshot(cwd);
  old(out, MAX_DELIVERABLES + 40);
  const found = changedOutputs(cwd, baseline);
  assert.equal(found.length, MAX_DELIVERABLES);
  assert.equal(found[0].title, 'a0000.txt');
});

// A tree no test should write to disk: each folder is { name: 'file text' | folder }, read newest name first (never in
// name order; flip reverses it), with every lstat and every entry read counted.
function tree(root, top) {
  const count = { lstat: 0, read: 0, flip: false };
  const at = file => path.relative(root, file).split(path.sep).filter(Boolean).reduce((node, name) => (node && typeof node === 'object' ? node[name] : undefined), top);
  const kind = node => ({ isDirectory: () => typeof node === 'object', isFile: () => typeof node === 'string' });
  return { count, fs: {
    lstatSync(file) {
      count.lstat++;
      const node = at(file); if (node === undefined) throw Object.assign(new Error('ENOENT'), { code: 'ENOENT' });
      return { ...kind(node), size: typeof node === 'string' ? node.length : 0, mtimeMs: 1 };
    },
    opendirSync(file) {
      const node = at(file); if (typeof node !== 'object') throw Object.assign(new Error('ENOTDIR'), { code: 'ENOTDIR' });
      const names = Object.keys(node); if (!count.flip) names.reverse();
      let next = 0;
      return { readSync() { if (next >= names.length) return null; count.read++; const name = names[next++]; return { name, ...kind(node[name]) }; }, closeSync() {} };
    },
  } };
}
const many = (count, text = 'x') => Object.fromEntries(Array.from({ length: count }, (_, i) => [`f${String(i).padStart(6, '0')}.bin`, text]));

test('a huge dump below does not hide the files above it, and the scan stops at its bounds', () => {
  const top = { 'aaa-dataset': { part1: many(60_000), part2: many(60_000) }, 'old-report.md': 'old' };
  const f = tree('/work/outputs', top);
  const baseline = snapshot('/work/outputs', { fs: f.fs });
  assert.ok(f.count.read <= SCAN_ENTRIES, `${f.count.read} entries read`);
  assert.ok(f.count.lstat <= SCAN_STATS, `${f.count.lstat} lstat calls`);
  assert.deepEqual([...snapshot('/work/outputs', { fs: f.fs })], [...baseline], 'the same tree, the same answer');
  top['zz-summary.md'] = 'new'; top['old-report.md'] = 'old, rewritten'; top['aaa-dataset']['notes.md'] = 'new';
  f.count.lstat = f.count.read = 0;
  assert.deepEqual(changed('/work/outputs', baseline, { fs: f.fs }).map(entry => entry.path),
    ['/work/outputs/old-report.md', '/work/outputs/zz-summary.md', '/work/outputs/aaa-dataset/notes.md']);
  assert.ok(f.count.read <= SCAN_ENTRIES && f.count.lstat <= SCAN_STATS + MAX_DELIVERABLES, `${f.count.read} entries read, ${f.count.lstat} lstat calls`);
});

test('a tree within the bounds gives the same answer whatever order its folders are read in', () => {
  const f = tree('/work/outputs', { b: { 'z.md': '1', 'a.md': '22' }, 'm.md': '333', a: { deep: { 'x.md': '4' } }, 'c.md': '55' });
  const first = [...snapshot('/work/outputs', { fs: f.fs })];
  assert.deepEqual(first.map(([file]) => path.relative('/work/outputs', file)), ['c.md', 'm.md', 'b/a.md', 'b/z.md', 'a/deep/x.md'].map(file => path.normalize(file)));
  f.count.flip = true;
  assert.deepEqual([...snapshot('/work/outputs', { fs: f.fs })], first);
});

test('past the fingerprint budget a new file is still found by its name', () => {
  const top = many(SCAN_STATS + 2000);
  const f = tree('/work/outputs', top);
  const baseline = snapshot('/work/outputs', { fs: f.fs });
  assert.equal(baseline.size, SCAN_STATS + 2000);
  top['zz-new.md'] = 'new';
  assert.deepEqual(changed('/work/outputs', baseline, { fs: f.fs }).map(entry => entry.title), ['zz-new.md']);
});

test('nothing is scanned through a link, a missing folder or a non-folder', t => {
  const cwd = folder(t), elsewhere = path.join(cwd, 'elsewhere');
  old(elsewhere, 3);
  assert.equal(outputSnapshot(cwd).size, 0);
  assert.deepEqual(changedOutputs(cwd, new Map()), []);
  fs.symlinkSync(elsewhere, path.join(cwd, 'outputs'));
  assert.equal(outputSnapshot(cwd).size, 0);
  assert.deepEqual(changedOutputs(cwd, new Map()), []);
  assert.equal(snapshot('').size, 0); assert.deepEqual(changed(null), []);
});
