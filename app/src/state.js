import { connectionInterrupted, connectionInterruptedAt } from "./item-observation.mjs";
import { agentStatus, observeAgentEvent } from "./agent-model.mjs";
import { beginTurnStats, updateTurnUsage } from './transcript-runtime-stats.mjs';
import { emptyApprovalTransport, reduceApprovalTransport } from "./approval-state.js";
import { normalizeTurnError } from "./turn-error-model.mjs";
import { planMarkFromUpdate } from "./turn-box-plan-model.mjs";
export const emptyState = {
  ...emptyApprovalTransport,
  items: {},
  active: {},
  activeVersions: {},
  plans: {},
  // threadId -> the latest proposed plan document: the text of the newest
  // ThreadItem {type:'plan', text} (item/completed or history), shown by the
  // Plan pane (panes-tile-current.js kp/Dp). The DeepSeek bridge projects
  // exit_plan_mode as this item (codex-app-server projection.js).
  planDocs: {},
  diffs: {},
  approvals: [],
  usage: {},
  turnStats: {},
  // TurnErrors Codex reported without a turn identity; the transcript-tail card.
  errors: {},
  // threadId -> turnId -> TurnError {message, codexErrorInfo, additionalDetails}
  // from turn/completed status failed, error willRetry:false and history.
  // Kept per turn: a later turn/started never clears an earlier failure.
  turnErrors: {},
  // threadId -> turnId -> true when a turn ended by interruption or disconnect
  // even if no streaming/inProgress item carried status "interrupted".
  interruptedTurns: {},
  // threadId -> {turnId, message, codexErrorInfo} while Codex retries
  // (ErrorNotification willRetry:true); local observation only.
  retrying: {},
  safetyBuffering: {},
  operations: {},
  background: {},backgroundReads: {},backgroundStarts: {},taskTurnFacts: {},
  // threadId -> turnId -> {startedAt, completedAt}: Codex Turn Unix seconds or
  // null (ts/v2/Turn.ts) from turn/started, turn/completed and history. Drives
  // the OY message-row timestamps; unlike taskTurnFacts it keeps every turn.
  turnTimes: {},
  // Local observations of item lifecycle; never serialized into Codex requests.
  itemPhases: {},
  // 0.155.1 connection-wide notices: deprecationNotice {summary, details} and
  // warning without a threadId (ServerNotification.ts:90).
  notices: [],
  // warning {threadId, message} scoped to one thread.
  warnings: {},
  // threadId -> [{kind, summary, details, values}]: other thread-scoped notices Codex sends (guardianWarning,
  // autoApprovalReview/strictReviewRequired, model/verification, model/rerouted, a denied network auto-review).
  threadNotices: {},
  // threadId -> {reviewId -> {targetItemId, status, riskLevel, rationale, action, startedAtMs, completedAtMs}}:
  // item/autoApprovalReview/started|completed (Codex 'Approve for me', approvalsReviewer auto_review).
  autoReviews: {},
  // threadId -> ThreadGoal {objective, status, tokenBudget, tokensUsed, timeUsedSeconds, …} (thread/goal/updated;
  // removed by thread/goal/cleared). Bridges may add codeDesktop {rounds, maxRounds}.
  goals: {},
  // threadId -> name from thread/name/updated (an agent-generated title); main.jsx applies it to the session row.
  threadNames: {},
  // threadId -> {runId -> HookRunSummary}: hook/started|completed.
  hookRuns: {},
  // thread/started {thread}: identity of every thread this connection was
  // attached to, including AgentControl-spawned sub-agents.
  threads: {},
  // childThreadId -> parentThreadId (Thread.parentThreadId).
  threadParents: {},
  // parentThreadId -> [childThreadId]; a sub-agent thread is never a session.
  childThreads: {},
  // thread/status/changed {threadId, status} (ThreadStatus).
  threadStatus: {},
  agentLifecycle: {},
};
// A repeated notice carries no new information and the official surface is a
// single non-modal line, so identical entries collapse; the cap only stops an
// unbounded server from growing the array without bound.
const NOTICE_LIMIT = 50;
function appendNotice(list, entry) {
  if ((list || []).some((item) => item.kind === entry.kind && item.summary === entry.summary && item.details === entry.details)) return list;
  return [...list, entry].slice(-NOTICE_LIMIT);
}
// Fixed English sources for notices Codex sends without text of its own; the notice banner translates them.
export const STRICT_REVIEW_REQUIRED = "This request needs additional safety checks before it can run.";
export const CYBER_VERIFICATION = "Some cybersecurity requests need trusted access verification. Responses to them may be limited.";
export const MODEL_REROUTED = "This turn used {to} instead of {from}.";
export const AUTO_REVIEW_DENIED = "Auto-review denied network access.";
export const AUTO_REVIEW_DENIED_HOST = "Auto-review denied network access to {host}.";
export const HOOK_BLOCKED = "A {event} hook blocked this action.";
export const HOOK_FAILED = "A {event} hook failed.";
// HookEventName (camelCase) as the hook configs spell it: preToolUse → PreToolUse.
const hookEventName = (name) => typeof name === "string" && name ? name[0].toUpperCase() + name.slice(1) : "hook";
/**
 * A completed hook run that blocked or failed (HookRunSummary): what it said (its status message, then its error /
 * warning / stop / feedback entries), its event name and whether it blocked a prompt (UserPromptSubmit). null for a run
 * that did neither. The notice band (threadNotices) and the Code transcript's hook_notice items (W14-code r3 R3T-NEW-02,
 * source-code-transcript.jsx codeHookNotices) read the same outcome.
 */
export function hookRunOutcome(run) {
  if (!run || typeof run.id !== "string" || !["blocked", "failed"].includes(run.status)) return null;
  const entries = (Array.isArray(run.entries) ? run.entries : []).filter((entry) => ["error", "warning", "stop", "feedback"].includes(entry?.kind) && typeof entry.text === "string" && entry.text.trim()).map((entry) => entry.text.trim());
  const details = [typeof run.statusMessage === "string" ? run.statusMessage.trim() : "", ...entries].filter(Boolean).join("\n") || null;
  const event = hookEventName(run.eventName);
  return { status: run.status, details, event, promptBlocked: run.status === "blocked" && event === "UserPromptSubmit" };
}
function threadNotice(method, p) {
  if (method === "guardianWarning") return typeof p.message === "string" && p.message ? { kind: "guardian", summary: p.message, details: null } : null;
  if (method === "autoApprovalReview/strictReviewRequired") return { kind: "strictReview", summary: STRICT_REVIEW_REQUIRED, details: null };
  if (method === "model/verification") return Array.isArray(p.verifications) && p.verifications.includes("trustedAccessForCyber")
    ? { kind: "verification", summary: CYBER_VERIFICATION, details: null } : null;
  if (method === "model/rerouted") return typeof p.fromModel === "string" && typeof p.toModel === "string" && p.fromModel !== p.toModel
    ? { kind: "rerouted", summary: MODEL_REROUTED, details: `${p.fromModel}→${p.toModel}`, values: { from: p.fromModel, to: p.toModel } } : null;
  return null;
}
// Delta-only items can arrive before the resume response or item/started.
// Symbols stay local to reducer objects and are never sent to Codex or persisted.
const deltaOnlyFields = Symbol("deltaOnlyFields");
// display-bugs-20261114 D-07: an agentMessage still streaming when its turn
// retried (ErrorNotification willRetry:true). Codex abandons it (no
// item/completed) and streams the retry as a new item, so the turn's next new
// agentMessage drops it; one that goes on (a delta, a restart or completion
// under its own id: the bridges' retries) is kept.
const retriedOut = Symbol("retriedOut");
const withoutRetriedOut = (items, turnId) => items.some((item) => item[retriedOut] && item.turnId === turnId)
  ? items.filter((item) => !(item[retriedOut] && item.turnId === turnId)) : items;
const streamFields = ["text", "aggregatedOutput", "reasoningText", "rawReasoningText"];
const owns = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
// The summaryIndex a streaming thought's reasoningText last reached. Codex sends
// item/reasoning/summaryPartAdded (AgentReasoningSectionBreak) between summary
// sections and tags each summaryTextDelta with its summaryIndex; a new section
// starts its own paragraph, as ReasoningItem.summary parts do once completed.
const summarySection = Symbol("summarySection");
const SUMMARY_BREAK = "\n\n";
function withSummarySection(item, index) {
  if (!Number.isInteger(index) || index <= (item[summarySection] ?? 0)) return item;
  const text = item.reasoningText || "";
  return { ...item, [summarySection]: index, ...(text.trim() && !text.endsWith(SUMMARY_BREAK) ? { reasoningText: text + SUMMARY_BREAK } : {}) };
}

const TERMINAL_AGENT = new Set(["completed", "failed", "stopped", "denied"]);
const TERMINAL_ITEM_STATUS = new Set(["completed", "failed", "interrupted", "stopped", "cancelled", "canceled", "declined", "denied"]);
function clearDisconnectMark(item) {
  if (!item?.[connectionInterrupted]) return item;
  const next = { ...item };
  delete next[connectionInterrupted];
  delete next[connectionInterruptedAt];
  if (next.status === "interrupted") next.status = "inProgress";
  return next;
}

function mergeLiveItem(snapshot, current, baseline) {
  const staleDisconnect = Boolean(current[connectionInterrupted] && baseline?.[connectionInterrupted]);
  const snapshotTerminal = TERMINAL_ITEM_STATUS.has(snapshot.status) && !snapshot[connectionInterrupted];
  const currentTerminal = TERMINAL_ITEM_STATUS.has(current.status) && !current[connectionInterrupted];
  const preferSnapshot = snapshotTerminal && !currentTerminal;
  const merged = preferSnapshot ? { ...current, ...snapshot } : { ...snapshot, ...current };
  if (preferSnapshot || staleDisconnect) {
    delete merged[connectionInterrupted];
    delete merged[connectionInterruptedAt];
    if (staleDisconnect && !preferSnapshot && current.status === "interrupted") {
      if (snapshot.status !== undefined) merged.status = snapshot.status;
      else delete merged.status;
    }
  }
  if (merged.turnId == null && snapshot.turnId != null) merged.turnId = snapshot.turnId;
  for (const field of streamFields) {
    const live = current[field], saved = snapshot[field];
    if (typeof live !== "string" || typeof saved !== "string") continue;
    const previous = baseline?.[field];
    if (live === previous) {
      // Another field changed while this text still belongs to the baseline.
      merged[field] = saved;
    } else if (current[deltaOnlyFields]?.includes(field)) {
      // With no known base, never guess that an unrelated snapshot precedes the
      // fragment. Accept its complete text only when it already contains ours.
      merged[field] = saved.includes(live) ? saved : live;
    } else if (saved.startsWith(live)) {
      // The snapshot already includes these deltas, possibly with a newer tail.
      merged[field] = saved;
    } else {
      // Current extends an older snapshot, or order is unknown: preserve live.
      // Do not concatenate; that can duplicate deltas contained in the snapshot.
      merged[field] = live;
    }
  }
  return merged;
}

