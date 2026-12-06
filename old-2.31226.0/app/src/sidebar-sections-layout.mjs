// Native 0.1 Sidebar Sections layout model (zero src/generated/ imports).
// Uses ../electron/sidebar-sections-store.mjs and ../electron/generated/sidebar-sections-model.mjs.
import { buildSidebarGroups, normalizeSidebarPreferences, sessionArchived } from './sidebar-model.js';
import { sidebarSectionsFor } from '../electron/sidebar-sections-store.mjs';
import {
  customGroupKey, defaultSection, sessionsSectionId, pinnedSectionId, legacyGroupByFromSessions, effectiveGroupBy,
  sessionsGroupByFromLegacy, codeKeyPrefix, normalizeSections, customGroupKeyPrefix, moveSection,
} from '../electron/generated/sidebar-sections-model.mjs';

export const sectionSortableId = (id) => `section:${id}`;
export const SECTIONS_TRUNCATE_AT = Object.freeze({ manual: 5, grouped: 5, flat: 20, pinned: 20 });
export const SESSIONS_FLAT_KEY = 'sessions';
export const SESSIONS_VIEW_FIELDS = Object.freeze(['groupBy', 'sortBy', 'ascending', 'showEmptyGroups', 'showMetadata']);

export { customGroupKey, customGroupKeyPrefix, defaultSection, moveSection, pinnedSectionId, sessionsSectionId };

export function sidebarSectionsList({ sidebarSections, customGroups = [], sessionMetadata = {}, sidebarPreferences, projectOrder = [] } = {}) {
  const config = { customGroups, sessionMetadata, sidebarPreferences, projectOrder };
  const stored = Array.isArray(sidebarSections) && sidebarSections.length > 0 ? normalizeSections(sidebarSections) : null;
  return stored ? sidebarSectionsFor({ ...config, sidebarSections: stored, sidebarSectionsSeeded: true }) : sidebarSectionsFor(config);
}

export function sessionsSectionOf(sections = []) {
  return sections.find(section => section.id === sessionsSectionId) ?? defaultSection(sessionsSectionId);
}

export function sessionsGroupBy(sections = []) {
  const { groupBy } = sessionsSectionOf(sections);
  return effectiveGroupBy(groupBy === undefined ? undefined : legacyGroupByFromSessions(groupBy), 'code', true);
}

export function sectionsPreferences(preferences, sections = []) {
  const sessions = sessionsSectionOf(sections);
  return {
    ...normalizeSidebarPreferences(preferences),
    status: 'active',
    groupBy: sessionsGroupBy(sections),
    sortBy: sessions.sortBy,
    ascending: sessions.ascending,
    showEmptyGroups: sessions.show.emptyGroups,
    showMetadata: sessions.show.metadata,
  };
}

export function sessionsViewPatch(before, after) {
  const patch = {}, show = {};
  if (after.groupBy !== before.groupBy) patch.groupBy = sessionsGroupByFromLegacy(after.groupBy) ?? 'none';
  if (after.sortBy !== before.sortBy) patch.sortBy = after.sortBy;
  if (after.ascending !== before.ascending) patch.ascending = after.ascending;
  if (after.showMetadata !== before.showMetadata) show.metadata = after.showMetadata;
  if (after.showEmptyGroups !== before.showEmptyGroups) show.emptyGroups = after.showEmptyGroups;
  if (Object.keys(show).length) patch.show = show;
  return Object.keys(patch).length ? patch : null;
}

export function withLegacyListFields(next, legacy) {
  const kept = normalizeSidebarPreferences(legacy);
  return { ...normalizeSidebarPreferences(next), ...Object.fromEntries(SESSIONS_VIEW_FIELDS.map(field => [field, kept[field]])) };
}

/** Which manual custom groups have visible rows (or are kept while empty). */
export function visibleCustomGroups({ groups = [], assignments = {}, keptWhileEmpty = [], sessions = [] } = {}) {
  const kept = new Set(keptWhileEmpty);
  const activeKeys = new Set(sessions.map(s => `${codeKeyPrefix}${s?.ref?.id ?? s?.id ?? ''}`));
  const visible = new Set();
  for (const group of groups) {
    if (!group?.id) continue;
    if (kept.has(group.id)) { visible.add(group.id); continue; }
    for (const [key, assigned] of Object.entries(assignments)) {
      if (assigned === group.id && activeKeys.has(key)) { visible.add(group.id); break; }
    }
  }
  return visible;
}

const subGroupBy = (section) => section.groupBy === 'date' ? 'date' : section.groupBy === 'status' ? 'state' : null;

