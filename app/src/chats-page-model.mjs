// Chat lane (0.3 → 0.2 port, 0.3 src/chats-page-model.mjs): the Chat mode's Chats page. 0.3 lists the Chat surface's
// sessions with an Active / Archived filter and a search over title and summary; 0.2 draws it with its own 2.42304.0
// sessions page parts (generated/code-current sessions-page-*), so a row here is that page's record with the "chat"
// kind (sessions-page-row.mjs reads ref.kind / source.kind "chat" as a Chat row). Pure: node --test loads it.
import { sessionPageRecord } from './sessions-page-model.mjs';
import { sessionSurface } from '../electron/surface-policy.mjs';
import { hiddenChatVersion } from '../electron/chat-branches-model.mjs';
import { isIncognitoSession } from '../electron/chat-incognito-model.mjs';
import { sessionArchived } from './sidebar-model.js';

export const CHATS_PAGE_FILTERS = Object.freeze(['chat', 'archived']);
export const CHATS_PAGE_DEFAULT_FILTER = 'chat';

/** A Chat session as the sessions page's record, kind "chat". */
export function chatPageRecord(session, context = {}) {
  const record = sessionPageRecord(session, context);
  return { ...record, ref: { kind: 'chat', id: session.id }, summary: typeof session.preview === 'string' ? session.preview : '',
    source: { kind: 'chat', data: { ...record.source.data, uuid: session.id } } };
}

/** Whether the Chats page lists the session: a Chat, listed once (a branched chat by its shown version), never incognito. */
export function listedChat(session, metadata = {}) {
  return !!session?.id && sessionSurface(session.id, metadata) === 'chat' && !hiddenChatVersion(session.id, metadata) && !isIncognitoSession(session.id, metadata);
}

const matches = (row, lower) => !lower || (row.title ?? '').toLowerCase().includes(lower) || (row.summary ?? '').toLowerCase().includes(lower);

/**
 * The page's rows for a filter ("chat": active, "archived") and a query: newest first; while searching, the rows whose
 * title starts with the query first (0.3 c2b74c150's startsWithQuery-first order), then the other matches.
 */
export function chatsPageRows(sessions = [], { filter = CHATS_PAGE_DEFAULT_FILTER, query = '', metadata = {}, state = {}, repoIdentities = {} } = {}) {
  const seen = new Set(), lower = String(query ?? '').trim().toLowerCase();
  const rows = [];
  for (const session of Array.isArray(sessions) ? sessions : []) {
    if (!listedChat(session, metadata) || seen.has(session.id)) continue;
    seen.add(session.id);
    if (sessionArchived(session) !== (filter === 'archived')) continue;
    const row = chatPageRecord(session, { state, metadata, repoIdentities });
    if (matches(row, lower)) rows.push(row);
  }
  rows.sort((a, b) => (b.updatedAtMs ?? 0) - (a.updatedAtMs ?? 0));
  if (!lower) return rows;
  const leading = rows.filter((row) => (row.title ?? '').toLowerCase().startsWith(lower));
  return [...leading, ...rows.filter((row) => !leading.includes(row))];
}

/** Counts for the sidebar row's tooltip and the tests: active and archived chats. */
export function chatsPageCounts(sessions = [], metadata = {}) {
  let active = 0, archived = 0;
  for (const session of Array.isArray(sessions) ? sessions : []) if (listedChat(session, metadata)) sessionArchived(session) ? archived++ : active++;
  return { active, archived };
}

export const chatsPageHref = (id) => `#chat-session/${encodeURIComponent(id)}`;
export function chatIdFromPageHref(href) {
  if (typeof href !== 'string' || !href.startsWith('#chat-session/')) return null;
  try { return decodeURIComponent(href.slice('#chat-session/'.length)); } catch { return null; }
}
