// 0.3 → 0.2 port: the "Discard draft?" question before a split side with an unsent new-session draft closes (0.3
// source-discard-draft.jsx, 3.6556.2 shared-16 G_: size sm, no close button, the draft's preview as the description;
// Keep editing (initial focus), Start session, Discard danger). Drawn with this generation's SourceDialog and its
// SourceSettingsButton, like the other 2.42304.0 discard confirms (source-file-edit-guard.jsx Discard / Keep editing).
import React, { useRef, useSyncExternalStore } from "react";
import { SourceDialog, SourceDialogFooter } from "./source-dialog.jsx";
import { SourceSettingsButton } from "./source-settings-button.jsx";
import { discardDraftDescription, pendingDiscardDraft, settleDiscardDraft, subscribeDiscardDraft } from "./discard-draft-model.mjs";
import { t } from "../electron/i18n/index.mjs";
export { askDiscardDraft, closeSplitSide, registerSplitDraft } from "./discard-draft-model.mjs";

export function SourceDiscardDraftDialog() {
  const request = useSyncExternalStore(subscribeDiscardDraft, pendingDiscardDraft, pendingDiscardDraft);
  const keep = useRef(null);
  if (!request) return null;
  const answer = (value) => settleDiscardDraft(request, value);
  return (
    <SourceDialog open onClose={() => answer("cancel")} size="sm" showClose={false} initialFocusRef={keep} className="discard-draft-dialog"
      title={t("Discard draft?")} description={discardDraftDescription(request)}>
      <SourceDialogFooter>
        <SourceSettingsButton ref={keep} variant="secondary" onClick={() => answer("cancel")}>{t("Keep editing")}</SourceSettingsButton>
        {request.noun !== null && <SourceSettingsButton variant="secondary" onClick={() => answer("start")}>{request.noun === "task" ? t("Start task") : t("Start session")}</SourceSettingsButton>}
        <SourceSettingsButton variant="danger" onClick={() => answer("discard")}>{t("Discard")}</SourceSettingsButton>
      </SourceDialogFooter>
    </SourceDialog>
  );
}
