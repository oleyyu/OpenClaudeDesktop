import { t } from "../electron/i18n/index.mjs";
// Labels for the agents' own settings OpenClaude Desktop can change (codeDesktop/coreSettings/*): keyed by the
// setting's dotted key so the bridge never sends display text. An unknown key keeps its key as the label.
const LABELS = {
  // OpenCode's Exa web search (OPENCODE_ENABLE_EXA).
  "websearch.enabled": () => [t("Web search"), t("Give OpenCode its web search tool with any provider. Searches go to Exa’s public search service. OpenCode restarts when nothing is running.")],
  // OpenCode 2.x's own model service (opencode-bridge core-settings.js models.zen): off denies its provider.
  "models.zen": () => [t("OpenCode Zen models"), t("The models OpenCode comes with, from its own OpenCode Zen service. Signed out, these are its free models. Turn this off to list only the providers you added.")],
  // OpenCode's experimental background sub-agents (OPENCODE_EXPERIMENTAL_BACKGROUND_SUBAGENTS).
  "subagents.background": () => [t("Background sub-agents"), t("Let OpenCode run sub-agents in the background while it keeps working, and tell it when each finishes. Experimental in OpenCode. OpenCode restarts when nothing is running.")],
};
// A select setting's option as the UI names it; an unknown option shows as it is.
const OPTION_LABELS = {};
/** The text a select setting's option shows. */
export function coreSettingOptionLabel(key, option) {
  return OPTION_LABELS[key]?.[option]?.() ?? String(option);
}
/** A setting's label and description; `core` (boot.core, or a core id) picks a core's own wording where it differs. */
export function coreSettingLabel(key, core) {
  const id = typeof core === "string" ? core : typeof core?.engine === "string" ? core.engine : typeof core?.id === "string" ? core.id : null;
  const entry = LABELS[key]?.(id);
  return entry ? { label: entry[0], description: entry[1] } : { label: key, description: "" };
}
/** The '{value} (default)' text of a setting's default for its select / input placeholder. */
export function coreSettingDefault(setting) {
  if (setting.default === null || setting.default === undefined) return t("Default");
  if (setting.type === "boolean") return setting.default ? t("On by default") : t("Off by default");
  return t("Default: {value}", { value: setting.type === "select" ? coreSettingOptionLabel(setting.key, setting.default) : String(setting.default) });
}
