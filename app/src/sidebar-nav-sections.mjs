import { store_shared92_Y as frameStore } from "./cds-core.mjs";

// code-bugcheck sidebar-1: the official Code nav (generated/frame-sidebar-nav) draws its custom sections from the frame
// store (cds-core store_shared92_Y): customGroupsByScope[activeGroupScope] (groups, assignments keyed `code:<id>`) and
// codeSidebarByScope's manual sections. The host's row menus (multi-select and single row) file sessions there, through
// the official writers (addSection, assignToSection), not into the host's config.customGroups, which that list never reads.
/** The active scope's custom-group record (groups, assignments, order), or null. */
export const navGroupRecord = (store) => { const state = store.getState(); return state.activeGroupScope ? state.customGroupsByScope?.[state.activeGroupScope] ?? null : null; };
export const navSections = {
  /** The Code custom sections, in the nav's section order: [{ id, name }]. */
  groups(store = frameStore) {
    const state = store.getState(), scope = state.activeGroupScope;
    if (!scope) return [];
    const order = new Map((state.codeSidebarByScope?.[scope]?.sections ?? []).map((section) => [section.id, section.order]));
    return (state.customGroupsByScope?.[scope]?.groups ?? []).filter((group) => (group.mode ?? "code") === "code")
      .map((group, index) => ({ id: group.id, name: group.name, at: order.get(group.id) ?? Number.MAX_SAFE_INTEGER, index }))
      .sort((a, b) => a.at - b.at || a.index - b.index).map(({ id, name }) => ({ id, name }));
  },
  /** The section a Code session is filed in, or null. */
  groupOf(id, store = frameStore) { return navGroupRecord(store)?.assignments?.[`code:${id}`] ?? null; },
  /** Files the sessions into a section (null: out of every section). False when the store refuses (no scope / not a section). */
  move(ids, groupId, store = frameStore) { return store.getState().assignToSection?.(ids.map((id) => `code:${id}`), groupId ?? null) === true; },
  /** A new section, with these sessions filed in it (shared-92 addSection; null while the store has no group scope). */
  create(name, ids = [], store = frameStore) {
    const section = store.getState().addSection?.(name) ?? null;
    if (section && ids.length) navSections.move(ids, section.id, store);
    return section;
  },
};
