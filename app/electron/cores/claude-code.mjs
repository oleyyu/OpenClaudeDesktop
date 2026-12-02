// Anthropic's Claude Code, behind the ACP bridge's own shim (Claude Code has no ACP mode): the bridge runs
// `node harness/packages/acp-bridge/bin/claude-acp.mjs --claude <claude>`, which drives `claude -p` in stream-json mode.
// Adapter: harness/packages/acp-bridge/src/agents/claude-code.js. Uses the locally installed `claude` (no downloadable
// release). Data only (Extension Pack manifest).
export default Object.freeze({
  id: "claude-code",
  // How the UI names the assistant while this core runs ("Message Claude", "Claude needs your approval").
  assistant: "Claude",
  // Logo key (src/brand-logos.mjs) and the one plain sentence setup shows under the name.
  brand: "claudecode",
  tagline: "Anthropic’s agentic coding tool, with Claude models.",
  name: "Claude Code",
  vendor: "Anthropic",
  engine: "claude-code",
  kind: "bridge",
  available: true,
  models: "Claude models (Claude subscription, or an Anthropic API key or gateway from ANTHROPIC_* variables)",
  homepage: "https://code.claude.com",
  // The adapter script, relative to the repository root (packaged: process.resourcesPath).
  bridge: Object.freeze({ script: "harness/packages/acp-bridge/bin/app-server.mjs" }),
  // Thread.cliVersion the bridge reports: "claude-code <version>".
  sessionPrefix: "claude-code ",
  // Settings › Storage and the delete confirms: each session is projects/<folder slug>/<id>.jsonl (+ <id>/ with its
  // sub-agents and tool results) under ~/.claude; deleting a thread deletes them (agents/claude-code.js deleteSession).
  historyLocation: "~/.claude/projects",
  sessionStore: Object.freeze({ files: Object.freeze(["projects/*/<id>.jsonl", "projects/*/<id>/**"]) }),
  // The ACP bridge reports these in initialize too (acp-bridge server.js capabilities()); its Seatbelt profile keeps
  // network open (the agent must reach its model API), so sandboxNetwork is "always".
  // The shim appends custom instructions through _meta.claudeCode.systemPrompt.append (never replaces Claude Code's
  // own prompt) and has no temperature / max output tokens (agents/claude-code.js sets modelParams: false). No fork,
  // rewind, /compact or dynamic workflows through the shim yet.
  implies: Object.freeze({
    // Claude Code's own WebFetch and NotebookEdit work as ordinary tool calls under `claude -p`: OpenClaude's stand-ins
    // are not served. AskUserQuestion, CronCreate and Monitor need the shim to carry questions and agent-started turns,
    // so OpenClaude's own tools stay.
    nativeTools: Object.freeze(["WebFetch", "NotebookEdit"]),
    generatesTitles: true, customization: true, systemPromptReplace: false, modelParams: false, permissionHints: true, systemPromptPreview: true, deleteHistory: true, unloadOnNavigate: true,
    structuredOutput: false, sideQuestion: true, sandboxNetwork: "always",
  }),
  // Claude tiers in a workflow script (agent({model: 'opus'}), an agentType's `model: haiku`) on Claude Code's own
  // aliases and model ids.
  workflowModelTiers: Object.freeze({
    opus: Object.freeze(["^opus(?:\\[1m\\])?$", "(?:^|[:/])claude-opus"]),
    sonnet: Object.freeze(["^sonnet(?:\\[1m\\])?$", "(?:^|[:/])claude-sonnet"]),
    haiku: Object.freeze(["^haiku$", "(?:^|[:/])claude-haiku"]),
  }),
  configFile: "~/.claude/settings.json",
  mcpConfigFile: "~/.claude.json",
  // Claude Code's own environment from the login shell (a Finder or Dock launch lacks it, proxy-env.cjs): its config
  // folder, an API key or gateway, the Bedrock / Vertex switches, proxies.
  shellEnv: Object.freeze(["CLAUDE_CONFIG_DIR", "ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN", "ANTHROPIC_BASE_URL", "ANTHROPIC_MODEL",
    "CLAUDE_CODE_USE_BEDROCK", "CLAUDE_CODE_USE_VERTEX", "AWS_REGION", "AWS_PROFILE", "CLOUD_ML_REGION", "ANTHROPIC_VERTEX_PROJECT_ID",
    "HTTP_PROXY", "HTTPS_PROXY", "NO_PROXY"]),
  skillRoots: Object.freeze(["<project>/.claude/skills", "~/.claude/skills"]),
  // Settings › Account and setup's Sign in step: `claude auth login --claudeai` (a claude.ai browser page); sign-out is
  // `claude auth logout`. The sign-in itself lives in the macOS Keychain and ~/.claude.
  login: Object.freeze({
    browser: Object.freeze([Object.freeze({ provider: "claude", label: "Sign in with Claude" })]),
    apiKey: Object.freeze([]),
    store: "~/.claude",
  }),
  agent: Object.freeze({
    binary: "claude",
    // The real installs only (native installer, its old local install, Homebrew, bun, npm -g); never a PATH lookup,
    // which can find a wrapper with its own CLAUDE_CONFIG_DIR.
    systemPaths: Object.freeze(["~/.local/bin/claude", "~/.claude/local/claude", "/opt/homebrew/bin/claude", "/usr/local/bin/claude", "~/.bun/bin/claude", "~/.npm-global/bin/claude"]),
  }),
});
