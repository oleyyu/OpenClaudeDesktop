// U-ALL-FIX-1126 new#6: the Cowork session title menu's rows (pure; source-titlebar-cowork-menu.jsx renders them). Evidence
// in that file's header: ca2ef848d $ie → shared-140 fm for a session that is not sessionType "chat".
import { chatTitleMenuEntries } from "./chat-starred-model.mjs";
import { t } from "../electron/i18n/index.mjs";

/** shared-140 fm `pe` / `_e`. */
export const COWORK_TITLE_ARCHIVE_MESSAGES = Object.freeze({
  archive: { defaultMessage: "Archive", id: "NOMnBofwOT" },
  unarchive: { defaultMessage: "Unarchive", id: "ftDYZo4V2C" },
});

/**
 * fm's entries for a Cowork session title: chatTitleMenuEntries' rows with the lifecycle pair (`pe` Archive or `_e`
 * Unarchive) ahead of Delete. archived: the session is archived (Unarchive, no hotkey); unarchiving: its Unarchive is
 * in flight (disabled). canArchive false leaves the official chat list unchanged.
 */
export function coworkTitleMenuEntries({ archived = false, unarchiving = false, canArchive = true, ...options } = {}) {
  const entries = chatTitleMenuEntries(options);
  if (!canArchive) return entries;
  const A = COWORK_TITLE_ARCHIVE_MESSAGES;
  const row = archived
    ? { kind: "item", key: "unarchive", testId: "unarchive-session-trigger", icon: "Archive", message: A.unarchive, action: "unarchive", disabled: unarchiving }
    : { kind: "item", key: "archive", testId: "archive-session-trigger", icon: "Archive", shortcut: "a", message: A.archive, action: "archive" };
  const deleteAt = entries.findIndex((entry) => entry.key === "delete");
  // de: `s && (i || N !== void 0 || F !== void 0) && Separator` — one separator ahead of the whole lifecycle group.
  if (deleteAt === -1) entries.push({ kind: "separator", key: "lifecycle-before" }, row);
  else entries.splice(deleteAt, 0, row);
  return entries;
}

/**
 * The host Open in rows, as SourceSidebarSessionMenu's header menu lists them (c80a67939 g/_/b/x): New window (Split
 * view is only offered for a session this window does not show, so never from the title bar), a separator, then the
 * installed editors, Terminal and Finder for a session with a folder. act(action, payload) runs a session action.
 */
export function coworkTitleOpenInRows({ session, editors = [], windowActions = null, act }) {
  const layout = windowActions?.onOpenWindow ? [{ key: "window", label: t("New window"), testId: "open-in-new-window-trigger", run: () => windowActions.onOpenWindow(session) }] : [];
  const targets = session?.cwd ? [
    ...editors.map((editor) => ({ key: `editor:${editor.type}`, label: editor.name, run: () => act("open-in-editor", { type: editor.type }) })),
    { key: "terminal", label: t("Terminal"), run: () => act("open-terminal") },
    { key: "finder", label: t("Finder"), run: () => act("reveal-folder") },
  ] : [];
  return [...layout, ...(layout.length && targets.length ? [{ key: "separator" }] : []), ...targets];
}

