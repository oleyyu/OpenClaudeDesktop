// claude-6.28899.6-1to1-20261130 code-38: 6.28899.6 TurnErrorCard ported from
// cb1a6e506-D-cRvWf-.js#se (redesigned card, default) and #ge (classic band card), with icon maps from
// shared-18-D9aEQHpt.js#XO/#YO, error-text parser from c7fb5ec3d-hKh-7UWQ.js#p/#f, and init_failed copy from
// ce7ba0094-LkuoAk4p.js. Host-side port on cds-core (without touching code-6-ports.mjs or extract-code-transcript.mjs).
import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { CdsButton, CdsCollapsible, CdsIcon } from "./cds-core.mjs";
import { createClipboardFeedback } from "./clipboard-feedback.mjs";
import { t } from "../electron/i18n/index.mjs";

// 6.28899.6 shared-18-D9aEQHpt.js#XO / #YO
export const ERROR_ICON_TONE = Object.freeze({
  warning: "text-danger",
  usage: "text-danger",
  offline: "text-secondary [:is(.dframe-sidebar,.km-list)_&]:text-primary",
  info: "text-secondary [:is(.dframe-sidebar,.km-list)_&]:text-primary",
  wait: "text-secondary [:is(.dframe-sidebar,.km-list)_&]:text-primary",
});
export const ERROR_ICON_NAME = Object.freeze({
  warning: "Warning",
  usage: "UsageGaugeHigh",
  offline: "CloudSlash",
  info: "Info",
  wait: "Clock",
});

// 6.28899.6 ce7ba0094-LkuoAk4p.js (id: "p5COqwlJ5v"): init_failed when startNotRetryable === true.
export const INIT_FAILED_NOT_RETRYABLE_HINT = "Starting a new session won’t help until the problem that stopped this one is fixed.";
export function initFailedHint({ startNotRetryable = false } = {}) {
  return startNotRetryable ? t(INIT_FAILED_NOT_RETRYABLE_HINT) : undefined;
}

const keepFocus = (event) => event.preventDefault();
const REQUEST_ID_RE = /^req_[A-Za-z0-9_-]{8,128}$/;

