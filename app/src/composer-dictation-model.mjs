// Composer dictation, pure part (no React, no IPC): the languages the Dictation menu offers, which recognizer locale a
// pick means, the saved preferences, the copy of the official mic-guidance popover (shared-8 dL / uL / QI) for each
// refusal the main process reports (electron/dictation.cjs), and the button's label (c47a58ae1 mS `U`).
//
// Host differences from 4.16336.0: the official Language submenu (shared-8 TI) lists the languages claude.ai's
// speech_to_text service takes and "Auto" lets the service detect it; this build recognizes on the Mac
// (SFSpeechRecognizer), which needs one language up front, so "Auto" means the app's own UI language (zh-CN → Mandarin)
// rather than detection, and the list is the on-device languages. Refusals the official service never has (no speech
// recognition permission, no on-device model, a development build without the usage string) get their own copy.
import { t } from "../electron/i18n/index.mjs";

export const DICTATION_PREFS_KEY = "openclaude.dictation";
// mS: a press held this long is push-to-talk (released → stop); shorter is a tap (toggle).
export const HOLD_TO_RECORD_MS = 500;
// mS ke: an error state clears after this.
export const ERROR_RESET_MS = 1500;
export const POLL_MS = 120;
// Safety fallback poll when native push events (`dictation-state`) are flowing.
export const FALLBACK_POLL_MS = 450;
// Official 19.39161.1 Gj3KdYf5lm: Dictation stops automatically after 1 minute with no words.
export const SILENCE_TIMEOUT_MS = 60_000;

const MOD_ALIASES = Object.freeze({
  cmd: "cmd", command: "cmd", super: "cmd", meta: "cmd",
  ctrl: "ctrl", control: "ctrl",
  cmdorctrl: "cmdOrCtrl", commandorcontrol: "cmdOrCtrl",
  alt: "alt", option: "alt", altgr: "alt",
  shift: "shift",
});

const SPECIAL_KEYS = Object.freeze({
  space: { key: " ", code: "Space", label: "Space" },
  enter: { key: "enter", code: "Enter", label: "Enter" },
  return: { key: "enter", code: "Enter", label: "Enter" },
  tab: { key: "tab", code: "Tab", label: "Tab" },
});

/**
 * Parse an Electron accelerator (or `"default"` / `"off"`) for the in-app dictation shortcut
 * (official 19.39161.1 `shared-19` `dictationShortcut`: `"default"` = Cmd+D on macOS / Ctrl+D elsewhere).
 */
export function parseDictationShortcut(pref, isMac = true) {
  if (pref === "off") return null;
  const accel = pref === "default" || pref === undefined
    ? (isMac ? "Command+D" : "Ctrl+D")
    : (typeof pref === "object" && pref && typeof pref.accelerator === "string" ? pref.accelerator.trim() : "");
  if (!accel) return null;
  const mods = new Set();
  let keySpec = null;
  for (const rawPart of accel.split("+")) {
    const part = rawPart.trim();
    if (!part) return null;
    const lower = part.toLowerCase();
    if (Object.hasOwn(MOD_ALIASES, lower)) {
      const m = MOD_ALIASES[lower];
      mods.add(m === "cmdOrCtrl" ? (isMac ? "cmd" : "ctrl") : m);
      continue;
    }
    if (keySpec) return null;
    if (Object.hasOwn(SPECIAL_KEYS, lower)) keySpec = SPECIAL_KEYS[lower];
    else if (/^[a-z]$/i.test(part)) keySpec = { key: lower, code: `Key${part.toUpperCase()}`, label: part.toUpperCase() };
    else if (/^[0-9]$/.test(part)) keySpec = { key: part, code: `Digit${part}`, label: part };
    else if (/^f([1-9]|1\d|2[0-4])$/i.test(part)) keySpec = { key: lower, code: part.toUpperCase(), label: part.toUpperCase() };
    else if (part.length === 1) keySpec = { key: lower, code: "", label: part.toUpperCase() };
    else return null;
  }
  if (!keySpec) return null;
  return {
    cmd: mods.has("cmd"),
    ctrl: mods.has("ctrl"),
    alt: mods.has("alt"),
    shift: mods.has("shift"),
    key: keySpec.key,
    code: keySpec.code,
    label: formatDictationShortcut(mods, keySpec.label, isMac),
  };
}