const turnSeconds = (value) => typeof value === "number" && Number.isFinite(value) ? value : null;
// One entry per turn; a missing field never erases a value already observed.
function recordTurnTimes(bucket, turns) {
  let next = bucket;
  for (const turn of turns) {
    if (!turn?.id) continue;
    const old = bucket?.[turn.id];
    const entry = { startedAt: turnSeconds(turn.startedAt) ?? old?.startedAt ?? null, completedAt: turnSeconds(turn.completedAt) ?? old?.completedAt ?? null };
    if (old && old.startedAt === entry.startedAt && old.completedAt === entry.completedAt) continue;
    if (next === bucket) next = { ...bucket };
    next[turn.id] = entry;
  }
  return next;
}
function withTurnTimes(state, id, turns) {
  const bucket = state.turnTimes?.[id], next = recordTurnTimes(bucket, turns);
  return next === bucket ? state : { ...state, turnTimes: { ...state.turnTimes, [id]: next } };
}

// display-bugs-20261114 D-06: the live-only items a hydrate keeps (`extra`, in
// their live order `live`), each in its own turn: after the item it followed
// live when that one is of the same turn, else after its turn's prompt; a turn
// the snapshot names but holds nothing of goes where the snapshot puts that
// turn. An item of a turn the snapshot does not hold (newer than this page, or
// with no turn) is appended, as before.
function withLiveItems(items, live, extra, seen, turns) {
  const out = items.slice();
  const order = new Map(turns.map((turn, index) => [turn?.id, index]));
  let previous = null;
  for (const item of live) {
    if (!extra.has(item)) {
      if (seen.has(item.id)) previous = item.id;
      continue;
    }
    let index = out.length;
    if (item.turnId && order.has(item.turnId)) {
      const after = previous === null ? -1 : out.findIndex((one) => one.id === previous);
      const first = out.findIndex((one) => one.turnId === item.turnId);
      if (after >= 0 && out[after].turnId === item.turnId) index = after + 1;
      else if (first >= 0) {
        index = first;
        while (index < out.length && out[index].turnId === item.turnId && out[index].type === "userMessage") index++;
      } else {
        const later = out.findIndex((one) => order.has(one.turnId) && order.get(one.turnId) > order.get(item.turnId));
        if (later >= 0) index = later;
      }
    }
    out.splice(index, 0, item);
    previous = item.id;
  }
  return out;
}

function hydrate(state, action) {
  const activeChanged = owns(action, "baselineActiveVersion")
    ? (state.activeVersions?.[action.id] || 0) !== (action.baselineActiveVersion || 0)
    : owns(action, "baselineActive") && state.active[action.id] !== action.baselineActive;
  const turnsList = action.thread.turns || [];
  const snapshotActive = turnsList.find(
    (turn) => turn.status === "inProgress",
  )?.id || null;
  const preserveStatus = activeChanged || (owns(state.active, action.id) && !state.active[action.id] && !snapshotActive);
  state = startThread(state, { ...action.thread, id: action.id }, { preserveStatus });
  // Turn.startedAt/completedAt from thread/read, resume initialTurnsPage and
  // thread/turns/list; live entries for turns absent from this page are kept.
  state = withTurnTimes(state, action.id, turnsList);
  const snapshot = turnsList.flatMap((turn) =>
    (turn.items || []).map((item) => ({ ...item, ...(item.type === "contextCompaction" ? {status:item.status === "failed" || item.error ? "failed" : turn.status} : {}), turnId: turn.id })), // P2-14: a compaction the core says failed stays failed
  );
  const hasBaseline = owns(action, "baselineItems");
  let items = snapshot;
  if (hasBaseline) {
    const baseline = new Map((action.baselineItems || []).map((item) => [item.id, item]));
    const current = new Map((state.items[action.id] || []).map((item) => [item.id, item]));
    const seen = new Set();
    items = snapshot.map((item) => {
      seen.add(item.id);
      const live = current.get(item.id);
      return live && live !== baseline.get(item.id)
        ? mergeLiveItem(item, live, baseline.get(item.id))
        : item;
    });
    // A stream can introduce items absent from the in-flight snapshot. Preserve
    // known history too: a partial snapshot cannot justify deleting local rows.
    // display-bugs-20261114 D-06: each goes back into its own turn (Codex's
    // thread/read leaves out a declined call, a cut or a failed turn's reply),
    // not after the last turn.
    const extra = new Set([...current.values()].filter((item) => !seen.has(item.id) && (!action.replaceHistory || !baseline.has(item.id) || item !== baseline.get(item.id))));
    if (extra.size) items = withLiveItems(items, [...current.values()], extra, seen, turnsList);
  }
  const factsTurn = (snapshotActive ? turnsList.find((turn) => turn.id === snapshotActive) : null) || turnsList.at(-1) || null;
  const existingFacts = state.taskTurnFacts?.[action.id];
  const sameFactsTurn = Boolean(existingFacts && factsTurn && factsTurn.id != null && existingFacts.id === factsTurn.id);
  const hasFactsTime = factsTurn && (Number.isFinite(factsTurn.startedAt) || Number.isFinite(factsTurn.completedAt) || Number.isFinite(factsTurn.durationMs));
  const taskTurnFacts = hasFactsTime && (!activeChanged || !existingFacts || sameFactsTurn)
    ? {
        ...state.taskTurnFacts,
        [action.id]: {
          id: factsTurn.id,
          startedAt: Number.isFinite(factsTurn.startedAt) ? factsTurn.startedAt : (sameFactsTurn ? existingFacts.startedAt : undefined),
          completedAt: Number.isFinite(factsTurn.completedAt) ? factsTurn.completedAt : (sameFactsTurn ? existingFacts.completedAt : undefined),
          durationMs: Number.isFinite(factsTurn.durationMs) ? factsTurn.durationMs : (sameFactsTurn ? existingFacts.durationMs : undefined),
        },
      }
    : state.taskTurnFacts;
  // Turn.status "failed" + Turn.error (ts/v2/Turn.ts) from thread/read,
  // thread/resume or thread/turns/list: the failure survives a relaunch.
  // Live entries for turns absent from this page are kept.
  const historyErrors = Object.fromEntries(turnsList
    // A completed turn keeps an error too: the bridge's output-limit stop (R08).
    .filter((turn) => turn?.id && (turn.status === "failed" || turn.status === "completed") && turn.error)
    .map((turn) => [turn.id, normalizeTurnError(turn.error)]));
  const turnErrors = Object.keys(historyErrors).length
    ? { ...state.turnErrors, [action.id]: { ...state.turnErrors?.[action.id], ...historyErrors } } : state.turnErrors;
  let nextThreadInterrupted = state.interruptedTurns?.[action.id] ? { ...state.interruptedTurns[action.id] } : null;
  let interruptedChanged = false;
  for (const turn of turnsList) {
    if (!turn?.id) continue;
    if (turn.status === "interrupted" || (turn.status === "failed" && !turn.error)) {
      if (!nextThreadInterrupted?.[turn.id]) {
        nextThreadInterrupted = { ...(nextThreadInterrupted || {}), [turn.id]: true };
        interruptedChanged = true;
      }
    } else if (turn.status === "completed" && nextThreadInterrupted?.[turn.id]) {
      delete nextThreadInterrupted[turn.id];
      interruptedChanged = true;
    }
  }
  const interruptedTurns = interruptedChanged
    ? { ...state.interruptedTurns, [action.id]: nextThreadInterrupted } : state.interruptedTurns;
  let hydratedLifecycle = activeChanged || !turnsList.length ? state.agentLifecycle : observeAgentEvent(state.agentLifecycle, {
      method:snapshotActive ? "turn/started" : "turn/completed", params:{threadId:action.id,turn:snapshotActive ? turnsList.find(turn=>turn.id===snapshotActive) : turnsList.at(-1)}
    }, {});
  if (!activeChanged) {
    for (const item of items) {
      if (item?.type === "subAgentActivity") {
        const cid = item.agentThreadId;
        if (item.kind === "started") state = linkChild(state, action.id, cid);
        // Preserve a newer child turn or result that raced the parent's read.
        const existing = state.agentLifecycle?.[cid];
        if (!existing || (!TERMINAL_AGENT.has(existing.status) && !state.active?.[cid] && !existing.turnId && item.kind !== "started"))
          hydratedLifecycle = observeAgentEvent(hydratedLifecycle, { method: "item/completed", params: { threadId: action.id, item } }, state.active);
        continue;
      }
      if (item?.type !== "collabAgentToolCall" || !item.agentsStates) continue;
      const filteredStates = {};
      let any = false;
      for (const [cid, info] of Object.entries(item.agentsStates)) {
        const existing = state.agentLifecycle?.[cid];
        const incoming = agentStatus(info?.status);
        if (existing) {
          if (TERMINAL_AGENT.has(existing.status)) continue;
          if (existing.status === "running" && (state.active?.[cid] || existing.turnId || !TERMINAL_AGENT.has(incoming))) continue;
          if (existing.status === "unknown" && !TERMINAL_AGENT.has(incoming)) continue;
        }
        filteredStates[cid] = info;
        any = true;
      }
      if (any) {
        hydratedLifecycle = observeAgentEvent(hydratedLifecycle, { method: "item/completed", params: { threadId: action.id, item: { ...item, agentsStates: filteredStates } } }, state.active);
      }
    }
  }
  const activeMutated = !activeChanged && (state.active[action.id] ?? null) !== (snapshotActive ?? null);
  const settledByHydrate = !activeChanged && !snapshotActive;
  let nextBackgroundStarts = state.backgroundStarts;
  const hydrateStarts = state.backgroundStarts?.[action.id];
  if (hydrateStarts && Object.keys(hydrateStarts).length) {
    const byId = new Map(items.map((item) => [item?.id, item]));
    const copy = { ...hydrateStarts };
    let startsChanged = false;
    for (const [itemId, start] of Object.entries(copy)) {
      const item = byId.get(itemId);
      const stillLive = item && ["inProgress", "running"].includes(item.status) && !item[connectionInterrupted]
        && (!start?.processId || !item.processId || item.processId === start.processId);
      if (!stillLive && (item || !snapshotActive)) {
        delete copy[itemId];
        startsChanged = true;
      }
    }
    if (startsChanged) {
      nextBackgroundStarts = { ...state.backgroundStarts };
      if (Object.keys(copy).length) nextBackgroundStarts[action.id] = copy;
      else delete nextBackgroundStarts[action.id];
    }
  }
  return {
    ...state,
    ...(nextBackgroundStarts !== state.backgroundStarts ? { backgroundStarts: nextBackgroundStarts } : {}),
    taskTurnFacts,
    turnErrors,
    interruptedTurns,
    turnStats: activeChanged || !snapshotActive ? state.turnStats : { ...state.turnStats,
      [action.id]: beginTurnStats(state.turnStats?.[action.id], turnsList.find(turn => turn.id === snapshotActive), false) },
    agentLifecycle: hydratedLifecycle,
    items: { ...state.items, [action.id]: items },
    planDocs: withPlanDocument(state.planDocs, action.id, items.findLast((item) => item?.type === "plan" && typeof item.text === "string" && item.text)),
    active: { ...state.active, [action.id]: activeChanged ? state.active[action.id] : snapshotActive },
    ...(activeMutated ? { activeVersions: nextActiveVersion(state, action.id) } : {}),
    ...(settledByHydrate && state.retrying?.[action.id] ? { retrying: { ...state.retrying, [action.id]: null } } : {}),
    ...(settledByHydrate && state.safetyBuffering?.[action.id] ? { safetyBuffering: { ...state.safetyBuffering, [action.id]: null } } : {}),
  };
}
// planDocs: a history replay or a completed plan item sets the thread's
// document; a history without one keeps the document already observed.
function withPlanDocument(planDocs = {}, id, item) {
  if (!item || planDocs[id] === item.text) return planDocs;
  return { ...planDocs, [id]: item.text };
}

