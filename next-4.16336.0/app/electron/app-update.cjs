// Main-process GitHub Releases auto-updater for OpenClaude Desktop v0.3.
// Checks oleyyu/OpenClaudeDesktop releases, downloads & verifies .dmg / .zip assets,
// stages OpenClaude Desktop.app, and spawns a detached atomic swap helper on quit.

const fs = require("node:fs");
const fsp = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const crypto = require("node:crypto");
const { execFile, spawn } = require("node:child_process");
const { t } = require("./i18n/index.mjs");
const {
  DEFAULT_GITHUB_REPO,
  APP_BUNDLE_ID,
  APP_BUNDLE_NAME,
  STARTUP_CHECK_DELAY_MS,
  CHECK_INTERVAL_MS,
  releasesApiUrl,
  parseSemver,
  isTrustedDownloadUrl,
  selectUpdateRelease,
  resolveMacAppTarget,
  parseHdiutilMountPoint,
  buildMacSwapScript,
} = require("./app-update-model.mjs");

function execFileAsync(file, args, options = {}) {
  return new Promise((resolve, reject) => {
    execFile(file, args, { maxBuffer: 8 * 1024 * 1024, ...options }, (error, stdout, stderr) => {
      if (error) {
        const detail = String(stderr || stdout || error.message || "").trim();
        reject(new Error(detail || error.message));
      } else {
        resolve({ stdout: String(stdout || ""), stderr: String(stderr || "") });
      }
    });
  });
}

async function readBundleInfoPlist(appBundlePath, runExec = execFileAsync) {
  const plistPath = path.join(appBundlePath, "Contents", "Info.plist");
  if (!fs.existsSync(plistPath)) throw new Error("Downloaded app bundle is missing Contents/Info.plist.");
  const { stdout } = await runExec("/usr/bin/plutil", ["-convert", "json", "-o", "-", plistPath]);
  return JSON.parse(stdout);
}

