// Undo rewind (official 18.57950.2 ce21b32e2 pA/CR undoRewind, c1c1ec7b9 XJ "Rewound here" / "Undo rewind"): a Code
// rewind the user can take back until the next message is sent.
//
// None of the cores can bring reverted turns back (Codex thread/revert rewrites the durable history; DeepSeek's rewind
// shadows the turns in its append-only log; OpenCode 2.x clears a staged revert only by putting the files back too), so
// the conversation half of an undoable rewind is *held* here instead of sent: the core keeps every turn, and the app
// shows the session as rewound until either
//   - Undo rewind: the hold is dropped and the turns are shown again (files stay as they are: nothing was done to them);
//   - anything that would let the agent read the conversation (a message, a fork, a compaction, a review, a side
//     question, a goal, a command, an export…): the held cut is sent first (thread/revert beforeTurnId), so the agent
//     never answers from the turns the user took out. That is the moment the official marker's "Undo works until you
//     send your next message" names.
// Holds are kept per session in config.rewindUndo {[threadId]: {beforeTurnId, hiddenTurnIds, at, text}}, so a window
// reload or an app restart shows the same rewound session (the core still has the turns; reads are filtered).
//
// The hold is applied where every request to a core goes through (CodexClient.prototype.request): the renderer's
// RPCs, the side-chat and session-operations forks, background turns. Reads of a held session (thread/read,
// thread/resume, thread/turns/list, thread/items/list) answer without the held turns.
//
// A turn the core starts by itself while a hold is open (a background task finishing) has the held turns in its
// context: the hold is dropped ('turn') and the renderer shows the whole conversation again. The app avoids that case by
// not holding a rewind while the session has background work (main.cjs slash-rewind).

/** Requests that let the agent read (or extend) the conversation: the held cut is sent before them. */
const COMMIT_METHODS = new Set([
  "turn/start", "turn/steer", "thread/queue/add", "thread/fork", "thread/compact/start", "review/start", "thread/revert",
  "thread/rollback", "codeDesktop/sideQuestion", "codeDesktop/commands/execute", "thread/goal/set", "thread/shellCommand",
  "thread/inject_items", "codeDesktop/sessionLog/export", "codeDesktop/thread/move",
]);
/** Reads answered without the held turns. */
const FILTER_METHODS = new Set(["thread/read", "thread/resume", "thread/turns/list", "thread/items/list"]);
const TURN_PAGE = 50, MAX_PAGES = 200;

const isRecord = (value) => !!value && typeof value === "object" && !Array.isArray(value);

/** The turns of a read without the held ones (a copy; the input is never changed). */
function withoutTurns(turns, hidden) {
  return Array.isArray(turns) ? turns.filter((turn) => !hidden.has(turn?.id)) : turns;
}

/** A read's answer as the session shows while `hold` is open. */
function filterResult(method, params, result, hold) {
  if (!hold || !isRecord(result)) return result;
  const hidden = new Set(hold.hiddenTurnIds);
  if (method === "thread/read" || method === "thread/resume") {
    let next = result;
    if (Array.isArray(result.thread?.turns)) next = { ...next, thread: { ...result.thread, turns: withoutTurns(result.thread.turns, hidden) } };
    if (Array.isArray(result.initialTurnsPage?.data)) next = { ...next, initialTurnsPage: { ...result.initialTurnsPage, data: withoutTurns(result.initialTurnsPage.data, hidden) } };
    return next;
  }
  if (method === "thread/turns/list" && Array.isArray(result.data)) return { ...result, data: withoutTurns(result.data, hidden) };
  if (method === "thread/items/list" && Array.isArray(result.data)) {
    if (typeof params?.turnId === "string" && hidden.has(params.turnId)) return { ...result, data: [], nextCursor: null };
    return { ...result, data: result.data.filter((entry) => !hidden.has(entry?.turnId)) };
  }
  return result;
}

/** The ids of `beforeTurnId` and every later turn, newest first pages of thread/turns/list. null: not found. */
async function turnsFrom(request, threadId, beforeTurnId) {
  const ids = [];
  let cursor = null, pages = 0;
  do {
    const page = await request("thread/turns/list", { threadId, limit: TURN_PAGE, sortDirection: "desc", itemsView: "notLoaded", ...(cursor ? { cursor } : {}) });
    for (const turn of Array.isArray(page?.data) ? page.data : []) {
      if (!turn?.id) continue;
      if (turn.status === "inProgress") throw new Error("Wait for the current turn to finish before rewinding.");
      ids.push(turn.id);
      if (turn.id === beforeTurnId) return ids.reverse();
    }
    cursor = page?.nextCursor ?? null;
  } while (cursor && ++pages < MAX_PAGES);
  return null;
}

const unsupported = (error) => Number(error?.code) === -32601 || /not supported yet|method not found/i.test(error?.message ?? "");
const turnGone = (error) => /unknown (before)?turn|unknown beforeTurnId|nothing to rewind/i.test(error?.message ?? "");

let active = null, originalRequest = null;

/**
 * @param {object} deps
 * @param {() => object} deps.getConfig
 * @param {() => void} deps.save
 * @param {(event: object) => void} deps.emit  {kind: 'rewind-undo', threadId, hold: view|null, reason}
 * @param {(threadId: string) => void} [deps.onCommitted]  after the held cut reached the core
 * @param {(line: string) => void} [deps.log]
 */
