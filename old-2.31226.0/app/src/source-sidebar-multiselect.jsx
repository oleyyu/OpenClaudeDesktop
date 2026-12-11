import React, { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { t, tn } from "../electron/i18n/index.mjs";
import { Icon } from "./icons";
import { openSessionLast } from "./sidebar-bulk-model.mjs";
import { coreEngine } from "./session-engine-model.mjs";
import { SourceConfirmDialog, deleteConfirmCopy } from "./source-sidebar.jsx";
import { useDialogRetention } from "./source-dialog.jsx";
import { useSourceToasts } from "./source-toast.jsx";
import {
  LONG_PRESS_MS,
  collectVisibleRowKeys,
  computeBulkBarState,
  extractSelectedSessionIds,
  findSelectableRow,
  isInteractiveRowSubtarget,
  longPressMoved,
  longPressMultiSelectStore,
  parseSessionRowKey,
  pointInRect,
  sidebarRowSelectionStore,
} from "./sidebar-longpress-multiselect-model.mjs";
import "./source-sidebar-multiselect.css";

const SIDEBAR_SELECTOR = "aside.dframe-sidebar";
const OUTSIDE_SAFE_SELECTOR = [
  SIDEBAR_SELECTOR,
  "[data-cds-portal]",
  "[data-radix-popper-content-wrapper]",
  '[role="menu"]',
  '[role="listbox"]',
  '[role="dialog"]',
  '[role="alertdialog"]',
  "[data-sonner-toast]",
].join(", ");
const NAV_EXIT_SELECTOR = ".source-sidebar-nav-row, .df-search-field, [data-row-nav], [data-sidebar-home-link]";
// A text field in the sidebar (a row's inline rename) handles its own Escape before multi-select does.
const TEXT_FIELD_SELECTOR = 'input, textarea, [contenteditable]:not([contenteditable="false"])';

const readSelection = () => sidebarRowSelectionStore.getState();
const readMultiSelect = () => longPressMultiSelectStore.getState();

function domainForRow(rowElement, fallback = "") {
  return rowElement?.closest?.("[data-select-domain]")?.getAttribute("data-select-domain") || fallback;
}

function measureBarPlacement(aside) {
  if (!aside || !aside.isConnected) return null;
  const body = aside.querySelector(".dframe-sidebar-body") ?? aside;
  const bodyRect = body.getBoundingClientRect();
  const scrollBox = aside.querySelector(".df-nav-scroll-box, .dframe-nav-scroll, .source-session-list")?.getBoundingClientRect();
  const footer = aside.querySelector(".df-bottom-tray")?.getBoundingClientRect();
  const inset = 8;
  const width = Math.max(180, Math.round(bodyRect.width - inset * 2));
  const left = Math.round(bodyRect.left + inset);
  const bottom = footer
    ? Math.max(10, Math.round(globalThis.innerHeight - footer.top + 8))
    : Math.max(10, Math.round(globalThis.innerHeight - (scrollBox?.bottom ?? bodyRect.bottom) + 8));
  return { left, width, bottom };
}

function syncSidebarRowAttributes(aside, active, selectedKeys) {
  if (!aside) return;
  if (active) {
    aside.setAttribute("data-long-press-multiselect", "true");
    for (const node of aside.querySelectorAll("[data-source-session-id], [data-row-key]")) {
      const row = findSelectableRow(node, aside);
      if (!row || row.element !== node) {
        node.removeAttribute("data-lp-selectable");
        node.removeAttribute("data-lp-selected");
        continue;
      }
      node.setAttribute("data-lp-selectable", "true");
      node.setAttribute("data-lp-selected", selectedKeys.has(row.rowKey) ? "true" : "false");
    }
  } else {
    aside.removeAttribute("data-long-press-multiselect");
    for (const node of aside.querySelectorAll("[data-lp-selectable], [data-lp-selected]")) {
      node.removeAttribute("data-lp-selectable");
      node.removeAttribute("data-lp-selected");
    }
  }
}

async function mapConcurrent(items, limit, task) {
  const results = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const index = next++;
      try { results[index] = { status: "fulfilled", value: await task(items[index]) }; }
      catch (reason) { results[index] = { status: "rejected", reason }; }
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

export function SidebarLongPressMultiSelect({
  enabled = true,
  collapsed = false,
  mode = "code",
  sessions = [],
  sessionMetadata = {},
  current = null,
  engine = "codex",
  onSessionAction,
  onConfirmDelete,
  isPinned,
}) {
  const selection = useSyncExternalStore(sidebarRowSelectionStore.subscribe, readSelection, readSelection);
  const multiSelect = useSyncExternalStore(longPressMultiSelectStore.subscribe, readMultiSelect, readMultiSelect);
  const active = enabled && !collapsed && multiSelect.active;

  const toasts = useSourceToasts();

  const [asideEl, setAsideEl] = useState(null);
  const [placement, setPlacement] = useState(null);
  const [runningBulk, setRunningBulk] = useState(false);
  const [confirm, setConfirm] = useState(null);
  const shownConfirm = useDialogRetention(confirm);

  const pressRef = useRef(null);
  const justTriggeredRef = useRef(null);
  const suppressClickRef = useRef(null);
  const intentionalClearRef = useRef(false);

  const exitMultiSelect = useCallback(() => {
    intentionalClearRef.current = true;
    longPressMultiSelectStore.exit();
    sidebarRowSelectionStore.clear();
  }, []);

  // Exit when sidebar collapses, disables, or mode changes.
  useEffect(() => {
    if (!enabled || collapsed) {
      if (longPressMultiSelectStore.isActive()) exitMultiSelect();
      return;
    }
    const currentMode = longPressMultiSelectStore.getState();
    if (currentMode.active && currentMode.mode && currentMode.mode !== mode) {
      exitMultiSelect();
    }
  }, [enabled, collapsed, mode, exitMultiSelect]);

  // Locate aside element when mounted or active.
  useEffect(() => {
    if (!enabled || collapsed) {
      setAsideEl(null);
      return undefined;
    }
    const el = document.querySelector(SIDEBAR_SELECTOR);
    if (el) setAsideEl(el);
    return undefined;
  }, [enabled, collapsed, active, mode]);

  // Keep row selection attributes and floating bar geometry synced.
  useEffect(() => {
    const aside = asideEl ?? document.querySelector(SIDEBAR_SELECTOR);
    if (!aside) return undefined;
    syncSidebarRowAttributes(aside, active, selection.selectedKeys);
    if (!active) return () => syncSidebarRowAttributes(aside, false, new Set());

    const updatePlace = () => setPlacement(measureBarPlacement(aside));
    updatePlace();

    const observer = typeof MutationObserver !== "undefined"
      ? new MutationObserver(() => {
          syncSidebarRowAttributes(aside, true, sidebarRowSelectionStore.getState().selectedKeys);
        })
      : null;
    observer?.observe(aside, { childList: true, subtree: true });

    const resizeObserver = typeof ResizeObserver !== "undefined" ? new ResizeObserver(updatePlace) : null;
    resizeObserver?.observe(aside);
    window.addEventListener("resize", updatePlace);

    return () => {
      observer?.disconnect();
      resizeObserver?.disconnect();
      window.removeEventListener("resize", updatePlace);
      syncSidebarRowAttributes(aside, false, new Set());
    };
  }, [asideEl, active, selection.selectedKeys, sessions]);

  // Long-press + multi-select pointer/click/keyboard interception.
  useEffect(() => {
    if (!enabled || collapsed) return undefined;

    const clearPress = () => {
      if (pressRef.current?.timer) clearTimeout(pressRef.current.timer);
      pressRef.current = null;
    };

    const onPointerDown = (event) => {
      suppressClickRef.current = null;
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
      const aside = document.querySelector(SIDEBAR_SELECTOR);
      const target = event.target;
      if (!aside || !(target instanceof Element)) return;

      if (!aside.contains(target)) {
        if (longPressMultiSelectStore.isActive() && !target.closest(OUTSIDE_SAFE_SELECTOR)) {
          exitMultiSelect();
        }
        return;
      }

      if (target.closest("[data-multiselect-bar]")) return;

      // Navigating to New / Search / Destinations exits multi-select mode cleanly.
      if (longPressMultiSelectStore.isActive() && target.closest(NAV_EXIT_SELECTOR)) {
        exitMultiSelect();
        return;
      }

      if (isInteractiveRowSubtarget(target)) return;

      const row = findSelectableRow(target, aside);
      if (!row) return;

      clearPress();
      const pointerId = event.pointerId;
      const startX = event.clientX;
      const startY = event.clientY;
      const domain = domainForRow(row.element, mode);

      const timer = setTimeout(() => {
        if (!pressRef.current || pressRef.current.pointerId !== pointerId) return;
        pressRef.current = null;
        // The press already became a row drag (source-sidebar-drag.jsx): no multi-select on top of it.
        if (document.documentElement.hasAttribute("data-sidebar-row-dragging")) return;
        justTriggeredRef.current = { pointerId, rowKey: row.rowKey };
        intentionalClearRef.current = false;

        const wasActive = longPressMultiSelectStore.isActive();
        longPressMultiSelectStore.enter(mode);
        setAsideEl(aside);

        if (wasActive) {
          sidebarRowSelectionStore.toggle(row.rowKey, domain);
        } else {
          sidebarRowSelectionStore.setState({
            selectedKeys: new Set([row.rowKey]),
            anchorKey: row.rowKey,
            anchorDomain: domain,
          });
        }
      }, LONG_PRESS_MS);

      pressRef.current = { pointerId, x: startX, y: startY, element: row.element, timer };
    };

    const onPointerMove = (event) => {
      if (justTriggeredRef.current?.pointerId === event.pointerId) {
        event.stopPropagation();
        return;
      }
      const press = pressRef.current;
      if (!press || event.pointerId !== press.pointerId) return;
      if (longPressMoved(press, { x: event.clientX, y: event.clientY })) {
        clearPress();
      }
    };

    // A list that scrolls under a held press sends no pointermove: a wheel / trackpad scroll over the sidebar cancels
    // the press, and so does any scroll that carries the pressed row out from under the pointer.
    const onWheel = (event) => {
      if (!pressRef.current) return;
      const aside = document.querySelector(SIDEBAR_SELECTOR);
      if (aside && event.target instanceof Node && aside.contains(event.target)) clearPress();
    };
    const onScroll = (event) => {
      const press = pressRef.current;
      if (!press?.element || typeof event.target?.contains !== "function" || !event.target.contains(press.element)) return;
      if (!press.element.isConnected || !pointInRect(press, press.element.getBoundingClientRect())) clearPress();
    };

    const finishPointer = (event) => {
      if (pressRef.current?.pointerId === event.pointerId) clearPress();
      if (justTriggeredRef.current?.pointerId === event.pointerId) {
        suppressClickRef.current = { rowKey: justTriggeredRef.current.rowKey, until: Date.now() + 400 };
        justTriggeredRef.current = null;
      }
    };

    const onClickCapture = (event) => {
      const suppress = suppressClickRef.current;
      const aside = document.querySelector(SIDEBAR_SELECTOR);
      const target = event.target;
      const row = aside && target instanceof Element ? findSelectableRow(target, aside) : null;
      if (suppress && Date.now() <= suppress.until && row?.rowKey === suppress.rowKey) {
        suppressClickRef.current = null;
        event.preventDefault();
        event.stopPropagation();
        event.stopImmediatePropagation?.();
        return;
      }
      suppressClickRef.current = null;
      if (!longPressMultiSelectStore.isActive()) return;
      if (!aside || !(target instanceof Element) || !aside.contains(target)) return;
      if (target.closest("[data-multiselect-bar]") || isInteractiveRowSubtarget(target)) return;
      if (!row) return;

      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation?.();
      intentionalClearRef.current = false;

      const domain = domainForRow(row.element, mode);
      const store = sidebarRowSelectionStore.getState();
      if (event.shiftKey && store.anchorKey) {
        sidebarRowSelectionStore.selectRange(store.anchorKey, row.rowKey, collectVisibleRowKeys(aside), domain);
      } else {
        sidebarRowSelectionStore.toggle(row.rowKey, domain);
      }
    };

    const onKeyDown = (event) => {
      if (event.key !== "Escape" || !longPressMultiSelectStore.isActive()) return;
      if (document.querySelector('[role="dialog"], [role="alertdialog"], [role="menu"]')) return;
      const aside = document.querySelector(SIDEBAR_SELECTOR);
      const target = event.target;
      if (aside && target instanceof Element && aside.contains(target) && target.closest(TEXT_FIELD_SELECTOR)) return;
      event.preventDefault();
      event.stopPropagation();
      exitMultiSelect();
    };

    window.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("pointermove", onPointerMove, true);
    window.addEventListener("pointerup", finishPointer, true);
    window.addEventListener("pointercancel", finishPointer, true);
    window.addEventListener("click", onClickCapture, true);
    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("blur", clearPress);
    window.addEventListener("wheel", onWheel, { capture: true, passive: true });
    window.addEventListener("scroll", onScroll, true);
    return () => {
      clearPress();
      justTriggeredRef.current = null;
      suppressClickRef.current = null;
      window.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("pointermove", onPointerMove, true);
      window.removeEventListener("pointerup", finishPointer, true);
      window.removeEventListener("pointercancel", finishPointer, true);
      window.removeEventListener("click", onClickCapture, true);
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("blur", clearPress);
      window.removeEventListener("wheel", onWheel, { capture: true });
      window.removeEventListener("scroll", onScroll, true);
    };
  }, [enabled, collapsed, mode, exitMultiSelect]);

  const sessionsById = useMemo(() => new Map((sessions ?? []).map((session) => [session.id, session])), [sessions]);

  // Prune deleted/removed sessions while multi-select is active.
  useEffect(() => {
    if (!active) return;
    const keys = sidebarRowSelectionStore.getState().selectedKeys;
    let changed = false;
    const kept = new Set();
    for (const key of keys) {
      const parsed = parseSessionRowKey(key, { kind: mode });
      if (parsed && sessionsById.has(parsed.id)) kept.add(key);
      else changed = true;
    }
    if (changed) {
      if (kept.size === 0) intentionalClearRef.current = true;
      sidebarRowSelectionStore.setState({ selectedKeys: kept });
    }
  }, [active, sessionsById, mode]);

  const selectedIds = useMemo(() => extractSelectedSessionIds(selection.selectedKeys, { kind: mode }), [selection.selectedKeys, mode]);
  // main.jsx passes boot.core (an object) when connected, else the engine id: other cores' rows are compared by id.
  const runningCore = typeof engine === "string" ? engine : coreEngine(engine);
  const bulk = useMemo(
    () => computeBulkBarState({ selectedIds, sessionsById, sessionMetadata, mode, isPinned, engine: runningCore }),
    [selectedIds, sessionsById, sessionMetadata, mode, isPinned, runningCore],
  );

  const visibleRowKeys = active ? collectVisibleRowKeys(asideEl ?? document.querySelector(SIDEBAR_SELECTOR)) : [];
  const allVisibleSelected = visibleRowKeys.length > 0 && visibleRowKeys.every((key) => selection.selectedKeys.has(key));

  const toggleSelectAll = () => {
    const aside = asideEl ?? document.querySelector(SIDEBAR_SELECTOR);
    const keys = collectVisibleRowKeys(aside);
    if (keys.length > 0 && keys.every((key) => selection.selectedKeys.has(key))) {
      intentionalClearRef.current = true;
      sidebarRowSelectionStore.clear();
    } else {
      intentionalClearRef.current = false;
      sidebarRowSelectionStore.setState({ selectedKeys: new Set(keys), anchorKey: keys[0] ?? null, anchorDomain: mode });
    }
  };

  const notify = (message, options) => toasts?.add?.(message, options);

  const runAction = async (action, targets) => {
    if (!onSessionAction || !targets?.length || runningBulk) return;
    setRunningBulk(true);
    try {
      const ordered = openSessionLast(targets, current);
      const rowPayload = action === "archive" || action === "delete" ? { nestedSettled: true } : undefined;
      const results = await mapConcurrent(ordered, 8, (session) => onSessionAction(action, session, rowPayload));
      const done = results.filter((result) => result.status === "fulfilled" && result.value !== false).length;
      const failed = results.filter((result) => result.status === "rejected").length;
      if (action === "archive" && done > 0) {
        notify(tn(done, "Archived {count} session", "Archived {count} sessions"), { variant: "neutral", key: "group-bulk-archive", timeout: 3000 });
      } else if (action === "unarchive" && done > 0) {
        notify(tn(done, "Unarchived {count} session", "Unarchived {count} sessions"), { variant: "neutral", key: "group-bulk-unarchive", timeout: 3000 });
      } else if (action === "delete" && done > 0) {
        notify(tn(done, "Deleted {count} session", "Deleted {count} sessions"), { variant: "neutral", key: "group-bulk-delete", timeout: 3000 });
      } else if (action === "pin" && done > 0) {
        notify(tn(done, "Pinned {count} session", "Pinned {count} sessions"), { variant: "neutral", key: "group-bulk-pin", timeout: 3000 });
      } else if (action === "unpin" && done > 0) {
        notify(tn(done, "Unpinned {count} session", "Unpinned {count} sessions"), { variant: "neutral", key: "group-bulk-unpin", timeout: 3000 });
      } else if (action === "mark-read" && done > 0) {
        notify(t("Marked {count} as read", { count: done }), { variant: "neutral", key: "group-bulk-read", timeout: 3000 });
      } else if (action === "mark-unread" && done > 0) {
        notify(t("Marked {count} as unread", { count: done }), { variant: "neutral", key: "group-bulk-unread", timeout: 3000 });
      }
      if (failed > 0) {
        const message = action === "archive"
          ? tn(failed, "{count} session couldn’t be archived. Try again.", "{count} sessions couldn’t be archived. Try again.")
          : action === "unarchive"
            ? tn(failed, "{count} session couldn’t be unarchived. Try again.", "{count} sessions couldn’t be unarchived. Try again.")
            : action === "delete"
              ? tn(failed, "{count} session couldn’t be deleted. Try again.", "{count} sessions couldn’t be deleted. Try again.")
              : results.find((result) => result.status === "rejected")?.reason?.message || t("Something went wrong. Try again in a moment.");
        notify(message, { variant: "danger" });
      }
      exitMultiSelect();
    } finally {
      setRunningBulk(false);
    }
  };

  const handleDeleteClick = () => {
    const targets = bulk.deleteAction?.targets ?? [];
    if (!targets.length) return;
    if (targets.length === 1 && onConfirmDelete) {
      exitMultiSelect();
      onConfirmDelete(targets[0]);
      return;
    }
    setConfirm({
      ...deleteConfirmCopy(targets, { engine, chat: mode === "chat" }),
      onConfirm: () => runAction("delete", targets),
    });
  };

  const targetAside = asideEl && asideEl.isConnected ? asideEl : null;

  return (
    <>
      {active && targetAside && placement && createPortal(
        <div
          className="slp-bar cds-root"
          data-multiselect-bar=""
          data-kind="multiselect-bar"
          role="region"
          aria-label={t("Bulk actions")}
          style={{ left: placement.left, width: placement.width, bottom: placement.bottom }}
        >
          <div className="slp-bar-head">
            <span className="slp-bar-count">{t("{count} selected", { count: bulk.count })}</span>
            <div className="slp-bar-meta-actions">
              <button
                type="button"
                className="slp-meta-btn"
                disabled={runningBulk || visibleRowKeys.length === 0}
                onClick={toggleSelectAll}
              >
                {allVisibleSelected ? t("Deselect all") : t("Select all")}
              </button>
              <button
                type="button"
                className="slp-meta-btn slp-meta-btn-icon"
                aria-label={t("Done")}
                title={t("Done")}
                onClick={exitMultiSelect}
              >
                <Icon name="X" size={14} />
              </button>
            </div>
          </div>

          <div className="slp-bar-actions">
            {bulk.pinAction ? (
              <button
                type="button"
                className="slp-action-btn"
                disabled={runningBulk}
                title={bulk.pinAction.action === "pin" ? t("Pin") : t("Unpin")}
                onClick={() => void runAction(bulk.pinAction.action, bulk.pinAction.targets)}
              >
                <Icon name={bulk.pinAction.action === "pin" ? "Pin" : "PinSlash"} size={14} />
                <span className="slp-action-label">{bulk.pinAction.action === "pin" ? t("Pin") : t("Unpin")}</span>
              </button>
            ) : (
              <button type="button" className="slp-action-btn" disabled title={t("Pin")}>
                <Icon name="Pin" size={14} />
                <span className="slp-action-label">{t("Pin")}</span>
              </button>
            )}

            <button
              type="button"
              className="slp-action-btn"
              disabled={runningBulk || !bulk.readAction}
              title={bulk.readAction?.action === "mark-read" ? t("Mark as read") : t("Mark as unread")}
              onClick={() => bulk.readAction && void runAction(bulk.readAction.action, bulk.readAction.targets)}
            >
              <Icon name={bulk.readAction?.action === "mark-read" ? "Eye" : "EyeSlash"} size={14} />
              <span className="slp-action-label">{bulk.readAction?.action === "mark-read" ? t("Mark read") : t("Mark unread")}</span>
            </button>

            {bulk.archiveAction && (
              <button
                type="button"
                className="slp-action-btn"
                disabled={runningBulk}
                title={bulk.archiveAction.action === "archive" ? t("Archive") : t("Unarchive")}
                onClick={() => void runAction(bulk.archiveAction.action, bulk.archiveAction.targets)}
              >
                <Icon name="Archive" size={14} />
                <span className="slp-action-label">{bulk.archiveAction.action === "archive" ? t("Archive") : t("Unarchive")}</span>
              </button>
            )}

            <button
              type="button"
              className="slp-action-btn slp-danger"
              disabled={runningBulk || !bulk.deleteAction}
              title={t("Delete")}
              onClick={handleDeleteClick}
            >
              <Icon name="Trash" size={14} />
              <span className="slp-action-label">{t("Delete")}</span>
            </button>
          </div>
        </div>,
        targetAside,
      )}
      {shownConfirm.value && (
        <SourceConfirmDialog
          key={`lp-confirm-${shownConfirm.key}`}
          open={shownConfirm.open}
          onExited={shownConfirm.onExited}
          title={shownConfirm.value.title}
          body={shownConfirm.value.body}
          confirmLabel={shownConfirm.value.confirmLabel}
          danger={shownConfirm.value.danger}
          onConfirm={shownConfirm.value.onConfirm}
          onClose={() => setConfirm(null)}
        />
      )}
    </>
  );
}
