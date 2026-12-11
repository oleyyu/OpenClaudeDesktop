// Diff overview ("Explain changes"), the main-process pipeline: Claude Desktop 18.57950.2 main-diff-overview
// createDiffOverviewApi (explain / cancel, the "retrying" and "checking" events) and Ue (draw → fix proofs → check →
// correct → fix proofs), on OpenClaude Desktop's cores instead of a Claude Agent SDK query.
//
// Each of the four prompts runs as one hidden, ephemeral, tool-less turn on the session's own core, as Codex's
// temporary structured requests do (native-thread-title.cjs; chat-memory.mjs createHiddenTurns): thread/start
// (approvals never, read-only, ephemeral, no dynamic tools, environments or roots) with
//   - a native core (Codex): every feature and MCP server off (HIDDEN_THREAD_CODEX_CONFIG + mcpServersOff) and the
//     prompt as baseInstructions (personality none), so nothing else reaches the model;
//   - a bridged core (DeepSeek Harness, OpenCode, Antigravity, …): codeDesktop.tools turning every tool and server off
//     (needs capabilities.toolSelection) and customization.systemPrompt replacing the coding prompt (or, without
//     customization, the prompt ahead of the request);
// then turn/start, the last agent message as the reply, and the thread let go of (thread/unsubscribe for an ephemeral
// thread, else thread/delete, thread/archive when that fails). observe(event) keeps every event of such a thread in main,
// so it is never a session, never in history and never in the sidebar. A core without toolSelection can't run a turn
// without tools: the overview is refused ("unavailable"), never run with tools on.
//
// The official asks for JSON in the prompt and reads it from the reply (no output schema); so does this, so a core
// whose turn/start ignores outputSchema (capabilities.structuredOutput false: Antigravity, OpenCode 2.x) works the same.
// Where outputSchema is honoured (Codex, capabilities.structuredOutput true) the check step also sends its schema.
import { createRequire } from "node:module";
import {
  DRAW_PROMPT, CHECK_PROMPT, CORRECT_PROMPT, FIX_PROOFS_PROMPT, languageNote, readablePath, buildRequest, sessionExcerpt,
  readPicture, proven, checkRequest, correctRequest, fixProofsRequest, readFindings, withFixedProofs, overviewText, validFiles,
} from "./diff-overview-model.mjs";

const require = createRequire(import.meta.url);
const { mcpServersOff, hiddenThreadCodeDesktop, HIDDEN_THREAD_CODEX_CONFIG } = require("./native-thread-title.cjs");
const { coreCapabilities, coreForEngine } = require("./core-registry.mjs");

// Ce / J / De: the draw, check-or-correct and fix-proofs waits. Doubled from the official (one Claude model) because
// the cores' models answer at very different speeds; a reply cut off by the wait is "failed", as there.
export const TIMEOUTS = Object.freeze({ draw: 120000, check: 80000, fix: 40000, session: 10000 });
const DRAW_ATTEMPTS = 2; // Oe
const RETRY_CLEAR_MS = 15000; // Ee-ish: a retry notice goes after this long without another
const LINGER_MS = 60000; // events of a finished hidden thread (thread/deleted, status) are still swallowed this long
const MAX_REPLY = 256 * 1024;

const CHECK_SCHEMA = Object.freeze({
  type: "object", additionalProperties: false, required: ["findings"],
  properties: { findings: { type: "array", items: { type: "object", additionalProperties: false, required: ["what", "truth", "line", "matters"],
    properties: { what: { type: "string" }, truth: { type: "string" }, line: { type: "string" }, matters: { type: "boolean" } } } } },
});

/** Pe: a hidden turn's failure as the card's refusal. */
const REFUSAL = { cancelled: "cancelled", "signed-out": "signedOut", "limit-reached": "limitReached", "not-ready": "notReady", unavailable: "unavailable", failed: "failed" };

