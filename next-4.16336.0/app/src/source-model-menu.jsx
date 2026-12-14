import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import { Icon } from "./icons";
import { SourceSwitch as SettingSwitch } from "./source-switch.jsx";
import { SourceMenu } from "./source-menu";
import { SourceTooltip } from "./source-tooltip";
// host-wiring/chat (4.16336.0): the rows' Badges, the reason mirror and the search field in the host menu are the cds-core
// graph's (shared-frame-CJdE5Ria vh → Pu Badge, Al HiddenReasonText, ww TextInput).
import { CdsBadge, CdsHiddenReasonText, CdsTextInput, useCdsDensity } from "./cds-core.mjs";
import { effortId, effortName, filterModels, isHighestEffort, modelMenuSections, modelProviderGroups, providerMenuSections, providerModelName, shapeModelCatalog } from "./model-menu-model.mjs";
import "./source-model-menu.css";
import { t } from "../electron/i18n/index.mjs";

const modelKey = (model) => model.model || model.id;
const modelName = (model) => model.displayName || model.name || modelKey(model);

/** Code's CDS ModelSelector: current 2.2553.1 shared-14 FS → AS/kS → $.Popup
 * (data-cds ModelSelector, max-w min(26rem, available width)) over the shared
 * SourceMenu primitive. The primary/overflow split and the Fast decision are
 * model-menu-model.mjs modelMenuSections (first four, explicit catalog
 * sections first). Rows follow bS: main rows show descriptions, digit rows
 * carry a 16px trailing slot holding the accent Check or the digit, and the
 * name carries the catalog badge (pS: e.badge.message) or, from shapeModelCatalog (c593f7513 lp), 'Default' on the
 * model new sessions use (defaultModel) and a disabled 'Unsupported model' row for a current model the catalog
 * no longer lists.
 * Codex's Model type has no disabled/disabled_reason field, so no row is ever
 * disabled from the live catalog; the optional fields are read only if present.
 * The Fast section (ES) renders only for a model with a Fast tier.
 * W14-code r2-composer-05: 3.6556.2 shared-7 ww / dw: `N = s?.showDescriptions !== !1` (no caller turns it off), so a
 * main row's catalog description is its second line (`w = r ? t.description : void 0` → q.Item `description`); "More
 * models" rows (fw) pass `showDescription: !1`. The row's tooltip (aw) is only `b || t.tooltip?.content || m` — the
 * disabled reason, the catalog tooltip content or the notice text — and aria-description only the disabled reason.
 * Several faster tiers (Codex Fast, Ultrafast) are mutually exclusive switch rows under the "Fast mode" header.
 * U-MODEL-MENU (2026-11-13, user: "改到图二", Claude Desktop's own picker with Claude models): one-line rows — a main
 * row's catalog description is its tooltip, not a second line; no 'Default' badge on the model new sessions use (a
 * catalog badge still shows); a single Fast tier's switch reads "Enable fast mode" (several tiers keep their names).
 */
const hasText = (value) => typeof value === "string" && value.trim() !== "";
const withTip = (content, item) => hasText(content)
  ? <SourceTooltip key={item.key} content={content} side="right" multiline hoverable={false}><div role="none" className="sm-model-tip">{item}</div></SourceTooltip>
  : item;
/** 3.6556.2 shared-7-DBAgAi5H yw → _w `unavailable`: a disabled Fast tier (catalog `disabled`, `disabled_reason`,
 * `selection_notice.cta` — nw) is greyed with its reason unless it is the tier that is on; with an intent handler
 * (onIntent, source "fast_mode") its selection-notice CTA replaces the greying. An available tier (the host's Codex /
 * DeepSeek tiers carry none of these fields) has no `unavailable`. */
