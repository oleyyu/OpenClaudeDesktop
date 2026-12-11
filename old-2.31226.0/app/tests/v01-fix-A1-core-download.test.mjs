// v0.1 fix group A1 (F1): a core download whose archive write fails (ENOSPC, EIO) or stalls fails or cancels the install
// instead of an uncaught stream 'error' in main and a 'drain' wait that never ends (which left the core "already downloading").
import { registerCodexPack } from './codex-pack.mjs';
registerCodexPack();
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { Writable } from "node:stream";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { createCoreManager } = require("../electron/core-manager.cjs");

function setup(t, { onEvent = () => {} } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "cd-cores-f1-")), home = path.join(root, "home"), data = path.join(root, "data");
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.mkdirSync(home); fs.mkdirSync(data);
  // Larger than a write stream's buffer, so the first write already waits for 'drain'.
  const bytes = crypto.randomBytes(256 * 1024);
  const env = { CODE_DESKTOP_CORE_RELEASE_MANIFEST: path.join(root, "release.json") };
  fs.writeFileSync(env.CODE_DESKTOP_CORE_RELEASE_MANIFEST, JSON.stringify({ url: "https://example.test/codex.tar.gz", version: "0.155.1",
    sha256: crypto.createHash("sha256").update(bytes).digest("hex"), size: bytes.length }));
  const events = [];
  const manager = createCoreManager({
    dataDir: () => data, getConfig: () => ({}), save: () => {}, emit: (event) => { events.push(event); onEvent(event); }, setCoreChoice: () => {},
    deepseekScript: () => "/repo/harness/bin/codex-app-server.mjs", fetchImpl: async () => new Response(bytes), arch: "arm64", home, env,
  });
  return { manager, events, data };
}

// fs.createWriteStream as core-manager calls it, answered by `make` for the archive.
function replaceWriteStream(t, make) {
  const original = fs.createWriteStream;
  fs.createWriteStream = (...args) => make(...args);
  t.after(() => { fs.createWriteStream = original; });
}

test("F1: a failed archive write fails the install (no uncaught error, no hang) and a retry is not 'already downloading'", async (t) => {
  replaceWriteStream(t, () => new Writable({
    highWaterMark: 16 * 1024,
    write(_chunk, _encoding, callback) { setTimeout(() => callback(Object.assign(new Error("ENOSPC: no space left on device, write"), { code: "ENOSPC" })), 5); },
  }));
  const { manager, events } = setup(t);
  const outcome = await Promise.race([manager.install("codex").then(() => "installed", (error) => error),
    new Promise((resolve) => setTimeout(() => resolve("hung"), 3000))]);
  assert.notEqual(outcome, "hung", "the install settles");
  assert.match(String(outcome?.message), /The download stopped: ENOSPC/);
  assert.equal(events.at(-1).phase, "failed");
  // The download entry is gone: the next attempt runs (and fails the same way) instead of "already downloading".
  await assert.rejects(manager.install("codex"), /The download stopped: ENOSPC/);
});

test("F1: Cancel while the archive waits for 'drain' cancels the download", async (t) => {
  // A write that never completes: 'drain' never fires.
  replaceWriteStream(t, () => new Writable({ highWaterMark: 16 * 1024, write() {} }));
  let manager;
  ({ manager } = setup(t, { onEvent: (event) => { if (event.phase === "download") setTimeout(() => manager.cancel("codex"), 20); } }));
  const outcome = await Promise.race([manager.install("codex").then(() => "installed", (error) => error),
    new Promise((resolve) => setTimeout(() => resolve("hung"), 3000))]);
  assert.notEqual(outcome, "hung", "Cancel ends the wait");
  assert.equal(outcome?.message, "Download cancelled.");
});

test("F1: a failed last write (on end) fails the install instead of unpacking a short archive", async (t) => {
  replaceWriteStream(t, () => new Writable({
    highWaterMark: 1024 * 1024,
    write(_chunk, _encoding, callback) { callback(); },
    final(callback) { callback(Object.assign(new Error("EIO: i/o error, write"), { code: "EIO" })); },
  }));
  const { manager } = setup(t);
  await assert.rejects(manager.install("codex"), /The download stopped: EIO/);
});
