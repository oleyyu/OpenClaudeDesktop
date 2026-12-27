// Loads native/computer-use/build/computer_use.node (built by native/computer-use/build.mjs) and wraps its single
// export, `call(method, paramsJson) → Promise<string>`, whose JSON is {ok, result} or {ok: false, error: {code, message,
// details?}} (details, e.g. menu_item_not_found's closestMatch, is kept on the thrown error).
// In the packaged app the module is unpacked beside app.asar (dlopen cannot read inside an archive).
// A missing or unloadable module is not fatal: every call rejects with code "native_unavailable".
const path = require("node:path");

const MODULE = path.join(__dirname, "..", "..", "native", "computer-use", "build", "computer_use.node");

function coded(code, message) {
  const error = new Error(message || code);
  error.code = code;
  return error;
}

function normalizeWindowsWindow(row) {
  if (!row || typeof row !== "object") return row;
  const windowId = row.window_id ?? row.windowId ?? row.id;
  const bundleId = row.bundleId ?? row.app ?? "";
  const bounds = row.bounds ?? (typeof row.x === "number" ? { x: row.x, y: row.y, width: row.width, height: row.height } : undefined);
  return {
    ...row,
    window_id: windowId,
    windowId,
    bundleId,
    ...(bounds ? { bounds } : {}),
    is_minimized: row.is_minimized ?? Boolean(row.minimized),
    is_off_space: row.is_off_space ?? (row.onScreen === false),
  };
}

function normalizeWindowsDisplay(d) {
  if (!d || typeof d !== "object") return d;
  const displayId = d.displayId ?? d.id;
  const scaleFactor = typeof d.scaleFactor === "number" && d.scaleFactor > 0
    ? d.scaleFactor
    : (typeof d.scale === "number" && d.scale > 0 ? d.scale : 1);
  const bounds = d.bounds ?? { x: d.x ?? 0, y: d.y ?? 0, width: d.width ?? 0, height: d.height ?? 0 };
  const isMain = d.isMain ?? Boolean(d.primary);
  return {
    ...d,
    displayId,
    bounds,
    isMain,
    scaleFactor,
    pixelWidth: d.pixelWidth ?? bounds.width,
    pixelHeight: d.pixelHeight ?? bounds.height,
    name: d.name ?? (d.device || (isMain ? "Primary display" : `Display ${displayId}`)),
  };
}

function normalizeWinHostResult(method, result) {
  if (!result || typeof result !== "object") return result;
  if (method === "probe") {
    // Never fabricate macOS TCC grants on Windows: report honest booleans so callers see that full Computer Use
    // (Accessibility / Screen Capture / App enumeration) is not supported yet while Dictation remains available.
    return {
      ...result,
      axTrusted: result.axTrusted === true,
      screenCapture: result.screenCapture === true,
      accessibility: result.accessibility === true,
      computerUseSupported: result.computerUseSupported === true,
    };
  }
  if (method === "listWindows") {
    const rawRows = Array.isArray(result) ? result : (Array.isArray(result.windows) ? result.windows : null);
    if (rawRows) return { windows: rawRows.map(normalizeWindowsWindow) };
    return result;
  }
  if (method === "listDisplays") {
    const rawDisplays = Array.isArray(result) ? result : (Array.isArray(result.displays) ? result.displays : null);
    if (rawDisplays) return { displays: rawDisplays.map(normalizeWindowsDisplay) };
    return result;
  }
  if (method === "focusWindow") {
    const windowId = result.window_id ?? result.focused;
    return { ...result, outcome: "ok", focused: true, ...(windowId !== undefined ? { window_id: windowId } : {}) };
  }
  if (method === "rawClick" || method === "rawKey" || method === "rawType" || method === "drag" || method === "scroll") {
    return { ...result, outcome: "ok", delivered: true };
  }
  return result;
}

function createNative({ file = MODULE.replace(/app\.asar(?=[\\/])/, "app.asar.unpacked"), load = require, platform = process.platform, winHost = null } = {}) {
  let binding, loadError = null;
  const get = () => {
    if (binding !== undefined) return binding;
    if (platform === "win32") {
      // Windows: native/win-host (Rust) answers the same call(method, paramsJson) envelope as computer_use.node.
      const host = winHost ?? require("../win-host.cjs").createWinHost({ platform });
      if (!host.available()) { loadError = "Windows native backend (win-host.exe) is missing. Build it with: node native/win-host/build.mjs"; return (binding = null); }
      return (binding = { call: (method, paramsJson) => host.call(method, paramsJson) });
    }
    if (platform !== "darwin") { loadError = "Computer use is macOS only."; return (binding = null); }
    try { binding = load(file); } catch (error) { loadError = error.message; binding = null; }
    if (binding && typeof binding.call !== "function") { loadError = "computer_use.node has no call()."; binding = null; }
    return binding;
  };
  return {
    file,
    available: () => Boolean(get()),
    loadError: () => (get(), loadError),
    async call(method, params = {}) {
      const native = get();
      if (!native) throw coded("native_unavailable", loadError);
      const envelope = JSON.parse(await native.call(method, JSON.stringify(params)));
      if (envelope?.ok === true) {
        const result = envelope.result;
        if (platform === "win32") return normalizeWinHostResult(method, result);
        return result;
      }
      const error = coded(envelope?.error?.code || "internal", envelope?.error?.message);
      if (envelope?.error?.details && typeof envelope.error.details === "object") error.details = envelope.error.details;
      throw error;
    },
  };
}

module.exports = { createNative, coded, MODULE, normalizeWinHostResult };
