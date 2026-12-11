// Settings › Storage (official 18.57950.2 c71860c77 YM/hr/_P/wA/JS/cF): the dialog's copy and rules over OpenClaude
// Desktop's own storage report (electron/storage-usage.cjs). Pure, so it is tested without a renderer.
import { t, tn } from "../electron/i18n/index.mjs";

// The areas in the order the report lists them, with their meter colour. Official: Cowork categorical 1, Code 2,
// Runtime 3, App caches muted; the OpenClaude areas take the next categorical colours.
export const STORAGE_AREA_COLORS = Object.freeze({
  code: "var(--cds-chart-categorical-2)",
  workflows: "var(--cds-chart-categorical-4)",
  attachments: "var(--cds-chart-categorical-5)",
  imports: "var(--cds-chart-categorical-6)",
  engines: "var(--cds-chart-categorical-3)",
  app: "var(--cds-chart-muted)",
});
export const STORAGE_AREA_ORDER = Object.freeze(["code", "workflows", "attachments", "imports", "engines", "app"]);
export const WORKFLOW_LOG_WINDOWS = Object.freeze([0, 7, 30, 90]);

/** Bytes as the official fmt does (1024-based, one decimal from KB up). */
export function formatBytes(bytes, locale) {
  const value = Number.isFinite(bytes) && bytes > 0 ? bytes : 0;
  if (value === 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const index = Math.min(units.length - 1, Math.floor(Math.log(value) / Math.log(1024)));
  return `${(value / 1024 ** index).toLocaleString(locale, { maximumFractionDigits: index ? 1 : 0 })} ${units[index]}`;
}

/** The report's areas in order, labels translated (kinds too), each with its meter colour. */
export function storageAreas(report) {
  const list = Array.isArray(report?.areas) ? report.areas : [];
  return STORAGE_AREA_ORDER.map((id) => list.find((area) => area?.id === id)).filter(Boolean).map((area) => ({
    ...area,
    label: t(area.label),
    color: STORAGE_AREA_COLORS[area.id],
    kinds: (Array.isArray(area.kinds) ? area.kinds : []).map((kind) => ({ ...kind, label: kind.core ? kind.label : t(kind.label) })),
  }));
}

/** wA: "Measuring {done} of {total} worktrees · {files} · {size} so far" (no worktree part while there are none). */
export function scanProgressText(scan, format = formatBytes) {
  if (!scan) return "";
  const files = tn(scan.files, "{count} file", "{count} files");
  const size = t("{size} so far", { size: format(scan.bytes) });
  if (!(scan.worktreesTotal > 0)) return `${files} · ${size}`;
  const worktrees = tn(scan.worktreesTotal, "Measuring {done} of {count} worktree", "Measuring {done} of {count} worktrees", { done: Math.min(scan.worktreesDone, scan.worktreesTotal) });
  return t("{worktrees} · {files} · {size}", { worktrees, files, size });
}

/** YM ee: the Refresh/Stop button and the polite status line. */
export function scanStatus({ measuring, scan, stopRequested, hasValue, finished }) {
  if (stopRequested) return t("Stopping…");
  if (measuring && scan?.worktreesTotal > 0) return scanProgressText(scan);
  if (measuring && hasValue) return t("Refreshing…");
  if (measuring) return "";
  if (finished === "stopped") return t("Stopped measuring.");
  if (finished === "done") return t("Finished measuring.");
  return "";
}

/** The description under each area. */
export function areaDescription(area) {
  switch (area.id) {
    case "code": {
      const sessions = tn(area.sessionCount ?? 0, "{count} session", "{count} sessions");
      return area.worktreeCount > 0
        ? t("{sessions} and {worktrees}.", { sessions, worktrees: tn(area.worktreeCount, "{count} worktree", "{count} worktrees") })
        : t("{sessions}.", { sessions });
    }
    case "workflows": return tn(area.runCount ?? 0, "Records of {count} workflow run: logs, summaries and results.", "Records of {count} workflow runs: logs, summaries and results.");
    case "attachments": return tn(area.fileCount ?? 0, "{count} pasted image. Kept, because conversations may still show it.", "{count} pasted images. Kept, because conversations may still show them.");
    case "imports": return tn(area.fileCount ?? 0, "{count} imported chat. Kept, so you can open it.", "{count} imported chats. Kept, so you can open them.");
    case "engines": return t("Each engine’s own data on this computer. Kept, because removing it would break that engine’s sessions.");
    case "app": return t("Web cache, browser panes and logs.");
    default: return "";
  }
}
/** The Details disclosure's accessible name and the breakdown bar's label. */
export const AREA_DETAILS = Object.freeze({
  code: ["Code session details", "Code storage by kind"],
  workflows: ["Workflow run details", "Workflow storage by kind"],
  engines: ["Engine data details", "Engine storage by kind"],
  app: ["App cache details", "App storage by kind"],
});

/** The Disk space used description: progress, or when it was checked, plus the lower-bound note. */
export function totalNote(report) {
  return report?.incomplete ? t("Some folders weren’t measured, so the total could be higher.") : "";
}

// ---- Clear workflow run logs ----------------------------------------------------------------------------------
export const workflowWindowLabel = (days) => (days === 0 ? t("Any") : t("{days}+ days", { days }));
export function workflowSummary(preview, size) {
  return tn(preview.count, "{count} finished run · {size}", "{count} finished runs · {size}", { size });
}
export function workflowEmptyText(days) {
  return days === 0 ? t("No workflow run has logs to clear.") : t("No workflow run finished more than {days} days ago has logs to clear.", { days });
}
export const workflowRunningText = (count) => tn(count, "{count} run is running now and is left alone.", "{count} runs are running now and are left alone.");
export const workflowConfirmLabel = (count) => (count > 0 ? tn(count, "Clear logs of {count} run", "Clear logs of {count} runs") : t("Clear"));
/** The result lines: what was cleared, kept and failed (a toast each, as the official cleanup reports). */
export function workflowOutcome(result, format = formatBytes) {
  if (!result || result.errorCode === "expired") return { retry: true };
  if (result.errorCode === "already-running") return { error: t("Run logs are already being cleared.") };
  const success = result.cleared > 0 ? tn(result.cleared, "Cleared the logs of {count} run ({size}).", "Cleared the logs of {count} runs ({size}).", { size: format(result.bytes) })
    : result.kept === 0 && result.failed === 0 ? t("Nothing was cleared.") : null;
  const notes = [];
  if (result.kept > 0) notes.push(tn(result.kept, "{count} run was left alone (running or changed since).", "{count} runs were left alone (running or changed since)."));
  if (result.failed > 0) notes.push(tn(result.failed, "{count} run’s logs couldn’t be cleared.", "{count} runs’ logs couldn’t be cleared."));
  return { success, error: notes.join(" ") || null };
}
