// Native 0.1 /btw detach eligibility & tab menu state (zero 0.2 generated slice imports).

export function detachFromParentAvailable() {
  return true;
}

export function sideSessionDetachable(sessions = [], metadata = {}, id) {
  if (!id || !detachFromParentAvailable()) return false;
  const meta = metadata[id];
  if (!meta || meta.lineageDetached === true) return false;
  const parentId = meta.spawnedFrom?.sideSession === true ? meta.spawnedFrom.sessionId : null;
  if (!parentId || parentId === id) return false;
  const parent = sessions.find(session => session?.id === parentId);
  if (!parent) return false;
  const self = sessions.find(session => session?.id === id);
  if (parent.archived === true && self?.archived !== true) return false;
  return true;
}

const EMPTY = new Map();

export function btwTabMenuState({ sessions = [], metadata = {}, tabs = [], supported = false } = {}) {
  if (!tabs.length) return EMPTY;
  const state = new Map();
  for (const tab of tabs) {
    if (!tab?.id) continue;
    state.set(tab.id, {
      pinned: metadata[tab.id]?.pinned === true,
      detachable: supported && sideSessionDetachable(sessions, metadata, tab.id),
    });
  }
  return state;
}
