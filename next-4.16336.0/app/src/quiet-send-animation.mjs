// Quiet Start first-message send transition (Claude Desktop 2026-12-15 live web frontend:
// v2/assets/v1/shared-902-D0oxskH0.js `nn8`, `inf`, `gV`, `gl`, `tnr`, and shared-140 `tY`).
//
// Phase 1 (`startQuietSendAnimation` = official `nn8`):
//   Immediately upon submitting the first prompt on Code Quiet Start:
//   - Measures the centered composer card rect (`cardRect`) and editor text origin (`textRect`,
//     top clamped to `Math.max(text.top, editor.top)`).
//   - Clones `[data-cds="ChatComposerEditor"]` into a non-interactive overlay appended to the
//     chat panel at the exact pixel coordinates of the editor (preserving scrollTop, font, color,
//     start inset, and card background) so the submitted text stays visibly frozen in place while
//     waiting for the new session view to mount.
//   - Holds the editor's `minHeight` (and hides the live editor behind the clone) and hides
//     `[data-quiet-rows]` for up to 1500ms, while fading `[data-quiet-greeting]` and
//     `[data-quiet-clawd] > *` out (`opacity: 1 -> 0`, `--cds-dur-snap` / `--cds-ease-out`).
//   - Polls each animation frame until `[data-quiet-greeting]` disconnects (session mounted).
//
// Phase 2 (`playQuietSendLanding` = official `inf`):
//   As soon as Quiet Start unmounts and the session transcript mounts:
//   - Cancels Phase 1 hold animations and removes the frozen editor clone.
//   - FLIP-glides the composer dock (`column.parentElement`) smoothly down from its centered home
//     card position to its docked bottom position (`--cds-dur-slow` 450ms, `--cds-ease-snap`).
//   - FLIP-glides the first user message row (`[data-rs-index]` holding `.cds-user-message-body`)
//     up from the exact editor text origin to its rendered message body (`--cds-dur-slow`,
//     `--cds-ease-snap`), suppressing any competing `code-user-bubble-enter` bounce during flight.
//   - Fades secondary session chrome (other transcript rows, trailing/status slots, session rail)
//     in (`opacity: 0 -> 1`, `--cds-dur-snap` / `--cds-ease-out`, delayed by `snapOut.duration`).

const PHASE1_TIMEOUT_MS = 1500;
const FALLBACK_SNAP_OUT = Object.freeze({ duration: 120, easing: 'cubic-bezier(0.165, 0.84, 0.44, 1)' });
const FALLBACK_SLOW_SNAP = Object.freeze({ duration: 450, easing: 'cubic-bezier(0.32, 0.72, 0, 1)' });

const PANEL_SELECTOR = '.source-chat-tile-content, .epitaxy-chat-panel';
const COMPOSER_COLUMN_SELECTOR = '[data-code-composer-column]';
const COMPOSER_CARD_SELECTOR = '[data-cds-part="composer-card"], [data-cds="ChatComposer"] > .sc-card, [data-cds="ChatComposer"] > div';
const COMPOSER_EDITOR_SELECTOR = '[data-cds="ChatComposerEditor"]';
const USER_MESSAGE_BODY_SELECTOR = '.cds-user-message-body';
const CHROME_FADE_SELECTORS = [
  '[data-testid="transcript-trailing-slot"]',
  '[data-testid="transcript-trailing"]',
  '[data-testid="transcript-tail-chrome"]',
  '[data-testid="code-transcript-status"]',
  '[data-epitaxy-rail-column]',
];

export function readCssTiming(style, durVar, easeVar, fallback = FALLBACK_SNAP_OUT) {
  if (!style || typeof style.getPropertyValue !== 'function') return fallback;
  const rawDur = style.getPropertyValue(durVar).trim();
  const duration = Number.parseFloat(rawDur) * (rawDur.endsWith('ms') ? 1 : 1000);
  const easing = style.getPropertyValue(easeVar).trim();
  return duration > 0 && Number.isFinite(duration) && easing ? { duration, easing } : fallback;
}

export function isReducedMotion(win, doc = win?.document) {
  const root = doc?.documentElement;
  if (root?.dataset?.reduceMotion === 'true' || root?.dataset?.localMotion === 'reduce') return true;
  try {
    return !!win?.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
  } catch {
    return false;
  }
}

function isTransparentColor(value) {
  if (!value) return true;
  const normalized = value.trim().toLowerCase();
  return normalized === 'transparent' || normalized === 'rgba(0, 0, 0, 0)' || normalized === '#0000';
}

function resolveOpaqueBackground(el, win) {
  for (let node = el; node && node.nodeType === 1; node = node.parentElement) {
    const bg = win.getComputedStyle(node).backgroundColor;
    if (!isTransparentColor(bg)) return bg;
  }
  return 'transparent';
}

