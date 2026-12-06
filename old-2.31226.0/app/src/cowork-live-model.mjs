// Cowork activity panel › live status (Cowork port of 0.3 src/source-cowork-live-adapters.jsx coworkLiveActivity and
// c21f11e6d pb / x_ in 2.31226.0): what the task is doing on this computer right now. Pure: plain node imports it.
//
//   computer use   the transcript's computer-use steps (src/computer-use-model.mjs computerUseAction: the app's own
//                  computerUse items, the Anthropic / OpenAI computer tool, computer-use MCP servers). request_access /
//                  release are not steps (the Code rail card skips them too).
//   Claude in Chrome  0.3 lists the code_desktop chrome_* tools; 0.1 has no Chrome bridge, so it never has any.
// The official keeps the "tool running" signal 2.5 s after the last running step ended (pb, fb = 2500) so the title does
// not flicker between steps; coworkToolRunning applies that window to a timestamp.
import { computerUseAction, computerUseLabel, computerUseScreenshot } from './computer-use-model.mjs';

export const TOOL_RUNNING_LINGER_MS = 2500; // c21f11e6d fb
const RUNNING = new Set(['inProgress', 'in_progress', 'running', 'pending']);
const NOT_STEPS = /^(request_access|release|release_access)$/i;
const str = (value) => (typeof value === 'string' ? value : '');

/** Whether an item is a computer-use step (not its access request / release). */
export function isComputerUseStep(item) {
  if (!computerUseAction(item)) return false;
  return !NOT_STEPS.test(str(item?.tool) || str(item?.name));
}

/**
 * The live facts for a session's items: { hasComputerUseActivity, isComputerUseToolPending, newestComputerUseActivityId,
 * computerUseScreenshotSrc (the newest step's screenshot, else an earlier one), latestAction ({ label, meta }),
 * hasBrowserActivity (always false here) }.
 */
export function coworkLiveActivity(items = []) {
  const steps = (items ?? []).filter(isComputerUseStep);
  const newest = steps.at(-1);
  let screenshot = null;
  for (let index = steps.length - 1; index >= 0 && !screenshot; index -= 1) screenshot = computerUseScreenshot(steps[index]);
  const pending = !!newest && RUNNING.has(newest.status);
  const failed = !!newest && (newest.status === 'failed' || newest.status === 'error' || !!newest.error);
  return {
    hasComputerUseActivity: steps.length > 0,
    isComputerUseToolPending: pending,
    newestComputerUseActivityId: newest?.id,
    computerUseScreenshotSrc: screenshot,
    latestAction: newest ? computerUseLabel(computerUseAction(newest), pending ? 'busy' : failed ? 'failed' : 'done') : null,
    hasBrowserActivity: false,
    isBrowserToolPending: false,
  };
}

/** pb: the tool reads as running while it is pending in a live session, and for the linger window after. */
export function coworkToolRunning({ pending, isSessionActive, lastPendingAt, now = Date.now() }) {
  if (!isSessionActive) return false;
  if (pending) return true;
  return Number.isFinite(lastPendingAt) && now - lastPendingAt < TOOL_RUNNING_LINGER_MS;
}

/**
 * AT's Progress expansion (vT `sn`, :12240-12253): closed until the first todo shows, then open while some todo is not
 * done; all done closes it, new work opens it again. A manual toggle holds until the completion state changes.
 * Returns the next { open, seen, allDone } from the previous one and the current todos.
 */
export function progressExpansion(previous, { count, allDone }) {
  const state = previous ?? { open: false, seen: false, allDone: false };
  if (!count) return state.seen ? { ...state, allDone: false } : state;
  if (!state.seen) return { open: !allDone, seen: true, allDone };
  if (allDone !== state.allDone) return { open: !allDone, seen: true, allDone };
  return state;
}

/** gt(e, t = "24rem"): the section's max height; Progress is 24rem with todos, 12rem without. */
export const progressMaxHeight = (count) => (count > 0 ? '24rem' : '12rem');
