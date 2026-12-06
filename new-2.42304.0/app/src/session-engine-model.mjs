// Which agent core owns a remembered session, and how loadSessions splits the
// config's session ids between the running core and the other one. The ids
// themselves are never dropped from config: starting OpenClaude Desktop with the
// other core (CODE_DESKTOP_CORE=codex) brings those sessions back.

import { coreById, coreForEngine, sessionCore } from "../electron/core-registry.mjs";
import { tn } from "../electron/i18n/index.mjs";
import { foreignSessionRow } from "./foreign-sessions-model.mjs";

// Thread.cliVersion is "dsh <version>" from the DeepSeek bridge (harness codex-app-server threadObject),
// "<core id> <version>" from another bridge, and a bare semver from Codex (core-registry.mjs sessionCore).
export const sessionEngine = sessionCore;

// boot.core.engine from initialize → the core id ("codex", "deepseek", "zcode", …); no engine is Codex.
export const coreEngine = (core) => coreForEngine(core?.engine).id;

// The core a boot is about: the one that reported (boot.core), else, when the start failed ({connected:false, config}
// with no core), the chosen one (config.core; none is the DeepSeek core main falls back to, core-manager.cjs chosen()).
// A connected boot without a core report, or no boot yet, stays Codex (the fixtures' case).
export function bootEngine(boot) {
  if (boot?.core) return coreEngine(boot.core);
  if (boot && boot.connected === false) {
    const chosen = typeof boot.config?.core === "string" ? boot.config.core.trim() : "";
    return chosen ? coreById(chosen)?.id ?? chosen : "deepseek";
  }
  return coreEngine(undefined);
}

/**
 * @param {{ids?: string[], results?: PromiseSettledResult<{thread?: object}>[], metadata?: Record<string, object>, archivedIds?: string[], engine?: "codex"|"deepseek"}} input
 *   ids: config.threadIds, results: thread/read per id (same order),
 *   metadata: config.threadMetadata, archivedIds: config.archivedThreadIds.
 * @returns {{active: object[], archived: object[], otherEngine: number, missing: number, missingIds: string[], foreign: object[]}}
 *   active: read threads, newest first; archived: remembered rows this core
 *   can open; otherEngine: sessions recorded by another core;
 *   missing: other ids that could not be read; foreign: with `foreign` on, those other cores' sessions as sidebar rows
 *   (their remembered metadata, `foreignCore` naming the core that opens them, archived ones marked), newest first;
 *   `surfaceOf(id)` keeps out the sessions whose surface isn't the Code list's (Chat, Cowork).
 */
export function partitionSessions({ ids = [], results = [], metadata = {}, archivedIds = [], engine = "codex", foreign: listForeign = false, surfaceOf = null } = {}) {
  const active = [], archived = [], missingIds = [], others = [];
  const listed = (id) => listForeign && (typeof surfaceOf !== "function" || (surfaceOf(id) ?? "code") === "code");
  const foreignRow = (id, owner, archivedRow) => foreignSessionRow(metadata[id], owner, { archived: archivedRow });
  let otherEngine = 0, missing = 0;
  const foreign = (id) => {
    const owner = sessionEngine(metadata[id]);
    return owner !== null && owner !== engine;
  };
  ids.forEach((id, index) => {
    const result = results[index];
    if (result?.status === "fulfilled" && result.value?.thread) active.push(result.value.thread);
    else if (foreign(id)) { otherEngine += 1; if (listed(id)) others.push(foreignRow(id, sessionEngine(metadata[id]), false)); }
    else { missing += 1; missingIds.push(id); }
  });
  active.sort((a, b) => b.updatedAt - a.updatedAt);
  for (const id of archivedIds) {
    const meta = metadata[id];
    if (!meta) continue;
    const owner = sessionEngine(meta);
    // An unattributed row predates engine tags, so only Codex shows it.
    if (meta.modelProvider === 'cowork-vm' || owner === engine || (owner === null && engine === "codex")) archived.push({ ...meta, status: { type: "notLoaded" }, archived: true });
    else if (foreign(id)) { otherEngine += 1; if (listed(id)) others.push(foreignRow(id, owner, true)); }
  }
  others.sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0));
  return { active, archived, otherEngine, missing, missingIds, ...(listForeign ? { foreign: others } : {}) };
}

/**
 * Synchronous optimistic session partitioning for instant core switches: builds the sidebar list immediately from
 * remembered `config.threadMetadata` (and any previously loaded rows) without waiting for N × `thread/read` RPCs,
 * so the clicked session can open on the very next microtask while `loadSessions` refreshes in the background.
 */
export function partitionSessionsOptimistic({ ids = [], metadata = {}, archivedIds = [], engine = "codex", previousRows = [], foreign: listForeign = false, surfaceOf = null } = {}) {
  const prevById = new Map();
  for (const row of previousRows ?? []) if (row?.id) prevById.set(row.id, row);
  const results = ids.map((id) => {
    const meta = metadata[id];
    const owner = sessionEngine(meta);
    if (owner !== null && owner !== engine) return { status: "rejected", reason: null };
    const prev = prevById.get(id);
    if (prev || meta) {
      const { foreignCore: _drop, turns: _turns, ...base } = prev ?? meta;
      void _drop; void _turns;
      return { status: "fulfilled", value: { thread: { ...meta, ...base, id, status: prev?.status ?? { type: "notLoaded" } } } };
    }
    return { status: "rejected", reason: null };
  });
  return partitionSessions({ ids, results, metadata, archivedIds, engine, foreign: listForeign, surfaceOf });
}

// The one-line sidebar notice for sessions loadSessions kept out of the list.
export function hiddenSessionsNotice(hidden, engine = "codex") {
  const missing = hidden?.missing || 0;
  void engine;
  // Sessions that belong to the other core stay silently hidden (user preference); only real load failures are noted.
  return missing > 0 ? tn(missing, "{count} session could not be loaded.", "{count} sessions could not be loaded.", { count: missing }) : "";
}
