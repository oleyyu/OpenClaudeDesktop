// Settings › Desktop (4.16336.0 + 19.39161.1 voice/dictation/hold-to-talk parity):
// Renders the official generated DesktopSettingsPage (Quick access shortcut, Quick Entry dictation shortcut,
// Run on startup, Menu bar, Keep computer awake, Storage, Allowed sites) plus the 19.39161.1 Voice & Hold-to-Talk
// settings group (in-app dictation shortcut, global hold-to-dictate at cursor, hold-to-talk to OpenClaude,
// live words pill, automatic dictation cleanup, and custom vocabulary terms).
import React, { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { DesktopSettingsPage } from './generated/settings-desktop-v4/desktop-page.mjs';
import { SettingsDesktopHostProvider, desktopPageAccount } from './settings-desktop-adapter.mjs';
import { QueryClient, QueryClientProvider } from './generated/files-changes-v4/file-browser-query.mjs';
import { useErrors as useHostErrors } from './source-routines-shared-adapters.jsx';
import { LOCAL_PROFILE_ACCOUNT } from './settings-shell-model.mjs';
import { StorageUsageDialog as StorageDialog } from './source-storage-dialog.jsx';
import { SourcePreviewAllowedSites } from './source-preview-allowed-sites.jsx';
import { CdsButton, CdsSwitch } from './cds-core.mjs';
import { desktopVoicePrefsStore } from './desktop-voice-prefs-model.mjs';
import { appUpdateStore } from './app-update-store.mjs';
import { t } from '../electron/i18n/index.mjs';

const DESKTOP_PAGE_ACCOUNT = desktopPageAccount(LOCAL_PROFILE_ACCOUNT);
const desktopQueryClient = new QueryClient({ defaultOptions: { queries: { staleTime: 3e5, refetchOnWindowFocus: false, retry: false } } });

const HOLD_KEY_OPTIONS = [
  { value: 'right-command', label: () => t('Right Command (⌘)') },
  { value: 'right-option', label: () => t('Right Option (⌥)') },
  { value: 'right-command+right-option', label: () => t('Right Command + Right Option (⌘⌥)') },
  { value: 'fn', label: () => t('Fn / Globe') },
  { value: 'capslock', label: () => t('Caps Lock') },
  { value: 'off', label: () => t('No shortcut') },
];

const IN_APP_SHORTCUT_OPTIONS = [
  { value: 'default', label: () => t('Command+D') },
  { value: 'Cmd+Shift+D', label: () => 'Command+Shift+D' },
  { value: 'Alt+D', label: () => 'Option+D' },
  { value: 'off', label: () => t('No shortcut') },
];

function SettingRow({ label, description, control, below }) {
  return (
    <div data-settings-row="" className="flex flex-col gap-2 py-3 border-b border-border-300/60 last:border-b-0">
      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0 flex-1">
          <div className="text-body font-medium text-text-100">{label}</div>
          {description && <div className="text-caption text-text-400 mt-0.5">{description}</div>}
        </div>
        <div data-settings-control="" className="shrink-0">{control}</div>
      </div>
      {below}
    </div>
  );
}

function VoiceAndHoldToTalkSettings({ desktopCall }) {
  const prefs = useSyncExternalStore(desktopVoicePrefsStore.subscribe, desktopVoicePrefsStore.getState, desktopVoicePrefsStore.getState);
  const [termDraft, setTermDraft] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => { void desktopVoicePrefsStore.refresh(); }, []);

  const setPref = async (patch) => {
    setSaving(true);
    try { await desktopVoicePrefsStore.update(patch); }
    catch (err) { console.warn('voice settings update failed', err); }
    finally { setSaving(false); }
  };

  const inAppShortcutValue = prefs.dictationShortcut === 'default' || prefs.dictationShortcut === 'off'
    ? prefs.dictationShortcut
    : (prefs.dictationShortcut?.accelerator || 'default');

  const onInAppShortcutChange = (val) => {
    if (val === 'default' || val === 'off') void setPref({ dictationShortcut: val });
    else void setPref({ dictationShortcut: { accelerator: val } });
  };

  const addTerm = (event) => {
    event.preventDefault();
    const cleaned = termDraft.trim().slice(0, 60);
    if (!cleaned || prefs.sableOtterTerms.length >= 200) return;
    if (!prefs.sableOtterTerms.includes(cleaned)) {
      void setPref({ sableOtterTerms: [...prefs.sableOtterTerms, cleaned] });
    }
    setTermDraft('');
  };

  const removeTerm = (term) => {
    void setPref({ sableOtterTerms: prefs.sableOtterTerms.filter((item) => item !== term) });
  };

  const cleanUpChecked = prefs.sableOtterCleanUpDictation !== 'off';
  const selectClass = 'h-8 w-[240px] rounded-md border border-border-200 bg-bg-100 px-2.5 text-caption text-text-100 focus:outline-none focus:ring-2 focus:ring-accent-brand/40';

  return (
    <section className="mt-6 pt-5 border-t border-border-300" aria-label={t('Voice & Dictation')}>
      <h3 className="text-base font-semibold text-text-100 mb-1">{t('Voice & Dictation')}</h3>
      <p className="text-caption text-text-400 mb-3">
        {t('Hold a shortcut key anywhere on macOS to speak directly or dictate at your text cursor.')}
      </p>

      <SettingRow
        label={t('Dictation shortcut')}
        description={t('Start or stop dictation in the chat you’re typing in. Tap to toggle, or hold to talk.')}
        control={
          <select className={selectClass} value={inAppShortcutValue} disabled={saving}
            onChange={(e) => onInAppShortcutChange(e.target.value)}>
            {IN_APP_SHORTCUT_OPTIONS.map((opt) => <option key={opt.value} value={opt.value}>{opt.label()}</option>)}
          </select>
        }
      />

      <SettingRow
        label={t('Global hold-to-talk & dictation')}
        description={t('Enable system-wide modifier hold keys to speak to OpenClaude or dictate into any app.')}
        control={
          <CdsSwitch checked={prefs.sableOtterEnabled} disabled={saving}
            onCheckedChange={(checked) => void setPref({ sableOtterEnabled: checked })} />
        }
      />

      {prefs.sableOtterEnabled && (
        <>
          <SettingRow
            label={t('Hold to speak to OpenClaude')}
            description={t('Hold this key anywhere to speak directly into Quick Entry; release to finish and send.')}
            control={
              <select className={selectClass} value={prefs.sableOtterTalkHold} disabled={saving}
                onChange={(e) => void setPref({ sableOtterTalkHold: e.target.value })}>
                {HOLD_KEY_OPTIONS.filter((opt) => opt.value === 'off' || opt.value !== prefs.sableOtterDictateHold)
                  .map((opt) => <option key={opt.value} value={opt.value}>{opt.label()}</option>)}
              </select>
            }
          />

          <SettingRow
            label={t('Hold to dictate at cursor')}
            description={t('Hold this key in any app to dictate text directly at your active text cursor.')}
            control={
              <select className={selectClass} value={prefs.sableOtterDictateHold} disabled={saving}
                onChange={(e) => void setPref({ sableOtterDictateHold: e.target.value })}>
                {HOLD_KEY_OPTIONS.filter((opt) => opt.value === 'off' || opt.value !== prefs.sableOtterTalkHold)
                  .map((opt) => <option key={opt.value} value={opt.value}>{opt.label()}</option>)}
              </select>
            }
          />

          <SettingRow
            label={t('Show live words')}
            description={t('Display live transcription in the floating dictation pill while speaking.')}
            control={
              <CdsSwitch checked={prefs.sableOtterShowLiveWords} disabled={saving}
                onCheckedChange={(checked) => void setPref({ sableOtterShowLiveWords: checked })} />
            }
          />

          <SettingRow
            label={t('Clean up dictation')}
            description={t('Remove filler words and keep only self-corrections automatically when dictation finishes.')}
            control={
              <CdsSwitch checked={cleanUpChecked} disabled={saving}
                onCheckedChange={(checked) => void setPref({ sableOtterCleanUpDictation: checked ? 'on' : 'off' })} />
            }
          />

          <SettingRow
            label={t('Custom vocabulary')}
            description={t('Names, acronyms, and terms to preserve with your exact spelling during dictation.')}
            control={
              <form className="flex items-center gap-1.5" onSubmit={addTerm}>
                <input
                  type="text"
                  value={termDraft}
                  onChange={(e) => setTermDraft(e.target.value)}
                  placeholder={t('Add term…')}
                  maxLength={60}
                  className="h-8 w-[170px] rounded-md border border-border-200 bg-bg-100 px-2.5 text-caption text-text-100 focus:outline-none focus:ring-2 focus:ring-accent-brand/40"
                />
                <CdsButton type="submit" size="sm" variant="secondary" disabled={!termDraft.trim() || saving}>{t('Add')}</CdsButton>
              </form>
            }
            below={prefs.sableOtterTerms.length > 0 ? (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {prefs.sableOtterTerms.map((term) => (
                  <span key={term} className="inline-flex items-center gap-1 rounded-full bg-bg-200 px-2.5 py-0.5 text-caption text-text-200">
                    {term}
                    <button type="button" className="text-text-400 hover:text-text-100 leading-none" aria-label={t('Remove')} onClick={() => removeTerm(term)}>×</button>
                  </span>
                ))}
              </div>
            ) : null}
          />

          {typeof desktopCall === 'function' && (
            <SettingRow
              label={t('Accessibility & Microphone')}
              description={t('System-wide hold-to-talk keys need Accessibility (or Input Monitoring) and Microphone access in macOS System Settings.')}
              control={
                <div className="flex items-center gap-2">
                  <CdsButton size="sm" variant="secondary" onClick={() => void desktopCall('dictation', { op: 'open-settings', pane: 'microphone' })}>{t('Microphone')}</CdsButton>
                  <CdsButton size="sm" variant="secondary" onClick={() => void desktopCall('dictation', { op: 'open-settings', pane: 'dictation' })}>{t('System Dictation')}</CdsButton>
                </div>
              }
            />
          )}
        </>
      )}
    </section>
  );
}

