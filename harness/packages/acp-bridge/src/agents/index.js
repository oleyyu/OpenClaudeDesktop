/**
 * Which ACP agent this bridge drives, and how to start it.
 *
 * OpenClaude Desktop starts the same bridge script for Gemini CLI, Qwen Code, Kimi
 * Code and MiniMax Code and passes only the agent program
 * (CODE_DESKTOP_AGENT_BINARY, CODE_DESKTOP_AGENT_RUNNER …). The agent is told
 * apart, in order, by:
 *   1. CODE_DESKTOP_ACP_AGENT / CODE_DESKTOP_CORE_ID (an explicit id),
 *   2. the npm package that owns the entry file (package.json "name" walking up),
 *   3. the binary's name (gemini, qwen, kimi, mcode) or the app's core folder
 *      (<userData>/cores/<id>/…),
 *   4. `<binary> --version` / `--help` output.
 */

import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import gemini from './gemini.js'
import qwen from './qwen.js'
import kimi from './kimi.js'
import minimax from './minimax.js'
import antigravity from './antigravity.js'
import claudeCode from './claude-code.js'
import { npmShimTarget, platformSpawn, resolveWindowsCommand } from '../win-process.js'

export const ADAPTERS = [gemini, qwen, kimi, minimax, antigravity, claudeCode]
export const adapterById = (id) => ADAPTERS.find((adapter) => adapter.id === id) ?? null

/** The package.json name owning a file, walking up a few levels. */
export function owningPackage(file) {
  let dir = path.dirname(file)
  for (let level = 0; level < 5; level++) {
    try {
      const value = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8'))
      if (typeof value?.name === 'string') return value.name
    } catch {}
    const parent = path.dirname(dir)
    if (parent === dir) break
    dir = parent
  }
  return null
}

function onPath(name, env, platform = process.platform) {
  // Windows: PATH is `;`-separated (and may be spelled Path), and a name means name + PATHEXT (gemini.cmd, kimi.exe).
  if (platform === 'win32') return resolveWindowsCommand(name, { env })
  for (const dir of String(env.PATH ?? '').split(path.delimiter).filter(Boolean)) {
    const file = path.join(dir, name)
    try { fs.accessSync(file, fs.constants.X_OK); if (fs.statSync(file).isFile()) return file } catch {}
  }
  return null
}

/**
 * The agent program from the environment: {binary, runner, node, version}.
 * @returns {{ binary: string | null, runner: string, node: string, version: string }}
 */
export function agentProgram(env = process.env, adapter = null, { platform = process.platform, shimTarget = npmShimTarget } = {}) {
  let binary = env.CODE_DESKTOP_AGENT_BINARY || null
  if (!binary && adapter) for (const name of adapter.binaryNames) { binary = onPath(name, env, platform); if (binary) break }
  const node = env.CODE_DESKTOP_NODE_BINARY || process.execPath
  let runner = env.CODE_DESKTOP_AGENT_RUNNER || ''
  // Windows: an npm-installed agent is a .cmd shim; its script runs under Node directly (no cmd.exe in between, so the
  // agent gets our stdin, its exit code reaches us and a stop's taskkill reaches it). Anything else runs through cmd.exe.
  if (platform === 'win32' && binary && !runner && /\.cmd$/i.test(binary)) {
    const target = shimTarget(binary)
    if (target) { binary = target.file; if (target.node) runner = 'node' }
  }
  // A .js/.mjs entry (an npm package) runs under Node even when the runner was not passed.
  if (!runner && binary && /\.(c|m)?js$/.test(binary)) runner = 'node'
  const program = { binary, runner, node, version: env.CODE_DESKTOP_AGENT_VERSION || '' }
  // An agent with no ACP mode of its own runs behind an ACP shim (Claude Code: bin/claude-acp.mjs --claude <claude>):
  // adapter.program puts the shim in front and keeps the agent's own program as agentBinary / agentRunner.
  return adapter?.program ? adapter.program(program, env) : program
}

/** Which adapter drives this agent, or null when nothing identifies it. */
export function detectAdapter(env = process.env) {
  const explicit = env.CODE_DESKTOP_ACP_AGENT || env.CODE_DESKTOP_CORE_ID
  if (explicit && adapterById(explicit)) return adapterById(explicit)
  const binary = env.CODE_DESKTOP_AGENT_BINARY
  if (binary) {
    let resolved = binary
    try { resolved = fs.realpathSync(binary) } catch {}
    const pkg = owningPackage(resolved)
    const byPackage = pkg && ADAPTERS.find((adapter) => adapter.packageNames.includes(pkg))
    if (byPackage) return byPackage
    // Windows names: gemini.cmd, kimi.exe (path.win32.basename also splits on `\`).
    const base = path.win32.basename(binary).replace(/\.(c|m)?js$/, '').replace(/\.(cmd|bat|exe)$/i, '')
    const byName = ADAPTERS.find((adapter) => adapter.binaryNames.includes(base))
    if (byName) return byName
    const byFolder = ADAPTERS.find((adapter) => resolved.split(path.sep).includes(adapter.id) && resolved.includes(`${path.sep}cores${path.sep}${adapter.id}${path.sep}`))
    if (byFolder) return byFolder
    try {
      const program = agentProgram(env)
      const [file, args] = program.runner === 'node' ? [program.node, [binary, '--help']] : [binary, ['--help']]
      const launch = platformSpawn(file, args, { timeout: 10000, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], env: { ...env, NO_COLOR: '1' } })
      const text = execFileSync(launch.command, launch.args, launch.options)
      const byHelp = ADAPTERS.find((adapter) => adapter.helpPattern.test(text))
      if (byHelp) return byHelp
    } catch {}
  }
  return null
}

/** The {command, args} that starts the agent with extra args (Node entries run under CODE_DESKTOP_NODE_BINARY). */
export function commandLine(program, args) {
  if (program.runner === 'node') return { command: program.node, args: [program.binary, ...args] }
  return { command: program.binary, args }
}

/** `--version` output (first line), or ''. */
export function agentVersion(program, env) {
  if (!program.binary) return ''
  try {
    // Behind a shim (adapter.program), the agent's own program answers --version.
    const own = program.agentBinary ? { ...program, binary: program.agentBinary, runner: program.agentRunner ?? '' } : program
    const { command, args } = commandLine(own, ['--version'])
    const launch = platformSpawn(command, args, { timeout: 15000, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], env })
    return execFileSync(launch.command, launch.args, launch.options).trim().split('\n')[0].replace(/^[^\d]*/, '').trim()
  } catch {
    return ''
  }
}
