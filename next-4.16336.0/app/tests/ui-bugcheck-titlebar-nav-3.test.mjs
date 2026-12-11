// ui-bugcheck titlebar-nav-3: Back / Forward history in main.jsx. Home entries were a bare null, so Back to the Code
// Home after the Chat / Code switch stayed on Chat. A Home entry now keeps its surface (and project).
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

test("titlebar-nav-3: Back after the Chat / Code switch returns to the Home of the other surface", () => {
  const app = makeApp();
  app.navigate(null, { surface: "cowork" });
  assert.equal(app.app.mode, "cowork");
  app.travel(-1);
  assert.equal(app.app.mode, "code", "Back is the Code Home");
  app.travel(1);
  assert.equal(app.app.mode, "cowork", "Forward is the Chat Home");
  // In a session, switching to Chat: Back to the session, Forward to the Chat Home.
  app.send("A");
  app.navigate(null, { surface: "cowork" });
  app.travel(-1);
  assert.equal(app.app.current, "A");
  app.travel(1);
  assert.equal(app.app.current, null);
  assert.equal(app.app.mode, "cowork");
});

test("titlebar-nav-3: a project Home keeps its project", () => {
  const app = makeApp();
  app.navigate(null, { surface: "cowork", projectId: "p1" });
  app.navigate("A");
  app.travel(-1);
  assert.equal(app.app.mode, "cowork");
  assert.equal(app.app.project, "p1");
});
