import { createHighlighterCoreSync } from "@shikijs/core";
import { createJavaScriptRegexEngine } from "@shikijs/engine-javascript";
import { grammarLoaders } from "./highlight-grammar-loaders.mjs";
import { lightTheme, darkTheme } from "./highlight-themes.mjs";
import { LANGUAGE_ALIASES } from "./pierre-shiki-stream-worker.mjs";
import {
  K as isPlainTextFile,
  U as renderFileAST,
  d as areFileRenderOptionsEqual,
  r as areThemesEqual,
} from "./generated/transcript-rows-v4/rows-cb971281b.mjs";
import { s as getFiletypeFromFileName } from "./generated/transcript-rows-v4/rows-c41eb0199.mjs";
import { u as setCustomExtensionV4 } from "./generated/cds-core/c41eb0199.mjs";
import * as pierreDiffAstV3 from "./generated/transcript-rows/rows-cc8da1d42-BHUuvGrf.mjs";
import * as pierreExtV3 from "./generated/transcript-rows/rows-cbe9ab01c-BTrRO0l3.mjs";

const {
  K: renderDiffAST,
  S: areDiffRenderOptionsEqual,
  X: isPlainTextDiff,
  h: areFilesEqual,
  m: areDiffsEqual,
} = pierreDiffAstV3;

function setCustomExtension(ext, lang) {
  pierreExtV3.a(ext, lang);
  return setCustomExtensionV4(ext, lang);
}

export {
  LANGUAGE_ALIASES,
  areDiffRenderOptionsEqual,
  areDiffsEqual,
  areFileRenderOptionsEqual,
  areFilesEqual,
  areThemesEqual,
  getFiletypeFromFileName,
  isPlainTextDiff,
  isPlainTextFile,
  renderDiffAST,
  renderFileAST,
  setCustomExtension,
};

export const DEFAULT_PIERRE_THEME = Object.freeze({
  light: "claude-light",
  dark: "claude-dark",
});

export const DEFAULT_RENDER_OPTIONS = Object.freeze({
  theme: DEFAULT_PIERRE_THEME,
  useTokenTransformer: false,
  tokenizeMaxLineLength: 1000,
  lineDiffType: "word-alt",
  maxLineDiffLength: 1000,
});

function withPierreAdditions(extraColors) {
  return ({ default: raw }) => ({
    ...raw,
    colors: { ...extraColors, ...raw.colors },
    tokenColors: [
      { scope: "markup.bold", settings: { fontStyle: "bold" } },
      { scope: "markup.strikethrough", settings: { fontStyle: "strikethrough" } },
      ...(raw.tokenColors ?? []),
    ],
  });
}

const BUILTIN_CLAUDE_THEMES = Object.freeze({
  "claude-light": Object.freeze({ ...structuredClone(lightTheme), name: "claude-light" }),
  "claude-dark": Object.freeze({ ...structuredClone(darkTheme), name: "claude-dark" }),
  "code-claude-light": Object.freeze(structuredClone(lightTheme)),
  "code-claude-dark": Object.freeze(structuredClone(darkTheme)),
});

