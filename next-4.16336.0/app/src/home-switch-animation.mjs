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
const QUIET_CLAWD_SELECTOR = '[data-quiet-clawd] > *, .sc-pet-slot';
const MODEL_SELECTOR_MATCH = '[data-cds="ModelSelector"], [data-action="model"], [data-testid="model-selector-dropdown"], .sc-model-trigger';
const WORDMARK_SELECTOR = '[data-app-wordmark]';
const SIDEBAR_ROWS_SELECTOR = 'nav [data-drag-scroller] :is([data-row-key], [data-pin-row], [data-rail-row]:not([data-row-key] *, [data-pin-row] *)), .dframe-nav-scroll :is([data-row-key], [data-kind]:not([data-row-key] *)), .dframe-sidebar :is([data-row-key], [data-sidebar-group-label], [data-row]:not([data-row-key] *))';
const SIDEBAR_HOST_SELECTOR = '.dframe-sidebar, .kf-side, nav';
const LINE_ACROSS_SELECTOR = '[data-line-across]';

const HOME_SELECTORS = {
  chat: {
    p: '[data-new-page-scroll-column]',
    r: '[data-new-page-scroll-column] [data-cds="ChatComposerChin"] button',
    rows: ':is(.surface-cowork-home, [data-home-artifacts], [data-list-under-box]) :is(h2, h3, li)',
    e: '#dframe-header-actions-slot, .dframe-header .st-trailing > *, .st-toolbar .st-trailing button, [data-incognito-ghost], main[data-page] > header > *',
  },
  code: {
    p: '[data-epitaxy-behind-title-bar="body"]:has([data-quiet-greeting]), .source-chat-tile-content[data-surface="code"]:has([data-quiet-greeting])',
    r: '[data-quiet-bar] :is(button:not([data-testid="composer-mode-chip"] *), [data-testid="composer-mode-chip"])',
    rows: '[data-quiet-rows] li',
    e: '[data-static-title], [data-perf-region="header"] [data-cds="Toolbar"] > *, .dframe-header .st-trailing > *, .st-toolbar .st-trailing > *',
  },
};

const SESSION_SELECTORS = {
  code: {
    panel: '.source-chat-tile-content[data-surface="code"]:not([data-quiet-start])',
    transcript: '.source-transcript-frame, .acv-transcript-wrap',
    bands: '.composer-error, .sqm-band, [data-pending-steers], .acv-dock-bands, .acv-prompt-dock, [data-spawn-notice], [data-git-required], .sc-warning-row',
    rail: '[data-epitaxy-rail-column]',
    chin: '[data-cds="ChatComposerChin"] :is(button, [data-testid="composer-row-facts"]), [data-cds="ChatComposerBand"]',
    headerExtra: '.dframe-header .st-trailing > *, .st-toolbar .st-trailing > *',
  },
  chat: {
    panel: '.source-chat-tile-content[data-surface="chat"]:not([data-home]), .source-chat-tile-content[data-surface="cowork"]:not([data-home])',
    transcript: '.source-transcript-frame',
    bands: '.composer-error, .inline-error, .archive-notice, .session-operation-status, .sqm-band, [data-pending-steers], .sc-warning-row',
    rail: '.source-cowork-progress, [data-cowork-progress]',
    chin: '[data-cds="ChatComposerChin"] button',
    headerExtra: '#dframe-header-actions-slot, .dframe-header .st-trailing > *, .st-toolbar .st-trailing button, [data-incognito-ghost], main[data-page] > header > *',
  },
};

const SPRING_EASE = 'linear(0, 0.055 4%, 0.184 8%, 0.344 12%, 0.548 17%, 0.724 22%, 0.882 28%, 0.98 34%, 1.036 41%, 1.05 48%, 1.041 56%, 1.021 66%, 1.004 78%, 0.998 90%, 1)';
const EASE_IN = 'ease-in';
const MORPH_TIMING = { delay: 60, duration: 320 };
const GLIDE_ALONE_TIMING = { delay: 0, duration: 505 };
const SESSION_CARD_MORPH_TIMING = { delay: 0, duration: 360 };
const SESSION_EXIT_OPACITY_MS = 160;
const SESSION_EXIT_MOTION_MS = 195;
const SESSION_EXIT_BLUR_MS = 175;
const SCROLL_CANDIDATE_SELECTOR = '.transcript, [data-autoscroll-container], [data-rs-scroller], [data-testid="transcript-scroller"], .acv-transcript-wrap, .acv-transcript-scroll, .sfp-body, .sfp-scroll, .sd-scroll, .stp-body, [class*="overflow-y-auto"], [class*="overflow-x-auto"], [class*="overflow-auto"], [style*="overflow"]';
const PRUNABLE_LIST_SELECTOR = '.source-transcript-content, [data-testid="transcript-rows"], .acv-transcript-scroll, .sfp-scroll, .sd-scroll';
const PRUNE_MIN_CHILDREN = 14;
const PRUNE_OVERSCAN_PX = 96;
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

function ensureOverlayFreezeStyle() {
  if (typeof document === 'undefined' || !document.head) return;
  if (document.head.querySelector?.('style[data-home-switch-style]')) return;
  const styleEl = document.createElement('style');
  styleEl.setAttribute('data-home-switch-style', '');
  styleEl.textContent = '[data-home-switch-overlay] [data-home-switch-frozen],[data-home-switch-overlay] [data-home-switch-frozen] *,[data-home-switch-overlay] [data-home-switch-frozen] *::before,[data-home-switch-overlay] [data-home-switch-frozen] *::after{animation:none!important;transition:none!important;}';
  document.head.append(styleEl);
}

