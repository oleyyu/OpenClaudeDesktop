// code-bugcheck transcript-1: inside a hunk, a removed "-- x" line ("--- x") and an added "++ x" line ("+++ x") are
// hunk content, not file headers. structuredPatch used to drop them, so a SQL/Lua comment edit showed as add-only.
import test from "node:test";
import assert from "node:assert/strict";
import { sdkTools, structuredPatch } from "../src/transcript-sdk-tools.mjs";

const edit = (diff, path = "/repo/db/migrate.sql") => sdkTools({ id: "fc1", type: "fileChange", status: "completed", turnId: "t1",
  changes: [{ path, kind: { type: "update" }, diff }] })[0];

test("a removed SQL comment line stays in old_string and the structured patch", () => {
  const tool = edit("@@ -1,3 +1,3 @@\n SELECT 1;\n--- old note\n+-- new note\n SELECT 2;\n");
  assert.equal(tool.name, "Edit");
  assert.equal(tool.input.old_string, "SELECT 1;\n-- old note\nSELECT 2;");
  assert.equal(tool.input.new_string, "SELECT 1;\n-- new note\nSELECT 2;");
  assert.deepEqual(tool.toolUseResult.structuredPatch[0].lines, [" SELECT 1;", "--- old note", "+-- new note", " SELECT 2;"]);
});

test("a delete-only Lua comment edit is not shown as no change", () => {
  const tool = edit("@@ -1,3 +1,2 @@\n local a = 1\n--- TODO remove\n return a\n", "/repo/a.lua");
  assert.equal(tool.input.old_string, "local a = 1\n-- TODO remove\nreturn a");
  assert.equal(tool.input.new_string, "local a = 1\nreturn a");
});

test("an added \"++ y\" line is kept", () => {
  const { hunks, oldText, newText } = structuredPatch("@@ -1,2 +1,3 @@\n x\n+++ y\n y\n");
  assert.deepEqual(hunks[0].lines, [" x", "+++ y", " y"]);
  assert.equal(oldText, "x\ny");
  assert.equal(newText, "x\n++ y\ny");
});

test("real file headers before and between hunks are still skipped", () => {
  const diff = "--- a/q.sql\n+++ b/q.sql\n@@ -1,2 +1,2 @@\n--- a\n+-- b\n x\n\\ No newline at end of file\n--- a/q.sql\n+++ b/q.sql\n@@ -9 +9 @@\n-c\n+d\n";
  const { hunks } = structuredPatch(diff);
  assert.equal(hunks.length, 2);
  assert.deepEqual(hunks[0].lines, ["--- a", "+-- b", " x", "\\ No newline at end of file"]);
  assert.deepEqual(hunks[1].lines, ["-c", "+d"]);
});
