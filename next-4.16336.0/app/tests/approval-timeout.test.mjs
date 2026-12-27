import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { emptyApprovalTransport, reduceApprovalTransport } from "../src/approval-state.js";

const require = createRequire(import.meta.url);
const {
  APPROVAL_TIMEOUT_MS,
  APPROVAL_TIMEOUT_MESSAGE,
  supportsApprovalTimeout,
  isTimedOutApproval,
  timeoutResponse,
} = require("../electron/approval-timeout.cjs");
const { ApprovalLedger } = require("../electron/approval-transport.cjs");
const { CodexClient } = require("../electron/codex.cjs");
const { createAgentToolApproval } = require("../electron/agent-tool-approval.cjs");
const askModule = await import("../electron/agent-tools/ask.mjs");
const { coworkCardOptions } = await import("../electron/cowork-runtime/approval-policy.mjs");
const { CoworkSessions } = await import("../electron/cowork-runtime/session-service.mjs");

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function makeConnection(id = "conn-1", epoch = 1) {
  const sent = [];
  return {
    approvalConnectionId: id,
    approvalConnectionEpoch: epoch,
    closed: false,
    child: {
      stdin: {
        writable: true,
        write(line) {
          sent.push(JSON.parse(line));
        },
      },
    },
    sent,
  };
}

test("default timeout is 90 seconds and covers all user question / approval methods", () => {
  assert.equal(APPROVAL_TIMEOUT_MS, 90_000);
  assert.match(APPROVAL_TIMEOUT_MESSAGE, /90 seconds/);
  assert.match(APPROVAL_TIMEOUT_MESSAGE, /automatically rejected/);
  assert.match(APPROVAL_TIMEOUT_MESSAGE, /continue or stop/i);
  for (const method of [
    "item/tool/requestUserInput",
    "item/commandExecution/requestApproval",
    "item/fileChange/requestApproval",
    "item/permissions/requestApproval",
    "mcpServer/elicitation/request",
  ]) {
    assert.equal(supportsApprovalTimeout(method), true);
  }
  assert.equal(supportsApprovalTimeout("item/unknown/custom"), false);
});

test("timeoutResponse returns protocol-safe payloads for every core request type", () => {
  // OpenCode 1.x / 2.x / Cowork VM (declineFeedback: true) -> feedback inline, no extra steer.
  const withFeedback = timeoutResponse({
    method: "item/commandExecution/requestApproval",
    params: { threadId: "t1", turnId: "u1", codeDesktop: { declineFeedback: true } },
  });
  assert.deepEqual(withFeedback.response, {
    decision: "decline",
    codeDesktop: { feedback: APPROVAL_TIMEOUT_MESSAGE },
  });
  assert.equal(withFeedback.needsSteer, false);

  // Codex / DeepSeek / Antigravity (no declineFeedback) -> plain decline on wire, steer needed.
  const plainWire = timeoutResponse({
    method: "item/commandExecution/requestApproval",
    params: { threadId: "t1", turnId: "u1" },
  });
  assert.deepEqual(plainWire.response, { decision: "decline" });
  assert.equal(Object.hasOwn(plainWire.response, "codeDesktop"), false);
  assert.equal(plainWire.needsSteer, true);

  // File change approval without declineFeedback.
  const fileChange = timeoutResponse({
    method: "item/fileChange/requestApproval",
    params: { threadId: "t1", turnId: "u1" },
  });
  assert.deepEqual(fileChange.response, { decision: "decline" });
  assert.equal(fileChange.needsSteer, true);

  // Permissions approval denies all permissions.
  const perm = timeoutResponse({
    method: "item/permissions/requestApproval",
    params: { threadId: "t1", turnId: "u1", permissions: { network: true } },
  });
  assert.deepEqual(perm.response, { permissions: {}, scope: "turn" });
  assert.equal(perm.needsSteer, true);

  // MCP elicitation declines.
  const elicit = timeoutResponse({
    method: "mcpServer/elicitation/request",
    params: { threadId: "t1", turnId: "u1", mode: "form" },
  });
  assert.deepEqual(elicit.response, { action: "decline" });
  assert.equal(elicit.needsSteer, true);

  // AskUserQuestion / plan-review with free text enabled -> message in answers, no steer.
  const question = timeoutResponse({
    method: "item/tool/requestUserInput",
    params: {
      threadId: "t1",
      turnId: "u1",
      questions: [
        { id: "q0", question: "Pick one", isOther: true, options: [{ label: "A" }, { label: "B" }] },
        { id: "q1", question: "Why?", isOther: true, options: null },
      ],
    },
  });
  assert.deepEqual(question.response, {
    answers: {
      q0: { answers: [APPROVAL_TIMEOUT_MESSAGE] },
      q1: { answers: [APPROVAL_TIMEOUT_MESSAGE] },
    },
  });
  assert.equal(question.needsSteer, false);

  // Closed-choice question (isOther: false) -> empty answers + steer fallback.
  const closed = timeoutResponse({
    method: "item/tool/requestUserInput",
    params: {
      threadId: "t1",
      turnId: "u1",
      questions: [{ id: "q0", question: "Approach?", isOther: false, options: [{ label: "A" }, { label: "B" }] }],
    },
  });
  assert.deepEqual(closed.response, { answers: {} });
  assert.equal(closed.needsSteer, true);

  // Local agent tool approval carries timedOut marker and feedback.
  const localCmd = timeoutResponse(
    { method: "item/commandExecution/requestApproval", params: { threadId: "t1", turnId: "u1" } },
    { local: true }
  );
  assert.equal(isTimedOutApproval(localCmd.response), true);
  assert.equal(localCmd.response.decision, "decline");
  assert.equal(localCmd.response.codeDesktop.feedback, APPROVAL_TIMEOUT_MESSAGE);
  assert.equal(localCmd.needsSteer, true);
});

