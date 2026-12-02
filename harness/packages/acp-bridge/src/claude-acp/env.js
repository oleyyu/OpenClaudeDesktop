/**
 * The environment the shim gives the real `claude`.
 *
 * A shim started from inside a Claude Code session (or from Claude Desktop / the Agent SDK) inherits variables that
 * make the child believe it is a nested or host-managed session: CLAUDECODE, the SDK entrypoint, the host's session
 * id and messaging socket, CLAUDE_CODE_SIMPLE (--bare: no OAuth, no CLAUDE.md), the host's effort… Those go.
 * HOME, CLAUDE_CONFIG_DIR and every ANTHROPIC_* variable are never touched (they decide which account and gateway
 * the user's Claude Code uses); ANTHROPIC_* presence is only reported (anthropicEnvKeys).
 */

/** Variables that mark a nested / host-managed Claude Code session (seen in Claude Code 2.1.322's own child env). */
export const NESTED_SESSION_VARS = Object.freeze([
  'CLAUDECODE',
  'CLAUDE_CODE_ENTRYPOINT',
  'CLAUDE_CODE_SSE_PORT',
  'CLAUDE_CODE_SIMPLE',
  'CLAUDE_CODE_SAFE_MODE',
  'CLAUDE_CODE_SESSION_ID',
  'CLAUDE_CODE_CHILD_SESSION',
  'CLAUDE_CODE_SESSION_ATTENDED',
  'CLAUDE_CODE_CHILD_NOTES_DIR',
  'CLAUDE_CODE_HOST_SESSION_ID',
  'CLAUDE_CODE_HOST_SHORT_TEMP_DIRS',
  'CLAUDE_CODE_MESSAGING_SOCKET',
  'CLAUDE_CODE_MESSAGING_TOKEN',
  'CLAUDE_CODE_EXECPATH',
  'CLAUDE_CODE_DESKTOP_APP_VERSION',
  'CLAUDE_CODE_SDK_HAS_HOST_AUTH_REFRESH',
  'CLAUDE_CODE_STARTUP_FAILURE_RESULTS',
  'CLAUDE_CODE_EMIT_STARTUP_TIMING',
  'CLAUDE_CODE_EMIT_TOOL_USE_SUMMARIES',
  'CLAUDE_CODE_ENABLE_SDK_FILE_CHECKPOINTING',
  'CLAUDE_CODE_TERMINAL_MCP_TOOLS',
  'CLAUDE_CODE_EAGER_FLUSH',
  'CLAUDE_CODE_REPORT_FINDINGS',
  'CLAUDE_CODE_ORGANIZATION_UUID',
  'CLAUDE_CODE_ACCOUNT_UUID',
  'CLAUDE_CODE_USER_EMAIL',
  'CLAUDE_CODE_ENABLE_ASK_USER_QUESTION_TOOL',
  'CLAUDE_CODE_DISABLE_TERMINAL_TITLE',
  'CLAUDE_CODE_DISABLE_CRON',
  'CLAUDE_AGENT_SDK_VERSION',
  'CLAUDE_AGENT_SDK_MCP_NO_PREFIX',
  'CLAUDE_PREVIEW_CLASSIFIER_FLOOR',
  'CLAUDE_PID',
  'CLAUDE_EFFORT',
  'MCP_CONNECTION_NONBLOCKING',
  'MCP_SERVER_CONNECTION_BATCH_SIZE',
  'DISABLE_MICROCOMPACT',
])

/** Prefixes of host-session variables a newer Claude Code may add (same families as above). */
const NESTED_PREFIXES = ['CLAUDE_CODE_HOST_', 'CLAUDE_CODE_CHILD_', 'CLAUDE_CODE_MESSAGING_', 'CLAUDE_AGENT_SDK_']

const nested = new Set(NESTED_SESSION_VARS)

/** Whether `name` is a nested-session marker the child must not see. */
export function isNestedSessionVar(name) {
  if (nested.has(name)) return true
  return NESTED_PREFIXES.some((prefix) => name.startsWith(prefix))
}

/** `env` without the nested-session markers (HOME, CLAUDE_CONFIG_DIR, ANTHROPIC_* kept as they are). */
export function childEnv(env = process.env) {
  const out = {}
  for (const [key, value] of Object.entries(env)) {
    if (value === undefined) continue
    if (isNestedSessionVar(key)) continue
    out[key] = value
  }
  return out
}

/** Names of the ANTHROPIC_* variables present (values never reported). */
export function anthropicEnvKeys(env = process.env) {
  return Object.keys(env).filter((key) => key.startsWith('ANTHROPIC_') && env[key] !== undefined && env[key] !== '').sort()
}
