// Chat lane (0.3 → 0.1 port, 0.3 src/source-chat-row-menu.jsx): a Chat session's row menu and title menu. The entries
// and their order are 0.3's (chat-starred-model.mjs, official shared-16 fm in the desktop frame: Mark as read / unread,
// Pin / Unpin, Rename, Move up / down, Delete — no Archive, Fork, Export, Open in or Move to group for a chat). The rows
// are 0.1's own sidebar menu rows: SourceMenu items with the letter shortcut on the right and no leading icon, as every
// 2.31226.0 session menu draws them; Delete keeps the danger variant.
import React from "react";
import { SourceMenu } from "./source-menu";
import { chatRowHotkeys, chatRowMenuEntries, chatTitleMenuEntries, chatSessionStarred } from "./chat-starred-model.mjs";
import { t } from "../electron/i18n/index.mjs";

/**
 * The entries and hotkeys of one Chat session's menu, for SourceSidebarSessionMenu's single-session branch.
 * ctx: session, metadata, running, busy (read state hidden), header (the title menu), pinnedSiblings (the Pinned
 * list's ids), act(action, payload), onRename(), onDelete(session), onClose(), reorderIds(direction) → ids | null.
 * → { hotkeys: Map(letter → run), body: element }
 */
export function chatSessionMenu({ session, metadata = {}, busy = false, header = false, pinnedSiblings = null, act, onRename, onDelete, onClose, reorderIds }) {
  const starred = chatSessionStarred(metadata);
  const pinnedAt = pinnedSiblings && starred ? pinnedSiblings.indexOf(session.id) : -1;
  const entries = header
    ? chatTitleMenuEntries({ starred, canDelete: !!onDelete })
    : chatRowMenuEntries({ starred, unread: metadata.unread === true, running: busy, canDelete: !!onDelete,
      pinnedIndex: pinnedAt, pinnedCount: pinnedSiblings?.length ?? 0 });
  const runs = {
    "mark-read": () => act("mark-read"), "mark-unread": () => act("mark-unread"), pin: () => act("pin"), unpin: () => act("unpin"),
    rename: () => { onClose(); onRename(); },
    "move-up": () => { const ids = reorderIds?.("up"); if (ids) act("pinned-order", { ids }); },
    "move-down": () => { const ids = reorderIds?.("down"); if (ids) act("pinned-order", { ids }); },
    delete: () => { onClose(); onDelete(session); },
  };
  const hotkeys = new Map([...chatRowHotkeys(entries)].map(([key, action]) => [key, runs[action]]));
  const body = <div className="source-session-menu-contents" data-chat-session-menu={header ? "title" : "row"}>
    {entries.map((entry) => entry.kind === "separator" ? <SourceMenu.Separator key={entry.key} />
      : <SourceMenu.Item key={entry.key} data-testid={entry.testId} data-chat-menu-item={entry.key} shortcut={entry.shortcut} variant={entry.variant}
        onClick={runs[entry.action]}>{t(entry.message.defaultMessage)}</SourceMenu.Item>)}
  </div>;
  return { hotkeys, body };
}
