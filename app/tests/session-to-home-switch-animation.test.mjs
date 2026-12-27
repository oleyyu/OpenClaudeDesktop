import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  cancelHomeSwitch,
  clearHomeSwitchAnchor,
  homeSurfaceKind,
  startSessionToHomeSwitch,
} from '../src/home-switch-animation.mjs';

function makeRect({ left = 0, top = 0, width = 100, height = 40 } = {}) {
  return {
    left,
    top,
    width,
    height,
    right: left + width,
    bottom: top + height,
    x: left,
    y: top,
  };
}

class FakeDOMRect {
  constructor(x = 0, y = 0, width = 0, height = 0) {
    this.x = x;
    this.y = y;
    this.left = x;
    this.top = y;
    this.width = width;
    this.height = height;
    this.right = x + width;
    this.bottom = y + height;
  }
}

function createFakeAnimation(target, keyframes, options = {}) {
  let _startTime = null;
  const anim = {
    effect: { target, updateTiming() {} },
    keyframes,
    options,
    playState: 'running',
    get startTime() {
      return _startTime;
    },
    set startTime(v) {
      _startTime = v;
      if (v != null && !anim.canceled && !anim.finished) {
        anim.paused = false;
        anim.playState = 'running';
      }
    },
    currentTime: 0,
    onfinish: null,
    oncancel: null,
    paused: false,
    canceled: false,
    finished: false,
    pause() {
      anim.paused = true;
      anim.playState = 'paused';
    },
    play() {
      anim.paused = false;
      anim.playState = 'running';
    },
    cancel() {
      if (anim.canceled) return;
      anim.canceled = true;
      anim.playState = 'idle';
      anim.oncancel?.();
    },
    finish() {
      if (anim.finished) return;
      anim.finished = true;
      anim.playState = 'finished';
      anim.onfinish?.();
    },
  };
  return anim;
}

class FakeText {
  constructor(data) {
    this.nodeType = 3;
    this.data = String(data);
    this.textContent = String(data);
    this.parentElement = null;
  }
  cloneNode() {
    return new FakeText(this.data);
  }
}

class FakeElement {
  constructor(tag, { attrs = {}, classes = [], rect, styles = {}, text = '', scrollTop = 0, scrollLeft = 0 } = {}) {
    this.nodeType = 1;
    this.tagName = tag.toUpperCase();
    this.parentElement = null;
    this.childNodes = [];
    this.attrs = new Map();
    this.dataset = {};
    this.classList = {
      _set: new Set(classes),
      contains: (cls) => this.classList._set.has(cls),
      add: (cls) => { this.classList._set.add(cls); this._syncClass(); },
    };
    this._syncClass();
    for (const [k, v] of Object.entries(attrs)) this.setAttribute(k, v);
    this._rect = makeRect(rect);
    this._styles = {
      display: 'block',
      position: 'relative',
      visibility: 'visible',
      opacity: '1',
      filter: 'none',
      translate: 'none',
      transform: 'none',
      whiteSpace: 'normal',
      fontFamily: 'system-ui',
      fontSize: '14px',
      lineHeight: '20px',
      color: 'rgb(20, 20, 19)',
      background: 'rgb(255, 255, 255)',
      backgroundColor: 'rgb(255, 255, 255)',
      backgroundImage: 'none',
      border: '1px solid rgb(220, 220, 215)',
      borderTopWidth: '1px',
      borderRadius: '16px',
      boxShadow: '0 2px 8px rgba(0, 0, 0, 0.06)',
      paddingTop: '12px',
      paddingLeft: '12px',
      paddingRight: '12px',
      marginTop: '0px',
      minHeight: '24px',
      overflow: 'visible',
      textOverflow: 'clip',
      wordBreak: 'normal',
      overflowWrap: 'normal',
      textAlign: 'start',
      webkitLineClamp: 'none',
      containerType: 'normal',
      containerName: 'none',
      '--cds-ease-out': 'cubic-bezier(0.165, 0.84, 0.44, 1)',
      '--cds-ease-snap': 'cubic-bezier(0.32, 0.72, 0, 1)',
      ...styles,
    };
    this.style = createStyleObject();
    this.scrollTop = scrollTop;
    this.scrollLeft = scrollLeft;
    this.scrollWidth = this._rect.width;
    this.clientWidth = this._rect.width;
    this.offsetHeight = this._rect.height;
    this.isConnected = false;
    this.inert = false;
    this.ariaHidden = null;
    this._anims = [];
    if (text) this.append(new FakeText(text));
  }

  _syncClass() {
    this.className = [...this.classList._set].join(' ');
  }

  get children() {
    return this.childNodes.filter((n) => n instanceof FakeElement);
  }

  get childElementCount() {
    return this.children.length;
  }

  get firstChild() {
    return this.childNodes[0] ?? null;
  }

  get firstElementChild() {
    return this.children[0] ?? null;
  }

  get attributes() {
    return [...this.attrs.entries()].map(([name, value]) => ({ name, value }));
  }

  get textContent() {
    return this.childNodes.map((n) => n.textContent).join('');
  }

  set textContent(v) {
    this.childNodes = v ? [new FakeText(v)] : [];
  }

  setAttribute(name, value) {
    const str = String(value);
    this.attrs.set(name, str);
    if (name === 'id') this.id = str;
    if (name === 'class') {
      this.classList._set = new Set(str.split(/\s+/).filter(Boolean));
      this._syncClass();
    }
    if (name.startsWith('data-')) {
      const camel = name.slice(5).replace(/-([a-z])/g, (_, ch) => ch.toUpperCase());
      this.dataset[camel] = str;
    }
  }

  getAttribute(name) {
    return this.attrs.has(name) ? this.attrs.get(name) : null;
  }

  hasAttribute(name) {
    return this.attrs.has(name);
  }

