// port-v01 (0.3 → 0.1, Code page): the "computer went to sleep" notice. 0.3 draws it as the sliced 3.6556.2 cf74bc599 wO
// band (generated/session-rail/sleep-band.mjs, copy bO / yO in sleep-band-messages.mjs); 0.1 has no Code notice region,
// so it is a SourceSessionNotices entry like the other notice-stack entries (0.1 has no kept-awake band), drawn in 0.1's own notice style.
//
// Source of the record: electron/sleep-interruption.cjs via desktop-settings.cjs (event desktop-sleep-interruption:
// {suspendedAt, wakeAt} while a turn that the sleep cut off made no progress since the wake, null once it did).
// What wO shows on the local desktop (no cloud continue, fizzy auto-resume off — the `!F` branch):
//   message  bO.interrupted "Claude was interrupted when your computer went to sleep."
//   detail   bO.noProgressSince "… went to sleep at {time} and hasn’t made progress since it woke up."
//   actions  [yO.continueLocally "Continue" (busy: yO.continuing "Continuing…")]
// Continue (SO): stop the session if it still runs, then send retry-nudge l_.afterSleep as an ordinary message. Dismiss
// hides this suspendedAt (wO S(H)); a later sleep (a new suspendedAt) shows again. The assistant's name is the running
// core's: as everywhere in 0.1 the English key says DeepSeek and electron/i18n named() swaps in the core's
// assistant (`original` keeps the official wording).
import { t } from "../electron/i18n/index.mjs";

export const SLEEP_NOTICE_MESSAGES = Object.freeze({
  interrupted: { original: "Claude was interrupted when your computer went to sleep.", defaultMessage: "DeepSeek was interrupted when your computer went to sleep.", id: "+TneKPpk2j" },
  noProgressSince: { original: "Claude was working on this when your computer went to sleep at {time} and hasn’t made progress since it woke up.", defaultMessage: "DeepSeek was working on this when your computer went to sleep at {time} and hasn’t made progress since it woke up.", id: "c65akfV5QK" },
  continueLocally: { defaultMessage: "Continue", id: "acrOozm08x" },
  continuing: { defaultMessage: "Continuing…", id: "86Xy/2TTz8" },
  // c73f45bc3 l_.afterSleep (retry-nudge-messages): the message Continue sends.
  afterSleep: { defaultMessage: "My computer went to sleep while you were working. Please continue from where you left off.", id: "4g6ivTtQ3C" },
});

/** A sleepInterruption value from the main process ({suspendedAt, wakeAt}), else null. */
export function normalizeSleepInterruption(value) {
  return value && Number.isFinite(value.suspendedAt) && Number.isFinite(value.wakeAt) ? { suspendedAt: value.suspendedAt, wakeAt: value.wakeAt } : null;
}

/** The windows' copy of each session's sleepInterruption, set and cleared by desktop-settings.cjs. */
export function createSleepInterruptionStore() {
  const values = new Map(), listeners = new Set();
  const notify = () => { for (const listener of [...listeners]) listener(); };
  return {
    observe(event) {
      if (event?.kind !== "desktop-sleep-interruption" || typeof event.threadId !== "string") return;
      const value = normalizeSleepInterruption(event.sleepInterruption);
      if (value) values.set(event.threadId, value); else if (!values.delete(event.threadId)) return;
      notify();
    },
    get: (id) => (typeof id === "string" ? values.get(id) ?? null : null),
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
  };
}
export const sleepInterruptionStore = createSleepInterruptionStore();

/** wO's R: the suspendedAt the notice shows for (null: none, dismissed, or the session is archived). */
export function sleepNoticeShownFor({ sleepInterruption, archived = false, dismissedSuspendedAt = null } = {}) {
  const value = normalizeSleepInterruption(sleepInterruption);
  if (!value || archived) return null;
  return value.suspendedAt !== dismissedSuspendedAt ? value.suspendedAt : null;
}

/** The notice entry (SourceSessionNotices shape), or null. formatTime: intl formatTime (a.formatTime(Fe)). */
export function sleepNotice({ shownFor, continuing = false, formatTime = defaultFormatTime, onContinue, onDismiss } = {}) {
  if (shownFor === null || shownFor === undefined) return null;
  const actions = typeof onContinue === "function" ? [{
    label: continuing ? t(SLEEP_NOTICE_MESSAGES.continuing.defaultMessage) : t(SLEEP_NOTICE_MESSAGES.continueLocally.defaultMessage),
    busy: continuing, run: onContinue,
  }] : [];
  return {
    kind: "sleep", level: "warning", icon: "Warning",
    summary: t(SLEEP_NOTICE_MESSAGES.interrupted.defaultMessage),
    details: t(SLEEP_NOTICE_MESSAGES.noProgressSince.defaultMessage, { time: formatTime(shownFor) }),
    dismissKey: `sleep:${shownFor}`, actions, onDismiss,
  };
}

function defaultFormatTime(ms) {
  return new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }).format(new Date(ms));
}

/** SO: stop a running session first (a failed stop sends nothing), then send the after-sleep message. */
export async function continueAfterSleep({ running = false, stop, send }) {
  if (running && typeof stop === "function") {
    try { await stop(); } catch { return "stop-failed"; }
  }
  await send(t(SLEEP_NOTICE_MESSAGES.afterSleep.defaultMessage));
  return "sent";
}
