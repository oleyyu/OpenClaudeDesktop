import React from "react";
// W14-code r6 R6DC-02: the CDS Button, not the host replica; host-wiring code-b: the 4.16336.0 cds-core original
// (shared-frame-CJdE5Ria Xu → Id, semantic facade). SourceEmptyState is host markup, so the Retry action is host-rendered.
import { CdsButton } from "./cds-core.mjs";
import { Icon } from "./icons";
import "./source-transcript-states.css";
import { t } from "../electron/i18n/index.mjs";

// Transcript pane states of approval-entry-current.js (2.2553.1):
// _d :1141-1190 pending -> gd -> Zw skeleton, :4211-4217 xu load failure and
// :4224-4233 Cl "No messages yet". Class strings are the source strings; every
// utility they name is in the loaded original /assets/v1/c6a992d55-C0zTICcS.css.

// ion-dist shared-8-B5xbG2px.js O_: per-paragraph line widths of the k_ skeleton.
export const SKELETON_PARAGRAPHS = [["w-[96%]", "w-full", "w-[92%]", "w-[58%]"], ["w-full", "w-[94%]", "w-[41%]"], ["w-[97%]", "w-[90%]", "w-[66%]"]];
// shared-frame hc wave motion: --cds-skel-i cycles through floor(ic 2000 / oc 90) slots.
const WAVE_SLOTS = Math.floor(2000 / 90);
// k_ Xi = gc (shared-frame :3448-3480) inside a SkeletonGroup (Ns context true), so
// the group branch renders: no role, no ::after shimmer, class X(c,"h-[1em] max-w-full
// rounded bg-[var(--cds-skeleton-base)]",n). X is tailwind-merge (shared-frame :230 Pt
// with borderRadius theme key "card"), so the caller's h-/w-/max-w-/rounded-card win;
// the strings below are that merge's output. The breathe animation comes from the
// loaded design-system rule [data-cds=SkeletonGroup][data-motion=wave] [data-cds=Skeleton].
const BUBBLE_CLASS = "bg-[var(--cds-skeleton-base)] box-content h-[1lh] w-72 max-w-[85%] rounded-card py-md text-heading";
const lineClass = (width) => `max-w-full rounded bg-[var(--cds-skeleton-base)] h-[0.72em] ${width}`;
// hc's wave effect assigns --cds-skel-i in DOM order from 0 to every Skeleton that has
// none; this markup is static, so the same indices are written at render time.
const Bar = ({ className, index }) => <div data-cds="Skeleton" className={className} style={{ "--cds-skel-i": String(index % WAVE_SLOTS) }} />;

