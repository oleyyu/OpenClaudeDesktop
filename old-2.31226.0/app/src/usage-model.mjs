// Shared with the main-process menu bar rows (electron/tray-menu.mjs).
export * from "../electron/usage-model.mjs";
import { t } from "../electron/i18n/index.mjs";
import { usageResetCountdown } from "../electron/usage-model.mjs";

const finite = (value) => typeof value === "number" && Number.isFinite(value);

// Preserved for 0.1's SourceUsageResetCountdown (source-usage-reset-countdown.jsx).
export const USAGE_COUNTDOWN_LIVE_MS = 36e5;
export const USAGE_COUNTDOWN_CLOCK_SECONDS = 600;

export function usageResetLiveText(resetsAtSeconds, windowDurationMins, { now = Date.now(), locale } = {}) {
  if (!finite(resetsAtSeconds)) return null;
  const remaining = resetsAtSeconds * 1000 - now;
  if (remaining >= USAGE_COUNTDOWN_LIVE_MS) return usageResetCountdown(resetsAtSeconds, windowDurationMins, { now, locale });
  const seconds = remaining > 0 ? Math.max(0, Math.ceil(remaining / 1000)) : 0;
  const number = (value, options) => new Intl.NumberFormat(locale, options).format(value);
  if (seconds === 0) return t("Resetting…");
  if (seconds < USAGE_COUNTDOWN_CLOCK_SECONDS) {
    return t("Resets in {minutes}:{seconds}", {
      minutes: number(Math.floor(seconds / 60)),
      seconds: number(seconds % 60, { minimumIntegerDigits: 2 }),
    });
  }
  return t("Resets in {duration}", { duration: number(Math.floor(seconds / 60), { style: "unit", unit: "minute", unitDisplay: "short" }) });
}

export function usageResetLiveDelay(resetsAtSeconds, { now = Date.now() } = {}) {
  if (!finite(resetsAtSeconds)) return null;
  const remaining = resetsAtSeconds * 1000 - now;
  if (remaining <= 0) return null;
  const step = remaining < USAGE_COUNTDOWN_LIVE_MS ? 1000 : 60000;
  return Math.max(16, ((remaining % step) + step) % step || step);
}
