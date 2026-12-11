import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildUnifiedTabs,
  fileTabId,
  isFileTabId,
  pathFromFileTabId,
  reorderUnifiedTab,
  unifiedCreateMenuItems,
  unifiedTabCloseAction,
  unifiedTabContextMenuItems,
} from '../src/unified-tab-bar-model.mjs';

test('buildUnifiedTabs combines New tab, Background tasks, and file tabs in order and respects customOrder', () => {
  const tabs = buildUnifiedTabs({
    openPanes: new Set(['tasks']),
    fileTabs: [
      { path: 'OpenClaude-iOS/docs/overnight-workflow-prompt.md', preview: true },
      { path: 'OpenClaude-iOS/README.md', preview: false },
    ],
    cwd: '/work',
    previewTabs: true,
    includeNewTab: true,
  });
  assert.deepEqual(tabs.map((tab) => [tab.id, tab.kind, tab.icon, tab.label, !!tab.preview]), [
    ['pane:new-tab', 'new-tab', 'Globe', 'New tab', false],
    ['pane:tasks', 'tasks', 'AgentsSimple', 'Background tasks', false],
    ['file:OpenClaude-iOS/docs/overnight-workflow-prompt.md', 'file', 'File', 'overnight-workflow-prompt.md', true],
    ['file:OpenClaude-iOS/README.md', 'file', 'File', 'README.md', false],
  ]);

  const reorderedIds = reorderUnifiedTab(tabs, 'file:OpenClaude-iOS/README.md', 1);
  assert.deepEqual(reorderedIds, [
    'pane:new-tab',
    'file:OpenClaude-iOS/README.md',
    'pane:tasks',
    'file:OpenClaude-iOS/docs/overnight-workflow-prompt.md',
  ]);

  const applied = buildUnifiedTabs({
    openPanes: new Set(['tasks']),
    fileTabs: [
      { path: 'OpenClaude-iOS/docs/overnight-workflow-prompt.md', preview: true },
      { path: 'OpenClaude-iOS/README.md', preview: false },
    ],
    customOrder: reorderedIds,
    includeNewTab: true,
  });
  assert.deepEqual(applied.map((t) => t.id), reorderedIds);
});

test('fileTabId helpers round-trip file paths', () => {
  const id = fileTabId('docs/a.md');
  assert.equal(id, 'file:docs/a.md');
  assert.equal(isFileTabId(id), true);
  assert.equal(isFileTabId('pane:tasks'), false);
  assert.equal(pathFromFileTabId(id), 'docs/a.md');
  assert.equal(pathFromFileTabId('pane:tasks'), null);
});

test('unifiedTabContextMenuItems builds 5-section menu for file tabs and pane menu for non-file tabs', () => {
  const fileMenu = unifiedTabContextMenuItems({
    tab: { id: 'file:a.md', kind: 'file', path: 'a.md', preview: true },
    index: 2,
    count: 3,
    previewTabs: true,
    fileEntries: [{ kind: 'item', action: 'attach', label: 'Attach as context' }],
    canFind: true,
    canReload: true,
    canReorder: true,
    canMoveTo: true,
    canPopOut: true,
  });
  assert.ok(fileMenu.some((e) => e.label === 'Keep open'));
  assert.ok(fileMenu.some((e) => e.label === 'Find in file' && e.shortcut === 'cmd+f'));
  assert.ok(fileMenu.some((e) => e.label === 'Reorder'));
  assert.ok(fileMenu.some((e) => e.label === 'Move to'));
  assert.ok(fileMenu.some((e) => e.label === 'Open in new window'));

  const taskMenu = unifiedTabContextMenuItems({
    tab: { id: 'pane:tasks', kind: 'tasks', label: 'Background tasks' },
    index: 1,
    count: 3,
    canReorder: true,
    canMoveTo: true,
    canPopOut: true,
  });
  assert.deepEqual(taskMenu.map((e) => (e.kind === 'separator' ? '---' : e.label)), [
    'Close tab', 'Close other tabs', 'Close all tabs',
    '---', 'Reorder', 'Move to', 'Open in new window',
  ]);
});

test('unifiedCreateMenuItems exposes + menu options', () => {
  const items = unifiedCreateMenuItems({ canOpenPlan: true });
  assert.deepEqual(items.map((i) => i.kind), ['preview', 'tasks', 'files', 'changes', 'terminal', 'plan']);
});

test('unifiedTabCloseAction routes file, synthetic new-tab, preview, and other panes', () => {
  assert.equal(unifiedTabCloseAction(null), null);
  assert.deepEqual(
    unifiedTabCloseAction({ id: 'file:README.md', kind: 'file', path: 'README.md', pane: 'files' }),
    { kind: 'file', path: 'README.md' },
  );
  assert.deepEqual(
    unifiedTabCloseAction({ id: 'pane:new-tab', kind: 'new-tab', pane: 'preview' }),
    { kind: 'dismiss-new-tab' },
  );
  assert.deepEqual(
    unifiedTabCloseAction({ id: 'pane:preview', kind: 'preview', pane: 'preview' }),
    { kind: 'pane', pane: 'preview', dismissNewTab: true },
  );
  assert.deepEqual(
    unifiedTabCloseAction({ id: 'pane:tasks', kind: 'tasks', pane: 'tasks' }),
    { kind: 'pane', pane: 'tasks', dismissNewTab: false },
  );
});
