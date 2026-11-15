// port-v02 (0.3 → 0.2 Code page, dialogs lane): the nested sessions question (family, flow, queue), the split draft's
// Discard draft? question, the Pinned drag-pin coachmark store, the environment delete with its sessions, and the
// agent-written file auto-open (decision, preference store, Preview ⋯ item, main / preview-service wiring).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const read = (file) => fs.readFileSync(`${root}${file}`, "utf8");
const bulk = await import("../src/sidebar-bulk-model.mjs");
const nestedModel = await import("../src/nested-sessions-model.mjs");
const { createNestedSessionsFlow } = await import("../src/nested-sessions-flow.mjs");
const draft = await import("../src/discard-draft-model.mjs");
const pin = await import("../src/drag-pin-hint-model.mjs");
const env = await import("../src/environment-delete-model.mjs");
const watch = await import("../src/auto-open-files-watch.mjs");
const autoOpen = await import("../src/auto-open-files-model.mjs");
const menu = await import("../src/preview-auto-open-menu.mjs");
const i18n = await import("../electron/i18n/index.mjs");

const tick = () => new Promise((resolve) => setImmediate(resolve));
// A: parent; B: /btw child of A; C: /btw child of B; D: /btw child of A sharing A's checkout (bound).
const sessions = [{ id: "A", name: "Parent" }, { id: "B", name: "Side B" }, { id: "C", name: "Side C" }, { id: "D", name: "Side D" }];
const side = (parent, extra = {}) => ({ spawnedFrom: { sessionId: parent, sideSession: true, ...extra } });
const metadata = { B: side("A"), C: side("B"), D: side("A", { sharedCheckout: true }) };

test("nestedSessionFamily: nested members, detachable children, bound members and working count", () => {
  const family = bulk.nestedSessionFamily("A", "archive", { sessions, metadata, isWorking: (id) => id === "C" || id === "D" });
  assert.deepEqual(family.nested, ["C", "B", "D"]);
  assert.deepEqual(family.detachable, ["B"]);
  assert.equal(family.boundCount, 1);
  assert.deepEqual(family.canStay, ["C", "B"]);
  assert.equal(family.workingCount, 1, "a bound member does not count as working");
  assert.equal(bulk.nestedFamilyAsks(family, "archive"), true);
  assert.equal(bulk.nestedFamilyAsks(family, "delete"), true);
  // Only a bound child: nothing can stay or move, so neither action asks.
  const bound = bulk.nestedSessionFamily("A", "delete", { sessions: [sessions[0], sessions[3]], metadata });
  assert.equal(bulk.nestedFamilyAsks(bound, "archive"), false);
  assert.equal(bulk.nestedFamilyAsks(bound, "delete"), false);
  // A detached lineage is no longer nested; an archived child counts for a delete only.
  assert.deepEqual(bulk.nestedSessionFamily("A", "archive", { sessions, metadata: { ...metadata, B: { ...side("A"), lineageDetached: true } } }).nested, ["D"]);
  const archived = [sessions[0], { id: "B", archived: true }];
  assert.deepEqual(bulk.nestedSessionFamily("A", "archive", { sessions: archived, metadata }).nested, []);
  assert.deepEqual(bulk.nestedSessionFamily("A", "delete", { sessions: archived, metadata }).nested, ["B"]);
});

test("singleDeleteStep and familyUnknownRead", () => {
  assert.equal(bulk.singleDeleteStep(null), "cancel");
  assert.equal(bulk.singleDeleteStep(undefined), "confirm");
  assert.equal(bulk.singleDeleteStep("only"), "delete");
  assert.equal(bulk.singleDeleteStep("all"), "delete");
  assert.equal(bulk.familyUnknownRead({ worktree: "/w", unknown: true }), true);
  assert.equal(bulk.familyUnknownRead({ worktree: "/w", unknown: true, shared: true }), false);
  assert.equal(bulk.familyUnknownRead({ worktree: "/w", unknown: true, changes: 2 }), false);
  assert.equal(bulk.familyUnknownRead(null), false);
});

test("familyWorktreeProbe reads each member once, at most `limit` at a time; a failed read is null", async () => {
  let running = 0, peak = 0;
  const reads = [];
  const call = (method, { threadId }) => {
    reads.push([method, threadId]);
    running++; peak = Math.max(peak, running);
    return new Promise((resolve, reject) => setTimeout(() => { running--; threadId === "B" ? reject(new Error("no")) : resolve({ threadId }); }, 5));
  };
  const probe = bulk.familyWorktreeProbe(["C", "B", "D", "A", "C"], call, { limit: 2 });
  await probe.done;
  assert.equal(peak, 2);
  assert.deepEqual(reads.map(([, id]) => id), ["C", "B", "D", "A"]);
  assert.ok(reads.every(([method]) => method === "worktree-status"));
  assert.deepEqual(await probe.statusFor("A"), { threadId: "A" });
  assert.equal(await probe.statusFor("B"), null);
  assert.equal(probe.statusFor("Z"), undefined);
});

