import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";

import { emptyState, reduce, MAX_LIVE_COMMAND_OUTPUT_CHARS, appendBoundedOutput } from "../src/state.js";
import { createRendererEventBatcher } from "../src/event-batcher.mjs";
import { codeTranscriptEntries } from "../src/code-transcript-entries.mjs";
import { stabilizeTranscriptEntries } from "../src/code-transcript-entry-cache.mjs";
import { reportRenderError, serializeRenderError, onRenderErrorReported } from "../src/render-error-reporter.mjs";

const require = createRequire(import.meta.url);
const { createStreamCoalescer } = require("../electron/stream-coalescer.cjs");
const { createRendererRecovery, createRenderErrorLogger } = require("../electron/renderer-recovery.cjs");

test("stream-coalescer merges rapid deltas and flushes strictly before non-delta events", () => {
  const emitted = [];
  const timers = [];
  const coalescer = createStreamCoalescer({
    emit: (e) => emitted.push(e),
    flushMs: 24,
    setTimer: (fn) => { const token = { fn, cleared: false }; timers.push(token); return token; },
    clearTimer: (token) => { if (token) token.cleared = true; },
  });

  coalescer.push({ method: "item/agentMessage/delta", params: { threadId: "t1", turnId: "u1", itemId: "m1", delta: "Hel" } });
  coalescer.push({ method: "item/agentMessage/delta", params: { threadId: "t1", turnId: "u1", itemId: "m1", delta: "lo " } });
  coalescer.push({ method: "item/agentMessage/delta", params: { threadId: "t1", turnId: "u1", itemId: "m1", delta: "world" } });
  assert.equal(emitted.length, 0, "deltas stay buffered until flush");

  // Non-delta flushes buffered deltas first, preserving exact ordering.
  coalescer.push({ method: "item/completed", params: { threadId: "t1", turnId: "u1", item: { id: "m1", type: "agentMessage", text: "Hello world" } } });
  assert.equal(emitted.length, 2);
  assert.equal(emitted[0].method, "item/agentMessage/delta");
  assert.equal(emitted[0].params.delta, "Hello world");
  assert.equal(emitted[1].method, "item/completed");

  // Different summaryIndex or itemId stays separate and flushes on timer.
  coalescer.push({ method: "item/reasoning/summaryTextDelta", params: { threadId: "t1", turnId: "u1", itemId: "r1", summaryIndex: 0, delta: "A" } });
  coalescer.push({ method: "item/reasoning/summaryTextDelta", params: { threadId: "t1", turnId: "u1", itemId: "r1", summaryIndex: 1, delta: "B" } });
  const activeTimer = timers.findLast((t) => !t.cleared);
  assert.ok(activeTimer);
  activeTimer.fn();
  assert.equal(emitted.length, 4);
  assert.equal(emitted[2].params.summaryIndex, 0);
  assert.equal(emitted[3].params.summaryIndex, 1);
  coalescer.dispose();
});

