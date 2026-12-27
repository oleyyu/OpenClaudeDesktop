// A real renderer in a disposable profile. An offscreen test launch must not
// present the first window before the driver can attach and inspect it.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {createRequire} from 'node:module';
import {_electron} from '../../tools/node_modules/playwright/index.mjs';
const root=path.resolve(import.meta.dirname,'..');
const profile=await fs.mkdtemp(path.join(os.tmpdir(),'oc-window-test-'));
let desktop;
try {
  const cwd=path.join(profile,'workspace');
  await fs.mkdir(cwd);
  await fs.writeFile(path.join(profile,'preferences.json'),JSON.stringify({
    cwd,locale:'en-US',mode:'code',theme:'light',onboardingComplete:true,threadIds:[],model:'fixture'
  }));
  const env={...process.env,HOME:profile,CODE_DESKTOP_OFFSCREEN_LAUNCH:'1',
    CODE_DESKTOP_DATA:profile,CODEX_HOME:path.join(profile,'codex-home'),
    CODEX_BINARY:path.join(root,'tests/fixtures/codex-server.cjs')};
  delete env.ELECTRON_RUN_AS_NODE;
  delete env.CODE_DESKTOP_DEV_URL;
  desktop=await _electron.launch({executablePath:createRequire(import.meta.url)('electron'),args:[root],env});
  const page=await desktop.firstWindow({timeout:20000});
  const visible=()=>desktop.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().some(w=>w.isVisible()));
  assert.equal(await visible(),false,'the first window appeared before the driver attached');
  await page.locator('.source-chat-tile-content').first().waitFor({state:'attached',timeout:15000});
  assert.equal(await visible(),false,'loading the desktop showed an offscreen window');
  console.log('PASS offscreen startup');
  await desktop.evaluate(({BrowserWindow}) => BrowserWindow.getAllWindows()[0].webContents.setBackgroundThrottling(false));
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setFocusEmulationEnabled',{enabled:true});
  const resize = (width,height) => cdp.send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
  const input = page.locator('.sc-input[contenteditable=true]:visible').first();
  const outside = [];
  for (const mode of ['code']) {
    await resize(1220,810);
    if(mode==='cowork')await page.getByRole('radio',{name:'Claude',exact:true}).click();
    if(mode!=='code' && !await page.locator('[data-surface="'+mode+'"]').count()){
      await page.locator('.surface-more').first().click();
      await page.getByRole('menuitemradio',{name:mode==='cowork'?'Cowork':'Chat',exact:true}).click();
    }
    await page.locator('.source-chat-tile-content[data-surface="'+mode+'"]').first().waitFor({timeout:7000});
    await input.focus();
    const draft=Array.from({length:32},(_,i)=>'中文长草稿 line '+i).join('\n');
    await page.keyboard.insertText(draft);
    await page.waitForFunction(value=>document.querySelector('.sc-input')?.value===value,draft,{timeout:5000});
    const caretVisible = () => input.evaluate(el=>{
      const s=window.getSelection();
      if(document.activeElement!==el || !s?.rangeCount || !s.isCollapsed || !el.contains(s.anchorNode))return false;
      const r=s.getRangeAt(0).getBoundingClientRect();
      let top=0,bottom=innerHeight;
      for(let n=el;n;n=n.parentElement) {
        if(getComputedStyle(n).overflowY==='visible')continue;
        const box=n.getBoundingClientRect();
        top=Math.max(top,box.top);
        bottom=Math.min(bottom,box.bottom);
      }
      return r.height>0 && r.bottom>top && r.top<bottom;
    });
    const settle=()=>page.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(ok)))));
    await settle();
    assert.ok(await caretVisible(),mode+' initial caret');
    await resize(650,422);
    await settle();
    if(!await caretVisible())outside.push(mode);
    assert.equal(await input.evaluate(el=>el.value),draft);
  }
  assert.deepEqual(outside,[],'focused caret outside the resized composer');
  assert.equal(await visible(),false);
  console.log('PASS focused caret remains in view in Code');
} finally {
  try {await desktop?.close();} finally {
    await fs.rm(profile,{recursive:true,force:true,maxRetries:4});
  }
}
