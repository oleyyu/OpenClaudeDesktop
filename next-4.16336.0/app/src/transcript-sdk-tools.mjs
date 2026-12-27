// The host's engine items as the SDK tool calls the 2.42304.0 Code transcript reads (c06cf64bb Ps / qc / Bc: one tool
// object per tool_use, its status, output and flags filled from the tool_result). The original rows
// (generated/transcript-rows: c96d752d0 v2e / e0 / JIe, c52b02f3f fn, c24951e9f, cd57a9664) dispatch on the SDK tool
// name and read its input, so the host converts once, here, and every core's tools land on the official names.
// Pure: no React, no i18n.
//
// The tool object (the fields the rows read):
//   id, name, input           the tool_use (name: an official SDK tool name, see SDK_TOOL_TABLE)
//   status                    "running" | "awaiting_approval" | "completed" | "error"
//   isError, output           the tool_result (output: its text)
//   outputImages              [{mimeType, data}] (Zc: the result's image blocks)
//   interrupted / rejected / policyDenied   Bc's flags (a stopped call, a call the user declined)
//   toolUseResult             the CLI's structured result: Write {type, filePath, content}, Edit {filePath, oldString,
//                             newString, structuredPatch} (c254f7f8c A reads the sidecar diff counts from it)
//   startedAt                 ms
//   hostItem                  the engine item (not read by the originals; the host adapters render its body)
import { agentTaskDescription } from "./agent-tool-titles.mjs";
import { commandDescription } from "./command-summary.mjs";
import { changeKind, changePath, fileAction } from "./file-tool-model.mjs";
import { computerUseAction, computerUseToolName } from "./computer-use-model.mjs";
import { OWN_COMPUTER_USE_TOOLS, SHARED_TOOL_NAMES, ownComputerUseTool } from "../electron/computer-use/actions.mjs";
import { mcpCallOf, mcpServerSegmentOf, VISUALIZE_SERVER_NAME, VISUALIZE_TOOLS } from "./mcp-app-model.mjs";
import { connectionInterrupted } from "./item-observation.mjs";

const str = (value) => (typeof value === "string" ? value : "");
const record = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const args = (item) => {
  let value = item?.arguments ?? item?.input;
  if (typeof value === "string") { try { value = JSON.parse(value); } catch { value = null; } }
  return record(value) ? value : {};
};

/** The host's own MCP server (electron/agent-tools-host.cjs), which every core runs. */
export const APP_SERVER = "code_desktop";

/**
 * Official SDK tool names, by where they come from. Each entry is the documentation of one mapping; sdkToolName applies
 * them (tests/transcript-sdk-tools.test.mjs pins every row).
 *
 * Engine item types (Codex protocol, which every bridge projects to):
 *   commandExecution             Bash; one read action Read, one search action Grep (Glob when the bridge says it ran a
 *                                glob), one listFiles action LS
 *   fileChange                   one tool per change: add → Write, update / delete → Edit (Claude Code has no delete
 *                                tool; the removed lines are the edit)
 *   webSearch                    search → WebSearch, openPage / findInPage → WebFetch
 *   mcpToolCall                  mcp__<server segment>__<tool> (the segment cleaned as shared-156 pb does, mcp-app-model);
 *                                the host's own server's tools under the names Claude Desktop gives them (APP_TOOLS),
 *                                its visualize tools as mcp__visualize__show_widget / read_me
 *   collabAgentToolCall          spawnAgent → Task, sendInput → SendMessage, wait → TaskOutput, closeAgent → TaskStop
 *   imageView                    Read (the CLI reads images with Read)
 *   computerUse                  mcp__computer-use__<official tool name> (computer-use-model computerUseToolName)
 *   imageGeneration / sleep      no SDK counterpart: their host names (the original rows' generic fallback)
 * dynamicToolCall (namespace null): the core's own tool name, normalised by DYNAMIC_TOOLS; an app tool by APP_TOOLS;
 * anything else keeps its name.
 */
