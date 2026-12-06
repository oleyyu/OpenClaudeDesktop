import React, { useEffect, useState } from "react";
import { getLocale } from "../electron/i18n/index.mjs";
import { usageResetLiveDelay, usageResetLiveText } from "./usage-model.mjs";

// port-v01 (0.3 usage band, 3.6556.2 c227f4d5e QF / $F): the usage notice's reset, ticking. Inside the hour it counts
// down every second (m:ss under ten minutes, "Resetting…" at zero); further out it is the 0.1 reset label, refreshed each
// minute. `span.tabular-nums` with aria-live off, as $F outside a notice card: screen readers read it on demand, not on
// every tick.
export function UsageResetCountdown({ resetsAtSeconds, windowDurationMins = null }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const delay = usageResetLiveDelay(resetsAtSeconds, { now });
    if (delay === null) return undefined;
    const timer = setTimeout(() => setNow(Date.now()), delay);
    return () => clearTimeout(timer);
  }, [resetsAtSeconds, now]);
  const text = usageResetLiveText(resetsAtSeconds, windowDurationMins, { now, locale: getLocale() });
  return text ? <span aria-live="off" className="ssn-countdown" style={{ fontVariantNumeric: "tabular-nums" }}>{text}</span> : null;
}
