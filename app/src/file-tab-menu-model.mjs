import { t } from "../electron/i18n/index.mjs";
import { pathStyle, relativeTo } from "./host-path-model.mjs";

// Files pane tab strip model (2.2553.1).
// Tab model: readable/panes-tile-current.js:6656-6668 ce — id=path, label=mn(path)
// (basename), detail = dn(path, workingDir) up to its last "/" ("/" when that is
// empty, undefined for a root-level file), closable:true, preview, NO icon.
// Labels: panes-tile-current.js:6669-6710 le.
// Menu: readable/panes-tabs-current.js:470-485 he popup — Se keep (preview only),
// I close, be/xe close-others/close-all (only when not solo, Me = je === 1 :785).
export const FILE_TAB_LABELS = Object.freeze({
  closeTab: t("Close file"),
  closeOtherTabs: t("Close other files"),
  closeTabsToRight: t("Close files to the right"),
  // W12c files-tabbar: 3.6556.2 cccc2cf0a ND Ge — the RTL forms the ViewTabBar picks under dir="rtl" (2ySX7d/Uua, 0Z9DIZBF+Q).
  closeTabsToRightRtl: t("Close files to the left"),
  closeAllTabs: t("Close all files"),
  keepTab: t("Keep open"),
  previewTabHint: t("preview"),
  deletedTabHint: t("deleted"),
  closeTabDeleteHint: t("Press Delete or Backspace to close the file"),
  // le (panes-tile-current.js:6669-6710): the overflow trigger and its rows'
  // hint, and the Control+Shift+Arrow reorder hint every tab is described by.
  moreTabs: t("More files"),
  closeTabHint: t("press right arrow to close"),
  closeTabHintRtl: t("press left arrow to close"),
  moveTabHint: t("Press Control+Shift+Left Arrow or Right Arrow to move the file"),
});

// F (readable/panes-state-current.js:1596-1616): a tab with the same path is
// replaced where it is; otherwise a preview file takes the first preview tab's
// slot; otherwise it is appended. Over 8 tabs, the lowest openSequence other
// than the new tab and keepPath (the file view) is evicted first.
export const MAX_FILE_TABS = 8;
export function insertFileTab(tabs, file, keepPath = null) {
  const list = Array.isArray(tabs) ? tabs : [];
  const same = list.findIndex((tab) => tab.path === file.path);
  const index = same >= 0 ? same : file.preview === true ? list.findIndex((tab) => tab.preview === true) : -1;
  if (index >= 0) {
    if (list[index] === file) return list;
    const next = list.slice();
    next[index] = file;
    return next;
  }
  const next = [...list, file];
  while (next.length > MAX_FILE_TABS) {
    let evict = -1;
    next.forEach((tab, at) => {
      if (tab === file || tab.path === keepPath) return;
      if (evict < 0 || (tab.openSequence ?? -1) < (next[evict].openSequence ?? -1)) evict = at;
    });
    if (evict < 0) break;
    next.splice(evict, 1);
  }
  return next;
}


// dn(path, cwd): a path under the workspace becomes cwd-relative; anything else
// (already relative, or outside the workspace) is kept as given.
export function tabRelativePath(path, cwd, options) {
  let value = String(path ?? "");
  const root = typeof cwd === "string" ? cwd.replace(/\/+$/, "") : "";
  if (root && value.startsWith(root + "/")) value = value.slice(root.length + 1);
  // A Windows cwd (C:\…): either separator, any case (host-path-model); the rest comes back '/'-joined.
  else if (root && pathStyle(root, options) === "win") { const rest = relativeTo(cwd, value, options); if (rest) value = rest; }
  while (value.startsWith("./")) value = value.slice(2);
  return value;
}

export function tabDetail(path, cwd) {
  const relative = tabRelativePath(path, cwd);
  const index = relative.lastIndexOf("/");
  return index < 0 ? undefined : relative.slice(0, index) || "/";
}



