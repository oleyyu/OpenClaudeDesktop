// turn-plan: the Code session's turn tail (task list card, next-step box, settled wrap-ups) from the ccd_turn calls in the
// transcript — the app tools of electron/agent-tools/turn-plan.mjs, Claude Desktop 2.42304.0's mcp__ccd_turn__update_plan
// and mcp__ccd_turn__wrap_up.
//
// The derivation is the original: c1ebb1aa4 Rt (generated/turn-plan/turn-tail.mjs deriveTurnTail) reads the session's
// SDK messages for the latest prompt — the newest update_plan items call is the plan, later advance / done / start calls
// apply over it, an errored call is skipped, a wrap_up after the plan checks every step off and keeps the list it had
// (planBeforeWrapUp), a turn that ended cleanly with only its last step in progress completes it (Mt), and the newest
// settling wrap_up is the box's wrapUp / receipt — and c1ebb1aa4 Ft / It give the settled wrap-ups of earlier turns.
// What differs is only the input: the host's transcript is Codex-protocol items, so turnMessages() writes them as the SDK
// messages Rt reads (the official desktop reads the CLI's own):
//   userMessage       {type:"user", uuid:item.id, message:{content:[text…]}}     (latestPromptId is its id)
//   agentMessage      an assistant message with its text (stamped: message id and model)
//   a tool call       an assistant tool_use (update_plan / wrap_up under their official mcp__ccd_turn__ names, with the
//                     call's arguments as input) and, once it finished, the user tool_result (is_error when it failed)
//   contextCompaction a system compact_boundary
//   a turn's end      a result message (success, or error_during_execution when the turn failed) after its items; the
//                     running turn has none
// Running agents (Rt's r): the spawnAgent calls whose agents still run.
import { EMPTY_TURN_TAIL, deriveTurnTail, wrapUpReceipt, wrapUpsByPrompt } from "./generated/turn-plan/turn-tail.mjs";
import { UPDATE_PLAN_TOOL, WRAP_UP_TOOL, legacyWrapUpText, parseWrapUp } from "./generated/turn-plan/plan-update.mjs";
import { sdkToolName } from "./transcript-sdk-tools.mjs";
import { connectionInterrupted, planSuperseded } from "./item-observation.mjs";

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
/** The call's input (an object; a JSON string is read). */
export function toolArgs(item) {
  let args = item?.arguments ?? item?.input;
  if (typeof args === "string") { try { args = JSON.parse(args); } catch { args = null; } }
  return record(args) ? args : {};
}
const failedCall = (item) => item?.status === "failed" || item?.status === "declined" || item?.result?.isError === true || !!item?.error || item?.success === false;
const finished = (item) => failedCall(item) || item?.status === "completed" || item?.result !== undefined && item?.result !== null;
const resultText = (item) => {
  const parts = Array.isArray(item?.result?.content) ? item.result.content : Array.isArray(item?.contentItems) ? item.contentItems : [];
  const text = parts.filter((part) => typeof part?.text === "string").map((part) => part.text).join("\n");
  return text || str(item?.error?.message) || str(item?.aggregatedOutput);
};
const userText = (item) => (Array.isArray(item?.content) ? item.content : []).filter((part) => part?.type === "text" && typeof part.text === "string").map((part) => ({ type: "text", text: part.text }));
// The name an SDK tool_use carries for a host tool item: the one mapping every transcript reader shares
// (transcript-sdk-tools.mjs: Bash, Read, Edit, TodoWrite, mcp__<server>__<tool>, …); Rt reads update_plan / wrap_up
// under their official mcp__ccd_turn__ names and the todo tools (TodoWrite / TaskCreate / TaskUpdate) by theirs.
const toolName = (item) => {
  const turn = turnToolOf(item);
  if (turn) return OFFICIAL[turn];
  return sdkToolName(item) ?? item.type;
};
// shared-52 mG: the CLI's interrupt texts (c06cf64bb Ff reads a user message carrying one as the user's stop).
const INTERRUPTED_FOR_TOOL_USE = "[Request interrupted by user for tool use]";
const TOOL_ITEMS = new Set(["commandExecution", "fileChange", "mcpToolCall", "dynamicToolCall", "webSearch", "collabAgentToolCall", "imageView", "imageGeneration", "computerUse", "sleep"]);
const NON_COMPLETE_COMPACTION = new Set(["inProgress", "running", "failed", "interrupted", "cancelled", "canceled", "stopped"]);

