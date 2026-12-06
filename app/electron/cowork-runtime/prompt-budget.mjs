// The prompt budget for sessions on the connected core (engine-policy.mjs LOCAL_CORE_ENGINE, core-cowork.mjs).
//
// A core sends every tool definition and its whole skill catalog with each model request. One "hi" on OpenCode 2.x went
// out with 141 tools and a 43K-character system prompt (32–40K input tokens) — 33 chrome-devtools tools for a Preview
// pane Chat and Cowork don't have, OpenCode's 45 disconnected desktop-browser tools, and 36K characters of skill
// descriptions. Across surfaces:
//
//   1. the chrome-devtools MCP server off outside Code        codeDesktop.tools.disabledServers  (COWORK_DISABLED_SERVERS / CHAT_DISABLED_SERVERS)
//   2. the core's own dead browser tools off everywhere       codeDesktop.tools.disabled         (DISABLED_CORE_TOOLS)
//   3. a compact skill catalog on Cowork (name + one line;    codeDesktop.skillCatalog           (COWORK_SKILL_CATALOG)
//      the skill itself still loads)
//   4. the app's Code-only tool groups behind load_tools      agent-tools-host.cjs deferredGroups (COWORK_DEFERRED_GROUPS)
//   5. a request prefix that stays put: newly loaded tools    codeDesktop.stablePrefix           (STABLE_PREFIX)
//      after the ones already sent (not sorted in among them)
//   6. a load_tools definition that never changes             agent-tools-host.cjs stableLoadTool (stableLoadTool)
//      (newly loaded groups append after load_tools; nothing already sent changes with a load)
//
// 1–3 and 5 are hints on the core request (main.cjs requestRpc, applyCoworkPromptBudget / applySurfacePromptBudget),
// sent only to a core that knows them: codeDesktop.tools to one that reports capabilities.toolSelection,
// codeDesktop.skillCatalog to one that reports capabilities.skillCatalog (else OpenCode 2.x), codeDesktop.stablePrefix
// only to one that reports capabilities.stablePrefix. Nothing here ever reaches a native core (surface-policy.mjs:
// UI-only request metadata must not leak into native core protocols).
//
// codeDesktop.tools replaces a session's selection on the core each time it is sent (opencode-bridge tools.js: a
// present `tools` replaces, an absent one keeps), and main sends the session's own selection (config.threadTools, the
// Tools menu) with every thread/start, thread/resume, turn/start, thread/goal/set and codeDesktop/commands/execute. So
// the budget is joined with that selection on each of them — the user's choices first, nothing twice — and is never
// written back to config.threadTools (userTools is returned for main to save).
import { coreCapabilities, coreForEngine } from '../core-registry.mjs';
import { normalizeSelection } from '../prefs/tool-profiles.mjs';
import { sessionSurface, validSurface } from '../surface-policy.mjs';
import { coreCoworkMetadata } from './core-cowork.mjs';

/** MCP servers a Cowork or Chat session runs without: chrome-devtools (devtools-mcp/index.cjs SERVER_NAME) debugs the
 * Code Preview pane's tabs (33 tools), which neither Cowork nor Chat has. */
export const COWORK_DISABLED_SERVERS = Object.freeze(['chrome-devtools']);
export const CHAT_DISABLED_SERVERS = COWORK_DISABLED_SERVERS;

/**
 * A core's own tools every app session runs without, by core id (core-registry.mjs): the names are that core's.
 * opencode: "browser" is the action OpenCode 2.x checks every browser_* tool under, so the one name takes all 45 out of
 * the request (opencode-bridge tools.js denyRules). They drive OpenCode's desktop browser, which is never attached to
 * an app session: every call answers "[browser.disconnected] No desktop browser is connected to this session".
 */
