// Chrome bridge acceptance, phase by phase:
//   npm run check:chrome-bridge            every phase
//   npm run check:chrome-bridge -- p6      one phase (p0 … p6)
//   npm run check:chrome-bridge -- session a real Codex session chains the tools (spends a model turn; not in the default run)
// Runs in Electron's main process (no window, Dock icon hidden) with the same bridge-client.cjs the app uses. It starts
// a headless Chrome for Testing (Playwright's, or CHROME_PATH) on a throwaway profile with claude-ext/ loaded, registers
// the native host in that profile only (<profile>/NativeMessagingHosts, launcher run by this Electron as node), and
// points the host at a socket folder of its own — the user's Chrome and its settings are never touched.
//
// P0 the channel: the host's socket appears · get_status reports the extension's hello with the fixed ID · ping returns
//    pong · an unknown tool is {error: unknown_tool} · the host log shows both directions.
// P1 navigate / read_page / find: live https://example.com loads with its title · a local copy of the classic
//    example.com page (served here: the live one no longer has its heading or "More information..." link) reads as a
//    tree with the heading and a ref on the link only · find "More information" returns that link's ref · ref rules on
//    a local form page: exactly the interactive elements get refs · a ref from an earlier read_page is stale_ref · a
//    ref from another tab is ref_wrong_tab · a removed element's ref is stale_ref · a reload makes refs stale_ref.
// P2 form_input / computer by ref on a local sign-in form: username and password filled (not submitted), the page
//    saw each value with one input and one change event · checkbox, select · type and key (Backspace, Tab) · clicks by
//    ref and by coordinate, double, right, hover, scroll · a removed element's ref and a navigating click.
// P3 javascript_tool on a page with a strict CSP: reads (title, the page's globals, DOM queries, statements) work;
//    DOM writes, network (also spelled indirectly), cookies, storage, timers, await are refused and the page and the
//    server show nothing happened; a runaway script is stopped · browser_batch navigate → read_page → computer → read
//    is one app→host call, and a batch stops at its first failing step.
// P4 tabs_create / tabs_context: two bridge tabs open in the background (the user's tab stays active), the new one
//    becomes current · refs don't cross tabs either way · switching back by tabId keeps the original tab's refs
//    and leaves the other tab's untouched · about:blank without a url, active: true brings a tab to the front.
// P5 the chrome_ tools as a core sees them: the real agent-tools host and stdio MCP server list them only after
//    load_tools (deferred), then navigate → read_page → find → javascript_tool → form_input → computer → batch run
//    against this Chrome; the site is asked once, a declined site is refused and never asked again; the transcript
//    rows those calls get are printed.
// P6 console, network and write scripts on a local page that logs, throws and fetches while it loads: the first
//    read_console_messages replays the early log and the uncaught exception; onlyErrors / pattern / clear; network
//    requests show up only from then on, so after a reload (navigate to the same URL) the document, its script, its
//    fetch and a 404 are listed with status, type and size, the 404 also as a console entry; headers redact cookies;
//    one request's response body; another origin starts over. javascript_tool write: true is refused without
//    writeHosts, then changes the DOM, awaits a fetch the server counts, redeclares let across calls, and its
//    console.log is captured; read-only still refuses writes; a write step is refused in a batch; a never-settling
//    await times out. On a tab no monitor holds: an object literal, Promise.resolve(42) and an un-awaited fetch chain
//    give their values; a script queued behind one that sends the tab to another site doesn't run there. Then through
//    the real agent-tools host: Plan refuses a write script, the chrome-script card is asked with the site and the
//    code (declined: nothing changes; allowed once: it runs; for the session: not asked again), Bypass runs without
//    asking, and a Bypass the session's access doesn't have asks.
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import readline from "node:readline";
import { app } from "electron";
import { appToolLabel } from "../src/agent-tool-titles.mjs";

const require = createRequire(import.meta.url);
const root = path.resolve(import.meta.dirname, "..");
const { installNativeHost } = require("../electron/browser/install.cjs");
const { ChromeBridgeClient, listSockets } = require("../electron/browser/bridge-client.cjs");
const { EXTENSION_ID, HOST_NAME } = require("../electron/browser/protocol.cjs");
const { createAgentToolsHost } = require("../electron/agent-tools-host.cjs");
const { createChromeBridgeService } = require("../electron/browser/chrome-bridge-service.cjs");
const extensionDir = path.resolve(root, "..", "claude-ext");

app.dock?.hide();
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const say = (line) => console.log(line);

function findChrome() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
  const cache = path.join(os.homedir(), "Library", "Caches", "ms-playwright");
  const builds = fs.existsSync(cache) ? fs.readdirSync(cache).filter((name) => /^chromium-\d+$/.test(name)).sort((a, b) => Number(b.split("-")[1]) - Number(a.split("-")[1])) : [];
  for (const build of builds) {
    const binary = path.join(cache, build, "chrome-mac-arm64", "Google Chrome for Testing.app", "Contents", "MacOS", "Google Chrome for Testing");
    if (fs.existsSync(binary)) return binary;
  }
  throw new Error("No Chrome for Testing found: run `npx playwright install chromium` or set CHROME_PATH (branded Google Chrome ignores --load-extension).");
}

async function until(what, test, timeoutMs = 20_000) {
  const end = Date.now() + timeoutMs;
  for (;;) {
    const value = await test();
    if (value) return value;
    if (Date.now() > end) throw new Error(`timed out waiting for ${what}`);
    await wait(200);
  }
}

/** Resolves to the tool's error code (the call must fail). */
async function failsWith(promise) {
  try { await promise; } catch (error) { return error.code; }
  throw new Error("the call succeeded but should have failed");
}

// ── fixtures ────────────────────────────────────────────────────────────────────────────────────────────────────────
// The classic example.com page, as it was before the 2025 redesign.
const EXAMPLE = `<!doctype html><html><head><title>Example Domain</title><meta charset="utf-8"></head><body><div>
<h1>Example Domain</h1>
<p>This domain is for use in illustrative examples in documents. You may use this domain in literature without prior coordination or asking for permission.</p>
<p><a href="https://www.iana.org/domains/example">More information...</a></p>
</div></body></html>`;
const FORM = (removeAfterMs) => `<!doctype html><html><head><title>Ref rules</title><meta charset="utf-8"></head><body>
<h2>Sign in</h2>
<form>
  <label for="user">Username</label> <input id="user" name="user">
  <input type="password" placeholder="Password">
  <input type="hidden" name="csrf" value="x">
  <select aria-label="Region"><option>EU</option><option selected>US</option></select>
  <textarea placeholder="Notes"></textarea>
  <button type="button" id="gone">Remove me</button>
</form>
<a href="/next">Next page</a> <a name="anchor">not a link</a>
<span role="button" tabindex="0">Fake button</span>
<div contenteditable="true">Editable</div>
<div onclick="void 0">Clickable div</div>
<div>Plain text only</div>
<div style="display:none"><button>Hidden button</button></div>
${removeAfterMs ? `<script>setTimeout(() => document.getElementById("gone").remove(), ${removeAfterMs});</script>` : ""}
</body></html>`;

// A sign-in form that reports what reached it: each field's value and its input / change events, clicks, hover,
// and whether the form was submitted (it must not be). One "log …" line per thing, read back with find.
const LOGIN = `<!doctype html><html><head><title>Sign in</title><meta charset="utf-8"></head><body>
<form id="signin" action="/submitted">
  <label for="user">Username</label> <input id="user" name="user" autocomplete="username">
  <label for="pass">Password</label> <input id="pass" type="password" name="pass">
  <label><input type="checkbox" id="remember"> Remember me</label>
  <select id="plan" aria-label="Plan"><option value="free">Free</option><option value="pro">Pro</option></select>
  <textarea id="notes" aria-label="Notes"></textarea>
  <button type="submit">Sign in</button>
</form>
<button type="button" id="counter">Counter</button>
<span role="button" id="hover">Hover me</span>
<button type="button" id="vanish">Vanish</button>
<a href="/next">Next page</a>
<div id="logs"></div>
<div style="height:3000px"></div>
<script>
  const state = { submitted: "no", clicks: 0, dbl: 0, ctx: 0, hovered: "no" };
  const fields = { user: {}, pass: {}, notes: {} };
  for (const id of Object.keys(fields)) for (const type of ["input", "change"]) {
    document.getElementById(id).addEventListener(type, (event) => { fields[id][type] = (fields[id][type] ?? 0) + 1; fields[id].trusted = event.isTrusted; render(); });
  }
  const counter = document.getElementById("counter");
  counter.addEventListener("click", () => { state.clicks++; render(); });
  counter.addEventListener("dblclick", () => { state.dbl++; render(); });
  counter.addEventListener("contextmenu", (event) => { event.preventDefault(); state.ctx++; render(); });
  document.getElementById("hover").addEventListener("mouseenter", () => { state.hovered = "yes"; render(); });
  document.getElementById("vanish").addEventListener("click", (event) => event.target.remove());
  document.getElementById("signin").addEventListener("submit", (event) => { event.preventDefault(); state.submitted = "yes"; render(); });
  function render() {
    const lines = Object.entries(fields).map(([id, seen]) => \`log \${id} value="\${document.getElementById(id).value}" input=\${seen.input ?? 0} change=\${seen.change ?? 0}\`);
    lines.push(\`log clicks=\${state.clicks} dbl=\${state.dbl} ctx=\${state.ctx}\`, \`log hovered=\${state.hovered}\`, \`log submitted=\${state.submitted}\`);
    document.getElementById("logs").innerHTML = lines.map((line) => "<p></p>").join("");
    [...document.querySelectorAll("#logs p")].forEach((p, index) => { p.textContent = lines[index]; });
  }
  render();
</script>
</body></html>`;

