// The prompt budget of a Cowork session on the connected core (engine-policy.mjs LOCAL_CORE_ENGINE, core-cowork.mjs).
//
// A core sends every tool definition and its whole skill catalog with each model request. A Cowork session got a Code
// session's: one "hi" on OpenCode 2.x went out with 141 tools and a 43K-character system prompt (32–40K input tokens)
// — 33 chrome-devtools tools and the app's preview / terminal tools for a Preview pane Cowork doesn't have, OpenCode's
// 45 browser tools, and 36K characters of skill descriptions. A Cowork session gets less:
//
//   1. the chrome-devtools MCP server off                     codeDesktop.tools.disabledServers  (COWORK_DISABLED_SERVERS)
//   2. the core's own browser tools off                       codeDesktop.tools.disabled         (COWORK_DISABLED_CORE_TOOLS)
//   3. a compact skill catalog (name + one short line each;   codeDesktop.skillCatalog           (COWORK_SKILL_CATALOG)
//      the skill itself still loads)
//   4. the app's Code-only tool groups behind load_tools      agent-tools-host.cjs deferredGroups (COWORK_DEFERRED_GROUPS)
//   5. a request prefix that stays put: newly loaded tools    codeDesktop.stablePrefix           (COWORK_STABLE_PREFIX)
//      after the ones already sent (not sorted in among them)
//   6. a load_tools definition that never changes             agent-tools-host.cjs stableLoadTool (stableLoadTool)
//      (4 moves tools into the request when the model loads a group; nothing already sent should change with it)
//
// 1–3 and 5 are hints on the core request (main.cjs requestRpc, applyCoworkPromptBudget), sent only to a core that knows
// them: codeDesktop.tools to one that reports capabilities.toolSelection (the gate main.cjs already uses for a session's
// own tool selection), codeDesktop.skillCatalog to one that reports capabilities.skillCatalog, else to OpenCode 2.x (the
// bridge that implements it), codeDesktop.stablePrefix only to one that reports capabilities.stablePrefix (never by a
// version; which of its two levels: COWORK_STABLE_PREFIX). Nothing here ever reaches a native core (surface-policy.mjs:
// UI-only request metadata must not leak into native core protocols).
//
// codeDesktop.tools replaces a session's selection on the core each time it is sent (opencode-bridge tools.js: a
// present `tools` replaces, an absent one keeps), and main sends the session's own selection (config.threadTools, the
// Tools menu) with every thread/start, thread/resume, turn/start, thread/goal/set and codeDesktop/commands/execute. So
// the budget is joined with that selection on each of them — the user's choices first, nothing twice — and is the same
// every time: the core's tool list doesn't move between turns. It is never written back to config.threadTools
// (applyCoworkPromptBudget answers the user's own selection for main to save), so changing a list below reaches the
// sessions that already exist.
//
// Code and Chat sessions, Cowork VM sessions and every other request are left exactly as they were (the same object,
// no field added).
import { coreCapabilities, coreForEngine } from '../core-registry.mjs';
import { normalizeSelection } from '../prefs/tool-profiles.mjs';
import { coreCoworkMetadata } from './core-cowork.mjs';

/** MCP servers a Cowork session runs without: chrome-devtools (devtools-mcp/index.cjs SERVER_NAME) debugs the Code
 * Preview pane's tabs (33 tools). */
export const COWORK_DISABLED_SERVERS = Object.freeze(['chrome-devtools']);

/**
 * A core's own tools a Cowork session runs without, by core id (core-registry.mjs): the names are that core's.
 * opencode: "browser" is the action OpenCode 2.x checks every browser_* tool under, so the one name takes all 45 out of
 * the request (opencode-bridge tools.js denyRules). They drive OpenCode's desktop browser, which is never attached to
 * an app session: every call answers "[browser.disconnected] No desktop browser is connected to this session". (The
 * first cut turned off only the 16 developer-diagnostics ones — browser_cpu_*, browser_heap_*, browser_trace_*,
 * browser_lighthouse, browser_network_*, browser_console, browser_frames — and kept 29 tools that could not work.)
 */
