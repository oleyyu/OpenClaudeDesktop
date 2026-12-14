// The appearance a window's <html> carries (main window App and popped-out pane windows alike): Settings ›
// Appearance's interface font, code font, code themes, Reduce motion and transcript text size/width. Official
// windows share one renderer and a popout copies the opener's html attributes and these properties (cd377abb5
// Yn over qn/Jn); a local pane window is its own renderer, so it writes the same attributes from the same saved
// preferences (electron/preferences.mjs appearancePreferences) through this one function.

/** Official rg/sR: cds-root's data-font — anthropic → "sans", otherwise the system branch. */
export const cdsFontFor = (prefs) => (prefs?.interfaceFont === "anthropic" ? "sans" : "system");

export const PERSISTED_INTERFACE_FONT_KEY = "persisted.interface-font";
export const CHAT_FONT_STORAGE_KEY = "customStyles:chatFont";
export const FONT_CHANGE_EVENT = "openclaude-font-change";

const EXPLICIT_INTERFACE_FONTS = Object.freeze({ anthropic: false, system: true, dyslexic: true, atkinson: true });
const CHAT_FONT_VARS = Object.freeze({
  serif: Object.freeze({ user: "--font-sans-serif", claude: "--font-serif" }),
  sans: Object.freeze({ user: "--font-ui", claude: "--font-ui" }),
  system: Object.freeze({ user: "--font-system", claude: "--font-system" }),
  atkinson: Object.freeze({ user: "--font-atkinson-hyperlegible", claude: "--font-atkinson-hyperlegible" }),
  dyslexia: Object.freeze({ user: "--font-ui-dyslexic", claude: "--font-ui-dyslexic" }),
});
const VALID_CHAT_FONTS = new Set(["default", ...Object.keys(CHAT_FONT_VARS)]);

function readStorageItem(storage, key) {
  try { return storage?.getItem?.(key) ?? null; } catch { return null; }
}

/** Read the persisted Chat font choice (localStorage "customStyles:chatFont", JSON-encoded or bare string). */
export function readChatFont(storage) {
  const raw = readStorageItem(storage, CHAT_FONT_STORAGE_KEY);
  if (typeof raw !== "string" || !raw) return "default";
  let value = raw;
  try {
    const parsed = JSON.parse(raw);
    if (typeof parsed === "string") value = parsed;
  } catch {}
  return VALID_CHAT_FONTS.has(value) ? value : "default";
}

/**
 * Official Desktop interface font resolution (shared-1 p_/vb/Wg/U_/HN/qf, shared-92 Ab/Sb/Nb):
 * when the stored choice is "anthropic" (the legacy/default value written by Settings › Default) and no explicit
 * "anthropic" override is persisted in localStorage["persisted.interface-font"], Desktop resolves "default" to "system"
 * (PingFang SC / system-ui with desktop variable weights, matching official Claude Desktop).
 */
export function resolveInterfaceFont(storedFont, storage) {
  const font = typeof storedFont === "string" && Object.hasOwn(EXPLICIT_INTERFACE_FONTS, storedFont) ? storedFont : "anthropic";
  if (EXPLICIT_INTERFACE_FONTS[font]) return font;
  const persisted = readStorageItem(storage, PERSISTED_INTERFACE_FONT_KEY);
  if (persisted === "anthropic") return "anthropic";
  if (persisted === null && readChatFont(storage) === "sans") return "anthropic";
  return "system";
}

/**
 * Official Desktop chat/reply font resolution (shared-41 $n/dH/Xk, shared-48 Pz/WS/yY, shared-92 ob/sb/hb):
 * on Desktop, "default" and "sans" follow the interface font (--cds-font-sans) with data-reply-face="interface",
 * avoiding the Songti SC serif fallback from :root { --font-claude-response: var(--font-anthropic-serif) }.
 */
export function resolveChatFont(choice) {
  const normalized = VALID_CHAT_FONTS.has(choice) ? choice : "default";
  if (normalized === "default" || normalized === "sans") {
    return { user: "--cds-font-sans", claude: "--cds-font-sans", replyFace: "interface" };
  }
  const vars = CHAT_FONT_VARS[normalized];
  return { user: vars.user, claude: vars.claude, replyFace: normalized };
}

