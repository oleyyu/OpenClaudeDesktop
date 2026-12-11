// ui-display-bugcheck 12-10 g10 (user decision 12-11): at 760 px a docked sidebar plus an open Changes / Files pane left
// the chat ~191 px wide under the pane (official 4.16336.0 does the same; the user chose to fold the sidebar instead).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { SQUEEZE_TILES, paneSqueezesSidebar } from "../src/pane-sidebar-squeeze.mjs";
import { CHAT_TILE_ID, TILE_CONFIG, chatOnlyLayout, fromSpec } from "../src/tile-layout-model.mjs";

const tiles = [{ id: CHAT_TILE_ID, overflowMin: { width: 320, anchor: "left" } }, { id: "changes" }, { id: "files" }, { id: "terminal" }];
// The Code session line config (tile-line-model lineTileConfig over shared-20 f_(!0): gap 1, padding 0); that module pulls
// in DOM-bound generated code, so its numbers are restated here.
const config = { ...TILE_CONFIG, gap: 1, padding: 0 };
const row = (...children) => fromSpec({ direction: "row", children: [CHAT_TILE_ID, ...children] });
const squeeze = (layout, windowWidth, sidebarWidth = 288) => paneSqueezesSidebar({ layout, tiles, config, windowWidth, sidebarWidth });

test("a pane beside the chat folds the docked sidebar only when the chat would lose its 320 px shell", () => {
  assert.equal(squeeze(row("changes"), 760), true, "760: 472 px beside the sidebar < 320 + gap + 280");
  assert.equal(squeeze(row("files"), 760), true);
  assert.equal(squeeze(row("changes"), 1324), false, "1324: 1036 px is room enough");
  assert.equal(squeeze(row("changes"), 900), false, "900: 612 px holds 320 + 1 + 280");
  assert.equal(squeeze(row("changes", "terminal"), 900), true, "two panes side by side need 320 + 2 × 280 + gaps");
  assert.equal(squeeze(chatOnlyLayout(), 760), false, "no pane, no fold");
  assert.equal(squeeze(row("changes"), 760, 0), false, "no docked sidebar width, nothing to fold");
});

test("SQUEEZE_TILES carries the chat's 320 px overflowMin", () => {
  assert.equal(SQUEEZE_TILES.find((tile) => tile.id === CHAT_TILE_ID).overflowMin.width, 320);
  assert.equal(paneSqueezesSidebar({ layout: row("changes"), config, windowWidth: 760, sidebarWidth: 288 }), true);
});

test("a pane stacked under another needs only one pane width", () => {
  const stacked = fromSpec({ direction: "row", children: [CHAT_TILE_ID, { direction: "column", children: ["changes", "terminal"] }] });
  assert.equal(squeeze(stacked, 900), false);
});

test("main.jsx folds the frame as a narrow viewport while panes squeeze it, without writing sidebarCollapsed", () => {
  const main = readFileSync(new URL("../src/main.jsx", import.meta.url), "utf8");
  assert.match(main, /const narrowViewport = narrowMedia \|\| cuDocked \|\| paneSqueeze;/);
  assert.match(main, /setIsNarrowViewport\(narrowMedia \|\| paneSqueeze\)/);
  // Worked out during render (same commit as the layout change), not in an effect: an effect-time fold left the session
  // rail docked beside a 472 px chat after the pane closed (rail-layout Yx measured the transient folded row).
  assert.match(main, /const paneSqueeze = side === 0 && !NO_SIDEBAR && !PANE_WINDOW && paneSqueezesSidebar\(\{ layout: squeezeLayout, config: lineTileConfig\(\),/);
  assert.match(main, /useSyncExternalStore\(tileStore\.subscribe, \(\) => tileStore\.getState\(\)\.sessions\[current \?\? HOME_TILE_KEY\]\?\.tileLayout \?\? null\)/);
  assert.doesNotMatch(main, /setPaneSqueeze/);
  assert.match(main, /const tileDefs = useMemo\(\(\) => \[\{ id: CHAT_TILE_ID, name: t\("Chat"\), overflowMin: \{ width: 320, /, "SQUEEZE_TILES restates this width");
  assert.doesNotMatch(main, /paneSqueeze[^\n]*setSidebarCollapsed|setSidebarCollapsed\([^)]*paneSqueeze/);
});
