// Built-in, cross-platform "local-cowork" core (project-side reimplementation, not a Claude build).
//
// The app normally talks to an agent core over the Codex app-server JSON-RPC protocol. On Windows the macOS Cowork VM
// (Apple Virtualization, smol-bin.arm64.img) does not exist, and a packaged build may have no DeepSeek Harness core
// beside it. This module is a self-contained implementation of that protocol: a plain Node backend that the app can
// spawn as its core (local-core.mjs over stdio) or drive in tests in-process. It runs Cowork (and Code/Chat) sessions
// on this computer with no VM and no model connection:
//   - thread/start, turn/start, turn/interrupt, thread/read|resume|list|name/set|archive|unarchive|delete,
//     thread/turns/list, thread/items/list, thread/queue/*, turn/steer, model/list, account/read, ...
//   - a Cowork turn writes a markdown summary into the session's outputs folder (the app's own
//     <userData>/cowork-sessions/<id>/outputs, discovered from the thread cwd `.../host-cwd`) so the existing React UI
//     shows it as a deliverable; the reply says plainly that the built-in local engine produced it.
// Every thread, turn and item is persisted under the local data folder, so a relaunch keeps the history.
import nodeFs from "node:fs";
import nodeOs from "node:os";
import nodePath from "node:path";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const fsPaths = require("../fs-paths.cjs");

export const LOCAL_ENGINE = "local-cowork";
export const LOCAL_ENGINE_VERSION = "0.1.0";
export const LOCAL_MODEL_ID = "local-cowork";
export const LOCAL_MODEL_NAME = "Local Cowork (built in)";

/** Where the engine keeps its thread store when no dataDir is given. */
export function defaultDataDir({ env = process.env, home = nodeOs.homedir() } = {}) {
  return env.CODE_DESKTOP_DATA_DIR || env.CODE_DESKTOP_DATA || nodePath.join(home, ".openclaude-desktop", "local-core");
}

const rpcError = (code, message) => Object.assign(new Error(message), { code });
const seconds = (ms) => Math.floor(ms / 1000);

/** The text of a turn/start input array (text parts; other parts are described briefly). */
export function inputText(input) {
  if (typeof input === "string") return input;
  if (!Array.isArray(input)) return "";
  const parts = [];
  for (const item of input) {
    if (!item || typeof item !== "object") continue;
    if (typeof item.text === "string") parts.push(item.text);
    else if (item.type === "mention" && typeof item.path === "string") parts.push(item.path);
    else if (item.type === "localImage" && typeof item.path === "string") parts.push(item.path);
  }
  return parts.join("\n").trim();
}

function oneLine(text, max = 120) {
  const line = String(text || "").replace(/\s+/g, " ").trim();
  return line.length > max ? line.slice(0, max - 1) + "…" : line;
}

function safeListDir(fs, dir, limit = 40) {
  try {
    return fs.readdirSync(dir, { withFileTypes: true }).slice(0, limit).map((entry) => (entry.isDirectory() ? entry.name + "/" : entry.name));
  } catch {
    return [];
  }
}

/**
 * The folder a Cowork turn writes its deliverable into: the sibling `outputs` of the session's `host-cwd`
 * (<userData>/cowork-sessions/<storage>/outputs), or null for any other thread (never a user folder).
 */
export function coworkOutputsDir(fs, cwd, { platform = process.platform } = {}) {
  if (typeof cwd !== "string" || !cwd) return null;
  const p = platform === "win32" ? nodePath.win32 : nodePath.posix;
  const leaf = p.basename(cwd);
  if (platform === "win32" ? leaf.toLowerCase() !== "host-cwd" : leaf !== "host-cwd") return null;
  const outputs = p.join(p.dirname(cwd), "outputs");
  try {
    if (fs.statSync(outputs).isDirectory()) return outputs;
  } catch {}
  return null;
}

