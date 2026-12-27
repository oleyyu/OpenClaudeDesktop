// The main-process side of OpenClaude Desktop's agent tools (the local MCP server every core runs for the app's
// sessions; agent-tools-server.mjs is the stdio relay a core starts).
//
//   core ──stdio MCP──▶ agent-tools-server.mjs ──unix socket (0700 dir, random token)──▶ this host ──▶ tool modules
//   (Windows: a named pipe \\.\pipe\openclaude-tools-<random> instead of the socket, same token)
//
// Tool modules are app/electron/agent-tools/*.mjs, each exporting
//   export const tools = [{ name, description, inputSchema, annotations?, title?, approval?, handler: async (args, ctx) => result }]
//   (approval: "prompt" keeps the core's own per-call approval for that tool; by default the app's tools run without it)
//   export const group = "preview"            (optional: the Settings switch that turns the module's tools off)
//   export const native = "WebFetch"          (optional, or a tool's own `native`: the Claude tool it stands in for; a core
//                                              whose capabilities list it in nativeTools has its own, so it isn't offered)
//   sharesName: true on a tool                (optional: the tool may share its name with another group's tool on this one
//                                              server — computer-use's screenshot / scroll / type and preview's. Each
//                                              session is listed one of them: the other group's by default, this one when
//                                              prefersSharedTool says so for that session (main.cjs). A call goes to the
//                                              one the connection's last tools/list showed (calledEntry), or to the one
//                                              whose schema its arguments fit. Any other repeated name is still dropped
//                                              with a warning.)
//   mainOnly: true on a tool                  (optional: for the main conversation only — Workflow, set_session_title,
//                                              mark_chapter, CronCreate: a sub-agent's call is refused, as Claude Code
//                                              withholds them from its sub-agents)
//   export const surfaces = ["chat"]          (optional: the product surfaces — chat / cowork / code — whose sessions are
//                                              offered the module's tools; without it, every surface. A session's surface
//                                              is the app's sessionSurface service (host.provide), unknown = code. A
//                                              server that names no session (one per folder: OpenCode) is listed by the
//                                              folder it runs in; its calls by the session each one names. A
//                                              list read for the app itself with no connection still shows every tool.)
// A handler's ctx is { sessionId, cwd, requestApproval, signal, log, ...services } where services are what the app
// provided with host.provide(name, (session, ctx) => value) — preview (preview-service.cjs), terminals (terminal-service),
// … — so a module asking for another service only needs one provide() call in main.cjs.
// ctx.signal aborts when the call can no longer matter: the core's connection to the server closed, the core sent
// notifications/cancelled for it, or the app stopped the session's turn (cancelSession: a stopped or interrupted turn,
// which Codex doesn't tell its MCP servers about). ctx.requestApproval passes it on, so an open sheet closes as a No.
// A result is an MCP CallToolResult ({content:[…], isError?}), or a string (text), or {image:{data, mimeType}, text?},
// or anything JSON (pretty text). A thrown Error is a tool error the agent sees.
//
// Sessions: a core runs one MCP server per app session (Codex per thread, cwd = the thread's folder). The server
// names its session in CODE_DESKTOP_AGENT_SESSION: a thread id, or a start token minted for thread/start that
// bindThread() points at the new thread once the core answers. tools/call `_meta.threadId` (Codex) is the fallback.
// Tools always act on that session only.
// The calling thread: a core that runs sub-agents in threads of their own (Codex's spawn_agent) gives them the parent's
// server config, so their calls name the parent session; Codex says which thread is calling (_meta.threadId on every
// tools/call). It is kept as information only, never the session acted on (ctx.call.thread, ctx.call.subAgent): a
// sub-agent's call is cancelled by that sub-agent's own turn ending (cancelThread), never by the parent's, and a
// mainOnly tool refuses it.
//
// Credentials: the channel's secret (CODE_DESKTOP_AGENT_TOOLS_TOKEN) lets a server name any session, so it stays with
// the core processes (every agent shell has it removed). A server started for one session can carry that session's own
// credential instead (sessionToken: HMAC of the secret and the session's name, computed the same way by the bridges'
// app-tools.js): it is accepted only for the session it names, and a call from it acts on that session alone (no
// per-call session, no _meta.threadId fallback). A file or process that holds it gives away nothing more.
const SESSION_TOKEN_LABEL = "code-desktop-agent-session\n";
/** A session's own credential: HMAC-SHA256(secret, "code-desktop-agent-session\n" + session), hex. */
function sessionTokenFor(secret, session) {
  return crypto.createHmac("sha256", String(secret)).update(SESSION_TOKEN_LABEL + String(session)).digest("hex");
}
const fs = require("node:fs");
const http = require("node:http");
const net = require("node:net");
const os = require("node:os");
const path = require("node:path");
const { electronNodeBinary } = require("./electron-node.cjs");
const crypto = require("node:crypto");
const { pathToFileURL } = require("node:url");
const { INSTRUCTIONS, instructionsFor } = require("./agent-tools-instructions.cjs");
const { comparable, isAbsoluteHostPath, isDevicePath } = require("./fs-paths.cjs");

const SERVER_NAME = "code_desktop";
// The tool a core that can't defer tools loads the deferred groups with (deferredGroups below).
const LOAD_TOOL = "load_tools";
const TOOL_NAME = /^[A-Za-z0-9_-]{1,64}$/;
const START_TOKEN = /^start-[0-9a-f-]{36}$/;
const MAX_LINE = 4 * 1024 * 1024;
const MAX_TEXT = 200000;
// load_tools' result waits for the core's next tools/list (loadGroups), then this long for the core to apply it.
const LIST_WAIT_MS = 2000, LIST_SETTLE_MS = 150;
// Loaded groups remembered per server identity and folder (a restarted server keeps what the model was told).
const MAX_REMEMBERED_LOADS = 200;
const MAX_HTTP_CONNECTIONS = 256;
const HTTP_PROTOCOL_VERSIONS = Object.freeze(["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"]);
const HTTP_SERVER_INFO = Object.freeze({ name: "code-desktop", title: "OpenClaude Desktop", version: "1.0.0" });

function safeEqual(a, b) {
  const left = Buffer.from(String(a)), right = Buffer.from(String(b));
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}

/** A handler's return value as an MCP CallToolResult. */
function toolResult(value) {
  if (value && typeof value === "object" && Array.isArray(value.content)) {
    return { content: value.content.filter((part) => part && typeof part === "object" && typeof part.type === "string"), ...(value.isError ? { isError: true } : {}), ...(value.structuredContent !== undefined ? { structuredContent: value.structuredContent } : {}),
      // An MCP result _meta passes through (the ccd_turn wrap_up answer carries {"claude/endTurn": true}).
      ...(value._meta && typeof value._meta === "object" && !Array.isArray(value._meta) ? { _meta: value._meta } : {}) };
  }
  if (typeof value === "string") return { content: [{ type: "text", text: value.slice(0, MAX_TEXT) }] };
  if (value && typeof value === "object" && value.image && typeof value.image.data === "string") {
    const content = [];
    if (typeof value.text === "string" && value.text) content.push({ type: "text", text: value.text.slice(0, MAX_TEXT) });
    content.push({ type: "image", data: value.image.data, mimeType: value.image.mimeType || "image/png" });
    return { content };
  }
  if (value === undefined || value === null) return { content: [{ type: "text", text: "Done." }] };
  let text;
  try { text = JSON.stringify(value, null, 2); } catch { text = String(value); }
  return { content: [{ type: "text", text: String(text).slice(0, MAX_TEXT) }] };
}

/** The Claude tool a module's tool stands in for (its own `native`, else the module's), or null. */
function nativeOf(tool, module) {
  const value = typeof tool?.native === "string" ? tool.native : typeof module?.native === "string" ? module.native : null;
  return value && value.trim() ? value.trim() : null;
}

// The product surfaces (surface-policy.mjs SURFACES) a session can be on.
const SURFACES = ["chat", "cowork", "code"];
/** A module's `surfaces`: null when it doesn't say (every surface); a list it gives keeps only the known names, so a
 * module naming none of them is offered to no session (closed, never open). */