function findQuietPanel(queryRoot) {
  if (!queryRoot) return null;
  if (queryRoot.matches?.(PANEL_SELECTOR) && queryRoot.querySelector?.('[data-quiet-greeting]')) {
    return queryRoot;
  }
  const greeting = queryRoot.querySelector?.('[data-quiet-greeting]');
  return greeting?.closest?.(PANEL_SELECTOR) ?? null;
}

function findComposerColumn(panel) {
  return panel?.querySelector?.(COMPOSER_COLUMN_SELECTOR) ?? panel?.querySelector?.('.composer-zone') ?? null;
}

function findFirstUserRow(panel) {
  if (!panel?.querySelectorAll) return null;
  for (const row of panel.querySelectorAll('[data-rs-index]')) {
    if (row.querySelector?.(USER_MESSAGE_BODY_SELECTOR)) return row;
  }
  return panel.querySelector?.('.source-user-bubble') ?? null;
}

function collectFadeInTargets(panel, userRow) {
  if (!panel?.querySelectorAll) return [];
  const raw = [];
  for (const row of panel.querySelectorAll('[data-rs-index]')) {
    if (row !== userRow) raw.push(row);
  }
  for (const selector of CHROME_FADE_SELECTORS) {
    for (const el of panel.querySelectorAll(selector)) raw.push(el);
  }
  const unique = [];
  const seen = new Set();
  for (const el of raw) {
    if (!el || seen.has(el)) continue;
    if (userRow && (el === userRow || el.contains?.(userRow) || userRow.contains?.(el))) continue;
    seen.add(el);
    unique.push(el);
  }
  // Avoid animating both a container and a descendant inside it (which would double-apply opacity).
  return unique.filter((el) => !unique.some((other) => other !== el && other.contains?.(el)));
}

function cancelCompetingEnterAnimations(userRow) {
  try {
    const anims = userRow?.getAnimations?.({ subtree: true });
    if (!Array.isArray(anims)) return;
    for (const anim of anims) {
      if (anim?.animationName === 'code-user-bubble-enter' || anim?.animationName === 'cds-um-enter') {
        anim.cancel();
      }
    }
  } catch {
    // Ignore environments without Element.getAnimations.
  }
}

function resolveDockTarget(liveColumn, panel, win) {
  if (!liveColumn) return null;
  for (let parent = liveColumn.parentElement; parent && parent !== panel; parent = parent.parentElement) {
    if (win?.getComputedStyle?.(parent)?.display !== 'contents') return parent;
  }
  return liveColumn;
}

function measureUserBodyRect(userRow) {
  const userBodyEl = userRow?.querySelector?.(USER_MESSAGE_BODY_SELECTOR)
    ?? userRow?.querySelector?.('.suc-text, .source-user-text')
    ?? (userRow?.matches?.('.source-user-bubble') ? userRow : null);
  return userBodyEl?.getBoundingClientRect?.() ?? null;
}

