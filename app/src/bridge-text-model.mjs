// Fixed sentences a bridge core writes in English (turn errors, the italic notes it adds to a turn, a connector's
// sign-in hint, a refusal), shown in the UI language: a table of the known ones, each a t() key with the same
// placeholders, matched exactly; anything else is shown as the core wrote it.
import { t } from "../electron/i18n/index.mjs";

const PATTERNS = [
  // DeepSeek goals (codex-app-server goals.js goalMutate).
  [/^The goal used all its rounds\. Set a new goal with \/goal to keep going\.$/, () => t("The goal used all its rounds. Set a new goal with /goal to keep going.")],
  [/^The goal is already running\.$/, () => t("The goal is already running.")],
  [/^The goal can’t do that from where it is now\.$/, () => t("The goal can’t do that from where it is now.")],
  [/^The goal changed meanwhile\. Try again\.$/, () => t("The goal changed meanwhile. Try again.")],
  [/^This session has no goal\. Set one with \/goal and an objective\.$/, () => t("This session has no goal. Set one with /goal and an objective.")],
  [/^Add the new objective after \/goal edit\.$/, () => t("Add the new objective after /goal edit.")],
  // Customize › Agents' Create agent on OpenCode (opencode-bridge index.js agentWrite / agentRemove).
  [/^An agent named ([a-z0-9-]+) already exists there\.$/, (name) => t("An agent named {name} already exists there.", { name })],
  [/^Use lowercase letters, digits and dashes for the agent name\.$/, () => t("Use lowercase letters, digits and dashes for the agent name.")],
  [/^Describe when to use this agent\.$/, () => t("Describe when to use this agent.")],
  [/^Write the model as provider\/model\.$/, () => t("Write the model as provider/model.")],
  [/^Write the agent’s instructions\.$/, () => t("Write the agent’s instructions.")],
  [/^Open a project first to add an agent to it\.$/, () => t("Open a project first to add an agent to it.")],
  [/^This agent has no file of its own to remove\.$/, () => t("This agent has no file of its own to remove.")],
  // acp-bridge server.js deferRestart: a settings change waiting for (or cutting short) the session's background work.
  [/^(.+) keeps its current settings while its background work runs \((.+)\)\. Your change applies once that work has ended\.$/,
    (core, work) => t("{core} keeps its current settings while its background work runs ({work}). Your change applies once that work has ended.", { core, work: work === "scheduled tasks" ? t("scheduled tasks") : work })],
  [/^(.+) restarted to apply the stricter permission mode, which stopped its background work \((.+)\)\.$/,
    (core, work) => t("{core} restarted to apply the stricter permission mode, which stopped its background work ({work}).", { core, work: work === "scheduled tasks" ? t("scheduled tasks") : work })],
  // acp-bridge server.js rewind: files the agent's own rewind could not put back.
  [/^(.+) could not restore some files: (.+)$/, (core, files) => t("{core} could not restore some files: {files}", { core, files })],
];

/** The UI-language text for a known bridge sentence, else the text itself. */
export function localizeBridgeText(text) {
  if (typeof text !== "string" || !text) return text;
  for (const [pattern, render] of PATTERNS) {
    const match = pattern.exec(text);
    if (match) return render(...match.slice(1));
  }
  return text;
}

/** A turn note the bridge renders as one italic paragraph (`_…_`): its sentence localized, the markup kept. */
export function localizeBridgeNote(text) {
  if (typeof text !== "string") return text;
  const note = /^_([^_\n][\s\S]*[^_\n])_$/.exec(text);
  if (!note) return text;
  const localized = localizeBridgeText(note[1]);
  return localized === note[1] ? text : `_${localized}_`;
}
