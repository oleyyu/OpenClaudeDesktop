import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import React, { useContext } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";
import react from "@vitejs/plugin-react";
import tsGrammar from "@shikijs/langs/typescript";
import rustGrammar from "@shikijs/langs/rust";

import { createPierreStreamWorkerHandler } from "../src/pierre-shiki-stream-worker.mjs";
import { createPierreDiffsWorkerHandler } from "../src/pierre-diffs-worker.mjs";
import { C as parseDiffFromPatch } from "../src/generated/transcript-rows/rows-c19cfecfb-DUAekdaq.mjs";
import { lightTheme, darkTheme } from "../src/highlight-themes.mjs";

const APP_DIR = path.resolve(import.meta.dirname, "..");

const TEST_LIGHT_THEME = Object.freeze({
  ...structuredClone(lightTheme),
  name: "test-custom-light",
});
const TEST_DARK_THEME = Object.freeze({
  ...structuredClone(darkTheme),
  name: "test-custom-dark",
});

function createManualTimerClock() {
  let now = 0;
  let nextId = 1;
  const timers = new Map();

  return {
    get size() {
      return timers.size;
    },
    setTimer(fn, delayMs) {
      const id = nextId++;
      timers.set(id, { fn, dueAt: now + Math.max(0, Number(delayMs) || 0), delayMs });
      return id;
    },
    clearTimer(id) {
      timers.delete(id);
    },
    advance(ms) {
      const target = now + ms;
      while (true) {
        let earliestId = null;
        let earliestEntry = null;
        for (const [id, entry] of timers.entries()) {
          if (entry.dueAt <= target && (!earliestEntry || entry.dueAt < earliestEntry.dueAt)) {
            earliestId = id;
            earliestEntry = entry;
          }
        }
        if (!earliestEntry) break;
        now = earliestEntry.dueAt;
        timers.delete(earliestId);
        earliestEntry.fn();
      }
      now = target;
    },
  };
}

function createInMemoryWorkerPair(createHandler) {
  const listeners = { message: new Set(), error: new Set() };
  const inboundMessages = [];
  const outboundMessages = [];
  let terminated = false;
  let handler = null;

  const emitToMain = (payload) => {
    if (terminated) return;
    outboundMessages.push(payload);
    const event = { data: payload };
    for (const fn of [...listeners.message]) fn(event);
  };

  // Defer handler startup by a microtask just like an async browser module Worker,
  // so main-thread addEventListener("message", ...) attaches before "ready" arrives.
  queueMicrotask(() => {
    if (!terminated && !handler) {
      handler = createHandler(emitToMain);
    }
  });

  const worker = {
    inboundMessages,
    outboundMessages,
    get terminated() {
      return terminated;
    },
    postMessage(msg) {
      if (terminated) throw new Error("Cannot postMessage to terminated Worker");
      inboundMessages.push(msg);
      queueMicrotask(() => {
        if (terminated) return;
        handler ??= createHandler(emitToMain);
        handler.onMessage(msg);
      });
    },
    addEventListener(type, fn) {
      listeners[type]?.add(fn);
    },
    removeEventListener(type, fn) {
      listeners[type]?.delete(fn);
    },
    terminate() {
      if (terminated) return;
      terminated = true;
      handler?.dispose?.();
      handler = null;
      listeners.message.clear();
      listeners.error.clear();
    },
  };

  return worker;
}

function reconstructStreamTokens(batches) {
  const tokens = [];
  for (const batch of batches) {
    if (batch.recall > 0) {
      tokens.splice(Math.max(0, tokens.length - batch.recall), batch.recall);
    }
    tokens.push(...batch.tokens);
  }
  return tokens;
}

function collectHastText(node) {
  if (!node) return "";
  if (node.type === "text") return node.value ?? "";
  if (Array.isArray(node.children)) return node.children.map(collectHastText).join("");
  return "";
}

let viteServer;
let AdaptersMod;
let PoolMod;
let CtxV4Pool;
let CtxV3Pool;
let CtxV4Lazy;
let CtxV3Lazy;

