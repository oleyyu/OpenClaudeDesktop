import React, { useId } from "react";
import { SourceMenu } from "./source-menu";
import { SourceTooltip } from "./source-tooltip";
import "./source-permission-menu.css";
import { t } from "../electron/i18n/index.mjs";

// These are the existing Codex wire values, not Claude's permission-mode enum.
// Order and copy: shared-14-BOJVa-jT.js:10259-10273 nE/rE for a local session
// (['default','acceptEdits','plan'], auto unshifted when autoFirst, bypass last) and
// :10283-10440 aE: Accept edits :10302-10313, Bypass :10370-10388, Manual :10431-10440.
// The nn item builder (ion-dist cf6ae6197) passes no icon, so no item draws one.
export const PERMISSION_OPTIONS = Object.freeze([
  // Auto: aE local branch (shared-14 :10346-10356) 'Claude handles permission decisions', no period.
  Object.freeze({ value: "auto", label: t("Auto"), get description() { return t("DeepSeek handles permission decisions"); } }),
  Object.freeze({ value: "ask", label: t("Manual"), description: t("Always ask before making changes") }),
  Object.freeze({ value: "acceptEdits", label: t("Accept edits"), description: t("Automatically accept all file edits") }),
  Object.freeze({ value: "plan", label: t("Plan"), description: t("Create a plan before making changes") }),
  Object.freeze({ value: "bypass", label: t("Bypass permissions"), description: t("Accepts all permissions") }),
]);
const BYPASS_LABEL = PERMISSION_OPTIONS.at(-1).label;
/** Bypass while its local opt-in is off (approval-shared-current.js Lb nn, :8746-8803): a managed refusal shows a
 * disabled 'Bypass permissions' row ('Disabled by your organization'); otherwise (Vc showDisabled) the row has no quick
 * key and a trailing 'Enable' (text-footnote text-primary) and opens the Code settings page at the opt-in. */
export function bypassOffer({ enabled = false, availability = null } = {}) {
  if (enabled) return null;
  if (availability && availability.allowed === false && /organization/.test(availability.reason || "")) return "blocked";
  return "enable";
}
/** The chin trigger reads the item's full label (`ht = triggerLabel ?? label`;
 * the compact 'Accept'/'Bypass' trigger labels belong to the compact composer). */
export const permissionLabel = value => PERMISSION_OPTIONS.find(option => option.value === value)?.label ?? t("Manual");

/** Cloud-supported permission modes (`agy --remote-agent` does not support `--mode auto`). */
export function cloudPermissionOptions({ bypassEnabled = false } = {}) {
  return PERMISSION_OPTIONS.filter(option => option.value !== "auto" && (option.value !== "bypass" || bypassEnabled));
}

function normalizeCloudPermissionValue(value) {
  if (!value || value === "auto" || value === "default") return "ask";
  return PERMISSION_OPTIONS.some(option => option.value === value && option.value !== "auto") ? value : "ask";
}

/** Current 2.2553.1 chin: c360 Ud → Wr.Popup (side top, align start, one
 * GroupLabel "Mode") → cfca6870a item mapper, on the shared SourceMenu.
 * Selection closes the menu and hands focus to the composer editor through
 * finalFocus; Escape returns to the trigger (retained verified behavior).
 * Badges (ca80fca8d Mn :20490-20497, `dz(uz(t, n === r ? -1 : n, e, void 0, "inline"), r, e)`): defaultValue
 * (Settings' default permission mode) gets 'Default' and, while the current mode is not Auto (An = Ie && St !==
 * 'auto'; every local core offers Auto), the Auto row gets 'Recommended', which takes the place of 'Default' when
 * both fall on Auto. fz "inline": the badge (pz: neutral xxs truncate pointer-events-none) sits in the label,
 * 'flex min-w-0 items-center gap-sm' after the truncated name; the composer menu passes no settings source, so
 * the badge has no source tooltip. The row's accessible name stays the mode name (aria-labelledby).
 */
export function permissionBadges({ value, defaultValue, values = PERMISSION_OPTIONS.map((option) => option.value) } = {}) {
  const recommended = values.includes("auto") && value !== "auto" ? "auto" : null;
  const badges = {};
  if (defaultValue && values.includes(defaultValue) && defaultValue !== recommended) badges[defaultValue] = "default";
  if (recommended) badges[recommended] = "recommended";
  return badges;
}
const BADGE_TEXT = { default: () => t("Default"), recommended: () => t("Recommended") };
const InlineBadge = ({ kind }) => <>{" "}<span className="sp-permission-badge" data-cds="Badge" data-variant="neutral" data-size="xxs" data-permission-badge={kind}>
  <span className="sp-permission-badge-text">{BADGE_TEXT[kind]()}</span></span></>;