export function buildSidebarSections({
  sections = [], sessions = [], preferences, metadata = {}, customGroups = [], knownFolders = [], state = {}, fallbackCwd = '',
  now = Date.now(), locale, pinnedOrder = [], repoIdentities = {}, projectOrder = [], keptWhileEmpty = [], statusGrouping = true,
  extraGroupBy = null, models = [], cores = [], coreOf = null,
} = {}) {
  const basePrefs = sectionsPreferences(preferences, sections);
  const prefs = extraGroupBy === 'model' || extraGroupBy === 'core' ? { ...basePrefs, groupBy: extraGroupBy } : basePrefs;
  const groups = customGroups.filter(group => typeof group?.id === 'string' && group.id && typeof group.name === 'string' && group.name);
  const groupIds = new Set(groups.map(group => group.id));
  const common = { metadata, customGroups, knownFolders, state, fallbackCwd, now, locale, pinnedOrder, repoIdentities, projectOrder, search: '', models, cores, coreOf };
  const listed = buildSidebarGroups({ ...common, sessions, preferences: { ...prefs, groupBy: 'none' } });
  const pinnedBucket = listed.find(group => group.kind === 'pinned') ?? null;
  const rest = listed.find(group => group.kind === 'none')?.sessions ?? [];
  const groupOf = (session) => {
    const id = metadata[session.id]?.customGroupId;
    return typeof id === 'string' && groupIds.has(id) ? id : undefined;
  };
  const assignments = {};
  for (const [id, meta] of Object.entries(metadata ?? {})) {
    if (typeof meta?.customGroupId === 'string' && groupIds.has(meta.customGroupId)) assignments[codeKeyPrefix + id] = meta.customGroupId;
  }
  const rows = [...(pinnedBucket?.sessions ?? []), ...rest].map(session => ({ ref: { kind: 'code', id: session.id } }));
  const shownIds = prefs.showEmptyGroups ? undefined : visibleCustomGroups({ groups, assignments, keptWhileEmpty, sessions: rows });

  const layout = [], buckets = [];
  const manualSections = sections.filter(section => section.kind === 'manual' && (shownIds === undefined || shownIds.has(section.id)));
  const claimed = new Set();

  for (const section of sections) {
    if (section.kind === 'pinned') {
      const bucket = pinnedBucket && { ...pinnedBucket, truncateAt: SECTIONS_TRUNCATE_AT.pinned, sectionId: section.id };
      if (bucket) buckets.push(bucket);
      layout.push({ kind: 'pinned', section, key: 'pinned', bucket });
    } else if (section.kind === 'routines') {
      if (section.shown === true) layout.push({ kind: 'routines', section, key: 'routines' });
    } else if (section.kind === 'manual') {
      if (!manualSections.includes(section)) continue;
      const group = groups.find(entry => entry.id === section.id);
      const label = group?.name ?? section.name;
      const key = customGroupKey(section.id);
      const own = rest.filter(session => groupOf(session) === section.id);
      for (const s of own) claimed.add(s.id);
      const by = subGroupBy(section);
      const view = { ...prefs, groupBy: by === 'state' && !statusGrouping ? 'none' : by ?? 'none', sortBy: section.sortBy, ascending: section.ascending };
      const grouped = buildSidebarGroups({ ...common, sessions: own, preferences: view }).filter(g => g.kind !== 'pinned');
      const sectionBuckets = by
        ? grouped.map(b => ({ ...b, key: `${sectionSortableId(section.id)}:${b.key}`, truncateAt: Infinity, sectionId: section.id, ownSection: true, showMetadata: section.show?.metadata !== false, heading: 'group' }))
        : [{ key, label, kind: 'custom', sessions: own, truncateAt: SECTIONS_TRUNCATE_AT.manual, sectionId: section.id, ownSection: true, showMetadata: section.show?.metadata !== false }];
      buckets.push(...sectionBuckets);
      layout.push({ kind: 'manual', section, key, label, buckets: sectionBuckets });
    } else if (section.kind === 'sessions') {
      const remaining = rest.filter(session => !claimed.has(session.id) && !sessionArchived(session, metadata));
      const grouped = buildSidebarGroups({ ...common, sessions: remaining, preferences: prefs }).filter(g => g.kind !== 'pinned');
      const truncateAt = prefs.groupBy !== 'none' ? SECTIONS_TRUNCATE_AT.grouped : SECTIONS_TRUNCATE_AT.flat;
      const sectionBuckets = grouped.map(b => ({
        ...b,
        key: prefs.groupBy === 'none' ? SESSIONS_FLAT_KEY : b.key,
        truncateAt,
        sectionId: section.id,
        showMetadata: section.show?.metadata !== false,
      }));
      buckets.push(...sectionBuckets);
      layout.push({ kind: 'sessions', section, key: SESSIONS_FLAT_KEY, buckets: sectionBuckets });
    }
  }
  return { preferences: prefs, layout, buckets, assignments, shownIds };
}