export const DYNAMIC_TOOLS = Object.freeze({
  // DeepSeek Harness (codex-app-server) and the renamed OpenCode / ACP tools
  todo_write: "TodoWrite", todowrite: "TodoWrite", TodoWrite: "TodoWrite",
  update_steps: "TodoWrite", "Run update_steps": "TodoWrite", write_todos: "TodoWrite",
  skill: "Skill", Skill: "Skill",
  exit_plan_mode: "ExitPlanMode", plan_exit: "ExitPlanMode", ExitPlanMode: "ExitPlanMode",
  enter_plan_mode: "EnterPlanMode", EnterPlanMode: "EnterPlanMode",
  ask_user_question: "AskUserQuestion", ask_question: "AskUserQuestion", question: "AskUserQuestion", AskUserQuestion: "AskUserQuestion",
  job_output: "TaskOutput", TaskOutput: "TaskOutput", BashOutput: "TaskOutput",
  job_list: "TaskList", TaskList: "TaskList",
  job_kill: "TaskStop", TaskStop: "TaskStop", KillShell: "TaskStop",
  run_code: "Bash", Bash: "Bash",
  read_file: "Read", Read: "Read", write_file: "Write", Write: "Write", edit_file: "Edit", Edit: "Edit", MultiEdit: "MultiEdit",
  NotebookEdit: "NotebookEdit", grep: "Grep", Grep: "Grep", glob: "Glob", Glob: "Glob", list_directory: "LS", LS: "LS",
  web_fetch: "WebFetch", webfetch: "WebFetch", WebFetch: "WebFetch", web_search: "WebSearch", websearch: "WebSearch", WebSearch: "WebSearch",
  task: "Task", Task: "Task", Agent: "Agent", SendMessage: "SendMessage",
  TaskCreate: "TaskCreate", TaskUpdate: "TaskUpdate", TaskGet: "TaskGet",
  EnterWorktree: "EnterWorktree", ExitWorktree: "ExitWorktree",
  // Other agents' tool names, as an imported conversation's rows carry them (chat-import: Codex shell / exec_command /
  // apply_patch, Gemini and Qwen run_shell_command / replace / grep_search / google_web_search, Kimi Shell / ReadFile /
  // StrReplaceFile / SearchWeb / FetchURL, OpenCode bash / read / edit / write / list, Antigravity 1.6.1 built-ins): the rows of the same tools.
  shell: "Bash", bash: "Bash", Shell: "Bash", exec_command: "Bash", local_shell: "Bash", run_shell_command: "Bash", run_terminal_cmd: "Bash",
  read: "Read", ReadFile: "Read", view: "Read", view_file: "Read", view_file_outline: "Read", view_code_item: "Read", read_file_outline: "Read", view_file_content: "Read",
  write: "Write", WriteFile: "Write", create_file: "Write", write_to_file: "Write",
  edit: "Edit", replace: "Edit", apply_patch: "Edit", StrReplaceFile: "Edit", str_replace: "Edit", search_replace: "Edit", replace_file_content: "Edit", multi_replace_file_content: "Edit",
  grep_search: "Grep", search_file_content: "Grep", list: "LS", ls: "LS", list_dir: "LS",
  google_web_search: "WebSearch", SearchWeb: "WebSearch", FetchURL: "WebFetch",
  invoke_subagent: "Task", define_subagent: "Task", manage_subagents: "Task", swarm: "Task",
  send_message: "SendMessage", run_workflow: "Workflow",
  command_status: "TaskOutput", send_command_input: "TaskOutput",
  schedule: "CronCreate", manage_task: "TaskUpdate",
});
/**
 * The host's app tools (the code_desktop MCP server) under the names Claude Desktop gives the same tools: its built-in
 * CLI tools by their bare names, its ccd_* servers by theirs. A tool not listed stays mcp__code_desktop__<tool>.
 */
export const APP_TOOLS = Object.freeze({
  update_plan: "mcp__ccd_turn__update_plan", wrap_up: "mcp__ccd_turn__wrap_up",
  mark_chapter: "mcp__ccd_session__mark_chapter", spawn_task: "mcp__ccd_session__spawn_task", dismiss_task: "mcp__ccd_session__dismiss_task",
  list_sessions: "mcp__ccd_session_mgmt__list_sessions", get_session: "mcp__ccd_session_mgmt__get_session",
  list_events: "mcp__ccd_session_mgmt__list_events", set_session_title: "mcp__ccd_session_mgmt__set_session_title",
  reveal_path: "mcp__ccd_host__reveal_path", open_in_editor: "mcp__ccd_host__open_in_editor",
  run_in_terminal: "mcp__terminal__run_in_terminal", read_terminal: "mcp__terminal__read_terminal",
  list_terminal_tabs: "mcp__terminal__list_terminal_tabs", open_terminal_tab: "mcp__terminal__open_terminal_tab",
  stop_terminal_tab: "mcp__terminal__stop_terminal_tab",
  AskUserQuestion: "AskUserQuestion", PushNotification: "PushNotification", SendUserFile: "SendUserFile",
  ReportFindings: "ReportFindings", Monitor: "Monitor", MonitorStop: "TaskStop", CronCreate: "CronCreate", CronList: "CronList",
  CronDelete: "CronDelete", WebFetch: "WebFetch", NotebookEdit: "NotebookEdit", Workflow: "Workflow", WorkflowStop: "TaskStop",
  // agent-tools/computer-use.mjs: the official computer-use server's names, so the original rows read its verbs.
  // (screenshot and scroll are preview's too: sdkToolName asks ownComputerUseTool which one an item is.)
  ...Object.fromEntries(OWN_COMPUTER_USE_TOOLS.filter((tool) => !SHARED_TOOL_NAMES.includes(tool)).map((tool) => [tool, `mcp__computer-use__${tool}`])),
});
const COLLAB_TOOLS = Object.freeze({ spawnAgent: "Task", sendInput: "SendMessage", sendMessage: "SendMessage", wait: "TaskOutput", closeAgent: "TaskStop", resumeAgent: "Task" });

