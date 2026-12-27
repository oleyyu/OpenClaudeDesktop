// Pure model for OpenClaude Desktop v0.3 GitHub Releases auto-update.
// Shared by the Electron main process (electron/app-update.cjs) and renderer UI (src/app-update-store.mjs).
// Contains no Electron or network IO so every decision is unit-testable.

export const DEFAULT_GITHUB_REPO = "oleyyu/OpenClaudeDesktop";
export const APP_BUNDLE_ID = "local.code-desktop";
export const APP_BUNDLE_NAME = "OpenClaude Desktop.app";
export const STARTUP_CHECK_DELAY_MS = 15 * 1000;
export const CHECK_INTERVAL_MS = 4 * 60 * 60 * 1000;
export const MAX_RELEASES_PER_PAGE = 30;

const SEMVER_RE = /^v?(\d+)\.(\d+)\.(\d+)$/;
const SHA256_DIGEST_RE = /^sha256:([0-9a-f]{64})$/i;

export function releasesApiUrl(repo = DEFAULT_GITHUB_REPO) {
  const clean = typeof repo === "string" && /^[\w.-]+\/[\w.-]+$/.test(repo.trim())
    ? repo.trim()
    : DEFAULT_GITHUB_REPO;
  return `https://api.github.com/repos/${clean}/releases?per_page=${MAX_RELEASES_PER_PAGE}`;
}

export function parseSemver(value) {
  if (typeof value !== "string") return null;
  const match = SEMVER_RE.exec(value.trim());
  if (!match) return null;
  const major = Number(match[1]);
  const minor = Number(match[2]);
  const patch = Number(match[3]);
  if (!Number.isSafeInteger(major) || !Number.isSafeInteger(minor) || !Number.isSafeInteger(patch)) return null;
  return { major, minor, patch, normalized: `${major}.${minor}.${patch}` };
}

export function compareSemver(a, b) {
  const left = typeof a === "string" ? parseSemver(a) : a;
  const right = typeof b === "string" ? parseSemver(b) : b;
  if (!left || !right) return 0;
  if (left.major !== right.major) return left.major - right.major;
  if (left.minor !== right.minor) return left.minor - right.minor;
  return left.patch - right.patch;
}

// OpenClaude Desktop hosts three UI generations in one GitHub repo (0.1.x, 0.2.x, 0.3.x; plus legacy 0.4.0 for 0.2 UI).
// Clients stay within their own generation (same major.minor) so v0.3 never downgrades or jumps across generations.
export function sameGeneration(a, b) {
  const left = typeof a === "string" ? parseSemver(a) : a;
  const right = typeof b === "string" ? parseSemver(b) : b;
  if (!left || !right) return false;
  return left.major === right.major && left.minor === right.minor;
}

export function isTrustedDownloadUrl(rawUrl) {
  if (typeof rawUrl !== "string" || !rawUrl) return false;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "https:") return false;
    const host = parsed.hostname.toLowerCase();
    return host === "github.com" ||
      host === "api.github.com" ||
      host.endsWith(".githubusercontent.com");
  } catch {
    return false;
  }
}

export function extractSha256Digest(asset) {
  if (typeof asset?.digest !== "string") return null;
  const match = SHA256_DIGEST_RE.exec(asset.digest.trim());
  return match ? match[1].toLowerCase() : null;
}

function normalizeArch(arch) {
  if (arch === "aarch64" || arch === "arm64") return "arm64";
  if (arch === "x86_64" || arch === "amd64" || arch === "x64") return "x64";
  return String(arch || "");
}

function assetFormat(name) {
  const lower = String(name || "").toLowerCase();
  if (lower.endsWith(".dmg")) return "dmg";
  if (lower.endsWith(".zip")) return "zip";
  if (lower.endsWith(".exe")) return "exe";
  if (lower.endsWith(".appimage")) return "appimage";
  return null;
}

