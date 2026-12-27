import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import fsp from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";

import {
  APP_BUNDLE_ID,
  APP_BUNDLE_NAME,
  parseSemver,
  compareSemver,
  sameGeneration,
  isTrustedDownloadUrl,
  selectReleaseAsset,
  selectUpdateRelease,
  resolveMacAppTarget,
  parseHdiutilMountPoint,
  buildMacSwapScript,
  shouldShowUpdateCard,
  formatUpdateBytes,
} from "../electron/app-update-model.mjs";

const require = createRequire(import.meta.url);
const { createAppUpdater } = require("../electron/app-update.cjs");
const { desktopPatch, desktopPreferences, defaults } = require("../electron/desktop-settings.cjs");

const REAL_STYLE_RELEASES = [
  {
    tag_name: "v0.3.1",
    name: "OpenClaude Desktop 0.3.1 — 0.3 UI (4.16336.0)",
    draft: false,
    prerelease: false,
    published_at: "2026-12-06T09:50:11Z",
    html_url: "https://github.com/oleyyu/OpenClaudeDesktop/releases/tag/v0.3.1",
    body: "Multi-select sidebar and prewarmed core pools.",
    assets: [
      {
        name: "OpenClaude-Desktop-0.3.1-mac-arm64.dmg",
        size: 453968512,
        browser_download_url: "https://github.com/oleyyu/OpenClaudeDesktop/releases/download/v0.3.1/OpenClaude-Desktop-0.3.1-mac-arm64.dmg",
      },
    ],
  },
  {
    tag_name: "v0.3.6",
    name: "OpenClaude Desktop 0.3.6 — 0.3 UI (4.16336.0)",
    draft: false,
    prerelease: false,
    published_at: "2026-12-04T04:59:10Z",
    html_url: "https://github.com/oleyyu/OpenClaudeDesktop/releases/tag/v0.3.6",
    body: "Task-list fix.",
    assets: [
      {
        name: "OpenClaude-Desktop-0.3.6-mac-arm64.dmg",
        size: 456361413,
        browser_download_url: "https://github.com/oleyyu/OpenClaudeDesktop/releases/download/v0.3.6/OpenClaude-Desktop-0.3.6-mac-arm64.dmg",
      },
    ],
  },
  {
    tag_name: "v0.4.0",
    name: "OpenClaude Desktop 0.4.0 — 0.2 UI (2.42304.0)",
    draft: false,
    prerelease: false,
    published_at: "2026-10-28T06:18:59Z",
    html_url: "https://github.com/oleyyu/OpenClaudeDesktop/releases/tag/v0.4.0",
    body: "Old 0.2 UI release.",
    assets: [
      {
        name: "OpenClaude-Desktop-new-ui-mac-arm64.dmg",
        size: 352276533,
        browser_download_url: "https://github.com/oleyyu/OpenClaudeDesktop/releases/download/v0.4.0/OpenClaude-Desktop-new-ui-mac-arm64.dmg",
      },
    ],
  },
  {
    tag_name: "v0.2.187",
    name: "OpenClaude Desktop 0.2.187 — 0.2 UI",
    draft: false,
    prerelease: false,
    published_at: "2026-10-29T12:30:20Z",
    html_url: "https://github.com/oleyyu/OpenClaudeDesktop/releases/tag/v0.2.187",
    assets: [
      {
        name: "OpenClaude-Desktop-0.2.187-mac-arm64.dmg",
        size: 445502730,
        browser_download_url: "https://github.com/oleyyu/OpenClaudeDesktop/releases/download/v0.2.187/OpenClaude-Desktop-0.2.187-mac-arm64.dmg",
      },
    ],
  },
];

test("semver parsing, comparison, and generation scoping (v0.3 stays on 0.3.x)", () => {
  assert.deepEqual(parseSemver("v0.3.7"), { major: 0, minor: 3, patch: 7, normalized: "0.3.7" });
  assert.deepEqual(parseSemver("0.3.1"), { major: 0, minor: 3, patch: 1, normalized: "0.3.1" });
  assert.equal(parseSemver("v0.3.7-beta.1"), null);
  assert.ok(compareSemver("0.3.10", "0.3.2") > 0);
  assert.equal(sameGeneration("0.3.1", "0.3.7"), true);
  assert.equal(sameGeneration("0.3.1", "0.4.0"), false);
  assert.equal(sameGeneration("0.3.1", "0.2.187"), false);
});