function settleObservedItem(item, status) {
  const next = { ...item, status };
  delete next[connectionInterrupted];
  delete next[connectionInterruptedAt];
  return next;
}

function nextActiveVersion(state, id) {
  return { ...state.activeVersions, [id]: (state.activeVersions?.[id] || 0) + 1 };
}

export function isItemStreaming(state, threadId, item) {
  if (!item || !["agentMessage", "reasoning", "plan", "contextCompaction"].includes(item.type)) return false;
  const active = state.active[threadId];
  if (["completed", "failed", "interrupted", "stopped", "cancelled", "canceled", "declined", "denied"].includes(item.status)) return false;
  const phase = state.itemPhases?.[threadId]?.[item.id];
  // A real delta may arrive before the initial thread/resume response. An
  // absent active entry is unknown, whereas an explicit null is known idle.
  if (!active) return !owns(state.active, threadId) && phase === "streaming";
  const review = state.operations?.[threadId];
  const activeReviewItem = review?.operation === "review" && ["starting", "running", "unknown"].includes(review.phase)
    && review.turnId === item.turnId;
  if (item.turnId !== active && !activeReviewItem) return false;
  if (phase) return phase === "streaming";
  if (["inProgress", "running"].includes(item.status)) return true;
  // A resumed active turn does not report agentMessage lifecycle status. Its
  // final item may still grow; earlier items have already yielded to successors.
  const items = state.items[threadId] || [];
  for (let index = items.length - 1; index >= 0; index--)
    if (items[index].turnId === active) return items[index].id === item.id;
  return false;
}

function observeItemPhase(state, threadId, itemId, phase) {
  if (state.itemPhases?.[threadId]?.[itemId] === phase) return state.itemPhases;
  return {
    ...state.itemPhases,
    [threadId]: { ...state.itemPhases?.[threadId], [itemId]: phase },
  };
}

export const MAX_LIVE_COMMAND_OUTPUT_CHARS = 512_000;
const OUTPUT_HEAD_CHARS = 64_000;
const OUTPUT_TRUNCATION_MARKER = "\n… [earlier command output truncated to keep memory bounded] …\n";

export function appendBoundedOutput(existing, delta, limit = MAX_LIVE_COMMAND_OUTPUT_CHARS) {
  const prev = typeof existing === "string" ? existing : "";
  const chunk = typeof delta === "string" ? delta : "";
  if (!chunk) return prev;
  if (prev.length + chunk.length <= limit) return prev + chunk;
  const tailBudget = Math.max(0, limit - OUTPUT_HEAD_CHARS - OUTPUT_TRUNCATION_MARKER.length);
  const head = prev.length >= OUTPUT_HEAD_CHARS ? prev.slice(0, OUTPUT_HEAD_CHARS) : (prev + chunk).slice(0, OUTPUT_HEAD_CHARS);
  const tail = chunk.length >= tailBudget
    ? chunk.slice(-tailBudget)
    : prev.slice(-(tailBudget - chunk.length)) + chunk;
  return head + OUTPUT_TRUNCATION_MARKER + tail;
}

const EVICTABLE_THREAD_BUCKETS = [
  "items", "itemPhases", "diffs", "turnStats", "turnTimes", "plans", "planMarks", "planDocs",
  "hookRuns", "autoReviews", "background", "backgroundReads", "backgroundStarts",
  "taskTurnFacts", "warnings", "threadNotices", "promptBlocks", "retrying",
  "safetyBuffering", "errors", "turnErrors", "interruptedTurns", "turnErrorAt", "errorKilledTurn",
];
const FORGET_THREAD_BUCKETS = [
  ...EVICTABLE_THREAD_BUCKETS,
  "active", "activeVersions", "usage", "operations", "goals", "threadNames",
  "threads", "threadParents", "childThreads", "threadStatus", "agentLifecycle",
];
const STALE_BACKGROUND_PROTECT_MS = 60_000;

function forgetThread(state, threadId) {
  if (!threadId || typeof threadId !== "string") return state;
  const drop = new Set();
  const collect = (id) => {
    if (!id || drop.has(id)) return;
    drop.add(id);
    for (const child of state.childThreads?.[id] || []) collect(child);
  };
  collect(threadId);
  let next = state;
  const parent = state.threadParents?.[threadId];
  if (parent && !drop.has(parent) && Array.isArray(state.childThreads?.[parent])) {
    const remaining = state.childThreads[parent].filter((cid) => !drop.has(cid));
    if (remaining.length !== state.childThreads[parent].length) {
      const childThreads = { ...state.childThreads };
      if (remaining.length) childThreads[parent] = remaining;
      else delete childThreads[parent];
      next = { ...next, childThreads };
    }
  }
  for (const bucket of FORGET_THREAD_BUCKETS) {
    const map = next[bucket];
    if (!map || typeof map !== "object") continue;
    let changed = false;
    for (const id of drop) {
      if (owns(map, id)) { changed = true; break; }
    }
    if (!changed) continue;
    const copy = { ...map };
    for (const id of drop) delete copy[id];
    if (next === state) next = { ...state };
    next[bucket] = copy;
  }
  if (Array.isArray(next.approvals) && next.approvals.some((a) => drop.has(a?.params?.threadId))) {
    if (next === state) next = { ...state };
    next.approvals = next.approvals.filter((a) => !drop.has(a?.params?.threadId));
  }
  return next;
}

function evictIdleThreads(state, { keepIds = [], recentOrder = [], maxIdle = 6, now = Date.now() } = {}) {
  const loaded = Object.keys(state.items || {});
  if (loaded.length <= maxIdle) return state;
  const protectedIds = new Set();
  const protectTree = (id) => {
    if (!id || protectedIds.has(id)) return;
    protectedIds.add(id);
    const parent = state.threadParents?.[id];
    if (parent) protectTree(parent);
    for (const child of state.childThreads?.[id] || []) protectTree(child);
  };
  for (const id of keepIds || []) protectTree(id);
  for (const [id, turnId] of Object.entries(state.active || {})) if (turnId) protectTree(id);
  for (const approval of state.approvals || []) {
    const threadId = approval?.params?.threadId;
    if (threadId) {
      protectTree(threadId);
      protectTree(ownerThreadId(state, threadId));
    }
  }
  for (const [id, op] of Object.entries(state.operations || {})) {
    if (op && ["starting", "running", "unknown"].includes(op.phase)) protectTree(id);
  }
  for (const [id, bg] of Object.entries(state.background || {})) {
    if (!bg || bg.connectionId !== state.approvalConnectionId || !Array.isArray(bg.terminals) || bg.terminals.length === 0) continue;
    if (bg.fresh === false && Number.isFinite(bg.staleAt) && now - bg.staleAt >= STALE_BACKGROUND_PROTECT_MS) continue;
    const hasLiveTerminal = bg.terminals.some((t) => {
      const k = t?.itemId ? bg.knownTerminals?.[t.itemId] : null;
      if (!k) return true;
      const sameProc = !t?.processId || !k.processId || t.processId === k.processId;
      return !(sameProc && (Number.isFinite(k.goneAt) || Number.isFinite(k.stoppedAt)));
    });
    if (hasLiveTerminal) protectTree(id);
  }
  for (const [id, starts] of Object.entries(state.backgroundStarts || {})) {
    if (starts && Object.values(starts).some((entry) => entry?.connectionId === state.approvalConnectionId)) protectTree(id);
  }
  for (const [id, list] of Object.entries(state.items || {})) {
    if (Array.isArray(list) && list.some((item) => item?.workflowRun?.status === "running" && !item[connectionInterrupted])) protectTree(id);
  }
  for (const [id, entry] of Object.entries(state.agentLifecycle || {})) {
    if (entry?.status === "running") protectTree(id);
  }
  for (const [id, status] of Object.entries(state.threadStatus || {})) {
    if (status?.type === "active") protectTree(id);
  }
  const idle = loaded.filter((id) => !protectedIds.has(id));
  if (idle.length <= maxIdle) return state;
  const orderIndex = new Map();
  if (Array.isArray(recentOrder)) recentOrder.forEach((id, idx) => orderIndex.set(id, idx));
  // Sort oldest first so we evict the least-recently-used idle sessions first.
  idle.sort((a, b) => (orderIndex.get(a) ?? -1) - (orderIndex.get(b) ?? -1));
  const drop = new Set(idle.slice(0, idle.length - maxIdle));
  if (drop.size === 0) return state;
  let next = state;
  for (const bucket of EVICTABLE_THREAD_BUCKETS) {
    const map = state[bucket];
    if (!map || typeof map !== "object") continue;
    let changed = false;
    for (const id of drop) {
      if (owns(map, id)) { changed = true; break; }
    }
    if (!changed) continue;
    const copy = { ...map };
    for (const id of drop) delete copy[id];
    if (next === state) next = { ...state };
    next[bucket] = copy;
  }
  return next;
}

// Updates the named item. Without a `create` an unknown item is left alone:
// no notification may invent a transcript row Codex has not reported.
function upsertItem(items, itemId, update, create) {
  if (!itemId) return items;
  const at = items.findIndex((item) => item.id === itemId);
  if (at < 0 && !create) return items;
  const next = items.slice();
  if (at < 0) next.push(create());
  else next[at] = update(next[at]);
  return next;
}

// thread/started {thread}. The stdio server attaches every initialized
// connection to each new thread, including AgentControl-spawned sub-agents
// (lib.rs:1252-1266 -> thread_processor.rs:3609-3640 try_attach_thread_listener),
// so a child thread's turn/* and item/* arrive here keyed by the CHILD id.
// The parent link is what lets those buckets belong to the parent session;
// the child is never a session of its own (official thread/list also omits
// sub-agent sources unless asked, filters.rs:121-150).
function startThread(state, thread, { preserveStatus = false } = {}) {
  if (!thread?.id) return state;
  const prev = state.threads?.[thread.id];
  const spawn = thread.source?.subAgent?.thread_spawn;
  const parent = thread.parentThreadId || spawn?.parent_thread_id || (thread.parentThreadId === undefined ? prev?.parentThreadId ?? null : null);
  const prevCodeDesktop = prev?.codeDesktop;
  const hasCodeDesktop = thread.codeDesktop && typeof thread.codeDesktop === "object" && !Array.isArray(thread.codeDesktop);
  const codeDesktop = hasCodeDesktop
    ? {
        ...(prevCodeDesktop && typeof prevCodeDesktop === "object" && !Array.isArray(prevCodeDesktop) ? prevCodeDesktop : {}),
        ...thread.codeDesktop,
        ...(prevCodeDesktop?.agentStats && typeof prevCodeDesktop.agentStats === "object" && thread.codeDesktop.agentStats && typeof thread.codeDesktop.agentStats === "object"
          ? { agentStats: { ...prevCodeDesktop.agentStats, ...thread.codeDesktop.agentStats } }
          : {}),
      }
    : undefined;
  const record = {
    id: thread.id,
    parentThreadId: parent,
    source: thread.source !== undefined ? thread.source : (prev?.source ?? null),
    cwd: thread.cwd !== undefined ? thread.cwd : (prev?.cwd ?? null),
    agentNickname: thread.agentNickname ?? spawn?.agent_nickname ?? prev?.agentNickname ?? null,
    agentRole: thread.agentRole ?? spawn?.agent_role ?? prev?.agentRole ?? null,
    model: thread.model !== undefined ? thread.model : (prev?.model ?? null),
    historyMode: thread.historyMode !== undefined ? thread.historyMode : (prev?.historyMode ?? null),
    canAcceptDirectInput: thread.canAcceptDirectInput !== undefined ? thread.canAcceptDirectInput : (prev?.canAcceptDirectInput ?? null),
    status: preserveStatus ? (prev?.status ?? null) : (thread.status ?? null),
    ...(codeDesktop ? { codeDesktop } : {}),
  };
  const next = { ...state, threads: { ...state.threads, [thread.id]: { ...prev, ...record } } };
  if (!preserveStatus && thread.status) next.threadStatus = { ...state.threadStatus, [thread.id]: thread.status };
  return linkChild(next, parent, thread.id);
}

