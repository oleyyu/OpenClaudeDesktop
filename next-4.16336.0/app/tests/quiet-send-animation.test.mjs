import assert from 'node:assert/strict';
import test from 'node:test';
import { isReducedMotion, playQuietSendLanding, readCssTiming, startQuietSendAnimation } from '../src/quiet-send-animation.mjs';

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

function makeElement(tag, { attrs = {}, classes = [], rect, styles = {}, textContent = '', scrollTop = 0 } = {}) {
  const attrMap = new Map(Object.entries(attrs));
  const classSet = new Set(classes);
  const children = [];
  const animCalls = [];
  const style = {};
  const el = {
    nodeType: 1,
    tagName: tag.toUpperCase(),
    parentElement: null,
    ownerDocument: null,
    children,
    style,
    scrollTop,
    clientLeft: 0,
    clientTop: 0,
    isConnected: true,
    inert: false,
    _textContent: textContent,
    _rect: makeRect(rect),
    _styles: {
      font: '400 14px sans-serif',
      color: 'rgb(20, 20, 19)',
      marginInlineStart: '0px',
      paddingInlineStart: '12px',
      backgroundColor: 'rgb(255, 255, 255)',
      display: 'flex',
      '--cds-dur-slow': '.45s',
      '--cds-dur-snap': '.12s',
      '--cds-ease-snap': 'cubic-bezier(.32, .72, 0, 1)',
      '--cds-ease-out': 'cubic-bezier(.165, .84, .44, 1)',
      ...styles,
    },
    _animCalls: animCalls,
    _activeAnimations: [],
    get textContent() {
      return el._textContent;
    },
    set textContent(v) {
      el._textContent = v;
    },
    getAttribute(name) {
      return attrMap.has(name) ? attrMap.get(name) : null;
    },
    hasAttribute(name) {
      return attrMap.has(name);
    },
    setAttribute(name, value) {
      attrMap.set(name, String(value));
    },
    removeAttribute(name) {
      attrMap.delete(name);
    },
    append(...nodes) {
      for (const node of nodes) {
        node.parentElement = el;
        node.ownerDocument = el.ownerDocument;
        node.isConnected = el.isConnected;
        children.push(node);
      }
    },
    remove() {
      if (el.parentElement) {
        const idx = el.parentElement.children.indexOf(el);
        if (idx >= 0) el.parentElement.children.splice(idx, 1);
        el.parentElement = null;
      }
      el.isConnected = false;
    },
    contains(other) {
      for (let cur = other; cur; cur = cur.parentElement) {
        if (cur === el) return true;
      }
      return false;
    },
    matches(selector) {
      return selector.split(',').map((s) => s.trim()).some((part) => matchesSimple(el, part));
    },
    closest(selector) {
      for (let cur = el; cur; cur = cur.parentElement) {
        if (cur.matches(selector)) return cur;
      }
      return null;
    },
    querySelector(selector) {
      return el.querySelectorAll(selector)[0] ?? null;
    },
    querySelectorAll(selector) {
      const results = [];
      const parts = selector.split(',').map((s) => s.trim());
      const walk = (node) => {
        for (const child of node.children) {
          if (parts.some((p) => matchesSelector(child, p, el))) results.push(child);
          walk(child);
        }
      };
      walk(el);
      return results;
    },
    getBoundingClientRect() {
      return { ...el._rect };
    },
    cloneNode() {
      return makeElement(tag, {
        attrs: Object.fromEntries(attrMap),
        classes: [...classSet],
        rect: el._rect,
        styles: { ...el._styles },
        textContent: el._textContent,
        scrollTop: el.scrollTop,
      });
    },
    animate(keyframes, options) {
      const listeners = new Map();
      const anim = {
        keyframes,
        options,
        cancelled: false,
        cancel() {
          anim.cancelled = true;
          listeners.get('cancel')?.forEach((fn) => fn());
        },
        finish() {
          listeners.get('finish')?.forEach((fn) => fn());
        },
        addEventListener(type, fn) {
          if (!listeners.has(type)) listeners.set(type, []);
          listeners.get(type).push(fn);
        },
      };
      animCalls.push(anim);
      return anim;
    },
    getAnimations() {
      return el._activeAnimations;
    },
    _classSet: classSet,
    _attrMap: attrMap,
  };
  return el;
}

