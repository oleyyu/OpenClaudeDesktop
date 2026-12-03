import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import * as official from '../scripts/official-6.28899.6.mjs';
import * as v4 from '../scripts/official-4.16336.0.mjs';
const read = name => fs.readFileSync(path.join(official.ionSource, name), 'utf8');
const vendor = read(official.vendorFrame), frame = read(official.sharedFrame), intl = read(official.vendorIntl);

test('6.28899.6 contract names the frozen snapshot and pins its frame sources', () => {
  const snapshot = JSON.parse(fs.readFileSync(path.join(official.snapshotRoot, 'manifest.json'), 'utf8'));
  assert.equal(snapshot.version, official.referenceVersion);
  assert.equal(official.referenceVersion, '6.28899.6');
  assert.equal(official.previousVersion, v4.referenceVersion);
  assert.equal(official.legacyVersion, '3.6556.2');
  for (const folder of [official.ionSource, official.asarSource, official.i18nSource, official.previousIonSource, official.legacyIonSource])
    assert.ok(fs.statSync(folder).isDirectory(), folder);
  for (const [file, text] of [[official.vendorFrame, vendor], [official.sharedFrame, frame], [official.vendorIntl, intl]])
    official.assertPinnedSource(file, text);
  assert.throws(() => official.assertPinnedSource(official.vendorFrame, vendor + '\n'), /Official 6\.28899\.6 source changed/);
  assert.throws(() => official.assertPinnedSource(v4.vendorFrame, ''), /No pinned source/);
  // The 4.16336.0 contract is untouched and still pins its own files.
  assert.equal(v4.referenceVersion, '4.16336.0');
  assert.notEqual(official.vendorFrame, v4.vendorFrame);
});

test('react-intl is located in a merged vendor chunk, not by file name', () => {
  assert.match(official.vendorIntl, /^vendor-all-\d+-[\w-]{8}\.js$/);
  assert.ok(intl.includes('[React Intl] Could not find required `intl` object.'));
  const holders = fs.readdirSync(official.ionSource).filter(f => /^vendor-.*\.js$/.test(f))
    .filter(f => read(f).includes('[React Intl] Could not find required `intl` object.'));
  assert.deepEqual(holders, [official.vendorIntl]);
  assert.ok(!fs.readdirSync(official.ionSource).some(f => f.startsWith('vendor-intl-')));
});

test('all 43 vendor-frame exports resolve to the same React namespaces and members as 4.16336.0', () => {
  assert.equal(Object.keys(official.reactAliases).length, 43);
  assert.deepEqual(Object.values(official.reactAliases).map(t => t.join(':')).sort(), Object.values(v4.reactAliases).map(t => t.join(':')).sort());
  for (const [alias, target] of Object.entries(official.reactAliases)) {
    const actual = official.assertVendorAlias(vendor, alias);
    assert.deepEqual([actual.module, actual.member], target);
    assert.ok(Object.isFrozen(target));
  }
  assert.equal(official.compilerRuntimeAlias, 'To');
  assert.deepEqual(official.reactAliases.To, ['react/compiler-runtime', 'c']);
  assert.equal(official.assertCompilerRuntime(vendor).alias, official.compilerRuntimeAlias);
  // 4.16336.0's alias names do not carry over: ko is no longer the compiler runtime.
  assert.throws(() => official.assertCompilerRuntime(vendor, 'ko'));
  assert.throws(() => official.assertVendorAlias(vendor, 'missing'), /No React alias/);
});

test('24 compiler helpers match full declarations and the To runtime import', () => {
  const resolved = official.assertCompilerHelpers(frame);
  assert.equal(Object.keys(resolved).length, 24);
  assert.deepEqual(Object.values(official.compilerHelpers).map(h => h.name).sort(), Object.values(v4.compilerHelpers).map(h => h.name).sort());
  const helper = Object.values(official.compilerHelpers).find(item => item.name === 'memoChanged1');
  assert.ok(Object.isFrozen(helper));
  const corrupt = frame.replace(helper.feature, helper.feature.replace('!==', '==='));
  assert.notEqual(corrupt, frame);
  assert.throws(() => official.assertCompilerHelpers(corrupt), /memoChanged1.*no longer matches/);
  assert.throws(() => official.assertCompilerHelpers(frame, { vendor: v4.vendorFrame }), /not the.*To import/);
});
