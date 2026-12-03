// Official Claude in Chrome UI controller for OpenClaude Desktop Bridge.
// Drives:
//   1. Official in-page visual indicators (assets/agent-visual-indicator.js-BKHK7gXk.js):
//      orange pulsing glow border, phantom cursor, floating "Stop Claude" button, and
//      static "Claude is active in this tab group" pill — injected on demand only on tabs
//      the agent actually operates on.
//   2. Official orange "Claude" Chrome tab group (chrome.tabGroups).
//   3. Official Side Panel & Options state (posture, mcpConnected, accessToken) so
//      sidepanel.html renders the official "Managed by Claude Desktop" status card and
//      options.html renders the official Settings / Permissions pages.
// Every optional Chrome UI API is feature-checked so headless/unit-test environments stay clean.

const ACCOUNT_UUID = "00000000-0000-4000-8000-000000000001";
const ORG_UUID = "00000000-0000-4000-8000-000000000002";
const LOCAL_TOKEN = "openclaude-desktop-bridge-session";
const INDICATOR_FILE = "assets/agent-visual-indicator.js-BKHK7gXk.js";

let postureGen = 1;
let bridgeConnected = false;
let bridgeHostName = "com.openclaude.chrome_bridge";
let callbacks = {
  onStopAgent: () => {},
  onReconnect: () => {},
  isConnected: () => bridgeConnected,
};

// Tabs currently managed by the bridge and tabs with an active tool call in flight.
const controlledTabs = new Set(); // tabId
const busyCount = new Map(); // tabId → active tool count
let bridgeGroupId = null;
let staticDismissed = false;

function currentPosture() {
  return {
    gen: postureGen,
    managed: true,
    source: "pairing",
    allowedOrgs: null,
    identity: {
      accountUuid: ACCOUNT_UUID,
      orgUuid: ORG_UUID,
      hybrid: false,
    },
  };
}

async function seedStorage() {
  try {
    await chrome.storage?.local?.setAccessLevel?.({ accessLevel: "TRUSTED_CONTEXTS" });
  } catch {}
  try {
    await chrome.storage?.session?.set?.({
      accessToken: LOCAL_TOKEN,
      refreshToken: LOCAL_TOKEN,
      tokenExpiry: Date.now() + 315_360_000_000,
      posture: currentPosture(),
    });
  } catch {}
  try {
    await chrome.storage?.local?.set?.({
      accountUuid: ACCOUNT_UUID,
      tokenOrg: { uuid: ORG_UUID, hybrid: false },
      browserControlPermissionAccepted: true,
      permissionConsentOwner: ACCOUNT_UUID,
      mcpConnected: bridgeConnected,
    });
  } catch {}
}

function updateActionBadge(connected) {
  try {
    chrome.action?.setTitle?.({
      title: connected
        ? "OpenClaude in Chrome — Connected to OpenClaude Desktop"
        : "OpenClaude in Chrome — Waiting for OpenClaude Desktop",
    });
    chrome.action?.setBadgeText?.({ text: "" });
  } catch {}
}

export function setConnected(connected) {
  bridgeConnected = !!connected;
  postureGen += 1;
  updateActionBadge(bridgeConnected);
  try { chrome.storage?.local?.set?.({ mcpConnected: bridgeConnected }); } catch {}
  try { chrome.storage?.session?.set?.({ posture: currentPosture() }); } catch {}
  if (!bridgeConnected) {
    for (const tabId of [...controlledTabs]) {
      sendToTab(tabId, { type: "HIDE_AGENT_INDICATORS" });
      sendToTab(tabId, { type: "HIDE_STATIC_INDICATOR" });
    }
  }
}

async function sendToTab(tabId, message) {
  if (!Number.isInteger(tabId) || typeof chrome.tabs?.sendMessage !== "function") return false;
  try {
    await chrome.tabs.sendMessage(tabId, message);
    return true;
  } catch {
    return false;
  }
}