  removeAttribute(name) {
    this.attrs.delete(name);
    if (name === 'id') delete this.id;
    if (name.startsWith('data-')) {
      const camel = name.slice(5).replace(/-([a-z])/g, (_, ch) => ch.toUpperCase());
      delete this.dataset[camel];
    }
  }

  toggleAttribute(name, force) {
    if (force) this.setAttribute(name, '');
    else this.removeAttribute(name);
  }

  _setConnected(flag) {
    this.isConnected = flag;
    for (const child of this.children) child._setConnected(flag);
  }

  append(...nodes) {
    for (const raw of nodes) {
      const node = typeof raw === 'string' ? new FakeText(raw) : raw;
      if (!node) continue;
      if (node.parentElement) {
        const idx = node.parentElement.childNodes.indexOf(node);
        if (idx >= 0) node.parentElement.childNodes.splice(idx, 1);
      }
      node.parentElement = this;
      this.childNodes.push(node);
      if (node instanceof FakeElement) node._setConnected(this.isConnected);
    }
  }

  replaceChildren(...nodes) {
    for (const child of [...this.childNodes]) {
      child.parentElement = null;
      if (child instanceof FakeElement) child._setConnected(false);
    }
    this.childNodes = [];
    this.append(...nodes);
  }

  replaceWith(next) {
    const parent = this.parentElement;
    if (!parent) return;
    const idx = parent.childNodes.indexOf(this);
    if (idx < 0) return;
    this.parentElement = null;
    this._setConnected(false);
    next.parentElement = parent;
    parent.childNodes.splice(idx, 1, next);
    if (next instanceof FakeElement) next._setConnected(parent.isConnected);
  }

  remove() {
    const parent = this.parentElement;
    if (parent) {
      const idx = parent.childNodes.indexOf(this);
      if (idx >= 0) parent.childNodes.splice(idx, 1);
      this.parentElement = null;
    }
    this._setConnected(false);
  }

  contains(other) {
    for (let cur = other; cur; cur = cur.parentElement) {
      if (cur === this) return true;
    }
    return false;
  }

  checkVisibility() {
    return this.isConnected && this._styles.display !== 'none' && this._styles.visibility !== 'hidden';
  }

  getBoundingClientRect() {
    return { ...this._rect };
  }

  animate(keyframes, options) {
    const anim = createFakeAnimation(this, keyframes, options);
    this._anims.push(anim);
    return anim;
  }

  getAnimations() {
    return this._anims.filter((a) => !a.canceled && !a.finished);
  }

  cloneNode(deep = false) {
    const clone = new FakeElement(this.tagName, {
      attrs: Object.fromEntries(this.attrs),
      classes: [...this.classList._set],
      rect: this._rect,
      styles: { ...this._styles },
      scrollTop: 0,
      scrollLeft: 0,
    });
    clone.style.cssText = this.style.cssText;
    if (deep) {
      for (const child of this.childNodes) {
        clone.append(child.cloneNode(true));
      }
    }
    return clone;
  }

  matches(selector) {
    return matchesAnySelector(this, selector);
  }

  closest(selector) {
    for (let cur = this; cur; cur = cur.parentElement) {
      if (cur.matches(selector)) return cur;
    }
    return null;
  }

  querySelector(selector) {
    return this.querySelectorAll(selector)[0] ?? null;
  }

  querySelectorAll(selector) {
    const out = [];
    const walk = (node) => {
      for (const child of node.children) {
        if (matchesAnySelector(child, selector, this)) out.push(child);
        walk(child);
      }
    };
    walk(this);
    return out;
  }
}

function createStyleObject() {
  const custom = new Map();
  const obj = {
    _cssText: '',
    get cssText() {
      return obj._cssText;
    },
    set cssText(val) {
      obj._cssText = String(val);
    },
    get length() {
      return custom.size;
    },
    setProperty(name, value) {
      custom.set(name, String(value));
      obj[name] = String(value);
      let idx = 0;
      for (const key of custom.keys()) obj[idx++] = key;
    },
    getPropertyValue(name) {
      return custom.get(name) ?? '';
    },
    removeProperty(name) {
      custom.delete(name);
      delete obj[name];
    },
  };
  return obj;
}

function splitTopLevel(str, delim) {
  const parts = [];
  let depth = 0;
  let quote = null;
  let start = 0;
  for (let i = 0; i < str.length; i += 1) {
    const ch = str[i];
    if (quote) {
      if (ch === quote) quote = null;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (ch === '(' || ch === '[') {
      depth += 1;
    } else if (ch === ')' || ch === ']') {
      depth -= 1;
    } else if (ch === delim && depth === 0) {
      parts.push(str.slice(start, i).trim());
      start = i + 1;
    }
  }
  const tail = str.slice(start).trim();
  if (tail) parts.push(tail);
  return parts;
}

function matchesSimple(el, sel) {
  let rest = sel.trim();
  if (!rest || rest === '*') return true;

  // Handle :is(...) and :not(...)
  const pseudoRe = /:(is|not|has)\(([^()]*(?:\([^()]*\)[^()]*)*)\)/g;
  const pseudos = [];
  rest = rest.replace(pseudoRe, (_, kind, inner) => {
    pseudos.push({ kind, inner });
    return '';
  });

  // Attributes [k] or [k="v"] or [k*="v"]
  const attrRe = /\[([^\]=*]+)(?:(\*?=)"?([^"\]]*)"?)?\]/g;
  let m;
  while ((m = attrRe.exec(rest)) !== null) {
    const [, name, op, val] = m;
    const actual = el.getAttribute(name);
    if (!op) {
      if (!el.hasAttribute(name)) return false;
    } else if (op === '=') {
      if (actual !== val) return false;
    } else if (op === '*=') {
      if (!actual || !actual.includes(val)) return false;
    }
  }
  rest = rest.replace(attrRe, '');

  // Pseudo-classes :first-child
  if (rest.includes(':first-child')) {
    if (!el.parentElement || el.parentElement.children[0] !== el) return false;
    rest = rest.replace(':first-child', '');
  }

  // IDs
  const idMatch = rest.match(/#([a-zA-Z0-9_-]+)/);
  if (idMatch) {
    if (el.getAttribute('id') !== idMatch[1]) return false;
    rest = rest.replace(idMatch[0], '');
  }

  // Classes
  const classRe = /\.([a-zA-Z0-9_-]+)/g;
  while ((m = classRe.exec(rest)) !== null) {
    if (!el.classList.contains(m[1])) return false;
  }
  rest = rest.replace(classRe, '');

  // Tag
  const tag = rest.trim();
  if (tag && tag !== '*' && el.tagName.toLowerCase() !== tag.toLowerCase()) return false;

  for (const { kind, inner } of pseudos) {
    if (kind === 'is') {
      if (!matchesAnySelector(el, inner)) return false;
    } else if (kind === 'not') {
      if (matchesAnySelector(el, inner)) return false;
    } else if (kind === 'has') {
      if (!el.querySelector(inner)) return false;
    }
  }
  return true;
}

