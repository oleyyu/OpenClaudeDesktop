// v0.1 fix (G2 follow-up, ported from v0.2/v0.3 main.jsx sessionAction): every renderer path that reaches
// sessionAction (sidebar menus, Sessions page, bulk runs) refuses a core action on another core's session before any
// RPC, with the "Open this session in {core} first." copy; app-kept actions (pin, mark read, groups…) still apply.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { foreignCoreOf, foreignActionAllowed } from "../src/foreign-sessions-model.mjs";
import zh from "../electron/i18n/zh-CN/index.mjs";

const main = fs.readFileSync(new URL("../src/main.jsx", import.meta.url), "utf8");

test("sessionAction checks the row's core before its switch", () => {
  const from = main.indexOf("  async function sessionAction(action, target, payload = {}) {");
  assert.ok(from > 0);
  const head = main.slice(from, main.indexOf("    switch (action) {", from));
  assert.match(head, /const foreignCore = foreignCoreOf\(target, sessionsCoreRef\.current\);/);
  assert.match(head, /if \(foreignCore && !foreignActionAllowed\(action\)\) throw new Error\(t\("Open this session in \{core\} first\.", \{ core: coreLabel\(foreignCore\) \}\)\);/);
  assert.match(main, /import \{ foreignCoreOf, foreignActionAllowed, coreLabel,/);
});

test("core actions are refused for a foreign row, app-kept actions are not", () => {
  for (const action of ["archive", "unarchive", "delete", "rename", "fork", "set-model", "export", "share"]) assert.equal(foreignActionAllowed(action), false, action);
  for (const action of ["pin", "unpin", "mark-read", "mark-unread", "move-to-group", "pinned-order", "reveal-folder"]) assert.equal(foreignActionAllowed(action), true, action);
  assert.equal(typeof foreignCoreOf, "function");
  assert.equal(zh["Open this session in {core} first."], "请先在 {core} 中打开这个会话。");
});
