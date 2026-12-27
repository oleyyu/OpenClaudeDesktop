// U-01 (2026-11-16): the host answer for the official lazy chunk ca0409d7c-C0M8y8aL.js (code_session_awaiting_body), which
// OpenClaude Desktop does not ship (scripts/extract-frame-sidebar-nav.mjs absentChunks). shared-20 TP loads it with only a
// loading placeholder (no fail-open; and with no recovery kit, cds-core shared-123 w$ = null, no chunk failure is contained),
// so hovering an awaiting session row threw ChunkLoadError up to the nav's boundary: "Sidebar failed to load.".
// The generated src/generated/frame-sidebar-nav/ca0409d7c-C0M8y8aL.js re-exports this module's AwaitingHoverCardBody under
// the official name. It is the resident body the host already slices (generated/sidebar-hover-card awaiting-body.mjs:
// ca0409d7c `ge`, the same component as 4.16336.0's `be`, props { data, summaryText, toolCardResident }) under its host
// (source-sidebar-hover-card.jsx SidebarHoverCardHost) over main.jsx's sidebarNavValue.hoverCard: the session's pending
// approvals, the approval runtime and respondApproval. Without that value the body draws its own "Awaiting input" card.
// For Antigravity Cloud sessions (`cloud:*`), CloudAwaitingHoverCardBody renders the live pendingPrompt details and inline
// option / quick-reply controls using official CDS primitives while leaving the local ToolApprovalHoverCard path untouched.
import React, { useEffect, useRef, useState } from "react";
import { FrameSidebarNavHostContext } from "./frame-sidebar-nav-host.jsx";
import { SidebarHoverCardHost } from "./source-sidebar-hover-card.jsx";
import { AwaitingHoverCardBody as ResidentAwaitingHoverCardBody } from "./generated/sidebar-hover-card/awaiting-body.mjs";
import { CdsButton, CdsIcon } from "./cds-core.mjs";
import { useSourceToasts } from "./source-toast.jsx";
import { t } from "../electron/i18n/index.mjs";
import { localizePromptBody, localizePromptText, stripOptionNumberPrefix } from "./source-antigravity-cloud.jsx";

