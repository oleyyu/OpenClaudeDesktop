// Compatibility exports required by the official sidepanel bundle's static import.
// In Desktop Bridge mode the side panel renders the official Managed-by-Claude-Desktop view.
export function useChatArchive() {}
export function HistoryButton() { return null; }
export function ComposerControls({ R, actions, permission, send }) {
  return R.createElement("div", { className: "flex items-center gap-2" }, actions, permission, send);
}
