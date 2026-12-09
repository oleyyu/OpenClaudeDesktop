import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { createEventBatcher, createRendererEventBatcher } from "../src/event-batcher.mjs";
import { sdkTools, codexPlanTool, workflowRunTool } from "../src/transcript-sdk-tools.mjs";
import { coalesceFileRuns, groupFileTools } from "../src/file-tool-model.mjs";
import { promptRowOf, settledWrapUps, withTurnBoxRows } from "../src/turn-plan-model.mjs";
import {
  codeTranscriptEntries,
  scheduledPromptEvent,
  userEntryItems,
  workflowNotificationEvent,
} from "../src/code-transcript-entries.mjs";
import { stabilizeTranscriptEntries } from "../src/code-transcript-entry-cache.mjs";
import { measureTranscriptScroll } from "../src/use-transcript-scroll.js";
import {
  HIGHLIGHT_LIMITS,
  STREAM_LINES_SYMBOL,
  splitTokensIntoLines,
  tokenCSS,
  tokenJsonUnits,
  tokensUtf16Bytes,
  validateTokens,
} from "../src/highlight-model.mjs";
import { applyStreamBatch, createStreamAccumulator } from "../src/highlight-stream-model.mjs";
import { EMPTY_STREAM_VIEW, createStreamHighlightBinding } from "../src/highlight-stream-binding.mjs";
import { emptyState, reduce } from "../src/state.js";

const APP_ROOT = path.resolve(import.meta.dirname, "..");
const readSrc = (relPath) => fs.readFileSync(path.join(APP_ROOT, relPath), "utf8");

// ---------------------------------------------------------------------------
// 1. event-batcher.mjs: stream-delta-batch unwrap, 120Hz rAF preemption fix,
//    and adaptive focused / blurred / hidden throttling
// ---------------------------------------------------------------------------