/** The app tool an mcp / dynamic item calls (the tool name on the host's own server), or null. */
function appTool(item) {
  const server = str(item.server) || str(item.namespace);
  const tool = str(item.tool) || str(item.name);
  if (server === APP_SERVER || server === `mcp__${APP_SERVER}`) return tool;
  if (!server && tool.startsWith(`mcp__${APP_SERVER}__`)) return tool.slice(APP_SERVER.length + 7);
  if (!server && tool.startsWith(`${APP_SERVER}_`)) return tool.slice(APP_SERVER.length + 1);
  return null;
}

/** The official SDK tool name for an engine item (null for an item that is not a tool call). */
export function sdkToolName(item) {
  if (!record(item)) return null;
  const action = fileAction(item);
  if (action?.type === "read") return "Read";
  if (action?.type === "search") return /glob/i.test(str(action.tool)) ? "Glob" : "Grep";
  if (action?.type === "listFiles") return "LS";
  switch (item.type) {
    case "commandExecution": return "Bash";
    case "fileChange": return changeKind(item.changes?.[0] ?? {}) === "add" ? "Write" : "Edit";
    case "webSearch": return item.action?.type === "openPage" || item.action?.type === "findInPage" ? "WebFetch" : "WebSearch";
    case "imageView": return "Read";
    case "collabAgentToolCall": return COLLAB_TOOLS[str(item.tool)] ?? "Task";
    // The official tool name of the action (left_click, left_click_drag, mouse_move, …), so the original rows and the
    // group summary read the original computer-use verbs.
    case "computerUse": return `mcp__computer-use__${computerUseToolName(computerUseAction(item)) ?? (str(computerUseAction(item)?.kind) || "computer")}`;
    case "imageGeneration": case "sleep": return item.type;
    case "mcpToolCall": case "dynamicToolCall": {
      const app = appTool(item);
      if (app !== null) {
        if (VISUALIZE_TOOLS.includes(app)) return `mcp__${VISUALIZE_SERVER_NAME}__${app}`;
        if (SHARED_TOOL_NAMES.includes(app) && ownComputerUseTool(item) === app) return `mcp__computer-use__${app}`;
        return APP_TOOLS[app] ?? `mcp__${APP_SERVER}__${app}`;
      }
      const call = mcpCallOf(item);
      if (call) return `mcp__${mcpServerSegmentOf(call.server)}__${call.tool}`;
      if (item.type === "mcpToolCall") return `mcp__server__${str(item.tool) || "tool"}`;
      // A dynamic tool (a core's own tool; its namespace, if any, is not an MCP server).
      const tool = str(item.tool) || str(item.name) || "tool";
      return Object.hasOwn(DYNAMIC_TOOLS, tool) ? DYNAMIC_TOOLS[tool] : tool;
    }
    default: return null;
  }
}

// A unified diff's hunks as the CLI's structuredPatch ({oldStart, oldLines, newStart, newLines, lines}) and the text
// either side had in them.
export function structuredPatch(diff) {
  const hunks = [];
  let hunk = null;
  // Lines the current hunk's header says are still to come. While any are, a "--- x" / "+++ x" line is a removed
  // "-- x" / added "++ x" line (an SQL or Lua comment), not a file header.
  let oldLeft = 0, newLeft = 0;
  for (const line of str(diff).split("\n")) {
    const head = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/.exec(line);
    if (head) {
      hunk = { oldStart: +head[1], oldLines: head[2] === undefined ? 1 : +head[2], newStart: +head[3], newLines: head[4] === undefined ? 1 : +head[4], lines: [] };
      hunks.push(hunk);
      oldLeft = hunk.oldLines; newLeft = hunk.newLines;
      continue;
    }
    if (!hunk) continue;
    const inHunk = oldLeft > 0 || newLeft > 0;
    if (!inHunk && (line.startsWith("--- ") || line.startsWith("+++ "))) continue;
    if (!/^[ +\-\\]/.test(line)) continue;
    hunk.lines.push(line);
    if (line[0] === " ") { oldLeft--; newLeft--; } else if (line[0] === "-") oldLeft--; else if (line[0] === "+") newLeft--;
  }
  const kept = hunks.filter((h) => h.lines.some((line) => !line.startsWith("\\")));
  const side = (keep) => kept.flatMap((h) => h.lines.filter((line) => line[0] === " " || line[0] === keep).map((line) => line.slice(1))).join("\n");
  return { hunks: kept, oldText: side("-"), newText: side("+") };
}
const plainLines = (text) => { const lines = str(text).split("\n"); if (lines.at(-1) === "") lines.pop(); return lines; };

