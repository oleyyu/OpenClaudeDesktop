// Composer dictation, main process: the desktop:call "dictation" action over computer_use.node's on-device recognizer
// (native/computer-use Dictation.swift: macOS 26+ SpeechAnalyzer/SpeechTranscriber with SFSpeechRecognizer fallback).
//
// Ops (p.op):
//   availability {locale?}         → {available, reason, authorization, microphone, locale, engine, installedLocales, devices}
//   start {locale?, uid?, terms?, engine?}
//                                  → {session, locale, engine, rev}: asks for microphone first, then starts native
//                                    recognition + an event-driven `dictationWait` push pump that emits live state
//                                    updates directly to the owning webContents and any in-process subscribers (HUD).
//   state                          → {state: idle|recording|finishing|error, session, rev, engine, text, committed, partial, level, error?}
//   stop / cancel                  → stop listening and let the recognizer finalize / drop the session at once
//   open-settings {pane}           → System Settings › Privacy & Security › Microphone | Speech Recognition, or Keyboard (Dictation)
// Errors carry `code` (the native refusal or microphone_denied) so the renderer can say what is missing.
"use strict";

const SETTINGS_PANES = Object.freeze({
  microphone: "x-apple.systempreferences:com.apple.preference.security?Privacy_Microphone",
  speech: "x-apple.systempreferences:com.apple.preference.security?Privacy_SpeechRecognition",
  // macOS serves on-device speech recognition only while the system's Dictation is on (Keyboard › Dictation).
  dictation: "x-apple.systempreferences:com.apple.Keyboard-Settings.extension",
});
// Windows: the Settings app's privacy pages (opened with ms-settings:).
const WINDOWS_SETTINGS_PANES = Object.freeze({
  microphone: "ms-settings:privacy-microphone",
  speech: "ms-settings:privacy-speech",
  dictation: "ms-settings:speech",
});

function coded(code, message) {
  const base = message || code;
  const escaped = typeof code === "string" ? code.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") : "";
  // Electron IPC strips custom error properties like `.code`; keep `[code]` in the message so the renderer's
  // errorCode() fallback always recovers structured codes such as `microphone_denied` across IPC.
  const text = code && !new RegExp(`\\b${escaped}\\b`).test(base) ? `${base} [${code}]` : base;
  const error = new Error(text);
  error.code = code;
  return error;
}

const localeParam = (value) => (typeof value === "string" && (value.toLowerCase() === "auto" || /^[A-Za-z]{2,3}(?:[-_][A-Za-z0-9]{2,8}){0,3}$/.test(value)) ? (value.toLowerCase() === "auto" ? "auto" : value) : undefined);
const uidParam = (value) => (typeof value === "string" && value.length > 0 && value.length <= 512 ? value : undefined);
const engineParam = (value) => (value === "speech_analyzer" || value === "sf_speech" ? value : undefined);
const termsParam = (value) => {
  if (!Array.isArray(value)) return undefined;
  const seen = new Set();
  const out = [];
  for (const raw of value) {
    if (typeof raw !== "string") continue;
    const trimmed = raw.trim();
    if (!trimmed || trimmed.length > 60) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(trimmed);
    if (out.length >= 200) break;
  }
  return out.length > 0 ? out : undefined;
};

