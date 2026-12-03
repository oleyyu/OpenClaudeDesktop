// claude-6.28899.6-1to1-20261130 chat-03 (r2-fix, FIDELITY POLICY 3, ported with citation): 6.28899.6 c1464ba5e-BsWfXAnf.js
// `t` (imported by c15d0fe8c kT as Sm, called first in the "Turn on web search" click handler). The button goes away once
// web search is on, so a quick second press (a double click, or a press within 400 ms and 24 px of the first) would land on
// whatever now sits under the pointer; for that follow-up the guard stops the event (and prevents the default of its
// mousedown / click), until the first plain click lets it go. Read statically, never run.
import { hostGrowthBookFlag } from './host-growthbook.mjs';

// shared-1-uKWXuHc9.js#yO (rh): a keyboard-made click (no detail, no pointer type).
const keyboardClick = (event) => event.detail === 0 && !('pointerType' in event && event.pointerType);
// shared-1-uKWXuHc9.js#bO (nh): a synthetic mouse click (no source capabilities) while __gb__1951358650 is on.
const syntheticMouseClick = (event) => event.type === 'click' && event.button === 0 && event.buttons === 1 && 'pointerType' in event
  && event.pointerType === 'mouse' && 'sourceCapabilities' in event && !event.sourceCapabilities && hostGrowthBookFlag('__gb__1951358650') === true;
const GUARDED = ['pointerdown', 'mousedown', 'click']; // c1464ba5e n

// c1464ba5e r: (the activating event, its document)
export function guardClickThrough(first, doc) {
  const startedAt = performance.now();
  let holding = false;
  const guard = (event) => {
    const isClick = event.type === 'click', isPointerDown = event.type === 'pointerdown',
      soon = performance.now() - startedAt < 400,
      near = Math.hypot(event.clientX - first.clientX, event.clientY - first.clientY) <= 24,
      swallow = !keyboardClick(event) && !syntheticMouseClick(event) && ((!isPointerDown && holding) || (near && (event.detail > 1 || soon)));
    holding = !isClick && (swallow || (!isPointerDown && holding));
    swallow ? (event.stopPropagation(), isPointerDown || event.preventDefault())
      : isClick && GUARDED.forEach((type) => doc.removeEventListener(type, guard, true));
  };
  GUARDED.forEach((type) => doc.addEventListener(type, guard, true));
}
