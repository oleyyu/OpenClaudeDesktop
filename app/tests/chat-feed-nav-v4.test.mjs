// U-ALL-FIX-1126 feed keys: a Chat conversation's feed keys follow ca2ef848d sL's `navigation: tL` (read by c4a9ee384's
// row-nav onKeyDown), not 2.2553.1 N9 (transcript-feed-nav.mjs feedKeyAction, which Code keeps).
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { createServer } from "vite";
import react from "@vitejs/plugin-react";

const OFFICIAL = new URL("../../reference/snapshots/claude-4.16336.0-20261104/ion-dist/assets/v1/", import.meta.url);
const key = (name, extra = {}) => ({ key: name, ...extra });

let server, nav;
before(async () => {
  server = await createServer({ configFile: false, root: path.resolve(import.meta.dirname, ".."), plugins: [react()],
    server: { middlewareMode: true, hmr: false, watch: null }, appType: "custom", logLevel: "error" });
  nav = await server.ssrLoadModule("/src/use-transcript-feed-nav.js");
});
after(async () => { await server?.close(); });

test("official tL is what the Chat key map mirrors", () => {
  const chat = readFileSync(new URL("ca2ef848d-DA54buzo.js", OFFICIAL), "utf8");
  assert.ok(chat.includes('function eL(e){return!e.shiftKey&&!e.ctrlKey&&!e.altKey&&!e.metaKey}'));
  assert.ok(chat.includes('pastEnd:(e,{stop:t,count:n,onArticle:r})=>e.key==="ArrowDown"&&!e.repeat&&eL(e)&&r&&t===n-1'));
  assert.ok(chat.includes('toEnd:e=>e.key==="End"&&eL(e)'));
  assert.ok(chat.includes('e.key==="ArrowDown"?r?Math.min(t+1,i):null:e.key==="ArrowUp"?r?Math.max(t-1,0):null:e.key==="Home"?0:null'));
  assert.ok(chat.includes("navigation:tL"));
  assert.doesNotMatch(chat.slice(chat.indexOf("var tL="), chat.indexOf("var tL=") + 600), /PageUp|PageDown/);
});

test("Chat keys: no modifiers, End anywhere, arrows on an article, Home anywhere, past-end on the last", () => {
  const { chatFeedKeyAction: k } = nav;
  const base = { count: 4, current: 1, inArticle: true };
  assert.deepEqual(k(key("ArrowDown"), base), { type: "move", index: 2, last: false });
  assert.deepEqual(k(key("ArrowDown"), { ...base, current: 2 }), { type: "move", index: 3, last: true });
  assert.deepEqual(k(key("ArrowDown"), { ...base, current: 3 }), { type: "pastEnd" });
  assert.deepEqual(k(key("ArrowDown", { repeat: true }), { ...base, current: 3 }), { type: "hold" }, "a repeat is not pastEnd; onKey keeps the last");
  assert.deepEqual(k(key("ArrowUp"), base), { type: "move", index: 0, last: false });
  assert.deepEqual(k(key("ArrowUp"), { ...base, current: 0 }), { type: "hold" });
  assert.equal(k(key("ArrowDown"), { ...base, inArticle: false }), null, "arrows only on an article");
  assert.equal(k(key("ArrowUp"), { ...base, inArticle: false }), null);
  assert.deepEqual(k(key("Home"), { ...base, inArticle: false }), { type: "move", index: 0, last: false });
  assert.deepEqual(k(key("End"), { ...base, inArticle: false }), { type: "move", index: 3, last: true });
  assert.deepEqual(k(key("End", { repeat: true }), base), { type: "hold" }, "toEnd swallows a repeat");
  for (const mod of ["ctrlKey", "metaKey", "altKey", "shiftKey"]) {
    assert.equal(k(key("End", { [mod]: true }), base), null, `${mod}+End is not ours (eL)`);
    assert.equal(k(key("Home", { [mod]: true }), base), null);
  }
  assert.equal(k(key("PageDown"), base), null);
  assert.equal(k(key("PageUp"), base), null);
  assert.equal(k(key("ArrowDown"), { ...base, editable: true }), null);
  assert.equal(k(key("End", { defaultPrevented: true }), base), null);
  assert.equal(k(key("End"), { ...base, count: 0 }), null);
  assert.deepEqual(k(key("Escape"), base), { type: "escape" });
});

test("past-end focuses an approval card's first control outside the articles (shared-5 gx)", () => {
  const focused = [];
  const control = (name, { tabIndex = 0, focusable = true } = {}) => ({ name, tabIndex,
    matches: (s) => s === ":focus" ? focused.at(-1) === name : s === ":disabled" ? false : focusable,
    focus: () => { focused.push(name); }, scrollIntoView: () => {} });
  const card = (inArticle, controls) => ({ closest: () => (inArticle ? {} : null), matches: () => false,
    querySelectorAll: () => controls });
  const root = (cards) => ({ querySelectorAll: (s) => { assert.equal(s, "[data-approval-card-root]"); return cards; } });
  assert.equal(nav.focusApprovalCardPastEnd(root([])), false);
  assert.equal(nav.focusApprovalCardPastEnd(root([card(true, [control("in-article")])])), false);
  assert.equal(nav.focusApprovalCardPastEnd(root([card(false, [control("allow")])])), true);
  assert.equal(focused.at(-1), "allow");
});

test("source-transcript passes the Chat navigation only for a Chat conversation", () => {
  const transcript = readFileSync(new URL("../src/source-transcript.jsx", import.meta.url), "utf8");
  assert.match(transcript, /navigation: messageActions\?\.surface === "chat" \? "chat" : "n9"/);
  const hook = readFileSync(new URL("../src/use-transcript-feed-nav.js", import.meta.url), "utf8");
  assert.match(hook, /if \(latest\.current\.navigation === "chat"\) \{/);
});
