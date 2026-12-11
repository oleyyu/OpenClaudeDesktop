// R4g-routines RT5 (tasks-code-routines WI-5, D32) + library-37 (claude-6.28899.6-1to1-20261130): the Code mode Routines
// page. Mounted on src/generated/code-routines-v4 (4.16336.0 slice over cds-core + routines-shared-v4 with cited 6.28899.6
// ports from cbd6c85c8-DhJmjDyn.js / cfc18e0f4-C_Dr7nA2.js / cd75b47e6-CkRhdr3A.js) inside its two hosts:
//   RoutinesSharedHost   (src/source-routines-shared-adapters.jsx) the router (a /code/routines/<id> push selects that
//                        task here), the shared-31 zp bridge the card menu calls, and the form's model list;
//   CodeRoutinesHost     (src/source-code-routines-v4-adapters.jsx) the CCDScheduledTasks bridge, the LocalSessions /
//                        FileSystem methods this host has, isGitRepo and the bypass mode's availability.
// Both bridges are local-routines (kind 'code') through src/code-routine-model.mjs; Run now goes to the main process
// runner (routine-runner.mjs). The selection is main.jsx's routineSelection ("new-local" is the create page).
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CodeRoutinesPage } from './generated/code-routines-v4/index.mjs';
import { CodeRoutinesHostProvider, ccdSessionsStore } from './source-code-routines-v4-adapters.jsx';
import { CdsRouterContext, store_shared8_bv as cdsCcdSessionsStore } from './cds-core.mjs';
import { RoutinesSharedHost } from './source-routines-shared-adapters.jsx';
import { codeRoutineModels, codeRoutineSessions, createCodeLocalSessions, createCodeRoutinesBridge, routineHrefTarget } from './code-routine-model.mjs';
import { surfaceSessions } from '../electron/surface-policy.mjs';

const desktopEvents = (handler) => globalThis.window?.desktop?.onEvent?.(handler);

// ui-bugcheck routines-1: the routine query (the card menu's ?edit=true) is the page's search (useSearchParams), and
// cdbc75b4b Qt also requires it in the window's own location (Zt: `new URLSearchParams(window.location.search)`) before
// it opens the edit form, then clears it with a router replace over the window path (shared-18 XW). Only these keys are
// mirrored into the window URL (history.replaceState: no navigation); the rest of its query is left alone.
const ROUTINE_WINDOW_PARAMS = ['edit'];
function mirrorWindowSearch(search) {
  const location = globalThis.window?.location, history = globalThis.window?.history;
  if (!location || typeof history?.replaceState !== 'function') return;
  const want = new URLSearchParams(search ?? ''), have = new URLSearchParams(location.search);
  let changed = false;
  for (const key of ROUTINE_WINDOW_PARAMS) {
    const value = want.get(key);
    if (value === null ? !have.has(key) : have.get(key) === value) continue;
    changed = true;
    if (value === null) have.delete(key); else have.set(key, value);
  }
  if (!changed) return;
  const text = have.toString();
  history.replaceState(history.state, '', `${location.pathname}${text ? `?${text}` : ''}${location.hash}`);
}
// XW's replace (`${pathname}?${rest}`) over the window's own path: the routine query left once a key was cleared.
function windowPathSearch(href) {
  const location = globalThis.window?.location;
  if (!location || typeof href !== 'string') return null;
  let url;
  try { url = new URL(href, location.href); } catch { return null; }
  if (url.pathname !== location.pathname) return null;
  const kept = new URLSearchParams();
  for (const key of ROUTINE_WINDOW_PARAMS) if (url.searchParams.has(key)) kept.set(key, url.searchParams.get(key));
  const text = kept.toString();
  return text ? `?${text}` : '';
}

// isGitRepo is read during render (shared-11 km): a folder's answer comes from workspace-info once and is cached;
// undefined while unknown (the worktree switch stays off until it is known).
function useGitRepoCache(localSessions) {
  const [known, setKnown] = useState({});
  const asked = useRef(new Set());
  useEffect(() => () => { asked.current = new Set(); }, [localSessions]);
  return useCallback((cwd) => {
    if (typeof cwd !== 'string' || !cwd) return undefined;
    if (Object.prototype.hasOwnProperty.call(known, cwd)) return known[cwd];
    if (!asked.current.has(cwd)) {
      asked.current.add(cwd);
      const ask = asked.current;
      Promise.resolve().then(() => localSessions.isGitRepo(cwd)).catch(() => false)
        .then((value) => { if (ask === asked.current) setKnown((map) => ({ ...map, [cwd]: value === true })); });
    }
    return undefined;
  }, [known, localSessions]);
}

