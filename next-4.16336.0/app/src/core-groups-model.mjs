// Multi-core sidebar, the pure parts: which cores the Code list shows a section for (Group by › Core in
// frame-sidebar-nav-groups.jsx), the rows of each, the cores the user imported into the sidebar (Import Core,
// source-import-core.jsx), and the model catalogs a core reported when it last ran (so a move to a core that is not
// running can still offer its models: OpenCode's provider › model menu).
import { modelProviderGroups, pickableModels, providerModelName } from "./model-menu-model.mjs";

const modelKey = (model) => model?.model || model?.id;

/** localStorage: the cores Import Core put in the sidebar, in the order they were added. */
export const SIDEBAR_CORES_KEY = "openclaude.sidebarCores";
/** localStorage: the cores explicitly hidden from the sidebar via Import Core. */
export const HIDDEN_CORES_KEY = "openclaude.hiddenCores";
/** localStorage: "1" while the Code sidebar hides sessions (and empty sections) of other cores. */
export const HIDE_OTHER_CORES_KEY = "openclaude.hideOtherCores";
/** localStorage: each core's model catalog as it last reported it ({[core]: {at, models}}). */
export const CORE_CATALOGS_KEY = "openclaude.coreCatalogs";
const MAX_CORES = 32, MAX_MODELS = 400;
const CORE_ID = /^[a-z0-9][a-z0-9._-]{0,63}$/;

const text = (value) => (typeof value === "string" ? value : "");
const readJson = (storage, key) => { try { const raw = storage?.getItem(key); return raw ? JSON.parse(raw) : null; } catch { return null; } };
const writeJson = (storage, key, value) => { try { storage?.setItem(key, JSON.stringify(value)); return true; } catch { return false; } };

function readCoreIdList(storage, key) {
  const list = readJson(storage, key);
  return Array.isArray(list) ? [...new Set(list.filter((id) => typeof id === "string" && CORE_ID.test(id)))].slice(0, MAX_CORES) : [];
}
function addCoreId(storage, key, id) {
  const list = readCoreIdList(storage, key);
  if (typeof id !== "string" || !CORE_ID.test(id)) return list;
  const next = list.includes(id) ? list : [...list, id].slice(-MAX_CORES);
  writeJson(storage, key, next);
  return next;
}
function removeCoreId(storage, key, id) {
  const next = readCoreIdList(storage, key).filter((entry) => entry !== id);
  writeJson(storage, key, next);
  return next;
}

/** The cores the user added to the sidebar (Import Core), valid ids only. */
export function readSidebarCores(storage) {
  return readCoreIdList(storage, SIDEBAR_CORES_KEY);
}
/** Adds a core to the sidebar's list (kept once, at the end); returns the new list. */
export function addSidebarCore(storage, id) {
  return addCoreId(storage, SIDEBAR_CORES_KEY, id);
}
/** Takes a core off the sidebar's list (its sessions still show while it has any). */
export function removeSidebarCore(storage, id) {
  return removeCoreId(storage, SIDEBAR_CORES_KEY, id);
}
/** The cores the user hid from the sidebar (Import Core), valid ids only. */
export function readHiddenCores(storage) {
  return readCoreIdList(storage, HIDDEN_CORES_KEY);
}
/** Hides a core (and its sessions) from the sidebar; returns the new hidden list. */
export function hideSidebarCore(storage, id) {
  return addCoreId(storage, HIDDEN_CORES_KEY, id);
}
/** Restores a hidden core to the sidebar; returns the new hidden list. */
export function unhideSidebarCore(storage, id) {
  return removeCoreId(storage, HIDDEN_CORES_KEY, id);
}
/** Whether the Code sidebar currently hides sessions of other agent cores. */
export function readHideOtherCores(storage) {
  try { return storage?.getItem(HIDE_OTHER_CORES_KEY) === "1"; } catch { return false; }
}
/** Persists whether the Code sidebar hides sessions of other agent cores. */
export function writeHideOtherCores(storage, hidden) {
  const next = hidden === true;
  try { if (next) storage?.setItem(HIDE_OTHER_CORES_KEY, "1"); else storage?.removeItem(HIDE_OTHER_CORES_KEY); } catch { /* private mode */ }
  return next;
}
/** Keeps only visible cores' sessions (`hide` hides all foreign cores; `hiddenCores` hides specific ones). */
export function filterOtherCoreSessions(sessions, { hide = false, hiddenCores = [], isForeign = () => false, foreignCoreOf = null } = {}) {
  if (!Array.isArray(sessions)) return [];
  const hiddenSet = new Set(Array.isArray(hiddenCores) ? hiddenCores : []);
  if (!hide && hiddenSet.size === 0) return sessions;
  return sessions.filter((session) => {
    if (hide && isForeign(session)) return false;
    if (hiddenSet.size > 0 && typeof foreignCoreOf === "function") {
      const core = foreignCoreOf(session);
      if (core && hiddenSet.has(core)) return false;
    }
    return true;
  });
}

