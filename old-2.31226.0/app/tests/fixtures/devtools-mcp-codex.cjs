// Run by tests/devtools-mcp-codex-integration.test.mjs inside Electron (hidden windows only, no Dock icon, no focus):
// the real Codex binary launched through codex.cjs with the app's chrome-devtools launch (devtools-mcp/launch.cjs:
// setDevtoolsLaunch → `-c mcp_servers.chrome_devtools.*`), a real preview page (preview-service.cjs), and a dummy
// Responses endpoint whose model calls chrome_devtools list_pages once. Fresh HOME / CODEX_HOME / XDG_* under the test
// folder: nothing signs in, nothing reaches the network, ~/.codex is never read or written. Prints one JSON line.
const { app, BrowserWindow, WebContentsView, session, shell, nativeTheme } = require("electron");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const http = require("node:http");

const root = fs.mkdtempSync(path.join(process.env.DEVTOOLS_TEST_TMP || os.tmpdir(), "devtools-codex-"));
app.setPath("userData", path.join(root, "user-data"));
app.dock?.hide();
app.on("window-all-closed", () => {});
BrowserWindow.prototype.show = BrowserWindow.prototype.showInactive;
BrowserWindow.prototype.focus = function () {};
const binary = process.env.CODEX_INTEGRATION_BINARY || path.join(os.homedir(), ".local/bin/codex");

