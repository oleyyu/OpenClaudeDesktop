import "./support/official-dom-at-load.mjs";
import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createServer } from "vite";
import react from "@vitejs/plugin-react";

import { createFileSearchController } from "../src/files-search-model.mjs";
import { resolveAutoOpenPath, autoOpenTarget } from "../src/auto-open-files-watch.mjs";
import {
  parseDictationShortcut,
  matchesDictationShortcut,
  dictationShortcutTargetBlocked,
} from "../src/composer-dictation-model.mjs";
import { routeTerminalKey } from "../src/terminal-event-routing.mjs";
import {
  findLinks,
  isCmdShell,
  isPowerShell,
  quoteShellPath,
  terminalDropText,
} from "../src/terminal-pane-model.mjs";
import { macChordView } from "../src/pane-keys-model.mjs";
import { globalShortcutCommand, shortcutsDialogSections } from "../src/shortcuts-dialog-model.mjs";
import { shortcutCaps, shortcutSequence } from "../src/shortcut-model.mjs";
import { sessionMentionMatches } from "../src/mention-model.mjs";
import { environmentActivity, startSetupRows } from "../src/code-start-host-model.mjs";
import { fileChangesDiff } from "../src/turn-edits-model.mjs";
import { parseUnifiedDiff } from "../src/diff-model.js";
import { matchDiffPath } from "../src/diff-reveal.mjs";
import { pathParts, renamedFromDisplay } from "../src/diff-file-header-model.mjs";
import { itemDeliverables } from "../src/deliverable-records.mjs";
import { APP_TOOL_SERVER } from "../src/agent-tool-titles.mjs";
import { codeCommentFinding, parseAssistantDirective, rewriteAssistantDirectives } from "../src/assistant-directives-model.mjs";
import { fileFindShortcut, fileEditorGoToLineAllowed } from "../src/file-find-model.mjs";
import { responseImageTarget } from "../src/response-image-model.mjs";
import { responseFileReference, responseLinkTarget } from "../src/response-link-model.mjs";
import { parseFileRef } from "../src/user-inline-model.mjs";
import { tabsForFolderChange } from "../src/file-live-refresh-model.mjs";
import {
  coworkOutputEvents,
  coworkOutputsByFolder,
  coworkOutputsData,
  isOutputEvent,
} from "../src/cowork-outputs-model.mjs";
import { createBreadcrumbLister } from "../src/file-breadcrumb-model.mjs";
import { breadcrumbSegments } from "../src/generated/code-current/breadcrumb-paths.mjs";
import {
  codeBlockRun,
  isPowerShellExecutable,
  terminalUsesPowerShell,
} from "../src/code-block-run-model.mjs";
import { folderName, isInsideHostRoot, pathBasename } from "../src/host-path-model.mjs";

const APP_ROOT = path.resolve(import.meta.dirname, "..");
const readSrc = (rel) => fs.readFileSync(path.join(APP_ROOT, "src", rel), "utf8");

let viteServer;
let codeTranscriptMod;
let coworkContextMod;

before(async () => {
  viteServer = await createServer({
    configFile: false,
    root: APP_ROOT,
    plugins: [react()],
    server: { middlewareMode: true, hmr: false, watch: null },
    appType: "custom",
    logLevel: "error",
  });
  codeTranscriptMod = await viteServer.ssrLoadModule("/src/source-code-transcript.jsx");
  coworkContextMod = await viteServer.ssrLoadModule("/src/source-cowork-context-adapters.jsx");
});

after(async () => {
  await viteServer?.close();
});

const keyEvent = (spec, extra = {}) => {
  const parts = spec.split("+");
  const name = parts.at(-1);
  const code = /^[a-z]$/.test(name)
    ? `Key${name.toUpperCase()}`
    : { ";": "Semicolon", "[": "BracketLeft", "]": "BracketRight", "/": "Slash", "\\": "Backslash", "`": "Backquote" }[name] ?? name;
  return {
    type: "keydown",
    key: name,
    code,
    ctrlKey: parts.includes("ctrl"),
    metaKey: parts.includes("meta"),
    altKey: parts.includes("alt"),
    shiftKey: parts.includes("shift"),
    isComposing: false,
    repeat: false,
    preventDefault() { this.prevented = true; },
    stopPropagation() { this.stopped = true; },
    stopImmediatePropagation() { this.stoppedImmediate = true; },
    ...extra,
  };
};

// ---------------------------------------------------------------------------
// P0 R1:D10-01: SourceComposerEditor unmount ReferenceError: win is not defined
// ---------------------------------------------------------------------------
test("R1:D10-01: SourceComposerEditor cleanup has no undeclared win/revealCaret/caretFrame references", () => {
  const src = readSrc("source-composer-editor.jsx");
  assert.doesNotMatch(src, /\bwin\.removeEventListener\b/);
  assert.doesNotMatch(src, /\bwin\.cancelAnimationFrame\b/);
  assert.doesNotMatch(src, /\brevealCaret\b/);
  assert.doesNotMatch(src, /\bcaretFrame\b/);
  // Verify the cleanup block still tears down observers, editor, listeners, and imperative properties cleanly.
  const cleanupMatch = /latest\.current\.inputRef\?\.\(input\);\s*return\(\)=>\{([\s\S]*?)\};\n \},\[\]\);/.exec(src);
  assert.ok(cleanupMatch, "expected mount useLayoutEffect cleanup block");
  const cleanupBody = cleanupMatch[1];
  for (const expected of ["latest.current.inputRef?.(null)", "resize.disconnect()", "children.disconnect()", "editor.destroy()"]) {
    assert.ok(cleanupBody.includes(expected), `cleanup should still call ${expected}`);
  }
  // Execute the cleanup block in strict mode with mocked locals to confirm zero ReferenceErrors.
  const calls = [];
  const input = { value: "hi", focus() {} };
  const cleanupFn = new Function(
    "latest", "view", "syncValue", "pendingValue", "resize", "children", "editor", "report", "setBubble", "input",
    `"use strict"; return () => {${cleanupBody}};`,
  )(
    { current: { inputRef: (v) => calls.push(["inputRef", v]) } },
    { current: {} },
    { current: () => {} },
    { current: {} },
    { disconnect: () => calls.push(["resize.disconnect"]) },
    { disconnect: () => calls.push(["children.disconnect"]) },
    {
      destroy: () => calls.push(["editor.destroy"]),
      dom: { removeEventListener: (ev) => calls.push(["removeEventListener", ev]) },
    },
    () => {},
    (v) => calls.push(["setBubble", v]),
    input,
  );
  assert.doesNotThrow(() => cleanupFn());
  assert.ok(calls.some(([k]) => k === "editor.destroy"));
  assert.ok(calls.some(([k]) => k === "resize.disconnect"));
  assert.equal("focus" in input, false);
});

