"use strict";
// 'Open in' editors (official getInstalledEditors / openInEditor, ion-dist c856385e2 wn/kn): the code editors installed on
// this Mac, offered above Finder in a session row's Open in submenu, the Files pane's file menus and the folder chip's
// menu. Detected by their app bundle in /Applications or ~/Applications (JetBrains Toolbox installs under
// ~/Applications/JetBrains Toolbox); Xcode is left out, as upstream leaves it out. A path opens with `open -a <app>`.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFile } = require("node:child_process");

const { editorLocationURI } = require("./generated/editor-location.cjs");
const { assertLocalPath, isAbsoluteHostPath, stripWinExtendedPrefix } = require("./fs-paths.cjs");
const { getEnvValue } = require("./process-tree.cjs");
const EDITOR_URL_SCHEMES = Object.freeze({vscode:"vscode://",vscodeInsiders:"vscode-insiders://",cursor:"cursor://",windsurf:"windsurf://",zed:"zed://"});

/**
 * Build an editor deep-link URI for a file at an optional 1-based line and column.
 * macOS/POSIX keeps `generated/editor-location.cjs` unchanged; Windows normalizes `\` to `/`,
 * ensures a single leading `/` after `file`, keeps the drive colon unencoded (`vscode://file/C:/...`),
 * and percent-encodes each path segment (including spaces, `#`, `?`, `%`, `&`, non-ASCII).
 */
