// 0.3 → 0.1 port: closing a split side that holds an unsent new-session draft asks first (0.3 source-discard-draft.jsx,
// 3.6556.2 shared-16 bv / V_ / U_ / W_ / H_). Pure: the pending question, its copy, the split sides' draft readers and
// closeSplitSide; source-discard-draft.jsx draws the question with this generation's dialog.
import { t } from "../electron/i18n/index.mjs";

let pending = null;
const listeners = new Set();
const emit = () => { for (const listener of [...listeners]) listener(); };
export const subscribeDiscardDraft = (listener) => { listeners.add(listener); return () => listeners.delete(listener); };
export const pendingDiscardDraft = () => pending;

/** U_: the description's preview of the draft text (whitespace folded, 60 characters then "…"). */
export function draftPreview(text) {
  const folded = String(text).replace(/\s+/g, " ").trim();
  return folded.length > 60 ? `${folded.slice(0, 60)}…` : folded;
}

/** W_(text, noun = "session"): resolves "cancel" | "start" | "discard". A newer question settles the open one with "cancel";
 * noun null offers no Start. */
export function askDiscardDraft(text, noun = "session") {
  return new Promise((resolve) => {
    const older = pending;
    pending = { preview: text ? draftPreview(text) : undefined, noun, resolve };
    emit();
    older?.resolve("cancel");
  });
}
/** Answer the open question. */
export function settleDiscardDraft(entry, answer) {
  if (pending !== entry) return;
  pending = null;
  emit();
  entry.resolve(answer);
}

/** H_: the description for the request. */
export function discardDraftDescription({ preview, noun }) {
  if (preview) return noun === null ? t("“{preview}” hasn’t been sent. Opening another session here will discard it.", { preview })
    : noun === "task" ? t("“{preview}” hasn’t been sent. Start a task from it, or discard it?", { preview })
      : t("“{preview}” hasn’t been sent. Start a session from it, or discard it?", { preview });
  return noun === null ? t("This draft hasn’t been sent. Opening another session here will discard it.")
    : noun === "task" ? t("This draft hasn’t been sent. Start a task from it, or discard it?")
      : t("This draft hasn’t been sent. Start a session from it, or discard it?");
}

// side → () => {text, start(), discard()} | null (gv over that side's new-session draft).
const sideDrafts = new Map();
/** A split side's draft reader; returns the unregister. */
export function registerSplitDraft(side, read) {
  sideDrafts.set(side, read);
  return () => { if (sideDrafts.get(side) === read) sideDrafts.delete(side); };
}
/**
 * bv for a split side: close at once when the side holds no unsent draft; otherwise ask. "start" sends the draft from
 * that side and keeps it open; "discard" clears it and closes. Resolves whether the side closed.
 */
export async function closeSplitSide(index, close) {
  const draft = sideDrafts.get(index)?.() ?? null;
  if (!draft) { close(index); return true; }
  switch (await askDiscardDraft(draft.text || undefined)) {
    case "start": draft.start(); return false;
    case "discard": draft.discard(); close(index); return true;
    default: return false;
  }
}

/** gv over the host composer: the draft page's unsent text (trimmed) or attachments; null with a session open. */
export function splitDraftOf({ current, draft = "", attachments = [] }) {
  return current || (!String(draft).trim() && !attachments.length) ? null : { text: String(draft).trim() };
}
