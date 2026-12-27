// Run in background on a running Bash card: which rows the official renderer's footer offers it on.
import { test } from "node:test";
import assert from "node:assert/strict";
import { backgroundableCommand, backgroundableCommandIds, sameIdSet } from "../src/command-background-model.mjs";

const cmd = (over) => ({ type: "commandExecution", id: "c1", status: "inProgress", processId: null, source: "agent", shell: "bash", command: "sleep 60", ...over });

test("a running foreground agent shell command is offered", () => {
  assert.equal(backgroundableCommand(cmd()), true);
  assert.equal(backgroundableCommand(cmd({ shell: "powershell" })), true);
});

test("finished, backgrounded, user, approval-blocked and Codex rows are not", () => {
  assert.equal(backgroundableCommand(cmd({ status: "completed" })), false);
  assert.equal(backgroundableCommand(cmd({ processId: "bash-3" })), false);
  assert.equal(backgroundableCommand(cmd({ source: "userShell" })), false);
  assert.equal(backgroundableCommand(cmd(), new Set(["c1"])), false);
  assert.equal(backgroundableCommand(cmd({ shell: undefined })), false);
  assert.equal(backgroundableCommand({ type: "fileChange", id: "f", status: "inProgress" }), false);
});

test("tool groups are flattened", () => {
  const rows = [cmd({ id: "a" }), { type: "fileToolGroup", toolGroup: [cmd({ id: "b" }), cmd({ id: "c", status: "completed" })] }];
  assert.deepEqual([...backgroundableCommandIds(rows)], ["a", "b"]);
  assert.deepEqual([...backgroundableCommandIds(null)], []);
});

test("sameIdSet compares content", () => {
  assert.equal(sameIdSet(new Set(["a"]), new Set(["a"])), true);
  assert.equal(sameIdSet(new Set(["a"]), new Set(["b"])), false);
  assert.equal(sameIdSet(null, null), true);
  assert.equal(sameIdSet(null, new Set()), false);
});