function AppUpdateSettings({ version }) {
  const updateState = useSyncExternalStore(appUpdateStore.subscribe, appUpdateStore.getState, appUpdateStore.getState);
  const [saving, setSaving] = useState(false);

  useEffect(() => { void appUpdateStore.refresh(); }, []);

  const currentVersion = updateState.currentVersion || (typeof version === 'string' && version) || '';
  const shownCurrent = currentVersion ? `v${currentVersion}` : 'v0.3';
  const nextVersion = updateState.available?.version ? `v${updateState.available.version}` : '';

  const statusDescription = (() => {
    if (updateState.status === 'checking') return t('Checking for updates…');
    if (updateState.status === 'up-to-date') return t('Current version: {version} · Up to date', { version: shownCurrent });
    if (updateState.status === 'available' && nextVersion) return t('Current version: {version} · Update {next} available', { version: shownCurrent, next: nextVersion });
    if (updateState.status === 'downloading' && nextVersion) {
      return Number.isFinite(updateState.progress?.percent)
        ? t('Current version: {version} · Downloading {next} ({percent}%)', { version: shownCurrent, next: nextVersion, percent: String(updateState.progress.percent) })
        : t('Current version: {version} · Downloading {next}', { version: shownCurrent, next: nextVersion });
    }
    if (updateState.status === 'verifying' && nextVersion) return t('Current version: {version} · Preparing {next}…', { version: shownCurrent, next: nextVersion });
    if (updateState.status === 'ready' && nextVersion) return t('Current version: {version} · {next} ready to install', { version: shownCurrent, next: nextVersion });
    if (updateState.status === 'error' && updateState.error) return updateState.error;
    return t('Current version: {version}', { version: shownCurrent });
  })();

  const toggleNotifications = async (checked) => {
    setSaving(true);
    try { await appUpdateStore.setNotifications(checked); }
    catch (err) { console.warn('auto-update setting failed', err); }
    finally { setSaving(false); }
  };

  const isChecking = updateState.status === 'checking';
  const isDownloading = updateState.status === 'downloading' || updateState.status === 'verifying';
  const isReady = updateState.status === 'ready';
  const hasAvailable = updateState.status === 'available' && !!updateState.available;

  return (
    <section className="mt-6 pt-5 border-t border-border-300" aria-label={t('Updates')} data-settings-updates="">
      <h3 className="text-base font-semibold text-text-100 mb-1">{t('Updates')}</h3>
      <p className="text-caption text-text-400 mb-3">
        {t('Receive notifications when a new OpenClaude Desktop release is published on GitHub, and update automatically.')}
      </p>

      <SettingRow
        label={t('Update notifications')}
        description={t('Automatically check for updates and show notifications when a new version is available. Turn off to hide all update prompts.')}
        control={
          <CdsSwitch
            checked={updateState.notificationsEnabled !== false}
            disabled={saving}
            onCheckedChange={(checked) => void toggleNotifications(checked)}
          />
        }
      />

      <SettingRow
        label={t('Software version')}
        description={statusDescription}
        control={
          <div className="flex items-center gap-2">
            {isReady ? (
              <CdsButton size="sm" variant="primary" onClick={() => void appUpdateStore.install()}>
                {updateState.canAutoReplace ? t('Restart to update') : t('Reveal app')}
              </CdsButton>
            ) : isDownloading ? (
              <CdsButton size="sm" variant="secondary" onClick={() => void appUpdateStore.openDialog()}>
                {t('View progress')}
              </CdsButton>
            ) : hasAvailable ? (
              <>
                <CdsButton size="sm" variant="primary" onClick={() => void appUpdateStore.openDialog()}>
                  {t('View update')}
                </CdsButton>
                <CdsButton size="sm" variant="secondary" disabled={isChecking} onClick={() => void appUpdateStore.check({ manual: true, openDialog: false })}>
                  {t('Check again')}
                </CdsButton>
              </>
            ) : (
              <CdsButton size="sm" variant="secondary" disabled={isChecking} onClick={() => void appUpdateStore.check({ manual: true, openDialog: true })}>
                {isChecking ? t('Checking for updates…') : t('Check for updates')}
              </CdsButton>
            )}
          </div>
        }
      />
    </section>
  );
}

