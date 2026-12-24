'use strict';
// V3-w12b-settings-dialogs (S3): the default browser's display name for "Open in {browserName}", as Claude Desktop
// 3.6556.2 reads it in the main process (asar/.vite/build/index.chunk-jPKPzV-P.js, DesktopInfo
// `getDefaultBrowserName(){return Dtr()}`):
//   var Str=40;function Ctr(e){let t=e.trim().replace(/\.app$/i,"").trim();return!t||t.length>Str||/^url:/i.test(t)||
//     /\.(desktop|exe)$/i.test(t)||/[\\/]/.test(t)?null:t}
//   var wtr=3e4,Ttr=null;function Etr(){try{return Ctr(a.app.getApplicationNameForProtocol("https://"))}catch(e){return
//     N.warn("Failed to query default https handler: %o",e),null}}
//   function Dtr(){let e=Date.now();return(!Ttr||e-Ttr.at>=wtr)&&(Ttr={value:Etr(),at:e}),Ttr.value}
// The renderer side (c8ae173c6, src/default-browser-name.mjs) asks again on window focus; a null name shows the generic
// "Open in default browser".
//
// Windows: app.getApplicationNameForProtocol returns a handler description that is not the browser's display name
// (often an empty value or a resource string), so win32 reads the UserChoice ProgId from the registry instead
// (HKCU\Software\Microsoft\Windows\Shell\Associations\UrlAssociations\https\UserChoice) and maps the well-known ProgIds
// to the browser names people know. Any failure falls back to null, which shows the generic label.
const { execFileSync } = require('node:child_process');
const MAX_NAME_LENGTH = 40; // Str
const CACHE_MS = 3e4; // wtr

// Well-known Windows browser ProgIds (the per-user https association). Case-insensitive lookup.
const WINDOWS_BROWSER_PROGIDS = Object.freeze({
  MSEdgeHTM: 'Microsoft Edge',
  MSEdgeDHTML: 'Microsoft Edge',
  MSEdgePDF: 'Microsoft Edge',
  ChromeHTML: 'Google Chrome',
  FirefoxURL: 'Mozilla Firefox',
  FirefoxHTML: 'Mozilla Firefox',
  BraveHTML: 'Brave',
  BraveFile: 'Brave',
  VivaldiHTM: 'Vivaldi',
  OperaStable: 'Opera',
  OperaGXStable: 'Opera GX',
  ThoriumHTM: 'Thorium',
  LibreHTML: 'LibreWolf',
  WaterfoxHTML: 'Waterfox',
  ZenHTML: 'Zen Browser',
  ArcHTML: 'Arc',
});

/** Ctr: the protocol handler's application name, without ".app"; null for an empty, long, url:, .desktop/.exe or path-like name. */
function cleanBrowserName(raw) {
  const name = String(raw ?? "").trim().replace(/\.app$/i, "").trim();
  return !name || name.length > MAX_NAME_LENGTH || /^url:/i.test(name) || /\.(desktop|exe)$/i.test(name) || /[\\/]/.test(name) ? null : name;
}

/** Windows: the https UserChoice ProgId from HKCU, or null. Reads the registry in a short-lived child with a timeout. */
function windowsHttpsProgId(execFileSyncImpl = execFileSync) {
  try {
    const out = execFileSyncImpl('reg.exe', ['query', 'HKCU\\Software\\Microsoft\\Windows\\Shell\\Associations\\UrlAssociations\\https\\UserChoice', '/v', 'ProgId'], {
      windowsHide: true, timeout: 1500, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'],
    });
    const match = /ProgId\s+REG_SZ\s+([^\r\n]+)/i.exec(String(out || ''));
    return match ? match[1].trim() : null;
  } catch {
    return null;
  }
}

/** The browser display name for a Windows ProgId (known table, else a cleaned ProgId), or null. */
function windowsBrowserName(progId) {
  if (!progId) return null;
  const known = WINDOWS_BROWSER_PROGIDS[progId] || Object.entries(WINDOWS_BROWSER_PROGIDS).find(([id]) => id.toLowerCase() === progId.toLowerCase())?.[1];
  if (known) return cleanBrowserName(known);
  return cleanBrowserName(String(progId).replace(/\.(HTM|HTML|URL|DHTML|PDF)$/i, ''));
}

/**
 * Dtr over Etr: `app` is Electron's app (getApplicationNameForProtocol), `now` the clock, `warn` the logger. The value
 * is read at most once per 30 s. On win32 the registry ProgId is used instead of getApplicationNameForProtocol.
 */
function createDefaultBrowserName({ app, now = Date.now, warn = (...args) => console.warn(...args), platform = process.platform, execFileSyncImpl = execFileSync } = {}) {
  let cached = null; // Ttr
  const read = () => { // Etr
    if (platform === 'win32') {
      try {
        return windowsBrowserName(windowsHttpsProgId(execFileSyncImpl));
      } catch (error) {
        warn("Failed to read the Windows default https handler: %o", error);
        return null;
      }
    }
    try {
      return cleanBrowserName(app.getApplicationNameForProtocol("https://"));
    } catch (error) {
      warn("Failed to query default https handler: %o", error);
      return null;
    }
  };
  return function defaultBrowserName() {
    const at = now();
    if (!cached || at - cached.at >= CACHE_MS) cached = { value: read(), at };
    return cached.value;
  };
}

module.exports = {
  cleanBrowserName,
  createDefaultBrowserName,
  windowsBrowserName,
  DEFAULT_BROWSER_NAME_CACHE_MS: CACHE_MS,
  WINDOWS_BROWSER_PROGIDS,
};
