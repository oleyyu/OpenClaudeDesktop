// A plugin's Settings tab (ported to 0.1 from 0.3 source-plugin-settings-tab.jsx; port-v01-shell). The logic is 0.3's
// (official 3.6556.2 c24c8737b ol / yc / bc over shared-130 RE / BE and main's plugin-options.cjs); the form is drawn
// with 0.1's own parts (the Customize plugin page's tabs and badges, the settings checkbox, select and button) instead
// of 0.3's facade slices:
//   yc  — the tab label: "Settings" and, while a required field is empty (vc), a warning Badge "Needs setup".
//   bc  — intro, the warning notice, one field per schema entry (a boolean is a checkbox row, 2–5 choices a radio
//         list, other choices a SourceSelect, else a text field), and a secondary Save at the end.
//   RE / BE — read through window.desktop.call('plugin-options', {op:'get'}) and saved through {op:'set'}; the options
//         are read back after a save that went through.
import React, { useCallback, useEffect, useId, useMemo, useState } from 'react';
import { SourceSettingsButton } from './source-settings-button.jsx';
import { SourceSettingsCheckbox } from './source-settings-checkbox.jsx';
import { SourceSelect } from './source-select.jsx';
import { useSourceToasts } from './source-toast.jsx';
import { Icon } from './icons';
import { t } from '../electron/i18n/index.mjs';
import './source-plugin-settings-tab.css';

export const PLUGIN_OPTIONS_CONTEXT = Object.freeze({ mode: 'ccd' }); // shared-130 PT
const RADIO_MAX = 5; // _c
const own = (object, key) => object && typeof object === 'object' && Object.hasOwn(object, key) ? object[key] : undefined;

// The official text sanitizers (shared kV / jV): control, format, private-use, unassigned and surrogate characters are
// dropped, except the joiners and variation selectors (and tabs in multi-line text).
const UNSAFE = /[\p{Cc}\p{Cf}\p{Co}\p{Cn}\p{Cs}\p{DI}\u2028\u2029]/gu, KEPT = new Set(['\u200C', '\u200D', '\uFE0E', '\uFE0F']);
export const sanitizeText = text => text.replace(UNSAFE, char => KEPT.has(char) ? char : '');
export const sanitizeMultilineText = text => text.split(/\r?\n/).map(line => line.replace(UNSAFE, char => char === '\t' || KEPT.has(char) ? char : '')).join('\n');
const visibleText = value => { const text = typeof value === 'string' ? sanitizeText(value).trim() : ''; return /^[\s\p{Cf}\p{Zs}]*$/u.test(text) ? '' : text; };
const descriptionText = value => typeof value === 'string' ? sanitizeMultilineText(value) : undefined;

// vc: a required field without a default is still empty.
export function pluginOptionsNeedSetup(options) {
  return !!options && options.unconfigured.some(key => { const entry = own(options.schema, key); return entry?.required === true && entry.default !== true; });
}

// ol's guard on RE's data: the shape the tab needs, else no tab.
export function pluginOptionsShape(value) {
  if (!value || typeof value !== 'object') return null;
  const record = key => value[key] && typeof value[key] === 'object' && !Array.isArray(value[key]) ? value[key] : null;
  const list = key => Array.isArray(value[key]) ? value[key].filter(item => typeof item === 'string') : null;
  const schema = record('schema'), inputs = record('inputs'), choices = record('choices'), configured = list('configured'), unconfigured = list('unconfigured');
  if (!schema || !inputs || !choices || !configured || !unconfigured || Object.keys(schema).length === 0) return null;
  return { schema, inputs, choices, configured, unconfigured };
}