function tokenizeComplex(sel) {
  const tokens = [];
  let buf = '';
  let depth = 0;
  let quote = null;
  for (let i = 0; i < sel.length; i += 1) {
    const ch = sel[i];
    if (quote) {
      buf += ch;
      if (ch === quote) quote = null;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
      buf += ch;
    } else if (ch === '(' || ch === '[') {
      depth += 1;
      buf += ch;
    } else if (ch === ')' || ch === ']') {
      depth -= 1;
      buf += ch;
    } else if (depth === 0 && ch === '>') {
      if (buf.trim()) tokens.push(buf.trim());
      tokens.push('>');
      buf = '';
    } else if (depth === 0 && /\s/.test(ch)) {
      if (buf.trim()) {
        tokens.push(buf.trim());
        buf = '';
      }
    } else {
      buf += ch;
    }
  }
  if (buf.trim()) tokens.push(buf.trim());
  return tokens;
}

function matchesComplex(el, sel, scope = null) {
  const tokens = tokenizeComplex(sel);
  if (tokens.length === 0) return false;
  let cur = el;
  let idx = tokens.length - 1;
  if (!matchesSimple(cur, tokens[idx])) return false;
  idx -= 1;
  while (idx >= 0) {
    if (tokens[idx] === '>') {
      idx -= 1;
      cur = cur.parentElement;
      if (!cur || !matchesSimple(cur, tokens[idx])) return false;
      idx -= 1;
    } else {
      const needed = tokens[idx];
      let found = null;
      for (let anc = cur.parentElement; anc && anc !== scope; anc = anc.parentElement) {
        if (matchesSimple(anc, needed)) {
          found = anc;
          break;
        }
      }
      if (!found) return false;
      cur = found;
      idx -= 1;
    }
  }
  return true;
}

function matchesAnySelector(el, selector, scope = null) {
  return splitTopLevel(selector, ',').some((part) => matchesComplex(el, part, scope));
}

function setupFakeDom({ reducedMotion = false, narrow = false } = {}) {
  const body = new FakeElement('body', { rect: { left: 0, top: 0, width: 1280, height: 860 } });
  body.isConnected = true;
  const portalRoot = new FakeElement('div', { attrs: { id: 'portal-root' }, rect: { left: 0, top: 0, width: 1280, height: 860 } });
  body.append(portalRoot);

  const documentElement = new FakeElement('html', { rect: { left: 0, top: 0, width: 1280, height: 860 } });
  documentElement.isConnected = true;
  if (reducedMotion) documentElement.setAttribute('data-reduce-motion', 'true');

  let now = 100;
  let rafSeq = 0;
  const rafQueue = new Map();
  const listeners = new Map();

  const fakeDoc = {
    body,
    documentElement,
    timeline: {
      get currentTime() {
        return now;
      },
    },
    createElement(tag) {
      return new FakeElement(tag);
    },
    createRange() {
      let targetNode = null;
      let start = 0;
      let end = 0;
      return {
        setStart(node, offset) { targetNode = node; start = offset; },
        setEnd(node, offset) { targetNode = node; end = offset; },
        selectNodeContents(node) { targetNode = node; start = 0; end = node.data?.length ?? 0; },
        getBoundingClientRect() {
          const parentRect = targetNode?.parentElement?.getBoundingClientRect?.() ?? makeRect({ left: 420, top: 260, width: 240, height: 32 });
          const len = Math.max(1, end - start);
          return new FakeDOMRect(parentRect.left + start * 10, parentRect.top, len * 10, parentRect.height);
        },
        getClientRects() {
          return [this.getBoundingClientRect()];
        },
      };
    },
    querySelector(sel) {
      return body.querySelector(sel);
    },
    querySelectorAll(sel) {
      return body.querySelectorAll(sel);
    },
  };

  const fakeWin = {
    innerWidth: 1280,
    innerHeight: 860,
    document: fakeDoc,
    matchMedia(query) {
      if (query.includes('prefers-reduced-motion')) return { matches: reducedMotion };
      if (query.includes('width < 40rem')) return { matches: narrow };
      return { matches: false };
    },
    addEventListener(type, fn, opts) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
      opts?.signal?.addEventListener('abort', () => listeners.get(type)?.delete(fn));
    },
    removeEventListener(type, fn) {
      listeners.get(type)?.delete(fn);
    },
    dispatch(type, event) {
      for (const fn of [...(listeners.get(type) ?? [])]) fn(event);
    },
  };

  const prev = {
    window: globalThis.window,
    document: globalThis.document,
    getComputedStyle: globalThis.getComputedStyle,
    requestAnimationFrame: globalThis.requestAnimationFrame,
    cancelAnimationFrame: globalThis.cancelAnimationFrame,
    performance: globalThis.performance,
    DOMRect: globalThis.DOMRect,
    Element: globalThis.Element,
    HTMLElement: globalThis.HTMLElement,
    Text: globalThis.Text,
    Node: globalThis.Node,
    SVGSVGElement: globalThis.SVGSVGElement,
    HTMLTextAreaElement: globalThis.HTMLTextAreaElement,
    HTMLImageElement: globalThis.HTMLImageElement,
    HTMLCanvasElement: globalThis.HTMLCanvasElement,
    KeyboardEvent: globalThis.KeyboardEvent,
  };

  globalThis.window = fakeWin;
  globalThis.document = fakeDoc;
  globalThis.DOMRect = FakeDOMRect;
  globalThis.Element = FakeElement;
  globalThis.HTMLElement = FakeElement;
  globalThis.Text = FakeText;
  globalThis.Node = { TEXT_NODE: 3, ELEMENT_NODE: 1 };
  globalThis.SVGSVGElement = class FakeSVG {};
  globalThis.HTMLTextAreaElement = class FakeTextarea {};
  globalThis.HTMLImageElement = class FakeImg {};
  globalThis.HTMLCanvasElement = class FakeCanvas {};
  globalThis.KeyboardEvent = class FakeKeyboardEvent {
    constructor(type, init = {}) {
      this.type = type;
      this.key = init.key ?? 'a';
      this.metaKey = !!init.metaKey;
      this.ctrlKey = !!init.ctrlKey;
      this.repeat = !!init.repeat;
    }
  };
  globalThis.getComputedStyle = (el, pseudo) => {
    const base = pseudo
      ? { content: 'none', display: 'none', visibility: 'hidden', inset: 'auto', opacity: '1', background: 'none', backgroundColor: 'rgba(0, 0, 0, 0)', backgroundImage: 'none', border: '0px none', borderTopWidth: '0px', borderRadius: '0px', boxShadow: 'none' }
      : (el?._styles ?? {});
    return {
      ...base,
      getPropertyValue(prop) {
        if (prop in base) return String(base[prop]);
        const camel = prop.replace(/-([a-z])/g, (_, ch) => ch.toUpperCase());
        return camel in base ? String(base[camel]) : '';
      },
    };
  };
  globalThis.requestAnimationFrame = (cb) => {
    const id = ++rafSeq;
    rafQueue.set(id, cb);
    return id;
  };
  globalThis.cancelAnimationFrame = (id) => {
    rafQueue.delete(id);
  };
  globalThis.performance = { now: () => now };

  const tick = (deltaMs = 16) => {
    now += deltaMs;
    const entries = [...rafQueue.entries()];
    rafQueue.clear();
    for (const [, cb] of entries) cb(now);
  };

  const cleanup = () => {
    clearHomeSwitchAnchor();
    for (const [k, v] of Object.entries(prev)) {
      if (v === undefined) delete globalThis[k];
      else globalThis[k] = v;
    }
  };

  return { body, portalRoot, fakeWin, fakeDoc, tick, cleanup };
}

