// The Code sidebar's session hover card (ported from 0.3 W14-code fr4-07: 3.6556.2 shared-22 pC → shared-20 QO and the
// ca0409d7c awaiting body; port-v02-shell, then port-v01-shell). 0.3 renders the sliced 3.6556.2 card; 0.1 draws it with its own Action Center
// card (source-action-center.css hac-*: 440px PreviewCard to the right of the row, the title, then the body), so it reads
// like the Home page's "Needs input" card it already has.
//
//   useSidebarHoverCard({ paused })   one controller per sidebar: rowProps(sessionId, enabled) for each row's host,
//                                     opening 400 ms after the pointer rests on an awaiting row (or at once on keyboard
//                                     focus) and closing 200 ms after it leaves both row and card; paused (a menu open,
//                                     a drag) closes it.
//   <SidebarSessionHoverCard>         the card: what the session waits on (action-center-preview-model awaitingPreview)
//                                     and, for a plain tool approval, the inline Deny / Allow once (hoverApprovalDecisions)
//                                     answered through the window's approval runtime; "Open session" otherwise.
import React, { useEffect, useRef, useState } from "react";
import { SourcePopover } from "./source-popover.jsx";
import { SourceSettingsButton } from "./source-settings-button.jsx";
import { useSourceToasts } from "./source-toast.jsx";
import { useApprovalDraft } from "./use-approval-draft.js";
import { AWAITING_OPEN_DELAY_MS, CLOSE_DELAY_MS, awaitingPreview } from "./action-center-preview-model.mjs";
import { hoverApprovalDecisions } from "./sidebar-hover-card-model.mjs";
import { t } from "../electron/i18n/index.mjs";
import "./source-action-center.css";
import "./source-sidebar-hover-card.css";

export function useSidebarHoverCard({ paused = false } = {}) {
  const [open, setOpen] = useState(null); // { id, anchor }
  const timers = useRef({ open: 0, close: 0 });
  const clear = () => { clearTimeout(timers.current.open); clearTimeout(timers.current.close); };
  useEffect(() => clear, []);
  useEffect(() => { if (paused) { clear(); setOpen(null); } }, [paused]);
  const openSoon = (id, node, delay) => {
    if (paused) return;
    clear();
    timers.current.open = setTimeout(() => setOpen({ id, anchor: node }), delay);
  };
  const closeSoon = () => {
    clear();
    timers.current.close = setTimeout(() => setOpen(null), CLOSE_DELAY_MS);
  };
  const keep = () => clearTimeout(timers.current.close);
  return {
    openId: paused ? null : open?.id ?? null,
    anchor: paused ? null : open?.anchor ?? null,
    close: () => { clear(); setOpen(null); },
    rowProps: (id, enabled) => !enabled || paused ? {} : {
      onPointerEnter: (event) => { if (event.pointerType !== "touch") openSoon(id, event.currentTarget, AWAITING_OPEN_DELAY_MS); },
      onPointerLeave: closeSoon,
      onFocus: (event) => { if (event.target.matches?.(":focus-visible")) openSoon(id, event.currentTarget, 0); },
      onBlur: (event) => { if (!event.currentTarget.contains(event.relatedTarget)) closeSoon(); },
    },
    cardProps: { onPointerEnter: keep, onPointerLeave: closeSoon },
  };
}

const NO_RUNTIME = Object.freeze({ subscribe: () => () => {}, revision: 0, ticketFor: () => null, snapshot: () => null });

/** ca0409d7c G: Deny / Allow once for the oldest request, through its approval ticket. */
function HoverDecisions({ request, decisions, runtime, respond, onDone }) {
  const live = runtime ?? NO_RUNTIME;
  const { ticket, view } = useApprovalDraft(live, request);
  const toasts = useSourceToasts();
  if (!ticket || !view || view.phase !== "pending" || typeof respond !== "function") return null;
  const decide = async (key) => {
    const result = await live.submit(ticket, key, (payload) => respond(request, payload), { getVisibleThreadId: () => ticket.threadId });
    if (result?.status === "error") toasts?.add?.(t("Response couldn’t be sent. You can try again."), { variant: "danger" });
    else if (result?.status === "answered") onDone?.();
  };
  return <div className="shc-actions" data-hover-decisions="">
    <SourceSettingsButton size="sm" variant="secondary" disabled={view.busy} busy={view.busy && view.busyAction === decisions.deny.key}
      onClick={() => void decide(decisions.deny.key)}>{decisions.deny.label}</SourceSettingsButton>
    <SourceSettingsButton size="sm" variant="primary" disabled={view.busy} busy={view.busy && view.busyAction === decisions.allow.key}
      onClick={() => void decide(decisions.allow.key)}>{decisions.allow.label}</SourceSettingsButton>
  </div>;
}

export function SidebarSessionHoverCard({ hover, title, requests = [], runtime, respond, onOpenSession }) {
  if (!hover?.anchor) return null;
  const preview = awaitingPreview(requests);
  const first = requests[0] ?? null;
  const decisions = first ? hoverApprovalDecisions(first) : null;
  return <SourcePopover anchor={hover.anchor} side="right" align="center" padding="none" initialFocus={false} dataCds="PreviewCard"
    className="hac-hover-card shc-hover-card" onClose={hover.close}>
    <div {...hover.cardProps} className="hac-card" data-session-hover-card="awaiting" data-sidebar-hover-card="">
      <span className="hac-card-title">{title}</span>
      {preview.kind === "approval" ? <div className="hac-card-body">
          <span className="hac-card-eyebrow">{preview.title}</span>
          {preview.detail ? <code className="hac-card-detail">{preview.detail}</code> : null}
          {preview.more > 0 && <span className="hac-card-note">{t("{count} more waiting", { count: preview.more })}</span>}
        </div>
        : preview.kind === "question" ? <div className="hac-card-body">
          <span className="hac-card-eyebrow">{preview.eyebrow}</span>
          <span className="hac-card-text">{preview.text}</span>
        </div>
        : <div className="hac-card-body hac-card-waiting">
          <span className="hac-card-status">{t("Awaiting input")}</span>
        </div>}
      {decisions && preview.kind === "approval"
        ? <HoverDecisions key={String(first.id)} request={first} decisions={decisions} runtime={runtime} respond={respond} onDone={hover.close} />
        : <div className="shc-actions">
          <span className="hac-card-note shc-note">{t("Open the session to respond")}</span>
          {onOpenSession && <SourceSettingsButton size="sm" variant="secondary" onClick={() => { hover.close(); onOpenSession(); }}>{t("Open session")}</SourceSettingsButton>}
        </div>}
    </div>
  </SourcePopover>;
}
