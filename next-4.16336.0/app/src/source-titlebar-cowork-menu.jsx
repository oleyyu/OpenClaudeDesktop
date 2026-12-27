// U-ALL-FIX-1126 new item 6 (analysis/chat-cowork-1to1-20261126/DECISIONS.md, "Cowork 标题菜单"): a Cowork session's
// title is ca2ef848d $ie (testIdKind "session"), the same split title the Chat surface draws with eae: the CaretDown
// trigger's Y.Popup (align "end") and B_'s ContextMenu hold shared-140 om → fm as y5 configures it for a session that is
// not sessionType "chat" (onArchive set; isChatSession false). fm's rows in its children order
// (generated/frame-sidebar-nav/shared-140.mjs ~6280-6530): Schedule (Clock) and Turn into skill (Scroll), a separator,
// Pin / Unpin (p), Rename (r; om me: the rename dialog), the move-to-space block, then `de` (a separator), `pe` Archive
// (archive-session-trigger, icon Archive, shortcut "a", NOMnBofwOT) or `_e` Unarchive (unarchive-session-trigger, no
// shortcut, ftDYZo4V2C), and `ye` Delete (d, danger). chat-starred-model.mjs chatTitleMenuEntries already carries every
// row of that list except the archive pair, so this menu reuses its entries and adds the pair before Delete.
//
// Host boundary (ruling: "宿主独有的 Transcript view、Open in、Export、Keep awake 放在官方组之后，用分隔线隔开"): the official
// title menu has no Transcript view, Open in, Export or Keep computer awake rows, but the host's Cowork title used to
// offer them (SourceSidebarSessionMenu) and dropping them would lose features. They follow the official group after a
// separator, on the same CDS parts, in a group marked data-host-boundary, without icons (the host rows never had any).
import React, { useEffect, useRef } from "react";
import { CdsDropdown, CdsSwitch } from "./cds-core.mjs";
import { chatRowHotkeys, chatSessionStarred } from "./chat-starred-model.mjs";
import { coworkTitleMenuEntries, coworkTitleOpenInRows } from "./source-titlebar-cowork-menu-model.mjs";
import { t } from "../electron/i18n/index.mjs";

export { coworkTitleOpenInRows };

const EDITABLE_SELECTOR = 'input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"], [role="searchbox"], [role="combobox"]';
const isMacPlatform = () => (typeof navigator !== "undefined" && /Mac/i.test(navigator.platform || "")) || (typeof process !== "undefined" && process.platform === "darwin");

/**
 * The Cowork title menu body (CdsDropdown parts, for $ie's Y.Popup and B_'s ContextMenu popup).
 * hostItems: { transcriptView: {items, current, makeDefault, label(view), onPick(view), onMakeDefault(view)} | null
 *   (transcript-view-model transcriptViewMenu plus the host's handlers),
 *   openIn: [{key, label, testId?, run}] (layout rows first; a "separator" key splits them), onExport, keepAwake:
 *   {checked, onToggle} | null } — the host boundary group after the official rows.
 */