test("ApprovalLedger fires timeout callback once, updates renderer state, and clears on response/replay/invalidate", async () => {
  const events = [];
  const timedOut = [];
  const ledger = new ApprovalLedger((event) => events.push(event), {
    timeoutMs: 40,
    onTimeout: (entry) => {
      timedOut.push(entry.request.id);
      ledger.resolve(entry, "timeout");
    },
  });
  const conn = makeConnection("conn-a", 1);
  ledger.activate(conn);

  const req = {
    id: 1,
    method: "item/commandExecution/requestApproval",
    params: { threadId: "t1", turnId: "u1", command: "echo hi" },
  };
  const entry = ledger.register(req, conn);
  // Duplicate replay preserves pending entry and timer.
  const replayed = ledger.register(req, conn);
  assert.equal(replayed, entry);

  await sleep(75);
  assert.deepEqual(timedOut, [1]);
  assert.equal(ledger.pending.size, 0);

  // Renderer reducer accepts resolved event with reason "timeout".
  let state = { ...emptyApprovalTransport, approvals: [] };
  for (const event of events) {
    state = reduceApprovalTransport(state, event) ?? state;
  }
  assert.equal(state.approvals.length, 0);
  assert.equal(events.at(-1).reason, "timeout");

  // Answering before timeout cancels timer.
  const entry2 = ledger.register({ ...req, id: 2 }, conn);
  ledger.begin(entry2);
  ledger.resolve(entry2, "responded");
  await sleep(60);
  assert.deepEqual(timedOut, [1]);

  // Sending phase is not overridden by timeout.
  const entry3 = ledger.register({ ...req, id: 3 }, conn);
  ledger.begin(entry3);
  await sleep(60);
  assert.deepEqual(timedOut, [1]);
  ledger.resolve(entry3, "responded");

  // Invalidate cancels timer.
  ledger.register({ ...req, id: 4 }, conn);
  ledger.invalidate(conn, "disconnected");
  await sleep(60);
  assert.deepEqual(timedOut, [1]);
});

test("CodexClient sends rejection response on wire timeout and settles localApproval with timeout payload", async () => {
  const client = new CodexClient({ approvalTimeoutMs: 40 });
  const conn = makeConnection("conn-b", 2);
  client.connection = conn;
  client.approvalLedger.activate(conn);

  const timeouts = [];
  client.on("approvalTimeout", (info) => timeouts.push(info));

  // Wire request without declineFeedback.
  client.approvalLedger.register(
    {
      id: 10,
      method: "item/commandExecution/requestApproval",
      params: { threadId: "t1", turnId: "u1", command: "ls" },
    },
    conn
  );

  // Wire request with declineFeedback (OpenCode style).
  client.approvalLedger.register(
    {
      id: 11,
      method: "item/commandExecution/requestApproval",
      params: { threadId: "t1", turnId: "u1", command: "pwd", codeDesktop: { declineFeedback: true } },
    },
    conn
  );

  // Local AskUserQuestion.
  const localPromise = client.localApproval("item/tool/requestUserInput", {
    threadId: "t1",
    turnId: "u1",
    itemId: "ask-1",
    questions: [{ id: "q1", header: "Choice", question: "Which?", isOther: true, options: [{ label: "A" }, { label: "B" }] }],
  });

  const localResult = await localPromise;
  await sleep(30);

  assert.equal(isTimedOutApproval(localResult), true);
  assert.equal(localResult.codeDesktop.feedback, APPROVAL_TIMEOUT_MESSAGE);
  assert.deepEqual(conn.sent, [
    { id: 10, result: { decision: "decline" } },
    { id: 11, result: { decision: "decline", codeDesktop: { feedback: APPROVAL_TIMEOUT_MESSAGE } } },
  ]);
  const wirePlain = timeouts.find((item) => item.request.id === 10);
  const wireFb = timeouts.find((item) => item.request.id === 11);
  assert.equal(wirePlain.needsSteer, true);
  assert.equal(wireFb.needsSteer, false);
  const localEvent = timeouts.find((item) => item.local === true);
  assert.equal(localEvent.needsSteer, false);
});