async function findAppBundleInDir(rootDir, expectedBundleId = APP_BUNDLE_ID, runExec = execFileAsync) {
  const direct = path.join(rootDir, APP_BUNDLE_NAME);
  if (fs.existsSync(direct)) {
    try {
      const info = await readBundleInfoPlist(direct, runExec);
      if (info?.CFBundleIdentifier === expectedBundleId) return { appPath: direct, info };
    } catch {}
  }

  const queue = [{ dir: rootDir, depth: 0 }];
  while (queue.length > 0) {
    const { dir, depth } = queue.shift();
    let entries = [];
    try {
      entries = await fsp.readdir(dir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      if (entry.name.startsWith(".") || entry.name === "__MACOSX") continue;
      const full = path.join(dir, entry.name);
      if (entry.name.endsWith(".app")) {
        try {
          const info = await readBundleInfoPlist(full, runExec);
          if (info?.CFBundleIdentifier === expectedBundleId) return { appPath: full, info };
        } catch {}
      } else if (depth < 2) {
        queue.push({ dir: full, depth: depth + 1 });
      }
    }
  }
  return null;
}

function createAppUpdater({
  app,
  net,
  Notification,
  shell,
  getConfig,
  saveConfig,
  emit,
  getWindow,
  isAppFocused,
  requestInstallQuit,
  repo = DEFAULT_GITHUB_REPO,
  platform = process.platform,
  arch = process.arch,
  fetchFn,
  execFn = execFileAsync,
  spawnFn = spawn,
  timers = { setTimeout, clearTimeout, setInterval, clearInterval },
  startupDelayMs = STARTUP_CHECK_DELAY_MS,
  checkIntervalMs = CHECK_INTERVAL_MS,
  logger = console,
} = {}) {
  const currentVersion = String(app?.getVersion?.() || "0.0.0");
  const targetInfo = resolveMacAppTarget({
    execPath: process.execPath,
    isPackaged: Boolean(app?.isPackaged),
    platform,
  });

  const updatesRoot = () => path.join(app?.getPath?.("userData") || os.tmpdir(), "updates");
  const logFilePath = () => {
    try {
      return path.join(app.getPath("logs"), "auto-update.log");
    } catch {
      return path.join(os.tmpdir(), "openclaude-auto-update.log");
    }
  };

  const notificationsEnabled = () => getConfig?.()?.autoUpdateNotifications !== false;
  const skippedVersion = () => {
    const raw = getConfig?.()?.skippedUpdateVersion;
    return typeof raw === "string" ? raw.trim() : "";
  };

  let status = "idle";
  let available = null;
  let progress = null;
  let stagedAppPath = null;
  let stagingDir = null;
  let stagedVersion = null;
  let lastCheckedAt = null;
  let lastCheckManual = false;
  let errorMessage = null;
  let dismissedVersion = null;
  let promptOpen = false;
  let pendingInstall = null;

  let cachedEtag = null;
  let cachedReleases = null;
  let checkPromise = null;
  let downloadController = null;
  let startupTimer = null;
  let intervalTimer = null;
  let activeNotification = null;
  let notifiedVersion = null;
  let disposed = false;

  const doFetch = (url, init) => {
    if (typeof fetchFn === "function") return fetchFn(url, init);
    if (typeof net?.fetch === "function") return net.fetch(url, init);
    return globalThis.fetch(url, init);
  };

  function snapshot() {
    const skipped = skippedVersion();
    const avail = available ? { ...available, skipped: Boolean(skipped && skipped === available.version) } : null;
    return {
      status,
      currentVersion,
      available: avail,
      progress: progress ? { ...progress } : null,
      stagedAppPath,
      targetAppPath: targetInfo.targetPath,
      canAutoReplace: targetInfo.canAutoReplace,
      autoReplaceReason: targetInfo.reason,
      lastCheckedAt,
      lastCheckManual,
      error: errorMessage,
      notificationsEnabled: notificationsEnabled(),
      skippedVersion: skipped,
      dismissedVersion,
      promptOpen,
      repo,
    };
  }

  function broadcast() {
    if (disposed) return;
    emit?.({ kind: "app-update-state", state: snapshot() });
  }

  function closeOsNotification() {
    if (activeNotification) {
      try { activeNotification.close(); } catch {}
      activeNotification = null;
    }
  }

  function maybeShowOsNotification(release) {
    if (disposed || !release || !notificationsEnabled()) return;
    if (release.skipped || dismissedVersion === release.version || notifiedVersion === release.version) return;
    const focused = typeof isAppFocused === "function" ? isAppFocused() === true : Boolean(getWindow?.()?.isFocused?.());
    if (focused) return;
    if (!Notification || typeof Notification.isSupported !== "function" || !Notification.isSupported()) return;

    closeOsNotification();
    notifiedVersion = release.version;
    try {
      const n = new Notification({
        title: "OpenClaude Desktop",
        body: t("OpenClaude Desktop {version} is available.", { version: `v${release.version}` }),
        silent: getConfig?.()?.notificationSound === "none",
      });
      activeNotification = n;
      n.on("close", () => { if (activeNotification === n) activeNotification = null; });
      n.on("click", () => {
        const win = getWindow?.();
        if (win && !win.isDestroyed()) {
          if (win.isMinimized()) win.restore();
          win.show();
          win.focus();
        }
        promptOpen = true;
        broadcast();
      });
      n.show();
    } catch (err) {
      logger.warn?.("[auto-update] notification failed:", err?.message ?? err);
    }
  }

  async function cleanupStaleStaging(keepVersion = null) {
    try {
      const root = updatesRoot();
      if (!fs.existsSync(root)) return;
      const entries = await fsp.readdir(root, { withFileTypes: true });
      for (const entry of entries) {
        if (!entry.isDirectory() || !entry.name.startsWith("staging-")) continue;
        if (keepVersion && entry.name === `staging-${keepVersion}`) continue;
        await fsp.rm(path.join(root, entry.name), { recursive: true, force: true }).catch(() => {});
      }
    } catch {}
  }

  function clearSchedule() {
    if (startupTimer !== null) { timers.clearTimeout(startupTimer); startupTimer = null; }
    if (intervalTimer !== null) { timers.clearInterval(intervalTimer); intervalTimer = null; }
  }

  function syncSchedule() {
    clearSchedule();
    if (disposed || !notificationsEnabled()) return;
    const skipAuto = Boolean(
      process.env.CODE_DESKTOP_OFFSCREEN_LAUNCH ||
      app?.commandLine?.hasSwitch?.("remote-debugging-port") ||
      process.env.OPENCLAUDE_DISABLE_AUTO_UPDATE === "1"
    );
    if (skipAuto) return;

    startupTimer = timers.setTimeout(() => {
      startupTimer = null;
      if (!disposed && notificationsEnabled()) {
        void checkForUpdates({ manual: false }).catch(() => {});
      }
    }, startupDelayMs);
    startupTimer?.unref?.();

    intervalTimer = timers.setInterval(() => {
      if (!disposed && notificationsEnabled()) {
        void checkForUpdates({ manual: false }).catch(() => {});
      }
    }, checkIntervalMs);
    intervalTimer?.unref?.();
  }

  async function checkForUpdates({ manual = false, openDialog = false } = {}) {
    if (disposed) return snapshot();
    if (openDialog) promptOpen = true;

    // Never interrupt an active download/staging/install; just surface current progress.
    if (["downloading", "verifying", "ready", "installing"].includes(status)) {
      if (manual) lastCheckManual = true;
      broadcast();
      return snapshot();
    }

    if (checkPromise) {
      if (manual) {
        lastCheckManual = true;
        broadcast();
      }
      return checkPromise;
    }

    const prevAvailable = available;
    status = "checking";
    lastCheckManual = Boolean(manual);
    errorMessage = null;
    broadcast();

    checkPromise = (async () => {
      const controller = new AbortController();
      const timeout = timers.setTimeout(() => controller.abort(), 20000);
      timeout?.unref?.();
      try {
        const headers = {
          "Accept": "application/vnd.github+json",
          "User-Agent": `OpenClaude-Desktop/${currentVersion}`,
          "X-GitHub-Api-Version": "2022-11-28",
        };
        if (cachedEtag && cachedReleases) {
          headers["If-None-Match"] = cachedEtag;
        }
        const response = await doFetch(releasesApiUrl(repo), {
          method: "GET",
          headers,
          redirect: "follow",
          signal: controller.signal,
        });

        let releases = null;
        if (response.status === 304 && Array.isArray(cachedReleases)) {
          releases = cachedReleases;
        } else if (response.ok) {
          const data = await response.json();
          if (!Array.isArray(data)) throw new Error("Unexpected response from GitHub Releases.");
          releases = data;
          const etag = response.headers?.get?.("etag");
          if (etag) cachedEtag = etag;
          cachedReleases = releases;
        } else if (response.status === 403 || response.status === 429) {
          throw new Error(t("GitHub rate limit reached. Try again later."));
        } else {
          throw new Error(t("GitHub returned HTTP {status}.", { status: String(response.status) }));
        }

        lastCheckedAt = Date.now();
        const found = selectUpdateRelease(releases, {
          currentVersion,
          platform,
          arch,
          repo,
          skippedVersion: skippedVersion(),
        });

        if (found) {
          available = found;
          // If this version was already staged earlier in this session and still exists on disk, restore ready state.
          if (stagedVersion === found.version && stagedAppPath && fs.existsSync(path.join(stagedAppPath, "Contents", "Info.plist"))) {
            status = "ready";
          } else {
            status = "available";
            if (!manual) {
              maybeShowOsNotification(found);
            }
          }
          // Manual check on a previously dismissed version re-surfaces it cleanly.
          if (manual && dismissedVersion === found.version) {
            dismissedVersion = null;
          }
        } else {
          available = null;
          status = "up-to-date";
        }
      } catch (err) {
        const msg = err?.name === "AbortError"
          ? t("Update check timed out.")
          : (err instanceof Error ? err.message : String(err));
        if (manual) {
          status = "error";
          errorMessage = msg;
        } else {
          // Silent background check failures should never nag the user with an error popup.
          available = prevAvailable;
          status = prevAvailable ? "available" : "idle";
          errorMessage = null;
          logger.warn?.("[auto-update] background check failed:", msg);
        }
      } finally {
        timers.clearTimeout(timeout);
        checkPromise = null;
        broadcast();
      }
      return snapshot();
    })();

    return checkPromise;
  }

  async function downloadFileWithProgress(url, destPath, expectedSize, signal) {
    if (!isTrustedDownloadUrl(url)) {
      throw new Error("Refusing to download update from an untrusted host.");
    }
    const response = await doFetch(url, {
      method: "GET",
      headers: { "User-Agent": `OpenClaude-Desktop/${currentVersion}` },
      redirect: "follow",
      signal,
    });
    if (!response.ok) {
      throw new Error(t("Download failed (HTTP {status}).", { status: String(response.status) }));
    }
    if (response.url && !isTrustedDownloadUrl(response.url)) {
      throw new Error("Update redirect pointed to an untrusted host.");
    }

    const headerLen = Number(response.headers?.get?.("content-length") || 0);
    const totalBytes = headerLen > 0 ? headerLen : (expectedSize || 0);
    const hash = crypto.createHash("sha256");
    let downloadedBytes = 0;
    let lastEmit = 0;

    const writeStream = fs.createWriteStream(destPath, { mode: 0o600 });
    const streamError = new Promise((_, reject) => writeStream.once("error", reject));

    const writeChunk = (chunk) => new Promise((resolve, reject) => {
      if (!writeStream.write(chunk)) {
        writeStream.once("drain", resolve);
        writeStream.once("error", reject);
      } else {
        resolve();
      }
    });

    try {
      if (response.body && typeof response.body.getReader === "function") {
        const reader = response.body.getReader();
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          const buf = Buffer.from(value);
          hash.update(buf);
          await Promise.race([writeChunk(buf), streamError]);
          downloadedBytes += buf.length;
          const now = Date.now();
          if (now - lastEmit >= 120 || (totalBytes > 0 && downloadedBytes >= totalBytes)) {
            lastEmit = now;
            progress = {
              downloadedBytes,
              totalBytes,
              percent: totalBytes > 0 ? Math.min(100, Math.round((downloadedBytes / totalBytes) * 100)) : null,
            };
            broadcast();
          }
        }
      } else {
        const buf = Buffer.from(await response.arrayBuffer());
        hash.update(buf);
        await Promise.race([writeChunk(buf), streamError]);
        downloadedBytes = buf.length;
        progress = { downloadedBytes, totalBytes: totalBytes || downloadedBytes, percent: 100 };
        broadcast();
      }
      await new Promise((resolve, reject) => {
        writeStream.end((err) => (err ? reject(err) : resolve()));
      });
    } catch (err) {
      writeStream.destroy();
      await fsp.rm(destPath, { force: true }).catch(() => {});
      throw err;
    }

    return { downloadedBytes, sha256: hash.digest("hex") };
  }

  async function stageMacAppBundle(archivePath, format, stageRoot) {
    const destApp = path.join(stageRoot, APP_BUNDLE_NAME);
    await fsp.rm(destApp, { recursive: true, force: true }).catch(() => {});

    if (format === "dmg") {
      const { stdout } = await execFn("/usr/bin/hdiutil", ["attach", "-nobrowse", "-readonly", "-plist", archivePath]);
      const mountPoint = parseHdiutilMountPoint(stdout);
      if (!mountPoint) throw new Error(t("Could not mount the downloaded disk image."));
      try {
        const found = await findAppBundleInDir(mountPoint, APP_BUNDLE_ID, execFn);
        if (!found) throw new Error(t("The downloaded disk image did not contain a valid OpenClaude Desktop app."));
        await execFn("/usr/bin/ditto", [found.appPath, destApp]);
      } finally {
        try {
          await execFn("/usr/bin/hdiutil", ["detach", mountPoint]);
        } catch {
          await execFn("/usr/bin/hdiutil", ["detach", mountPoint, "-force"]).catch(() => {});
        }
      }
    } else if (format === "zip") {
      const extractDir = path.join(stageRoot, "extracted");
      await fsp.rm(extractDir, { recursive: true, force: true }).catch(() => {});
      await fsp.mkdir(extractDir, { recursive: true });
      try {
        await execFn("/usr/bin/ditto", ["-xk", archivePath, extractDir]);
        const found = await findAppBundleInDir(extractDir, APP_BUNDLE_ID, execFn);
        if (!found) throw new Error(t("The downloaded archive did not contain a valid OpenClaude Desktop app."));
        await fsp.rename(found.appPath, destApp).catch(async () => {
          await execFn("/usr/bin/ditto", [found.appPath, destApp]);
        });
      } finally {
        await fsp.rm(extractDir, { recursive: true, force: true }).catch(() => {});
      }
    } else {
      throw new Error(t("Unsupported installer format."));
    }

    // Validate the staged bundle integrity before marking ready.
    const info = await readBundleInfoPlist(destApp, execFn);
    if (info?.CFBundleIdentifier !== APP_BUNDLE_ID) {
      throw new Error(t("Downloaded app bundle identifier did not match OpenClaude Desktop."));
    }
    const execName = typeof info.CFBundleExecutable === "string" ? info.CFBundleExecutable : "";
    if (!execName || !fs.existsSync(path.join(destApp, "Contents", "MacOS", execName))) {
      throw new Error(t("Downloaded app bundle is incomplete."));
    }

    // Remove quarantine flag best-effort so Gatekeeper does not block relaunch.
    await execFn("/usr/bin/xattr", ["-dr", "com.apple.quarantine", destApp]).catch(() => {});
    return destApp;
  }

  async function downloadUpdate() {
    if (disposed) return snapshot();
    if (status === "downloading" || status === "verifying" || status === "installing") return snapshot();
    if (!available) {
      await checkForUpdates({ manual: true });
      if (!available) return snapshot();
    }

    // If this version is already staged and valid, skip re-downloading.
    if (stagedVersion === available.version && stagedAppPath && fs.existsSync(path.join(stagedAppPath, "Contents", "Info.plist"))) {
      status = "ready";
      broadcast();
      return snapshot();
    }

    const asset = available.asset;
    if (!asset || !asset.url || platform !== "darwin") {
      // Non-macOS or release without a direct macOS asset: open the release page in browser.
      if (available.releaseUrl) await shell?.openExternal?.(available.releaseUrl);
      return snapshot();
    }

    const release = available;
    const stageRoot = path.join(updatesRoot(), `staging-${release.version}`);
    const archivePath = path.join(stageRoot, asset.name.replace(/[^a-zA-Z0-9._-]/g, "_"));

    downloadController = new AbortController();
    status = "downloading";
    errorMessage = null;
    progress = { downloadedBytes: 0, totalBytes: asset.size || 0, percent: 0 };
    broadcast();

    try {
      await cleanupStaleStaging(release.version);
      await fsp.mkdir(stageRoot, { recursive: true });
      const { sha256 } = await downloadFileWithProgress(asset.url, archivePath, asset.size, downloadController.signal);

      if (downloadController.signal.aborted) {
        throw Object.assign(new Error("cancelled"), { name: "AbortError" });
      }

      status = "verifying";
      progress = { downloadedBytes: progress?.totalBytes || 0, totalBytes: progress?.totalBytes || 0, percent: 100 };
      broadcast();

      if (asset.sha256 && sha256 !== asset.sha256) {
        throw new Error(t("Downloaded file checksum verification failed."));
      }

      const appPath = await stageMacAppBundle(archivePath, asset.format, stageRoot);
      await fsp.rm(archivePath, { force: true }).catch(() => {});

      stagedAppPath = appPath;
      stagingDir = stageRoot;
      stagedVersion = release.version;
      status = "ready";
      errorMessage = null;
      broadcast();
      return snapshot();
    } catch (err) {
      await fsp.rm(archivePath, { force: true }).catch(() => {});
      if (err?.name === "AbortError" || downloadController?.signal?.aborted) {
        status = available ? "available" : "idle";
        progress = null;
        errorMessage = null;
      } else {
        status = "error";
        progress = null;
        errorMessage = err instanceof Error ? err.message : String(err);
        logger.warn?.("[auto-update] download/stage failed:", errorMessage);
      }
      broadcast();
      return snapshot();
    } finally {
      downloadController = null;
    }
  }

  function cancelDownload() {
    if (downloadController) {
      downloadController.abort();
      downloadController = null;
    }
    if (status === "downloading" || status === "verifying") {
      status = available ? "available" : "idle";
      progress = null;
      errorMessage = null;
      broadcast();
    }
    return snapshot();
  }

  async function installAndRestart() {
    if (disposed) return { started: false, state: snapshot() };
    if (status !== "ready" || !stagedAppPath || !fs.existsSync(path.join(stagedAppPath, "Contents", "Info.plist"))) {
      status = available ? "available" : "idle";
      stagedAppPath = null;
      stagedVersion = null;
      errorMessage = t("Prepared update was not found. Please download it again.");
      broadcast();
      return { started: false, state: snapshot() };
    }

    if (!targetInfo.canAutoReplace || !targetInfo.targetPath) {
      // Development build or unsupported platform: reveal staged app in Finder so developer can inspect/install manually.
      if (shell?.showItemInFolder) {
        shell.showItemInFolder(stagedAppPath);
      } else if (available?.releaseUrl) {
        await shell?.openExternal?.(available.releaseUrl);
      }
      return { started: false, reason: targetInfo.reason || "cannot-auto-replace", state: snapshot() };
    }

    pendingInstall = {
      stagedAppPath,
      targetAppPath: targetInfo.targetPath,
      stagingDir,
      version: stagedVersion,
    };
    status = "installing";
    errorMessage = null;
    closeOsNotification();
    broadcast();

    requestInstallQuit?.();
    return { started: true, state: snapshot() };
  }

  function hasPendingInstall() {
    return Boolean(pendingInstall);
  }

  function cancelPendingInstall() {
    if (!pendingInstall) return false;
    pendingInstall = null;
    status = stagedAppPath && fs.existsSync(path.join(stagedAppPath, "Contents", "Info.plist")) ? "ready" : (available ? "available" : "idle");
    broadcast();
    return true;
  }

  function spawnPendingInstall() {
    if (!pendingInstall) return false;
    const job = pendingInstall;
    pendingInstall = null;
    try {
      const scriptPath = path.join(os.tmpdir(), `openclaude-apply-update-${process.pid}-${Date.now()}.sh`);
      const script = buildMacSwapScript({
        pid: process.pid,
        stagedAppPath: job.stagedAppPath,
        targetAppPath: job.targetAppPath,
        stagingDir: job.stagingDir,
        logPath: logFilePath(),
      });
      fs.writeFileSync(scriptPath, script, { mode: 0o700 });
      const child = spawnFn("/bin/sh", [scriptPath], {
        detached: true,
        stdio: "ignore",
      });
      child.unref?.();
      return true;
    } catch (err) {
      logger.error?.("[auto-update] failed to spawn swap helper:", err?.message ?? err);
      return false;
    }
  }

  function dismissUpdate() {
    if (available?.version) dismissedVersion = available.version;
    promptOpen = false;
    closeOsNotification();
    broadcast();
    return snapshot();
  }

  function skipUpdate() {
    const version = available?.version;
    if (version && parseSemver(version)) {
      saveConfig?.({ skippedUpdateVersion: version });
      dismissedVersion = version;
    }
    promptOpen = false;
    closeOsNotification();
    broadcast();
    return snapshot();
  }

  function setNotifications(enabled) {
    const next = Boolean(enabled);
    saveConfig?.({ autoUpdateNotifications: next });
    if (!next) {
      closeOsNotification();
      clearSchedule();
    } else {
      syncSchedule();
    }
    broadcast();
    return snapshot();
  }

  function onConfigChanged() {
    if (!notificationsEnabled()) {
      closeOsNotification();
      clearSchedule();
    } else if (!startupTimer && !intervalTimer) {
      syncSchedule();
    }
    broadcast();
  }

  async function run(params = {}) {
    const op = params?.op || "state";
    switch (op) {
      case "state": return snapshot();
      case "check": return checkForUpdates({ manual: params.manual !== false, openDialog: params.openDialog === true });
      case "download": return downloadUpdate();
      case "cancel-download": return cancelDownload();
      case "install": return installAndRestart();
      case "dismiss": return dismissUpdate();
      case "skip": return skipUpdate();
      case "set-notifications": return setNotifications(params.enabled);
      case "open-dialog":
        promptOpen = true;
        broadcast();
        return snapshot();
      case "close-dialog":
        promptOpen = false;
        broadcast();
        return snapshot();
      case "open-release": {
        const url = available?.releaseUrl || `https://github.com/${repo}/releases`;
        if (isTrustedDownloadUrl(url)) await shell?.openExternal?.(url);
        return true;
      }
      default:
        throw new Error("Unknown app-update operation.");
    }
  }

  function start() {
    void cleanupStaleStaging().catch(() => {});
    syncSchedule();
  }

  function dispose() {
    disposed = true;
    clearSchedule();
    closeOsNotification();
    if (downloadController) {
      downloadController.abort();
      downloadController = null;
    }
  }

  return {
    start,
    dispose,
    run,
    snapshot,
    checkForUpdates,
    downloadUpdate,
    cancelDownload,
    installAndRestart,
    hasPendingInstall,
    cancelPendingInstall,
    spawnPendingInstall,
    onConfigChanged,
  };
}

module.exports = { createAppUpdater, findAppBundleInDir, readBundleInfoPlist };
