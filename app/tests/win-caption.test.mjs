// The Windows build shows the macOS layout; only the native window buttons' corner is kept free (src/win-caption.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { CAPTION_HEADERS, CAPTION_HEIGHT, captionHeightOver, underCaption, watchWinCaption } from '../src/win-caption.mjs';
import { createRequire } from 'node:module';

const app = path.resolve(import.meta.dirname, '..');
const read = (file) => fs.readFileSync(path.join(app, file), 'utf8').replace(/\r\n/g, '\n');
const { WINDOWS_OVERLAY_HEIGHT } = createRequire(import.meta.url)('../electron/window-chrome.cjs');
const box = (left, top, width, height) => ({ left, top, width, height, right: left + width, bottom: top + height });

test('a header is under the caption buttons only when it reaches the top-right corner', () => {
  assert.equal(underCaption(box(256, 0, 944, 45), 1200), true, 'the session titlebar');
  assert.equal(underCaption(box(256, 0, 624, 45), 1200), false, 'the titlebar with a pane to its right');
  assert.equal(underCaption(box(880, 8, 312, 32), 1200), true, 'an inset pane card, 8px from the edge');
  assert.equal(underCaption(box(880, 400, 320, 32), 1200), false, 'the lower pane of a split');
  assert.equal(underCaption(box(1200, 0, 0, 0), 1200), false, 'not laid out');
});

test('the buttons are as tall as the header they are over, so they never cover its content', () => {
  assert.equal(CAPTION_HEIGHT, WINDOWS_OVERLAY_HEIGHT);
  assert.equal(captionHeightOver(box(256, 0, 944, 45)), 44, 'the title row, above its line');
  assert.equal(captionHeightOver(box(880, 0, 320, 32)), 32, 'a pane header: the first row under it stays clickable');
});

function fakeView(headers) {
  const view = { devicePixelRatio: 1, frames: [], listeners: {}, observers: [] };
  view.document = { body: {}, documentElement: { clientWidth: 1200 }, addEventListener() {}, removeEventListener() {},
    querySelectorAll: (selector) => { assert.equal(selector, CAPTION_HEADERS); return headers; } };
  view.requestAnimationFrame = (run) => view.frames.push(run);
  view.addEventListener = (name, run) => { view.listeners[name] = run; };
  view.removeEventListener = (name) => { delete view.listeners[name]; };
  view.MutationObserver = class { constructor(run) { this.run = run; view.observers.push(this); } observe() {} disconnect() { this.gone = true; } };
  view.flush = () => { for (const run of view.frames.splice(0)) run(); };
  return view;
}
function header(rect) {
  const marks = new Set();
  return { rect, getBoundingClientRect() { return this.rect; }, hasAttribute: (name) => marks.has(name), toggleAttribute: (name, on) => { if (on) marks.add(name); else marks.delete(name); } };
}

test('the mark and the height follow the layout: titlebar, then a pane opened to its right, then a zoom', () => {
  const titlebar = header(box(256, 0, 944, 45)), pane = header(box(0, 0, 0, 0));
  const view = fakeView([titlebar, pane]), heights = [];
  const stop = watchWinCaption({ view, onHeight: (height) => heights.push(height) });
  view.flush();
  assert.deepEqual([titlebar.hasAttribute('data-win-caption'), pane.hasAttribute('data-win-caption')], [true, false]);
  assert.deepEqual(heights, [44]);
  view.observers[0].run(); view.observers[0].run();
  assert.equal(view.frames.length, 1, 'one pass per frame');
  view.flush();
  assert.deepEqual(heights, [44], 'an unchanged height is not reported again');
  titlebar.rect = box(256, 0, 624, 45); pane.rect = box(880, 0, 320, 32);
  view.observers[0].run(); view.flush();
  assert.deepEqual([titlebar.hasAttribute('data-win-caption'), pane.hasAttribute('data-win-caption')], [false, true]);
  assert.deepEqual(heights, [44, 32]);
  view.devicePixelRatio = 1.25; view.listeners.resize(); view.flush();
  assert.deepEqual(heights, [44, 32, 32], 'the native height changes with the zoom');
  stop();
  assert.equal(view.observers[0].gone, true);
  assert.equal(view.listeners.resize, undefined);
});

test('every header the watcher marks has a rule, and no other Windows rule changes the layout', () => {
  const css = read('src/style.css');
  const rule = /html\[data-platform="win32"\]:not\(\[data-win-fullscreen\]\) :is\(([\s\S]*?)\) \{\n  padding-right: calc\(var\(--win-caption-width\) \+ 4px\);/.exec(css)?.[1] ?? '';
  for (const selector of CAPTION_HEADERS.split(', ')) assert.ok(rule.includes(`${selector}[data-win-caption]`), selector);
  const files = fs.readdirSync(path.join(app, 'src')).filter((name) => name.endsWith('.css') && name !== 'style.css');
  for (const file of files) assert.doesNotMatch(read(`src/${file}`), /data-platform=["']?win32/, file);
  assert.equal(fs.existsSync(path.join(app, 'src/windows-motion.css')), false);
  const main = read('src/main.jsx');
  assert.match(main, /if \(HOST_PLATFORM === "win32"\) watchWinCaption\(/);
  assert.match(read('electron/main.cjs'), /case "window-caption-height": \{/);
});

test('a popped-out pane on Windows is the macOS window with the title bar overlay', async () => {
  const { createServer } = await import('vite');
  const server = await createServer({ configFile: false, root: app, server: { middlewareMode: true, hmr: false, ws: false, watch: null }, appType: 'custom', logLevel: 'error' });
  try {
    const { popoutFrameProps } = await server.ssrLoadModule('/src/pane-window-header.jsx');
    const mac = popoutFrameProps({ zoomFactor: 1 }), windows = popoutFrameProps({ zoomFactor: 1, trafficLights: false, captionButtons: true });
    assert.equal(windows['data-popout'], 'title-bar-overlay');
    assert.deepEqual(windows.style, mac.style);
    assert.equal(popoutFrameProps({ trafficLights: false, captionButtons: false }), null);
  } finally { await server.close(); }
});
