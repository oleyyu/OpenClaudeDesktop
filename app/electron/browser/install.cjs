// Registers the Chrome bridge's native messaging host with Chrome: a launcher script that runs native-host.cjs with an
// absolute runtime (Chrome starts hosts with a bare environment and only accepts absolute paths), and the host manifest
// <manifestDir>/com.openclaude.chrome_bridge.json naming it and the extension allowed to start it.
// Windows: Chrome finds the manifest through the registry (HKCU\Software\Google\Chrome\NativeMessagingHosts\<name>,
// default value = the manifest's path), not a folder it scans, and runs a .cmd launcher (through cmd.exe).
//
//   node app/electron/browser/install.cjs              install for Google Chrome (this user)
//   node app/electron/browser/install.cjs --uninstall  remove it again
"use strict";
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { HOST_NAME, EXTENSION_ID } = require("./protocol.cjs");
const { electronNodeBinary } = require("../electron-node.cjs");
const { batchPath, batchValue, batchFile } = require("../batch-file.cjs");
const { getEnvValue } = require("../process-tree.cjs");
const { sameHostPath, stripBom } = require("../fs-paths.cjs");

const HOST_SCRIPT = path.join(__dirname, "native-host.cjs");

const appDataDir = (env = process.env) => path.join(getEnvValue(env, "APPDATA", "win32") || path.join(os.homedir(), "AppData", "Roaming"), "OpenClaude Desktop");
/**
 * Google Chrome's per-user host folder. A Chrome started with --user-data-dir=X reads X/NativeMessagingHosts instead.
 * Windows: the folder the manifest is kept in (the registry points Chrome at it).
 */
