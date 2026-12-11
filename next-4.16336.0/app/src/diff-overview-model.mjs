// Diff overview ("Explain changes"), the renderer's model: Claude Desktop 18.57950.2 cd8e3da05 (the overview store V9 / dD,
// the card's state zf, the diff's mark kY, the run `so` with $H's files) and cb45a626e (a turn's files). Pure apart from
// the store's optional localStorage, so a reopened session (or a restarted app) shows the overview it had; a diff that
// changed since marks it "Out of date" (the mark is a hash of the files and their patches).
import { parseUnifiedDiff } from "./diff-model.js";

export const MAX_FILE_PATCH = 65536; // o0
const MAX_FETCHED = 60; // $H: at most this many withheld patches are read for an overview
const FETCH_CONCURRENCY = 4;
const KEEP_IDLE = 30; // dD: entries without a run beyond this many are forgotten
const STORAGE_KEY = "code-desktop:diff-overviews:v1";
const DEFAULT = Object.freeze({ open: true });

// ---- the store (V9) --------------------------------------------------------------------------------------------------

/**
 * One entry per overview place (a turn's card, the Changes pane): {open, overview?: {id, text, paths, listCut, mark},
 * runId?, refused?: {status, runId, mark, met?}, retry?, checking?}. `storage` (localStorage-like) keeps the overviews.
 */
export function createOverviewStore({ storage = null } = {}) {
  let entries = new Map();
  const listeners = new Set();
  try {
    const saved = storage ? JSON.parse(storage.getItem(STORAGE_KEY) ?? "null") : null;
    if (Array.isArray(saved)) for (const [key, overview] of saved.slice(-KEEP_IDLE))
      if (typeof key === "string" && overview && typeof overview === "object" && overview.text && Array.isArray(overview.paths)) entries.set(key, { open: false, overview });
  } catch {}
  const persist = () => {
    if (!storage) return;
    try { storage.setItem(STORAGE_KEY, JSON.stringify([...entries].filter(([, entry]) => entry.overview).slice(-KEEP_IDLE).map(([key, entry]) => [key, entry.overview]))); } catch {}
  };
  return {
    read: (key) => entries.get(key) ?? DEFAULT,
    update(key, change) {
      const next = new Map(entries), value = change(next.get(key) ?? DEFAULT);
      next.delete(key); next.set(key, value);
      for (const [other, { runId }] of next) if (next.size > KEEP_IDLE && runId === undefined && other !== key) next.delete(other);
      const overviewChanged = entries.get(key)?.overview !== value.overview;
      entries = next;
      if (overviewChanged) persist();
      for (const listener of [...listeners]) listener();
    },
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
  };
}
/** GF: open or close an entry's card. */
export const setOpen = (store, key, open) => store.update(key, (entry) => ({ ...entry, open }));
/** P_: forget a refusal (the card shows what it had). */
export const forgetRefusal = (store, key) => { if (store.read(key).refused) store.update(key, (entry) => ({ ...entry, refused: undefined })); };
/** S4: stop showing a run (its explain is canceled by the run itself). */
export const dropRun = (store, key) => store.update(key, ({ overview, open }) => ({ overview, open }));

// ---- the files (the view's rawFile, $H's request files) --------------------------------------------------------------

const STATUS = { added: "added", deleted: "removed", renamed: "renamed", copied: "added", modified: "modified" };
function viewFile(section, counts) {
  const raw = typeof section.raw === "string" ? section.raw : "";
  const hunk = raw.search(/^@@ /m);
  const header = raw.replace(/^diff --git [^\n]*\n/, "");
  const patch = section.fallbackReason ? "" : hunk >= 0 ? raw.slice(hunk) : header;
  const additions = Number.isFinite(section.added) ? section.added : counts?.additions ?? 0;
  const deletions = Number.isFinite(section.removed) ? section.removed : counts?.deletions ?? 0;
  const status = STATUS[section.status] ?? "modified";
  return { filePath: section.path, rawFile: { filename: section.path, ...(section.renamedFrom ? { previous_filename: section.renamedFrom } : {}), status,
    additions, deletions, changes: additions + deletions, patch: patch.replace(/\n$/, ""), content_cut: !!section.fallbackReason && additions + deletions > 0 } };
}
function fileSections(patch) {
  const parsed = parseUnifiedDiff(patch);
  if (parsed.files.length || !parsed.sections.some((section) => section.type === "raw" && section.reason === "Large patch")) return parsed.files;
  // A patch too large to parse whole: each file's section on its own.
  return String(patch).split(/(?=^diff --git )/m).flatMap((part) => parseUnifiedDiff(part).files);
}
/**
 * The files an overview reads, as the official view's files ({filePath, rawFile}): the patch's file sections, then the
 * listed files (Changes' comparisonFiles {filename, status, additions, deletions, previous_filename?}) it withheld.
 */
