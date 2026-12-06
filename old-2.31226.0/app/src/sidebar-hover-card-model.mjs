// The Code sidebar's session hover card (ported from 0.3 W14-code fr4-07, 3.6556.2 shared-22 pC → shared-20 QO with the
// ca0409d7c awaiting body; port-v02-shell, then port-v01-shell). Pure node model; src/source-sidebar-hover-card.jsx draws the card in 0.1's
// own Action Center card style (source-action-center.css hac-card).
//
// pC: a row has a card only while its session waits on the user — `Q = !ce.isArchived && t.pendingPermissions > 0`,
// disabled while the row is dragged or a menu is open (`he = L || !Q`). The card shows what the session waits on (the
// oldest pending request) and, for a plain tool approval, ca0409d7c G's inline Deny / Allow once (no Always allow, no
// "for this session"): hoverApprovalModel. Anything else (a question, a plan, a computer-use grant, an elicitation form)
// keeps the preview with "Open the session to respond".
import { approvalCardModel, ELICITATION } from "./approval-card-model.mjs";
import { ownerThreadId } from "./state.js";

const QUESTION = "item/tool/requestUserInput";

/** The session's pending requests (its own and its sub-agents' threads), oldest first as they queue. */
export function sessionPendingRequests(state, sessionId) {
  if (!sessionId) return [];
  return (state?.approvals || []).filter((request) => request?.params?.threadId && ownerThreadId(state, request.params.threadId) === sessionId);
}

/** pC Q / he: { awaiting, disabled }. */
export function sidebarHoverCardState({ requests = [], archived = false, suspended = false } = {}) {
  const awaiting = !archived && Array.isArray(requests) && requests.length > 0;
  return { awaiting, disabled: suspended === true || !awaiting };
}

/**
 * The card's inline decisions for one request: { deny: {key, label}, allow: {key, label} } for a plain tool approval
 * whose card offers Allow once, else null (the preview only).
 */
export function hoverApprovalDecisions(request) {
  if (!request || typeof request !== "object" || request.method === QUESTION || request.method === ELICITATION) return null;
  let model;
  try { model = approvalCardModel(request, null); } catch { return null; }
  if (!model?.supported || model.ownHeading || model.access || model.takeover || model.teach) return null;
  if (typeof model.mode === "string" && model.mode.startsWith("computerUse")) return null;
  const allow = (Array.isArray(model.allows) ? model.allows : []).find((entry) => entry?.key === "accept" && !entry.persistent);
  if (!allow || !model.deny?.key) return null;
  return { deny: { key: model.deny.key, label: model.deny.label }, allow: { key: allow.key, label: allow.label } };
}
