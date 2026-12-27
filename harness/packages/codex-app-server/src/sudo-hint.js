// The run_sudo nudge (OpenClaude Desktop's privileged command tool, app/electron/agent-tools/sudo.mjs): a shell command
// that failed for lack of permissions gets a model-only note — a tool result additionalContext, which the transcript
// projection drops (projection.js: user/message sources other than 'user') — saying run_sudo can retry it. Sent only
// while that tool is in the model's catalog, i.e. while Settings › Code › Sessions › "Allow models to run sudo
// commands" is on, so with the setting off the model hears nothing about it.
import { createUserMessage } from '@deepseek-ai/dsh-llm'
import { SHELL_TOOLS } from './jobs.js'

export const RUN_SUDO_TOOL = 'mcp__code_desktop__run_sudo'
export const SUDO_HINT_SOURCE = 'code-desktop-sudo-hint'
export const SUDO_HINT_TEXT = '<system-reminder>\nThis command seems to have failed for lack of permissions. OpenClaude Desktop\'s run_sudo tool is available in this session (the user turned it on). If running the command as root is genuinely the fix — not a sandbox restriction, a missing execute bit, an SSH key, or a path you could avoid — retry it with run_sudo, passing the command without a leading `sudo`. Don\'t run sudo inside the shell tool: it has no password.\n</system-reminder>'

// Wording that says the command needs root (or failed at the sudo password prompt). "Operation not permitted" is left
// out: on macOS that is the sandbox, SIP or privacy (TCC) refusing, which root doesn't fix.
const NEEDS_ROOT = [
  /\bpermission denied\b(?! \(publickey)/i,
  /\bEACCES\b/,
  /\bmust be (?:run |executed )?(?:as )?(?:root|superuser|an? administrator)\b/i,
  /\b(?:requires?|need(?:s)? to be|run (?:this |it )?as) root\b/i,
  /\bare you root\b/i,
  /\b(?:root|superuser|administrator|admin|elevated) (?:privileges?|access|rights|permissions?)\b/i,
  /\binsufficient (?:privileges?|permissions?)\b/i,
  /\bsudo: (?:a terminal is required|a password is required|no tty present)/i,
]
const SANDBOX_DENIAL = /\[sandbox: [^\]\n]*\]/
const EXIT_MARKER = /\[exit code: (-?\d+)\]/

const argsOf = (value) => {
  if (typeof value !== 'string') return value && typeof value === 'object' ? value : {}
  try { return JSON.parse(value) ?? {} } catch { return {} }
}
const textOf = (content) => (Array.isArray(content) ? content : []).filter((block) => block?.type === 'text' && typeof block.text === 'string').map((block) => block.text).join('\n')

/**
 * The failed run's text, or null when the result isn't a finished foreground shell command that failed: an error
 * result's content, or a completed run's value (a nonzero exit the exit classifier didn't turn into an error).
 */
export function failedShellText(name, args, result) {
  if (!SHELL_TOOLS.has(name) || !result || args?.run_in_background === true) return null
  if (result.isError === true) {
    const text = textOf(result.content)
    const exit = EXIT_MARKER.exec(text)
    // A bash error without an exit marker is the tool's own failure (bad arguments, a stop), not the command's.
    return exit && Number(exit[1]) !== 0 ? text : null
  }
  const value = result.value
  if (!value || value.kind !== 'foreground' || value.sandbox?.denied || typeof value.exitCode !== 'number' || value.exitCode === 0) return null
  const stream = (part) => (typeof part === 'string' ? part : typeof part?.text === 'string' ? part.text : '')
  return `${stream(value.stdout)}\n${stream(value.stderr)}`
}

/** Whether a failed command's output says it lacked the permissions root would give it. */
export function needsRoot(text) {
  if (typeof text !== 'string' || !text || SANDBOX_DENIAL.test(text)) return false
  return NEEDS_ROOT.some((pattern) => pattern.test(text))
}

/**
 * Installs the nudge on the tool registry (tools/execute). toolNames: the model-facing catalog's names (dsh-tools
 * schemas()). Each agent hears it once per command, so a model that decided against root isn't told again and again.
 */
export function installSudoHint(ctx, { toolNames = () => (ctx.get('tools')?.schemas?.() ?? []).map((tool) => tool.name) } = {}) {
  const hinted = new WeakMap()
  const root = {}
  ctx.on('tools/execute', async (exec, next) => {
    const result = await next()
    try {
      const args = argsOf(exec?.arguments)
      const text = failedShellText(exec?.name, args, result)
      if (!needsRoot(text)) return result
      if (!toolNames().includes(RUN_SUDO_TOOL)) return result
      const key = exec.agent && typeof exec.agent === 'object' ? exec.agent : root
      const command = typeof args.command === 'string' ? args.command : ''
      const seen = hinted.get(key) ?? new Set()
      if (seen.has(command)) return result
      seen.add(command)
      hinted.set(key, seen)
      const note = createUserMessage({ content: [{ type: 'text', text: SUDO_HINT_TEXT }], source: { kind: SUDO_HINT_SOURCE } })
      return { ...result, additionalContexts: [...(result.additionalContexts ?? []), note] }
    } catch {
      return result
    }
  })
}
