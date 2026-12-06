// Native 0.1 Turn Plan model (zero 0.2 generated slice imports).
// Derives the turn plan (task list), wrap-up box, and settled wrap-up receipts from ccd_turn
// (update_plan / wrap_up) calls in the transcript.
import { isTodoTool, markPlanSuperseded } from "./generic-tool-model.mjs";

export const UPDATE_PLAN_TOOL = "mcp__ccd_turn__update_plan";
export const WRAP_UP_TOOL = "mcp__ccd_turn__wrap_up";

export const EMPTY_TURN_TAIL = Object.freeze({
  plan: null,
  planBeforeWrapUp: null,
  wrapUp: null,
  receipt: null,
  running: false,
  planCutShort: false,
});

const SERVER = "code_desktop";
const OFFICIAL = { update_plan: UPDATE_PLAN_TOOL, wrap_up: WRAP_UP_TOOL };
const str = (value) => (typeof value === "string" ? value : "");
const record = (value) => value && typeof value === "object" && !Array.isArray(value);

/** The ccd_turn tool an item calls ("update_plan" | "wrap_up"), or null. */
export function turnToolOf(item) {
  if (!item || (item.type !== "mcpToolCall" && item.type !== "dynamicToolCall")) return null;
  const server = str(item.server) || str(item.namespace);
  let tool = str(item.tool) || str(item.name);
  if (server !== SERVER && server !== `mcp__${SERVER}`) {
    if (server) return null;
    if (tool.startsWith(`mcp__${SERVER}__`)) tool = tool.slice(`mcp__${SERVER}__`.length);
    else if (tool.startsWith(`${SERVER}_`)) tool = tool.slice(SERVER.length + 1);
    else return null;
  }
  return Object.hasOwn(OFFICIAL, tool) ? tool : null;
}

/** The call's input object (JSON strings are parsed). */
export function toolArgs(item) {
  let args = item?.arguments ?? item?.input;
  if (typeof args === "string") { try { args = JSON.parse(args); } catch { args = null; } }
  return record(args) ? args : {};
}

const failedCall = (item) => item?.status === "failed" || item?.status === "declined" || item?.result?.isError === true || !!item?.error || item?.success === false;
const finished = (item) => failedCall(item) || item?.status === "completed" || (item?.result !== undefined && item?.result !== null);

const resultText = (item) => {
  const parts = Array.isArray(item?.result?.content) ? item.result.content : Array.isArray(item?.contentItems) ? item.contentItems : [];
  const text = parts.filter((part) => typeof part?.text === "string").map((part) => part.text).join("\n");
  return text || str(item?.error?.message) || str(item?.aggregatedOutput);
};

const userText = (item) => (Array.isArray(item?.content) ? item.content : [])
  .filter((part) => part?.type === "text" && typeof part.text === "string")
  .map((part) => ({ type: "text", text: part.text }));

const TOOL_ITEMS = new Set(["commandExecution", "fileChange", "mcpToolCall", "dynamicToolCall", "webSearch", "collabAgentToolCall", "imageView", "imageGeneration", "computerUse", "sleep"]);

/** Legacy wrap_up calls that carry plain summary text with no structured next actions. */
export function legacyWrapUpText(args) {
  if (!record(args)) return undefined;
  if (typeof args.summary === "string" && args.summary.trim() && !Array.isArray(args.next_actions) && !Array.isArray(args.actions)) {
    return args.summary.trim();
  }
  return undefined;
}

function normalizeStepStatus(value) {
  if (value === "completed" || value === "done") return "completed";
  if (value === "in_progress" || value === "inProgress" || value === "running") return "in_progress";
  return "pending";
}

function applyPlanUpdate(current, args) {
  if (!record(args)) return current;
  if (Array.isArray(args.items)) {
    const items = args.items
      .filter((entry) => entry && typeof entry === "object" && (typeof entry.content === "string" || typeof entry.title === "string" || typeof entry.step === "string"))
      .map((entry, index) => ({
        id: str(entry.id) || `step-${index + 1}`,
        content: str(entry.content || entry.title || entry.step).trim(),
        status: normalizeStepStatus(entry.status),
      }))
      .filter((entry) => entry.content);
    return items.length ? { items, explanation: str(args.explanation).trim() || null } : current;
  }
  if (!current || !Array.isArray(current.items)) return current;
  const items = current.items.map((step) => ({ ...step }));
  const doneIds = new Set(Array.isArray(args.done) ? args.done.map(String) : typeof args.done === "string" ? [args.done] : []);
  const startId = typeof args.start === "string" ? args.start : null;
  if (args.advance === true) {
    const activeIndex = items.findIndex((step) => step.status === "in_progress");
    if (activeIndex >= 0) {
      items[activeIndex].status = "completed";
      if (items[activeIndex + 1] && items[activeIndex + 1].status === "pending") items[activeIndex + 1].status = "in_progress";
    } else {
      const next = items.find((step) => step.status === "pending");
      if (next) next.status = "in_progress";
    }
  }
  for (const step of items) {
    if (doneIds.has(step.id)) step.status = "completed";
    if (startId && step.id === startId) step.status = "in_progress";
  }
  return { ...current, items };
}