function changeInput(change) {
  const path = changePath(change), kind = changeKind(change), diff = str(change.diff);
  const framed = /^(@@|--- )/m.test(diff);
  if (kind === "add") {
    const content = framed ? structuredPatch(diff).newText : diff;
    return { name: "Write", input: { file_path: path, content }, toolUseResult: { type: "create", filePath: path, content, structuredPatch: [] } };
  }
  if (!framed && kind === "delete") {
    const lines = plainLines(diff);
    const patch = lines.length ? [{ oldStart: 1, oldLines: lines.length, newStart: 0, newLines: 0, lines: lines.map((line) => `-${line}`) }] : [];
    return { name: "Edit", input: { file_path: path, old_string: lines.join("\n"), new_string: "" }, toolUseResult: { filePath: path, oldString: lines.join("\n"), newString: "", structuredPatch: patch } };
  }
  const { hunks, oldText, newText } = structuredPatch(diff);
  return { name: "Edit", input: { file_path: path, old_string: oldText, new_string: newText }, toolUseResult: { filePath: path, oldString: oldText, newString: newText, structuredPatch: hunks } };
}

const resultParts = (item) => (Array.isArray(item?.result?.content) ? item.result.content : Array.isArray(item?.contentItems) ? item.contentItems : []);
const DATA_URL = /^data:(image\/(?:png|jpeg|gif|webp));base64,([A-Za-z0-9+/]+={0,2})$/;
function outputImages(item) {
  const images = [];
  for (const part of resultParts(item)) {
    if (part?.type === "image" && typeof part.data === "string" && typeof part.mimeType === "string") images.push({ mimeType: part.mimeType, data: part.data });
    const url = part?.type === "inputImage" ? DATA_URL.exec(str(part.imageUrl)) : null;
    if (url) images.push({ mimeType: url[1], data: url[2] });
  }
  for (const value of Array.isArray(item?.outputImages) ? item.outputImages : []) {
    const url = DATA_URL.exec(str(value?.url ?? value));
    if (url) images.push({ mimeType: url[1], data: url[2] });
  }
  return images;
}
// An item's error text: `{message}` (the Codex shape), or the plain string some bridges give (the ACP bridge's
// fileChange error).
const errorText = (item) => (typeof item?.error === "string" ? item.error : str(item?.error?.message));
function outputText(item) {
  if (item.type === "commandExecution") return str(item.aggregatedOutput);
  if (item.type === "webSearch") {
    // A failed search or fetch has no results (DeepSeek: results null, the reason in error.message): its reason shows.
    const results = item.results ?? item.result;
    if (typeof results === "string" && results) return results;
    if (results != null && typeof results !== "string") { try { return JSON.stringify(results) ?? ""; } catch { return ""; } }
    return errorText(item) || str(results);
  }
  const text = resultParts(item).filter((part) => typeof part?.text === "string").map((part) => part.text).join("\n");
  return text || errorText(item) || str(item.output);
}

const RUNNING = new Set(["inProgress", "running", "pending"]);
const STOPPED = new Set(["interrupted", "cancelled", "canceled", "stopped"]);
const DECLINED = new Set(["declined", "denied"]);
const failed = (item) => item.status === "failed" || item.result?.isError === true || !!item.error || item.success === false;

/** The SDK status (and Bc's flags) of an engine item. `awaiting`: an unresolved approval names it. */
export function sdkToolStatus(item, awaiting = false) {
  if (item?.[connectionInterrupted] === true) return { status: "unknown", isError: false, unknown: true };
  const status = str(item?.status);
  if (item?.type === "imageGeneration" && ["generating", "inProgress", "in_progress"].includes(status)) return { status: awaiting ? "awaiting_approval" : "running" };
  if (RUNNING.has(status)) return { status: awaiting ? "awaiting_approval" : "running" };
  if (STOPPED.has(status)) return { status: "error", isError: true, interrupted: true };
  if (DECLINED.has(status)) return { status: "error", isError: true, rejected: true };
  if (failed(item)) return { status: "error", isError: true };
  return { status: "completed", isError: false };
}

