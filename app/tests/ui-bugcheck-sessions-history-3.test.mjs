// ui-bugcheck sessions-history-3: Import Chats' Show more paged by the number of rows shown while main rescanned and
// re-sorted by latest activity on every page: a session started or continued between two pages listed one
// conversation twice (duplicate React key) and pushed another out of the list. Show more now continues the first
// page's listing (snapshot) and the dialog keeps one row per conversation.
import "./support/official-dom-at-load.mjs";
import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createServer } from "vite";
import react from "@vitejs/plugin-react";

const app = path.resolve(import.meta.dirname, "..");
const chatImport = path.join(app, "electron/chat-import");
let home, server, dialog;
async function write(i, ageHours) {
  const sid = `${String(i).padStart(8, "0")}-aaaa-4aaa-8aaa-${String(i).padStart(12, "0")}`, ts = new Date(Date.now() - ageHours * 3600e3);
  const lines = [{ type: "user", uuid: `u${i}`, parentUuid: null, sessionId: sid, cwd: "/tmp/w", timestamp: ts.toISOString(), message: { role: "user", content: `conversation ${i}` } },
    { type: "assistant", uuid: `a${i}`, parentUuid: `u${i}`, sessionId: sid, cwd: "/tmp/w", timestamp: ts.toISOString(), message: { role: "assistant", model: "m", content: [{ type: "text", text: "r" }] } }];
  const file = path.join(home, ".claude", "projects", "-tmp-proj", `${sid}.jsonl`);
  await fs.writeFile(file, lines.map((line) => JSON.stringify(line)).join("\n") + "\n");
  await fs.utimes(file, ts, ts);
}
before(async () => {
  home = await fs.mkdtemp(path.join(os.tmpdir(), "uibc-ih-paging-"));
  await fs.mkdir(path.join(home, ".claude", "projects", "-tmp-proj"), { recursive: true });
  for (let i = 0; i < 25; i++) await write(i, i + 1);
  server = await createServer({ configFile: false, root: app, plugins: [react()], server: { middlewareMode: true, hmr: false, ws: false, watch: null }, appType: "custom", logLevel: "error" });
  dialog = await server.ssrLoadModule("/src/source-import-history.jsx");
});
after(async () => { await server?.close(); await fs.rm(home, { recursive: true, force: true }); });

test("Show more continues the first page's listing: no row twice, no conversation pushed out", async () => {
  const { createOps } = await import(path.join(chatImport, "ops.mjs"));
  const ops = createOps({ catalog: await import(path.join(chatImport, "catalog.mjs")), convert: await import(path.join(chatImport, "convert.mjs")), targets: await import(path.join(chatImport, "targets.mjs")) });
  const PAGE = 20;
  const first = await ops.list({ home, env: {}, exclude: [], limit: PAGE });
  assert.equal(first.sessions.length, PAGE);
  assert.equal(typeof first.snapshot, "string");
  // A new session, and an old one past the first page continued, before Show more.
  await write(999, 0);
  await write(22, 0.01);
  const more = await ops.list({ home, env: {}, exclude: [], limit: PAGE, offset: first.sessions.length, snapshot: first.snapshot });
  const rows = dialog.withMoreImportSessions(first.sessions, more.sessions);
  const keys = rows.map((row) => row.key);
  assert.equal(new Set(keys).size, keys.length, "one row per conversation");
  assert.equal(rows.length, 25, "every conversation of the listing is shown");
  assert.ok(rows.some((row) => /conversation 22/.test(row.firstPrompt || row.title || "")), "the continued conversation is still listed");
  // A new listing (no offset) rescans and shows the new session.
  const fresh = await ops.list({ home, env: {}, exclude: [], limit: PAGE });
  assert.notEqual(fresh.snapshot, first.snapshot);
  assert.ok(fresh.sessions.some((row) => /conversation 999/.test(row.firstPrompt || row.title || "")));
});

test("the dialog merge keeps one row per key even when pages overlap", () => {
  const rows = dialog.withMoreImportSessions([{ key: "a" }, { key: "b" }], [{ key: "b" }, { key: "c" }]);
  assert.deepEqual(rows.map((row) => row.key), ["a", "b", "c"]);
});

test("Show more sends the first page's snapshot", async () => {
  const source = await fs.readFile(path.join(app, "src/source-import-history.jsx"), "utf8");
  assert.match(source, /\.\.\.\(more \? \{ offset: list\?\.sessions\.length \?\? 0, \.\.\.\(list\?\.snapshot \? \{ snapshot: list\.snapshot \} : \{\}\) \} : \{\}\)/);
  assert.match(source, /sessions: more \? withMoreImportSessions\(current\?\.sessions, sessions\) : sessions/);
  const index = await fs.readFile(path.join(chatImport, "index.cjs"), "utf8");
  assert.match(index, /\.\.\.\(offset && snapshot \? \{ snapshot \} : \{\}\)/);
});
