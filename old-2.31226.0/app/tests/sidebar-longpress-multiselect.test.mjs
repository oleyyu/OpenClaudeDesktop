import test from "node:test";
import assert from "node:assert/strict";
import {
  LONG_PRESS_MOVE_TOLERANCE,
  LONG_PRESS_MS,
  collectVisibleRowKeys,
  computeBulkBarState,
  createLongPressMultiSelectStore,
  createRowSelectionStore,
  extractSelectedSessionIds,
  findSelectableRow,
  isInteractiveRowSubtarget,
  parseSessionRowKey,
} from "../src/sidebar-longpress-multiselect-model.mjs";

test("parseSessionRowKey recognizes v0.1 raw session IDs and prefixed keys, rejecting non-conversation rows", () => {
  assert.deepEqual(parseSessionRowKey("code:abc-123"), { kind: "code", id: "abc-123" });
  assert.deepEqual(parseSessionRowKey("cowork:cw-1"), { kind: "cowork", id: "cw-1" });
  assert.deepEqual(parseSessionRowKey("chat:ch-9"), { kind: "chat", id: "ch-9" });
  assert.deepEqual(parseSessionRowKey("thr_01abc"), { kind: "code", id: "thr_01abc" });
  assert.deepEqual(parseSessionRowKey("cw_task_7", { kind: "cowork" }), { kind: "cowork", id: "cw_task_7" });
  assert.deepEqual(parseSessionRowKey("chat_99", { kind: "chat" }), { kind: "chat", id: "chat_99" });

  assert.equal(parseSessionRowKey("epitaxy-project:proj-1"), null);
  assert.equal(parseSessionRowKey("scheduled-task:task-1"), null);
  assert.equal(parseSessionRowKey("project:p1"), null);
  assert.equal(parseSessionRowKey("label:stub:p1"), null);
  assert.equal(parseSessionRowKey("routine:r1"), null);
  assert.equal(parseSessionRowKey("group:g1"), null);
  assert.equal(parseSessionRowKey("__new-session-drag-source__"), null);
  assert.equal(parseSessionRowKey(""), null);
  assert.equal(parseSessionRowKey("   "), null);
  assert.equal(parseSessionRowKey(null), null);
});

test("extractSelectedSessionIds preserves order and deduplicates session IDs", () => {
  const keys = new Set(["a", "code:a", "cowork:b", "epitaxy-project:x", "label:stub:z", "chat:c", "d"]);
  assert.deepEqual(extractSelectedSessionIds(keys), ["a", "b", "c", "d"]);
});

test("long-press constants, mode store, and row selection store lifecycle", () => {
  assert.ok(LONG_PRESS_MS >= 300 && LONG_PRESS_MS <= 700);
  assert.ok(LONG_PRESS_MOVE_TOLERANCE >= 4 && LONG_PRESS_MOVE_TOLERANCE <= 12);

  const store = createLongPressMultiSelectStore();
  let calls = 0;
  const unsub = store.subscribe(() => { calls++; });

  assert.equal(store.isActive(), false);
  store.enter("code");
  assert.equal(store.isActive(), true);
  assert.equal(store.getState().mode, "code");
  assert.equal(calls, 1);

  store.enter("code");
  assert.equal(calls, 1, "idempotent enter does not re-notify");

  store.exit();
  assert.equal(store.isActive(), false);
  assert.equal(store.getState().mode, "");
  assert.equal(calls, 2);
  unsub();

  const sel = createRowSelectionStore();
  let selCalls = 0;
  const unsubSel = sel.subscribe(() => { selCalls++; });
  sel.toggle("s1", "code");
  assert.deepEqual([...sel.getState().selectedKeys], ["s1"]);
  sel.selectRange("s1", "s3", ["s1", "s2", "s3", "s4"], "code");
  assert.deepEqual([...sel.getState().selectedKeys], ["s1", "s2", "s3"]);
  sel.toggle("s2", "code");
  assert.deepEqual([...sel.getState().selectedKeys], ["s1", "s3"]);
  sel.clear();
  assert.equal(sel.getState().selectedKeys.size, 0);
  assert.equal(selCalls, 4);
  unsubSel();
});

