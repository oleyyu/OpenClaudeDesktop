// Run with node after building the renderer. The fixture never sends a remote prompt.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {createRequire} from 'node:module';
import {_electron} from '../../tools/node_modules/playwright/index.mjs';

const root = path.resolve(import.meta.dirname, '..');
const profile = await fs.mkdtemp(path.join(os.tmpdir(), 'oc-split-tip-'));
let desktop;
try {
  const cwd = path.join(profile, 'workspace');
  await fs.mkdir(cwd);
  const threads = [0, 1].map(i => ({
    id: 'tip-' + i, name: 'Session ' + i, cwd, createdAt: Date.now(), updatedAt: Date.now(),
    archived: false, turns: [{id: 'turn-' + i, status: 'completed', items: [
      {id: 'user-' + i, type: 'userMessage', content: [{type:'text', text:'Request ' + i}]},
      {id: 'agent-' + i, type: 'agentMessage', text: 'Ready ' + i},
    ]}],
  }));
  const seed = (name, data) => fs.writeFile(path.join(profile, name), JSON.stringify(data));
  await seed('preferences.json', {
    cwd, mode: 'code', locale: 'zh-CN', theme: 'light', onboardingComplete: true,
    threadIds: threads.map(t => t.id), model: 'fixture', permission: 'ask',
  });
  await seed('fixture-threads.json', {next: 10, threads: Object.fromEntries(threads.map(t => [t.id,t]))});
  const env = {...process.env, HOME: profile, CODE_DESKTOP_OFFSCREEN_LAUNCH: '1',
    CODE_DESKTOP_DATA: profile, CODEX_HOME: path.join(profile,'codex-home'),
    CODEX_BINARY: path.join(root,'tests/fixtures/codex-server.cjs')};
  delete env.ELECTRON_RUN_AS_NODE;
  delete env.CODE_DESKTOP_DEV_URL;
  desktop = await _electron.launch({executablePath: createRequire(import.meta.url)('electron'), args:[root], env});
  const page = await desktop.firstWindow({timeout:20000});
  await desktop.evaluate(({BrowserWindow}) => BrowserWindow.getAllWindows()[0].webContents.setBackgroundThrottling(false));
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setFocusEmulationEnabled', {enabled:true});
  const resize = (width, height) => cdp.send('Emulation.setDeviceMetricsOverride', {width, height, deviceScaleFactor:1, mobile:false});
  await resize(980,654);
  page.setDefaultTimeout(10000);
  const open = async i => {
    await page.locator('[data-row-main-button]').filter({hasText:'Session '+i}).first().click();
    await page.locator('.source-chat-tile-content').first().getByText('Ready ' + i, {exact:true}).waitFor();
  };
  const editor = page.locator('.sc-input[contenteditable=true]:not([inert] *)').first();
  const stop = page.locator('[data-testid="code-prompt-stop"]:not([inert] *)').first();
  const tip = page.getByTestId('epitaxy-split-suggestion');
  await open(1);
  await open(0);
  await editor.focus();
  await page.keyboard.insertText('fixture:hold');
  await page.keyboard.press('Enter');
  await stop.waitFor();
  await open(1);
  await open(0);
  await tip.waitFor();
  await stop.waitFor();
  const check = async () => {
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const hit = await stop.evaluate(el => {
      const r = el.getBoundingClientRect();
      const target = document.elementFromPoint(r.left + r.width/2, r.top + r.height/2);
      return el.contains(target) ? 'stop' : target?.closest('[data-testid]')?.dataset.testid || target?.tagName;
    });
    assert.equal(hit, 'stop', 'suggestion blocked Stop');
  };
  await check();
  await resize(800,600);
  await check();
  await editor.focus();
  await page.keyboard.insertText('a\nb\nc\nd\ne');
  await page.waitForFunction(() => {
    const rect = selector => document.querySelector(selector)?.getBoundingClientRect();
    return rect('[data-testid="epitaxy-split-suggestion"]')?.bottom <= rect('[data-toast-safe-region]:not([inert] *)')?.top;
  });
  await page.keyboard.press('Meta+A');
  await page.keyboard.press('Backspace');
  await stop.click();
  await stop.waitFor({state:'hidden'});
  if (process.argv.includes('--approval')) {
    // A suggestion already on screen must yield to an approval. The lower
    // edge of the primary action used to be under the banner at this width.
    await resize(980,654);
    await editor.focus();
    await page.keyboard.insertText('fixture:command');
    await page.keyboard.press('Enter');
    const allow = page.locator('button:has-text("允许一次")').first();
    await allow.waitFor();
    // The approval scrolls itself into view on its first animation frame.
    // Check both the absence of the suggestion and the actual pointer target.
    assert.equal(await tip.count(), 0, 'suggestion remained mounted during approval');
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const approvalHit = await allow.evaluate(el => {
      const r = el.getBoundingClientRect();
      const target = document.elementFromPoint(r.left + r.width*.75, r.bottom - 4);
      return el.contains(target) ? 'allow' : target?.closest('[data-testid]')?.dataset.testid || target?.tagName || 'outside viewport';
    });
    assert.equal(approvalHit, 'allow', 'the lower part of Allow is not reachable');
    console.log('PASS split suggestion yields to active approval and Stop');
  } else {
    await tip.waitFor();
    await resize(905,532);
    await tip.locator('button').first().click();
    await tip.waitFor({state:'hidden'});
    console.log('PASS split suggestion leaves Stop and the expanded composer accessible');

    // With two stacked rows a long draft must scroll inside its own editor.
    await resize(905,532);

    await page.locator('.split-pane-secondary').getByText('Ready 1',{exact:true}).first().waitFor();
    const panes = page.locator('.split-pane[data-split]');
    await panes.nth(1).waitFor();
    for (const index of [1,0]) {
      const pane = panes.nth(index);
      const input = pane.locator('.sc-input[contenteditable=true]:not([inert] *)').first();
      await input.click();
      await page.keyboard.insertText('多行草稿\n'.repeat(30));
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      for (const selector of ['.sc-permission', '.sc-model-trigger', '[data-testid=code-prompt-send]']) {
        const trigger = pane.locator(selector+':not([inert] *)').first();
        assert.ok(await trigger.evaluate(el => {
          const rect = el.getBoundingClientRect();
          const panel = el.closest('.split-pane').getBoundingClientRect();
          return rect.top >= panel.top && rect.bottom <= panel.bottom &&
            el.contains(document.elementFromPoint(rect.x + rect.width/2, rect.y + rect.height/2));
        }), 'unreachable ' + selector + ' in stacked pane ' + index);
      }
      await pane.locator('.sc-permission').first().click();
      await page.keyboard.press('Escape');
    }
    console.log('PASS stacked panes keep controls accessible with long drafts');
  }
} finally {
  try { await desktop?.close(); } finally {
    await fs.rm(profile, {recursive:true, force:true, maxRetries:4});
  }
}
