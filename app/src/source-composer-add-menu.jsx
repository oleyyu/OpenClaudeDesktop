// R4g-composer CP3 (X7-09; ledger composer-01): the Code card's in-card + and its Add menu as 2.42304.0 draws them.
//
// Official: cc43287c9 hands the presets card `actionsLeading: Uo` (`Uo = zo ? $ee({scopeStore, sessionRef, mountKey,
// isPanelActive})`, with `chin: Vo ? void 0 : Bo`), so uM's `leading: Oe ?? ft` takes Oe and its own `ft` (Oj with icon
// "Attachment", for a composer without chin or actionsLeading) never shows in Code. $ee is c73f45bc3 pv (exported `S`):
// `Fi` (= c227f4d5e Oj, exported `Zo`) with `side: "top", isPanelActive, ...rc, glyphSize: "md", glyphBoxClassName: ic`,
// rc / ic being cfca6870a p `{size: "base", dockGlyph: !0}` / d `"flex scale-90"`, then the coordinator-mode toggle (only
// with onCoordinatorModeChange) and the footerAccessoryEl portal slot. Oj draws
//   CdsTooltip {content: "Add"} > Menu.Trigger > CdsButton {variant "ghost", size Ej[size], iconOnly, icon: dockGlyph ?
//   ry{className: glyphBoxClassName} > CdsIcon {name: icon ?? "Add", size: glyphSize, className: ay} : icon,
//   "aria-label": "Add", tooltip: false, className: "shrink-0"}
// and its popup jj: Menu.Popup {side, align "start", className "epitaxy-root break-words", collisionPadding zl (shared-18
// GR)} listing Dj ("Add files or photos", icon Attachment, the file_upload shortcut while the pane is active) and then the
// plus-menu items (xj: folder, GitHub / Linear issue in a draft, pj: Slash commands, Connectors, Plugins). The pure pieces
// (Ej, Dj, ry, ay, sy, GR) are generated originals (scripts/extract-code-composer.mjs: composer-glyph.mjs,
// composer-add-menu.mjs, menu-collision-padding.mjs, which also pin the trigger and popup text above).
//
// Host adapters and differences:
//   - The menu is the composer's SourceMenu (D25), opened through main.jsx onMenu("add", …) like every chin menu, so the
//     trigger carries menuTriggerProps (aria-haspopup / aria-expanded / data-popup-open, ArrowDown / ArrowUp open) instead
//     of the Base UI Menu.Trigger, and the tooltip is held closed while a composer menu is open (as the chin triggers).
//   - The rows are main.jsx's (menuContent "add"), each on a real host capability: Dj's row (ComposerAddFilesItem below)
//     opens the native file dialog (`call("attachments")`, so a non-image keeps its path and becomes a mention) instead
//     of Oj's hidden <input type=file>, and ⌘U (file_upload) reaches it the same way; Add folder, Import GitHub issue (gh),
//     Slash commands, Connectors, Plugins follow xj / pj; Import Linear issue (no Linear in the host), the coordinator-mode
//     toggle and the footerAccessoryEl slot (nothing to portal) take the official absent branch and render nothing. The
//     host's own Tools and Skills submenus stay (local features).
//   - Oj never disables the trigger in Code (`disabled: !r && j.length === 0` with a plus-menu scope), so neither does
//     the host (the former host + was disabled while a turn/start was in flight).
import React from "react";
// 4.16336.0 (composer host cutover) + 6.28899.6 composer-12 (c953ed1e5#Q): the Code "+" menu uses CDS Dropdown
// (CdsDropdown.Root / Trigger / Popup) alongside the trigger in the v4 shell's Actions / Chin.
import { CdsButton, CdsDropdown, CdsIcon, CdsTooltip, cdsClassNames } from "./cds-core.mjs";
import { autoGlyphSize, dockGlyphIconClass, dockGlyphProps } from "./generated/code-composer-v4/composer-glyph.mjs";
import { addFilesMenuItem, addTriggerSizes } from "./generated/code-composer-v4/composer-add-menu.mjs";
import { menuCollisionPadding } from "./generated/code-composer-v4/menu-collision-padding.mjs";
import { useComposerIntl } from "./source-composer-current-adapters.jsx";
import { SourceMenu, menuTriggerProps } from "./source-menu";
import { isToolOff, requiredToolOff, sameSelection } from "../electron/prefs/tool-profiles.mjs";
import { CLOUD_SLASH_CATALOG } from "../electron/antigravity-cloud-model.mjs";
import { t } from "../electron/i18n/index.mjs";

