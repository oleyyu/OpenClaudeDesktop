#!/usr/bin/env node
// Writes src/live-482626-tokens.css: the design tokens whose computed value differs between the sheets this app loads
// (6.28899.6 + data-cds-fizzy-lake="color panels type") and the live claude.ai build 482626c0a9. Live folded the
// fizzy-lake values into the unthemed default and changed the ones listed below; every value is read from the pinned
// snapshot, none is typed here. Chat and Cowork only: every rule is scoped to a window whose main tile shows one of the
// two (user decision 2026-12-24: the Code interface keeps its own look), so Code reads the sheets in index.html unchanged.
//   node scripts/extract-live-482626-tokens.mjs            regenerate
//   node scripts/extract-live-482626-tokens.mjs --check    fail when the file is stale
// Measured with analysis/code-live-482626-20261224/tokens (computed values in both modes).
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

const ROOT = path.resolve(import.meta.dirname, '../..');
const SHEET = 'reference/snapshots/claude-web-live-20261219/v2/assets/v1/c6a992d55-4tbbpOsf.css';
const OUT = path.join(ROOT, 'app/src/live-482626-tokens.css');
const css = fs.readFileSync(path.join(ROOT, SHEET), 'utf8');
const fail = message => { throw new Error(`extract-live-482626-tokens: ${message}`); };

