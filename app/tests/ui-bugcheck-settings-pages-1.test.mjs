import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import { setModelName } from '../electron/prefs/model-names.mjs';

// ui-bugcheck settings-pages-1: an input method's Escape (cancel the candidates) reaches the page as a keydown with
// key 'Escape', isComposing true and keyCode 229. The Settings root's onKeyDown closed the whole dialog on it, so an
// unsaved Global / Project instructions draft (and the Theme text fields) was lost; ModelNameField's own Escape branch put
// the saved display name back mid-composition. Both must leave a composing Escape (and Enter) to the input method.
const appRoot = path.resolve(import.meta.dirname, '..');
const h = React.createElement;
const composing = (key, extra = {}) => ({ key, nativeEvent: { isComposing: true, keyCode: 229 }, ...extra });
const plain = (key, extra = {}) => ({ key, nativeEvent: { isComposing: false, keyCode: key === 'Escape' ? 27 : 13 }, ...extra });
const spy = () => { const calls = []; const fn = () => { calls.push(1); }; fn.calls = calls; return fn; };
const event = (base) => { const prevent = spy(), stop = spy(); return Object.assign(base, { altKey: false, metaKey: false, ctrlKey: false, shiftKey: false, preventDefault: prevent, stopPropagation: stop, prevent, stop }); };

// The Settings root <section>'s onKeyDown, taken from source-settings.jsx as written and run over stand-ins for the
// names it closes over.
function rootKeyDown() {
  const source = fs.readFileSync(path.join(appRoot, 'src/source-settings.jsx'), 'utf8');
  const start = source.indexOf('onKeyDown={e=>{if(!usagePage&&');
  assert.ok(start > 0, 'Settings root onKeyDown not found');
  let depth = 0, end = start + 'onKeyDown={'.length;
  for (let i = end - 1; i < source.length; i++) { if (source[i] === '{') depth++; else if (source[i] === '}') { depth--; if (depth === 0) { end = i; break; } } }
  const body = source.slice(start + 'onKeyDown={'.length, end);
  const closes = spy();
  const fn = new Function('usagePage', 'search', 'close', 'root', 'document', `return (${body});`)(false, { current: null }, { current: closes }, { current: { querySelectorAll: () => [] } }, { activeElement: null });
  return { fn, closes };
}

test('Settings root: a composing Escape (isComposing or keyCode 229) does not close Settings; a plain Escape still does', () => {
  for (const nativeEvent of [{ isComposing: true, keyCode: 229 }, { isComposing: false, keyCode: 229 }, { isComposing: true, keyCode: 27 }]) {
    const { fn, closes } = rootKeyDown();
    const e = event({ key: 'Escape', nativeEvent });
    fn(e);
    assert.equal(closes.calls.length, 0, JSON.stringify(nativeEvent));
    assert.equal(e.prevent.calls.length, 0, 'the input method keeps its Escape');
  }
  const { fn, closes } = rootKeyDown();
  const e = event(plain('Escape'));
  fn(e);
  assert.equal(closes.calls.length, 1);
  assert.equal(e.prevent.calls.length, 1);
});

// ModelNameField in real React over a small fake DOM (as ui-bugcheck-settings-pages-4); its onKeyDown is the prop React
// attached to the input. Its row / disclosure / button imports are not part of the field and are stubbed.
const STUBS = { './source-settings-kit.jsx': 'export const SettingRow = () => null;', './source-disclosure.jsx': 'export const SourceDisclosure = () => null;', './source-settings-button.jsx': 'export const SourceSettingsButton = () => null;' };
const stubs = { name: 'model-names-test-stubs', enforce: 'pre',
  resolveId(id, importer) { if (STUBS[id] && /source-settings-model-names\.jsx$/.test(importer || '')) return `\0model-names-stub:${id}`; },
  load(id) { if (id.startsWith('\0model-names-stub:')) return STUBS[id.slice('\0model-names-stub:'.length)]; } };