function chromeManifestDir(platform = process.platform) {
  if (platform === "win32") return path.join(appDataDir(), "chrome-bridge");
  return path.join(os.homedir(), "Library", "Application Support", "Google", "Chrome", "NativeMessagingHosts");
}
function defaultLauncherPath(platform = process.platform) {
  if (platform === "win32") return path.join(appDataDir(), "chrome-bridge", "native-host.cmd");
  return path.join(os.homedir(), "Library", "Application Support", "OpenClaude Desktop", "chrome-bridge", "native-host.sh");
}
const quote = (value) => `'${String(value).replace(/'/g, `'\\''`)}'`;
// A value in a .cmd line: double-quoted, with % doubled so cmd doesn't expand it. A non-ASCII path (the app unpacked
// under C:\Users\张三\…) goes through %LOCALAPPDATA%/%APPDATA%/%USERPROFILE% or chcp 65001: cmd.exe reads the file in the
// console code page, not UTF-8 (batch-file.cjs, docs/windows-bugs.md R10).
const cmdQuote = (value, env) => batchPath(value, env);
const REGISTRY_KEY = `HKCU\\Software\\Google\\Chrome\\NativeMessagingHosts\\${HOST_NAME}`;
const reg = (args) => execFileSync("reg", args, { windowsHide: true, stdio: "ignore" });

function parseRegDefaultValue(output) {
  for (const line of String(output || "").split(/\r?\n/)) {
    const match = /\bREG_(?:EXPAND_)?SZ\s+(.+)$/i.exec(line);
    if (match) return match[1].trim();
  }
  return null;
}

function decodeWindowsRegOutput(buffer) {
  if (typeof buffer === "string") return buffer;
  if (!buffer || !buffer.length) return "";
  try { return new TextDecoder("utf-8", { fatal: true }).decode(buffer); } catch {}
  const locale = (() => { try { return Intl.DateTimeFormat().resolvedOptions().locale.toLowerCase(); } catch { return ""; } })();
  const enc = /^zh-(?:tw|hk|mo|hant)/.test(locale) ? "big5"
    : /^zh/.test(locale) ? "gb18030"
    : /^ja/.test(locale) ? "shift_jis"
    : /^ko/.test(locale) ? "euc-kr"
    : /^(?:ru|uk|be|bg|sr)/.test(locale) ? "windows-1251"
    : "windows-1252";
  try { return new TextDecoder(enc).decode(buffer); } catch { return buffer.toString("utf8"); }
}

function toPowerShellRegistryPath(key) {
  const raw = String(key || "").replace(/^Registry::/i, "");
  const expanded = raw
    .replace(/^HKCU\\/i, "HKEY_CURRENT_USER\\")
    .replace(/^HKLM\\/i, "HKEY_LOCAL_MACHINE\\")
    .replace(/^HKCR\\/i, "HKEY_CLASSES_ROOT\\")
    .replace(/^HKU\\/i, "HKEY_USERS\\")
    .replace(/^HKCC\\/i, "HKEY_CURRENT_CONFIG\\");
  return `Registry::${expanded}`;
}

function queryRegistryDefaultPath(key, { expectedPath = "", registryQuery = null, exec = execFileSync } = {}) {
  if (typeof registryQuery === "function") {
    try {
      const raw = registryQuery(["query", key, "/ve"]);
      if (raw === null || raw === undefined) return null;
      const text = Buffer.isBuffer(raw) || raw instanceof Uint8Array ? decodeWindowsRegOutput(raw) : String(raw);
      return parseRegDefaultValue(text) ?? (text.trim() || null);
    } catch { return null; }
  }
  let raw;
  try {
    raw = exec("reg", ["query", key, "/ve"], { windowsHide: true, stdio: ["ignore", "pipe", "ignore"] });
  } catch {
    return null;
  }
  const value = parseRegDefaultValue(decodeWindowsRegOutput(raw));
  if (value && expectedPath && sameHostPath(value, expectedPath, { platform: "win32" })) return value;
  // Non-ASCII path on an incompatible OEM code page (e.g. Chinese username on English CP437 where reg.exe prints "??"):
  // fall back to PowerShell UTF-8 registry lookup so Unicode paths verify accurately.
  if (expectedPath && !/^[\x00-\x7f]*$/.test(expectedPath)) {
    try {
      const escapedPsPath = toPowerShellRegistryPath(key).replace(/'/g, "''");
      const ps = exec("powershell.exe", [
        "-NoLogo", "-NoProfile", "-NonInteractive", "-Command",
        `[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false); $v = (Get-ItemProperty -LiteralPath '${escapedPsPath}' -ErrorAction SilentlyContinue).'(default)'; if ($null -ne $v) { [Console]::Out.Write($v) }`,
      ], { windowsHide: true, encoding: "utf8", timeout: 5000, stdio: ["ignore", "pipe", "ignore"] });
      const trimmed = String(ps || "").trim();
      if (trimmed) return trimmed;
    } catch {}
  }
  return value;
}

/**
 * @param {object} [options]
 * @param {string} [options.manifestDir]  where Chrome looks for host manifests (default: Google Chrome's)
 * @param {string} [options.launcherPath] the launcher script to write (absolute)
 * @param {string} [options.runtime]      the node to run the host with (default: this process; Electron runs as node)
 * @param {string} [options.socketDir]    bake OPENCLAUDE_CHROME_BRIDGE_DIR into the launcher (the P0 check's own folder)
 * @param {string[]} [options.extensionIds]
 */
function installNativeHost({ platform = process.platform, manifestDir = chromeManifestDir(platform), launcherPath = defaultLauncherPath(platform), runtime = electronNodeBinary(), socketDir = null, extensionIds = [EXTENSION_ID], registry = reg, env = process.env, hostScript = HOST_SCRIPT } = {}) {
  const windows = platform === "win32";
  const absolute = windows ? path.win32.isAbsolute : path.isAbsolute;
  if (!absolute(launcherPath) || !absolute(runtime) || !absolute(manifestDir)) throw new Error("Chrome needs absolute paths for its native host.");
  const electron = process.versions.electron && (runtime === process.execPath || runtime === electronNodeBinary());
  let lines;
  if (windows) {
    // Chrome runs it as `cmd /c <launcher> chrome-extension://…/ --parent-window=…`; setlocal keeps the variables to it.
    lines = ["@echo off", "setlocal"];
    if (electron) lines.push("set ELECTRON_RUN_AS_NODE=1");
    if (socketDir) lines.push(`set "OPENCLAUDE_CHROME_BRIDGE_DIR=${batchValue(socketDir, env)}"`);
    lines.push(`${cmdQuote(runtime, env)} ${cmdQuote(hostScript, env)} %*`);
  } else {
    lines = ["#!/bin/sh"];
    if (electron) lines.push("export ELECTRON_RUN_AS_NODE=1");
    if (socketDir) lines.push(`export OPENCLAUDE_CHROME_BRIDGE_DIR=${quote(socketDir)}`);
    lines.push(`exec ${quote(runtime)} ${quote(hostScript)} "$@"`, "");
  }
  fs.mkdirSync(path.dirname(launcherPath), { recursive: true });
  fs.writeFileSync(launcherPath, windows ? batchFile(lines) : lines.join("\n"), { mode: 0o755 });
  if (!windows) fs.chmodSync(launcherPath, 0o755);
  const manifest = {
    name: HOST_NAME,
    description: "OpenClaude Desktop Chrome bridge",
    path: launcherPath,
    type: "stdio",
    allowed_origins: extensionIds.map((id) => `chrome-extension://${id}/`),
  };
  fs.mkdirSync(manifestDir, { recursive: true });
  const manifestPath = path.join(manifestDir, `${HOST_NAME}.json`);
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + "\n");
  // HKCU only (this user, no elevation); a failure is the install's failure, since Chrome can't find the host without it.
  if (windows) {
    try {
      registry(["add", REGISTRY_KEY, "/ve", "/t", "REG_SZ", "/d", manifestPath, "/f"]);
    } catch (error) {
      try { fs.unlinkSync(manifestPath); } catch {}
      throw error;
    }
  }
  return { manifestPath, launcherPath, manifest, ...(windows ? { registryKey: REGISTRY_KEY } : {}) };
}

