// zh-CN for electron/i18n/persona-copy.mjs (U-14, E83): the official sentences whose "Claude" is the running assistant
// (keyed with DeepSeek; named() swaps in the running core's assistant) or this app (OpenClaude Desktop). Wording follows
// the existing Claude-keyed entries of the same sentences.
export default Object.freeze({
  'Reply to DeepSeek…': '回复 DeepSeek…',
  'Reply at any time, even when DeepSeek is working': '随时可以回复，DeepSeek 工作时也可以',
  'DeepSeek is AI and can make mistakes.': 'DeepSeek 是 AI，可能会出错。',
  'DeepSeek is AI and can make mistakes. Please double-check cited sources.': 'DeepSeek 是 AI，可能会出错。请核实引用的来源。',
  'DeepSeek is AI and can make mistakes. Please double-check responses. {giveFeedback}': 'DeepSeek 是 AI，可能会出错。请核实回答内容。{giveFeedback}',
  'DeepSeek is AI and can make mistakes. Please double-check responses.': 'DeepSeek 是 AI，可能会出错。请核实回答内容。',
  'DeepSeek wants to use {toolName}': 'DeepSeek 想要使用 {toolName}',
  'DeepSeek wants to use {toolName} from {integrationName}': 'DeepSeek 想要使用 {integrationName} 中的 {toolName}',
  'Auto-open files DeepSeek writes': '自动打开 DeepSeek 写入的文件',
  'Tell DeepSeek what to change': '告诉 DeepSeek 要改什么',
  'DeepSeek couldn’t process that message': 'DeepSeek 无法处理这条消息',
  'Write your prompt to DeepSeek': '给 DeepSeek 写下你的提示',
  'Incognito chat. Write your prompt to DeepSeek': '无痕聊天。给 DeepSeek 写下你的提示', // composer-05 (6.28899.6 shared-9 eN G2Ro5oWTPO)
  'DeepSeek asks before using new tools or opening new sites.': 'DeepSeek 在使用新工具或打开新网站前会询问。', // composer-26
  'DeepSeek runs on its own and pauses to ask if anything looks unsafe.': 'DeepSeek 会自主运行，遇到看起来不安全的操作时暂停询问。', // composer-26
  'DeepSeek keeps its existing memory but won’t use memory or make new memories.': 'DeepSeek 会保留现有记忆，但不会使用记忆，也不会生成新的记忆。',
  'Add instructions for DeepSeek to follow in all Cowork sessions...': '添加 DeepSeek 在所有协作会话中都要遵循的指令...',
  'DeepSeek is waiting in {count, plural, one {# session} other {# sessions}}': '{count, plural, other {DeepSeek 正在 # 个会话中等待}}',
  'DeepSeek is waiting in {count, plural, one {# more session} other {# more sessions}}': '{count, plural, other {DeepSeek 还在另外 # 个会话中等待}}',
  'Show OpenClaude Desktop in the system tray.': '在系统托盘中显示 OpenClaude Desktop。',
  'Space OpenClaude Desktop uses on this computer.': 'OpenClaude Desktop 在此电脑上占用的空间。',
  // U-18: the bundled Codex pack's description (extensions/codex/manifest.json)
  "OpenAI Codex for OpenClaude Desktop: the official open-source Codex CLI, whose app-server speaks OpenClaude Desktop's protocol itself.": '适用于 OpenClaude Desktop 的 OpenAI Codex：官方开源的 Codex CLI，它的 app-server 直接使用 OpenClaude Desktop 的协议。',
});
