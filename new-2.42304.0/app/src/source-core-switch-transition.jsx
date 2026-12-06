// Core switch transition overlay (source-core-switch-transition.jsx).
// Smoothly bridges switching agent cores (from the left sidebar or Settings › Cores), including across location.reload():
//   - "switching": frosted veil + core handoff card fade in as the new core starts
//   - "settling":  mounted already opaque on frame 0 after a reload so there is no blank cut
//   - "leaving":   dissolves out cleanly once the new core's UI is ready
import React, { useEffect } from "react";
import { t } from "../electron/i18n/index.mjs";
import { coreLabel } from "./foreign-sessions-model.mjs";
import { SidebarCoreLogo } from "./source-sidebar-core-logo.jsx";
import "./source-core-switch-transition.css";

/**
 * @param {object} props
 * @param {{ from?: string | null, to: string, phase: "switching" | "settling" | "leaving" } | null} props.state
 */
export function CoreSwitchTransition({ state }) {
  const active = !!state?.to;
  const phase = state?.phase ?? "switching";
  const from = state?.from && state.from !== state?.to ? state.from : null;
  const to = state?.to ?? null;

  // Expose the switching core on <html> so sidebar sections and the main pane can coordinate subtle CSS transitions.
  useEffect(() => {
    const root = document.documentElement;
    if (!active || !to) {
      root.removeAttribute("data-core-switching");
      root.removeAttribute("data-core-switching-phase");
      return undefined;
    }
    root.setAttribute("data-core-switching", to);
    root.setAttribute("data-core-switching-phase", phase);
    return () => {
      root.removeAttribute("data-core-switching");
      root.removeAttribute("data-core-switching-phase");
    };
  }, [active, to, phase]);

  if (!active || !to) return null;

  const targetName = coreLabel(to);
  return (
    <div
      className="scst-overlay"
      data-core-switch-overlay=""
      data-phase={phase}
      data-to-core={to}
      data-from-core={from || undefined}
      role="status"
      aria-live="polite"
      aria-busy={phase !== "leaving"}
    >
      <div className="scst-card">
        <div className="scst-logos" aria-hidden="true">
          {from && (
            <>
              <span className="scst-badge scst-badge--from">
                <SidebarCoreLogo core={from} size={22} />
              </span>
              <span className="scst-arrow">
                <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
                  <path
                    d="M4.5 10h10.5m0 0-3.75-3.75M15 10l-3.75 3.75"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </span>
            </>
          )}
          <span className="scst-badge scst-badge--to">
            <SidebarCoreLogo core={to} size={24} />
          </span>
        </div>
        <div className="scst-label">{t("Switching to {core}…", { core: targetName })}</div>
        <div className="scst-track" aria-hidden="true">
          <span className="scst-bar" />
        </div>
      </div>
    </div>
  );
}
