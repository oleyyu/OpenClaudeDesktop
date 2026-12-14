const { contextBridge, ipcRenderer, webUtils } = require("electron");
// First-paint appearance ({theme, mode}) read once, synchronously, before the
// renderer's first frame; main.cjs answers from the saved preference and
// nativeTheme. A failure leaves the renderer on its media-query fallback.
let appearance = null;
try { appearance = ipcRenderer.sendSync("desktop:appearance") ?? null; } catch {}
// window.desktopHomePath (4.16336.0 mainView.js preload: `let{homePath:e,...r}=JSON.parse(managedConfig);…
// exposeInMainWorld("desktopHomePath",e)` inside a try): main answers the same homePath with the first-paint payload, so
// it is in place before cd8a7d7c0 evaluates its home store u = $v(l()) (src/generated/code-routines-v4).
try { if (typeof appearance?.homePath === "string" && appearance.homePath !== "") contextBridge.exposeInMainWorld("desktopHomePath", appearance.homePath); } catch {}
// U-ALL-FIX-1126 Q3 (chatIn3p = A): window.desktopBootFeatures (4.16336.0 mainView.js exposes the main process's boot
// appFeatures under this name) carries chatIn3p supported, read once at load by cds-core / frame-sidebar shared-123
// `cb = globalThis.desktopBootFeatures?.chatIn3p?.status === "supported"` (and code-transcript shared-52 tk): local Chat
// sessions are sessionType "chat". Only this entry: the rest of the host's appFeatures reach the renderer through the
// AppFeatures bridge (host-app-features.mjs hostSupportedFeaturesV4), as before.
try { contextBridge.exposeInMainWorld("desktopBootFeatures", { chatIn3p: { status: "supported" } }); } catch {}
// Electron prefixes every rejection with its transport ("Error invoking remote method 'desktop:call': Error: …"):
// unwrapped here, once, so no component ever shows it (src/action-error-model.mjs cleanErrorReason, the same pattern).
const IPC_PREFIX = /^Error invoking remote method '[^']+': (?:Error: )?/gm;
const unwrapped = (promise) => promise.catch((error) => {
  const message = String(error?.message ?? error ?? "").replace(IPC_PREFIX, "");
  throw new Error(message);
});
// Multiplex IPC event channels through one ipcRenderer listener per channel so
// mounting multiple renderer hooks never trips Node's 10-listener MaxListenersExceededWarning.
function createIpcEventHub(channel) {
  const handlers = new Set();
  const dispatch = (_event, payload) => {
    for (const handler of [...handlers]) {
      try { handler(payload); } catch {}
    }
  };
  return (handler) => {
    if (typeof handler !== "function") return () => {};
    if (handlers.size === 0) ipcRenderer.on(channel, dispatch);
    handlers.add(handler);
    return () => {
      handlers.delete(handler);
      if (handlers.size === 0) ipcRenderer.removeListener(channel, dispatch);
    };
  };
}
const onDesktopEvent = createIpcEventHub("desktop:event");
const onTerminalEvent = createIpcEventHub("terminal:event");
const onCloudTerminalEvent = createIpcEventHub("antigravity-cloud:event");

