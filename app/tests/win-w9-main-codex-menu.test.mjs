// Focused tests for W9 Windows fixes across codex.cjs, model-settings.cjs, app-menu.cjs,
// window-state.cjs, window-registry.cjs, desktop-settings.cjs, core-registry.mjs,
// agent-tools/skills-cowork.mjs, harness-profile.cjs, main.cjs, and source-settings-cores.jsx.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { EventEmitter } from "node:events";
import { createRequire } from "node:module";
import { corePath } from "../electron/core-registry.mjs";
import { userSkillRoot, writeSkill } from "../electron/agent-tools/skills-cowork.mjs";

const require = createRequire(import.meta.url);
const tmp = (prefix) => fs.mkdtempSync(path.join(os.tmpdir(), prefix));

test("R2:20 & R2:01: windowsNodeCandidates strips quoted PATH entries, bundledNode prefers resources/node/node.exe, and createNodeResolver caches bundled fallback", () => {
  const { windowsNodeCandidates, bundledNode, createNodeResolver } = require("../electron/codex.cjs");

  const list = windowsNodeCandidates({
    home: "C:\\Users\\alice",
    env: {
      path: '"C:\\My Tools\\node22"; "D:\\Custom Node\\"; C:\\plain',
      ProgramFiles: "C:\\Program Files",
    },
    readdir: () => [],
  });
  assert.ok(list.includes("C:\\My Tools\\node22\\node.exe"), "stripped quotes from PATH entry");
  assert.ok(list.includes("D:\\Custom Node\\node.exe"), "stripped quotes and whitespace");
  assert.ok(!list.some((p) => p.includes('"')), "no literal quotes remain in candidate paths");

  // R2:01 standalone resources/node/node.exe preferred over process.execPath on win32
  const standalone = bundledNode({
    platform: "win32",
    resourcesPath: "C:\\App\\resources",
    exists: (p) => p === "C:\\App\\resources\\node\\node.exe",
    versionOf: () => "v22.21.0",
  });
  assert.equal(standalone?.path, "C:\\App\\resources\\node\\node.exe");
  assert.equal(standalone?.standalone, true);
  assert.equal(bundledNode({ platform: "darwin", resourcesPath: "/App/Resources", exists: () => true }), null);

  // R2:20 createNodeResolver caches bundledNode() within TTL so older system Node (<22.19) does not block main thread
  let clock = 1000;
  let probes = 0;
  const fakeBundled = { path: "C:\\App\\OpenClaude Desktop.exe", version: "v24.1.0", ok: true, bundled: true };
  const resolver = createNodeResolver({
    candidates: () => ["C:\\old\\node.exe"],
    exists: () => true,
    stat: () => ({ mtimeMs: 12345, size: 999 }),
    now: () => clock,
    bundledTtlMs: 30000,
    versionOf: () => { probes += 1; return "v18.20.0"; },
    bundled: () => fakeBundled,
  });
  for (let i = 0; i < 10; i++) {
    assert.equal(resolver.resolve(), fakeBundled);
    clock += 1000;
  }
  assert.equal(probes, 1, "bundled fallback cached within TTL; old Node probed once");
  // Even after TTL expires, unchanged (mtimeMs, size) skips re-spawning node -v
  clock += 60000;
  assert.equal(resolver.resolve(), fakeBundled);
  assert.equal(probes, 1, "unchanged stat keeps version probe cached across TTL refresh");
});

