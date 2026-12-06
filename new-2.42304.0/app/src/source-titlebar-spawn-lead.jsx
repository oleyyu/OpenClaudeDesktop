import "./source-titlebar-spawn-lead.css";
// The Code titlebar's lead while the draft's first send starts its session (ported from 0.3 source-titlebar-spawn-lead.jsx,
// 3.6556.2 c73f45bc3 ay; port-v02-shell), drawn with 0.2's own titlebar parts (source-titlebar.css st-*): a role="status"
// span with the sr-only "Loading session", the local origin glyph (st-origin, as a loaded session's lead; none in rail
// mode), the title ghost (generated 2.42304.0 titlebar-title-skeleton.mjs) and, once a title is known, the static folder
// pill (st-folder cursor-default, the same pill a loading session shows).
import React from "react";
import { Icon } from "./icons";
import { TitlebarTitleSkeleton } from "./generated/code-current/titlebar-title-skeleton.mjs";
import { LEAD_NO_ORIGIN_CLASS } from "./generated/session-rail-kit/rail-column.mjs";
import { titlebarSpawnLeadProps } from "./titlebar-spawn-lead-model.mjs";
import { t } from "../electron/i18n/index.mjs";

export function SourceTitlebarSpawnLead({ spawn, title, railMode = false, pillsCompact = false }) {
  const lead = titlebarSpawnLeadProps({ spawn, title, railMode });
  if (!lead) return null;
  return <div className="st-lead group/lead" data-pills-compact={pillsCompact || undefined} data-spawn-lead="">
    <span role="status" className="st-spawn-lead">
      <span className="st-visually-hidden">{t("Loading session")}</span>
      {lead.bare ? <span className={LEAD_NO_ORIGIN_CLASS} />
        : <span className="st-origin"><span className="st-origin-glyph" aria-hidden="true"><Icon name="Laptop" size={18} /></span></span>}
      <span className="st-title-and-pill">
        <TitlebarTitleSkeleton title={lead.title} />
        {lead.pill && <span className="st-folder cursor-default">
          <Icon name="Folder" size={12} className="st-folder-glyph" />
          <span className="st-folder-label" data-testid="epitaxy-origin-label">{lead.origin.label}</span>
        </span>}
      </span>
    </span>
  </div>;
}
