// Windows x64 build of OpenClaude Desktop: `npm run package:win`, on macOS or on Windows itself.
// It ships the macOS build's UI assets or nothing (ui-assets-check.mjs), so both versions look the same.
//
// 1. build/icon.iconset PNGs from docs/images/logo.png via Electron nativeImage, then build/icon.ico;
// 2. verify native/win-host/build/win-host.exe is a real Windows PE binary (never ship without it);
// 3. electron-packager for win32/x64 with node-pty's win32-x64 ConPTY prebuilds unpacked beside app.asar;
//    only the src/ modules the main process imports through relative imports are kept inside the asar;
// 4. stage resources/claude-ext and install the locked Windows Harness runtime (pruning bloat for MAX_PATH);
// 5. releases/OpenClaude-Desktop-<version>-win32-x64.zip (portable: unzip, run OpenClaude Desktop.exe).
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { execFileSync, spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { packager } from "@electron/packager";
import { checkUiAssets, COPY_HELP } from "./ui-assets-check.mjs";
import {
  writeWindowsManifests,
  verifyWindowsVendorTarballs,
  applyStagedHarnessPatches,
} from "../../harness/scripts/install-windows.mjs";

const root = path.resolve(import.meta.dirname, "..");
const repo = path.resolve(root, "..");
const NAME = "OpenClaude Desktop";
const step = (text) => console.log(`\n== ${text}`);

const HARNESS_PRUNE_DIRS = new Set(["test", "tests", "__tests__", ".git", ".github"]);
const HARNESS_PRUNE_FILE_RE = /(?:\.map|\.d\.[cm]?ts|\.tsbuildinfo)$/i;
const HARNESS_PRUNE_DOC_RE = /^(?:readme|changelog)(?:[_.-].*)?$/i;
const RUNTIME_CODE_EXT_RE = /\.(?:[cm]?js|json|node)$/i;
const JUNK_NAMES = new Set([".DS_Store", "Thumbs.db", ".git"]);
const MIN_NARB_VERSION = "0.1.10";

// Node 22 LTS-safe RegExp escaping (RegExp.escape requires Node 24+).
export function escapeRegExp(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function isPeBinary(filePath) {
  let fd;
  try {
    const stat = fs.statSync(filePath);
    if (!stat.isFile() || stat.size < 2) return false;
    fd = fs.openSync(filePath, "r");
    const magic = Buffer.alloc(2);
    const bytesRead = fs.readSync(fd, magic, 0, 2, 0);
    return bytesRead === 2 && magic[0] === 0x4d && magic[1] === 0x5a;
  } catch {
    return false;
  } finally {
    if (fd !== undefined) {
      try { fs.closeSync(fd); } catch {}
    }
  }
}

export function assertWinHostBinary(winHostPath) {
  if (!fs.existsSync(winHostPath)) {
    throw new Error(
      `Missing Windows native host binary at ${winHostPath}. ` +
      `Run \`npm run build:native:win\` before packaging (refusing to ship a Windows package without win-host.exe).`,
    );
  }
  if (!isPeBinary(winHostPath)) {
    throw new Error(
      `Invalid win-host.exe at ${winHostPath}: file does not start with Windows PE magic bytes (MZ). ` +
      `Rebuild it for Windows with \`npm run build:native:win\`.`,
    );
  }
  return winHostPath;
}

export function claudeExtCopyFilter(src) {
  const name = path.basename(src);
  if (JUNK_NAMES.has(name) || name === "node_modules" || name.startsWith("._")) return false;
  return true;
}

export function stageClaudeExt(repoDir, appDir) {
  const srcDir = path.join(repoDir, "claude-ext");
  if (!fs.existsSync(path.join(srcDir, "manifest.json"))) {
    throw new Error(`Missing Chrome extension at ${srcDir} (expected claude-ext/manifest.json).`);
  }
  const destDir = path.join(appDir, "resources", "claude-ext");
  fs.rmSync(destDir, { recursive: true, force: true });
  fs.cpSync(srcDir, destDir, {
    recursive: true,
    dereference: true,
    filter: claudeExtCopyFilter,
  });
  if (!fs.existsSync(path.join(destDir, "manifest.json"))) {
    throw new Error(`Failed to stage claude-ext into ${destDir}.`);
  }
  return destDir;
}

export function harnessCopyFilter(src, { rootDir = null } = {}) {
  if (rootDir && path.resolve(src) === path.resolve(rootDir)) return true;
  const name = path.basename(src);
  if (JUNK_NAMES.has(name) || name.startsWith("._") || name.startsWith(".dsh-")) return false;
  if (name.startsWith(".") && name !== ".bin") {
    try {
      const stat = fs.lstatSync(src);
      if (stat.isDirectory() || stat.isSymbolicLink()) return false;
    } catch {
      return false;
    }
  }
  return true;
}

export function pruneHarnessNodeModules(nodeModulesDir) {
  let removedFiles = 0;
  let removedDirs = 0;
  if (!fs.existsSync(nodeModulesDir)) return { removedFiles, removedDirs };

  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      const lower = entry.name.toLowerCase();
      if (entry.isDirectory()) {
        if (HARNESS_PRUNE_DIRS.has(lower) || entry.name.startsWith(".dsh-")) {
          fs.rmSync(full, { recursive: true, force: true });
          removedDirs++;
          continue;
        }
        walk(full);
      } else if (
        JUNK_NAMES.has(entry.name) ||
        entry.name.startsWith("._") ||
        HARNESS_PRUNE_FILE_RE.test(entry.name) ||
        (HARNESS_PRUNE_DOC_RE.test(entry.name) && !RUNTIME_CODE_EXT_RE.test(entry.name))
      ) {
        fs.rmSync(full, { force: true });
        removedFiles++;
      }
    }
  }

  walk(nodeModulesDir);
  return { removedFiles, removedDirs };
}