export function selectReleaseAsset(assets, { platform = "darwin", arch = "arm64" } = {}) {
  if (!Array.isArray(assets) || assets.length === 0) return null;
  const wantArch = normalizeArch(arch);
  const scored = [];

  for (const asset of assets) {
    const name = typeof asset?.name === "string" ? asset.name : "";
    const url = typeof asset?.browser_download_url === "string" ? asset.browser_download_url : "";
    if (!name || !isTrustedDownloadUrl(url)) continue;
    const lower = name.toLowerCase();
    const format = assetFormat(lower);

    if (platform === "darwin") {
      if (format !== "dmg" && format !== "zip") continue;
      if (/\b(win32|win64|windows|linux)\b|\.exe$|\.msi$|\.deb$|\.rpm$|\.appimage$/.test(lower)) continue;

      const isArm = /\b(arm64|aarch64|apple-silicon)\b|[-_]arm64\b/.test(lower);
      const isX64 = /\b(x64|x86_64|amd64|intel)\b|[-_]x64\b/.test(lower);
      const isUniversal = /\buniversal\b/.test(lower);
      const isMacNamed = /\b(mac|macos|darwin|osx)\b|[-_]mac[-_]/.test(lower) || format === "dmg";
      if (!isMacNamed) continue;

      if (!isUniversal) {
        if (wantArch === "arm64" && isX64 && !isArm) continue;
        if (wantArch === "x64" && isArm && !isX64) continue;
      }

      let score = 0;
      if ((wantArch === "arm64" && isArm) || (wantArch === "x64" && isX64)) score += 100;
      else if (isUniversal) score += 60;
      else if (!isArm && !isX64) score += 30;
      if (format === "dmg") score += 20;
      else if (format === "zip") score += 10;

      scored.push({
        score,
        asset: {
          name,
          url,
          size: Number.isFinite(asset.size) && asset.size > 0 ? asset.size : null,
          format,
          sha256: extractSha256Digest(asset),
        },
      });
    } else if (platform === "win32") {
      if (!/\b(win32|win64|windows)\b|\.exe$|\.msi$/.test(lower)) continue;
      scored.push({
        score: format === "exe" ? 50 : format === "zip" ? 40 : 10,
        asset: {
          name,
          url,
          size: Number.isFinite(asset.size) && asset.size > 0 ? asset.size : null,
          format: format || "other",
          sha256: extractSha256Digest(asset),
        },
      });
    } else if (platform === "linux") {
      if (!/\blinux\b|\.appimage$|\.deb$|\.rpm$/.test(lower)) continue;
      scored.push({
        score: format === "appimage" ? 50 : 20,
        asset: {
          name,
          url,
          size: Number.isFinite(asset.size) && asset.size > 0 ? asset.size : null,
          format: format || "other",
          sha256: extractSha256Digest(asset),
        },
      });
    }
  }

  if (scored.length === 0) return null;
  scored.sort((a, b) => b.score - a.score);
  return scored[0].asset;
}

function publishedTimeMs(release) {
  const raw = release?.published_at || release?.created_at;
  if (typeof raw !== "string" || !raw) return Number.NaN;
  return Date.parse(raw);
}

export function selectUpdateRelease(releases, {
  currentVersion,
  platform = "darwin",
  arch = "arm64",
  repo = DEFAULT_GITHUB_REPO,
  skippedVersion = "",
} = {}) {
  const current = parseSemver(currentVersion);
  if (!current || !Array.isArray(releases)) return null;

  // If the current version itself is listed on GitHub, note its publication time so older superseded tags
  // (e.g. a historical v0.3.6 published before a reset v0.3.1 release) are never falsely offered as "newer".
  let currentPublishedMs = Number.NaN;
  for (const release of releases) {
    if (!release || release.draft || release.prerelease) continue;
    const parsed = parseSemver(release.tag_name);
    if (parsed && compareSemver(parsed, current) === 0) {
      const ms = publishedTimeMs(release);
      if (Number.isFinite(ms)) {
        currentPublishedMs = Number.isFinite(currentPublishedMs) ? Math.max(currentPublishedMs, ms) : ms;
      }
    }
  }

  const candidates = [];
  for (const release of releases) {
    if (!release || release.draft || release.prerelease) continue;
    const parsed = parseSemver(release.tag_name);
    if (!parsed) continue;
    if (!sameGeneration(parsed, current)) continue;
    if (compareSemver(parsed, current) <= 0) continue;

    const ms = publishedTimeMs(release);
    if (Number.isFinite(currentPublishedMs) && Number.isFinite(ms) && ms < currentPublishedMs) {
      continue;
    }

    const asset = selectReleaseAsset(release.assets, { platform, arch });
    if (platform === "darwin" && !asset) continue;

    candidates.push({ release, parsed, ms, asset });
  }

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => {
    const ver = compareSemver(b.parsed, a.parsed);
    if (ver !== 0) return ver;
    const aMs = Number.isFinite(a.ms) ? a.ms : 0;
    const bMs = Number.isFinite(b.ms) ? b.ms : 0;
    return bMs - aMs;
  });

  const best = candidates[0];
  const tagName = typeof best.release.tag_name === "string" ? best.release.tag_name : `v${best.parsed.normalized}`;
  const releaseUrl = typeof best.release.html_url === "string" && isTrustedDownloadUrl(best.release.html_url)
    ? best.release.html_url
    : `https://github.com/${repo}/releases/tag/${encodeURIComponent(tagName)}`;

  return {
    version: best.parsed.normalized,
    tagName,
    name: typeof best.release.name === "string" && best.release.name.trim()
      ? best.release.name.trim()
      : `OpenClaude Desktop ${best.parsed.normalized}`,
    notes: typeof best.release.body === "string" ? best.release.body.trim() : "",
    publishedAt: typeof best.release.published_at === "string" ? best.release.published_at : null,
    releaseUrl,
    asset: best.asset,
    skipped: Boolean(skippedVersion && parseSemver(skippedVersion)?.normalized === best.parsed.normalized),
  };
}

