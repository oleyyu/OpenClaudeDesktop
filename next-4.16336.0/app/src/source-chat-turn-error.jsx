// Chat & Cowork turn error / status banners (C18 & C31, 2026-12-25):
// Ported from web-live-482626c0a9 ca2621de4-D1-7zDEx.js#Wn / #Yn / #jn + shared-frame-CnPzUlNh.js#yA (CDS Banner).
// Kept separate from SourceTurnError / TurnErrorCard6 so Code's error cards stay completely untouched.
// Accepts the same callback props as SourceTurnError so main.jsx can switch on `mode !== "code"` directly.
import React, { useState } from "react";
import { CdsBanner, CdsButton, CdsIcon, clsx } from "./cds-core.mjs";
import { describeTurnError, turnErrorHint } from "./turn-error-model.mjs";
import { initFailedHint } from "./source-turn-error-6.jsx";
import { t } from "../electron/i18n/index.mjs";

function usageLimitView(view, error, limitReset) {
  const message = typeof error?.message === "string" ? error.message.trim() : "";
  const specific = message && message.length <= 400 && !/^usage limit/i.test(message) && /usage limit|credits|upgrade|admin|try again at/i.test(message);
  const hint = [specific ? message : view.hint, limitReset?.label].filter(Boolean).join(" ");
  return { ...view, hint, retryHelps: view.retryHelps && !limitReset?.active };
}

/**
 * C18: Chat / Cowork failed-turn neutral CDS Banner (ca2621de4#Wn -> shared-frame#yA).
 * Full column width (no 480px cap), 12px radius (rounded-card), 16px padding (px-lg !py-lg),
 * neutral page ground with 1px inset border, 20px Info icon (text-secondary), 14/20 body with
 * font-medium title + mt-[2px] secondary hint, and inline right-aligned action buttons.
 */