// A dynamic tool's arguments as the official rows read them. A conversation imported before its calls' arguments
// travelled whole (chat-import convert.mjs toolCallDisplay) holds only their text form's arguments line, {input}: the
// command, `update <path>` for an edit, the query or URL, else the arguments as JSON — so a lone JSON object there is the
// arguments, and the line is the command / file / query / URL of a call that has none. Other agents name the same
// arguments otherwise (absolute_path, dir_path, …): the official names are added beside theirs.
const firstText = (...values) => values.find((value) => typeof value === "string" && value) ?? "";
function dynamicInput(input) {
  if (typeof input.input !== "string" || Object.keys(input).length !== 1) return input;
  try { const value = JSON.parse(input.input); if (record(value)) return value; } catch {}
  return input;
}
function aliasedInput(name, input) {
  const line = typeof input.input === "string" && Object.keys(input).length === 1 ? input.input : "";
  const rest = line ? {} : input;
  switch (name) {
    case "Bash": {
      if (str(input.command)) return input;
      const command = str(input.code) || (Array.isArray(input.cmd) ? input.cmd.filter((part) => typeof part === "string").join(" ") : firstText(input.cmd, input.script)) || line;
      return { ...rest, command };
    }
    case "Read": {
      const file = str(input.file_path) || firstText(input.absolute_path, input.filePath, input.path, input.target_file, input.notebook_path) || line.split("\n")[0];
      return file && !str(input.file_path) ? { ...rest, file_path: file } : input;
    }
    case "Edit": case "Write": case "MultiEdit": case "NotebookEdit": {
      const named = /^(?:add|update|delete) (.+)$/.exec(line.split("\n")[0])?.[1] ?? "";
      const file = str(input.file_path) || firstText(input.filePath, input.path, input.absolute_path, input.target_file, input.notebook_path) || named;
      return file && !str(input.file_path) ? { ...rest, file_path: file } : input;
    }
    case "Grep": case "Glob": {
      const pattern = str(input.pattern) || firstText(input.query, input.regex, input.glob_pattern);
      const dir = str(input.path) || firstText(input.dir_path, input.directory, input.dir);
      const include = name === "Grep" ? str(input.glob) || firstText(input.include, input.file_pattern) : "";
      if (!pattern) return input;
      return { ...input, pattern, ...(dir ? { path: dir } : {}), ...(include ? { glob: include } : {}) };
    }
    case "LS": {
      const dir = str(input.path) || firstText(input.dir_path, input.directory, input.relative_workspace_path, input.target_directory) || line;
      return dir && !str(input.path) ? { ...rest, path: dir } : input;
    }
    case "WebSearch": {
      const query = str(input.query) || (Array.isArray(input.queries) ? input.queries.filter((value) => typeof value === "string").join(", ") : "") || line;
      return query && !str(input.query) ? { ...rest, query } : input;
    }
    case "WebFetch": {
      const url = str(input.url) || (/^https?:\/\/\S+$/.test(line) ? line : "");
      return url && !str(input.url) ? { ...rest, url } : input;
    }
    case "TodoWrite": {
      const raw = Array.isArray(input.todos) ? input.todos : Array.isArray(input.steps) ? input.steps : null;
      if (!raw) return input;
      const needsMap = !Array.isArray(input.todos) || raw.some((entry) => record(entry) && (!str(entry.content) || !["pending", "in_progress", "completed"].includes(entry.status)));
      if (!needsMap) return input;
      const todos = raw.filter(record).map((entry) => {
        const base = str(entry.content) || str(entry.title) || str(entry.description) || str(entry.text) || str(entry.step);
        const content = entry.status === "failed" && base && !base.startsWith("[failed]") ? `[failed] ${base}` : base;
        const status = ["completed", "done", "skipped", "failed", "cancelled", "canceled"].includes(entry.status) ? "completed"
          : entry.status === "in_progress" || entry.status === "inProgress" ? "in_progress" : "pending";
        const activeForm = str(entry.activeForm);
        return { ...(str(entry.id) ? { id: str(entry.id) } : {}), content, status, ...(activeForm ? { activeForm } : {}) };
      }).filter((entry) => entry.content);
      return { ...rest, todos };
    }
    default: return input;
  }
}

