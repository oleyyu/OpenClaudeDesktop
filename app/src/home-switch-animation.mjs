// Code <-> Chat/Cowork HomeSwitch morph animation (ported from Claude Desktop 2026-12-15 live web frontend:
// v2/assets/v1/ce8e4326e-3kHDOA0-.js `HomeSwitch` + shared-118-DUacsFQV.js `_t` / `hk` anchor alignment).
//
// Choreographs the full page-level morph when switching between Code Quiet Start (`"code"`) and Chat/Cowork
// home (`"chat"`):
//   - Greeting text grapheme-by-grapheme blur + rise wave (outgoing 160ms ease-in, incoming 430ms --cds-ease-out)
//   - Claude Spark spin + spring scale (outgoing 270ms, incoming 415ms spring scale + 685ms rotate)
//   - Code Clawd mascot duck behind composer (215ms ease-in) / spring pop-up from behind composer (395ms spring)
//   - Composer card sliced top/bottom height & vertical-position morph (delay 60ms, 320ms --cds-ease-snap)
//   - Unchanged composer action buttons stay pinned while changed buttons crossfade (delay 60ms, 270ms)
//   - Model Selector label FLIP-glide between Code quiet bar and Chat/Cowork chin (320ms or 505ms --cds-ease-snap)
//   - Chin / quiet bar controls, below-composer rows, header actions, and sidebar nav rows staggered blur-in/out
//   - Immediate finish on user typing or clicking inside the composer so input is never blocked

const COMPOSER_CARD_SELECTOR = '[data-cds-part="composer-card"], [data-cds="ChatComposer"] > :first-child';
const COMPOSER_ROOT_CHILD = '[data-cds="ChatComposer"] > *';
const COMPOSER_EDITOR_SELECTOR = '[data-cds="ChatComposerEditor"]';
const COMPOSER_OVERLAY_SELECTOR = '[data-cds="ChatComposerOverlay"]';
const COMPOSER_ACTIONS_CONTAINER = '[data-cds="ChatComposerActions"]';
const COMPOSER_ACTION_BUTTONS = '[data-cds="ChatComposerActions"] button';
const GREETING_TEXT_SELECTOR = '[data-new-page-greeting-text]';
const GREETING_SPARK_SELECTOR = '[data-new-page-greeting-spark] svg';
const QUIET_CLAWD_SELECTOR = '[data-quiet-clawd] > *';
const MODEL_SELECTOR_MATCH = '[data-cds="ModelSelector"], [data-action="model"], [data-testid="model-selector-dropdown"], .sc-model-trigger';
const WORDMARK_SELECTOR = '[data-app-wordmark]';
const SIDEBAR_ROWS_SELECTOR = 'nav [data-drag-scroller] :is([data-row-key], [data-pin-row], [data-rail-row]:not([data-row-key] *, [data-pin-row] *)), .dframe-nav-scroll :is([data-row-key], [data-kind]:not([data-row-key] *))';
const LINE_ACROSS_SELECTOR = '[data-line-across]';

const HOME_SELECTORS = {
  chat: {
    p: '[data-new-page-scroll-column]',
    r: '[data-new-page-scroll-column] [data-cds="ChatComposerChin"] button',
    rows: ':is(.surface-cowork-home, [data-home-artifacts], [data-list-under-box]) :is(h2, h3, li)',
    e: '#dframe-header-actions-slot, .dframe-header .st-trailing > *, main[data-page] > header > *',
  },
  code: {
    p: '[data-epitaxy-behind-title-bar="body"]:has([data-quiet-greeting]), .source-chat-tile-content[data-surface="code"]:has([data-quiet-greeting])',
    r: '[data-quiet-bar] :is(button:not([data-testid="composer-mode-chip"] *), [data-testid="composer-mode-chip"])',
    rows: '[data-quiet-rows] li',
    e: '[data-static-title], .dframe-header .st-trailing > *',
  },
};

const SPRING_EASE = 'linear(0, 0.055 4%, 0.184 8%, 0.344 12%, 0.548 17%, 0.724 22%, 0.882 28%, 0.98 34%, 1.036 41%, 1.05 48%, 1.041 56%, 1.021 66%, 1.004 78%, 0.998 90%, 1)';
const EASE_IN = 'ease-in';
const MORPH_TIMING = { delay: 60, duration: 320 };
const GLIDE_ALONE_TIMING = { delay: 0, duration: 505 };
const CLAWD_IN_CLIP = 'inset(-80px -16px var(--cds-ring-outer, 1px) 0)';
const MODIFIER_KEY_RE = /^(Meta|Control|Alt|Shift)$/;
const SPLITTABLE_SCRIPTS_RE = /^[\p{sc=Latin}\p{sc=Greek}\p{sc=Cyrillic}\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}\p{sc=Hangul}\p{sc=Common}\p{sc=Inherited}]*$/u;

const SVG_STYLE_PROPS = [
  'color', 'fill', 'fill-opacity', 'stroke', 'stroke-opacity',
  'stroke-linecap', 'stroke-linejoin', 'stroke-width', 'visibility',
];
const TEXT_STYLE_PROPS = [
  'color', 'direction', 'font-family', 'font-feature-settings', 'font-optical-sizing',
  'font-size', 'font-style', 'font-variant', 'font-variation-settings', 'font-weight',
  'letter-spacing', '-webkit-font-smoothing',
];

const ease = { o: 'ease-out', s: 'ease-out' };

let graphemeSegmenter = null;
let anchorRect = null; // shared-118 _t: { top, height, restTop }
let overlayRoot = null;
let activeAnimations = [];
let activeGreetingClones = [];
let activeModelGlide = undefined;
let activeCardMorph = undefined;
let retainedDockState = undefined;
let activeCancel = undefined;
let pendingFrameBatch = undefined;
let resizeBound = false;

export function homeSurfaceKind(surface) {
  if (surface === 'code') return 'code';
  if (surface === 'chat' || surface === 'cowork') return 'chat';
  return undefined;
}

function isReducedMotion() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return true;
  const root = document.documentElement;
  if (root?.dataset?.reduceMotion === 'true' || root?.dataset?.localMotion === 'reduce') return true;
  try {
    return !!window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
  } catch {
    return false;
  }
}

function supportsHomeSwitch() {
  return typeof document !== 'undefined' && typeof document.body?.checkVisibility === 'function';
}

function isVisible(el) {
  if (!el || !el.isConnected) return false;
  try {
    return el.checkVisibility({ visibilityProperty: true });
  } catch {
    return false;
  }
}

function isPainted(el) {
  if (!el || !el.isConnected) return false;
  const { width, height, top, bottom } = el.getBoundingClientRect();
  if (!(width > 1 && height > 1 && bottom > 0 && top < window.innerHeight)) return false;
  try {
    return el.checkVisibility({ visibilityProperty: true, opacityProperty: true });
  } catch {
    return false;
  }
}

function queryVisible(selector, root = document) {
  if (!root?.querySelectorAll) return undefined;
  return [...root.querySelectorAll(selector)].find(isVisible);
}