// RE (query) + BE (mutation) over the desktop bridge. `enabled`: an installed plugin's page; `cwd`: the Customize folder
// the page lists plugins for (main's plugin/installed lookup is scoped by it).
export function usePluginOptions(pluginId, enabled, api = globalThis.desktop, cwd = null) {
  const [state, setState] = useState({ pluginId: null, data: undefined });
  const live = enabled && !!pluginId && typeof api?.call === 'function';
  const read = useCallback(() => api.call('plugin-options', { op: 'get', pluginId, pluginContext: PLUGIN_OPTIONS_CONTEXT, ...(cwd ? { cwd } : {}) }).then(pluginOptionsShape, () => null), [api, pluginId, cwd]);
  useEffect(() => {
    if (!live) return undefined;
    let current = true;
    read().then(data => { if (current) setState({ pluginId, data }); });
    return () => { current = false; };
  }, [live, read, pluginId]);
  const save = useCallback(async values => {
    const result = (await api.call('plugin-options', { op: 'set', pluginId, values, pluginContext: PLUGIN_OPTIONS_CONTEXT, ...(cwd ? { cwd } : {}) })) ?? { success: false };
    const back = result.success || (result.refused && !result.refused.option) ? await read() : null;
    if (back) setState({ pluginId, data: back });
    return { ...result, isReadBack: back !== null };
  }, [api, pluginId, read, cwd]);
  const data = live && state.pluginId === pluginId ? state.data ?? null : null;
  return { data, save };
}

// yc
export function PluginSettingsTabLabel({ options }) {
  return <span className="cz-plugin-settings-label">{t('Settings')}{pluginOptionsNeedSetup(options) && <span className="cz-badge" data-variant="warning" data-size="xs">{t('Needs setup')}</span>}</span>;
}

const choiceItem = value => ({ value, label: visibleText(value) || value });

function Field({ id, label, hint, error, children }) {
  return <div className="cpo-field" data-invalid={error ? '' : undefined}>
    <label className="cpo-label" htmlFor={id}>{label}</label>
    {children}
    {hint && <p className="cpo-hint" id={`${id}-hint`}>{hint}</p>}
    {error && <p className="cpo-error" role="alert">{error}</p>}
  </div>;
}

