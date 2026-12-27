// Host adapter for the 2.42304.0 session cycle (generated/code-current/session-cycle-rows.mjs; R3-sidebar2, cov7-02).
//
// shared-16 rm reads the folded groups and expands one through the dframe store: `r = W.getState()`,
// `r.collapsedGroups.includes(t)`, `n(() => r.expandGroup(t))` (W is shared-52 If). Locally the folded keys and the way
// to unfold one belong to SourceSidebar (its preferences' collapsedGroups and, in the sections layout, a section's own
// collapsed flag), so the sidebar connects them here; with no sidebar connected nothing is folded.
// (No imports: the generated rows module imports this one.)

let groups = null;
let v4Store = null;
const noGroups = Object.freeze({ collapsedGroups: Object.freeze([]), expandGroup: () => {} });

/** W (shared-52 If) for rm: getState() gives the folded keys and expandGroup(key) of the connected sidebar. */
export const sessionCycleGroupStore = Object.freeze({
  getState() {
    if (v4Store) {
      const store = v4Store;
      const state = store.getState?.() ?? {};
      const collapsed = new Set(Array.isArray(state.collapsedGroups) ? state.collapsedGroups : []);
      const scope = state.activeGroupScope;
      const sections = scope && state.codeSidebarByScope ? state.codeSidebarByScope[scope]?.sections : null;
      if (Array.isArray(sections)) {
        for (const section of sections) {
          if (section?.collapsed === true && typeof section.id === "string" && section.id) collapsed.add(section.id);
        }
      }
      return {
        collapsedGroups: [...collapsed],
        expandGroup: (key) => {
          const live = store.getState?.() ?? {};
          live.expandGroup?.(key);
          const liveScope = live.activeGroupScope;
          const liveSections = liveScope && live.codeSidebarByScope ? live.codeSidebarByScope[liveScope]?.sections : null;
          if (Array.isArray(liveSections) && liveSections.some((sec) => sec?.id === key && sec?.collapsed === true)) {
            live.setSectionView?.(key, { collapsed: false });
          }
        },
      };
    }
    if (!groups) return noGroups;
    const provider = groups;
    return { collapsedGroups: [...(provider.collapsedGroups() ?? [])], expandGroup: (key) => provider.expandGroup(key) };
  },
});

/** SourceSidebar: `collapsedGroups()` → the keys folded now; `expandGroup(key)` unfolds one. Returns the disconnect. */
export function connectSessionCycleGroups(provider) {
  groups = provider;
  return () => { if (groups === provider) groups = null; };
}

/** FrameSidebarNavHost: connect official v4 frame store (`store_shared92_Y`) so cycling unfolds collapsed v4 buckets. */
export function connectV4CycleGroups(frameStore) {
  v4Store = frameStore;
  return () => { if (v4Store === frameStore) v4Store = null; };
}
