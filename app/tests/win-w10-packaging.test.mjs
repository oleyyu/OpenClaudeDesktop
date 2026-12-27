import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import {
  assertWinHostBinary,
  buildArchiveSpec,
  claudeExtCopyFilter,
  escapePowerShellSingleQuoted,
  escapeRegExp,
  harnessCopyFilter,
  isPeBinary,
  pruneHarnessNodeModules,
  stageClaudeExt,
  verifyStagedNodeAddonRequireBuiltin,
} from "../scripts/package-win.mjs";
import {
  findResources,
  resourcesFromPowerShellOutput,
} from "../scripts/prepare-ui-win.mjs";
import {
  applyStagedHarnessPatches,
  verifyWindowsVendorTarballs,
} from "../../harness/scripts/install-windows.mjs";

const appDir = path.resolve(import.meta.dirname, "..");
const repoDir = path.resolve(appDir, "..");
const harnessDir = path.join(repoDir, "harness");

function withTempDir(fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "openclaude-w10-test-"));
  try {
    return fn(dir);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

async function withTempDirAsync(fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "openclaude-w10-test-"));
  try {
    return await fn(dir);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

test("harness/package.windows.json matches harness/package.json vendor tarballs and pins node-addon-require-builtin@0.1.10 (R2:01, R1:D1-10, R2:07, R2:15)", () => {
  const macPkg = JSON.parse(fs.readFileSync(path.join(harnessDir, "package.json"), "utf8"));
  const winPkg = JSON.parse(fs.readFileSync(path.join(harnessDir, "package.windows.json"), "utf8"));

  assert.deepEqual(winPkg.dependencies, macPkg.dependencies);
  assert.equal(winPkg.dependencies["chrome-devtools-mcp"], "file:vendor-packages/chrome-devtools-mcp-1.13.0.tgz");
  assert.equal(winPkg.overrides["node-addon-require-builtin"], "0.1.10");

  // Every vendored tarball referenced in package.windows.json exists on disk.
  assert.equal(verifyWindowsVendorTarballs(harnessDir), true);

  // Key fixed tarballs contain the expected runtime fixes (subagent aliases + SSE/malformed-JSON recovery).
  const readTarEntry = (pkgName, entry) => {
    const rel = winPkg.dependencies[pkgName].slice("file:".length);
    return execFileSync("tar", ["-xOzf", path.join(harnessDir, rel), entry], { encoding: "utf8", maxBuffer: 10e6 });
  };
  assert.match(readTarEntry("@deepseek-ai/dsh-subagent-spawn-in-process", "package/lib/index.js"), /claudeModelSelection/);
  assert.match(readTarEntry("@deepseek-ai/dsh-llm-deepseek", "package/lib/index.js"), /INVALID_STREAM_TOOL_JSON/);
  assert.match(readTarEntry("@deepseek-ai/dsh-agent-loop", "package/lib/index.js"), /INVALID_STREAM_TOOL_JSON/);
});

test("harness/package-lock.windows.json is valid, leaks no local paths, locks narb@0.1.10 win32-x64-msvc, and resolves all vendor tarballs", () => {
  const raw = fs.readFileSync(path.join(harnessDir, "package-lock.windows.json"), "utf8");
  assert.equal(raw.includes("/tmp/"), false, "lockfile must not contain /tmp paths");
  assert.equal(raw.includes("/Users/"), false, "lockfile must not contain /Users paths");

  const lock = JSON.parse(raw);
  const winPkg = JSON.parse(fs.readFileSync(path.join(harnessDir, "package.windows.json"), "utf8"));

  assert.equal(lock.lockfileVersion, 3);
  assert.equal(lock.packages["node_modules/node-addon-require-builtin"]?.version, "0.1.10");
  assert.equal(lock.packages["node_modules/node-addon-require-builtin-win32-x64-msvc"]?.version, "0.1.10");
  assert.equal(lock.packages["node_modules/node-addon-native-custom-loader"]?.version, "0.1.10");
  assert.ok(lock.packages["node_modules/@deepseek-ai/cordis-plugin-group"]?.version, "must retain cordis-plugin-group");
  assert.ok(lock.packages["node_modules/@koromix/koffi-win32-x64"]?.version, "must retain koffi-win32-x64");
  assert.equal(lock.packages["node_modules/@code-desktop/dsh-code-desktop-app"]?.resolved, "packages/code-desktop-app");
  assert.equal(lock.packages["node_modules/@code-desktop/dsh-codex-app-server"]?.resolved, "packages/codex-app-server");

  for (const [name, spec] of Object.entries(winPkg.dependencies)) {
    assert.equal(lock.packages[""].dependencies[name], spec, `root lock dep mismatch for ${name}`);
    if (spec.startsWith("file:vendor-packages/")) {
      const entry = lock.packages[`node_modules/${name}`];
      assert.ok(entry, `missing lock entry for node_modules/${name}`);
      assert.equal(entry.resolved, spec, `resolved tarball mismatch for ${name}`);
    }
  }
});

test("verifyWindowsVendorTarballs fails loudly when a referenced tarball is missing", () => {
  withTempDir((tmp) => {
    fs.writeFileSync(
      path.join(tmp, "package.windows.json"),
      JSON.stringify({ dependencies: { "@deepseek-ai/fake": "file:vendor-packages/missing.tgz" } }),
    );
    assert.throws(() => verifyWindowsVendorTarballs(tmp), /Missing 1 vendored harness package/);
  });
});

test("applyStagedHarnessPatches invokes patchStagedHarnessNodeModules when present and no-ops safely when absent", async () => {
  await withTempDirAsync(async (tmp) => {
    const nm = path.join(tmp, "node_modules");
    fs.mkdirSync(nm, { recursive: true });

    const absent = await applyStagedHarnessPatches(nm, tmp);
    assert.equal(absent.applied, false);

    const patchFile = path.join(tmp, "scripts", "win-dsh-patches.mjs");
    fs.mkdirSync(path.dirname(patchFile), { recursive: true });
    fs.writeFileSync(
      patchFile,
      `export function patchStagedHarnessNodeModules(dir) { return { patchedDir: dir }; }\n`,
    );

    const applied = await applyStagedHarnessPatches(nm, tmp);
    assert.equal(applied.applied, true);
    assert.equal(applied.modulePath, patchFile);
    assert.deepEqual(applied.result, { patchedDir: nm });

    // Symlinked node_modules must never be mutated in place.
    const linked = path.join(tmp, "linked_node_modules");
    fs.symlinkSync(nm, linked);
    const skipped = await applyStagedHarnessPatches(linked, tmp);
    assert.equal(skipped.applied, false);
    assert.equal(skipped.skippedSymlink, true);

    // Real repo win-dsh-patches.js is discovered cleanly on a staged temp directory.
    const emptyStaged = path.join(tmp, "empty_staged_nm");
    fs.mkdirSync(emptyStaged, { recursive: true });
    const realHook = await applyStagedHarnessPatches(emptyStaged, harnessDir);
    assert.equal(realHook.applied, true);
    assert.equal(realHook.modulePath, path.join(harnessDir, "packages", "codex-app-server", "src", "win-dsh-patches.js"));
    assert.deepEqual(realHook.result.errors, []);
  });
});

test("package-win.mjs uses Node 22-safe escapeRegExp instead of Node 24-only RegExp.escape (R1:D1-08)", () => {
  const source = fs.readFileSync(path.join(appDir, "scripts/package-win.mjs"), "utf8");
  assert.equal(/\bRegExp\.escape\s*\(/.test(source), false, "package-win.mjs must not call RegExp.escape");

  const sample = "dir/file+name[1](test).mjs$^*?\\|{}";
  const escaped = escapeRegExp(sample);
  const re = new RegExp(`^${escaped}$`);
  assert.equal(re.test(sample), true);
  assert.equal(re.test("dir/fileXname1testAmjs"), false);
});

test("isPeBinary and assertWinHostBinary reject missing or non-PE win-host.exe and accept MZ PE binaries (R1:D1-08, R1:D2-05)", () => {
  withTempDir((tmp) => {
    const missing = path.join(tmp, "missing-win-host.exe");
    assert.equal(isPeBinary(missing), false);
    assert.throws(() => assertWinHostBinary(missing), /Missing Windows native host binary/);

    const macho = path.join(tmp, "macho-win-host.exe");
    fs.writeFileSync(macho, Buffer.from([0xcf, 0xfa, 0xed, 0xfe, 0x00, 0x00]));
    assert.equal(isPeBinary(macho), false);
    assert.throws(() => assertWinHostBinary(macho), /Windows PE magic bytes \(MZ\)/);

    const pe = path.join(tmp, "win-host.exe");
    fs.writeFileSync(pe, Buffer.from([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00]));
    assert.equal(isPeBinary(pe), true);
    assert.equal(assertWinHostBinary(pe), pe);
  });
});

test("stageClaudeExt copies claude-ext into resources/claude-ext while skipping junk files (R1:D1-09, R1:D8-05)", () => {
  withTempDir((tmp) => {
    const fakeRepo = path.join(tmp, "repo");
    const fakeApp = path.join(tmp, "app");
    fs.mkdirSync(path.join(fakeRepo, "claude-ext", "i18n"), { recursive: true });
    fs.mkdirSync(path.join(fakeRepo, "claude-ext", "node_modules", "junk"), { recursive: true });
    fs.writeFileSync(path.join(fakeRepo, "claude-ext", "manifest.json"), '{"name":"Claude"}');
    fs.writeFileSync(path.join(fakeRepo, "claude-ext", "i18n", "en.json"), "{}");
    fs.writeFileSync(path.join(fakeRepo, "claude-ext", ".DS_Store"), "junk");
    fs.writeFileSync(path.join(fakeRepo, "claude-ext", "._manifest.json"), "appledouble");
    fs.writeFileSync(path.join(fakeRepo, "claude-ext", "node_modules", "junk", "index.js"), "");

    assert.equal(claudeExtCopyFilter("/a/b/.DS_Store"), false);
    assert.equal(claudeExtCopyFilter("/a/b/._foo"), false);
    assert.equal(claudeExtCopyFilter("/a/b/node_modules"), false);
    assert.equal(claudeExtCopyFilter("/a/b/manifest.json"), true);

    const staged = stageClaudeExt(fakeRepo, fakeApp);
    assert.equal(staged, path.join(fakeApp, "resources", "claude-ext"));
    assert.equal(fs.existsSync(path.join(staged, "manifest.json")), true);
    assert.equal(fs.existsSync(path.join(staged, "i18n", "en.json")), true);
    assert.equal(fs.existsSync(path.join(staged, ".DS_Store")), false);
    assert.equal(fs.existsSync(path.join(staged, "._manifest.json")), false);
    assert.equal(fs.existsSync(path.join(staged, "node_modules")), false);

    // Real repo claude-ext also stages cleanly.
    const realStageApp = path.join(tmp, "real-app");
    const realStaged = stageClaudeExt(repoDir, realStageApp);
    assert.equal(fs.existsSync(path.join(realStaged, "manifest.json")), true);
  });
});

test("harnessCopyFilter skips .dsh-* circular symlinks and dot temp dirs while keeping .bin and packages (R1:D1-11)", () => {
  withTempDir((tmp) => {
    const src = path.join(tmp, "node_modules");
    const dst = path.join(tmp, "out");
    fs.mkdirSync(path.join(src, ".bin"), { recursive: true });
    fs.mkdirSync(path.join(src, "@deepseek-ai", "pkg"), { recursive: true });
    fs.mkdirSync(path.join(src, "@deepseek-ai", ".cordis-temp123"), { recursive: true });
    fs.writeFileSync(path.join(src, ".bin", "pnpm"), "#!/bin/sh\n");
    fs.writeFileSync(path.join(src, "@deepseek-ai", "pkg", "index.js"), "export default 1;\n");
    fs.writeFileSync(path.join(src, "@deepseek-ai", "pkg", "._en.json"), "appledouble");
    fs.writeFileSync(path.join(src, "@deepseek-ai", ".cordis-temp123", "stale.js"), "");
    // Create a circular .dsh-* symlink pointing back to node_modules root.
    fs.symlinkSync(src, path.join(src, "@deepseek-ai", ".dsh-loop"));

    fs.cpSync(src, dst, {
      recursive: true,
      dereference: true,
      filter: (p) => harnessCopyFilter(p, { rootDir: src }),
    });

    assert.equal(fs.existsSync(path.join(dst, ".bin", "pnpm")), true);
    assert.equal(fs.existsSync(path.join(dst, "@deepseek-ai", "pkg", "index.js")), true);
    assert.equal(fs.existsSync(path.join(dst, "@deepseek-ai", "pkg", "._en.json")), false);
    assert.equal(fs.existsSync(path.join(dst, "@deepseek-ai", ".dsh-loop")), false);
    assert.equal(fs.existsSync(path.join(dst, "@deepseek-ai", ".cordis-temp123")), false);
  });
});

test("pruneHarnessNodeModules strips maps, declarations, docs, test dirs, and AppleDouble files while keeping runtime code (R1:D1-11, R2:21)", () => {
  withTempDir((tmp) => {
    const nm = path.join(tmp, "node_modules");
    const pkg = path.join(nm, "sample-pkg");
    for (const sub of ["dist", "locale", "test", "tests", "__tests__", ".github"]) {
      fs.mkdirSync(path.join(pkg, sub), { recursive: true });
    }
    const keepFiles = [
      "package.json",
      "dist/index.js",
      "dist/index.mjs",
      "dist/index.cjs",
      "dist/readme-helper.js",
      "locale/en.json",
    ];
    const stripFiles = [
      "dist/index.js.map",
      "dist/index.d.ts",
      "dist/index.d.mts",
      "dist/index.d.cts",
      "dist/tsconfig.tsbuildinfo",
      "README.md",
      "README_ZH.md",
      "CHANGELOG.md",
      "locale/._en.json",
      ".DS_Store",
      "test/a.test.js",
      "tests/b.test.js",
      "__tests__/c.test.js",
      ".github/ci.yml",
    ];
    for (const f of [...keepFiles, ...stripFiles]) fs.writeFileSync(path.join(pkg, f), "x");

    const stats = pruneHarnessNodeModules(nm);
    assert.equal(stats.removedDirs, 4);
    assert.equal(stats.removedFiles, 10);

    for (const f of keepFiles) assert.equal(fs.existsSync(path.join(pkg, f)), true, `must keep ${f}`);
    for (const f of stripFiles) assert.equal(fs.existsSync(path.join(pkg, f)), false, `must strip ${f}`);
  });
});

test("verifyStagedNodeAddonRequireBuiltin enforces >= 0.1.10 and win32-x64-msvc presence (R2:01)", () => {
  withTempDir((tmp) => {
    const nm = path.join(tmp, "node_modules");
    fs.mkdirSync(path.join(nm, "node-addon-require-builtin"), { recursive: true });
    fs.mkdirSync(path.join(nm, "node-addon-require-builtin-win32-x64-msvc"), { recursive: true });

    fs.writeFileSync(path.join(nm, "node-addon-require-builtin", "package.json"), JSON.stringify({ version: "0.1.7" }));
    fs.writeFileSync(path.join(nm, "node-addon-require-builtin-win32-x64-msvc", "package.json"), JSON.stringify({ version: "0.1.7" }));
    assert.throws(() => verifyStagedNodeAddonRequireBuiltin(nm), /older than 0\.1\.10/);

    fs.writeFileSync(path.join(nm, "node-addon-require-builtin", "package.json"), JSON.stringify({ version: "0.1.10" }));
    fs.writeFileSync(path.join(nm, "node-addon-require-builtin-win32-x64-msvc", "package.json"), JSON.stringify({ version: "0.1.10" }));
    assert.deepEqual(verifyStagedNodeAddonRequireBuiltin(nm), { baseVersion: "0.1.10", win32Version: "0.1.10" });
  });
});

test("buildArchiveSpec avoids double-nesting, strips macOS AppleDouble via ditto --norsrc --noextattr, and escapes PowerShell apostrophes (R1:D1-11, R2:21)", () => {
  // macOS ditto
  const macSpec = buildArchiveSpec({
    appDir: "/tmp/releases/OpenClaude Desktop-win32-x64",
    zip: "/tmp/releases/OpenClaude-Desktop-0.3.1-win32-x64.zip",
    platform: "darwin",
  });
  assert.equal(macSpec.command, "ditto");
  assert.equal(macSpec.args.includes("--keepParent"), false, "ditto must not double-nest with --keepParent");
  assert.equal(macSpec.args.includes("--norsrc"), true);
  assert.equal(macSpec.args.includes("--noextattr"), true);
  assert.equal(macSpec.env.COPYFILE_DISABLE, "1");

  // Windows System32 tar.exe
  const winTarSpec = buildArchiveSpec({
    appDir: "C:\\releases\\OpenClaude Desktop-win32-x64",
    zip: "C:\\releases\\OpenClaude-Desktop-0.3.1-win32-x64.zip",
    platform: "win32",
    systemRoot: "C:\\Windows",
    exists: (p) => p === "C:\\Windows\\System32\\tar.exe",
    readdir: () => ["OpenClaude Desktop.exe", "resources"],
  });
  assert.equal(winTarSpec.command, "C:\\Windows\\System32\\tar.exe");
  assert.deepEqual(winTarSpec.args, [
    "-a", "-c", "-f", "C:\\releases\\OpenClaude-Desktop-0.3.1-win32-x64.zip",
    "-C", "C:\\releases\\OpenClaude Desktop-win32-x64",
    "OpenClaude Desktop.exe", "resources",
  ]);

  // Windows PowerShell Compress-Archive fallback with apostrophes in paths
  assert.equal(escapePowerShellSingleQuoted("C:\\Users\\O'Brien\\app"), "C:\\Users\\O''Brien\\app");
  const winPsSpec = buildArchiveSpec({
    appDir: "C:\\Users\\O'Brien\\releases\\OpenClaude Desktop-win32-x64",
    zip: "C:\\Users\\O'Brien\\releases\\OpenClaude-Desktop-0.3.1-win32-x64.zip",
    platform: "win32",
    exists: () => false,
  });
  assert.equal(winPsSpec.command, "powershell.exe");
  const psCmd = winPsSpec.args[2];
  assert.match(psCmd, /Get-ChildItem -LiteralPath 'C:\\Users\\O''Brien\\releases\\OpenClaude Desktop-win32-x64'/);
  assert.match(psCmd, /-DestinationPath 'C:\\Users\\O''Brien\\releases\\OpenClaude-Desktop-0\.3\.1-win32-x64\.zip'/);

  // Empirical ditto smoke check on macOS: zero AppleDouble ._* entries and zero double-nesting.
  if (process.platform === "darwin") {
    withTempDir((tmp) => {
      const staged = path.join(tmp, "OpenClaude Desktop-win32-x64");
      const zip = path.join(tmp, "OpenClaude-Desktop-0.3.1-win32-x64.zip");
      fs.mkdirSync(path.join(staged, "resources", "locale"), { recursive: true });
      fs.writeFileSync(path.join(staged, "OpenClaude Desktop.exe"), "MZ");
      fs.writeFileSync(path.join(staged, "resources", "locale", "en.json"), "{}");
      const spec = buildArchiveSpec({ appDir: staged, zip, platform: "darwin" });
      execFileSync(spec.command, spec.args, { env: { ...process.env, ...spec.env } });
      const listing = execFileSync("unzip", ["-Z1", zip], { encoding: "utf8" }).trim().split("\n");
      assert.equal(listing.some((entry) => entry.includes("._")), false, "ZIP must contain zero AppleDouble ._* entries");
      assert.equal(listing.some((entry) => entry.startsWith("OpenClaude Desktop-win32-x64/")), false, "ZIP must not double-nest outer folder");
      assert.equal(listing.includes("OpenClaude Desktop.exe"), true);
      assert.equal(listing.includes("resources/locale/en.json"), true);
    });
  }
});

test("prepare-ui-win.mjs preserves Get-AppxPackage InstallLocation package folder and only strips dirname for Get-Process.Path (R1:D1-21)", async () => {
  const pkgRoot = "C:\\Program Files\\WindowsApps\\Claude_1.2.3.0_x64__pzs8sxrjxfjjc";
  const appxCandidates = resourcesFromPowerShellOutput("installLocation", `${pkgRoot}\r\n`, path.win32);
  assert.deepEqual(appxCandidates, [
    `${pkgRoot}\\app\\resources`,
    `${pkgRoot}\\resources`,
  ]);
  assert.equal(
    appxCandidates.includes("C:\\Program Files\\WindowsApps\\resources"),
    false,
    "InstallLocation must never be stripped with path.dirname",
  );

  const procCandidates = resourcesFromPowerShellOutput(
    "processPath",
    "C:\\Users\\Alice\\AppData\\Local\\Programs\\Claude\\Claude.exe\r\n",
    path.win32,
  );
  assert.deepEqual(procCandidates, [
    "C:\\Users\\Alice\\AppData\\Local\\Programs\\Claude\\resources",
    "C:\\Users\\Alice\\AppData\\Local\\Programs\\Claude\\app\\resources",
  ]);

  // End-to-end findResources fallback when WindowsApps readdir throws EACCES.
  const expected = `${pkgRoot}\\app\\resources`;
  const found = await findResources(null, {
    platform: "win32",
    env: { LOCALAPPDATA: "C:\\Users\\Alice\\AppData\\Local" },
    pathApi: path.win32,
    exists: (p) => p === "C:/Program Files/WindowsApps" || p === `${expected}\\ion-dist.asar`,
    readdir: async () => {
      const err = new Error("EACCES");
      err.code = "EACCES";
      throw err;
    },
    exec: (_cmd, args) => {
      const ps = args[2] || "";
      if (ps.includes("Get-AppxPackage")) return `${pkgRoot}\r\n`;
      return "";
    },
  });
  assert.equal(found, expected);
});

test("portable-win.cs and build-portable-win.ps1 handle \\\\?\\ long paths, longPathAware manifest, CLI args, flat ZIPs, and missing icon.ico (R2:22)", () => {
  const cs = fs.readFileSync(path.join(appDir, "scripts/portable-win.cs"), "utf8");
  const ps1 = fs.readFileSync(path.join(appDir, "scripts/build-portable-win.ps1"), "utf8");

  // portable-win.cs: extended-length prefix for local & UNC paths
  assert.match(cs, /static string ToLongPath\(string path\)/);
  assert.match(cs, /@"\\\\\?\\"/);
  assert.match(cs, /@"\\\\\?\\UNC\\"/);
  assert.match(cs, /new FileStream\(ToLongPath\(file\)/);
  assert.match(cs, /Directory\.CreateDirectory\(ToLongPath\(/);
  assert.match(cs, /Directory\.Move\(ToLongPath\(staging\), ToLongPath\(targetFull\)\)/);
  assert.match(cs, /Directory\.Delete\(ToLongPath\(staging\), true\)/);

  // portable-win.cs: CLI argument forwarding with Windows CRT quoting
  assert.match(cs, /static int Main\(string\[\] args\)/);
  assert.match(cs, /static void Launch\(string dir, string\[\] args\)/);
  assert.match(cs, /Arguments = FormatArguments\(args\)/);
  assert.match(cs, /QuoteWindowsArg/);

  // portable-win.cs: accepts flat root entries as well as legacy OpenClaude Desktop-win32-x64/ prefix
  assert.match(cs, /LegacyPrefix = "OpenClaude Desktop-win32-x64\/"/);
  assert.match(cs, /if \(name\.StartsWith\(LegacyPrefix, StringComparison\.Ordinal\)\)/);

  // build-portable-win.ps1: longPathAware manifest + graceful missing icon.ico handling
  assert.match(ps1, /<longPathAware xmlns="http:\/\/schemas\.microsoft\.com\/SMI\/2016\/WindowsSettings">true<\/longPathAware>/);
  assert.match(ps1, /\/win32manifest:\$manifest/);
  assert.match(ps1, /if \(Test-Path -LiteralPath \$icon\)/);
  assert.match(ps1, /Write-Warning/);
});
