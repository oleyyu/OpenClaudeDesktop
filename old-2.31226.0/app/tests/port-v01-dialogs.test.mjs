// port-v01 (0.3 → 0.1 Code page, dialogs lane; adapted from port-v02-dialogs): the nested sessions question (family over
// 0.1's spawnedFrom lineage, flow with the local detach, queue), the split draft's Discard draft? question, the Pinned
// drag-pin coachmark store, and the agent-written file auto-open (decision, preference store, Preview ⋯ item, main /
// preview-service wiring). 0.1 has no saved environments, so the environment delete is not here.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const root = fileURLToPath(new URL("..", import.meta.url));
const read = (file) => fs.readFileSync(`${root}${file}`, "utf8");
const family = await import("../src/nested-sessions-family.mjs");
const nestedModel = await import("../src/nested-sessions-model.mjs");
const { createNestedSessionsFlow } = await import("../src/nested-sessions-flow.mjs");
const draft = await import("../src/discard-draft-model.mjs");
const pin = await import("../src/drag-pin-hint-model.mjs");
const watch = await import("../src/auto-open-files-watch.mjs");
const autoOpen = await import("../src/auto-open-files-model.mjs");
const menu = await import("../src/preview-auto-open-menu.mjs");
const i18n = await import("../electron/i18n/index.mjs");
const { detachSideSession } = require("../electron/side-session-detach.cjs");

const tick = () => new Promise((resolve) => setImmediate(resolve));
// A: parent; B: side child of A; C: side child of B; D: side child of A sharing A's checkout (bound).
const sessions = [{ id: "A", name: "Parent" }, { id: "B", name: "Side B" }, { id: "C", name: "Side C" }, { id: "D", name: "Side D" }];
const side = (parent, extra = {}) => ({ spawnedFrom: { sessionId: parent, sideSession: true, ...extra } });
const metadata = { B: side("A"), C: side("B"), D: side("A", { sharedCheckout: true }) };

test("nestedSessionFamily: nested members, detachable children, bound members and working count", () => {
  const f = family.nestedSessionFamily("A", "archive", { sessions, metadata, isWorking: (id) => id === "C" || id === "D" });
  assert.deepEqual(f.nested, ["C", "B", "D"]);
  assert.deepEqual(f.detachable, ["B"]);
  assert.equal(f.boundCount, 1);
  assert.deepEqual(f.canStay, ["C", "B"]);
  assert.equal(f.workingCount, 1, "a bound member does not count as working");
  assert.equal(family.nestedFamilyAsks(f, "archive"), true);
  assert.equal(family.nestedFamilyAsks(f, "delete"), true);
  // Only a bound child: nothing can stay or move, so neither action asks.
  const bound = family.nestedSessionFamily("A", "delete", { sessions: [sessions[0], sessions[3]], metadata });
  assert.equal(family.nestedFamilyAsks(bound, "archive"), false);
  assert.equal(family.nestedFamilyAsks(bound, "delete"), false);
  // A detached lineage is no longer nested; an archived child counts for a delete only; a fork is no nested session.
  assert.deepEqual(family.nestedSessionFamily("A", "archive", { sessions, metadata: { ...metadata, B: { ...side("A"), lineageDetached: true } } }).nested, ["D"]);
  const archived = [sessions[0], { id: "B", archived: true }];
  assert.deepEqual(family.nestedSessionFamily("A", "archive", { sessions: archived, metadata }).nested, []);
  assert.deepEqual(family.nestedSessionFamily("A", "delete", { sessions: archived, metadata }).nested, ["B"]);
  assert.deepEqual(family.nestedSessionFamily("A", "delete", { sessions, metadata: { B: { spawnedFrom: { sessionId: "A" } } } }).nested, []);
});

test("singleDeleteStep", () => {
  assert.equal(family.singleDeleteStep(null), "cancel");
  assert.equal(family.singleDeleteStep(undefined), "confirm");
  assert.equal(family.singleDeleteStep("only"), "delete");
  assert.equal(family.singleDeleteStep("all"), "delete");
});

