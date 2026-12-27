import React, { useId, useState } from 'react';
// fix4 permission-capsule (DECISIONS 第 2 遍「Chat 首页权限胶囊：照官方 ow」): the new page's permission slot and picker,
// from 4.16336.0. Every literal is picked by scripts/extract-chat-composer.mjs into generated/chat-composer/chin.mjs:
//   shared-19 cw: one invisible inert sizer per mode of ow = el("cowork", { auto: !0 }) (shared-8 tq over eq.cowork =
//     ["default", "auto"]), labelled `tl({mode, envType "local", sessionType "hub", compact}).triggerLabel ?? label`
//     (iq: "Manual" / "Auto"), stacked in the [data-hub-permission-slot] grid with the picker on top (chatHubPermissionModes);
//   shared-8 kJ → wq (Dq) → Tq: dl "session" (Chat, aw: sessionBinding, so sessionType "hub", inline descriptions, align
//     "end") and dl "new-task" (Cowork: sessionType "cowork", no inline descriptions, kJ's chin align "start"); both open
//     at side "bottom" with the tooltip at "bottom". wq's dropdown arm (envType "local" is xq-true): Dropdown Root > span
//     "inline-flex" > Tooltip {the mode's description while closed, "max-w-[400px]"} > Trigger (ghost button, no icon, no
//     caret, span "truncate" around `compact && triggerLabel || label`) + Popup {side, align, sideOffset 4,
//     "min-w-[200px]" + "max-w-[288px]" with inline descriptions / "max-w-[360px]"} > Tq: Tooltip provider > Group >
//     [GroupLabel "Permission mode" while captioned (= inline descriptions), one radio Item per mode].
//   iq's hub arm: Manual / Auto with their descriptions; its cowork arm: Manually approve / Automatically approve (trigger
//     labels Manual / Auto), icons Hand / Fastforward (20px in the menu).
// Host boundaries: the binding is the host's effective permission (the Codex wire values "ask" / "auto" for official
// "default" / "auto"); a host mode outside the list (acceptEdits, plan, bypass from Code) reads as nq's fallback, the first
// mode that is not "auto" (Manual), and picking Manual then writes "ask" (official reselect re-reads the binding; here the
// host's mode differs, so it is a change). The trigger keeps the host's accessible name "Permission mode" (local
// automation and tests read it; official sets none on this arm — verify2 notes line 18, not part of this fix) — superseded by
// composer-02 (6.28899.6 Ry): aria-labelledby → the hidden "Permission mode: {mode}" span, as official. No
// disabled-reason wrapper (wq's Re: the host passes no disabledTooltip) and no new-task "Skip all approvals" row (eJ adds
// bypass only while Cowork's bypass setting is on; the host has none for Chat / Cowork).
import { CdsButton, CdsDropdown, CdsIcon, CdsTooltip, CdsTooltipProvider, cdsClassNames } from './cds-core.mjs';
import { chatHubChin, chatHubPermission, chatHubPermissionMessages, chatHubPermissionModes } from './generated/chat-composer/chin.mjs';
import { permissionTrigger6 } from './generated/composer-v6/permission.mjs';
import { useDirection } from './source-sidebar-resize-adapters.jsx';
import { t } from '../electron/i18n/index.mjs';

const message = descriptor => t(descriptor.defaultMessage);
/** Official mode → host wire value. */
const HOST_VALUE = Object.freeze({ default: 'ask', auto: 'auto' });
const OFFICIAL_MODE = Object.freeze({ ask: 'default', auto: 'auto' });

/** shared-8 nq over the hub list: the host value's mode when listed, else the first mode that is not "auto". */
export function hubPermissionMode(permission, modes = chatHubPermissionModes) {
  const mode = OFFICIAL_MODE[permission];
  return modes.includes(mode) ? mode : modes.find(value => value !== chatHubPermission.fallback.skip) ?? modes[0];
}

/** shared-8 iq / web-live-482626c0a9 shared-38-DiI-8RJs.js#kI: both hub and cowork arms use "Manual" / "Auto" labels. */
export function hubPermissionConfig(mode, sessionType = chatHubPermission.session.sessionType) {
  const m = chatHubPermissionMessages;
  const auto = mode === 'auto';
  const description = message(auto ? m.autoDescription : m.manualDescription);
  const icon = chatHubPermission.icons[auto ? 'auto' : 'default'];
  if (sessionType === chatHubPermission.session.sessionType) return { label: message(auto ? m.auto : m.manual), description, icon };
  return { label: message(auto ? m.automaticallyApprove : m.manuallyApprove), triggerLabel: message(auto ? m.auto : m.manual), description, icon };
}
const triggerText = config => config.triggerLabel || config.label;

/** shared-19 cw's sizers: one invisible, inert ghost button per mode, each as wide as its trigger label. */
export function HubPermissionSizers() {
  const { sizerClass } = chatHubChin.permissionSlot;
  const { sessionType } = chatHubPermission.sizer;
  return chatHubPermissionModes.map(mode => <div key={mode} aria-hidden inert className={sizerClass}>
    <CdsButton variant="ghost" type="button" tabIndex={-1}>
      <span className={chatHubPermission.trigger.textClass}>{triggerText(hubPermissionConfig(mode, sessionType))}</span>
    </CdsButton>
  </div>);
}