before(async () => {
  viteServer = await createServer({
    configFile: false,
    root: APP_DIR,
    plugins: [react()],
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    appType: "custom",
    logLevel: "error",
  });
  // Verify pierre-worker-pool.jsx and all 4 worker contexts evaluate cleanly in pure Node SSR with NO document global!
  PoolMod = await viteServer.ssrLoadModule("/src/pierre-worker-pool.jsx");
  CtxV4Pool = await viteServer.ssrLoadModule("/src/generated/cds-core/c4c0784b6.mjs");
  CtxV3Pool = await viteServer.ssrLoadModule("/src/generated/transcript-rows/rows-c4c0784b6-CCx7qaGJ.mjs");
  CtxV4Lazy = await viteServer.ssrLoadModule("/src/generated/cds-core/ca7b95e24.mjs");
  CtxV3Lazy = await viteServer.ssrLoadModule("/src/generated/transcript-rows/rows-c26fb8b6b-B7Friu61.mjs");

  // source-transcript-rows-adapters.jsx imports generated/proposal-group (vendor-markdown creates an <i> element at eval).
  globalThis.document ??= {
    cookie: "",
    visibilityState: "visible",
    documentElement: {
      dataset: {},
      classList: { add() {}, remove() {}, contains: () => false },
      hasAttribute: () => false,
      getAttribute: () => null,
      setAttribute() {},
      toggleAttribute() {},
    },
    head: { appendChild() {} },
    body: { appendChild() {} },
    querySelector: () => null,
    addEventListener() {},
    removeEventListener() {},
    createElement(tag) {
      return {
        tagName: String(tag).toUpperCase(),
        style: {},
        dataset: {},
        relList: { supports: () => false },
        setAttribute() {},
        getAttribute: () => null,
        hasAttribute: () => false,
        appendChild(c) { return c; },
        addEventListener() {},
        removeEventListener() {},
        innerHTML: "",
        textContent: "",
      };
    },
  };
  AdaptersMod = await viteServer.ssrLoadModule("/src/source-transcript-rows-adapters.jsx");
});

after(async () => {
  await viteServer?.close();
});

// ---------------------------------------------------------------------------
// 1. pierre-shiki-stream-worker.mjs protocol
// ---------------------------------------------------------------------------

test("1) pierre-shiki-stream-worker.mjs: emits ready, highlights incremental multi-line stream chunks with themeRegistrations & langRegistration, computes exact recall, and cleans up closed streams", async () => {
  const emitted = [];
  const handler = createPierreStreamWorkerHandler((msg) => emitted.push(msg));

  // Immediately emits { kind: "ready" } on startup with zero WASM overhead.
  assert.equal(emitted.length, 1);
  assert.equal(emitted[0].kind, "ready");
  assert.equal(emitted[0].wasmMs, 0);
  assert.equal(handler.getActiveStreamCount(), 0);

  const themes = { light: TEST_LIGHT_THEME.name, dark: TEST_DARK_THEME.name };

  // Chunk 1: partial open line (no newline yet) with dynamic themeRegistrations + langRegistration (Rust).
  const chunk1 = "pub fn compute(x: i32)";
  await handler.onMessage({
    kind: "stream",
    streamId: 101,
    text: chunk1,
    lang: "rust",
    themes,
    themeRegistrations: [TEST_LIGHT_THEME, TEST_DARK_THEME],
    langRegistration: rustGrammar,
  });

  assert.equal(handler.getActiveStreamCount(), 1);
  assert.equal(emitted.length, 2);
  const batch1 = emitted[1];
  assert.equal(batch1.kind, "stream");
  assert.equal(batch1.streamId, 101);
  assert.equal(batch1.recall, 0, "first partial line has recall 0");
  assert.equal(batch1.plain, undefined, "registered grammar highlights as non-plain");
  assert.ok(batch1.themes.includes(TEST_LIGHT_THEME.name) && batch1.themes.includes(TEST_DARK_THEME.name));
  assert.ok(batch1.tokens.length >= 3, "partial Rust signature produces multiple syntax tokens");
  assert.equal(batch1.tokens.map((t) => t.content).join(""), chunk1);

  // Verify dual-theme CSS variables / token styling are populated by @shikijs/core JS regex engine.
  const keywordTok = batch1.tokens.find((t) => t.content.includes("pub") || t.content.includes("fn"));
  assert.ok(keywordTok, "expected Rust keyword token");
  assert.ok(
    keywordTok.htmlStyle && Object.keys(keywordTok.htmlStyle).some((k) => k.includes("--diffs-token-") || k === "color"),
    "expected dual-theme CSS variable style on keyword token",
  );

  // Chunk 2: completes line 1, adds a block-comment opening line, and leaves line 3 partially open.
  // Subsequent chunks omit themeRegistrations & langRegistration (already loaded).
  const chunk2 = " -> i32 {\n  /* multi-line\n     comment ";
  await handler.onMessage({
    kind: "stream",
    streamId: 101,
    text: chunk2,
    lang: "rust",
    themes,
  });

  assert.equal(emitted.length, 3);
  const batch2 = emitted[2];
  assert.equal(batch2.recall, batch1.tokens.length, "chunk 2 recalls exact provisional open-line token count from chunk 1");

  // Chunk 3: closes the multi-line block comment (testing preserved grammarState!) and finishes the function.
  const chunk3 = "still comment */\n  x + 1\n}\n";
  await handler.onMessage({
    kind: "stream",
    streamId: 101,
    text: chunk3,
    lang: "rust",
    themes,
  });

  assert.equal(emitted.length, 4);
  const batch3 = emitted[3];
  assert.ok(batch3.recall > 0, "chunk 3 recalls provisional tokens from open comment line");

  // Applying recall across all 3 batches reconstructs the exact full source text character-for-character!
  const finalTokens = reconstructStreamTokens([batch1, batch2, batch3]);
  assert.equal(finalTokens.map((t) => t.content).join(""), chunk1 + chunk2 + chunk3);

  // Verify grammarState carried the multi-line /* ... */ comment into chunk 3 so "still comment */" got comment color!
  const commentOpening = batch2.tokens.find((t) => t.content.includes("/*"));
  const commentContinuation = batch3.tokens.find((t) => t.content.includes("still comment"));
  assert.ok(commentOpening && commentContinuation, "expected comment tokens across chunk boundary");
  assert.deepEqual(
    commentContinuation.htmlStyle,
    commentOpening.htmlStyle,
    "preserved grammarState styles multi-line comment continuation identically across chunks",
  );

  // Closing the stream removes per-stream session memory cleanly.
  await handler.onMessage({
    kind: "stream",
    streamId: 101,
    text: "",
    lang: "rust",
    themes,
    close: true,
  });
  assert.equal(handler.getActiveStreamCount(), 0);
  assert.equal(handler.hasStream(101), false);

  // Also test { kind: "close", streamId } cleanup and unknown language plain fallback.
  await handler.onMessage({
    kind: "stream",
    streamId: 102,
    text: "hello plain unknown\n",
    lang: "nonexistent-dsl-xyz",
    themes,
  });
  assert.equal(emitted.at(-1).plain, true, "unknown language without registration marks batch plain: true");
  assert.equal(handler.getActiveStreamCount(), 1);
  await handler.onMessage({ kind: "close", streamId: 102 });
  assert.equal(handler.getActiveStreamCount(), 0);

  handler.dispose();
});