test("familyWorktreeProbe reads each member once, at most `limit` at a time; a failed read is null", async () => {
  let running = 0, peak = 0;
  const reads = [];
  const call = (method, { threadId }) => {
    reads.push([method, threadId]);
    running++; peak = Math.max(peak, running);
    return new Promise((resolve, reject) => setTimeout(() => { running--; threadId === "B" ? reject(new Error("no")) : resolve({ threadId }); }, 5));
  };
  const probe = family.familyWorktreeProbe(["C", "B", "D", "A", "C"], call, { limit: 2 });
  await probe.done;
  assert.equal(peak, 2);
  assert.deepEqual(reads.map(([, id]) => id), ["C", "B", "D", "A"]);
  assert.ok(reads.every(([method]) => method === "worktree-status"));
  assert.deepEqual(await probe.statusFor("A"), { threadId: "A" });
  assert.equal(await probe.statusFor("B"), null);
  assert.equal(probe.statusFor("Z"), undefined);
});

test("side-session-detach: a nested side session moves to the top level; shared checkouts and archived ones refuse", () => {
  const config = { threadIds: ["A", "B", "D", "X"], archivedThreadIds: ["Z"], sessionMetadata: { B: side("A"), D: side("A", { sharedCheckout: true }), X: {}, Z: side("A") } };
  const result = detachSideSession(config, "B");
  assert.equal(result.status, "detached");
  assert.equal(config.sessionMetadata.B.lineageDetached, true);
  assert.equal(detachSideSession(config, "B").status, "ignored", "already detached");
  assert.equal(detachSideSession(config, "X").status, "ignored", "no side lineage");
  assert.throws(() => detachSideSession(config, "D"), /shares its parent's checkout/);
  assert.throws(() => detachSideSession(config, "Z"), /Open an active session first/);
  assert.throws(() => detachSideSession(config, "nope"), /Session not found/);
  assert.throws(() => detachSideSession(config, ""), /Invalid side session/);
});

function flowHost(overrides = {}) {
  const log = [];
  let revision = 1;
  const state = {
    connected: true, sessions, metadata, active: {},
    ask: async (request) => { log.push(["ask", request]); return state.answer; },
    call: async (method, params) => {
      log.push([method, params]);
      if (method === "sidebar-state") return { revision: ++revision, sessionMetadata: { ...metadata, [params.id]: { ...metadata[params.id], lineageDetached: true } } };
      return { worktree: null };
    },
    sessionAction: async (action, target, payload) => { log.push(["action", action, target.id, payload.nestedSettled, "probed" in payload]); return undefined; },
    applySidebarState: (snapshot) => log.push(["sidebar", snapshot.revision]),
    toast: (message) => log.push(["toast", message]), formatMessage: (message, values) => `${message.id}:${JSON.stringify(values)}`,
    ...overrides,
  };
  return { state, log, flow: createNestedSessionsFlow(() => state) };
}

test("nested flow: nothing to ask when disconnected or the family is empty", async () => {
  const off = flowHost({ connected: false });
  assert.equal(await off.flow.nestedSessionsGate("archive", sessions[0]), "go");
  const lone = flowHost();
  assert.equal(await lone.flow.nestedSessionsGate("archive", sessions[2]), "go");
  assert.equal(lone.log.length, 0);
  assert.equal(await lone.flow.nestedSessionsGate("delete", sessions[0], { nestedSettled: true }), "go");
  assert.equal(await lone.flow.nestedSessionsGate("delete", sessions[0], { nestedAnswer: undefined }), "go");
});

test("nested flow: archive asks with the family's counts; Only moves the detachable children to the top level", async () => {
  const h = flowHost({ active: { C: true } });
  h.state.answer = "only";
  const proceed = await h.flow.nestedSessionsGate("archive", sessions[0]);
  const [, request] = h.log.find(([kind]) => kind === "ask");
  // 0.1's archive refuses a running session, so the "still working and stops" line stays out (workingCount 0).
  assert.deepEqual({ ...request, checkAll: typeof request.checkAll }, { action: "archive", sessionTitle: "Parent", nestedCount: 3, boundCount: 1, workingCount: 0, checkAll: "undefined" });
  assert.equal(typeof proceed, "function");
  assert.equal(await proceed(), true);
  assert.deepEqual(h.log.filter(([kind]) => kind === "sidebar-state").map(([, params]) => params), [{ operation: "detach-side-session", id: "B" }]);
  assert.deepEqual(h.log.filter(([kind]) => kind === "sidebar"), [["sidebar", 2]]);
  // Cancel answers false; a failed move toasts and calls the archive off.
  h.state.answer = null;
  assert.equal(await h.flow.nestedSessionsGate("archive", sessions[0]), false);
  const failing = flowHost({ call: async () => { throw new Error("Session not found."); } });
  failing.state.answer = "only";
  assert.equal(await (await failing.flow.nestedSessionsGate("archive", sessions[0]))(), false);
  assert.match(failing.log.find(([kind]) => kind === "toast")[1], /^d8suG8Ad49:\{"count":1\}$/);
});

test("nested flow: Delete all checks every member, then deletes each one (settled, with its read) before the session", async () => {
  const h = flowHost();
  // The dialog runs checkAll before it answers.
  h.state.ask = async (request) => { h.log.push(["ask", request]); await request.checkAll(); return "all"; };
  const proceed = await h.flow.nestedSessionsGate("delete", sessions[0]);
  assert.equal(typeof proceed, "function");
  assert.ok(proceed.probed, "the session's own worktree read rides along");
  assert.deepEqual(h.log.filter(([kind]) => kind === "worktree-status").map(([, p]) => p.threadId).sort(), ["A", "B", "C", "D"]);
  assert.equal(await proceed(), true);
  assert.deepEqual(h.log.filter(([kind]) => kind === "action").map(([, action, id, settled, probed]) => [action, id, settled, probed]),
    [["delete", "C", true, true], ["delete", "B", true, true], ["delete", "D", true, true]]);
  // A member's declined worktree confirm (sessionAction answers false) calls the rest off.
  const declined = flowHost({ sessionAction: async (action, target) => (target.id === "B" ? false : undefined) });
  declined.state.answer = "all";
  assert.equal(await (await declined.flow.nestedSessionsGate("delete", sessions[0]))(), false);
});

test("nested flow: a single menu delete opens Delete session? only when nothing was asked", async () => {
  const plain = flowHost(), confirmed = [], removed = [];
  const handlers = { confirm: (row) => confirmed.push(row.id), remove: async (row, payload) => removed.push([row.id, payload.nestedAnswer]) };
  assert.equal(await plain.flow.requestSessionDelete(sessions[2], handlers), "confirm");
  const asked = flowHost();
  asked.state.answer = "only";
  assert.equal(await asked.flow.requestSessionDelete(sessions[0], handlers), "delete");
  asked.state.answer = null;
  assert.equal(await asked.flow.requestSessionDelete(sessions[0], handlers), "cancel");
  assert.deepEqual(confirmed, ["C"]);
  assert.deepEqual(removed, [["A", "only"]]);
});

test("nested sessions queue, description and labels", async () => {
  const first = nestedModel.askNestedSessions({ action: "delete", sessionTitle: "Parent", nestedCount: 2 });
  const older = nestedModel.pendingNestedSessions();
  const second = nestedModel.askNestedSessions({ action: "archive", nestedCount: 1, checkAll: "not a function" });
  assert.equal(await first, null, "a newer request settles the older with null");
  const shown = nestedModel.pendingNestedSessions();
  assert.notEqual(shown, older);
  assert.equal(shown.checkAll, undefined);
  nestedModel.settleNestedSessions(shown, "only");
  assert.equal(await second, "only");
  assert.equal(nestedModel.pendingNestedSessions(), null);
  const calls = [];
  const intl = { formatMessage: (message, values) => { calls.push([message.id, values]); return message.id; } };
  assert.equal(nestedModel.nestedSessionsDescription({ action: "delete", sessionTitle: " Parent ", nestedCount: 3, boundCount: 1, workingCount: 2 }, intl), "sRMUaFT32i wCLSAv7FiB");
  assert.equal(nestedModel.nestedSessionsDescription({ action: "archive", nestedCount: 1, workingCount: 1 }, intl), "RbpU5T0BsV G1uB+fnj7o");
  assert.deepEqual(calls[0], ["sRMUaFT32i", { sessionTitle: "Parent", count: 3 }]);
  assert.equal(nestedModel.nestedSessionsAllLabel("delete", 2), "Delete 2 sessions");
  assert.equal(nestedModel.nestedSessionsAllLabel("delete", 4), "Delete all 4 sessions");
  assert.equal(nestedModel.nestedSessionsAllLabel("archive", 2), "Archive 2 sessions");
  assert.equal(nestedModel.nestedSessionsAllLabel("archive", 5), "Archive all 5 sessions");
});

test("settleAfterCheck answers once: when the check settles or at the deadline", async () => {
  let answered = 0, scheduled = null;
  const stop = nestedModel.settleAfterCheck(new Promise(() => {}), { answer: () => answered++, schedule: (fn, ms) => { scheduled = [fn, ms]; return 1; }, cancel: () => {} });
  assert.equal(scheduled[1], nestedModel.NESTED_CHECK_DEADLINE_MS);
  scheduled[0](); scheduled[0]();
  assert.equal(answered, 1);
  assert.equal(typeof stop, "function");
  let early = 0;
  nestedModel.settleAfterCheck(Promise.resolve(), { answer: () => early++, schedule: () => 2, cancel: () => {} });
  await tick();
  assert.equal(early, 1);
});

test("closeSplitSide: no draft closes at once; a draft asks Keep editing / Start / Discard", async () => {
  const closed = [];
  const close = (index) => closed.push(index);
  assert.equal(await draft.closeSplitSide(1, close), true);
  let started = 0, discarded = 0;
  const off = draft.registerSplitDraft(1, () => ({ text: "Write   a\nlong prompt " + "x".repeat(80), start: () => started++, discard: () => discarded++ }));
  const answer = async (value) => {
    const pending = draft.closeSplitSide(1, close);
    const question = draft.pendingDiscardDraft();
    assert.equal(question.noun, "session");
    assert.ok(question.preview.startsWith("Write a long prompt "));
    assert.ok(question.preview.endsWith("…") && question.preview.length === 61);
    draft.settleDiscardDraft(question, value);
    return pending;
  };
  assert.equal(await answer("cancel"), false);
  assert.equal(await answer("start"), false);
  assert.equal(await answer("discard"), true);
  assert.deepEqual([closed, started, discarded], [[1, 1], 1, 1]);
  off();
  assert.equal(await draft.closeSplitSide(1, close), true);
  assert.deepEqual(draft.splitDraftOf({ current: "s1", draft: "hi" }), null);
  assert.deepEqual(draft.splitDraftOf({ current: null, draft: "  " }), null);
  assert.deepEqual(draft.splitDraftOf({ current: null, draft: "", attachments: [{}] }), { text: "" });
  assert.equal(draft.discardDraftDescription({ preview: "Hi", noun: "task" }), "“Hi” hasn’t been sent. Start a task from it, or discard it?");
  assert.equal(draft.discardDraftDescription({ noun: null }), "This draft hasn’t been sent. Opening another session here will discard it.");
});

test("drag-pin hint: a menu pin shows it once; closing it or a drag pin marks it seen for good", () => {
  const values = new Map();
  const storage = () => ({ getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) });
  const store = pin.createDragPinHintStore({ storage });
  let notified = 0;
  store.subscribe(() => notified++);
  store.maybeShowDragPinHint({ collapsed: true });
  assert.equal(store.getShown(), false, "not while the sidebar is collapsed");
  store.maybeShowDragPinHint({});
  assert.equal(store.getShown(), true);
  store.markDragPinHintSeen();
  assert.equal(store.getShown(), false);
  assert.equal(values.get(pin.SEEN_DRAG_PIN_HINT_KEY), "true");
  store.maybeShowDragPinHint({});
  assert.equal(store.getShown(), false);
  assert.equal(notified, 2);
  const again = pin.createDragPinHintStore({ storage });
  again.maybeShowDragPinHint({});
  assert.equal(again.getShown(), false, "seen persists across windows");
  const broken = pin.createDragPinHintStore({ storage: () => { throw new Error("blocked"); } });
  broken.maybeShowDragPinHint({});
  assert.equal(broken.getShown(), true);
  assert.equal(pin.dragPinHintText("code", (s) => s), "Tip: you can drag sessions here to pin them");
  assert.equal(pin.dragPinHintText("cowork", (s) => s), "Tip: you can drag tasks here to pin them");
  assert.equal(pin.dragPinHintText("chat", (s) => s), "Tip: you can drag chats here to pin them");
});

