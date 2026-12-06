import test from "node:test";
import assert from "node:assert/strict";
import {
  LONG_PRESS_MOVE_TOLERANCE,
  LONG_PRESS_MS,
  collectVisibleRowKeys,
  computeBulkBarState,
  createLongPressMultiSelectStore,
  createLongPressSelectionStore,
  extractSelectedSessionIds,
  findSelectableRow,
  isInteractiveRowSubtarget,
  parseSessionRowKey,
} from "../src/sidebar-longpress-multiselect-model.mjs";

test("parseSessionRowKey recognizes prefixed and v0.2 raw session row keys while rejecting non-conversation rows", () => {
  assert.deepEqual(parseSessionRowKey("code:abc-123"), { kind: "code", id: "abc-123" });
  assert.deepEqual(parseSessionRowKey("cowork:cw-1"), { kind: "cowork", id: "cw-1" });
  assert.deepEqual(parseSessionRowKey("chat:ch-9"), { kind: "chat", id: "ch-9" });
  assert.deepEqual(parseSessionRowKey("sess-42", "code"), { kind: "code", id: "sess-42" });
  assert.deepEqual(parseSessionRowKey("cw-raw-7", "cowork"), { kind: "cowork", id: "cw-raw-7" });
  assert.deepEqual(parseSessionRowKey("chat-raw-3", "chat"), { kind: "chat", id: "chat-raw-3" });
  assert.equal(parseSessionRowKey("routine:r-1"), null);
  assert.equal(parseSessionRowKey("epitaxy-project:proj-1"), null);
  assert.equal(parseSessionRowKey("scheduled-task:task-1"), null);
  assert.equal(parseSessionRowKey("project:p1"), null);
  assert.equal(parseSessionRowKey("label:pinned"), null);
  assert.equal(parseSessionRowKey(""), null);
  assert.equal(parseSessionRowKey("   "), null);
  assert.equal(parseSessionRowKey(null), null);
});

test("extractSelectedSessionIds preserves order and deduplicates session IDs across raw and prefixed keys", () => {
  const keys = new Set(["code:a", "b", "cowork:b", "routine:r1", "label:stub:p", "chat:c", "a"]);
  assert.deepEqual(extractSelectedSessionIds(keys, "code"), ["a", "b", "c"]);
});

test("long-press constants, mode store, and selection store lifecycle", () => {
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

  const sel = createLongPressSelectionStore();
  sel.toggle("s1", "code");
  assert.deepEqual([...sel.getState().selectedKeys], ["s1"]);
  sel.selectRange("s1", "s3", ["s1", "s2", "s3", "s4"], "code");
  assert.deepEqual([...sel.getState().selectedKeys], ["s1", "s2", "s3"]);
  sel.prune(new Set(["s2", "s3"]));
  assert.deepEqual([...sel.getState().selectedKeys], ["s2", "s3"]);
  sel.replace(["s1", "s4"], "code");
  assert.deepEqual([...sel.getState().selectedKeys], ["s1", "s4"]);
  assert.equal(sel.getState().anchorKey, "s1");
  sel.clear();
  assert.equal(sel.getState().selectedKeys.size, 0);
});

test("computeBulkBarState computes Pin/Unpin, Mark read/unread, Archive/Unarchive, and Delete targets", () => {
  const sessions = new Map([
    ["s1", { id: "s1", archived: false }],
    ["s2", { id: "s2", archived: false }],
    ["s3", { id: "s3", archived: true }],
    ["s4", { id: "s4", archived: false }],
  ]);

  // Mixed pinned/unpinned and unread -> Pin (for unpinned) + Mark read (for unread) + Archive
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

  // All pinned & all read -> Unpin + Mark unread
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

  // All archived -> Unarchive
  const allArchived = computeBulkBarState({
    selectedIds: ["s3"],
    sessionsById: sessions,
    sessionMetadata: { s3: { archived: true } },
    mode: "code",
  });
  assert.equal(allArchived.archiveAction.action, "unarchive");

  // Chat surface sessions omit Archive
  const chatOnly = computeBulkBarState({
    selectedIds: ["s4"],
    sessionsById: sessions,
    sessionMetadata: { s4: { surface: "chat" } },
    mode: "chat",
  });
  assert.equal(chatOnly.archiveAction, null);
  assert.equal(chatOnly.deleteAction.targets.length, 1);

  // Empty selection
  const empty = computeBulkBarState({ selectedIds: [], sessionsById: sessions });
  assert.equal(empty.count, 0);
  assert.equal(empty.pinAction, null);
  assert.equal(empty.readAction, null);
  assert.equal(empty.archiveAction, null);
  assert.equal(empty.deleteAction, null);
});

test("DOM helpers findSelectableRow, collectVisibleRowKeys, and isInteractiveRowSubtarget for v0.2 rows", () => {
  const makeNode = ({ attrs = {}, closestFn, containsFn, offsetParent = {} } = {}) => ({
    offsetParent,
    getAttribute: (name) => attrs[name] ?? null,
    closest: closestFn ?? ((sel) => {
      if (sel.includes("[data-source-session-id]") && (attrs["data-source-session-id"] || attrs["data-row-key"])) return self;
      return null;
    }),
    contains: containsFn ?? (() => false),
  });
  const makeRow = (attrs, offsetParent = {}) => {
    const node = {
      offsetParent,
      getAttribute: (name) => attrs[name] ?? null,
      contains: () => false,
    };
    node.closest = (sel) => (sel.includes("[data-row-key]") ? node : null);
    return node;
  };

  const rowA = makeRow({ "data-source-session-id": "s-a", "data-row-key": "s-a" });
  const rowRoutine = makeRow({ "data-row-key": "routine:r-1", "data-routine-id": "r-1" });
  const rowProj = makeRow({ "data-row-key": "epitaxy-project:p1" });
  const rowHidden = makeRow({ "data-source-session-id": "s-hidden", "data-row-key": "s-hidden" }, null);
  const rowB = makeRow({ "data-source-session-id": "s-b", "data-row-key": "s-b" });
  const aside = {
    getAttribute: (name) => (name === "data-surface" ? "code" : null),
    contains: (node) => node === rowA || node === rowRoutine || node === rowProj || node === rowB,
    querySelectorAll: () => [rowA, rowRoutine, rowProj, rowHidden, rowB],
  };
  const labelInsideA = makeNode({ closestFn: (sel) => (sel.includes("[data-source-session-id]") ? rowA : null) });
  const moreBtn = makeNode({ closestFn: (sel) => (sel.includes("[data-row-action]") ? {} : null) });

  assert.deepEqual(findSelectableRow(labelInsideA, aside)?.id, "s-a");
  assert.equal(findSelectableRow(rowRoutine, aside), null);
  assert.equal(findSelectableRow(rowProj, aside), null);
  assert.equal(isInteractiveRowSubtarget(moreBtn), true);
  assert.equal(isInteractiveRowSubtarget(labelInsideA), false);
  assert.deepEqual(collectVisibleRowKeys(aside), ["s-a", "s-b"]);
});