function getOverlay() {
  if (!overlayRoot) {
    ensureOverlayFreezeStyle();
    overlayRoot = document.createElement('div');
    overlayRoot.ariaHidden = 'true';
    overlayRoot.inert = true;
    overlayRoot.setAttribute('data-dd-privacy', 'mask');
    overlayRoot.setAttribute('data-find-omitted', '');
    overlayRoot.setAttribute('data-home-switch-overlay', '');
    overlayRoot.style.cssText = 'position:fixed;inset:0;overflow:hidden;pointer-events:none;contain:layout style;white-space:pre;z-index:20';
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

function normalizeModelLabel(text) {
  return typeof text === 'string'
    ? text.replace(/\s*·\s*Ultracode\b/gi, '').replace(/\s*·\s*/g, ' ').replace(/\s+/g, ' ').trim()
    : '';
}

function hasSvgNode(el) {
  if (!el) return false;
  if (el instanceof SVGSVGElement || el.tagName?.toLowerCase() === 'svg') return true;
  return typeof el.querySelector === 'function' && !!el.querySelector('svg');
}

function findModelNameNode(btn) {
  // Prefer the outermost painted text wrapper inside the trigger that carries no SVG icon/spinner, so
  // multi-span model + effort labels (e.g. Code `<span class="truncate">Name <span>High</span></span>`,
  // Code Quiet Start `EnvironmentTriggerLabel`, and Chat/Cowork `<span class="flex h-[1lh] ..."><span>Name</span><span> High</span></span>`)
  // all resolve to the full visible model label instead of truncating off the effort word on one side.
  const fullLabelEl = [...btn.querySelectorAll('*')].find(
    (el) => !hasSvgNode(el) && normalizeLabel(el.textContent).length > 0 && isPainted(el),
  );
  if (fullLabelEl) return fullLabelEl;
  const directTextEl = [...btn.querySelectorAll('*')].find(
    (el) => [...el.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && n.data.trim()) && isPainted(el),
  );
  if (directTextEl) return directTextEl;
  return [...btn.querySelectorAll('*')].find(
    (el) => el.childElementCount === 0 && el.textContent.trim() && isPainted(el),
  );
}

function modelLeafUltracodeTails(leaf) {
  return leaf && typeof leaf.querySelectorAll === 'function'
    ? [...leaf.querySelectorAll('.sc-ultracode-tail')].filter(isPainted)
    : [];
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
      const hide = nextTarget.animate({ opacity: [0, 0] }, { duration: 10000, fill: 'both' });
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
  const oldUltracodeTails = keptModelClone ? [] : modelLeafUltracodeTails(oldModelLeaf);
  const oldLineAcross = queryVisible(LINE_ACROSS_SELECTOR);
  const hadGreetingInFlight = activeGreetingClones.length > 0;
  const oldSidebarRows = queryPainted(SIDEBAR_ROWS_SELECTOR);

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
    r: [
      ...snapshotAll(oldBarControls, ...(oldModelLeaf ? [oldModelLeaf] : [])),
      ...snapshotAll(oldUltracodeTails),
    ],
    name: keptModelClone ?? (oldModelLeaf && buildSnapshot(oldModelLeaf, ...oldUltracodeTails)()),
    Z: normalizeModelLabel(oldModelLeaf?.textContent),
    n: oldModelLeaf?.getBoundingClientRect(),
    rows: snapshotAll(queryPainted(HOME_SELECTORS[fromKind].rows)),
    e: snapshotAll(queryPainted(HOME_SELECTORS[fromKind].e)),
    eSet: new Set(queryPainted(HOME_SELECTORS[fromKind].e)),
    ei: queryVisible(WORDMARK_SELECTOR)?.dataset.appWordmark,
    s: new Set(oldSidebarRows),
    sLabels: new Map(oldSidebarRows.map((el) => [el, normalizeLabel(el.textContent)])),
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
      if ((snap.name || modelMatched) && leaf && snap.Z && normalizeModelLabel(leaf.textContent) === snap.Z) {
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
    const nextRows = queryPainted(SIDEBAR_ROWS_SELECTOR).flatMap((el) => {
      if (!snap.s.has(el)) return [el];
      if (snap.sLabels.get(el) !== normalizeLabel(el.textContent)) {
        return [queryVisible('[data-row-label]', el) ?? el];
      }
      return [];
    });
    forEachUnseen(
      nextRows,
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

  const sidebarObserver = typeof MutationObserver === 'function'
    ? new MutationObserver(() => {
      if (pendingFrameBatch && !userInteracted && (landedAt === undefined || frameTime - landedAt < 400)) {
        revealSidebar();
      }
    })
    : null;
  const sidebarHost = typeof document.querySelector === 'function' ? document.querySelector(SIDEBAR_HOST_SELECTOR) : null;
  if (sidebarObserver && sidebarHost && typeof sidebarObserver.observe === 'function') {
    try {
      sidebarObserver.observe(sidebarHost, { childList: true, subtree: true });
    } catch {
      // Ignore synthetic test DOMs that cannot be observed.
    }
  }

  const abortController = new AbortController();
  const stopLoop = () => {
    cancelAnimationFrame(rafId);
    abortController.abort();
    sidebarObserver?.disconnect?.();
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

function findSessionRoot(kind) {
  const spec = SESSION_SELECTORS[kind];
  if (!spec) return undefined;
  return queryVisible(spec.panel);
}

function collectScrollElementSet(root) {
  const candidates = new Set();
  const addIfScrolled = (node) => {
    if (!node) return;
    if ((Number(node.scrollTop) || 0) > 0 || (Number(node.scrollLeft) || 0) > 0) {
      candidates.add(node);
    }
  };
  addIfScrolled(root);
  if (typeof root.querySelectorAll === 'function') {
    for (const candidate of root.querySelectorAll(SCROLL_CANDIDATE_SELECTOR)) {
      addIfScrolled(candidate);
    }
  }
  return candidates;
}

function buildPrunePlan(root, viewportRect) {
  if (typeof root.querySelectorAll !== 'function') return null;
  const clipTop = Math.max(0, viewportRect.top) - PRUNE_OVERSCAN_PX;
  const clipBottom = Math.min(typeof window !== 'undefined' ? window.innerHeight : viewportRect.bottom, viewportRect.bottom) + PRUNE_OVERSCAN_PX;
  const plans = new Map();
  const ancestors = new Set();

  for (const listEl of root.querySelectorAll(PRUNABLE_LIST_SELECTOR)) {
    const allChildren = listEl.children;
    if (!allChildren || allChildren.length <= PRUNE_MIN_CHILDREN) continue;
    const flowChildren = [];
    const outOfFlow = new Set();
    for (const child of allChildren) {
      const pos = getComputedStyle(child).position;
      if (pos === 'absolute' || pos === 'fixed') {
        outOfFlow.add(child);
      } else {
        flowChildren.push(child);
      }
    }
    if (flowChildren.length <= PRUNE_MIN_CHILDREN) continue;

    let firstIdx = -1;
    let lastIdx = -1;
    for (let i = 0; i < flowChildren.length; i += 1) {
      const r = flowChildren[i].getBoundingClientRect();
      if (r.height <= 0 && r.width <= 0) continue;
      if (r.bottom >= clipTop && r.top <= clipBottom) {
        if (firstIdx === -1) firstIdx = i;
        lastIdx = i;
      }
    }
    if (firstIdx === -1) {
      // Nothing intersects clip: keep a lightweight spacer of total flow height.
      const totalH = Math.max(0, flowChildren.at(-1).getBoundingClientRect().bottom - flowChildren[0].getBoundingClientRect().top);
      plans.set(listEl, { keepSet: outOfFlow, topSpacerPx: totalH, bottomSpacerPx: 0 });
    } else if (firstIdx > 1 || lastIdx < flowChildren.length - 2) {
      const keepSet = new Set(outOfFlow);
      for (let i = firstIdx; i <= lastIdx; i += 1) keepSet.add(flowChildren[i]);
      const topSpacerPx = firstIdx > 0
        ? Math.max(0, flowChildren[firstIdx].getBoundingClientRect().top - flowChildren[0].getBoundingClientRect().top)
        : 0;
      const bottomSpacerPx = lastIdx + 1 < flowChildren.length
        ? Math.max(0, flowChildren.at(-1).getBoundingClientRect().bottom - flowChildren[lastIdx].getBoundingClientRect().bottom)
        : 0;
      plans.set(listEl, { keepSet, topSpacerPx, bottomSpacerPx });
    }
  }

  if (plans.size === 0) return null;
  for (const listEl of plans.keys()) {
    for (let cur = listEl; cur; cur = cur.parentElement) {
      ancestors.add(cur);
      if (cur === root) break;
    }
  }
  return { plans, ancestors };
}

function cloneSubtreeForOverlay(root, viewportRect) {
  const scrolledOrig = collectScrollElementSet(root);
  const prune = buildPrunePlan(root, viewportRect);
  const scrollPairs = [];
  const canvasPairs = [];

  const recordNodeMaps = (orig, cloned) => {
    if (scrolledOrig.has(orig)) {
      scrollPairs.push({
        target: cloned,
        scrollTop: Number(orig.scrollTop) || 0,
        scrollLeft: Number(orig.scrollLeft) || 0,
      });
    }
    if (orig instanceof HTMLCanvasElement && orig.width > 0 && orig.height > 0) {
      canvasPairs.push({ src: orig, dst: cloned });
    }
  };

  const deepCloneWithMaps = (orig) => {
    const cloned = orig.cloneNode(true);
    recordNodeMaps(orig, cloned);
    if (scrolledOrig.size > 0 && typeof orig.querySelectorAll === 'function' && typeof cloned.querySelectorAll === 'function') {
      const origScrollers = orig.querySelectorAll(SCROLL_CANDIDATE_SELECTOR);
      const cloneScrollers = cloned.querySelectorAll(SCROLL_CANDIDATE_SELECTOR);
      const count = Math.min(origScrollers.length, cloneScrollers.length);
      for (let i = 0; i < count; i += 1) {
        if (scrolledOrig.has(origScrollers[i])) {
          scrollPairs.push({
            target: cloneScrollers[i],
            scrollTop: Number(origScrollers[i].scrollTop) || 0,
            scrollLeft: Number(origScrollers[i].scrollLeft) || 0,
          });
        }
      }
    }
    if (typeof orig.querySelectorAll === 'function' && typeof cloned.querySelectorAll === 'function') {
      const origCanvases = orig.querySelectorAll('canvas');
      const cloneCanvases = cloned.querySelectorAll('canvas');
      const count = Math.min(origCanvases.length, cloneCanvases.length);
      for (let i = 0; i < count; i += 1) {
        if (origCanvases[i].width > 0 && origCanvases[i].height > 0) {
          canvasPairs.push({ src: origCanvases[i], dst: cloneCanvases[i] });
        }
      }
    }
    return cloned;
  };

  const walk = (node) => {
    if (!prune || !prune.ancestors.has(node)) {
      return deepCloneWithMaps(node);
    }
    const shallow = node.cloneNode(false);
    recordNodeMaps(node, shallow);
    const plan = prune.plans.get(node);
    if (plan) {
      if (plan.topSpacerPx > 0) {
        const topSpacer = document.createElement('div');
        topSpacer.style.cssText = `height:${plan.topSpacerPx}px;flex:0 0 auto;pointer-events:none;`;
        shallow.append(topSpacer);
      }
      for (const child of node.childNodes) {
        if (child.nodeType === Node.ELEMENT_NODE) {
          if (plan.keepSet.has(child)) {
            shallow.append(prune.ancestors.has(child) ? walk(child) : deepCloneWithMaps(child));
          }
        }
      }
      if (plan.bottomSpacerPx > 0) {
        const bottomSpacer = document.createElement('div');
        bottomSpacer.style.cssText = `height:${plan.bottomSpacerPx}px;flex:0 0 auto;pointer-events:none;`;
        shallow.append(bottomSpacer);
      }
      return shallow;
    }
    for (const child of node.childNodes) {
      if (child.nodeType === Node.ELEMENT_NODE) {
        shallow.append(prune.ancestors.has(child) ? walk(child) : deepCloneWithMaps(child));
      } else {
        shallow.append(child.cloneNode(true));
      }
    }
    return shallow;
  };

  const clone = walk(root);
  for (const { src, dst } of canvasPairs) {
    try {
      dst.width = src.width;
      dst.height = src.height;
      dst.getContext?.('2d')?.drawImage(src, 0, 0);
    } catch {
      // Ignore tainted or non-2d canvases.
    }
  }
  return { clone, scrollPairs };
}

function replaceEmbeddedFrames(origRoot, cloneRoot) {
  if (typeof origRoot.querySelectorAll !== 'function' || typeof cloneRoot.querySelectorAll !== 'function') return;
  const origFrames = origRoot.querySelectorAll('iframe, webview');
  const cloneFrames = cloneRoot.querySelectorAll('iframe, webview');
  const count = Math.min(origFrames.length, cloneFrames.length);
  for (let i = 0; i < count; i += 1) {
    const src = origFrames[i];
    const dst = cloneFrames[i];
    const r = src.getBoundingClientRect();
    const cs = getComputedStyle(src);
    const placeholder = document.createElement('div');
    placeholder.style.cssText = `width:${r.width}px;height:${r.height}px;background:${cs.backgroundColor && cs.backgroundColor !== 'rgba(0, 0, 0, 0)' ? cs.backgroundColor : 'var(--cds-surface-1, transparent)'};border-radius:${cs.borderRadius || '0px'};`;
    dst.replaceWith(placeholder);
  }
}

function copyInlineCustomProps(srcStyle, dstStyle) {
  if (!srcStyle || !dstStyle) return;
  const len = Number(srcStyle.length) || 0;
  for (let i = 0; i < len; i += 1) {
    const prop = srcStyle[i];
    if (typeof prop === 'string' && prop.startsWith('--')) {
      dstStyle.setProperty(prop, srcStyle.getPropertyValue(prop));
    }
  }
}

function wrapWithAncestorContext(origEl, cloneEl) {
  let inner = cloneEl;
  for (let anc = origEl.parentElement; anc && anc !== document.body && anc !== document.documentElement; anc = anc.parentElement) {
    const wrap = document.createElement('div');
    if (anc.className && typeof anc.className === 'string') {
      wrap.className = anc.className;
    }
    if (anc.attributes) {
      for (const attr of Array.from(anc.attributes)) {
        if (attr.name.startsWith('data-')) {
          wrap.setAttribute(attr.name, attr.value);
        }
      }
    }
    copyInlineCustomProps(anc.style, wrap.style);
    const ancCs = getComputedStyle(anc);
    const containerType = ancCs.containerType;
    if (containerType && containerType !== 'normal') {
      const ancRect = anc.getBoundingClientRect();
      wrap.style.cssText += `display:block;position:static;margin:0;padding:0;border:0;background:none;box-shadow:none;min-width:0;min-height:0;max-width:none;max-height:none;overflow:visible;transform:none;filter:none;contain:none;pointer-events:none;width:${ancRect.width}px;height:${ancRect.height}px;container-type:${containerType};`;
      if (ancCs.containerName && ancCs.containerName !== 'none') {
        wrap.style.containerName = ancCs.containerName;
      }
    } else {
      wrap.style.display = 'contents';
    }
    wrap.append(inner);
    inner = wrap;
  }
  return inner;
}

function captureViewportOverlay(el, { transparentShell = false } = {}) {
  if (!el || !isPainted(el)) return null;
  const rect = el.getBoundingClientRect();
  if (!(rect.width > 1 && rect.height > 1)) return null;

  const { clone, scrollPairs } = cloneSubtreeForOverlay(el, rect);
  clone.removeAttribute?.('id');
  clone.querySelectorAll?.('[id]').forEach((node) => node.removeAttribute('id'));
  replaceEmbeddedFrames(el, clone);

  clone.style.position = 'absolute';
  clone.style.inset = '0';
  clone.style.width = `${rect.width}px`;
  clone.style.height = `${rect.height}px`;
  clone.style.margin = '0';
  clone.style.boxSizing = 'border-box';
  clone.style.pointerEvents = 'none';
  if (transparentShell) {
    clone.style.background = 'transparent';
    clone.style.backgroundColor = 'transparent';
    clone.style.backgroundImage = 'none';
    clone.style.backdropFilter = 'none';
    clone.style.webkitBackdropFilter = 'none';
    clone.style.border = '0';
    clone.style.boxShadow = 'none';
  }

  const cs = getComputedStyle(el);
  const wrapped = wrapWithAncestorContext(el, clone);
  const outer = box(
    `${rectCss(rect)}overflow:clip;contain:layout style;pointer-events:none;white-space:${cs.whiteSpace || 'normal'};font-family:${cs.fontFamily};font-size:${cs.fontSize};line-height:${cs.lineHeight};color:${cs.color};transform-origin:50% 38%;will-change:transform,opacity,filter;`,
    wrapped,
  );
  outer.setAttribute('data-home-switch-frozen', '');
  return {
    node: outer,
    rect,
    restoreScrolls: () => {
      for (const { target, scrollTop, scrollLeft } of scrollPairs) {
        if (target) {
          target.scrollTop = scrollTop;
          target.scrollLeft = scrollLeft;
        }
      }
    },
  };
}

function dissolveSessionOverlay(el, { dx = 0, dy = 0, scaleTo = 0.988, blurPx = 2.5 } = {}) {
  startAnim(el, { translate: ['0px 0px', `${dx}px ${dy}px`] }, { duration: SESSION_EXIT_MOTION_MS, easing: ease.s, fill: 'forwards' });
  if (scaleTo !== 1) {
    startAnim(el, { scale: ['1', `${scaleTo}`] }, { duration: SESSION_EXIT_MOTION_MS, easing: ease.o, fill: 'forwards' });
  }
  if (blurPx > 0) {
    startAnim(el, { filter: ['blur(0px)', `blur(${blurPx}px)`] }, { duration: SESSION_EXIT_BLUR_MS, easing: ease.o, fill: 'forwards' });
  }
  const fade = startAnim(el, { opacity: [1, 0] }, { duration: SESSION_EXIT_OPACITY_MS, easing: ease.o, fill: 'forwards' });
  fade.onfinish = () => removeFromOverlay(el);
  return fade;
}

function readCardPaint(card) {
  const cs = getComputedStyle(card);
  return {
    background: cs.background,
    backgroundColor: cs.backgroundColor,
    border: cs.border,
    borderRadius: cs.borderRadius,
    boxShadow: cs.boxShadow,
  };
}

function snapshotCardParts(card) {
  const rect = card.getBoundingClientRect();
  const midX = rect.left + rect.width / 2;
  const actionBtns = queryPainted(COMPOSER_ACTION_BUTTONS, card);
  const actionsContainers = queryPainted(COMPOSER_ACTIONS_CONTAINER, card);
  const leadingBtns = [];
  const trailingBtns = [];
  for (const btn of actionBtns) {
    const r = btn.getBoundingClientRect();
    if (r.left + r.width / 2 < midX) leadingBtns.push(btn);
    else trailingBtns.push(btn);
  }
  return {
    content: snapshotComposerInner(card, ...actionsContainers, ...actionBtns),
    leadingActions: leadingBtns.length > 0 ? box(rectCss(new DOMRect()), ...snapshotAll(leadingBtns)) : null,
    trailingActions: trailingBtns.length > 0 ? box(rectCss(new DOMRect()), ...snapshotAll(trailingBtns)) : null,
  };
}

function morphSessionComposerCard(panel, oldCardRect, oldCardPaint, outgoingParts) {
  const nextCard = findCard(panel);
  if (!nextCard || !oldCardRect) return undefined;
  const nextRect = nextCard.getBoundingClientRect();
  const dx = oldCardRect.left - nextRect.left;
  const dy = oldCardRect.top - nextRect.top;
  const dw = oldCardRect.width - nextRect.width;
  const dh = oldCardRect.height - nextRect.height;
  if (Math.abs(dx) + Math.abs(dy) + Math.abs(dw) + Math.abs(dh) < 2) {
    return undefined;
  }

  const nextPaint = readCardPaint(nextCard);
  const morphShell = box(
    `${rectCss(nextRect)}box-sizing:border-box;overflow:hidden;contain:layout style;background:${nextPaint.background};border:${nextPaint.border};border-radius:${nextPaint.borderRadius};box-shadow:${nextPaint.boxShadow};will-change:transform,width,height;`,
  );

  const skinChanged = oldCardPaint
    && (oldCardPaint.background !== nextPaint.background || oldCardPaint.border !== nextPaint.border);
  const oldSkin = skinChanged
    ? box(`position:absolute;inset:0;box-sizing:border-box;border-radius:inherit;background:${oldCardPaint.background};border:${oldCardPaint.border};pointer-events:none;`)
    : null;

  const outOriginCss = `position:absolute;left:${-oldCardRect.left}px;top:${-oldCardRect.top}px;width:0;height:0;pointer-events:none;`;
  const inOriginCss = `position:absolute;left:${-nextRect.left}px;top:${-nextRect.top}px;width:0;height:0;pointer-events:none;`;

  const outgoingContentLayer = box(outOriginCss, ...(outgoingParts?.content ? [outgoingParts.content] : []));
  const incomingContentLayer = box(inOriginCss);
  const outgoingLeadingLayer = outgoingParts?.leadingActions ? box(outOriginCss, outgoingParts.leadingActions) : null;
  const outgoingTrailingLayer = outgoingParts?.trailingActions ? box(outOriginCss, outgoingParts.trailingActions) : null;
  const incomingLeadingLayer = box(inOriginCss);
  const incomingTrailingLayer = box(inOriginCss);

  morphShell.append(
    ...(oldSkin ? [oldSkin] : []),
    outgoingContentLayer,
    incomingContentLayer,
    ...(outgoingLeadingLayer ? [outgoingLeadingLayer] : []),
    ...(outgoingTrailingLayer ? [outgoingTrailingLayer] : []),
    incomingLeadingLayer,
    incomingTrailingLayer,
  );
  getOverlay().append(morphShell);

  const morphOpts = { ...SESSION_CARD_MORPH_TIMING, easing: ease.s, fill: 'both' };
  const mainAnim = startAnim(
    morphShell,
    {
      translate: [`${dx}px ${dy}px`, '0px 0px'],
      width: [`${oldCardRect.width}px`, `${nextRect.width}px`],
      height: [`${oldCardRect.height}px`, `${nextRect.height}px`],
      borderRadius: [oldCardPaint?.borderRadius || nextPaint.borderRadius, nextPaint.borderRadius],
    },
    morphOpts,
  );

  const extraAnims = [];
  if (oldSkin) {
    extraAnims.push(startAnim(oldSkin, { opacity: [1, 0] }, { duration: 165, easing: ease.o, fill: 'both' }));
  }

  const outFade = startAnim(outgoingContentLayer, { opacity: [1, 0] }, { duration: 115, easing: EASE_IN, fill: 'both' });
  const outBlur = startAnim(outgoingContentLayer, { filter: ['blur(0px)', 'blur(3px)'] }, { duration: 115, easing: EASE_IN, fill: 'both' });
  const outSlide = startAnim(outgoingContentLayer, { translate: ['0px 0px', '0px -2px'] }, { duration: 115, easing: EASE_IN, fill: 'both' });
  const inContentAnims = revealIn(incomingContentLayer, 85, 265, 3, 3);

  // Pin leading (+) and trailing (Mic / Send) action clusters to the bottom-left and bottom-right corners
  // of morphShell so controls glide smoothly with the card's corners instead of clipping or popping in late.
  if (outgoingLeadingLayer) {
    if (Math.abs(dh) >= 1) {
      extraAnims.push(startAnim(outgoingLeadingLayer, { translate: ['0px 0px', `0px ${-dh}px`] }, morphOpts));
    }
    extraAnims.push(startAnim(outgoingLeadingLayer, { opacity: [1, 0] }, { duration: 140, easing: ease.o, fill: 'both' }));
  }
  if (outgoingTrailingLayer) {
    if (Math.abs(dw) + Math.abs(dh) >= 1) {
      extraAnims.push(startAnim(outgoingTrailingLayer, { translate: ['0px 0px', `${-dw}px ${-dh}px`] }, morphOpts));
    }
    extraAnims.push(startAnim(outgoingTrailingLayer, { opacity: [1, 0] }, { duration: 140, easing: ease.o, fill: 'both' }));
  }
  if (Math.abs(dh) >= 1) {
    extraAnims.push(startAnim(incomingLeadingLayer, { translate: [`0px ${dh}px`, '0px 0px'] }, morphOpts));
  }
  extraAnims.push(startAnim(incomingLeadingLayer, { opacity: [0, 1] }, { delay: 35, duration: 205, easing: ease.o, fill: 'both' }));
  if (Math.abs(dw) + Math.abs(dh) >= 1) {
    extraAnims.push(startAnim(incomingTrailingLayer, { translate: [`${dw}px ${dh}px`, '0px 0px'] }, morphOpts));
  }
  extraAnims.push(startAnim(incomingTrailingLayer, { opacity: [0, 1] }, { delay: 35, duration: 205, easing: ease.o, fill: 'both' }));

  const hiddenCards = new Map();
  let stopped = false;
  const stopMorph = () => {
    if (stopped) return morphShell.getBoundingClientRect();
    stopped = true;
    const rect = morphShell.getBoundingClientRect();
    hiddenCards.forEach((a) => a.cancel());
    hiddenCards.clear();
    removeFromOverlay(morphShell);
    if (activeCardMorph?.stop === stopMorph) activeCardMorph = undefined;
    return rect;
  };
  mainAnim.onfinish = mainAnim.oncancel = stopMorph;
  activeCardMorph = { contentClip: morphShell, stop: stopMorph };

  let lastCardKey = '';
  const syncLiveMirror = () => {
    if (stopped || !morphShell.isConnected) return;
    const liveCard = findCard(panel);
    if (!liveCard) return;
    const cur = liveCard.getBoundingClientRect();
    if (
      Math.abs(cur.left - nextRect.left) +
      Math.abs(cur.top - nextRect.top) +
      Math.abs(cur.width - nextRect.width) +
      Math.abs(cur.height - nextRect.height) > 2
    ) {
      mainAnim.finish();
      return;
    }
    const cardKey = `${liveCard.textContent}\0${hasEditorText(liveCard) ? '1' : '0'}`;
    if (cardKey !== lastCardKey || !hiddenCards.has(liveCard) || !hasEditorText(liveCard)) {
      lastCardKey = cardKey;
      const liveParts = snapshotCardParts(liveCard);
      incomingContentLayer.replaceChildren(liveParts.content);
      incomingLeadingLayer.replaceChildren(...(liveParts.leadingActions ? [liveParts.leadingActions] : []));
      incomingTrailingLayer.replaceChildren(...(liveParts.trailingActions ? [liveParts.trailingActions] : []));
    }
    if (!hiddenCards.has(liveCard)) {
      // Apply immediately (unpaused, fill: 'both') so liveCard never flashes for 1 frame before flushFrameBatch().
      hiddenCards.set(liveCard, liveCard.animate({ filter: ['opacity(0)', 'opacity(0)'] }, { duration: 10000, fill: 'both' }));
    }
  };

  activeAnimations.push(mainAnim, outFade, outBlur, outSlide, ...extraAnims);
  return {
    anims: [mainAnim, outFade, outBlur, outSlide, ...extraAnims, ...inContentAnims],
    sync: syncLiveMirror,
  };
}

function sidePaneExitDelta(paneRect, chatRect) {
  if (!paneRect || !chatRect) return { dx: 16, dy: 0 };
  const paneCx = paneRect.left + paneRect.width / 2;
  const paneCy = paneRect.top + paneRect.height / 2;
  const chatCx = chatRect.left + chatRect.width / 2;
  const chatCy = chatRect.top + chatRect.height / 2;
  const deltaX = paneCx - chatCx;
  const deltaY = paneCy - chatCy;
  if (Math.abs(deltaX) >= Math.abs(deltaY)) {
    return { dx: deltaX < 0 ? -16 : 16, dy: 0 };
  }
  return { dx: 0, dy: deltaY < 0 ? -14 : 14 };
}

function runSessionToHomeSwitch(fromKind, toKind) {
  const sourcePanel = findSessionRoot(fromKind);
  if (!sourcePanel) {
    cancelHomeSwitch();
    return;
  }
  const spec = SESSION_SELECTORS[fromKind];
  const sourceSurface = sourcePanel.dataset?.surface;
  const sourcePanelRect = sourcePanel.getBoundingClientRect();
  const sourceCard = findCard(sourcePanel);
  readEasings(sourceCard ?? sourcePanel);

  // Capture outgoing transcript, dock bands, rail, sibling tiles (+ dividers), and titlebar before React commits.
  const transcriptOverlays = [];
  const capturedRoots = [];
  const addOverlayTarget = (list, el, opts) => {
    if (!el || capturedRoots.some((prev) => prev === el || prev.contains(el) || el.contains(prev))) return;
    const overlay = captureViewportOverlay(el, opts);
    if (overlay) {
      capturedRoots.push(el);
      list.push(overlay);
    }
  };

  queryPainted(spec.transcript, sourcePanel).forEach((el) => addOverlayTarget(transcriptOverlays, el));
  queryPainted(spec.bands, sourcePanel).forEach((el) => {
    if (!sourceCard || !sourceCard.contains(el)) addOverlayTarget(transcriptOverlays, el);
  });

  const sidePaneOverlays = [];
  queryPainted(spec.rail, sourcePanel).forEach((el) => addOverlayTarget(sidePaneOverlays, el));
  queryPainted('[data-tile-id]:not([data-tile-id="chat"]), .tiles-handle').forEach((el) => addOverlayTarget(sidePaneOverlays, el));

  const headerOverlays = [];
  const sessionHeader = [...sourcePanel.children].find((el) => !el.classList?.contains('source-chat-body') && isPainted(el));
  if (sessionHeader) addOverlayTarget(headerOverlays, sessionHeader, { transparentShell: true });

  const headerExtraEls = queryPainted(spec.headerExtra).filter((el) => !sessionHeader || !sessionHeader.contains(el));
  const oldBarControls = queryPainted(spec.chin, sourcePanel);
  const oldModelBtn = oldBarControls.find(isModelTrigger);
  const keptModelClone = activeModelGlide?.keep();
  const oldModelLeaf = keptModelClone ?? (oldModelBtn && findModelNameNode(oldModelBtn));
  const oldUltracodeTails = keptModelClone ? [] : modelLeafUltracodeTails(oldModelLeaf);
  const oldLineAcross = queryVisible(LINE_ACROSS_SELECTOR);
  const oldSidebarRows = queryPainted(SIDEBAR_ROWS_SELECTOR);
  const oldClawd = findClawdMedia(sourcePanel);

  const snap = {
    transcriptOverlays,
    sidePaneOverlays,
    headerOverlays,
    headerExtra: snapshotAll(headerExtraEls),
    eSet: new Set(headerExtraEls),
    c: oldClawd && snapshotClawd(oldClawd),
    card: sourceCard?.getBoundingClientRect(),
    cardPaint: sourceCard ? readCardPaint(sourceCard) : undefined,
    cardParts: sourceCard ? snapshotCardParts(sourceCard) : undefined,
    r: [
      ...snapshotAll(oldBarControls, ...(oldModelLeaf ? [oldModelLeaf] : [])),
      ...snapshotAll(oldUltracodeTails),
    ],
    name: keptModelClone ?? (oldModelLeaf && (oldModelLeaf.parentElement === overlayRoot ? oldModelLeaf : buildSnapshot(oldModelLeaf, ...oldUltracodeTails)())),
    Z: normalizeModelLabel(oldModelLeaf?.textContent),
    n: oldModelLeaf?.getBoundingClientRect(),
    ei: queryVisible(WORDMARK_SELECTOR)?.dataset.appWordmark,
    s: new Set(oldSidebarRows),
    sLabels: new Map(oldSidebarRows.map((el) => [el, normalizeLabel(el.textContent)])),
  };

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
    if (snap.name) blurOut(snap.name, undefined, 120, 0, 4);
    snap.name = undefined;
  };

  let exitsStarted = false;
  const startExits = () => {
    if (exitsStarted) return;
    exitsStarted = true;
    snap.transcriptOverlays.forEach(({ node }) => dissolveSessionOverlay(node, { dy: -14, scaleTo: 0.988, blurPx: 2.5 }));
    snap.sidePaneOverlays.forEach(({ node, rect }) => {
      const { dx, dy } = sidePaneExitDelta(rect, sourcePanelRect);
      dissolveSessionOverlay(node, { dx, dy, scaleTo: 0.992, blurPx: 2.5 });
    });
    snap.headerOverlays.forEach(({ node }) => blurOut(node, 0, 135, -3, 2.5));
    snap.headerExtra.forEach((node) => blurOut(node, 0, 125, -2, 2.5));
    if (snap.c) clawdOut(snap.c);
    snap.r.forEach((node) => blurOut(node, 0, 120, 0, 3.5));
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
      const hideLive = nextGreeting.animate({ opacity: [0, 0] }, { duration: 10000, fill: 'both' });
      activeAnimations.push(hideLive);
      getOverlay().append(...clones);
      activeGreetingClones = clones;

      const baseDelay = 80;
      const lastAnim = clones.map((node, idx) => revealIn(node, baseDelay + idx * inStep, 420, 2)).at(-1)?.[0];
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

    if (!userTyped && snap.card) {
      const cardMorph = morphSessionComposerCard(nextRoot, snap.card, snap.cardPaint, snap.cardParts);
      composerAnims.push(...(cardMorph?.anims ?? []));
      syncCardMorph = cardMorph?.sync;
      if (!cardMorph) {
        const nextCard = findCard(nextRoot);
        if (nextCard) composerAnims.push(...revealIn(nextCard, 45, 340, 14, 4));
      }
    } else if (!userTyped) {
      const nextCard = findCard(nextRoot);
      if (nextCard) composerAnims.push(...revealIn(nextCard, 50, 340, 14, 4));
    }
  };

  const revealIncoming = (nextRoot, elapsedMs) => {
    const rem = (ms) => Math.max(0, ms - elapsedMs);

    forEachUnseen([nextRoot?.querySelector(GREETING_SPARK_SELECTOR)?.parentElement], (el) => sparkIn(el, rem(65)));

    const clawdHost = nextRoot && queryVisible(QUIET_CLAWD_SELECTOR, nextRoot);
    forEachUnseen([clawdHost?.querySelector('svg, canvas') && clawdHost], (el) => clawdIn(el, rem(75)));

    forEachUnseen(queryPainted(HOME_SELECTORS[toKind].r), (el, idx, rect) => {
      const leaf = isModelTrigger(el) ? findModelNameNode(el) : undefined;
      if ((snap.name || modelMatched) && leaf && snap.Z && normalizeModelLabel(leaf.textContent) === snap.Z) {
        if (snap.name) {
          glideModelName(snap.name, leaf, syncCardMorph ? SESSION_CARD_MORPH_TIMING : GLIDE_ALONE_TIMING);
        } else {
          activeModelGlide?.track(leaf);
        }
        snap.name = undefined;
        modelMatched = true;
        const iconDelay = alignedDelay(el, rect, rem(190));
        [...el.querySelectorAll('*')]
          .filter((child) => child !== leaf && !leaf.contains(child) && !child.firstElementChild && isPainted(child))
          .forEach((child) => revealIn(child, iconDelay, undefined, undefined, 4));
        return;
      }
      let delay = rem(165) + idx * 24;
      if (snap.name && (isModelTrigger(el) || (rectsOverlap(rect, snap.n) && !el.matches('[data-testid="composer-mode-chip"]')))) {
        dropModelClone();
        delay = Math.max(delay, 115);
      }
      revealIn(el, alignedDelay(el, rect, delay), 360, 4, 4);
    });

    forEachUnseen(queryPainted(HOME_SELECTORS[toKind].rows), (el, idx, rect) => {
      revealIn(el, alignedDelay(el, rect, rem(210) + Math.min(idx, 6) * 55), 440, 6, 5);
    });

    forEachUnseen(
      queryPainted(HOME_SELECTORS[toKind].e).filter((el) => !snap.eSet.has(el)),
      (el, _idx, rect) => {
        revealIn(el, alignedDelay(el, rect, rem(90)), 340, 2, 3);
      },
    );
  };

  const revealSidebar = () => {
    if (userInteracted || (landedAt !== undefined && frameTime - landedAt >= 400)) return;
    const wordmark = queryVisible(WORDMARK_SELECTOR);
    forEachUnseen([wordmark?.dataset.appWordmark === snap.ei ? null : wordmark], (el) => revealIn(el, undefined, 320, 3));
    const nextRows = queryPainted(SIDEBAR_ROWS_SELECTOR).flatMap((el) => {
      if (!snap.s.has(el)) return [el];
      if (snap.sLabels.get(el) !== normalizeLabel(el.textContent)) {
        return [queryVisible('[data-row-label]', el) ?? el];
      }
      return [];
    });
    forEachUnseen(
      nextRows,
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

    const nextRoot = findHomeRoot(toKind);
    const oldUnmounted = detachedAt !== undefined
      || nextRoot !== undefined
      || !isVisible(sourceCard ?? sourcePanel)
      || (sourcePanel && sourcePanel.dataset?.surface !== sourceSurface);

    if (oldUnmounted && (detachedAt === undefined || (nextRoot && landedAt === undefined))) {
      pendingFrameBatch = [];
      batchStartedAt = frameTime;
    }

    revealSidebar();

    if (detachedAt === undefined) {
      if (!oldUnmounted) return;
      detachedAt = frameTime;
      activeAnimations = activeAnimations.filter((anim) => {
        const target = anim.effect?.target;
        const keep = !prevAnimSet.has(anim) || overlayRoot?.contains(target);
        if (!keep) anim.cancel();
        return keep;
      });
      prevAnimSet.clear();
      const overlay = getOverlay();
      overlay.append(
        ...snap.transcriptOverlays.map((o) => o.node),
        ...snap.sidePaneOverlays.map((o) => o.node),
        ...snap.headerOverlays.map((o) => o.node),
        ...snap.headerExtra,
        ...(snap.c ? [snap.c] : []),
        ...snap.r,
        ...(snap.name ? [snap.name] : []),
      );
      snap.transcriptOverlays.forEach((o) => o.restoreScrolls());
      snap.sidePaneOverlays.forEach((o) => o.restoreScrolls());
      snap.headerOverlays.forEach((o) => o.restoreScrolls());
    }

    if (!nextRoot) {
      startExits();
      if (frameTime - detachedAt > 400) dropModelClone();
      if (frameTime - detachedAt > 3000) abortSwitch();
      else if (!userInteracted) revealIncoming(undefined, frameTime - detachedAt);
      return;
    }

    if (landedAt === undefined) {
      landedAt = frameTime;
      startExits();
      startIncomingGreetingAndCard(nextRoot);
    }

    if (greetingMutated()) finishGreeting();
    if (!userInteracted || pendingFrameBatch) revealIncoming(nextRoot, frameTime - landedAt);
    syncCardMorph?.();
    activeModelGlide?.track();
    if (frameTime - landedAt > 200) dropModelClone();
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
    composerAnims.forEach((a) => a.finish());
  };

  const onPointerOrWheel = (event) => {
    userInteracted = true;
    const card = findCard();
    if (card && event.composedPath().includes(card)) onUserEdit(event);
  };

  const sidebarObserver = typeof MutationObserver === 'function'
    ? new MutationObserver(() => { if (pendingFrameBatch) revealSidebar(); })
    : null;
  const sidebarHost = typeof document.querySelector === 'function' ? document.querySelector(SIDEBAR_HOST_SELECTOR) : null;
  if (sidebarObserver && sidebarHost && typeof sidebarObserver.observe === 'function') {
    try {
      sidebarObserver.observe(sidebarHost, { childList: true, subtree: true });
    } catch {
      // Ignore synthetic test DOMs that cannot be observed.
    }
  }

  const abortController = new AbortController();
  const stopLoop = () => {
    cancelAnimationFrame(rafId);
    abortController.abort();
    sidebarObserver?.disconnect?.();
    flushFrameBatch();
    retainedDockState = undefined;
    activeCancel = undefined;
  };
  const abortSwitch = () => {
    stopLoop();
    if (snap.name) removeFromOverlay(snap.name);
    if (detachedAt === undefined) {
      [...snap.transcriptOverlays, ...snap.sidePaneOverlays, ...snap.headerOverlays].forEach(({ node }) => removeFromOverlay(node));
    } else {
      startExits();
    }
  };

  activeCancel?.();
  activeCancel = abortSwitch;

  const listenerOpts = { capture: true, passive: true, signal: abortController.signal };
  ['keydown', 'beforeinput', 'paste'].forEach((type) => window.addEventListener(type, onUserEdit, listenerOpts));
  ['pointerdown', 'wheel'].forEach((type) => window.addEventListener(type, onPointerOrWheel, listenerOpts));
  rafId = requestAnimationFrame(onFrame);
}

/**
 * Start a smooth Session -> Home surface switch animation (e.g. Code conversation -> Chat/Cowork home,
 * or Chat/Cowork conversation -> Code Quiet Start).
 * Must be called synchronously right before React commits the surface switch so the outgoing session DOM
 * is still mounted and measurable.
 */
export function startSessionToHomeSwitch(fromKind, toKind) {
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
    anchorRect = null;
    if (isReducedMotion()) {
      cancelHomeSwitch();
      return;
    }
    runSessionToHomeSwitch(fromKind, toKind);
  } catch {
    cancelHomeSwitch();
  }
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