contextBridge.exposeInMainWorld("desktop", {
  call: (action, params) => unwrapped(ipcRenderer.invoke("desktop:call", action, params)),
  // w12c-wiring (w12b-settings-dialogs S3): the default browser's name (main.cjs "default-browser-name", Dtr), which
  // src/default-browser-name.mjs asks for on mount and window focus (c8ae173c6 `r?.getDefaultBrowserName?.()`).
  getDefaultBrowserName: () => unwrapped(ipcRenderer.invoke("desktop:call", "default-browser-name")),
  appearance,
  setFileEditDirty: paths => ipcRenderer.sendSync("desktop:file-edit-dirty", paths),
  onFileAutosaveFlush: handler => {
    const listener = (_event, token) => { Promise.resolve().then(handler).finally(() => ipcRenderer.send('desktop:file-autosave-flushed', token)).catch(() => {}); };
    ipcRenderer.on('desktop:file-autosave-flush', listener);
    return () => ipcRenderer.removeListener('desktop:file-autosave-flush', listener);
  },
  // Finder drops arrive as File objects; only the main process may stat them. A path read here belongs to a File the
  // user gave the page, so main records it as user-chosen (convert-document reads only those; w13-chatfn-attachments).
  pathForFile: (file) => {
    let filePath = "";
    try { filePath = webUtils.getPathForFile(file) || ""; } catch { return ""; }
    if (filePath) ipcRenderer.send("desktop:attachment-path", filePath);
    return filePath;
  },
  // U-2: the claude-media:// URL main mints for one local image / video / audio / PDF (main.cjs desktop:media-url over
  // session-media.cjs, the official SessionMedia T_o); null when main refuses the path. The page never names file://.
  mediaUrl: (filePath) => {
    if (typeof filePath !== "string" || filePath === "") return null;
    try { const url = ipcRenderer.sendSync("desktop:media-url", filePath); return typeof url === "string" ? url : null; } catch { return null; }
  },
  onEvent: onDesktopEvent,
  // Built-in terminal pane (terminal-service.cjs): requests, fire-and-forget keystrokes and the output/state events,
  // on their own channels so terminal output never passes through the app's desktop:event reducer.
  terminal: {
    call: (op, params) => unwrapped(ipcRenderer.invoke("terminal:call", String(op), params ?? {})),
    write: (id, data) => { if (typeof id === "string" && typeof data === "string") ipcRenderer.send("terminal:write", id, data); },
    onEvent: onTerminalEvent,
  },
  // Antigravity Remote Agents (`agy --remote-agent`) embedded PTY channel: keeps high-frequency TUI output
  // off the main desktop:event reducer while running locally with the user's Google OAuth subscription.
  cloudTerminal: {
    call: (op, params) => unwrapped(ipcRenderer.invoke("antigravity-cloud:call", String(op), params ?? {})),
    write: (id, data) => { if (typeof id === "string" && typeof data === "string") ipcRenderer.send("antigravity-cloud:write", id, data); },
    onEvent: onCloudTerminalEvent,
  },
});
// claude.windowVibrancy (official mainView.js preload: `e["claude.windowVibrancy"].WindowVibrancy = {showUnderSidebar,
// clear, tintUnderSidebar, clearTintUnderSidebar}`, each an ipcRenderer.invoke of the eipc channel): the page's
// globalThis["claude.windowVibrancy"].WindowVibrancy (shared-22 rz) reaches main.cjs window-vibrancy.cjs over one host
// channel. Every method answers a promise, as the official ones do; main answers false (or nothing) for a window that
// cannot show the material, and this build has no glass add-on, so glass and its tint are always told no.
const WINDOW_VIBRANCY = "claude.windowVibrancy:WindowVibrancy";
let tintEpoch = 0;
let lastTintKey = null;
let inFlightTintKey = null;
let inFlightTintPromise = null;
function invalidateTintCache() {
  tintEpoch += 1;
  lastTintKey = null;
  inFlightTintKey = null;
  inFlightTintPromise = null;
}
function cacheableTintKey(tint) {
  if (!tint || typeof tint !== "object") return null;
  const proto = Object.getPrototypeOf(tint);
  if (proto !== null && Object.getPrototypeOf(proto) !== null) return null;
  const { red, green, blue, alpha } = tint;
  if (
    typeof red !== "number" || !Number.isFinite(red) || red < 0 || red > 255 ||
    typeof green !== "number" || !Number.isFinite(green) || green < 0 || green > 255 ||
    typeof blue !== "number" || !Number.isFinite(blue) || blue < 0 || blue > 255 ||
    typeof alpha !== "number" || !Number.isFinite(alpha) || alpha < 0 || alpha > 1
  ) {
    return null;
  }
  return `${red},${green},${blue},${alpha}@${globalThis.innerWidth ?? 0}:${globalThis.devicePixelRatio ?? 1}`;
}
contextBridge.exposeInMainWorld("claude.windowVibrancy", {
  WindowVibrancy: {
    showUnderSidebar: (request) => {
      invalidateTintCache();
      return ipcRenderer.invoke(WINDOW_VIBRANCY, "showUnderSidebar", request);
    },
    clear: () => {
      invalidateTintCache();
      return ipcRenderer.invoke(WINDOW_VIBRANCY, "clear");
    },
    tintUnderSidebar: (tint) => {
      const key = cacheableTintKey(tint);
      if (key === null) return ipcRenderer.invoke(WINDOW_VIBRANCY, "tintUnderSidebar", tint);
      if (key === lastTintKey) return Promise.resolve(true);
      if (key === inFlightTintKey && inFlightTintPromise) return inFlightTintPromise;
      lastTintKey = null;
      const callEpoch = ++tintEpoch;
      const promise = ipcRenderer.invoke(WINDOW_VIBRANCY, "tintUnderSidebar", tint).then(
        (result) => {
          if (inFlightTintPromise === promise) {
            inFlightTintKey = null;
            inFlightTintPromise = null;
          }
          if (callEpoch === tintEpoch) {
            lastTintKey = result === true ? key : null;
          }
          return result;
        },
        (error) => {
          if (inFlightTintPromise === promise) {
            inFlightTintKey = null;
            inFlightTintPromise = null;
          }
          if (callEpoch === tintEpoch) {
            lastTintKey = null;
          }
          throw error;
        },
      );
      inFlightTintKey = key;
      inFlightTintPromise = promise;
      return promise;
    },
    clearTintUnderSidebar: () => {
      invalidateTintCache();
      return ipcRenderer.invoke(WINDOW_VIBRANCY, "clearTintUnderSidebar");
    },
  },
});
