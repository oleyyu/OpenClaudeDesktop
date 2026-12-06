// Run by tests/devtools-mcp-electron.test.mjs inside Electron (hidden windows only, no Dock icon, no focus): the real
// preview-service.cjs page and the bundled chrome-devtools-mcp 1.13.0 (harness/node_modules, started as the app starts
// it: the app's binary as Node) connected to devtools-mcp/cdp-proxy.cjs over MCP stdio. Prints one JSON line.
const { app, BrowserWindow, WebContentsView, session, shell, nativeTheme } = require("electron");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const http = require("node:http");
const readline = require("node:readline");
const { spawn } = require("node:child_process");

const root = fs.mkdtempSync(path.join(process.env.DEVTOOLS_TEST_TMP || os.tmpdir(), "devtools-mcp-electron-"));
app.setPath("userData", path.join(root, "user-data"));
app.dock?.hide();
app.on("window-all-closed", () => {});
// Quiet: nothing this fixture opens may come forward or take focus.
BrowserWindow.prototype.show = BrowserWindow.prototype.showInactive;
BrowserWindow.prototype.focus = function () {};
const work = path.join(root, "work");
fs.mkdirSync(work, { recursive: true });

// The fixture page: a console.error at load (from a source-mapped script), a fetch, and a button.
const PAGE = `<!doctype html><title>DevTools fixture</title><main><h1>DevTools fixture</h1>
<button id=go onclick="document.getElementById('out').textContent = 'clicked ' + (++window.clicks); console.log('button clicked')">Press me</button>
<p id=out>not yet</p></main><script src="/app.js"></script>`;
const APP_JS = `window.clicks = 0;\nfunction boot() {\n  console.error("fixture boot error");\n  fetch("/api/data?x=1").then((r) => r.json()).then((d) => { document.title = "DevTools fixture " + d.answer; });\n}\nboot();\n//# sourceMappingURL=/app.js.map\n`;
const APP_MAP = JSON.stringify({ version: 3, file: "app.js", sources: ["src/original.ts"], sourcesContent: ["window.clicks = 0;\nfunction boot(): void {\n  console.error('fixture boot error');\n  fetch('/api/data?x=1');\n}\nboot();\n"], names: [], mappings: "AAAA;AACA;AACE;AACA;AACF;AACA" });

