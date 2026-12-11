// ui-bugcheck environments-3: Worktree on a repository with no commits yet. The interactive starts (Home send,
// task proposals) did not ask for the official createWorktree start checks: `git worktree add … main` failed with a
// raw git error, no session started, and an empty .code/worktrees was left in the repository. They now ask for them
// (skipWithoutCommits): no worktree is made and the session starts in the folder itself.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { prepareWorktree } from "../electron/worktree-prepare.mjs";
import { launchProposal } from "../src/proposal-launch.mjs";

const run = promisify(execFile);

test("prepare-worktree with the start checks: an unborn repository makes nothing and answers null", async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "uibc-unborn-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const repo = path.join(root, "newapp");
  fs.mkdirSync(repo);
  await run("git", ["-C", repo, "init", "-q", "-b", "main"]);
  fs.writeFileSync(path.join(repo, "index.js"), "1\n");
  const config = { cwd: repo, worktreeBases: {}, worktreeDirectories: [] };
  const deps = { run, config, save() {}, approvedWorkspaceRoots: new Set(), prefix: "fixture/" };
  assert.equal(await prepareWorktree({ cwd: repo, branch: "main", skipWithoutCommits: true }, deps), null);
  assert.equal(fs.existsSync(path.join(repo, ".code")), false, "no empty worktree folder is left");
  assert.deepEqual(config.worktreeDirectories, []);
});

test("the Home send asks for the start checks and starts in the folder when no worktree is made", () => {
  const main = fs.readFileSync(new URL("../src/main.jsx", import.meta.url), "utf8");
  const step = main.slice(main.indexOf('prepared = await call("prepare-worktree", {'), main.indexOf("// Branch step 2"));
  assert.match(step, /skipWithoutCommits: true,/);
  assert.match(step, /if \(prepared\) turnCwd = prepared;/);
  assert.match(step, /if \(prepared && !stay && sendSequence === loadSeq\.current\) \{\n\s+setCwd\(turnCwd\);\n\s+setWorktree\(false\);/);
});

test("a task proposal in a repository with no commits starts in place", async () => {
  const log = [];
  const call = async (name, payload) => { log.push([name, payload]); return name === "workspace-info" ? { isRepo: true, branch: "main" } : name === "prepare-worktree" ? null : {}; };
  const rpc = async (method, params) => (method === "thread/start" ? { thread: { id: "thr_child", cwd: params.cwd } } : {});
  const result = await launchProposal({ parentId: "thr_parent", cwd: "/work/newapp", title: "T", prompt: "Do it", useWorktree: true, permissionMode: "default" }, {
    call, rpc, toHostPermission: () => "ask", threadStartParams: ({ cwd }) => ({ cwd }), turnStartParams: ({ cwd, prompt }) => ({ input: [{ type: "text", text: prompt }], cwd }),
    insertSession() {}, discardThread() {},
  });
  assert.deepEqual(log[1], ["prepare-worktree", { cwd: "/work/newapp", branch: "main", skipWithoutCommits: true }]);
  assert.equal(result.cwd, "/work/newapp");
  assert.equal(result.worktree, false);
});
