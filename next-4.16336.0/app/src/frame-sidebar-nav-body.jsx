// The frame-sidebar SidebarNavBody slot on Claude Desktop 4.16336.0: the sliced official nav body (generated/frame-sidebar-nav
// SidebarNavBody = shared-22 PI) under its host (src/frame-sidebar-nav-host.jsx).
//
// Module order is the point of this file (task SB-1 host order, surfaces-prod-3/sidebar/relink-prep/plan.json): the official
// nav chunks call host capabilities while they evaluate (shared-140 defineLazyEntry for its lazy entries), so the host table
// (installFrameSidebarNavHost in frame-sidebar-nav-host.jsx) has to be installed before generated nav-body.mjs is evaluated.
// ES modules evaluate a module's imports in order: frame-sidebar-nav-host.jsx (the table) first, then the nav body.
import React, { useEffect, useState } from "react";
import { FrameSidebarNavHost, mirrorNavPins, navigateOfficialPathname, provideNavGroups, provideNavPins } from "./frame-sidebar-nav-host.jsx";
import { SidebarNavBody, frameMountResets } from "./generated/frame-sidebar-nav/nav-body.mjs";
import { PerformanceMetricsProvider } from "./generated/frame-sidebar-nav/shared-4.mjs";
import { AppFeaturesBootstrap } from "./generated/frame-sidebar-nav/shared-23.mjs";
import { provideFrameMountResets, provideOfficialNavigation } from "./frame-sidebar-host.jsx";
// The official hub_sidebar_first_look boundary (shared-20 EC, official export to; sliced root HubSidebarFirstLook, round-4 r6
// sidebar lane, R6-W8D W8D-H1 = A). EC renders DC, which mounts the official session-presets latch (shared-39 Pu, official export
// Ss; cds-core writer_shared39_Pu, round-4 addendum D / R4-Q1: the Au Provider that also writes the module latch ju, read by
// shared-39 Iu / Lu, presets and project grouping) as its `Im` under the look providers; the host no longer mounts Pu itself.
import { HubSidebarFirstLook } from "./generated/frame-sidebar-nav/shared-20.mjs";
// U-NAV-IMPORT: the host's Import history row under the official Customize row (main.jsx sidebarNavValue.openImport).
import { NavImportRow } from "./frame-sidebar-nav-import-row.jsx";
// U-NAV-MENU: the official Code pins (shared-39 Vf, the persisted "dframe-starred-code" store: Kf reads a session id, Jf
// writes it), the Pinned section's source. The host's own Pin / Unpin (session metadata `pinned`) is mirrored into them.
import { Jf as setCodeSessionStarred, Kf as codeSessionStarred, $f as useCodeStarredIds } from "./generated/frame-sidebar-nav/shared-39.mjs";
export const isNavCodeSessionStarred = codeSessionStarred;
// code-bugcheck sidebar-2: the official pins changed by the nav itself (drag into / out of Pinned) are written back to the
// session metadata (frame-sidebar-nav-host.jsx mirrorNavPins); shared-39 $f is the official hook over the same store. Its
// useSyncExternalStore has no server snapshot, so the reader mounts after the first commit (never under SSR).
function NavPinsReader() {
  const starredIds = useCodeStarredIds();
  useEffect(() => { mirrorNavPins(starredIds); }, [starredIds]);
  return null;
}
export function NavPinsMirror() {
  const [mounted, setMounted] = useState(false);
  useEffect(() => { setMounted(true); }, []);
  return mounted ? <NavPinsReader /> : null;
}
// U-ALL-FIX-1126 fix2: cds-core shared-123 Xy, the desktop's Cowork support status (Qy), provided around the nav body
// (frame-sidebar-hub-look.mjs HOST_COWORK_STATUS: why, and which nav rows read it).
import { ctx_shared123_Xy as CoworkSupportStatusContext } from "./cds-core.mjs";
import { HOST_COWORK_STATUS } from "./frame-sidebar-hub-look.mjs";
// The Code list's group scope (Group and sort writes nothing without one) and Group by › Model (frame-sidebar-nav-groups.jsx).
import { NAV_GROUP_ANSWERS, holdLocalGroupScope, loadModelGroupChoice } from "./frame-sidebar-nav-groups.jsx";

// The frame-sidebar frameMountResets boundary (vB `useEffect(bB, [])`) is the sliced official shared-22 bB of this graph.
provideFrameMountResets(frameMountResets);
// The router boundary both graphs reuse (shared-25 $u): the nav body's pathnames (shared-57 Ok `/epitaxy/${id}` …) are main.jsx's
// routes through this host (officialPathToHostRoute); frame-sidebar-host.jsx keeps answering the settings routes itself.
provideOfficialNavigation(navigateOfficialPathname);
provideNavPins({ get: codeSessionStarred, set: setCodeSessionStarred });
holdLocalGroupScope();
loadModelGroupChoice();
provideNavGroups(NAV_GROUP_ANSWERS);

