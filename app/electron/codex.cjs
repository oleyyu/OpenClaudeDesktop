const { spawn, execFileSync } = require("node:child_process");
const { EventEmitter } = require("node:events");
const readline = require("node:readline");
const { hostPath } = require("./host-path.cjs");
const os = require("node:os");
const path = require("node:path");
const fs = require("node:fs");
const { randomUUID } = require("node:crypto");
const { ApprovalLedger } = require("./approval-transport.cjs");
const { proxyEnv, loginShellProxy, loginShellVariables, shellVariables } = require("./proxy-env.cjs");
const { killTree, windowsSpawn, resolveWindowsCommand, getEnvValue, setEnvKey, deleteEnvKey, normalizeWinEnv } = require("./process-tree.cjs");

// This registry contains only processes spawned by this module. A reconnect
// replaces the client object, so keeping just the latest client loses children
// that are still in their SIGTERM grace period.
const liveClients = new Set();
let shuttingDown = false;
let shutdownPromise = null;
let nextApprovalConnectionEpoch = 0;
const duration = (value, fallback) => Number.isFinite(value) && value >= 0 ? value : fallback;

// The agent core behind the Codex app-server protocol. DeepSeek (default) is
// the DeepSeek Harness bridge in ../../harness, a Node script serving the
// same `app-server --stdio` contract; CODE_DESKTOP_CORE=codex selects the
// installed Codex CLI instead.
const firstExisting = (candidates) => candidates.filter(Boolean).find((p) => fs.existsSync(p));
function deepseekCoreScript() {
  return firstExisting([
    process.env.CODE_DESKTOP_DEEPSEEK_CORE,
    process.resourcesPath && path.join(process.resourcesPath, "harness/bin/codex-app-server.mjs"),
    path.resolve(__dirname, "../../harness/bin/codex-app-server.mjs"),
    path.join(os.homedir(), "claude-ui-lab/harness/bin/codex-app-server.mjs"),
  ]);
}
// The built-in local-cowork core (cowork-runtime/local-core.mjs): a plain Node app-server that runs Cowork and other
// sessions on this computer with no model connection. Windows only: used when no DeepSeek Harness core script is present
// (a packaged build without a bundled harness), or when CODE_DESKTOP_LOCAL_CORE=1 asks for it.
function localCoreScript() {
  return path.join(__dirname, "cowork-runtime/local-core.mjs");
}
// Windows: Node.js 22.19 or newer runs DeepSeek Harness and every bridge core. Where a Node can live there:
// CODE_DESKTOP_NODE, the official installer (Program Files), nvm-windows, Volta, Scoop, fnm and PATH.
const MIN_NODE = Object.freeze([22, 19, 0]);
const parseNodeVersion = (text) => { const match = /^v?(\d+)\.(\d+)\.(\d+)/.exec(String(text || "").trim()); return match ? match.slice(1, 4).map(Number) : null; };
function nodeMeetsMinimum(version, minimum = MIN_NODE) {
  const parts = Array.isArray(version) ? version : parseNodeVersion(version);
  if (!parts) return false;
  for (let i = 0; i < 3; i++) if (parts[i] !== minimum[i]) return parts[i] > minimum[i];
  return true;
}
function windowsNodeCandidates({ env = process.env, home = os.homedir(), readdir = (dir) => fs.readdirSync(dir) } = {}) {
  const versions = (dir) => { try { return readdir(dir).filter((name) => parseNodeVersion(name))
    .sort((a, b) => { const x = parseNodeVersion(a), y = parseNodeVersion(b); return y[0] - x[0] || y[1] - x[1] || y[2] - x[2]; })
    .map((name) => path.win32.join(dir, name, "node.exe")); } catch { return []; } };
  const local = getEnvValue(env, "LOCALAPPDATA", "win32") || path.win32.join(home, "AppData", "Local");
  const roaming = getEnvValue(env, "APPDATA", "win32") || path.win32.join(home, "AppData", "Roaming");
  const onPath = String(getEnvValue(env, "PATH", "win32") || "").split(";").map((dir) => dir.trim().replace(/^"+|"+$/g, "").trim()).filter(Boolean).map((dir) => path.win32.join(dir, "node.exe"));
  const nvmSymlink = getEnvValue(env, "NVM_SYMLINK", "win32");
  return [getEnvValue(env, "CODE_DESKTOP_NODE", "win32"),
    path.win32.join(getEnvValue(env, "ProgramFiles", "win32") || "C:\\Program Files", "nodejs", "node.exe"),
    path.win32.join(local, "Programs", "nodejs", "node.exe"),
    nvmSymlink && path.win32.join(nvmSymlink, "node.exe"),
    ...versions(getEnvValue(env, "NVM_HOME", "win32") || path.win32.join(roaming, "nvm")),
    path.win32.join(local, "Volta", "bin", "node.exe"),
    path.win32.join(home, "scoop", "apps", "nodejs", "current", "node.exe"),
    path.win32.join(home, "scoop", "apps", "nodejs-lts", "current", "node.exe"),
    ...onPath].filter(Boolean).filter((file, index, all) => all.findIndex((other) => other.toLowerCase() === file.toLowerCase()) === index);
}
// Windows only: with no usable Node installed, prefer a bundled standalone resources/node/node.exe when shipped,
// else run on this app's own Node (Electron as Node, ELECTRON_RUN_AS_NODE=1, set by the spawn below for process.execPath).
function bundledNode({ platform = process.platform, resourcesPath = process.resourcesPath, exists = (file) => fs.existsSync(file), versionOf } = {}) {
  if (platform !== "win32") return null;
  if (typeof resourcesPath === "string" && resourcesPath) {
    const standalone = path.win32.join(resourcesPath, "node", "node.exe");
    if (exists(standalone)) {
      const version = typeof versionOf === "function" ? versionOf(standalone) : null;
      return { path: standalone, version: version || `v${process.versions.node}`, ok: true, bundled: true, standalone: true };
    }
  }
  if (!process.versions.electron || !nodeMeetsMinimum(process.versions.node)) return null;
  return { path: process.execPath, version: `v${process.versions.node}`, ok: true, bundled: true };
}
// The Node the cores run on: the first candidate new enough, else the app's own (Windows), else the first one found,
// else null. `node -v` blocks the main process and resolveCore() runs on many page requests, so a usable Node is
// remembered while its file exists, bundledNode() is cached for a short TTL, and per-file probes are cached by
// (mtimeMs, size) so an older system Node (<22.19) does not block the main thread on every request.
const BUNDLED_NODE_CACHE_TTL_MS = 30000;
function createNodeResolver({ candidates = () => windowsNodeCandidates(), exists = (file) => fs.existsSync(file), bundled = () => bundledNode(),
  stat = (file) => { try { return fs.statSync(file); } catch { return null; } }, now = () => Date.now(), bundledTtlMs = BUNDLED_NODE_CACHE_TTL_MS,
  versionOf = (file) => { try { return String(execFileSync(file, ["-v"], { timeout: 5000, windowsHide: true })).trim(); } catch { return null; } } } = {}) {
  let usable = null;
  let cachedBundled = null;
  const probeCache = new Map();
  function readVersion(file) {
    const info = stat(file);
    if (info && Number.isFinite(info.mtimeMs) && Number.isFinite(info.size)) {
      const hit = probeCache.get(file);
      if (hit && hit.mtimeMs === info.mtimeMs && hit.size === info.size) return hit.version;
      const version = versionOf(file);
      probeCache.set(file, { mtimeMs: info.mtimeMs, size: info.size, version });
      return version;
    }
    return versionOf(file);
  }
  function resolve() {
    if (usable && exists(usable.path)) return usable;
    usable = null;
    if (cachedBundled && now() - cachedBundled.at < bundledTtlMs) return cachedBundled.result;
    cachedBundled = null;
    let fallback = null;
    for (const file of candidates()) {
      if (!exists(file)) { probeCache.delete(file); continue; }
      const version = readVersion(file);
      if (version && nodeMeetsMinimum(version)) return (usable = { path: file, version, ok: true });
      fallback ??= { path: file, version, ok: false };
    }
    const own = bundled();
    if (own) {
      cachedBundled = { result: own, at: now() };
      return own;
    }
    return fallback;
  }
  return { resolve };
}
const nodeResolver = createNodeResolver();
// Windows only (version check, more places to look, the app's own Node); macOS and Linux keep their fixed list.
function nodeBinary({ platform = process.platform } = {}) {
  if (platform === "win32") return nodeResolver.resolve()?.path || "node";
  return firstExisting([process.env.CODE_DESKTOP_NODE, "/opt/homebrew/bin/node", "/usr/local/bin/node", path.join(os.homedir(), ".local/bin/node")]) || "node";
}
// Settings › Cores (core-manager.cjs): the chosen core and each agent program found (this app's download, or
// the user's own install). The environment (CODE_DESKTOP_CORE, CODEX_BINARY) still wins.
const { coreById, coreForEngine, coreAssistant } = require("./core-registry.mjs");
// Error copy goes through the same i18n as the renderer (one module instance: main.cjs imports it too), so it
// follows the UI language and names the core it is about, never a hardcoded vendor.
const i18n = require("./i18n/index.mjs");
let coreChoice = { core: null, agents: {} };
function setCoreChoice(choice = {}) {
  const agents = choice.agents && typeof choice.agents === "object" ? choice.agents : {};
  // codexPath: the earlier single-agent shape.
  if (typeof choice.codexPath === "string" && !agents.codex) agents.codex = { path: choice.codexPath };
  coreChoice = { core: typeof choice.core === "string" ? choice.core : null, agents };
}
// Settings › Models on Codex (model-settings.cjs): the `-c` overrides after `app-server --stdio` and the
// environment of the Codex child only ({args, env}, or a function returning it at each spawn). An undefined
// env value removes an inherited variable (the DeepSeek keys never reach Codex). CODEX_BINARY bypasses it.
let codexLaunch = { args: [], env: {} };
function setCodexLaunch(launch) { codexLaunch = typeof launch === "function" || (launch && typeof launch === "object") ? launch : { args: [], env: {} }; }
// OpenClaude Desktop's own MCP server (agent-tools-host.cjs) for the app's sessions: its `-c mcp_servers.code_desktop.*`
// overrides for a Codex child, and the variables every core gets (the bridges and the DeepSeek core start the server
// per session from CODE_DESKTOP_AGENT_TOOLS_SERVER). Never written to ~/.codex/config.toml.
let agentToolsLaunch = null;
function setAgentToolsLaunch(launch) { agentToolsLaunch = typeof launch === "function" ? launch : null; }
// Awaited by every CodexClient.start() before it resolves the core (main.cjs: Settings › Models' launch is prepared —
// the provider keys exported, a saved Codex custom endpoint's -c args in place). Whichever caller starts the core
// first (the Home stats card, an account read, connect()), it never spawns with an unprepared launch.
let beforeSpawnHook = null;
function setBeforeSpawn(hook) { beforeSpawnHook = typeof hook === "function" ? hook : null; }
// Code › Local › "Edit local environment" (local-environment.cjs launchEnv): the user's variables every core spawn gets,
// after the inherited, proxy and shell variables and before the app's own (agent tools, the core's launch), so they
// never replace what the app sets. A spawn with an explicit binary (a fixture client) gets none.
let localEnvironmentLaunch = null;
function setLocalEnvironment(launch) { localEnvironmentLaunch = typeof launch === "function" ? launch : null; }
function currentLocalEnvironment() {
  let env;
  try { env = localEnvironmentLaunch?.() ?? null; } catch { env = null; }
  return env && typeof env === "object" ? Object.fromEntries(Object.entries(env).filter(([, value]) => typeof value === "string")) : {};
}
// core kind → the PATH, proxy and shell variables its last session spawn got (from the login-shell read), for
// workflowCoreEnv: a workflow run's core spawns from the runner, apart from the session client.
const launchedBaseEnv = new Map();
/**
 * What a core spawn gets beyond process.env and its own launch, as connect() builds it: PATH, the login shell's proxy
 * variables (with NODE_USE_ENV_PROXY), the core's shell variables (Gemini's Vertex settings…) and the user's local
 * environment. A core no session started yet gets the PATH and the proxy variables of the app's own environment.
 */