export function playQuietSendLanding(panel, column, { cardRect, textRect, slowSnap, snapOut }, win = panel?.ownerDocument?.defaultView) {
  if (!panel) return;
  const liveColumn = column?.isConnected ? column : findComposerColumn(panel);
  const nextCardRect = liveColumn?.querySelector?.(COMPOSER_CARD_SELECTOR)?.getBoundingClientRect?.();
  const userRow = findFirstUserRow(panel);

  if (userRow) {
    userRow.setAttribute('data-quiet-send-flight', '');
    cancelCompetingEnterAnimations(userRow);
  }

  const userBodyRect = measureUserBodyRect(userRow);
  const fadeInTargets = collectFadeInTargets(panel, userRow);

  const slide = (dx, dy) => ({
    transform: [`translate(${dx}px, ${dy}px)`, 'translate(0px, 0px)'],
  });

  if (nextCardRect && liveColumn) {
    const dockTarget = resolveDockTarget(liveColumn, panel, win);
    dockTarget?.animate?.(
      slide(
        cardRect.left + cardRect.width / 2 - nextCardRect.left - nextCardRect.width / 2,
        cardRect.bottom - nextCardRect.bottom,
      ),
      slowSnap,
    );
  }

  // Track the first user message flight across optimistic-pending -> core-echo row handoffs.
  // In OpenClaude, `CodeTranscriptFeed` keys rows by `row.id`; when the core echoes the user
  // message mid-flight (~50-150ms), the pending `[data-rs-index]` row is replaced by a fresh DOM
  // node. Without transferring the in-progress WAAPI animation (at its exact `currentTime`), the
  // bubble teleports to the top and triggers `code-user-bubble-enter`.
  const flightDuration = Number(slowSnap?.duration) || FALLBACK_SLOW_SNAP.duration;
  let activeRow = null;
  let activeFlight = null;
  let flightStartedAt = null;
  let flightKeyframes = null;
  let flightObserver = null;
  let flightDone = false;

  const stopFlightTracking = () => {
    if (flightDone) return;
    flightDone = true;
    flightObserver?.disconnect?.();
    flightObserver = null;
    activeRow?.removeAttribute?.('data-quiet-send-flight');
    activeRow = null;
    activeFlight = null;
  };

  const attachFlight = (row, elapsedMs = 0) => {
    if (flightDone || !row) return false;
    row.setAttribute('data-quiet-send-flight', '');
    cancelCompetingEnterAnimations(row);
    const bodyRect = row === userRow && userBodyRect ? userBodyRect : measureUserBodyRect(row);
    if (!bodyRect && !flightKeyframes) {
      row.removeAttribute('data-quiet-send-flight');
      return false;
    }
    const keyframes = bodyRect
      ? slide(textRect.left - bodyRect.left, textRect.top - bodyRect.top)
      : flightKeyframes;
    flightKeyframes = keyframes;
    const flight = row.animate?.(keyframes, slowSnap);
    if (!flight) {
      row.removeAttribute('data-quiet-send-flight');
      return false;
    }
    if (elapsedMs > 0) {
      try {
        flight.currentTime = Math.min(elapsedMs, flightDuration);
      } catch {
        // Ignore mock animations without writable currentTime.
      }
    }
    activeRow = row;
    activeFlight = flight;
    if (flightStartedAt === null) {
      flightStartedAt = win?.performance?.now?.() ?? Date.now();
    }
    const onEnd = () => {
      // Only finalize when this is still the active flight on a connected row; if the row was
      // disconnected due to a pending->echoed swap, the MutationObserver transfers it instead.
      if (activeFlight !== flight) return;
      if (!row.isConnected) return;
      stopFlightTracking();
    };
    if (flight.addEventListener) {
      flight.addEventListener('finish', onEnd, { once: true });
      flight.addEventListener('cancel', onEnd, { once: true });
    } else {
      stopFlightTracking();
    }
    return true;
  };

  const started = userRow ? attachFlight(userRow, 0) : false;

  const MutationObserverCtor = win?.MutationObserver ?? globalThis.MutationObserver;
  if (!flightDone && typeof MutationObserverCtor === 'function') {
    const observeRoot = userRow?.closest?.('[data-testid="transcript-rows"]') ?? panel;
    const deadlineAt = (win?.performance?.now?.() ?? Date.now()) + flightDuration + 120;
    flightObserver = new MutationObserverCtor(() => {
      if (flightDone) return;
      const now = win?.performance?.now?.() ?? Date.now();
      if (now > deadlineAt) {
        stopFlightTracking();
        return;
      }
      if (activeRow && activeRow.isConnected) return;
      const elapsed = (() => {
        const ct = Number(activeFlight?.currentTime);
        if (Number.isFinite(ct) && ct > 0) return ct;
        return flightStartedAt !== null ? Math.max(0, now - flightStartedAt) : 0;
      })();
      if (elapsed >= flightDuration - 8) {
        stopFlightTracking();
        return;
      }
      const nextRow = findFirstUserRow(panel);
      if (nextRow && nextRow !== activeRow) {
        const prevFlight = activeFlight;
        activeFlight = null;
        prevFlight?.cancel?.();
        attachFlight(nextRow, elapsed);
      }
    });
    flightObserver.observe(observeRoot, { childList: true, subtree: true });
    if (!started && win?.setTimeout) {
      win.setTimeout(() => {
        if (!activeRow) stopFlightTracking();
      }, 250);
    }
  } else if (!started && userRow) {
    userRow.removeAttribute('data-quiet-send-flight');
  }

  for (const el of fadeInTargets) {
    el.animate?.({ opacity: [0, 1] }, { ...snapOut, delay: snapOut.duration, fill: 'backwards' });
  }
}

/**
 * Starts the official Claude Desktop Quiet Start first-message send transition.
 * Returns a `{ cancel }` handle (or `null` when not on Quiet Start or reduced motion is active).
 */
