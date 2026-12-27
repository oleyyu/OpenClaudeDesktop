// Renderer external store for OpenClaude Desktop v0.3 auto-update state.
// Subscribes to main-process "app-update-state" events and config-updated notifications.

const INITIAL_STATE = Object.freeze({
  loaded: false,
  status: "idle",
  currentVersion: "",
  available: null,
  progress: null,
  stagedAppPath: null,
  targetAppPath: null,
  canAutoReplace: false,
  autoReplaceReason: null,
  lastCheckedAt: null,
  lastCheckManual: false,
  error: null,
  notificationsEnabled: true,
  skippedVersion: "",
  dismissedVersion: null,
  promptOpen: false,
  repo: "oleyyu/OpenClaudeDesktop",
});

let state = { ...INITIAL_STATE };
const listeners = new Set();
let loadPromise = null;
let subscribed = false;

function notify() {
  for (const listener of [...listeners]) {
    try { listener(state); } catch {}
  }
}

function applyState(nextState, markLoaded = true) {
  if (!nextState || typeof nextState !== "object") return state;
  const merged = { ...state, ...nextState, loaded: markLoaded || state.loaded };
  if (JSON.stringify(merged) === JSON.stringify(state)) return state;
  state = merged;
  notify();
  return state;
}

function ensureEventSubscription() {
  if (subscribed || typeof window === "undefined") return;
  const onEvent = window.desktop?.onEvent;
  if (typeof onEvent !== "function") return;
  subscribed = true;
  onEvent((event) => {
    if (event?.kind === "app-update-state" && event.state && typeof event.state === "object") {
      applyState(event.state, true);
    } else if (event?.kind === "config-updated" && event.config && typeof event.config === "object") {
      applyState({
        notificationsEnabled: event.config.autoUpdateNotifications !== false,
        skippedVersion: typeof event.config.skippedUpdateVersion === "string" ? event.config.skippedUpdateVersion : "",
      }, state.loaded);
    }
  });
}

async function invoke(op, extra = {}) {
  const call = typeof window !== "undefined" ? window.desktop?.call : null;
  if (typeof call !== "function") return state;
  const result = await call("app-update", { op, ...extra });
  if (result && typeof result === "object" && "status" in result) {
    applyState(result, true);
  } else if (result?.state && typeof result.state === "object") {
    applyState(result.state, true);
  }
  return result;
}

export const appUpdateStore = {
  getState: () => state,
  subscribe: (listener) => {
    ensureEventSubscription();
    listeners.add(listener);
    if (!state.loaded) void appUpdateStore.refresh();
    return () => { listeners.delete(listener); };
  },
  refresh: async () => {
    ensureEventSubscription();
    const call = typeof window !== "undefined" ? window.desktop?.call : null;
    if (typeof call !== "function") return state;
    if (loadPromise) return loadPromise;
    loadPromise = Promise.resolve(call("app-update", { op: "state" }))
      .then((res) => (res && typeof res === "object" ? applyState(res, true) : state))
      .catch(() => state)
      .finally(() => { loadPromise = null; });
    return loadPromise;
  },
  check: ({ manual = true, openDialog = false } = {}) => invoke("check", { manual, openDialog }),
  download: () => invoke("download"),
  cancelDownload: () => invoke("cancel-download"),
  install: () => invoke("install"),
  dismiss: () => invoke("dismiss"),
  skip: () => invoke("skip"),
  setNotifications: async (enabled) => {
    const next = Boolean(enabled);
    const prev = state;
    applyState({ notificationsEnabled: next }, true);
    try {
      return await invoke("set-notifications", { enabled: next });
    } catch (error) {
      state = prev;
      notify();
      throw error;
    }
  },
  openDialog: () => invoke("open-dialog"),
  closeDialog: () => invoke("close-dialog"),
  openRelease: () => invoke("open-release"),
};
