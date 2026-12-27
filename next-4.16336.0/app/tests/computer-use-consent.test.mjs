import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { createAgentToolsHost } from "../electron/agent-tools-host.cjs";
import { createAgentToolApproval } from "../electron/agent-tool-approval.cjs";

const main = fs.readFileSync(new URL("../electron/main.cjs", import.meta.url), "utf8");
const askSource = main.slice(main.indexOf("const BYPASS_KINDS ="), main.indexOf("const cardText ="));
const tools = ["app_click", "app_screenshot", "computer_batch", "list_apps", "release_full_control", "app_release"];
function setup(show, mode = "danger-full-access") {
  const calls = [], sheets = [], previews = [];
  const agentToolApproval = createAgentToolApproval({
    dialog: { async showMessageBox(options) { sheets.push(options); return { response: await show(options) }; } },
    windowFor: () => null, assistant: () => "OpenClaude", t: (s, v) => s.replace("{assistant}", v?.assistant),
  });
  const requestApproval = vm.runInNewContext(askSource + "\nagentToolAsk", {
    agentToolGroupEnabled: () => true, computerUseInUse: { begin: id => previews.push(id) },
    agentToolApproval, workflowToolService: { sessionAccess: async () => mode },
    require: () => ({ managedAsk: () => false }), agentToolCard: () => true,
  });
  const host = createAgentToolsHost({
    resolveSession: id => ({ id, cwd: "/work" }), requestApproval,
    modules: [{ group: "computer-use", tools: tools.map(name => ({
      name, description: name, handler(input) { calls.push({ name, input }); return "ok"; },
    })) }],
  });
  return { calls, sheets, previews, host, call: (name, input = {}) => host.call("thread", { name, arguments: input }) };
}

for (const mode of ["danger-full-access", "workspace-write"]) {
  test("one explicit answer per call, including reads in " + mode, async () => {
    const responses = [0, 1, undefined, 0];
    const { call, calls, sheets, previews } = setup(() => responses.shift(), mode);
    await call("app_click", { app: "Finder" });
    assert.equal((await call("app_click")).isError, true);
    assert.equal((await call("app_screenshot")).isError, true);
    await call("list_apps");
    assert.deepEqual(calls.map(c => c.name), ["app_click", "list_apps"]);
    assert.equal(sheets.length, 4);
    assert.deepEqual(previews, ["thread"]);
    assert.match(sheets[0].detail, /Finder/);
    assert.deepEqual(sheets[0].buttons, ["Allow once", "Don’t allow"]);
    assert.equal(sheets[0].cancelId, 1);
    assert.equal(sheets[0].defaultId, 1);
  });
}

test("one batch prompt describes actions without leaking typed content", async () => {
  const { call, calls, sheets } = setup(() => 0);
  await call("computer_batch", { actions: [{ action: "type", text: "private" }, { action: "click" }] });
  assert.equal(sheets.length, 1);
  assert.match(sheets[0].detail, /type → click/);
  assert.doesNotMatch(sheets[0].detail, /private/);
  assert.equal(calls.length, 1);
});

test("disabling while waiting invalidates even a late Allow", async () => {
  const entered = Promise.withResolvers(), answer = Promise.withResolvers();
  const { host, call, calls, previews } = setup(() => { entered.resolve(); return answer.promise; });
  const pending = call("app_click");
  await entered.promise;
  assert.equal(calls.length, 0);
  assert.deepEqual(previews, []);
  assert.equal(host.cancelComputerUse(), 1);
  answer.resolve(0);
  assert.equal((await pending).isError, true);
  assert.deepEqual(previews, []);
  assert.equal(calls.length, 0);
});

test("sheet errors deny control, releasing remains available", async () => {
  const { call, calls, sheets } = setup(() => { throw Error("no window"); });
  assert.equal((await call("list_apps")).isError, true);
  await call("app_release");
  await call("release_full_control");
  assert.equal(sheets.length, 1);
  assert.deepEqual(calls.map(c => c.name), ["app_release", "release_full_control"]);
});
