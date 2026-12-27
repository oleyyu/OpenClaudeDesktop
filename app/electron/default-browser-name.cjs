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
// (often an empty value or a resource string), so win32 reads the UserChoiceLatest\ProgId (Windows 11 24H2+) or
// UserChoice ProgId from the registry asynchronously via %SystemRoot%\System32\reg.exe (never blocking Electron's
// main thread on focus) and maps well-known ProgIds (including hash-suffixed Firefox/Chrome/Brave/Vivaldi ProgIds)
// to the browser names people know. Any unrecognized or failed lookup returns null, showing the generic label.
const { execFile } = require('node:child_process');
const path = require('node:path');
const { getEnvValue } = require('./process-tree.cjs');
const MAX_NAME_LENGTH = 40; // Str
const CACHE_MS = 3e4; // wtr

const WINDOWS_HTTPS_KEYS = Object.freeze([
  'HKCU\\Software\\Microsoft\\Windows\\Shell\\Associations\\UrlAssociations\\https\\UserChoiceLatest\\ProgId',
  'HKCU\\Software\\Microsoft\\Windows\\Shell\\Associations\\UrlAssociations\\https\\UserChoice',
]);

// Well-known Windows browser ProgIds (exact case-insensitive lookup).
const WINDOWS_BROWSER_PROGIDS = Object.freeze({
  MSEdgeHTM: 'Microsoft Edge',
  MSEdgeDHTML: 'Microsoft Edge',
  MSEdgePDF: 'Microsoft Edge',
  ChromeHTML: 'Google Chrome',
  ChromeSSHTM: 'Google Chrome',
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

// Prefix patterns for hash-suffixed, per-user, and channel Windows browser ProgIds
// (e.g. FirefoxURL-308046B0AF4A39CB, ChromeHTML.7E2A4B5C6D, ChromeSSHTM, BraveHTML.ABCDEF123, VivaldiHTM.ABCDEF123).
const WINDOWS_BROWSER_PREFIXES = Object.freeze([
  [/^MSEdge(?:[A-Z]*HTM|DHTML|PDF)(?:[.-]|$)/i, 'Microsoft Edge'],
  [/^Chrome(?:[A-Z]*HTML|SSHTM)(?:[.-]|$)/i, 'Google Chrome'],
  [/^Firefox(?:URL|HTML)(?:[.-]|$)/i, 'Mozilla Firefox'],
  [/^Brave(?:HTML|File|BetaHTML|NightlyHTML)(?:[.-]|$)/i, 'Brave'],
  [/^VivaldiHTM(?:[.-]|$)/i, 'Vivaldi'],
  [/^OperaGXStable(?:[.-]|$)/i, 'Opera GX'],
  [/^Opera(?:Stable|Beta|Developer)(?:[.-]|$)/i, 'Opera'],
  [/^ThoriumHTM(?:[.-]|$)/i, 'Thorium'],
  [/^Libre(?:Wolf)?HTML(?:[.-]|$)/i, 'LibreWolf'],
  [/^Waterfox(?:URL|HTML)(?:[.-]|$)/i, 'Waterfox'],
  [/^Zen(?:URL|HTML)(?:[.-]|$)/i, 'Zen Browser'],
  [/^ArcHTML(?:[.-]|$)/i, 'Arc'],
  [/^ChromiumHTM(?:[.-]|$)/i, 'Chromium'],
]);

/** Ctr: the protocol handler's application name, without ".app"; null for an empty, long, url:, .desktop/.exe or path-like name. */
function cleanBrowserName(raw) {
  const name = String(raw ?? "").trim().replace(/\.app$/i, "").trim();
  return !name || name.length > MAX_NAME_LENGTH || /^url:/i.test(name) || /\.(desktop|exe)$/i.test(name) || /[\\/]/.test(name) ? null : name;
}

/** Absolute path to Windows' system reg.exe (%SystemRoot%\System32\reg.exe). */
function windowsRegExe(env = process.env) {
  const root = getEnvValue(env, 'SystemRoot', 'win32') || getEnvValue(env, 'windir', 'win32') || 'C:\\Windows';
  return path.win32.join(root, 'System32', 'reg.exe');
}

function queryRegProgId(regExe, key, execFileImpl) {
  return new Promise((resolve) => {
    try {
      execFileImpl(regExe, ['query', key, '/v', 'ProgId'], {
        windowsHide: true, timeout: 1500, encoding: 'utf8',
      }, (error, stdout) => {
        if (error) { resolve(null); return; }
        const match = /ProgId\s+REG_SZ\s+([^\r\n]+)/i.exec(String(stdout || ''));
        resolve(match ? match[1].trim() || null : null);
      });
    } catch {
      resolve(null);
    }
  });
}

/** Windows: async read of the https UserChoiceLatest\ProgId (Win11 24H2+) with fallback to UserChoice, or null. */
async function windowsHttpsProgId({ execFileImpl = execFile, env = process.env } = {}) {
  const regExe = windowsRegExe(env);
  for (const key of WINDOWS_HTTPS_KEYS) {
    const progId = await queryRegProgId(regExe, key, execFileImpl);
    if (progId) return progId;
  }
  return null;
}

/** The browser display name for a Windows ProgId (exact table or known browser prefix), else null. */
function windowsBrowserName(progId) {
  if (typeof progId !== 'string') return null;
  const trimmed = progId.trim();
  if (!trimmed) return null;
  const exact = WINDOWS_BROWSER_PROGIDS[trimmed]
    || Object.entries(WINDOWS_BROWSER_PROGIDS).find(([id]) => id.toLowerCase() === trimmed.toLowerCase())?.[1];
  if (exact) return cleanBrowserName(exact);
  for (const [pattern, name] of WINDOWS_BROWSER_PREFIXES) {
    if (pattern.test(trimmed)) return cleanBrowserName(name);
  }
  return null;
}

/**
 * Dtr over Etr: `app` is Electron's app (getApplicationNameForProtocol), `now` the clock, `warn` the logger. The value
 * is read at most once per 30 s. On win32 the registry ProgId is queried asynchronously (coalesced and cached) so
 * window focus never blocks Electron's main thread; non-win32 remains synchronous as before.
 */
function createDefaultBrowserName({ app, now = Date.now, warn = (...args) => console.warn(...args), platform = process.platform, execFileImpl = execFile, env = process.env } = {}) {
  let cached = null; // Ttr
  let pending = null;
  const readPosix = () => { // Etr
    try {
      return cleanBrowserName(app.getApplicationNameForProtocol("https://"));
    } catch (error) {
      warn("Failed to query default https handler: %o", error);
      return null;
    }
  };
  const readWindows = () => {
    if (pending) return pending;
    pending = windowsHttpsProgId({ execFileImpl, env })
      .then((progId) => windowsBrowserName(progId))
      .catch((error) => {
        warn("Failed to read the Windows default https handler: %o", error);
        return null;
      })
      .then((value) => {
        cached = { value, at: now() };
        pending = null;
        return value;
      });
    return pending;
  };
  return function defaultBrowserName() {
    const at = now();
    if (platform === 'win32') {
      if (cached && at - cached.at < CACHE_MS) return Promise.resolve(cached.value);
      return readWindows();
    }
    if (!cached || at - cached.at >= CACHE_MS) cached = { value: readPosix(), at };
    return cached.value;
  };
}

module.exports = {
  cleanBrowserName,
  createDefaultBrowserName,
  windowsBrowserName,
  windowsHttpsProgId,
  windowsRegExe,
  DEFAULT_BROWSER_NAME_CACHE_MS: CACHE_MS,
  WINDOWS_BROWSER_PROGIDS,
  WINDOWS_HTTPS_KEYS,
};