/** The input of an engine item's tool_use (fileChange: the first change; see sdkTools for the others). */
export function sdkToolInput(item) {
  if (!record(item)) return {};
  const action = fileAction(item);
  if (action?.type === "read") return { file_path: str(action.path) || str(action.name) };
  if (action?.type === "search") {
    const own = record(action.arguments) ? action.arguments : {};
    return { ...own, pattern: str(action.query) || str(own.pattern), ...(str(action.path) ? { path: action.path } : {}) };
  }
  if (action?.type === "listFiles") return { path: str(action.path) || str(item.cwd) };
  switch (item.type) {
    case "commandExecution": {
      const description = commandDescription(item);
      return { command: str(item.command), ...(description ? { description } : {}) };
    }
    case "fileChange": return item.changes?.length ? changeInput(item.changes[0]).input : {};
    case "webSearch": {
      const action = record(item.action) ? item.action : {};
      if (action.type === "openPage" || action.type === "findInPage") return { url: str(action.url), ...(str(action.pattern) ? { prompt: action.pattern } : {}) };
      return { query: str(item.query) || str(action.query) || (Array.isArray(action.queries) ? action.queries.filter((q) => typeof q === "string").join(", ") : "") };
    }
    case "imageView": return { file_path: str(item.path) };
    case "collabAgentToolCall": {
      const own = args(item);
      const description = agentTaskDescription(item, own);
      return { ...own, description, prompt: str(item.prompt) || str(own.prompt), ...(str(item.model) ? { model: item.model } : {}),
        ...(item.receiverThreadIds?.[0] ? { to: item.receiverThreadIds[0] } : {}) };
    }
    case "dynamicToolCall": {
      const input = dynamicInput(args(item));
      const name = sdkToolName(item);
      if (name === "Skill" && !str(input.skill) && str(input.name)) return { ...input, skill: input.name };
      return aliasedInput(name, input);
    }
    default: return args(item);
  }
}

function base(item, { awaiting = false } = {}) {
  const flags = sdkToolStatus(item, awaiting);
  const output = flags.status === "running" || flags.status === "awaiting_approval" ? undefined : outputText(item);
  const images = outputImages(item);
  const started = Number.isFinite(item.startedAtMs) ? item.startedAtMs : undefined;
  return {
    ...flags,
    ...(output !== undefined ? { output } : {}),
    ...(images.length ? { outputImages: images } : {}),
    ...(item.type === "commandExecution" && output !== undefined ? { toolUseResult: { stdout: output, stderr: "", interrupted: !!flags.interrupted } } : {}),
    ...(started !== undefined ? { startedAt: started } : {}),
    ...(item.type === "mcpToolCall" && Array.isArray(item.result?.content) ? { rawResultContent: item.result.content } : {}),
  };
}

const SDK_TOOLS_CACHE = new WeakMap();
const CODEX_PLAN_TOOL_CACHE = new WeakMap();
const WORKFLOW_RUN_TOOL_CACHE = new WeakMap();

function captureChangesSig(changes) {
  if (!Array.isArray(changes)) return null;
  const out = new Array(changes.length);
  for (let i = 0; i < changes.length; i++) {
    const c = changes[i];
    out[i] = c && typeof c === "object" ? [c, c.diff, changeKind(c), changePath(c)] : [c, undefined, undefined, undefined];
  }
  return out;
}

function matchesChangesSig(sig, changes) {
  if (!Array.isArray(changes)) return sig === null;
  if (!sig || sig.length !== changes.length) return false;
  for (let i = 0; i < sig.length; i++) {
    const entry = sig[i];
    const c = changes[i];
    if (!Object.is(entry[0], c)) return false;
    if (c && typeof c === "object") {
      if (!Object.is(entry[1], c.diff) || !Object.is(entry[2], changeKind(c)) || !Object.is(entry[3], changePath(c))) return false;
    }
  }
  return true;
}