function formatDictationShortcut(mods, keyLabel, isMac) {
  if (isMac) {
    return `${mods.has("ctrl") ? "⌃" : ""}${mods.has("alt") ? "⌥" : ""}${mods.has("shift") ? "⇧" : ""}${mods.has("cmd") ? "⌘" : ""}${keyLabel}`;
  }
  const parts = [];
  if (mods.has("ctrl")) parts.push("Ctrl");
  if (mods.has("alt")) parts.push("Alt");
  if (mods.has("shift")) parts.push("Shift");
  if (mods.has("cmd")) parts.push("Cmd");
  parts.push(keyLabel);
  return parts.join("+");
}

/** True when a KeyboardEvent matches a parsed dictation shortcut. */
export function matchesDictationShortcut(event, parsed) {
  if (!event || !parsed) return false;
  if (Boolean(event.metaKey) !== parsed.cmd) return false;
  if (Boolean(event.ctrlKey) !== parsed.ctrl) return false;
  if (Boolean(event.altKey) !== parsed.alt) return false;
  if (Boolean(event.shiftKey) !== parsed.shift) return false;
  if (parsed.code && event.code === parsed.code) return true;
  return String(event.key ?? "").toLowerCase() === parsed.key;
}

/** Lightweight client-side custom vocabulary & filler cleanup (mirrors electron/dictation-cleanup.cjs). */
export function polishDictatedTranscript(text, { cleanUp = false, terms = [] } = {}) {
  if (typeof text !== "string" || !text) return text;
  let out = text;
  if (cleanUp) {
    out = out
      .replace(/\b([\p{L}\p{N}'-]+)\s*[,，]\s*(?:no|wait|sorry|i mean|actually)\s*[,，]?\s*([\p{L}\p{N}'-]+)/giu, "$2")
      .replace(/([\u4e00-\u9fff]{1,2})\s*[，,、]\s*(?:不对|不是|我是说|应该是)\s*[，,、]?\s*([\u4e00-\u9fff]{1,2})/g, "$2")
      .replace(/\b(?:um+|uh+|er+|ah+|hmm+)\b[,\s]*/gi, " ")
      .replace(/[ \t]{2,}/g, " ")
      .trim();
  }
  if (Array.isArray(terms) && terms.length) {
    const sorted = [...new Set(terms.map((v) => String(v ?? "").trim()).filter(Boolean))].sort((a, b) => b.length - a.length);
    for (const term of sorted) {
      const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const ascii = /^[A-Za-z0-9]/.test(term) && /[A-Za-z0-9]$/.test(term);
      out = out.replace(new RegExp(ascii ? `\\b${escaped}\\b` : escaped, "gi"), term);
    }
  }
  return out;
}

// Native names, as the official list and macOS SpeechTranscriber show them.
export const DICTATION_LANGUAGES = Object.freeze([
  { value: "zh-CN", label: "中文（普通话）" },
  { value: "zh-TW", label: "中文（台灣）" },
  { value: "zh-HK", label: "粵語（香港）" },
  { value: "yue-CN", label: "粤语（中国大陆）" },
  { value: "en-US", label: "English (United States)" },
  { value: "en-GB", label: "English (United Kingdom)" },
  { value: "en-AU", label: "English (Australia)" },
  { value: "en-CA", label: "English (Canada)" },
  { value: "en-IN", label: "English (India)" },
  { value: "en-SG", label: "English (Singapore)" },
  { value: "ja-JP", label: "日本語" },
  { value: "ko-KR", label: "한국어" },
  { value: "fr-FR", label: "Français" },
  { value: "de-DE", label: "Deutsch" },
  { value: "es-ES", label: "Español" },
  { value: "es-419", label: "Español (Latinoamérica)" },
  { value: "pt-BR", label: "Português (Brasil)" },
  { value: "it-IT", label: "Italiano" },
  { value: "ru-RU", label: "Русский" },
  { value: "vi-VN", label: "Tiếng Việt" },
  { value: "th-TH", label: "ไทย" },
  { value: "id-ID", label: "Bahasa Indonesia" },
  { value: "hi-IN", label: "हिन्दी" },
]);

