// The Code session list's grouping on Claude Desktop 4.16336.0 (generated/frame-sidebar-nav), host side.
//
// 1. The group scope. The official Sessions section view (Group by / Sort by / Show, New group…) lives in the frame store
//    (cds-core store_shared92_Y) under `codeSidebarByScope[activeGroupScope]`, and every writer (shared-92 Qx / $x, addSection)
//    does nothing while activeGroupScope is null. Officially the claude.ai prefs sync sets it when the signed-in identity resolves
//    (shared-21 onIdentityResolve: `wl(accountUuid, orgUuid)`, shared-92 Hx = `${accountUuid}/${orgUuid}`); that sync is not
//    sliced and the host account has no uuid, so the scope stayed null and Group and sort changed nothing. The host gives the
//    store its own local identity's scope. The scope itself is not persisted (official partialize leaves it out and the
//    migration deletes it); codeSidebarByScope is, so the list's view survives a restart.
//
// 2. Group by › Model (OpenClaude's own grouping, offered while the running core's catalog spans providers: OpenCode's Claude,
//    GPT, Zen and imported providers). The official list knows Date / Status / Folder / Environment / Custom / None only: the
//    Sessions section's stored groupBy is one of those (shared-92 by maps anything else to "date"). So the host keeps the Model
//    choice beside the section view, and five generator boundaries (scripts/extract-frame-sidebar-nav.mjs "Group by › Model")
//    put it in front of the official ones:
//      sessionsSectionGroupBy  shared-39 Tm  the Code list's groupBy: "model" while chosen and offered, else the official read;
//      writeListGroupBy        shared-39 Mm  Group by's onChange: Model sets the choice, any other value clears it first;
//      clearListGroupBy        shared-39 Nm  Reset to defaults: clears it, then the official reset;
//      useGroupByOptions       shared-57 a_  the Group by radio list: the official one, Model after Environment while offered;
//      renderSessionGroups     shared-22 Ck  the list body: Model's provider buckets, else the official renderer table (Sk).
//    A provider bucket is the official SessionBucket (nav-body ET) as the Status grouping draws it (nav-body lk), with the
//    official "New session in {group}" button (shared-57 UA through ET's onNewSession): it starts a new session on that
//    provider's model (main.jsx sidebarNavValue.modelGroups.start). The choice persists in localStorage (the frame store's
//    partialize keeps only its own keys).
//
// 3. Group by › Core (multi-core sidebar: offered while the Code list spans more than one agent core: the running one, the
//    cores whose sessions it lists, the ones Import Core added). One official bucket per core, the core's logo leading
//    its heading, an empty one too (it says a chat can be dropped there: source-sidebar-core-drop.jsx reads
//    `data-core-section` on the bucket to continue a dragged chat in that core). It is on by default while offered (and
//    chosen by Import Core); picking any other grouping turns it off until it is picked again or Reset to defaults.
//    Each core's "New session in" starts a session on that core (main.jsx sidebarNavValue.coreGroups.start).
//
// Module order: frame-sidebar-nav-body.jsx imports this module after the nav slice (it reads nav exports) and provides these
// answers to the host table (frame-sidebar-nav-host.jsx provideNavGroups), which the boundaries reach only at call time.
import React, { useContext, useMemo } from "react";
import { CdsButton, CdsIcon, CdsTooltip, store_shared92_Y as frameStore } from "./cds-core.mjs";
import { useIntl } from "./frame-sidebar-nav-adapter.mjs";
import { FrameSidebarNavHostContext } from "./frame-sidebar-nav-host.jsx";
import { SessionBucket, SessionListRenderers } from "./generated/frame-sidebar-nav/nav-body.mjs";
import { dm as sessionPresetsOn } from "./generated/frame-sidebar-nav/shared-39.mjs";
import { pB as useStatusGroupingOn } from "./generated/frame-sidebar-nav/shared-55.mjs";
import { CodeClassicFilter, CodeSessionListFilter } from "./generated/frame-sidebar-nav/shared-57.mjs";
import { Qf as useCustomGroupOverlay } from "./generated/frame-sidebar-nav/shared-140.mjs";
import { Yx as codeSidebarView, py as defaultSectionView, cy as SESSIONS_SECTION } from "./generated/frame-sidebar-nav/shared-92.mjs";
import { listToSectionGroupBy, modelSessionBuckets, sectionToListGroupBy } from "./frame-sidebar-nav-groups-model.mjs";
import { coreSessionBuckets } from "./core-groups-model.mjs";
import { t } from "../electron/i18n/index.mjs";

/** The host's group scope: the official `${accountUuid}/${orgUuid}` form for the one local identity. */
export const LOCAL_GROUP_SCOPE = "local/local";

