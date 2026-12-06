// Chat lane (0.3 → 0.2 port, 0.3 src/chat-thinking-model.mjs): a Chat conversation's thought reads "Thought for 12s".
// Pure (plain node imports it).
//
// claude.ai's Chat timeline labels a run of thinking by its duration (as 0.3 records it from the official
// c05b96c7f ua / da / _d): the block's stop_timestamp − start_timestamp, rounded to seconds, as
//   "Thought for {seconds}s" · "Thought for {minutes}m {seconds}s" · "Thought for {minutes}m" ·
//   "Thought for {hours}h {minutes}m" · "Thought for {hours}h",
// and "Thought process" when there is no duration. Locally a reasoning item carries item/started startedAtMs and
// item/completed completedAtMs; a replayed turn (history without those) or a thought still streaming has no duration
// and keeps "Thought process". The 2.42304.0 slices this generation uses have the same "Thought for {seconds}s" message
// (working-line), so the copy and its zh-CN are shared; the rule is re-stated here rather than generated, since its
// originals are 4.16336.0 modules 0.2 doesn't carry.
import { t } from '../electron/i18n/index.mjs';

/** ua: the milliseconds between two timestamps (ms or ISO), or undefined when either is missing or the order is wrong. */
export function thinkingDurationMs(start, stop) {
  if (start === undefined || start === null || stop === undefined || stop === null) return undefined;
  const from = typeof start === 'number' ? start : new Date(start).getTime();
  const to = typeof stop === 'number' ? stop : new Date(stop).getTime();
  return Number.isNaN(from) || Number.isNaN(to) || to <= from ? undefined : to - from;
}

/** da: the label for a duration, or undefined below half a second. */
export function thinkingDurationLabel(ms, translate = t) {
  const seconds = Math.round((Number(ms) || 0) / 1000);
  if (seconds <= 0) return undefined;
  if (seconds < 60) return translate('Thought for {seconds}s', { seconds });
  const minutes = Math.floor(seconds / 60), restSeconds = seconds % 60;
  if (minutes < 60) return restSeconds > 0 ? translate('Thought for {minutes}m {seconds}s', { minutes, seconds: restSeconds }) : translate('Thought for {minutes}m', { minutes });
  const hours = Math.floor(minutes / 60), restMinutes = minutes % 60;
  return restMinutes > 0 ? translate('Thought for {hours}h {minutes}m', { hours, minutes: restMinutes }) : translate('Thought for {hours}h', { hours });
}

/** _d over host reasoning items: their durations summed, else "Thought process". */
export function chatThinkingLabel(items, translate = t) {
  let total = 0;
  for (const item of Array.isArray(items) ? items : [items]) total += thinkingDurationMs(item?.startedAtMs, item?.completedAtMs) ?? 0;
  return thinkingDurationLabel(total, translate) ?? translate('Thought process');
}

/** The step runs only while its own thought does: busy until item/completed stamps completedAtMs on a streaming turn. */
export function chatThoughtState(item, isStreaming = false) {
  return isStreaming && !Number.isFinite(item?.completedAtMs) ? 'busy' : 'done';
}
