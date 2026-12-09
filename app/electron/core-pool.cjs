// Warm resident pool for idle agent cores (main.cjs).
//
// Switching between installed cores (DeepSeek, Codex, OpenCode, Antigravity, or Extension Packs) normally kills the
// previous core process and cold-spawns the target core from scratch. Keeping recently used (and pre-warmed) idle
// cores parked in memory lets switching back and forth finish in a few milliseconds — just like switching sessions.
//
// Invariants:
// - Only idle, healthy, non-dirty cores are parked. A core with a live turn, pending approval, or pending restart
//   (coreRestart) is stopped and disposed by main.cjs instead of being parked.
// - Parked cores have their active listeners replaced by minimal parked listeners: an unexpected exit or server
//   approval evicts and disposes the parked slot silently; an `account/updated` event marks the slot's account stale
//   so the next activation refreshes it in the background.
// - Bringing a parked core back to foreground calls `client.reactivateConnection()` so its approvalConnectionEpoch
//   advances monotonically (required by renderer approval-state.js) and its approvalConnectionId is fresh.
// - In-flight background pre-warms deduplicate by coreId and can be `claim()`ed directly if the user switches to that
//   core before pre-warming finishes — zero duplicate spawns.
// - Any settings/env/profile/provider/pack/binary mutation calls `invalidate(coreId)` or `invalidateAll()`, disposing
//   parked slots and cancelling in-flight pre-warms immediately.

const DEFAULT_MAX_IDLE = 3;
const DEFAULT_IDLE_TTL_MS = 30 * 60 * 1000;
const DEFAULT_BATTERY_IDLE_TTL_MS = 3 * 60 * 1000;
const SWEEP_INTERVAL_MS = 60 * 1000;

function isClientAlive(client) {
  if (!client || client.disposed || client.stopping) return false;
  const conn = client.connection;
  return !!conn && !conn.closed && conn.initialized === true && !!client.serverInfo;
}

function disposeClient(client) {
  if (!client) return;
  try { client.removeAllListeners?.(); } catch {}
  try { client.stop?.(); } catch {}
  try { client.dispose?.(); } catch {}
}