// R4i-routines RI2: c749529a1 I's LocalSessions.getAll for the folder field's Recent list (c0fd2fda3 `Me(!0)` = c749529a1 I: its sessions g → v):
// the host's Code sessions with a folder, each with main.cjs 'recent-folder-sessions' fields (originCwd, folderExists,
// isScratchWorkspace; the same read as the composer's folder picker in main.jsx) and its times in ms (createdAt orders
// a folder against its dismissal, lastActivityAt its recency). `read()` returns the current { sessions, metadata }.
const timeMs = (value) => typeof value === 'number' && Number.isFinite(value) ? (value < 1e12 ? value * 1000 : value)
  : typeof value === 'string' && Number.isFinite(Date.parse(value)) ? Date.parse(value) : undefined;
export function codeRoutineRecentSessions(call, read) {
  return async () => {
    const { sessions = [], metadata = {} } = read() ?? {};
    const rows = surfaceSessions(Array.isArray(sessions) ? sessions : [], 'code', metadata)
      .filter((session) => typeof session?.id === 'string' && typeof session.cwd === 'string' && session.cwd);
    if (!rows.length) return [];
    const fields = await call('recent-folder-sessions', { sessions: rows.map(({ id, cwd }) => ({ id, cwd })) });
    return rows.map((session) => {
      const createdAt = timeMs(session.createdAt) ?? timeMs(session.updatedAt);
      const lastActivityAt = timeMs(session.updatedAt) ?? createdAt;
      const own = fields && typeof fields === 'object' ? fields[session.id] : undefined;
      return { sessionId: session.id, cwd: session.cwd, ...(createdAt !== undefined && { createdAt }),
        ...(lastActivityAt !== undefined && { lastActivityAt }), ...(own && typeof own === 'object' ? own : {}) };
    });
  };
}

// ui-display-bugcheck-20261210 D-03: the History records in the shared CCD sessions store (cds-core store_shared8_bv),
// which the Code sidebar draws its rows from (frame-sidebar-nav shared-8 ky boots it once from the host's LocalSessions
// bridge; it is not re-read on a route change). Before, the page replaced the store's list with its runs and wrote
// { sessions: [], isInitialized: false } on unmount, so the sidebar kept an empty Recents until a restart.
// Here the page only appends copies of its records (each one carries scheduledTaskId; the official nav keeps such
// records out of Recents — shared-39 `!e.scheduledTaskId`, shared-57 Bm — so an idle run adds no sidebar row) after the
// sidebar's own records, which are never changed: a sessionId lookup (shared-8 `sessions.find`) still reaches the
// sidebar's record first. The copies come back when the store re-reads its list (shared-8 wy on "initialized") and are
// removed, and only they, by dispose(). A copy is marked with an enumerable symbol key, which the store's own patches
// (shared-8 kv / the archive pass: `{ ...i, ...t }` over every record with the id) carry over, so a patched copy is still
// the page's and is never left behind as a second record.
const ROUTINE_HISTORY_COPY = Symbol('routine-history-copy');
export function routineHistoryOverlay(store) {
  const mine = (record) => record?.[ROUTINE_HISTORY_COPY] === true;
  let appended = [], applying = false, unsubscribe = null;
  const apply = () => {
    const list = store.getState().sessions ?? [];
    const base = list.filter((record) => !mine(record));
    const at = base.length;
    if (list.length === at + appended.length && appended.every((record, index) => list[at + index] === record)) return;
    applying = true;
    try { store.setState({ sessions: [...base, ...appended] }); } finally { applying = false; }
  };
  return {
    set(records) {
      appended = (Array.isArray(records) ? records : []).filter((record) => typeof record?.sessionId === 'string' && record.scheduledTaskId)
        .map((record) => ({ ...record, [ROUTINE_HISTORY_COPY]: true }));
      unsubscribe ??= store.subscribe(() => { if (!applying) apply(); });
      apply();
    },
    dispose() {
      unsubscribe?.(); unsubscribe = null;
      appended = [];
      apply();
    },
  };
}