// ---------------------------------------------------------------------------
// P1 R1:D10-02: Files pane filename search & content search on Windows roots
// ---------------------------------------------------------------------------
test("R1:D10-02: createFileSearchController accepts Windows drive and UNC response roots (filename & content)", async () => {
  for (const root of ["C:\\Users\\me\\proj", "C:/Users/me/proj", "\\\\server\\share\\proj", "/Users/me/proj"]) {
    let lastState = null;
    const controller = createFileSearchController({
      sessionId: "s1",
      workspaceRoot: root,
      search: async (req) => ({
        requestId: req.requestId,
        query: req.query,
        requestedRoot: root,
        root,
        complete: true,
        truncated: false,
        matches: req.mode === "content"
          ? [{ path: "src/app.ts", name: "app.ts", directory: false, line: 4, column: 2, preview: "const x = 1;", ranges: [[6, 7]] }]
          : [{ path: "src/app.ts", name: "app.ts", directory: false, positions: [4, 5] }],
      }),
      onState: (s) => { lastState = s; },
      setTimer: (fn) => { fn(); return 1; },
      clearTimer: () => {},
    });

    controller.setQuery("app");
    await new Promise((r) => setImmediate(r));
    assert.equal(lastState.phase, "success", `filename search should succeed for ${root}`);
    assert.equal(lastState.matches.length, 1);

    controller.setQuery("?const");
    await new Promise((r) => setImmediate(r));
    assert.equal(lastState.phase, "success", `content search should succeed for ${root}`);
    assert.equal(lastState.matches[0].line, 4);
    controller.dispose();
  }

  // Relative / invalid response.root must still fail validation.
  let errState = null;
  const bad = createFileSearchController({
    sessionId: "s1",
    workspaceRoot: "C:\\Users\\me\\proj",
    search: async (req) => ({
      requestId: req.requestId,
      query: req.query,
      requestedRoot: "C:\\Users\\me\\proj",
      root: "relative\\dir",
      matches: [],
    }),
    onState: (s) => { errState = s; },
    setTimer: (fn) => { fn(); return 1; },
    clearTimer: () => {},
  });
  bad.setQuery("app");
  await new Promise((r) => setImmediate(r));
  assert.equal(errState.phase, "error");
  bad.dispose();
});

// ---------------------------------------------------------------------------
// P1 R1:D10-03: Code transcript local images on Windows paths
// ---------------------------------------------------------------------------
test("R1:D10-03: containedImageSource, loadSessionImage, and fileUrlOf handle Windows paths safely", async () => {
  const saved = globalThis.desktop;
  const minted = [];
  globalThis.desktop = {
    mediaUrl: (p) => {
      minted.push(p);
      return `claude-media://v/t${minted.length}?v=1`;
    },
  };
  try {
    assert.equal(codeTranscriptMod.containedImageSource("C:\\Users\\me\\img.png", "C:\\Users\\me\\proj"), "claude-media://v/t1?v=1");
    assert.equal(codeTranscriptMod.containedImageSource("C:\\Users\\me\\img.png", null), "claude-media://v/t2?v=1");
    assert.equal(codeTranscriptMod.containedImageSource("out/shot.png", "C:\\Users\\me\\proj\\"), "claude-media://v/t3?v=1");
    assert.equal(codeTranscriptMod.containedImageSource("out/shot.png", "D:\\"), "claude-media://v/t4?v=1");
    assert.equal(await codeTranscriptMod.loadSessionImage("C:\\Users\\me\\proj\\shot.png", "C:\\Users\\me\\proj", null), "claude-media://v/t5?v=1");
    assert.equal(await codeTranscriptMod.loadSessionImage("C:/Users/me/proj/shot.png", null, null), "claude-media://v/t6?v=1");
    assert.deepEqual(minted, [
      "C:\\Users\\me\\img.png",
      "C:\\Users\\me\\img.png",
      "C:\\Users\\me\\proj\\out\\shot.png",
      "D:\\out\\shot.png",
      "C:\\Users\\me\\proj\\shot.png",
      "C:/Users/me/proj/shot.png",
    ]);

    // Schemes, drive-relative paths, UNC/device paths, and traversals remain blocked.
    for (const blocked of [
      "https://example.com/a.png",
      "file:///C:/Users/me/a.png",
      "C:relative.png",
      "\\\\server\\share\\a.png",
      "//server/share/a.png",
      "../secret.png",
      "C:\\Users\\me\\..\\secret.png",
    ]) {
      assert.equal(await codeTranscriptMod.loadSessionImage(blocked, "C:\\Users\\me\\proj", null), null, `should refuse ${blocked}`);
    }

    // fileUrlOf produces RFC 8089 file:/// URLs for both Windows and POSIX.
    assert.equal(codeTranscriptMod.fileUrlOf("C:\\a\\b #1?.png"), "file:///C:/a/b%20%231%3F.png");
    assert.equal(codeTranscriptMod.fileUrlOf("/x/#1?.png"), "file:///x/%231%3F.png");
  } finally {
    if (saved === undefined) delete globalThis.desktop;
    else globalThis.desktop = saved;
  }
});

