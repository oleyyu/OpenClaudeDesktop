// DisclosureCaret, ported with citation from Claude Desktop 6.28899.6 shared-frame-DeSSgTpM.js#hO (exported `ua`;
// claude-6.28899.6-1to1-20261130 panes-11 / panes-25, FIDELITY POLICY 3). cds-core stays on 4.16336.0 (foundation-handoff
// cdsCore.finalVersion), which has no DisclosureCaret: 4.16 drew the rail card / file tree disclosure as CaretRightFilled
// (or CaretRight) rotated +90deg when open. 6.28899.6 draws one component everywhere:
//
//   function hO({ open, size, customSize, besideText, className, style, ...rest }) {
//     c = open ?? false; u = J(dd)                       // dd: the Button's icon size context (Button provides Oe)
//     d = To(size ?? u ?? "sm"); f = customSize ?? xo[d].px; p = f > xo.sm.px ? "lg" : "md"; m = `${f / xo[p].px}em`
//     <zo data-open={c ? "" : undefined} {...rest} name="CaretDownSmall" size={p}
//         className={Q("transition-transform duration-fast motion-reduce:transition-none", !c && "-rotate-90 page-rtl:rotate-90", className)}
//         style={{ width: m, height: m, contain: "layout paint", pointerEvents: "none", ...(besideText && { translate: "0 0.5px" }), ...style }} />
//   }
//
// Host mapping: zo -> 4.16 CdsIcon (same `data-cds="Icon"` glyph span, CaretDownSmall U+F003 is in both icon tables), Q ->
// cdsClassNames, dd -> CdsButtonIconSizeContext (4.16 shared-frame Ku, the same Button-provided icon size). xo / wo below
// are the 6.28899.6 shared-frame size table and size resolver (lines 2473-2495 of the readable copy), constants only.
import React, { useContext } from "react";
import { CdsIcon, CdsButtonIconSizeContext, cdsClassNames } from "./cds-core.mjs";

// shared-frame xo (px only) and Co / wo / To.
const ICON_PX = Object.freeze({ xs: 12, sm: 16, md: 20, lg: 24, xl: 28, xxl: 32 });
const ICON_SIZES = Object.freeze(["xs", "sm", "md", "lg", "xl", "xxl"]);
function resolveIconSize(size = "md") {
  if (size === "auto") return "md";
  if (size === "auto-sm" || size === "auto-lg") return ICON_SIZES[ICON_SIZES.indexOf("md") + (size === "auto-lg" ? 1 : -1)] ?? "md";
  return size;
}

export function DisclosureCaret({ open, size, customSize, besideText, className, style, ...rest }) {
  const isOpen = open !== undefined && open;
  const beside = besideText !== undefined && besideText;
  const contextSize = useContext(CdsButtonIconSizeContext);
  const resolved = resolveIconSize(size ?? contextSize ?? "sm");
  const px = customSize ?? ICON_PX[resolved] ?? ICON_PX.sm;
  const iconSize = px > ICON_PX.sm ? "lg" : "md";
  const em = `${px / ICON_PX[iconSize]}em`;
  return (
    <CdsIcon
      data-open={isOpen ? "" : undefined}
      {...rest}
      name="CaretDownSmall"
      size={iconSize}
      className={cdsClassNames("transition-transform duration-fast motion-reduce:transition-none", !isOpen && "-rotate-90 page-rtl:rotate-90", className)}
      style={{ width: em, height: em, contain: "layout paint", pointerEvents: "none", ...(beside && { translate: "0 0.5px" }), ...style }}
    />
  );
}