// 2.42304.0 shared-2-Cb74JByF Ob({hold, decorative, onShown, onHidden, fillColumn = false}) — the message skeleton
// (2.2553.1 shared-8 k_) inside Bu, which is shared-frame-BfjMqbuN tl = nd, the SkeletonGroup:
// - Ob's class: "text-prose flex flex-col overflow-hidden fade-out-bottom " + (fillColumn ? "min-h-0 grow basis-0
//   max-h-[calc(100vh-12.5rem)]" : "h-[calc(100vh-12.5rem)]"). overflow-hidden is new since 2.31226.0; fillColumn lets
//   the skeleton fill the rest of a flex column (capped at the old fixed height) instead of taking that height.
// - nd's decorative: role={i ? void 0 : "status"}, "aria-hidden": i ? !0 : void 0, and no sr-only
//   [data-skeleton-label] child; otherwise role=status with the "Loading" label. Either way the bars sit in
//   <div aria-hidden class="contents">.
// - An object hold ({none: reason}): nd renders data-hold="none", data-hold-reason and data-shown at once, the label
//   already filled. W14-code r5 gates-r5-05: the "delayed" hold (holdReason "delayed", 3.6556.2 shared-frame Kd `M`):
//   data-hold="delayed" with no reason, not shown, the label empty; the design system's cds-placeholder-reveal (its
//   delay --placeholder-reveal-delay 0.5s) shows it — onAnimationStart sets data-shown and writes the label, onAnimationEnd
//   (qd) marks it settled (--cds-skel-settled 1e5ms, data-settled). Not reproduced: --cds-skel-elapsed (the time since
//   the session opened, ~0 here: the skeleton mounts as it opens), the onShown / onHidden bookkeeping and nd's
//   cross-document phase sync (one document).
// The paragraph column's insets are Ob's logical ps-/pe- (pl-/pr- through 2.37337.1).
function revealDelayed(event) {
  if (event.animationName !== "cds-placeholder-reveal" || event.target !== event.currentTarget) return;
  event.currentTarget.setAttribute("data-shown", "");
  const label = event.currentTarget.querySelector("[data-skeleton-label]");
  if (label !== null && label.textContent === "") label.textContent = t("Loading");
}
function settleDelayed(event) {
  if (event.animationName !== "cds-placeholder-reveal" || event.target !== event.currentTarget) return;
  event.currentTarget.style.setProperty("--cds-skel-settled", "100000ms");
  event.currentTarget.setAttribute("data-settled", "");
}
export function SourceMessageSkeleton({ holdReason = "route", decorative = false, fillColumn = false }) {
  let index = 0;
  const delayed = holdReason === "delayed";
  return <div data-cds="SkeletonGroup" data-motion="wave" data-hold={delayed ? "delayed" : "none"} data-hold-reason={delayed ? undefined : holdReason}
    data-shown={delayed ? undefined : ""} role={decorative ? undefined : "status"} aria-hidden={decorative ? true : undefined}
    onAnimationStart={delayed ? revealDelayed : undefined} onAnimationEnd={delayed ? settleDelayed : undefined}
    className={`text-prose flex flex-col overflow-hidden fade-out-bottom ${fillColumn ? "min-h-0 grow basis-0 max-h-[calc(100vh-12.5rem)]" : "h-[calc(100vh-12.5rem)]"}`}>
    {decorative ? null : <span className="sr-only" data-skeleton-label="true">{delayed ? "" : t("Loading")}</span>}
    <div aria-hidden="true" className="contents">
      <div data-testid="chat-message-skeleton" className="contents">
        <div className="mt-[var(--msg-gap,1.5rem)] flex shrink-0 justify-end"><Bar className={BUBBLE_CLASS} index={index++} /></div>
        <div className="mt-xs mb-xs h-6 shrink-0" />
        <div className="flex shrink-0 flex-col gap-[0.75em] ps-[var(--msg-text-inset,0.5rem)] pe-[var(--msg-inset-end,0.5rem)]">
          {SKELETON_PARAGRAPHS.map((lines, paragraph) => <div key={paragraph} className="flex flex-col">
            {lines.map((width, line) => <div key={line} className="flex h-[1lh] items-center"><Bar className={lineClass(width)} index={index++} /></div>)}
          </div>)}
        </div>
        <div className="mt-xs h-6 shrink-0" />
      </div>
    </div>
  </div>;
}

// The Code transcript's pending skeleton: 2.42304.0 shared-20-B7UqYfsi gp({hasEarlier = false, hold, onShown})
// (2.2553.1 Zw, readable/shared-22-Cz3C_T8d.js:5356-5374) — an aria-hidden [data-transcript-skeleton] wrapper
// (dp) with paddingTop 48 + (hasEarlier ? 40 : 0) around Cs = Ob({hold, onShown}): not decorative, no fillColumn.
// gd (approval-entry-current.js:1126-1139) always passes an object hold: {none:"handoff"} when the
// __gb__2846116625 gate (cfc63964b b(), default false) is on, else {none:"route"}. 3.6556.2 holds "handoff" outright: the
// Code feed's skeleton `Att = {none: "handoff"}` (c96d752d0), Cowork's `UC = {none: "handoff"}` (shared-19), Chat's ty
// `hold: {none: "handoff"}` (shared-23) — W14-code r4 gates-r4-11: the gate is no longer served, the reason stays "handoff".
// W14-code r5 gates-r5-05: the Code session's skeleton is cf74bc599 fS's `tu({continuesShown})` (cacf551c6 m): "handoff"
// while the session continues what was shown (the window's first session, cached rows), else "delayed" (main.jsx). hasEarlier is false locally (no earlier-page indicator exists), so the top padding is 48. gp's inner
// column also carries the message-column class gs (shared-6 tp; 2.2553.1 f_ = shared-12 Km: mx-auto, 768px
// measure, 32px gutters); the local .source-transcript-content already applies that column padding around it.
// gp's mp context mount() for an object hold has no local counterpart.
export function SourceTranscriptSkeleton({ hasEarlier = false, holdReason = "handoff" }) {
  return <div data-transcript-skeleton="" aria-hidden="true" className="h-full overflow-hidden [scrollbar-gutter:stable_both-edges]" style={{ paddingTop: 48 + (hasEarlier ? 40 : 0) }}>
    <div className="w-full [--msg-gap:0px]">
      <SourceMessageSkeleton holdReason={holdReason} />
    </div>
  </div>;
}

