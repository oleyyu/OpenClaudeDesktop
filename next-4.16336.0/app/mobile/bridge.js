import { useState, useCallback, useMemo } from "react";

/* In-memory stand-in for the Electron `window.desktop.call(action, params)` bridge.
   Shapes follow what the desktop app's 135 actions return, trimmed to the three
   surfaces the mobile shell renders. Swap `call` for a WebSocket transport later
   without touching any screen. */

/** @typedef {{id:string,title:string,repo:string,branch:string,kind:'thread'|'code'|'project',status:'blocked'|'running'|'done',unread:boolean,time:string,icon:string,tone:'good'|'warn'|'info'|'neutral'}} Task */

/** @type {Task[]} */
const TASKS = [
  {
    id: "t1",
    kind: "code",
    title: "把所有 border radius 统一成 8px",
    repo: "claudeai/web-app",
    branch: "design-system",
    status: "blocked",
    unread: true,
    time: "2 分钟",
    icon: "Hand",
    tone: "warn",
  },
  {
    id: "t2",
    kind: "code",
    title: "新增 cds 颜色 token",
    repo: "claudeai/web-app",
    branch: "design-system",
    status: "running",
    unread: true,
    time: "刚刚",
    icon: "ArrowClockwise",
    tone: "good",
  },
  {
    id: "t3",
    kind: "code",
    title: "优化 html 首屏渲染性能",
    repo: "claudeai/web-app",
    branch: "perf/first-paint",
    status: "done",
    unread: false,
    time: "5 分钟",
    icon: "ArrowSplitRight",
    tone: "info",
  },
  {
    id: "t4",
    kind: "thread",
    title: "整理 Q1 财报要点",
    repo: "claudeai",
    branch: "",
    status: "done",
    unread: false,
    time: "1 小时",
    icon: "Chats",
    tone: "neutral",
  },
];

/** @type {Record<string, any[]>} */
const MESSAGES = {
  t4: [
    { role: "user", text: "帮我把上一季度的财报要点整理成三条。" },
    {
      role: "assistant",
      blocks: [
        { kind: "prose", text: "三条要点如下：" },
        { kind: "prose", text: "1. 营收环比增长 12%，主要来自企业版续费。\n2. 毛利率维持在 78%，但推理成本上升了 9%。\n3. 净新增客户 340 家，其中 60% 来自自助渠道。" },
        { kind: "tool", name: "Read", detail: "Q1-financials.pdf", status: "完成" },
        { kind: "prose", text: "需要我把这三条做成一页提纲吗？" },
      ],
    },
  ],
  t2: [
    { role: "user", text: "把所有 border radius 统一成 8px，改完给我 diff。" },
    {
      role: "assistant",
      blocks: [
        { kind: "prose", text: "我先扫一遍硬编码的圆角值，再按 token 替换。" },
        { kind: "tool", name: "Read", detail: "src/styles/tokens.css", status: "完成" },
        { kind: "tool", name: "Grep", detail: "border-radius: \\d+px — 23 处匹配", status: "完成" },
        {
          kind: "prose",
          text: "找到 3 个还在用硬编码 `8px` 的组件，改成 `var(--cds-radius)` 之后 diff 如下。",
        },
        {
          kind: "code",
          lang: "diff",
          text: "-  border-radius: 8px;\n+  border-radius: var(--cds-radius);",
        },
        { kind: "tool", name: "Edit", detail: "3 个文件", status: "完成" },
        {
          kind: "prose",
          text: "改完了。`Composer` 和列表行的圆角现在都走设计系统，暗色模式下也跟着变。要我把这个规则加进 lint 吗？",
        },
      ],
    },
  ],
};

export async function call(action, params = {}) {
  await new Promise((r) => setTimeout(r, 40));
  switch (action) {
    case "tasks.list":
      return TASKS.filter((t) => !params.kind || t.kind === params.kind);
    case "messages.list":
      return MESSAGES[params.id] || [];
    case "session.send":
      return { ok: true };
    default:
      return null;
  }
}

const THREADS = [
  { id: "t4", title: "整理 Q1 财报要点", time: "1 小时", kind: "chat", unread: true },
  { id: "t2", title: "新增 cds 颜色 token", time: "2 小时", kind: "code", unread: true },
  { id: "t1", title: "统一 border radius", time: "昨天", kind: "code" },
  { id: "t3", title: "首屏渲染性能", time: "昨天", kind: "code" },
];

export function useThreads() {
  const [items] = useState(() => THREADS);
  return items;
}

export function useTasks(kind) {
  const [items] = useState(() => TASKS.filter((t) => !kind || t.kind === kind));
  return items;
}

export function useMessages(id) {
  // derive from the id instead of freezing the first result: switching threads
  // or opening a blank one has to re-read the store, not keep stale messages.
  return useMemo(() => (id ? MESSAGES[id] || [] : []), [id]);
}

export function useComposer(initial = "") {
  const [value, setValue] = useState(initial);
  const onChange = useCallback((e) => setValue(e.target.value), []);
  const reset = useCallback(() => setValue(""), []);
  return { value, setValue, onChange, reset };
}

export default { call, useTasks, useMessages, useComposer };
