// Dictation text post-processing (official Claude Desktop 19.39161.1 sableOtterCleanUpDictation + sableOtterTerms).
// Pure module: no Electron, no native calls. Applies custom vocabulary terms and optional deterministic cleanup
// (English/Chinese filler words, immediate self-corrections like "green, no, yellow" → "yellow" / "周二，不对，周三" → "周三",
// duplicate consecutive words, and spacing/punctuation normalization).
"use strict";

const ENGLISH_FILLERS_RE = /\b(?:um+|uh+|er+|ah+|hmm+|you know|like,\s*)\b[,\s]*/gi;
const CJK_FILLERS_RE = /(?:^|(?<=[，。！？、\s]))(?:嗯+|呃+|额+|那个+|就是说)[，、\s]*/g;
const SELF_CORRECTION_EN_RE = /\b([\p{L}\p{N}'-]+)\s*[,，]\s*(?:no|wait|sorry|i mean|actually)\s*[,，]?\s*([\p{L}\p{N}'-]+)/giu;
const SELF_CORRECTION_ZH_RE = /([\u4e00-\u9fff]{1,2})\s*[，,、]\s*(?:不对|不是|我是说|应该是)\s*[，,、]?\s*([\u4e00-\u9fff]{1,2})/g;
const DUPLICATE_WORD_RE = /\b([A-Za-z]{2,})\s+\1\b/gi;

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Apply custom vocabulary (`sableOtterTerms`): replaces case-insensitive whole-word matches
 * for ASCII terms and exact/case-insensitive matches for multi-word or CJK terms.
 */
function applyCustomTerms(text, terms) {
  if (typeof text !== "string" || !text || !Array.isArray(terms) || terms.length === 0) return text;
  let result = text;
  const sorted = [...new Set(terms.map((t) => (typeof t === "string" ? t.trim() : "")).filter(Boolean))]
    .sort((a, b) => b.length - a.length);
  for (const term of sorted) {
    const escaped = escapeRegex(term);
    const asciiWord = /^[A-Za-z0-9]/.test(term) && /[A-Za-z0-9]$/.test(term);
    const re = new RegExp(asciiWord ? `\\b${escaped}\\b` : escaped, "gi");
    result = result.replace(re, term);
  }
  return result;
}

/**
 * Clean up dictated speech:
 * - Drops filler words ("um", "uh", "嗯", "呃")
 * - Resolves short self-corrections ("green, no, yellow" → "yellow", "周二，不对，周三" → "周三")
 *   while preserving intentional contrasts ("Friday, not Saturday")
 * - Collapses accidental doubled words and redundant whitespace
 * - Applies custom vocabulary terms
 */
function cleanDictationText(raw, { cleanUp = true, terms = [] } = {}) {
  if (typeof raw !== "string") return "";
  let text = raw.trim();
  if (!text) return "";
  if (cleanUp) {
    text = text.replace(CJK_FILLERS_RE, "");
    text = text.replace(SELF_CORRECTION_EN_RE, "$2");
    text = text.replace(SELF_CORRECTION_ZH_RE, "$2");
    text = text.replace(ENGLISH_FILLERS_RE, " ");
    text = text.replace(DUPLICATE_WORD_RE, "$1");
    text = text.replace(/[ \t]{2,}/g, " ").replace(/\s+([,.;:!?])/g, "$1").trim();
    if (/^[a-z]/.test(text)) text = text[0].toUpperCase() + text.slice(1);
  }
  text = applyCustomTerms(text, terms);
  return text.trim();
}

module.exports = { cleanDictationText, applyCustomTerms };
