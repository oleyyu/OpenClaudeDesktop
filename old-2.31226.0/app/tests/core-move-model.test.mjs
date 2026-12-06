// Moving a session to another core, the renderer's half (src/core-move-model.mjs): the steps a move takes on the core
// that runs, carrying a move across the reload a core switch causes, and a failed move leaving the user on the core
// they were on. Main's half (chat-import capture / import) is tests/core-move.test.mjs.
import test from "node:test";
import assert from "node:assert/strict";
import { NEEDS_CORE_SWITCH, PENDING_MOVE_KEY, moveStep, moveTargets, newMove, runCoreMove, savePendingMove, takePendingMove } from "../src/core-move-model.mjs";

const memoryStorage = () => { const map = new Map(); return { getItem: (k) => (map.has(k) ? map.get(k) : null), setItem: (k, v) => map.set(k, String(v)), removeItem: (k) => map.delete(k), map }; };

/** A desktop:call / switchCore pair over a fake main: `cores` says which cores start, `reloads` which switches reload. */
function fakeApp({ running, cores = {}, reloads = new Set(), importCore = null }) {
  const state = { running, calls: [], switches: [] };
  const call = async (action, params) => {
    state.calls.push({ action, ...params });
    if (params.op === "capture") return { captureId: "capture-0123456789", core: state.running, title: "Fix the build", turns: 2 };
    if (params.op === "import") {
      const answering = importCore ?? state.running;
      if (answering !== params.target) return { code: NEEDS_CORE_SWITCH, core: answering };
      return { threadId: "thread-new", strategy: "native", warnings: ["w"], redacted: 0 };
    }
    throw new Error(`unexpected ${params.op}`);
  };
  const switchCore = async (id, options = {}) => {
    state.switches.push({ id, requireConnected: options.requireConnected === true });
    state.running = id;
    const connected = cores[id] !== false;
    const reload = reloads.has(id) && (connected || !options.requireConnected);
    return { b: connected ? { connected: true, core: { id } } : { connected: false, error: `${id} isn’t signed in.` }, reload };
  };
  return { state, call, switchCore };
}

test("moveStep: capture on the session's core, import on the target", () => {
  const move = newMove({ id: "t1", from: "codex", to: "deepseek" });
  assert.equal(moveStep(move, "codex"), "capture");
  assert.equal(moveStep(move, "gemini"), "switch-from");
  assert.equal(moveStep({ ...move, captureId: "capture-x" }, "codex"), "switch-to");
  assert.equal(moveStep({ ...move, captureId: "capture-x" }, "deepseek"), "import");
});

test("a move on the running core finishes in place when no switch reloads", async () => {
  const app = fakeApp({ running: "codex" });
  const storage = memoryStorage();
  const steps = [];
  const result = await runCoreMove({ move: newMove({ id: "t1", from: "codex", to: "deepseek" }), running: "codex", call: app.call, switchCore: app.switchCore, storage, onStep: (s) => steps.push(s) });
  assert.deepEqual(steps, ["capture", "switch-to", "import"]);
  assert.equal(result.threadId, "thread-new");
  assert.deepEqual(result.warnings, ["w"]);
  assert.deepEqual(app.state.switches, [{ id: "deepseek", requireConnected: true }]);
  assert.equal(storage.map.has(PENDING_MOVE_KEY), false, "nothing left pending");
});

test("a switch that reloads keeps the move for the next page load, which carries on from the import", async () => {
  const app = fakeApp({ running: "codex", reloads: new Set(["deepseek"]) });
  const storage = memoryStorage();
  const first = await runCoreMove({ move: newMove({ id: "t1", from: "codex", to: "deepseek" }, { pageLoad: 1 }), running: "codex", call: app.call, switchCore: app.switchCore, storage, pageLoad: 1 });
  assert.deepEqual(first, { pending: true });
  // The next page load takes the move it was handed (not one of its own) and runs the import on the target.
  assert.equal(takePendingMove(storage, { pageLoad: 1 }), null, "the page that saved it doesn't take it back");
  savePendingMove(storage, JSON.parse(JSON.stringify({ ...newMove({ id: "t1", from: "codex", to: "deepseek" }), captureId: "capture-0123456789" })), { pageLoad: 1 });
  const pending = takePendingMove(storage, { pageLoad: 2 });
  assert.equal(pending.captureId, "capture-0123456789");
  const second = await runCoreMove({ move: pending, running: "deepseek", call: app.call, switchCore: app.switchCore, storage, pageLoad: 2 });
  assert.equal(second.threadId, "thread-new");
  assert.equal(app.state.calls.filter((c) => c.op === "capture").length, 1, "read once");
});

test("a target core that doesn't start: no reload, the error says why, and the user is back on their core", async () => {
  const app = fakeApp({ running: "codex", cores: { gemini: false }, reloads: new Set(["gemini"]) });
  const storage = memoryStorage();
  await assert.rejects(
    runCoreMove({ move: newMove({ id: "t1", from: "codex", to: "gemini" }), running: "codex", call: app.call, switchCore: app.switchCore, storage, nameOf: (id) => id.toUpperCase() }),
    (error) => /GEMINI/.test(error.message) && error.detail === "gemini isn’t signed in.",
  );
  assert.deepEqual(app.state.switches, [{ id: "gemini", requireConnected: true }, { id: "codex", requireConnected: false }]);
  assert.equal(app.state.running, "codex");
  assert.equal(storage.map.has(PENDING_MOVE_KEY), false);
});

test("main answering as another core after the switch stops after one retry instead of cycling cores", async () => {
  const app = fakeApp({ running: "codex", importCore: "codex" });
  await assert.rejects(runCoreMove({ move: newMove({ id: "t1", from: "codex", to: "deepseek" }), running: "codex", call: app.call, switchCore: app.switchCore }), /deepseek/);
  const toTarget = app.state.switches.filter((s) => s.id === "deepseek").length;
  assert.equal(toTarget, 2, "one retry");
  assert.equal(app.state.switches.at(-1).id, "codex", "back on the core it started on");
});

test("an import error after the switch also goes back to the starting core", async () => {
  const app = fakeApp({ running: "codex" });
  const call = async (action, params) => (params.op === "import" ? Promise.reject(new Error("This conversation’s history is too long to move.")) : app.call(action, params));
  await assert.rejects(runCoreMove({ move: newMove({ id: "t1", from: "codex", to: "deepseek" }), running: "codex", call, switchCore: app.switchCore }), /too long/);
  assert.equal(app.state.running, "codex");
});

test("moveTargets: installed cores other than the session's own", () => {
  const listing = { cores: [{ id: "deepseek", name: "DeepSeek Harness", installed: true }, { id: "codex", name: "Codex", installed: true }, { id: "gemini", name: "Gemini", installed: false }, { id: "kimi", installed: true }] };
  assert.deepEqual(moveTargets(listing, "codex", (id) => `[${id}]`), [{ id: "deepseek", name: "DeepSeek Harness" }, { id: "kimi", name: "[kimi]" }]);
  assert.deepEqual(moveTargets(null, "codex"), []);
});
