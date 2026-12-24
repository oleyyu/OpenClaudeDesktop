// Settings › Connection: where Claude Desktop sends inference requests (the gateway provider) with
// custom provider gateway profiles that can be switched, duplicated, renamed, exported and imported.
// Backend: electron/gateway-profiles.cjs over desktop:call "gateway-profiles".
import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Icon } from './icons';
import { SourceSelect } from './source-select.jsx';
import { SourceSwitch } from './source-switch.jsx';
import { SourceDisclosure } from './source-disclosure.jsx';
import { SourceConfirmationDialog, SourceDialog, SourceDialogFooter } from './source-dialog.jsx';
import { SourceSettingsButton } from './source-settings-button.jsx';
import { SettingsGroup, settingRow } from './source-settings-kit.jsx';
import { t } from '../electron/i18n/index.mjs';
import {
  AUTH_SCHEMES, CREDENTIAL_KINDS, EFFORT_ITEMS, PROVIDER_ITEMS,
  activeProfile, artifactOriginProblem, baseUrlProblem, cleanHeaders, headerProblem,
  nextModels, normalizeGatewayState, profileById, profileSubline, testResultLabel, uniqueConfigName,
} from './gateway-settings-model.mjs';
import './source-settings-gateway.css';

const SETTINGS_LAYER = Object.freeze({ base: 520, z: 520 });
const LEARN_MORE_URL = 'https://docs.anthropic.com/';

// A small text prompt over Settings (rename, duplicate, new configuration).
function GatewayPromptDialog({ title, description, label, initialValue = '', placeholder = '', confirmLabel, busy = false, onCancel, onConfirm }) {
  const [value, setValue] = useState(initialValue);
  const input = useRef(null);
  const submit = event => {
    event.preventDefault(); event.stopPropagation();
    if (busy) return;
    const next = value.trim();
    if (!next && label === t('Name')) return;
    onConfirm(next);
  };
  return <SourceDialog open size="sm" layer={SETTINGS_LAYER} title={title} description={description} initialFocusRef={input} onClose={() => { if (!busy) onCancel(); }}>
    <form className="msx-form" onSubmit={submit} noValidate>
      <label className="msx-field"><span className="msx-label">{label}</span>
        <input ref={input} data-cds="TextInput" className="cds-input cds-reset" aria-label={label} value={value} maxLength={80} spellCheck={false} autoComplete="off" placeholder={placeholder} onChange={event => setValue(event.target.value)}/>
      </label>
      <SourceDialogFooter>
        <SourceSettingsButton disabled={busy} onClick={onCancel}>{t('Cancel')}</SourceSettingsButton>
        <SourceSettingsButton type="submit" variant="primary" busy={busy}>{confirmLabel}</SourceSettingsButton>
      </SourceDialogFooter>
    </form>
  </SourceDialog>;
}

// Add model: a model id and an optional display name, kept in the profile's model list.
function GatewayModelDialog({ busy = false, onCancel, onConfirm }) {
  const [id, setId] = useState(''), [name, setName] = useState(''), [error, setError] = useState('');
  const idRef = useRef(null);
  const submit = event => {
    event.preventDefault(); event.stopPropagation();
    if (busy) return;
    if (!id.trim()) { setError(t('Enter the model id.')); return; }
    onConfirm({ id: id.trim(), name: name.trim() });
  };
  return <SourceDialog open size="sm" layer={SETTINGS_LAYER} title={t('Add model')} description={t('The model joins this gateway’s model list. Use the id the gateway names it by.')} initialFocusRef={idRef} onClose={() => { if (!busy) onCancel(); }}>
    <form className="msx-form" onSubmit={submit} noValidate>
      <label className="msx-field"><span className="msx-label">{t('Model id')}</span>
        <input ref={idRef} data-cds="TextInput" className="cds-input cds-reset" aria-label={t('Model id')} value={id} maxLength={200} spellCheck={false} autoCapitalize="off" autoComplete="off" placeholder="claude-sonnet-4-5" onChange={event => { setId(event.target.value); setError(''); }}/>
      </label>
      <label className="msx-field"><span className="msx-label">{t('Display name')}</span>
        <input data-cds="TextInput" className="cds-input cds-reset" aria-label={t('Display name')} value={name} maxLength={200} placeholder={t('Optional')} onChange={event => setName(event.target.value)}/>
      </label>
      {error && <p className="msx-error" role="alert">{error}</p>}
      <SourceDialogFooter>
        <SourceSettingsButton disabled={busy} onClick={onCancel}>{t('Cancel')}</SourceSettingsButton>
        <SourceSettingsButton type="submit" variant="primary" busy={busy}>{t('Add model')}</SourceSettingsButton>
      </SourceDialogFooter>
    </form>
  </SourceDialog>;
}

