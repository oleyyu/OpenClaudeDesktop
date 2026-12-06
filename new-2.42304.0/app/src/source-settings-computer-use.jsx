// Settings › This computer › System › Computer use. The official section (2.42304.0 c71860c77 `ii`, under the System
// group of /settings/desktop): the "Computer use" title with a neutral Beta badge, the section description, and the
// "Enable computer use" switch (config.agentComputerUse here; the official preference is chicagoEnabled). With it off,
// the computer-use tools leave every session's tool list (main.cjs agentToolGroupEnabled "computer-use").
//
// "Unhide apps when Claude finishes" (official chicagoAutoUnhide, Ess7TkMY61 / T7z5SKWO2K): the apps hidden before
// full-screen actions come back when the turn ends (config.computerUseAutoUnhide; unset reads as on).
//
// Two local rows the official section doesn't have (user's call, 2026-10-20):
//   Allowed apps  what sessions allowed right now ("Allow for this session" lasts until the app quits), each removable.
//                 Drawn exactly as the official Denied apps block (`Xr`): chips in flex flex-wrap gap-1.5, each with its
//                 name and a ghost xxs X button; the empty text in text-footnote text-secondary.
//   Teach mode    whether the guided walkthrough can run here (useComputerUseTeachStatus: the native module and the
//                 Accessibility / Screen Recording permissions, from computer-use:probe). No control: the official app has
//                 no teach entry in Settings at all — the agent offers a walkthrough (request_teach_access) when the user
//                 asks to be taught, and its card asks before it starts.
import React, { useCallback, useEffect, useState } from 'react';
import { t } from '../electron/i18n/index.mjs';
import { SourceSwitch as SettingSwitch } from './source-switch.jsx';
import { SourceSettingsButton } from './source-settings-button.jsx';
import { SourceSegments } from './source-segments.jsx';
import { SourceSelect } from './source-select.jsx';
import { SourceMenu } from './source-menu.jsx';
import './source-settings-computer-use.css';

/** The apps every session has allowed right now (service.cjs allGrants) and a revoke that refreshes them. */
export function useComputerUseGrants(desktopCall, active) {
  const [apps, setApps] = useState(null);
  const load = useCallback(async () => {
    try {
      const answer = await desktopCall('computer-use:all-grants', {});
      setApps(answer?.ok && Array.isArray(answer.result?.apps) ? answer.result.apps : []);
    } catch { setApps([]); }
  }, [desktopCall]);
  useEffect(() => { if (active) void load(); }, [active, load]);
  const revoke = useCallback(async (bundleId) => {
    await desktopCall('computer-use:revoke', { bundleId });
    await load();
  }, [desktopCall, load]);
  return { apps, revoke, reload: load };
}

/**
 * Whether teach mode can run on this computer (computer-use:probe): "available", "permissions" (Accessibility or Screen
 * Recording is off) or "unavailable" (no native module); null while it is being read.
 */
export function useComputerUseTeachStatus(desktopCall, active) {
  return useComputerUseProbe(desktopCall, active).teachStatus;
}

export function useComputerUseProbe(desktopCall, active) {
  const [state, setState] = useState({ teachStatus: null, permissions: null });
  useEffect(() => {
    if (!active) return undefined;
    let live = true;
    (async () => {
      let next = { teachStatus: 'unavailable', permissions: null };
      try {
        const answer = await desktopCall('computer-use:probe', {});
        if (answer?.ok) {
          const accessibility = answer.result?.axTrusted === true, screenRecording = answer.result?.screenCapture === true;
          next = { teachStatus: accessibility && screenRecording ? 'available' : 'permissions', permissions: { accessibility, screenRecording } };
        }
      } catch { /* unavailable */ }
      if (live) setState(next);
    })();
    return () => { live = false; };
  }, [desktopCall, active]);
  return state;
}

/** Installed apps for Denied apps' Add app menu (computer-use:installed-apps). */
export function useComputerUseInstalledApps(desktopCall, active) {
  const [apps, setApps] = useState([]);
  useEffect(() => {
    if (!active) return undefined;
    let live = true;
    Promise.resolve(desktopCall('computer-use:installed-apps', {})).then((answer) => {
      if (live) setApps(Array.isArray(answer?.apps) ? answer.apps.filter((app) => typeof app?.bundleId === 'string' && typeof app?.displayName === 'string') : []);
    }, () => { if (live) setApps([]); });
    return () => { live = false; };
  }, [desktopCall, active]);
  return apps;
}

