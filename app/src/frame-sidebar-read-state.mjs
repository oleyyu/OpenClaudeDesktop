// U-ALL-FIX-1126 fix2 (sidebar vs Scheduled read state). A Cowork / Chat row's unread in the official rail is shared-39 FE
// `e.source.kind === "cowork" ? XH(e.source.data, t)`, t = the cds-core shared-2 wH readState (`persisted.cowork-read-
// state.<account uuid>`, loaded by shared-2 IH → jH(account.uuid)). shared-2 XH:
//   if (!t) return !1; let n = t.sessions[id], r = !!t.explicitUnread?.[id] || n === 0;
//   if (e.unread === !1 && !r && !yH()) return !1; i = lastActivityAt ?? createdAt; return n === void 0 ? i > t.initializedAt : i > n;
// The host account has no uuid, so jH never ran and the readState stayed null: every Cowork row read, while the Scheduled
// page (cowork-home-model.mjs readState over the same metadata) drew the cw-rich run as "New run". The host metadata is the
// truth, mirrored the way cowork-home-model.mjs builds its readState: an unread session's watermark is 0, an explicit one also
// sits in explicitUnread; a watermark 0 the metadata no longer has becomes the mirror time (read). Plain module (node --test).
import { routineUnreadState } from './sidebar-routines-model.mjs';

/** Whether `id` reads unread through its watermark / explicitUnread alone (XH's `r`). */
export function readStateUnread(readState, id) {
  return readState.sessions[id] === 0 || !!readState.explicitUnread?.[id];
}

/** The readState the host metadata implies, on top of `current` (returned as is when nothing changes). */
// `readOnly`: only clear what the metadata no longer has unread (used after a store write the host did not make, e.g. the
// Scheduled detail restoring its run watermarks, source-routines.jsx restoreReadState); never re-add an unread the official
// code just cleared (its write-back to the metadata is still in flight).
export function coworkReadState(metadata, current, now = Date.now(), { readOnly = false } = {}) {
  if (readOnly && !current) return current;
  const { unreadIds, explicitUnreadIds } = routineUnreadState(metadata);
  const unread = new Set(unreadIds), explicit = new Set(explicitUnreadIds);
  const sessions = { ...(current?.sessions ?? {}) }, explicitUnread = { ...(current?.explicitUnread ?? {}) };
  let changed = !current;
  if (!readOnly) for (const id of unread) if (sessions[id] !== 0) { sessions[id] = 0; changed = true; }
  for (const [id, at] of Object.entries(sessions)) if (at === 0 && !unread.has(id)) { sessions[id] = now; changed = true; }
  if (!readOnly) for (const id of explicit) if (!explicitUnread[id]) { explicitUnread[id] = true; changed = true; }
  for (const id of Object.keys(explicitUnread)) if (!explicit.has(id)) { delete explicitUnread[id]; changed = true; }
  if (!changed) return current;
  return { ...(current ?? { initializedAt: now }), sessions, explicitUnread };
}

/** The sessions a store change marked read (unread through watermark / explicitUnread before, not after). */
export function readStateMarkedRead(before, after) {
  if (!before || !after || before === after) return [];
  const ids = new Set([...Object.keys(before.sessions), ...Object.keys(before.explicitUnread ?? {})]);
  return [...ids].filter((id) => readStateUnread(before, id) && !readStateUnread(after, id));
}
