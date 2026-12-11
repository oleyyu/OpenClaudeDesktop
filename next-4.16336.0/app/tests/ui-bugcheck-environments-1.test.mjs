// ui-bugcheck environments-1: ⌘K › Projects set the folder and then navigate(null), whose openSession(null) put the
// Code Home's remembered folder (surfaceFolders) back in the same batch: the pick did nothing. The row now goes the
// way a Recent folder pick does (main's "folder" with the path, surfaceFolders, the saved environment cleared) and
// opens a New session only after that.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { parsers } from "../../tools/node_modules/prettier/plugins/babel.mjs";

const code = fs.readFileSync(new URL("../src/main.jsx", import.meta.url), "utf8");
function constant(name) {
  const ast = parsers.babel.parse(code), matches = [];
  const visit = (node) => {
    if (!node || typeof node !== "object") return;
    if (node.type === "VariableDeclarator" && node.id?.name === name) matches.push(node);
    for (const value of Object.values(node)) if (Array.isArray(value)) value.forEach(visit); else if (value && typeof value === "object") visit(value);
  };
  visit(ast);
  assert.equal(matches.length, 1);
  return code.slice(matches[0].init.start, matches[0].init.end);
}

test("the palette's Projects row is a Recent folder pick that opens a New session", async () => {
  assert.match(code, /onProject=\{\(dir\) => pickRecentFolder\(dir, \{ open: true \}\)\}/);
  const events = [];
  const surfaceFolders = { current: { code: "/ws/alpha" } };
  let cwd = "/ws/alpha";
  const scope = {
    modeRef: { current: "code" }, surfaceFolders,
    call: async (name, payload) => { events.push(["call", name, payload]); return payload.path; },
    savedEnvironments: { run: async (op) => { events.push(["environment", op]); } },
    setBoot() {}, setError: (message) => events.push(["error", message]),
    setCwd: (dir) => { cwd = dir; events.push(["cwd", dir]); },
    // openSession(null) restores the surface's remembered folder (main.jsx openSession).
    navigateRef: { current: (id) => { events.push(["navigate", id]); if (!id) scope.setCwd(surfaceFolders.current.code); } },
    navigate() { throw new Error("navigateRef is used"); },
  };
  const pick = Function(...Object.keys(scope), `return (${constant("pickRecentFolder")});`)(...Object.values(scope));
  pick("/ws/betaproj", { open: true });
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.deepEqual(events[0], ["call", "folder", { surface: "code", path: "/ws/betaproj" }]);
  assert.deepEqual(events[1], ["environment", { op: "select", id: null }]);
  assert.equal(surfaceFolders.current.code, "/ws/betaproj");
  assert.deepEqual(events.slice(-2), [["navigate", null], ["cwd", "/ws/betaproj"]]);
  assert.equal(cwd, "/ws/betaproj");
  // A Recent folder pick on Home (no `open`) still stays where it is.
  events.length = 0;
  pick("/ws/alpha");
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(events.some((event) => event[0] === "navigate"), false);
});