function buildCodeSessionDom(body, { cloud = false, archived = false, withSidePane = false, modelLabel = 'Claude Opus 4.6' } = {}) {
  const root = new FakeElement('div', { classes: ['dframe-root'], rect: { left: 0, top: 0, width: 1280, height: 860 } });
  const sidebar = new FakeElement('nav', { classes: ['dframe-aside'], rect: { left: 0, top: 0, width: 240, height: 860 } });
  const wordmark = new FakeElement('div', { attrs: { 'data-app-wordmark': 'code' }, rect: { left: 16, top: 12, width: 80, height: 24 }, text: 'Code' });
  const navScroll = new FakeElement('div', { classes: ['dframe-nav-scroll'], rect: { left: 0, top: 48, width: 240, height: 800 } });
  const codeRow = new FakeElement('div', { attrs: { 'data-row-key': 'code-1' }, rect: { left: 8, top: 60, width: 220, height: 32 }, text: 'Code Session' });
  navScroll.append(codeRow);
  sidebar.append(wordmark, navScroll);

  const tiles = new FakeElement('div', { classes: ['stl-root'], rect: { left: 240, top: 0, width: 1040, height: 860 } });
  const chatTileWidth = withSidePane ? 620 : 1040;
  const chatTile = new FakeElement('div', { attrs: { 'data-tile-id': 'chat' }, rect: { left: 240, top: 0, width: chatTileWidth, height: 860 } });
  const panel = new FakeElement('div', {
    classes: ['source-chat-tile-content'],
    attrs: { 'data-surface': 'code', 'data-section': 'new', ...(cloud ? { 'data-cloud-active': 'true' } : {}) },
    rect: { left: 240, top: 0, width: chatTileWidth, height: 860 },
  });
  panel.style.setProperty('--local-transcript-width', '768px');

  const titlebar = new FakeElement('header', {
    classes: ['workspace-toolbar', 'st-toolbar'],
    rect: { left: 240, top: 0, width: chatTileWidth, height: 48 },
    text: 'Refactor animation',
  });

  const chatBody = new FakeElement('div', { classes: ['source-chat-body'], rect: { left: 240, top: 48, width: chatTileWidth, height: 812 } });
  const transcript = new FakeElement('div', {
    classes: [cloud ? 'acv-transcript-wrap' : 'source-transcript-frame'],
    attrs: { id: 'code-transcript-dup-id' },
    rect: { left: 240, top: 48, width: chatTileWidth, height: 670 },
    scrollTop: 240,
  });
  const scroller = new FakeElement('div', {
    classes: ['transcript'],
    rect: { left: 240, top: 48, width: chatTileWidth, height: 670 },
    scrollTop: 320,
  });
  const msg = new FakeElement('div', {
    attrs: { id: 'msg-1', 'data-rs-index': '0' },
    rect: { left: 320, top: 80, width: 520, height: 80 },
    text: 'Hello from Code conversation',
  });
  scroller.append(msg);
  transcript.append(scroller);

  const composerZone = new FakeElement('div', {
    classes: ['composer-zone', 'sc-zone'],
    attrs: { 'data-code-composer-column': '' },
    rect: { left: withSidePane ? 260 : 376, top: 730, width: withSidePane ? 580 : 768, height: 112 },
  });

  let card = null;
  if (!archived) {
    const composerRoot = new FakeElement('div', { attrs: { 'data-cds': 'ChatComposer' }, rect: { left: withSidePane ? 260 : 376, top: 730, width: withSidePane ? 580 : 768, height: 112 } });
    card = new FakeElement('div', {
      attrs: { 'data-cds-part': 'composer-card' },
      rect: { left: withSidePane ? 260 : 376, top: 730, width: withSidePane ? 580 : 768, height: 66 },
      styles: { borderRadius: '16px', boxShadow: '0 2px 6px rgba(0,0,0,0.08)' },
    });
    const editorWrap = new FakeElement('div', { rect: { left: withSidePane ? 272 : 388, top: 742, width: 460, height: 24 } });
    const editor = new FakeElement('div', {
      attrs: { 'data-cds': 'ChatComposerEditor', 'data-placeholder': 'Reply to Code...' },
      rect: { left: withSidePane ? 272 : 388, top: 742, width: 460, height: 24 },
    });
    editorWrap.append(editor);
    const actions = new FakeElement('div', { attrs: { 'data-cds': 'ChatComposerActions' }, rect: { left: withSidePane ? 760 : 1070, top: 742, width: 64, height: 32 } });
    const sendBtn = new FakeElement('button', { rect: { left: withSidePane ? 790 : 1100, top: 742, width: 32, height: 32 }, text: 'Send' });
    actions.append(sendBtn);
    card.append(editorWrap, actions);

    const chin = new FakeElement('div', { attrs: { 'data-cds': 'ChatComposerChin' }, rect: { left: withSidePane ? 260 : 376, top: 804, width: withSidePane ? 580 : 768, height: 28 } });
    const modelBtn = new FakeElement('button', {
      classes: ['sc-model-trigger'],
      attrs: { 'data-cds': 'ModelSelector' },
      rect: { left: withSidePane ? 640 : 940, top: 804, width: 120, height: 28 },
    });
    const modelSpan = new FakeElement('span', { rect: { left: withSidePane ? 648 : 948, top: 808, width: 100, height: 20 }, text: modelLabel });
    modelBtn.append(modelSpan);
    const permBtn = new FakeElement('button', { rect: { left: withSidePane ? 540 : 840, top: 804, width: 80, height: 28 }, text: 'Ask' });
    chin.append(permBtn, modelBtn);
    composerRoot.append(card, chin);
    composerZone.append(composerRoot);
  } else {
    const band = new FakeElement('div', {
      attrs: { 'data-cds': 'ChatComposerBand' },
      rect: { left: 376, top: 760, width: 768, height: 48 },
      text: 'This session is archived.',
    });
    composerZone.append(band);
  }

  chatBody.append(transcript, composerZone);
  panel.append(titlebar, chatBody);
  chatTile.append(panel);
  tiles.append(chatTile);

  if (withSidePane) {
    const filesTile = new FakeElement('div', {
      attrs: { 'data-tile-id': 'files' },
      rect: { left: 860, top: 0, width: 420, height: 860 },
      text: 'Files pane content',
    });
    tiles.append(filesTile);
  }

  root.append(sidebar, tiles);
  body.append(root);
  return { root, sidebar, wordmark, navScroll, tiles, panel, card, transcript, scroller };
}