// ---------------------------------------------------------------------------
// P1 R1:D10-04: Auto-open preview of agent-written files on Windows
// ---------------------------------------------------------------------------
test("R1:D10-04: resolveAutoOpenPath and autoOpenTarget resolve Windows paths without leading POSIX slash", () => {
  assert.equal(resolveAutoOpenPath("C:\\Users\\me\\proj\\index.html", "C:\\Users\\me\\proj"), "C:\\Users\\me\\proj\\index.html");
  assert.equal(resolveAutoOpenPath("c:/Users/me/proj/a/../index.html", "C:\\Users\\me\\proj"), "C:\\Users\\me\\proj\\index.html");
  assert.equal(resolveAutoOpenPath("index.html", "C:\\Users\\me\\proj"), "C:\\Users\\me\\proj\\index.html");
  assert.equal(resolveAutoOpenPath("./sub/../chart.svg", "C:\\Users\\me\\proj\\"), "C:\\Users\\me\\proj\\chart.svg");
  assert.equal(resolveAutoOpenPath("index.html", "D:\\"), "D:\\index.html");
  // POSIX preserved.
  assert.equal(resolveAutoOpenPath("out/page.html", "/work/site"), "/work/site/out/page.html");
  assert.equal(resolveAutoOpenPath("/abs/x.pdf", "/work"), "/abs/x.pdf");

  const event = {
    method: "item/completed",
    params: {
      threadId: "t1",
      item: {
        id: "i1",
        type: "fileChange",
        status: "completed",
        changes: [{ path: "C:\\Users\\me\\proj\\preview.html", kind: "add" }],
      },
    },
  };
  const target = autoOpenTarget(event, () => ({
    cwd: "C:\\Users\\me\\proj",
    browserTools: true,
    enabled: true,
    autoVerify: false,
    sessionState: "watched",
  }));
  assert.deepEqual(target, { sessionId: "t1", path: "C:\\Users\\me\\proj\\preview.html" });
});