function uninstallNativeHost({ platform = process.platform, manifestDir = chromeManifestDir(platform), launcherPath = defaultLauncherPath(platform), registry = reg } = {}) {
  for (const file of [path.join(manifestDir, `${HOST_NAME}.json`), launcherPath]) { try { fs.unlinkSync(file); } catch {} }
  if (platform === "win32") { try { registry(["delete", REGISTRY_KEY, "/f"]); } catch {} }
}

function getNativeHostStatus({ platform = process.platform, manifestDir = chromeManifestDir(platform), launcherPath = defaultLauncherPath(platform), registryQuery = null } = {}) {
  const windows = platform === "win32";
  const manifestPath = path.join(manifestDir, `${HOST_NAME}.json`);
  let manifest = null;
  let installed = false;
  let registryPath = null;
  try {
    manifest = JSON.parse(stripBom(fs.readFileSync(manifestPath, "utf8")));
    const targetPath = typeof manifest?.path === "string" ? manifest.path : "";
    const origins = Array.isArray(manifest?.allowed_origins) ? manifest.allowed_origins : [];
    installed = manifest?.name === HOST_NAME
      && origins.includes(`chrome-extension://${EXTENSION_ID}/`)
      && !!targetPath
      && fs.existsSync(targetPath);
  } catch {
    installed = false;
  }
  if (windows && installed) {
    registryPath = queryRegistryDefaultPath(REGISTRY_KEY, { expectedPath: manifestPath, registryQuery });
    installed = !!registryPath && sameHostPath(registryPath, manifestPath, { platform: "win32" });
  }
  return {
    installed,
    manifestPath,
    launcherPath,
    extensionId: EXTENSION_ID,
    hostName: HOST_NAME,
    ...(windows ? { registryKey: REGISTRY_KEY, registryPath } : {}),
  };
}

function defaultExtensionDir() {
  const candidates = [
    path.resolve(__dirname, "..", "..", "..", "claude-ext"),
    ...(process.resourcesPath ? [path.join(process.resourcesPath, "claude-ext")] : []),
  ];
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, "manifest.json"))) return dir;
  }
  return candidates[0];
}

module.exports = { installNativeHost, uninstallNativeHost, getNativeHostStatus, defaultExtensionDir, chromeManifestDir, defaultLauncherPath, parseRegDefaultValue, toPowerShellRegistryPath, queryRegistryDefaultPath, HOST_SCRIPT, REGISTRY_KEY };

if (require.main === module) {
  if (process.argv.includes("--uninstall")) {
    uninstallNativeHost();
    console.log(`Removed ${HOST_NAME} from ${chromeManifestDir()}.`);
  } else {
    const { manifestPath, launcherPath } = installNativeHost();
    console.log(`Installed ${HOST_NAME}:\n  manifest  ${manifestPath}\n  launcher  ${launcherPath}\n  extension chrome-extension://${EXTENSION_ID}/`);
  }
}