test("auto-open: the agent's completed file change opens the last showable file of a watched session", () => {
  const event = (changes, extra = {}) => ({ method: "item/completed", params: { threadId: "s1", item: { type: "fileChange", status: "completed", changes, ...extra } } });
  const context = (options = {}) => () => ({ cwd: "/repo", ...options });
  assert.deepEqual(watch.autoOpenTarget(event([{ path: "a.ts" }, { path: "out/chart.svg" }, { path: "../docs/report.pdf" }]), context()), { sessionId: "s1", path: "/docs/report.pdf" });
  assert.equal(watch.autoOpenTarget(event([{ path: "a.ts" }]), context()), null);
  assert.equal(watch.autoOpenTarget(event([{ path: "x.png" }]), context({ enabled: false })), null, "off: nothing opens");
  assert.equal(watch.autoOpenTarget(event([{ path: "x.png" }]), context({ sessionState: "hidden" })), null);
  assert.equal(watch.autoOpenTarget(event([{ path: "x.png" }]), context({ browserTools: false })), null);
  assert.equal(watch.autoOpenTarget(event([{ path: "page.html" }]), context({ autoVerify: true })), null, "auto verify opens HTML itself");
  assert.equal(watch.autoOpenTarget(event([{ path: "x.png", kind: "delete" }]), context()), null);
  assert.deepEqual(watch.autoOpenTarget(event([{ path: "a.md", kind: { type: "update", move_path: "/tmp/b.mp4" } }]), context({ sessionId: "parent" })), { sessionId: "parent", path: "/tmp/b.mp4" });
  assert.equal(watch.autoOpenTarget(event([{ path: "x.png" }], { status: "inProgress" }), context()), null);
  assert.equal(watch.autoOpenSessionState({ known: true }), "watched");
  assert.equal(watch.autoOpenSessionState({ known: true, visible: false }), "hidden");
  assert.equal(watch.autoOpenSessionState({ known: true, archived: true }), "gone");
});