// Oj's trigger className and jj's popup className, verbatim.
export const ADD_TRIGGER_CLASS = "shrink-0";
export const ADD_MENU_POPUP_CLASS = "epitaxy-root break-words";
// 4.16336.0 c73f45bc3: the presets card's + is `r(Ts, {…, side: "top", isPanelActive: s, ...Ll, glyphSize: "md"})` (Ts =
// c227f4d5e wJ, Ll = cfca6870a r = dockGlyphProps): no glyph box any more (cfca6870a dropped 3.6556.2's "flex scale-90" box).
export const CARD_ADD_TRIGGER = Object.freeze({ ...dockGlyphProps, glyphSize: "md" });
// 4.16336.0 c73f45bc3, the classic layout's chin +: `r(Ts, {…, side: "top", isPanelActive: t, ...Ll})`, so the auto glyph
// size.
export const CHIN_ADD_TRIGGER = Object.freeze({ ...dockGlyphProps });

/**
 * 4.16336.0 c227f4d5e wJ's trigger (3.6556.2 Oj). `onOpen(entry, event)` opens the host Add menu: entry is "first" / "last"
 * for ArrowDown / ArrowUp on the closed trigger (menuTriggerProps), undefined for a press (SourceMenu then follows the
 * last input). When `dropdownTrigger` is true (rendered inside `ComposerAddMenu` / `CdsDropdown.Trigger`), Base UI
 * exclusively owns pointer/keyboard open-close and ARIA state so we omit `menuTriggerProps` and competing `onClick` toggles.
 */
export function ComposerAddTrigger({ open = false, onOpen, dropdownTrigger = false, tooltipOpen, icon = "Add", size = "small", dockGlyph, glyphSize = autoGlyphSize, ref, ...rest }) {
  const label = t("Add");
  // wJ `x = f ?? v === "small"`, `b = {size: y}`, `he = x ? p(je, {name: le, ...b, className: hx}) : le` (je = CdsIcon,
  // hx = cfca6870a t = dockGlyphIconClass): the glyph is the icon itself, no box.
  const glyph = dockGlyph ?? size === "small";
  const standaloneProps = dropdownTrigger ? null : menuTriggerProps({ open, onOpen });
  const handleClick = dropdownTrigger
    ? rest.onClick
    : (event) => { rest.onClick?.(event); onOpen?.(undefined, event); };
  return (
    <CdsTooltip content={label} open={tooltipOpen}>
      <CdsButton ref={ref} variant="ghost" size={addTriggerSizes[size]} iconOnly
        icon={glyph ? <CdsIcon name={icon} size={glyphSize} className={dockGlyphIconClass} /> : icon}
        aria-label={label} tooltip={false} className={ADD_TRIGGER_CLASS}
        {...standaloneProps}
        {...rest}
        onClick={handleClick} />
    </CdsTooltip>
  );
}

// composer-12 (6.28899.6 c953ed1e5#Q / #Ul / #Vl): Code "+" menu CDS Dropdown wrapper & plugin/connector status copy.
export const CODE_ADD_MENU_MESSAGES = Object.freeze({
  couldNotLoadPlugins: "Couldn’t load plugins",
  couldNotLoadAllPlugins: "Some plugins didn’t load",
  pluginsLoaded: "Plugins loaded",
  loadingPlugins: "Loading plugins",
  loadingConnectors: "Loading connectors",
  tryAgain: "Try again",
});

/** composer-12 (6.28899.6 c953ed1e5#Q): CDS Dropdown for Code's "+" menu (side top, align start, collisionPadding GR). */
export function ComposerAddMenu({ open = false, onOpenChange, trigger, side = "top", children }) {
  return (
    <CdsDropdown.Root open={open} onOpenChange={onOpenChange} sheetTitle={t("Add")}>
      <CdsDropdown.Trigger render={trigger} />
      <CdsDropdown.Popup side={side} align="start" collisionPadding={menuCollisionPadding}
        className={cdsClassNames(ADD_MENU_POPUP_CLASS, "add-menu")}>
        {children}
      </CdsDropdown.Popup>
    </CdsDropdown.Root>
  );
}

