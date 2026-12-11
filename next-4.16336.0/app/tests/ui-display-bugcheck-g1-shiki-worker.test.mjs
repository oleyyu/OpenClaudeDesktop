// D-01 (ui-display-bugcheck-20261210): the Pierre diffs worker pool must initialise on the
// first try. pierre-diffs-worker.mjs used to import LANGUAGE_ALIASES from
// pierre-shiki-stream-worker.mjs, whose top level registers its own WorkerGlobalScope
// "message" handler. Inside the diffs worker that second handler answered the pool's
// `initialize` request with an untyped `{id, tokens: [], error}` reply, the pool deleted the
// init task on it, dropped the real `{type: "success"}` reply, and failed after the 10 s
// init timeout: the first code cards stayed plain text for good and the first Changes pane
// was blank for ~10 s.
//
// The in-process handler tests (active-work-power-shiki-worker.test.mjs) call the handler
// factory directly and cannot see module top-level side effects, so these tests load the
// real worker module inside a worker_threads Worker with a WorkerGlobalScope shim
// (self, addEventListener, postMessage), exactly the way a browser module worker runs it.

import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { Worker as NodeWorker } from "node:worker_threads";
import { createServer } from "vite";
import react from "@vitejs/plugin-react";

import {
  createPierreDiffsWorkerHandler,
  DEFAULT_RENDER_OPTIONS,
  extractThemeNames,
  resolvePierreThemes,
} from "../src/pierre-diffs-worker.mjs";

const APP_DIR = path.resolve(import.meta.dirname, "..");
const DIFFS_WORKER_URL = pathToFileURL(path.join(APP_DIR, "src/pierre-diffs-worker.mjs")).href;
const STREAM_WORKER_URL = pathToFileURL(path.join(APP_DIR, "src/pierre-shiki-stream-worker.mjs")).href;

// Runs inside the worker thread: make the thread look like a dedicated WorkerGlobalScope,
// then import the worker module as the entry point. Messages that arrive before the
// module finished evaluating are held, like a browser module worker's port.
const WORKER_SCOPE_BOOTSTRAP = `
const { parentPort, workerData } = require("node:worker_threads");
class WorkerGlobalScope {}
Object.defineProperty(WorkerGlobalScope, Symbol.hasInstance, { value: (v) => v === globalThis });
globalThis.WorkerGlobalScope = WorkerGlobalScope;
globalThis.self = globalThis;
const listeners = [];
globalThis.addEventListener = (type, fn) => { if (type === "message") listeners.push(fn); };
globalThis.removeEventListener = (type, fn) => {
  const i = listeners.indexOf(fn);
  if (type === "message" && i >= 0) listeners.splice(i, 1);
};
globalThis.postMessage = (msg) => parentPort.postMessage(msg);
let loaded = false;
const held = [];
const deliver = (data) => { for (const fn of [...listeners]) fn({ data }); };
parentPort.on("message", (data) => {
  if (data && data.__scopeProbe === "listeners") {
    parentPort.postMessage({ __scopeProbe: "listeners", count: listeners.length });
    return;
  }
  if (loaded) deliver(data);
  else held.push(data);
});
import(workerData.entry).then(
  () => {
    loaded = true;
    parentPort.postMessage({ __scopeProbe: "loaded", count: listeners.length });
    for (const data of held.splice(0)) deliver(data);
  },
  (error) => parentPort.postMessage({ __scopeProbe: "load-failed", error: String(error && error.stack || error) }),
);
`;

