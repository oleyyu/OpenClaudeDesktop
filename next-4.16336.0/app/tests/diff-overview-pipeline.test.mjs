// Diff overview ("Explain changes"): the main-process half (electron/diff-overview-model.mjs, diff-overview-service.mjs)
// against a fake core RPC. Synthetic diffs and sessions only.
import test from "node:test";
import assert from "node:assert/strict";
import {
  LIMITS, readablePath, buildRequest, sessionExcerpt, parseReply, readPicture, proven, proofLine, checkRequest, correctRequest,
  fixProofsRequest, readFindings, withFixedProofs, overviewText, patchBudget, languageNote, validFiles, repairJson, escapeTag,
  DRAW_PROMPT, CHECK_PROMPT, CORRECT_PROMPT, FIX_PROOFS_PROMPT,
} from "../electron/diff-overview-model.mjs";
import { createDiffOverviewService, turnFailure, retryNotice } from "../electron/diff-overview-service.mjs";

const PATCH = [
  "@@ -1,4 +1,5 @@",
  " export function upload(file) {",
  "-  return send(file);",
  "+  const result = retry(() => send(file), { times: 3 });",
  "+  return result;",
  " }",
].join("\n");
const FILE = { path: "src/upload.js", change: "modified", additions: 2, deletions: 1, patch: PATCH };
const PICTURE = {
  gates: [], title: "A failed upload tries again by itself",
  rows: [{ when: { text: "The connection drops during an upload", proof: ["export function upload(file) {"] },
    before: [{ text: "The upload stops", proof: ["return send(file);"] }],
    now: [{ text: "It tries again, up to 3 times", proof: ["retry(() => send(file), { times: 3 })"] }] }],
};

test("file filter: images, CSV files and likely-secret files are left out, code is read", () => {
  for (const path of ["src/a.ts", "lib/secret_sauce.py", "README.md", "app/electron/main.cjs", "styles/site.scss"]) assert.equal(readablePath(path), true, path);
  for (const path of ["assets/logo.png", "data/rows.csv", "data/rows.tsv", ".env", "config/.env.local", "deploy/prod.tfvars.json",
    "home/.docker/config.json", "keys/server.pem", "id_rsa", "conf/credentials.yml", "src/secrets.ts", "firebase-adminsdk-x.json", ".npmrc"])
    assert.equal(readablePath(path), false, path);
});

test("request: prompt assembly, data blocks, labels, session block, lines with signs and numbers", () => {
  const request = buildRequest([FILE, { path: "assets/logo.png", change: "added", additions: 0, deletions: 0, patch: "Binary files differ" }],
    () => true, readablePath, { asks: ["Make uploads retry"], last: "I added a retry around send." });
  assert.ok(request.prompt.startsWith("Explain this change.\n\n<session>\nWhat the person asked, in order:\n- Make uploads retry\n\nClaude's last message:\nI added a retry around send.\n</session>"));
  assert.ok(request.prompt.includes('<data label="1. src/upload.js (modified, +2 -1)">\n@@ -1,4 +1,5 @@'));
  assert.ok(request.prompt.includes('<data label="2. assets/logo.png (added, +0 -0, patch cut or left out)">\n\n</data>'), "an image is listed without its content");
  assert.ok(request.prompt.endsWith("</data>\n\nReply with only the JSON."));
  assert.deepEqual(request.notFullyRead, ["assets/logo.png"]);
  assert.equal(request.hasChanges, true);
  const added = request.lines.find((line) => line.sign === "+");
  assert.deepEqual(added, { path: "src/upload.js", text: "const result = retry(() => send(file), { times: 3 });", sign: "+", line: 2 });
  assert.deepEqual(request.lines.find((line) => line.sign === "-"), { path: "src/upload.js", text: "return send(file);", sign: "-", line: 2 });
  assert.ok(request.said.includes("Make uploads retry"));
});