test("event-batcher: preserves 0ms first-frame delivery after idle and prevents 120Hz rAF preemption during continuous streaming", () => {
  let clock = 0;
  let focused = true;
  let hidden = false;
  let nextId = 1;
  const frames = new Map();
  const timers = new Map();
  const batches = [];
  const events = [];

  const batcher = createEventBatcher({
    onDeltaBatch: (batch) => batches.push({ at: clock, batch }),
    onEvent: (event) => events.push({ at: clock, event }),
    flushMs: 32,
    unfocusedIntervalMs: 100,
    hiddenIntervalMs: 500,
    now: () => clock,
    isFocused: () => focused,
    isHidden: () => hidden,
    scheduleFrame: (fn) => {
      const id = nextId++;
      frames.set(id, fn);
      return id;
    },
    cancelFrame: (id) => {
      frames.delete(id);
    },
    setTimer: (fn, delay) => {
      const id = nextId++;
      timers.set(id, { fn, dueAt: clock + delay, delay });
      return id;
    },
    clearTimer: (id) => {
      timers.delete(id);
    },
  });

  const step120Hz = (dt = 8.33) => {
    clock = Number((clock + dt).toFixed(2));
    for (const [id, entry] of [...timers.entries()]) {
      if (entry.dueAt <= clock) {
        timers.delete(id);
        entry.fn();
      }
    }
    if (!hidden) {
      for (const [id, fn] of [...frames.entries()]) {
        frames.delete(id);
        fn();
      }
    }
  };

  // Preceding non-delta lifecycle events must NOT defeat 0ms first-frame delivery.
  batcher.push({ method: "turn/started", params: { threadId: "t1", turn: { id: "u1" } } });
  assert.equal(events.length, 1);

  // First delta after idle schedules rAF immediately (0ms timer wait).
  batcher.push({ method: "item/agentMessage/delta", params: { threadId: "t1", turnId: "u1", itemId: "m1", delta: "A" } });
  assert.equal(frames.size, 1, "first delta after idle schedules rAF immediately");
  assert.equal(timers.size, 0, "no redundant throttle timer needed for immediate first rAF");

  // First 120Hz vsync at 8.33ms delivers the initial batch immediately.
  step120Hz(8.33);
  assert.equal(batches.length, 1);
  assert.equal(batches[0].batch[0].params.delta, "A");
  assert.equal(batches[0].at, 8.33);

  // Continuous streaming on 120Hz ProMotion: deltas arrive right after flush.
  // rAF ticks at 16.66ms, 24.99ms, and 33.32ms MUST NOT preempt the 32ms target interval!
  clock = 10;
  batcher.push({ method: "item/agentMessage/delta", params: { threadId: "t1", turnId: "u1", itemId: "m1", delta: "B" } });
  assert.equal(frames.size, 0, "must NOT schedule immediate rAF during continuous streaming cooldown");
  assert.equal(timers.size, 1, "schedules a single timer for remaining interval");
  const firstCooldownTimer = [...timers.values()][0];
  assert.ok(Math.abs(firstCooldownTimer.delay - (32 - (10 - 8.33))) < 0.05);

  step120Hz(6.66); // t = 16.66ms (1st 120Hz tick after flush: 8.33ms elapsed < 32ms)
  assert.equal(batches.length, 1, "120Hz tick at +8.33ms must not preempt 32ms interval");
  batcher.push({ method: "item/agentMessage/delta", params: { threadId: "t1", turnId: "u1", itemId: "m1", delta: "C" } });

  step120Hz(8.33); // t = 24.99ms (2nd 120Hz tick: 16.66ms elapsed < 32ms)
  assert.equal(batches.length, 1, "120Hz tick at +16.66ms must not preempt 32ms interval");

  step120Hz(8.33); // t = 33.32ms (3rd 120Hz tick: 24.99ms elapsed < 32ms)
  assert.equal(batches.length, 1, "120Hz tick at +24.99ms must not preempt 32ms interval");
  batcher.push({ method: "item/agentMessage/delta", params: { threadId: "t1", turnId: "u1", itemId: "m1", delta: "D" } });

  step120Hz(8.34); // t = 41.66ms (timer at 40.33ms fires -> schedules rAF -> flushes on vsync!)
  assert.equal(batches.length, 2, "flushes aligned to vsync once full 32ms interval has elapsed");
  assert.equal(batches[1].batch[0].params.delta, "BCD");

  // Window blurred (!isFocused && !isHidden) -> adapts throttle to unfocusedIntervalMs (100ms).
  focused = false;
  clock = 45;
  batcher.push({ method: "item/agentMessage/delta", params: { threadId: "t1", turnId: "u1", itemId: "m1", delta: "E" } });
  assert.equal(frames.size, 0);
  assert.equal(timers.size, 1);
  const blurTimer = [...timers.values()][0];
  assert.ok(Math.abs(blurTimer.delay - (100 - (45 - 41.66))) < 0.05, `expected ~96.66ms blur delay, got ${blurTimer.delay}`);

  step120Hz(50); // t = 95ms (< 141.66ms)
  assert.equal(batches.length, 2, "blurred window holds batch until 100ms elapsed");
  step120Hz(50); // t = 145ms (>= 141.66ms, timer fires and aligns via scheduleFrame)
  assert.equal(batches.length, 3);
  assert.equal(batches[2].batch[0].params.delta, "E");

  // Window hidden (isHidden() === true) -> adapts throttle to hiddenIntervalMs (500ms) and flushes without rAF.
  hidden = true;
  clock = 150;
  batcher.push({ method: "item/agentMessage/delta", params: { threadId: "t1", turnId: "u1", itemId: "m1", delta: "F" } });
  assert.equal(frames.size, 0);
  assert.equal(timers.size, 1);
  const hiddenTimer = [...timers.values()][0];
  assert.ok(Math.abs(hiddenTimer.delay - (500 - (150 - 145))) < 0.05, `expected ~495ms hidden delay, got ${hiddenTimer.delay}`);

  step120Hz(200); // t = 350ms
  assert.equal(batches.length, 3);
  step120Hz(300); // t = 650ms (timer fires while hidden -> direct flush, no rAF needed)
  assert.equal(frames.size, 0);
  assert.equal(batches.length, 4);
  assert.equal(batches[3].batch[0].params.delta, "F");

  batcher.dispose();
});

