import test from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { getAssistantName, setAssistantName, setLocale, subscribeAssistantName, t } from "../electron/i18n/index.mjs";
import { assistantName, getSnapshot as getPersonaSnapshot, setPersona, subscribe as subscribePersona } from "../src/persona-store.mjs";
import { imageFallbackNote } from "../src/composer-attachments-model.mjs";
import { commitAction, commitRespondingReason } from "../src/git-rail-model.mjs";
import { sessionCommands } from "../src/session-command-model.mjs";
import { describeTurnError } from "../src/turn-error-model.mjs";
import { partitionSessionsOptimistic } from "../src/session-engine-model.mjs";
import { createCustomizeStore } from "../src/customize-store.mjs";
import { emptyState, reduce } from "../src/state.js";
import { connectionInterrupted } from "../src/item-observation.mjs";

const require = createRequire(import.meta.url);
const { createCorePool } = require("../electron/core-pool.cjs");
const { ApprovalLedger } = require("../electron/approval-transport.cjs");
const { createAccountOperations } = require("../electron/account-operations.cjs");
const { createCoreManager } = require("../electron/core-manager.cjs");

let fakeEpoch = 0;
function makeFakeClient(coreId) {
  const client = new EventEmitter();
  const ledger = new ApprovalLedger((event) => client.emit("event", event));
  client.disposed = false;
  client.stopping = false;
  client.serverInfo = { engine: coreId };
  client.connection = {
    approvalConnectionId: `conn-${coreId}-${++fakeEpoch}`,
    approvalConnectionEpoch: fakeEpoch,
    closed: false,
    initialized: true,
  };
  ledger.activate(client.connection);
  client.approvalSnapshot = () => ledger.snapshot();
  client.reactivateConnection = () => {
    if (!client.connection || client.connection.closed || client.disposed) return false;
    client.connection.approvalConnectionId = `conn-${coreId}-${++fakeEpoch}`;
    client.connection.approvalConnectionEpoch = fakeEpoch;
    ledger.reactivate(client.connection);
    return true;
  };
  client.stop = () => { client.stopping = true; if (client.connection) client.connection.closed = true; };
  client.dispose = () => { client.disposed = true; client.stop(); };
  return client;
}

test.afterEach(() => {
  setAssistantName("DeepSeek");
  setLocale("en-US");
  setPersona({});
});

test("core-pool: parks idle cores, takes them back with monotonic approval epochs, and preserves reducer items", () => {
  const pool = createCorePool({ maxIdle: 3, idleTtlMs: 0 });
  const clientA = makeFakeClient("antigravity");
  const clientB = makeFakeClient("codex");

  // Renderer starts on Core A (epoch 1) with cached conversation items.
  let uiState = reduce(emptyState, { event: { ...clientA.approvalSnapshot(), kind: "approval-snapshot" } });
  uiState = reduce(uiState, {
    type: "hydrate",
    id: "agy-thread-1",
    thread: { id: "agy-thread-1", turns: [{ id: "t1", status: "completed", items: [{ type: "agentMessage", id: "m1", text: "Hello from Antigravity" }] }] },
  });
  const epochA1 = uiState.approvalConnectionEpoch;

  // Switch A -> B: park A, move renderer to B (epoch 2).
  assert.equal(pool.park({ coreId: "antigravity", client: clientA, initial: { connected: true, core: { id: "antigravity" }, models: [] }, accountSnapshot: { account: { email: "a@test" } } }), true);
  assert.equal(pool.has("antigravity"), true);
  uiState = reduce(uiState, { event: { kind: "connection", connected: true, switched: true, approvalSnapshot: clientB.approvalSnapshot() } });
  const epochB1 = uiState.approvalConnectionEpoch;
  assert.ok(epochB1 > epochA1);

  // Switch B -> A: park B, claim warm A -> epoch MUST advance strictly past B's epoch!
  assert.equal(pool.park({ coreId: "codex", client: clientB, initial: { connected: true, core: { id: "codex" }, models: [] }, accountSnapshot: { account: { email: "b@test" } } }), true);
  const claimed = pool.claim("antigravity");
  assert.equal(claimed?.hit, "warm");
  const epochA2 = claimed.slot.client.approvalSnapshot().connectionEpoch;
  assert.ok(epochA2 > epochB1, `reactivated epoch ${epochA2} must be > ${epochB1}`);

  // Renderer accepts the warm switch without wiping or tainting cached transcript items.
  uiState = reduce(uiState, { event: { kind: "connection", connected: true, switched: true, approvalSnapshot: claimed.slot.client.approvalSnapshot() } });
  assert.equal(uiState.connected, true);
  assert.equal(uiState.approvalConnectionEpoch, epochA2);
  assert.equal(uiState.approvalConnectionId, claimed.slot.client.approvalSnapshot().connectionId);
  assert.equal(uiState.items["agy-thread-1"]?.length, 1);
  assert.equal(uiState.items["agy-thread-1"][0][connectionInterrupted], undefined);
  pool.disposeAll();
});