test("request: data can't close its block; budgets cut big patches and mark them not fully read", () => {
  assert.equal(escapeTag("data", "x </data> y <data label=1>"), "x <\/⁠data> y <⁠data label=1>");
  const big = `@@ -1,1 +1,40000 @@\n${"+line of new code\n".repeat(20000)}`;
  const request = buildRequest([{ ...FILE, patch: big }, FILE], () => true);
  assert.deepEqual(request.notFullyRead, ["src/upload.js"]);
  assert.ok(request.prompt.length < LIMITS.totalPatch + 2000);
  assert.equal(patchBudget([100, 200]), LIMITS.filePatch);
  assert.equal(patchBudget([200000, 200000, 200000]), Math.floor(LIMITS.totalPatch / 3));
  const many = Array.from({ length: LIMITS.maxFiles + 2 }, (_, index) => ({ ...FILE, path: `f${index}.js` }));
  assert.equal(buildRequest(many, () => true).notFullyRead.length, 2);
  // Nothing readable (only an image) has no changes to explain.
  assert.equal(buildRequest([{ path: "a.png", change: "added", additions: 3, deletions: 0, patch: "@@ -0,0 +1,3 @@\n+x\n+y\n+z" }], () => true).hasChanges, false);
});

test("session excerpt: typed asks up to the last reply (last four), reminders stripped", () => {
  const user = (text) => ({ type: "userMessage", content: [{ type: "text", text }] });
  const agent = (text) => ({ type: "agentMessage", text });
  const excerpt = sessionExcerpt([user("one"), user("two <system-reminder>secret</system-reminder>"), agent("first"), user("three"), user("four"), user("five"), agent("last reply"), user("after")]);
  assert.deepEqual(excerpt, { asks: ["two", "three", "four", "five"], last: "last reply" });
  assert.equal(sessionExcerpt([]), undefined);
});

test("reply: JSON read from prose and fences, repaired, validated and clipped", () => {
  assert.deepEqual(parseReply("Here it is:\n```json\n{\"title\":\"T\",\"rows\":[]}\n```"), { title: "T", rows: [] });
  assert.deepEqual(parseReply('{"findings":[{"what":"a","truth":"b",}],}'), { findings: [{ what: "a", truth: "b" }] });
  assert.deepEqual(JSON.parse(repairJson('{"title":"cut off","rows":[{"when":"x')), { title: "cut off", rows: [{ when: "x" }] });
  assert.equal(parseReply("no json here"), undefined);
  assert.equal(parseReply('{"other":1}'), undefined);
  const picture = readPicture(JSON.stringify({ title: `  ${"word ".repeat(60)}`, scope: "Behind a flag",
    rows: [{ when: "x", before: [], now: [] }, { when: "Situation", now: ["a", "b", "c", "d"] }, "junk", { when: "S2", before: "gone" }, { when: "S3", now: "n" }, { when: "S4", now: "m" }] }));
  assert.equal(Array.from(picture.title).length, LIMITS.titleChars);
  assert.ok(picture.title.endsWith("…"));
  assert.deepEqual(picture.scope, { text: "Behind a flag", if: undefined, proof: [] });
  assert.equal(picture.rows.length, LIMITS.maxRows, "empty rows dropped, at most three");
  assert.equal(picture.rows[0].now.length, LIMITS.maxSteps);
  assert.equal(readPicture('{"title":""}'), undefined);
});

test("proofs: boxes link to their diff line; unproven boxes and rows go; fixed proofs are merged", () => {
  const request = buildRequest([FILE], () => true);
  const picture = readPicture(JSON.stringify(PICTURE));
  assert.deepEqual(proofLine(picture.rows[0].now[0], request, "+"), { path: "src/upload.js", text: "const result = retry(() => send(file), { times: 3 });", sign: "+", line: 2 });
  const checked = proven(picture, request);
  assert.equal(checked.unproven.length, 0);
  const wrong = readPicture(JSON.stringify({ ...PICTURE, rows: [{ ...PICTURE.rows[0], now: [{ text: "It gives up", proof: ["not in the diff at all"] }] }] }));
  const out = proven(wrong, request);
  assert.deepEqual(out.unproven, ["It gives up"]);
  assert.equal(out.picture.rows.length, 0, "a side whose every step is unproven drops the row");
  const fixed = withFixedProofs(wrong, JSON.stringify({ ...PICTURE, rows: [{ ...PICTURE.rows[0], now: [{ text: "It gives up", proof: ["retry(() => send(file), { times: 3 })"] }] }] }));
  assert.equal(proven(fixed, request).unproven.length, 0);
  const text = overviewText(checked.picture, request);
  assert.equal(text.summary, PICTURE.title);
  assert.deepEqual(text.scenes[0].now[0].place, { path: "src/upload.js", line: 2, side: "additions" });
  assert.deepEqual(text.scenes[0].before[0].place, { path: "src/upload.js", line: 2, side: "deletions" });
});

