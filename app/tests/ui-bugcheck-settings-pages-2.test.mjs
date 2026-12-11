import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { bindSettingsAnchor } from '../src/settings-anchor.mjs';

// ui-bugcheck settings-pages-2: Settings search keeps the host row ids of the groups the official components draw
// (General › Appearance, Code › Sessions / On this computer / Code appearance, Desktop app › System). Those official
// rows (settings-kit: [data-settings-row] with a .settings-row-title) carry no data-setting-id, so the anchor never found
// them: no scroll, no highlight. The anchor now falls back to the official row whose title is the host row's label.
function harness() {
  let time = 0, next = 0; const timers = new Map(), frames = new Map(), observers = [];
  const host = { performance: { now: () => time }, innerHeight: 800, matchMedia: () => ({ matches: true }), getComputedStyle: () => ({ overflowY: 'visible' }),
    setTimeout(fn, ms) { const id = ++next; timers.set(id, { at: time + ms, fn }); return id; }, clearTimeout: id => timers.delete(id),
    requestAnimationFrame(fn) { const id = ++next; frames.set(id, fn); return id; }, cancelAnimationFrame: id => frames.delete(id),
    addEventListener() {}, removeEventListener() {},
    MutationObserver: class { constructor(fn) { this.fn = fn; observers.push(this); } observe() { this.live = true; } disconnect() { this.live = false; } } };
  const advance = ms => { const end = time + ms; for (;;) { const due = [...timers.entries()].filter(([, v]) => v.at <= end).sort((a, b) => a[1].at - b[1].at)[0]; if (!due) break; time = due[1].at; timers.delete(due[0]); due[1].fn(); } time = end; };
  return { host, advance, observers, step(ms = 16) { advance(ms); const pending = [...frames.values()]; frames.clear(); pending.forEach(fn => fn(time)); } };
}
function node(over = {}) {
  const classes = new Set();
  return { tagName: 'DIV', isConnected: true, top: 900, height: 20, visible: true, parentElement: null, dataset: {}, classes, scrolls: [],
    classList: { add: name => classes.add(name), remove: name => classes.delete(name), contains: name => classes.has(name) },
    getBoundingClientRect() { return { top: this.top, bottom: this.top + this.height }; }, getClientRects() { return this.visible ? [this.getBoundingClientRect()] : []; },
    closest() { return null; }, querySelector() { return this.title || null; }, scrollIntoView(options) { this.scrolls.push(options); },
    addEventListener() {}, removeEventListener() {}, ...over };
}
// An official settings-kit row: [data-settings-row] > … > span.settings-row-title.
function officialRow(text) { const title = node({ textContent: ` ${text} ` }); const row = node({ title }); title.parentElement = row; return { row, title }; }
const settle = h => { for (let i = 0; i < 20; i++) h.step(); };

test('an official row (no data-setting-id) is found by its title, scrolled to and highlighted', () => {
  const h = harness();
  const other = officialRow('Transcript width'), wanted = officialRow('Default transcript view');
  const root = { querySelectorAll: selector => selector === '[data-settings-row]' ? [other.row, wanted.row] : [], contains: () => false };
  let done = 0;
  const off = bindSettingsAnchor(root, 'transcriptView', () => done++, h.host, 'Default transcript view');
  settle(h);
  assert.ok(wanted.title.scrolls.length >= 1, 'scrolled to the row');
  assert.ok(wanted.title.classes.has('feature-anchor-highlight'));
  assert.ok(wanted.row.classes.has('feature-anchor-row-fill'));
  assert.equal(other.title.classes.size, 0);
  assert.equal(done, 0);
  off();
});

test('a host row with the id still wins; without a label nothing but data-setting-id is matched', () => {
  const h = harness();
  const official = officialRow('Sandbox mode');
  const hostTitle = node({ textContent: 'Sandbox mode' }), hostRow = node({ title: hostTitle, dataset: { settingId: 'sandbox' } }); hostTitle.parentElement = hostRow;
  const root = { querySelectorAll: selector => selector === '[data-setting-id]' ? [hostRow] : selector === '[data-settings-row]' ? [official.row] : [], contains: () => false };
  const off = bindSettingsAnchor(root, 'sandbox', () => {}, h.host, 'Sandbox mode');
  settle(h);
  assert.ok(hostTitle.classes.has('feature-anchor-highlight'));
  assert.equal(official.title.classes.size, 0);
  off();
  const h2 = harness(), lone = officialRow('Motion'); let done = 0;
  const root2 = { querySelectorAll: selector => selector === '[data-settings-row]' ? [lone.row] : [], contains: () => false };
  bindSettingsAnchor(root2, 'motion', () => done++, h2.host);
  settle(h2); h2.advance(300);
  assert.equal(lone.title.classes.size, 0);
  assert.equal(done, 1, 'a missing row still expires');
});

test('a label no row carries falls back to the official group whose title it is (Code theme → Code appearance)', () => {
  const h = harness();
  const row = officialRow('Code font');
  const groupTitle = node({ textContent: 'Code appearance' }), group = node({ tagName: 'SECTION', title: groupTitle }); groupTitle.parentElement = group;
  const root = { querySelectorAll: selector => selector === '[data-settings-row]' ? [row.row] : selector === 'section' ? [group] : [], contains: () => false };
  const off = bindSettingsAnchor(root, 'codeTheme', () => {}, h.host, 'Code appearance');
  settle(h);
  assert.ok(groupTitle.classes.has('feature-anchor-highlight'));
  assert.equal(row.title.classes.size, 0);
  off();
});

test('Settings passes the label of an official group row to the anchor', () => {
  const source = fs.readFileSync(path.resolve(import.meta.dirname, '../src/source-settings.jsx'), 'utf8');
  const effect = source.split('\n').find(line => line.includes('return bindSettingsAnchor(presence.popup.current,highlight.id'));
  assert.ok(effect, 'anchor effect not found');
  assert.match(effect, /group\.official/);
  assert.match(effect, /officialLabel=officialRow\?\.anchorLabel\?\?officialRow\?\.label/);
  assert.match(source, /row\('codeTheme',t\('Code theme'\)[^\n]*anchorLabel:t\('Code appearance'\)/);
  assert.match(effect, /bindSettingsAnchor\(presence\.popup\.current,highlight\.id,[^;]*,window,typeof officialLabel==='string'\?officialLabel:null\)/);
});