// Official Claude Desktop 2026-12-14 ObjectChatDef pictogram (c98f18457-sunwUZwK.js, viewBox="0 0 500 500").
const OBJECT_CHAT_HIGHLIGHT = "M179.36 304.01c.14-.51 19.25-50.2 54.19-79.36s86.51-28.89 86.51-28.89-3.81 61.59-41.18 84.66S179.37 304 179.37 304z";
const OBJECT_CHAT_LINES = [
  "M46.8 257.4c4-7.6 7.4-13.8 10.2-19 1.4-2.6 2.6-5 3.8-7.2 .6-1.2 1.2-2.2 1.8-3.2 .4-.6 .2-.4 .4-.6l0-.2-.2-.2c-.4-1-.6-2-1-2.8-.8-2-1.4-3.8-2-5.6-1.2-3.6-2.6-7.4-3.8-11.4-1.4-4.8-2.8-9.4-4-14.2-1.4-5.4-2.8-11.6-4-19.4-.4-2.8-.6-5.8-1-8.4 0-1.4 0-2.8-.2-4 0-1.4 0-2.6 0-3.8 0-4.8 .4-9 1-12.8 .4-3.8 1.2-7.2 1.8-10.4 .8-3.2 1.6-6.2 2.6-9.2 2-5.8 4.2-11.4 7.8-18.2 3.6-6.8 8.4-14.8 16.6-23.8 8.2-9.2 15.4-14.8 21.4-19.4 6.2-4.4 11.4-7.6 16.8-10.4 1.2-.8 2.6-1.4 4-2.2 1.4-.6 2.8-1.4 4.2-2 3-1.4 6.2-2.8 9.6-4.2 1.8-.6 3.6-1.4 5.6-2 1-.4 2-.8 3.2-1.2 .4-.2 1-.4 1.6-.6 .4-.2 1-.2 1.6-.4 2.4-.6 4.8-1.4 7.4-2 1.2-.4 2.6-.6 4-1 1.4-.2 3-.4 4.4-.8 12.2-2 21.6-1.8 29.4-1.2 1.8 .4 3.6 .6 5.4 .8 .8 0 1.8 .2 2.6 .4 .8 0 1.6 .2 2.4 .4 1.6 .2 3.2 .6 4.8 .8 1.4 .4 3 .8 4.4 1.2 6 1.6 11.8 3.6 18.8 6.2 1.6 .8 3.6 1.4 5.4 2.4 2 .8 4 1.6 6 2.4 2.2 1 4.4 2 6.8 3 2.4 1 4.8 2 7.8 3.4 5.6 2.8 10.2 6 14.2 8.8 3.8 2.8 7 5.8 9.8 8.4 5.6 5.2 9.6 10 13.2 14.8 3.8 4.8 7.2 10 11 16.4 .8 1.8 2 3.4 2.8 5.4 .6 .8 1 1.8 1.6 2.8 .4 1 1 2 1.6 3 1 2.2 2 4.6 3 7 1 2.4 2.2 5 3.2 7.8 1.2 2.8 2 5.6 2.8 8.2 .8 2.4 1.6 4.8 2 7.2 .6 2.2 1.2 4.4 1.6 6.4 .4 2.2 1 4 1.2 6 .4 1.8 .8 3.6 1 5.2 .2 1.8 .4 3.4 .6 5 .2 1.6 .4 3.2 .6 4.6 0 .8 0 1.6 .2 2.4l.2 2.2c0 1.6 .2 3 .2 4.6l.2 4.6c0 1.6 0 3.2 0 5-.2 1.8-.2 3.6-.2 5.4-.4 7.6-1.2 16.8-4.4 28.6-1.6 6-3.4 11-5.2 15.4-.6 1.2-1 2.2-1.4 3.2-.6 1-1 2-1.4 3-.4 .4-.6 1-.8 1.4-.2 .4-.4 1-.8 1.4-.4 .8-1 1.8-1.4 2.6-3.8 6.6-7.6 11.6-11.6 16.4-4 4.6-8.6 9-14.6 13.6-6.2 4.8-14 10-25.4 14.6-5.6 2.4-10.8 4-15.4 5.2-4.6 1.2-8.8 2-12.6 2.4-2 .4-3.8 .6-5.4 .8-1.8 0-3.6 .2-5.2 .2-3 .2-6 .4-9 .4-2.8 .2-5.8 .2-9 .4-3 .2-6.4 .2-10.2 .4-7.2 .2-16.2 .4-28 .8-23.6 .2-35.4 .2-47.2 0-6 0-11.8-.2-19.2-.6-7.4-.4-16.2-.8-28.2-1.8-8.6-1-15.4-2-20.8-3-2.6-.4-5-1-6.8-1.4-.2-.2-.6-.2-.8-.2l-.4-.2c-.2 0-.4 0-.6-.2-.8-.2-1.4-.6-2-1-1.2-.6-2-1.4-2.8-2.6-1.2-2-1.4-3.8-1.2-5 0-1.4 .6-2.4 1-3 .6-.4 1-.8 1.4-.8 .4 0 .8 0 1 .2 .8 .4 1.2 1 1.6 1.8 .4 .6 .8 1.6 1.8 2.4 .2 0 .6 .2 .8 .2 .2 0 .4 0 .4 0l.2 0 .2 0 .8 .2c1.8 0 4.2 .2 6.8 .6 5.2 .4 11.8 1.2 20.4 2 11.6 1.2 20.4 1.6 27.6 1.8 7.4 .2 13.2 .4 19 .4 11.6 0 23.4 0 46.8-.4 11.6-.2 20.4-.4 27.8-.6 3.6 0 6.8-.2 10-.2 3 0 6-.2 9-.2 2.8-.2 5.8-.2 8.8-.4 1.6 0 3.2 0 4.8-.2 1.6-.2 3.2-.2 5-.4 3.4-.6 7.2-1.2 11.6-2.2 4.2-1.2 9-2.6 14.2-4.6 5.2-2.2 9.6-4.4 13.2-6.8 3.8-2.2 7-4.4 9.8-6.4 5.6-4.4 9.6-8.2 13.4-12.4 3.6-4.2 7-8.6 10.6-14.8 1.8-3 3.6-6.4 5.4-10.4 1.8-4 3.4-8.8 4.8-14.2 3-10.8 3.6-19.4 4-26.6 .2-7 0-12.8-.6-18.4-.2-3-.6-5.8-.8-8.8-.6-3-1-6-1.8-9.6-.2-1.8-.6-3.6-1-5.4-.4-2-1-4-1.6-6.2-.2-.4-.2-1-.4-1.6-.2-.6-.4-1-.4-1.6-.4-1.2-.8-2.4-1.2-3.6-.8-2.2-1.4-4.8-2.6-7.4-.8-2.8-2-5.2-2.8-7.4-.6-1.2-1-2.4-1.6-3.4-.4-1-.8-2.2-1.4-3-.4-1-1-2-1.4-3-.4-1-1-1.8-1.4-2.6-1-1.8-1.8-3.4-2.8-5-3.6-6-6.8-10.8-10.2-15.2-3.4-4.4-7-8.8-12.2-13.6-2.6-2.6-5.4-5-9-7.6-3.4-2.8-7.4-5.4-12.4-7.8-.6-.4-1.2-.6-1.8-.8-.4-.2-.6-.4-1-.4l-.8-.6c-1.4-.4-2.6-1-3.8-1.6-2.4-1-4.6-2-6.6-2.8-4.2-2-8-3.4-11.2-4.8-1.8-.8-3.4-1.4-4.8-1.8-1.6-.6-3-1.2-4.4-1.6-3-1-5.6-2-8.4-2.6-1.4-.4-2.8-.8-4.2-1.2-1.4-.2-2.8-.6-4.2-.8-3-.8-6-1-9.6-1.4-7-.6-15.4-1-26.6 .8-11.2 1.8-19.2 4.8-25.8 7.2-3.4 1.4-6.2 2.8-9 4-1.4 .4-2.8 1.2-4.2 1.8-1.2 .6-2.6 1.2-3.8 2-1.2 .6-2.4 1.4-3.8 2-1.2 .8-2.4 1.4-3.8 2.2-2.6 1.6-5.2 3.4-8 5.4-5.8 4-12.6 9.4-20.2 17.8-7.6 8.4-12 15.6-15.2 21.8-3.2 6.4-5 11.6-6.6 17-.8 2.6-1.6 5.4-2.2 8.2-.6 3-1.2 6-1.6 9.6-.4 3.4-.8 7.2-.8 11.6 0 1 0 2.2 .2 3.2 0 1.2 0 2.4 0 3.6 .4 2.4 .6 5 1 7.8 1 6.8 2.4 12.6 3.6 17.6 1.4 5 2.6 9.4 4 13.4 1.2 4 2.6 7.6 3.8 11.4 .8 1.8 1.4 3.6 2.2 5.4 .4 1 .8 1.8 1.2 2.8 .2 .8 .6 1.6 1 2.4 .4 1 .8 2 1.2 3-3.6 6.8-9.2 17.4-18.4 35-16.2 30.6-18 27.4-20.4 26-2.6-1.4-6.2-.8 10-31.6z",
  "M217.2 423.2c8.4 7.2 15.4 11.8 21.4 15 1.6 .6 3 1.4 4.4 2.2 1.4 .6 2.8 1.2 4.2 1.6 .6 .4 1.4 .6 2 .8 .6 .4 1.4 .6 2 .8 1.4 .4 2.6 1 4 1.4 1.2 .2 2.6 .6 4 1 .6 .2 1.4 .4 2 .6 .8 .2 1.4 .2 2.2 .4 1.4 .2 2.8 .6 4.4 1 1.6 .2 3.2 .4 5 .6 7 1 15.4 1.4 27 1.4 11.6 0 20.4-.2 27.6-.2 7.2-.2 13-.2 18.8-.4 11.6-.2 23.4-.4 46.6-1.2 18.8-.6 30-1.2 40-1.8 4.8-.2 9.6-.4 14.6-.8 1.2 0 2.6 0 3.8-.2l.6 0 .2 0 .2 0c0 0 0 0 0 0 .2-.2 .4-.6 .2-.6-1.4-2-3-4.4-5-7.2-1.8-2.8-4.2-6.2-6.6-9.8-6.6-9.6-11.4-16.8-15.4-22.6-4.8-7-8.4-12.4-12.2-17.8l2.2-6.8c.4-1.6 .8-3 1.2-4.4 1-3 1.8-6.2 2.8-9.6 2.2-7 4.6-15.4 7.6-26.8 .8-2.8 1.4-5.4 2-7.8 .4-1.4 .8-2.6 1-3.6 .2-.6 .4-1.2 .4-1.8 .2-.4 .4-1 .4-1.4 1-4.2 1.4-7.8 1.6-11.2 .6-6.8 .4-12.4-.2-17.8-.6-5.6-1.6-11-3.8-17.6-2.2-6.6-5.4-14.4-11.6-23.6-3.4-4.4-6.4-8.2-9.4-11.4-1.6-1.6-3-3-4.4-4.2-1.4-1.4-2.8-2.6-4.2-3.6-5.4-4.6-10-7.8-14.8-10.6-2.4-1.4-5-2.6-7.6-4.2-1.2-.6-2.6-1.2-4-2-1.6-.6-3-1.4-4.6-2-1.8-.8-3.4-1.4-5.2-2.2-1.8-.6-3.8-1.4-5.8-2.2-4.2-1.4-9-3-14.4-4.4-11-3-19.4-4.2-26.4-4.8-3.6-.4-6.6-.4-9.6-.6-1.6 0-3 0-4.4 0-.6 0-1.4 0-2 0-.8 .2-1.4 .2-2.2 .2-5.6 .4-11 1-17.8 2.6-3.4 .8-7 2-11 3.4-4 1.6-8.4 3.6-13.4 6.2-9.6 5.6-16 11-21.4 15.6-5.2 4.8-9.2 8.8-13 13-4 4.2-7.6 8.6-12.4 14.2-1.2 1.4-2.4 2.8-3.6 4.4-.4 .4-.8 .8-1 1.2-.4 .4-.6 .8-1 1.2-.6 .8-1.2 1.4-1.8 2.4-2.6 3.4-5.2 7.6-7.8 12.6-5 10-7.6 18-9.6 24.8-1.8 6.8-2.8 12.4-3.6 18-.8 5.6-1.4 11.2-1.4 18.2-.2 3.6-.2 7.4 .2 11.8 .2 4.4 .8 9.2 1.8 14.8 1.6 8 3.6 14 5.4 18.8 .8 2.2 1.6 4.2 2.4 5.8 .4 1 .6 1.8 1 2.4 .2 .8 .6 1.4 .8 2 .6 1.2 .8 2.2 1.2 3 .2 .8 .4 1.6 .4 2.2 0 1-.2 1.8-.8 2.2-.6 .4-1.4 .6-2.4 .2-.4-.2-1.2-.6-1.8-1.2-.8-.6-1.6-1.4-2.6-2.6-.4-.4-1-1-1.6-1.8-.4-.6-1-1.4-1.6-2.4-1.2-1.6-2.2-3.8-3.6-6.2-2.4-5-4.8-11.8-6.6-20.6-1-5.2-1.6-10.6-2-16-.4-4.6-.4-8.8-.4-12.6 .2-7.4 .8-13.4 1.6-19.4 .8-6 1.8-12 3.6-19.2 2-7.2 4.8-16 10.2-27 2.8-5.4 5.6-10 8.6-13.8 .6-1 1.4-2 2.2-2.8 .4-.4 .6-1 1-1.4l1-1.2c1.4-1.4 2.6-3 3.8-4.4 4.6-5.4 8.6-10 12.6-14.2 4.2-4.4 8.4-8.6 14-13.6 5.6-4.8 12.6-10.8 23.2-16.8 5.4-3 10.2-5.2 14.6-6.8 4.6-1.6 8.6-2.8 12.2-3.8 7.4-1.8 13.6-2.4 19.6-2.8 .8 0 1.4 0 2.2-.2 .8 0 1.6 0 2.4 0 1.4 0 3 0 4.6 0 3.2 .2 6.6 .2 10.4 .6 7.4 .8 16.4 2.2 27.8 5.2 11.6 3 20 6 26.8 9 1.8 .6 3.4 1.4 5 2.2 1.6 .8 3 1.4 4.4 2 3 1.6 5.6 2.8 8.2 4.4 1.4 .8 2.6 1.6 4 2.4 1.2 .8 2.6 1.6 4 2.4 1.4 1 2.6 2 4 3 1.4 1 3 2 4.4 3.2 1.4 1.4 3 2.6 4.6 4 1.4 1.4 3.2 3 4.8 4.8 .8 .8 1.6 1.6 2.6 2.6 .8 1 1.6 2 2.6 3 .4 .6 .8 1 1.2 1.6 .4 .6 1 1.2 1.4 1.6 .8 1.2 1.8 2.4 2.6 3.6 7 10.2 10.6 18.8 13.2 26 2.4 7.4 3.6 13.4 4.2 19.6 .8 6 1.2 12.2 .6 19.8-.2 3.8-.8 8-1.8 12.8-.2 1.2-.4 2.4-.8 3.6l-1 3.6c-.6 2.6-1.4 5.2-2 8-3.2 11.6-5.6 20-7.8 27.2-1 3.4-2 6.6-2.8 9.6-.8 2.4-1.4 4.6-2.2 6.8 6 8.8 12.2 18 24.4 36 6.2 9 10.8 16 12.2 18 1.8 2.4 2.2 5.4 1.4 8.2-.6 2.8-2.4 4.8-4.6 6.2-1.2 .6-2.4 1-3.6 1.2-.6 0-1.4 0-2 0-.4 0-.6 0-1 0-1.4 .2-2.8 .2-4 .2-5.2 .2-10 .4-15 .6-10 .4-21 .8-39 1.4-23.4 .8-35 1.4-46.6 1.8-6 .4-11.8 .6-19 .8-7.4 .2-16.2 .4-27.8 .4-11.8 0-20.8-.4-28.4-1.2-1.8-.4-3.6-.6-5.4-.8-1.6-.2-3.4-.6-5-.8-.8-.2-1.4-.4-2.2-.6-.8 0-1.6-.2-2.4-.4-1.4-.4-3-.8-4.4-1.2-1.6-.4-3-1-4.4-1.4-.8-.2-1.6-.4-2.4-.6-.8-.4-1.4-.6-2.2-1-1.6-.6-3.2-1.2-4.8-1.8-1.6-.8-3.2-1.6-5-2.4-6.8-3.6-14.8-8.6-23.8-16.6-3.4-3-6.2-5.6-8.4-8.2-1-1.2-2-2.2-3.2-3.4-.8-1.2-1.6-2.2-2.4-3-3-3.8-4.4-6.6-5.2-8.4-1.6-3.6-.2-4 1-5 1.2-1 2-2.2 5.2 0 1.6 1 3.8 3 7 6.2 .8 .8 1.6 1.6 2.6 2.6 1 1 2 2 3.2 3 2.2 2.4 4.8 4.8 7.8 7.6z",
];

