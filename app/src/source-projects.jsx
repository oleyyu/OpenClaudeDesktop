import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
// account2 chat-projects: the 4.16336.0 projects page parts (scripts/extract-chat-projects-v4.mjs ->
// src/generated/chat-projects-v4, over src/source-chat-projects-v4-adapters.jsx, which re-exports the same
// LocalProjectContext host boundaries). The gallery layout, ProjectCard, the loading skeleton and the announcement hook
// are re-exported there from code-routines-v4 / routines-shared-v4 (D1, one copy).
import { GalleryPageLayout, ProjectSpaceCard, ProjectsEmptyState as EmptyState, ProjectsLoadingSkeleton, projectsSearchMessages,
  useProjectsSearchKeys, useProjectsSearchAnnouncement, ProjectInstructionsSection, ProjectRailDivider, ProjectSessionsHeading, useProjectRecommendations,
  ProjectPageHeader, ProjectBreadcrumb, ProjectKnowledgeDropZone, ProjectMemorySection, ProjectSessionTable, RenameChatDialog, ProjectEditDetailsDialog } from './generated/chat-projects-v4/index.mjs';
// library-pages r2-02: the sliced Edit details form saves through the CoworkSpaces bridge the page installs.
import { installProjectSpacesHost } from './source-project-spaces-bridge.mjs';
// 4.16336.0 host wiring (frame): the page's primaryAction is the cds-core Button, as c17beaa76 renders it
// (`t(p,{variant:"primary",disabled:!a,onClick:z})`) into the 4.16336.0 GalleryPageLayout (library-pages r4-01; it was
// the 3.6556.2 view-tabs Button: an extra `rounded` class and px 12). The empty-state glyph and the host create / edit
// dialogs' name fields are the cds-core Icon (Bs) and TextInput.
import { CdsIcon, CdsRouterContext, CdsButton as CoreButton, CdsDropdown as CoreDropdown, CdsConfirmationDialog } from './cds-core.mjs';
import { LocalProjectContext, LocalProjectSpacesContext, ProjectRecommendationsContext } from './source-project-v3-adapters.jsx';
import { RoutinesSharedHost, useErrors } from './source-routines-shared-adapters.jsx';
import { announcePolite } from './source-live-announcer.jsx';
import { SourceNewProjectDialog } from './source-new-project-dialog.jsx';
// library-04 (6.28899.6 cc9b58b8b#Qe): the card menu defers its actions until the menu closes (shared-140#xf) and sits in
// c2621af0f#r's focus-rescue span; both ported in source-row-menu-6.jsx (cds-core 4.16336.0 does not publish them).
import { useAfterMenuClose, RowMenuFocusRescue } from './source-row-menu-6.jsx';
// w13-chatfn-projects: the project's knowledge (c71dee58b / cf2f34ee4 / c52b32660) and Composer mode (c71dee58b td).
import { SourceProjectKnowledge, SourceProjectComposerMode, PROJECT_KNOWLEDGE_LABEL, knowledgeFailureMessage, knowledgeUnreadableMessage } from './source-project-knowledge.jsx';
import { MEMORY_COPY } from './source-settings-memory.jsx';
// w13-close-chat-project-rows: the conversation menu's Delete confirmation (shared-11 OE, as the Chats page has it).
import { ChatDeleteDialog } from './source-chats-page.jsx';
import { chatSessionStarred, splitStarredRows } from './chat-starred-model.mjs';
import { sessionSurface } from '../electron/surface-policy.mjs';
import { t, getLocale } from '../electron/i18n/index.mjs';

// c17beaa76 cr (3.6556.2 projects page, exported r): sort keys sr, the persisted sort, and its space items. The host
// lists its local projects as the cowork spaces cr lists (Fn reads id / name / description / dates / folders).
const SORTS = ['recent', 'created', 'alphabetical'];
const SORT_KEY = 'persisted.cowork-projects-sort';
const SPACE_ROUTE = '/space/';
const readSort = () => { try { const value = JSON.parse(localStorage.getItem(SORT_KEY)); return SORTS.includes(value) ? value : 'recent'; } catch { return 'recent'; } };
const writeSort = value => { try { localStorage.setItem(SORT_KEY, JSON.stringify(value)); } catch {} };
const ms = value => typeof value === 'number' ? value : Date.parse(value) || 0;
const projectSpace = project => ({ id: project.id, name: project.name, description: project.description ?? '', createdAt: ms(project.createdAt), updatedAt: ms(project.updatedAt),
  folders: project.cwd ? [{ path: project.cwd }] : [], ccdFolderPath: project.cwd ?? null });
const byName = (a, b) => a.name.localeCompare(b.name, getLocale()) || a.id.localeCompare(b.id);
// library-fix Q7: an archived project (local-projects archive, `archivedAt`) is hidden from the projects list, the
// project pickers and the sidebar; main.jsx keeps only the active ones in its boot config.
export const isArchivedProject = project => typeof project?.archivedAt === 'string' && project.archivedAt !== '';
export const withoutArchivedProjects = boot => boot?.config && Array.isArray(boot.config.localProjects) && boot.config.localProjects.some(isArchivedProject)
  ? { ...boot, config: { ...boot.config, localProjects: boot.config.localProjects.filter(project => !isArchivedProject(project)) } } : boot;
