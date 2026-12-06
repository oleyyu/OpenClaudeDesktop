// Native 0.1 Keep Awake notice hook (zero src/generated/ imports).
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { getLocale } from "../electron/i18n/index.mjs";
import { KEEP_AWAKE_BAND_USED_KEY, keptAwakeNotice, keptAwakeShownFor, keptAwakeStore } from "./kept-awake-model.mjs";

const STORAGE_KEY = `persisted.${KEEP_AWAKE_BAND_USED_KEY}`;
const readBandUsed = () => {
  try { return JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "false") === true; } catch { return false; }
};
const writeBandUsed = () => {
  try { globalThis.localStorage?.setItem(STORAGE_KEY, "true"); } catch {}
};

export function useKeptAwakeNotice({ sessionId, running = false, archived = false, sleepInterruption = false, config = null, saveSettings }) {
  const subscribe = useCallback((listener) => keptAwakeStore.subscribe(listener), []);
  const snapshot = () => keptAwakeStore.get(sessionId);
  const keptAwake = useSyncExternalStore(subscribe, snapshot, snapshot);
  const [bandUsed, setBandUsed] = useState(readBandUsed);
  const [dismissed, setDismissed] = useState(null);
  const shownFor = keptAwakeShownFor({
    keptAwake,
    running,
    archived,
    sleepInterruption: !!sleepInterruption,
    whileWorking: config?.keepAwake !== false,
    bandUsed,
    dismissedEndedAt: dismissed,
  });

  const markUsed = useCallback((endedAt) => {
    writeBandUsed();
    setBandUsed(true);
    setDismissed(endedAt);
  }, []);

  const shown = useRef(null);
  useEffect(() => {
    if (shownFor !== null) { shown.current = { sessionId, endedAt: shownFor }; return; }
    if (shown.current && shown.current.sessionId === sessionId && keptAwake === null) markUsed(shown.current.endedAt);
    shown.current = null;
  }, [shownFor, sessionId, keptAwake, markUsed]);

  if (shownFor === null) return null;
  const save = (patch) => { if (typeof saveSettings === "function") saveSettings(patch); };
  return keptAwakeNotice({
    keptAwake,
    shownFor,
    onBattery: config?.keepAwakeOnBattery === true,
    locale: getLocale(),
    onBatteryOff: () => { save({ keepAwakeOnBattery: false }); markUsed(shownFor); },
    onTurnOff: () => { save({ keepAwake: false }); markUsed(shownFor); },
    onDismiss: () => markUsed(shownFor),
  });
}
