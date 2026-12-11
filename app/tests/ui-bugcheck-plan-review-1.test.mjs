// ui-bugcheck plan-review-1: comments left in a popped-out Plan pane stayed in that window's renderer: the main
// window's plan card never sent them with Revise, and docking the pane back lost them. The pane window now relays its
// changes to the main window showing the session (popout-plan-comments), which mirrors its list back (popout-sync).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { planCommentsStore, planFeedbackWithComments } from "../src/inline-comments.mjs";

test("a pane window relays its own changes; the main window applies them without relaying back", () => {
  const relayed = [];
  const stop = planCommentsStore.relayTo((change) => relayed.push(change));
  const id = planCommentsStore.add("s1", { quote: "Step one", text: "popout comment", startOffset: 0, endOffset: 8 });
  planCommentsStore.edit("s1", id, "edited");
  stop();
  assert.deepEqual(relayed.map((change) => change.op), ["add", "edit"]);
  assert.deepEqual(relayed[0], { op: "add", threadId: "s1", entry: { id, quote: "Step one", text: "popout comment", startOffset: 0, endOffset: 8 } });
  planCommentsStore.clear("s1");
  // The main window: the relayed changes land in its store (no relay set there), so Revise carries them.
  assert.equal(planCommentsStore.apply("main-s", relayed[0]), true);
  assert.equal(planCommentsStore.apply("main-s", relayed[0]), false, "the same comment once");
  planCommentsStore.apply("main-s", { op: "edit", id, text: "edited" });
  assert.equal(planFeedbackWithComments("typed", planCommentsStore.get("main-s")), "On selected text:\n> Step one\nedited\n\ntyped");
  planCommentsStore.apply("main-s", { op: "remove", id });
  assert.deepEqual(planCommentsStore.get("main-s"), []);
  assert.equal(planCommentsStore.apply("main-s", { op: "add", entry: { id: "../bad", text: "x" } }), false, "malformed entries are refused");
});

test("the pane window mirrors the main window's list", () => {
  let changes = 0;
  const stop = planCommentsStore.subscribe(() => changes++);
  planCommentsStore.replace("s2", [{ id: "c1", quote: "q", text: "kept" }, { id: "c2", text: "" }]);
  assert.deepEqual(planCommentsStore.get("s2"), [{ id: "c1", quote: "q", text: "kept" }]);
  planCommentsStore.replace("s2", [{ id: "c1", quote: "q", text: "kept" }]);
  assert.equal(changes, 1, "an unchanged list does not re-render");
  planCommentsStore.replace("s2", []);
  assert.deepEqual(planCommentsStore.get("s2"), []);
  stop();
});

test("wiring: the pane window relays, main routes to the window showing the session, the main window syncs back", () => {
  const main = fs.readFileSync(new URL("../src/main.jsx", import.meta.url), "utf8");
  const electron = fs.readFileSync(new URL("../electron/main.cjs", import.meta.url), "utf8");
  const actions = new Set(JSON.parse(electron.match(/const POPOUT_ACTIONS = new Set\((\[[^\]]*\])\)/)[1]));
  assert.ok(actions.has("popout-plan-comments"));
  const handler = electron.slice(electron.indexOf('case "popout-plan-comments": {'), electron.indexOf('case "popout-always-on-top":'));
  assert.match(handler, /if \(!entry \|\| entry\.window\.isDestroyed\(\) \|\| entry\.pane !== "plan"\) throw/);
  assert.match(handler, /windowRegistry\.windowsShowing\(entry\.sessionId\)/);
  assert.match(handler, /windowRegistry\.send\(target, \{ kind: "plan-comments", sessionId: entry\.sessionId, change: clean \}\)/);
  assert.match(electron, /\.\.\.\(p\.pane === "plan" && Array\.isArray\(p\.comments\) && p\.comments\.length <= 500 \? \{ comments: p\.comments \} : \{\}\)/);
  assert.match(main, /if \(e\.kind === "plan-comments" && side === 0 && typeof e\.sessionId === "string"\) planCommentsStore\.apply\(e\.sessionId, e\.change\);/);
  assert.match(main, /commentsEnabled: planCommentsOpen\(entry\.sessionId\) \}, comments: planCommentsStore\.get\(entry\.sessionId\) \}\)/);
  assert.match(main, /return popouts\.some\(\(entry\) => entry\.pane === "plan"\) \? planCommentsStore\.subscribe\(sync\) : undefined;/);
  const popout = main.slice(main.indexOf("function PopoutApp("), main.indexOf("const popoutQuery"));
  assert.match(popout, /if \(Array\.isArray\(event\.comments\)\) planCommentsStore\.replace\(sessionId, event\.comments\);/);
  assert.match(popout, /return planCommentsStore\.relayTo\(\(\{ threadId, \.\.\.change \}\) => \{\n\s+if \(threadId === sessionId\) call\("popout-plan-comments", \{ change \}\)/);
});
