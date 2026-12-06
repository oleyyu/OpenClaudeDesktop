// Preferences › <core> account: which account rows the settings page renders.
// The DeepSeek core's account/read carries a `deepseek` extension (harness
// account.js) describing the API key without its value; that core has no
// ChatGPT sign-in, sign-out or device code, so those rows never appear there.
// Codex keeps the legacy ChatGPT rows, except on a custom endpoint (Settings ›
// Models), which needs no sign-in at all. Every other core (bridges, Extension
// Pack cores, native or not) gets its own account row plus the sign-in options its
// descriptor lists (core-registry.mjs `login`), none when it lists none.
import { t } from "../electron/i18n/index.mjs";
import { coreForEngine, coreSupports } from "../electron/core-registry.mjs";

export const DEEPSEEK_KEYS_URL = "https://platform.deepseek.com/api_keys";

/** The key row's description for account/read's `deepseek` facts. */
export function deepseekKeyDescription(deepseek, account) {
  const key = deepseek?.apiKey;
  if (key?.configured === true) {
    if (key.source === "file") return t("Saved in DeepSeek Harness (~/.dsh)");
    if (key.source === "env") return t("From the DEEPSEEK_API_KEY environment variable");
    return t("Configured in DeepSeek Harness");
  }
  if (deepseek?.platform === "credential-stored") return t("Signed in to the DeepSeek Platform");
  // No DeepSeek key, yet the core reports an account: it runs on custom providers (setup's Connect a model saves one,
  // and the bridge reports an apiKey account for its key), so sessions work without DeepSeek.
  if (deepseek && account) return t("Using your custom providers (Settings › Models). Add a DeepSeek API key to use DeepSeek’s models too.");
  // A DeepSeek core answering without the extension: only the account itself is known.
  if (!deepseek && account) return t("Configured in DeepSeek Harness");
  return t("No API key. Add one in Settings › Models, in DeepSeek Harness, or with DEEPSEEK_API_KEY.");
}

/**
 * Whether the running core is Codex on a custom endpoint (Settings › Models): its account/read
 * then reports requiresOpenaiAuth false and no account, and no ChatGPT sign-in applies.
 * @param {object | null | undefined} snapshot - account/read (boot.account)
 * @param {object | string | undefined} core - boot.core, or an engine/core id
 */
export function usesCustomEndpoint(snapshot, core) {
  return !!snapshot && typeof snapshot === "object" && snapshot.requiresOpenaiAuth === false && !snapshot.account && !snapshot.deepseek
    && coreSupports(core, "codexProvider");
}

/**
 * A core's sign-in options from its descriptor `login` (core-registry.mjs): browser sign-ins (a provider each, or a
 * type), device codes (a type, optionally a provider; a browser option with deviceCode: true also offers one for its
 * provider) and API keys (a template each, or none for a single key).
 * @param {object | string | undefined} engine - boot.core, or an engine/core id
 */
export function signInOptions(engine) {
  const descriptor = coreForEngine(typeof engine === "string" ? engine : engine?.engine);
  const login = descriptor.login ?? {};
  const list = (value) => (Array.isArray(value) ? value : []);
  return { name: descriptor.name, browser: list(login.browser), deviceCode: list(login.deviceCode), apiKey: list(login.apiKey) };
}

/**
 * @param {object | null | undefined} snapshot - account/read (boot.account)
 * @param {{engine?: object | string}} [options] - boot.core (reported capabilities win), or an engine/core id
 * @returns {{kind: "legacy", customEndpoint?: true} | {kind: "bridge", name: string, browser: object[], deviceCode: object[], apiKey: object[]}
 *   | {kind: "deepseek", label: string, description: string, showSignOut: false, showSignIn: false, manageUrl: string}}
 */
export function accountSettingsPlan(snapshot, { engine } = {}) {
  const descriptor = coreForEngine(typeof engine === "string" ? engine : engine?.engine);
  const deepseek = snapshot?.deepseek && typeof snapshot.deepseek === "object" ? snapshot.deepseek : null;
  if (!deepseek && !coreSupports(engine, "providerSettings")) {
    // Codex (no engine reported is Codex too): the ChatGPT rows, or none on a custom endpoint.
    if (descriptor.id === "codex" || coreSupports(engine, "codexProvider"))
      return usesCustomEndpoint(snapshot, engine) ? { kind: "legacy", customEndpoint: true } : { kind: "legacy" };
    // Any other core: its own account and the sign-ins its descriptor lists (ZCode's providers, Kimi's device code),
    // or none (Qwen Code, a pack core without login) — never Codex's ChatGPT sign-in.
    return { kind: "bridge", ...signInOptions(engine) };
  }
  return {
    kind: "deepseek",
    label: t("DeepSeek API key"),
    description: snapshot == null ? t("Account unavailable") : deepseekKeyDescription(deepseek, snapshot.account),
    showSignOut: false,
    showSignIn: false,
    manageUrl: DEEPSEEK_KEYS_URL,
  };
}

