// ui-bugcheck titlebar-nav-1: Back / Forward history in main.jsx. A session sent from a Home reached with Back was
// appended at the end of the history while the pointer only moved one step: Forward stayed enabled and landed on the
// wrong page. It now follows the Home that sent it, dropping the forward branch, as navigate() does.
// The real functions are taken out of main.jsx (babel AST) and run over a small in-memory model of the App state.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { parsers } from "../../tools/node_modules/prettier/plugins/babel.mjs";
import { sessionsPageRoute, isSessionsPageRoute } from "../src/sessions-page-navigation.mjs";

const code = fs.readFileSync(new URL("../src/main.jsx", import.meta.url), "utf8");
const ast = parsers.babel.parse(code);
function findNode(test) {
  const matches = [];
  const visit = (node) => {
    if (!node || typeof node !== "object") return;
    if (test(node)) matches.push(node);
    for (const value of Object.values(node)) if (Array.isArray(value)) value.forEach(visit); else if (value && typeof value === "object") visit(value);
  };
  visit(ast);
  assert.equal(matches.length, 1);
  return code.slice(matches[0].start, matches[0].end);
}
const fn = (name) => findNode((node) => node.type === "FunctionDeclaration" && node.id?.name === name);
const constant = (name) => findNode((node) => node.type === "VariableDeclarator" && node.id?.name === name);

// The App state the history code reads: history, historyAt, current, mode, the project draft.
function makeApp() {
  const app = { history: [null], historyAt: 0, current: null, mode: "code", project: null, opened: [] };
  const refs = { currentRef: { current: null }, modeRef: { current: "code" }, projectDraftRef: { current: null } };
  const openSession = (id, options = {}) => {
    app.opened.push([id, options]);
    app.current = id; refs.currentRef.current = id;
    const surface = id ? "code" : options.surface ?? refs.modeRef.current;
    app.mode = surface; refs.modeRef.current = surface;
    app.project = id ? null : options.projectId ?? null; refs.projectDraftRef.current = app.project;
  };
  const env = () => ({
    ...refs, historyAt: app.historyAt, history: app.history, section: "new",
    setHistory: (update) => { app.history = typeof update === "function" ? update(app.history) : update; },
    setHistoryAt: (update) => { app.historyAt = typeof update === "function" ? update(app.historyAt) : update; },
    openSession, noteSessionSwitch() {}, closePeek() {}, setMenu() {}, setSection() {}, setDraftGroup() {}, setRoutineSelection() {},
    setSessionsPageSurface() {}, isSessionsPageRoute, sessionsPageRoute,
    guardFileEdits: () => false, splitStore: { getState: () => ({ open: false }) }, side: 0,
  });
  const build = (source, extra = {}) => {
    const scope = { ...env(), ...extra };
    const helpers = `const homeHistoryEntry = ${constant("homeHistoryEntry").replace(/^homeHistoryEntry = /, "")};
      const isHomeHistoryEntry = ${constant("isHomeHistoryEntry").replace(/^isHomeHistoryEntry = /, "")};
      const withLeftHomeRecorded = ${constant("withLeftHomeRecorded").replace(/^withLeftHomeRecorded = /, "")};`;
    return Function(...Object.keys(scope), `${helpers}\nreturn (${source});`)(...Object.values(scope));
  };
  const sendBlock = code.slice(code.indexOf("          const at = historyAtRef.current;"), code.indexOf("          historyPushed = true;"));
  assert.ok(sendBlock.includes("setHistoryAt(at + 1)"), "sendMessage's history step located");
  return {
    app,
    navigate: (id, options) => build(fn("navigate"))(id, options),
    travel: (delta) => build(fn("travel"))(delta),
    // sendMessage's new-session branch: the session opens, then the history step.
    send(id) {
      const mode = app.mode, projectDraftId = app.project;
      app.current = id; refs.currentRef.current = id;
      build(`() => { ${sendBlock} }`, { historyAtRef: { current: app.historyAt }, mode, projectDraftId, id })();
    },
    nav: () => ({ back: app.historyAt > 0, forward: app.historyAt < app.history.length - 1 }),
  };
}

test("titlebar-nav-1: a session sent from a Home reached with Back follows that Home; its forward branch is dropped", () => {
  const app = makeApp();
  app.send("A");
  assert.deepEqual(app.nav(), { back: true, forward: false });
  app.travel(-1);
  assert.equal(app.app.current, null);
  app.send("C");
  assert.deepEqual(app.nav(), { back: true, forward: false }, "Forward is not offered on the newest session");
  app.travel(-1);
  assert.equal(app.app.current, null, "Back from C is the Home that sent it");
  app.travel(1);
  assert.equal(app.app.current, "C", "Forward returns to C");
});

test("titlebar-nav-1: the longer path keeps C reachable", () => {
  const app = makeApp();
  app.send("A");
  app.navigate(null);
  app.send("B");
  app.travel(-1); app.travel(-1); app.travel(-1);
  assert.equal(app.app.historyAt, 0);
  app.send("C");
  assert.equal(app.app.history.length, 2);
  assert.deepEqual(app.nav(), { back: true, forward: false });
  app.travel(-1); app.travel(1);
  assert.equal(app.app.current, "C");
});
