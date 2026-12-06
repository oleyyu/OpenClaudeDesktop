// Multi-core sidebar (src/core-groups-model.mjs): the cores Import Core put in the sidebar, the catalogs cores reported,
// OpenCode's provider › model choice for a move, the Code list's core sections and Import Core's rows; and the wiring of
// Group by › Core, Import Core and the section drop into the host (source checks: those modules load the official nav).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { addSidebarCore, coreCatalog, coreSessionBuckets, filterOtherCoreSessions, hideSidebarCore, importCoreRows, moveModelMenu, readHiddenCores, readHideOtherCores, readSidebarCores,
  rememberCoreCatalog, removeSidebarCore, sidebarCoreList, unhideSidebarCore, writeHideOtherCores, CORE_CATALOGS_KEY, HIDDEN_CORES_KEY, HIDE_OTHER_CORES_KEY } from "../src/core-groups-model.mjs";

const read = (rel) => fs.readFileSync(new URL(`../${rel}`, import.meta.url), "utf8");
const memoryStorage = () => { const map = new Map(); return { getItem: (k) => (map.has(k) ? map.get(k) : null), setItem: (k, v) => map.set(k, String(v)), removeItem: (k) => map.delete(k), map }; };

test("the sidebar's added cores: kept once, in order, valid ids only; removing leaves the rest", () => {
  const storage = memoryStorage();
  assert.deepEqual(readSidebarCores(storage), []);
  addSidebarCore(storage, "opencode"); addSidebarCore(storage, "gemini"); addSidebarCore(storage, "opencode"); addSidebarCore(storage, "../bad");
  assert.deepEqual(readSidebarCores(storage), ["opencode", "gemini"]);
  assert.deepEqual(removeSidebarCore(storage, "opencode"), ["gemini"]);
  storage.setItem("openclaude.sidebarCores", "{not json");
  assert.deepEqual(readSidebarCores(storage), []);
});

const opencode = [
  { model: "opencode/big-pickle", displayName: "Big Pickle (OpenCode Zen)", description: "OpenCode Zen", provider: "opencode", isDefault: true, supportedReasoningEfforts: [{ reasoningEffort: "low" }] },
  { model: "claude-agent/sonnet", displayName: "Sonnet", provider: "claude-agent" },
  { model: "claude-agent/opus", displayName: "Opus", provider: "claude-agent", section: "overflow" },
  { model: "openai/gpt-5", displayName: "GPT-5", provider: "openai", description: "OpenAI" },
  { model: "openai/hidden", displayName: "Hidden", provider: "openai", hidden: true },
];

test("a core's catalog is remembered compactly per core and read back; junk is ignored", () => {
  const storage = memoryStorage();
  assert.equal(rememberCoreCatalog(storage, "opencode", opencode, { now: 1 }), true);
  assert.equal(rememberCoreCatalog(storage, "bad id", opencode), false);
  assert.equal(rememberCoreCatalog(storage, "deepseek", []), false);
  const back = coreCatalog(storage, "opencode");
  assert.equal(back.length, 5);
  assert.deepEqual(Object.keys(back[0]).sort(), ["description", "displayName", "isDefault", "model", "provider"]);
  assert.ok(!("supportedReasoningEfforts" in back[0]), "only the fields the menus read");
  assert.deepEqual(coreCatalog(storage, "gemini"), []);
  assert.ok(JSON.parse(storage.getItem(CORE_CATALOGS_KEY)).opencode.at === 1);
});

test("a move to OpenCode offers provider › model; a single-provider core offers none", () => {
  const menu = moveModelMenu(opencode);
  assert.deepEqual(menu.map((group) => [group.id, group.name, group.models.map((entry) => entry.model)]), [
    ["opencode", "OpenCode Zen", ["opencode/big-pickle"]],
    ["claude-agent", "Claude", ["claude-agent/sonnet", "claude-agent/opus"]],
    ["openai", "OpenAI", ["openai/gpt-5"]],
  ]);
  assert.equal(menu[0].models[0].name, "Big Pickle", "the bridge's (Provider) suffix dropped inside its provider");
  assert.equal(menu[0].models[0].isDefault, true);
  assert.equal(moveModelMenu([{ model: "deepseek-chat" }, { model: "deepseek-reasoner" }]), null);
  assert.equal(moveModelMenu([]), null);
});