/**
 * The host transcript as the SDK messages c1ebb1aa4 Rt / Ft read: {messages, runningAgents}.
 *   activeTurnId     the running turn (state.active[id]): it has no result message yet
 *   turnErrors       state.turnErrors[id] (turnId → TurnError): a failed turn's result is error_during_execution
 *   interruptedTurns state.interruptedTurns[id] (turnId → true): turns interrupted/disconnected without a streaming item
 *   agentLifecycle   state.agentLifecycle (agent thread → {status})
 */
export function turnMessages(items, { activeTurnId = null, turnErrors = null, interruptedTurns = null, agentLifecycle = null } = {}) {
  const list = Array.isArray(items) ? items : [];
  const messages = [], runningAgents = new Set();
  let turn, open = false, interrupted = false, turnFailed = false;
  const close = () => {
    if (!open) return;
    open = false;
    if (!turn || turn === activeTurnId) return;
    if (interruptedTurns?.[turn] && !interrupted) markInterrupted(`turn:${turn}`);
    const error = !!turnErrors?.[turn] || interrupted || turnFailed;
    messages.push({ type: "result", uuid: `result:${turn}`, subtype: error ? "error_during_execution" : "success", is_error: error, num_turns: 1 });
  };
  const markInterrupted = (itemId) => {
    if (!interrupted) messages.push({ type: "user", uuid: `${itemId}:interrupt`, message: { role: "user", content: [{ type: "text", text: INTERRUPTED_FOR_TOOL_USE }] } });
    interrupted = true;
  };
  for (const item of list) {
    if (!item || typeof item !== "object" || item.localCommand || item.workflowRun) continue;
    const turnId = item.turnId ?? null;
    if (!open || turnId !== turn) { close(); turn = turnId; open = true; interrupted = false; turnFailed = false; }
    const id = str(item.id);
    const itemInterrupted = item.status === "interrupted" || item[connectionInterrupted] === true;
    if (item.type === "userMessage") {
      messages.push({ type: "user", uuid: id, message: { role: "user", content: userText(item) } });
      continue;
    }
    if (item.type === "agentMessage") {
      if (str(item.text)) messages.push({ type: "assistant", uuid: id, message: { id, model: "host", role: "assistant", content: [{ type: "text", text: item.text }], stop_reason: null } });
      if (itemInterrupted) markInterrupted(id);
      continue;
    }
    if (item.type === "contextCompaction") {
      if (!NON_COMPLETE_COMPACTION.has(item.status) && !itemInterrupted) messages.push({ type: "system", subtype: "compact_boundary", uuid: id, compact_metadata: Number.isFinite(item.preTokens) ? { pre_tokens: item.preTokens } : {} });
      if (itemInterrupted || ["cancelled", "canceled", "stopped"].includes(item.status)) markInterrupted(id);
      else if (item.status === "failed") turnFailed = true;
      continue;
    }
    if (!TOOL_ITEMS.has(item.type)) {
      if (itemInterrupted) markInterrupted(id);
      continue;
    }
    messages.push({ type: "assistant", uuid: `${id}:use`, message: { id: `${id}:use`, model: "host", role: "assistant", stop_reason: "tool_use",
      content: [{ type: "tool_use", id, name: toolName(item), input: toolArgs(item) }] } });
    if (itemInterrupted && !failedCall(item)) {
      messages.push({ type: "user", uuid: `${id}:result`, message: { role: "user", content: [{ type: "tool_result", tool_use_id: id, is_error: true, content: INTERRUPTED_FOR_TOOL_USE }] } });
      markInterrupted(id);
    } else if (finished(item)) messages.push({ type: "user", uuid: `${id}:result`, message: { role: "user", content: [{ type: "tool_result", tool_use_id: id, is_error: failedCall(item), content: resultText(item) }] } });
    if (item.type === "collabAgentToolCall" && item.tool === "spawnAgent") {
      const agents = [...(item.receiverThreadIds || []), ...Object.keys(item.agentsStates || {})];
      if (agents.some((agent) => agentLifecycle?.[agent]?.status === "running")) runningAgents.add(id);
    }
  }
  close();
  return { messages, runningAgents };
}