function mountChatHomeDom(body, codeDom, { modelLabel = 'Claude Opus 4.6' } = {}) {
  // Replace main area with Chat Home, update sidebar rows & wordmark
  codeDom.tiles.remove();
  codeDom.wordmark.setAttribute('data-app-wordmark', 'chat');
  codeDom.wordmark.textContent = 'Chat';
  const chatRow = new FakeElement('div', { attrs: { 'data-row-key': 'chat-new' }, rect: { left: 8, top: 60, width: 220, height: 32 }, text: 'New chat' });
  codeDom.navScroll.replaceChildren(chatRow);

  const chatPanel = new FakeElement('div', {
    classes: ['source-chat-tile-content'],
    attrs: { 'data-surface': 'chat', 'data-section': 'new', 'data-home': '' },
    rect: { left: 240, top: 0, width: 1040, height: 860 },
  });
  const scrollCol = new FakeElement('div', {
    attrs: { 'data-new-page-scroll-column': '' },
    rect: { left: 240, top: 44, width: 1040, height: 816 },
  });
  const greetingWrap = new FakeElement('div', { rect: { left: 460, top: 270, width: 420, height: 44 } });
  const sparkHost = new FakeElement('span', { attrs: { 'data-new-page-greeting-spark': '' }, rect: { left: 460, top: 276, width: 28, height: 28 } });
  const sparkSvg = new FakeElement('svg', { rect: { left: 460, top: 276, width: 28, height: 28 } });
  sparkHost.append(sparkSvg);
  const greetingText = new FakeElement('h1', {
    attrs: { 'data-new-page-greeting-text': '' },
    rect: { left: 496, top: 270, width: 320, height: 40 },
    text: 'Good morning',
  });
  greetingWrap.append(sparkHost, greetingText);

  const composerRoot = new FakeElement('div', { attrs: { 'data-cds': 'ChatComposer' }, rect: { left: 432, top: 340, width: 656, height: 150 } });
  const card = new FakeElement('div', {
    attrs: { 'data-cds-part': 'composer-card' },
    rect: { left: 432, top: 340, width: 656, height: 112 },
    styles: { borderRadius: '20px', boxShadow: '0 4px 20px rgba(0,0,0,0.08)' },
  });
  const editorWrap = new FakeElement('div', { rect: { left: 448, top: 356, width: 600, height: 36 } });
  const editor = new FakeElement('div', {
    attrs: { 'data-cds': 'ChatComposerEditor', 'data-placeholder': 'How can I help you today?' },
    rect: { left: 448, top: 356, width: 600, height: 36 },
  });
  editorWrap.append(editor);
  const actions = new FakeElement('div', { attrs: { 'data-cds': 'ChatComposerActions' }, rect: { left: 1012, top: 408, width: 60, height: 32 } });
  const sendBtn = new FakeElement('button', { rect: { left: 1040, top: 408, width: 32, height: 32 }, text: 'Send' });
  actions.append(sendBtn);
  card.append(editorWrap, actions);

  const chin = new FakeElement('div', { attrs: { 'data-cds': 'ChatComposerChin' }, rect: { left: 432, top: 460, width: 656, height: 28 } });
  const modelBtn = new FakeElement('button', {
    classes: ['sc-model-trigger'],
    attrs: { 'data-cds': 'ModelSelector' },
    rect: { left: 940, top: 460, width: 120, height: 28 },
  });
  const modelSpan = new FakeElement('span', { rect: { left: 948, top: 464, width: 100, height: 20 }, text: modelLabel });
  modelBtn.append(modelSpan);
  chin.append(modelBtn);
  composerRoot.append(card, chin);

  scrollCol.append(greetingWrap, composerRoot);
  chatPanel.append(scrollCol);
  codeDom.root.append(chatPanel);
  return { chatPanel, scrollCol, greetingText, sparkHost, card, modelSpan, chatRow };
}

