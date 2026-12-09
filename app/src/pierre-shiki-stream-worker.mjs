import { createHighlighterCoreSync } from "@shikijs/core";
import { createJavaScriptRegexEngine } from "@shikijs/engine-javascript";
import { grammarLoaders } from "./highlight-grammar-loaders.mjs";

// Official built-in chat stream palettes (highlightWorker-B_VjVVFw.js / rows-shared-10 ju).
const CHAT_DARK_PALETTE = {
  fg: "hsl(220, 15%, 93%)",
  comment: "hsl(220, 10%, 55%)",
  punctuation: "hsl(220, 15%, 85%)",
  keyword: "hsl(280, 85%, 72%)",
  string: "hsl(95, 75%, 65%)",
  regex: "hsl(95, 70%, 63%)",
  number: "hsl(180, 80%, 65%)",
  property: "hsl(355, 85%, 72%)",
  attrName: "hsl(355, 80%, 70%)",
  function: "hsl(210, 100%, 72%)",
  variable: "hsl(30, 95%, 68%)",
  parameter: "hsl(30, 90%, 67%)",
};

const CHAT_LIGHT_PALETTE = {
  fg: "hsl(220, 20%, 10%)",
  comment: "hsl(220, 10%, 48%)",
  punctuation: "hsl(220, 15%, 20%)",
  keyword: "hsl(280, 100%, 38%)",
  string: "hsl(120, 100%, 25%)",
  regex: "hsl(120, 90%, 27%)",
  number: "hsl(180, 100%, 25%)",
  property: "hsl(355, 90%, 38%)",
  attrName: "hsl(355, 85%, 40%)",
  function: "hsl(215, 100%, 38%)",
  variable: "hsl(25, 100%, 35%)",
  parameter: "hsl(25, 95%, 37%)",
};

function buildChatStreamTheme(name, type, palette) {
  return {
    name,
    type,
    fg: palette.fg,
    bg: "transparent",
    settings: [
      { settings: { foreground: palette.fg } },
      { scope: ["comment", "punctuation.definition.comment"], settings: { foreground: palette.comment } },
      { scope: ["punctuation", "meta.brace", "entity.name.namespace"], settings: { foreground: palette.punctuation } },
      { scope: ["keyword", "storage", "variable.language"], settings: { foreground: palette.keyword } },
      { scope: ["keyword.operator"], settings: { foreground: palette.fg } },
      {
        scope: [
          "keyword.operator.expression",
          "keyword.operator.new",
          "keyword.operator.word",
          "keyword.operator.logical.python",
        ],
        settings: { foreground: palette.keyword },
      },
      { scope: ["string", "punctuation.definition.string"], settings: { foreground: palette.string } },
      { scope: ["string.regexp"], settings: { foreground: palette.regex } },
      {
        scope: ["constant.numeric", "constant.language", "constant.character", "constant.other.symbol"],
        settings: { foreground: palette.number },
      },
      {
        scope: ["entity.name.tag", "support.type.property-name", "meta.object-literal.key"],
        settings: { foreground: palette.property },
      },
      { scope: ["entity.other.attribute-name"], settings: { foreground: palette.attrName } },
      { scope: ["entity.name.function", "support.function"], settings: { foreground: palette.function } },
      { scope: ["variable.parameter"], settings: { foreground: palette.parameter } },
      { scope: ["variable.other.normal", "punctuation.definition.variable"], settings: { foreground: palette.variable } },
      {
        scope: ["entity.name.type", "entity.name.class", "entity.other.inherited-class", "support.class", "support.type"],
        settings: { foreground: palette.variable },
      },
      { scope: ["markup.deleted"], settings: { foreground: palette.property } },
      { scope: ["markup.inserted"], settings: { foreground: palette.string } },
      { scope: ["markup.underline.link"], settings: { foreground: palette.number } },
      { scope: ["keyword.other.important"], settings: { foreground: palette.property, fontStyle: "bold" } },
    ],
  };
}

const BUILTIN_THEMES = [
  buildChatStreamTheme("claude-chat-dark", "dark", CHAT_DARK_PALETTE),
  buildChatStreamTheme("claude-chat-light", "light", CHAT_LIGHT_PALETTE),
];

