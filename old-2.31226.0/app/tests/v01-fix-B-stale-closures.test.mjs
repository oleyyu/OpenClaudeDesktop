// v0.1 fix group B: callbacks held past the render that made them (main.jsx).
// F20 the mount-time event listener sends a finished watch recording through the latest render's handler
// (watchRecordComplete), so its turn uses the current model, effort and permission, not the first render's.
// F21 the auto-continue timer retries through autoResumeFire, the latest render's retryFailedTurn.
// F23 a session sent from a Home reached with Back follows that Home; the forward branch is dropped
// (v0.3 ui-bugcheck-titlebar-nav-1).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const main = fs.readFileSync(new URL("../src/main.jsx", import.meta.url), "utf8");
const body = (name) => {
  const from = main.search(new RegExp(`\\n  (?:async )?function ${name}\\(`));
  assert.ok(from > 0, name);
  return main.slice(from + 1, main.indexOf("\n  }\n", from) + 4).trim();
};
// The mount-time ([] deps) effect that registers the core event listener.
const listenerEffect = main.slice(main.indexOf("    const handleEvent = (e) => {"), main.indexOf("\n  }, []);", main.indexOf("    const handleEvent = (e) => {")));

test("F20: the mount-time listener hands watch-record-complete to the latest render's handler", () => {
  assert.ok(listenerEffect.length > 0);
  assert.match(listenerEffect, /if \(e\.kind === "watch-record-complete"\) watchRecordComplete\.current\?\.\(e\);/);
  assert.doesNotMatch(listenerEffect, /turnOptions\(/, "no first-render turnOptions in the mount-time listener");
  // Assigned on every render (App body level, not inside an effect).
  assert.match(main, /\n  const watchRecordComplete = useRef\(null\);\n  watchRecordComplete\.current = \(e\) => \{\n/);
});

test("F20: each render's handler starts the turn with that render's turnOptions", () => {
  const from = main.indexOf("  watchRecordComplete.current = (e) => {");
  const source = main.slice(from + "  watchRecordComplete.current = ".length, main.indexOf("\n  };\n", from) + 4);
  const sent = [];
  const handlerFor = (options) => new Function("watchRecordRef", "currentRef", "rpc", "turnOptions", "workdirRef", "cwd", "toasts", "t", "WATCH_RECORD_COPY", "setDraft", `return (${source});`)(
    { current: { claimCompletion: () => true } }, { current: "s1" }, (method, params) => { sent.push([method, params]); return Promise.resolve(); },
    (turnCwd) => ({ ...options, cwd: turnCwd }), { current: "/w" }, "/home", null, (text) => text, {}, () => {});
  const ref = { current: handlerFor({ model: "", effort: "medium", approvalPolicy: "never" }) };
  ref.current = handlerFor({ model: "strong", effort: "high", approvalPolicy: "on-request" }); // a later render
  ref.current({ kind: "watch-record-complete", message: "Do what I showed", images: [{ path: "/tmp/a.png" }] });
  assert.equal(sent.length, 1);
  assert.equal(sent[0][0], "turn/start");
  assert.deepEqual({ model: sent[0][1].model, effort: sent[0][1].effort, approvalPolicy: sent[0][1].approvalPolicy, cwd: sent[0][1].cwd },
    { model: "strong", effort: "high", approvalPolicy: "on-request", cwd: "/w" });
  assert.deepEqual(sent[0][1].input.map((part) => part.type), ["text", "localImage"]);
});

test("F21: the auto-continue timer retries through the latest render's retryFailedTurn", () => {
  const at = main.indexOf("    if (!autoResume?.at) return undefined;");
  const effect = main.slice(main.lastIndexOf("useEffect(() => {", at) + "useEffect(".length, main.indexOf("}, [autoResume]);", at) + 1);
  const timers = [];
  const calls = [];
  const autoResumeFire = { current: (turnId) => calls.push(["arming render", turnId]) };
  const retryFailedTurn = (turnId) => calls.push(["arming render", turnId]);
  const arm = (autoResume) => new Function("autoResume", "setAutoResume", "currentRef", "autoResumeFire", "retryFailedTurn", "setTimeout", "clearTimeout", `return (${effect})();`)(
    autoResume, () => {}, { current: "s1" }, autoResumeFire, retryFailedTurn, (callback) => { timers.push(callback); return timers.length; }, () => {});
  arm({ threadId: "s1", turnId: "t9", at: Date.now() + 600000 });
  autoResumeFire.current = (turnId) => calls.push(["latest render", turnId]); // the user changed model / permission
  timers[0]();
  assert.deepEqual(calls, [["latest render", "t9"]]);
  // Assigned on every render (App body level).
  assert.match(main, /\n  const autoResumeFire = useRef\(null\);\n  autoResumeFire\.current = \(turnId\) => retryFailedTurn\(turnId\);\n/);
});

// F23: sendMessage's history step and travel() over a small in-memory model of the App's history state.
function makeApp() {
  const app = { history: [null], historyAt: 0, current: null };
  const scope = () => ({
    history: app.history, historyAt: app.historyAt, historyAtRef: { current: app.historyAt },
    setHistory: (update) => { app.history = typeof update === "function" ? update(app.history) : update; },
    setHistoryAt: (update) => { app.historyAt = typeof update === "function" ? update(app.historyAt) : update; },
    openSession: (id) => { app.current = id; }, noteSessionSwitch() {},
  });
  const build = (source, extra = {}) => { const all = { ...scope(), ...extra }; return new Function(...Object.keys(all), `return (${source});`)(...Object.values(all)); };
  const start = main.indexOf("          setCurrent(id);\n          currentRef.current = id;");
  const sendBlock = main.slice(main.indexOf("          pendingDraftWrite.current = null;", start), main.indexOf("          historyPushed = true;", start))
    .replace("pendingDraftWrite.current = null;", "").replace("forgetDraft(browserStorage(), homeDraftKey);", "");
  assert.match(sendBlock, /setHistoryAt\(/, "the Home send's history step located");
  return {
    app,
    send(id) { app.current = id; build(`() => { ${sendBlock} }`, { id })(); },
    navigate(id) { const at = app.historyAt; app.history = [...app.history.slice(0, at + 1), id]; app.historyAt = at + 1; app.current = id; },
    travel: (delta) => build(body("travel"))(delta),
    nav: () => ({ back: app.historyAt > 0, forward: app.historyAt < app.history.length - 1 }),
  };
}

test("F23: a session sent from a Home reached with Back follows that Home; its forward branch is dropped", () => {
  const app = makeApp();
  app.send("A");
  assert.deepEqual(app.nav(), { back: true, forward: false });
  app.travel(-1);
  assert.equal(app.app.current, null);
  app.send("C");
  assert.deepEqual(app.app.history, [null, "C"]);
  assert.deepEqual(app.nav(), { back: true, forward: false }, "Forward is not offered on the newest session");
  app.travel(-1);
  assert.equal(app.app.current, null, "Back from C is the Home that sent it");
  app.travel(1);
  assert.equal(app.app.current, "C", "Forward returns to C");
});

test("F23: History [Home, A, B], Back twice, send C: C is current and last", () => {
  const app = makeApp();
  app.navigate("A"); app.navigate("B");
  app.travel(-1); app.travel(-1);
  assert.equal(app.app.historyAt, 0);
  app.send("C");
  assert.deepEqual(app.app.history, [null, "C"]);
  assert.equal(app.app.historyAt, 1);
  assert.deepEqual(app.nav(), { back: true, forward: false });
});
