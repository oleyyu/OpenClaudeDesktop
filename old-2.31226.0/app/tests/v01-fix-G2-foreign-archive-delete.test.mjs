// v0.1 fix group G2: another core's ("foreign") sessions are never archived or deleted through the running core.
// The running core answers {} for an id it does not know (the bridges' thread/archive / thread/delete), and main.cjs then
// dropped the id from the app's lists (delete) or moved it to archivedThreadIds (archive): the session vanished from the
// app while it stayed live in its own core. Round 1 (F26) fixed the long-press bulk bar only; this covers the rest:
//   - the ⌘-click multi-row menu (Archive / Unarchive / Delete {count}, their a / d keys),
//   - the sidebar's whitespace menu (Archive / Delete selected) and the Older bucket (Archive / Delete all),
//   - the single-row menu's letter keys, which still ran Rename / Archive / Fork / Delete / Export / Copy link on a foreign
//     row although its menu hides those items,
//   - and a main-process guard in requestRpc that refuses thread/archive and thread/delete for another core's session with
//     a translated error (zh-CN), whatever renderer path sent it (the Sessions page, a race with a core switch …).
import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";
import react from "@vitejs/plugin-react";
import { multiHotkeys, ownSessions } from "../src/sidebar-bulk-model.mjs";
import { foreignCoreOf, FOREIGN_LOCAL_ACTIONS } from "../src/foreign-sessions-model.mjs";
import { sessionCore, coreName } from "../electron/core-registry.mjs";
import { setLocale, t } from "../electron/i18n/index.mjs";
import zhCN from "../electron/i18n/zh-CN/index.mjs";

const app = path.resolve(import.meta.dirname, "..");
const read = (file) => readFileSync(path.join(app, file), "utf8");
const ids = (list) => list.map((session) => session.id);

// SSR of the real source-sidebar.jsx. Two test-only rewrites of that one module expose what a click and a key would run:
// every SourceMenu.Item's props are recorded (so a test can call an item's onClick), and the row menu's hotkeys ref is
// published (the keydown listener that reads it only runs in a browser).
let server, SourceSidebar, SourceSidebarSessionMenu;
const recorder = {
  name: "g2-menu-recorder", enforce: "pre",
  resolveId: (id) => (id === "virtual:g2-menu" ? "\0virtual:g2-menu" : null),
  load(id) {
    if (id !== "\0virtual:g2-menu") return null;
    return `import React from "react"; import * as real from "/src/source-menu.jsx";
export const menuTriggerProps = real.menuTriggerProps;
const Item = (props) => { globalThis.__g2Items?.push(props); return React.createElement(real.SourceMenu.Item, props); };
export const SourceMenu = { ...real.SourceMenu, Item };`;
  },
  transform(code, id) {
    if (!id.endsWith("/src/source-sidebar.jsx")) return null;
    let next = code.replace('import { SourceMenu, menuTriggerProps } from "./source-menu";', 'import { SourceMenu, menuTriggerProps } from "virtual:g2-menu";');
    next = next.replace("const hotkeys = useRef(new Map());", "const hotkeys = globalThis.__g2Hotkeys = useRef(new Map());");
    if (!next.includes("virtual:g2-menu") || !next.includes("globalThis.__g2Hotkeys")) throw new Error("source-sidebar.jsx test hooks not found");
    return next;
  },
};
before(async () => {
  server = await createServer({ configFile: false, root: app, plugins: [recorder, react()],
    server: { middlewareMode: true, hmr: false, watch: null }, appType: "custom", logLevel: "error" });
  ({ SourceSidebar, SourceSidebarSessionMenu } = await server.ssrLoadModule("/src/source-sidebar.jsx"));
});
after(async () => { await server?.close(); });

const ENGINE = "deepseek";
const own = { id: "own", name: "Own" };
const ownArchived = { id: "own-archived", name: "Own archived", archived: true };
const oc = { id: "oc", name: "OpenCode row", foreignCore: "opencode" };
const ocArchived = { id: "oc-archived", name: "OpenCode archived", foreignCore: "opencode", archived: true };
const same = { id: "same", name: "Remembered on the running core", foreignCore: ENGINE };