// The fields of a catalog entry the menus read (model-menu-model.mjs: modelKey, modelProviderId, providerModelName,
// pickableModels, isDefault, section): a catalog keeps only these.
const CATALOG_FIELDS = ["model", "id", "displayName", "name", "description", "provider", "section", "isDefault", "hidden", "removed"];
function compactModel(entry) {
  if (!entry || typeof entry !== "object") return null;
  const out = {};
  for (const field of CATALOG_FIELDS) {
    const value = entry[field];
    if (typeof value === "string" ? value.length <= 300 : typeof value === "boolean") out[field] = value;
  }
  return typeof modelKey(out) === "string" ? out : null;
}
/** Keeps a core's catalog (the models it reported on connect) for the menus that offer it while it isn't running. */
export function rememberCoreCatalog(storage, core, models, { now = Date.now() } = {}) {
  if (typeof core !== "string" || !CORE_ID.test(core) || !Array.isArray(models) || !models.length) return false;
  const list = models.slice(0, MAX_MODELS).map(compactModel).filter(Boolean);
  if (!list.length) return false;
  const all = readJson(storage, CORE_CATALOGS_KEY);
  const next = { ...(all && typeof all === "object" && !Array.isArray(all) ? all : {}), [core]: { at: now, models: list } };
  // Oldest first out past the cap.
  const keys = Object.keys(next).sort((a, b) => (next[a]?.at ?? 0) - (next[b]?.at ?? 0));
  while (keys.length > MAX_CORES) delete next[keys.shift()];
  return writeJson(storage, CORE_CATALOGS_KEY, next);
}
/** A core's remembered catalog, [] when it never ran here. */
export function coreCatalog(storage, core) {
  const entry = readJson(storage, CORE_CATALOGS_KEY)?.[core];
  return Array.isArray(entry?.models) ? entry.models.map(compactModel).filter(Boolean) : [];
}

/**
 * The model choice a move to `core` offers: its catalog's providers, each with its models (a catalog that spans
 * providers: OpenCode's Claude, GPT, Zen and the user's own), or null when the core has a single provider or no
 * remembered catalog (the move then keeps the core's own default).
 * @returns {null | Array<{id: string, name: string, models: Array<{model: string, name: string, isDefault: boolean}>}>}
 */
export function moveModelMenu(models) {
  const groups = modelProviderGroups(Array.isArray(models) ? models : []);
  if (!groups) return null;
  return groups.map((group) => ({ id: group.id, name: group.name,
    models: group.models.map((entry) => ({ model: modelKey(entry), name: providerModelName(entry), isDefault: entry.isDefault === true })) }))
    .filter((group) => group.models.length > 0);
}
/** Whether `model` is one a core's remembered catalog still offers. */
export function catalogOffers(models, model) {
  return typeof model === "string" && !!model && pickableModels(Array.isArray(models) ? models : []).some((entry) => modelKey(entry) === model);
}

/**
 * The cores the Code list shows a section for, in order: the running core, then the cores whose sessions are listed
 * (in the order the list meets them), then the ones the user added (Import Core) that are set up here.
 * @param {object} input
 * @param {string | null} input.running the core that runs now
 * @param {Array<object>} input.sessions the Code sessions
 * @param {(session: object) => string | null} input.coreOf a session's core (a foreign row's, else the running one)
 * @param {string[]} [input.added] readSidebarCores
 * @param {string[]} [input.hidden] readHiddenCores (non-running cores hidden from the sidebar)
 * @param {Set<string> | null} [input.installed] the cores set up here (cores list), null while unknown
 * @param {(id: string) => string} [input.nameOf]
 * @returns {Array<{id: string, name: string, running: boolean}>}
 */