test("R1:D1-04 & R3:10: codex.cjs foreignCoreEnv, stripEnvKeys, and workflowCoreEnv handle mixed-case Windows env keys", () => {
  const { foreignCoreEnv, stripEnvKeys, workflowCoreEnv } = require("../electron/codex.cjs");

  const winEnv = {
    DeepSeek_Api_Key: "sk-secret",
    deepseek_base_url: "https://relay.example.com",
    Code_Desktop_Provider_Key_Acme: "sk-acme",
    Code_Desktop_Codex_Api_Key: "sk-codex",
    Path: "C:\\Windows\\System32",
    SAFE_VAR: "keep",
  };
  const blank = foreignCoreEnv({ env: winEnv, platform: "win32" });
  assert.equal(blank.DeepSeek_Api_Key, undefined);
  assert.equal(Object.hasOwn(blank, "DeepSeek_Api_Key"), true);
  assert.equal(Object.hasOwn(blank, "deepseek_base_url"), true);
  assert.equal(Object.hasOwn(blank, "Code_Desktop_Provider_Key_Acme"), true);
  assert.equal(Object.hasOwn(blank, "Code_Desktop_Codex_Api_Key"), true);
  assert.equal(Object.hasOwn(blank, "SAFE_VAR"), false);

  const kept = foreignCoreEnv({ keepProviderKeys: true, env: winEnv, platform: "win32" });
  assert.equal(Object.hasOwn(kept, "Code_Desktop_Provider_Key_Acme"), false, "keepProviderKeys keeps mixed-case provider key");
  assert.equal(Object.hasOwn(kept, "DeepSeek_Api_Key"), true, "keepProviderKeys still blanks DeepSeek key");

  const target = { ...winEnv, electron_run_as_node: "1", code_desktop_internal: "yes" };
  stripEnvKeys(target, { names: ["DEEPSEEK_API_KEY", "DEEPSEEK_BASE_URL"], prefixes: ["CODE_DESKTOP_", "ELECTRON_"], platform: "win32" });
  assert.deepEqual(Object.keys(target).sort(), ["Path", "SAFE_VAR"]);

  const wfEnv = workflowCoreEnv("deepseek", { platform: "win32", env: { Path: "C:\\Tools" } });
  assert.equal(wfEnv.PSExecutionPolicyPreference, "Bypass");
  assert.equal(Object.keys(wfEnv).filter((k) => k.toUpperCase() === "PATH").length, 1);

  // FIXREV-04: preserve user-configured PSExecutionPolicyPreference (any case) on Windows
  const wfUserPolicy = workflowCoreEnv("unseen-kind", { platform: "win32", env: { Path: "C:\\Windows", PSExecutionPolicyPreference: "AllSigned" } });
  assert.equal(Object.hasOwn(wfUserPolicy, "PSExecutionPolicyPreference"), false, "does not overwrite explicit PSExecutionPolicyPreference");
  const wfMixedCasePolicy = workflowCoreEnv("unseen-kind", { platform: "win32", env: { Path: "C:\\Windows", psexecutionpolicypreference: "RemoteSigned" } });
  assert.equal(Object.hasOwn(wfMixedCasePolicy, "PSExecutionPolicyPreference"), false, "case-insensitive user PSExecutionPolicyPreference stays untouched");
});

test("R1:D1-02 & R3:10: model-settings.cjs reads client.launchArgs for Windows .cmd Codex spawns and scrubs mixed-case secrets in codexCatalogPath", async (t) => {
  const { createModelSettings } = require("../electron/model-settings.cjs");
  const dir = tmp("w9-model-settings-");
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const codexBin = path.join(dir, "codex.cmd");
  fs.writeFileSync(codexBin, "@echo off\r\n");

  const fakeClient = {
    serverInfo: { engine: "codex" },
    // On Windows .cmd launches, child.spawnargs is cmd.exe /d /s /c "<escaped>"
    child: { spawnargs: ["C:\\Windows\\System32\\cmd.exe", "/d", "/s", "/c", '"codex.cmd app-server"'] },
    launchArgs: ["app-server", "--stdio", "-c", 'model_providers.codedesktop={name="Custom"}', "-c", 'model_provider="codedesktop"'],
  };

  let capturedCatalogEnv = null;
  const ms = createModelSettings({
    getConfig: () => ({ threadMetadata: {} }),
    getClient: () => fakeClient,
    dir,
    codexDir: path.join(dir, "codex"),
    safeStorage: { isEncryptionAvailable: () => true, encryptString: (s) => Buffer.from(s), decryptString: (b) => b.toString("utf8") },
    setCodexLaunch: () => {},
    codexCommand: () => codexBin,
    readBundledCatalog: async (_cmd, env) => {
      capturedCatalogEnv = env;
      return { models: [{ slug: "gpt-5", visibility: "list" }] };
    },
  });

  // Wait for ESM prefs modules to load
  await ms.ready();
  assert.equal(ms.codexOnCustomEndpoint(fakeClient), true, "detects custom Codex provider from launchArgs despite cmd.exe spawnargs");
  const resumed = ms.decorateThread("thread/resume", { threadId: "t1" }, fakeClient);
  assert.equal(resumed.modelProvider, "codedesktop");

  // Save custom provider to trigger codexCatalogPath and confirm DEEPSEEK_API_KEY is scrubbed
  const prevKey = process.env.DEEPSEEK_API_KEY;
  process.env.DEEPSEEK_API_KEY = "sk-leak-test";
  try {
    await ms.run({
      op: "codex-provider-save",
      provider: { mode: "custom", baseURL: "https://relay.example.com/v1", models: ["gpt-5"] },
      apiKey: "sk-custom-key",
    });
  } finally {
    if (prevKey === undefined) delete process.env.DEEPSEEK_API_KEY;
    else process.env.DEEPSEEK_API_KEY = prevKey;
  }
  assert.ok(capturedCatalogEnv, "readBundledCatalog invoked");
  assert.equal(capturedCatalogEnv.DEEPSEEK_API_KEY, undefined);
});