test("follow-up prompts: check, correct, fix proofs carry the request and the reply line; findings read", () => {
  const request = buildRequest([FILE], () => true);
  const picture = readPicture(JSON.stringify({ ...PICTURE, scope: { text: "Behind a flag", proof: [] } }));
  const check = checkRequest(request, picture);
  assert.ok(check.includes("THE DIAGRAM:\n\nHeadline: A failed upload tries again by itself   [tag: Behind a flag]\nRow 1: situation \"The connection drops during an upload\"\n  -> BEFORE (dashed, gone): The upload stops\n  -> NOW (green, new): It tries again, up to 3 times"));
  assert.ok(check.endsWith("\n\nReply with only the JSON."));
  assert.equal(check.split("Reply with only the JSON.").length, 2, "the draw request's own reply line is replaced");
  assert.ok(correctRequest(request, picture, ["- a"]).includes("FOUND:\n\n- a"));
  assert.ok(fixProofsRequest(request, picture, ["x"]).includes("Not found:\n\nx"));
  assert.deepEqual(readFindings('{"findings":[{"what":"W","truth":"T","line":"l","matters":true}]}'), ["- W\n  In truth: T"]);
  assert.equal(readFindings("nope"), undefined);
  assert.equal(languageNote("en-US"), "");
  assert.match(languageNote("zh-CN"), /^\n\nThe person reads Chinese/);
});

test("renderer files are validated", () => {
  const files = validFiles([{ path: "a.js", change: "weird", additions: -1, deletions: 2, patch: "x".repeat(70000) }, { path: "" }, null, { path: "b\0c" }]);
  assert.equal(files.length, 1);
  assert.equal(files[0].change, "modified");
  assert.equal(files[0].additions, 0);
  assert.equal(files[0].patch.length, LIMITS.requestPatch);
  assert.equal(files[0].patchCut, true);
});

test("turn failures and retries map to the card's refusals", () => {
  assert.deepEqual(turnFailure({ codexErrorInfo: "usageLimitExceeded" }), { reason: "limit-reached" });
  assert.deepEqual(turnFailure({ codexErrorInfo: "unauthorized" }), { reason: "signed-out" });
  assert.deepEqual(turnFailure({ codexErrorInfo: "serverOverloaded" }), { reason: "failed", met: "overload" });
  assert.deepEqual(turnFailure({ codexErrorInfo: { httpConnectionFailed: { httpStatusCode: null } } }), { reason: "failed", met: "no response" });
  assert.deepEqual(retryNotice({ error: { message: "Reconnecting... 2/5", codexErrorInfo: "serverOverloaded" }, willRetry: true }), { attempt: 2, maxRetries: 5, error: "overloaded", httpStatus: undefined });
});

// ---- the pipeline against a fake core -----------------------------------------------------------------------------

/**
 * A fake connected core: answers the hidden thread's requests and plays each turn's events through service.observe
 * (as main.cjs receive does). `replies(systemPrompt, text)` → the agent message, or {fail: codexErrorInfo}, or
 * {hang: true}; `kind` "bridge" (DeepSeek-like) or "native" (Codex).
 */