// Official copy: c17beaa76 wr's archive confirmation and toasts (library-15: 6.28899.6 shared-18#VG's unarchive toast is
// "Project unarchived.", with the period); shared-19 qI's title / confirm label for Delete. qI's
// description is a server-loaded string (id 1lztl35) the bundle does not hold, so Delete says what the host does.
export const PROJECT_ARCHIVE_COPY = Object.freeze({
  title: 'Archive project',
  description: '“{spaceName}” will be removed from your projects. Tasks, scheduled tasks, and files won’t be deleted.',
  confirm: 'Archive', archived: 'Project archived', archiveFailed: 'Failed to archive project. You can try again.',
  unarchive: 'Unarchive', unarchived: 'Project unarchived.', unarchiveFailed: 'Failed to unarchive project. You can try again.',
  deleteTitle: 'Delete project?', deleteConfirm: 'Delete',
  deleteDescription: '“{spaceName}” will be removed from OpenClaude. Its folder and files on this computer won’t be deleted.',
  deleted: 'Project deleted', deleteFailed: 'Failed to delete project. You can try again.',
  archivedFilter: 'Archived',
  // library-13b: 6.28899.6 shared-18-D9aEQHpt.js#lG (the project page's Archive) fails with "Could not archive" and #gG
  // (Delete) with "Could not delete".
  pageArchiveFailed: 'Could not archive', pageDeleteFailed: 'Could not delete',
});

