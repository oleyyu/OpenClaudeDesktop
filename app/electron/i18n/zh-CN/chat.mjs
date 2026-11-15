// Chat lane (0.3 → 0.2 port): incognito chats, local Good / Bad response, reply versions and the Chats page.
// Wording follows 0.3's zh-CN entries where 0.3 has the same string.
export default {
  // Incognito (use-chat-lane.jsx, source-titlebar.jsx, source-surfaces.jsx).
  'Incognito chat': '无痕聊天',
  'Exit incognito': '退出无痕模式',
  'You’re incognito': '你正处于无痕模式',
  'Incognito chats stay out of your chat list and are deleted from this computer when you leave them.': '无痕聊天不会出现在聊天列表中，离开后会从这台电脑上删除。',
  // Good / Bad response kept on this computer (SourceChatFeedbackDialog).
  'Feedback sent': '反馈已发送',
  'Please provide details: (optional)': '请提供详细信息：（可选）',
  'What was satisfying about this response?': '这个回答哪里让你满意？',
  'What was unsatisfying about this response?': '这个回答哪里让你不满意？',
  'Your feedback stays on this computer.': '你的反馈只保存在这台电脑上。',
  // Versions (source-turn-footer.jsx).
  'Previous version': '上一个版本',
  'Next version': '下一个版本',
  '{selectedOption} / {totalOptions}': '{selectedOption} / {totalOptions}',
  // electron/chat-branches.mjs / chat-branches-model.mjs errors (main.cjs translates them).
  'Open an active chat first.': '请先打开一个进行中的聊天。',
  'Versions are only available in Chat.': '只有聊天支持多个版本。',
  'Choose a reply to retry.': '请选择要重试的回复。',
  'This reply is no longer in the chat.': '这条回复已不在聊天中。',
  'This reply can’t be retried with the current model.': '当前模型无法重试这条回复。',
  'The chat could not be branched.': '无法为这个聊天创建新版本。',
  'This chat is already a version of another chat.': '这个聊天已经是另一个聊天的版本。',
  'This chat has too many versions.': '这个聊天的版本太多了。',
  'This chat has no other versions.': '这个聊天没有其他版本。',
  'Invalid chat branch.': '无效的聊天版本。',
  'Unknown chat version operation.': '未知的聊天版本操作。',
  'Chat versions are not ready yet.': '聊天版本功能尚未就绪。',
  // electron/chat-feedback-model.mjs errors.
  'Invalid feedback request.': '无效的反馈请求。',
  'Invalid conversation.': '无效的对话。',
  'Unknown feedback operation.': '未知的反馈操作。',
  'Invalid message.': '无效的消息。',
  'Invalid feedback.': '无效的反馈。',
  // Chats page (source-chats-page.jsx over the 2.42304.0 sessions page parts) and its sidebar row.
  'Chats': '聊天',
  '{kind, select, tasks {Tasks} chats {Chats} other {Chats and tasks}}': '{kind, select, tasks {任务} chats {聊天} other {聊天和任务}}',
  '{kind, select, tasks {Search tasks...} chats {Search chats...} other {Search chats and tasks...}}': '{kind, select, tasks {搜索任务…} chats {搜索聊天…} other {搜索聊天和任务…}}',
  'Search your activity': '搜索你的活动',
  'Nothing archived yet.': '还没有归档内容。',
  'No activity yet.': '还没有活动。',
  'More options for {chatName}': '{chatName} 的更多选项',
};
