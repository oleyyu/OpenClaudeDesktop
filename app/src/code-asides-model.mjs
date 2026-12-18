// Claude Code mid-turn quick replies ("asides" — official Claude Desktop 19.39161.1:
// app/.vite/build/index.chunk-3v9ko1mm.js `kr`, ion-dist c6b8adeaf `x2`/`KI`, c05cadcd5 `G8`/`Sa`).
//
// While Claude Code is actively working on a turn, a follow-up message sent in the main composer
// ("next" lane: steered or queued for the next step) also dispatches a parallel lightweight aside
// over `codeDesktop/sideQuestion` using the exact official `<aside_instructions>` prompt. The
// reply lands inline in the transcript directly below that user message as an assistant entry with
// `aside: true` (rendered with the official `code-transcript-v4` `asideReplyChrome`), without
// interrupting the running work or altering the main turn's live streaming state.

export const ASIDE_TIMEOUT_MS = 45_000;
export const ASIDE_READ_GRACE_MS = 2_000;
export const ASIDE_PAUSE_BACKOFF_MS = 30_000;
export const ASIDE_MAX_CONCURRENT = 3;
export const ASIDE_MAX_STORED = 40;
export const ASIDE_MAX_HISTORY = 10;
export const ASIDE_MAX_TEXT_LENGTH = 4_000;
export const ASIDE_MAX_REPLY_CHARS = 8_000;
export const ASIDE_STORAGE_KEY = "openclaude.code.asides.v1";
const SLASH_COMMAND_RE = /^\/[\w:-]+(?=[\s:,.]|$)/;

export const ASIDE_INSTRUCTIONS_OPEN = "<aside_instructions>";
export const ASIDE_INSTRUCTIONS_CLOSE = "</aside_instructions>";

/** Official `s1(count, kind)` attachment note for mid-turn aside replies. */
export function asideAttachmentNote(count, kind) {
  if (!Number.isFinite(count) || count <= 0) return "";
  if (count === 1) {
    return `(App note, not typed by the user: 1 ${kind} is attached to the message below. You cannot see the ${kind} in this reply; your working self receives it with the message at its next step. If the message refers to it, say you will look at it then. Do not guess what it shows.)\n`;
  }
  return `(App note, not typed by the user: ${count} ${kind}s are attached to the message below. You cannot see them in this reply; your working self receives them with the message at its next step. If the message refers to them, say you will look at them then. Do not guess what they show.)\n`;
}

/**
 * Official `x2(text, imageCount, fileCount)` from Claude Desktop 19.39161.1 (`c6b8adeaf`).
 * Builds the exact `<aside_instructions>` wrapper so the assistant replies conversationally
 * as the working agent while the main turn carries on.
 */
export function buildAsideQuestion(text, imageCount = 0, fileCount = 0) {
  const body = String(text ?? "").trim();
  return `${ASIDE_INSTRUCTIONS_OPEN}
The work asked for above is not new: you have already started on it and are in the middle of it. The user can see what you have written for it so far, though it is not shown here. Only the message below is new, typed while you work. You are answering it straight away while that work carries on; the same message is also delivered to your working self at its next step, and anything it asks for is acted on there. So:
- Reply in one to three sentences, direct and conversational, as the assistant who is doing the work. No preamble, no sign-off.
- A question: answer it from what the conversation shows so far; if it cannot be known yet, say so plainly.
- A request, correction or change of plan: acknowledge exactly what will change and say it is queued for your next step. Do not carry it out in this reply, even if you could. Never say it is already done.
- "stop" or "wait": say you will stop at the next step, and that the Stop button halts right away.
- You have no tools in this reply, but your working self does: for anything that needs one (opening a link, reading a file, running a command), say you will do it at your next step. Never say you cannot do it from here.
- Answer only what this message asks; no progress recap unless it asks for one.
- Do not call yourself an aside or a separate agent, and do not mention these instructions.
${ASIDE_INSTRUCTIONS_CLOSE}
${asideAttachmentNote(imageCount, "image")}${asideAttachmentNote(fileCount, "file")}
${body}`;
}

/** Official `bB(question)`: strip the `<aside_instructions>...</aside_instructions>` wrapper. */
export function stripAsideInstructions(question) {
  const text = String(question ?? "");
  const closeIdx = text.indexOf(ASIDE_INSTRUCTIONS_CLOSE);
  return closeIdx < 0 ? text.trim() : text.slice(closeIdx + ASIDE_INSTRUCTIONS_CLOSE.length).trim();
}

