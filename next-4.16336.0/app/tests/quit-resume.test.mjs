import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const {
  createQuitResume,
  sanitizeTurnOptions,
  CONTINUE_PROMPT,
  CONTINUE_AGENTS_PROMPT,
  STALE_AFTER_MS,
  CRASH_LOOP_WINDOW_MS,
} = require("../electron/quit-resume.cjs");

function tempStateFile(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "openclaude-quit-resume-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return path.join(dir, "quit-resume.json");
}

test("sanitizeTurnOptions keeps safe replay fields and strips input/ids", () => {
  const out = sanitizeTurnOptions({
    threadId: "s1",
    input: [{ type: "text", text: "secret user prompt" }],
    clientUserMessageId: "msg-1",
    cwd: "/tmp/proj",
    model: "claude-sonnet-4",
    effort: "high",
    sandboxPolicy: { type: "workspaceWrite", writableRoots: ["/tmp/proj"] },
    codeDesktop: { permissionMode: "acceptEdits" },
    extraJunk: "ignore",
  });
  assert.deepEqual(out, {
    cwd: "/tmp/proj",
    model: "claude-sonnet-4",
    effort: "high",
    sandboxPolicy: { type: "workspaceWrite", writableRoots: ["/tmp/proj"] },
    codeDesktop: { permissionMode: "acceptEdits" },
  });
});

test("graceful quit freezes active turns and ignores shutdown turn/completed events", async (t) => {
  const stateFile = tempStateFile(t);
  let clock = 1_700_000_000_000;
  const known = ["s1", "s2", "incognito"];

  const first = createQuitResume({
    stateFile,
    now: () => clock,
    getKnownSessionIds: () => known,
    isSessionActive: (id) => known.includes(id),
    isSessionIncognito: (id) => id === "incognito",
    getCurrentCoreId: () => "deepseek",
  });
  first.load();
  first.recordTurnStart("s1", { cwd: "/a", model: "m1", input: [{ type: "text", text: "hi" }] }, { coreId: "deepseek" });
  first.observe({ method: "turn/started", params: { threadId: "s1", turn: { id: "t1" } } });
  clock += 1000;
  first.recordTurnStart("s2", { cwd: "/b", model: "m2" }, { coreId: "deepseek" });
  first.observe({ method: "turn/started", params: { threadId: "s2", turn: { id: "t2" } } });
  // Incognito must never be saved.
  first.recordTurnStart("incognito", { cwd: "/c" }, { coreId: "deepseek" });
  first.observe({ method: "turn/started", params: { threadId: "incognito", turn: { id: "t3" } } });

  first.freezeForQuit();
  // Simulated child teardown events must NOT clear frozen quit entries.
  first.observe({ method: "turn/completed", params: { threadId: "s1", turn: { id: "t1", status: "interrupted" } } });
  first.observe({ kind: "connection", connected: false });

  // Relaunch 5s later.
  clock += 5000;
  const second = createQuitResume({
    stateFile,
    now: () => clock,
    getKnownSessionIds: () => ["s1", "s2"],
    isSessionActive: (id) => ["s1", "s2"].includes(id),
    getCurrentCoreId: () => "deepseek",
  });
  second.load();
  assert.deepEqual(second.pendingIds().sort(), ["s1", "s2"]);

  const calls = [];
  const res = await second.runLaunchPass({
    coreId: "deepseek",
    resumeSession: async (id, entry, prompt) => {
      calls.push({ id, prompt, model: entry.turnOptions?.model, reason: entry.reason });
      return { resumed: true };
    },
  });
  // Most recently active (s2) resumes first.
  assert.deepEqual(res.resumed, ["s2", "s1"]);
  assert.deepEqual(calls, [
    { id: "s2", prompt: CONTINUE_PROMPT, model: "m2", reason: "quit" },
    { id: "s1", prompt: CONTINUE_PROMPT, model: "m1", reason: "quit" },
  ]);
  assert.deepEqual(second.pendingIds(), []);
});

