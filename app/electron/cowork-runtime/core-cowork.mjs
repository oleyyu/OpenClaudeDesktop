// w13-coworkfn-engine (research/w13-coworkfn.md §3, cwf-04/05/06/08): a Cowork session on the connected core (the
// official 3P host loop, engine-policy.mjs LOCAL_CORE_ENGINE).
//
// Storage (O-6/O-7, index.chunk-Dl8NPgw7.js sessionDirPaths `outputsDir: (0, W.join)(e, "outputs")`, `hostProcessCwd`
// "host-cwd", ".claude"): every session gets <userData>/cowork-sessions/<storageId>/{outputs,host-cwd,.claude}, owned by
// the app (0700, no symbolic link anywhere on the way, checked with realpath like provision.mjs guestWorkspace). The
// core's thread runs in host-cwd; the folders the user connected are its other writable roots and are listed in the
// system prompt (surface-policy.mjs coworkInstructions).
//
// decorateCoworkStart / decorateCoworkTurn change the core request in main.cjs requestRpc (thread/start of a Cowork
// session, then each turn/start: the folders may grow between turns, w13-coworkfn-folders). A workspace-write sandbox
// gets exactly host-cwd, outputs and the connected folders; a Codex permission profile that replaced it gives way to
// that sandbox (Cowork's boundary is the folder grant, not the Code profile); read-only and Bypass stay as asked
// (approvals: w13-coworkfn-approvals). On a core with no command sandbox a Cowork session only asks
// (approval-policy.mjs clampCoworkRequest, main.cjs requestRpc); on a sandboxed core a Bypass request is still checked
// like any other (main.cjs validateBypassRequest).
//
// w13-close-main-process: keepCoworkPrompt puts the Cowork prompt back after the user's global instructions replaced
// the developer instructions (instructions-service.cjs, a custom system prompt is the whole prompt), as the official 3P
// session keeps its recorded system prompt (O-15); removeCoworkStorage drops a session's storage when its thread/start
// failed or the session was deleted (closeout coworkfn-engine-01/02).
//
// decorateCoworkResume / keepCoworkResume: a resumed session keeps that prompt. The renderer resumes with no developer
// instructions and the core keeps the ones it has; but what main adds to a Cowork resume — the project's instructions,
// memory and project knowledge (local-projects.mjs, chat-context.mjs), the user's own instructions on a core without
// customization (instructions-service.cjs) — went out as the developer instructions by itself, and a core takes
// developerInstructions as the whole text (opencode-bridge index.js applyParams): after the first resume the Cowork
// prompt was gone and the last part of the system prompt had changed (every later request missed the prompt cache).
// The resume is decorated in the start's order, so it carries the start's text while the session's memory, project and
// folders are the same; a resume with nothing else to say still sends no developer instructions.
//
// vmRequestRefusal: what a request for a Cowork VM session (cw-…) answers when the VM engine isn't the one in use. The
// session stays readable, renamable, archivable and deletable; continuing it is refused with the official O-5 sentence
// (Dl8 `throw Error("This session can't continue: …")`).
import nodeFs from 'node:fs';
import nodePath from 'node:path';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { coworkInstructions, surfaceInstructions } from '../surface-policy.mjs';
import { LOCAL_CORE_ENGINE, VM_ENGINE } from './engine-policy.mjs';
import { t } from '../i18n/index.mjs';

const require = createRequire(import.meta.url);
const fsPaths = require('../fs-paths.cjs');
const pathApi = (platform = process.platform) => (platform === 'win32' ? nodePath.win32 : nodePath.posix);
const stripPrefix = (value, platform = process.platform) => (platform === 'win32' ? fsPaths.stripWinExtendedPrefix(value) : value);

export const COWORK_STORAGE_DIR = 'cowork-sessions';
export const STORAGE_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

