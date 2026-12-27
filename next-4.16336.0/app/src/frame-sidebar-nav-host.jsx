// Host of the sidebar nav body on Claude Desktop 4.16336.0 (surfaces-prod-3 sidebar lane; plan
// analysis/claude-4.16336.0-migrate-20261104/surfaces-prod-3/nav-plan/plan.json bStage step 2).
//
// The official nav body is sliced, not written here: generated/frame-sidebar-nav SidebarNavBody (shared-22 PI, mounted by
// src/frame-sidebar-nav-body.jsx after this table is installed) with the New
// row, the Search row, the destination list and the session lists. Every declaration the slice stops at is a named boundary
// of scripts/extract-frame-sidebar-nav.mjs, dispatched through the generated src/frame-sidebar-nav-adapter.mjs to the table
// below (installFrameSidebarNavHost). The frame-sidebar boundaries the nav reaches too (`reuse`) are answered once, by
// frame-sidebar-host.jsx; this module answers the rest from main.jsx's state (FrameSidebarNavHost `value`).
//
// Kinds of answers (HOST_ANSWERS):
//   host    OpenClaude state or actions under the official shape (LocalSessions over the local Code sessions in the official
//           LocalSessionManager.getSessionList record shape, asar/.vite/build/index.chunk-CqaSnEfn.js formatSessionForEvent;
//           the scheduler; preferences; the route; the palette; toasts; dialogs);
//   gate    the fixed answer of an official gate on this desktop (host-growthbook.mjs: a flag the table does not list is
//           not in the payload);
//   gap     an official service the host does not have (telemetry, RUM, the claude.ai API: un-stubbed paths answer the
//           official custom-3p 503, asar/.vite/build/index.chunk-Du-Wqi0E.js), or a lazily loaded official chunk this
//           pass does not ship (the slot draws nothing: the official no-ui / fail-open state; a loader rejects).
import React, { createContext, useContext, useEffect, useLayoutEffect, useMemo, useSyncExternalStore } from "react";
import { installFrameSidebarNavHost } from "./frame-sidebar-nav-adapter.mjs";
import { QueryClient, QueryClientProvider } from "./generated/files-changes-v4/file-browser-query.mjs";
import { HOST_GROWTHBOOK, growthBookFlagKey } from "./host-growthbook.mjs";
// U-ALL-FIX-1126 Q5: the hub look's official inputs (two GrowthBook features, the marble_heron account feature).
import { hubLookFlag, hubLookGrowthBookClient, installHubLookAccountFeatures } from "./frame-sidebar-hub-look.mjs";
import { useStartIntl } from "./source-code-start-adapters.jsx";
import { useSourceToasts } from "./source-toast.jsx";
// cds-core wave 8 (W8-M6): shared-25 tu, the official frame pathname store (store_shared25_tu), is held by cds-core; the host
// projects main.jsx's route into it through its own setState (no shadow store). shared-62 Qk: the one host answer.
import { store_shared25_tu as officialPathnameStore, store_shared8_Y_ as officialUnreadStore, store_shared0_S0 as officialAccountFeaturesStore, store_shared2_wH as officialCoworkReadStore, store_shared92_Y as officialFrameStore } from "./cds-core.mjs";
import { isSessionRunning, ownerThreadId } from "./state.js";
import { routineUnreadState } from "./sidebar-routines-model.mjs";
import { coworkReadState, readStateMarkedRead } from "./frame-sidebar-read-state.mjs";
import { localizeCloudEnvironmentLabel, parseCloudRepoInfo } from "./sessions-page-model.mjs";
import { connectV4CycleGroups } from "./session-cycle-adapters.mjs";
import { useServedDeploymentConfig } from "./source-routine-cowork-adapters.jsx";
// shared-7 zg (useEffectiveErrorCategory): the one host answer the home and the Code sidebar status glyph (code-current-v4
// sidebar-status-glyph.mjs W_) already use — the official no-billing result `{effectiveCategory: e, billingNotSelfManageable}`.
import { useHomeEffectiveErrorCategory } from "./source-home-v4-adapters.jsx";
import { sessionName, timestampMs } from "./sidebar-model.js";
import { sidebarRoutinesStore } from "./source-sidebar-routines-adapters.jsx";
// shared-1 C6 (useShortcut) for the two ids the nav asks (shared-21 rj / gj: command_palette, search_palette): the host's own
// binding table for the chords main.jsx's window keydown really handles (shortcuts-dialog-model.mjs GENERAL rows "search"
// cmd+k and "search-palette" cmd+shift+k, matched by globalShortcutCommand), and the host's GV matcher.
import { isMacPlatform, shortcutsDialogSections } from "./shortcuts-dialog-model.mjs";
import { shortcutMatches } from "./chat-side-chat-model.mjs";

export const NATIVE_REMOTE_NAV_BADGE = true;
export { parseCloudRepoInfo };

if (typeof globalThis.__openclaudeCloudFilterEnabled !== "boolean") {
  globalThis.__openclaudeCloudFilterEnabled = false;
}
/**
 * Toggle whether the sidebar's Filter by › Environment menu exposes `"Cloud"` (`"remote"`).
 * Defaults to `false` on non-Antigravity cores and flips to `true` when Antigravity Cloud is enabled
 * or any Cloud session is live. Mirrors onto `officialFrameStore` so `shared-20#zD`/`qD` react live.
 */
export function setCloudFilterEnabled(enabled) {
  const next = enabled === true;
  globalThis.__openclaudeCloudFilterEnabled = next;
  if (officialFrameStore.getState().hostCloudFilterEnabled !== next) {
    officialFrameStore.setState({ hostCloudFilterEnabled: next });
  }
  return next;
}