export function SourceCoworkTitleMenu({ session, metadata = {}, archived = false, unarchiving = false, onAction, onRename, onDelete,
  onSchedule, onTurnIntoSkill, onClose, projectItems = null, hostItems = null }) {
  const entries = coworkTitleMenuEntries({ starred: chatSessionStarred(metadata), canRename: !!onRename, canDelete: !!onDelete,
    scheduleOffered: !!onSchedule, turnIntoSkillOffered: !!onTurnIntoSkill, archived, unarchiving });
  const run = (action) => {
    onClose?.();
    if (action === "rename") return onRename();
    if (action === "delete") return onDelete(session);
    if (action === "schedule") return onSchedule();
    if (action === "turn-into-skill") return onTurnIntoSkill();
    return onAction?.(action, session);
  };
  const hotkeys = useRef(new Map());
  hotkeys.current = new Map([...chatRowHotkeys(entries), ...(hostItems?.onExport ? [["e", "export"]] : [])]);
  const runRef = useRef(run);
  runRef.current = (action) => (action === "export" ? (onClose?.(), hostItems.onExport()) : run(action));
  useEffect(() => {
    const handler = (event) => {
      if (event.defaultPrevented || event.isComposing || event.repeat) return;
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const key = event.key === "Backspace" || event.key === "Delete" ? "backspace" : event.key.length === 1 ? event.key.toLowerCase() : null;
      if (!key) return;
      if (event.target instanceof Element && event.target.closest(EDITABLE_SELECTOR)) return;
      const action = hotkeys.current.get(key);
      if (!action) return;
      event.preventDefault(); event.stopPropagation();
      runRef.current(action);
    };
    document.addEventListener("keydown", handler, true);
    return () => document.removeEventListener("keydown", handler, true);
  }, []);
  const label = ({ defaultMessage, id }) => { const keyed = `${defaultMessage}|${id}`; return t(keyed) === keyed ? t(defaultMessage) : t(keyed); };
  const view = hostItems?.transcriptView ?? null;
  const openIn = hostItems?.openIn ?? [];
  const keepAwake = hostItems?.keepAwake ?? null;
  const keepAwakeLidClosed = isMacPlatform() ? (hostItems?.keepAwakeLidClosed ?? null) : null;
  const hasPrimaryHost = !!(view || openIn.length || hostItems?.onExport);
  const hasPowerHost = !!(keepAwake || keepAwakeLidClosed);
  const hasHost = hasPrimaryHost || hasPowerHost;
  return <>
    {entries.map((entry) => entry.kind === "separator" ? <CdsDropdown.Separator key={entry.key} />
      : <React.Fragment key={entry.key}><CdsDropdown.Item data-testid={entry.testId} icon={entry.icon} shortcut={entry.shortcut}
        variant={entry.variant} disabled={entry.disabled || undefined} onClick={() => run(entry.action)}>{label(entry.message)}</CdsDropdown.Item>
        {entry.action === "rename" && projectItems}</React.Fragment>)}
    {hasHost && <>
      <CdsDropdown.Separator />
      <CdsDropdown.Group data-host-boundary="cowork-title">
        {view && <CdsDropdown.Submenu>
          <CdsDropdown.SubmenuTrigger data-testid="cowork-title-transcript-view">{t("Transcript view")}</CdsDropdown.SubmenuTrigger>
          <CdsDropdown.Popup>
            <CdsDropdown.Group>
              {view.items.map((row) => <CdsDropdown.Item key={row.view} checked={row.checked} checkedRole="radio" data-transcript-view={row.view}
                onClick={() => { if (row.view !== view.current) view.onPick(row.view); }}>{view.label(row.view)}</CdsDropdown.Item>)}
            </CdsDropdown.Group>
            {view.makeDefault && <>
              <CdsDropdown.Separator />
              <CdsDropdown.Item data-transcript-view-default={view.makeDefault.view} onClick={() => view.onMakeDefault(view.makeDefault.view)}>
                {t("Make {mode} the default", { mode: view.label(view.makeDefault.view) })}</CdsDropdown.Item>
            </>}
          </CdsDropdown.Popup>
        </CdsDropdown.Submenu>}
        {openIn.length > 0 && <CdsDropdown.Submenu>
          <CdsDropdown.SubmenuTrigger data-testid="cowork-title-open-in">{t("Open in")}</CdsDropdown.SubmenuTrigger>
          <CdsDropdown.Popup>
            {openIn.map((entry) => entry.key === "separator" ? <CdsDropdown.Separator key="separator" />
              : <CdsDropdown.Item key={entry.key} data-testid={entry.testId} onClick={() => { onClose?.(); entry.run(); }}>{entry.label}</CdsDropdown.Item>)}
          </CdsDropdown.Popup>
        </CdsDropdown.Submenu>}
        {hostItems?.onExport && <CdsDropdown.Item shortcut="e" data-testid="cowork-title-export"
          onClick={() => { onClose?.(); hostItems.onExport(); }}>{t("Export")}</CdsDropdown.Item>}
        {hasPrimaryHost && hasPowerHost && <CdsDropdown.Separator />}
        {hasPowerHost && <CdsDropdown.Group data-keep-awake-group="">
          {keepAwake && <CdsDropdown.Item keepOpen role="menuitemcheckbox" aria-checked={keepAwake.checked} data-keep-awake=""
            trailing={<span inert=""><CdsSwitch size="xs" checked={keepAwake.checked} /></span>}
            onClick={() => keepAwake.onToggle(!keepAwake.checked)}>{t("Keep computer awake")}</CdsDropdown.Item>}
          {keepAwakeLidClosed && (keepAwake?.checked === true || keepAwakeLidClosed.checked === true) && <CdsDropdown.Item keepOpen role="menuitemcheckbox" aria-checked={keepAwakeLidClosed.checked} data-keep-awake-lid-closed=""
            trailing={<span inert=""><CdsSwitch size="xs" checked={keepAwakeLidClosed.checked} /></span>}
            onClick={() => keepAwakeLidClosed.onToggle(!keepAwakeLidClosed.checked)}>{t("Stay awake with lid closed")}</CdsDropdown.Item>}
        </CdsDropdown.Group>}
      </CdsDropdown.Group>
    </>}
  </>;
}
