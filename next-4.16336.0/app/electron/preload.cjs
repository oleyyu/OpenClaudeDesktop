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
// Local media URLs (U-2). The page asks for them while it renders, so the answer never waits on main: this side picks
// the token and registers it (main.cjs desktop:media-url); main holds a request that arrives first. One URL per path
// for the page's life; ?v= moves on when the file changed or came back, and main's refusal (missing, not a regular
// file) turns the URL to null. Either change is told to onMediaUrlChange, so what shows the file renders again.
const MEDIA_FILE = /\.(?:png|jpe?g|gif|webp|bmp|avif|mp4|webm|mov|m4v|ogv|mp3|m4a|aac|wav|flac|opus|ogg|oga|pdf)$/i; // session-media.cjs LOCAL_MEDIA_MIME
const MEDIA_RECHECK_MS = 1000;
const mediaEntries = new Map(); // path -> { path, token, version, modified, refused, checkedAt, check, timer }
const mediaHandlers = new Set();
function checkMedia(entry) {
  clearTimeout(entry.timer);
  entry.timer = null;
  entry.checkedAt = performance.now();
  entry.check = ipcRenderer.invoke("desktop:media-url", { token: entry.token, path: entry.path }).then((modified) => {
    const refused = typeof modified !== "number", first = entry.modified === null && !entry.refused;
    const changed = refused !== entry.refused || (!refused && !first && modified !== entry.modified);
    if (changed && !refused) entry.version += 1;
    entry.refused = refused;
    if (!refused) entry.modified = modified;
    if (changed) for (const handler of [...mediaHandlers]) { try { handler(); } catch {} }
  }, () => {}).finally(() => { entry.check = null; });
  return entry.check;
}
function mediaEntry(filePath) {
  if (typeof filePath !== "string" || !/^\/(?![\\/])/.test(filePath) || /[\0\r\n]/.test(filePath) || !MEDIA_FILE.test(filePath)) return null;
  let entry = mediaEntries.get(filePath);
  if (!entry) {
    const token = `p${btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16)))).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "")}`;
    mediaEntries.set(filePath, entry = { path: filePath, token, version: 0, modified: null, refused: false, checkedAt: -Infinity, check: null, timer: null });
  }
  return entry;
}
const mediaEntryUrl = (entry) => (entry.refused ? null : `claude-media://v/${entry.token}?v=${entry.version}`);
function mediaUrl(filePath) {
  const entry = mediaEntry(filePath);
  if (!entry) return null;
  // At most one check a second per file however often the page renders; the last render always gets one after it.
  if (entry.timer === null) {
    const wait = entry.checkedAt + MEDIA_RECHECK_MS - performance.now();
    if (wait > 0) entry.timer = setTimeout(checkMedia, wait, entry); else void checkMedia(entry);
  }
  return mediaEntryUrl(entry);
}
const onTerminalEvent = createIpcEventHub("terminal:event");
const onCloudTerminalEvent = createIpcEventHub("antigravity-cloud:event");

contextBridge.exposeInMainWorld("desktop", {
  call: (action, params) => unwrapped(ipcRenderer.invoke("desktop:call", action, params)),
  // w12c-wiring (w12b-settings-dialogs S3): the default browser's name (main.cjs "default-browser-name", Dtr), which
  // src/default-browser-name.mjs asks for on mount and window focus (c8ae173c6 `r?.getDefaultBrowserName?.()`).
  getDefaultBrowserName: () => unwrapped(ipcRenderer.invoke("desktop:call", "default-browser-name")),
  appearance,
  // Sent on every keystroke of the file editor: one-way, so typing never waits on main (see mediaUrl above).
  setFileEditDirty: paths => ipcRenderer.send("desktop:file-edit-dirty", paths),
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
  // U-2: the claude-media:// URL of one local image / video / audio / PDF (session-media.cjs, the official SessionMedia
  // T_o); null for another file type or a path main refused. The page never names file://.
  mediaUrl,
  // The same once main has answered for the path as it is now.
  resolveMediaUrl: async (filePath) => {
    const entry = mediaEntry(filePath);
    if (!entry) return null;
    await (entry.check ?? checkMedia(entry));
    return mediaEntryUrl(entry);
  },
  onMediaUrlChange: (handler) => { mediaHandlers.add(handler); return () => { mediaHandlers.delete(handler); }; },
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
