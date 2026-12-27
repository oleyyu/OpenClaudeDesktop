// Auto-continue sessions interrupted when the app quits (or crashes / is force-quit),
// modeled after Claude Desktop 19.39161.1's quit-auto-resume mechanism (index.chunk-euc01kpa.js
// gje / runLaunchPass / maybeRunQuitAutoResume, index.chunk-hr7r23x5.js BSu / VSu / zSu / RCu).
//
// Does not import Electron so persistence, filtering, freeze-at-quit, crash promotion, and
// launch-pass scheduling are unit-testable (tests/quit-resume.test.mjs).
const fs = require("node:fs");
const path = require("node:path");

const STATE_VERSION = 1;
const STALE_AFTER_MS = 24 * 60 * 60 * 1000; // Claude Desktop zSu = 864e5
const LAUNCH_DELAY_MS = 1500;
const CRASH_LOOP_WINDOW_MS = 30 * 1000;
const MAX_RAPID_RESUMES = 3;

// Claude Desktop BSu (exact short prompt) and a short background-tasks counterpart (VSu).
const CONTINUE_PROMPT = "The app was quit while you were working. Please continue from where you left off.";
const CONTINUE_AGENTS_PROMPT = "The app was quit while your background tasks were working. Please resume them from where they left off.";

const SAFE_OPTION_KEYS = [
  "cwd",
  "model",
  "effort",
  "personality",
  "approvalPolicy",
  "approvalsReviewer",
  "sandboxPolicy",
  "collaborationMode",
  "serviceTier",
  "summary",
  "codeDesktop",
];

function cloneJson(value) {
  if (value === undefined) return undefined;
  try { return JSON.parse(JSON.stringify(value)); } catch { return undefined; }
}

function sanitizeTurnOptions(params) {
  if (!params || typeof params !== "object") return null;
  const out = {};
  for (const key of SAFE_OPTION_KEYS) {
    if (!Object.hasOwn(params, key) || params[key] === undefined) continue;
    const cloned = cloneJson(params[key]);
    if (cloned !== undefined) out[key] = cloned;
  }
  return Object.keys(out).length ? out : null;
}

function promptForEntry(entry) {
  return entry?.agentsOnly ? CONTINUE_AGENTS_PROMPT : CONTINUE_PROMPT;
}

function parentOf(thread) {
  return thread?.parentThreadId || thread?.source?.subAgent?.thread_spawn?.parent_thread_id || null;
}

function readStateFile(stateFile) {
  if (!stateFile) return {};
  try {
    const raw = JSON.parse(fs.readFileSync(stateFile, "utf8"));
    if (!raw || typeof raw !== "object" || raw.version !== STATE_VERSION || !raw.sessions || typeof raw.sessions !== "object" || Array.isArray(raw.sessions)) {
      return {};
    }
    return raw.sessions;
  } catch {
    return {};
  }
}

function writeStateFile(stateFile, sessions) {
  if (!stateFile) return;
  const dir = path.dirname(stateFile);
  fs.mkdirSync(dir, { recursive: true });
  const payload = JSON.stringify({ version: STATE_VERSION, sessions }, null, 2);
  const tmp = `${stateFile}.tmp`;
  fs.writeFileSync(tmp, payload, "utf8");
  fs.renameSync(tmp, stateFile);
}

