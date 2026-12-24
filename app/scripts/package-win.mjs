// Windows x64 build of OpenClaude Desktop: `npm run package:win`, on macOS or on Windows itself.
// It ships the macOS build's UI assets or nothing (ui-assets-check.mjs), so both versions look the same.
//
// 1. build/icon.iconset PNGs from docs/images/logo.png via Electron nativeImage, then build/icon.ico;
// 2. electron-packager for win32/x64 with node-pty's win32-x64 ConPTY prebuilds unpacked beside app.asar;
//    only the src/ modules the main process imports through relative imports are kept inside the asar;
// 3. install the locked Harness runtime including required peers for a portable, self-contained build
// 4. releases/OpenClaude-Desktop-<version>-win32-x64.zip (portable: unzip, run OpenClaude Desktop.exe).
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { execFileSync, spawnSync } from "node:child_process";
import { packager } from "@electron/packager";
import { checkUiAssets, COPY_HELP } from "./ui-assets-check.mjs";
import { writeWindowsManifests } from "../../harness/scripts/install-windows.mjs";

const root = path.resolve(import.meta.dirname, "..");
const repo = path.resolve(root, "..");
const releases = path.resolve(repo, process.env.OPENCLAUDE_WIN_OUT || "releases");
const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const NAME = "OpenClaude Desktop";
const step = (text) => console.log(`\n== ${text}`);

if (!fs.existsSync(path.join(root, "dist/index.html"))) throw new Error("Run `npm run build` first: dist/ is missing.");
const assets = checkUiAssets(path.join(root, "dist"), { records: path.join(root, "public") });
if (!assets.ok) throw new Error(`dist/ was not built with the macOS UI assets, so the app would look different on Windows:
${assets.problems.slice(0, 8).map((line) => `  - ${line}`).join("\n")}${assets.problems.length > 8 ? `\n  … and ${assets.problems.length - 8} more` : ""}
${COPY_HELP} Then run \`npm run build\` again.`);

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
  .map(([size, file]) => ({ data: fs.readFileSync(path.join(iconSet, file)) }))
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
    new RegExp(`^/src/(?!(?:${[...keepSrc].map(rel => RegExp.escape(rel.slice(4))).join("|")})$)`),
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
  extraResource: fs.existsSync(path.join(root, "native/win-host/build/win-host.exe")) ? [path.join(root, "native/win-host/build/win-host.exe")] : [],
});
console.log(appDir);

step("harness (DeepSeek core) for win32-x64");
const harness = path.join(repo, "harness");
const winInstall = fs.mkdtempSync(path.join(releases, "harness-win32-"));
try {
  for (const entry of ["bin", "packages", "profile", "vendor-packages", "patches"])
    fs.cpSync(path.join(harness, entry), path.join(winInstall, entry), { recursive: true });
  // The Windows dependency pair (package.windows.json): package.json / package-lock.json are the macOS build's.
  writeWindowsManifests(winInstall);
  // Legacy peer resolution omits cordis-plugin-group and breaks startup before initialize.
  execFileSync(process.platform === "win32" ? "npm.cmd" : "npm",
    ["ci", "--os=win32", "--cpu=x64", "--ignore-scripts", "--no-audit", "--no-fund"],
    { cwd: winInstall, stdio: "inherit", shell: process.platform === "win32" });
  const target = path.join(appDir, "resources/harness");
  for (const entry of ["package.json", "bin", "packages", "profile", "node_modules"])
    fs.cpSync(path.join(winInstall, entry), path.join(target, entry), { recursive: true, dereference: true });
} finally {
  fs.rmSync(winInstall, { recursive: true, force: true });
}
const zip = path.join(releases, `OpenClaude-Desktop-${pkg.version}-win32-x64.zip`);
fs.rmSync(zip, { force: true });
try {
  // Windows' own bsdtar (System32) makes a zip from a folder; Git Bash's tar cannot read C: paths in a native argv.
  const systemTar = path.join(process.env.SystemRoot || "C:\\Windows", "System32", "tar.exe");
  if (process.platform === "darwin") execFileSync("ditto", ["-c", "-k", "--keepParent", appDir, zip], { stdio: "inherit" });
  else if (fs.existsSync(systemTar)) execFileSync(systemTar, ["-a", "-c", "-f", zip, "-C", releases, path.basename(appDir)], { stdio: "inherit" });
  else execFileSync("powershell.exe", ["-NoProfile", "-Command", `Compress-Archive -Path '${appDir}' -DestinationPath '${zip}' -Force`], { stdio: "inherit" });
  console.log(`${zip} (${(fs.statSync(zip).size / 1048576).toFixed(1)} MB)`);
} catch (err) {
  console.warn("WARNING: zip step failed (" + err.message + "). The unpacked folder is ready: " + appDir);
}
console.log("DONE:", appDir);