const DENY_LABEL_RE = /^(?:deny|reject|decline|no\b|cancel|skip|exit|don[’']t\s+allow)/i;

function cloudPromptEyebrow(kind) {
  if (kind === "trust") return { icon: "Lock", label: t("Trust workspace") };
  if (kind === "approval") return { icon: "LockShield", label: t("Approval required") };
  if (kind === "auth") return { icon: "Key", label: t("Sign in required") };
  return { icon: "Chat", label: t("Input required") };
}

function promptFingerprint(cloudId, prompt) {
  const opts = Array.isArray(prompt?.options) ? prompt.options.map((o) => `${o?.index}:${o?.label}`).join("|") : "";
  return `${cloudId}|${prompt?.kind ?? ""}|${prompt?.title ?? ""}|${prompt?.body ?? ""}|${opts}`;
}

export function CloudAwaitingHoverCardBody({ cloudId, prompt, promptToken, onRespond, onSendReply, onOpen }) {
  const toasts = useSourceToasts();
  const [busyKey, setBusyKey] = useState(null);
  const [replyText, setReplyText] = useState("");
  const submittingRef = useRef(false);
  const fingerprint = promptToken || promptFingerprint(cloudId, prompt);

  useEffect(() => {
    submittingRef.current = false;
    setBusyKey(null);
    setReplyText("");
  }, [fingerprint]);

  if (!prompt || typeof prompt !== "object") return null;

  const kind = prompt.kind || "question";
  const eyebrow = cloudPromptEyebrow(kind);
  const rawOptions = Array.isArray(prompt.options) ? prompt.options.filter((o) => o && typeof o.label === "string" && o.label.trim()) : [];
  const optionsPending = prompt.optionsPending === true;
  const multiSelect = prompt.multiSelect === true;
  const escAllowed = prompt.escAllowed !== false;
  const expectsTextInput = prompt.expectsTextInput === true;
  const denyIndex = Number.isInteger(prompt.denyOptionIndex) ? prompt.denyOptionIndex : -1;
  const alwaysDenyIndex = Number.isInteger(prompt.alwaysDenyOptionIndex) ? prompt.alwaysDenyOptionIndex : -1;
  const writeInIndex = Number.isInteger(prompt.writeInOptionIndex) ? prompt.writeInOptionIndex : -1;
  const feedbackIndex = Number.isInteger(prompt.feedbackOptionIndex) ? prompt.feedbackOptionIndex : -1;

  const isDenyOption = (opt) => {
    const cleanLabel = stripOptionNumberPrefix(opt.label);
    return opt.index === denyIndex || opt.index === alwaysDenyIndex || DENY_LABEL_RE.test(cleanLabel);
  };
  const isWriteInOption = (opt) =>
    (writeInIndex >= 0 && opt.index === writeInIndex) || (feedbackIndex >= 0 && opt.index === feedbackIndex);

  const actionableOptions = rawOptions.filter((opt) => !isWriteInOption(opt));
  const hasExplicitDeny = actionableOptions.some(isDenyOption);
  const showCancelButton = !multiSelect && actionableOptions.length > 0 && !hasExplicitDeny && escAllowed && typeof onRespond === "function";
  const showInlineReply = !optionsPending && (
    (kind === "auth" && expectsTextInput) ||
    (kind !== "auth" && !multiSelect && actionableOptions.length === 0 && (expectsTextInput || typeof onSendReply === "function"))
  );
  const showFallbackOpen = !optionsPending && !multiSelect && actionableOptions.length === 0 && !showInlineReply;

  const titleText = typeof prompt.title === "string" && prompt.title.trim()
    ? localizePromptText(prompt.title.trim())
    : "";
  const bodyParts = [prompt.body, prompt.detail, prompt.reason]
    .filter((part) => typeof part === "string" && part.trim())
    .map((part) => localizePromptBody(part))
    .filter(Boolean);
  const bodyText = bodyParts.join("\n");
  const warningText = typeof prompt.warning === "string" && prompt.warning.trim()
    ? localizePromptBody(prompt.warning)
    : "";

  const runAction = async (key, fn) => {
    if (submittingRef.current || typeof fn !== "function") return;
    submittingRef.current = true;
    setBusyKey(key);
    try {
      await fn();
    } catch {
      toasts?.add?.(t("Response couldn’t be sent. You can try again."), { variant: "danger" });
    } finally {
      submittingRef.current = false;
      setBusyKey(null);
    }
  };

  const handleOptionClick = (opt) => {
    const key = `opt:${opt.index}`;
    void runAction(key, () => onRespond?.(cloudId, { expectedPrompt: promptToken, optionIndex: opt.index, cancel: false }));
  };

  const handleCancelClick = () => {
    void runAction("cancel", () => onRespond?.(cloudId, { expectedPrompt: promptToken, cancel: true }));
  };

  const handleReplySubmit = (event) => {
    event.preventDefault();
    const trimmed = replyText.trim();
    if (!trimmed) return;
    void runAction("reply", async () => {
      if (kind === "auth") {
        if (expectsTextInput && typeof onRespond === "function") {
          await onRespond(cloudId, { expectedPrompt: promptToken, authCode: trimmed });
        } else {
          throw new Error("No auth response handler");
        }
      } else if (expectsTextInput && typeof onRespond === "function") {
        await onRespond(cloudId, { expectedPrompt: promptToken, text: trimmed });
      } else if (typeof onSendReply === "function") {
        await onSendReply(`cloud:${cloudId}`, trimmed);
      } else {
        throw new Error("No reply handler");
      }
      setReplyText("");
    });
  };

  const busy = busyKey !== null;
  let primaryAssigned = false;

  return (
    <div className="flex flex-col gap-2 px-lg pt-1.5 pb-2.5" data-cloud-awaiting-hover-card="" data-prompt-kind={kind}>
      <div className="flex items-center gap-1.5 text-caption text-secondary">
        <CdsIcon name={eyebrow.icon} size="xs" className="shrink-0 text-secondary" />
        <span className="font-medium">{eyebrow.label}</span>
        {Number.isFinite(prompt.questionCount) && prompt.questionCount > 1 && Number.isFinite(prompt.questionIndex) && (
          <span className="text-muted-as-secondary">{`${Math.min(prompt.questionCount, Math.max(1, prompt.questionIndex + 1))}/${prompt.questionCount}`}</span>
        )}
      </div>

      {titleText && (
        <div className="text-body-medium text-primary whitespace-pre-line [overflow-wrap:anywhere]">
          {titleText}
        </div>
      )}

      {bodyText && (
        <div className="max-h-24 overflow-y-auto whitespace-pre-wrap text-body text-secondary [overflow-wrap:anywhere]">
          {bodyText}
        </div>
      )}

      {warningText && (
        <div className="text-footnote text-warning [overflow-wrap:anywhere]">
          {warningText}
        </div>
      )}

      {optionsPending && actionableOptions.length === 0 && (
        <div className="text-footnote text-muted-as-secondary">{t("Loading options…")}</div>
      )}

      {!multiSelect && actionableOptions.length > 0 && typeof onRespond === "function" && (
        <div className="flex flex-wrap items-center gap-1.5" data-cloud-hover-actions="">
          {actionableOptions.map((opt, idx) => {
            const optKey = `opt:${opt.index}`;
            const deny = isDenyOption(opt);
            const isSelected = opt.selected === true || (Number.isInteger(prompt.selectedIndex) && opt.index === prompt.selectedIndex);
            const isPrimary = !deny && !primaryAssigned && (isSelected || idx === 0);
            if (isPrimary) primaryAssigned = true;
            return (
              <CdsButton
                key={optKey}
                type="button"
                size="sm"
                variant={isPrimary ? "primary" : "secondary"}
                disabled={busy}
                busy={busyKey === optKey}
                data-cloud-hover-option={String(opt.index)}
                onClick={() => handleOptionClick(opt)}
              >
                {localizePromptText(stripOptionNumberPrefix(opt.label)) || opt.label.trim()}
              </CdsButton>
            );
          })}
          {showCancelButton && (
            <CdsButton
              type="button"
              size="sm"
              variant="secondary"
              disabled={busy}
              busy={busyKey === "cancel"}
              data-cloud-hover-cancel=""
              onClick={handleCancelClick}
            >
              {t("Cancel")}
            </CdsButton>
          )}
          {typeof onOpen === "function" && (
            <CdsButton type="button" size="sm" variant="ghost" disabled={busy} data-cloud-hover-open="" onClick={onOpen}>
              {t("Open")}
            </CdsButton>
          )}
        </div>
      )}

      {multiSelect && (
        <div className="flex items-center justify-between gap-2 text-footnote text-secondary">
          <span>{t("Open the session to respond")}</span>
          {typeof onOpen === "function" && (
            <CdsButton type="button" size="sm" variant="secondary" disabled={busy} data-cloud-hover-open="" onClick={onOpen}>
              {t("Open")}
            </CdsButton>
          )}
        </div>
      )}

      {showFallbackOpen && (
        <div className="flex items-center justify-between gap-2 text-footnote text-secondary" data-cloud-hover-fallback="">
          <span>{t("Open the session to respond")}</span>
          {typeof onOpen === "function" && (
            <CdsButton type="button" size="sm" variant="secondary" disabled={busy} data-cloud-hover-open="" onClick={onOpen}>
              {t("Open")}
            </CdsButton>
          )}
        </div>
      )}

      {showInlineReply && (
        <form className="flex items-center gap-1.5" data-cloud-hover-reply="" onSubmit={handleReplySubmit}>
          <input
            type="text"
            data-cds="TextInput"
            className="cds-input cds-reset h-7 flex-1 min-w-0 px-2 text-body"
            placeholder={kind === "auth" ? t("Paste authorization code…") : t("Reply…")}
            aria-label={kind === "auth" ? t("Authorization code") : t("Reply")}
            value={replyText}
            disabled={busy}
            onChange={(event) => setReplyText(event.target.value)}
          />
          <CdsButton
            type="submit"
            size="sm"
            variant="primary"
            disabled={busy || !replyText.trim()}
            busy={busyKey === "reply"}
          >
            {t("Send reply")}
          </CdsButton>
        </form>
      )}
    </div>
  );
}

export function AwaitingHoverCardBody(props) {
  const host = React.useContext(FrameSidebarNavHostContext);
  const hoverCard = host?.hoverCard;
  const sessionId = props?.data?.id;
  const isCloud = typeof sessionId === "string" && sessionId.startsWith("cloud:");
  if (isCloud) {
    const cloudInfo = hoverCard?.cloudPromptFor?.(sessionId) ?? null;
    if (cloudInfo?.prompt) {
      const openSession = typeof hoverCard?.openSession === "function"
        ? () => hoverCard.openSession(sessionId)
        : typeof host?.navigateOfficial === "function"
          ? () => host.navigateOfficial(`/epitaxy/${encodeURIComponent(sessionId)}`)
          : null;
      return (
        <CloudAwaitingHoverCardBody
          cloudId={cloudInfo.cloudId}
          key={cloudInfo.promptToken}
          promptToken={cloudInfo.promptToken}
          prompt={cloudInfo.prompt}
          onRespond={hoverCard.respondCloud}
          onSendReply={hoverCard.sendReply}
          onOpen={openSession}
        />
      );
    }
    return <ResidentAwaitingHoverCardBody {...props} />;
  }
  if (!hoverCard) return <ResidentAwaitingHoverCardBody {...props} />;
  return <SidebarHoverCardHost requestsFor={hoverCard.requestsFor} runtime={hoverCard.runtime} respond={hoverCard.respond} sendReply={hoverCard.sendReply}>
    <ResidentAwaitingHoverCardBody {...props} />
  </SidebarHoverCardHost>;
}