export const COWORK_DISABLED_CORE_TOOLS = Object.freeze({ opencode: Object.freeze(['browser']) });

/** The app's tool groups (agent-tools/*.mjs `group`) a Cowork connection gets only through load_tools, besides the ones
 * the core defers anyway (main.cjs agentToolsDeferred): the Preview pane, the user's Chrome, the Terminal pane, the
 * window layout, notebooks, background monitors and the user's other sessions. Cowork's own tools, the plan, the
 * transcript tools, widgets, notifications and the file handoff stay listed. */
export const COWORK_DEFERRED_GROUPS = Object.freeze(['preview', 'browser', 'terminal', 'window', 'notebook', 'monitor', 'sessions']);

/** codeDesktop.skillCatalog for a Cowork session. */
export const COWORK_SKILL_CATALOG = 'compact';

/**
 * codeDesktop.stablePrefix for a Cowork session, on a core that reports capabilities.stablePrefix (opencode-bridge: two
 * levels).
 *   "tools"  the tools of a request keep the order they first appeared in for the session, and tools that arrive later
 *            (a group loaded with load_tools, an MCP server that connected late) are added after them. OpenCode sorts
 *            its tools by name, so a loaded group landed in the middle of the list and rewrote everything after it:
 *            2% of the request before a load was still a prefix of the one after it; with this level, 88%. The system
 *            prompt and the messages are exactly what they were.
 *   true     that, and what only this session has — the environment block, the date, the developer instructions that
 *            name its folders — leaves the system prompt for a reminder block at the start of the first user message,
 *            so a new session's request shares its prefix with the last one's (98% instead of 8% where the system
 *            prompt comes before the tools).
 * The default is "tools": it changes no text the model reads. true moves instructions out of the system prompt into a
 * user message, and whether a model follows them as well from there has not been checked on a real model.
 */
export const COWORK_STABLE_PREFIX = 'tools';

// The requests main sends a session's tool selection with (main.cjs requestRpc), and the ones a thread's session-level
// hints (skillCatalog, stablePrefix) are set on.
const TOOL_METHODS = Object.freeze(['thread/start', 'thread/resume', 'turn/start', 'thread/goal/set', 'codeDesktop/commands/execute']);
const SESSION_METHODS = Object.freeze(['thread/start', 'thread/resume', 'turn/start']);

const majorVersion = (version) => { const match = /^(\d+)\./.exec(typeof version === 'string' ? version : ''); return match ? Number(match[1]) : null; };

/**
 * Whether a core (a serverInfo: { engine, engineVersion, capabilities }) reads codeDesktop.skillCatalog: what it
 * reports (capabilities.skillCatalog, true or false), else OpenCode 2.x and later.
 */
export function coreTakesSkillCatalog(core) {
  if (!core || typeof core !== 'object') return false;
  const reported = coreCapabilities(core).skillCatalog;
  if (typeof reported === 'boolean') return reported;
  const major = majorVersion(core.engineVersion);
  return coreForEngine(core.engine).id === 'opencode' && major !== null && major >= 2;
}

/**
 * Whether a core reads codeDesktop.stablePrefix (COWORK_STABLE_PREFIX): only one that reports
 * capabilities.stablePrefix true.
 */
export function coreTakesStablePrefix(core) {
  return !!core && typeof core === 'object' && coreCapabilities(core).stablePrefix === true;
}

/**
 * What a core takes of the budget:
 * { tools: {disabled, disabledServers} | null, skillCatalog: 'compact' | null, stablePrefix: 'tools' | true | null }.
 * tools: only for a core that reports capabilities.toolSelection; its `disabled` names only for the core they belong to.
 */
export function coworkBudgetFor(core) {
  const selects = !!core && typeof core === 'object' && core.capabilities?.toolSelection === true;
  return {
    tools: selects ? { disabled: [...(COWORK_DISABLED_CORE_TOOLS[coreForEngine(core.engine).id] ?? [])], disabledServers: [...COWORK_DISABLED_SERVERS] } : null,
    skillCatalog: coreTakesSkillCatalog(core) ? COWORK_SKILL_CATALOG : null,
    stablePrefix: coreTakesStablePrefix(core) ? COWORK_STABLE_PREFIX : null,
  };
}

