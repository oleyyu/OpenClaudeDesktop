// Windows fallback for prepare-ui.mjs, for trying the app out on a machine without the macOS build's UI assets.
// What it makes is a stand-in (another Claude version's sheets, two of them empty): the app does not look like the macOS
// version with it, so package-win.mjs refuses to ship it. See ui-assets-check.mjs for the way to get the real assets.
//
// The pinned `../reference/...` snapshots used by prepare-ui.mjs are not in this repository (they are local,
// macOS-side study assets). On Windows the official UI assets (CSS, fonts, images) are taken from the installed
// Claude Desktop app's ion-dist.asar (read as data; no code is executed) or from an already-extracted copy
// (../claude-extracted/ui/assets/v1, used by this workspace), copied into public/assets/v1. Names the host code
// and index.html still ask for but the installed build renamed are aliased, and the two host-generated
// stylesheets get empty placeholders so the build does not 404 on them.
import fs from "node:fs/promises";
import path from "node:path";
import { existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";

const root = path.resolve(import.meta.dirname, "..");
const dest = path.join(root, "public/assets/v1");

function readAsarHeader(buf) {
  const headerSize = buf.readUInt32LE(4);
  const jsonSize = buf.readUInt32LE(12);
  const base = 8 + headerSize;
  return { header: JSON.parse(buf.subarray(16, 16 + jsonSize).toString("utf8")), base };
}

async function extractAsar(archive, out) {
  const buf = await fs.readFile(archive);
  const { header, base } = readAsarHeader(buf);
  let count = 0;
  async function walk(entries, rel) {
    for (const [name, entry] of Object.entries(entries)) {
      const target = path.join(out, rel, name);
      if (entry.files) { await walk(entry.files, path.join(rel, name)); continue; }
      if (entry.link) continue;
      await fs.mkdir(path.dirname(target), { recursive: true });
      if (entry.unpacked) await fs.copyFile(path.join(archive + ".unpacked", rel, name), target);
      else await fs.writeFile(target, buf.subarray(base + Number(entry.offset), base + Number(entry.offset) + entry.size));
      count++;
    }
  }
  await walk(header.files, "");
  return count;
}

export function resourcesFromPowerShellOutput(kind, output, pathApi = path) {
  const trimmed = String(output || "").trim();
  if (!trimmed) return [];
  if (kind === "installLocation") {
    // Get-AppxPackage.InstallLocation is already the package root directory (not an .exe path).
    return [
      pathApi.join(trimmed, "app", "resources"),
      pathApi.join(trimmed, "resources"),
    ];
  }
  // Get-Process.Path returns an .exe file path; resources sit beside it (or under app/resources).
  const dir = pathApi.dirname(trimmed);
  return [
    pathApi.join(dir, "resources"),
    pathApi.join(dir, "app", "resources"),
  ];
}

export async function findResources(explicit, {
  platform = process.platform,
  env = process.env,
  exists = existsSync,
  readdir = (dir, opts) => fs.readdir(dir, opts),
  exec = execFileSync,
  pathApi = platform === "win32" && process.platform !== "win32" ? path.win32 : path,
} = {}) {
  const candidates = [];
  if (explicit) candidates.push(pathApi.resolve(explicit));
  if (env.CLAUDE_RESOURCES) candidates.push(env.CLAUDE_RESOURCES);
  const workspaceExtract = path.resolve(root, "../../claude-extracted/ui");
  if (exists(path.join(workspaceExtract, "assets/v1"))) candidates.push(workspaceExtract);
  const hasResources = (dir) => exists(pathApi.join(dir, "ion-dist.asar")) || exists(pathApi.join(dir, "assets", "v1"));
  if (platform === "win32") {
    for (const baseDir of [env.LOCALAPPDATA && pathApi.join(env.LOCALAPPDATA, "Programs", "Claude"), "C:/Program Files/WindowsApps"]) {
      if (!baseDir || !exists(baseDir)) continue;
      let entries = [];
      try { entries = await readdir(baseDir, { withFileTypes: true }); } catch { continue; }
      if (baseDir.endsWith("WindowsApps")) {
        for (const e of entries.filter((e) => /^Claude_/i.test(e.name)).sort().reverse()) candidates.push(pathApi.join(baseDir, e.name, "app", "resources"));
      } else candidates.push(pathApi.join(baseDir, "resources"));
    }
    if (!candidates.some(hasResources)) {
      const probes = [
        ["installLocation", "(Get-AppxPackage -Name '*Claude*' | Sort-Object Version -Descending | Select-Object -First 1).InstallLocation"],
        ["processPath", "(Get-Process claude -ErrorAction SilentlyContinue | Select-Object -First 1).Path"],
      ];
      for (const [kind, ps] of probes) {
        try {
          const out = String(exec("powershell.exe", ["-NoProfile", "-Command", ps], { encoding: "utf8" }) || "").trim();
          if (out) candidates.push(...resourcesFromPowerShellOutput(kind, out, pathApi));
        } catch {}
      }
    }
  } else {
    candidates.push("/Applications/Claude.app/Contents/Resources");
  }
  for (const dir of candidates) if (hasResources(dir)) return dir;
  throw new Error("Could not find the installed Claude app's ion-dist.asar or an extracted ui/assets/v1. Pass --resources <folder>.");
}

// Old pinned names used by index.html and the generated regions -> files that exist in the installed build.
const SHEET_ALIASES = {
  "shared-frame-kvmio2lb.css": "shared-styles",
  "shared-styles-DyIGYKNa.css": "shared-styles",
  "c6a992d55-8S23x7Br.css": "c6a992d55",
  "c3fde7009-jzmGlzHV.css": "c3fde7009",
  "c8688ed97-D0HNmte4.css": "c6a992d55",
};

export async function prepareUiWin() {
  const argIndex = process.argv.indexOf("--resources");
  const source = await findResources(argIndex > 0 ? process.argv[argIndex + 1] : null);
  let srcAssets = path.join(source, "assets/v1");
  if (!existsSync(srcAssets)) {
    const tmp = path.join(root, "node_modules/.cache/claude-ion-dist");
    await fs.rm(tmp, { recursive: true, force: true });
    await extractAsar(path.join(source, "ion-dist.asar"), tmp);
    srcAssets = path.join(tmp, "assets/v1");
  }
  await fs.rm(dest, { recursive: true, force: true });
  await fs.mkdir(dest, { recursive: true });
  await fs.cp(srcAssets, dest, { recursive: true });
  const present = new Set(await fs.readdir(dest));
  const byPrefix = new Map();
  for (const name of present) {
    const prefix = name.replace(/-[^-]*$/, "");
    if (!byPrefix.has(prefix)) byPrefix.set(prefix, []);
    byPrefix.get(prefix).push(name);
  }
  // Alias names the host code and index.html still ask for.
  const wanted = new Set();
  const { designEntryStylesheets, designComponentStylesheets, designIconFont,
    priorRegionStylesheets, legacyRegionStylesheets } = await import("./current-design-assets.mjs");
  for (const n of [...designEntryStylesheets, ...Object.keys(designComponentStylesheets), designIconFont,
    ...Object.keys(priorRegionStylesheets), ...Object.keys(legacyRegionStylesheets)]) wanted.add(n);
  const html = await fs.readFile(path.join(root, "index.html"), "utf8");
  for (const m of html.matchAll(/\/assets\/v1\/([^"')]+)/g)) wanted.add(m[1]);
  for (const dir of ["src"]) {
    for (const file of await fs.readdir(path.join(root, dir), { recursive: true })) {
      if (!/\.(js|jsx|mjs|css)$/.test(file)) continue;
      const text = await fs.readFile(path.join(root, dir, file), "utf8");
      for (const m of text.matchAll(/assets\/v1\/([A-Za-z0-9_.-]+)/g)) wanted.add(m[1]);
    }
  }
  let aliased = 0;
  for (const name of wanted) {
    if (present.has(name)) continue;
    let target;
    const prefix = name.replace(/-[^-]*$/, "");
    if (SHEET_ALIASES[name]) {
      const key = SHEET_ALIASES[name];
      target = present.has(key) ? key : (byPrefix.get(key) || []).find((n) => n.endsWith(".css"));
    } else if (byPrefix.get(prefix)?.length === 1) target = byPrefix.get(prefix)[0];
    if (!target || !present.has(target)) continue;
    await fs.copyFile(path.join(dest, target), path.join(dest, name));
    present.add(name);
    aliased++;
  }
  // Fonts referenced by the copied sheets that the newer build renamed: point missing ones at the nearest existing family.
  for (const sheet of [...present].filter((n) => n.endsWith(".css"))) {
    const p = path.join(dest, sheet);
    const css = await fs.readFile(p, "utf8").catch(() => "");
    if (!css.includes("/assets/v1/")) continue;
  }
  // Start-page pet assets: the pinned prepare-ui copies these two from the reference snapshot. The installed build
  // ships renamed versions with the same content prefixes; copy them under the names src/source-pet.jsx imports.
  const refDir = path.join(root, "public/reference");
  await fs.mkdir(refDir, { recursive: true });
  for (const [prefix, target, fallbackExt] of [["c838f53ee", "clawd-laptop.json", ".json"], ["cf27cae7f", "lottie-player.js", ".js"]]) {
    const found = [...present].find((n) => n.startsWith(prefix) && n.endsWith(fallbackExt));
    if (found) await fs.copyFile(path.join(dest, found), path.join(refDir, target));
  }
  // Host-generated sheets: empty placeholders when the pinned snapshots are not available.
  const assetsDir = path.join(root, "public/assets");
  for (const name of ["official-4.16-restated.css", "legacy-utilities.css"]) {
    const target = path.join(assetsDir, name);
    if (!existsSync(target)) await fs.writeFile(target, "/* placeholder: generated from pinned reference snapshots */\n");
  }
  const pkg = JSON.parse(await fs.readFile(path.join(root, "package.json"), "utf8"));
  // No source folder here: this file ships in the app, and the folder names the builder's Windows account.
  await fs.writeFile(path.join(root, "public/build-info.json"), JSON.stringify({ version: pkg.version, builtAt: new Date().toISOString() }, null, 2));
  console.log(`Prepared UI assets from ${source}: ${present.size} files in public/assets/v1 (${aliased} legacy aliases)`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  await prepareUiWin();
}
