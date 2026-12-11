// UI display bug check 2026-12-10 D-02: Chat markdown code blocks (pre.code-block__code > code.language-*) rendered every
// token in the body colour. The spans carried only --sch-* variables (tokenCSS) and the rule that turns them into a colour
// was scoped to .scb-code/.sdc-code/.sfv-editor; the settled tokens also used the Code theme pair (code-claude-light is an
// orange-keyword palette), while official 4.16336.0 shared-11 rl always tokenizes Chat fences under ks(mode) =
// claude-chat-light / claude-chat-dark and Zc writes each token's inline color.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createTokenizer } from "../src/highlight-tokenizer.mjs";
import * as model from "../src/highlight-model.mjs";

const { highlightKey, prepareHighlight } = model;
// Named here (not imported) so the file still loads on a tree without the export and fails by assertion instead.
const CHAT_CODE_THEMES = Object.freeze({ light: "stream-claude-light", dark: "stream-claude-dark" });
import { hslHex } from "../src/highlight-themes.mjs";

const SRC = new URL("../src/", import.meta.url);
const read = (name) => fs.readFileSync(new URL(name, SRC), "utf8");

// Official 4.16336.0 shared-11-CNsu0Zu8.js Ss (claude-chat-dark) / Cs (claude-chat-light), the palettes ws() turns into
// the two Chat shiki themes.
const OFFICIAL = {
  dark: { fg: [220, 15, 93], keyword: [280, 85, 72], string: [95, 75, 65], function: [210, 100, 72], comment: [220, 10, 55], punctuation: [220, 15, 85] },
  light: { fg: [220, 20, 10], keyword: [280, 100, 38], string: [120, 100, 25], function: [215, 100, 38], comment: [220, 10, 48], punctuation: [220, 15, 20] },
};
const hex = (mode, role) => hslHex(...OFFICIAL[mode][role]);

test("the token paint rule covers the Chat markdown fence in both modes", () => {
  const css = read("highlight-tokens.css").replace(/\/\*[\s\S]*?\*\//g, "");
  const rules = [...css.matchAll(/([^{}]+)\{([^}]*)\}/g)].map(([, selector, body]) => ({ selector: selector.trim(), body }));
  const covers = (selector) => /:is\([^)]*\.code-block__code[^)]*\)\s*\[data-code-token\]/.test(selector);
  const light = rules.find((rule) => !rule.selector.includes("data-mode") && covers(rule.selector));
  const dark = rules.find((rule) => /\[data-mode="?dark"?\]/.test(rule.selector) && covers(rule.selector));
  assert.ok(light, "a mode-neutral rule paints .code-block__code [data-code-token]");
  assert.match(light.body, /color:\s*var\(--sch-light\)/);
  assert.match(light.body, /font-style:\s*var\(--sch-light-style\)/);
  assert.match(light.body, /font-weight:\s*var\(--sch-light-weight\)/);
  assert.ok(dark, "a [data-mode=dark] rule paints .code-block__code [data-code-token]");
  assert.match(dark.body, /color:\s*var\(--sch-dark\)/);
  assert.match(dark.body, /font-weight:\s*var\(--sch-dark-weight\)/);
});

test("the Chat highlighter requests the fixed claude-chat pair for settled tokens", () => {
  const src = read("source-chat-markdown-adapters.jsx");
  assert.match(src, /import \{[^}]*\bCHAT_CODE_THEMES\b[^}]*\} from '\.\/highlight-model\.mjs'/);
  const settled = src.match(/useSettledHighlight\(\{[\s\S]*?\}, codeRef\)/)?.[0] ?? "";
  assert.match(settled, /themes: CHAT_CODE_THEMES/, "settled tokens never follow the Code theme setting");
  assert.match(src, /data-code-token="" style=\{tokenCSS\(token\)\}/);
});

test("prepareHighlight keeps the Chat pair (own cache key) and still normalizes anything else", () => {
  assert.deepEqual({ ...model.CHAT_CODE_THEMES }, { ...CHAT_CODE_THEMES }, "highlight-model exports the Chat pair");
  const chat = prepareHighlight({ text: "x = 1", language: "python", themes: CHAT_CODE_THEMES });
  assert.deepEqual({ ...chat.themes }, { light: "stream-claude-light", dark: "stream-claude-dark" });
  const code = prepareHighlight({ text: "x = 1", language: "python" });
  assert.deepEqual({ ...code.themes }, { light: "claude-light", dark: "claude-dark" });
  assert.notEqual(highlightKey(chat), highlightKey(code));
  const half = prepareHighlight({ text: "x = 1", language: "python", themes: { light: "stream-claude-light", dark: "nope" } });
  assert.deepEqual({ ...half.themes }, { light: "claude-light", dark: "claude-dark" }, "only the exact Chat pair passes");
});

test("settled Chat tokens carry the official claude-chat colours in both modes", async () => {
  const tokenize = createTokenizer();
  const text = 'def greet(name):\n    # say hi\n    return print("hi", name)\n';
  const result = await tokenize({ text, language: "python", themes: CHAT_CODE_THEMES });
  assert.equal(result.status, "highlighted");
  const token = (piece) => {
    const found = result.tokens.find((item) => item.text.trim() === piece);
    assert.ok(found, `token ${piece}`); return found;
  };
  for (const mode of ["light", "dark"]) {
    assert.equal(token("def")[mode].color, hex(mode, "keyword"), `${mode} keyword`);
    assert.equal(token("return")[mode].color, hex(mode, "keyword"), `${mode} return`);
    assert.equal(token("greet")[mode].color, hex(mode, "function"), `${mode} function name`);
    assert.equal(token('"hi"')[mode].color, hex(mode, "string"), `${mode} string`);
    assert.equal(token("(")[mode].color, hex(mode, "punctuation"), `${mode} punctuation`);
    assert.equal(token("")[mode].color, hex(mode, "fg"), `${mode} body`);
    assert.equal(token("# say hi")[mode].color, hex(mode, "comment"), `${mode} comment`);
    const colours = new Set(result.tokens.map((item) => item[mode].color));
    assert.ok(colours.size >= 5, `${mode}: ${colours.size} distinct colours`);
  }
  // The Code theme pair stays as it was (code-claude-light keyword #c5621b) for Code fences.
  const code = await tokenize({ text, language: "python" });
  assert.equal(code.tokens.find((item) => item.text === "def").light.color, "#c5621b");
});
