// Chat / Cowork sessions in local projects, as menus of this generation (0.3 source-chat-project-popup.jsx and
// source-project-knowledge.jsx SourceChatProjectMenuItems; the official shared-16 yf "Add to project" / "Change project"
// / "Remove from project"):
//   - SourceProjectMenuHost: rendered once by main.jsx; it publishes the window's projects and actions to the menus below
//     (a small store, so the sidebar's menus need no new props) and draws the New project dialog a menu asks for.
//   - SessionProjectMenuItems: the session row / title menu's project submenu (radio rows, "New project…", "No projects
//     yet") and "Remove from project" for a Chat or Cowork session (electron/local-projects.mjs assign / unassign).
//   - ChatComposerProjectItems: the same submenu in the new chat composer's "Project or folder" menu; picking a project
//     there makes the draft a project chat (the chat starts in the project with its instructions and knowledge).
import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { SourceMenu } from './source-menu.jsx';
import { SourceNewProjectDialog } from './source-new-project-dialog.jsx';
import { t } from '../electron/i18n/index.mjs';

const stamp = value => (typeof value === 'number' ? value : Date.parse(value) || 0);
/** The picker's rows: the current project first, then the most recently updated, then by name; the query matches the name. */
export function projectPickerRows({ projects = [], currentProjectId = null, query = '' } = {}) {
  const typed = String(query ?? '').trim().toLowerCase();
  return (Array.isArray(projects) ? projects : [])
    .filter(project => typeof project?.id === 'string' && typeof project.name === 'string' && (!typed || project.name.toLowerCase().includes(typed)))
    .sort((a, b) => (a.id === currentProjectId ? -1 : b.id === currentProjectId ? 1 : 0) || stamp(b.updatedAt) - stamp(a.updatedAt) || a.name.localeCompare(b.name));
}
/** A picked row against the session's project: the current one → remove, another → move there. */
export function projectPick(projectId, currentProjectId) {
  return projectId === currentProjectId ? { action: 'remove', projectId } : { action: 'move', projectId };
}
/** Which sessions can be in a project (local-projects PROJECT_SURFACES). */
export const projectSurface = surface => surface === 'chat' || surface === 'cowork';

// The window's host: { projects, assign(sessionId, projectId), unassign(sessionId, projectId), create(onCreated) }.
let host = null;
const listeners = new Set();
const store = {
  set(value) { host = value; for (const listener of listeners) listener(); },
  subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
  get: () => host,
};
export const projectMenuStore = store;
const useHost = () => useSyncExternalStore(store.subscribe, store.get, store.get);

/**
 * main.jsx: call; projects (config.localProjects); onSidebarState(state) applies main's sidebar snapshot; onError(message).
 */
export function SourceProjectMenuHost({ call, projects = [], onSidebarState, onError }) {
  const [dialog, setDialog] = useState(null);
  // main.jsx passes fresh callbacks every render; the store only changes with the call or the project list.
  const latest = useRef({ onSidebarState, onError });
  latest.current = { onSidebarState, onError };
  useEffect(() => {
    const run = (action, sessionId, projectId) => call('local-projects', { action, id: projectId, threadId: sessionId })
      .then(result => { if (result?.state) latest.current.onSidebarState?.(result.state); return result; })
      .catch(error => { latest.current.onError?.(error.message); });
    store.set({ projects: Array.isArray(projects) ? projects : [],
      assign: (sessionId, projectId) => run('assign', sessionId, projectId),
      unassign: (sessionId, projectId) => run('unassign', sessionId, projectId),
      create: (onCreated, initialName = '') => setDialog({ onCreated, initialName }) });
  }, [call, projects]);
  useEffect(() => () => store.set(null), []);
  return dialog && <SourceNewProjectDialog call={call} initialName={dialog.initialName} onClose={() => setDialog(null)}
    onCreated={async project => { setDialog(null); await dialog.onCreated?.(project); }} />;
}