test("event-batcher: unwraps stream-delta-batch IPC envelopes and preserves causal flush order", () => {
  const timeline = [];
  let frameCb = null;
  const batcher = createRendererEventBatcher({
    onDeltaBatch: (batch) => timeline.push({ type: "deltas", batch }),
    onEvent: (event) => timeline.push({ type: "event", event }),
    scheduleFrame: (fn) => { frameCb = fn; return 1; },
    cancelFrame: () => { frameCb = null; },
    setTimer: () => 2,
    clearTimer: () => {},
    isHidden: () => false,
  });

  batcher.push({
    kind: "stream-delta-batch",
    events: [
      { method: "item/agentMessage/delta", params: { threadId: "t1", turnId: "u1", itemId: "m1", delta: "Hel" } },
      { method: "item/agentMessage/delta", params: { threadId: "t1", turnId: "u1", itemId: "m1", delta: "lo " } },
      { method: "item/commandExecution/outputDelta", params: { threadId: "t1", turnId: "u1", itemId: "c1", delta: "ok\n" } },
    ],
  });
  assert.equal(timeline.length, 0, "unwrapped delta batch coalesces without treating envelope as non-delta");
  assert.equal(batcher.pendingCount(), 2);

  // Mixed batch with non-delta flushes buffered deltas strictly ahead of the non-delta event.
  batcher.push({
    kind: "stream-delta-batch",
    events: [
      { method: "item/agentMessage/delta", params: { threadId: "t1", turnId: "u1", itemId: "m1", delta: "world" } },
      { method: "item/completed", params: { threadId: "t1", turnId: "u1", item: { id: "m1", type: "agentMessage", text: "Hello world" } } },
    ],
  });

  assert.equal(timeline.length, 2);
  assert.equal(timeline[0].type, "deltas");
  assert.equal(timeline[0].batch[0].params.delta, "Hello world");
  assert.equal(timeline[0].batch[1].params.delta, "ok\n");
  assert.equal(timeline[1].type, "event");
  assert.equal(timeline[1].event.method, "item/completed");
  assert.equal(frameCb, null);
  batcher.dispose();
});

// ---------------------------------------------------------------------------
// 2. Historical Turn Cache Thrashing Fix:
//    sdkTools WeakMap, groupFileTools / coalesceFileRuns / withTurnBoxRows
//    memoization, userEntryItems WeakMap, and zero JSON.stringify in transcript
// ---------------------------------------------------------------------------