const ASYNC_THEME_LOADERS = Object.freeze({
  __proto__: null,
  // Pierre bundled themes (pure data modules in generated/transcript-rows-v4)
  "pierre-dark": () =>
    import("./generated/transcript-rows-v4/c15c77ef9-BR5UHZ-i.js").then(
      withPierreAdditions({
        "editorBracketHighlight.foreground1": "#ffd452",
        "editorBracketHighlight.foreground2": "#ff678d",
        "editorBracketHighlight.foreground3": "#08c0ef",
        "editorBracketMatch.background": "#07c48040",
        "editorBracketMatch.border": "#07c48099",
        "editor.selectionHighlightBackground": "#07c48040",
      }),
    ),
  "pierre-dark-soft": () => import("./generated/transcript-rows-v4/ccaf42f07-Dp5b2jsQ.js").then((m) => m.default),
  "pierre-dark-vibrant": () => import("./generated/transcript-rows-v4/ccf3e23c5-BCbgYcIN.js").then((m) => m.default),
  "pierre-dark-protanopia-deuteranopia": () =>
    import("./generated/transcript-rows-v4/c56cc7b73-DMmMTL6H.js").then((m) => m.default),
  "pierre-dark-tritanopia": () =>
    import("./generated/transcript-rows-v4/c0e9009b8-iOVh8tPc.js").then((m) => m.default),
  "pierre-light": () =>
    import("./generated/transcript-rows-v4/cb4f243f3--5ow_X-e.js").then(
      withPierreAdditions({
        "editorBracketHighlight.foreground1": "#90720f",
        "editorBracketHighlight.foreground2": "#d32a61",
        "editorBracketHighlight.foreground3": "#0a80a1",
        "editorBracketMatch.background": "#18a46c40",
        "editorBracketMatch.border": "#18a46c",
        "editor.selectionHighlightBackground": "#18a46c40",
      }),
    ),
  "pierre-light-soft": () => import("./generated/transcript-rows-v4/c728a131d-C_P-JdOw.js").then((m) => m.default),
  "pierre-light-vibrant": () => import("./generated/transcript-rows-v4/c794b8655-DX1YdqTi.js").then((m) => m.default),
  "pierre-light-protanopia-deuteranopia": () =>
    import("./generated/transcript-rows-v4/c455b575c-DCjBr7NJ.js").then((m) => m.default),
  "pierre-light-tritanopia": () =>
    import("./generated/transcript-rows-v4/c730dc890-Bfq8jNZN.js").then((m) => m.default),

  // VS Code light/dark aliases
  "vscode-light": () => import("@shikijs/themes/light-plus").then((m) => ({ ...structuredClone(m.default), name: "vscode-light" })),
  "vscode-dark": () => import("@shikijs/themes/dark-plus").then((m) => ({ ...structuredClone(m.default), name: "vscode-dark" })),

  // Standard Shiki themes (literal dynamic imports for clean Vite chunking)
  andromeeda: () => import("@shikijs/themes/andromeeda").then((m) => m.default),
  "aurora-x": () => import("@shikijs/themes/aurora-x").then((m) => m.default),
  "ayu-dark": () => import("@shikijs/themes/ayu-dark").then((m) => m.default),
  "ayu-light": () => import("@shikijs/themes/ayu-light").then((m) => m.default),
  "ayu-mirage": () => import("@shikijs/themes/ayu-mirage").then((m) => m.default),
  "catppuccin-frappe": () => import("@shikijs/themes/catppuccin-frappe").then((m) => m.default),
  "catppuccin-latte": () => import("@shikijs/themes/catppuccin-latte").then((m) => m.default),
  "catppuccin-macchiato": () => import("@shikijs/themes/catppuccin-macchiato").then((m) => m.default),
  "catppuccin-mocha": () => import("@shikijs/themes/catppuccin-mocha").then((m) => m.default),
  "dark-plus": () => import("@shikijs/themes/dark-plus").then((m) => m.default),
  dracula: () => import("@shikijs/themes/dracula").then((m) => m.default),
  "dracula-soft": () => import("@shikijs/themes/dracula-soft").then((m) => m.default),
  "everforest-dark": () => import("@shikijs/themes/everforest-dark").then((m) => m.default),
  "everforest-light": () => import("@shikijs/themes/everforest-light").then((m) => m.default),
  "github-dark": () => import("@shikijs/themes/github-dark").then((m) => m.default),
  "github-dark-default": () => import("@shikijs/themes/github-dark-default").then((m) => m.default),
  "github-dark-dimmed": () => import("@shikijs/themes/github-dark-dimmed").then((m) => m.default),
  "github-dark-high-contrast": () => import("@shikijs/themes/github-dark-high-contrast").then((m) => m.default),
  "github-light": () => import("@shikijs/themes/github-light").then((m) => m.default),
  "github-light-default": () => import("@shikijs/themes/github-light-default").then((m) => m.default),
  "github-light-high-contrast": () => import("@shikijs/themes/github-light-high-contrast").then((m) => m.default),
  "gruvbox-dark-hard": () => import("@shikijs/themes/gruvbox-dark-hard").then((m) => m.default),
  "gruvbox-dark-medium": () => import("@shikijs/themes/gruvbox-dark-medium").then((m) => m.default),
  "gruvbox-dark-soft": () => import("@shikijs/themes/gruvbox-dark-soft").then((m) => m.default),
  "gruvbox-light-hard": () => import("@shikijs/themes/gruvbox-light-hard").then((m) => m.default),
  "gruvbox-light-medium": () => import("@shikijs/themes/gruvbox-light-medium").then((m) => m.default),
  "gruvbox-light-soft": () => import("@shikijs/themes/gruvbox-light-soft").then((m) => m.default),
  horizon: () => import("@shikijs/themes/horizon").then((m) => m.default),
  "horizon-bright": () => import("@shikijs/themes/horizon-bright").then((m) => m.default),
  houston: () => import("@shikijs/themes/houston").then((m) => m.default),
  "kanagawa-dragon": () => import("@shikijs/themes/kanagawa-dragon").then((m) => m.default),
  "kanagawa-lotus": () => import("@shikijs/themes/kanagawa-lotus").then((m) => m.default),
  "kanagawa-wave": () => import("@shikijs/themes/kanagawa-wave").then((m) => m.default),
  laserwave: () => import("@shikijs/themes/laserwave").then((m) => m.default),
  "light-plus": () => import("@shikijs/themes/light-plus").then((m) => m.default),
  "material-theme": () => import("@shikijs/themes/material-theme").then((m) => m.default),
  "material-theme-darker": () => import("@shikijs/themes/material-theme-darker").then((m) => m.default),
  "material-theme-lighter": () => import("@shikijs/themes/material-theme-lighter").then((m) => m.default),
  "material-theme-ocean": () => import("@shikijs/themes/material-theme-ocean").then((m) => m.default),
  "material-theme-palenight": () => import("@shikijs/themes/material-theme-palenight").then((m) => m.default),
  "min-dark": () => import("@shikijs/themes/min-dark").then((m) => m.default),
  "min-light": () => import("@shikijs/themes/min-light").then((m) => m.default),
  monokai: () => import("@shikijs/themes/monokai").then((m) => m.default),
  "night-owl": () => import("@shikijs/themes/night-owl").then((m) => m.default),
  "night-owl-light": () => import("@shikijs/themes/night-owl-light").then((m) => m.default),
  nord: () => import("@shikijs/themes/nord").then((m) => m.default),
  "one-dark-pro": () => import("@shikijs/themes/one-dark-pro").then((m) => m.default),
  "one-light": () => import("@shikijs/themes/one-light").then((m) => m.default),
  plastic: () => import("@shikijs/themes/plastic").then((m) => m.default),
  poimandres: () => import("@shikijs/themes/poimandres").then((m) => m.default),
  red: () => import("@shikijs/themes/red").then((m) => m.default),
  "rose-pine": () => import("@shikijs/themes/rose-pine").then((m) => m.default),
  "rose-pine-dawn": () => import("@shikijs/themes/rose-pine-dawn").then((m) => m.default),
  "rose-pine-moon": () => import("@shikijs/themes/rose-pine-moon").then((m) => m.default),
  "slack-dark": () => import("@shikijs/themes/slack-dark").then((m) => m.default),
  "slack-ochin": () => import("@shikijs/themes/slack-ochin").then((m) => m.default),
  "snazzy-light": () => import("@shikijs/themes/snazzy-light").then((m) => m.default),
  "solarized-dark": () => import("@shikijs/themes/solarized-dark").then((m) => m.default),
  "solarized-light": () => import("@shikijs/themes/solarized-light").then((m) => m.default),
  "synthwave-84": () => import("@shikijs/themes/synthwave-84").then((m) => m.default),
  "tokyo-night": () => import("@shikijs/themes/tokyo-night").then((m) => m.default),
  vesper: () => import("@shikijs/themes/vesper").then((m) => m.default),
  "vitesse-black": () => import("@shikijs/themes/vitesse-black").then((m) => m.default),
  "vitesse-dark": () => import("@shikijs/themes/vitesse-dark").then((m) => m.default),
  "vitesse-light": () => import("@shikijs/themes/vitesse-light").then((m) => m.default),
});