/** A failed turn's codexErrorInfo ("usageLimitExceeded" or {httpConnectionFailed: {…}}) → {reason, met?}. */
export function turnFailure(error) {
  const info = error?.codexErrorInfo, key = typeof info === "string" ? info : info && typeof info === "object" ? Object.keys(info)[0] : null;
  const message = typeof error?.message === "string" ? error.message : "";
  if (key === "usageLimitExceeded" || /usage limit|rate limit reached|quota/i.test(message)) return { reason: "limit-reached" };
  if (key === "unauthorized" || /unauthori[sz]ed|sign(?:ed)? ?in|log ?in again|401\b/i.test(message)) return { reason: "signed-out" };
  if (key === "serverOverloaded" || /overloaded|529\b/i.test(message)) return { reason: "failed", met: "overload" };
  if (key === "httpConnectionFailed" || key === "responseStreamConnectionFailed" || key === "responseStreamDisconnected" || key === "responseTooManyFailedAttempts")
    return { reason: "failed", met: "no response" };
  return { reason: "failed" };
}

/** An `error` notification with willRetry → the card's retry line ({attempt, maxRetries, error, httpStatus}). */
export function retryNotice(params) {
  const message = typeof params?.error?.message === "string" ? params.error.message : "";
  const counted = /(\d+)\s*\/\s*(\d+)/.exec(message);
  const info = params?.error?.codexErrorInfo, key = typeof info === "string" ? info : info && typeof info === "object" ? Object.keys(info)[0] : null;
  const status = info && typeof info === "object" ? Object.values(info)[0]?.httpStatusCode : undefined;
  return {
    ...(counted ? { attempt: Number(counted[1]), maxRetries: Number(counted[2]) } : {}),
    error: key === "serverOverloaded" || /overloaded/i.test(message) ? "overloaded" : key ?? "error",
    httpStatus: Number.isInteger(status) ? status : key === "httpConnectionFailed" || key === "responseStreamConnectionFailed" ? null : undefined,
  };
}

/**
 * @param {object} o
 * @param {() => any} o.getClient                    the connected core (main.cjs client)
 * @param {() => Promise<void>} [o.ready]           waits for the core to be up (client.start); throws when it can't start
 * @param {(event: object) => void} [o.emit]        {kind: "diff-overview", runId, event: "retrying"|"checking", retry?}
 * @param {() => string} [o.locale]                 the UI language (the prompts' reader line)
 * @param {(threadId: string) => boolean} [o.sessionOk]  a Code session of the connected core
 * @param {(threadId: string) => string|null} [o.model]  the model the hidden turns use (the session's)
 * @param {(owner: any) => string[]} [o.ownServers] MCP servers the app gave a native core (turned off too)
 * @param {(event: object) => void} [o.release]    re-delivers a held thread/started that wasn't ours
 * @param {(message: string) => void} [o.log]
 */
