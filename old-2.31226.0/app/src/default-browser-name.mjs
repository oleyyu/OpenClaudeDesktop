// "Open in {browserName}": the default browser named the way 3.6556.2 c8ae173c6 names it (ported from 0.3,
// port-v02-shell, then port-v01-shell). Messages: named "Open in {browserName}", generic "Open in default browser".
// One module-level store: while anything listens, every window focus asks main again (one request at a time; a falsy
// answer is null and only a change notifies). 0.1's bridge is window.desktop.call("default-browser-name") (main:
// electron/default-browser-name.cjs, read at most once per 30 s); without it the name stays null and every label is the
// generic one.
// Pure (no React): src/use-default-browser-label.mjs is the hook; transcript-context-menu-model.mjs reads the snapshot
// when it builds a menu.
import { t } from "../electron/i18n/index.mjs";

let name = null;
let pending = false;
const listeners = new Set();
const desktopBridge = () => (typeof window === "undefined" ? undefined : window.desktop);

/** The bridge's request for the name: 0.1's desktop.call, or a getDefaultBrowserName() method (tests, 0.3 shape). */
function requestName(bridge) {
  if (typeof bridge?.getDefaultBrowserName === "function") return bridge.getDefaultBrowserName();
  if (typeof bridge?.call === "function") return bridge.call("default-browser-name");
  return null;
}

/** Ask the bridge once (no overlap); a resolved name that differs from the last one notifies the listeners. */
export function refreshDefaultBrowserName(bridge = desktopBridge()) {
  if (pending) return;
  let request;
  try { request = requestName(bridge); } catch { request = null; }
  if (!request) return;
  pending = true;
  Promise.resolve(request).then((value) => {
    const next = typeof value === "string" && value ? value : null;
    if (next !== name) { name = next; for (const listener of [...listeners]) listener(); }
  }, () => undefined).finally(() => { pending = false; });
}

const onFocus = () => refreshDefaultBrowserName();
/** The first listener adds the window focus refresh, the last one removes it. */
export function subscribeDefaultBrowserName(listener) {
  if (listeners.size === 0 && typeof window !== "undefined") window.addEventListener("focus", onFocus);
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && typeof window !== "undefined") window.removeEventListener("focus", onFocus);
  };
}

/** The current name (null until the bridge answers with one). */
export const defaultBrowserName = () => name;

/** The named label, or the generic one while there is no name. */
export function browserLabel(browserName = name) {
  return browserName === null || browserName === undefined ? t("Open in default browser") : t("Open in {browserName}", { browserName });
}

/** Tests only: forget the name. */
export function resetDefaultBrowserName() { name = null; pending = false; }