function matchesSimple(el, part) {
  if (!part) return false;
  if (part === '*') return true;
  if (part.startsWith(':is(') && part.endsWith(')')) {
    return part.slice(4, -1).split(',').map((s) => s.trim()).some((sub) => matchesSimple(el, sub));
  }
  const tokens = part.match(/(\.[A-Za-z0-9_-]+|\[[^\]]+\]|[a-zA-Z][a-zA-Z0-9-]*)/g) ?? [];
  if (tokens.length === 0) return false;
  return tokens.every((tok) => {
    if (tok.startsWith('.')) return el._classSet.has(tok.slice(1));
    if (tok.startsWith('[')) {
      const inner = tok.slice(1, -1);
      const eq = inner.indexOf('=');
      if (eq === -1) return el.hasAttribute(inner);
      const key = inner.slice(0, eq);
      const val = inner.slice(eq + 1).replace(/^"|"$/g, '');
      return el.getAttribute(key) === val;
    }
    return el.tagName === tok.toUpperCase();
  });
}

function matchesSelector(el, selector, root) {
  if (selector.includes(' > ')) {
    const [parentSel, childSel] = selector.split(' > ').map((s) => s.trim());
    return matchesSimple(el, childSel) && !!el.parentElement && matchesSimple(el.parentElement, parentSel);
  }
  return matchesSimple(el, selector);
}

function makeFixture() {
  let now = 1000;
  const rafQueue = [];
  let nextRafId = 1;
  const doc = {
    nodeType: 9,
    documentElement: { dataset: {} },
    defaultView: null,
    querySelector(sel) { return panel.matches(sel) ? panel : panel.querySelector(sel); },
    querySelectorAll(sel) { return panel.querySelectorAll(sel); },
  };
  const win = {
    document: doc,
    performance: { now: () => now },
    matchMedia: () => ({ matches: false }),
    getComputedStyle: (el) => ({
      ...el._styles,
      getPropertyValue: (prop) => el._styles[prop] ?? '',
    }),
    requestAnimationFrame(fn) {
      const id = nextRafId++;
      rafQueue.push({ id, fn, cancelled: false });
      return id;
    },
    cancelAnimationFrame(id) {
      const item = rafQueue.find((entry) => entry.id === id);
      if (item) item.cancelled = true;
    },
    _advance(ms = 16) {
      now += ms;
      const batch = rafQueue.splice(0);
      for (const item of batch) {
        if (!item.cancelled) item.fn();
      }
    },
  };
  doc.defaultView = win;

  const panel = makeElement('div', {
    classes: ['source-chat-tile-content'],
    attrs: { 'data-surface': 'code', 'data-quiet-start': '' },
    rect: { left: 200, top: 0, width: 1000, height: 900 },
  });
  panel.ownerDocument = doc;

  const greeting = makeElement('div', { attrs: { 'data-quiet-greeting': '' }, rect: { left: 372, top: 260, width: 656, height: 48 } });
  const dockCol = makeElement('div', { classes: ['code-dock-column'], rect: { left: 372, top: 340, width: 656, height: 140 } });
  const column = makeElement('div', { classes: ['composer-zone'], attrs: { 'data-code-composer-column': '' }, rect: { left: 372, top: 340, width: 656, height: 140 } });
  const clawdWrap = makeElement('div', { attrs: { 'data-quiet-clawd': '' } });
  const clawdChild = makeElement('div', { attrs: { 'data-testid': 'start-card-clawd' } });
  clawdWrap.append(clawdChild);

  const composer = makeElement('div', { attrs: { 'data-cds': 'ChatComposer' } });
  const card = makeElement('div', {
    classes: ['sc-card'],
    rect: { left: 372, top: 360, width: 656, height: 112 },
    styles: { backgroundColor: 'rgb(255, 255, 255)' },
  });
  const editorWrap = makeElement('div', { rect: { left: 384, top: 372, width: 632, height: 52 } });
  const editor = makeElement('div', {
    attrs: { 'data-cds': 'ChatComposerEditor' },
    rect: { left: 388, top: 376, width: 624, height: 48 },
    textContent: 'Ship the quiet send animation',
    scrollTop: 12,
  });
  const proseMirror = makeElement('div', {
    classes: ['ProseMirror'],
    rect: { left: 392, top: 380, width: 616, height: 24 },
  });
  editor.append(proseMirror);
  editorWrap.append(editor);
  card.append(editorWrap);
  composer.append(card);
  column.append(clawdWrap, composer);
  dockCol.append(column);

  const rows = makeElement('div', { attrs: { 'data-quiet-rows': '' }, rect: { left: 372, top: 492, width: 656, height: 120 } });
  panel.append(greeting, dockCol, rows);

  return { win, doc, panel, greeting, dockCol, column, clawdChild, card, editor, proseMirror, rows };
}

