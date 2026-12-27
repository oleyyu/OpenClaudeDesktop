// Show the operation and target, never typed text, clipboard contents or screenshots.
function consentRequest(name, input = {}) {
  const clean = value => typeof value === "string"
    ? value.replace(/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/g, " ").slice(0, 120) : "";
  const apps = Array.isArray(input.apps) ? input.apps : [input.app ?? input.bundleId];
  const targets = apps.map(clean).filter(Boolean);
  const actions = Array.isArray(input.steps) ? input.steps.flatMap(step => step?.actions ?? []) : input.actions;
  const lines = [name];
  if (targets.length) lines.push(targets.join(", "));
  const windowId = input.window_id ?? input.windowId;
  if (Number.isInteger(windowId)) lines.push("#" + windowId);
  if (Array.isArray(actions) && actions.length) {
    const list = actions.slice(0, 30).map(item => clean(item?.action) || "?");
    lines.push(`(${actions.length}) ${list.join(" → ")}${actions.length > list.length ? " …" : ""}`);
  }
  return { kind: "computer-use", name, detail: lines.join("\n") };
}
module.exports = { consentRequest };