// A page with state of its own, a cookie, and a strict CSP (no eval, no inline script). /beacon counts requests.
const SCRIPTED = `<!doctype html><html><head><title>Scripted</title><meta charset="utf-8"><script src="/app.js"></script></head><body>
<h1 id="heading">Inventory</h1><ul><li><a href="/a">Apples</a></li><li><a href="/b">Pears</a></li></ul>
<button id="counter">Counter</button><p id="clicks">clicks=0</p></body></html>`;
const SCRIPTED_JS = `window.appState = { user: "alice", items: [1, 2, 3] };
addEventListener("DOMContentLoaded", () => {
  let clicks = 0;
  document.getElementById("counter").addEventListener("click", () => { document.getElementById("clicks").textContent = "clicks=" + ++clicks; });
});`;
const beacons = { count: 0 };

// A page that logs, warns, errors and throws while it loads, fetches /api/data and asks for an image that isn't there.
const CONSOLE_PAGE = `<!doctype html><html><head><title>Console</title><meta charset="utf-8"><script src="/console.js"></script></head><body>
<h1 id="heading">Console fixture</h1><img src="/missing.png" alt=""></body></html>`;
const CONSOLE_JS = `console.log("early boot", { stage: 1, list: [1, 2] });
console.warn("careful: %s", "deprecated thing");
console.error("early failure");
fetch("/api/data").then((response) => response.json()).then((data) => console.info("data", data.items.length));
setTimeout(() => { throw new Error("boom-uncaught"); }, 0);`;
const echoes = { count: 0 };

function serveFixtures() {
  const server = http.createServer((request, response) => {
    const url = new URL(request.url, "http://127.0.0.1");
    if (url.pathname === "/beacon") { beacons.count++; response.writeHead(204); response.end(); return; }
    if (url.pathname === "/app.js") { response.writeHead(200, { "content-type": "text/javascript" }); response.end(SCRIPTED_JS); return; }
    if (url.pathname === "/console") { response.writeHead(200, { "content-type": "text/html; charset=utf-8", "set-cookie": "sid=topsecret; Path=/" }); response.end(CONSOLE_PAGE); return; }
    if (url.pathname === "/console.js") { response.writeHead(200, { "content-type": "text/javascript" }); response.end(CONSOLE_JS); return; }
    if (url.pathname === "/api/data") { response.writeHead(200, { "content-type": "application/json" }); response.end(JSON.stringify({ items: [1, 2, 3] })); return; }
    if (url.pathname === "/api/echo") { echoes.count++; response.writeHead(200, { "content-type": "application/json" }); response.end(JSON.stringify({ count: echoes.count })); return; }
    if (url.pathname === "/scripted") {
      response.writeHead(200, { "content-type": "text/html; charset=utf-8", "set-cookie": "session=topsecret; Path=/", "content-security-policy": "default-src 'self'; script-src 'self'" });
      response.end(SCRIPTED);
      return;
    }
    const body = url.pathname === "/example" ? EXAMPLE : url.pathname === "/form" ? FORM(Number(url.searchParams.get("remove")) || 0)
      : url.pathname === "/login" ? LOGIN : url.pathname === "/next" ? "<!doctype html><title>Next</title><h1>Next page</h1>" : null;
    response.writeHead(body ? 200 : 404, { "content-type": "text/html; charset=utf-8" });
    response.end(body ?? "not found");
  });
  return new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve(server)));
}

