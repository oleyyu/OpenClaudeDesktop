// B32: the session file actions behind the Files pane viewer's outside-root card (2.31226.0 cd2efac6e Gl / tp / pp,
// served in the original by LocalSessions showSessionFileInFolder, suggestFolderForSessionFile and
// addSuggestedFolderForSessionFile: asar index.chunk-CWDSpbbv.js / index.chunk-D5UeOeQn.js resolveSessionFileForReveal,
// suggestFolderFor and the DI/CI/kI folder judge). Local adaptation: the session's folders are its working folder
// plus the additionalFolders kept in its sidebar metadata; there is no managed workspace policy or CLI temp root.
const fs = require("node:fs/promises");
const path = require("node:path");
const os = require("node:os");
const { scopedPath } = require("./files.cjs");
const { isUncPath, pathInside, remotePathRefused, samePath, stripWinExtendedPrefix } = require("./fs-paths.cjs");

const pathApi = (platform = process.platform) => (platform === "win32" ? path.win32 : path.posix);

// SI: control and format characters never name a path we act on.
const UNUSUAL = /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u;
// macOS: exactly as before. Windows: case-insensitive, either separator, a root (C:\\) keeps its one separator.
const within = (child, parent, platform = process.platform) => pathInside(parent, child, { platform });
const insideAny = (child, folders, platform = process.platform) => folders.some((folder) => typeof folder === "string" && folder && within(child, folder, platform));

/**
 * The requested path made absolute against the session's primary folder (requestedPath + resolve). Windows: null for a
 * UNC or device path outside the session's own folders, before anything touches it (an lstat or realpath of
 * \\host\share already authenticates to that host: fs-paths.cjs remotePathRefused). platform: tests only.
 */
function requestedAbsolute(root, filePath, { sessionFolders = [], platform = process.platform } = {}) {
  if (typeof filePath !== "string" || !filePath || filePath.includes("\0") || UNUSUAL.test(filePath)) return null;
  const expanded = filePath === "~" || filePath.startsWith("~/") || (platform === "win32" && filePath.startsWith("~\\")) ? path.join(os.homedir(), filePath.slice(1)) : filePath;
  if (remotePathRefused(expanded, { base: root, roots: [os.homedir(), ...sessionFolders], platform })) return null;
  return path.resolve(root, expanded);
}

/**
 * resolveSessionFileForReveal: a regular file (lstat, so not a link) at the requested path, inside or outside the
 * session folders; its real path, or null. showSessionFileInFolder then shows it and answers true, else false.
 */
async function resolveFileForReveal(root, filePath, { platform = process.platform } = {}) {
  const absolute = requestedAbsolute(root, filePath, { platform });
  if (!absolute) return null;
  // resolveSessionFilePaths first: a file inside the working folder, links resolved and kept inside it.
  const inside = await scopedPath(root, path.relative(root, absolute)).catch(() => null);
  if (inside) return (await fs.stat(inside).catch(() => null))?.isFile() && !UNUSUAL.test(inside) ? inside : null;
  const stat = await fs.lstat(absolute).catch(() => null);
  if (!stat?.isFile()) return null;
  const real = await fs.realpath(absolute).catch(() => null);
  return real && !UNUSUAL.test(real) ? real : null;
}
async function revealSessionFile({ root, filePath, showItemInFolder }) {
  const real = await resolveFileForReveal(root, filePath);
  if (!real) return false;
  showItemInFolder(real);
  return true;
}

// Windows top-level system directories never offered as a session folder (and anything inside OS roots).
const WIN_SYSTEM_SUBTREES = new Set(["windows", "program files", "program files (x86)", "programdata"]);
const WIN_SYSTEM_PARENTS = new Set(["users", "$recycle.bin", "system volume information"]);