export function fastRowUnavailable(tier, { on = false, model, onIntent } = {}) {
  if (!tier?.disabled) return undefined;
  const blocked = !on;
  const cta = blocked && onIntent ? tier.selection_notice?.cta ?? undefined : undefined;
  return {
    reason: tier.disabled_reason?.message || undefined,
    greyed: blocked && !cta,
    cta: cta ? { copy: cta.copy, onActivate: () => onIntent?.({ cta, model, source: "fast_mode" }) } : undefined,
  };
}
/** 3.6556.2 c227f4d5e R$ `fastModeUnavailableRow` (b = {type, line, reason, cta:{copy, intent, run}, onShown}): the
 * catalog's fast tier becomes `disabled` with `disabled_reason {type, message: reason}`, its options lose their badge
 * and read the row's `line` as their description, and the row's CTA is its `selection_notice`
 * (`selection_notice:U===void 0||W===void 0?null:{cta:{copy:U,intent:W}}`); the switch shows off (`_e=_&&!b?"fast":"off"`),
 * a toggle does nothing (`ve=b?Wt:v`) and the CTA runs `b.cta.run` (`onFastModeCta:be`, shared-8 st → `source==="fast_mode"`).
 * The host's own Codex / DeepSeek tiers never carry a row (no blocked-fast data source), so this is null by default. */
export function applyFastUnavailableRow(tier, row) {
  if (!tier || !row) return tier;
  const cta = row.cta;
  return { ...tier, badge: undefined, description: undefined, line: row.line, disabled: true,
    disabled_reason: { type: row.type, message: row.reason },
    selection_notice: cta?.copy === undefined || cta?.intent === undefined ? null : { cta: { copy: cta.copy, intent: cta.intent } } };
}
/** shared-7 $C / ew: a badge variant outside neutral / accent / warning reads neutral. */
const BADGE_VARIANTS = new Set(["neutral", "accent", "warning"]);
export const badgeVariant = (variant) => BADGE_VARIANTS.has(variant) ? variant : "neutral";
/** shared-7 rw: the name's xxs CdsBadge; a warning badge carries the Warning icon over a truncating span. */
function NameBadge({ badge }) {
  return badge.variant === "warning"
    ? <CdsBadge variant="warning" size="xxs" icon="Warning" className="min-w-0 shrink"><span className="truncate">{badge.message}</span></CdsBadge>
    : <CdsBadge variant={badgeVariant(badge.variant)} size="xxs" truncate>{badge.message}</CdsBadge>;
}
/** shared-7 iw (no catalog tooltip on the host, so no trailing Info icon): the truncating name, then its badge (rw). */
function ModelName({ name, badge, className = "sm-model-name", labelClassName = "sm-model-label" }) {
  return <span className={className}><span className={labelClassName}>{name}</span>
    {typeof badge?.message === "string" && badge.message ? <NameBadge badge={badge} /> : null}</span>;
}
/** 3.6556.2 shared-7-DBAgAi5H _w over aw: a CTA row drops the checkbox role and trails the accent xxs CTA badge, and a
 * non-warning name badge turns neutral (`c&&r&&r.variant!=="warning"?{...r,variant:"neutral"}:r`); a greyed row is
 * disabled. Any `unavailable` row sits in a wrapper (`wrapForDisabled:E`) next to the hidden mirror span
 * (CdsHiddenReasonText `ie`, `mirrorId:d`) that the item names in aria-describedby (`d=s?.reason?u:void 0`), under the
 * right-side multiline tooltip of the reason (or the tier's own tooltip) — one that stays open on press when greyed
 * (`staysOnPress:l`). The host shows the tier description as that tooltip (one-line rows), the row's line below. */
