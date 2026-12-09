import test from "node:test";
import assert from "node:assert/strict";
import { sessionWork, shouldUnload, settledBackgroundUnloads } from "../src/session-unload-model.mjs";

const base = { previous: "a", next: "b", engine: "deepseek", resumed: new Set(["a", "b"]) };

test("unload only an idle, resumed DeepSeek session the user left, with no card or queue", () => {
  assert.equal(shouldUnload(base), true);
  // Going home releases it too.
  assert.equal(shouldUnload({ ...base, next: null }), true);
  for (const [why, input] of [
    ["codex core", { ...base, engine: "codex" }],
    ["no engine", { ...base, engine: undefined }],
    ["current session", { ...base, next: "a" }],
    ["nothing left", { ...base, previous: null }],
    ["turn running", { ...base, active: true }],
    ["pending approval", { ...base, pendingApproval: true }],
    ["queued messages", { ...base, queued: true }],
    ["never resumed (archived read)", { ...base, resumed: new Set(["b"]) }],
    ["no resumed set", { ...base, resumed: undefined }],
  ]) assert.equal(shouldUnload(input), false, why);
});

test("sessionWork counts a sub-agent's turn and card for the session that owns it", () => {
  const parents = { child: "a", grandchild: "child" };
  const ownerOf = (id) => { let at = id; while (parents[at]) at = parents[at]; return at; };
  assert.deepEqual(sessionWork({ id: "a", active: { a: null, b: "turn-b" }, approvals: [{ params: { threadId: "b" } }], ownerOf }), { active: false, pendingApproval: false });
  assert.deepEqual(sessionWork({ id: "a", active: { grandchild: "turn-g" }, ownerOf }), { active: true, pendingApproval: false });
  assert.deepEqual(sessionWork({ id: "a", approvals: [{ params: { threadId: "child" } }], ownerOf }), { active: false, pendingApproval: true });
  assert.equal(sessionWork({ id: "a", active: { a: "turn-1" } }).active, true);
  // A card without a thread id could be anyone's: keep the session loaded.
  assert.equal(sessionWork({ id: "a", approvals: [{ params: {} }] }).pendingApproval, true);
  assert.deepEqual(sessionWork({ id: "a" }), { active: false, pendingApproval: false });
});

test("settledBackgroundUnloads settles finished background DeepSeek sessions while protecting live, visible, queued, and starting sessions", () => {
  const parents = { "sub-c": "c", "grand-c": "sub-c", "sub-d": "d" };
  const ownerOf = (id) => { let at = id; while (parents[at]) at = parents[at]; return at; };
  const resumed = new Set(["cur", "idle-1", "idle-2", "c", "d", "q", "split-s", "starting-bg"]);

  const unloaded = settledBackgroundUnloads({
    resumed,
    current: "cur",
    visibleIds: ["cur", "split-s"],
    engine: "deepseek",
    active: { "grand-c": "turn-c", "idle-1": null },
    approvals: [{ params: { threadId: "sub-d" } }],
    queuedThreadId: "q",
    queuedCount: 2,
    busyIds: new Set(["starting-bg"]),
    ownerOf,
  });
  assert.deepEqual(unloaded, ["idle-1", "idle-2"]);

  // On Home (current: null), settled background sessions still unload.
  assert.deepEqual(
    settledBackgroundUnloads({
      resumed: new Set(["bg-done", "bg-running"]),
      current: null,
      engine: "deepseek",
      active: { "bg-running": "turn-1" },
    }),
    ["bg-done"],
  );

  // Queued count 0 does not block unload.
  assert.deepEqual(
    settledBackgroundUnloads({
      resumed: new Set(["q"]),
      current: "cur",
      engine: "deepseek",
      queuedThreadId: "q",
      queuedCount: 0,
    }),
    ["q"],
  );

  // An approval card without a threadId protects all background sessions.
  assert.deepEqual(
    settledBackgroundUnloads({
      resumed: new Set(["idle-1", "idle-2"]),
      current: "cur",
      engine: "deepseek",
      approvals: [{ params: {} }],
    }),
    [],
  );

  // Non-unloadOnNavigate cores (e.g. codex) and empty/missing resumed sets never unload.
  assert.deepEqual(settledBackgroundUnloads({ resumed: new Set(["idle-1"]), current: "cur", engine: "codex" }), []);
  assert.deepEqual(settledBackgroundUnloads({ resumed: new Set(["idle-1"]), current: "cur", engine: undefined }), []);
  assert.deepEqual(settledBackgroundUnloads({ resumed: new Set(), current: "cur", engine: "deepseek" }), []);
  assert.deepEqual(settledBackgroundUnloads({ resumed: null, current: "cur", engine: "deepseek" }), []);
});
