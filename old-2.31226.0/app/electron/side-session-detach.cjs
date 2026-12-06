// port-v01 (0.3 → 0.1, code lane): moving a nested side session to the top level, the host side of the nested sessions
// question's "Archive / Delete only this one" (0.3 btw-sessions.cjs detach, 2.42304.0 index.chunk-CFJssAFf.js
// detachFromParent). 0.1 nests a side session under its parent by sessionMetadata[id].spawnedFrom {sessionId,
// sideSession: true} (sidebar-model.js sideParent) until lineageDetached; this sets that flag. No session: "Session not
// found."; no lineage (or already detached): ignored; a side session sharing its parent's checkout is refused with the
// original message; an archived child is refused, as the official menu never offers it. Pure over the config object;
// main.cjs sidebar-state "detach-side-session" saves and broadcasts the result.
function detachSideSession(config, sessionId) {
  if (typeof sessionId !== "string" || !sessionId) throw new Error("Invalid side session.");
  const active = config.threadIds ?? [], archived = config.archivedThreadIds ?? [];
  if (![...active, ...archived].includes(sessionId)) throw new Error("Session not found.");
  const meta = config.sessionMetadata?.[sessionId];
  const from = meta?.spawnedFrom;
  if (!from || from.sideSession !== true || typeof from.sessionId !== "string" || meta.lineageDetached === true) return { status: "ignored", sessionId };
  if (from.sharedCheckout === true) throw new Error("A session that shares its parent's checkout can't be moved to top level.");
  if (archived.includes(sessionId)) throw new Error("Open an active session first.");
  const next = { ...meta, lineageDetached: true };
  config.sessionMetadata[sessionId] = next;
  return { status: "detached", sessionId, sessionMetadata: next };
}
module.exports = { detachSideSession };