function fakeCore({ kind = "bridge", engine = "deepseek", capabilities = { toolSelection: true, customization: true }, replies, retryFirst = false } = {}) {
  const calls = [], seen = [], threads = new Map();
  let service, next = 0;
  const core = {
    serverInfo: kind === "native" ? { engine: "codex" } : { engine, capabilities },
    calls, seen,
    bind(value) { service = value; },
    async request(method, params) {
      calls.push({ method, params });
      if (method === "config/read") return { config: { mcp_servers: { docs: {} } } };
      if (method === "codeDesktop/tools/list") return { tools: [{ name: "code_desktop__x" }], servers: [{ name: "docs" }] };
      if (method === "thread/turns/list") return { data: [{ id: "t2", items: [{ type: "userMessage", content: [{ type: "text", text: "Make uploads retry" }] }, { type: "agentMessage", text: "Added a retry." }] }] };
      if (method === "thread/start") {
        const id = `hidden-${++next}`;
        const system = kind === "native" ? params.baseInstructions : params.codeDesktop?.customization?.systemPrompt;
        threads.set(id, { system });
        // A started notification before the answer (held by observe, then dropped as ours).
        seen.push(["thread/started", service.observe({ method: "thread/started", params: { thread: { id, ephemeral: kind === "native" } } })]);
        return { thread: { id, ephemeral: kind === "native" } };
      }
      if (method === "turn/start") {
        const thread = threads.get(params.threadId), turnId = `turn-${params.threadId}`;
        const reply = replies(thread.system, params.input[0].text, params);
        setTimeout(() => {
          const send = (event) => seen.push([event.method, service.observe(event)]);
          if (reply?.hang) return;
          if (retryFirst && thread.system.startsWith("You draw")) send({ method: "error", params: { threadId: params.threadId, turnId, willRetry: true, error: { message: "Reconnecting... 1/5", codexErrorInfo: "serverOverloaded" } } });
          if (reply?.fail) { send({ method: "turn/completed", params: { threadId: params.threadId, turn: { id: turnId, status: "failed", error: { message: "x", codexErrorInfo: reply.fail } } } }); return; }
          send({ method: "item/completed", params: { threadId: params.threadId, turnId, item: { type: "agentMessage", id: "m", text: reply } } });
          send({ method: "turn/completed", params: { threadId: params.threadId, turn: { id: turnId, status: "completed" } } });
        }, 1);
        return { turn: { id: turnId, status: "inProgress" } };
      }
      return {};
    },
  };
  return core;
}
const scripted = ({ draw = JSON.stringify(PICTURE), check = '{"findings":[]}', correct, fix } = {}) => (system) => {
  if (system.startsWith("You draw")) return typeof draw === "function" ? draw() : draw;
  if (system.startsWith("You check")) return check;
  if (system.startsWith("You correct")) return correct;
  return fix;
};
function service(core, extra = {}) {
  const events = [];
  const value = createDiffOverviewService({ getClient: () => core, emit: (event) => events.push(event), sessionOk: (id) => id === "s1", model: () => "model-x", ...extra });
  core.bind(value);
  return { value, events };
}