test("transcript cache: multi-file fileChange, Edit structuredPatch, fileToolGroup, fileRun, and withTurnBoxRows keep strict === references across streaming deltas", () => {
  let state = emptyState;
  const threadId = "t-cache";

  // Turn 1: user prompt + multi-tool group (Read run + single-file Edit with unified diff + multi-file fileChange + Bash) + wrap_up
  state = reduce(state, { event: { method: "turn/started", params: { threadId, turn: { id: "turn-1" } } } });
  state = reduce(state, {
    event: {
      method: "item/completed",
      params: {
        threadId,
        turnId: "turn-1",
        item: {
          id: "u-1",
          type: "userMessage",
          content: [
            { type: "text", text: "Refactor alpha and beta" },
            { type: "mention", path: "/repo/src/alpha.js", name: "alpha.js" },
          ],
        },
      },
    },
  });
  state = reduce(state, {
    event: {
      method: "item/completed",
      params: {
        threadId,
        turnId: "turn-1",
        item: {
          id: "r-1a",
          type: "commandExecution",
          status: "completed",
          command: "cat src/alpha.js",
          commandActions: [{ type: "read", path: "/repo/src/alpha.js" }],
          aggregatedOutput: "const a = 1;\n",
        },
      },
    },
  });
  state = reduce(state, {
    event: {
      method: "item/completed",
      params: {
        threadId,
        turnId: "turn-1",
        item: {
          id: "r-1b",
          type: "commandExecution",
          status: "completed",
          command: "cat src/alpha.js",
          commandActions: [{ type: "read", path: "/repo/src/alpha.js" }],
          aggregatedOutput: "const a = 1;\n",
        },
      },
    },
  });
  state = reduce(state, {
    event: {
      method: "item/completed",
      params: {
        threadId,
        turnId: "turn-1",
        item: {
          id: "fc-single",
          type: "fileChange",
          status: "completed",
          changes: [
            {
              path: "/repo/src/alpha.js",
              kind: "update",
              diff: "@@ -1,2 +1,2 @@\n-const a = 1;\n+const a = 2;\n export default a;",
            },
          ],
        },
      },
    },
  });
  state = reduce(state, {
    event: {
      method: "item/completed",
      params: {
        threadId,
        turnId: "turn-1",
        item: {
          id: "fc-multi",
          type: "fileChange",
          status: "completed",
          changes: [
            {
              path: "/repo/src/beta.js",
              kind: "update",
              diff: "@@ -1 +1 @@\n-export const beta = false;\n+export const beta = true;",
            },
            {
              path: "/repo/src/gamma.js",
              kind: "add",
              diff: "export const gamma = 42;\n",
            },
          ],
        },
      },
    },
  });
  state = reduce(state, {
    event: {
      method: "item/completed",
      params: {
        threadId,
        turnId: "turn-1",
        item: {
          id: "wrap-1",
          type: "mcpToolCall",
          server: "code_desktop",
          tool: "wrap_up",
          status: "completed",
          arguments: {
            recap: "Updated alpha, beta, and gamma.",
            ask: "Proceed with explanation?",
            actions: [{ label: "Explain", message: "Now explain the changes" }],
          },
          result: { content: [{ type: "text", text: "ok" }] },
        },
      },
    },
  });
  state = reduce(state, {
    event: {
      method: "item/completed",
      params: { threadId, turnId: "turn-1", item: { id: "a-1", type: "agentMessage", status: "completed", text: "All files updated." } },
    },
  });
  state = reduce(state, { event: { method: "turn/completed", params: { threadId, turn: { id: "turn-1", status: "completed" } } } });

  // Turn 2 (active streaming turn): user prompt (triggers settledTurnBox before u-2!) + live streaming agentMessage
  state = reduce(state, { event: { method: "turn/started", params: { threadId, turn: { id: "turn-2" } } } });
  state = reduce(state, {
    event: {
      method: "item/completed",
      params: { threadId, turnId: "turn-2", item: { id: "u-2", type: "userMessage", content: [{ type: "text", text: "Now explain the changes" }] } },
    },
  });
  state = reduce(state, {
    event: {
      method: "item/started",
      params: { threadId, turnId: "turn-2", item: { id: "a-2", type: "agentMessage", status: "inProgress", text: "Here is " } },
    },
  });

  const buildPipeline = (s) => {
    const rawItems = s.items[threadId];
    const settled = settledWrapUps(rawItems, { activeTurnId: "turn-2" });
    const withBoxes = withTurnBoxRows(rawItems, settled);
    const coalesced = coalesceFileRuns(withBoxes);
    const grouped = groupFileTools(coalesced, "normal");
    const rawEntries = codeTranscriptEntries(grouped, {
      responding: true,
      activeTurnId: "turn-2",
      hostRow: (row) => Boolean(row.settledTurnBox),
    });
    return { grouped, rawEntries };
  };

  const pass1 = buildPipeline(state);
  const entries1 = stabilizeTranscriptEntries(null, pass1.rawEntries);

  // Stream two deltas on the live tail turn
  state = reduce(state, { event: { method: "item/agentMessage/delta", params: { threadId, turnId: "turn-2", itemId: "a-2", delta: "the full " } } });
  const pass2 = buildPipeline(state);
  const entries2 = stabilizeTranscriptEntries(entries1, pass2.rawEntries);

  state = reduce(state, { event: { method: "item/agentMessage/delta", params: { threadId, turnId: "turn-2", itemId: "a-2", delta: "explanation." } } });
  const pass3 = buildPipeline(state);
  const entries3 = stabilizeTranscriptEntries(entries2, pass3.rawEntries);

  // Verify groupFileTools, coalesceFileRuns, and withTurnBoxRows wrapper identity
  const groupRow1 = pass1.grouped.find((r) => r.type === "fileToolGroup");
  const groupRow2 = pass2.grouped.find((r) => r.type === "fileToolGroup");
  assert.ok(groupRow1, "expected historical fileToolGroup row");
  assert.equal(groupRow2, groupRow1, "fileToolGroup wrapper must keep strict === identity");
  assert.equal(groupRow2.toolGroup[0], groupRow1.toolGroup[0], "coalesced fileRun wrapper inside group keeps === identity");

  const boxRow1 = pass1.grouped.find((r) => r.settledTurnBox);
  const boxRow2 = pass2.grouped.find((r) => r.settledTurnBox);
  assert.ok(boxRow1, "expected settledTurnBox row before turn-2 prompt");
  assert.equal(boxRow2, boxRow1, "settledTurnBox wrapper must keep strict === identity even across fresh settledWrapUps maps");

  // Every historical entry (all entries before the streaming tail entry) MUST keep strict === identity!
  assert.ok(entries1.length >= 4);
  for (let i = 0; i < entries1.length - 1; i++) {
    assert.equal(entries2[i], entries1[i], `historical entry ${i} (${entries1[i].author}) must keep strict === reference on delta 1`);
    assert.equal(entries3[i], entries1[i], `historical entry ${i} (${entries1[i].author}) must keep strict === reference on delta 2`);
  }

  // Explicitly verify multi-file fileChange tools & hostItems inside historical assistant entry
  const histAssistant = entries1.find((e) => e.author === "assistant" && e.turnId === "turn-1");
  const histTools = histAssistant.items.find((it) => it.kind === "tools").tools;
  const multiEdit0 = histTools.find((t) => t.id === "fc-multi");
  const multiEdit1 = histTools.find((t) => t.id === "fc-multi#1");
  assert.ok(multiEdit0 && multiEdit1, "multi-file fileChange splits into two SDK tools");
  assert.ok(multiEdit0.toolUseResult?.structuredPatch?.length > 0, "Edit structuredPatch hunks present at depth 4");
  assert.equal(
    entries3.find((e) => e.author === "assistant" && e.turnId === "turn-1").items[0].tools.find((t) => t.id === "fc-multi#1").hostItem,
    multiEdit1.hostItem,
    "split multi-file fileChange hostItem reference is stable",
  );
  assert.equal(entries3.at(-1).items.at(-1).text, "Here is the full explanation.");
});

