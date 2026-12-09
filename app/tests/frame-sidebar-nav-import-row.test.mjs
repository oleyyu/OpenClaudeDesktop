import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';

function loadFindNavImportAnchor() {
  const file = path.resolve(import.meta.dirname, '../src/frame-sidebar-nav-import-row.jsx');
  const source = fs.readFileSync(file, 'utf8');
  const match = source.match(/export (function findNavImportAnchor\([\s\S]*?\n\})/);
  assert.ok(match, 'findNavImportAnchor should be exported from frame-sidebar-nav-import-row.jsx');
  const context = {};
  vm.runInNewContext(`${match[1]}; this.findNavImportAnchor = findNavImportAnchor;`, context);
  return context.findNavImportAnchor;
}

function el(navItem) {
  return {
    getAttribute: (name) => (name === 'data-nav-item' ? navItem : null),
    hasAttribute: (name) => name === 'data-nav-item' && navItem != null,
  };
}

test('findNavImportAnchor keeps Import Chats & Core visible when Customize or Scheduled are unpinned', () => {
  const findNavImportAnchor = loadFindNavImportAnchor();
  const host = el(null);
  const scheduled = el('scheduled');
  const customize = el('customize');
  const more = el('more');
  const newBtn = el('new');
  const docWithNew = { querySelector: (sel) => (sel === '[data-nav-item]' ? newBtn : null) };

  // 1. Customize pinned: insert after Customize
  const pinnedBoth = findNavImportAnchor({ children: [scheduled, customize, more] }, host, docWithNew);
  assert.equal(pinnedBoth?.mode, 'after');
  assert.equal(pinnedBoth?.target, customize);
  assert.equal(pinnedBoth?.styleSource, customize);

  // 2. Scheduled AND Customize unpinned (only More in nav-pin-rows): insert before More
  const onlyMore = findNavImportAnchor({ children: [more] }, host, docWithNew);
  assert.equal(onlyMore?.mode, 'before');
  assert.equal(onlyMore?.target, more);
  assert.equal(onlyMore?.styleSource, more);

  // 3. Customize unpinned, Scheduled pinned, More absent: insert after Scheduled
  const onlyScheduled = findNavImportAnchor({ children: [scheduled, host] }, host, docWithNew);
  assert.equal(onlyScheduled?.mode, 'after');
  assert.equal(onlyScheduled?.target, scheduled);
  assert.equal(onlyScheduled?.styleSource, scheduled);

  // 4. Empty nav-pin-rows: append to container using sidebar [data-nav-item] style
  const emptyContainer = { children: [] };
  const empty = findNavImportAnchor(emptyContainer, host, docWithNew);
  assert.equal(empty?.mode, 'append');
  assert.equal(empty?.target, emptyContainer);
  assert.equal(empty?.styleSource, newBtn);

  // 5. Missing nav-pin-rows container: return null
  assert.equal(findNavImportAnchor(null, host, docWithNew), null);
});