// index.chunk-Dl8NPgw7.js (O-5), word for word.
export const VM_SESSION_REFUSAL = "This session can't continue: it was created to run inside the VM sandbox, which this deployment no longer uses. Start a new session.";
export const HOST_SESSION_REFUSAL = 'This session was created before your organization required the VM sandbox. It cannot be resumed under the current policy. Start a new session.';
// Local: a new session asked for the VM engine where it isn't in use.
export const VM_UNAVAILABLE = "The Cowork VM runtime isn't available on this computer.";
export const STORAGE_NOT_OWNED = 'Cowork session storage must be app-owned.';
// Bugcheck #30/#31: the Cowork files folder is missing (its disk unplugged, a folder above it renamed) or can't be
// written: said with the place to fix it instead of the raw errno (createCoworkStorage, before any session exists).
export const COWORK_FILES_UNAVAILABLE = 'Cowork can’t use its files folder ({path}). Make sure it’s available and writable, or choose another folder in Settings › Code › Cowork files.';
const STORAGE_ERRNO = new Set(['ENOENT', 'ENOTDIR', 'EACCES', 'EPERM', 'EROFS', 'ENOSPC', 'EDQUOT', 'ELOOP', 'EIO']);

// w13-coworkui-settings (cwui-40): Settings › Cowork › Cowork files › Change moves the storage root. The official keeps the
// chosen folder in its app state (index.chunk-jPKPzV-P.js btn: `J_("coworkUserFilesPath",e)`, read back by ytn); here a
// pointer file in the app data folder (which no grant reaches: folder-policy.mjs user_data) holds { root, previous }:
// root is the canonical folder the files were copied to, previous the roots they were copied from, whose files stay
// ("Your existing files will remain in {previousLocation}") and stay protected like the current root.
export const COWORK_FILES_POINTER = 'cowork-files-root.json';
const usableRoot = (value, platform = process.platform) => typeof value === 'string' && value && !value.includes('\0') && pathApi(platform).isAbsolute(value);
/** The pointer's { root, previous } (read synchronously, as each root lookup does), or null without a usable one. */
export function readCoworkFilesPointer(userData, { fs = nodeFs, platform = process.platform } = {}) {
  const p = pathApi(platform);
  try {
    const value = JSON.parse(fs.readFileSync(p.join(p.resolve(userData), COWORK_FILES_POINTER), 'utf8'));
    if (!usableRoot(value?.root, platform)) return null;
    return { root: p.resolve(value.root), previous: (Array.isArray(value.previous) ? value.previous : []).filter(dir => usableRoot(dir, platform)).map(dir => p.resolve(dir)) };
  } catch { return null; }
}
/** The default root, <userData>/cowork-sessions. */
export const defaultCoworkStorageRoot = (userData, { platform = process.platform } = {}) => {
  const p = pathApi(platform);
  return p.join(p.resolve(userData), COWORK_STORAGE_DIR);
};
export const coworkStorageRoot = (userData, options) => readCoworkFilesPointer(userData, options)?.root ?? defaultCoworkStorageRoot(userData, options);
/** Every root Cowork's storage has had: the current one, the default one and the ones files were copied from. */
export function coworkStorageRoots(userData, options) {
  const pointer = readCoworkFilesPointer(userData, options);
  const def = defaultCoworkStorageRoot(userData, options);
  return [...new Set([pointer?.root ?? def, def, ...(pointer?.previous ?? [])])];
}
/** An entry Cowork itself keeps in a storage root (a session folder) or one a file system adds (.DS_Store, .localized). */
const coworkEntry = name => STORAGE_ID.test(name) || name.startsWith('.');
/**
 * Bugcheck #32: what of the storage roots is Cowork's own and stays protected (folder-policy.mjs: never granted, carved out
 * of a wider grant). A root that holds only Cowork's session folders, a missing root and one that can't be read (fails
 * closed) are protected whole; a root that is a user's folder too (Change once took ~/Documents itself) protects only the
 * session folders in it, so the user's other folders there stay usable — the current root and a previous one alike.
 */
export function coworkProtectedRoots(userData, { fs = nodeFs, platform = process.platform } = {}) {
  const p = pathApi(platform);
  return [...new Set(coworkStorageRoots(userData, { fs, platform }).flatMap(root => {
    let names;
    try { names = fs.readdirSync(root); } catch { return [root]; }
    return names.every(coworkEntry) ? [root] : names.filter(name => STORAGE_ID.test(name)).map(name => p.join(root, name));
  }))];
}
/** Whether root still holds a Cowork session folder (or can't be told: missing or unreadable). */
function holdsCoworkFiles(root, fs) {
  try { return fs.readdirSync(root).some(name => STORAGE_ID.test(name)); } catch { return true; }
}
/**
 * Points the storage at root (the official JJ = btn after the copy): written to a temporary file, then renamed over the
 * pointer, the old root joining previous. Throws when the write fails (the caller retries once, as migrate does).
 */
