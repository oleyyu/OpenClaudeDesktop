// 0.3 → 0.2 port: the nested sessions question before archiving or deleting a session that has nested (/btw side)
// sessions. Logic from 0.3 source-nested-sessions-confirm.jsx (3.6556.2 shared-20 PA / FA / IA / BA, ca674e66a
// NestedSessionsConfirmBody): one open request per window, a newer one settles the older with null; the answer is "only",
// "all" or null (Cancel, Escape). A delete passes checkAll: "all" then shows the checking line and answers once the family's
// worktree reads settle, or after six seconds. The look is this generation's own dialog (SourceDialog + SourceDialogFooter,
// SourceSettingsButton), as the other 2.42304.0 session confirms (source-worktree-dispose-dialog.jsx) are drawn.
import React, { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { SourceDialog, SourceDialogFooter } from "./source-dialog.jsx";
import { SourceSettingsButton } from "./source-settings-button.jsx";
import { WorktreeChecking } from "./generated/files-changes/worktree-checking.mjs";
import { t } from "../electron/i18n/index.mjs";
import { useStartIntl } from "./source-code-start-adapters.jsx";
import { nestedSessionsDescription, nestedSessionsAllLabel, settleAfterCheck, settleNestedSessions, subscribeNestedSessions, pendingNestedSessions } from "./nested-sessions-model.mjs";
export { askNestedSessions, nestedSessionsDescription } from "./nested-sessions-model.mjs";

// ca674e66a l: a held Enter / Space does not repeat the press.
const noRepeat = (event) => { if (event.repeat && (event.key === "Enter" || event.key === " ")) event.preventDefault(); };

export function SourceNestedSessionsConfirm() {
  const intl = useStartIntl();
  const request = useSyncExternalStore(subscribeNestedSessions, pendingNestedSessions, pendingNestedSessions);
  // The last request stays on screen while the dialog closes.
  const [shown, setShown] = useState(request);
  if (request !== null && request !== shown) setShown(request);
  const [checkingId, setCheckingId] = useState(null);
  const stopCheck = useRef(null);
  useEffect(() => () => stopCheck.current?.(), []);
  if (!shown) return null;
  const remove = shown.action === "delete", total = shown.nestedCount + 1, checking = shown.id === checkingId;
  const finish = (entry, value) => { stopCheck.current?.(); stopCheck.current = null; settleNestedSessions(entry, value); };
  // While the request checks, only a null answer (Cancel, Escape) gets through.
  const answer = (value) => {
    if (!request || (value && request.id === checkingId)) return;
    if (value !== "all" || !request.checkAll) { finish(request, value); return; }
    const entry = request, done = () => finish(entry, "all");
    setCheckingId(entry.id);
    stopCheck.current?.();
    stopCheck.current = settleAfterCheck(Promise.resolve().then(() => entry.checkAll()), { answer: done });
  };
  const checkingLabel = t("Checking for uncommitted changes…");
  return (
    <SourceDialog open={request !== null} onClose={() => answer(null)} onExited={() => setShown(null)} size="md" showClose={false}
      className="nested-sessions-confirm" title={remove ? t("Delete session?") : t("Archive session?")} description={nestedSessionsDescription(shown, intl)}>
      {remove && <WorktreeChecking afterHeader hold={checking ? "reveal" : "reserve"} />}
      <SourceDialogFooter align="between">
        <SourceSettingsButton variant="ghost" onClick={() => answer(null)}>{t("Cancel")}</SourceSettingsButton>
        <div className="flex gap-sm">
          <SourceSettingsButton variant="secondary" busy={checking} aria-label={checking ? checkingLabel : undefined} onClick={() => answer("all")}>
            {nestedSessionsAllLabel(shown.action, total)}
          </SourceSettingsButton>
          <SourceSettingsButton variant={remove ? "danger" : "primary"} disabled={checking} title={checking && remove ? checkingLabel : undefined}
            data-autofocus="" onKeyDown={noRepeat} onClick={() => answer("only")}>
            {remove ? t("Delete this session") : t("Archive this session")}
          </SourceSettingsButton>
        </div>
      </SourceDialogFooter>
    </SourceDialog>
  );
}
