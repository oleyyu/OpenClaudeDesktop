// The Chat / Cowork list page's pure side (source-chats-page.jsx). Plain node imports it (tests/w13-chats-page.test.mjs),
// so nothing here reaches cds-core or a .jsx adapter (E42).
//
// Official sources:
// - web-live-482626c0a9 c03be4f3b-DWNcbQcL.js#q (cf2a44518 ChatsPageClient): the list page. Chats and Cowork tasks are one
//   list ("Chats and tasks"), filtered by All / Chat / Cowork / Archived, searched and then sorted by type or date, with
//   a selection bar that pins, marks, moves, archives and deletes. (was: 3.6556.2 c623cddd3 H, the "Tasks" page with
//   its Active / Archived / All filter.)
// - 3.6556.2 shared-11 OE / EE: the chat delete confirmation and its toasts (ChatDeleteDialog, used by the project page).
// Host boundary: the Shared filter (claude.ai share links) and the Code sessions of q (`chorusCodeEnabled`) have no part
// here; every session is local, so there is no paging, no "At least {count}" and no server search.
import { sessionSurface } from '../electron/surface-policy.mjs';
import { sessionArchived, sessionState, sessionUpdatedAt } from './sidebar-model.js';

export const CHATS_PAGE_DEFAULT_FILTER = 'all'; // q `T=t?"code":"all"`
// The debounce between the search field and the list (q `Pt=Ht(jt,300)`), and Ur's announcement timing (500 ms, then 4 s).
export const CHATS_SEARCH_DEBOUNCE_MS = 300;
export const CHATS_ANNOUNCE_DELAY_MS = 500;
export const CHATS_ANNOUNCE_CLEAR_MS = 4000;

const message = (defaultMessage, id) => Object.freeze({ defaultMessage, id });
export const CHATS_PAGE_MESSAGES = Object.freeze({
  // shared-62 Cs (title), q (search placeholder / label).
  title: message('{kind, select, tasks {Tasks} chats {Chats} other {Chats and tasks}}', 'vyCOis'),
  searchPlaceholder: message('{kind, select, tasks {Search tasks...} chats {Search chats...} other {Search chats and tasks...}}', 'eIP+cc'),
  searchLabel: message('Search your activity', 'CVFvNQ'),
  // si: the filter's items.
  filter: message('Filter by', '/lwQDx'),
  all: message('All', 'qSMN00'), chat: message('Chat', 'WTrOy3'), cowork: message('Cowork', '+MH0Vd'), archived: message('Archived', 'OHBd9p'),
  // K: the row's kind for assistive technology.
  chatRow: message('Chat', 'WTrOy3'), coworkRow: message('Task', '0wJ7N+'),
  sort: message('Sort by', '4WosAJ'), sortType: message('Type', '+U6ozc'), sortDate: message('Date', 'P7PLVj'),
  sortDisabled: message('Sort applies to search results', 'ai7Gsi'),
  select: message('Select', 'kQAf2d'), create: message('New', 'OHLefi'),
  selected: message('{count} selected', 'NKPfmm'), selectAll: message('Select all', '94Fg25VD0N'), deselectAll: message('Deselect all', 'Spd88H'),
  exitSelection: message('Exit selection', '6Gx7Qz'),
  untitled: message('Untitled', '3kbIhS7KZS'), needsAttention: message('Needs attention', 'J8cAGG'),
  moreOptions: message('More options for {chatName}', 'ukZKEV'),
  // Fi: the empty states.
  noMatch: message('Nothing matches “{query}”', 'wPm6Bl'), noArchived: message('Nothing archived yet.', 'srh54Z'), none: message('No activity yet.', 'NSk1hl'),
  // c06cf45c0 T.matching: the search result announcement.
  matching: message('{count, plural, one {# result} other {# results}} matching “{query}”', 'wYNwRc'),
  // c157492f9 je: the selection's actions.
  actions: message('Actions for the selection', 'VnrrKT'),
  pin: message('Pin', 'AJ2W7itqO2'), unpin: message('Unpin', 'nR6dLhVwqy'),
  markRead: message('Mark as read', '64Hq/+'), markUnread: message('Mark as unread', 'vLAPJD'),
  addToProject: message('Add to project', 'VTbz0v'), changeProject: message('Change project', 'NAUE4l'),
  archive: message('Archive', 'NOMnBofwOT'), unarchive: message('Unarchive', 'ftDYZo4V2C'), unarchiving: message('Unarchiving…', 'jBQAwv'),
  delete: message('Delete', 'K3r6DQW7h+'),
  pinFailed: message('{pinned, select, true {Couldn’t pin} other {Couldn’t unpin}} {count, plural, one {# task} other {# tasks}}. Try again.', 'y434cy'),
  // q: the confirmations and toasts.
  archiveTitle: message('Archive selected tasks?', 'eu9uwx'),
  archiveBody: message('{count, plural, one {# task} other {# tasks}} will be moved to Archived.', 'oSuu9l'),
  deleteTitle: message('Delete selected?', '1UMAVN'),
  deleteBody: message('{count, plural, one {# item} other {# items}} will be permanently deleted. This cannot be undone.', 'mXTcfX'),
  deleting: message('Deleting {count, plural, one {# item} other {# items}}…', '1CNdee'),
  done: message('{action, select, archive {{count, plural, one {# item archived} other {# items archived}}} unarchive {{count, plural, one {# item unarchived} other {# items unarchived}}} delete {{count, plural, one {# item deleted} other {# items deleted}}} other {{count, plural, one {# item} other {# items}}}}', 'xbT8N2'),
  failed: message('{action, select, archive {{count, plural, one {# item could not be archived} other {# items could not be archived}}} unarchive {{count, plural, one {# item could not be unarchived} other {# items could not be unarchived}}} delete {{count, plural, one {# item could not be deleted} other {# items could not be deleted}}} other {{count, plural, one {# item failed} other {# items failed}}}}.{canRetry, select, true { Try again.} other {}}', '56xTvg'),
  // The project picker (shared-27 CD) and the move's outcome.
  searchProjects: message('Search projects'), noProjects: message('No projects yet'), noProjectMatch: message('No matches'),
  moved: message('{moved, plural, one {Moved {moved} to {targetName}} other {Moved {moved} to {targetName}}}', 'xrkUqQszYE'),
  movedSkipped: message('{moved, plural, one {Moved {moved} to {targetName}} other {Moved {moved} to {targetName}}} · {skipped} skipped (not available for some sessions yet)', 'rfX1k9S18+'),
  nothingMoved: message('{skipped, plural, one {Nothing moved — {skipped} skipped (not available for some sessions yet)} other {Nothing moved — {skipped} skipped (not available for some sessions yet)}}', '0sXzpihi24'),
  moveSkips: message('{count, plural, one {# selected item can’t be moved and will be skipped.} other {# selected items can’t be moved and will be skipped.}}', 'WeqQrI'),
});

