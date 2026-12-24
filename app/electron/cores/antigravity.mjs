// Google Antigravity CLI (`agy acp`, Agent Client Protocol over stdio). Adapter: harness/packages/acp-bridge.
// Uses the locally installed `agy` binary (no downloadable release). Data only (Extension Pack manifest).
export default Object.freeze({
  id: "antigravity",
  // How the UI names the assistant while this core runs ("Message Antigravity", "Antigravity needs your approval").
  assistant: "Antigravity",
  // Logo key (src/brand-logos.mjs) and the one plain sentence setup shows under the name.
  brand: "antigravity",
  tagline: "Google’s agentic coding CLI, with Gemini and Claude models.",
  name: "Antigravity",
  vendor: "Google",
  engine: "antigravity",
  kind: "bridge",
  available: true,
  models: "Gemini and Claude models (Google account, Gemini Enterprise, Gemini API key or Agent Platform)",
  homepage: "https://antigravity.google",
  // The adapter script, relative to the repository root (packaged: process.resourcesPath).
  bridge: Object.freeze({ script: "harness/packages/acp-bridge/bin/app-server.mjs" }),
  // Thread.cliVersion the bridge reports: "antigravity <version>".
  sessionPrefix: "antigravity ",
  // Antigravity's own dynamic-workflow tool (`run_workflow`), projected to OpenClaude Desktop's Workflow card UI.
  workflowTool: Object.freeze({ name: "run_workflow" }),
  // The ACP bridge reports these in initialize too (acp-bridge server.js capabilities()); its Seatbelt profile keeps
  // network open (the agent must reach its model API), so sandboxNetwork is "always".
  // Antigravity appends custom instructions via _meta.antigravity.systemPrompt.append (never replaces the built-in
  // prompt) and ignores max output tokens / temperature (agents/antigravity.js sets modelParams: false).
  implies: Object.freeze({
    // Overlapping tools handled natively by Antigravity (ask_question, schedule/manage_task); OpenClaude's WebFetch stays available since agy only has search_web.
    nativeTools: Object.freeze(["AskUserQuestion", "CronCreate"]),
    generatesTitles: true, customization: true, systemPromptReplace: false, modelParams: false, permissionHints: true, systemPromptPreview: true, deleteHistory: false, unloadOnNavigate: true,
    structuredOutput: false, sideQuestion: true, sandboxNetwork: "always",
    // Antigravity runs dynamic workflows natively (`run_workflow`); the bridge projects them into OpenClaude's Workflow UI.
    modelWorkflows: true,
    // Antigravity CLI supports Google-managed cloud sessions via `agy --remote-agent` (personal Google AI Pro / Ultra).
    remoteAgents: true,
    // Pre-warm a matching spare `agy acp` process for the Home composer's folder/mode via codeDesktop/prewarm.
    prewarm: true,
    // Keep rarely used OpenClaude tool groups behind `load_tools` to trim per-session prompt tokens. agy sends every tool
    // definition with each model request; besides the usual groups, these wait too (about 10k characters): the Terminal
    // pane's tools, the user's other sessions, Reveal/Open in editor and PushNotification. agy (1.5.21) re-lists on
    // tools/list_changed but a loaded tool is callable only from the next turn, so the preview and visualize tools stay listed.
    deferAppTools: true,
    deferAppToolGroups: Object.freeze(["terminal", "sessions", "host", "notify"]),
  }),
  // Claude tiers in a workflow script (agent({model: 'opus'}), an agentType's `model: haiku`) on Antigravity's models
  // (from `agy models` / ACP configOptions).
  workflowModelTiers: Object.freeze({
    opus: Object.freeze(["(?:^|[:/])gemini-4-neon", "(?:^|[:/])claude-opus", "(?:^|[:/])gemini-4-carbon"]),
    sonnet: Object.freeze(["(?:^|[:/])gemini-4-carbon", "(?:^|[:/])claude-sonnet", "(?:^|[:/])gemini-4-neon"]),
    haiku: Object.freeze(["(?:^|[:/])gemini-4-hydrogen", "(?:^|[:/])gemini-4-carbon"]),
  }),
  configFile: "~/.gemini/antigravity-cli/settings.json",
  // Antigravity's Go binary only reads proxy env vars (not macOS system proxy) plus Gemini/GCP env vars; codex.cjs
  // passes these from the login shell, which a Finder or Dock launch never sees (proxy-env.cjs).
  shellEnv: Object.freeze(["HTTP_PROXY", "HTTPS_PROXY", "ALL_PROXY", "NO_PROXY",
    "GEMINI_API_KEY", "GOOGLE_API_KEY", "GOOGLE_CLOUD_PROJECT", "GOOGLE_CLOUD_PROJECT_ID",
    "GOOGLE_CLOUD_LOCATION", "GOOGLE_APPLICATION_CREDENTIALS", "GOOGLE_GEMINI_BASE_URL"]),
  // Settings › Storage (settings-pages.cjs sessionStore): each conversation has conversations/<id>.db* (with WAL/SHM),
  // annotations/<id>.pbtxt and brain/<id>/** under ~/.gemini/antigravity-cli.
  sessionStore: Object.freeze({ files: Object.freeze(["conversations/<id>.db*", "annotations/<id>.pbtxt", "brain/<id>/**"]) }),
  skillRoots: Object.freeze(["<project>/.gemini/skills", "<project>/.agents/skills", "~/.gemini/skills", "~/.agents/skills", "~/.gemini/antigravity-cli/builtin/skills"]),
  // Settings › Account and setup's Sign in step: ACP authenticate(oauth-personal), a browser page; or a Gemini API key
  // from AI Studio, kept in the bridge's own state (antigravity.js connectProvider).
  login: Object.freeze({
    browser: Object.freeze([Object.freeze({ provider: "google", label: "Sign in with Google" })]),
    apiKey: Object.freeze([Object.freeze({ template: "gemini-api-key", label: "Gemini API key", keyUrl: "https://aistudio.google.com/apikey", keyPrefix: "AIza" })]),
    // Antigravity stores its credential scope in ~/Library/Application Support/antigravity (account/logout calls ACP auth/logout).
    store: (typeof process !== "undefined" ? process.platform === "win32" : /^Win/i.test(globalThis.navigator?.platform ?? ""))
      ? "~/AppData/Roaming/antigravity" : "~/Library/Application Support/antigravity",
  }),
  agent: Object.freeze({
    binary: "agy",
    systemPaths: Object.freeze(["~/.local/bin/agy", "/opt/homebrew/bin/agy", "/usr/local/bin/agy"]),
  }),
});
