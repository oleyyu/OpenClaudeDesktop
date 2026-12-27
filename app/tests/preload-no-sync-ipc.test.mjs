// 切换输入法时短暂无响应：macOS asks the main process for the caret rect on every input-source switch, and Chromium makes
// main wait up to 1.5 s for the page's answer. A page that is itself waiting on main (ipcRenderer.sendSync) cannot
// answer, so each such overlap froze the app 1.5 s, several times in a row. Nothing after the first paint may wait.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';

const source = fs.readFileSync(new URL('../electron/preload.cjs', import.meta.url), 'utf8');
const { LOCAL_MEDIA_MIME } = createRequire(import.meta.url)('../electron/session-media.cjs');
const settle = async () => { for (let i = 0; i < 10; i++) await Promise.resolve(); };

function load() {
  const exposed = {}, sync = [], sent = [], asked = [], timers = new Map();
  let now = 0, nextTimer = 1, answer = () => 1;
  const ipcRenderer = {
    sendSync: (channel) => { sync.push(channel); return null; },
    send: (channel, ...args) => { sent.push([channel, ...args]); },
    invoke: async (channel, request) => { if (channel !== 'desktop:media-url') return null; asked.push(request); return answer(request.path); },
    on() {}, removeListener() {},
  };
  vm.runInNewContext(source, { require: () => ({ contextBridge: { exposeInMainWorld: (name, api) => { exposed[name] = api; } }, ipcRenderer, webUtils: {} }),
    crypto, btoa, performance: { now: () => now }, console,
    setTimeout: (fn, ms, ...args) => { timers.set(nextTimer, { at: now + ms, fn, args }); return nextTimer++; }, clearTimeout: (id) => { timers.delete(id); } });
  return { desktop: exposed.desktop, sync, sent, asked, answers: (fn) => { answer = fn; },
    advance: async (ms) => { now += ms; for (const [id, timer] of [...timers]) if (timer.at <= now) { timers.delete(id); timer.fn(...timer.args); } await settle(); } };
}

test('the only synchronous IPC is the first-paint appearance, before the page runs', () => {
  assert.deepEqual([...source.matchAll(/sendSync\("([^"]+)"/g)].map((match) => match[1]), ['desktop:appearance']);
  const { desktop, sync, sent } = load();
  assert.deepEqual(sync, ['desktop:appearance']);
  desktop.setFileEditDirty({ paths: ['/a.md'], autoSave: true });
  for (let i = 0; i < 50; i++) desktop.mediaUrl('/w/a.png');
  assert.deepEqual(sync, ['desktop:appearance']);
  assert.deepEqual(JSON.parse(JSON.stringify(sent)), [['desktop:file-edit-dirty', { paths: ['/a.md'], autoSave: true }]]);
});

test('mediaUrl answers at once with one URL per file, and only for the media types main serves', async () => {
  const { desktop, asked } = load();
  const url = desktop.mediaUrl('/w/a.png');
  assert.match(url, /^claude-media:\/\/v\/p[A-Za-z0-9_-]{22}\?v=0$/);
  await settle();
  assert.equal(desktop.mediaUrl('/w/a.png'), url, 'the answer does not change the URL: the picture is not loaded twice');
  assert.notEqual(desktop.mediaUrl('/w/b.png'), url);
  assert.equal(url, `claude-media://v/${asked[0].token}?v=0`);
  for (const extension of Object.keys(LOCAL_MEDIA_MIME)) assert.ok(desktop.mediaUrl(`/w/x${extension}`), extension);
  for (const extension of Object.keys(LOCAL_MEDIA_MIME)) assert.ok(desktop.mediaUrl(`/w/x${extension.toUpperCase()}`), extension);
  for (const other of ['/w/a.txt', '/w/png', 'a.png', '//server/a.png', '/w/a.png\0', '/w/\na.png', '', 42, null, undefined]) assert.equal(desktop.mediaUrl(other), null, String(other));
});

test('main is asked at most once a second per file, always once after the last render, and a change is told', async () => {
  const { desktop, asked, answers, advance } = load();
  let changes = 0, modified = 1;
  const off = desktop.onMediaUrlChange(() => { changes += 1; });
  answers(() => modified);
  const first = desktop.mediaUrl('/w/a.png');
  await settle();
  modified = 2; // written right after the first answer
  for (let i = 0; i < 20; i++) desktop.mediaUrl('/w/a.png');
  assert.equal(asked.length, 1);
  await advance(1000);
  assert.equal(asked.length, 2);
  assert.equal(changes, 1);
  assert.equal(desktop.mediaUrl('/w/a.png'), first.replace('v=0', 'v=1'), 'the changed file is loaded again');
  await advance(1000);
  assert.equal(changes, 1, 'unchanged: nothing renders again');
  await advance(5000);
  assert.equal(asked.length, 3, 'a file no longer shown is not asked about');
  modified = null; desktop.mediaUrl('/w/a.png'); await settle();
  assert.equal(changes, 2);
  assert.equal(desktop.mediaUrl('/w/a.png'), null, 'main refused it: gone');
  modified = 2; await advance(1000);
  assert.equal(desktop.mediaUrl('/w/a.png'), first.replace('v=0', 'v=2'), 'back again');
  off(); modified = 3; await advance(1000);
  assert.equal(changes, 3);
});

test('resolveMediaUrl waits for main\'s answer', async () => {
  const { desktop, answers } = load();
  answers((file) => (file === '/w/a.png' ? 5 : null));
  assert.match(await desktop.resolveMediaUrl('/w/a.png'), /^claude-media:/);
  assert.equal(await desktop.resolveMediaUrl('/w/missing.png'), null);
  assert.equal(await desktop.resolveMediaUrl('/w/a.txt'), null);
});