test("selectUpdateRelease ignores legacy v0.4.0, older v0.3.6 before reset v0.3.1, drafts, and prereleases", () => {
  // Current 0.3.1 published Dec 6 must NOT be offered historical v0.3.6 (Dec 4) or legacy v0.4.0 (0.2 UI).
  assert.equal(
    selectUpdateRelease(REAL_STYLE_RELEASES, { currentVersion: "0.3.1", platform: "darwin", arch: "arm64" }),
    null,
  );

  // Publishing a new v0.3.7 after Dec 6 IS offered to both 0.3.1 and 0.3.6.
  const withNewRelease = [
    {
      tag_name: "v0.3.8",
      name: "Draft 0.3.8",
      draft: true,
      prerelease: false,
      published_at: "2026-12-29T00:00:00Z",
      assets: [{ name: "OpenClaude-Desktop-0.3.8-mac-arm64.dmg", browser_download_url: "https://github.com/oleyyu/OpenClaudeDesktop/releases/download/v0.3.8/OpenClaude-Desktop-0.3.8-mac-arm64.dmg" }],
    },
    {
      tag_name: "v0.3.8",
      name: "Beta 0.3.8",
      draft: false,
      prerelease: true,
      published_at: "2026-12-29T00:00:00Z",
      assets: [{ name: "OpenClaude-Desktop-0.3.8-mac-arm64.dmg", browser_download_url: "https://github.com/oleyyu/OpenClaudeDesktop/releases/download/v0.3.8/OpenClaude-Desktop-0.3.8-mac-arm64.dmg" }],
    },
    {
      tag_name: "v0.3.7",
      name: "OpenClaude Desktop 0.3.7",
      draft: false,
      prerelease: false,
      published_at: "2026-12-28T10:00:00Z",
      html_url: "https://github.com/oleyyu/OpenClaudeDesktop/releases/tag/v0.3.7",
      body: "- Added auto-update support",
      assets: [
        {
          name: "OpenClaude-Desktop-0.3.7-mac-arm64.dmg",
          size: 460000000,
          digest: "sha256:" + "a".repeat(64),
          browser_download_url: "https://github.com/oleyyu/OpenClaudeDesktop/releases/download/v0.3.7/OpenClaude-Desktop-0.3.7-mac-arm64.dmg",
        },
        {
          name: "OpenClaude-Desktop-0.3.7-mac-arm64.zip",
          size: 440000000,
          browser_download_url: "https://github.com/oleyyu/OpenClaudeDesktop/releases/download/v0.3.7/OpenClaude-Desktop-0.3.7-mac-arm64.zip",
        },
      ],
    },
    ...REAL_STYLE_RELEASES,
  ];

  const picked = selectUpdateRelease(withNewRelease, { currentVersion: "0.3.1", platform: "darwin", arch: "arm64", skippedVersion: "0.3.7" });
  assert.ok(picked);
  assert.equal(picked.version, "0.3.7");
  assert.equal(picked.asset.format, "dmg");
  assert.equal(picked.asset.sha256, "a".repeat(64));
  assert.equal(picked.skipped, true);

  const pickedFrom036 = selectUpdateRelease(withNewRelease, { currentVersion: "0.3.6", platform: "darwin", arch: "arm64" });
  assert.equal(pickedFrom036?.version, "0.3.7");
  assert.equal(pickedFrom036?.skipped, false);
});

