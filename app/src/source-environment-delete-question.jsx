// 0.3 → 0.2 port: the "Delete environment?" question for an environment that sessions were started from (3.6556.2
// cc3b500c8, sliced in 0.3 as generated/code-current/environment-delete-question.mjs): size md, no close button, the
// description from environmentDeleteQuestionText; footer between — Cancel (ghost, initial focus) | Delete environment
// (secondary) + "Delete # sessions too" (danger). Drawn with this generation's SourceDialog / SourceSettingsButton, like
// its other environment confirms (source-saved-environment-dialog.jsx).
import React, { useRef, useSyncExternalStore } from "react";
import { SourceDialog, SourceDialogFooter } from "./source-dialog.jsx";
import { SourceSettingsButton } from "./source-settings-button.jsx";
import { useStartIntl } from "./source-code-start-adapters.jsx";
import { ENVIRONMENT_DELETE_QUESTION_MESSAGES as M, environmentDeleteQuestionText, pendingEnvironmentDelete, settleEnvironmentDelete,
  subscribeEnvironmentDelete } from "./environment-delete-model.mjs";
import { t } from "../electron/i18n/index.mjs";
export { askEnvironmentDelete } from "./environment-delete-model.mjs";

export function SourceEnvironmentDeleteQuestion() {
  const question = useSyncExternalStore(subscribeEnvironmentDelete, pendingEnvironmentDelete, pendingEnvironmentDelete);
  const intl = useStartIntl(), cancel = useRef(null);
  if (!question) return null;
  const answer = (value) => settleEnvironmentDelete(question, value);
  return (
    <SourceDialog key={question.key} open onClose={() => answer(null)} size="md" showClose={false} initialFocusRef={cancel}
      className="environment-delete-question" layer={{ base: 100, z: 180 }}
      title={intl.formatMessage(M.title)} description={environmentDeleteQuestionText(intl, question)}>
      <SourceDialogFooter align="between">
        <SourceSettingsButton ref={cancel} variant="ghost" onClick={() => answer(null)}>{t("Cancel")}</SourceSettingsButton>
        <div className="flex flex-wrap justify-end gap-sm">
          <SourceSettingsButton variant="secondary" onClick={() => answer("environmentOnly")}>{intl.formatMessage(M.environmentOnly)}</SourceSettingsButton>
          <SourceSettingsButton variant="danger" onClick={() => answer("withSessions")}>{intl.formatMessage(M.deleteSessionsToo, { count: question.count })}</SourceSettingsButton>
        </div>
      </SourceDialogFooter>
    </SourceDialog>
  );
}
