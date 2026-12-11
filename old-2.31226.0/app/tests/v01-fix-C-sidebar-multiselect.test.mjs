// v0.1 fix group C (sidebar): long-press multi-select and the sidebar row handlers.
//   F26 the bulk bar never archives / unarchives / deletes another core's (foreign) rows, as the single-row menu.
//   F35 the bar's buttons drop their press-scale transition under Reduce motion (OS and in-app).
//   F36 a press gives up its long-press at the row drag's own threshold, so a drag never also enters multi-select.
//   F37 a wheel / scroll of the list under a held press cancels it.
//   F38 a double-click in multi-select is no inline rename, and Esc in a sidebar text field reaches the field first.
//   F40 ⌘⇧⌫ stays on the session when its archive was called off (sessionAction resolved false).
// Pure model checks plus source checks of the effect wiring (no DOM in these tests).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import postcss from "postcss";
import {
  LONG_PRESS_MOVE_TOLERANCE,
  computeBulkBarState,
  longPressMoved,
  pointInRect,
} from "../src/sidebar-longpress-multiselect-model.mjs";
import { DRAG_THRESHOLD } from "../src/sidebar-drag-model.mjs";
import { foreignCoreOf } from "../src/foreign-sessions-model.mjs";

const app = path.resolve(import.meta.dirname, "..");
const read = (file) => readFileSync(path.join(app, file), "utf8");
const ids = (action) => action?.targets.map((session) => session.id) ?? null;

test("F26: other cores' rows are never Archive / Unarchive / Delete targets of the bulk bar; pin and read still work", () => {
  const sessions = new Map([
    ["own", { id: "own" }],
    ["own-archived", { id: "own-archived", archived: true }],
    ["oc", { id: "oc", foreignCore: "opencode" }],
    ["oc-archived", { id: "oc-archived", foreignCore: "opencode", archived: true }],
    ["same", { id: "same", foreignCore: "deepseek" }],
  ]);
  const bar = (selectedIds, sessionMetadata = {}) => computeBulkBarState({ selectedIds, sessionsById: sessions, sessionMetadata, mode: "code", engine: "deepseek" });

  const mixed = bar(["own", "oc"], { oc: { unread: true } });
  assert.equal(mixed.count, 2);
  assert.equal(mixed.archiveAction.action, "archive");
  assert.deepEqual(ids(mixed.archiveAction), ["own"]);
  assert.deepEqual(ids(mixed.deleteAction), ["own"]);
  assert.deepEqual(ids(mixed.pinAction), ["own", "oc"], "pin is kept by the app itself (FOREIGN_LOCAL_ACTIONS)");
  assert.deepEqual(ids(mixed.readAction), ["oc"]);

  const onlyForeign = bar(["oc"]);
  assert.equal(onlyForeign.count, 1);
  assert.equal(onlyForeign.archiveAction, null);
  assert.equal(onlyForeign.deleteAction, null);
  assert.equal(onlyForeign.pinAction.action, "pin");
  assert.equal(onlyForeign.readAction.action, "mark-unread");

  assert.equal(bar(["oc-archived"]).archiveAction, null, "no Unarchive for an archived foreign row");
  const archived = bar(["own-archived", "oc-archived"]);
  assert.equal(archived.archiveAction.action, "unarchive");
  assert.deepEqual(ids(archived.archiveAction), ["own-archived"]);
  assert.deepEqual(ids(archived.deleteAction), ["own-archived"]);

  // A row whose remembered core is the running one is the running core's own (foreignCoreOf, as the row menu reads it).
  assert.equal(foreignCoreOf(sessions.get("same"), "deepseek"), null);
  assert.deepEqual(ids(bar(["same"]).deleteAction), ["same"]);
  // Every target the bar offers for these actions is a row the single-row menu would offer them on.
  for (const selection of [["own", "oc"], ["own-archived", "oc-archived"], ["oc", "same"]]) {
    const state = bar(selection);
    for (const action of [state.archiveAction, state.deleteAction]) {
      for (const session of action?.targets ?? []) assert.equal(foreignCoreOf(session, "deepseek"), null, `${selection}: ${session.id}`);
    }
  }
});

test("F26: the bar compares rows with the running core's id, also when main passes boot.core (an object)", () => {
  const source = read("src/source-sidebar-multiselect.jsx");
  assert.match(source, /const runningCore = typeof engine === "string" \? engine : coreEngine\(engine\);/);
  assert.match(source, /computeBulkBarState\(\{ selectedIds, sessionsById, sessionMetadata, mode, isPinned, engine: runningCore \}\)/);
});