function buildEditorLocationURI(scheme, target, line, column, { platform = process.platform } = {}) {
  const rawScheme = String(scheme ?? "").trim();
  const prefix = rawScheme.endsWith("://") ? rawScheme : `${rawScheme.replace(/:+$/, "")}://`;
  if (platform !== "win32") return editorLocationURI(prefix, target, line, column);
  const cleaned = stripWinExtendedPrefix(String(target ?? ""));
  const slashed = cleaned.replace(/\\/g, "/");
  const colSuffix = Number.isInteger(column) && column > 0 ? `:${column}` : "";
  const lineSuffix = Number.isInteger(line) && line > 0 ? `:${line}${colSuffix}` : "";
  const encodeSegments = (text) => {
    const encoded = text.split("/").map(encodeURIComponent).join("/");
    if (decodeURIComponent(encoded) !== text || /["\s<>|^&]/.test(encoded)) {
      throw new Error("Refusing to build editor URI: path failed encode round-trip");
    }
    return encoded;
  };
  const drive = /^([A-Za-z]):(.*)$/.exec(slashed);
  if (drive) {
    const rest = drive[2] ? encodeSegments(drive[2].startsWith("/") ? drive[2] : `/${drive[2]}`) : "/";
    return `${prefix}file/${drive[1]}:${rest}${lineSuffix}`;
  }
  const normalized = slashed.startsWith("/") ? slashed : `/${slashed}`;
  return `${prefix}file${encodeSegments(normalized)}${lineSuffix}`;
}

const EDITORS = Object.freeze([
  { type: "vscode", name: "VS Code", apps: ["Visual Studio Code.app"] },
  { type: "vscodeInsiders", name: "VS Code Insiders", apps: ["Visual Studio Code - Insiders.app"] },
  { type: "cursor", name: "Cursor", apps: ["Cursor.app"] },
  { type: "windsurf", name: "Windsurf", apps: ["Windsurf.app"] },
  { type: "zed", name: "Zed", apps: ["Zed.app", "Zed Preview.app"] },
  { type: "sublime", name: "Sublime Text", apps: ["Sublime Text.app"] },
  { type: "nova", name: "Nova", apps: ["Nova.app"] },
  { type: "bbedit", name: "BBEdit", apps: ["BBEdit.app"] },
  { type: "intellij", name: "IntelliJ IDEA", apps: ["IntelliJ IDEA.app", "IntelliJ IDEA Ultimate.app", "IntelliJ IDEA CE.app"] },
  { type: "webstorm", name: "WebStorm", apps: ["WebStorm.app"] },
  { type: "pycharm", name: "PyCharm", apps: ["PyCharm.app", "PyCharm Professional Edition.app", "PyCharm CE.app", "PyCharm Community Edition.app"] },
  { type: "goland", name: "GoLand", apps: ["GoLand.app"] },
  { type: "rustrover", name: "RustRover", apps: ["RustRover.app"] },
  { type: "phpstorm", name: "PhpStorm", apps: ["PhpStorm.app"] },
  { type: "rubymine", name: "RubyMine", apps: ["RubyMine.app"] },
  { type: "clion", name: "CLion", apps: ["CLion.app"] },
  { type: "fleet", name: "Fleet", apps: ["Fleet.app"] },
  { type: "androidStudio", name: "Android Studio", apps: ["Android Studio.app"] },
]);

// Windows: each editor's per-user and machine-wide install (the exe the installer puts there). JetBrains IDEs and the
// Mac-only editors are not looked for there.
const WINDOWS_EXES = Object.freeze({
  vscode: ["Programs/Microsoft VS Code/Code.exe", "@Microsoft VS Code/Code.exe"],
  vscodeInsiders: ["Programs/Microsoft VS Code Insiders/Code - Insiders.exe", "@Microsoft VS Code Insiders/Code - Insiders.exe"],
  cursor: ["Programs/cursor/Cursor.exe", "Programs/Cursor/Cursor.exe"],
  windsurf: ["Programs/Windsurf/Windsurf.exe"],
  zed: ["Programs/Zed/Zed.exe", "@Zed/Zed.exe"],
  sublime: ["@Sublime Text/sublime_text.exe", "@Sublime Text 3/sublime_text.exe"],
});
function windowsEditorExe(editor, { home = os.homedir(), exists = fs.existsSync, env = process.env } = {}) {
  const local = getEnvValue(env, "LOCALAPPDATA", "win32") || path.win32.join(home, "AppData", "Local");
  for (const entry of WINDOWS_EXES[editor.type] || []) {
    const candidates = entry.startsWith("@")
      ? [getEnvValue(env, "ProgramFiles", "win32"), getEnvValue(env, "ProgramFiles(x86)", "win32")].filter(Boolean).map((dir) => path.win32.join(dir, entry.slice(1)))
      : [path.win32.join(local, entry)];
    const found = candidates.find((file) => exists(file));
    if (found) return found;
  }
  return null;
}
const searchDirs = (home) => ["/Applications", path.join(home, "Applications"), path.join(home, "Applications", "JetBrains Toolbox"), "/Applications/Setapp"];

/** Where an editor's app bundle is, or null. exists: injectable for tests. */
function editorApp(editor, { home = os.homedir(), exists = fs.existsSync, platform = process.platform, env = process.env } = {}) {
  if (platform === "win32") return windowsEditorExe(editor, { home, exists, env });
  for (const dir of searchDirs(home)) for (const app of editor.apps) {
    const candidate = path.join(dir, app);
    if (exists(candidate)) return candidate;
  }
  return null;
}

/** The installed editors [{type, name}], sorted by name as upstream sorts them. */
function installedEditors(options = {}) {
  return EDITORS.filter((editor) => editorApp(editor, options)).map(({ type, name }) => ({ type, name }))
    .sort((a, b) => a.name.localeCompare(b.name, "en", { sensitivity: "base" }));
}

/** Opens a file or folder in one installed editor; refuses an unknown editor, UNC/device paths on Windows, or a missing path. */
async function openInEditor(target, type, { home = os.homedir(), exists = fs.existsSync, run = execFile, line, column, openExternal, platform = process.platform, env = process.env, roots = [], stat = fs.promises.stat } = {}) {
  const editor = EDITORS.find((entry) => entry.type === type);
  if (!editor) throw new Error("Unknown editor.");
  if (typeof target !== "string" || !isAbsoluteHostPath(target, { platform }) || target.includes("\0")) throw new Error("Invalid file path.");
  // Windows: refuse UNC/device paths before fs.promises.stat or spawning an editor touches the network.
  assertLocalPath(target, { roots, platform }, target);
  let info;
  try { info = await stat(target); } catch { throw new Error("The file or folder no longer exists."); }
  const app = editorApp(editor, { home, exists, platform, env });
  if (!app) throw new Error("That editor is no longer installed.");
  if (info.isFile() && Number.isInteger(line) && line > 0 && EDITOR_URL_SCHEMES[type]) {
    const uri = buildEditorLocationURI(EDITOR_URL_SCHEMES[type], target, line, column, { platform });
    await (openExternal ?? require("electron").shell.openExternal)(uri);
    return true;
  }
  if (platform === "win32") {
    // The editor's own exe with the path: it opens a window of the running editor, or starts it.
    const { spawn } = require("node:child_process");
    await new Promise((resolve, reject) => {
      const child = spawn(app, [target], { detached: true, stdio: "ignore", windowsHide: false });
      child.once("error", reject); child.once("spawn", () => { child.unref(); resolve(); });
    });
    return true;
  }
  await new Promise((resolve, reject) => run("/usr/bin/open", ["-a", app, target], { timeout: 15000 }, (error) => error ? reject(error) : resolve()));
  return true;
}

module.exports = { EDITORS, EDITOR_URL_SCHEMES, buildEditorLocationURI, editorApp, installedEditors, openInEditor };
