// Ported from Claude Desktop 6.28899.6 (library lane, claude-6.28899.6-1to1-20261130 library-04): two small row-menu
// helpers the 6.28899.6 project card menu uses and the 4.16336.0 cds-core graph this host links (cds-core stays
// 4.16336.0, foundation-handoff.json cdsCore) does not publish. Port with citation; not a generated slice.
import React, { useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import { flushSync } from 'react-dom';

// 6.28899.6 shared-73-DfCPGdCT.js#Qg (exported Df): run a callback once the next frame has painted, or earlier on the next
// non-click input event (`endsOn`), with a 1 s backstop. The 6 scheduler also waits out a held key press; this port keeps
// the frame / input / backstop branches (the menu item has already handled the press when it calls us).
const INPUT_EVENTS = ['pointerdown', 'keydown', 'wheel', 'touchstart'];
function afterPaint(run, { backstopMs = 1000, endsOn = event => event.type !== 'click' } = {}) {
  const win = typeof window === 'undefined' ? null : window;
  let done = false, frame = 0, timer = 0;
  const finish = () => {
    if (done) return; done = true;
    if (frame) win?.cancelAnimationFrame(frame);
    clearTimeout(timer);
    for (const type of INPUT_EVENTS) win?.removeEventListener(type, onInput, true);
    run();
  };
  const onInput = event => { if (endsOn(event)) finish(); };
  for (const type of INPUT_EVENTS) win?.addEventListener(type, onInput, { capture: true, passive: true });
  timer = setTimeout(finish, backstopMs);
  if (win?.requestAnimationFrame) frame = win.requestAnimationFrame(() => { frame = 0; setTimeout(finish, 0); });
  return { cancel: () => { if (done) return; done = true; if (frame) win?.cancelAnimationFrame(frame); clearTimeout(timer); for (const type of INPUT_EVENTS) win?.removeEventListener(type, onInput, true); } };
}

// 6.28899.6 shared-8-DsNRSgHE.js#kC / #AC: a keyboard-invoked item (a key event, or a click with detail 0) swallows the
// Enter / Space keydown that would land on an alertdialog button within the next 100 ms (the press that chose the item
// must not also confirm the dialog it opens).
const keyboardInvoked = event => !!event && (event.type.startsWith('key') || (event.type === 'click' && event.detail === 0));
function guardDialogKeys(win) {
  const until = win.performance.now() + 100;
  const onKey = event => {
    if (event.timeStamp >= until) win.removeEventListener('keydown', onKey, true);
    else if ((event.key === 'Enter' || event.key === ' ') && event.target?.matches?.('[role="alertdialog"] button')) { event.preventDefault(); event.stopImmediatePropagation(); }
  };
  win.addEventListener('keydown', onKey, true);
}

// 6.28899.6 shared-140-Bovgbp0D.js#xf (exported Ls), over shared-8#jC: a menu item's action is deferred until the menu
// has closed (cc9b58b8b#Qe `k = () => _(() => y(!0))`, replacing 4.16336.0's `setTimeout(…, 100)`); a newer request
// cancels the pending one, and unmounting cancels it.
export function useAfterMenuClose() {
  const pending = useRef(null);
  useEffect(() => () => pending.current?.cancel(), []);
  return useCallback(action => {
    pending.current?.cancel();
    const press = typeof window === 'undefined' ? undefined : window.event;
    pending.current = afterPaint(() => {
      pending.current = null;
      flushSync(action);
      if (keyboardInvoked(press)) guardDialogKeys(press.view ?? window);
    }, { endsOn: event => event.type !== 'click' });
  }, []);
}

// 6.28899.6 shared-frame-DeSSgTpM.js#Vb (exported Co): once focus has been moved for the user, an Enter press still held
// from the action that removed the row (a repeat, or an unmodified press stamped within 500 ms; uc's event-time
// correction) is swallowed so it does not also activate the newly focused trigger; any other non-modifier key ends it.
const MODIFIER_KEYS = new Set(['Shift', 'Control', 'Alt', 'Meta']);
function pressTime(event) {
  const age = (event.view?.performance.now() ?? 0) - event.timeStamp;
  return performance.now() - (event.isTrusted && event.timeStamp > 0 && age > 0 && age <= 3000 ? age : 0);
}
export function swallowHeldEnter(doc) {
  let until = performance.now() + 500;
  const onKey = event => {
    const plain = !(event.shiftKey || event.metaKey || event.ctrlKey || event.altKey);
    if (event.key === 'Enter' && (event.repeat || (plain && pressTime(event) < until))) {
      event.preventDefault(); event.stopPropagation();
      if (event.repeat) until = performance.now() + 500;
    } else if (!event.repeat && !MODIFIER_KEYS.has(event.key)) stop();
  };
  const stop = () => doc.removeEventListener('keydown', onKey, true);
  doc.addEventListener('keydown', onKey, true);
  return stop;
}

// 6.28899.6 c81b81a95-DPMuLUkJ.js#a: when a row's menu (or the dialog it opened) is removed while it held focus, focus
// moves to the next [data-row-menu-focus-rescue] trigger in the same table / list (then the previous ones, then the tab
// panel's label) instead of falling to <body>; after a successful move it calls shared-frame Co (`n(t)`, swallowHeldEnter
// above). The effect is vendor `_o` = useLayoutEffect, so its cleanup runs before the deleted node leaves the DOM.
let lastFocused;
function useRowMenuFocusRescue(ref, pageConfirms = false) {
  const focused = useRef(null);
  const onFocus = useCallback(event => { focused.current = event.target; lastFocused = new WeakRef(event.target); }, []);
  useLayoutEffect(() => {
    const node = ref.current;
    return () => {
      const doc = node?.ownerDocument, active = doc?.activeElement ?? null, last = focused.current;
      const held = active === doc?.body ? last?.isConnected === true && last === lastFocused?.deref() && !node?.contains(last) : active !== null && (node?.contains(active) || active === last);
      const dialog = pageConfirms && !held && last === lastFocused?.deref() ? active?.closest('[role="alertdialog"]') : null;
      if (!node || !doc || !(held || dialog)) return;
      const scope = node.closest('main') ?? doc;
      const all = () => [...scope.querySelectorAll('[data-row-menu-focus-rescue]')];
      const list = all(), at = list.indexOf(node);
      if (at < 0) return;
      const order = [...list.slice(at + 1), ...list.slice(0, at).reverse()];
      const row = node.closest('tr, li'), table = node.closest('table');
      const pick = same => order.filter(entry => (entry.closest('table') === table) === same).map(entry => entry.querySelector('button'));
      const sameTable = pick(true), elsewhere = pick(false);
      const panel = node.closest('[role="tabpanel"]'), body = row?.parentElement?.parentElement;
      const rescue = () => {
        if (doc.activeElement !== doc.body || row?.isConnected) return;
        const labelId = panel?.getAttribute('aria-labelledby'), label = labelId ? doc.getElementById(labelId) : null;
        const again = dialog && body?.isConnected ? all() : [];
        const replacement = (again[at] ?? again.at(-1))?.querySelector('button');
        for (const target of [replacement, ...sameTable, ...elsewhere, label]) {
          if (!target?.isConnected) continue;
          target.focus({ preventScroll: true });
          if (doc.activeElement === target) { if (pageConfirms) target.scrollIntoView?.({ block: 'nearest' }); swallowHeldEnter(doc); return; }
        }
      };
      if (!dialog) { queueMicrotask(rescue); return; }
      const watcher = new (doc.defaultView?.MutationObserver ?? MutationObserver)(() => { if (!dialog.isConnected) { watcher.disconnect(); rescue(); } });
      watcher.observe(doc.body, { childList: true, subtree: true });
    };
  }, [ref, pageConfirms]);
  return onFocus;
}

// 6.28899.6 c2621af0f-BXmfl8ZE.js#r (imported by cc9b58b8b as Ie): the card overlay's menu inside
// `<span data-row-menu-focus-rescue class="contents">`.
export function RowMenuFocusRescue({ children, pageConfirms }) {
  const ref = useRef(null);
  const onFocus = useRowMenuFocusRescue(ref, pageConfirms);
  return <span ref={ref} data-row-menu-focus-rescue="" className="contents" onFocus={onFocus}>{children}</span>;
}
