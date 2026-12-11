// Host answers for the 4.16336.0 Cowork folder picker scripts/extract-composer-folder-picker-v4.mjs cuts into
// src/generated/composer-folder-picker-v4 (composer lane, U-ALL-FIX-1126 新增第 8 题: shared-8-BqfCbkJd LY as
// CoworkFolderPicker). Each export answers one original declaration LY's closure stops at; the extractor feature-checks
// every original and pins its raw declaration sha256 (HOST_ADAPTERS / ADAPTER_PINS).
//
// Host data the popup reads comes through FolderPickerHostContext, which the host composer (src/source-chat-composer.jsx)
// provides around the picker: { browse(): the host's native folder dialog (main.jsx onFolder), canBrowse }. The popup
// gets LY's own props too (selectedFolders, mergedRecents, onSelectFolder, onBrowse, menuOpen, onClose).
import React, { createContext, useContext, useRef } from "react";
import { CdsDropdown } from "./cds-core.mjs";
import { useHostIntl } from "./cds-core-adapter.mjs";

export const FolderPickerHostContext = createContext(null);

// vendor-intl q / Gt (useIntl, FormattedMessage): the host intl (zh-CN copy through electron/i18n), as session-panels-v4.
export { useHostIntl, HostFormattedMessage } from "./cds-core-adapter.mjs";

// shared-0 BO, `globalThis["claude.web"]?.FileSystem`: LY reads only `browseFolder` (Ye = onBrowse && !!BO?.browseFolder,
// the trigger's click-to-browse when the menu would be empty). The host can always open its native folder dialog.
export const coworkFolderBridge = Object.freeze({ browseFolder: true });

// The official popup's rows this host answers (c2b3e8506 ke, not cut): the folder rows (icon Folder, checked while
// selected; a press toggles the folder through LY's onSelectFolder) and the browse action row
// (`{kind: "action", key: "browse", icon: "FolderPlus", label: Ye ? "Add folder" : bn ? "Choose a different folder" :
// "Choose a folder"}`), whose activate is LY's onBrowse. The project rows are this machine's local projects (LY's
// chatProjects / selectedChatProjectUuids / onSelectChatProject, icon Projects, checked while selected; a press toggles,
// as LY's selection chip's clear does). Search, filter / sort, the trust dialogs and the default-star are the claude.ai
// project service's and are not drawn.
const COPY = Object.freeze({
  folders: { defaultMessage: "Folders", id: "8ILyTUAKTa" },
  addFolder: { defaultMessage: "Add folder", id: "lhYeghbH/7" },
  chooseDifferent: { defaultMessage: "Choose a different folder", id: "pUw3V25bbE" },
  choose: { defaultMessage: "Choose a folder", id: "YjjTU9NztP" },
});

function basename(path) {
  const parts = String(path).split(/[\\/]/).filter(Boolean);
  return parts.at(-1) ?? path;
}

function CoworkFolderPickerPopup(props) {
  const host = useContext(FolderPickerHostContext);
  const intl = useHostIntl();
  const { selectedFolders = [], mergedRecents = [], onSelectFolder, onBrowse, multiSelect, popupAlign = "start", onClose,
    chatProjects = [], selectedChatProjectUuids, onSelectChatProject, hideFolders = false } = props;
  const rows = mergedRecents.length > 0 ? mergedRecents : selectedFolders.map(path => ({ path, displayName: basename(path), type: "folder" }));
  const browseLabel = multiSelect && selectedFolders.length > 0 ? COPY.addFolder : selectedFolders.length > 0 ? COPY.chooseDifferent : COPY.choose;
  const browse = onBrowse ?? host?.browse;
  // composer-19 (port-with-citation, 6.28899.6 c2b3e8506-cHB2b3D1.js#je `sr` + shared-49-Ucjo_u1E.js#zx yt): after a
  // project is added, the menu's finalFocus calls focusAfterProjectPick (zx: announce "Added {name}" in its role=status
  // span, then focusInput) and returns false so focus does not go back to the trigger. Removing a project announces
  // nothing (zx's St is undefined without a selection label).
  const added = useRef(null);
  const finalFocus = () => {
    const name = added.current;
    if (name === null) return true;
    added.current = null;
    props.focusAfterProjectPick?.(name);
    host?.focusInput?.();
    return false;
  };
  // ui-display-bugcheck 12-10 g11 (narrow-window folder menu): ke's popup is `h.Popup {align: Ze, stableWhileOpen: !0, maxVisibleItems: 6,
  // className: $n, header: sr, footer: cr}` (4.16336.0 c2b3e8506-DDera_r-.js @26675, $n @24150 = "min-w-[var(--anchor-width)]
  // max-w-2xl" + "w-96" when align is "end"): the body scrolls after six rows, so in a short window the popup fits under
  // its trigger instead of flipping over the composer. ke's footer rows (xn.footerRows, the browse action @19377) sit in
  // cr below the scrolling body, after cr's own rule `div[aria-hidden] "mx-2.5 my-1 h-px bg-border"` when the body has
  // rows. Long names truncate in the item label (fe's `span.truncate`, CdsDropdown.Item here) at max-w-2xl.
  const hasProjects = chatProjects.length > 0;
  const hasFolders = !hideFolders && rows.length > 0;
  const footer = !hideFolders && browse ? <>
    {(hasProjects || hasFolders) && <div aria-hidden className="mx-2.5 my-1 h-px bg-border" />}
    <CdsDropdown.Item icon="FolderPlus" onClick={() => { onClose?.(); browse(); }}>{intl.formatMessage(browseLabel)}</CdsDropdown.Item>
  </> : undefined;
  return <CdsDropdown.Popup align={popupAlign} side="bottom" stableWhileOpen maxVisibleItems={6} footer={footer}
    className={popupAlign === "end" ? "max-w-2xl w-96" : "max-w-2xl"} style={{ minWidth: "max(var(--anchor-width), 316px)" }} finalFocus={finalFocus}>
    {chatProjects.map(project => <CdsDropdown.Item key={project.uuid} icon={project.isShared ? "Users" : "Projects"}
      checked={!!selectedChatProjectUuids?.has(project.uuid)} onClick={() => {
        if (!selectedChatProjectUuids?.has(project.uuid)) added.current = project.name;
        onSelectChatProject?.(project.uuid); onClose?.();
      }}>{project.name}</CdsDropdown.Item>)}
    {hasProjects && hasFolders && <CdsDropdown.Separator />}
    {hasFolders && <CdsDropdown.Header>{intl.formatMessage(COPY.folders)}</CdsDropdown.Header>}
    {hasFolders && rows.map(row => <CdsDropdown.Item key={row.path} icon="Folder" checked={selectedFolders.includes(row.path)}
      title={row.path} onClick={() => { onSelectFolder?.(row.path); onClose?.(); }}>{row.displayName ?? basename(row.path)}</CdsDropdown.Item>)}
  </CdsDropdown.Popup>;
}

// shared-5 HJ, the popup chunk loader (`c(() => import("./c2b3e8506-DDera_r-.js"), …)`) behind cds-core's lazy entry
// (`pick: e => e.CoworkFolderPickerPopup`): the host module answers with its popup above.
export function loadCoworkFolderPickerPopup() {
  return Promise.resolve({ CoworkFolderPickerPopup });
}
