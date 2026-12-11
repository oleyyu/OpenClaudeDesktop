// v0.1 fix group B: composer and queue regressions in main.jsx / composer-attachments-model.mjs.
// F17 first-message titles cut by character, never inside a surrogate pair. F19 'Send now' on a queued message steers
// the server's input (attachment note included). F22 a terminal run's output goes alone (v0.3 code-bugcheck-composer-4).
// F24 /clear leaves no '/clear' draft behind in the session it archives.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { attachmentInputs, firstMessageName, shownQueueList } from "../src/composer-attachments-model.mjs";
import { editableDraft, queueFromList, FOLDER_NOTE_PREFIX } from "../src/queued-messages-model.mjs";
import * as drafts from "../src/composer-draft-store.mjs";

const main = fs.readFileSync(new URL("../src/main.jsx", import.meta.url), "utf8");
// A render-level function of App: from its declaration to the first line that closes it at the App body's indent.
const body = (name) => {
  const from = main.search(new RegExp(`\\n  (?:async )?function ${name}\\(`));
  assert.ok(from > 0, name);
  return main.slice(from + 1, main.indexOf("\n  }\n", from) + 4);
};
const loneSurrogate = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;

test("F17: a first-message title never ends in half an emoji", () => {
  const text = `${"a".repeat(63)}\u{1F600} thanks`;
  const name = firstMessageName(text, []);
  assert.doesNotMatch(name, loneSurrogate);
  assert.equal(name, `${"a".repeat(63)}\u{1F600}`, "64 characters, the emoji whole");
  const stay = firstMessageName(`${"b".repeat(79)}\u{1F680}${"c".repeat(10)}\nsecond line`, [], { max: 80, firstLine: true });
  assert.doesNotMatch(stay, loneSurrogate);
  assert.equal(Array.from(stay).length, 80);
  // A grapheme (a flag, a ZWJ family) is not split either.
  const flag = firstMessageName(`${"x".repeat(63)}\u{1F1E8}\u{1F1F3}tail`, []);
  assert.equal(flag, `${"x".repeat(63)}\u{1F1E8}\u{1F1F3}`);
  // The files-only fallback is cut the same way.
  const files = firstMessageName("", [{ name: `${"f".repeat(63)}\u{1F4C4}.md`, path: "/w/x.md" }]);
  assert.doesNotMatch(files, loneSurrogate);
  // Short names and the existing behavior stay as they were.
  assert.equal(firstMessageName("line one\nline two", [], { max: 80, firstLine: true }), "line one");
  assert.equal(firstMessageName("x".repeat(100), []).length, 64);
  assert.equal(firstMessageName("   ", []), "");
});

test("F19: a queued entry keeps the server's input for 'Send now'", () => {
  const sent = attachmentInputs([{ id: "/w/report.pdf", kind: "file", status: "ready", name: "report.pdf", path: "/w/report.pdf" }], { fileMentions: false });
  const raw = [{ type: "text", text: "summarise this", text_elements: [] }, ...sent];
  assert.match(raw[1].text, /\[Attached file: \/w\/report\.pdf\]/);
  const queue = queueFromList(shownQueueList({ data: [{ id: "q1", input: raw, clientUserMessageId: "c1" }, { id: "q2", input: [{ type: "text", text: "plain", text_elements: [] }] }] }), "t");
  const [entry, plain] = queue.entries;
  assert.doesNotMatch(entry.preview, /Attached file/, "the bar still shows the shown input");
  assert.equal(editableDraft(entry).text, "summarise this");
  assert.deepEqual(entry.rawInput, raw, "the note is kept for the steer");
  assert.equal(plain.rawInput, undefined, "an entry without a note has nothing extra");
  const steer = body("queueSteer");
  assert.match(steer, /const input = entry\.rawInput \?\? entry\.input;/);
  assert.match(steer, /call\("steer", \{ threadId, expectedTurnId: turnId, input, clientUserMessageId \}\)/);
  assert.match(steer, /rpc\("thread\/queue\/add", \{ threadId, input, clientUserMessageId \}\)/);
  assert.doesNotMatch(steer, /input: entry\.input/);
});