function queryPainted(selector, root = document) {
  if (!root?.querySelectorAll) return [];
  return [...root.querySelectorAll(selector)].filter(isPainted);
}

function findCard(root = document) {
  return queryVisible(COMPOSER_CARD_SELECTOR, root);
}

function findHomeRoot(kind) {
  const spec = HOME_SELECTORS[kind];
  if (!spec) return undefined;
  return [...document.querySelectorAll(spec.p)].find(
    (el) => queryVisible(GREETING_TEXT_SELECTOR, el) && findCard(el),
  );
}

function findFrameCard(kind) {
  return kind === 'code' ? queryVisible('[data-frame-card]') : undefined;
}

function hasHomeRoot(kind) {
  return findHomeRoot(kind) !== undefined;
}

function segmentGraphemes(text) {
  if (typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function') {
    try {
      graphemeSegmenter ??= new Intl.Segmenter(undefined, { granularity: 'grapheme' });
      return Array.from(graphemeSegmenter.segment(text), (s) => s.segment);
    } catch {
      // Fall back below.
    }
  }
  return Array.from(text);
}

function splitGreetingClusters(text) {
  if (!SPLITTABLE_SCRIPTS_RE.test(text)) return [{ s: 0, e: text.length }];
  const runs = [];
  let offset = 0;
  for (const seg of segmentGraphemes(text)) {
    const prev = runs.at(-1);
    if (prev?.e === offset && /^f[fil]$/.test(text[offset - 1] + seg)) {
      prev.e += seg.length;
    } else if (seg.trim()) {
      runs.push({ s: offset, e: offset + seg.length });
    }
    offset += seg.length;
  }
  return runs;
}

function measureRestTopDelta(panel) {
  const prevMeasures = panel.hasAttribute('data-measures');
  const currentTop = panel.querySelector(COMPOSER_ROOT_CHILD)?.getBoundingClientRect().top ?? 0;
  panel.toggleAttribute('data-measures', true);
  const measuredTop = panel.querySelector(COMPOSER_ROOT_CHILD)?.getBoundingClientRect().top ?? currentTop;
  panel.toggleAttribute('data-measures', prevMeasures);
  return measuredTop - currentTop;
}

function measureCardRestHeight(card) {
  const { bottom, height } = card.getBoundingClientRect();
  const editor = queryVisible(COMPOSER_EDITOR_SELECTOR, card);
  if (!editor) return height;
  const { minHeight, marginTop } = getComputedStyle(editor);
  const cardTopPad = getComputedStyle(card).paddingTop;
  const sum = [cardTopPad, marginTop, minHeight].map(parseFloat).reduce((acc, v) => acc + (Number.isFinite(v) ? v : 0), 0);
  const computed = sum + bottom - editor.getBoundingClientRect().bottom;
  return computed > 0 && Number.isFinite(computed) ? computed : height;
}

function captureAnchor(kind) {
  const panel = findHomeRoot(kind);
  if (!panel) {
    const frameCard = findFrameCard(kind)?.getBoundingClientRect();
    return frameCard ? { top: frameCard.top, height: frameCard.height, restTop: frameCard.top } : null;
  }
  for (let node = queryVisible(GREETING_TEXT_SELECTOR, panel) ?? null; node; node = node.parentElement) {
    const cs = getComputedStyle(node);
    const m42 = cs.transform && cs.transform !== 'none' ? new DOMMatrix(cs.transform).m42 : 0;
    if (node.scrollTop > 0 || m42 !== 0 || parseFloat(cs.getPropertyValue('--chorus-composer-lift')) > 0) {
      return null;
    }
  }
  const card = findCard(panel);
  if (!card) return null;
  const { top } = card.getBoundingClientRect();
  return { top, height: measureCardRestHeight(card), restTop: top + measureRestTopDelta(panel) };
}

function startAnim(el, keyframes, options) {
  const anim = el.animate(keyframes, options);
  if (pendingFrameBatch) {
    anim.pause();
    pendingFrameBatch.push(anim);
  } else if (document.timeline?.currentTime != null) {
    anim.startTime = document.timeline.currentTime;
  }
  return anim;
}

function flushFrameBatch() {
  if (!pendingFrameBatch) return;
  const now = document.timeline?.currentTime;
  pendingFrameBatch.filter((a) => a.playState === 'paused').forEach((a) => {
    if (now != null) a.startTime = now;
    else a.play();
  });
  pendingFrameBatch = undefined;
}

function getPortalMount() {
  if (document.body) {
    for (const child of Array.from(document.body.children)) {
      if (child.id === 'portal-root' && child instanceof HTMLElement) return child;
    }
  }
  return document.body;
}

function getOverlay() {
  if (!overlayRoot) {
    overlayRoot = document.createElement('div');
    overlayRoot.ariaHidden = 'true';
    overlayRoot.inert = true;
    overlayRoot.setAttribute('data-dd-privacy', 'mask');
    overlayRoot.setAttribute('data-find-omitted', '');
    overlayRoot.setAttribute('data-home-switch-overlay', '');
    overlayRoot.style.cssText = 'position:fixed;inset:0;overflow:hidden;pointer-events:none;white-space:pre;z-index:20';
    getPortalMount()?.append(overlayRoot);
  }
  return overlayRoot;
}

function removeFromOverlay(node) {
  node.remove();
  if (overlayRoot?.childElementCount === 0) {
    overlayRoot.remove();
    overlayRoot = undefined;
  }
}

function rectCss({ left, top, width, height }) {
  return `position:absolute;left:${left}px;top:${top}px;width:${width}px;height:${height}px;`;
}

function box(cssText, ...children) {
  const el = document.createElement('div');
  el.style.cssText = cssText;
  el.append(...children);
  return el;
}

function clipBox(rect, ...children) {
  return box(
    `${rectCss(rect)}overflow:clip`,
    box(rectCss(new DOMRect(-rect.left, -rect.top)), ...children),
  );
}

function textSnapshot(text, rect, style, extra = '') {
  const props = TEXT_STYLE_PROPS.map((prop) => `${prop}:${style.getPropertyValue(prop)};`);
  const css = `${rectCss(rect)}${props.join('')}line-height:${rect.height}px;${extra}`;
  return () => box(css, text);
}

function svgSnapshot(svg, cssRect = rectCss(svg.getBoundingClientRect())) {
  const styles = [svg, ...svg.querySelectorAll('*')].map((node) => {
    const cs = getComputedStyle(node);
    return SVG_STYLE_PROPS.map((prop) => `${prop}:${cs.getPropertyValue(prop)};`).join('');
  });
  const clone = svg.cloneNode(true);
  return () => {
    [clone, ...clone.querySelectorAll('*')].forEach((node, idx) => {
      node.style.cssText = styles[idx] + (idx === 0 ? cssRect : '');
      node.removeAttribute('id');
      node.removeAttribute('class');
      node.removeAttribute('clip-path');
    });
    return clone;
  };
}