const resolvedThemeCache = new Map(
  Object.entries(BUILTIN_CLAUDE_THEMES).map(([name, theme]) => [name, theme]),
);
const pendingThemeLoads = new Map();

const resolvedLanguageCache = new Map();
const pendingLanguageLoads = new Map();
const failedLanguages = new Set();

export function extractThemeNames(themeOption = DEFAULT_PIERRE_THEME) {
  if (typeof themeOption === "string") return [themeOption];
  const out = [];
  if (typeof themeOption?.dark === "string") out.push(themeOption.dark);
  if (typeof themeOption?.light === "string" && !out.includes(themeOption.light)) out.push(themeOption.light);
  return out;
}

export function getCachedPierreTheme(name) {
  return resolvedThemeCache.get(name);
}

export async function resolvePierreTheme(name) {
  if (typeof name !== "string" || !name) throw new Error("Invalid theme name");
  const hit = resolvedThemeCache.get(name);
  if (hit) return hit;

  let pending = pendingThemeLoads.get(name);
  if (!pending) {
    const loader = ASYNC_THEME_LOADERS[name];
    if (!loader) throw new Error(`Unknown code theme: "${name}"`);
    pending = loader().then((raw) => {
      const theme = structuredClone(raw?.default ?? raw);
      if (theme.name !== name) theme.name = name;
      resolvedThemeCache.set(name, theme);
      return theme;
    });
    pendingThemeLoads.set(name, pending);
    pending.catch(() => {}).finally(() => {
      if (pendingThemeLoads.get(name) === pending) pendingThemeLoads.delete(name);
    });
  }
  return pending;
}

