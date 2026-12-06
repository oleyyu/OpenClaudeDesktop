// OpenClaude Desktop Bridge status panel rendered inside the official Options page
// using the exact CDS design tokens and classes from assets/i18n-C17j5YV3.css.
import { f as toESM, o as getReact } from "./assets/constants-CpkHHLjZ.js";

const React = toESM(getReact(), 1);
const h = React.createElement;

export function VendorAIModelSettings() {
  const [status, setStatus] = React.useState(null);
  const [busy, setBusy] = React.useState(false);

  const refresh = React.useCallback(async () => {
    try {
      const info = await chrome.runtime.sendMessage({ type: "bridge_ui_ready" });
      setStatus(info || { connected: false });
    } catch {
      setStatus({ connected: false });
    }
  }, []);

  React.useEffect(() => {
    refresh();
    const onChange = (changes, area) => {
      if (area === "local" && changes.mcpConnected) refresh();
    };
    chrome.storage.onChanged.addListener(onChange);
    return () => chrome.storage.onChanged.removeListener(onChange);
  }, [refresh]);

  const reconnect = async () => {
    setBusy(true);
    try {
      await chrome.runtime.sendMessage({ type: "bridge_reconnect" });
      setTimeout(refresh, 350);
    } finally {
      setBusy(false);
    }
  };

  const connected = status?.connected === true;
  const extId = status?.extensionId || chrome.runtime.id;
  const hostName = status?.hostName || "com.openclaude.chrome_bridge";

  return h("div", { className: "space-y-6" },
    h("div", { className: "bg-bg-100 border border-border-300 rounded-xl px-6 py-6 md:px-8" },
      h("h3", { className: "text-text-100 font-xl-bold" }, "OpenClaude Desktop Bridge"),
      h("p", { className: "text-text-300 font-base mt-2 mb-6" },
        "This extension connects your Chrome browser to OpenClaude Desktop AI Agents via Chrome Native Messaging. Tools are loaded on demand via load_tools (browser group)."
      ),
      h("dl", { className: "divide-y divide-border-200 font-base-sm" },
        h("div", { className: "py-3 flex items-center justify-between gap-4" },
          h("dt", { className: "text-text-400" }, "Bridge status"),
          h("dd", { className: "text-text-100 inline-flex items-center gap-2 font-medium" },
            h("span", { className: "inline-block w-2 h-2 rounded-full " + (connected ? "bg-success-100" : "bg-text-500") }),
            connected ? "Connected to OpenClaude Desktop" : "Waiting for OpenClaude Desktop…"
          )
        ),
        h("div", { className: "py-3 flex items-center justify-between gap-4" },
          h("dt", { className: "text-text-400" }, "Extension ID"),
          h("dd", { className: "text-text-100 font-mono text-xs select-all" }, extId)
        ),
        h("div", { className: "py-3 flex items-center justify-between gap-4" },
          h("dt", { className: "text-text-400" }, "Native host"),
          h("dd", { className: "text-text-100 font-mono text-xs select-all" }, hostName)
        ),
        h("div", { className: "py-3 flex items-center justify-between gap-4" },
          h("dt", { className: "text-text-400" }, "Controlled tabs"),
          h("dd", { className: "text-text-100" }, String(status?.activeTabCount ?? 0))
        )
      ),
      h("div", { className: "mt-6 flex items-center gap-3" },
        h("button", {
          type: "button",
          disabled: busy,
          onClick: reconnect,
          className: "px-4 py-2 rounded-lg bg-accent-100 text-oncolor-100 font-base-sm font-medium hover:opacity-90 disabled:opacity-50 cursor-pointer"
        }, busy ? "Reconnecting…" : "Reconnect to Desktop"),
        h("button", {
          type: "button",
          onClick: refresh,
          className: "px-4 py-2 rounded-lg border border-border-300 bg-bg-000 text-text-100 font-base-sm hover:bg-bg-200 cursor-pointer"
        }, "Refresh")
      )
    )
  );
}
