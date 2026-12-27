// Custom instructions (C1).
//
// DeepSeek core: the global instructions ARE the system prompt. When they are
// set, params.codeDesktop.customization.systemPrompt carries them and the
// bridge replaces every built-in section with that text (harness
// system-prompt.js); empty (or the feature switched off) keeps the built-in
// prompt. The project instructions (the nearest .code-desktop/instructions.md
// and the project override from settings) travel as
// customization.instructions and follow the system prompt: as their bare text
// after a custom one, under a "# Project instructions" heading after the
// built-in one. Both ride on thread/start, thread/resume and turn/start (the
// bridge applies them from the next model step).
// Codex core: with global instructions set they replace Codex's own prompt
// (thread/start and thread/resume baseInstructions, 0.155.1+), the project
// text alone is the developerInstructions (the app's default line goes), the
// personality is none and every instruction block Codex adds on its own is
// switched off for the thread (CUSTOM_PROMPT_CODEX_CONFIG): nothing the system
// wrote reaches the model. Without them the project text is appended to
// developerInstructions as before. Other cores can't replace their prompt; with
// global instructions they get those (and the project text) instead of the
// app's default line.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { normalizeInstructions, projectInstructionsFor } = require("./prefs/instructions.mjs");
const { coreForEngine, coreName, coreSupports } = require("./core-registry.mjs");
const i18n = require("./i18n/index.mjs");

const PROJECT_FILE = path.posix.join(".code-desktop", "instructions.md");
// No practical limit on the project instructions file (user preference).
const FILE_CAP = Number.MAX_SAFE_INTEGER;
// No total cap: everything the user wrote reaches the model (user preference).
const TOTAL_CAP = Infinity;
const MAX_LEVELS = 8;
const TRUNCATED = "[truncated]";
// thread/goal/set and codeDesktop/commands/execute start model turns on the agent too (goal rounds, /goal's round
// driver), so they carry the current instructions like turn/start: a change in Settings › Instructions reaches them.
const DEEPSEEK_METHODS = new Set(["thread/start", "thread/resume", "turn/start", "thread/goal/set", "codeDesktop/commands/execute"]);
const CODEX_METHODS = new Set(["thread/start", "thread/resume"]);
// Codex config keys (codex debug prompt-input) for the blocks it writes itself: permissions, environment context,
// collaboration-mode, apps, plugin and skills usage, and the skills list. Its multi-agent role (from the model catalog)
// and recommended plugins (only without plugins altogether) have no switch.
const CUSTOM_PROMPT_CODEX_CONFIG = Object.freeze({
  include_permissions_instructions: false, include_environment_context: false, include_collaboration_mode_instructions: false,
  include_apps_instructions: false, include_apps_usage_instructions: false, include_plugin_usage_instructions: false,
  include_skills_usage_instructions: false, "skills.include_instructions": false,
});
const PREVIEW_TIMEOUT = 15000;
const TEMPLATE = `<!--
  Project instructions for OpenClaude Desktop.
  Everything outside this comment is appended to the agent's system prompt for
  sessions in this folder and its subfolders. HTML comments are ignored.
  Example:
  - Use pnpm, not npm.
  - Run the unit tests before saying a change is done.
-->
`;