// shared-1 HeK (`chorusLabelKind`): "both" while chats and Cowork tasks are offered, "chats" with Cowork off.
export const chatsPageKind = merged => (merged ? 'both' : 'chats');
// q `j`: chat and cowork are offered as filters only when both kinds are listed (`chat:!Ye&&!O`, `cowork:!O`).
export const chatsPageSurfaces = kind => (kind === 'both' ? ['all', 'chat', 'cowork', 'archived'] : ['all', 'archived']);

// The rows the page lists, once each, most recent first. A local chat is a chat row, a Cowork session a task row; Code
// sessions belong to the Code pages, scheduled runs to Scheduled (q `!(It(e)&&…)`, It = shared-140 uT).
export function chatsPageRows(sessions = [], { metadata = {}, merged = false, state = {} } = {}) {
  const seen = new Set();
  const rows = [];
  for (const session of Array.isArray(sessions) ? sessions : []) {
    const surface = session?.id ? sessionSurface(session.id, metadata) : null;
    if (!session?.id || seen.has(session.id) || !(surface === 'chat' || (merged && surface === 'cowork'))) continue;
    const meta = metadata?.[session.id] ?? {};
    if (meta.scheduledTaskId != null || session.scheduledTaskId != null) continue;
    seen.add(session.id);
    const isArchived = sessionArchived(session), status = isArchived ? 'done' : sessionState(session, state);
    rows.push({
      ref: { kind: surface, id: session.id },
      title: (typeof session.name === 'string' && session.name.trim()) || (typeof session.title === 'string' && session.title.trim()) || null,
      summary: typeof session.preview === 'string' ? session.preview : '',
      updatedAtMs: sessionUpdatedAt(session),
      isArchived,
      isPinned: meta.pinned === true,
      isUnread: meta.unread === true,
      isBusy: status === 'working' || status === 'blocked',
      projectId: typeof meta.projectId === 'string' && meta.projectId ? meta.projectId : null,
      hostSession: session,
    });
  }
  return rows.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
}
export const chatsPageRowKey = row => row.ref.id;
// Ii: the brand dot ("Needs attention"): an archived row only when unread, else running, waiting, failed or unread.
export const chatsRowNeedsAttention = row => (row.isArchived ? row.isUnread : row.isBusy || row.isUnread);

// q's filter: Archived lists the archived rows; every other filter the rest, All also the archived tasks while searching
// (`Vt=P&&M==="all"&&!S`, Ti).
export function filterChatsPageRows(rows, filter = CHATS_PAGE_DEFAULT_FILTER, { searching = false } = {}) {
  if (filter === 'archived') return rows.filter(row => row.isArchived);
  if (filter === 'all') return rows.filter(row => !row.isArchived || (searching && row.ref.kind === 'cowork'));
  return rows.filter(row => !row.isArchived && row.ref.kind === filter);
}

