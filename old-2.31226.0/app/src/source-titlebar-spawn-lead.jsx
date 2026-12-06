import "./source-titlebar-spawn-lead.css";
// The Code titlebar's lead while the draft's first send starts its session (ported from 0.3 source-titlebar-spawn-lead.jsx,
// 3.6556.2 c73f45bc3 ay, by way of the 0.2 port; port-v01-shell), drawn with 0.1's own titlebar parts
// (source-titlebar.css st-*): a role="status" span with the sr-only "Loading session", the local origin glyph (st-origin,
// as a loaded session's lead), the title skeleton a loading session shows (st-title-skeleton) and, once a title is
// known, the static folder pill (st-folder, the same pill a session's lead has).
import React from "react";
import { Icon } from "./icons";
import { titlebarSpawnLeadProps } from "./titlebar-spawn-lead-model.mjs";
import { t } from "../electron/i18n/index.mjs";

export function SourceTitlebarSpawnLead({ spawn, title, compact = false }) {
  const lead = titlebarSpawnLeadProps({ spawn, title });
  if (!lead) return null;
  return <div className="st-lead" data-pills-compact={compact || undefined} data-spawn-lead="">
    <span role="status" className="st-spawn-lead">
      <span className="st-visually-hidden">{t("Loading session")}</span>
      <span className="st-origin"><span className="st-origin-glyph" aria-hidden="true"><Icon name="Laptop" size={18} /></span></span>
      <span className="st-title-and-pill">
        {lead.title ? <span className="session-title st-title st-spawn-title">{lead.title}</span> : <span className="st-title-skeleton" aria-hidden="true" />}
        {lead.pill && <span className="st-folder st-spawn-folder">
          <Icon name="Folder" size={12} className="st-folder-glyph" />
          <span className="st-folder-label" data-testid="epitaxy-origin-label">{lead.origin.label}</span>
        </span>}
      </span>
    </span>
  </div>;
}
