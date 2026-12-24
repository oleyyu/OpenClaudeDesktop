"use strict";
// Settings › Connection: custom provider gateway profiles (main-process side).
//
// Profiles live in <userData>/gateway-profiles.json:
//   { activeId, profiles: [{ id, name, baseUrl, credentialKind, apiKey, authScheme, artifactOrigin,
//     headers: [{ name, value }], streamIdleTimeout, gatewayManagedClaudeCode, serverSideAutoModeChecks,
//     oneMillionContext, startWithDefaultModel, showEstimatedCost, modelCatalogMetadata, defaultEffort,
//     models: [{ id, name }] }] }
// The API key is stored base64-obfuscated ("b64:…") so the file never carries the plaintext, and it is only
// ever returned to the app's own renderer (so the eye toggle on the Connection page can reveal a saved key).
//
// Ops (desktop:call "gateway-profiles"):
//   read              → { activeId, profiles, file, exportPath }
//   save   { id?, patch } → update a profile (default: the active one); the base URL must be a valid http(s) URL
//   create { name?, baseUrl? } → a new profile, made active
//   duplicate { id, name? } → copy a profile, made active
//   rename { id, name }
//   remove { id }      → the last remaining profile cannot be removed
//   set-active { id }
//   test-connection { id? } → GET the base URL (5 s timeout); never throws on a network error
//   export { }         → write <userData>/gateway-profiles-export.json and show it in the file manager
//   import { }         → pick a JSON export, merge its profiles
//   reveal             → show gateway-profiles.json in the file manager
const fs = require("node:fs");
const path = require("node:path");
const { randomUUID } = require("node:crypto");

const FILE_NAME = "gateway-profiles.json";
const EXPORT_NAME = "gateway-profiles-export.json";
const DEFAULT_NAME = "Default";
const DEFAULT_BASE_URL = "https://api.xingchiapi.com";
const AUTH_SCHEMES = Object.freeze(["bearer", "x-api-key"]);
const CREDENTIAL_KINDS = Object.freeze(["static-api-key"]);
const EFFORTS = Object.freeze(["", "Low", "Medium", "High", "Extra", "Max"]);
const MAX_TEXT = 2048;
const MAX_PROFILES = 32;
const MAX_HEADERS = 32;
const MAX_MODELS = 200;
const TEST_TIMEOUT_MS = 5000;

const text = (value, max = MAX_TEXT) => (typeof value === "string" ? value.trim().slice(0, max) : "");
const bool = (value, fallback = false) => (typeof value === "boolean" ? value : fallback);
const clampInt = (value, min, max, fallback) => {
  const n = Number(value);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : fallback;
};

// The API key at rest: base64 with a "b64:" marker. Not encryption; it keeps the plaintext out of the file.
const encodeKey = (value) => (value ? "b64:" + Buffer.from(value, "utf8").toString("base64") : "");
const decodeKey = (value) => {
  const raw = typeof value === "string" ? value : "";
  if (!raw.startsWith("b64:")) return raw;
  try { return Buffer.from(raw.slice(4), "base64").toString("utf8"); } catch { return ""; }
};

/** Why a base URL is not acceptable, or "" when it is. */
function baseUrlError(value) {
  const raw = text(value, 512);
  if (!raw) return "Enter the gateway base URL.";
  try {
    const url = new URL(raw);
    if (url.protocol !== "http:" && url.protocol !== "https:") return "The gateway base URL must start with http:// or https://.";
  } catch {
    return "Enter a valid gateway base URL.";
  }
  return "";
}