// ---------------------------------------------------------------------------
// 2. createHighlightWorker() idle-reaping proxy
// ---------------------------------------------------------------------------

test("2) createHighlightWorker() proxy: returns null when Worker is undefined (SSR safe), spawns <= 1 worker, reaps after idleMs, and seamlessly respawns + replays registrations", async () => {
  const { createHighlightWorker, HIGHLIGHT_WORKER_IDLE_MS } = AdaptersMod;
  assert.equal(HIGHLIGHT_WORKER_IDLE_MS, 60_000);

  // SSR safety: when globalThis.Worker is undefined, default createHighlightWorker() returns null cleanly.
  const prevWorker = globalThis.Worker;
  delete globalThis.Worker;
  try {
    const ssrResult = await createHighlightWorker();
    assert.equal(ssrResult, null, "createHighlightWorker() must return null in Node SSR when Worker is undefined");
  } finally {
    if (prevWorker !== undefined) globalThis.Worker = prevWorker;
  }

  // Browser / configurable seam test with deterministic timer clock and in-memory real stream worker handler!
  const clock = createManualTimerClock();
  const spawnedWorkers = [];
  const liveWorkerCount = () => spawnedWorkers.filter((w) => !w.terminated).length;

  const proxy = await createHighlightWorker({
    idleMs: 60_000,
    setTimer: clock.setTimer,
    clearTimer: clock.clearTimer,
    createWorker: () => {
      const w = createInMemoryWorkerPair(createPierreStreamWorkerHandler);
      spawnedWorkers.push(w);
      return w;
    },
  });
  assert.ok(proxy);

  const received = [];
  proxy.addEventListener("message", (event) => {
    received.push(event.data);
  });

  // Zero eager OS threads before first stream message, yet synthetic "ready" arrives on microtask so Mc cancels boot timers!
  await Promise.resolve();
  assert.equal(spawnedWorkers.length, 0, "0 workers spawned before first postMessage");
  assert.equal(received.some((m) => m?.kind === "ready"), true, "proxy emits ready handshake");

  const themes = { light: TEST_LIGHT_THEME.name, dark: TEST_DARK_THEME.name };

  // Stream 1 sends themeRegistrations + langRegistration (TypeScript).
  proxy.postMessage({
    kind: "stream",
    streamId: 1,
    text: "const alpha: number = 42;\n",
    lang: "ts",
    themes,
    themeRegistrations: [TEST_LIGHT_THEME, TEST_DARK_THEME],
    langRegistration: tsGrammar,
  });

  assert.equal(spawnedWorkers.length, 1, "lazily spawns 1 worker on first stream message");
  assert.equal(liveWorkerCount(), 1, "at most 1 live worker");

  // Concurrent second stream reuses the exact same single worker!
  proxy.postMessage({
    kind: "stream",
    streamId: 2,
    text: "export type ID = string;\n",
    lang: "ts",
    themes,
  });
  assert.equal(spawnedWorkers.length, 1, "second concurrent stream reuses the single worker");
  assert.equal(liveWorkerCount(), 1);

  // Wait for async tokenization batches to flush.
  await new Promise((r) => setTimeout(r, 30));
  const stream1Batch = received.find((m) => m?.kind === "stream" && m.streamId === 1);
  const stream2Batch = received.find((m) => m?.kind === "stream" && m.streamId === 2);
  assert.ok(stream1Batch && !stream1Batch.error && !stream1Batch.plain);
  assert.ok(stream2Batch && !stream2Batch.error && !stream2Batch.plain);
  assert.equal(stream1Batch.tokens.map((t) => t.content).join(""), "const alpha: number = 42;\n");

  // Close both streams.
  proxy.postMessage({ kind: "stream", streamId: 1, text: "", lang: "ts", themes, close: true });
  proxy.postMessage({ kind: "stream", streamId: 2, text: "", lang: "ts", themes, close: true });

  // Before 60,000ms idle timeout, the single worker remains alive.
  clock.advance(59_999);
  assert.equal(liveWorkerCount(), 1, "worker stays alive before idleMs expires");
  assert.equal(proxy.isWorkerAlive, true);

  // At 60,000ms of idle, the underlying worker thread is terminated (0 live threads)!
  clock.advance(1);
  assert.equal(liveWorkerCount(), 0, "underlying worker is reaped at 60,000ms idle");
  assert.equal(spawnedWorkers[0].terminated, true);
  assert.equal(proxy.isWorkerAlive, false);

  // Late close message on an already-reaped worker must NOT respawn a worker!
  proxy.postMessage({ kind: "stream", streamId: 2, text: "", lang: "ts", themes, close: true });
  assert.equal(spawnedWorkers.length, 1, "close on reaped worker must not respawn");
  assert.equal(liveWorkerCount(), 0);

  // Stream 3 arrives AFTER idle reap WITHOUT themeRegistrations or langRegistration
  // (matching rows-shared-10's client behavior where Al/jl remember sending them prior to reap!).
  // Proxy must transparently respawn 1 worker, replay cached registrations, and highlight!
  proxy.postMessage({
    kind: "stream",
    streamId: 3,
    text: "function respawned(flag: boolean) { return !flag; }\n",
    lang: "ts",
    themes,
  });

  assert.equal(spawnedWorkers.length, 2, "respawns a fresh worker on post-reap stream");
  assert.equal(liveWorkerCount(), 1, "still strictly 1 live worker");

  await new Promise((r) => setTimeout(r, 30));
  const stream3Batch = received.find((m) => m?.kind === "stream" && m.streamId === 3);
  assert.ok(stream3Batch, "received highlighted batch from respawned worker");
  assert.equal(stream3Batch.error, undefined, "replayed themeRegistrations prevented missing-theme error");
  assert.equal(stream3Batch.plain, undefined, "replayed langRegistration highlighted TypeScript tokens");
  assert.equal(
    stream3Batch.tokens.map((t) => t.content).join(""),
    "function respawned(flag: boolean) { return !flag; }\n",
  );
  proxy.postMessage({ kind: "stream", streamId: 3, text: "", lang: "ts", themes, close: true });

  // Open unclosed stream pausing >60s mid-stream MUST NOT reap the worker or lose recall / grammarState!
  const stream21Batches = [];
  proxy.postMessage({
    kind: "stream",
    streamId: 21,
    text: "const banner = `multi-line\nstill inside template ",
    lang: "ts",
    themes,
  });
  await new Promise((r) => setTimeout(r, 30));
  for (const m of received) {
    if (m?.kind === "stream" && m.streamId === 21 && !stream21Batches.includes(m)) stream21Batches.push(m);
  }
  assert.equal(stream21Batches.length, 1, "received chunk 1 batch for open stream 21");

  // Pause 120,000ms (2x idleMs) while stream 21 is still open (no close message sent yet):
  clock.advance(120_000);
  assert.equal(liveWorkerCount(), 1, "worker MUST stay alive during >60s mid-stream pause while stream is open");
  assert.equal(spawnedWorkers.length, 2, "no mid-stream worker termination/respawn");

  // Send chunk 2 completing the open template literal line and following code:
  proxy.postMessage({
    kind: "stream",
    streamId: 21,
    text: "literal ${1 + 2}`;\nexport const done: boolean = true;\n",
    lang: "ts",
    themes,
  });
  await new Promise((r) => setTimeout(r, 30));
  for (const m of received) {
    if (m?.kind === "stream" && m.streamId === 21 && !stream21Batches.includes(m)) stream21Batches.push(m);
  }
  assert.equal(stream21Batches.length, 2, "received chunk 2 batch after >60s pause");
  assert.ok(stream21Batches[1].recall > 0, "open-line recall preserved across >60s pause");
  const stream21Reconstructed = reconstructStreamTokens(stream21Batches)
    .map((t) => t.content)
    .join("");
  assert.equal(
    stream21Reconstructed,
    "const banner = `multi-line\nstill inside template literal ${1 + 2}`;\nexport const done: boolean = true;\n",
    "reconstructed multi-line tokens after >60s mid-stream pause match source 1:1 with zero duplicate tokens",
  );

  // Once stream 21 closes, advancing 60,000ms reaps the worker cleanly:
  proxy.postMessage({ kind: "stream", streamId: 21, text: "", lang: "ts", themes, close: true });
  clock.advance(59_999);
  assert.equal(liveWorkerCount(), 1, "worker alive at 59,999ms after stream close");
  clock.advance(1);
  assert.equal(liveWorkerCount(), 0, "worker reaped 60,000ms after final active stream closed");

  // Duplicate themeRegistrations edge case on respawn: passing [TEST_LIGHT_THEME, TEST_LIGHT_THEME]
  // while TEST_DARK_THEME is only in cachedThemes must still replay TEST_DARK_THEME!
  proxy.postMessage({
    kind: "stream",
    streamId: 22,
    text: "let partialOpen = ",
    lang: "ts",
    themes,
    themeRegistrations: [TEST_LIGHT_THEME, TEST_LIGHT_THEME],
  });
  await new Promise((r) => setTimeout(r, 30));
  const stream22Chunk1 = received.find((m) => m?.kind === "stream" && m.streamId === 22 && !m.restart);
  assert.ok(stream22Chunk1 && !stream22Chunk1.error, "replayed cached dark theme even when themeRegistrations had duplicates");

  // Forced pagehide reap (reapNow) while stream 22 is open: next non-close chunk for stream 22
  // emits restart: "worker_reaped" rather than silently starting a corrupt recall: 0 session!
  proxy.reapNow();
  assert.equal(liveWorkerCount(), 0, "reapNow terminates worker immediately");
  proxy.postMessage({
    kind: "stream",
    streamId: 22,
    text: "123;\n",
    lang: "ts",
    themes,
  });
  await Promise.resolve();
  const stream22Restart = received.find((m) => m?.kind === "stream" && m.streamId === 22 && m.restart);
  assert.ok(stream22Restart, "force-reaped active stream receives restart signal on next chunk");
  assert.equal(stream22Restart.restart, "worker_reaped");
  assert.equal(stream22Restart.recall, 0);
  assert.deepEqual(stream22Restart.tokens, []);

  proxy.terminate();
  assert.equal(liveWorkerCount(), 0);
});