test("selectReleaseAsset enforces trusted HTTPS GitHub URLs and matches architecture", () => {
  assert.equal(isTrustedDownloadUrl("https://github.com/oleyyu/OpenClaudeDesktop/releases/download/v0.3.7/app.dmg"), true);
  assert.equal(isTrustedDownloadUrl("https://objects.githubusercontent.com/some/blob"), true);
  assert.equal(isTrustedDownloadUrl("http://github.com/insecure.dmg"), false);
  assert.equal(isTrustedDownloadUrl("https://evil.example.com/OpenClaude.dmg"), false);

  const picked = selectReleaseAsset([
    { name: "OpenClaude-Desktop-0.3.7-win32-x64.zip", browser_download_url: "https://github.com/oleyyu/OpenClaudeDesktop/releases/download/v0.3.7/win.zip" },
    { name: "OpenClaude-Desktop-0.3.7-mac-x64.dmg", browser_download_url: "https://github.com/oleyyu/OpenClaudeDesktop/releases/download/v0.3.7/x64.dmg" },
    { name: "OpenClaude-Desktop-0.3.7-mac-arm64.zip", browser_download_url: "https://github.com/oleyyu/OpenClaudeDesktop/releases/download/v0.3.7/arm64.zip" },
    { name: "OpenClaude-Desktop-0.3.7-mac-arm64.dmg", browser_download_url: "https://evil.example.com/arm64.dmg" },
  ], { platform: "darwin", arch: "arm64" });
  assert.equal(picked?.name, "OpenClaude-Desktop-0.3.7-mac-arm64.zip");
  assert.equal(picked?.format, "zip");
});

test("resolveMacAppTarget detects packaged bundle, AppTranslocation, Volumes, and dev builds", () => {
  assert.deepEqual(
    resolveMacAppTarget({ execPath: "/Applications/OpenClaude Desktop.app/Contents/MacOS/OpenClaude Desktop", isPackaged: true, platform: "darwin" }),
    { canAutoReplace: true, reason: null, targetPath: "/Applications/OpenClaude Desktop.app", translocated: false },
  );
  assert.deepEqual(
    resolveMacAppTarget({ execPath: "/private/var/folders/ab/cd/T/AppTranslocation/1234/d/OpenClaude Desktop.app/Contents/MacOS/OpenClaude Desktop", isPackaged: true, platform: "darwin" }),
    { canAutoReplace: true, reason: null, targetPath: `/Applications/${APP_BUNDLE_NAME}`, translocated: true },
  );
  assert.deepEqual(
    resolveMacAppTarget({ execPath: "/Volumes/OpenClaude Desktop/OpenClaude Desktop.app/Contents/MacOS/OpenClaude Desktop", isPackaged: true, platform: "darwin" }),
    { canAutoReplace: true, reason: null, targetPath: `/Applications/${APP_BUNDLE_NAME}`, translocated: true },
  );
  assert.equal(
    resolveMacAppTarget({ execPath: "/Users/dev/node_modules/electron/dist/Electron.app/Contents/MacOS/Electron", isPackaged: false, platform: "darwin" }).canAutoReplace,
    false,
  );
});

test("parseHdiutilMountPoint extracts XML mount point safely", () => {
  const plist = `<?xml version="1.0" encoding="UTF-8"?>
  <plist version="1.0"><dict><key>system-entities</key><array><dict>
    <key>mount-point</key>
    <string>/Volumes/OpenClaude Desktop &amp; More</string>
  </dict></array></dict></plist>`;
  assert.equal(parseHdiutilMountPoint(plist), "/Volumes/OpenClaude Desktop & More");
  assert.equal(parseHdiutilMountPoint("<plist></plist>"), null);
});

test("shouldShowUpdateCard respects Settings notification toggle, skip, dismiss, and active downloads", () => {
  const base = {
    status: "available",
    notificationsEnabled: true,
    skippedVersion: "",
    dismissedVersion: null,
    promptOpen: false,
    available: { version: "0.3.7" },
  };
  assert.equal(shouldShowUpdateCard(base), true);
  assert.equal(shouldShowUpdateCard({ ...base, notificationsEnabled: false }), false);
  assert.equal(shouldShowUpdateCard({ ...base, skippedVersion: "0.3.7" }), false);
  assert.equal(shouldShowUpdateCard({ ...base, dismissedVersion: "0.3.7" }), false);
  assert.equal(shouldShowUpdateCard({ ...base, promptOpen: true }), false);
  // Active download / ready always stays visible even if user toggled notifications off earlier.
  assert.equal(shouldShowUpdateCard({ ...base, notificationsEnabled: false, status: "downloading" }), true);
  assert.equal(shouldShowUpdateCard({ ...base, notificationsEnabled: false, status: "ready" }), true);
  assert.equal(formatUpdateBytes(512), "512 B");
  assert.equal(formatUpdateBytes(10 * 1024 * 1024), "10.0 MB");
});

