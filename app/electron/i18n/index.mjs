// UI language. Shared by the renderer and the main process (src/ is not
// packaged, so the dictionaries live here like prefs/). Source strings are the
// English copy itself: t('Settings') returns it unchanged in en-US and looks it
// up in the active dictionary otherwise; a missing entry falls back to English.
//
// The renderer takes the locale once, before any module renders, from the
// preload's first-paint appearance (main.cjs desktop:appearance answers with
// preferences.json `locale`); changing the language saves the preference and
// reloads the window, like the original's "Changing the language will reload…".
// Module-level t() calls are therefore safe. The main process calls setLocale
// after reading preferences and rebuilds its menus.
import zhCN from './zh-CN/index.mjs';
import { conciseCopy } from './concise.mjs';
import { PERSONA_COPY } from './persona-copy.mjs';

export const DEFAULT_LOCALE = 'en-US';
// name: in English (the secondary line); localName: in the language itself.
export const LOCALES = Object.freeze([
  Object.freeze({ locale: 'en-US', name: 'English (United States)', localName: 'English (United States)' }),
  Object.freeze({ locale: 'zh-CN', name: 'Chinese (Simplified)', localName: '简体中文' }),
]);
export const LOCALE_CODES = Object.freeze(LOCALES.map(entry => entry.locale));
const DICTIONARIES = { 'zh-CN': zhCN };

export const isLocale = value => LOCALE_CODES.includes(value);
export const localePreference = value => isLocale(value) ? value : DEFAULT_LOCALE;

let current = (() => {
  try { return localePreference(globalThis.desktop?.appearance?.locale); } catch { return DEFAULT_LOCALE; }
})();
try { if (globalThis.document?.documentElement) globalThis.document.documentElement.lang = current; } catch {}

export function getLocale() { return current; }
/** Main process / tests only; the renderer reloads instead. */
export function setLocale(locale) {
  current = localePreference(locale);
  try { if (globalThis.document?.documentElement) globalThis.document.documentElement.lang = current; } catch {}
  return current;
}
export const dictionary = (locale = current) => DICTIONARIES[locale] ?? null;

const interpolate = (text, values) => values
  ? text.replace(/\{(\w+)\}/g, (match, key) => Object.hasOwn(values, key) && values[key] !== undefined && values[key] !== null ? String(values[key]) : match)
  : text;

/**
 * Translate one English source string. `values` fill {name} placeholders
 * (applied after the lookup, so translations may reorder them).
 */
// The assistant's name in the copy: "DeepSeek" in the source strings, the running core's assistant ("Codex",
// "GLM", …) otherwise (core descriptors' `assistant`). Like the locale, the renderer takes it once from the preload's
// first-paint appearance (main.cjs answers from config.core) and reloads after the core changes; the main process
// sets it with setAssistantName. Only the assistant-as-actor uses change: DeepSeek's own product and account terms
// (DeepSeek Harness, DeepSeek API, the Platform, official prices, its models and balance, "by DeepSeek") stay.
// A name, or a core descriptor: its `assistant`, else its own name (a core is never called DeepSeek by default).
const assistantOf = (value) => {
  const name = value && typeof value === 'object' ? (value.assistant || value.name) : value;
  return typeof name === 'string' && name.trim() ? name.trim() : 'DeepSeek';
};
let assistant = (() => {
  try { return assistantOf(globalThis.desktop?.appearance?.assistant); } catch { return 'DeepSeek'; }
})();
const assistantListeners = new Set();
export function getAssistantName() { return assistant; }
/** Subscribe to hot in-place assistant name changes (e.g., switching agent cores without reloading the window). */
export function subscribeAssistantName(listener) {
  if (typeof listener !== 'function') return () => {};
  assistantListeners.add(listener);
  return () => { assistantListeners.delete(listener); };
}
/** Sets the active assistant name and notifies subscribers (main process, renderer hot core switch, and tests). */
export function setAssistantName(name) {
  const next = assistantOf(name);
  if (next === assistant) return assistant;
  assistant = next;
  for (const listener of [...assistantListeners]) { try { listener(assistant); } catch {} }
  return assistant;
}
const ASSISTANT_WORD = /(?<!by )DeepSeek(?!\s*(?:Harness|API|Platform|platform|official|balance|account|usage|provider|models|blue|平台|官方|余额|账户|账号|用量|模型|蓝|管理)|’s (?:official|models|balance|prices)|’s\.|')/g;
const named = (text) => (assistant === 'DeepSeek' || typeof text !== 'string' || !text.includes('DeepSeek') ? text : text.replace(ASSISTANT_WORD, assistant));

export function t(source, values) {
  if (typeof source !== 'string') return source;
  // fix-r2 U-14 (E83): an official sentence whose "Claude" is the assistant or this app reads as its persona form.
  if (Object.hasOwn(PERSONA_COPY, source)) source = PERSONA_COPY[source];
  // U-SET-LITE: a long setting description has a short line (concise.mjs) in every locale.
  const short = conciseCopy(source, current);
  if (short !== null) return interpolate(named(short), values);
  const table = DICTIONARIES[current];
  const text = table && Object.hasOwn(table, source) ? table[source] : source;
  return interpolate(named(text), values);
}

/**
 * Translate an official message by its react-intl id first: one English word can be two things ('System' is the theme
 * choice 跟随系统 and the Settings › System group heading I2acb3TGcT 系统; 'New' is the 新建 button and the What’s new
 * group EGsjZ8G4k5 新增). A dictionary entry keyed '#<id>' wins; otherwise the English source is looked up as by t().
 */
export function tId(id, source, values) {
  const table = DICTIONARIES[current], key = typeof id === 'string' && id ? `#${id}` : null;
  if (key && table && Object.hasOwn(table, key)) return interpolate(named(table[key]), values);
  return t(source, values);
}

/** Singular/plural pick on the English side; both forms are dictionary keys. */
export function tn(count, one, other, values) {
  return t(count === 1 ? one : other, { count, ...values });
}