/** composer-12 (6.28899.6 c953ed1e5#Ul): plugin / connector load failure retry row descriptor. */
export function codeAddStatusRow({ kind = "couldNotLoadPlugins", busy = false, onRetry }) {
  const isConnectors = kind === "couldNotLoadConnectors";
  const labelKey = CODE_ADD_MENU_MESSAGES[kind] ?? CODE_ADD_MENU_MESSAGES.couldNotLoadPlugins;
  return {
    type: "button",
    icon: isConnectors ? "Connectors" : "Plugin",
    label: t(labelKey),
    hint: t(busy ? "Loading" : CODE_ADD_MENU_MESSAGES.tryAgain),
    busy,
    busyLabel: t(isConnectors ? CODE_ADD_MENU_MESSAGES.loadingConnectors : CODE_ADD_MENU_MESSAGES.loadingPlugins),
    closeOnClick: false,
    onAction: onRetry,
  };
}

/** composer-12: local Tools submenu as CDS Dropdown entries (replaces SourceMenu.Submenu in Code "+" menu). */
export function codeToolsMenuSlot({ catalog, selection, profiles = [], onToggle, onProfile, onManage }) {
  const tools = catalog?.tools ?? [], servers = catalog?.servers ?? [];
  const serverOff = (name) => !!selection?.disabledServers?.includes(name);
  const items = [
    { type: "section-header", label: t("Tool profile") },
    { type: "checkbox", label: t("All tools"), checked: !selection, checkedRole: "radio", onAction: () => onProfile(null) },
    ...profiles.map((profile) => ({
      type: "checkbox", label: profile.name, checked: !!selection && sameSelection(selection, profile.tools),
      checkedRole: "radio", onAction: () => onProfile(profile),
    })),
    { type: "separator", label: "separator-tools-list" },
    ...(catalog === null
      ? [{ type: "loading", label: "loading-tools" }]
      : [
          ...(tools.length > 0 ? [{ type: "section-header", label: t("Tools") }] : []),
          ...tools.map((tool) => {
            const withTool = tool.disabledReason ? null : requiredToolOff(tool, selection);
            const reason = tool.disabledReason ? t(tool.disabledReason) : withTool ? t("Turned off with {tool}", { tool: withTool }) : undefined;
            return {
              type: "checkbox", label: tool.name, checked: !reason && !isToolOff(tool.name, selection),
              closeOnClick: false, disabled: !!reason, disabledReason: reason,
              tooltip: tool.description ? t(tool.description) : undefined, onAction: () => onToggle(tool.name),
            };
          }),
          ...(servers.length > 0 ? [{ type: "section-header", label: t("MCP servers") }] : []),
          ...servers.map((server) => ({
            type: "checkbox", label: server.name, checked: !serverOff(server.name),
            closeOnClick: false, onAction: () => onToggle(server.name, { server: true }),
          })),
        ]),
    { type: "separator", label: "separator-manage-profiles" },
    { type: "button", icon: "Settings", label: t("Manage tool profiles"), onAction: onManage },
  ];
  return { type: "submenu", icon: "Tool", testId: "add-tools", label: t("Tools"), submenuClassName: "add-tools-popup", items };
}

/** composer-12: builds Code "+" menu CDS Dropdown entries in official c953ed1e5#Q order. */
export function codeAddMenuEntries({
  intl, attach, attachShortcut = "cmd+u", addFolder, teach, github, slashCommands,
  tools, skills, connectors, plugins, pluginsStatus, onRetryPlugins,
}) {
  const files = addFilesMenuItem(intl ?? { formatMessage: (m) => t(m.defaultMessage) }, {
    supportsFileAttachments: true, shortcut: attachShortcut, onSelect: attach,
  });
  const entries = [
    { type: "button", icon: files.icon, label: files.label, shortcut: files.shortcut, onAction: files.onSelect },
  ];
  if (addFolder) entries.push({ type: "button", icon: "Folder", label: t("Add folder"), onAction: addFolder });
  if (teach) entries.push(teach);
  if (github) {
    entries.push({
      type: "button", icon: "Github", label: t("Import GitHub issue"),
      disabled: !github.available, disabledReason: github.disabledReason,
      onAction: github.available ? github.onSelect : undefined,
    });
  }
  if (slashCommands) entries.push({ type: "button", icon: "SlashShortcutCommand", label: t("Slash commands"), onAction: slashCommands });
  if (tools) entries.push(tools);
  if (skills) entries.push(skills);
  if (connectors) entries.push(connectors);
  if (pluginsStatus === "error" && onRetryPlugins) {
    entries.push(codeAddStatusRow({ kind: "couldNotLoadPlugins", onRetry: onRetryPlugins }));
  } else if (plugins) {
    entries.push({ ...plugins, testId: plugins.testId ?? "add-plugins" });
  }
  return entries;
}