function matchesSdkToolsSlot(slot, item) {
  return (
    Object.is(slot.id, item.id) &&
    Object.is(slot.type, item.type) &&
    Object.is(slot.status, item.status) &&
    Object.is(slot.interrupted, item[connectionInterrupted]) &&
    Object.is(slot.aggregatedOutput, item.aggregatedOutput) &&
    slot.aggregatedLen === (typeof item.aggregatedOutput === "string" ? item.aggregatedOutput.length : -1) &&
    Object.is(slot.changes, item.changes) &&
    slot.changesLen === (Array.isArray(item.changes) ? item.changes.length : -1) &&
    matchesChangesSig(slot.changesSig, item.changes) &&
    Object.is(slot.output, item.output) &&
    Object.is(slot.error, item.error) &&
    Object.is(slot.errorMsg, item.error?.message) &&
    Object.is(slot.success, item.success) &&
    Object.is(slot.startedAtMs, item.startedAtMs) &&
    Object.is(slot.result, item.result) &&
    Object.is(slot.resultIsError, item.result?.isError) &&
    Object.is(slot.resultContent, item.result?.content) &&
    slot.resultContentLen === (Array.isArray(item.result?.content) ? item.result.content.length : -1) &&
    Object.is(slot.contentItems, item.contentItems) &&
    slot.contentItemsLen === (Array.isArray(item.contentItems) ? item.contentItems.length : -1) &&
    Object.is(slot.outputImages, item.outputImages) &&
    slot.outputImagesLen === (Array.isArray(item.outputImages) ? item.outputImages.length : -1) &&
    Object.is(slot.shell, item.shell) &&
    Object.is(slot.source, item.source) &&
    Object.is(slot.command, item.command) &&
    Object.is(slot.description, item.description) &&
    Object.is(slot.cwd, item.cwd) &&
    Object.is(slot.commandActions, item.commandActions) &&
    Object.is(slot.action, item.action) &&
    Object.is(slot.query, item.query) &&
    Object.is(slot.results, item.results) &&
    Object.is(slot.server, item.server) &&
    Object.is(slot.namespace, item.namespace) &&
    Object.is(slot.tool, item.tool) &&
    Object.is(slot.name, item.name) &&
    Object.is(slot.arguments, item.arguments) &&
    Object.is(slot.input, item.input) &&
    Object.is(slot.path, item.path) &&
    Object.is(slot.prompt, item.prompt) &&
    Object.is(slot.model, item.model) &&
    Object.is(slot.receiverThreadIds, item.receiverThreadIds)
  );
}

function buildSdkToolsSlot(item, value) {
  return {
    id: item.id,
    type: item.type,
    status: item.status,
    interrupted: item[connectionInterrupted],
    aggregatedOutput: item.aggregatedOutput,
    aggregatedLen: typeof item.aggregatedOutput === "string" ? item.aggregatedOutput.length : -1,
    changes: item.changes,
    changesLen: Array.isArray(item.changes) ? item.changes.length : -1,
    changesSig: captureChangesSig(item.changes),
    output: item.output,
    error: item.error,
    errorMsg: item.error?.message,
    success: item.success,
    startedAtMs: item.startedAtMs,
    result: item.result,
    resultIsError: item.result?.isError,
    resultContent: item.result?.content,
    resultContentLen: Array.isArray(item.result?.content) ? item.result.content.length : -1,
    contentItems: item.contentItems,
    contentItemsLen: Array.isArray(item.contentItems) ? item.contentItems.length : -1,
    outputImages: item.outputImages,
    outputImagesLen: Array.isArray(item.outputImages) ? item.outputImages.length : -1,
    shell: item.shell,
    source: item.source,
    command: item.command,
    description: item.description,
    cwd: item.cwd,
    commandActions: item.commandActions,
    action: item.action,
    query: item.query,
    results: item.results,
    server: item.server,
    namespace: item.namespace,
    tool: item.tool,
    name: item.name,
    arguments: item.arguments,
    input: item.input,
    path: item.path,
    prompt: item.prompt,
    model: item.model,
    receiverThreadIds: item.receiverThreadIds,
    value,
  };
}

function computeSdkTools(item, options) {
  const name = sdkToolName(item);
  if (name === null) return null;
  const common = base(item, options);
  if (item.type === "fileChange" && item.changes?.length) {
    return item.changes.map((change, index) => {
      const own = changeInput(change);
      const toolUseResult = common.status === "completed" ? own.toolUseResult : undefined;
      const { toolUseResult: _drop, ...rest } = common;
      return { ...rest, id: index ? `${item.id}#${index}` : item.id, name: own.name, input: own.input, ...(toolUseResult ? { toolUseResult } : {}),
        hostItem: item.changes.length > 1 ? { ...item, changes: [change] } : item };
    });
  }
  return [{ ...common, id: str(item.id), name, input: sdkToolInput(item), hostItem: item }];
}

/**
 * The SDK tool objects for an engine item: one, except a fileChange with several changes (one Edit / Write per file,
 * the first keeps the item's id). null for an item that is not a tool call.
 */
