// The Cowork (hub) sidebar list's own Group by / Sort by (Cowork port of the 0.3 model, ui-v3 src/hub-sidebar-model.mjs;
// official 2.42304.0 shared-21 FH / NH / MH: the Cowork list keeps its own grouping, default "none" off Code, and its
// Group and sort menu offers Date, Project, Unread, State, Custom groups and None, then Sort by). 0.2's Chat / Cowork
// list was always grouped by date; this keeps a per-mode view so the Cowork list follows its own menu. Pure: plain node
// imports it in tests (the store's storage is injectable).
//
// Locally: Project needs local projects (left out, the Code list has Folder grouping); Unread splits the list into
// Unread then Read (shared-22 iw: an open row that is not explicitly unread reads as read); State, Date, Custom groups
// and None are the list's existing buckets (src/sidebar-model.js buildSidebarGroups).

export const COWORK_VIEW_KEY = 'codeDesktop.coworkSidebarView';

/** The Group by values the Cowork menu offers, in the official order (Project aside), with None after a separator. */
export const COWORK_GROUP_OPTIONS = Object.freeze([['date', 'Date'], ['unread', 'Unread'], ['state', 'State'], ['custom', 'Custom groups'], ['none', 'None']]);
/** Sort by (official Ie / shared-11 gf, default "recency"). */
export const COWORK_SORT_OPTIONS = Object.freeze([['alpha', 'Name'], ['created', 'Date created'], ['recency', 'Last activity']]);

const GROUPS = new Set(COWORK_GROUP_OPTIONS.map(([value]) => value));
const SORTS = new Set(COWORK_SORT_OPTIONS.map(([value]) => value));
/** The default grouping is Date, the grouping the 0.2 Cowork list always had (official shared-52 M_ defaults to None off
 * Code; 0.2 keeps its existing list until the user picks another); an unknown stored value reads as the default. */
export const coworkGroupBy = (stored) => (GROUPS.has(stored) ? stored : 'date');
export const coworkSortBy = (stored) => (SORTS.has(stored) ? stored : 'recency');
export const coworkOffersEmptyGroups = (groupBy) => groupBy === 'custom';

/** A stored view, normalized: { groupBy, sortBy, showEmptyGroups }. */
export function coworkView(value) {
  const view = value && typeof value === 'object' ? value : {};
  return { groupBy: coworkGroupBy(view.groupBy), sortBy: coworkSortBy(view.sortBy), showEmptyGroups: view.showEmptyGroups === true };
}

/** The list preferences buildSidebarGroups runs for the Cowork list: Unread is laid out flat and split afterwards. */
export function coworkListPreferences(preferences, view) {
  const shown = coworkView(view);
  // stateActivityDays 0: the Cowork State grouping keeps every row (the Code list's "Last activity" window is its own).
  return { ...preferences, groupBy: shown.groupBy === 'unread' ? 'none' : shown.groupBy, sortBy: shown.sortBy, ascending: false,
    showEmptyGroups: shown.showEmptyGroups, stateActivityDays: 0 };
}

/** shared-22 iw: Unread, unless it is the open row and not explicitly marked unread. */
export function coworkRowUnread({ unread = false, open = false, explicitUnread = false } = {}) {
  return !!unread && !(open && !explicitUnread);
}

/**
 * iw over the list's groups (after buildSidebarGroups with groupBy "none"): the Pinned bucket stays first, then Unread
 * and Read ({key "unread-unread" / "unread-read"}), each only when it has rows. `factsOf(session)` answers
 * { unread, open, explicitUnread }.
 */
export function coworkUnreadGroups(groups, factsOf, label = (text) => text) {
  const out = [];
  const unread = [], read = [];
  for (const group of groups ?? []) {
    if (group.kind === 'pinned') { out.push(group); continue; }
    for (const session of group.sessions) (coworkRowUnread(factsOf(session)) ? unread : read).push(session);
  }
  if (unread.length) out.push({ key: 'unread-unread', label: label('Unread'), sessions: unread, kind: 'unread' });
  if (read.length) out.push({ key: 'unread-read', label: label('Read'), sessions: read, kind: 'unread' });
  return out;
}

/** The window's Cowork view: { getState, subscribe, set(patch) }, kept in localStorage (a per-window convenience). */
export function createCoworkViewStore({ storage = () => globalThis.localStorage } = {}) {
  const listeners = new Set();
  const read = () => { try { return coworkView(JSON.parse(storage()?.getItem(COWORK_VIEW_KEY) ?? 'null')); } catch { return coworkView(null); } };
  let state = read();
  return {
    getState: () => state,
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
    set(patch) {
      const next = coworkView({ ...state, ...patch });
      if (next.groupBy === state.groupBy && next.sortBy === state.sortBy && next.showEmptyGroups === state.showEmptyGroups) return;
      state = next;
      try { storage()?.setItem(COWORK_VIEW_KEY, JSON.stringify(state)); } catch {}
      for (const listener of [...listeners]) listener();
    },
  };
}
export const coworkViewStore = createCoworkViewStore();