function normalizeLoadedEntry(raw, now) {
  if (!raw || typeof raw !== "object") return null;
  const startedAt = Number.isFinite(raw.startedAt) ? raw.startedAt : now;
  const lastActivityAt = Number.isFinite(raw.lastActivityAt) ? raw.lastActivityAt : startedAt;
  // Entries without interruptedAt were active when the previous process exited unexpectedly (force-quit / crash).
  const isCrashOpenTurn = !Number.isFinite(raw.interruptedAt);
  const interruptedAt = isCrashOpenTurn ? lastActivityAt : raw.interruptedAt;
  if (now - interruptedAt > STALE_AFTER_MS) return null;
  return {
    coreId: typeof raw.coreId === "string" && raw.coreId ? raw.coreId : null,
    cwd: typeof raw.cwd === "string" && raw.cwd ? raw.cwd : null,
    turnOptions: sanitizeTurnOptions(raw.turnOptions),
    turnId: typeof raw.turnId === "string" && raw.turnId ? raw.turnId : null,
    startedAt,
    lastActivityAt,
    interruptedAt,
    agentsOnly: raw.agentsOnly === true,
    awaitingPerson: raw.awaitingPerson === true,
    reason: raw.reason === "quit" ? "quit" : (isCrashOpenTurn ? "open_turn" : "quit"),
    resumeCount: Number.isInteger(raw.resumeCount) && raw.resumeCount > 0 ? raw.resumeCount : 0,
    lastResumedAt: Number.isFinite(raw.lastResumedAt) ? raw.lastResumedAt : 0,
  };
}

/**
 * Tracks live turns/workflows in the current app run, persists open turns & quit-interrupted
 * records to `stateFile`, and runs a bounded launch pass when a core connects.
 */