/**
 * Remove secret/internal env variables from a cloned env object.
 * On Windows, environment variable names are case-insensitive, so matching removes every case-variant.
 */
function stripEnvKeys(env, { names = [], prefixes = [], platform = process.platform } = {}) {
  if (!env || typeof env !== "object") return env;
  const nameList = Array.isArray(names) ? names : [...names];
  const prefixList = Array.isArray(prefixes) ? prefixes : [...prefixes];
  if (platform !== "win32") {
    for (const name of nameList) if (typeof name === "string" && name) delete env[name];
    if (prefixList.length) {
      for (const key of Object.keys(env)) {
        if (prefixList.some((prefix) => key.startsWith(prefix))) delete env[key];
      }
    }
    return env;
  }
  const upperNames = new Set(nameList.filter((name) => typeof name === "string" && name).map((name) => name.toUpperCase()));
  const upperPrefixes = prefixList.filter((prefix) => typeof prefix === "string" && prefix).map((prefix) => prefix.toUpperCase());
  for (const key of Object.keys(env)) {
    const upper = key.toUpperCase();
    if (upperNames.has(upper) || upperPrefixes.some((prefix) => upper.startsWith(prefix))) {
      delete env[key];
    }
  }
  return env;
}
function mergeEnvLayers(baseEnv, layers, platform = process.platform) {
  if (platform !== "win32") {
    const out = { ...baseEnv };
    for (const layer of layers) if (layer && typeof layer === "object") Object.assign(out, layer);
    return out;
  }
  const out = normalizeWinEnv({ ...baseEnv }, "win32") || {};
  for (const layer of layers) {
    if (!layer || typeof layer !== "object") continue;
    for (const [key, value] of Object.entries(layer)) {
      if (value === undefined) deleteEnvKey(out, key, "win32");
      else setEnvKey(out, key, value, "win32");
    }
  }
  return out;
}
function workflowCoreEnv(kind, { platform = process.platform, env: sourceEnv = process.env } = {}) {
  const base = launchedBaseEnv.get(kind) ?? {
    PATH: hostPath([path.join(os.homedir(), ".local/bin"), "/opt/homebrew/bin", "/usr/local/bin", getEnvValue(sourceEnv, "PATH", platform)], { platform }),
    ...proxyEnv(sourceEnv, {}, { platform }),
  };
  if (platform !== "win32") return { ...base, ...currentLocalEnvironment() };
  const merged = mergeEnvLayers(base, [currentLocalEnvironment()], "win32");
  if (getEnvValue(sourceEnv, "PSExecutionPolicyPreference", "win32") === undefined) withPowerShellBypass(merged, "win32");
  return merged;
}
function currentAgentTools(kind) {
  let launch = null;
  try { launch = agentToolsLaunch?.() ?? null; } catch { launch = null; }
  const env = launch?.env && typeof launch.env === "object" ? launch.env : {};
  const args = kind === "codex" && Array.isArray(launch?.codexArgs) ? launch.codexArgs.filter((arg) => typeof arg === "string") : [];
  return { args, env };
}
function currentCodexLaunch() {
  let launch;
  try { launch = typeof codexLaunch === "function" ? codexLaunch() : codexLaunch; } catch { launch = null; }
  return { args: Array.isArray(launch?.args) ? launch.args.filter((arg) => typeof arg === "string") : [], env: launch?.env && typeof launch.env === "object" ? launch.env : {} };
}
/**
 * The environment a core that isn't OpenClaude Desktop's own adapter must not inherit (a native Extension Pack's agent,
 * and its workflow runs): the DeepSeek connection (DEEPSEEK_API_KEY / DEEPSEEK_BASE_URL, an official or relay key),
 * every custom provider's key (CODE_DESKTOP_PROVIDER_KEY_*, prefs/model-settings.mjs providerKeyEnv) and the Codex
 * endpoint key, plus every variable the Codex launch sets or removes (model-settings.cjs codexBlankEnv: all
 * Harness-managed keys). Undefined drops an inherited variable at spawn.
 */