test("desktopPatch validates autoUpdateNotifications and skippedUpdateVersion preferences", () => {
  assert.equal(defaults.autoUpdateNotifications, true);
  assert.equal(defaults.skippedUpdateVersion, "");
  assert.equal(desktopPreferences({}).autoUpdateNotifications, true);
  assert.deepEqual(desktopPatch({ autoUpdateNotifications: false, skippedUpdateVersion: "0.3.7" }), {
    autoUpdateNotifications: false,
    skippedUpdateVersion: "0.3.7",
  });
  assert.deepEqual(desktopPatch({ skippedUpdateVersion: "" }), { skippedUpdateVersion: "" });
  assert.throws(() => desktopPatch({ autoUpdateNotifications: "off" }), /Invalid desktop setting/);
  assert.throws(() => desktopPatch({ skippedUpdateVersion: "v0.3.7-bad" }), /Invalid skipped update version/);
});

test("createAppUpdater: ETag caching, settings toggle, download+verify+stage, and install lifecycle", async () => {
  const tmpDir = await fsp.mkdtemp(path.join(os.tmpdir(), "openclaude-updater-test-"));
  try {
    const fakeArchiveBytes = Buffer.from("fake-zip-archive-bytes-for-v0.3.7");
    const fakeSha256 = crypto.createHash("sha256").update(fakeArchiveBytes).digest("hex");
    const releasePayload = [
      {
        tag_name: "v0.3.7",
        name: "OpenClaude Desktop 0.3.7",
        draft: false,
        prerelease: false,
        published_at: "2026-12-28T10:00:00Z",
        html_url: "https://github.com/oleyyu/OpenClaudeDesktop/releases/tag/v0.3.7",
        body: "Auto-update test release",
        assets: [
          {
            name: "OpenClaude-Desktop-0.3.7-mac-arm64.zip",
            size: fakeArchiveBytes.length,
            digest: `sha256:${fakeSha256}`,
            browser_download_url: "https://github.com/oleyyu/OpenClaudeDesktop/releases/download/v0.3.7/OpenClaude-Desktop-0.3.7-mac-arm64.zip",
          },
        ],
      },
    ];

    let config = { autoUpdateNotifications: true, skippedUpdateVersion: "" };
    const events = [];
    const seenHeaders = [];
    let apiCalls = 0;

    const fakeFetch = async (url, init) => {
      if (url.includes("api.github.com/repos/")) {
        apiCalls++;
        seenHeaders.push(init.headers);
        if (init.headers["If-None-Match"] === '"etag-v1"') {
          return { status: 304, ok: false, headers: new Map() };
        }
        return {
          status: 200,
          ok: true,
          headers: new Map([["etag", '"etag-v1"']]),
          json: async () => releasePayload,
        };
      }
      return {
        status: 200,
        ok: true,
        url,
        headers: new Map([["content-length", String(fakeArchiveBytes.length)]]),
        arrayBuffer: async () => fakeArchiveBytes,
      };
    };

    const fakeExec = async (cmd, args) => {
      if (cmd === "/usr/bin/ditto" && args[0] === "-xk") {
        const extractDir = args[2];
        const appDir = path.join(extractDir, APP_BUNDLE_NAME);
        await fsp.mkdir(path.join(appDir, "Contents", "MacOS"), { recursive: true });
        await fsp.writeFile(path.join(appDir, "Contents", "Info.plist"), "stub-plist");
        await fsp.writeFile(path.join(appDir, "Contents", "MacOS", "OpenClaude Desktop"), "#!/bin/sh\n");
        return { stdout: "", stderr: "" };
      }
      if (cmd === "/usr/bin/plutil") {
        return {
          stdout: JSON.stringify({
            CFBundleIdentifier: APP_BUNDLE_ID,
            CFBundleExecutable: "OpenClaude Desktop",
            CFBundleShortVersionString: "0.3.7",
          }),
          stderr: "",
        };
      }
      return { stdout: "", stderr: "" };
    };

    const updater = createAppUpdater({
      app: { getVersion: () => "0.3.1", isPackaged: false, getPath: () => tmpDir, commandLine: { hasSwitch: () => false } },
      Notification: { isSupported: () => false },
      shell: { showItemInFolder: () => {}, openExternal: async () => {} },
      getConfig: () => config,
      saveConfig: (patch) => { config = { ...config, ...desktopPatch(patch) }; },
      emit: (event) => events.push(event),
      fetchFn: fakeFetch,
      execFn: fakeExec,
      platform: "darwin",
      arch: "arm64",
    });

    // First check fetches releases and caches ETag.
    const first = await updater.run({ op: "check", manual: true });
    assert.equal(first.status, "available");
    assert.equal(first.available.version, "0.3.7");
    assert.equal(apiCalls, 1);

    // Second check sends If-None-Match and reuses cached releases on 304.
    const second = await updater.run({ op: "check", manual: true });
    assert.equal(second.status, "available");
    assert.equal(seenHeaders[1]["If-None-Match"], '"etag-v1"');

    // Turning off notifications persists config and reflects in snapshot.
    const muted = await updater.run({ op: "set-notifications", enabled: false });
    assert.equal(config.autoUpdateNotifications, false);
    assert.equal(muted.notificationsEnabled, false);

    // Skipping persists skippedUpdateVersion.
    const skipped = await updater.run({ op: "skip" });
    assert.equal(config.skippedUpdateVersion, "0.3.7");
    assert.equal(skipped.skippedVersion, "0.3.7");

    // Downloading verifies SHA-256, extracts bundle, validates Info.plist, and moves to ready.
    const downloaded = await updater.run({ op: "download" });
    assert.equal(downloaded.status, "ready");
    assert.ok(downloaded.stagedAppPath);
    assert.equal(fs.existsSync(path.join(downloaded.stagedAppPath, "Contents", "Info.plist")), true);

    updater.dispose();
  } finally {
    await fsp.rm(tmpDir, { recursive: true, force: true });
  }
});