function createRewindUndo({ getConfig, save, emit, onCommitted = () => {}, log = () => {} }) {
  const commits = new Map();
  const holds = () => {
    const config = getConfig();
    if (!isRecord(config.rewindUndo)) config.rewindUndo = {};
    return config.rewindUndo;
  };
  const view = (threadId) => {
    const hold = holds()[threadId];
    return hold ? { threadId, beforeTurnId: hold.beforeTurnId, at: hold.at, turns: hold.hiddenTurnIds.length } : null;
  };
  function drop(threadId, reason) {
    if (!holds()[threadId]) return false;
    delete holds()[threadId];
    save();
    emit({ kind: "rewind-undo", threadId, hold: null, reason });
    return true;
  }
  /** The held cut, sent to the core through `send` (the unwrapped request). Shared while it runs. */
  function commit(threadId, send) {
    const running = commits.get(threadId);
    if (running) return running;
    const hold = holds()[threadId];
    if (!hold) return Promise.resolve(false);
    const promise = (async () => {
      try {
        await send("thread/revert", { threadId, beforeTurnId: hold.beforeTurnId });
      } catch (error) {
        // The core no longer has the turn (its history changed elsewhere): nothing is left to cut.
        if (!turnGone(error)) throw error;
        log(`rewind hold ${threadId}: ${error?.message ?? error}`);
      }
      if (holds()[threadId] === hold) drop(threadId, "sent");
      try { onCommitted(threadId); } catch {}
      return true;
    })().finally(() => { if (commits.get(threadId) === promise) commits.delete(threadId); });
    commits.set(threadId, promise);
    return promise;
  }
  const controller = {
    get: view,
    list: () => Object.keys(holds()).filter((id) => getConfig().threadIds?.includes?.(id)).map(view),
    has: (threadId) => !!holds()[threadId],
    committing: (threadId) => commits.has(threadId),
    filter: (method, params, result) => FILTER_METHODS.has(method) ? filterResult(method, params, result, holds()[params?.threadId]) : result,
    drop,
    /**
     * Hold a rewind of `threadId` to before `beforeTurnId` (`request`: the core's request, the hold's reads go through
     * it unfiltered). An earlier hold of the session is sent first.
     */
    async hold(request, threadId, beforeTurnId, { text = "" } = {}) {
      if (holds()[threadId]) await commit(threadId, request);
      const hiddenTurnIds = await turnsFrom(request, threadId, beforeTurnId);
      if (!hiddenTurnIds) throw new Error("This session changed. Reopen it before rewinding.");
      holds()[threadId] = { beforeTurnId, hiddenTurnIds, at: Date.now(), text: String(text ?? "").slice(0, 20000) };
      save();
      const shown = view(threadId);
      emit({ kind: "rewind-undo", threadId, hold: shown, reason: "held" });
      return shown;
    },
    /** Send a held cut now (before a request that reads the conversation). */
    commit,
    /**
     * Undo rewind: 'undone' (the turns are shown again), 'sent' (a message went out after the rewind: nothing to undo),
     * 'gone' (the core no longer has the turns the rewind took out).
     */
    async undo(request, threadId) {
      if (commits.has(threadId)) return { outcome: "sent" };
      const hold = holds()[threadId];
      if (!hold) return { outcome: "sent" };
      let found = null;
      try { found = await turnsFrom(request, threadId, hold.beforeTurnId); }
      catch (error) { if (!unsupported(error)) throw error; found = hold.hiddenTurnIds; }
      if (commits.has(threadId) || holds()[threadId] !== hold) return { outcome: "sent" };
      if (!found) { drop(threadId, "gone"); return { outcome: "gone" }; }
      drop(threadId, "undone");
      return { outcome: "undone", text: hold.text };
    },
    /** A core notification: a turn the core started itself ends the hold; a deleted session drops it. */
    observe(event) {
      if (event?.kind !== "notification") return;
      const id = event.params?.threadId;
      if (typeof id !== "string" || !holds()[id] || commits.has(id)) return;
      if (event.method === "turn/started") drop(id, "turn");
      else if (event.method === "thread/deleted") drop(id, "deleted");
    },
  };
  return controller;
}

/**
 * Put `controller` in the request path of every client of this class: COMMIT_METHODS of a held session wait for the
 * held cut; FILTER_METHODS answer without the held turns; turn/started notifications reach observe().
 */
function installRewindUndo(ClientClass, controller) {
  active = controller;
  const proto = ClientClass.prototype;
  if (proto.__rewindUndoInstalled) return;
  proto.__rewindUndoInstalled = true;
  const request = proto.request, emit = proto.emit;
  originalRequest = request;
  proto.request = function rewindUndoRequest(method, params, ...rest) {
    const id = params?.threadId;
    if (!active || typeof id !== "string" || !active.has(id)) return request.call(this, method, params, ...rest);
    if (COMMIT_METHODS.has(method)) {
      const connection = rest[1];
      return active.commit(id, (m, p) => request.call(this, m, p, 120000, connection)).then(() => request.call(this, method, params, ...rest));
    }
    if (FILTER_METHODS.has(method)) return request.call(this, method, params, ...rest).then((result) => active ? active.filter(method, params, result) : result);
    return request.call(this, method, params, ...rest);
  };
  proto.emit = function rewindUndoEmit(name, event, ...rest) {
    if (name === "event" && active) { try { active.observe(event); } catch {} }
    return emit.call(this, name, event, ...rest);
  };
}

/** The unwrapped request (no hold applied), for the hold's own reads and its cut. */
function rawRequest(client) {
  return (method, params, timeout = 120000, connection) => (originalRequest ?? Object.getPrototypeOf(client).request).call(client, method, params, timeout, connection);
}

module.exports = { createRewindUndo, installRewindUndo, rawRequest, filterResult, COMMIT_METHODS, FILTER_METHODS };