const badgedLabel = (label, labelId, kind) => kind
  ? <span className="sp-permission-label-row"><span className="sp-permission-label-text" id={labelId}>{label}</span><InlineBadge kind={kind} /></span>
  : label;
// agents / agentValue / defaultAgent / onAgentChange: a core whose sessions can run as one of its own primary agents
// (OpenCode's and MiMo's build, docs, compose…) adds an 'Agent' group; Plan still runs the core's plan agent.
export function SourcePermissionMenu({ anchor, value, defaultValue, onChange, onClose, onSelectComplete, initialHighlight, bypassEnabled = false, bypassOffer = null, onEnableBypass,
  bypassKept = false, agents = null, agentValue = null, defaultAgent = null, onAgentChange,
  cloudMode = false, cloudActive = false, cloudReadOnly = false, cloudRunning = false }) {
  const prefix = useId(), headingId = `${prefix}-heading`, agentHeadingId = `${prefix}-agent-heading`;
  const isCloudReadOnly = Boolean(cloudReadOnly);
  const isCloudActive = Boolean(cloudActive && !isCloudReadOnly);
  const isCloud = Boolean(cloudMode || isCloudActive || isCloudReadOnly);
  const effectiveValue = isCloud ? normalizeCloudPermissionValue(value) : value;
  const effectiveDefault = isCloud && (defaultValue === "auto" || defaultValue === "default") ? "ask" : defaultValue;
  const baseModeOptions = isCloud
    ? cloudPermissionOptions({ bypassEnabled })
    : PERMISSION_OPTIONS.filter(option => option.value !== "bypass" || bypassEnabled);
  const modeOptions = isCloudActive && effectiveValue === "bypass" && !baseModeOptions.some(option => option.value === "bypass")
    ? [...baseModeOptions, PERMISSION_OPTIONS.find(option => option.value === "bypass")].filter(Boolean)
    : baseModeOptions;
  // composer-13 (port-with-citation, 6.28899.6 cc43287c9-BsXlqBzT.js#mqe / #t8): opened from the Code environment bar, the
  // menu is mqe's `K.Popup {side: "bottom", align: "end"}` around t8's group: the label "Permissions · this session"
  // (cnFuj8Cgy9) and radio rows with their descriptions, without the chin menu's quick-key digits or Default /
  // Recommended badges. The OpenClaude Bypass opt-in row and the core's Agent group stay (local features).
  const inBar = !!anchor?.closest?.("[data-env-bar-host]");
  if (isCloudReadOnly) {
    const activeOption = PERMISSION_OPTIONS.find(option => option.value === effectiveValue && option.value !== "auto")
      ?? PERMISSION_OPTIONS.find(option => option.value === "ask");
    return (
      <SourceMenu.Popup anchor={anchor} side={inBar ? "bottom" : "top"} align={inBar ? "end" : "start"} collisionPadding={{ top: 48, right: 8, bottom: 8, left: 8 }}
        labelledBy={headingId} className="sp-permission-menu" onClose={onClose}
        finalFocus={onSelectComplete ? () => { onSelectComplete(); return null; } : undefined}
        initialHighlight={initialHighlight}>
        <SourceMenu.Group aria-labelledby={headingId}>
          <SourceMenu.GroupLabel id={headingId} className="sp-permission-heading">{t("Permissions")}</SourceMenu.GroupLabel>
          <SourceMenu.Item className="sp-permission-item" checked={true} disabled
            label={activeOption.label} description={activeOption.description}
            data-permission-value={activeOption.value} data-cloud-permission-status={activeOption.value}>
            {activeOption.label}
          </SourceMenu.Item>
          <SourceMenu.Separator />
          <SourceMenu.Item className="sp-permission-item"
            label={t("Configure permissions (/permissions)")}
            description={t("Review or change tool permission rules")}
            data-permission-action="cloud-permissions-terminal"
            onClick={() => onChange?.("/permissions")}>
            {t("Configure permissions (/permissions)")}
          </SourceMenu.Item>
        </SourceMenu.Group>
      </SourceMenu.Popup>
    );
  }
  const badges = inBar ? {} : permissionBadges({ value: effectiveValue, defaultValue: effectiveDefault, values: modeOptions.map((option) => option.value) });
  return (
    <SourceMenu.Popup anchor={anchor} side={inBar ? "bottom" : "top"} align={inBar ? "end" : "start"} collisionPadding={{ top: 48, right: 8, bottom: 8, left: 8 }}
      labelledBy={headingId} className="sp-permission-menu" onClose={onClose}
      finalFocus={onSelectComplete ? () => { onSelectComplete(); return null; } : undefined}
      initialHighlight={initialHighlight}>
      <SourceMenu.Group aria-labelledby={headingId}>
        <SourceMenu.GroupLabel id={headingId} className="sp-permission-heading">{inBar ? t("Permissions · this session") : t("Mode")}</SourceMenu.GroupLabel>
        {modeOptions.map((option, index) => {
          const selected = option.value === effectiveValue, labelId = `${prefix}-${option.value}-label`;
          const descriptionId = `${prefix}-${option.value}-description`, digit = index + 1, badge = badges[option.value];
          const requiresBypassReconnect = isCloudActive && (
            (option.value === "bypass" && effectiveValue !== "bypass") ||
            (effectiveValue === "bypass" && option.value !== "bypass")
          );
          const itemDisabled = Boolean(requiresBypassReconnect && cloudRunning);
          return <SourceMenu.Item key={option.value} className="sp-permission-item" checked={selected} checkedRole="radio"
            disabled={itemDisabled} disabledReason={itemDisabled ? t("Wait for the current response to finish") : undefined}
            label={option.label} description={bypassKept && option.value === "bypass" ? t("Turns on when Claude finishes working.") : option.description} labelId={badge ? undefined : labelId} descriptionId={descriptionId}
            aria-labelledby={labelId} aria-describedby={descriptionId} shortcut={inBar || itemDisabled ? undefined : String(digit)} digit={inBar || itemDisabled ? undefined : digit}
            data-permission-value={option.value} onClick={() => { if (!itemDisabled && option.value !== effectiveValue) onChange?.(option.value); }}>
            {badgedLabel(option.label, labelId, badge)}
          </SourceMenu.Item>;
        })}
        {/* 3.6556.2 c227f4d5e: the appended Bypass row `{value:"bypassPermissions",label,checked:!1,noQuickKey:!0,onSelect,
            trailing:span "pointer-events-none shrink-0 text-footnote text-primary" "Enable" (TqSTI0/TZI),tooltip:"Enable in
            Claude Code settings" (9aM6b8EJG/)}` has no description (sR fills X[r] only for the base modes). cfca6870a `v`
            puts an enabled row's tooltip on the Item itself: shared-frame Kl, side inline-end, multiline. */}
        {!bypassEnabled && effectiveValue !== "bypass" && bypassOffer === "enable" && onEnableBypass && <SourceTooltip content={t("Enable in Claude Code settings")} side="right" multiline>
          <SourceMenu.Item className="sp-permission-item sp-permission-enable" label={BYPASS_LABEL} data-permission-action="enable-bypass"
            trailing={<span className="sp-permission-enable-text">{t("Enable")}</span>}
            onClick={() => onEnableBypass()}>{BYPASS_LABEL}</SourceMenu.Item></SourceTooltip>}
        {!bypassEnabled && effectiveValue !== "bypass" && bypassOffer === "blocked" && <SourceMenu.Item className="sp-permission-item" label={BYPASS_LABEL} disabled
          disabledReason={t("Disabled by your organization")} data-permission-action="bypass-blocked">{BYPASS_LABEL}</SourceMenu.Item>}
        {isCloudActive && <>
          <SourceMenu.Separator />
          <SourceMenu.Item className="sp-permission-item"
            label={t("Configure permissions (/permissions)")}
            description={t("Review or change tool permission rules")}
            data-permission-action="cloud-permissions-terminal"
            onClick={() => onChange?.("/permissions")}>
            {t("Configure permissions (/permissions)")}
          </SourceMenu.Item>
        </>}
      </SourceMenu.Group>
      {Array.isArray(agents) && agents.length > 1 && onAgentChange && <SourceMenu.Group aria-labelledby={agentHeadingId}>
        <SourceMenu.GroupLabel id={agentHeadingId} className="sp-permission-heading">{t("Agent")}</SourceMenu.GroupLabel>
        {agents.map((agent) => <SourceMenu.Item key={agent.name} className="sp-permission-item" checked={agent.name === agentValue} checkedRole="radio"
          label={agent.name} description={agent.description || (value === "plan" ? t("Used when you leave Plan") : undefined)}
          data-agent-value={agent.name} onClick={() => { if (agent.name !== agentValue) onAgentChange(agent.name); }}>
          {badgedLabel(agent.name, undefined, agent.name === defaultAgent ? "default" : null)}</SourceMenu.Item>)}
      </SourceMenu.Group>}
    </SourceMenu.Popup>
  );
}
