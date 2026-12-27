// One split-view store per renderer (window): the split-view-model.mjs grid state (the reference's pane store,
// shared-16 Q), each pane's App as handlers (navigate / focus / settings), and the window layout reported to
// main.cjs ("window-layout", "split-menu-state") so menus, routing and relaunch follow it. No React here
// (source-split-view.jsx subscribes with useSyncExternalStore), so it is unit-testable.
//
// Panes are addressed by index (0 the primary, i > 0 state.panes[i - 1]) like the reference's paneIndex, but an
// App registers under its pane's stable key: closing or moving a pane shifts the indexes, never the Apps.
import * as model from "./split-view-model.mjs";

const PRIMARY = "primary";

// Browser timers require their Window receiver; preserve it for the default
// clock while allowing injected clocks to retain their own receiver.
// allowSplit false: a session popout (B27; c2189a16b "popout_has_no_panes"): the window shows its one session, so
// opening, restoring, moving or dropping panes and the View › Split View commands change nothing there.
export function createSplitViewStore({ report = () => {}, timers = globalThis, delay = 250, allowSplit = true } = {}) {
  let state = model.emptySplit, slotVersion = 0, view = { ...state, slotVersion }, timer = null;
  let reported = { layout: null, menu: null };
  const listeners = new Set();
  const slots = new Map(); // pane key → the element its App portals into
  const handlers = new Map(); // pane key (or "primary") → { navigate, focus, settings?, windowKey? }
  // Effects for a pane whose App has not registered yet (a new pane mounts after it opens).
  const pending = new Map();

  const keyAt = (index, from = state) => (index === 0 ? PRIMARY : from.panes[index - 1]?.key ?? null);
  const notify = () => { view = { ...state, slotVersion }; for (const listener of [...listeners]) listener(); };
  function sendReport() {
    timer = null;
    const layout = model.splitLayout(state), menu = model.splitMenuState(state);
    const layoutKey = JSON.stringify(layout), menuKey = JSON.stringify(menu);
    if (layoutKey === reported.layout && menuKey === reported.menu) return;
    const changed = { layout: layoutKey !== reported.layout ? layout : null, menu: menuKey !== reported.menu ? menu : null };
    reported = { layout: layoutKey, menu: menuKey };
    try { report(changed); } catch {}
  }
  function scheduleReport() {
    timers.clearTimeout(timer);
    timer = timers.setTimeout(sendReport, delay);
  }
  // What main.cjs routes by (windowsShowing: unread marks, notifications' window, a session another window shows):
  // a change of the sessions shown is reported at once; weights, the row split and focus wait for the debounce.
  const shownKey = (value) => { const layout = model.splitLayout(value); return [layout.current ?? "", ...(layout.split?.panes ?? []).map((pane) => pane.sessionId)].join("|"); };
  function set(next) {
    if (next === state) return;
    const shownChanged = shownKey(next) !== shownKey(state);
    state = next;
    notify();
    if (shownChanged) { timers.clearTimeout(timer); sendReport(); } else scheduleReport();
  }
  function queue(key, effect) {
    if (key === null) return;
    if (!pending.has(key)) pending.set(key, []);
    pending.get(key).push(effect);
  }
  function apply(effect) {
    if (effect.navigate) {
      const [index, id] = effect.navigate, key = keyAt(index);
      if (handlers.get(key)?.navigate) handlers.get(key).navigate(id); else queue(key, effect);
    }
    if (Number.isInteger(effect.focus)) {
      const key = keyAt(effect.focus);
      if (handlers.get(key)?.focus) handlers.get(key).focus(); else queue(key, effect);
    }
  }
  function run(result) {
    set(result.state);
    // Queued effects for panes that no longer exist are dropped.
    const live = new Set([PRIMARY, ...state.panes.map((pane) => pane.key)]);
    for (const key of [...pending.keys()]) if (!live.has(key)) pending.delete(key);
    for (const effect of result.effects) apply(effect);
    return result;
  }
  const changed = (result, before) => result.state !== before || result.effects.length > 0;
  const unchanged = () => ({ state, effects: [] });
  // In a window without split view only the primary pane exists: every pane-opening step is a no-op.
  const panes = (step) => (allowSplit ? step() : unchanged());
  return {
    getState: () => view,
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
    /** A pane's App: { navigate(id), focus(), settings?(value) }, registered under the pane at `side` now. */
    register(side, handler) {
      const key = keyAt(side);
      if (key === null) return () => {};
      handlers.set(key, handler);
      const queued = pending.get(key) ?? [];
      pending.delete(key);
      for (const effect of queued) {
        if (effect.navigate) handler.navigate?.(effect.navigate[1]);
        if (Number.isInteger(effect.focus)) handler.focus?.();
      }
      return () => { if (handlers.get(key) === handler) handlers.delete(key); };
    },
    reportSide(side, value) { set(model.reportSide(state, side, value)); },
    open(id = null, options) { return run(panes(() => model.openSplit(state, id, options))).state; },
    /** insertLeftOfPrimary; false when the session cannot open there. */
    openLeft(id) { const before = state; return changed(run(panes(() => model.openLeftOfPrimary(state, id))), before); },
    close(side = state.active) { return run(model.closeSide(state, side)).state; },
    focus(side, options) { return run(model.focusSide(state, side, options)).state; },
    focusNext(step = 1) { return run(model.focusNext(state, step)).state; },
    move(side, target) { return run(model.movePane(state, side, target)).state; },
    dropPane(side, drop) { return run(panes(() => model.dropPane(state, side, drop))).state; },
    openInFocusedSide(id) { return run(model.openInFocusedSide(state, id)).state; },
    /** A View › Split View command or its chord; false when it changes nothing (the chord is then left alone). */
    command(name) { const before = state; return changed(run(panes(() => model.splitCommand(state, name))), before); },
    restore(split, options) { return run(panes(() => model.restoreSplit(state, split, options))).state; },
    /** Whether this window can split (false in a session popout). */
    splitAllowed: () => allowSplit,
    setColWeights(weights) { set(model.setColWeights(state, weights)); },
    setRowSplit(value) { set(model.setRowSplit(state, value)); },
    setMaxColumns(value) { set(model.setMaxColumns(state, value)); },
    setConstrained(value) { return run(model.setConstrained(state, value)).state; },
    /** An extra pane's DOM host (SourceSplitHost) its App portals into. */
    setSlot(key, element) {
      const current = slots.get(key) ?? null, next = element ?? null;
      if (current === next) return;
      if (next) slots.set(key, next); else slots.delete(key);
      slotVersion += 1;
      notify();
    },
    slotFor: (key) => slots.get(key) ?? null,
    isShown(id) { return model.sideShowing(state, id) !== null; },
    sideShowing(id) { return model.sideShowing(state, id); },
    shownSessionIds: () => new Set(state.sides.map((side) => side?.current).filter(Boolean)),
    /** Window-wide surfaces (Settings) belong to the primary pane's App. */
    toPrimary(kind, value) { const run = handlers.get(PRIMARY)?.[kind]; if (typeof run === "function") { run(value); return true; } return false; },
    /** Dispatch a pane-scoped action (e.g. Cloud terminal focus or error banner) to whichever pane shows `sessionId`. */
    toSideShowing(sessionId, kind, ...args) {
      const index = model.sideShowing(state, sessionId);
      if (index === null) return false;
      const key = keyAt(index);
      const run = handlers.get(key)?.[kind];
      if (typeof run === "function") { run(...args); return true; }
      return false;
    },
    layout: () => model.splitLayout(state),
    /** Report the whole state once (a window's renderer just loaded: main keeps nothing from its previous page). */
    reportNow() { timers.clearTimeout(timer); reported = { layout: null, menu: null }; sendReport(); },
    /** Report now (the window is closing or reloading). */
    flushReport() { if (timer === null) return; timers.clearTimeout(timer); sendReport(); },
  };
}

