import nodeFs from 'node:fs';
import nodeOs from 'node:os';
import nodePath from 'node:path';

// Bugcheck #39: which folder the Cowork VM may mount as its work folder. The VM mounts that folder read-write as a
// whole (provision.mjs guestWorkspace) and can't leave anything inside it out, so a folder that is, is inside, or holds
// a protected location is refused. 0.1 has no folder policy of its own (0.3's folder-policy.mjs judgeFolder / carveGrant
// / vmMountRefusal); this is the part of it the VM needs, with the same location lists (official XK / ZK / nq / vni /
// bni) and sentences. 0.1 difference: Cowork's default folder (main.cjs surface-workspace, <userData>/workspaces/cowork)
// and a scheduled task's scratch folder (local-routines.mjs, <userData>/scheduled-tasks/<id>) live in the app's data,
// so the folders below those two stay usable; the rest of the app's data (config, thread files, CLI state) does not.
// A symbolic link is judged by both its spelling and its real path (the mount follows it).

// System locations (official XK).
export const PROTECTED_HOST_ROOTS = Object.freeze(['/etc', '/private/etc', '/usr', '/bin', '/sbin', '/lib', '/lib64', '/boot', '/dev', '/proc', '/sys', '/run', '/var/run', '/private/var/run', '/var/backups', '/var/spool', '/var/mail', '/var/db', '/private/var/db', '/System', '/Library', '/Applications', '/.vol', '/.file', '/.nofollow', '/.resolve']);
// Parents that are never one folder to hand over: only the folder itself, its subfolders are fine (official ZK).
export const PROTECTED_PARENTS = Object.freeze(['/home', '/Users', '/root', '/var/root', '/private/var/root', '/Volumes', '/mnt', '/media', '/net', '/var', '/private/var', '/opt', '/var/log', '/private/var/log', '/var/lib', '/tmp', '/private/tmp', '/var/tmp', '/private/var/tmp', /^\/(?:private\/)?var\/folders\/[^/]+\/[^/]+\/[^/]+$/i]);
// System folders that mark another volume's root as a system disk (official nq).
export const SYSTEM_DISK_MARKERS = Object.freeze(['etc', 'usr', 'System', 'Library']);
// Credential, persistence and agent-config folders under the home folder (official vni / bni), plus the cores' own
// config folders (~/.codex holds auth.json), which the official list has no counterpart for.
export const HOME_PROTECTED_DIRS = Object.freeze(['.ssh', '.aws', '.gnupg', '.kube', '.docker', '.claude', '.codex', '.config/gcloud', '.config/gh', '.config/powershell', 'Library/Keychains', 'Library/LaunchAgents', 'Library/LaunchDaemons', 'Library/Application Support', 'Library/Cookies']);
// The app-data folders Cowork works in (see above).
export const APP_WORK_DIRS = Object.freeze(['workspaces', 'scheduled-tasks']);

// i18n keys (zh-CN in i18n/zh-CN/surfaces.mjs).
export const MOUNT_MESSAGES = Object.freeze({
  userData: 'Cannot mount a folder that is, or is inside, the app’s own data.',
  protected: 'Directory "{path}" is, or is inside, a protected host location ({root}) and cannot be mounted.',
  vmCarve: 'Folder "{path}" contains protected locations (system, credential or app data) that the Cowork VM can’t keep out. Choose a folder inside it.',
});

const refusal = (code, text, values = {}) => ({ code, text, values, message: text.replace(/\{(\w+)\}/g, (match, key) => values[key] ?? match) });

/**
 * null when the Cowork VM may mount `dir` read-write, else { code, text, values, message } (`text` + `values` are the
 * i18n key and its placeholders; `message` is the English sentence). `userData` is the app's data folder.
 */
export async function vmMountRefusal(dir, { userData, home = nodeOs.homedir(), platform = process.platform, fs = nodeFs.promises } = {}) {
  const fold = platform === 'darwin' || platform === 'win32' ? value => value.toLowerCase() : value => value;
  const clean = value => { const resolved = nodePath.resolve(value); return resolved.length > 1 ? resolved.replace(/\/+$/, '') : resolved; };
  const real = async value => { try { return clean(await fs.realpath(value)); } catch { return clean(value); } };
  const spellings = async value => value ? [...new Set([clean(value), await real(value)])] : [];
  const within = (candidate, root) => { const a = fold(candidate), b = fold(root); return a === b || a.startsWith(b === '/' ? '/' : `${b}/`); };
  const canonical = await real(dir);
  const forms = [...new Set([clean(dir), canonical])];
  const inside = root => forms.some(form => within(form, root));
  const holds = root => forms.some(form => within(root, form));
  const homes = await spellings(home), data = await spellings(userData);
  const homeProtected = homes.flatMap(base => HOME_PROTECTED_DIRS.map(name => ({ path: nodePath.join(base, name), shown: `~/${name}` })));

  const host = PROTECTED_HOST_ROOTS.find(inside);
  if (host) return refusal('protected', MOUNT_MESSAGES.protected, { path: canonical, root: host });
  // The app's data sits in ~/Library/Application Support, so its work folders are decided before the home list.
  // Decided by the real path: a link in a work folder that points elsewhere is judged by the checks below.
  if (data.some(root => within(canonical, root))) {
    const work = data.flatMap(base => APP_WORK_DIRS.map(name => nodePath.join(base, name)));
    return work.some(root => within(canonical, root) && fold(canonical) !== fold(root)) ? null : refusal('user_data', MOUNT_MESSAGES.userData);
  }
  const own = homeProtected.find(entry => inside(entry.path));
  if (own) return refusal('protected', MOUNT_MESSAGES.protected, { path: canonical, root: own.shown });
  const parent = PROTECTED_PARENTS.find(entry => forms.some(form => typeof entry === 'string' ? fold(form) === fold(entry) : entry.test(form)));
  if (parent) return refusal('protected', MOUNT_MESSAGES.protected, { path: canonical, root: typeof parent === 'string' ? parent : nodePath.dirname(canonical) });
  if ([...PROTECTED_HOST_ROOTS, ...homes, ...homeProtected.map(entry => entry.path), ...data].some(holds))
    return refusal('protected_inside', MOUNT_MESSAGES.vmCarve, { path: canonical });
  // Another disk's root that carries a system (a bootable volume) holds the same protected folders.
  if (/^\/Volumes\/[^/]+$/i.test(canonical)) {
    for (const name of SYSTEM_DISK_MARKERS) {
      if (await fs.stat(nodePath.join(canonical, name)).then(stat => stat.isDirectory(), () => false))
        return refusal('protected_inside', MOUNT_MESSAGES.vmCarve, { path: canonical });
    }
  }
  return null;
}