export const FrameSidebarNavHostContext = createContext(null);
function useHost() {
  const host = useContext(FrameSidebarNavHostContext);
  if (!host) throw Error("frame-sidebar-nav: FrameSidebarNavHost is not mounted above the official nav body");
  return host;
}
let live = null;
// U-NAV-MENU: the official session row's right-click / ⋯ menu (frame-sidebar-nav-session-actions.jsx, the host answer for the
// not-shipped c39a247c4) opens the host's own session menu through main.jsx's value.
// The menu opens with the official pin state (the user may have pinned the row by dragging it to Pinned), which main.jsx
// copies into the session's metadata so the menu offers Pin or Unpin to match.
export function openNavSessionMenu(id, at) { return live?.openSessionMenu?.(id, { ...at, starred: navPins ? !!navPins.get(id) : undefined }) ?? false; }
// The official Code pins ({ get, set, list }: shared-39 Kf / Jf / qf), provided by frame-sidebar-nav-body.jsx once the nav graph is loaded.
let navPins = null;
export function provideNavPins(pins) { navPins = pins; }
function normalizeCloudPinKey(id) {
  if (typeof id !== "string") return null;
  const clean = id.trim();
  if (!clean) return null;
  return clean.startsWith("cloud:") ? clean : `cloud:${clean}`;
}
/** Remove a closed Cloud session's pin from `dframe-starred-code` so ephemeral cloud:* IDs never leak. */
export function clearCloudPin(id) {
  const key = normalizeCloudPinKey(id);
  if (!key || !navPins?.set) return false;
  if (typeof navPins.get === "function" && !navPins.get(key)) return false;
  navPins.set(key, false);
  return true;
}
/** Prune any stale `cloud:*` IDs from `dframe-starred-code` that are not in the active Cloud session ID set. */
export function pruneStaleCloudPins(activeCloudIds) {
  if (!navPins?.set || typeof navPins.list !== "function") return [];
  const active = new Set();
  for (const raw of activeCloudIds ?? []) {
    const key = normalizeCloudPinKey(raw);
    if (key) active.add(key);
  }
  const removed = [];
  for (const id of navPins.list() ?? []) {
    if (typeof id === "string" && id.startsWith("cloud:") && !active.has(id)) {
      navPins.set(id, false);
      removed.push(id);
    }
  }
  return removed;
}
// v4 sidebar jump-hints store setter (shared-57 RC), provided by frame-sidebar-nav-body.jsx once the nav graph is loaded.
let navJumpHintsSetter = null;
export function provideNavJumpHints(setter) { navJumpHintsSetter = typeof setter === "function" ? setter : null; }
export function setNavJumpHints(hintsByRowKey) { navJumpHintsSetter?.(hintsByRowKey ?? null); }
// Group by › Model (frame-sidebar-nav-groups.jsx NAV_GROUP_ANSWERS), provided by frame-sidebar-nav-body.jsx once the nav graph
// is loaded: the answers read nav exports, so this module (installed before the nav evaluates) reaches them at call time.
let navGroups = null;
export function provideNavGroups(answers) { navGroups = answers; }
/** Import Core: show the Code list by core (Group by › Core) once a core is added to the sidebar. */
export function chooseNavCoreGroups(on = true) { navGroups?.chooseCoreGroups?.(on); }
const groupAnswer = (name) => (...args) => {
  if (!navGroups) throw Error(`frame-sidebar-nav host capability ${name}: frame-sidebar-nav-groups.jsx is not provided`);
  return navGroups[name](...args);
};
// Host → official: a record whose isStarred (metadata `pinned`) changed is written to the official pins; on the first list,
// only the host's pinned rows are (a row pinned in the official store alone stays pinned).
function syncNavPins(previous, next) {
  if (!navPins) return;
  for (const [sessionId, record] of next) {
    const before = previous?.get(sessionId);
    const changed = previous ? !!before && !!before.isStarred !== !!record.isStarred : !!record.isStarred;
    if (changed && !!navPins.get(sessionId) !== !!record.isStarred) navPins.set(sessionId, !!record.isStarred);
  }
}
// Official → host (code-bugcheck sidebar-2): a Code row pinned or unpinned in the official store itself (dragged into or out of
// Pinned: shared-21 drop → shared-39 nD / rD → eD → uD → Jf, which writes only "dframe-starred-code") is written to the session
// metadata `pinned`, so the next launch's first list (syncNavPins) does not pin a row the user unpinned back. Called by
// frame-sidebar-nav-body.jsx NavPinsMirror with the official starred ids (shared-39 $f) after each change; the first call is
// the baseline. Only an id whose starred state changed and now differs from its published record is written: the host's own
// writes (syncNavPins above) already match the record, so they are not echoed back.
let observedNavPins = null;
export function mirrorNavPins(starredIds) {
  const now = new Set(starredIds ?? []), before = observedNavPins;
  observedNavPins = now;
  if (!before || !publishedSessions) return;
  let cloudChanged = false;
  for (const id of new Set([...before, ...now])) {
    const pinned = now.has(id);
    if (before.has(id) === pinned) continue;
    if (String(id).startsWith("cloud:")) { cloudChanged = true; continue; }
    const record = publishedSessions.get(id);
    if (!record || !!record.isStarred === pinned) continue;
    try { void Promise.resolve(live?.updateSessionMetadata?.(id, { pinned })).catch(() => {}); } catch {}
  }
  if (cloudChanged && typeof live?.onCloudPinsChanged === "function") {
    try { live.onCloudPinsChanged(new Set([...now].filter((id) => String(id).startsWith("cloud:")))); } catch {}
  }
}

const renderNothing = () => null;
const noEffect = () => undefined;
const notShipped = (what) => () => Promise.reject(Object.assign(Error(`frame-sidebar-nav: the official lazy chunk ${what} is not shipped in OpenClaude Desktop`), { name: "ChunkLoadError" }));

// ---- the official 3P stub answer (asar/.vite/build/index.chunk-Du-Wqi0E.js: "503 for un-stubbed API path") ---------------
const custom3pUnavailable = () => new Response(JSON.stringify({ type: "error", error: { type: "custom_3p_not_available", message: "Not available in OpenClaude Desktop" } }),
  { status: 503, headers: { "Content-Type": "application/json" } });
const apiFetcher = async () => custom3pUnavailable();

// ---- shortcuts: shared-1 C6 over the host's binding table ------------------------------------------------------------
// wave 8d sidebar lane. The answer stood at `useHost().shortcut?.(id) ?? { shortcutString: undefined, … }`, and no host value
// carries `shortcut`, so the official Search row (shared-21 rj: `{shortcutString: s} = An(i ? "search_palette" :
// "command_palette")`, passed as the nav row's `shortcut`, drawn by shared-18 iP `opacity-0 group-hover:opacity-100`) never
// had keys to show on hover. Official C6 returns `{description, shortcutString: T6(m[0]), matchShortcut, bindings}` over its
// table h6 (shared-1 yE `command_palette: {key: "k"}, search_palette: {key: "k", shift: !0}`, bE: cmd on a Mac, ctrl off it;
// T6 = `[...modifiers, key].join("+")`). The host binds exactly these chords itself (globalShortcutCommand: ⌘K / Ctrl+K
// "search", ⇧⌘K Meta only "search-palette"), so the bindings are read from that table: a Mac takes the row's keys, off a Mac
// cmd becomes ctrl only where the host also accepts Ctrl (search). Any other id keeps the earlier answer. C6's v6 (the
// shortcut analytics) is not sent.
const NAV_SHORTCUT_COMMANDS = Object.freeze({ command_palette: { command: "search", ctrlOffMac: true }, search_palette: { command: "search-palette", ctrlOffMac: false } });
const NO_SHORTCUT = Object.freeze({ description: undefined, shortcutString: undefined, matchShortcut: () => null, bindings: Object.freeze([]) });
function hostShortcutAnswer(id, mac) {
  const spec = NAV_SHORTCUT_COMMANDS[id];
  if (!spec) return null;
  const row = shortcutsDialogSections({ surface: "code", mac }).flatMap((section) => section.rows).find((r) => r.command === spec.command);
  if (!row) return NO_SHORTCUT;
  const bindings = row.keys.map((keys) => keys.split("+")).map((parts) => ({ key: parts.at(-1), modifiers: parts.slice(0, -1) }))
    .flatMap((b) => (mac ? [b] : spec.ctrlOffMac ? [{ ...b, modifiers: b.modifiers.map((m) => (m === "cmd" ? "ctrl" : m)) }] : []));
  const matchShortcut = (event) => {
    for (const binding of bindings) if (shortcutMatches(event, binding)) return event.repeat ? (event.preventDefault(), null) : binding;
    return null;
  };
  return { description: row.label, shortcutString: bindings[0] ? [...bindings[0].modifiers, bindings[0].key].join("+") : undefined, matchShortcut, bindings };
}
function useNavShortcut(id) {
  const host = useHost();
  const mac = isMacPlatform();
  const answer = useMemo(() => hostShortcutAnswer(id, mac), [id, mac]);
  return answer ?? host.shortcut?.(id) ?? NO_SHORTCUT;
}