/** The recognizer locale for a pick: the pick itself, else (Auto) the app's UI language's closest entry. */
export function dictationLocale(pick, appLocale = "en-US") {
  if (typeof pick === "string" && DICTATION_LANGUAGES.some((entry) => entry.value === pick)) return pick;
  const app = typeof appLocale === "string" ? appLocale : "";
  if (/^zh(-Hans|-CN|$)/i.test(app)) return "zh-CN";
  if (/^zh-(Hant|TW)/i.test(app)) return "zh-TW";
  if (/^zh-HK/i.test(app)) return "zh-HK";
  if (/^yue/i.test(app)) return "yue-CN";
  const exact = DICTATION_LANGUAGES.find((entry) => entry.value.toLowerCase() === app.toLowerCase());
  if (exact) return exact.value;
  const language = app.split(/[-_]/)[0].toLowerCase();
  return DICTATION_LANGUAGES.find((entry) => entry.value.split("-")[0] === language)?.value ?? "en-US";
}

/** Languages written without spaces between words: a dictated run joins the text before it with no space. */
export const unspacedLocale = (locale) => /^(zh|ja|ko|yue|th)\b/i.test(String(locale ?? ""));

// Official Claude Desktop c6cf8f08a `g2()` script-aware boundary spacing for mixed CJK + Latin dictation.
const UNSPACED_SCRIPT_RE = /[\u0e00-\u0eff\u1000-\u109f\u1780-\u17ff\u3040-\u312f\u3190-\u9fff\uf900-\ufaff\u{20000}-\u{3ffff}\u3000-\u303f\uff00-\uffef]/u;
const WS_BOUNDARY_RE = /[\t-\r \u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000]/;
const LEADING_PUNCT_RE = /^[.,!?;:\u060c\u061b\u061f\u06d4]+/;

function lastCodeChar(str) {
  return str.slice((str.codePointAt(str.length - 2) ?? 0) > 65535 ? -2 : -1);
}

function firstCodeChar(str) {
  return str.slice(0, (str.codePointAt(0) ?? 0) > 65535 ? 2 : 1);
}

function startsWithStandalonePunct(right) {
  const len = LEADING_PUNCT_RE.exec(right)?.[0].length ?? 0;
  return len > 0 && (len === right.length || WS_BOUNDARY_RE.test(right.charAt(len)));
}

/** True when `left` and `right` should be joined with a space (official `g2` rule). */
export function needsDictationSpace(left, right) {
  if (!left || !right) return false;
  const last = lastCodeChar(left);
  const first = firstCodeChar(right);
  if (WS_BOUNDARY_RE.test(last) || WS_BOUNDARY_RE.test(first)) return false;
  if (UNSPACED_SCRIPT_RE.test(last) || UNSPACED_SCRIPT_RE.test(first)) return false;
  if (startsWithStandalonePunct(right)) return false;
  if (/[0-9]$/.test(left) && /^[.,;:][0-9]/.test(right)) return false;
  return true;
}

/** Join two dictated segments with script-aware spacing (mixed Chinese + English works naturally). */
export function joinDictationText(left, right) {
  if (!left) return right || "";
  if (!right) return left;
  return needsDictationSpace(left, right) ? `${left} ${right}` : left + right;
}