test("buildMacSwapScript atomically replaces target .app bundle and cleans up staging", async () => {
  if (process.platform !== "darwin") return;
  const tmpDir = await fsp.mkdtemp(path.join(os.tmpdir(), "openclaude-swap-test-"));
  try {
    const appsDir = path.join(tmpDir, "Applications");
    const targetApp = path.join(appsDir, "OpenClaude Desktop.app");
    const stagingDir = path.join(tmpDir, "staging-0.3.7");
    const stagedApp = path.join(stagingDir, "OpenClaude Desktop.app");
    const logPath = path.join(tmpDir, "auto-update.log");
    const scriptPath = path.join(tmpDir, "apply-update.sh");

    await fsp.mkdir(path.join(targetApp, "Contents", "MacOS"), { recursive: true });
    await fsp.writeFile(path.join(targetApp, "Contents", "Info.plist"), "old-0.3.1");
    await fsp.writeFile(path.join(targetApp, "Contents", "MacOS", "marker"), "v0.3.1");

    await fsp.mkdir(path.join(stagedApp, "Contents", "MacOS"), { recursive: true });
    await fsp.writeFile(path.join(stagedApp, "Contents", "Info.plist"), "new-0.3.7");
    await fsp.writeFile(path.join(stagedApp, "Contents", "MacOS", "marker"), "v0.3.7");

    // Use a PID that does not exist (999999) so the wait loop finishes immediately without blocking.
    const script = buildMacSwapScript({
      pid: 999999,
      stagedAppPath: stagedApp,
      targetAppPath: targetApp,
      stagingDir,
      logPath,
      openCommand: "/usr/bin/true",
      waitTimeoutSeconds: 5,
    });
    await fsp.writeFile(scriptPath, script, { mode: 0o700 });

    execFileSync("/bin/sh", [scriptPath], { timeout: 15000 });

    // Target bundle now contains v0.3.7; staging dir and helper script were cleaned up.
    assert.equal(await fsp.readFile(path.join(targetApp, "Contents", "MacOS", "marker"), "utf8"), "v0.3.7");
    assert.equal(fs.existsSync(stagingDir), false);
    assert.equal(fs.existsSync(scriptPath), false);
    const log = await fsp.readFile(logPath, "utf8");
    assert.match(log, /Replacement succeeded/);
  } finally {
    await fsp.rm(tmpDir, { recursive: true, force: true });
  }
});