function renderMenu(props) {
  globalThis.__g2Items = [];
  const html = renderToStaticMarkup(React.createElement(SourceSidebarSessionMenu, { session: own, onAction() {}, onClose() {}, onRename() {}, onDelete() {}, ...props }));
  const items = new Map(globalThis.__g2Items.map((item) => [typeof item.children === "string" ? item.children : String(item.children), item]));
  return { html, items, hotkeys: globalThis.__g2Hotkeys.current };
}
// The multi payload as SourceSidebar builds it (source-sidebar.jsx `multi={menu.multi ? {…}}`).
function renderMulti(selected, engine = ENGINE) {
  const calls = [];
  const menu = renderMenu({ session: selected[0], multi: { count: selected.length, sessions: selected, own: ownSessions(selected, engine), models: [],
    pin: { count: selected.length, sessions: selected }, unpin: null, onBulk: (action, targets) => calls.push([action, ids(targets)]) } });
  return { ...menu, calls };
}

test("ownSessions keeps the running core's rows (and rows remembered on it), never another core's", () => {
  assert.deepEqual(ids(ownSessions([own, oc, same, ocArchived, ownArchived], ENGINE)), ["own", "same", "own-archived"]);
  assert.deepEqual(ownSessions([oc, ocArchived], ENGINE), []);
  // The same rule as the single-row menu (foreignCoreOf) and the long-press bar.
  for (const session of [own, oc, same, ocArchived]) assert.equal(ownSessions([session], ENGINE).length === 1, !foreignCoreOf(session, ENGINE));
  assert.deepEqual(ids(ownSessions([oc], "opencode")), ["oc"], "on OpenCode the OpenCode row is its own");
  assert.deepEqual(ids(ownSessions([own, oc])), ["own"], "with no running core known, a row naming a core is not the app's to remove");
});

test("multiHotkeys: no a / d while no selected row is the running core's; unchanged otherwise", () => {
  assert.deepEqual(multiHotkeys({ pin: { count: 1 } }, { removable: false }), [["p", "pin"], ["u", "mark-unread"]]);
  assert.deepEqual(multiHotkeys({ pin: { count: 1 } }, { removable: true }), [["p", "pin"], ["u", "mark-unread"], ["a", "archive"], ["d", "delete"]]);
  assert.deepEqual(multiHotkeys({}, { allArchived: true }), [["u", "mark-unread"], ["a", "unarchive"], ["d", "delete"]]);
});

test("⌘-click menu over own and foreign rows: Archive / Delete count and act on the own rows; Pin and Mark unread on all", () => {
  const { items, hotkeys, calls } = renderMulti([own, oc]);
  assert.ok(items.has("Archive 1"), [...items.keys()].join(", "));
  assert.ok(items.has("Delete 1"));
  assert.ok(items.has("Pin 2") && items.has("Mark 2 as unread"), "pin / mark unread are the app's own (FOREIGN_LOCAL_ACTIONS)");
  for (const label of ["Pin 2", "Mark 2 as unread", "Archive 1", "Delete 1"]) items.get(label).onClick();
  assert.deepEqual(calls, [["pin", ["own", "oc"]], ["mark-unread", ["own", "oc"]], ["archive", ["own"]], ["delete", ["own"]]]);
  calls.length = 0;
  hotkeys.get("a")(); hotkeys.get("d")();
  assert.deepEqual(calls, [["archive", ["own"]], ["delete", ["own"]]], "the a / d keys act on the same rows");
  for (const action of ["pin", "mark-unread"]) assert.ok(FOREIGN_LOCAL_ACTIONS.has(action));
});

test("⌘-click menu over foreign rows only: no Archive / Unarchive / Delete items or keys", () => {
  for (const selected of [[oc, { ...oc, id: "oc-2" }], [oc, ocArchived], [ocArchived, { ...ocArchived, id: "oc-archived-2" }]]) {
    const { html, items, hotkeys } = renderMulti(selected);
    assert.doesNotMatch(html, /data-label="(Archive|Unarchive|Delete) \d+"/, html);
    assert.ok([...items.keys()].every((label) => !/^(Archive|Unarchive|Delete) /.test(label)));
    assert.equal(hotkeys.has("a"), false);
    assert.equal(hotkeys.has("d"), false);
    assert.equal(typeof hotkeys.get("u"), "function", "Mark as unread stays");
    assert.doesNotMatch(html, /<div role="separator" class="smenu-separator"><\/div><\/div>$/, "no trailing separator");
  }
});