// Browser-Worker-shaped adapter around a worker_threads Worker (what the pool's workerFactory returns).
function spawnScopeWorker(entry) {
  const nodeWorker = new NodeWorker(WORKER_SCOPE_BOOTSTRAP, { eval: true, workerData: { entry } });
  const received = [];
  const probes = [];
  const probeWaiters = [];
  const messageListeners = new Set();
  const errorListeners = new Set();
  let terminated = false;
  nodeWorker.on("message", (data) => {
    if (data && typeof data === "object" && "__scopeProbe" in data) {
      probes.push(data);
      for (const waiter of probeWaiters.splice(0)) waiter();
      return;
    }
    received.push(data);
    for (const fn of [...messageListeners]) fn({ data });
  });
  nodeWorker.on("error", (error) => {
    for (const fn of [...errorListeners]) fn({ error, message: String(error?.message ?? error) });
  });
  const waitForProbe = async (kind, timeoutMs = 20_000) => {
    const deadline = Date.now() + timeoutMs;
    while (true) {
      const hit = probes.find((p) => p.__scopeProbe === kind || p.__scopeProbe === "load-failed");
      if (hit) {
        if (hit.__scopeProbe === "load-failed") throw new Error(`worker module failed to load: ${hit.error}`);
        probes.splice(probes.indexOf(hit), 1);
        return hit;
      }
      const left = deadline - Date.now();
      if (left <= 0) throw new Error(`timed out waiting for worker probe ${kind}`);
      await new Promise((resolve) => {
        const timer = setTimeout(resolve, left);
        probeWaiters.push(() => {
          clearTimeout(timer);
          resolve();
        });
      });
    }
  };
  return {
    received,
    get terminated() {
      return terminated;
    },
    waitForLoaded: () => waitForProbe("loaded"),
    async listenerCount() {
      nodeWorker.postMessage({ __scopeProbe: "listeners" });
      return (await waitForProbe("listeners")).count;
    },
    postMessage(msg) {
      if (terminated) throw new Error("Cannot postMessage to terminated Worker");
      nodeWorker.postMessage(msg);
    },
    addEventListener(type, fn) {
      if (type === "message") messageListeners.add(fn);
      if (type === "error") errorListeners.add(fn);
    },
    removeEventListener(type, fn) {
      if (type === "message") messageListeners.delete(fn);
      if (type === "error") errorListeners.delete(fn);
    },
    terminate() {
      if (terminated) return;
      terminated = true;
      messageListeners.clear();
      errorListeners.clear();
      return nodeWorker.terminate();
    },
  };
}

function createManualTimerClock() {
  let now = 0;
  let nextId = 1;
  const timers = new Map();
  return {
    setTimer(fn, delayMs) {
      const id = nextId++;
      timers.set(id, { fn, dueAt: now + Math.max(0, Number(delayMs) || 0) });
      return id;
    },
    clearTimer(id) {
      timers.delete(id);
    },
    advance(ms) {
      const target = now + ms;
      while (true) {
        let earliest = null;
        for (const [id, entry] of timers) {
          if (entry.dueAt <= target && (!earliest || entry.dueAt < earliest[1].dueAt)) earliest = [id, entry];
        }
        if (!earliest) break;
        now = earliest[1].dueAt;
        timers.delete(earliest[0]);
        earliest[1].fn();
      }
      now = target;
    },
  };
}

const waitFor = async (predicate, timeoutMs, label) => {
  const deadline = Date.now() + timeoutMs;
  while (!predicate()) {
    if (Date.now() > deadline) throw new Error(`timed out after ${timeoutMs}ms waiting for ${label}`);
    await new Promise((r) => setTimeout(r, 10));
  }
};

const flush = async (rounds = 20) => {
  for (let i = 0; i < rounds; i += 1) await new Promise((r) => setImmediate(r));
};

const SAMPLE_FILE = Object.freeze({
  name: "src/answer.ts",
  lang: "ts",
  contents: "export const answer: number = 42; // the answer\n",
  cacheKey: "d01:file:answer",
});

function recordingInstance() {
  const calls = { success: [], error: [] };
  return {
    calls,
    onHighlightSuccess(file, result, options) {
      calls.success.push({ file, result, options });
    },
    onHighlightError(error) {
      calls.error.push(error);
    },
  };
}

let viteServer;
let PoolMod;

before(async () => {
  viteServer = await createServer({
    configFile: false,
    root: APP_DIR,
    plugins: [react()],
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    appType: "custom",
    logLevel: "error",
  });
  PoolMod = await viteServer.ssrLoadModule("/src/pierre-worker-pool.jsx");
});

after(async () => {
  await viteServer?.close();
});

