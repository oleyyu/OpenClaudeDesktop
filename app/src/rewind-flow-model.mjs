import { turnEdits } from "./turn-edits-model.mjs";
import { t } from "../electron/i18n/index.mjs";

// The Rewind flow (cc43287c9-Bchz60VT.js G4 :35980-36100 requestRewind / confirmRewind, K1 :29899-30060 the
// 'Rewind to this message?' confirm, J1 :30061-30231 the Rewind picker; caec4a2d4 vi/bi/xi :1717-1745). Pure.
//
// Locally the file check (the official rewindFiles dry run) is read from the session's own transcript: the completed
// fileChange items of the target turn and every later turn, which are the agent edits a core with
// capabilities.rewindFiles puts back with the conversation (thread/revert codeDesktop.restoreFiles). Shell commands are
// not edits, which is what the confirm's note says.

/** K1 G1: the confirm quotes at most this many characters of the message. */
export const REWIND_TARGET_TEXT_LIMIT = 600;
/** G4 / w4: a slower file check shows the confirm (or the 'Rewinding…' toast) only after this long. */
export const REWIND_PREVIEW_DELAY_MS = 400;
/** caec4a2d4 _i: the picker's one-line label length. */
export const REWIND_LABEL_LIMIT = 80;

/** caec4a2d4 vi (ox): a picker row's text, whitespace collapsed and cut to 80 characters with an ellipsis. */
export function rewindLabel(text) {
  const value = String(text ?? "").replace(/\s+/g, " ").trim();
  return value.length > REWIND_LABEL_LIMIT ? `${value.slice(0, REWIND_LABEL_LIMIT)}…` : value;
}

/** K1: the quoted message, trimmed and cut to G1. */
export function rewindTargetText(text) {
  return String(text ?? "").trim().slice(0, REWIND_TARGET_TEXT_LIMIT);
}

/** K1 g / ce21b32e2 zI ke: the Restore choices. 'Code only' (restore the files and keep the conversation) needs a file
 * restore without a conversation cut (capabilities.rewindCodeOnly: OpenCode 2.x's codeDesktop/thread/restoreFiles), so
 * it is offered only when the caller says the core can do it; an edit's resend never offers it (zI Oe: `n ? [] : …`). */
export function rewindRestoreItems({ codeOnly = false, resend = false } = {}) {
  return [
    { value: "both", label: t("Code and conversation") },
    { value: "conversation", label: t("Conversation only") },
    ...(codeOnly && !resend ? [{ value: "code", label: t("Code only") }] : []),
  ];
}

/** Whether a Restore choice puts the files back (G4 confirmRewind: e !== "conversation"). */
export const rewindRestoresFiles = (choice) => choice === "both" || choice === "code";

/** bi: the file check for a rewind to `turnId`. items: the session's transcript rows (each with its turnId), in order.
 * null when nothing would be restored (no edits from that turn on, or the turn is not in the transcript); otherwise
 * {filesChanged, insertions, deletions}: every path the agent edited from that turn on and the summed line counts. */
export function rewindPreview(items, turnId) {
  if (!turnId || !Array.isArray(items)) return null;
  const start = items.findIndex((item) => item?.turnId === turnId);
  if (start < 0) return null;
  const files = new Set();
  let insertions = 0, deletions = 0;
  for (const turn of turnEdits(items.slice(start)).values()) {
    for (const file of turn.files) files.add(file.path);
    insertions += turn.additions;
    deletions += turn.deletions;
  }
  return files.size ? { filesChanged: [...files], insertions, deletions } : null;
}

/** Rows of loaded turns ({id, items}) as transcript rows carrying their turnId, for rewindPreview. */
export function turnRows(turns) {
  return (Array.isArray(turns) ? turns : []).flatMap((turn) => (turn?.items || []).map((item) => (item?.turnId ? item : { ...item, turnId: turn.id })));
}

/** G4 requestRewind after the file check: 'confirm' with the preview when files would be restored; 'confirm' with
 * preview 'none' when the check took REWIND_PREVIEW_DELAY_MS or longer (the user already waited, so they confirm);
 * otherwise 'direct' — the conversation rewinds at once. 'restoring': a file restore is still running. */
export function rewindRequestStep({ preview = null, elapsedMs = 0 } = {}) {
  if (preview === "restoring") return { step: "restoring" };
  if (preview && typeof preview === "object") return { step: "confirm", preview };
  if (elapsedMs >= REWIND_PREVIEW_DELAY_MS) return { step: "confirm", preview: "none" };
  return { step: "direct" };
}