function ObjectChatPictogram() {
  return (
    <svg className="source-empty-pictogram" viewBox="0 0 500 500" aria-hidden="true">
      <g fill="var(--cds-pictogram-highlight-default, rgba(0, 0, 0, 0.08))">
        <path d={OBJECT_CHAT_HIGHLIGHT} />
      </g>
      <g fill="currentColor">
        {OBJECT_CHAT_LINES.map((d, index) => <path key={index} d={d} />)}
      </g>
    </svg>
  );
}

// EmptyState u (ion-dist cc0a875c8-B6xI6vLN.js) + 2026-12-14 G3 (shared-frame-DMIcc5vz.js).
export function SourceEmptyState({ icon, title, body, actions, role, textRole, className, ...rest }) {
  const rootClassName = className
    ? `flex h-full flex-col items-center justify-center gap-md px-lg py-lg text-center source-empty-state ${className}`
    : "flex h-full flex-col items-center justify-center gap-md px-lg py-lg text-center source-empty-state";
  return <div role={role} className={rootClassName} {...rest}>
    {typeof icon === "string" ? <Icon name={icon} size={24} className="!size-7 text-muted" aria-hidden="true" /> : icon ?? null}
    <div role={textRole} className="flex flex-col items-center gap-1">
      <p className="max-w-[36ch] break-words text-body font-medium text-primary">{title}</p>
      {body && <p className="max-w-[36ch] break-words text-footnote text-muted">{body}</p>}
    </div>
    {actions && <div className="flex flex-wrap items-center justify-center gap-1">{actions}</div>}
  </div>;
}