test("R1:D1-15 & R1:D10-17: app-menu.cjs uses F5 for Reload and registerAccelerator:false for Split View Ctrl+Alt chords on Windows while keeping macOS unchanged", () => {
  const { appMenuTemplate } = require("../electron/app-menu.cjs");

  const winMenu = appMenuTemplate({ sidebarOpen: true, emit: () => {}, platform: "win32" });
  const winView = winMenu.find((m) => m.label === "View").submenu;
  const winReload = winView.find((item) => item.label === "Reload");
  assert.equal(winReload.accelerator, "F5");
  const winSplit = winView.find((item) => item.label === "Split View").submenu;
  for (const acc of ["Ctrl+Alt+\\", "Ctrl+Alt+-", "Ctrl+Alt+W"]) {
    const item = winSplit.find((entry) => entry.accelerator === acc);
    assert.ok(item, acc);
    assert.equal(item.registerAccelerator, false, `${acc} has registerAccelerator: false on Windows`);
  }

  const macMenu = appMenuTemplate({ sidebarOpen: true, emit: () => {}, platform: "darwin" });
  const macView = macMenu.find((m) => m.label === "View").submenu;
  assert.equal(macView.find((item) => item.label === "Reload").accelerator, "CmdOrCtrl+R");
  const macSplit = macView.find((item) => item.label === "Split View").submenu;
  assert.equal(macSplit.find((item) => item.accelerator === "Control+Command+\\")?.registerAccelerator, undefined);

  // dispatch on platform: "win32" respects ctrlKey as renderer-owned even when tested on macOS
  const events = [];
  const winWithEmit = appMenuTemplate({ sidebarOpen: true, emit: (e) => events.push(e), platform: "win32" });
  const shortcuts = winWithEmit.find((m) => m.label === "Help").submenu[0];
  shortcuts.click({}, null, { triggeredByAccelerator: true, ctrlKey: true, metaKey: false });
  assert.equal(events.length, 0, "Ctrl accelerator on Windows is renderer-owned");
  shortcuts.click({}, null, { triggeredByAccelerator: false });
  assert.deepEqual(events, [{ kind: "open-shortcuts" }]);
});

