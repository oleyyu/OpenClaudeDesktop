// Run in background on a running Bash card (official 4.16336.0 turn-mark `Yo` / `Xo`, code-transcript `AY`): the
// official renderer reads {backgroundRunningTools, liveRunningBackgroundableToolIds} from the turn-mark host context
// (`Do`, read through `Uo()`), and draws the footer button only for a tool id in that set. Here the set is the session's
// running foreground shell commands on a core that can hand one over (capability backgroundCommands: DeepSeek Harness, OpenCode 2.x;
// codeDesktop/command/background). A command already in the background (processId), the user's own `!` command, one
// waiting on approval, and a core that never says which shell ran it (no item.shell: Codex) are not offered.

/** Whether one engine item is a running foreground agent shell command the core can hand to the background. */
export function backgroundableCommand(item, pendingApprovalIds = null) {
  if (!item || typeof item !== "object" || item.type !== "commandExecution") return false;
  if (item.status !== "inProgress") return false;
  if (typeof item.processId === "string" && item.processId) return false;
  if (item.source === "userShell") return false;
  if (item.shell !== "bash" && item.shell !== "powershell") return false;
  if (pendingApprovalIds?.has?.(item.id)) return false;
  return typeof item.id === "string" && item.id !== "";
}

/**
 * The ids of a transcript's rows (tool groups and file runs flattened) that can run in the background now.
 * @returns {Set<string>}
 */
export function backgroundableCommandIds(rows, pendingApprovalIds = null) {
  const ids = new Set();
  const visit = (row) => {
    if (!row || typeof row !== "object") return;
    if (Array.isArray(row.toolGroup) && row.toolGroup.length) { row.toolGroup.forEach(visit); return; }
    if (backgroundableCommand(row, pendingApprovalIds)) ids.add(row.id);
  };
  if (Array.isArray(rows)) rows.forEach(visit);
  return ids;
}

/** Same content, same Set: keeps the context value stable while the running commands do not change. */
export function sameIdSet(a, b) {
  if (a === b) return true;
  if (!a || !b || a.size !== b.size) return false;
  for (const id of a) if (!b.has(id)) return false;
  return true;
}
