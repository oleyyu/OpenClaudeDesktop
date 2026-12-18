// Composer dictation, React side: the state the Dictate button (source-composer-dictation.jsx) renders and the actions
// it takes, over the main process's desktop:call "dictation" (electron/dictation.cjs → on-device SFSpeechRecognizer).
// Upgraded to 19.39161.1 parity:
//   - Live audio input `level` (0..1) for reactive waveform bars
//   - In-app `dictationShortcut` (default Cmd+D / Ctrl+D): tap to toggle OR hold >= 500ms for push-to-talk
//   - Escape during recording stops & keeps words (escapeKeepsWords)
//   - 60-second silence auto-stop with official notice (Gj3KdYf5lm)
//   - `stopForSend()` cleanly flushes final recognized words before sending a message
//   - Optional cleanup & custom vocabulary (`sableOtterCleanUpDictation` + `sableOtterTerms`)
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { getLocale } from "../electron/i18n/index.mjs";
import {
  DICTATION_LANGUAGES,
  ERROR_RESET_MS,
  HOLD_TO_RECORD_MS,
  POLL_MS,
  SILENCE_TIMEOUT_MS,
  dictationLocale,
  disablesDictation,
  matchesDictationShortcut,
  parseDictationShortcut,
  polishDictatedTranscript,
  readDictationPrefs,
  unspacedLocale,
  writeDictationPrefs,
} from "./composer-dictation-model.mjs";
import { desktopVoicePrefsStore } from "./desktop-voice-prefs-model.mjs";

const storage = () => { try { return window.localStorage; } catch { return null; } };
const desktopCall = (params) => window.desktop?.call?.("dictation", params) ?? Promise.reject(Object.assign(new Error("No desktop bridge"), { code: "native_unavailable" }));
const errorCode = (error) => error?.code || /\b(microphone_denied|speech_recognition_denied|no_on_device_recognition|no_input_device|microphone_busy|already_active|engine_failed|no_input_format|no_speech_usage_description|no_microphone_usage_description)\b/.exec(String(error?.message ?? ""))?.[1] || "start_failed";
const isMacPlatform = () => typeof navigator !== "undefined" && /mac/i.test(navigator.platform || navigator.userAgent || "");

/**
 * @param {object} options
 * @param {{current: (HTMLElement & {beginDictation?: Function}) | null}} options.editorRef the composer's editor element
 * @param {boolean} [options.enabled] false hides the button (another surface, a disabled composer)
 * @param {boolean} [options.shortcutActive] true when this composer owns the active panel for keyboard shortcuts
 * @param {(params: object) => Promise<any>} [options.call] desktop:call "dictation" (tests swap it)
 */
