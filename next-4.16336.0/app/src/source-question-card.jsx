// The AskUserQuestion / requestUserInput card in 3.6556.2's dt structure (c9ed5627b-BSPWYeYQ.js dt, exported `t`). The
// rows, the title row, the row pointer handlers and the document-level digit listener are the original bindings
// (src/generated/question-card, scripts/extract-question-card.mjs); the card drives them with the host's question
// runtime (approval-draft-model) in place of dt's question hook (c8cf7b513 Oe), whose state maps as:
//   currentQuestionIndex F = draft.page, selectedIndices I = the chosen rows (-1 Other), highlightedIndex L =
//   `highlight`, otherText R = the answer's customText, handleOptionClick B = applyQuestionKey pick, handleSubmit kt =
//   advance, handleSkip jt = skip, handleBack Mt = navigate(page - 1).
// The shell is dt's Ye (c2d1aeb56 q, `card` presentation) and Xe (c2d1aeb56 Y) with their 3.6556.2 class strings; the
// expanding bodies are c425fb3cf F's `epitaxy-expanding-body` divs; the buttons are view-tabs CdsButton, the primary
// dt's `je` (c30607cef i: CdsButton whose shortcut hides while the window is not attended, shared-10 Fx).
import React, { useId, useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
// host-wiring/chat (4.16336.0): what the card draws in its own markup is the cds-core graph's (shared-frame-CJdE5Ria): Back /
// Skip and the En pager Buttons (Xu → Id), the Other TextArea (oN), the digit Shortcut (ic), the multi-select
// CheckboxIndicator (GC) with its top-align class (HC), and the class joins (Q). The title row's collapse / dismiss Buttons are
// QuestionCardHeader's `trailing` value and the single-select mark is QuestionRadioMark. chat-cowork-1to1 r2 (cowork-r2-02): the
// header and the rows are the 4.16336.0 question-card-v4 graph now, so `trailing` is dt's cds-core Button / Icon (c9ed5627b
// `e(l, { size: "base", variant: "ghost", iconOnly: !0, icon: s, … })`, l = shared-frame Id, ee = lf) and the mark takes the
// cds-core top-align class (c2f6611a3 Wr passes shared-frame HC to Dr).
import { CdsButton, CdsIcon, CdsTextArea, CdsShortcut, CdsCheckboxIndicator, cdsCheckboxTopAlignClass, cdsClassNames } from "./cds-core.mjs";
import { useApprovalDraft } from "./use-approval-draft.js";
import {
  dismissQuestionPayload,
  isQuestionAnswered,
  isQuestionInputSubmit,
  questionCardKeyDown,
  QUESTION_USER_DISMISSED_ANSWER,
} from "./approval-draft-model.mjs";
// chat-cowork-1to1 r2 (cowork-r2-02, partial): the option rows, the row pointer handlers, the answer options and the bidi
// class are the 4.16336.0 originals (src/generated/question-card-v4: c9ed5627b _t over c2f6611a3 hr QuestionOptionButton,
// with data-question-answer, the `relative … gap-0.5` text column with its id, and the link-row arm).
// U-ALL-FIX-1126 Q11 (cowork-r4-11): what is bound to the approval-landing store moved to 4.16336.0 together with every
// other card of that store (source-approval-card.jsx FS/IS/OS → shared-26 cT/lT/eT, its landing / reveal guard, the plan
// card, the btw card watch, the proposal group): markCardPick (approval-landing-v4 I), the digit listener (question-card-v4
// c9ed5627b, the same statements over the 4.16336.0 landing graph) and the primary button (proposal-group-v4 c30607cef i).
import { markCardPick } from "./generated/approval-landing-v4/card-landing.mjs";
import {
  QuestionOptionRow,
  selectedRowClass,
  preventMouseDown,
  otherFieldArrowKeys,
  stopClickPropagation,
} from "./generated/question-card-v4/option-row.mjs";
// chat-cowork-1to1 r1 (cowork-r1-10, partial): the card header is the 4.16336.0 one (shared-33-DtdykY0y rG / _I,
// src/generated/question-card-v4: "text-primary min-h-[24px] shrink-0 …" inside a `contents` wrapper). It holds no state.
import { QuestionCardHeader, questionDisplayText } from "./generated/question-card-v4/card-header.mjs";
// W14-code r4 R4T-02: En's title is c2f6611a3 Nn → cb8c5a88f ii (`T(e, t, n || void 0, void 0, void 0, void 0, void 0, !0)`):
// the question's links, inline code and paths drawn as the transcript draws prose.
import { ii as questionRichText } from "./generated/code-transcript/cb8c5a88f-h6ooJ7Al.mjs";
import { questionRowMouseDown, questionEndsDragSelect } from "./generated/question-card-v4/row-pointer.mjs";
import { questionDigitShortcuts } from "./generated/question-card-v4/digit-shortcuts.mjs";
import { QuestionPrimaryButton } from "./generated/question-card-v4/primary-button.mjs";
import {
  QuestionAnswerOption,
  QuestionRadioMark,
  endsAnswerSelection,
  answerOptionInset,
  preventAnswerMouseDown,
  stopAnswerClick,
} from "./generated/question-card-v4/answer-option.mjs";
import { bidiPlaintext } from "./generated/question-card-v4/bidi.mjs";
import { ApprovalAllowArm, currentlyVisible } from "./source-approval-card.jsx";
import { useCardHotkeys } from "./use-card-hotkeys.js";
import { t } from "../electron/i18n/index.mjs";

// Host hooks: `source-message` keeps the transcript / dock adjacency spacing every card row has (source-session.css), and
// `source-question-card` names the card for the e2e scripts; neither carries a style of its own here.
// c2d1aeb56 V (the card shell) with w = "epitaxy-card-outline" (presentation "card", not host-framed) and dt's
// className "outline-none"; c16f2c953 o (variant "host") adds no class of its own.
const CARD_SHELL = "epitaxy-approval-card relative isolate flex flex-col rounded-card p-[12px] gap-[12px] max-h-[60vh] origin-top @container animate-code-approval-promote group-data-[skip-approval-enter]/approval-dock:animate-none motion-reduce:animate-none";
// c2d1aeb56 Y (the card body) over J's scroll clamp.
const CARD_BODY = "epitaxy-scroll-clamp scroll-fade-y focus-visible:outline-hidden focus-visible:shadow-focus epitaxy-approval-body flex min-h-0 flex-col gap-[12px] overflow-y-auto -mx-[12px] px-[12px] -mt-[4px] pt-[4px] -mb-[8px] pb-[8px] [&>*]:shrink-0";
// dt Z: the "n/m" pill (`style: { height: Me.leading.body.cssVar }`, c25d7186f leading.body = var(--cds-leading-body)).
const PROGRESS_PILL = "grid shrink-0 place-items-center rounded-full bg-warning px-sm text-caption tabular-nums text-warning";
// dt rr: the Other field's height cap (`calc(4lh + 2 * ${Me.pad.sm.cssVar})`).
const OTHER_FIELD_STYLE = { maxHeight: "calc(4lh + 2 * var(--cds-pad-sm))" };

// ── ask-ui-live-482626-20261220: the live claude.ai build 482626c0a9 card (web-live-482626c0a9 shared-904 oz, c2f6611a3 ki) ──
// The GrowthBook gate both presentations read for their new footer (shared-38 uz = `__gb__451963306`: the compact pager in the
// footer, the medium-weight title, the short Skip with ArrowBendUpRight) is not served by the host (host-growthbook.mjs: an
// unlisted flag is off; no value for it is in the official app's cache). The dock card (oz) does not read it; the Code card
// (ki) draws the gate-on branch by default on the user's decision (2026-12-20), see EN_HEADER_PAGED.
// The "ask about this question" button (c2f6611a3 ni / Tr, `__gb__1260225331`, its strings served as `secret:` ids) is unreleased
// and stays off; its slot class (epitaxy-question-asks) is never set.
// shared-904 oz `op`: the card root's inset focus ring (and epitaxy-approval-gives-way, a marker the dock layout reads).
export const CARD_FOCUS_RING = "focus-visible:outline-none focus-visible:after:pointer-events-none focus-visible:after:absolute focus-visible:after:inset-0.5 focus-visible:after:rounded-[calc(theme(--radius-card)-var(--spacing)*0.5)] focus-visible:after:shadow-focus focus-visible:after:outline-hidden focus-visible:after:-outline-offset-2";
// shared-904 YM: a single-select pick's high-contrast bar.
export const CURRENT_NAV_ROW = "current-nav-row forced-colors:relative";
// shared-904 F1: the digit hint, invisible while the card (data-digits-need-focus) does not hold focus.
const DIGIT_HINT = "pointer-events-none flex pointer-coarse:hidden [[data-digits-need-focus]:not(:focus-within)_&]:invisible";
// c2f6611a3 or → shared-55 l0 (`flex flex-wrap gap-x-md gap-y-sm`, class-merged with the caller's): the decision row.
export const DECISION_ROW = (className) => cdsClassNames("flex flex-wrap gap-x-md gap-y-sm", className);

// c30f23f7a T(bodyRef, page, { a: !0 }) with C (`scrollHeight - clientHeight - scrollTop > 1`): whether the card body still
// has content below its fold; re-measured on scroll, resize of the body or a child, and children added or removed.
function useBodyHasMoreBelow(bodyRef, page) {
  const [more, setMore] = useState(false);
  const below = (el) => el.scrollHeight - el.clientHeight - el.scrollTop > 1;
  useLayoutEffect(() => { if (bodyRef.current) setMore(below(bodyRef.current)); }, [bodyRef, page]);
  React.useEffect(() => {
    const el = bodyRef.current;
    if (!el) return;
    let live = true;
    const update = () => { if (live) setMore(below(el)); };
    el.addEventListener("scroll", update, { passive: true });
    el.ownerDocument.fonts?.ready?.then(update);
    const view = el.ownerDocument.defaultView ?? window;
    const resize = new view.ResizeObserver(update);
    resize.observe(el);
    for (const child of el.children) resize.observe(child);
    const mutation = new view.MutationObserver((records) => {
      for (const record of records) {
        for (const node of record.addedNodes) if (node.nodeType === Node.ELEMENT_NODE) resize.observe(node);
        for (const node of record.removedNodes) if (node.nodeType === Node.ELEMENT_NODE) resize.unobserve(node);
      }
      update();
    });
    mutation.observe(el, { childList: true });
    return () => { live = false; el.removeEventListener("scroll", update); mutation.disconnect(); resize.disconnect(); };
  }, [bodyRef]);
  return more;
}

// shared-904 J6 → S6: the "Scroll down" cue at the start of the decision row while the body has more below. It scrolls the body
// by 80% of its height (instant under reduced motion, shared-frame fS); unmounting while focused hands focus to the body.
function ScrollDownCue({ bodyRef, page, leads }) {
  const more = useBodyHasMoreBelow(bodyRef, page);
  const ref = useRef(null);
  useLayoutEffect(() => {
    const cue = ref.current, body = bodyRef.current;
    return () => { if (cue && body && cue.ownerDocument.activeElement === cue) body.focus({ preventScroll: true }); };
  }, [bodyRef, more]);
  if (!more) return null;
  const reduce = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  return (
    <CdsButton ref={ref} variant="ghost" icon="ArrowDown" className={`epitaxy-scroll-down-cue whitespace-nowrap ${leads ? "me-auto" : ""}`}
      onMouseDown={preventMouseDown}
      onClick={() => { const body = bodyRef.current; body?.scrollBy({ top: body.clientHeight * 0.8, behavior: reduce ? "auto" : "smooth" }); }}>
      <span data-scroll-down-label="" className={leads ? "@max-[244px]:sr-only" : "@max-[304px]:sr-only"}>{t("Scroll down")}</span>
    </CdsButton>
  );
}

// c2f6611a3 zr: the multiSelect count, read out (sr-only status) and left out of find.
function SelectedCountStatus({ count }) {
  return <span role="status" data-find-omitted="" className="sr-only select-none">{count === null ? null : t("{count} selected", { count })}</span>;
}

// c2f6611a3 Kr (partial): an option's preview as Markdown; text that reads as code or a drawing (no prose line, Gr / Wr) is
// fenced so it keeps its layout. Live also routes HTML through shared-31 Bt and box drawings through shared-970 ba; the host
// fences HTML and keeps the rest of Kr's tests.
const PREVIEW_PROSE = /^(?:#{2,6} |[-*+\u2022] |\d+[.)] |https?:)|\*\*[^*\n]+\*\*|\]\(http|(?:\p{L}\S{0,30}[ \n]){11}\p{L}|^(?![ \t]*(?:#|\/\/)).*[\p{L}\d)]\p{STerm}$/mu;
const previewLineIsProse = (line) => line.trim() === "" || (!/^[\s|+\u2500-\u259f]|\S {3,}\S/.test(line) && PREVIEW_PROSE.test(line));
export function questionPreviewMarkdown(preview) {
  if (typeof preview !== "string") return undefined;
  const text = preview.replace(/\r\n?/g, "\n");
  if (text.trimStart().startsWith("<")) return "```html\n" + text + "\n```";
  const table = /^ {0,3}\|?[ :]*-+[ :]*\|[ :]*-/m.test(text) && !text.includes("+--");
  const escapedLinks = /https?:|www\.|\][(:]/i.test(text) && /&#?\w+;|\\[^a-z\d\s]/i.test(text);
  if (table || escapedLinks || /^ {0,3}(?:```|~~~|\$\$)/m.test(text)) return text;
  const lines = text.split("\n");
  const first = lines.findIndex((line) => !previewLineIsProse(line));
  if (first === -1) return text;
  const end = lines.findLastIndex((line) => !previewLineIsProse(line)) + 1;
  // Kr: `!Pe(i) && (Wr().test(t) || !/…/m.test(t)) ? void 0 : fenced` (Pe, the box-drawing test, is not ported: false).
  if (PREVIEW_PROSE.test(text) || !/^[ \t]+(?![-*+\u2022] |\d+[.)] )\S|;$|^# .*\n(?:[a-z][\w.-]*: |[A-Z_]+=)/m.test(text)) return text;
  return [...lines.slice(0, first), "```", lines.slice(first, end).join("\n"), "```", ...lines.slice(end)].join("\n");
}
// The Code transcript's Markdown renderer, loaded on first use (source-session.jsx imports this module).
const PreviewMarkdown = React.lazy(() => import("./source-session.jsx").then((module) => ({ default: module.SourceMarkdown })));
// shared-904 iu over c2f6611a3 Rr: the picked single-select option's preview under its row. Arrows / Space scroll it while it
// overflows; with the card holding the arrows, a modified arrow stays here too.
function QuestionOptionPreview({ markdown, cardTakesArrows, className }) {
  const ref = useRef(null);
  return (
    <div ref={ref} role="presentation" onKeyDown={(event) => {
      const box = ref.current?.firstElementChild, arrow = event.key === "ArrowUp" || event.key === "ArrowDown";
      const modified = event.ctrlKey || event.metaKey || event.altKey;
      if (((arrow || event.key === " ") && !modified && box && box.scrollHeight > box.clientHeight) || (cardTakesArrows && arrow && (modified || event.shiftKey)))
        event.stopPropagation();
    }}>
      <div className={`epitaxy-answer-preview ${className}`}>
        <React.Suspense fallback={<p className="whitespace-pre-wrap">{markdown}</p>}><PreviewMarkdown text={markdown} /></React.Suspense>
      </div>
    </div>
  );
}

// c425fb3cf F: mounted on first expansion, then kept and hidden while collapsed.
function ExpandingBody({ expanded, children }) {
  const [shown, setShown] = useState(expanded);
  if (expanded && !shown) setShown(true);
  if (!shown && !expanded) return null;
  return <div className={expanded ? "epitaxy-expanding-body flow-root" : "epitaxy-expanding-body"} hidden={!expanded}>{children}</div>;
}

// W14-code r3 R2T-TS6: cc32965c2 draws AskUserQuestion with `let e = We ? ho : xo` (`We = oo() !== "dock"`): the card
// presentation's c2f6611a3 En (ho) or the dock's c9ed5627b dt (xo). The Code transcript's inline card passes
// presentation "card" (main.jsx); every other surface keeps the dt structure below.
export function SourceQuestionCard(props) {
  return props.presentation === "card" ? <SourceQuestionCardEn {...props} /> : <SourceQuestionCardDt {...props} />;
}

export function SourceQuestionCardDt({
  runtime,
  request,
  getVisibleThreadId,
  respond,
  onResolved = () => {},
  onError = () => {},
  skipEnter = false,
  isActive = true,
  // dt T (isFocusedPane, default true): in a split window only the focused pane's card is active (`nn = w && T`) and
  // takes the digit keys ($t `!T`); the host passes its split side's focus (main.jsx splitActive).
  isFocusedPane = true,
  menuOpen = false,
}) {
  const { ticket, view } = useApprovalDraft(runtime, request);
  const root = useRef(null),
    restorePageFocus = useRef(null),
    listRef = useRef(null),
    bodyRef = useRef(null),
    otherField = useRef(null);
  const questionId = useId();
  const page = view?.draft.page;
  useLayoutEffect(() => {
    const wanted = restorePageFocus.current;
    restorePageFocus.current = null;
    if (
      wanted?.key === ticket?.key &&
      wanted?.generation === ticket?.generation &&
      wanted?.page === page
    )
      root.current?.focus({ preventScroll: true });
  }, [ticket, page]);
  // dt A (collapsed), H (focus the card after a page change), Yt / Xt (when the card last became active), An / jn
  // (4.16336.0 c9ed5627b: the row press being watched and its mouseup listener's AbortController).
  const [collapsed, setCollapsed] = useState(false);
  const focusOnPage = useRef(false), activeSince = useRef(-1 / 0), wasActive = useRef(isActive && isFocusedPane);
  const pressRef = useRef(null), pressAbort = useRef(null);
  const rowPointer = useRef(null);
  rowPointer.current ??= {
    onRowMouseDown: questionRowMouseDown({ jn: pressAbort, An: pressRef }),
    endsDragSelect: questionEndsDragSelect({ An: pressRef }),
  };
  useLayoutEffect(() => () => pressAbort.current?.abort(), []);
  // dt Zt: Yt is stamped when the card becomes active (w && T).
  useLayoutEffect(() => {
    const active = isActive && isFocusedPane;
    if (active && !wasActive.current) activeSince.current = Date.now();
    wasActive.current = active;
  }, [isActive, isFocusedPane]);
  // The question hook's highlightedIndex (c8cf7b513 m): the row the arrows and a multiSelect ↵ act on (-1 Other), kept per
  // ticket and page; null until a key or click sets it, then the choice's row stands in.
  const [highlight, setHighlight] = useState(null);
  const menuOpenRef = useRef(menuOpen);
  menuOpenRef.current = menuOpen;
  const hasComposerPopup = useRef(() => menuOpenRef.current).current;
  const pickRef = useRef(null);
  const pickDigit = useRef((index) => pickRef.current?.(index)).current;
  // yk/dt's ep({ active, allowOnce }) (ccbc7e432) is document-level: ⌘⏎ advances from the session's empty composer or an
  // unfocused page too (use-card-hotkeys).
  const advanceKey = useRef(null);
  useCardHotkeys(root, isActive && isFocusedPane && !menuOpen && !collapsed && view?.phase === "pending" && !view.busy, (key, event) => {
    if (key === "escape" || !isQuestionInputSubmit(event)) return;
    advanceKey.current?.(event);
  }, currentlyVisible);
  advanceKey.current = null;
  const question = view && ["pending", "invalid"].includes(view.phase) && !view.schemaError ? view.questions[page] : null;
  const optionCount = question?.options.length ?? 0;
  // dt $t / en: the document-level digit listener, on while the card is active and expanded (E = enableDigitShortcuts,
  // on for every local question: cc32965c2 passes `defaultToNo !== true`). z (showSubmitted) is the runtime's busy send.
  const digitsOn = !!question;
  useLayoutEffect(
    digitsOn
      // 4.16336.0 c9ed5627b's closure names (3.6556.2 w T z U A E N W xt Yt H B → _ v P R w y O z Bt gn sn I).
      ? questionDigitShortcuts({ _: isActive, v: isFocusedPane, P: !!view?.busy, R: false, w: collapsed, y: true, O: root,
          z: optionCount, Bt: hasComposerPopup, gn: activeSince, sn: focusOnPage, I: pickDigit })
      : () => {},
    [digitsOn, isActive, isFocusedPane, view?.busy, collapsed, optionCount, pickDigit, hasComposerPopup],
  );
  if (!view || !["pending", "invalid"].includes(view.phase)) return null;
  const identity = {
    "data-approval-instance": ticket.bridgeApproval.instanceId,
    "data-approval-connection": ticket.bridgeApproval.connectionId,
    "data-approval-request-id": String(ticket.requestId),
    "data-approval-request-id-type": typeof ticket.requestId,
    "data-approval-presentation": "card",
    "data-skip-approval-enter": skipEnter ? "" : undefined,
  };
  if (view.schemaError || !question)
    return (
      <div
        ref={root}
        className={cdsClassNames("source-message source-question-card", CARD_SHELL, "epitaxy-card-outline", "outline-none")}
        role="group"
        aria-label={t("Question request")}
        {...identity}
        data-approval-invalid=""
      >
        <p className="text-body text-danger" role="alert">
          {view.schemaError || t("This request did not include any questions.")}
        </p>
      </div>
    );
  const answer = view.draft.answers[question.id];
  const last = page === view.questions.length - 1;
  const hasOptions = optionCount > 0;
  const multi = question.multiSelect === true;
  const custom = multi ? answer.otherSelected === true : ["other", "free"].includes(answer.choice?.kind);
  const optionSelected = (label) => multi
    ? (answer.selected ?? []).includes(label)
    : answer.choice?.kind === "option" && answer.choice.label === label;
  // The official card always draws Other; a local question draws it when it takes free text (isOther, or a free-form
  // question with no options).
  const drawsOther = !hasOptions || question.isOther === true;
  const chosenIndex = question.options.findIndex((option) => optionSelected(option.label));
  const unavailable = view.busy || !isActive;
  const keyedHighlight = highlight?.key === ticket.key && highlight.page === page ? highlight.index : null;
  const highlighted = keyedHighlight ?? (multi ? null : chosenIndex >= 0 ? chosenIndex : custom ? -1 : null);
  const markHighlight = (index) => setHighlight({ key: ticket.key, page, index });
  const hasAnswer = multi ? (answer.selected ?? []).length > 0 || answer.otherSelected === true : !!answer.choice;
  const focusOther = () => otherField.current?.focus();
  // c8cf7b513 q, as questionCardKey's intent: a digit picks (select / toggle), an arrow moves the highlight (and the
  // selection, single-select), ↵ advances; the Other row is -1, and selecting it focuses its field (q's effect
  // `b.has(-1) && M.current?.focus()`), an arrow onto a row focuses the card (`t !== -1 && j.current?.focus()`).
  const applyQuestionKey = (intent) => {
    if (intent.type === "advance") {
      if (runtime.canAdvance(ticket)) void advance();
      return;
    }
    const { index } = intent;
    if (index === -1 && !drawsOther) return;
    markHighlight(index);
    if (intent.type === "move" && multi) {
      if (index !== -1) root.current?.focus();
      return;
    }
    if (index === -1) {
      const wasOn = custom;
      runtime.selectOther(ticket, question.id, { toggle: multi });
      if (!multi || !wasOn) focusOther();
      return;
    }
    runtime.selectOption(ticket, question.id, question.options[index].label);
    if (intent.type === "move") root.current?.focus();
  };
  pickRef.current = unavailable || menuOpen ? null : (index) => applyQuestionKey({ type: "pick", index });
  const canAdvance = isActive && !menuOpen && runtime.canAdvance(ticket);
  const unanswered = view.questions.findIndex(
    (item, index) =>
      index !== page && !isQuestionAnswered(item, view.draft.answers[item.id]),
  );
  const navigate = (next) => {
    if (unavailable || menuOpen) return;
    const active = root.current?.ownerDocument.activeElement;
    if (root.current?.contains(active))
      restorePageFocus.current = {
        key: ticket.key,
        generation: ticket.generation,
        page: next,
      };
    if (!runtime.setPage(ticket, next)) restorePageFocus.current = null;
  };
  const settle = (result) => {
    if (result.status === "answered")
      onResolved({ request, ticket: result.ticket });
    else if (result.status === "error")
      onError({ request, ticket: result.ticket, message: result.message });
  };
  const advance = async () => {
    if (!isActive || menuOpen || !runtime.canAdvance(ticket)) return;
    if (!last) {
      navigate(page + 1);
      return;
    }
    settle(await runtime.submit(ticket, null, respond, { getVisibleThreadId }));
  };
  // dt zt (handleSkip jt) via runtime.skip; same guards as advance. The page change keeps navigate()'s focus restoration.
  const skip = async () => {
    if (unavailable || menuOpen) return;
    const next = last ? unanswered : page + 1;
    if (next >= 0 && root.current?.contains(root.current.ownerDocument.activeElement))
      restorePageFocus.current = {
        key: ticket.key,
        generation: ticket.generation,
        page: next,
      };
    const result = await runtime.skip(ticket, respond, { getVisibleThreadId });
    if (result.status !== "page") restorePageFocus.current = null;
    settle(result);
  };
  // dt Bt → V(le): every question answered with shared-5 VA "[User dismissed — do not proceed, wait for next
  // instruction]". A request whose questions cannot take free text (isOther:false, secret) has no dismiss answer.
  const dismissResponse = dismissQuestionPayload(request, QUESTION_USER_DISMISSED_ANSWER);
  const dismiss = async () => {
    if (unavailable || menuOpen || !dismissResponse) return;
    settle(await runtime.submit(ticket, "dismiss", respond, { getVisibleThreadId, response: dismissResponse }));
  };
  // dt Jt: collapsing moves focus held inside the list or the body to the card root.
  const toggleCollapsed = () => {
    const card = root.current, active = card?.ownerDocument.activeElement, inside = !!(card && active && card.contains(active));
    if (!collapsed) {
      if (inside) { card.focus({ preventScroll: true }); focusOnPage.current = true; }
    } else {
      if (inside && (active === bodyRef.current || active?.closest(".epitaxy-expanding-body"))) card.focus({ preventScroll: true });
      focusOnPage.current = false;
    }
    setCollapsed(!collapsed);
  };
  advanceKey.current = (event) => {
    if (!runtime.canAdvance(ticket)) return;
    event.preventDefault();
    event.stopPropagation();
    if (currentlyVisible(root.current)) void advance();
  };
  const showDigitHint = isActive && !menuOpen;
  const { onRowMouseDown, endsDragSelect } = rowPointer.current;
  // c9ed5627b's row passes `d(r, !ye(e.nativeEvent) && !ie(e.nativeEvent))` (viaPointer) to c8cf7b513 handleOptionClick,
  // whose selection effect ends `e && !(I && t && !n) && A.current?.focus()` (e: Other is selected, I: multiSelect, t: Other
  // was already selected on this question, n: viaPointer). A single-select pick drops Other, so only the multiSelect arm
  // is left: with Other on, a pointer pick of a row hands the focus to Other's field; a keyboard pick leaves it (cowork-r4-12).
  const onOptionClick = (index, viaPointer = false) => {
    if (unavailable || menuOpen) return;
    markHighlight(index);
    runtime.selectOption(ticket, question.id, question.options[index].label);
    if (multi && custom && viaPointer) focusOther();
  };
  // dt qn: the Other row's surface follows the option rows' (web-live-482626c0a9 shared-904 oz: `flex flex-col gap-sm rounded-md
  // px-md py-md`, a single-select pick adds YM).
  const otherRow = `flex flex-col gap-sm rounded-md px-md py-md ${custom ? `${selectedRowClass} ${multi ? "" : CURRENT_NAV_ROW}` : multi && highlighted === -1 ? "bg-alpha-2" : "bg-alpha-1 hover:bg-alpha-2"}`;
  // web-live-482626c0a9 shared-904 oz `D` / `ia`: the picked option of a single-select question shows its preview under its row.
  // (`D === void 0 || Pa ? void 0 : b.options[D]?.preview`, Pa: the options' looks.)
  const chosenPreview = multi || chosenIndex < 0 || question.options.some((option) => option.look !== undefined)
    ? undefined : questionPreviewMarkdown(question.options[chosenIndex]?.preview);
  const otherProps = {
    ref: otherField,
    value: answer.customText,
    disabled: unavailable,
    tabIndex: !hasOptions || custom ? 0 : -1,
    "aria-label": hasOptions ? t("Other option") : question.header || question.question,
    placeholder: hasOptions ? t("Type your own answer here") : t("Write your answer"),
    autoComplete: "off",
    spellCheck: !question.isSecret,
    onFocus: () => { if (!custom) runtime.selectOther(ticket, question.id, { toggle: false }); },
    onChange: (event) => runtime.writeCustom(ticket, question.id, event.target.value),
    onClick: stopClickPropagation,
    onKeyDown: (event) => {
      // dt vt: ↑/↓ stay in the field (the caret), not the card's highlight.
      otherFieldArrowKeys(event);
      if (event.key === "ArrowUp" || event.key === "ArrowDown") return;
      if (isActive && !menuOpen && isQuestionInputSubmit(event) && runtime.canAdvance(ticket)) {
        event.preventDefault();
        event.stopPropagation();
        void advance();
      }
    },
  };
  const otherField$ = question.isSecret
    // A secret local question (no official counterpart) keeps a masked single-line field.
    ? <input {...otherProps} type="password" className="w-full bg-transparent text-body text-primary outline-none" />
    : <CdsTextArea {...otherProps} rows={1} autosize style={OTHER_FIELD_STYLE} />;
  const title = questionDisplayText(question.question);
  return (
    <div
      ref={root}
      // web-live-482626c0a9 shared-904 oz: `className: op` (the inset focus ring + epitaxy-approval-gives-way, replacing 4.16's
      // outline-none) and `"data-digits-need-focus": ""` (the digit hints show while focus is inside the card).
      className={cdsClassNames("source-message source-question-card", CARD_SHELL, "epitaxy-card-outline", CARD_FOCUS_RING, "epitaxy-approval-gives-way")}
      role="group"
      tabIndex={isActive ? 0 : -1}
      aria-labelledby={questionId}
      aria-busy={view.busy || undefined}
      {...identity}
      data-approval-question-id={question.id}
      data-question-page={page}
      data-collapsed={collapsed || undefined}
      data-digits-need-focus=""
      // dt gn: a click inside the card stays in it (_t); a keyboard click (detail 0) remembers the page for refocus.
      onClick={(event) => event.stopPropagation()}
      onFocus={() => { if (!collapsed) focusOnPage.current = true; }}
      onKeyDown={isActive && !collapsed ? (event) => {
        // dt yn registers ep({ active, allowOnce }), so ⌘⏎ advances from anywhere in the card (the Other field handles
        // and stops the event itself).
        if (isQuestionInputSubmit(event)) {
          if (!isActive || menuOpen || !runtime.canAdvance(ticket)) return;
          event.preventDefault();
          event.stopPropagation();
          void advance();
          return;
        }
        // dt yn: a digit 1..N+1 or an arrow first goes through rt (markCardPick), then the question hook's handleKeyDown.
        if (unavailable || menuOpen) return;
        const intent = questionCardKeyDown(event, {
          optionCount,
          hasOther: drawsOther,
          multiSelect: multi,
          highlighted,
          selected: hasAnswer,
          inOther: event.target === otherField.current,
        }, markCardPick, root.current);
        if (!intent) return;
        event.preventDefault();
        event.stopPropagation();
        event.nativeEvent?.stopImmediatePropagation?.();
        applyQuestionKey(intent);
      } : undefined}
    >
      <div ref={bodyRef} className={CARD_BODY}>
        <QuestionCardHeader
          titleNamesCard
          leading={view.questions.length > 1
            ? <span className={PROGRESS_PILL} style={{ height: "var(--cds-leading-body)" }}>{page + 1}/{view.questions.length}</span>
            : undefined}
          trailing={<span className="flex items-center gap-0.5">
            <CdsButton size="base" variant="ghost" iconOnly
              icon={<CdsIcon name="CaretRight" size="auto" rotate={collapsed ? 0 : 90}
                className="transition-transform duration-fast motion-reduce:transition-none" />}
              onMouseDown={preventMouseDown} aria-expanded={!collapsed} aria-label={t("View question options")} onClick={toggleCollapsed} />
            {dismissResponse && <CdsButton size="base" variant="ghost" iconOnly icon="X" onMouseDown={preventMouseDown}
              aria-label={t("Dismiss question")} disabled={unavailable || menuOpen} onClick={() => void dismiss()} />}
          </span>}
        >
          <span id={questionId} className="block select-text whitespace-pre-wrap [unicode-bidi:plaintext]">{title}</span>
        </QuestionCardHeader>
        <ExpandingBody expanded={!collapsed}>
          <ApprovalAllowArm armKey={`${page}:false`}>
          <div ref={listRef} className="flex flex-col gap-0.75">
            {/* web-live-482626c0a9 shared-904 oz: each row sits in a `flex flex-col` box that also holds its preview (iu). */}
            {question.options.map((option, index) => (
              <div key={`${page}-${index}-${option.label}`} className="flex flex-col">
                <QuestionOptionRow
                  option={option}
                  index={index}
                  isSelected={optionSelected(option.label)}
                  isHighlighted={multi && highlighted === index}
                  isMultiSelect={multi}
                  showDigitHint={showDigitHint}
                  look={option.look}
                  onRowMouseDown={onRowMouseDown}
                  endsDragSelect={endsDragSelect}
                  onOptionClick={onOptionClick}
                />
                {chosenPreview !== undefined && index === chosenIndex
                  ? <QuestionOptionPreview markdown={chosenPreview} cardTakesArrows={isActive}
                      className="max-h-[240px] select-text overflow-y-auto p-md text-secondary focus-visible:outline-hidden focus-visible:shadow-focus" />
                  : null}
              </div>
            ))}
            {drawsOther && (
              <div className={otherRow}>
                {hasOptions && (
                  <button
                    type="button"
                    onMouseDown={onRowMouseDown}
                    // web-live-482626c0a9 shared-904 oz: `"aria-pressed": i` for both kinds, and no hide-focus-ring.
                    aria-pressed={custom}
                    className="flex items-center gap-sm text-body text-primary text-start focus-visible:outline-hidden focus-visible:shadow-focus"
                    data-question-answer=""
                    onClick={(event) => {
                      if (endsDragSelect(event) || unavailable || menuOpen) return;
                      markHighlight(-1);
                      runtime.selectOther(ticket, question.id);
                      // c9ed5627b `I(-1)`: turning a multiSelect Other off focuses the card; selecting Other focuses its
                      // field through the same effect (e, and not `I && t`), however the row was pressed (cowork-r4-12).
                      if (multi && custom) root.current?.focus();
                      else focusOther();
                    }}
                  >
                    <span className="flex-1 select-text">{t("Other")}</span>
                    {multi
                      ? <span data-size="sm" className="flex shrink-0"><CdsCheckboxIndicator checked={custom} /></span>
                      : showDigitHint
                        ? <span className={DIGIT_HINT}><CdsShortcut keys={String(optionCount + 1)} /></span>
                        : null}
                  </button>
                )}
                {otherField$}
              </div>
            )}
          </div>
          </ApprovalAllowArm>
        </ExpandingBody>
      </div>
      <SelectedCountStatus count={multi ? (answer.selected ?? []).length + (custom ? 1 : 0) : null} />
      {view.error && (
        <p className="text-footnote text-danger" role="alert">
          {view.error}
        </p>
      )}
      <ExpandingBody expanded={!collapsed}>
        {/* web-live-482626c0a9 shared-904 oz: the decision row is c2f6611a3 or (`flex-nowrap items-center justify-end gap-xs`
            over l0's flex-wrap base); gate off it holds Back, the Scroll down cue (J6), then Skip and the primary under one arm. */}
        <div className={DECISION_ROW("flex-nowrap items-center justify-end gap-xs")}>
          {page > 0 && (
            <CdsButton variant="secondary" onMouseDown={preventMouseDown} onClick={() => navigate(page - 1)} className="me-auto"
              disabled={unavailable || menuOpen}>
              {t("Back")}
            </CdsButton>
          )}
          <ScrollDownCue bodyRef={bodyRef} page={page} leads={page === 0} />
          <ApprovalAllowArm armKey={`${page}:false`}>
          {/* c2f6611a3 ii with `plain` (gate off): the secondary Skip, whitespace-nowrap. */}
          <CdsButton variant="secondary" className="whitespace-nowrap" onMouseDown={preventMouseDown} onClick={() => void skip()} disabled={unavailable || menuOpen}>
            {t("Skip")}
          </CdsButton>
          {/* shared-904 Yg: `busyLabel` "Sending…" while the last page sends. */}
          <QuestionPrimaryButton
            variant="primary"
            onMouseDown={preventMouseDown}
            busy={view.busy}
            busyLabel={view.busy && last ? t("Sending…") : undefined}
            disabled={!view.busy && !canAdvance}
            shortcut={isActive && !menuOpen ? "cmd+enter" : undefined}
            onClick={(event) => {
              if (unavailable || menuOpen) {
                event.preventDefault();
                event.stopPropagation();
                return;
              }
              void advance();
            }}
          >
            {last ? t("Submit") : t("Next")}
          </QuestionPrimaryButton>
          </ApprovalAllowArm>
        </div>
      </ExpandingBody>
    </div>
  );
}

// ── The card presentation: c2f6611a3 En (exported `t`; cc32965c2 `ho`) ──────────────────────────────────────────────
// En's rows are the 4.16336.0 originals (src/generated/question-card-v4/answer-option.mjs: c2f6611a3 Wr answer row, Dr
// radio mark, Vr, zr, Br, Hr). En itself keeps its draft in module-level tables (c6dc54e94 ut / ct / ht / st, c8367fa19 Ne / Pe / Fe) and answers
// with a Claude Code tool result through onSubmit; here the host's approval-draft runtime is that state (it already
// follows En's question hook: a single-select question preselects options[0] (`_n`), Skip marks the page skipped and on
// the last page goes to the first unanswered one or submits (`Mt`), Other with an empty field answers "Something else"),
// so the card shell, header, rows and actions are En's structure and class strings written against that runtime
// (E84 2: En's closure, c8367fa19 / ccbc7e432 / c16f2c953 / c6dc54e94 and the Claude Code engine-confirm path, is not
// cut). Mapping: E (page) = draft.page, w[D].selected = the chosen rows (-1 Other), gn = isQuestionAnswered, P =
// selectOption / selectOther, Dt = writeCustom, N = setPage, L = advance, Mt = runtime.skip, M = runtime.submit,
// m (sending) = view.busy, Te (isPanelActive) = isActive, De = isFocusedPane, le (hasComposerPopup) = menuOpen.
// En has no digit keys, arrows, collapse or dismiss button: the card answers by click, Tab and ⌘↵ (ccbc7e432 Le), and
// it is dismissed through dismissRef (a message sent from the composer; main.jsx's dismissQuestionPayload).
// Local only (no En counterpart, kept): a question without isOther draws no Other row (the protocol refuses a custom
// answer there), a free-form question (no options) draws its text field outright, a secret question a password field,
// and the runtime's error line.
// ask-ui-live-482626-20261220: the strings below follow web-live-482626c0a9 c2f6611a3 ki with the __gb__451963306 gate off
// (see the note above CARD_FOCUS_RING).
// ki `ve`: the inset focus ring replaces 4.16's outline-none.
const EN_CARD = `epitaxy-question-card max-w-[480px] ${CARD_FOCUS_RING}`;
// ki `w` (no engine-confirm body): the header row; the pager wraps above the title in a narrow card.
const EN_HEADER = `bg-alpha-1 ${answerOptionInset} flex gap-md py-md items-center justify-end @max-xs:flex-wrap-reverse`;
// ki `V`: the title is shared-55 To (root `flex flex-col gap-0.5`, row `flex items-baseline gap-x-xs gap-y-1`, title
// `min-w-0 break-words`) with these classNames.
const EN_TITLE_CLASSES = Object.freeze({ root: "min-w-0 flex-1 @max-xs:basis-full text-body text-primary select-text", title: "flex-1 [unicode-bidi:plaintext]" });
const EN_TITLE = `${EN_TITLE_CLASSES.root} break-words ${bidiPlaintext}`;
// ki → c2f6611a3 Vr with `classic: { size: "sm", className: "-my-xs -me-sm gap-xs text-caption text-secondary" }`.
const EN_PAGER = "flex shrink-0 items-center -my-xs -me-sm gap-xs text-caption text-secondary";
// ── __gb__451963306 on (ki `E = et()`): the Code card's default (`pagedFooter`, user decision 2026-12-20 after a side-by-side
// review) and Codex's async question card (QUESTION_CARD_EN.*Paged); the gate-off strings above stay for `pagedFooter={false}`.
// ki `w` (E): no tinted band; the title row tops the card.
const EN_HEADER_PAGED = `${answerOptionInset} flex items-start gap-md pt-lg text-body`;
// ki `V` (E): the title is text-body-medium.
const EN_TITLE_CLASSES_PAGED = Object.freeze({ root: "min-w-0 flex-1 @max-xs:basis-full text-body-medium text-primary select-text", title: "flex-1 [unicode-bidi:plaintext]" });
// ki → c2f6611a3 Vr without `classic`: the pager leads the footer (`me-auto gap-xs text-secondary -ms-sm`); its count goes
// sr-only under 328px.
const EN_PAGER_PAGED = "flex shrink-0 items-center me-auto gap-xs text-secondary -ms-sm";
// ki `fe` (E): the footer is its own container; paged / solo pick the c572aa7f7 squeeze rules (ask-ui-live-482626.css).
const EN_ACTIONS_PAGED = (paged) => DECISION_ROW(`@container epitaxy-approval-footer epitaxy-approval-keeps-hints ${paged ? "epitaxy-question-paged" : "epitaxy-question-solo"} flex-nowrap items-center justify-end gap-sm ${answerOptionInset} pb-lg pt-md`);
// ki: the Other row.
const EN_OTHER_ROW = `epitaxy-answer-option relative grid grid-cols-[auto_1fr] items-start gap-x-md gap-y-sm ${answerOptionInset} py-lg`;
const EN_OTHER_HIT = "absolute inset-0 focus-visible:outline-hidden focus-visible:shadow-focus";
const EN_OTHER_LABEL = "pointer-events-none contents text-body text-primary";
const EN_OTHER_FIELD = "relative col-start-2 row-start-2 w-full";
// ki `fe` (gate off) on c2f6611a3 or / shared-55 l0: the actions row.
const EN_ACTIONS = DECISION_ROW(`epitaxy-approval-actions flex-nowrap items-center justify-end gap-sm ${answerOptionInset} pb-lg pt-md`);
// ki → c2f6611a3 Rr: the picked option's preview.
const EN_PREVIEW = `${answerOptionInset} -mt-0.5 max-h-[240px] overflow-y-auto pt-0.5 pb-lg text-secondary`;

// c2f6611a3 Vr without `classic` (gate on): sm ghost buttons whose end stays focusable (aria-disabled, the icon at
// opacity-disabled, pointer-events-none) instead of disabled; Br keeps a modified Enter from activating them.
export function PagedPager({ page, count, disabled, navigate }) {
  const arrow = (name, inert, label, to) => (
    <CdsButton size="sm" variant="ghost" iconOnly
      icon={<CdsIcon name={name} size="auto" className={inert && !disabled ? "opacity-disabled" : undefined} />}
      disabled={disabled} aria-disabled={inert || undefined} aria-label={label}
      className={inert ? "pointer-events-none" : undefined}
      onMouseDown={preventAnswerMouseDown}
      onKeyDown={(event) => { if (event.key === "Enter" && (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey)) event.preventDefault(); }}
      onClick={() => { if (!inert) navigate(to); }} />
  );
  return (
    <span className={EN_PAGER_PAGED}>
      {arrow("CaretLeft", page === 0, t("Show previous question"), page - 1)}
      <span className="text-caption @max-[328px]:sr-only">{t("{position} of {count}", { position: page + 1, count })}</span>
      {arrow("CaretRight", page === count - 1, t("Show next question"), page + 1)}
    </span>
  );
}
// c2f6611a3 ii without `plain` → shared-55 dp: the whole label, and an ArrowBendUpRight the footer's container rules swap in
// when it is squeezed (ii's tooltip on the short form is not drawn here).
export function SkipLabel({ paged }) {
  if (!paged) return t("Skip");
  return (
    <>
      <span data-approval-whole="">{t("Skip")}</span>
      <span data-approval-short="" aria-hidden="true" className="hidden"><CdsIcon name="ArrowBendUpRight" /></span>
    </>
  );
}

// shared-55 To: the CDS title block (icon / title / description) the live card headers use.
export function CardTitleBlock({ title, classNames = {} }) {
  return (
    <div className={cdsClassNames("flex flex-col gap-0.5", classNames.root)}>
      <div className={cdsClassNames("flex items-baseline gap-x-xs gap-y-1", classNames.row)}>
        <div className={cdsClassNames("min-w-0 break-words", classNames.title)}>{title}</div>
      </div>
    </div>
  );
}
// The same strings for Codex's async question card in the Code transcript (source-async-questions.jsx), which follows
// the question card of its surface.
export const QUESTION_CARD_EN = Object.freeze({ shell: cdsClassNames(CARD_SHELL, "epitaxy-card-outline", EN_CARD), header: EN_HEADER,
  title: EN_TITLE, pager: EN_PAGER, otherRow: EN_OTHER_ROW, otherHit: EN_OTHER_HIT, otherLabel: EN_OTHER_LABEL,
  otherField: EN_OTHER_FIELD, otherFieldStyle: OTHER_FIELD_STYLE, actions: EN_ACTIONS, freeRow: `epitaxy-answer-option ${answerOptionInset} py-lg`,
  error: `text-footnote text-danger ${answerOptionInset} pt-md`,
  headerPaged: EN_HEADER_PAGED, titleClassesPaged: EN_TITLE_CLASSES_PAGED, pagerPaged: EN_PAGER_PAGED, actionsPaged: EN_ACTIONS_PAGED });

function SourceQuestionCardEn(props) {
  const {
    runtime, request, getVisibleThreadId, respond, onResolved = () => {}, onError = () => {},
    skipEnter = false, isActive = true, isFocusedPane = true, menuOpen = false,
    // __gb__451963306 (ki `E`). User decision 2026-12-20 (ask-ui-live-482626-20261220): the Code card draws the gate-on
    // look by default; pass false for the gate-off (classic) branch.
    pagedFooter = true,
  } = props;
  const { ticket, view } = useApprovalDraft(runtime, request);
  const root = useRef(null), otherField = useRef(null), refocus = useRef(false);
  const page = view?.draft.page;
  // En Tt: a page change (N) that started with focus inside the card hands focus to the card root.
  useLayoutEffect(() => {
    if (!refocus.current) return;
    refocus.current = false;
    root.current?.focus({ preventScroll: true });
  }, [page]);
  // En Le(Bt) (ccbc7e432 `{ enabled: !m, active: Te && De, yieldWhenOffScreen: !0, hasComposerPopup: le, allowOnce: L }`):
  // the document-level ⌘↵ advances from the empty composer or the page too (use-card-hotkeys).
  const advanceKey = useRef(null);
  useCardHotkeys(root, isActive && isFocusedPane && !menuOpen && view?.phase === "pending" && !view.busy, (key, event) => {
    if (key === "escape" || !isQuestionInputSubmit(event)) return;
    advanceKey.current?.(event);
  }, currentlyVisible);
  advanceKey.current = null;
  if (!view || !["pending", "invalid"].includes(view.phase)) return null;
  const question = view.schemaError ? null : view.questions[page];
  // A request no card can answer keeps the host's error notice (En has no such state: `if (!O) return null`).
  if (!question) return <SourceQuestionCardDt {...props} />;
  const questions = view.questions, count = questions.length, last = page === count - 1;
  const answers = view.draft.answers, answer = answers[question.id];
  const answered = (index) => isQuestionAnswered(questions[index], answers[questions[index].id]); // En gn / T
  const ready = last ? questions.every((_, index) => answered(index)) : answered(page); // En I (A ? j : T(D))
  const firstOpen = questions.findIndex((item, index) => index !== page && !answered(index)); // En F
  const reason = ready
    ? undefined
    : answered(page)
      ? t("Question {n} is unanswered", { n: firstOpen + 1 }) /* W14-code r5 R5T-05: c2f6611a3 En FUhtZuza1v */
      : t("Choose an option or skip this question");
  const multi = question.multiSelect === true;
  const hasOptions = question.options.length > 0;
  const drawsOther = !hasOptions || question.isOther === true;
  const otherOn = multi ? answer.otherSelected === true : ["other", "free"].includes(answer.choice?.kind); // En Qt
  const optionSelected = (label) => multi
    ? (answer.selected ?? []).includes(label)
    : answer.choice?.kind === "option" && answer.choice.label === label;
  const sending = view.busy; // En m
  // web-live-482626c0a9 c2f6611a3 ki: `R.multiSelect || Ve ? void 0 : R.options[z.selected[0] ?? -1]?.preview` (Ve: the looks).
  const chosenIndex = question.options.findIndex((option) => optionSelected(option.label));
  const enPreview = multi || question.options.some((option) => option.look !== undefined) || chosenIndex < 0
    ? undefined : questionPreviewMarkdown(question.options[chosenIndex]?.preview);
  const inert = sending || !isActive;
  const blocked = inert || menuOpen;
  const settle = (result) => {
    if (result.status === "answered") onResolved({ request, ticket: result.ticket });
    else if (result.status === "error") onError({ request, ticket: result.ticket, message: result.message });
  };
  const focusInside = () => {
    const card = root.current, active = card?.ownerDocument.activeElement;
    return !!(card && active && card.contains(active));
  };
  // En N: remember whether focus was inside, then change the page.
  const navigate = (next) => {
    if (blocked || next < 0 || next >= count) return;
    refocus.current = focusInside();
    if (!runtime.setPage(ticket, next)) refocus.current = false;
  };
  // En L: the last page submits once every question is answered, an earlier one moves on once it is.
  const advance = async () => {
    if (blocked || !ready) return;
    if (!last) { navigate(page + 1); return; }
    settle(await runtime.submit(ticket, null, respond, { getVisibleThreadId }));
  };
  // En Mt (runtime.skip): a submitting skip first moves focus held by the Other field to the card.
  const skip = async () => {
    if (blocked) return;
    const card = root.current, field = otherField.current;
    if (last && field && field === card?.ownerDocument.activeElement) card.focus({ preventScroll: true });
    refocus.current = focusInside();
    const result = await runtime.skip(ticket, respond, { getVisibleThreadId });
    if (result.status !== "page") refocus.current = false;
    settle(result);
  };
  // En P: a row press selects it (single-select) or toggles it (multiSelect); -1 is Other.
  const select = (index) => {
    if (blocked) return;
    if (index === -1) runtime.selectOther(ticket, question.id, { toggle: multi });
    else runtime.selectOption(ticket, question.id, question.options[index].label);
  };
  // En kt: `n(() => P(-1)), Ot.current?.focus()` (flushSync, so the field exists to take focus).
  const pressOther = () => {
    if (blocked) return;
    flushSync(() => select(-1));
    otherField.current?.focus();
  };
  advanceKey.current = (event) => {
    if (!ready) return;
    event.preventDefault();
    event.stopPropagation();
    if (currentlyVisible(root.current)) void advance();
  };
  const identity = {
    "data-approval-instance": ticket.bridgeApproval.instanceId,
    "data-approval-connection": ticket.bridgeApproval.connectionId,
    "data-approval-request-id": String(ticket.requestId),
    "data-approval-request-id-type": typeof ticket.requestId,
    "data-approval-presentation": "card",
    "data-skip-approval-enter": skipEnter ? "" : undefined,
  };
  const title = questionDisplayText(question.question);
  // En B: the Other row's mark, the CDS checkbox indicator (multiSelect) or cn, both with shared-frame OS.
  const mark = (checked) => multi
    ? <CdsCheckboxIndicator checked={checked} className={cdsCheckboxTopAlignClass} />
    : <QuestionRadioMark checked={checked} className={cdsCheckboxTopAlignClass} />;
  const fieldProps = {
    ref: otherField,
    value: answer.customText,
    disabled: inert,
    onChange: (event) => { if (!blocked) runtime.writeCustom(ticket, question.id, event.target.value); },
    onClick: stopAnswerClick,
    onKeyDown: (event) => {
      if (!isQuestionInputSubmit(event) || !ready) return;
      event.preventDefault();
      event.stopPropagation();
      if (currentlyVisible(root.current)) void advance();
    },
    "aria-label": hasOptions ? t("Other option") : question.header || title,
    placeholder: hasOptions ? t("Type your own answer here") : t("Write your answer"),
    autoComplete: "off",
    spellCheck: !question.isSecret,
  };
  const field = question.isSecret
    ? <input {...fieldProps} type="password" className={cdsClassNames(EN_OTHER_FIELD, "bg-transparent text-body text-primary outline-none")} />
    : <CdsTextArea {...fieldProps} rows={1} autosize className={EN_OTHER_FIELD} style={OTHER_FIELD_STYLE} />;
  const other = !drawsOther ? null : !hasOptions
    ? <div className={QUESTION_CARD_EN.freeRow}>{field}</div>
    : (
      <div className={EN_OTHER_ROW}>
        <button type="button" disabled={inert} aria-pressed={otherOn} aria-label={t("Other")} className={EN_OTHER_HIT} data-question-answer=""
          onClick={(event) => { if (!endsAnswerSelection(event)) pressOther(); }} />
        <div aria-hidden="true" className={EN_OTHER_LABEL}>
          {mark(otherOn)}
          <span aria-hidden="true">{t("Other")}</span>
        </div>
        {otherOn ? field : null}
      </div>
    );
  return (
    <div
      ref={root}
      className={cdsClassNames("source-message source-question-card", CARD_SHELL, "epitaxy-card-outline", EN_CARD)}
      role="group"
      tabIndex={-1}
      aria-label={title}
      aria-busy={sending || undefined}
      {...identity}
      data-approval-card-root=""
      data-approval-question-id={question.id}
      data-question-page={page}
      onClick={stopAnswerClick}
    >
      <div className={pagedFooter ? EN_HEADER_PAGED : EN_HEADER}>
        <CardTitleBlock classNames={pagedFooter ? EN_TITLE_CLASSES_PAGED : EN_TITLE_CLASSES}
          title={questionRichText(title, page, undefined, undefined, undefined, undefined, undefined, true)} />
        {count > 1 && !pagedFooter ? (
          // web-live-482626c0a9 c2f6611a3 Vr (classic): ghost sm icon buttons around a text-caption "{position} of {count}".
          <span className={EN_PAGER}>
            <CdsButton size="sm" variant="ghost" icon="CaretLeft" iconOnly disabled={sending || page === 0}
              aria-label={t("Show previous question")} onMouseDown={preventAnswerMouseDown} onClick={() => navigate(page - 1)} />
            <span className="text-caption">{t("{position} of {count}", { position: page + 1, count }) /* W14-code r5 R5T-05: c2f6611a3 En GW+MSxzG18 */}</span>
            <CdsButton size="sm" variant="ghost" icon="CaretRight" iconOnly disabled={sending || last}
              aria-label={t("Show next question")} onMouseDown={preventAnswerMouseDown} onClick={() => navigate(page + 1)} />
          </span>
        ) : null}
      </div>
      <ApprovalAllowArm armKey={`${page}:false`}>
        {/* web-live-482626c0a9 c2f6611a3 ki: `epitaxy-question-answers flex flex-col`; the picked single-select option's preview
            (Rr) follows its row. */}
        <div className="epitaxy-question-answers flex flex-col">
          {question.options.map((option, index) => (
            <React.Fragment key={`${page}-${index}-${option.label}`}>
              <QuestionAnswerOption option={option} index={index}
                isSelected={optionSelected(option.label)} isMultiSelect={multi} disabled={inert} look={option.look} onSelect={select} />
              {enPreview !== undefined && index === chosenIndex ? <QuestionOptionPreview markdown={enPreview} className={EN_PREVIEW} /> : null}
            </React.Fragment>
          ))}
          {other}
        </div>
      </ApprovalAllowArm>
      <SelectedCountStatus count={multi ? (answer.selected ?? []).length + (otherOn ? 1 : 0) : null} />
      {view.error && <p className={QUESTION_CARD_EN.error} role="alert">{view.error}</p>}
      <div className={pagedFooter ? EN_ACTIONS_PAGED(count > 1) : EN_ACTIONS}>
        {pagedFooter && count > 1 ? <PagedPager page={page} count={count} disabled={sending} navigate={navigate} /> : null}
        <ApprovalAllowArm armKey={`${page}:false`}>
          {/* c2f6611a3 ii: `plain` while the gate is off. */}
          <CdsButton variant="secondary" className="whitespace-nowrap" onMouseDown={preventAnswerMouseDown} onClick={() => void skip()} disabled={inert}>
            <SkipLabel paged={pagedFooter} />
          </CdsButton>
          <QuestionPrimaryButton
            variant="primary"
            onMouseDown={preventAnswerMouseDown}
            onClick={() => void advance()}
            busy={sending}
            // web-live-482626c0a9 c2f6611a3 ki `ct`: "Sending…" while the last page sends.
            busyLabel={sending && last ? t("Sending…") : undefined}
            // W14-code r5 R5T-05: c2f6611a3 En `un = !m && !I` (disabled while not ready) and `fn = Te ? "cmd+enter" : void 0`
            // (the shortcut while the panel is active).
            disabled={!sending && !ready}
            disabledReason={sending ? undefined : reason}
            shortcut={isActive ? "cmd+enter" : undefined}
          >
            {last ? t("Submit") : t("Next")}
          </QuestionPrimaryButton>
        </ApprovalAllowArm>
      </div>
    </div>
  );
}
