// Settings › General › System › "Quick Entry" (port-v01-shell): the switch for the floating prompt bar
// (electron/quick-entry/host.cjs, config.quickEntryEnabled, off by default). On macOS its shortcut is the original's web
// Quick Entry accelerator, Alt+Space (⌥ Space); elsewhere only the menu bar icon opens it.
import { t } from "../electron/i18n/index.mjs";

export const QUICK_ENTRY_SETTING = "quickEntryEnabled";
export const QUICK_ENTRY_MAC_SHORTCUT = "⌥ Space";

export function quickEntrySettingCopy(mac) {
  return {
    label: t("Quick Entry"),
    description: mac
      ? t("Message OpenClaude Desktop from anywhere: press {shortcut}, or click its menu bar icon.", { shortcut: QUICK_ENTRY_MAC_SHORTCUT })
      : t("Message OpenClaude Desktop from anywhere: click its menu bar icon."),
  };
}
