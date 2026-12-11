// ui-bugcheck panes-layout-1: on a cold start the connection event's second init lists the sessions too and
// supersedes init's own listing (loadSessions answers null), so restoreWindowLayout ran over an empty session list:
// the saved split and session never came back, and the next quit saved {current:null, split:null}.
// The real loadSessions / restorePendingWindowLayout are taken out of main.jsx and raced as on a cold start.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { parsers } from "../../tools/node_modules/prettier/plugins/babel.mjs";

const code = fs.readFileSync(new URL("../src/main.jsx", import.meta.url), "utf8");
const ast = parsers.babel.parse(code);
function fn(name) {
  const matches = [];
  const visit = (node) => {
    if (!node || typeof node !== "object") return;
    if (node.type === "FunctionDeclaration" && node.id?.name === name) matches.push(node);
    for (const value of Object.values(node)) if (Array.isArray(value)) value.forEach(visit); else if (value && typeof value === "object") visit(value);
  };
  visit(ast);
  assert.equal(matches.length, 1, name);
  return code.slice(matches[0].start, matches[0].end);
}

function harness() {
  const reads = [];
  const sessionsRef = { current: [] }, restored = [];
  const scope = {
    sessionsLoadSeq: { current: 0 }, pendingWindowLayout: { current: undefined }, sessionsRef,
    coreEngine: () => "codex", sessionEngine: () => null, sessionSurface: () => "code",
    rpc: (method, params) => new Promise((resolve) => reads.push({ params, resolve: () => resolve({ thread: { id: params.threadId } }) })),
    partitionSessions: ({ results }) => ({ active: results.map((result) => result.value.thread), archived: [], otherEngine: 0, missing: 0, missingIds: [] }),
    applyPartitionedSessions: (b, partitioned) => { sessionsRef.current = partitioned.active; return partitioned; },
    restoreWindowLayout: (layout) => restored.push({ layout, known: sessionsRef.current.map((row) => row.id) }),
  };
  const build = (source) => Function(...Object.keys(scope), `${fn("restorePendingWindowLayout")}\nreturn (${source});`)(...Object.values(scope));
  return { scope, reads, restored, loadSessions: build(fn("loadSessions")), restorePending: build("restorePendingWindowLayout") };
}

const boot = { config: { threadIds: ["pl-A", "pl-B"], archivedThreadIds: [], threadMetadata: {} }, core: { engine: "codex" }, connected: true,
  windowLayout: { current: "pl-A", split: { panes: [{ sessionId: "pl-B", col: 1, row: 0 }], active: 1 } } };

test("a superseded first listing leaves the layout to the listing that lands, which restores it over the sessions", async () => {
  const h = harness();
  // init(): the layout waits for a listing, then init's own listing starts.
  h.scope.pendingWindowLayout.current = boot.windowLayout;
  const first = h.loadSessions(boot, { restoreLayout: false });
  // The connection event's init lists again before the first answers.
  const second = h.loadSessions(boot);
  for (const read of h.reads) read.resolve();
  assert.equal(await first, null, "init's own listing is superseded");
  await second;
  assert.equal(h.restored.length, 1);
  assert.deepEqual(h.restored[0].layout, boot.windowLayout);
  assert.deepEqual(h.restored[0].known, ["pl-A", "pl-B"], "restored over the listed sessions");
  h.restorePending();
  assert.equal(h.restored.length, 1, "restored once");
});

test("init's own listing restores (after it) when nothing supersedes it; later listings restore nothing", async () => {
  const h = harness();
  h.scope.pendingWindowLayout.current = boot.windowLayout;
  const first = h.loadSessions(boot, { restoreLayout: false });
  for (const read of h.reads) read.resolve();
  assert.ok(await first);
  assert.equal(h.restored.length, 0, "loadSessions leaves it to init");
  h.restorePending();
  assert.equal(h.restored.length, 1);
  const again = h.loadSessions(boot);
  for (const read of h.reads.slice(2)) read.resolve();
  await again;
  assert.equal(h.restored.length, 1);
});

test("init sets the pending layout before listing and restores only after a listing that landed", () => {
  const init = code.slice(code.indexOf("async function init() {"), code.indexOf("async function loadSessions("));
  assert.match(init, /if \(side === 0 && b\.connected\) pendingWindowLayout\.current = b\.windowLayout \?\? null;\n\s+const listed = b\.connected \? await loadSessions\(b, \{ restoreLayout: false \}\) : null;/);
  assert.match(init, /if \(side === 0 && b\.connected && listed\) restorePendingWindowLayout\(\);/);
  assert.doesNotMatch(init, /restoreWindowLayout\(b\.windowLayout\)/);
});
