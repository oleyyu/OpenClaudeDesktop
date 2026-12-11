import { normalizeCodeThemes } from "./code-theme-catalog.mjs";
import { BUNDLED_LANGUAGES } from "./highlight-languages.mjs";

// Local resource limits, deliberately stricter than the official file viewer.
export const HIGHLIGHT_LIMITS = Object.freeze({
  maxCodeUnits: 100_000, maxLines: 2_000, maxLineUnits: 1_000,
  maxTokens: 16_000, maxResultBytes: 2_000_000,
  deadlineMs: 1_500, maxQueued: 8, maxCacheEntries: 16, maxCacheBytes: 1_000_000,
  idleMs: 30_000,
});
// code-language-current.js:18-28 (`s`, `c`) and :62-81 (h): a label is trimmed
// and lowercased (empty reads as text), mapped through the extra alias table,
// then either a reserved plain language ('text', 'ansi') or one of the 235
// bundled grammars by id or alias (c5a058668 bundledLanguagesInfo). Anything
// else is unknown (null) and stays plain. Aliases resolve to the grammar id,
// so the worker loads and caches one grammar per id.
const EXTRA_ALIASES = Object.freeze({ env: "dotenv", fortran: "fortran-free-form", golang: "go", pwsh: "powershell",
  svg: "xml", systemverilog: "system-verilog", txt: "text", vba: "vb", vbnet: "vb" });
export const PLAIN_LANGUAGES = Object.freeze(["text", "ansi"]);
const bundled = new Map();
for (const [id, ...names] of BUNDLED_LANGUAGES) { bundled.set(id, id); for (const name of names) bundled.set(name, id); }
export function normalizeLanguage(language) {
  if (language != null && typeof language !== "string") return null;
  const label = (language ?? "").trim().toLowerCase() || "text";
  const name = Object.hasOwn(EXTRA_ALIASES, label) ? EXTRA_ALIASES[label] : label;
  if (PLAIN_LANGUAGES.includes(name)) return name;
  return bundled.get(name) ?? null;
}
export const isPlainLanguage = (language) => PLAIN_LANGUAGES.includes(language);
export const plainResult = (reason) => ({ status: "plain", reason });

// The Chat surface's fixed pair: official 4.16336.0 shared-11 rl tokenizes every Chat markdown fence under ks(mode) =
// claude-chat-dark / claude-chat-light (ws(Ss) / ws(Cs)), never the Code theme setting. Those are the same nineteen
// rules and palettes the stream workers register as stream-claude-dark / stream-claude-light (highlight-themes.mjs),
// which the settled worker's engine also registers eagerly, so the settled request names them directly.
export const CHAT_CODE_THEMES = Object.freeze({ light: "stream-claude-light", dark: "stream-claude-dark" });
const isChatThemes = (themes) => themes?.light === CHAT_CODE_THEMES.light && themes?.dark === CHAT_CODE_THEMES.dark;

// `themes` is the selected {light, dark} catalog pair (or CHAT_CODE_THEMES); it is part of the
// service cache key so a theme change re-requests tokens instead of reusing
// colors computed for another theme. Unknown ids fall back to the Claude pair.
export function prepareHighlight({ text, language, isFrontier = false, languageSettled = true, themes } = {}) {
  if (isFrontier) return plainResult("streaming");
  if (!languageSettled) return plainResult("unsettled-language");
  if (typeof text !== "string") return plainResult("invalid-text");
  if (!text) return plainResult("empty");
  const normalized = normalizeLanguage(language);
  if (!normalized) return plainResult("unknown-language");
  if (isPlainLanguage(normalized)) return plainResult("plain-language");
  if (text.length > HIGHLIGHT_LIMITS.maxCodeUnits) return plainResult("code-limit");
  // An entire long-line block stays plain. Skipping a line inside a grammar may
  // lose a multiline string/comment boundary and color subsequent lines wrongly.
  const lines = text.split(/\r\n|\n|\r/);
  if (lines.length > HIGHLIGHT_LIMITS.maxLines) return plainResult("line-count-limit");
  if (lines.some((line) => line.length > HIGHLIGHT_LIMITS.maxLineUnits)) return plainResult("line-length-limit");
  return { status: "eligible", language: normalized, text, themes: isChatThemes(themes) ? CHAT_CODE_THEMES : normalizeCodeThemes(themes) };
}
export function highlightKey(prepared) {
  return `${prepared.language}\0${prepared.themes.light}\0${prepared.themes.dark}\0${prepared.text}`;
}