// ---- route: the official pathname of main.jsx's route ---------------------------------------------------------------
// Desktop routes of 4.16336.0 (generated nav: "/epitaxy" Code home, `/epitaxy/${id}` a Code session, "/new" a new chat,
// `/chat/${id}` a chat, "/code/routines", "/customize", "/projects", "/cowork-artifact").
export function officialPathname({ mode, section = null, current = null, routineId = null, cloudSessionId = null } = {}) {
  if (mode === "code") {
    if (section === "routines") return routineId ? `/code/routines/${encodeURIComponent(routineId)}` : "/code/routines";
    if (!current && cloudSessionId) return `/epitaxy/${encodeURIComponent(`cloud:${cloudSessionId}`)}`;
    return current ? `/epitaxy/${encodeURIComponent(current)}` : "/epitaxy";
  }
  if (section === "customize") return "/customize";
  if (section === "projects") return "/projects";
  // U-12: the Cowork rail's Artifacts row is shared-21 "cowork-artifacts" (href shared-62 xu "/cowork-artifact"; LN lights it on
  // that exact pathname); "/artifacts" is the chorus row's, not drawn on this host.
  if (section === "artifacts") return "/cowork-artifact";
  // ui-display-bugcheck-20261210 D-05: the Chats / Tasks page (View all) is shared-57 ov "/chats", the inverse of the
  // "/chats" → showSessionsPage mapping below; LN lights no rail row there (before, the open session's `/cowork/${id}` or
  // "/new" stayed published, so that row kept data-selected / aria-current=page on the list page).
  if (section === "sessions") return "/chats";
  // U-03: an open Chat / Cowork session is its rail row's href (shared-92 tw, kind "cowork": `/cowork/${id}`), so the row is lit.
  return current ? `/cowork/${encodeURIComponent(current)}` : "/new";
}
// The inverse of officialPathname: an official pathname the sliced nav navigates to (destination rows, New, session rows,
// View all) as the host route. Paths of 4.16336.0: shared-21 IM / zM (chats /chats /recents; projects /projects; scheduled
// /scheduled-task; routines /claude-code-desktop/scheduled /epitaxy/scheduled /code/scheduled /code/routines; customize
// /customize /plugins /settings), shared-21 HN (epitaxy-apps /code/artifacts, artifacts /artifacts, cowork-artifacts /cowork-artifact), the New row (/new, /epitaxy)
// and the session rows (/epitaxy/:id, /chat/:id). `actions` are main.jsx's: openSurface(mode, id | null), openRoutines(id | null),
// openSection(section), openSettings(tab), showSessionsPage(mode). Returns false for a pathname the host has no route for.
const ROUTINE_PATHS = ["/claude-code-desktop/scheduled", "/epitaxy/scheduled", "/code/scheduled", "/code/routines", "/scheduled-task"];
const EPITAXY_PAGES = new Set(["scheduled", "projects", "flask"]);
const COWORK_PAGES = new Set(["projects", "project", "agent", "sessions", "new", "scheduled", "artifacts", "spaces", "space"]);
export function officialPathToHostRoute(to, actions, { mode } = {}) {
  const pathname = String(to ?? "").split(/[?#]/)[0].replace(/\/+$/, "") || "/";
  const id = (match) => decodeURIComponent(match[1]);
  let match;
  if (pathname === "/epitaxy" || pathname === "/code") return actions.openSurface("code", null), true;
  if ((match = /^\/epitaxy\/cloud\/([^/]+)$/.exec(pathname))) return actions.openSurface("code", `cloud:${id(match)}`), true;
  if ((match = /^\/epitaxy\/([^/]+)$/.exec(pathname)) && !EPITAXY_PAGES.has(match[1])) return actions.openSurface("code", id(match)), true;
  // bugcheck-20261206 #25: the merged rail's New (shared-123 `/new`, sent for Chat and Cowork alike) is the home of the rail it
  // was pressed in; Cowork's New (and archiving the open task from its row) stays in Cowork instead of landing on Chat.
  if (pathname === "/new") return actions.openSurface(mode === "cowork" ? "cowork" : "chat", null), true;
  // U-03: a "Chats and tasks" row (shared-39 IT, ref kind "cowork": shared-92 tw `${ql}/${id}`, ql "/cowork"); the other
  // "/cowork/…" pages (projects, project, agent, sessions, …) are not session ids.
  if ((match = /^\/cowork\/([^/]+)$/.exec(pathname)) && !COWORK_PAGES.has(match[1])) return actions.openSurface("cowork", id(match)), true;
  if ((match = /^\/chat\/([^/]+)$/.exec(pathname))) return actions.openSurface("chat", id(match)), true;
  for (const base of ROUTINE_PATHS) {
    if (pathname === base) return actions.openRoutines(null), true;
    if (pathname.startsWith(base + "/")) return actions.openRoutines(decodeURIComponent(pathname.slice(base.length + 1))), true;
  }
  if (pathname === "/customize" || pathname.startsWith("/customize/") || pathname === "/plugins" || pathname.startsWith("/plugins/")) return actions.openSettings("customize-skills"), true;
  if (pathname === "/projects" || pathname === "/cowork/projects") return actions.openSection("projects"), true;
  // U-12: "/cowork-artifact" is the Cowork rail's Artifacts row (shared-21 "cowork-artifacts", href shared-62 xu); only the
  // exact path: "/cowork-artifact/<id>" (shared-62 Su) is one artifact, which the host has no page for.
  if (pathname === "/artifacts" || pathname === "/code/artifacts" || pathname === "/cowork-artifact") return actions.openSection("artifacts"), true;
  if (pathname === "/chats" || pathname === "/recents") return actions.showSessionsPage(mode === "code" ? "code" : mode ?? "chat"), true;
  return false;
}
// shared-25 tu (the frame pathname store): the official store cds-core holds (wave 8); main.jsx's route is written through its
// setState with the same fields the host wrote before (pathname, pendingPathname cleared, arrival "navigation").
function publishPath(pathname) {
  if (officialPathnameStore.getState().pathname === pathname) return;
  officialPathnameStore.setState({ pathname, pendingPathname: null, arrival: "navigation" });
}
// tu is a vanilla zustand store (cds-core shared-25 `tu = bi()(…)`, read officially through useStore: shared-25 ru = vi(nu, e));
// the host reads it the same way, through React's useSyncExternalStore over its subscribe / getState.
function usePathnameSelect(selector) {
  const read = () => selector(officialPathnameStore.getState());
  return useSyncExternalStore(officialPathnameStore.subscribe, read, read);
}
function routerLocation(pathname) {
  const location = Object.freeze({ pathname, search: Object.freeze({}), searchStr: "", hash: "", href: pathname, state: Object.freeze({}) });
  return Object.freeze({ location, resolvedLocation: location, matches: Object.freeze([]), status: "idle", isLoading: false });
}
function useRouterState(options) {
  const pathname = usePathnameSelect((state) => state.pathname);
  const state = useMemo(() => routerLocation(pathname), [pathname]);
  return typeof options?.select === "function" ? options.select(state) : state;
}
const navigateTo = (to) => live?.navigateOfficial?.(typeof to === "string" ? to : to?.to ?? to?.href);
// The frame's router boundary (frame-sidebar-host.jsx routeTo) hands the nav body's pushes here: true when main.jsx took the
// pathname as one of its routes (officialPathToHostRoute), false for a pathname the host has no route for.
export const navigateOfficialPathname = (pathname) => live?.navigateOfficial?.(pathname) === true;
const tanStackRouter = Object.freeze({
  navigate: (options) => navigateTo(options), history: Object.freeze({ back: () => live?.travel?.(-1), forward: () => live?.travel?.(1) }),
  preloadRoute: () => Promise.resolve(), buildLocation: (options) => routerLocation(String(options?.to ?? officialPathnameStore.getState().pathname)).location,
  get state() { return routerLocation(officialPathnameStore.getState().pathname); },
});

// ---- desktop bridges ---------------------------------------------------------------------------------------------------
// LocalSessions (shared-0 qO = globalThis["claude.web"].LocalSessions): the local Code sessions as the official main
// process formats them (formatSessionForEvent: sessionId, cwd, originCwd, isRunning, turnRunning, createdAt,
// lastActivityAt, title, model, isArchived, isStarred, branch, worktreePath, worktreeName). getSessionList also carries
// loadGeneration / archivedPending (archived rows are listed with the rest: nothing deferred). main.jsx passes the Code
// sessions in every mode (the manager's list does not follow the shown surface) and their load state (localSessionsState).
// The local session is a Codex thread (name, createdAt / updatedAt in seconds); the official record's times are epoch
// milliseconds (Date.now(); sidebar-model.js timestampMs) and its title is the shown name (sessionName: the thread name, else its preview).
//   isRunning / pendingToolPermissions are the row's status inputs (shared-39 dp: `mp(e) ? "requires_action" : e.isRunning ||
//     … ? "running" : "idle"`, mp = pendingToolPermissions with an entry that is not a `confirm_` CLI tool use; shared-39 GT →
//     liveStatus → shared-57 lC → shared-20 hN: the 6px status dot, muted while running, warning while awaiting input, none
//     when idle). The host's facts come from main.jsx's engine state (officialSessionLive below), not from the session record.
export function officialLocalSession(session, meta = {}, live = {}) {
  return {
    // A worktree session's repository is in its metadata (main.cjs thread/start: worktreeOrigins → sessionMetadata.originCwd);
    // the core thread only knows the worktree folder, and the official nav groups and names rows by `originCwd || cwd`.
    sessionId: session.id, cwd: session.cwd, originCwd: meta.originCwd ?? session.originCwd ?? session.cwd,
    isRunning: !!live.running, turnRunning: !!live.running,
    ...(live.hasBackgroundActivity ? { hasBackgroundActivity: true } : {}),
    ...(live.hasBackgroundWork ? { hasBackgroundWork: true } : {}),
    pendingToolPermissions: live.pendingToolPermissions,
    createdAt: timestampMs(session.createdAt ?? session.updatedAt), lastActivityAt: timestampMs(session.updatedAt ?? session.createdAt),
    title: meta.title ?? session.title ?? (sessionName(session) || undefined), model: session.model, branch: session.branch,
    worktreePath: session.worktreePath, worktreeName: session.worktreeName,
    isArchived: !!(meta.archived ?? session.archived), isStarred: !!meta.pinned,
  };
}
// The engine facts of one Code session for officialLocalSession, as the classic sidebar reads them
// (sidebar-session-current-model.mjs currentSidebarSession): a turn is active, and the approvals waiting on the session (a
// sub-agent's count for the session that owns it). The list keeps its identity while the same requests wait, so the bridge's
// record comparison (sameSessionRecord) does not report an unchanged session.
const pendingLists = new Map(); // sessionId -> { key, list }
export function officialSessionLive(session, state = {}, { connected = true, hasBackgroundWork = false } = {}) {
  const running = isSessionRunning(session, state, { connected });
  const bgWork = Boolean(hasBackgroundWork && connected && state?.connected !== false);
  const bgFields = bgWork ? { hasBackgroundActivity: true, hasBackgroundWork: true } : null;
  const waiting = (state.approvals ?? []).filter((approval) => approval.params?.threadId && ownerThreadId(state, approval.params.threadId) === session.id);
  if (!waiting.length) { pendingLists.delete(session.id); return bgFields ? { running, pendingToolPermissions: undefined, ...bgFields } : { running, pendingToolPermissions: undefined }; }
  const key = waiting.map((approval, index) => String(approval.id ?? index)).join("\n");
  let held = pendingLists.get(session.id);
  if (held?.key !== key) pendingLists.set(session.id, held = { key, list: Object.freeze(waiting.map((approval, index) => Object.freeze({ requestId: String(approval.id ?? index) }))) });
  return bgFields ? { running, pendingToolPermissions: held.list, ...bgFields } : { running, pendingToolPermissions: held.list };
}
// Unread (shared-8 Z_ / $_ / ev over cds-core shared-8 Y_, the official renderer unread store; shared-39 GT `s = e.isUnread ||
// o.has(e.id)` → "ready", the accent dot): the host's truth is sessionMetadata[id].unread / explicitUnread (main.cjs
// sidebar-state "metadata"), mirrored into the official store after each commit. A change the official code makes in the
// store itself (markRead / markUnread / markUnreadExplicit) is written back to the host's metadata.
let mirroring = false;
const sameIds = (a, b) => a.length === b.length && a.every((id, index) => id === b[index]);
export function syncUnread(metadata, cloudUnread = null) {
  const next = routineUnreadState(metadata), held = officialUnreadStore.getState();
  const unreadIds = [...next.unreadIds], explicitUnreadIds = [...next.explicitUnreadIds];
  if (cloudUnread) {
    const unreadSet = new Set(unreadIds), explicitSet = new Set(explicitUnreadIds);
    const addCloud = (rawId, explicit) => {
      if (typeof rawId !== "string" || !rawId) return;
      const key = rawId.startsWith("cloud:") ? rawId : `cloud:${rawId}`;
      if (!unreadSet.has(key)) { unreadSet.add(key); unreadIds.push(key); }
      if (explicit && !explicitSet.has(key)) { explicitSet.add(key); explicitUnreadIds.push(key); }
    };
    if (cloudUnread instanceof Set || Array.isArray(cloudUnread)) {
      for (const id of cloudUnread) addCloud(id, false);
    } else if (typeof cloudUnread === "object") {
      for (const [id, entry] of Object.entries(cloudUnread)) {
        if (entry === true || entry?.unread === true) addCloud(id, entry?.explicitUnread === true);
      }
    }
  }
  // (the official store is persisted, "epitaxy-unread-v1": what it hydrated with is replaced by the host's metadata too)
  if (sameIds(unreadIds, held.unreadIds) && sameIds(explicitUnreadIds, held.explicitUnreadIds)) return;
  mirroring = true;
  try { officialUnreadStore.setState({ unreadIds, explicitUnreadIds }); } finally { mirroring = false; }
}
officialUnreadStore.subscribe((state, previous) => {
  if (mirroring) return;
  // electron/sidebar-read-state.cjs: explicitUnread = unread && !automatic.
  const write = (id, patch, options) => {
    try { void Promise.resolve(live?.updateSessionMetadata?.(id, patch, options)).catch(() => {}); } catch {}
  };
  const now = new Set(state.unreadIds), explicit = new Set(state.explicitUnreadIds), before = new Set(previous.unreadIds), wasExplicit = new Set(previous.explicitUnreadIds);
  for (const id of before) if (!now.has(id)) write(id, { unread: false });
  for (const id of now) if (!before.has(id) || explicit.has(id) !== wasExplicit.has(id)) write(id, { unread: true }, { automatic: !explicit.has(id) });
});
// U-ALL-FIX-1126 fix2 (sidebar vs Scheduled read state): a Cowork / Chat row's unread is shared-39 FE → shared-2 XH over the
// cds-core shared-2 wH readState, which shared-2 IH → jH(account.uuid) loads; the host account has no uuid, so it stayed null
// and every Cowork row read. frame-sidebar-read-state.mjs mirrors the host metadata into it (nothing is persisted: AH writes
// only under an account uuid); a read the official code records itself (shared-2 VH: mark read RH, opening the row HH; UH
// drops explicitUnread) is written back to the metadata.
let mirroringRead = false, mirroredMetadata = null;
export function syncCoworkReadState(metadata, options) {
  if (!options?.readOnly) mirroredMetadata = metadata;
  const held = officialCoworkReadStore.getState().readState, next = coworkReadState(metadata, held, Date.now(), options);
  if (next === held) return;
  mirroringRead = true;
  try { officialCoworkReadStore.setState({ readState: next }); } finally { mirroringRead = false; }
}
officialCoworkReadStore.subscribe((state, previous) => {
  if (mirroringRead) return;
  for (const id of readStateMarkedRead(previous.readState, state.readState)) {
    try { void Promise.resolve(live?.updateSessionMetadata?.(id, { unread: false })).catch(() => {}); } catch {}
  }
  // another writer (the Scheduled detail's restore) may bring back a watermark 0 the metadata has read since
  if (mirroredMetadata) syncCoworkReadState(mirroredMetadata, { readOnly: true });
});
// The bridge follows the official LocalSessionManager (asar/.vite/build/index.chunk-CqaSnEfn.js), whose renderer side is the
// sliced shared-8 ccdSessionsStore (ky boots once, from shared-22 bB: wy reads getSessionList, then ut.onOnEvent applies the
// manager's events):
//   getSessionList `async getSessionList(){await this.waitForInitialization();let e=this.getLoadGeneration(),
//     t=this.hasDeferredArchivedSessions(),n=Array.from(this.sessions.values())…;return{sessions:…formatSessionForEvent…,
//     loadGeneration:e,archivedPending:t}}` — it waits until the manager has loaded its sessions (here: main.jsx's
//     loadSessions, localSessionsState "loaded"; a settled init without a list is the IPC failure the store's catch takes:
//     "ipc_failed", loadFailed, the official Try again), and loadGeneration is the manager's, not one per call;
//   getAllSessions `return (await this.getSessionList()).sessions`;
//   the manager's events (`this.emit("event", {type: "initialized", sessionId: ""})` once a load phase settles; the per-
//     session session_updated / archived / unarchived with the formatted record) — the host emits them when main.jsx's
//     list changes after commit (syncLocalSessions): a new or changed record is session_updated, an isArchived flip
//     archived / unarchived, and a record gone from the list (a delete, or a core switch hiding the other core's
//     sessions: the host cannot tell them apart) is a reload — "initialized", on which the store re-reads the list (shared-8
//     Sy → wy(!0)) instead of tombstoning the id (shared-8 sy, "deleted").
let loadGeneration = 0;
let publishedSessions = null; // Map sessionId -> record of the last list the bridge answered from (null: not loaded yet)
const sessionListeners = new Set();
let initWaiters = [];
const sessionListError = () => Object.assign(Error("frame-sidebar-nav: the local session list did not load"), { name: "LocalSessionsLoadError" });
export function normalizeCloudNavRecord(record) {
  if (!record || typeof record !== "object") return record;
  const environmentName = record.environmentName !== undefined
    ? localizeCloudEnvironmentLabel(record.environmentName)
    : undefined;
  const repoInfo = parseCloudRepoInfo(
    { ...record, isCloud: true, ...(environmentName !== undefined ? { environmentName } : {}) },
    { fallbackToCloud: false },
  );
  const isStarred = record.isStarred !== undefined
    ? !!record.isStarred
    : !!(navPins?.get?.(record.sessionId));
  return {
    ...record,
    sessionType: record.sessionType ?? "remote",
    ...(repoInfo !== undefined ? { repoInfo } : { repoInfo: undefined }),
    ...(environmentName !== undefined ? { environmentName } : {}),
    isStarred,
    ...(record.lastUserMessage !== undefined ? { lastUserMessage: record.lastUserMessage } : {}),
    ...(record.taskSummary !== undefined ? { taskSummary: record.taskSummary } : {}),
    ...(record.error !== undefined ? { error: record.error } : {}),
    ...(record.errorCategory !== undefined ? { errorCategory: record.errorCategory } : {}),
    ...(record.errorAt !== undefined ? { errorAt: record.errorAt } : {}),
    ...(record.pendingAction !== undefined ? { pendingAction: record.pendingAction } : {}),
    ...(record.external_metadata !== undefined ? { external_metadata: record.external_metadata } : {}),
  };
}
function mergedLocalSessions(value) {
  const local = Array.isArray(value?.localSessions) ? value.localSessions : [];
  const cloud = Array.isArray(value?.cloudLocalSessions) ? value.cloudLocalSessions.map(normalizeCloudNavRecord) : [];
  return cloud.length ? [...local, ...cloud] : local;
}
function effectiveLocalState(value) {
  return (value?.cloudLocalSessions?.length ?? 0) > 0 ? "loaded" : (value?.localSessionsState ?? "loading");
}
function waitForInitialization() {
  const state = effectiveLocalState(live);
  if (state === "loaded" && publishedSessions !== null) return Promise.resolve();
  if (state === "failed") return Promise.reject(sessionListError());
  return new Promise((resolve, reject) => initWaiters.push({ resolve, reject }));
}
function emitSessionEvent(event) {
  for (const listener of [...sessionListeners]) {
    try { listener(event); } catch (error) { console.warn(`frame-sidebar-nav: LocalSessions '${event.type}' listener threw:`, error); }
  }
}
function sameSessionField(a, b) {
  if (Object.is(a, b)) return true;
  if (!a || !b || typeof a !== "object" || typeof b !== "object") return false;
  if (Array.isArray(a) || Array.isArray(b)) {
    return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((v, i) => sameSessionField(v, b[i]));
  }
  const keys = Object.keys(a);
  if (keys.length !== Object.keys(b).length) return false;
  return keys.every((key) => Object.hasOwn(b, key) && sameSessionField(a[key], b[key]));
}
const sameSessionRecord = (a, b) => Object.keys({ ...a, ...b }).every((key) => sameSessionField(a[key], b[key]));
// FrameSidebarNavHost's effect, after each commit of main.jsx's value (exported for the node test of the bridge).
export function syncLocalSessions(value) {
  if (value?.cloudEnabled !== undefined) {
    setCloudFilterEnabled(value.cloudEnabled === true || (Array.isArray(value?.cloudLocalSessions) && value.cloudLocalSessions.length > 0));
  } else if (Array.isArray(value?.cloudLocalSessions) && value.cloudLocalSessions.length > 0) {
    setCloudFilterEnabled(true);
  }
  const state = effectiveLocalState(value);
  if (state === "failed" && publishedSessions === null) { for (const waiter of initWaiters.splice(0)) waiter.reject(sessionListError()); return; }
  if (state !== "loaded") {
    if (publishedSessions !== null && [...publishedSessions.keys()].some((id) => String(id).startsWith("cloud:"))) {
      publishedSessions = new Map([...publishedSessions].filter(([id]) => !String(id).startsWith("cloud:")));
      loadGeneration++;
      emitSessionEvent({ type: "initialized", sessionId: "", loadGeneration });
    }
    return;
  }
  const next = new Map(mergedLocalSessions(value).map((record) => [record.sessionId, record]));
  const previous = publishedSessions;
  publishedSessions = next;
  syncNavPins(previous, next);
  if (previous === null) {
    loadGeneration++;
    for (const waiter of initWaiters.splice(0)) waiter.resolve();
    emitSessionEvent({ type: "initialized", sessionId: "", loadGeneration });
    return;
  }
  const removed = [...previous.keys()].some((id) => !next.has(id));
  let added = 0;
  for (const id of next.keys()) if (!previous.has(id) && ++added > 1) break;
  if (removed || added > 1) {
    loadGeneration++;
    emitSessionEvent({ type: "initialized", sessionId: "", loadGeneration });
    return;
  }
  for (const [sessionId, record] of next) {
    const before = previous.get(sessionId);
    if (before && (before === record || sameSessionRecord(before, record))) continue;
    if (before && before.isArchived !== record.isArchived)
      emitSessionEvent(record.isArchived ? { type: "archived", sessionId } : { type: "unarchived", sessionId, session: record });
    else emitSessionEvent({ type: "session_updated", sessionId, session: record });
  }
}
const sessionList = async () => {
  await waitForInitialization();
  return { sessions: [...publishedSessions.values()], loadGeneration, archivedPending: false };
};
const localSessions = Object.freeze({
  getAll: async () => (await sessionList()).sessions,
  getSessionList: sessionList,
  getSession: async (sessionId) => publishedSessions?.get(sessionId) ?? null,
  onOnEvent: (callback) => (sessionListeners.add(callback), () => sessionListeners.delete(callback)),
  reportSessionListLoad: async () => undefined,
  forkSession: (...args) => live?.sessionAction?.("fork", ...args),
  detachFromParent: (...args) => live?.sessionAction?.("detach", ...args),
  // tear-off halos, SSH / WSL / remote git, CLI session import, share, loadArchivedSessions (archived rows are listed with
  // the rest: archivedPending false): no such host services (absent members read undefined).
});
// U-03 (2026-11-16): LocalAgentModeSessions (shared-0 kO = globalThis["claude.web"].LocalAgentModeSessions), the desktop's
// local Cowork sessions. The official merged Chat / Cowork rail lists them under "Chats and tasks": shared-123 _x (started by
// frameMountResets bB) reads getSessionList into the local agent store J, shared-2 bK → Dx (Cs) hands them to shared-39 ME,
// which maps each with IT (ref kind "cowork", href shared-92 tw `/cowork/${id}`). The served claude.ai list (served Cowork
// recents, conversations) needs an organization this host does not have, so this bridge is where the host's Chat and Cowork
// sessions (main.jsx sidebarNavValue.agentSessions, officialAgentSession records) reach the rail; before it the bridge was
// absent and the section only ever drew "View all". Same manager contract as LocalSessions above: getSessionList waits for the
// loaded list; "initialized" re-reads it, session_updated / archived / unarchived follow one record (shared-123 _x kb / Db).
// U-ALL-FIX-1126 Q3 (chatIn3p = A): a Chat session is the official `sessionType: "chat"` record. With
// window.desktopBootFeatures.chatIn3p supported (electron/preload.cjs) cds-core shared-123 `vx` holds "chat", so the rail
// lists it as a chat (shared-123 Nx / Fx) and its menu is the chat one (shared-2 `isChatSession`: no Archive, "Delete chat").
// Cowork sessions keep sessionType unset ("agent" / "radar" are kinds the rail does not list).
export function officialAgentSession(session, meta = {}, live = {}) {
  return {
    sessionId: session.id, cwd: session.cwd,
    ...(meta?.surface === "chat" ? { sessionType: "chat" } : {}),
    title: meta.title ?? session.title ?? (sessionName(session) || undefined),
    createdAt: timestampMs(session.createdAt ?? session.updatedAt), lastActivityAt: timestampMs(session.updatedAt ?? session.createdAt),
    isRunning: !!live.running || !!live.hasBackgroundWork, pendingToolPermissions: live.pendingToolPermissions,
    isArchived: !!(meta.archived ?? session.archived), isStarred: !!meta.pinned,
    // fix2: the record's own unread (shared-2 XH `e.unread === !1 && !r` → read), the host metadata's (coworkReadState above)
    unread: meta?.unread === true,
  };
}
let publishedAgentSessions = null; // Map sessionId -> record (null: not loaded yet)
// bugcheck-20261206 #26: ids the official store has tombstoned (cds-core shared-123 yb: archived 'Db' / deleted 'Ob' / a row
// gone). Its bb drops every later 'session_updated' for such an id, so a session that comes back (Unarchive) is re-read
// through 'initialized' (the store's full list re-read), which the store has no tombstone check on.
const tombstonedAgentIds = new Set();
const agentListeners = new Set();
let agentWaiters = [];
function emitAgentEvent(event) {
  for (const listener of [...agentListeners]) {
    try { listener(event); } catch (error) { console.warn(`frame-sidebar-nav: LocalAgentModeSessions '${event.type}' listener threw:`, error); }
  }
}
export function syncAgentSessions(value) { // FrameSidebarNavHost's effect (exported for the node test)
  const state = value?.localSessionsState;
  if (state === "failed" && publishedAgentSessions === null) { for (const waiter of agentWaiters.splice(0)) waiter.reject(sessionListError()); return; }
  if (state !== "loaded") return;
  const next = new Map((value.agentSessions ?? []).map((record) => [record.sessionId, record]));
  const previous = publishedAgentSessions;
  publishedAgentSessions = next;
  if (previous !== null) for (const id of previous.keys()) if (!next.has(id)) tombstonedAgentIds.add(id);
  // A tombstoned session listed again unarchived, new or changed: only a full re-read shows it.
  const revived = [...next].some(([id, record]) => tombstonedAgentIds.has(id) && !record.isArchived
    && !(previous?.get(id) && (previous.get(id) === record || sameSessionRecord(previous.get(id), record))));
  for (const [id, record] of next) if (record.isArchived) tombstonedAgentIds.add(id);
  if (previous === null || revived || [...previous.keys()].some((id) => !next.has(id))) {
    for (const waiter of agentWaiters.splice(0)) waiter.resolve();
    emitAgentEvent({ type: "initialized", sessionId: "" });
    return;
  }
  for (const [sessionId, record] of next) {
    const before = previous.get(sessionId);
    if (before && (before === record || sameSessionRecord(before, record))) continue;
    if (before && before.isArchived !== record.isArchived) emitAgentEvent({ type: record.isArchived ? "archived" : "session_updated", sessionId });
    else emitAgentEvent({ type: "session_updated", sessionId });
  }
}
const agentSessionList = async () => {
  const state = live?.localSessionsState;
  if (!(state === "loaded" && publishedAgentSessions !== null)) {
    if (state === "failed") throw sessionListError();
    await new Promise((resolve, reject) => agentWaiters.push({ resolve, reject }));
  }
  return { sessions: [...publishedAgentSessions.values()], restPending: false };
};
async function agentSessionAction(action, sessionId, payload) {
  if (!live?.sessionAction) throw new Error(`LocalAgentModeSessions.${action}: the host session actions are not ready`);
  return live.sessionAction(action, sessionId, payload);
}
const agentModeSessions = Object.freeze({
  getAll: async () => (await agentSessionList()).sessions,
  getSessionList: agentSessionList,
  getSession: async (sessionId) => publishedAgentSessions?.get(sessionId) ?? null,
  onOnEvent: (callback) => (agentListeners.add(callback), () => agentListeners.delete(callback)),
  // sidebar-titlebar r1-01: the CoworkSessionRow actions (shared-2 Eq: archive vq, delete yq, rename / pin bq) over main.jsx's
  // own session actions; the list change comes back through syncAgentSessions (archived / initialized / session_updated).
  // The official menu asks before delete (shared-140 Od), so the host action runs without a second confirm.
  archive: (sessionId) => agentSessionAction("archive", sessionId),
  delete: (sessionId) => agentSessionAction("delete", sessionId),
  updateSession: async (sessionId, patch = {}) => {
    const { title, titleSource, isStarred, ...rest } = patch;
    if (Object.keys(rest).length) throw new Error(`LocalAgentModeSessions.updateSession: no host service for ${Object.keys(rest).join(", ")}`);
    if (typeof title === "string") await agentSessionAction("rename", sessionId, { name: title });
    if (typeof isStarred === "boolean") await live?.updateSessionMetadata?.(sessionId, { pinned: isStarred });
  },
  // folder grants / tab groups / scheduled-task runs / remote CU locks: no host service (absent members read undefined).
});
// CCDScheduledTasks (shared-0 tk = globalThis["claude.web"].CCDScheduledTasks): the host's local scheduler, the one app-level
// bridge main.jsx's SidebarRoutinesHost connects around this nav body (source-sidebar-routines.jsx connectSidebarRoutines:
// code-routine-model.mjs createCodeRoutinesBridge over local-routines, kind "code"). A member is present only when that
// bridge has it, so the official `!!t?.getAllScheduledTasks` (cds-core shared-31 Qf canList) and `if (!bridge?.x)` checks read
// the host's facts; the dispatch handshake (ackEvent, releaseDispatchClaim) and getScheduledTask / getScheduledTaskFileContent
// have no host service (absent). (wave 8c sidebar lane; was: members over live.scheduler / live.onScheduledTaskEvent, which
// main.jsx never provided, and no getAllScheduledTasks: the nav never saw a task, so Scheduled was never pinned.)
const schedulerMethod = (name) => {
  const bridge = sidebarRoutinesStore.getState().bridge;
  return typeof bridge?.[name] === "function" ? (...args) => bridge[name](...args) : undefined;
};
const scheduledTasks = Object.freeze({
  get getAllScheduledTasks() { return schedulerMethod("getAllScheduledTasks"); },
  get createScheduledTask() { return schedulerMethod("createScheduledTask"); },
  get updateScheduledTask() { return schedulerMethod("updateScheduledTask"); },
  get updateScheduledTaskStatus() { return schedulerMethod("updateScheduledTaskStatus"); },
  get onOnScheduledTaskEvent() { return schedulerMethod("onOnScheduledTaskEvent"); },
});
const appPreferences = Object.freeze({
  getPreferences: async () => live?.preferences ?? {},
  onPreferencesChanged: (callback) => live?.onPreferencesChanged?.(callback) ?? noEffect,
  setPreference: async (key, value) => live?.setPreference?.(key, value),
});
// AppFeatures (shared-25 Vi = globalThis["claude.settings"].AppFeatures): main.jsx's 4.16336.0 supported-features answer
// (host-app-features.mjs hostSupportedFeaturesV4 for the connected core). The official app-root resolver (shared-92 Uv, mounted
// as the sliced root AppFeaturesBootstrap, shared-23 KA) reads it into the official app store and subscribes
// onSupportedFeaturesChanged (`Wr.onSupportedFeaturesChanged?.(Jv)`, re-read on change): the official main process emits it
// when its answer changes; here FrameSidebarNavHost emits it after a commit whose answer differs (the core connecting:
// btwChildSessions), see syncSupportedFeatures.
const featureListeners = new Set();
let publishedFeatures;
const appFeatures = Object.freeze({
  getSupportedFeatures: async () => live?.supportedFeatures ?? {},
  onSupportedFeaturesChanged: (callback) => (featureListeners.add(callback), () => featureListeners.delete(callback)),
});
export function syncSupportedFeatures(features) { // FrameSidebarNavHost's effect (exported for the node test)
  const next = JSON.stringify(features ?? {});
  if (publishedFeatures === undefined) { publishedFeatures = next; return; }
  if (next === publishedFeatures) return;
  publishedFeatures = next;
  for (const listener of [...featureListeners]) {
    try { listener(); } catch (error) { console.warn("frame-sidebar-nav: AppFeatures onSupportedFeaturesChanged listener threw:", error); }
  }
}
// A lazy handle (shared-92 Qy / shared-2 zd / shared-20 Fo) whose chunk is not shipped: warming settles, nothing renders.
const lazyHandle = (what) => Object.freeze({ warm: async () => undefined, preload: noEffect, moduleForRender: () => null, lastOutcome: `${what} not shipped` });

// ---- GrowthBook (host-growthbook.mjs: one answer table; no client) -----------------------------------------------------
const feature = (key) => {
  const hub = hubLookFlag(key);
  if (hub !== undefined) return { value: hub, on: hub === true, off: hub !== true, source: "force" };
  const flag = growthBookFlagKey(key);
  if (!Object.hasOwn(HOST_GROWTHBOOK, flag)) return { value: null, on: false, off: true, source: "unknownFeature" };
  const value = HOST_GROWTHBOOK[flag];
  return { value, on: value === true, off: value !== true, source: "force" };
};

// ---- app-root providers ------------------------------------------------------------------------------------------------
const CONFIGURATION = Object.freeze({ applicationType: "claude-dot", bootstrapApiPrefix: "/api" });
// U-ALL-FIX-1126 fix2: the boundary the generator names useManagedConfig is shared-0 D0, which is not an MDM read: official
// `D0 = () => { let e = A(S0, A0); return { data: e } }` (A0 = e => e.data), the account features document of cds-core S0
// (store_shared0_S0). Its readers here are shared-123 mB (chatSurfaceAllowed: `data.features.length > 0` and live), shared-2
// aY, shared-4 Cg, shared-5 pC, shared-8 VN, shared-21, shared-57 tk, shared-92 O_. (was: `{}`, data always undefined, so mB
// was false and every Chat record of the rail was filtered away; verify finding 1.)
const readAccountFeatures = () => officialAccountFeaturesStore.getState().data;
function useAccountFeaturesDocument() {
  const data = useSyncExternalStore(officialAccountFeaturesStore.subscribe, readAccountFeatures, readAccountFeatures);
  return useMemo(() => ({ data }), [data]);
}
const NO_NUX = Object.freeze({ shouldShow: false, dismiss: noEffect });
function useErrors() {
  const toasts = useSourceToasts();
  const intl = useStartIntl();
  return useMemo(() => {
    const text = (message) => (typeof message === "string" ? message : message && intl.formatMessage(message));
    const show = (variant) => (message, options) => { if (options?.messageForLogging) console.warn(options.messageForLogging); return toasts?.add?.(text(message), { variant }); };
    return { addError: show("danger"), addApiError: show("danger"), addDanger: show("danger"), addWarning: show("warning"), addSuccess: show("neutral"), addInfo: show("neutral"), clearToast: (id) => toasts?.close?.(id) };
  }, [toasts, intl]);
}
// shared-18 WH (the CDS useToast: add / close over Base UI's toast manager): the host toast store takes the same
// add({ title, description, action, variant }) and close(id); the nav reads only add and close.
function useToast() {
  const toasts = useSourceToasts();
  return useMemo(() => ({ add: (options) => toasts?.add?.(options), close: (id) => toasts?.close?.(id) }), [toasts]);
}
// shared-100 Jn (CommandPaletteToggleProvider) value, the one answer for Xn (useCommandPaletteToggleContext) and Zn
// (useOptionalCommandPaletteToggle): main.jsx showSearch holds the entry ("default" / "search" / false). The classic Search
// row calls openCommandPalette("search"); shared-55 reads entrypoint.
function useCommandPaletteToggle() {
  const host = useHost();
  const entry = host.searchEntry ?? (host.searchOpen ? "search" : null);
  const set = host.setSearchOpen;
  return useMemo(() => ({
    isOpen: entry !== null, entrypoint: entry, openedBy: "click",
    openCommandPalette: (entrypoint = "default") => set?.(entrypoint === "search" ? "search" : "default"),
    closeCommandPalette: () => set?.(false),
    toggleCommandPalette: () => set?.(entry === null ? "default" : false),
  }), [entry, set]);
}
// The official account record carries memberships (shared-25 wV: account.memberships.find); the local account has none.
const NO_MEMBERSHIPS = Object.freeze([]);
const hostAccount = () => {
  const { account } = useHost();
  return useMemo(() => ({ account: account ? { memberships: NO_MEMBERSHIPS, ...account } : undefined, activeOrganization: undefined }), [account]);
};
function HostDialog(key) { return function NavHostDialog(props) { const render = useHost()[key]; return render ? render(props) : null; }; }

// The capability table. Keys are the boundary names of scripts/extract-frame-sidebar-nav.mjs (non-reuse kinds).
export const HOST_ANSWERS = {
  useManagedConfig: ["host", useAccountFeaturesDocument], // shared-0 D0 (above)
  useConfiguration: ["host", () => CONFIGURATION],
  useServedDeploymentConfig: ["gate", useServedDeploymentConfig], // shared-62 Qk: the official no-organization branch (wave 8)
  useOptionalCurrentAccount: ["host", hostAccount],
  useErrors: ["host", useErrors],
  useToast: ["host", useToast],
  // (usePerformanceMetrics, shared-4 tA, is sliced since round-4 addendum C: it reads the official PerformanceMetricsProvider
  //  value, mounted by frame-sidebar-nav-body.jsx. The answer that stood here was shared-25 hf.performanceMetrics, another
  //  official object without markCodeSessionOpenStart.)
  useCommandPaletteToggleContext: ["host", useCommandPaletteToggle],
  useOptionalCommandPaletteToggle: ["host", useCommandPaletteToggle], // shared-100 Zn: the Search row's openCommandPalette("search")
  useNux: ["gate", () => NO_NUX],
  useShortcut: ["host", useNavShortcut], // shared-1 C6 over the host binding table (above)
  useIncognitoMode: ["host", () => { const host = useHost(); return { incognitoModeEnabled: !!host.incognito, setIncognitoModeEnabled: (value) => host.setIncognito?.(!!value) }; }],
  // wave 8d sidebar lane: was ["gap", () => null], unreachable until the presets latch opened (the official session-list rows,
  // shared-20 _N `{effectiveCategory: u} = Np(n ?? void 0)`, destructure it). Official zg returns
  // `{effectiveCategory: i, billingNotSelfManageable: r}` (i = e unless auth_error with a past-due subscription; r = Rg());
  // the host has no subscription / billing service, so the answer is the shared home adapter's: category as given, false.
  useHomeEffectiveErrorCategory: ["host", useHomeEffectiveErrorCategory],
  markHomeSessionUnread: ["host", (sessionId) => live?.markUnread?.(sessionId)],
  // Multi-core sidebar: shared-57 rC (official `() => void 0`), the session row's vmMark (its nameSuffix): main.jsx's core logo
  // for the row while the Code list holds several cores' sessions, else the official undefined.
  // Grouped by core (Group by › Core), each section is one core's: its rows go without the logo.
  sessionVmMark: ["host", (sessionId) => (navGroups?.coreGroupsOn?.() && !String(sessionId).startsWith("cloud:") ? undefined : live?.sessionCoreMark?.(sessionId))],
  // shared-57 jx: the current official sidebar always shows a running row as the pulsing dot, never the shimmering title.
  sidebarWorkingLook: ["host", () => "still"],
  // defineLazyEntry (shared-123 W$) is sliced now (the official lazy-entry runtime: {Component, handle, annotateOpen} over
  // shared-92 cg); the lazy entries' load (below, LAZY.load / the generator's lazyEntry kinds) rejects with ChunkLoadError,
  // so W$ takes each entry's official failure branch (loading "no-ui" + onChunkError "fail-open": nothing drawn).
  // shared-123 v$: `{onPointerEnter, onFocus, onPointerDown}` that warm the handle (`e?.preload("intent")`). U-03: the Cowork
  // rows (nav-body `xe = Fr(Cc)`, Cc LazyCoworkSessionMachinery) call them; the empty answer threw "xe.onPointerEnter is not a
  // function" once the rail listed sessions. The host handles' preload does nothing (lazyHandle).
  useDialogPreloadProps: ["gap", (handle) => useMemo(() => { const warm = () => { handle?.preload?.("intent"); }; return { onPointerEnter: warm, onFocus: warm, onPointerDown: warm }; }, [handle])],
  EmojiShortcodeField: ["host", HostDialog("textField")],
  dynamicImport: ["gap", (spec) => notShipped(String(spec))],
  ExperiencePlacement: ["gate", renderNothing],
  NewProjectDialog: ["host", HostDialog("newProjectDialog")],
  DeleteConversationsDialog: ["host", HostDialog("deleteDialog")],
  // shared-25 io(e, t) is called as io(client, id) by ho (`K2($,3,e,t,io(e,t))`), with t the payload key shared-0 yu made
  // (is / as / fs: `ho(r, H(e))`); wave 8d sidebar lane: answer by that id (table key `__gb__<id>`), not by the client argument.
  growthBookEval: ["gate", (client, id) => feature(String(id ?? "").startsWith("__gb__") ? id : `__gb__${id}`)],
  useGrowthBookClient: ["gate", () => null],
  useFeatureIsOn: ["gate", (key) => feature(key).on],
  useGrowthBookFeatureOn: ["gate", (key) => feature(key).on],
  useGrowthBookFeatureValue: ["gate", (key, fallback) => { const hub = hubLookFlag(key); if (hub !== undefined) return hub; const flag = growthBookFlagKey(key); return Object.hasOwn(HOST_GROWTHBOOK, flag) ? HOST_GROWTHBOOK[flag] : fallback; }],
  // U-ALL-FIX-1126 Q5: shared-25 qr (useGrowthBook). Its readers (Vo / Ho / Wo / ts, shared-123 zf) evaluate
  // `client.getFeatures()[id]`; the host client carries the hub-look features only (frame-sidebar-hub-look.mjs). (was:
  // `() => undefined`, every payload read off, so shared-2 rY / vY never turned the hub look on.)
  useGrowthBook: ["gate", () => hubLookGrowthBookClient],
  useApiFetcher: ["gap", () => apiFetcher],
  fetchAsDocumentAccount: ["gap", apiFetcher],
  readEventStream: ["gap", async function* () {}],
  recordApiEndpointSeen: ["gap", noEffect],
  LocalSessions: ["host", localSessions],
  LocalAgentModeSessions: ["host", agentModeSessions], // U-03: the host's Chat and Cowork sessions (above)
  CCDScheduledTasks: ["host", scheduledTasks],
  AppPreferences: ["host", appPreferences],
  AppFeatures: ["host", appFeatures],
  useRouterState: ["host", useRouterState],
  useTanStackRouter: ["host", () => tanStackRouter],
  useRoutePathnameSelector: ["host", (selector) => usePathnameSelect((state) => selector(state.pathname))],
  postConversationMessage: ["gap", apiFetcher],
  apiRequest: ["gap", apiFetcher],
  signedTriggerEdit: ["gap", notShipped("cc6b8c296 (trigger signing)")],
  listServedRoutineRuns: ["gap", async () => ({ unavailable: "unreachable" })], // the official chunk-missing answer of lm
  // Group by › Model (frame-sidebar-nav-groups.jsx): the Code list's groupBy read / write / reset, its options and its body.
  sessionsSectionGroupBy: ["host", groupAnswer("sessionsSectionGroupBy")], // shared-39 Tm
  writeListGroupBy: ["host", groupAnswer("writeListGroupBy")], // shared-39 Mm
  clearListGroupBy: ["host", groupAnswer("clearListGroupBy")], // shared-39 Nm
  useGroupByOptions: ["host", groupAnswer("useGroupByOptions")], // shared-57 a_
  renderSessionGroups: ["host", groupAnswer("renderSessionGroups")], // shared-22 Ck
  CodeHeaderFilterControl: ["host", groupAnswer("CodeHeaderFilterControl")], // shared-22 UI
};
// Lazily loaded official chunks (scripts/extract-frame-sidebar-nav.mjs "lazily loaded official chunks"): components draw
// nothing, entries' load and loader functions reject, handles never load. (round-4 navfix: the lazy overlays — W$ results
// read as .Component / .handle — and the code_sidebar_actions entry are sliced now, with their chunks shipped or emitted
// as not-shipped modules by the generator (lazyChunks / absentChunks); they have no host answer here.)
const LAZY = {
  component: ["LazyEpitaxyProjectConfigDialog", "LazyEpitaxyProjectMembersDialog", "LazySessionSummaryTooltipBody", "LazyConnectorOnboardingTryRow",
    "LazySidebarRow", "LazyProjectLimitUpsellModal", "LazyCustomizeMergedPageCoachmark", "LazyProjectsNavNuxCoachmark", "LazySidebarBulkSelectTip",
    "LazySidebarPopover", "LazyEpitaxyCreateProjectDialog"],
  load: ["LazyArtifactMenuEntry", "LazyCodeSidebarLiveEntry", "LazyEpitaxyApprovalFileChangeEntry", "LazyCodeSessionViewEntry", "LazySidebarEditEntry",
    "LazySidebarNewMenuRowsEntry", "LazyMajesticStarlightBody", "LazyRememberedDesktopLists", "LazyChunkC8ac3d4f", "loadCommandPaletteChunk",
    "LazyCodeSidebarEnvironmentDialog", "LazyCodeSidebarFolderPreset", "loadTriggerSigningChunk", "loadEnvironmentDialogChunk", "LazyProjectTags"],
  handle: ["LazyCoworkSessionMachinery", "LazyServedCoworkRecents", "LazyProjectRcSessionJoin"],
};
for (const name of LAZY.component) HOST_ANSWERS[name] = ["gap", renderNothing];
for (const name of LAZY.load) HOST_ANSWERS[name] = ["gap", notShipped(name)];
for (const name of LAZY.handle) HOST_ANSWERS[name] = ["gap", lazyHandle(name)];
installFrameSidebarNavHost(Object.fromEntries(Object.entries(HOST_ANSWERS).map(([name, [, answer]]) => [name, answer])));
// U-ALL-FIX-1126 Q5: the account features document the hub look reads (marble_heron available), written once into the
// official my-access store before the nav body first renders (frame-sidebar-hub-look.mjs).
installHubLookAccountFeatures(officialAccountFeaturesStore);

// One 4.16336.0 QueryClient for the nav (TanStack Query of generated/files-changes-v4, the one instance the slice links).
export const navQueryClient = new QueryClient({ defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false } } });

