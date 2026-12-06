// port-v01 (0.3 → 0.1 Code page, dialogs lane; adapted from port-v02-dialogs-intl): the nested sessions question's ICU copy
// formats through this generation's react-intl (the vendor createIntl that useRoutineIntl / formatNestedSessionsMessage
// build over the t()-translated defaultMessage), in English and with the zh-CN catalog.
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "vite";

let server, i18n, confirm, nested;
const intl = () => ({ formatMessage: confirm.formatNestedSessionsMessage });

before(async () => {
  server = await createServer({ configFile: false, root: new URL("..", import.meta.url).pathname,
    server: { middlewareMode: true, hmr: false, watch: null }, appType: "custom", logLevel: "error" });
  i18n = await server.ssrLoadModule("/electron/i18n/index.mjs");
  confirm = await server.ssrLoadModule("/src/source-nested-sessions-confirm.jsx");
  nested = await server.ssrLoadModule("/src/nested-sessions-model.mjs");
});
after(async () => { i18n?.setLocale("en-US"); await server?.close(); });

test("nested sessions description, English", () => {
  i18n.setLocale("en-US");
  assert.equal(nested.nestedSessionsDescription({ action: "delete", sessionTitle: "Fix login", nestedCount: 1 }, intl()),
    "“Fix login” has a nested session. Delete only this one and it moves to the top level. This can’t be undone.");
  assert.equal(nested.nestedSessionsDescription({ action: "archive", nestedCount: 3, boundCount: 1 }, intl()),
    "This session has 3 nested sessions. Archive only this one and they move to the top level. One of them depends on this session’s checkout and can’t stay on its own.");
});

test("nested sessions description and labels, zh-CN", () => {
  i18n.setLocale("zh-CN");
  assert.equal(nested.nestedSessionsDescription({ action: "delete", sessionTitle: "修登录", nestedCount: 2, boundCount: 1 }, intl()),
    "“修登录”有 2 个嵌套会话。只删除这个会话，嵌套会话会移到顶层。此操作无法撤销。 其中 1 个依赖此会话的检出，无法单独保留。");
  assert.equal(confirm.formatNestedSessionsMessage(nested.NESTED_SESSIONS_MESSAGES.archiveMoveFailed, { count: 1 }), "无法将嵌套会话移到顶层，因此未归档该会话。请重试。");
  assert.equal(nested.nestedSessionsAllLabel("delete", 3), "删除全部 3 个会话");
  i18n.setLocale("en-US");
});