// DI (posix, simplified to the local single-machine case): "offer" for a folder the session may be given. Withheld:
// the filesystem/drive/UNC share root, a dot-segment anywhere, a home folder or one of its ancestors, another user's
// home (a direct child of a home's parent), Windows OS roots, and ~/Library (macOS) or AppData. Inside a session
// folder nothing is offered (Oq).
function folderVerdict(folder, { homes, sessionFolders, platform = process.platform }) {
  const p = pathApi(platform);
  if (typeof folder !== "string" || !folder || !p.isAbsolute(folder) || UNUSUAL.test(folder)) return "withhold";
  const clean = platform === "win32" ? stripWinExtendedPrefix(folder) : folder;
  if (isUncPath(clean, { platform })) return "withhold";
  const normalized = p.normalize(clean);
  const parsedRoot = p.parse(normalized).root;
  // Withhold any filesystem, drive, or UNC share root (/, C:\, D:\, \\server\share).
  if (!parsedRoot || samePath(normalized, parsedRoot, { platform }) || p.dirname(normalized) === normalized) return "withhold";
  // Depth segments AFTER the root: D:\Projects -> ["Projects"] (depth 1), C:\Windows -> ["Windows"] (depth 1).
  const relParts = normalized.slice(parsedRoot.length).split(/[\\/]+/).filter(Boolean);
  if (relParts.length === 0 || relParts.some((part) => part.startsWith("."))) return "withhold";
  const lower = (value) => (platform === "linux" ? value : value.toLowerCase());
  const fullPartsOf = (dir) => {
    const norm = p.normalize(platform === "win32" ? stripWinExtendedPrefix(dir) : dir);
    const root = p.parse(norm).root;
    const rest = norm.slice(root.length).split(/[\\/]+/).filter(Boolean);
    return (root && root !== "/" ? [root.replace(/[\\/]+$/, ""), ...rest] : rest).map(lower);
  };
  const own = fullPartsOf(normalized);
  for (const home of homes) {
    if (typeof home !== "string" || !home) continue;
    const homeParts = fullPartsOf(home);
    const prefix = (a, b) => a.length <= b.length && a.every((part, index) => part === b[index]);
    if (prefix(own, homeParts)) return "withhold";
    if (homeParts.length > 1 && own.length === homeParts.length && prefix(homeParts.slice(0, -1), own)) return "withhold";
    if (own.length > homeParts.length && prefix(homeParts, own) && ["library", "appdata", "snap"].includes(own[homeParts.length])) return "withhold";
  }
  if (platform === "win32") {
    const top = relParts[0].toLowerCase();
    if (WIN_SYSTEM_SUBTREES.has(top)) return "withhold";
    if (relParts.length === 1 && WIN_SYSTEM_PARENTS.has(top)) return "withhold";
  }
  if (insideAny(normalized, sessionFolders, platform)) return "withhold";
  // A folder that holds a session folder: never a top-level one (depth <= 1 after root); directly under a home only as
  // a repository root ("probe": the caller checks for .git, as suggestFolderFor's TI/repoRoots do).
  if (!sessionFolders.some((dir) => typeof dir === "string" && dir && within(dir, normalized, platform))) return "offer";
  if (relParts.length <= 1) return "withhold";
  return homes.some((home) => typeof home === "string" && samePath(p.dirname(normalized), home, { platform })) ? "probe" : "offer";
}

/**
 * suggestFolderFor: the folder that holds an outside-root file (CI: the file's own folder) when it may be offered —
 * the file is a regular, single-link file outside every session folder, the folder is a real directory (not a link)
 * whose real path is the same place (kI, allowing macOS's /private alias), and the file really lives in it.
 */
async function suggestFolderForFile({ root, sessionFolders = [], filePath, home = os.homedir(), platform = process.platform }) {
  try {
    const p = pathApi(platform);
    const absolute = requestedAbsolute(root, filePath, { sessionFolders: sessionFolders.filter((folder) => typeof folder === "string"), platform });
    if (!absolute) return null;
    const folders = [root, ...sessionFolders].filter((value) => typeof value === "string" && value);
    const realFolders = [...folders, ...(await Promise.all(folders.map((folder) => fs.realpath(folder).catch(() => null)))).filter(Boolean)];
    if (insideAny(absolute, realFolders, platform)) return null;
    // Windows: the path may be spelled with 8.3 short names (C:\\PROGRA~1); its real path counts too.
    if (platform === "win32") { const realAbsolute = await fs.realpath(absolute).catch(() => null); if (realAbsolute && insideAny(realAbsolute, realFolders, platform)) return null; }
    const realHome = await fs.realpath(home).catch(() => home);
    const homes = realHome === home ? [home] : [home, realHome];
    const folder = p.dirname(absolute);
    const verdict = folder === absolute ? "withhold" : folderVerdict(folder, { homes, sessionFolders: realFolders, platform });
    if (verdict === "withhold") return null;
    if (verdict === "probe" && !(await fs.lstat(p.join(folder, ".git")).catch(() => null))) return null;
    const fileStat = await fs.lstat(absolute).catch(() => null);
    if (!fileStat?.isFile() || fileStat.nlink !== 1) return null;
    const folderStat = await fs.lstat(folder).catch(() => null);
    if (!folderStat?.isDirectory() || folderStat.isSymbolicLink()) return null;
    const realFolder = await fs.realpath(folder), realFile = await fs.realpath(absolute);
    if (!samePath(realFolder, folder, { platform }) && realFolder !== `/private${folder}`) return null;
    if (!within(realFile, realFolder, platform) || insideAny(realFolder, realFolders, platform)) return null;
    if (folderVerdict(realFolder, { homes, sessionFolders: realFolders, platform }) === "withhold") return null;
    return folder;
  } catch { return null; }
}

/** The session folder (other than the working one) that holds an absolute path, with the path relative to it. */
function sessionFolderFor(absolute, sessionFolders = []) {
  for (const folder of sessionFolders) {
    if (typeof folder !== "string" || !path.isAbsolute(folder)) continue;
    if (absolute !== folder && within(absolute, folder)) return { folder, relative: path.relative(folder, absolute) };
  }
  return null;
}

module.exports = { revealSessionFile, resolveFileForReveal, suggestFolderForFile, sessionFolderFor, folderVerdict, requestedAbsolute };