function mediaSnapshot(el, cssRect = rectCss(el.getBoundingClientRect())) {
  const { borderRadius, objectFit, objectPosition, imageRendering } = getComputedStyle(el);
  const clone = el.cloneNode();
  return () => {
    if (clone instanceof HTMLCanvasElement && clone.width * clone.height > 0) {
      clone.getContext('2d')?.drawImage(el, 0, 0);
    }
    clone.removeAttribute('id');
    clone.removeAttribute('class');
    clone.style.cssText = `${cssRect};max-width:none;border-radius:${borderRadius};object-fit:${objectFit};object-position:${objectPosition};image-rendering:${imageRendering}`;
    return clone;
  };
}

function boxPaintSnapshot(el, pseudo) {
  const cs = getComputedStyle(el, pseudo);
  const { background, border, borderRadius, boxShadow } = cs;
  if (
    pseudo &&
    (cs.content !== '""' || cs.inset !== '0px' || cs.display === 'none' || cs.visibility !== 'visible' || getComputedStyle(el).position === 'static')
  ) {
    return [];
  }
  if (
    cs.backgroundColor === 'rgba(0, 0, 0, 0)' &&
    cs.backgroundImage === 'none' &&
    cs.borderTopWidth === '0px' &&
    boxShadow === 'none'
  ) {
    return [];
  }
  if (!isPainted(el)) return [];
  const css = `${rectCss(el.getBoundingClientRect())}box-sizing:border-box;background:${background};border:${border};border-radius:${borderRadius};box-shadow:${boxShadow};opacity:${pseudo ? cs.opacity : 1}`;
  return [() => box(css)];
}

function multilineExtraCss(range, style, { webkitLineClamp } = style) {
  const [first, ...rest] = range.getClientRects();
  if (!first || !rest.some(({ top }) => top >= first.bottom - first.height / 2)) return '';
  const clamp = webkitLineClamp === 'none'
    ? ''
    : `;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:${webkitLineClamp};height:auto;overflow:clip`;
  return `white-space:pre-wrap;word-break:${style.wordBreak};overflow-wrap:${style.overflowWrap};line-height:${style.lineHeight};text-align:${style.textAlign}${clamp}`;
}

function snapshotGreetingGraphemes(el) {
  const textNode = el.firstChild;
  if (!(textNode instanceof Text)) return [];
  const cs = getComputedStyle(el);
  return splitGreetingClusters(textNode.data)
    .map(({ s, e }) => {
      const range = document.createRange();
      range.setStart(textNode, s);
      range.setEnd(textNode, e);
      const rect = range.getBoundingClientRect();
      rect.width = Math.ceil(rect.width);
      return textSnapshot(textNode.data.slice(s, e), rect, cs, multilineExtraCss(range, cs));
    })
    .map((fn) => fn());
}

function pseudoPlaceholderText(el) {
  const attr = el.getAttribute('data-placeholder') || el.getAttribute('aria-placeholder');
  const before = attr && getComputedStyle(el, '::before');
  return before && before.content.includes(attr) && before.display !== 'none' && before.visibility === 'visible' ? attr : undefined;
}

function dataDrawnSnapshot(el) {
  const drawn = el.getAttribute('data-drawn');
  return drawn && isPainted(el) ? [textSnapshot(drawn, el.getBoundingClientRect(), getComputedStyle(el))] : [];
}

function pseudoPlaceholderSnapshot(el) {
  const text = pseudoPlaceholderText(el);
  if (!text) return [];
  const cs = getComputedStyle(el);
  const before = getComputedStyle(el, '::before');
  const rect = el.getBoundingClientRect();
  rect.x += parseFloat(cs.paddingLeft) || 0;
  rect.y += parseFloat(cs.paddingTop) || 0;
  rect.width = parseFloat(before.width) || rect.width;
  return [textSnapshot(text, rect, before, `line-height:${before.lineHeight};white-space:${before.whiteSpace};opacity:${before.opacity}`)];
}

function textareaValueSnapshot(el) {
  if (!(el instanceof HTMLTextAreaElement) || !el.value.trim() || !isPainted(el)) return [];
  const cs = getComputedStyle(el);
  const rect = el.getBoundingClientRect();
  const padL = parseFloat(cs.paddingLeft) || 0;
  const padR = parseFloat(cs.paddingRight) || 0;
  const padT = parseFloat(cs.paddingTop) || 0;
  const inner = new DOMRect(rect.left + padL, rect.top + padT - el.scrollTop, Math.max(0, rect.width - padL - padR), rect.height);
  const props = TEXT_STYLE_PROPS.map((prop) => `${prop}:${cs.getPropertyValue(prop)};`).join('');
  const css = `${rectCss(inner)}${props}line-height:${cs.lineHeight};white-space:pre-wrap;overflow-wrap:${cs.overflowWrap};word-break:${cs.wordBreak};`;
  return [() => clipBox(rect, box(css, el.value))];
}

function hasEditorText(root) {
  const editor = queryVisible(COMPOSER_EDITOR_SELECTOR, root);
  if (!editor) return false;
  const ta = editor.matches('textarea') ? editor : editor.querySelector('textarea');
  if (ta) return !!ta.value.trim();
  return !!editor.textContent.trim();
}

function findComposerContentTarget(panel) {
  const editorParent = queryVisible(COMPOSER_EDITOR_SELECTOR, panel)?.parentElement;
  if (!editorParent || hasEditorText(panel)) return editorParent ?? undefined;
  return queryVisible('[data-composer-placeholder]', editorParent)
    ?? [...editorParent.querySelectorAll('[data-placeholder], [aria-placeholder]')].find(pseudoPlaceholderText);
}

function findBlockAncestor(el) {
  return /^(inline|contents)$/.test(getComputedStyle(el).display) && el.parentElement
    ? findBlockAncestor(el.parentElement)
    : el;
}

function snapshotElementWithOpacity(el, ctx) {
  const builders = snapshotSubtree(el, ctx);
  const { opacity, filter } = getComputedStyle(el);
  if (opacity === '1' && filter === 'none') return builders;
  const css = `opacity:${opacity};filter:${filter}`;
  return [() => box(css, ...builders.map((fn) => fn()))];
}