/** The submenu: rows, "New project…", and (outside it) Remove from project. onPick({action, projectId}); onCreate(). */
// icons: the composer's folder menu draws row icons; the sidebar's session menu (Choice rows) does not.
export function ProjectSubmenu({ projects = [], currentProjectId = null, onPick, onCreate, icons = false, testId = 'move-to-project-trigger' }) {
  const icon = name => (icons ? name : undefined);
  const current = currentProjectId && projects.some(project => project.id === currentProjectId) ? currentProjectId : null;
  const label = current ? t('Change project') : t('Add to project');
  const rows = projectPickerRows({ projects, currentProjectId: current });
  return <>
    <SourceMenu.Submenu>
      <SourceMenu.SubmenuTrigger data-testid={testId} icon={icon('Projects')} label={label}>{label}</SourceMenu.SubmenuTrigger>
      <SourceMenu.Popup label={label}>
        {onCreate && <><SourceMenu.Item icon={icon('Add')} data-testid="picker-create-project" onClick={onCreate}>{t('New project…')}</SourceMenu.Item><SourceMenu.Separator /></>}
        {rows.length ? <SourceMenu.Group>
          {rows.slice(0, 50).map(project => <SourceMenu.Item key={project.id} checked={project.id === current} checkedRole="radio" data-project-id={project.id}
            onClick={() => { if (project.id !== current) onPick?.(projectPick(project.id, current)); }}>{project.name}</SourceMenu.Item>)}
        </SourceMenu.Group> : <SourceMenu.Item disabled>{t('No projects yet')}</SourceMenu.Item>}
      </SourceMenu.Popup>
    </SourceMenu.Submenu>
    {current && <SourceMenu.Item data-testid="remove-from-project-trigger" icon={icon('ProjectsX')} onClick={() => onPick?.({ action: 'remove', projectId: current })}>{t('Remove from project')}</SourceMenu.Item>}
  </>;
}

/** A session menu's project items (none for a Code session or without the host). onClose closes the menu first. */
export function SessionProjectMenuItems({ session, metadata, onClose }) {
  const value = useHost();
  if (!value || !session?.id || !projectSurface(metadata?.surface)) return null;
  const pick = ({ action, projectId }) => { onClose?.(); return action === 'remove' ? value.unassign(session.id, projectId) : value.assign(session.id, projectId); };
  return <>
    <SourceMenu.Separator />
    <SourceMenu.Group data-session-project-items="">
      <ProjectSubmenu projects={value.projects} currentProjectId={metadata?.projectId ?? null} onPick={pick}
        onCreate={() => { onClose?.(); value.create(project => value.assign(session.id, project.id)); }} />
    </SourceMenu.Group>
  </>;
}

/**
 * main.jsx: the Chat composer's project items for the session or the draft. sessionId null → the draft (draftProjectId,
 * onDraftProject(projectId | null)); a session → assign / unassign. ChatComposerProjectItems draws nothing without the host.
 */
export function chatComposerProjectPicker({ sessionId = null, sessionProjectId = null, draftProjectId = null, onDraftProject }) {
  return { sessionId, currentProjectId: sessionId ? sessionProjectId : draftProjectId, onDraftProject };
}
export function ChatComposerProjectItems({ picker, onClose }) {
  const value = useHost();
  if (!value || !picker) return null;
  const { sessionId, currentProjectId, onDraftProject } = picker;
  const pick = ({ action, projectId }) => {
    onClose?.();
    if (sessionId) return action === 'remove' ? value.unassign(sessionId, projectId) : value.assign(sessionId, projectId);
    onDraftProject?.(action === 'remove' ? null : projectId);
  };
  return <>
    <SourceMenu.Separator />
    <ProjectSubmenu icons testId="composer-project-trigger" projects={value.projects} currentProjectId={currentProjectId} onPick={pick}
      onCreate={() => { onClose?.(); value.create(project => (sessionId ? value.assign(sessionId, project.id) : onDraftProject?.(project.id))); }} />
  </>;
}