export function overviewFiles(patch, comparisonFiles = null) {
  const counts = new Map((Array.isArray(comparisonFiles) ? comparisonFiles : []).filter((file) => typeof file?.filename === "string").map((file) => [file.filename, file]));
  const seen = new Set(), files = [];
  for (const section of fileSections(String(patch ?? ""))) {
    if (!section.path || seen.has(section.path)) continue;
    seen.add(section.path);
    files.push(viewFile(section, counts.get(section.path)));
  }
  for (const [path, file] of counts) {
    if (seen.has(path)) continue;
    seen.add(path);
    const additions = Number.isFinite(file.additions) ? file.additions : 0, deletions = Number.isFinite(file.deletions) ? file.deletions : 0;
    files.push({ filePath: path, rawFile: { filename: path, ...(file.previous_filename ? { previous_filename: file.previous_filename } : {}),
      status: STATUS[file.status] ?? (file.status === "removed" ? "removed" : "modified"), additions, deletions, changes: additions + deletions, patch: "", content_cut: false } });
  }
  return files;
}
/** nP: a file whose changes the view has no patch for (an overview may miss edits). */
export const missesEdits = (files) => files.some(({ rawFile }) => rawFile.changes > 0 && !rawFile.patch);

/** $H: the files sent to main; withheld patches read through `fetchPatch(viewFile)` (at most 60, four at a time). */
export async function requestFiles(files, fetchPatch = null, live = () => true) {
  const fetched = new Map();
  if (typeof fetchPatch === "function") {
    const queue = files.filter(({ rawFile }) => !rawFile.patch && (rawFile.changes > 0 || rawFile.status !== "renamed")).slice(0, MAX_FETCHED);
    const worker = async () => {
      for (let file = queue.shift(); file; file = queue.shift()) {
        if (!live()) return;
        try { const patch = await fetchPatch(file); if (typeof patch === "string") fetched.set(file.filePath, patch); } catch {}
      }
    };
    await Promise.all(Array.from({ length: FETCH_CONCURRENCY }, worker));
  }
  return files.map(({ filePath, rawFile }) => {
    const patch = rawFile.patch || fetched.get(filePath);
    return { path: filePath, ...(rawFile.previous_filename ? { previousPath: rawFile.previous_filename } : {}), change: rawFile.status,
      additions: rawFile.additions, deletions: rawFile.deletions, ...(patch ? { patch: patch.slice(0, MAX_FILE_PATCH) } : {}),
      patchCut: rawFile.content_cut === true || (patch ?? "").length > MAX_FILE_PATCH };
  });
}

// FNV-1a over the text, two seeds: a short, stable mark (hm).
function hash(text) {
  let a = 0x811c9dc5, b = 0x01000193 ^ 0x5bd1e995;
  for (let index = 0; index < text.length; index++) {
    const code = text.charCodeAt(index);
    a = Math.imul(a ^ code, 0x01000193) >>> 0;
    b = Math.imul(b ^ code, 0x5bd1e995) >>> 0;
  }
  return a.toString(16).padStart(8, "0") + b.toString(16).padStart(8, "0");
}
/** kY: the diff's mark — its files, their status and patches (or counts); an overview with another mark is out of date. */
export function diffMark(files) {
  return hash(files.map(({ rawFile }) => [rawFile.filename, rawFile.previous_filename ?? "", rawFile.status,
    rawFile.patch ? hash(rawFile.patch) : `${rawFile.additions} ${rawFile.deletions}`].join("\0")).sort().join("\n"));
}

// ---- the card's state (zf) -------------------------------------------------------------------------------------------

/** The refusals after which the card offers nothing to press (ZK). */
export const FINAL_REFUSALS = new Set(["unavailable", "readsLimited", "otherProvider"]);
/**
 * zf: {hasCard, caption?: "reading" | "outOfDate" | "byClaude", refusal?, action?: "cancel" | "explain" | "update"}.
 * `settled`: the view's files are loaded; `outOfDate`: the overview's mark isn't the diff's; `mayMissEdits`: the view lacks
 * patches; `asRefused`: the refusal was for this diff.
 */
