import { t } from "../electron/i18n/index.mjs";
import { fileTabContextMenuItems, tabDetail, tabRelativePath } from "./file-tab-menu-model.mjs";

export const UNIFIED_TAB_ICONS = Object.freeze({
  "new-tab": "Globe",
  preview: "Globe",
  tasks: "AgentsSimple",
  file: "File",
  // Official pane-kind icon map (ion-dist cc44b66a7 `M`): diff → ChangesPlusMinus, terminal → CommandLinePrompt,
  // plan → Checklist. Names must exist in the CDS glyph table or CdsIcon renders an empty span.
  changes: "ChangesPlusMinus",
  terminal: "CommandLinePrompt",
  plan: "Checklist",
});

const PANE_TAB_DEFS = Object.freeze({
  preview: { kind: "preview", labelKey: "New tab", icon: "Globe" },
  tasks: { kind: "tasks", labelKey: "Background tasks", icon: "AgentsSimple" },
  changes: { kind: "changes", labelKey: "Changes", icon: UNIFIED_TAB_ICONS.changes },
  terminal: { kind: "terminal", labelKey: "Terminal", icon: UNIFIED_TAB_ICONS.terminal },
  plan: { kind: "plan", labelKey: "Plan", icon: UNIFIED_TAB_ICONS.plan },
});

const basename = (path) => String(path ?? "").split(/[\\/]/).filter(Boolean).at(-1) || String(path ?? "");

export const fileTabId = (path) => `file:${path}`;
export const isFileTabId = (id) => typeof id === "string" && id.startsWith("file:");
export const pathFromFileTabId = (id) => (isFileTabId(id) ? id.slice(5) : null);

/**
 * Builds the ordered list of unified multi-type tabs across pane kinds
 * (New tab / Preview, Background tasks, Changes, Terminal, Plan) and open files.
 */
export function buildUnifiedTabs({
  openPanes = [],
  fileTabs = [],
  customOrder = [],
  cwd = null,
  previewTabs = true,
  includeNewTab = false,
  includeEmptyFilesTab = false,
  allowedPanes = null,
} = {}) {
  const paneSet = openPanes instanceof Set ? openPanes : new Set(Array.isArray(openPanes) ? openPanes : []);
  const allowed = allowedPanes == null
    ? null
    : (allowedPanes instanceof Set ? allowedPanes : new Set(Array.isArray(allowedPanes) ? allowedPanes : []));
  const byId = new Map();
  const defaultOrder = [];

  if (includeNewTab && (!allowed || allowed.has("preview")) && !paneSet.has("preview")) {
    const id = "pane:new-tab";
    byId.set(id, {
      id,
      kind: "new-tab",
      pane: "preview",
      label: t("New tab"),
      icon: UNIFIED_TAB_ICONS["new-tab"],
      closable: true,
    });
    defaultOrder.push(id);
  }

  for (const paneKey of ["preview", "tasks", "changes", "terminal", "plan"]) {
    if (!paneSet.has(paneKey) || (allowed && !allowed.has(paneKey))) continue;
    const def = PANE_TAB_DEFS[paneKey];
    const id = `pane:${paneKey}`;
    byId.set(id, {
      id,
      kind: def.kind,
      pane: paneKey,
      label: t(def.labelKey),
      icon: def.icon,
      closable: true,
    });
    defaultOrder.push(id);
  }

  const files = Array.isArray(fileTabs) ? fileTabs : [];
  if (includeEmptyFilesTab && files.length === 0 && (!allowed || allowed.has("files"))) {
    const id = "pane:files";
    byId.set(id, {
      id,
      kind: "files",
      pane: "files",
      label: t("Files"),
      icon: "Folder",
      closable: true,
    });
    defaultOrder.push(id);
  }
  for (const file of files) {
    if (!file?.path) continue;
    if (allowed && !allowed.has("files")) continue;
    const id = fileTabId(file.path);
    byId.set(id, {
      id,
      kind: "file",
      pane: "files",
      path: file.path,
      label: basename(file.path),
      detail: tabDetail(file.path, cwd),
      relativePath: tabRelativePath(file.path, cwd),
      icon: UNIFIED_TAB_ICONS.file,
      preview: previewTabs && file.preview === true,
      deleted: file.unavailable === "missing",
      unavailable: file.unavailable,
      closable: true,
    });
    defaultOrder.push(id);
  }

  const ordered = [];
  const seen = new Set();
  for (const id of Array.isArray(customOrder) ? customOrder : []) {
    const tab = byId.get(id);
    if (tab && !seen.has(id)) {
      seen.add(id);
      ordered.push(tab);
    }
  }
  for (const id of defaultOrder) {
    if (!seen.has(id)) {
      seen.add(id);
      ordered.push(byId.get(id));
    }
  }
  return ordered;
}

/** Pure reorder of any tab inside the unified tab strip (clamped). */
export function reorderUnifiedTab(tabs, tabId, toIndex) {
  const ids = (Array.isArray(tabs) ? tabs : []).map((tab) => (typeof tab === "string" ? tab : tab.id));
  const from = ids.indexOf(tabId);
  if (from === -1) return ids;
  const to = Math.max(0, Math.min(toIndex, ids.length - 1));
  if (to === from) return ids;
  const next = ids.slice();
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}

/**
 * Classifies how closing a unified tab should be dispatched:
 * - file tab -> close the file path
 * - synthetic New tab placeholder -> dismiss the placeholder (preview pane is not open)
 * - real pane tab -> close that pane (and dismiss New tab placeholder if closing preview)
 */
