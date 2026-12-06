// port-v01 (0.3 → 0.1, code lane): the nested sessions question before archiving or deleting a session that has nested
// (side) sessions. Logic from 0.3 source-nested-sessions-confirm.jsx (3.6556.2 shared-20 PA / FA / IA / BA, ca674e66a
// NestedSessionsConfirmBody): one open request per window, a newer one settles the older with null; the answer is "only",
// "all" or null (Cancel, Escape). A delete passes checkAll: "all" then shows the checking line and answers once the family's
// worktree reads settle, or after six seconds. The look is 0.1's own dialog (SourceDialog + SourceDialogFooter,
// SourceSettingsButton, WorktreeChecking), as its other session confirms (source-worktree-dispose-dialog.jsx) are drawn.
import React, { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { SourceDialog, SourceDialogFooter } from "./source-dialog.jsx";
import { SourceSettingsButton } from "./source-settings-button.jsx";
import { WorktreeChecking } from "./source-worktree-dispose-dialog.jsx";
import { useRoutineIntl } from "./source-routine-adapters.jsx";
import { kt as createIntl } from "./generated/chat/vendor-intl-Cf4IuK3L.js";
import { t, getLocale } from "../electron/i18n/index.mjs";
import { nestedSessionsDescription, nestedSessionsAllLabel, settleAfterCheck, settleNestedSessions, subscribeNestedSessions, pendingNestedSessions } from "./nested-sessions-model.mjs";
import "./source-nested-sessions-confirm.css";
export { askNestedSessions, nestedSessionsDescription } from "./nested-sessions-model.mjs";

// ca674e66a l: a held Enter / Space does not repeat the press.
const noRepeat = (event) => { if (event.repeat && (event.key === "Enter" || event.key === " ")) event.preventDefault(); };

export function SourceNestedSessionsConfirm() {
  const intl = useRoutineIntl();
  const request = useSyncExternalStore(subscribeNestedSessions, pendingNestedSessions, pendingNestedSessions);
  // The last request stays on screen while the dialog closes.
  const [shown, setShown] = useState(request);
  if (request !== null && request !== shown) setShown(request);
  const [checkingId, setCheckingId] = useState(null);
  const stopCheck = useRef(null);
  const onlyRef = useRef(null);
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
      initialFocusRef={onlyRef} className="nested-sessions-confirm" title={remove ? t("Delete session?") : t("Archive session?")}
      description={nestedSessionsDescription(shown, intl)}>
      {remove && <WorktreeChecking hold={checking ? "reveal" : "reserve"} />}
      <SourceDialogFooter className="nested-sessions-footer">
        <SourceSettingsButton variant="ghost" onClick={() => answer(null)}>{t("Cancel")}</SourceSettingsButton>
        <div className="nested-sessions-actions">
          <SourceSettingsButton variant="secondary" busy={checking} aria-label={checking ? checkingLabel : undefined} onClick={() => answer("all")}>
            {nestedSessionsAllLabel(shown.action, total)}
          </SourceSettingsButton>
          <SourceSettingsButton ref={onlyRef} variant={remove ? "danger" : "primary"} disabled={checking} title={checking && remove ? checkingLabel : undefined}
            onKeyDown={noRepeat} onClick={() => answer("only")}>
            {remove ? t("Delete this session") : t("Archive this session")}
          </SourceSettingsButton>
        </div>
      </SourceDialogFooter>
    </SourceDialog>
  );
}

/** The flow's toast copy outside React: the local catalog's react-intl over the t()-translated defaultMessage (the
 * same formatter useRoutineIntl builds). */
export function formatNestedSessionsMessage(message, values) {
  const locale = getLocale();
  return createIntl({ locale, defaultLocale: locale, messages: {} }).formatMessage({ ...message, defaultMessage: t(message.defaultMessage) }, values);
}
