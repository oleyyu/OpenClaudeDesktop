// port-v01 (0.3 → 0.1): the archived Code session's note above the composer (0.3 source-archived-banner.jsx, after
// 3.6556.2 c9543da06 yu). 0.1 showed only "This session is archived." with Restore session; yu adds, while the archive
// kept the session's worktree because it still has uncommitted changes, the sentence "Its worktree still has uncommitted
// changes on disk." and a ghost "Discard changes" (yxguVqGJ5K) that removes that worktree after the "discard" confirm
// (shared-46 jD(e, "discard") → WD copy, generated in 0.3 as code-current/sidebar-bulk-worktree-copy.mjs). Pure parts.
// Host: main's worktree-status (answers archived sessions too) and worktree-remove (refuses while a live session works
// there: {removed: false}).
import { getLocale, t, tn } from "../electron/i18n/index.mjs";
import { worktreeProbe } from "./worktree-dispose-model.mjs";

const folderName = (folder) => String(folder).split(/[\\/]/).filter(Boolean).pop() ?? String(folder);
/** yu `b`: the kept-worktree sentence (one worktree, or the folders' list); null without one. */
export function keptWorktreeSentence(folders = [], locale = getLocale()) {
  if (folders.length > 1) {
    const list = new Intl.ListFormat(locale, { type: "conjunction" }).format(folders.map(folderName));
    return t("Worktrees for {folders} still have uncommitted changes on disk.", { folders: list });
  }
  return folders.length === 1 ? t("Its worktree still has uncommitted changes on disk.") : null;
}

/** The folders yu names: the session's own worktree while worktree-status reads it dirty. */
export function keptWorktreeFolders(status) {
  return worktreeProbe(status).status === "dirty" ? [status.worktree] : [];
}

/** WD "discard": the confirm's copy for a probe (dirty: the count; unknown: the general sentence). */
export function discardConfirmCopy(status) {
  const probe = worktreeProbe(status);
  return {
    title: t("Discard uncommitted changes?"),
    confirmLabel: t("Discard"),
    body: probe.status === "dirty" && probe.count > 0
      ? tn(probe.count, "Discarding permanently deletes {count} uncommitted change in this session’s worktree. The session stays archived.",
        "Discarding permanently deletes {count} uncommitted changes in this session’s worktree. The session stays archived.")
      : t("This session’s worktree has uncommitted changes. Discarding permanently deletes them; the session stays archived."),
    changes: probe.changes,
  };
}

/** shared-46 Mo onSuccess / onError: the toast copy for a worktree-remove answer (null: removed). */
export function discardOutcomeMessage(result) {
  if (result?.inUse) return t("Couldn’t discard changes because the worktree is in use. Try again shortly.");
  return result?.removed ? null : t("Couldn’t discard changes. Try again.");
}

/**
 * shared-46 Mo over the host: read the worktree again (clean or gone: nothing to do, "kept"), ask confirmDiscard(status)
 * (resolves whether it was accepted), then remove the worktree. Resolves "kept" | "cancelled" | "discarded" | "failed";
 * onConfirmed() marks the removal under way, onError(message) raises the toast.
 */
export async function discardKeptWorktree({ sessionId, call, confirmDiscard, fallback = null, onConfirmed, onError }) {
  const fresh = await Promise.resolve().then(() => call("worktree-status", { threadId: sessionId })).catch(() => null);
  const probe = worktreeProbe(fresh);
  if (probe.status === "none" || probe.status === "clean") return "kept";
  const worktree = fresh?.worktree ?? fallback;
  if (!worktree || !(await confirmDiscard(fresh ?? { worktree, unknown: true }))) return "cancelled";
  onConfirmed?.();
  try {
    const message = discardOutcomeMessage(await call("worktree-remove", { worktree }));
    if (!message) return "discarded";
    onError?.(message);
  } catch {
    onError?.(t("Couldn’t discard changes. Try again."));
  }
  return "failed";
}
