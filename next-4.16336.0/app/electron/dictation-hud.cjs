// Floating translucent Dictation Pill HUD (official Claude Desktop 19.39161.1 Sable Otter HUD / DictationBar).
// Shown at bottom-center of the active display during global hold-to-dictate without stealing focus from the user's app.
"use strict";

const HUD_WIDTH = 420;
const HUD_HEIGHT = 76;
const BOTTOM_MARGIN = 36;

function hudHtml() {
  return `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'">
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body { width: 100%; height: 100%; background: transparent; overflow: hidden; font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "PingFang SC", sans-serif; -webkit-user-select: none; }
  .wrap { display: flex; align-items: center; justify-content: center; width: 100%; height: 100%; padding: 8px; }
  .pill {
    display: flex; align-items: center; gap: 12px; max-width: 100%; min-width: 176px; height: 48px; padding: 0 18px;
    border-radius: 999px;
    background: rgba(24, 24, 23, 0.88);
    backdrop-filter: blur(22px) saturate(160%);
    -webkit-backdrop-filter: blur(22px) saturate(160%);
    border: 1px solid rgba(255, 255, 255, 0.14);
    box-shadow: 0 10px 30px rgba(0, 0, 0, 0.34), inset 0 1px 0 rgba(255, 255, 255, 0.08);
    color: #f5f4f0;
    transition: opacity 140ms ease, transform 160ms cubic-bezier(0.2, 0.8, 0.2, 1);
  }
  .pill[data-mode="talk"] { border-color: rgba(217, 119, 87, 0.55); box-shadow: 0 10px 32px rgba(217, 119, 87, 0.24), inset 0 1px 0 rgba(255, 255, 255, 0.1); }
  .pill[data-state="error"] { border-color: rgba(239, 68, 68, 0.6); }
  .orbs { display: flex; align-items: center; gap: 3px; height: 22px; flex: none; }
  .orb { width: 3.5px; height: 6px; border-radius: 999px; background: #d97757; transition: height 75ms ease-out, opacity 120ms ease; }
  .pill[data-state="finishing"] .orb { background: #e8a48c; opacity: 0.7; }
  .pill[data-state="done"] .orb { background: #4ade80; height: 6px !important; }
  .pill[data-state="error"] .orb { background: #f87171; height: 6px !important; }
  .copy { display: flex; flex-direction: column; min-width: 0; gap: 1px; }
  .text { font-size: 13.5px; line-height: 1.25; font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 310px; }
  .sub { font-size: 11px; line-height: 1.2; color: rgba(245, 244, 240, 0.62); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
</style>
</head>
<body>
  <div class="wrap">
    <div class="pill" id="pill" data-state="recording" data-mode="dictate">
      <div class="orbs" id="orbs">
        <span class="orb"></span><span class="orb"></span><span class="orb"></span><span class="orb"></span><span class="orb"></span>
      </div>
      <div class="copy">
        <div class="text" id="text">Listening…</div>
        <div class="sub" id="sub"></div>
      </div>
    </div>
  </div>
  <script>
    const pill = document.getElementById("pill");
    const textEl = document.getElementById("text");
    const subEl = document.getElementById("sub");
    const orbs = [...document.querySelectorAll(".orb")];
    const weights = [0.55, 0.85, 1.0, 0.82, 0.52];
    let targetLevel = 0;
    let currentLevel = 0;
    let currentState = "recording";
    let rafId = 0;
    function renderOrbs(now) {
      const target = currentState === "recording" ? targetLevel : 0;
      currentLevel += (target - currentLevel) * (target > currentLevel ? 0.36 : 0.14);
      const t = now / 160;
      orbs.forEach((orb, i) => {
        const wave = currentState === "recording" ? 0.25 + 0.75 * Math.abs(Math.sin(t + i * 0.9)) : 0.18;
        const h = 5 + (16 * weights[i]) * Math.max(0.18, currentLevel * 0.92 + wave * (currentState === "recording" ? 0.24 : 0.08));
        orb.style.height = h.toFixed(1) + "px";
      });
      if (currentState === "recording" || currentLevel > 0.01) {
        rafId = requestAnimationFrame(renderOrbs);
      } else {
        rafId = 0;
      }
    }
    window.__updateHud = function(state) {
      if (!state) return;
      currentState = state.state || "recording";
      pill.dataset.state = currentState;
      pill.dataset.mode = state.mode || "dictate";
      targetLevel = Math.max(0, Math.min(1, Number(state.level) || 0));
      if (!rafId) rafId = requestAnimationFrame(renderOrbs);
      const rawText = state.text || state.placeholder || "Listening…";
      const live = currentState === "recording" || currentState === "finishing";
      textEl.textContent = live && rawText.length > 64 ? "…" + rawText.slice(-63) : rawText;
      subEl.textContent = state.subtitle || "";
      subEl.style.display = state.subtitle ? "block" : "none";
    };
  </script>
</body>
</html>`;
}