export function SettingsDesktopPage({ version, runOnStartup, setRunOnStartup, menuBarEnabled, setMenuBarEnabled, desktopCall, settingsRoot }) {
  const errors = useHostErrors();
  const storage = useMemo(() => (typeof desktopCall === 'function' ? { call: desktopCall, settingsRoot, Dialog: StorageDialog } : null), [desktopCall, settingsRoot]);
  const allowedSites = useMemo(() => (typeof desktopCall === 'function' ? { call: desktopCall, Dialog: SourcePreviewAllowedSites } : null), [desktopCall]);
  const value = useMemo(() => ({
    account: DESKTOP_PAGE_ACCOUNT, version: typeof version === 'string' && version ? version : null,
    runOnStartup: typeof runOnStartup === 'boolean' ? runOnStartup : null, setRunOnStartup,
    menuBarEnabled: menuBarEnabled !== false, setMenuBarEnabled, storage, errors, allowedSites,
  }), [version, runOnStartup, setRunOnStartup, menuBarEnabled, setMenuBarEnabled, storage, errors, allowedSites]);
  return <QueryClientProvider client={desktopQueryClient}><SettingsDesktopHostProvider value={value}><DesktopSettingsPage/><AppUpdateSettings version={version}/><VoiceAndHoldToTalkSettings desktopCall={desktopCall}/></SettingsDesktopHostProvider></QueryClientProvider>;
}