function surfacesOf(module) {
  if (module?.surfaces === undefined) return null;
  return Object.freeze(Array.isArray(module.surfaces) ? SURFACES.filter((surface) => module.surfaces.includes(surface)) : []);
}

function validTool(tool) {
  return tool && typeof tool === "object" && typeof tool.name === "string" && TOOL_NAME.test(tool.name)
    && typeof tool.description === "string" && typeof tool.handler === "function";
}

/**
 * @param {object} options
 * @param {string} [options.toolsDir]        where the tool modules are (default ./agent-tools)
 * @param {(session: string|null, meta: {threadId?: string|null}) => ({id: string, cwd: string|null}|null)} options.resolveSession
 * @param {(group: string) => boolean} [options.isGroupEnabled]
 * @param {(group: string) => boolean} [options.isGroupListed]  what tools/list offers (default: isGroupEnabled). A core
 *        that never reads the list again (Codex ignores tools/list_changed) is offered a group that is merely turned
 *        off, so turning it on reaches its open sessions; a call while it is off is refused, naming the setting.
 * @param {(tool: {name: string, native: string|null, group: string}, server: {session: string|null}) => boolean} [options.isToolListed]
 *        whether the running core is served a tool at all (both tools/list and tools/call): a tool that stands in for a
 *        Claude tool the core already has (its nativeTools capability) is left out, so the agent never sees two of the
 *        same. server.session: the identity the asking server names (a thread id or a start token), else null.
 * @param {(server: {session: string|null, surface: string, folder: string|null}) => string[]} [options.deferredGroups]
 *        groups a core that can’t defer tools itself (DeepSeek, OpenCode, MiMo: no
 *        tool search) is not offered until the model loads them with load_tools: every tool definition goes out with
 *        each model request there, so the rarely used, long ones (Workflow, Monitor, CronCreate…) wait until needed.
 *        Loaded per server (OpenCode runs one per folder), remembered by the server's session and folder so a restarted
 *        server keeps them; tools/list_changed tells the core, and load_tools answers once the core has listed again.
 *        Asked per connection, with the session it names (a thread id, else null), its session's surface (surfaceOf:
 *        chat / cowork / code) and the folder it runs in: a Cowork session's connection also waits for the Code-only
 *        groups (cowork-runtime/prompt-budget.mjs deferredGroupsFor).
 * @param {(server: {session: string|null, surface: string, folder: string|null}) => boolean} [options.stableLoadTool]
 *        whether a connection's load_tools keeps one definition whatever was loaded: it names every group the
 *        connection can load (a loaded one too: asking again answers "Already loaded") and stays listed once nothing
 *        is left, right after the eager tools so newly loaded groups append at the tail without rewriting the cached
 *        request prefix. Default: true across all surfaces.
 * @param {(session: {id, cwd}, tool: string) => (string|null)} [options.refuseCall]  a reason the session can't use
 *        this tool right now (a Codex review, which runs read-only and never asks), else null: the call fails with it
 *        and no approval card opens.
 * @param {(session: {id, cwd}, request: object) => Promise<boolean>} [options.requestApproval]
 * @param {(tool: {name: string, group: string}, server: {session: string|null}) => boolean} [options.prefersSharedTool]
 *        a sharesName tool: whether the session (thread id, or null when unknown) is served it instead of the other
 *        group's tool of that name. Default: never (the other one is served).
 * @param {string} [options.serverScript]    the stdio server (default ./agent-tools-server.mjs)
 * @param {string} [options.command]         the program that runs it (default process.execPath, as Node)
 * @param {Array} [options.modules]          tool modules already loaded (tests)
 */