test('Code conversation -> Chat Home runs smooth morph, transcript dissolve, model glide, and greeting reveal', () => {
  const dom = setupFakeDom();
  try {
    const codeDom = buildCodeSessionDom(dom.body, { withSidePane: true, modelLabel: 'Claude Opus 4.6' });
    startSessionToHomeSwitch('code', 'chat');

    // Commit React switch to Chat Home
    const chatHome = mountChatHomeDom(dom.body, codeDom, { modelLabel: 'Claude Opus 4.6' });

    // Frame 1: detects unmount + Chat Home mount, builds overlay & queues animations
    dom.tick(16);

    const overlay = dom.portalRoot.querySelector('[data-home-switch-overlay]');
    assert.ok(overlay, 'overlay root should mount in #portal-root');

    // Verify no duplicate IDs leaked into overlay
    assert.equal(overlay.querySelector('[id="code-transcript-dup-id"]'), null, 'cloned transcript should strip IDs');
    assert.equal(overlay.querySelector('[id="msg-1"]'), null, 'cloned transcript children should strip IDs');

    // Verify transcript clone preserved scrollTop and whiteSpace reset
    const clonedScroller = overlay.querySelector('.transcript');
    assert.ok(clonedScroller, 'transcript scroller should be cloned in overlay');
    assert.equal(clonedScroller.scrollTop, 320, 'transcript scrollTop should be preserved');

    // Verify live Chat Home card is hidden immediately with fill: both (no 1-frame flash)
    const hideCardAnim = chatHome.card._anims.find((a) => a.keyframes?.filter?.[0] === 'opacity(0)');
    assert.ok(hideCardAnim, 'live Chat Home card should be hidden while morphing');
    assert.equal(hideCardAnim.options.fill, 'both', 'live card hide should apply immediately via fill: both');

    // Verify composer morph animates translate, width, height, and borderRadius from Code bottom -> Chat center
    const allOverlayAnims = [];
    const collectAnims = (el) => {
      allOverlayAnims.push(...el._anims);
      for (const ch of el.children) collectAnims(ch);
    };
    collectAnims(overlay);

    const cardMorphAnim = allOverlayAnims.find(
      (a) => Array.isArray(a.keyframes?.width) && Array.isArray(a.keyframes?.height) && Array.isArray(a.keyframes?.translate),
    );
    assert.ok(cardMorphAnim, 'composer card morph animation should run');
    assert.deepEqual(cardMorphAnim.keyframes.width, ['580px', '656px']);
    assert.deepEqual(cardMorphAnim.keyframes.height, ['66px', '112px']);
    assert.deepEqual(cardMorphAnim.keyframes.translate, ['-172px 390px', '0px 0px']);
    assert.deepEqual(cardMorphAnim.keyframes.borderRadius, ['16px', '20px']);
    assert.equal(cardMorphAnim.keyframes.boxShadow, undefined, 'boxShadow should not be per-frame interpolated on main thread');
    assert.equal(cardMorphAnim.options.duration, 360);

    // Verify trailing Send action rides the card's bottom-right corner delta (dw=-76, dh=-46)
    const trailingCornerPin = allOverlayAnims.find((a) => a.keyframes?.translate?.[0] === '-76px -46px');
    assert.ok(trailingCornerPin, 'incoming trailing action cluster should track bottom-right corner of morphing card');

    // Verify transcript recedes upward with subtle scale and side pane parts rightward
    const transcriptLift = allOverlayAnims.find((a) => a.keyframes?.translate?.[1] === '0px -14px');
    const transcriptScale = allOverlayAnims.find((a) => a.keyframes?.scale?.[1] === '0.988');
    const sidePaneDrift = allOverlayAnims.find((a) => a.keyframes?.translate?.[1] === '16px 0px');
    assert.ok(transcriptLift, 'outgoing transcript should lift upward as it dissolves');
    assert.ok(transcriptScale, 'outgoing transcript should gently recede in depth');
    assert.ok(sidePaneDrift, 'outgoing side pane should drift right as it dissolves');

    // Verify incoming Chat Home greeting & spark & sidebar animate in
    assert.ok(chatHome.greetingText._anims.some((a) => a.keyframes?.opacity?.[0] === 0), 'live greeting hidden during grapheme reveal');
    assert.ok(chatHome.sparkHost._anims.some((a) => a.keyframes?.scale === 0.1), 'Claude Spark should spring in');
    assert.ok(chatHome.chatRow._anims.some((a) => a.keyframes?.opacity === 0), 'new Chat sidebar row should reveal in');

    // Verify Model Selector label FLIP-glides
    assert.ok(chatHome.modelSpan._anims.some((a) => a.keyframes?.opacity?.[0] === 0), 'target model label hidden while gliding');

    // Frame 2: flushes pending frame batch
    dom.tick(16);
    assert.equal(cardMorphAnim.playState, 'running', 'batched animations should start running after flush');

    // Finish card morph -> restores live Chat Home card
    cardMorphAnim.finish();
    assert.equal(hideCardAnim.canceled, true, 'live Chat Home card should be unhidden when morph finishes');
  } finally {
    dom.cleanup();
  }
});