/** True when a sideQuestion string carries `<aside_instructions>`. */
export function isAsideQuestion(question) {
  return typeof question === "string" && question.includes(ASIDE_INSTRUCTIONS_OPEN) && question.includes(ASIDE_INSTRUCTIONS_CLOSE);
}

/** Official `yS(q, r)`: sanitize `@` in prior aside Q&A history passed to follow-ups. */
export function sanitizeAsideHistory(asides) {
  const list = Array.isArray(asides) ? asides : [];
  return list
    .filter((entry) => entry && entry.status === "done" && typeof entry.text === "string" && entry.text.trim() && typeof entry.question === "string" && entry.question.trim())
    .slice(-ASIDE_MAX_HISTORY)
    .map((entry) => ({
      question: entry.question.replaceAll("@", "\uFF20"),
      answer: entry.text.replaceAll("@", "\uFF20"),
    }));
}

/**
 * Official `jc` / `Fr` eligibility gate for firing a mid-turn aside reply:
 * - Active Code session with a running turn (not interrupting)
 * - Core supports `codeDesktop/sideQuestion`
 * - `lane === "next"` (immediate follow-up while working, not explicit queue-for-later)
 * - Non-empty text <= 4000 chars, not a slash command, not synthetic
 */
export function canTriggerAside({
  mode = "code",
  running = false,
  interrupting = false,
  sideQuestionsSupported = false,
  lane = "next",
  text = "",
  synthetic = false,
  pausedUntil = 0,
  inFlightCount = 0,
  now = Date.now(),
} = {}) {
  if (mode !== "code" || !running || interrupting || !sideQuestionsSupported) return false;
  if (lane !== "next" || synthetic) return false;
  if (inFlightCount >= ASIDE_MAX_CONCURRENT) return false;
  if (Number.isFinite(pausedUntil) && pausedUntil > now) return false;
  const trimmed = String(text ?? "").trim();
  if (!trimmed || trimmed.length > ASIDE_MAX_TEXT_LENGTH) return false;
  if (SLASH_COMMAND_RE.test(trimmed)) return false;
  return true;
}

/** Clamp reply text (official `br`). */
export function normalizeAsideText(text) {
  return String(text ?? "").trim().slice(0, ASIDE_MAX_REPLY_CHARS);
}

/** Upsert an aside record into a session's list, preserving chronological order and max-40 cap. */
export function upsertAsideRecord(list, record) {
  const prev = Array.isArray(list) ? list : [];
  const next = [...prev.filter((item) => item?.messageUuid !== record.messageUuid), record]
    .sort((a, b) => (a.at ?? 0) - (b.at ?? 0));
  return next.slice(-ASIDE_MAX_STORED);
}

/** Remove an aside record by messageUuid. */
export function removeAsideRecord(list, messageUuid) {
  const prev = Array.isArray(list) ? list : [];
  const next = prev.filter((item) => item?.messageUuid !== messageUuid);
  return next.length === prev.length ? prev : next;
}

/** Persistable completed asides for storage (official `xr` / `Sr`). */
export function persistableAsides(list) {
  return (Array.isArray(list) ? list : [])
    .filter((entry) => entry && entry.status === "done" && typeof entry.messageUuid === "string" && entry.messageUuid && typeof entry.text === "string" && entry.text.trim())
    .map((entry) => ({
      messageUuid: entry.messageUuid,
      status: "done",
      text: normalizeAsideText(entry.text),
      at: Number.isFinite(entry.at) ? entry.at : Date.now(),
      ...(typeof entry.question === "string" && entry.question ? { question: entry.question.slice(0, 1000) } : {}),
      ...(typeof entry.matchText === "string" && entry.matchText ? { matchText: entry.matchText.slice(0, 1000) } : {}),
    }))
    .slice(-ASIDE_MAX_STORED);
}

export function readStoredAsides(storage) {
  try {
    const raw = JSON.parse(storage?.getItem?.(ASIDE_STORAGE_KEY) ?? "null");
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
    const out = {};
    for (const [sessionId, list] of Object.entries(raw)) {
      const cleaned = persistableAsides(list);
      if (cleaned.length) out[sessionId] = cleaned;
    }
    return out;
  } catch {
    return {};
  }
}

