const { contextBridge, ipcRenderer, webUtils } = require("electron");
// First-paint appearance ({theme, mode}) read once, synchronously, before the
// renderer's first frame; main.cjs answers from the saved preference and
// nativeTheme. A failure leaves the renderer on its media-query fallback.
let appearance = null;
try { appearance = ipcRenderer.sendSync("desktop:appearance") ?? null; } catch {}
// window.desktopHomePath: main answers the same homePath with the first-paint payload.
try { if (typeof appearance?.homePath === "string" && appearance.homePath !== "") contextBridge.exposeInMainWorld("desktopHomePath", appearance.homePath); } catch {}
// U-ALL-FIX-1126 Q3 (chatIn3p): window.desktopBootFeatures carries chatIn3p supported for local Chat sessions.
try { contextBridge.exposeInMainWorld("desktopBootFeatures", { chatIn3p: { status: "supported" } }); } catch {}
// Electron prefixes every rejection with its transport ("Error invoking remote method 'desktop:call': Error: …"):
// unwrapped here, once, so no component ever shows it (src/action-error-model.mjs cleanErrorReason, the same pattern).
const IPC_PREFIX = /^Error invoking remote method '[^']+': (?:Error: )?/gm;
const unwrapped = (promise) => promise.catch((error) => {
  const message = String(error?.message ?? error ?? "").replace(IPC_PREFIX, "");
  throw new Error(message);
});
contextBridge.exposeInMainWorld("desktop", {
  call: (action, params) => unwrapped(ipcRenderer.invoke("desktop:call", action, params)),
  getDefaultBrowserName: () => unwrapped(ipcRenderer.invoke("desktop:call", "default-browser-name")),
  appearance,
  setFileEditDirty: paths => ipcRenderer.sendSync("desktop:file-edit-dirty", paths),
  onFileAutosaveFlush: handler => {
    const listener = (_event, token) => { Promise.resolve().then(handler).finally(() => ipcRenderer.send('desktop:file-autosave-flushed', token)).catch(() => {}); };
    ipcRenderer.on('desktop:file-autosave-flush', listener);
    return () => ipcRenderer.removeListener('desktop:file-autosave-flush', listener);
  },
  // Finder drops arrive as File objects; only the main process may stat them. A path read here belongs to a File the
  // user gave the page, so main records it as user-chosen (Chat lane: convert-document reads only those).
  pathForFile: (file) => {
    let filePath = "";
    try { filePath = webUtils.getPathForFile(file) || ""; } catch { return ""; }
    if (filePath) ipcRenderer.send("desktop:attachment-path", filePath);
    return filePath;
  },
  // U-2: the claude-media:// URL main mints for one local image / video / audio / PDF (main.cjs desktop:media-url over
  // session-media.cjs); null when main refuses the path. The page never names file://.
  mediaUrl: (filePath) => {
    if (typeof filePath !== "string" || filePath === "") return null;
    try { const url = ipcRenderer.sendSync("desktop:media-url", filePath); return typeof url === "string" ? url : null; } catch { return null; }
  },
  onEvent: (handler) => {
    const listener = (_e, event) => handler(event);
    ipcRenderer.on("desktop:event", listener);
    return () => ipcRenderer.removeListener("desktop:event", listener);
  },
  // Built-in terminal pane (terminal-service.cjs): requests, fire-and-forget keystrokes and the output/state events,
  // on their own channels so terminal output never passes through the app's desktop:event reducer.
  terminal: {
    call: (op, params) => unwrapped(ipcRenderer.invoke("terminal:call", String(op), params ?? {})),
    write: (id, data) => { if (typeof id === "string" && typeof data === "string") ipcRenderer.send("terminal:write", id, data); },
    onEvent: (handler) => {
      const listener = (_e, event) => handler(event);
      ipcRenderer.on("terminal:event", listener);
      return () => ipcRenderer.removeListener("terminal:event", listener);
    },
  },
});