function foreignCoreEnv({ keepProviderKeys = false, env = process.env, platform = process.platform } = {}) {
  const blank = { DEEPSEEK_API_KEY: undefined, DEEPSEEK_BASE_URL: undefined };
  let providerPrefix = null, codexKey = null;
  try { providerPrefix = require("./prefs/model-settings.mjs").providerKeyEnv(""); } catch {}
  try { codexKey = require("./prefs/codex-provider.mjs").CODEX_KEY_ENV; } catch {}
  if (codexKey) blank[codexKey] = undefined;
  const win = platform === "win32";
  const prefixUpper = providerPrefix ? providerPrefix.toUpperCase() : null;
  const matchesPrefix = (key) => !!providerPrefix && (win ? key.toUpperCase().startsWith(prefixUpper) : key.startsWith(providerPrefix));
  if (providerPrefix && !keepProviderKeys) {
    for (const key of Object.keys(env || {})) if (matchesPrefix(key)) blank[key] = undefined;
  }
  const kept = (key) => keepProviderKeys && matchesPrefix(key);
  for (const key of Object.keys(currentCodexLaunch().env)) if (!kept(key)) blank[key] = undefined;
  if (win && env && typeof env === "object") {
    const upperBlank = new Set(Object.keys(blank).map((key) => key.toUpperCase()));
    for (const key of Object.keys(env)) {
      if (!kept(key) && upperBlank.has(key.toUpperCase())) blank[key] = undefined;
    }
  }
  return blank;
}
function chosenCore(coreId = null) {
  const core = coreById(coreId || process.env.CODE_DESKTOP_CORE || coreChoice.core);
  return core && core.kind !== "builtin" ? core : coreById("deepseek");
}
function coreKind(coreId = null) {
  return chosenCore(coreId).id;
}
/** A bridge core's adapter script: in the packaged resources or the OpenClaude Desktop repository. */
function bridgeScript(core) {
  // An Extension Pack's bridge: an absolute path inside the installed pack (extension-packs.cjs).
  if (typeof core?.bridge?.path === "string") return fs.existsSync(core.bridge.path) ? core.bridge.path : null;
  const relative = core?.bridge?.script;
  if (typeof relative !== "string") return null;
  return firstExisting([
    process.resourcesPath && path.join(process.resourcesPath, relative),
    path.resolve(__dirname, "../..", relative),
    path.join(os.homedir(), "claude-ui-lab", relative),
  ]);
}
// The shell variables a core's descriptor declares (shellEnv), for the core this spawn runs (resolveCore kind = its id).
function coreShellEnv(kind) {
  const names = typeof kind === "string" ? coreById(kind)?.shellEnv : null;
  return Array.isArray(names) ? names.filter((name) => typeof name === "string") : [];
}
function resolveCore(coreId = null) {
  // An explicit CODEX_BINARY (tests' fixture servers, or a user override)
  // always wins over the default core (unless a background pool slot explicitly requested a coreId).
  if (!coreId && process.env.CODEX_BINARY) return { command: process.env.CODEX_BINARY, prefix: [], kind: "override" };
  const core = chosenCore(coreId);
  if (core.kind === "builtin") {
    // Windows: the built-in local core runs on this app's own Node (Electron as Node), so its script is readable inside
    // app.asar and no installed Node.js is needed; start() sets ELECTRON_RUN_AS_NODE when the command is process.execPath.
    const local = process.platform === "win32" ? { command: process.execPath, prefix: [localCoreScript()], kind: "local-cowork" } : null;
    if (local && process.env.CODE_DESKTOP_LOCAL_CORE === "1") return local;
    const script = deepseekCoreScript();
    if (script) return { command: nodeBinary(), prefix: [script], kind: "deepseek" };
    if (local) return local;
  }
  if (core.kind === "bridge") {
    // The adapter runs on Node and starts the agent program it is told about (CODE_DESKTOP_AGENT_*).
    // A bridge's agent program and the commands it runs are third-party code: they get the blanked environment a native
    // pack's agent gets (foreignCoreEnv). Only a built-in OpenCode-based core (descriptor providerKeys: the bridge hands
    // Settings › Models' custom providers to the agent by {env:CODE_DESKTOP_PROVIDER_KEY_<ROUTE>} reference) keeps those
    // keys; extension-packs.cjs never carries the field over, so a pack's bridge can't ask for them.
    const agent = coreChoice.agents[core.id] ?? {};
    return { command: nodeBinary(), prefix: [bridgeScript(core) || core.bridge.script], kind: core.id,
      env: { ...foreignCoreEnv({ keepProviderKeys: core.providerKeys === true && typeof core.bridge?.path !== "string" }), CODE_DESKTOP_CORE_ID: core.id, ...(process.env.CODE_DESKTOP_DATA_DIR ? { CODE_DESKTOP_PROVIDERS_FILE: path.join(process.env.CODE_DESKTOP_DATA_DIR, "harness/providers.json") } : {}), CODE_DESKTOP_AGENT_BINARY: agent.path ?? "", CODE_DESKTOP_AGENT_RUNNER: agent.runner ?? "", CODE_DESKTOP_AGENT_VERSION: agent.version ?? "", CODE_DESKTOP_BRIDGE_STATE: agent.state ?? "", CODE_DESKTOP_NODE_BINARY: nodeBinary() } };
  }
  if (core.kind === "native" && core.id !== "codex") return nativeCore(core);
  const launch = currentCodexLaunch();
  return { command: codexBinary() || "codex", prefix: [], kind: "codex", args: [...launch.args], env: { ...launch.env } };
}
/**
 * A native Extension Pack core (extension-packs.cjs kind "native"): its own agent program speaks the Codex
 * app-server protocol itself. It runs the program Settings › Cores found (agents[id]: this app's download or the
 * user's install; runner "node" runs a script on Node), else descriptor agent.binary from PATH. Its server
 * arguments are descriptor agent.args (default `app-server --stdio`). Never Codex's binary, `-c` overrides or env,
 * and never the saved API keys (foreignCoreEnv): a third-party program gets the blanked environment Codex gets.
 */