// shared-161 bC: every word of the query is in the text.
const searchWords = query => String(query ?? '').trim().toLowerCase().split(/\s+/).filter(Boolean);
export const matchesEveryWord = (text, query) => { const lower = String(text ?? '').toLowerCase(); return searchWords(query).every(word => lower.includes(word)); };
// Ii `titleMatches ?? Pt(title, query) ?? query.split(/\s+/).flatMap(word => Pt(title, word) ?? [])`: the whole query, else
// its words. The ranges go to the highlighter in text order, without overlaps.
export function searchRanges(text, query) {
  const source = String(text ?? ''), lower = source.toLowerCase(), whole = String(query ?? '').trim().toLowerCase();
  if (!whole || lower.length !== source.length) return [];
  const at = lower.indexOf(whole);
  if (at !== -1) return [{ start: at, end: at + whole.length }];
  const ranges = [];
  for (const word of searchWords(whole)) { const index = lower.indexOf(word); if (index !== -1) ranges.push({ start: index, end: index + word.length }); }
  ranges.sort((a, b) => a.start - b.start || b.end - a.end);
  return ranges.reduce((kept, range) => {
    const last = kept.at(-1);
    if (last && range.start <= last.end) last.end = Math.max(last.end, range.end); else kept.push({ ...range });
    return kept;
  }, []);
}
// The matched message under a chat's title (`matchedSnippet`). claude.ai searches the messages on its server; locally it is
// the session's own preview text, cut around the first match.
const SNIPPET_LEAD = 40, SNIPPET_LENGTH = 160;
export function chatSearchSnippet(row, query) {
  if (row.ref.kind !== 'chat' || matchesEveryWord(row.title, query) || !matchesEveryWord(row.summary, query)) return null;
  const text = row.summary.replace(/\s+/g, ' ').trim(), first = searchRanges(text, query)[0]?.start ?? 0;
  const from = first > SNIPPET_LEAD ? Math.max(0, text.lastIndexOf(' ', first - SNIPPET_LEAD) + 1) : 0;
  const cut = text.slice(from, from + SNIPPET_LENGTH), shown = `${from > 0 ? '…' : ''}${cut}${from + SNIPPET_LENGTH < text.length ? '…' : ''}`;
  return { text: shown, matches: searchRanges(shown, query) };
}
// q: a task matches by title; a chat also by its messages (the server's part, here the preview).
export const searchChatsPageRows = (rows, query) => rows.filter(row => matchesEveryWord(row.title, query) || (row.ref.kind === 'chat' && matchesEveryWord(row.summary, query)));
// pn (shared-161 ct) then gi: by date, or by type while searching: chats before tasks, and the chats that only match in
// their messages after the tasks.
export function sortChatsPageRows(rows, { byType = false, query = '' } = {}) {
  const recent = [...rows].sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  if (!byType) return recent;
  const chats = recent.filter(row => row.ref.kind === 'chat'), tasks = recent.filter(row => row.ref.kind !== 'chat');
  if (!tasks.length) return chats;
  const titled = chats.filter(row => matchesEveryWord(row.title, query));
  return [...titled, ...tasks, ...chats.filter(row => !titled.includes(row))];
}

// cb5a8eb56 on: what the selected rows take. Archive is for tasks only; Unarchive takes archived tasks and chats; Delete
// takes them all. c157492f9 Pe: a row that is not archived can be pinned and moved; one that is not running can be marked.
export function chatsSelectionTargets(selectedKeys, byId) {
  const rows = selectedKeys.map(id => byId.get(id)).filter(Boolean);
  const live = rows.filter(row => !row.isArchived), pinned = live.filter(row => row.isPinned);
  const marks = rows.filter(row => !row.isBusy), unread = marks.filter(row => row.isUnread);
  const projects = new Set(live.map(row => row.projectId));
  return {
    rows,
    archive: live.filter(row => row.ref.kind === 'cowork'),
    unarchive: rows.filter(row => row.isArchived),
    pin: pinned.length ? [] : live, unpin: pinned,
    markRead: unread, markUnread: unread.length ? [] : marks,
    move: live, moveSkips: rows.length - live.length,
    sharedProjectId: projects.size === 1 ? [...projects][0] : null,
  };
}
// ca3da9891 de: a shift-click takes (or, on a selected row, drops) every row from the last one clicked to this one.
export function selectChatsRange(selectedIds, orderedKeys, clicked, anchor) {
  const only = selectedIds.size === 1 ? [...selectedIds][0] : undefined;
  const from = orderedKeys.indexOf(anchor !== null && selectedIds.has(anchor) ? anchor : only ?? clicked), to = orderedKeys.indexOf(clicked);
  const next = new Set(selectedIds), drop = selectedIds.has(clicked);
  const span = from === -1 || from === to ? [clicked] : orderedKeys.slice(Math.min(from, to), Math.max(from, to) + 1);
  for (const key of span) { if (drop) next.delete(key); else next.add(key); }
  return next;
}

