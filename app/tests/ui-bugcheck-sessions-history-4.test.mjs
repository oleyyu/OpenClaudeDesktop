// ui-bugcheck sessions-history-4: /resume's Show more on a core with full-text search (Codex) listed the sessions the
// first page had added as conversation matches (main's thread/search supplement) a second time; the dialog
// concatenated the pages. Each session is now one row.
import "./support/official-dom-at-load.mjs";
import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createServer } from "vite";
import react from "@vitejs/plugin-react";

const app = path.resolve(import.meta.dirname, "..");
let server, dialog;
before(async () => {
  server = await createServer({ configFile: false, root: app, plugins: [react()], server: { middlewareMode: true, hmr: false, ws: false, watch: null }, appType: "custom", logLevel: "error" });
  dialog = await server.ssrLoadModule("/src/source-resume-dialog.jsx");
});
after(() => server?.close());

test("Show more keeps one row per session", () => {
  // Page 1: 50 title matches (th-0…49) and 25 conversation matches the title paging lists later (th-50…74).
  const first = [...Array.from({ length: 50 }, (_, i) => ({ id: `th-${i}` })), ...Array.from({ length: 25 }, (_, i) => ({ id: `th-${50 + i}`, snippet: "…" }))];
  const second = Array.from({ length: 50 }, (_, i) => ({ id: `th-${50 + i}` }));
  const rows = dialog.withMoreResumeRows(first, second);
  assert.equal(rows.length, 100);
  assert.equal(new Set(rows.map((row) => row.id)).size, 100);
  assert.equal(rows[50].snippet, "…", "the first page's row (with its snippet) stays");
  assert.deepEqual(dialog.withMoreResumeRows(null, [{ id: "a" }]), [{ id: "a" }]);
});

test("the dialog merges Show more through it", () => {
  const source = fs.readFileSync(path.join(app, "src/source-resume-dialog.jsx"), "utf8");
  assert.match(source, /setRows\(\(current\) => \(more \? withMoreResumeRows\(current, data\) : data\)\);/);
});