const AGENT_ARG = /^[\x21-\x7e][\x20-\x7e]{0,199}$/;
function nativeCore(core) {
  const agent = coreChoice.agents[core.id] ?? {};
  const program = typeof agent.path === "string" && agent.path ? agent.path : String(core.agent?.binary || core.id);
  const listed = Array.isArray(core.agent?.args) ? core.agent.args.filter((arg) => typeof arg === "string" && AGENT_ARG.test(arg)).slice(0, 16) : null;
  const serverArgs = listed && listed.length ? listed : ["app-server", "--stdio"];
  const env = { ...foreignCoreEnv(), CODE_DESKTOP_CORE_ID: core.id };
  return agent.runner === "node"
    ? { command: nodeBinary(), prefix: [program], kind: core.id, serverArgs, env }
    : { command: program, prefix: [], kind: core.id, serverArgs, env };
}
/**
 * How copy names the core a client runs (its descriptor's assistant, as the renderer's "Connection to … lost."
 * and every t() string do): its initialize engine report, else the core it spawned, else the chosen core (an
 * override binary that reports no engine). Works for plain owner objects too (tests).
 */
function clientCoreName(client) {
  if (client?.serverInfo && typeof client.serverInfo.engine === "string" && client.serverInfo.engine)
    return coreAssistant(coreForEngine(client.serverInfo.engine));
  const spawned = typeof client?.spawnedCore === "string" ? coreById(client.spawnedCore) : null;
  return coreAssistant(spawned || chosenCore());
}
/**
 * The initialize result as this app keys on it: an engine-less report from a core this client spawned that isn't
 * Codex (a native Extension Pack speaking the Codex protocol, whose app-server, like Codex's, need not report one)
 * names that core's engine, so boot.core, implied capabilities, the model reconcile, Settings and Storage all treat
 * it as itself, never as Codex. A Codex child, an override binary or a fixture (spawnedCore null) is left as is.
 */
