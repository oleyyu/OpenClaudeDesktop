// Coalesces high-frequency streaming delta events in the renderer so React renders
// at most once per animation frame (~16-32ms) instead of once per token delta.
// Any non-delta event flushes buffered deltas synchronously first to preserve exact ordering.

export const RENDERER_DELTA_METHODS = new Set([
  "item/agentMessage/delta",
  "item/reasoning/summaryTextDelta",
  "item/reasoning/textDelta",
  "item/commandExecution/outputDelta",
  "item/plan/delta",
]);

export function isRendererStreamDelta(event) {
  return Boolean(
    event &&
    typeof event === "object" &&
    RENDERER_DELTA_METHODS.has(event.method) &&
    event.params &&
    typeof event.params.threadId === "string" &&
    typeof event.params.itemId === "string" &&
    typeof event.params.delta === "string",
  );
}

function deltaKey(event) {
  const p = event.params;
  const summary = p.summaryIndex === undefined ? "" : String(p.summaryIndex);
  return `${event.method}\0${p.threadId}\0${p.turnId ?? ""}\0${p.itemId}\0${summary}`;
}

const DEFAULT_FLUSH_MS = 32;
const DEFAULT_UNFOCUSED_INTERVAL_MS = 100;
const DEFAULT_HIDDEN_INTERVAL_MS = 500;
const DEFAULT_MAX_BUFFER_CHARS = 65_536;

export function createRendererEventBatcher({
  onDeltaBatch,
  onEvent,
  intervalMs,
  flushMs = intervalMs ?? DEFAULT_FLUSH_MS,
  unfocusedIntervalMs = DEFAULT_UNFOCUSED_INTERVAL_MS,
  hiddenIntervalMs = DEFAULT_HIDDEN_INTERVAL_MS,
  maxBufferChars = DEFAULT_MAX_BUFFER_CHARS,
  scheduleFrame = typeof requestAnimationFrame === "function" ? requestAnimationFrame : null,
  cancelFrame = typeof cancelAnimationFrame === "function" ? cancelAnimationFrame : null,
  setTimer = setTimeout,
  clearTimer = clearTimeout,
  isHidden = () => typeof document !== "undefined" && document.visibilityState === "hidden",
  isFocused = () => true,
  now = () => (typeof performance !== "undefined" && typeof performance.now === "function" ? performance.now() : Date.now()),
} = {}) {
  const pending = new Map();
  let frameId = null;
  let timerId = null;
  let bufferedChars = 0;
  let lastFlushAt = -Infinity;

  function cancelScheduled() {
    if (frameId !== null) {
      cancelFrame?.(frameId);
      frameId = null;
    }
    if (timerId !== null) {
      clearTimer(timerId);
      timerId = null;
    }
  }

  function flush() {
    cancelScheduled();
    if (pending.size === 0) return 0;
    lastFlushAt = now();
    const batch = Array.from(pending.values());
    pending.clear();
    bufferedChars = 0;
    onDeltaBatch?.(batch);
    return batch.length;
  }

  function schedule() {
    if (timerId !== null) return;
    const hidden = Boolean(isHidden());
    if (frameId !== null) {
      if (!hidden) return;
      cancelFrame?.(frameId);
      frameId = null;
    }
    const targetInterval = hidden ? hiddenIntervalMs : isFocused() ? flushMs : unfocusedIntervalMs;
    const elapsed = now() - lastFlushAt;

    if (!hidden && elapsed >= targetInterval && scheduleFrame) {
      frameId = scheduleFrame(() => {
        frameId = null;
        flush();
      });
      return;
    }

    const delay = hidden
      ? (elapsed < targetInterval ? Math.max(0, targetInterval - elapsed) : targetInterval)
      : Math.max(0, targetInterval - elapsed);

    timerId = setTimer(() => {
      timerId = null;
      if (!isHidden() && scheduleFrame) {
        if (frameId === null) {
          frameId = scheduleFrame(() => {
            frameId = null;
            flush();
          });
        }
      } else {
        flush();
      }
    }, delay);
  }

  function push(event) {
    if (event && typeof event === "object" && event.kind === "stream-delta-batch" && Array.isArray(event.events)) {
      for (const item of event.events) push(item);
      return;
    }
    if (!isRendererStreamDelta(event)) {
      flush();
      onEvent?.(event);
      return;
    }
    const key = deltaKey(event);
    const existing = pending.get(key);
    const delta = event.params.delta;
    if (existing) {
      existing.params = { ...existing.params, delta: existing.params.delta + delta };
    } else {
      pending.set(key, { ...event, params: { ...event.params } });
    }
    bufferedChars += delta.length;
    if (bufferedChars >= maxBufferChars) flush();
    else schedule();
  }

  function dispose() {
    cancelScheduled();
    pending.clear();
    bufferedChars = 0;
    lastFlushAt = -Infinity;
  }

  return { push, flush, dispose, pendingCount: () => pending.size };
}

export const createEventBatcher = createRendererEventBatcher;