/** Saved preferences: { language: locale | null (Auto), deviceUid: string | null (system default), holdToRecord }. */
export function readDictationPrefs(storage) {
  let raw = null;
  try { raw = JSON.parse(storage?.getItem?.(DICTATION_PREFS_KEY) ?? "null"); } catch {}
  const language = typeof raw?.language === "string" && DICTATION_LANGUAGES.some((entry) => entry.value === raw.language) ? raw.language : null;
  const deviceUid = typeof raw?.deviceUid === "string" && raw.deviceUid ? raw.deviceUid : null;
  return { language, deviceUid, holdToRecord: raw?.holdToRecord !== false };
}
export function writeDictationPrefs(storage, prefs) {
  try { storage?.setItem?.(DICTATION_PREFS_KEY, JSON.stringify({ language: prefs.language ?? null, deviceUid: prefs.deviceUid ?? null, holdToRecord: prefs.holdToRecord !== false })); } catch {}
}

/** The Language submenu's hint: the picked language's label, or Auto. */
export const languageHint = (pick) => DICTATION_LANGUAGES.find((entry) => entry.value === pick)?.label ?? t("Auto");

// Refusals that a click cannot fix (the build or the Mac lacks something): the button is disabled with this reason
// (official `dictationDisabledReason`). Everything else is tried on click and explained in the guidance popover.
const DISABLING = new Set(["no_microphone_usage_description", "no_speech_usage_description", "native_unavailable", "unsupported_platform", "no_recognizer"]);
export const disablesDictation = (reason) => DISABLING.has(reason);

/**
 * marlin-chin fix2: shared-9 t_'s stableDictationAvailable for the host. Official reads it from shared-36 yM → gM
 * (`Mr()?.dictationAvailable === !0`, the desktop build's dictation capability), not from a mic permission, so a build or
 * Mac that cannot dictate (the DISABLING reasons) answers false and n_ renders nothing; a denied permission still shows the
 * button (its click opens the guidance popover). `dictation` is use-composer-dictation.js's result.
 */
export const stableDictationAvailable = (dictation) => !!dictation?.shown && !dictation.disabledReason;

export function disabledReasonText(reason) {
  switch (reason) {
    case "no_microphone_usage_description":
    case "no_speech_usage_description": return t("Dictation isn’t available in this build of the app");
    case "unsupported_platform": return t("Dictation needs macOS");
    case "no_recognizer": return t("Speech recognition isn’t available on this Mac");
    default: return t("Dictation isn’t available");
  }
}

/**
 * The mic-guidance popover for a refusal: { title, body, settings: 'microphone' | 'speech' | null } (dL: the Open System
 * Settings button only where System Settings fixes it). Unknown codes read as "couldn't start".
 */
export function guidanceFor(reason, { languageLabel } = {}) {
  switch (reason) {
    case "microphone_denied":
      return { title: t("Microphone access is blocked"), body: t("To use dictation, open System Settings, go to Privacy and Security, select Microphone, and turn on OpenClaude Desktop."), settings: "microphone" };
    case "speech_recognition_denied":
      return { title: t("Speech recognition is blocked"), body: t("To use dictation, open System Settings, go to Privacy and Security, select Speech Recognition, and turn on OpenClaude Desktop."), settings: "speech" };
    case "dictation_disabled":
      return { title: t("Turn on Dictation in System Settings"), body: t("macOS recognizes speech on this Mac only while its own Dictation is on. Open System Settings, go to Keyboard, and turn on Dictation."), settings: "dictation" };
    case "no_input_device":
    case "no_microphone":
      return { title: t("No microphone found"), body: t("Connect a microphone, then try again."), settings: null };
    case "microphone_busy":
    case "engine_failed":
    case "no_input_format":
      return { title: t("Your microphone isn’t available"), body: t("Another app or a system setting may be blocking it. Close other apps that use the microphone, then try again in a few seconds."), settings: null };
    case "no_on_device_recognition":
      return { title: t("{language} isn’t available for dictation", { language: languageLabel ?? t("This language") }),
        body: t("This Mac has no on-device speech model for it. Add the language in System Settings › Keyboard › Dictation, or pick another language."), settings: null };
    case "silence_timeout":
      return { title: t("Dictation stopped"), body: t("Dictation stopped because it heard no words for 1 minute."), settings: null };
    default:
      return { title: t("Dictation couldn’t start"), body: t("It failed several times in a row. Wait a moment, then try again."), settings: null };
  }
}

