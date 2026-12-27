// chat-conversation r4-02: the holder ca2ef848d uL draws on the composer dock's top edge for a Chat conversation
// (Yle → lL → uL with `bottomFade: !1`; uL reads the page's scroller context, hL / Vf, so it is not a slice — the host's
// scroll controller answers `visible` / `showFade`, and the class strings below are uL's, verbatim):
//   f("div", { ref: O, className: "relative h-0", children: [I, R] })
//   I = f("div", { "aria-hidden": "true", "data-testid": "transcript-bottom-fade", className: l(k, "absolute
//         -bottom-[var(--hub-disclaimer-band-h,0px)] h-12", "-translate-y-[var(--composer-banners-h,0px)]",
//         "left-[calc(-1*var(--bleed-start,0px))] right-[calc(-1*var(--bleed-end,0px))]", "transition-[opacity,visibility]
//         duration-150 ease-out motion-reduce:transition-none", A), children: [M, P, F] })
//       k = bottomFade ? "page-fade-b" : "pointer-events-none" (Chat: off); A = showBottomFade ? "visible opacity-100" :
//       "invisible opacity-0" (shared-31 lT: not following and the content's end more than 8px below the fold);
//       M / P = transcript-bottom-backing-start / -end (dL + the bleed widths); F (bottomFade off) = transcript-bottom-gap
//   R = u(JO, { visible, onClick: D, isStreaming, workingMark, placementClassName: "bottom-5 -translate-y-[var(--composer-banners-h,0px)]" })
//   D = (e) => { …scrollToBottom(); e.detail === 0 && (active === e.currentTarget || active === body) && onKeyboardJump?.(doc) }
//       (Yle's onKeyboardJump focuses the composer input).
//   fL: once the fade shows, the holder carries --bleed-start / --bleed-end / --dock-rest-h (its offsets inside the
//       scroller and its offset parent), kept by a ResizeObserver.
// Here the transcript frame's bottom edge is the dock's top edge (the composer sits below the frame, not over it).
import React, { useEffect, useLayoutEffect, useRef } from "react";
import { ChatJumpToLatest } from "./generated/chat-messages-v4/index.mjs";

const BACKING = "pointer-events-auto absolute top-full h-[calc(var(--dock-rest-h,0px)-var(--hub-disclaimer-band-h,0px)+var(--composer-banners-h,0px))] bg-page";
const FADE = "pointer-events-none absolute -bottom-[var(--hub-disclaimer-band-h,0px)] h-12 -translate-y-[var(--composer-banners-h,0px)] left-[calc(-1*var(--bleed-start,0px))] right-[calc(-1*var(--bleed-end,0px))] transition-[opacity,visibility] duration-150 ease-out motion-reduce:transition-none";
export const CHAT_JUMP_PLACEMENT = "bottom-5 -translate-y-[var(--composer-banners-h,0px)]";
const COMPOSER_INPUT = '[data-cds="ChatComposer"] [contenteditable="true"], [data-cds="ChatComposer"] textarea';

// fL.
function useDockBleed(holder, getScrollElement, shown) {
  const observer = useRef(null);
  useLayoutEffect(() => {
    if (!shown || observer.current) return;
    const node = holder.current, parent = node?.offsetParent, scroller = getScrollElement?.();
    if (!node || !parent || !scroller) return;
    const measure = () => {
      const rect = node.getBoundingClientRect(), start = scroller.getBoundingClientRect().left + scroller.clientLeft, end = start + scroller.clientWidth;
      node.style.setProperty("--bleed-start", `${Math.max(0, rect.left - start)}px`);
      node.style.setProperty("--bleed-end", `${Math.max(0, end - rect.right)}px`);
      node.style.setProperty("--dock-rest-h", `${parent.clientHeight - node.offsetTop}px`);
    };
    measure();
    const Observer = node.ownerDocument.defaultView?.ResizeObserver;
    if (!Observer) return;
    const watch = new Observer(measure);
    watch.observe(node); watch.observe(parent); watch.observe(scroller);
    observer.current = watch;
  }, [holder, getScrollElement, shown]);
  useEffect(() => () => { observer.current?.disconnect(); observer.current = null; }, []);
}

/** The conversation's composer input, for a keyboard-activated jump (Yle's focusInput). */
function focusComposerNear(node) {
  const scope = node.closest(".source-chat-tile-content") ?? node.closest("main") ?? node.ownerDocument;
  (scope.querySelector(COMPOSER_INPUT) ?? node.ownerDocument.querySelector(COMPOSER_INPUT))?.focus();
}

// web-live-482626c0a9 shared-165-B2Z6DbOO.js#rv + shared-frame-CnPzUlNh.js#ld (Nh(300)):
// scroll threshold read from the holder's computed scrollMarginBottom.
const JUMP_HOLDER_STYLE = { scrollMarginBottom: "max(200px, calc(18.75rem * var(--cds-rem-scale, 1)) - 100px)" };

export function SourceChatJumpHolder({ visible = false, showFade = false, isStreaming = false, onJump, getScrollElement = null, onWheel = null }) {
  const holder = useRef(null);
  useDockBleed(holder, getScrollElement, showFade);
  const onClick = (event) => {
    onJump?.();
    const button = event.currentTarget, active = button.ownerDocument.activeElement;
    if (event.detail === 0 && (active === button || active === button.ownerDocument.body)) focusComposerNear(button);
  };
  return <div ref={holder} className="relative h-0" style={JUMP_HOLDER_STYLE} data-transcript-jump-wrap="" onWheel={onWheel ?? undefined}>
    <div aria-hidden="true" data-testid="transcript-bottom-fade" className={`${FADE} ${showFade ? "visible opacity-100" : "invisible opacity-0"}`}>
      <div data-testid="transcript-bottom-backing-start" className={`${BACKING} left-0 w-[var(--bleed-start,0px)]`} />
      <div data-testid="transcript-bottom-backing-end" className={`${BACKING} right-0 w-[var(--bleed-end,0px)]`} />
      {/* web-live-482626c0a9 shared-41-BZlYP5ZC.js#_t: gap height is var(--cds-ring-outer,0px) without the +1px offset. */}
      <div data-testid="transcript-bottom-gap" className="absolute inset-x-0 bottom-0 h-[var(--cds-ring-outer,0px)] bg-page" />
    </div>
    <ChatJumpToLatest visible={!!visible} onClick={onClick} isStreaming={!!isStreaming} placementClassName={CHAT_JUMP_PLACEMENT} />
  </div>;
}