// ---------------------------------------------------------------------------
// 3. pierre-diffs-worker.mjs & pierre-worker-pool.jsx pool manager + provider
// ---------------------------------------------------------------------------

test("3) pierre-diffs-worker.mjs & pierre-worker-pool.jsx: poolSize === 1, 0-worker lazy boot, O(1) cross-instance AST cache hit, and 60s idle reap + seamless respawn retaining AST cache", async () => {
  const {
    createPierreWorkerPool,
    PierreWorkerPoolProvider,
    IDLE_REAP_MS,
    DEFAULT_AST_LRU_CACHE_SIZE,
  } = PoolMod;

  assert.equal(IDLE_REAP_MS, 60_000);
  assert.ok(DEFAULT_AST_LRU_CACHE_SIZE >= 100);

  // SSR safety: without globalThis.Worker and without custom workerFactory, isWorkingPool() is false.
  const prevWorker = globalThis.Worker;
  delete globalThis.Worker;
  try {
    const ssrPool = createPierreWorkerPool();
    assert.equal(ssrPool.isWorkingPool(), false, "SSR pool without Worker returns isWorkingPool() === false");
    assert.equal(ssrPool.getStats().totalWorkers, 0);
  } finally {
    if (prevWorker !== undefined) globalThis.Worker = prevWorker;
  }

  // Create pool backed by in-memory pierre-diffs-worker handler and manual 60s timer clock.
  const clock = createManualTimerClock();
  const spawnedWorkers = [];
  const liveWorkers = () => spawnedWorkers.filter((w) => !w.terminated);

  const pool = createPierreWorkerPool({
    poolOptions: {
      poolSize: 8, // Even if caller asks for 8, LazyPierreWorkerPoolManager strictly enforces poolSize === 1!
      idleReapMs: 60_000,
      setTimer: clock.setTimer,
      clearTimer: clock.clearTimer,
      totalASTLRUCacheSize: 128,
      workerFactory: () => {
        const w = createInMemoryWorkerPair(createPierreDiffsWorkerHandler);
        spawnedWorkers.push(w);
        return w;
      },
    },
  });

  // Verify strict single-worker cap & zero eager spawn!
  assert.equal(pool.poolSize, 1);
  assert.equal(pool.options.poolSize, 1);
  assert.equal(pool.isWorkingPool(), true);
  assert.equal(pool.getStats().totalWorkers, 0, "0 workers before first diff/file request");
  assert.equal(spawnedWorkers.length, 0);

  // Lazy Me activation & synchronous plain-text AST rendering must NOT spawn a worker!
  pool.noteLazyActivation();
  const sampleFile = {
    name: "src/service.ts",
    lang: "ts",
    contents: "export const answer: number = 42;\n",
    cacheKey: "file:ts:answer-42",
  };
  const plainAst = pool.getPlainFileAST(sampleFile, 0, 10);
  assert.ok(plainAst && Array.isArray(plainAst.code), "getPlainFileAST works synchronously without spawning worker");
  assert.equal(spawnedWorkers.length, 0, "still 0 workers before first syntax highlight cache miss");

  // First file highlight request -> lazily spawns 1 worker, sends initialize + file, populates fileCache.
  let fileSuccess1 = null;
  const fileInstance1 = {
    onHighlightSuccess(file, result, options) {
      fileSuccess1 = { file, result, options };
    },
    onHighlightError(err) {
      throw err;
    },
  };
  pool.highlightFileAST(fileInstance1, sampleFile);
  await new Promise((r) => setTimeout(r, 60));

  assert.equal(spawnedWorkers.length, 1, "spawned exactly 1 worker on first cache miss");
  assert.equal(liveWorkers().length, 1);
  assert.equal(pool.getStats().totalWorkers, 1);
  assert.ok(fileSuccess1, "first file instance received highlighted AST");
  assert.equal(collectHastText({ children: fileSuccess1.result.code }), "export const answer: number = 42;\n");
  assert.ok(fileSuccess1.result.themeStyles.includes("--diffs-dark:") && fileSuccess1.result.themeStyles.includes("--diffs-light:"));
  assert.ok(pool.getFileResultCache(sampleFile), "file AST stored in cross-instance LRU cache");

  // Also highlight a unified diff -> reuses the SAME single worker, populates diffCache!
  const samplePatch = [
    "--- a/src/math.ts",
    "+++ b/src/math.ts",
    "@@ -1,3 +1,3 @@",
    " export function add(a: number, b: number) {",
    "-  return a - b;",
    "+  return a + b;",
    " }",
  ].join("\n");
  const sampleDiff = parseDiffFromPatch(samplePatch, { cacheKey: "diff:ts:math-add" });
  assert.ok(sampleDiff && sampleDiff.cacheKey === "diff:ts:math-add");

  let diffSuccess1 = null;
  const diffInstance1 = {
    onHighlightSuccess(diff, result, options) {
      diffSuccess1 = { diff, result, options };
    },
    onHighlightError(err) {
      throw err;
    },
  };
  pool.highlightDiffAST(diffInstance1, sampleDiff);
  await new Promise((r) => setTimeout(r, 60));

  assert.equal(spawnedWorkers.length, 1, "diff request reuses the single worker (no second worker)");
  assert.ok(diffSuccess1, "first diff instance received highlighted diff AST");
  assert.ok(diffSuccess1.result.code.additionLines.length > 0);
  assert.ok(diffSuccess1.result.code.deletionLines.length > 0);
  assert.ok(pool.getDiffResultCache(sampleDiff), "diff AST stored in cross-instance LRU cache");

  // Cross-instance AST cache hit: repeated identical file & diff send ZERO worker messages!
  const messagesBeforeCacheHit = spawnedWorkers[0].inboundMessages.length;
  let fileSuccess2 = null;
  let diffSuccess2 = null;
  pool.highlightFileAST(
    { onHighlightSuccess: (file, result, options) => { fileSuccess2 = { file, result, options }; } },
    { ...sampleFile },
  );
  pool.highlightDiffAST(
    { onHighlightSuccess: (diff, result, options) => { diffSuccess2 = { diff, result, options }; } },
    { ...sampleDiff },
  );
  await pool.primeFileHighlightCache({ ...sampleFile });
  await pool.primeDiffHighlightCache({ ...sampleDiff });

  assert.ok(fileSuccess2, "second file instance hit cross-instance AST cache synchronously");
  assert.ok(diffSuccess2, "second diff instance hit cross-instance AST cache synchronously");
  assert.equal(fileSuccess2.result, fileSuccess1.result, "exact cached file AST object reused");
  assert.equal(diffSuccess2.result, diffSuccess1.result, "exact cached diff AST object reused");
  assert.equal(
    spawnedWorkers[0].inboundMessages.length,
    messagesBeforeCacheHit,
    "0 worker messages sent on repeated identical file/diff",
  );

  // Advance 59,999ms: worker still alive; at 60,000ms idle: worker terminates while retaining AST caches!
  clock.advance(59_999);
  assert.equal(liveWorkers().length, 1);
  assert.equal(pool.getStats().totalWorkers, 1);

  clock.advance(1);
  assert.equal(liveWorkers().length, 0, "worker terminated after 60s idle");
  assert.equal(spawnedWorkers[0].terminated, true);
  assert.equal(pool.getStats().totalWorkers, 0);
  assert.equal(pool.getStats().idleReapCount, 1);
  assert.equal(pool.isWorkingPool(), true, "isWorkingPool() remains true after idle reap");

  // Retained AST cache hit WHILE worker is reaped -> 0 worker respawns, 0 worker messages!
  assert.equal(pool.getFileResultCache(sampleFile)?.result, fileSuccess1.result);
  assert.equal(pool.getDiffResultCache(sampleDiff)?.result, diffSuccess1.result);
  let postReapCachedHit = null;
  pool.highlightFileAST(
    { onHighlightSuccess: (_f, result) => { postReapCachedHit = result; } },
    { ...sampleFile },
  );
  assert.equal(postReapCachedHit, fileSuccess1.result);
  assert.equal(spawnedWorkers.length, 1, "cached hit after idle reap does NOT wake/respawn the worker");
  assert.equal(liveWorkers().length, 0);

  // Next cache miss after idle reap -> seamlessly respawns 1 worker, re-sends initialize, and retains earlier AST cache!
  const newFileAfterReap = {
    name: "src/lib.rs",
    lang: "rust",
    contents: "pub const VERSION: u32 = 3;\n",
    cacheKey: "file:rust:version-3",
  };
  await pool.primeFileHighlightCache(newFileAfterReap);

  assert.equal(spawnedWorkers.length, 2, "seamlessly respawned 1 worker on next cache miss");
  assert.equal(liveWorkers().length, 1, "still strictly 1 active worker");
  assert.equal(spawnedWorkers[1].inboundMessages[0].type, "initialize", "re-sent initialize options to respawned worker");
  assert.ok(pool.getFileResultCache(newFileAfterReap), "newly highlighted file added to cache");
  assert.equal(
    pool.getFileResultCache(sampleFile)?.result,
    fileSuccess1.result,
    "earlier file AST cache entry is still retained across worker respawn",
  );
  assert.equal(
    pool.getDiffResultCache(sampleDiff)?.result,
    diffSuccess1.result,
    "earlier diff AST cache entry is still retained across worker respawn",
  );

  // Verify <PierreWorkerPoolProvider> provides BOTH v4 and v3 WorkerPoolContext & LazyWorkerContext (Me / o),
  // and main.jsx wraps both <PopoutApp> and <App>.
  let observedContexts = null;
  function ProbeConsumer() {
    observedContexts = {
      poolV4: useContext(CtxV4Pool.t),
      poolV3: useContext(CtxV3Pool.t),
      lazyV4: useContext(CtxV4Lazy.o),
      lazyV3: useContext(CtxV3Lazy.Me),
    };
    return React.createElement("span", null, "ok");
  }
  const html = renderToStaticMarkup(
    React.createElement(PierreWorkerPoolProvider, { pool }, React.createElement(ProbeConsumer)),
  );
  assert.equal(html, "<span>ok</span>");
  assert.equal(observedContexts.poolV4, pool, "provides v4 cds-core WorkerPoolContext");
  assert.equal(observedContexts.poolV3, pool, "provides v3 transcript-rows WorkerPoolContext");
  assert.equal(typeof observedContexts.lazyV4, "function", "provides v4 ca7b95e24 lazy activation callback");
  assert.equal(typeof observedContexts.lazyV3, "function", "provides v3 c26fb8b6b Me lazy activation callback");

  const mainJsx = fs.readFileSync(path.join(APP_DIR, "src/main.jsx"), "utf8");
  assert.match(mainJsx, /import \{ PierreWorkerPoolProvider \} from "\.\/pierre-worker-pool\.jsx";/);
  assert.match(
    mainJsx,
    /<PierreWorkerPoolProvider>\{popoutSession[\s\S]*?<PopoutApp[\s\S]*?<App[\s\S]*?\}<\/PierreWorkerPoolProvider>/,
    "main.jsx wraps both PopoutApp and App in PierreWorkerPoolProvider",
  );

  pool.terminate();
  assert.equal(liveWorkers().length, 0);
  assert.equal(pool.getStats().fileCacheSize, 0);
  assert.equal(pool.getStats().diffCacheSize, 0);
});

