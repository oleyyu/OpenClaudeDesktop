// Quick Entry's delivery in the main window (quick-entry-model.mjs): main.jsx hands the latest sendMessage / navigate and
// the session state each render; the returned function is stable, so the mount-time desktop event listener can call it.
import { useCallback, useEffect, useRef, useState } from "react";
import { firstMessageName } from "./composer-attachments-model.mjs";
import { quickEntryReady, quickEntryRequest, quickEntryTurn, quickEntryWaitLeft } from "./quick-entry-model.mjs";
import { t } from "../electron/i18n/index.mjs";

export function useQuickEntry({ sendMessage, navigate, currentRef, current, loading, sending, connected, settings, setSettings, toasts, setError, setDraft }) {
  const latest = useRef(null);
  latest.current = { sendMessage, navigate, currentRef, settings, setSettings, toasts, setError, setDraft };
  const pending = useRef(null);
  const [tick, setTick] = useState(0);
  const failed = (text) => {
    const host = latest.current, message = t("Your Quick Entry message wasn’t sent. Try again.");
    if (host.toasts) host.toasts.add(message, { variant: "danger" }); else host.setError?.(message);
    host.setDraft?.((value) => value || text);
  };
  const submit = useCallback((payload) => {
    const request = quickEntryRequest(payload);
    if (!request) return;
    const host = latest.current;
    if (host.settings) host.setSettings?.(false);
    pending.current = request;
    if (request.sessionId !== null && request.sessionId !== host.currentRef?.current) host.navigate?.(request.sessionId);
    setTick((value) => value + 1);
  }, []);
  useEffect(() => {
    const request = pending.current;
    if (!request) return undefined;
    if (!quickEntryReady(request, { current, loading, sending, connected })) {
      const timer = setTimeout(() => { if (pending.current !== request) return; pending.current = null; failed(request.text); }, quickEntryWaitLeft(request));
      return () => clearTimeout(timer);
    }
    pending.current = null;
    const { text, sessionId } = request;
    Promise.resolve(latest.current.sendMessage(text, [], [], quickEntryTurn(text, sessionId, firstMessageName(text, [], { max: 64 }))))
      .then((sent) => { if (!sent) failed(text); }, () => failed(text));
    return undefined;
  }, [tick, current, loading, sending, connected]);
  return submit;
}