/** Write --font-user-message, --font-claude-response and data-reply-face onto root (document.documentElement). */
export function applyChatFontRoot(root, storage) {
  const resolved = resolveChatFont(readChatFont(storage));
  if (!root) return resolved;
  const userVar = `var(${resolved.user})`;
  const claudeVar = `var(${resolved.claude})`;
  if (root.style?.setProperty) {
    if (root.style.getPropertyValue?.("--font-user-message") !== userVar) root.style.setProperty("--font-user-message", userVar);
    if (root.style.getPropertyValue?.("--font-claude-response") !== claudeVar) root.style.setProperty("--font-claude-response", claudeVar);
  }
  if (root.setAttribute) {
    if (root.getAttribute?.("data-reply-face") !== resolved.replyFace) root.setAttribute("data-reply-face", resolved.replyFace);
  } else if (root.dataset) {
    root.dataset.replyFace = resolved.replyFace;
  }
  return resolved;
}

/**
 * Write prefs onto root (document.documentElement). setThemes is code-theme-store setCodeThemes (the renderer's
 * tokenizer pair; it returns the normalized pair) and colors the generated code-theme-colors table.
 * Returns the code theme pair in effect.
 */
export function applyAppearanceRoot(root, prefs, { setThemes, colors, storage } = {}) {
  root.dataset.localMotion = prefs.motion;
  // shared-20 Gh (3.6556.2): html carries the transcript text size and width as data-chat-text-size / data-transcript-width
  // (s / m / l), which the loaded CSS keys on (c6a992d55 [data-chat-text-size=s] .epitaxy-root --prompt-text-size, Cg's
  // [[data-transcript-width=m]_&]:[--max-content-width…], the session rail measure) and the host's own rules follow.
  root.dataset.chatTextSize = prefs.transcriptSize;
  root.dataset.transcriptWidth = prefs.transcriptWidth;
  // scroll-shared-10-current.js:17688-17708 CM/DM: the in-app Reduce motion setting is html[data-reduce-motion="true"],
  // which the loaded CSS's motion-reduce variants and local reduce rules key on; data-local-motion stays as an alias
  // for the older local rules.
  if (prefs.motion === "reduce") root.dataset.reduceMotion = "true";
  else delete root.dataset.reduceMotion;
  root.toggleAttribute("data-system-font", prefs.interfaceFont === "system");
  root.toggleAttribute("data-dyslexic-font", prefs.interfaceFont === "dyslexic");
  root.toggleAttribute("data-atkinson-font", prefs.interfaceFont === "atkinson");
  root.dataset.font = cdsFontFor(prefs);
  applyChatFontRoot(root, storage ?? (() => { try { return globalThis.localStorage ?? null; } catch { return null; } })());
  for (const key of ["--cds-font-code", "--cds-font-mono"]) {
    if (prefs.codeFont) root.style.setProperty(key, JSON.stringify(prefs.codeFont) + ", anthropic-mono, monospace");
    else root.style.removeProperty(key);
  }
  // Official c6e73333a: the selected themes' editor/selection colors become --code-theme-* variables; the worker
  // tokenizes under the same pair.
  const pair = setThemes({ light: prefs.codeThemeLight, dark: prefs.codeThemeDark });
  // c66fe388e he(): html carries the pair as data-code-theme-light/-dark, which the claude-light/claude-dark code-box
  // ring keys on (design-system.css:56758-56768).
  root.dataset.codeThemeLight = pair.light;
  root.dataset.codeThemeDark = pair.dark;
  for (const mode of ["light", "dark"]) {
    const entry = colors[pair[mode]];
    if (!entry) continue;
    root.style.setProperty(`--code-theme-${mode}-bg`, entry.bg);
    root.style.setProperty(`--code-theme-${mode}-fg`, entry.fg);
    root.style.setProperty(`--code-theme-${mode}-selection-bg`, entry.selection);
  }
  if (colors[pair.light] && colors[pair.dark])
    root.style.setProperty("--cds-code-text-selection-bg", `light-dark(${colors[pair.light].selection}, ${colors[pair.dark].selection})`);
  return pair;
}