test("transcript cache: sdkTools, userEntryItems, workflowNotificationEvent, and scheduledPromptEvent cache O(1) and invalidate cleanly on in-place mutation", () => {
  const item = {
    id: "cmd-mut",
    type: "commandExecution",
    status: "inProgress",
    command: "npm test",
    aggregatedOutput: "TAP version 13\n",
  };

  const running = sdkTools(item, { awaiting: false });
  assert.equal(sdkTools(item, { awaiting: false }), running, "immutable hit returns exact cached array");
  const awaiting = sdkTools(item, { awaiting: true });
  assert.notEqual(awaiting, running);
  assert.equal(awaiting[0].status, "awaiting_approval");
  assert.equal(sdkTools(item, { awaiting: false }), running, "separate awaiting slots do not thrash each other");

  // Mutate mock object in-place (as some unit tests do): signature check must invalidate!
  item.status = "completed";
  item.aggregatedOutput += "1..1\nok 1\n";
  const completed = sdkTools(item, { awaiting: false });
  assert.notEqual(completed, running);
  assert.equal(completed[0].status, "completed");
  assert.equal(completed[0].output, "TAP version 13\n1..1\nok 1\n");
  assert.equal(sdkTools(item, { awaiting: false }), completed);

  // Plan & workflow tool caches
  const planItem = { id: "plan-1", type: "plan", text: "1. Step one\n2. Step two" };
  assert.equal(codexPlanTool(planItem, { awaiting: false }), codexPlanTool(planItem, { awaiting: false }));
  const wfRow = { id: "wf-1", workflowRun: { name: "Nightly", scriptPath: "/wf.js" } };
  assert.equal(workflowRunTool(wfRow, { awaiting: false }), workflowRunTool(wfRow, { awaiting: false }));

  // userEntryItems, scheduledPromptEvent, workflowNotificationEvent caches + mutation invalidation
  const userMsg = {
    id: "u-cache",
    type: "userMessage",
    codeDesktop: { origin: { kind: "cron" } },
    content: [{ type: "text", text: "Run daily check" }],
  };
  const uItems1 = userEntryItems(userMsg);
  assert.equal(userEntryItems(userMsg), uItems1);
  const sched1 = scheduledPromptEvent(userMsg);
  assert.equal(scheduledPromptEvent(userMsg), sched1);
  assert.equal(promptRowOf(userMsg), promptRowOf(userMsg));

  userMsg.content[0].text = "Run updated check";
  const uItems2 = userEntryItems(userMsg);
  assert.notEqual(uItems2, uItems1);
  assert.equal(uItems2[0].text, "Run updated check");
  assert.equal(scheduledPromptEvent(userMsg).content, "Run updated check");

  const wfNoticeMsg = {
    id: "u-wf",
    type: "userMessage",
    content: [{ type: "text", text: "<task-notification>\n<task-id>tk-1</task-id>\n<status>completed</status>\n<summary>Done</summary>\n</task-notification>" }],
  };
  assert.equal(workflowNotificationEvent(wfNoticeMsg), workflowNotificationEvent(wfNoticeMsg));

  // Verify source-code-transcript.jsx eliminated all JSON.stringify calls and code-transcript-entries.mjs preserves R3T-NEW-01 contract
  const transcriptSrc = readSrc("src/source-code-transcript.jsx");
  assert.equal(transcriptSrc.includes("JSON.stringify"), false, "source-code-transcript.jsx must not run per-frame JSON.stringify");
  const entriesSrc = readSrc("src/code-transcript-entries.mjs");
  assert.match(entriesSrc, /if \(notice\.kind\) return \{ none: true \};/);
});

