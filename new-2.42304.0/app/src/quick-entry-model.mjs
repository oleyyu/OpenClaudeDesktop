// Quick Entry's renderer side (electron/quick-entry "quick-entry-submit", ported from 0.3 main.jsx quickEntrySubmit /
// deliverQuickEntry): pure parts, no React. A submitted prompt goes to a new session (no sessionId), or to a recent
// session, which first has to open and finish loading in this window. A prompt that cannot be delivered within
// QUICK_ENTRY_WAIT_MS (the session never opened, the core is not connected) is given up and lands in the composer.
export const QUICK_ENTRY_MIN_PROMPT = 3; // window.cjs MIN_PROMPT (ngi: trimmed length > 2)
export const QUICK_ENTRY_WAIT_MS = 15000;

/** The event's prompt and target, or null for one that carries nothing to send. */
export function quickEntryRequest(payload, now = Date.now()) {
  const text = typeof payload?.text === "string" ? payload.text : "";
  if (text.trim().length < QUICK_ENTRY_MIN_PROMPT) return null;
  const sessionId = typeof payload.sessionId === "string" && payload.sessionId ? payload.sessionId : null;
  return { text, sessionId, at: now };
}

/** Whether a pending prompt can be sent now: its session is open and loaded, nothing is sending, the core is connected. */
export function quickEntryReady(pending, { current = null, loading = false, sending = false, connected = false } = {}) {
  if (!pending) return false;
  if (pending.sessionId !== null && (current !== pending.sessionId || loading)) return false;
  return !sending && connected === true;
}

/** How long the pending prompt may still wait before it is given up. */
export function quickEntryWaitLeft(pending, now = Date.now()) {
  return Math.max(0, QUICK_ENTRY_WAIT_MS - (now - (pending?.at ?? now)));
}

/** sendMessage's demonstration option for the prompt (the watch-record path: one text input, its own title). */
export function quickEntryTurn(text, sessionId, title) {
  return { demonstration: { input: [{ type: "text", text, text_elements: [] }], title, newSession: sessionId === null } };
}