test('readCssTiming parses s and ms CSS custom properties with fallback', () => {
  const style = {
    getPropertyValue: (k) => ({
      '--cds-dur-slow': '.45s',
      '--cds-ease-snap': 'cubic-bezier(.32, .72, 0, 1)',
      '--cds-dur-fast': '60ms',
      '--cds-ease-out': 'ease-out',
    }[k] ?? ''),
  };
  assert.deepEqual(readCssTiming(style, '--cds-dur-slow', '--cds-ease-snap'), {
    duration: 450,
    easing: 'cubic-bezier(.32, .72, 0, 1)',
  });
  assert.deepEqual(readCssTiming(style, '--cds-dur-fast', '--cds-ease-out'), {
    duration: 60,
    easing: 'ease-out',
  });
  assert.deepEqual(readCssTiming(style, '--missing', '--missing', { duration: 120, easing: 'ease-out' }), {
    duration: 120,
    easing: 'ease-out',
  });
});

test('isReducedMotion respects prefers-reduced-motion, data-reduce-motion, and data-local-motion', () => {
  assert.equal(isReducedMotion({ matchMedia: () => ({ matches: true }) }, { documentElement: { dataset: {} } }), true);
  assert.equal(isReducedMotion({ matchMedia: () => ({ matches: false }) }, { documentElement: { dataset: { reduceMotion: 'true' } } }), true);
  assert.equal(isReducedMotion({ matchMedia: () => ({ matches: false }) }, { documentElement: { dataset: { localMotion: 'reduce' } } }), true);
  assert.equal(isReducedMotion({ matchMedia: () => ({ matches: false }) }, { documentElement: { dataset: {} } }), false);
});