test("auto-open preference store: reads main's value, saves through settings, rolls back a failed save", async () => {
  const calls = [];
  let fail = false, listener = null;
  const desktop = { call: async (method, params) => { calls.push([method, params]); if (method === "settings" && fail) throw new Error("no"); return method === "auto-open-files-read" ? { launchAutoOpenFiles: false } : {}; },
    onEvent: (fn) => { listener = fn; } };
  const store = autoOpen.createAutoOpenFilesStore({ desktop: () => desktop });
  assert.deepEqual(store.getState(), { enabled: true, hasKey: false, loadAttempted: false });
  store.subscribe(() => {});
  await tick();
  assert.deepEqual(store.getState(), { enabled: false, hasKey: true, loadAttempted: true });
  store.set(true);
  await tick();
  assert.deepEqual(calls.at(-1), ["settings", { launchAutoOpenFiles: true }]);
  fail = true;
  store.set(false);
  await tick(); await tick();
  assert.equal(store.getState().enabled, true, "rolled back");
  listener({ kind: "config-updated", config: { launchAutoOpenFiles: false } });
  assert.equal(store.getState().enabled, false);
  listener({ kind: "config-updated", config: {} });
  assert.equal(store.getState().enabled, true, "unset reads as on");
});

test("Preview ⋯ menu: the auto-open item follows Open links in built-in browser", () => {
  const changes = [];
  const sections = [{ items: [{ label: "Open in browser" }] }, { items: [{ label: "Open links" }, { label: "Auto verify" }] }, { header: "Cookies", items: [] }];
  const next = menu.withAutoOpenFilesItem(sections, { label: "Auto-open", checked: true, onChange: (value) => changes.push(value) }, "Open links");
  assert.deepEqual(next[1].items.map((item) => item.label), ["Open links", "Auto-open", "Auto verify"]);
  const item = next[1].items[1];
  assert.deepEqual([item.checked, item.checkedRole, item.keepOpen], [true, "checkbox", true]);
  item.onSelect();
  assert.deepEqual(changes, [false]);
  assert.equal(sections[1].items.length, 2, "the sliced sections stay as they were");
  assert.equal(menu.withAutoOpenFilesItem(sections, null, "Open links"), sections);
  const fallback = menu.withAutoOpenFilesItem(sections, { label: "Auto-open", checked: false, onChange: () => {} }, "Missing");
  assert.deepEqual(fallback.map((section) => section.header ?? section.items[0]?.label), ["Open in browser", "Open links", "Auto-open", "Cookies"]);
});


