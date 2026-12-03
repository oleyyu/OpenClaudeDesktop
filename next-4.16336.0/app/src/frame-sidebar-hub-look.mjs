// U-ALL-FIX-1126 Q5 (analysis/chat-cowork-1to1-20261126/DECISIONS.md): the hub look is ON, as the official screenshot 03
// (analysis/claude-4.16336.0-migrate-20261104/official-reference/user-screens/03-chat-home-light.png) draws it: Recents,
// the Scheduled row, the ⌘K Search box, the initials avatar. Plain module, no imports (node --test loads it directly).
//
// The official look is not one gate. The sliced hub first-look boundary (generated/frame-sidebar-nav shared-20 DC) computes
// `o = kv() || lookShaped` and provides it as cds-core HubLookContext (shared-123 Yu) / reportHubLook (nd), which every
// useHubLook reader follows. kv() is appFeatures.desktopHome, an admin policy the host never answers (ruling
// coworkui-home-gates-01, tests/w13-close-cowork-ui.test.mjs). lookShaped is shared-18 BL("device"); on this host (no
// organization: shared-18 VL() true; Cowork VM delivery status "unknown"; no hub-preview opt-out, shared-123 Df) it is
//   shared-2 vY("device") = rY() && (iY() ? __gb__1174351393 && !Df() : true)
//   rY() = __gb__2436273311 && Km()          Km() = shared-123 Jm().hubEngineAllowed = marble_heron available (no CMEK/ZDR taint)
//   iY() = __gb__2436273311 && Wm()          Wm() = marble_heron available
// and lookActive = vY && shared-2 aY() (marble_heron available, or no managed config: true here).
// So the official inputs that turn it on are the two GrowthBook features and the marble_heron account feature. This module
// is the host's answer for exactly those three (the rest of the payload and of the account features stay absent):
//   - the GrowthBook payload the nav graph reads through useGrowthBook (shared-25 Vo / Ho / Wo: `client.getFeatures()[id]`,
//     evaluated by shared-0 _u: force rule, else defaultValue) and the host flag answers (useGrowthBookFlagWhen /
//     useGrowthBookFeature, keyed `__gb__<id>`);
//   - the account features document (cds-core shared-0 S0, the my-access store U0 reads: `data.features[{feature, status}]`).
// host-growthbook.mjs is not changed: its sha is pinned by cds-core's provenance (merge-pins wave8), and no generated graph
// other than frame-sidebar-nav reads these two ids.

/** The two hub-look GrowthBook features (table keys `__gb__<id>`, as host-growthbook.mjs HOST_GROWTHBOOK). */
export const HUB_LOOK_GROWTHBOOK = Object.freeze({
  __gb__2436273311: true, // shared-2 rY / iY: the hub surface rollout
  __gb__1174351393: true, // shared-2 vY (device) and shared-123 Ym (hubDefault): the hub default
});

// U-ALL-FIX-1126 fix2 (Q5, the hub's Scheduled row). In the Cowork frame shared-21 qN adds the "scheduled" destination when
// `p = Om().coworkEnabled` (shared-31 Om: `useIsDesktopApp && By().enabled`); shared-123 By().enabled is Ry().verdict =
// `Qy().considerEnabledForNonUI && V("yukon_silver_clocks") && NA().onThisDevice`. Two of those inputs are answered here:
//   - yukon_silver_clocks (`__gb__3353525254`): the official 3P bootstrap default (asar index.chunk-Du-Wqi0E.js Wbn, quoted
//     in host-growthbook.mjs: "yukon_silver_clocks follows scheduledTasksEnabled → true"); host-growthbook.mjs left it out
//     until an area read it. It stays a nav-graph overlay like the two hub features (host-growthbook.mjs is pinned).
//   - Qy(), cds-core shared-123 Xy (the desktop's Cowork support status, read through `j(Xy) ?? Yy`): no host component
//     provided it, so every nav reader saw Yy ("unavailable"). frame-sidebar-nav-body.jsx provides HOST_COWORK_STATUS around
//     the nav body: Cowork runs on this desktop (the host's own Cowork sessions and scheduler), the official "supported" answer.
// NA().onThisDevice is already true here (shared-62 `!Ze()`).
export const COWORK_SCHEDULED_GROWTHBOOK = Object.freeze({
  __gb__3353525254: true, // yukon_silver_clocks
});
export const HOST_COWORK_STATUS = Object.freeze({
  loading: false, considerEnabledForNonUI: true, featureGateEnabled: true, status: "supported",
  unsupportedCode: undefined, localizedUnsupportedStringFromDesktop: undefined,
});

const PAYLOAD = Object.freeze(Object.fromEntries(Object.entries(HUB_LOOK_GROWTHBOOK)
  .map(([key, value]) => [key.slice(6), Object.freeze({ defaultValue: value })])));

/** shared-25 qr (useGrowthBook) answer: a client whose payload carries only the hub-look features. */
export const hubLookGrowthBookClient = Object.freeze({ getFeatures: () => PAYLOAD });

/** The host flag answer for `key` (`__gb__<id>` or a name): the hub-look value, or undefined when not one of them. */
export function hubLookFlag(key) {
  const name = String(key ?? "");
  const flag = name.startsWith("__gb__") ? name : /^\d+$/.test(name) ? `__gb__${name}` : flagKeyOfName(name);
  if (Object.hasOwn(HUB_LOOK_GROWTHBOOK, flag)) return HUB_LOOK_GROWTHBOOK[flag];
  return Object.hasOwn(COWORK_SCHEDULED_GROWTHBOOK, flag) ? COWORK_SCHEDULED_GROWTHBOOK[flag] : undefined;
}
// host-growthbook.mjs growthBookFlagKey for a flag name (the official GrowthBook id hash), kept here so this module stays
// import-free.
function flagKeyOfName(name) {
  let hash = 0;
  for (let index = 0; index < name.length; index++) { hash = (hash << 5) - hash + name.charCodeAt(index); hash &= hash; }
  return `__gb__${((hash & 4294967295) >>> 0).toString()}`;
}

/**
 * The account features document the host writes (shared-92 q: `<feature>.useAvailable` → U0 → W0 "available"):
 *   - marble_heron: the hub look (above);
 *   - chat: U-ALL-FIX-1126 fix2. The official 3P main process lists `chat: t(H_n(e))` ("available" while Chat is on) in its
 *     account features (asar/.vite/build/index.chunk-Du-Wqi0E.js Ejn). shared-123 gB (hB: the document is non-empty and
 *     live, and shared-92 u_ "chat" is available) is the nav's chatSurfaceAllowed; without it shared-57 xg sorts every
 *     `sessionType: "chat"` record (chatIn3p, frame-sidebar-nav-host.jsx officialAgentSession) to "type_or_status_filter",
 *     and the Chat sessions dropped out of the rail (verify finding 1).
 */
export const HUB_LOOK_ACCOUNT_FEATURES = Object.freeze([
  Object.freeze({ feature: "chat", status: "available" }),
  Object.freeze({ feature: "marble_heron", status: "available" }),
]);

/**
 * Writes the account features document into the official store (cds-core store_shared0_S0) once, when nothing has
 * written it yet. Returns whether it wrote.
 */
export function installHubLookAccountFeatures(store, now = Date.now()) {
  const state = store?.getState?.();
  if (!state || state.data !== undefined) return false;
  store.setState({ data: { features: HUB_LOOK_ACCOUNT_FEATURES }, fresh: true, settled: true, updatedAt: now });
  return true;
}