export function createDiffOverviewService({ getClient, ready = async () => {}, emit = () => {}, locale = () => "en-US", sessionOk = () => true,
  model = () => null, ownServers = () => [], release = () => {}, log = () => {}, timeouts = TIMEOUTS } = {}) {
  const runs = new Map(); // runId → AbortController
  const pending = new Map(); // hidden thread id → entry
  const ours = new Set(); // hidden thread ids (while running and LINGER_MS after)
  const held = [];
  const released = new WeakSet();
  let starting = 0;

  const native = (owner) => coreForEngine(owner?.serverInfo?.engine).kind === "native";
  /** null when the session's core can run the overview's hidden turns, else the refusal. */
  function refusal(owner, threadId) {
    if (!owner || typeof owner.request !== "function") return "notReady";
    if (typeof threadId !== "string" || !sessionOk(threadId)) return "unavailable";
    if (native(owner)) return null;
    if (!owner.serverInfo || typeof owner.serverInfo !== "object") return "notReady";
    return coreCapabilities(owner.serverInfo).toolSelection === true ? null : "unavailable";
  }

  function settleHeld() {
    for (let index = held.length - 1; index >= 0; index--) {
      const event = held[index];
      if (ours.has(event.params?.thread?.id)) { held.splice(index, 1); continue; }
      if (starting === 0) { held.splice(index, 1); released.add(event); try { release(event); } catch {} }
    }
  }
  function linger(threadId) {
    ours.add(threadId);
    const timer = setTimeout(() => { if (!pending.has(threadId)) ours.delete(threadId); }, LINGER_MS);
    timer.unref?.();
  }
  function finish(threadId, outcome) {
    const entry = pending.get(threadId);
    if (!entry) return;
    pending.delete(threadId);
    clearTimeout(entry.timer);
    clearTimeout(entry.retryTimer);
    entry.signal?.removeEventListener?.("abort", entry.abort);
    if (entry.retrying) entry.onRetry?.(null);
    linger(threadId);
    const owner = entry.owner;
    void (async () => {
      if (entry.ephemeral) { await owner.request("thread/unsubscribe", { threadId }).catch(() => {}); return; }
      try { await owner.request("thread/delete", { threadId }); }
      catch { await owner.request("thread/archive", { threadId }).catch(() => {}); }
    })();
    entry.settle({ ...outcome, text: entry.text });
  }

  /** One hidden tool-less turn → {ok: true, text} | {ok: false, reason, met?}. */
  async function hiddenTurn(owner, { threadId: sessionId, systemPrompt, prompt, timeoutMs, signal, schema, onRetry }) {
    if (signal?.aborted) return { ok: false, reason: "cancelled" };
    let chosen = null;
    try { chosen = model(sessionId); } catch {}
    if (typeof chosen !== "string" || !chosen || chosen.length > 200) chosen = null;
    const base = { ...(chosen ? { model: chosen } : {}), approvalPolicy: "never", sandbox: "read-only", ephemeral: true,
      dynamicTools: [], environments: [], selectedCapabilityRoots: [], runtimeWorkspaceRoots: [] };
    let extra = [];
    try { extra = (ownServers(owner) ?? []).filter((name) => typeof name === "string" && name); } catch { extra = []; }
    let params, text = prompt;
    if (native(owner)) {
      const servers = await mcpServersOff(owner, null, extra);
      if (!servers) return { ok: false, reason: "unavailable" };
      params = { ...base, personality: "none", baseInstructions: systemPrompt, developerInstructions: null, config: { ...HIDDEN_THREAD_CODEX_CONFIG, ...servers } };
    } else {
      const codeDesktop = await hiddenThreadCodeDesktop(owner, { extraServers: extra, systemPrompt });
      // Never a turn with tools: a bridge that can't turn them off doesn't run the overview.
      if (!codeDesktop?.tools) return { ok: false, reason: "unavailable" };
      params = { ...base, codeDesktop };
      if (codeDesktop.customization?.systemPrompt !== systemPrompt) text = `${systemPrompt}\n\n${prompt}`;
    }
    if (signal?.aborted) return { ok: false, reason: "cancelled" };
    let threadId, ephemeral = false;
    starting++;
    try {
      const response = await owner.request("thread/start", params);
      threadId = response?.thread?.id;
      ephemeral = response?.thread?.ephemeral === true;
      if (typeof threadId === "string" && threadId) ours.add(threadId);
    } catch { return { ok: false, reason: "failed" }; }
    finally { starting--; settleHeld(); }
    if (typeof threadId !== "string" || !threadId) return { ok: false, reason: "failed" };
    return new Promise((resolve) => {
      const entry = { owner, turnId: null, text: null, error: null, ephemeral, signal, onRetry, retrying: false,
        settle: (outcome) => resolve(outcome.reason ? { ok: false, reason: outcome.reason, ...(outcome.met ? { met: outcome.met } : {}) } : { ok: true, text: outcome.text ?? "" }) };
      entry.timer = setTimeout(() => {
        owner.request("turn/interrupt", { threadId, turnId: entry.turnId }).catch(() => {});
        finish(threadId, { reason: "failed" });
      }, timeoutMs);
      entry.timer.unref?.();
      entry.abort = () => { owner.request("turn/interrupt", { threadId, turnId: entry.turnId }).catch(() => {}); finish(threadId, { reason: "cancelled" }); };
      pending.set(threadId, entry);
      if (signal?.aborted) { entry.abort(); return; }
      signal?.addEventListener?.("abort", entry.abort, { once: true });
      owner.request("turn/start", { threadId, input: [{ type: "text", text, text_elements: [] }], ...(schema ? { outputSchema: schema } : {}) }).then((result) => {
        if (typeof result?.turn?.id === "string") entry.turnId = result.turn.id;
        const status = result?.turn?.status;
        if (status && status !== "inProgress") finish(threadId, status === "completed" ? {} : turnFailure(result.turn.error ?? entry.error));
      }, (error) => finish(threadId, turnFailure({ message: error?.message })));
    });
  }

  /** Every core event: true when it belongs to a hidden overview thread (main keeps it from the windows). */
  function observe(event) {
    if (event?.kind === "connection" && !event.connected) {
      for (const threadId of [...pending.keys()]) finish(threadId, { reason: "not-ready" });
      return false;
    }
    if (!event || released.has(event)) return false;
    const params = event.params || {};
    if (event.method === "thread/started") {
      const id = params.thread?.id;
      if (typeof id === "string" && ours.has(id)) return true;
      // A thread/started can come before thread/start answers: held while ours start, handed back if it isn't ours.
      if (starting > 0 && !params.thread?.forkedFromId) { held.push(event); return true; }
      return false;
    }
    const threadId = params.threadId ?? params.thread?.id;
    const entry = typeof threadId === "string" ? pending.get(threadId) : null;
    if (!entry) return typeof threadId === "string" && ours.has(threadId);
    const turnId = params.turnId ?? params.turn?.id;
    const mine = !entry.turnId || !turnId || turnId === entry.turnId;
    if (!mine) return true;
    if (event.method === "error") {
      if (params.willRetry === true) {
        entry.retrying = true;
        entry.onRetry?.(retryNotice(params));
        clearTimeout(entry.retryTimer);
        entry.retryTimer = setTimeout(() => { entry.retrying = false; entry.onRetry?.(null); }, RETRY_CLEAR_MS);
        entry.retryTimer.unref?.();
      } else entry.error = params.error ?? null;
      return true;
    }
    if (entry.retrying && /^item\//.test(event.method ?? "")) { entry.retrying = false; clearTimeout(entry.retryTimer); entry.onRetry?.(null); }
    if (event.method === "item/completed" && params.item?.type === "agentMessage" && typeof params.item.text === "string")
      entry.text = params.item.text.slice(0, MAX_REPLY);
    if (event.method === "turn/completed")
      finish(threadId, params.turn?.status === "completed" ? {} : turnFailure(params.turn?.error ?? entry.error));
    return true;
  }

  /** The session's last turns' items (thread/turns/list, else thread/read with its turns). */
  async function sessionItems(owner, threadId) {
    const within = (promise) => new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("timeout")), timeouts.session);
      timer.unref?.();
      promise.then((value) => { clearTimeout(timer); resolve(value); }, (error) => { clearTimeout(timer); reject(error); });
    });
    try {
      const page = await within(owner.request("thread/turns/list", { threadId, limit: 25, sortDirection: "desc", itemsView: "full" }));
      if (Array.isArray(page?.data)) return [...page.data].reverse().flatMap((turn) => (Array.isArray(turn?.items) ? turn.items : []));
    } catch {}
    try {
      const read = await within(owner.request("thread/read", { threadId, includeTurns: true }));
      return (read?.thread?.turns ?? []).slice(-25).flatMap((turn) => (Array.isArray(turn?.items) ? turn.items : []));
    } catch { return []; }
  }

  /** Ue: the pipeline. → {status, text?, met?}. */
  async function pipeline(params, signal, onRetry, onChecking) {
    const files = validFiles(params?.files);
    if (files.length === 0) return { status: "failed" };
    if (!buildRequest(files, () => true, readablePath).hasChanges)
      return { status: files.some((file) => !file.patch && file.additions + file.deletions > 0 && readablePath(file.path)) ? "failed" : "nothingToRead" };
    let owner = getClient();
    try { await ready(); owner = getClient(); } catch { return { status: signal.aborted ? "cancelled" : "notReady" }; }
    const refused = refusal(owner, params.threadId);
    if (refused) return { status: signal.aborted ? "cancelled" : refused };
    const structured = native(owner) || coreCapabilities(owner.serverInfo).structuredOutput === true;
    const session = params.withoutSession === true ? undefined : sessionExcerpt(await sessionItems(owner, params.threadId));
    const request = buildRequest(files, () => true, readablePath, session);
    if (!request.hasChanges) return { status: "readsLimited" };
    const note = languageNote(locale());
    const ask = (systemPrompt, prompt, timeoutMs, schema) => hiddenTurn(owner, { threadId: params.threadId, systemPrompt: systemPrompt + note, prompt, timeoutMs, signal, schema, onRetry });
    const refusedBy = (result) => ({ status: signal.aborted ? "cancelled" : REFUSAL[result.reason] ?? "failed", ...(result.met ? { met: result.met } : {}) });
    const draw = async (systemPrompt, prompt, timeoutMs) => {
      for (let attempt = 0; attempt < DRAW_ATTEMPTS; attempt++) {
        const result = await ask(systemPrompt, prompt, timeoutMs);
        if (!result.ok) return refusedBy(result);
        const picture = readPicture(result.text);
        if (picture) return picture;
        log(`[DiffOverview] reply was not the JSON asked for (len=${result.text.length})`);
      }
      return { status: "failed" };
    };
    let mayFix = true;
    const prove = async (picture) => {
      const checked = proven(picture, request);
      if (checked.unproven.length === 0 || !mayFix) return checked.picture;
      mayFix = false;
      const result = await ask(FIX_PROOFS_PROMPT, fixProofsRequest(request, picture, checked.unproven), timeouts.fix);
      if (!result.ok) onRetry(null);
      return result.ok ? proven(withFixedProofs(picture, result.text), request).picture : checked.picture;
    };
    const drawn = await draw(DRAW_PROMPT, request.prompt, timeouts.draw);
    if ("status" in drawn) return drawn;
    onChecking();
    let picture = await prove(drawn);
    const check = await ask(CHECK_PROMPT, checkRequest(request, picture), timeouts.check, structured ? CHECK_SCHEMA : undefined);
    const found = check.ok ? readFindings(check.text) : undefined;
    if (!found) { onRetry(null); log("[DiffOverview] went unchecked"); }
    else if (found.length > 0) {
      const corrected = await draw(CORRECT_PROMPT, correctRequest(request, picture, found), timeouts.check);
      if ("status" in corrected) return corrected;
      picture = await prove(corrected);
    }
    return signal.aborted ? { status: "cancelled" } : { status: "ok", text: { ...overviewText(picture, request), ...(session ? { fromSession: true } : {}) } };
  }

  /** explain {runId, threadId, files, withoutSession} → {status, text?, met?}; one run per runId. */
  async function explain(params) {
    const runId = typeof params?.runId === "string" && params.runId.length <= 100 ? params.runId : null;
    if (!runId || runs.has(runId)) return { status: "failed" };
    const controller = new AbortController();
    runs.set(runId, controller);
    const onRetry = (retry) => { try { emit({ kind: "diff-overview", runId, event: "retrying", retry: retry ?? null }); } catch { log("[DiffOverview] could not report a retry"); } };
    const onChecking = () => { try { emit({ kind: "diff-overview", runId, event: "checking" }); } catch { log("[DiffOverview] could not report the check"); } };
    try { return await pipeline(params, controller.signal, onRetry, onChecking); }
    catch (error) { log(`[DiffOverview] failed: ${error?.message ?? error}`); return { status: controller.signal.aborted ? "cancelled" : "failed" }; }
    finally { runs.delete(runId); }
  }

  return {
    explain,
    cancel: (runId) => { runs.get(runId)?.abort(); return { cancelled: runs.has(runId) }; },
    /** Whether the session's core can explain changes at all (without spending anything): {supported, refusal?}. */
    support: (threadId) => { const refused = refusal(getClient(), threadId); return refused ? { supported: false, refusal: refused } : { supported: true }; },
    observe,
    owns: (threadId) => ours.has(threadId),
    cancelAll: () => { for (const controller of runs.values()) controller.abort(); },
  };
}
