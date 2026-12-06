// Quick Entry's place in the 0.1 app (port-v01-shell): the switch, the global shortcut and the menu bar click around
// the window (window.cjs). 0.1 adds Settings › General › System › "Quick Entry", off unless turned on
// (config.quickEntryEnabled): while it is off no shortcut is registered and the menu bar icon's left click shows the
// app as before; while it is on the shortcut and that click toggle Quick Entry (official pji / eF(QUICK_ENTRY)).
// The shortcut is config.quickEntryShortcut — "off" or { accelerator } — else the original's web Quick Entry
// accelerator, "Alt+Space", on macOS only (on Windows Alt+Space is the system window menu). main.cjs creates the
// window once the main window is up (start) and calls sync after every settings save.
const QUICK_ENTRY_DEFAULT_ACCELERATOR = "Alt+Space";

/** The accelerator the saved preference asks for, or null for none. */
function quickEntryAccelerator(config, platform = process.platform) {
  if (config?.quickEntryEnabled !== true) return null;
  const saved = config?.quickEntryShortcut;
  if (saved === "off") return null;
  if (saved && typeof saved === "object" && typeof saved.accelerator === "string" && saved.accelerator) return saved.accelerator;
  return platform === "darwin" ? QUICK_ENTRY_DEFAULT_ACCELERATOR : null;
}

/** "Alt+Space" as the Settings row shows it: ⌥ Space on macOS. */
function acceleratorLabel(accelerator, platform = process.platform) {
  if (!accelerator) return "";
  const mac = platform === "darwin";
  const names = mac ? { alt: "⌥", option: "⌥", shift: "⇧", control: "⌃", ctrl: "⌃", command: "⌘", cmd: "⌘", commandorcontrol: "⌘", cmdorctrl: "⌘", super: "⌘", meta: "⌘" }
    : { commandorcontrol: "Ctrl", cmdorctrl: "Ctrl", control: "Ctrl", ctrl: "Ctrl", alt: "Alt", shift: "Shift", super: "Win", meta: "Win" };
  const parts = accelerator.split("+").map((part) => names[part.toLowerCase()] ?? part);
  return mac ? parts.join(" ").replace(/([⌥⇧⌃⌘]) (?=[⌥⇧⌃⌘])/g, "$1") : parts.join("+");
}

/**
 * @param {{globalShortcut: any, getConfig: () => any, create: () => any, showApp: () => void, platform?: string, log?: object}} options
 *   create builds the window.cjs Quick Entry (called once, from start).
 */
function createQuickEntryHost({ globalShortcut, getConfig, create, showApp, platform = process.platform, log = console }) {
  let quickEntry = null, registered = null, disposed = false;
  const enabled = () => !disposed && !!quickEntry && getConfig()?.quickEntryEnabled === true;

  /** Toggles Quick Entry when it is on; false when it is off or cannot open (the caller then shows the app). */
  function toggle() { return enabled() ? Promise.resolve(quickEntry.toggle()) : Promise.resolve(false); }
  // The shortcut: Quick Entry, else the main window.
  const activate = () => { toggle().then((shown) => { if (!shown) showApp(); }, (error) => log.warn?.("Quick Entry:", error?.message ?? error)); };

  function sync() {
    const next = !disposed && quickEntry ? quickEntryAccelerator(getConfig(), platform) : null;
    if (next === registered) return;
    if (registered) { try { globalShortcut.unregister(registered); } catch {} registered = null; }
    // Turned off: a bar left open goes away with the switch.
    if (!enabled()) quickEntry?.hide();
    if (!next) return;
    try {
      if (globalShortcut.register(next, activate)) registered = next;
      else log.warn?.(`Quick Entry: the shortcut ${next} is taken by another app.`);
    } catch (error) { log.warn?.("Quick Entry:", error?.message ?? error); }
  }

  function start() { if (disposed || quickEntry) return; quickEntry = create(); sync(); }

  function dispose() {
    disposed = true;
    if (registered) { try { globalShortcut.unregister(registered); } catch {} registered = null; }
    try { quickEntry?.dispose(); } catch (error) { log.warn?.("Quick Entry:", error?.message ?? error); }
    quickEntry = null;
  }

  return { start, sync, toggle, dispose, enabled, shortcut: () => registered,
    localeChanged: () => quickEntry?.localeChanged(),
    /** The transparent bar is the app's own overlay: no window background repaint, no quit prompt. */
    owns: (window) => !!window && !!quickEntry && quickEntry.window() === window };
}

module.exports = { createQuickEntryHost, quickEntryAccelerator, acceleratorLabel, QUICK_ENTRY_DEFAULT_ACCELERATOR };
