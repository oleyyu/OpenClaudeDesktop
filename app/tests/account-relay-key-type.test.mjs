// Settings › Account on a core that reads Settings › Models' custom providers (capabilities.customProviders: OpenCode,
// MiMo): the key type select also offers "Third-party relay" — protocol, endpoint, model ids and the relay's key, saved
// as the same custom provider Settings › Models adds (model-settings.cjs provider-save), its id from the endpoint's host.
// Saved relays (account/read auth "settings") are listed there with Remove (provider-remove); either asks for a core restart.
import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";
import { relayProvider, RELAY_TEMPLATE } from "../src/account-settings-model.mjs";
import { validateProvider } from "../electron/prefs/model-settings.mjs";

test("a relay's provider: id from the host, unique, never the reserved deepseek; model ids split on commas and spaces", () => {
  const provider = relayProvider({ api: "openai-completions", baseURL: " https://api.refuseless.com/v1 ", models: "gpt-5, claude-opus-5\nqwen3，gpt-5" }, ["refuseless"]);
  assert.deepEqual(provider, { route: "refuseless-2", displayName: "api.refuseless.com", api: "openai-completions", baseURL: "https://api.refuseless.com/v1", models: ["gpt-5", "claude-opus-5", "qwen3"] });
  assert.deepEqual(validateProvider(provider), provider, "what Settings › Models would save");
  assert.equal(relayProvider({ api: "anthropic-messages", baseURL: "https://apitiantian.com/v1", models: "m" }).route, "apitiantian");
  assert.equal(relayProvider({ api: "anthropic-messages", baseURL: "https://api.deepseek.com", models: "m" }).route, "deepseek-relay");
  assert.equal(relayProvider({ api: "openai-completions", baseURL: "http://127.0.0.1:8080/v1", models: "m" }).route, "127-0-0-1");
  assert.equal(relayProvider({ api: "openai-completions", baseURL: "https://x.io", models: "m" }, ["x", "x-2"]).route, "x-3");
  for (const baseURL of ["", "api.example.com", "ftp://example.com"]) assert.throws(() => relayProvider({ api: "openai-completions", baseURL, models: "m" }), /endpoint URL/, baseURL);
  assert.throws(() => validateProvider(relayProvider({ api: "openai-completions", baseURL: "https://a.example.com", models: " , " })), /at least one model/);
});

const root = path.resolve(import.meta.dirname, "..");
let server, M, Kit;
before(async () => {
  server = await createServer({ configFile: false, root, plugins: [react()], server: { middlewareMode: true, hmr: false, watch: null }, appType: "custom", logLevel: "error" });
  M = await server.ssrLoadModule("/src/source-account-settings.jsx");
  Kit = await server.ssrLoadModule("/src/source-settings-kit.jsx");
});
after(() => server?.close());

const noBackend = () => { throw Error("SSR may not call the backend"); };
const OPENCODE = { engine: "opencode", capabilities: { customProviders: true } };
function render(props) {
  let rows;
  function Probe() {
    rows = M.useAccountSettings({ connected: true, busy: false, onLogin: noBackend, onAccountAction: noBackend, onRefreshAccount: noBackend, onOpenExternal: noBackend, onModelSettings: noBackend, onReconnect: noBackend, ...props });
    return React.createElement(Kit.SettingsGroup, { title: "Account", rows });
  }
  return { html: renderToStaticMarkup(React.createElement(Probe)), rows };
}
/** Every React element under a node, depth first. */
function* elements(node) {
  if (Array.isArray(node)) { for (const child of node) yield* elements(child); return; }
  if (!node || typeof node !== "object" || !node.props) return;
  yield node;
  yield* elements(node.props.children);
}
const keyTypes = (rows) => {
  const row = rows.find((entry) => entry.id === "apikey");
  const select = [...elements(row.below)].find((element) => element.props.label === "Key type");
  return select.props.items.map((item) => item.value);
};
const rowHtml = (html, id) => html.split('data-setting-id="').find((part) => part.startsWith(`${id}"`)) ?? "";

test("the key type select ends with Third-party relay only where the core reads custom providers and the page can save one", () => {
  const signedOut = { account: null, requiresOpenaiAuth: false, opencode: { providers: [], canSignOut: false } };
  const types = keyTypes(render({ engine: OPENCODE, snapshot: signedOut }).rows);
  assert.equal(types.at(-1), RELAY_TEMPLATE);
  assert.equal(types[0], "anthropic", "the vendor keys stay first; the relay is never the default");
  assert.ok(!keyTypes(render({ engine: "opencode", snapshot: signedOut }).rows).includes(RELAY_TEMPLATE), "no customProviders capability reported");
  assert.ok(!keyTypes(render({ engine: OPENCODE, snapshot: signedOut, onModelSettings: undefined }).rows).includes(RELAY_TEMPLATE), "no way to save it");
});

test("a saved relay (a Settings › Models provider) is a row with Remove, which only asks first", () => {
  const snapshot = { account: { type: "apiKey" }, requiresOpenaiAuth: false, opencode: { providers: [{ id: "refuseless", name: "api.refuseless.com", auth: "settings", removable: false }], canSignOut: false } };
  const { html, rows } = render({ engine: OPENCODE, snapshot });
  assert.deepEqual(rows.map((row) => row.id).slice(-2), ["relay-refuseless", "apikey"]);
  assert.match(rowHtml(html, "relay-refuseless"), /api\.refuseless\.com.*Third-party relay · also in Settings › Models.*>Remove</s);
  assert.match(rowHtml(html, "account"), /Not signed in · using api\.refuseless\.com/);
  const remove = [...elements(rows.find((row) => row.id === "relay-refuseless").control)].find((element) => element.props.onClick);
  assert.doesNotThrow(() => { try { remove.props.onClick({ currentTarget: null }); } catch (error) { if (/SSR may not call/.test(error.message)) throw error; } }, "Remove opens the confirmation; nothing is removed yet");
  assert.ok(!render({ engine: "opencode", snapshot }).rows.some((row) => row.id === "relay-refuseless"), "a core without customProviders lists none");
});
