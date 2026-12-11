// ui-bugcheck sessions-history-2: a fork of an Import Chats session imported by inject / handoff lost the imported
// history it shows first: the fork had neither the import record (sessionMetadata.importedFrom) nor its own copy of
// the display prefix (<userData>/imports/<id>.json). The fork now keeps the record (forkOf) and main copies the prefix.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { createSessionOperations } = require("../electron/session-operations.cjs");
const { createChatImport, copyPrefix, createInlineRunner } = require("../electron/chat-import/index.cjs");

function forkSetup(importedFrom) {
  const config = { threadIds: ["a"], archivedThreadIds: [], threadMetadata: {}, sessionMetadata: { a: { additionalFolders: [], ...(importedFrom ? { importedFrom } : {}) } } };
  const client = { connection: { approvalConnectionId: "c", approvalConnectionEpoch: 1, closed: false }, approvalSnapshot: () => ({ closed: false }),
    request: async (method) => method === "thread/read" ? { thread: { id: "a", cwd: "/repo", name: "Imported", status: { type: "idle" }, historyMode: "paginated", turns: [] } }
      : method === "thread/turns/list" ? { data: [{ id: "last", status: "completed", itemsView: "summary", items: [] }], nextCursor: null }
      : method === "thread/fork" ? { thread: { id: "b", cwd: "/repo", historyMode: "paginated", turns: [] } } : {} };
  const controller = createSessionOperations({ getClient: () => client, getConfig: () => config, save() {}, emit() {}, verifyGit: async (cwd, target) => target });
  return { config, run: () => controller.run({ threadId: "a", expected: { connectionId: "c", connectionEpoch: 1 }, permission: "plan", mode: "code", operation: "fork" }) };
}
const record = { source: "claude-code", sourceId: "cc-1", title: "CC conversation", strategy: "handoff", importedAt: 1 };

test("a fork of an inject / handoff import keeps the import record, naming whose prefix it copies", async () => {
  const s = forkSetup(record);
  const result = await s.run();
  assert.deepEqual(s.config.sessionMetadata.b.importedFrom, { ...record, forkOf: "a" });
  assert.deepEqual(result.sessionMetadata.importedFrom, { ...record, forkOf: "a" });
  for (const strategy of ["native", "fork"]) {
    const other = forkSetup({ ...record, strategy });
    await other.run();
    assert.equal(other.config.sessionMetadata.b.importedFrom, undefined, `${strategy} imports show no prefix`);
  }
});

test("main copies the prefix for the fork, and chat-import's prefix answers it for the fork", async (t) => {
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "uibc-fork-import-"));
  t.after(() => fs.rmSync(userDataDir, { recursive: true, force: true }));
  fs.mkdirSync(path.join(userDataDir, "imports"));
  const turns = [{ id: "imported-0", items: [{ type: "userMessage", id: "u0", content: [{ type: "text", text: "CC conversation 0" }] }] }];
  fs.writeFileSync(path.join(userDataDir, "imports", "a.json"), JSON.stringify({ version: 1, threadId: "a", importedFrom: record, turns }));
  assert.equal(copyPrefix(userDataDir, "a", "b"), true);
  assert.equal(copyPrefix(userDataDir, "a", "../x"), false, "only session ids");
  const config = { threadIds: ["a", "b"], sessionMetadata: { a: { importedFrom: record }, b: { importedFrom: { ...record, forkOf: "a" } } } };
  const chat = createChatImport({ home: "/home", env: {}, userDataDir, getConfig: () => config, save() {}, runner: createInlineRunner(async () => ({ catalog: {}, convert: {}, targets: {} })) });
  const answer = await chat.call({ op: "prefix", threadId: "b" }, { senderId: 1 });
  assert.deepEqual(answer.turns, turns);
  // The renderer asks for the fork's prefix as it opens it, in the handler that recorded the fork's metadata (the ref).
  const renderer = fs.readFileSync(new URL("../src/main.jsx", import.meta.url), "utf8");
  assert.match(renderer, /const metadata = sessionMetadataRef\.current\[id\]\?\.importedFrom \? sessionMetadataRef\.current\[id\] : importedRecords\.current\.get\(id\);/);
  const main = fs.readFileSync(new URL("../electron/main.cjs", import.meta.url), "utf8");
  assert.match(main, /const forkOf = p\.operation === "fork" \? result\?\.sessionMetadata\?\.importedFrom\?\.forkOf : null;\n\s+if \(forkOf && result\?\.thread\?\.id\) require\("\.\/chat-import\/index\.cjs"\)\.copyPrefix\(app\.getPath\("userData"\), forkOf, result\.thread\.id\);/);
});
