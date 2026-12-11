// Multi-core sidebar (src/foreign-sessions-model.mjs): another core's sessions in the Code list.
export default {
  'Open in {core}': '在 {core} 中打开',
  'Open this session in {core} first.': '请先在 {core} 中打开这个会话。',
  // main.cjs requestRpc: thread/archive / thread/delete of another core's session, refused on the running core.
  'This session belongs to {core}. Open it in {core} to archive or delete it.': '这个会话属于 {core}。请在 {core} 中打开它，再归档或删除。',
  'Set up {core} in Settings › Cores to open this session.': '要打开这个会话，请先在 设置 › 内核 里添加 {core}。',
  // Moving a session to another core (src/core-move-model.mjs, source-sidebar-core-drop.jsx, chat-import capture).
  'Continue in': '换个内核继续',
  'Continue in another core': '换到其他内核继续',
  'Loading cores…': '正在读取内核…',
  'Set up another core in Settings › Cores': '先在 设置 › 内核 里添加其他内核',
  'Let go to continue in {core}': '松开，在 {core} 中继续',
  'A conversation is already moving to another core.': '已有一个会话正在换到其他内核。',
  'Set up {core} in Settings › Cores to continue this conversation there.': '要在 {core} 中继续这个会话，请先在 设置 › 内核 里添加它。',
  'Continuing in {core}. The original stays in {from}.': '已在 {core} 中继续，原会话仍保留在 {from}。',
  'Couldn’t move the conversation: {error}': '会话没能换到其他内核：{error}',
  'Continue in {core}?': '要在 {core} 中继续吗？',
  // The switch-core / move-core confirmations' bodies (main.jsx; their titles and buttons are above and in settings.mjs).
  'A response or approval is still running in {core}. Switching stops it.': '{core} 中仍有回复正在运行或等待你的批准。切换会将其停止。',
  'A response or approval is still running in {core}. Moving switches cores and stops it.': '{core} 中仍有回复正在运行或等待你的批准。移动会话会切换内核并将其停止。',
  'Opening {core} to read this conversation…': '正在打开 {core} 读取这个会话…',
  'Reading the conversation…': '正在读取会话…',
  'Moving the conversation to {core}…': '正在把会话移到 {core}…',
  // chat-import index.cjs capture / import {capture} (main-process errors, shown through t()).
  'That session is no longer ready to move. Drag it onto the core again.': '这个会话的迁移已失效，请重新把它拖到内核上。',
  'This session is already on this core.': '这个会话已经在这个内核上了。',
  'This session has no messages to move yet.': '这个会话还没有可迁移的消息。',
  'The session couldn’t be read.': '无法读取这个会话。',
  'The session’s history couldn’t be read.': '无法读取这个会话的历史记录。',
  'The session’s history is too long to move.': '这个会话的历史太长，无法迁移。',
  // Import Core (source-import-core.jsx), Group by › Core and the model choice of a move (core-groups-model.mjs).
  'Import Core': '导入内核',
  'Add another agent core to the sidebar. Each core lists its own chats, and dragging a chat onto a core continues it there with its history.': '把其他智能体内核加到侧边栏。每个内核列出自己的聊天，把聊天拖到某个内核上，就会带着历史在那里继续。',
  'Ready to add': '可直接添加',
  'Has chats': '有聊天',
  'Included with OpenClaude Desktop': 'OpenClaude Desktop 自带',
  '{size} download from {host}': '从 {host} 下载 {size}',
  'Drag a chat here to continue it in {core}': '把聊天拖到这里，在 {core} 里继续',
  '{core}’s default model': '{core} 的默认模型',
  'Continue in {core} with': '在 {core} 里继续，使用',
  // The sidebar Filter menu's checkbox (source-sidebar.jsx otherCoresToggle) is keyed by its short English label.
  'Hide other cores': '隐藏其他内核的聊天',
  'Hide other cores’ chats': '隐藏其他内核的聊天',
  'Show other cores’ chats': '显示其他内核的聊天',
};