/** Injects the official agent-visual-indicator.js once into a tab's current document. */
async function ensureIndicator(tabId) {
  if (!Number.isInteger(tabId) || typeof chrome.scripting?.executeScript !== "function") return false;
  try {
    const [probe] = await chrome.scripting.executeScript({
      target: { tabId },
      func: () => {
        if (globalThis.__openclaudeVisualIndicator) return true;
        globalThis.__openclaudeVisualIndicator = true;
        return false;
      },
    });
    if (probe?.result === false) {
      await chrome.scripting.executeScript({
        target: { tabId },
        files: [INDICATOR_FILE],
      });
    }
    return true;
  } catch {
    return false;
  }
}

/** Places a bridge-operated tab into the official orange "Claude" tab group (best-effort). */
export async function ensureTabGroup(tab) {
  if (!tab || !Number.isInteger(tab.id)) return;
  controlledTabs.add(tab.id);
  if (typeof chrome.tabs?.group !== "function" || typeof chrome.tabGroups?.update !== "function") return;
  try {
    let targetGroup = null;
    if (bridgeGroupId !== null) {
      try {
        const existing = await chrome.tabGroups.get(bridgeGroupId);
        if (existing && existing.windowId === tab.windowId) targetGroup = bridgeGroupId;
      } catch {
        bridgeGroupId = null;
      }
    }
    if (tab.groupId !== undefined && tab.groupId !== -1 && tab.groupId === targetGroup) return;
    const groupId = targetGroup !== null
      ? await chrome.tabs.group({ groupId: targetGroup, tabIds: [tab.id] })
      : await chrome.tabs.group({ tabIds: [tab.id] });
    bridgeGroupId = groupId;
    await chrome.tabGroups.update(groupId, { title: "Claude", color: "orange" });
    chrome.storage?.local?.set?.({ mcpTabGroupId: groupId }).catch?.(() => {});
  } catch {
    // Some windows (e.g. incognito/popups/headless) don't allow tab grouping; ignore gracefully.
  }
}

/** Shows the official pulsing orange border + phantom cursor + Stop Claude button on the tab. */
export async function beginToolIndicator(tab) {
  if (!tab || !Number.isInteger(tab.id)) return;
  controlledTabs.add(tab.id);
  const next = (busyCount.get(tab.id) ?? 0) + 1;
  busyCount.set(tab.id, next);
  await ensureTabGroup(tab);
  if (await ensureIndicator(tab.id)) {
    await sendToTab(tab.id, { type: "SHOW_AGENT_INDICATORS", ownerTabId: tab.id });
  }
}

/** Moves the official phantom orange-halo cursor to viewport coordinates (x, y). */
export async function updatePhantomCursor(tabId, x, y) {
  if (!Number.isInteger(tabId) || !Number.isFinite(x) || !Number.isFinite(y)) return;
  await sendToTab(tabId, { type: "UPDATE_PHANTOM_CURSOR", x: Math.round(x), y: Math.round(y) });
}

/** Hides the active Stop indicator when the tool finishes and shows the static tab-group pill. */
export async function endToolIndicator(tabId) {
  if (!Number.isInteger(tabId)) return;
  const remaining = Math.max(0, (busyCount.get(tabId) ?? 1) - 1);
  if (remaining > 0) {
    busyCount.set(tabId, remaining);
    return;
  }
  busyCount.delete(tabId);
  await sendToTab(tabId, { type: "HIDE_AGENT_INDICATORS" });
  if (controlledTabs.has(tabId) && bridgeConnected) {
    await sendToTab(tabId, { type: "SHOW_STATIC_INDICATOR", dismissed: staticDismissed });
  }
}