test("F36: the long-press gives up at exactly the travel that starts a row drag (either axis)", () => {
  assert.equal(LONG_PRESS_MOVE_TOLERANCE, DRAG_THRESHOLD);
  const start = { x: 100, y: 200 };
  // source-sidebar-drag.jsx: the drag starts unless |dx| < DRAG_THRESHOLD && |dy| < DRAG_THRESHOLD.
  const dragStarts = (dx, dy) => !(Math.abs(dx) < DRAG_THRESHOLD && Math.abs(dy) < DRAG_THRESHOLD);
  for (let dx = -8; dx <= 8; dx++) for (let dy = -8; dy <= 8; dy++) {
    assert.equal(longPressMoved(start, { x: start.x + dx, y: start.y + dy }), dragStarts(dx, dy), `move ${dx},${dy}`);
  }
  // The reported drift: 4–5px on one axis lifted the row while the old 6px Euclidean tolerance kept the press.
  assert.equal(longPressMoved(start, { x: 104, y: 200 }), true);
  assert.equal(longPressMoved(start, { x: 103, y: 203 }), false);

  const source = read("src/source-sidebar-multiselect.jsx");
  assert.match(source, /if \(longPressMoved\(press, \{ x: event\.clientX, y: event\.clientY \}\)\) \{\s*clearPress\(\);/);
  assert.doesNotMatch(source, /Math\.hypot/);
  // Belt and braces: a press that already became a drag never enters multi-select when the timer fires.
  assert.match(source, /pressRef\.current = null;\s*\/\/[^\n]*\n\s*if \(document\.documentElement\.hasAttribute\("data-sidebar-row-dragging"\)\) return;/);
});

test("F37: a wheel or a scroll of the list under a held press cancels the long-press", () => {
  const rect = { left: 0, right: 200, top: 100, bottom: 126 };
  assert.equal(pointInRect({ x: 10, y: 110 }, rect), true);
  assert.equal(pointInRect({ x: 10, y: 126 }, rect), false, "the row scrolled up past the pointer");
  assert.equal(pointInRect({ x: 10, y: 99 }, rect), false, "the row scrolled down past the pointer");
  assert.equal(pointInRect({ x: 10, y: 110 }, null), false);

  const source = read("src/source-sidebar-multiselect.jsx");
  assert.match(source, /pressRef\.current = \{ pointerId, x: startX, y: startY, element: row\.element, timer \};/);
  assert.match(source, /const onWheel = \(event\) => \{\s*if \(!pressRef\.current\) return;[\s\S]*?aside\.contains\(event\.target\)\) clearPress\(\);/);
  assert.match(source, /const onScroll = \(event\) => \{[\s\S]*?event\.target\.contains\(press\.element\)[\s\S]*?pointInRect\(press, press\.element\.getBoundingClientRect\(\)\)\) clearPress\(\);/);
  assert.match(source, /window\.addEventListener\("wheel", onWheel, \{ capture: true, passive: true \}\);/);
  assert.match(source, /window\.addEventListener\("scroll", onScroll, true\);/);
  assert.match(source, /window\.removeEventListener\("wheel", onWheel, \{ capture: true \}\);/);
  assert.match(source, /window\.removeEventListener\("scroll", onScroll, true\);/);
});

test("F38: no inline rename from a double-click in multi-select; Esc in the rename field is the field's", () => {
  const sidebar = read("src/source-sidebar.jsx");
  const dbl = sidebar.match(/onDoubleClick=\{onSessionAction \? \(event\) => \{[\s\S]*?setRenaming\(session\.id\);/)?.[0];
  assert.ok(dbl, "the row's double-click handler");
  assert.match(dbl, /!longPressMultiSelectStore\.isActive\(\)\) setRenaming\(session\.id\)/);

  const source = read("src/source-sidebar-multiselect.jsx");
  const keydown = source.match(/const onKeyDown = \(event\) => \{[\s\S]*?exitMultiSelect\(\);\s*\};/)?.[0];
  assert.ok(keydown, "the Escape handler");
  const bail = keydown.indexOf("target.closest(TEXT_FIELD_SELECTOR)) return;");
  assert.ok(bail > 0 && bail < keydown.indexOf("event.stopPropagation()"), "a sidebar text field keeps its Escape");
  assert.match(source, /const TEXT_FIELD_SELECTOR = 'input, textarea, \[contenteditable\]:not\(\[contenteditable="false"\]\)';/);
});

test("F40: the archive shortcut moves on only when the archive was not called off", () => {
  const sidebar = read("src/source-sidebar.jsx");
  const shortcut = sidebar.match(/Promise\.resolve\(onSessionAction\("archive", session, \{ keepView: true \}\)\)\.then\(\(result\) => \{[\s\S]*?\}, \(reason\)/)?.[0];
  assert.ok(shortcut, "the ⌘⇧⌫ handler reads sessionAction's result");
  const cancelled = shortcut.indexOf("if (result === false) return;");
  assert.ok(cancelled > 0 && cancelled < shortcut.indexOf("button.click()") && cancelled < shortcut.indexOf("onNew?.()"));
  // main.jsx sessionAction: a called-off archive resolves false, a done one undefined.
  const main = read("src/main.jsx");
  assert.match(main, /if \(nested === false\) return false;/);
  assert.match(main, /if \(worktree === false\) return false;/);
});

test("F35: the bar's buttons are in both reduce-motion blocks with transition none", () => {
  const root = postcss.parse(read("src/source-sidebar-multiselect.css"));
  const reduced = { media: new Set(), attr: new Set() };
  root.walkRules((rule) => {
    if (!rule.nodes.some((node) => node.type === "decl" && node.prop === "transition" && node.value === "none")) return;
    const inMedia = rule.parent?.type === "atrule" && /prefers-reduced-motion\s*:\s*reduce/.test(rule.parent.params);
    for (const selector of rule.selectors.map((entry) => entry.trim())) {
      if (inMedia) reduced.media.add(selector);
      const attr = selector.match(/^html\[data-reduce-motion="true"\] (.+)$/);
      if (attr) reduced.attr.add(attr[1]);
    }
  });
  for (const selector of [".slp-meta-btn", ".slp-action-btn", ".slp-bar"]) {
    assert.ok(reduced.media.has(selector), `@media (prefers-reduced-motion: reduce) ${selector}`);
    assert.ok(reduced.attr.has(selector), `html[data-reduce-motion="true"] ${selector}`);
  }
});