/** Sets the local group scope on the frame store, and keeps it set. */
export function holdLocalGroupScope(store = frameStore) {
  const hold = (state) => { if (state.activeGroupScope !== LOCAL_GROUP_SCOPE) store.setState({ activeGroupScope: LOCAL_GROUP_SCOPE }); };
  hold(store.getState());
  return store.subscribe(hold);
}

/** Group by › Model's value in the official groupBy vocabulary. */
export const MODEL_GROUP_BY = "model";
// Frame store keys (not in the official partialize, so never persisted by it): the user's choice and whether it is offered.
const CHOSEN = "hostGroupByModel", OFFERED = "hostGroupByModelOffered";
const STORAGE_KEY = "openclaude.codeGroupByModel";
const storage = () => { try { return globalThis.localStorage ?? null; } catch { return null; } };

/** Group by › Core's value in the official groupBy vocabulary. */
export const CORE_GROUP_BY = "core";
// Its choice: true (picked), false (another grouping picked since), null (never said: on while offered).
const CORE_CHOSEN = "hostGroupByCore", CORE_OFFERED = "hostGroupByCoreOffered";
const CORE_STORAGE_KEY = "openclaude.codeGroupByCore";

/** Loads the saved choices into the frame store (once, at module load). */
export function loadModelGroupChoice(store = frameStore, saved = storage()) {
  const core = saved?.getItem(CORE_STORAGE_KEY);
  store.setState({ [CHOSEN]: saved?.getItem(STORAGE_KEY) === "1", [OFFERED]: store.getState()[OFFERED] === true,
    [CORE_CHOSEN]: core === "1" ? true : core === "0" ? false : null, [CORE_OFFERED]: store.getState()[CORE_OFFERED] === true });
}
/** Picks Group by › Core (true), records another grouping picked (false), or goes back to the default (null). */
export function chooseCoreGroups(on, store = frameStore, saved = storage()) {
  const value = on === true ? true : on === false ? false : null;
  if (store.getState()[CORE_CHOSEN] !== value) store.setState({ [CORE_CHOSEN]: value });
  try { if (value === null) saved?.removeItem(CORE_STORAGE_KEY); else saved?.setItem(CORE_STORAGE_KEY, value ? "1" : "0"); } catch { /* the choice lasts this run */ }
}
/** main.jsx's offer (FrameSidebarNavHost effect): the Code list spans more than one core. */
export function offerCoreGroups(offered, store = frameStore) {
  if (store.getState()[CORE_OFFERED] !== !!offered) store.setState({ [CORE_OFFERED]: !!offered });
}
/** Whether the Code list is grouped by core: offered, and picked or never turned off (a picked Model wins over the default). */
export function coreGroupsOn(state = frameStore.getState()) {
  if (state[CORE_OFFERED] !== true) return false;
  if (state[CORE_CHOSEN] === true) return true;
  return state[CORE_CHOSEN] !== false && !(state[CHOSEN] === true && state[OFFERED] === true);
}
function chooseModelGroups(on, store = frameStore, saved = storage()) {
  if (store.getState()[CHOSEN] !== on) store.setState({ [CHOSEN]: on });
  try { if (on) saved?.setItem(STORAGE_KEY, "1"); else saved?.removeItem(STORAGE_KEY); } catch { /* storage full or blocked: the choice lasts this run */ }
}
/** main.jsx's offer (FrameSidebarNavHost effect): Code mode on a core whose catalog spans providers. */
export function offerModelGroups(offered, store = frameStore) {
  if (store.getState()[OFFERED] !== !!offered) store.setState({ [OFFERED]: !!offered });
}

const sessionsSection = (state) => codeSidebarView(state).sections.find((section) => section.id === SESSIONS_SECTION) ?? defaultSectionView(SESSIONS_SECTION);