export function SourceChatTurnError({
  error,
  turnId,
  variant = "card",
  onRetry,
  onCompact,
  onViewUsage,
  onNewSession,
  onContinue,
  onOpenSettings,
  onOpenLink,
  limitReset = null,
  autoContinue = null,
  onRewind,
  onSwitchModel,
  onSignIn,
  signInLabel = "",
  signedInAgain = false,
  onEditConfig,
  model = "",
  onDismiss,
  onGoBack,
  onPrefill,
  composer = true,
  className,
}) {
  const base = describeTurnError(error, { canRewind: !!onRewind, signIn: !!onSignIn, model });
  const view = base.category === "rate_limit" ? usageLimitView(base, error, limitReset) : base;
  const errorKey = `${turnId ?? ""}\0${error?.message ?? ""}\0${typeof error?.codexErrorInfo === "string" ? error.codexErrorInfo : JSON.stringify(error?.codexErrorInfo ?? null)}\0${error?.additionalDetails ?? ""}`;
  const [latchedFor, setLatchedFor] = useState(null);
  const latched = latchedFor !== null && latchedFor.error === error && latchedFor.key === errorKey;
  const [reviewing, setReviewing] = useState(false);

  if (view.category === "auth" && signedInAgain) {
    return (
      <div className="w-full" data-turn-error="marker" data-turn-id={turnId} data-error-category={view.category} data-signed-in-again="">
        <CdsBanner
          variant="neutral"
          data-testid="message-warning"
          icon={<CdsIcon name="Check" size="md" className="text-secondary" />}
          className={clsx("cds-banner w-full", className)}
        >
          {t("Signed in again")}
        </CdsBanner>
      </div>
    );
  }

  if (variant === "marker") {
    return (
      <div className="w-full" data-turn-error="marker" data-turn-id={turnId} data-error-category={view.category}>
        <CdsBanner
          variant="neutral"
          data-testid="message-warning"
          icon={<CdsIcon name="Info" size="md" className="text-secondary" />}
          className={clsx("cds-banner w-full", className)}
        >
          {view.markerLabel || view.headline}
        </CdsBanner>
      </div>
    );
  }

  const latch = (action) => () => {
    const token = { error, key: errorKey };
    setLatchedFor(token);
    const release = () => {
      setLatchedFor((prev) => (prev === token ? null : prev));
    };
    try {
      const out = action();
      if (out === false || (out && typeof out === "object" && out.handled === false)) {
        release();
        return out;
      }
      if (out && typeof out.then === "function") {
        return out.then(
          (res) => {
            if (res === false || (res && typeof res === "object" && res.handled === false)) release();
            return res;
          },
          () => { release(); },
        );
      }
      return out;
    } catch {
      release();
      return undefined;
    }
  };

  const canSignIn = Boolean(view.signIn && onSignIn && !latched);
  const canCompact = Boolean(view.compactHelps && onCompact && !latched);
  const canRetry = Boolean(view.retryHelps && onRetry && !latched);
  const primary = canSignIn ? "signIn" : canCompact ? "compact" : canRetry ? "retry" : null;
  const buttonVariant = (name) => (primary === name ? "primary" : "secondary");

  const misaligned = view.category === "misalignment";
  const actionList = [];
  if (view.rewindHelps && onRewind && !latched) {
    actionList.push(<CdsButton key="rewind" variant="secondary" size="sm" onClick={latch(onRewind)}>{t("Rewind")}</CdsButton>);
  }
  if (canCompact) {
    actionList.push(<CdsButton key="compact" variant={buttonVariant("compact")} size="sm" onClick={latch(onCompact)}>{t("Compact session")}</CdsButton>);
  }
  if (view.category === "rate_limit" && onViewUsage) {
    actionList.push(<CdsButton key="usage" variant="secondary" size="sm" onClick={onViewUsage}>{t("View usage")}</CdsButton>);
  }
  if (view.settingsPage && onOpenSettings) {
    actionList.push(<CdsButton key="settings" variant="secondary" size="sm" onClick={() => onOpenSettings(view.settingsPage)}>{t("Open settings")}</CdsButton>);
  }
  if (view.platformUrl && onOpenLink) {
    actionList.push(<CdsButton key="platform" variant="secondary" size="sm" onClick={() => onOpenLink(view.platformUrl)}>{t("Open DeepSeek Platform")}</CdsButton>);
  }
  if (view.modelSwitchHelps && onSwitchModel && !latched) {
    actionList.push(<CdsButton key="switch-model" variant="secondary" size="sm" onClick={onSwitchModel}>{t("Switch model")}</CdsButton>);
  }
  if (onGoBack) {
    actionList.push(
      <CdsButton
        key="go-back"
        variant="secondary"
        size="sm"
        icon="ArrowReturn"
        data-cowork-action="go-back"
        onClick={async () => { const text = await onGoBack(); if (text) onPrefill?.(text); }}
      >
        {t("Go back")}
      </CdsButton>,
    );
  }
  if (canRetry) {
    actionList.push(<CdsButton key="retry" variant={buttonVariant("retry")} size="sm" onClick={latch(onRetry)}>{t("Try again")}</CdsButton>);
  }
  if (canSignIn) {
    actionList.push(<CdsButton key="sign-in" variant="primary" size="sm" onClick={onSignIn}>{signInLabel || t("Sign in")}</CdsButton>);
  }
  if (misaligned && view.findings && !reviewing) {
    actionList.push(<CdsButton key="review" variant="secondary" size="sm" onClick={() => setReviewing(true)}>{t("Review findings")}</CdsButton>);
  }
  if (misaligned && onNewSession && !latched) {
    actionList.push(<CdsButton key="new-session" variant={view.findings ? "secondary" : "primary"} size="sm" onClick={latch(onNewSession)}>{t("New session")}</CdsButton>);
  }
  if (misaligned && reviewing && view.continueMessage && onContinue && !latched) {
    actionList.push(<CdsButton key="acknowledge" variant="primary" size="sm" onClick={latch(() => onContinue(view.continueMessage))}>{t("Acknowledge findings and continue")}</CdsButton>);
  }
  if (view.links && onOpenLink) {
    view.links.forEach((link, index) => {
      actionList.push(
        <CdsButton key={link.url} variant={index === view.links.length - 1 ? "primary" : "secondary"} size="sm" onClick={() => onOpenLink(link.url)}>
          {link.label}
        </CdsButton>,
      );
    });
  }
  if (view.editConfig && onEditConfig) {
    actionList.push(<CdsButton key="edit-config" variant="secondary" size="sm" onClick={onEditConfig}>{t("Open config")}</CdsButton>);
  }
  if (view.category === "session_budget" && onNewSession && !latched) {
    actionList.push(<CdsButton key="budget-new" variant="primary" size="sm" onClick={latch(onNewSession)}>{t("New session")}</CdsButton>);
  }

  const notRetryableHint = initFailedHint({ startNotRetryable: error?.startNotRetryable === true });
  const hint = notRetryableHint ?? turnErrorHint(view, { retry: canRetry, composer });
  const resuming = autoContinue?.armed && limitReset?.resetsAtMs
    ? t("Auto-resuming at {time}", { time: new Date(limitReset.resetsAtMs).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }) })
    : null;
  const bodyText = view.hint ? (resuming ?? hint) : null;
  const hasDetailLines = Boolean(bodyText || onGoBack || (misaligned && reviewing && view.findings));

  return (
    <div className="w-full" data-turn-error="card" data-turn-id={turnId} data-error-category={view.category}>
      <CdsBanner
        variant="neutral"
        role="alert"
        data-testid="message-warning"
        actionAlign={hasDetailLines ? "center" : "first-line"}
        icon={<CdsIcon name="Info" size="md" className="text-secondary" />}
        onDismiss={onDismiss}
        action={actionList.length > 0 ? <>{actionList}</> : undefined}
        className={clsx("cds-banner w-full", className)}
      >
        {/* web-live-482626c0a9 shared-frame#yA: title (font-medium font-header) + mt-[2px] text-secondary body */}
        {hasDetailLines ? (
          <>
            <div className="font-medium font-header">{view.headline}</div>
            {bodyText && <div className="mt-[2px] text-secondary">{bodyText}</div>}
            {misaligned && reviewing && view.findings && (
              <div className="mt-2 rounded bg-alpha-1 px-2.5 py-2 text-footnote text-secondary whitespace-pre-wrap break-words" role="region" aria-label={t("Findings")}>
                {view.findings}
              </div>
            )}
            {onGoBack && <div className="mt-[2px] text-secondary">{t("You can edit your message and send it again.")}</div>}
          </>
        ) : (
          view.headline
        )}
      </CdsBanner>
    </div>
  );
}

/**
 * C31: Neutral CDS Banner for truncated / ended-early responses (web-live-482626c0a9 ca2621de4#Yn / #jn).
 * Single-line 52px neutral Banner: "This response ended early." + right-aligned secondary "Continue" button.
 */
export function SourceChatEndedEarlyBanner({
  message,
  hint = null,
  actionLabel,
  onContinue,
  disabled = false,
  className,
}) {
  const sentence = message || t("This response ended early.");
  const cta = actionLabel || t("Continue");
  return (
    <div className="w-full" data-leaves-at-continue="">
      <CdsBanner
        variant="neutral"
        data-testid="message-warning"
        icon={<CdsIcon name="Info" size="md" className="text-secondary" />}
        action={onContinue ? (
          <CdsButton variant="secondary" size="sm" disabled={disabled} onClick={onContinue}>
            {cta}
          </CdsButton>
        ) : undefined}
        className={clsx("cds-banner w-full", className)}
      >
        {sentence}
        {hint ? <> {hint}</> : null}
      </CdsBanner>
    </div>
  );
}
