// Multi-core sidebar: the agent core's logo in a Code row's icon slot (foreign-sessions-model.mjs), shown on every row
// while the list holds more than one core's sessions. The marks are the vendor logos Settings › Cores uses
// (brand-logos.mjs, static SVG strings shipped with the app); a core without one shows the generic box glyph.
import React from "react";
import { BRAND_SVGS } from "./brand-logos.mjs";
import { Icon } from "./icons";
import { coreBrand, coreLabel } from "./foreign-sessions-model.mjs";
import "./source-sidebar-core-logo.css";

export function SidebarCoreLogo({ core, size = 14 }) {
  const brand = coreBrand(core);
  return <span className="sscl" data-core={core || undefined} style={{ "--sscl-size": `${size}px` }} title={coreLabel(core) || undefined} aria-hidden="true">
    {brand ? <span className="sscl-mark" dangerouslySetInnerHTML={{ __html: BRAND_SVGS[brand] }} /> : <Icon name="Box" size={size} />}
  </span>;
}