function dummyModel() {
  const requests = [];
  const server = http.createServer((req, res) => {
    let body = "";
    req.on("data", (chunk) => { body += chunk; });
    req.on("end", () => {
      const json = body ? JSON.parse(body) : {};
      const input = JSON.stringify(json.input ?? []);
      const namespace = (json.tools || []).find((tool) => tool.type === "namespace" && tool.name === "mcp__chrome_devtools");
      requests.push({ url: req.url, namespaces: (json.tools || []).filter((tool) => tool.type === "namespace").map((tool) => tool.name), devtoolsTools: namespace ? (namespace.tools || []).map((tool) => tool.name) : null, outputs: input.includes("function_call_output") });
      if (req.method !== "POST" || !req.url.endsWith("/responses")) { res.writeHead(404); res.end("{}"); return; }
      res.writeHead(200, { "content-type": "text/event-stream" });
      const n = requests.length;
      const event = (type, data) => res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`);
      event("response.created", { response: { id: `r${n}`, object: "response", status: "in_progress", output: [] } });
      const item = namespace && !input.includes("function_call_output")
        ? { id: `fc${n}`, type: "function_call", status: "completed", name: "list_pages", namespace: "mcp__chrome_devtools", call_id: `call_${n}`, arguments: "{}" }
        : { id: `m${n}`, type: "message", role: "assistant", status: "completed", content: [{ type: "output_text", text: "done", annotations: [] }] };
      event("response.output_item.added", { output_index: 0, item });
      event("response.output_item.done", { output_index: 0, item });
      event("response.completed", { response: { id: `r${n}`, object: "response", status: "completed", output: [], usage: { input_tokens: 1, output_tokens: 1, total_tokens: 2, input_tokens_details: { cached_tokens: 0 }, output_tokens_details: { reasoning_tokens: 0 } } } });
      res.end();
    });
  });
  return new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve({ server, requests, base: `http://127.0.0.1:${server.address().port}/v1` })));
}

async function main() {
  await app.whenReady();
  const work = path.join(root, "work");
  for (const dir of ["home", "codex", "xdg/config", "xdg/data", "xdg/cache", "xdg/state", "work"]) fs.mkdirSync(path.join(root, dir), { recursive: true });
  Object.assign(process.env, { HOME: path.join(root, "home"), CODEX_HOME: path.join(root, "codex"), XDG_CONFIG_HOME: path.join(root, "xdg/config"), XDG_DATA_HOME: path.join(root, "xdg/data"),
    XDG_CACHE_HOME: path.join(root, "xdg/cache"), XDG_STATE_HOME: path.join(root, "xdg/state"), CODE_DESKTOP_CORE: "codex", CODE_DESKTOP_CORE_SYSTEM_PATHS: "", DUMMY_KEY: "dummy" });
  for (const key of ["CODEX_BINARY", "OPENAI_API_KEY", "OPENAI_BASE_URL"]) delete process.env[key];

  const page = http.createServer((req, res) => { res.writeHead(200, { "content-type": "text/html" }); res.end("<!doctype html><title>Codex devtools fixture</title><p>hi</p>"); });
  await new Promise((resolve) => page.listen(0, "127.0.0.1", resolve));
  const pageUrl = `http://127.0.0.1:${page.address().port}/`;
  const { createPreviewService } = require("../../electron/preview-service.cjs");
  const service = createPreviewService({ electron: { WebContentsView, BrowserWindow, session, shell, nativeTheme }, getSession: (id) => (id === "thread-1" ? { id, cwd: work } : null), spawnEnv: async () => ({}), logger: { warn() {}, info() {} } });
  await service.forSession({ id: "thread-1", cwd: work }, { requestApproval: async () => false }).start({ url: pageUrl });

  // Codex comes from its Extension Pack (core-registry.mjs): registered as an added pack would be.
  require("../../electron/core-registry.mjs").registerCores([require("../../electron/cores/codex.mjs").default]);
  const { CodexClient, setCoreChoice, setCodexLaunch, setDevtoolsLaunch } = require("../../electron/codex.cjs");
  const { createDevtoolsMcp } = require("../../electron/devtools-mcp/index.cjs");
  const devtools = createDevtoolsMcp({ previewService: service, logger: { warn() {} } });
  const { server, requests, base } = await dummyModel();
  setCoreChoice({ core: "codex", agents: { codex: { path: binary } } });
  setCodexLaunch({ args: ["-c", 'model_provider="dummy"', "-c", `model_providers.dummy={name="dummy",base_url="${base}",wire_api="responses",env_key="DUMMY_KEY"}`, "-c", 'model="dummy-model"'], env: {} });
  setDevtoolsLaunch(async () => { await devtools.start(); return { env: devtools.launchEnv(), codexArgs: devtools.codexArgs() }; });
  const client = new CodexClient({ serverCwd: work, initializeTimeout: 30000, shellProxy: () => ({}) });
  const results = {};
  try {
    await client.start();
    results.spawnArgs = client.child.spawnargs.filter((arg) => arg.startsWith("mcp_servers.chrome_devtools.") || arg.startsWith("shell_environment_policy.set.CODE_DESKTOP_DEVTOOLS")).map((arg) => arg.replace(/[0-9a-f]{64}/, "<token>"));
    const started = await client.request("thread/start", { cwd: work, approvalPolicy: "on-request", sandbox: "workspace-write" });
    const threadId = started.thread.id;
    let status = null;
    for (let i = 0; i < 80; i++) {
      status = (await client.request("mcpServerStatus/list", { threadId })).data.find((entry) => entry.name === "chrome_devtools");
      if (status?.runtimeStatus === "connected" && Object.keys(status.tools ?? {}).length) break;
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
    results.status = { name: status?.name, runtimeStatus: status?.runtimeStatus, tools: Object.keys(status?.tools ?? {}) };
    const direct = await client.request("mcpServer/tool/call", { threadId, server: "chrome_devtools", tool: "list_pages", arguments: {} });
    results.direct = (direct.content ?? []).map((part) => part.text).join("\n");
    const items = [], serverRequests = [];
    client.on("event", (event) => {
      if (event.method === "item/completed" && event.params?.item?.type === "mcpToolCall") items.push(event.params.item);
      if (event.kind !== "notification" && event.method) serverRequests.push(event.method);
    });
    const done = new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("turn/completed did not arrive")), 90000);
      client.on("event", (event) => { if (event.method === "turn/completed" && event.params?.threadId === threadId) { clearTimeout(timer); resolve(event.params); } });
    });
    await client.request("turn/start", { threadId, input: [{ type: "text", text: "list the preview pages", text_elements: [] }] });
    const completed = await done;
    results.turnStatus = completed.turn?.status;
    results.items = items.map((item) => ({ server: item.server, tool: item.tool, status: item.status, text: (item.result?.content ?? []).map((part) => part.text).join("\n") }));
    results.serverRequests = serverRequests;
    results.requests = requests.map((request) => ({ namespaces: request.namespaces, devtoolsTools: request.devtoolsTools?.length ?? null, outputs: request.outputs }));
  } catch (error) {
    results.error = String(error?.stack ?? error);
  }
  await client.stopAndWait().catch(() => {});
  setDevtoolsLaunch(null); setCodexLaunch(null); setCoreChoice({});
  await devtools.stop();
  await service.dispose({ graceMs: 200 });
  server.close(); page.close();
  try { fs.rmSync(root, { recursive: true, force: true }); } catch { /* best effort */ }
  process.stdout.write(JSON.stringify({ ok: !results.error, results }) + "\n");
  app.exit(0);
}
main().catch((error) => { process.stdout.write(JSON.stringify({ ok: false, error: String(error?.stack ?? error) }) + "\n"); app.exit(1); });
