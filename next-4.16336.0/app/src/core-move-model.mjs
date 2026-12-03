// Moving a Code session to another agent core (multi-core sidebar: drag a row onto a core in the drop panel, or the row
// menu's "Continue in"). Use case: Codex is out of quota, so the conversation carries on in DeepSeek with its history.
// The original stays where it was, untouched; the target gets a new session holding the history (chat-import's
// strategies: the core's native import, Codex's inject, else a handoff in the system prompt).
//
// Steps, each on the core it needs (OpenClaude runs one core at a time, main.cjs `client`):
//   1. capture  on the session's own core: main reads it (chat-import "capture": thread/read with its turns) and holds it;
//   2. import   on the target core: chat-import "import" {capture, target} makes the new session (one job per jobId);
//   3. open     the new session.
// Selecting a core may reload the window (main.jsx switchCore: the assistant's name changes), so the move in progress
// waits in sessionStorage (PENDING_MOVE_KEY, tagged with the page load that saved it) and the next page load's init
// carries on from the step it reached (runCoreMove with the saved entry).
import { t } from "../electron/i18n/index.mjs";
import { pageLoadId } from "./foreign-sessions-model.mjs";

export const PENDING_MOVE_KEY = "openclaude.coreMove.pending";
// A pending move older than this (a switch that never came back) is dropped instead of run by surprise.
export const PENDING_MOVE_TTL = 3 * 60 * 1000;
export const NEEDS_CORE_SWITCH = "needs-core-switch";
// How far (px) a press on a session row travels before it counts as a drag and the core drop panel opens.
export const MOVE_DRAG_THRESHOLD = 6;

const text = (value) => (typeof value === "string" ? value : "");

/** A fresh job id for one move (main runs one import per id). */
export function newMoveJobId() {
  const random = globalThis.crypto?.randomUUID?.();
  return `move-${random || `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`}`;
}

/**
 * A new move: session `id` of core `from` to core `to`; `model` the target's model the new session runs on (a core whose
 * catalog spans providers, OpenCode: picked from its provider › model menu), null for the target's own default.
 */
export function newMove({ id, from, to, toName = null, title = null, model = null, modelName = null }, { now = Date.now(), pageLoad = pageLoadId() } = {}) {
  const picked = text(model) && text(model).length <= 200 ? model : null;
  return { id, from, to, toName: text(toName) || null, title: text(title) || null, model: picked, modelName: picked ? text(modelName) || null : null,
    jobId: newMoveJobId(), captureId: null, at: now, pageLoad };
}

/** Keeps the move to carry on after a core switch reloads the window. */
export function savePendingMove(storage, move, { now = Date.now(), pageLoad = pageLoadId() } = {}) {
  try { storage?.setItem(PENDING_MOVE_KEY, JSON.stringify({ ...move, at: now, pageLoad })); } catch { /* no storage: the move only finishes without a reload */ }
}

/** Drops the pending move (finished, failed, or carried on by the page that saved it). */
export function clearPendingMove(storage) {
  try { storage?.removeItem(PENDING_MOVE_KEY); } catch { /* none */ }
}

/**
 * The move a previous page load left (removed as it is read); null when there is none, it is malformed or stale, or it
 * belongs to this page load (its own runCoreMove still runs it).
 */
export function takePendingMove(storage, { now = Date.now(), pageLoad = pageLoadId(), ttl = PENDING_MOVE_TTL } = {}) {
  let raw = null;
  try { raw = storage?.getItem(PENDING_MOVE_KEY) ?? null; } catch { return null; }
  if (!raw) return null;
  let entry = null;
  try { entry = JSON.parse(raw); } catch { entry = null; }
  if (entry && pageLoad && entry.pageLoad === pageLoad) return null;
  clearPendingMove(storage);
  if (!entry || typeof entry !== "object" || !text(entry.id) || !text(entry.from) || !text(entry.to) || !text(entry.jobId) || entry.from === entry.to) return null;
  if (!Number.isFinite(entry.at) || now - entry.at > ttl || entry.at - now > 60000) return null;
  return entry;
}

/** The step a move is at on the core that runs now. */
export function moveStep(move, running) {
  if (!move) return null;
  if (!move.captureId) return running === move.from ? "capture" : "switch-from";
  return running === move.to ? "import" : "switch-to";
}

// A core that didn't start: its connection error (main's sentence) rides along as the toast's detail.
const switchFailed = (name, detail = null) => Object.assign(new Error(t("Couldn’t switch to {core} to continue this conversation.", { core: name })), text(detail) ? { detail } : {});
const errorCode = (value) => (typeof value?.code === "string" ? value.code : null);