test("D-01 a) the diffs worker module, run as a worker entry, registers exactly one message handler and answers initialize once, typed", async () => {
  const worker = spawnScopeWorker(DIFFS_WORKER_URL);
  try {
    await worker.waitForLoaded();
    assert.equal(
      await worker.listenerCount(),
      1,
      "pierre-diffs-worker.mjs must not pull in another module's WorkerGlobalScope message handler",
    );

    const renderOptions = { ...DEFAULT_RENDER_OPTIONS };
    const resolvedThemes = await resolvePierreThemes(extractThemeNames(renderOptions.theme));

    worker.postMessage({
      type: "initialize",
      id: "req_init",
      renderOptions,
      preferredHighlighter: "shiki-js",
      resolvedThemes,
      resolvedLanguages: [],
    });
    await waitFor(() => worker.received.some((m) => m?.id === "req_init" && m?.type), 15_000, "initialize reply");
    await new Promise((r) => setTimeout(r, 150));
    const replies = worker.received.filter((m) => m?.id === "req_init");
    assert.equal(replies.length, 1, `exactly one reply to initialize, got ${JSON.stringify(replies)}`);
    assert.equal(replies[0].type, "success");
    assert.equal(replies[0].requestType, "initialize");
  } finally {
    await worker.terminate();
  }
});

test("D-01 b) the stream worker still self-registers when it is the worker entry (the split must not break chat streaming)", async () => {
  const worker = spawnScopeWorker(STREAM_WORKER_URL);
  try {
    await worker.waitForLoaded();
    assert.equal(await worker.listenerCount(), 1);
    await waitFor(() => worker.received.some((m) => m?.kind === "ready"), 15_000, "stream worker ready");
  } finally {
    await worker.terminate();
  }
});