export async function writeCoworkFilesPointer(userData, root, { fs = nodeFs.promises, platform = process.platform } = {}) {
  const p = pathApi(platform);
  if (!usableRoot(root, platform)) throw new Error('Invalid Cowork files folder.');
  const base = p.resolve(userData), file = p.join(base, COWORK_FILES_POINTER), next = p.resolve(root);
  const current = coworkStorageRoots(userData, { platform });
  // A previous root that no longer holds any session folder (emptied by the user) has nothing left to protect: it leaves
  // the list (bugcheck #32), so a folder once used for the files is not refused forever.
  const defaultRoot = defaultCoworkStorageRoot(userData, { platform });
  const previous = current.filter(dir => !fsPaths.sameHostPath(dir, next, { platform }) && !fsPaths.sameHostPath(dir, defaultRoot, { platform }) && holdsCoworkFiles(dir, nodeFs));
  const temporary = `${file}.${randomUUID()}.tmp`;
  await fs.writeFile(temporary, `${JSON.stringify({ root: next, previous }, null, 2)}\n`, { mode: 0o600 });
  try { await fsPaths.renameRetry(temporary, file, { platform, rename: (a, b) => fs.rename(a, b) }); } catch (error) { await fs.rm(temporary, { force: true }).catch(() => {}); throw error; }
  return next;
}

/** The session's storage paths; storageId is the UUID createCoworkStorage made. */
export function coworkStoragePaths(userData, storageId, { platform = process.platform } = {}) {
  if (typeof storageId !== 'string' || !STORAGE_ID.test(storageId)) throw new Error('Unknown Cowork session storage.');
  const p = pathApi(platform);
  const root = p.join(coworkStorageRoot(userData, { platform }), storageId);
  return { id: storageId, root, outputs: p.join(root, 'outputs'), hostCwd: p.join(root, 'host-cwd'), claude: p.join(root, '.claude') };
}

/** Whether dir is Cowork's own storage (or inside it): never a folder to grant (O-20, w13-coworkfn-folders). */
export function insideCoworkStorage(dir, userData, { platform = process.platform } = {}) {
  if (typeof dir !== 'string' || !dir) return false;
  const p = pathApi(platform);
  const resolved = p.resolve(stripPrefix(String(dir), platform));
  return coworkProtectedRoots(userData, { platform }).some(root => fsPaths.pathInside(root, resolved, { platform }));
}

/**
 * The storage id of the session whose host-cwd dir is (the folder its thread runs in on the connected core), or null:
 * exactly <a storage root>/<storage id>/host-cwd, nothing above or inside it. dir may be the folder as a process
 * reports it (its real path), so a root is matched by its real path too. Reads no session data: the folder is the
 * app's own (createCoworkStorage), made before the session's thread exists.
 */
export function coworkHostCwdStorage(dir, userData, { fs = nodeFs, platform = process.platform } = {}) {
  const p = pathApi(platform);
  if (typeof dir !== 'string' || !dir || dir.includes('\0') || fsPaths.isDevicePath(dir, { platform })) return null;
  const cleanDir = stripPrefix(dir, platform);
  if (!p.isAbsolute(cleanDir) || fsPaths.isUncPath(cleanDir, { platform }) || fsPaths.remotePathRefused(cleanDir, { platform })) return null;
  const hostCwd = p.resolve(cleanDir), root = p.dirname(hostCwd), rawId = p.basename(root);
  const leaf = p.basename(hostCwd);
  if (platform === 'win32' ? leaf.toLowerCase() !== 'host-cwd' : leaf !== 'host-cwd') return null;
  const id = platform === 'win32' ? rawId.toLowerCase() : rawId;
  if (!STORAGE_ID.test(id)) return null;
  const base = p.dirname(root);
  if (fsPaths.isUncPath(base, { platform }) || fsPaths.remotePathRefused(base, { platform })) return null;
  const real = folder => {
    const fn = platform === 'win32' ? (fs.realpathSync?.native || fs.realpathSync) : fs.realpathSync;
    try { return stripPrefix(fn(folder), platform); } catch { return stripPrefix(folder, platform); }
  };
  const baseReal = real(base);
  const roots = coworkStorageRoots(userData, { fs, platform }).map(candidate => stripPrefix(candidate, platform));
  return roots.some(candidate => {
    const candidateReal = real(candidate);
    return fsPaths.sameHostPath(candidate, base, { platform })
      || fsPaths.sameHostPath(candidateReal, base, { platform })
      || fsPaths.sameHostPath(candidate, baseReal, { platform })
      || fsPaths.sameHostPath(candidateReal, baseReal, { platform });
  }) ? id : null;
}