const EPITAXY_NON_SESSION_SEGMENTS = new Set(["scheduled", "projects", "flask"]);

// The frame-sidebar SidebarNavBody slot: KR passes PI's props (coworkChecklistMounted, codeSessionListChrome,
// classicSearchRow; official shared-22 KR `o(PI,{coworkChecklistMounted:_,codeSessionListChrome:u,classicSearchRow:de})`).
export function HostSidebarNavBody({ value, ...props }) {
  const handleNavClickCapture = (event) => {
    if (event.button && event.button !== 0) return;
    const altSplit = event.altKey && !event.metaKey && !event.ctrlKey && !event.shiftKey;
    const modClick = (event.metaKey || event.ctrlKey) && !event.altKey && !event.shiftKey;
    if (!altSplit && !modClick) return;
    if (event.target?.closest?.("button, input, textarea, select")) return;
    const link = event.target?.closest?.('a[href^="/epitaxy/"]');
    if (!link) return;
    const href = link.getAttribute("href");
    if (!href) return;
    let pathname;
    try { pathname = new URL(href, "http://host").pathname.replace(/\/+$/, ""); } catch { return; }
    const match = /^\/epitaxy\/([^/]+)$/.exec(pathname);
    if (!match || EPITAXY_NON_SESSION_SEGMENTS.has(match[1])) return;
    let sessionId;
    try { sessionId = decodeURIComponent(match[1]); } catch { return; }
    if (!sessionId) return;
    if (altSplit) {
      if (typeof value?.openSplit === "function") {
        event.preventDefault();
        event.stopPropagation();
        value.openSplit(sessionId);
      }
      return;
    }
    if (modClick && sessionId.startsWith("cloud:")) {
      event.preventDefault();
      event.stopPropagation();
      if (typeof value?.openSurface === "function") value.openSurface("code", sessionId);
      else value?.navigateOfficial?.(`/epitaxy/${encodeURIComponent(sessionId)}`);
    }
  };
  // The official PerformanceMetricsProvider (shared-4 jk, sliced by this graph; context cds-core ctx_shared4_rO) gives
  // usePerformanceMetrics (shared-4 tA) its value. Official placement is the app root (index vD); in this host the nav body is
  // the only subtree that reads the context, so it wraps the body, inside the host table's provider (its boundaries answer from it).
  // The official app-root appFeatures resolver (shared-23 KA → shared-92 Uv, sliced root AppFeaturesBootstrap): the official app
  // mounts it once at the root; here it sits under the nav host, whose AppFeatures bridge answers main.jsx's supported features
  // (the nav's Scheduled row reads the resolved appFeatures: shared-123 lR → fR → shared-31 Om().codeEnabled).
  // The official hub_sidebar_first_look boundary (shared-20 EC → DC): the official app layout (shared-23) mounts it around the app
  // content; here, like PerformanceMetricsProvider, it wraps the nav body, the subtree that reads its contexts (shared-123 Xu / Yu,
  // shared-1 Lq). DC asks shared-18 BL("device") with the official inputs this host has (Cowork VM delivery status: cds-core
  // hubDeliveryStatusStore, never written here, so the official "unknown" branch; account: useOptionalCurrentAccount; GrowthBook:
  // HOST_GROWTHBOOK; appFeatures.desktopHome: absent, the official answer without an enterprise chatSurface policy), reports the
  // look through cds-core reportHubLook (shared-123 nd → Zu / Qu / $u, read by useHubLook everywhere) and mounts the session-presets
  // latch (cds-core shared-39 Pu, gate claudeai_cc_epitaxy_session_presets_main through cds-core's go / Z boundaries,
  // host-session-presets.mjs) around the nav body, whose rows read Iu / Lu.
  return <div className="contents" onClickCapture={handleNavClickCapture}><FrameSidebarNavHost value={value}><AppFeaturesBootstrap /><PerformanceMetricsProvider><CoworkSupportStatusContext.Provider value={HOST_COWORK_STATUS}><HubSidebarFirstLook><NavPinsMirror /><SidebarNavBody {...props} /></HubSidebarFirstLook></CoworkSupportStatusContext.Provider></PerformanceMetricsProvider><NavImportRow onOpen={value?.openImport} onOpenCore={value?.openImportCore} /></FrameSidebarNavHost></div>;
}
