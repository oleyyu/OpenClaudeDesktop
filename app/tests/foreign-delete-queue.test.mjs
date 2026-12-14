import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { createForeignDeleteQueue } = require("../electron/foreign-delete-queue.cjs");

function fakeClient(requestImpl) {
  const calls = [];
  const client = {
    disposed: false,
    stopping: false,
    connection: { closed: false, initialized: true },
    calls,
    removeAllListeners() {},
    stop() { this.stopping = true; this.connection.closed = true; },
    dispose() { this.disposed = true; this.stop(); },
    async request(method, params, timeout) {
      calls.push({ method, params, timeout });
      if (requestImpl) return requestImpl(method, params, timeout, client);
      return {};
    },
  };
  return client;
}

test("bulk foreign deletes coalesce onto a single take/park pass and deduplicate ids", async () => {
  const client = fakeClient();
  let slot = { coreId: "deepseek", client };
  let takes = 0, warms = 0, parks = 0;
  const corePool = {
    take(coreId) {
      takes += 1;
      if (slot && slot.coreId === coreId) { const s = slot; slot = null; return s; }
      return null;
    },
    async warm() { warms += 1; return false; },
    park(s) { parks += 1; slot = s; return true; },
  };
  const queue = createForeignDeleteQueue({ corePool, activeCoreId: () => "antigravity" });

  // Simulate 5 concurrent bulk deletes + 1 duplicate arriving synchronously.
  for (const id of ["t1", "t2", "t3", "t4", "t5", "t2"]) queue.enqueue("deepseek", id);
  await queue.whenIdle("deepseek");

  assert.equal(takes, 1, "takes pooled slot once for the entire burst");
  assert.equal(warms, 0, "never cold-warms an already-parked core");
  assert.equal(parks, 1, "parks slot back once after draining all ids");
  assert.deepEqual(client.calls.map((c) => c.params.threadId), ["t1", "t2", "t3", "t4", "t5"]);
  assert.equal(slot?.client, client);
});

test("cold foreign core warms once for a bulk batch and fails fast without N retries on broken warm", async () => {
  let warms = 0;
  const corePool = {
    take() { return null; },
    async warm() { warms += 1; return false; },
    park() { throw new Error("should not park"); },
  };
  const queue = createForeignDeleteQueue({ corePool, activeCoreId: () => "antigravity" });

  for (const id of ["t1", "t2", "t3", "t4", "t5"]) queue.enqueue("deepseek", id);
  await queue.whenIdle("deepseek");
  assert.equal(warms, 1, "failed warm drops the entire batch instead of retrying 5 times");

  // A subsequent delete later gets a fresh attempt (e.g. after user fixes the core).
  queue.enqueue("deepseek", "t6");
  await queue.whenIdle("deepseek");
  assert.equal(warms, 2);
});

test("hanging warm is bounded by warmTimeoutMs and clears the batch", async () => {
  let warms = 0;
  const corePool = {
    take() { return null; },
    warm() { warms += 1; return new Promise(() => {}); },
    park() {},
  };
  const queue = createForeignDeleteQueue({ corePool, activeCoreId: () => "antigravity", warmTimeoutMs: 30 });

  const start = Date.now();
  for (const id of ["t1", "t2", "t3"]) queue.enqueue("deepseek", id);
  await queue.whenIdle("deepseek");
  assert.equal(warms, 1);
  assert.ok(Date.now() - start < 500, "bounded by warmTimeoutMs");
});

test("non-timeout delete error continues batch, while timeout disposes hung client and drops rest", async () => {
  const client = fakeClient(async (_method, params) => {
    if (params.threadId === "missing") throw new Error("thread not found");
    if (params.threadId === "hung") throw new Error("thread/delete timed out.");
    return {};
  });
  let slot = { coreId: "deepseek", client };
  let parks = 0;
  const corePool = {
    take() { const s = slot; slot = null; return s; },
    async warm() { return false; },
    park(s) { parks += 1; slot = s; return true; },
  };
  const queue = createForeignDeleteQueue({ corePool, activeCoreId: () => "antigravity" });

  for (const id of ["ok1", "missing", "ok2", "hung", "never-reached"]) queue.enqueue("deepseek", id);
  await queue.whenIdle("deepseek");

  assert.deepEqual(client.calls.map((c) => c.params.threadId), ["ok1", "missing", "ok2", "hung"]);
  assert.equal(client.disposed, true, "hung client is disposed, never parked back");
  assert.equal(parks, 0);
});

test("switching to the foreign core mid-drain disposes the pooled slot instead of parking a duplicate", async () => {
  let currentCore = "antigravity";
  const activeClient = fakeClient();
  const pooledClient = fakeClient(async (_method, params) => {
    if (params.threadId === "t1") currentCore = "deepseek";
    return {};
  });
  let slot = { coreId: "deepseek", client: pooledClient };
  let parks = 0;
  const corePool = {
    take() { const s = slot; slot = null; return s; },
    async warm() { return false; },
    park() { parks += 1; return true; },
  };
  const queue = createForeignDeleteQueue({
    corePool,
    activeCoreId: () => currentCore,
    getActiveClient: (coreId) => (currentCore === coreId ? activeClient : null),
  });

  for (const id of ["t1", "t2", "t3"]) queue.enqueue("deepseek", id);
  await queue.whenIdle("deepseek");

  assert.deepEqual(pooledClient.calls.map((c) => c.params.threadId), ["t1"]);
  assert.equal(pooledClient.disposed, true, "duplicate pooled slot is disposed");
  assert.equal(parks, 0, "never parks a slot for the now-active core");
  assert.deepEqual(activeClient.calls.map((c) => c.params.threadId), ["t2", "t3"], "remaining deletes finish on active client");
});

test("dispose aborts an in-flight warm and prevents parking", async () => {
  let parks = 0;
  const corePool = {
    take() { return null; },
    warm() { return new Promise(() => {}); },
    park() { parks += 1; },
  };
  const queue = createForeignDeleteQueue({ corePool, activeCoreId: () => "antigravity", warmTimeoutMs: 60000 });
  queue.enqueue("deepseek", "t1");
  await new Promise((r) => setTimeout(r, 10));
  queue.dispose();
  await queue.whenIdle();
  assert.equal(parks, 0);
});

test("main.cjs wires foreignDeleteQueue non-blocking for foreign thread/delete and disposes on quit", () => {
  const mainSrc = fs.readFileSync(path.resolve(import.meta.dirname, "../electron/main.cjs"), "utf8");
  assert.match(mainSrc, /require\(["']\.\/foreign-delete-queue\.cjs["']\)/);
  assert.match(mainSrc, /if \(isForeignDelete\)\s*\{\s*foreignDeleteQueue\.enqueue\(deleteOwnerCore,\s*params\.threadId\);\s*result\s*=\s*\{\};/s);
  assert.match(mainSrc, /if \(!isWorkflowStop && !skipActiveStartForForeignDelete\) await client\.start\(\);/);
  assert.match(mainSrc, /foreignDeleteQueue\.dispose\(\);/);
});