function parseWrapUp(callId, args) {
  if (!record(args)) return null;
  const summary = str(args.summary || args.headline || args.title).trim();
  const rawActions = Array.isArray(args.next_actions) ? args.next_actions : Array.isArray(args.actions) ? args.actions : [];
  const actions = rawActions
    .filter((entry) => record(entry) && (typeof entry.label === "string" || typeof entry.title === "string" || typeof entry.id === "string"))
    .map((entry, index) => ({
      id: str(entry.id) || `action-${index + 1}`,
      label: str(entry.label || entry.title || entry.id).trim(),
      kind: str(entry.kind || entry.action || "prompt"),
      prompt: str(entry.prompt || entry.message).trim() || undefined,
    }));
  if (!summary && actions.length === 0) return null;
  return { callId, summary, actions, status: str(args.status) || "done" };
}

/** Convert host items into lightweight SDK-shaped messages for turn-tail derivation. */
export function turnMessages(items, { activeTurnId = null, turnErrors = null, agentLifecycle = null } = {}) {
  const list = Array.isArray(items) ? items : [];
  const messages = [], runningAgents = new Set();
  let turn, open = false;
  const close = () => {
    if (!open) return;
    open = false;
    if (!turn || turn === activeTurnId) return;
    const error = !!turnErrors?.[turn];
    messages.push({ type: "result", uuid: `result:${turn}`, subtype: error ? "error_during_execution" : "success", is_error: error, num_turns: 1 });
  };
  for (const item of list) {
    if (!item || typeof item !== "object" || item.localCommand || item.workflowRun) continue;
    const turnId = item.turnId ?? null;
    if (!open || turnId !== turn) { close(); turn = turnId; open = true; }
    const id = str(item.id);
    if (item.type === "userMessage") {
      messages.push({ type: "user", uuid: id, message: { role: "user", content: userText(item) } });
      continue;
    }
    if (item.type === "agentMessage") {
      if (str(item.text)) messages.push({ type: "assistant", uuid: id, message: { id, model: "host", role: "assistant", content: [{ type: "text", text: item.text }], stop_reason: null } });
      continue;
    }
    if (item.type === "contextCompaction") {
      if (item.status !== "inProgress") messages.push({ type: "system", subtype: "compact_boundary", uuid: id, compact_metadata: Number.isFinite(item.preTokens) ? { pre_tokens: item.preTokens } : {} });
      continue;
    }
    if (!TOOL_ITEMS.has(item.type)) continue;
    const turnTool = turnToolOf(item);
    const name = turnTool ? OFFICIAL[turnTool] : (str(item.tool) || str(item.name) || item.type);
    messages.push({ type: "assistant", uuid: `${id}:use`, message: { id: `${id}:use`, model: "host", role: "assistant", stop_reason: "tool_use",
      content: [{ type: "tool_use", id, name, input: toolArgs(item) }] } });
    if (finished(item)) messages.push({ type: "user", uuid: `${id}:result`, message: { role: "user", content: [{ type: "tool_result", tool_use_id: id, is_error: failedCall(item), content: resultText(item) }] } });
    if (item.type === "collabAgentToolCall" && item.tool === "spawnAgent") {
      const agents = [...(item.receiverThreadIds || []), ...Object.keys(item.agentsStates || {})];
      if (agents.some((agent) => agentLifecycle?.[agent]?.status === "running")) runningAgents.add(id);
    }
  }
  close();
  return { messages, runningAgents };
}

