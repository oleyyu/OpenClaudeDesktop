// panes-04 (claude-6.28899.6-1to1-20261130, ported with citation): the Changes "File list position" preference.
// 6.28899.6 cbbf81135-DKby_eLn.js: `G = "epitaxy-nifty-pudding"`, `K = ["auto","left","right"]`,
// `q()` reads it (anything else is "auto"), `J(e)` writes it, and `ae()` (ce12b3e72 `li`) answers whether the column
// sits on the right: `t === "auto" ? n : t === "right" !== r` with n = useContext(cadf264af `w`, default !1) and
// r = the document is rtl. 4.16336.0 gated that column behind `__gb__2446046106`; 6 dropped the flag (no chunk names it).
// panes-04 (r2): cadf264af `w` is `createContext(!1)`; c10f0af0c (line 71153) provides `{value: rowEndIds.has(tile.id)}` around
// each tile, rowEndIds = cc4128723 _o(layout) (tile-layout-model.mjs rowEndTileIds). The host's tile layout
// (source-tile-layout.jsx PaneTileContexts) provides TileRowEndContext the same way, so "auto" puts the column on the right
// while its tile sits at a row's end (and not at its start); a pane window has no tile around it (false).
import { createContext, useSyncExternalStore } from "react";
export const TileRowEndContext = createContext(false);

export const DIFF_FILE_LIST_POSITION_KEY = "epitaxy-nifty-pudding";
export const DIFF_FILE_LIST_POSITIONS = Object.freeze(["auto", "left", "right"]);

const listeners = new Set();
let memory = "auto";
const storage = () => { try { return globalThis.localStorage ?? null; } catch { return null; } };
export function readDiffFileListPosition() {
  let value = memory;
  try { const raw = storage()?.getItem(DIFF_FILE_LIST_POSITION_KEY); if (raw != null) value = JSON.parse(raw); } catch {}
  return value === "left" || value === "right" ? value : "auto";
}
export function writeDiffFileListPosition(value) {
  const next = value === "left" || value === "right" ? value : "auto";
  memory = next;
  try { storage()?.setItem(DIFF_FILE_LIST_POSITION_KEY, JSON.stringify(next)); } catch {}
  for (const listener of [...listeners]) listener();
}
function subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); }
export function useDiffFileListPosition() {
  return useSyncExternalStore(subscribe, readDiffFileListPosition, () => "auto");
}
/** cbbf81135 `ae`: whether the Changes file list sits on the (physical) right. */
export function diffFileListOnRight(position, rtl = false, autoValue = false) {
  return position === "auto" ? autoValue : (position === "right") !== rtl;
}