// One app-owned folder: created 0700 when missing, never a link, and its real path is its parent's real path + name.
// keepMode: a folder the user chose for the files (a moved root) keeps its own mode, as the official leaves a custom
// root's (index.chunk-jPKPzV-P.js Etn chmods only the home and fallback roots).
async function ownedDir(dir, parentReal, fs, { fresh = false, keepMode = false, platform = process.platform } = {}) {
  const p = pathApi(platform);
  try { await fs.mkdir(dir, { mode: 0o700 }); }
  catch (error) { if (fresh || error?.code !== 'EEXIST') throw error; }
  const stat = await fs.lstat(dir);
  if (stat.isSymbolicLink() || !stat.isDirectory()) throw new Error(STORAGE_NOT_OWNED);
  const realFn = platform === 'win32' ? (fs.realpath?.native || fs.realpath) : fs.realpath;
  const real = stripPrefix(await realFn(dir), platform);
  const expected = p.join(stripPrefix(parentReal, platform), p.basename(dir));
  if (!fsPaths.sameHostPath(real, expected, { platform })) throw new Error(STORAGE_NOT_OWNED);
  if (!keepMode) await fs.chmod(dir, 0o700);
  return real;
}

/** Creates a new session's storage; returns coworkStoragePaths(userData, id). */
export async function createCoworkStorage(userData, { fs = nodeFs.promises, id = randomUUID(), platform = process.platform } = {}) {
  const p = pathApi(platform);
  const paths = coworkStoragePaths(userData, id, { platform });
  // The default root sits in the app data folder; a moved root's parent is wherever the user put it.
  const base = coworkStorageRoot(userData, { platform }), moved = !fsPaths.sameHostPath(base, defaultCoworkStorageRoot(userData, { platform }), { platform });
  const realFn = platform === 'win32' ? (fs.realpath?.native || fs.realpath) : fs.realpath;
  let rootReal;
  try {
    const parentReal = stripPrefix(await realFn(moved ? p.dirname(base) : p.resolve(userData)), platform);
    const baseReal = await ownedDir(base, parentReal, fs, { keepMode: moved, platform });
    rootReal = await ownedDir(paths.root, baseReal, fs, { fresh: true, platform });
  } catch (error) {
    // A root that is gone or can't be written: say where to fix it (Settings › Cowork files), not the errno.
    if (STORAGE_ERRNO.has(error?.code)) throw Object.assign(new Error(t(COWORK_FILES_UNAVAILABLE, { path: base })), { code: 'COWORK_FILES_UNAVAILABLE', cause: error });
    throw error;
  }
  for (const dir of [paths.outputs, paths.hostCwd, paths.claude]) await ownedDir(dir, rootReal, fs, { fresh: true, platform });
  return paths;
}

/**
 * Removes a session's storage (<root>/<storageId>): only a valid storage id, only a real folder directly under the
 * storage root (never a link), recursively. Missing is fine. Returns true when it removed something.
 */