test("D-01 c) pool + real diffs worker module in a worker scope: first highlight initialises the pool and colours the file well inside the init timeout", async () => {
  const spawned = [];
  const pool = PoolMod.createPierreWorkerPool({
    poolOptions: {
      // Far below the 10 s default: a pool that only recovers through the timeout fails here.
      workerInitializationTimeout: 8_000,
      workerFactory: () => {
        const w = spawnScopeWorker(DIFFS_WORKER_URL);
        spawned.push(w);
        return w;
      },
    },
  });
  const instance = recordingInstance();
  const started = Date.now();
  try {
    pool.highlightFileAST(instance, SAMPLE_FILE);
    await waitFor(
      () => instance.calls.success.length > 0 || instance.calls.error.length > 0 || pool.workersFailed,
      12_000,
      "first highlight result",
    );
    assert.deepEqual(instance.calls.error, [], "no highlight error");
    assert.equal(pool.workersFailed, false, "pool must not be marked failed");
    assert.equal(pool.isWorkingPool(), true);
    assert.equal(pool.isInitialized(), true, "pool initialised on the first try");
    assert.equal(spawned.length, 1, "one worker, no respawn after a failed init");
    assert.ok(Date.now() - started < 8_000, `highlight arrived after ${Date.now() - started}ms`);
    const { result } = instance.calls.success[0];
    assert.ok(Array.isArray(result.code) && result.code.length > 0, "highlighted AST returned");
    const lightColours = new Set(
      [...JSON.stringify(result.code).matchAll(/--diffs-token-light:(#[0-9A-Fa-f]+)/g)].map((m) => m[1]),
    );
    assert.ok(lightColours.size >= 3, `AST carries real token colours, got ${[...lightColours]}`);
    const initReplies = spawned[0].received.filter((m) => m?.requestType === "initialize" || ("tokens" in (m ?? {})));
    assert.ok(
      initReplies.every((m) => m.type === "success"),
      `no untyped foreign replies from the worker: ${JSON.stringify(initReplies.map((m) => Object.keys(m)))}`,
    );
  } finally {
    pool.terminate();
    await Promise.all(spawned.map((w) => w.terminate()));
  }
});

// A worker whose scope also holds a foreign handler (the pre-fix diffs worker): for every
// request it first sends the stream worker's `{kind: "ready"}` boot ping and an untyped
// `{id, tokens: [], error}` reply, then the real diffs-protocol reply.
function createDoubleHandlerWorker() {
  const listeners = new Set();
  let terminated = false;
  let handler = null;
  const emit = (data) => {
    if (terminated) return;
    for (const fn of [...listeners]) fn({ data });
  };
  let sentReady = false;
  return {
    get terminated() {
      return terminated;
    },
    postMessage(msg) {
      if (terminated) throw new Error("terminated");
      queueMicrotask(() => {
        if (terminated) return;
        if (!sentReady) {
          sentReady = true;
          emit({ kind: "ready", evalMs: 1, wasmMs: 0, highlighterMs: 1 });
        }
        if (msg && typeof msg === "object" && !("kind" in msg)) {
          emit({ id: msg.id, tokens: [], theme: msg.theme, error: `theme "${msg.theme}" not loaded and no registration sent` });
        }
        handler ??= createPierreDiffsWorkerHandler(emit);
        handler.onMessage(msg);
      });
    },
    addEventListener(type, fn) {
      if (type === "message") listeners.add(fn);
    },
    removeEventListener(type, fn) {
      if (type === "message") listeners.delete(fn);
    },
    terminate() {
      terminated = true;
      handler?.dispose?.();
      listeners.clear();
    },
  };
}

test("D-01 d) pool ignores untyped replies that share a task id: the init task survives and the typed success lands", async () => {
  const clock = createManualTimerClock();
  const pool = PoolMod.createPierreWorkerPool({
    poolOptions: {
      setTimer: clock.setTimer,
      clearTimer: clock.clearTimer,
      workerFactory: () => createDoubleHandlerWorker(),
    },
  });
  const instance = recordingInstance();
  try {
    pool.highlightFileAST(instance, SAMPLE_FILE);
    await waitFor(() => instance.calls.success.length > 0 || pool.workersFailed, 10_000, "highlight without timeout");
    assert.equal(pool.workersFailed, false);
    assert.equal(pool.isInitialized(), true);
    assert.equal(instance.calls.success.length, 1);
    assert.deepEqual(instance.calls.error, []);
  } finally {
    pool.terminate();
  }
});

test("D-01 e) when init does time out, queued code cards are told and theme subscribers re-render onto the main-thread path", async () => {
  const clock = createManualTimerClock();
  const silent = {
    terminated: false,
    postMessage() {},
    addEventListener() {},
    removeEventListener() {},
    terminate() {
      this.terminated = true;
    },
  };
  const pool = PoolMod.createPierreWorkerPool({
    poolOptions: {
      setTimer: clock.setTimer,
      clearTimer: clock.clearTimer,
      workerFactory: () => silent,
    },
  });
  const instance = recordingInstance();
  let themeChanges = 0;
  let workingDuringThemeChange = null;
  const subscriber = {
    onThemeChange() {
      themeChanges += 1;
      workingDuringThemeChange = pool.isWorkingPool();
    },
  };
  pool.subscribeToThemeChanges(subscriber);
  try {
    pool.highlightFileAST(instance, SAMPLE_FILE);
    await waitFor(() => pool.workers.length === 1, 10_000, "worker spawn");
    await flush();
    assert.equal(pool.workersFailed, false);
    assert.equal(instance.calls.error.length, 0);

    clock.advance(10_000);
    await flush();

    assert.equal(pool.workersFailed, true, "init timed out");
    assert.equal(pool.isWorkingPool(), false);
    assert.equal(silent.terminated, true);
    assert.equal(instance.calls.error.length, 1, "the waiting code card got an error callback instead of silence");
    assert.match(String(instance.calls.error[0]?.message ?? instance.calls.error[0]), /timed out/);
    assert.equal(themeChanges, 1, "subscribers re-render once so they take the main-thread highlighter");
    assert.equal(workingDuringThemeChange, false, "the re-render sees the pool as not working");
    assert.equal(pool.queuedTasks.length, 0);
  } finally {
    pool.unsubscribeToThemeChanges?.(subscriber);
    pool.terminate();
  }
});