export function ComputerUseDeniedAppsControl({ denied, installed, disabled, onChange }) {
  const [anchor, setAnchor] = useState(null);
  const deniedSet = new Set(denied);
  const choices = (installed || []).filter((app) => !deniedSet.has(app.bundleId)).sort((a, b) => a.displayName.localeCompare(b.displayName));
  return <>
    <SourceSettingsButton variant="secondary" size="sm" disabled={disabled || choices.length === 0}
      onClick={(event) => setAnchor(anchor ? null : event.currentTarget)}>{t('Add app')}</SourceSettingsButton>
    {anchor && <SourceMenu.Popup anchor={anchor} side="bottom" align="end" label={t('Add app')} onClose={() => setAnchor(null)}>
      {choices.map((app) => <SourceMenu.Item key={app.bundleId} onClick={() => { setAnchor(null); onChange([...denied, app.bundleId]); }}>{app.displayName}</SourceMenu.Item>)}
    </SourceMenu.Popup>}
  </>;
}

export function ComputerUseDeniedApps({ denied, installed, disabled, onChange }) {
  if (!denied?.length) return <p className="text-footnote text-secondary">{t('No apps denied. Add an app to automatically reject DeepSeek’s requests for it.')}</p>;
  const names = new Map((installed || []).map((app) => [app.bundleId, app.displayName]));
  return <div className="flex flex-wrap gap-1.5" data-computer-use-denied="">
    {denied.map((bundleId) => {
      const name = names.get(bundleId) ?? bundleId;
      return <div key={bundleId} className="bg-surface-0 border-border-300 flex items-center gap-1.5 rounded-md border px-2 py-1 text-sm" title={bundleId}>
        <span className="text-primary">{name}</span>
        <SourceSettingsButton variant="ghost" size="xxs" iconOnly icon="X" iconSize="auto-sm" flush="end" disabled={disabled}
          aria-label={t('Remove {app} from deny list', { app: name })} onClick={() => onChange(denied.filter((id) => id !== bundleId))}/>
      </div>;
    })}
  </div>;
}

export function computerUseTccState({ teachStatus = null, permissions = null } = {}) {
  if (permissions) return { accessibility: permissions.accessibility ? 'granted' : 'notDetermined', screenRecording: permissions.screenRecording ? 'granted' : 'notDetermined' };
  return teachStatus === 'unavailable' ? { accessibility: 'notSupported', screenRecording: 'notSupported' } : null;
}
export const computerUsePermissionRowsShown = (tcc) => tcc !== null && (tcc.accessibility !== 'notSupported' || tcc.screenRecording !== 'notSupported');
const permissionBadge = (status) => status === 'granted' ? t('Granted') : status === 'notSupported' ? t('Not supported') : t('Not requested');
export function ComputerUsePermissionControl({ status, onOpen }) {
  return <div className="flex items-center gap-2">
    <span className="ccmd-badge">{permissionBadge(status)}</span>
    {status === 'granted' || status === 'notSupported' ? null : <SourceSettingsButton variant="secondary" size="sm" onClick={onOpen}>{t('Open System Settings')}</SourceSettingsButton>}
  </div>;
}

/** The teach row's text for a status (null — still reading — reads as available). */
export function computerUseTeachDescription(status) {
  if (status === 'permissions') return t('Needs Accessibility and Screen Recording permission.');
  if (status === 'unavailable') return t('Not available on this computer.');
  return t('Ask DeepSeek to show you how, step by step.');
}

// Backend (local row, user's call 2026-11-08; config.computerUseBackend, electron/computer-use/agent-desktop.cjs):
// OpenClaude Desktop's own computer use (the default) or vercel-labs/agent-desktop, a CLI installed separately, which
// then sends the screen-wide input. Drawn like Notification sound (SourceSelect sselect-width-160, align end).
export const COMPUTER_USE_BACKEND_ITEMS = [{ value: 'openclaude', label: 'Built-in' }, { value: 'agent-desktop', label: 'agent-desktop', description: 'Full-screen input only' }];
/** The saved backend as the select shows it: anything but agent-desktop reads as the built-in. */
export const computerUseBackendValue = (value) => (value === 'agent-desktop' ? 'agent-desktop' : 'openclaude');

