import { closeSplitSide } from "./discard-draft-model.mjs";

// 0.3 → 0.1 port (code lane): View › Split View › Close Split View and its chord close the focused side through
// closeSplitSide (shared-16 bv closePane), so an unsent new-session draft there asks Discard draft? first, as ⌘W, the
// pane menu and the side's close button do. Other commands go to the store as before; the result says whether the
// command was taken (the chord's preventDefault).
export function splitCommand(store, command) {
  if (command !== "close") return store.command(command);
  const state = store.getState();
  if (!state.open) return false;
  void closeSplitSide(state.active, (side) => store.close(side));
  return true;
}
