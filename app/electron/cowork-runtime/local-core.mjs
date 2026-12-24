#!/usr/bin/env node
// The built-in local-cowork core as the app spawns it: a JSON-RPC app-server over stdio (newline-delimited), backed by
// local-engine.mjs. Spawned by codex.cjs resolveCore() when the DeepSeek Harness core script is not present (a packaged
// build without a bundled harness), so the app and Cowork run on this computer with no model connection and no VM.
import nodeReadline from "node:readline";
import { createLocalEngine, LOCAL_ENGINE, defaultDataDir } from "./local-engine.mjs";

if (process.env.CODE_DESKTOP_CORE_ID === undefined) process.env.CODE_DESKTOP_CORE_ID = LOCAL_ENGINE;
const dataDir = process.env.CODE_DESKTOP_LOCAL_DATA || defaultDataDir();
const send = (message) => { try { process.stdout.write(JSON.stringify(message) + "\n"); } catch {} };
const engine = createLocalEngine({ dataDir, notify: (method, params) => send({ method, params }) });

const rl = nodeReadline.createInterface({ input: process.stdin, crlfDelay: Infinity });
rl.on("line", (line) => {
  const text = line.trim();
  if (!text) return;
  let message;
  try { message = JSON.parse(text); } catch { return; }
  if (!message || typeof message.method !== "string") return; // responses to server requests: nothing pending here
  const id = message.id;
  Promise.resolve()
    .then(() => engine.handle(message.method, message.params ?? {}))
    .then((result) => { if (id !== undefined) send({ id, result: result === undefined ? null : result }); },
      (error) => { if (id !== undefined) send({ id, error: { code: Number.isInteger(error?.code) ? error.code : -32603, message: error?.message || String(error) } }); });
});
rl.on("close", () => { engine.close(); process.exit(0); });
process.on("SIGTERM", () => { engine.close(); process.exit(0); });
process.on("uncaughtException", (error) => { console.error("local-core:", error?.stack || error); });
process.on("unhandledRejection", (error) => { console.error("local-core:", error?.stack || error); });