// xu = V (ion-dist c4ea84cb3-BrWqBPlP.js) default branch: role=alert EmptyState,
// "Couldn’t load this session", B's default body (Codex reports no load-failure
// kind, so the kind-specific bodies never apply) and a primary CDS Button "Retry".
export const LOAD_FAILURE_TITLE = t("Couldn’t load this session");
export const LOAD_FAILURE_BODY = t("Something went wrong while loading earlier messages.");
export function SourceTranscriptLoadFailure({ onRetry }) {
  return <SourceEmptyState role="alert" title={LOAD_FAILURE_TITLE} body={LOAD_FAILURE_BODY}
    actions={<CdsButton variant="primary" onClick={onRetry}>{t("Retry")}</CdsButton>} />;
}

// Claude Desktop 2026-12-14: EmptyState with ObjectChat pictogram, "No messages yet", and "Undo clear" action after /clear.
export const EMPTY_TRANSCRIPT_TITLE = t("No messages yet");
export function SourceTranscriptEmpty({ onUndoClear, undoingClear = false } = {}) {
  return (
    <SourceEmptyState
      icon={<ObjectChatPictogram />}
      title={EMPTY_TRANSCRIPT_TITLE}
      actions={onUndoClear ? (
        <CdsButton
          size="sm"
          variant="secondary"
          busy={undoingClear}
          busyLabel={t("Undoing clear")}
          onClick={onUndoClear}
        >
          {t("Undo clear")}
        </CdsButton>
      ) : undefined}
    />
  );
}