export function sidebarCoreList({ running = null, sessions = [], coreOf = () => null, added = [], hidden = [], installed = null, nameOf = (id) => id }) {
  const hiddenSet = new Set(Array.isArray(hidden) ? hidden : []);
  const order = [];
  const push = (id) => {
    if (typeof id === "string" && id && !order.includes(id) && (id === running || !hiddenSet.has(id))) order.push(id);
  };
  push(running);
  for (const session of Array.isArray(sessions) ? sessions : []) push(coreOf(session) ?? running);
  for (const id of Array.isArray(added) ? added : []) if (!installed || installed.has(id)) push(id);
  return order.map((id) => ({ id, name: text(nameOf(id)) || id, running: id === running }));
}

/**
 * Group by › Core's buckets: the list's rows (the official row: {ref: {kind, id}, source: {data}}) by their session's
 * core, one per listed core in `cores` order (an empty one too: it is where a session of another core can be dropped),
 * then any core a row names that the list doesn't.
 */
export function coreSessionBuckets(rows = [], cores = [], coreOf = () => null) {
  const buckets = new Map();
  for (const core of Array.isArray(cores) ? cores : []) buckets.set(core.id, { key: core.id, core: core.id, label: core.name, running: core.running === true, rows: [] });
  const fallback = (Array.isArray(cores) ? cores : []).find((core) => core.running)?.id ?? null;
  for (const row of Array.isArray(rows) ? rows : []) {
    const id = row?.ref?.id ?? row?.source?.data?.id ?? null;
    const core = (id ? coreOf(id) : null) ?? fallback;
    if (!core) continue;
    let bucket = buckets.get(core);
    if (!bucket) buckets.set(core, bucket = { key: core, core, label: core, running: false, rows: [] });
    bucket.rows.push(row);
  }
  return [...buckets.values()];
}

/**
 * Import Core's rows: every core the cores list knows and every bundled pack not added yet, each with what the dialog
 * offers for it, in sections ("sidebar": running or added; "ready": set up here, one click to add; "install": a release
 * to download or a pack to add). A core that can't be set up here (a built-in core not found, an adapter missing) is
 * left out.
 * @param {{cores?: object[]} | null} listing call("cores", {op: "list"})
 * @param {object[]} bundled call("extensions", {op: "list"}).bundled
 * @param {{running?: string | null, inSidebar?: Set<string> | string[]}} options
 * @returns {Array<{id: string, name: string, vendor: string, brand: string | null, about: string, state: string,
 *   section: string, download: object | null, release: object | null, path: string | null}>}
 */
export function importCoreRows(listing, bundled = [], { running = null, inSidebar = [] } = {}) {
  const added = inSidebar instanceof Set ? inSidebar : new Set(Array.isArray(inSidebar) ? inSidebar : []);
  const rows = [];
  for (const core of Array.isArray(listing?.cores) ? listing.cores : []) {
    if (!core || typeof core.id !== "string" || !core.id) continue;
    const base = { id: core.id, name: text(core.name) || core.id, vendor: text(core.vendor), brand: text(core.brand) || null,
      about: text(core.models) || text(core.tagline), download: core.download ?? null, release: core.release ?? null, path: null };
    let state;
    if (core.download) state = "downloading";
    else if (core.installed === true) state = core.id === running ? "running" : added.has(core.id) ? "added" : "ready";
    else if (core.kind !== "builtin" && core.release) state = "download";
    else continue;
    rows.push({ ...base, state, section: state === "running" || state === "added" ? "sidebar" : state === "ready" ? "ready" : "install" });
  }
  const known = new Set(rows.map((row) => row.id));
  for (const offer of Array.isArray(bundled) ? bundled : []) {
    if (!offer || typeof offer.id !== "string" || !offer.id || known.has(offer.id) || !text(offer.path)) continue;
    rows.push({ id: offer.id, name: text(offer.name) || offer.id, vendor: text(offer.vendor), brand: text(offer.brand) || null, about: text(offer.models),
      download: null, release: null, path: offer.path, state: "pack", section: "install" });
  }
  const order = { sidebar: 0, ready: 1, install: 2 };
  return rows.map((row, index) => ({ row, index })).sort((a, b) => order[a.row.section] - order[b.row.section] || (a.row.state === "running" ? -1 : b.row.state === "running" ? 1 : 0) || a.index - b.index).map(({ row }) => row);
}
