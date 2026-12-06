// The app-wide polite announcer's store (ported from 0.3 source-live-announcer.jsx, 3.6556.2 shared-5 Rw / zw;
// port-v02-shell, then port-v01-shell). Pure: src/source-live-announcer.jsx is the sr-only live region that reads it.
//   function zw(e){e!==""&&Rw.setState(t=>({text:e,count:t.count+1}))}
// shared-21 JD (⌘B / View › Show Sidebar): `let n = qD(); Ay(e); let r = qD(); r === n || !di() || aee(r ? "Side navigation
// shown" : "Side navigation hidden")`, qD = shown or peeking — sidebarToggleAnnouncement below.
import { t } from "../electron/i18n/index.mjs";

let state = { text: "", count: 0 };
const listeners = new Set();

/** zw: queue a polite announcement (an empty or non-string text is ignored). */
export function announcePolite(text) {
  if (typeof text !== "string" || text === "") return;
  state = { text, count: state.count + 1 };
  for (const listener of [...listeners]) listener(state);
}

/** The live region's subscription: the listener gets each announcement { text, count }. */
export function subscribeAnnouncements(listener) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/**
 * JD: what toggling the sidebar announces, or null when nothing changes. narrow: the window is narrow (the toggle opens
 * or closes the peek card); hovering: the peek card is open; collapsed: the stored collapsed state; mounted: this window
 * side has a sidebar (di).
 */
export function sidebarToggleAnnouncement({ narrow = false, hovering = false, collapsed = false, mounted = true } = {}) {
  if (!mounted) return null;
  const before = narrow ? hovering : !collapsed || hovering;
  const after = narrow ? !hovering : collapsed;
  if (after === before) return null;
  return after ? t("Side navigation shown") : t("Side navigation hidden");
}