test('Cloud Code conversation (.acv-transcript-wrap) -> Chat Home runs smooth transition', () => {
  const dom = setupFakeDom();
  try {
    const codeDom = buildCodeSessionDom(dom.body, { cloud: true });
    startSessionToHomeSwitch('code', 'chat');
    mountChatHomeDom(dom.body, codeDom);

    dom.tick(16);
    const overlay = dom.portalRoot.querySelector('[data-home-switch-overlay]');
    assert.ok(overlay, 'overlay should mount for cloud Code -> Chat Home');
    assert.ok(overlay.querySelector('.acv-transcript-wrap'), 'cloud transcript wrap should be cloned for dissolve');
  } finally {
    dom.cleanup();
  }
});

test('Archived Code conversation (no composer card) -> Chat Home falls back to smooth card rise', () => {
  const dom = setupFakeDom();
  try {
    const codeDom = buildCodeSessionDom(dom.body, { archived: true });
    startSessionToHomeSwitch('code', 'chat');
    const chatHome = mountChatHomeDom(dom.body, codeDom);

    dom.tick(16);
    const cardRise = chatHome.card._anims.find((a) => a.keyframes?.translate?.[0] === '0 14px');
    assert.ok(cardRise, 'Chat Home composer card should smoothly rise in when outgoing Code session has no composer card');
  } finally {
    dom.cleanup();
  }
});

test('User typing mid-transition immediately finishes composer morph', () => {
  const dom = setupFakeDom();
  try {
    const codeDom = buildCodeSessionDom(dom.body);
    startSessionToHomeSwitch('code', 'chat');
    const chatHome = mountChatHomeDom(dom.body, codeDom);

    dom.tick(16);
    dom.tick(16);
    const hideCardAnim = chatHome.card._anims.find((a) => a.keyframes?.filter?.[0] === 'opacity(0)');
    assert.equal(hideCardAnim.canceled, false);

    dom.fakeWin.dispatch('keydown', new globalThis.KeyboardEvent('keydown', { key: 'h' }));
    assert.equal(hideCardAnim.canceled, true, 'typing must immediately reveal the live composer card');
  } finally {
    dom.cleanup();
  }
});

test('Reduced motion and cancelHomeSwitch cleanly skip/teardown transition', () => {
  const domReduced = setupFakeDom({ reducedMotion: true });
  try {
    const codeDom = buildCodeSessionDom(domReduced.body);
    startSessionToHomeSwitch('code', 'chat');
    mountChatHomeDom(domReduced.body, codeDom);
    domReduced.tick(16);
    assert.equal(domReduced.portalRoot.querySelector('[data-home-switch-overlay]'), null, 'reduced motion should not mount overlay');
  } finally {
    domReduced.cleanup();
  }

  const domCancel = setupFakeDom();
  try {
    const codeDom = buildCodeSessionDom(domCancel.body);
    startSessionToHomeSwitch('code', 'chat');
    mountChatHomeDom(domCancel.body, codeDom);
    domCancel.tick(16);
    assert.ok(domCancel.portalRoot.querySelector('[data-home-switch-overlay]'));
    cancelHomeSwitch();
    assert.equal(domCancel.portalRoot.querySelector('[data-home-switch-overlay]'), null, 'cancelHomeSwitch should remove overlay');
  } finally {
    domCancel.cleanup();
  }
});

