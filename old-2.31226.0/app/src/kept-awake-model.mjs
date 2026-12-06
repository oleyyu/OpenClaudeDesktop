// Native 0.1 Keep Awake notice model (zero src/generated/ imports).
import { t } from "../electron/i18n/index.mjs";

export const KEEP_AWAKE_BAND_USED_KEY = "epitaxy-keep-awake-band-used";
export const KEPT_AWAKE_MESSAGES = Object.freeze({
  keptAwake: { defaultMessage: "Claude kept your computer awake for {duration}.", id: "o4fhLORTcB" },
  canSleepNow: { defaultMessage: "This lets long tasks finish. Your computer can sleep as usual now.", id: "leA6hDdNhw" },
  onlyPluggedIn: { defaultMessage: "Only when plugged in", id: "RcWyvP8gI5" },
  dontKeepAwake: { defaultMessage: "Don’t keep awake", id: "6/uGp8JWcE" },
});

/** Format held duration as whole minutes (at least 1), e.g. "1 hr 12 min" or "5 min". */
export function keptAwakeDuration(heldMs, locale = "en-US") {
  const totalMinutes = Math.max(1, Math.round((Number(heldMs) || 0) / 6e4));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  try {
    const parts = [];
    if (hours > 0) parts.push(new Intl.NumberFormat(locale, { style: "unit", unit: "hour", unitDisplay: "short" }).format(hours));
    if (minutes > 0 || parts.length === 0) parts.push(new Intl.NumberFormat(locale, { style: "unit", unit: "minute", unitDisplay: "short" }).format(minutes));
    if (typeof Intl.ListFormat === "function") return new Intl.ListFormat(locale, { style: "narrow", type: "unit" }).format(parts);
    return parts.join(" ");
  } catch {
    const parts = [];
    if (hours > 0) parts.push(`${hours} hr`);
    if (minutes > 0 || parts.length === 0) parts.push(`${minutes} min`);
    return parts.join(" ");
  }
}

export function normalizeKeptAwake(value) {
  return value && Number.isFinite(value.heldMs) && value.heldMs >= 0 && Number.isFinite(value.endedAt) ? { heldMs: value.heldMs, endedAt: value.endedAt } : null;
}

export function keptAwakeShownFor({ keptAwake, local = true, running = false, archived = false, sleepInterruption = false, whileWorking = true, bandUsed = false, dismissedEndedAt = null } = {}) {
  const value = normalizeKeptAwake(keptAwake);
  if (!value || !local || running || archived || sleepInterruption || whileWorking === false || bandUsed === true) return null;
  return value.endedAt !== dismissedEndedAt ? value.endedAt : null;
}

export function keptAwakeNotice({ keptAwake, shownFor, onBattery = true, locale = "en-US", onBatteryOff, onTurnOff, onDismiss } = {}) {
  const value = normalizeKeptAwake(keptAwake);
  if (!value || shownFor === null || shownFor === undefined) return null;
  const actions = [];
  if (onBattery !== false && typeof onBatteryOff === "function") actions.push({ label: t(KEPT_AWAKE_MESSAGES.onlyPluggedIn.defaultMessage), run: onBatteryOff });
  if (typeof onTurnOff === "function") actions.push({ label: t(KEPT_AWAKE_MESSAGES.dontKeepAwake.defaultMessage), run: onTurnOff });
  return {
    kind: "keptAwake",
    level: "info",
    icon: "CoffeeCup",
    summary: t(KEPT_AWAKE_MESSAGES.keptAwake.defaultMessage, { duration: keptAwakeDuration(value.heldMs, locale) }),
    details: t(KEPT_AWAKE_MESSAGES.canSleepNow.defaultMessage),
    dismissKey: `kept-awake:${shownFor}`,
    actions,
    onDismiss,
  };
}

export function createKeptAwakeStore() {
  const values = new Map(), listeners = new Set();
  const notify = () => { for (const listener of [...listeners]) listener(); };
  return {
    observe(event) {
      if (event?.kind === "desktop-kept-awake" && typeof event.threadId === "string") {
        const value = normalizeKeptAwake(event.keptAwake);
        if (value) values.set(event.threadId, value); else if (!values.delete(event.threadId)) return;
        notify();
      } else if (event?.method === "turn/started" && typeof event.params?.threadId === "string" && values.delete(event.params.threadId)) notify();
    },
    get: (id) => (typeof id === "string" ? values.get(id) ?? null : null),
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
  };
}
export const keptAwakeStore = createKeptAwakeStore();