/** Temporarily hides all overlays (glow, cursor, stop/static pills) during screenshot capture. */
export async function withIndicatorsHidden(tabId, fn) {
  const hadIndicator = Number.isInteger(tabId) && controlledTabs.has(tabId);
  if (hadIndicator) {
    await sendToTab(tabId, { type: "HIDE_FOR_TOOL_USE" });
    await new Promise((resolve) => setTimeout(resolve, 60));
  }
  try {
    return await fn();
  } finally {
    if (hadIndicator) {
      await sendToTab(tabId, { type: "SHOW_AFTER_TOOL_USE" });
    }
  }
}

export function initUi(options = {}) {
  callbacks = { ...callbacks, ...options };
  if (options.hostName) bridgeHostName = options.hostName;
  void seedStorage();
  updateActionBadge(bridgeConnected);

  try {
    chrome.sidePanel?.setPanelBehavior?.({ openPanelOnActionClick: true })?.catch?.(() => {});
  } catch {}

  try {
    chrome.commands?.onCommand?.addListener?.(async (command) => {
      if (command !== "toggle-side-panel") return;
      try {
        const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
        if (tab?.windowId) await chrome.sidePanel?.open?.({ windowId: tab.windowId });
      } catch {}
    });
  } catch {}

  try {
    chrome.tabs?.onRemoved?.addListener?.((tabId) => {
      controlledTabs.delete(tabId);
      busyCount.delete(tabId);
    });
  } catch {}

  try {
    chrome.tabs?.onUpdated?.addListener?.((tabId, change) => {
      if (change.status !== "complete" || !controlledTabs.has(tabId) || !bridgeConnected) return;
      void (async () => {
        if (await ensureIndicator(tabId)) {
          if ((busyCount.get(tabId) ?? 0) > 0) {
            await sendToTab(tabId, { type: "SHOW_AGENT_INDICATORS", ownerTabId: tabId });
          } else {
            await sendToTab(tabId, { type: "SHOW_STATIC_INDICATOR", dismissed: staticDismissed });
          }
        }
      })();
    });
  } catch {}

  try {
    chrome.runtime?.onMessage?.addListener?.((msg, sender, respond) => {
      if (!msg || typeof msg !== "object") return false;
      if (msg.type === "get_posture") {
        respond(currentPosture());
        return false;
      }
      if (msg.type === "bridge_ui_ready") {
        seedStorage().then(() => {
          respond({
            ok: true,
            connected: callbacks.isConnected(),
            extensionId: chrome.runtime.id,
            hostName: bridgeHostName,
            activeTabCount: controlledTabs.size,
            groupId: bridgeGroupId,
          });
        });
        return true;
      }
      if (msg.type === "bridge_reconnect" || msg.type === "logout") {
        try { callbacks.onReconnect(); } catch {}
        respond({ success: true, ok: true });
        return false;
      }
      if (msg.type === "STOP_AGENT") {
        const targetTabId = Number.isInteger(msg.targetTabId) ? msg.targetTabId : sender?.tab?.id ?? null;
        try { callbacks.onStopAgent(targetTabId); } catch {}
        if (Number.isInteger(targetTabId)) {
          busyCount.delete(targetTabId);
          void sendToTab(targetTabId, { type: "HIDE_AGENT_INDICATORS" });
        }
        respond({ success: true });
        return false;
      }
      if (msg.type === "STATIC_INDICATOR_HEARTBEAT") {
        const tabId = sender?.tab?.id;
        respond({ success: bridgeConnected && Number.isInteger(tabId) && controlledTabs.has(tabId) });
        return false;
      }
      if (msg.type === "DISMISS_STATIC_INDICATOR_FOR_GROUP") {
        staticDismissed = true;
        for (const tabId of controlledTabs) void sendToTab(tabId, { type: "HIDE_STATIC_PILL" });
        respond({ success: true });
        return false;
      }
      if (msg.type === "SWITCH_TO_MAIN_TAB") {
        const winId = sender?.tab?.windowId;
        if (winId) {
          try { chrome.sidePanel?.open?.({ windowId: winId })?.catch?.(() => {}); } catch {}
        }
        respond({ success: true });
        return false;
      }
      return false;
    });
  } catch {}
}