test("core-pool: warm() deduplicates and claim() joins an in-flight pre-warm without duplicate spawns", async () => {
  let spawns = 0;
  let resolveConnect;
  const pool = createCorePool({
    maxIdle: 2,
    idleTtlMs: 0,
    canWarm: () => true,
    createClient: (coreId) => { spawns += 1; return makeFakeClient(coreId); },
    connectClient: (client, coreId) => new Promise((resolve) => {
      resolveConnect = () => resolve({ initial: { connected: true, core: { id: coreId }, models: [] }, accountSnapshot: { account: { id: coreId } }, connectionNotices: [] });
    }),
  });

  const p1 = pool.warm("codex");
  const p2 = pool.warm("codex");
  assert.equal(spawns, 1, "second warm() deduplicates");
  assert.equal(pool.isWarming("codex"), true);

  const claimed = pool.claim("codex");
  assert.equal(claimed?.hit, "inflight");
  resolveConnect();
  const [slot, ok1, ok2] = await Promise.all([claimed.promise, p1, p2]);
  assert.ok(slot?.client);
  assert.equal(slot.coreId, "codex");
  assert.equal(ok1, true);
  assert.equal(ok2, true);
  assert.equal(pool.has("codex"), false, "claimed in-flight slot goes directly to foreground, not parked");
  pool.disposeAll();
});

test("core-pool: invalidate() disposes parked slots and cancels in-flight pre-warms", async () => {
  let resolveConnect;
  const created = [];
  const pool = createCorePool({
    maxIdle: 2,
    idleTtlMs: 0,
    canWarm: () => true,
    createClient: (coreId) => { const c = makeFakeClient(coreId); created.push(c); return c; },
    connectClient: () => new Promise((resolve) => { resolveConnect = resolve; }),
  });

  const warmPromise = pool.warm("deepseek");
  assert.equal(pool.isWarming("deepseek"), true);
  pool.invalidate("deepseek");
  assert.equal(created[0].disposed, true);
  assert.equal(pool.isWarming("deepseek"), false);
  resolveConnect({ initial: { connected: true, core: { id: "deepseek" }, models: [] } });
  assert.equal(await warmPromise, false);
  assert.equal(pool.has("deepseek"), false);

  // Parked slot invalidation + LRU eviction + crash eviction + account stale tracking
  let clock = 1000;
  const lru = createCorePool({ maxIdle: 2, idleTtlMs: 5000, now: () => clock });
  const c1 = makeFakeClient("deepseek"), c2 = makeFakeClient("codex"), c3 = makeFakeClient("opencode");
  lru.park({ coreId: "deepseek", client: c1, initial: { connected: true, core: { id: "deepseek" }, models: [] } });
  clock = 2000;
  lru.park({ coreId: "codex", client: c2, initial: { connected: true, core: { id: "codex" }, models: [] } });
  c2.emit("event", { method: "account/updated" });
  clock = 3000;
  lru.park({ coreId: "opencode", client: c3, initial: { connected: true, core: { id: "opencode" }, models: [] } });
  assert.equal(c1.disposed, true, "oldest parked core evicted by maxIdle=2");
  assert.equal(lru.has("deepseek"), false);
  assert.equal(lru.has("codex"), true);
  assert.equal(lru.has("opencode"), true);

  // Unexpected crash on parked opencode evicts silently
  c3.emit("status", { connected: false });
  assert.equal(lru.has("opencode"), false);
  assert.equal(c3.disposed, true);

  // accountStale preserved on take()
  const codexSlot = lru.take("codex");
  assert.equal(codexSlot.accountStale, true);

  // TTL sweep evicts stale parked slots
  const c4 = makeFakeClient("antigravity");
  lru.park({ coreId: "antigravity", client: c4, initial: { connected: true, core: { id: "antigravity" }, models: [] } });
  clock = 9000;
  lru.sweepExpired();
  assert.equal(lru.has("antigravity"), false);
  assert.equal(c4.disposed, true);
  lru.disposeAll();
});