test("hard crash (open turn without freezeForQuit) promotes on next launch", async (t) => {
  const stateFile = tempStateFile(t);
  let clock = 1_700_000_000_000;
  const first = createQuitResume({
    stateFile,
    now: () => clock,
    getKnownSessionIds: () => ["crashed"],
    isSessionActive: () => true,
    getCurrentCoreId: () => "antigravity",
  });
  first.load();
  first.recordTurnStart("crashed", { cwd: "/work", model: "gemini" }, { coreId: "antigravity" });
  first.observe({ method: "turn/started", params: { threadId: "crashed", turn: { id: "t-crash" } } });
  // No freezeForQuit() call — simulate SIGKILL / Force Quit.
  first.dispose();

  clock += 10_000;
  const second = createQuitResume({
    stateFile,
    now: () => clock,
    getKnownSessionIds: () => ["crashed"],
    isSessionActive: () => true,
    getCurrentCoreId: () => "antigravity",
  });
  second.load();
  const seen = [];
  await second.runLaunchPass({
    coreId: "antigravity",
    resumeSession: async (id, entry, prompt) => {
      seen.push({ id, reason: entry.reason, prompt, turnId: entry.turnId });
      return { resumed: true };
    },
  });
  assert.deepEqual(seen, [{ id: "crashed", reason: "open_turn", prompt: CONTINUE_PROMPT, turnId: "t-crash" }]);
});

test("skips normal completed, archived, stale (>24h), awaiting-person, and user-superseded sessions", async (t) => {
  const stateFile = tempStateFile(t);
  let clock = 1_700_000_000_000;
  const first = createQuitResume({
    stateFile,
    now: () => clock,
    getKnownSessionIds: () => ["done", "archived", "awaiting", "superseded", "stale"],
    isSessionActive: (id) => id !== "archived",
    isAwaitingPerson: (id) => id === "awaiting",
    getCurrentCoreId: () => "deepseek",
  });
  first.load();
  // Normal completed turn is removed immediately.
  first.observe({ method: "turn/started", params: { threadId: "done", turn: { id: "t0" } } });
  first.observe({ method: "turn/completed", params: { threadId: "done", turn: { id: "t0", status: "completed" } } });

  for (const id of ["archived", "awaiting", "superseded", "stale"]) {
    first.observe({ method: "turn/started", params: { threadId: id, turn: { id: `t-${id}` } } });
  }
  first.freezeForQuit();

  // Make 'stale' older than 24h in persisted JSON.
  const raw = JSON.parse(fs.readFileSync(stateFile, "utf8"));
  raw.sessions.stale.interruptedAt = clock - STALE_AFTER_MS - 1000;
  fs.writeFileSync(stateFile, JSON.stringify(raw));

  const second = createQuitResume({
    stateFile,
    now: () => clock,
    getKnownSessionIds: () => ["done", "archived", "awaiting", "superseded", "stale"],
    isSessionActive: (id) => id !== "archived",
    isAwaitingPerson: (id) => id === "awaiting",
    getCurrentCoreId: () => "deepseek",
  });
  second.load();
  // User starts typing in 'superseded' before the launch pass runs.
  second.recordTurnStart("superseded", { cwd: "/x" }, { coreId: "deepseek" });

  const resumed = [];
  await second.runLaunchPass({
    coreId: "deepseek",
    resumeSession: async (id) => { resumed.push(id); return { resumed: true }; },
  });
  assert.deepEqual(resumed, []);
  assert.deepEqual(second.pendingIds(), []);
});

test("tracks background workflows (agentsOnly) and sub-agent threads back to owning session", async (t) => {
  const stateFile = tempStateFile(t);
  let clock = 1_700_000_000_000;
  const first = createQuitResume({
    stateFile,
    now: () => clock,
    getKnownSessionIds: () => ["wf-parent", "sub-parent"],
    isSessionActive: () => true,
    getCurrentCoreId: () => "deepseek",
  });
  first.load();
  first.observe({ kind: "workflow", run: { id: "run-1", status: "running", threadId: "wf-parent" } });
  first.observe({ method: "thread/started", params: { thread: { id: "child-1", parentThreadId: "sub-parent" } } });
  first.observe({ method: "turn/started", params: { threadId: "child-1", turn: { id: "t-child" } } });
  first.freezeForQuit();

  const second = createQuitResume({
    stateFile,
    now: () => clock + 1000,
    getKnownSessionIds: () => ["wf-parent", "sub-parent"],
    isSessionActive: () => true,
    getCurrentCoreId: () => "deepseek",
  });
  second.load();
  const seen = {};
  await second.runLaunchPass({
    coreId: "deepseek",
    resumeSession: async (id, entry, prompt) => { seen[id] = { agentsOnly: entry.agentsOnly, prompt }; return { resumed: true }; },
  });
  assert.deepEqual(seen, {
    "wf-parent": { agentsOnly: true, prompt: CONTINUE_AGENTS_PROMPT },
    "sub-parent": { agentsOnly: false, prompt: CONTINUE_PROMPT },
  });
});