// ---------------------------------------------------------------------------
// P2 R1:D2-11 & P1 R1:D10-05: Dictation shortcut preset & Ctrl+D target scoping
// ---------------------------------------------------------------------------
test("R1:D2-11 & R1:D10-05: CmdOrCtrl+Shift+D binds Ctrl+Shift+D on Windows and Ctrl+D never hijacks terminal or file editor", () => {
  const winShiftD = parseDictationShortcut({ accelerator: "CmdOrCtrl+Shift+D" }, false);
  assert.deepEqual(
    { cmd: winShiftD.cmd, ctrl: winShiftD.ctrl, shift: winShiftD.shift, alt: winShiftD.alt, code: winShiftD.code, label: winShiftD.label },
    { cmd: false, ctrl: true, shift: true, alt: false, code: "KeyD", label: "Ctrl+Shift+D" },
  );
  assert.equal(matchesDictationShortcut(keyEvent("ctrl+shift+d"), winShiftD), true);
  assert.equal(matchesDictationShortcut(keyEvent("meta+shift+d"), winShiftD), false);

  // Legacy saved Cmd+Shift+D also resolves cleanly to Ctrl+Shift+D on Windows and Cmd+Shift+D on macOS.
  const legacyWin = parseDictationShortcut({ accelerator: "Cmd+Shift+D" }, false);
  assert.equal(legacyWin.ctrl, true);
  assert.equal(legacyWin.cmd, false);
  const macShiftD = parseDictationShortcut({ accelerator: "CmdOrCtrl+Shift+D" }, true);
  assert.equal(macShiftD.cmd, true);
  assert.equal(macShiftD.ctrl, false);
  assert.equal(macShiftD.label, "⇧⌘D");

  // Settings preset uses CmdOrCtrl+Shift+D with platform labels.
  const settingsSrc = readSrc("source-settings-desktop.jsx");
  assert.match(settingsSrc, /value:\s*'CmdOrCtrl\+Shift\+D'/);
  assert.match(settingsSrc, /Ctrl\+Shift\+D/);
  assert.match(settingsSrc, /Ctrl\+D/);

  // Target blocking protects embedded terminal (Ctrl+D EOF) and CodeMirror file editor on Windows.
  const winDefault = parseDictationShortcut("default", false);
  const macDefault = parseDictationShortcut("default", true);
  const targetMatching = (...selectors) => ({
    closest: (sel) => (selectors.some((s) => sel.includes(s)) ? {} : null),
  });
  const composerNode = { contains: (t) => t === composerTarget };
  const composerTarget = { closest: (sel) => (sel.includes("[contenteditable]") ? composerNode : null) };

  assert.equal(dictationShortcutTargetBlocked(targetMatching("[data-ccd-terminal]"), { isMac: false, parsed: winDefault, editorNode: composerNode }), true);
  assert.equal(dictationShortcutTargetBlocked(targetMatching(".xterm"), { isMac: false, parsed: winDefault, editorNode: composerNode }), true);
  assert.equal(dictationShortcutTargetBlocked(targetMatching(".cm-editor"), { isMac: false, parsed: winDefault, editorNode: composerNode }), true);
  assert.equal(dictationShortcutTargetBlocked(targetMatching("[data-file-viewer]"), { isMac: false, parsed: winDefault, editorNode: composerNode }), true);
  assert.equal(dictationShortcutTargetBlocked(targetMatching("input"), { isMac: false, parsed: winDefault, editorNode: composerNode }), true);
  assert.equal(dictationShortcutTargetBlocked(composerTarget, { isMac: false, parsed: winDefault, editorNode: composerNode }), false);
  assert.equal(dictationShortcutTargetBlocked({ closest: () => null }, { isMac: false, parsed: winDefault, editorNode: composerNode }), false);
  // Stopping an active dictation always works regardless of focus.
  assert.equal(dictationShortcutTargetBlocked(targetMatching("[data-ccd-terminal]"), { isMac: false, parsed: winDefault, editorNode: composerNode, status: "recording" }), false);
  // macOS Cmd+D unchanged.
  assert.equal(dictationShortcutTargetBlocked(targetMatching("[data-ccd-terminal]"), { isMac: true, parsed: macDefault, editorNode: composerNode }), false);

  // use-composer-dictation.js gates start on availability and dictationShortcutTargetBlocked.
  const hookSrc = readSrc("use-composer-dictation.js");
  assert.match(hookSrc, /dictationShortcutTargetBlocked\(/);
  assert.match(hookSrc, /disablesDictation\(avail\.reason\)/);
});

// ---------------------------------------------------------------------------
// P1 R1:D10-06: Ctrl+V paste in embedded terminals on Windows
// ---------------------------------------------------------------------------
test("R1:D10-06: routeTerminalKey yields Ctrl+V and Ctrl+Shift+V to native paste on Windows without preventDefault", () => {
  const term = { hasSelection: () => false, getSelection: () => "" };
  const winV = keyEvent("ctrl+v");
  assert.equal(routeTerminalKey(winV, term, () => {}, { mac: false }), "paste");
  assert.equal(winV.prevented, undefined, "must not preventDefault so native Chromium/Electron paste event fires");

  const winShiftV = keyEvent("ctrl+shift+v", { key: "V" });
  assert.equal(routeTerminalKey(winShiftV, term, () => {}, { mac: false }), "paste");
  assert.equal(winShiftV.prevented, undefined);

  // macOS keeps Ctrl+V untouched for shell ^V quoted-insert.
  assert.equal(routeTerminalKey(keyEvent("ctrl+v"), term, () => {}, { mac: true }), null);
  assert.equal(routeTerminalKey(keyEvent("ctrl+alt+v"), term, () => {}, { mac: false }), null);
  assert.equal(routeTerminalKey(keyEvent("ctrl+v", { isComposing: true }), term, () => {}, { mac: false }), null);
});

// ---------------------------------------------------------------------------
// P2 R1:D10-07: Side Chat (Ctrl+;) and Incognito (Ctrl+Shift+I) on Windows
// ---------------------------------------------------------------------------
test("R1:D10-07: macChordView translates Ctrl+; and Ctrl+Shift+I on Windows and main.jsx wires both listeners", () => {
  const rawSide = keyEvent("ctrl+;");
  const sideView = macChordView(rawSide, { mac: false });
  assert.equal(sideView.metaKey, true);
  assert.equal(sideView.ctrlKey, false);
  assert.equal(sideView.key, ";");
  sideView.preventDefault();
  sideView.stopPropagation();
  assert.equal(rawSide.prevented, true);
  assert.equal(rawSide.stopped, true);

  const rawIncog = keyEvent("ctrl+shift+i", { key: "I" });
  const incogView = macChordView(rawIncog, { mac: false });
  assert.equal(incogView.metaKey, true);
  assert.equal(incogView.shiftKey, true);
  assert.equal(incogView.ctrlKey, false);
  assert.equal(incogView.code, "KeyI");
  incogView.stopImmediatePropagation();
  assert.equal(rawIncog.stoppedImmediate, true);

  // Windows key (metaKey) must not trigger chords on Windows.
  assert.equal(macChordView(keyEvent("meta+;"), { mac: false }).metaKey, false);
  assert.equal(macChordView(keyEvent("meta+shift+i", { key: "I" }), { mac: false }).metaKey, false);

  const mainSrc = readSrc("main.jsx");
  assert.match(mainSrc, /const toggle = \(raw\) => \{\s*const event = macChordView\(raw\);/);
  assert.match(mainSrc, /const onKey = \(raw\) => \{\s*const e = macChordView\(raw\);/);
});

// ---------------------------------------------------------------------------
// P2 R1:D10-08: Ctrl+O collision on Windows
// ---------------------------------------------------------------------------
test("R1:D10-08: Ctrl+O is free for File > Open File on Windows while Alt+O cycles transcript-view", () => {
  assert.equal(globalShortcutCommand(keyEvent("ctrl+o"), { mac: false }), null);
  assert.equal(globalShortcutCommand(keyEvent("alt+o"), { mac: false }), "transcript-view");
  // macOS unchanged.
  assert.equal(globalShortcutCommand(keyEvent("ctrl+o"), { mac: true }), "transcript-view");
  assert.equal(globalShortcutCommand(keyEvent("alt+o"), { mac: true }), null);

  const winRows = Object.fromEntries(
    shortcutsDialogSections({ mac: false, route: "code" }).flatMap((s) => s.rows).map((r) => [r.command, r.keys]),
  );
  const macRows = Object.fromEntries(
    shortcutsDialogSections({ mac: true, route: "code" }).flatMap((s) => s.rows).map((r) => [r.command, r.keys]),
  );
  assert.deepEqual(winRows["transcript-view"], ["alt+o"]);
  assert.deepEqual(macRows["transcript-view"], ["ctrl+o"]);
});

// ---------------------------------------------------------------------------
// P1 R1:D10-09: File > Open File… outside session on Windows
// ---------------------------------------------------------------------------
test("R1:D10-09: main.jsx uses host-path-model containment & basenames for openFileFromMenu / pendingFileOpen", () => {
  assert.equal(isInsideHostRoot("C:\\Users\\me\\proj\\a.ts", "C:\\Users\\me\\proj"), true);
  assert.equal(isInsideHostRoot("c:\\users\\me\\proj\\a.ts", "C:\\Users\\me\\proj"), true);
  assert.equal(isInsideHostRoot("D:\\a.ts", "D:\\"), true);
  assert.equal(isInsideHostRoot("C:\\Users\\me\\project\\a.ts", "C:\\Users\\me\\proj"), false);
  assert.equal(folderName("C:\\Users\\me\\proj"), "proj");
  assert.equal(folderName("D:\\"), "D:\\");
  assert.equal(pathBasename("C:\\Users\\me\\proj\\a.ts"), "a.ts");

  const mainSrc = readSrc("main.jsx");
  const openFnStart = mainSrc.indexOf("async function openFileFromMenu()");
  const openBlock = mainSrc.slice(openFnStart, openFnStart + 1200);
  assert.match(openBlock, /folderName\(picked\.folder\)/);
  assert.match(openBlock, /pathBasename\(picked\.path\)/);
  assert.match(openBlock, /if \(!isInsideHostRoot\(pending\.path, workdir\)\) return;/);
  assert.doesNotMatch(openBlock, /!pending\.path\.startsWith\(`\$\{workdir\}\/`\)/);
});

// ---------------------------------------------------------------------------
// P1 R1:D10-10: Non-git Changes pane diffs and per-turn Edits card reveal
// ---------------------------------------------------------------------------
test("R1:D10-10: fileChangesDiff, matchDiffPath, and pathParts handle Windows paths cleanly", () => {
  const items = [
    {
      type: "fileChange",
      status: "completed",
      turnId: "t1",
      changes: [
        { path: "C:\\Users\\me\\proj\\src\\a.ts", kind: { type: "add" }, diff: "export const a = 1;\n" },
        { path: "c:/users/ME/proj/src\\b.ts", kind: { type: "update" }, diff: "@@ -1 +1 @@\n-old\n+new\n" },
      ],
    },
  ];
  const diff = fileChangesDiff(items, { cwd: "C:\\Users\\me\\proj" });
  assert.match(diff, /diff --git a\/src\/a\.ts b\/src\/a\.ts/);
  assert.match(diff, /diff --git a\/src\/b\.ts b\/src\/b\.ts/);
  assert.doesNotMatch(diff, /C:\\Users/);
  const parsed = parseUnifiedDiff(diff);
  assert.deepEqual(parsed.files.map((f) => f.newPath), ["src/a.ts", "src/b.ts"]);

  // Drive-root workspace.
  const driveDiff = fileChangesDiff(
    [{ type: "fileChange", status: "completed", changes: [{ path: "D:\\src\\x.ts", kind: "add", diff: "x\n" }] }],
    { cwd: "D:\\" },
  );
  assert.match(driveDiff, /diff --git a\/src\/x\.ts b\/src\/x\.ts/);

  // matchDiffPath handles backslashes and case-insensitivity on Windows paths while keeping POSIX case-sensitive.
  assert.equal(matchDiffPath("C:\\Users\\me\\proj\\src\\a.ts", ["a.ts", "src/a.ts"]), "src/a.ts");
  assert.equal(matchDiffPath("c:\\Users\\ME\\Proj\\SRC\\A.ts", ["src/a.ts"]), "src/a.ts");
  assert.equal(matchDiffPath(".\\src\\a.ts", ["src/a.ts"], { windows: true }), "src/a.ts");
  assert.equal(matchDiffPath("/repo/src/A.ts", ["src/a.ts"], { windows: false }), null);

  // diff-file-header-model pathParts & renamedFromDisplay handle Windows backslashes.
  assert.deepEqual(pathParts("C:\\Users\\me\\a.ts"), { base: "a.ts", directory: "C:\\Users\\me" });
  assert.deepEqual(pathParts("C:\\a.ts"), { base: "a.ts", directory: "C:\\" });
  assert.deepEqual(pathParts("src/a.ts"), { base: "a.ts", directory: "src" });
  assert.equal(renamedFromDisplay("C:\\Users\\me\\b.ts", "c:\\users\\me\\a.ts"), "a.ts");
});

// ---------------------------------------------------------------------------
// P1 R1:D10-13: Cowork present_files fallback deliverable cards on Windows
// ---------------------------------------------------------------------------
test("R1:D10-13: itemDeliverables preserves present_files fallback Windows paths and extracts basenames", () => {
  const item = {
    type: "mcpToolCall",
    server: APP_TOOL_SERVER,
    tool: "present_files",
    status: "completed",
    result: {
      content: [
        { type: "text", text: "C:\\Users\\me\\out\\chart.png" },
        { type: "text", text: "C:/Users/me/out/report.pdf" },
        { type: "text", text: "\\\\server\\share\\brief.docx" },
        { type: "text", text: "/Users/me/out/posix.txt" },
        { type: "text", text: "Presented 4 files." },
        { type: "text", text: "C:\\Users\\me\\multi\r\nline.txt" },
      ],
    },
  };
  assert.deepEqual(itemDeliverables(item), [
    { path: "C:\\Users\\me\\out\\chart.png", title: "chart.png" },
    { path: "C:/Users/me/out/report.pdf", title: "report.pdf" },
    { path: "\\\\server\\share\\brief.docx", title: "brief.docx" },
    { path: "/Users/me/out/posix.txt", title: "posix.txt" },
  ]);
});

// ---------------------------------------------------------------------------
// P1 R1:D10-14: Codex ::code-comment links on Windows
// ---------------------------------------------------------------------------
test("R1:D10-14: rewriteAssistantDirectives emits valid file:/// URLs for Windows paths with special chars", () => {
  const md = rewriteAssistantDirectives(
    '::code-comment{title="[P1] Race" body="Fix it." file="C:\\Users\\me\\proj\\src\\a #1?(x).ts" start=10 end=12}',
    { cwd: "C:\\Users\\me\\proj" },
  );
  assert.equal(
    md,
    "- [P1](#codex-priority-1) **Race** — [src/a #1?(x).ts:10-12](<file:///C:/Users/me/proj/src/a%20%231%3F%28x%29.ts#L10-L12>)\n  Fix it.",
  );
  const href = /\(<([^>]+)>\)/.exec(md)[1];
  assert.ok(href.startsWith("file:///C:/"));
  assert.deepEqual(responseFileReference(href), {
    path: "C:/Users/me/proj/src/a #1?(x).ts",
    line: 10,
    endLine: 12,
  });

  // Relative path encodes # and ? cleanly without prepending file://.
  const relMd = rewriteAssistantDirectives(
    '::code-comment{title="Note" body="Body" file="src\\a #1?.ts" start=4}',
    { cwd: "C:\\Users\\me\\proj" },
  );
  assert.match(relMd, /\(<src\/a%20%231%3F\.ts#L4>\)/);
});

// ---------------------------------------------------------------------------
// P2 R1:D10-15: Windows terminal gaps (windowsPty, Unicode links, cmd.exe drops)
// ---------------------------------------------------------------------------
test("R1:D10-15: terminal links match Unicode Windows paths, cmd.exe drops double-quote safely, and panes pass windowsPty", () => {
  const unicodeLinks = findLinks("Error at C:\\Users\\张三\\proj\\src\\a.ts:12:4 and src\\中文\\b.ts(9,3)", { windows: true })
    .filter((l) => l.kind === "file")
    .map((l) => [l.path, l.line, l.column]);
  assert.deepEqual(unicodeLinks, [
    ["C:\\Users\\张三\\proj\\src\\a.ts", 12, 4],
    ["src\\中文\\b.ts", 9, 3],
  ]);

  assert.equal(isCmdShell("C:\\Windows\\System32\\cmd.exe"), true);
  assert.equal(isCmdShell("CMD"), true);
  assert.equal(isCmdShell("pwsh.exe"), false);
  assert.equal(isPowerShell("C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\PowerShell.exe"), true);

  assert.equal(quoteShellPath("C:\\Program Files\\foo\\a.txt", "cmd.exe", { windows: true }), '"C:\\Program Files\\foo\\a.txt"');
  assert.equal(quoteShellPath("C:\\Program Files\\R&D\\it's\\a.txt", "C:\\Windows\\System32\\cmd.exe", { windows: true }), '"C:\\Program Files\\R&D\\it\'s\\a.txt"');
  assert.equal(quoteShellPath("C:\\Users\\me\\dir\\", "cmd.exe", { windows: true }), '"C:\\Users\\me\\dir"');
  assert.equal(quoteShellPath("C:\\", "cmd.exe", { windows: true }), "C:\\");
  assert.equal(quoteShellPath("C:\\a%PATH%\\b.txt", "cmd.exe", { windows: true }), null);
  assert.equal(quoteShellPath('C:\\a"b\\c.txt', "cmd.exe", { windows: true }), null);
  assert.equal(quoteShellPath("C:\\a!b\\c.txt", "cmd.exe", { windows: true }), null);
  assert.equal(quoteShellPath("C:\\a|b\\c.txt", "cmd.exe", { windows: true }), null);
  assert.equal(terminalDropText(["C:\\Program Files\\a.txt", "C:\\b.txt"], "cmd.exe", { windows: true }), '"C:\\Program Files\\a.txt" "C:\\b.txt" ');
  // PowerShell keeps single-quote escaping.
  assert.equal(quoteShellPath("C:\\Users\\me\\it's.txt", "pwsh.exe", { windows: true }), "'C:\\Users\\me\\it''s.txt'");

  // Both terminal panes configure windowsPty on Windows.
  assert.match(readSrc("source-terminal-pane.jsx"), /windowsPty:\s*\{\s*backend:\s*"conpty"/);
  assert.match(readSrc("source-antigravity-cloud.jsx"), /windowsPty:\s*\{\s*backend:\s*'conpty'/);
});

// ---------------------------------------------------------------------------
// P2 R1:D10-16: File Editor Ctrl+G vs Find Next + F3 fallback on Windows
// ---------------------------------------------------------------------------
test("R1:D10-16: fileFindShortcut supports F3/Shift+F3 off macOS and Ctrl-g yields when find is open on Windows", () => {
  assert.equal(fileFindShortcut({ code: "F3", key: "F3" }, { mac: false }), "next");
  assert.equal(fileFindShortcut({ code: "F3", key: "F3", shiftKey: true }, { mac: false }), "prev");
  assert.equal(fileFindShortcut({ code: "F3", key: "F3", ctrlKey: true }, { mac: false }), null);
  assert.equal(fileFindShortcut({ code: "F3", key: "F3" }, { mac: true }), null);

  assert.equal(fileEditorGoToLineAllowed({ mac: false, findOpen: true }), false);
  assert.equal(fileEditorGoToLineAllowed({ mac: false, findOpen: false }), true);
  assert.equal(fileEditorGoToLineAllowed({ mac: true, findOpen: true }), true);
  assert.match(readSrc("source-file-editor.jsx"), /fileEditorGoToLineAllowed\(/);
});

// ---------------------------------------------------------------------------
// P2 R1:D10-18: Markdown images, percent-encoded file:/// links, backtick file chips
// ---------------------------------------------------------------------------
test("R1:D10-18: Windows paths work in responseImageTarget, responseFileReference, and parseFileRef", () => {
  assert.deepEqual(responseImageTarget("C:/Users/me/proj/chart.png", "C:\\Users\\me\\proj"), { kind: "file", path: "C:/Users/me/proj/chart.png" });
  assert.deepEqual(responseImageTarget("C:\\Users\\me\\proj\\chart.png", "C:\\Users\\me\\proj"), { kind: "file", path: "C:\\Users\\me\\proj\\chart.png" });
  assert.deepEqual(responseImageTarget("file:///C:%5CUsers%5Cme%5Cchart.png", "C:\\Users\\me"), { kind: "file", path: "C:\\Users\\me\\chart.png" });
  assert.deepEqual(responseImageTarget("C:relative.png", "C:\\Users\\me"), { kind: "unsupported" });
  assert.deepEqual(responseImageTarget("javascript:alert(1)", "C:\\Users\\me"), { kind: "unsupported" });

  assert.deepEqual(responseFileReference("file:///C%3A/Users/a.ts#L10-L12"), { path: "C:/Users/a.ts", line: 10, endLine: 12 });
  assert.deepEqual(responseFileReference("file:///C:%5CUsers%5Ca.ts:5"), { path: "C:/Users/a.ts", line: 5 });
  assert.deepEqual(responseFileReference("file:///C%3A%5CUsers%5Ca%20b.ts"), { path: "C:/Users/a b.ts" });
  assert.equal(responseFileReference("file:///%2fserver/share.ts"), null);
  assert.equal(responseLinkTarget("file:///C%3A/Users/me/a.ts", "C:\\Users\\me").openable, true);

  assert.deepEqual(parseFileRef("C:\\Users\\me\\a.ts:10"), { path: "C:\\Users\\me\\a.ts", line: 10 });
  assert.deepEqual(parseFileRef("C:/Users/me/a.ts:10-20"), { path: "C:/Users/me/a.ts", line: 10, endLine: 20 });
  assert.deepEqual(parseFileRef("src\\app.ts:42:3"), { path: "src\\app.ts", line: 42 });
  assert.deepEqual(parseFileRef("src\\app.ts"), { path: "src\\app.ts" });
  assert.deepEqual(parseFileRef("C:\\Users\\张三\\app.ts"), { path: "C:\\Users\\张三\\app.ts" });
  assert.equal(parseFileRef("https://example.com/a.js"), null);
  assert.equal(parseFileRef("a://example.com/a.js"), null);
  assert.equal(parseFileRef("app.ts"), null);
});

// ---------------------------------------------------------------------------
// P2 R1:D10-19: Case-insensitive Windows path comparisons
// ---------------------------------------------------------------------------
test("R1:D10-19: folder watch refresh, Cowork Outputs, Cowork CLAUDE.md, and /add-dir compare Windows paths case-insensitively", () => {
  // tabsForFolderChange
  assert.deepEqual(
    tabsForFolderChange([{ path: "Src/App.ts" }, { path: "other.ts" }], "src", ["app.ts"], { cwd: "C:\\Users\\me\\proj" }),
    ["Src/App.ts"],
  );
  assert.deepEqual(
    tabsForFolderChange([{ path: "Src/App.ts" }], "src", ["app.ts"], { cwd: "/Users/me/proj" }),
    [],
    "POSIX stays case-sensitive",
  );

  // coworkOutputEvents / isOutputEvent / coworkOutputsByFolder
  const items = [
    { id: "1", type: "fileChange", status: "completed", changes: [{ path: "C:\\Users\\me\\Proj\\out\\a.md", kind: "add" }] },
    { id: "2", type: "fileChange", status: "completed", changes: [{ path: "c:/users/ME/proj/out/a.md", kind: "update" }] },
    { id: "3", type: "fileChange", status: "completed", changes: [{ path: "C:\\Users\\me\\Proj\\out\\gone.md", kind: "add" }] },
    { id: "4", type: "fileChange", status: "completed", changes: [{ path: "c:\\users\\me\\proj\\OUT\\GONE.md", kind: "delete" }] },
  ];
  const events = coworkOutputEvents(items, { cwd: "C:\\Users\\me\\Proj" });
  assert.equal(events.length, 1, "case-variant update deduplicates and case-variant delete removes");
  assert.equal(events[0].operation, "edit");
  assert.equal(isOutputEvent(events[0], ["C:\\Users\\me\\Proj"]), true);
  assert.equal(isOutputEvent({ filePath: "d:/report.pdf", operation: "create", openWith: { via: "path" } }, ["D:\\"]), true);
  const grouped = coworkOutputsByFolder(events, ["C:\\Users\\me\\Proj"]);
  assert.equal(grouped.groups[0].activities.length, 1);
  assert.equal(grouped.ungrouped.length, 0);
  const data = coworkOutputsData({ items, cwd: "C:\\Users\\me\\Proj", sessionId: "s1" });
  assert.equal(data.outputResourcesActivity.length, 1);

  // coworkContextActivityClick CLAUDE.md matching
  let openedInstructions = 0;
  const handled = coworkContextMod.coworkContextActivityClick(
    { rowKind: "file", fileName: "claude.md", filePath: "c:\\users\\ME\\Proj\\claude.md", openWith: { via: "path" } },
    { folders: ["C:\\Users\\me\\Proj"], onOpenFolderInstructions: () => { openedInstructions += 1; } },
  );
  assert.equal(handled, true);
  assert.equal(openedInstructions, 1);

  // /add-dir uses isInsideHostRoot in main.jsx
  const mainSrc = readSrc("main.jsx");
  assert.match(mainSrc, /const reached=\[workdir,\.\.\.additionalFolders\]\.filter\(Boolean\)\.some\(root=>isInsideHostRoot\(dir,root\)\);/);
});

// ---------------------------------------------------------------------------
// P2 R2:36: Files pane breadcrumb on Windows drive roots & trailing backslashes
// ---------------------------------------------------------------------------
test("R2:36: createBreadcrumbLister and source-session handle D:\\ and trailing-backslash Windows workspaces", async () => {
  const driveCalls = [];
  const driveLister = createBreadcrumbLister({
    root: "D:\\",
    list: async (rel) => {
      driveCalls.push(["list", rel]);
      return [{ path: rel ? `${rel}/a.js` : "a.js", name: "a.js", directory: false }];
    },
    onOpenFile: (rel, opts) => driveCalls.push(["open", rel, opts]),
  });
  const segs = breadcrumbSegments({ displayPath: "src/index.js", fullPath: "D:\\src\\index.js", root: "D:\\", posix: false });
  assert.equal(segs.dirs[0].listsDir, "D:\\src");
  const listed = await driveLister.list(segs.dirs[0].listsDir);
  assert.deepEqual(listed, [{ path: "D:\\src\\a.js", name: "a.js", directory: false }]);
  driveLister.onOpenFile(listed[0].path, { keep: true });
  // Even a legacy mixed-separator D:\/src resolves to "src", never "/src".
  await driveLister.list("D:\\/src");
  assert.deepEqual(driveCalls, [
    ["list", "src"],
    ["open", "src/a.js", { keep: true }],
    ["list", "src"],
  ]);

  // Trailing-backslash workspace.
  const trailingCalls = [];
  const trailingLister = createBreadcrumbLister({
    root: "C:\\Users\\Alice\\proj\\",
    list: async (rel) => {
      trailingCalls.push(["list", rel]);
      return [{ path: `${rel}/a.js`, name: "a.js", directory: false }];
    },
    onOpenFile: (rel) => trailingCalls.push(["open", rel]),
  });
  const listed2 = await trailingLister.list("C:\\Users\\Alice\\proj\\/src");
  assert.deepEqual(listed2, [{ path: "C:\\Users\\Alice\\proj\\src\\a.js", name: "a.js", directory: false }]);
  trailingLister.onOpenFile("C:\\Users\\Alice\\proj\\src\\a.js");
  assert.deepEqual(trailingCalls, [["list", "src"], ["open", "src/a.js"]]);

  // source-session.jsx uses joinPath instead of manual `${cwd.replace(/\/+$/, "")}/${relative}`.
  const sessionSrc = readSrc("source-session.jsx");
  assert.match(sessionSrc, /joinPath\(cwd, relative, \{ windows: isWindowsPath\(cwd, \{ windows: false \}\) \}\)/);
});

// ---------------------------------------------------------------------------
// P2 R3:12: PowerShell code blocks runnable on Windows
// ---------------------------------------------------------------------------
test("R3:12: terminalUsesPowerShell enables PowerShell code blocks on Windows and respects shell/backend overrides", () => {
  assert.equal(isPowerShellExecutable("C:\\Program Files\\PowerShell\\7\\pwsh.exe"), true);
  assert.equal(isPowerShellExecutable("C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\PowerShell.exe"), true);
  assert.equal(isPowerShellExecutable("C:\\Windows\\System32\\cmd.exe"), false);
  assert.equal(isPowerShellExecutable("/bin/zsh"), false);

  assert.equal(terminalUsesPowerShell({ windows: true }), true);
  assert.equal(terminalUsesPowerShell({ windows: false }), false);
  assert.equal(terminalUsesPowerShell({ shell: "C:\\Windows\\System32\\cmd.exe", windows: true }), false);
  assert.equal(terminalUsesPowerShell({ shell: "C:\\Program Files\\PowerShell\\7\\pwsh.exe", windows: true }), true);
  assert.equal(terminalUsesPowerShell({ backend: { powerShell: false }, windows: true }), false);
  assert.equal(terminalUsesPowerShell({ backend: { shell: "powershell.exe" }, windows: false }), true);

  for (const lang of ["powershell", "ps1", "pwsh"]) {
    assert.equal(codeBlockRun("Get-ChildItem", lang, { powerShell: true }).runnable, true, lang);
    assert.equal(codeBlockRun("Get-ChildItem", lang, { powerShell: false }).runnable, false, lang);
  }

  const mainSrc = readSrc("main.jsx");
  assert.match(mainSrc, /const codeBlockPowerShell = terminalUsesPowerShell\(/);
  assert.match(mainSrc, /powerShell: codeBlockPowerShell/);
  assert.doesNotMatch(mainSrc, /sessionKey: current \?\? `home:\$\{workdir\}`, powerShell: false/);
});

// ---------------------------------------------------------------------------
// FIXREV-06 & FIXREV-39: Windows Split View chords in shortcuts dialog
// ---------------------------------------------------------------------------
test("FIXREV-06 & FIXREV-39: shortcutsDialogSections renders Ctrl+Alt+\\ and Ctrl+Alt+- off macOS (never Ctrl+Ctrl+)", () => {
  const winRows = Object.fromEntries(
    shortcutsDialogSections({ mac: false, route: "code" }).flatMap((s) => s.rows).map((r) => [r.command, r.keys]),
  );
  const macRows = Object.fromEntries(
    shortcutsDialogSections({ mac: true, route: "code" }).flatMap((s) => s.rows).map((r) => [r.command, r.keys]),
  );
  assert.deepEqual(winRows["split-new-right"], ["ctrl+alt+\\"]);
  assert.deepEqual(winRows["split-new-below"], ["ctrl+alt+-"]);
  assert.deepEqual(winRows["split-close"], ["ctrl+alt+w"]);
  assert.deepEqual(macRows["split-new-right"], ["ctrl+cmd+\\"]);
  assert.deepEqual(macRows["split-new-below"], ["ctrl+cmd+-"]);
  assert.deepEqual(macRows["split-close"], ["ctrl+cmd+w"]);

  const caps = (spec, mac) => shortcutSequence(spec).flatMap((chord) => shortcutCaps(chord, mac)).map((c) => c.label).join("+");
  assert.equal(caps(winRows["split-new-right"][0], false), "Ctrl+Alt+\\");
  assert.equal(caps(winRows["split-new-below"][0], false), "Ctrl+Alt+-");
  assert.equal(caps(winRows["split-close"][0], false), "Ctrl+Alt+W");
});

// ---------------------------------------------------------------------------
// FIXREV-36: Windows cwd equality in sessionMentionMatches
// ---------------------------------------------------------------------------
test("FIXREV-36: sessionMentionMatches compares Windows cwd variants via sameHostPath and keeps POSIX case-sensitive", () => {
  const sessions = [
    { id: "s1", title: "Alpha", cwd: "c:/Users/Me/Proj", updatedAt: 300 },
    { id: "s2", title: "Beta", cwd: "C:\\Users\\Me\\Proj\\", updatedAt: 200 },
    { id: "s3", title: "Gamma", cwd: "\\\\?\\C:\\users\\me\\proj", updatedAt: 100 },
    { id: "s4", title: "Other", cwd: "C:\\Users\\Me\\Other", updatedAt: 400 },
  ];
  const matched = sessionMentionMatches(sessions, { folder: "C:\\Users\\Me\\Proj", native: true });
  assert.deepEqual(matched.map((m) => m.session.id), ["s1", "s2", "s3"]);

  const posix = [
    { id: "p1", title: "Exact", cwd: "/Users/Me/Proj", updatedAt: 200 },
    { id: "p2", title: "WrongCase", cwd: "/Users/me/proj", updatedAt: 300 },
  ];
  assert.deepEqual(sessionMentionMatches(posix, { folder: "/Users/Me/Proj" }).map((m) => m.session.id), ["p1"]);
});

// ---------------------------------------------------------------------------
// FIXREV-37: Windows cwd equality in environmentActivity & startSetupRows
// ---------------------------------------------------------------------------
test("FIXREV-37: environmentActivity and startSetupRows match Windows cwd variants across case/slash/trailing-sep/extended prefix", () => {
  const folder = "C:\\Users\\Me\\Proj";
  const sessions = [
    { id: "run-1", title: "Active", cwd: "c:/Users/Me/Proj", originCwd: "c:\\users\\me\\proj\\", actualCwd: "\\\\?\\C:\\Users\\Me\\Proj", running: true, failed: false, scheduled: false, at: 999999, failedAt: 999999 },
    { id: "fail-1", title: "Broken", cwd: "C:\\Users\\Me\\Proj\\", originCwd: "c:/users/ME/proj", actualCwd: "C:\\Users\\Me\\Proj", running: false, failed: true, scheduled: false, at: 500000, failedAt: 500000 },
  ];
  const activity = environmentActivity([{ path: folder }], sessions);
  assert.equal(activity.get(folder), 999999);

  const setup = startSetupRows({ folder, sessions, workspace: { isRepo: true, branch: "main" } });
  assert.deepEqual(setup.map((r) => r.card.id), ["worktree-apart", "resume-session"]);
  assert.equal(setup[1].card.sessionId, "fail-1");

  // POSIX stays case-sensitive.
  const posixAct = environmentActivity([{ path: "/Users/Me/Proj" }], [{ id: "p1", originCwd: "/Users/me/proj", at: 999999 }]);
  assert.equal(posixAct.get("/Users/Me/Proj"), 1);
});

// ---------------------------------------------------------------------------
// FIXREV-40: codeCommentFinding preserves Windows drive-root cwd (D:\)
// ---------------------------------------------------------------------------
test("FIXREV-40: codeCommentFinding keeps Windows drive-root cwd (D:\\ and D:/) intact for relative display paths", () => {
  const d1 = parseAssistantDirective('::code-comment{title="Bug" body="Fix" file="D:\\src\\app.ts" start=5}', { backslash: true });
  assert.equal(codeCommentFinding(d1, "D:\\").display, "src/app.ts");
  assert.equal(codeCommentFinding(d1, "d:/").display, "src/app.ts");

  const d2 = parseAssistantDirective('::code-comment{title="Bug" body="Fix" file="d:/src/app.ts" start=5}', { backslash: true });
  assert.equal(codeCommentFinding(d2, "D:\\").display, "src/app.ts");

  const d3 = parseAssistantDirective('::code-comment{title="Bug" body="Fix" file="\\\\?\\D:\\src\\app.ts" start=5}', { backslash: true });
  assert.equal(codeCommentFinding(d3, "D:\\").display, "src/app.ts");

  const md = rewriteAssistantDirectives(
    '::code-comment{title="[P2] Check" body="Body" file="D:\\src\\app.ts" start=3}',
    { cwd: "D:\\" },
  );
  assert.match(md, /\[src\/app\.ts:3\]\(<file:\/\/\/D:\/src\/app\.ts#L3>\)/);
});