test("account-operations.restore restores pooled account snapshot synchronously without RPC", () => {
  let requests = 0;
  const snapshots = [];
  const owner = { start: async () => {}, request: async () => { requests += 1; return {}; } };
  const ops = createAccountOperations({ getClient: () => owner, openExternal: async () => {}, onAccount: (s) => snapshots.push(s) });
  const saved = { account: { type: "chatgpt", email: "user@example.test" }, requiresOpenaiAuth: true };
  ops.restore(saved);
  assert.equal(requests, 0);
  assert.deepEqual(ops.accountSnapshot(), saved);
  assert.deepEqual(snapshots.at(-1), saved);
  assert.equal(ops.snapshot().phase, "idle");
});

test("core-manager caches system --version probes and quick list/select skip spawning", async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "cd-fast-cores-"));
  const home = path.join(root, "home"), data = path.join(root, "data");
  fs.mkdirSync(path.join(home, ".local/bin"), { recursive: true });
  fs.mkdirSync(data, { recursive: true });
  const counterFile = path.join(root, "count.txt");
  const bin = path.join(home, ".local/bin/agy");
  fs.writeFileSync(bin, `#!/bin/sh\necho x >> "${counterFile}"\necho "antigravity 1.5.21"\n`, { mode: 0o755 });
  const config = {};
  const manager = createCoreManager({
    dataDir: () => data, getConfig: () => config, save: () => {},
    deepseekScript: () => "/fake/codex-app-server.mjs", bridgeScript: () => "/fake/acp-bridge.mjs",
    home, env: { CODE_DESKTOP_CORE_SYSTEM_PATHS: bin },
  });

  // Quick list + select must NOT spawn the binary at all!
  const quick = await manager.list({ quick: true });
  assert.equal(fs.existsSync(counterFile), false, "quick list skips --version spawn");
  assert.equal(quick.cores.find((c) => c.id === "antigravity")?.installed, true);
  const selected = await manager.select("antigravity");
  assert.equal(selected.selected, "antigravity");
  assert.equal(fs.existsSync(counterFile), false, "select() uses quick list and skips --version spawn");

  // Full list spawns once, then caches by (file, mtimeMs, size)
  const full1 = await manager.list();
  const full2 = await manager.list();
  assert.equal(full1.cores.find((c) => c.id === "antigravity")?.version, "antigravity 1.5.21");
  assert.equal(full2.cores.find((c) => c.id === "antigravity")?.version, "antigravity 1.5.21");
  assert.equal(fs.readFileSync(counterFile, "utf8").trim().split("\n").length, 1, "--version runs only once for unchanged binary");
  assert.equal(manager.isUsable("antigravity"), true);
  fs.rmSync(root, { recursive: true, force: true });
});

