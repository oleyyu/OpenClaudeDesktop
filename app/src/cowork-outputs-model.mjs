import { itemDeliverables } from './deliverable-records.mjs';

/**
 * The Cowork task panel's Outputs (source-surfaces.jsx SourceCoworkProgress): the files a session's items handed over
 * or changed, in the order they first appeared, without the ones it renamed or deleted since (bugcheck #42).
 *  - `present` / SendUserFile deliverables add their files; a Cowork VM turn's `codeDesktop.outputsRemoved`
 *    (session-service.mjs finish: ./outputs files gone since the turn started) takes files away.
 *  - fileChange items (a routine on the connected core): kind is {type, move_path?} (Codex PatchChangeKind) or a bare
 *    string; a rename lists the new path, not the old one, and a delete takes the file away.
 */
export function coworkOutputs(items = []) {
  const files = new Map();
  const put = (file) => files.set(file.path, file);
  for (const item of items ?? []) {
    for (const file of item?.codeDesktop?.outputsRemoved ?? []) if (typeof file === 'string') files.delete(file);
    for (const file of itemDeliverables(item) ?? []) put(file);
    if (item?.type === 'fileChange' && item.status === 'completed') {
      for (const change of item.changes ?? []) {
        if (!change?.path) continue;
        const kind = typeof change.kind === 'string' ? change.kind : change.kind?.type;
        const movePath = typeof change.kind?.move_path === 'string' && change.kind.move_path ? change.kind.move_path : null;
        if (kind === 'delete' || movePath) files.delete(change.path);
        if (kind !== 'delete') put({ path: movePath ?? change.path });
      }
    }
  }
  return [...files.values()];
}
