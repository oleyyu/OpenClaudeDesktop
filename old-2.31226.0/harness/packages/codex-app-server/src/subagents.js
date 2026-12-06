/**
 * Harness session lineage → Codex thread identity, and the thread/list
 * source filter.
 *
 *   sub-agent child   header.origin 'subagent': parentThreadId = parentSession,
 *                     source {subAgent: {thread_spawn: …}}, agentNickname =
 *                     the delegation label (the call's `description`)
 *   fork              a parentSession without that origin is a fork the user
 *                     made: forkedFromId, an ordinary interactive thread
 */

/**
 * The lineage fields of a Codex Thread for one Harness session header.
 * @param {{origin?: string, parentSession?: string, delegationDepth?: number} | undefined} header
 * @param {string | null | undefined} label - the child's delegation label
 */
export function threadLineage(header, label = null) {
  const parent = typeof header?.parentSession === 'string' && header.parentSession ? header.parentSession : null
  if (header?.origin !== 'subagent') {
    return { parentThreadId: null, forkedFromId: parent, source: 'appServer', agentNickname: null }
  }
  const nickname = typeof label === 'string' && label ? label : null
  const source = parent
    ? { subAgent: { thread_spawn: { parent_thread_id: parent, depth: Number.isInteger(header.delegationDepth) ? header.delegationDepth : 1, agent_path: null, agent_nickname: nickname, agent_role: null } } }
    : { subAgent: { other: 'dsh' } }
  return { parentThreadId: parent, forkedFromId: null, source, agentNickname: nickname }
}

/**
 * thread/list `sourceKinds` → which headers to list. Any `subAgent*` kind asks
 * for sub-agent children (all of them are thread spawns here); any other kind,
 * or none, asks for interactive threads.
 * @returns {(header: {origin?: string}) => boolean}
 */
export function sourceFilter(sourceKinds) {
  const kinds = Array.isArray(sourceKinds) && sourceKinds.length > 0 ? sourceKinds.map(String) : null
  const subAgents = kinds !== null && kinds.some((kind) => kind.startsWith('subAgent'))
  const interactive = kinds === null || kinds.some((kind) => !kind.startsWith('subAgent'))
  return (header) => (header?.origin === 'subagent' ? subAgents : interactive)
}

/**
 * Root-conversation `ccd_turn` tools denied on subagents (`index.js` `SUBAGENT_TURN_TOOLS`).
 */
export const SUBAGENT_TURN_TOOLS = new Set(['mcp__code_desktop__update_plan', 'mcp__code_desktop__wrap_up'])

/**
 * Raw `code_desktop` tool names that belong strictly to the root interactive conversation
 * (turn-plan `ccd_turn`, `mainOnly` orchestration, `load_tools` lazy-group mutator,
 * top-level `ReportFindings`, interactive consent/wakeup sheets, monitors, cron, and window/routine management)
 * and must NOT be exposed in subagent tool schemas.
 */
export const SUBAGENT_DENIED_APP_TOOL_NAMES = new Set([
  'update_plan',
  'wrap_up',
  'load_tools',
  'ReportFindings',
  'Workflow',
  'WorkflowStop',
  'CronCreate',
  'CronList',
  'CronDelete',
  'mark_chapter',
  'set_session_title',
  'start_session',
  'hand_off_to_session',
  'list_start_targets',
  'send_message',
  'SendMessage',
  'AskUserQuestion',
  'EnterPlanMode',
  'ExitPlanMode',
  'RequestCredential',
  'ScheduleWakeup',
  'Monitor',
  'MonitorStop',
  'spawn_task',
  'dismiss_task',
  'get_window_layout',
  'open_session_in',
  'close_split',
  'set_sidebar_collapsed',
  'launch_code_session',
  'request_cowork_directory',
  'allow_cowork_file_delete',
  'save_skill',
  'propose_skills',
  'list_scheduled_tasks',
  'create_scheduled_task',
  'update_scheduled_task',
  'delete_scheduled_task',
  'run_scheduled_task',
  'list_task_runs',
  'request_access',
  'request_full_control',
  'release_full_control',
  'request_teach_access',
  'teach_step',
  'teach_batch',
])

/**
 * Whether a `mcp__<serverName>__<tool>` public name from OpenClaude Desktop's app-tools server
 * is eligible to be snapshotted onto a sub-agent's scope.
 */
export function isSubagentAllowedAppTool(publicName, serverName = 'code_desktop') {
  const prefix = `mcp__${serverName}__`
  if (typeof publicName !== 'string' || !publicName.startsWith(prefix)) return false
  if (SUBAGENT_TURN_TOOLS.has(publicName)) return false
  const rawName = publicName.slice(prefix.length)
  return Boolean(rawName) && !SUBAGENT_DENIED_APP_TOOL_NAMES.has(rawName)
}