// qa (cd2efac6e-CAi4fxTN.js): the Files pane ⋮ items for the active file, in this order — "Find in file" (with
// the ⌘F shortcut), "Copy file contents", "Download file", "Reload file" (disabled while it reloads). An action
// without a handler is left out.
export function fileViewerMenuItems({ onFind, onCopyContents, onDownload, onReload, downloading = false, reloading = false, findShortcut = "cmd+f" } = {}) {
  return [
    onFind && { value: "find-in-file", label: t("Find in file"), shortcut: findShortcut, onSelect: onFind },
    onCopyContents && { value: "copy-file-contents", label: t("Copy file contents"), onSelect: onCopyContents },
    onDownload && { value: "download-file", label: t("Download file"), onSelect: onDownload, ...(downloading ? { disabled: true, disabledReason: t('Downloading…') } : {}) },
    onReload && { value: "reload-file", label: t("Reload file"), disabled: !!reloading, onSelect: onReload },
  ].filter(Boolean);
}

// 2.31226.0 c03935b01 closeFileTabsToRight: missing/last tab is a no-op.
export function fileTabsToRight(tabs, path) {
  const index = tabs.findIndex(tab => tab.path === path);
  return index < 0 ? [] : tabs.slice(index + 1).map(tab => tab.path);
}

// W12c files-tabbar: 3.6556.2 c03935b01 reorderFileTab (the ViewTabBar's onReorder, by pointer drag or
// Control/Meta+Shift+Arrow): `let r=n.fileTabs.findIndex(t=>t.path===e);if(r===-1)return n;
// let i=Math.max(0,Math.min(t,n.fileTabs.length-1));if(i===r)return n;let a=n.fileTabs.slice();
// return a.splice(i,0,...a.splice(r,1)),{fileTabs:a}`. Pure; the same array when nothing moves.
export function reorderFileTab(tabs, path, toIndex) {
  const from = tabs.findIndex((tab) => tab.path === path);
  if (from === -1) return tabs;
  const to = Math.max(0, Math.min(toIndex, tabs.length - 1));
  if (to === from) return tabs;
  const next = tabs.slice();
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}

// Unified file-tab right-click menu entries matching the 5-section layout:
// 1) Close tab / Close other tabs / Close all tabs / Keep open
// 2) Attach as context / Copy ▸ (from fileContextMenu)
// 3) Open in ▸ / Show in Finder / Show in file tree (from fileContextMenu)
// 4) Find in file (⌘F) / Reload file
// 5) Reorder ▸ / Move to ▸ / Open in new window
export function fileTabContextMenuItems({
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
  const entries = [];
  const lifecycle = [
    { kind: "item", action: "close", label: t("Close tab") },
    ...(count > 1 ? [
      { kind: "item", action: "close-others", label: t("Close other tabs") },
      { kind: "item", action: "close-all", label: t("Close all tabs") },
    ] : []),
    ...(previewTabs && tab?.preview === true ? [{ kind: "item", action: "keep", label: t("Keep open") }] : []),
  ];
  entries.push(...lifecycle);

  const fileList = Array.isArray(fileEntries) ? fileEntries.filter(Boolean) : [];
  if (fileList.length > 0) {
    if (entries.length > 0 && fileList[0]?.kind !== "separator") entries.push({ kind: "separator" });
    entries.push(...fileList);
  }

  const fileOps = [
    ...(canFind ? [{ kind: "item", action: "find-in-file", label: t("Find in file"), shortcut: findShortcut }] : []),
    ...(canReload ? [{ kind: "item", action: "reload-file", label: t("Reload file"), disabled: !!reloading }] : []),
  ];
  if (fileOps.length > 0) {
    if (entries.length > 0) entries.push({ kind: "separator" });
    entries.push(...fileOps);
  }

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
    if (entries.length > 0) entries.push({ kind: "separator" });
    entries.push(...windowOps);
  }

  return entries;
}