test('Multi-span model + effort + Ultracode label glides to Chat Home pill trigger, v4 sidebar rows cascade, and long transcripts prune offscreen rows', () => {
  const dom = setupFakeDom();
  try {
    const codeDom = buildCodeSessionDom(dom.body, { modelLabel: 'Gemini Carbon' });

    // Upgrade sidebar to v4 aside.dframe-sidebar with persistent top [data-row] whose label changes + session rows
    const v4Aside = new FakeElement('aside', { classes: ['dframe-sidebar'], rect: { left: 0, top: 0, width: 240, height: 860 } });
    const newRow = new FakeElement('div', { attrs: { 'data-row': '' }, rect: { left: 8, top: 48, width: 220, height: 30 } });
    const newRowLabel = new FakeElement('span', { attrs: { 'data-row-label': '' }, rect: { left: 32, top: 52, width: 160, height: 20 }, text: 'New session' });
    newRow.append(newRowLabel);
    const searchRow = new FakeElement('div', { attrs: { 'data-row': '' }, rect: { left: 8, top: 82, width: 220, height: 30 }, text: 'Search' });
    v4Aside.append(newRow, searchRow);
    codeDom.sidebar.replaceWith(v4Aside);

    // Build 30-turn .source-transcript-content inside scroller (only turns 25..28 intersect viewport [48, 718])
    const contentList = new FakeElement('div', { classes: ['source-transcript-content'], rect: { left: 240, top: -1800, width: 1040, height: 2600 } });
    for (let i = 0; i < 30; i += 1) {
      const top = -1800 + i * 85;
      const turn = new FakeElement('div', {
        classes: ['source-message'],
        attrs: { 'data-turn-idx': String(i) },
        rect: { left: 320, top, width: 520, height: 75 },
        text: `Turn #${i}`,
      });
      contentList.append(turn);
    }
    codeDom.scroller.replaceChildren(contentList);

    // Replace Code model span with multi-span ComposerModelTrigger structure: Name + High + · Ultracode
    const codeModelBtn = codeDom.panel.querySelector('[data-cds="ModelSelector"]');
    const codeTruncate = new FakeElement('span', { classes: ['truncate'], rect: { left: 948, top: 808, width: 140, height: 20 } });
    codeTruncate.append(new FakeText('Gemini Carbon'));
    codeTruncate.append(new FakeElement('span', { classes: ['sc-effort-tail'], rect: { left: 1030, top: 808, width: 32, height: 20 }, text: ' High' }));
    codeTruncate.append(new FakeElement('span', { classes: ['sc-ultracode-tail'], rect: { left: 1064, top: 808, width: 64, height: 20 }, text: ' · Ultracode' }));
    codeModelBtn.replaceChildren(codeTruncate);

    startSessionToHomeSwitch('code', 'chat');

    // Commit React switch to Chat & Cowork Home
    const chatHome = mountChatHomeDom(dom.body, codeDom, { modelLabel: 'Gemini Carbon' });

    // Update persistent v4 sidebar [data-row] label from "New session" -> "New chat" and mount Chat & Cowork group + rows
    newRowLabel.textContent = 'New chat';
    const recentsHeader = new FakeElement('div', { attrs: { 'data-sidebar-group-label': '' }, rect: { left: 8, top: 130, width: 220, height: 24 }, text: 'Recents' });
    const recentChatRow = new FakeElement('div', { attrs: { 'data-row-key': 'chat:123' }, rect: { left: 8, top: 158, width: 220, height: 30 }, text: 'Design polish' });
    v4Aside.append(recentsHeader, recentChatRow);

    // Mount Chat Home header with .st-toolbar .st-trailing > [data-incognito-ghost]
    const chatHeader = new FakeElement('header', { classes: ['workspace-toolbar', 'st-toolbar'], rect: { left: 240, top: 0, width: 1040, height: 44 } });
    const chatTrailing = new FakeElement('div', { classes: ['st-trailing'], rect: { left: 1236, top: 8, width: 32, height: 28 } });
    const ghostBtn = new FakeElement('button', { attrs: { 'data-incognito-ghost': '' }, rect: { left: 1236, top: 8, width: 28, height: 28 }, text: 'Ghost' });
    chatTrailing.append(ghostBtn);
    chatHeader.append(chatTrailing);
    chatHome.chatPanel.append(chatHeader);

    // Replace Chat Home model button contents with ChatModelTrigger pill structure (two sibling spans, no direct text on outer span)
    const chatModelBtn = chatHome.chatPanel.querySelector('[data-cds="ModelSelector"]');
    const pillOuter = new FakeElement('span', { classes: ['flex'], rect: { left: 948, top: 464, width: 112, height: 20 } });
    const pillBase = new FakeElement('span', { classes: ['truncate'], rect: { left: 948, top: 464, width: 80, height: 20 }, text: 'Gemini Carbon' });
    const pillEffort = new FakeElement('span', { rect: { left: 1028, top: 464, width: 32, height: 20 }, text: ' High' });
    pillOuter.append(pillBase, pillEffort);
    chatModelBtn.replaceChildren(pillOuter);

    dom.tick(16);

    const overlay = dom.portalRoot.querySelector('[data-home-switch-overlay]');
    assert.ok(overlay, 'overlay mounted');

    // 1. Verify off-screen turns (e.g. turn 0..18) were pruned from cloned transcript while visible turns remain
    const clonedTurns = overlay.querySelectorAll('.source-message');
    assert.ok(clonedTurns.length > 0 && clonedTurns.length < 15, `expected pruned visible turns (<15), got ${clonedTurns.length}`);
    assert.equal(overlay.querySelector('[data-turn-idx="0"]'), null, 'far off-screen top turn should be pruned');

    // 2. Verify multi-span Model + Effort pill matched & started FLIP-glide onto pillOuter
    assert.ok(pillOuter._anims.some((a) => a.keyframes?.opacity?.[0] === 0), 'Chat Home multi-span pill label should be hidden for FLIP glide');

    // 3. Verify v4 sidebar: changed label animates, unchanged Search stays steady, new group & row animate in
    assert.ok(newRowLabel._anims.some((a) => a.keyframes?.opacity === 0), 'changed-text top row label ("New session" -> "New chat") should reveal in');
    assert.equal(searchRow._anims.length, 0, 'unchanged Search row should stay rock-steady');
    assert.ok(recentsHeader._anims.some((a) => a.keyframes?.opacity === 0), 'v4 sidebar group header should reveal in');
    assert.ok(recentChatRow._anims.some((a) => a.keyframes?.opacity === 0), 'v4 sidebar session row should reveal in');

    // 4. Verify Chat & Cowork top-right Ghost incognito button reveals in
    assert.ok(ghostBtn._anims.some((a) => a.keyframes?.opacity === 0), 'Chat & Cowork .st-toolbar trailing Ghost button should reveal in');
  } finally {
    dom.cleanup();
  }
});

test('homeSurfaceKind and main.jsx wiring cover Code conversation -> Chat/Cowork home switch', () => {
  assert.equal(homeSurfaceKind('code'), 'code');
  assert.equal(homeSurfaceKind('chat'), 'chat');
  assert.equal(homeSurfaceKind('cowork'), 'chat');

  const mainSrc = fs.readFileSync(path.resolve(import.meta.dirname, '../src/main.jsx'), 'utf8');
  assert.match(mainSrc, /startSessionToHomeSwitch/, 'main.jsx should import and invoke startSessionToHomeSwitch');
  assert.match(
    mainSrc,
    /fromSession && toHome && fromSession !== toHome[\s\S]*startSessionToHomeSwitch\(fromSession, toHome\)/,
    'openSession should trigger startSessionToHomeSwitch when leaving a Code conversation for Chat/Cowork home',
  );
});