const colorPattern = /^#[0-9a-f]{6}(?:[0-9a-f]{2})?$/i;
function validStyle(style) {
  return style && typeof style === "object" && typeof style.color === "string" && colorPattern.test(style.color)
    && Number.isInteger(style.fontStyle) && style.fontStyle >= 0 && style.fontStyle <= 15
    && Object.keys(style).length === 2
    && Object.keys(style).every((key) => key === "color" || key === "fontStyle");
}

export function isValidToken(token) {
  return Boolean(
    token &&
    typeof token === "object" &&
    typeof token.text === "string" &&
    token.text.length > 0 &&
    validStyle(token.light) &&
    validStyle(token.dark) &&
    Object.keys(token).length === 3 &&
    Object.keys(token).every((key) => key === "text" || key === "light" || key === "dark"),
  );
}

function jsonStringUnits(text) {
  let units = 2 + text.length;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code === 0x22 || code === 0x5c || code === 0x08 || code === 0x09 || code === 0x0a || code === 0x0c || code === 0x0d) {
      units += 1;
    } else if (code < 0x20) {
      units += 5;
    } else if (code >= 0xd800 && code <= 0xdbff) {
      const next = i + 1 < text.length ? text.charCodeAt(i + 1) : 0;
      if (next >= 0xdc00 && next <= 0xdfff) i += 1;
      else units += 5;
    } else if (code >= 0xdc00 && code <= 0xdfff) {
      units += 5;
    }
  }
  return units;
}

function styleJsonUnits(style) {
  return 25 + style.color.length + (style.fontStyle >= 10 ? 2 : 1);
}

export function tokenJsonUnits(token) {
  return 26 + jsonStringUnits(token.text) + styleJsonUnits(token.light) + styleJsonUnits(token.dark);
}

export function tokensUtf16Bytes(tokenCount, sumTokenJsonUnits) {
  return (tokenCount === 0 ? 2 : 1 + tokenCount + sumTokenJsonUnits) * 2;
}

export function validateTokens(tokens, original) {
  if (!Array.isArray(tokens) || tokens.length > HIGHLIGHT_LIMITS.maxTokens) return false;
  let offset = 0;
  let jsonUnits = 0;
  for (const token of tokens) {
    if (!isValidToken(token) || !original.startsWith(token.text, offset)) return false;
    offset += token.text.length;
    if (offset > original.length) return false;
    jsonUnits += tokenJsonUnits(token);
  }
  return offset === original.length && tokensUtf16Bytes(tokens.length, jsonUnits) <= HIGHLIGHT_LIMITS.maxResultBytes;
}

export const STREAM_LINES_SYMBOL = Symbol.for("openclaude.streamHighlightLines");

export function splitTokensIntoLines(tokens) {
  if (!Array.isArray(tokens)) return null;
  if (tokens.length === 0) return [];
  const lines = [];
  let current = [];
  for (const token of tokens) {
    current.push(token);
    if (typeof token?.text === "string" && token.text.endsWith("\n")) {
      lines.push(current);
      current = [];
    }
  }
  if (current.length > 0) lines.push(current);
  return lines;
}

const TOKEN_CSS_CACHE = new WeakMap();

export function tokenCSS(token) {
  if (token && typeof token === "object") {
    const cached = TOKEN_CSS_CACHE.get(token);
    if (cached !== undefined) return cached;
  }
  const values = {};
  for (const theme of ["light", "dark"]) {
    const { color, fontStyle } = token[theme];
    values[`--sch-${theme}`] = color;
    values[`--sch-${theme}-style`] = fontStyle & 1 ? "italic" : "normal";
    values[`--sch-${theme}-weight`] = fontStyle & 2 ? "bold" : "normal";
    values[`--sch-${theme}-decoration`] = [fontStyle & 4 ? "underline" : "", fontStyle & 8 ? "line-through" : ""].filter(Boolean).join(" ") || "none";
  }
  const frozen = Object.freeze(values);
  if (token && typeof token === "object") {
    TOKEN_CSS_CACHE.set(token, frozen);
  }
  return frozen;
}