function FastRow({ tier, label, checked, onToggle, unavailable, tooltipContent, disabled = false, busy = false }) {
  const mirrorId = useId();
  const cta = unavailable?.cta, greyed = unavailable?.greyed ?? false;
  const describedBy = unavailable?.reason ? mirrorId : undefined;
  const badge = cta && tier.badge && tier.badge.variant !== "warning" ? { ...tier.badge, variant: "neutral" } : tier.badge;
  const item = <SourceMenu.Item className="sm-model-item sm-model-fast"
    {...(cta ? {} : { role: "menuitemcheckbox", "aria-checked": checked })}
    label={label} data-speed={tier.key} keepOpen={!cta} disabled={disabled || greyed} aria-describedby={describedBy}
    aria-busy={busy || undefined} data-fast-unavailable={cta ? "cta" : greyed ? "greyed" : undefined}
    trailing={cta ? <CdsBadge variant="accent" size="xxs" truncate>{cta.copy}</CdsBadge> : <SettingSwitch checked={checked} decorative size="sm" />}
    onClick={() => { if (greyed) return; if (cta) cta.onActivate(); else onToggle(); }}>
    <span className="sm-fast-copy"><ModelName name={label} badge={badge} className="sm-fast-name" labelClassName="sm-fast-label" />
      {hasText(tier.line) ? <span className="sm-fast-description">{tier.line}</span> : null}</span>
  </SourceMenu.Item>;
  const content = unavailable?.reason || tooltipContent;
  if (!content) return item;
  return <SourceTooltip content={content} side="right" multiline hoverable={false} {...(greyed ? { closeOnClick: false } : {})}>
    <div role="none" className="sm-model-tip">{item}{describedBy ? <CdsHiddenReasonText id={mirrorId} reason={content} /> : null}</div>
  </SourceTooltip>;
}
/** The 1–9 digits of a picker's main rows (shared-14 bS: its enabled rows, in order). */
function menuDigits(list) {
  const digits = new Map();
  let digit = 1;
  for (const model of list) if (!model.disabled && digit <= 9) digits.set(modelKey(model), digit++);
  return digits;
}
// W14-code composer-14: shared-7 yw labels the switch row with the fast option's own name (`_w name: s.name`, the
// catalog's text, under the block's Header); the host's is the core's tier name.
// U-MODEL-MENU: with one tier the switch reads "Enable fast mode"; several tiers are told apart by their names.
const tierLabel = (tier, several = true) => (several ? tier.name || tier.key : t("Enable fast mode"));
export function SourceModelMenu({
  anchor, models = [], selected, onSelect, onClose, fastTier, fastMode = false, fastDisabled = false,
  fastSaving = false, onFastModeChange, initialHighlight,
  // Several faster tiers (Fast, Ultrafast): one switch row each under "Fast mode", mutually exclusive.
  speedTiers = [], speed = "standard", onSpeedChange, defaultModel = null, onFastIntent,
  // effort {levels, value, onPick}: the environment bar folds the effort into the model trigger (x6 modelMenu "bar",
  // showEffortSection), so its menu carries the shared-7 yx effort section.
  effort = null,
  // w13-close-chat-composer: Chat's thinking rows (chatfn-39) moved with the Chat menu to source-chat-model-menu.jsx
  // (shared-8 $H → KH, shared-28 gE / hE); this is Code's menu only.
  // E21: opened from the Effort chord in the row / titlebar placement (c227f4d5e Q6 `T=y==="effort"||w&&x&&p`), the
  // Effort submenu starts open on the current level.
  effortOpen = false,
  // c227f4d5e R$ fastModeUnavailableRow ({type, line, reason, cta:{copy, intent, run}, onShown}); none on the host.
  fastUnavailableRow = null,
  // OpenCode (main.jsx): the providers first, each one's models in a submenu (model-menu-model.mjs modelProviderGroups);
  // a catalog of one provider keeps the flat menu.
  groupByProvider = false,
  // Quiet Start (Dec 14 shared-902 wj modeWithModel): optional Permission mode submenu inside the Model menu.
  permissionSubmenu = null,
}) {
  const blockedRow = fastUnavailableRow && typeof fastUnavailableRow === "object" ? fastUnavailableRow : null;
  // R$ `zn(t&&b!==void 0,te)`: an open menu with a row reports it once.
  useEffect(() => { if (blockedRow) blockedRow.onShown?.(); }, [blockedRow]);
  const severalSpeeds = Array.isArray(speedTiers) && speedTiers.length > 1 && !!onSpeedChange;
  // U-MODEL-MENU: defaultModel is not passed on, so no row gets shapeModelCatalog's 'Default' badge.
  void defaultModel;
  const shaped = useMemo(() => shapeModelCatalog({ models, selected }), [models, selected]);
  const { primary, overflow, showFast, searchable } = useMemo(() => modelMenuSections({ models: shaped, fastTier, selected }), [shaped, fastTier, selected]);
  const groups = useMemo(() => (groupByProvider ? modelProviderGroups(shaped, selected) : null), [groupByProvider, shaped, selected]);
  const primaryDigits = useMemo(() => menuDigits(primary), [primary]);
  // U-MODEL-MENU-2: shared-7's picker is a CdsDropdown in the window's density (comfortable: 28px rows, 14px names, the
  // 20px accent Check); the host popup takes the same density for its portal and its submenus.
  const density = useCdsDensity();
  const pick = (model) => {
    if (modelKey(model) !== selected) onSelect?.(model);
  };
  const row = (model, main, digits = primaryDigits) => {
    const id = modelKey(model), active = id === selected, digit = main ? digits.get(id) : undefined;
    // lp c: the unsupported current model stays checked but disabled (Sk: no digit for a deprecated row).
    const disabled = !!model.disabled && (!active || !!model.unsupported);
    // U-MODEL-MENU: one-line rows; a main row's description is read from its tooltip.
    const description = main && hasText(model.description) ? model.description : undefined;
    // dw b / x: the disabled reason (the item's own disabledReason wrapper, XS), else the catalog tooltip or notice text, is the row's tooltip (aw).
    const reason = disabled ? model.disabled_reason?.message || undefined : undefined;
    const tip = reason || model.tooltip?.content || model.notice?.text || model.notice_text || description || undefined;
    const trailing = digit !== undefined
      ? <span className="sm-model-trailing" aria-hidden="true">{active
          ? <Icon name="Check" size={density === "comfortable" ? 20 : 16} weight="strong" />
          : <span className="sm-model-digit">{digit}</span>}</span>
      : undefined;
    return withTip(disabled ? undefined : tip, <SourceMenu.Item key={id} className="sm-model-item" label={modelName(model)}
      aria-description={reason} disabled={disabled} disabledReason={reason}
      checked={digit !== undefined ? undefined : active} checkedRole="radio"
      {...(digit !== undefined ? { role: "menuitemradio", "aria-checked": active, "aria-keyshortcuts": String(digit) } : {})}
      data-model-id={id} digit={digit}
      trailing={trailing} onClick={() => pick(model)}>
      <ModelName name={modelName(model)} badge={model.badge} />
    </SourceMenu.Item>);
  };
  // A provider's row: its name, the selected model's name when it is this provider's, and its models in a submenu.
  // U-MODEL-MENU-2 (2026-11-27, user: Claude Desktop's "Model · this session" picker for both levels): the submenu is the
  // same picker for one provider — its name as the muted header, its main models as digit rows (the accent Check on the
  // selected one, 1–9 picks), and the rest under "More models" (searched when long). A provider with no main models
  // lists them all here (searched when long: OpenRouter's hundreds).
  // Inside its provider's submenu a model's name drops the bridge's " (Provider)" suffix.
  const groupRow = (digits) => (model, main) => row({ ...model, displayName: providerModelName(model) }, main, digits);
  const providerRow = (group) => {
    const { primary: groupMain, overflow: groupMore, searchable: groupSearch } = providerMenuSections(group);
    const digits = menuDigits(groupMain);
    const groupSelected = (list) => list.find((model) => modelKey(model) === selected);
    const inMore = groupSelected(groupMore);
    return <SourceMenu.Submenu key={group.id}>
      <SourceMenu.SubmenuTrigger className="sm-model-item" label={group.name} hint={group.selected ? providerModelName(group.selected) : undefined}
        data-model-provider={group.id} data-current={group.selected ? "" : undefined}>{group.name}</SourceMenu.SubmenuTrigger>
      {!groupMain.length && groupSearch
        ? <OverflowSearch overflow={groupMore} row={groupRow(digits)} pick={pick} onClose={onClose} label={group.name} />
        : <SourceMenu.Popup label={group.name} dataCds="ModelSelector" className="sm-model-menu sm-model-submenu">
            <SourceMenu.Header className="sm-model-header">{group.name}</SourceMenu.Header>
            <SourceMenu.Group>{groupMain.map((model) => groupRow(digits)(model, true))}</SourceMenu.Group>
            {groupMore.length > 0 && <>
              <SourceMenu.Separator />
              <SourceMenu.Submenu>
                <SourceMenu.SubmenuTrigger className="sm-model-item" label={t("More models")} hint={inMore ? providerModelName(inMore) : undefined}
                  data-model-provider-more={group.id}>{t("More models")}</SourceMenu.SubmenuTrigger>
                {groupSearch
                  ? <OverflowSearch overflow={groupMore} row={groupRow(digits)} pick={pick} onClose={onClose} />
                  : <SourceMenu.Popup label={t("More models")} dataCds="ModelSelector" className="sm-model-menu sm-model-submenu">
                      <SourceMenu.Group>{groupMore.map((model) => groupRow(digits)(model, false))}</SourceMenu.Group>
                    </SourceMenu.Popup>}
              </SourceMenu.Submenu>
            </>}
          </SourceMenu.Popup>}
    </SourceMenu.Submenu>;
  };
  // The selected model the catalog no longer lists (shapeModelCatalog's disabled 'Unsupported model' row) stays on top.
  const unlisted = groups ? primary.filter((model) => model.section === "deprecated") : [];

  return <SourceMenu.Popup anchor={anchor} side="top" align="end" label={t("Models")} dataCds="ModelSelector" density={density}
    className="sm-model-menu" onClose={onClose} initialHighlight={initialHighlight}>
    {/* U-MODEL-MENU-2: Claude Desktop's picker opens on the muted "Model · this session" header (the Fast mode header's style). */}
    <SourceMenu.Header className="sm-model-header">{t("Model · this session")}</SourceMenu.Header>
    {groups
      ? <SourceMenu.Group>{unlisted.map((model) => row(model, false))}{groups.map(providerRow)}</SourceMenu.Group>
      : <SourceMenu.Group>{primary.map((model) => row(model, true))}</SourceMenu.Group>}
    {!primary.length && !overflow.length && <div className="sm-model-empty" role="status">{t("No models available")}</div>}
    {effort ? <EffortSection {...effort} open={effortOpen} /> : null}
    {!groups && overflow.length > 0 && <>
      <SourceMenu.Separator />
      <SourceMenu.Submenu>
        <SourceMenu.SubmenuTrigger className="sm-model-item" label={t("More models")}>{t("More models")}</SourceMenu.SubmenuTrigger>
        {searchable
          ? <OverflowSearch overflow={overflow} row={row} pick={pick} onClose={onClose} />
          : <SourceMenu.Popup label={t("More models")} dataCds="ModelSelector" className="sm-model-menu sm-model-submenu">
              <SourceMenu.Group>{overflow.map((model) => row(model, false))}</SourceMenu.Group>
            </SourceMenu.Popup>}
      </SourceMenu.Submenu>
    </>}
    {showFast && (severalSpeeds || onFastModeChange) && <>
      <SourceMenu.Separator />
      <SourceMenu.Header className="sm-model-header">{t("Fast mode")}</SourceMenu.Header>
      {(severalSpeeds ? speedTiers : [{ ...fastTier, key: fastTier?.key ?? "fast" }]).map((catalogTier) => {
        const tier = applyFastUnavailableRow(catalogTier, blockedRow);
        const on = !blockedRow && (severalSpeeds ? speed === tier.key : fastMode);
        const toggle = () => { if (blockedRow) return; if (severalSpeeds) onSpeedChange(on ? "standard" : tier.key); else onFastModeChange(!fastMode); };
        // yw → _w: the tier's unavailable form (CTA, greyed, or a reason on an available-looking row).
        const unavailable = fastRowUnavailable(tier, { on, model: selected, onIntent: blockedRow ? () => blockedRow.cta?.run?.() : onFastIntent });
        return <FastRow key={tier.key} tier={tier} label={tierLabel(tier, severalSpeeds)} checked={on} onToggle={toggle} unavailable={unavailable}
          tooltipContent={hasText(tier.description) ? tier.description : undefined} disabled={fastDisabled} busy={fastSaving} />;
      })}
    </>}
    {permissionSubmenu && permissionSubmenu.options?.length > 0 && <>
      <SourceMenu.Separator />
      <SourceMenu.Submenu>
        <SourceMenu.SubmenuTrigger className="sm-model-item" label={t("Permission mode")} hint={permissionSubmenu.label}>{t("Permission mode")}</SourceMenu.SubmenuTrigger>
        <SourceMenu.Popup label={t("Permission mode")} dataCds="ModelSelector" className="sm-model-menu sm-model-submenu">
          <SourceMenu.Group>
            {permissionSubmenu.options.map((option) => (
              <SourceMenu.Item key={option.value} className="sm-model-item" label={option.label} description={option.description}
                checked={option.value === permissionSubmenu.value} checkedRole="radio"
                onClick={() => permissionSubmenu.onChange?.(option.value)}>
                {option.label}
              </SourceMenu.Item>
            ))}
          </SourceMenu.Group>
        </SourceMenu.Popup>
      </SourceMenu.Submenu>
    </>}
  </SourceMenu.Popup>;
}

