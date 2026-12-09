// Coalesces high-frequency streaming delta events before sending them over Electron IPC.
// Preserves exact causal ordering: any non-delta event flushes buffered deltas first.
const STREAM_DELTA_METHODS = new Set([
  "item/agentMessage/delta",
  "item/reasoning/summaryTextDelta",
  "item/reasoning/textDelta",
  "item/commandExecution/outputDelta",
  "item/plan/delta",
]);

const DEFAULT_FLUSH_MS = 24;
const DEFAULT_MAX_BUFFER_CHARS = 65_536;
const DEFAULT_MAX_PENDING_KEYS = 64;
const STREAM_DELTA_BATCH_KIND = "stream-delta-batch";

function isCoalescableDelta(event) {
  return Boolean(
    event &&
    typeof event === "object" &&
    STREAM_DELTA_METHODS.has(event.method) &&
    event.params &&
    typeof event.params.threadId === "string" &&
    typeof event.params.itemId === "string" &&
    typeof event.params.delta === "string",
  );
}

function isStreamDeltaBatch(event) {
  return Boolean(
    event &&
    typeof event === "object" &&
    event.kind === STREAM_DELTA_BATCH_KIND &&
    Array.isArray(event.events),
  );
}

function deltaKey(event) {
  const p = event.params;
  const summary = p.summaryIndex === undefined ? "" : String(p.summaryIndex);
  return `${event.method}\0${p.threadId}\0${p.turnId ?? ""}\0${p.itemId}\0${summary}`;
}

function createStreamCoalescer({
  emit,
  emitBatch = null,
  batchEvents = false,
  flushMs = DEFAULT_FLUSH_MS,
  getFlushMs = null,
  maxBufferChars = DEFAULT_MAX_BUFFER_CHARS,
  maxPendingKeys = DEFAULT_MAX_PENDING_KEYS,
  setTimer = setTimeout,
  clearTimer = clearTimeout,
} = {}) {
  const pending = new Map();
  let timer = null;
  let bufferedChars = 0;

  function clearScheduled() {
    if (timer !== null) {
      clearTimer(timer);
      timer = null;
    }
  }

  function flush() {
    clearScheduled();
    if (pending.size === 0) return 0;
    const events = Array.from(pending.values());
    pending.clear();
    bufferedChars = 0;
    if (events.length > 1 && typeof emitBatch === "function") {
      emitBatch({ kind: STREAM_DELTA_BATCH_KIND, events });
    } else if (events.length > 1 && batchEvents === true) {
      emit({ kind: STREAM_DELTA_BATCH_KIND, events });
    } else {
      for (const event of events) emit(event);
    }
    return events.length;
  }

  function schedule() {
    if (timer !== null) return;
    const dynamicMs = typeof getFlushMs === "function" ? getFlushMs() : flushMs;
    const delay = Number.isFinite(dynamicMs) && dynamicMs >= 0 ? dynamicMs : flushMs;
    timer = setTimer(() => {
      timer = null;
      flush();
    }, delay);
    timer?.unref?.();
  }

  function push(event) {
    if (!isCoalescableDelta(event)) {
      flush();
      emit(event);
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
    if (bufferedChars >= maxBufferChars || pending.size >= maxPendingKeys) {
      flush();
    } else {
      schedule();
    }
  }

  function dispose() {
    clearScheduled();
    pending.clear();
    bufferedChars = 0;
  }

  return { push, flush, dispose, pendingCount: () => pending.size };
}

module.exports = {
  STREAM_DELTA_METHODS,
  STREAM_DELTA_BATCH_KIND,
  isCoalescableDelta,
  isStreamDeltaBatch,
  createStreamCoalescer,
};
