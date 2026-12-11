import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';

// ui-bugcheck settings-pages-4: Settings › Your Claude › Persona › Assistant name saves text.trim(). A draft with
// outer spaces ("Bob ", " Al") used to stay in the field after a successful save, so draft !== value kept Save and
// Discard on screen for good. The real PersonaTextField runs here in real React over a small fake DOM; the input's
// onChange and the form's onSubmit are the props React attached to the nodes. The icon picker's modules (segments, spark,
// icons) read the DOM when they load and are not part of the text field, so they are stubbed here.
const h = React.createElement;
const STUBS = { './source-segments.jsx': 'export const SourceSegments = () => null;', './source-spark.jsx': 'export const PersonaSparkGlyph = () => null;', './icons': 'export const Icon = () => null;' };
const stubs = { name: 'persona-test-stubs', enforce: 'pre',
  resolveId(id, importer) { if (STUBS[id] && /source-settings-(persona|button)\.jsx$/.test(importer || '')) return `\0persona-stub:${id}`; },
  load(id) { if (id.startsWith('\0persona-stub:')) return STUBS[id.slice('\0persona-stub:'.length)]; } };
let server, Persona;
before(async () => {
  server = await createServer({ configFile: false, root: path.resolve(import.meta.dirname, '..'), plugins: [stubs, react()],
    server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom', logLevel: 'error' });
  Persona = await server.ssrLoadModule('/src/source-settings-persona.jsx');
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

// A parent like source-settings.jsx: onSave writes the trimmed text, and the saved value comes back as the prop.
async function mount(run) {
  const dom = fakeDom();
  const saved = ['window', 'document'].map(name => [name, Object.getOwnPropertyDescriptor(globalThis, name)]);
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  Object.defineProperty(globalThis, 'window', { value: dom.window, configurable: true, writable: true });
  Object.defineProperty(globalThis, 'document', { value: dom.document, configurable: true, writable: true });
  const container = dom.document.body.appendChild(new dom.Element('div'));
  const root = createRoot(container);
  const state = { value: '', saves: [], gate: null, fail: null };
  const render = () => root.render(h(Persona.PersonaTextField, { label: 'Assistant name', value: state.value, placeholder: 'Claude', maxLength: 40,
    validate: () => '', onSave: async text => {
      state.saves.push(text);
      if (state.gate) await state.gate;
      if (state.fail) throw new Error(state.fail);
      state.value = text.trim(); render();
    } }));
  const nodes = () => walk(container);
  const input = () => nodes().find(node => node.localName === 'input');
  const form = () => nodes().find(node => node.localName === 'form');
  const view = () => ({ field: reactProps(input()).value, buttons: nodes().filter(node => node.localName === 'button').map(node => node.textContent.trim()) });
  const type = async text => { await act(async () => reactProps(input()).onChange({ currentTarget: { value: text } })); };
  const settle = () => new Promise(resolve => setTimeout(resolve, 0));
  const submit = () => act(async () => { reactProps(form()).onSubmit({ preventDefault() {}, stopPropagation() {} }); await settle(); });
  try {
    await act(async () => render());
    await run({ state, view, type, submit, rerender: () => act(async () => render()) });
  } finally {
    await act(async () => root.unmount());
    for (const [name, descriptor] of saved) { if (descriptor) Object.defineProperty(globalThis, name, descriptor); else delete globalThis[name]; }
  }
}

test('a trailing space: the save succeeds, the field shows the saved name and Save / Discard go away', async () => {
  await mount(async ({ state, view, type, submit }) => {
    await type('Bob ');
    assert.deepEqual(view(), { field: 'Bob ', buttons: ['Save', 'Discard'] });
    await submit();
    assert.deepEqual(state.saves, ['Bob ']);
    assert.equal(state.value, 'Bob');
    assert.deepEqual(view(), { field: 'Bob', buttons: [] });
  });
});

test('a leading space, and an already-saved name with only a space added', async () => {
  await mount(async ({ state, view, type, submit }) => {
    await type(' Al'); await submit();
    assert.deepEqual([state.value, view()], ['Al', { field: 'Al', buttons: [] }]);
    // The saved value does not change ("Al" again), so no prop change can settle the draft.
    await type('Al '); await submit();
    assert.deepEqual([state.saves, state.value, view()], [[' Al', 'Al '], 'Al', { field: 'Al', buttons: [] }]);
  });
});

test('typing while the save is in flight keeps the new draft; a failed save keeps the typed text', async () => {
  await mount(async ({ state, view, type, submit }) => {
    let open; state.gate = new Promise(resolve => { open = resolve; });
    await type('Bob ');
    await submit();
    assert.deepEqual(state.saves, ['Bob ']);
    await type('Bob Smith');
    await act(async () => { open(); await new Promise(resolve => setTimeout(resolve, 0)); });
    assert.equal(state.value, 'Bob');
    assert.deepEqual(view(), { field: 'Bob Smith', buttons: ['Save', 'Discard'] });
    state.gate = null; state.fail = 'disk full';
    await type('Cy '); await submit();
    assert.equal(state.value, 'Bob');
    assert.equal(view().field, 'Cy ');
    assert.deepEqual(view().buttons, ['Save', 'Discard']);
  });
});

test('no spaces: unchanged behaviour', async () => {
  await mount(async ({ state, view, type, submit }) => {
    await type('Cy'); await submit();
    assert.deepEqual([state.value, view()], ['Cy', { field: 'Cy', buttons: [] }]);
  });
});