function snapshotSubtree(el, ctx) {
  if (ctx.skip.includes(el)) return [];
  if (el instanceof SVGSVGElement) return isPainted(el) ? [svgSnapshot(el)] : [];
  if (el instanceof HTMLTextAreaElement) return [...boxPaintSnapshot(el), ...textareaValueSnapshot(el)];
  const { width, height } = el.getBoundingClientRect();
  if (width * height <= 1 && getComputedStyle(el).overflow === 'hidden') return [];
  if (el instanceof HTMLImageElement || el instanceof HTMLCanvasElement) {
    return isPainted(el) ? [mediaSnapshot(el)] : [];
  }
  return [
    ...boxPaintSnapshot(el),
    ...boxPaintSnapshot(el, '::before'),
    ...pseudoPlaceholderSnapshot(el),
    ...dataDrawnSnapshot(el),
    ...[...el.childNodes].flatMap((child) => {
      if (child instanceof Element) return snapshotElementWithOpacity(child, ctx);
      if (!(child instanceof Text && child.data.trim() && isPainted(el))) return [];
      const { range } = ctx;
      range.selectNodeContents(child);
      const rect = range.getBoundingClientRect();
      const cs = getComputedStyle(el);
      const block = findBlockAncestor(el);
      rect.width = Math.ceil(Math.min(rect.width, block.getBoundingClientRect().right - rect.left));
      const blockCs = getComputedStyle(block);
      const ellipsis = block.scrollWidth > block.clientWidth ? blockCs.textOverflow : 'clip';
      return rect.width > 0
        ? [textSnapshot(child.data, rect, cs, `overflow-x:clip;text-overflow:${ellipsis};${multilineExtraCss(range, cs, blockCs)}`)]
        : [];
    }),
    ...boxPaintSnapshot(el, '::after'),
  ];
}

function buildSnapshot(el, ...skip) {
  const rect = el.getBoundingClientRect();
  let opacity = 1;
  for (let node = el; node; node = node.parentElement) {
    opacity *= Number(getComputedStyle(node).opacity);
  }
  const { filter } = getComputedStyle(el);
  const builders = snapshotSubtree(el, { skip, range: document.createRange() });
  return () => {
    const out = clipBox(rect, ...builders.map((fn) => fn()));
    out.style.cssText += `opacity:${opacity};filter:${filter}`;
    return out;
  };
}

function snapshotAll(els, ...skip) {
  return els.map((el) => buildSnapshot(el, ...skip)).map((fn) => fn());
}

function snapshotComposerInner(card, ...skip) {
  const editorParent = queryVisible(COMPOSER_EDITOR_SELECTOR, card)?.parentElement;
  const nonEditorChildren = [...card.children].filter((child) => !child.contains(editorParent ?? null) && isPainted(child));
  const targets = editorParent
    ? [...nonEditorChildren, editorParent, ...queryPainted(COMPOSER_OVERLAY_SELECTOR, card)]
    : [];
  return box(rectCss(new DOMRect()), ...snapshotAll(targets, ...skip));
}

function revealIn(el, delay = 0, duration = 400, risePx = 0, blurPx = 4, pseudoBefore = false) {
  const opts = { delay, duration, easing: ease.o, fill: 'backwards', pseudoElement: pseudoBefore ? '::before' : null };
  const anims = [
    startAnim(el, { filter: [`blur(${blurPx}px)`, 'blur(0)'] }, opts),
    ...(risePx ? [startAnim(el, { translate: [`0 ${risePx}px`, '0 0'] }, opts)] : []),
    startAnim(el, { opacity: 0, offset: 0 }, { ...opts, duration: duration * 0.7 }),
  ];
  activeAnimations.push(...anims);
  return anims;
}

function freezeInFlightNodes(nodes) {
  return nodes
    .map((el) => {
      const { opacity, filter, translate } = getComputedStyle(el);
      return { el, frozen: { opacity, filter, translate } };
    })
    .map(({ el, frozen }) => {
      const clone = el.cloneNode(true);
      Object.assign(clone.style, frozen);
      el.replaceWith(clone);
      return clone;
    });
}

function blurOut(el, delay = 0, duration = 115, dropPx = 0, blurPx = 4) {
  const opts = { delay, duration, easing: EASE_IN, fill: 'forwards' };
  startAnim(el, { filter: `blur(${blurPx}px)` }, opts);
  startAnim(el, { translate: `0 ${dropPx}px` }, opts);
  startAnim(el, { opacity: 0 }, opts).onfinish = () => removeFromOverlay(el);
}

function sparkOut(el) {
  const opts = { duration: 270, easing: EASE_IN, fill: 'forwards' };
  startAnim(el, { opacity: 0 }, { delay: 135, duration: 135, fill: 'forwards' });
  startAnim(el, { filter: 'blur(2px)' }, opts);
  startAnim(el, { scale: 0.1, rotate: '32deg' }, opts).onfinish = () => removeFromOverlay(el);
}

function sparkIn(el, delay) {
  const base = { delay, fill: 'backwards' };
  activeAnimations.push(
    startAnim(el, { scale: 0.1, offset: 0 }, { ...base, duration: 415, easing: SPRING_EASE }),
    startAnim(el, { rotate: '32deg', offset: 0 }, { ...base, duration: 685, easing: ease.o }),
    startAnim(el, { opacity: 0, offset: 0 }, { ...base, duration: 180 }),
  );
}

function snapshotClawd(el) {
  const { scale } = getComputedStyle(el.closest('button') ?? el);
  const inner = el instanceof SVGSVGElement
    ? svgSnapshot(el, 'display:block;width:100%;height:100%')()
    : mediaSnapshot(el, 'display:block;width:100%;height:100%')();
  return box(
    `${rectCss(el.getBoundingClientRect())}clip-path:inset(0 0 16.4%)`,
    box(`display:block;width:100%;height:100%;scale:${scale};transform-origin:50% 83.6%`, inner),
  );
}

function clawdOut(el) {
  startAnim(
    el.firstElementChild,
    { transform: 'translateY(26px) scale(0.86)' },
    { duration: 215, easing: EASE_IN, fill: 'forwards' },
  ).onfinish = () => removeFromOverlay(el);
}

function clawdIn(el, delay) {
  const opts = { delay, duration: 395, fill: 'backwards' };
  activeAnimations.push(
    startAnim(el, { clipPath: [CLAWD_IN_CLIP, CLAWD_IN_CLIP] }, opts),
    startAnim(
      el.firstElementChild,
      {
        transform: ['translateY(26px) scale(0.86)', 'none'],
        transformOrigin: ['50% 83.6%', '50% 83.6%'],
      },
      { ...opts, easing: SPRING_EASE },
    ),
  );
}

function findClawdMedia(panel) {
  return [...(queryVisible(QUIET_CLAWD_SELECTOR, panel)?.querySelectorAll('svg, canvas') ?? [])].find(isPainted);
}

function rectsOverlap(a, b) {
  return !!b
    && Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1
    && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > Math.min(a.height, b.height) / 2;
}

function actionSignature(btn, xOffset = 0) {
  const leaf = [...btn.querySelectorAll('*')].findLast(isPainted) ?? btn;
  const { left, width } = leaf.getBoundingClientRect();
  const { color } = getComputedStyle(leaf);
  return `${leaf.textContent} ${color} ${Math.round((left + width / 2 - xOffset) / 4)}`;
}

function isModelTrigger(el) {
  return el.matches(MODEL_SELECTOR_MATCH);
}

function normalizeLabel(text) {
  return typeof text === 'string' ? text.replace(/\s+/g, ' ').trim() : '';
}