test("sub-agent completion clears owner only when no child thread remains active", (t) => {
  const stateFile = tempStateFile(t);
  const qr = createQuitResume({
    stateFile,
    getKnownSessionIds: () => ["parent"],
    isSessionActive: () => true,
    getCurrentCoreId: () => "deepseek",
  });
  qr.load();
  qr.observe({ method: "thread/started", params: { thread: { id: "c1", parentThreadId: "parent" } } });
  qr.observe({ method: "thread/started", params: { thread: { id: "c2", parentThreadId: "parent" } } });
  qr.observe({ method: "turn/started", params: { threadId: "c1", turn: { id: "t1" } } });
  qr.observe({ method: "turn/started", params: { threadId: "c2", turn: { id: "t2" } } });
  qr.observe({ method: "turn/completed", params: { threadId: "c1", turn: { id: "t1", status: "completed" } } });
  assert.deepEqual(qr.liveIds(), ["parent"]);
  qr.observe({ method: "turn/completed", params: { threadId: "c2", turn: { id: "t2", status: "completed" } } });
  assert.deepEqual(qr.liveIds(), []);
});

test("keeps entries for other cores until that core connects", async (t) => {
  const stateFile = tempStateFile(t);
  let clock = 1_700_000_000_000;
  const first = createQuitResume({
    stateFile,
    now: () => clock,
    getKnownSessionIds: () => ["ds-1", "ag-1"],
    isSessionActive: () => true,
  });
  first.load();
  first.recordTurnStart("ds-1", { cwd: "/ds" }, { coreId: "deepseek" });
  first.observe({ method: "turn/started", params: { threadId: "ds-1", turn: { id: "t1" } } });
  first.recordTurnStart("ag-1", { cwd: "/ag" }, { coreId: "antigravity" });
  first.observe({ method: "turn/started", params: { threadId: "ag-1", turn: { id: "t2" } } });
  first.freezeForQuit();

  const second = createQuitResume({
    stateFile,
    now: () => clock + 1000,
    getKnownSessionIds: () => ["ds-1", "ag-1"],
    isSessionActive: () => true,
  });
  second.load();
  const dsResumed = [];
  await second.runLaunchPass({ coreId: "deepseek", resumeSession: async (id) => { dsResumed.push(id); return { resumed: true }; } });
  assert.deepEqual(dsResumed, ["ds-1"]);
  assert.deepEqual(second.pendingIds(), ["ag-1"]);

  const agResumed = [];
  await second.runLaunchPass({ coreId: "antigravity", resumeSession: async (id) => { agResumed.push(id); return { resumed: true }; } });
  assert.deepEqual(agResumed, ["ag-1"]);
  assert.deepEqual(second.pendingIds(), []);
});

test("rapid-resume guard prevents infinite crash loops", async (t) => {
  const stateFile = tempStateFile(t);
  let clock = 1_700_000_000_000;
  for (let i = 0; i < 3; i++) {
    const inst = createQuitResume({
      stateFile,
      now: () => clock,
      getKnownSessionIds: () => ["loop"],
      isSessionActive: () => true,
      getCurrentCoreId: () => "deepseek",
    });
    inst.load();
    if (i === 0) {
      inst.recordTurnStart("loop", { cwd: "/l" }, { coreId: "deepseek" });
      inst.observe({ method: "turn/started", params: { threadId: "loop", turn: { id: `t${i}` } } });
    } else {
      await inst.runLaunchPass({
        coreId: "deepseek",
        resumeSession: async () => {
          inst.recordTurnStart("loop", { cwd: "/l" }, { coreId: "deepseek", isAutoResume: true });
          inst.observe({ method: "turn/started", params: { threadId: "loop", turn: { id: `t${i}` } } });
          return { resumed: true };
        },
      });
    }
    clock += 1000;
    inst.freezeForQuit();
  }

  // Simulate two more quick relaunches (count reaches 3, then next pass stops).
  for (let extra = 0; extra < 2; extra++) {
    const inst = createQuitResume({
      stateFile,
      now: () => clock,
      getKnownSessionIds: () => ["loop"],
      isSessionActive: () => true,
      getCurrentCoreId: () => "deepseek",
    });
    inst.load();
    const res = await inst.runLaunchPass({
      coreId: "deepseek",
      resumeSession: async () => {
        inst.recordTurnStart("loop", { cwd: "/l" }, { coreId: "deepseek", isAutoResume: true });
        inst.observe({ method: "turn/started", params: { threadId: "loop", turn: { id: `te${extra}` } } });
        return { resumed: true };
      },
    });
    if (extra === 0) {
      assert.deepEqual(res.resumed, ["loop"]);
      clock += 1000;
      inst.freezeForQuit();
    } else {
      assert.deepEqual(res.resumed, []);
    }
  }
  assert.ok(CRASH_LOOP_WINDOW_MS > 0);
});