/**
 * The session's todo list when its newest plan write is a core's own todo tool, else null: Rt's `taskTodos`.
 */
export function taskTodosOf(items, { ignoreWrapUp = false } = {}) {
  const list = Array.isArray(items) ? items : [];
  for (let index = list.length - 1; index >= 0; index--) {
    const item = list[index];
    if (!item || typeof item !== "object") continue;
    const turnTool = turnToolOf(item);
    if (turnTool && (!ignoreWrapUp || turnTool === "update_plan")) return null;
    if (!TOOL_ITEMS.has(item.type) || sdkToolName(item) !== "TodoWrite" || failedCall(item)) continue;
    const args = toolArgs(item);
    const todos = Array.isArray(args.todos) ? args.todos : Array.isArray(args.steps) ? args.steps : [];
    const out = [];
    todos.forEach((todo, position) => {
      if (!record(todo)) return;
      const base = str(todo.content) || str(todo.title) || str(todo.description) || str(todo.text) || str(todo.step);
      if (!base) return;
      const content = todo.status === "failed" && !base.startsWith("[failed]") ? `[failed] ${base}` : base;
      const status = ["completed", "done", "skipped", "failed", "cancelled", "canceled"].includes(todo.status) ? "completed"
        : todo.status === "in_progress" || todo.status === "inProgress" ? "in_progress" : "pending";
      const activeForm = str(todo.activeForm);
      out.push({ id: str(todo.id) || `todo-${position}`, content, status,
        ...(activeForm ? { activeForm } : {}) });
    });
    return out;
  }
  return null;
}