function createQuitResume({
  stateFile,
  now = Date.now,
  setTimer = setTimeout,
  clearTimer = clearTimeout,
  getKnownSessionIds = () => [],
  isSessionActive = () => true,
  isLiveTurnRunning = () => true,
  isSessionIncognito = () => false,
  isAwaitingPerson = () => false,
  isBusy = () => false,
  getCurrentCoreId = () => null,
  skip = () => false,
  onError = () => {},
  onLog = () => {},
  launchDelayMs = LAUNCH_DELAY_MS,
} = {}) {
  const pending = new Map(); // threadId -> interrupted entry from a previous run
  const live = new Map(); // ownerThreadId -> active turn entry in this run
  const liveThreads = new Map(); // threadId -> ownerThreadId (tracks sub-agent child threads too)
  const workflows = new Map(); // runId -> threadId | null
  const modelWorkflows = new Map(); // key -> { threadId, background, turnId, survivesDisconnect }
  const parents = new Map(); // childThreadId -> parentThreadId
  const lastOptions = new Map(); // threadId -> { coreId, cwd, turnOptions }
  const resumeHistory = new Map(); // threadId -> { count, lastAt }
  const timers = new Map(); // coreId -> timeout handle
  const passTokens = new Map(); // coreId -> monotonic token
  let frozen = false;
  let dirtySaveTimer = null;

  const isSkipped = () => {
    try { return skip() === true; } catch { return false; }
  };

  const reportError = (error) => {
    try { onError(error); } catch {}
  };

  const log = (...args) => {
    try { onLog(...args); } catch {}
  };

  const knownSet = () => {
    try { return new Set(getKnownSessionIds() || []); } catch { return new Set(); }
  };

  const ownerOf = (id, known = knownSet()) => {
    if (typeof id !== "string" || !id) return null;
    for (let cur = id, depth = 0; cur && depth < 8; cur = parents.get(cur), depth++) {
      if (known.has(cur)) return cur;
    }
    return null;
  };

  function cancelDirtySave() {
    if (dirtySaveTimer !== null) {
      clearTimer(dirtySaveTimer);
      dirtySaveTimer = null;
    }
  }

  function buildPersistedSessions() {
    const out = {};
    for (const [id, entry] of pending) out[id] = entry;
    for (const [id, entry] of live) {
      if (isSessionIncognito(id)) continue;
      out[id] = {
        coreId: entry.coreId,
        cwd: entry.cwd,
        turnOptions: entry.turnOptions,
        turnId: entry.turnId,
        startedAt: entry.startedAt,
        lastActivityAt: entry.lastActivityAt,
        interruptedAt: null,
        agentsOnly: false,
        awaitingPerson: false,
        reason: "open_turn",
        resumeCount: entry.resumeCount || 0,
        lastResumedAt: entry.lastResumedAt || 0,
      };
    }
    return out;
  }

  function saveNow() {
    cancelDirtySave();
    if (isSkipped()) return;
    try { writeStateFile(stateFile, buildPersistedSessions()); } catch (error) { reportError(error); }
  }

  function scheduleSave(delayMs = 200) {
    if (isSkipped() || frozen || dirtySaveTimer !== null) return;
    dirtySaveTimer = setTimer(() => {
      dirtySaveTimer = null;
      saveNow();
    }, delayMs);
    dirtySaveTimer?.unref?.();
  }

  function load() {
    if (isSkipped()) return;
    const t = now();
    const rawSessions = readStateFile(stateFile);
    let dropped = false;
    for (const [id, raw] of Object.entries(rawSessions)) {
      const normalized = normalizeLoadedEntry(raw, t);
      if (!normalized) { dropped = true; continue; }
      pending.set(id, normalized);
      if (normalized.resumeCount > 0) {
        resumeHistory.set(id, { count: normalized.resumeCount, lastAt: normalized.lastResumedAt });
      }
    }
    if (dropped) saveNow();
  }

  function clearPending(id, { persist = true } = {}) {
    if (!pending.delete(id)) return false;
    if (persist) saveNow();
    return true;
  }

  function recordTurnStart(threadId, params, { coreId = null, cwd = null, isAutoResume = false, independentConnection = false } = {}) {
    if (frozen || isSkipped() || typeof threadId !== "string" || !threadId) return;
    if (isSessionIncognito(threadId)) return;
    const resolvedCore = typeof coreId === "string" && coreId ? coreId : (getCurrentCoreId() || null);
    const resolvedCwd = (typeof params?.cwd === "string" && params.cwd) || (typeof cwd === "string" && cwd) || null;
    const turnOptions = sanitizeTurnOptions(params);
    lastOptions.set(threadId, { coreId: resolvedCore, cwd: resolvedCwd, turnOptions });
    if (!isAutoResume) {
      // A user message (or new non-auto turn) supersedes any pending auto-resume for this session.
      resumeHistory.delete(threadId);
      clearPending(threadId, { persist: false });
    }
    const t = now();
    const hist = resumeHistory.get(threadId);
    const prev = live.get(threadId);
    live.set(threadId, {
      coreId: resolvedCore ?? prev?.coreId ?? null,
      cwd: resolvedCwd ?? prev?.cwd ?? null,
      turnOptions: turnOptions ?? prev?.turnOptions ?? null,
      turnId: prev?.turnId ?? null,
      startedAt: prev?.startedAt ?? t,
      lastActivityAt: t,
      resumeCount: hist?.count ?? 0,
      lastResumedAt: hist?.lastAt ?? 0,
      isAutoResume: Boolean(isAutoResume),
      independentConnection: Boolean(independentConnection) || prev?.independentConnection === true,
    });
    saveNow();
  }

  function observe(event) {
    if (frozen || !event || typeof event !== "object") return;
    if (event.kind === "workflow") {
      const run = event.run;
      if (!run || typeof run.id !== "string") return;
      if (run.status === "running") {
        workflows.set(run.id, typeof run.threadId === "string" && run.threadId ? run.threadId : null);
      } else {
        workflows.delete(run.id);
      }
      return;
    }
    if (event.kind === "connection" && !event.connected) {
      // Connection dropped during normal operation (not app quit): clear only entries bound to the local core connection,
      // preserving independent-connection sessions (e.g. Antigravity Cloud PTYs).
      let dirty = false;
      for (const [id, entry] of [...live.entries()]) {
        if (entry?.independentConnection) continue;
        live.delete(id);
        dirty = true;
      }
      for (const [tid, mappedOwner] of [...liveThreads.entries()]) {
        if (!live.has(mappedOwner)) liveThreads.delete(tid);
      }
      for (const [key, entry] of modelWorkflows) {
        if (!entry.survivesDisconnect) { modelWorkflows.delete(key); dirty = true; }
      }
      if (dirty) scheduleSave();
      return;
    }
    const p = event.params || {};
    if ((event.method === "thread/started" || event.method === "codeDesktop/thread/updated") && typeof p.thread?.id === "string") {
      const parent = parentOf(p.thread);
      if (typeof parent === "string" && parent) parents.set(p.thread.id, parent);
      return;
    }
    if (typeof p.threadId !== "string" || !p.threadId) return;

    if (event.method === "turn/started") {
      const owner = ownerOf(p.threadId);
      if (!owner || isSessionIncognito(owner)) return;
      const isChild = owner !== p.threadId;
      const t = now();
      const opts = lastOptions.get(owner);
      const hist = resumeHistory.get(owner);
      const existing = live.get(owner);
      const turnId = !isChild && typeof p.turn?.id === "string" && p.turn.id ? p.turn.id : (existing?.turnId ?? null);
      if (!isChild) clearPending(owner, { persist: false });
      liveThreads.set(p.threadId, owner);
      live.set(owner, {
        coreId: existing?.coreId ?? opts?.coreId ?? getCurrentCoreId() ?? null,
        cwd: existing?.cwd ?? opts?.cwd ?? null,
        turnOptions: existing?.turnOptions ?? opts?.turnOptions ?? null,
        turnId,
        startedAt: existing?.startedAt ?? t,
        lastActivityAt: t,
        resumeCount: hist?.count ?? existing?.resumeCount ?? 0,
        lastResumedAt: hist?.lastAt ?? existing?.lastResumedAt ?? 0,
        isAutoResume: existing?.isAutoResume === true,
        independentConnection: existing?.independentConnection === true,
      });
      saveNow();
      return;
    }

    if (event.method === "turn/completed") {
      const owner = ownerOf(p.threadId);
      const completedTurnId = typeof p.turn?.id === "string" && p.turn.id ? p.turn.id : null;
      let dirty = false;
      for (const [key, entry] of modelWorkflows) {
        if (entry.threadId === p.threadId && !entry.background && (!entry.turnId || !completedTurnId || entry.turnId === completedTurnId)) {
          modelWorkflows.delete(key);
        }
      }
      liveThreads.delete(p.threadId);
      let stillHasLiveThread = false;
      if (owner) {
        for (const mappedOwner of liveThreads.values()) {
          if (mappedOwner === owner) { stillHasLiveThread = true; break; }
        }
      }
      if (owner && !stillHasLiveThread) {
        if (live.delete(owner)) dirty = true;
      } else if (owner) {
        const entry = live.get(owner);
        if (entry) { entry.lastActivityAt = now(); scheduleSave(); }
      }
      if (dirty) saveNow();
      return;
    }

    if (event.method === "item/started" || event.method === "item/completed") {
      const owner = ownerOf(p.threadId);
      if (owner) {
        const entry = live.get(owner);
        if (entry) { entry.lastActivityAt = now(); scheduleSave(2000); }
      }
      const item = p.item;
      const run = item?.workflowRun;
      if (run && typeof run === "object" && typeof run.id === "string" && run.id) {
        const itemKey = typeof item.id === "string" && item.id ? item.id : run.id;
        const key = `model:${p.threadId}:${itemKey}`;
        const settledByItem = event.method === "item/completed" && !run.background && ["interrupted", "failed", "completed"].includes(item.status);
        if (run.status === "running" && !settledByItem) {
          const activeTurn = owner ? live.get(owner)?.turnId : null;
          const turnId = (typeof p.turnId === "string" && p.turnId) || (typeof item.turnId === "string" && item.turnId) || activeTurn || null;
          modelWorkflows.set(key, {
            threadId: p.threadId,
            background: run.background === true,
            survivesDisconnect: run.survivesDisconnect === true,
            turnId,
          });
        } else {
          modelWorkflows.delete(key);
        }
      }
    }
  }

  function turnStartFailed(threadId) {
    if (frozen || typeof threadId !== "string" || !threadId) return;
    if (live.delete(threadId)) saveNow();
  }

  function endLiveTurn(threadId) {
    if (frozen || typeof threadId !== "string" || !threadId) return false;
    const removed = live.delete(threadId);
    for (const [tid, mappedOwner] of [...liveThreads.entries()]) {
      if (tid === threadId || mappedOwner === threadId) liveThreads.delete(tid);
    }
    if (removed) saveNow();
    return removed;
  }

  function isLiveAutoResume(threadId) {
    return typeof threadId === "string" && live.get(threadId)?.isAutoResume === true;
  }

  function forgetSession(threadId) {
    if (typeof threadId !== "string" || !threadId) return;
    live.delete(threadId);
    for (const [tid, mappedOwner] of liveThreads) {
      if (tid === threadId || mappedOwner === threadId) liveThreads.delete(tid);
    }
    lastOptions.delete(threadId);
    resumeHistory.delete(threadId);
    if (pending.delete(threadId)) saveNow();
  }

  function freezeForQuit() {
    if (frozen) return;
    frozen = true;
    cancelDirtySave();
    for (const timer of timers.values()) clearTimer(timer);
    timers.clear();
    if (isSkipped()) return;

    const t = now();
    const known = knownSet();
    const activeTurnIds = new Set(live.keys());

    // Sessions with a live running turn.
    for (const [id, entry] of live) {
      if (!known.has(id) || isSessionIncognito(id) || !isSessionActive(id) || !isLiveTurnRunning(id)) continue;
      pending.set(id, {
        coreId: entry.coreId ?? getCurrentCoreId() ?? null,
        cwd: entry.cwd ?? null,
        turnOptions: sanitizeTurnOptions(entry.turnOptions),
        turnId: entry.turnId ?? null,
        startedAt: entry.startedAt ?? t,
        lastActivityAt: entry.lastActivityAt ?? t,
        interruptedAt: t,
        agentsOnly: false,
        awaitingPerson: Boolean(isAwaitingPerson(id)),
        reason: "quit",
        resumeCount: entry.resumeCount || 0,
        lastResumedAt: entry.lastResumedAt || 0,
      });
    }

    // Sessions with running background workflows only (no active foreground turn).
    const workflowOwners = new Set();
    for (const threadId of workflows.values()) {
      const owner = ownerOf(threadId, known);
      if (owner) workflowOwners.add(owner);
    }
    for (const entry of modelWorkflows.values()) {
      const owner = ownerOf(entry.threadId, known);
      if (owner) workflowOwners.add(owner);
    }
    for (const id of workflowOwners) {
      if (activeTurnIds.has(id) || !known.has(id) || isSessionIncognito(id) || !isSessionActive(id)) continue;
      const opts = lastOptions.get(id);
      const hist = resumeHistory.get(id);
      pending.set(id, {
        coreId: opts?.coreId ?? getCurrentCoreId() ?? null,
        cwd: opts?.cwd ?? null,
        turnOptions: sanitizeTurnOptions(opts?.turnOptions),
        turnId: null,
        startedAt: t,
        lastActivityAt: t,
        interruptedAt: t,
        agentsOnly: true,
        awaitingPerson: Boolean(isAwaitingPerson(id)),
        reason: "quit",
        resumeCount: hist?.count ?? 0,
        lastResumedAt: hist?.lastAt ?? 0,
      });
    }

    // Write only the finalized pending map (do not double-count live entries).
    try {
      const out = {};
      for (const [id, entry] of pending) out[id] = entry;
      writeStateFile(stateFile, out);
    } catch (error) {
      reportError(error);
    }
  }

  function candidatesForCore(coreId) {
    const t = now();
    const list = [];
    for (const [id, entry] of pending) {
      if (coreId && entry.coreId && entry.coreId !== coreId) continue;
      if (coreId && !entry.coreId && (coreId === "cowork" || coreId === "antigravity-cloud")) continue;
      if (!isSessionActive(id) || isSessionIncognito(id)) {
        pending.delete(id);
        continue;
      }
      if (t - entry.interruptedAt > STALE_AFTER_MS) {
        log(`[quit-resume] skipping stale session ${id}`);
        pending.delete(id);
        continue;
      }
      if (entry.awaitingPerson) {
        log(`[quit-resume] skipping ${id} (awaiting user input/approval at quit)`);
        pending.delete(id);
        continue;
      }
      if (entry.resumeCount >= MAX_RAPID_RESUMES && t - entry.lastResumedAt < CRASH_LOOP_WINDOW_MS) {
        log(`[quit-resume] skipping ${id} (rapid resume limit reached)`);
        pending.delete(id);
        continue;
      }
      list.push([id, entry]);
    }
    saveNow();
    list.sort((a, b) => (b[1].lastActivityAt ?? 0) - (a[1].lastActivityAt ?? 0));
    return list;
  }

  async function runLaunchPass({ coreId, resumeSession, canContinue = () => true } = {}) {
    if (frozen || isSkipped() || typeof resumeSession !== "function") return { resumed: [], skipped: [] };
    const candidates = candidatesForCore(coreId);
    const resumed = [];
    const skipped = [];
    for (const [id, entry] of candidates) {
      if (frozen || !canContinue()) break;
      if (live.has(id) || isBusy(id)) {
        pending.delete(id);
        saveNow();
        skipped.push({ id, reason: "busy" });
        continue;
      }
      const t = now();
      // Remove before sending so a crash mid-send never triggers a duplicate prompt.
      pending.delete(id);
      const nextCount = t - (entry.lastResumedAt || 0) < CRASH_LOOP_WINDOW_MS ? (entry.resumeCount || 0) + 1 : 1;
      resumeHistory.set(id, { count: nextCount, lastAt: t });
      saveNow();

      const prompt = promptForEntry(entry);
      try {
        const result = await resumeSession(id, entry, prompt);
        if (result && result.resumed === false) {
          if (result.retryable) {
            pending.set(id, entry);
            saveNow();
          }
          skipped.push({ id, reason: result.reason || "declined" });
          log(`[quit-resume] skipped ${id} (${result.reason || "declined"})`);
        } else {
          resumed.push(id);
          log(`[quit-resume] resumed ${id} (core=${coreId || entry.coreId || "default"}, agentsOnly=${entry.agentsOnly})`);
        }
      } catch (error) {
        reportError(error);
        skipped.push({ id, reason: "error", error: error?.message ?? String(error) });
        log(`[quit-resume] failed for ${id}: ${error?.message ?? error}`);
      }
    }
    return { resumed, skipped };
  }

  function scheduleLaunchPass({ coreId, resumeSession, canContinue = () => true, delayMs = launchDelayMs } = {}) {
    if (frozen || isSkipped() || !pending.size) return;
    const key = coreId || "default";
    const existing = timers.get(key);
    if (existing !== undefined) {
      clearTimer(existing);
      timers.delete(key);
    }
    const token = (passTokens.get(key) || 0) + 1;
    passTokens.set(key, token);
    const timer = setTimer(() => {
      timers.delete(key);
      if (frozen || passTokens.get(key) !== token || !canContinue()) return;
      void runLaunchPass({ coreId, resumeSession, canContinue });
    }, Math.max(0, delayMs));
    timer?.unref?.();
    timers.set(key, timer);
  }

  function dispose() {
    cancelDirtySave();
    for (const timer of timers.values()) clearTimer(timer);
    timers.clear();
  }

  return {
    load,
    observe,
    recordTurnStart,
    turnStartFailed,
    endLiveTurn,
    isLiveAutoResume,
    forgetSession,
    freezeForQuit,
    runLaunchPass,
    scheduleLaunchPass,
    pendingIds: () => [...pending.keys()],
    liveIds: () => [...live.keys()],
    dispose,
  };
}

module.exports = {
  createQuitResume,
  sanitizeTurnOptions,
  promptForEntry,
  CONTINUE_PROMPT,
  CONTINUE_AGENTS_PROMPT,
  STALE_AFTER_MS,
  LAUNCH_DELAY_MS,
  MAX_RAPID_RESUMES,
  CRASH_LOOP_WINDOW_MS,
};
