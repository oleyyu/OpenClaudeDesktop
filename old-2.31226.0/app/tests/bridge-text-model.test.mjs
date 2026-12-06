import test from 'node:test';
import assert from 'node:assert/strict';
import { localizeBridgeText, localizeBridgeNote } from '../src/bridge-text-model.mjs';
import { setLocale } from '../electron/i18n/index.mjs';

test('known bridge sentences read in the UI language, placeholders kept; anything else unchanged', (context) => {
  context.after(() => setLocale('en-US'));
  const goal = 'The goal used all its rounds. Set a new goal with /goal to keep going.';
  assert.equal(localizeBridgeText(goal), goal);
  setLocale('zh-CN');
  assert.notEqual(localizeBridgeText(goal), goal);
  assert.equal(localizeBridgeNote(`_${goal}_`), `_${localizeBridgeText(goal)}_`);
  assert.equal(localizeBridgeText('Something else.'), 'Something else.');
  assert.equal(localizeBridgeNote('_Not known._'), '_Not known._');
  assert.equal(localizeBridgeNote('plain'), 'plain');
});

test('bridge warnings with the core or file names filled in read in the UI language', (context) => {
  context.after(() => setLocale('en-US'));
  setLocale('zh-CN');
  assert.equal(localizeBridgeText('Antigravity keeps its current settings while its background work runs (scheduled tasks). Your change applies once that work has ended.'),
    'Antigravity 的后台任务（定时任务）仍在运行，因此暂时保留当前设置。这些任务结束后，你的更改才会生效。');
  assert.match(localizeBridgeText('Antigravity restarted to apply the stricter permission mode, which stopped its background work (npm test).'), /^Antigravity 已重启.*（npm test）/);
  assert.equal(localizeBridgeText('Antigravity could not restore some files: a.js, b.js'), 'Antigravity 未能恢复部分文件：a.js, b.js');
});
