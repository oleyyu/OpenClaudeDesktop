// Desktop global voice & Quick Entry shortcuts orchestrator (Claude Desktop 19.39161.1):
// 1. `quickEntryShortcut`: "double-tap-option" (native tap), "off", or `{ accelerator }` (Electron globalShortcut)
// 2. `quickEntryDictationShortcut`: "capslock" / "double-tap-capslock" (native tap), "off", or `{ accelerator }`
//    → opens Quick Entry directly in live listening mode so the user speaks straight to OpenClaude.
// 3. `sableOtterEnabled` + `sableOtterDictateHold` (default "right-command") + `sableOtterTalkHold`
//    (default "right-command+right-option"):
//    - Hold Dictate key anywhere on macOS → live floating Dictation Pill HUD + on-device SFSpeechRecognizer →
//      on release, cleans up text (optional) & inserts directly at the cursor (webContents.insertText inside OpenClaude
//      or native AX/HID insertTextAtCursor in any other macOS app!).
//    - Hold Talk key anywhere on macOS → opens Quick Entry directly in voice listening mode; on release, finishes
//      transcription and auto-submits when held >= 450ms with sendable text!
"use strict";

const { cleanDictationText } = require("./dictation-cleanup.cjs");

const DRAIN_POLL_MS = 60;
const DICTATION_POLL_MS = 100;
const MIN_TALK_AUTO_SUBMIT_MS = 450;
const MIN_SENDABLE_CHARS = 3;
// Windows has no macOS native double-tap-Option key monitor, and Alt+Space is reserved by the Windows system
// window menu. Register a Windows-safe Electron globalShortcut when quickEntryShortcut uses the macOS tap default.
const WINDOWS_DEFAULT_QUICK_ENTRY_ACCELERATORS = Object.freeze(["Ctrl+Alt+Space", "Alt+Shift+Space"]);

const VALID_HOLD_KEYS = new Set(["off", "right-command", "right-option", "fn", "capslock", "right-command+right-option"]);
const VALID_CLEANUP = new Set(["default", "on", "off"]);

function validQuickEntryShortcut(value) {
  if (value === "double-tap-option" || value === "off") return true;
  if (value && typeof value === "object" && typeof value.accelerator === "string" && value.accelerator.length <= 64) return true;
  if (typeof value === "string" && value.length <= 64) return true; // legacy string format
  return false;
}

function validQuickEntryDictationShortcut(value) {
  if (value === "capslock" || value === "double-tap-capslock" || value === "off") return true;
  if (value && typeof value === "object" && typeof value.accelerator === "string" && value.accelerator.length <= 64) return true;
  return false;
}

function validDictationShortcut(value) {
  if (value === "default" || value === "off") return true;
  if (value && typeof value === "object" && typeof value.accelerator === "string" && value.accelerator.length <= 64) return true;
  return false;
}

function normalizeQuickEntryShortcut(saved) {
  if (saved === undefined) return "double-tap-option";
  if (saved === "off" || saved === "") return "off";
  if (saved === "double-tap-option") return "double-tap-option";
  if (typeof saved === "object" && saved && typeof saved.accelerator === "string") {
    return saved.accelerator.trim() ? { accelerator: saved.accelerator.trim() } : "off";
  }
  if (typeof saved === "string" && saved.trim()) return { accelerator: saved.trim() };
  return "off";
}

function normalizeQuickEntryDictationShortcut(saved) {
  if (saved === undefined || saved === "off" || saved === "") return "off";
  if (saved === "capslock" || saved === "double-tap-capslock") return saved;
  if (typeof saved === "object" && saved && typeof saved.accelerator === "string") {
    return saved.accelerator.trim() ? { accelerator: saved.accelerator.trim() } : "off";
  }
  return "off";
}

