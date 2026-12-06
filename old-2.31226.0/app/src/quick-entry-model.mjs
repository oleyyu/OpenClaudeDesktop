// Quick Entry's renderer side on 0.1 (electron/quick-entry "quick-entry-submit", ported from 0.3 main.jsx quickEntrySubmit /
// deliverQuickEntry by way of the 0.2 port): pure parts, no React. A submitted prompt goes to a new session (no
// sessionId), or to a recent session, which first has to open and finish loading in this window. 0.1's send() reads
// the composer, so the prompt is delivered through it: once the target is open, the prompt becomes the draft and
// send() runs on it. A composer that already holds a draft or attachments is never sent along with it: the prompt is
// added to that draft instead (and the "wasn't sent" toast says so). A prompt that cannot be delivered within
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

/** Whether a pending prompt can be delivered now: its target (the chosen session, or the new-session page) is open
 *  and loaded, nothing is sending, the core is connected. */
export function quickEntryReady(pending, { current = null, loading = false, sending = false, connected = false } = {}) {
  if (!pending) return false;
  if ((current ?? null) !== pending.sessionId || loading) return false;
  return !sending && connected === true;
}

/** Whether the open composer is empty, so the prompt can be sent through it without taking anything else along. */
export function quickEntryComposerFree({ draft = "", attachments = [] } = {}) {
  return !String(draft ?? "").trim() && !(Array.isArray(attachments) && attachments.length);
}

/** The draft a prompt that was not sent leaves behind: the prompt itself, or after the draft already there. */
export function quickEntryLeftDraft(draft, text) {
  const kept = String(draft ?? "");
  if (!kept.trim()) return text;
  return kept.includes(text) ? kept : `${kept.replace(/\s+$/, "")}\n\n${text}`;
}

/** How long the pending prompt may still wait before it is given up. */
export function quickEntryWaitLeft(pending, now = Date.now()) {
  return Math.max(0, QUICK_ENTRY_WAIT_MS - (now - (pending?.at ?? now)));
}
