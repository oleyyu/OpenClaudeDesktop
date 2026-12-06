// zh-CN: 0.3 → 0.1 Code page port (notices lane). Keys are the exact English source strings.
export default {
  // Sleep notice (sleep-notice-model.mjs).
  "DeepSeek was interrupted when your computer went to sleep.": "电脑进入睡眠，DeepSeek 的工作被打断了。",
  "DeepSeek was working on this when your computer went to sleep at {time} and hasn’t made progress since it woke up.": "电脑在 {time} 进入睡眠时 DeepSeek 正在处理这个会话，唤醒后一直没有进展。",
  "Continuing…": "正在继续…",
  "My computer went to sleep while you were working. Please continue from where you left off.": "你工作时我的电脑进入了睡眠。请从中断的地方继续。",
  // Usage notice live countdown (electron/usage-model.mjs usageResetLiveText).
  "Resetting…": "正在重置…",
  "Resets in {minutes}:{seconds}": "{minutes}:{seconds} 后重置",
  "Resets in {duration}": "{duration}后重置",
  // Archived session note (archived-banner-model.mjs).
  "Its worktree still has uncommitted changes on disk.": "它的 worktree 在磁盘上仍有未提交的更改。",
  "Worktrees for {folders} still have uncommitted changes on disk.": "{folders} 的 worktree 在磁盘上仍有未提交的更改。",
  "Discarding permanently deletes {count} uncommitted change in this session’s worktree. The session stays archived.": "放弃会永久删除此会话 worktree 中的 {count} 处未提交更改。会话仍保持归档。",
  "Discarding permanently deletes {count} uncommitted changes in this session’s worktree. The session stays archived.": "放弃会永久删除此会话 worktree 中的 {count} 处未提交更改。会话仍保持归档。",
  "This session’s worktree has uncommitted changes. Discarding permanently deletes them; the session stays archived.": "此会话的 worktree 有未提交的更改。放弃会永久删除它们；会话仍保持归档。",
  "Couldn’t discard changes because the worktree is in use. Try again shortly.": "worktree 正在使用中，无法放弃更改。请稍后再试。",
  "Couldn’t discard changes. Try again.": "无法放弃更改。请重试。",
  "Discarding changes…": "正在放弃更改…",
  // Session action failure toast (session-operation-toast.mjs).
  "Couldn’t start compacting.": "无法开始压缩。",
  // /status session meta rows (session-info-rows-model.mjs).
  "Started on": "开始时间",
  "The workspace is a worktree of this folder.": "工作区是此文件夹的一个 worktree。",
  "Additional folders": "附加文件夹",
  "Forked from": "分叉自",
  "Started by a scheduled task": "由定时任务启动",
  // port-v01: 0.2 had this key in its own catalog already.
  "Scheduled task": "定时任务",
};