export function SourceGatewaySettings({ desktopCall }) {
  const [store, setStore] = useState(null);
  const [draft, setDraft] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [test, setTest] = useState(null);
  const [showKey, setShowKey] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [dialog, setDialog] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [copyState, setCopyState] = useState(0);
  const menuWrap = useRef(null);
  const ids = { keyHelp: useId(), streamHelp: useId() };

  const apply = useCallback(result => {
    const next = normalizeGatewayState(result);
    setStore(next);
    setDraft(activeProfile(next));
    setTest(null);
    setShowKey(false);
    setLoading(false);
  }, []);

  useEffect(() => {
    if (typeof desktopCall !== 'function') { setLoading(false); return undefined; }
    let live = true;
    Promise.resolve().then(() => desktopCall('gateway-profiles', { op: 'read' })).then(result => {
      if (live && result) apply(result);
    }).catch(failure => { if (live) { console.warn('Couldn’t read the gateway profiles:', failure); setError(failure?.message || String(failure)); setLoading(false); } });
    return () => { live = false; };
  }, [desktopCall, apply]);

  // Close the Configurations menu on an outside press or Escape.
  useEffect(() => {
    if (!menuOpen) return undefined;
    const onDown = event => { if (!menuWrap.current?.contains(event.target)) setMenuOpen(false); };
    const onKey = event => { if (event.key === 'Escape') { setMenuOpen(false); menuWrap.current?.querySelector('button')?.focus(); } };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [menuOpen]);

  const run = useCallback(async (op, payload = {}, key = op) => {
    if (typeof desktopCall !== 'function') return null;
    setBusy(key); setError(''); setNotice(''); setTest(null);
    try {
      const result = await desktopCall('gateway-profiles', { op, ...payload });
      if (result && (Array.isArray(result.profiles) || result.activeId !== undefined)) { apply(result); setNotice(t('Saved')); }
      else if (result) setNotice('');
      return result;
    } catch (failure) {
      console.warn(`Couldn’t run gateway profile ${op}:`, failure);
      setError(failure?.message || String(failure));
      return null;
    } finally { setBusy(''); }
  }, [desktopCall, apply]);

  const savedProfile = draft ? profileById(store, draft.id) : null;
  const dirty = key => !!draft && !!savedProfile && JSON.stringify(draft[key] ?? null) !== JSON.stringify(savedProfile[key] ?? null);
  const edit = (key, value) => { setNotice(''); setError(''); setDraft(current => current ? { ...current, [key]: value } : current); };

  const commit = useCallback(async (patch, key = 'save') => {
    if (!draft || typeof desktopCall !== 'function') return;
    setBusy(key); setError(''); setNotice('');
    try {
      const result = await desktopCall('gateway-profiles', { op: 'save', id: draft.id, patch });
      apply(result);
      setNotice(t('Saved'));
    } catch (failure) {
      console.warn('Couldn’t save the gateway profile:', failure);
      setError(failure?.message || String(failure));
    } finally { setBusy(''); }
  }, [draft, desktopCall, apply]);

  // Text / number fields save when they lose focus (or on Enter), like the other Settings rows.
  const commitField = key => {
    if (dirty(key)) return commit({ [key]: draft[key] }, key);
    return Promise.resolve();
  };
  const choose = (key, value) => { edit(key, value); void commit({ [key]: value }, key); };
  const toggle = (key, value) => { edit(key, value); void commit({ [key]: value }, key); };

  const testConnection = async () => {
    if (typeof desktopCall !== 'function' || !draft) return;
    setBusy('test'); setError(''); setNotice(''); setTest(null);
    try {
      if (dirty('baseUrl') || dirty('apiKey') || dirty('authScheme') || dirty('headers')) {
        const saved = await desktopCall('gateway-profiles', { op: 'save', id: draft.id, patch: { baseUrl: draft.baseUrl, apiKey: draft.apiKey, authScheme: draft.authScheme, headers: draft.headers } });
        apply(saved);
      }
      const result = await desktopCall('gateway-profiles', { op: 'test-connection', id: draft.id });
      setTest(result || { ok: false, error: t('No answer from the gateway.') });
    } catch (failure) {
      console.warn('Couldn’t test the gateway:', failure);
      setError(failure?.message || String(failure));
    } finally { setBusy(''); }
  };

  const exportConfig = async () => {
    const result = await run('export', {}, 'export');
    if (result?.exported) setNotice(t('Exported to {file}', { file: result.exported }));
  };
  const importConfig = async () => {
    const result = await run('import', {}, 'import');
    if (result) setNotice(t('Configuration imported'));
  };
  const activate = id => { if (id !== store?.activeId) void run('set-active', { id }, 'activate'); };

  const addHeader = () => { edit('headers', [...(draft.headers || []), { name: '', value: '' }]); };
  const changeHeader = (index, part, value) => edit('headers', (draft.headers || []).map((header, at) => at === index ? { ...header, [part]: value } : header));
  const commitHeaders = () => {
    const cleaned = cleanHeaders(draft.headers);
    if (cleaned.some(header => headerProblem(header))) return;
    if (dirty('headers')) return commit({ headers: cleaned }, 'headers');
    return Promise.resolve();
  };
  const removeHeader = index => {
    const next = (draft.headers || []).filter((_, at) => at !== index);
    edit('headers', next);
    void commit({ headers: cleanHeaders(next) }, 'headers');
  };
  const copyHeaders = () => {
    const text = cleanHeaders(draft.headers).map(header => `${header.name}: ${header.value}`).join('\n');
    try { navigator.clipboard?.writeText(text); setCopyState(Date.now()); } catch {}
  };
  useEffect(() => { if (!copyState) return undefined; const timer = setTimeout(() => setCopyState(0), 1600); return () => clearTimeout(timer); }, [copyState]);

  const openLink = url => { void Promise.resolve(desktopCall?.('external', { url })).catch(() => {}); };
  const learnMore = <button type="button" className="msx-link gw-learn" onClick={() => openLink(LEARN_MORE_URL)}>{t('Learn more')}</button>;

  const closeDialog = () => { if (!busy) setDialog(null); };

  if (loading) return <div className="gw-page msx-page" aria-busy="true"><p className="msx-note">{t('Loading the gateway configuration…')}</p></div>;
  if (!draft) return <div className="gw-page msx-page">
    <p className="ss-connection-notice msx-notice" role="status">{t('The gateway configuration isn’t available in this build.')}</p>
    {error && <p className="ss-row-error" role="alert">{error}</p>}
  </div>;

  const baseInvalid = !!baseUrlProblem(draft.baseUrl);
  const originInvalid = !!artifactOriginProblem(draft.artifactOrigin);
  const headerError = (draft.headers || []).map(headerProblem).find(Boolean) || '';
  const activeName = savedProfile?.name || draft.name || t('Configuration');

  const credentialRows = [
    settingRow('gateway-credential-kind', t('Credential kind'), t('Selects the credential source. When set, only that source is used (no fallback).'),
      <SourceSelect label={t('Credential kind')} className="sselect-width-224" value={draft.credentialKind} items={CREDENTIAL_KINDS} disabled={!!busy}
        onChange={value => choose('credentialKind', value)}/>),
    settingRow('gateway-base-url', t('Gateway base URL *'), t('Full URL of the inference gateway endpoint.'),
      <input data-cds="TextInput" className="cds-input cds-reset gw-input" aria-label={t('Gateway base URL')} aria-invalid={baseInvalid || undefined}
        value={draft.baseUrl} maxLength={512} spellCheck={false} autoCapitalize="off" placeholder="http://127.0.0.1:4187"
        onChange={event => edit('baseUrl', event.target.value)} onBlur={() => void commitField('baseUrl')}
        onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); event.currentTarget.blur(); } }}/>),
    settingRow('gateway-api-key', t('Gateway API key *'), null,
      <div className="gw-secret">
        <input data-cds="TextInput" className="cds-input cds-reset gw-input" type={showKey ? 'text' : 'password'} aria-label={t('Gateway API key')}
          aria-describedby={ids.keyHelp} value={draft.apiKey} maxLength={4096} autoComplete="off" spellCheck={false} placeholder="sk-…"
          onChange={event => edit('apiKey', event.target.value)} onBlur={() => void commitField('apiKey')}
          onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); event.currentTarget.blur(); } }}/>
        <button type="button" className="gw-eye" aria-label={showKey ? t('Hide API key') : t('Show API key')} aria-pressed={showKey} title={showKey ? t('Hide API key') : t('Show API key')} onClick={() => setShowKey(value => !value)}>
          <Icon name={showKey ? 'EyeSlash' : 'Eye'} size={16}/>
        </button>
      </div>, { below: <span id={ids.keyHelp} className="gw-row-help">{t('The key the gateway issued. It is saved on this computer and sent with every model request.')}</span> }),
    settingRow('gateway-auth-scheme', t('Gateway auth scheme'), t('How the gateway credential is sent on the wire (Authorization: Bearer vs x-api-key header).'),
      <SourceSelect label={t('Gateway auth scheme')} className="sselect-width-224" value={draft.authScheme} items={AUTH_SCHEMES} disabled={!!busy}
        onChange={value => choose('authScheme', value)}/>),
    settingRow('gateway-artifact-origin', t('Artifact preview iframe origin'), t('HTTPS origin of the server that artifact and file previews load from. Unset: www.claudeusercontent.com.'),
      <input data-cds="TextInput" className="cds-input cds-reset gw-input" aria-label={t('Artifact preview iframe origin')} aria-invalid={originInvalid || undefined}
        value={draft.artifactOrigin} maxLength={512} spellCheck={false} autoCapitalize="off" placeholder="https://www.claudeusercontent.com"
        onChange={event => edit('artifactOrigin', event.target.value)} onBlur={() => void commitField('artifactOrigin')}
        onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); event.currentTarget.blur(); } }}/>),
    settingRow('gateway-custom-headers', <>{t('Custom inference headers')}{' '}<button type="button" className="gw-copy" aria-label={t('Copy custom inference headers')} title={copyState ? t('Copied') : t('Copy headers')} onClick={copyHeaders}><Icon name={copyState ? 'Check' : 'Copy'} size={14}/></button></>,
      <>{t('Extra headers sent with every model request. Routing and tenant headers only: do not put credentials here.')}{' '}{learnMore}</>,
      <SourceSettingsButton size="sm" icon="Add" disabled={!!busy} onClick={addHeader}>{t('Add header')}</SourceSettingsButton>,
      { below: (draft.headers || []).length ? <div className="gw-headers">
        {(draft.headers || []).map((header, index) => <div className="gw-header-row" key={index}>
          <input data-cds="TextInput" className="cds-input cds-reset gw-header-name" aria-label={t('Header name')} placeholder="X-Tenant-Id" value={header.name} maxLength={128} spellCheck={false} autoCapitalize="off"
            onChange={event => changeHeader(index, 'name', event.target.value)} onBlur={() => void commitHeaders()}/>
          <input data-cds="TextInput" className="cds-input cds-reset gw-header-value" aria-label={t('Header value')} placeholder={t('Value')} value={header.value} maxLength={1024} spellCheck={false} autoCapitalize="off"
            onChange={event => changeHeader(index, 'value', event.target.value)} onBlur={() => void commitHeaders()}/>
          <button type="button" className="gw-remove" aria-label={t('Remove header')} title={t('Remove header')} onClick={() => removeHeader(index)}><Icon name="Trash" size={14}/></button>
        </div>)}
        {headerError && <span className="ss-row-error" role="alert">{headerError}</span>}
      </div> : null }),
    settingRow('gateway-stream-timeout', t('Stream idle timeout'), t('Extra seconds to wait for model output on a streaming response that is sending only keep-alive pings. Gateway provider only. Default 300.'),
      <div className="gw-inline">
        <input data-cds="TextInput" className="cds-input cds-reset gw-timeout" aria-label={t('Stream idle timeout')} aria-describedby={ids.streamHelp} type="number" inputMode="numeric" min={1} max={3600} step={1}
          value={draft.streamIdleTimeout} onChange={event => edit('streamIdleTimeout', event.target.value === '' ? '' : Number(event.target.value))}
          onBlur={() => { const n = Math.min(3600, Math.max(1, Math.round(Number(draft.streamIdleTimeout) || 300))); edit('streamIdleTimeout', n); if (n !== savedProfile?.streamIdleTimeout) void commit({ streamIdleTimeout: n }, 'streamIdleTimeout'); }}
          onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); event.currentTarget.blur(); } }}/>
        <span id={ids.streamHelp} className="gw-suffix">{t('seconds')}</span>
      </div>),
    settingRow('gateway-managed-claude-code', t('Gateway-managed Claude Code'), <>{t('Run Claude Code in its gateway mode for users who sign in through the gateway’s own sign-in. Gateway provider only.')}{' '}{learnMore}</>,
      <SourceSwitch label={t('Gateway-managed Claude Code')} checked={!!draft.gatewayManagedClaudeCode} disabled={!!busy} onChange={value => toggle('gatewayManagedClaudeCode', value)}/>),
    settingRow('gateway-auto-mode-checks', t('Server-side Auto mode checks'), t('Sends session details so your provider checks risky actions. Deprecated for Auto mode: off will cover only shell commands outside it.'),
      <SourceSwitch label={t('Server-side Auto mode checks')} checked={!!draft.serverSideAutoModeChecks} disabled={!!busy} onChange={value => toggle('serverSideAutoModeChecks', value)}/>),
  ];

  const modelOptionRows = [
    settingRow('gateway-1m-context', t('1M wherever it’s available'), t('A model that offers 1M context shows only its 1M option in the model picker.'),
      <SourceSwitch label={t('1M wherever it’s available')} checked={!!draft.oneMillionContext} disabled={!!busy} onChange={value => toggle('oneMillionContext', value)}/>),
    settingRow('gateway-default-model', t('Always start with the default model'), t('Every new conversation or task starts on the default model and effort, not the user’s last choice. Everyone can then change both.'),
      <SourceSwitch label={t('Always start with the default model')} checked={!!draft.startWithDefaultModel} disabled={!!busy} onChange={value => toggle('startWithDefaultModel', value)}/>),
    settingRow('gateway-estimated-cost', t('Show estimated cost'), t('Show an estimated cost on the Usage page, at Anthropic list price unless you set a multiplier or per-model rates.'),
      <SourceSwitch label={t('Show estimated cost')} checked={!!draft.showEstimatedCost} disabled={!!busy} onChange={value => toggle('showEstimatedCost', value)}/>),
    settingRow('gateway-catalog-metadata', t('Model catalog metadata'), t('Use Anthropic’s model catalog for model picker names, descriptions and effort options. When off, the gateway’s names and descriptions are used.'),
      <SourceSwitch label={t('Model catalog metadata')} checked={!!draft.modelCatalogMetadata} disabled={!!busy} onChange={value => toggle('modelCatalogMetadata', value)}/>),
    settingRow('gateway-default-effort', t('Default model effort'), t('The effort level the default model starts at, instead of Anthropic’s recommended level.'),
      <SourceSelect label={t('Default model effort')} className="sselect-width-224" value={draft.defaultEffort} items={EFFORT_ITEMS} disabled={!!busy}
        onChange={value => choose('defaultEffort', value)}/>),
  ];

  const menuRows = store.profiles.map(profile => <button key={profile.id} type="button" role="menuitemradio" aria-checked={profile.id === store.activeId}
    className="gw-menu-profile" onClick={() => { setMenuOpen(false); activate(profile.id); }}>
    <span className="gw-menu-profile-main">
      <span className="gw-menu-profile-name">{profile.name}{profile.id === store.activeId && <span className="gw-applied">{t('applied')}</span>}</span>
      <span className="gw-menu-profile-sub">{profileSubline(profile)}</span>
    </span>
    {profile.id === store.activeId && <Icon name="Check" size={16} className="gw-menu-check"/>}
  </button>);

  return <div className="gw-page msx-page" data-gateway-active={store.activeId}>
    <div className="gw-head">
      <p className="gw-sub">{t('Choose where Claude Desktop sends inference requests')}</p>
      <div className="gw-toolbar">
        <div className="gw-menu-wrap" ref={menuWrap}>
          <SourceSettingsButton size="sm" aria-haspopup="menu" aria-expanded={menuOpen} onClick={() => setMenuOpen(open => !open)}>
            <span className="gw-profile-button"><span className="gw-profile-dot" data-on="true"/>{activeName}</span>
          </SourceSettingsButton>
          {menuOpen && <div className="gw-menu" role="menu" aria-label={t('Configurations')}>
            <div className="gw-menu-title">{t('Configurations')}</div>
            {menuRows}
            <div className="gw-menu-sep" role="separator"/>
            <button type="button" role="menuitem" className="gw-menu-row" onClick={() => { setMenuOpen(false); setDialog({ kind: 'duplicate', initial: uniqueConfigName(store.profiles, `${activeName} copy`) }); }}>{t('Duplicate…')}</button>
            <button type="button" role="menuitem" className="gw-menu-row" onClick={() => { setMenuOpen(false); setDialog({ kind: 'rename', initial: activeName }); }}>{t('Rename…')}</button>
            <button type="button" role="menuitem" className="gw-menu-row" onClick={() => { setMenuOpen(false); setDialog({ kind: 'create', initial: uniqueConfigName(store.profiles, t('New configuration')) }); }}>{t('New configuration')}</button>
            <button type="button" role="menuitem" className="gw-menu-row" disabled={!!busy} onClick={() => { setMenuOpen(false); void importConfig(); }}>{t('Import configuration…')}</button>
            <button type="button" role="menuitem" className="gw-menu-row" onClick={() => { setMenuOpen(false); void run('reveal', {}, 'reveal'); }}>{t('Show in Explorer')}</button>
            <button type="button" role="menuitem" className="gw-menu-row gw-danger" disabled={store.profiles.length <= 1 || !!busy} onClick={() => { setMenuOpen(false); setConfirmDelete(true); }}>{t('Delete')}</button>
          </div>}
        </div>
        <SourceSettingsButton size="sm" disabled={!!busy} onClick={() => void exportConfig()}>{t('Export')}</SourceSettingsButton>
      </div>
    </div>

    <div className="gw-provider-row">
      <span className="gw-provider-icon"><Icon name="Globe" size={18}/></span>
      <SourceSelect label={t('Provider')} className="gw-provider-select" value="gateway" items={PROVIDER_ITEMS} onChange={() => {}}/>
    </div>

    <form className="gw-card" onSubmit={event => event.preventDefault()} noValidate>
      <div className="gw-card-head">
        <h3 className="gw-card-title">{t('GATEWAY CREDENTIALS')}</h3>
        <SourceSettingsButton size="sm" busy={busy === 'test'} disabled={!!busy && busy !== 'test'} onClick={() => void testConnection()}>{t('Test connection')}</SourceSettingsButton>
      </div>
      <SettingsGroup rows={credentialRows}/>
    </form>

    <div className="gw-card">
      <div className="gw-card-head">
        <h3 className="gw-card-title">{t('MODEL LIST')}</h3>
        <SourceSettingsButton size="sm" icon="Add" disabled={!!busy} onClick={() => setDialog({ kind: 'add-model' })}>{t('Add model')}</SourceSettingsButton>
      </div>
      {(draft.models || []).length ? <ul className="gw-models">
        {(draft.models || []).map(model => <li className="gw-model-row" key={model.id}>
          <span className="gw-model-main"><b>{model.name || model.id}</b><small>{model.id}</small></span>
          <button type="button" className="gw-remove" aria-label={t('Remove {model}', { model: model.id })} title={t('Remove model')} disabled={!!busy}
            onClick={() => void commit({ models: (draft.models || []).filter(item => item.id !== model.id) }, 'models')}><Icon name="Trash" size={14}/></button>
        </li>)}
      </ul> : <p className="gw-empty">{t('No models added. The gateway’s own model list is used.')}</p>}
      <SettingsGroup rows={modelOptionRows}/>
    </div>

    <div className="gw-footer">
      <span className="gw-status" role="status">
        {error ? <span className="ss-row-error" role="alert">{error}</span>
          : test ? <span className={test.ok ? 'gw-ok' : 'ss-row-error'}>{testResultLabel(test)}</span>
            : notice || (busy === 'export' || busy === 'import' || busy === 'test' ? '' : '')}
      </span>
      {busy && <span className="gw-saving">{t('Saving…')}</span>}
    </div>

    <SourceDisclosure className="gw-source" triggerClassName="gw-source-trigger" label={t('Configuration file')}>
      <p className="gw-source-text">{t('Gateway profiles are saved on this computer.')}</p>
      <code className="gw-source-path">{store.file || 'gateway-profiles.json'}</code>
      <button type="button" className="msx-link" onClick={() => void run('reveal', {}, 'reveal')}>{t('Show in Explorer')}</button>
    </SourceDisclosure>

    {dialog?.kind === 'rename' && <GatewayPromptDialog title={t('Rename configuration')} description={t('The name shown in the Configurations menu.')} label={t('Name')} initialValue={dialog.initial} confirmLabel={t('Rename')} busy={!!busy}
      onCancel={closeDialog} onConfirm={async name => { if (!name) return; const result = await run('rename', { id: draft.id, name }, 'rename'); if (result) setDialog(null); }}/>}
    {dialog?.kind === 'duplicate' && <GatewayPromptDialog title={t('Duplicate configuration')} description={t('A copy of {name}, with its gateway URL, key, headers and model list.', { name: activeName })} label={t('Name')} initialValue={dialog.initial} confirmLabel={t('Duplicate')} busy={!!busy}
      onCancel={closeDialog} onConfirm={async name => { const result = await run('duplicate', { id: draft.id, ...(name ? { name } : {}) }, 'duplicate'); if (result) setDialog(null); }}/>}
    {dialog?.kind === 'create' && <GatewayPromptDialog title={t('New configuration')} description={t('Starts a new gateway configuration with the default settings and makes it active.')} label={t('Name')} initialValue={dialog.initial} confirmLabel={t('Create')} busy={!!busy}
      onCancel={closeDialog} onConfirm={async name => { const result = await run('create', { name }, 'create'); if (result) setDialog(null); }}/>}
    {dialog?.kind === 'add-model' && <GatewayModelDialog busy={!!busy} onCancel={closeDialog}
      onConfirm={async input => {
        const models = nextModels(draft.models, input);
        if (!models) { return; }
        const result = await run('save', { id: draft.id, patch: { models } }, 'models');
        if (result) setDialog(null);
      }}/>}
    {confirmDelete && <SourceConfirmationDialog title={t('Delete {name}?', { name: activeName })} confirmLabel={t('Delete')} confirmVariant="danger" layer={SETTINGS_LAYER} pending={busy === 'remove'}
      body={t('Its gateway URL, saved API key, headers and model list are deleted from this computer.')}
      onCancel={() => { if (!busy) setConfirmDelete(false); }}
      onConfirm={async () => { const result = await run('remove', { id: draft.id }, 'remove'); if (result) setConfirmDelete(false); }}/>}
  </div>;
}