// c17beaa76 cr: GalleryPageLayout (cd75b47e6 l) with contentGap "lg", search, the sort icon action, the primary
// action and the result announcement; the starred-first sort, the space card grid, the empty / error / no-match states.
// initialProjects: an already-listed set to paint first (the list call still refreshes it; SSR tests render with it).
// composerProjectId (fix4/archived-project): the project main.jsx's new-session draft is bound to (null when none or while a
// session is open); the project page shows `composer` only for that project (ProjectDetail).
export function SourceProjects({ call, onOpen, composer, composerProjectId, sessions, sessionMetadata, onSession, onSessionAction, onOpenSettings, onBack, onUpdated, onCreated, onRemoved, onRestored, initialProjects = null, composerMode, onComposerMode, coworkBlocked = false, projectTools }) {
  const [selected, setSelected] = useState(null);
  const selectedRef = useRef(selected); selectedRef.current = selected;
  const [projects, setProjects] = useState(initialProjects), [loadFailed, setLoadFailed] = useState(false), [error, setError] = useState('');
  const [query, setQuery] = useState(''), [sort, setSortState] = useState(readSort);
  const [creating, setCreating] = useState(false), [opening, setOpening] = useState(false);
  // library-fix Q7 (host boundary): the archived projects are listed only while the Archived filter is on, as claude.ai's
  // projects page lists them under its "Archived" category (c17beaa76 `{value:"archived",label:"Archived"}`).
  const [showArchived, setShowArchived] = useState(false);
  const inputRef = useRef(null), results = useRef(null), resultsId = useId();
  const setSort = value => { setSortState(value); writeSort(value); };
  useEffect(() => { let active = true; call('local-projects', { action: 'list' }).then(value => { if (active) setProjects(value); }, () => { if (active) setLoadFailed(true); }); return () => { active = false; }; }, [call]);
  const starredIds = useMemo(() => (projects ?? []).filter(project => project.isStarred).map(project => project.id), [projects]);
  const rows = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase(), starred = new Set(starredIds);
    return (projects ?? []).filter(project => isArchivedProject(project) === showArchived).map(project => ({ project, space: projectSpace(project) }))
      .filter(({ project }) => !needle || [project.name, project.description ?? '', project.cwd ?? ''].some(field => field.toLocaleLowerCase().includes(needle)))
      .sort((a, b) => (+starred.has(b.project.id) - +starred.has(a.project.id))
        || (sort === 'created' ? b.space.createdAt - a.space.createdAt : sort === 'alphabetical' ? byName(a.space, b.space) : b.space.updatedAt - a.space.updatedAt));
  }, [projects, query, sort, starredIds, showArchived]);
  const { onInputKeyDown, onResultsKeyDown } = useProjectsSearchKeys(inputRef, results);
  // 4.16336.0 c17beaa76: fn(Y.length, f, Sr), the page's own noMatch / matching messages.
  const { announcement } = useProjectsSearchAnnouncement(rows.length, query, projectsSearchMessages);
  const open = async project => {
    if (opening) return;
    // An archived project's page opens without local-projects open (which would make its folder Cowork's again, and main
    // refuses it); the page then draws no composer (c71dee58b `!T&&…`, ProjectDetail).
    if (isArchivedProject(project)) { setSelected(project); return; }
    setOpening(true); setError('');
    try { setSelected(await onOpen(project)); } catch (error) { setError(error.message); } finally { setOpening(false); }
  };
  const openRef = useRef(open); openRef.current = open;
  // shared-8 xq toggleStarred (c17beaa76 ir's Pin / Unpin): the local project's isStarred (local-projects update).
  const replace = project => { setProjects(rows => (rows ?? []).map(row => row.id === project.id ? project : row)); onUpdated?.(project); };
  const toggleStarred = async id => {
    const project = (projects ?? []).find(entry => entry.id === id);
    if (!project) return;
    try { replace(await call('local-projects', { action: 'update', id, isStarred: !project.isStarred })); setError(''); }
    catch (error) { setError(error.message); }
  };
  const toggleRef = useRef(toggleStarred); toggleRef.current = toggleStarred;
  // library-fix Q7: c17beaa76 wr's archive (`await at(a.id)`, then "Project archived" / its failure toast) and the project
  // page menu's Unarchive / Delete (shared-19 eR), over local-projects archive / unarchive / delete. Delete removes the
  // OpenClaude record only (main never touches the folder or the knowledge copies).
  // library-13b (6.28899.6, cited): what each outcome says, and where.
  //   - card Archive, cc9b58b8b-BVdM6zbH.js:298: a visible toast `m("Project archived", { uniqueKey: \`delete-space-${id}\` })`
  //     (m = addSuccess), failure "Failed to archive project. You can try again.";
  //   - page Archive, shared-18-D9aEQHpt.js#lG, and Unarchive, #VG: `hs("Project archived" | "Project unarchived.",
  //     "project-archive")`, hs = shared-206-DmJmFrn0.js#_x, the polite live region (announcePolite), no visible toast;
  //     page Archive's failure is addError "Could not archive" (VG's unarchive failure is the mutation's own: the host keeps
  //     its "Failed to unarchive project. You can try again." toast);
  //   - Delete, #gG: `addSuccess("Project deleted", { uniqueKey: \`delete-project-${uuid}\` })`, failure "Could not delete".
  const { addError, addSuccess } = useErrors();
  const archiveProject = async (project, archived = true, from = 'card') => {
    const C = PROJECT_ARCHIVE_COPY;
    const page = from === 'page';
    try {
      const next = await call('local-projects', { action: archived ? 'archive' : 'unarchive', id: project.id });
      setProjects(rows => (rows ?? []).map(row => row.id === next.id ? next : row));
      setSelected(value => value?.id === next.id ? next : value);
      if (archived) onRemoved?.(next.id, []); else onRestored?.(next);
      if (archived && !page) addSuccess(t(C.archived), { uniqueKey: `delete-space-${project.id}` });
      else announcePolite(t(archived ? C.archived : C.unarchived));
      // fix4/archived-project: Unarchive on the project's own page opens it as a card click does (local-projects open,
      // the draft bound to this project), so the composer the page then shows is this project's. Until that succeeds
      // the page keeps no composer (ProjectDetail's binding check).
      if (!archived && selectedRef.current?.id === next.id) {
        try { setSelected(await onOpen(next)); } catch (error) { setError(error.message); }
      }
      return true;
    } catch (error) { addError(t(archived ? (page ? C.pageArchiveFailed : C.archiveFailed) : C.unarchiveFailed), { messageForLogging: `project archive: ${error?.message ?? error}` }); return false; }
  };
  const deleteProject = async project => {
    try {
      const result = await call('local-projects', { action: 'delete', id: project.id });
      setProjects(rows => (rows ?? []).filter(row => row.id !== project.id));
      onRemoved?.(project.id, result?.clearedThreadIds ?? []);
      addSuccess(t(PROJECT_ARCHIVE_COPY.deleted), { uniqueKey: `delete-project-${project.id}` });
      return true;
    } catch (error) { addError(t(PROJECT_ARCHIVE_COPY.pageDeleteFailed), { messageForLogging: `project delete: ${error?.message ?? error}` }); return false; }
  };
  const lifecycle = { archive: (project, from) => archiveProject(project, true, from), unarchive: project => archiveProject(project, false), remove: deleteProject };
  const spaces = useMemo(() => ({ starredIds, toggleStarred: id => toggleRef.current(id) }), [starredIds]);
  // library-pages r2-02: c17beaa76 wr's Edit details is shared-19 NI (sliced), over the last project its menu edited.
  const [editing, setEditing] = useState(null), [editOpen, setEditOpen] = useState(false);
  const replaceRef = useRef(replace); replaceRef.current = replace;
  useEffect(() => installProjectSpacesHost({ call, onUpdated: project => { replaceRef.current(project); setSelected(value => value?.id === project.id ? project : value); } }), [call]);
  // Fn links to `/space/<id>` (shared-52 Zl); RouterLink (routines-shared) hands the push to this router.
  const router = useMemo(() => ({ navigate: href => { const project = (projects ?? []).find(entry => `${SPACE_ROUTE}${entry.id}` === href); if (project) openRef.current(project); }, pathname: '/projects', search: '', bridge: undefined, models: [] }), [projects]);
  // 4.16336.0 cf8745532 u links the card through shared-frame Card.Link (Fh → wh → fa, useCdsLinkProps), which navigates
  // with the CDS router context (shared-frame Ci) the official app root provides (shared-46: {navigate, resolveHref,
  // intentHandlers} over TanStack). This page's card links go to the same local router as RouterLink above.
  const cdsRouter = useMemo(() => ({ navigate: href => router.navigate(href) }), [router]);
  if (selected) return <ProjectDetail key={selected.id} project={selected} call={call} lifecycle={lifecycle}
    onRemoved={() => { setSelected(null); setShowArchived(false); }} composer={composer} composerProjectId={composerProjectId} sessions={sessions} sessionMetadata={sessionMetadata} onSession={onSession}
    onSessionAction={onSessionAction} onOpenSettings={onOpenSettings} projectTools={projectTools} composerMode={composerMode} coworkBlocked={coworkBlocked} onComposerMode={onComposerMode ? mode => onComposerMode(selected, mode) : undefined}
    onBack={() => { setSelected(null); onBack(); }} onUpdated={project => { setSelected(project); setProjects(rows => rows.map(row => row.id === project.id ? project : row)); onUpdated(project); }} />;
  const initialized = projects !== null || loadFailed;
  const search = { inputRef, value: query, onChange: setQuery, placeholder: t('Search projects...'), label: t('Search projects'),
    hint: t('Results update as you type. Press Down Arrow to go to results, Escape to return here.'), resultsId: rows.length > 0 ? resultsId : undefined, onInputKeyDown };
  const iconActions = [{ key: 'sort', icon: 'Sort', label: t('Sort projects'),
    items: SORTS.map(value => ({ label: t({ recent: 'Last updated', created: 'Date created', alphabetical: 'Alphabetical' }[value]), checked: sort === value, checkedRole: 'radio', onSelect: () => setSort(value) })) },
    // library-fix Q7 (host boundary): the way back to an archived project; shown only while one exists.
    ...((projects ?? []).some(isArchivedProject) || showArchived ? [{ key: 'archived', icon: 'Archive', label: t(PROJECT_ARCHIVE_COPY.archivedFilter),
      items: [{ label: t(PROJECT_ARCHIVE_COPY.archivedFilter), checked: showArchived, checkedRole: 'checkbox', onSelect: () => setShowArchived(value => !value) }] }] : [])];
  const primaryAction = <CoreButton variant="primary" disabled={!initialized} onClick={() => setCreating(true)}>{t('New project')}</CoreButton>;
  const failed = loadFailed && !(projects ?? []).length;
  const listed = (projects ?? []).filter(project => isArchivedProject(project) === showArchived);
  const body = !initialized ? <ProjectsLoadingSkeleton count={8} columns="two" />
    : failed ? <EmptyState headline={t('Couldn’t load your projects')} description={t('Refresh the page to try again.')} variant="error" />
    : !listed.length && !query && !showArchived ? <EmptyState headline={t('Looking to start a project?')} description={t('Give Claude a folder you already work from')} variant="projects" ctaLabel={t('New project')} onCtaClick={() => setCreating(true)} />
    // library-01: 6.28899.6 cc9b58b8b (projects page, 4.16336.0 c17beaa76 cr) draws the no-match row as
    // "mt-10 text-center text-body text-secondary wrap-anywhere"; the host's archived-filter row (OpenClaude's own) follows it.
    : !rows.length && !query ? <div className="mt-10 text-center text-body text-secondary wrap-anywhere">{t('No archived projects')}</div>
    : !rows.length ? <div className="mt-10 text-center text-body text-secondary wrap-anywhere">{t('No projects matching “{search}”', { search: query })}</div>
    : <ul ref={results} id={resultsId} role="list" aria-label={t('Projects')} onKeyDown={onResultsKeyDown} className="grid grid-cols-1 gap-x-3 md:grid-cols-2 md:gap-x-6">
      {/* cr's second row child n(on,{space,compact:!0}) is c052e7232 M (import-twin merge hint): it renders only for
          `t.origin==="import"` spaces with a twin; local projects carry no origin, so it is null (w11-sweep-curchat). */}
      {rows.map(({ project, space }) => <li key={project.id} className="row-span-2 mb-3 grid min-w-0 grid-rows-subgrid md:mb-6">
        <ProjectSpaceCard space={space} sortBy={sort === 'created' ? 'created_at' : 'updated_at'} updatedAtMs={space.updatedAt}
          overlay={<RowMenuFocusRescue><ProjectCardMenu space={space} isStarred={starredIds.includes(project.id)} onToggleStarred={() => spaces.toggleStarred(project.id)} onEdit={() => { setEditing(project); setEditOpen(true); }}
            archived={isArchivedProject(project)} onArchive={() => lifecycle.archive(project)} onUnarchive={() => lifecycle.unarchive(project)} /></RowMenuFocusRescue>} />
      </li>)}
    </ul>;
  // library-fix (vertical scroll): .conversation is a flex column without overflow, so the page is its own scroller (the
  // official page sits in the frame's scrolling main column; the GalleryPageLayout header sticks to it).
  return <div className="surface-projects cds-root min-h-0 flex-1 overflow-y-auto overflow-x-hidden [scrollbar-gutter:stable]" data-density="comfortable">
    <RoutinesSharedHost.Provider value={router}><CdsRouterContext.Provider value={cdsRouter}>
      <LocalProjectSpacesContext.Provider value={spaces}>
        <GalleryPageLayout contentGap="lg" title={t('Projects')} search={search} iconActions={iconActions} primaryAction={primaryAction} status={query && initialized && !failed ? announcement : null}>
          {/* library-02: 6.28899.6 cc9b58b8b keeps focusable children clear of the pinned header when tabbed to. */}
          <div className="flex flex-col [&_:is(a[href],button,input,select,textarea,[contenteditable],[tabindex])]:scroll-mt-(--cds-page-header-scroll-offset)">
            {error && <div role="alert" className="text-danger text-body mb-4">{error}</div>}
            {body}
            <div className="pb-6" />
          </div>
        </GalleryPageLayout>
      </LocalProjectSpacesContext.Provider>
    </CdsRouterContext.Provider></RoutinesSharedHost.Provider>
    {creating && <CreateProject call={call} onClose={() => setCreating(false)} onCreated={project => { setProjects(value => [...(value ?? []), project]); onCreated?.(project); setQuery(''); setCreating(false); }} />}
    <ProjectEditDetailsDialog isOpen={editOpen && !!editing} onClose={() => setEditOpen(false)} spaceId={editing?.id} spaceName={editing?.name ?? ''} spaceDescription={editing?.description} />
  </div>;
}