/** N_ (c1ebb1aa4 Wt → Ut → Rt) over the host transcript: update_plan or taskTodosOf branch. */
export function codeTurnTail({ items, latestPromptId, activeTurnId = null, turnErrors = null, interruptedTurns = null, agentLifecycle = null } = {}) {
  const list = Array.isArray(items) ? items : [];
  if (list.length === 0) return EMPTY_TURN_TAIL;
  const { messages, runningAgents } = turnMessages(list, { activeTurnId, turnErrors, interruptedTurns, agentLifecycle });
  if (messages.length === 0) return EMPTY_TURN_TAIL;
  const todos = taskTodosOf(list, { ignoreWrapUp: true });
  const tail = deriveTurnTail(messages, latestPromptId, todos ?? undefined, runningAgents);
  const latestIndex = latestPromptId ? messages.findIndex((msg) => msg.type === "user" && msg.uuid === latestPromptId) : -1;
  const turnMsgs = latestIndex >= 0 ? messages.slice(latestIndex) : messages;
  const interrupted = turnMsgs.some((msg) => msg.type === "user" && (msg.message?.content || []).some((b) => b?.text === INTERRUPTED_FOR_TOOL_USE));
  const lastResult = [...turnMsgs].reverse().find((msg) => msg.type === "result");
  const cleanEnd = Boolean(lastResult && !lastResult.is_error);
  const cut = interrupted || Boolean(lastResult?.is_error);
  if (todos === null) {
    if (cut && !cleanEnd && !tail.planCutShort && !tail.wrapUp && Array.isArray(tail.plan) && tail.plan.some((s) => s.status !== "completed")) {
      return { ...tail, planCutShort: true };
    }
    return tail;
  }
  let next = tail;
  const erroredToolIds = new Set();
  for (const msg of messages) {
    if (msg.type !== "user") continue;
    for (const block of msg.message?.content || []) {
      if (block?.type === "tool_result" && block.is_error === true && block.tool_use_id) erroredToolIds.add(block.tool_use_id);
    }
  }
  const hasWrapUp = turnMsgs.some((msg) => msg.type === "assistant" && (msg.message?.content || []).some((b) => b?.type === "tool_use" && b.name === WRAP_UP_TOOL));
  if (hasWrapUp && !next.wrapUp) {
    const official = deriveTurnTail(messages, latestPromptId, undefined, runningAgents);
    if (official.wrapUp) {
      next = {
        ...next,
        wrapUp: official.wrapUp,
        wrapUpCallId: official.wrapUpCallId,
        wrapUpReceipt: official.wrapUpReceipt,
        closingMessageFollows: official.closingMessageFollows,
        workedWithoutWrapUp: official.workedWithoutWrapUp,
      };
    }
  }
  const lastTodoIdx = messages.findLastIndex((msg) => msg.type === "assistant"
    && (msg.message?.content || []).some((b) => b?.type === "tool_use" && b.name === "TodoWrite" && !erroredToolIds.has(b.id)));
  const wrapUpIdx = lastTodoIdx >= 0
    ? messages.findLastIndex((msg, idx) => idx > lastTodoIdx && msg.type === "assistant"
        && (msg.message?.content || []).some((b) => b?.type === "tool_use" && b.name === WRAP_UP_TOOL && !erroredToolIds.has(b.id)
          && parseWrapUp(b.input && typeof b.input === "object" ? b.input : {}) !== null))
    : -1;
  const agentRunningBeforeWrapUp = wrapUpIdx >= 0 && runningAgents.size > 0
    && messages.slice(0, wrapUpIdx).some((msg) => msg.type === "assistant"
      && (msg.message?.content || []).some((b) => b?.type === "tool_use" && runningAgents.has(b.id)));
  const wrapAfterPlan = lastTodoIdx >= 0 && wrapUpIdx > lastTodoIdx && !agentRunningBeforeWrapUp;
  if (wrapAfterPlan && Array.isArray(next.plan)) {
    next = {
      ...next,
      planBeforeWrapUp: next.plan,
      plan: next.plan.map((s) => ({ ...s, status: "completed" })),
    };
  }
  const resultsAfterPlan = lastTodoIdx >= 0 ? messages.slice(lastTodoIdx + 1).filter((msg) => msg.type === "result") : [];
  const hadCleanEndAfterPlan = resultsAfterPlan.some((msg) => !msg.is_error);
  const allCleanAfterPlan = resultsAfterPlan.length > 0 && resultsAfterPlan.every((msg) => !msg.is_error);
  if (!wrapAfterPlan && cut && !cleanEnd && !hadCleanEndAfterPlan && Array.isArray(next.plan) && next.plan.some((s) => s.status !== "completed")) {
    next = { ...next, planCutShort: true };
  } else if (!wrapAfterPlan && (cleanEnd || allCleanAfterPlan) && runningAgents.size === 0 && Array.isArray(next.plan) && next.plan.some((s) => s.status === "in_progress") && !next.plan.some((s) => s.status === "pending")) {
    next = { ...next, plan: next.plan.map((s) => s.status === "in_progress" ? { ...s, status: "completed" } : s) };
  }
  return next;
}

/**
 * c1ebb1aa4 Lt: prompt id → the receipt (It) of the wrap_up that settled the turn before that prompt, for every prompt
 * row (the host's userMessage items), unless its call was dismissed (G: dismissed wrap-up call ids).
 */
export function settledWrapUps(items, { activeTurnId = null, turnErrors = null, dismissed = null } = {}) {
  const list = Array.isArray(items) ? items : [];
  const prompts = new Set(list.filter((item) => item?.type === "userMessage" && item.id).map((item) => item.id));
  const out = new Map();
  if (prompts.size === 0) return out;
  const { messages } = turnMessages(list, { activeTurnId, turnErrors });
  for (const [prompt, found] of wrapUpsByPrompt(messages, (uuid) => prompts.has(uuid), false)) {
    const receipt = wrapUpReceipt(found);
    if (prompt !== null && receipt !== null && !(found.callId !== null && dismissed?.has?.(found.callId))) out.set(prompt, receipt);
  }
  return out;
}

