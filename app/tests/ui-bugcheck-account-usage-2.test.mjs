// ui-bugcheck account-usage-2: the Code composer band's dismissed "Approaching … usage limit" was kept under one key
// for every core and account (the official key is per organization; the host passed none), so dismissing Codex's 5h
// notice also hid Antigravity's and another account's. The key now names the core and account (main.jsx org).
import "./support/official-dom-at-load.mjs";
import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

const app = path.resolve(import.meta.dirname, "..");
let server, Usage, Notices, Store;
const mem = () => { const map = new Map(); return { getItem: (key) => (map.has(key) ? map.get(key) : null), setItem: (key, value) => map.set(key, String(value)), removeItem: (key) => map.delete(key), clear: () => map.clear() }; };
before(async () => {
  const { createServer } = await import("vite"), react = (await import("@vitejs/plugin-react")).default;
  // Server rendering reads getServerSnapshot (null); the renderer reads the client one, which this test needs.
  const clientSnapshot = { name: "client-snapshot", enforce: "pre", transform(code, id) {
    if (!id.endsWith("/src/source-session-notices.jsx")) return null;
    const read = '() => readStorage("localStorage", persistedStorageKey(APPROACHING_KEY))';
    const out = code.replace(`${read}, () => null)`, `${read}, ${read})`);
    if (out === code) throw new Error("the band's dismissal read was not found");
    return out;
  } };
  server = await createServer({ configFile: false, root: app, plugins: [clientSnapshot, react()], server: { middlewareMode: true, hmr: false, ws: false, watch: null }, appType: "custom", logLevel: "error" });
  globalThis.localStorage = mem(); globalThis.sessionStorage = mem();
  Usage = await server.ssrLoadModule("/src/usage-model.mjs");
  Notices = await server.ssrLoadModule("/src/source-session-notices.jsx");
  Store = await server.ssrLoadModule("/src/generated/r3b-settings/persisted-store.mjs");
});
after(() => server?.close());

test("a dismissal holds for its own core and account only", () => {
  const now = Date.UTC(2026, 11, 9, 4, 0), H = 3600;
  const notice = (percent, hours) => Usage.composerUsageNotice({ rateLimits: { limitId: "codex", primary: { usedPercent: percent, windowDurationMins: 300, resetsAt: now / 1000 + hours * H } } }, { core: "Codex", now, locale: "en-US" });
  const shown = (n, org) => /Approaching session usage limit/.test(renderToStaticMarkup(React.createElement(Notices.SourceInlineUsageBand, { notice: n, actions: [], org })));
  const codex = notice(84, 3), other = notice(88, 2), accountB = notice(82, 1);
  // dismissApproaching's write, for Codex signed in as a@example.com.
  Store.writePersisted(Usage.USAGE_APPROACHING_DISMISSED_KEY("codex:a@example.com"), { [codex.window]: { validUntil: codex.validUntil, threshold: codex.threshold } });
  assert.equal(shown(codex, "codex:a@example.com"), false, "the dismissed notice stays dismissed");
  assert.equal(shown(other, "antigravity:"), true, "another core's notice still shows");
  assert.equal(shown(accountB, "codex:b@example.com"), true, "another account's notice still shows");
  // main.jsx hands the org on the notice itself (dismissalOrg), with no prop.
  assert.equal(shown({ ...codex, dismissalOrg: "codex:a@example.com" }), false);
  assert.equal(shown({ ...accountB, dismissalOrg: "codex:b@example.com" }), true);
});

test("main.jsx names the core and account for the band", () => {
  const main = fs.readFileSync(path.join(app, "src/main.jsx"), "utf8");
  assert.match(main, /const usageDismissalOrg = boot\?\.core\?\.engine \? \[boot\.core\.engine, boot\?\.account\?\.account\?\.email \|\| boot\?\.account\?\.account\?\.id \|\| ""\]\.join\(":"\) : undefined;/);
  // The notice carries whose limits it shows (the band's markup stays as w12c-wiring / w14-r7-notices pin it).
  assert.match(main, /return notice \? \{ \.\.\.notice, dismissalOrg: usageDismissalOrg \} : null;\n\s+\}, \[planLimits, boot\?\.core, usageDismissalOrg\]\);/);
  assert.ok(main.includes('<SourceInlineUsageBand key="usage" notice={usageNotice} actions={usageNoticeActions} />'));
});
