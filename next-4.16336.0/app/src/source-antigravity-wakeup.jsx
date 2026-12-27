import React, { useCallback, useEffect, useState } from 'react';
import { SourceSettingsButton } from './source-settings-button.jsx';
import { t, getLocale } from '../electron/i18n/index.mjs';
import { coreForEngine } from '../electron/core-registry.mjs';

const isMacClient = () => {
  const plat = globalThis.navigator?.platform || globalThis.navigator?.userAgent || '';
  return /mac/i.test(plat);
};

function formatClock(ms) {
  if (!Number.isFinite(ms)) return null;
  const date = new Date(ms);
  if (!Number.isFinite(date.getTime())) return null;
  const now = new Date();
  const sameDay = date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth() && date.getDate() === now.getDate();
  try {
    return new Intl.DateTimeFormat(getLocale(), sameDay
      ? { hour: 'numeric', minute: '2-digit' }
      : { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(date);
  } catch {
    return date.toLocaleTimeString();
  }
}

export function useAntigravityWakeUpStatus(desktopCall, active) {
  const [status, setStatus] = useState(null);
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    if (!active || typeof desktopCall !== 'function') return undefined;
    let alive = true;
    void Promise.resolve(desktopCall('antigravity-wakeup-read')).then(
      (value) => { if (alive && value && typeof value === 'object') setStatus(value); },
      () => {},
    );
    const unsub = globalThis.desktop?.onEvent?.((event) => {
      if (alive && event?.kind === 'antigravity-wakeup-status' && event.status) {
        setStatus(event.status);
      }
    });
    return () => {
      alive = false;
      if (typeof unsub === 'function') unsub();
    };
  }, [active, desktopCall]);

  const checkNow = useCallback(async () => {
    if (checking || typeof desktopCall !== 'function') return;
    setChecking(true);
    try {
      const next = await desktopCall('antigravity-wakeup-check');
      if (next && typeof next === 'object') setStatus(next);
    } finally {
      setChecking(false);
    }
  }, [checking, desktopCall]);

  return { status, checking, checkNow };
}

export function AntigravityWakeUpStatus({ status, enabled, checking, onCheckNow }) {
  if (status?.supported === false) {
    return <span className="su-wakeup-meta">{t('Install Antigravity CLI (agy) and sign in with Google to use automatic wake-up.')}</span>;
  }
  if (!enabled) return null;

  const parts = [];
  const busy = checking || status?.state === 'checking' || status?.state === 'waking';
  if (status?.state === 'waking') parts.push(t('Sending wake-up message…'));
  else if (busy) parts.push(t('Checking quota…'));
  else {
    const nextCheck = formatClock(status?.nextCheckAt);
    const wakeAt = formatClock(status?.scheduledWakeAt);
    const lastWake = formatClock(status?.lastWakeUpAt);
    if (nextCheck) parts.push(t('Next check: {time}', { time: nextCheck }));
    if (wakeAt && status?.systemSleep) parts.push(t('System wake: {time}', { time: wakeAt }));
    if (lastWake) parts.push(t('Last wake-up: {time}', { time: lastWake }));
    if (!parts.length) parts.push(t('Waiting for quota refresh'));
  }

  const sleepNeedsAuth = status?.platform === 'darwin' && status?.systemSleep && status?.systemSleepAuthorized === false;

  return (
    <div className="su-wakeup-status">
      <div className="su-wakeup-copy">
        <span className="su-wakeup-meta">{parts.join(' · ')}</span>
        {sleepNeedsAuth && !status?.lastError && (
          <span className="su-wakeup-error" role="status">
            {t('System sleep wake permission is not granted yet. Toggle “Wake Mac from system sleep” off and on to authorize.')}
          </span>
        )}
        {status?.lastError && <span className="su-wakeup-error" role="status">{t(status.lastError)}</span>}
      </div>
      <SourceSettingsButton size="sm" variant="secondary" busy={busy} disabled={busy} onClick={() => void onCheckNow()}>
        {t('Check now')}
      </SourceSettingsButton>
    </div>
  );
}

// D-09: the wake-up service runs whichever core is running (main.cjs starts it at launch and it drives the agy CLI on
// its own), but it only ever touches the Antigravity quota. The Antigravity core's Usage page carries it next to that
// quota; any other core's Usage page is about that core, so there it lives on Desktop app › System ('general'), still
// reachable to turn it off, with a note that it doesn't depend on the running core.
export function antigravityWakeUpTab(engine) {
  const id = typeof engine === 'string' ? engine : engine?.engine;
  return coreForEngine(id).id === 'antigravity' ? 'usage' : 'general';
}

export function antigravityWakeUpGroup({ config, shownValue, save, status, checking, onCheckNow, SettingSwitch, engine }) {
  const tab = antigravityWakeUpTab(engine);
  const enabled = shownValue('antigravityWakeUp', config?.antigravityWakeUp) === true;
  const systemSleep = shownValue('antigravityWakeUpSystemSleep', config?.antigravityWakeUpSystemSleep) !== false;
  const isMac = status?.platform ? status.platform === 'darwin' : isMacClient();
  const unsupported = status?.supported === false;

  const rows = [
    {
      id: 'antigravityWakeUp',
      label: t('Antigravity Gemini 5-hour token wake-up'),
      description: t('Automatically send a minimal Gemini message right after your Antigravity 5-hour quota resets to start the next 5-hour countdown.'),
      control: (
        <SettingSwitch
          label={t('Antigravity Gemini 5-hour token wake-up')}
          checked={enabled}
          disabled={unsupported}
          onChange={(value) => save('antigravityWakeUp', value)}
        />
      ),
      below: <AntigravityWakeUpStatus status={status} enabled={enabled} checking={checking} onCheckNow={onCheckNow} />,
      searchText: 'Antigravity Gemini 5-hour 5h token wake up wakeup auto reset countdown 5小时 自动唤醒 限额 刷新 熄屏',
    },
  ];

  // D-08: the child only applies while the wake-up is on (antigravity-wakeup.cjs reads it only then), so it is disabled
  // while the parent is off, as the official Computer use child (Unhide apps: `disabled: !v`), keeping its own value.
  if (isMac) {
    rows.push({
      id: 'antigravityWakeUpSystemSleep',
      indent: true,
      label: t('Wake Mac from system sleep'),
      description: t('Schedule a low-power macOS wake event right before each 5-hour reset so it fires even when the screen is off or asleep, then lets your Mac sleep again.'),
      control: (
        <SettingSwitch
          label={t('Wake Mac from system sleep')}
          checked={systemSleep}
          disabled={unsupported || !enabled}
          onChange={(value) => save('antigravityWakeUpSystemSleep', value)}
        />
      ),
      searchText: 'pmset system sleep wake screen off 熄屏 休眠 定时唤醒',
    });
  }

  return {
    tab,
    title: 'Antigravity 5-hour wake-up',
    ...(tab === 'usage' ? {} : { description: t('Keeps your Antigravity quota on its 5-hour schedule whichever core is running.') }),
    showErrorReason: true,
    rows,
  };
}