/** Derive the latest turn's plan & wrap-up tail from host transcript items. */
export function codeTurnTail({ items, latestPromptId = null, activeTurnId = null, turnErrors = null, interruptedTurns = null } = {}) {
  const list = Array.isArray(items) ? items : [];
  if (list.length === 0) return EMPTY_TURN_TAIL;
  let startIndex = 0;
  if (latestPromptId) {
    const found = list.findIndex((item) => item?.type === "userMessage" && item.id === latestPromptId);
    if (found >= 0) startIndex = found;
  } else {
    for (let i = list.length - 1; i >= 0; i -= 1) {
      if (list[i]?.type === "userMessage") { startIndex = i; break; }
    }
  }
  const slice = list.slice(startIndex);
  let plan = null;
  let planBeforeWrapUp = null;
  let wrapUp = null;
  for (const item of slice) {
    const tool = turnToolOf(item);
    if (tool) {
      if (failedCall(item)) continue;
      const args = toolArgs(item);
      if (tool === "update_plan") {
        plan = applyPlanUpdate(plan, args);
      } else if (tool === "wrap_up") {
        const parsed = parseWrapUp(str(item.id), args);
        if (parsed) {
          if (plan && !planBeforeWrapUp) planBeforeWrapUp = plan;
          if (plan) plan = { ...plan, items: plan.items.map((step) => ({ ...step, status: "completed" })) };
          wrapUp = parsed;
        }
      }
      continue;
    }
    if (isTodoTool(item) && !failedCall(item)) {
      const args = toolArgs(item);
      const rawSteps = Array.isArray(args.steps) ? args.steps : Array.isArray(args.todos) ? args.todos : Array.isArray(args.items) ? args.items : null;
      if (rawSteps) plan = applyPlanUpdate(plan, { items: rawSteps, explanation: args.explanation });
    }
  }
  const turnId = slice.at(-1)?.turnId ?? null;
  const running = !!activeTurnId && activeTurnId === turnId;
  const failed = !!(turnId && turnErrors?.[turnId]);
  const interrupted = !!(
    (turnId && interruptedTurns?.[turnId]) ||
    slice.some((item) => item?.status === "interrupted")
  );
  if (!running && !failed && !interrupted && plan?.items?.length) {
    const inProgress = plan.items.filter((step) => step.status === "in_progress");
    const pending = plan.items.filter((step) => step.status === "pending");
    if (inProgress.length === 1 && pending.length === 0 && plan.items.at(-1)?.status === "in_progress") {
      plan = { ...plan, items: plan.items.map((step) => ({ ...step, status: "completed" })) };
    }
  }
  if (!plan && !wrapUp) return EMPTY_TURN_TAIL;
  const planCutShort = Boolean(!running && !wrapUp && plan?.items?.length && (failed || interrupted));
  return { plan, planBeforeWrapUp, wrapUp, receipt: wrapUp, running, planCutShort };
}

/** Map of promptId → settled wrap-up receipt from the turn immediately before that prompt. */
export function settledWrapUps(items, { dismissed = null } = {}) {
  const list = Array.isArray(items) ? items : [];
  const out = new Map();
  let lastWrapUp = null;
  for (const item of list) {
    if (item?.type === "userMessage" && item.id) {
      if (lastWrapUp && !(lastWrapUp.callId && dismissed?.has?.(lastWrapUp.callId))) {
        out.set(item.id, lastWrapUp);
      }
      lastWrapUp = null;
      continue;
    }
    if (turnToolOf(item) === "wrap_up" && !failedCall(item)) {
      const parsed = parseWrapUp(str(item.id), toolArgs(item));
      if (parsed) lastWrapUp = parsed;
    }
  }
  return out;
}

export function promptRowOf(item) {
  return { id: str(item?.id), author: "user", items: userText(item).map((part, index) => ({ kind: "text", id: `${str(item?.id)}-t${index}`, text: part.text })) };
}

/** Remove ccd_turn update_plan/wrap_up tool rows and insert settled wrap-up receipts before answering prompts. */
export function withTurnBoxRows(items, settled = null) {
  const list = Array.isArray(items) ? items : [];
  if (!list.some((item) => turnToolOf(item)) && !(settled?.size > 0)) return list;
  // Any todo_write / TodoWrite / update_steps followed by a non-failed update_plan or wrap_up is superseded:
  // mark it before stripping the ccd_turn call so its checklist stops spinning stale `in_progress` steps.
  let lastTurnToolIdx = -1;
  for (let i = list.length - 1; i >= 0; i--) {
    const tool = turnToolOf(list[i]);
    if ((tool === "update_plan" || tool === "wrap_up") && !failedCall(list[i])) {
      lastTurnToolIdx = i;
      break;
    }
  }
  const out = [];
  for (let i = 0; i < list.length; i++) {
    const item = list[i];
    const tool = turnToolOf(item);
    if (tool === "update_plan") continue;
    if (tool === "wrap_up") {
      const text = legacyWrapUpText(toolArgs(item));
      if (text !== undefined) out.push({ id: `${item.id}-wrap`, type: "agentMessage", text, turnId: item.turnId });
      continue;
    }
    const receipt = item?.type === "userMessage" ? settled?.get(item.id) : undefined;
    if (receipt !== undefined) out.push({ id: `turn-box-${item.id}`, turnId: item.turnId, settledTurnBox: { wrapUp: receipt, promptRow: promptRowOf(item) } });
    if (i < lastTurnToolIdx && isTodoTool(item)) {
      out.push(markPlanSuperseded(item));
      continue;
    }
    out.push(item);
  }
  return out;
}
