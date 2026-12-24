import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createLocalEngine, LOCAL_ENGINE, LOCAL_MODEL_ID, coworkOutputsDir, inputText } from "../electron/cowork-runtime/local-engine.mjs";

function tempDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

test("inputText reads text parts", () => {
  assert.equal(inputText([{ type: "text", text: "hello" }, { type: "text", text: "world" }]), "hello\nworld");
  assert.equal(inputText("plain"), "plain");
  assert.equal(inputText(null), "");
});

test("coworkOutputsDir only accepts a Cowork host-cwd", () => {
  assert.equal(coworkOutputsDir(fs, "/tmp/x"), null);
  const root = tempDir("cowork-out-");
  const cwd = path.join(root, "host-cwd");
  fs.mkdirSync(cwd, { recursive: true });
  assert.equal(coworkOutputsDir(fs, cwd), null);
  fs.mkdirSync(path.join(root, "outputs"));
  assert.equal(coworkOutputsDir(fs, cwd), path.join(root, "outputs"));
});

test("local engine: initialize, model/list, and a Cowork turn with a deliverable", async () => {
  const dataDir = tempDir("local-core-data-");
  const userData = tempDir("local-core-user-");
  const storage = path.join(userData, "cowork-sessions", "11111111-2222-3333-4444-555555555555");
  const hostCwd = path.join(storage, "host-cwd");
  const outputs = path.join(storage, "outputs");
  fs.mkdirSync(hostCwd, { recursive: true });
  fs.mkdirSync(outputs, { recursive: true });
  fs.writeFileSync(path.join(hostCwd, "project-notes.txt"), "hello\n");

  const events = [];
  const engine = createLocalEngine({ dataDir, notify: (method, params) => events.push({ method, params }), chunkMs: 0 });

  const init = await engine.handle("initialize", {});
  assert.equal(init.engine, LOCAL_ENGINE);
  const models = await engine.handle("model/list", {});
  assert.equal(models.data[0].id, LOCAL_MODEL_ID);
  assert.equal(models.data[0].isDefault, true);

  const started = await engine.handle("thread/start", { cwd: hostCwd });
  const threadId = started.thread.id;
  assert.match(threadId, /^local-cowork-/);
  assert.equal(started.thread.cwd, hostCwd);

  await engine.handle("thread/name/set", { threadId, name: "Plan the release" });
  const turn = await engine.handle("turn/start", { threadId, input: [{ type: "text", text: "Plan the release of the app." }] });
  assert.equal(turn.turn.status, "inProgress");
  assert.equal(await engine.waitForIdle(threadId), true);

  const summary = path.join(outputs, "local-cowork-summary.md");
  assert.equal(fs.existsSync(summary), true, "summary file written into outputs");
  const text = fs.readFileSync(summary, "utf8");
  assert.match(text, /Plan the release of the app/);
  assert.match(text, /project-notes\.txt/);

  const methods = events.map((e) => e.method);
  assert.ok(methods.includes("turn/started"));
  assert.ok(methods.includes("item/started"));
  assert.ok(methods.includes("item/agentMessage/delta"));
  assert.ok(methods.includes("item/completed"));
  assert.equal(methods.at(-1), "turn/completed");
  const completed = events.findLast((e) => e.method === "turn/completed");
  assert.equal(completed.params.turn.status, "completed");
  assert.equal(completed.params.threadId, threadId);
  const deltas = events.filter((e) => e.method === "item/agentMessage/delta").map((e) => e.params.delta).join("");
  const reply = events.filter((e) => e.method === "item/completed" && e.params.item.type === "agentMessage").at(-1).params.item;
  assert.equal(deltas, reply.text);
  assert.match(reply.text, /local-cowork-summary\.md/);
  assert.match(reply.text, /no model connection/i);

  // History: thread/read includeTurns returns the turn and its items; metadata read omits turns.
  const read = await engine.handle("thread/read", { threadId, includeTurns: true });
  assert.equal(read.thread.name, "Plan the release");
  assert.equal(read.thread.turns.length, 1);
  assert.equal(read.thread.turns[0].status, "completed");
  assert.ok(read.thread.turns[0].items.some((item) => item.type === "agentMessage" && item.text === reply.text));
  const meta = await engine.handle("thread/read", { threadId, includeTurns: false });
  assert.equal(meta.thread.turns.length, 0);

  // The store persists across a new engine instance (relaunch).
  const restarted = createLocalEngine({ dataDir, notify: () => {}, chunkMs: 0 });
  const listed = await restarted.handle("thread/list", {});
  assert.equal(listed.data.length, 1);
  assert.equal(listed.data[0].id, threadId);

  // Archive hides it from the active list; delete removes it.
  await restarted.handle("thread/archive", { threadId });
  assert.equal((await restarted.handle("thread/list", { archived: false })).data.length, 0);
  assert.equal((await restarted.handle("thread/list", { archived: true })).data.length, 1);
  await restarted.handle("thread/delete", { threadId });
  await assert.rejects(() => restarted.handle("thread/read", { threadId }), /thread not found/);
});

