// UI display bug check 2026-12-10, group g9 (zh-CN terms).
// D-12: zh-CN mixed three renderings of "sidebar" (侧边栏 / 侧栏 / 边栏). Official zh-Hans
//       (reference/snapshots/claude-4.16336.0-20261104/asar/resources/i18n/zh-Hans.json) uses 侧边栏 for
//       Sidebar / Hide Sidebar / Show Sidebar, so every host string uses 侧边栏.
// D-13: Settings › Code「沙盒网络访问」row: the concise copy (looked up before the locale dictionary) said 沙箱.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { setLocale, t } from '../electron/i18n/index.mjs';
import { CONCISE_ENTRIES } from '../electron/i18n/concise.mjs';
import zh from '../electron/i18n/zh-CN/index.mjs';
import appMenu from '../electron/app-menu.cjs';

const app = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OTHER_SIDEBAR = /侧栏|(?<!侧)边栏/;
after(() => setLocale('en-US'));

test('D-12: no zh-CN dictionary file or concise copy uses 侧栏 / 边栏 for sidebar', () => {
  const dir = path.join(app, 'electron/i18n/zh-CN');
  const bad = [];
  for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.mjs'))) {
    fs.readFileSync(path.join(dir, file), 'utf8').split('\n').forEach((line, i) => {
      if (OTHER_SIDEBAR.test(line)) bad.push(`${file}:${i + 1}: ${line.trim()}`);
    });
  }
  for (const [source, , short] of CONCISE_ENTRIES) if (OTHER_SIDEBAR.test(short)) bad.push(`concise: ${source} → ${short}`);
  for (const [source, value] of Object.entries(zh)) if (OTHER_SIDEBAR.test(value)) bad.push(`merged: ${source} → ${value}`);
  assert.deepEqual(bad, []);
});

test('D-12: the strings the report saw all say 侧边栏 (official zh-Hans wording)', () => {
  setLocale('zh-CN');
  try {
    const cases = {
      Sidebar: '侧边栏',
      'Hide sidebar': '隐藏侧边栏',
      'Show sidebar': '显示侧边栏',
      'Resize sidebar': '调整侧边栏大小',
      'Toggle sidebar': '切换侧边栏',
      'Edit sidebar': '编辑侧边栏',
      'Edit sidebar…': '编辑侧边栏…',
      'Choose which items appear in your sidebar.': '选择侧边栏中显示哪些项目。',
      'Show in sidebar': '在侧边栏显示',
      'Hide Sidebar': '隐藏侧边栏',
      'Show Sidebar': '显示侧边栏',
    };
    for (const [source, want] of Object.entries(cases)) assert.equal(t(source), want, source);
    // Native View menu (main process) uses the same term.
    const view = appMenu.appMenuTemplate({ sidebarOpen: true, emit: () => {} }).find((m) => m.label === '显示' || m.label === '视图' || m.label === 'View');
    const item = view?.submenu.find((it) => /Sidebar|侧边栏|边栏/.test(it.label ?? ''));
    assert.equal(item?.label, '隐藏侧边栏');
    // Official zh-Hans wording this follows.
    const official = path.join(app, '../reference/snapshots/claude-4.16336.0-20261104/asar/resources/i18n/zh-Hans.json');
    if (fs.existsSync(official)) {
      const values = Object.values(JSON.parse(fs.readFileSync(official, 'utf8')));
      for (const v of ['侧边栏', '隐藏侧边栏', '显示侧边栏']) assert.ok(values.includes(v), v);
      assert.equal(values.some((v) => typeof v === 'string' && OTHER_SIDEBAR.test(v)), false);
    }
  } finally { setLocale('en-US'); }
});

test('D-13: the sandbox network row description says 沙盒 like its title', () => {
  setLocale('zh-CN');
  try {
    const desc = 'Let commands that {core} runs in its sandbox use the network, including a proxy on this computer. Applies in Auto, Manual and Accept edits; Plan stays offline.';
    for (const core of ['OpenCode', 'Codex', 'Claude']) {
      const text = t(desc, { core });
      assert.equal(text, '允许沙盒内联网。', core);
      assert.doesNotMatch(text, /沙箱/);
    }
    assert.equal(t('Sandbox network access'), '沙盒网络访问');
    for (const [source, , short] of CONCISE_ENTRIES) assert.doesNotMatch(short, /沙箱/, source);
  } finally { setLocale('en-US'); }
});