function createAgentToolsHost({
  toolsDir = path.join(__dirname, "agent-tools"),
  resolveSession,
  isGroupEnabled = () => true,
  isGroupListed = null,
  isToolListed = () => true,
  requestApproval = async () => false,
  refuseCall = () => null,
  isSubAgent = () => false,
  deferredGroups = () => [],
  stableLoadTool = () => true,
  prefersSharedTool = () => false,
  serverScript = path.join(__dirname, "agent-tools-server.mjs"),
  command = electronNodeBinary(),
  runAsNode = !!process.versions.electron,
  enableHttp = true,
  modules = null,
  tmpRoot = os.tmpdir(),
  platform = process.platform,
  logger = console,
} = {}) {
  if (typeof resolveSession !== "function") throw new Error("resolveSession is required.");
  const token = crypto.randomBytes(32).toString("hex");
  const services = new Map();
  const startTokens = new Map(); // token → thread id (null until bound)
  const connections = new Set();
  const httpConnections = new Map(); // mcpSessionId → HTTP connection entry
  const pendingCalls = new Set(); // { controller, session, caller }: the calls still running (caller: the calling thread, or null)
  let dir = null, socketPath = null, server = null, httpServer = null, httpUrl = null, httpPort = null;
  let tools = new Map(); // name → { tool, group, native }
  let shared = new Map(); // name → [{ tool, group, native }]: sharesName tools another group's tool of that name stands in front of
  let loading = null;

  async function load() {
    const loaded = new Map();
    const list = modules ?? await (async () => {
      let files = [];
      try { files = fs.readdirSync(toolsDir).filter((file) => file.endsWith(".mjs")).sort(); } catch { files = []; }
      const out = [];
      for (const file of files) {
        try { out.push({ file, module: await import(pathToFileURL(path.join(toolsDir, file)).href) }); }
        catch (error) { logger.warn?.(`agent tools: ${file} failed to load: ${error?.message || error}`); }
      }
      return out;
    })();
    const alternates = new Map();
    for (const entry of list) {
      const module = entry.module ?? entry;
      const group = typeof module.group === "string" && module.group ? module.group : (entry.file ? entry.file.replace(/\.mjs$/, "") : "tools");
      const surfaces = surfacesOf(module);
      for (const tool of Array.isArray(module.tools) ? module.tools : []) {
        if (!validTool(tool)) { logger.warn?.(`agent tools: skipped an invalid tool in ${entry.file ?? group}`); continue; }
        const record = { tool, group, native: nativeOf(tool, module), surfaces };
        // A sharesName tool waits behind the other group's tool of its name (or takes the name when there is none).
        if (tool.sharesName === true) {
          if ((alternates.get(tool.name) ?? []).some((other) => other.group === group)) { logger.warn?.(`agent tools: duplicate tool ${tool.name} in ${entry.file ?? group}`); continue; }
          alternates.set(tool.name, [...(alternates.get(tool.name) ?? []), record]);
          continue;
        }
        if (loaded.has(tool.name)) { logger.warn?.(`agent tools: duplicate tool ${tool.name} in ${entry.file ?? group}`); continue; }
        loaded.set(tool.name, record);
      }
    }
    for (const [name, records] of alternates) {
      if (loaded.has(name)) continue;
      loaded.set(name, records[0]);
      if (records.length > 1) alternates.set(name, records.slice(1)); else alternates.delete(name);
    }
    shared = alternates;
    tools = loaded;
    return tools;
  }
  const ready = () => (loading ??= load());

  const servedToCore = ({ tool, group, native }, session = null) => {
    try { return isToolListed({ name: tool.name, native: native ?? null, group }, { session: typeof session === "string" && session ? session : null }) !== false; } catch { return true; }
  };
  // The thread a server identity names (a start token is followed to the thread it was bound to), or null.
  const threadOf = (identity) => (typeof identity === "string" && identity ? (START_TOKEN.test(identity) ? startTokens.get(identity) ?? null : identity) : null);
  // The surface of the session a server identity names: the app's sessionSurface service, asked with { id: the thread
  // (null for a start token not bound yet), identity }. No service or an unknown answer: code.
  // A server that names no session (one for every session of a folder: OpenCode) is asked with the folder it runs in
  // instead ({ id: null, identity: null, cwd }), for its list only: a folder that is one session's own (a Cowork
  // session's host-cwd) is listed that session's surface. Neither an identity nor a folder: code.
  const surfaceOf = (identity, folder = null) => {
    const factory = services.get("sessionSurface");
    const named = typeof identity === "string" && identity ? identity : null;
    if (!factory || (!named && !folder)) return "code";
    let value = null;
    try { value = factory(named ? { id: threadOf(named), identity: named } : { id: null, identity: null, cwd: folder }); } catch { value = null; }
    return SURFACES.includes(value) ? value : "code";
  };
  const servedToSurface = ({ surfaces }, identity = null, folder = null) => !surfaces || surfaces.includes(surfaceOf(identity, folder));
  /** What a connection's list offers: served to the core (servedToCore) and to its session's surface (folder: the
   * connection's own, see surfaceOf). */
  const offered = (entry, identity = null, folder = null) => servedToCore(entry, identity) && servedToSurface(entry, identity, folder);
  /** The tool a session is served under an entry's name: a sharesName tool when prefersSharedTool picks it for that
   * session (its group on) or when the entry's own group is off, else the entry itself. */
  const servedEntry = (entry, identity = null) => {
    const alternates = entry ? shared.get(entry.tool.name) : null;
    if (!alternates?.length) return entry;
    const session = threadOf(identity);
    for (const alternate of alternates) {
      let preferred = false;
      try { preferred = prefersSharedTool({ name: alternate.tool.name, group: alternate.group }, { session }) === true; } catch { preferred = false; }
      if (preferred && isGroupEnabled(alternate.group)) return alternate;
    }
    if (!isGroupEnabled(entry.group)) return alternates.find((alternate) => isGroupEnabled(alternate.group)) ?? entry;
    return entry;
  };
  // The groups one connection waits for (deferredGroups is told whose list it is: the same answer every time for a
  // session, so its list moves only when the model loads a group).
  const serverOf = (connection) => ({ session: threadOf(connection?.identity), surface: surfaceOf(connection?.identity, connection?.folder ?? null), folder: connection?.folder ?? null });
  const deferred = (connection = null) => {
    try {
      const list = deferredGroups(serverOf(connection));
      return new Set(Array.isArray(list) ? list.filter((group) => typeof group === "string") : []);
    } catch { return new Set(); }
  };
  /** Whether a connection's load_tools keeps one definition whatever was loaded (stableLoadTool). */
  const keepsLoadTool = (connection) => { try { return !!connection && stableLoadTool(serverOf(connection)) === true; } catch { return false; } };
  // What each deferrable group gives, for load_tools' description (the model decides from it what to load).
  const GROUP_SUMMARIES = {
    preview: "preview_start, preview_stop, preview_list, preview_logs, navigate, read_page, get_page_text, screenshot, click, type, press, find, preview_inspect, read_console_messages, read_network_requests…: start a dev server and open, read and operate its pages in the app's Preview pane",
    terminal: "list_terminal_tabs, read_terminal, run_in_terminal, open_terminal_tab, stop_terminal_tab: read the app's Terminal pane and run a command in it (the user approves each one)",
    workflow: "Workflow: run a dynamic multi-agent workflow (load it before calling Workflow: the user said \"ultracode\", asked for a workflow, or ultracode is on)",
    monitor: "Monitor: run a command in the background and get each line it prints as it arrives",
    schedule: "CronCreate, CronList, CronDelete: schedule a prompt for later or on a repeating schedule (\"remind me at 3pm\", \"every 10 minutes\")",
    findings: "ReportFindings: report code-review findings as a typed list the app shows",
    notebook: "NotebookEdit: edit, insert or delete a cell of a Jupyter notebook",
    web: "WebFetch: fetch a web page and read its content",
    sessions: "list_sessions, get_session, list_events, set_session_title: read the user's other sessions (one they @-mention) and name this one",
    host: "tools that open a file in the user's editor or show it in Finder",
    window: "get_window_layout, open_session_in, close_split, set_sidebar_collapsed: read the app's window layout and arrange where this session shows",
    browser: "chrome_navigate, chrome_read_page, chrome_screenshot, chrome_computer, chrome_javascript_tool…: read, debug, screenshot and operate pages in the user's Chrome (Claude in Chrome)",
    notify: "PushNotification: send a desktop notification when a long task finishes or needs input while the user is away",
    visualize: "show_widget, read_me: render inline SVG diagrams, charts and interactive HTML widgets alongside your reply",
  };
  // load_tools groups by server: identity (a session, or none for a server shared by a folder) and the server's folder.
  const loads = new Map(); // key → Set<group>
  /** The folder a server says it runs in (its hello's cwd), or null. */
  const folderOf = (cwd) => (typeof cwd === "string" && isAbsoluteHostPath(cwd, { platform }) && !isDevicePath(cwd, { platform }) && cwd.length <= 4096 && !cwd.includes("\0") ? cwd : null);
  function rememberedLoads(identity, cwd) {
    const folder = folderOf(cwd);
    if (!folder) return new Set();
    const key = `${identity ?? ""}\u0000${comparable(folder, { platform })}`;
    let set = loads.get(key);
    if (set) loads.delete(key); else set = new Set();
    loads.set(key, set);
    while (loads.size > MAX_REMEMBERED_LOADS) loads.delete(loads.keys().next().value);
    return set;
  }
  /** The deferred groups a connection can load (listed, deferred, offered to it), in load order; pending: only the ones
   * it hasn't loaded yet. */
  function loadableGroups(connection, { pending = false } = {}) {
    if (!connection) return [];
    const listed = typeof isGroupListed === "function" ? isGroupListed : isGroupEnabled;
    const defer = deferred(connection);
    const groups = [];
    for (const entry of tools.values()) if (defer.has(entry.group) && !(pending && connection.loaded?.has(entry.group)) && listed(entry.group) && offered(entry, connection.identity, connection.folder) && !groups.includes(entry.group)) groups.push(entry.group);
    return groups;
  }
  /** The groups a connection is still waiting to load (listed, deferred and not yet loaded), in load order. */
  const pendingGroups = (connection) => loadableGroups(connection, { pending: true });
  /** load_tools for the groups it names. stable: the definition of a connection whose load_tools never changes with what
   * was loaded (keepsLoadTool): its wording holds before and after a load. */
  function loadToolDefinition(groups, { stable = false } = {}) {
    const list = groups.map((group) => `- ${group}: ${GROUP_SUMMARIES[group] ?? "more OpenClaude Desktop tools"}`).join("\n");
    return {
      name: LOAD_TOOL,
      title: "Load more OpenClaude Desktop tools",
      description: stable
        ? `Load more of OpenClaude Desktop's tools into this session. To keep each request small, these groups are loaded only when you ask for them:\n${list}\nCall this with the groups you need before using their tools; they are available from your next step, and a group stays loaded for the rest of the session.`
        : `Load more of OpenClaude Desktop's tools into this session. To keep each request small, these aren't loaded yet:\n${list}\nCall this with the groups you need before using their tools; they are available from your next step.`,
      inputSchema: { type: "object", properties: { groups: { type: "array", items: { type: "string", enum: groups }, minItems: 1, description: "The groups to load." } }, required: ["groups"], additionalProperties: false },
      annotations: { title: "Load more OpenClaude Desktop tools", readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    };
  }
  /**
   * The tool a call reaches under its name. A shared name goes to the tool this connection's last tools/list showed the
   * core (the schema the model is using), not to whatever the session's state picks now: a core that doesn't read the
   * list again keeps the tool it knows. Without such a list, servedEntry decides. Either way, arguments that only the
   * other tool of that name takes (preview's ref / selector, computer use's coordinate …) mean the core is using that
   * one's schema, and it is that one that runs.
   */
  const calledEntry = (entry, identity, connection, args) => {
    const alternates = entry ? shared.get(entry.tool.name) : null;
    if (!alternates?.length) return servedEntry(entry, identity);
    const candidates = [entry, ...alternates].filter((candidate) => isGroupEnabled(candidate.group));
    const listedGroup = connection?.listedShared?.get(entry.tool.name);
    let chosen = candidates.find((candidate) => candidate.group === listedGroup) ?? servedEntry(entry, identity);
    const keys = args && typeof args === "object" ? Object.keys(args) : [];
    const fits = (candidate) => {
      const properties = candidate.tool.inputSchema?.properties;
      return !properties || typeof properties !== "object" || keys.every((key) => Object.hasOwn(properties, key));
    };
    if (!fits(chosen)) chosen = candidates.find(fits) ?? chosen;
    return chosen;
  };
  /**
   * tools/list. connection: the server connection asking (deferred groups apply to it); none = every tool. record: this
   * list is the core's answer (the socket's list request), so which tool of each shared name it showed is kept for the
   * connection's calls (calledEntry); a list read for the app itself (sessionToolLists) doesn't change that.
   */
  function listTools(connection = null, { record = false } = {}) {
    const listed = typeof isGroupListed === "function" ? isGroupListed : isGroupEnabled;
    const defer = connection ? deferred(connection) : new Set();
    // A list for the app itself (no connection) shows every surface's tools; a connection's, its session's surface only.
    const eligible = [...tools.values()]
      .map((entry) => servedEntry(entry, connection?.identity))
      .filter((entry) => listed(entry.group) && (connection ? offered(entry, connection.identity, connection.folder) : servedToCore(entry, null)));
    const eager = eligible.filter((entry) => !defer.has(entry.group));
    const loaded = [];
    if (connection?.loaded?.size) {
      for (const group of connection.loaded) {
        if (!defer.has(group)) continue;
        for (const entry of eligible) if (entry.group === group) loaded.push(entry);
      }
    }
    if (record && connection) connection.listedShared = new Map([...eager, ...loaded].filter(({ tool }) => shared.has(tool.name)).map(({ tool, group }) => [tool.name, group]));
    const formatTool = ({ tool }) => ({
      name: tool.name,
      ...(typeof tool.title === "string" ? { title: tool.title } : {}),
      description: tool.description,
      inputSchema: tool.inputSchema && typeof tool.inputSchema === "object" ? tool.inputSchema : { type: "object", properties: {} },
      ...(tool.annotations && typeof tool.annotations === "object" ? { annotations: tool.annotations } : {}),
    });
    // load_tools: for a connection that keeps one definition (keepsLoadTool), every group it can load stays right after
    // the eager tools so newly loaded groups append strictly at the tail without shifting the cached prefix.
    const stable = keepsLoadTool(connection);
    const groups = stable ? loadableGroups(connection) : pendingGroups(connection);
    const loader = groups.length ? [loadToolDefinition(groups, { stable })] : [];
    return stable
      ? [...eager.map(formatTool), ...loader, ...loaded.map(formatTool)]
      : [...eager.map(formatTool), ...loaded.map(formatTool), ...loader];
  }
  /** context-breakdown (session rail Context card): the tool definitions a session's code_desktop server lists to its
   * core right now (`tools`, load_tools included while groups wait) and the deferred groups' tools it does not list yet
   * (`deferred`). A session without a live server is answered as a fresh one (nothing loaded). */
  function sessionToolLists(threadId) {
    const named = (identity) => (typeof identity === "string" && START_TOKEN.test(identity) ? startTokens.get(identity) ?? null : identity);
    const connection = [...connections, ...[...httpConnections.values()].reverse()].find((entry) => named(entry.identity) === threadId) ?? { identity: threadId, loaded: new Set() };
    const listed = typeof isGroupListed === "function" ? isGroupListed : isGroupEnabled;
    const pending = new Set(pendingGroups(connection));
    const deferredTools = [...tools.values()].filter((entry) => pending.has(entry.group) && listed(entry.group) && offered(entry, connection.identity, connection.folder))
      .map(({ tool }) => ({ name: tool.name, description: tool.description, inputSchema: tool.inputSchema && typeof tool.inputSchema === "object" ? tool.inputSchema : { type: "object", properties: {} } }));
    return { tools: listTools(connection), deferred: deferredTools };
  }
  /** Apply load_tools group additions to a connection; returns { changed, result }. */
  function applyLoadGroups(connection, args) {
    const pending = pendingGroups(connection);
    const asked = [...new Set((Array.isArray(args?.groups) ? args.groups : []).filter((group) => typeof group === "string"))];
    const chosen = asked.filter((group) => pending.includes(group));
    const unknown = asked.filter((group) => !pending.includes(group) && !connection.loaded?.has(group));
    if (!chosen.length) {
      if (asked.length && !unknown.length) return { changed: false, result: { content: [{ type: "text", text: `Already loaded: ${asked.join(", ")}.` }] } };
      return { changed: false, result: { content: [{ type: "text", text: `Nothing to load${unknown.length ? ` (unknown: ${unknown.join(", ")})` : ""}. Groups not loaded yet: ${pending.join(", ") || "none"}.` }], isError: !!unknown.length } };
    }
    connection.loaded ??= new Set();
    for (const group of chosen) connection.loaded.add(group);
    const names = [...tools.values()].filter((entry) => chosen.includes(entry.group) && offered(entry, connection.identity, connection.folder)).map(({ tool }) => tool.name);
    return { changed: true, result: { content: [{ type: "text", text: `Loaded ${chosen.join(", ")}: ${names.join(", ")}. They are available from your next step.` }] } };
  }
  /** load_tools on one connection: the groups join its list, and the core is told to read it again. */
  function loadGroups(connection, args) {
    const { changed, result } = applyLoadGroups(connection, args);
    if (!changed) return result;
    // The result waits for the core to read the list again: OpenCode re-lists in its tools/list_changed handler while
    // the next step's tools are already being resolved, so a result sent at once reaches a step without the tools
    // ("Model tried to call unavailable tool"). Held until this connection's next tools/list was answered (plus a
    // moment for the core to take it in), at most LIST_WAIT_MS for a core that never lists again.
    const listed = new Promise((resolve) => {
      let timer = null;
      const done = () => { clearTimeout(timer); connection.listWaiters?.delete(wake); resolve(); };
      const wake = () => { clearTimeout(timer); timer = setTimeout(done, LIST_SETTLE_MS); timer.unref?.(); };
      connection.listWaiters ??= new Set();
      connection.listWaiters.add(wake);
      timer = setTimeout(done, LIST_WAIT_MS);
      timer.unref?.();
      connection.closed?.then(done);
    });
    connection.send({ type: "list_changed" });
    return listed.then(() => result);
  }

  /** The session a server's identity names: a bound start token, a thread id, else Codex's _meta.threadId. */
  function sessionFor(identity, meta = {}, { scoped = false } = {}) {
    // The server's own identity wins; a per-call one (meta.session, see agent-tools-server.mjs) serves a shared server.
    // A server holding a session's own credential (scoped) acts for that session only. A call the core itself names
    // a thread for (Codex's _meta.threadId: one server per thread, never shared) never takes the per-call session: that
    // is a tool argument the model writes, so a Codex thread's server could otherwise act on any session it names.
    const coreThread = typeof meta?.threadId === "string" && !!meta.threadId;
    let named = typeof identity === "string" && identity ? identity : !scoped && !coreThread && typeof meta?.session === "string" && meta.session ? meta.session : null;
    if (named && START_TOKEN.test(named)) named = startTokens.get(named) ?? null;
    if (scoped && !named) return null;
    return resolveSession(named, { threadId: !scoped && typeof meta?.threadId === "string" ? meta.threadId : null });
  }

  const ids = (value) => (typeof value === "string" && value && value.length <= 200 ? value : null);
  /** The thread/conversation/agent the core says is calling (_meta.threadId / conversationId / agentId), else null. */
  const callerOf = (meta) => ids(meta?.threadId) ?? ids(meta?.conversationId) ?? ids(meta?.conversation_id) ?? ids(meta?.agentId) ?? ids(meta?.agent_id);
  const subAgentCall = (meta, sessionId, connection = null) => {
    const caller = callerOf(meta);
    if (meta?.subAgent === true || meta?.subagent === true || connection?.subAgent === true) return true;
    if (ids(meta?.agentId) || ids(meta?.agent_id)) return true;
    if (caller && caller !== sessionId) return true;
    try { return isSubAgent({ sessionId, caller, meta, connection }) === true; } catch { return false; }
  };
  const loadCallerIsSubAgent = (identity, meta, scoped, connection) => {
    try {
      const safe = meta && typeof meta === "object" ? meta : {};
      const session = sessionFor(identity, safe, { scoped });
      return session?.id ? subAgentCall(safe, session.id, connection) : false;
    } catch { return false; }
  };
  function context(session, signal, meta = {}, connection = null) {
    const caller = callerOf(meta);
    const subAgent = subAgentCall(meta, session.id, connection);
    const ctx = {
      sessionId: session.id,
      cwd: session.cwd ?? null,
      signal,
      // The core's own names for this call, when it sends them (Codex: _meta.callId / _meta.itemId), and the thread
      // calling (thread; subAgent: a sub-agent thread/conversation of the session, not the session's own).
      call: { callId: ids(meta?.callId), itemId: ids(meta?.itemId), thread: caller, subAgent },
      requestApproval: (request = {}, options = {}) => requestApproval(session, request, { ...options, signal: options?.signal ?? signal, call: options?.call ?? ctx.call }),
      log: (...args) => logger.log?.("[agent tools]", session.id, ...args),
    };
    for (const [name, factory] of services) {
      Object.defineProperty(ctx, name, { enumerable: true, configurable: true, get() { const value = factory(session, ctx); Object.defineProperty(ctx, name, { value, enumerable: true }); return value; } });
    }
    return ctx;
  }

  async function call(identity, { name, arguments: args = {}, meta = {} } = {}, signal, { scoped = false, connection = null } = {}) {
    await ready();
    const entry = calledEntry(tools.get(name), identity ?? (typeof meta?.threadId === "string" ? meta.threadId : null), connection, args);
    if (!entry || !isGroupEnabled(entry.group)) throw new Error(entry ? `${name} is turned off in OpenClaude Desktop’s settings.` : `Unknown tool: ${name}`);
    if (!servedToCore(entry, identity)) throw new Error(`${name} isn’t offered to this agent: use its own ${entry.native ?? name} tool.`);
    const session = sessionFor(identity, meta, { scoped });
    if (!session?.id) throw new Error("This tool works only in an OpenClaude Desktop session.");
    // A surface's tools (a module's `surfaces`) answer that surface's sessions only, whatever list the core holds.
    if (!servedToSurface(entry, typeof identity === "string" && identity ? identity : session.id)) throw new Error(`${name} isn’t available in this session.`);
    const caller = callerOf(meta);
    const subAgent = subAgentCall(meta, session.id, connection);
    if (entry.tool.mainOnly === true && subAgent)
      throw new Error(`${name} is for the main conversation only: a sub-agent can’t use it. Finish your task and report back; the main agent can use ${name} if it is needed.`);
    const refusal = refuseCall(session, name);
    if (typeof refusal === "string" && refusal) throw new Error(refusal);
    // The call's own signal: the connection's (or the relay's per-call cancel), and the session's turn being stopped.
    const controller = new AbortController();
    const forward = () => controller.abort(signal?.reason);
    if (signal?.aborted) controller.abort(signal.reason); else signal?.addEventListener?.("abort", forward, { once: true });
    const record = { controller, session: session.id, caller, subAgent };
    pendingCalls.add(record);
    try {
      const result = toolResult(await entry.tool.handler(args && typeof args === "object" ? args : {}, context(session, controller.signal, meta, connection)));
      rememberImages(session.id, name, result);
      return result;
    } catch (error) {
      return { content: [{ type: "text", text: String(error?.message || error).slice(0, MAX_TEXT) }], isError: true };
    } finally {
      signal?.removeEventListener?.("abort", forward);
      pendingCalls.delete(record);
    }
  }
  // The image a call returned, kept briefly by session and tool: some cores pass an MCP image to the model but report
  // only a placeholder text in their tool item (ZCode "[Attached image/png: MCP image]", Qwen "[Tool 'screenshot'
  // provided the following image data…]", Gemini "[Image: image/png]"), so main puts the picture back (recentImages).
  const IMAGE_KEEP_MS = 5 * 60 * 1000;
  const images = new Map(); // `${session}\u0000${tool}` → { content, at }
  function rememberImages(sessionId, tool, result) {
    const content = Array.isArray(result?.content) ? result.content.filter((part) => part?.type === "image" && typeof part.data === "string") : [];
    const key = `${sessionId}\u0000${tool}`;
    if (!content.length) { images.delete(key); return; }
    images.delete(key);
    images.set(key, { content, at: Date.now() });
    while (images.size > 50) images.delete(images.keys().next().value);
  }
  /** The image blocks the session's latest call of `tool` returned (within a few minutes), else null. */
  function recentImages(sessionId, tool) {
    const entry = images.get(`${sessionId}\u0000${tool}`);
    return entry && Date.now() - entry.at <= IMAGE_KEEP_MS ? entry.content.map((part) => ({ ...part })) : null;
  }

  function cancelWhere(match, reason) {
    let count = 0;
    for (const record of [...pendingCalls]) {
      if (match(record) && !record.controller.signal.aborted) { record.controller.abort(new Error(reason)); count += 1; }
    }
    return count;
  }
  /** The session ends (archived, removed): every tool call for it still running is cancelled, its sub-agents' too. */
  function cancelSession(sessionId, reason = "The turn was stopped.") {
    if (typeof sessionId !== "string" || !sessionId) return 0;
    return cancelWhere((record) => record.session === sessionId || record.caller === sessionId, reason);
  }
  /**
   * A thread's turn ended or was stopped: the calls that thread made are cancelled (their approval sheets close). A
   * call whose core named no calling thread counts as its session's own; a sub-agent's call (Codex names its thread)
   * waits for that sub-agent's own turn instead.
   */
  function cancelThread(threadId, reason = "The turn was stopped.") {
    if (typeof threadId !== "string" || !threadId) return 0;
    return cancelWhere((record) => record.caller === threadId || (!record.caller && !record.subAgent && record.session === threadId), reason);
  }

  function serve(socket) {
    let authed = false, identity = null, scoped = false, buffer = "";
    const controller = new AbortController();
    const callControllers = new Map(); // channel request id → the call's AbortController
    const send = (message) => { if (!socket.destroyed) socket.write(JSON.stringify(message) + "\n"); };
    let closed = null;
    const entry = { socket, send, get identity() { return identity; }, closed: new Promise((resolve) => { closed = resolve; }), listWaiters: new Set(), loaded: null, folder: null, subAgent: false };
    socket.setEncoding("utf8");
    const authTimer = setTimeout(() => { if (!authed) socket.destroy(); }, 5000);
    socket.on("data", (chunk) => {
      buffer += chunk;
      if (buffer.length > MAX_LINE) { socket.destroy(); return; }
      let newline;
      while ((newline = buffer.indexOf("\n")) >= 0) {
        const line = buffer.slice(0, newline);
        buffer = buffer.slice(newline + 1);
        let message;
        try { message = JSON.parse(line); } catch { socket.destroy(); return; }
        if (!authed) {
          const named = typeof message?.session === "string" && message.session && message.session.length <= 200 ? message.session : null;
          // The channel's secret (any session), else the named session's own credential (that session only).
          const master = message?.type === "hello" && safeEqual(message.token ?? "", token);
          if (!master && !(message?.type === "hello" && named && safeEqual(message.token ?? "", sessionTokenFor(token, named)))) { socket.destroy(); return; }
          authed = true;
          clearTimeout(authTimer);
          identity = named;
          scoped = !master;
          // What this server's model already loaded with load_tools: kept per identity and folder, so a server the core
          // restarts (OpenCode disposes its instance on a config change) starts with the groups the model was told it has.
          entry.loaded = rememberedLoads(identity, message?.cwd);
          // The folder it runs in: what a server that names no session is listed by (surfaceOf).
          entry.folder = folderOf(message?.cwd);
          entry.subAgent = message?.subAgent === true;
          connections.add(entry);
          // The welcome names the session's instructions when they aren't the ones the server sends by itself (a Cowork
          // session's: agent-tools-instructions.cjs); the server answers its core's initialize with them.
          const instructions = instructionsFor(surfaceOf(identity, entry.folder));
          send({ type: "welcome", ...(instructions !== INSTRUCTIONS ? { instructions } : {}) });
          continue;
        }
        // notifications/cancelled from the core, relayed for one call of this connection.
        if (message?.type === "cancel") { if (typeof message.id === "number") callControllers.get(message.id)?.abort(new Error("The call was cancelled.")); continue; }
        const { id, method, params } = message ?? {};
        if (typeof id !== "number") continue;
        let work;
        // P2-24: load_tools changes the tool list of the whole connection (the main conversation's next request), so a
        // sub-agent's call is refused like a mainOnly tool's; the main agent loads what the task needs.
        if (method === "call" && params?.name === LOAD_TOOL) work = ready().then(() => loadCallerIsSubAgent(identity, params?.meta, scoped, entry)
          ? { content: [{ type: "text", text: `${LOAD_TOOL} is for the main conversation only: a sub-agent can’t change the session’s tools. Work with the tools you have and report back; the main agent can load more if they are needed.` }], isError: true }
          : loadGroups(entry, params?.arguments));
        else if (method === "call") {
          const own = new AbortController();
          const forward = () => own.abort(controller.signal.reason);
          controller.signal.addEventListener("abort", forward, { once: true });
          callControllers.set(id, own);
          work = call(identity, params, own.signal, { scoped, connection: entry }).finally(() => { controller.signal.removeEventListener("abort", forward); if (callControllers.get(id) === own) callControllers.delete(id); });
        } else if (method === "list") {
          // load_tools results waiting for this list (registered before it was asked): released once it is answered.
          const waiting = [...entry.listWaiters];
          work = ready().then(() => ({ tools: listTools(entry, { record: true }) }));
          work.finally(() => { for (const wake of waiting) wake(); }).catch(() => {});
        } else work = Promise.reject(new Error("Unknown request."));
        work.then((result) => send({ id, result }), (error) => send({ id, error: { message: String(error?.message || error) } }));
      }
    });
    const drop = () => { clearTimeout(authTimer); controller.abort(); connections.delete(entry); closed(); };
    socket.on("close", drop);
    socket.on("error", drop);
  }

  // --- Loopback Streamable HTTP MCP transport: lets HTTP-capable cores (e.g. Antigravity `agy acp`, which advertises
  // mcpCapabilities.http: true) connect straight to the main process in ~20 ms instead of spawning an Electron Helper
  // subprocess (~445 ms) per session/new or session/resume. Strictly bound to 127.0.0.1 with timing-safe Bearer auth.
  function dropHttpConnection(mcpSessionId) {
    const entry = httpConnections.get(mcpSessionId);
    if (!entry) return;
    httpConnections.delete(mcpSessionId);
    entry.controller.abort(new Error("The MCP session closed."));
    for (const stream of entry.sseStreams) { try { stream.end(); } catch { /* closed */ } }
    entry.sseStreams.clear();
  }
  function createHttpEntry(mcpSessionId, { identity, scoped, cwd }) {
    const controller = new AbortController();
    const sseStreams = new Set();
    const entry = {
      id: mcpSessionId,
      http: true,
      identity,
      scoped,
      loaded: rememberedLoads(identity, cwd),
      folder: folderOf(cwd),
      subAgent: false,
      listWaiters: new Set(),
      callControllers: new Map(),
      sseStreams,
      controller,
      send(message) {
        if (message?.type !== "list_changed") return;
        const payload = `event: message\ndata: ${JSON.stringify({ jsonrpc: "2.0", method: "notifications/tools/list_changed" })}\n\n`;
        for (const stream of [...sseStreams]) {
          try { if (!stream.destroyed && !stream.writableEnded) stream.write(payload); else sseStreams.delete(stream); }
          catch { sseStreams.delete(stream); }
        }
      },
    };
    httpConnections.set(mcpSessionId, entry);
    while (httpConnections.size > MAX_HTTP_CONNECTIONS) dropHttpConnection(httpConnections.keys().next().value);
    return entry;
  }
  function decodeSafe(value) {
    if (typeof value !== "string" || !value) return null;
    try { return decodeURIComponent(value); } catch { return value; }
  }
  function authenticateHttp(req) {
    // Reject cross-origin browser requests and DNS-rebinding Host headers.
    if (req.headers.origin !== undefined) return { status: 403 };
    const hostHeader = typeof req.headers.host === "string" ? req.headers.host.trim().toLowerCase() : "";
    if (httpPort && hostHeader && hostHeader !== `127.0.0.1:${httpPort}` && hostHeader !== `localhost:${httpPort}`) return { status: 403 };
    const rawUrl = typeof req.url === "string" ? req.url : "";
    const pathname = rawUrl.split("?")[0];
    let pathSession = null;
    if (pathname === "/mcp") {
      pathSession = null;
    } else if (pathname.startsWith("/mcp/")) {
      const rest = pathname.slice("/mcp/".length);
      if (!rest || rest.includes("/")) return { status: 404 };
      pathSession = decodeSafe(rest);
    } else {
      return { status: 404 };
    }
    const headerSession = typeof req.headers["x-code-desktop-session"] === "string" ? decodeSafe(req.headers["x-code-desktop-session"]) : null;
    const namedRaw = pathSession ?? headerSession;
    const named = typeof namedRaw === "string" && namedRaw && namedRaw.length <= 200 ? namedRaw : null;
    const authHeader = typeof req.headers.authorization === "string" ? req.headers.authorization.trim() : "";
    const bearer = /^Bearer\s+(.+)$/i.exec(authHeader)?.[1]?.trim() ?? "";
    if (!bearer) return { status: 401 };
    const master = safeEqual(bearer, token);
    const scopedMatch = Boolean(named && safeEqual(bearer, sessionTokenFor(token, named)));
    if (!master && !scopedMatch) return { status: 401 };
    const rawCwd = typeof req.headers["x-code-desktop-cwd"] === "string" ? decodeSafe(req.headers["x-code-desktop-cwd"]) : null;
    const cwd = typeof rawCwd === "string" && isAbsoluteHostPath(rawCwd, { platform }) && !isDevicePath(rawCwd, { platform }) && !rawCwd.includes("\0") ? rawCwd : null;
    return { status: 200, identity: named, scoped: !master, cwd };
  }
  function serveHttp(req, res) {
    const auth = authenticateHttp(req);
    if (auth.status !== 200) { res.writeHead(auth.status); res.end(); return; }
    const headerSessionId = typeof req.headers["mcp-session-id"] === "string" && req.headers["mcp-session-id"].trim() ? req.headers["mcp-session-id"].trim() : null;
    const matchingEntry = (sid) => {
      if (!sid) return null;
      const existing = httpConnections.get(sid);
      if (!existing || existing.identity !== auth.identity || existing.scoped !== auth.scoped) return null;
      // Touch LRU order.
      httpConnections.delete(sid);
      httpConnections.set(sid, existing);
      return existing;
    };
    if (req.method === "DELETE") {
      const existing = matchingEntry(headerSessionId);
      if (existing) dropHttpConnection(existing.id);
      res.writeHead(204);
      res.end();
      return;
    }
    if (req.method === "GET") {
      const entry = matchingEntry(headerSessionId) ?? createHttpEntry(headerSessionId || crypto.randomUUID(), auth);
      res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-cache", Connection: "keep-alive", "Mcp-Session-Id": entry.id });
      res.write(": connected\n\n");
      entry.sseStreams.add(res);
      res.on("close", () => entry.sseStreams.delete(res));
      return;
    }
    if (req.method !== "POST") { res.writeHead(405, { Allow: "POST, GET, DELETE" }); res.end(); return; }
    const chunks = [];
    let total = 0;
    let overflow = false;
    req.on("data", (chunk) => {
      total += chunk.length;
      if (total > MAX_LINE) { overflow = true; res.writeHead(413); res.end(); req.destroy(); return; }
      chunks.push(chunk);
    });
    req.on("end", () => {
      if (overflow) return;
      let message;
      try { message = JSON.parse(Buffer.concat(chunks).toString("utf8")); }
      catch { res.writeHead(400, { "Content-Type": "application/json" }); res.end(JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } })); return; }
      const { id, method, params } = message ?? {};
      const isRequest = id !== undefined && id !== null;
      if (!method) { res.writeHead(202); res.end(); return; }
      const existing = matchingEntry(headerSessionId);
      if (!isRequest) {
        if (method === "notifications/cancelled" && existing && params && (typeof params.requestId === "number" || typeof params.requestId === "string")) {
          existing.callControllers.get(`${typeof params.requestId}:${params.requestId}`)?.abort(new Error("The call was cancelled."));
        }
        res.writeHead(202);
        res.end();
        return;
      }
      const sendJson = (payload, sessionId) => {
        if (res.writableEnded || res.destroyed) return;
        res.writeHead(200, { "Content-Type": "application/json", ...(sessionId ? { "Mcp-Session-Id": sessionId } : {}) });
        res.end(JSON.stringify(payload));
      };
      const replyHttp = (result, sessionId) => sendJson({ jsonrpc: "2.0", id, result }, sessionId);
      const failHttp = (code, msg, sessionId) => sendJson({ jsonrpc: "2.0", id, error: { code, message: msg } }, sessionId);
      const ensureEntry = () => existing ?? createHttpEntry(crypto.randomUUID(), auth);
      void (async () => {
        switch (method) {
          case "initialize": {
            const entry = createHttpEntry(crypto.randomUUID(), auth);
            const requested = typeof params?.protocolVersion === "string" ? params.protocolVersion : HTTP_PROTOCOL_VERSIONS[0];
            const instructions = instructionsFor(surfaceOf(entry.identity, entry.folder));
            return replyHttp({
              protocolVersion: HTTP_PROTOCOL_VERSIONS.includes(requested) ? requested : HTTP_PROTOCOL_VERSIONS[0],
              capabilities: { tools: { listChanged: true } },
              serverInfo: HTTP_SERVER_INFO,
              instructions,
            }, entry.id);
          }
          case "ping": return replyHttp({}, existing?.id);
          case "tools/list": {
            const entry = ensureEntry();
            const waiting = [...entry.listWaiters];
            await ready();
            const listed = listTools(entry, { record: true });
            for (const wake of waiting) wake();
            return replyHttp({ tools: listed }, entry.id);
          }
          case "tools/call": {
            const entry = ensureEntry();
            const name = typeof params?.name === "string" ? params.name : "";
            const args = params?.arguments && typeof params.arguments === "object" && !Array.isArray(params.arguments) ? { ...params.arguments } : {};
            const meta = params?._meta && typeof params._meta === "object" ? params._meta : {};
            const id200 = (value) => (typeof value === "string" && value && value.length <= 200 ? value : null);
            const forwardedMeta = {
              threadId: id200(meta.threadId),
              session: null,
              callId: id200(meta.callId),
              itemId: id200(meta.itemId),
              ...(id200(meta.conversationId) ? { conversationId: id200(meta.conversationId) } : {}),
              ...(id200(meta.conversation_id) ? { conversation_id: id200(meta.conversation_id) } : {}),
              ...(id200(meta.agentId) ? { agentId: id200(meta.agentId) } : {}),
              ...(id200(meta.agent_id) ? { agent_id: id200(meta.agent_id) } : {}),
              ...(meta.subAgent === true || meta.subagent === true ? { subAgent: true } : {}),
            };
            if (name === LOAD_TOOL) {
              await ready();
              if (loadCallerIsSubAgent(entry.identity, forwardedMeta, entry.scoped, entry)) {
                return replyHttp({ content: [{ type: "text", text: `${LOAD_TOOL} is for the main conversation only: a sub-agent can’t change the session’s tools. Work with the tools you have and report back; the main agent can load more if they are needed.` }], isError: true }, entry.id);
              }
              const { changed, result } = applyLoadGroups(entry, args);
              if (changed) {
                entry.send({ type: "list_changed" });
                const accept = typeof req.headers.accept === "string" ? req.headers.accept : "";
                if (accept.includes("text/event-stream") && !res.writableEnded && !res.destroyed) {
                  // Streamable HTTP SSE response delivers notifications/tools/list_changed inline so HTTP MCP clients
                  // (agy acp) immediately re-fetch tools/list without needing a persistent GET SSE channel.
                  res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-cache", "Mcp-Session-Id": entry.id });
                  res.write(`event: message\ndata: ${JSON.stringify({ jsonrpc: "2.0", method: "notifications/tools/list_changed" })}\n\n`);
                  res.write(`event: message\ndata: ${JSON.stringify({ jsonrpc: "2.0", id, result })}\n\n`);
                  res.end();
                  return;
                }
              }
              return replyHttp(result, entry.id);
            }
            const own = new AbortController();
            const forward = () => own.abort(entry.controller.signal.reason);
            entry.controller.signal.addEventListener("abort", forward, { once: true });
            const reqKey = `${typeof id}:${id}`;
            entry.callControllers.set(reqKey, own);
            const onResClose = () => { if (!res.writableEnded) own.abort(new Error("The client disconnected.")); };
            res.on("close", onResClose);
            try {
              const result = await call(entry.identity, { name, arguments: args, meta: forwardedMeta }, own.signal, { scoped: entry.scoped, connection: entry });
              return replyHttp(result && Array.isArray(result.content) ? result : { content: [{ type: "text", text: String(result ?? "") }] }, entry.id);
            } catch (error) {
              return replyHttp({ content: [{ type: "text", text: error?.message || String(error) }], isError: true }, entry.id);
            } finally {
              res.off("close", onResClose);
              entry.controller.signal.removeEventListener("abort", forward);
              if (entry.callControllers.get(reqKey) === own) entry.callControllers.delete(reqKey);
            }
          }
          case "resources/list": return replyHttp({ resources: [] }, existing?.id);
          case "resources/templates/list": return replyHttp({ resourceTemplates: [] }, existing?.id);
          case "prompts/list": return replyHttp({ prompts: [] }, existing?.id);
          default: return failHttp(-32601, `Method not found: ${method}`, existing?.id);
        }
      })().catch((error) => failHttp(-32603, error?.message || "Internal error", existing?.id));
    });
  }

  async function startHttp() {
    try {
      const hs = http.createServer(serveHttp);
      await new Promise((resolve, reject) => {
        hs.once("error", reject);
        hs.listen(0, "127.0.0.1", () => { hs.off("error", reject); resolve(); });
      });
      const addr = hs.address();
      if (addr && typeof addr === "object" && addr.port > 0) {
        httpServer = hs;
        httpPort = addr.port;
        httpUrl = `http://127.0.0.1:${addr.port}/mcp`;
      } else {
        try { hs.close(); } catch {}
      }
    } catch (error) {
      // Restricted sandboxes (e.g. netjail without TCP listen) degrade cleanly to the unix socket + stdio relay.
      logger.warn?.(`agent tools http: ${error?.message || error}`);
      httpServer = null;
      httpPort = null;
      httpUrl = null;
    }
  }
  const channel = () => ({ socketPath, token, ...(httpUrl ? { httpUrl } : {}) });
  async function start() {
    if (server) return channel();
    if (platform === "win32") { starting ??= startPipe().finally(() => { starting = null; }); return starting; }
    await ready();
    // A unix socket path is limited to ~104 bytes: a long temp root falls back to /tmp (still a private 0700 dir).
    const base = path.join(tmpRoot, "cd-tools-XXXXXX", "s").length <= 100 ? tmpRoot : "/tmp";
    dir = fs.mkdtempSync(path.join(base, "cd-tools-"));
    fs.chmodSync(dir, 0o700);
    socketPath = path.join(dir, "s");
    server = net.createServer(serve);
    await new Promise((resolve, reject) => { server.once("error", reject); server.listen(socketPath, () => { server.off("error", reject); resolve(); }); });
    try { fs.chmodSync(socketPath, 0o600); } catch { /* best effort: the directory is 0700 */ }
    if (enableHttp) await startHttp();
    return channel();
  }
  // Windows has no filesystem unix sockets: a named pipe of a random name (the token still guards it). One start at a
  // time; only a listening pipe is handed to cores (launchEnv / codexArgs read socketPath), and a failed start leaves
  // nothing behind, so the next start() retries (main.cjs).
  let starting = null;
  async function startPipe() {
    await ready();
    const where = `\\\\.\\pipe\\openclaude-tools-${crypto.randomBytes(12).toString("hex")}`;
    const candidate = net.createServer(serve);
    try {
      await new Promise((resolve, reject) => { candidate.once("error", reject); candidate.listen(where, () => { candidate.off("error", reject); resolve(); }); });
    } catch (error) {
      try { candidate.close(); } catch { /* never listened */ }
      throw error;
    }
    server = candidate; socketPath = where;
    if (enableHttp) await startHttp();
    return channel();
  }
  function stop() {
    for (const { socket } of connections) socket.destroy();
    connections.clear();
    for (const id of [...httpConnections.keys()]) dropHttpConnection(id);
    httpConnections.clear();
    try { httpServer?.closeAllConnections?.(); } catch { /* closed */ }
    try { httpServer?.close(); } catch { /* closed */ }
    httpServer = null;
    httpPort = null;
    httpUrl = null;
    try { server?.close(); } catch { /* closed */ }
    server = null;
    if (dir) { try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* best effort */ } }
    dir = null;
    socketPath = null;
  }

  // How a core starts the stdio server.
  const serverCommand = () => ({ command, args: [serverScript], env: runAsNode ? { ELECTRON_RUN_AS_NODE: "1" } : {} });
  /** The variables every core gets: where the channel is, its secret, and the server definition (for bridges). */
  function launchEnv() {
    if (!socketPath) return {};
    return {
      CODE_DESKTOP_AGENT_TOOLS_SOCKET: socketPath,
      CODE_DESKTOP_AGENT_TOOLS_TOKEN: token,
      ...(httpUrl ? { CODE_DESKTOP_AGENT_TOOLS_HTTP_URL: httpUrl } : {}),
      // instructions: for bridges whose agent never shows the model an MCP server's initialize instructions (ZCode).
      CODE_DESKTOP_AGENT_TOOLS_SERVER: JSON.stringify({ name: SERVER_NAME, ...serverCommand(), instructions: INSTRUCTIONS }),
    };
  }
  /**
   * Codex's `-c` launch overrides: the server definition (never written to ~/.codex/config.toml). The secret and
   * socket reach the server through env_vars (Codex forwards only listed variables), so they never appear in the
   * command line; the per-session identity is a thread-level config override (sessionConfig).
   */
  function codexArgs() {
    if (!socketPath) return [];
    const { command: program, args, env } = serverCommand();
    const toml = (value) => JSON.stringify(value);
    const out = [
      "-c", `mcp_servers.${SERVER_NAME}.command=${toml(program)}`,
      "-c", `mcp_servers.${SERVER_NAME}.args=${toml(args)}`,
      "-c", `mcp_servers.${SERVER_NAME}.env_vars=${toml(["CODE_DESKTOP_AGENT_TOOLS_SOCKET", "CODE_DESKTOP_AGENT_TOOLS_TOKEN"])}`,
      "-c", `mcp_servers.${SERVER_NAME}.startup_timeout_sec=30`,
      "-c", `mcp_servers.${SERVER_NAME}.tool_timeout_sec=600`,
      // The app's own tools act on this session's panes only and ask the user themselves where it matters
      // (ctx.requestApproval), so Codex doesn't raise its own MCP approval for each call; a tool that wants Codex's
      // prompt says `approval: "prompt"`.
      "-c", `mcp_servers.${SERVER_NAME}.default_tools_approval_mode="approve"`,
    ];
    // The channel's secret is for the server only: Codex's shells inherit its environment (shell_environment_policy
    // keeps *TOKEN* names by default), so a command the agent runs would otherwise be able to drive any session's
    // terminal and preview tools. Blank them for every command, as the Codex endpoint key is (prefs/codex-provider.mjs).
    for (const key of ["CODE_DESKTOP_AGENT_TOOLS_TOKEN", "CODE_DESKTOP_AGENT_TOOLS_SOCKET", "CODE_DESKTOP_AGENT_TOOLS_SERVER", "CODE_DESKTOP_AGENT_TOOLS_HTTP_URL"]) out.push("-c", `shell_environment_policy.set.${key}=""`);
    // A tool that takes the place of one Codex has built in (codexBuiltin: agent-tools/turn-plan.mjs update_plan) turns
    // Codex's own off, so its model sees one tool of that name (config [tools] <name>.enabled).
    for (const { tool } of tools.values()) if (typeof tool.codexBuiltin === "string" && /^[a-z_]{1,64}$/.test(tool.codexBuiltin)) out.push("-c", `tools.${tool.codexBuiltin}.enabled=false`);
    for (const { tool } of tools.values()) if (tool.approval === "prompt") out.push("-c", `mcp_servers.${SERVER_NAME}.tools.${tool.name}.approval_mode="prompt"`);
    for (const [key, value] of Object.entries(env)) out.push("-c", `mcp_servers.${SERVER_NAME}.env.${key}=${toml(value)}`);
    return out;
  }
  /** A thread id the server can name, or a fresh start token for a thread/start (bound once the core answers). */
  function sessionIdentity(threadId) {
    if (typeof threadId === "string" && threadId) return threadId;
    const minted = `start-${crypto.randomUUID()}`;
    startTokens.set(minted, null);
    if (startTokens.size > 500) startTokens.delete(startTokens.keys().next().value);
    return minted;
  }
  function bindThread(identity, threadId) {
    if (typeof identity === "string" && startTokens.has(identity) && typeof threadId === "string" && threadId) startTokens.set(identity, threadId);
  }
  /** Codex thread/start|resume|fork `config` entry naming the session for that thread's MCP server. */
  /** A session's own credential (see the header): what a server started for that session alone may carry. */
  function sessionToken(session) {
    return typeof session === "string" && session ? sessionTokenFor(token, session) : null;
  }
  function sessionConfig(identity) {
    return { [`mcp_servers.${SERVER_NAME}.env.CODE_DESKTOP_AGENT_SESSION`]: identity };
  }
  function provide(name, factory) {
    if (typeof name !== "string" || !/^[A-Za-z_$][\w$]*$/.test(name) || ["sessionId", "cwd", "signal", "call", "requestApproval", "log"].includes(name)) throw new Error(`Invalid service name: ${name}`);
    if (typeof factory !== "function") throw new Error("A service is a function of the session.");
    services.set(name, factory);
  }
  /** Tell every running server its tool list changed (a Settings switch); `revision` counts the changes. */
  let revision = 0;
  function notifyListChanged() {
    revision += 1;
    for (const { send } of connections) send({ type: "list_changed" });
    for (const entry of httpConnections.values()) entry.send({ type: "list_changed" });
  }
  return {
    start, stop, ready, provide, call, cancelSession, cancelThread, recentImages, listTools, sessionToolLists, launchEnv, codexArgs, sessionIdentity, bindThread, sessionConfig, sessionToken, notifyListChanged,
    serverCommand, get socketPath() { return socketPath; }, get httpUrl() { return httpUrl; }, get connectionCount() { return connections.size + httpConnections.size; }, get revision() { return revision; }, SERVER_NAME,
  };
}

module.exports = { createAgentToolsHost, toolResult, sessionTokenFor, SERVER_NAME };
