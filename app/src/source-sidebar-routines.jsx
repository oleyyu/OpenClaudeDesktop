// 0.3 → 0.2 port (code lane, fork A): the Code sidebar's Routines section and the routine data the Runs pane shares.
// The behaviour follows 0.3 (src/source-sidebar-routines.jsx over 3.6556.2 shared-21 p4 / Q4 / JK): a section between
// Pinned and Sessions that Show › Routines shows and hides, one row per Code routine (newest activity first) that opens
// the routine on the Routines page, its live / waiting / failed / unread runs summed up in the row's status mark, and a
// row menu with Edit, Mark all as read and Delete. It is drawn with the 0.2 sidebar's own pieces — the heading is the
// sections layout's SidebarGroupLabel (source-sidebar-sections.jsx RoutinesSection), a row is the same code-current
// CurrentSidebarRow and status glyph the Sessions rows use, the menu is the host SourceMenu — not 0.3's 3.6556.2 slice.
//
//   <SidebarRoutinesProvider value={{sessions, metadata, state, selectedId, onOpenTask, onMarkRead, onTaskDeleted}}>
//     main.jsx, around the sidebar: the facts the rows read and what their actions do.
//   useCodeRoutineRows()        the scheduler's Code tasks (local-routines list), null until the first list; reread on
//                               every `local-routines` desktop event. One connection per window, shared by its readers.
//   useSidebarRoutines()        { rows, entries, routineRows, runTasks } for the provider's sessions.
//   <SidebarRoutineRows />      the section's rows (source-sidebar-sections.jsx draws the heading around them).
//   useRoutinesSectionShown()   Show › Routines' state (the routines section's `shown`, sections store).
import React, { createContext, useContext, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { CurrentSidebarRow } from './generated/code-current/sidebar-row-view.mjs';
import { selectCodeSidebar, routinesSectionId } from './generated/sidebar-sections/sections-model.mjs';
import { useSidebarSectionsStore } from './source-sidebar-sections-adapters.jsx';
import { SourceSidebarRowMore } from './source-code-sidebar-row.jsx';
import { SidebarCdsIcon } from './source-sidebar-current-adapters.jsx';
import { CodeSessionStatusMark, CodeSessionStatusAnnouncement } from './source-sidebar-status-adapters.jsx';
import { SourceMenu, menuTriggerProps } from './source-menu.jsx';
import { SourceConfirmationDialog } from './source-dialog.jsx';
import { CONTEXT_MENU_ALIGN_OFFSET, CONTEXT_MENU_SIDE_OFFSET } from './menu-model.mjs';
import { routineRowKey, routineRunEntries, routineRunTasks, sidebarRoutineRows } from './sidebar-routines-model.mjs';
import { t } from '../electron/i18n/index.mjs';

// ---------------------------------------------------------------- the window's routine list
const desktop = () => globalThis.window?.desktop ?? null;
let rows = null, readers = 0, off = null, revision = 0;
const listeners = new Set();
const emit = () => { for (const listener of [...listeners]) listener(); };
function load() {
  const api = desktop();
  if (typeof api?.call !== 'function') return;
  const mine = ++revision;
  Promise.resolve().then(() => api.call('local-routines', { action: 'list', kind: 'code' })).then(
    (list) => { if (mine === revision) { rows = Array.isArray(list) ? list : []; emit(); } },
    () => { if (mine === revision && rows === null) { rows = []; emit(); } });
}
function subscribe(listener) {
  listeners.add(listener);
  if (readers++ === 0) {
    const unsubscribe = desktop()?.onEvent?.((event) => { if (event?.kind === 'local-routines') load(); });
    off = typeof unsubscribe === 'function' ? unsubscribe : null;
    load();
  }
  return () => {
    listeners.delete(listener);
    if (--readers === 0) { off?.(); off = null; }
  };
}
const snapshot = () => rows;
/** Tests: forget the list (and seed one). */
export function resetCodeRoutineRows(next = null) { rows = next; revision += 1; emit(); }
export function reloadCodeRoutineRows() { load(); }

/** The scheduler's Code tasks, null until the first list arrives. */
export function useCodeRoutineRows() {
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}

// ---------------------------------------------------------------- host facts
const NO_HOST = Object.freeze({ sessions: [], metadata: {}, state: {}, selectedId: null });
export const SidebarRoutinesContext = createContext(NO_HOST);
export function SidebarRoutinesProvider({ value, children }) {
  return <SidebarRoutinesContext.Provider value={value ?? NO_HOST}>{children}</SidebarRoutinesContext.Provider>;
}

const EMPTY_TASKS = new Map();
export function useSidebarRoutines() {
  const host = useContext(SidebarRoutinesContext);
  const list = useCodeRoutineRows();
  const entries = useMemo(() => routineRunEntries(list ?? [], { sessions: host.sessions, metadata: host.metadata, state: host.state }),
    [list, host.sessions, host.metadata, host.state]);
  const routineRows = useMemo(() => sidebarRoutineRows(list ?? [], entries), [list, entries]);
  const runTasks = useMemo(() => (entries.length ? routineRunTasks(entries) : EMPTY_TASKS), [entries]);
  return { rows: list, entries, routineRows, runTasks, host };
}

/** Show › Routines: the routines section's `shown` in the sections store, and its writer. */
export function useRoutinesSectionShown() {
  // The store's own subscribe / getState through React's useSyncExternalStore (a boolean, so no selector cache needed).
  const read = () => selectCodeSidebar(useSidebarSectionsStore.getState()).sections.find((section) => section.id === routinesSectionId)?.shown === true;
  const shown = useSyncExternalStore(useSidebarSectionsStore.subscribe, read, read);
  return [shown, (next) => useSidebarSectionsStore.getState().setSectionView(routinesSectionId, { shown: !!next })];
}

/** While the routines section shows the runs, the Sessions list leaves them to it (shared-11 pw). */
export function useRoutineRunsHidden() {
  const [shown] = useRoutinesSectionShown();
  const { runTasks } = useSidebarRoutines();
  return shown ? runTasks : EMPTY_TASKS;
}

// ---------------------------------------------------------------- rows
function RoutineMenu({ routine, anchor, point, onClose, onEdit, onMarkRead, onDelete }) {
  const cursor = !!point;
  return <SourceMenu.Popup anchor={anchor} point={point} side="bottom" align={cursor ? 'start' : 'end'}
    sideOffset={cursor ? CONTEXT_MENU_SIDE_OFFSET : undefined} alignOffset={cursor ? CONTEXT_MENU_ALIGN_OFFSET : 0}
    layer={cursor ? 'contextmenu' : 'menu'} dataCds={cursor ? 'ContextMenu' : 'Menu'}
    label={t('More options for {name}', { name: routine.name ?? t('Untitled') })} onClose={onClose}>
    <SourceMenu.Item onClick={onEdit}>{t('Edit')}</SourceMenu.Item>
    {onMarkRead && <SourceMenu.Item disabled={routine.markableIds.length === 0} onClick={onMarkRead}>{t('Mark all as read')}</SourceMenu.Item>}
    {onDelete && <><SourceMenu.Separator /><SourceMenu.Item variant="danger" onClick={onDelete}>{t('Delete')}</SourceMenu.Item></>}
  </SourceMenu.Popup>;
}

function RoutineRow({ routine, selected, shiftStyle, menuOpen, onMenu, onOpen }) {
  const name = routine.name ?? t('Untitled');
  // The row's mark is the 0.2 session status glyph (awaiting / running / error / ready) over the routine's runs.
  const view = { mark: routine.mark, errorLabel: routine.errorLabel ?? undefined };
  const key = routineRowKey(routine.id);
  const unread = routine.unreadCount > 0 ? t('{count} new', { count: routine.unreadCount }) : null;
  return <div className="source-session-row source-current-session-host df-drag-shiftable" data-row-key={key} data-jump-hint-row=""
    data-routine-id={routine.id} data-selected={selected ? 'focused' : undefined} data-menu-open={menuOpen || undefined}
    data-status-mark={routine.mark || undefined} data-drag-key={key} style={shiftStyle?.(key)}
    // stopPropagation: the list around the rows is the blank-area ContextMenu's trigger (shared-21 _B), which opens on
    // any contextmenu that reaches it; the official row is its own nested trigger and stops it there.
    onContextMenu={(event) => { event.preventDefault(); event.stopPropagation(); onMenu({ anchor: event.currentTarget.querySelector('[data-row-main-button]'), point: { x: event.clientX, y: event.clientY } }); }}>
    <CurrentSidebarRow variant="session" selected={selected} aria-current={selected ? 'page' : undefined}
      icon={<SidebarCdsIcon name="Clock" />}
      rightDecoration={routine.mark ? <CodeSessionStatusMark view={view} /> : undefined}
      menu={<SourceSidebarRowMore label={t('More options for {name}', { name })} icon="DotsHorizontal" className="source-current-session-more"
        tooltip={false} tabIndex={-1} data-row-action=""
        {...menuTriggerProps({ open: menuOpen, onOpen: (entry, event) => onMenu({ anchor: event.currentTarget, entry }) })}
        onClick={(event) => onMenu({ anchor: event.currentTarget, toggle: true })} />}
      menuOpen={menuOpen}
      onClick={(event) => onOpen(event)}
      onKeyDown={(event) => {
        if (event.key === 'ContextMenu' || (event.key === 'F10' && event.shiftKey)) { event.preventDefault(); onMenu({ anchor: event.currentTarget, entry: 'first' }); }
      }}>
      <span className="relative"><span className="source-session-title">{name}</span>
        {unread && <span className="sr-only"> {unread}</span>}
        <CodeSessionStatusAnnouncement view={view} /></span>
    </CurrentSidebarRow>
  </div>;
}

/** The routines section's rows (or its empty line). `shiftStyle`: the sidebar's drag shift for a row key. */
export function SidebarRoutineRows({ shiftStyle }) {
  const { rows: list, routineRows, host } = useSidebarRoutines();
  const [menu, setMenu] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [deleting, setDeleting] = useState(false);
  useEffect(() => { if (menu && !routineRows.some((row) => row.id === menu.routine.id)) setMenu(null); }, [menu, routineRows]);
  if (list === null) return null;
  const remove = async () => {
    const routine = confirm;
    if (!routine || deleting) return;
    setDeleting(true);
    try {
      await desktop()?.call('local-routines', { action: 'delete', id: routine.id });
      host.onTaskDeleted?.(routine.id);
      setConfirm(null);
    } catch (reason) {
      host.onError?.(reason);
    } finally { setDeleting(false); }
  };
  return <>
    {routineRows.length === 0
      ? <p className="source-empty-group">{t('No routines yet')}</p>
      : routineRows.map((routine) => <RoutineRow key={routine.id} routine={routine} shiftStyle={shiftStyle}
        selected={host.selectedId === routine.id} menuOpen={menu?.routine.id === routine.id}
        onOpen={() => host.onOpenTask?.(routine.id)}
        onMenu={({ toggle, ...at }) => setMenu((current) => (toggle && current?.routine.id === routine.id && !current.point ? null : { routine, ...at }))} />)}
    {menu && <RoutineMenu routine={menu.routine} anchor={menu.anchor} point={menu.point} onClose={() => setMenu(null)}
      onEdit={() => { setMenu(null); host.onOpenTask?.(menu.routine.id); }}
      onMarkRead={host.onMarkRead ? () => { setMenu(null); host.onMarkRead(menu.routine.markableIds); } : undefined}
      onDelete={() => { setMenu(null); setConfirm(menu.routine); }} />}
    {confirm && <SourceConfirmationDialog title={t('Delete routine?')}
      body={t('“{name}” and its schedule will be deleted. The sessions it started are kept.', { name: confirm.name ?? t('Untitled') })}
      confirmLabel={t('Delete')} confirmVariant="danger" pending={deleting} onConfirm={remove} onCancel={() => setConfirm(null)} />}
  </>;
}