function createDictation({
  native,
  systemPreferences,
  openExternal = async () => {},
  onEvent = null,
  getDefaultTerms = null,
  platform = process.platform,
  testAudioFile = null,
}) {
  let owner = null; // webContents of the session's composer
  let ownerGone = null;
  let pumpSession = null;
  let pumpToken = 0;
  let lastRev = 0;
  const subscribers = new Set();

  const microphoneStatus = () => {
    try { return systemPreferences?.getMediaAccessStatus?.("microphone") ?? "unknown"; } catch { return "unknown"; }
  };

  const stopPump = () => {
    pumpToken += 1;
    pumpSession = null;
    lastRev = 0;
  };

  const release = () => {
    stopPump();
    if (owner && ownerGone) { try { owner.removeListener("destroyed", ownerGone); } catch {} }
    owner = null; ownerGone = null;
  };

  const claim = (sender) => {
    if (owner && ownerGone) { try { owner.removeListener("destroyed", ownerGone); } catch {} }
    owner = null; ownerGone = null;
    if (!sender || typeof sender.once !== "function") return;
    owner = sender;
    ownerGone = () => {
      stopPump();
      owner = null; ownerGone = null;
      const cancel = platform === "win32" ? native.call("dictationCancel", { immediate: true }) : native.call("dictationCancel");
      cancel.catch(() => {});
    };
    sender.once("destroyed", ownerGone);
  };

  const emitState = (state, targetOwner = owner) => {
    if (!state || typeof state !== "object") return;
    const payload = { kind: "dictation-state", ...state };
    if (targetOwner && !(typeof targetOwner.isDestroyed === "function" && targetOwner.isDestroyed())) {
      if (typeof onEvent === "function") {
        try { onEvent(targetOwner, payload); } catch {}
      } else if (typeof targetOwner.send === "function") {
        try { targetOwner.send("desktop:event", payload); } catch {}
      }
    }
    for (const fn of [...subscribers]) {
      try { fn(payload); } catch {}
    }
  };

  // Event-driven push pump using native `dictationWait` (blocks on an NSCondition on a libuv worker thread and wakes
  // immediately whenever text, state, or throttled audio level changes). Gracefully skips if the native stub/fixture
  // does not implement `dictationWait` (existing callers fall back to `op: "state"`).
  const startPump = (sessionId, initialRev, targetOwner) => {
    stopPump();
    if (sessionId === undefined || sessionId === null) return;
    const token = ++pumpToken;
    pumpSession = sessionId;
    lastRev = typeof initialRev === "number" ? initialRev : 0;

    const loop = async () => {
      while (token === pumpToken && pumpSession === sessionId) {
        let next;
        try {
          next = await native.call("dictationWait", { session: sessionId, afterRev: lastRev, timeoutMs: 250 });
        } catch (err) {
          // Fixtures / older native builds without dictationWait: stop pumping silently and let callers poll `state`.
          if (err?.code === "unknown_method" || /Unknown method/i.test(String(err?.message ?? ""))) return;
          return;
        }
        if (token !== pumpToken || pumpSession !== sessionId || !next) return;
        if (typeof next.session === "number" && next.session !== sessionId) {
          stopPump();
          return;
        }
        const rev = typeof next.rev === "number" ? next.rev : lastRev + 1;
        const settled = next.state !== "recording" && next.state !== "finishing";
        if (rev > lastRev || settled) {
          lastRev = rev;
          emitState(next, targetOwner);
        }
        if (settled) {
          release();
          return;
        }
      }
    };
    void loop();
  };

  const supported = platform === "darwin" || platform === "win32";

  async function availability(p) {
    if (!supported) {
      return {
        available: false,
        reason: "unsupported_platform",
        authorization: "unknown",
        microphone: "unknown",
        locale: localeParam(p.locale) ?? null,
        engine: "none",
        installedLocales: [],
        devices: [],
      };
    }
    let result;
    try { result = await native.call("dictationAvailability", { locale: localeParam(p.locale) }); }
    catch (error) {
      return {
        available: false,
        reason: error.code || "native_unavailable",
        authorization: "unknown",
        microphone: microphoneStatus(),
        locale: localeParam(p.locale) ?? null,
        engine: "none",
        installedLocales: [],
        devices: [],
      };
    }
    let devices = [];
    try { devices = (await native.call("dictationDevices"))?.devices ?? []; } catch {}
    const microphone = microphoneStatus();
    const reason = result?.reason ?? (microphone === "denied" || microphone === "restricted" ? "microphone_denied" : null);
    return {
      available: result?.available === true && !reason,
      reason,
      authorization: result?.authorization ?? "unknown",
      microphone,
      locale: result?.locale ?? localeParam(p.locale) ?? null,
      engine: result?.engine ?? "sf_speech",
      installedLocales: Array.isArray(result?.installedLocales) ? result.installedLocales : [],
      devices: Array.isArray(devices) ? devices.filter((d) => typeof d?.uid === "string") : [],
    };
  }

  async function start(p, sender) {
    if (!supported) throw coded("unsupported_platform", "Dictation needs macOS or Windows.");
    // The microphone first: macOS asks once; a denial is final until System Settings changes it. On Windows the
    // speech backend (win-host: System.Speech) asks for the microphone itself on the first capture.
    let microphone = microphoneStatus();
    if (platform === "darwin") {
      if (microphone === "not-determined") {
        const granted = await systemPreferences.askForMediaAccess("microphone").catch(() => false);
        microphone = granted ? "granted" : microphoneStatus();
      }
      if (microphone !== "granted" && !testAudioFile) throw coded("microphone_denied", "Microphone access is off for this app.");
    } else if (platform === "win32") {
      if ((microphone === "denied" || microphone === "restricted") && !testAudioFile) {
        throw coded("microphone_denied", "Microphone access is off for this app.");
      }
      if (microphone === "unknown") microphone = "granted";
    } else if (microphone === "unknown") {
      microphone = "granted";
    }
    const terms = termsParam(p.terms) ?? termsParam(getDefaultTerms?.());
    const engine = engineParam(p.engine);
    let result;
    try {
      result = await native.call("dictationStart", {
        locale: localeParam(p.locale),
        uid: uidParam(p.uid),
        ...(terms ? { terms } : {}),
        ...(engine ? { engine } : {}),
        ...(testAudioFile ? { file: testAudioFile } : {}),
      });
    } catch (error) {
      if (error?.code) {
        const wrapped = coded(error.code, error.message);
        if (error.details) wrapped.details = error.details;
        throw wrapped;
      }
      throw error;
    }
    claim(sender);
    if (p.push !== false) startPump(result?.session, result?.rev ?? 0, sender);
    return result;
  }

  function subscribe(listener) {
    if (typeof listener !== "function") return () => {};
    subscribers.add(listener);
    return () => { subscribers.delete(listener); };
  }

  async function call(p = {}, sender = null) {
    switch (p?.op) {
      case "availability": return availability(p);
      case "start": return start(p, sender);
      case "state": {
        const state = await native.call("dictationDrain");
        if (state?.state !== "recording" && state?.state !== "finishing") release();
        return state;
      }
      case "stop": await native.call("dictationStop"); return { stopped: true };
      case "cancel": release(); await native.call("dictationCancel"); return { cancelled: true };
      case "open-settings": {
        const panes = platform === "win32" ? WINDOWS_SETTINGS_PANES : SETTINGS_PANES;
        const url = panes[p.pane] ?? panes.microphone;
        await openExternal(url);
        return { opened: true };
      }
      default: throw new Error(`Unknown dictation op: ${String(p?.op)}`);
    }
  }

  return {
    call,
    subscribe,
    dispose: () => {
      if (supported && (owner || pumpSession !== null)) {
        const cancel = platform === "win32" ? native.call("dictationCancel", { immediate: true }) : native.call("dictationCancel");
        cancel.catch(() => {});
      }
      release();
    },
  };
}

module.exports = { createDictation, SETTINGS_PANES, WINDOWS_SETTINGS_PANES };