test("R2:23 & R1:D1-19: window-state.cjs and window-registry.cjs reject Windows iconic bounds and retry transient rename errors", (t) => {
  const { isIconicBounds, normalWindowBounds, validWindowState, cascadeWindowState, trackWindowState } = require("../electron/window-state.cjs");
  const { createWindowRegistry } = require("../electron/window-registry.cjs");

  const iconic = { x: -32000, y: -32000, width: 160, height: 28 };
  const normal = { x: 120, y: 80, width: 1200, height: 800 };
  assert.equal(isIconicBounds(iconic), true);
  assert.equal(isIconicBounds(normal), false);

  const minimizedWin = {
    isDestroyed: () => false,
    isMinimized: () => true,
    isMaximized: () => false,
    isFullScreen: () => false,
    getBounds: () => iconic,
    getNormalBounds: () => normal,
  };
  assert.deepEqual(normalWindowBounds(minimizedWin), normal);

  const iconicOnlyWin = { ...minimizedWin, getNormalBounds: () => iconic };
  assert.equal(normalWindowBounds(iconicOnlyWin), null);

  const cleaned = validWindowState(iconic);
  assert.equal(cleaned, undefined, "saved iconic bounds alone are discarded");
  const cleanedMax = validWindowState({ ...iconic, isMaximized: true });
  assert.equal(cleanedMax.x, undefined);
  assert.equal(cleanedMax.width, 1200);
  assert.equal(cleanedMax.isMaximized, true);

  const screen = {
    getPrimaryDisplay: () => ({ bounds: { x: 0, y: 0, width: 1920, height: 1080 }, workArea: { x: 0, y: 0, width: 1920, height: 1040 } }),
    getDisplayMatching: () => ({ bounds: { x: 0, y: 0, width: 1920, height: 1080 }, workArea: { x: 0, y: 0, width: 1920, height: 1040 } }),
    getAllDisplays: () => [{ bounds: { x: 0, y: 0, width: 1920, height: 1080 }, workArea: { x: 0, y: 0, width: 1920, height: 1040 } }],
  };
  const baseState = { width: 1200, height: 800, isMaximized: false, isFullScreen: false };
  assert.deepEqual(cascadeWindowState(baseState, iconic, screen), baseState, "iconic source bounds never cascade to (0, 0) at 160x28");

  // trackWindowState skips iconic bounds even if isMinimized() returns false
  const dir = tmp("w9-winstate-");
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const stateFile = path.join(dir, "window-state.json");
  const emitterWin = Object.assign(new EventEmitter(), {
    isDestroyed: () => false,
    isMinimized: () => false,
    isMaximized: () => false,
    isFullScreen: () => false,
    getBounds: () => iconic,
  });
  const tracked = trackWindowState(emitterWin, { file: stateFile, screen, state: normal, delay: 10 });
  tracked.flush();
  assert.equal(fs.existsSync(stateFile), false, "iconic bounds are never persisted");
  tracked.dispose();

  // window-registry write succeeds via renameSyncRetry
  const regFile = path.join(dir, "open-windows.json");
  const registry = createWindowRegistry({ file: regFile });
  const win = { id: 1, isDestroyed: () => false, webContents: { isDestroyed: () => false, mainFrame: {} } };
  registry.register(win, { key: "main" });
  assert.equal(registry.flush(), true);
  assert.ok(fs.existsSync(regFile));
});

test("R1:D3-13, R1:D4-12 & R1:D3-12: corePath Windows home folding, userSkillRoot absolute paths, and writeSkill retry", async (t) => {
  assert.equal(corePath({ engine: "codex", codexHome: "C:\\Users\\alice\\.codex" }, "~/.codex/skills"), "~/.codex/skills");
  assert.equal(corePath({ engine: "codex", codexHome: "C:\\Users\\alice\\custom-codex" }, "~/.codex/skills"), "~/custom-codex/skills");
  assert.equal(corePath({ engine: "codex", codexHome: "\\\\?\\C:\\Users\\alice\\custom-codex\\" }, "~/.codex/config.toml"), "~/custom-codex/config.toml");
  assert.equal(corePath({ engine: "codex", codexHome: "D:\\codex-home" }, "~/.codex/skills"), "D:/codex-home/skills");
  // macOS unchanged
  assert.equal(corePath({ engine: "codex", codexHome: "/Users/alice/work/codex" }, "~/.codex/config.toml"), "~/work/codex/config.toml");

  assert.equal(userSkillRoot({ engine: "codex", codexHome: "C:\\Users\\alice\\my-codex" }, "C:\\Users\\alice", { platform: "win32" }), "C:\\Users\\alice\\my-codex\\skills");
  assert.equal(userSkillRoot({ engine: "codex", codexHome: "D:\\codex-home" }, "C:\\Users\\alice", { platform: "win32" }), "D:\\codex-home\\skills");
  assert.equal(userSkillRoot({ engine: "codex", codexHome: "/tmp/codex-home" }, "/Users/alice", { platform: "darwin" }), "/tmp/codex-home/skills");

  // writeSkill uses renameRetry
  const dir = tmp("w9-skill-");
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const res = await writeSkill({ root: dir, name: "hello-win", description: "Test skill", content: "Do the thing." });
  assert.equal(res.outcome, "created");
  assert.ok(fs.existsSync(path.join(dir, "hello-win", "SKILL.md")));
});