/**
 * Runs a move from the step it is at until it is done or a core switch reloads the window.
 * @param {object} input
 * @param {object} input.move newMove's entry, or the one takePendingMove gave back
 * @param {string} input.running the core that runs now
 * @param {(action: string, params: object) => Promise<any>} input.call desktop:call
 * @param {(id: string, options?: {requireConnected?: boolean}) => Promise<{b?: object, reload?: boolean}>} input.switchCore main.jsx
 *   switchCore. A move asks for a core that connected (a core that doesn't start never reloads the window), and when the
 *   move fails after a switch the core this page ran on is selected again, so a failed move leaves the user where they were.
 * @param {(id: string) => string} [input.nameOf] a core's display name
 * @param {(step: string, move: object) => void} [input.onStep] progress ("switch-from" | "capture" | "switch-to" | "import")
 * @returns {Promise<{pending: true} | {threadId: string, strategy: string | null, warnings: string[], trimmed: object | null,
 *   redacted: number, sessionMetadata: object | null, move: object}>}
 */
export async function runCoreMove({ move, running, call, switchCore, storage = null, nameOf = (id) => id, onStep = null, now = () => Date.now(), pageLoad = pageLoadId() }) {
  const home = running;
  let entry = { ...move }, core = running, switchesTo = 0, selected = null;
  const switchTo = async (id) => {
    savePendingMove(storage, entry, { now: now(), pageLoad });
    selected = id;
    const switched = await switchCore(id, { requireConnected: true });
    if (switched?.reload) return true;
    core = id; // selected, whether or not it started
    if (!switched?.b?.connected) throw switchFailed(nameOf(id), switched?.b?.error);
    return false;
  };
  try {
    for (let guard = 0; guard < 6; guard++) {
      const step = moveStep(entry, core);
      onStep?.(step, entry);
      if (step === "switch-from") { if (await switchTo(entry.from)) return { pending: true }; continue; }
      if (step === "switch-to") {
        // Main still runs another core right after this move selected the target (it answers as another core): stop
        // instead of restarting cores in a loop.
        if (++switchesTo > 2) throw switchFailed(nameOf(entry.to));
        if (await switchTo(entry.to)) return { pending: true };
        continue;
      }
      if (step === "capture") {
        const captured = await call("chat-import", { op: "capture", threadId: entry.id, coreName: nameOf(entry.from) });
        if (!text(captured?.captureId)) throw new Error(t("The conversation couldn’t be imported."));
        entry = { ...entry, captureId: captured.captureId, title: entry.title || text(captured.title) || null };
        continue;
      }
      // import
      const result = await call("chat-import", { op: "import", capture: entry.captureId, target: entry.to, jobId: entry.jobId, pageLoad });
      if (errorCode(result) === NEEDS_CORE_SWITCH) {
        // The core changed under us (another window switched it): select the target once more.
        core = text(result.core) || null;
        if (core === entry.to) throw switchFailed(nameOf(entry.to));
        continue;
      }
      if (!text(result?.threadId)) throw new Error(t("The conversation couldn’t be imported."));
      clearPendingMove(storage);
      return { threadId: result.threadId, strategy: result.strategy ?? null, warnings: Array.isArray(result.warnings) ? result.warnings.filter((w) => typeof w === "string" && w) : [],
        trimmed: result.trimmed && typeof result.trimmed === "object" ? result.trimmed : null, redacted: Number.isInteger(result.redacted) ? result.redacted : 0,
        sessionMetadata: result.sessionMetadata && typeof result.sessionMetadata === "object" ? result.sessionMetadata : null, move: entry };
    }
    throw switchFailed(nameOf(entry.to));
  } catch (error) {
    clearPendingMove(storage);
    // Back to the core this page ran on when a switch left another one selected (it never reloads: this page's copy
    // already names that core's assistant). Best effort: the move's own error is what the user reads.
    if (text(home) && selected && selected !== home) await Promise.resolve().then(() => switchCore(home)).catch(() => null);
    throw error;
  }
}

/**
 * The cores a session can move to: every installed core but its own, in the cores list's order, with names.
 * @param {{cores?: Array<{id: string, name?: string, installed?: boolean}>}} listing call("cores", {op:"list"})
 */
export function moveTargets(listing, fromCore, nameOf = (id) => id) {
  const rows = Array.isArray(listing?.cores) ? listing.cores : [];
  return rows.filter((row) => row && typeof row.id === "string" && row.id && row.installed === true && row.id !== fromCore)
    .map((row) => ({ id: row.id, name: text(row.name) || nameOf(row.id) }));
}

/** The status line while a move runs. */
export function moveStatusText(step, move, nameOf = (id) => id) {
  const to = move?.toName || nameOf(move?.to);
  if (step === "switch-from") return t("Opening {core} to read this conversation…", { core: nameOf(move?.from) });
  if (step === "capture") return t("Reading the conversation…");
  return t("Moving the conversation to {core}…", { core: to });
}
