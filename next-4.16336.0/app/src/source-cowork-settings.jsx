import React from 'react';
// Install the frame-sidebar-nav host table (useRouterState) before generated/cowork-settings-v4 evaluates,
// matching src/frame-sidebar-nav-body.jsx so standalone SSR and the Settings route share the same router store.
import './frame-sidebar-nav-host.jsx';
import { CoworkSettingsPage } from './generated/cowork-settings-v4/index.mjs';
import { CoworkSettingsHostProvider, useCoworkSettingsHostValue } from './source-cowork-settings-v4-adapters.jsx';

// web-live-482626c0a9 c71860c77-BpRkoa8D.js#me (4.16336.0 c71860c77-iq75iE8v.js#Q + live ports): Settings › Cowork.
// Official nav (shared-55): `e.push({id:"cowork", href:"/settings/cowork",…,icon:Nh})` with Nh = Tasks, right after
// Claude Code. On this computer the page shows, in Q/me order: Cowork files (cfea69990 P), Trusted Cowork folders
// (cabd7b1c1 se), Open links in built-in browser and Allowed sites (cdc95db1a f / p), and Global instructions
// (ced6780ff be / Te). The 3.6556.2 Memory section ("Use memory in sessions") was removed upstream in 4.16 and live.
// Dispatch, trusted devices, the guest pass and the session-host toggle need a claude.ai account and take their official
// closed branches (src/source-cowork-settings-v4-adapters.jsx). Global instructions is config.customInstructions.global.
export function SourceCoworkSettings({ config, desktopCall, onSave }) {
  const value = useCoworkSettingsHostValue({ config, call: desktopCall, onSave });
  return <CoworkSettingsHostProvider value={value}><CoworkSettingsPage deepLinkHeld={false} /></CoworkSettingsHostProvider>;
}