export function resolveMacAppTarget({ execPath, isPackaged, platform = "darwin", applicationsDir = "/Applications" } = {}) {
  if (platform !== "darwin") {
    return { canAutoReplace: false, reason: "unsupported-platform", targetPath: null, translocated: false };
  }
  if (!isPackaged) {
    return { canAutoReplace: false, reason: "dev-build", targetPath: null, translocated: false };
  }
  if (typeof execPath !== "string" || !execPath) {
    return { canAutoReplace: false, reason: "unknown-exec-path", targetPath: null, translocated: false };
  }
  const normalized = execPath.replace(/\\/g, "/");
  const marker = ".app/Contents/MacOS/";
  const idx = normalized.indexOf(marker);
  if (idx <= 0) {
    return { canAutoReplace: false, reason: "not-in-app-bundle", targetPath: null, translocated: false };
  }
  const bundlePath = normalized.slice(0, idx + 4);
  if (bundlePath.includes("/AppTranslocation/") || bundlePath.startsWith("/Volumes/")) {
    return {
      canAutoReplace: true,
      reason: null,
      targetPath: `${applicationsDir.replace(/\/+$/, "")}/${APP_BUNDLE_NAME}`,
      translocated: true,
    };
  }
  return {
    canAutoReplace: true,
    reason: null,
    targetPath: bundlePath,
    translocated: false,
  };
}

export function parseHdiutilMountPoint(plistXml) {
  if (typeof plistXml !== "string" || !plistXml) return null;
  const match = /<key>mount-point<\/key>\s*<string>([^<]+)<\/string>/i.exec(plistXml);
  if (!match) return null;
  return match[1]
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .trim() || null;
}