test("pipeline on a bridged core: draw → check, hidden tool-less threads, deleted afterwards, events kept from the windows", async () => {
  const core = fakeCore({ replies: scripted() });
  const { value, events } = service(core);
  const result = await value.explain({ runId: "r1", threadId: "s1", files: [FILE] });
  assert.equal(result.status, "ok");
  assert.equal(result.text.summary, PICTURE.title);
  assert.equal(result.text.fromSession, true);
  const starts = core.calls.filter((call) => call.method === "thread/start");
  assert.equal(starts.length, 2, "draw and check");
  for (const { params } of starts) {
    assert.equal(params.ephemeral, true); assert.equal(params.approvalPolicy, "never"); assert.equal(params.sandbox, "read-only");
    assert.deepEqual(params.dynamicTools, []); assert.equal(params.model, "model-x");
    assert.ok(params.codeDesktop.tools.disabled.includes("bash") && params.codeDesktop.tools.disabledServers.includes("docs"), "every tool and server off");
    assert.equal(params.codeDesktop.customization.instructions, null);
  }
  assert.equal(starts[0].params.codeDesktop.customization.systemPrompt, DRAW_PROMPT);
  assert.equal(starts[1].params.codeDesktop.customization.systemPrompt, CHECK_PROMPT);
  const turn = core.calls.find((call) => call.method === "turn/start");
  assert.ok(turn.params.input[0].text.startsWith("Explain this change.\n\n<session>"), "the system prompt is not repeated in the request");
  assert.equal(turn.params.outputSchema, undefined, "the draw asks for JSON in the prompt");
  await new Promise((resolve) => setTimeout(resolve, 5));
  assert.deepEqual(core.calls.filter((call) => call.method === "thread/delete").map((call) => call.params.threadId), ["hidden-1", "hidden-2"]);
  assert.ok(core.seen.every(([, swallowed]) => swallowed === true), "no hidden event reaches a window");
  assert.deepEqual(events.map((event) => event.event), ["checking"]);
  assert.equal(value.observe({ method: "thread/deleted", params: { threadId: "hidden-1" } }), true, "late events of a finished hidden thread are swallowed");
  assert.equal(value.observe({ method: "item/completed", params: { threadId: "s1", item: {} } }), false, "the session's own events pass");
});

test("pipeline: findings lead to a correction; unproven boxes get one fix-proofs turn", async () => {
  const unproven = { ...PICTURE, rows: [{ ...PICTURE.rows[0], now: [{ text: "It tries again", proof: ["not quite the line"] }] }] };
  const corrected = { ...PICTURE, title: "A failed upload is retried" };
  const core = fakeCore({ replies: scripted({ draw: JSON.stringify(unproven), check: '{"findings":[{"what":"x","truth":"y","line":"z","matters":true}]}',
    correct: JSON.stringify(corrected), fix: JSON.stringify(PICTURE) }) });
  const { value } = service(core);
  const result = await value.explain({ runId: "r2", threadId: "s1", files: [FILE] });
  assert.equal(result.status, "ok");
  assert.equal(result.text.summary, "A failed upload is retried");
  const systems = core.calls.filter((call) => call.method === "thread/start").map((call) => call.params.codeDesktop.customization.systemPrompt);
  assert.deepEqual(systems, [DRAW_PROMPT, FIX_PROOFS_PROMPT, CHECK_PROMPT, CORRECT_PROMPT]);
  assert.equal(result.text.scenes[0].now[0].text, "It tries again, up to 3 times");
});

test("pipeline: a reply that isn't JSON is drawn again once, then fails; a retry is reported", async () => {
  let draws = 0;
  const core = fakeCore({ replies: scripted({ draw: () => (++draws === 1 ? "Sure! Here is a picture." : JSON.stringify(PICTURE)) }), retryFirst: true });
  const { value, events } = service(core);
  assert.equal((await value.explain({ runId: "r3", threadId: "s1", files: [FILE] })).status, "ok");
  assert.equal(draws, 2);
  const retry = events.find((event) => event.event === "retrying" && event.retry);
  assert.deepEqual(retry.retry, { attempt: 1, maxRetries: 5, error: "overloaded", httpStatus: undefined });
  const failing = fakeCore({ replies: scripted({ draw: "never json" }) });
  assert.deepEqual(await service(failing).value.explain({ runId: "r4", threadId: "s1", files: [FILE] }), { status: "failed" });
});

test("pipeline: cancel interrupts the hidden turn and cleans it up", async () => {
  const core = fakeCore({ replies: () => ({ hang: true }) });
  const { value } = service(core);
  const running = value.explain({ runId: "r5", threadId: "s1", files: [FILE] });
  await new Promise((resolve) => setTimeout(resolve, 10));
  assert.deepEqual(value.cancel("r5"), { cancelled: true });
  assert.deepEqual(await running, { status: "cancelled" });
  await new Promise((resolve) => setTimeout(resolve, 5));
  assert.ok(core.calls.some((call) => call.method === "turn/interrupt"));
  assert.ok(core.calls.some((call) => call.method === "thread/delete"));
});