test("local engine: a non-Cowork thread answers locally and writes no file; interrupt stops a turn", async () => {
  const dataDir = tempDir("local-core-data-");
  const cwd = tempDir("local-core-code-");
  const events = [];
  const engine = createLocalEngine({ dataDir, notify: (method, params) => events.push({ method, params }), chunkMs: 5 });
  const started = await engine.handle("thread/start", { cwd });
  const threadId = started.thread.id;
  await engine.handle("turn/start", { threadId, input: [{ type: "text", text: "Say hi" }] });
  assert.equal(await engine.waitForIdle(threadId), true);
  assert.deepEqual(fs.readdirSync(cwd), [], "no file is written outside a Cowork outputs folder");
  const reply = events.filter((e) => e.method === "item/completed" && e.params.item.type === "agentMessage").at(-1).params.item;
  assert.match(reply.text, /no model connection/i);

  // Interrupt: a long reply stops and the turn completes as interrupted.
  events.length = 0;
  const long = "x".repeat(4000);
  await engine.handle("turn/start", { threadId, input: [{ type: "text", text: long }] });
  await engine.handle("turn/interrupt", { threadId });
  const read = await engine.handle("thread/read", { threadId, includeTurns: true });
  const last = read.thread.turns.at(-1);
  assert.equal(last.status, "interrupted");
  assert.equal(events.filter((e) => e.method === "turn/completed").length, 1);
});

test("local engine: queue and turn/steer work like the protocol", async () => {
  const dataDir = tempDir("local-core-data-");
  const cwd = tempDir("local-core-code-");
  const events = [];
  const engine = createLocalEngine({ dataDir, notify: (method, params) => events.push({ method, params }), chunkMs: 8 });
  const { thread } = await engine.handle("thread/start", { cwd });
  const first = await engine.handle("turn/start", { threadId: thread.id, input: [{ type: "text", text: "y".repeat(600) }] });
  const added = await engine.handle("thread/queue/add", { threadId: thread.id, input: [{ type: "text", text: "queued question" }], clientUserMessageId: "c1" });
  assert.ok(added.queuedSubmission.id);
  const listed = await engine.handle("thread/queue/list", { threadId: thread.id });
  assert.equal(listed.data.length, 1);
  await engine.handle("turn/steer", { threadId: thread.id, expectedTurnId: first.turn.id, input: [{ type: "text", text: "steer note" }] });
  assert.equal(await engine.waitForIdle(thread.id, 8000), true);
  const read = await engine.handle("thread/read", { threadId: thread.id, includeTurns: true });
  assert.equal(read.thread.turns.length, 2, "the queued message became a second turn");
  assert.ok(read.thread.turns[0].items.some((item) => item.type === "userMessage" && inputText(item.content) === "steer note"));
});