export const LANGUAGE_ALIASES = Object.freeze({
  __proto__: null,
  "1c": "bsl",
  "1c-query": "sdbl",
  adoc: "asciidoc",
  bash: "shellscript",
  batch: "bat",
  be: "berry",
  bird: "bird2",
  "c#": "csharp",
  "c++": "cpp",
  cdc: "cadence",
  cjs: "javascript",
  clj: "clojure",
  "closure-templates": "soy",
  cmd: "vb",
  coffeescript: "coffee",
  console: "shellsession",
  cql: "cypher",
  cs: "csharp",
  cts: "typescript",
  dockerfile: "docker",
  elisp: "emacs-lisp",
  erl: "erlang",
  f: "fortran-fixed-form",
  f03: "fortran-free-form",
  f08: "fortran-free-form",
  f18: "fortran-free-form",
  f77: "fortran-fixed-form",
  f90: "fortran-free-form",
  f95: "fortran-free-form",
  "f#": "fsharp",
  for: "fortran-fixed-form",
  fs: "fsharp",
  fsl: "jssm",
  ftl: "fluent",
  gd: "gdscript",
  gjs: "glimmer-js",
  gql: "graphql",
  gts: "glimmer-ts",
  hbs: "handlebars",
  hs: "haskell",
  jade: "pug",
  jl: "julia",
  js: "javascript",
  kql: "kusto",
  kt: "kotlin",
  kts: "kotlin",
  lean4: "lean",
  lisp: "common-lisp",
  lit: "ts-tags",
  makefile: "make",
  mbt: "moonbit",
  mbti: "moonbit",
  md: "markdown",
  mediawiki: "wikitext",
  mips: "mipsasm",
  mjs: "javascript",
  mmd: "mermaid",
  mts: "typescript",
  nar: "narrat",
  nf: "nextflow",
  nu: "nushell",
  objc: "objective-c",
  perl6: "raku",
  pot: "po",
  potx: "po",
  properties: "ini",
  protobuf: "proto",
  ps: "powershell",
  ps1: "powershell",
  py: "python",
  ql: "codeql",
  rb: "ruby",
  regex: "regexp",
  rs: "rust",
  scad: "openscad",
  sh: "shellscript",
  shader: "shaderlab",
  shell: "shellscript",
  spl: "splunk",
  styl: "stylus",
  surql: "surrealql",
  talon: "talonscript",
  tf: "terraform",
  tfvars: "terraform",
  tres: "gdresource",
  ts: "typescript",
  tscn: "gdresource",
  tsp: "typespec",
  typ: "typst",
  vim: "viml",
  vimscript: "viml",
  vy: "vyper",
  wiki: "wikitext",
  wl: "wolfram",
  yml: "yaml",
  zsh: "shellscript",
  "\u6587\u8A00": "wenyan",
});

const NEWLINE_TOKEN = Object.freeze({ content: "\n", offset: 0 });
const DEFAULT_MAX_LINE_LENGTH = 1000;
const DUAL_THEME_OPTIONS = Object.freeze({
  defaultColor: false,
  cssVariablePrefix: "--diffs-token-",
});

function formatError(error) {
  return error instanceof Error ? error.message : String(error);
}

function getSafeLanguage(highlighter, lang) {
  try {
    return highlighter.getLanguage(lang);
  } catch {
    return undefined;
  }
}

function normalizeGrammarRegistration(registration) {
  if (!registration) return [];
  if (Array.isArray(registration)) return registration;
  if (Array.isArray(registration.data)) return registration.data;
  if (Array.isArray(registration.default)) return registration.default;
  if (typeof registration === "object") return [registration.default ?? registration];
  return [];
}

function buildStreamTokenizeOptions(msg) {
  const maxLineLength =
    msg.tokenizeMaxLineLength === null ? undefined : (msg.tokenizeMaxLineLength ?? DEFAULT_MAX_LINE_LENGTH);
  const limits = {
    ...(maxLineLength !== undefined && { tokenizeMaxLineLength: maxLineLength }),
    ...(msg.tokenizeTimeLimit !== undefined && { tokenizeTimeLimit: msg.tokenizeTimeLimit }),
  };
  return "theme" in msg.themes
    ? { theme: msg.themes.theme, ...limits }
    : { ...DUAL_THEME_OPTIONS, themes: msg.themes, ...limits };
}