test("worktreeGatedAction: prepare runs after the confirm and before perform; false calls the action off", async () => {
  const order = [];
  const host = { call: async () => null, enqueue: () => { throw new Error("no confirm expected"); }, now: () => 0 };
  const done = await bulk.worktreeGatedAction("delete", { id: "A" }, { worktreeChecked: true, worktree: null }, { ...host,
    prepare: async () => { order.push("prepare"); return true; }, perform: async () => { order.push("perform"); } });
  assert.equal(done, true);
  assert.deepEqual(order, ["prepare", "perform"]);
  const off = await bulk.worktreeGatedAction("delete", { id: "A" }, { worktreeChecked: true, worktree: null }, { ...host,
    prepare: async () => false, perform: async () => { throw new Error("must not perform"); } });
  assert.equal(off, false);
});

function flowHost(overrides = {}) {
  const log = [];
  const state = {
    connected: true, sessions, metadata, active: {}, expected: () => ({ connectionId: 1, connectionEpoch: 2 }),
    ask: async (request) => { log.push(["ask", request]); return state.answer; },
    call: async (method, params) => {
      log.push([method, params]);
      if (method === "btw-session") return { sessionMetadata: { lineageDetached: true } };
      return { worktree: null };
    },
    sessionWorktree: async (action, target, payload) => { log.push(["worktree", action, target.id, Object.keys(payload)]); return { worktree: null }; },
    sessionAction: async (action, target, payload) => { log.push(["action", action, target.id, payload.nestedSettled]); return true; },
    confirmCouldntCheck: async () => true, applyMetadata: (entries) => log.push(["metadata", Object.keys(entries)]),
    toast: (message) => log.push(["toast", message]), formatMessage: (message, values) => `${message.id}:${JSON.stringify(values)}`,
    t: (text) => text, ...overrides,
  };
  return { state, log, flow: createNestedSessionsFlow(() => state) };
}

test("nested flow: nothing to ask when the core keeps no /btw children or the family is empty", async () => {
  const off = flowHost({ connected: false });
  assert.equal(await off.flow.nestedSessionsGate("archive", sessions[0]), "go");
  assert.equal(off.flow.nestedSessionsToAsk("A", "archive"), null);
  const lone = flowHost();
  assert.equal(await lone.flow.nestedSessionsGate("archive", sessions[2]), "go");
  assert.equal(lone.log.length, 0);
  assert.equal(await lone.flow.nestedSessionsGate("delete", sessions[0], { nestedSettled: true }), "go");
});

test("nested flow: archive asks with the family's counts; Only moves the detachable children to the top level", async () => {
  const h = flowHost({ active: { C: true } });
  h.state.answer = "only";
  const proceed = await h.flow.nestedSessionsGate("archive", sessions[0]);
  const [, request] = h.log.find(([kind]) => kind === "ask");
  assert.deepEqual({ ...request, checkAll: typeof request.checkAll }, { action: "archive", sessionTitle: "Parent", nestedCount: 3, boundCount: 1, workingCount: 1, checkAll: "undefined" });
  assert.equal(typeof proceed, "function");
  assert.equal(await proceed(), true);
  assert.deepEqual(h.log.filter(([kind]) => kind === "btw-session").map(([, params]) => params), [{ op: "detach", sessionId: "B", expected: { connectionId: 1, connectionEpoch: 2 } }]);
  assert.deepEqual(h.log.find(([kind]) => kind === "metadata"), ["metadata", ["B"]]);
  // Cancel answers false; a failed move toasts and calls the archive off.
  h.state.answer = null;
  assert.equal(await h.flow.nestedSessionsGate("archive", sessions[0]), false);
  const failing = flowHost({ call: async () => ({ status: "disabled", reason: "x" }) });
  failing.state.answer = "only";
  assert.equal(await (await failing.flow.nestedSessionsGate("archive", sessions[0]))(), false);
  assert.match(failing.log.find(([kind]) => kind === "toast")[1], /^d8suG8Ad49:\{"count":1\}$/);
});