function linkChild(state, parent, id) {
  if (!parent || !id || id === parent || state.threadParents[id] === parent) return state;
  const next = { ...state };
  const siblings = state.childThreads[parent] || [];
  next.threadParents = { ...state.threadParents, [id]: parent };
  next.childThreads = { ...state.childThreads, [parent]: siblings.includes(id) ? siblings : [...siblings, id] };
  return next;
}

// A Thread the app-server classifies as a sub-agent. Thread.parentThreadId is
// only set for AgentControl thread_spawn (ts/v2/Thread.ts), whereas the
// app-server's own sidebar classification keys on Thread.source
// (SessionSource = ... | {subAgent: SubAgentSource}, filters.rs:121-150):
// a "review" or "compact" sub-agent has source {subAgent:...} and
// parentThreadId null. work/protocol-0155-audit/probe.json threadListSub shows
// three such review threads on this machine, so a parentThreadId-only guard
// would let them become sidebar sessions.
export function isSubAgentThread(thread) {
  const source = thread?.source;
  if (source && typeof source === "object" && !Array.isArray(source) && owns(source, "subAgent")) return true;
  return typeof thread?.parentThreadId === "string" && !!thread.parentThreadId;
}

// The session that owns a bucket: a sub-agent can itself spawn sub-agents
// (SubAgentSource depth), so the parent chain is followed to its root.
export function ownerThreadId(state, threadId) {
  const seen = new Set();
  let id = threadId;
  while (id && state.threadParents?.[id] && !seen.has(id)) {
    seen.add(id);
    id = state.threadParents[id];
  }
  return id;
}

// Is a serverRequest waiting on this SESSION, including one raised by a
// sub-agent running for it? A sub-agent thread is never a sidebar row and
// never navigable, so its approval has to be attributed to the session that
// owns it or it can be neither answered nor flagged.
// A turn runs or an approval waits in any session. turn/completed leaves the
// thread's active entry as an explicit null (known idle, see isItemStreaming),
// so a finished turn's key alone never counts as running.
export function hasLiveWork(state) {
  if (state?.connected === false) return false;
  return Object.values(state?.active || {}).some(Boolean) || (state?.approvals || []).length > 0;
}
export function hasPendingApproval(state, threadId) {
  if (!threadId || state?.connected === false) return false;
  return (state.approvals || []).some(
    (approval) => approval.params?.threadId && ownerThreadId(state, approval.params.threadId) === threadId,
  );
}

// Unified sidebar running-state derivation: disconnected state is never running;
// live observations (state.active explicit turnId/null and state.threadStatus)
// take precedence over stale session-list snapshots (session.status).
export function isSessionRunning(session, state = {}, { connected = true, includeLiveStatus = false } = {}) {
  if (!session?.id || !connected || state?.connected === false) return false;
  const id = session.id;
  const hasActive = !!state?.active && owns(state.active, id);
  if (hasActive && state.active[id]) return true;
  const liveStatus = state?.threadStatus?.[id];
  if (liveStatus && typeof liveStatus === "object") return liveStatus.type === "active";
  if (hasActive) return false;
  if (session.status?.type === "active") return true;
  return includeLiveStatus && session.liveStatus === "running";
}

function minFinite(a, b) {
  if (Number.isFinite(a) && Number.isFinite(b)) return Math.min(a, b);
  return Number.isFinite(a) ? a : Number.isFinite(b) ? b : undefined;
}

// Merge per-session knownTerminals across windows sharing the same connectionId
// so a popout Tasks window inherits finished commands and stoppedAt marks.
export function mergeKnownTerminals(localMap = {}, sharedMap = {}, { liveIds = null } = {}) {
  const local = localMap && typeof localMap === "object" ? localMap : {};
  const shared = sharedMap && typeof sharedMap === "object" ? sharedMap : {};
  const keys = new Set([...Object.keys(local), ...Object.keys(shared)]);
  if (!keys.size) return local;
  let changed = false;
  const out = {};
  for (const id of keys) {
    const a = local[id];
    const b = shared[id];
    if (!a) {
      if (b && typeof b === "object") {
        const entry = { ...b, itemId: b.itemId || id };
        if (liveIds?.has(id) && !b.processId) {
          delete entry.goneAt;
        }
        out[id] = entry;
        changed = true;
      }
      continue;
    }
    if (!b || typeof b !== "object") { out[id] = a; continue; }
    const isLive = Boolean(liveIds?.has(id));
    const differentProcess = Boolean(a.processId && b.processId && a.processId !== b.processId);
    const newerRun = Number.isFinite(b.goneAt) && Number.isFinite(a.seenAt) && a.seenAt > b.goneAt;
    const restartedLive = isLive && (differentProcess || newerRun);
    const sameProcessGone = isLive && !restartedLive && Number.isFinite(b.goneAt) && Boolean(a.processId && b.processId && a.processId === b.processId);
    const seenAt = restartedLive ? (Number.isFinite(a.seenAt) ? a.seenAt : undefined) : minFinite(a.seenAt, b.seenAt);
    const stoppedAt = restartedLive ? (Number.isFinite(a.stoppedAt) ? a.stoppedAt : undefined) : minFinite(a.stoppedAt, b.stoppedAt);
    const goneAt = isLive && !sameProcessGone ? undefined : minFinite(a.goneAt, b.goneAt);
    const merged = {
      ...b,
      ...a,
      itemId: a.itemId || b.itemId || id,
      ...(a.processId || b.processId ? { processId: a.processId || b.processId } : {}),
      ...(a.command || b.command ? { command: a.command || b.command } : {}),
      ...(a.cwd || b.cwd ? { cwd: a.cwd || b.cwd } : {}),
      ...(a.codeDesktop || b.codeDesktop ? { codeDesktop: a.codeDesktop || b.codeDesktop } : {}),
      ...(Number.isFinite(seenAt) ? { seenAt } : {}),
      ...(Number.isFinite(goneAt) ? { goneAt } : {}),
      ...(Number.isFinite(stoppedAt) ? { stoppedAt } : {}),
    };
    if (!Number.isFinite(goneAt)) delete merged.goneAt;
    if (!Number.isFinite(stoppedAt)) delete merged.stoppedAt;
    if (
      merged.seenAt !== a.seenAt || merged.goneAt !== a.goneAt || merged.stoppedAt !== a.stoppedAt ||
      merged.processId !== a.processId || merged.command !== a.command || merged.codeDesktop !== a.codeDesktop
    ) changed = true;
    out[id] = merged;
  }
  return changed ? out : local;
}

function applyBackgroundStopped(state, { id, connectionId, itemId, processId, at }) {
  if (!id || !connectionId || connectionId !== state.approvalConnectionId) return state;
  const prevBg = state.background?.[id];
  const sameConn = prevBg?.connectionId === connectionId;
  const known = sameConn ? (prevBg.knownTerminals || {}) : {};
  const itemMatch = processId ? (state.items?.[id] || []).find((entry) => entry?.type === "commandExecution" && entry.processId === processId) : null;
  const key = itemId || Object.entries(known).find(([, t]) => t?.processId === processId)?.[0] || itemMatch?.id;
  if (!key) return state;
  const prev = known[key];
  const stoppedAt = Number.isFinite(at) ? at : Date.now();
  if (prev && Number.isFinite(prev.stoppedAt) && prev.stoppedAt <= stoppedAt) return state;
  const item = itemMatch || (state.items?.[id] || []).find((entry) => entry?.id === key && entry.type === "commandExecution");
  const entry = prev
    ? { ...prev, ...(processId && !prev.processId ? { processId } : {}), stoppedAt }
    : {
        itemId: key,
        ...(processId || item?.processId ? { processId: processId || item.processId } : {}),
        ...(item?.command ? { command: item.command } : {}),
        ...(item?.cwd ? { cwd: item.cwd } : {}),
        stoppedAt,
      };
  const nextBg = sameConn
    ? { ...prevBg, knownTerminals: { ...known, [key]: entry } }
    : { connectionId, coveredProcesses: {}, terminals: [], knownTerminals: { [key]: entry }, error: null };
  return { ...state, background: { ...state.background, [id]: nextBg } };
}

function retainCompletedItemPhases(phases = {}) {
  return Object.fromEntries(Object.entries(phases).map(([threadId, items]) => [
    threadId,
    Object.fromEntries(Object.entries(items).filter(([, phase]) => phase === "completed")),
  ]));
}

// How full a session's context is in a thread/tokenUsage report: the last request's total (context-usage-model reads the
// same field for the composer ring).
const contextTokens = (usage) => Number.isFinite(usage?.last?.totalTokens) ? usage.last.totalTokens : null;
// The usage a core re-sends right after compacting (Codex recompute_token_usage, compact.rs) is the context's new size:
// the latest compaction that knows its starting size and has none yet takes it, while it is still that compaction's turn.
function withCompactionAfter(items, p, active) {
  const after = contextTokens(p.tokenUsage);
  if (!(after >= 0)) return items;
  for (let index = items.length - 1; index >= 0; index--) {
    const item = items[index];
    if (item?.type !== "contextCompaction") continue;
    if (!Number.isFinite(item.preTokens) || Number.isFinite(item.postTokens) || after >= item.preTokens) return items;
    const sameTurn = p.turnId ? p.turnId === item.turnId : !active || active === item.turnId;
    if (!sameTurn) return items;
    const next = items.slice();
    next[index] = { ...item, postTokens: after };
    return next;
  }
  return items;
}

