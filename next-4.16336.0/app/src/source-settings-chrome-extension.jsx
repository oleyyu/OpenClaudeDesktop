// Settings › System › Claude in Chrome: status, native messaging host install/uninstall, and extension folder access
// for the OpenClaude in Chrome bridge (claude-ext/ + electron/browser/).
import React, { useCallback, useEffect, useState } from 'react';
import { t } from '../electron/i18n/index.mjs';
import { SourceSwitch as SettingSwitch } from './source-switch.jsx';
import { CdsBadge, CdsButton } from './cds-core.mjs';

export function useChromeBridgeStatus(desktopCall, active) {
  const [status, setStatus] = useState(null);
  const [working, setWorking] = useState(null);

  const load = useCallback(async () => {
    try {
      const result = await desktopCall('chrome-bridge:status', {});
      setStatus(result && typeof result === 'object' ? result : { connected: false, nativeHostInstalled: false });
    } catch {
      setStatus({ connected: false, nativeHostInstalled: false });
    }
  }, [desktopCall]);

  useEffect(() => {
    if (active) void load();
  }, [active, load]);

  const install = useCallback(async () => {
    setWorking('install');
    try {
      const next = await desktopCall('chrome-bridge:install', {});
      if (next && typeof next === 'object') setStatus(next);
      else await load();
    } finally {
      setWorking(null);
    }
  }, [desktopCall, load]);

  const uninstall = useCallback(async () => {
    setWorking('uninstall');
    try {
      const next = await desktopCall('chrome-bridge:uninstall', {});
      if (next && typeof next === 'object') setStatus(next);
      else await load();
    } finally {
      setWorking(null);
    }
  }, [desktopCall, load]);

  const openFolder = useCallback(async () => {
    setWorking('folder');
    try {
      await desktopCall('chrome-bridge:open-extension-folder', {});
    } finally {
      setWorking(null);
    }
  }, [desktopCall]);

  const refresh = useCallback(async () => {
    setWorking('refresh');
    try {
      await load();
    } finally {
      setWorking(null);
    }
  }, [load]);

  return { status, working, refresh, install, uninstall, openFolder };
}

export function chromeExtensionSettingsGroup({ row, shownValue, config, save, bridge, busy }) {
  const enabled = shownValue('agentBrowser', config?.agentBrowser) !== false;
  const info = bridge?.status ?? null;
  const connected = info?.connected === true;
  const hostInstalled = info?.nativeHostInstalled === true;
  const extVersion = info?.extension?.version ? `v${info.extension.version}` : '';
  const actionBusy = !!busy || !!bridge?.working;

  return {
    tab: 'general',
    title: 'Claude in Chrome',
    rows: [
      row(
        'agentBrowser',
        t('Enable Chrome browser tools'),
        t('Let AI agents load the browser tool group and read, debug, screenshot, and operate tabs in your Google Chrome via the OpenClaude in Chrome extension.'),
        <SettingSwitch
          label={t('Enable Chrome browser tools')}
          checked={enabled}
          disabled={!!busy}
          onChange={(value) => save('agentBrowser', value)}
        />,
      ),
      row(
        'chrome-bridge-status',
        t('Extension connection'),
        connected
          ? t('Connected to OpenClaude in Chrome {version}. AI agents can reach your Chrome tabs via load_tools.', { version: extVersion }).trim()
          : t('Not connected. Open Google Chrome with the OpenClaude in Chrome extension loaded and the native host installed.'),
        <span className="flex items-center gap-2">
          <CdsBadge variant={connected ? 'success' : 'neutral'} size="lg">
            {info === null ? t('Checking…') : connected ? t('Connected') : t('Not connected')}
          </CdsBadge>
          <CdsButton variant="secondary" size="sm" disabled={actionBusy} onClick={() => void bridge?.refresh?.()}>
            {t('Refresh')}
          </CdsButton>
        </span>,
      ),
      row(
        'chrome-bridge-native-host',
        t('Native messaging host'),
        hostInstalled
          ? t('Registered with Google Chrome (com.openclaude.chrome_bridge).')
          : t('Register the local bridge host so Chrome can connect to OpenClaude Desktop.'),
        <span className="flex items-center gap-2">
          <CdsBadge variant={hostInstalled ? 'success' : 'neutral'} size="lg">
            {info === null ? t('Checking…') : hostInstalled ? t('Installed') : t('Not installed')}
          </CdsBadge>
          <CdsButton variant="secondary" size="sm" disabled={actionBusy} onClick={() => void bridge?.install?.()}>
            {hostInstalled ? t('Reinstall') : t('Install')}
          </CdsButton>
          {hostInstalled && (
            <CdsButton variant="ghost" size="sm" disabled={actionBusy} onClick={() => void bridge?.uninstall?.()}>
              {t('Remove')}
            </CdsButton>
          )}
        </span>,
      ),
      row(
        'chrome-bridge-extension',
        t('Chrome extension'),
        t('Open chrome://extensions, enable Developer mode, click Load unpacked, and select the claude-ext folder (ID: {id}).', { id: info?.extensionId || 'gackkfbnmmbigiaafjakioegnbjakdef' }),
        <CdsButton variant="secondary" size="sm" disabled={actionBusy} onClick={() => void bridge?.openFolder?.()}>
          {t('Show in Finder')}
        </CdsButton>,
      ),
    ],
  };
}