export async function resolvePierreThemes(themeNames) {
  return Promise.all(themeNames.map((name) => resolvePierreTheme(name)));
}

export function getCachedPierreLanguage(lang) {
  return resolvedLanguageCache.get(lang);
}

export async function resolvePierreLanguage(lang) {
  if (typeof lang !== "string" || !lang || lang === "text" || lang === "ansi") return null;
  const hit = resolvedLanguageCache.get(lang);
  if (hit) return hit;

  const canonical = Object.hasOwn(grammarLoaders, lang) ? lang : LANGUAGE_ALIASES[lang];
  if (!canonical || !Object.hasOwn(grammarLoaders, canonical) || failedLanguages.has(canonical)) {
    return null;
  }

  const canonicalHit = resolvedLanguageCache.get(canonical);
  if (canonicalHit) {
    const aliased = { name: lang, data: canonicalHit.data };
    resolvedLanguageCache.set(lang, aliased);
    return aliased;
  }

  let pending = pendingLanguageLoads.get(canonical);
  if (!pending) {
    pending = grammarLoaders[canonical]()
      .then((mod) => {
        const raw = mod?.default ?? mod;
        const data = Array.isArray(raw) ? raw : raw ? [raw] : null;
        if (!data || data.length === 0) throw new Error(`Empty grammar module for "${canonical}"`);
        const record = { name: canonical, data };
        resolvedLanguageCache.set(canonical, record);
        return record;
      })
      .catch(() => {
        failedLanguages.add(canonical);
        return null;
      })
      .finally(() => {
        pendingLanguageLoads.delete(canonical);
      });
    pendingLanguageLoads.set(canonical, pending);
  }

  const resolved = await pending;
  if (!resolved) return null;
  if (lang !== canonical) {
    const aliased = { name: lang, data: resolved.data };
    resolvedLanguageCache.set(lang, aliased);
    return aliased;
  }
  return resolved;
}

export function createSyncThemeShellHighlighter(initialThemes = Object.values(BUILTIN_CLAUDE_THEMES)) {
  return createHighlighterCoreSync({
    themes: initialThemes.map((t) => structuredClone(t)),
    langs: [],
    engine: createJavaScriptRegexEngine({ forgiving: true }),
  });
}

