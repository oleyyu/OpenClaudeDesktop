// A key pasted under the wrong Key type (core descriptor login.apiKey keyPrefix): a pack core's prefixed keys cannot
// be mixed, so account-operations refuses the mix-up before the core saves it.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { registerCores } from "../electron/core-registry.mjs";
import * as i18n from "../electron/i18n/index.mjs";
const require = createRequire(import.meta.url);
const { createAccountOperations } = require("../electron/account-operations.cjs");
const { validatePack } = require("../electron/extension-packs.cjs");

const PACK_LOGIN = {
  apiKey: [
    { template: "std", label: "Standard API key", keyPrefix: "sk-" },
    { template: "plan-a", label: "Plan A key", keyPrefix: "tp-" },
    { template: "anthropic", label: "Anthropic API key", keyPrefix: "sk-ant-" },
    { template: "openrouter", label: "OpenRouter API key", keyPrefix: "sk-or-" },
  ],
};

test.afterEach(() => registerCores([]));

function fixture(engine = "acme") {
  registerCores([{ id: "acme", name: "Acme", engine: "acme", kind: "bridge", implies: {}, login: PACK_LOGIN }]);
  const calls = [];
  const owner = { serverInfo: { engine }, start: async () => {}, request: async (method, params) => { calls.push({ method, params }); return method === "account/read" ? { account: { type: "apiKey" }, requiresOpenaiAuth: false } : { type: "apiKey" }; } };
  return { calls, service: createAccountOperations({ getClient: () => owner, openExternal: async () => {} }) };
}
const save = (f, apiKey, template) => f.service.start("apiKey", { apiKey, ...(template ? { codeDesktop: { template } } : {}) });

test("a tp- key under the standard option is refused, naming the Plan A option; nothing is saved", async () => {
  const f = fixture();
  await assert.rejects(save(f, "tp-abc123", "std"), /doesn’t fit “Standard API key”.*choose “Plan A key”\.$/);
  assert.equal(f.calls.length, 0);
  assert.equal(f.service.snapshot().phase, "idle");
});

test("an sk- key under a Plan A option names the standard option; Anthropic and OpenRouter keys name theirs", async () => {
  const f = fixture();
  await assert.rejects(save(f, "sk-abc123", "plan-a"), /choose “Standard API key”\.$/);
  await assert.rejects(save(f, "sk-ant-api03-x", "std"), /choose “Anthropic API key”\.$/);
  await assert.rejects(save(f, "sk-or-v1-x", "plan-a"), /choose “OpenRouter API key”\.$/);
  assert.equal(f.calls.length, 0);
});

test("matching keys, and keys of a format no option claims, go to the core as before", async () => {
  const f = fixture();
  await save(f, "tp-abc123", "plan-a");
  await save(f, "sk-abc123", "std");
  await save(f, "sk-ant-api03-x", "anthropic");
  await save(f, "unknown-format", "std");
  assert.deepEqual(f.calls.filter((call) => call.method === "account/login/start").map((call) => call.params.codeDesktop.template), ["plan-a", "std", "anthropic", "std"]);
});

test("the refusal follows the UI language", async () => {
  const before = i18n.getLocale?.() ?? "en";
  try {
    i18n.setLocale("zh-CN");
    await assert.rejects(save(fixture(), "sk-ant-api03-x", "plan-a"), /此密钥不属于.*Anthropic API 密钥/);
  } finally { i18n.setLocale(before); }
});

test("an Extension Pack keeps its key types' placeholders and prefixes (sanitized)", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "cd-keytype-"));
  try {
    fs.mkdirSync(path.join(root, "bridge/bin"), { recursive: true });
    fs.writeFileSync(path.join(root, "bridge/bin/app-server.mjs"), "#!/usr/bin/env node\n");
    fs.writeFileSync(path.join(root, "manifest.json"), JSON.stringify({ format: 1, version: "1.0.0", description: "Acme for OpenClaude Desktop",
      core: { id: "acme", name: "Acme", vendor: "Acme", engine: "acme", kind: "bridge", models: "Acme models", bridge: { script: "bridge/bin/app-server.mjs" },
        agent: { binary: "acme", release: { type: "zip" } }, login: { apiKey: [
          { template: "std", label: "Standard API key", keyPrefix: "sk-", keyPlaceholder: "sk-…" },
          { template: "plan-a", label: "Plan A key", keyPrefix: ["tp-", "bad prefix!", 7] },
          { template: "other", label: "Other", keyPrefix: "", keyPlaceholder: "x".repeat(81) },
        ] } } }));
    assert.deepEqual(validatePack(root).core.login.apiKey, [
      { template: "std", label: "Standard API key", keyPlaceholder: "sk-…", keyPrefix: "sk-" },
      { template: "plan-a", label: "Plan A key", keyPrefix: "tp-" },
      { template: "other", label: "Other" },
    ]);
  } finally { fs.rmSync(root, { recursive: true, force: true }); registerCores([]); }
});