export async function removeCoworkStorage(userData, storageId, { fs = nodeFs.promises, platform = process.platform } = {}) {
  if (typeof storageId !== 'string' || !STORAGE_ID.test(storageId)) return false;
  const p = pathApi(platform);
  const { root } = coworkStoragePaths(userData, storageId, { platform });
  const stat = await fs.lstat(root).catch(() => null);
  if (!stat) return false;
  if (stat.isSymbolicLink() || !stat.isDirectory()) throw new Error(STORAGE_NOT_OWNED);
  const realFn = platform === 'win32' ? (fs.realpath?.native || fs.realpath) : fs.realpath;
  const parentReal = stripPrefix(await realFn(p.dirname(root)), platform);
  const rootReal = stripPrefix(await realFn(root), platform);
  if (!fsPaths.sameHostPath(rootReal, p.join(parentReal, storageId), { platform })) throw new Error(STORAGE_NOT_OWNED);
  await fs.rm(root, { recursive: true, force: true });
  return true;
}

/** Absolute, distinct folder paths (the folder grant itself is w13-coworkfn-folders' judgeFolder). */
export const coworkFolders = (folders, { platform = process.platform } = {}) => {
  const p = pathApi(platform);
  const seen = new Set(), out = [];
  for (const folder of Array.isArray(folders) ? folders : []) {
    if (typeof folder !== 'string' || !folder || folder.includes('\0') || !p.isAbsolute(folder)) continue;
    const resolved = p.resolve(folder);
    const key = fsPaths.winPathKey(resolved, { platform });
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(resolved);
  }
  return out;
};

/** The session's writable roots: its host-cwd, its outputs folder and the connected folders. */
export const coworkWritableRoots = ({ storage, folders = [] }) => [...new Set([storage.hostCwd, storage.outputs, ...coworkFolders(folders)])];

function coworkPrompt(params, storage, folders) {
  const text = coworkInstructions({ outputsDir: storage.outputs, folders });
  const base = surfaceInstructions('cowork'), current = typeof params.developerInstructions === 'string' ? params.developerInstructions : '';
  // The renderer and routine-runner send the base Cowork line (and local-projects.mjs may have added project text).
  params.developerInstructions = current.includes(base) ? current.replace(base, () => text) : [text, current].filter(Boolean).join('\n\n');
}

/**
 * thread/start of a Cowork session on the connected core: cwd = host-cwd, the Cowork system prompt, a workspace-write
 * sandbox. folders: the session's first connected folders (the renderer's chosen folder). Returns { folders }.
 */
export function decorateCoworkStart(params, { storage, folders = [] }) {
  const connected = coworkFolders(folders);
  params.cwd = storage.hostCwd;
  coworkPrompt(params, storage, connected);
  if (params.permissions !== undefined && params.sandbox === undefined) { delete params.permissions; params.sandbox = 'workspace-write'; }
  return { folders: connected };
}

/**
 * After instructions-service decorated a Cowork thread/start: the Cowork prompt (coworkInstructions for this storage and
 * these folders) is in the developer instructions, after whatever the user's instructions put there. Returns params.
 */
export function keepCoworkPrompt(params, { storage, folders = [] }) {
  if (!params || typeof params !== 'object' || !storage?.outputs) return params;
  const text = coworkInstructions({ outputsDir: storage.outputs, folders: coworkFolders(folders) });
  const current = typeof params.developerInstructions === 'string' ? params.developerInstructions : '';
  if (!current.includes(text)) params.developerInstructions = [current, text].filter(Boolean).join('\n\n');
  return params;
}

/**
 * thread/resume of a Cowork session on the connected core, where decorateCoworkStart runs for a thread/start (main.cjs
 * requestRpc: after the project and context text were added, before the user's instructions): the Cowork prompt goes
 * in front of whatever the request's developer instructions hold, as the start put it (coworkPrompt) — for the storage's
 * outputs folder and the session's connected folders now.
 * metadata: config.sessionMetadata; grants(meta, { userData }): the session's connected folders (folder-policy.mjs
 * sessionGrants; without it, the recorded ones). Returns what keepCoworkResume finishes with, or null when the thread is
 * no Cowork session on the connected core (a Code or Chat resume is not touched).
 */
