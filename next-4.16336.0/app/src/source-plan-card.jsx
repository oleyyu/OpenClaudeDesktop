// Plan approval card: 6.28899.6 cc32965c2-BtwUANAc.js#Hh (claude-6.28899.6-1to1-20261130 code-39; 3.6556.2 was Fs),
// the card the tool approval area picks for ExitPlanMode. Here it answers the DeepSeek bridge's exit_plan_mode review
// (question id 'plan-review'); the shared runtime owns submission and identity.
import React, { useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { planCommentsStore, planFeedbackWithComments } from "./inline-comments.mjs";
import { useApprovalDraft } from "./use-approval-draft.js";
import { PLAN_TARGETS, planReviewResponse } from "./approval-draft-model.mjs";
import { icuFormat } from "./approval-card-model.mjs";
import { APPROVAL_CARD_BODY, ApprovalAdaptiveLabel, ApprovalAllowArm, PLAIN_CARD_SHELL, currentlyVisible, useHotkeyArming } from "./source-approval-card.jsx";
import { LO as escapeBidi } from "./generated/approval-titles/shared-9-CM21XrJw.mjs";
import { SourceQuestionCard } from "./source-question-card.jsx";
import { useCardHotkeys } from "./use-card-hotkeys.js";
// host-wiring code-b: the parts the card draws in its own rows — the Buttons, the comment Icon, PlanSplitButton's
// SplitDropdownButton, the feedback TextArea and cdsClassNames — are the 4.16336.0 cds-core originals (shared-frame-CJdE5Ria,
// semantic facade). The "Open plan" TextLink is QuestionCardHeader's `trailing` (src/generated/question-card, 3.6556.2
// renders it), so it stays the 3.6556.2 view-tabs one.
import { CdsTextLink } from "./generated/view-tabs/index.js";
import { CdsButton, CdsIcon, CdsSplitDropdownButton, CdsTextArea, cdsClassNames } from "./cds-core.mjs";
// U-ALL-FIX-1126 Q11: the 4.16336.0 header / primary button / window attention (the landing store moved to 4.16336.0).
import { QuestionCardHeader as PlanCardTitle } from "./generated/question-card-v4/card-header.mjs";
import { QuestionPrimaryButton as PlanDecisionButton } from "./generated/question-card-v4/primary-button.mjs";
import { useWindowUnattended } from "./generated/approval-landing-v4/window-attention-hook.mjs";
import { usePersona } from "./use-persona.js";
import { useSourceToasts } from "./source-toast.jsx";
import { assistantName } from "./persona-store.mjs";
import { t } from "../electron/i18n/index.mjs";

// 6.28899.6 cc32965c2-BtwUANAc.js#Ih / #Lh / #Rh: full, short and least accept labels per target mode.
export const PLAN_ACCEPT_LABELS = Object.freeze({
  ask: t("Accept"),
  acceptEdits: t("Accept and allow edits"),
  auto: t("Accept and use auto mode"),
  bypass: t("Accept and bypass permissions"),
});
export const PLAN_ACCEPT_SHORT_LABELS = Object.freeze({
  ask: t("Accept"),
  acceptEdits: t("Allow edits"),
  auto: t("Use auto mode"),
  bypass: t("Bypass permissions"),
});
export const PLAN_ACCEPT_LEAST_LABELS = Object.freeze({
  auto: t("Auto mode"),
});
export const planTargetOf = (target, { bypass = false } = {}) =>
  target === "bypass" ? (bypass ? "bypass" : "auto") : PLAN_TARGETS.includes(target) ? target : "auto";
/** The trust-forward accept options (Hh acceptOptions `A`): acceptEdits and auto, plus bypassPermissions when the
 * session's modes include it. */
export const planAcceptOptions = ({ bypass = false } = {}) => ["acceptEdits", "auto", ...(bypass ? ["bypass"] : [])];
/** 6.28899.6 Hh actions: left Reject (ghost X) / Revise… (ghost Edit, Esc); right Accept (⌘⇧↵, data-approval-plain-accept,
 * only when the target is not Manual) then the primary labelled Ih[mode] (⌘↵, with short/least labels from Lh/Rh).
 * While revising: Back (ghost) and Revise (primary). */
export function planCardActions(target, revising = false, { bypass = false, labels = PLAN_ACCEPT_LABELS, acceptModes } = {}) {
  if (revising) return {
    left: [{ key: "back", label: t("Back"), primary: false }],
    right: [{ key: "revise", label: t("Revise"), primary: true }],
    more: [],
  };
  const mode = planTargetOf(target, { bypass });
  return {
    left: [
      { key: "reject", label: t("Reject"), primary: false, icon: "X", iconOnly: true },
      { key: "revise-open", label: t("Revise…"), primary: false, icon: "Edit", iconOnly: true, keycap: "esc", shortcut: "Escape" },
    ],
    right: [
      ...(mode !== "ask" ? [{ key: "accept", label: labels.ask, primary: false,
        keycap: "cmd+shift+enter", shortcut: "Meta+Shift+Enter Control+Shift+Enter" }] : []),
      { key: "primary", label: labels[mode], shortLabel: mode !== "ask" ? PLAN_ACCEPT_SHORT_LABELS[mode] : undefined,
        leastLabel: PLAN_ACCEPT_LEAST_LABELS[mode], primary: true, keycap: "cmd+enter", shortcut: "Meta+Enter Control+Enter" },
    ],
    more: planAcceptOptions({ bypass }).filter((option) => option !== mode && (!acceptModes || acceptModes.includes(option))).map((option) => ({ mode: option, label: labels[option] })),
  };
}

// c81ea1931 t (cc32965c2 Wa): the buttons keep focus where it is on press.
const keepFocus = (event) => event.preventDefault();
// c30607cef a (cc32965c2 Of): the SplitDropdownButton whose keycap hides while the window is not attended.
function PlanSplitButton(props) {
  const unattended = useWindowUnattended();
  return <CdsSplitDropdownButton {...props} hideShortcut={unattended || (props.hideShortcut ?? false)} />;
}

/** 6.28899.6 cc32965c2#Hh footer: `div.epitaxy-approval-footer flex min-w-0 items-center justify-between gap-sm`
 * with `epitaxy-approval-tight-md` (acceptEdits) or `epitaxy-approval-tight-lg`. Left: ghost icon-only Reject / Revise…
 * (or secondary text buttons for PlanHandoff's Stay in Plan); right: ApprovalAllowArm around plain Accept
 * (`data-approval-plain-accept`, `aria-keyshortcuts`, hidden at max-width:300px when split holds it) and primary Split /
 * Decision button with responsive whole/short/least labels. */
export function PlanDecisions({ left, right, items = [], armKey, enabled = true, busy = false, busyAction = null, keycaps = true,
  readHeld = false, tight = "epitaxy-approval-tight-lg", onAction, onChoose }) {
  const [open, setOpen] = useState(false);
  const hasSplit = items.length > 1 && !readHeld;
  const press = (key) => () => { if (enabled && !busy) onAction(key); };
  const pressAllow = (key) => () => { if (enabled && !busy && !readHeld) onAction(key); };
  const leftButton = (action) => action.iconOnly
    ? <CdsButton key={action.key} variant="ghost" iconOnly icon={action.icon} aria-label={action.label}
        aria-keyshortcuts={action.shortcut} data-approval-action={action.key}
        disabled={!enabled && !busy} busy={busy && busyAction === action.key}
        onMouseDown={keepFocus} onClick={press(action.key)} />
    : <CdsButton key={action.key} variant="secondary" data-approval-action={action.key}
        shortcut={keycaps ? action.keycap : undefined} aria-keyshortcuts={!keycaps ? action.shortcut : undefined}
        disabled={!enabled && !busy} busy={busy && busyAction === action.key}
        onMouseDown={keepFocus} onClick={press(action.key)}>{action.label}</CdsButton>;
  const rightButton = (action) => {
    const allowDisabled = readHeld || (!enabled && !busy);
    if (action.primary) {
      const labelNode = <ApprovalAdaptiveLabel whole={action.label} short={action.shortLabel} least={action.leastLabel} />;
      if (hasSplit) {
        return <PlanSplitButton key={action.key} variant="primary" className="min-w-0 shrink" side="top" align="end"
          aria-label={action.label} label={labelNode} open={open} onOpenChange={setOpen} menuLabel={t("More accept options")}
          disabled={allowDisabled} busy={busy && busyAction === action.key} onPrimaryClick={pressAllow(action.key)}
          shortcut={keycaps ? action.keycap : undefined}
          items={items.map((item) => ({ label: item.label, onSelect: () => { if (enabled && !busy && !readHeld) onChoose(item.mode); } }))} />;
      }
      return <PlanDecisionButton key={action.key} variant="primary" data-approval-action={action.key} data-approval-primary=""
        shortcut={keycaps ? action.keycap : undefined} aria-keyshortcuts={!keycaps ? action.shortcut : undefined}
        disabled={allowDisabled} busy={busy && busyAction === action.key} onMouseDown={keepFocus} onClick={pressAllow(action.key)}>
        {labelNode}
      </PlanDecisionButton>;
    }
    const plainAccept = action.key === "accept";
    const button = <PlanDecisionButton key={action.key} variant="secondary" className="min-w-0"
      data-approval-action={action.key} data-approval-plain-accept={plainAccept ? "" : undefined}
      aria-keyshortcuts={action.shortcut} disabled={allowDisabled} busy={busy && busyAction === action.key}
      onMouseDown={keepFocus} onClick={pressAllow(action.key)}>
      {plainAccept ? <ApprovalAdaptiveLabel whole={action.label} least={<CdsIcon name="Check" size="sm" />} iconAt="least" /> : action.label}
    </PlanDecisionButton>;
    if (!plainAccept) return button;
    return <span key={action.key} className={cdsClassNames("min-w-0", hasSplit && "[@container_(max-width:300px)]:hidden")}>{button}</span>;
  };
  return <div className={cdsClassNames("epitaxy-approval-footer flex min-w-0 items-center justify-between gap-sm", tight)}>
    <div className="flex shrink-0 gap-xs">{left.map(leftButton)}</div>
    <div className="flex min-w-0 justify-end gap-sm"><ApprovalAllowArm armKey={armKey}>{right.map(rightButton)}</ApprovalAllowArm></div>
  </div>;
}

// Is (readable :2650-2730): the inline comments left on the plan, each a row that opens the plan (the quoted text over the
// comment) with a Delete comment X; the count is an sr-only last item.
function PlanComments({ threadId, comments, onOpenPlan }) {
  return <ul className="flex max-h-[176px] scroll-p-[8px] flex-col gap-1 overflow-y-auto -m-[8px] p-[8px]" data-plan-comments="">
    {comments.map((entry) => <li key={entry.id} className="flex items-center gap-0.5 rounded-[5px] bg-alpha-1 pe-1.25 hover:bg-alpha-2">
      <button type="button" onClick={onOpenPlan}
        className="flex min-w-0 flex-1 flex-col gap-0.5 rounded-[5px] p-1.25 text-start focus-visible:outline-hidden hide-focus-ring focus-visible:shadow-focus">
        <span className="flex items-center gap-0.75 text-caption text-muted-as-secondary">
          <CdsIcon name="ChatSimple" size="xs" />
          <span className="truncate">{entry.quote}</span>
        </span>
        <span className="text-body text-primary">{entry.text}</span>
      </button>
      <CdsButton variant="ghost" icon="X" iconOnly className="shrink-0" aria-label={t("Delete comment")} onMouseDown={keepFocus}
        onClick={() => planCommentsStore.remove(threadId, entry.id)} />
    </li>)}
    <li className="sr-only">{icuFormat(t("{count, plural, one {# inline comment} other {# inline comments}} will be sent"), { count: comments.length })}</li>
  </ul>;
}

const composing = (event) => event.isComposing || event.nativeEvent?.isComposing || event.keyCode === 229 || event.nativeEvent?.keyCode === 229;

export function SourcePlanApprovalCard(props) {
  const { ticket, view } = useApprovalDraft(props.runtime, props.request);
  // A malformed review keeps the question card's non-submittable error notice.
  if (view?.phase === "invalid") return <SourceQuestionCard {...props} />;
  if (!ticket || !view || view.phase !== "pending") return null;
  return <PlanCard key={ticket.key} {...props} ticket={ticket} view={view} />;
}

// 6.28899.6 cc32965c2#Hh: extract inline plan text from prop or request payload (ExitPlanMode input.plan).
function resolvePlanText(planText, request) {
  if (planText !== undefined) return typeof planText === "string" ? planText.trim() || null : planText;
  const fromRequest = request?.params?.plan ?? request?.params?.input?.plan ?? request?.params?.questions?.[0]?.plan;
  if (fromRequest === undefined) return undefined;
  return typeof fromRequest === "string" ? fromRequest.trim() || null : null;
}

function PlanCard({ runtime, request, ticket, view, getVisibleThreadId, respond, onResolved = () => {}, onError = () => {},
  isActive = true, menuOpen = false, planTarget, planAcceptModes, bypassAvailable = false, onOpenPlan,
  planText: givenPlanText, inlinePlan = false, readHeld: givenReadHeld }) {
  usePersona(); // the title names the session's assistant
  const root = useRef(null), body = useRef(null), field = useRef(null), headingId = useId();
  const [revising, setRevising] = useState(false), [feedback, setFeedback] = useState("");
  const resolvedPlan = resolvePlanText(givenPlanText, request);
  const planEmpty = resolvedPlan === null;
  const showPlanText = typeof resolvedPlan === "string" && resolvedPlan.length > 0 && (inlinePlan || !onOpenPlan);
  const [scrolledHeld, setScrolledHeld] = useState(false);
  useEffect(() => {
    if (!showPlanText || givenReadHeld !== undefined) { setScrolledHeld(false); return undefined; }
    const el = body.current;
    if (!el) return undefined;
    let reached = false;
    const check = () => {
      const fits = el.scrollHeight <= el.clientHeight + 2;
      const atEnd = el.scrollTop + el.clientHeight >= el.scrollHeight - 2;
      if (fits || atEnd) reached = true;
      setScrolledHeld(!reached);
    };
    check();
    el.addEventListener("scroll", check, { passive: true });
    const RO = el.ownerDocument?.defaultView?.ResizeObserver;
    const ro = RO ? new RO(check) : null;
    ro?.observe(el);
    return () => { el.removeEventListener("scroll", check); ro?.disconnect(); };
  }, [showPlanText, resolvedPlan, givenReadHeld]);
  const readHeld = givenReadHeld !== undefined ? !!givenReadHeld : scrolledHeld;
  // Comments left on the plan in the Plan pane (inline-comments.mjs): Revise sends them before the typed feedback.
  useSyncExternalStore(planCommentsStore.subscribe, planCommentsStore.version, planCommentsStore.version);
  const threadId = ticket.threadId ?? request?.params?.threadId ?? null;
  const comments = threadId ? planCommentsStore.get(threadId) : [];
  // Hh `q = be !== !1 || ct`: with comments the field (and Revise) stay open.
  const hasComments = comments.length > 0, fieldOpen = revising || hasComments;
  const hotkeyArmed = useHotkeyArming(root, ticket.key, isActive);
  const target = planTargetOf(planTarget, { bypass: bypassAvailable });
  const actionable = isActive && typeof respond === "function";
  const busy = view.busy, shortcutEnabled = actionable && !busy && !menuOpen, keycapShown = actionable && !menuOpen;
  // Opening the feedback field focuses it.
  useLayoutEffect(() => { if (revising) field.current?.focus(); }, [revising]);

  // V3-W14-approvals (pane-09): c5da7eb42 KS Ce — a failed send is an error toast, as on the tool card. W14-code r5pa-12 /
  // R5DC-07: SourceToastProvider wraps the root, so the card draws no in-card error line (KS has none).
  const toasts = useSourceToasts();
  const submit = async (action, chosen = target) => {
    if (!actionable || busy) return;
    if (readHeld && action !== "reject" && action !== "revise") return;
    const result = await runtime.submit(ticket, action, respond, {
      getVisibleThreadId, response: planReviewResponse(action, { feedback: action === "revise" ? planFeedbackWithComments(feedback, comments) : feedback, target: chosen }) });
    if (result.status === "answered") { if (threadId && (action === "revise" || action === "primary" || action === "accept" || action === "reject")) planCommentsStore.clear(threadId); onResolved({ request, ticket: result.ticket }); }
    else if (result.status === "error") { toasts?.add?.(result.message, { variant: "danger" }); onError({ request, ticket: result.ticket, message: result.message }); }
  };
  const back = () => {
    setRevising(false); setFeedback("");
    // Card-scoped keys: keep focus in the card once the field unmounts.
    root.current?.focus({ preventScroll: true });
  };
  const onAction = (key) => {
    if (key === "revise-open") { if (!busy) setRevising(true); return; }
    if (key === "back") { if (!busy) back(); return; }
    void submit(key);
  };

  // Key handling (scoped to the card): Escape opens Revise…; ⌘⏎ accepts with the trust-forward target, ⌘⇧⏎ with
  // Manual, after the hotkey arming clock and a fresh visibility check. Off while the feedback field is open.
  function keyDown(event) {
    if (fieldOpen || event.defaultPrevented || composing(event) || event.altKey) return;
    const element = event.target;
    if (element.closest?.('input,textarea,select,[contenteditable]:not([contenteditable="false"]),[role="textbox"],[role="combobox"],[role="menu"],[role="listbox"]')) return;
    if (!shortcutEnabled) return;
    if (event.key === "Escape" && !event.metaKey && !event.ctrlKey && !event.shiftKey) {
      event.preventDefault(); event.stopPropagation();
      if (!event.repeat) setRevising(true);
      return;
    }
    if (event.key !== "Enter" || !(event.metaKey || event.ctrlKey)) return;
    event.preventDefault(); event.stopPropagation();
    if (event.repeat || !hotkeyArmed() || !currentlyVisible(root.current)) return;
    void submit(event.shiftKey && target !== "ask" ? "accept" : "primary");
  }
  // The same keys from outside the card (use-card-hotkeys: the session's empty composer or an unfocused page), so
  // Esc opens Revise… instead of stopping the turn and ⌘⏎ accepts. Off while the field is open (it owns the keys).
  useCardHotkeys(root, shortcutEnabled && !fieldOpen, (key, event) => {
    event.preventDefault(); event.stopPropagation();
    if (event.repeat) return;
    if (key === "escape") { setRevising(true); return; }
    if (!hotkeyArmed() || !currentlyVisible(root.current)) return;
    void submit(key === "submit-shift" && target !== "ask" ? "accept" : "primary");
  }, currentlyVisible);
  // Ke (readable :2418-2436): the feedback field — Escape goes Back (unless comments keep it open), Enter (not
  // Shift+Enter) revises.
  function fieldKeyDown(event) {
    if (composing(event)) return;
    if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); if (!hasComments) back(); return; }
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault(); event.stopPropagation();
      if (!event.repeat) void submit("revise");
    }
  }

  const { left, right } = planCardActions(target, false, { bypass: bypassAvailable, acceptModes: planAcceptModes });
  // 6.28899.6 Hh: when split menu is offered and target !== ask, include plain Accept ("ask") ahead of trust-forward modes.
  const trustOptions = planAcceptOptions({ bypass: bypassAvailable }).filter((option) => !planAcceptModes || planAcceptModes.includes(option));
  const splitModes = target !== "ask" && trustOptions.length > 1 ? ["ask", ...trustOptions] : trustOptions;
  const options = splitModes.map((option) => ({ mode: option, label: PLAN_ACCEPT_LABELS[option] }));
  const tight = target === "acceptEdits" ? "epitaxy-approval-tight-md" : "epitaxy-approval-tight-lg";
  const press = (key) => () => { if (actionable && !busy) onAction(key); };
  const titleSubtitle = planEmpty
    ? t("Claude hasn’t written a plan, so there’s nothing to review.")
    : !showPlanText && typeof resolvedPlan === "string" && resolvedPlan.length > 0 && onOpenPlan
      ? <span className="line-clamp-2 break-words [unicode-bidi:plaintext]">{escapeBidi(resolvedPlan)}</span>
      : undefined;
  return <section ref={root} className={cdsClassNames("source-message", PLAIN_CARD_SHELL, showPlanText ? "vh-max-420:max-h-none" : undefined)}
    data-approval-presentation="card" data-approval-card-root=""
    data-approval-instance={ticket.bridgeApproval.instanceId} data-approval-connection={ticket.bridgeApproval.connectionId}
    data-approval-request-id={String(ticket.requestId)} data-approval-request-id-type={typeof ticket.requestId}
    data-approval-question-kind="plan-review" data-approval-kind="plan" data-plan-revising={revising ? "" : undefined}
    role="group" aria-labelledby={headingId} aria-busy={busy || undefined}
    tabIndex={0} onKeyDown={keyDown} onClick={event => event.stopPropagation()}>
    {/* 6.28899.6 Hh: PlanCardTitle sits above the scrollable body (vh-max-420:max-h-[40vh] when showing inline plan text),
        with optional empty-plan subtitle or 2-line excerpt and "Open plan" trailing link. */}
    <PlanCardTitle titleNamesCard subtitle={titleSubtitle}
      trailing={onOpenPlan && !planEmpty ? <CdsTextLink className={cdsClassNames("text-footnote", "text-body")} onClick={onOpenPlan}>{t("Open plan")}</CdsTextLink> : undefined}>
      <span id={headingId}>{t("{name} proposed a plan", { name: assistantName() })}</span>
    </PlanCardTitle>
    <div ref={body} className={cdsClassNames(APPROVAL_CARD_BODY, showPlanText && "vh-max-420:max-h-[40vh]")}>
      {showPlanText && <div data-testid="approval-plan-text"
        className="whitespace-pre-wrap break-words text-body text-secondary select-text [unicode-bidi:plaintext]">{escapeBidi(resolvedPlan)}</div>}
      {fieldOpen && <>
        {threadId && hasComments && <PlanComments threadId={threadId} comments={comments} onOpenPlan={onOpenPlan} />}
        <CdsTextArea ref={field} rows={3} value={feedback} disabled={busy} onChange={event => setFeedback(event.target.value)} onKeyDown={fieldKeyDown}
          aria-label={t("Plan feedback")} placeholder={hasComments ? t("Anything else to add?") : t("What should change? (optional)")} />
      </>}
    </div>
    {readHeld && !fieldOpen && <p data-testid="approval-read-hint"
      className="epitaxy-approval-read-hint text-footnote text-muted-as-secondary text-end text-balance">
      {t("Scroll to the end to allow this.")}
    </p>}
    {fieldOpen
      ? <div className="epitaxy-approval-footer flex min-w-0 items-center justify-between gap-sm" data-revising="">
          {hasComments ? <span className="[@container_(max-width:350px)]:hidden" />
            : <CdsButton variant="ghost" data-approval-action="back" disabled={!actionable && !busy} onMouseDown={keepFocus} onClick={press("back")}>{t("Back")}</CdsButton>}
          <CdsButton variant="primary" data-approval-action="revise" disabled={!actionable && !busy} busy={busy && view.busyAction === "revise"}
            onMouseDown={keepFocus} onClick={press("revise")}>{t("Revise")}</CdsButton>
        </div>
      : <PlanDecisions left={left} right={right} items={options} armKey={ticket.key} enabled={actionable} busy={busy} busyAction={view.busyAction}
          keycaps={keycapShown} readHeld={readHeld} tight={tight} onAction={onAction} onChoose={(mode) => void submit(mode === "ask" ? "accept" : "primary", mode)} />}
  </section>;
}
