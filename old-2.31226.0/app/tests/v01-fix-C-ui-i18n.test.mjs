// v0.1 fix group C (UI and zh-CN copy):
//   F6  "agent core" is 智能体内核 in the Import Core description.
//   F27 Settings › Cowork reads the trusted folders `cowork-folders` answers with ({ folders }).
//   F28 / F30 / F31 / F32 / F33 / F34 / F39 strings the UI shows have zh-CN entries; F30 the Chat artifact card status lines use the card term (工件), the library keeps 作品;
//       F33 the rail's compact button is the conversation compact (压缩对话), not the density word (紧凑).
//   F29 Expand / Collapse of an MCP App card no longer restarts the iframe bridge's handshake.
import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { createServer } from "vite";
import react from "@vitejs/plugin-react";
import zh from "../electron/i18n/zh-CN/index.mjs";
import { getLocale, setLocale, t, tn } from "../electron/i18n/index.mjs";
import { createCoworkFolderService } from "../electron/cowork-runtime/folder-policy.mjs";

const app = path.resolve(import.meta.dirname, "..");
const read = (file) => readFileSync(path.join(app, file), "utf8");
const inZh = (fn) => { const previous = getLocale(); setLocale("zh-CN"); try { return fn(); } finally { setLocale(previous); } };

let server, trustedFoldersOf;
before(async () => {
  server = await createServer({ configFile: false, root: app, plugins: [react()],
    server: { middlewareMode: true, hmr: false, watch: null }, appType: "custom", logLevel: "error" });
  ({ trustedFoldersOf } = await server.ssrLoadModule("/src/source-cowork-settings.jsx"));
});
after(async () => { await server?.close(); });

test("F6: the Import Core description calls an agent core 智能体内核", () => {
  const key = "Add another agent core to the sidebar. Each core lists its own chats, and dragging a chat onto a core continues it there with its history.";
  assert.match(read("src/source-import-core.jsx"), /Add another agent core to the sidebar\./);
  assert.match(zh[key], /^把其他智能体内核加到侧边栏。/);
  assert.doesNotMatch(zh[key], /Agent/);
});

test("F27: the trusted folder list of every cowork-folders reply reaches the page", async () => {
  let folders = ["/work/a", "/work/b"];
  const store = { list: async () => [...folders], remove: async (dir) => (folders = folders.filter((entry) => entry !== dir)) };
  const service = createCoworkFolderService({ userData: "/fixture/userData", trusted: store });
  assert.deepEqual(trustedFoldersOf(await service.run({ op: "trusted-list" })), ["/work/a", "/work/b"]);
  assert.deepEqual(trustedFoldersOf(await service.run({ op: "trusted-remove", path: "/work/a" })), ["/work/b"]);
  // trusted-add's answers (folder-policy.mjs trustedAdd): { status, folder, folders } when added, no list when called off.
  assert.deepEqual(trustedFoldersOf({ status: "added", folder: "/work/c", folders: ["/work/b", "/work/c"] }), ["/work/b", "/work/c"]);
  assert.equal(trustedFoldersOf({ status: "cancelled" }), null);
  assert.equal(trustedFoldersOf(null), null);
  assert.deepEqual(trustedFoldersOf({ trustedFolders: ["/old"] }), ["/old"], "the older field still reads");

  const page = read("src/source-cowork-settings.jsx");
  assert.doesNotMatch(page, /Array\.isArray\((?:result|res)\?\.trustedFolders\)\) setTrusted/);
  assert.equal(page.match(/trustedFoldersOf\((?:result|res)\)/g)?.length, 3, "list, add and remove all read it");
  inZh(() => {
    assert.equal(t("Trusted folders"), "受信任的文件夹");
    assert.notEqual(t("Folders Cowork tasks can access without asking each time."), "Folders Cowork tasks can access without asking each time.");
  });
});

// Each [file, key] is a t() call the UI makes; every one must come back in Chinese.
const SHOWN = [
  ["src/source-diff.jsx", "Loading diff…"], ["src/source-diff.jsx", "Patch unavailable."], ["src/source-diff.jsx", "Couldn’t load file diff."], // F28
  ["src/source-mcp-app.jsx", "Rendering…"], ["src/source-mcp-app.jsx", "Loading interactive view…"], ["src/source-mcp-app.jsx", "Interactive view"], // F30
  ["src/source-chat-artifacts.jsx", "Writing artifact…"], // F30
  ["src/source-preview-tabs.jsx", "Close other tabs"], ["src/source-preview-tabs.jsx", "Tab actions"], // F31
  ["src/source-r3b-settings-low-disk.jsx", "Low disk space ({space} free). Free up space to keep sessions running smoothly."], // F32
  ["src/source-session-rail.jsx", "Added folders"], ["src/source-session-rail.jsx", "Close session panel"], // F33
  ["src/source-session-rail.jsx", "Context usage: {pct}%"], ["src/source-session-rail.jsx", "{count} folder"], ["src/source-session-rail.jsx", "{count} folders"],
  ["src/context-breakdown-model.mjs", "System prompt"], // F33 (t(cat.name))
  ["src/source-settings.jsx", "Interactive visuals"], // F34
  ["src/source-settings.jsx", "Let DeepSeek render interactive diagrams, charts and HTML widgets inline using show_widget."],
  ["src/source-settings-computer-use.jsx", "Automatically reject requests for these apps."], // F34
  ["src/source-sidebar.jsx", "Hide other cores"], // F39
];