export function useComposerDictation({ editorRef, enabled = true, shortcutActive = true, call = desktopCall }) {
  const [prefs, setPrefs] = useState(() => readDictationPrefs(storage()));
  const [availability, setAvailability] = useState(null);
  const [status, setStatus] = useState("idle");
  const [level, setLevel] = useState(0);
  const [guidance, setGuidance] = useState(null); // { reason } while the mic-guidance popover is open
  const voicePrefs = useSyncExternalStore(desktopVoicePrefsStore.subscribe, desktopVoicePrefsStore.getState, desktopVoicePrefsStore.getState);
  const voicePrefsRef = useRef(voicePrefs);
  voicePrefsRef.current = voicePrefs;

  const parsedShortcut = useMemo(() => parseDictationShortcut(voicePrefs.dictationShortcut, isMacPlatform()), [voicePrefs.dictationShortcut]);
  const run = useRef(null); // the editor's dictation run
  const session = useRef(null);
  const poll = useRef(null);
  const statusRef = useRef("idle");
  const lastWordAt = useRef(0);
  const lastRawText = useRef("");
  const finishWaiters = useRef([]);
  const mounted = useRef(true);
  const locale = dictationLocale(prefs.language, getLocale());

  const resolveFinishWaiters = useCallback(() => {
    const waiters = finishWaiters.current.splice(0);
    for (const resolve of waiters) resolve();
  }, []);

  const setBoth = useCallback((next) => {
    statusRef.current = next;
    if (mounted.current) setStatus(next);
  }, []);

  const refresh = useCallback(() => {
    if (!enabled) return;
    call({ op: "availability", locale }).then((next) => { if (mounted.current) setAvailability(next ?? null); }, () => {});
  }, [call, enabled, locale]);

  useEffect(() => { refresh(); }, [refresh]);
  useEffect(() => {
    if (!enabled) return undefined;
    const onFocus = () => refresh();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [enabled, refresh]);

  const finish = useCallback((next, reason = null) => {
    clearInterval(poll.current); poll.current = null;
    if (run.current && lastRawText.current) {
      const vp = voicePrefsRef.current;
      const cleanUp = vp.sableOtterCleanUpDictation === "on";
      const terms = vp.sableOtterTerms ?? [];
      if (cleanUp || terms.length > 0) {
        const polished = polishDictatedTranscript(lastRawText.current, { cleanUp, terms });
        if (polished && polished !== lastRawText.current) run.current.update(polished);
      }
    }
    run.current?.end(); run.current = null;
    session.current = null;
    lastRawText.current = "";
    if (mounted.current) setLevel(0);
    setBoth(next);
    resolveFinishWaiters();
    if (reason && mounted.current) setGuidance({ reason });
  }, [resolveFinishWaiters, setBoth]);

  const tick = useCallback(async () => {
    let state;
    try { state = await call({ op: "state" }); } catch { finish("error"); return; }
    if (!state || (session.current !== null && state.session !== session.current)) return;
    if (mounted.current && typeof state.level === "number") {
      setLevel(state.state === "recording" ? Math.max(0, Math.min(1, state.level)) : 0);
    }
    if (typeof state.text === "string" && state.text) {
      if (state.text !== lastRawText.current) {
        lastRawText.current = state.text;
        lastWordAt.current = Date.now();
      }
      if (!run.current) run.current = editorRef.current?.beginDictation?.({ unspaced: unspacedLocale(locale) }) ?? null;
      const terms = voicePrefsRef.current.sableOtterTerms ?? [];
      const shown = terms.length > 0 ? polishDictatedTranscript(state.text, { cleanUp: false, terms }) : state.text;
      run.current?.update(shown);
    }
    if (state.state === "recording" && statusRef.current === "connecting") setBoth("recording");
    if (state.state === "recording" && lastWordAt.current > 0 && Date.now() - lastWordAt.current >= SILENCE_TIMEOUT_MS) {
      setBoth("finishing");
      call({ op: "stop" }).catch(() => finish("idle", "silence_timeout"));
      if (mounted.current) setGuidance({ reason: "silence_timeout" });
      return;
    }
    if (state.state === "idle") finish("idle");
    else if (state.state === "error") finish("error", state.error === "recognition_failed" ? "start_failed" : state.error ?? null);
  }, [call, editorRef, finish, locale, setBoth]);

  const start = useCallback(async () => {
    if (statusRef.current !== "idle" && statusRef.current !== "error") return;
    setGuidance(null);
    lastRawText.current = "";
    lastWordAt.current = Date.now();
    setBoth("connecting");
    let started;
    try { started = await call({ op: "start", locale, ...(prefs.deviceUid ? { uid: prefs.deviceUid } : {}) }); }
    catch (error) {
      const code = errorCode(error);
      setBoth("idle");
      if (code !== "already_active" && mounted.current) setGuidance({ reason: code });
      refresh();
      return;
    }
    if (!mounted.current) { call({ op: "cancel" }).catch(() => {}); return; }
    session.current = started?.session ?? null;
    lastWordAt.current = Date.now();
    // The run is anchored where the caret is now, not where it is when the first words arrive.
    run.current?.end();
    run.current = editorRef.current?.beginDictation?.({ unspaced: unspacedLocale(locale) }) ?? null;
    // The stop that came while connecting (a released push-to-talk) is honoured now.
    if (statusRef.current === "stopping") { setBoth("finishing"); call({ op: "stop" }).catch(() => {}); }
    else setBoth("recording");
    clearInterval(poll.current);
    poll.current = setInterval(tick, POLL_MS);
  }, [call, editorRef, locale, prefs.deviceUid, refresh, setBoth, tick]);

  const stop = useCallback(() => {
    const current = statusRef.current;
    if (current === "connecting") { statusRef.current = "stopping"; return; }
    if (current !== "recording") return;
    setBoth("finishing");
    call({ op: "stop" }).catch(() => finish("idle"));
  }, [call, finish, setBoth]);

  /** Stop active dictation cleanly and wait briefly for the recognizer to flush its final words before sending. */
  const stopForSend = useCallback((maxWaitMs = 900) => {
    const current = statusRef.current;
    if (current === "idle" || current === "error") return Promise.resolve();
    if (current === "recording" || current === "connecting") stop();
    return new Promise((resolve) => {
      let done = false;
      const onDone = () => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        resolve();
      };
      const timer = setTimeout(onDone, maxWaitMs);
      finishWaiters.current.push(onDone);
    });
  }, [stop]);

  // Official 19.39161.1 in-app dictation shortcut (default Cmd+D / Ctrl+D):
  // - Tap toggles recording on/off
  // - Holding the shortcut >= HOLD_TO_RECORD_MS stops automatically on keyup (boxHold push-to-talk!)
  // - Escape while recording stops & keeps words (escapeKeepsWords)
  const shortcutHold = useRef(null);
  useEffect(() => {
    if (!enabled || !shortcutActive || typeof window === "undefined") return undefined;
    const onKeyDown = (event) => {
      if (event.defaultPrevented || event.isComposing) return;
      const node = editorRef.current;
      if (node && (!node.isConnected || node.closest?.("[inert], [data-split-inactive]"))) return;
      if (event.key === "Escape" && (statusRef.current === "recording" || statusRef.current === "connecting")) {
        event.preventDefault();
        event.stopPropagation();
        stop();
        return;
      }
      if (!parsedShortcut || event.repeat) return;
      if (!matchesDictationShortcut(event, parsedShortcut)) return;
      event.preventDefault();
      event.stopPropagation();
      const st = statusRef.current;
      if (st === "recording" || st === "connecting") {
        stop();
        return;
      }
      if (st === "finishing") return;
      void start();
      shortcutHold.current = { code: event.code, key: String(event.key ?? "").toLowerCase(), at: event.timeStamp };
    };
    const onKeyUp = (event) => {
      const held = shortcutHold.current;
      if (!held) return;
      const keyMatch = (held.code && event.code === held.code) || String(event.key ?? "").toLowerCase() === held.key
        || event.key === "Meta" || event.key === "Control";
      if (!keyMatch) return;
      shortcutHold.current = null;
      if (event.timeStamp - held.at >= HOLD_TO_RECORD_MS && (statusRef.current === "recording" || statusRef.current === "connecting")) {
        stop();
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("keyup", onKeyUp, true);
    return () => {
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("keyup", onKeyUp, true);
      shortcutHold.current = null;
    };
  }, [editorRef, enabled, parsedShortcut, shortcutActive, start, stop]);

  // mS: an error state clears after ERROR_RESET_MS.
  useEffect(() => {
    if (status !== "error") return undefined;
    const timer = setTimeout(() => setBoth("idle"), ERROR_RESET_MS);
    return () => clearTimeout(timer);
  }, [setBoth, status]);

  // The composer goes away (session switch, window close): drop the session at once.
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      clearInterval(poll.current); poll.current = null;
      run.current?.end(); run.current = null;
      resolveFinishWaiters();
      if (statusRef.current !== "idle" && statusRef.current !== "error") call({ op: "cancel" }).catch(() => {});
    };
  }, [call, resolveFinishWaiters]);

  const updatePrefs = useCallback((patch) => {
    setPrefs((current) => { const next = { ...current, ...patch }; writeDictationPrefs(storage(), next); return next; });
  }, []);

  const shown = enabled && availability !== null;
  return {
    shown,
    status: status === "stopping" ? "connecting" : status,
    level,
    shortcutLabel: parsedShortcut?.label ?? null,
    disabledReason: shown && !availability.available && disablesDictation(availability.reason) ? availability.reason : null,
    devices: availability?.devices ?? [],
    deviceUid: prefs.deviceUid,
    language: prefs.language,
    languages: DICTATION_LANGUAGES,
    locale,
    holdToRecord: prefs.holdToRecord,
    guidance,
    start, stop, stopForSend,
    closeGuidance: () => setGuidance(null),
    openSettings: (pane) => { setGuidance(null); call({ op: "open-settings", pane }).catch(() => {}); },
    selectDevice: (uid) => updatePrefs({ deviceUid: uid }),
    selectLanguage: (language) => updatePrefs({ language: language ?? null }),
    setHoldToRecord: (holdToRecord) => updatePrefs({ holdToRecord }),
  };
}