test("the Code list's cores: running first, then the cores its sessions belong to, then added ones that are set up", () => {
  const sessions = [{ id: "a" }, { id: "b", core: "gemini" }, { id: "c", core: "kimi" }];
  const cores = sidebarCoreList({ running: "codex", sessions, coreOf: (session) => session.core ?? null, added: ["opencode", "gemini", "qwen"],
    installed: new Set(["codex", "gemini", "kimi", "opencode"]), nameOf: (id) => id.toUpperCase() });
  assert.deepEqual(cores, [
    { id: "codex", name: "CODEX", running: true }, { id: "gemini", name: "GEMINI", running: false },
    { id: "kimi", name: "KIMI", running: false }, { id: "opencode", name: "OPENCODE", running: false },
  ]);
  // Unknown installs (cores list not read yet): every added core is listed.
  assert.deepEqual(sidebarCoreList({ running: "codex", added: ["qwen"] }).map((core) => core.id), ["codex", "qwen"]);
  // After a move to DeepSeek: Import Core kept the core that ran when DeepSeek was added, so Codex keeps its section.
  assert.deepEqual(sidebarCoreList({ running: "deepseek", added: ["codex", "deepseek"], installed: new Set(["codex", "deepseek"]) }).map((core) => core.id), ["deepseek", "codex"]);
});

test("core sections: one per core in order, empty ones kept, rows by their session's core, strays after", () => {
  const row = (id) => ({ ref: { kind: "code", id }, source: { kind: "code", data: { id } } });
  const cores = [{ id: "codex", name: "Codex", running: true }, { id: "opencode", name: "OpenCode", running: false }, { id: "gemini", name: "Gemini", running: false }];
  const coreOf = (id) => ({ a: "codex", b: "gemini", c: null, d: "kimi" })[id];
  const buckets = coreSessionBuckets([row("a"), row("b"), row("c"), row("d")], cores, coreOf);
  assert.deepEqual(buckets.map((bucket) => [bucket.core, bucket.label, bucket.running, bucket.rows.map((entry) => entry.ref.id)]), [
    ["codex", "Codex", true, ["a", "c"]], ["opencode", "OpenCode", false, []], ["gemini", "Gemini", false, ["b"]], ["kimi", "kimi", false, ["d"]],
  ]);
});

test("Import Core's rows: in the sidebar, ready to add, to install (release or bundled pack); cores that can't be set up left out", () => {
  const listing = { cores: [
    { id: "deepseek", name: "DeepSeek Harness", kind: "builtin", installed: true },
    { id: "opencode", name: "OpenCode", installed: false, release: { version: "2.2.5", size: 4e7, url: "https://github.com/x" } },
    { id: "gemini", name: "Gemini", installed: true },
    { id: "kimi", name: "Kimi", installed: true },
    { id: "qwen", name: "Qwen", installed: false },
    { id: "mimo", name: "MiMo", installed: false, download: { phase: "download", received: 1, total: 2 } },
  ] };
  const rows = importCoreRows(listing, [{ id: "codex", name: "Codex", path: "/packs/codex" }, { id: "gemini", name: "dup", path: "/x" }], { running: "deepseek", inSidebar: ["kimi", "deepseek"] });
  assert.deepEqual(rows.map((row) => `${row.id}:${row.state}:${row.section}`), [
    "deepseek:running:sidebar", "kimi:added:sidebar", "gemini:ready:ready", "opencode:download:install", "mimo:downloading:install", "codex:pack:install",
  ]);
});

test("hide other cores preference: persisted in localStorage and filters foreign sessions without dropping them", () => {
  const storage = memoryStorage();
  assert.equal(readHideOtherCores(storage), false);
  assert.equal(writeHideOtherCores(storage, true), true);
  assert.equal(storage.getItem(HIDE_OTHER_CORES_KEY), "1");
  assert.equal(readHideOtherCores(storage), true);
  assert.equal(writeHideOtherCores(storage, false), false);
  assert.equal(storage.getItem(HIDE_OTHER_CORES_KEY), null);
  assert.equal(readHideOtherCores(storage), false);

  const sessions = [{ id: "a" }, { id: "b", foreignCore: "gemini" }, { id: "c" }, { id: "d", foreignCore: "opencode" }];
  const isForeign = (session) => !!session.foreignCore;
  assert.equal(filterOtherCoreSessions(sessions, { hide: false, isForeign }), sessions);
  assert.deepEqual(filterOtherCoreSessions(sessions, { hide: true, isForeign }).map((session) => session.id), ["a", "c"]);
});