test("wiring: main / preview-service / renderer hooks are in place", () => {
  const mainCjs = read("electron/main.cjs"), preview = read("electron/preview-service.cjs"), renderer = read("src/main.jsx");
  assert.match(mainCjs, /case "auto-open-files-read":/);
  assert.match(mainCjs, /p\.operation === "detach-side-session"/);
  assert.match(preview, /case "preview-agent-file":/);
  assert.match(renderer, /autoOpenTarget\(e, autoOpenContext\.current\)/);
  assert.match(renderer, /<SourceNestedSessionsConfirm \/>/);
  assert.match(renderer, /<SourceDiscardDraftDialog \/>/);
  // Archive and delete ask the nested question; the menu, chord and sidebar deletes go through requestSessionDelete.
  assert.equal((renderer.match(/nestedFlow\.current\.nestedSessionsGate\(action, target, payload\)/g) ?? []).length, 2);
  // + the Chat row menu (Chat lane), merged; + the long-press multi-select bulk bar (21d8c289).
  assert.equal((renderer.match(/requestSessionDelete\((menu\.data|row|target)\)/g) ?? []).length, 6);
  assert.doesNotMatch(renderer, /onDelete=\{\(\) => setConfirmDelete\(/);
  assert.ok(read("src/source-sidebar.jsx").includes("{ ...payload, nestedSettled: true }"), "bulk rows skip the question");
  // The user closes of a split side ask first.
  assert.ok((renderer.match(/closeSplitSide\([^)]*splitStore\.close\)/g) ?? []).length >= 4);
  assert.ok(read("src/source-sidebar.jsx").includes("dragPinHintStore.maybeShowDragPinHint"));
  assert.ok(read("src/source-preview-pane.jsx").includes("useAutoOpenFilesMenuProps(sessionId)"));
});

test("zh-CN: every new string has a translation", () => {
  i18n.setLocale("zh-CN");
  try {
    for (const text of ["Archive session?", "Archive this session", "Delete this session", "Discard draft?", "Start session", "Checking for uncommitted changes…",
      "Tip: you can drag sessions here to pin them", "Auto-open files DeepSeek writes", nestedModel.NESTED_SESSIONS_MESSAGES.deleteNamed.defaultMessage,
      nestedModel.NESTED_SESSIONS_MESSAGES.archiveMoveFailed.defaultMessage])
      assert.notEqual(i18n.t(text), text, text);
    assert.equal(i18n.t("Archive all {count} sessions", { count: 3 }), "归档全部 3 个会话");
  } finally { i18n.setLocale("en-US"); }
});