function compareSemverTuple(a, b) {
  const parse = (v) => String(v || "").replace(/^v/, "").split(/[.-]/).slice(0, 3).map((n) => Number.parseInt(n, 10) || 0);
  const pa = parse(a);
  const pb = parse(b);
  for (let i = 0; i < 3; i++) {
    if (pa[i] !== pb[i]) return pa[i] - pb[i];
  }
  return 0;
}

export function verifyStagedNodeAddonRequireBuiltin(nodeModulesDir, { minVersion = MIN_NARB_VERSION } = {}) {
  const basePkgPath = path.join(nodeModulesDir, "node-addon-require-builtin", "package.json");
  const winPkgPath = path.join(nodeModulesDir, "node-addon-require-builtin-win32-x64-msvc", "package.json");
  if (!fs.existsSync(basePkgPath) || !fs.existsSync(winPkgPath)) {
    throw new Error(
      `Staged Windows harness is missing node-addon-require-builtin or node-addon-require-builtin-win32-x64-msvc in ${nodeModulesDir}.`,
    );
  }
  const baseVer = JSON.parse(fs.readFileSync(basePkgPath, "utf8")).version;
  const winVer = JSON.parse(fs.readFileSync(winPkgPath, "utf8")).version;
  if (compareSemverTuple(baseVer, minVersion) < 0 || compareSemverTuple(winVer, minVersion) < 0) {
    throw new Error(
      `Staged node-addon-require-builtin (${baseVer}) / win32-x64-msvc (${winVer}) is older than ${minVersion}, ` +
      `which rejects Electron 44.4.3 (V8 15.2.124.28-electron.0) under ELECTRON_RUN_AS_NODE=1.`,
    );
  }
  return { baseVersion: baseVer, win32Version: winVer };
}

