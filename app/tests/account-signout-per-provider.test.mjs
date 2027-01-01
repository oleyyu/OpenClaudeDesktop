// Settings › Account on OpenCode: every sign-in (ChatGPT, Claude through Claude Code, GitHub Copilot…) and saved API key
// shows whether it is signed in and signs out on its own row (account/logout codeDesktop.provider). A Settings › Models
// provider keeps an account the core reports (chats need no sign-in) but is nothing to sign out of: the account row
// says Not signed in and offers no Sign out, nor does the sidebar's account menu. Before this, a user with a Settings ›
// Models provider who signed out saw "Signed in with an API key" and a Sign out that only refused.
import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";
import { accountMenuSignOut, bridgeSignIns, removableSignIn } from "../src/account-settings-model.mjs";

const root = path.resolve(import.meta.dirname, "..");
let server, M, Kit;
before(async () => {
  server = await createServer({ configFile: false, root, plugins: [react()], server: { middlewareMode: true, hmr: false, watch: null }, appType: "custom", logLevel: "error" });
  M = await server.ssrLoadModule("/src/source-account-settings.jsx");
  Kit = await server.ssrLoadModule("/src/source-settings-kit.jsx");
});
after(() => server?.close());

const noBackend = () => { throw Error("SSR may not call the backend"); };
function render(snapshot, { busy = false } = {}) {
  let rows;
  function Probe() {
    rows = M.useAccountSettings({ snapshot, engine: "opencode", connected: true, busy, onLogin: noBackend, onAccountAction: noBackend, onRefreshAccount: noBackend, onOpenExternal: noBackend });
    return React.createElement(Kit.SettingsGroup, { title: "Account", rows });
  }
  return { html: renderToStaticMarkup(React.createElement(Probe)), rows };
}
const rowHtml = (html, id) => html.split('data-setting-id="').find((part) => part.startsWith(`${id}"`)) ?? "";
const buttons = (html, id) => [...rowHtml(html, id).matchAll(/<button[^>]*>((?:<[^>]*>)*)([^<]+)/g)].map((match) => match[2].trim());
const RELAY = { id: "relay", name: "Relay", auth: "settings", removable: false };
const opencode = (providers, extra = {}) => ({ account: { type: "chatgpt", planType: "ChatGPT Pro/Plus" }, requiresOpenaiAuth: false, opencode: { providers, canSignOut: providers.some((entry) => entry.removable), ...extra } });

test("signed in to ChatGPT, Claude and a DeepSeek key: each row says so and signs out on its own", () => {
  const snapshot = opencode([
    { id: "openai", name: "OpenAI", auth: "oauth", removable: true },
    { id: "claude-agent", name: "Claude Agent", auth: "external", removable: true, email: "me@example.com", plan: "max" },
    { id: "deepseek", name: "DeepSeek", auth: "api", removable: true },
    RELAY,
  ]);
  const { html, rows } = render(snapshot);
  assert.deepEqual(rows.map((row) => row.id), ["account", "plan", "signin-openai", "signin-poe", "signin-claude-agent", "device-github-copilot", "device-xai", "savedkey-deepseek", "apikey"]);
  assert.deepEqual(buttons(html, "account"), ["Refresh", "Sign out"], "everything at once still works");
  assert.match(rowHtml(html, "signin-openai"), /Signed in</);
  assert.deepEqual(buttons(html, "signin-openai"), ["Sign out"], "signed in: no Sign in (nor device code) beside it");
  assert.match(rowHtml(html, "signin-claude-agent"), /Signed in as me@example\.com \(Max\)/);
  assert.deepEqual(buttons(html, "signin-claude-agent"), ["Sign out"]);
  assert.deepEqual(buttons(html, "signin-poe"), ["Sign in"], "a sign-in not made stays a Sign in");
  assert.match(rowHtml(html, "savedkey-deepseek"), /DeepSeek API key.*Saved in OpenCode/s);
  assert.match(rowHtml(html, "savedkey-deepseek"), /data-brand="deepseek"/);
  assert.deepEqual(buttons(html, "savedkey-deepseek"), ["Remove key"]);
});

