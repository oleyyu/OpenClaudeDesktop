import nodeFs from 'node:fs';
import path from 'node:path';

// What a turn made in an outputs folder: a snapshot when the turn starts, the new or changed files when it ends. The
// VM engine's folder is <the user's folder>/outputs, which keeps every earlier task's files, so a turn's files have to
// be found among any number of old ones. Both scans run synchronously in the main process, so their work is bounded
// (about 35 ms on an M3 at the limits; 2 ms for 500 files):
//   - at most SCAN_ENTRIES directory entries are read (names only: no lstat), level by level with the names sorted, so
//     the same tree always gives the same answer and a deep dump cannot hide the files above it;
//   - at most SCAN_STATS lstat calls go to the folders opened and then to fingerprints (size:mtime) of the first files;
//     a file past that budget is known by name alone: found when it is new, not when it is rewritten in place;
//   - one turn reports at most MAX_DELIVERABLES files.
// No link is followed: a link is neither opened as a folder nor reported as a file.
export const SCAN_DEPTH = 4;
export const SCAN_ENTRIES = 20_000;
export const SCAN_STATS = 5000;
export const MAX_DELIVERABLES = 500;

/** At most limit entries of a real folder (not a link to one), sorted by name; none for anything else. */
function entriesOf(folder, limit, fs) {
  let handle;
  try {
    if (!fs.lstatSync(folder).isDirectory()) return [];
    handle = fs.opendirSync(folder, { bufferSize: 1024 });
    const entries = [];
    for (let entry; entries.length < limit && (entry = handle.readSync());) entries.push(entry);
    return entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  } catch { return []; } finally { try { handle?.closeSync(); } catch { /* closed with the read that failed */ } }
}

/** The regular files under dir by name, in scan order, and the lstat budget the folders left for fingerprints. */
function listed(dir, fs) {
  const files = [];
  let entries = 0, folders = 0, level = [dir];
  for (let depth = 0; depth <= SCAN_DEPTH; depth++) {
    const below = [];
    for (const folder of level) {
      if (entries >= SCAN_ENTRIES || folders >= SCAN_STATS) return { files, budget: SCAN_STATS - folders };
      folders++;
      for (const entry of entriesOf(folder, SCAN_ENTRIES - entries, fs)) {
        entries++;
        const file = path.join(folder, entry.name);
        if (entry.isDirectory()) below.push(file);
        else if (entry.isFile()) files.push(file);
      }
    }
    level = below;
  }
  return { files, budget: SCAN_STATS - folders };
}

/** size:mtime of a regular file; '' for anything else (a link put in its place, a file removed meanwhile). */
function fingerprint(file, fs) {
  try { const stat = fs.lstatSync(file); return stat.isFile() ? `${stat.size}:${stat.mtimeMs}` : ''; } catch { return ''; }
}

/** The files under dir (bounded, links not followed): path → size:mtime, or '' for a file known by name alone. */
export function snapshot(dir, { fs = nodeFs } = {}) {
  const files = new Map();
  if (typeof dir !== 'string' || !dir) return files;
  let { files: names, budget } = listed(dir, fs);
  for (const file of names) files.set(file, budget-- > 0 ? fingerprint(file, fs) : '');
  return files;
}

/** The files under dir that are new or changed since baseline (a snapshot), as deliverables ({ path, title }). */
export function changed(dir, baseline = new Map(), { fs = nodeFs } = {}) {
  const found = [];
  if (typeof dir !== 'string' || !dir) return found;
  for (const file of listed(dir, fs).files) {
    const known = baseline.get(file);
    if (known === '') continue; // There before the turn and never fingerprinted: not read again.
    const now = fingerprint(file, fs);
    if (!now || now === known) continue;
    found.push({ path: file, title: path.basename(file) });
    if (found.length >= MAX_DELIVERABLES) break;
  }
  return found;
}

// The VM engine (session-service.mjs): only the task's dedicated output folder.
export const outputSnapshot = cwd => snapshot(path.join(cwd, 'outputs'));
export const changedOutputs = (cwd, baseline) => changed(path.join(cwd, 'outputs'), baseline);