function findModelNameNode(btn) {
  // Prefer the wrapper holding the full visible model label (e.g. "Gemini 4 Neon High" in both Code
  // ComposerModelTrigger `<span class="truncate">` and Chat/Cowork ChatModelTrigger `<div class="truncate">`),
  // falling back to official leaf-node discovery.
  const directTextEl = [...btn.querySelectorAll('*')].find(
    (el) => [...el.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && n.data.trim()) && isPainted(el),
  );
  if (directTextEl) return directTextEl;
  return [...btn.querySelectorAll('*')].find(
    (el) => el.childElementCount === 0 && el.textContent.trim() && isPainted(el),
  );
}

function morphComposerCard(panel, oldCardRect, actionsOverlay) {
  const card = findCard(panel);
  if (!card) return undefined;
  const nextRect = card.getBoundingClientRect();
  const actionsTop = queryVisible(COMPOSER_ACTIONS_CONTAINER, card)?.getBoundingClientRect().top;
  const [makeCardShell] = boxPaintSnapshot(card);
  const deltaH = oldCardRect.height - nextRect.height;
  const deltaY = oldCardRect.top - nextRect.top;
  if (Math.abs(deltaH) + Math.abs(deltaY) < 2 || actionsTop === undefined || !makeCardShell || !actionsOverlay.isConnected) {
    return undefined;
  }
  const { x, top, width } = nextRect;
  const maxH = Math.max(oldCardRect.height, nextRect.height);
  const splitY = Math.round(top + 32);
  const zeroCss = rectCss(new DOMRect());
  const topShell = makeCardShell();
  const bottomShell = makeCardShell();
  const contentMirror = box(zeroCss);
  const actionsMirror = box(zeroCss);

  bottomShell.style.height = `${maxH}px`;
  bottomShell.style.marginTop = `${nextRect.height - maxH}px`;
  actionsOverlay.style.marginTop = `${parseFloat(actionsOverlay.style.marginTop || '0') - deltaH - deltaY}px`;

  const bottomGroup = box(zeroCss, bottomShell, actionsMirror);
  const contentClip = clipBox(new DOMRect(x, top, width, Math.max(0, actionsTop - top)), contentMirror);
  const bandRect = (y0, y1) => new DOMRect(x - 48, y0, width + 96, Math.max(0, y1 - y0));
  const morphRoot = box(
    zeroCss,
    clipBox(bandRect(top - 48, splitY), topShell),
    clipBox(bandRect(splitY, top + maxH + 48), bottomGroup),
    contentClip,
  );
  actionsOverlay.replaceWith(morphRoot);
  bottomGroup.append(actionsOverlay);

  const slideY = (node, dy) => startAnim(
    node,
    { translate: [`0 ${dy}px`, '0 0'] },
    { ...MORPH_TIMING, easing: ease.s, fill: 'backwards' },
  );
  const mainAnim = slideY(bottomGroup, deltaH);
  const hiddenCards = new Map();

  const stopMorph = () => {
    const rect = topShell.getBoundingClientRect();
    rect.height = bottomShell.getBoundingClientRect().bottom - rect.top;
    hiddenCards.forEach((a) => a.cancel());
    removeFromOverlay(morphRoot);
    if (activeCardMorph?.stop === stopMorph) activeCardMorph = undefined;
    return rect;
  };
  mainAnim.onfinish = mainAnim.oncancel = stopMorph;
  activeCardMorph = { contentClip, stop: stopMorph };

  let lastCardText = '';
  const syncLiveMirror = () => {
    const liveCard = morphRoot.isConnected && findCard(panel);
    const liveActions = liveCard && queryVisible(COMPOSER_ACTIONS_CONTAINER, liveCard);
    if (!liveActions) return;
    const { y: curY, height: curH } = liveCard.getBoundingClientRect();
    if (Math.abs(curY - top) + Math.abs(curH - nextRect.height) > 1) {
      mainAnim.finish();
      return;
    }
    const snapActions = buildSnapshot(liveActions);
    const cardTextKey = `${liveCard.textContent}\0${hasEditorText(liveCard) ? '1' : '0'}`;
    if (cardTextKey !== lastCardText || !hiddenCards.has(liveCard) || !hasEditorText(liveCard)) {
      lastCardText = cardTextKey;
      contentMirror.replaceChildren(snapshotComposerInner(liveCard));
    }
    actionsMirror.replaceChildren(snapActions());
    if (!hiddenCards.has(liveCard)) {
      hiddenCards.set(liveCard, startAnim(liveCard, { filter: ['opacity(0)', 'opacity(0)'] }, { duration: 10000 }));
    }
  };

  activeAnimations.push(mainAnim);
  return {
    anims: [
      mainAnim,
      slideY(morphRoot, deltaY),
      slideY(contentClip, Math.min(deltaH, 0)),
      slideY(contentClip.firstElementChild, -Math.min(deltaH, 0)),
      ...revealIn(contentMirror, 110, 270, 3),
    ],
    sync: syncLiveMirror,
  };
}

function glideModelName(clone, target, { delay, duration }) {
  const originRect = clone.getBoundingClientRect();
  const hideAnims = [];
  let glideAnim;
  let lastDest = '';
  let elapsed = -delay;

  const finish = () => {
    hideAnims.forEach((a) => a.cancel());
    removeFromOverlay(clone);
    if (activeModelGlide?.keep === keep) activeModelGlide = undefined;
  };

  const track = (nextTarget = target) => {
    if (nextTarget !== target || !glideAnim) {
      target = nextTarget;
      const hide = startAnim(nextTarget, { opacity: [0, 0] }, { duration: 10000 });
      hideAnims.push(hide);
      activeAnimations.push(hide);
    }
    const { left, top, height } = nextTarget.getBoundingClientRect();
    const dest = `${left - originRect.left}px ${top - originRect.top + (height - originRect.height) / 2}px`;
    if (dest === lastDest || !isVisible(nextTarget)) return;
    lastDest = dest;
    elapsed += Number(glideAnim?.currentTime ?? 0);
    const { translate } = getComputedStyle(clone);
    glideAnim?.cancel();
    glideAnim = startAnim(
      clone,
      { translate: [translate, dest] },
      elapsed > 0
        ? { duration: Math.max(duration - elapsed, 200), easing: ease.o }
        : { delay: -elapsed, duration, easing: ease.s, fill: 'backwards' },
    );
    glideAnim.onfinish = finish;
  };

  const keep = () => {
    if (glideAnim) {
      glideAnim.onfinish = null;
      glideAnim.effect?.updateTiming?.({ fill: 'forwards' });
    }
    activeModelGlide = undefined;
    return clone;
  };

  activeModelGlide = { track, keep };
  track();
}

function takeRetainedDockState() {
  if (!retainedDockState) return undefined;
  const { f, a, name, Z, n } = retainedDockState;
  retainedDockState.a = box('');
  retainedDockState.name = undefined;
  return { f, a, ...(name ? { name, Z, n } : {}) };
}

function readEasings(el) {
  const cs = getComputedStyle(el);
  ease.o = cs.getPropertyValue('--cds-ease-out').trim() || ease.o;
  ease.s = cs.getPropertyValue('--cds-ease-snap').trim() || ease.s;
}

