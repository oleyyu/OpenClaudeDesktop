import test from "node:test";
import assert from "node:assert/strict";
import { partitionSessions } from "../src/session-engine-model.mjs";
import {
  foreignSessionRow, foreignCoreOf, foreignActionAllowed, coreBrand, coreLabel, listedCores,
  savePendingForeignOpen, takePendingForeignOpen, clearPendingForeignOpen, PENDING_FOREIGN_OPEN_KEY, PENDING_FOREIGN_OPEN_TTL,
} from "../src/foreign-sessions-model.mjs";

const codexMeta = (id, fields = {}) => ({ id, name: "Codex " + id, cwd: "/work", cliVersion: "0.155.1", modelProvider: "openai", updatedAt: 10, ...fields });
const dshMeta = (id, fields = {}) => ({ id, name: "DeepSeek " + id, cwd: "/work", cliVersion: "dsh 0.2.0-rc.2", modelProvider: "deepseek-official", updatedAt: 20, ...fields });
const openMeta = (id, fields = {}) => ({ id, name: "OpenCode " + id, cwd: "/work", cliVersion: "opencode 2.2.5", modelProvider: "opencode", updatedAt: 30, ...fields });
const read = (thread) => ({ status: "fulfilled", value: { thread } });
const notFound = () => ({ status: "rejected", reason: new Error("thread not found") });

function memoryStorage() {
  const map = new Map();
  return { getItem: (key) => (map.has(key) ? map.get(key) : null), setItem: (key, value) => map.set(key, String(value)), removeItem: (key) => map.delete(key), map };
}

test("partitionSessions lists the other cores' Code sessions as rows when asked, and only then", () => {
  const metadata = { c1: codexMeta("c1", { updatedAt: 50 }), o1: openMeta("o1"), d1: dshMeta("d1"), chat: codexMeta("chat", { updatedAt: 99 }), a1: codexMeta("a1", { updatedAt: 5 }), gone: dshMeta("gone") };
  const ids = ["c1", "o1", "d1", "chat", "gone"];
  const results = [notFound(), read(openMeta("o1", { updatedAt: 31 })), notFound(), notFound(), notFound()];
  const before = JSON.stringify(metadata);
  const plain = partitionSessions({ ids, results, metadata, archivedIds: ["a1"], engine: "opencode" });
  assert.equal(plain.foreign, undefined, "unchanged shape without the option");
  assert.equal(plain.otherEngine, 5);
  const out = partitionSessions({ ids, results, metadata, archivedIds: ["a1"], engine: "opencode", foreign: true, surfaceOf: (id) => (id === "chat" ? "chat" : undefined) });
  assert.deepEqual(out.active.map((row) => row.id), ["o1"]);
  assert.deepEqual(out.foreign.map((row) => [row.id, row.foreignCore, row.archived === true]), [["c1", "codex", false], ["d1", "deepseek", false], ["gone", "deepseek", false], ["a1", "codex", true]],
    "newest first; the Chat session stays out; archived ones are marked");
  assert.equal(out.otherEngine, 5, "the count is the same either way");
  assert.deepEqual(out.foreign[0].status, { type: "notLoaded" });
  assert.equal(JSON.stringify(metadata), before, "metadata is never mutated");
});

test("foreignSessionRow / foreignCoreOf / foreignActionAllowed", () => {
  const row = foreignSessionRow({ ...codexMeta("x"), turns: [{ id: "t" }] }, "codex", { archived: true });
  assert.equal(row.turns, undefined);
  assert.deepEqual([row.foreignCore, row.archived, row.name], ["codex", true, "Codex x"]);
  assert.equal(foreignCoreOf(row, "opencode"), "codex");
  assert.equal(foreignCoreOf(row, "codex"), null, "once its core runs the row is the running core's");
  for (const plain of [undefined, null, {}, { foreignCore: "" }]) assert.equal(foreignCoreOf(plain, "codex"), null);
  for (const action of ["pin", "unpin", "mark-unread", "move-to-group", "reveal-folder"]) assert.ok(foreignActionAllowed(action), action);
  for (const action of ["rename", "archive", "unarchive", "delete", "fork", "export", "share", "set-model"]) assert.equal(foreignActionAllowed(action), false, action);
});

test("coreBrand / coreLabel / listedCores", () => {
  assert.equal(coreBrand("codex"), "codex");
  assert.equal(coreBrand("antigravity"), "antigravity", "the descriptor's brand wins");
  assert.equal(coreBrand("deepseek"), "deepseek");
  for (const none of [undefined, null, "", "no-such-core"]) assert.equal(coreBrand(none), null);
  assert.equal(coreLabel("no-such-core"), "no-such-core");
  assert.ok(coreLabel("codex"));
  assert.deepEqual(listedCores([{ id: "a" }, { id: "b", foreignCore: "codex" }, { id: "c", foreignCore: "opencode" }], "opencode"), ["opencode", "codex"]);
  assert.deepEqual(listedCores([{ id: "a" }], "deepseek"), ["deepseek"]);
  assert.deepEqual(listedCores([], "deepseek"), ["deepseek"]);
});

test("the pending open survives a reload for its core only, once, and not past its TTL", () => {
  const storage = memoryStorage();
  savePendingForeignOpen(storage, { id: "c1", core: "codex" }, { now: 1000, pageLoad: "A" });
  assert.equal(takePendingForeignOpen(storage, "codex", { now: 1500, pageLoad: "A" }), null, "the page that saved it does not take it");
  assert.ok(storage.map.has(PENDING_FOREIGN_OPEN_KEY), "…and leaves it for the next page load");
  assert.deepEqual(takePendingForeignOpen(storage, "codex", { now: 1500, pageLoad: "B" }), { id: "c1", core: "codex" });
  assert.equal(takePendingForeignOpen(storage, "codex", { now: 1600, pageLoad: "C" }), null, "taken once");

  savePendingForeignOpen(storage, { id: "c1", core: "codex" }, { now: 1000, pageLoad: "A" });
  assert.equal(takePendingForeignOpen(storage, "opencode", { now: 1500, pageLoad: "B" }), null, "a switch that landed elsewhere drops it");
  assert.equal(storage.map.has(PENDING_FOREIGN_OPEN_KEY), false);

  savePendingForeignOpen(storage, { id: "c1", core: "codex" }, { now: 1000, pageLoad: "A" });
  assert.equal(takePendingForeignOpen(storage, "codex", { now: 1000 + PENDING_FOREIGN_OPEN_TTL + 1, pageLoad: "B" }), null, "stale");

  savePendingForeignOpen(storage, { id: "c1", core: "codex" }, { now: 1000, pageLoad: "A" });
  clearPendingForeignOpen(storage);
  assert.equal(takePendingForeignOpen(storage, "codex", { now: 1100, pageLoad: "B" }), null);

  storage.setItem(PENDING_FOREIGN_OPEN_KEY, "{not json");
  assert.equal(takePendingForeignOpen(storage, "codex", { pageLoad: "B" }), null);
  const broken = { getItem() { throw new Error("blocked"); }, setItem() { throw new Error("blocked"); }, removeItem() { throw new Error("blocked"); } };
  savePendingForeignOpen(broken, { id: "x", core: "codex" });
  assert.equal(takePendingForeignOpen(broken, "codex"), null);
  assert.equal(takePendingForeignOpen(undefined, "codex"), null);
});
