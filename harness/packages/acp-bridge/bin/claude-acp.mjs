#!/usr/bin/env node
/**
 * ACP agent for Claude Code: `node claude-acp.mjs --claude <absolute path to claude> [--allow-bypass]`.
 * Speaks the Agent Client Protocol on stdio and drives the official `claude` through its stream-json mode
 * (src/claude-acp/agent.js). --allow-bypass launches claude with --allow-dangerously-skip-permissions so the
 * bypassPermissions mode can be chosen; without it that mode is not offered.
 */
import { runClaudeAcp } from '../src/claude-acp/agent.js'
import { childEnv } from '../src/claude-acp/env.js'

const argv = process.argv.slice(2)
let claude = process.env.CLAUDE_ACP_CLAUDE || null
let allowBypass = false
for (let i = 0; i < argv.length; i++) {
  const arg = argv[i]
  if (arg === '--claude') claude = argv[++i]
  else if (arg.startsWith('--claude=')) claude = arg.slice('--claude='.length)
  else if (arg === '--allow-bypass') allowBypass = true
}

runClaudeAcp({ claude, env: childEnv(process.env), allowBypass })