export function shellQuote(value) {
  return `'${String(value).replace(/'/g, `'\\''`)}'`;
}

// Escape a string for inclusion inside an AppleScript double-quoted string literal.
function appleScriptEscape(value) {
  return String(value).replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

export function buildMacSwapScript({
  pid,
  stagedAppPath,
  targetAppPath,
  stagingDir,
  logPath,
  openCommand = "/usr/bin/open",
  waitTimeoutSeconds = 60,
}) {
  if (!Number.isInteger(pid) || pid <= 0) throw new Error("Invalid pid for swap script.");
  if (!stagedAppPath || !targetAppPath) throw new Error("Missing staged or target app path.");
  if (!targetAppPath.endsWith(".app") || targetAppPath === "/.app") {
    throw new Error("Refusing to target a non-.app path.");
  }

  const targetDir = targetAppPath.slice(0, targetAppPath.lastIndexOf("/")) || "/";
  const targetBase = targetAppPath.slice(targetAppPath.lastIndexOf("/") + 1);
  const tmpSibling = `${targetDir}/.${targetBase}.new.${pid}`;
  const backupSibling = `${targetDir}/.${targetBase}.backup.${pid}`;

  // Build the privileged fallback shell command (exact same atomic swap, without relaunch so `open` runs as normal user).
  const privilegedSwapCmd = [
    "set -e",
    `rm -rf ${shellQuote(tmpSibling)} ${shellQuote(backupSibling)}`,
    `mkdir -p ${shellQuote(targetDir)}`,
    `/usr/bin/ditto ${shellQuote(stagedAppPath)} ${shellQuote(tmpSibling)}`,
    `/usr/bin/xattr -dr com.apple.quarantine ${shellQuote(tmpSibling)} 2>/dev/null || true`,
    `if [ -e ${shellQuote(targetAppPath)} ]; then mv ${shellQuote(targetAppPath)} ${shellQuote(backupSibling)}; fi`,
    `if ! mv ${shellQuote(tmpSibling)} ${shellQuote(targetAppPath)}; then`,
    `  if [ -e ${shellQuote(backupSibling)} ]; then mv ${shellQuote(backupSibling)} ${shellQuote(targetAppPath)} || true; fi`,
    "  exit 1",
    "fi",
    `rm -rf ${shellQuote(backupSibling)}`,
  ].join("; ");

  const lines = [
    "#!/bin/sh",
    "set -u",
    `PID=${pid}`,
    `STAGED_APP=${shellQuote(stagedAppPath)}`,
    `TARGET_APP=${shellQuote(targetAppPath)}`,
    `TARGET_DIR=${shellQuote(targetDir)}`,
    `TMP_APP=${shellQuote(tmpSibling)}`,
    `BACKUP_APP=${shellQuote(backupSibling)}`,
    `STAGING_DIR=${shellQuote(stagingDir || "")}`,
    `LOG_PATH=${shellQuote(logPath || "/tmp/openclaude-auto-update.log")}`,
    `OPEN_CMD=${shellQuote(openCommand)}`,
    `MAX_TICKS=${Math.max(5, Math.round(waitTimeoutSeconds * 5))}`,
    "",
    'mkdir -p "$(dirname "$LOG_PATH")" 2>/dev/null || true',
    'exec >>"$LOG_PATH" 2>&1',
    'echo "[auto-update] $(date -u +%Y-%m-%dT%H:%M:%SZ) Starting update helper for PID=$PID target=$TARGET_APP"',
    "",
    "cleanup() {",
    '  rm -f "$0" 2>/dev/null || true',
    "}",
    "trap cleanup EXIT",
    "",
    "# Wait for OpenClaude Desktop to exit cleanly",
    "tick=0",
    'while kill -0 "$PID" 2>/dev/null; do',
    '  tick=$((tick + 1))',
    '  if [ "$tick" -ge "$MAX_TICKS" ]; then',
    '    echo "[auto-update] Timed out waiting for PID=$PID to exit; aborting."',
    "    exit 1",
    "  fi",
    "  sleep 0.2",
    "done",
    "",
    'if [ ! -f "$STAGED_APP/Contents/Info.plist" ]; then',
    '  echo "[auto-update] Staged app missing Info.plist: $STAGED_APP"',
    "  exit 1",
    "fi",
    "",
    "swap_direct() {",
    '  rm -rf "$TMP_APP" "$BACKUP_APP"',
    '  mkdir -p "$TARGET_DIR"',
    '  /usr/bin/ditto "$STAGED_APP" "$TMP_APP"',
    '  /usr/bin/xattr -dr com.apple.quarantine "$TMP_APP" 2>/dev/null || true',
    '  if [ -e "$TARGET_APP" ]; then',
    '    mv "$TARGET_APP" "$BACKUP_APP"',
    "  fi",
    '  if ! mv "$TMP_APP" "$TARGET_APP"; then',
    '    echo "[auto-update] Swap failed; restoring previous bundle"',
    '    if [ -e "$BACKUP_APP" ]; then mv "$BACKUP_APP" "$TARGET_APP" || true; fi',
    '    rm -rf "$TMP_APP" || true',
    "    return 1",
    "  fi",
    '  rm -rf "$BACKUP_APP" || true',
    "  return 0",
    "}",
    "",
    "NEED_ADMIN=0",
    'if [ ! -w "$TARGET_DIR" ]; then NEED_ADMIN=1; fi',
    'if [ -e "$TARGET_APP" ] && [ ! -w "$TARGET_APP" ]; then NEED_ADMIN=1; fi',
    "",
    'if [ "$NEED_ADMIN" -eq 0 ]; then',
    '  echo "[auto-update] Performing direct atomic replacement in $TARGET_DIR"',
    "  if ! swap_direct; then",
    '    echo "[auto-update] Direct replacement failed."',
    "    exit 1",
    "  fi",
    "else",
    '  echo "[auto-update] Target not writable by user; requesting administrator privileges via osascript"',
    `  if ! /usr/bin/osascript -e ${shellQuote(`do shell script "${appleScriptEscape(privilegedSwapCmd)}" with administrator privileges`)}; then`,
    '    echo "[auto-update] Privileged replacement failed or was cancelled."',
    "    exit 1",
    "  fi",
    "fi",
    "",
    'if [ -n "$STAGING_DIR" ] && [ -d "$STAGING_DIR" ]; then',
    '  rm -rf "$STAGING_DIR" 2>/dev/null || true',
    "fi",
    "",
    'echo "[auto-update] Replacement succeeded; relaunching $TARGET_APP"',
    '"$OPEN_CMD" -n "$TARGET_APP" >/dev/null 2>&1 || true',
    "exit 0",
  ];
  return `${lines.join("\n")}\n`;
}

export function shouldShowUpdateCard(state) {
  if (!state || typeof state !== "object") return false;
  if (state.promptOpen) return false;
  const available = state.available;
  if (!available || !available.version) return false;

  // Active download / verification / ready states always stay visible (user explicitly opted in to update).
  if (state.status === "downloading" || state.status === "verifying" || state.status === "ready") {
    return true;
  }

  // Passive "update available" notification respects the user's Settings switch, Skip, and Not now.
  if (state.status !== "available") return false;
  if (state.notificationsEnabled === false) return false;
  if (state.skippedVersion && state.skippedVersion === available.version) return false;
  if (state.dismissedVersion && state.dismissedVersion === available.version) return false;
  return true;
}

export function formatUpdateBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return "";
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}
