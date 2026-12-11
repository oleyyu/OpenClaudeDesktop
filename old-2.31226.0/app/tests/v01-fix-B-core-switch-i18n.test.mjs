// v0.1 fix group B (F25): the switch-core and move-core confirmations are Chinese throughout under zh-CN — their bodies
// had no zh-CN entry, so a Chinese title sat over an English body.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { t, setLocale, DEFAULT_LOCALE } from "../electron/i18n/index.mjs";

const main = fs.readFileSync(new URL("../src/main.jsx", import.meta.url), "utf8");
const dialog = (kind) => { const from = main.indexOf(`shownActionDialog.value?.kind === "${kind}" && <SourceConfirmationDialog`); assert.ok(from > 0, kind); return main.slice(from, main.indexOf("/>}", from)); };

test("F25: every string of the core switch / move confirmations has a zh-CN entry", (context) => {
  context.after(() => setLocale(DEFAULT_LOCALE));
  setLocale("zh-CN");
  for (const kind of ["switch-core", "move-core"]) {
    const keys = [...dialog(kind).matchAll(/\bt\("([^"]+)"/g)].map((match) => match[1]);
    assert.ok(keys.length >= 3, `${kind}: title, body and button go through t()`);
    for (const key of keys) {
      const shown = t(key, { core: "Codex" });
      assert.notEqual(shown, key.replace("{core}", "Codex"), `${kind}: ${key}`);
      assert.match(shown, /[一-鿿]/, `${kind}: ${key}`);
      if (key.includes("{core}")) assert.match(shown, /Codex/, `${kind}: ${key} keeps {core}`);
    }
  }
  assert.match(t("A response or approval is still running in {core}. Moving switches cores and stops it.", { core: "DeepSeek" }), /内核/);
});