/**
 * Whether a request is for a Cowork session on the connected core. thread/start: `started`, main made Cowork storage
 * for it (requestRpc coworkStart); any other request: its thread's recorded metadata (config.sessionMetadata).
 */
export function coworkCoreSession(method, params, { started = false, metadata = null } = {}) {
  if (method === 'thread/start') return started === true;
  const threadId = params?.threadId;
  return typeof threadId === 'string' && !!threadId && !!metadata && Object.hasOwn(metadata, threadId) && !!coreCoworkMetadata(metadata[threadId]);
}

// Two selections together: a's names first, then b's that a doesn't have (prefs/tool-profiles.mjs normalizeSelection).
const joined = (a, b) => normalizeSelection({ disabled: [...(a?.disabled ?? []), ...(b?.disabled ?? [])], disabledServers: [...(a?.disabledServers ?? []), ...(b?.disabledServers ?? [])] });

/**
 * Adds the budget's hints to a Cowork session's request, in place (params.codeDesktop is replaced by a copy).
 * @param {string} method
 * @param {object} params  the request as main is about to send it (the session's own codeDesktop.tools already on it)
 * @param {{ started?: boolean, metadata?: object | null, core?: object | null }} options  coworkCoreSession's, and the
 *        running core's serverInfo
 * @returns {{ userTools: object | null, tools: object | null, skillCatalog: string | null, stablePrefix: string | boolean | null } | null}
 *          null when the request was left as it was; else what was sent, and userTools: the selection the request had
 *          before (the user's own, which is what main saves for a new session)
 */
export function applyCoworkPromptBudget(method, params, { started = false, metadata = null, core = null } = {}) {
  if (!params || typeof params !== 'object' || !coworkCoreSession(method, params, { started, metadata })) return null;
  const budget = coworkBudgetFor(core);
  const session = SESSION_METHODS.includes(method);
  const withTools = !!budget.tools && TOOL_METHODS.includes(method), withCatalog = !!budget.skillCatalog && session, withPrefix = !!budget.stablePrefix && session;
  if (!withTools && !withCatalog && !withPrefix) return null;
  const hint = params.codeDesktop && typeof params.codeDesktop === 'object' && !Array.isArray(params.codeDesktop) ? params.codeDesktop : {};
  const userTools = normalizeSelection(hint.tools);
  const tools = withTools ? joined(userTools, budget.tools) : null;
  params.codeDesktop = { ...hint, ...(withTools ? { tools } : {}), ...(withCatalog ? { skillCatalog: budget.skillCatalog } : {}), ...(withPrefix ? { stablePrefix: budget.stablePrefix } : {}) };
  return { userTools, tools, skillCatalog: withCatalog ? budget.skillCatalog : null, stablePrefix: withPrefix ? budget.stablePrefix : null };
}

/**
 * Whether a tool-server connection's load_tools keeps one definition whatever was loaded (agent-tools-host.cjs
 * stableLoadTool): a Cowork session's. The model request carries every tool definition and a provider caches it by its
 * prefix, so a load_tools whose description shrank with each load rewrote everything after it. (Where the newly loaded
 * tools land in the request is the core's: OpenCode sorts its tools by name, core/src/tool.ts.)
 */
export const stableLoadTool = (surface) => surface === 'cowork';

/**
 * The app tool groups a tool-server connection waits for behind load_tools (agent-tools-host.cjs deferredGroups):
 * the core's own list (`base`, main.cjs agentToolsDeferred; empty for a core that can't defer, which defers nothing
 * here either), plus COWORK_DEFERRED_GROUPS for a Cowork session's connection. Any other surface: `base` itself.
 */
export function deferredGroupsFor(base, surface) {
  const list = Array.isArray(base) ? base : [];
  if (surface !== 'cowork' || !list.length) return list;
  return [...new Set([...list, ...COWORK_DEFERRED_GROUPS])];
}
