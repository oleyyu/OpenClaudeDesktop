import React, { useEffect, useRef, useState } from "react";
import { SourceConfirmationDialog } from "./source-dialog.jsx";
import { WorktreeChangeList } from "./source-worktree-dispose-dialog.jsx";
import { discardConfirmCopy, discardKeptWorktree, keptWorktreeFolders, keptWorktreeSentence } from "./archived-banner-model.mjs";
import "./source-archived-banner.css";
import { t } from "../electron/i18n/index.mjs";

// port-v01 (0.3 source-archived-banner.jsx / 3.6556.2 c9543da06 yu): the archived session's note, in 0.1's own
// .archive-notice look (the muted centred line with its accent text buttons, source-titlebar.css). While the archive kept
// the session's worktree with uncommitted changes it says so and offers Discard changes (confirm, then worktree-remove).
// onRestore: unarchive (main.jsx sessionAction); onDiscardError(message): the toast.
export function SourceArchivedBanner({ sessionId, call, onRestore, onDiscardError }) {
  const [status, setStatus] = useState(null), [reads, setReads] = useState(0);
  const [restoring, setRestoring] = useState(false), [discarding, setDiscarding] = useState(false);
  const [confirm, setConfirm] = useState(null);
  const busy = useRef(false);
  useEffect(() => {
    if (!sessionId || typeof call !== "function") return undefined;
    let live = true;
    Promise.resolve().then(() => call("worktree-status", { threadId: sessionId }))
      .then((answer) => { if (live) setStatus(answer ?? null); }, () => { if (live) setStatus(null); });
    return () => { live = false; };
  }, [sessionId, call, reads]);
  useEffect(() => () => confirm?.resolve(false), [confirm]);
  const folders = keptWorktreeFolders(status);
  const sentence = keptWorktreeSentence(folders);
  const restore = () => {
    if (restoring || !onRestore) return;
    setRestoring(true);
    Promise.resolve().then(onRestore).catch(() => {}).finally(() => setRestoring(false));
  };
  const discard = () => {
    if (busy.current || !folders.length) return;
    busy.current = true;
    discardKeptWorktree({ sessionId, call, fallback: folders[0], onError: onDiscardError,
      confirmDiscard: (fresh) => new Promise((resolve) => setConfirm({ status: fresh, resolve })),
      onConfirmed: () => setDiscarding(true) })
      .catch(() => {})
      .finally(() => { busy.current = false; setDiscarding(false); setReads((count) => count + 1); });
  };
  const settle = (answer) => { confirm?.resolve(answer); setConfirm(null); };
  const copy = confirm ? discardConfirmCopy(confirm.status) : null;
  return <>
    <div className="archive-notice" role="note" data-kept-worktree={folders.length ? "" : undefined}>
      <span className="archive-notice-text">{t("This session is archived.")}{sentence ? <>{" "}{sentence}</> : null}</span>
      <span className="archive-notice-actions">
        <button type="button" disabled={restoring || discarding} aria-busy={restoring || undefined} onClick={restore}>{restoring ? t("Unarchiving…") : t("Restore session")}</button>
        {folders.length > 0 && <button type="button" className="archive-notice-discard" disabled={restoring || discarding || !!confirm}
          aria-busy={discarding || undefined} onClick={discard}>{discarding ? t("Discarding changes…") : t("Discard changes")}</button>}
      </span>
    </div>
    {copy && <SourceConfirmationDialog title={copy.title} body={copy.body} confirmLabel={copy.confirmLabel} confirmVariant="danger" initialFocus="cancel"
      onConfirm={() => settle(true)} onCancel={() => settle(false)}>
      {copy.changes.length > 0 && <WorktreeChangeList changes={copy.changes} />}
    </SourceConfirmationDialog>}
  </>;
}
