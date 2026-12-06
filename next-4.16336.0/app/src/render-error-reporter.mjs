// Local render-error reporter for React error boundaries (RenderErrorBoundary, SourceSessionErrorBoundary,
// CodeTranscriptBoundary, RootErrorBoundary). Serializes caught errors safely and forwards them to the main
// process (`log-render-error` -> `<userData>/logs/renderer-errors.log`) without sending network telemetry.

const MAX_MESSAGE_CHARS = 2_048;
const MAX_STACK_CHARS = 16_384;

const listeners = new Set();

function clip(value, limit) {
  if (typeof value !== "string" || !value) return undefined;
  return value.length <= limit ? value : `${value.slice(0, limit)}…[truncated]`;
}

export function serializeRenderError(error) {
  if (error == null) return { name: "Error", message: String(error) };
  if (typeof error === "string") return { name: "Error", message: clip(error, MAX_MESSAGE_CHARS) ?? "" };
  if (typeof error !== "object") return { name: typeof error, message: clip(String(error), MAX_MESSAGE_CHARS) ?? "" };
  let name = "Error";
  let message = "";
  let stack;
  let cause;
  try {
    if (typeof error.name === "string" && error.name) name = clip(error.name, 128) ?? "Error";
  } catch {}
  try {
    if (typeof error.message === "string") message = clip(error.message, MAX_MESSAGE_CHARS) ?? "";
    else message = clip(String(error), MAX_MESSAGE_CHARS) ?? "";
  } catch {}
  try {
    if (typeof error.stack === "string" && error.stack) stack = clip(error.stack, MAX_STACK_CHARS);
  } catch {}
  try {
    if (error.cause != null) {
      const rawCause = typeof error.cause === "object" && typeof error.cause.message === "string"
        ? `${error.cause.name || "Error"}: ${error.cause.message}`
        : String(error.cause);
      cause = clip(rawCause, MAX_MESSAGE_CHARS);
    }
  } catch {}
  return {
    name,
    message,
    ...(stack !== undefined ? { stack } : {}),
    ...(cause !== undefined ? { cause } : {}),
  };
}

export function sanitizeRenderMetadata(metadata) {
  if (!metadata || typeof metadata !== "object") return {};
  const out = {};
  for (const [key, value] of Object.entries(metadata)) {
    if (value === undefined) continue;
    if (typeof value === "boolean" || typeof value === "number" || value === null) {
      out[key] = value;
    } else if (typeof value === "string") {
      out[key] = clip(value, key === "componentStack" ? MAX_STACK_CHARS : 512) ?? "";
    }
  }
  return out;
}

export function onRenderErrorReported(listener) {
  if (typeof listener !== "function") return () => {};
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function reportRenderError(error, metadata = {}) {
  const payload = {
    error: serializeRenderError(error),
    metadata: sanitizeRenderMetadata(metadata),
  };
  for (const listener of [...listeners]) {
    try {
      listener(payload);
    } catch {}
  }
  try {
    const call = globalThis.window?.desktop?.call;
    if (typeof call === "function") {
      Promise.resolve(call("log-render-error", payload)).catch(() => {});
    }
  } catch {}
}
