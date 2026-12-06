// Quick Entry's delivery in the main window on 0.1 (quick-entry-model.mjs): main.jsx hands the latest send / navigate and
// the composer and session state each render; the returned function is stable, so the mount-time desktop event
// listener can call it. 0.1's send() sends the composer, so a prompt is delivered in two steps: once its target is
// open it becomes the draft, and on the render that shows it send() runs.
import { useCallback, useEffect, useRef, useState } from "react";
import { quickEntryComposerFree, quickEntryLeftDraft, quickEntryReady, quickEntryRequest, quickEntryWaitLeft } from "./quick-entry-model.mjs";
import { t } from "../electron/i18n/index.mjs";

export function useQuickEntry({ send, navigate, currentRef, current, loading, sending, connected, settings, setSettings, toasts, setError, draft, setDraft, attachments }) {
  const latest = useRef(null);
  latest.current = { send, navigate, currentRef, settings, setSettings, toasts, setError, setDraft };
  const pending = useRef(null), drafted = useRef(null);
  const [tick, setTick] = useState(0);
  const failed = (text) => {
    const host = latest.current, message = t("Your Quick Entry message wasn’t sent. Try again.");
    if (host.toasts) host.toasts.add(message, { variant: "danger" }); else host.setError?.(message);
    host.setDraft?.((value) => quickEntryLeftDraft(value, text));
  };
  const submit = useCallback((payload) => {
    const request = quickEntryRequest(payload);
    if (!request) return;
    const host = latest.current;
    if (host.settings) host.setSettings?.(false);
    pending.current = request;
    drafted.current = null;
    if (request.sessionId !== (host.currentRef?.current ?? null)) host.navigate?.(request.sessionId);
    setTick((value) => value + 1);
  }, []);
  // Step 1: the target is open and loaded; an empty composer takes the prompt as its draft.
  useEffect(() => {
    const request = pending.current;
    if (!request) return undefined;
    if (!quickEntryReady(request, { current, loading, sending, connected })) {
      const timer = setTimeout(() => { if (pending.current !== request) return; pending.current = null; failed(request.text); }, quickEntryWaitLeft(request));
      return () => clearTimeout(timer);
    }
    pending.current = null;
    if (!quickEntryComposerFree({ draft, attachments })) { failed(request.text); return undefined; }
    drafted.current = request;
    latest.current.setDraft?.(request.text);
    return undefined;
  }, [tick, current, loading, sending, connected]);
  // Step 2: the render that shows the prompt as the draft sends it (send() reads the composer of this render).
  useEffect(() => {
    const request = drafted.current;
    if (!request || draft !== request.text) return;
    drafted.current = null;
    Promise.resolve(latest.current.send?.()).catch(() => failed(request.text));
  }, [draft]);
  return submit;
}