function createCorePool({
  maxIdle = DEFAULT_MAX_IDLE,
  idleTtlMs = DEFAULT_IDLE_TTL_MS,
  batteryIdleTtlMs = DEFAULT_BATTERY_IDLE_TTL_MS,
  isOnBattery = () => false,
  createClient = null,
  connectClient = null,
  canWarm = () => false,
  now = Date.now,
  setIntervalImpl = setInterval,
  clearIntervalImpl = clearInterval,
} = {}) {
  // coreId → { coreId, client, initial, accountSnapshot, connectionNotices, configWarningPaths, parkedAt, accountStale }
  const slots = new Map();
  // coreId → { client, promise, generation, cancelled, claimed }
  const warming = new Map();
  // coreId → monotonic invalidation generation (rejects stale in-flight warms)
  const generations = new Map();
  let sweepTimer = null;
  let sweepTimerCadenceMs = null;
  let disposed = false;

  const genOf = (coreId) => generations.get(coreId) || 0;
  const bumpGen = (coreId) => { const next = genOf(coreId) + 1; generations.set(coreId, next); return next; };
  const onBatteryNow = () => { try { return typeof isOnBattery === "function" && isOnBattery() === true; } catch { return false; } };
  const effectiveIdleTtlMs = () => onBatteryNow() ? Math.min(idleTtlMs, batteryIdleTtlMs) : idleTtlMs;

  function ensureSweepTimer() {
    const ttl = effectiveIdleTtlMs();
    if (!(ttl > 0) || !slots.size || disposed) {
      if (sweepTimer) { clearIntervalImpl(sweepTimer); sweepTimer = null; sweepTimerCadenceMs = null; }
      return;
    }
    const cadence = Math.min(SWEEP_INTERVAL_MS, Math.max(1000, Math.floor(ttl / 2)));
    if (sweepTimer && sweepTimerCadenceMs === cadence) return;
    if (sweepTimer) { clearIntervalImpl(sweepTimer); sweepTimer = null; }
    sweepTimerCadenceMs = cadence;
    sweepTimer = setIntervalImpl(() => sweepExpired(), cadence);
    sweepTimer?.unref?.();
  }

  function stopSweepTimerIfEmpty() {
    if (sweepTimer && !slots.size) { clearIntervalImpl(sweepTimer); sweepTimer = null; sweepTimerCadenceMs = null; }
  }

  function evictSlot(coreId) {
    const entry = slots.get(coreId);
    if (!entry) return false;
    slots.delete(coreId);
    disposeClient(entry.client);
    stopSweepTimerIfEmpty();
    return true;
  }

  function sweepExpired() {
    const ttl = effectiveIdleTtlMs();
    if (!(ttl > 0)) return;
    const cutoff = now() - ttl;
    for (const [coreId, entry] of [...slots.entries()]) {
      if (entry.parkedAt <= cutoff || !isClientAlive(entry.client)) evictSlot(coreId);
    }
  }

  function onPowerStateChanged() {
    if (disposed) return;
    if (onBatteryNow()) sweepExpired();
    if (sweepTimer) { clearIntervalImpl(sweepTimer); sweepTimer = null; sweepTimerCadenceMs = null; }
    ensureSweepTimer();
  }

  function enforceCapacity() {
    if (maxIdle <= 0) {
      for (const coreId of [...slots.keys()]) evictSlot(coreId);
      return;
    }
    while (slots.size > maxIdle) {
      let oldestId = null, oldestAt = Infinity;
      for (const [coreId, entry] of slots.entries()) {
        if (entry.parkedAt < oldestAt) { oldestAt = entry.parkedAt; oldestId = coreId; }
      }
      if (!oldestId) break;
      evictSlot(oldestId);
    }
  }

  /**
   * Parks an idle, connected core in the pool instead of killing it.
   * Returns true if parked; returns false (and disposes the client) if it cannot be parked.
   */
  function park(slot) {
    const coreId = typeof slot?.coreId === "string" && slot.coreId ? slot.coreId : null;
    if (disposed || !coreId || maxIdle <= 0 || !isClientAlive(slot.client) || !slot.initial?.connected) {
      disposeClient(slot?.client);
      return false;
    }
    if (slots.has(coreId) && slots.get(coreId).client !== slot.client) evictSlot(coreId);
    const client = slot.client;
    try { client.removeAllListeners?.(); } catch {}
    const entry = {
      coreId,
      client,
      initial: slot.initial,
      accountSnapshot: slot.accountSnapshot ?? null,
      connectionNotices: Array.isArray(slot.connectionNotices) ? [...slot.connectionNotices] : [],
      configWarningPaths: slot.configWarningPaths instanceof Set ? new Set(slot.configWarningPaths) : new Set(),
      parkedAt: now(),
      accountStale: slot.accountStale === true,
    };
    const dropIfCurrent = () => {
      if (slots.get(coreId) === entry) evictSlot(coreId);
    };
    client.on?.("status", (status) => {
      if (!status?.connected) dropIfCurrent();
    });
    client.on?.("event", (event) => {
      if (slots.get(coreId) !== entry) return;
      if (event?.method === "account/updated") { entry.accountStale = true; return; }
      // An unexpected approval request on a parked core cannot be shown to the user: drop cleanly.
      if (event?.kind === "request") dropIfCurrent();
    });
    slots.set(coreId, entry);
    enforceCapacity();
    ensureSweepTimer();
    return slots.get(coreId) === entry;
  }

  /**
   * Synchronously takes a warm, alive core out of the pool and reactivates its approval epoch.
   * Returns the slot or null.
   */
  function take(coreId) {
    const entry = slots.get(coreId);
    if (!entry) return null;
    slots.delete(coreId);
    stopSweepTimerIfEmpty();
    if (!isClientAlive(entry.client)) {
      disposeClient(entry.client);
      return null;
    }
    try { entry.client.removeAllListeners?.(); } catch {}
    if (typeof entry.client.reactivateConnection === "function" && !entry.client.reactivateConnection()) {
      disposeClient(entry.client);
      return null;
    }
    return entry;
  }

  /**
   * Starts warming `coreId` in the background (idempotent and deduplicated).
   * Resolves to true when the core is warm in the pool (or already claimed), false otherwise.
   */
  function warm(coreId) {
    if (disposed || typeof coreId !== "string" || !coreId || maxIdle <= 0) return Promise.resolve(false);
    if (slots.has(coreId)) {
      if (isClientAlive(slots.get(coreId).client)) return Promise.resolve(true);
      evictSlot(coreId);
    }
    if (warming.has(coreId)) return warming.get(coreId).done;
    if (typeof createClient !== "function" || typeof connectClient !== "function" || !canWarm(coreId)) return Promise.resolve(false);

    const generation = genOf(coreId);
    let client;
    try { client = createClient(coreId); } catch { return Promise.resolve(false); }
    const job = { coreId, client, generation, cancelled: false, claimed: false, result: null, done: null };

    const rawPromise = (async () => {
      try {
        const result = await connectClient(client, coreId, { background: true });
        if (disposed || job.cancelled || genOf(coreId) !== generation || !isClientAlive(client) || !result?.initial?.connected) {
          disposeClient(client);
          return null;
        }
        const slot = {
          coreId,
          client,
          initial: result.initial,
          accountSnapshot: result.accountSnapshot ?? null,
          connectionNotices: Array.isArray(result.connectionNotices) ? result.connectionNotices : [],
          configWarningPaths: result.configWarningPaths instanceof Set ? result.configWarningPaths : new Set(),
          accountStale: false,
        };
        if (job.claimed) {
          try { client.removeAllListeners?.(); } catch {}
          if (typeof client.reactivateConnection === "function" && !client.reactivateConnection()) {
            disposeClient(client);
            return null;
          }
          return slot;
        }
        return park(slot) ? slot : null;
      } catch {
        disposeClient(client);
        return null;
      } finally {
        if (warming.get(coreId) === job) warming.delete(coreId);
      }
    })();

    job.result = rawPromise;
    job.done = rawPromise.then((slot) => !!slot, () => false);
    warming.set(coreId, job);
    return job.done;
  }

  /**
   * Claims `coreId` for immediate foreground activation:
   * - `{ hit: "warm", slot }` synchronously when already warm in the pool
   * - `{ hit: "inflight", promise }` when a background pre-warm is already running (resolves to slot or null)
   * - `null` when cold
   */
  function claim(coreId) {
    const slot = take(coreId);
    if (slot) return { hit: "warm", slot };
    const job = warming.get(coreId);
    if (job && !job.cancelled && !job.claimed) {
      job.claimed = true;
      return { hit: "inflight", promise: job.result };
    }
    return null;
  }

  /** Disposes any parked slot and cancels any in-flight warm for `coreId`. */
  function invalidate(coreId) {
    if (typeof coreId !== "string" || !coreId) return;
    bumpGen(coreId);
    const job = warming.get(coreId);
    if (job) {
      job.cancelled = true;
      warming.delete(coreId);
      disposeClient(job.client);
    }
    evictSlot(coreId);
  }

  /** Disposes every parked slot and cancels every in-flight warm. */
  function invalidateAll() {
    for (const coreId of new Set([...slots.keys(), ...warming.keys()])) invalidate(coreId);
  }

  function disposeAll() {
    disposed = true;
    if (sweepTimer) { clearIntervalImpl(sweepTimer); sweepTimer = null; sweepTimerCadenceMs = null; }
    invalidateAll();
  }

  function has(coreId) { return slots.has(coreId) && isClientAlive(slots.get(coreId).client); }
  function isWarming(coreId) { return warming.has(coreId) && !warming.get(coreId).cancelled; }
  function stats() { return { parked: [...slots.keys()], warming: [...warming.keys()], maxIdle }; }

  return { park, take, warm, claim, invalidate, invalidateAll, disposeAll, sweepExpired, onPowerStateChanged, has, isWarming, stats, maxIdle };
}

module.exports = { createCorePool, DEFAULT_MAX_IDLE, DEFAULT_IDLE_TTL_MS, DEFAULT_BATTERY_IDLE_TTL_MS };