// shared-39 Tm (read inside the official store selector of Em and by Om): the Code list's groupBy.
export function sessionsSectionGroupBy(state) {
  if (coreGroupsOn(state)) return CORE_GROUP_BY;
  if (state[CHOSEN] === true && state[OFFERED] === true) return MODEL_GROUP_BY;
  const { groupBy } = sessionsSection(state);
  return groupBy === undefined ? undefined : sectionToListGroupBy(groupBy);
}
// shared-39 Mm: Group by's onChange (shared-57 the Group and sort menu, `ed(t, e)`).
export function writeListGroupBy(mode, value, store = frameStore) {
  const state = store.getState();
  if (mode !== "code") { state.setGroupBy(mode, value); return; }
  if (value === CORE_GROUP_BY) { chooseModelGroups(false, store); chooseCoreGroups(true, store); return; }
  // Any other grouping turns Core off while it is offered (left at its default otherwise, so it comes on with a second core).
  if (store.getState()[CORE_OFFERED] === true) chooseCoreGroups(false, store);
  if (value === MODEL_GROUP_BY) { chooseModelGroups(true, store); return; }
  chooseModelGroups(false, store);
  if (!sessionPresetsOn() && value !== "environment") state.setGroupBy(mode, value);
  state.setSectionView(SESSIONS_SECTION, { groupBy: listToSectionGroupBy(value) ?? "none" });
}
// shared-39 Nm: Reset to defaults (shared-57 `Ad(t)`).
export function clearListGroupBy(mode, store = frameStore) {
  const state = store.getState();
  if (mode !== "code") { state.clearGroupBy(mode); return; }
  chooseModelGroups(false, store);
  chooseCoreGroups(null, store);
  if (!sessionPresetsOn()) state.clearGroupBy(mode);
  state.setSectionView(SESSIONS_SECTION, { groupBy: null });
}
// shared-57 a_: the Code list's Group by options, in the official order and copy; Model after Environment while offered.
export function useGroupByOptions() {
  const intl = useIntl();
  const status = useStatusGroupingOn();
  const overlay = useCustomGroupOverlay();
  const offered = frameStore((state) => state[OFFERED] === true);
  const coresOffered = frameStore((state) => state[CORE_OFFERED] === true);
  return useMemo(() => [
    ["date", intl.formatMessage({ defaultMessage: "Date", id: "P7PLVjLe4f" })],
    ...(status ? [["state", intl.formatMessage({ defaultMessage: "Status", id: "tzMNF3jWoU" })]] : []),
    ["project", intl.formatMessage({ defaultMessage: "Folder", id: "ukQpDs7M+0" })],
    ["environment", intl.formatMessage({ defaultMessage: "Environment", id: "bYA6fPCd5A" })],
    ...(coresOffered ? [[CORE_GROUP_BY, intl.formatMessage({ defaultMessage: "Core", id: "openclaude.groupByCore" })]] : []),
    ...(offered ? [[MODEL_GROUP_BY, intl.formatMessage({ defaultMessage: "Model", id: "openclaude.groupByModel" })]] : []),
    ...(overlay ? [] : [["custom", intl.formatMessage({ defaultMessage: "Custom", id: "Sjo1P44FYy" })]]),
    ["none", intl.formatMessage({ defaultMessage: "None", id: "9/SKZH+1jy" })],
  ], [intl, status, overlay, offered, coresOffered]);
}

// The Model buckets (nav-body lk, the Status grouping's body, with a provider in place of a status): the official bucket per
// provider, the list's header trailing on the first and the group trailing on the rest, each provider's own "New session in".
function ModelSessionGroups({ sessions, truncateAt, onOpen, headerTrailing, groupHeaderTrailing }) {
  const host = useContext(FrameSidebarNavHostContext);
  const intl = useIntl();
  const groups = host?.modelGroups;
  const otherLabel = intl.formatMessage({ defaultMessage: "Other", id: "openclaude.groupByModel.other" });
  const buckets = useMemo(() => modelSessionBuckets(sessions, groups?.models, otherLabel), [sessions, groups?.models, otherLabel]);
  return buckets.map((bucket, index) => (
    <SessionBucket key={bucket.key} bucketKey={`model-${bucket.key}`} label={bucket.label} bucket={bucket.rows} onOpen={onOpen}
      trailing={index === 0 && headerTrailing !== undefined ? headerTrailing : groupHeaderTrailing}
      onNewSession={bucket.provider && groups?.start ? () => groups.start(bucket.provider, bucket.recentModel) : undefined}
      truncateAt={truncateAt} groupMenuKind={truncateAt !== undefined ? "day-or-status" : undefined} />
  ));
}
// The Core buckets: the official bucket per core (running first, then the cores the list holds, then the added ones),
// headed by the core's logo and name; an empty one says a chat can be dropped there. `data-core-section` (the bucket's
// root, through sectionExtras) is what the drag reads.
function CoreSessionGroups({ sessions, truncateAt, onOpen, headerTrailing, groupHeaderTrailing }) {
  const host = useContext(FrameSidebarNavHostContext);
  const groups = host?.coreGroups;
  const buckets = useMemo(() => coreSessionBuckets(sessions, groups?.cores, groups?.coreOf), [sessions, groups?.cores, groups?.coreOf]);
  return buckets.map((bucket, index) => (
    <SessionBucket key={bucket.key} bucketKey={`core-${bucket.key}`} label={bucket.label} bucket={bucket.rows} onOpen={onOpen}
      trailing={index === 0 && headerTrailing !== undefined ? headerTrailing : groupHeaderTrailing}
      onNewSession={groups?.start ? () => groups.start(bucket.core) : undefined}
      truncateAt={truncateAt} groupMenuKind={truncateAt !== undefined ? "day-or-status" : undefined}
      sectionExtras={{
        "data-core-section": bucket.core,
        "data-core-running": bucket.running ? "" : undefined,
        ...(!bucket.running && groups?.warm ? { onMouseEnter: () => groups.warm(bucket.core), onPointerDown: () => groups.warm(bucket.core) } : {}),
      }}
      emptyBody={<p data-core-section-empty="" className="df-label-inset flex min-h-[var(--df-row-h)] select-none items-center py-1 pe-[var(--df-row-px)] text-caption text-[color:var(--muted-as-secondary,var(--cds-text-muted))]">
        {t("Drag a chat here to continue it in {core}", { core: bucket.label })}</p>} />
  ));
}
// shared-22 Ck: the list body for a groupBy (official: the Sk renderer for it, per kind, else the Date one, keyed by groupBy).
export function renderSessionGroups(groupBy, ctx) {
  if (groupBy === CORE_GROUP_BY && ctx.kind === "code") {
    return <React.Fragment key={groupBy}><CoreSessionGroups sessions={ctx.recentRows ?? []} truncateAt={ctx.truncateAt} onOpen={ctx.onOpen}
      headerTrailing={ctx.headerTrailing} groupHeaderTrailing={ctx.groupHeaderTrailing} /></React.Fragment>;
  }
  if (groupBy === MODEL_GROUP_BY && ctx.kind === "code" && ctx.recentRows?.length > 0) {
    return <React.Fragment key={groupBy}><ModelSessionGroups sessions={ctx.recentRows} truncateAt={ctx.truncateAt} onOpen={ctx.onOpen}
      headerTrailing={ctx.headerTrailing} groupHeaderTrailing={ctx.groupHeaderTrailing} /></React.Fragment>;
  }
  // Model with no rows (or outside Code) draws the Date body, whose header still carries Group and sort.
  const official = SessionListRenderers[groupBy === MODEL_GROUP_BY || groupBy === CORE_GROUP_BY ? "date" : groupBy];
  const render = typeof official === "function" ? official : (official?.[ctx.kind] ?? SessionListRenderers.date);
  return <React.Fragment key={groupBy}>{render(ctx)}</React.Fragment>;
}

