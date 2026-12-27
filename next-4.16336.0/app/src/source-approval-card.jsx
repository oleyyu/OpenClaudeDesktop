// The shared runtime owns submission, identity and draft lifetime.
import React, { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useApprovalDraft } from "./use-approval-draft.js";
import { approvalActionIndex, approvalAnnouncement, approvalAriaAction, approvalCardModel, autoSwitchApplies, approvalHasVisibleIntersection, approvalKeyIntent, changeGroupsSigned, changeLineParts, changeRowsGated, changeRowsGateKey, createApprovalHotkeyArming, detailsOverflow, exactLineText, scrollRegionProps } from "./approval-card-model.mjs";
import { createReadGateStore, nextReadGateReplay, readGateAllowIntent, readGateKey, readGateView, recordReadState, recordRowsFit } from "./approval-read-gate-model.mjs";
import { ApprovalReadRows } from "./generated/code-current/approval-read-gate.mjs";
// w11-sweep-ccres (w10-ccres-approval-card review item 2): the card's display escapes, one copy each from approval-titles
// (D1). cc32965c2 imports shared-9 `S as Y` (LO: bidi controls, line / paragraph separators and Arabic format marks shown
// as \uXXXX) and shared-18 `G as J` (nq: control and invisible characters escaped, rendered text kept).
import { LO as Y } from "./generated/approval-titles/shared-9-CM21XrJw.mjs";
import { nq as J } from "./generated/approval-titles/shared-18-D3y8YMFN.mjs";
// V3-W14-approvals: the 3.6556.2 card pieces, one copy each (D1). The decision row and its buttons are shared-10 FS / IS
// (cc32965c2 `Ot as fr`, the row its tool card Sv renders), sliced by extract-cowork-approval.mjs; IS draws each decision
// as the CDS Button (shortcut keycap, busy spinner, disabled-reason tooltip). OS is the allow arming kS wraps (cc32965c2
// `Ft as ir`). The title is shared-5 bL (cc32965c2 `tt as Lt`), sliced by extract-question-card.mjs.
// U-ALL-FIX-1126 Q11 (cowork-r4-11): the 4.16336.0 decision row — shared-26 cT (export Vf; 3.6556.2 shared-10 FS),
// lT (3.6556.2 IS) and eT (export Xf; 3.6556.2 OS), cut by extract-cowork-approval-v4.mjs — and the 4.16336.0 card header
// (shared-33 rG; 3.6556.2 bL).
import { ApprovalActions, ApprovalActionButton, useApprovalAllowArm } from "./generated/cowork-approval-v4/index.mjs";
import { QuestionCardHeader as ApprovalTitle } from "./generated/question-card-v4/card-header.mjs";
// host-wiring/chat (4.16336.0): the url / form elicitation cards' own Buttons, the link Card, the folded-detail Collapsible,
// the token warning's TextLink and the class joins are the cds-core graph's (shared-frame-CJdE5Ria Xu → Id, Bh → Nu, LA,
// Lg → Eu, Q). 4.16336.0 cc32965c2 calls them as before (Card {size:"sm"} without the new `outlined`; $b's Collapsible
// with the default Trigger, whose caret is now CaretRightFilled). The tool card's decisions stay the 3.6556.2
// cowork-approval FS / IS buttons (that region renders them).
import { CdsButton, CdsCard, CdsCollapsible, CdsTextLink, cdsClassNames } from "./cds-core.mjs";
import { ElicitationField, ElicitationForm, elicitationInitialValues as formInitialValues, readElicitationForm } from "./generated/approval-elicitation-v4/index.mjs";
import { useIntl } from "./source-routines-shared-adapters.jsx";
import { useSourceToasts } from "./source-toast.jsx";
import { Icon } from "./icons";
import { usePersona } from "./use-persona.js";
import { useCardHotkeys } from "./use-card-hotkeys.js";
import { approvalIdentity, isPlanReviewRequest, queuedApprovals, visibleApprovals } from "./approval-draft-model.mjs";
import { useApprovalCardLanding } from "./generated/approval-landing-v4/card-landing.mjs";
import { revealClickGuard, useRevealSettled } from "./generated/approval-landing-v4/reveal-guard.mjs";
import { assistantName } from "./persona-store.mjs";
import { hostGrowthBookFlag } from "./host-growthbook.mjs";
import { ComputerUseAccessList, ComputerUseAccessNote, ComputerUseAccessTitle, ComputerUseTakeoverTitle, ComputerUseTeachCardBody } from "./computer-use-approval-card.jsx";
import { computerUseAccessRequest, computerUseTakeoverRequest, computerUseTeachRequest } from "./computer-use-model.mjs";
import "./source-approval-card.css";
import { t } from "../electron/i18n/index.mjs";

function useOverflowFocus(ref, contentKey) {
  const [overflow, setOverflow] = useState(false);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    let live = true;
    const measure = () => { if (live) setOverflow(detailsOverflow(element)); };
    const window = element.ownerDocument.defaultView;
    const resize = window?.ResizeObserver && new window.ResizeObserver(measure);
    resize?.observe(element);
    const observeChildren = () => {
      resize?.disconnect();
      resize?.observe(element);
      for (const child of element.children) resize?.observe(child);
      measure();
    };
    const mutation = window?.MutationObserver && new window.MutationObserver(observeChildren);
    mutation?.observe(element, { childList: true, subtree: true, characterData: true });
    element.ownerDocument.fonts?.ready.then(measure);
    observeChildren();
    return () => { live = false; resize?.disconnect(); mutation?.disconnect(); };
  }, [ref, contentKey]);
  return overflow;
}

// V3-W14-approvals: a decision as shared-10 IS takes it (cc32965c2 Sv's cr / pr / Ti / yi objects). In the card
// placement only Allow once shows its keycap (yi `shortcut: "cmd+enter"`); Deny ("esc"), the session allow and Always
// allow ("cmd+shift+enter") carry `chordHintHidden: Kn !== "dock"`, so IS gives them aria-keyshortcuts instead. While a
// decision is sending its button is busy (CDS Button spinner) and the others are held (aria-disabled, inert click: IS
// `held`); an allow the read gate holds is disabled with the gate's hint as its disabledReason (z_).
// `shortcut` is the chord a host card listens for (an aria-keyshortcuts value such as "Meta+Enter Control+Enter", or
// IS's keycap form "cmd+enter"); `keycap` is the chord drawn on the button (the card's ⌘↵ / plan keycaps), else the
// chord is only announced.
const CHORD_KEYS = { Meta: "cmd", Control: "ctrl", Shift: "shift", Alt: "alt", Enter: "enter", Escape: "esc", Period: "." };
export function chordOf(shortcut) {
  if (typeof shortcut !== "string" || !shortcut) return undefined;
  if (!/^[A-Z]/.test(shortcut)) return shortcut;
  return shortcut.split(" ")[0].split("+").map(key => CHORD_KEYS[key] ?? key.toLowerCase()).join("+");
}
// claude-6.28899.6-1to1-20261130 code-27 (6.28899.6 ccbc7e432-B49W6Hmz.js#X, cc32965c2-BtwUANAc.js#WD):
// Responsive label that swaps data-approval-whole for data-approval-short under @container tight-lg/md/sm rules
// (source-approval-card.css c2d1aeb56-Cxyn2WAU.js "c9bddf7be").
export function ApprovalAdaptiveLabel({ whole, short, least, iconAt }) {
  if (short === undefined && least === undefined) return whole;
  const shortClass = least === undefined ? "hidden" : "hidden [@container_(max-width:300px)]:!hidden";
  return <>
    <span data-approval-whole="">{whole}</span>
    <span data-approval-short="" data-approval-icon={iconAt === "short" ? "" : undefined} aria-hidden="true" className={shortClass}>{short ?? whole}</span>
    {least !== undefined ? <span data-approval-icon={iconAt === "least" ? "" : undefined} aria-hidden="true" className="hidden [@container_(max-width:300px)]:inline">{least}</span> : null}
  </>;
}
// 6.28899.6 cc32965c2-BtwUANAc.js#WD (:426-444, :1384, :1461): short button labels shown in tight containers.
export function approvalShortLabel(action) {
  if (!action) return undefined;
  if (action.shortLabel !== undefined) return action.shortLabel;
  if (action.key === "acceptForSession" || action.key === "session" || action.label === t("Allow for this session")) return t("Allow session");
  if (action.label === t("Allow for all tasks")) return t("Allow all tasks");
  if (action.label === t("Always allow for this website")) return t("Always allow");
  return undefined;
}
// 6.28899.6 cc32965c2-BtwUANAc.js#WD (:675-691): the three scroll-to-allow read-gate hints.
export function approvalReadHints() {
  return {
    request: t("Scroll through this request to allow it."),
    up: t("Scroll up to see what you’re allowing."),
    title: t("Scroll the title to its end to allow this."),
  };
}
// 6.28899.6 cc32965c2-BtwUANAc.js#WD (:703-706): (max-height: 420px) viewport check, latched per request identity so
// the title moves into the scrollable body on short viewports (unless reasonLeads).
function useShortViewport(identity) {
  const [short, setShort] = useState(() => (typeof window !== "undefined" && typeof window.matchMedia === "function" ? window.matchMedia("(max-height: 420px)").matches : false));
  const [latched, setLatched] = useState(null);
  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return undefined;
    const mq = window.matchMedia("(max-height: 420px)");
    const update = () => setShort(mq.matches);
    update();
    mq.addEventListener?.("change", update);
    return () => mq.removeEventListener?.("change", update);
  }, []);
  if (short && latched !== identity) setLatched(identity);
  return short || latched === identity;
}
// 6.28899.6 cc32965c2-BtwUANAc.js#$p: notice banner (detailWarning / Warnings region).
export function ApprovalNotice({ id, testId, plain = false, children }) {
  const icon = plain ? "Info" : "Warning";
  return <div id={id} data-testid={testId} className="flex items-start gap-xs rounded-lg bg-alpha-1 px-md py-sm text-footnote text-secondary">
    <Icon name={icon} size={16} className={`mt-px shrink-0 ${plain ? "text-muted-as-secondary" : "text-warning"}`} />
    <div data-approval-read-line="" className="flex min-w-0 flex-1 flex-col gap-0.5 select-text break-words">{children}</div>
  </div>;
}
export function approvalDecision(action, { busy = false, busyAction = null, enabled = true, onAction, shortcut, keycap, disabledReason } = {}) {
  const spinning = busy && busyAction === action.key;
  const held = typeof disabledReason === "string" ? disabledReason !== "" : disabledReason != null;
  const chord = keycap ?? chordOf(shortcut);
  const short = approvalShortLabel(action);
  return {
    key: action.key,
    label: short !== undefined ? <ApprovalAdaptiveLabel whole={action.label} short={short} /> : action.label,
    variant: action.primary ? "primary" : "secondary",
    onClick: () => { if (!busy && enabled && !held) onAction?.(action.key); },
    ...(spinning ? { busy: true } : busy ? { held: true } : null),
    ...(!enabled && !busy ? { disabled: true } : held ? { disabled: true, disabledReason } : null),
    ...(chord ? { shortcut: chord, chordHintHidden: keycap === undefined } : null),
    ...(action.persistent ? { persistent: true } : null),
    ...(action.title ? { tooltip: action.title } : null),
    ...(action.description ? { description: action.description } : null),
    testId: `approval-action-${action.key}`,
  };
}
// The host cards' single decision button (the plan cards, the teach card, a link): IS for one decision.
export function ActionButton(props) {
  return <ApprovalActionButton action={approvalDecision(props.action, props)} chordHints />;
}
// cc32965c2 `Ft as ir` (shared-10 kS): the allow buttons of a card that is not a tool card sit in this click arming span.
export function ApprovalAllowArm({ armKey, children }) {
  const realmRef = useRef(null);
  const onClickCapture = useApprovalAllowArm({ armKey, realmRef });
  return <span ref={realmRef} className="contents" data-approval-allow="" onClickCapture={onClickCapture}>{children}</span>;
}