const stopPropagation = event => event.stopPropagation();
// c17beaa76 wr (4.16336.0; 3.6556.2 ir, w13-chatui-project-detail P1b): the card's overlay menu over the cds-core Dropdown /
// Button (wr's b / p). The DotsHorizontal ghost trigger ("More options for {label}", clicks kept off the card link), then
// Pin / Unpin (star-space-trigger; shared-78 gK is true, so the pin wording; 6.28899.6 Qe: no icons), Edit details
// (rename-space-trigger), the separator and Archive (archive-space-trigger, danger, opening wr's ConfirmationDialog m
// "Archive project" 100 ms later; library-fix Q7: local-projects archive). An archived card (the host's Archived
// filter) offers eR's Unarchive in Archive's place.
// library-04: 6.28899.6 cc9b58b8b#Qe draws no item icons, runs Edit details / Archive after the menu has closed
// (shared-140#xf, `_(() => y(!0))`, not 4.16336.0's setTimeout 100) and takes onMenuOpenChange on the Root.
export function ProjectCardMenu({ space, isStarred, onToggleStarred, onEdit, archived = false, onArchive, onUnarchive, onMenuOpenChange }) {
  const label = space.name?.trim() ? t('More options for {label}', { label: space.name }) : t('More options');
  const [confirming, setConfirming] = useState(false);
  const afterClose = useAfterMenuClose();
  const C = PROJECT_ARCHIVE_COPY;
  return <><CoreDropdown.Root onOpenChange={onMenuOpenChange}>
    <CoreDropdown.Trigger render={<CoreButton iconOnly icon="DotsHorizontal" variant="ghost" tooltip={false} className="pointer-events-auto"
      onClick={stopPropagation} onMouseDown={stopPropagation} aria-label={label} />} />
    <CoreDropdown.Popup align="end">
      <CoreDropdown.Item data-testid="star-space-trigger" onClick={onToggleStarred}>{t(isStarred ? 'Unpin' : 'Pin')}</CoreDropdown.Item>
      <CoreDropdown.Item data-testid="rename-space-trigger" onClick={() => afterClose(onEdit)}>{t('Edit details')}</CoreDropdown.Item>
      {(onArchive || onUnarchive) && <CoreDropdown.Separator />}
      {archived ? onUnarchive && <CoreDropdown.Item onClick={() => onUnarchive()}>{t(C.unarchive)}</CoreDropdown.Item>
        : onArchive && <CoreDropdown.Item data-testid="archive-space-trigger" variant="danger" onClick={() => afterClose(() => setConfirming(true))}>{t(C.confirm)}</CoreDropdown.Item>}
    </CoreDropdown.Popup>
  </CoreDropdown.Root>
  {/* web-live-482626c0a9 shared-27-DL5ZeG7Y.js#wd: Archive confirmation dialog uses default primary confirmVariant (not danger) */}
  {onArchive && <CdsConfirmationDialog open={confirming} onOpenChange={setConfirming} title={t(C.title)}
    description={t(C.description, { spaceName: space.name })} confirmLabel={t(C.confirm)} onConfirm={async () => { if (await onArchive()) setConfirming(false); }} />}
  </>;
}

