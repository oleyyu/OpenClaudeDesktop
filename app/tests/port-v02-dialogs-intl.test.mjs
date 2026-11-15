// port-v02 (0.3 → 0.2 Code page, dialogs lane): the new ICU copy (nested sessions question, environment delete question
// and toasts) formats through this generation's react-intl (createStartIntl), in English and with the zh-CN catalog.
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "vite";

let server, i18n, start, nested, env;

before(async () => {
  server = await createServer({ configFile: false, root: new URL("..", import.meta.url).pathname,
    server: { middlewareMode: true, hmr: false, watch: null }, appType: "custom", logLevel: "error" });
  i18n = await server.ssrLoadModule("/electron/i18n/index.mjs");
  start = await server.ssrLoadModule("/src/source-code-start-adapters.jsx");
  nested = await server.ssrLoadModule("/src/nested-sessions-model.mjs");
  env = await server.ssrLoadModule("/src/environment-delete-model.mjs");
});
after(async () => { i18n?.setLocale("en-US"); await server?.close(); });

test("nested sessions description, English", () => {
  i18n.setLocale("en-US");
  const intl = start.createStartIntl("en-US");
  assert.equal(nested.nestedSessionsDescription({ action: "delete", sessionTitle: "Fix login", nestedCount: 1 }, intl),
    "“Fix login” has a nested session. Delete only this one and it moves to the top level. This can’t be undone.");
  assert.equal(nested.nestedSessionsDescription({ action: "archive", nestedCount: 3, boundCount: 1, workingCount: 2 }, intl),
    "This session has 3 nested sessions. Archive only this one and they move to the top level. One of them depends on this session’s checkout and can’t stay on its own. 2 nested sessions are still working and stop if you archive them too.");
});

test("nested sessions description and labels, zh-CN", () => {
  i18n.setLocale("zh-CN");
  const intl = start.createStartIntl("zh-CN");
  assert.equal(nested.nestedSessionsDescription({ action: "delete", sessionTitle: "修登录", nestedCount: 2, boundCount: 1 }, intl),
    "“修登录”有 2 个嵌套会话。只删除这个会话，嵌套会话会移到顶层。此操作无法撤销。 其中 1 个依赖此会话的检出，无法单独保留。");
  assert.equal(intl.formatMessage(nested.NESTED_SESSIONS_MESSAGES.archiveMoveFailed, { count: 1 }), "无法将嵌套会话移到顶层，因此未归档该会话。请重试。");
  assert.equal(nested.nestedSessionsAllLabel("delete", 3), "删除全部 3 个会话");
  i18n.setLocale("en-US");
});

test("environment delete question and toasts format in both locales", () => {
  for (const locale of ["en-US", "zh-CN"]) {
    i18n.setLocale(locale);
    const intl = start.createStartIntl(locale);
    const text = env.environmentDeleteQuestionText(intl, { name: "Dev", count: 2, pinnedCount: 1, runningCount: 2 });
    assert.ok(!/[{}]/.test(text), `${locale}: ${text}`);
    for (const [key, values] of [["nothingDeleted", {}], ["unexpected", { name: "Dev", sessionsToo: "yes" }], ["stillDeleting", { name: "Dev" }], ["environmentKept", { name: "Dev", count: 2 }]]) {
      const out = intl.formatMessage(env.ENVIRONMENT_DELETE_MESSAGES[key], values);
      assert.ok(out && !/[{}]/.test(out), `${locale} ${key}: ${out}`);
    }
    assert.equal(intl.formatMessage(env.ENVIRONMENT_DELETE_QUESTION_MESSAGES.deleteSessionsToo, { count: 2 }), locale === "en-US" ? "Delete 2 sessions too" : "同时删除 2 个会话");
  }
  i18n.setLocale("zh-CN");
  assert.equal(env.environmentDeleteQuestionText(start.createStartIntl("zh-CN"), { name: "Dev", count: 1 }), "“Dev”将被永久删除。保留从它启动的会话，或将两者一起删除。");
  i18n.setLocale("en-US");
});