function reportedServerInfo(result, spawnedCore) {
  if (!result || typeof result !== "object" || Array.isArray(result)) return result;
  if (typeof result.engine === "string" && result.engine) return result;
  const spawned = typeof spawnedCore === "string" ? coreById(spawnedCore) : null;
  if (!spawned || spawned.id === "codex") return result;
  const engine = typeof spawned.engine === "string" && spawned.engine && coreForEngine(spawned.engine).id === spawned.id ? spawned.engine : spawned.id;
  return { ...result, engine };
}
/** A user-facing Error from an English t() source with a {core} placeholder naming the client's core. */
function coreError(client, source, values) {
  return new Error(i18n.t(source, { ...values, core: clientCoreName(client) }));
}
/** The Codex program the Codex core runs (this app's download, else the user's install), whichever core is chosen; null if none. */
function codexBinary({ platform = process.platform, env = process.env } = {}) {
  // CODE_DESKTOP_CORE_SYSTEM_PATHS ("" for none, path.delimiter-separated) replaces the user-install fallbacks (core-manager.cjs).
  const systemPaths = getEnvValue(env, "CODE_DESKTOP_CORE_SYSTEM_PATHS", platform);
  if (systemPaths !== undefined) {
    const listed = systemPaths.split(platform === "win32" ? ";" : ":").filter(Boolean);
    return firstExisting([coreChoice.agents.codex?.path, ...listed]) || null;
  }
  // Windows: npm's global shim (%APPDATA%\npm\codex.cmd), a standalone codex.exe, or whatever PATH × PATHEXT finds.
  if (platform === "win32") {
    const appData = getEnvValue(env, "APPDATA", "win32") || path.join(os.homedir(), "AppData", "Roaming");
    return firstExisting([coreChoice.agents.codex?.path, path.win32.join(appData, "npm", "codex.cmd"), path.win32.join(os.homedir(), ".local", "bin", "codex.exe")])
      || resolveWindowsCommand("codex", { env }) || null;
  }
  const system = [path.join(os.homedir(), ".local/bin/codex"), "/opt/homebrew/bin/codex", "/usr/local/bin/codex"];
  return firstExisting([coreChoice.agents.codex?.path, ...system]) || null;
}

/**
 * Windows: PowerShell takes PSExecutionPolicyPreference as the Process-scope policy, so the core's PowerShell tool
 * (the DeepSeek core's dsh-pwsh-local starts it without -ExecutionPolicy) can run npm/npx/pnpm's .ps1 shims under the
 * default Restricted policy, as the bridges' own -ExecutionPolicy Bypass does. A value the user set (any key case)
 * stays. Other platforms: unchanged. Mutates and returns env.
 */
function withPowerShellBypass(env, platform = process.platform) {
  if (platform !== "win32" || !env || typeof env !== "object") return env;
  if (!Object.keys(env).some((key) => key.toUpperCase() === "PSEXECUTIONPOLICYPREFERENCE")) env.PSExecutionPolicyPreference = "Bypass";
  return env;
}