export const CLOUD_DRAFTS_STORAGE_KEY = "openclaude-cloud-drafts-v1";
const MAX_PERSISTED_CLOUD_DRAFTS = 50;
const MAX_PERSISTED_CLOUD_DRAFT_CHARS = 65536;

function defaultCloudStorage() {
  try { return globalThis.localStorage ?? null; } catch { return null; }
}

function readPersistedCloudDrafts(storage) {
  if (!storage || typeof storage.getItem !== "function") return {};
  try {
    const raw = storage.getItem(CLOUD_DRAFTS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const out = {};
    let count = 0;
    for (const [id, text] of Object.entries(parsed)) {
      if (count >= MAX_PERSISTED_CLOUD_DRAFTS) break;
      if (typeof id === "string" && id && typeof text === "string" && text.length > 0 && text.length <= MAX_PERSISTED_CLOUD_DRAFT_CHARS) {
        out[id] = text;
        count += 1;
      }
    }
    return out;
  } catch {
    return {};
  }
}

function writePersistedCloudDrafts(storage, drafts) {
  if (!storage || typeof storage.setItem !== "function") return;
  try {
    const out = {};
    let count = 0;
    for (const [id, text] of Object.entries(drafts || {})) {
      if (count >= MAX_PERSISTED_CLOUD_DRAFTS) break;
      if (typeof id === "string" && id && typeof text === "string" && text.length > 0 && text.length <= MAX_PERSISTED_CLOUD_DRAFT_CHARS) {
        out[id] = text;
        count += 1;
      }
    }
    if (count === 0) storage.removeItem?.(CLOUD_DRAFTS_STORAGE_KEY);
    else storage.setItem(CLOUD_DRAFTS_STORAGE_KEY, JSON.stringify(out));
  } catch { /* ignore quota / private mode */ }
}

function sortCloudSessions(list) {
  return [...list].sort((a, b) => (a.createdAt ?? 0) - (b.createdAt ?? 0) || String(a.id).localeCompare(String(b.id)));
}

function omitKey(record, key) {
  if (!Object.prototype.hasOwnProperty.call(record, key)) return record;
  const next = { ...record };
  delete next[key];
  return next;
}

function nonNegInt(value) {
  const num = typeof value === "number" ? value : Number(value);
  return Number.isFinite(num) && num > 0 ? Math.trunc(num) : 0;
}

function cloudFollowUpPreview(text) {
  const line = String(text ?? "").replace(/\s+/g, " ").trim();
  return line.length > 140 ? `${line.slice(0, 140)}…` : (line || "…");
}

function createEmptyCloudState(drafts = {}) {
  return {
    sessions: [],
    loaded: false,
    status: null,
    signingIn: false,
    snapshots: {},
    drafts,
    pickerHints: {},
    sending: {},
    stopping: {},
    restarting: {},
    restartGen: {},
    unreadIds: {},
    queuedFollowUps: {},
    pinnedIds: {},
    tokenTotals: {},
  };
}

// A running PTY can outlive the account that started it. Only use its
// quota as an account-wide fallback when the owner matches the login.
export function cloudAccountQuota({status, sessions, snapshots}, preferredId) {
  if (!status?.signedIn || !status.account) return null;
  const preferred = sessions.find(entry => entry.id === preferredId);
  for (const entry of preferred ? [preferred, ...sessions] : sessions) {
    const telemetry = snapshots[entry.id]?.telemetry;
    if (telemetry?.quota && (telemetry.email || entry.account) === status.account) {
      return { quota: telemetry.quota, planTier: telemetry.plan_tier || entry.planTier };
    }
    if (entry.quota && entry.account === status.account) {
      return { quota: entry.quota, planTier: entry.planTier };
    }
  }
  return null;
}

/**
 * Shared React-free Antigravity Cloud session store (one per renderer window, consumed via useSyncExternalStore).
 * Keeps live sessions, auth status & sign-in state, snapshots, unsent drafts (persisted to localStorage), terminal
 * picker hints, per-session sending/stopping/restarting flags, restart generations, unread marks, queued follow-ups,
 * pin state, and token totals synchronized across primary and secondary Split View panes without frame-0 flashes or
 * draft loss.
 */
export function createCloudSessionStore({ storage = defaultCloudStorage() } = {}) {
  let state = createEmptyCloudState(readPersistedCloudDrafts(storage));
  let queueSeq = 0;
  const listeners = new Set();
  const notify = () => { for (const listener of [...listeners]) listener(); };
  const commit = (patch) => {
    state = { ...state, ...patch };
    notify();
  };

  return {
    subscribe(listener) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    getSnapshot: () => state,
    setSessions(list) {
      const next = Array.isArray(list) ? sortCloudSessions(list.filter((entry) => entry && typeof entry.id === "string" && entry.id)) : [];
      commit({ sessions: next });
    },
    upsertSession(session) {
      if (!session || typeof session.id !== "string" || !session.id) return;
      const next = sortCloudSessions([session, ...state.sessions.filter((entry) => entry.id !== session.id)]);
      commit({ sessions: next });
    },
    setLoaded(value) {
      const next = value === true;
      if (state.loaded === next) return;
      commit({ loaded: next });
    },
    setStatus(status) {
      const next = status && typeof status === "object" ? status : null;
      if (state.status === next) return;
      commit({ status: next });
    },
    setSigningIn(value) {
      const next = value === true;
      if (state.signingIn === next) return;
      commit({ signingIn: next });
    },
    setSnapshot(id, snapshot) {
      if (!id || !snapshot) return;
      if (state.snapshots[id] === snapshot) return;
      commit({ snapshots: { ...state.snapshots, [id]: snapshot } });
    },
    removeSession(id, { preserveDraft = false } = {}) {
      if (!id) return;
      const drafts = preserveDraft ? state.drafts : omitKey(state.drafts, id);
      if (!preserveDraft && drafts !== state.drafts) writePersistedCloudDrafts(storage, drafts);
      commit({
        sessions: state.sessions.filter((entry) => entry.id !== id),
        snapshots: omitKey(state.snapshots, id),
        drafts,
        pickerHints: omitKey(state.pickerHints, id),
        sending: omitKey(state.sending, id),
        stopping: omitKey(state.stopping, id),
        restarting: omitKey(state.restarting, id),
        restartGen: omitKey(state.restartGen, id),
        unreadIds: omitKey(state.unreadIds, id),
        queuedFollowUps: omitKey(state.queuedFollowUps, id),
        pinnedIds: preserveDraft ? state.pinnedIds : omitKey(state.pinnedIds, id),
        tokenTotals: omitKey(state.tokenTotals, id),
      });
    },
    setDraft(id, next) {
      if (!id) return;
      const prev = state.drafts[id] ?? "";
      const raw = typeof next === "function" ? next(prev) : next;
      const value = typeof raw === "string" ? raw : "";
      if (value === prev) return;
      const drafts = value ? { ...state.drafts, [id]: value } : omitKey(state.drafts, id);
      writePersistedCloudDrafts(storage, drafts);
      commit({ drafts });
    },
    clearDraft(id) {
      if (!id || !Object.prototype.hasOwnProperty.call(state.drafts, id)) return;
      const drafts = omitKey(state.drafts, id);
      writePersistedCloudDrafts(storage, drafts);
      commit({ drafts });
    },
    setPickerHint(id, hint) {
      if (!id) return;
      if (hint == null || hint === false) {
        if (!Object.prototype.hasOwnProperty.call(state.pickerHints, id)) return;
        commit({ pickerHints: omitKey(state.pickerHints, id) });
        return;
      }
      if (state.pickerHints[id] === hint) return;
      commit({ pickerHints: { ...state.pickerHints, [id]: hint } });
    },
    clearPickerHint(id) {
      if (!id || !Object.prototype.hasOwnProperty.call(state.pickerHints, id)) return;
      commit({ pickerHints: omitKey(state.pickerHints, id) });
    },
    setSending(id, value) {
      if (!id) return;
      const on = value === true;
      if (!!state.sending[id] === on) return;
      commit({ sending: on ? { ...state.sending, [id]: true } : omitKey(state.sending, id) });
    },
    setStopping(id, value) {
      if (!id) return;
      const on = value === true;
      if (!!state.stopping[id] === on) return;
      commit({ stopping: on ? { ...state.stopping, [id]: true } : omitKey(state.stopping, id) });
    },
    setRestarting(id, value) {
      if (!id) return;
      const on = value === true;
      if (!!state.restarting[id] === on) return;
      commit({ restarting: on ? { ...state.restarting, [id]: true } : omitKey(state.restarting, id) });
    },
    noteRestarted(id, generation) {
      if (!id) return;
      const gen = Number.isFinite(generation) ? generation : ((state.restartGen[id] ?? 0) + 1);
      commit({
        restartGen: { ...state.restartGen, [id]: gen },
        stopping: omitKey(state.stopping, id),
        sending: omitKey(state.sending, id),
        restarting: omitKey(state.restarting, id),
      });
    },
    markUnread(id, { explicit = false } = {}) {
      if (!id) return;
      const prev = state.unreadIds[id];
      const nextExplicit = explicit === true || prev?.explicitUnread === true;
      if (prev?.unread === true && prev.explicitUnread === nextExplicit) return;
      commit({ unreadIds: { ...state.unreadIds, [id]: { unread: true, explicitUnread: nextExplicit } } });
    },
    markRead(id) {
      if (!id || !Object.prototype.hasOwnProperty.call(state.unreadIds, id)) return;
      commit({ unreadIds: omitKey(state.unreadIds, id) });
    },
    setPinned(id, pinned) {
      if (!id) return;
      const key = id.startsWith("cloud:") ? id.slice(6) : id;
      const on = pinned === true;
      if (!!state.pinnedIds[key] === on) return;
      commit({ pinnedIds: on ? { ...state.pinnedIds, [key]: true } : omitKey(state.pinnedIds, key) });
    },
    syncPinnedIds(cloudPinSet) {
      const next = {};
      for (const raw of cloudPinSet ?? []) {
        if (typeof raw !== "string" || !raw) continue;
        const key = raw.startsWith("cloud:") ? raw.slice(6) : raw;
        if (key) next[key] = true;
      }
      const prevKeys = Object.keys(state.pinnedIds).sort();
      const nextKeys = Object.keys(next).sort();
      if (prevKeys.length === nextKeys.length && prevKeys.every((k, i) => k === nextKeys[i])) return;
      commit({ pinnedIds: next });
    },
    enqueueFollowUp(id, text) {
      if (!id || typeof text !== "string") return null;
      const clean = text.trim();
      if (!clean) return null;
      const entry = {
        id: `cloud-q-${Date.now()}-${++queueSeq}`,
        text: clean,
        input: [{ type: "text", text: clean }],
        preview: cloudFollowUpPreview(clean),
        createdAt: Date.now(),
      };
      const existing = Array.isArray(state.queuedFollowUps[id]) ? state.queuedFollowUps[id] : [];
      commit({ queuedFollowUps: { ...state.queuedFollowUps, [id]: [...existing, entry] } });
      return entry;
    },
    dequeueFollowUp(id) {
      if (!id) return null;
      const existing = state.queuedFollowUps[id];
      if (!Array.isArray(existing) || existing.length === 0) return null;
      const [head, ...rest] = existing;
      commit({
        queuedFollowUps: rest.length > 0
          ? { ...state.queuedFollowUps, [id]: rest }
          : omitKey(state.queuedFollowUps, id),
      });
      return head;
    },
    cancelFollowUp(id, entryId) {
      if (!id || !entryId) return null;
      const existing = state.queuedFollowUps[id];
      if (!Array.isArray(existing) || existing.length === 0) return null;
      const target = existing.find((entry) => entry.id === entryId) ?? null;
      if (!target) return null;
      const rest = existing.filter((entry) => entry.id !== entryId);
      commit({
        queuedFollowUps: rest.length > 0
          ? { ...state.queuedFollowUps, [id]: rest }
          : omitKey(state.queuedFollowUps, id),
      });
      return target;
    },
    popLastFollowUp(id) {
      if (!id) return null;
      const existing = state.queuedFollowUps[id];
      if (!Array.isArray(existing) || existing.length === 0) return null;
      const last = existing[existing.length - 1];
      const rest = existing.slice(0, -1);
      commit({
        queuedFollowUps: rest.length > 0
          ? { ...state.queuedFollowUps, [id]: rest }
          : omitKey(state.queuedFollowUps, id),
      });
      return last;
    },
    reorderFollowUps(id, activeId, overId) {
      if (!id || !activeId || !overId || activeId === overId) return;
      const existing = state.queuedFollowUps[id];
      if (!Array.isArray(existing) || existing.length < 2) return;
      const from = existing.findIndex((entry) => entry.id === activeId);
      const to = existing.findIndex((entry) => entry.id === overId);
      if (from < 0 || to < 0 || from === to) return;
      const next = [...existing];
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      commit({ queuedFollowUps: { ...state.queuedFollowUps, [id]: next } });
    },
    clearFollowUps(id) {
      if (!id || !Object.prototype.hasOwnProperty.call(state.queuedFollowUps, id)) return;
      commit({ queuedFollowUps: omitKey(state.queuedFollowUps, id) });
    },
    recordTokenTotals(id, contextWindow, modelId = null) {
      if (!id || !contextWindow || typeof contextWindow !== "object") return;
      const input = nonNegInt(contextWindow.total_input_tokens ?? contextWindow.inputTokens);
      const output = nonNegInt(contextWindow.total_output_tokens ?? contextWindow.outputTokens);
      const cached = nonNegInt(contextWindow.cached_input_tokens ?? contextWindow.cacheReadTokens ?? contextWindow.current_usage?.cache_read_input_tokens);
      const sum = input + output;
      const total = sum > 0 ? sum : nonNegInt(contextWindow.total_tokens ?? contextWindow.totalTokens);
      if (total <= 0) return;
      const prev = state.tokenTotals[id];
      const nextEntry = {
        inputTokens: Math.max(prev?.inputTokens ?? 0, input),
        outputTokens: Math.max(prev?.outputTokens ?? 0, output),
        cachedInputTokens: Math.max(prev?.cachedInputTokens ?? 0, cached),
        totalTokens: Math.max(prev?.totalTokens ?? 0, total),
        modelId: (typeof modelId === "string" && modelId.trim()) ? modelId.trim() : (prev?.modelId ?? null),
      };
      if (
        prev
        && prev.inputTokens === nextEntry.inputTokens
        && prev.outputTokens === nextEntry.outputTokens
        && prev.cachedInputTokens === nextEntry.cachedInputTokens
        && prev.totalTokens === nextEntry.totalTokens
        && prev.modelId === nextEntry.modelId
      ) return;
      commit({ tokenTotals: { ...state.tokenTotals, [id]: nextEntry } });
    },
    clearUiState(id) {
      if (!id) return;
      const drafts = omitKey(state.drafts, id);
      if (drafts !== state.drafts) writePersistedCloudDrafts(storage, drafts);
      commit({
        drafts,
        pickerHints: omitKey(state.pickerHints, id),
        sending: omitKey(state.sending, id),
        stopping: omitKey(state.stopping, id),
        restarting: omitKey(state.restarting, id),
        unreadIds: omitKey(state.unreadIds, id),
        queuedFollowUps: omitKey(state.queuedFollowUps, id),
      });
    },
    reset({ clearPersistedDrafts = false } = {}) {
      if (clearPersistedDrafts) {
        writePersistedCloudDrafts(storage, {});
        state = createEmptyCloudState({});
      } else {
        state = createEmptyCloudState(readPersistedCloudDrafts(storage));
      }
      notify();
    },
  };
}