/** shared-7 yx (thinkingStyle unset, as c227f4d5e AK gives the chin placement): after the model group, a separator
 * and an "Effort" submenu whose trigger hints the current level (P?.name; none for a warning badge) and whose popup
 * lists the levels as fx rows under the thinking.description header — radio-checked items (data-effort-id), the name
 * with its badge (nx) and ultracode in "text-pro font-medium" — then dx, the selected warning level description as a
 * text-warning header.
 * open (E21): ww `ee = f===!0&&Y!=="separate"`, `[X,te]=F(ee)`, `ne=X!==null` — the submenu is `defaultOpen:ne,
 * closeParentOnEsc:ne` and gw focuses `ie=(U??R[0])?.id` (the checked level, else the first); closing it drops ne
 * (`onOpenChange:e=>{e||te(null)}`), so a later hover open is a plain one. */
// 4.16336.0 shared-7: the Effort popup opens with thinking.description as a font-normal header, and the level rows are
// one line each (name + badge). Every harness's levels share this header; their per-level descriptions (DeepSeek
// Harness: "Use for simple tasks…") are not shown as a second line.
export const EFFORT_MENU_DESCRIPTION = "Higher effort means more thorough responses, but takes longer and uses your limits faster.";
// 6.28899.6 shared-36 GN (submenu branch): with the separate Ultracode switch the trigger hint reads
// `${level} · Ultracode` while it is on (qnlCQeFOH/ "{level} · {ultracode}"), and after the levels (and the warning
// footer jN) MN puts a Separator and IN: Item{keepOpen, role menuitemcheckbox, aria-checked, trailing: a decorative
// Switch size sm}, name in `block min-w-0 whitespace-normal`. A click on the row flips it; the menu stays open.
function EffortSection({ levels = [], value, onPick, open = false, ultracode = null }) {
  const [levelFocus, setLevelFocus] = useState(!!open);
  const options = (levels || []).map((level) => {
    const id = effortId(level);
    return { id, name: effortName(id, levels), description: typeof level === "object" ? level.description : undefined, badge: typeof level === "object" ? level.badge : undefined };
  }).filter((option) => option.id);
  if (!options.length) return null;
  const selected = options.find((option) => option.id === value);
  const warning = selected?.badge?.variant === "warning";
  return <>
    <SourceMenu.Separator />
    <SourceMenu.Submenu defaultOpen={levelFocus} closeParentOnEsc={levelFocus} onOpenChange={(next) => { if (!next) setLevelFocus(false); }}>
      <SourceMenu.SubmenuTrigger className="sm-model-item" label={t("Effort")} hint={warning ? undefined : ultracode?.checked && selected ? t("{level} · {ultracode}", { level: selected.name, ultracode: ultracode.label }) : selected?.name}>{t("Effort")}</SourceMenu.SubmenuTrigger>
      <SourceMenu.Popup label={t("Effort")} dataCds="ModelSelector" className="sm-model-menu sm-model-submenu" initialHighlight={levelFocus ? "checked" : undefined}>
        <SourceMenu.Header className="sm-model-header sm-effort-description">{t(EFFORT_MENU_DESCRIPTION)}</SourceMenu.Header>
        <SourceMenu.Group>{options.map((option) => {
          return <SourceMenu.Item key={option.id} className="sm-model-item" label={option.name} checked={option.id === value} checkedRole="radio"
            data-effort-id={option.id} onClick={() => onPick?.(option.id)}>
            <ModelName name={option.name} badge={option.badge} labelClassName={isHighestEffort(option.id, options) ? "sm-model-label text-pro font-medium" : "sm-model-label"} />
          </SourceMenu.Item>;
        })}</SourceMenu.Group>
        {warning && hasText(selected.description) && <SourceMenu.Header className="sm-model-header whitespace-normal font-normal text-warning">{selected.description}</SourceMenu.Header>}
        {ultracode && <>
          <SourceMenu.Separator />
          <SourceMenu.Item className="sm-model-item sm-effort-ultracode" role="menuitemcheckbox" aria-checked={!!ultracode.checked} keepOpen
            label={ultracode.label} data-ultracode={ultracode.checked ? "on" : "off"}
            trailing={<SettingSwitch checked={!!ultracode.checked} decorative size="sm" />} onClick={() => ultracode.onToggle?.(!ultracode.checked)}>
            <span className="block min-w-0 whitespace-normal"><ModelName name={ultracode.label} labelClassName="sm-model-label" /></span>
          </SourceMenu.Item>
        </>}
      </SourceMenu.Popup>
    </SourceMenu.Submenu>
  </>;
}

