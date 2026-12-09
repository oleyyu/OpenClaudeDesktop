// code-bugcheck-20261208 sidebar-1: the official Code nav draws its custom sections from the frame store
// (customGroupsByScope / codeSidebarByScope under activeGroupScope). The host's row menus it opens (multi-select
// "Move {count} to section › New section…", single row "Move to group › …") used to write config.customGroups and
// sessionMetadata.customGroupId, which that list never reads: nothing showed. They now go through the official writers.
import './support/official-dom-at-load.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const { store_shared92_Y: store } = await import('../src/cds-core.mjs');
const { navSections } = await import('../src/sidebar-nav-sections.mjs');
const LOCAL_GROUP_SCOPE = 'local/local'; // frame-sidebar-nav-groups.jsx LOCAL_GROUP_SCOPE (holdLocalGroupScope)
const read = (rel) => fs.readFileSync(new URL(rel, new URL('..', import.meta.url)), 'utf8');

test('New section and Move to section file rows where the official nav reads them', () => {
  store.setState({ activeGroupScope: LOCAL_GROUP_SCOPE });
  const section = navSections.create('HostSec', ['t2', 't3']);
  assert.ok(section?.id, 'a section is made');
  const state = store.getState();
  const record = state.customGroupsByScope[LOCAL_GROUP_SCOPE];
  assert.deepEqual(record.groups.map((group) => group.name), ['HostSec']);
  assert.equal(record.assignments['code:t2'], section.id);
  assert.equal(record.assignments['code:t3'], section.id);
  // The nav's section view (codeSidebarByScope) holds it as a manual section with those members.
  const manual = state.codeSidebarByScope[LOCAL_GROUP_SCOPE].sections.find((entry) => entry.id === section.id);
  assert.equal(manual?.kind, 'manual');
  assert.deepEqual(navSections.groups(), [{ id: section.id, name: 'HostSec' }]);
  // Single row: Move to group › HostSec, then Remove from sections.
  assert.equal(navSections.move(['t4'], section.id), true);
  assert.equal(navSections.groupOf('t4'), section.id);
  assert.equal(navSections.move(['t4'], null), true);
  assert.equal(navSections.groupOf('t4'), null);
  assert.equal(navSections.groupOf('t2'), section.id);
});

test('without a group scope nothing is written', () => {
  store.setState({ activeGroupScope: null });
  assert.equal(navSections.create('Nope', ['t1']), null);
  assert.deepEqual(navSections.groups(), []);
  store.setState({ activeGroupScope: LOCAL_GROUP_SCOPE });
});

test('the nav-opened menus use the nav sections, not config.customGroups', () => {
  const sidebar = read('src/source-sidebar.jsx'), main = read('src/main.jsx');
  // Multi menu (navMultiMenu → menu.multiRows): its groups, its move, its New section (which settles the nav selection).
  assert.match(sidebar, /customGroups=\{menu\.multiRows \? navGroups : customGroups\}/);
  assert.match(sidebar, /if \(menu\.multiRows && action === "move-to-group"\) \{ navSections\.move\(/);
  assert.match(sidebar, /onCreateGroup=\{menu\.multiRows \? \(targets\) => setGroupDialog\(\{ kind: "create", sessions: targets, nav: true, onSettled: menu\.onSettled \}\)/);
  assert.match(sidebar, /if \(dialog\?\.nav\) \{ navSections\.create\(name, ids \?\? \[\]\); dialog\.onSettled\?\.\(\); return; \}/);
  // Single row (openSessionMenu → menu.nav).
  assert.match(main, /setMenu\(\(m\) => m\?\.kind === "session" && m\.data === session \? \{ \.\.\.m, nav: true \} : m\);/);
  assert.match(main, /customGroupId: navSections\.groupOf\(menu\.data\.id\) \}, customGroups: navSectionGroups/);
  assert.match(main, /menu\.nav && args\[0\] === "move-to-group" \? void navSections\.move\(\[args\[1\]\.id\], args\[2\]\?\.groupId \?\? null\)/);
});