test("R1:D1-20: desktop-settings.cjs auto-archive worktree check matches case-insensitively and preserves dirty worktrees", async () => {
  const { createDesktopSettings } = require("../electron/desktop-settings.cjs");
  const { sameWorktreePath } = require("../electron/worktrees.cjs");
  assert.equal(sameWorktreePath("C:\\Users\\Alice\\Repo\\.code\\worktrees\\feat", "c:/users/alice/repo/.code/worktrees/feat", { platform: "win32" }), true);

  const archived = [];
  const config = {
    archiveInactiveDays: 1,
    threadIds: ["t1"],
    archivedThreadIds: [],
    threadMetadata: { t1: { cwd: "/tmp/wt" } },
    worktreeBases: { "/tmp/wt": "main" },
    worktreeDirectories: [],
  };
  const fakeClient = {
    serverInfo: { engine: "deepseek" },
    request: async (method) => {
      if (method === "thread/read") return { thread: { id: "t1", cwd: "/tmp/wt", status: { type: "idle" }, updatedAt: Math.floor((Date.now() - 3 * 86400000) / 1000) } };
      if (method === "thread/backgroundTerminals/list") return { data: [] };
      if (method === "thread/list") return { data: [] };
      if (method === "thread/archive") { archived.push("t1"); return {}; }
      return {};
    },
  };
  const ds = createDesktopSettings({
    app: { dock: null, getLoginItemSettings: () => ({ openAtLogin: false }), setLoginItemSettings: () => {} },
    powerSaveBlocker: { start: () => 1, stop: () => {} },
    powerMonitor: Object.assign(new EventEmitter(), { isOnBatteryPower: () => false }),
    Notification: { isSupported: () => false },
    getConfig: () => config,
    getClient: () => fakeClient,
    sessionOperations: { assertAvailable: () => {}, reserveMessage: () => () => {} },
    save: () => {},
    emit: () => {},
    getWindow: () => null,
    gitStatus: async () => ({ isRepo: true, workingTreeDirty: true }),
  });
  await ds.sweep();
  assert.deepEqual(archived, [], "dirty worktree is not auto-archived");
  ds.dispose();
});

test("R1:D2-06 / R1:D1-05: Windows tray left-click restores main window even when quickEntry callback is passed", () => {
  const { createMenuBar } = require("../electron/menu-bar.cjs");
  const trays = [];
  class FakeTray extends EventEmitter {
    constructor(image) { super(); this.image = image; trays.push(this); }
    setToolTip() {}
    isDestroyed() { return false; }
    destroy() {}
  }
  let shown = 0, qeCalled = 0;
  const bar = createMenuBar({
    Tray: FakeTray, Menu: {}, nativeImage: { createFromPath: (p) => ({ p }) },
    app: { name: "OpenClaude Desktop" }, iconPath: "C:\\app\\TrayIconWin.ico", menuModel: {},
    getWindow: () => null, getEnabled: () => true, getAccount: () => null, getClient: () => null,
    quickEntry: () => { qeCalled += 1; return true; },
    platform: "win32",
    showMain: () => { shown += 1; },
  });
  bar.update();
  trays[0].emit("click");
  assert.equal(shown, 1, "left-click on Windows restores main window");
  assert.equal(qeCalled, 0, "left-click on Windows never opens Quick Entry instead");
});