test("pipeline: refusals — tool-less turns impossible, foreign session, nothing to read, signed out, usage limit, overload", async () => {
  const noTools = fakeCore({ capabilities: { customization: true }, replies: scripted() });
  assert.deepEqual(await service(noTools).value.explain({ runId: "a", threadId: "s1", files: [FILE] }), { status: "unavailable" });
  assert.equal(noTools.calls.length, 0, "nothing is started on a core that can't turn its tools off");
  assert.deepEqual(service(noTools).value.support("s1"), { supported: false, refusal: "unavailable" });
  const core = fakeCore({ replies: scripted() });
  assert.deepEqual(await service(core).value.explain({ runId: "b", threadId: "other", files: [FILE] }), { status: "unavailable" });
  assert.deepEqual(await service(core).value.explain({ runId: "c", threadId: "s1", files: [{ path: "a.png", change: "added", additions: 1, deletions: 0, patch: "@@ -0,0 +1 @@\n+x" }] }), { status: "nothingToRead" });
  assert.deepEqual(await service(core).value.explain({ runId: "d", threadId: "s1", files: [] }), { status: "failed" });
  for (const [fail, expected] of [["unauthorized", { status: "signedOut" }], ["usageLimitExceeded", { status: "limitReached" }], ["serverOverloaded", { status: "failed", met: "overload" }]]) {
    const failing = fakeCore({ replies: () => ({ fail }) });
    assert.deepEqual(await service(failing).value.explain({ runId: fail, threadId: "s1", files: [FILE] }), expected);
  }
  const down = createDiffOverviewService({ getClient: () => null, sessionOk: () => true });
  assert.deepEqual(await down.explain({ runId: "e", threadId: "s1", files: [FILE] }), { status: "notReady" });
});

test("pipeline on a native core (Codex): features and MCP servers off, the prompt as baseInstructions, the check's schema", async () => {
  const core = fakeCore({ kind: "native", replies: scripted() });
  const { value } = service(core, { ownServers: () => ["code_desktop"] });
  const result = await value.explain({ runId: "n1", threadId: "s1", files: [FILE], withoutSession: true });
  assert.equal(result.status, "ok");
  assert.equal(result.text.fromSession, undefined, "a turn that isn't the latest is explained from the diff only");
  assert.ok(!core.calls.some((call) => call.method === "thread/turns/list"));
  const [draw, check] = core.calls.filter((call) => call.method === "thread/start");
  assert.equal(draw.params.baseInstructions, DRAW_PROMPT);
  assert.equal(draw.params.personality, "none");
  assert.equal(draw.params.config["features.shell_tool"], false);
  assert.equal(draw.params.config["mcp_servers.docs.enabled"], false);
  assert.equal(draw.params.config["mcp_servers.code_desktop.enabled"], false);
  assert.equal(check.params.baseInstructions, CHECK_PROMPT);
  const turns = core.calls.filter((call) => call.method === "turn/start");
  assert.equal(turns[0].params.outputSchema, undefined);
  assert.equal(turns[1].params.outputSchema.required[0], "findings");
  await new Promise((resolve) => setTimeout(resolve, 5));
  assert.equal(core.calls.filter((call) => call.method === "thread/unsubscribe").length, 2, "ephemeral threads are let go of");
});

test("pipeline: a bridge without customization gets the prompt ahead of the request; the reader's language goes in", async () => {
  const core = fakeCore({ engine: "acme", capabilities: { toolSelection: true }, replies: (system, text) => (text.startsWith("You draw") ? JSON.stringify(PICTURE) : '{"findings":[]}') });
  const { value } = service(core, { locale: () => "zh-CN" });
  assert.equal((await value.explain({ runId: "z", threadId: "s1", files: [FILE] })).status, "ok");
  const turn = core.calls.find((call) => call.method === "turn/start");
  assert.ok(turn.params.input[0].text.startsWith(DRAW_PROMPT));
  assert.ok(turn.params.input[0].text.includes("The person reads Chinese"));
});
