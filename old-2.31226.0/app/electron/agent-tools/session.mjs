// Claude Desktop 2.31226.0's ccd_session server (main index.chunk-BhRpjpId.js bx), with side sessions on (GrowthBook
// 2371478310, electron/side-sessions-adapters.mjs): dismiss_task, mark_chapter, start_session, hand_off_to_session and
// list_start_targets, served as mcp__code_desktop__* (officially mcp__ccd_session__*).
//
// The definitions (descriptions, inputSchemas, alwaysLoad) and the handler (every argument check, the offer wait, each
// result text) are the originals in electron/generated/side-sessions/ccd-session.mjs (scripts/extract-side-sessions.mjs).
// The handler's claudeCodeSessionManager is the host's side session manager (electron/side-sessions.mjs), which main.cjs
// installs with setSessionManager(). The call's toolUseId is the core's item id (the transcript row the card is drawn
// for), else its call id.
// Not served from here: read_widget_context (no MCP app widgets in 0.1), move_to_cloud (no cloud), spawn_task (with side
// sessions on the original server drops it for start_session own_initiative; the 0.1 card still shows spawn_task
// suggestions an older session's transcript holds, src/source-suggested-tasks.jsx).
import { sessionServerDefinition } from "../generated/side-sessions/ccd-session.mjs";
import { sessionManagerChunk } from "../side-sessions-adapters.mjs";

export const group = "session";
export const MAX_CHAPTER_TITLE = 40;

const server = sessionServerDefinition();
const TITLES = {
  mark_chapter: "Mark chapter",
  dismiss_task: "Dismiss task",
  start_session: "Start session",
  hand_off_to_session: "Hand off to session",
  list_start_targets: "List start targets",
};
const HOST_PREFIX = "mcp__code_desktop__";
const hostNames = (text) => String(text).replace(/mcp__ccd_(?:session_mgmt|session|turn)__/g, HOST_PREFIX);
const LOCAL = /^local_/;
// Results name the host's tools; an error stays an error.
function hosted(result) {
  if (!result || !Array.isArray(result.content)) return result;
  return { ...result, content: result.content.map((part) => (part?.type === "text" && typeof part.text === "string" ? { ...part, text: hostNames(part.text) } : part)) };
}

/** A pending proposal the user started, dismissed or had done here leaves the queue. */
export function settleSuggestion(sessionId, taskId) {
  try { return sessionManagerChunk.claudeCodeSessionManager.popBackgroundTaskSuggestionById(sessionId, taskId, false); } catch { return false; }
}

export const tools = server.tools
  .filter((definition) => Object.hasOwn(TITLES, definition.name))
  .map((definition) => ({
    name: definition.name,
    title: TITLES[definition.name],
    // Main conversation only, as mark_chapter always was here: a sub-agent neither starts sessions nor marks chapters.
    mainOnly: true,
    description: hostNames(definition.description),
    inputSchema: definition.inputSchema,
    annotations: { readOnlyHint: definition.name === "mark_chapter" || definition.name === "list_start_targets", openWorldHint: false },
    alwaysLoad: definition.alwaysLoad,
    handler: async (args = {}, ctx = {}) => {
      const sessionId = typeof ctx.sessionId === "string" ? ctx.sessionId.replace(LOCAL, "") : ctx.sessionId;
      return hosted(await server.handleToolCall(definition.name, args && typeof args === "object" ? args : {},
        { sessionId, isUnattendedSession: () => true }, undefined, { toolUseId: ctx.call?.itemId ?? ctx.call?.callId ?? undefined }, ctx.signal));
    },
  }));
