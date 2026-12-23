import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { cleanDictationText, applyCustomTerms } = require("../electron/dictation-cleanup.cjs");
const { createVoiceHotkeys, validQuickEntryShortcut, validQuickEntryDictationShortcut, validDictationShortcut } = require("../electron/voice-hotkeys.cjs");
const { desktopPatch, desktopPreferences } = require("../electron/desktop-settings.cjs");
const { quickEntryPage } = require("../electron/quick-entry/page.cjs");

import {
  buildAsideQuestion,
  stripAsideInstructions,
  isAsideQuestion,
  canTriggerAside,
  sanitizeAsideHistory,
  injectAsideEntries,
  upsertAsideRecord,
  removeAsideRecord,
  persistableAsides,
} from "../src/code-asides-model.mjs";
import {
  parseDictationShortcut,
  matchesDictationShortcut,
  polishDictatedTranscript,
  guidanceFor,
} from "../src/composer-dictation-model.mjs";
import {
  ASIDE_QUESTION_SYSTEM,
  SIDE_QUESTION_SYSTEM,
  isAsideQuestionText,
  sideQuestionPrompt,
} from "../../harness/packages/acp-bridge/src/side-question.js";

test("Feature 4 (Asides): official <aside_instructions> prompt, attachment notes, and eligibility gate", () => {
  const q = buildAsideQuestion("Can you also update the tests?", 1, 2);
  assert.ok(isAsideQuestion(q));
  assert.ok(isAsideQuestionText(q));
  assert.match(q, /<aside_instructions>/);
  assert.match(q, /1 image is attached to the message below/);
  assert.match(q, /2 files are attached to the message below/);
  assert.equal(stripAsideInstructions(q).endsWith("Can you also update the tests?"), true);

  assert.equal(canTriggerAside({ mode: "code", running: true, sideQuestionsSupported: true, lane: "next", text: "Wait, use TypeScript" }), true);
  assert.equal(canTriggerAside({ mode: "code", running: true, sideQuestionsSupported: true, lane: "later", text: "Wait" }), false);
  assert.equal(canTriggerAside({ mode: "code", running: true, sideQuestionsSupported: true, lane: "next", text: "/clear" }), false);
  assert.equal(canTriggerAside({ mode: "code", running: false, sideQuestionsSupported: true, lane: "next", text: "Hello" }), false);
  assert.equal(canTriggerAside({ mode: "code", running: true, sideQuestionsSupported: true, lane: "next", text: "Hi", inFlightCount: 3 }), false);

  // ACP side-question prompt routes aside questions with ASIDE_PROMPT_PREFIX and exposes ASIDE_QUESTION_SYSTEM.
  const prompt = sideQuestionPrompt({ transcript: "User: refactor foo", history: [], question: q });
  assert.match(prompt, /Message typed by the user while you are working/);
  assert.notEqual(ASIDE_QUESTION_SYSTEM, SIDE_QUESTION_SYSTEM);
});