function createDictationHud({ BrowserWindow, screen, platform = process.platform }) {
  let win = null;
  let ready = false;
  let hideTimer = null;

  const live = () => !!win && !win.isDestroyed();

  function positionOnActiveDisplay() {
    if (!live()) return;
    try {
      const point = screen.getCursorScreenPoint();
      const display = screen.getDisplayNearestPoint(point) || screen.getPrimaryDisplay();
      const { x, y, width, height } = display.workArea;
      win.setPosition(Math.round(x + (width - HUD_WIDTH) / 2), Math.round(y + height - HUD_HEIGHT - BOTTOM_MARGIN));
    } catch {}
  }

  function ensure() {
    if (live()) return win;
    win = new BrowserWindow({
      width: HUD_WIDTH,
      height: HUD_HEIGHT,
      frame: false,
      transparent: true,
      backgroundColor: "#00000000",
      hasShadow: false,
      resizable: false,
      minimizable: false,
      maximizable: false,
      closable: false,
      focusable: false,
      skipTaskbar: true,
      hiddenInMissionControl: true,
      type: platform === "darwin" ? "panel" : undefined,
      show: false,
      webPreferences: { sandbox: true, nodeIntegration: false, contextIsolation: true },
    });
    win.setIgnoreMouseEvents(true);
    win.setAlwaysOnTop(true, "pop-up-menu");
    win.setVisibleOnAllWorkspaces?.(true, { visibleOnFullScreen: true });
    ready = false;
    win.once("ready-to-show", () => { ready = true; });
    win.on("closed", () => { win = null; ready = false; });
    void win.loadURL("data:text/html;charset=utf-8," + encodeURIComponent(hudHtml())).catch(() => {});
    return win;
  }

  function push(payload) {
    if (!live()) return;
    const code = `window.__updateHud && window.__updateHud(${JSON.stringify(payload)});`;
    if (ready) {
      win.webContents.executeJavaScript(code).catch(() => {});
    } else {
      win.once("ready-to-show", () => {
        if (live()) win.webContents.executeJavaScript(code).catch(() => {});
      });
    }
  }

  function show(payload) {
    clearTimeout(hideTimer);
    hideTimer = null;
    const w = ensure();
    positionOnActiveDisplay();
    push(payload);
    if (!w.isVisible()) w.showInactive();
  }

  function update(payload) {
    if (!live()) return;
    push(payload);
  }

  function hide(delayMs = 0) {
    clearTimeout(hideTimer);
    if (delayMs > 0) {
      hideTimer = setTimeout(() => { hideTimer = null; if (live()) win.hide(); }, delayMs);
      return;
    }
    if (live()) win.hide();
  }

  function dispose() {
    clearTimeout(hideTimer);
    hideTimer = null;
    if (live()) {
      try { win.closable = true; } catch {}
      win.destroy();
    }
    win = null;
    ready = false;
  }

  return { show, update, hide, dispose, visible: () => live() && win.isVisible() };
}

module.exports = { createDictationHud, hudHtml, HUD_WIDTH, HUD_HEIGHT };
