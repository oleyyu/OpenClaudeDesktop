// port-v01 (0.3 → 0.1, code lane): the nested sessions of a session, for the question before archive / delete (0.3
// sidebar-bulk-model nestedSessionFamily / nestedFamilyAsks / singleDeleteStep / familyWorktreeProbe, 3.6556.2 c48ea26ad
// F / Y; 2.42304.0 shared-11 df sideSessionDetachable). Pure. The lineage is 0.1's own: sessionMetadata[id].spawnedFrom
// {sessionId, sideSession: true, sharedCheckout?} nests a side session under its parent (sidebar-model.js sideParent)
// until lineageDetached; a fork (forkedFrom) is no nested session here, as in the official family.
import { sessionArchived } from "./sidebar-model.js";

/** shared-11 Pl over a 0.1 session: {sessionId, spawnedFrom, lineageDetached, isArchived}. */
export function nestedSessionRecord(session, metadata = {}) {
  const meta = metadata?.[session.id] ?? {};
  return { sessionId: session.id, spawnedFrom: meta.spawnedFrom, lineageDetached: meta.lineageDetached === true, isArchived: sessionArchived(session) };
}

const lineageParent = (record) => (record.lineageDetached || record.spawnedFrom?.sideSession !== true ? undefined : record.spawnedFrom.sessionId);

/** shared-11 Iu(e, !0) stand-in: a session's parent when that parent is listed (an archived parent holds no live child). */
export function nestedLineageParents(records) {
  const byId = new Map(records.map((record) => [record.sessionId, record])), parents = new Map();
  for (const record of records) {
    const parentId = lineageParent(record), parent = typeof parentId === "string" && parentId !== record.sessionId ? byId.get(parentId) : undefined;
    if (parent && !(parent.isArchived && !record.isArchived)) parents.set(record.sessionId, parentId);
  }
  return parents;
}

/** shared-11 df: a live side session with a listed parent that does not share its parent's checkout can move to the top. */
export function nestedSessionDetachable(records, sessionId, parents = nestedLineageParents(records)) {
  const record = records.find((entry) => entry.sessionId === sessionId);
  return !!record && !record.isArchived && record.spawnedFrom?.sharedCheckout !== true && parents.has(sessionId);
}

/**
 * c48ea26ad F over the local lineage: a delete counts archived members, an archive only live ones. `nested` lists a
 * member's own nested sessions before it; `detachable` are the direct children that can move to the top level,
 * `boundCount` the members under none of them (a shared checkout goes with its parent), `canStay` the rest and
 * `workingCount` the live, unbound members that are running.
 */
export function nestedSessionFamily(sessionId, action, { sessions = [], metadata = {}, isWorking = () => false } = {}) {
  const records = sessions.filter((session) => session?.id).map((session) => nestedSessionRecord(session, metadata));
  const byId = new Map(records.map((record) => [record.sessionId, record]));
  const children = new Map();
  for (const record of records) {
    const parent = lineageParent(record);
    if (typeof parent !== "string" || parent === record.sessionId || !byId.has(parent)) continue;
    if (action !== "delete" && record.isArchived) continue;
    children.set(parent, [...(children.get(parent) ?? []), record]);
  }
  const walk = (id, seen = new Set([id])) => {
    const out = [];
    for (const child of children.get(id) ?? []) if (!seen.has(child.sessionId)) { seen.add(child.sessionId); out.push(...walk(child.sessionId, seen), child); }
    return out;
  };
  const nested = walk(sessionId);
  const parents = nestedLineageParents(records);
  const detachable = (children.get(sessionId) ?? []).filter((child) => nestedSessionDetachable(records, child.sessionId, parents));
  const free = new Set(detachable.flatMap((child) => [child.sessionId, ...walk(child.sessionId).map((member) => member.sessionId)]));
  const bound = new Set(nested.filter((member) => !free.has(member.sessionId)).map((member) => member.sessionId));
  return {
    nested: nested.map((member) => member.sessionId),
    detachable: detachable.map((child) => child.sessionId),
    boundCount: bound.size,
    canStay: nested.map((member) => member.sessionId).filter((id) => !bound.has(id)),
    workingCount: nested.filter((member) => !member.isArchived && !bound.has(member.sessionId) && isWorking(member.sessionId)).length,
  };
}

/** c48ea26ad Y: an archive asks when some member could stay, a delete when one can be detached. */
export function nestedFamilyAsks(family, action) {
  return action === "archive" ? family.nested.length > family.boundCount : family.detachable.length > 0;
}

/** A single delete after the nested question: "cancel" (null), "confirm" (nothing was asked: the Delete session?
 * confirm), or "delete" (the question was answered: straight to the delete, only a dirty worktree asks again). */
export function singleDeleteStep(nestedAnswer) {
  return nestedAnswer === null ? "cancel" : nestedAnswer === undefined ? "confirm" : "delete";
}

/** "Delete all"'s check: one worktree-status read per member, at most `limit` at a time; `done` settles once all have,
 * `statusFor(id)` is that member's read (null when it failed). */
export function familyWorktreeProbe(ids, call, { limit = 8 } = {}) {
  const reads = new Map(), waiting = [...new Set(ids)];
  let running = 0, finish;
  const done = new Promise((resolve) => { finish = resolve; });
  const pump = () => {
    while (running < limit && waiting.length) {
      const id = waiting.shift();
      running++;
      const read = Promise.resolve().then(() => call("worktree-status", { threadId: id })).catch(() => null);
      reads.set(id, read);
      read.then(() => { running--; pump(); });
    }
    if (!running && !waiting.length) finish();
  };
  const order = [...waiting];
  pump();
  return {
    done,
    statusFor: (id) => reads.get(id) ?? (order.includes(id) ? done.then(() => reads.get(id)) : undefined),
  };
}