/** agent-desktop on this computer (computer-use:agent-desktop-status), read while `active`; null while it is being read. */
export function useAgentDesktopStatus(desktopCall, active) {
  const [status, setStatus] = useState(null);
  useEffect(() => {
    if (!active) return undefined;
    let live = true;
    setStatus(null);
    const read = async () => {
      let next = { installed: false, error: true };
      try {
        const answer = await desktopCall('computer-use:agent-desktop-status', {});
        if (answer?.ok && answer.result && typeof answer.result === 'object') next = answer.result;
      } catch { /* reads as not found */ }
      if (live) setStatus(next);
    };
    void read();
    // Back from System Settings (Open Settings) or Terminal (the install command): read it again.
    const onFocus = () => { void read(); };
    globalThis.addEventListener?.('focus', onFocus);
    return () => { live = false; globalThis.removeEventListener?.('focus', onFocus); };
  }, [desktopCall, active]);
  return status;
}

const AD = { name: 'agent-desktop' };
/**
 * agent-desktop's state as one short line: {tone: 'checking' | 'ready' | 'missing' | 'permission', text}. The path and
 * the install commands go in `detail` (the line's tooltip and a code chip), not in the sentence.
 */
export function agentDesktopState(status) {
  if (status === null || status === undefined) return { tone: 'checking', text: t('Checking {name}…', AD) };
  if (!status.installed) return { tone: 'missing', text: t('{name} isn’t installed', AD), code: 'npm i -g agent-desktop' };
  const label = status.version ? `${AD.name} ${status.version}` : AD.name;
  if (status.permissions?.accessibility === 'denied') return { tone: 'permission', text: t('{name} needs Accessibility permission', AD), detail: status.path };
  return { tone: 'ready', text: t('{name} is ready', { name: label }), detail: status.path };
}
/** The plain text of that line (search, tests). */
export function agentDesktopStatusText(status) {
  const state = agentDesktopState(status);
  return state.code ? `${state.text} · ${state.code}` : state.text;
}

/** The status line under the Backend row: a dot, the short text, and the one thing to do about it. */
export function AgentDesktopStatus({ status, onOpenPermission }) {
  const state = agentDesktopState(status);
  return <div className="cu-status text-footnote text-secondary" data-agent-desktop-status={state.tone === 'missing' ? 'missing' : state.tone === 'checking' ? 'checking' : 'installed'} title={state.detail}>
    <span className="cu-status-dot" data-tone={state.tone} aria-hidden="true"/>
    <span>{state.text}</span>
    {state.code && <code className="cu-status-code">{state.code}</code>}
    {state.tone === 'permission' && onOpenPermission && <SourceSettingsButton variant="secondary" size="xs" className="cu-status-action" onClick={onOpenPermission}>{t('Open Settings')}</SourceSettingsButton>}
  </div>;
}

/** The preferred mode (background / full_control) and a setter that persists it (main.cjs computer-use:*-preferred-mode). */
export function useComputerUsePreferredMode(desktopCall, active) {
  const [mode, setModeState] = useState('background');
  const load = useCallback(async () => {
    try {
      const answer = await desktopCall('computer-use:preferred-mode', {});
      if (answer?.ok && (answer.result?.mode === 'background' || answer.result?.mode === 'full_control')) setModeState(answer.result.mode);
    } catch { /* leave the default */ }
  }, [desktopCall]);
  useEffect(() => { if (active) void load(); }, [active, load]);
  const setMode = useCallback(async (next) => {
    setModeState(next);
    try { await desktopCall('computer-use:set-preferred-mode', { mode: next }); } catch { await load(); }
  }, [desktopCall, load]);
  return { mode, setMode };
}

/**
 * The preferred-mode control (official c71860c77 `ii`): the segmented control Background / Full control in the row's
 * control slot, labelled by the row ("Mode").
 */
export function ComputerUsePreferredMode({ mode, onChange, disabled }) {
  return <SourceSegments label={t('Mode')} value={mode} disabled={disabled}
    options={[{ value: 'background', label: t('Background') }, { value: 'full_control', label: t('Full control') }]}
    onChange={onChange}/>;
}

/** The official Denied apps chips (`Xr`), for the allowed ones. */
export function ComputerUseAllowedApps({ apps, onRemove, busy }) {
  if (!apps?.length) {
    return <p className="text-footnote text-secondary">{t('None yet. DeepSeek asks before using an app.')}</p>;
  }
  return <div className="flex flex-wrap gap-1.5" data-computer-use-allowed="">
    {apps.map((app) => {
      const name = app.displayName || app.bundleId;
      return <div key={app.bundleId} className="bg-surface-0 border-border-300 flex items-center gap-1.5 rounded-md border px-2 py-1 text-sm" title={app.bundleId}>
        <span className="text-primary">{name}</span>
        <SourceSettingsButton variant="ghost" size="xxs" iconOnly icon="X" iconSize="auto-sm" flush="end" disabled={busy}
          aria-label={t('Remove {app} from allowed apps', { app: name })} onClick={() => onRemove(app.bundleId)}/>
      </div>;
    })}
  </div>;
}