// bc
export function PluginSettingsPanel({ pluginId, options, save }) {
  const toasts = useSourceToasts();
  const baseId = useId();
  const [edits, setEdits] = useState({});
  const [pending, setPending] = useState(false), [answer, setAnswer] = useState(null);
  const refused = answer?.refused, long = answer?.tooLong;
  const change = (key, value) => { setEdits(current => ({ ...current, [key]: value })); if (refused?.option === key || long?.option === key) setAnswer(null); };
  // T: the edits that name a declared option, plus each unconfigured choice field's shown value (so Save is offered).
  const values = useMemo(() => Object.fromEntries([
    ...Object.keys(options.choices).filter(key => options.unconfigured.includes(key)).map(key => [key, own(options.inputs, key) ?? '']),
    ...Object.entries(edits).filter(([key]) => own(options.schema, key)),
  ]), [edits, options]);
  const empty = Object.keys(values).length === 0;
  const failed = error => { toasts?.add(t('Couldn’t save changes. Try again.'), { variant: 'danger' }); if (error) console.warn(`[plugin-options] save failed: ${error?.message || error}`); };
  async function submit(event) {
    event.preventDefault();
    if (empty || pending) return;
    setPending(true); setAnswer(null);
    try {
      const result = await save(values);
      setAnswer(result);
      if (!result.success) {
        if (result.tooMuch) toasts?.add(t('Too many changes to save at once. Save a few settings at a time.'), { variant: 'danger' });
        else if (!result.refused?.option && !result.tooLong && result.unconfirmed !== 'declined') failed();
        return;
      }
      if (result.isReadBack) setEdits(current => Object.fromEntries(Object.entries(current).filter(([key, value]) => own(values, key) !== value)));
      if (result.saved?.length) toasts?.add(t('Settings saved. New sessions will use them.'));
    } catch (error) { failed(error); } finally { setPending(false); }
  }
  const fields = Object.entries(options.schema).map(([key, entry], index) => {
    const id = `${baseId}-${index}`;
    const value = own(edits, key) ?? own(options.inputs, key) ?? '';
    const label = visibleText(entry.title) || visibleText(key);
    const hint = entry.description ? descriptionText(entry.description) : undefined;
    const notAccepted = refused?.option === key ? refused.message || t('This value wasn’t accepted. Check it and try again.') : undefined;
    const error = long?.option === key ? t('Use {max} characters or fewer.', { max: new Intl.NumberFormat().format(long.max) }) : notAccepted;
    if (entry.type === 'boolean') return <div key={key} className="cpo-field" data-invalid={error ? '' : undefined}>
      <label className="cpo-check"><SourceSettingsCheckbox checked={value === 'true'} onChange={checked => change(key, String(checked))}/>
        <span className="cpo-check-copy"><span>{label}</span>{hint && <span className="cpo-hint">{hint}</span>}</span></label>
      {error && <p className="cpo-error" role="alert">{error}</p>}
    </div>;
    const hidden = entry.sensitive === true && options.configured.includes(key);
    const required = entry.required === true && entry.default !== true && !hidden;
    const shownLabel = required ? t('{label} (required)', { label }) : label;
    const items = own(options.choices, key)?.map(choiceItem);
    const keptHint = hidden ? <>{hint}{hint ? ' ' : ''}{t('A value is saved and isn’t shown. Leave this blank to keep it.')}</> : hint;
    if (items && items.length >= 2 && items.length <= RADIO_MAX) return <fieldset key={key} className="cpo-field cpo-radios" data-invalid={error ? '' : undefined}>
      <legend className="cpo-label">{shownLabel}</legend>
      <div role="radiogroup" aria-label={shownLabel} className="cpo-radio-list">{items.map(item => <label key={item.value} className="cpo-radio">
        <input type="radio" name={id} value={item.value} checked={value === item.value} onChange={() => change(key, item.value)}/><span>{item.label}</span></label>)}</div>
      {hint && <p className="cpo-hint">{hint}</p>}
      {error && <p className="cpo-error" role="alert">{error}</p>}
    </fieldset>;
    if (items) return <Field key={key} id={id} label={shownLabel} hint={hint} error={error}>
      <SourceSelect label={shownLabel} value={value} items={items} fullWidth={false} onChange={next => change(key, next ?? '')}/>
    </Field>;
    return <Field key={key} id={id} label={shownLabel} hint={keptHint} error={error}>
      <input id={id} data-cds="TextInput" className="cpo-input" type={entry.sensitive === true ? 'password' : 'text'} inputMode={entry.type === 'number' ? 'decimal' : undefined}
        autoComplete="off" data-1p-ignore="" spellCheck={false} required={required} aria-invalid={error ? true : undefined} aria-describedby={keptHint ? `${id}-hint` : undefined}
        value={value} onChange={event => change(key, event.target.value)}/>
    </Field>;
  });
  return <div className="cpo-panel" data-plugin-settings={pluginId}>
    <form data-cds="Form" data-disabled={pending ? '' : undefined} noValidate className="cpo-form" onSubmit={submit}
      onKeyDown={event => { if (!event.defaultPrevented && event.key === 'Enter' && (event.metaKey || event.ctrlKey) && typeof event.target?.nodeType === 'number' && event.currentTarget.contains(event.target) && !event.nativeEvent?.isComposing) { event.preventDefault(); if (!pending) event.currentTarget.requestSubmit(); } }}>
      <p className="cpo-intro">{t('These values are saved on this computer and used only by new sessions that run on it, not by SSH, WSL, or cloud sessions.')}</p>
      {pluginOptionsNeedSetup(options) && <div className="cpo-notice" role="status" data-plugin-needs-setup=""><Icon name="Warning" size={16}/><span>{t('Parts of this plugin won’t work until you fill in the required fields.')}</span></div>}
      {fields}
      <div className="cpo-actions"><SourceSettingsButton type="submit" variant="secondary" busy={pending} disabled={empty}>{t('Save')}</SourceSettingsButton></div>
    </form>
  </div>;
}

// ol: the tab entry pushed after the content tabs while RE has data.
export function pluginSettingsTab(options) {
  return options ? { id: 'settings', label: 'Settings', description: '', items: [], options } : null;
}
