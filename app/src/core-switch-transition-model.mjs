// Core switch transition state across a window reload (main.jsx switchCore / source-core-switch-transition.jsx).
//
// Switching agent cores (clicking another core's session or "New session in" in the left sidebar, moving a session, or
// picking a core in Settings › Cores) often reloads the window so the assistant's name updates everywhere. Saving a
// short-lived handoff record in sessionStorage lets the reloaded page mount with the transition veil already in place
// and smoothly dissolve into the new core once init() settles, instead of a hard cut.

import { pageLoadId } from "./foreign-sessions-model.mjs";

export const CORE_SWITCH_TRANSITION_KEY = "openclaude.coreSwitch.transition";
// A handoff older than this (a reload that never finished or was aborted) is ignored so the veil can never linger.
export const CORE_SWITCH_TRANSITION_TTL = 15 * 1000;
// Minimum time the switching veil stays up before triggering location.reload(), so the enter fade completes cleanly.
export const CORE_SWITCH_MIN_ENTER_MS = 210;
// Duration of the exit dissolve animation (matches source-core-switch-transition.css).
export const CORE_SWITCH_EXIT_MS = 280;

const cleanId = (value) => (typeof value === "string" && value.trim() ? value.trim() : null);

/** Records a core switch in sessionStorage right before location.reload(). */
export function saveCoreSwitchTransition(storage, { from = null, to }, { now = Date.now(), pageLoad = pageLoadId() } = {}) {
  const target = cleanId(to);
  if (!target) return;
  try {
    storage?.setItem(CORE_SWITCH_TRANSITION_KEY, JSON.stringify({ from: cleanId(from), to: target, at: now, pageLoad }));
  } catch { /* private mode or quota */ }
}

/** Drops any stored core switch handoff. */
export function clearCoreSwitchTransition(storage) {
  try { storage?.removeItem(CORE_SWITCH_TRANSITION_KEY); } catch { /* none */ }
}

/**
 * Consumes a pending core switch handoff left by a previous page load.
 * Returns `{ from, to }` when valid and within TTL, else null (always clearing stale/malformed entries).
 */
export function takeCoreSwitchTransition(storage, { now = Date.now(), pageLoad = pageLoadId(), ttl = CORE_SWITCH_TRANSITION_TTL } = {}) {
  let raw = null;
  try { raw = storage?.getItem(CORE_SWITCH_TRANSITION_KEY) ?? null; } catch { return null; }
  if (!raw) return null;
  let entry = null;
  try { entry = JSON.parse(raw); } catch { entry = null; }
  if (entry?.pageLoad && pageLoad && entry.pageLoad === pageLoad) return null;
  clearCoreSwitchTransition(storage);
  const to = cleanId(entry?.to);
  if (!to) return null;
  if (!Number.isFinite(entry?.at) || now - entry.at > ttl || now < entry.at) return null;
  return { from: cleanId(entry?.from), to };
}

/** Remaining delay before calling location.reload() so the enter animation finishes smoothly. */
export function reloadDelayMs(startedAt, { now = Date.now(), minEnterMs = CORE_SWITCH_MIN_ENTER_MS, fallbackMs = 150 } = {}) {
  if (!Number.isFinite(startedAt)) return fallbackMs;
  const elapsed = Math.max(0, now - startedAt);
  return Math.max(fallbackMs, minEnterMs - elapsed);
}
