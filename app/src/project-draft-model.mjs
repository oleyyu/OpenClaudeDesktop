// Local projects and the composer (artifacts lane, 0.2):
//   - movedDraftMap: the new chat composer's project picker moves the draft being written into the picked project (its
//     own draft key, `<home>:project-<id>`); the key it leaves forgets it — the stashed copy and the stored one — so the
//     same text does not come back there. The live composer keeps the draft and its attachment previews.
//   - projectModeSwitch: on a project's page (no session open), Chat ⇄ Cowork keeps the project: the new draft is a
//     project draft of the other surface and the page stays; Code, or anywhere else, switches as before.
import { clearDraft, forgetDraft } from './composer-draft-store.mjs';

/** The stashed drafts without `leavingKey`; its stored copy is removed from `storage`. Same key: nothing moves. */
export function movedDraftMap(drafts, storage, leavingKey, enteringKey) {
  if (!leavingKey || leavingKey === enteringKey) return drafts;
  forgetDraft(storage, leavingKey);
  return clearDraft(drafts, leavingKey).map;
}

/** {projectId, stay}: the project to keep and whether the Projects page stays, for a switch to `next`. */
export function projectModeSwitch({ next, current = null, section, projectId = null, projects = [] }) {
  const project = !current && section === 'projects' && projectId && (next === 'chat' || next === 'cowork')
    ? projects.find(entry => entry?.id === projectId) ?? null : null;
  return project ? { projectId: project.id, cwd: project.cwd ?? null, stay: true } : { projectId: null, cwd: null, stay: false };
}