/** shared-48-y2tWIU7X.js#By: wrap permission menu row labels for hyphenated wrapping. */
const PERMISSION_ROW_LABEL_CLASS_6 = 'hyphens-auto break-words whitespace-normal';

/** shared-8 Tq / 6.28899.6 shared-48-y2tWIU7X.js#Vy block row (no inline descriptions): the Item under a description Tooltip at qg("inline-end"). */
function HubPermissionRow({ mode, config, checked, onPick }) {
  const { item } = chatHubPermission;
  const descriptionId = `${useId()}-${mode}`;
  const side = useDirection() === 'rtl' ? 'left' : 'right';
  return <CdsTooltip content={config.description} side={side} multiline={item.multiline}>
    <CdsDropdown.Item icon={<CdsIcon name={config.icon} customSize={item.iconSize} />} checked={checked} checkedRole={item.checkedRole}
      onClick={() => onPick(mode)} aria-describedby={descriptionId} label={config.label} data-permission-value={HOST_VALUE[mode]}>
      <span className={PERMISSION_ROW_LABEL_CLASS_6}>{config.label}</span><span hidden id={descriptionId}>{config.description}</span>
    </CdsDropdown.Item>
  </CdsTooltip>;
}

/**
 * shared-8 AJ (dl) on the hub chin: variant "session" (Chat) or "new-task" (Cowork). `permission` is the host value,
 * `onChange(hostValue)` applies a pick (main.jsx: bypassMode.select).
 */
export function HubPermissionPicker({ variant = 'session', permission, disabled = false, align, onChange }) {
  const arm = variant === 'session' ? chatHubPermission.session : chatHubPermission.newTask;
  const { trigger, popup, item } = chatHubPermission;
  const [open, setOpen] = useState(false);
  const mode = hubPermissionMode(permission);
  const config = hubPermissionConfig(mode, arm.sessionType);
  // Tq `_`: a pick is a change unless it is the current mode (then official re-reads the binding); the host also writes it
  // when its own mode was folded into Manual by nq.
  const pick = next => {
    if (disabled) return;
    const value = HOST_VALUE[next];
    if (next !== mode || value !== permission) onChange?.(value);
  };
  const rows = chatHubPermissionModes.map(value => {
    const rowConfig = hubPermissionConfig(value, arm.sessionType);
    if (!arm.inlineDescriptions) return <HubPermissionRow key={value} mode={value} config={rowConfig} checked={value === mode} onPick={pick} />;
    return <CdsDropdown.Item key={value} checked={value === mode} checkedRole={item.checkedRole} onClick={() => pick(value)}
      label={rowConfig.label} description={rowConfig.description} data-permission-value={HOST_VALUE[value]}>
      <span className={PERMISSION_ROW_LABEL_CLASS_6}>{rowConfig.label}</span>
    </CdsDropdown.Item>;
  });
  // composer-02 (6.28899.6 shared-48 Ry, generated/composer-v6/permission.mjs): the trigger is named by a hidden span
  // "Permission mode: {mode}" through aria-labelledby (aria-label only on a responsive trigger, which the hub chin is not);
  // `mode` is the trigger text (`compact && triggerLabel || label`). The popup's widths are clamped to the available width.
  const six = permissionTrigger6;
  const labelId = `${useId()}-permission-label`;
  const button = <CdsButton variant="ghost" type="button" disabled={disabled} data-hub-permission-trigger={variant}>
    <span className={trigger.textClass}>{triggerText(config)}</span>
  </CdsButton>;
  return <CdsDropdown.Root onOpenChange={setOpen}>
    <span className={trigger.wrapperClass}>
      <CdsTooltip content={open || disabled ? undefined : config.description} side={arm.tooltipSide} className={trigger.tooltipClass}>
        <CdsDropdown.Trigger disabled={disabled} aria-labelledby={labelId} render={button} />
      </CdsTooltip>
      <span hidden={six.labelSpan.hidden} id={labelId}>{t(six.label.defaultMessage, { mode: triggerText(config) })}</span>
    </span>
    <CdsDropdown.Popup side={arm.side} align={align ?? arm.align} sideOffset={popup.sideOffset}
      className={cdsClassNames(six.popup.minWidthClass, arm.inlineDescriptions ? six.popup.inlineWidthClass : six.popup.widthClass)} data-hub-permission-menu={variant}>
      <CdsTooltipProvider>
        <CdsDropdown.Group>
          {arm.inlineDescriptions && <CdsDropdown.GroupLabel>{message(chatHubPermissionMessages.permissionMode)}</CdsDropdown.GroupLabel>}
          {rows}
        </CdsDropdown.Group>
      </CdsTooltipProvider>
    </CdsDropdown.Popup>
  </CdsDropdown.Root>;
}