test("F28 F30 F31 F32 F33 F34 F39: the strings these surfaces show have zh-CN entries", () => {
  for (const [file, key] of SHOWN) {
    assert.ok(read(file).includes(JSON.stringify(key).slice(1, -1)), `${file} still shows ${key}`);
    assert.ok(Object.hasOwn(zh, key), `zh-CN has ${key}`);
    assert.match(zh[key], /[一-鿿]/, `${key} reads in Chinese`);
  }
  inZh(() => {
    assert.equal(t("Low disk space ({space} free). Free up space to keep sessions running smoothly.", { space: "3.2 GB" }), "磁盘空间不足（剩余 3.2 GB）。请释放一些空间，让会话保持顺畅运行。");
    assert.equal(tn(2, "{count} folder", "{count} folders", { count: 2 }), "2 个文件夹");
    assert.equal(t("Context usage: {pct}%", { pct: 42 }), "上下文用量：42%");
    assert.equal(t("Hide other cores"), t("Hide other cores’ chats"), "the same toggle as v0.2's label");
  });
});

test("F33: the rail's compact button compacts the conversation (the /compact label), not the density choice", () => {
  const rail = read("src/source-session-rail.jsx");
  assert.match(rail, /onClick=\{onCompact\}>\{t\('Compact conversation'\)\}<\/button>/);
  assert.doesNotMatch(rail, /t\('Compact'\)/);
  assert.match(read("src/session-command-model.mjs"), /\{id:'compact',label:t\('Compact conversation'\)/);
  inZh(() => {
    assert.equal(t("Compact conversation"), "压缩对话");
    assert.equal(t("Compact"), "紧凑", "the Appearance › Density choice keeps its word");
  });
});

test("F30: the Chat artifact card's status lines are translated with the card's own term (工件); the library keeps 作品", () => {
  // Project convention (w11-sweep-curchat in zh-CN/app.mjs and sidebar.mjs): the artifact library page and its sidebar
  // row say 作品; the Chat artifact card says 工件. The card's status lines must follow the card.
  for (const key of ["Artifact", "Created artifact", "Updated artifact", "Writing artifact…"]) {
    assert.match(zh[key], /工件/, key);
  }
  assert.equal(zh["Artifacts"], "作品");
  const card = read("src/source-chat-artifacts.jsx");
  for (const key of ["Writing artifact…", "Updated artifact", "Created artifact", "Artifact"]) assert.ok(card.includes(`t('${key}')`), key);
});

test("F29: Expand / Collapse keeps the MCP App bridge initialized and tells the widget its display mode", () => {
  const source = read("src/source-mcp-app.jsx");
  const bridge = source.match(/\/\/ JSON-RPC 2\.0 message bridge with the sandbox proxy iframe\.\s*useEffect\(\(\) => \{([\s\S]*?)\n  \}, \[([^\]]*)\]\);/);
  assert.ok(bridge, "the bridge effect");
  const [, body, deps] = bridge;
  assert.match(body, /readyRef\.current = false;\s*initializedRef\.current = false;/, "a new resource still starts a new handshake");
  assert.deepEqual(deps.split(",").map((dep) => dep.trim()), ["resource", "sessionId", "serverKey", "postToFrame", "pushToolState", "onPrefillComposer"]);
  assert.doesNotMatch(body, /\bexpanded \?/, "the initialize reply reads the current mode from a ref");
  assert.match(body, /displayMode: expandedRef\.current \? 'fullscreen' : 'inline'/);
  assert.match(source, /const expandedRef = useRef\(expanded\);\s*expandedRef\.current = expanded;/);
  assert.match(source, /useEffect\(\(\) => \{\s*if \(!initializedRef\.current\) return;\s*postToFrame\(\{ jsonrpc: '2\.0', method: 'ui\/notifications\/host-context-changed', params: \{ displayMode: expanded \? 'fullscreen' : 'inline' \} \}\);\s*\}, \[expanded, postToFrame\]\);/);
  // The toggle itself only flips the state (the iframe stays mounted).
  assert.match(source, /onClick=\{\(\) => setExpanded\(v => !v\)\}/);
});