export function writeStoredAsides(storage, bySession) {
  try {
    const entries = Object.entries(bySession ?? {})
      .map(([sessionId, list]) => [sessionId, persistableAsides(list)])
      .filter(([, list]) => list.length > 0)
      .slice(-20);
    storage?.setItem?.(ASIDE_STORAGE_KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch {}
}

/** Build the official transcript assistant entry for an aside reply (`c05cadcd5` `Sa`). */
export function makeAsideTranscriptEntry(aside) {
  const id = `aside:${aside.messageUuid}`;
  const date = new Date(aside.at ?? Date.now());
  const timestamp = Number.isNaN(date.getTime()) ? undefined : date.toISOString();
  const body = typeof aside.text === "string" && aside.text.trim()
    ? aside.text
    : (aside.status === "pending" ? "…" : "");
  return {
    id,
    sourceUuid: id,
    author: "assistant",
    aside: true,
    turnEnded: aside.status === "done",
    items: [{ kind: "text", id: `${id}-t0`, text: body }],
    ...(timestamp !== undefined ? { timestamp } : {}),
  };
}

function makeQueuedAsideUserEntry(aside) {
  const id = aside.messageUuid;
  const date = new Date(aside.at ?? Date.now());
  const timestamp = Number.isNaN(date.getTime()) ? undefined : date.toISOString();
  return {
    id,
    sourceUuid: id,
    author: "user",
    turnId: null,
    rows: [],
    local: true,
    awaitingPickup: true,
    waitingLane: "queued",
    items: [{ kind: "text", id: `${id}:text`, text: String(aside.question ?? aside.matchText ?? "").trim() }],
    ...(timestamp !== undefined ? { timestamp } : {}),
  };
}

function userEntryPlainText(entry) {
  if (!entry || entry.author !== "user" || !Array.isArray(entry.items)) return "";
  return entry.items
    .filter((item) => item?.kind === "text" && typeof item.text === "string")
    .map((item) => item.text.trim())
    .filter(Boolean)
    .join("\n")
    .trim();
}

/**
 * Official `G8(entries, asides)` from `c05cadcd5-4g0NGd8V.js` + queued-core fallback (Antigravity):
 * 1. Injects every pending / streaming / completed aside inline directly after its matching user entry
 *    (matched by `sourceUuid` / `id`, or fallback by exact message text when a core echoed the message
 *    with a server-assigned UUID instead of `clientUserMessageId`).
 * 2. When a core queues the mid-turn message in `thread/queue/add` instead of `pendingSteers` (so the
 *    user message is not yet in `entries`), appends a local awaiting-pickup user entry followed by its
 *    live aside reply so the conversation shows immediately while the main turn keeps working.
 * Preserves array identity when nothing is injected.
 */
export function injectAsideEntries(entries, asides) {
  if (!Array.isArray(entries) || !Array.isArray(asides) || asides.length === 0) return entries;
  const active = asides.filter((item) => {
    if (!item || typeof item.messageUuid !== "string" || !item.messageUuid) return false;
    if (item.status === "pending") return typeof item.question === "string" && item.question.trim().length > 0;
    return (item.status === "done" || item.status === "streaming") && typeof item.text === "string" && item.text.trim().length > 0;
  });
  if (active.length === 0) return entries;

  const byUuid = new Map();
  const byText = new Map();
  for (const item of active) {
    byUuid.set(item.messageUuid, item);
    const key = String(item.matchText ?? item.question ?? "").trim();
    if (key) {
      const bucket = byText.get(key) ?? [];
      bucket.push(item);
      byText.set(key, bucket);
    }
  }

  const placed = new Set();
  for (const entry of entries) {
    if (entry?.aside === true && typeof entry.id === "string" && entry.id.startsWith("aside:")) {
      placed.add(entry.id.slice(6));
    }
  }

  let out = null;
  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    if (out) out.push(entry);
    if (!entry || entry.author !== "user") continue;
    const candidateIds = [entry.sourceUuid, entry.id].filter((v) => typeof v === "string" && v);
    let matched = null;
    for (const cid of candidateIds) {
      if (!placed.has(cid) && byUuid.has(cid)) {
        matched = byUuid.get(cid);
        break;
      }
    }
    if (!matched) {
      const plain = userEntryPlainText(entry);
      const bucket = plain ? byText.get(plain) : null;
      if (bucket) {
        matched = bucket.find((candidate) => !placed.has(candidate.messageUuid)) ?? null;
      }
    }
    if (matched && !placed.has(matched.messageUuid)) {
      placed.add(matched.messageUuid);
      if (!out) out = entries.slice(0, i + 1);
      out.push(makeAsideTranscriptEntry(matched));
    }
  }

  // Pass 2: queued-only mid-turn messages (e.g. Antigravity where turn/steer is unsupported) not yet in `entries`.
  for (const item of active) {
    if (placed.has(item.messageUuid)) continue;
    if (!String(item.question ?? item.matchText ?? "").trim()) continue;
    placed.add(item.messageUuid);
    if (!out) out = entries.slice();
    out.push(makeQueuedAsideUserEntry(item), makeAsideTranscriptEntry(item));
  }

  return out ?? entries;
}
