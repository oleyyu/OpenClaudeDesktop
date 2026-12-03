// chat-cowork-1to1 fix4 (narrow overlay): at 760 px a Cowork file opened in the Files tile (the host's stand-in for
// xE's SELECT_FILE drawer) left the chat tile 175 px wide, and the 320 px activity overlay, anchored to the chat tile's
// end, lost its left half. 4.16336.0: ca2ef848d d7 lays the drawer over the chat below its split minimum (fae = 696,
// any width under a 768 px viewport), and c21f11e6d xE never shows the narrow overlay over an open drawer
// (Dn closes the drawer before opening the overlay; Vi / Zo close the overlay before opening a file).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { DRAWER_SPLIT_MIN_PX, DRAWER_SPLIT_VIEWPORT_PX, drawerOverChat } from "../src/tile-layout-model.mjs";
import { coworkOverlayDrawerStep } from "../src/r4h-glue-decisions.mjs";

test("drawerOverChat follows d7: rt = (min-width: 768px) ? fae : Infinity, ct = 0 < ot < rt", () => {
  assert.equal(DRAWER_SPLIT_MIN_PX, 696);
  assert.equal(DRAWER_SPLIT_VIEWPORT_PX, 768);
  // 760 px window: every container is under rt = Infinity.
  assert.equal(drawerOverChat({ viewportWidth: 760, containerWidth: 472 }), true);
  assert.equal(drawerOverChat({ viewportWidth: 767, containerWidth: 751 }), true);
  // 1324 px window (new#7 territory): the drawer sits beside the chat, behaviour unchanged.
  assert.equal(drawerOverChat({ viewportWidth: 1324, containerWidth: 1036 }), false);
  assert.equal(drawerOverChat({ viewportWidth: 1324, containerWidth: 696 }), false);
  // A wide window whose container is under the split minimum: over the chat, as d7.
  assert.equal(drawerOverChat({ viewportWidth: 900, containerWidth: 695 }), true);
  // No measured container (ot = 0): ct is false.
  assert.equal(drawerOverChat({ viewportWidth: 760, containerWidth: 0 }), false);
  assert.equal(drawerOverChat({ viewportWidth: 760 }), false);
  assert.equal(drawerOverChat(), false);
});

test("coworkOverlayDrawerStep: the overlay and the drawer never share a drawer-over-chat body", () => {
  const off = { overlay: false, filesOpen: false };
  // Toggle opens the overlay over an open file → close the drawer (xE Dn `bt` branch: dm → closeDrawer, then ft(!0)).
  assert.equal(coworkOverlayDrawerStep({ before: { overlay: false, filesOpen: true }, now: { overlay: true, filesOpen: true }, overChat: true }), "close-files");
  // A file opened while the overlay is up → close the overlay (Vi / Zo start with ft(!1); cn = ht && !(X && bt)).
  assert.equal(coworkOverlayDrawerStep({ before: { overlay: true, filesOpen: false }, now: { overlay: true, filesOpen: true }, overChat: true }), "close-overlay");
  // Both already up when the row becomes drawer-over-chat (window narrowed) → the overlay gives way.
  assert.equal(coworkOverlayDrawerStep({ before: { overlay: true, filesOpen: true }, now: { overlay: true, filesOpen: true }, overChat: true }), "close-overlay");
  // Nothing to do.
  assert.equal(coworkOverlayDrawerStep({ before: off, now: { overlay: true, filesOpen: false }, overChat: true }), null);
  assert.equal(coworkOverlayDrawerStep({ before: off, now: { overlay: false, filesOpen: true }, overChat: true }), null);
  // Drawer beside the chat (wide): today's behaviour, no step.
  assert.equal(coworkOverlayDrawerStep({ before: { overlay: false, filesOpen: true }, now: { overlay: true, filesOpen: true }, overChat: false }), null);
  assert.equal(coworkOverlayDrawerStep({ now: { overlay: true, filesOpen: true }, overChat: true }), "close-files");
  assert.equal(coworkOverlayDrawerStep({}), null);
});

test("SourceCoworkProgress measures the tiles row and applies the step", () => {
  const source = fs.readFileSync(new URL("../src/source-surfaces.jsx", import.meta.url), "utf8");
  assert.match(source, /import \{ drawerOverChat \} from '\.\/tile-layout-model\.mjs';/);
  assert.match(source, /import \{ coworkOverlayDrawerStep \} from '\.\/r4h-glue-decisions\.mjs';/);
  assert.match(source, /<aside ref=\{asideRef\}/);
  assert.match(source, /closest\('\.tiles-container'\)/);
  assert.match(source, /step === 'close-files'\) onCloseFile\?\.\(\)/);
  assert.match(source, /step === 'close-overlay'\) onCloseOverlay\?\.\(\)/);
});