function staggerStep(count, maxStep) {
  return count > 0 ? Math.min(maxStep, 180 / count) : maxStep;
}

export function cancelHomeSwitch() {
  activeCancel?.();
  activeCardMorph?.stop();
  activeAnimations.forEach((a) => a.cancel());
  activeAnimations = [];
  activeGreetingClones = [];
  activeModelGlide = undefined;
  overlayRoot?.remove();
  overlayRoot = undefined;
}

export function clearHomeSwitchAnchor() {
  cancelHomeSwitch();
  anchorRect = null;
}

function ensureResizeCleanup() {
  if (resizeBound || typeof window === 'undefined') return;
  resizeBound = true;
  window.addEventListener('resize', () => {
    clearHomeSwitchAnchor();
  });
}

function runHomeSwitch(fromKind, toKind) {
  const fromRoot = findHomeRoot(fromKind);
  const sourceContainer = fromRoot ?? findFrameCard(fromKind);
  if (!sourceContainer) {
    cancelHomeSwitch();
    return;
  }
  const sourceCard = fromRoot ? findCard(fromRoot) : sourceContainer;
  if (!sourceCard) {
    cancelHomeSwitch();
    return;
  }
  readEasings(sourceCard);

  const oldGreetingEl = fromRoot && queryVisible(GREETING_TEXT_SELECTOR, fromRoot);
  const retained = fromRoot ? undefined : takeRetainedDockState();
  const oldSparkSvg = sourceContainer.querySelector(GREETING_SPARK_SELECTOR);
  const oldClawd = findClawdMedia(sourceContainer);
  const oldActionButtons = queryPainted(COMPOSER_ACTION_BUTTONS, sourceCard);
  const snapCardInner = () => (activeCardMorph ? buildSnapshot(activeCardMorph.contentClip)() : snapshotComposerInner(sourceCard));
  const keptModelClone = activeModelGlide?.keep();
  const oldBarControls = queryPainted(HOME_SELECTORS[fromKind].r);
  const oldModelBtn = oldBarControls.find(isModelTrigger);
  const oldModelLeaf = keptModelClone ?? (oldModelBtn && findModelNameNode(oldModelBtn));
  const oldLineAcross = queryVisible(LINE_ACROSS_SELECTOR);
  const hadGreetingInFlight = activeGreetingClones.length > 0;

  const snap = {
    l: oldGreetingEl && !hadGreetingInFlight ? snapshotGreetingGraphemes(oldGreetingEl) : activeGreetingClones,
    k: oldSparkSvg && isPainted(oldSparkSvg)
      ? box(rectCss(oldSparkSvg.getBoundingClientRect()), svgSnapshot(oldSparkSvg, 'display:block;width:100%;height:100%')())
      : undefined,
    c: oldClawd && snapshotClawd(oldClawd),
    w: snapCardInner(),
    f: oldActionButtons.map((btn) => actionSignature(btn)),
    a: box(
      rectCss(new DOMRect()),
      ...snapshotAll(oldActionButtons),
      ...snapshotAll(queryPainted(COMPOSER_ACTIONS_CONTAINER, sourceCard), ...oldActionButtons),
    ),
    r: snapshotAll(oldBarControls, ...(oldModelLeaf ? [oldModelLeaf] : [])),
    name: keptModelClone ?? (oldModelLeaf && buildSnapshot(oldModelLeaf)()),
    Z: normalizeLabel(oldModelLeaf?.textContent),
    n: oldModelLeaf?.getBoundingClientRect(),
    rows: snapshotAll(queryPainted(HOME_SELECTORS[fromKind].rows)),
    e: snapshotAll(queryPainted(HOME_SELECTORS[fromKind].e)),
    eSet: new Set(queryPainted(HOME_SELECTORS[fromKind].e)),
    ei: queryVisible(WORDMARK_SELECTOR)?.dataset.appWordmark,
    s: new Set(queryPainted(SIDEBAR_ROWS_SELECTOR)),
    card: sourceCard.getBoundingClientRect(),
    i: sourceCard.offsetHeight - measureCardRestHeight(sourceCard) < 2,
    ...retained,
  };
  activeGreetingClones = [];

  const prevAnimSet = new Set(activeAnimations);
  const startedAt = performance.now();
  let frameTime = startedAt;
  const seen = new Set();

  const forEachUnseen = (nodes, fn) => {
    nodes
      .filter((el) => !!el && !seen.has(el))
      .map((el) => ({ el, box: el.getBoundingClientRect() }))
      .forEach(({ el, box: rect }, idx) => {
        seen.add(el);
        fn(el, idx, rect);
      });
  };

  const timelineMarks = [];
  const alignedDelay = (el, rect, baseDelay) => {
    const match = timelineMarks.findLast(
      (entry) => (!isVisible(entry.el) || entry.el.contains(el)) && rectsOverlap(entry.b, rect),
    );
    const at = match?.at ?? frameTime + baseDelay;
    timelineMarks.push({ el, b: rect, at });
    return at - frameTime;
  };

  const dropModelClone = () => {
    if (snap.name) blurOut(snap.name, undefined, undefined, undefined, 5);
    snap.name = undefined;
  };

  const outGraphemeStep = staggerStep(snap.l.length, 4.5);
  let exitsStarted = false;
  const startExits = () => {
    if (exitsStarted) return;
    exitsStarted = true;
    snap.l = hadGreetingInFlight ? freezeInFlightNodes(snap.l) : snap.l;
    snap.l.forEach((node, idx) => blurOut(node, idx * outGraphemeStep, 160, -1));
    if (snap.k) sparkOut(snap.k);
    if (snap.c) clawdOut(snap.c);
    if (snap.w) blurOut(snap.w, undefined, undefined, -2);
    snap.r.forEach((node) => blurOut(node, undefined, undefined, undefined, 5));
    snap.e.forEach((node) => blurOut(node, undefined, 135, undefined, 3));
    snap.rows.forEach((node, idx, arr) => blurOut(node, Math.min(arr.length - 1 - idx, 3) * 18, 135, 3, 6));
  };

  let finishGreeting = () => {};
  let greetingMutated = () => false;
  const composerAnims = [];
  let userTyped = false;
  let modelMatched = false;
  let syncCardMorph;
  let userInteracted = false;

  const startIncomingGreetingAndCard = (nextRoot) => {
    const nextGreeting = queryVisible(GREETING_TEXT_SELECTOR, nextRoot);
    if (nextGreeting) {
      const nextText = nextGreeting.textContent;
      const { top } = nextGreeting.getBoundingClientRect();
      const clones = snapshotGreetingGraphemes(nextGreeting);
      const inStep = staggerStep(clones.length, 8);
      const hideLive = startAnim(nextGreeting, { opacity: [0, 0] }, { duration: 10000 });
      activeAnimations.push(hideLive);
      getOverlay().append(...clones);
      activeGreetingClones = clones;

      const firstRect = clones[0]?.getBoundingClientRect();
      const overlapIdx = snap.l.findIndex((node) => rectsOverlap(node.getBoundingClientRect(), firstRect));
      const baseDelay = 110 + Math.max(0, overlapIdx) * outGraphemeStep;
      const lastAnim = clones.map((node, idx) => revealIn(node, baseDelay + idx * inStep, 430, 2)).at(-1)?.[0];

      finishGreeting = () => {
        hideLive.cancel();
        if (activeGreetingClones === clones) {
          activeGreetingClones = [];
          clones.forEach(removeFromOverlay);
        }
      };
      if (lastAnim) lastAnim.onfinish = finishGreeting;
      else finishGreeting();
      greetingMutated = () => nextGreeting.textContent !== nextText || nextGreeting.getBoundingClientRect().top !== top;
    }

    const cardMorph = userTyped ? undefined : morphComposerCard(nextRoot, snap.card, snap.a);
    composerAnims.push(...(cardMorph?.anims ?? []));
    syncCardMorph = cardMorph?.sync;
  };

  const revealIncoming = (nextRoot, elapsedMs) => {
    const rem = (ms) => Math.max(0, ms - elapsedMs);

    forEachUnseen([nextRoot?.querySelector(GREETING_SPARK_SELECTOR)?.parentElement], (el) => sparkIn(el, rem(80)));

    const clawdHost = nextRoot && queryVisible(QUIET_CLAWD_SELECTOR, nextRoot);
    forEachUnseen([clawdHost?.querySelector('svg, canvas') && clawdHost], (el) => clawdIn(el, rem(80)));

    forEachUnseen(
      nextRoot && !userTyped && !syncCardMorph
        ? [findComposerContentTarget(nextRoot), ...queryPainted(COMPOSER_OVERLAY_SELECTOR, nextRoot)]
        : [],
      (el, _idx, rect) => {
        const delay = alignedDelay(el, rect, rem(110));
        composerAnims.push(...revealIn(el, delay, undefined, 3, undefined, !!pseudoPlaceholderText(el)));
      },
    );

    forEachUnseen(nextRoot ? queryPainted(COMPOSER_ACTION_BUTTONS, nextRoot) : [], (el, _idx, rect) => {
      if (isModelTrigger(el)) dropModelClone();
      if (!snap.f.includes(actionSignature(el))) {
        revealIn(el, alignedDelay(el, rect, rem(60)), 270, undefined, 0);
      }
    });

    const shiftAfterMorph = (ms) => rem(ms + (syncCardMorph ? 150 : 0));

    forEachUnseen(queryPainted(HOME_SELECTORS[toKind].r), (el, idx, rect) => {
      const leaf = isModelTrigger(el) ? findModelNameNode(el) : undefined;
      if ((snap.name || modelMatched) && leaf && snap.Z && normalizeLabel(leaf.textContent) === snap.Z) {
        if (snap.name) {
          glideModelName(snap.name, leaf, syncCardMorph ? MORPH_TIMING : GLIDE_ALONE_TIMING);
        } else {
          activeModelGlide?.track(leaf);
        }
        snap.name = undefined;
        modelMatched = true;
        const iconDelay = alignedDelay(el, rect, shiftAfterMorph(205));
        [...el.querySelectorAll('*')]
          .filter((child) => child !== leaf && !leaf.contains(child) && !child.firstElementChild && isPainted(child))
          .forEach((child) => revealIn(child, iconDelay, undefined, undefined, 5));
        return;
      }
      let delay = shiftAfterMorph(155) + idx * 27;
      if (snap.name && (isModelTrigger(el) || (rectsOverlap(rect, snap.n) && !el.matches('[data-testid="composer-mode-chip"]')))) {
        dropModelClone();
        delay = Math.max(delay, 115);
      }
      revealIn(el, alignedDelay(el, rect, delay), undefined, 4, 5);
    });

    forEachUnseen(queryPainted(HOME_SELECTORS[toKind].rows), (el, idx, rect) => {
      revealIn(el, alignedDelay(el, rect, shiftAfterMorph(225) + Math.min(idx, 6) * 63), 460, 6, 6);
    });

    forEachUnseen(
      queryPainted(HOME_SELECTORS[toKind].e).filter((el) => !snap.eSet.has(el)),
      (el, _idx, rect) => {
        revealIn(el, alignedDelay(el, rect, rem(110)), undefined, undefined, 3);
      },
    );
  };

  const revealSidebar = () => {
    const wordmark = queryVisible(WORDMARK_SELECTOR);
    forEachUnseen([wordmark?.dataset.appWordmark === snap.ei ? null : wordmark], (el) => revealIn(el, undefined, 320, 3));
    forEachUnseen(
      queryPainted(SIDEBAR_ROWS_SELECTOR).filter((el) => !snap.s.has(el)),
      (el, idx) => revealIn(el, Math.min(idx, 10) * 20, 320, 3),
    );
    forEachUnseen([oldLineAcross ? null : queryVisible(LINE_ACROSS_SELECTOR)], (el) => {
      activeAnimations.push(startAnim(el, { opacity: 0, offset: 0 }, { duration: 275, easing: ease.o, pseudoElement: '::before' }));
    });
  };

  let detachedAt;
  let landedAt;
  let batchStartedAt = 0;
  let rafId = 0;

  const onFrame = (now) => {
    try {
      step(now);
    } catch (err) {
      cancelHomeSwitch();
      throw err;
    }
  };

  const step = (now) => {
    frameTime = now;
    if (pendingFrameBatch) {
      const dt = frameTime - batchStartedAt;
      timelineMarks.filter((m) => m.at >= batchStartedAt).forEach((m) => { m.at += dt; });
      if (detachedAt === batchStartedAt) detachedAt = frameTime;
      if (landedAt === batchStartedAt) landedAt = frameTime;
      flushFrameBatch();
    }
    if (frameTime - startedAt > 10000) {
      cancelHomeSwitch();
      return;
    }
    rafId = requestAnimationFrame(onFrame);

    if (!fromRoot && detachedAt === undefined && hasHomeRoot(fromKind)) {
      try {
        runHomeSwitch(fromKind, toKind);
      } catch {
        cancelHomeSwitch();
      }
      return;
    }

    const nextRoot = findHomeRoot(toKind);
    const oldUnmounted = detachedAt !== undefined || !isVisible(oldGreetingEl ?? sourceCard);

    if (oldUnmounted && (detachedAt === undefined || (nextRoot && landedAt === undefined))) {
      pendingFrameBatch = [];
      batchStartedAt = frameTime;
    }

    if (!userInteracted && (landedAt === undefined || frameTime - landedAt < 400)) {
      revealSidebar();
    }

    if (detachedAt === undefined) {
      if (!oldUnmounted) {
        if (snap.w && isVisible(sourceCard) && (activeCardMorph || !hasEditorText(sourceCard))) {
          snap.w = snapCardInner();
        }
        if (oldClawd && isPainted(oldClawd)) {
          snap.c = snapshotClawd(oldClawd);
        }
        return;
      }
      detachedAt = frameTime;
      if (activeCardMorph) {
        const prevBottom = snap.card.bottom;
        snap.card = activeCardMorph.stop();
        snap.a.style.marginTop = `${snap.card.bottom - prevBottom}px`;
      }
      if (keptModelClone) {
        const curRectCss = rectCss(keptModelClone.getBoundingClientRect());
        keptModelClone.getAnimations().forEach((a) => a.cancel());
        keptModelClone.style.cssText += curRectCss;
      }
      activeAnimations = activeAnimations.filter((anim) => {
        const target = anim.effect?.target;
        const keep = !prevAnimSet.has(anim) || overlayRoot?.contains(target);
        if (!keep) anim.cancel();
        return keep;
      });
      prevAnimSet.clear();
      getOverlay().append(
        ...[...snap.l, snap.k, snap.c, snap.name, ...snap.r, ...snap.rows, ...snap.e, snap.a, snap.w].filter(Boolean),
      );
    }

    if (!nextRoot) {
      const dockTop = queryVisible('[data-frame-dock]')?.getBoundingClientRect().top;
      const keepDock = snap.i && dockTop !== undefined && Math.abs(dockTop - snap.card.top) < 2;
      retainedDockState = keepDock && snap.a.isConnected ? snap : undefined;
      if (!keepDock) removeFromOverlay(snap.a);
      if (!keepDock || frameTime - detachedAt > 400) {
        startExits();
        dropModelClone();
      }
      if (frameTime - detachedAt > 3000) abortSwitch();
      else if (!userInteracted) revealIncoming(undefined, frameTime - detachedAt);
      return;
    }

    if (landedAt === undefined) {
      landedAt = frameTime;
      const nextActionSigs = new Set(queryPainted(COMPOSER_ACTION_BUTTONS, nextRoot).map((btn) => actionSignature(btn)));
      [...snap.a.children].forEach((child, idx) => {
        if (nextActionSigs.has(snap.f[idx])) child.remove();
      });
      blurOut(snap.a, undefined, undefined, undefined, 0);
      startExits();
      startIncomingGreetingAndCard(nextRoot);
    }

    if (greetingMutated()) finishGreeting();
    if (!userInteracted || pendingFrameBatch) revealIncoming(nextRoot, frameTime - landedAt);
    syncCardMorph?.();
    activeModelGlide?.track();
    if (frameTime - landedAt > 250) dropModelClone();
    if (frameTime - landedAt > (userInteracted ? 1000 : 3000)) stopLoop();
  };

  const onUserEdit = (event) => {
    if (event instanceof KeyboardEvent) {
      const { key, metaKey, ctrlKey, repeat } = event;
      if (!userInteracted) userInteracted = !repeat && !MODIFIER_KEY_RE.test(key);
      if (metaKey || ctrlKey ? !/^([vxyz]|Backspace|Delete)$/i.test(key) : MODIFIER_KEY_RE.test(key)) return;
    }
    userTyped = true;
    userInteracted = true;
    if (snap.w) removeFromOverlay(snap.w);
    snap.w = undefined;
    composerAnims.forEach((a) => a.finish());
  };

  const onPointerOrWheel = (event) => {
    userInteracted = true;
    const card = findCard();
    if (card && event.composedPath().includes(card)) onUserEdit(event);
  };

  const abortController = new AbortController();
  const stopLoop = () => {
    cancelAnimationFrame(rafId);
    abortController.abort();
    flushFrameBatch();
    retainedDockState = undefined;
    activeCancel = undefined;
  };
  const abortSwitch = () => {
    stopLoop();
    [snap.a, snap.name].forEach((node) => node && removeFromOverlay(node));
    if (detachedAt === undefined) snap.l.forEach(removeFromOverlay);
    else startExits();
  };

  activeCancel?.();
  activeCancel = abortSwitch;

  const listenerOpts = { capture: true, passive: true, signal: abortController.signal };
  ['keydown', 'beforeinput', 'paste'].forEach((type) => window.addEventListener(type, onUserEdit, listenerOpts));
  ['pointerdown', 'wheel'].forEach((type) => window.addEventListener(type, onPointerOrWheel, listenerOpts));
  rafId = requestAnimationFrame(onFrame);
}

