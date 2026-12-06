"use strict";
const fs = require("node:fs");
const path = require("node:path");

/**
 * Resolves the Electron binary to spawn for `ELECTRON_RUN_AS_NODE=1` workers and MCP servers.
 *
 * On macOS, spawning the main `.app` bundle executable (`<App>.app/Contents/MacOS/<App>`) can check
 * the child in with LaunchServices as a Foreground app — flashing an extra Dock icon or adding a
 * duplicate `recent-apps` tile — whenever a script sets `process.title` or an external agent strips
 * `ELECTRON_RUN_AS_NODE`. The bundled Helper executable (`<App> Helper.app/Contents/MacOS/<App> Helper`)
 * shares the same Electron Framework (full Node + `app.asar` support) while declaring `LSUIElement = true`
 * in its Info.plist, so macOS never shows it in the Dock.
 */
function electronNodeBinary({
  execPath = process.execPath,
  platform = process.platform,
  isElectron = !!process.versions?.electron,
  existsSync = fs.existsSync,
} = {}) {
  if (platform !== "darwin" || !isElectron || typeof execPath !== "string" || !execPath) return execPath;
  const macOsDir = path.dirname(execPath);
  const contentsDir = path.dirname(macOsDir);
  if (path.basename(macOsDir) !== "MacOS" || path.basename(contentsDir) !== "Contents") return execPath;
  const appName = path.basename(execPath);
  if (!appName || appName.endsWith(" Helper")) return execPath;
  const helperName = `${appName} Helper`;
  const helperPath = path.join(contentsDir, "Frameworks", `${helperName}.app`, "Contents", "MacOS", helperName);
  try {
    if (existsSync(helperPath)) return helperPath;
  } catch { /* fall back to execPath */ }
  return execPath;
}

module.exports = { electronNodeBinary };