/** J1: the picker's starting row — the latest message. */
export const rewindPickerStart = (count) => Math.max(count - 1, 0);

/** J1 g: ArrowDown / ArrowUp move the active row (clamped, no wrap); any other key is not the picker's (null). */
export function rewindPickerMove(key, index, count) {
  const last = Math.max(count - 1, 0);
  if (key === "ArrowDown") return Math.min(index + 1, last);
  if (key === "ArrowUp") return Math.max(index - 1, 0);
  return null;
}

// ---- 18.57950.2 (ce21b32e2 zI / pA undoRewind / $h, c1c1ec7b9 XJ marker / Fea / jDS) ----

/** XJ: the marker's label, before Undo rewind. */
export const rewindMarkerLabel = () => t("Rewound here");
/** XJ: the link. */
export const rewindUndoLabel = () => t("Undo rewind");
/** XJ: the link's tooltip until the next message (the hold is in main, rewind-undo.cjs). */
export const rewindUndoDescription = () => t("Brings back the messages this rewind took out of the conversation. Your files stay as they are. Undo works until you send your next message.");

/** $h: what a failed Undo rewind says. outcome: main's rewind-undo answer ('sent' | 'gone') or an error (anything else). */
export function rewindUndoError(outcome) {
  if (outcome === "sent") return t("Couldn’t undo this rewind because a message was sent after it.");
  if (outcome === "gone") return t("Couldn’t undo this rewind because there’s no usable copy of the messages it took out of the conversation.");
  return t("Couldn’t undo this rewind. Try again.");
}

/** zI Iy: why the Restore select is held at 'Conversation only'. */
export function rewindCodeOffReason(reason) {
  if (reason === "sideChat") return t("This chat can’t restore code because it shares its folder with the session it came from. Ask Claude to undo its edits.");
  return null;
}

/** $V: a side chat of the session is working in its folder, so a code restore was refused. */
export function rewindSideChatNotice(title) {
  return typeof title === "string" && title.trim()
    ? t("The side chat “{title}” was working in this folder, so nothing was rewound. You can stop it or wait for it to finish, then try again.", { title: title.trim() })
    : t("A side chat was working in this folder, so nothing was rewound. You can stop it or wait for it to finish, then try again.");
}

/** zI: the file box's alert after a refused or failed restore (restoreNote), else null. */
export function rewindRestoreNoteText(note, { tried = "both", sideChatNotice = null } = {}) {
  if (note === "failed") return tried === "code" ? t("Couldn’t restore the code from this point. Try again.")
    : t("Couldn’t restore the code from this point. You can try again, or choose “Conversation only”.");
  if (note === "newFiles") return t("Other files changed, so nothing was rewound. They’re first in the list.");
  if (note === "sideChat") return sideChatNotice || rewindSideChatNotice(null);
  return null;
}

/**
 * What the confirm does with main's slash-rewind answer (rewind-actions.cjs): 'close' (done; toast: a message or null),
 * or 'stay' with the dialog's new restoreNote / files (the user can try again or pick another choice).
 */
export function rewindConfirmOutcome(result, choice) {
  const status = result?.status;
  if (status === "refused" && result.reason === "newFiles") return { step: "stay", restoreNote: "newFiles", files: Array.isArray(result.files) ? result.files : null };
  if (status === "refused" && (result.reason === "sideChatWorking" || result.reason === "sideChat"))
    return { step: "stay", restoreNote: "sideChat", sideChatNotice: result.reason === "sideChat" ? rewindCodeOffReason("sideChat") : rewindSideChatNotice(result.title) };
  if (status === "failed") return { step: "stay", restoreNote: "failed", tried: result.tried === "code" ? "code" : "both" };
  if (status === "partial") return { step: "close", toast: t("Restored the code, but couldn’t rewind the conversation. Try rewinding again."), variant: "warning", reload: false };
  return { step: "close", toast: choice === "code" ? t("Code restored") : null, variant: "neutral", reload: choice !== "code" };
}

/** zI: an edit's resend description (with "This can’t be undone." when the rewind can't be held: noUndo). */
export function rewindResendDescription(noUndo) {
  return [t("Your edit replaces the original message and takes everything after it out of the conversation."), noUndo ? t("This can’t be undone.") : null].filter(Boolean).join(" ");
}

/** The held rewinds main lists (rewind-undo list), as {[threadId]: hold}. */
export function rewindHoldMap(list) {
  const out = {};
  for (const hold of Array.isArray(list) ? list : []) if (hold && typeof hold.threadId === "string" && typeof hold.beforeTurnId === "string") out[hold.threadId] = hold;
  return out;
}
