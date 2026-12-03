// Host adapters for the isolated 4.16336.0 Code Routines graph (src/generated/code-routines-v4, region batch 3 of the
// 4.16336.0 migration; scripts/extract-code-routines.mjs contract 4.16336.0, manifest adapterModule). Every 3.6556.2
// answer is the same export of src/source-code-routines-adapters.jsx (re-exported below, same names, each feature-checked
// by the extractor against its 4.16336.0 original); this module only adds the three answers new in 4.16336.0.
// Nothing imports this module until the cutover (region-plan productionSwitchNotBeforeBatch 11).
//
// It is separate from the 3.6556.2 adapter module because useSidebarSectionsStore comes from
// src/source-sidebar-sections-adapters.jsx, which imports generated/sidebar-routines, which imports the 3.6556.2
// generated/code-routines: re-exported from src/source-code-routines-adapters.jsx it would close an import cycle.
import React, { Component, forwardRef, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { RoutinesSharedHost } from './source-routines-shared-adapters.jsx';
import {
  asElementNode,
  cdsClassNames,
  clsx,
  getResizeObserverClass,
  ownerWindow,
  useCdsIsoLayoutEffect,
  useCdsLayerAwareZIndex,
  useCdsPrefersReducedMotion,
  useFizzyLakePart,
} from './cds-core.mjs';
import { me as CdsPageHeader } from './generated/cds-core/page-header.mjs';

export * from './source-code-routines-adapters.jsx';

// ---- shared-92 Y (exported qg): the persisted sidebar store ----
// Read by the page's new Show in sidebar toggle (shared-20 Mj -> jj -> shared-39 _m / gm: `[X(vm), gm]`, the Routines
// section's shown flag and its setSectionView writer; 3.6556.2 shared-11 sf). The host answers that store's sections slice
// with one zustand store, the one sidebar-routines' Show › Routines toggle already writes (3.6556.2 shared-52 q). D1: one
// instance, so the page's toggle and the sidebar menu show the same Routines section.
export { useSidebarSectionsStore } from './source-sidebar-sections-adapters.jsx';

// ---- shared-25 dd / shared-183 pj: the ?create-routine=true intent (cbd6c85c8 zu) ----
// zu: `n = dd("create-routine") === "true"`; once the page can create, `pj("create-routine") && openCreate()`. The host
// has no TanStack router: the page's location is the notional one RoutinesSharedHost provides (pathname, search,
// navigate), as useSearchParams / useRouter read it. pj is a plain function (called from zu's effect), so it acts on the
// host location the last dd reader rendered under.
let searchHost = null;
export function useRouterSearchParam(name) {
  const host = useContext(RoutinesSharedHost);
  searchHost = host;
  const search = host.search ?? '';
  return useMemo(() => new URLSearchParams(search).get(name) ?? undefined, [search, name]);
}
// pj(...names): drops the names from the location (replace navigation, no history entry); true when one was present.
// The original also drops them from history.state's router search; the host keeps none there.
export function removeSearchParams(...names) {
  const host = searchHost;
  if (!host) return false;
  const params = new URLSearchParams(host.search ?? '');
  let changed = false;
  for (const name of names) if (params.has(name)) { params.delete(name); changed = true; }
  if (changed) {
    const query = params.toString();
    host.navigate(`${host.pathname ?? ''}${query ? `?${query}` : ''}`, { replace: true });
  }
  return changed;
}

// ── library-06 (6.28899.6 cd75b47e6-CkRhdr3A.js#k, #ne, #ae, #ce, #A, #j) ────────────────────────────────────────────
// Reproduces 6.28899.6's GalleryPageLayout Page container (unpinned header, bg-ground, stuck-mark / level-mark with
// --cds-page-header-start-clearance, unpinned focus scroll-mt, contentVisibility hidden layout cache, and listing
// scroll restoration) over cds-core's 4.16336.0 PageHeader + hooks so cds-core stays untouched.
const PAGE_CONTAINER = 'mx-auto w-full px-md md:px-8';
const PAGE_WIDTH = { content: 'max-w-5xl', wide: 'max-w-[84rem]' };
const PAGE_HEADER_GAP = { none: 'pb-0', sm: 'pb-2', lg: 'pb-6' };
const PAGE_BODY_GAP = { none: 'pt-2', sm: 'pt-2', lg: 'pt-1' };
const SLIDING_BANDS = ['tall', 'tall-frame'];
const TABS_ROW_SELECTOR = '[data-cds-part="tabs-row"]';
const SLIDE_PROPS = [
  '--cds-page-header-title-opacity',
  '--cds-page-header-tabs-shift-start',
  '--cds-page-header-tabs-shift-end',
  '--cds-page-header-tabs-pull',
  '--cds-page-header-tabs-travel',
];
const SLIDE_ATTRS = ['data-cds-title-leaves', 'data-cds-tabs-arrive', 'data-cds-row-level'];
const TEXT_ENTRY_SELECTOR =
  'input:not([type=button],[type=checkbox],[type=radio],[type=range],[type=submit],[type=reset],[type=color],[type=file],[type=image],[type=hidden],[readonly]), textarea:not([readonly]), [contenteditable=""], [contenteditable="true"], [contenteditable="plaintext-only"]';
const pageLayoutCache6 = new Map();
const HIDDEN_CONTENT_STYLE = { contentVisibility: 'hidden', containIntrinsicHeight: '100000px' };
const noopSubscribe = () => () => undefined;
const returnTrue = () => true;
const returnFalse = () => false;

function findOverflowAncestor(el, win) {
  const doc = el.ownerDocument;
  for (let cur = el.parentElement; cur !== null && cur !== doc.body && cur !== doc.documentElement; cur = cur.parentElement) {
    if (/auto|scroll|hidden|overlay/.test(win.getComputedStyle(cur).overflowY)) return cur;
  }
  return null;
}

function findScrollParent(el) {
  const win = ownerWindow(el);
  if (!win) return null;
  for (let cur = el?.parentElement; cur; cur = cur.parentElement) {
    const { overflowY } = win.getComputedStyle(cur);
    if (overflowY === 'auto' || overflowY === 'scroll') return cur;
  }
  return null;
}

function isTextEntry6(el) {
  if (el == null || typeof el.matches !== 'function') return false;
  return el.matches(TEXT_ENTRY_SELECTOR);
}

function measureHeader6(el, levelMarkEl, { slides, slidesBelowMd, contentGap }) {
  const h = el.offsetHeight;
  const tabsRow = slides ? el.querySelector(TABS_ROW_SELECTOR) : null;
  const win = tabsRow ? ownerWindow(el) : undefined;
  const markWidth = levelMarkEl?.offsetWidth ?? 0;
  const clearance = markWidth > 0 && markWidth * 2 < el.offsetWidth ? markWidth : 0;
  const tabsRect =
    (slidesBelowMd && clearance > 0) ||
    (typeof win?.matchMedia === 'function' && win.matchMedia('(min-width: 48rem)').matches)
      ? tabsRow?.getBoundingClientRect()
      : undefined;
  const headerRect = tabsRect ? el.querySelector('[data-cds=PageHeader]')?.getBoundingClientRect() : undefined;
  const shift = headerRect
    ? Math.max(
        0,
        clearance -
          (win?.getComputedStyle(el).direction === 'rtl'
            ? el.ownerDocument.documentElement.clientWidth - headerRect.right
            : headerRect.left),
      )
    : 0;
  const slide =
    tabsRect && tabsRect.width > 0
      ? Math.max(
          0,
          Math.min(
            tabsRect.top,
            el.querySelector('[data-cds-part="controls"]')?.getBoundingClientRect().top ?? tabsRect.top,
          ) -
            el.getBoundingClientRect().top -
            8,
        )
      : 0;
  const wasSliding = el.style.top !== '';
  return {
    pinnedPx: h > 0 ? h + (contentGap === 'lg' && wasSliding !== (slide > 0) ? (wasSliding ? 16 : -16) : 0) - slide : undefined,
    slide,
    shift,
    rowHeight: tabsRect?.height ?? 0,
    tabsAreBare: !!tabsRow?.querySelector(':scope > [data-cds=Tabs]:not([data-orientation=vertical])'),
  };
}

function scrollOffsetPx6(pinnedPx, panels) {
  return `${pinnedPx + (panels ? 16 : 48)}px`;
}

function HeaderSlideEffect6({ blockRef, travel, shift, tabsAreBare, titleGone, rowIsLevel, isStuck }) {
  const reducedMotion = useCdsPrefersReducedMotion();
  useCdsIsoLayoutEffect(() => {
    const el = blockRef.current;
    const win = el ? ownerWindow(el) : undefined;
    if (!el || !win) return;
    const scrollTimeline = !reducedMotion && !!win.CSS?.supports?.('animation-timeline: scroll()');
    const arrive = scrollTimeline && tabsAreBare;
    const activeArrive = arrive && !isStuck;
    el.toggleAttribute('data-cds-title-leaves', scrollTimeline);
    el.toggleAttribute('data-cds-tabs-arrive', activeArrive);
    el.toggleAttribute('data-cds-row-level', scrollTimeline && rowIsLevel);
    const shifted = arrive || rowIsLevel;
    const props = {
      '--cds-page-header-title-opacity': scrollTimeline ? undefined : titleGone ? '0' : '1',
      '--cds-page-header-tabs-shift-start': `${shifted ? shift : 0}px`,
      '--cds-page-header-tabs-shift-end': `${shifted ? 0 : shift}px`,
      '--cds-page-header-tabs-pull': activeArrive
        ? `${win.getComputedStyle(el).direction === 'rtl' ? shift : -shift}px`
        : undefined,
      '--cds-page-header-tabs-travel': activeArrive ? `${travel}px` : undefined,
    };
    for (const key of SLIDE_PROPS) {
      const val = props[key];
      if (val === undefined) el.style.removeProperty(key);
      else el.style.setProperty(key, val);
    }
  }, [blockRef, reducedMotion, travel, shift, tabsAreBare, titleGone, rowIsLevel, isStuck]);
  useCdsIsoLayoutEffect(() => {
    const el = blockRef.current;
    return () => {
      for (const attr of SLIDE_ATTRS) el?.removeAttribute(attr);
      for (const key of SLIDE_PROPS) el?.style.removeProperty(key);
    };
  }, [blockRef]);
  return null;
}

function HoldRelease6({ release, setHeld }) {
  useCdsIsoLayoutEffect(release, [release]);
  useEffect(() => setHeld(false), [setHeld]);
  return null;
}

export const GalleryPage6 = forwardRef(function GalleryPage6(props, ref) {
  const {
    children,
    width = 'content',
    contentGap = 'sm',
    banner,
    topSentinelRef,
    header,
    translucentHeader = false,
    className,
    ...rest
  } = props;
  const hasPinnedHeader = header === undefined;
  const panels = useFizzyLakePart('panels');
  const headerZ = useCdsLayerAwareZIndex(20);
  const blockRef = useRef(null);
  const ownSentinelRef = useRef(null);
  const sentinelRef = topSentinelRef ?? ownSentinelRef;
  const stuckMarkRef = useRef(null);
  const levelMarkRef = useRef(null);
  const [isStuck, setIsStuck] = useState(false);
  const [rowIsLevel, setRowIsLevel] = useState(false);
  const [titleGone, setTitleGone] = useState(false);

  useEffect(() => {
    const target = (panels ? stuckMarkRef : sentinelRef).current;
    if (!target || typeof IntersectionObserver === 'undefined') return;
    const levelEl = levelMarkRef.current;
    const topEl = panels ? sentinelRef.current : null;
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (entry.target === levelEl) setRowIsLevel(!entry.isIntersecting);
        else if (entry.target === topEl) setTitleGone(!entry.isIntersecting);
        else setIsStuck(!entry.isIntersecting);
      }
    });
    observer.observe(target);
    for (const extra of [levelEl, topEl]) if (extra) observer.observe(extra);
    return () => observer.disconnect();
  }, [sentinelRef, panels]);

  const cacheKey = `${panels}|${rest.band ?? 'tall'}|${width}|${contentGap}|${!!rest.subtitle}|${!!rest.tabs}`;
  const isClient = useSyncExternalStore(noopSubscribe, returnTrue, returnFalse);
  const [initialCached] = useState(() => (isClient ? pageLayoutCache6.get(cacheKey) : undefined));
  const [pinnedPx, setPinnedPx] = useState(initialCached?.pinnedPx);
  const [tooTall, setTooTall] = useState(initialCached?.tooTall ?? false);
  const prevTooTallRef = useRef(undefined);
  const prevViewportRef = useRef({ scrollerHeight: 0, scrollerWidth: 0 });
  const pinned = hasPinnedHeader && !tooTall;
  const translucent = translucentHeader && panels && pinned;
  const slides = panels && SLIDING_BANDS.includes(rest.band ?? 'tall');
  const slidesBelowMd = slides && rest.band === 'tall-frame';
  const [rawSlide, setRawSlide] = useState(initialCached?.slide ?? 0);
  const slide = pinned ? rawSlide : 0;
  const [shift, setShift] = useState(initialCached?.shift ?? 0);
  const [rowHeight, setRowHeight] = useState(initialCached?.rowHeight ?? 0);
  const [tabsAreBare, setTabsAreBare] = useState(initialCached?.tabsAreBare ?? false);

  useEffect(() => {
    const el = blockRef.current;
    if (!el || !hasPinnedHeader || typeof ResizeObserver === 'undefined') return;
    let observedTabs = null;
    prevViewportRef.current = { scrollerHeight: 0, scrollerWidth: 0 };
    const win = ownerWindow(el);
    const scroller = win ? findOverflowAncestor(el, win) : null;
    const measure = activeOverride => {
      const tabsRow = slides ? el.querySelector(TABS_ROW_SELECTOR) : null;
      if (tabsRow && tabsRow !== observedTabs) {
        ro.observe(tabsRow);
        observedTabs = tabsRow;
        if (levelMarkRef.current) ro.observe(levelMarkRef.current);
      }
      const m = measureHeader6(el, levelMarkRef.current, { slides, slidesBelowMd, contentGap });
      setShift(m.shift);
      setRowHeight(m.rowHeight);
      setTabsAreBare(m.tabsAreBare);
      setRawSlide(m.slide);
      const px = m.pinnedPx;
      const vh = scroller?.clientHeight ?? el.ownerDocument.documentElement.clientHeight;
      const vw = scroller?.offsetWidth ?? win?.innerWidth ?? 0;
      const active = activeOverride === undefined ? el.ownerDocument.activeElement : activeOverride;
      const prev = prevTooTallRef.current;
      const vp = prevViewportRef.current;
      const sameVp = vh === vp.scrollerHeight && vw === vp.scrollerWidth;
      const freeze =
        px === undefined ||
        vh <= 0 ||
        (prev !== undefined && el.contains(active) && isTextEntry6(active)) ||
        (prev === true && sameVp);
      const nextTooTall = freeze ? (prev ?? initialCached?.tooTall ?? false) : px / vh > 1 / 3;
      if (!freeze) {
        prevViewportRef.current = activeOverride === undefined ? { scrollerHeight: vh, scrollerWidth: vw } : { scrollerHeight: 0, scrollerWidth: 0 };
      }
      if (vh > 0) prevTooTallRef.current = nextTooTall;
      setTooTall(nextTooTall);
      if (px !== undefined) {
        setPinnedPx(px);
        pageLayoutCache6.set(cacheKey, { ...m, tooTall: nextTooTall });
      }
    };
    const onResize = () => measure();
    const RO = getResizeObserverClass(el) ?? ResizeObserver;
    const ro = new RO(onResize);
    measure();
    ro.observe(el);
    if (scroller) ro.observe(scroller);
    else win?.addEventListener('resize', onResize);
    const onFocusOut = event => {
      const rel = asElementNode(event.relatedTarget);
      if (!el.contains(rel)) measure(rel);
    };
    el.addEventListener('focusout', onFocusOut);
    return () => {
      ro.disconnect();
      win?.removeEventListener('resize', onResize);
      el.removeEventListener('focusout', onFocusOut);
    };
  }, [hasPinnedHeader, slides, slidesBelowMd, contentGap, cacheKey, initialCached]);

  const [held, setHeld] = useState(isClient && hasPinnedHeader && initialCached === undefined);
  const release = useMemo(() => () => {
    const el = blockRef.current;
    const parent = el?.parentElement;
    if (!el || !parent || !hasPinnedHeader) return;
    const px = measureHeader6(el, levelMarkRef.current, { slides, slidesBelowMd, contentGap }).pinnedPx;
    if (px !== undefined) {
      parent.style.setProperty('--cds-page-header-scroll-offset', scrollOffsetPx6(px, panels));
      parent.style.setProperty('--cds-page-header-pinned-height', `${px}px`);
    }
    parent.lastElementChild?.removeAttribute('style');
  }, [contentGap, hasPinnedHeader, panels, slides, slidesBelowMd]);

  const levelHeight = slide > 0 ? Math.max(0, slide + 8 - (rowHeight + 16)) : 0;
  const canSlide = slide > 0 && shift > 0;
  const headerGone = canSlide && titleGone;

  useEffect(() => {
    const el = blockRef.current;
    if (!el || slide <= 0 || !(isStuck || canSlide)) return;
    const onFocusIn = event => {
      if (
        ((el.querySelector(TABS_ROW_SELECTOR)?.compareDocumentPosition(event.target) ?? 0) & Node.DOCUMENT_POSITION_PRECEDING) &&
        event.target.matches(':focus-visible')
      ) {
        sentinelRef.current?.scrollIntoView({ block: 'nearest' });
      }
    };
    el.addEventListener('focusin', onFocusIn);
    return () => el.removeEventListener('focusin', onFocusIn);
  }, [slide, isStuck, canSlide, sentinelRef]);

  const scrollOffset = pinned
    ? pinnedPx === undefined
      ? panels
        ? '8rem'
        : '10rem'
      : scrollOffsetPx6(pinnedPx, panels)
    : header === false
      ? '0px'
      : '16px';
  const pinnedHeight = pinned ? (pinnedPx === undefined ? '7rem' : `${pinnedPx}px`) : '0px';
  const unpinnedAttr = !pinned && header !== false ? '' : undefined;

  return (
    <div
      ref={ref}
      data-cds="Page"
      data-width={width}
      data-header-unpinned={unpinnedAttr}
      className={cdsClassNames('flex w-full flex-col', className)}
      style={{ '--cds-page-header-scroll-offset': scrollOffset, '--cds-page-header-pinned-height': pinnedHeight }}
    >
      <div ref={sentinelRef} className="h-0" />
      {panels ? (
        <div
          ref={stuckMarkRef}
          data-cds-part="stuck-mark"
          className="pointer-events-none shrink-0"
          style={{ height: slide, marginBottom: -slide }}
        />
      ) : null}
      {panels ? (
        <div
          ref={levelMarkRef}
          data-cds-part="level-mark"
          className="pointer-events-none max-w-full shrink-0"
          style={{
            height: levelHeight,
            marginBottom: -levelHeight,
            width: 'max(0px, var(--cds-page-header-start-clearance, 0px))',
          }}
        />
      ) : null}
      {header === false ? null : (
        <div
          ref={blockRef}
          className={cdsClassNames(
            pinned
              ? 'sticky top-0'
              : 'relative [&_:where(a,button,input,select,textarea,summary,[tabindex])]:scroll-mt-[var(--cds-page-header-scroll-offset)]',
            !translucent && 'bg-ground',
          )}
          style={{ zIndex: headerZ, top: slide > 0 ? -slide : undefined }}
        >
          <div className={cdsClassNames(PAGE_CONTAINER, PAGE_WIDTH[width], slide > 0 && contentGap === 'lg' ? 'pb-2' : PAGE_HEADER_GAP[contentGap])}>
            <CdsPageHeader {...rest} />
          </div>
          {translucent ? <div aria-hidden="true" data-cds-part="page-header-ground" /> : null}
          <div
            aria-hidden="true"
            data-cds-part={panels ? 'line' : 'fade'}
            className={clsx(
              panels
                ? 'pointer-events-none absolute inset-x-0 bottom-0 border-b border-[color:var(--cds-border-line,var(--cds-border))] transition-[opacity,visibility] duration-fast'
                : 'page-fade-t absolute inset-x-0 -bottom-8 h-8 transition-[opacity,visibility] duration-fast',
              isStuck && pinned ? 'opacity-100' : 'invisible opacity-0',
            )}
          />
        </div>
      )}
      {canSlide ? (
        <HeaderSlideEffect6
          blockRef={blockRef}
          travel={Math.min(140, Math.max(1, levelHeight))}
          shift={shift}
          tabsAreBare={tabsAreBare}
          titleGone={headerGone}
          rowIsLevel={rowIsLevel}
          isStuck={isStuck}
        />
      ) : null}
      {held ? <HoldRelease6 release={release} setHeld={setHeld} /> : null}
      <div
        className={cdsClassNames(PAGE_CONTAINER, PAGE_WIDTH[width], 'flex grow flex-col', slide > 0 && contentGap === 'lg' ? 'pt-5' : PAGE_BODY_GAP[contentGap])}
        style={held && hasPinnedHeader ? HIDDEN_CONTENT_STYLE : undefined}
      >
        {banner ? <div className="pb-6">{banner}</div> : null}
        {children}
      </div>
    </div>
  );
});

export function scrollListingTop6(el) {
  const scroller = findScrollParent(el);
  if (scroller === null) return;
  const { scrollMarginTop } = ownerWindow(el).getComputedStyle(el);
  const top = scroller.getBoundingClientRect().top + (parseFloat(scrollMarginTop) || 0);
  scroller.scrollTop -= Math.max(0, top - el.getBoundingClientRect().top);
}

export class GalleryListingScroll6 extends Component {
  getSnapshotBeforeUpdate(prevProps) {
    if (prevProps.listing !== this.props.listing) this.props.run();
    return null;
  }
  componentDidUpdate() {}
  render() {
    return null;
  }
}