test("Feature 4 (Asides): inline transcript injection matches UUID and fallback text with official aside entry shape", () => {
  const userEntryA = { id: "u-1", sourceUuid: "uuid-1", author: "user", items: [{ kind: "text", id: "t1", text: "What file are you editing?" }] };
  const userEntryB = { id: "u-2", sourceUuid: "server-uuid-2", author: "user", items: [{ kind: "text", id: "t2", text: "Skip lint for now" }] };
  const assistantWork = { id: "a-1", author: "assistant", items: [{ kind: "text", id: "a1", text: "Working..." }] };

  const asides = [
    { messageUuid: "uuid-1", status: "done", text: "I am currently editing server.js.", at: 1700000000000, question: "What file are you editing?" },
    { messageUuid: "client-uuid-2", status: "done", text: "Got it, I will skip lint at the next step.", at: 1700000001000, question: "Skip lint for now", matchText: "Skip lint for now" },
  ];

  const injected = injectAsideEntries([assistantWork, userEntryA, userEntryB], asides);
  assert.equal(injected.length, 5);
  assert.equal(injected[2].id, "aside:uuid-1");
  assert.equal(injected[2].author, "assistant");
  assert.equal(injected[2].aside, true);
  assert.equal(injected[2].turnEnded, true);
  assert.equal(injected[2].items[0].text, "I am currently editing server.js.");
  assert.equal(injected[4].id, "aside:client-uuid-2");
  assert.equal(injected[4].items[0].text, "Got it, I will skip lint at the next step.");

  // Queued-only mid-turn message (Antigravity: message sits in queue bar, not yet in transcript entries).
  const queuedOnly = injectAsideEntries([assistantWork], [
    { messageUuid: "q-1", status: "pending", text: "", at: 1700000002000, question: "hi test can u see my message" },
    { messageUuid: "q-2", status: "done", text: "Yes, I see your message while I keep working!", at: 1700000003000, question: "still working?" },
  ]);
  assert.equal(queuedOnly.length, 5);
  assert.equal(queuedOnly[1].author, "user");
  assert.equal(queuedOnly[1].awaitingPickup, true);
  assert.equal(queuedOnly[2].id, "aside:q-1");
  assert.equal(queuedOnly[2].items[0].text, "…");
  assert.equal(queuedOnly[4].id, "aside:q-2");
  assert.equal(queuedOnly[4].items[0].text, "Yes, I see your message while I keep working!");

  // History sanitization replaces @ with fullwidth ＠ (official yS).
  const hist = sanitizeAsideHistory([{ messageUuid: "m1", status: "done", question: "check @foo", text: "will check @foo", at: 1 }]);
  assert.deepEqual(hist, [{ question: "check \uFF20foo", answer: "will check \uFF20foo" }]);

  // Upsert / remove / persistable cap
  let list = upsertAsideRecord([], { messageUuid: "m1", status: "pending", text: "", at: 1 });
  list = upsertAsideRecord(list, { messageUuid: "m1", status: "done", text: "ok", at: 1 });
  assert.equal(persistableAsides(list).length, 1);
  assert.equal(removeAsideRecord(list, "m1").length, 0);
});

test("Feature 3 (Dictation): cleanup, custom terms, shortcut parser, and silence guidance", () => {
  assert.equal(cleanDictationText("um, I want green, no, yellow please", { cleanUp: true }), "I want yellow please");
  assert.equal(cleanDictationText("嗯，改成周二，不对，周三发版", { cleanUp: true }), "改成周三发版");
  assert.equal(applyCustomTerms("openclaude uses swiftui and anthropic", ["OpenClaude", "SwiftUI"]), "OpenClaude uses SwiftUI and anthropic");
  assert.equal(polishDictatedTranscript("uh hello openclaude", { cleanUp: true, terms: ["OpenClaude"] }), "hello OpenClaude");

  const macDefault = parseDictationShortcut("default", true);
  assert.equal(macDefault.cmd, true);
  assert.equal(macDefault.code, "KeyD");
  assert.equal(macDefault.label, "⌘D");
  assert.equal(matchesDictationShortcut({ metaKey: true, ctrlKey: false, altKey: false, shiftKey: false, code: "KeyD", key: "d" }, macDefault), true);
  assert.equal(matchesDictationShortcut({ metaKey: false, ctrlKey: false, altKey: false, shiftKey: false, code: "KeyD", key: "d" }, macDefault), false);
  assert.equal(parseDictationShortcut("off", true), null);

  const silenceGuide = guidanceFor("silence_timeout");
  assert.match(silenceGuide.body, /1 minute/);
});

