// port-v02 (0.3 → 0.2): the rows 0.3's /status card (code-session-info-model.mjs over 3.6556.2 c96d752d0 WG / MHe's
// session meta: createdAt, originCwd / workingDir / hasDesktopWorktree, additionalDirectories, forkedFromSessionId,
// scheduledTaskId) shows that 0.2's SessionStatusDialog did not: when the session started, the folder a worktree session
// came from, its additional folders, the session it was forked from and the scheduled task that started it. Pure; the
// dialog draws them as its own dt / dd pairs.
import { getLocale, t } from "../electron/i18n/index.mjs";
import { lineageKind, sessionParentId, timestampMs } from "./sidebar-model.js";

const str = (value) => (typeof value === "string" && value.trim() ? value : "");

/** code-session-info-model codeSessionMeta, the fields 0.2's dialog lacks. */
export function sessionInfoMeta({ session = null, metadata = null, cwd = "", additionalFolders = [] } = {}) {
  const meta = {};
  const workingDir = str(cwd) || str(session?.cwd), originCwd = str(metadata?.originCwd) || workingDir;
  if (originCwd && workingDir && originCwd !== workingDir) { meta.originCwd = originCwd; meta.hasDesktopWorktree = true; }
  const extra = [...new Set((Array.isArray(additionalFolders) ? additionalFolders : []).filter((dir) => str(dir) && dir !== workingDir))];
  if (extra.length) meta.additionalDirectories = extra;
  const created = session ? timestampMs(session.createdAt ?? session.createdAtMs) : 0;
  if (created) meta.createdAt = created;
  const all = metadata && session?.id ? { [session.id]: metadata } : {};
  if (session && lineageKind(session, all) === "fork") {
    const parent = sessionParentId(session, all);
    if (parent) meta.forkedFromSessionId = parent;
  }
  const scheduled = metadata?.scheduledTaskId ?? session?.scheduledTaskId;
  if (scheduled !== undefined && scheduled !== null && scheduled !== "") meta.scheduledTaskId = String(scheduled);
  return meta;
}

/** The dialog rows ({key, label, value, detail?}) for sessionInfoMeta. titleOf(id): a known session's title. */
export function sessionInfoRows(input = {}, { titleOf = () => null, locale = getLocale() } = {}) {
  const meta = sessionInfoMeta(input), rows = [];
  if (meta.createdAt) rows.push({ key: "started", label: t("Started on"), value: new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(new Date(meta.createdAt)) });
  if (meta.hasDesktopWorktree) rows.push({ key: "folder", label: t("Folder"), value: meta.originCwd, detail: t("The workspace is a worktree of this folder.") });
  if (meta.additionalDirectories) rows.push({ key: "additional", label: t("Additional folders"), value: meta.additionalDirectories.join("\n") });
  if (meta.forkedFromSessionId) rows.push({ key: "forked", label: t("Forked from"), value: str(titleOf(meta.forkedFromSessionId)) || t("Untitled session"), detail: meta.forkedFromSessionId });
  if (meta.scheduledTaskId) rows.push({ key: "scheduled", label: t("Scheduled task"), value: t("Started by a scheduled task"), detail: meta.scheduledTaskId });
  return rows;
}