// library-46: 6.28899.6 cc9b58b8b#H mounts cc955ede6 SpaceOnboardingModal (shared with SourceNewProjectDialog).
function CreateProject({ call, onClose, onCreated }) {
  return <SourceNewProjectDialog call={call} onClose={onClose} onCreated={onCreated} />;
}


// c71dee58b Zl's bucketing for this project's sessions: starred rows first (a session's pinned metadata,
// chat-starred-model chatSessionStarred / splitStarredRows), the rest under Recents, newest first; ZL_PAGE (Xl) rows at a
// time behind "Show more".
const ZL_PAGE = 20;
// Zl's collapse state: `pr(xe.COWORK_SPACE_STARRED_COLLAPSED, !1)`, shared-0 cu.COWORK_SPACE_STARRED_COLLAPSED =
// "user-cowork-space-starred-collapsed", read and written by shared-18 uB as the "true" / "false" cookie of that name
// (shared-0 aK); the host keeps the same key and values in localStorage.
const STARRED_COLLAPSED_KEY = 'user-cowork-space-starred-collapsed';
const readCollapsed = () => { try { return JSON.parse(localStorage.getItem(STARRED_COLLAPSED_KEY)) === true; } catch { return false; } };
const writeCollapsed = value => { try { localStorage.setItem(STARRED_COLLAPSED_KEY, JSON.stringify(value)); } catch {} };
export function projectSessionSections(sessions, sessionMetadata, projectId) {
  const rows = sessions.filter(session => sessionMetadata[session.id]?.projectId === projectId && !session.archived)
    .sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0));
  const { starredRows, recentRows } = splitStarredRows(rows, session => chatSessionStarred(sessionMetadata[session.id]));
  return { pinned: starredRows, recents: recentRows };
}
const sessionMs = value => typeof value === 'number' ? value * 1000 : Date.parse(value) || 0;
// Zl's item for one local session (`e.kind==="chat"?{kind:"chat",conversation,hasBeenShared}:{kind:"cowork",session,
// isUnread}`): a Cowork session (its surface) as the hub session Ml reads, any other as the claude.ai conversation Nl
// reads (name, is_starred, updated_at); a local chat is never shared.
export function projectSessionItem(session, sessionMetadata, projectId) {
  const meta = sessionMetadata[session.id] ?? {}, at = sessionMs(session.updatedAt);
  if (sessionSurface(session.id, sessionMetadata) === 'cowork')
    return { kind: 'cowork', session: { sessionId: session.id, title: session.name || undefined, lastActivityAt: at || undefined, isStarred: chatSessionStarred(meta), isRunning: false },
      isUnread: meta.unread === true };
  return { kind: 'chat', hasBeenShared: false, conversation: { uuid: session.id, name: session.name || session.preview || '', is_starred: chatSessionStarred(meta),
    updated_at: new Date(at).toISOString(), project_uuid: projectId } };
}
// The local project as the claude.ai project record the rail and the instructions dialog read.
const projectRecord = project => ({ ...project, uuid: project.id, name: project.name, description: project.description ?? '', prompt_template: project.instructions ?? '', settings: project.settings ?? {},
  is_starred: !!project.isStarred, is_private: true, is_starter_project: false, archived_at: isArchivedProject(project) ? project.archivedAt : null });

