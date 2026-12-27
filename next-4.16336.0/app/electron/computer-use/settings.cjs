// Codex can inherit Computer Use independently of the desktop tool server.
// Scope overrides to our child process. Never change the user's global plugin settings.
// Even when enabled, desktop actions must go through the host's one-shot approval.
function computerUseCodexArgs() {
  return [
    "-c", "plugins.computer-use@openai-bundled.enabled=false",
    "-c", "plugins.unified-computer-use@openai-bundled.enabled=false",
  ];
}

// Keep release and hide available after disabling. A pending action can still
// complete after the toggle and must not bring its cursor back.
function cursorHooks(getCursor, enabled) {
  return {
    beforeClick: (target) => getCursor()?.beforeClick(target),
    clicked(point) { if (enabled()) getCursor()?.pointAt({ ...point, pulse: true }); },
    moved(point) { if (enabled()) getCursor()?.pointAt({ ...point, pulse: false }); },
    restore(target) { if (enabled()) getCursor()?.restore(target); },
    released(target) { getCursor()?.release(target); },
  };
}

module.exports = { computerUseCodexArgs, cursorHooks };