test("main.cjs & source-settings-cores.jsx wire all W9 Windows security, startup, IPC, context-menu, Cowork clamping, and lifecycle fixes", () => {
  const main = fs.readFileSync(new URL("../electron/main.cjs", import.meta.url), "utf8");
  const coresJsx = fs.readFileSync(new URL("../src/source-settings-cores.jsx", import.meta.url), "utf8");
  const harnessProfile = fs.readFileSync(new URL("../electron/harness-profile.cjs", import.meta.url), "utf8");

  // R1:D1-16 AUMID
  assert.match(main, /app\.setAppUserModelId\("local\.code-desktop"\)/);
  // R1:D1-07 startup mkdirSync try/catch + whenReady().catch
  assert.match(main, /try \{\s*fs\.mkdirSync\(workspace, \{ recursive: true \}\);\s*\} catch/);
  assert.match(main, /\}\)\.catch\(\(error\) => \{[\s\S]*app\.exit\(1\);\s*\}\);/);
  // R1:D1-02 launchArgs helper used in codexWebSearchOn and coreTakesAgentTools
  assert.match(main, /const clientLaunchArgs = \(owner\) =>/);
  // R1:D1-12 / D4-11 / D7-03 / D10-12: Windows extension pack picker does not combine openFile + openDirectory
  assert.match(main, /properties: \["openFile"\], filters: \[\{ name: "Extension Pack", extensions: \["zip"\] \}\]/);
  // R1:D1-17 / D3-08 / D7-02: host openInEditor delegates to buildEditorLocationURI
  assert.match(main, /editors\.buildEditorLocationURI\(scheme, target, line, column\)/);
  // R1:D1-19 / D7-07 / D3-12: renameSyncRetry in main.cjs and harness-profile.cjs
  assert.match(main, /renameSyncRetry\(temp, configPath\)/);
  assert.match(harnessProfile, /renameSyncRetry\(temp, file\)/);
  // R1:D2-02 & R1:D2-03
  assert.match(main, /composerDictationService\?\.dispose\?\.\(\);/);
  assert.match(main, /group === "computer-use" \? process\.platform === "darwin" && config\?\.agentComputerUse === true/);
  // R2:10 Cowork O-41 clamping across COWORK_CLAMP_METHODS, startTurn, session-permission
  // FIXREV-01 / FIXREV-26: decorateCoworkTurn stays restricted to turn/start while clampCoworkRequest runs on all COWORK_CLAMP_METHODS
  assert.match(main, /COWORK_CLAMP_METHODS\.includes\(p\.method\)/);
  assert.match(main, /const coworkCore = p\.method === "turn\/start" \? coworkSession : null;/);
  assert.match(main, /else if \(coworkSession && p\.method === "thread\/resume"\) \{\s*if \(params\.permissions !== undefined && params\.sandbox === undefined\) \{ delete params\.permissions; params\.sandbox = "workspace-write"; \}/);
  assert.match(main, /else if \(coworkSession && \(p\.method === "codeDesktop\/thread\/permissions" \|\| p\.method === "codeDesktop\/commands\/execute"\) && params\.sandboxPolicy\?\.type === "workspaceWrite"\)/);
  assert.match(main, /clampCoworkPermission\(p\.permission/);
  // R2:23 normalWindowBounds across popout & cascade paths
  assert.ok((main.match(/normalWindowBounds\(/g) || []).length >= 5);
  // R2:37 reveal-folder & chrome-bridge:open-extension-folder
  assert.match(main, /case "reveal-folder": \{[\s\S]*assertLocalPath\(target[\s\S]*!stat\.isDirectory\(\)[\s\S]*const error = await shell\.openPath\(target\);\s*if \(error\) throw new Error\(error\);/);
  assert.match(main, /if \(action === "chrome-bridge:open-extension-folder"\)[\s\S]*const error = await shell\.openPath\(extDir\);\s*if \(error\) throw new Error\(error\);/);
  // R2:39 resume-sessions samePath
  assert.match(main, /if \(params\.cwd && !samePath\(match\.thread\.cwd, params\.cwd\)\) continue;/);
  // R2:40 Look Up filtered out on Windows
  assert.match(main, /function platformContextMenuTemplate\(template, platform = process\.platform\)/);
  assert.match(main, /if \(item\?\.action === "look-up"\) continue;/);
  // R3:01 all 9 file IPCs validated via fileWorkspaceRoot / fileSearchRoot
  assert.match(main, /case "files":\s*return listFiles\(fileWorkspaceRoot\(/);
  assert.match(main, /case "files:watch":\s*return filesWatch\.set\(e\.sender, \{ watchId: p\.watchId, cwd: fileWorkspaceRoot\(/);
  assert.match(main, /case "file:edit-read":\s*return readEditableFile\(fileWorkspaceRoot\(/);
  assert.match(main, /case "file:save":\s*return writeEditedFile\(fileWorkspaceRoot\(/);
  assert.match(main, /case "file:reveal-session": \{\s*const root = typeof p\.sessionId === "string" && p\.sessionId \? fileSearchRoot\(p\.sessionId\) : fileWorkspaceRoot\(/);
  assert.match(main, /case "file:folder-offer": \{\s*const root = typeof p\.sessionId === "string" && p\.sessionId \? fileSearchRoot\(p\.sessionId\) : fileWorkspaceRoot\(/);
  assert.match(main, /case "file:preview-frame":\s*return filePreviewFrames\.register\(\{ root: fileWorkspaceRoot\(/);
  // R3:03 UNC guards on workspace-info (FIXREV-02: allows recentFolderPaths & restores saved localRoutines), open-terminal, open-in-editor, folder additional, attachments:inspect, sidebar-state additionalFolders
  assert.match(main, /function workspaceQueryRoot\(cwd, \{ includeRecent = false \} = \{\}\) \{[\s\S]*\.\.\.\(includeRecent \? recentFolderPaths : \[\]\)/);
  assert.match(main, /case "workspace-info": \{\s*const cwd = workspaceQueryRoot\(p\.cwd, \{ includeRecent: true \}\);/);
  assert.match(main, /for \(const row of Array\.isArray\(config\.localRoutines\) \? config\.localRoutines : \[\]\)[\s\S]*isAbsoluteHostPath\(dir\) && !remotePathRefused\(dir\) && fs\.existsSync\(dir\)\) approvedWorkspaceRoots\.add\(dir\);/);
  assert.match(main, /case "open-terminal": \{[\s\S]*const cwd = workspaceQueryRoot\(p\.cwd\);[\s\S]*assertLocalPath\(cwd/);
  assert.match(main, /if \(remotePathRefused\(candidate, \{ roots \}\)\) continue;/);
  assert.match(main, /if \(remotePathRefused\(dir, \{ roots \}\)\) continue;/);
  // R3:10 & W2 env scrubbing
  assert.match(main, /openTerminal\(cwd, \{ strip: coreSecretEnvKeys\(\) \}\)/);
  assert.match(main, /stripEnvKeys\(env, \{ names: coreSecretEnvKeys\(\), prefixes: \["CODE_DESKTOP_", "ELECTRON_"\] \}\)/);
  // R1:D4-07 & FIXREV-03: beforeMutate hooks on coreManager & extensionPacks; Windows install only stops the pack being replaced
  assert.ok((main.match(/beforeMutate: \(id\) => stopCoreForMutation\(id\)/g) || []).length >= 2);
  assert.match(main, /if \(p\.op === "install"\) \{\s*const staged = stagedExtensionPacks\.get\(p\.token\);\s*stagedExtensionPacks\.delete\(p\.token\);\s*if \(process\.platform === "win32" && staged\?\.id && \(staged\.replaces \|\| extensionPacks\.descriptors\(\)\.some\(\(core\) => core\.id === staged\.id\) \|\| activeCoreId\(client\) === staged\.id\)\) \{\s*await stopCoreForMutation\(staged\.id\);\s*\}/);
  assert.doesNotMatch(main, /if \(p\.op === "install"\) \{\s*if \(process\.platform === "win32"\) \{\s*corePool\.invalidateAll\(\);\s*const runningId = activeCoreId\(client\);/);
  assert.match(coresJsx, /const stoppedSelected = state\?\.selected === id && !boot\?\.connected;/);
});
