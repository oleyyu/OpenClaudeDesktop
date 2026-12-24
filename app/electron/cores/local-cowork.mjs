// Local Cowork: the app's own built-in core (electron/cowork-runtime/local-core.mjs + local-engine.mjs), used when no
// DeepSeek Harness core script is installed beside the app (e.g. a packaged Windows build without a bundled harness).
// It speaks the Codex app-server protocol in plain Node and runs Cowork/Code/Chat sessions on this computer with no
// model connection and no VM. Not offered as a pickable core in Settings › Cores (available: false); it only backs the
// default builtin slot when the harness is absent, and its descriptor gives the UI a proper name for its engine report.
export default Object.freeze({
  id: "local-cowork",
  name: "Local Cowork",
  assistant: "Local",
  brand: null,
  tagline: "Built in. Runs Cowork tasks on this computer with no VM and no model connection.",
  engine: "local-cowork",
  kind: "builtin",
  available: false,
  sandbox: false,
  // Every core names the Claude Code tools it has itself; this one has none, so the app serves all of its own.
  implies: Object.freeze({ nativeTools: Object.freeze([]) }),
});