test('Phase 1 freezes editor clone, hides rows, fades greeting + Clawd, and Phase 2 FLIP-glides composer & first user bubble', () => {
  const f = makeFixture();
  const handle = startQuietSendAnimation(f.win, { scope: f.panel });
  assert.ok(handle);

  // Clone appended to panel at exact panel-relative coordinates with scrollTop restored.
  const clone = f.panel.querySelector('[data-quiet-send-clone]');
  assert.ok(clone);
  assert.equal(clone.inert, true);
  assert.equal(clone.getAttribute('aria-hidden'), 'true');
  assert.equal(clone.style.position, 'absolute');
  assert.equal(clone.style.left, '184px'); // 384 - 200
  assert.equal(clone.style.top, '376px');  // 376 - 0
  assert.equal(clone.style.width, '632px');
  assert.equal(clone.style.height, '48px');
  assert.equal(clone.style.backgroundColor, 'rgb(255, 255, 255)');
  assert.equal(clone.scrollTop, 12);

  // Phase 1 hold animations: editor minHeight+opacity, rows hidden, greeting + clawd fade out (120ms ease-out).
  assert.equal(f.editor._animCalls.length, 1);
  assert.deepEqual(f.editor._animCalls[0].keyframes, { minHeight: ['48px', '48px'], opacity: [0, 0] });
  assert.equal(f.rows._animCalls.length, 1);
  assert.deepEqual(f.rows._animCalls[0].keyframes, { visibility: ['hidden', 'hidden'] });
  assert.equal(f.greeting._animCalls.length, 1);
  assert.deepEqual(f.greeting._animCalls[0].keyframes, { opacity: [1, 0] });
  assert.equal(f.greeting._animCalls[0].options.duration, 120);
  assert.equal(f.greeting._animCalls[0].options.fill, 'forwards');
  assert.equal(f.clawdChild._animCalls.length, 1);
  assert.deepEqual(f.clawdChild._animCalls[0].keyframes, { opacity: [1, 0] });

  // While thread/start is awaiting and editor still holds the original submitted text, Phase 1 stays alive!
  f.win._advance(16);
  assert.ok(f.panel.querySelector('[data-quiet-send-clone]'));
  assert.equal(f.editor._animCalls[0].cancelled, false);

  // Simulate React transitioning from Quiet Start to the new session!
  f.greeting.remove();
  f.rows.remove();
  f.editor.textContent = '';
  // Composer card docks at bottom (and widens slightly, staying centered).
  f.card._rect = makeRect({ left: 312, top: 800, width: 776, height: 64 }); // bottom 864, center 700 (same as 372+328=700!)

  const userRow = makeElement('div', { attrs: { 'data-rs-index': '0' }, rect: { left: 312, top: 64, width: 776, height: 44 } });
  const userBody = makeElement('div', { classes: ['cds-user-message-body'], rect: { left: 680, top: 72, width: 220, height: 24 } });
  const competingAnim = { animationName: 'code-user-bubble-enter', cancelled: false, cancel() { this.cancelled = true; } };
  userRow._activeAnimations.push(competingAnim);
  userRow.append(userBody);

  const trailing = makeElement('div', { attrs: { 'data-testid': 'transcript-trailing' } });
  const statusInsideTrailing = makeElement('div', { attrs: { 'data-testid': 'code-transcript-status' } });
  trailing.append(statusInsideTrailing);
  const rail = makeElement('div', { attrs: { 'data-epitaxy-rail-column': '' } });
  f.panel.append(userRow, trailing, rail);

  // Next frame detects greeting disconnected -> cleanup Phase 1 + run Phase 2 FLIP!
  f.win._advance(16);

  // Phase 1 cleaned up cleanly.
  assert.equal(f.panel.querySelector('[data-quiet-send-clone]'), null);
  assert.equal(f.editor._animCalls[0].cancelled, true);
  assert.equal(f.rows._animCalls[0].cancelled, true);

  // Competing bubble-enter animation was cancelled before measuring.
  assert.equal(competingAnim.cancelled, true);
  assert.equal(userRow.hasAttribute('data-quiet-send-flight'), true);

  // Composer dock FLIP glide: dx = (372+328)-(312+388) = 0, dy = (360+112)-(800+64) = 472 - 864 = -392px.
  assert.equal(f.dockCol._animCalls.length, 1);
  assert.deepEqual(f.dockCol._animCalls[0].keyframes, {
    transform: ['translate(0px, -392px)', 'translate(0px, 0px)'],
  });
  assert.deepEqual(f.dockCol._animCalls[0].options, {
    duration: 450,
    easing: 'cubic-bezier(.32, .72, 0, 1)',
  });

  // First user message row FLIP glide: dx = 392 - 680 = -288px, dy = 380 - 72 = +308px.
  assert.equal(userRow._animCalls.length, 1);
  assert.deepEqual(userRow._animCalls[0].keyframes, {
    transform: ['translate(-288px, 308px)', 'translate(0px, 0px)'],
  });
  assert.deepEqual(userRow._animCalls[0].options, {
    duration: 450,
    easing: 'cubic-bezier(.32, .72, 0, 1)',
  });

  // Finishing the flight clears the flight suppression attribute.
  userRow._animCalls[0].finish();
  assert.equal(userRow.hasAttribute('data-quiet-send-flight'), false);

  // Secondary chrome fades in delayed by snapOut.duration (120ms), without double-animating nested descendants!
  assert.equal(trailing._animCalls.length, 1);
  assert.deepEqual(trailing._animCalls[0].keyframes, { opacity: [0, 1] });
  assert.equal(trailing._animCalls[0].options.delay, 120);
  assert.equal(trailing._animCalls[0].options.fill, 'backwards');
  assert.equal(statusInsideTrailing._animCalls.length, 0);
  assert.equal(rail._animCalls.length, 1);
});

test('Phase 1 cancels cleanly on explicit cancel(), user edit, or 1500ms timeout', () => {
  // 1. Explicit cancel (e.g. thread/start threw)
  const f1 = makeFixture();
  const h1 = startQuietSendAnimation(f1.win, { scope: f1.panel });
  h1.cancel();
  assert.equal(f1.panel.querySelector('[data-quiet-send-clone]'), null);
  assert.equal(f1.editor._animCalls[0].cancelled, true);

  // 2. User edits draft while still on Quiet Start
  const f2 = makeFixture();
  startQuietSendAnimation(f2.win, { scope: f2.panel });
  f2.editor.textContent = 'User changed text';
  f2.win._advance(16);
  assert.equal(f2.panel.querySelector('[data-quiet-send-clone]'), null);
  assert.equal(f2.editor._animCalls[0].cancelled, true);

  // 3. 1500ms timeout cleans up
  const f3 = makeFixture();
  startQuietSendAnimation(f3.win, { scope: f3.panel });
  f3.win._advance(1501);
  assert.equal(f3.panel.querySelector('[data-quiet-send-clone]'), null);
  assert.equal(f3.editor._animCalls[0].cancelled, true);
});

test('startQuietSendAnimation is a no-op under reduced motion or outside Quiet Start', () => {
  const f = makeFixture();
  f.doc.documentElement.dataset.localMotion = 'reduce';
  assert.equal(startQuietSendAnimation(f.win, { scope: f.panel }), null);

  const f2 = makeFixture();
  f2.greeting.remove();
  assert.equal(startQuietSendAnimation(f2.win, { scope: f2.panel }), null);
});