// ── phases ──────────────────────────────────────────────────────────────────────────────────────────────────────────
const phases = {
  async p0({ client, sockets }) {
    const pong = await client.executeTool("ping", {}, { timeoutMs: 5000 });
    assert.equal(pong.pong, true, "ping answered with pong");
    assert.equal(pong.extensionId, EXTENSION_ID);
    say(`ping → ${JSON.stringify(pong)}`);
    assert.equal(await failsWith(client.executeTool("no_such_tool", {}, { timeoutMs: 5000 })), "unknown_tool");
    say("no_such_tool → error unknown_tool");
    await wait(100);
    const hostLog = fs.readFileSync(path.join(sockets, "host.log"), "utf8").trim().split("\n");
    say(`host log (${sockets}/host.log):`);
    for (const line of hostLog) say(`  ${line}`);
    for (const direction of ["electron→host execute_tool ping", "host→ext execute_tool ping", "ext→host tool_response ok", "host→electron tool_response ok", "ext→host notification hello"]) {
      assert.ok(hostLog.some((line) => line.includes(direction)), `host log shows "${direction}"`);
    }
  },

  async p1({ client, base }) {
    const tool = (name, args = {}) => client.executeTool(name, args, { timeoutMs: 30_000 });

    // Live example.com: a real network load and its title.
    const live = await tool("navigate", { url: "example.com" });
    say(`navigate example.com → tab ${live.tabId} ${live.status} "${live.title}" ${live.url}`);
    assert.equal(live.status, "complete");
    assert.equal(live.title, "Example Domain");
    assert.equal(live.url, "https://example.com/");

    // The classic page: title, heading, and a ref on the link only.
    const a = await tool("navigate", { url: `${base}/example`, tabId: live.tabId });
    assert.equal(a.tabId, live.tabId);
    const page = await tool("read_page", {});
    say(`read_page (tab ${page.tabId}, ${page.refCount} ref):\n${page.tree.replace(/^/gm, "  ")}`);
    assert.equal(page.title, "Example Domain");
    assert.match(page.tree, /^- heading "Example Domain" \[level=1\]$/m);
    const link = /^\s*- link "More information\.\.\." \[(ref_\d+)\] href="https:\/\/www\.iana\.org\/domains\/example"$/m.exec(page.tree);
    assert.ok(link, "the link has a ref and its href");
    assert.equal(page.refCount, 1, "only the link is interactive");
    assert.doesNotMatch(page.tree, /heading[^\n]*\[ref_|paragraph[^\n]*\[ref_/, "no ref on text");

    const found = await tool("find", { query: "More information" });
    say(`find "More information" → ${JSON.stringify(found.matches)}`);
    assert.equal(found.matches.length, 1);
    assert.equal(found.matches[0].ref, link[1], "find points at the same ref read_page gave the link");
    assert.equal(found.matches[0].role, "link");

    // Ref rules on the form page, in a tab of its own.
    const b = await tool("navigate", { url: `${base}/form` });
    assert.notEqual(b.tabId, a.tabId, "navigate without tabId opens a new tab");
    const first = await tool("read_page", { tabId: b.tabId, filter: "interactive" });
    say(`read_page interactive (tab ${b.tabId}):\n${first.tree.replace(/^/gm, "  ")}`);
    // The ref on the first line matching `pattern` (a regular expression source).
    const refOf = (tree, pattern) => {
      const line = tree.split("\n").find((text) => new RegExp(pattern).test(text));
      const ref = line && /\[(ref_\d+)\]/.exec(line);
      assert.ok(ref, `a ref for ${pattern}`);
      return ref[1];
    };
    for (const pattern of ['textbox "Username"', 'textbox "Password".*type=password', 'combobox "Region".*value="US"', 'textbox "Notes"', 'button "Remove me"', 'link "Next page"', 'button "Fake button"', 'textbox .*value="Editable"', 'generic "Clickable div"']) refOf(first.tree, pattern);
    assert.equal(first.refCount, 9, "exactly the interactive elements have refs");
    for (const text of ["csrf", "not a link", "Plain text only", "Hidden button"]) assert.ok(!first.tree.includes(text), `no ref for ${text}`);

    const oldRef = refOf(first.tree, 'button "Remove me"');
    const second = await tool("read_page", { tabId: b.tabId, filter: "interactive" });
    const newRef = refOf(second.tree, 'button "Remove me"');
    assert.notEqual(newRef, oldRef, "read_page hands out new names");
    assert.equal(await failsWith(tool("read_page", { tabId: b.tabId, ref_id: oldRef })), "stale_ref");
    say(`old ${oldRef} after a new read_page → stale_ref`);

    const sub = await tool("read_page", { tabId: b.tabId, ref_id: refOf(second.tree, 'combobox "Region"') });
    assert.match(sub.tree, /^- combobox "Region" \[ref_\d+\] value="US"/);
    say(`read_page ref_id (select) → ${sub.tree.split("\n")[0]}`);

    const fresh = await tool("read_page", { tabId: a.tabId });
    const linkRef = refOf(fresh.tree, 'link "More information..."');
    assert.equal(await failsWith(tool("read_page", { tabId: b.tabId, ref_id: linkRef })), "ref_wrong_tab");
    say(`tab ${a.tabId}'s ${linkRef} used on tab ${b.tabId} → ref_wrong_tab`);

    await tool("navigate", { url: `${base}/form?remove=1500`, tabId: b.tabId });
    const before = await tool("read_page", { tabId: b.tabId, filter: "interactive" });
    const goneRef = refOf(before.tree, 'button "Remove me"');
    // Background tabs' timers are throttled: wait until the page has really dropped the button.
    await until("the page to remove the button", async () => (await tool("find", { tabId: b.tabId, query: "Remove me" })).matches.length === 0, 15_000);
    assert.equal(await failsWith(tool("read_page", { tabId: b.tabId, ref_id: goneRef })), "stale_ref");
    say(`${goneRef} after its element was removed → stale_ref`);

    await tool("navigate", { url: `${base}/example`, tabId: a.tabId });
    assert.equal(await failsWith(tool("read_page", { tabId: a.tabId, ref_id: linkRef })), "stale_ref");
    say(`${linkRef} after the page reloaded → stale_ref`);

    assert.equal(await failsWith(tool("navigate", { url: "chrome://version" })), "bad_url");
    assert.equal(await failsWith(tool("read_page", { tabId: 999999 })), "no_such_tab");
  },

  async p2({ client, base }) {
    const tool = (name, args = {}) => client.executeTool(name, args, { timeoutMs: 30_000 });
    const refOf = (tree, pattern) => {
      const line = tree.split("\n").find((text) => new RegExp(pattern).test(text));
      const ref = line && /\[(ref_\d+)\]/.exec(line);
      assert.ok(ref, `a ref for ${pattern}`);
      return ref[1];
    };
    // The page's own report: { user: 'value="…" input=1 change=1', clicks: 'clicks=…', … }.
    const logs = async (tabId) => {
      const { matches } = await tool("find", { tabId, query: "log " });
      return Object.fromEntries(matches.map(({ text }) => { const [, key, rest] = /^log (\w+)[ =](.*)$/.exec(text); return [key, rest]; }));
    };

    const { tabId } = await tool("navigate", { url: `${base}/login` });
    const page = await tool("read_page", { tabId, filter: "interactive" });
    say(`read_page interactive (tab ${tabId}):\n${page.tree.replace(/^/gm, "  ")}`);
    const ref = Object.fromEntries(Object.entries({ user: 'textbox "Username"', pass: 'textbox "Password"', remember: 'checkbox "Remember me"', plan: 'combobox "Plan"', notes: 'textbox "Notes"',
      signIn: 'button "Sign in"', counter: 'button "Counter"', hover: 'button "Hover me"', vanish: 'button "Vanish"', next: 'link "Next page"' }).map(([key, pattern]) => [key, refOf(page.tree, pattern)]));

    // The acceptance: username and password filled, not submitted, the page saw the values and an input event each.
    const user = await tool("form_input", { tabId, ref: ref.user, value: "alice" });
    const pass = await tool("form_input", { tabId, ref: ref.pass, value: "s3cret-pw" });
    say(`form_input Username → ${JSON.stringify(user)}`);
    say(`form_input Password → ${JSON.stringify(pass)}`);
    assert.equal(user.value, "alice");
    assert.equal(pass.value, "•••••••••", "a password isn't echoed back");
    let seen = await logs(tabId);
    say(`page report: ${JSON.stringify(seen)}`);
    assert.equal(seen.user, 'value="alice" input=1 change=1');
    assert.equal(seen.pass, 'value="s3cret-pw" input=1 change=1');
    assert.equal(seen.submitted, "no");
    const filled = await tool("read_page", { tabId, filter: "interactive" });
    assert.match(filled.tree, /textbox "Username" \[ref_\d+\] value="alice"/);
    assert.match(filled.tree, /textbox "Password" \[ref_\d+\] type=password value=\(hidden\)/);
    Object.assign(ref, Object.fromEntries(Object.entries({ user: 'textbox "Username"', pass: 'textbox "Password"', remember: 'checkbox "Remember me"', plan: 'combobox "Plan"', notes: 'textbox "Notes"',
      signIn: 'button "Sign in"', counter: 'button "Counter"', hover: 'button "Hover me"', vanish: 'button "Vanish"', next: 'link "Next page"' }).map(([key, pattern]) => [key, refOf(filled.tree, pattern)])));

    // Checkbox and select.
    assert.equal((await tool("form_input", { tabId, ref: ref.remember, value: true })).checked, true);
    assert.deepEqual((await tool("form_input", { tabId, ref: ref.plan, value: "Pro" })).value, ["Pro"]);
    assert.equal(await failsWith(tool("form_input", { tabId, ref: ref.plan, value: "Gold" })), "bad_request");
    assert.equal(await failsWith(tool("form_input", { tabId, ref: ref.counter, value: "x" })), "not_a_form_control");

    // type and key into the notes field.
    const typed = await tool("computer", { tabId, action: "type", ref: ref.notes, text: "hi there" });
    assert.equal(typed.value, "hi there");
    const keys = await tool("computer", { tabId, action: "key", text: "Backspace Backspace" });
    say(`type "hi there", key "Backspace Backspace" → ${JSON.stringify(keys.emulated)}`);
    seen = await logs(tabId);
    assert.match(seen.notes, /^value="hi the" input=10 change=0$/, "eight typed characters and two deletions, each an input event");
    const tab = await tool("computer", { tabId, action: "key", text: "Tab" });
    assert.equal(tab.focused.name, "Sign in", "Tab moves the focus on");

    // Clicks: by ref, then by the coordinate that click reported, then double and right clicks.
    const clicked = await tool("computer", { tabId, action: "left_click", ref: ref.counter });
    assert.ok(Number.isInteger(clicked.x) && Number.isInteger(clicked.y));
    const byPoint = await tool("computer", { tabId, action: "left_click", coordinate: [clicked.x, clicked.y] });
    assert.equal(byPoint.name, "Counter", "the coordinate hit the same button");
    const both = await tool("computer", { tabId, action: "left_click", ref: ref.counter, coordinate: [0, 0] });
    assert.equal(both.name, "Counter");
    assert.match(both.note, /coordinate ignored/);
    await tool("computer", { tabId, action: "double_click", ref: ref.counter });
    await tool("computer", { tabId, action: "right_click", ref: ref.counter });
    await tool("computer", { tabId, action: "hover", ref: ref.hover });
    seen = await logs(tabId);
    say(`clicks / hover → ${JSON.stringify({ clicks: seen.clicks, hovered: seen.hovered })}`);
    assert.equal(seen.clicks, "5 dbl=1 ctx=1");
    assert.equal(seen.hovered, "yes");
    assert.equal(seen.submitted, "no", "nothing submitted the form");

    const scrolled = await tool("computer", { tabId, action: "scroll", scroll_direction: "down", scroll_amount: 5 });
    say(`scroll down 5 → ${JSON.stringify(scrolled)}`);
    assert.ok(scrolled.scrollY > 0);

    // A ref whose element went away, and a click that navigates.
    const vanished = await tool("computer", { tabId, action: "left_click", ref: ref.vanish });
    assert.equal(vanished.stillOnPage, false);
    assert.equal(await failsWith(tool("computer", { tabId, action: "left_click", ref: ref.vanish })), "stale_ref");
    const away = await tool("computer", { tabId, action: "left_click", ref: ref.next });
    say(`left_click "Next page" → ${JSON.stringify(away.navigated)}`);
    assert.equal(away.navigated?.url, `${base}/next`);
    assert.equal(away.navigated.sameDocument, undefined, "a new page, not a same-document change");
    assert.equal(await failsWith(tool("form_input", { tabId, ref: ref.user, value: "bob" })), "stale_ref");
    assert.equal(await failsWith(tool("computer", { tabId, action: "left_click" })), "bad_request");
  },

  async p3({ client, base, sockets }) {
    const tool = (name, args = {}) => client.executeTool(name, args, { timeoutMs: 30_000 });
    const js = (tabId, code, extra = {}) => tool("javascript_tool", { tabId, code, ...extra });
    const { tabId } = await tool("navigate", { url: `${base}/scripted` });

    // Reads, in the page's own context (its globals), on a page whose CSP forbids eval and inline script.
    assert.deepEqual(await js(tabId, "document.title"), { tabId, type: "string", value: "Scripted" });
    assert.deepEqual((await js(tabId, "appState.items")).value, [1, 2, 3], "the page's own globals are visible");
    assert.deepEqual((await js(tabId, "[...document.querySelectorAll('a')].map((a) => a.textContent)")).value, ["Apples", "Pears"]);
    assert.equal((await js(tabId, "const n = document.links.length;\nn * 2")).value, 4, "statements: the last expression's value");
    assert.equal((await js(tabId, "let n = 1; n")).value, 1, "declarations stay local to the call");
    assert.equal((await js(tabId, "document.links[0]")).type, "node");
    // Chrome doesn't mark every read as side-effect free (getElementById isn't): the refusal says what to use.
    await assert.rejects(js(tabId, "document.getElementById('clicks')"), (error) => error.code === "not_read_only" && /querySelector/.test(error.message));
    say("reads: title, page globals, DOM queries, statements → ok (CSP page)");

    // Writes, network and cookies are refused, and nothing happened.
    const refused = {
      "document.body.innerHTML = 'gone'": "not_read_only", "document.querySelector('h1').remove()": "not_read_only", "document.title = 'x'": "not_read_only",
      "appState.user = 'mallory'": "not_read_only", "window['fet' + 'ch']('/beacon')": "not_read_only", "fetch('/beacon')": "not_read_only",
      "new Image().src = '/beacon'": "not_read_only", "document.getElementById('counter').click()": "not_read_only", "setTimeout(() => {}, 0)": "not_read_only",
      "document.cookie": "not_read_only", "localStorage.getItem('k')": "not_read_only", "window['local' + 'Storage'].getItem('k')": "not_read_only",
      "await Promise.resolve(1)": "not_supported", "throw new Error('boom')": "js_error", "syntax error here(": "js_error",
    };
    for (const [code, code_] of Object.entries(refused)) assert.equal(await failsWith(js(tabId, code)), code_, code);
    assert.equal((await js(tabId, "document['coo' + 'kie']")).value, "", "cookies read as empty however they are spelled");
    assert.equal(beacons.count, 0, "no request reached the server");
    assert.equal((await js(tabId, "document.querySelector('h1').textContent + ' ' + appState.user + ' ' + document.querySelector('#clicks').textContent")).value, "Inventory alice clicks=0", "the page is unchanged");
    assert.equal(await failsWith(js(tabId, "while (true) {}", { timeout_ms: 500 })), "timeout");
    assert.equal((await js(tabId, "document.title")).value, "Scripted", "the page still answers after a stopped script");
    say(`refused: ${Object.keys(refused).length} writes / network / cookie / storage / async calls; beacons=${beacons.count}; obfuscated cookie read → ""`);

    // browser_batch: navigate → read_page → computer (→ a read) in one round trip with the app.
    const box = (await js(tabId, "const r = document.querySelector('#counter').getBoundingClientRect();\n[Math.round(r.left + r.width / 2), Math.round(r.top + r.height / 2)]")).value;
    const logFile = path.join(sockets, "host.log");
    const calls = () => fs.readFileSync(logFile, "utf8").split("\n").filter((line) => line.includes("electron→host execute_tool"));
    const before = calls().length;
    const batch = await tool("browser_batch", { actions: [
      { name: "navigate", input: { url: `${base}/scripted`, tabId } },
      { name: "read_page", input: { filter: "interactive" } },
      { name: "computer", input: { action: "left_click", coordinate: box } },
      { name: "javascript_tool", input: { code: "document.querySelector('#clicks').textContent" } },
    ] });
    await wait(100);
    const during = calls().slice(before);
    say(`browser_batch → ${batch.steps.map((step) => `${step.name}:${step.ok ? "ok" : step.error.code}`).join(" → ")}; app→host calls: ${during.length} (${during.map((line) => line.split("execute_tool ")[1].split(" ")[0]).join(", ")})`);
    assert.equal(batch.completed, 4);
    assert.equal(batch.failed, undefined);
    assert.match(batch.steps[1].result.tree, /button "Counter" \[ref_\d+\]/);
    assert.equal(batch.steps[2].result.name, "Counter");
    assert.equal(batch.steps[3].result.value, "clicks=1", "the click in the batch reached the page");
    assert.equal(during.length, 1, "one round trip for the whole batch");
    assert.match(during[0], /execute_tool browser_batch/);

    // It stops at the first failure; later steps don't run. (Its read_page voids the ref the step after it uses.)
    const stopped = await tool("browser_batch", { actions: [
      { name: "read_page", input: { tabId } },
      { name: "form_input", input: { tabId, ref: /button "Counter" \[(ref_\d+)\]/.exec(batch.steps[1].result.tree)[1], value: "x" } },
      { name: "javascript_tool", input: { tabId, code: "document.title" } },
    ] });
    say(`browser_batch with a stale ref → completed ${stopped.completed}, failed ${JSON.stringify(stopped.failed)}`);
    assert.equal(stopped.completed, 1);
    assert.equal(stopped.steps.length, 2);
    assert.equal(stopped.failed.step, 2);
    assert.equal(stopped.failed.code, "stale_ref");
    assert.equal(await failsWith(tool("browser_batch", { actions: [{ name: "browser_batch", input: {} }] })), "bad_request");
  },

  async p4({ client, base }) {
    const tool = (name, args = {}) => client.executeTool(name, args, { timeoutMs: 30_000 });
    const refIn = (tree, pattern) => { const match = new RegExp(`${pattern}[^\\n]*?\\[(ref_\\d+)\\]`).exec(tree); assert.ok(match, `a ref for ${pattern}`); return match[1]; };
    const listed = (context) => context.windows.flatMap((win) => win.tabs);
    const before = await tool("tabs_context");
    const usersTab = listed(before).find((tab) => tab.active);
    say(`tabs_context → ${listed(before).length} tab(s), active ${usersTab?.tabId} "${usersTab?.url}"`);
    assert.ok(usersTab, "the window has an active tab");

    // The original tab: the classic example page, with the link's ref.
    const a = await tool("tabs_create", { url: `${base}/example` });
    const refA = refIn((await tool("read_page", {})).tree, 'link "More information\\.\\.\\."');
    // A new tab: the sign-in form, which becomes the current one (calls without tabId go to it).
    const b = await tool("tabs_create", { url: `${base}/login` });
    assert.notEqual(b.tabId, a.tabId);
    assert.equal(b.status, "complete");
    assert.equal(b.active, false, "opened in the background");
    const pageB = await tool("read_page", { filter: "interactive" });
    assert.equal(pageB.tabId, b.tabId, "read_page without tabId reads the new tab");
    assert.equal(pageB.title, "Sign in");
    const refB = refIn(pageB.tree, 'textbox "Username"');
    let context = await tool("tabs_context");
    const row = (id) => listed(context).find((tab) => tab.tabId === id);
    say(`after tabs_create ×2 → current ${context.currentTabId}; ${listed(context).map((tab) => `${tab.tabId}${tab.active ? "*" : ""}${tab.current ? " (current)" : ""}${tab.openedByBridge ? " [bridge]" : ""} ${tab.title}`).join(" · ")}`);
    assert.equal(context.currentTabId, b.tabId);
    assert.equal(row(b.tabId).current, true);
    assert.equal(row(a.tabId).current, false);
    assert.equal(row(a.tabId).openedByBridge && row(b.tabId).openedByBridge, true);
    assert.equal(row(usersTab.tabId).active, true, "the user's tab is still the active one");
    assert.equal(row(usersTab.tabId).openedByBridge, false);

    // Refs don't cross: B's ref on A, and A's ref on B, are refused.
    assert.equal(await failsWith(tool("read_page", { ref_id: refA })), "ref_wrong_tab", "A's ref while B is current");
    assert.equal(await failsWith(tool("form_input", { tabId: a.tabId, ref: refB, value: "alice" })), "ref_wrong_tab", "B's ref on A");

    // Back to the original tab: naming it makes it current, and its refs from before still hold.
    const backOnA = await tool("find", { tabId: a.tabId, query: "More information" });
    assert.equal(backOnA.matches[0].ref, refA, "A's ref survived the read on B");
    context = await tool("tabs_context");
    assert.equal(context.currentTabId, a.tabId);
    const sub = await tool("read_page", { ref_id: refA });
    assert.equal(sub.tabId, a.tabId);
    assert.match(sub.tree, /^- link "More information\.\.\." \[ref_\d+\]/);
    assert.equal(await failsWith(tool("form_input", { ref: refB, value: "alice" })), "ref_wrong_tab", "B's ref while A is current");
    // …and B's refs were not touched by reading A.
    assert.equal((await tool("form_input", { tabId: b.tabId, ref: refB, value: "alice" })).value, "alice");
    say(`switched back to tab ${a.tabId}: ${refA} still valid there, ${refB} only on tab ${b.tabId}`);

    // tabs_create without a url, and in front when asked.
    const blank = await tool("tabs_create", {});
    assert.equal(blank.url, "about:blank");
    const front = await tool("tabs_create", { url: `${base}/example`, active: true });
    context = await tool("tabs_context");
    assert.equal(row(front.tabId).active, true);
    assert.equal(await failsWith(tool("tabs_create", { url: "chrome://settings" })), "bad_url");
  },

  // The tools as a session's core sees them: app/electron/agent-tools/browser.mjs served by the real agent-tools host
  // and stdio MCP server, calling chrome-bridge-service.cjs (as main.cjs provides it) into this Chrome.
  async p5({ base, socketFile }) {
    const approvals = [];
    const service = createChromeBridgeService({ connect: () => ChromeBridgeClient.connect({ file: socketFile }) });
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "ocb-tools-"));
    const host = createAgentToolsHost({ toolsDir: path.join(root, "electron", "agent-tools"), tmpRoot, command: process.execPath, runAsNode: true,
      resolveSession: (id, meta) => ((id ?? meta?.threadId) === "thread-1" ? { id: "thread-1", cwd: root } : null),
      deferredGroups: () => ["browser"], logger: { warn() {}, log() {} } });
    // main.cjs's provide, with the user's answer on the approval card played by this list: the fixtures' host yes,
    // example.com no.
    host.provide("chromeBridge", (session, ctx) => ({
      call: (name, args) => service.call(session.id, name, args, { signal: ctx?.signal ?? null, approve: async (site) => { approvals.push(site.host); return site.host !== "example.com"; } }),
    }));
    await host.start();
    const child = spawn(process.execPath, [path.join(root, "electron", "agent-tools-server.mjs")], { env: { PATH: process.env.PATH, ELECTRON_RUN_AS_NODE: "1", ...host.launchEnv(), CODE_DESKTOP_AGENT_SESSION: "thread-1" }, stdio: ["pipe", "pipe", "ignore"] });
    const pending = new Map();
    let seq = 0;
    readline.createInterface({ input: child.stdout }).on("line", (line) => { const message = JSON.parse(line); pending.get(message.id)?.(message); pending.delete(message.id); });
    const request = (method, params) => new Promise((resolve) => { const id = ++seq; pending.set(id, resolve); child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n"); });
    const rows = [];
    const call = async (name, args = {}) => {
      const result = (await request("tools/call", { name, arguments: args })).result;
      const text = result.content.filter((part) => part.type === "text").map((part) => part.text).join("\n");
      const row = appToolLabel({ type: "mcpToolCall", server: "code_desktop", tool: name, arguments: args }, result.isError ? "failed" : "completed");
      if (row) rows.push(`${row.label}${row.meta ? ` · ${row.meta}` : ""}`);
      return { text, isError: result.isError === true };
    };
    try {
      await request("initialize", { protocolVersion: "2025-06-18" });
      // Deferred: listed only after load_tools names the group.
      let listed = (await request("tools/list", {})).result.tools;
      assert.ok(!listed.some((tool) => tool.name.startsWith("chrome_")), "deferred: not listed at first");
      const loader = listed.find((tool) => tool.name === "load_tools");
      assert.match(loader.description, /- browser: chrome_navigate, .*Claude in Chrome/);
      assert.match((await call("load_tools", { groups: ["browser"] })).text, /browser/);
      listed = (await request("tools/list", {})).result.tools.map((tool) => tool.name);
      const NAMES = ["chrome_tabs_context_mcp", "chrome_tabs_create_mcp", "chrome_navigate", "chrome_read_page", "chrome_find", "chrome_form_input", "chrome_computer", "chrome_javascript_tool", "chrome_browser_batch"];
      for (const name of NAMES) assert.ok(listed.includes(name), `${name} listed after load_tools`);
      say(`tools/list: deferred until load_tools, then ${NAMES.length} chrome_ tools`);
      rows.length = 0;

      // A session's chain: open the page, read it, find the link, and act on a form — the site asked about once.
      const opened = await call("chrome_navigate", { url: `${base}/example` });
      assert.equal(opened.isError, false, opened.text);
      assert.match(opened.text, /“Example Domain”/);
      const tabId = Number(/^Tab (\d+):/.exec(opened.text)[1]);
      const page = await call("chrome_read_page", {});
      assert.match(page.text, /^Tab \d+: “Example Domain”/);
      assert.match(page.text, /- heading "Example Domain" \[level=1\]/);
      const link = /link "More information\.\.\." \[(ref_\d+)\]/.exec(page.text)[1];
      const found = await call("chrome_find", { query: "More information" });
      assert.match(found.text, new RegExp(`\\[${link}\\]`));
      const title = await call("chrome_javascript_tool", { code: "document.title" });
      assert.equal(title.text, '"Example Domain"');
      const login = await call("chrome_navigate", { url: `${base}/login`, tabId });
      const form = await call("chrome_read_page", { filter: "interactive" });
      const user = /textbox "Username" \[(ref_\d+)\]/.exec(form.text)[1];
      const counter = /button "Counter" \[(ref_\d+)\]/.exec(form.text)[1];
      assert.match((await call("chrome_form_input", { ref: user, value: "alice" })).text, /^Set textbox “Username” \[ref_\d+\] to "alice" \(input, change\)\.$/);
      assert.match((await call("chrome_computer", { action: "left_click", ref: counter })).text, /^Clicked button “Counter”/);
      const batch = await call("chrome_browser_batch", { actions: [{ name: "computer", input: { action: "left_click", ref: counter } }, { name: "find", input: { query: "log clicks" } }, { name: "tabs_context_mcp" }] });
      assert.match(batch.text, /2\. find: .*clicks=2 dbl=0 ctx=0/s);
      assert.match(batch.text, /3\. tabs_context: Current tab: \d+/);
      assert.equal(approvals.filter((site) => site.startsWith("127.0.0.1")).length, 1, "the fixtures' site was asked once");
      // A site the user declines: refused, and not asked again.
      const refused = await call("chrome_navigate", { url: "https://example.com/" });
      assert.equal(refused.isError, true);
      assert.match(refused.text, /site_declined: The user didn't allow example\.com/);
      assert.equal((await call("chrome_tabs_create_mcp", { url: "example.com" })).isError, true);
      assert.deepEqual(approvals.map((site) => site.replace(/:\d+$/, ":port")), ["127.0.0.1:port", "example.com"], "declined once, never asked again");
      const tabs = await call("chrome_tabs_context_mcp");
      assert.match(tabs.text, new RegExp(`tabId ${tabId}: “Sign in” .*\\[current, opened by you\\]`));
      say(`approvals asked: ${approvals.join(", ")}`);
      say(`transcript rows:\n${rows.map((line) => `  ${line}`).join("\n")}`);
      void login;
    } finally {
      child.kill();
      host.stop();
      service.close();
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    }
  },

  async p6({ client, base, socketFile }) {
    const tool = (name, args = {}, options = {}) => client.executeTool(name, args, { timeoutMs: 30_000, ...options });
    const { tabId } = await tool("navigate", { url: `${base}/console` });
    await wait(500); // the page's timer throws, its fetch logs

    // The first read starts watching and replays what the page logged before.
    const first = await tool("read_console_messages", { tabId });
    say(`read_console_messages (first) → started ${first.started}, ${first.total} message(s):\n${first.messages.map((m) => `  [${m.level} · ${m.source}] ${m.text}`).join("\n")}`);
    assert.equal(first.started, true);
    assert.ok(first.messages.some((m) => m.level === "log" && /^early boot \{stage: 1, list: /.test(m.text)), "the early log, replayed, with its object previewed");
    assert.ok(first.messages.some((m) => m.level === "warn" && m.text === "careful: deprecated thing"), "format specifiers applied");
    assert.ok(first.messages.some((m) => m.source === "exception" && /boom-uncaught/.test(m.text) && m.line), "the uncaught exception, with its line");
    const errors = await tool("read_console_messages", { tabId, onlyErrors: true });
    assert.ok(errors.messages.length >= 2 && errors.messages.every((m) => m.level === "error"), "onlyErrors: errors only");
    assert.deepEqual((await tool("read_console_messages", { tabId, pattern: "EARLY\\s+FAIL" })).messages.map((m) => m.text), ["early failure"], "pattern, case-insensitive");

    // Network: nothing from before monitoring began; after a reload, the page load's requests.
    const before = await tool("read_network_requests", { tabId });
    assert.equal(before.started, false, "the console read started the tab's monitor already");
    assert.equal(before.requests.filter((r) => r.url.endsWith("/console.js")).length, 0, "the first load's requests aren't known");
    await tool("navigate", { url: `${base}/console`, tabId });
    await wait(500);
    const loaded = await tool("read_network_requests", { tabId, includeHeaders: true });
    say(`read_network_requests after a reload →\n${loaded.requests.map((r) => `  #${r.requestId} ${r.method} ${r.url} → ${r.failed ? `failed ${r.errorText}` : r.status} ${r.type} ${r.mimeType ?? ""} ${r.size ?? "?"} B ${r.duration ?? "?"} ms`).join("\n")}`);
    const find = (suffix) => loaded.requests.find((r) => r.url.endsWith(suffix));
    assert.deepEqual([find("/console")?.status, find("/console")?.type], [200, "Document"]);
    assert.deepEqual([find("/console.js")?.status, find("/console.js")?.type], [200, "Script"]);
    assert.deepEqual([find("/api/data")?.status, find("/api/data")?.mimeType], [200, "application/json"]);
    assert.equal(find("/missing.png")?.status, 404);
    assert.ok(Number.isFinite(find("/console.js").size) && Number.isFinite(find("/console.js").duration));
    assert.ok(!JSON.stringify(loaded).includes("topsecret"), "cookie values are redacted");
    const setCookie = Object.entries(find("/console").headers.response).find(([name]) => /^set-cookie$/i.test(name));
    if (setCookie) assert.equal(setCookie[1], "(redacted)");
    const body = await tool("read_network_requests", { tabId, requestId: find("/api/data").requestId });
    assert.deepEqual(JSON.parse(body.request.body), { items: [1, 2, 3] }, "one request's response body");
    const afterReload = await tool("read_console_messages", { tabId });
    assert.ok(afterReload.messages.filter((m) => m.text.startsWith("early boot")).length >= 2, "same origin: the messages from before the reload are kept");
    assert.ok(afterReload.messages.some((m) => m.source === "network" && /404/.test(m.text)), "the 404, as the browser logs it");
    assert.equal((await tool("read_console_messages", { tabId, clear: true })).cleared, true);
    assert.equal((await tool("read_console_messages", { tabId, pattern: "early boot" })).matched, 0, "cleared");
    say("console: replay, onlyErrors, pattern, clear · network: after reload, 404, headers redacted, body");

    // Write scripts: refused without writeHosts; with them, like the console.
    assert.equal(await failsWith(tool("javascript_tool", { tabId, code: "document.title = 'x'", write: true })), "write_not_approved");
    assert.equal(await failsWith(tool("javascript_tool", { tabId, code: "document.title = 'x'" })), "not_read_only", "read-only still refuses writes");
    const wrote = await tool("javascript_tool", { tabId, write: true, code: "document.querySelector('#heading').textContent = 'changed';\nconst response = await fetch('/api/echo', { method: 'POST' });\n(await response.json()).count" }, { writeHosts: ["*"] });
    say(`javascript_tool write: true → ${JSON.stringify(wrote)}; echoes ${echoes.count}`);
    assert.deepEqual([wrote.write, wrote.value], [true, 1]);
    assert.equal(echoes.count, 1, "the awaited fetch reached the server");
    assert.equal((await tool("javascript_tool", { tabId, code: "document.querySelector('#heading').textContent" })).value, "changed", "the DOM changed");
    assert.equal((await tool("javascript_tool", { tabId, write: true, code: "let n = 1; n" }, { writeHosts: ["*"] })).value, 1);
    assert.equal((await tool("javascript_tool", { tabId, write: true, code: "let n = 2; n" }, { writeHosts: ["*"] })).value, 2, "replMode: let redeclared");
    assert.deepEqual((await tool("javascript_tool", { tabId, write: true, code: "{ a: 1 }" }, { writeHosts: ["*"] })).value, { a: 1 }, "an object literal, as the console reads it");
    await tool("javascript_tool", { tabId, write: true, code: "console.log('from write')" }, { writeHosts: ["*"] });
    assert.equal((await tool("read_console_messages", { tabId, pattern: "from write" })).matched, 1, "the script's console.log is captured");
    // An error says where in the code it was thrown, whatever V8's path: a throw after an await (V8 gives that 1-based),
    // the console's object-literal parentheses (a character before the code), read-only's wrapping (a line before it).
    await assert.rejects(tool("javascript_tool", { tabId, write: true, code: "await null;\nthrow new Error('bad')" }, { writeHosts: ["*"] }), (error) => error.code === "js_error" && /^Error: bad\n/.test(error.message) && /\(line 2, column 7\)$/.test(error.message));
    await assert.rejects(tool("javascript_tool", { tabId, write: true, code: "{ a: nowhere }" }, { writeHosts: ["*"] }), (error) => error.code === "js_error" && /nowhere is not defined/.test(error.message) && /\(line 1, column 6\)$/.test(error.message));
    await assert.rejects(tool("javascript_tool", { tabId, code: "const a = 1;\nnowhere.b" }), (error) => error.code === "js_error" && /nowhere is not defined/.test(error.message) && /\(line 2, column 1\)$/.test(error.message));
    assert.equal(await failsWith(tool("javascript_tool", { tabId, write: true, code: "await new Promise(() => {})", timeout_ms: 500 }, { writeHosts: ["*"] })), "timeout");
    assert.equal(await failsWith(tool("javascript_tool", { tabId, write: true, code: "1" }, { writeHosts: ["example.com"] })), "write_not_approved", "only on the approved site");
    assert.equal(await failsWith(tool("browser_batch", { actions: [{ name: "javascript_tool", input: { tabId, code: "1", write: true } }] }, { writeHosts: ["*"] })), "bad_request");

    // A tab no monitor holds (Runtime isn't on there yet): an object literal still reads as the console reads it, and
    // a promise the code ends with is awaited.
    const { tabId: freshTab } = await tool("navigate", { url: `${base}/console` });
    assert.deepEqual((await tool("javascript_tool", { tabId: freshTab, write: true, code: "{ a: 1 }" }, { writeHosts: ["*"] })).value, { a: 1 }, "an object literal on an unmonitored tab");
    assert.equal((await tool("javascript_tool", { tabId: freshTab, write: true, code: "Promise.resolve(42)" }, { writeHosts: ["*"] })).value, 42, "a trailing promise, awaited");
    assert.deepEqual((await tool("javascript_tool", { tabId: freshTab, write: true, code: "fetch('/api/data').then((response) => response.json())" }, { writeHosts: ["*"] })).value, { items: [1, 2, 3] }, "an un-awaited fetch chain, awaited");
    // The site is checked again in the tab's turn, and the script pinned to that document: one queued behind a script
    // that sends the tab to another site (after both passed the first check) doesn't run on that site. The promise it
    // waits on is kept reachable (window.leave): one nothing refers to may be garbage-collected, which ends the wait
    // early (a timeout) instead of the navigation ending it.
    const here = new URL(base).host;
    const there = base.replace("127.0.0.1", "localhost");
    const leaving = failsWith(tool("javascript_tool", { tabId: freshTab, write: true, code: `setTimeout(() => { location.href = ${JSON.stringify(`${there}/console`)}; }, 400); await new Promise((resolve) => { window.leave = resolve; })`, timeout_ms: 5000 }, { allowedHosts: [here], writeHosts: [here] })).catch(() => "succeeded");
    await wait(100);
    const behind = await failsWith(tool("javascript_tool", { tabId: freshTab, write: true, code: "document.title = 'pwned'; document.title" }, { allowedHosts: [here], writeHosts: [here] })).catch(() => "succeeded");
    say(`a script that navigated away → ${await leaving}; the one queued behind it → ${behind}`);
    assert.equal(await leaving, "page_changed", "the navigation ended the first script's document");
    assert.ok(["site_not_allowed", "page_changed"].includes(behind), "the queued script was refused on the new site");
    await wait(300);
    assert.equal((await tool("javascript_tool", { tabId: freshTab, code: "document.title" })).value, "Console", "nothing ran on the other site");

    // Another origin (localhost instead of 127.0.0.1) starts over.
    const other = base.replace("127.0.0.1", "localhost");
    await tool("navigate", { url: `${other}/console`, tabId });
    await wait(500);
    const moved = await tool("read_network_requests", { tabId });
    assert.ok(moved.requests.length && moved.requests.every((r) => r.url.startsWith(other)), "only the new origin's requests");
    assert.ok(!(await tool("read_console_messages", { tabId })).messages.some((m) => m.text === "from write"), "only the new origin's messages");
    say(`write scripts: DOM changed, fetch awaited (echoes ${echoes.count}), let redeclared, refused without approval / in a batch · ${other}: started over`);

    // Through the app: the real agent-tools host and MCP server, the session's Mode and the chrome-script card.
    const asked = [];
    let mode = { access: "read-only", permission: "plan" };
    let answer = false;
    const service = createChromeBridgeService({ connect: () => ChromeBridgeClient.connect({ file: socketFile }) });
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "ocb-tools-"));
    const host = createAgentToolsHost({ toolsDir: path.join(root, "electron", "agent-tools"), tmpRoot, command: process.execPath, runAsNode: true,
      resolveSession: (id, meta) => ((id ?? meta?.threadId) === "thread-6" ? { id: "thread-6", cwd: root } : null),
      isGroupEnabled: (group) => group === "browser", logger: { warn() {}, log() {} },
      requestApproval: async (session, request) => { asked.push(request); return typeof answer === "function" ? answer(request) : answer; } });
    host.provide("access", () => ({ get: async () => mode }));
    host.provide("chromeBridge", (session, ctx) => ({
      call: (name, args, options = {}) => service.call(session.id, name, args, { signal: ctx?.signal ?? null, writeHosts: Array.isArray(options.writeHosts) ? options.writeHosts : null, approve: async () => true }),
    }));
    await host.start();
    const child = spawn(process.execPath, [path.join(root, "electron", "agent-tools-server.mjs")], { env: { PATH: process.env.PATH, ELECTRON_RUN_AS_NODE: "1", ...host.launchEnv(), CODE_DESKTOP_AGENT_SESSION: "thread-6" }, stdio: ["pipe", "pipe", "ignore"] });
    const pending = new Map();
    let seq = 0;
    readline.createInterface({ input: child.stdout }).on("line", (line) => { const message = JSON.parse(line); pending.get(message.id)?.(message); pending.delete(message.id); });
    const request = (method, params) => new Promise((resolve) => { const id = ++seq; pending.set(id, resolve); child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n"); });
    const call = async (name, args = {}) => {
      const result = (await request("tools/call", { name, arguments: args })).result;
      return { text: result.content.filter((part) => part.type === "text").map((part) => part.text).join("\n"), isError: result.isError === true };
    };
    try {
      await request("initialize", { protocolVersion: "2025-06-18" });
      const listed = (await request("tools/list", {})).result.tools.map((entry) => entry.name);
      for (const name of ["chrome_read_console_messages", "chrome_read_network_requests"]) assert.ok(listed.includes(name), `${name} listed`);
      const opened = await call("chrome_navigate", { url: `${base}/console` });
      const appTab = Number(/^Tab (\d+):/.exec(opened.text)[1]);
      const heading = async () => (await call("chrome_javascript_tool", { tabId: appTab, code: "document.querySelector('#heading').textContent" })).text;
      const write = (text) => call("chrome_javascript_tool", { tabId: appTab, write: true, code: `document.querySelector('#heading').textContent = ${JSON.stringify(text)}; 'ok'` });

      const consoleText = (await call("chrome_read_console_messages", { tabId: appTab })).text;
      assert.match(consoleText, /\[log\] early boot/);
      const refused = await write("plan");
      assert.equal(refused.isError, true);
      assert.match(refused.text, /read-only mode \(Plan or Ask\)/);
      assert.equal(asked.length, 0, "Plan: not even asked");

      mode = { access: "workspace-write", permission: "auto" };
      answer = false;
      const declined = await write("declined");
      assert.match(declined.text, /declined running this script on 127\.0\.0\.1:\d+/);
      assert.deepEqual([asked.length, asked[0].kind, asked[0].host.replace(/:\d+$/, ":port")], [1, "chrome-script", "127.0.0.1:port"]);
      assert.match(asked[0].code, /textContent = "declined"/);
      assert.equal(await heading(), '"Console fixture"', "declined: unchanged");
      answer = true; // Allow once
      assert.equal((await write("once")).text, '"ok"');
      assert.equal(await heading(), '"once"');
      answer = { approved: true, always: true }; // Allow for this session
      await write("session");
      answer = false;
      assert.equal((await write("again")).text, '"ok"', "allowed for the session: not asked again");
      assert.equal(asked.length, 3);
      const batch = await call("chrome_browser_batch", { actions: [{ name: "javascript_tool", input: { tabId: appTab, code: "1", write: true } }] });
      assert.match(batch.text, /can't run in a batch/);

      mode = { access: "danger-full-access", permission: "bypass" };
      const fresh = await call("chrome_navigate", { url: `${other}/console` });
      const bypassTab = Number(/^Tab (\d+):/.exec(fresh.text)[1]);
      assert.equal((await call("chrome_javascript_tool", { tabId: bypassTab, write: true, code: "document.title = 'bypass'; document.title" })).text, '"bypass"');
      assert.equal(asked.length, 3, "Bypass permissions: not asked");
      // A Bypass the session's access doesn't have (the turn didn't run with full access, or Bypass was turned off) asks.
      mode = { access: "workspace-write", permission: "bypass" };
      assert.match((await call("chrome_javascript_tool", { tabId: bypassTab, write: true, code: "document.title = 'downgraded'" })).text, /declined running this script/);
      assert.equal(asked.length, 4, "downgraded Bypass: asked");
      mode = { access: "danger-full-access", permission: "bypass" };
      const network = await call("chrome_read_network_requests", { tabId: bypassTab, urlPattern: "/api/" });
      assert.match(network.text, /Started recording/);
      say(`app path: Plan refused · card asked ${asked.length}× (declined, once, for the session, downgraded Bypass) · Bypass ran without asking`);
    } finally {
      child.kill();
      host.stop();
      service.close();
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    }
  },

  // P7: new debugging tools (get_page_text, screenshot, resize_window) and the official in-page visual indicator
  // (agent-visual-indicator.js) in real Chrome for Testing, including the full MCP stdio path for chrome_screenshot.
  async p7({ client, base, socketFile }) {
    const allowedHosts = [new URL(base).host];
    // Active tab: official visual indicator (assets/agent-visual-indicator.js) mounts when !document.hidden
    const activeOpened = await client.executeTool("tabs_create", { url: `${base}/example`, active: true }, { allowedHosts });
    const activeTabId = activeOpened.tabId;

    // get_page_text: clean visible text, never polluted by official visual indicator overlays
    const pageText = await client.executeTool("get_page_text", { tabId: activeTabId }, { allowedHosts });
    assert.match(pageText.text, /Example Domain/);
    assert.match(pageText.text, /illustrative examples/);
    assert.doesNotMatch(pageText.text, /Stop Claude|Claude is active in this tab group/);
    say(`get_page_text → ${pageText.text.length} chars (clean, no indicator text leaked)`);

    // Official visual indicator (assets/agent-visual-indicator.js-BKHK7gXk.js) is mounted on the active controlled tab
    const hasGlow = await client.executeTool("javascript_tool", {
      tabId: activeTabId,
      code: "Boolean(document.querySelector('#claude-agent-glow-border'))",
    }, { allowedHosts });
    assert.equal(hasGlow.value, true, "official #claude-agent-glow-border is mounted on active controlled tab");
    say(`official visual indicator → #claude-agent-glow-border mounted (${hasGlow.value})`);

    // Background tab: screenshot via CDP Page.captureScreenshot works even when the tab is in the background
    const bgOpened = await client.executeTool("navigate", { url: `${base}/example` }, { allowedHosts });
    const tabId = bgOpened.tabId;
    const shot = await client.executeTool("screenshot", { tabId, quality: 75 }, { allowedHosts });
    assert.equal(shot.mimeType, "image/jpeg");
    const jpegBytes = Buffer.from(shot.data, "base64");
    assert.equal(jpegBytes[0], 0xff, "JPEG SOI byte 0");
    assert.equal(jpegBytes[1], 0xd8, "JPEG SOI byte 1");
    assert.ok(jpegBytes.length > 1000, `non-trivial JPEG (${jpegBytes.length} bytes)`);
    assert.ok(shot.width > 0 && shot.height > 0, `viewport size ${shot.width}x${shot.height}`);
    say(`screenshot → JPEG ${jpegBytes.length} bytes (${shot.width}x${shot.height}) on background tab ${tabId}`);

    // resize_window: preset tablet (768x1024)
    const resized = await client.executeTool("resize_window", { tabId, preset: "tablet" }, { allowedHosts });
    assert.equal(resized.preset, "tablet");
    assert.ok(resized.width > 0 && resized.height > 0);
    say(`resize_window → ${resized.width}x${resized.height} (${resized.preset})`);

    // MCP stdio path: verify load_tools lists all 14 chrome_* tools and chrome_screenshot returns MCP image block
    const service = createChromeBridgeService({ connect: () => ChromeBridgeClient.connect({ file: socketFile }) });
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "ocb-p7-"));
    const host = createAgentToolsHost({
      toolsDir: path.join(root, "electron", "agent-tools"), tmpRoot, command: process.execPath, runAsNode: true,
      resolveSession: (id, meta) => ((id ?? meta?.threadId) === "p7-session" ? { id: "p7-session", cwd: root } : null),
      isGroupEnabled: (group) => group === "browser",
      deferredGroups: () => ["browser"],
      logger: { warn() {}, log() {} },
    });
    host.provide("chromeBridge", (session, ctx) => ({
      call: (name, args, options) => service.call(session.id, name, args, { ...options, signal: ctx?.signal ?? null, approve: async () => true }),
    }));
    await host.start();
    const child = spawn(process.execPath, [path.join(root, "electron", "agent-tools-server.mjs")], {
      env: { PATH: process.env.PATH, ELECTRON_RUN_AS_NODE: "1", ...host.launchEnv(), CODE_DESKTOP_AGENT_SESSION: "p7-session" },
      stdio: ["pipe", "pipe", "ignore"],
    });
    const pending = new Map();
    let seq = 0;
    const rl = readline.createInterface({ input: child.stdout });
    rl.on("line", (line) => {
      if (!line.trim()) return;
      const msg = JSON.parse(line);
      if (pending.has(msg.id)) { const p = pending.get(msg.id); pending.delete(msg.id); p.resolve(msg); }
    });
    const rpc = (method, params = {}) => new Promise((resolve, reject) => {
      const id = ++seq;
      const timer = setTimeout(() => { pending.delete(id); reject(new Error(`${method} timed out`)); }, 30_000);
      pending.set(id, { resolve: (m) => { clearTimeout(timer); resolve(m); } });
      child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n");
    });
    try {
      await rpc("initialize", { protocolVersion: "2025-06-18" });
      await rpc("tools/call", { name: "load_tools", arguments: { groups: ["browser"] } });
      const listed = (await rpc("tools/list", {})).result.tools.map((t) => t.name).filter((n) => n.startsWith("chrome_"));
      assert.equal(listed.length, 14, `expected 14 chrome_ tools, got ${listed.length}: ${listed.join(", ")}`);
      const mcpShot = (await rpc("tools/call", { name: "chrome_screenshot", arguments: { tabId, quality: 70 } })).result;
      assert.equal(mcpShot.isError, undefined);
      assert.equal(mcpShot.content[0].type, "image");
      assert.equal(mcpShot.content[0].mimeType, "image/jpeg");
      assert.match(mcpShot.content[1].text, /^Screenshot size: \d+x\d+ \(tab \d+\)$/);
      const mcpText = (await rpc("tools/call", { name: "chrome_get_page_text", arguments: { tabId } })).result;
      assert.match(mcpText.content[0].text, /Example Domain/);
      say(`mcp stdio path → ${listed.length} chrome_ tools loaded · chrome_screenshot image block OK · chrome_get_page_text OK`);
    } finally {
      child.kill();
      host.stop();
      service.close();
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    }
  },

  // A real session (opt-in: `-- session`, it spends one model turn): Codex with the code_desktop server as main.cjs
  // launches it, asked in the user's words to open example.com and tell the title. The model has to find and chain
  // the chrome_ tools by itself; the site card is answered Allow (recorded). Shell commands are declined, so the
  // answer can't come from curl.
  async session({ socketFile }) {
    const codex = require("../electron/codex.cjs");
    const { respondToApproval } = require("../electron/respond-approval.cjs");
    const workspace = path.resolve(root, "..", "workspace");
    fs.mkdirSync(workspace, { recursive: true });
    const approvals = [];
    const service = createChromeBridgeService({ connect: () => ChromeBridgeClient.connect({ file: socketFile }) });
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "ocb-session-"));
    const host = createAgentToolsHost({ toolsDir: path.join(root, "electron", "agent-tools"), tmpRoot, command: process.execPath, runAsNode: true,
      resolveSession: (id, meta) => { const named = id ?? meta?.threadId; return typeof named === "string" && named ? { id: named, cwd: workspace } : null; },
      isGroupEnabled: (group) => group === "browser", logger: { warn() {}, log() {} } });
    host.provide("chromeBridge", (session, ctx) => ({
      call: (name, args) => service.call(session.id, name, args, { signal: ctx?.signal ?? null, approve: async (site) => { approvals.push(site.host); return true; } }),
    }));
    await host.start();
    codex.setAgentToolsLaunch(() => ({ env: host.launchEnv(), codexArgs: host.codexArgs() }));
    const client = new codex.CodexClient({ cwd: workspace });
    const items = [];
    let finish;
    const done = new Promise((resolve, reject) => { finish = { resolve, reject }; });
    const timer = setTimeout(() => finish.reject(new Error("the turn took longer than 4 minutes")), 240_000);
    client.on("event", (event) => {
      if (event.kind === "request") {
        const answer = event.method === "item/permissions/requestApproval" ? { allow: false } : { decision: "decline" };
        const result = respondToApproval(client, { id: event.id, expected: event.bridgeApproval, ...answer });
        if (!result.ok) finish.reject(new Error(`couldn't answer ${event.method}: ${result.error.message}`));
        items.push({ type: "declined", method: event.method });
      }
      if (event.method === "item/completed" && event.params?.item) items.push(event.params.item);
      if (event.method === "turn/completed") finish.resolve(event.params.turn);
    });
    try {
      await client.start();
      // The user's own Codex model (config.toml), unless CHROME_BRIDGE_MODEL names another.
      const model = process.env.CHROME_BRIDGE_MODEL || undefined;
      const identity = host.sessionIdentity();
      const started = await client.request("thread/start", { cwd: workspace, ...(model ? { model } : {}), sandbox: "read-only", approvalPolicy: "on-request", approvalsReviewer: "user", config: host.sessionConfig(identity) });
      host.bindThread(identity, started.thread.id);
      const prompt = "打开 example.com，告诉我标题";
      say(`model ${started.model ?? model ?? "(config default)"} · thread ${started.thread.id}\nuser: ${prompt}`);
      await client.request("turn/start", { threadId: started.thread.id, input: [{ type: "text", text: prompt, text_elements: [] }], effort: "low" });
      const turn = await done;
      const calls = items.filter((item) => item.type === "mcpToolCall");
      for (const item of items) {
        if (item.type === "mcpToolCall") {
          const row = appToolLabel(item, item.status === "failed" ? "failed" : "completed");
          say(`  [${item.server}] ${item.tool} ${JSON.stringify(item.arguments)} → row “${row?.label ?? "?"}${row?.meta ? ` · ${row.meta}` : ""}” (${item.status})`);
        } else if (item.type === "declined") say(`  declined ${item.method}`);
        else if (item.type === "commandExecution") say(`  shell: ${item.command} (${item.status})`);
        else if (item.type === "webSearch") say(`  web search: ${JSON.stringify(item.query ?? item.action ?? "")}`);
      }
      const answer = items.filter((item) => item.type === "agentMessage").map((item) => item.text).join("\n");
      say(`assistant: ${answer}`);
      say(`site approvals: ${approvals.join(", ") || "none"} · turn ${turn.status}${turn.error ? ` · ${JSON.stringify(turn.error).slice(0, 600)}` : ""}`);
      assert.equal(turn.status, "completed");
      assert.ok(calls.some((item) => item.server === "code_desktop" && item.tool === "chrome_navigate" && item.status === "completed"), "the model opened the page with chrome_navigate");
      assert.ok(calls.some((item) => item.server === "code_desktop" && /^chrome_(read_page|find|javascript_tool|tabs_context_mcp)$/.test(item.tool) && item.status === "completed")
        || calls.some((item) => item.tool === "chrome_navigate" && JSON.stringify(item.result ?? "").includes("Example Domain")), "and read the title back through the Chrome tools");
      assert.match(answer, /Example Domain/);
      assert.deepEqual(approvals, ["example.com"], "the site was asked once");
    } finally {
      clearTimeout(timer);
      client.stop?.();
      host.stop();
      service.close();
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    }
  },
};

// ── run ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
const requested = process.argv.slice(2).filter((arg) => /^(p\d|session)$/.test(arg));
// Every phase but `session` (a real model turn), unless named.
const selected = requested.length ? requested : Object.keys(phases).filter((name) => name !== "session");
for (const name of selected) if (!phases[name]) { console.error(`No phase ${name}: ${Object.keys(phases).join(", ")}`); process.exit(2); }

let chrome = null, client = null, server = null, exitCode = 1, chromeErr = "";
const work = fs.mkdtempSync(path.join(os.tmpdir(), "ocb-"));
const profile = path.join(work, "profile");
const sockets = path.join(work, "s");
// Not a top-level await: Electron fires ready only after the ESM entry module has finished evaluating.
app.whenReady().then(run);

async function run() {
  try {
    say(`runtime: electron ${process.versions.electron} (main process) · phases ${selected.join(", ")}`);
    const installed = installNativeHost({ manifestDir: path.join(profile, "NativeMessagingHosts"), launcherPath: path.join(work, "native-host.sh"), socketDir: sockets });
    say(`host manifest: ${installed.manifestPath}`);
    server = await serveFixtures();
    const base = `http://127.0.0.1:${server.address().port}`;

    const binary = findChrome();
    // Headless Chrome can't answer a proxy's sign-in prompt: use the shell's proxy (loopback is never proxied).
    const proxy = process.env.HTTPS_PROXY || process.env.https_proxy || process.env.HTTP_PROXY || process.env.http_proxy || "";
    say(`chrome: ${binary}${proxy ? ` · proxy ${proxy}` : ""}`);
    chrome = spawn(binary, [
      "--headless=new", `--user-data-dir=${profile}`, `--load-extension=${extensionDir}`, `--disable-extensions-except=${extensionDir}`,
      "--no-first-run", "--no-default-browser-check", "--disable-features=DisableLoadExtensionCommandLineSwitch",
      ...(proxy ? [`--proxy-server=${proxy}`] : []), "about:blank",
    ], { stdio: ["ignore", "ignore", "pipe"] });
    chrome.stderr.on("data", (chunk) => { chromeErr = (chromeErr + chunk).slice(-4000); });

    const socket = await until("the native host's socket (Chrome → connectNative → host)", () => listSockets(sockets)[0]);
    say(`host socket: ${socket.file}`);
    client = await ChromeBridgeClient.connect({ file: socket.file, log: process.env.BRIDGE_VERBOSE ? (line) => say(`  [electron] ${line}`) : undefined });
    const status = await until("the extension's hello", async () => { const value = await client.getStatus(); return value.connected ? value : null; });
    assert.equal(status.extension.extensionId, EXTENSION_ID, "the extension's ID is the fixed one");
    assert.equal(status.host.origin, `chrome-extension://${EXTENSION_ID}/`, "Chrome started the host for the bridge extension");
    say(`status: extension ${status.extension.extensionId} v${status.extension.version}, host pid ${status.host.pid}`);

    for (const name of selected) {
      say(`\n── ${name.toUpperCase()} ──`);
      await phases[name]({ client, sockets, base, socketFile: socket.file });
      say(`${name.toUpperCase()} PASS`);
    }
    say(`\nPASS: ${selected.map((name) => name.toUpperCase()).join(", ")} over ${HOST_NAME}.`);
    exitCode = 0;
  } catch (error) {
    say(`FAIL: ${error.stack ?? error.message}`);
    const hostLog = path.join(sockets, "host.log");
    if (fs.existsSync(hostLog)) say(`host log (tail):\n${fs.readFileSync(hostLog, "utf8").split("\n").slice(-30).join("\n")}`);
    if (chromeErr) say(`chrome stderr (tail):\n${chromeErr}`);
  } finally {
    client?.close();
    server?.close();
    if (chrome && chrome.exitCode === null) {
      const exited = new Promise((resolve) => chrome.once("exit", () => resolve(true)));
      chrome.kill("SIGTERM");
      if (!(await Promise.race([exited, wait(3000)]))) { chrome.kill("SIGKILL"); await Promise.race([exited, wait(2000)]); }
    }
    await wait(300);
    if (exitCode === 0) fs.rmSync(work, { recursive: true, force: true });
    else say(`kept ${work} for inspection`);
    app.exit(exitCode);
  }
}