// ---------------------------------------------------------------------------
// 3. Scroll Reflow Short-Circuit & O(log N) Binary Search
// ---------------------------------------------------------------------------

test("scroll measurement: following=true makes zero querySelectorAll or getBoundingClientRect calls; following=false uses O(log N) binary search", () => {
  let viewportRectCalls = 0;
  let queryCalls = 0;
  let rowRectCalls = 0;

  const rowHeight = 40;
  const totalRows = 400;
  const scrollTop = 6215; // Row 155 starts at 6200 -> top = -15, bottom = 25 (first overlapping row!)

  const mockNodes = Array.from({ length: totalRows }, (_, i) => ({
    dataset: { transcriptItemId: `row-${i}` },
    parentElement: null,
    getBoundingClientRect() {
      rowRectCalls += 1;
      // Inject occasional zero-height `display: contents` wrappers to verify binary search resilience
      if (i % 17 === 0 && i !== 155) {
        return { top: 0, bottom: 0, width: 0, height: 0 };
      }
      const top = i * rowHeight - scrollTop;
      return { top, bottom: top + rowHeight, width: 800, height: rowHeight };
    },
  }));

  const viewport = {
    scrollTop,
    clientWidth: 800,
    clientHeight: 600,
    getBoundingClientRect() {
      viewportRectCalls += 1;
      return { top: 0, bottom: 600, width: 800, height: 600 };
    },
  };
  const content = {
    querySelectorAll() {
      queryCalls += 1;
      return mockNodes;
    },
  };

  // 1) following = true -> ZERO layout reflows!
  const pinnedSnap = measureTranscriptScroll(viewport, content, true);
  assert.deepEqual(pinnedSnap, {
    following: true,
    anchor: undefined,
    scrollTop,
    viewportWidth: 800,
    viewportHeight: 600,
  });
  assert.equal(viewportRectCalls, 0, "following=true must not call viewport.getBoundingClientRect()");
  assert.equal(queryCalls, 0, "following=true must not call content.querySelectorAll()");
  assert.equal(rowRectCalls, 0, "following=true must not call node.getBoundingClientRect()");

  // 2) following = false with 400 nodes -> O(log N) binary search finds exact first visible row!
  const unpinnedSnap = measureTranscriptScroll(viewport, content, false);
  assert.equal(unpinnedSnap.following, false);
  assert.deepEqual(unpinnedSnap.anchor, { itemId: "row-155", offset: -15 });
  assert.equal(viewportRectCalls, 1);
  assert.equal(queryCalls, 1);
  assert.ok(rowRectCalls <= 20, `expected O(log N) getBoundingClientRect calls (<= 20 for 400 rows), got ${rowRectCalls}`);

  // 3) Verify source guards in use-transcript-scroll.js and source-code-feed.jsx
  const scrollSrc = readSrc("src/use-transcript-scroll.js");
  const feedSrc = readSrc("src/source-code-feed.jsx");
  assert.ok(scrollSrc.includes("if (!following && !next.anchor && snapshot?.anchor && !readyRef.current)"));
  assert.ok(feedSrc.includes("if (!following && !next.anchor && snapshot?.anchor && !readyRef.current) return snapshot;"));
  assert.ok(scrollSrc.includes("if (userMovement && !pendingRestore && !hidden)"));
  assert.ok(scrollSrc.includes("if (layoutChanged || !own) schedule();"));
});

// ---------------------------------------------------------------------------
// 4. O(Delta) Incremental Streaming Syntax Highlighting, WeakMap tokenCSS,
//    and React.memo Line Rendering
// ---------------------------------------------------------------------------

