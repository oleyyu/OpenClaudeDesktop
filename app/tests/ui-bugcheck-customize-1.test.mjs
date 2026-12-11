// ui-bugcheck customize-1: each window's Customize store lists skills for its own cwd, but the main process kept a
// single allow-list that every listing replaced — after a popout listed project B, the main window's project-A skill
// failed with "Unknown skill." on open and toggle.
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { createCustomizeOperations } = require("../electron/customize-operations.cjs");

const A = "/tmp/uibc-proj-a", B = "/tmp/uibc-proj-b";
const shared = { name: "shared", path: "/fake-home/.codex/skills/shared/SKILL.md", scope: "user", enabled: true };
const deployA = { name: "deploy-a", path: `${A}/.codex/skills/deploy-a/SKILL.md`, scope: "repo", enabled: true };
const cmdA = { name: "review", path: "command:review", scope: "repo", enabled: true, codeDesktop: { template: "A template" } };
const cmdB = { name: "review", path: "command:review", scope: "repo", enabled: true, codeDesktop: { template: "B template" } };

function makeOwner(engine = "codex") {
  return {
    serverInfo: { engine }, start: async () => {},
    async request(method, params) {
      if (method === "skills/list") {
        const cwd = params.cwds?.[0];
        return { data: [{ cwd, skills: cwd === A ? [shared, deployA, cmdA] : [shared, cmdB], errors: [] }] };
      }
      if (method === "skills/config/write") return { effectiveEnabled: params.enabled };
      throw new Error("unexpected " + method);
    },
  };
}

function makeOps(getOwner) {
  return createCustomizeOperations({
    getClient: getOwner, getConfig: () => ({ threadIds: [] }), knownCwd: (c) => c,
    stat: async () => ({ isFile: () => true, size: 10, mtimeMs: 0 }), readFile: async () => "body",
  });
}

test("a skill listed for one window's cwd stays usable after another window lists a different cwd", async () => {
  const owner = makeOwner();
  const ops = makeOps(() => owner);
  await ops.run({ operation: "skills", cwd: A });
  await ops.run({ operation: "skills", cwd: B });
  assert.equal((await ops.run({ operation: "skill-file", path: deployA.path })).content, "body");
  assert.deepEqual(await ops.run({ operation: "skill-toggle", path: deployA.path, enabled: false, cwd: A }), { effectiveEnabled: false });
  assert.equal(ops.knownSkillPaths.has(deployA.path), true, "Show in Finder check");
  // The most recent listing's template wins for a shared command path.
  assert.equal((await ops.run({ operation: "skill-file", path: "command:review" })).content, "B template");
  await ops.run({ operation: "skills", cwd: A });
  assert.equal((await ops.run({ operation: "skill-file", path: "command:review" })).content, "A template");
});

test("paths never listed, or listed only by a previous core, are still refused", async () => {
  let owner = makeOwner("codex");
  const ops = makeOps(() => owner);
  await assert.rejects(ops.run({ operation: "skill-toggle", path: deployA.path, enabled: false }), /Unknown skill/);
  await ops.run({ operation: "skills", cwd: A });
  owner = makeOwner("opencode");
  await ops.run({ operation: "skills", cwd: B });
  await assert.rejects(ops.run({ operation: "skill-file", path: deployA.path }), /Unknown skill/);
  await assert.rejects(ops.run({ operation: "skill-toggle", path: "/etc/passwd", enabled: false }), /Unknown skill/);
});
