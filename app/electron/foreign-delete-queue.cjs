// Background best-effort deletion queue for foreign-core sessions (main.cjs).
//
// Deleting a session belonging to a non-active core removes it from OpenClaude Desktop's config
// immediately so the Delete dialog never blocks on cold-spawning, warming, or waiting for another
// core. This queue drains best-effort `thread/delete` RPCs per core in the background:
// - Coalesces concurrent bursts (e.g. bulk delete of N foreign sessions) onto a single corePool
//   take/warm/park cycle instead of taking/parking or cold-warming N times.
// - Bounds core warming and drops the current batch if warming fails or times out, avoiding
//   back-to-back retry storms against a broken or unresponsive core.
// - Disposes a pooled slot (never parks it back) if the user switched to that core mid-drain or
//   if the app is shutting down, preventing duplicate core processes.

const DEFAULT_REQUEST_TIMEOUT_MS = 15000;
const DEFAULT_WARM_TIMEOUT_MS = 20000;

function isClientAlive(client) {
  if (!client || client.disposed || client.stopping) return false;
  const conn = client.connection;
  return !!conn && !conn.closed && conn.initialized === true;
}

function disposeClient(client) {
  if (!client) return;
  try { client.removeAllListeners?.(); } catch {}
  try { client.stop?.(); } catch {}
  try { client.dispose?.(); } catch {}
}

function takeFirst(set) {
  const value = set.values().next().value;
  set.delete(value);
  return value;
}

function isTimeoutError(error) {
  return typeof error?.message === "string" && /timed out/i.test(error.message);
}

function createForeignDeleteQueue({
  corePool,
  corePoolEnabled = () => true,
  isUsable = () => true,
  activeCoreId = () => null,
  getActiveClient = () => null,
  requestTimeoutMs = DEFAULT_REQUEST_TIMEOUT_MS,
  warmTimeoutMs = DEFAULT_WARM_TIMEOUT_MS,
} = {}) {
  // coreId -> { pending: Set<string>, draining: boolean, idlePromise: Promise<void> | null }
  const queues = new Map();
  const abortWaiters = new Set();
  let disposed = false;

  function warmWithTimeout(coreId) {
    if (disposed || !corePool?.warm) return Promise.resolve(false);
    const warmPromise = Promise.resolve()
      .then(() => corePool.warm(coreId))
      .then((ok) => ok === true, () => false);
    if (!(warmTimeoutMs > 0) || !Number.isFinite(warmTimeoutMs)) return warmPromise;
    return new Promise((resolve) => {
      let settled = false;
      const finish = (value) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        abortWaiters.delete(abort);
        resolve(value);
      };
      const abort = () => finish(false);
      abortWaiters.add(abort);
      const timer = setTimeout(() => finish(false), warmTimeoutMs);
      timer.unref?.();
      warmPromise.then(finish, () => finish(false));
    });
  }

  function startDrain(coreId, entry) {
    if (entry.draining || disposed) return;
    entry.draining = true;
    entry.idlePromise = Promise.resolve().then(() => drain(coreId, entry));
  }

  async function drain(coreId, entry) {
    let batchFailed = false;
    let slot = null;
    try {
      while (!disposed && entry.pending.size > 0) {
        if (activeCoreId() === coreId) {
          if (slot?.client) {
            disposeClient(slot.client);
            slot = null;
          }
          const active = getActiveClient(coreId);
          if (!isClientAlive(active)) {
            entry.pending.clear();
            break;
          }
          const threadId = takeFirst(entry.pending);
          try {
            await active.request("thread/delete", { threadId }, requestTimeoutMs);
          } catch (error) {
            if (isTimeoutError(error)) {
              batchFailed = true;
              entry.pending.clear();
              break;
            }
          }
          continue;
        }

        if (!slot) {
          if (!corePoolEnabled() || !isUsable(coreId)) {
            entry.pending.clear();
            break;
          }
          slot = corePool.take(coreId);
          if (!slot) {
            const warmed = await warmWithTimeout(coreId);
            if (disposed) break;
            if (activeCoreId() === coreId) continue;
            if (warmed) slot = corePool.take(coreId);
          }
          if (!slot?.client || !isClientAlive(slot.client)) {
            if (slot?.client) {
              disposeClient(slot.client);
              slot = null;
            }
            if (activeCoreId() === coreId) continue;
            batchFailed = true;
            entry.pending.clear();
            break;
          }
        }

        const threadId = takeFirst(entry.pending);
        if (!isClientAlive(slot.client)) {
          disposeClient(slot.client);
          slot = null;
          batchFailed = true;
          entry.pending.clear();
          break;
        }
        try {
          await slot.client.request("thread/delete", { threadId }, requestTimeoutMs);
        } catch (error) {
          // Best-effort: non-timeout errors (e.g. thread not found) are ignored and the batch continues;
          // a timeout means the core stopped answering, so drop the hung client and remaining batch.
          if (isTimeoutError(error)) {
            disposeClient(slot.client);
            slot = null;
            batchFailed = true;
            entry.pending.clear();
            break;
          }
        }
      }
    } finally {
      if (slot?.client) {
        if (!disposed && activeCoreId() !== coreId && isClientAlive(slot.client)) {
          corePool.park(slot);
        } else {
          disposeClient(slot.client);
        }
        slot = null;
      }
      entry.draining = false;
      entry.idlePromise = null;
      if (!disposed && !batchFailed && entry.pending.size > 0) {
        startDrain(coreId, entry);
      } else if (entry.pending.size === 0) {
        queues.delete(coreId);
      }
    }
  }

  function enqueue(coreId, threadId) {
    if (disposed || typeof coreId !== "string" || !coreId || typeof threadId !== "string" || !threadId) return;
    let entry = queues.get(coreId);
    if (!entry) {
      entry = { pending: new Set(), draining: false, idlePromise: null };
      queues.set(coreId, entry);
    }
    entry.pending.add(threadId);
    if (!entry.draining) startDrain(coreId, entry);
  }

  async function whenIdle(coreId) {
    if (typeof coreId === "string" && coreId) {
      while (queues.get(coreId)?.idlePromise) await queues.get(coreId).idlePromise;
      return;
    }
    while (true) {
      const active = [...queues.values()].map((entry) => entry.idlePromise).filter(Boolean);
      if (!active.length) return;
      await Promise.all(active);
    }
  }

  function dispose() {
    disposed = true;
    for (const abort of [...abortWaiters]) abort();
    abortWaiters.clear();
    for (const entry of queues.values()) entry.pending.clear();
  }

  return { enqueue, whenIdle, dispose };
}

module.exports = { createForeignDeleteQueue, DEFAULT_REQUEST_TIMEOUT_MS, DEFAULT_WARM_TIMEOUT_MS };