export function startQuietSendAnimation(win, { scope } = {}) {
  try {
    const doc = scope?.ownerDocument ?? (scope?.nodeType === 9 ? scope : win?.document);
    const view = win ?? doc?.defaultView;
    if (!view || !doc || isReducedMotion(view, doc)) return null;

    const panel = findQuietPanel(scope ?? doc);
    const column = findComposerColumn(panel);
    const card = column?.querySelector?.(COMPOSER_CARD_SELECTOR);
    const editor = card?.querySelector?.(COMPOSER_EDITOR_SELECTOR);
    if (!panel || !column || !card || !editor || typeof editor.animate !== 'function') return null;

    const columnStyle = view.getComputedStyle(column);
    const slowSnap = readCssTiming(columnStyle, '--cds-dur-slow', '--cds-ease-snap', FALLBACK_SLOW_SNAP);
    const snapOut = readCssTiming(columnStyle, '--cds-dur-snap', '--cds-ease-out', FALLBACK_SNAP_OUT);

    const cardRect = card.getBoundingClientRect();
    const editorRect = editor.getBoundingClientRect();
    const textEl = editor.querySelector('.ProseMirror, [data-text-editor]') ?? editor;
    const rawTextRect = textEl.getBoundingClientRect();
    const textRect = {
      left: rawTextRect.left,
      top: Math.max(rawTextRect.top, editorRect.top),
    };

    const { scrollTop } = editor;
    const { top, height } = editorRect;
    const { left, width } = (editor.parentElement ?? editor).getBoundingClientRect();
    const panelRect = panel.getBoundingClientRect();
    const panelBorderLeft = panel.clientLeft || 0;
    const panelBorderTop = panel.clientTop || 0;
    const { font, color, marginInlineStart, paddingInlineStart } = view.getComputedStyle(editor);
    const backgroundColor = resolveOpaqueBackground(card, view);

    const clone = editor.cloneNode(true);
    clone.inert = true;
    clone.setAttribute('aria-hidden', 'true');
    clone.setAttribute('data-dd-privacy', 'mask');
    clone.setAttribute('data-find-omitted', '');
    clone.setAttribute('data-quiet-send-clone', '');
    Object.assign(clone.style, {
      position: 'absolute',
      margin: '0',
      paddingInlineStart: `calc(${paddingInlineStart} + ${marginInlineStart})`,
      pointerEvents: 'none',
      zIndex: '10',
      left: `${left - panelRect.left - panelBorderLeft}px`,
      top: `${top - panelRect.top - panelBorderTop}px`,
      width: `${width}px`,
      height: `${height}px`,
      font,
      color,
      backgroundColor,
    });

    const greeting = panel.querySelector('[data-quiet-greeting]');
    const fadeOutTargets = panel.querySelectorAll('[data-quiet-greeting], [data-quiet-clawd] > *');

    panel.append(clone);
    clone.scrollTop = scrollTop;

    const heldHeight = `${editorRect.height}px`;
    const rowsEl = panel.querySelector('[data-quiet-rows]');
    const holdAnims = [
      editor.animate({ minHeight: [heldHeight, heldHeight], opacity: [0, 0] }, PHASE1_TIMEOUT_MS),
      rowsEl?.animate?.({ visibility: ['hidden', 'hidden'] }, PHASE1_TIMEOUT_MS),
      ...[...fadeOutTargets].map((el) => el.animate?.({ opacity: [1, 0] }, { ...snapOut, fill: 'forwards' })),
    ];

    let finished = false;
    let rafId = 0;
    let phase1Timer = 0;
    let resolvePhase1 = null;
    const phase1Ready = new Promise((resolve) => {
      resolvePhase1 = resolve;
    });
    const finishPhase1 = () => {
      if (phase1Timer) {
        view.clearTimeout?.(phase1Timer);
        phase1Timer = 0;
      }
      if (resolvePhase1) {
        const done = resolvePhase1;
        resolvePhase1 = null;
        done();
      }
    };
    if (typeof view.setTimeout === 'function' && snapOut.duration > 0) {
      phase1Timer = view.setTimeout(finishPhase1, snapOut.duration);
    } else {
      finishPhase1();
    }

    const cleanup = () => {
      if (finished) return;
      finished = true;
      finishPhase1();
      if (rafId) view.cancelAnimationFrame?.(rafId);
      rafId = 0;
      clone.remove();
      for (const anim of holdAnims) anim?.cancel?.();
    };

    const initialText = editor.textContent ?? '';
    let sawEmpty = initialText === '';
    const startedAt = view.performance.now();

    const tick = () => {
      if (finished) return;
      if (greeting?.isConnected) {
        const currentText = editor.textContent ?? '';
        if (currentText === '') sawEmpty = true;
        const userEdited = sawEmpty ? currentText !== '' : currentText !== initialText;
        if (userEdited || view.performance.now() - startedAt > PHASE1_TIMEOUT_MS) {
          cleanup();
        } else {
          rafId = view.requestAnimationFrame(tick);
        }
      } else {
        cleanup();
        playQuietSendLanding(panel, column, { cardRect, textRect, slowSnap, snapOut }, view);
      }
    };

    rafId = view.requestAnimationFrame(tick);
    return { cancel: cleanup, phase1Ready };
  } catch {
    return null;
  }
}