let server, Names;
before(async () => {
  server = await createServer({ configFile: false, root: appRoot, plugins: [stubs, react()],
    server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom', logLevel: 'error' });
  Names = await server.ssrLoadModule('/src/source-settings-model-names.jsx');
});
after(() => server?.close());

function fakeDom() {
  const document = { nodeType: 9, nodeName: '#document', activeElement: null, addEventListener() {}, removeEventListener() {} };
  class Element {
    constructor(tag) { Object.assign(this, { tagName: tag.toUpperCase(), nodeName: tag.toUpperCase(), localName: tag, nodeType: 1, namespaceURI: 'http://www.w3.org/1999/xhtml', ownerDocument: document, childNodes: [], parentNode: null, attributes: new Map(), style: {} }); }
    get firstChild() { return this.childNodes[0] ?? null; }
    set textContent(value) { this.childNodes = value ? [document.createTextNode(value)] : []; }
    get textContent() { return this.childNodes.map(node => (node.nodeType === 3 ? node.nodeValue : node.textContent) ?? '').join(''); }
    setAttribute(name, value) { this.attributes.set(name, String(value)); }
    getAttribute(name) { return this.attributes.has(name) ? this.attributes.get(name) : null; }
    hasAttribute(name) { return this.attributes.has(name); }
    removeAttribute(name) { this.attributes.delete(name); }
    appendChild(child) { this.childNodes.push(child); child.parentNode = this; return child; }
    insertBefore(child, ref) { const index = ref ? this.childNodes.indexOf(ref) : -1; if (index < 0) this.childNodes.push(child); else this.childNodes.splice(index, 0, child); child.parentNode = this; return child; }
    removeChild(child) { const index = this.childNodes.indexOf(child); if (index >= 0) this.childNodes.splice(index, 1); child.parentNode = null; return child; }
    addEventListener() {} removeEventListener() {} focus() { document.activeElement = this; }
  }
  Object.assign(document, { createElement: tag => new Element(tag), createTextNode: text => ({ nodeType: 3, nodeName: '#text', nodeValue: text, textContent: text, ownerDocument: document, parentNode: null }) });
  document.body = new Element('body');
  const window = { document, HTMLIFrameElement: class {}, setTimeout, clearTimeout };
  document.defaultView = window;
  return { document, window, Element };
}
const walk = (node, out = []) => { if (node?.nodeType === 1) { out.push(node); node.childNodes.forEach(child => walk(child, out)); } return out; };
const reactProps = node => node[Object.keys(node).find(key => key.startsWith('__reactProps$'))];

async function mount(run) {
  const dom = fakeDom();
  const saved = ['window', 'document'].map(name => [name, Object.getOwnPropertyDescriptor(globalThis, name)]);
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  Object.defineProperty(globalThis, 'window', { value: dom.window, configurable: true, writable: true });
  Object.defineProperty(globalThis, 'document', { value: dom.document, configurable: true, writable: true });
  const container = dom.document.body.appendChild(new dom.Element('div'));
  const root = createRoot(container);
  const saves = [];
  try {
    await act(async () => root.render(h(Names.ModelNameField, { model: { model: 'fixture-model', displayName: 'Fixture' }, names: setModelName({}, 'fixture', 'fixture-model', 'Saved name'), coreId: 'fixture', onSave: async patch => { saves.push(patch); }, onError: () => {} })));
    const input = walk(container).find(node => node.localName === 'input');
    await run({ input, keyDown: e => reactProps(input).onKeyDown(e), saves });
  } finally {
    await act(async () => root.unmount());
    for (const [name, descriptor] of saved) { if (descriptor) Object.defineProperty(globalThis, name, descriptor); else delete globalThis[name]; }
  }
}

test('Model display name: a composing Escape keeps the typed text and is not the field’s revert; a plain Escape reverts', async () => {
  await mount(async ({ keyDown }) => {
    const field = { value: 'Saved name nihao', blurred: 0, blur() { this.blurred++; } };
    const e = event(composing('Escape', { currentTarget: field }));
    keyDown(e);
    assert.equal(field.value, 'Saved name nihao');
    assert.equal(e.prevent.calls.length, 0);
    const enter = event(composing('Enter', { currentTarget: field }));
    keyDown(enter);
    assert.equal(field.blurred, 0, 'a composing Enter confirms the candidates, it does not commit the field');
    const escape = event(plain('Escape', { currentTarget: field }));
    keyDown(escape);
    assert.equal(field.value, 'Saved name');
    assert.equal(escape.stop.calls.length, 1);
    const commit = event(plain('Enter', { currentTarget: field }));
    keyDown(commit);
    assert.equal(field.blurred, 1);
  });
});