export function unifiedTabCloseAction(tab) {
  if (!tab) return null;
  if (tab.kind === "file") return { kind: "file", path: tab.path };
  if (tab.kind === "new-tab") return { kind: "dismiss-new-tab" };
  return { kind: "pane", pane: tab.pane, dismissNewTab: tab.pane === "preview" };
}

/**
 * Right-click context menu items for any tab in the unified strip.
 * File tabs get the full 5-section menu; non-file tabs get Close / Reorder / Move to / Open in new window.
 */
export function unifiedTabContextMenuItems({
  tab = null,
  index = -1,
  count = 0,
  previewTabs = true,
  fileEntries = [],
  canFind = false,
  canReload = false,
  reloading = false,
  canReorder = false,
  canMoveTo = false,
  canPopOut = false,
  findShortcut = "cmd+f",
} = {}) {
  if (!tab) return [];
  if (tab.kind === "file") {
    return fileTabContextMenuItems({
      tab,
      index,
      count,
      previewTabs,
      fileEntries,
      canFind,
      canReload,
      reloading,
      canReorder,
      canMoveTo,
      canPopOut,
      findShortcut,
    });
  }

  const entries = [
    { kind: "item", action: "close", label: t("Close tab") },
    ...(count > 1 ? [
      { kind: "item", action: "close-others", label: t("Close other tabs") },
      { kind: "item", action: "close-all", label: t("Close all tabs") },
    ] : []),
  ];

  const windowOps = [];
  if (canReorder && count > 1 && index >= 0) {
    windowOps.push({
      kind: "submenu",
      label: t("Reorder"),
      items: [
        { kind: "item", action: "reorder", toIndex: index - 1, label: t("Move left"), disabled: index <= 0 },
        { kind: "item", action: "reorder", toIndex: index + 1, label: t("Move right"), disabled: index >= count - 1 },
        { kind: "item", action: "reorder", toIndex: 0, label: t("Move to start"), disabled: index <= 0 },
        { kind: "item", action: "reorder", toIndex: count - 1, label: t("Move to end"), disabled: index >= count - 1 },
      ],
    });
  }
  if (canMoveTo) {
    windowOps.push({
      kind: "submenu",
      label: t("Move to"),
      items: [
        { kind: "item", action: "move-to", edge: "left", label: t("Left") },
        { kind: "item", action: "move-to", edge: "right", label: t("Right") },
        { kind: "item", action: "move-to", edge: "top", label: t("Top") },
        { kind: "item", action: "move-to", edge: "bottom", label: t("Bottom") },
      ],
    });
  }
  if (canPopOut) {
    windowOps.push({ kind: "item", action: "open-in-new-window", label: t("Open in new window") });
  }
  if (windowOps.length > 0) {
    entries.push({ kind: "separator" }, ...windowOps);
  }
  return entries;
}

/**
 * Scopes the `+` tab-creation menu options to capabilities supported by the active session.
 * Cloud sessions only allow opening the Cloud Terminal pane (never local-only Browser, Tasks, Files, Changes, or Plan).
 */
export function scopedUnifiedCreateOptions({
  cloud = false,
  terminalAvailable = true,
  previewAvailable = true,
  filesAvailable = true,
  changesAvailable = true,
  tasksAvailable = true,
  canOpenPlan = false,
} = {}) {
  if (cloud) {
    return {
      canOpenBrowser: false,
      canOpenTasks: false,
      canOpenFiles: false,
      canOpenChanges: false,
      canOpenTerminal: !!terminalAvailable,
      canOpenPlan: false,
    };
  }
  return {
    canOpenBrowser: !!previewAvailable,
    canOpenTasks: !!tasksAvailable,
    canOpenFiles: !!filesAvailable,
    canOpenChanges: !!changesAvailable,
    canOpenTerminal: !!terminalAvailable,
    canOpenPlan: !!canOpenPlan,
  };
}

/** Items for the `+` button menu in the unified tab bar. */
export function unifiedCreateMenuItems({
  canOpenBrowser = true,
  canOpenTasks = true,
  canOpenFiles = true,
  canOpenChanges = true,
  canOpenTerminal = true,
  canOpenPlan = false,
  allowedPanes = null,
} = {}) {
  const allowed = allowedPanes == null
    ? null
    : (allowedPanes instanceof Set ? allowedPanes : new Set(Array.isArray(allowedPanes) ? allowedPanes : []));
  const allow = (pane) => !allowed || allowed.has(pane);
  return [
    canOpenBrowser && allow("preview") && { kind: "preview", label: t("New tab"), icon: UNIFIED_TAB_ICONS.preview },
    canOpenTasks && allow("tasks") && { kind: "tasks", label: t("Background tasks"), icon: UNIFIED_TAB_ICONS.tasks },
    canOpenFiles && allow("files") && { kind: "files", label: t("Open file…"), icon: UNIFIED_TAB_ICONS.file },
    canOpenChanges && allow("changes") && { kind: "changes", label: t("Changes"), icon: UNIFIED_TAB_ICONS.changes },
    canOpenTerminal && allow("terminal") && { kind: "terminal", label: t("Terminal"), icon: UNIFIED_TAB_ICONS.terminal },
    canOpenPlan && allow("plan") && { kind: "plan", label: t("Plan"), icon: UNIFIED_TAB_ICONS.plan },
  ].filter(Boolean);
}
