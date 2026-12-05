// Local-only runtime shim for the official Claude in Chrome UI pages (sidepanel.html, options.html).
// Keeps all network requests strictly local (zero calls to anthropic.com or third-party hosts) and
// supplies the local OpenClaude Desktop bridge profile & feature flags before the official React tree mounts.
const ACCOUNT_UUID = "00000000-0000-4000-8000-000000000001";
const ORG_UUID = "00000000-0000-4000-8000-000000000002";

const PROFILE = {
  account: {
    uuid: ACCOUNT_UUID,
    full_name: "OpenClaude Desktop",
    display_name: "OpenClaude Desktop",
    email: "Local Desktop Bridge",
    has_claude_pro: true,
    has_claude_max: true,
  },
  organization: {
    uuid: ORG_UUID,
    name: "OpenClaude Desktop",
    organization_type: "claude_pro",
    hybrid: false,
  },
};

const FEATURES = {
  features: {
    chrome_ext_version_info: { value: {}, on: false },
    chrome_ext_announcement: { value: { enabled: false }, on: false },
    chrome_ext_models: {
      value: {
        default: "openclaude-desktop",
        options: [{ model: "openclaude-desktop", name: "OpenClaude Desktop" }],
        small_fast_model: "openclaude-desktop",
      },
      on: true,
    },
    chrome_ext_cowork_iframe: { value: false, on: false },
    chrome_ext_backend_model_selector: { value: false, on: false },
    chrome_ext_system_prompt: { value: {}, on: false },
    chrome_ext_skip_perms_system_prompt: { value: {}, on: false },
    chrome_ext_multiple_tabs_system_prompt: { value: {}, on: false },
    chrome_ext_custom_tool_prompts: { value: {}, on: false },
    chrome_ext_supplemental_guidance: { value: "", on: false },
  },
};

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });

const nativeFetch = globalThis.fetch.bind(globalThis);
const ownOrigin = `chrome-extension://${chrome.runtime.id}`;

globalThis.fetch = async function bridgeFetch(input, init) {
  const raw = input instanceof Request ? input.url : String(input);
  let url;
  try {
    url = new URL(raw, globalThis.location.href);
  } catch {
    return new Response(null, { status: 204 });
  }
  if (url.origin === ownOrigin || url.protocol === "data:" || url.protocol === "blob:") {
    return nativeFetch(input, init);
  }
  if (url.hostname === "api.anthropic.com") {
    if (url.pathname === "/api/oauth/profile") return json(PROFILE);
    if (url.pathname === "/api/bootstrap/features/claude_in_chrome") return json(FEATURES);
    if (url.pathname === "/api/oauth/account/settings") {
      const key = "openclaudeAccountSettings";
      const stored = (await chrome.storage.local.get(key))[key] || {};
      if ((init?.method || "GET").toUpperCase() === "PATCH") {
        try {
          Object.assign(stored, JSON.parse(init.body || "{}"));
          await chrome.storage.local.set({ [key]: stored });
        } catch {}
      }
      return json(stored);
    }
    if (url.pathname === "/api/web/url_hash_check/browser_extension") return json({ category: null });
    if (url.pathname.endsWith("/spotlight")) return json({ spotlight: null });
    if (url.pathname.endsWith("/mcp/v2/bootstrap")) {
      return new Response('event: server_list\ndata: {"servers":[]}\n\n', {
        headers: { "Content-Type": "text/event-stream" },
      });
    }
    return json({});
  }
  // Never leak any external telemetry or cloud call from the local extension UI.
  return new Response(null, { status: 204 });
};

export const uiReady = chrome.runtime
  .sendMessage({ type: "bridge_ui_ready" })
  .catch(() => ({ ok: true }));