export function sdkTools(item, options = {}) {
  if (!record(item)) return null;
  const awaiting = Boolean(options?.awaiting);
  const slotIdx = awaiting ? 1 : 0;
  let slots = SDK_TOOLS_CACHE.get(item);
  const hit = slots?.[slotIdx];
  if (hit && matchesSdkToolsSlot(hit, item)) return hit.value;
  const value = computeSdkTools(item, { awaiting });
  if (!slots) {
    slots = [null, null];
    SDK_TOOLS_CACHE.set(item, slots);
  }
  slots[slotIdx] = buildSdkToolsSlot(item, value);
  return value;
}

/** The SDK tool calls of a run of engine items (a host tool group's members, or one standalone row). */
export function sdkToolRun(items, { awaitingIds = null } = {}) {
  const out = [];
  for (const item of Array.isArray(items) ? items : []) {
    for (const member of Array.isArray(item?.fileRun) && item.fileRun.length ? item.fileRun : [item]) {
      const tools = sdkTools(member, { awaiting: !!awaitingIds?.has?.(member?.id) });
      if (tools) out.push(...tools);
    }
  }
  return out;
}

/** {name, input} of an engine item's tool (the clay mark's activity kind and the running candidate read only these). */
export function sdkToolOf(item) {
  const name = sdkToolName(item);
  return name === null ? null : { name, input: sdkToolInput(item) };
}

/**
 * W14-code r4 R4T-08e (E95): a Codex plan item (ThreadItem {type: "plan", text}) as the desktop's ExitPlanMode call —
 * `input.plan` is what the official row reads (turn-mark's plan body `t.input.plan`; c52b02f3f "Proposed plan"), and
 * c96d752d0 rolls it up "stands-alone". null for an empty plan.
 */
export function codexPlanTool(item, { awaiting = false } = {}) {
  if (!record(item)) return null;
  const slotIdx = awaiting ? 1 : 0;
  let slots = CODEX_PLAN_TOOL_CACHE.get(item);
  const hit = slots?.[slotIdx];
  if (hit && Object.is(hit.id, item.id) && Object.is(hit.text, item.text) && Object.is(hit.status, item.status) && Object.is(hit.interrupted, item[connectionInterrupted])) {
    return hit.value;
  }
  const plan = str(item.text);
  const value = !plan.trim()
    ? null
    // fix-r2 U-36: while its plan review is pending the call is awaiting_approval, so turn-mark Rd draws only the plan body
    // (its "Plan approved" line is for a settled call). A plan item carries no status of its own.
    : [{ ...(awaiting ? { status: "awaiting_approval" } : sdkToolStatus(item)), id: str(item.id), name: "ExitPlanMode", input: { plan }, hostItem: item }];
  if (!slots) {
    slots = [null, null];
    CODEX_PLAN_TOOL_CACHE.set(item, slots);
  }
  slots[slotIdx] = { id: item.id, text: item.text, status: item.status, interrupted: item[connectionInterrupted], value };
  return value;
}

/**
 * W14-code r4 R4T-08b: a host workflow run row (model-workflow-model withModelWorkflowRows: `{id, turnId, workflowRun}`)
 * as the desktop's Workflow call. Its input is what c7226f7ba reads for the run's name (`name`, else `scriptPath`); the
 * call itself completed once the run launched (the run's own state is the background task's, which c96d752d0 F$ reads
 * by tool id: Wx), so only an approval still pending keeps it open. The run rides on hostItem (not enumerable in the
 * entry, see code-transcript-entries) for the host's adapters.
 */
export function workflowRunTool(row, { awaiting = false } = {}) {
  if (!record(row)) return null;
  const run = record(row.workflowRun) ? row.workflowRun : null;
  if (!run) return null;
  const slotIdx = awaiting ? 1 : 0;
  let slots = WORKFLOW_RUN_TOOL_CACHE.get(row);
  const hit = slots?.[slotIdx];
  if (hit && Object.is(hit.id, row.id) && Object.is(hit.run, run) && Object.is(hit.name, run.name) && Object.is(hit.title, run.title)
    && Object.is(hit.description, run.description) && Object.is(hit.scriptPath, run.scriptPath)) {
    return hit.value;
  }
  const name = str(run.name) || str(run.title) || str(run.description);
  const input = { ...(name ? { name } : {}), ...(str(run.scriptPath) ? { scriptPath: run.scriptPath } : {}) };
  const value = [{ status: awaiting ? "awaiting_approval" : "completed", isError: false, id: str(row.id), name: "Workflow", input, hostItem: row }];
  if (!slots) {
    slots = [null, null];
    WORKFLOW_RUN_TOOL_CACHE.set(row, slots);
  }
  slots[slotIdx] = { id: row.id, run, name: run.name, title: run.title, description: run.description, scriptPath: run.scriptPath, value };
  return value;
}