function normalizeHeader(input) {
  const name = text(input?.name, 128).replace(/[^!#$%&'*+\-.^_`|~0-9A-Za-z]/g, "");
  const value = text(input?.value, 1024);
  return { name, value };
}

function normalizeModel(input) {
  return { id: text(input?.id, 200), name: text(input?.name, 200) };
}

function normalizeProfile(input = {}, index = 0) {
  const name = text(input.name, 80) || (index === 0 ? DEFAULT_NAME : "Configuration " + (index + 1));
  const baseUrl = text(input.baseUrl, 512) || DEFAULT_BASE_URL;
  const headers = (Array.isArray(input.headers) ? input.headers : []).map(normalizeHeader).filter((h) => h.name || h.value).slice(0, MAX_HEADERS);
  const models = (Array.isArray(input.models) ? input.models : []).map(normalizeModel).filter((m) => m.id).slice(0, MAX_MODELS);
  return {
    id: text(input.id, 64) || randomUUID(),
    name,
    baseUrl,
    credentialKind: CREDENTIAL_KINDS.includes(input.credentialKind) ? input.credentialKind : CREDENTIAL_KINDS[0],
    apiKey: text(input.apiKey, 4096),
    authScheme: AUTH_SCHEMES.includes(input.authScheme) ? input.authScheme : AUTH_SCHEMES[0],
    artifactOrigin: text(input.artifactOrigin, 512),
    headers,
    streamIdleTimeout: clampInt(input.streamIdleTimeout, 1, 3600, 300),
    gatewayManagedClaudeCode: bool(input.gatewayManagedClaudeCode, false),
    serverSideAutoModeChecks: bool(input.serverSideAutoModeChecks, true),
    oneMillionContext: bool(input.oneMillionContext, false),
    startWithDefaultModel: bool(input.startWithDefaultModel, false),
    showEstimatedCost: bool(input.showEstimatedCost, false),
    modelCatalogMetadata: bool(input.modelCatalogMetadata, true),
    defaultEffort: EFFORTS.includes(input.defaultEffort) ? input.defaultEffort : "",
    models,
  };
}

function seedState() {
  const first = normalizeProfile({ name: DEFAULT_NAME, baseUrl: DEFAULT_BASE_URL }, 0);
  return { activeId: first.id, profiles: [first] };
}

function normalizeState(input) {
  const profiles = (Array.isArray(input?.profiles) ? input.profiles : []).map(normalizeProfile).slice(0, MAX_PROFILES);
  if (!profiles.length) return seedState();
  const ids = new Set(profiles.map((profile) => profile.id));
  const activeId = ids.has(input?.activeId) ? input.activeId : profiles[0].id;
  return { activeId, profiles };
}

function uniqueName(profiles, wanted, fallback) {
  const base = text(wanted, 80) || fallback;
  const taken = new Set(profiles.map((profile) => profile.name.toLowerCase()));
  if (!taken.has(base.toLowerCase())) return base;
  for (let n = 2; n < 1000; n++) {
    const next = `${base} ${n}`;
    if (!taken.has(next.toLowerCase())) return next;
  }
  return `${base} ${Date.now().toString(36)}`;
}

function createGatewayProfiles({ app, shell, dialog, getWindow = () => undefined, fetchImpl = globalThis.fetch, log = console, timeoutMs = TEST_TIMEOUT_MS }) {
  const file = () => path.join(app.getPath("userData"), FILE_NAME);
  const exportFile = () => path.join(app.getPath("userData"), EXPORT_NAME);

  const serialize = (state) => JSON.stringify({
    activeId: state.activeId,
    profiles: state.profiles.map((profile) => ({ ...profile, apiKey: encodeKey(profile.apiKey) })),
  }, null, 2) + "\n";

  function readStored() {
    const target = file();
    try {
      const raw = fs.readFileSync(target, "utf8");
      const parsed = JSON.parse(raw);
      const profiles = (Array.isArray(parsed?.profiles) ? parsed.profiles : []).map((profile) => ({ ...profile, apiKey: decodeKey(profile.apiKey) }));
      return normalizeState({ activeId: parsed?.activeId, profiles });
    } catch (error) {
      if (error?.code !== "ENOENT") log.warn?.("[gateway-profiles] could not read the saved profiles; using defaults:", error?.message || error);
      const seeded = seedState();
      writeStored(seeded);
      return seeded;
    }
  }

  function writeStored(state) {
    const target = file();
    try {
      fs.mkdirSync(path.dirname(target), { recursive: true });
      const temp = target + ".tmp";
      fs.writeFileSync(temp, serialize(state), "utf8");
      fs.renameSync(temp, target);
    } catch (error) {
      log.warn?.("[gateway-profiles] could not save the profiles:", error?.message || error);
      throw new Error("Couldn’t save the gateway profiles. Check that the app’s data folder is writable.");
    }
  }

  const publicState = (state) => ({ activeId: state.activeId, profiles: state.profiles, file: file(), exportPath: exportFile() });

  function activeProfile(state) {
    return state.profiles.find((profile) => profile.id === state.activeId) ?? state.profiles[0];
  }

  function profileFor(state, id) {
    const target = id === undefined || id === null || id === "" ? activeProfile(state) : state.profiles.find((profile) => profile.id === id);
    if (!target) throw new Error("Unknown gateway profile.");
    return target;
  }

  function requestHeaders(profile) {
    const headers = {};
    for (const header of profile.headers) if (header.name) headers[header.name] = header.value;
    if (profile.apiKey) {
      if (profile.authScheme === "x-api-key") headers["x-api-key"] = profile.apiKey;
      else headers.Authorization = "Bearer " + profile.apiKey;
    }
    return headers;
  }

  async function testConnection(state, payload) {
    const profile = profileFor(state, payload.id);
    const invalid = baseUrlError(profile.baseUrl);
    if (invalid) return { ok: false, error: invalid };
    if (typeof fetchImpl !== "function") return { ok: false, error: "This build has no network support for the test." };
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetchImpl(profile.baseUrl, { method: "GET", headers: requestHeaders(profile), signal: controller.signal, redirect: "follow" });
      try { await response.arrayBuffer(); } catch {}
      const ok = response.status < 500;
      return { ok, status: response.status, statusText: response.statusText || "", url: profile.baseUrl,
        ...(ok ? {} : { error: `The gateway answered ${response.status} ${response.statusText || ""}`.trim() + "." }) };
    } catch (error) {
      const reason = error?.name === "AbortError" ? `No answer from the gateway within ${Math.round(timeoutMs / 1000)} seconds.` : (error?.cause?.code || error?.message || String(error));
      return { ok: false, error: "Couldn’t reach the gateway: " + reason };
    } finally {
      clearTimeout(timer);
    }
  }

  async function importProfiles(state) {
    const parent = getWindow();
    const options = { title: "Import gateway configuration", defaultPath: app.getPath("userData"), properties: ["openFile"], filters: [{ name: "JSON", extensions: ["json"] }] };
    const chosen = parent ? await dialog.showOpenDialog(parent, options) : await dialog.showOpenDialog(options);
    if (chosen.canceled || !chosen.filePaths?.[0]) return publicState(state);
    let parsed;
    try {
      parsed = JSON.parse(fs.readFileSync(chosen.filePaths[0], "utf8"));
    } catch {
      throw new Error("That file is not a readable gateway configuration.");
    }
    const incoming = (Array.isArray(parsed) ? parsed : Array.isArray(parsed?.profiles) ? parsed.profiles : []).map((profile) => ({ ...profile, apiKey: decodeKey(profile?.apiKey) }));
    if (!incoming.length) throw new Error("That file has no gateway profiles.");
    const ids = new Set(state.profiles.map((profile) => profile.id));
    for (const raw of incoming) {
      if (state.profiles.length >= MAX_PROFILES) break;
      const profile = normalizeProfile(raw, state.profiles.length);
      if (ids.has(profile.id)) profile.id = randomUUID();
      profile.name = uniqueName(state.profiles, profile.name, "Imported configuration");
      state.profiles.push(profile);
      ids.add(profile.id);
    }
    writeStored(state);
    return publicState(state);
  }

  async function run(payload = {}) {
    const op = typeof payload?.op === "string" ? payload.op : "read";
    const state = readStored();
    switch (op) {
      case "read":
        return publicState(state);
      case "save": {
        const current = profileFor(state, payload.id);
        const patch = payload.patch && typeof payload.patch === "object" ? payload.patch : {};
        const next = normalizeProfile({ ...current, ...patch, id: current.id, name: patch.name !== undefined ? patch.name : current.name }, state.profiles.indexOf(current));
        const invalid = baseUrlError(patch.baseUrl !== undefined ? patch.baseUrl : next.baseUrl);
        if (invalid) throw new Error(invalid);
        next.name = text(next.name, 80) || current.name;
        state.profiles[state.profiles.indexOf(current)] = next;
        writeStored(state);
        return publicState(state);
      }
      case "create": {
        if (state.profiles.length >= MAX_PROFILES) throw new Error("Too many configurations.");
        const profile = normalizeProfile({ name: uniqueName(state.profiles, payload.name, `Configuration ${state.profiles.length + 1}`), baseUrl: text(payload.baseUrl, 512) || DEFAULT_BASE_URL }, state.profiles.length);
        state.profiles.push(profile);
        state.activeId = profile.id;
        writeStored(state);
        return publicState(state);
      }
      case "duplicate": {
        if (state.profiles.length >= MAX_PROFILES) throw new Error("Too many configurations.");
        const source = profileFor(state, payload.id);
        const copy = normalizeProfile({ ...source, id: randomUUID(), name: uniqueName(state.profiles, payload.name, source.name + " copy") }, state.profiles.length);
        const at = state.profiles.indexOf(source);
        state.profiles.splice(at + 1, 0, copy);
        state.activeId = copy.id;
        writeStored(state);
        return publicState(state);
      }
      case "rename": {
        const target = profileFor(state, payload.id);
        const name = text(payload.name, 80);
        if (!name) throw new Error("Enter a name for this configuration.");
        target.name = name;
        writeStored(state);
        return publicState(state);
      }
      case "remove": {
        const target = profileFor(state, payload.id);
        if (state.profiles.length <= 1) throw new Error("Keep at least one configuration.");
        state.profiles = state.profiles.filter((profile) => profile.id !== target.id);
        if (state.activeId === target.id) state.activeId = state.profiles[0].id;
        writeStored(state);
        return publicState(state);
      }
      case "set-active": {
        const target = profileFor(state, payload.id);
        state.activeId = target.id;
        writeStored(state);
        return publicState(state);
      }
      case "test-connection":
        return testConnection(state, payload);
      case "export": {
        const target = exportFile();
        try {
          fs.mkdirSync(path.dirname(target), { recursive: true });
          fs.writeFileSync(target, serialize(state), "utf8");
        } catch (error) {
          throw new Error("Couldn’t write the export file.");
        }
        try { shell.showItemInFolder(target); } catch {}
        return { ...publicState(state), exported: target };
      }
      case "import":
        return importProfiles(state);
      case "reveal":
        try { shell.showItemInFolder(file()); } catch {}
        return publicState(state);
      default:
        throw new Error("Unknown gateway profile operation.");
    }
  }

  return { run, file, exportFile };
}

module.exports = { createGatewayProfiles, baseUrlError, normalizeProfile, normalizeState, encodeKey, decodeKey, DEFAULT_BASE_URL, DEFAULT_NAME, AUTH_SCHEMES, CREDENTIAL_KINDS, EFFORTS, FILE_NAME };