/**
 * Create an in-process local core.
 *   dataDir: folder of the thread store (local-core-threads.json)
 *   notify(method, params): sends a server notification (and the streamed events inside it)
 *   fs: injectable filesystem (tests)
 */
export function createLocalEngine({ dataDir = defaultDataDir(), notify = () => {}, now = () => Date.now(), fs = nodeFs, chunkMs = 20, randomId = randomUUID } = {}) {
  const storeFile = nodePath.join(dataDir, "local-core-threads.json");
  let db = { seq: 0, threads: {} };
  try {
    const loaded = JSON.parse(fs.readFileSync(storeFile, "utf8"));
    if (loaded && typeof loaded === "object" && loaded.threads && typeof loaded.threads === "object") db = { seq: Number(loaded.seq) || 0, threads: loaded.threads };
  } catch {}
  const persist = () => {
    const tmp = storeFile + "." + process.pid + "." + randomId().slice(0, 8) + ".tmp";
    try {
      fs.mkdirSync(dataDir, { recursive: true });
      const text = JSON.stringify(db);
      fs.writeFileSync(tmp, text);
      fsPaths.renameSyncRetry(tmp, storeFile, { rename: (a, b) => fs.renameSync(a, b) });
    } catch {
      try { fs.rmSync(tmp, { force: true }); } catch {}
    }
  };
  // Reconcile any persisted inProgress turns left behind by a crash or forced kill so threads never wedge on restart.
  let reconciled = false;
  for (const thread of Object.values(db.threads)) {
    if (!thread || typeof thread !== "object" || !Array.isArray(thread.turns)) continue;
    for (const turn of thread.turns) {
      if (turn && turn.status === "inProgress") {
        turn.status = "interrupted";
        turn.completedAt = seconds(now());
        thread.updatedAt = seconds(now());
        reconciled = true;
      }
    }
  }
  if (reconciled) persist();
  const runs = new Map(); // threadId -> { turn, cancelled, timers:Set, done:Promise }
  const loaded = new Set();
  const event = (method, params) => { try { notify(method, params); } catch {} };

  const turnView = (turn, full = true) => ({
    id: turn.id,
    items: full ? turn.items.map((item) => ({ ...item })) : [],
    itemsView: full ? "full" : "notLoaded",
    status: turn.status,
    error: turn.error ?? null,
    startedAt: turn.startedAt,
    completedAt: turn.completedAt ?? null,
    durationMs: turn.completedAt != null && turn.startedAt != null ? (turn.completedAt - turn.startedAt) * 1000 : null,
  });
  const threadView = (thread) => ({
    id: thread.id, cwd: thread.cwd, name: thread.name || "", createdAt: thread.createdAt, updatedAt: thread.updatedAt,
    turns: thread.turns.map((turn) => turnView(turn)), archived: thread.archived === true, historyMode: "legacy",
  });
  const metadataOnly = (thread) => ({ ...threadView(thread), turns: [] });

  function findThread(threadId) {
    const thread = typeof threadId === "string" ? db.threads[threadId] : null;
    if (!thread) throw rpcError(-32600, "thread not found");
    return thread;
  }
  function turnsPage(thread, p = {}) {
    const limit = Math.max(1, Math.min(200, Number(p.limit) || 25));
    const view = p.itemsView === "full" ? "full" : "summary";
    const ordered = p.sortDirection === "asc" ? [...thread.turns] : [...thread.turns].reverse();
    const from = p.cursor ? Number(String(p.cursor).replace("turns:", "")) || 0 : 0;
    const slice = ordered.slice(from, from + limit);
    const data = slice.map((turn) => {
      const full = turnView(turn, view === "full");
      return { ...full, itemsView: view, items: full.items };
    });
    const next = from + slice.length;
    return { data, nextCursor: next < ordered.length ? `turns:${next}` : null, backwardsCursor: slice.length ? `turns:${from}` : null };
  }
  function itemsPage(thread, p = {}) {
    const limit = Math.max(1, Math.min(500, Number(p.limit) || 100));
    const entries = [];
    for (const turn of thread.turns) for (const item of turn.items) entries.push({ turnId: turn.id, item: { ...item } });
    const scoped = p.turnId ? entries.filter((entry) => entry.turnId === p.turnId) : entries;
    const ordered = p.sortDirection === "desc" ? [...scoped].reverse() : scoped;
    const from = p.cursor ? Number(String(p.cursor).replace("items:", "")) || 0 : 0;
    const slice = ordered.slice(from, from + limit);
    const next = from + slice.length;
    return { data: slice, nextCursor: next < ordered.length ? `items:${next}` : null, backwardsCursor: slice.length ? `items:${from}` : null };
  }

  /** What the local turn does for the user and the reply text it streams. Honest about there being no model. */
  function planLocalTurn(thread, text) {
    const outputs = coworkOutputsDir(fs, thread.cwd);
    if (!outputs) {
      return {
        file: null,
        reply: [
          "Local Cowork engine (built in). There is no model connection in this build, so no language model ran this answer.",
          "",
          "This session was answered on this computer by the app's own JS backend. Cowork tasks also save a summary file into their outputs folder.",
        ].join("\n"),
      };
    }
    const stamp = new Date(now()).toLocaleString();
    const workspace = safeListDir(fs, thread.cwd);
    const existing = safeListDir(fs, outputs);
    const lines = [
      "# Cowork task summary",
      "",
      "- Engine: " + LOCAL_ENGINE + " (built in, " + LOCAL_ENGINE_VERSION + ")",
      "- Task: " + (thread.name || oneLine(text, 60) || "Cowork task"),
      "- When: " + stamp,
      "",
      "## Request",
      "",
      text || "(no text)",
      "",
      "## Session files",
      "",
      ...(workspace.length ? workspace.map((name) => "- " + name) : ["- (empty workspace)"]),
      "",
      "## Outputs folder before this turn",
      "",
      ...(existing.length ? existing.map((name) => "- " + name) : ["- (empty)"]),
      "",
      "## Status",
      "",
      "Produced by the built-in local engine. No model connection and no macOS VM were used.",
      "",
    ];
    const fileName = "local-cowork-summary.md";
    const file = nodePath.join(outputs, fileName);
    let written = true;
    try {
      fs.writeFileSync(file, lines.join("\n"));
    } catch {
      written = false;
    }
    const rel = written ? "outputs/" + fileName : null;
    return {
      file: written ? file : null,
      reply: [
        "Local Cowork engine (built in). There is no model connection in this build, so no language model ran this task.",
        "",
        written
          ? "I saved a summary of the request to " + rel + " in this task's outputs folder. It shows on the right and in the task's deliverables."
          : "I could not write into this task's outputs folder, so nothing was saved.",
        "",
        "Open the outputs card to see the file, or send another message to add to the summary.",
      ].join("\n"),
    };
  }

  function snapshotForRun(thread, turn) {
    return { ...thread, turns: thread.turns.map((t) => (t.id === turn.id ? { ...t } : t)) };
  }

  async function runTurn(threadId, turn, text, run) {
    const thread = db.threads[threadId];
    if (!thread) return;
    const { reply, file } = planLocalTurn(thread, text);
    const assistant = { id: "local-msg-" + randomId().slice(0, 8), type: "agentMessage", text: "", phase: null, memoryCitation: null, delivery: null, questions: null };
    turn.items.push(assistant);
    event("item/started", { threadId, turnId: turn.id, item: { ...assistant }, startedAtMs: now() });
    const chunkSize = 48;
    for (let i = 0; i < reply.length; i += chunkSize) {
      if (run?.cancelled) return;
      const delta = reply.slice(i, i + chunkSize);
      assistant.text += delta;
      event("item/agentMessage/delta", { threadId, turnId: turn.id, itemId: assistant.id, delta });
      if (chunkMs > 0) await new Promise((resolve) => { const t = setTimeout(resolve, chunkMs); t.unref?.(); run?.timers?.add(t); });
    }
    if (run?.cancelled) return;
    turn.status = "completed";
    turn.completedAt = seconds(now());
    thread.updatedAt = seconds(now());
    persist();
    event("item/completed", { threadId, turnId: turn.id, item: { ...assistant }, completedAtMs: now() });
    if (file) event("thread/updated", { threadId, cwd: thread.cwd, updatedAt: thread.updatedAt });
    runs.delete(threadId);
    event("turn/completed", { threadId, turn: turnView(turn) });
    drainQueue(thread);
  }

  function beginTurn(thread, input) {
    const active = thread.turns.at(-1);
    if (active && active.status === "inProgress") throw rpcError(-32600, "a turn is already active");
    const userItem = { id: "user-" + randomId().slice(0, 8), type: "userMessage", content: input };
    const turn = { id: "turn-" + randomId().slice(0, 8), status: "inProgress", items: [userItem], startedAt: seconds(now()), completedAt: null, error: null };
    thread.turns.push(turn);
    thread.updatedAt = seconds(now());
    loaded.add(thread.id);
    persist();
    const run = { turn, cancelled: false, timers: new Set() };
    runs.set(thread.id, run);
    const text = inputText(input);
    event("turn/started", { threadId: thread.id, turn: turnView(turn) });
    event("item/completed", { threadId: thread.id, turnId: turn.id, item: { ...userItem }, completedAtMs: now() });
    run.done = Promise.resolve().then(() => runTurn(thread.id, turn, text, run)).catch((error) => {
      runs.delete(thread.id);
      if (turn.status === "inProgress") {
        turn.status = "failed";
        turn.error = { message: error?.message || String(error), codexErrorInfo: null, additionalDetails: null };
        turn.completedAt = seconds(now());
        persist();
        event("turn/completed", { threadId: thread.id, turn: turnView(turn) });
      }
    });
    return turn;
  }

  function drainQueue(thread) {
    const queued = Array.isArray(thread.queue) ? thread.queue.shift() : null;
    if (!queued) return;
    persist();
    event("thread/queue/changed", { threadId: thread.id });
    try { beginTurn(thread, queued.input); } catch {}
  }
  const queueChanged = (thread) => event("thread/queue/changed", { threadId: thread.id });

  function cancelRun(thread, turnId, { drain = true } = {}) {
    const run = runs.get(thread.id);
    if (!run) {
      // Transition any stale persisted inProgress turn so turn/interrupt always unblocks a wedged thread.
      const stale = Array.isArray(thread.turns) ? thread.turns.at(-1) : null;
      if (stale && stale.status === "inProgress" && (!turnId || stale.id === turnId)) {
        stale.status = "interrupted";
        stale.completedAt = seconds(now());
        thread.updatedAt = seconds(now());
        persist();
        event("turn/completed", { threadId: thread.id, turn: turnView(stale) });
        if (drain) drainQueue(thread);
        return true;
      }
      return false;
    }
    if (turnId && run.turn.id !== turnId) return false;
    run.cancelled = true;
    for (const t of run.timers || []) clearTimeout(t);
    runs.delete(thread.id);
    const turn = run.turn;
    if (turn.status === "inProgress") {
      turn.status = "interrupted";
      turn.completedAt = seconds(now());
      thread.updatedAt = seconds(now());
      persist();
      event("turn/completed", { threadId: thread.id, turn: turnView(turn) });
    }
    if (drain) drainQueue(thread);
    return true;
  }

  async function handle(method, params = {}) {
    const p = params && typeof params === "object" ? params : {};
    switch (method) {
      case "initialize":
        return {
          userAgent: "openclaude-desktop-local-cowork/" + LOCAL_ENGINE_VERSION,
          codexHome: dataDir,
          platformFamily: process.platform === "win32" ? "windows" : process.platform === "darwin" ? "macos" : "unix",
          platformOs: process.platform,
          engine: LOCAL_ENGINE,
          engineVersion: LOCAL_ENGINE_VERSION,
          capabilities: {},
          configPath: storeFile,
        };
      case "model/list":
        return {
          data: [{
            id: LOCAL_MODEL_ID, model: LOCAL_MODEL_ID, displayName: LOCAL_MODEL_NAME, isDefault: true,
            defaultReasoningEffort: "medium",
            supportedReasoningEfforts: [{ reasoningEffort: "low" }, { reasoningEffort: "medium" }, { reasoningEffort: "high" }],
            serviceTiers: [],
          }],
          nextCursor: null,
        };
      case "account/read":
        return { account: null, requiresOpenaiAuth: false };
      case "account/rateLimits/read":
        return {};
      case "config/read":
        return { config: {}, origins: {}, layers: null };
      case "configRequirements/read":
        return {};
      case "collaborationMode/list":
        return { data: [] };
      case "thread/start": {
        const id = "local-cowork-" + randomId();
        const at = seconds(now());
        const thread = { id, cwd: typeof p.cwd === "string" && p.cwd ? p.cwd : nodeOs.homedir(), name: typeof p.name === "string" ? p.name : "", createdAt: at, updatedAt: at, turns: [], archived: false, historyMode: "legacy" };
        db.threads[id] = thread;
        db.seq++;
        loaded.add(id);
        persist();
        event("thread/started", { thread: metadataOnly(thread) });
        return { thread: metadataOnly(thread) };
      }
      case "thread/resume": {
        const thread = findThread(p.threadId);
        loaded.add(thread.id);
        if (p.excludeTurns) return { thread: metadataOnly(thread), initialTurnsPage: p.initialTurnsPage ? turnsPage(thread, p.initialTurnsPage) : null, turnsBackwardsCursor: null, itemsBackwardsCursor: null };
        return { thread: threadView(thread) };
      }
      case "thread/read": {
        const thread = findThread(p.threadId);
        return { thread: p.includeTurns ? threadView(thread) : metadataOnly(thread) };
      }
      case "thread/list": {
        const data = Object.values(db.threads).filter((t) => !!t.archived === !!p.archived).map(metadataOnly);
        return { data, nextCursor: null };
      }
      case "thread/name/set": {
        const thread = findThread(p.threadId);
        if (typeof p.name === "string" && p.name.trim()) {
          thread.name = p.name.trim().slice(0, 200);
          thread.updatedAt = seconds(now());
          persist();
          event("thread/name/updated", { threadId: thread.id, threadName: thread.name });
        }
        return {};
      }
      case "thread/archive": {
        const thread = findThread(p.threadId);
        thread.archived = true;
        thread.updatedAt = seconds(now());
        loaded.delete(thread.id);
        persist();
        return {};
      }
      case "thread/unarchive": {
        const thread = findThread(p.threadId);
        thread.archived = false;
        thread.updatedAt = seconds(now());
        persist();
        return {};
      }
      case "thread/delete": {
        const thread = findThread(p.threadId);
        const active = runs.get(p.threadId);
        if (active) {
          active.cancelled = true;
          for (const t of active.timers || []) clearTimeout(t);
          runs.delete(p.threadId);
        }
        delete db.threads[thread.id];
        loaded.delete(thread.id);
        persist();
        return {};
      }
      case "thread/unsubscribe":
        return {};
      case "thread/turns/list":
        return turnsPage(findThread(p.threadId), p);
      case "thread/items/list":
        return itemsPage(findThread(p.threadId), p);
      case "thread/goal/get":
        return { goal: null };
      case "thread/goal/set":
      case "thread/goal/clear":
        return {};
      case "turn/start": {
        const thread = findThread(p.threadId);
        const turn = beginTurn(thread, p.input);
        return { turn: turnView(turn) };
      }
      case "turn/interrupt": {
        const thread = findThread(p.threadId);
        cancelRun(thread, p.turnId);
        return {};
      }
      case "turn/steer": {
        const thread = findThread(p.threadId);
        const turn = thread.turns.at(-1);
        if (!turn || turn.status !== "inProgress") throw rpcError(-32600, "no active turn");
        if (p.expectedTurnId && p.expectedTurnId !== turn.id) throw rpcError(-32600, "expected active turn id `" + p.expectedTurnId + "` but found `" + turn.id + "`");
        const item = { id: "user-" + randomId().slice(0, 8), type: "userMessage", content: p.input };
        turn.items.push(item);
        persist();
        event("item/completed", { threadId: thread.id, turnId: turn.id, item: { ...item }, completedAtMs: now() });
        return { turnId: turn.id };
      }
      case "thread/queue/list":
        return { data: (findThread(p.threadId).queue || []).map((entry) => ({ ...entry })), nextCursor: null };
      case "thread/queue/add": {
        const thread = findThread(p.threadId);
        const entry = { id: "queued-" + randomId().slice(0, 8), input: p.input, clientUserMessageId: p.clientUserMessageId };
        thread.queue = [...(thread.queue || []), entry];
        persist();
        queueChanged(thread);
        const active = thread.turns.at(-1);
        if (!active || active.status !== "inProgress") queueMicrotask(() => drainQueue(thread));
        return { queuedSubmission: entry };
      }
      case "thread/queue/delete": {
        const thread = findThread(p.threadId);
        const before = (thread.queue || []).length;
        thread.queue = (thread.queue || []).filter((entry) => entry.id !== p.queuedSubmissionId);
        if (thread.queue.length === before) throw rpcError(-32600, "queued submission not found");
        persist();
        queueChanged(thread);
        return {};
      }
      case "thread/queue/update": {
        const thread = findThread(p.threadId);
        const entry = (thread.queue || []).find((item) => item.id === p.queuedSubmissionId);
        if (!entry) throw rpcError(-32600, "queued submission not found");
        entry.input = p.input;
        persist();
        queueChanged(thread);
        return { queuedSubmission: entry };
      }
      case "thread/queue/reorder": {
        const thread = findThread(p.threadId);
        const ids = Array.isArray(p.queuedSubmissionIds) ? p.queuedSubmissionIds : [];
        const byId = new Map((thread.queue || []).map((entry) => [entry.id, entry]));
        if (ids.length !== byId.size || ids.some((id) => !byId.has(id))) throw rpcError(-32600, "queued submission ids do not match the queue");
        thread.queue = ids.map((id) => byId.get(id));
        persist();
        queueChanged(thread);
        return {};
      }
      case "thread/queue/start": {
        const thread = findThread(p.threadId);
        if (!(thread.queue || []).length) throw rpcError(-32600, "queue is empty");
        const active = thread.turns.at(-1);
        if (active && active.status === "inProgress") throw rpcError(-32600, "a turn is already active");
        drainQueue(thread);
        return {};
      }
      default:
        throw rpcError(-32601, "Method not found: " + method);
    }
  }

  /** Test helper: waits until no turn of the thread is running. */
  async function waitForIdle(threadId, timeoutMs = 5000) {
    const start = Date.now();
    for (;;) {
      const run = runs.get(threadId);
      if (!run) return true;
      if (Date.now() - start > timeoutMs) return false;
      await Promise.race([run.done, new Promise((resolve) => setTimeout(resolve, 5))]);
    }
  }

  return { engine: LOCAL_ENGINE, dataDir, storeFile, handle, waitForIdle, thread: (id) => db.threads[id] || null, close: () => { for (const id of [...runs.keys()]) cancelRun(db.threads[id] || {}, null, { drain: false }); } };
}
