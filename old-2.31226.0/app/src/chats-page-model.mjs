// Chat lane (0.3 → 0.1 port, 0.3 src/chats-page-model.mjs and the 0.2 port): the Chat mode's Chats page. 0.3 lists the
// Chat surface's sessions with an Active / Archived filter and a search over title (first) and summary; 0.1 draws the
// page with its own 2.31226.0 parts (the generated Page / PageHeader the Projects page uses and the project session row),
// so a row here is a plain record. Pure: node --test loads it.
import { sessionSurface } from '../electron/surface-policy.mjs';
import { hiddenChatVersion } from '../electron/chat-branches-model.mjs';
import { isIncognitoSession } from '../electron/chat-incognito-model.mjs';
import { sessionArchived, sessionUpdatedAt } from './sidebar-model.js';

export const CHATS_PAGE_FILTERS = Object.freeze(['active', 'archived']);
export const CHATS_PAGE_DEFAULT_FILTER = 'active';

/** Whether the Chats page lists the session: a Chat, listed once (a branched chat by its shown version), never incognito. */
export function listedChat(session, metadata = {}) {
  return !!session?.id && sessionSurface(session.id, metadata) === 'chat' && !hiddenChatVersion(session.id, metadata) && !isIncognitoSession(session.id, metadata);
}

/** One Chat session as a page row: { id, title, summary, updatedAtMs, archived, starred, running, unread, hostSession }. */
export function chatPageRecord(session, { metadata = {}, state = {} } = {}) {
  const meta = metadata?.[session.id] ?? {};
  const title = (typeof session.name === 'string' && session.name.trim()) || (typeof session.title === 'string' && session.title.trim()) || null;
  return {
    id: session.id, title, summary: typeof session.preview === 'string' ? session.preview.trim() : '',
    updatedAtMs: sessionUpdatedAt(session) || 0, archived: sessionArchived(session), starred: meta.pinned === true,
    running: !!state?.active?.[session.id], unread: meta.unread === true, hostSession: session,
  };
}

/**
 * The page's rows for a filter ("active" | "archived") and a query: newest first; while searching, the rows whose title
 * starts with the query first (0.3 c2b74c150's startsWithQuery-first order), then the other title / summary matches.
 */
export function chatsPageRows(sessions = [], { filter = CHATS_PAGE_DEFAULT_FILTER, query = '', metadata = {}, state = {} } = {}) {
  const seen = new Set(), lower = String(query ?? '').trim().toLowerCase();
  const rows = [];
  for (const session of Array.isArray(sessions) ? sessions : []) {
    if (!listedChat(session, metadata) || seen.has(session.id)) continue;
    seen.add(session.id);
    if (sessionArchived(session) !== (filter === 'archived')) continue;
    const row = chatPageRecord(session, { metadata, state });
    if (!lower || (row.title ?? '').toLowerCase().includes(lower) || row.summary.toLowerCase().includes(lower)) rows.push(row);
  }
  rows.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  if (!lower) return rows;
  const leading = rows.filter((row) => (row.title ?? '').toLowerCase().startsWith(lower));
  return [...leading, ...rows.filter((row) => !leading.includes(row))];
}

/** Active and archived chat counts (the header subtitle and the tests). */
export function chatsPageCounts(sessions = [], metadata = {}) {
  let active = 0, archived = 0;
  const seen = new Set();
  for (const session of Array.isArray(sessions) ? sessions : []) {
    if (!listedChat(session, metadata) || seen.has(session.id)) continue;
    seen.add(session.id);
    if (sessionArchived(session)) archived++; else active++;
  }
  return { active, archived };
}

export const chatsPageHref = (id) => `#chat-session/${encodeURIComponent(id)}`;
export function chatIdFromPageHref(href) {
  if (typeof href !== 'string' || !href.startsWith('#chat-session/')) return null;
  try { return decodeURIComponent(href.slice('#chat-session/'.length)); } catch { return null; }
}