function applyCustomExtensions({ customExtensionsVersion, customExtensionMap }) {
  if (customExtensionsVersion == null && customExtensionMap == null) return;
  if (customExtensionsVersion == null || customExtensionMap == null) {
    throw new Error("Worker request must include both customExtensionsVersion and customExtensionMap");
  }
  const entries =
    customExtensionMap instanceof Map
      ? customExtensionMap.entries()
      : Array.isArray(customExtensionMap)
        ? customExtensionMap
        : typeof customExtensionMap === "object"
          ? Object.entries(customExtensionMap)
          : [];
  for (const [ext, lang] of entries) {
    if (typeof ext === "string" && typeof lang === "string") {
      setCustomExtension(ext, lang);
    }
  }
}

export function createPierreDiffsWorkerHandler(postMessage) {
  let highlighter = null;
  let currentRenderOptions = { ...DEFAULT_RENDER_OPTIONS };
  const loadedThemes = new Set();

  function getOrCreateHighlighter() {
    if (!highlighter) {
      highlighter = createHighlighterCoreSync({
        themes: [],
        langs: [],
        engine: createJavaScriptRegexEngine({ forgiving: true }),
      });
    }
    return highlighter;
  }

  function attachThemes(instance, themes) {
    if (!themes) return;
    const list = Array.isArray(themes) ? themes : [themes];
    for (const entry of list) {
      if (!entry) continue;
      if (typeof entry === "object" && typeof entry.name === "string") {
        if (!loadedThemes.has(entry.name)) {
          instance.loadThemeSync(structuredClone(entry));
          loadedThemes.add(entry.name);
        }
        if (!resolvedThemeCache.has(entry.name)) {
          resolvedThemeCache.set(entry.name, entry);
        }
      }
    }
  }

  async function ensureOptionThemesLoaded(instance, themeOption) {
    for (const themeName of extractThemeNames(themeOption)) {
      if (!loadedThemes.has(themeName)) {
        const themeObj = await resolvePierreTheme(themeName);
        if (!loadedThemes.has(themeObj.name)) {
          instance.loadThemeSync(structuredClone(themeObj));
          loadedThemes.add(themeObj.name);
        }
      }
    }
  }

  function attachLanguages(instance, resolvedLanguages) {
    if (!resolvedLanguages) return;
    const list = Array.isArray(resolvedLanguages) ? resolvedLanguages : [resolvedLanguages];
    for (const entry of list) {
      if (!entry) continue;
      const defs = Array.isArray(entry)
        ? entry
        : Array.isArray(entry.data)
          ? entry.data
          : Array.isArray(entry.default)
            ? entry.default
            : typeof entry === "object" && entry.scopeName
              ? [entry]
              : [];
      if (defs.length > 0) {
        instance.loadLanguageSync(defs);
      }
    }
  }

  async function ensureLanguageOnInstance(instance, lang) {
    if (!lang || lang === "text" || lang === "ansi") return "text";
    if (instance.getLoadedLanguages().includes(lang)) return lang;
    const resolved = await resolvePierreLanguage(lang);
    if (resolved?.data) {
      instance.loadLanguageSync(resolved.data);
    }
    return instance.getLoadedLanguages().includes(lang) ? lang : "text";
  }

  async function handleInitialize(req) {
    const instance = getOrCreateHighlighter();
    applyCustomExtensions(req);
    attachThemes(instance, req.resolvedThemes);
    attachLanguages(instance, req.resolvedLanguages);
    if (req.renderOptions && typeof req.renderOptions === "object") {
      currentRenderOptions = { ...DEFAULT_RENDER_OPTIONS, ...req.renderOptions };
    }
    await ensureOptionThemesLoaded(instance, currentRenderOptions.theme);
    postMessage({
      type: "success",
      id: req.id,
      requestType: "initialize",
      sentAt: Date.now(),
    });
  }

  async function handleSetRenderOptions(req) {
    const instance = getOrCreateHighlighter();
    attachThemes(instance, req.resolvedThemes);
    if (req.renderOptions && typeof req.renderOptions === "object") {
      currentRenderOptions = { ...currentRenderOptions, ...req.renderOptions };
    }
    await ensureOptionThemesLoaded(instance, currentRenderOptions.theme);
    postMessage({
      type: "success",
      id: req.id,
      requestType: "set-render-options",
      sentAt: Date.now(),
    });
  }

  async function handleFile(req) {
    const instance = getOrCreateHighlighter();
    applyCustomExtensions(req);
    attachLanguages(instance, req.resolvedLanguages);
    const fileOptions = {
      theme: currentRenderOptions.theme,
      useTokenTransformer: currentRenderOptions.useTokenTransformer,
      tokenizeMaxLineLength: currentRenderOptions.tokenizeMaxLineLength,
    };
    await ensureOptionThemesLoaded(instance, fileOptions.theme);

    const rawFile = req.file;
    const targetLang = rawFile.lang ?? getFiletypeFromFileName(rawFile.name ?? "");
    const activeLang = await ensureLanguageOnInstance(instance, targetLang);
    const safeFile = activeLang === targetLang ? rawFile : { ...rawFile, lang: activeLang };

    const result = renderFileAST(safeFile, instance, fileOptions);
    postMessage({
      type: "success",
      requestType: "file",
      id: req.id,
      result,
      options: fileOptions,
      sentAt: Date.now(),
    });
  }

  async function handleDiff(req) {
    const instance = getOrCreateHighlighter();
    applyCustomExtensions(req);
    attachLanguages(instance, req.resolvedLanguages);
    const diffOptions = { ...currentRenderOptions };
    await ensureOptionThemesLoaded(instance, diffOptions.theme);

    const rawDiff = req.diff;
    const addLang = rawDiff.lang ?? getFiletypeFromFileName(rawDiff.name ?? "");
    const delLang =
      rawDiff.lang ?? (rawDiff.prevName == null ? addLang : getFiletypeFromFileName(rawDiff.prevName));
    const activeAddLang = await ensureLanguageOnInstance(instance, addLang);
    const activeDelLang = delLang === addLang ? activeAddLang : await ensureLanguageOnInstance(instance, delLang);

    let safeDiff = rawDiff;
    if (rawDiff.lang != null) {
      if (activeAddLang !== rawDiff.lang) safeDiff = { ...rawDiff, lang: activeAddLang };
    } else if (activeAddLang !== addLang || activeDelLang !== delLang) {
      safeDiff = {
        ...rawDiff,
        ...(activeAddLang !== addLang ? { name: "plain.txt" } : {}),
        ...(rawDiff.prevName != null && activeDelLang !== delLang ? { prevName: "plain.txt" } : {}),
      };
    }

    const result = renderDiffAST(safeDiff, instance, diffOptions);
    postMessage({
      type: "success",
      requestType: "diff",
      id: req.id,
      result,
      options: diffOptions,
      sentAt: Date.now(),
    });
  }

  async function dispatch(req) {
    try {
      switch (req?.type) {
        case "initialize":
          await handleInitialize(req);
          break;
        case "set-render-options":
          await handleSetRenderOptions(req);
          break;
        case "file":
          await handleFile(req);
          break;
        case "diff":
          await handleDiff(req);
          break;
        default:
          throw new Error(`Unknown request type: ${req?.type}`);
      }
    } catch (error) {
      postMessage({
        type: "error",
        id: req?.id,
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
      });
    }
  }

  let queue = Promise.resolve();
  function onMessage(req) {
    queue = queue.then(() => dispatch(req));
    return queue;
  }

  function dispose() {
    loadedThemes.clear();
    highlighter?.dispose?.();
    highlighter = null;
  }

  return {
    onMessage,
    dispose,
    getRenderOptions: () => ({ ...currentRenderOptions }),
    getLoadedThemes: () => [...loadedThemes],
    getLoadedLanguages: () => (highlighter ? highlighter.getLoadedLanguages() : []),
  };
}

const isDedicatedWorkerScope =
  typeof WorkerGlobalScope !== "undefined" &&
  typeof self !== "undefined" &&
  self instanceof WorkerGlobalScope;

if (isDedicatedWorkerScope) {
  const handler = createPierreDiffsWorkerHandler((msg) => self.postMessage(msg));
  self.addEventListener("message", (event) => {
    handler.onMessage(event.data);
  });
}
