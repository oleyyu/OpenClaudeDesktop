import React, { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { t } from "../electron/i18n/index.mjs";
import { Icon } from "./icons";
import { XS as codeRowSelection } from "./generated/code-current-v4/chunk-shared-6.mjs";
import { sidebarListMessages } from "./generated/sessions-page/pure-shared-78.mjs";
import { runBulkSessions } from "./sidebar-bulk-model.mjs";
import { sessionArchived } from "./sidebar-model";
import { useStartIntl } from "./source-code-start-adapters.jsx";
import { SourceConfirmDialog, deleteConfirmCopy } from "./source-sidebar.jsx";
import { useDialogRetention } from "./source-dialog.jsx";
import { useSourceToasts } from "./source-toast.jsx";
import {
  LONG_PRESS_MOVE_TOLERANCE,
  LONG_PRESS_MS,
  collectVisibleRowKeys,
  computeBulkBarState,
  extractSelectedSessionIds,
  findSelectableRow,
  isCloudSession,
  isInteractiveRowSubtarget,
  longPressMultiSelectStore,
  parseSessionRowKey,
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

const readSelection = () => codeRowSelection.getState();
const readMultiSelect = () => longPressMultiSelectStore.getState();

function domainForRow(rowElement, fallback = "") {
  return rowElement?.closest?.("[data-select-domain]")?.getAttribute("data-select-domain") || fallback;
}

function measureBarPlacement(aside) {
  if (!aside || !aside.isConnected) return null;
  const body = aside.querySelector(".dframe-sidebar-body") ?? aside;
  const bodyRect = body.getBoundingClientRect();
  const scrollBox = aside.querySelector(".df-nav-scroll-box, .dframe-nav-scroll")?.getBoundingClientRect();
  const footer = aside.querySelector(".df-bottom-tray")?.getBoundingClientRect();
  const inset = 8;
  const maxWidth = Math.max(180, Math.round(bodyRect.width - inset * 2));
  const left = Math.round(scrollBox ? Math.max(bodyRect.left + inset, scrollBox.left) : bodyRect.left + inset);
  const width = Math.max(180, Math.min(maxWidth, Math.round(scrollBox?.width ?? maxWidth)));
  const bottom = footer
    ? Math.max(10, Math.round(globalThis.innerHeight - footer.top + 8))
    : Math.max(10, Math.round(globalThis.innerHeight - (scrollBox?.bottom ?? bodyRect.bottom) + 8));
  return { left, width, bottom };
}

function syncSidebarRowAttributes(aside, active, selectedKeys) {
  if (!aside) return;
  if (active) {
    aside.setAttribute("data-long-press-multiselect", "true");
    for (const node of aside.querySelectorAll("[data-row-key]")) {
      const rowKey = node.getAttribute("data-row-key") ?? "";
      const row = findSelectableRow(node, aside);
      if (!row) {
        node.removeAttribute("data-lp-selectable");
        node.removeAttribute("data-lp-selected");
        continue;
      }
      node.setAttribute("data-lp-selectable", "true");
      node.setAttribute("data-lp-selected", selectedKeys.has(rowKey) ? "true" : "false");
    }
  } else {
    aside.removeAttribute("data-long-press-multiselect");
    for (const node of aside.querySelectorAll("[data-lp-selectable], [data-lp-selected]")) {
      node.removeAttribute("data-lp-selectable");
      node.removeAttribute("data-lp-selected");
    }
  }
}

function cloudCloseConfirmCopy(targets) {
  const count = targets.length;
  return count === 1
    ? {
        title: t("Close cloud session?"),
        body: t("This cloud session is still working or waiting for your input. Closing it will stop the remote agent."),
        confirmLabel: t("Close session"),
        danger: true,
        initialFocus: "cancel",
      }
    : {
        title: t("Close {count} cloud sessions?", { count }),
        body: t("Active remote agents in these cloud sessions will be stopped."),
        confirmLabel: t("Close sessions"),
        danger: true,
        initialFocus: "cancel",
      };
}

export function SidebarLongPressMultiSelect({
  enabled = true,
  collapsed = false,
  mode = "code",
  sessions = [],
  sessionMetadata = {},
  onSessionAction,
  onConfirmDelete,
  isPinned,
  isUnread = null,
}) {
  const selection = useSyncExternalStore(codeRowSelection.subscribe, readSelection, readSelection);
  const multiSelect = useSyncExternalStore(longPressMultiSelectStore.subscribe, readMultiSelect, readMultiSelect);
  const active = enabled && !collapsed && multiSelect.active;

  const toasts = useSourceToasts();
  const intl = useStartIntl();

  const [asideEl, setAsideEl] = useState(null);
  const [placement, setPlacement] = useState(null);
  const [runningBulk, setRunningBulk] = useState(false);
  const [confirm, setConfirm] = useState(null);
  const shownConfirm = useDialogRetention(confirm);

  const pressRef = useRef(null);
  const justTriggeredRef = useRef(null);
  const suppressClickRef = useRef(null);
  const intentionalClearRef = useRef(false);
  const lastSelectionRef = useRef({ keys: new Set(), anchorKey: null, anchorDomain: "" });

  const exitMultiSelect = useCallback(() => {
    intentionalClearRef.current = true;
    lastSelectionRef.current = { keys: new Set(), anchorKey: null, anchorDomain: "" };
    longPressMultiSelectStore.exit();
    codeRowSelection.getState().clear();
  }, []);

  // Track non-empty selection while active so Chat/Cowork single-row "..." menu warmup cannot wipe it out.
  useEffect(() => {
    if (!active) return;
    if (selection.selectedKeys.size > 0) {
      lastSelectionRef.current = {
        keys: new Set(selection.selectedKeys),
        anchorKey: selection.anchorKey,
        anchorDomain: selection.anchorDomain,
      };
      return;
    }
    if (!intentionalClearRef.current && lastSelectionRef.current.keys.size > 0) {
      const snapshot = lastSelectionRef.current;
      queueMicrotask(() => {
        if (!longPressMultiSelectStore.isActive() || intentionalClearRef.current) return;
        if (codeRowSelection.getState().selectedKeys.size === 0 && snapshot.keys.size > 0) {
          codeRowSelection.setState({
            selectedKeys: new Set(snapshot.keys),
            anchorKey: snapshot.anchorKey,
            anchorDomain: snapshot.anchorDomain,
          });
        }
      });
    }
  }, [active, selection]);

  // Exit when sidebar collapses, disables, or mode changes.
  useEffect(() => {
    if (!enabled || collapsed) {
      if (longPressMultiSelectStore.isActive()) exitMultiSelect();
      return;
    }
    const current = longPressMultiSelectStore.getState();
    if (current.active && current.mode && current.mode !== mode) {
      exitMultiSelect();
    }
  }, [enabled, collapsed, mode, exitMultiSelect]);

  // Locate aside element and keep selection attributes + bar placement synced.
  useEffect(() => {
    if (!enabled || collapsed) {
      setAsideEl(null);
      return undefined;
    }
    const findAside = () => document.querySelector(SIDEBAR_SELECTOR);
    const el = findAside();
    if (el) setAsideEl(el);
    if (active) return undefined;
    return undefined;
  }, [enabled, collapsed, active, mode]);

  useEffect(() => {
    const aside = asideEl ?? document.querySelector(SIDEBAR_SELECTOR);
    if (!aside) return undefined;
    syncSidebarRowAttributes(aside, active, selection.selectedKeys);
    if (!active) return () => syncSidebarRowAttributes(aside, false, new Set());

    const updatePlace = () => setPlacement(measureBarPlacement(aside));
    updatePlace();

    const observer = typeof MutationObserver !== "undefined"
      ? new MutationObserver(() => {
          syncSidebarRowAttributes(aside, true, codeRowSelection.getState().selectedKeys);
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
      if (longPressMultiSelectStore.isActive() && target.closest("[data-row-nav], .df-search-field, [data-sidebar-home-link]")) {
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
        justTriggeredRef.current = { pointerId, rowKey: row.rowKey };
        intentionalClearRef.current = false;

        const wasActive = longPressMultiSelectStore.isActive();
        longPressMultiSelectStore.enter(mode);
        setAsideEl(aside);

        if (wasActive) {
          codeRowSelection.getState().toggle(row.rowKey, domain);
        } else {
          codeRowSelection.setState({
            selectedKeys: new Set([row.rowKey]),
            anchorKey: row.rowKey,
            anchorDomain: domain,
          });
        }
      }, LONG_PRESS_MS);

      pressRef.current = { pointerId, x: startX, y: startY, timer };
    };

    const onPointerMove = (event) => {
      if (justTriggeredRef.current?.pointerId === event.pointerId) {
        event.stopPropagation();
        return;
      }
      const press = pressRef.current;
      if (!press || event.pointerId !== press.pointerId) return;
      if (Math.hypot(event.clientX - press.x, event.clientY - press.y) >= LONG_PRESS_MOVE_TOLERANCE) {
        clearPress();
      }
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
      const store = codeRowSelection.getState();
      if (event.shiftKey && store.anchorKey) {
        store.selectRange(store.anchorKey, row.rowKey, collectVisibleRowKeys(aside), domain);
      } else {
        store.toggle(row.rowKey, domain);
      }
    };

    const onKeyDown = (event) => {
      if (event.key !== "Escape" || !longPressMultiSelectStore.isActive()) return;
      if (document.querySelector('[role="dialog"], [role="alertdialog"], [role="menu"]')) return;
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
    };
  }, [enabled, collapsed, mode, exitMultiSelect]);

  const sessionsById = useMemo(() => new Map((sessions ?? []).map((session) => [session.id, session])), [sessions]);

  // Prune deleted/removed sessions while multi-select is active.
  useEffect(() => {
    if (!active) return;
    const keys = codeRowSelection.getState().selectedKeys;
    let changed = false;
    const kept = new Set();
    for (const key of keys) {
      const parsed = parseSessionRowKey(key);
      if (parsed && sessionsById.has(parsed.id)) kept.add(key);
      else changed = true;
    }
    if (changed) {
      if (kept.size === 0) intentionalClearRef.current = true;
      codeRowSelection.setState({ selectedKeys: kept });
    }
  }, [active, sessionsById]);
  const selectedIds = useMemo(() => extractSelectedSessionIds(selection.selectedKeys), [selection.selectedKeys]);
  const bulk = useMemo(
    () => computeBulkBarState({ selectedIds, sessionsById, sessionMetadata, mode, isPinned, isUnread }),
    [selectedIds, sessionsById, sessionMetadata, mode, isPinned, isUnread],
  );

  const visibleRowKeys = active ? collectVisibleRowKeys(asideEl ?? document.querySelector(SIDEBAR_SELECTOR)) : [];
  const allVisibleSelected = visibleRowKeys.length > 0 && visibleRowKeys.every((key) => selection.selectedKeys.has(key));

  const toggleSelectAll = () => {
    const aside = asideEl ?? document.querySelector(SIDEBAR_SELECTOR);
    const keys = collectVisibleRowKeys(aside);
    intentionalClearRef.current = true;
    if (keys.length > 0 && keys.every((key) => selection.selectedKeys.has(key))) {
      lastSelectionRef.current = { keys: new Set(), anchorKey: null, anchorDomain: "" };
      codeRowSelection.getState().clear();
    } else {
      intentionalClearRef.current = false;
      codeRowSelection.setState({ selectedKeys: new Set(keys), anchorKey: keys[0] ?? null, anchorDomain: mode });
    }
  };

  const notify = (message, options) => toasts?.add?.(message, options);

  const runAction = async (action, targets) => {
    if (!onSessionAction || !targets?.length || runningBulk) return;
    setRunningBulk(true);
    try {
      const { results, done, failed } = await runBulkSessions(action, targets, undefined, {
        current: null,
        run: onSessionAction,
        present: (id) => sessionsById.has(id),
        archived: (id) => sessionArchived(sessionsById.get(id)),
      });
      if (action === "archive" && done > 0) {
        notify(intl.formatMessage(sidebarListMessages.bulkArchived, { count: done }), { variant: "neutral", key: "group-bulk-archive", timeout: 3000 });
      } else if (action === "unarchive" && done > 0) {
        notify(intl.formatMessage(sidebarListMessages.bulkRestored, { count: done }), { variant: "neutral", key: "group-bulk-unarchive", timeout: 3000 });
      } else if (action === "delete" && done > 0) {
        if (targets.every(isCloudSession)) {
          notify(t(done === 1 ? "Closed {count} cloud session" : "Closed {count} cloud sessions", { count: done }), { variant: "neutral", key: "group-bulk-delete", timeout: 3000 });
        } else {
          notify(intl.formatMessage(sidebarListMessages.bulkDeleted, { count: done }), { variant: "neutral", key: "group-bulk-delete", timeout: 3000 });
        }
      } else if (action === "pin" && done > 0) {
        notify(t(done === 1 ? "Pinned {count} session" : "Pinned {count} sessions", { count: done }), { variant: "neutral", key: "group-bulk-pin", timeout: 3000 });
      } else if (action === "unpin" && done > 0) {
        notify(t(done === 1 ? "Unpinned {count} session" : "Unpinned {count} sessions", { count: done }), { variant: "neutral", key: "group-bulk-unpin", timeout: 3000 });
      } else if (action === "mark-read" && done > 0) {
        notify(t("Marked {count} as read", { count: done }), { variant: "neutral", key: "group-bulk-read", timeout: 3000 });
      } else if (action === "mark-unread" && done > 0) {
        notify(t("Marked {count} as unread", { count: done }), { variant: "neutral", key: "group-bulk-unread", timeout: 3000 });
      }
      if (failed > 0) {
        const message = action === "archive"
          ? intl.formatMessage(sidebarListMessages.bulkArchiveFailed, { count: failed })
          : action === "unarchive"
            ? intl.formatMessage(sidebarListMessages.bulkRestoreFailed, { count: failed })
            : action === "delete"
              ? intl.formatMessage(sidebarListMessages.bulkDeleteFailed, { count: failed })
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
    if (targets.length === 1) {
      const target = targets[0];
      if (isCloudSession(target)) {
        const busy = !!(target.cloudResponding || target.cloudPendingPrompt || target.liveStatus === "running" || target.liveStatus === "awaiting");
        if (busy) {
          setConfirm({
            ...cloudCloseConfirmCopy(targets),
            onConfirm: () => runAction("delete", targets),
          });
        } else {
          void runAction("delete", targets);
        }
        return;
      }
      if (onConfirmDelete) {
        exitMultiSelect();
        onConfirmDelete(target);
        return;
      }
    }
    if (bulk.deleteAction?.allCloud) {
      setConfirm({
        ...cloudCloseConfirmCopy(targets),
        onConfirm: () => runAction("delete", targets),
      });
      return;
    }
    setConfirm({
      ...deleteConfirmCopy(targets, { intl }),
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
              title={bulk.deleteAction?.allCloud ? t("Close") : t("Delete")}
              onClick={handleDeleteClick}
            >
              <Icon name={bulk.deleteAction?.allCloud ? "Disconnect" : "Trash"} size={14} />
              <span className="slp-action-label">{bulk.deleteAction?.allCloud ? t("Close") : t("Delete")}</span>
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
          initialFocus={shownConfirm.value.initialFocus}
          onConfirm={shownConfirm.value.onConfirm}
          onClose={() => setConfirm(null)}
        />
      )}
    </>
  );
}