test("nested flow: Delete all checks every member, then deletes each one (settled) before the session itself", async () => {
  const h = flowHost();
  h.state.answer = "all";
  // The dialog runs checkAll before it answers.
  h.state.ask = async (request) => { h.log.push(["ask", request]); await request.checkAll(); return "all"; };
  const proceed = await h.flow.nestedSessionsGate("delete", sessions[0]);
  assert.equal(typeof proceed, "function");
  assert.ok("worktree" in proceed, "the session's own worktree read rides along");
  assert.deepEqual(h.log.filter(([kind]) => kind === "worktree-status").map(([, p]) => p.threadId).sort(), ["A", "B", "C", "D"]);
  assert.deepEqual(h.log.filter(([kind]) => kind === "worktree").map(([, , id]) => id), ["C", "B", "D", "A"]);
  assert.equal(await proceed(), true);
  assert.deepEqual(h.log.filter(([kind]) => kind === "action").map(([, action, id, settled]) => [action, id, settled]),
    [["delete", "C", true], ["delete", "B", true], ["delete", "D", true]]);
  // A member's declined worktree confirm calls the whole delete off.
  const declined = flowHost({ sessionWorktree: async (action, target) => (target.id === "B" ? false : { worktree: null }) });
  declined.state.answer = "all";
  assert.equal(await declined.flow.nestedSessionsGate("delete", sessions[0]), false);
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
  assert.deepEqual(asked.flow.nestedSessionsToAsk("A", "archive"), { nested: ["C", "B", "D"], canStay: ["C", "B"] });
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

test("environmentDeleteTargets: live Code sessions started from the environment, with running and pinned", () => {
  const list = [{ id: "a" }, { id: "b" }, { id: "c", archived: true }, { id: "d" }, { id: "e" }];
  const sessionMetadata = { a: { environmentId: "env" }, b: { environmentId: "env" }, c: { environmentId: "env" }, d: { environmentId: "other" }, e: { environmentId: "env", surface: "chat" } };
  const targets = env.environmentDeleteTargets("env", { sessions: list, sessionMetadata, isRunning: (id) => id === "b", pinnedIds: ["a"] });
  assert.deepEqual([...targets.keys()], ["a", "b"]);
  assert.deepEqual([targets.get("a").running, targets.get("a").pinned, targets.get("b").running], [false, true, true]);
  const later = new Map(targets);
  later.set("a", { ...targets.get("a"), running: true });
  assert.equal(env.environmentDeleteTargetsChanged(targets, targets), false);
  assert.equal(env.environmentDeleteTargetsChanged(targets, later), true);
  assert.equal(env.environmentDeleteTargetsChanged(targets, new Map([["a", targets.get("a")]])), true);
});

function envHost({ answer = "withSessions", rows = [["a"], ["b"]], fail = [], changeAfterAsk = false } = {}) {
  const log = [];
  let asked = false;
  const map = (list) => new Map(list.map(([id, running = false]) => [id, { target: { id }, running, pinned: false }]));
  const host = {
    readTargets: () => (asked && changeAfterAsk ? map([...rows, ["z"]]) : map(rows)),
    ask: async (question) => { asked = true; log.push(["ask", question]); return answer; },
    deleteSession: async (target) => { log.push(["delete", target.id]); if (fail.includes(target.id)) throw new Error("no"); return true; },
    removeEnvironment: async (environment, result) => log.push(["remove", environment.id, result]),
    environmentExists: () => true, format: (message, values) => `${message.id}:${JSON.stringify(values ?? {})}`,
    toast: (message, variant) => log.push(["toast", message.split(":")[0], variant]),
  };
  return { log, run: env.createEnvironmentDelete(host) };
}

test("environment delete: no sessions falls back to the plain confirm; the answers delete what they say", async () => {
  const empty = envHost({ rows: [] });
  assert.equal(await empty.run({ environment: { id: "env", name: "Dev" } }), false);
  const only = envHost({ answer: "environmentOnly" });
  assert.equal(await only.run({ environment: { id: "env", name: "Dev" } }), true);
  assert.deepEqual(only.log.slice(1), [["remove", "env", { deleteChoice: "environment_only", deletedSessionCount: 0 }]]);
  assert.deepEqual(only.log[0][1], { name: "Dev", count: 2, pinnedCount: 0, runningCount: 0, someRanElsewhere: false });
  const both = envHost();
  await both.run({ environment: { id: "env", name: "Dev" } });
  assert.deepEqual(both.log.slice(1), [["delete", "a"], ["delete", "b"], ["toast", env.ENVIRONMENT_DELETE_BULK_MESSAGES.bulkDeleted.id, "neutral"],
    ["remove", "env", { deleteChoice: "with_sessions", deletedSessionCount: 2 }]]);
  const cancelled = envHost({ answer: null });
  assert.equal(await cancelled.run({ environment: { id: "env", name: "Dev" } }), true);
  assert.equal(cancelled.log.length, 1);
});

test("environment delete: a failed session keeps the environment; changed sessions delete nothing", async () => {
  const failed = envHost({ fail: ["b"] });
  await failed.run({ environment: { id: "env", name: "Dev" } });
  assert.deepEqual(failed.log.filter(([kind]) => kind !== "ask").map(([kind, a, b]) => [kind, a, b]),
    [["delete", "a", undefined], ["delete", "b", undefined], ["toast", env.ENVIRONMENT_DELETE_BULK_MESSAGES.bulkDeleted.id, "neutral"], ["toast", env.ENVIRONMENT_DELETE_MESSAGES.environmentKept.id, "danger"]]);
  const changed = envHost({ changeAfterAsk: true });
  await changed.run({ environment: { id: "env", name: "Dev" } });
  assert.deepEqual(changed.log.slice(1), [["toast", env.ENVIRONMENT_DELETE_MESSAGES.nothingDeleted.id, "danger"]]);
});

test("environment delete question: text parts and the one-open-question store", async () => {
  const intl = { formatMessage: (message) => message.id };
  const m = env.ENVIRONMENT_DELETE_QUESTION_MESSAGES;
  assert.equal(env.environmentDeleteQuestionText(intl, { name: "Dev", count: 3, pinnedCount: 1, runningCount: 3 }), [m.keepOrDelete.id, m.somePinned.id, m.allRunning.id].join(" "));
  assert.equal(env.environmentDeleteQuestionText(intl, { name: "Dev", count: 2, pinnedCount: 2 }), [m.keepOrDelete.id, m.allPinned.id].join(" "));
  const first = env.askEnvironmentDelete({ name: "A", count: 1 });
  const second = env.askEnvironmentDelete({ name: "B", count: 2 });
  assert.equal(await first, null);
  const open = env.pendingEnvironmentDelete();
  assert.equal(open.name, "B");
  env.settleEnvironmentDelete(open, "withSessions");
  assert.equal(await second, "withSessions");
  assert.equal(env.pendingEnvironmentDelete(), null);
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
  assert.match(mainCjs, /case "auto-open-files-read": return \{ launchAutoOpenFiles: config\?\.launchAutoOpenFiles !== false \};/);
  assert.match(mainCjs, /typeof p\.launchAutoOpenFiles === "boolean"\) config\.launchAutoOpenFiles = p\.launchAutoOpenFiles;/);
  assert.match(preview, /case "preview-agent-file":/);
  assert.match(renderer, /autoOpenTarget\(e, autoOpenContext\.current\)/);
  assert.match(renderer, /<SourceNestedSessionsConfirm \/>/);
  assert.match(renderer, /<SourceDiscardDraftDialog \/>/);
  assert.match(renderer, /<SourceEnvironmentDeleteQuestion \/>/);
  // The four user closes (⌘W / Escape, the pane menu, the side's close, the split host) ask first; as in 0.3, the layout
  // effect close and the Cowork viewer's toolbar close stay direct.
  assert.equal((renderer.match(/closeSplitSide\([^)]*splitStore\.close\)/g) ?? []).length, 4);
  assert.equal((renderer.match(/splitStore\.close\(/g) ?? []).length, 2);
  assert.ok(read("src/source-sidebar.jsx").includes('dragPinHintStore.maybeShowDragPinHint'));
  assert.ok(read("src/source-preview-pane.jsx").includes("useAutoOpenFilesMenuProps(sessionId)"));
});

test("zh-CN: every new string has a translation", () => {
  i18n.setLocale("zh-CN");
  try {
    for (const text of ["Archive session?", "Archive this session", "Delete this session", "Discard draft?", "Start session", "Start task", "Checking sessions…",
      "Tip: you can drag sessions here to pin them", "Auto-open files DeepSeek writes", nestedModel.NESTED_SESSIONS_MESSAGES.deleteNamed.defaultMessage,
      env.ENVIRONMENT_DELETE_QUESTION_MESSAGES.keepOrDelete.defaultMessage, env.ENVIRONMENT_DELETE_MESSAGES.environmentKept.defaultMessage])
      assert.notEqual(i18n.t(text), text, text);
    assert.equal(i18n.t("Archive all {count} sessions", { count: 3 }), "归档全部 3 个会话");
  } finally { i18n.setLocale("en-US"); }
});