/**
 * Whether the sidebar account menu offers Sign out: exactly when Settings › Preferences shows its Sign out button
 * (source-account-settings.jsx accountRow), i.e. the running core reports a signed-in account of its own. The
 * DeepSeek core (a key, no sign-in) and Codex on a custom endpoint (no account) have none.
 * @param {object | null | undefined} snapshot - account/read (boot.account)
 * @param {{engine?: object | string, connected?: boolean}} [options]
 */
export function accountMenuSignOut(snapshot, { engine, connected = false } = {}) {
  if (!connected || !snapshot?.account) return false;
  const plan = accountSettingsPlan(snapshot, { engine });
  return plan.kind !== "deepseek" && !plan.customEndpoint && bridgeSignIns(snapshot)?.canSignOut !== false;
}

const isRecord = (value) => !!value && typeof value === "object" && !Array.isArray(value);

/**
 * A bridge core's own sign-ins from account/read (under its flavor's key, e.g. OpenCode's `opencode`: opencode-bridge
 * v2/account.js readAccountV2 and index.js readAccount): `providers` [{id, name, auth, removable, needsAuth?}] and
 * `canSignOut` (whether any of them can be signed out here), or null for a core that reports none.
 *   auth: oauth | api | external (Claude Code) | wellknown — removable: account/logout codeDesktop.provider removes it;
 *         env | settings (Settings › Models) | config (the user's config file) | none (no key needed) — never removable.
 * A core whose only providers are Settings › Models ones still reports an apiKey account (so it needs no sign-in to
 * chat), but there is nothing to sign out of: canSignOut is false.
 */
export function bridgeSignIns(snapshot) {
  if (!isRecord(snapshot)) return null;
  for (const [key, value] of Object.entries(snapshot)) {
    if (key === "account" || key === "codeDesktop" || !isRecord(value) || !Array.isArray(value.providers)) continue;
    const providers = value.providers.filter((entry) => isRecord(entry) && typeof entry.id === "string" && entry.id);
    const canSignOut = typeof value.canSignOut === "boolean" ? value.canSignOut : providers.some((entry) => entry.removable === true);
    return { providers, canSignOut };
  }
  return null;
}

/** One provider's entry of bridgeSignIns, when this core can sign out of it here (a removable sign-in or saved key). */
export function removableSignIn(signIns, provider) {
  const entry = signIns?.providers.find((candidate) => candidate.id === provider);
  return entry?.removable === true ? entry : null;
}

/** The key type option that connects a third-party relay (an OpenAI- or Anthropic-compatible endpoint) instead of a key. */
export const RELAY_TEMPLATE = "__relay";

/**
 * A third-party relay typed in Settings › Account (the key type select's "Third-party relay"), as the custom provider
 * Settings › Models keeps (model-settings.cjs provider-save; prefs/model-settings.mjs validateProvider checks it): its id
 * from the endpoint's host (api.example.com → "example"), unique among `routes` (the saved providers' ids) and never
 * the reserved "deepseek"; its display name the host. Throws for an endpoint that isn't an http(s) URL.
 * @param {{api: string, baseURL: string, models: string | string[]}} input
 * @param {string[]} [routes]
 */
export function relayProvider({ api, baseURL, models }, routes = []) {
  let url;
  try { url = new URL(String(baseURL ?? "").trim()); } catch { url = null; }
  if (!url || !["https:", "http:"].includes(url.protocol)) throw new Error(t("Enter the endpoint URL, e.g. https://api.example.com/v1."));
  const host = url.hostname.toLowerCase();
  const labels = host.split(".").filter(Boolean);
  // The registrable-looking part: api.relay.com → relay; relay.com → relay; an IP or localhost stays as typed.
  const named = labels.length > 1 && !/^\d+$/.test(labels.at(-1)) ? labels.filter((label, index) => index < labels.length - 1 && !["api", "www", "openai", "v1"].includes(label)).at(-1) ?? labels[0] : host;
  let base = String(named).replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 26) || "relay";
  if (base === "deepseek") base = "deepseek-relay";
  const taken = new Set((Array.isArray(routes) ? routes : []).map(String));
  let route = base;
  for (let n = 2; taken.has(route); n++) route = `${base}-${n}`.slice(0, 32);
  const ids = (Array.isArray(models) ? models : String(models ?? "").split(/[\s,，]+/)).map((id) => String(id).trim()).filter(Boolean);
  return { route, displayName: host.slice(0, 60), api, baseURL: String(baseURL).trim(), models: [...new Set(ids)] };
}
