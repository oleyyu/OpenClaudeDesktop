// Windows: the native minimize / maximize / close buttons lie over the window's top-right corner
// (electron/window-chrome.cjs windowsTitleBarOverlay). The layout is the macOS one, where controls reach that corner, so
// the one header that is under the buttons ends before them: it gets data-win-caption (style.css). Which header that is
// changes with the tile layout: the session titlebar, or a side pane's header or tab strip once a pane is to its right.
export const CAPTION_HEIGHT = 44;
export const CAPTION_HEADERS = ".epitaxy-titlebar, .workspace-toolbar.st-toolbar, .source-pane-header, .sut-bar, .ssc-header";
// A side pane can be an inset card, 8px from the window's edge.
const EDGE = 24;

/** Whether a header's box reaches under the caption buttons. */
export function underCaption(box, windowWidth) {
  return box.width > 0 && box.height > 0 && box.top < CAPTION_HEIGHT && box.bottom > 0 && box.right >= windowWidth - EDGE;
}

/** The caption buttons' height over a header: down to its bottom edge, so they never cover what is below it. */
export function captionHeightOver(box) {
  return Math.min(CAPTION_HEIGHT, Math.round(box.bottom));
}

/** Keeps data-win-caption on the headers under the caption buttons and reports the height the buttons may take there
 * (CSS px; 44 over a session titlebar, 32 over a side pane's header); returns the stop function. */
export function watchWinCaption({ view = globalThis.window, onHeight } = {}) {
  const document = view?.document;
  if (!document || typeof view.MutationObserver !== "function") return () => {};
  let queued = false, reported = "";
  const mark = () => {
    queued = false;
    const width = document.documentElement.clientWidth;
    let height = 0;
    for (const header of document.querySelectorAll(CAPTION_HEADERS)) {
      const box = header.getBoundingClientRect(), under = underCaption(box, width);
      if (under !== header.hasAttribute("data-win-caption")) header.toggleAttribute("data-win-caption", under);
      if (under) height = Math.max(height, captionHeightOver(box));
    }
    // A zoom change keeps the CSS height but not the native one: it is reported again.
    const report = `${height}@${view.devicePixelRatio}`;
    if (height && report !== reported) { reported = report; onHeight?.(height); }
  };
  const schedule = () => { if (!queued) { queued = true; view.requestAnimationFrame(mark); } };
  const observer = new view.MutationObserver(schedule);
  const start = () => {
    observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["style", "class", "data-tile-layout", "data-has-pane"] });
    schedule();
  };
  view.addEventListener("resize", schedule);
  if (document.body) start(); else document.addEventListener("DOMContentLoaded", start, { once: true });
  return () => { observer.disconnect(); view.removeEventListener("resize", schedule); document.removeEventListener("DOMContentLoaded", start); };
}