export const COWORK_DISABLED_CORE_TOOLS = Object.freeze({ opencode: Object.freeze(['browser']) });
export const DISABLED_CORE_TOOLS = COWORK_DISABLED_CORE_TOOLS;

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
export const STABLE_PREFIX = COWORK_STABLE_PREFIX;

// The requests main sends a session's tool selection and session-level hints (skillCatalog, stablePrefix) with:
// aligned across start, resume, turn, /goal rounds and command rounds so mid-session rounds never drop catalog or prefix settings.
const TOOL_METHODS = Object.freeze(['thread/start', 'thread/resume', 'turn/start', 'thread/goal/set', 'codeDesktop/commands/execute']);
const SESSION_METHODS = TOOL_METHODS;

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
 * What a core takes of the prompt budget on `surface` ('cowork' | 'chat' | 'code'):
 * - 'cowork': coworkBudgetFor(core)
 * - 'chat':   dead core browser tools + chrome-devtools off (where toolSelection is supported), stablePrefix where supported
 * - 'code':   dead core browser tools off (where toolSelection is supported and non-empty), stablePrefix where supported
 */
export function promptBudgetFor(core, surface = 'code') {
  if (surface === 'cowork') return coworkBudgetFor(core);
  if (surface !== 'chat' && surface !== 'code') return { tools: null, skillCatalog: null, stablePrefix: null };
  const selects = !!core && typeof core === 'object' && core.capabilities?.toolSelection === true;
  const disabled = selects ? [...(DISABLED_CORE_TOOLS[coreForEngine(core.engine).id] ?? [])] : [];
  const disabledServers = selects && surface === 'chat' ? [...CHAT_DISABLED_SERVERS] : [];
  return {
    tools: selects && (disabled.length || disabledServers.length) ? { disabled, disabledServers } : null,
    skillCatalog: null,
    stablePrefix: coreTakesStablePrefix(core) ? STABLE_PREFIX : null,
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

function stampBudget(method, params, budget) {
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
  return stampBudget(method, params, coworkBudgetFor(core));
}

/**
 * Adds surface-level prompt budget hints to a non-Cowork ('chat' or 'code') session's request, in place:
 * disables OpenCode's dead browser_* tools on both surfaces, disables chrome-devtools on Preview-less 'chat' sessions,
 * and sends codeDesktop.stablePrefix: 'tools' where supported. Cowork sessions (local-core and VM) and native cores
 * without the capabilities are left untouched.
 */
export function applySurfacePromptBudget(method, params, { surface = null, metadata = null, core = null } = {}) {
  if (!params || typeof params !== 'object' || !TOOL_METHODS.includes(method)) return null;
  let targetSurface = null;
  if (method === 'thread/start') {
    const asked = validSurface(surface) ? surface : validSurface(params.codeDesktop?.surface) ? params.codeDesktop.surface : 'code';
    if (asked === 'cowork') return null;
    targetSurface = asked;
  } else {
    const threadId = params.threadId;
    if (typeof threadId !== 'string' || !threadId) return null;
    const recorded = sessionSurface(threadId, metadata);
    if (recorded === 'cowork') return null;
    targetSurface = recorded === 'chat' || surface === 'chat' ? 'chat' : 'code';
  }
  return stampBudget(method, params, promptBudgetFor(core, targetSurface));
}

/**
 * Applies the session's prompt budget across any surface ('cowork' local-core, 'chat', or 'code').
 */
export function applyPromptBudget(method, params, { surface = null, started = false, metadata = null, core = null } = {}) {
  return applyCoworkPromptBudget(method, params, { started, metadata, core })
    ?? applySurfacePromptBudget(method, params, { surface, metadata, core });
}

/**
 * Whether a tool-server connection's load_tools keeps one definition whatever was loaded (agent-tools-host.cjs
 * stableLoadTool): enabled across all surfaces ('cowork', 'chat', 'code') so loading a deferred group never mutates
 * load_tools or shifts the cached tool prefix.
 */
export const stableLoadTool = () => true;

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