test("a running response doesn't lock sign-out: every Sign out and Remove key stays enabled", () => {
  const snapshot = opencode([{ id: "openai", name: "OpenAI", auth: "oauth", removable: true }, { id: "deepseek", name: "DeepSeek", auth: "api", removable: true }]);
  const { html } = render(snapshot, { busy: true });
  for (const [id, label] of [["account", "Sign out"], ["signin-openai", "Sign out"], ["savedkey-deepseek", "Remove key"]]) {
    const button = [...rowHtml(html, id).matchAll(/<button[^>]*>.*?<\/button>/gs)].map((match) => match[0]).find((text) => text.includes(label));
    assert.ok(button, `${id} offers ${label}`);
    assert.doesNotMatch(button, /\sdisabled(=|\s|>)|aria-disabled="true"|data-disabled/, `${id}: ${label} is enabled`);
  }
});

test("a key under a browser sign-in's provider id (an OpenAI API key) is a saved key, not ChatGPT signed in; a TUI sign-in no row offers gets one", () => {
  const { html, rows } = render(opencode([{ id: "openai", name: "OpenAI", auth: "api", removable: true }, { id: "anthropic", name: "Anthropic", auth: "oauth", removable: true }]));
  assert.deepEqual(buttons(html, "signin-openai").filter((label) => label !== "Use device code"), ["Sign in"]);
  assert.match(rowHtml(html, "savedkey-openai"), /OpenAI API key/);
  assert.deepEqual(buttons(html, "savedkey-openai"), ["Remove key"]);
  assert.ok(rows.some((row) => row.id === "signedin-anthropic"));
  assert.deepEqual(buttons(html, "signedin-anthropic"), ["Sign out"]);
});

test("Claude Code connected but signed out: Sign out and Sign in again, both", () => {
  const { html } = render(opencode([{ id: "claude-agent", name: "Claude Agent", auth: "external", removable: true, needsAuth: true, signInReason: "signedOut" }]));
  assert.deepEqual(buttons(html, "signin-claude-agent"), ["Sign out", "Sign in again"]);
});

test("only a Settings › Models provider left (after signing out): Not signed in, and no Sign out anywhere", () => {
  const snapshot = { account: { type: "apiKey" }, requiresOpenaiAuth: false, opencode: { providers: [RELAY], canSignOut: false } };
  const { html } = render(snapshot);
  assert.match(rowHtml(html, "account"), /Not signed in · using Relay/);
  assert.doesNotMatch(html, /Signed in with an API key/);
  assert.deepEqual(buttons(html, "account"), ["Refresh"]);
  assert.doesNotMatch(html, />Sign out</);
  assert.equal(accountMenuSignOut(snapshot, { engine: "opencode", connected: true }), false);
  // Something removable: the sidebar menu's Sign out comes back.
  assert.equal(accountMenuSignOut(opencode([{ id: "openai", auth: "oauth", removable: true }, RELAY]), { engine: "opencode", connected: true }), true);
  // A core that reports no providers keeps its old behaviour.
  assert.equal(accountMenuSignOut({ account: { type: "apiKey" } }, { engine: "opencode", connected: true }), true);
});

test("bridgeSignIns reads the flavor's providers, never the account or ACP codeDesktop", () => {
  assert.equal(bridgeSignIns(null), null);
  assert.equal(bridgeSignIns({ account: { type: "apiKey" }, codeDesktop: { providers: [{ id: "x" }] } }), null);
  const signIns = bridgeSignIns({ account: null, mimo: { providers: [{ id: "a", removable: true }, null, { id: "" }, { id: "b" }] } });
  assert.deepEqual(signIns.providers.map((entry) => entry.id), ["a", "b"]);
  assert.equal(signIns.canSignOut, true, "derived when the core doesn't say");
  assert.equal(removableSignIn(signIns, "a").id, "a");
  assert.equal(removableSignIn(signIns, "b"), null);
  assert.equal(removableSignIn(null, "a"), null);
});
