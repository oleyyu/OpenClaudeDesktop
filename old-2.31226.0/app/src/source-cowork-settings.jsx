// Settings › Cowork (Cowork port of the 0.3 page, ui-v3 src/source-cowork-settings.jsx). 0.3 renders the 3.6556.2
// c71860c77 De slice; 0.1 builds the page from its own settings kit (source-settings-kit.jsx SettingsGroup / settingRow,
// the rows the built-in pages use) and lists only what a local, account-free Cowork has here:
//   Scheduled tasks  Keep awake: the desktop preference keepAwakeEnabled (keep-awake-model.mjs), the same switch the
//                    Scheduled page's banner has.
//   Working folder   the folder new Cowork tasks start in (config.surfaceFolders.cowork; main "folder" { surface }).
//   Instructions     Cowork reads the app's global instructions (config.customInstructions.global, edited on
//                    Settings › Instructions, as 0.3's Global instructions section does): a link there.
//   Browser          Open links in built-in browser: the Preview pane's own preference (preview-links-model.mjs, the
//                    row Settings › Code › Browser has too).
// Not here (no local counterpart in 0.1): Cowork files location and its move, Trusted Cowork folders, Memory, Dispatch,
// trusted devices and the account's guest pass.
import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { SettingsGroup, settingRow } from './source-settings-kit.jsx';
import { SourceSwitch } from './source-switch.jsx';
import { SourceSettingsButton } from './source-settings-button.jsx';
import { keepAwakeStore } from './keep-awake-model.mjs';
import { previewLinksStore } from './preview-links-model.mjs';
import { normalizeInstructions } from '../electron/prefs/instructions.mjs';
import { t } from '../electron/i18n/index.mjs';

const homePath = value => String(value || '').replace(/^\/Users\/[^/]+(?=\/|$)/, '~');
/** The Instructions row's description: whether the global instructions are set, with their first line. */
export function coworkInstructionsSummary(config) {
  const text = normalizeInstructions(config?.customInstructions).global.trim();
  if (!text) return t('No global instructions yet. Cowork tasks use the built-in prompt.');
  const line = text.split('\n', 1)[0];
  return t('Cowork tasks follow your global instructions: “{text}”', { text: line.length > 80 ? `${line.slice(0, 80)}…` : line });
}

/** The trusted folder list of a `cowork-folders` reply (folder-policy.mjs run: `{ folders }`), else null. */
export const trustedFoldersOf = result => Array.isArray(result?.folders) ? result.folders
  : Array.isArray(result?.trustedFolders) ? result.trustedFolders : null;

export function SourceCoworkSettings({ config = {}, desktopCall, onOpenSetting, store = keepAwakeStore }) {
  const { enabled: keepAwake } = useSyncExternalStore(store.subscribe, store.getState, store.getState);
  const links = useSyncExternalStore(previewLinksStore.subscribe, previewLinksStore.getSnapshot, previewLinksStore.getSnapshot);
  const [folder, setFolder] = useState(() => config.surfaceFolders?.cowork ?? null);
  const [trusted, setTrusted] = useState(null);
  const [errors, setErrors] = useState({});
  useEffect(() => {
    if (typeof desktopCall !== 'function') return undefined;
    let live = true;
    Promise.resolve(desktopCall('cowork-folders', { op: 'trusted-list' }))
      .then(result => { const folders = trustedFoldersOf(result); if (live && folders) setTrusted(folders); })
      .catch(() => {});
    return () => { live = false; };
  }, [desktopCall]);
  const addTrusted = async () => {
    setErrors(value => ({ ...value, trusted: null }));
    try { const res = await desktopCall?.('cowork-folders', { op: 'trusted-add' }); const folders = trustedFoldersOf(res); if (folders) setTrusted(folders); }
    catch (error) { setErrors(value => ({ ...value, trusted: error?.message || String(error) })); }
  };
  const removeTrusted = async (path) => {
    setErrors(value => ({ ...value, trusted: null }));
    try { const res = await desktopCall?.('cowork-folders', { op: 'trusted-remove', path }); const folders = trustedFoldersOf(res); if (folders) setTrusted(folders); }
    catch (error) { setErrors(value => ({ ...value, trusted: error?.message || String(error) })); }
  };
  const chooseFolder = async () => {
    setErrors(value => ({ ...value, folder: null }));
    try { const dir = await desktopCall?.('folder', { surface: 'cowork' }); if (typeof dir === 'string') setFolder(dir); }
    catch (error) { setErrors(value => ({ ...value, folder: error?.message || String(error) })); }
  };
  return <div className="ss-cowork-settings" data-cowork-settings="">
    <SettingsGroup title={t('Scheduled tasks')} rows={[
      settingRow('keepAwakeEnabled', t('Keep awake'),
        t('Keep this computer from going to sleep, so scheduled tasks start on time. Your display can still turn off. Closing the laptop lid will still put it to sleep.'),
        <SourceSwitch label={t('Keep awake')} checked={keepAwake} onChange={value => store.set(value)} />),
    ]} />
    <SettingsGroup title={t('Working folder')} rowErrors={errors} rows={[
      settingRow('folder', t('Default folder'), folder ? <span title={folder}>{homePath(folder)}</span> : t('New tasks ask for a folder.'),
        <SourceSettingsButton onClick={chooseFolder}>{t('Change…')}</SourceSettingsButton>),
      ...(Array.isArray(trusted) ? [
        settingRow('trusted', t('Trusted folders'), t('Folders Cowork tasks can access without asking each time.'),
          <SourceSettingsButton size="sm" onClick={addTrusted}>{t('Add folder…')}</SourceSettingsButton>),
        ...trusted.map(path => settingRow(`trusted:${path}`, <span title={path}>{homePath(path)}</span>, null,
          <SourceSettingsButton size="sm" variant="ghost" onClick={() => void removeTrusted(path)}>{t('Remove')}</SourceSettingsButton>)),
      ] : []),
    ]} />
    <SettingsGroup title={t('Instructions')} rows={[
      settingRow('instructions', t('Global instructions'), coworkInstructionsSummary(config),
        <SourceSettingsButton onClick={() => onOpenSetting?.('instructions')}>{t('Edit')}</SourceSettingsButton>),
    ]} />
    <SettingsGroup title={t('Browser')} rows={[
      settingRow('previewLinks', t('Open links in built-in browser'), t('Links in Cowork tasks open in the Preview pane instead of your default browser.'),
        <SourceSwitch label={t('Open links in built-in browser')} checked={links} onChange={value => previewLinksStore.set(value)} />),
    ]} />
  </div>;
}