/**
 * Antigravity Cloud (`agy --remote-agent`) slash commands built from the single-source-of-truth `CLOUD_SLASH_CATALOG`
 * (never includes `/compact`). Exposes both `name`/`id` (without leading `/`, for `SourceComposer` `/` autocomplete
 * and chip catalogs) and `command`/`label` (with leading `/`, for Cloud `+` menu consumers).
 */
export function cloudSlashCommandItems({ includeInteractive = true } = {}) {
  return CLOUD_SLASH_CATALOG
    .filter((entry) => entry && entry.id !== "compact" && entry.command !== "/compact" && (includeInteractive || !entry.interactive))
    .map((entry) => ({
      id: entry.id,
      name: entry.id,
      command: entry.command,
      label: entry.command,
      title: t(entry.label),
      description: t(entry.description),
      argumentHint: entry.argumentHint || "",
      ...(entry.argumentHint ? { usage: `${entry.command} ${entry.argumentHint}` } : {}),
      icon: entry.icon,
      interactive: !!entry.interactive,
      featured: !!entry.featured,
      kind: "command",
    }));
}

/**
 * Builds `ChatAddMenuItems`-compatible CDS Dropdown entries for Antigravity Cloud Home (`sessionActive = false`) and
 * active Cloud sessions (`sessionActive = true`). Local-only attachment/folder rows stay visible with a clear disabled
 * reason (`Attachment` is the CDS paperclip icon in `icons.json`), optional Cloud Home quick-launch actions appear when
 * `!sessionActive`, and the `Slash commands` submenu is driven directly from `CLOUD_SLASH_CATALOG`.
 */
export function cloudAddMenuEntries({
  sessionActive = false,
  onRunCommand = null,
  onContinueLatest = null,
  onNewProject = null,
  onClose = null,
  slashDisabled = false,
  slashDisabledReason = undefined,
} = {}) {
  const localOnlyReason = t("Only available in local sessions");
  const entries = [
    {
      type: "button",
      icon: "Attachment",
      label: t("Add files or photos"),
      disabled: true,
      disabledReason: localOnlyReason,
    },
    {
      type: "button",
      icon: "Folder",
      label: t("Add folder"),
      disabled: true,
      disabledReason: localOnlyReason,
    },
  ];
  if (!sessionActive && (onContinueLatest || onNewProject)) {
    entries.push({ type: "separator", label: "separator-cloud-home" });
    if (onContinueLatest) {
      entries.push({
        type: "button",
        icon: "History",
        label: t("Continue latest conversation"),
        onAction: () => { onClose?.(); onContinueLatest(); },
      });
    }
    if (onNewProject) {
      entries.push({
        type: "button",
        icon: "Add",
        label: t("New remote project"),
        onAction: () => { onClose?.(); onNewProject(); },
      });
    }
  }
  const slashItems = cloudSlashCommandItems().map((entry) => ({
    type: "button",
    icon: entry.icon,
    label: entry.command,
    subtitle: entry.title,
    tooltip: slashDisabled ? undefined : entry.description,
    disabled: Boolean(slashDisabled),
    ...(slashDisabled && slashDisabledReason ? { disabledReason: slashDisabledReason } : {}),
    onAction: slashDisabled ? undefined : () => { onClose?.(); onRunCommand?.(entry.command); },
  }));
  entries.push({
    type: "submenu",
    icon: "SlashShortcutCommand",
    label: t("Slash commands"),
    ...(slashDisabled ? { disabled: true, ...(slashDisabledReason ? { tooltip: slashDisabledReason, disabledReason: slashDisabledReason } : {}) } : {}),
    items: slashItems,
  });
  return entries;
}

/** jj: the Add menu popup on the host SourceMenu (side top, align start, the official class and collision padding). */
export function ComposerAddMenuPopup({ className, side = "top", ...props }) {
  return <SourceMenu.Popup side={side} align="start" collisionPadding={menuCollisionPadding} {...props}
    className={cdsClassNames(ADD_MENU_POPUP_CLASS, className)} />;
}

/** Dj's row, the first of Oj's list: "Add files or photos" (or "Add image" without file attachments), icon Attachment. */
export function ComposerAddFilesItem({ supportsFileAttachments = true, shortcut, onSelect }) {
  const item = addFilesMenuItem(useComposerIntl(), { supportsFileAttachments, shortcut, onSelect });
  return <SourceMenu.Item icon={item.icon} shortcut={item.shortcut} onClick={item.onSelect}>{item.label}</SourceMenu.Item>;
}