export function reduce(state, action) {
  if (action.type === "batch") {
    let next = state;
    for (const event of Array.isArray(action.events) ? action.events : []) next = reduce(next, { event });
    return next;
  }
  if (action.type === "evict-idle-threads") {
    return evictIdleThreads(state, action);
  }
  if (action.type === "forget-thread") {
    return forgetThread(state, action.id);
  }
  if (action.type === "backgroundStale") {
    const prev = action.id ? state.background?.[action.id] : null;
    if (!prev || prev.fresh === false) return state;
    const staleAt = Number.isFinite(action.at) ? action.at : Date.now();
    return { ...state, background: { ...state.background, [action.id]: { ...prev, fresh: false, staleAt } } };
  }
  // expect: only that operation (an automatic dismissal must not clear a newer one that started meanwhile).
  if (action.type === "dismiss-operation") {
    if (action.expect !== undefined && state.operations?.[action.id] !== action.expect) return state;
    return { ...state, operations:{...state.operations, [action.id]:null} };
  }
  // A reloaded window's context usage from main (init threadUsage): only where nothing newer arrived meanwhile.
  if (action.type === "usage-restore") {
    const missing = Object.entries(action.usage || {}).filter(([id, usage]) => usage && typeof usage === "object" && !state.usage?.[id]);
    return missing.length ? { ...state, usage: { ...state.usage, ...Object.fromEntries(missing) } } : state;
  }
  // R4f-error fix: 2.42304.0 c06cf64bb clearError(id) (cc43287c9 n_: b_ calls it before lz, N_ before it announces) — the thread-wide
  // error and its errorKilledTurn, as the bucket's error; a turn's own TurnError (turnErrors) stays, as the original's
  // in-transcript error row does.
  if (action.type === "clear-error") {
    if (!state.errors?.[action.id] && !state.errorKilledTurn?.[action.id]) return state;
    return { ...state, errors: { ...state.errors, [action.id]: null }, errorKilledTurn: { ...state.errorKilledTurn, [action.id]: false } };
  }
  if(action.type==='backgroundReadStarted'){
    if(action.connectionId!==state.approvalConnectionId)return state;
    const processes=Object.fromEntries((state.items[action.id]||[]).filter(item=>item.type==='commandExecution'&&item.processId).map(item=>[item.id,item.processId]));
    return {...state,backgroundReads:{...state.backgroundReads,[action.id]:{requestId:action.requestId,connectionId:action.connectionId,processes}}};
  }
  if(action.type==='backgroundSnapshot'){
    if(action.connectionId!==state.approvalConnectionId)return state;
    const read=state.backgroundReads?.[action.id];
    if(action.requestId!==undefined&&(read?.requestId!==action.requestId||read.connectionId!==action.connectionId))return state;
    // Membership applies only to commands already observed when this request
    // began. A later item/started must not be negated by an older empty list.
    const coveredProcesses=action.requestId!==undefined?read.processes:Object.fromEntries((state.items[action.id]||[]).filter(item=>item.type==='commandExecution'&&item.processId).map(item=>[item.id,item.processId]));
    const backgroundReads={...state.backgroundReads};
    if(action.requestId!==undefined)delete backgroundReads[action.id];
    for(const thread of action.snapshot.children||[]){
      const cid=thread?.id;
      const childSettled=Boolean(cid&&((owns(state.active,cid)&&state.active[cid]===null)||TERMINAL_AGENT.has(state.agentLifecycle?.[cid]?.status)||(state.threadStatus?.[cid]&&state.threadStatus[cid].type!=='active'))&&thread?.status?.type==='active');
      state=startThread(state,thread,{preserveStatus:childSettled});
    }
    // knownTerminals keep when each process was first listed (seenAt: its start when the core sends none) and when a full
    // answer stopped listing it (goneAt: it ended, though its command row may not say so, e.g. a command the agent moved
    // to the background, whose row ended with its turn).
    const now=Number.isFinite(action.at)?action.at:Date.now();
    const hasErrors=Boolean(action.snapshot.errors?.length);
    const terminalsError=action.snapshot.terminalsError||(hasErrors&&!action.snapshot.childrenError?action.snapshot.errors.join('\n'):null);
    const childrenError=action.snapshot.childrenError||null;
    const terminalsAnswered=!terminalsError;
    const prevBg=state.background?.[action.id]?.connectionId===action.connectionId?state.background[action.id]:null;
    const earlier=prevBg?.knownTerminals||{};
    const incomingTerminals=Array.isArray(action.snapshot.terminals)?action.snapshot.terminals:[];
    const nextTerminals=terminalsAnswered?incomingTerminals:(prevBg?.terminals||[]);
    const listed=new Set(incomingTerminals.map(t=>t.itemId));
    const knownTerminals=terminalsAnswered?{...Object.fromEntries(Object.entries(earlier).map(([id,t])=>[id,listed.has(id)||t.goneAt?t:{...t,goneAt:now}])),
     ...Object.fromEntries(incomingTerminals.map(t=>{
       const prev=earlier[t.itemId]||{};
       const sameProcess=!prev.processId||!t.processId||prev.processId===t.processId;
       const {goneAt,stoppedAt,...rest}=prev;
       // Sparse terminal polls may omit a running process's command and title.
       // Never carry those fields across a restart or a reused item id.
       const details=prev.processId&&prev.processId===t.processId&&!prev.goneAt?{
         ...(prev.command&&!t.command?{command:prev.command}:{}),
         ...(prev.description&&!t.description?{description:prev.description}:{}),
         ...(prev.codeDesktop?.description&&!t.codeDesktop?.description?{codeDesktop:{...t.codeDesktop,description:prev.codeDesktop.description}}:{}),
       }:{};
       return [t.itemId,{...t,...details,seenAt:sameProcess&&Number.isFinite(rest.seenAt)?rest.seenAt:now,...(sameProcess&&Number.isFinite(stoppedAt)?{stoppedAt}:{})}];
     }))}:earlier;
    return {...state,backgroundReads,background:{...state.background,[action.id]:{
      connectionId:action.connectionId,
      coveredProcesses:terminalsAnswered?coveredProcesses:(prevBg?.coveredProcesses||coveredProcesses),
      terminals:nextTerminals,
      knownTerminals,
      error:action.snapshot.errors?.join('\n')||null,
      terminalsError,
      childrenError,
      fresh:terminalsAnswered?true:(prevBg?.fresh??false),
      ...(terminalsAnswered?{polledAt:now}:Number.isFinite(prevBg?.polledAt)?{polledAt:prevBg.polledAt}:{}),
      ...(!terminalsAnswered&&Number.isFinite(prevBg?.staleAt)?{staleAt:prevBg.staleAt}:{}),
    }}};
  }
  if (action.type === "backgroundStopped") {
    return applyBackgroundStopped(state, action);
  }
  if (action.type === "backgroundSync") {
    if (!action.id || action.connectionId !== state.approvalConnectionId || !action.knownTerminals || typeof action.knownTerminals !== "object") return state;
    const prev = state.background?.[action.id];
    const sameConn = prev?.connectionId === action.connectionId;
    const terminals = sameConn ? (prev.terminals || []) : [];
    const liveIds = new Set(terminals.map((t) => t?.itemId).filter(Boolean));
    const localKnown = sameConn ? (prev.knownTerminals || {}) : {};
    const merged = mergeKnownTerminals(localKnown, action.knownTerminals, { liveIds });
    const nextTerminals = terminals.filter((t) => {
      const k = t?.itemId ? merged[t.itemId] : null;
      if (!k || !Number.isFinite(k.goneAt)) return true;
      if (t.processId && k.processId && t.processId !== k.processId) return true;
      return Number.isFinite(k.seenAt) && k.seenAt > k.goneAt;
    });
    if (sameConn && merged === localKnown && nextTerminals.length === terminals.length) return state;
    return {
      ...state,
      background: {
        ...state.background,
        [action.id]: {
          ...(sameConn ? prev : {}),
          connectionId: action.connectionId,
          coveredProcesses: sameConn ? (prev.coveredProcesses || {}) : {},
          terminals: nextTerminals,
          knownTerminals: merged,
          error: sameConn ? (prev.error ?? null) : null,
        },
      },
    };
  }
  if (action.type === "hydrate") return hydrate(state, action);
  const e = action.event;
  if (!e) return state;
  if (e.kind === "background-stopped") {
    return applyBackgroundStopped(state, { id: e.threadId, connectionId: e.connectionId, itemId: e.itemId, processId: e.processId, at: e.at });
  }
  if(['turn/started','turn/completed'].includes(e.method)&&e.params?.turn&&e.params.threadId){const turn=e.params.turn,id=e.params.threadId,old=state.taskTurnFacts?.[id];
    if(e.method==='turn/started'||!old||(turn.id!=null&&old.id===turn.id)){
      const sameTurn=Boolean(old&&turn.id!=null&&old.id===turn.id);
      state={...state,taskTurnFacts:{...state.taskTurnFacts,[id]:{
        id:turn.id,
        startedAt:Number.isFinite(turn.startedAt)?turn.startedAt:(sameTurn?old.startedAt:undefined),
        completedAt:Number.isFinite(turn.completedAt)?turn.completedAt:(sameTurn?old.completedAt:undefined),
        durationMs:Number.isFinite(turn.durationMs)?turn.durationMs:(sameTurn?old.durationMs:undefined),
      }}};
    }
    state=withTurnTimes(state,id,[turn]);
  }
  const agentLifecycle = observeAgentEvent(state.agentLifecycle, e, state.active);
  if (agentLifecycle !== state.agentLifecycle) state = { ...state, agentLifecycle };
  if (e.kind === "session-operation") {
    if (e.connectionId !== state.approvalConnectionId || e.connectionEpoch !== state.approvalConnectionEpoch) return state;
    return {...state, operations:{...state.operations, [e.threadId]:e}};
  }
  const approvalUpdate = reduceApprovalTransport(state, e);
  if (approvalUpdate !== undefined) return approvalUpdate;
  // A new connection re-sends its notices (configWarning at initialize), so the old ones go with the old connection.
  // A warm core switch arrives with `switched: true` and a fresh monotonic approvalSnapshot without a disconnect storm:
  // preserve cached thread items in memory so switching back renders immediately, while refreshing approvals & notices.
  if (e.kind === "connection" && e.connected) {
    let next = state;
    if (e.approvalSnapshot) next = reduceApprovalTransport(next, { ...e.approvalSnapshot, kind: "approval-snapshot" }) ?? next;
    if (e.switched) return { ...next, connected: true, notices: [], turnStats: {}, retrying: {}, safetyBuffering: {} };
    return next.connected === false || next !== state ? { ...next, connected: true } : state;
  }
  if (e.kind === "connection" && !e.connected) {
    const disconnectedAt = Date.now();
    const settlePlanOnDisconnect = (plan) => Array.isArray(plan) && plan.some((s) => s?.status === "inProgress" || s?.status === "in_progress")
      ? plan.map((s) => s?.status === "inProgress" || s?.status === "in_progress" ? { ...s, status: "pending" } : s) : plan;
    const baseState = e.approvalSnapshot
      ? (reduceApprovalTransport(state, { ...e.approvalSnapshot, kind: "approval-snapshot" }) ?? state)
      : e.connectionId && e.connectionId === state.approvalConnectionId && e.connectionEpoch === state.approvalConnectionEpoch
        ? { ...state, approvals: [], approvalClosed: true }
        : state;
    let interruptedTurns = baseState.interruptedTurns || {};
    for (const [tid, activeTurnId] of Object.entries(baseState.active || {})) {
      if (activeTurnId && !interruptedTurns?.[tid]?.[activeTurnId]) {
        interruptedTurns = { ...interruptedTurns, [tid]: { ...interruptedTurns?.[tid], [activeTurnId]: true } };
      }
    }
    return { ...baseState, connected: false, notices: [], turnStats:{}, retrying:{}, safetyBuffering:{}, backgroundStarts:{}, backgroundReads:{}, threadStatus: {}, interruptedTurns,
      operations: Object.fromEntries(Object.entries(baseState.operations || {}).filter(([, op]) => op && !["starting", "running"].includes(op.phase))),
      threads: Object.fromEntries(Object.entries(baseState.threads || {}).map(([id, thread]) => {
        const dropActive = thread?.status?.type === "active";
        const dropDelegateRunning = thread?.codeDesktop?.delegateStatus === "running" || thread?.codeDesktop?.delegateStatus === "pendingInit";
        if (!dropActive && !dropDelegateRunning) return [id, thread];
        const nextThread = { ...thread, ...(dropActive ? { status: { type: "notLoaded" } } : {}) };
        if (dropDelegateRunning) {
          const { delegateStatus: _dropped, ...restCodeDesktop } = thread.codeDesktop;
          nextThread.codeDesktop = Object.keys(restCodeDesktop).length ? restCodeDesktop : undefined;
        }
        return [id, nextThread];
      })),
      agentLifecycle: Object.fromEntries(Object.entries(baseState.agentLifecycle || {}).map(([id, entry]) => [id, TERMINAL_AGENT.has(entry?.status) ? entry : {...entry, status:"unknown", completedObservedAt:null}])),
      plans: Object.fromEntries(Object.entries(baseState.plans || {}).map(([id, plan]) => [id, settlePlanOnDisconnect(plan)])),
      active: {}, itemPhases: retainCompletedItemPhases(baseState.itemPhases), activeVersions: Object.fromEntries([...new Set([...Object.keys(baseState.active), ...Object.keys(baseState.items), ...Object.keys(baseState.activeVersions || {})])].map(id => [id, (baseState.activeVersions?.[id] || 0) + 1])), items: Object.fromEntries(Object.entries(baseState.items).map(([id, list]) => [id, list.map(item => {
        if (item.workflowRun?.status === "running" && item.workflowRun.survivesDisconnect === true) return item;
        const streamingCut = !item.status && ["agentMessage", "reasoning", "plan"].includes(item.type) && baseState.itemPhases?.[id]?.[item.id] === "streaming";
        const mark = ["inProgress", "running"].includes(item.status) || streamingCut ? { ...item, status: "interrupted", [connectionInterrupted]: true, [connectionInterruptedAt]: disconnectedAt } : item;
        return mark.workflowRun?.status === "running" ? { ...mark, [connectionInterrupted]: true, [connectionInterruptedAt]: disconnectedAt } : mark;
      })])) };
  }
  const p = e.params || {},
    id = p.threadId;
  // deprecationNotice carries no threadId and thread/started / codeDesktop/thread/updated only carry the
  // Thread, so they are reduced before the per-thread guard below.
  if (e.method === "deprecationNotice") {
    if (typeof p.summary !== "string" || !p.summary) return state;
    const notices = appendNotice(state.notices, { kind: "deprecation", summary: p.summary, details: p.details ?? null });
    return notices === state.notices ? state : { ...state, notices };
  }
  if (e.method === "warning") {
    if (typeof p.message !== "string" || !p.message) return state;
    if (!id) {
      const notices = appendNotice(state.notices, { kind: "warning", summary: p.message, details: null });
      return notices === state.notices ? state : { ...state, notices };
    }
    const existing = state.warnings[id] || [];
    if (existing.includes(p.message)) return state;
    return { ...state, warnings: { ...state.warnings, [id]: [...existing, p.message].slice(-NOTICE_LIMIT) } };
  }
  // ConfigWarningNotification {summary, details, path?, range?}: a config.toml, rules or project-trust problem
  // that made Codex ignore part of the user's configuration (no threadId).
  if (e.method === "configWarning") {
    if (typeof p.summary !== "string" || !p.summary) return state;
    const line = Number.isInteger(p.range?.start?.line) ? p.range.start.line + 1 : null;
    const notices = appendNotice(state.notices, { kind: "config", summary: p.summary, details: typeof p.details === "string" && p.details ? p.details : null,
      ...(typeof p.path === "string" && p.path ? { path: p.path } : {}), ...(line ? { line } : {}) });
    return notices === state.notices ? state : { ...state, notices };
  }
  if (e.method === "thread/started" || e.method === "codeDesktop/thread/updated") return startThread(state, p.thread);
  if (e.method === "thread/deleted") return forgetThread(state, p.threadId || p.id);
  if (!id) return state;
  // Codex's ModelSafetyBufferingUpdatedNotification {threadId, turnId, model, showBufferingUi, fasterModel}: a request
  // held for extra checks (tui chatwidget/safety_buffering.rs). Shown until the answer starts streaming or the turn ends.
  if (e.method === "model/safetyBuffering/updated") {
    const text = (value) => (typeof value === "string" && value ? value : null);
    const entry = p.showBufferingUi === true ? { turnId: text(p.turnId), model: text(p.model), fasterModel: text(p.fasterModel) } : null;
    return { ...state, safetyBuffering: { ...state.safetyBuffering, [id]: entry } };
  }
  const isStaleTurnCompleted = () => {
    if (e.method !== "turn/completed") return false;
    const op = state.operations?.[id];
    const associatedReview = op?.operation === "review" && op.turnId === p.turn?.id && op.activeTurnId === state.active[id];
    return Boolean(state.active[id] && p.turn?.id && state.active[id] !== p.turn.id && !associatedReview);
  };
  if (state.safetyBuffering?.[id] && (
    e.method === "turn/started" ||
    (e.method === "turn/completed" && !isStaleTurnCompleted()) ||
    (e.method === "item/agentMessage/delta" && (!state.safetyBuffering[id].turnId || !p.turnId || p.turnId === state.safetyBuffering[id].turnId))
  ))
    state = { ...state, safetyBuffering: { ...state.safetyBuffering, [id]: null } };
  {
    const notice = threadNotice(e.method, p);
    if (notice) {
      const list = state.threadNotices?.[id] || [], next = appendNotice(list, notice);
      return next === list ? state : { ...state, threadNotices: { ...state.threadNotices, [id]: next } };
    }
  }
  if (e.method === "item/autoApprovalReview/started" || e.method === "item/autoApprovalReview/completed") {
    if (typeof p.reviewId !== "string" || !p.reviewId || !p.review) return state;
    const old = state.autoReviews?.[id]?.[p.reviewId];
    const review = { reviewId: p.reviewId, turnId: p.turnId ?? old?.turnId ?? null, targetItemId: typeof p.targetItemId === "string" ? p.targetItemId : old?.targetItemId ?? null,
      status: p.review.status || (e.method.endsWith("completed") ? "approved" : "inProgress"), riskLevel: p.review.riskLevel ?? null,
      rationale: typeof p.review.rationale === "string" ? p.review.rationale : null, action: p.action ?? old?.action ?? null,
      // Kept for 'Approve once' (thread/approveGuardianDeniedAction rebuilds Codex's GuardianAssessmentEvent from them).
      userAuthorization: p.review.userAuthorization ?? old?.userAuthorization ?? null, decisionSource: p.decisionSource ?? old?.decisionSource ?? null,
      startedAtMs: Number.isFinite(p.startedAtMs) ? p.startedAtMs : old?.startedAtMs ?? null, completedAtMs: Number.isFinite(p.completedAtMs) ? p.completedAtMs : null };
    let next = { ...state, autoReviews: { ...state.autoReviews, [id]: { ...state.autoReviews?.[id], [p.reviewId]: review } } };
    // A review with no target item (network access) has no row to annotate: a denial becomes a thread notice.
    if (!review.targetItemId && review.status === "denied") {
      const list = next.threadNotices?.[id] || [];
      const host = review.action?.type === "networkAccess" ? review.action.host || review.action.target || "" : "";
      next = { ...next, threadNotices: { ...next.threadNotices, [id]: appendNotice(list, host ? { kind: "autoReviewDenied", summary: AUTO_REVIEW_DENIED_HOST, details: review.rationale, values: { host }, reviewId: review.reviewId } : { kind: "autoReviewDenied", summary: AUTO_REVIEW_DENIED, details: review.rationale, reviewId: review.reviewId }) } };
    }
    return next;
  }
  if (e.method === "thread/goal/updated") {
    if (!p.goal || typeof p.goal.objective !== "string") return state;
    return { ...state, goals: { ...state.goals, [id]: { ...p.goal, threadId: id } } };
  }
  if (e.method === "thread/goal/cleared") {
    if (!state.goals?.[id]) return state;
    const goals = { ...state.goals }; delete goals[id];
    return { ...state, goals };
  }
  if (e.method === "thread/name/updated") {
    const name = typeof p.threadName === "string" ? p.threadName.trim() : "";
    if (!name || state.threadNames?.[id] === name) return state;
    return { ...state, threadNames: { ...state.threadNames, [id]: name } };
  }
  if (e.method === "hook/started" || e.method === "hook/completed") {
    const run = p.run;
    if (!run || typeof run.id !== "string") return state;
    // W14-code r4 R4T-REG-01: a run the core sends without a turn (SessionStart and the like) belongs where it arrived —
    // the running turn, else the session's last turn (c06cf64bb inserts the hook_notice in arrival order, M("assistant",
    // …)); before any turn it stays null (the Code transcript puts it ahead of the first entry).
    const lastTurnId = (state.items?.[id] || []).findLast((item) => typeof item?.turnId === "string" && item.turnId)?.turnId;
    const turnId = p.turnId ?? state.hookRuns?.[id]?.[run.id]?.turnId ?? state.active?.[id] ?? lastTurnId ?? null;
    let next = { ...state, hookRuns: { ...state.hookRuns, [id]: { ...state.hookRuns?.[id], [run.id]: { ...run, turnId } } } };
    // A hook that blocked or failed changed what the agent did: say so (its message, else its warnings and errors).
    if (e.method === "hook/completed" && ["blocked", "failed"].includes(run.status)) {
      const { details } = hookRunOutcome(run);
      const list = next.threadNotices?.[id] || [];
      // W14-code transcript-rest TA-2: a UserPromptSubmit hook that blocked the prompt is the transcript's own item in the
      // Code transcript (c06cf64bb `{kind: "prompt_blocked", id, reason, originalPrompt}`, c96d752d0 sX "A hook blocked your
      // prompt" / iX "Prompt blocked by a hook"), keyed by the turn; its notice (promptBlocked) stays for the other modes.
      const promptBlocked = run.status === "blocked" && hookEventName(run.eventName) === "UserPromptSubmit";
      if (promptBlocked) {
        const turnId = typeof p.turnId === "string" && p.turnId ? p.turnId : null;
        const prompt = turnId ? (state.items[id] || []).find((item) => item?.turnId === turnId && item.type === "userMessage") : null;
        const originalPrompt = (prompt?.content || []).filter((part) => part?.type === "text" && typeof part.text === "string").map((part) => part.text).join("\n").trim();
        next = { ...next, promptBlocks: { ...next.promptBlocks, [id]: { ...next.promptBlocks?.[id], [run.id]: { id: `prompt-blocked:${run.id}`, turnId,
          reason: details ?? "", ...(originalPrompt ? { originalPrompt } : {}) } } } };
      }
      next = { ...next, threadNotices: { ...next.threadNotices, [id]: appendNotice(list, { kind: run.status === "blocked" ? "hookBlocked" : "hookFailed",
        summary: run.status === "blocked" ? HOOK_BLOCKED : HOOK_FAILED, details, values: { event: hookEventName(run.eventName) }, ...(promptBlocked ? { promptBlocked: true } : {}) }) } };
    }
    return next;
  }
  const items = state.items[id] || [];
  // Codex retrying (ErrorNotification willRetry:true) ends as soon as the
  // stream shows progress again or the turn changes.
  if (state.retrying?.[id] && (
    e.method === "turn/started" ||
    (e.method === "turn/completed" && !isStaleTurnCompleted() && (!state.retrying[id].turnId || !p.turn?.id || p.turn.id === state.retrying[id].turnId)) ||
    (String(e.method).startsWith("item/") && (!state.retrying[id].turnId || !p.turnId || p.turnId === state.retrying[id].turnId))
  ))
    state = { ...state, retrying: { ...state.retrying, [id]: null } };
  if (e.method === "thread/status/changed") {
    if (!p.status) return state;
    const prevThread = state.threads[id];
    const nextCodeDesktop = p.status?.type === "active" && prevThread?.codeDesktop?.delegateStatus && prevThread.codeDesktop.delegateStatus !== "running"
      ? { ...prevThread.codeDesktop, delegateStatus: "running" }
      : prevThread?.codeDesktop;
    return { ...state, threadStatus: { ...state.threadStatus, [id]: p.status },
      threads: { ...state.threads, [id]: { ...prevThread, id, status: p.status, ...(nextCodeDesktop !== undefined ? { codeDesktop: nextCodeDesktop } : {}) } } };
  }
  // FileChangePatchUpdatedNotification {threadId, turnId, itemId, changes}:
  // the server replaces the whole change set, it is not a delta.
  //
  // Both this and the progress notification below UPDATE an item and never
  // create one. They can outrun item/started (the same race the delta branch
  // handles with deltaOnlyFields), and a synthesized row would carry no
  // lifecycle status, which source-session.jsx:100 outcome() reads as "done":
  // the transcript would show a settled "Edited / N files" step for a patch the
  // model is still revising, or a settled "Used Tool" step whose label is the
  // literal fallback string because a progress payload carries no server/tool.
  // Nothing is lost by waiting: item/started carries the authoritative
  // FileChangeItem (changes included), and progressMessage is state-only.
  if (e.method === "item/fileChange/patchUpdated") {
    if (!Array.isArray(p.changes) || !items.some((item) => item.id === p.itemId)) return state;
    return { ...state, items: { ...state.items, [id]: upsertItem(items, p.itemId,
      (item) => ({ ...clearDisconnectMark(item), changes: p.changes })) } };
  }
  // McpToolCallProgressNotification {threadId, turnId, itemId, message}: a
  // local observation of the running call, never serialized back to Codex.
  if (e.method === "item/mcpToolCall/progress") {
    if (typeof p.message !== "string" || !items.some((item) => item.id === p.itemId)) return state;
    return { ...state, items: { ...state.items, [id]: upsertItem(items, p.itemId,
      (item) => ({ ...clearDisconnectMark(item), progressMessage: p.message })) } };
  }
  if (e.method === "turn/started") {
    const prevThread = state.threads?.[id];
    const resetDelegate = prevThread?.codeDesktop?.delegateStatus && prevThread.codeDesktop.delegateStatus !== "running";
    let nextInterruptedTurns = state.interruptedTurns;
    if (p.turn?.id && state.interruptedTurns?.[id]?.[p.turn.id]) {
      const copy = { ...state.interruptedTurns[id] };
      delete copy[p.turn.id];
      nextInterruptedTurns = { ...state.interruptedTurns, [id]: copy };
    }
    return {
      ...state,
      ...(resetDelegate ? { threads: { ...state.threads, [id]: { ...prevThread, codeDesktop: { ...prevThread.codeDesktop, delegateStatus: "running" } } } } : {}),
      ...(nextInterruptedTurns !== state.interruptedTurns ? { interruptedTurns: nextInterruptedTurns } : {}),
      turnStats: { ...state.turnStats, [id]: beginTurnStats(state.turnStats?.[id], p.turn) },
      active: { ...state.active, [id]: p.turn.id },
      activeVersions: nextActiveVersion(state, id),
      errors: { ...state.errors, [id]: null },
    };
  }
  if (e.method === "turn/completed") {
    // Inline review has an observed nested active ID and an outer completion
    // ID (session-operations owns that association). Only that exact pair may
    // settle a different active ID; an unrelated old turn must still be ignored.
    const operation = state.operations?.[id];
    const associatedReview = operation?.operation === "review" && operation.turnId === p.turn.id && operation.activeTurnId === state.active[id];
    const newerTurn = state.active[id] && state.active[id] !== p.turn.id && !associatedReview;
    // A proposed plan cut off mid-stream (item/plan/delta with no item/completed)
    // is partial: it must not read as a finished plan ready to implement.
    const cutPlan = (item) => item.type === "plan" && item.status === undefined && (p.turn.status === "interrupted" || p.turn.error)
      && state.itemPhases?.[id]?.[item.id] === "streaming";
    const cutStreaming = (item) => (item.type === "agentMessage" || item.type === "reasoning") && item.status === undefined && p.turn.status === "interrupted"
      && state.itemPhases?.[id]?.[item.id] === "streaming";
    // display-bugs-20261114 D-07: Turn.items, when the core sends them (Codex: the
    // turn's final reply), say which of the turn's messages it kept: one that never
    // completed and is not among them was an abandoned attempt. No items (or an
    // empty list: every bridge, and Codex's failed turns) drop nothing.
    const kept = Array.isArray(p.turn.items) && p.turn.items.length ? new Set(p.turn.items.map((item) => item?.id)) : null;
    const settled = kept ? items.filter((item) => !(item.type === "agentMessage" && item.turnId === p.turn.id && !kept.has(item.id)
      && state.itemPhases?.[id]?.[item.id] === "streaming")) : items;
    const settleWorkflow = (item, turnStatus, wasConnInterrupted = false) => {
      const run = item.workflowRun;
      if (!run || run.status !== "running" || (run.background && !wasConnInterrupted)) return item;
      const now = Date.now();
      const wfStatus = wasConnInterrupted && run.background
        ? (turnStatus === "failed" ? "failed" : "stopped")
        : turnStatus === "interrupted" ? "stopped" : turnStatus === "failed" ? "failed" : "completed";
      const progress = Array.isArray(run.workflowProgress) ? run.workflowProgress.map((entry) => entry?.type === "workflow_agent" && (entry.state === "progress" || entry.state === "start")
        ? wfStatus === "completed" ? { ...entry, state: "done", ...(Number.isFinite(entry.startedAt) && !Number.isFinite(entry.durationMs) ? { durationMs: Math.max(0, now - entry.startedAt) } : {}) }
          : { ...entry, state: "error", error: wfStatus === "stopped" ? "Stopped before completion" : "Workflow ended before completion", ...(Number.isFinite(entry.startedAt) && !Number.isFinite(entry.durationMs) ? { durationMs: Math.max(0, now - entry.startedAt) } : {}) }
        : entry) : run.workflowProgress;
      return { ...item, workflowRun: { ...run, status: wfStatus, completedAt: run.completedAt ?? now, durationMs: Number.isFinite(run.durationMs) ? run.durationMs : Number.isFinite(run.startedAt) ? Math.max(0, now - run.startedAt) : undefined, ...(progress ? { workflowProgress: progress } : {}) } };
    };
    const turnEndStatus = p.turn.status === "interrupted" ? "interrupted" : (p.turn.status === "failed" || p.turn.error) ? "failed" : "completed";
    let nextInterruptedTurns = state.interruptedTurns;
    if (p.turn?.id) {
      if (p.turn.status === "interrupted" || (p.turn.status === "failed" && !p.turn.error)) {
        if (!state.interruptedTurns?.[id]?.[p.turn.id]) {
          nextInterruptedTurns = { ...state.interruptedTurns, [id]: { ...state.interruptedTurns?.[id], [p.turn.id]: true } };
        }
      } else if (p.turn.status === "completed" && state.interruptedTurns?.[id]?.[p.turn.id]) {
        const copy = { ...state.interruptedTurns[id] };
        delete copy[p.turn.id];
        nextInterruptedTurns = { ...state.interruptedTurns, [id]: copy };
      }
    }
    const curPlan = state.plans?.[id];
    const settledPlan = !newerTurn && Array.isArray(curPlan) && curPlan.some((s) => s?.status === "inProgress" || s?.status === "in_progress")
      ? curPlan.map((s) => s?.status === "inProgress" || s?.status === "in_progress" ? { ...s, status: "pending" } : s)
      : curPlan;
    const settledItems = settled.map(item => {
      const wasConnInterrupted = Boolean(item[connectionInterrupted]);
      const shouldSettleItem = ["inProgress", "running"].includes(item.status) || wasConnInterrupted || cutPlan(item) || cutStreaming(item);
      if ((!item.turnId || item.turnId === p.turn.id) && (shouldSettleItem || (item.workflowRun?.status === "running" && !item.workflowRun.background))) {
        const base = shouldSettleItem ? settleObservedItem(item, turnEndStatus) : item;
        return settleWorkflow(base, turnEndStatus, wasConnInterrupted);
      }
      return item;
    });
    let nextBackgroundStarts = state.backgroundStarts;
    const turnStarts = state.backgroundStarts?.[id];
    if (turnStarts && Object.keys(turnStarts).length) {
      const copy = { ...turnStarts };
      let startsChanged = false;
      for (const item of settledItems) {
        if (item?.type === "commandExecution" && owns(copy, item.id) && TERMINAL_ITEM_STATUS.has(item.status) && !item[connectionInterrupted]) {
          delete copy[item.id];
          startsChanged = true;
        }
      }
      if (startsChanged) {
        nextBackgroundStarts = { ...state.backgroundStarts };
        if (Object.keys(copy).length) nextBackgroundStarts[id] = copy;
        else delete nextBackgroundStarts[id];
      }
    }
    return {
      ...state,
      ...(nextBackgroundStarts !== state.backgroundStarts ? { backgroundStarts: nextBackgroundStarts } : {}),
      ...(settledPlan !== curPlan ? { plans: { ...state.plans, [id]: settledPlan } } : {}),
      ...(nextInterruptedTurns !== state.interruptedTurns ? { interruptedTurns: nextInterruptedTurns } : {}),
      items: { ...state.items, [id]: settledItems },
      active: newerTurn ? state.active : { ...state.active, [id]: null },
      ...(!newerTurn && state.threadStatus?.[id]?.type === "active"
        ? {
            threadStatus: { ...state.threadStatus, [id]: { type: "idle" } },
            ...(state.threads?.[id]?.status?.type === "active" ? { threads: { ...state.threads, [id]: { ...state.threads[id], status: { type: "idle" } } } } : {}),
          }
        : {}),
      activeVersions: newerTurn ? state.activeVersions : nextActiveVersion(state, id),
      // A failed Turn keeps its TurnError on that turn (scroll-messages error
      // item); only an error without a turn identity stays thread-wide.
      turnErrors: p.turn.error && p.turn.id
        ? { ...state.turnErrors, [id]: { ...state.turnErrors?.[id], [p.turn.id]: normalizeTurnError(p.turn.error) } } : state.turnErrors,
      // When a live failure arrived (turnErrorAt), so a later sign-in can settle an auth card ('Signed in again').
      ...(p.turn.error && p.turn.id ? { turnErrorAt: { ...state.turnErrorAt, [id]: { ...state.turnErrorAt?.[id], [p.turn.id]: Date.now() } } } : {}),
      errors: newerTurn ? state.errors : { ...state.errors, [id]: p.turn.error && !p.turn.id ? normalizeTurnError(p.turn.error) : null },
      errorKilledTurn: newerTurn ? state.errorKilledTurn : { ...state.errorKilledTurn, [id]: !!(p.turn.error && !p.turn.id) }, // R4f-error E5: an id-less failed turn/completed ended a running turn (retry-turn-model)
    };
  }
  // ErrorNotification {error, willRetry, threadId, turnId}. willRetry:true is
  // classic Y5 apiRetry: the status row says "Retrying…", never an error card.
  // The DeepSeek bridge adds `retry {attempt, maxRetries}` ("Retrying (n/max)").
  if (e.method === "error") {
    if (p.willRetry === true) {
      if (!state.active?.[id] || (p.turnId && p.turnId !== state.active[id])) return state;
      const count = (value) => Number.isInteger(value) && value > 0 ? value : null;
      // A bridge's codeDesktop {nextAt (ms), action {title, message, label, link}}: OpenCode's retry, which can wait
      // hours for a usage limit, says when it tries again and what fixes it.
      const extra = p.codeDesktop && typeof p.codeDesktop === "object" ? p.codeDesktop : {};
      const action = extra.action && typeof extra.action === "object" ? extra.action : null;
      // display-bugs-20261114 D-07: the turn's messages still streaming are the attempt being retried.
      const retriedTurn = p.turnId || state.active[id] || null;
      const cut = (item) => retriedTurn && item.type === "agentMessage" && item.turnId === retriedTurn && !item[retriedOut]
        && state.itemPhases?.[id]?.[item.id] === "streaming";
      if (items.some(cut)) state = { ...state, items: { ...state.items, [id]: items.map((item) => cut(item) ? { ...item, [retriedOut]: true } : item) } };
      return { ...state, retrying: { ...state.retrying, [id]: { turnId: p.turnId || state.active[id] || null,
        message: p.error?.message || "", codexErrorInfo: p.error?.codexErrorInfo ?? null,
        attempt: count(p.retry?.attempt), maxRetries: count(p.retry?.maxRetries),
        nextAt: Number.isFinite(extra.nextAt) ? extra.nextAt : null,
        action: action ? { title: typeof action.title === "string" ? action.title : null, message: typeof action.message === "string" ? action.message : null,
          label: typeof action.label === "string" ? action.label : null, link: typeof action.link === "string" && /^https?:\/\//i.test(action.link) ? action.link : null } : null } } };
    }
    const error = normalizeTurnError(p.error || {});
    if (p.turnId) return { ...state, retrying: { ...state.retrying, [id]: null },
      turnErrorAt: { ...state.turnErrorAt, [id]: { ...state.turnErrorAt?.[id], [p.turnId]: Date.now() } },
      turnErrors: { ...state.turnErrors, [id]: { ...state.turnErrors?.[id], [p.turnId]: error } } };
    // A thread-wide failure keeps its TurnError shape for the transcript-tail card.
    return { ...state, retrying: { ...state.retrying, [id]: null }, errors: { ...state.errors, [id]: error },
      errorKilledTurn: { ...state.errorKilledTurn, [id]: !!state.active[id] || (!!state.errors?.[id] && state.errorKilledTurn?.[id] === true) } }; // R4f-error E5: c06cf64bb errorKilledTurn (pendingTurn!==null||errorKilledTurn)
  }
  if (e.method === "turn/plan/updated")
    return { ...state, plans: { ...state.plans, [id]: p.plan }, planMarks: { ...state.planMarks, [id]: planMarkFromUpdate(p.turnId, items) } }; // R4i-transcript TR1: the turn box plan mark (c1ebb1aa4 Rt places the plan write)
  if (e.method === "turn/diff/updated")
    return { ...state, diffs: { ...state.diffs, [id]: p.diff } };
  if (e.method === "thread/tokenUsage/updated") {
    const compacted = withCompactionAfter(items, p, state.active[id]);
    return { ...state, usage: { ...state.usage, [id]: p.tokenUsage },
      ...(compacted !== items ? { items: { ...state.items, [id]: compacted } } : {}),
      turnStats: { ...state.turnStats, [id]: updateTurnUsage(state.turnStats?.[id], p, state.active[id]) } };
  }
  if (e.method === "item/started" || e.method === "item/completed") {
    if (p.item.type === "subAgentActivity" && p.item.kind === "started")
      state = linkChild(state, id, p.item.agentThreadId);
    const found = items.findIndex((i) => i.id === p.item.id);
    const next = items.slice();
    // ItemStartedNotification.startedAtMs / ItemCompletedNotification.completedAtMs
    // are lifecycle timestamps on the NOTIFICATION, not on ThreadItem. The
    // running Run-a-command footer counts from startedAtMs (official KE reads
    // the tool call's startedAt, approval-current.js:2909-2914), so it is kept
    // as a local observation and never sent back to Codex.
    // A thought ends at its first completion: the DeepSeek bridge closes it at
    // the block end and completes it again when the whole step commits, which
    // must not stretch "Thought for Ns". A restart (item/started) reopens it.
    const thought = p.item.type === "reasoning";
    const lifecycle = e.method === "item/started"
      ? (Number.isFinite(p.startedAtMs) ? { startedAtMs: p.startedAtMs } : {})
      : (Number.isFinite(p.completedAtMs) && !(thought && Number.isFinite(items[found]?.completedAtMs)) ? { completedAtMs: p.completedAtMs } : {});
    const resolvedTurnId = p.turnId || state.active[id] || items[found]?.turnId;
    const item = { ...p.item, ...lifecycle, ...(p.item.type === "contextCompaction" ? { status: e.method === "item/started" ? "inProgress" : (p.item.status || (p.item.error ? "failed" : "completed")) } : {}), ...(resolvedTurnId ? { turnId: resolvedTurnId } : {}) };
    // A compaction remembers how full the context was when it started (the session's last thread/tokenUsage), so its
    // marker can say what it saved once the core re-sends the usage (withCompactionAfter). A local observation only.
    if (p.item.type === "contextCompaction" && e.method === "item/started" && !Number.isFinite(items[found]?.preTokens)) {
      const before = contextTokens(state.usage[id]);
      if (before > 0) item.preTokens = before;
    }
    if (found < 0) next.push(item);
    else next[found] = { ...next[found], ...item,
      // P1-7: a core may announce a running item again when its arguments arrive (item/started under the same id): the
      // output streamed so far stays when that announcement carries none.
      ...(e.method === "item/started" && item.type === "commandExecution" && !item.aggregatedOutput && typeof next[found].aggregatedOutput === "string" && next[found].aggregatedOutput ? { aggregatedOutput: next[found].aggregatedOutput } : {}) };
    if (thought && e.method === "item/started") delete next[found < 0 ? next.length - 1 : found].completedAtMs;
    delete next[found < 0 ? next.length - 1 : found][connectionInterrupted];
    delete next[found < 0 ? next.length - 1 : found][connectionInterruptedAt];
    // D-07: a retried message that restarts or completes under its own id goes on; a new one replaces the cut attempt.
    delete next[found < 0 ? next.length - 1 : found][retriedOut];
    if (e.method === "item/completed") delete next[found < 0 ? next.length - 1 : found][deltaOnlyFields];
    const shown = found < 0 && p.item.type === "agentMessage" ? withoutRetriedOut(next, item.turnId) : next;
    let backgroundStarts=state.backgroundStarts;
    if(p.item.type==='commandExecution'){
      const starts={...state.backgroundStarts?.[id]};
      if(e.method==='item/started'&&p.item.processId)starts[p.item.id]={processId:p.item.processId,connectionId:state.approvalConnectionId};
      else delete starts[p.item.id];
      backgroundStarts={...state.backgroundStarts,[id]:starts};
    }
    return { ...state, items: { ...state.items, [id]: shown },
      backgroundStarts,
      ...(e.method === "item/completed" && p.item.type === "plan" && typeof p.item.text === "string" && p.item.text
        ? { planDocs: withPlanDocument(state.planDocs, id, p.item) } : {}),
      itemPhases: observeItemPhase(state, id, p.item.id, e.method === "item/completed" ? "completed" : "streaming") };
  }
  if (e.method === "item/reasoning/summaryPartAdded") {
    const at = items.findIndex((i) => i.id === p.itemId);
    const sectioned = at < 0 ? null : withSummarySection(items[at], p.summaryIndex);
    if (!sectioned || sectioned === items[at]) return state;
    const next = items.slice();
    next[at] = sectioned;
    return { ...state, items: { ...state.items, [id]: next } };
  }
  // TerminalInteractionNotification {threadId, turnId, itemId, processId, stdin}: Codex typed into, or (empty stdin) waited
  // on, a running unified-exec process. Typed input joins the command item's terminalInputs ('Sent input' lines); a wait
  // marks the item so the status row reads 'Waiting for <command>' until something else happens (Codex tui
  // chatwidget/command_lifecycle.rs: 'Interacted with background terminal' / 'Waiting for background terminal').
  if (e.method === "item/commandExecution/terminalInteraction") {
    const at = items.findIndex((i) => i.id === p.itemId);
    if (at < 0 || typeof p.stdin !== "string") return state;
    const next = items.slice(), item = { ...clearDisconnectMark(items[at]) };
    if (p.stdin) {
      item.terminalInputs = [...(Array.isArray(item.terminalInputs) ? item.terminalInputs : []), p.stdin].slice(-50);
      delete item.terminalWaitingAt;
    } else item.terminalWaitingAt = Date.now();
    next[at] = item;
    return { ...state, items: { ...state.items, [id]: next } };
  }
  // PlanDeltaNotification {threadId, turnId, itemId, delta} (EXPERIMENTAL): the
  // proposed plan streams into the plan item's text like an answer does (codex
  // TUI on_plan_delta). item/completed's PlanItem.text replaces it, since Codex
  // warns the deltas may not add up to the completed plan.
  const planDelta = e.method === "item/plan/delta";
  const field =
    e.method === "item/agentMessage/delta" || planDelta
      ? "text"
      : e.method === "item/commandExecution/outputDelta"
        ? "aggregatedOutput"
        : e.method === "item/reasoning/summaryTextDelta"
          ? "reasoningText"
          // Raw reasoning (ReasoningTextDeltaNotification): shown only while there is no summary (reasoningText()).
          : e.method === "item/reasoning/textDelta"
            ? "rawReasoningText"
            : null;
  if (field) {
    // D-07: a new message's first delta (no item/started yet) replaces the turn's cut attempt too.
    let next = items.slice();
    let at = next.findIndex((i) => i.id === p.itemId);
    if (at < 0 && field === "text" && !planDelta) next = withoutRetriedOut(next, p.turnId || state.active[id]);
    if (at < 0) {
      at = next.length;
      const resolvedTurnId = p.turnId || state.active[id];
      next.push({
        id: p.itemId,
        [deltaOnlyFields]: [field],
        ...(resolvedTurnId ? { turnId: resolvedTurnId } : {}),
        type:
          planDelta
            ? "plan"
            : field === "text"
            ? "agentMessage"
            : field === "reasoningText" || field === "rawReasoningText"
              ? "reasoning"
              : "commandExecution",
      });
    }
    if (field === "reasoningText") next[at] = withSummarySection(next[at], p.summaryIndex);
    const nextValue = field === "aggregatedOutput"
      ? appendBoundedOutput(next[at][field], p.delta)
      : (next[at][field] || "") + p.delta;
    next[at] = { ...clearDisconnectMark(next[at]), [field]: nextValue };
    delete next[at][retriedOut];
    // Output arrived: a wait on this process (terminalInteraction with empty stdin) is over.
    if (field === "aggregatedOutput" && next[at].terminalWaitingAt) delete next[at].terminalWaitingAt;
    const itemPhases = observeItemPhase(state, id, p.itemId, state.itemPhases?.[id]?.[p.itemId] === "completed" ? "completed" : "streaming");
    return { ...state, items: { ...state.items, [id]: next },
      ...(itemPhases !== state.itemPhases ? { itemPhases } : null) };
  }
  return state;
}
// The latest turn of a thread failed and nothing newer runs: the sidebar's
// "Needs input" bucket keeps its pre-0.2.94 meaning for failed turns.
export function latestTurnError(state, threadId) {
  const errors = state?.turnErrors?.[threadId];
  if (!errors || state.active?.[threadId]) return null;
  const items = state.items?.[threadId] || [];
  for (let index = items.length - 1; index >= 0; index--)
    if (items[index]?.turnId) return errors[items[index].turnId] || null;
  return null;
}
// W14-code r5 cleanup R5DC-05: the unused userText export is gone (no caller, not even a test).