/** A prompt item as the transcript row c96d752d0 AL reads ({id, author:"user", items:[{kind:"text", id, text}]}). */
export function promptRowOf(item) {
  return { id: str(item?.id), author: "user", items: userText(item).map((part, index) => ({ kind: "text", id: `${str(item?.id)}-t${index}`, text: part.text })) };
}

/**
 * The Code transcript's rows with the ccd_turn calls taken out (c06cf64bb: update_plan draws no row, wrap_up none either
 * unless an old-style call's text — Vr = cb27dab29 Me — shows as text), and each settled wrap-up's receipt row in front
 * of the prompt row that answered it (c96d752d0 `settledTurnBox`, rendered by generated SettledTurnBox).
 *   settled   settledWrapUps(...)  (prompt id → receipt); the row carries the prompt row the receipt quotes (AL).
 */
// WeakMap cache so marking a superseded TodoWrite preserves object identity across renders.
const supersededTodoClones = new WeakMap();
export function markPlanSuperseded(item) {
  if (!item || typeof item !== "object" || item[planSuperseded] === true) return item;
  let marked = supersededTodoClones.get(item);
  if (!marked) {
    marked = Object.defineProperties({}, { ...Object.getOwnPropertyDescriptors(item), [planSuperseded]: { value: true } });
    supersededTodoClones.set(item, marked);
  }
  return marked;
}

/**
 * Mark every TodoWrite-family item (todo_write, update_steps, Run update_steps, write_todos) except the single latest
 * live one in an active, non-interrupted turn with no later non-failed update_plan/wrap_up, so transcript tool rows
 * stop showing stale in_progress spinners as soon as a checklist is superseded or the turn settles.
 */
export function markSupersededTodos(items, { responding = false, activeTurnId = null, interruptedTurns = null } = {}) {
  const list = Array.isArray(items) ? items : [];
  if (list.length === 0) return list;
  let hasTodo = false;
  for (const item of list) {
    if (item && typeof item === "object" && TOOL_ITEMS.has(item.type) && sdkToolName(item) === "TodoWrite") {
      hasTodo = true;
      break;
    }
  }
  if (!hasTodo) return list;
  let latestActiveTodoIndex = -1;
  if (responding && !(activeTurnId && interruptedTurns?.[activeTurnId])) {
    for (let i = 0; i < list.length; i++) {
      const item = list[i];
      if (!item || typeof item !== "object") continue;
      if (!activeTurnId && item.type === "userMessage") {
        latestActiveTodoIndex = -1;
        continue;
      }
      if (activeTurnId && item.turnId !== activeTurnId) continue;
      if (item.turnId && interruptedTurns?.[item.turnId]) continue;
      if (item.status === "interrupted" || item[connectionInterrupted] === true) {
        latestActiveTodoIndex = -1;
        continue;
      }
      if (failedCall(item)) continue;
      const turnTool = turnToolOf(item);
      if (turnTool === "update_plan" || turnTool === "wrap_up") {
        latestActiveTodoIndex = -1;
      } else if (TOOL_ITEMS.has(item.type) && sdkToolName(item) === "TodoWrite") {
        latestActiveTodoIndex = item[planSuperseded] === true ? -1 : i;
      }
    }
  }
  let changed = false;
  const out = list.map((item, i) => {
    if (i === latestActiveTodoIndex) return item;
    if (!item || typeof item !== "object" || item[planSuperseded] === true) return item;
    if (!TOOL_ITEMS.has(item.type) || sdkToolName(item) !== "TodoWrite") return item;
    changed = true;
    return markPlanSuperseded(item);
  });
  return changed ? out : list;
}

export function withTurnBoxRows(items, settled = null) {
  const list = Array.isArray(items) ? items : [];
  if (!list.some((item) => turnToolOf(item)) && !(settled?.size > 0)) return list;
  // Any TodoWrite (e.g. Antigravity update_steps) followed by a non-failed update_plan or wrap_up is superseded:
  // mark it before stripping the ccd_turn call so tool rows stop its stale in_progress spinner.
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
    if (i < lastTurnToolIdx && TOOL_ITEMS.has(item?.type) && sdkToolName(item) === "TodoWrite") {
      out.push(markPlanSuperseded(item));
      continue;
    }
    out.push(item);
  }
  return out;
}