/**
 * Start the Code <-> Chat/Cowork HomeSwitch morph animation.
 * Must be called synchronously right before React commits the surface switch so the outgoing home DOM
 * is still mounted and measurable.
 */
export function startHomeSwitch(fromKind, toKind) {
  if (!fromKind || !toKind || fromKind === toKind) return;
  if (!supportsHomeSwitch()) return;
  ensureResizeCleanup();
  try {
    if (window.matchMedia?.('(width < 40rem)')?.matches) {
      clearHomeSwitchAnchor();
      return;
    }
    if (hasHomeRoot(toKind)) {
      cancelHomeSwitch();
      return;
    }
    const prevAnchor = anchorRect;
    const measured = captureAnchor(fromKind);
    const rested = prevAnchor && { ...prevAnchor, top: prevAnchor.restTop };
    anchorRect = fromKind === 'chat' ? (measured ?? rested) : (prevAnchor ?? measured);
    if (isReducedMotion()) {
      cancelHomeSwitch();
      return;
    }
    runHomeSwitch(fromKind, toKind);
  } catch {
    cancelHomeSwitch();
  }
}

/**
 * Port of Claude Desktop shared-118 `hk(e)`: when Code Quiet Start mounts after switching from Chat/Cowork,
 * align `--quiet-start-head` on `.source-transcript-frame` so Code's composer card lines up with Chat's
 * saved composer card top, releasing back to CSS defaults on window resize.
 */