test("Feature 1 (Desktop Hold-to-Talk & Quick Entry Voice): settings validation, HUD/cursor dictation, and Quick Entry voice markup", async () => {
  assert.equal(validQuickEntryShortcut("double-tap-option"), true);
  assert.equal(validQuickEntryDictationShortcut("capslock"), true);
  assert.equal(validDictationShortcut({ accelerator: "Cmd+Shift+D" }), true);

  const patched = desktopPatch({
    quickEntryShortcut: "double-tap-option",
    quickEntryDictationShortcut: "capslock",
    dictationShortcut: "default",
    sableOtterEnabled: true,
    sableOtterTalkHold: "right-command+right-option",
    sableOtterDictateHold: "right-command",
    sableOtterShowLiveWords: true,
    sableOtterCleanUpDictation: "on",
    sableOtterTerms: ["OpenClaude"],
  });
  const prefs = desktopPreferences(patched);
  assert.equal(prefs.sableOtterEnabled, true);
  assert.equal(prefs.sableOtterDictateHold, "right-command");
  assert.deepEqual(prefs.sableOtterTerms, ["OpenClaude"]);

  // Quick Entry HTML includes the dictation microphone button and waveform bars.
  const html = quickEntryPage({ fontBase: "file:///fonts/" });
  assert.match(html, /qe-mic/);
  assert.match(html, /qe-mic-wave/);
  assert.match(html, /toggleDictation/);

  // Simulate global hold-to-dictate at cursor via voiceHotkeys + mocked native & dictation services.
  const nativeCalls = [];
  const hudEvents = [];
  let drainQueue = [];
  let dictationState = { state: "idle", session: 1, text: "", level: 0 };

  const native = {
    call: async (method, params) => {
      nativeCalls.push({ method, params });
      if (method === "hotkeyMonitorConfigure") return { running: true, needsTap: true };
      if (method === "hotkeyMonitorDrain") {
        const events = drainQueue.splice(0);
        return { running: true, events };
      }
      if (method === "insertTextAtCursor") return { inserted: true, method: "ax" };
      return {};
    },
  };
  const dictation = {
    call: async ({ op }) => {
      if (op === "start") {
        dictationState = { state: "recording", session: 7, text: "hello, no, OpenClaude", level: 0.6 };
        return { session: 7, locale: "en-US" };
      }
      if (op === "stop") {
        dictationState = { state: "idle", session: 7, text: "hello, no, OpenClaude", level: 0 };
        return { stopped: true };
      }
      if (op === "state") return dictationState;
      return {};
    },
  };
  const hud = {
    show: (p) => hudEvents.push({ op: "show", ...p }),
    update: (p) => hudEvents.push({ op: "update", ...p }),
    hide: () => hudEvents.push({ op: "hide" }),
    dispose: () => {},
  };

  const hotkeys = createVoiceHotkeys({
    globalShortcut: { register: () => true, unregister: () => {} },
    BaseWindow: { getFocusedWindow: () => null },
    webContents: { getFocusedWebContents: () => null },
    getConfig: () => prefs,
    getNative: () => native,
    getDictation: () => dictation,
    getQuickEntry: () => null,
    hud,
    onToggleQuickEntry: () => {},
    platform: "darwin",
  });

  await hotkeys.sync();
  assert.equal(hotkeys.status().tapRunning, true);

  await hotkeys.startCursorDictation();
  await new Promise((r) => setTimeout(r, 150));
  await hotkeys.stopCursorDictation();
  await new Promise((r) => setTimeout(r, 150));

  const inserted = nativeCalls.find((c) => c.method === "insertTextAtCursor");
  assert.ok(inserted, "expected insertTextAtCursor to be called after releasing hold-to-dictate key");
  assert.equal(inserted.params.text, "OpenClaude");
  assert.ok(hudEvents.some((e) => e.op === "show" && e.state === "recording"));
  assert.ok(hudEvents.some((e) => e.op === "update" && e.state === "done"));

  hotkeys.dispose();
});

test("Long dictation: HUD keeps newest tail visible and voice-hotkeys recovers text on error", async () => {
  const { hudHtml } = require("../electron/dictation-hud.cjs");
  assert.match(hudHtml(), /rawText\.slice\(-63\)/);

  const inserted = [];
  let state = { state: "recording", session: 9, text: "This is a long dictation transcript that must not disappear", level: 0.4 };
  const native = {
    call: async (method, params) => {
      if (method === "insertTextAtCursor") { inserted.push(params.text); return { inserted: true, method: "ax" }; }
      return {};
    },
  };
  const dictation = {
    call: async ({ op }) => {
      if (op === "start") return { session: 9, locale: "en-US" };
      if (op === "state") return state;
      return {};
    },
  };
  const hud = { show: () => {}, update: () => {}, hide: () => {}, dispose: () => {} };
  const hotkeys = createVoiceHotkeys({
    globalShortcut: { register: () => true, unregister: () => {} },
    BaseWindow: { getFocusedWindow: () => null },
    webContents: { getFocusedWebContents: () => null },
    getConfig: () => ({ sableOtterEnabled: true, sableOtterCleanUpDictation: "off", sableOtterTerms: [] }),
    getNative: () => native,
    getDictation: () => dictation,
    getQuickEntry: () => null,
    hud,
    onToggleQuickEntry: () => {},
    platform: "darwin",
  });

  await hotkeys.startCursorDictation();
  await new Promise((r) => setTimeout(r, 150));
  state = { state: "error", session: 9, text: "This is a long dictation transcript that must not disappear", level: 0, error: "recognition_failed" };
  await new Promise((r) => setTimeout(r, 150));
  assert.deepEqual(inserted, ["This is a long dictation transcript that must not disappear"]);
  hotkeys.dispose();
});