/** The nearest <dir>/.code-desktop/instructions.md, walking up from cwd (≤8 levels, never home or /). */
function findProjectFile(cwd, { home = os.homedir(), fs: fsys = fs } = {}) {
  if (typeof cwd !== "string" || !path.isAbsolute(cwd)) return null;
  let dir = path.resolve(cwd);
  for (let level = 0; level < MAX_LEVELS; level++) {
    if (dir === home || dir === path.parse(dir).root) return null;
    const candidate = path.join(dir, PROJECT_FILE);
    try { if (fsys.statSync(candidate).isFile()) return candidate; } catch {}
    const parent = path.dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
  return null;
}

// The template's comment (and any other HTML comment) contributes nothing.
const stripComments = (text) => text.replace(/<!--[\s\S]*?-->/g, "");
const clean = (text) => (typeof text === "string" ? stripComments(text.replace(/\r\n?/g, "\n")).trim() : "");

/** Reads the project file as UTF-8, capped at 32 KB. */
function readProjectFile(file, fsys = fs) {
  if (!file) return { text: "", bytes: 0, exists: false };
  try {
    const stat = fsys.statSync(file);
    if (!stat.isFile()) return { text: "", bytes: 0, exists: false };
    const fd = fsys.openSync(file, "r");
    try {
      const buffer = Buffer.alloc(Math.min(stat.size, FILE_CAP));
      const read = fsys.readSync(fd, buffer, 0, buffer.length, 0);
      return { text: buffer.subarray(0, read).toString("utf8").replace(/�+$/, ""), bytes: stat.size, exists: true, capped: stat.size > FILE_CAP };
    } finally { fsys.closeSync(fd); }
  } catch { return { text: "", bytes: 0, exists: false }; }
}

/**
 * text: the appended block for the Codex core (global + project, with headings).
 * systemPrompt: the global text that replaces the DeepSeek core's built-in prompt, or null.
 * instructions: the project block the DeepSeek core adds after the system prompt, or null.
 * @returns {{text:string, systemPrompt:string|null, instructions:string|null, parts:{source:string, path?:string, chars:number}[], chars:number, truncated:boolean, root:string|null}}
 */
function composeInstructions({ prefs, cwd, fileText = "", filePath = null }) {
  const value = normalizeInstructions(prefs);
  const empty = { text: "", systemPrompt: null, instructions: null, parts: [], chars: 0, truncated: false, root: null };
  if (!value.enabled) return empty;
  const parts = [], blocks = [];
  const global = clean(value.global);
  // The system prompt is the user's text as written (comments included), only trimmed.
  const systemPrompt = value.global.trim() ? value.global.trim() : null;
  if (global) { blocks.push(`# Custom instructions\n${global}`); parts.push({ source: "global", chars: global.length }); }
  const entry = projectInstructionsFor(value, cwd);
  const file = entry?.useFile === false ? "" : clean(fileText);
  const override = clean(entry?.text);
  const root = entry?.root ?? (filePath ? path.dirname(path.dirname(filePath)) : null) ?? (typeof cwd === "string" ? cwd : null);
  let instructions = null;
  if (file || override) {
    const body = [file, override].filter(Boolean).join("\n\n");
    blocks.push(`# Project instructions (${root})\n${body}`);
    instructions = systemPrompt ? body : `# Project instructions (${root})\n${body}`;
    if (file) parts.push({ source: "projectFile", path: filePath, chars: file.length });
    if (override) parts.push({ source: "projectOverride", path: entry.root, chars: override.length });
  }
  let text = blocks.join("\n\n"), truncated = false;
  if (text.length > TOTAL_CAP) { text = `${text.slice(0, TOTAL_CAP - TRUNCATED.length - 1)}\n${TRUNCATED}`; truncated = true; }
  return { text, systemPrompt, instructions, parts, chars: text.length, truncated, root: file || override ? root : null };
}

/** Reads fresh from disk and composes for cwd. */
function composeFor(prefs, cwd, { home, fs: fsys = fs } = {}) {
  const value = normalizeInstructions(prefs);
  const entry = projectInstructionsFor(value, cwd);
  const filePath = findProjectFile(cwd, { home, fs: fsys });
  const file = readProjectFile(entry?.useFile === false ? null : filePath, fsys);
  return { ...composeInstructions({ prefs: value, cwd, fileText: file.text, filePath }), filePath, entry };
}

/**
 * Mutates params for the core request. engine is serverInfo.engine;
 * read(cwd) returns the composition for cwd.
 */
function decorateCoreParams(method, params, { engine, cwd, read, resumeSurface }) {
  if (!params || typeof params !== "object") return params;
  if (coreSupports(engine, "customization")) {
    if (!DEEPSEEK_METHODS.has(method)) return params;
    const { systemPrompt = null, instructions = null } = read(cwd);
    const codeDesktop = params.codeDesktop && typeof params.codeDesktop === "object" ? params.codeDesktop : {};
    params.codeDesktop = { ...codeDesktop, customization: { ...codeDesktop.customization, systemPrompt: systemPrompt || null, instructions: instructions || null } };
    return params;
  }
  if (!CODEX_METHODS.has(method)) return params;
  const { text, systemPrompt = null, instructions = null } = read(cwd);
  if (systemPrompt) {
    // The user's prompt is the whole prompt: no default line, no built-in prose.
    if ((engine?.engine ?? engine) === "codex") {
      params.baseInstructions = systemPrompt;
      params.developerInstructions = instructions || null;
      params.personality = "none";
      params.config = { ...(params.config && typeof params.config === "object" ? params.config : {}), ...CUSTOM_PROMPT_CODEX_CONFIG };
    } else params.developerInstructions = text;
    return params;
  }
  // Native Codex initialize omits engine. The registry maps that report to
  // Codex, while non-Codex packs have already been named by reportedServerInfo.
  const nativeCodex = engine === "codex" || (engine && typeof engine === "object" && coreForEngine(engine.engine).id === "codex");
  if (nativeCodex && !params.baseInstructions) {
    // The common Code start line is shared by the composer, task suggestions,
    // routines and imported threads. Keep custom prompts and other surfaces intact.
    const next = require("./codex-workflow.cjs").codeInstructions(params.developerInstructions, {
      resume: method === "thread/resume" && resumeSurface === "code",
      surface: params.codeDesktop?.surface ?? resumeSurface ?? "code",
    });
    if (next !== undefined) params.developerInstructions = next;
  }
  if (!text) return params;
  params.developerInstructions = [typeof params.developerInstructions === "string" ? params.developerInstructions : "", text].filter(Boolean).join("\n\n");
  return params;
}

/** The bridge's preview, reduced to the fields the page shows. */
function systemPromptResult(result) {
  const value = result && typeof result === "object" ? result : {};
  const text = typeof value.text === "string" ? value.text : "";
  return { text, defaultText: typeof value.defaultText === "string" ? value.defaultText : "", defaultTemplate: typeof value.defaultTemplate === "string" ? value.defaultTemplate : "", custom: value.custom === true, exact: value.exact === true,
    sections: Array.isArray(value.sections) ? value.sections.filter(s => s && typeof s.name === "string").map(s => ({ name: s.name, chars: Number(s.chars) || 0 })) : [],
    tools: Array.isArray(value.tools) ? value.tools.filter(t => typeof t === "string") : [],
    model: typeof value.variables?.model === "string" ? value.variables.model : null,
    cwd: typeof value.cwd === "string" ? value.cwd : null, threadId: typeof value.threadId === "string" ? value.threadId : null };
}

function projectFileTarget(prefs, cwd, options) {
  const found = findProjectFile(cwd, options);
  if (found) return found;
  const entry = projectInstructionsFor(normalizeInstructions(prefs), cwd);
  return path.join(entry?.root ?? cwd, PROJECT_FILE);
}

// The instruction files the DeepSeek core loads itself (dsh-agent-instructions, mounted by dsh-base): the harness
// home's AGENTS.md, then AGENTS.md, CLAUDE.md, AGENTS.local.md and CLAUDE.local.md in every folder from the project
// root (the nearest folder with .git, else the session folder) down to the session folder. They are sent as a
// separate baseline message (capped at 64 KiB), not inside the system prompt.
const CORE_INSTRUCTION_NAMES = ["AGENTS.md", "CLAUDE.md", "AGENTS.local.md", "CLAUDE.local.md"];
/**
 * Which instruction files a core loads itself: the global file and the names looked up in every folder from the project
 * root down to the session folder. DeepSeek Harness (above), Antigravity (below), Codex (AGENTS.override.md or
 * AGENTS.md, global $CODEX_HOME/AGENTS.md), and OpenCode (below: globals, walkUp). null: none known.
 */
function coreInstructionSpec(engine, { home, env = process.env } = {}) {
  if (engine === "deepseek") return { global: path.join(typeof env.DSH_HOME === "string" && env.DSH_HOME ? env.DSH_HOME : path.join(home, ".dsh"), "AGENTS.md"), names: CORE_INSTRUCTION_NAMES };
  if (engine === "antigravity") {
    return { global: path.join(home, ".gemini", "GEMINI.md"), names: ["GEMINI.md", "AGENTS.md", "CLAUDE.md"] };
  }
  if (engine === "codex") return { global: path.join(typeof env.CODEX_HOME === "string" && env.CODEX_HOME ? env.CODEX_HOME : path.join(home, ".codex"), "AGENTS.md"), names: ["AGENTS.override.md", "AGENTS.md"] };
  // OpenCode (session/instruction.ts systemPaths): the first global file that exists of
  // <config>/AGENTS.md and ~/.claude/CLAUDE.md (unless OPENCODE_DISABLE_CLAUDE_CODE_PROMPT); per project, every
  // AGENTS.md from the session folder up to the worktree, else every CLAUDE.md, else every CONTEXT.md (deprecated).
  if (engine === "opencode") {
    const flag = (name) => /^(1|true)$/i.test(String(env[name] ?? "").trim());
    const claude = !flag("OPENCODE_DISABLE_CLAUDE_CODE_PROMPT");
    const configHome = typeof env.XDG_CONFIG_HOME === "string" && env.XDG_CONFIG_HOME ? env.XDG_CONFIG_HOME : path.join(home, ".config");
    return { globals: [path.join(configHome, "opencode", "AGENTS.md"), ...(claude ? [path.join(home, ".claude", "CLAUDE.md")] : [])],
      names: ["AGENTS.md", ...(claude ? ["CLAUDE.md"] : []), "CONTEXT.md"], walkUp: true };
  }
  return null;
}
function coreInstructionFiles(cwd, { home, env = process.env, fs: fsys = fs, engine = "deepseek" } = {}) {
  const spec = coreInstructionSpec(engine, { home, env });
  if (!spec) return [];
  const stat = (file) => { try { const info = fsys.statSync(file); return info.isFile() ? { exists: true, bytes: info.size } : { exists: false, bytes: 0 }; } catch { return { exists: false, bytes: 0 }; } };
  // globals: the core reads the first one that exists (none existing: the first is where to create one).
  const global = spec.globals ? spec.globals.find((file) => stat(file).exists) ?? spec.globals[0] : spec.global;
  const files = [{ path: global, scope: "global", ...stat(global) }];
  if (typeof cwd !== "string" || !path.isAbsolute(cwd)) return files;
  let root = null;
  for (let dir = cwd; ; dir = path.dirname(dir)) {
    if (fsys.existsSync(path.join(dir, ".git"))) { root = dir; break; }
    if (path.dirname(dir) === dir || dir === home) break;
  }
  const chain = [];
  for (let dir = cwd; ; dir = path.dirname(dir)) { chain.unshift(dir); if (dir === (root ?? cwd) || path.dirname(dir) === dir) break; }
  if (spec.walkUp) {
    // findUp order (the session folder first); the first name with any match wins.
    const up = (name) => [...chain].reverse().map((dir) => path.join(dir, name)).map((file) => ({ file, info: stat(file) })).filter(({ info }) => info.exists);
    const add = (matches) => { for (const { file, info } of matches) files.push({ path: file, scope: "project", ...info }); };
    const [first, ...rest] = spec.names;
    const agents = up(first);
    if (agents.length) {
      add(agents);
    } else for (const name of rest) { const matches = up(name); if (matches.length) { add(matches); break; } }
    return files;
  }
  for (const dir of chain) for (const name of spec.names) {
    const file = path.join(dir, name), info = stat(file);
    if (info.exists) files.push({ path: file, scope: "project", ...info });
  }
  return files;
}

// The running core's instruction-file family: the DeepSeek core by its profile capability, else by descriptor id.
function runningEngine(client) {
  const info = client?.serverInfo;
  if (!info) return null;
  if (coreSupports(info, "harnessProfile")) return "deepseek";
  return coreForEngine(info.engine).id;
}

function createInstructionsService({ getConfig, getClient, shell, knownCwd, home = os.homedir(), fs: fsys = fs }) {
  const prefs = () => getConfig()?.customInstructions;
  const sessionCwd = (params) => {
    const config = getConfig() || {};
    if (typeof params?.cwd === "string" && params.cwd) return params.cwd;
    const meta = typeof params?.threadId === "string" ? config.threadMetadata?.[params.threadId] : undefined;
    return typeof meta?.cwd === "string" && meta.cwd ? meta.cwd : config.cwd;
  };
  const preview = (cwd) => {
    const result = composeFor(prefs(), cwd, { home, fs: fsys });
    const target = projectFileTarget(prefs(), cwd, { home, fs: fsys });
    const file = readProjectFile(target, fsys);
    const engine = coreForEngine(getClient()?.serverInfo?.engine).id;
    return { text: result.text, systemPrompt: result.systemPrompt, instructions: result.instructions, parts: result.parts, chars: result.chars, truncated: result.truncated, root: result.root, cwd, engine,
      project: result.entry ? { root: result.entry.root, text: result.entry.text, useFile: result.entry.useFile } : null,
      file: { path: target, exists: file.exists, bytes: file.bytes } };
  };
  async function run(p = {}) {
    const cwd = knownCwd(p.cwd);
    switch (p.op) {
      case "preview": return preview(cwd);
      case "system-prompt": {
        // The exact system prompt the DeepSeek core assembles for this project with the saved
        // settings (harness codeDesktop/systemPrompt/preview), plus its built-in default.
        const client = getClient();
        // Not connected (a failed start, a restart, a core switch), or a core without the preview (Codex).
        if (!client?.serverInfo) throw new Error(i18n.t("Connect {core} first: the preview asks the running core.", { core: coreName(getConfig()?.core) }));
        if (!coreSupports(client.serverInfo, "systemPromptPreview")) throw new Error(i18n.t("{core} can’t show its final system prompt.", { core: coreName(client.serverInfo) }));
        const { systemPrompt, instructions } = composeFor(prefs(), cwd, { home, fs: fsys });
        const config = getConfig() || {};
        const threadId = typeof p.threadId === "string" && (config.threadIds || []).includes(p.threadId) ? p.threadId : undefined;
        const model = typeof p.model === "string" && p.model ? p.model : undefined;
        const result = await client.request("codeDesktop/systemPrompt/preview", { cwd, ...(threadId ? { threadId } : {}), ...(model ? { model } : {}),
          codeDesktop: { customization: { systemPrompt: systemPrompt || null, instructions: instructions || null } } }, PREVIEW_TIMEOUT);
        return systemPromptResult(result);
      }
      case "create-file": {
        const target = projectFileTarget(prefs(), cwd, { home, fs: fsys });
        fsys.mkdirSync(path.dirname(target), { recursive: true });
        try { fsys.writeFileSync(target, TEMPLATE, { flag: "wx" }); } catch (error) { if (error?.code !== "EEXIST") throw error; }
        const error = await shell.openPath(target);
        if (error) throw new Error(error);
        return preview(cwd);
      }
      case "open-file": {
        const target = projectFileTarget(prefs(), cwd, { home, fs: fsys });
        if (!readProjectFile(target, fsys).exists) throw new Error("The instructions file doesn’t exist yet.");
        const error = await shell.openPath(target);
        if (error) throw new Error(error);
        return true;
      }
      case "reveal-file": {
        const target = projectFileTarget(prefs(), cwd, { home, fs: fsys });
        if (!readProjectFile(target, fsys).exists) throw new Error("The instructions file doesn’t exist yet.");
        shell.showItemInFolder(target);
        return true;
      }
      // The DeepSeek core's own instruction files (coreInstructionFiles): listed, opened, revealed; only the harness
      // home's AGENTS.md can be created here. A path must be one the list names.
      case "core-files": {
        const client = getClient();
        if (!client?.serverInfo) return { files: [] };
        return { files: coreInstructionFiles(cwd, { home, fs: fsys, engine: runningEngine(client) }) };
      }
      case "core-file-open":
      case "core-file-reveal":
      case "core-file-create": {
        const engine = runningEngine(getClient());
        const files = coreInstructionFiles(cwd, { home, fs: fsys, engine });
        const target = files.find((file) => file.path === p.path);
        if (!target) throw new Error("Unknown instructions file.");
        if (p.op === "core-file-create") {
          if (target.scope !== "global") throw new Error("Only the global instructions file can be created here.");
          fsys.mkdirSync(path.dirname(target.path), { recursive: true });
          const name = coreForEngine(getClient()?.serverInfo?.engine).assistant || coreForEngine(getClient()?.serverInfo?.engine).name;
          try { fsys.writeFileSync(target.path, `# Instructions for every ${name} session\n\n`, { flag: "wx" }); } catch (error) { if (error?.code !== "EEXIST") throw error; }
        } else if (!target.exists) throw new Error("The instructions file doesn’t exist yet.");
        if (p.op === "core-file-reveal") { shell.showItemInFolder(target.path); return true; }
        const error = await shell.openPath(target.path);
        if (error) throw new Error(error);
        return { files: coreInstructionFiles(cwd, { home, fs: fsys, engine }) };
      }
      default: throw new Error("Unsupported instructions operation.");
    }
  }
  function decorate(method, params) {
    try {
      const config = method === "thread/resume" ? getConfig() : null;
      const resumeSurface = config?.threadIds?.includes(params?.threadId) ? config.sessionMetadata?.[params.threadId]?.surface ?? "code" : undefined;
      return decorateCoreParams(method, params, { engine: getClient()?.serverInfo, cwd: sessionCwd(params), resumeSurface,
        read: (cwd) => composeFor(prefs(), cwd, { home, fs: fsys }) });
    } catch (error) {
      // Instructions never block a message; the session runs without them.
      console.warn("Custom instructions were not attached:", error);
      return params;
    }
  }
  // The user's global instructions are on and non-empty: they are the whole prompt, nothing the system wrote is sent.
  const customPromptActive = () => { const value = normalizeInstructions(prefs()); return value.enabled && !!value.global.trim(); };
  return { run, decorate, customPromptActive };
}

module.exports = { CUSTOM_PROMPT_CODEX_CONFIG, createInstructionsService, findProjectFile, composeInstructions, composeFor, decorateCoreParams, readProjectFile, systemPromptResult, coreInstructionFiles, PROJECT_FILE, TOTAL_CAP };