test("⌘-click menu over archived rows: Unarchive {count} restores only the running core's", () => {
  const { items, calls, hotkeys } = renderMulti([ownArchived, ocArchived]);
  assert.ok(items.has("Unarchive 1"), [...items.keys()].join(", "));
  items.get("Unarchive 1").onClick();
  hotkeys.get("a")();
  assert.deepEqual(calls, [["unarchive", ["own-archived"]], ["unarchive", ["own-archived"]]]);
  // A row whose remembered core is the running one is the running core's own.
  const mine = renderMulti([own, same]);
  assert.ok(mine.items.has("Archive 2") && mine.items.has("Delete 2"));
});

test("single-row menu of a foreign row: no Rename / Archive / Fork / Delete / Export / Copy link keys (as its items)", () => {
  const shared = { ...oc, codeDesktop: { shareUrl: "https://example.invalid/s" } };
  const base = { onFork() {}, shareable: true, metadata: {} };
  const foreign = renderMenu({ ...base, session: shared, foreign: true });
  for (const key of ["r", "a", "f", "d", "e", "c"]) assert.equal(foreign.hotkeys.has(key), false, `no "${key}" on a foreign row`);
  for (const key of ["p", "u"]) assert.equal(typeof foreign.hotkeys.get(key), "function", `"${key}" stays (app-kept)`);
  assert.doesNotMatch(foreign.html, /data-label="(Rename|Archive|Fork|Delete|Export|Copy link)"/);

  const mine = renderMenu({ ...base, session: { ...own, codeDesktop: { shareUrl: "https://example.invalid/s" } } });
  for (const key of ["p", "r", "a", "u", "f", "d", "e", "c"]) assert.equal(typeof mine.hotkeys.get(key), "function", `"${key}" on the running core's row`);
  const archived = renderMenu({ ...base, session: ownArchived });
  assert.equal(typeof archived.hotkeys.get("a"), "function", "Unarchive key on an own archived row");
  assert.equal(renderMenu({ ...base, session: ocArchived, foreign: true }).hotkeys.has("a"), false, "no Unarchive key on a foreign one");
});

test("Older bucket: Archive all / Delete all count only the running core's rows", () => {
  const old = Math.floor(Date.now() / 1000) - 60 * 86400;
  const thread = (fields) => ({ cwd: "/fixture/work", createdAt: old, updatedAt: old, ...fields });
  const render = (sessions, runningCore = ENGINE) => renderToStaticMarkup(React.createElement(SourceSidebar, { sessions, knownFolders: ["/fixture/work"],
    sidebarPreferences: { groupBy: "date" }, onSessionAction() {}, runningCore }));
  const button = /aria-label="Bulk actions for older sessions"/;
  const both = render([thread(own), thread(oc)]);
  assert.match(both, /data-source-session-id="oc"/, "the foreign row is listed in the bucket");
  assert.match(both, button);
  assert.doesNotMatch(render([thread(oc), thread(ocArchived)]), button, "nothing of the running core's to archive or delete");
  assert.match(render([thread(oc)], "opencode"), button, "on its own core the row is archivable again");
});