export function applyQuietStartAnchor(greetingHostEl) {
  const saved = anchorRect;
  if (!greetingHostEl || !saved) return undefined;
  const frame = greetingHostEl.closest('.source-transcript-frame');
  const panel = greetingHostEl.closest('.source-chat-tile-content[data-surface="code"]');
  const win = greetingHostEl.ownerDocument?.defaultView;
  if (!frame || !frame.offsetParent || !panel || !win) return undefined;

  const align = () => {
    const { height, bottom } = frame.getBoundingClientRect();
    const cardTop = panel.querySelector(COMPOSER_CARD_SELECTOR)?.getBoundingClientRect().top || bottom;
    const lift = parseFloat(frame.style.getPropertyValue('--quiet-start-lift')) || 0;
    const nextHead = height + saved.top - cardTop + lift;
    if (Number.isFinite(nextHead) && nextHead > 28) {
      frame.style.setProperty('--quiet-start-head', `${nextHead}px`);
    }
  };
  align();
  let live = true;
  queueMicrotask(() => { if (live) align(); });
  const reset = () => {
    live = false;
    frame.style.removeProperty('--quiet-start-head');
  };
  win.addEventListener('resize', reset, { once: true });
  return () => {
    win.removeEventListener('resize', reset);
    reset();
  };
}