test("F22: sendShellOutput builds its input from the output text and the folder note only", () => {
  const send = body("sendShellOutput");
  assert.doesNotMatch(send, /composerInput\(/);
  assert.match(send, /input = shellOutputInput\(shellOutputMessage\(command, result\)\);/);
  const input = body("shellOutputInput");
  for (const composerState of ["attachments", "mentions", "snippetText", "selectedElementInputs", "attachmentInputs", "draft"])
    assert.doesNotMatch(input, new RegExp(`\\b${composerState}\\b`), composerState);
  const make = (folders) => new Function("additionalFolders", "FOLDER_NOTE_PREFIX", `${input}\nreturn shellOutputInput;`)(folders, FOLDER_NOTE_PREFIX);
  assert.deepEqual(make([])("out"), [{ type: "text", text: "out", text_elements: [] }]);
  assert.deepEqual(make(["/a", "/b"])("out").map((part) => part.text), ["out", "Additional workspace directories for this task:\n/a\n/b"]);
});

// F24: clearSession's navigation and clearCommand run in main.jsx's order over the real draft code (switchComposerDraft,
// persistComposer, clearStashedDraft and executeCommand's clearCommand) and an in-memory localStorage.
function draftHarness() {
  const store = new Map();
  const storage = { get length() { return store.size; }, key: (index) => [...store.keys()][index] ?? null, getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => store.set(key, String(value)), removeItem: (key) => store.delete(key) };
  const app = { draft: "/clear", attachments: [], mentions: [], loadSeq: { current: 1 } };
  const refs = { composerDrafts: { current: new Map() }, liveComposer: { current: null }, pendingDraftWrite: { current: null }, draftRestores: { current: new Set() },
    modeRef: { current: "code" }, projectDraftRef: { current: null } };
  const scope = {
    ...refs, ...drafts, sessionDraftKey: drafts.draftKey, browserStorage: () => storage, restorePersistedDraft: () => null, revokePreview() {},
    setDraft: (update) => { app.draft = typeof update === "function" ? update(app.draft) : update; },
    setAttachments: (value) => { app.attachments = value; }, setMentions: (value) => { app.mentions = value; },
  };
  const make = (source, extra = {}) => { const all = { ...scope, ...extra }; return new Function(...Object.keys(all), `return (${source});`)(...Object.values(all)); };
  const draftKeyArrow = main.slice(main.indexOf("const draftKey = (sessionId,") + "const draftKey = ".length, main.indexOf("\n", main.indexOf("const draftKey = (sessionId,"))).replace(/;$/, "");
  scope.draftKey = make(draftKeyArrow, { homeKey: () => "home" });
  scope.persistComposer = make(body("persistComposer").trim());
  const switchComposerDraft = make(body("switchComposerDraft").trim());
  scope.clearStashedDraft = make(body("clearStashedDraft").trim());
  const clearSource = main.slice(main.indexOf("const clearCommand = () => {") + "const clearCommand = ".length, main.indexOf("\n    };", main.indexOf("const clearCommand = () => {")) + 6);
  // A render refreshes liveComposer (main.jsx `liveComposer.current = { text: draft, attachments, mentions }`); a state
  // setter called in the same tick (React batches it) does not.
  const render = () => { refs.liveComposer.current = { text: app.draft, attachments: app.attachments, mentions: app.mentions }; };
  render();
  return {
    app, storage, refs, render,
    // openSession: ++loadSeq, then the composer switch over the last rendered draft.
    navigate: (from, to) => { app.loadSeq.current += 1; switchComposerDraft(from, to); },
    clearCommand: (origin, sourceDraft) => make(clearSource, { sourceDraft, sequence: 1, loadSeq: app.loadSeq, origin }),
  };
}

test("F24: /clear navigates before it clears, so the archived session keeps no '/clear' draft", () => {
  const clear = body("clearSession");
  const navigateAt = clear.indexOf("navigate(id);"), clearAt = clear.indexOf("clearCommand();", clear.indexOf("const r = await rpc(\"thread/start\""));
  assert.ok(navigateAt > 0 && clearAt > 0);
  // The two steps in clearSession's order, over the real draft code.
  const harness = draftHarness();
  const clearCommand = harness.clearCommand("A", "/clear");
  for (const step of navigateAt < clearAt ? ["navigate", "clear"] : ["clear", "navigate"]) {
    if (step === "navigate") harness.navigate("A", "B"); else clearCommand();
  }
  assert.equal(harness.refs.composerDrafts.current.get(drafts.draftKey("A")), undefined, "no stashed '/clear' for A");
  assert.equal(drafts.readPersistedDraft(harness.storage, drafts.draftKey("A")), null, "no stored '/clear' for A");
  assert.equal(harness.app.draft, "", "B opens with an empty composer");
  // The branch without a live row to continue (Home, an archived row) navigates first as well.
  assert.match(clear, /if \(!origin \|\| !old \|\| old\.archived\) \{ if \(origin\) navigate\(null\); clearCommand\(\); return; \}/);
});

test("F24: a draft typed while /clear ran stays with the old session", () => {
  const harness = draftHarness();
  const clearCommand = harness.clearCommand("A", "/clear");
  harness.app.draft = "keep me"; harness.render();
  harness.navigate("A", "B"); clearCommand();
  assert.equal(drafts.readPersistedDraft(harness.storage, drafts.draftKey("A"))?.text, "keep me");
});