function createVoiceHotkeys({
  globalShortcut,
  BaseWindow,
  webContents,
  getConfig,
  getNative,
  getDictation,
  getQuickEntry,
  hud,
  onToggleQuickEntry,
  t = (s) => s,
  platform = process.platform,
  log = console,
}) {
  let registeredQuickEntryAccel = null;
  let registeredVoiceAccel = null;
  let drainTimer = null;
  let tapRunning = false;
  let disposed = false;

  // Active global dictation-at-cursor session (sableOtterDictateHold).
  let cursorSession = null; // { startedAt, session, pollTimer, unsub, lastText, finishing, cancelled, targetWebContents }
  // Active hold-to-talk Quick Entry session (sableOtterTalkHold).
  let talkHoldStartedAt = 0;

  function prefs() {
    const c = getConfig?.() || {};
    const enabled = c.sableOtterEnabled === true;
    const cleanUpPref = VALID_CLEANUP.has(c.sableOtterCleanUpDictation) ? c.sableOtterCleanUpDictation : "default";
    return {
      quickEntryShortcut: normalizeQuickEntryShortcut(c.quickEntryShortcut),
      quickEntryDictationShortcut: normalizeQuickEntryDictationShortcut(c.quickEntryDictationShortcut),
      sableOtterEnabled: enabled,
      holdDictate: enabled && VALID_HOLD_KEYS.has(c.sableOtterDictateHold) ? c.sableOtterDictateHold : (enabled ? "right-command" : "off"),
      holdTalk: enabled && VALID_HOLD_KEYS.has(c.sableOtterTalkHold) ? c.sableOtterTalkHold : (enabled ? "right-command+right-option" : "off"),
      showLiveWords: c.sableOtterShowLiveWords !== false,
      cleanUp: cleanUpPref !== "off",
      terms: Array.isArray(c.sableOtterTerms) ? c.sableOtterTerms : [],
      locale: typeof c.dictationLocale === "string" && c.dictationLocale ? c.dictationLocale : "auto",
    };
  }

  function unregisterAll() {
    if (registeredQuickEntryAccel) {
      try { globalShortcut?.unregister(registeredQuickEntryAccel); } catch {}
      registeredQuickEntryAccel = null;
    }
    if (registeredVoiceAccel) {
      try { globalShortcut?.unregister(registeredVoiceAccel); } catch {}
      registeredVoiceAccel = null;
    }
  }

  function syncGlobalAccelerators(p) {
    const useWindowsDefault = platform !== "darwin" && p.quickEntryShortcut === "double-tap-option";
    if (useWindowsDefault) {
      if (!WINDOWS_DEFAULT_QUICK_ENTRY_ACCELERATORS.includes(registeredQuickEntryAccel)) {
        if (registeredQuickEntryAccel) {
          try { globalShortcut?.unregister(registeredQuickEntryAccel); } catch {}
          registeredQuickEntryAccel = null;
        }
        if (globalShortcut) {
          for (const candidate of WINDOWS_DEFAULT_QUICK_ENTRY_ACCELERATORS) {
            try {
              if (globalShortcut.register(candidate, () => { void onToggleQuickEntry?.(); })) {
                registeredQuickEntryAccel = candidate;
                break;
              }
            } catch (err) {
              log.warn?.("[voice-hotkeys] quickEntryShortcut register failed:", candidate, err?.message ?? err);
            }
          }
          if (!registeredQuickEntryAccel) {
            log.warn?.("[voice-hotkeys] could not register any default Windows Quick Entry shortcut:", WINDOWS_DEFAULT_QUICK_ENTRY_ACCELERATORS.join(", "));
          }
        }
      }
    } else {
      const nextQe = typeof p.quickEntryShortcut === "object" ? p.quickEntryShortcut.accelerator : null;
      if (nextQe !== registeredQuickEntryAccel) {
        if (registeredQuickEntryAccel) { try { globalShortcut?.unregister(registeredQuickEntryAccel); } catch {} registeredQuickEntryAccel = null; }
        if (nextQe && globalShortcut) {
          try {
            if (globalShortcut.register(nextQe, () => { void onToggleQuickEntry?.(); })) {
              registeredQuickEntryAccel = nextQe;
            }
          } catch (err) { log.warn?.("[voice-hotkeys] quickEntryShortcut register failed:", err?.message ?? err); }
        }
      }
    }

    const nextVoice = typeof p.quickEntryDictationShortcut === "object" ? p.quickEntryDictationShortcut.accelerator : null;
    if (nextVoice !== registeredVoiceAccel) {
      if (registeredVoiceAccel) { try { globalShortcut?.unregister(registeredVoiceAccel); } catch {} registeredVoiceAccel = null; }
      if (nextVoice && globalShortcut) {
        try {
          if (globalShortcut.register(nextVoice, () => { void startQuickEntryVoice({ mode: "custom", autoSubmitOnStop: false }); })) {
            registeredVoiceAccel = nextVoice;
          }
        } catch (err) { log.warn?.("[voice-hotkeys] quickEntryDictationShortcut register failed:", err?.message ?? err); }
      }
    }
  }

  async function syncNativeTap(p) {
    if (platform !== "darwin") return;
    const native = getNative?.();
    if (!native) return;
    const doubleTapOption = p.quickEntryShortcut === "double-tap-option";
    const quickEntryDictation = typeof p.quickEntryDictationShortcut === "string" ? p.quickEntryDictationShortcut : "off";
    const holdDictate = p.sableOtterEnabled ? p.holdDictate : "off";
    const holdTalk = p.sableOtterEnabled ? p.holdTalk : "off";
    const needsTap = doubleTapOption || quickEntryDictation !== "off" || holdDictate !== "off" || holdTalk !== "off";

    try {
      const res = await native.call("hotkeyMonitorConfigure", { doubleTapOption, quickEntryDictation, holdDictate, holdTalk });
      tapRunning = res?.running === true;
    } catch (err) {
      tapRunning = false;
      if (needsTap) log.warn?.("[voice-hotkeys] native monitor unavailable:", err?.message ?? err);
    }

    if (tapRunning && !drainTimer && !disposed) {
      drainTimer = setInterval(() => { void drainNativeEvents(); }, DRAIN_POLL_MS);
      drainTimer.unref?.();
    } else if (!tapRunning && drainTimer) {
      clearInterval(drainTimer);
      drainTimer = null;
    }
  }

  async function drainNativeEvents() {
    if (disposed || !tapRunning) return;
    const native = getNative?.();
    if (!native) return;
    let drained;
    try { drained = await native.call("hotkeyMonitorDrain"); } catch { return; }
    const events = Array.isArray(drained?.events) ? drained.events : [];
    for (const ev of events) {
      handleNativeEvent(ev);
    }
  }

  function handleNativeEvent(ev) {
    if (!ev || typeof ev !== "object") return;
    switch (ev.kind) {
      case "doubleTapOption":
        void onToggleQuickEntry?.();
        break;
      case "capsDoubleTap":
        void startQuickEntryVoice({ mode: "caps-lock", autoSubmitOnStop: false });
        break;
      case "capsLockChanged":
        if (ev.on) void startQuickEntryVoice({ mode: "caps-lock", autoSubmitOnStop: false });
        else void stopQuickEntryVoice({ autoSubmit: false });
        break;
      case "cancel":
        void cancelActiveVoice();
        break;
      case "hold":
        if (ev.action === "dictate") {
          if (ev.down) void startCursorDictation();
          else if (ev.upgraded) void cancelCursorDictation();
          else void stopCursorDictation();
        } else if (ev.action === "talk") {
          if (ev.down) {
            talkHoldStartedAt = Date.now();
            void startQuickEntryVoice({ mode: "talk-hold", autoSubmitOnStop: true });
          } else {
            const heldMs = Date.now() - talkHoldStartedAt;
            talkHoldStartedAt = 0;
            void stopQuickEntryVoice({ autoSubmit: heldMs >= MIN_TALK_AUTO_SUBMIT_MS });
          }
        }
        break;
      default:
        break;
    }
  }

  async function startQuickEntryVoice({ mode = "custom", autoSubmitOnStop = false } = {}) {
    const qe = getQuickEntry?.();
    if (!qe?.openForDictation) return;
    try { await qe.openForDictation({ mode, autoSubmitOnStop }); }
    catch (err) { log.warn?.("[voice-hotkeys] quick entry voice start failed:", err?.message ?? err); }
  }

  async function stopQuickEntryVoice({ autoSubmit = false } = {}) {
    const qe = getQuickEntry?.();
    if (!qe?.stopDictation) return;
    try { await qe.stopDictation({ autoSubmit }); }
    catch (err) { log.warn?.("[voice-hotkeys] quick entry voice stop failed:", err?.message ?? err); }
  }

  async function startCursorDictation() {
    if (cursorSession) return;
    const dictation = getDictation?.();
    if (!dictation) return;
    const p = prefs();
    // Remember if OpenClaude itself is the focused window so insertion goes straight into the active editor.
    let targetWc = null;
    try {
      if (BaseWindow?.getFocusedWindow?.()) targetWc = webContents?.getFocusedWebContents?.() ?? null;
    } catch {}

    const sessionState = {
      startedAt: Date.now(),
      session: null,
      pollTimer: null,
      unsub: null,
      lastText: "",
      finishing: false,
      cancelled: false,
      targetWebContents: targetWc,
    };
    cursorSession = sessionState;
    hud?.show({
      state: "recording",
      mode: "dictate",
      level: 0.15,
      text: "",
      placeholder: t("Listening for dictation…"),
      subtitle: t("Release to insert · Esc to cancel"),
    });

    try {
      const started = await dictation.call({
        op: "start",
        ...(p.locale ? { locale: p.locale } : {}),
        ...(p.terms?.length ? { terms: p.terms } : {}),
      });
      if (cursorSession !== sessionState || sessionState.cancelled) {
        await dictation.call({ op: "cancel" }).catch(() => {});
        return;
      }
      sessionState.session = started?.session ?? null;
      let pushSeen = false;
      if (typeof dictation.subscribe === "function") {
        sessionState.unsub = dictation.subscribe((state) => {
          if (state && (sessionState.session === null || state.session === sessionState.session)) pushSeen = true;
          void applyCursorDictationState(sessionState, state);
        });
      }
      sessionState.pollTimer = setInterval(() => {
        if (!pushSeen) void pollCursorDictation(sessionState);
        pushSeen = false;
      }, DICTATION_POLL_MS);
      if (sessionState.finishing) {
        await dictation.call({ op: "stop" }).catch(() => {});
      }
    } catch (err) {
      if (cursorSession === sessionState) cursorSession = null;
      hud?.show({
        state: "error",
        mode: "dictate",
        level: 0,
        text: t("Dictation couldn’t start"),
        subtitle: err?.message ? String(err.message).slice(0, 72) : "",
      });
      hud?.hide(1800);
    }
  }

  async function applyCursorDictationState(sessionState, state) {
    if (cursorSession !== sessionState || sessionState.cancelled) return;
    if (!state || (sessionState.session !== null && state.session !== sessionState.session)) return;
    const p = prefs();
    if (typeof state.text === "string" && state.text.trim()) {
      sessionState.lastText = state.text;
    }
    const displayText = p.showLiveWords && sessionState.lastText ? sessionState.lastText : "";
    if (state.state === "recording") {
      hud?.update({
        state: "recording",
        mode: "dictate",
        level: state.level ?? 0,
        text: displayText,
        placeholder: t("Listening for dictation…"),
        subtitle: t("Release to insert · Esc to cancel"),
      });
      return;
    }
    if (state.state === "finishing") {
      hud?.update({
        state: "finishing",
        mode: "dictate",
        level: 0,
        text: displayText,
        placeholder: t("Finishing dictation…"),
        subtitle: "",
      });
      return;
    }
    // Finished (idle) or error.
    clearInterval(sessionState.pollTimer);
    sessionState.pollTimer = null;
    if (sessionState.unsub) { sessionState.unsub(); sessionState.unsub = null; }
    if (cursorSession === sessionState) cursorSession = null;

    if (state.state === "error") {
      const recovered = cleanDictationText(sessionState.lastText, { cleanUp: p.cleanUp, terms: p.terms });
      if (recovered) {
        await insertDictatedText(recovered, sessionState.targetWebContents);
        hud?.update({ state: "done", mode: "dictate", level: 0, text: recovered, subtitle: "" });
        hud?.hide(550);
        return;
      }
      hud?.update({ state: "error", mode: "dictate", level: 0, text: t("Dictation stopped"), subtitle: "" });
      hud?.hide(1400);
      return;
    }
    const finalText = cleanDictationText(sessionState.lastText, { cleanUp: p.cleanUp, terms: p.terms });
    if (!finalText) {
      hud?.hide(150);
      return;
    }
    await insertDictatedText(finalText, sessionState.targetWebContents);
    hud?.update({ state: "done", mode: "dictate", level: 0, text: finalText, subtitle: "" });
    hud?.hide(550);
  }

  async function pollCursorDictation(sessionState) {
    if (cursorSession !== sessionState || sessionState.cancelled) return;
    const dictation = getDictation?.();
    if (!dictation) return;
    let state;
    try { state = await dictation.call({ op: "state" }); } catch { return; }
    await applyCursorDictationState(sessionState, state);
  }

  async function insertDictatedText(text, targetWc) {
    if (!text) return false;
    // 1. If OpenClaude itself had focus when the user held the key, insert cleanly via Electron webContents.
    try {
      const focusedWc = BaseWindow?.getFocusedWindow?.() ? webContents?.getFocusedWebContents?.() : null;
      const wc = focusedWc && !focusedWc.isDestroyed() ? focusedWc : (targetWc && !targetWc.isDestroyed() && BaseWindow?.getFocusedWindow?.() ? targetWc : null);
      if (wc) {
        await wc.insertText(text);
        return true;
      }
    } catch {}
    // 2. Otherwise insert into the frontmost application via native AX / HID typing.
    const native = getNative?.();
    if (!native) return false;
    try {
      const res = await native.call("insertTextAtCursor", { text });
      return res?.inserted === true;
    } catch (err) {
      if (platform === "win32" && err?.code === "unsupported_method") {
        try {
          const typed = await native.call("rawType", { text });
          return typed?.delivered === true || typed?.outcome === "ok" || (typeof typed?.chars === "number" && typed.chars > 0);
        } catch (typeErr) {
          log.warn?.("[voice-hotkeys] Windows rawType fallback failed:", typeErr?.message ?? typeErr);
          return false;
        }
      }
      log.warn?.("[voice-hotkeys] insertTextAtCursor failed:", err?.message ?? err);
      return false;
    }
  }

  async function stopCursorDictation() {
    const sessionState = cursorSession;
    if (!sessionState || sessionState.cancelled || sessionState.finishing) return;
    sessionState.finishing = true;
    hud?.update({
      state: "finishing",
      mode: "dictate",
      level: 0,
      text: prefs().showLiveWords ? sessionState.lastText : "",
      placeholder: t("Finishing dictation…"),
      subtitle: "",
    });
    const dictation = getDictation?.();
    if (dictation && sessionState.session !== null) {
      await dictation.call({ op: "stop" }).catch(() => {});
    }
  }

  async function cancelCursorDictation() {
    const sessionState = cursorSession;
    if (!sessionState) return;
    sessionState.cancelled = true;
    clearInterval(sessionState.pollTimer);
    sessionState.pollTimer = null;
    if (sessionState.unsub) { sessionState.unsub(); sessionState.unsub = null; }
    cursorSession = null;
    hud?.hide(0);
    const dictation = getDictation?.();
    if (dictation) await dictation.call({ op: "cancel" }).catch(() => {});
  }

  async function cancelActiveVoice() {
    await cancelCursorDictation();
    const qe = getQuickEntry?.();
    if (qe?.cancelDictation) await qe.cancelDictation().catch(() => {});
  }

  async function sync() {
    if (disposed) return;
    const p = prefs();
    syncGlobalAccelerators(p);
    await syncNativeTap(p);
  }

  function dispose() {
    disposed = true;
    unregisterAll();
    if (drainTimer) { clearInterval(drainTimer); drainTimer = null; }
    void cancelCursorDictation();
    if (tapRunning && platform === "darwin") {
      try { void getNative?.()?.call("hotkeyMonitorStop"); } catch {}
      tapRunning = false;
    }
    hud?.dispose?.();
  }

  return {
    sync,
    cancelActiveVoice,
    dispose,
    startCursorDictation,
    stopCursorDictation,
    status: () => ({
      tapRunning,
      nativeTapSupported: platform === "darwin",
      quickEntryAccelerator: registeredQuickEntryAccel,
      voiceAccelerator: registeredVoiceAccel,
      dictatingAtCursor: !!cursorSession,
    }),
  };
}

module.exports = {
  createVoiceHotkeys,
  VALID_HOLD_KEYS,
  VALID_CLEANUP,
  validQuickEntryShortcut,
  validQuickEntryDictationShortcut,
  validDictationShortcut,
  normalizeQuickEntryShortcut,
  normalizeQuickEntryDictationShortcut,
  MIN_TALK_AUTO_SUBMIT_MS,
  MIN_SENDABLE_CHARS,
  WINDOWS_DEFAULT_QUICK_ENTRY_ACCELERATORS,
};