test("renderer-recovery logs crashes, bounds auto-reload loops, and skips clean-exit", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "oc-recovery-"));
  const logFile = path.join(dir, "logs", "renderer-crashes.log");
  let clock = 1_000_000;
  try {
    const recovery = createRendererRecovery({ logFile, now: () => clock, windowMs: 60_000, maxAutoReloads: 2, maxLogBytes: 1024 });
    const clean = recovery.observe({ windowKey: "main", reason: "clean-exit", exitCode: 0, sessionId: "s1" });
    assert.equal(clean.shouldReload, false);

    const c1 = recovery.observe({ windowKey: "main", reason: "oom", exitCode: 137, sessionId: "s1" });
    assert.equal(c1.shouldReload, true);
    clock += 5_000;
    const c2 = recovery.observe({ windowKey: "main", reason: "oom", exitCode: 137, sessionId: "s1" });
    assert.equal(c2.shouldReload, true);
    clock += 5_000;
    const c3 = recovery.observe({ windowKey: "main", reason: "oom", exitCode: 137, sessionId: "s1" });
    assert.equal(c3.shouldReload, false, "3rd crash in 60s halts reload loop");

    // After the crash window expires, recovery allows reloading again.
    clock += 65_000;
    const c4 = recovery.observe({ windowKey: "main", reason: "crashed", exitCode: 11, sessionId: "s2" });
    assert.equal(c4.shouldReload, true);

    const lines = fs.readFileSync(logFile, "utf8").trim().split("\n").map((l) => JSON.parse(l));
    assert.equal(lines.length, 5);
    assert.equal(lines[1].reason, "oom");
    assert.equal(lines[1].sessionId, "s1");
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("render-error-logger and reportRenderError persist structured boundary errors and bound log size", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "oc-render-err-"));
  const logFile = path.join(dir, "logs", "renderer-errors.log");
  const prevWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  try {
    const logger = createRenderErrorLogger({
      logFile,
      now: () => 1_700_000_000_000,
      maxLogBytes: 4096,
    });
    const ipcCalls = [];
    Object.defineProperty(globalThis, "window", {
      configurable: true,
      writable: true,
      value: {
        desktop: {
          call: (action, payload) => {
            ipcCalls.push([action, payload]);
            if (action === "log-render-error") {
              return Promise.resolve(logger.record({
                windowKey: "main",
                sessionId: "fallback-session",
                error: payload.error,
                metadata: payload.metadata,
              }));
            }
            return Promise.resolve({});
          },
        },
      },
    });

    const seen = [];
    const unsub = onRenderErrorReported((payload) => seen.push(payload));
    const boom = new TypeError("Cannot read properties of undefined (reading 'turnId')");
    boom.cause = new Error("upstream state mismatch");
    reportRenderError(boom, {
      source: "render_error_boundary",
      component: "EpitaxyChatPanel",
      sessionId: "bdb6c47d-349c-4a8e-a4c0-979282bbed01",
      render_error_class: "render",
      feature: "epitaxy",
    });
    unsub();

    assert.equal(seen.length, 1);
    assert.equal(ipcCalls.length, 1);
    assert.equal(ipcCalls[0][0], "log-render-error");

    // Fallback sessionId is used when metadata omits sessionId, and log file rotates cleanly.
    for (let i = 0; i < 6; i++) {
      reportRenderError(new Error(`repeat error ${i} ${"x".repeat(120)}`), {
        source: "code_transcript_boundary",
        component: "CodeTranscriptBoundary",
        componentStack: `\n    in Row${i}\n    in CodeTranscriptBoundary`,
      });
    }

    const raw = fs.readFileSync(logFile, "utf8");
    assert.ok(Buffer.byteLength(raw, "utf8") <= 4096, "rotated log stays strictly within maxLogBytes");
    const entries = raw.trim().split("\n").map((line) => JSON.parse(line));
    assert.ok(entries.length >= 2);
    const last = entries.at(-1);
    assert.equal(last.sessionId, "fallback-session");
    assert.equal(last.component, "CodeTranscriptBoundary");
    assert.match(last.componentStack, /CodeTranscriptBoundary/);
    assert.equal(serializeRenderError("plain string error").message, "plain string error");
  } finally {
    if (prevWindow) Object.defineProperty(globalThis, "window", prevWindow);
    else delete globalThis.window;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("event-batcher coalesces streaming deltas in renderer and flushes ahead of non-delta events", () => {
  const batches = [];
  const events = [];
  let frameCb = null;
  const batcher = createRendererEventBatcher({
    onDeltaBatch: (batch) => batches.push(batch),
    onEvent: (e) => events.push(e),
    scheduleFrame: (fn) => { frameCb = fn; return 1; },
    cancelFrame: () => { frameCb = null; },
    setTimer: () => 2,
    clearTimer: () => {},
    isHidden: () => false,
  });

  batcher.push({ method: "item/agentMessage/delta", params: { threadId: "t1", turnId: "u1", itemId: "m1", delta: "foo" } });
  batcher.push({ method: "item/agentMessage/delta", params: { threadId: "t1", turnId: "u1", itemId: "m1", delta: "bar" } });
  assert.equal(batches.length, 0);
  frameCb();
  assert.equal(batches.length, 1);
  assert.equal(batches[0].length, 1);
  assert.equal(batches[0][0].params.delta, "foobar");

  // Non-delta event flushes pending delta batch first.
  batcher.push({ method: "item/commandExecution/outputDelta", params: { threadId: "t1", turnId: "u1", itemId: "c1", delta: "line1\n" } });
  batcher.push({ method: "turn/completed", params: { threadId: "t1", turn: { id: "u1", status: "completed" } } });
  assert.equal(batches.length, 2);
  assert.equal(batches[1][0].params.delta, "line1\n");
  assert.equal(events.length, 1);
  assert.equal(events[0].method, "turn/completed");
  batcher.dispose();
});

test("state.js: batch action, stable itemPhases, bounded live command output, and idle thread eviction", () => {
  let state = emptyState;
  state = reduce(state, { event: { method: "turn/started", params: { threadId: "t1", turn: { id: "u1" } } } });
  state = reduce(state, { event: { method: "item/started", params: { threadId: "t1", turnId: "u1", item: { id: "m1", type: "agentMessage", text: "" } } } });
  const phasesAfterStart = state.itemPhases;

  state = reduce(state, {
    type: "batch",
    events: [
      { method: "item/agentMessage/delta", params: { threadId: "t1", turnId: "u1", itemId: "m1", delta: "Hello " } },
      { method: "item/agentMessage/delta", params: { threadId: "t1", turnId: "u1", itemId: "m1", delta: "world" } },
    ],
  });
  assert.equal(state.items.t1[0].text, "Hello world");
  assert.equal(state.itemPhases, phasesAfterStart, "already-streaming itemPhases is not cloned on deltas");

  // Command output delta stays bounded when exceeding MAX_LIVE_COMMAND_OUTPUT_CHARS.
  state = reduce(state, { event: { method: "item/started", params: { threadId: "t1", turnId: "u1", item: { id: "c1", type: "commandExecution", status: "inProgress", command: "yes", aggregatedOutput: "" } } } });
  const bigChunk = "x".repeat(300_000);
  state = reduce(state, { event: { method: "item/commandExecution/outputDelta", params: { threadId: "t1", turnId: "u1", itemId: "c1", delta: "HEAD:" + bigChunk } } });
  state = reduce(state, { event: { method: "item/commandExecution/outputDelta", params: { threadId: "t1", turnId: "u1", itemId: "c1", delta: bigChunk + ":TAIL" } } });
  const out = state.items.t1.find((i) => i.id === "c1").aggregatedOutput;
  assert.ok(out.length <= MAX_LIVE_COMMAND_OUTPUT_CHARS);
  assert.ok(out.startsWith("HEAD:"));
  assert.ok(out.endsWith(":TAIL"));
  assert.equal(appendBoundedOutput("abc", "def", 100), "abcdef");

  // Idle thread eviction drops oldest idle sessions while protecting active, kept, and approval-holding threads.
  for (let i = 2; i <= 10; i++) {
    const id = `t${i}`;
    state = reduce(state, { type: "hydrate", id, thread: { id, turns: [{ id: `u-${i}`, status: "completed", items: [{ id: `m-${i}`, type: "agentMessage", text: `hi ${i}` }] }] } });
  }
  state = reduce(state, {
    type: "evict-idle-threads",
    keepIds: ["t2"],
    recentOrder: ["t3", "t4", "t5", "t6", "t7", "t8", "t9", "t10"],
    maxIdle: 3,
  });
  assert.ok(state.items.t1, "active turn thread is protected");
  assert.ok(state.items.t2, "explicitly kept thread is protected");
  assert.ok(state.items.t8 && state.items.t9 && state.items.t10, "3 most recent idle threads remain");
  assert.equal(state.items.t3, undefined, "oldest idle threads are evicted");
  assert.equal(state.items.t7, undefined, "older idle threads beyond maxIdle are evicted");
});

test("stabilizeTranscriptEntries preserves entry and tool references across streaming deltas", () => {
  let state = emptyState;
  const threadId = "t-long";
  for (let t = 0; t < 30; t++) {
    const turnId = `turn-${t}`;
    state = reduce(state, { event: { method: "turn/started", params: { threadId, turn: { id: turnId } } } });
    state = reduce(state, { event: { method: "item/completed", params: { threadId, turnId, item: { id: `u-${t}`, type: "userMessage", content: [{ type: "text", text: `prompt ${t}` }] } } } });
    state = reduce(state, { event: { method: "item/completed", params: { threadId, turnId, item: { id: `c-${t}`, type: "commandExecution", status: "completed", command: `echo ${t}`, aggregatedOutput: `${t}\n`, exitCode: 0 } } } });
    state = reduce(state, { event: { method: "item/completed", params: { threadId, turnId, item: { id: `a-${t}`, type: "agentMessage", status: "completed", text: `reply ${t}` } } } });
    state = reduce(state, { event: { method: "turn/completed", params: { threadId, turn: { id: turnId, status: "completed" } } } });
  }
  // Active turn with an already-completed tool group AND a live streaming agentMessage.
  state = reduce(state, { event: { method: "turn/started", params: { threadId, turn: { id: "turn-live" } } } });
  state = reduce(state, { event: { method: "item/completed", params: { threadId, turnId: "turn-live", item: { id: "c-live-0", type: "commandExecution", status: "completed", command: "ls", aggregatedOutput: "a\nb\n", exitCode: 0 } } } });
  state = reduce(state, { event: { method: "item/started", params: { threadId, turnId: "turn-live", item: { id: "a-live", type: "agentMessage", status: "inProgress", text: "Start" } } } });

  const first = stabilizeTranscriptEntries(null, codeTranscriptEntries(state.items[threadId], { responding: true, activeTurnId: "turn-live" }));
  state = reduce(state, { event: { method: "item/agentMessage/delta", params: { threadId, turnId: "turn-live", itemId: "a-live", delta: " more" } } });
  const second = stabilizeTranscriptEntries(first, codeTranscriptEntries(state.items[threadId], { responding: true, activeTurnId: "turn-live" }));

  // All 60 completed entries (30 user + 30 assistant) keep strict object identity.
  for (let i = 0; i < first.length - 1; i++) {
    assert.equal(second[i], first[i], `completed entry ${i} must keep exact reference`);
  }
  // Inside the active turn, the earlier completed tools item ALSO keeps strict object identity.
  const firstActive = first.at(-1);
  const secondActive = second.at(-1);
  assert.notEqual(secondActive, firstActive);
  assert.equal(secondActive.items[0], firstActive.items[0], "earlier completed tools item inside active turn keeps reference");
  assert.equal(secondActive.items[1].text, "Start more");
});