// w13-chatui-project-detail (research/w13-chatui.md P2 / P3 / P4): c71dee58b Up, the classic project page the route
// shows with yukon_silver_dramatic_shrimp_atrium off: the scroll column (gr's stable gutter) over Pr's centred
// max-w-7xl grid "grid grid-cols-7 xl:grid-cols-12"; the left column Gp (the header, the composer block, the
// conversations Su / Zl in pb-20); the knowledge rail Wp ({role:"region","aria-label":"Project knowledge"}) holding
// Gr's bordered rail: Instructions (cf2f34ee4 ri, opening c9b54eb90 ze), the divider Yt, then Files
// (SourceProjectKnowledge, w13-chatfn-projects).
// Review fix: the breadcrumb is Up's nc (shared-78 gK true: the "All projects" link card in the title row sn, rendered
// in place since shared-16 ia lifts it only into a frame-registered title row, which this page has none of, so the
// scroll column takes Up's `!ee && "pt-frame-row"` and c8ad300b7 Dt's data-scrolls-under-page-header); the header is
// Up's own Eu; Gr's drop zone qr wraps the bordered rail (Kr's handling: toasts for refused items, the accepted files to
// local-projects knowledge-add-content); the memory section Jr leads the rail while this machine's memory is on (Ir
// kind "saffron", Zr's divider after it). w13-close-chat-project-rows: both sections list their rows through Zl's Ol
// (sliced: view-tabs' CdsDataTable over Nl / Ml cells, the row link Sl), its menu acting on the local session. Zl's
// Recents heading always shows: its hideRecentsHeader is Up's `ae()` (shared-25 YB = qB("raven"), an org capability),
// false here, as is the Chats / Activity tab bar the same flag shows. Host differences: the tags section (zn, gated
// on raven) and c8ad300b7 Lt (the space file viewer, no DOM without an open file) are not rendered.
export function ProjectDetail({ project, call, lifecycle, onRemoved, composer, composerProjectId, sessions, sessionMetadata, onSession, onSessionAction, onOpenSettings, onBack, onUpdated, composerMode, onComposerMode, coworkBlocked = false, initialKnowledge = null, initialMemory = null, projectTools }) {
  const [editing, setEditing] = useState(null), [error, setError] = useState('');
  // w13-close-chat-project-rows: the row menu's Rename (shared-16 hu) and Delete (shared-11 OE) dialogs.
  const [renaming, setRenaming] = useState(null), [deleting, setDeleting] = useState(null);
  const [collapsed, setCollapsedState] = useState(readCollapsed), [shown, setShown] = useState(ZL_PAGE);
  const setCollapsed = value => { setCollapsedState(value); writeCollapsed(value); };
  const { pinned, recents } = projectSessionSections(sessions, sessionMetadata, project.id);
  async function save(patch) {
    const next = await call('local-projects', { action: 'update', id: project.id, ...patch });
    onUpdated(next); return next;
  }
  async function update(patch) {
    try { const next = await save(patch); setError(''); return next; }
    catch (error) { setError(error.message); throw error; }
  }
  // shared-4 Xb (Eu's Pin button): the flipped isStarred painted first, put back when the update fails.
  const toggleStarred = () => {
    const next = !project.isStarred;
    onUpdated({ ...project, isStarred: next });
    update({ isStarred: next }).catch(() => onUpdated({ ...project, isStarred: !next }));
  };
  // cf2f34ee4 Ir / Jr: the memory section shows while this machine's memory is on (chat-memory state: Settings > Memory
  // generating, not paused), Jr's "saffron" kind; its text is the project memory (<userData>/memory/projects/<id>.md).
  const [memoryState, setMemoryState] = useState(initialMemory), [memoryFailures, setMemoryFailures] = useState(0);
  const [memoryFetching, setMemoryFetching] = useState(false), [memoryBusy, setMemoryBusy] = useState(false), [memoryError, setMemoryError] = useState('');
  const loadMemory = useCallback(async () => {
    setMemoryFetching(true);
    try { const value = await call('chat-memory', { op: 'state', projectId: project.id }); if (value?.settings) setMemoryState(value); }
    catch { setMemoryFailures(count => count + 1); }
    finally { setMemoryFetching(false); }
  }, [call, project.id]);
  useEffect(() => { if (!initialMemory) void loadMemory(); }, [loadMemory]);
  const memoryOn = memoryState?.settings?.enabled === true && memoryState.settings.paused !== true;
  const memory = { available: memoryOn, busy: memoryBusy || memoryState?.synthesizing === true, error: memoryError,
    query: { data: memoryState?.memory, refetch: loadMemory, isFetching: memoryFetching, errorUpdateCount: memoryFailures },
    controls: async next => {
      setMemoryBusy(true); setMemoryError('');
      try { const value = await call('chat-memory', { op: 'controls', projectId: project.id, controls: next }); if (value?.settings) setMemoryState(value); }
      catch { setMemoryError(t(MEMORY_COPY.regenerateError)); }
      finally { setMemoryBusy(false); }
    } };
  // cf2f34ee4 Kr (the drop zone's onFiles): each refused item's message once as an error toast, the accepted files to
  // main (local-projects knowledge-add-content) while the zone is disabled; the Files section then repaints its list.
  const { addError } = useErrors();
  const [uploading, setUploading] = useState(false), [knowledge, setKnowledge] = useState({ key: 0, initial: initialKnowledge });
  const dropControl = useRef(null);
  const handleFiles = async result => {
    const seen = new Set();
    for (const { message, code } of [...result.notices, ...result.rejections]) if (!seen.has(message)) { seen.add(message); addError(message, { messageForLogging: `project knowledge drop: ${code}` }); }
    if (!result.accepted.length) return;
    setUploading(true);
    try {
      const files = [];
      for (const file of result.accepted) {
        if (file.size > KNOWLEDGE_MAX_FILE_BYTES) addError(knowledgeFailureMessage({ name: file.name, reason: 'too_large' }));
        else {
          // One unreadable file is reported on its own; the rest of the drop still uploads.
          try { files.push({ name: file.name, bytes: new Uint8Array(await file.arrayBuffer()) }); }
          catch { addError(knowledgeUnreadableMessage(file.name)); }
        }
      }
      if (!files.length) return;
      const added = await call('local-projects', { action: 'knowledge-add-content', id: project.id, files });
      for (const failure of added?.failed ?? []) addError(knowledgeFailureMessage(failure));
      if (Array.isArray(added?.files)) setKnowledge(value => ({ key: value.key + 1, initial: { files: added.files, stats: added.stats } }));
    } catch (error) { addError(error.message); }
    finally { setUploading(false); }
  };
  // nc's "All projects" link (RouterLink over RoutinesSharedHost) returns to the projects page; Ol's row links (vl:
  // `/chat/<uuid>`, `/cowork/<sessionId>`) open the session.
  const backRef = useRef(onBack); backRef.current = onBack;
  const sessionRef = useRef(onSession); sessionRef.current = onSession;
  const router = useMemo(() => ({ navigate: href => {
    if (href === '/projects') return backRef.current();
    const row = /^\/(?:chat|cowork)\/([^/?#]+)$/.exec(String(href));
    if (row) sessionRef.current(decodeURIComponent(row[1]));
  }, pathname: `/project/${project.id}`, search: '', bridge: undefined, models: [] }), [project.id]);
  const sessionById = id => sessions.find(session => session.id === id);
  // The row menu's actions on a local session (main.jsx sessionAction); a failure shows on the page's error line.
  const sessionAction = async (action, id, payload) => {
    const target = sessionById(id);
    if (!target || !onSessionAction) return false;
    try { const result = await onSessionAction(action, target, payload); setError(''); return result; }
    catch (reason) { setError(reason?.message ?? String(reason)); throw reason; }
  };
  // library-pages r2-02: the Edit details form (shared-19 NI / FI) saves through the CoworkSpaces bridge; the saved
  // project repaints this page (the last installed host answers, so this page's while it is shown).
  const updatedRef = useRef(onUpdated); updatedRef.current = onUpdated;
  useEffect(() => installProjectSpacesHost({ call, onUpdated: next => updatedRef.current(next) }), [call]);
  // w13-chatfn-tools (chatfn-23): `tools` feeds the recommended tools strip's adapters (source-project-v3-adapters.jsx).
  const host = { update, save, optimistic: patch => onUpdated({ ...project, ...patch }), edit: setEditing, tools: projectTools, toggleStarred, memory,
    sessionAction: (action, id, payload) => sessionAction(action, id, payload).catch(() => false), renameChat: setRenaming,
    deleteChat: id => { const target = sessionById(id); if (target) setDeleting(target); }, openSettings: onOpenSettings,
    reveal: () => call('reveal-folder', { cwd: project.cwd }).catch(error => setError(error.message)),
    // library-fix Q7: shared-19 eR's Archive / Unarchive / Delete (source-chat-projects-v4-adapters.jsx useProjectMenuItems).
    archived: isArchivedProject(project), name: project.name,
    // library-41: 6.28899.6 shared-18-D9aEQHpt.js#lG / #gG leave the project page first (`c.push("/projects")` /
    // `f.replace("/projects")`) and run the change in the background; its toast ("Project archived" / "Project deleted")
    // or failure toast follows from the list page (archiveProject / deleteProject above).
    archive: lifecycle ? () => { onRemoved?.(); onBack(); return lifecycle.archive(project, 'page'); } : undefined,
    unarchive: lifecycle ? () => lifecycle.unarchive(project) : undefined,
    remove: lifecycle ? () => { onRemoved?.(); onBack(); return lifecycle.remove(project); } : undefined };
  const record = projectRecord(project);
  const items = rows => rows.map(session => projectSessionItem(session, sessionMetadata, project.id));
  const empty = !pinned.length && !recents.length;
  // fix4/archived-project: c71dee58b Up `T=_?.archived_at!==null`, then the composer block `!T&&…` (no Composer mode, no
  // composer: shared-1 Mv renders null) and Ou's empty state `n?fu:…` (shared-123 archivedNoNew). Host guard: the composer
  // main.jsx hands in sends to the project its draft is bound to (composerProjectId), so it shows only on that project's
  // page; anything else (another project's draft, an open session) would send elsewhere.
  const archived = isArchivedProject(project);
  const composerHere = !archived && (composerProjectId === undefined || composerProjectId === project.id);
  return <LocalProjectContext.Provider value={host}><RoutinesSharedHost.Provider value={router}>
    <div className="surface-project-detail cds-root relative flex h-full max-lg:flex-col max-lg:overflow-y-auto max-lg:overflow-x-hidden" data-density="comfortable" data-project-id={project.id}>
      <ProjectBreadcrumb includeLinkToProjects plainCrumb={false} />
      {/* library-08: 6.28899.6 c71dee58b#ud's scroll column (4.16336.0 #rm): the classes in ud's order, with the
          dframe-pane-primary gutter pulls and `pt-frame-row scroll-pt-frame-row`: ud's `W = Qt()` (shared-174 uu) is true
          inside the desktop frame, `K = W && l` is false (plainCrumb false) and the crumb is not lifted (G false), so
          `ge = !G && "pt-frame-row scroll-pt-frame-row"`; with W true the crumb (pe) renders before this column. */}
      <div data-scrolls-under-page-header="" className="flex-1 min-w-0 overflow-y-auto md:[.dframe-pane-primary_[data-owns-header-title-row]~&]:-ms-[var(--df-content-gutter-start,0px)] md:[.dframe-pane-primary_[data-owns-header-title-row]~&]:-me-[calc(8px-var(--df-pane-trailing-gutter,8px))] lg:[.dframe-pane-primary_[data-owns-header-title-row]~&:not(:last-child)]:me-0 h-full max-lg:flex-none max-lg:h-auto max-lg:overflow-y-visible [scrollbar-gutter:stable] pt-frame-row scroll-pt-frame-row">
        <div className="mx-auto mt-4 w-full flex-1 px-md md:px-8 lg:mt-6 max-w-7xl grid grid-cols-7 xl:grid-cols-12">
          <div className="col-span-7 flex flex-col gap-4">
            <ProjectPageHeader project={record} />
            {error && <p role="alert" className="text-body text-danger">{error}</p>}
            {/* w13-chatfn-projects: td's Composer mode above the composer. w13-close-cowork-misc (E77): td's `_ = !h` (h =
                shared-78 FJ, Cowork blocked) is the host's Cowork-off switch (CODE_DESKTOP_COWORK=0): no Cowork segment,
                so only Chat is left and td draws no control (`x.length > 1`). */}
            {composerHere && <div>
              {onComposerMode && <SourceProjectComposerMode value={composerMode} onChange={onComposerMode} gates={{ coworkBlocked }} />}
              {composer}
            </div>}
            <div className="col-span-7 flex flex-col mt-2 gap-4">
              <div className="pb-20">
                {empty ? <div className="flex flex-col items-center justify-center gap-sm py-16 text-center">
                  {/* web-live-482626c0a9 shared-946-DzGm8up2.js#cb: empty state icon/copy use text-secondary */}
                  <CdsIcon name="Chat" size="xxl" className="text-secondary" />
                  <p className="text-body text-secondary">{archived ? t('This project is archived. No new chats can be created.') : t('Claude references the same knowledge every time you talk to it in this project.')}</p>
                </div> : <>
                  {pinned.length > 0 && <section className="flex flex-col gap-2">
                    <ProjectSessionsHeading isCollapsible isCollapsed={collapsed} onToggleCollapse={() => setCollapsed(!collapsed)}>{t('Pinned')}</ProjectSessionsHeading>
                    {!collapsed && <ProjectSessionTable items={items(pinned)} />}
                  </section>}
                  {recents.length > 0 && <section className="flex flex-col gap-2">
                    <ProjectSessionsHeading>{t('Recents')}</ProjectSessionsHeading>
                    <ProjectSessionTable items={items(recents.slice(0, shown))} />
                    {/* web-live-482626c0a9 shared-946-DzGm8up2.js#cb: Show more uses ghost CdsButton */}
                    {recents.length > shown && <CoreButton variant="ghost" className="self-center" onClick={() => setShown(value => value + ZL_PAGE)}>{t('Show more')}</CoreButton>}
                  </section>}
                </>}
              </div>
            </div>
          </div>
          <div role="region" aria-label={t(PROJECT_KNOWLEDGE_LABEL)} className="col-span-7 xl:col-span-5 mt-4 xl:mt-0 xl:ps-12 xl:pe-4" data-project-rail="">
            {/* Gr: qr {onFiles: Kr's handleFiles, className "relative", disabled while uploading, control: the add ref}. */}
            <ProjectKnowledgeDropZone onFiles={handleFiles} className="relative" disabled={uploading} control={dropControl}>
              <div className="border-0.5 border-border-300 rounded-2xl flex flex-col">
                {/* Zr (memoryAfterInstructions off): Jr, then the divider before the instructions. */}
                {memoryOn && <><ProjectMemorySection projectUuid={project.id} canEditMemory /><ProjectRailDivider /></>}
                {/* w13-chatfn-tools (chatfn-23): ri without hideRecommendedTools (as Up calls Ha) slots De (the project's
                    recommended tools) under the instructions; De renders nothing while shared-182 kG (haystack) is off
                    (E69, source-project-v3-adapters.jsx HAYSTACK_AVAILABLE). */}
                <ProjectRecommendations project={record}>
                  <ProjectInstructionsSection project={record} canEditKnowledgeBase isProjectShared={false} onConnectorClick={noop} />
                </ProjectRecommendations>
                <ProjectRailDivider />
                <SourceProjectKnowledge key={knowledge.key} project={project} call={call} initial={knowledge.initial} />
              </div>
            </ProjectKnowledgeDropZone>
          </div>
        </div>
      </div>
    </div>
    <ProjectEditDetailsDialog isOpen={editing === 'details'} onClose={() => setEditing(null)} spaceId={project.id} spaceName={project.name} spaceDescription={project.description} />
    {renaming && <RenameChatDialog isOpen initialName={renaming.name} conversationUuid={renaming.uuid} projectUuid={project.id} onClose={() => setRenaming(null)} />}
    {deleting && <ChatDeleteDialog open conversation={deleting} onClose={() => setDeleting(null)} onDelete={target => sessionAction('delete', target.id)} />}
  </RoutinesSharedHost.Provider></LocalProjectContext.Provider>;
}
function noop() {}
// electron/project-knowledge.mjs MAX_FILE_BYTES: a larger dropped file is refused before it is read.
const KNOWLEDGE_MAX_FILE_BYTES = 32 * 1024 * 1024;

// c9b54eb90 _e (generated) once for the page, so the strip's ye adapter reads the same recommendations.
function ProjectRecommendations({ project, children }) {
  const value = useProjectRecommendations(project);
  return <ProjectRecommendationsContext.Provider value={value}>{children}</ProjectRecommendationsContext.Provider>;
}

// The instructions are edited in the official c9b54eb90 ze dialog the rail's Instructions section opens
// (w13-chatui-project-detail); name / description in the sliced shared-19 NI above (library-pages r2-02).
