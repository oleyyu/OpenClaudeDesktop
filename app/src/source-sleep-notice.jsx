import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { getLocale } from "../electron/i18n/index.mjs";
import { continueAfterSleep, sleepInterruptionStore, sleepNotice, sleepNoticeShownFor } from "./sleep-notice-model.mjs";

// port-v02 (0.3 → 0.2): the sleep notice of the session the composer shows, as a SourceSessionNotices entry (main.jsx),
// next to the kept-awake one (source-kept-awake-notice.jsx). sleep-notice-model.mjs holds the copy and the decisions.
// running: the session's turn runs; stop(): the composer's Stop; send(text): an ordinary message in the session.
export function useSleepInterruption(sessionId) {
  const subscribe = useCallback((listener) => sleepInterruptionStore.subscribe(listener), []);
  const snapshot = () => sleepInterruptionStore.get(sessionId);
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}

export function useSleepNotice({ sessionId, running = false, archived = false, stop, send }) {
  const sleepInterruption = useSleepInterruption(sessionId);
  const [dismissed, setDismissed] = useState(null);
  const [continuing, setContinuing] = useState(false);
  useEffect(() => { setDismissed(null); setContinuing(false); }, [sessionId]);
  const shownFor = sleepNoticeShownFor({ sleepInterruption, archived, dismissedSuspendedAt: dismissed });
  const formatTime = (ms) => new Intl.DateTimeFormat(getLocale(), { hour: "numeric", minute: "2-digit" }).format(new Date(ms));
  const onContinue = () => {
    if (continuing || typeof send !== "function") return;
    const at = shownFor;
    setContinuing(true);
    continueAfterSleep({ running, stop, send })
      .then((outcome) => { if (outcome === "sent") setDismissed(at); })
      .catch(() => {})
      .finally(() => setContinuing(false));
  };
  return sleepNotice({ shownFor, continuing, formatTime, onContinue: send ? onContinue : undefined, onDismiss: () => setDismissed(shownFor) });
}