test('playQuietSendLanding clamps scrolled text top to editorRect.top and handles fallback user bubble', () => {
  const f = makeFixture();
  f.proseMirror._rect = makeRect({ left: 392, top: 320, width: 616, height: 120 }); // scrolled above editor top 376
  startQuietSendAnimation(f.win, { scope: f.panel });
  f.greeting.remove();
  f.card._rect = makeRect({ left: 372, top: 760, width: 656, height: 64 });
  const bubble = makeElement('div', { classes: ['source-user-bubble'], rect: { left: 600, top: 80, width: 200, height: 32 } });
  f.panel.append(bubble);

  f.win._advance(16);
  // Clamped top is max(320, 376) = 376 -> dy = 376 - 80 = 296
  assert.equal(bubble._animCalls.length, 1);
  assert.deepEqual(bubble._animCalls[0].keyframes, {
    transform: ['translate(-208px, 296px)', 'translate(0px, 0px)'],
  });
});

test('playQuietSendLanding walks past display:contents to dock column and transfers user-row flight across DOM replacement', async () => {
  const f = makeFixture();
  // Wrap column inside two display:contents ancestors (mirrors CdsRoot + CdsCoreRoot inside .code-dock-column)
  const cdsRoot = makeElement('div', { styles: { display: 'contents' } });
  const cdsCoreRoot = makeElement('div', { styles: { display: 'contents' } });
  f.column.remove();
  cdsCoreRoot.append(f.column);
  cdsRoot.append(cdsCoreRoot);
  f.dockCol.append(cdsRoot);

  // Wire mock MutationObserver and timers onto win
  const observers = [];
  f.win.MutationObserver = class {
    constructor(cb) { this.cb = cb; this.disconnected = false; observers.push(this); }
    observe() {}
    disconnect() { this.disconnected = true; }
    trigger() { if (!this.disconnected) this.cb([]); }
  };
  const timers = [];
  f.win.setTimeout = (fn, ms) => { const id = timers.length + 1; timers.push({ id, fn, ms, cleared: false }); return id; };
  f.win.clearTimeout = (id) => { const t = timers.find((entry) => entry.id === id); if (t) t.cleared = true; };

  const handle = startQuietSendAnimation(f.win, { scope: f.panel });
  assert.ok(handle?.phase1Ready instanceof Promise);
  let phase1Resolved = false;
  handle.phase1Ready.then(() => { phase1Resolved = true; });
  assert.equal(timers[0].ms, 120);
  timers[0].fn();
  await Promise.resolve();
  assert.equal(phase1Resolved, true);

  // Switch to session view with optimistic pending user row
  f.greeting.remove();
  f.card._rect = makeRect({ left: 372, top: 760, width: 656, height: 64 });
  const pendingRow = makeElement('div', { attrs: { 'data-rs-index': '0' } });
  const pendingBody = makeElement('div', { classes: ['cds-user-message-body'], rect: { left: 700, top: 100, width: 200, height: 24 } });
  pendingRow.append(pendingBody);
  f.panel.append(pendingRow);

  f.win._advance(16);
  // Dock column (not display:contents wrapper or composer-zone) received the downward glide
  assert.equal(f.dockCol._animCalls.length, 1);
  assert.equal(cdsCoreRoot._animCalls.length, 0);
  assert.equal(f.column._animCalls.length, 0);
  assert.equal(pendingRow._animCalls.length, 1);
  assert.equal(pendingRow.hasAttribute('data-quiet-send-flight'), true);

  // Simulate mid-flight core echo replacing pendingRow at currentTime = 120ms
  pendingRow._animCalls[0].currentTime = 120;
  pendingRow.remove();
  const echoedRow = makeElement('div', { attrs: { 'data-rs-index': '0' } });
  const echoedBody = makeElement('div', { classes: ['cds-user-message-body'], rect: { left: 680, top: 100, width: 200, height: 24 } });
  echoedRow.append(echoedBody);
  f.panel.append(echoedRow);
  observers[0].trigger();

  assert.equal(pendingRow._animCalls[0].cancelled, true);
  assert.equal(echoedRow._animCalls.length, 1);
  assert.equal(echoedRow._animCalls[0].currentTime, 120);
  assert.equal(echoedRow.hasAttribute('data-quiet-send-flight'), true);

  // Finishing the transferred flight clears data-quiet-send-flight and disconnects observer
  echoedRow._animCalls[0].finish();
  assert.equal(echoedRow.hasAttribute('data-quiet-send-flight'), false);
  assert.equal(observers[0].disconnected, true);
});
