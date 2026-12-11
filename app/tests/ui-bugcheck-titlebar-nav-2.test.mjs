// ui-bugcheck titlebar-nav-2: on a Mac ⌃N / ⌃K (Cocoa next-line / kill-to-end in every text field) were taken as
// ⌘N / ⌘K, leaving the session or opening the palette while the user typed. Ctrl stands in for ⌘ off a Mac only.
import test from "node:test";
import assert from "node:assert/strict";
import { globalShortcutCommand } from "../src/shortcuts-dialog-model.mjs";

const ev = (key, code, mods = {}) => ({ key, code, metaKey: false, ctrlKey: false, altKey: false, shiftKey: false, isComposing: false, repeat: false, ...mods });

test("Mac: Control chords are left to text editing; Command chords still work", () => {
  assert.equal(globalShortcutCommand(ev("n", "KeyN", { ctrlKey: true }), true), null);
  assert.equal(globalShortcutCommand(ev("k", "KeyK", { ctrlKey: true }), true), null);
  assert.equal(globalShortcutCommand(ev(",", "Comma", { ctrlKey: true }), true), null);
  assert.equal(globalShortcutCommand(ev("\\", "Backslash", { ctrlKey: true }), true), null);
  assert.equal(globalShortcutCommand(ev("n", "KeyN", { metaKey: true }), true), "new-session");
  assert.equal(globalShortcutCommand(ev("k", "KeyK", { metaKey: true }), true), "search");
  assert.equal(globalShortcutCommand(ev(",", "Comma", { metaKey: true }), true), "settings");
  assert.equal(globalShortcutCommand(ev("\\", "Backslash", { metaKey: true }), true), "close-pane");
  assert.equal(globalShortcutCommand(ev("b", "KeyB", { ctrlKey: true }), true), "background-tasks", "⌃B is official (the caller yields it to text fields)");
});

test("off a Mac Ctrl keeps standing in for ⌘", () => {
  assert.equal(globalShortcutCommand(ev("n", "KeyN", { ctrlKey: true }), false), "new-session");
  assert.equal(globalShortcutCommand(ev("k", "KeyK", { ctrlKey: true }), false), "search");
});

test("the renderer's default platform here is a Mac", () => {
  if (!/Mac/.test(globalThis.navigator?.platform ?? "")) return;
  assert.equal(globalShortcutCommand(ev("n", "KeyN", { ctrlKey: true })), null);
});