/**
 * The group for source-settings.jsx `groups`: {tab, title, badge, description, rows}.
 * row(id, label, description, control) and the rest are source-settings.jsx's own helpers.
 */
export function computerUseSettingsGroup({ row, shownValue, config, save, grants, revoke, busy, preferredMode, onPreferredMode, teachStatus = null, agentDesktopStatus = null, onOpenPermission = null, permissions = null, installedApps = undefined, onOpenSystemSettings = null }) {
  const backend = computerUseBackendValue(shownValue('computerUseBackend', config.computerUseBackend));
  const enabled = shownValue('agentComputerUse', config.agentComputerUse) !== false;
  const denied = (shownValue('computerUseDeniedBundleIds', config.computerUseDeniedBundleIds) ?? []).filter((id) => typeof id === 'string');
  const saveDenied = (next) => save('computerUseDeniedBundleIds', next);
  const tcc = permissions ? computerUseTccState({ teachStatus, permissions }) : null;
  return {
    tab: 'general', title: 'Computer use', badge: t('Beta'),
    description: t('Not available in cloud sessions.'),
    rows: [
      row('agentComputerUse', t('Enable computer use'), t('Let DeepSeek use the apps you allow.'),
        <SettingSwitch label={t('Enable computer use')} checked={enabled} onChange={(value) => save('agentComputerUse', value)}/>),
      ...(enabled ? [
        row('computer-use-preferred-mode', t('Mode'),
          // One line for the chosen mode instead of the official sentence describing both.
          preferredMode === 'full_control' ? t('Takes over your screen, mouse and keyboard without asking.') : t('Works in the background; asks before taking over your screen.'),
          <ComputerUsePreferredMode mode={preferredMode} disabled={busy} onChange={onPreferredMode}/>),
        row('computerUseAutoUnhide', t('Unhide apps when Claude finishes'),
          t('Restores apps hidden during full control.'),
          <SettingSwitch label={t('Unhide apps when Claude finishes')} checked={shownValue('computerUseAutoUnhide', config.computerUseAutoUnhide) !== false}
            onChange={(value) => save('computerUseAutoUnhide', value)}/>),
        { ...row('computerUseBackend', t('Backend'), t('What sends the clicks and keystrokes.'),
          <SourceSelect label={t('Backend')} align="end" className="sselect-width-160" value={backend} disabled={busy}
            onChange={(value) => save('computerUseBackend', value)} items={COMPUTER_USE_BACKEND_ITEMS.map((item) => ({ ...item, label: t(item.label), ...(item.description ? { description: t(item.description) } : {}) }))}/>),
          ...(backend === 'agent-desktop' ? { below: <AgentDesktopStatus status={agentDesktopStatus} onOpenPermission={onOpenPermission}/> } : {}) },
        ...(installedApps !== undefined ? [{ ...row('computer-use-denied-apps', t('Denied apps'), t('Automatically reject requests for these apps.'),
          <ComputerUseDeniedAppsControl denied={denied} installed={installedApps} disabled={busy} onChange={saveDenied}/>),
          below: <ComputerUseDeniedApps denied={denied} installed={installedApps} disabled={busy} onChange={saveDenied}/> }] : []),
        { ...row('computer-use-allowed-apps', t('Allowed apps'), null, null),
          below: <ComputerUseAllowedApps apps={grants} busy={busy} onRemove={revoke}/> },
        row('computer-use-teach', t('Teach mode'), computerUseTeachDescription(teachStatus), null),
        ...(onOpenSystemSettings && computerUsePermissionRowsShown(tcc) ? [
          row('computer-use-accessibility', t('Accessibility'), '',
            <ComputerUsePermissionControl status={tcc.accessibility} onOpen={() => onOpenSystemSettings('accessibility')}/>),
          row('computer-use-screen-recording', t('Screen recording'), '',
            <ComputerUsePermissionControl status={tcc.screenRecording} onOpen={() => onOpenSystemSettings('screenRecording')}/>),
        ] : []),
      ] : []),
    ],
  };
}