// cc43287c9 (JBp1lgty6k): the sr-only "Sending response…" while a decision is on its way.
export function BusyAnnouncement() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setReady(true), 100);
    return () => clearTimeout(timer);
  }, []);
  return <span className="sr-only" role="status">{ready ? t("Sending response…") : ""}</span>;
}

// NM (approval-current.js:15959-16006): an sr-only role=status span. A new request
// identity (or new copy for it) clears it, then fills it 50 ms later so screen readers
// announce the blocking prompt; re-renders of the same identity and text stay silent.
function ApprovalAnnouncement({ identity, text }) {
  const ref = useRef(null), announced = useRef({});
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const last = announced.current;
    if (!text || (last.identity === identity && last.text === text)) {
      if (last.identity !== identity) { element.textContent = ""; announced.current = {}; }
      return;
    }
    element.textContent = "";
    const window = element.ownerDocument.defaultView ?? globalThis;
    const timer = window.setTimeout(() => {
      element.textContent = text;
      announced.current = { identity, text };
    }, 50);
    return () => window.clearTimeout(timer);
  }, [identity, text]);
  // cc32965c2 Mv: `n("span", { ref: de, role: "status", className: "sr-only select-none" })`.
  return <span ref={ref} className="sr-only select-none" role="status" data-approval-announcement="" />;
}

export function currentlyVisible(element) {
  if (!element?.isConnected) return false;
  const document = element.ownerDocument, window = document.defaultView;
  if (!window) return false;
  const clips = [];
  for (let parent = element.parentElement; parent && parent !== document.body; parent = parent.parentElement) {
    const style = window.getComputedStyle(parent);
    if (style.overflowX === "visible" && style.overflowY === "visible") continue;
    clips.push({ rect: parent.getBoundingClientRect(), overflowX: style.overflowX, overflowY: style.overflowY,
      scrollPaddingTop: style.scrollPaddingTop, scrollPaddingBottom: style.scrollPaddingBottom });
  }
  return approvalHasVisibleIntersection({ rect: element.getBoundingClientRect(),
    viewport: { width: window.innerWidth, height: window.innerHeight }, clips,
    visible: typeof element.checkVisibility !== "function" || element.checkVisibility() });
}

