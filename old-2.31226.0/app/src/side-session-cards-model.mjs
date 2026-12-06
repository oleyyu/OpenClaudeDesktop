// Side sessions on the 0.1 "Suggested task" card (src/source-suggested-tasks.jsx): main's queue of start_session
// proposals and offers (electron/side-sessions.mjs snapshot backgroundTaskSuggestions) as the cards the old card stack
// draws, beside the spawn_task suggestions an older transcript still holds.
//
// The card copy is 2.31226.0's (ion-dist cd5a31703 y$): a lone offer asks "Start this in its own session?" with
// "Do it here" and "New session"; a proposal (initiation "own_initiative") is a "New session" card with Start and X
// ("Dismiss suggestion {title}"); while main starts one it reads "Starting…", and an accepted offer "Writing the brief…"
// until its session has the brief. A card the user started reads "Started" with the new session's title as a link.
import { t } from "../electron/i18n/index.mjs";

export const SIDE_SESSIONS_CHANNEL = "side-sessions";
const TASK_ID = /^task_[0-9a-f]{8}$/;
const str = (value) => (typeof value === "string" ? value : "");
const oneLine = (value) => str(value).replace(/\s+/g, " ").trim();

/**
 * Cards for main's queue, oldest first as main keeps it: {id, sideSession: true, kind: "offer" | "proposal", state:
 * "asking" | "briefing" | "starting" | "proposed", title, tldr, prompt, asked?}.
 */
export function sideSessionCards(queue) {
  const out = [];
  for (const entry of Array.isArray(queue) ? queue : []) {
    if (!entry || typeof entry !== "object" || !TASK_ID.test(str(entry.id))) continue;
    const offer = entry.offer === true;
    const state = entry.starting === true ? "starting" : offer && entry.accepted === true ? "briefing" : offer ? "asking" : "proposed";
    const asked = oneLine(entry.asked);
    out.push({ id: entry.id, sideSession: true, kind: offer ? "offer" : "proposal", state,
      title: oneLine(entry.title) || t("Untitled task"), tldr: oneLine(entry.tldr) || (offer ? asked : ""), prompt: str(entry.prompt),
      ...(asked ? { asked } : {}), ...(Number.isFinite(entry.createdAt) ? { createdAt: entry.createdAt } : {}) });
  }
  return out;
}

/** The card stack: main's cards (newest first, as the stack shows the newest on top), then the transcript's tasks. */
export function cardStack(queue, transcriptTasks = []) {
  const side = sideSessionCards(queue).reverse();
  const ids = new Set(side.map((card) => card.id));
  return [...side, ...(Array.isArray(transcriptTasks) ? transcriptTasks : []).filter((task) => task && !ids.has(task.id))];
}

/** The kicker over a card's title. */
export function cardKicker(card) {
  if (card?.sideSession !== true) return t("Suggested task");
  if (card.state === "starting") return t("Starting…");
  if (card.state === "briefing") return t("Writing the brief…");
  return card.kind === "offer" ? t("Start this in its own session?") : t("New session");
}

/** The id main answers a start with (`local_<id>` or a bare thread id), as the app's own session id. */
export function startedSessionId(result) {
  const id = str(result?.sessionId).replace(/^local_/, "");
  return /^[A-Za-z0-9_-]{1,128}$/.test(id) ? id : null;
}
