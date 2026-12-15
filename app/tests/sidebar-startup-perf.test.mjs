import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { sessionCore } from "../electron/core-registry.mjs";
import { sessionEngine, partitionSessions, partitionSessionsOptimistic } from "../src/session-engine-model.mjs";

const root = path.resolve(import.meta.dirname, "..");

test("sessionCore attributes unregistered bridge cliVersion prefixes instead of returning null", () => {
  // Uninstalled extension cores (e.g. gemini) keep "<coreId> <version>" in threadMetadata.cliVersion.
  assert.equal(sessionCore({ cliVersion: "gemini 0.64.0", modelProvider: "gemini" }), "gemini");
  assert.equal(sessionEngine({ cliVersion: "gemini 0.64.0", modelProvider: "gemini" }), "gemini");
  assert.equal(sessionCore({ cliVersion: "claude 2.1.0" }), "claude");
  // Registered prefixes and Codex semver stay unchanged.
  assert.equal(sessionCore({ cliVersion: "dsh 0.2.0" }), "deepseek");
  assert.equal(sessionCore({ cliVersion: "antigravity 1.5.31" }), "antigravity");
  assert.equal(sessionCore({ cliVersion: "opencode 2.2.5" }), "opencode");
  assert.equal(sessionCore({ cliVersion: "0.162.1" }), "codex");
  // Empty/unattributed metadata still returns null.
  for (const unknown of [undefined, null, {}, { cliVersion: "" }, { modelProvider: "deepseek-official" }]) {
    assert.equal(sessionCore(unknown), null);
  }
});

test("partitionSessions and partitionSessionsOptimistic classify uninstalled-core sessions as otherEngine/foreign, not missing", () => {
  const metadata = {
    a1: { id: "a1", name: "Agy 1", cwd: "/work", cliVersion: "antigravity 1.5.31", updatedAt: 100 },
    g1: { id: "g1", name: "Gemini 1", cwd: "/work", cliVersion: "gemini 0.64.0", modelProvider: "gemini", updatedAt: 90 },
  };
  const optimistic = partitionSessionsOptimistic({
    ids: ["a1", "g1"],
    metadata,
    archivedIds: [],
    engine: "antigravity",
    foreign: true,
    surfaceOf: () => "code",
  });
  assert.deepEqual(optimistic.active.map((row) => row.id), ["a1"]);
  assert.deepEqual(optimistic.foreign.map((row) => [row.id, row.foreignCore]), [["g1", "gemini"]]);
  assert.equal(optimistic.missing, 0);
  assert.equal(optimistic.otherEngine, 1);

  const settled = partitionSessions({
    ids: ["a1", "g1"],
    results: [
      { status: "fulfilled", value: { thread: metadata.a1 } },
      { status: "rejected", reason: null },
    ],
    metadata,
    archivedIds: [],
    engine: "antigravity",
    foreign: true,
    surfaceOf: () => "code",
  });
  assert.deepEqual(settled.active.map((row) => row.id), ["a1"]);
  assert.deepEqual(settled.foreign.map((row) => [row.id, row.foreignCore]), [["g1", "gemini"]]);
  assert.equal(settled.missing, 0);
  assert.equal(settled.otherEngine, 1);
});

test("startup sidebar optimization wiring in main.jsx, main.cjs, and acp-bridge server.js", async () => {
  const mainJsx = await fs.readFile(path.join(root, "src/main.jsx"), "utf8");
  const mainCjs = await fs.readFile(path.join(root, "electron/main.cjs"), "utf8");
  const acpServer = await fs.readFile(path.resolve(root, "../harness/packages/acp-bridge/src/server.js"), "utf8");

  // 1) Pre-connect sidebar bootstrap IPC exists in main.cjs and is called beside init() in main.jsx.
  assert.match(mainCjs, /case "sidebar-bootstrap":/);
  assert.match(mainJsx, /call\("sidebar-bootstrap"\)/);

  // 2) Cold-start connection event does not fire a duplicate init + loadSessions while initial init() is in flight.
  assert.match(mainJsx, /initInFlightRef\.current && !bootRef\.current/);

  // 3) init() paints optimistically from remembered threadMetadata and refreshes in background.
  assert.match(mainJsx, /canOptimisticInit/);
  assert.match(mainJsx, /void loadSessions\(b, \{ restoreLayout: !layoutReady \}\)\.catch/);

  // 4) main.cjs eagerly pre-starts connect() and avoids synchronous save() on every thread/read.
  assert.match(mainCjs, /desktopReady = true;\n[\s\S]{0,200}void connect\(\)\.catch\(\(\) => \{\}\);/);
  assert.match(mainCjs, /if \(p\.method === "thread\/read"\) \{\n\s*if \(!sameMeta\) metadataChanged = true;/);
  assert.match(mainCjs, /else if \(metadataChanged\) scheduleSave\(\);/);

  // 5) acp-bridge coalesces and caches listAgentSessions() across concurrent thread/read misses.
  assert.match(acpServer, /AGENT_SESSIONS_CACHE_MS/);
  assert.match(acpServer, /if \(agentSessionsInFlight\) return agentSessionsInFlight/);
});