// Same reveal class as shared-21 tL (the funnel button wrapper): collapses to w-0 until hovered/focused while inactive,
// stays visible at rest once other cores are hidden so the user can always see and restore them in one click.
const REVEAL_ON_HOVER = "flex w-0 overflow-hidden group-hover/labelrow:w-auto group-hover/labelrow:overflow-visible group-has-[:focus-visible]/labelrow:w-auto group-has-[:focus-visible]/labelrow:overflow-visible touch:w-auto touch:overflow-visible";

function OtherCoresVisibilityButton({ hidden, onToggle }) {
  const label = hidden ? t("Show other cores’ chats") : t("Hide other cores’ chats");
  return (
    <span className={hidden ? "flex" : REVEAL_ON_HOVER}>
      <CdsTooltip content={label} hoverable={false}>
        <CdsButton
          iconOnly
          variant="ghost"
          size="xs"
          data-row-glyph=""
          icon={<CdsIcon name={hidden ? "EyeSlash" : "Eye"} size="auto" />}
          tooltip={false}
          aria-label={label}
          aria-pressed={hidden}
          className="df-chrome-btn relative -my-1"
          data-row-action=""
          data-other-cores-toggle=""
          data-hidden={hidden ? "" : undefined}
          onClick={(event) => { event.stopPropagation(); event.preventDefault(); onToggle?.(); }}
        />
      </CdsTooltip>
    </span>
  );
}

// shared-22 UI: the Code header's filter control slot. Places the other-cores visibility icon button right beside the
// official funnel button (CodeSessionListFilter / CodeClassicFilter) whenever another core exists or is hidden.
export function CodeHeaderFilterControl() {
  const host = useContext(FrameSidebarNavHostContext);
  const toggle = host?.otherCoresToggle;
  const filter = sessionPresetsOn() ? <CodeSessionListFilter /> : <CodeClassicFilter mode="code" layout="classic" />;
  if (!toggle?.offered) return filter;
  return (
    <>
      <OtherCoresVisibilityButton hidden={toggle.hidden === true} onToggle={toggle.onToggle} />
      {filter}
    </>
  );
}

/** The answers frame-sidebar-nav-host.jsx gives the Group by › Model / Core and filter-control boundaries. */
export const NAV_GROUP_ANSWERS = { sessionsSectionGroupBy, writeListGroupBy, clearListGroupBy, useGroupByOptions, renderSessionGroups, CodeHeaderFilterControl,
  offerModelGroups, offerCoreGroups, chooseCoreGroups, coreGroupsOn: () => coreGroupsOn() };