// ---------------------------------------------------------------------------
// 4. Vite worker URL bundling & force-reap zombie highlightKey regression tests
// ---------------------------------------------------------------------------

test("4) Vite worker URL bundling transform & force-reap in-flight/queued highlightKey cleanup", async () => {
  // (a) Verify Vite's exact vite:worker-import-meta-url regex matches BOTH worker factories,
  // and Vite's client transformRequest rewrites both worker URLs to ?worker_file&type=module!
  const viteWorkerImportMetaUrlRE =
    /\bnew\s+(?:Worker|SharedWorker)\s*\(\s*(new\s+URL\s*\(\s*('[^']+'|"[^"]+"|`[^`]+`)\s*,\s*import\.meta\.url\s*(?:,\s*)?\))/dg;

  const adaptersSrc = fs.readFileSync(path.join(APP_DIR, "src/source-transcript-rows-adapters.jsx"), "utf8");
  const poolSrc = fs.readFileSync(path.join(APP_DIR, "src/pierre-worker-pool.jsx"), "utf8");

  const adapterMatches = [...adaptersSrc.matchAll(viteWorkerImportMetaUrlRE)];
  const poolMatches = [...poolSrc.matchAll(viteWorkerImportMetaUrlRE)];
  assert.equal(adapterMatches.length, 1, "Vite worker regex matches source-transcript-rows-adapters.jsx");
  assert.match(adapterMatches[0][2], /pierre-shiki-stream-worker\.mjs/);
  assert.equal(poolMatches.length, 1, "Vite worker regex matches pierre-worker-pool.jsx");
  assert.match(poolMatches[0][2], /pierre-diffs-worker\.mjs/);

  const transformedAdapters = await viteServer.transformRequest("/src/source-transcript-rows-adapters.jsx");
  const transformedPool = await viteServer.transformRequest("/src/pierre-worker-pool.jsx");
  assert.ok(transformedAdapters?.code.includes("pierre-shiki-stream-worker.mjs?worker_file&type=module"));
  assert.ok(transformedPool?.code.includes("pierre-diffs-worker.mjs?worker_file&type=module"));

  // (b) Verify reapIdleWorkers({ force: true }) cleans taskByHighlightKey for both active and queued render tasks,
  // so subsequent highlightFileAST / primeFileHighlightCache for the SAME cacheKeys respawn & resolve cleanly!
  const { createPierreWorkerPool } = PoolMod;
  let stallTasks = false;
  const forcePool = createPierreWorkerPool({
    poolOptions: {
      workerFactory: () => {
        const realWorker = createInMemoryWorkerPair(createPierreDiffsWorkerHandler);
        const origPost = realWorker.postMessage.bind(realWorker);
        realWorker.postMessage = (msg) => {
          if (stallTasks && (msg?.type === "file" || msg?.type === "diff")) {
            realWorker.inboundMessages.push(msg);
            return; // Simulate worker stalled mid-task when pagehide / force reap happens
          }
          origPost(msg);
        };
        return realWorker;
      },
    },
  });

  // Initialize worker first so task 1 dispatches immediately into activeTaskById and task 2 stays in queuedTasks.
  await forcePool.initialize();
  stallTasks = true;

  const activeFile = {
    name: "src/active.ts",
    lang: "ts",
    contents: "export const activeTask = 1;\n",
    cacheKey: "file:ts:force-reap-active",
  };
  const queuedFile = {
    name: "src/queued.ts",
    lang: "ts",
    contents: "export const queuedTask = 2;\n",
    cacheKey: "file:ts:force-reap-queued",
  };

  let activeResolvedAfterRestore = null;
  forcePool.highlightFileAST(
    { onHighlightSuccess: (file, result) => { activeResolvedAfterRestore = { file, result }; } },
    activeFile,
  );
  const canceledPrimePromise = forcePool.primeFileHighlightCache(queuedFile);

  // Give resolveLanguagesAndExecuteTask a tick so activeFile is dispatched into activeTaskById and queuedFile is queued.
  await new Promise((r) => setTimeout(r, 25));
  assert.equal(forcePool.activeTaskById.size, 1, "activeFile is in-flight in activeTaskById");
  assert.equal(forcePool.queuedTasks.length, 1, "queuedFile is waiting in queuedTasks");
  assert.equal(forcePool.taskByHighlightKey.size, 2, "both highlight keys tracked while in-flight/queued");

  // Force-reap (as on pagehide) while both active and queued tasks exist!
  const reaped = forcePool.reapIdleWorkers({ force: true });
  assert.equal(reaped, true);
  await assert.rejects(
    canceledPrimePromise,
    (err) => err?.name === "WorkerPoolTaskCanceledError",
    "queued prime promise rejects cleanly with WorkerPoolTaskCanceledError on force reap",
  );
  assert.equal(forcePool.activeTaskById.size, 0, "activeTaskById cleared");
  assert.equal(forcePool.queuedTasks.length, 0, "queuedTasks cleared");
  assert.equal(forcePool.taskByHighlightKey.size, 0, "taskByHighlightKey cleared (zero zombie keys)");
  assert.equal(forcePool.getStats().totalWorkers, 0);

  // Unstall worker and re-request the EXACT SAME cacheKeys: both must respawn a worker and succeed!
  stallTasks = false;
  forcePool.highlightFileAST(
    { onHighlightSuccess: (file, result) => { activeResolvedAfterRestore = { file, result }; } },
    activeFile,
  );
  await forcePool.primeFileHighlightCache(queuedFile);
  await new Promise((r) => setTimeout(r, 40));

  assert.ok(activeResolvedAfterRestore?.result, "previously active cacheKey highlighted cleanly after force reap");
  assert.ok(forcePool.getFileResultCache(activeFile), "previously active cacheKey populated fileCache");
  assert.ok(forcePool.getFileResultCache(queuedFile), "previously queued cacheKey populated fileCache");

  forcePool.terminate();
});
