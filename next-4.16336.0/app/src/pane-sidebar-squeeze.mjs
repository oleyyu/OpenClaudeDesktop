// User decision 12-11 (ui-display-bugcheck g10, a deliberate departure from 4.16336.0): official keeps the sidebar
// docked while a pane covers the chat's 320 px overflowMin shell (cc43287c9 Sje; shared-92 wg only folds the sidebar at
// ≤ sidebar + 330 − 1 px), so at 760 px a docked sidebar leaves a ~191 px chat under the pane. Here the frame then
// folds as on a narrow viewport (the sidebar becomes the 'Show sidebar' trigger and peek card, the stored
// preferences.sidebarCollapsed untouched) and comes back docked once the panes close or the window is wide enough.
import { CHAT_TILE_ID, minSize, tileIds } from "./tile-layout-model.mjs";

/** The chat tile's overflowMin as main.jsx tileDefs declares it (only the width counts here). */
export const SQUEEZE_TILES = Object.freeze([Object.freeze({ id: CHAT_TILE_ID, overflowMin: Object.freeze({ width: 320, anchor: "left" }) })]);

/** Whether the open panes need the room a docked sidebar takes: the layout's minimum row width (chat at its
 * overflowMin, each pane at minTileWidthPx, the gaps between) exceeds the window width left beside the sidebar. */
export function paneSqueezesSidebar({ layout, tiles = SQUEEZE_TILES, config, windowWidth, sidebarWidth }) {
  if (!layout?.root || !(windowWidth > 0) || !(sidebarWidth > 0)) return false;
  const ids = tileIds(layout);
  if (!(ids.size > 1 || !ids.has(CHAT_TILE_ID))) return false;
  const byId = new Map(tiles.map((tile) => [tile.id, tile]));
  const needed = minSize(layout.root, "row", (id) => byId.get(id), config) + (config?.padding ?? 0) * 2;
  return windowWidth - sidebarWidth < needed;
}