export function decorateCoworkResume(params, { metadata = null, userData = null, grants = null } = {}) {
  const threadId = params && typeof params === 'object' ? params.threadId : null;
  const meta = typeof threadId === 'string' && threadId && metadata && Object.hasOwn(metadata, threadId) ? metadata[threadId] : null;
  const cowork = coreCoworkMetadata(meta);
  if (!cowork || typeof userData !== 'string' || !userData) return null;
  const storage = coworkStoragePaths(userData, cowork.storage);
  const folders = coworkFolders(typeof grants === 'function' ? grants(meta, { userData }) : cowork.folders);
  const had = Object.hasOwn(params, 'developerInstructions'), before = params.developerInstructions;
  coworkPrompt(params, storage, folders);
  // alone: the request came with no developer text (nothing was added to it): the prompt is all there is so far.
  return { storage, folders, text: coworkInstructions({ outputsDir: storage.outputs, folders }), alone: !(typeof before === 'string' && before), had, before };
}

/**
 * After instructions-service decorated the resume, where keepCoworkPrompt runs for a thread/start. A request that still
 * holds nothing but the Cowork prompt goes out as it came, with no developer instructions: the core keeps the prompt it
 * has, and a resume never rewrites it for nothing. Any other has the prompt in it, after the user's own system prompt
 * when that replaced the developer instructions (keepCoworkPrompt). state: decorateCoworkResume's answer. Returns params.
 */
export function keepCoworkResume(params, state) {
  if (!state || !params || typeof params !== 'object') return params;
  if (state.alone && params.developerInstructions === state.text) {
    if (state.had) params.developerInstructions = state.before; else delete params.developerInstructions;
    return params;
  }
  return keepCoworkPrompt(params, { storage: state.storage, folders: state.folders });
}

/** turn/start of a Cowork session on the connected core: cwd = host-cwd and the writable roots recomputed. */
export function decorateCoworkTurn(params, { storage, folders = [], networkAccess = false }) {
  params.cwd = storage.hostCwd;
  const writableRoots = coworkWritableRoots({ storage, folders });
  if (params.permissions !== undefined && params.sandboxPolicy === undefined) {
    delete params.permissions;
    params.sandboxPolicy = { type: 'workspaceWrite', writableRoots, networkAccess: networkAccess === true, excludeTmpdirEnvVar: false, excludeSlashTmp: false };
  } else if (params.sandboxPolicy?.type === 'workspaceWrite') params.sandboxPolicy = { ...params.sandboxPolicy, writableRoots };
  return params;
}

/** The Cowork metadata of a session on the connected core, or null. */
export const coreCoworkMetadata = meta => meta?.surface === 'cowork' && meta.engine === LOCAL_CORE_ENGINE && meta.cowork && typeof meta.cowork === 'object'
  && STORAGE_ID.test(meta.cowork.storage ?? '') ? meta.cowork : null;

/**
 * O-5: whether a session can continue on the engine in use. A VM session off the VM engine gets the first official
 * sentence; a core session under a required VM sandbox (vmRequired, the official requireFullVmSandbox) the second.
 */
export function resumeRefusal(meta, engine, { vmRequired = false } = {}) {
  const sessionEngine = meta?.engine === VM_ENGINE ? VM_ENGINE : meta?.engine === LOCAL_CORE_ENGINE ? LOCAL_CORE_ENGINE : null;
  if (sessionEngine === VM_ENGINE && engine !== VM_ENGINE) return VM_SESSION_REFUSAL;
  if (sessionEngine === LOCAL_CORE_ENGINE && engine === VM_ENGINE && vmRequired) return HOST_SESSION_REFUSAL;
  return null;
}

const VM_CONTINUE = new Set(['thread/start', 'turn/start', 'cowork/rewind']);
/**
 * What a request to the Cowork VM sessions answers instead of running, as { text, values? } for i18n.t, or null.
 * cowork: engine-policy.mjs coworkAvailability's answer (with the engine in use).
 */
export function vmRequestRefusal(method, cowork) {
  if (!VM_CONTINUE.has(method)) return null;
  if (cowork?.status !== 'supported') return cowork?.reasonMessage ?? { text: cowork?.reason ?? VM_UNAVAILABLE };
  if (cowork.engine === VM_ENGINE) return null;
  return { text: method === 'thread/start' ? VM_UNAVAILABLE : resumeRefusal({ engine: VM_ENGINE }, cowork.engine) };
}