// The last meaningful stderr line, without URL queries or anything key-like, at most 300 characters.
function stderrReason(tail) {
  // eslint-disable-next-line no-control-regex
  const lines = String(tail || "").replace(/\x1b\[[0-9;]*[A-Za-z]/g, "").split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const line = lines.at(-1);
  if (!line) return "";
  return line.replace(/(https?:\/\/[^\s?#"']*)[?#][^\s"']*/g, "$1")
    .replace(/\b(?:sk|pk|rk)-[A-Za-z0-9_-]{6,}/g, "[redacted]")
    .replace(/\b(Bearer|api[_-]?key|token|secret|password)(\s*[:=]\s*|\s+)\S+/gi, "$1$2[redacted]")
    .slice(0, 300);
}

class CodexClient extends EventEmitter {
  constructor(options = {}) {
    super();
    this.options = options;
    this.seq = 0;
    this.pending = new Map();
    this.approvalLedger = new ApprovalLedger((event) => this.emit("event", event));
    this.approvals = this.approvalLedger.pending;
    this.ready = null;
    this.child = null;
    this.launchArgs = null;
    this.launchCommand = null;
    this.connection = null;
    this.connections = new Set();
    this.stopPromise = null;
    this.stopping = false;
    this.disposed = false;
  }

  start() {
    if (shuttingDown) return Promise.reject(coreError(this, "{core} is shutting down."));
    if (this.disposed) return Promise.reject(coreError(this, "{core} stopped."));
    if (this.ready) return this.ready;
    this.stopping = false;
    this.stopPromise = null;
    const connection = { approvalConnectionId: randomUUID(), approvalConnectionEpoch: ++nextApprovalConnectionEpoch, child: null, reader: null, closed: false, settled: false, terminating: false, forced: false };
    connection.exited = new Promise((resolve) => { connection.resolveExit = resolve; });
    this.connections.add(connection);
    liveClients.add(this);
    this.connection = connection;
    // Publish the shared promise before spawning. Stop/restart may happen while
    // initialize is pending, so every callback belongs to this connection only.
    this.ready = Promise.resolve().then(async () => {
      if (this.disposed || this.connection !== connection) throw coreError(this, "{core} stopped.");
      this.approvalLedger.activate(connection);
      if (this.disposed || this.connection !== connection) throw coreError(this, "{core} stopped.");
      if (!this.options.binary && beforeSpawnHook) {
        try { await beforeSpawnHook(); } catch (error) { console.warn("Core launch preparation failed:", error?.message ?? error); }
        if (this.disposed || this.connection !== connection) throw coreError(this, "{core} stopped.");
      }
      const core = this.options.binary ? { command: this.options.binary, prefix: [] } : resolveCore(this.options.coreId || null);
      // The core this connection runs, for error copy before initialize names it (an override names none).
      this.spawnedCore = this.options.binary || core.kind === "override" ? null : core.kind;
      const binary = core.command;
      const tools = this.options.binary ? { args: [], env: {} } : currentAgentTools(core.kind);
      const args = [...core.prefix, ...(core.serverArgs || ["app-server", "--stdio"]), ...(core.args || []), ...tools.args, ...(this.options.args || [])];
      // The login shell's proxy variables (proxy-env.cjs): a Finder launch lacks them, so the agent's commands
      // would skip the proxy they use in Terminal. Not read for an explicit binary or CODEX_BINARY (fixture
      // servers must not run the user's rc files); options.shellProxy supplies them instead.
      const readShell = typeof this.options.shellProxy === "function" ? this.options.shellProxy
        : this.options.binary || core.kind === "override" ? null : loginShellProxy;
      const shellProxy = readShell ? await Promise.resolve().then(readShell).catch(() => ({})) : {};
      // The variables the core's agent reads from the user's shell (descriptor shellEnv: Gemini's GEMINI_API_KEY,
      // GOOGLE_CLOUD_PROJECT…), from the same login-shell read; Electron's own environment wins. Same gate as the proxy;
      // options.shellEnv supplies them for a fixture.
      const names = coreShellEnv(core.kind);
      const readVariables = typeof this.options.shellEnv === "function" ? this.options.shellEnv
        : readShell === loginShellProxy && names.length ? () => loginShellVariables(names) : null;
      const shellEnv = readVariables ? await Promise.resolve().then(readVariables).catch(() => ({})) : {};
      if (this.disposed || this.connection !== connection) throw coreError(this, "{core} stopped.");
      const platform = this.options.platform || process.platform;
      const base = {
        PATH: hostPath([path.join(os.homedir(), ".local/bin"), "/opt/homebrew/bin", "/usr/local/bin", getEnvValue(process.env, "PATH", platform)], { platform }),
        ...proxyEnv(process.env, shellProxy, { platform }),
        ...shellVariables(process.env, shellEnv, names.length ? names : Object.keys(shellEnv ?? {}), { platform }),
      };
      if (!this.options.binary) launchedBaseEnv.set(core.kind, base);
      const env = mergeEnvLayers(process.env, [
        base,
        this.options.binary ? {} : currentLocalEnvironment(),
        tools.env,
        core.env,
        this.options.env,
      ], platform);
      // This app's own Node (bundledNode, Windows without an installed Node): Electron as Node.
      if (platform === "win32" && binary === process.execPath) setEnvKey(env, "ELECTRON_RUN_AS_NODE", "1", "win32");
      withPowerShellBypass(env, platform);
      // Preserve intended pre-windowsSpawn args so callers (coreTakesAgentTools, launchedProvider, codexWebSearchOn)
      // never break when Windows wraps `.cmd` shims in `cmd.exe /d /s /c ...`.
      connection.launchArgs = [...args];
      connection.launchCommand = binary;
      this.launchArgs = connection.launchArgs;
      this.launchCommand = binary;
      // Windows: a .cmd core (npm's codex.cmd shim) runs through cmd.exe with escaped arguments, and no core opens
      // a console window of its own (windowsHide; ignored elsewhere). macOS/Linux spawn exactly as before.
      const launch = windowsSpawn(binary, args, {
        env,
        stdio: ["pipe", "pipe", "pipe"],
        windowsHide: true,
        // App-server initialization must not enter a selected Documents/iCloud
        // workspace. Actual thread/turn cwd is explicitly carried by the RPCs.
        cwd: this.options.serverCwd || os.homedir(),
      }, { platform });
      const child = spawn(launch.command, launch.args, launch.options);
      connection.child = child;
      this.child = child;
      child.on("error", (error) => this.disconnect(connection, error));
      child.on("exit", (code, signal) => {
        let done = false;
        const finish = () => {
          if (done) return;
          done = true;
          const reason = connection.initialized ? "" : stderrReason(connection.stderrTail);
          this.disconnect(connection, coreError(this, "{core} disconnected ({code}). {reason}Reconnect to continue.", { code: signal || code, reason: reason ? `${reason} ` : "" }), false);
          this.settleConnection(connection, { exited: true, code, signal });
        };
        // Before initialize, the reason may still be in the pipe: wait briefly for stderr to close.
        if (connection.initialized || child.stderr.destroyed || child.stderr.readableEnded) return finish();
        const timer = setTimeout(finish, 200);
        child.stderr.once("close", () => { clearTimeout(timer); finish(); });
      });
      child.stdin.on("error", (error) => this.disconnect(connection, error));
      child.stdout.on("error", (error) => this.disconnect(connection, error));
      child.stderr.on("error", (error) => this.disconnect(connection, error));
      // Never forward stderr/config/credentials into renderer logs. A short tail is kept so an exit
      // before initialize (a rejected provider config) can name its reason: one sanitized line.
      connection.stderrTail = "";
      child.stderr.on("data", (chunk) => { connection.stderrTail = (connection.stderrTail + chunk).slice(-2048); });
      connection.reader = readline.createInterface({ input: child.stdout });
      connection.reader.on("line", (line) => {
        if (this.connection !== connection || connection.closed) return;
        try {
          this.receive(JSON.parse(line), connection);
        } catch (error) {
          this.emit("protocolError", error.message);
        }
      });
      const result = await this.request("initialize", {
        clientInfo: {
          name: "code_desktop_local",
          title: "OpenClaude Desktop",
          version: require("../package.json").version,
        },
        capabilities: { experimentalApi: true },
      }, this.options.initializeTimeout ?? 30000, connection);
      if (this.disposed || this.connection !== connection) throw coreError(this, "{core} stopped.");
      connection.initialized = true;
      this.serverInfo = reportedServerInfo(result, this.spawnedCore);
      this.send({ method: "initialized", params: {} }, connection);
      this.emit("status", { connected: true });
      return this.serverInfo;
    }).catch((error) => {
      this.disconnect(connection, error);
      throw error;
    });
    return this.ready;
  }

  receive(message, connection = this.connection) {
    if (!connection || this.connection !== connection || connection.closed) return;
    if (message.method) {
      if (message.id !== undefined) {
        try { this.approvalLedger.register(message, connection); }
        catch (error) { this.disconnect(connection, error); }
      } else {
        if (message.method === "serverRequest/resolved") {
          try { this.approvalLedger.resolveFromServer(message.params, connection); }
          catch (error) { this.disconnect(connection, error); }
          return; // Only normalized, identity-qualified approval events reach UI.
        }
        if (message.method === "turn/completed") this.approvalLedger.expireTurn(message.params, connection);
        this.emit("event", { ...message, kind: "notification" });
      }
      return;
    }
    const pending = this.pending.get(String(message.id));
    if (!pending || pending.connection !== connection) return;
    this.pending.delete(String(message.id));
    clearTimeout(pending.timer);
    if (message.error) {
      // Keep the JSON-RPC error code/data (e.g. CodexErrorInfo
      // activeTurnNotSteerable) for callers that branch on them.
      const error = new Error(message.error.message || JSON.stringify(message.error));
      error.code = message.error.code;
      error.data = message.error.data;
      pending.reject(error);
    } else pending.resolve(message.result);
  }

  send(message, connection = this.connection) {
    if (!connection || this.connection !== connection || connection.closed || !connection.child?.stdin.writable)
      throw coreError(this, "{core} is not connected.");
    connection.child.stdin.write(JSON.stringify(message) + "\n");
  }

  request(method, params = {}, timeout = 120000, connection = this.connection) {
    const id = ++this.seq;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(String(id));
        reject(new Error(`${method} timed out.`));
      }, timeout);
      this.pending.set(String(id), { resolve, reject, timer, connection });
      try {
        this.send({ id, method, params }, connection);
      } catch (error) {
        clearTimeout(timer);
        this.pending.delete(String(id));
        reject(error);
      }
    });
  }

  approvalSnapshot() {
    return this.approvalLedger.snapshot();
  }

  getApproval(id, expected) {
    return this.approvalLedger.requirePending(id, expected).event;
  }

  invalidateApprovals(reason = "reconnect") {
    return this.approvalLedger.invalidate(this.connection, reason);
  }

  /**
   * Brings a warm parked client back to the foreground with a fresh monotonic approvalConnectionEpoch and
   * approvalConnectionId, so renderer approval-state.js always accepts its snapshots and requests.
   */
  reactivateConnection() {
    const connection = this.connection;
    if (!connection || connection.closed || !connection.initialized || this.disposed) return false;
    connection.approvalConnectionId = randomUUID();
    connection.approvalConnectionEpoch = ++nextApprovalConnectionEpoch;
    this.approvalLedger.reactivate(connection);
    return true;
  }

  /**
   * An approval of the app's own (OpenClaude Desktop's agent tools: a terminal command, an outside site, a dev server, a
   * workflow): shown and answered like the core's own requests — the in-transcript card of the session that asks, in
   * every window and split side that shows it, the sidebar marking it — but answered here, never on the wire.
   * Resolves with the card's result ({decision, …}), or null when it ended otherwise (the signal, the connection);
   * undefined when there is no connection to show it on (the caller asks another way).
   * outlivesTurn: the call may belong to work that goes on after the session's turn ends (a sub-agent, a background
   * agent), so that turn's end doesn't expire the card; the caller's signal still closes it.
   */
  localApproval(method, params, { signal, outlivesTurn = false } = {}) {
    const connection = this.connection;
    if (!connection || connection.closed || signal?.aborted) return Promise.resolve(signal?.aborted ? null : undefined);
    const id = `code-desktop-${require("node:crypto").randomUUID()}`;
    return new Promise((resolve) => {
      let entry;
      const done = (result) => { signal?.removeEventListener?.("abort", abort); resolve(result ?? null); };
      const abort = () => { if (entry && !this.approvalLedger.resolve(entry, "cancelled")) done(null); };
      try { entry = this.approvalLedger.register({ id, method, params }, connection); }
      catch { resolve(undefined); return; }
      entry.local = true;
      if (outlivesTurn) entry.outlivesTurn = true;
      entry.onSettle = done;
      signal?.addEventListener?.("abort", abort, { once: true });
    });
  }

  respond(id, result, expected) {
    const entry = this.approvalLedger.requirePending(id, expected);
    if (entry.local) {
      this.approvalLedger.begin(entry);
      this.approvalLedger.resolve(entry, "responded", result);
      return { ...entry.identity };
    }
    const response = { id: entry.request.id, result };
    // Preflight before locking; a serialization error must retain the draft.
    JSON.stringify(response);
    this.approvalLedger.begin(entry);
    try { this.send(response, entry.connection); }
    catch (error) { this.approvalLedger.release(entry); throw error; }
    this.approvalLedger.resolve(entry, "responded");
    return { ...entry.identity };
  }

  settleConnection(connection, result) {
    if (result.exited) {
      this.connections.delete(connection);
      if (!this.connections.size) liveClients.delete(this);
    }
    if (connection.settled) return;
    connection.settled = true;
    clearTimeout(connection.killTimer);
    clearTimeout(connection.deadlineTimer);
    connection.reader?.close();
    // Waiting for child 'exit', rather than stdio 'close', also handles a
    // descendant that inherited a pipe. We only signal our direct child.
    connection.child?.stdin.destroy();
    connection.child?.stdout.destroy();
    connection.child?.stderr.destroy();
    if (!result.exited) connection.child?.unref();
    connection.resolveExit({
      pid: connection.child?.pid ?? null,
      forced: connection.forced,
      timedOut: false,
      ...result,
    });
  }

  terminate(connection) {
    if (!connection) return Promise.resolve({ pid: null, exited: true, forced: false, timedOut: false });
    const child = connection.child;
    if (!child?.pid || child.exitCode !== null || child.signalCode !== null) {
      this.settleConnection(connection, { exited: true, code: child?.exitCode ?? null, signal: child?.signalCode ?? null });
      return connection.exited;
    }
    if (connection.terminating) return connection.exited;
    connection.terminating = true;
    const hardTimeout = duration(this.options.shutdownHardTimeout, 5500);
    const grace = Math.min(duration(this.options.shutdownTimeout, 4000), Math.max(0, hardTimeout - 1));
    // Windows has no SIGTERM (child.kill is TerminateProcess of the bridge alone, orphaning the agent it started):
    // the graceful stop closes the core's stdin (the cores and bridges exit on its end), the forced one ends the
    // whole tree (taskkill /T /F).
    const windows = (this.options.platform || process.platform) === "win32";
    const endTree = this.options.killTree || killTree;
    const signal = (name) => {
      if (child.exitCode !== null || child.signalCode !== null) return;
      if (windows) {
        if (name === "SIGTERM") { try { child.stdin?.end(); } catch (error) { connection.killError = error.message; } }
        else if (!endTree(child.pid, name, { platform: "win32" })) { try { child.kill(name); } catch (error) { connection.killError = error.message; } }
        return;
      }
      try { child.kill(name); } catch (error) { connection.killError = error.message; }
    };
    // A stuck app-server may not process SIGTERM; bound cleanup without ever
    // referring to this.child, which may already be a replacement process.
    connection.killTimer = setTimeout(() => {
      connection.forced = true;
      signal("SIGKILL");
    }, grace);
    connection.deadlineTimer = setTimeout(() => {
      connection.forced = true;
      signal("SIGKILL");
      this.settleConnection(connection, {
        exited: child.exitCode !== null || child.signalCode !== null,
        timedOut: child.exitCode === null && child.signalCode === null,
        ...(connection.killError ? { error: connection.killError } : {}),
      });
    }, hardTimeout);
    // Keep both timers referenced. Electron additionally defers app.quit until
    // stopAndWait settles; an unref timer cannot guarantee final escalation.
    signal("SIGTERM");
    return connection.exited;
  }

  disconnect(connection, error, terminate = true, notify = true) {
    if (!connection || connection.closed) return;
    connection.closed = true;
    connection.reader?.close();
    const active = this.connection === connection;
    if (active) {
      // Detach before rejecting promises/emitting status; their handlers may
      // immediately call start() and must receive an independent connection.
      this.connection = null;
      this.child = null;
      this.launchArgs = null;
      this.launchCommand = null;
      this.ready = null;
      for (const [id, pending] of this.pending) {
        if (pending.connection !== connection) continue;
        clearTimeout(pending.timer);
        this.pending.delete(id);
        pending.reject(error);
      }
      this.approvalLedger.invalidate(connection, "disconnected");
    }
    if (terminate) this.terminate(connection);
    if (active && notify) this.emit("status", { connected: false, error: error.message });
  }

  fail(error) {
    this.disconnect(this.connection, error);
  }

  stop() {
    this.stopping = true;
    this.disconnect(this.connection, coreError(this, "{core} stopped."), true, false);
  }

  dispose() {
    this.disposed = true;
    this.stop();
  }

  stopAndWait() {
    this.stop();
    if (this.stopPromise) return this.stopPromise;
    // Snapshot only the connections present at this stop. A subsequent start
    // is independent and must not be killed by a previous stop's callbacks.
    const pending = [...this.connections].map((connection) => this.terminate(connection));
    this.stopPromise = Promise.all(pending).then((children) => ({
      exited: children.every((child) => child.exited),
      children,
    }));
    return this.stopPromise;
  }
}

function stopAllCodexClients() {
  if (shutdownPromise) return shutdownPromise;
  shuttingDown = true;
  shutdownPromise = Promise.all([...liveClients].map((client) => client.stopAndWait())).then((results) => {
    const children = results.flatMap((result) => result.children);
    return { exited: children.every((child) => child.exited), children };
  });
  return shutdownPromise;
}
module.exports = { CodexClient, stopAllCodexClients, resolveCore, coreKind, clientCoreName, reportedServerInfo, coreError, setCoreChoice, setCodexLaunch, codexBinary, stderrReason, withPowerShellBypass, windowsNodeCandidates, bundledNode, createNodeResolver, parseNodeVersion, nodeMeetsMinimum, deepseekCoreScript, bridgeScript, nodeBinary, setAgentToolsLaunch, setBeforeSpawn, setLocalEnvironment, foreignCoreEnv, workflowCoreEnv, stripEnvKeys };