export function cardState({ overview, runId, refused }, { settled, outOfDate = false, mayMissEdits = false, asRefused = true }) {
  if (runId !== undefined) return { hasCard: true, caption: "reading", action: "cancel" };
  const refusal = refused?.status === "nothingToRead" && !asRefused ? undefined : refused?.status;
  const state = { hasCard: overview !== undefined || refusal !== undefined, caption: overview && settled ? (outOfDate ? "outOfDate" : "byClaude") : undefined, refusal };
  if ((refusal && FINAL_REFUSALS.has(refusal)) || refusal === "nothingToRead" || !settled) return state;
  if (overview) { if (outOfDate || mayMissEdits) state.action = "update"; }
  else state.action = "explain";
  return state;
}

/** The refusal's message (GY, Gf, IQ.failed): its English source, for t(). */
export function refusalSource(status, { met, action } = {}) {
  if (status === "failed") {
    if (met === "overload") return "The model is overloaded. Try again in a moment.";
    if (met === "no response") return "Couldn’t get a response. Check your connection, then try again.";
    return action === "explain" ? "Couldn’t explain these changes." : "Couldn’t explain these changes. Try again.";
  }
  return REFUSALS[status] ?? REFUSALS.failed;
}
// GY (the assistant written as "DeepSeek", which i18n's named() turns into the running core's assistant, E83).
const REFUSALS = Object.freeze({
  failed: "Couldn’t explain these changes. Try again.",
  unavailable: "DeepSeek can’t explain changes in this session.",
  readsLimited: "Claude Code settings limit what can be read here.",
  nothingToRead: "There’s nothing to explain. Overviews leave out images, CSV files, very large files, and some files that may contain secrets.",
  otherProvider: "This isn’t available with your Claude Code provider setup.",
  signedOut: "You’re signed out. Sign in, then try again.",
  limitReached: "Usage limit reached. Try again after it resets.",
  notReady: "DeepSeek is still starting up. Try again in a moment.",
});

// ---- a run (so) ------------------------------------------------------------------------------------------------------

/**
 * so: explain the view's files into the store's entry `key`. `call(action, params)` is window.desktop.call,
 * `subscribe(handler)` window.desktop.onEvent. Resolves with the status ("cancelled" when the run was dropped).
 */
export async function runExplain({ store, key, runId, sessionId, files, fetchPatch = null, withoutSession = false, leavesOut = false, call, subscribe = null }) {
  const live = () => store.read(key).runId === runId;
  store.update(key, ({ overview }) => ({ overview, open: true, runId }));
  let canceled = false;
  const stopWatching = store.subscribe(() => {
    if (live() || canceled) return;
    canceled = true;
    Promise.resolve(call("diff-overview-cancel", { runId })).catch(() => {});
  });
  const stopEvents = subscribe?.((event) => {
    if (event?.kind !== "diff-overview" || event.runId !== runId || !live()) return;
    if (event.event === "checking") store.update(key, (entry) => ({ ...entry, checking: true }));
    if (event.event === "retrying") store.update(key, (entry) => ({ ...entry, retry: event.retry ? { ...event.retry, httpStatus: event.retry.httpStatus ?? null, receivedAt: Date.now() } : undefined }));
  });
  let result;
  try {
    const sent = await requestFiles(files, fetchPatch, live);
    if (live()) {
      if (sent.length === 0 && files.length > 0) result = { status: "readsLimited" };
      else if (!fetchPatch && sent.every(({ patch, additions, deletions }) => !patch && additions + deletions > 0)) result = { status: "nothingToRead" };
      else result = await call("diff-overview-explain", { runId, threadId: sessionId, files: sent, withoutSession });
    }
  } catch { result = undefined; }
  stopWatching(); stopEvents?.();
  if (!live()) return "cancelled";
  const status = typeof result?.status === "string" ? result.status : "failed";
  const mark = diffMark(files);
  const refused = status === "ok" || status === "cancelled" ? undefined : { status, runId, mark };
  store.update(key, ({ overview, open, retry }) => ({
    open: open || refused !== undefined,
    overview: result?.text ? { id: runId, text: result.text, paths: files.map(({ filePath }) => filePath), listCut: leavesOut === true, mark } : overview,
    refused: refused && { ...refused, met: result?.met ?? (retry?.error === "overloaded" ? "overload" : retry && retry.httpStatus === null ? "no response" : undefined) },
  }));
  return status;
}
