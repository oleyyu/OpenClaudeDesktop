// Shared desktop voice / shortcut preferences store for Settings › Desktop (settings-desktop-adapter.mjs,
// source-settings-desktop.jsx) and composer dictation (use-composer-dictation.js).
// Mirrors official Claude Desktop 19.39161.1 preferences:
//   quickEntryShortcut, quickEntryDictationShortcut, dictationShortcut,
//   sableOtterEnabled, sableOtterTalkHold, sableOtterDictateHold,
//   sableOtterShowLiveWords, sableOtterMuteAudio, sableOtterCleanUpDictation, sableOtterTerms.

export const VOICE_PREF_DEFAULTS = Object.freeze({
  quickEntryShortcut: "double-tap-option",
  quickEntryDictationShortcut: "off",
  dictationShortcut: "default",
  sableOtterEnabled: false,
  sableOtterTalkHold: "right-command+right-option",
  sableOtterDictateHold: "right-command",
  sableOtterShowLiveWords: true,
  sableOtterMuteAudio: true,
  sableOtterCleanUpDictation: "default",
  sableOtterTerms: [],
});

export const VOICE_PREF_KEYS = Object.freeze(Object.keys(VOICE_PREF_DEFAULTS));

export function pickVoicePrefs(source) {
  const src = source && typeof source === "object" ? source : {};
  return {
    quickEntryShortcut: src.quickEntryShortcut ?? VOICE_PREF_DEFAULTS.quickEntryShortcut,
    quickEntryDictationShortcut: src.quickEntryDictationShortcut ?? VOICE_PREF_DEFAULTS.quickEntryDictationShortcut,
    dictationShortcut: src.dictationShortcut ?? VOICE_PREF_DEFAULTS.dictationShortcut,
    sableOtterEnabled: src.sableOtterEnabled === true,
    sableOtterTalkHold: typeof src.sableOtterTalkHold === "string" ? src.sableOtterTalkHold : VOICE_PREF_DEFAULTS.sableOtterTalkHold,
    sableOtterDictateHold: typeof src.sableOtterDictateHold === "string" ? src.sableOtterDictateHold : VOICE_PREF_DEFAULTS.sableOtterDictateHold,
    sableOtterShowLiveWords: src.sableOtterShowLiveWords !== false,
    sableOtterMuteAudio: src.sableOtterMuteAudio !== false,
    sableOtterCleanUpDictation: typeof src.sableOtterCleanUpDictation === "string" ? src.sableOtterCleanUpDictation : VOICE_PREF_DEFAULTS.sableOtterCleanUpDictation,
    sableOtterTerms: Array.isArray(src.sableOtterTerms) ? src.sableOtterTerms.filter((v) => typeof v === "string") : [],
  };
}

let state = { ...VOICE_PREF_DEFAULTS, loaded: false };
const listeners = new Set();
let loadPromise = null;
let eventSubscribed = false;

function notify() {
  for (const fn of [...listeners]) {
    try { fn(state); } catch {}
  }
}

function applySnapshot(patch, markLoaded = true) {
  const next = { ...pickVoicePrefs({ ...state, ...patch }), loaded: markLoaded || state.loaded };
  if (JSON.stringify(next) === JSON.stringify(state)) return state;
  state = next;
  notify();
  return state;
}

function ensureConfigEventListener() {
  if (eventSubscribed || typeof window === "undefined") return;
  const onEvent = window.desktop?.onEvent;
  if (typeof onEvent !== "function") return;
  eventSubscribed = true;
  onEvent((event) => {
    if (event?.kind === "config-updated" && event.config && typeof event.config === "object") {
      applySnapshot(event.config, true);
    }
  });
}

export const desktopVoicePrefsStore = {
  getState: () => state,
  subscribe: (listener) => {
    ensureConfigEventListener();
    listeners.add(listener);
    if (!state.loaded) void desktopVoicePrefsStore.refresh();
    return () => { listeners.delete(listener); };
  },
  refresh: async () => {
    ensureConfigEventListener();
    const call = typeof window !== "undefined" ? window.desktop?.call : null;
    if (typeof call !== "function") return state;
    if (loadPromise) return loadPromise;
    loadPromise = Promise.resolve(call("desktop-voice-prefs-read", {}))
      .then((res) => (res && typeof res === "object" ? applySnapshot(res, true) : state))
      .catch(() => state)
      .finally(() => { loadPromise = null; });
    return loadPromise;
  },
  update: async (patch) => {
    const call = typeof window !== "undefined" ? window.desktop?.call : null;
    const prev = state;
    applySnapshot(patch, true);
    if (typeof call !== "function") return state;
    try {
      const saved = await call("settings", patch);
      if (saved && typeof saved === "object") applySnapshot(saved, true);
      return state;
    } catch (error) {
      state = prev;
      notify();
      throw error;
    }
  },
  hydrateFromConfig: (config) => {
    if (config && typeof config === "object") applySnapshot(config, true);
  },
};
