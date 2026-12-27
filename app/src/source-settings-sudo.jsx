import React, { useEffect, useState } from 'react';
import { t } from '../electron/i18n/index.mjs';
import { SourceSettingsButton } from './source-settings-button.jsx';

export function SudoPasswordControl({ desktopCall }) {
  const [status, setStatus] = useState({ loaded: false, hasPassword: false, storageAvailable: true, platform: '' });
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let active = true;
    if (typeof desktopCall !== 'function') return undefined;
    Promise.resolve(desktopCall('sudo-status')).then((next) => {
      if (!active || !next || typeof next !== 'object') return;
      setStatus({
        loaded: true,
        hasPassword: next.hasPassword === true,
        storageAvailable: next.storageAvailable !== false,
        platform: typeof next.platform === 'string' ? next.platform : '',
      });
    }).catch((err) => {
      if (!active) return;
      setStatus((prev) => ({ ...prev, loaded: true }));
      setError(err?.message || t('Couldn’t read sudo password status.'));
    });
    return () => { active = false; };
  }, [desktopCall]);

  const submit = async () => {
    if (busy || !password) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const result = await desktopCall('sudo-password-save', { password });
      setPassword('');
      setStatus((prev) => ({
        ...prev,
        loaded: true,
        hasPassword: result?.hasPassword === true,
        storageAvailable: result?.storageAvailable !== false,
      }));
      setNotice(t('Password verified and saved securely.'));
    } catch (err) {
      setError(err?.message || t('Couldn’t save the sudo password.'));
    } finally {
      setBusy(false);
    }
  };

  const clear = async () => {
    if (busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const result = await desktopCall('sudo-password-clear');
      setPassword('');
      setStatus((prev) => ({
        ...prev,
        loaded: true,
        hasPassword: result?.hasPassword === true,
        storageAvailable: result?.storageAvailable !== false,
      }));
      setNotice(t('Saved password cleared.'));
    } catch (err) {
      setError(err?.message || t('Couldn’t clear the saved sudo password.'));
    } finally {
      setBusy(false);
    }
  };

  const unavailable = status.loaded && status.storageAvailable === false;
  return (
    <div className="ss-sudo-control">
      <div className="ss-sudo-row">
        <input
          data-cds="TextInput"
          className="cds-input cds-reset ss-sudo-input"
          type="password"
          aria-label={t('Sudo password')}
          placeholder={status.hasPassword ? t('Replace password') : t('Enter password')}
          value={password}
          disabled={busy || unavailable}
          autoComplete="new-password"
          spellCheck={false}
          maxLength={1024}
          onChange={(event) => {
            setPassword(event.target.value);
            if (error) setError('');
            if (notice) setNotice('');
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              void submit();
            }
          }}
        />
        <SourceSettingsButton variant="primary" size="sm" disabled={busy || unavailable || !password} onClick={() => void submit()}>
          {busy ? t('Checking…') : t('Save')}
        </SourceSettingsButton>
        {status.hasPassword && (
          <SourceSettingsButton variant="secondary" size="sm" disabled={busy} onClick={() => void clear()}>
            {t('Clear')}
          </SourceSettingsButton>
        )}
      </div>
      {unavailable ? (
        <div className="ss-sudo-hint" role="alert">{t('Keychain encryption unavailable.')}</div>
      ) : error ? (
        <div className="ss-sudo-hint ss-sudo-error" role="alert">{error}</div>
      ) : notice ? (
        <div className="ss-sudo-hint" role="status">{notice}</div>
      ) : status.loaded ? (
        <div className="ss-sudo-hint">{status.hasPassword ? t('Saved in keychain.') : t('No password saved yet.')}</div>
      ) : null}
    </div>
  );
}

export function sudoSettingsRows({ config, shownValue, booleanRow, row, desktopCall }) {
  const enabled = shownValue('allowModelSudo', config?.allowModelSudo) === true;
  const rows = [
    booleanRow(
      'allowModelSudo',
      t('Allow models to run sudo commands'),
      t('Uses a saved keychain password. Always asks outside Bypass; runs an automated security review in Bypass.'),
      { checked: enabled },
    ),
  ];
  if (enabled) {
    rows.push({
      ...row(
        'sudoPassword',
        t('Sudo password'),
        t('Encrypted in your keychain. Never shared.'),
        <SudoPasswordControl desktopCall={desktopCall} />,
        'sudo password keychain administrator',
      ),
      indent: true,
    });
  }
  return rows;
}
