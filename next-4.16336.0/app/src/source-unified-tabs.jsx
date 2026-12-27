import React, { useMemo, useRef, useState } from "react";
import { CdsButton, CdsIcon, CdsTooltip } from "./cds-core.mjs";
import { CdsDropdown, useDirection } from "./generated/view-tabs/index.js";
import { SourceFileTabMenuItems } from "./source-file-tabs.jsx";
import { unifiedCreateMenuItems, unifiedTabContextMenuItems } from "./unified-tab-bar-model.mjs";
import { t } from "../electron/i18n/index.mjs";
import "./source-unified-tabs.css";

function tabElementForId(strip, id) {
  const root = strip?.current;
  if (!root || !id) return null;
  for (const node of root.querySelectorAll("[data-unified-tab-id]")) {
    if (node.dataset.unifiedTabId === id) return node;
  }
  return null;
}

/**
 * Unified multi-type top tab bar:
 * mixes New tab (Browser), Background tasks, open Files (with preview italics),
 * Changes, Terminal, and Plan in a single tab strip, followed by `+` and
 * Expand / Panel controls on the right.
 */
export function SourceUnifiedTabBar({
  tabs = [],
  activeId = null,
  previewTabs = true,
  fileMenu = null,
  expanded = false,
  createOptions = null,
  onActivate,
  onClose,
  onCloseOthers,
  onCloseAll,
  onKeep,
  onReorder,
  onFindInFile,
  onReloadFile,
  reloadingPath = null,
  onMoveToEdge,
  onPopOut,
  canPopOutTab = null,
  allowedPanes = null,
  onCreateTab,
  onToggleExpand,
  onTogglePanel,
  leading = null,
  trailing = null,
}) {
  const strip = useRef(null);
  const direction = useDirection();
  const [contextMenu, setContextMenu] = useState(null);
  const [dragId, setDragId] = useState(null);

  const createItems = useMemo(
    () => unifiedCreateMenuItems({
      ...(createOptions ?? {}),
      ...(allowedPanes != null && createOptions?.allowedPanes === undefined ? { allowedPanes } : {}),
    }),
    [createOptions, allowedPanes],
  );

  const menuIndex = contextMenu ? tabs.findIndex((tab) => tab.id === contextMenu.id) : -1;
  const menuTab = menuIndex >= 0 ? tabs[menuIndex] : null;
  const canPopOutMenuTab = typeof onPopOut === "function"
    && (typeof canPopOutTab === "function" ? canPopOutTab(menuTab) === true : true);
  const menuEntries = menuTab ? unifiedTabContextMenuItems({
    tab: menuTab,
    index: menuIndex,
    count: tabs.length,
    previewTabs,
    fileEntries: menuTab.kind === "file" && fileMenu
      ? fileMenu.entries(menuTab.path, { surface: "file_tab", unavailable: menuTab.unavailable })
      : [],
    canFind: menuTab.kind === "file" && typeof onFindInFile === "function" && !menuTab.unavailable,
    canReload: menuTab.kind === "file" && typeof onReloadFile === "function",
    reloading: menuTab.kind === "file" && reloadingPath === menuTab.path,
    canReorder: typeof onReorder === "function",
    canMoveTo: typeof onMoveToEdge === "function",
    canPopOut: canPopOutMenuTab,
  }) : [];

  const openContextMenu = (event, tab) => {
    event.preventDefault();
    event.stopPropagation();
    const anchor = tabElementForId(strip, tab.id) ?? event.currentTarget;
    setContextMenu({ id: tab.id, anchor });
  };

  const selectMenuItem = (item) => {
    if (!menuTab) return;
    const tab = menuTab;
    setContextMenu(null);
    if (item.action === "close") onClose?.(tab);
    else if (item.action === "close-others") onCloseOthers?.(tab);
    else if (item.action === "close-all") onCloseAll?.();
    else if (item.action === "keep" && tab.kind === "file") onKeep?.(tab.path);
    else if (item.action === "find-in-file" && tab.kind === "file") onFindInFile?.(tab.path);
    else if (item.action === "reload-file" && tab.kind === "file") onReloadFile?.(tab.path);
    else if (item.action === "reorder") onReorder?.(tab.id, item.toIndex);
    else if (item.action === "move-to") onMoveToEdge?.(item.edge, tab);
    else if (item.action === "open-in-new-window") {
      if (typeof canPopOutTab !== "function" || canPopOutTab(tab) === true) onPopOut?.(tab);
    }
    else if (tab.kind === "file") fileMenu?.select(item, tab.path);
  };

  const handleKeyDown = (event, tab, index) => {
    if (onReorder && event.shiftKey && (event.ctrlKey || event.metaKey) && (event.key === "ArrowLeft" || event.key === "ArrowRight")) {
      event.preventDefault();
      const delta = event.key === (direction === "rtl" ? "ArrowRight" : "ArrowLeft") ? -1 : 1;
      onReorder(tab.id, index + delta);
      return;
    }
    if ((event.key === "Delete" || event.key === "Backspace") && !event.ctrlKey && !event.metaKey && !event.altKey && tab.closable !== false) {
      event.preventDefault();
      onClose?.(tab);
    }
  };

  return (
    <div className="sut-bar" data-unified-tab-bar="" role="toolbar" aria-label={t("Open tabs")}>
      {leading}
      <div ref={strip} className="sut-strip" role="tablist" aria-label={t("Open tabs")}>
        {tabs.map((tab, index) => {
          const selected = tab.id === activeId;
          return (
            <div
              key={tab.id}
              data-unified-tab-id={tab.id}
              data-unified-tab-kind={tab.kind}
              data-selected={selected ? "" : undefined}
              data-preview={tab.preview ? "" : undefined}
              data-deleted={tab.deleted ? "" : undefined}
              data-dragging={dragId === tab.id ? "" : undefined}
              className="sut-tab"
              draggable={!!onReorder}
              onDragStart={(event) => {
                if (!onReorder || event.target.closest?.(".sut-tab-close")) {
                  event.preventDefault();
                  return;
                }
                setDragId(tab.id);
                event.dataTransfer.effectAllowed = "move";
                try { event.dataTransfer.setData("text/plain", tab.id); } catch { /* noop */ }
              }}
              onDragOver={(event) => {
                if (!onReorder || !dragId || dragId === tab.id) return;
                event.preventDefault();
                event.dataTransfer.dropEffect = "move";
              }}
              onDrop={(event) => {
                if (!onReorder || !dragId || dragId === tab.id) return;
                event.preventDefault();
                onReorder(dragId, index);
                setDragId(null);
              }}
              onDragEnd={() => setDragId(null)}
              onContextMenu={(event) => openContextMenu(event, tab)}
              onMouseDown={(event) => {
                if (event.button === 1 && tab.closable !== false) event.preventDefault();
              }}
              onAuxClick={(event) => {
                if (event.button === 1 && tab.closable !== false) {
                  event.preventDefault();
                  onClose?.(tab);
                }
              }}
              onDoubleClick={() => {
                if (tab.kind === "file" && tab.preview) onKeep?.(tab.path);
              }}
            >
              <button
                type="button"
                role="tab"
                aria-selected={selected}
                tabIndex={selected ? 0 : -1}
                className="sut-tab-trigger"
                title={tab.relativePath ?? tab.label}
                onClick={() => onActivate?.(tab)}
                onKeyDown={(event) => handleKeyDown(event, tab, index)}
              >
                {tab.icon && <span className="sut-tab-icon" aria-hidden="true"><CdsIcon name={tab.icon} /></span>}
                <span className="sut-tab-label">{tab.label}</span>
              </button>
              {tab.closable !== false && onClose && (
                <button
                  type="button"
                  className="sut-tab-close"
                  aria-label={t("Close tab")}
                  tabIndex={-1}
                  draggable={false}
                  onDragStart={(event) => {
                    event.preventDefault();
                    event.stopPropagation();
                  }}
                  onClick={(event) => {
                    event.stopPropagation();
                    onClose(tab);
                  }}
                >
                  <CdsIcon name="X" size="sm" />
                </button>
              )}
            </div>
          );
        })}

        {onCreateTab && createItems.length > 0 && (
          <CdsDropdown.Root>
            <CdsDropdown.Trigger render={
              <CdsButton variant="ghost" iconOnly icon="Add" aria-label={t("New tab")} tooltip={t("New tab")}
                className="sut-add-btn" data-unified-tab-add="" />
            } />
            <CdsDropdown.Popup side="bottom" align="start" sideOffset={4}>
              {createItems.map((item) => (
                <CdsDropdown.Item key={item.kind} icon={item.icon} onClick={() => onCreateTab(item.kind)}>
                  {item.label}
                </CdsDropdown.Item>
              ))}
            </CdsDropdown.Popup>
          </CdsDropdown.Root>
        )}
      </div>

      <div className="sut-controls">
        {trailing}
        {onToggleExpand && (
          <CdsTooltip content={expanded ? t("Collapse") : t("Expand")} side="bottom">
            <CdsButton variant="ghost" iconOnly icon={expanded ? "Collapse" : "Expand"}
              aria-label={expanded ? t("Collapse") : t("Expand")} data-unified-expand="" onClick={onToggleExpand} />
          </CdsTooltip>
        )}
        {onTogglePanel && (
          <CdsTooltip content={t("Close")} side="bottom">
            <CdsButton variant="ghost" iconOnly icon="SidebarRight"
              aria-label={t("Close")} data-unified-panel-toggle="" onClick={onTogglePanel} />
          </CdsTooltip>
        )}
      </div>

      <CdsDropdown.Root open={!!menuTab} onOpenChange={(open) => { if (!open) setContextMenu(null); }}>
        {menuTab && menuEntries.length > 0 && (
          <CdsDropdown.Popup anchor={contextMenu.anchor} side="bottom" align="start" onContextMenu={(event) => event.preventDefault()}>
            <SourceFileTabMenuItems entries={menuEntries} onSelect={selectMenuItem} />
          </CdsDropdown.Popup>
        )}
      </CdsDropdown.Root>
    </div>
  );
}