/** shared-8 Hk overflowSearch: a long catalog (OpenCode with OpenRouter: 400+ models) keeps its capped main list
 * and searches inside the "More models" child (vo searchLabel "Search models", rows filtered by yk, "No matches").
 * Enter picks the first match; Escape clears the query before it closes the child. */
function OverflowSearch({ overflow, row, pick, onClose, label = t("More models") }) {
  const [query, setQuery] = useState(""), searchRef = useRef(null);
  const searching = query.trim() !== "";
  const shown = useMemo(() => (searching ? filterModels(overflow, query) : overflow), [searching, overflow, query]);
  useEffect(() => { const timer = setTimeout(() => searchRef.current?.focus({ preventScroll: true }), 0); return () => clearTimeout(timer); }, []);
  const keyDown = (event) => {
    if (event.target !== searchRef.current || event.nativeEvent?.isComposing) return;
    if (event.key === "Enter" && searching) { event.preventDefault(); if (shown[0]) { pick(shown[0]); onClose?.(); } }
    else if (event.key === "Escape" && query) { event.preventDefault(); event.stopPropagation(); setQuery(""); }
  };
  // W14-code css/composer/model-overflow-search: shared-frame IT (SearchableMenuPopup)'s header — the CDS TextInput
  // "!border-transparent !bg-transparent !shadow-none compact:!ps-2 comfortable:!ps-2.5" (no icon) over the
  // gutter-wide rule "-mx-[var(--cds-menu-gutter,0.25rem)] mt-[var(--cds-menu-gutter,0.25rem)] mb-1 h-px bg-border".
  const header = <>
    <CdsTextInput ref={searchRef} aria-label={t("Search models")} placeholder={t("Search models")} value={query} spellCheck={false}
      autoComplete="off" data-1p-ignore="true" onChange={(event) => setQuery(event.target.value)}
      className="!border-transparent !bg-transparent !shadow-none compact:!ps-2 comfortable:!ps-2.5" />
    <div className="-mx-[var(--cds-menu-gutter,0.25rem)] mt-[var(--cds-menu-gutter,0.25rem)] mb-1 h-px bg-border" />
  </>;
  // U-32: shared-frame PD (SearchablePopup) defaults stableWhileOpen to true: the side settled on open is kept while
  // the rows narrow, so "No matches" does not flip the child across the parent menu.
  return <SourceMenu.Popup label={label} dataCds="ModelSelector" className="sm-model-menu sm-model-submenu" initialHighlight={null} onKeyDown={keyDown} header={header} stableWhileOpen>
    {shown.length > 0
      ? <SourceMenu.Group>{shown.map((model) => row(model, false))}</SourceMenu.Group>
      : <div className="sm-model-empty" role="status">{t("No matches")}</div>}
  </SourceMenu.Popup>;
}