// --- a small rule walker (strings, comments and escapes aware) ---------------------------------------------------
function walk(text, visit, context = []) {
  let i = 0;
  while (i < text.length) {
    let j = i, quote = null;
    for (; j < text.length; j++) {
      const c = text[j];
      if (c === '\\') { j++; continue; }
      if (quote) { if (c === quote) quote = null; continue; }
      if (c === '"' || c === "'") { quote = c; continue; }
      if (c === '/' && text[j + 1] === '*') { j = text.indexOf('*/', j) + 1; continue; }
      if (c === ';' || c === '{') break;
    }
    if (j >= text.length) return;
    if (text[j] === ';') { i = j + 1; continue; }
    const prelude = text.slice(i, j).replace(/\/\*[\s\S]*?\*\//g, '').trim();
    let k = j + 1, depth = 1;
    quote = null;
    for (; k < text.length && depth; k++) {
      const c = text[k];
      if (c === '\\') { k++; continue; }
      if (quote) { if (c === quote) quote = null; continue; }
      if (c === '"' || c === "'") quote = c;
      else if (c === '{') depth++;
      else if (c === '}') depth--;
    }
    const body = text.slice(j + 1, k - 1);
    if (/^@(media|layer|supports|container)/.test(prelude)) walk(body, visit, [...context, prelude]);
    else visit(prelude, body, context);
    i = k;
  }
}
const declarations = body => {
  const out = new Map();
  let depth = 0, current = '';
  for (const c of body + ';') {
    if (c === '(') depth++;
    if (c === ')') depth--;
    if (c === ';' && !depth) {
      const colon = current.indexOf(':');
      if (colon > 0) out.set(current.slice(0, colon).trim(), current.slice(colon + 1).trim());
      current = '';
    } else current += c;
  }
  return out;
};

// --- live contexts -----------------------------------------------------------------------------------------------
// U: the live exclusion of explicitly themed subtrees. (0,1,0), the same weight as the app's
// `:is([data-cds-fizzy-lake~=color],…):not(:where(…))`, so these rules win by order only and html[data-custom-theme]
// (src/theme-custom-model.mjs, up to (0,5,1)) keeps winning.
const U = ':not(:is([data-cds-theme],[data-cds-theme] *):where(:not([data-cds-unthemed],[data-cds-unthemed] *)))';
const MORE = ':where([data-cds-contrast=more],[data-cds-contrast=more] *)';
const light = x => `.cds-root${x}`;
const dark = x => `[data-mode=dark] .cds-root${x}:not([data-mode=light]):not([data-mode=system]),.cds-root${x}[data-mode=dark]`;
const system = x => `[data-mode=system] .cds-root${x}:not([data-mode=light]):not([data-mode=dark]),.cds-root${x}[data-mode=system],.cds-root${x}:not([data-mode]):not([data-mode] *)`;
const scope = x => `.cds-dark-scope${x}[data-mode=dark]`;
const SCREEN = '@media screen', SYSTEM = '@media screen and (prefers-color-scheme:dark)', P = '(prefers-contrast:more)';
const MODES = [['light', null, light], ['dark', SCREEN, dark], ['system', SYSTEM, system], ['scope', SCREEN, scope]];
const withContrast = media => media ? `${media} and ${P}` : `@media ${P}`;

const live = new Map(); // `${media}|${selector}` -> declarations
walk(css, (selector, body, context) => {
  if (context.some(c => /^@layer/.test(c))) return;
  const key = `${context.join('|') || ''}|${selector}`;
  const merged = live.get(key) ?? new Map();
  for (const [prop, value] of declarations(body)) merged.set(prop, value);
  live.set(key, merged);
});
const read = (media, selector) => live.get(`${media ?? ''}|${selector}`) ?? new Map();
for (const [name, media, shape] of MODES) {
  if (!read(media, shape('')).size) fail(`live rule for ${name} not found`);
  if (!read(media, shape(U)).size) fail(`live unthemed rule for ${name} not found`);
}

// Tokens that differ by computed value (plus the two *--mix parts the color-mix() consumers read).
const TOKENS = ['--cds-text-muted', '--cds-text-placeholder', '--cds-text-danger',
  '--cds-fill-card', '--cds-fill-card--mix', '--cds-fill-card-hover', '--cds-fill-field', '--cds-fill-field-ring', '--cds-fill-field-hover-ring',
  '--cds-fill-accent-hover', '--cds-fill-danger-hover', '--cds-fill-pro-hover', '--cds-fill-success-hover', '--cds-fill-warning-hover',
  '--cds-segmented-control-track', '--cds-segmented-control-thumb', '--cds-switch-track', '--cds-switch-track-hover',
  '--cds-wash-ink', '--cds-surface-sidebar', '--cds-text-diff-added', '--cds-ease-fade', '--cds-link-line'];

// The host's surface mark (src/main.jsx `source-chat-tile-content` data-surface={mode}); zero specificity, and on <html>
// so menus and dialogs portalled to body follow the surface under them.
const SURFACE = 'html:has(.source-chat-tile-content:is([data-surface=chat],[data-surface=cowork]))';
const onSurface = selector => {
  const parts = [];
  let depth = 0, start = 0;
  for (let i = 0; i <= selector.length; i++) {
    const c = selector[i];
    if (c === '(' || c === '[') depth++;
    else if (c === ')' || c === ']') depth--;
    else if (i === selector.length || (c === ',' && !depth)) { parts.push(selector.slice(start, i)); start = i + 1; }
  }
  return parts.map(part => `${part}:where(${SURFACE},${SURFACE} *)`).join(',\n');
};

const blocks = [];
const emit = (media, unscoped, values) => {
  if (!values.length) return;
  const selector = onSurface(unscoped);
  const rule = `${selector} {\n${values.map(([prop, value]) => `  ${prop}: ${value};`).join('\n')}\n}`;
  blocks.push(media ? `${media} {\n${rule.replace(/^/gm, '  ')}\n}` : rule);
};
// Plain contrast: live's own cascade (themed-agnostic rule, then the unthemed overlay), flattened onto the overlay
// selector so the app's fizzy-lake rule of the same weight is answered in every mode.
const plain = new Map();
for (const [name, media, shape] of MODES) {
  const inherited = name === 'light' ? new Map() : plain.get('light');
  const values = new Map();
  for (const token of TOKENS) {
    const value = read(media, shape(U)).get(token) ?? read(media, shape('')).get(token) ?? inherited.get(token);
    if (value === undefined) { if (name === 'light') fail(`${token} is not defined by the live sheet`); continue; }
    values.set(token, value);
  }
  plain.set(name, values);
  emit(media, shape(U), [...values]);
}
// More contrast (the media feature and the [data-cds-contrast=more] switch): live's overlay value, else its plain one.
for (const [viaMedia, suffix] of [[true, U], [false, U + MORE]]) {
  const lightMore = new Map();
  for (const [name, media, shape] of MODES) {
    const at = viaMedia ? withContrast(media) : media, own = read(at, shape(suffix));
    if (!own.size) fail(`live more-contrast rule for ${name} not found`);
    const values = [];
    for (const token of TOKENS) {
      const overlay = own.get(token);
      if (name === 'light' && overlay !== undefined) lightMore.set(token, overlay);
      const lifted = name !== 'light' && lightMore.has(token) && !read(media, shape(U)).has(token) && !read(media, shape('')).has(token) ? lightMore.get(token) : undefined;
      const value = overlay ?? lifted;
      if (value !== undefined) values.push([token, value]);
    }
    emit(at, shape(suffix), values);
  }
}

// Role steps live defines once on the root (nested roots inherit them, so a custom accent set inline on <html> still wins).
const ROLE = ['--cds-role-accent-fill-hover', '--cds-role-pro-fill-hover', '--cds-role-success-fill-hover', '--cds-role-success-on', '--cds-role-warning-fill-hover', '--cds-role-warning-on'];
const DANGER = ['--cds-role-danger-fill', '--cds-role-danger-fill-hover'];
const APP_ROOT = '[data-cds-fizzy-lake~=color]:not(:where([data-cds-theme],[data-cds-theme] *):where(:not([data-cds-unthemed],[data-cds-unthemed] *)))';
const find = (tokens, test) => {
  const hits = [...live].filter(([key, values]) => tokens.every(token => values.has(token)) && test(key));
  if (hits.length !== 1) fail(`${tokens[0]}: expected one live rule, found ${hits.length}`);
  return tokens.map(token => [token, hits[0][1].get(token)]);
};
const roleLight = find(ROLE, key => key.startsWith('|:where(:root)'));
const dangerLight = find(DANGER, key => key.startsWith('|:where(:root)'));
const dangerDark = find(DANGER, key => key.startsWith('@media screen|@supports not') && key.includes('[data-mode=dark] .cds-root'));
emit(null, APP_ROOT, [...roleLight, ...dangerLight]);
emit(SCREEN, `${APP_ROOT}[data-mode=dark],.cds-dark-scope${U}[data-mode=dark]`, dangerDark);
emit(SYSTEM, `${APP_ROOT}[data-mode=system]`, dangerDark);

// The small control step: live [data-size=sm] rounds by .5rem (was .4375rem); cds-core 4.16 writes it as data-step=3.
const small = live.get('|[data-size=sm]:is(*,._)')?.get('--cds-radius') ?? fail('live [data-size=sm] --cds-radius not found');
emit(null, '.cds-root [data-step="3"],.cds-root [data-size=sm]', [['--cds-radius', small]]);

const banner = `/* GENERATED by scripts/extract-live-482626-tokens.mjs — do not edit.
   Live claude.ai build 482626c0a9 design tokens that differ from the sheets in index.html. Chat and Cowork only.
   Source: ${SHEET}
   sha256: ${createHash('sha256').update(css).digest('hex')} */
`;
const output = `${banner}\n${blocks.join('\n')}\n`;
if (process.argv.includes('--check')) {
  if (!fs.existsSync(OUT) || fs.readFileSync(OUT, 'utf8') !== output) fail(`${path.relative(ROOT, OUT)} is stale; run without --check`);
  console.log(`live-482626-tokens.css up to date (${TOKENS.length + ROLE.length + DANGER.length + 1} tokens)`);
} else {
  fs.writeFileSync(OUT, output);
  console.log(`wrote ${path.relative(ROOT, OUT)} (${output.length} bytes)`);
}