test("computeBulkBarState computes Pin/Unpin, Mark read/unread, Archive/Unarchive, and Delete targets", () => {
  const sessions = new Map([
    ["s1", { id: "s1", archived: false }],
    ["s2", { id: "s2", archived: false }],
    ["s3", { id: "s3", archived: true }],
    ["s4", { id: "s4", archived: false }],
  ]);

  const mixed = computeBulkBarState({
    selectedIds: ["s1", "s2"],
    sessionsById: sessions,
    sessionMetadata: {
      s1: { pinned: true, unread: false },
      s2: { pinned: false, unread: true },
    },
    mode: "code",
  });
  assert.equal(mixed.count, 2);
  assert.equal(mixed.pinAction.action, "pin");
  assert.deepEqual(mixed.pinAction.targets.map((s) => s.id), ["s2"]);
  assert.equal(mixed.readAction.action, "mark-read");
  assert.deepEqual(mixed.readAction.targets.map((s) => s.id), ["s2"]);
  assert.equal(mixed.archiveAction.action, "archive");
  assert.deepEqual(mixed.deleteAction.targets.map((s) => s.id), ["s1", "s2"]);

  const allPinnedRead = computeBulkBarState({
    selectedIds: ["s1", "s2"],
    sessionsById: sessions,
    sessionMetadata: {
      s1: { pinned: true, unread: false },
      s2: { pinned: true, unread: false },
    },
    mode: "code",
  });
  assert.equal(allPinnedRead.pinAction.action, "unpin");
  assert.deepEqual(allPinnedRead.pinAction.targets.map((s) => s.id), ["s1", "s2"]);
  assert.equal(allPinnedRead.readAction.action, "mark-unread");
  assert.deepEqual(allPinnedRead.readAction.targets.map((s) => s.id), ["s1", "s2"]);

  const allArchived = computeBulkBarState({
    selectedIds: ["s3"],
    sessionsById: sessions,
    sessionMetadata: { s3: { archived: true } },
    mode: "code",
  });
  assert.equal(allArchived.archiveAction.action, "unarchive");

  const chatOnly = computeBulkBarState({
    selectedIds: ["s4"],
    sessionsById: sessions,
    sessionMetadata: { s4: { surface: "chat" } },
    mode: "chat",
  });
  assert.equal(chatOnly.archiveAction, null);
  assert.equal(chatOnly.deleteAction.targets.length, 1);

  const empty = computeBulkBarState({ selectedIds: [], sessionsById: sessions });
  assert.equal(empty.count, 0);
  assert.equal(empty.pinAction, null);
  assert.equal(empty.readAction, null);
  assert.equal(empty.archiveAction, null);
  assert.equal(empty.deleteAction, null);
});

test("DOM helpers findSelectableRow, collectVisibleRowKeys, and isInteractiveRowSubtarget work for v0.1 classic rows", () => {
  const makeNode = ({ attrs = {}, classes = [], closestFn, containsFn, offsetParent = {} } = {}) => ({
    offsetParent,
    classList: { contains: (c) => classes.includes(c) },
    hasAttribute: (name) => Object.hasOwn(attrs, name),
    getAttribute: (name) => attrs[name] ?? null,
    closest: closestFn ?? (() => null),
    contains: containsFn ?? (() => false),
  });

  const rowA = makeNode({ attrs: { "data-source-session-id": "sess-a", "data-row-key": "sess-a" } });
  const rowRename = makeNode({ attrs: { "data-row-key": "sess-ren" }, classes: ["source-session-rename"] });
  const rowProj = makeNode({ attrs: { "data-row-key": "epitaxy-project:p1" } });
  const rowHidden = makeNode({ attrs: { "data-source-session-id": "sess-hidden", "data-row-key": "sess-hidden" }, offsetParent: null });
  const rowB = makeNode({ attrs: { "data-source-session-id": "sess-b", "data-row-key": "sess-b" } });
  const aside = {
    getAttribute: (name) => (name === "data-surface" ? "cowork" : null),
    contains: (node) => [rowA, rowRename, rowProj, rowB].includes(node),
    querySelectorAll: () => [rowA, rowRename, rowProj, rowHidden, rowB],
  };
  const labelInsideA = makeNode({ closestFn: (sel) => (sel.includes("[data-source-session-id]") ? rowA : null) });
  const moreBtn = makeNode({ closestFn: (sel) => (sel.includes("[data-row-action]") ? {} : null) });
  const familyHandle = makeNode({ closestFn: (sel) => (sel.includes(".df-family-handle") ? {} : null) });

  assert.deepEqual(findSelectableRow(labelInsideA, aside), { element: rowA, rowKey: "sess-a", kind: "cowork", id: "sess-a" });
  assert.equal(findSelectableRow(rowProj, aside), null);
  assert.equal(findSelectableRow(rowRename, aside), null);
  assert.equal(isInteractiveRowSubtarget(moreBtn), true);
  assert.equal(isInteractiveRowSubtarget(familyHandle), true);
  assert.equal(isInteractiveRowSubtarget(labelInsideA), false);
  assert.deepEqual(collectVisibleRowKeys(aside), ["sess-a", "sess-b"]);
});