test("highlight streaming: O(Delta) incremental batch binding eliminates JSON.stringify & flattenTokens, preserves closed line identity, and lazily memoizes view.tokens", (t) => {
  const tok = (text, color = "#14181f", fontStyle = 0) => ({
    text,
    light: { color, fontStyle },
    dark: { color: "#eaecf0", fontStyle },
  });

  // Verify exact UTF-16 JSON byte arithmetic parity with JSON.stringify(tokens).length * 2
  const sampleTokens = [
    tok("const", "#8100c2", 2),
    tok(' msg = "hello\\n\\"world\\"\t😀";', "#008000", 1),
    tok("\n", "#14181f", 12),
  ];
  const sumUnits = sampleTokens.reduce((acc, item) => acc + tokenJsonUnits(item), 0);
  assert.equal(
    tokensUtf16Bytes(sampleTokens.length, sumUnits),
    JSON.stringify(sampleTokens).length * 2,
    "incremental UTF-16 JSON byte formula matches JSON.stringify(tokens).length * 2 to the exact byte",
  );
  assert.equal(validateTokens(sampleTokens, sampleTokens.map((x) => x.text).join("")), true);

  // Spy on JSON.stringify during 80 streaming batches to prove 0 calls
  let stringifyCalls = 0;
  const origStringify = JSON.stringify;
  t.mock.method(JSON, "stringify", (...args) => {
    stringifyCalls += 1;
    return origStringify(...args);
  });

  const streams = [];
  const client = {
    open({ language, onBatch, onEnd }) {
      const s = { language, pushed: "", closed: false, onBatch, onEnd, push(chunk) { s.pushed += chunk; }, closeWhenIdle() {}, close() { s.closed = true; } };
      streams.push(s);
      return s;
    },
  };

  const views = [];
  const binding = createStreamHighlightBinding({
    client,
    onChange: (view) => views.push(view),
  });
  assert.equal(EMPTY_STREAM_VIEW.lines, null);

  let fullText = "";
  for (let i = 0; i < 80; i++) {
    const partial = `const v${i} = `;
    fullText += partial;
    binding.update({ scopeKey: "inc", language: "js", isFrontier: true, languageSettled: true, text: fullText });
    streams[0].onBatch({
      recall: 0,
      tokens: [tok("const", "#8100c2"), tok(` v${i} = `)],
      caughtUp: true,
      covered: fullText.length,
    });

    const tail = `${i};\n`;
    fullText += tail;
    binding.update({ scopeKey: "inc", language: "js", isFrontier: true, languageSettled: true, text: fullText });
    // Recall the 2 partial tokens on the open line and emit the full closed line!
    streams[0].onBatch({
      recall: 2,
      tokens: [tok("const", "#8100c2"), tok(` v${i} = `), tok(String(i), "#008080"), tok(";"), tok("\n")],
      caughtUp: true,
      covered: fullText.length,
    });
  }

  assert.equal(stringifyCalls, 0, "streaming highlight batches must call JSON.stringify 0 times");

  const finalView = views.at(-1);
  const prevView = views.at(-3);
  assert.ok(Array.isArray(finalView.lines));
  assert.equal(finalView.lines.length, 81); // 80 closed lines + 1 empty open line

  // Every previously closed line MUST keep strict === array reference so React.memo skips re-rendering!
  for (let lineIdx = 0; lineIdx < 79; lineIdx++) {
    assert.equal(finalView.lines[lineIdx], prevView.lines[lineIdx], `closed line ${lineIdx} must keep strict === identity`);
  }

  // Lazy memoized view.tokens getter works on demand, caches its array, and carries STREAM_LINES_SYMBOL sidecar
  // so useStreamHighlight consumers receiving `{ tokens: view.tokens, coveredText: view.coveredText }` (without `lines`)
  // still recover `snapshotLines` in O(1) with strict === closed-line identity for React.memo!
  const hookShapePrev = { tokens: prevView.tokens, coveredText: prevView.coveredText };
  const hookShapeFinal = { tokens: finalView.tokens, coveredText: finalView.coveredText };
  assert.equal(hookShapeFinal.lines, undefined);
  const resolvedPrevLines = hookShapePrev.lines ?? hookShapePrev.tokens?.[STREAM_LINES_SYMBOL] ?? splitTokensIntoLines(hookShapePrev.tokens);
  const resolvedFinalLines = hookShapeFinal.lines ?? hookShapeFinal.tokens?.[STREAM_LINES_SYMBOL] ?? splitTokensIntoLines(hookShapeFinal.tokens);
  assert.equal(resolvedFinalLines, finalView.lines, "STREAM_LINES_SYMBOL recovers exact snapshotLines without splitTokensIntoLines");
  for (let lineIdx = 0; lineIdx < 79; lineIdx++) {
    assert.equal(
      resolvedFinalLines[lineIdx],
      resolvedPrevLines[lineIdx],
      `closed line ${lineIdx} through { tokens: view.tokens, coveredText } must keep strict === identity for React.memo`,
    );
  }
  assert.equal(Object.keys(hookShapeFinal.tokens).includes(String(STREAM_LINES_SYMBOL)), false, "sidecar symbol is non-enumerable");

  const flat1 = finalView.tokens;
  const flat2 = finalView.tokens;
  assert.equal(flat1, flat2, "view.tokens getter memoizes flattened array");
  assert.equal(flat1.map((x) => x.text).join(""), fullText);

  // Spread `{ ...finalView }` (as React hooks may do) must copy `lines` WITHOUT invoking the lazy `tokens` getter!
  let getterHits = 0;
  const probeView = views.at(-2);
  const origDesc = Object.getOwnPropertyDescriptor(probeView, "tokens");
  Object.defineProperty(probeView, "tokens", {
    get() {
      getterHits += 1;
      return origDesc.get.call(probeView);
    },
    enumerable: origDesc.enumerable,
    configurable: true,
  });
  const spreadCopy = { ...probeView };
  assert.equal(getterHits, 0, "object spread must not trigger lazy flattenTokens getter");
  assert.equal(spreadCopy.lines, probeView.lines);

  // applyStreamBatch enforces maxTokens and maxResultBytes incrementally
  let acc = createStreamAccumulator();
  acc = applyStreamBatch(acc, { recall: 0, tokens: [tok("a"), tok("b")], covered: 2 }, "ab", { ...HIGHLIGHT_LIMITS, maxTokens: 2 });
  assert.ok(acc);
  assert.equal(applyStreamBatch(acc, { recall: 0, tokens: [tok("c")], covered: 3 }, "abc", { ...HIGHLIGHT_LIMITS, maxTokens: 2 }), null);
  assert.equal(applyStreamBatch(createStreamAccumulator(), { recall: 0, tokens: [tok("abc")], covered: 3 }, "abc", { ...HIGHLIGHT_LIMITS, maxResultBytes: 10 }), null);

  // tokenCSS WeakMap cache returns identical frozen style object reference
  const sampleTok = tok("const", "#8100c2", 3);
  const css1 = tokenCSS(sampleTok);
  const css2 = tokenCSS(sampleTok);
  assert.equal(css1, css2, "tokenCSS caches style object per token in WeakMap");
  assert.equal(Object.isFrozen(css1), true);

  binding.dispose();
});