// q Xa: runs the action per row. A rejection counts as failed; `false` is a run the person called off (a cancelled
// confirm), which is neither done nor reported.
export async function runChatsBulk(rows, run) {
  const settled = await Promise.allSettled(rows.map(row => Promise.resolve().then(() => run(row.hostSession))));
  const done = [], failed = [], explained = [];
  settled.forEach((result, at) => (result.status === 'rejected' ? failed : result.value === false ? explained : done).push(rows[at]));
  return { done, failed, explained, exit: failed.length + explained.length === 0 };
}
// q Za: "{count} items archived|unarchived|deleted", then "… could not be …" for the failures.
export function chatsBulkToasts(outcome, action, intl, { canRetry = false } = {}) {
  const toasts = [];
  if (outcome.done.length > 0) toasts.push({ message: intl.formatMessage(CHATS_PAGE_MESSAGES.done, { count: outcome.done.length, action }), variant: 'neutral' });
  if (outcome.failed.length > 0) toasts.push({ message: intl.formatMessage(CHATS_PAGE_MESSAGES.failed, { count: outcome.failed.length, action, canRetry: String(canRetry) }), variant: 'danger' });
  return toasts;
}
export function chatsMoveToast({ moved, skipped, targetName }, intl) {
  if (moved > 0 && skipped > 0) return { message: intl.formatMessage(CHATS_PAGE_MESSAGES.movedSkipped, { moved, skipped, targetName }), variant: 'neutral' };
  if (moved > 0) return { message: intl.formatMessage(CHATS_PAGE_MESSAGES.moved, { moved, targetName }), variant: 'neutral' };
  if (skipped > 0) return { message: intl.formatMessage(CHATS_PAGE_MESSAGES.nothingMoved, { skipped }), variant: 'danger' };
  return null;
}

// shared-11 OE: the dialog copy. `bulk` is OE's E (`conversationUuids` given), the count is `M.length || 1`.
export function chatDeleteDialogCopy(intl, messages, { count = 1, bulk = false } = {}) {
  const shown = count || 1;
  return {
    title: intl.formatMessage(bulk ? messages.deleteTitleCount : messages.deleteTitle, { count: shown }),
    description: intl.formatMessage(bulk ? messages.deleteBodyCount : messages.deleteBody, { count: shown }),
    confirmLabel: intl.formatMessage({ defaultMessage: 'Delete', id: 'K3r6DQW7h+' }),
    confirmVariant: 'danger',
  };
}

// shared-11 OE's delete run (P(M) for a bulk delete, the single conversation otherwise) over the host's delete:
// `remove(session)` resolves true once the local session is gone (main.jsx sessionAction("delete") → thread/delete),
// false when it was called off. The outcome is EE's shape: deleted ids, ids not deleted, and the explained ones
// (called off on purpose: a cancelled worktree confirm), which EE leaves out of the failure toast.
export async function deleteChats(ids, remove, byId) {
  const settled = await Promise.allSettled(ids.map(id => Promise.resolve().then(() => remove(byId.get(id)?.hostSession ?? { id }))));
  const deleted = [], notDeleted = [], explained = [];
  settled.forEach((result, at) => {
    const id = ids[at];
    if (result.status === 'fulfilled' && result.value !== false) deleted.push(id);
    else {
      notDeleted.push(id);
      if (result.status === 'fulfilled') explained.push(id);
    }
  });
  return { deleted, notDeleted, explained };
}
// shared-11 EE: "{count} chats deleted" for what went, "Failed to delete # chats. You can try again." for the rest.
export function chatDeleteOutcomeToasts(outcome, { intl, messages }) {
  const toasts = [];
  if (outcome.deleted.length > 0) toasts.push({ message: intl.formatMessage(messages.deletedCount, { count: outcome.deleted.length }), variant: 'neutral' });
  const failed = outcome.notDeleted.length - outcome.explained.length;
  if (failed > 0) toasts.push({ message: intl.formatMessage(messages.deleteFailedCount, { count: failed }), variant: 'danger' });
  return toasts;
}

export const chatsPageHref = id => `#chat-session/${encodeURIComponent(id)}`;
export function chatIdFromPageHref(href) {
  if (typeof href !== 'string' || !href.startsWith('#chat-session/')) return null;
  try { return decodeURIComponent(href.slice('#chat-session/'.length)); } catch { return null; }
}