test("source wiring: the ⌘-click payload, the whitespace menu and the Older bucket filter with ownSessions(…, runningCore)", () => {
  const source = read("src/source-sidebar.jsx");
  assert.match(source, /multi=\{menu\.multi \? \{ count: selectedSessions\.length, sessions: selectedSessions, own: ownSessions\(selectedSessions, runningCore\),/);
  const whitespace = source.match(/menu\.kind === "whitespace" && \(\(\) => \{[\s\S]*?return <>/)?.[0];
  assert.ok(whitespace, "the whitespace menu");
  assert.match(whitespace, /const own = ownSessions\(selectedSessions, runningCore\);/);
  assert.match(whitespace, /const archivable = bulkTargets\(own,/);
  assert.match(whitespace, /const deletable = bulkTargets\(own,/);
  assert.match(source, /const olderTargets = \(group, action\) => bulkTargets\(ownSessions\(group\.sessions, runningCore\),/);
});

// main.cjs requestRpc: the guard's own code, run against the config shapes it reads.
function mainGuard() {
  const source = read("electron/main.cjs");
  const start = source.indexOf("        // Multi-core sidebar: a session another core recorded (its threadMetadata names that core, sessionCore) is archived");
  assert.ok(start > 0, "the guard in requestRpc");
  const block = source.slice(start, source.indexOf("\n        }\n", start) + "\n        }\n".length);
  // It runs after the delete's unknown-id check and before anything is stopped, sent to the core or dropped from config.
  const unknown = source.lastIndexOf('if (p.method === "thread/delete") {\n          if (typeof params.threadId !== "string" || ![...config.threadIds, ...config.archivedThreadIds].includes(params.threadId)) throw new Error("Unknown session.");', start);
  assert.ok(unknown > 0 && start - unknown < 400, "right after the unknown-id check");
  const stop = source.indexOf("await sessionOperations.stopForRemoval(params.threadId, {", start);
  const request = source.indexOf("result = await requestDedupUsage(requester, p.method, params", start);
  const drop = source.indexOf('if (p.method === "thread/archive") {\n          agentTools.cancelSession(params.threadId, "The session was archived.");', start);
  assert.ok(stop > start && stop - start < 2000 && request > stop && drop > request, "before stopForRemoval, the core request and the config changes");
  // eslint-disable-next-line no-new-func
  return new Function("p", "params", "config", "client", "sessionCore", "activeCoreId", "i18n", "coreNameOf", block);
}

test("main.cjs refuses thread/archive and thread/delete of another core's session, with a translated error", () => {
  const guard = mainGuard();
  const config = { threadIds: ["ds", "oc", "plain"], archivedThreadIds: ["oc-arch"], threadMetadata: {
    ds: { cliVersion: "dsh 0.2.1" }, oc: { cliVersion: "opencode 1.0.0" }, "oc-arch": { cliVersion: "opencode 1.0.0" }, plain: {},
  } };
  assert.equal(sessionCore(config.threadMetadata.oc), "opencode", "fixture: an OpenCode session");
  assert.equal(sessionCore(config.threadMetadata.ds), "deepseek", "fixture: a DeepSeek session");
  const i18n = { t };
  const run = (method, threadId, running = "deepseek") => guard({ method }, { threadId }, config, {}, sessionCore, () => running, i18n, coreName);
  setLocale("en-US");
  for (const method of ["thread/archive", "thread/delete"]) {
    assert.throws(() => run(method, "oc"), { message: "This session belongs to OpenCode. Open it in OpenCode to archive or delete it." });
    assert.throws(() => run(method, "oc-arch"), /belongs to OpenCode/, "an archived one too");
    // The running core's own sessions, unattributed ones and sessions whose core is the running one go on unchanged.
    assert.doesNotThrow(() => run(method, "ds"));
    assert.doesNotThrow(() => run(method, "plain"));
    assert.doesNotThrow(() => run(method, "oc", "opencode"));
    assert.doesNotThrow(() => run(method, "unknown-id"));
  }
  // Other methods are not this guard's.
  assert.doesNotThrow(() => run("thread/unarchive", "oc"));
  assert.doesNotThrow(() => run("thread/read", "oc"));
  setLocale("zh-CN");
  try {
    assert.throws(() => run("thread/delete", "oc"), { message: "这个会话属于 OpenCode。请在 OpenCode 中打开它，再归档或删除。" });
  } finally { setLocale("en-US"); }
});

test("the refusal reaches the user: the sidebar's row action toasts the error message itself", () => {
  const key = "This session belongs to {core}. Open it in {core} to archive or delete it.";
  assert.ok(Object.hasOwn(zhCN, key), "zh-CN entry");
  assert.match(read("electron/main.cjs"), new RegExp(`throw new Error\\(i18n\\.t\\("${key.replace(/[.{}]/g, "\\$&")}", \\{ core: coreNameOf\\(recordedCore\\) \\}\\)\\);`));
  // source-sidebar.jsx runAction: a failed session action is a danger toast of reason.message (preload strips the IPC prefix).
  const sidebar = read("src/source-sidebar.jsx");
  assert.match(sidebar, /const notifyError = \(reason, fallback = t\("Something went wrong"\)\) => notify\(reason\?\.message \|\| /);
  assert.match(sidebar, /try \{ await onSessionAction\?\.\(\.\.\.args\); \}\s*catch \(reason\) \{ notifyError\(reason\); \}/);
  assert.match(read("electron/preload.cjs"), /const IPC_PREFIX = \/\^Error invoking remote method/);
});