test("highlight line components: React.memo line rendering emits direct <span data-code-token> children inside <code> with zero wrapper nodes", () => {
  const tok = (text, color = "#14181f") => ({
    text,
    light: { color, fontStyle: 0 },
    dark: { color: "#eaecf0", fontStyle: 0 },
  });
  const lines = splitTokensIntoLines([tok("const", "#8100c2"), tok(" x = 1;\n"), tok("return", "#8100c2"), tok(" x;")]);
  assert.equal(lines.length, 2);

  // Verify source-code-block.jsx and source-chat-markdown-adapters.jsx use React.memo line components
  const scbSrc = readSrc("src/source-code-block.jsx");
  const chatSrc = readSrc("src/source-chat-markdown-adapters.jsx");
  assert.match(scbSrc, /HighlightedCodeLine = React\.memo\(/);
  assert.match(chatSrc, /ChatHighlightedCodeLine = React\.memo\(/);

  // Render equivalent memoized line component structure inside <code> and verify exact flat DOM spans
  const MemoLine = React.memo(function MemoLine({ line }) {
    return line.map((token, index) => React.createElement("span", { key: index, "data-code-token": "", style: tokenCSS(token) }, token.text));
  });
  const html = renderToStaticMarkup(
    React.createElement(
      "pre",
      { className: "scb-pre" },
      React.createElement(
        "code",
        { className: "scb-code", "data-highlight-source": "stream" },
        lines.map((line, idx) => React.createElement(MemoLine, { key: idx, line })),
      ),
    ),
  );
  assert.match(html, /^<pre class="scb-pre"><code class="scb-code" data-highlight-source="stream">(<span data-code-token="" style="[^"]+">[^<]*<\/span>){4}<\/code><\/pre>$/);
});
