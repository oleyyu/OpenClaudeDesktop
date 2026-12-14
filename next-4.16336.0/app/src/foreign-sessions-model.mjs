// Sessions of the other agent cores in the Code sidebar (multi-core sidebar). OpenClaude Desktop runs one core at a
// time (main.cjs `client`), but config.threadIds keeps every core's sessions: loadSessions (main.jsx) lists the ones
// another core recorded from their remembered metadata (config.threadMetadata), each row naming its core
// (`foreignCore`) and showing that core's logo. Opening one selects its core first (main.jsx switchCore), then opens
// it: in place when the connection restarts without a reload, else after the reload (the pending open below, in
// sessionStorage, picked up by the next page load once the list is read).
//
// A foreign row is the core's session as it was last seen; nothing about it is read from the core that runs now, so
// only what the app keeps itself works on it before the switch (pin, unread, groups, the folder's Open in), and
// everything the other core would do (rename, archive, fork, delete, export…) waits for its core.

import { coreById, coreForEngine } from "../electron/core-registry.mjs";
import { BRAND_SVGS } from "./brand-logos.mjs";

export const PENDING_FOREIGN_OPEN_KEY = "openclaude.foreignSession.pending";
// A pending open older than this (a switch that never came back) is dropped instead of run by surprise.
export const PENDING_FOREIGN_OPEN_TTL = 2 * 60 * 1000;

// Row menu actions the app keeps itself (sessionMetadata, pinnedOrder, the folder on disk) or can route/clean up
// cross-core (delete): they work on a foreign row without switching the active core first.
export const FOREIGN_LOCAL_ACTIONS = Object.freeze(new Set(["pin", "unpin", "pinned-order", "mark-read", "mark-unread", "move-to-group",
  "open-in-editor", "open-terminal", "reveal-folder", "delete"]));

/**
 * A sidebar row for a session another core recorded: its remembered metadata (the thread minus turns, main.cjs
 * threadMetadata) with `foreignCore`, a not-loaded status, and `archived` when it is one of the archived ids.
 */
export function foreignSessionRow(meta, core, { archived = false } = {}) {
  const { turns, ...thread } = meta ?? {};
  void turns;
  return { ...thread, status: { type: "notLoaded" }, foreignCore: core, ...(archived ? { archived: true } : {}) };
}

/** The core a row belongs to when it is not the running one (`engine`), else null. */
export function foreignCoreOf(row, engine) {
  const core = typeof row?.foreignCore === "string" && row.foreignCore ? row.foreignCore : null;
  return core && core !== engine ? core : null;
}

/** Whether a row menu action can run on a foreign row before its core is selected. */
export const foreignActionAllowed = (action) => FOREIGN_LOCAL_ACTIONS.has(action);

/** The logo key (brand-logos.mjs) a core's rows show: its descriptor's brand, else its id; null without a logo. */
export function coreBrand(coreId) {
  if (typeof coreId !== "string" || !coreId) return null;
  const core = coreById(coreId);
  for (const key of [core?.brand, coreId]) if (typeof key === "string" && Object.hasOwn(BRAND_SVGS, key)) return key;
  return null;
}

/** The core's display name (its descriptor's), else the id as given. */
export function coreLabel(coreId) {
  // Codex is a registry core only once its pack is added; its protocol descriptor names it otherwise ("Codex", not "codex").
  return coreById(coreId)?.name ?? (coreId === "codex" ? coreForEngine("codex").name : typeof coreId === "string" ? coreId : "");
}

/**
 * The cores the Code list shows rows of (the running one first), for whether rows carry their core's logo: with a
 * single core every row is that core's and the list looks as before.
 */
export function listedCores(rows, engine) {
  const cores = new Set(engine ? [engine] : []);
  for (const row of rows ?? []) cores.add(foreignCoreOf(row, engine) ?? engine);
  cores.delete(undefined); cores.delete(null);
  return [...cores];
}

/** This page load's id (performance.timeOrigin): only a later page load resumes a pending open. */
export const pageLoadId = () => String(globalThis.performance?.timeOrigin ?? "");

/** Records the session to open once its core runs (before a switch that may reload the window). */
export function savePendingForeignOpen(storage, { id, core }, { now = Date.now(), pageLoad = pageLoadId() } = {}) {
  try { storage?.setItem(PENDING_FOREIGN_OPEN_KEY, JSON.stringify({ id, core, at: now, pageLoad })); } catch { /* private mode */ }
}

/** Drops the pending open (the page that saved it opened the session itself, or the switch failed). */
export function clearPendingForeignOpen(storage) {
  try { storage?.removeItem(PENDING_FOREIGN_OPEN_KEY); } catch { /* none */ }
}

/**
 * The pending open a previous page load left for the core that runs now (removed as it is read); null when there is
 * none, it is malformed, stale, from this same page load, or for another core.
 */
export function takePendingForeignOpen(storage, engine, { now = Date.now(), pageLoad = pageLoadId() } = {}) {
  let raw = null;
  try { raw = storage?.getItem(PENDING_FOREIGN_OPEN_KEY) ?? null; } catch { return null; }
  if (!raw) return null;
  let entry = null;
  try { entry = JSON.parse(raw); } catch { entry = null; }
  if (entry?.pageLoad === pageLoad) return null;
  clearPendingForeignOpen(storage);
  if (!entry || typeof entry.id !== "string" || !entry.id || typeof entry.core !== "string") return null;
  if (!Number.isFinite(entry.at) || now - entry.at > PENDING_FOREIGN_OPEN_TTL || now < entry.at) return null;
  return entry.core === engine ? { id: entry.id, core: entry.core } : null;
}