/**
 * The button's accessible label and tooltip (web live 2026-12-22 c47a58ae1 J; was: 4.16336.0 mS `U`). In the Code card the
 * idle label is always "Dictate" (`inCard`); the chin's says how Hold to record starts.
 */
export function dictationButtonLabel({ status, holdToRecord, inCard = false }) {
  if (status === "finishing") return t("Finishing dictation…");
  if (status === "recording" || status === "connecting") return t("Stop dictation");
  if (holdToRecord && !inCard) return t("Press and hold to record");
  return t("Dictate");
}

/** The microphone group's rows: named devices only (mS Pe drops an unnamed 'default'), the system default first checked. */
export function microphoneRows(devices, pickedUid) {
  const rows = (Array.isArray(devices) ? devices : []).filter((device) => typeof device?.uid === "string" && device.uid && (device.name || device.uid !== "default"));
  const checked = rows.some((row) => row.uid === pickedUid) ? pickedUid : rows[0]?.uid ?? null;
  return rows.map((row) => ({ uid: row.uid, label: row.name || row.uid, checked: row.uid === checked }));
}

// ---- The dictation waveform (web live 2026-12-22: ce1d55484 getLevel, c70588cbb Waveform). Lengths in CSS px. ----
export const WAVE_SAMPLE_MS = 80;
export const WAVE_PITCH = 7;
export const WAVE_BAR_WIDTH = 2;
export const WAVE_FADE = 21;
export const WAVE_HEIGHT = 20;
// Reduced motion: every bar holds this level while the microphone hears something, for at least WAVE_HOLD_MS a side.
export const WAVE_REDUCED_LEVEL = 0.4;
export const WAVE_HOLD_MS = 500;

/**
 * The microphone's RMS behind a native `level` (Dictation.swift: level = clamp((20·log10(rms) + 50) / 50)): the official
 * bars are drawn from the raw RMS, the host's bridge carries the decibel scale.
 */
export function rmsFromLevel(level) {
  const value = Math.max(0, Math.min(1, Number(level) || 0));
  return value === 0 ? 0 : 10 ** ((value * 50 - 50) / 20);
}

/** ce1d55484 getLevel: a bar's height (0..1) for an RMS, with the room's noise floor taken off. */
export const waveLevel = (rms) => Math.min(1, Math.sqrt(Math.max(0, rms - 0.015) / 0.985) * 2.2);

/** c70588cbb: the samples kept for a line `width` wide. */
export const waveCapacity = (width) => Math.max(1, Math.floor(width / WAVE_PITCH));

/**
 * c70588cbb y: the bars of one frame, oldest first, `offset` px into the scroll: [{ x, height }]. Every bar is at least 2px
 * high before the fade; within WAVE_FADE px of either end it shrinks along a quarter circle.
 */
export function waveBars(levels, { width, height = WAVE_HEIGHT, offset = 0 }) {
  const right = width - 5 - WAVE_BAR_WIDTH - offset;
  return levels.map((level, index) => {
    const x = right - (levels.length - 1 - index) * WAVE_PITCH;
    const edge = Math.min(x, width - (x + WAVE_BAR_WIDTH));
    const inset = edge >= WAVE_FADE ? 0 : 1 - Math.max(0, edge) / WAVE_FADE;
    const scale = Math.sqrt(Math.max(0, 1 - inset * inset));
    return { x, height: Math.max(2, (2 + (height - 2) * level) * scale) };
  });
}