export function escapePowerShellSingleQuoted(value) {
  return String(value).replace(/'/g, "''");
}

export function buildArchiveSpec({
  appDir,
  zip,
  platform = process.platform,
  systemRoot = process.env.SystemRoot || "C:\\Windows",
  exists = fs.existsSync,
  readdir = fs.readdirSync,
}) {
  if (platform === "darwin") {
    // Do NOT pass --keepParent (avoids Windows Explorer double-nesting / MAX_PATH errors), and strip
    // AppleDouble resource forks / extended attributes so macOS never embeds ._* sidecars in the Windows ZIP.
    return {
      command: "ditto",
      args: ["-c", "-k", "--norsrc", "--noextattr", appDir, zip],
      env: { COPYFILE_DISABLE: "1" },
    };
  }
  const pathApi = platform === "win32" ? path.win32 : path;
  const systemTar = pathApi.join(systemRoot, "System32", "tar.exe");
  if (exists(systemTar)) {
    // Archive top-level contents of appDir directly so extraction never double-nests OpenClaude Desktop-win32-x64/.
    let entries = [];
    try { entries = readdir(appDir); } catch {}
    return {
      command: systemTar,
      args: ["-a", "-c", "-f", zip, "-C", appDir, ...(entries.length > 0 ? entries : ["."])],
      env: {},
    };
  }
  const escapedDir = escapePowerShellSingleQuoted(appDir);
  const escapedZip = escapePowerShellSingleQuoted(zip);
  return {
    command: "powershell.exe",
    args: [
      "-NoProfile",
      "-Command",
      `Compress-Archive -LiteralPath (Get-ChildItem -LiteralPath '${escapedDir}' -Force | ForEach-Object { $_.FullName }) -DestinationPath '${escapedZip}' -Force`,
    ],
    env: {},
  };
}

export async function packageWin() {
  const releases = path.resolve(repo, process.env.OPENCLAUDE_WIN_OUT || "releases");
  const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));

  if (!fs.existsSync(path.join(root, "dist/index.html"))) throw new Error("Run `npm run build` first: dist/ is missing.");
  const assets = checkUiAssets(path.join(root, "dist"), { records: path.join(root, "public") });
  if (!assets.ok) throw new Error(`dist/ was not built with the macOS UI assets, so the app would look different on Windows:
${assets.problems.slice(0, 8).map((line) => `  - ${line}`).join("\n")}${assets.problems.length > 8 ? `\n  … and ${assets.problems.length - 8} more` : ""}
${COPY_HELP} Then run \`npm run build\` again.`);

  const winHostPath = assertWinHostBinary(path.join(root, "native/win-host/build/win-host.exe"));

  step("icon.ico");
  const iconSet = path.join(root, "build/icon.iconset");
  const iconFiles = [[16, "icon_16x16.png"], [32, "icon_32x32.png"], [48, "icon_48x48.png"], [64, "icon_64x64.png"], [128, "icon_128x128.png"], [256, "icon_256x256.png"]];
  if (!iconFiles.every(([, file]) => fs.existsSync(path.join(iconSet, file)))) {
    const electronBin = createRequire(import.meta.url)("electron"); // the electron package exports its binary's path
    const logo = path.join(repo, "docs/images/logo.png");
    const run = spawnSync(electronBin, [path.join(root, "scripts/make-win-icon.cjs"), logo], { cwd: root, stdio: "inherit", env: { ...process.env, ELECTRON_RUN_AS_NODE: "" } });
    if (run.status !== 0) throw new Error("Could not generate build/icon.iconset (run scripts/make-win-icon.cjs with Electron)");
  }
  const icons = iconFiles
    .map(([, file]) => ({ data: fs.readFileSync(path.join(iconSet, file)) }))
    .map(({ data }) => ({ data, width: data.readUInt32BE(16), height: data.readUInt32BE(20) }));
  const header = Buffer.alloc(6); header.writeUInt16LE(0, 0); header.writeUInt16LE(1, 2); header.writeUInt16LE(icons.length, 4);
  let offset = 6 + 16 * icons.length;
  const entries = icons.map(({ data, width, height }) => {
    const entry = Buffer.alloc(16);
    entry.writeUInt8(width >= 256 ? 0 : width, 0); entry.writeUInt8(height >= 256 ? 0 : height, 1);
    entry.writeUInt16LE(1, 4); entry.writeUInt16LE(32, 6); entry.writeUInt32LE(data.length, 8); entry.writeUInt32LE(offset, 12);
    offset += data.length;
    return entry;
  });
  fs.writeFileSync(path.join(root, "build/icon.ico"), Buffer.concat([header, ...entries, ...icons.map(({ data }) => data)]));
  console.log(`build/icon.ico: ${icons.map(({ width }) => width).join(", ")}`);

  step("electron-packager win32/x64");
  // Every src/ module the main process reaches through relative imports must be kept inside the asar, or the
  // packaged app stops in app.whenReady (ERR_MODULE_NOT_FOUND, no window). Walk electron/ and collect them.
  const keepSrcSet = new Set();
  {
    const seen = new Set();
    // Also follow paths used by import(pathToFileURL(path.join(__dirname, ...))).
    const importRe = /["'](\.{1,2}\/[^"'\r\n]+\.[cm]?js)["']/g;
    const visit = (file) => {
      if (seen.has(file) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) return;
      seen.add(file);
      const rel = path.relative(root, file).split(path.sep).join("/");
      if (rel.startsWith("src/")) keepSrcSet.add(rel);
      for (const match of fs.readFileSync(file, "utf8").matchAll(importRe)) visit(path.resolve(path.dirname(file), match[1]));
    };
    const scripts = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => entry.isDirectory()
      ? (entry.name === "node_modules" ? [] : scripts(path.join(dir, entry.name))) : /\.(c|m)?js$/.test(entry.name) ? [path.join(dir, entry.name)] : []);
    for (const file of scripts(path.join(root, "electron"))) visit(file);
  }
  // Packager tests complete filenames, including the extension. Keep parent
  // directories too so nested imports can be reached during the copy.
  const keepSrc = new Set();
  for (const file of keepSrcSet) {
    for (let rel = file; rel !== "src"; rel = path.posix.dirname(rel)) keepSrc.add(rel);
  }
  console.log(`keeping ${keepSrcSet.size} src modules: ${[...keepSrcSet].sort().join(", ")}`);
  const [appDir] = await packager({
    dir: root, name: NAME, executableName: NAME, platform: "win32", arch: "x64", out: releases, overwrite: true, prune: false,
    icon: path.join(root, "build/icon.ico"), appVersion: pkg.version, buildVersion: pkg.version,
    appCopyright: "OpenClaude Desktop contributors",
    win32metadata: { CompanyName: "OpenClaude", ProductName: NAME, FileDescription: NAME, InternalName: NAME, OriginalFilename: `${NAME}.exe` },
    ignore: [
      new RegExp(`^/src/(?!(?:${[...keepSrc].map((rel) => escapeRegExp(rel.slice(4))).join("|")})$)`),
      /^\/(tests|scripts|public|build|vite\.config\.js|index\.html|composer-fixture\.html|package-lock\.json)(\/|$)/,
      /^\/node_modules\/(?!node-pty(\/|$))/,
      /^\/node_modules\/node-pty\/(?!(package\.json|LICENSE|lib|prebuilds)(\/|$))/,
      /^\/node_modules\/node-pty\/prebuilds\/(?!win32-x64(\/|$))/,
      /^\/node_modules\/node-pty\/lib\/.*\.(test\.js|map)$/,
      /^\/native(\/|$)/,
    ],
    // ConPTY needs conpty.node, conpty.dll and OpenConsole.exe as real files.
    asar: { unpackDir: "node_modules/node-pty/prebuilds" },
    // The Rust Windows backend (native/win-host) runs as a child process, so it ships beside app.asar as a resource.
    extraResource: [winHostPath],
  });
  console.log(appDir);

  step("claude-ext (Chrome Bridge extension)");
  const stagedExt = stageClaudeExt(repo, appDir);
  console.log(`staged ${stagedExt}`);

  step("harness (DeepSeek core) for win32-x64");
  const harness = path.join(repo, "harness");
  verifyWindowsVendorTarballs(harness);
  const winInstall = fs.mkdtempSync(path.join(releases, "harness-win32-"));
  try {
    for (const entry of ["bin", "packages", "profile", "vendor-packages", "patches"]) {
      const src = path.join(harness, entry);
      if (!fs.existsSync(src)) continue;
      fs.cpSync(src, path.join(winInstall, entry), {
        recursive: true,
        filter: (p) => harnessCopyFilter(p, { rootDir: src }),
      });
    }
    // The Windows dependency pair (package.windows.json): package.json / package-lock.json are the macOS build's.
    writeWindowsManifests(winInstall);
    // Legacy peer resolution omits cordis-plugin-group and breaks startup before initialize.
    execFileSync(process.platform === "win32" ? "npm.cmd" : "npm",
      ["ci", "--os=win32", "--cpu=x64", "--ignore-scripts", "--no-audit", "--no-fund"],
      { cwd: winInstall, stdio: "inherit", shell: process.platform === "win32" });
    const target = path.join(appDir, "resources/harness");
    fs.rmSync(target, { recursive: true, force: true });
    for (const entry of ["package.json", "bin", "packages", "profile", "node_modules"]) {
      const src = path.join(winInstall, entry);
      fs.cpSync(src, path.join(target, entry), {
        recursive: true,
        dereference: true,
        filter: (p) => harnessCopyFilter(p, { rootDir: src }),
      });
    }
    const stagedNodeModules = path.join(target, "node_modules");
    const narb = verifyStagedNodeAddonRequireBuiltin(stagedNodeModules);
    console.log(`verified node-addon-require-builtin ${narb.baseVersion} (win32-x64-msvc ${narb.win32Version})`);
    const pruned = pruneHarnessNodeModules(stagedNodeModules);
    console.log(`pruned ${pruned.removedFiles} files and ${pruned.removedDirs} dirs from resources/harness/node_modules`);
    const patched = await applyStagedHarnessPatches(stagedNodeModules, harness);
    if (patched.applied) {
      const count = Array.isArray(patched.result?.patched) ? patched.result.patched.length : 0;
      console.log(`applied ${count} Windows harness patch(es) via ${patched.modulePath}`);
    }
  } finally {
    fs.rmSync(winInstall, { recursive: true, force: true });
  }

  const zip = path.join(releases, `OpenClaude-Desktop-${pkg.version}-win32-x64.zip`);
  fs.rmSync(zip, { force: true });
  try {
    const archive = buildArchiveSpec({ appDir, zip });
    execFileSync(archive.command, archive.args, {
      stdio: "inherit",
      env: { ...process.env, ...archive.env },
    });
    console.log(`${zip} (${(fs.statSync(zip).size / 1048576).toFixed(1)} MB)`);
  } catch (err) {
    console.warn("WARNING: zip step failed (" + err.message + "). The unpacked folder is ready: " + appDir);
  }
  console.log("DONE:", appDir);
  return { appDir, zip };
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  await packageWin();
}