// The page's two host values ({ shared, host }) and its History records (routineHistoryOverlay); SourceCodeRoutines provides them.
export function useCodeRoutinesHosts({ call, selectedId = null, onSelect, models = [], bypassEnabled = false,
  executionProfile = {}, sessions = [], sessionMetadata = {}, state = {}, sessionsReady = true, subscribe = desktopEvents }) {
  const [rows, setRows] = useState(null);
  const profile = useRef(executionProfile);
  profile.current = executionProfile;
  const recentSource = useRef({ sessions, metadata: sessionMetadata });
  recentSource.current = { sessions, metadata: sessionMetadata };
  // ui-bugcheck routines-2: a deleted task's sessions are archived against the host's current sessions.
  const bridge = useMemo(() => createCodeRoutinesBridge({ call, subscribe, executionProfile: () => profile.current, onRows: setRows,
    sessions: () => recentSource.current }), [call, subscribe]);
  const localSessions = useMemo(() => createCodeLocalSessions({ call }), [call]);
  const isGitRepo = useGitRepoCache(localSessions);
  const getAll = useMemo(() => codeRoutineRecentSessions(call, () => recentSource.current), [call]);

  // The detail's History (Cl reads the CCD sessions store — cds-core store_shared8_bv in code-routines-v4): the
  // scheduler's runs with a session, the sessions that name a task in their metadata. That store is also the Code
  // sidebar's only list (ui-display-bugcheck-20261210 D-03): the page adds its History records to it (routineHistoryOverlay)
  // and never replaces or empties it. The legacy ccdSessionsStore (a host-only store, no sidebar) keeps the old full writes.
  const routineRecords = useMemo(() => (rows ? codeRoutineSessions(rows, { sessions, metadata: sessionMetadata, state }) : []),
    [rows, sessions, sessionMetadata, state]);
  useEffect(() => {
    ccdSessionsStore.setState({ sessions: routineRecords, isInitialized: rows !== null && sessionsReady, archivedRowsPending: false });
  }, [routineRecords, rows, sessionsReady]);
  useEffect(() => () => ccdSessionsStore.setState({ sessions: [], isInitialized: false }), []);
  const overlay = useMemo(() => routineHistoryOverlay(cdsCcdSessionsStore), []);
  useEffect(() => { overlay.set(routineRecords); }, [overlay, routineRecords]);
  useEffect(() => () => overlay.dispose(), [overlay]);

  const select = useCallback((id) => onSelect?.(id ?? null), [onSelect]);
  // The search belongs to the task it was pushed with: another selection (the sidebar, Back) shows none.
  const [query, setQuery] = useState({ id: null, search: '' });
  const navigate = useCallback((href) => {
    const target = routineHrefTarget(href);
    if (target) {
      const search = target.id ? target.search ?? '' : '';
      mirrorWindowSearch(search);
      setQuery({ id: target.id, search });
      select(target.id);
      return;
    }
    const rest = windowPathSearch(href);
    if (rest !== null) {
      mirrorWindowSearch(rest);
      setQuery((current) => ({ ...current, search: rest }));
    }
  }, [select]);
  const search = query.id !== null && query.id === selectedId ? query.search : '';
  useEffect(() => { if (!search) mirrorWindowSearch(''); }, [search]);
  useEffect(() => () => mirrorWindowSearch(''), []);
  const routineModels = useMemo(() => codeRoutineModels(models), [models]);
  const shared = useMemo(() => ({
    navigate, pathname: selectedId ? `/code/routines/${encodeURIComponent(selectedId)}` : '/code/routines', search, bridge, models: routineModels,
  }), [navigate, selectedId, search, bridge, routineModels]);
  // cds-core links (the card's Card.Link, the card menu's Edit item: shared-frame fa) navigate through CdsRouterContext;
  // without it they fall back to a plain <a href> that main.cjs will-navigate drops (source-projects.jsx does the same).
  const cdsRouter = useMemo(() => ({ navigate: (href) => navigate(href) }), [navigate]);
  const host = useMemo(() => ({
    bridge,
    localSessions: { start: localSessions.start, getLocalBranches: localSessions.getLocalBranches, getAll, getDetectedProjects: localSessions.getDetectedProjects },
    browseFolder: localSessions.browseFolder, isGitRepo, bypassAvailable: bypassEnabled === true,
  }), [bridge, localSessions, getAll, isGitRepo, bypassEnabled]);
  return { shared, host, select, cdsRouter };
}

export function SourceCodeRoutines(props) {
  const { selectedId = null, onSession } = props;
  const { shared, host, select, cdsRouter } = useCodeRoutinesHosts(props);
  const openSession = useCallback((sessionId) => { if (sessionId) onSession?.(sessionId); }, [onSession]);
  return <RoutinesSharedHost.Provider value={shared}><CdsRouterContext.Provider value={cdsRouter}>
    <CodeRoutinesHostProvider value={host}>
      <CodeRoutinesPage scheduledTaskId={selectedId ?? undefined} onNavigate={select} onOpenSession={openSession} />
    </CodeRoutinesHostProvider>
  </CdsRouterContext.Provider></RoutinesSharedHost.Provider>;
}