test("hot in-place assistant rename updates subscribers, persona snapshot, and dynamic model copy without reload", () => {
  const seen = [];
  const off = subscribeAssistantName((name) => seen.push(name));
  let personaTicks = 0;
  const offPersona = subscribePersona(() => { personaTicks += 1; });
  const snapBefore = getPersonaSnapshot();

  assert.equal(getAssistantName(), "DeepSeek");
  assert.match(imageFallbackNote(), /DeepSeek/);
  assert.match(commitRespondingReason(), /DeepSeek/);
  assert.match(sessionCommands.find((c) => c.id === "resume").description, /DeepSeek/);

  setAssistantName("Codex");
  assert.deepEqual(seen, ["Codex"]);
  assert.equal(personaTicks, 1);
  assert.notEqual(getPersonaSnapshot(), snapBefore, "persona snapshot reference advances for useSyncExternalStore");
  assert.equal(assistantName(), "Codex");
  assert.match(imageFallbackNote(), /Codex/);
  assert.match(commitRespondingReason(), /Codex/);
  assert.match(commitAction({ isRepo: true, workingTreeDirty: true }, { responding: true }).disabledReason, /Codex/);
  assert.match(sessionCommands.find((c) => c.id === "resume").description, /Codex/);
  assert.match(describeTurnError({ message: "Response exceeded the output limit", codexErrorInfo: null, additionalDetails: "MAX_TOKENS" }).hint, /Codex/);

  setAssistantName("Antigravity");
  assert.deepEqual(seen, ["Codex", "Antigravity"]);
  assert.match(imageFallbackNote(), /Antigravity/);
  assert.match(sessionCommands.find((c) => c.id === "resume").description, /Antigravity/);

  off();
  offPersona();
  setAssistantName("OpenCode");
  assert.deepEqual(seen, ["Codex", "Antigravity"], "unsubscribed listener is not called");
});

test("partitionSessionsOptimistic flips active and foreign rows synchronously from remembered metadata", () => {
  const metadata = {
    c1: { id: "c1", name: "Codex chat", cwd: "/work", cliVersion: "0.162.1", modelProvider: "openai", updatedAt: 50 },
    a1: { id: "a1", name: "Agy chat", cwd: "/work", cliVersion: "antigravity 1.5.21", updatedAt: 60 },
    d1: { id: "d1", name: "DS chat", cwd: "/work", cliVersion: "dsh 0.2.0", updatedAt: 40 },
  };
  const previousRows = [
    { ...metadata.a1, status: { type: "idle" } },
    { ...metadata.c1, foreignCore: "codex", status: { type: "notLoaded" } },
    { ...metadata.d1, foreignCore: "deepseek", status: { type: "notLoaded" } },
  ];
  const out = partitionSessionsOptimistic({
    ids: ["c1", "a1", "d1"],
    metadata,
    archivedIds: [],
    engine: "codex",
    previousRows,
    foreign: true,
    surfaceOf: () => "code",
  });
  assert.deepEqual(out.active.map((r) => [r.id, r.foreignCore]), [["c1", undefined]]);
  assert.deepEqual(out.foreign.map((r) => [r.id, r.foreignCore]), [["a1", "antigravity"], ["d1", "deepseek"]]);
});

test("customize-store.reset clears cached catalogs and ignores stale in-flight responses", async () => {
  let resolveSkills;
  const store = createCustomizeStore({
    call: () => new Promise((resolve) => { resolveSkills = resolve; }),
  });
  const pending = store.loadSkills({ cwd: "/work" });
  store.reset();
  resolveSkills({ data: [{ cwd: "/work", skills: [{ name: "old-core-skill", enabled: true }] }] });
  await pending;
  assert.equal(store.getSnapshot().skills.status, "idle");
  assert.deepEqual(store.getSnapshot().skills.skills, []);
});