// FrameSidebarNavHost: main.jsx's value for this region (localSessions in the official record shape, the route, actions).
export function FrameSidebarNavHost({ value, children }) {
  live = value;
  const cloudFilterOn = value?.cloudEnabled === true || (Array.isArray(value?.cloudLocalSessions) && value.cloudLocalSessions.length > 0);
  globalThis.__openclaudeCloudFilterEnabled = cloudFilterOn;
  // r2-05: the official router writes the pathname store (shared-25 tu) after commit, not during render; a layout effect
  // keeps the lit row in the same paint.
  const pathname = officialPathname(value);
  useLayoutEffect(() => { publishPath(pathname); }, [pathname]);
  useLayoutEffect(() => { setCloudFilterEnabled(cloudFilterOn); }, [cloudFilterOn]);
  // The LocalSessions bridge's load / events follow main.jsx's list after commit (syncLocalSessions above).
  useEffect(() => { syncLocalSessions(value); }, [value.localSessionsState, value.localSessions, value.cloudLocalSessions]);
  useEffect(() => { syncAgentSessions(value); }, [value.localSessionsState, value.agentSessions]);
  useEffect(() => { syncSupportedFeatures(value.supportedFeatures); }, [value.supportedFeatures]);
  useEffect(() => {
    if (value.cloudUnread) { syncUnread(value.sessionMetadata, value.cloudUnread); syncCoworkReadState(value.sessionMetadata); }
    else { syncUnread(value.sessionMetadata); syncCoworkReadState(value.sessionMetadata); }
  }, [value.sessionMetadata, value.cloudUnread]);
  useEffect(() => connectV4CycleGroups(officialFrameStore), []);
  useEffect(() => { navGroups?.offerModelGroups(value.modelGroups?.offered === true); }, [value.modelGroups?.offered]);
  useEffect(() => { navGroups?.offerCoreGroups?.(value.coreGroups?.offered === true); }, [value.coreGroups?.offered]);
  return (
    <FrameSidebarNavHostContext.Provider value={value}>
      <QueryClientProvider client={navQueryClient}>{children}</QueryClientProvider>
    </FrameSidebarNavHostContext.Provider>
  );
}
// The frame-sidebar SidebarNavBody slot (the official nav body under this host) is src/frame-sidebar-nav-body.jsx: it imports
// this module first, so HOST_ANSWERS is installed before generated nav-body.mjs evaluates (shared-140 calls defineLazyEntry
// at module load; task SB-1 host order). This module does not import the nav body.