test("host wiring: Import Core row, Group by › Core answers, section drops and the model menu", () => {
  const row = read("src/frame-sidebar-nav-import-row.jsx"), body = read("src/frame-sidebar-nav-body.jsx"), groups = read("src/frame-sidebar-nav-groups.jsx");
  const host = read("src/frame-sidebar-nav-host.jsx"), drop = read("src/source-sidebar-core-drop.jsx"), main = read("src/main.jsx");
  assert.match(row, /row\("import-core", t\("Import Core"\), CORE_GLYPH, onOpenCore\)/);
  assert.match(body, /<NavImportRow onOpen=\{value\?\.openImport\} onOpenCore=\{value\?\.openImportCore\} \/>/);
  assert.match(groups, /if \(coreGroupsOn\(state\)\) return CORE_GROUP_BY;/);
  assert.match(groups, /sectionExtras=\{\{ "data-core-section": bucket\.core/);
  assert.match(groups, /export function CodeHeaderFilterControl\(\)/);
  assert.match(groups, /data-other-cores-toggle=""/);
  assert.match(host, /navGroups\?\.offerCoreGroups\?\.\(value\.coreGroups\?\.offered === true\)/);
  assert.match(host, /CodeHeaderFilterControl: \["host", groupAnswer\("CodeHeaderFilterControl"\)\]/);
  assert.match(drop, /const SECTION = "\[data-core-section\]";/);
  assert.match(main, /openImportCore: mode === "code" \? \(\) => \{ closePeek\(\); setMenu\(null\); setActionDialog\(\{ kind: "import-core" \}\); \} : undefined,/);
  assert.match(main, /otherCoresToggle = \{ offered: mode === "code" && \(allNavCores\.length > 1 \|\| hideOtherCores\)/);
  assert.match(main, /onDrop=\{\(id, core, point\) => void moveSessionToCore\(id, core, \{ point \}\)\}/);
  assert.match(main, /case "move-model":/);
  assert.match(main, /\["session", "session-title", "titlebar", "move-model"\]\.includes\(menu\?\.kind\) \? <SourceSidebarMenu/, "the drop's model chooser renders");
  assert.match(main, /function addCoreToSidebar\(id\) \{\n[^\n]*\n    if \(sessionsCoreRef\.current && sessionsCoreRef\.current !== id\) addSidebarCore\(/);
});

test("per-core hide: persisted in localStorage, filters that core's sessions and sidebar section while keeping running core", () => {
  const storage = memoryStorage();
  assert.deepEqual(readHiddenCores(storage), []);
  hideSidebarCore(storage, "gemini");
  hideSidebarCore(storage, "opencode");
  hideSidebarCore(storage, "../bad");
  assert.deepEqual(readHiddenCores(storage), ["gemini", "opencode"]);
  assert.equal(storage.getItem(HIDDEN_CORES_KEY), JSON.stringify(["gemini", "opencode"]));

  const sessions = [{ id: "a" }, { id: "b", foreignCore: "gemini" }, { id: "c", foreignCore: "kimi" }, { id: "d", foreignCore: "opencode" }];
  const visible = filterOtherCoreSessions(sessions, {
    hide: false,
    hiddenCores: readHiddenCores(storage),
    foreignCoreOf: (session) => session.foreignCore ?? null,
  });
  assert.deepEqual(visible.map((session) => session.id), ["a", "c"]);

  const listed = sidebarCoreList({
    running: "gemini",
    sessions,
    coreOf: (session) => session.foreignCore ?? null,
    added: ["opencode", "kimi"],
    hidden: readHiddenCores(storage),
  });
  assert.deepEqual(listed.map((core) => core.id), ["gemini", "kimi"]);

  assert.deepEqual(unhideSidebarCore(storage, "gemini"), ["opencode"]);
});

test("Import Core sidebar actions: non-running rows offer Switch and More menu (Hide / Delete) and wire to main", () => {
  const dialog = read("src/source-import-core.jsx");
  const main = read("src/main.jsx");
  const electronMain = read("electron/main.cjs");
  assert.match(dialog, /data-import-core-switch=\{row\.id\}/);
  assert.match(dialog, /data-import-core-more=\{row\.id\}/);
  assert.match(dialog, /data-import-core-hide=\{row\.id\}/);
  assert.match(dialog, /data-import-core-delete=\{row\.id\}/);
  assert.match(dialog, /<SourceConfirmationDialog/);
  assert.match(main, /onSwitch=\{\(id\) => \{ setActionDialog\(null\); void startInCore\(id\); \}\}/);
  assert.match(main, /onHide=\{hideCoreFromSidebar\}/);
  assert.match(main, /onDelete=\{deleteCoreFromSidebar\}/);
  assert.match(electronMain, /if \(p\.op === "forget-sessions"\)/);
});