test("native sheet fallback aborts and declines automatically after timeout", async () => {
  const ask = createAgentToolApproval({
    dialog: {
      showMessageBox(_win, options) {
        return new Promise((resolve) => {
          options.signal.addEventListener("abort", () => resolve({ response: 0 }), { once: true });
        });
      },
    },
    windowFor: () => ({ isDestroyed: () => false }),
    t: (s) => s,
    timeoutMs: 35,
  });

  assert.equal(await ask({ id: "s1" }, { kind: "terminal-command", command: "echo test" }), false);
  assert.deepEqual(await ask({ id: "s1" }, { kind: "workflow", name: "wf", description: "run" }), {
    approved: false,
    always: false,
  });
});

test("AskUserQuestion tool, coworkCardOptions, and CoworkSessionService deliver timeout message cleanly", async () => {
  // 1. AskUserQuestion returns timeout text as normal content so model can decide.
  const tool = askModule.tools[0];
  const toolOut = await tool.handler(
    {
      questions: [
        {
          header: "Mode",
          question: "Which mode?",
          options: [
            { label: "Fast", description: "Quick" },
            { label: "Full", description: "Thorough" },
          ],
        },
      ],
    },
    {
      questions: {
        ask: async () => ({
          answers: { q1: { answers: [APPROVAL_TIMEOUT_MESSAGE] } },
          codeDesktop: { timedOut: true, feedback: APPROVAL_TIMEOUT_MESSAGE },
        }),
      },
    }
  );
  assert.deepEqual(toolOut, { content: [{ type: "text", text: APPROVAL_TIMEOUT_MESSAGE }] });

  // 2. coworkCardOptions.settle throws exact timeout message without user-feedback wrapper.
  const card = coworkCardOptions({ kind: "terminal-command", command: "echo hi" }, { cowork: true });
  await assert.rejects(
    card.settle({
      approved: false,
      result: { decision: "decline", codeDesktop: { timedOut: true, feedback: APPROVAL_TIMEOUT_MESSAGE } },
    }),
    (err) => err.message === APPROVAL_TIMEOUT_MESSAGE
  );

  // 3. CoworkSessionService denies AskUserQuestion and command approvals on timeout with exact message.
  const responses = [];
  const service = new CoworkSessions({
    dataDir: "/tmp/cowork-timeout-test",
    host: {
      on: () => {},
      request: async (method, payload) => {
        if (method === "approval") responses.push(payload.response);
      },
    },
    approval: async (method) => {
      if (method === "item/tool/requestUserInput") {
        return {
          answers: { "0": { answers: [APPROVAL_TIMEOUT_MESSAGE] } },
          codeDesktop: { timedOut: true, feedback: APPROVAL_TIMEOUT_MESSAGE },
        };
      }
      return {
        decision: "decline",
        codeDesktop: { timedOut: true, feedback: APPROVAL_TIMEOUT_MESSAGE },
      };
    },
  });
  const live = { row: { thread: { id: "cw-1", cwd: "/tmp" }, approvedToolNames: [] }, turn: { id: "turn-1" } };
  service.live.set("cw-1", live);

  await service.handleApproval(live, {
    id: "cw-1:ask",
    request: {
      tool_name: "AskUserQuestion",
      tool_use_id: "tu-1",
      input: { questions: [{ header: "Q", question: "Continue?", options: [{ label: "Yes" }, { label: "No" }] }] },
    },
  });
  await service.handleApproval(live, {
    id: "cw-1:cmd",
    request: {
      tool_name: "Bash",
      tool_use_id: "tu-2",
      input: { command: "ls" },
    },
  });
  assert.deepEqual(responses, [
    { behavior: "deny", message: APPROVAL_TIMEOUT_MESSAGE },
    { behavior: "deny", message: APPROVAL_TIMEOUT_MESSAGE },
  ]);
});