// 6.28899.6 c7fb5ec3d-hKh-7UWQ.js#p/#f: parse API Error text into { body, status, requestId, messageId }.
export function parseErrorDetails(raw, { isErrorText = false, requestIdTrusted = false } = {}) {
  if (!raw) return undefined;
  if (!isErrorText) return { body: raw, status: undefined, requestId: undefined, messageId: undefined };
  let text = String(raw).trim();
  let status;
  const paren = /^API Error\s*\((\d{3})\):?\s*/i.exec(text);
  const plain = !paren && /^API Error:?\s*(\d{3})\s+(?=[A-Z[{(])/i.exec(text);
  if (paren) { status = paren[1]; text = text.slice(paren[0].length); }
  else if (plain) { status = plain[1]; text = text.slice(plain[0].length); }
  let body = text, requestId, messageId;
  const trimmed = text.trim();
  if (trimmed.startsWith("{")) {
    try {
      const parsed = JSON.parse(trimmed);
      if (typeof parsed?.error?.message === "string" && parsed.error.message.trim()) body = parsed.error.message.trim();
      else if (typeof parsed?.message === "string" && parsed.message.trim()) body = parsed.message.trim();
      if (typeof parsed?.request_id === "string") requestId = parsed.request_id;
      else if (typeof parsed?.error?.request_id === "string") requestId = parsed.error.request_id;
      if (typeof parsed?.message_id === "string") messageId = parsed.message_id;
    } catch { /* keep raw body */ }
  }
  if (!requestId) {
    const m = /\brequest_id["']?\s*[:=]\s*["']?(req_[A-Za-z0-9_-]{8,128})/i.exec(raw);
    if (m) requestId = m[1];
  }
  if (requestId && !requestIdTrusted && !REQUEST_ID_RE.test(requestId)) requestId = undefined;
  return { body, status, requestId, messageId };
}

// 6.28899.6 cb1a6e506-D-cRvWf-.js#V: condense >500-char body for briefDetails mode.
export function briefErrorBody(text) {
  if (!text) return text;
  const trimmed = text.trim();
  if (trimmed.length <= 500) return text;
  let cut = 0;
  for (const m of trimmed.matchAll(/[.!?](?=\s)|[\u3002\uFF01\uFF1F]/g)) {
    if (m.index + 1 > 300) break;
    cut = m.index + 1;
  }
  if (cut < 100) for (cut = 300; cut > 0 && !/\s/.test(trimmed[cut] ?? ""); ) cut--;
  if (cut < 100) cut = /[\uD800-\uDBFF]/.test(trimmed[299] ?? "") ? 299 : 300;
  const tail = trimmed.slice(-160).replace(/^\S*\s+|^[\uDC00-\uDFFF]/, "");
  return `${trimmed.slice(0, cut).trimEnd()}\u2026 ${tail}`;
}

function joinCopyText({ top, details, facts, sections, remediation }) {
  return [
    top,
    details,
    facts,
    ...(sections ?? []).filter((s) => s?.text).map((s) => `${s.label}\n${s.text}`),
    remediation,
  ].filter(Boolean).join("\n\n");
}

// 6.28899.6 cb1a6e506-D-cRvWf-.js#H: Copy details button (ghost iconOnly by default, or secondary sm labelled).
function CopyDetailsButton({ details, className, labelled = false }) {
  const [state, setState] = useState("idle");
  const controller = useRef(null);
  useLayoutEffect(() => {
    const feedback = createClipboardFeedback({
      writeText: (value) => typeof navigator === "undefined" || !navigator.clipboard?.writeText
        ? Promise.reject(new Error("Clipboard unavailable")) : navigator.clipboard.writeText(value),
      onState: setState,
    });
    controller.current = feedback;
    return () => { controller.current = null; feedback.dispose(); };
  }, []);
  useLayoutEffect(() => { controller.current?.setText(details); }, [details]);
  const copied = state === "copied";
  const label = copied ? t("Copied") : t("Copy details");
  const icon = copied ? "Check" : "Copy";
  const onClick = () => { void controller.current?.copy(); };
  return <span className={className}>
    {labelled
      ? <CdsButton variant="secondary" size="sm" icon={icon} onClick={onClick} onMouseDown={keepFocus}>{label}</CdsButton>
      : <CdsButton variant="ghost" size="base" iconOnly icon={icon} aria-label={label} onClick={onClick} onMouseDown={keepFocus} />}
  </span>;
}

// 6.28899.6 cb1a6e506-D-cRvWf-.js#q: Show more / Show less toggle.
function ShowMoreToggle({ showsAll, onToggle }) {
  return <CdsButton variant="ghost" size="xs" flush className="self-start" aria-expanded={showsAll} onClick={onToggle} onMouseDown={keepFocus}>
    <span className="text-secondary group-hover/btn:text-primary">{showsAll ? t("Show less") : t("Show more")}</span>
  </CdsButton>;
}

// 6.28899.6 cb1a6e506-D-cRvWf-.js#U: actions beside headline+hint when card is >= 26rem wide.
function ActionsBeside({ buttons, children }) {
  return <div className="@container">
    <div className="flex flex-col @[26rem]:flex-row @[26rem]:items-center">
      <div className="min-w-0 grow">{children}</div>
      {buttons ? <div className="flex shrink-0 items-center justify-end gap-sm px-lg pb-lg @[26rem]:ps-0 @[26rem]:pb-0">{buttons}</div> : null}
    </div>
  </div>;
}

// 6.28899.6 cc825d88f#I + #F: focus hand-back after pressing a card action or Dismiss.
function useFocusHandBack(cardRef, onFocusHandBack, actions, secondaryActions, focusKey) {
  const pressedRef = useRef(false);
  const hadFocusRef = useRef(false);
  const notePress = useCallback(() => { pressedRef.current = true; }, []);
  const handBack = useCallback((el) => {
    if (!el) return false;
    if (typeof onFocusHandBack === "function") return onFocusHandBack(el) !== false;
    return false;
  }, [onFocusHandBack]);
  useEffect(() => {
    const el = cardRef.current;
    if (!el || !pressedRef.current) return;
    const doc = el.ownerDocument;
    const lost = !doc.activeElement || doc.activeElement === doc.body;
    if (lost) {
      pressedRef.current = false;
      if (!handBack(el) && focusKey !== undefined) el.focus({ preventScroll: true });
    }
  }, [cardRef, actions, secondaryActions, focusKey, handBack]);
  useEffect(() => {
    if (focusKey === undefined) return;
    const el = cardRef.current;
    if (!el) return;
    if (pressedRef.current || hadFocusRef.current) {
      const doc = el.ownerDocument;
      const lost = !doc.activeElement || doc.activeElement === doc.body;
      if (lost && !handBack(el)) el.focus({ preventScroll: true });
    }
    hadFocusRef.current = true;
  }, [cardRef, focusKey, handBack]);
  return { notePress };
}

// 6.28899.6 cb1a6e506-D-cRvWf-.js#ne + #ae: redesigned inline details + actions section.
function ErrorDetailsInline({ details, detailsIsErrorText = false, requestIdTrusted = false, guide, guideCopy, top, facts, factsCopy,
  sections, brief, staysWhole = false, belowDetails, remediation, findOmitted = false, viewDetails = true, actions }) {
  const [showsAll, setShowsAll] = useState(false);
  const [prevDetails, setPrevDetails] = useState(details);
  if (prevDetails !== details) { setPrevDetails(details); setShowsAll(false); }
  const textRef = useRef(null);
  const [overflows, setOverflows] = useState(false);
  const sectionId = useId();
  const parsed = parseErrorDetails(details, { isErrorText: detailsIsErrorText, requestIdTrusted });
  const visibleSections = (sections ?? []).filter((s) => s?.text);
  const hasDetails = Boolean(parsed?.body || parsed?.requestId || (viewDetails && parsed?.status) || guide || top || facts || visibleSections.length || remediation);
  const briefView = brief && viewDetails && parsed ? { ...parsed, body: briefErrorBody(parsed.body) } : parsed;
  const view = showsAll ? parsed : briefView;
  const copyText = joinCopyText({
    top: [!guideCopy && brief?.lineCopy, guideCopy, top && `${top.text} ${top.command}`].filter(Boolean).join("\n\n") || undefined,
    details,
    facts: factsCopy ?? facts,
    sections: visibleSections,
    remediation,
  });
  const clampable = !brief && !staysWhole;
  useLayoutEffect(() => {
    const el = textRef.current;
    if (!el || !clampable || showsAll) return;
    setOverflows(el.scrollHeight > el.clientHeight + 1);
  }, [clampable, showsAll, copyText]);
  if (!hasDetails && !actions && !belowDetails) return null;
  const shownSections = brief?.sections && !showsAll ? brief.sections.filter((s) => s?.text) : visibleSections;
  const shownFacts = brief?.facts !== undefined && !showsAll ? brief.facts : facts;
  const shownGuide = guide || brief?.line;
  const briefTruncated = Boolean(brief && (briefView?.body !== parsed?.body || (brief.sections && visibleSections.length > shownSections.length)));
  const canToggle = brief ? briefTruncated : overflows;
  const hasBoxContent = Boolean(view?.body || shownFacts || shownSections.length || remediation || view?.status || view?.requestId);
  return <div className="flex flex-col self-stretch">
    {hasDetails && <div data-testid="error-details" className="contain-inline-size px-lg pt-md last:pb-lg"
      {...(findOmitted ? { "data-find-omitted": "" } : undefined)}>
      <div className="flex flex-col gap-sm">
        {shownGuide ? <div className="text-footnote text-secondary select-text">{shownGuide}</div> : null}
        {(top || hasBoxContent || canToggle) ? <div className="relative flex min-h-[calc(var(--cds-h-control)+--spacing(2))] flex-col gap-xs rounded-card bg-alpha-1 py-sm ps-md pe-[calc(var(--cds-h-control)+--spacing(1)+var(--cds-pad-sm))] text-footnote text-secondary">
          {top ? <>
            <span className="whitespace-pre-wrap break-words select-text text-primary">{top.text}</span>
            {top.command ? <code dir="ltr" className="min-w-0 font-mono-ui text-code text-primary select-text">{top.command}</code> : null}
          </> : null}
          {hasBoxContent ? <div ref={textRef} tabIndex={-1}
            className={`whitespace-pre-wrap break-words select-text hide-focus-ring focus-visible:shadow-focus focus-visible:outline-hidden ${clampable && !showsAll ? "line-clamp-3" : ""}`}>
            {view?.body ? <div className="not-first:mt-1">{view.body}</div> : null}
            {shownFacts ? <div className="not-first:mt-1">{shownFacts}</div> : null}
            {shownSections.map((entry, idx) => <div key={`${idx}-${entry.label}`} role="group" aria-labelledby={`${sectionId}-${idx}`} className="not-first:mt-1">
              <div id={`${sectionId}-${idx}`} className="text-muted-as-secondary">{entry.label}</div>
              <div className={entry.reported ? "font-mono-ui" : undefined}>{entry.text}</div>
            </div>)}
            {remediation ? <div className="not-first:mt-1">{remediation}</div> : null}
            {(view?.status || view?.requestId) ? <div className="not-first:mt-1 text-muted-as-secondary break-all">
              {view.status ? <div>{t("Status: {status}", { status: view.status })}</div> : null}
              {view.requestId ? <div>{t("Request ID: {requestId}", { requestId: view.requestId })}</div> : null}
              {view.messageId ? <div>{t("Message ID: {messageId}", { messageId: view.messageId })}</div> : null}
            </div> : null}
          </div> : null}
          {canToggle ? <ShowMoreToggle showsAll={showsAll} onToggle={() => setShowsAll((v) => !v)} /> : null}
          {copyText ? <CopyDetailsButton details={copyText} className="absolute top-1 end-1 flex" /> : null}
        </div> : null}
      </div>
    </div>}
    {belowDetails}
    {actions ? <div className="flex min-w-0 max-w-full items-center justify-end gap-sm [&_button]:min-w-0 [&_button]:shrink [&_button]:overflow-hidden [&_button:last-child]:shrink-0 [&_button[data-cds-icon-only]]:shrink-0 px-lg pb-lg pt-lg">
      {actions}
    </div> : null}
  </div>;
}

// 6.28899.6 cb1a6e506-D-cRvWf-.js#de + #me: classic "View details" disclosure bar (for ge).
function ErrorDetailsDisclosure({ details, detailsIsErrorText = false, requestIdTrusted = false, guide, top, facts, factsCopy,
  sections, brief, remediation, defaultOpen = false, findOmitted = false, viewDetails = true, actions }) {
  const [open, setOpen] = useState(defaultOpen);
  const [showsAll, setShowsAll] = useState(false);
  const parsed = parseErrorDetails(details, { isErrorText: detailsIsErrorText, requestIdTrusted });
  const visibleSections = (sections ?? []).filter((s) => s?.text);
  const hasDetails = Boolean(parsed?.body || parsed?.requestId || (viewDetails && parsed?.status) || guide || top || facts || visibleSections.length || remediation);
  if (!hasDetails && !actions) return null;
  const briefView = brief && viewDetails && parsed ? { ...parsed, body: briefErrorBody(parsed.body) } : parsed;
  const view = showsAll ? parsed : briefView;
  const copyText = joinCopyText({ top: top && `${top.text} ${top.command}`, details, facts: factsCopy ?? facts, sections: visibleSections, remediation });
  return <CdsCollapsible.Root open={open} onOpenChange={setOpen} className="flex flex-col self-stretch">
    <div className="flex min-w-0 max-w-full flex-wrap items-center gap-x-lg gap-y-sm px-lg pb-lg pt-md">
      {hasDetails ? <CdsCollapsible.Trigger caretPosition="end" className="shrink-0 whitespace-nowrap text-footnote text-secondary hover:text-primary">
        <span className="text-current-control">{t("View details")}</span>
      </CdsCollapsible.Trigger> : null}
      {actions ? <div className="ms-auto flex min-w-0 max-w-full flex-wrap items-center justify-end gap-sm">{actions}</div> : null}
    </div>
    {hasDetails ? <CdsCollapsible.Panel className="contain-inline-size" {...(findOmitted ? { "data-find-omitted": "" } : undefined)}>
      <div className="border-t px-lg py-lg">
        <div className="flex flex-col gap-sm">
          {guide ? <div className="text-footnote text-secondary select-text">{guide}</div> : null}
          <div className="relative flex min-h-[calc(var(--cds-h-control)+--spacing(2))] flex-col gap-xs rounded-card bg-alpha-1 py-sm ps-md pe-[calc(var(--cds-h-control)+--spacing(1)+var(--cds-pad-sm))] text-footnote text-secondary">
            {view?.body ? <span className="whitespace-pre-wrap break-words select-text">{view.body}</span> : null}
            {facts ? <span className="whitespace-pre-wrap break-words select-text">{facts}</span> : null}
            {(view?.status || view?.requestId) ? <div className="flex flex-col text-muted-as-secondary break-all select-text">
              {view.status ? <span>{t("Status: {status}", { status: view.status })}</span> : null}
              {view.requestId ? <span>{t("Request ID: {requestId}", { requestId: view.requestId })}</span> : null}
              {view.messageId ? <span>{t("Message ID: {messageId}", { messageId: view.messageId })}</span> : null}
            </div> : null}
            {copyText ? <CopyDetailsButton details={copyText} className="absolute top-1 end-1 flex" /> : null}
          </div>
          {brief && briefView?.body !== parsed?.body ? <ShowMoreToggle showsAll={showsAll} onToggle={() => setShowsAll((v) => !v)} /> : null}
        </div>
      </div>
    </CdsCollapsible.Panel> : null}
  </CdsCollapsible.Root>;
}

/**
 * 6.28899.6 cb1a6e506-D-cRvWf-.js#se (default) / #ge (`classic: true`):
 * Redesigned card drops the bg-alpha-1 header band, uses text-body-medium headline, wraps the icon in
 * `flex h-[1lh] shrink-0 items-center`, sets `pt-sm last:pb-lg` on hint, adds data-error-kind / data-error-form,
 * explain, briefDetails, actionsBeside, and onFocusHandBack.
 */
export function TurnErrorCard6({
  errorKind, headline, hint, busy = false, details, detailsIsErrorText = false, requestIdTrusted = false,
  defaultDetailsOpen = false, detailsTop, detailsGuide, detailsGuideCopy, detailsFacts, detailsFactsCopy,
  extraDetails, briefDetails, detailsStayWhole = false, announcedBody, copyDetails,
  actions, secondaryActions, actionsBeside = false, options, explain, note, liveNote,
  focusKey, onFocusHandBack, viewDetails = true, icon = "warning", announce, findOmittedDetails = false,
  onDismiss, scope, classic = false,
}) {
  const headingId = useId();
  const cardRef = useRef(null);
  const { notePress } = useFocusHandBack(cardRef, onFocusHandBack, actions, secondaryActions, focusKey);
  const hasHint = hint != null && hint !== "";
  const iconName = icon !== null ? (ERROR_ICON_NAME[icon] ?? ERROR_ICON_NAME.warning) : null;
  const iconTone = icon !== null ? (ERROR_ICON_TONE[icon] ?? ERROR_ICON_TONE.warning) : "";
  const iconEl = icon !== null ? <span className="flex h-[1lh] shrink-0 items-center">
    <CdsIcon name={iconName} size="sm" className={`shrink-0 ${iconTone}`} />
  </span> : null;
  const dismissEl = onDismiss ? <span className="-me-pad-xs flex h-[1lh] shrink-0 items-center" onClickCapture={notePress}>
    <CdsButton variant="ghost" iconOnly size="sm" icon="X" aria-label={t("Dismiss")} onMouseDown={keepFocus} onClick={onDismiss}
      className="text-muted-as-secondary hover:text-primary" />
  </span> : null;
  const wrappedActions = secondaryActions || actions
    ? <span className="contents" onClickCapture={notePress}>{secondaryActions}{actions}</span>
    : undefined;
  const cardClass = `epitaxy-card-outline-layer flex w-fit min-w-[min(480px,100%)] max-w-full rounded-card flex-col overflow-clip select-text hide-focus-ring focus-visible:shadow-focus focus-visible:outline-hidden ${scope?.className ?? ""}`.trim();
  const groupProps = focusKey !== undefined ? { tabIndex: -1, role: "group", "aria-labelledby": headingId } : undefined;
  const formAttr = errorKind === undefined ? undefined : "card";
  const srAnnounce = announce ? <span role={announce} className="sr-only">{headline}{announcedBody ? ` ${announcedBody}` : ""}{hasHint ? ` ${hint}` : ""}</span> : null;
  const srLiveNote = liveNote !== undefined ? <span role="status" className="sr-only">{liveNote}</span> : null;

  if (classic && !actionsBeside) {
    return <div {...scope} ref={cardRef} {...groupProps} data-error-kind={errorKind} data-error-form={formAttr}
      aria-busy={busy || undefined} className={cardClass}>
      {srAnnounce}
      {srLiveNote}
      <div className="flex items-start gap-md bg-alpha-1 px-lg py-md text-body contain-inline-size">
        {iconEl}
        <span id={headingId} className="min-w-0 grow text-primary break-words">{headline}</span>
        {dismissEl}
      </div>
      <div className="flex flex-col gap-md px-lg pt-lg pb-md last:pb-lg empty:hidden contain-inline-size">
        {hasHint ? <span className="text-body text-secondary whitespace-pre-line break-words">{hint}</span> : null}
        {explain}
        {options ? <div className="flex flex-wrap items-center gap-1 empty:hidden">{options}</div> : null}
        {note ? <span className="text-footnote text-secondary empty:hidden">{note}</span> : null}
      </div>
      <ErrorDetailsDisclosure details={details} detailsIsErrorText={detailsIsErrorText} requestIdTrusted={requestIdTrusted}
        defaultOpen={defaultDetailsOpen} guide={detailsGuide} top={detailsTop} facts={detailsFacts} factsCopy={detailsFactsCopy}
        sections={extraDetails} brief={briefDetails} remediation={copyDetails} findOmitted={findOmittedDetails}
        viewDetails={viewDetails} actions={wrappedActions} />
    </div>;
  }

  // 6.28899.6 cb1a6e506-D-cRvWf-.js#se (redesigned card)
  const headAndHint = <>
    <div className="flex items-start gap-xs px-lg pt-lg last:pb-lg text-body contain-inline-size">
      {iconEl}
      <span id={headingId} className="min-w-0 grow text-body-medium text-primary break-words">{headline}</span>
      {dismissEl}
    </div>
    {hasHint ? <div className="px-lg pt-sm last:pb-lg contain-inline-size">
      <span className="text-body text-secondary whitespace-pre-line break-words">{hint}</span>
    </div> : null}
  </>;
  const belowDetails = options || note ? <div className="flex flex-col gap-md px-lg last:pb-lg [&:has(>:not(:empty))]:pt-md contain-inline-size">
    {options ? <div className="flex flex-wrap items-center gap-1 empty:hidden">{options}</div> : null}
    {note ? <span className="text-footnote text-secondary empty:hidden">{note}</span> : null}
  </div> : null;

  return <div {...scope} ref={cardRef} {...groupProps} data-error-kind={errorKind} data-error-form={formAttr}
    aria-busy={busy || undefined} className={cardClass}>
    {srAnnounce}
    {srLiveNote}
    {actionsBeside ? <ActionsBeside buttons={wrappedActions}>{headAndHint}</ActionsBeside> : headAndHint}
    {explain ? <div className="flex flex-col gap-md px-lg pt-lg empty:hidden contain-inline-size">{explain}</div> : null}
    <ErrorDetailsInline details={details} detailsIsErrorText={detailsIsErrorText} requestIdTrusted={requestIdTrusted}
      guide={detailsGuide} guideCopy={detailsGuideCopy} top={detailsTop} facts={detailsFacts} factsCopy={detailsFactsCopy}
      sections={extraDetails} brief={briefDetails} staysWhole={detailsStayWhole} belowDetails={belowDetails}
      remediation={copyDetails} findOmitted={findOmittedDetails} viewDetails={viewDetails}
      actions={actionsBeside ? undefined : wrappedActions} />
  </div>;
}