// shared-6 aR observes hidden -> visible before restarting the hotkey clock.
// This is independent of the Xo click clock; an initial visible IO callback
// does not restart the grace, and key dispatch still checks current geometry.
export function useHotkeyArming(root, armKey, active) {
  const clock = useRef(null);
  if (!clock.current) clock.current = createApprovalHotkeyArming({ active });
  useLayoutEffect(() => {
    const state = createApprovalHotkeyArming({ active });
    clock.current = state;
    const element = root.current;
    const document = element?.ownerDocument, window = document?.defaultView;
    if (!element || !window || !window.IntersectionObserver) return;
    let live = true, intersecting = true, frame = 0;
    const check = () => {
      if (live) state.observeVisibility({ intersecting, visible: currentlyVisible(element) });
    };
    const observer = new window.IntersectionObserver(entries => {
      if (!live) return;
      for (const entry of entries) intersecting = entry.isIntersecting;
      check();
    });
    observer.observe(element);
    const schedule = () => {
      if (!live || frame) return;
      frame = window.requestAnimationFrame(() => { frame = 0; check(); });
    };
    document.addEventListener("scroll", schedule, { capture: true, passive: true });
    window.addEventListener("resize", schedule, { passive: true });
    return () => {
      live = false;
      observer.disconnect();
      document.removeEventListener("scroll", schedule, { capture: true });
      window.removeEventListener("resize", schedule);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [root, armKey]);
  useLayoutEffect(() => { clock.current.setActive(active); }, [active]);
  return () => clock.current.isArmed();
}

// mcpServer/elicitation/request form mode: the 3.6556.2 form (generated/approval-elicitation): cd359c6df b (cc32965c2 oa),
// one c9e77b76c A (Wr) per requested property with its label, control, hint and submit-time error, seeded by ce3d4614c a
// (Do) and read and validated on submit by ce3d4614c o (Eo).
const NO_INVALID = new Set();
function openExternalLink(url) {
  return window.desktop?.call?.("external", { url }) ?? Promise.reject(new Error(t("Could not open the link.")));
}

// R4i-transcript TR2: 2.42304.0 c12c146ad `R="focus-visible:outline-1 focus-visible:outline-fill-accent focus-visible:outline-offset-2"`
// (exported as s), which c96d752d0's tool card puts on its frame (`className:Us("gap-[24px]",SCe,Ot==="card"&&"w-full max-w-[480px]")`).
// When qj lands on the card, Zw adds Yw (focus-visible:outline-none plus the ::after ring) and the outline yields to it.
export const CARD_FOCUS_OUTLINE = "focus-visible:outline-1 focus-visible:outline-fill-accent focus-visible:outline-offset-2";
// V3-W14-approvals: the 3.6556.2 card shell, c2d1aeb56 q (cc32965c2 `a as ao`) in the card presentation (c2d1aeb56 A,
// the transcript placement these cards use here; the official Code session's own placement is the approval dock): V,
// then `w = d === "card" && !f && "epitaxy-card-outline"`, then the caller's className. No backdrop (B is the dock's)
// and queue depth 0 (`x = p ? 0 : s`). c16f2c953 o (variant "host") draws it as one div with these classes.
export const APPROVAL_CARD_SHELL = "epitaxy-approval-card relative isolate flex flex-col rounded-card p-[12px] gap-[12px] max-h-[60vh] origin-top @container animate-code-approval-promote group-data-[skip-approval-enter]/approval-dock:animate-none motion-reduce:animate-none";
export const APPROVAL_CARD_OUTLINE = "epitaxy-card-outline";
// c2d1aeb56 Y (6.28899.6 c2d1aeb56-Cxyn2WAU.js#U over #H): the body, a scroll clamp that is a focusable "Request details"
// group while it scrolls, empty:hidden and shrinking cleanly when .epitaxy-approval-notices follows.
export const APPROVAL_CARD_BODY = "epitaxy-scroll-clamp scroll-fade-y focus-visible:outline-hidden focus-visible:shadow-focus epitaxy-approval-body flex min-h-0 flex-col gap-[12px] overflow-y-auto -mx-[12px] px-[12px] -mt-[4px] pt-[4px] -mb-[8px] pb-[8px] [&>*]:shrink-0 empty:hidden [&:has(~.epitaxy-approval-notices)]:shrink-[1000] [&:has(~.epitaxy-approval-notices)]:min-h-9 [&:has(~.epitaxy-approval-notices):has([data-approval-value])]:min-h-18";
// cc32965c2 Sv: the tool card's className `oa = y("gap-[24px]", co, Kn === "card" && "w-full max-w-[480px]")` and its
// body `a(lo, { className: "gap-[24px]" })` (tailwind-merge: gap-[24px] replaces V's and Y's gap-[12px]).
export const TOOL_CARD_SHELL = cdsClassNames(APPROVAL_CARD_SHELL, APPROVAL_CARD_OUTLINE, "gap-[24px]", CARD_FOCUS_OUTLINE, "w-full max-w-[480px]");
export const TOOL_CARD_BODY = cdsClassNames(APPROVAL_CARD_BODY, "gap-[24px]");
// The elicitation and plan cards (bs / Ss / Fs: `a(ao, { … })` with no className, `a(lo, …)`): V's gap-[12px].
export const PLAIN_CARD_SHELL = cdsClassNames(APPROVAL_CARD_SHELL, APPROVAL_CARD_OUTLINE);
// cc32965c2 uo (c2d1aeb56 K): the elicitation actions stack in a narrow card.
const NARROW_STACK = "[@container_(max-width:420px)]:flex-col [@container_(max-width:420px)]:items-stretch";
// cc32965c2 N_: a tool's detail value; C_ / w_ / T_: the clamped, whole and footnote text blocks.
const DETAIL_VALUE = "bg-alpha-1 rounded-[5px] py-md px-lg text-code text-secondary whitespace-pre-wrap break-words select-text [unicode-bidi:plaintext]";
const SCROLL_CLAMP = "epitaxy-scroll-clamp scroll-fade-y focus-visible:outline-hidden focus-visible:shadow-focus";
const BODY_CLAMPED = "text-body text-secondary select-text break-words max-h-[calc(3*var(--cds-leading-body))] overflow-y-auto [unicode-bidi:plaintext]";
const BODY_WHOLE = "text-body text-secondary select-text break-words [unicode-bidi:plaintext]";
// A context line naming a path ("Working directory: /var/…"): the label never splits (CJK may break between any two
// characters, and "：/" is unbreakable, so "工作目" was left alone on line 1); the path breaks anywhere, so it fills line 1.
function contextText(part) {
  const at = part.value ? part.text.lastIndexOf(part.value) : -1;
  if (at < 0) return part.text;
  return <>{at > 0 ? <span className="whitespace-nowrap">{part.text.slice(0, at)}</span> : null}<span className="break-all">{part.value}</span>{part.text.slice(at + part.value.length)}</>;
}
// A launch.json environment block: eight code lines, then it scrolls.
const ENV_STYLE = { maxHeight: "calc(8 * var(--cds-leading-code) + 2 * var(--cds-pad-md))" };

// V3-w10-ccres-approval-card: the 3.6556.2 change card's blocks (cc32965c2-BQu1bA_w.js, readable :11099-11240 and the
// card body :11660-11970), for the fields approvalChangeCard sets. Icons are CDS size "sm" (16px).
// O_ / k_: the sign glyphs and their slot.
const CHANGE_SIGNS = {
  add: { icon: "Add", className: "text-git-added" },
  remove: { icon: "Minus", className: "text-git-removed" },
  change: { icon: "ArrowClockwise", className: "text-muted-as-secondary" },
};
const SIGN_SLOT = "flex h-[1lh] w-4 shrink-0 items-center";
// rm = 13 lines: E_ the script's scroll height.
const SCRIPT_STYLE = { maxHeight: "calc(13 * var(--cds-leading-code) + 2 * var(--cds-pad-md))" };
// w_: the more-lines note.
const BODY_SECONDARY = "text-body text-secondary select-text break-words [unicode-bidi:plaintext]";

// The line's message with its rich tags: uv <b> "text-primary [unicode-bidi:plaintext]", dv <code>
// "text-code-medium text-primary [unicode-bidi:plaintext]", lv <sr> "sr-only".
function ChangeLineText({ text }) {
  return changeLineParts(text).map((part, index) => part.tag === "b"
    ? <span key={index} className="text-primary [unicode-bidi:plaintext]">{Y(part.text)}</span>
    : part.tag === "code" ? <code key={index} className="text-code-medium text-primary [unicode-bidi:plaintext]">{Y(part.text)}</code>
    : part.tag === "sr" ? <span key={index} className="sr-only">{Y(part.text)}</span>
    : <React.Fragment key={index}>{Y(part.text)}</React.Fragment>);
}

// W14-code r7 r7pa-01/02: cc32965c2 We's value block (`n("div",{title,"data-approval-value":"",className:N_,children:
// Y(e)})`), for the card's own detail and for the host detail bodies source-session.jsx draws (a file request's path).
export function ApprovalDetailValue({ text, title }) {
  return <div data-approval-value="" className={DETAIL_VALUE} title={title}>{Y(text)}</div>;
}
// W14-code r7 r7pa-02: cc32965c2 $_ — one folded detail: CDS Collapsible (shared-frame xa = fO) with the footnote label
// trigger, and in its panel either D_'s numbered lines (`lined`) or the bidi-override pre, both through Y.
export function ApprovalFold({ label, text, open, lined }) {
  return <CdsCollapsible.Root defaultOpen={open === true}>
    <CdsCollapsible.Trigger><span className="text-footnote text-muted-control">{label}</span></CdsCollapsible.Trigger>
    <CdsCollapsible.Panel>{lined
      ? <div className="mt-1 overflow-hidden rounded-[5px] bg-alpha-1"><ApprovalExactLines script={text} /></div>
      : <pre dir="ltr" className="mt-1 bg-alpha-1 rounded-[5px] py-md px-lg text-code text-secondary whitespace-pre-wrap break-all select-text [unicode-bidi:bidi-override]">{Y(text)}</pre>}
    </CdsCollapsible.Panel>
  </CdsCollapsible.Root>;
}
// cc32965c2 Ae: the folds column (`n("div",{"data-testid":"approval-folds",className:"flex flex-col gap-1",children:
// i.foldedDetail?.map($_)})`); a_'s script fold is labelled `Cm.foldLines` over `Cm.script` with Yg's line count, and
// is `lined` (D_). The workflow card's script is that fold (open when there is nothing else to read, Claude's dialog).
const FOLD_LINES = { defaultMessage: "{label} · {lines, plural, one {# line} other {# lines}}", id: "ei+6nE6ZLb" };
const SCRIPT_LABEL = { defaultMessage: "script", id: "HHGY4M5mrS" };
export function ApprovalScriptFolds({ script, open }) {
  const intl = useIntl();
  const label = intl.formatMessage(FOLD_LINES, { label: intl.formatMessage(SCRIPT_LABEL), lines: script.replace(/\n$/, "").split("\n").length });
  return <div data-testid="approval-folds" className="flex flex-col gap-1"><ApprovalFold label={label} text={script} open={open} lined /></div>;
}
// T_: the detail note's footnote text (approval-detail-note).
export const DETAIL_NOTE = "text-footnote text-muted-as-secondary select-text break-words [unicode-bidi:plaintext]";

// D_: exact lines as a numbered ltr pre (each line a block span whose ::before draws its number).
export function ApprovalExactLines({ script }) {
  const trailing = script.endsWith("\n");
  const lines = script.replace(/\n$/, "").split("\n");
  return <pre dir="ltr" className="py-md pe-lg text-code text-secondary whitespace-break-spaces break-words select-text [unicode-bidi:bidi-override]">
    {lines.map((line, index) => <span key={index} data-line={index + 1}
      className="relative block ps-[6ch] before:absolute before:start-0 before:w-[4.5ch] before:text-end before:text-muted-as-secondary before:select-none before:content-[attr(data-line)]">
      {Y(line)}{index < lines.length - 1 || trailing ? "\n" : null}</span>)}
  </pre>;
}

// A_: a whole script as a labelled group; otherwise a 13-line scroll clamp (c2d1aeb56 J: "epitaxy-scroll-clamp
// scroll-fade-y …", a focusable labelled group while it scrolls) with the more-lines note when it may run past.
function ApprovalScript({ label, script, whole, moreNote, estimatedPastBlock, noteId }) {
  const ref = useRef(null);
  const overflow = useOverflowFocus(ref, script);
  if (whole) return <div role="group" aria-label={label} data-testid="approval-script" className="overflow-hidden rounded-[5px] bg-alpha-1">
    <ApprovalExactLines script={script} />
  </div>;
  const note = estimatedPastBlock || overflow ? moreNote : undefined;
  return <>
    <div className="overflow-hidden rounded-[5px] bg-alpha-1 has-[:focus-visible]:shadow-focus">
      <div ref={ref} {...scrollRegionProps(label, overflow)} data-testid="approval-script" aria-describedby={note ? noteId : undefined}
        className="epitaxy-scroll-clamp scroll-fade-y focus-visible:outline-hidden focus-visible:shadow-focus overflow-y-auto scroll-fade-size-[8px]"
        style={SCRIPT_STYLE}><ApprovalExactLines script={script} /></div>
    </div>
    {note ? <p id={noteId} className={BODY_SECONDARY}>{note}</p> : null}
  </>;
}

// me / he: the change groups (each a footnote heading over its line list, exact lines and script), inside the target's
// bordered box when the card names a target (Cloud glyph, the name, the scope with its glyph; the spoken form sr-only).
export function ApprovalChangeBlock({ target, groups, signed }) {
  const groupId = useId();
  if (!groups?.length) return null;
  const list = <div className="flex flex-col gap-md">
    {groups.map((group, index) => {
      const id = `${groupId}-${index}`;
      return <div key={id} className="flex flex-col gap-0.75">
        <div id={id} className="text-footnote text-muted-as-secondary select-text [unicode-bidi:plaintext]">{Y(group.heading)}</div>
        {group.lines?.length > 0 ? <ul role="list" aria-labelledby={id} className="flex flex-col gap-0.75">
          {group.lines.map((line, row) => <li key={row} data-sign={line.sign} className="flex gap-sm text-body text-secondary">
            {signed ? <span className={SIGN_SLOT}>{line.sign && CHANGE_SIGNS[line.sign]
              ? <Icon name={CHANGE_SIGNS[line.sign].icon} size={16} className={CHANGE_SIGNS[line.sign].className} /> : null}</span> : null}
            <span className="min-w-0 select-text break-words [unicode-bidi:plaintext]"><ChangeLineText text={line.text} /></span>
          </li>)}
        </ul> : null}
        {group.exactLines?.length ? <div role="group" aria-labelledby={id} data-testid="approval-exact-lines" className="overflow-hidden rounded-[5px] bg-alpha-1">
          <ApprovalExactLines script={group.exactLines.map(exactLineText).join("\n")} />
        </div> : null}
        {group.script === undefined ? null : <ApprovalScript label={group.heading} script={group.script} whole={group.scriptWhole === true}
          moreNote={group.scriptMoreNote} estimatedPastBlock={group.scriptEstimatedPastBlock} noteId={`${id}-more`} />}
      </div>;
    })}
  </div>;
  if (!target) return list;
  return <div className="flex flex-col gap-md rounded-lg border border-alpha-2 p-md">
    <span className="sr-only">{Y(target.spoken)}</span>
    <div aria-hidden="true" className="flex items-start gap-md text-body">
      <span className="flex min-w-0 flex-1 gap-sm font-medium text-primary">
        <span className={SIGN_SLOT}><Icon name="Cloud" size={16} /></span>
        <span data-testid="approval-change-target" className="min-w-0 select-text break-words [unicode-bidi:plaintext]">{Y(target.name)}</span>
      </span>
      <span className="flex shrink-0 gap-xs text-secondary">
        <span className={SIGN_SLOT}><Icon name={target.scopeIcon} size={16} /></span>
        {Y(target.scope)}
      </span>
    </div>
    {list}
  </div>;
}

// xe: the footnote paragraph (the lines joined by a space).
export function ApprovalFootnote({ footnote }) {
  return footnote?.length ? <p className="text-body text-secondary select-text break-words [unicode-bidi:plaintext]">{Y(footnote.join(" "))}</p> : null;
}

// se: the served text, a labelled group.
export function ApprovalServedText({ servedText }) {
  return servedText ? <div role="group" aria-label={servedText.label} className="rounded bg-alpha-1 px-lg py-md text-body select-text break-words">
    <p className="whitespace-pre-wrap text-secondary [unicode-bidi:plaintext]">{J(servedText.body)}</p>
  </div> : null;
}

// V3-w10-trans-approval-titles-host: the 3.6556.2 card title (cc32965c2 L, readable :12035-12100) for a heading from the
// generated title builders (approval-card-model.mjs officialHeading): one message per shape with rich tags, each <b> /
// <meta> part span.text-primary [unicode-bidi:plaintext] (ev…av), <glued> the session line's no-wrap run (hl). The
// assistant stays the session's own ({name}, the card's C2 persona) where the original says Claude.
const TITLE_EMPHASIS = "text-primary [unicode-bidi:plaintext]";
const TITLE_TEMPLATES = {
  // 7px6ACmQ5k / EFOijHTneN / a2973u92KO / wF6CuCZpBR
  metaTail: "Allow {name} to <b>{action}</b> <meta>{metaText}</meta> <b>{tail}</b>?",
  meta: "Allow {name} to <b>{action}</b> <meta>{metaText}</meta>?",
  tail: "Allow {name} to <b>{action} {tail}</b>?",
  plain: "Allow {name} to <b>{action}</b>?",
};
// FormattedMessage's value functions: a tag's chunks (text and placeholder values, in order) become its element.
const TITLE_TAGS = {
  b: (chunks, key) => <span key={key} className={TITLE_EMPHASIS}>{chunks}</span>,
  meta: (chunks, key) => <span key={key} className={TITLE_EMPHASIS}>{chunks}</span>,
  glued: (chunks, key) => <span key={key} className="inline-flex max-w-full items-end leading-tight">
    {chunks.map((chunk, index) => typeof chunk === "string"
      ? <span key={index} className="shrink-0 whitespace-pre">{chunk}</span>
      : <span key={index} className="min-w-0">{chunk}</span>)}</span>,
};
// The looked-up template (the translation may move the tags) is split into its tags first and the values put in after,
// so a value is never read as markup.
export function richTitle(template, values, tags = TITLE_TAGS) {
  const fill = (text, prefix) => text.split(/\{(\w+)\}/).flatMap((piece, index) => index % 2
    ? Object.hasOwn(values, piece) ? [typeof values[piece] === "string" ? values[piece] : <React.Fragment key={`${prefix}${index}`}>{values[piece]}</React.Fragment>] : [`{${piece}}`]
    : piece ? [piece] : []);
  const out = [];
  let last = 0, count = 0;
  for (const match of template.matchAll(/<(b|meta|glued|link)>([\s\S]*?)<\/\1>/g)) {
    out.push(...fill(template.slice(last, match.index), `t${count}-`));
    out.push(tags[match[1]](fill(match[2], `c${count}-`), `tag${count}`));
    last = match.index + match[0].length;
    count++;
  }
  out.push(...fill(template.slice(last), "end-"));
  return out.map((part, index) => typeof part === "string" ? <React.Fragment key={`s${index}`}>{part}</React.Fragment> : part);
}
export function OfficialHeadingTitle({ heading, name }) {
  const shape = heading.meta && heading.tail ? "metaTail" : heading.meta ? "meta" : heading.tail ? "tail" : "plain";
  return <>{richTitle(t(TITLE_TEMPLATES[shape], { name }), { action: heading.action, metaText: heading.meta ?? "", tail: heading.tail ?? "" })}</>;
}
// C_ / w_ (readable :11096-11098): the description clamps to three lines and scrolls, unless it is the builder's own
// prose (ownProse) and is shown whole; T_ is no part of it.
const DESCRIPTION_CLAMPED = "text-body text-secondary select-text break-words max-h-[calc(3*var(--cds-leading-body))] overflow-y-auto [unicode-bidi:plaintext]";
const DESCRIPTION_PROSE = "text-body text-secondary select-text break-words [unicode-bidi:plaintext]";
// j (readable :11570-11580): the description in so (c2d1aeb56 J: "epitaxy-scroll-clamp scroll-fade-y …", a focusable
// group labelled "Description" while it scrolls). With descriptionAsTooltip it is not shown: ie, an sr-only sentence,
// says it instead, and the detail (else the reason, else the title) carries it as its tooltip (le).
function ApprovalDescription({ heading }) {
  const ref = useRef(null);
  const text = heading?.overrideDescription;
  const overflow = useOverflowFocus(ref, text ?? "");
  if (!text) return null;
  if (heading.descriptionAsTooltip) return <span data-testid="approval-hidden-sentence" className="sr-only select-none">{text}</span>;
  return <div ref={ref} {...scrollRegionProps(t("Description"), overflow)}
    className={`epitaxy-scroll-clamp scroll-fade-y focus-visible:outline-hidden focus-visible:shadow-focus ${heading.ownProse ? DESCRIPTION_PROSE : DESCRIPTION_CLAMPED}`}>{text}</div>;
}

export function SourceApprovalCardView({ request, item, busy = false, busyAction = null,
  error = "", onAction, enabled = true, isActive = true, menuOpen = false,
  armKey, renderDetails, className = "", readGateStore, model: givenModel, onOpenTasks, autoSwitch = null, hotkeys = true }) {
  usePersona(); // C2: re-render the title when the assistant name changes
  // model: a card model a source already built (approvalChangeCard); otherwise the request's own.
  const model = givenModel ?? approvalCardModel(request, item);
  const root = useRef(null), body = useRef(null), actions = useRef(null), reason = useRef(null);
  const identity = armKey ?? request?.bridgeApproval?.instanceId ?? request;
  // toolcards-01 read gate (approval-read-gate-model.mjs; 2.42304.0 c96d752d0 Rj): ApprovalReadRows (UDe) reports
  // into the card's own store (wj, or one handed in); the allows are held / replay the hint from it.
  const gate = model.rowsReadGate;
  // 3.6556.2 cc32965c2 yn: the rows key, else (I_) the change block's key.
  const gateKey = readGateKey(identity, model) ?? changeRowsGateKey(identity, model);
  const changeGated = changeRowsGated(model) && gateKey !== null;
  const [ownGateStore] = useState(createReadGateStore);
  const gateStore = readGateStore ?? ownGateStore;
  const gateSnapshot = useSyncExternalStore(gateStore.subscribe, gateStore.get, gateStore.get);
  const [gateReplay, setGateReplay] = useState(null);
  const onRowsReadState = useCallback(state => { recordReadState(gateStore, gateKey, state); }, [gateStore, gateKey]);
  const onRowsFit = useCallback(fits => { recordRowsFit(gateStore, gateKey, fits); }, [gateStore, gateKey]);
  const readGate = readGateView({ gate, key: gateKey, snapshot: gateSnapshot, replay: gateReplay });
  // Rj pn: the click arming key gains "held-look" while held (a hold that lifts re-arms the 400 ms grace); the
  // hotkey clock (Cp armKey ut) does not.
  const clickArmKey = useMemo(() => readGate.held ? { identity, look: "held" } : identity, [identity, readGate.held]);
  const hotkeyArmed = useHotkeyArming(root, identity, isActive);
  const overflow = useOverflowFocus(body, `${model.detail?.text ?? ""}:${model.reason ?? ""}:${JSON.stringify(model.context)}:${JSON.stringify([model.servedText, model.changeTarget, model.changeGroups, model.footnote, model.detailWarning])}`);
  const isSudoCard = (model.agentTool === "sudo-command" || model.sudoCommand === true) && typeof request?.params?.command === "string" && request.params.command.trim().length > 0;
  const [sudoExplain, setSudoExplain] = useState({ open: false, loading: false, data: null, error: "" });
  const explainMounted = useRef(true);
  useEffect(() => {
    explainMounted.current = true;
    return () => { explainMounted.current = false; };
  }, []);
  const runSudoExplain = useCallback(async (force = false) => {
    if (!isSudoCard || sudoExplain.loading) return;
    if (!force && sudoExplain.data) {
      setSudoExplain(prev => ({ ...prev, open: !prev.open }));
      return;
    }
    if (!force && sudoExplain.open && !sudoExplain.error) {
      setSudoExplain(prev => ({ ...prev, open: false }));
      return;
    }
    setSudoExplain({ open: true, loading: true, data: force ? null : sudoExplain.data, error: "" });
    try {
      const result = await window.desktop?.call?.("sudo-explain", {
        threadId: request?.params?.threadId,
        command: request.params.command,
        cwd: request?.params?.cwd ?? "",
        reason: request?.params?.codeDesktop?.agentTool?.reason ?? request?.params?.codeDesktop?.sudoReview?.reason ?? request?.params?.reason ?? "",
      });
      if (!explainMounted.current) return;
      if (!result || typeof result.summary !== "string" || !result.summary.trim()) {
        throw new Error(t("Couldn’t explain this command."));
      }
      setSudoExplain({
        open: true,
        loading: false,
        data: {
          summary: result.summary.trim(),
          effects: Array.isArray(result.effects) ? result.effects.filter(item => typeof item === "string" && item.trim()) : [],
          risk: ["low", "medium", "high"].includes(result.risk) ? result.risk : "unknown",
        },
        error: "",
      });
    } catch (err) {
      if (!explainMounted.current) return;
      setSudoExplain({ open: true, loading: false, data: null, error: err?.message || t("Couldn’t explain this command.") });
    }
  }, [isSudoCard, request, sudoExplain.data, sudoExplain.error, sudoExplain.loading, sudoExplain.open]);
  const reasonOverflow = useOverflowFocus(reason, model.reason ?? "");
  // claude-6.28899.6-1to1-20261130 code-27 (cc32965c2-BtwUANAc.js#WD :703-706, :1772-1775): (max-height: 420px) moves
  // the title inside the scrollable body unless reasonLeads is set; on taller viewports in card mode the title stays pinned above the body.
  const shortViewport = useShortViewport(identity);
  const titleInBody = shortViewport ? model.reasonLeads !== true : false;
  // cc32965c2 bs: the requested schema with its required booleans taken out of `required` (`b = y.filter(e => !_(e))`,
  // `x = {...h, required: b}`) and kept apart (`S = y.filter(_)`, each sent as false when left unchecked); Do's values.
  const intl = useIntl();
  const requested = model.elicitation?.mode === "form" ? model.elicitation.schema : null;
  const form = useMemo(() => {
    if (!requested) return null;
    const isBoolean = name => requested.properties[name]?.type === "boolean";
    const required = Array.isArray(requested.required) ? requested.required : [];
    const schema = { ...requested, required: required.filter(name => !isBoolean(name)) };
    return { schema, booleans: required.filter(isBoolean), initial: formInitialValues(schema), names: Object.keys(requested.properties) };
  }, [requested]);
  const [invalidFields, setInvalidFields] = useState(NO_INVALID);
  const formId = useId();
  useLayoutEffect(() => { setInvalidFields(NO_INVALID); }, [identity]); // eslint-disable-line react-hooks/exhaustive-deps -- a new request starts a new draft
  const actionable = enabled && isActive && typeof onAction === "function" && model.supported;
  // Deny with feedback (model.declineFeedback): an optional note the core continues with instead.
  const [feedbackOpen, setFeedbackOpen] = useState(false), [feedback, setFeedback] = useState("");
  const feedbackRef = useRef(null), feedbackId = useId();
  useLayoutEffect(() => { setFeedbackOpen(false); setFeedback(""); }, [identity]); // eslint-disable-line react-hooks/exhaustive-deps
  // A card that appears inside an existing tool row (OpenClaude Desktop's own approvals: preview_start, an outside site,
  // run_in_terminal, a workflow) grows that row instead of adding tail content: while the transcript follows the
  // end, it is brought fully into view as a new item would be (the scroller's scroll-padding keeps it above the composer).
  useEffect(() => {
    const node = root.current;
    if (!node || node.closest?.(".source-transcript-frame")?.getAttribute("data-following") !== "true") return undefined;
    const frame = requestAnimationFrame(() => { if (node.isConnected) node.scrollIntoView?.({ block: "nearest", behavior: "auto" }); });
    return () => cancelAnimationFrame(frame);
  }, [identity]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (feedbackOpen) feedbackRef.current?.focus({ preventScroll: true }); }, [feedbackOpen]);
  const submit = (action, via = "click") => {
    if (!actionable || busy) return;
    // Rj Nt/Rt (`xt() && n !== "deny"` → Et) and Cp: an allow waits until the rows are read; a blocked click (or
    // Allow once from the keyboard) replays the hint while the gate isn't holding.
    if (readGate.gated && action !== model.deny?.key) {
      const intent = readGateAllowIntent({ gate, key: gateKey, current: gateStore.get(), via,
        primary: model.allows.some(allow => allow.key === action && allow.primary) });
      if (intent === "replay") { setGateReplay(previous => nextReadGateReplay(previous, gateKey)); return; }
      if (intent === "ignore") return;
    }
    if (model.declineFeedback && action === model.deny?.key && feedbackOpen && feedback.trim()) {
      onAction(action, { feedback: feedback.trim() });
      return;
    }
    // The form answers through its own submit (bs O), which ⌘↵ requests like the Submit button.
    if (form && action === "accept") {
      root.current?.querySelector(`form[id="${CSS.escape(formId)}"]`)?.requestSubmit();
      return;
    }
    onAction(action);
  };
  const [linkError, setLinkError] = useState("");
  const openLink = () => {
    setLinkError("");
    Promise.resolve().then(() => openExternalLink(model.elicitation.url))
      .catch(() => setLinkError(t("Could not open the link.")));
  };
  // hotkeys false: a card outside the session (the sidebar hover card, ca0409d7c / cf74bc599 AD: isPanelActive and
  // isFocusedPane false) answers clicks only — no chords and no keycaps.
  const shortcutEnabled = actionable && !busy && !menuOpen && hotkeys;
  // The ⌘⏎ keycap follows the same active/menu gate but survives busy (faded, ks :2886 opacity-0),
  // so the stable-size busy action keeps its width.
  const primaryKeycap = actionable && !menuOpen && hotkeys ? "cmd+enter" : undefined;

  // The allow the shifted chord picks (approvalKeyIntent): the persistent one, else the session one.
  const shiftedAllow = model.allows?.find(allow => allow.persistent)?.key ?? "acceptForSession";
  function keyDown(event) {
    const element = event.target;
    const editor = element.closest?.('input,textarea,select,[contenteditable]:not([contenteditable="false"]),[role="textbox"],[role="combobox"],[role="menu"],[role="listbox"]');
    const target = editor ? "editor" : element === event.currentTarget ? "card"
      : actions.current?.contains(element) ? "actions" : "content";
    const intent = approvalKeyIntent(event, { target, model, busy,
      active: actionable, menuOpen, armed: hotkeyArmed() });
    if (!intent) return;
    event.preventDefault();
    event.stopPropagation();
    if (intent.type === "action") {
      // An old focused card can be scrolled outside its clipping ancestor.
      // Re-read all geometry at key dispatch; observer state can be one frame old.
      if (currentlyVisible(root.current)) submit(intent.action, "keyboard");
      return;
    }
    const buttons = [...(actions.current?.querySelectorAll('button:not(:disabled):not([aria-disabled="true"])') ?? [])];
    if (intent.type === "focus-primary")
      (buttons.find(button => button.hasAttribute("data-approval-primary")) ?? buttons.at(-1))?.focus();
    else if (intent.type === "navigate") {
      const index = buttons.indexOf(event.currentTarget.ownerDocument.activeElement);
      buttons[approvalActionIndex(intent.key, index, buttons.length)]?.focus();
    }
  }
  // The official hotkey hook (Xf) listens on the document: from the session's empty composer or an unfocused
  // page, Esc denies and ⌘⏎ / ⇧⌘⏎ allow, with the same intents (and arming) as keys in the card's content,
  // so an Esc meant as Deny never falls through to the composer's Stop.
  useCardHotkeys(root, shortcutEnabled, (key, event) => {
    const intent = approvalKeyIntent(event, { target: "content", model, busy, active: actionable, menuOpen, armed: hotkeyArmed() });
    if (!intent) return;
    event.preventDefault();
    event.stopPropagation();
    if (intent.type === "action" && currentlyVisible(root.current)) submit(intent.action, "keyboard");
  }, currentlyVisible);
  // 3.6556.2 cc32965c2 Z_ L (readable :12030-12100): the title span (line-clamp-2 when clampTitle and the card shows its
  // detail, else a [data-approval-value]) in bL (cc32965c2 Lt) — one rich message per heading shape, every shape through
  // the same TITLE_TEMPLATES (V3-W14-approvals: the host's own headings too, so no fragment of a sentence is translated
  // on its own).
  // A computer-use request_access: its own title variants (computer-use-approval-card.jsx, official ZEe).
  const title = model.access ? <ComputerUseAccessTitle title={model.access.title} name={assistantName()} />
    : model.takeover ? <ComputerUseTakeoverTitle takeover={model.takeover} name={assistantName()} />
    // 3.6556.2 cc32965c2 L: a card with its own heading (approvalChangeCard) shows it as the whole title.
    : model.ownHeading ? <span className="text-primary [unicode-bidi:plaintext]">{Y(model.ownHeading)}</span>
    : model.heading ? <OfficialHeadingTitle heading={model.heading} name={assistantName()} />
    : model.title;
  const clamped = model.clampTitle && !!model.detail;
  // le (readable :11577): the description shown as a tooltip sits on the detail, else the reason, else the title.
  const descriptionTip = model.heading?.descriptionAsTooltip ? model.heading.overrideDescription : undefined;
  const tipOn = descriptionTip === undefined ? null : model.detail ? "detail" : model.reason ? "reason" : "title";
  const titleRow = <ApprovalTitle><span className={clamped ? "line-clamp-2" : undefined} data-approval-value={clamped ? undefined : ""}
    title={tipOn === "title" ? descriptionTip : undefined}>{title}</span></ApprovalTitle>;
  // c96d752d0 Mj (2.42304.0): the gated rows sit in `q`, "flex flex-col gap-1 rounded bg-alpha-1 px-lg py-md", with
  // the aria-hidden "What Claude sent" footnote while held (`K !== void 0 && h`), wrapped in UDe keyed by the rows.
  // The rows themselves stay the local arguments text in vj's type (the original's rpe row list is not migrated yet).
  const gatedRows = readGate.gated && model.detail
    ? <ApprovalReadRows key={gateKey} onReadState={onRowsReadState} onFits={onRowsFit}>
        <div className="flex flex-col gap-1 rounded bg-alpha-1 px-lg py-md">
          {readGate.heldLabel && <span aria-hidden="true" className="text-footnote text-muted-as-secondary">{t("What Claude sent")}</span>}
          <div role="group" aria-label={t("What Claude sent")} data-approval-value="" title={model.detail.raw}
            className="text-code text-secondary whitespace-pre-wrap break-words select-text [unicode-bidi:plaintext]">{model.detail.text}</div>
        </div>
      </ApprovalReadRows>
    : null;
  // 3.6556.2 cc32965c2 Re / Ve (readable :12245-12268): a gated change block reads together with the footnote inside
  // ApprovalReadRows (headIsFirstLine, keyed by the gate key); otherwise the footnote is its own block after the rows
  // (Be) and before the detail (We), or before rows that trail (H, rowsTrail).
  const changeBlock = <ApprovalChangeBlock target={model.changeTarget} groups={model.changeGroups} signed={changeGroupsSigned(model)} />;
  const footnote = <ApprovalFootnote footnote={model.footnote} />;
  const changeArea = changeGated
    ? <ApprovalReadRows key={gateKey} headIsFirstLine onReadState={onRowsReadState} onFits={onRowsFit}>
        <div className="flex flex-col gap-md">{changeBlock}{footnote}</div>
      </ApprovalReadRows>
    : changeBlock;
  const looseFootnote = changeGated ? null : footnote;
  // We / Ie (z, readable :12220-12240): the detail block, `div.flow-root` around Ne — the value in N_ (its title the
  // description tooltip, le "detail"), or the host's own detail body (a file change, a workflow script).
  // W14-code r7 r7pa-01: a host body is drawn only when renderDetails returns one (a file change, a workflow script);
  // undefined (a command, arguments, a URL…) falls back to N_ + Y as We draws it.
  const hostDetails = model.detail && !gatedRows && renderDetails ? renderDetails(model.detail, model) : undefined;
  const details = model.detail ? <div className="flow-root">
      {gatedRows ?? (hostDetails !== undefined
        ? <div className="contents" title={tipOn === "detail" ? descriptionTip : undefined}>{hostDetails}</div>
        : <ApprovalDetailValue text={model.detail.text} title={tipOn === "detail" ? descriptionTip : model.detail.raw} />)}
    </div> : null;
  const footnoteAfterDetails = !!gatedRows && model.rowsTrail !== true;
  // The decisions in shared-10 FS (cc32965c2 Sv `na = n(fr, { … className: y($i, Kn !== "dock" && "justify-end"),
  // armKey: Ji, deny: cr, allows: Mi, hideHintsAfterFrameFocus: !0 })`); the allows' click arming is FS's own (OS, 400 ms).
  const decision = (action, extra) => approvalDecision(action, { busy, busyAction, enabled: actionable, onAction: submit, ...extra });
  const denyDecision = model.supported ? decision(model.declineFeedback && feedbackOpen && feedback.trim() ? { ...model.deny, label: t("Deny with feedback") } : model.deny,
    { shortcut: shortcutEnabled ? "esc" : undefined }) : null;
  // appr-05: cc32965c2 Sv `ii` / `ui(di)` — with the session's Auto offer (`ye`: cc43287c9 _4, handed in as autoSwitch) and
  // the card's own gate (autoSwitchApplies, `Cr`), Allow once is the split button whose "More allow options" menu holds
  // "Allow and switch to Auto"; picking it goes through ye.allowAndSwitchToAuto, then answers Allow once whatever the
  // Auto confirmation said (`ye.allowAndSwitchToAuto((i) => { …, $n("once", !1) })`).
  const autoSwitchOffered = !!autoSwitch && actionable && !readGate.held && autoSwitchApplies(model);
  const switchToAuto = action => () => {
    if (!actionable || busy) return;
    autoSwitch.allowAndSwitchToAuto(() => submit(action.key));
  };
  const allowDecisions = model.supported ? model.allows.map(action => ({ ...decision(action, {
    disabledReason: readGate.allowDisabled ? readGate.disabledReason : undefined,
    keycap: action.primary ? primaryKeycap : undefined,
    shortcut: shortcutEnabled && !action.primary && action.key === shiftedAllow ? "cmd+shift+enter" : undefined }),
    ...(autoSwitchOffered && action.primary && { menuLabel: t("More allow options"), dropdown: [{ label: t("Allow and switch to Auto"),
      description: t("Auto reviews the rest of this session."), onSelect: switchToAuto(action) }] }) })) : [];
  // Deny with feedback (OpenCode's declineFeedback, no official counterpart): the toggle leads the row (FS endDecisions).
  const feedbackToggle = model.declineFeedback && !feedbackOpen
    ? <button type="button" className="sac-feedback-toggle" disabled={!actionable || busy} onClick={() => setFeedbackOpen(true)}>{t("Add feedback")}</button> : null;
  const explainButton = isSudoCard
    ? <CdsButton type="button" variant="secondary" className="sac-explain-btn" data-sudo-explain-btn=""
        disabled={busy || sudoExplain.loading} aria-expanded={sudoExplain.open}
        onClick={() => void runSudoExplain(false)}>
        <Icon name="Info" size={14} className={sudoExplain.loading ? "sac-explain-spin" : undefined} />
        <span>{sudoExplain.loading ? t("Explaining…") : sudoExplain.open && sudoExplain.data ? t("Hide explanation") : t("Explain")}</span>
      </CdsButton>
    : null;
  const leadControl = feedbackToggle && explainButton
    ? <span className="sac-lead-group">{feedbackToggle}{explainButton}</span>
    : explainButton ?? feedbackToggle;
  // claude-6.28899.6-1to1-20261130 code-27 (cc32965c2-BtwUANAc.js#WD :1677-1685): epitaxy-approval-footer(-inline) + tight-lg/md/sm.
  const longWords = !String(intl?.locale ?? "en").toLowerCase().startsWith("en");
  const hasSessionOrSiteAllow = allowDecisions.some(d => d.key === "acceptForSession" || d.key === "session" || d.key === "site-keep" || d.key === "served-lasting" || d.persistent);
  const tightClass = allowDecisions.length >= 3 || longWords
    ? "epitaxy-approval-tight-lg"
    : hasSessionOrSiteAllow
      ? "epitaxy-approval-tight-md"
      : "epitaxy-approval-tight-sm";
  const footerClass = cdsClassNames(model.actionsInline ? "epitaxy-approval-footer-inline" : "epitaxy-approval-footer", tightClass);
  const footer = model.supported ? <ApprovalActions actionsRef={actions} className={footerClass} armKey={clickArmKey}
      deny={denyDecision} allows={allowDecisions} hideHintsAfterFrameFocus
      endDecisions={leadControl ? { lead: leadControl } : undefined} /> : null;
  const shell = (props, children) => <section ref={root} data-approval-presentation="card" data-approval-card-root=""
    data-approval-instance={request?.bridgeApproval?.instanceId} data-approval-method={request?.method} data-approval-kind={model.kind}
    role="group" aria-label={t("Permission request: {action}", { action: approvalAriaAction(model) })} aria-busy={busy || undefined}
    tabIndex={0} onKeyDown={keyDown} onClick={event => event.stopPropagation()} {...props}>{children}</section>;
  const tail = <>
    {busy && <BusyAnnouncement />}
    {model.supported && <ApprovalAnnouncement identity={identity} text={approvalAnnouncement(model)} />}
  </>;
  // request_teach_access: the official teach card (ca31fdde5 Ua) — its own shell "mb-4 overflow-hidden rounded-card border
  // bg-surface-panel shadow-lg" and body (computer-use-approval-card.jsx), Deny (⌘.) then Start guide (⌘↵, armed like
  // every allow). The keys, the landing and the answer stay this card's.
  if (model.teach) {
    const teachActions = <>
      <ActionButton action={model.deny} busy={busy} busyAction={busyAction} enabled={actionable} onAction={submit}
        keycap={actionable && !menuOpen ? "cmd+." : undefined} />
      <ApprovalAllowArm armKey={clickArmKey}>
        {model.allows.map(action => <ActionButton key={action.key} action={action} busy={busy} busyAction={busyAction} enabled={actionable} onAction={submit}
          keycap={action.primary ? primaryKeycap : undefined} />)}
      </ApprovalAllowArm>
    </>;
    return shell({ className: `source-message mb-4 overflow-hidden rounded-card border bg-surface-panel shadow-lg ${CARD_FOCUS_OUTLINE} ${className}`.trim(),
      "data-approval-root": "", "data-computer-use-teach": "" }, <>
      <ComputerUseTeachCardBody teach={model.teach} name={assistantName()} actions={teachActions} />
      {error && <p role="alert" className="sac-error">{error}</p>}
      {tail}
    </>);
  }
  // mcpServer/elicitation/request in url / form mode: cc32965c2 Ss / bs, cards of their own (`a(ao, { queueDepth,
  // children: [body, caution, actions] })`): the title row, the link or the fields in the body, the muted caution line
  // under it, then Decline and the arming span around the allows ("[@container_(max-width:420px)]" stacking, uo).
  const elicitationMode = model.elicitation?.mode;
  if (elicitationMode === "url" || elicitationMode === "form") {
    const url = elicitationMode === "url";
    const message = model.message ? Y(model.message) : null;
    // bs / Ss decide through the card's runtime: while one answer is on its way the form and every button are off (bs
    // `disabled: d`); Ss shows the pressed one busy ("Sending…", ff2VGLJm3K) and the other disabled.
    const off = !actionable;
    const pressed = key => busy && busyAction === key;
    const press = key => () => { if (!busy) submit(key); };
    // bs O: the form's own submit — read and validate (Eo); with nothing invalid, the required booleans default to false.
    const onFormSubmit = event => {
      event.preventDefault();
      if (!actionable || busy) return;
      const { data, invalidFields: invalid } = readElicitationForm(event.currentTarget, form.schema, intl);
      if (invalid.size !== 0) return;
      for (const name of form.booleans) if (data[name] === undefined) data[name] = false;
      onAction("accept", { content: data });
    };
    return shell({ className: cdsClassNames("source-message", PLAIN_CARD_SHELL, className), "data-elicitation-mode": elicitationMode }, <>
      <div ref={body} className={APPROVAL_CARD_BODY} {...scrollRegionProps(t("Request details"), overflow)}>
        {url ? <>
          <ApprovalTitle titleNamesCard>{model.title}</ApprovalTitle>
          {model.elicitation.url ? <CdsCard size="sm" data-testid="epitaxy-elicitation-link">
            {model.elicitation.host ? <span className="text-body min-w-0 [overflow-wrap:anywhere] [unicode-bidi:plaintext] font-medium text-primary">{model.elicitation.host}</span> : null}
            <span className="text-body min-w-0 [overflow-wrap:anywhere] [unicode-bidi:plaintext] text-secondary">{Y(model.elicitation.url)}</span>
          </CdsCard> : null}
          {message ? <p className="text-body min-w-0 [overflow-wrap:anywhere] [unicode-bidi:plaintext] text-secondary whitespace-pre-wrap">{message}</p> : null}
          {model.context.map(part => <p key={part.key} className={BODY_WHOLE} data-context={part.key}>{contextText(part)}</p>)}
        </> : <>
          <ApprovalTitle subtitle={message ? <span className="whitespace-pre-wrap [overflow-wrap:anywhere] [unicode-bidi:plaintext]">{message}</span> : undefined}>{model.title}</ApprovalTitle>
          <ElicitationForm id={formId} size="sm" submitOnModEnter={false} disabled={busy || off}
            onSubmitCapture={event => setInvalidFields(readElicitationForm(event.currentTarget, form.schema, intl).invalidFields)}
            onSubmit={onFormSubmit} data-testid="epitaxy-elicitation-form" data-owns-typing-and-pastes="">
            {form.names.map(name => form.schema.properties[name] === undefined ? null : <ElicitationField key={name} fieldName={name}
              fieldSchema={form.schema.properties[name]} isRequired={form.schema.required?.includes(name) ?? false}
              initialValue={Object.hasOwn(form.initial, name) ? form.initial[name] : undefined} hasSubmitError={invalidFields.has(name)}
              clearSubmitError={field => setInvalidFields(current => {
                if (!current.has(field)) return current;
                const next = new Set(current);
                next.delete(field);
                return next;
              })} />)}
          </ElicitationForm>
        </>}
      </div>
      <p className="text-body text-muted-as-secondary" data-testid="epitaxy-elicitation-caution">
        {/* D23: the original wording keeps "Claude" (the app the site opens outside of). */}
        {url ? t("This opens a site outside Claude.") : t("Don’t enter passwords or verification codes here.")}</p>
      {(linkError || error) && <p role="alert" className="sac-error">{linkError || error}</p>}
      <div ref={actions} className="epitaxy-approval-footer flex min-w-0 items-center justify-end gap-sm">
        {url ? <>
          <CdsButton type="button" variant="secondary" data-approval-action={model.deny.key} busy={pressed(model.deny.key)} busyLabel={t("Sending…")}
            disabled={off || (busy && !pressed(model.deny.key))} onClick={press(model.deny.key)}>{model.deny.label}</CdsButton>
          <ApprovalAllowArm armKey={clickArmKey}>
            {model.allows.map(action => <CdsButton key={action.key} type="button" variant="secondary" data-approval-action={action.key}
              busy={pressed(action.key)} busyLabel={t("Sending…")} disabled={off || (busy && !pressed(action.key))} onClick={press(action.key)}>{action.label}</CdsButton>)}
            {model.elicitation.openable ? <CdsButton type="button" variant="primary" data-approval-action="open-link" data-approval-primary=""
              disabled={off || busy} onClick={openLink}>{t("Open link")}</CdsButton> : null}
          </ApprovalAllowArm>
        </> : <>
          <CdsButton type="button" variant="secondary" data-approval-action={model.deny.key} disabled={off || busy} onClick={press(model.deny.key)}>{model.deny.label}</CdsButton>
          <ApprovalAllowArm armKey={clickArmKey}>
            <CdsButton type="submit" form={formId} variant="primary" data-approval-action="accept" data-approval-primary="" disabled={off || busy}>{t("Submit")}</CdsButton>
          </ApprovalAllowArm>
        </>}
      </div>
      {tail}
    </>);
  }
  // The tool card: cc32965c2 Sv `a(ao, { className: oa, children: [da, fa, pa] })` — the body (lo, gap-[24px]) holding
  // Z_ (`div.flex.flex-col.gap-[10px]` > [title row, `div.flex.flex-col.gap-[12px]` > blocks], or the title row alone),
  // then the decisions, under the read gate's live line and hint when it holds them (pa).
  const reasonParts = model.context.filter(part => part.key === "note" || part.key === "warning");
  const contextParts = model.context.filter(part => part.key !== "note" && part.key !== "warning");
  const separateReasonAndCommand = model.kind === "command" && model.detail?.kind === "command" && !!details && !model.detailFirst
    && (!!model.reason || reasonParts.length > 0);
  const reasonHasWarning = reasonParts.some(part => part.key === "warning");
  const renderContextPart = part => part.key === "env"
    ? <div key={part.key} data-context={part.key} className={`${DETAIL_VALUE} overflow-y-auto`} style={ENV_STYLE}>{part.text}</div>
    // Z_ ke: the too-large sentence is `p.text-body.text-secondary.select-text.break-words`.
    : <p key={part.key} data-context={part.key} className={part.key === "env-warning" || part.key === "warning" ? "text-body text-danger select-text break-words [unicode-bidi:plaintext]"
        : part.key === "too-large" ? "text-body text-secondary select-text break-words" : BODY_WHOLE}>{contextText(part)}</p>;
  const reasonBlock = model.reason ? <div key="reason" ref={reason} className={cdsClassNames(SCROLL_CLAMP, BODY_CLAMPED)}
    title={tipOn === "reason" ? descriptionTip : undefined} {...scrollRegionProps(t("Reason"), reasonOverflow)}>{Y(model.reason)}</div> : null;
  const blocks = [
    // Ge [V, Ie, …]: a builder's detailFirst detail (Ie) leads the body.
    model.detailFirst && details ? <React.Fragment key="details">{details}</React.Fragment> : null,
    // 3.6556.2 cc32965c2 Ge order: the served text (se) and the change block (Re) come before the reason (ze).
    model.servedText ? <ApprovalServedText key="served" servedText={model.servedText} /> : null,
    model.changeGroups?.length ? <React.Fragment key="change">{changeArea}</React.Fragment> : null,
    // j, ie: the description (or its sr-only sentence) between the change block and the reason.
    model.heading?.overrideDescription ? <ApprovalDescription key="description" heading={model.heading} /> : null,
    // Separate Reason and Command into distinct labelled sections on command cards so decision notes / double-check
    // warnings never visually blend into the command about to run.
    separateReasonAndCommand
      ? <div key="reason-section" className="sac-section sac-section-reason" data-approval-section="reason" data-warning={reasonHasWarning ? "" : undefined}>
          <div className="sac-section-label">{t("Reason")}</div>
          {reasonBlock}
          {reasonParts.map(renderContextPart)}
        </div>
      : reasonBlock,
    // request_access: the capabilities and apps asked for (official JEe: under the header, above the actions), after
    // Background mode's line, or that other windows will be hidden.
    model.access ? <ComputerUseAccessNote key="access-note" note={model.access.note ?? null} name={assistantName()} /> : null,
    model.access ? <ComputerUseAccessList key="access" rows={model.access.rows} /> : null,
    // An MCP request's own message (server text, shown as written), then the host's context lines (w_ prose; a
    // launch.json environment as a value block, its warning in the danger ink).
    model.message ? <p key="message" className={`${BODY_WHOLE} whitespace-pre-wrap`}>{Y(model.message)}</p> : null,
    ...(separateReasonAndCommand ? contextParts : model.context).map(renderContextPart),
    !footnoteAfterDetails && model.footnote?.length && looseFootnote ? <React.Fragment key="footnote">{looseFootnote}</React.Fragment> : null,
    // Z_ I (readable :11989-12010): a workflow's token warning box; its "tasks pane" link opens the Tasks pane where the
    // card has one to open (Te: plain text otherwise, as the original without side panes).
    model.tokenWarning ? <div key="token-warning" className="rounded-lg bg-alpha-1 px-lg py-2.5 text-body text-secondary select-text break-words">
      {richTitle(t("Dynamic workflows run many subagents in parallel and can use a lot of your usage limit. Stop them any time from the <link>tasks pane</link>."), {},
        { link: (chunks, key) => onOpenTasks ? <CdsTextLink key={key} onClick={onOpenTasks}>{chunks}</CdsTextLink> : <React.Fragment key={key}>{chunks}</React.Fragment> })}
    </div> : null,
    !model.detailFirst && details
      ? (separateReasonAndCommand
          ? <div key="command-section" className="sac-section sac-section-command" data-approval-section="command">
              <div className="sac-section-label">{t("Command")}</div>
              {details}
            </div>
          : <React.Fragment key="details">{details}</React.Fragment>)
      : null,
    isSudoCard && sudoExplain.open ? (() => {
      const risk = sudoExplain.data?.risk;
      const riskLabel = risk === "low" ? t("Low risk") : risk === "medium" ? t("Caution") : risk === "high" ? t("High risk") : null;
      return <div key="sudo-explain" className="sac-sudo-explain" data-sudo-explain-panel="" role="region" aria-label={t("Command explanation")}>
        <div className="sac-sudo-explain-head">
          <span className="sac-sudo-explain-title"><Icon name="Info" size={13} />{t("Command explanation")}</span>
          {!sudoExplain.loading && riskLabel && (
            <span className="sac-sudo-risk" data-risk={risk}><span className="sac-sudo-risk-dot" aria-hidden="true" />{riskLabel}</span>
          )}
        </div>
        {sudoExplain.loading ? (
          <div className="sac-sudo-explain-loading" role="status">
            <span className="sac-sudo-skeleton sac-sudo-skeleton-lg" />
            <span className="sac-sudo-skeleton sac-sudo-skeleton-sm" />
            <span className="sr-only">{t("Analyzing command…")}</span>
          </div>
        ) : sudoExplain.error ? (
          <div className="sac-sudo-explain-error" role="alert">
            <span>{sudoExplain.error}</span>
            <button type="button" className="sac-sudo-retry" onClick={() => void runSudoExplain(true)}>{t("Retry")}</button>
          </div>
        ) : sudoExplain.data ? (
          <>
            <p className="sac-sudo-explain-summary">{sudoExplain.data.summary}</p>
            {sudoExplain.data.effects.length > 0 && (
              <ul className="sac-sudo-explain-list">
                {sudoExplain.data.effects.map((effect, idx) => <li key={idx}>{effect}</li>)}
              </ul>
            )}
          </>
        ) : null}
      </div>;
    })() : null,
    footnoteAfterDetails && model.footnote?.length && looseFootnote ? <React.Fragment key="footnote">{looseFootnote}</React.Fragment> : null,
    elicitationMode === "toolSuggestion" && model.elicitation.openable ? <div key="link" className="flex flex-wrap gap-sm">
      <ActionButton action={{ key: "open-link", label: t("Open install page"), primary: false }} enabled={actionable && !busy} onAction={openLink} />
    </div> : null,
    linkError ? <p key="link-error" role="alert" className="sac-error">{linkError}</p> : null,
  ].filter(block => block !== null && block !== false && block !== undefined);
  const readHints = approvalReadHints();
  const readHintText = readGate.disabledReason || (model.readHintKind === "up" ? readHints.up : model.readHintKind === "title" ? readHints.title : readHints.request);
  const detailWarningNotice = model.detailWarning
    ? <div className="epitaxy-approval-notices flex min-h-0 shrink flex-col gap-sm overflow-y-auto [&>*]:shrink-0 -mt-3">
        <ApprovalNotice testId="approval-detail-warning">{Y(model.detailWarning)}</ApprovalNotice>
      </div>
    : null;
  return shell({ className: cdsClassNames("source-message", TOOL_CARD_SHELL, className) }, <>
    {!titleInBody && blocks.length > 0 ? titleRow : null}
    <div ref={body} className={cdsClassNames(TOOL_CARD_BODY, !titleInBody && blocks.length > 0 && "-mt-[18px]")} {...scrollRegionProps(t("Request details"), overflow)}>
      {blocks.length
        ? (titleInBody
            ? <div className="flex flex-col gap-[10px]">{titleRow}<div className="flex flex-col gap-[12px]">{blocks}</div></div>
            : <div className="flex flex-col gap-[12px]">{blocks}</div>)
        : titleRow}
    </div>
    {detailWarningNotice}
    {error && <p role="alert" className="sac-error">{error}</p>}
    {model.declineFeedback && feedbackOpen && <div className="sac-feedback">
      <label htmlFor={feedbackId} className="sr-only">{t("What should {name} do instead?", { name: assistantName() })}</label>
      <textarea ref={feedbackRef} id={feedbackId} rows={2} maxLength={4000} value={feedback} disabled={!actionable || busy}
        placeholder={t("Tell {name} what to do instead (optional)", { name: assistantName() })} onChange={event => setFeedback(event.target.value)} />
    </div>}
    {/* pa: with a read gate the actions sit in "flex flex-col gap-sm" under the sr-only aria-live replay (only while not
        held) and the aria-hidden hint line ("invisible" unless unread). */}
    {footer && readGate.gated
      ? <div className="flex flex-col gap-sm">
          {readGate.liveRegion && <p aria-live="polite" className="sr-only">{readGate.liveText}</p>}
          {readGate.hintShown && <p aria-hidden="true" data-testid="approval-read-hint"
            className={`text-footnote text-muted-as-secondary text-end text-balance${readGate.hintInvisible ? " invisible" : ""}`}>{readHintText}</p>}
          {footer}
        </div>
      : footer}
    {tail}
  </>);
}

export function SourceApprovalCard({ runtime, request, item, getVisibleThreadId,
  respond, onResolved = () => {}, onError = () => {}, ...presentation }) {
  const { ticket, view } = useApprovalDraft(runtime, request);
  // V3-W14-approvals (pane-09): c5da7eb42 KS Ce — a decision that fails to send is an error toast (`addError(n, …)`, n =
  // Sc(l, e) ?? "Failed to send response. You can try again." aMbb8XQr/h), the card staying as it was. W14-code r4
  // pane-09-toast: the card has no error line for it (KS draws none), so nothing falls back into the card.
  const toasts = useSourceToasts();
  if (!approvalCardModel(request, item).supported)
    return <SourceApprovalCardView {...presentation} request={request} item={item} enabled={false} />;
  if (!ticket || !view || view.phase !== "pending") return null;
  // extra.content: an elicitation form's answers (approval-draft-model responsePayload).
  const submit = async (action, extra) => {
    const result = await runtime.submit(ticket, action, respond, { getVisibleThreadId, ...(extra && { response: extra }) });
    if (result.status === "answered") onResolved({ request, ticket: result.ticket });
    else if (result.status === "error") { toasts?.add?.(result.message, { variant: "danger" }); onError({ request, ticket: result.ticket, message: result.message }); }
  };
  return <SourceApprovalCardView {...presentation} key={ticket.key} armKey={ticket.key}
    request={request} item={item} busy={view.busy} busyAction={view.busyAction} onAction={submit} />;
}

// R4g-btw BT4 (X7-16): the approval area's card slot, shared by the main session and the /btw side pane (2.42304.0
// c96d752d0 $j, which both jT and the session tile mount). $j:
//   `at = Vj() && k !== void 0` (Vj: GrowthBook __gb__1616707004; k: onFocusHandBack), then
//   qj({ card: !at || ot === null ? void 0 : `${st}:${J ?? U?.id}`,
//        takesFocus: st === "ask_user_question" || st !== null && X?.defaultToNo !== !0 && X?.askFlagsUnknown !== !0,
//        hasDraft: m, chordActsAnywhere: st === "plan" || st === "computer_use_app_list", row: wt ? F : null, toComposer: k })
//   and renders [Ct, Lt (the watch), ot === null ? null : div{ ref: at ? It : void 0, style: { display: "contents" } }].
// qj, its watch Kj, the landing Hj / Zw and the window guard Gj are the generated originals
// (scripts/extract-approval-landing.mjs; since U-ALL-FIX-1126 Q11 its 4.16336.0 output approval-landing-v4 — 3.6556.2
// c9ed5627b A / it / E / k with c6dc54e94 I are 4.16336.0 B / z / ae / N; the area that
// mounts A is cc32965c2: `wt=bo()&&ne!==void 0`, the same card / takesFocus / chordActsAnywhere).
// W14-code r4 gates-r4-05 (E81 / E95, D43 is UI): __gb__1616707004 (c9ed5627b `function et(){return p("__gb__1616707004")}`)
// is not in the desktop's Uon, so the 3P desktop runs A with `at` false — no landing on the next card, no hand-back to the
// composer, no Gj window guard (A gets `card: void 0`, so `f === null`: no watch, no slot ref). The host answers it from
// its GrowthBook table (src/host-growthbook.mjs; not listed = off). Rollback switch: list `__gb__1616707004: true` there.
// `landing` is that answer; tests of the on branch pass it explicitly.
// HS-11 / E23: 3.6556.2 k lets a deliberate Enter through on the landed card once the card marked a deliberate digit or
// arrow pick (c9ed5627b rt, generated as markCardPick). The AskUserQuestion card calls it as the original dt does,
// `!rt(e.nativeEvent, E)` before its own digit / arrow handler (source-question-card.jsx questionCardKeyDown,
// w10-trans-question-keys). The tool card's arrows move between its action buttons (approvalKeyIntent "navigate"), not
// an option pick, so this card calls nothing and keeps the landing's Enter guard.
export const APPROVAL_LANDING_FLAG = "__gb__1616707004";
export const APPROVAL_LANDING_ON = hostGrowthBookFlag(APPROVAL_LANDING_FLAG);
// $j's card variant `st` for the local requests: the question card is AskUserQuestion's, the bridge's plan review (and
// the local Plan handoff card, given as `extraCard`) the ExitPlanMode "plan" card, every other request the "tool" card.
export function approvalLandingVariant(request) {
  if (!request) return null;
  if (isPlanReviewRequest(request)) return "plan";
  // c96d752d0 $j `st = "computer_use_app_list"` for the access card: ⌘↵ acts from anywhere, as for a plan.
  if (computerUseAccessRequest(request.params, null)) return "computer_use_app_list";
  // The take-over card is the same elicitation shape (one "Allow for this session", ⌘↵ anywhere).
  if (computerUseTakeoverRequest(request.params)) return "computer_use_app_list";
  // The teach card too (official Ua: mt's ⌘↵ / ⌘. without focus in the card).
  if (computerUseTeachRequest(request.params)) return "computer_use_app_list";
  return request.method === "item/tool/requestUserInput" ? "ask_user_question" : "tool";
}
// The local approval protocol carries no CLI defaultToNo / askFlagsUnknown, so every local card takes focus.
export function approvalLandingOptions(variant, { defaultToNo = false, askFlagsUnknown = false } = {}) {
  return {
    takesFocus: variant === "ask_user_question" || variant !== null && defaultToNo !== true && askFlagsUnknown !== true,
    chordActsAnywhere: variant === "plan" || variant === "computer_use_app_list",
  };
}
// The official queue drops a decided request when its IPC answer resolves (c5da7eb42 Cy R: `n?.then(() => { lc(p.requestId)
// ... })`), so the next card mounts in the commit that unmounts the decided one and qj can land on it. The local runtime's
// equivalent moment is the answered (or expired) tombstone, which stays in the core's list until it removes the request:
// the slot leaves those out before picking the one card shown (visibleApprovals), instead of waiting for that removal.
const settledPhases = new Set(["answered", "expired"]);
const viewOf = (runtime, request) => runtime ? runtime.snapshot(runtime.ticketFor(request)) : null;
export function approvalSlotRequests(runtime, requests) {
  return visibleApprovals((requests ?? []).filter(request => !settledPhases.has(viewOf(runtime, request)?.phase)));
}
// A drawn card: an unanswerable request's disabled card, or a pending / invalid draft (useApprovalDraft).
export function approvalCardDrawn(runtime, request) {
  return !runtime || !approvalIdentity(request) || ["pending", "invalid"].includes(viewOf(runtime, request)?.phase);
}
const subscribeNothing = () => () => {};
const noDraft = () => false;
// W14-code r2 R2T-TA6: `renderQueued(requests)` draws the requests waiting behind a pending card (c96d752d0 tke `n && s.length
// > 0`: "Also waiting" and one collapsed tool row each; source-approval-queue.jsx), after the slot's card.
// W14-code r4 R4T-08i: a slot given `renderQueued` is the Code session's inline approval host, c96d752d0 tke
// (EpitaxyInlineApprovalHost, mounted by cc43287c9 Spe with `presentation: js ? "card" : "dock"`): one div around the
// approval area and the "Also waiting" block, `className: n ? "flex w-full flex-col gap-[var(--chat-turn-gap)]
// pt-[var(--chat-turn-gap)]" : "contents"` (n = cardPending), with `"data-skip-approval-enter": g || void 0` where
// `g = p && !m` and `p && !n && !m && h(!0)` (card presentation: the enter animation is skipped until the host has once
// been without a pending card). The reveal click guard is tke's `O = mpe(x)` spread on that div, `x = Ng(key, !0)`
// (c227f4d5e uD / ED, 4.16336.0 Jst / ect: src/generated/approval-landing-v4/reveal-guard.mjs): for 400ms after the key changes, pointer clicks
// inside the host are swallowed (inlineHostRevealKey gives the key).
export const INLINE_APPROVAL_HOST_PENDING = "flex w-full flex-col gap-[var(--chat-turn-gap)] pt-[var(--chat-turn-gap)]";
// tke's guard key: r === null ? (u === y ? null : u) : the template ${r}:${v}:${d}, with r = occupant (cc43287c9 y4: the cluster's
// head tool id while it is live), v = the queued ids (nke `e.id`, joined by ","), d = revealNonce. Spe passes neither
// dockedCard (u = null, so the null branch is null) nor revealNonce (d = 0). The local occupant is the drawn head
// request, else the plan card the slot is given.
export function inlineHostRevealKey({ head = null, extraCard = null, queued = [] } = {}) {
  const occupant = head ? head.id : extraCard !== null ? `plan:${extraCard}` : null;
  return occupant === null ? null : `${occupant}:${queued.map(request => request.id).join(",")}:${0}`;
}
export function SourceApprovalSlot({ runtime = null, requests = [], renderRequest, extraCard = null, hasDraft = noDraft,
  toComposer, row = null, renderQueued = null, landing = APPROVAL_LANDING_ON, children }) {
  useSyncExternalStore(runtime?.subscribe ?? subscribeNothing, () => runtime?.revision ?? 0, () => 0);
  const shown = approvalSlotRequests(runtime, requests);
  const head = shown.find(request => approvalCardDrawn(runtime, request));
  const variant = head ? approvalLandingVariant(head) : extraCard !== null ? "plan" : null;
  const card = head ? `${variant}:${head.bridgeApproval?.instanceId ?? head.id}` : extraCard !== null ? `plan:${extraCard}` : undefined;
  const on = landing === true && toComposer !== undefined;
  const { setSlot, watch } = useApprovalCardLanding({ card: on ? card : undefined, ...approvalLandingOptions(variant),
    hasDraft, row, toComposer });
  const inlineHost = typeof renderQueued === "function";
  // tke n (cc43287c9 y4 inline, no dialog occupant: clusterLive, a pending card the cluster draws).
  const cardPending = !!head || extraCard !== null;
  const [settled, setSettled] = useState(false);
  if (inlineHost && !cardPending && !settled) setSettled(true);
  const queued = head ? queuedApprovals((requests ?? []).filter(request => !settledPhases.has(viewOf(runtime, request)?.phase))) : [];
  const revealed = useRevealSettled(inlineHost ? inlineHostRevealKey({ head, extraCard, queued }) : null, true);
  const area = <>
    {watch}
    <div ref={on ? setSlot : undefined} style={{ display: "contents" }}>{renderRequest ? shown.map(renderRequest) : null}{children}</div>
  </>;
  if (!inlineHost) return area;
  return <div data-skip-approval-enter={!settled || undefined} {...revealClickGuard(revealed)}
    className={cardPending ? INLINE_APPROVAL_HOST_PENDING : "contents"}>
    {area}
    {head ? renderQueued(queued) : null}
  </div>;
}