async function main() {
  await app.whenReady();
  const server = http.createServer((req, res) => {
    if (req.url.startsWith("/api/data")) { res.writeHead(200, { "content-type": "application/json" }); res.end(JSON.stringify({ answer: 42, secret: "body-visible" })); return; }
    if (req.url === "/app.js") { res.writeHead(200, { "content-type": "text/javascript" }); res.end(APP_JS); return; }
    if (req.url === "/app.js.map") { res.writeHead(200, { "content-type": "application/json" }); res.end(APP_MAP); return; }
    res.writeHead(200, { "content-type": "text/html" }); res.end(PAGE);
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const pageUrl = `http://127.0.0.1:${server.address().port}/`;

  const { createPreviewService } = require("../../electron/preview-service.cjs");
  const { createDevtoolsMcp } = require("../../electron/devtools-mcp/index.cjs");
  const sessions = { "thread-1": { id: "thread-1", cwd: work } };
  const service = createPreviewService({ electron: { WebContentsView, BrowserWindow, session, shell, nativeTheme }, getSession: (id) => sessions[id] ?? null,
    spawnEnv: async () => ({ ...process.env }), logger: { warn() {}, info() {} } });
  const results = { failures: [] };
  // The host as the app gives it, recording the commands the page's debugger refused (to see what puppeteer needs).
  const real = service.devtools;
  const sent = [];
  const host = { ...real, send: (id, method, params, child) => { sent.push(method); return real.send(id, method, params, child).catch((error) => { results.failures.push(`${method}: ${error.message}`); throw error; }); } };
  const devtools = createDevtoolsMcp({ previewService: { devtools: host }, logger: { warn: (m) => results.failures.push(m) } });

  // The preview opens the page as the agent's navigate would, and the app's own window exists too (it must not show up).
  const appWindow = new BrowserWindow({ show: false, webPreferences: { sandbox: true } });
  await appWindow.loadURL("data:text/html,<title>APP MAIN WINDOW</title>");
  const tools = service.forSession({ id: "thread-1", cwd: work }, { requestApproval: async () => false });
  await tools.start({ url: pageUrl });
  await new Promise((r) => setTimeout(r, 500));
  results.previewConsoleBefore = service._previews.get("thread-1").console.map((e) => `${e.level}:${e.text}`);

  await devtools.start();
  const definition = devtools.serverDefinition();
  results.definition = { command: definition.command, args: definition.args.map((a) => a.replace(/[0-9a-f]{64}/, "<token>")), env: definition.env };
  results.codexArgs = devtools.codexArgs().map((a) => a.replace(/[0-9a-f]{64}/, "<token>"));

  // A wrong token is refused before any WebSocket upgrade.
  results.badToken = await new Promise((resolve) => {
    const url = new URL(devtools.endpoint.wsEndpoint);
    const req = http.request({ host: "127.0.0.1", port: url.port, path: "/devtools/browser/" + "0".repeat(64), headers: { Connection: "Upgrade", Upgrade: "websocket", "Sec-WebSocket-Key": "dGhlIHNhbXBsZSBub25jZQ==", "Sec-WebSocket-Version": "13" } });
    req.on("upgrade", () => resolve("upgraded")); req.on("response", (res) => resolve(res.statusCode)); req.on("error", (e) => resolve(e.message)); req.end();
  });

  const child = spawn(definition.command, definition.args, { env: { PATH: process.env.PATH, HOME: process.env.HOME, TMPDIR: os.tmpdir(), ...definition.env }, stdio: ["pipe", "pipe", "pipe"] });
  let stderr = "";
  child.stderr.on("data", (d) => { stderr += d; });
  const pending = new Map();
  let seq = 0;
  readline.createInterface({ input: child.stdout }).on("line", (line) => { let m; try { m = JSON.parse(line); } catch { return; } if (pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
  const rpc = (method, params, timeout = 60000) => new Promise((resolve, reject) => { const id = ++seq; const timer = setTimeout(() => reject(new Error(`${method} timed out; stderr: ${stderr.slice(-1500)}`)), timeout); pending.set(id, (m) => { clearTimeout(timer); resolve(m); }); child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n"); });
  const text = (reply) => (reply.result?.content ?? []).filter((p) => p.type === "text").map((p) => p.text).join("\n") || JSON.stringify(reply.error ?? reply.result);
  const call = async (name, args = {}) => { const reply = await rpc("tools/call", { name, arguments: args }, 120000); return { isError: !!reply.result?.isError || !!reply.error, text: text(reply), content: reply.result?.content ?? [] }; };
  const ran = {};
  const run = async (name, args) => { const r = await call(name, args); ran[name] = r.isError ? `ERROR: ${r.text.slice(0, 400)}` : "ok"; return r; };
  try {
    await rpc("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "devtools-fixture", version: "1" } });
    child.stdin.write(JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) + "\n");
    const listed = (await rpc("tools/list", {})).result.tools;
    results.tools = listed.map((t) => t.name);
    results.schemas = Object.fromEntries(listed.filter((t) => ["list_pages", "take_snapshot", "click", "evaluate_script", "get_network_request", "performance_start_trace"].includes(t.name)).map((t) => [t.name, Object.keys(t.inputSchema?.properties ?? {})]));
    results.listPages = (await run("list_pages")).text;
    const pageId = Number(/(\d+): .*127\.0\.0\.1/.exec(results.listPages)?.[1] ?? 1);
    const withPage = (args = {}) => (results.schemas.take_snapshot?.includes("pageId") ? { pageId, ...args } : args);
    results.select = (await run("select_page", { pageId })).text;
    // What happened before the server connected isn't recorded (as in Chrome): reload, then read.
    results.reload = (await run("navigate_page", withPage({ type: "reload" }))).text;
    results.snapshot = (await run("take_snapshot", withPage())).text;
    results.console = (await run("list_console_messages", withPage())).text;
    const consoleId = /msgid=(\d+)[^\n]*fixture boot error/.exec(results.console)?.[1];
    if (consoleId) results.consoleDetail = (await run("get_console_message", withPage({ msgid: Number(consoleId) }))).text;
    results.network = (await run("list_network_requests", withPage())).text;
    const reqid = /reqid=(\d+)[^\n]*\/api\/data/.exec(results.network)?.[1];
    results.networkDetail = reqid ? (await run("get_network_request", withPage({ reqid: Number(reqid) }))).text : "no reqid found";
    results.evaluate = (await run("evaluate_script", withPage({ function: "() => ({ title: document.title, clicks: window.clicks })" }))).text;
    const uid = /uid=(\S+) button "Press me"/.exec(results.snapshot)?.[1];
    results.click = uid ? (await run("click", withPage({ uid }))).text : "no uid found";
    results.afterClick = (await run("evaluate_script", withPage({ function: "() => document.getElementById('out').textContent" }))).text;
    results.traceStart = (await run("performance_start_trace", withPage({ reload: false, autoStop: false }))).text;
    await new Promise((r) => setTimeout(r, 800));
    results.traceStop = (await run("performance_stop_trace", withPage())).text.slice(0, 1500);
    // An outside site follows the preview's approval (declined here); a new page is a new preview tab.
    results.outside = await call("navigate_page", withPage({ type: "url", url: "https://example.com/" }));
    results.newPage = (await run("new_page", { url: pageUrl + "?second" })).text;
    results.tabsAfterNew = service.snapshot("thread-1").tabs?.length ?? null;
    const second = Number(/(\d+): [^\n]*\?second/.exec(results.newPage)?.[1] ?? 0);
    results.closePage = second ? (await run("close_page", { pageId: second })).text : "no second page";
    results.tabsAfterClose = service.snapshot("thread-1").tabs?.length ?? null;
    results.resize = (await run("resize_page", withPage({ width: 600, height: 500 }))).text;
    results.ran = ran;
  } catch (error) {
    results.error = String(error?.stack ?? error);
    results.ran = ran;
  }
  results.stderr = stderr.slice(-3000);
  results.previewConsoleAfter = service._previews.get("thread-1").console.map((e) => `${e.level}:${e.text}`);
  const sentBeforeExit = sent.length;
  child.kill();
  await new Promise((r) => setTimeout(r, 800));
  results.afterExit = { clients: devtools.proxy?.clientCount ?? 0, openPages: 0, resets: sent.slice(sentBeforeExit) };
  results.emulationAfterExit = await service._previews.get("thread-1").view.webContents.executeJavaScript("innerWidth + 'x' + innerHeight");
  await devtools.stop();
  await service.dispose({ graceMs: 200 });
  appWindow.destroy();
  server.close();
  process.stdout.write(JSON.stringify({ ok: !results.error, results }) + "\n");
  app.exit(0);
}
main().catch((error) => { process.stdout.write(JSON.stringify({ ok: false, error: String(error?.stack ?? error) }) + "\n"); app.exit(1); });