export function tokenizeStreamChunk(highlighter, session, chunk, options) {
  const parts = (session.openLine + chunk).split("\n");
  const tokens = [];
  for (let i = 0; i < parts.length - 1; i += 1) {
    const raw = parts[i];
    const line = raw.endsWith("\r") ? raw.slice(0, -1) : raw;
    const res = highlighter.codeToTokens(line, {
      ...options,
      lang: session.lang,
      grammarState: session.grammarState,
    });
    tokens.push(...(res.tokens[0] ?? []), NEWLINE_TOKEN);
    session.grammarState = res.grammarState;
  }
  const openRaw = parts[parts.length - 1];
  const openClean = openRaw.endsWith("\r") ? openRaw.slice(0, -1) : openRaw;
  const openTokens =
    openClean === ""
      ? []
      : (highlighter.codeToTokens(openClean, {
          ...options,
          lang: session.lang,
          grammarState: session.grammarState,
        }).tokens[0] ?? []);
  tokens.push(...openTokens);
  const recall = session.openTokenCount;
  session.openLine = openRaw;
  session.openTokenCount = openTokens.length;
  return { recall, tokens };
}

export function createPierreStreamWorkerHandler(postMessage) {
  const bootStart = typeof performance !== "undefined" ? performance.now() : Date.now();
  const evalMs = Math.max(0, Math.round(bootStart));
  let highlighter = null;
  const loadedThemes = new Set(BUILTIN_THEMES.map((theme) => theme.name));
  const sessions = new Map();
  const pendingGrammars = new Map();
  const failedGrammars = new Set();

  try {
    highlighter = createHighlighterCoreSync({
      themes: BUILTIN_THEMES.map((theme) => structuredClone(theme)),
      langs: [],
      engine: createJavaScriptRegexEngine({ forgiving: true }),
    });
    const now = typeof performance !== "undefined" ? performance.now() : Date.now();
    const highlighterMs = Math.max(0, Math.round(now - bootStart));
    postMessage({ kind: "ready", evalMs, wasmMs: 0, highlighterMs });
  } catch (error) {
    const now = typeof performance !== "undefined" ? performance.now() : Date.now();
    postMessage({
      kind: "failed",
      error: formatError(error),
      evalMs,
      wasmMs: 0,
      highlighterMs: Math.max(0, Math.round(now - bootStart)),
    });
  }

  async function ensureLanguageLoaded(lang, langRegistration) {
    if (!highlighter || !lang || lang === "text" || lang === "ansi") return "text";
    if (highlighter.getLoadedLanguages().includes(lang)) return lang;

    const grammars = normalizeGrammarRegistration(langRegistration);
    if (grammars.length > 0) {
      await highlighter.loadLanguage(...grammars);
      return highlighter.getLoadedLanguages().includes(lang) ? lang : "text";
    }

    const canonical = Object.hasOwn(grammarLoaders, lang) ? lang : LANGUAGE_ALIASES[lang];
    if (!canonical || !Object.hasOwn(grammarLoaders, canonical) || failedGrammars.has(canonical)) {
      return highlighter.getLoadedLanguages().includes(lang) ? lang : "text";
    }

    let loading = pendingGrammars.get(canonical);
    if (!loading) {
      loading = (async () => {
        const mod = await grammarLoaders[canonical]();
        const defs = normalizeGrammarRegistration(mod?.default ?? mod);
        if (defs.length > 0) await highlighter.loadLanguage(...defs);
      })();
      pendingGrammars.set(canonical, loading);
      loading.catch(() => {}).finally(() => {
        if (pendingGrammars.get(canonical) === loading) pendingGrammars.delete(canonical);
      });
    }

    try {
      await loading;
    } catch {
      failedGrammars.add(canonical);
    }
    return highlighter.getLoadedLanguages().includes(lang) ? lang : "text";
  }

  async function handleOneShot(msg) {
    const { id, text, lang, theme, themeRegistration, langRegistration } = msg;
    if (!highlighter) return;
    try {
      if (!loadedThemes.has(theme)) {
        if (!themeRegistration) throw new Error(`theme "${theme}" not loaded and no registration sent`);
        await highlighter.loadTheme(structuredClone(themeRegistration));
        loadedThemes.add(themeRegistration.name ?? theme);
      }
      const activeLang = await ensureLanguageLoaded(lang, langRegistration);
      const tokens = highlighter.codeToTokensBase(text ?? "", {
        lang: activeLang,
        theme,
        tokenizeMaxLineLength: DEFAULT_MAX_LINE_LENGTH,
      });
      postMessage({ id, tokens, theme });
    } catch (error) {
      postMessage({ id, tokens: [], theme, error: formatError(error) });
    }
  }

  async function handleStream(msg) {
    if (msg.kind === "close") {
      sessions.delete(msg.streamId);
      return;
    }
    if (msg.kind !== "stream") return;
    const { streamId, themes } = msg;
    if (msg.close) {
      sessions.delete(streamId);
      return;
    }
    if (!highlighter) return;

    try {
      for (const reg of msg.themeRegistrations ?? []) {
        if (reg && typeof reg.name === "string" && !loadedThemes.has(reg.name)) {
          await highlighter.loadTheme(structuredClone(reg));
          loadedThemes.add(reg.name);
        }
      }
      const requiredThemes =
        themes && typeof themes === "object"
          ? ("theme" in themes ? [themes.theme] : [themes.light, themes.dark])
          : [];
      for (const name of requiredThemes) {
        if (!loadedThemes.has(name)) {
          throw new Error(`theme "${name}" not loaded and no registration sent`);
        }
      }

      let session = sessions.get(streamId);
      if (
        session !== undefined &&
        session.grammar !== undefined &&
        getSafeLanguage(highlighter, session.lang) !== session.grammar
      ) {
        sessions.delete(streamId);
        postMessage({
          kind: "stream",
          streamId,
          recall: 0,
          tokens: [],
          themes: [...loadedThemes],
          restart: "grammar_rebuilt",
        });
        return;
      }

      if (!session) {
        const activeLang = await ensureLanguageLoaded(msg.lang, msg.langRegistration);
        session = {
          lang: activeLang,
          openLine: "",
          grammarState: undefined,
          openTokenCount: 0,
          grammar: getSafeLanguage(highlighter, activeLang),
          options: buildStreamTokenizeOptions(msg),
        };
        sessions.set(streamId, session);
      }

      const { recall, tokens } = tokenizeStreamChunk(
        highlighter,
        session,
        typeof msg.text === "string" ? msg.text : "",
        session.options,
      );
      postMessage({
        kind: "stream",
        streamId,
        recall,
        tokens,
        themes: [...loadedThemes],
        ...(session.lang === "text" && msg.lang !== "text" && { plain: true }),
      });
    } catch (error) {
      sessions.delete(streamId);
      postMessage({
        kind: "stream",
        streamId,
        recall: 0,
        tokens: [],
        themes: [...loadedThemes],
        error: formatError(error),
      });
    }
  }

  let queue = Promise.resolve();
  function onMessage(data) {
    if (!data || typeof data !== "object") return queue;
    const run = () => ("kind" in data ? handleStream(data) : handleOneShot(data));
    queue = queue.then(run).catch((error) => {
      const errText = formatError(error);
      try {
        postMessage(
          "kind" in data
            ? {
                kind: "stream",
                streamId: data.streamId,
                recall: 0,
                tokens: [],
                themes: [...loadedThemes],
                error: errText,
              }
            : {
                id: data.id,
                tokens: [],
                theme: data.theme,
                error: errText,
              },
        );
      } catch {
        // postMessage listener error
      }
    });
    return queue;
  }

  function dispose() {
    sessions.clear();
    pendingGrammars.clear();
    highlighter?.dispose?.();
    highlighter = null;
  }

  return {
    onMessage,
    dispose,
    getActiveStreamCount: () => sessions.size,
    hasStream: (streamId) => sessions.has(streamId),
    getLoadedThemes: () => [...loadedThemes],
    getLoadedLanguages: () => (highlighter ? highlighter.getLoadedLanguages() : []),
  };
}

const isDedicatedWorkerScope =
  typeof WorkerGlobalScope !== "undefined" &&
  typeof self !== "undefined" &&
  self instanceof WorkerGlobalScope;

if (isDedicatedWorkerScope) {
  const handler = createPierreStreamWorkerHandler((msg) => self.postMessage(msg));
  self.addEventListener("message", (event) => {
    handler.onMessage(event.data);
  });
}
