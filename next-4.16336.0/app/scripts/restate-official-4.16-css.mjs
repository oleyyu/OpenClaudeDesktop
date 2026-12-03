// Host restatement of the 4.16336.0 entry-sheet rules OpenClaude still depends on after the design pin moved to 6.28899.6
// (foundation step F1, analysis/claude-6.28899.6-1to1-20261130/foundation). Precedent: src/source-epitaxy-card-outline.css.
//
// The entry sheets index.html links moved from 4.16336.0 (shared-frame-BRemtw6F / shared-styles-C9nbzN1z /
// c6a992d55-_JRfOmTh) to 6.28899.6 (current-design-assets.mjs). Most generated regions are still 4.16336.0 (or 3.6556.2)
// slices, and the host was written against 4.16336.0, so this generator carries over, verbatim and with their at-rule /
// @layer wrappers, only:
//   1. class rules: every 4.16336.0 entry-sheet rule whose subject (prepare-style-compatibility subjectClasses) is a class
//      6.28899.6 no longer defines and a src module still names (exact class token; hits whose region is already on
//      6.28899.6 do not count). 6.28899.6 has one density scale (4.16336.0's comfortable values) and no [data-density]
//      rules: a `comfortable:` variant is restated unconditionally (its :where([data-density=comfortable],…) condition
//      removed), a `compact:` variant is dropped (listed in the manifest);
//   2. tokens: custom properties declared by a 4.16336.0 entry sheet that no 6.28899.6 design sheet declares, when src,
//      a shipped earlier-version sheet or a restated rule names them (closure), each declaration in its own context
//      (density contexts as in 1);
//   3. keyframes the restated rules animate with that 6.28899.6 dropped;
//   4. data-step: the 4.16336.0 cds-core (still the CDS graph, see foundation notes F3) writes data-step="1".."5" where
//      6.28899.6 writes data-size=xxs|xs|sm|base|lg. 6.28899.6's own `.cds-root [data-size=…]` declarations
//      (c6a992d55-8S23x7Br.css) are restated under the matching [data-step] selector — a port of the 6.28899.6 values,
//      not the 4.16336.0 ones;
//   5. data-chat-text-size: the 4.16336.0 rules for OpenClaude's own chat text size setting (6.28899.6 dropped the
//      attribute; see foundation notes F6), verbatim;
//   6. the Anthropicons glyphs CaretRightFilled / CaretDownFilled (U+F010-F011) 6.28899.6 dropped from its icon map while
//      4.16336.0 regions still render them: a same-family @font-face limited to that range on the 4.16336.0 icon font.
// Each rule carries a comment naming its source sheet and the owners that still hold it (region / host file): the rule
// can go once those owners are regenerated on 6.28899.6 or rewritten. Output:
//   public/assets/official-4.16-restated.css (linked from index.html after the official sheets and before
//   legacy-utilities.css), public/official-4.16-restated.json (manifest, per-block owners) and the 4.16336.0 icon font in
//   public/assets/v1. `node scripts/restate-official-4.16-css.mjs [--check]`. prepare-ui.mjs runs it after copying the
//   design assets; prepare-style-compatibility.mjs treats the classes and tokens it covers as present.
import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import postcss from 'postcss';
import {designVersion, designSnapshot, designEntryStylesheets, designGlobalStylesheets, designPriorVersion, designPriorSnapshot,
  priorRegionStylesheets, legacyRegionStylesheets, designLegacySnapshot} from './current-design-assets.mjs';
import {buildClassIndex, subjectClasses, selectorClasses, generatedOwners} from './prepare-style-compatibility.mjs';

const root = path.resolve(import.meta.dirname, '..');
const sha = text => createHash('sha256').update(text).digest('hex');
export const OUTPUT_CSS = 'assets/official-4.16-restated.css';
export const OUTPUT_MANIFEST = 'official-4.16-restated.json';
// The 4.16336.0 entry sheets (its official ion-dist/index.html, in order).
export const PRIOR_ENTRY_SHEETS = Object.freeze(['shared-frame-BRemtw6F.css', 'shared-styles-C9nbzN1z.css', 'c6a992d55-_JRfOmTh.css']);
export const PRIOR_ICON_FONT = 'c0f671921-DhLyA8zC.woff2';
// The two glyphs 6.28899.6 dropped (icon-diff.json: CaretDownFilled / CaretRightFilled; no other code point moved).
export const RESTATED_GLYPHS = Object.freeze({CaretDownFilled: 0xf010, CaretRightFilled: 0xf011});
const STEP_TO_SIZE = Object.freeze({1: 'xxs', 2: 'xs', 3: 'sm', 4: 'base', 5: 'lg'});
const SOURCE_FILE = /\.(?:js|jsx|mjs|css)$/;
const DENSITY_WHERE = ':where([data-density=comfortable],[data-density=comfortable] *)';

// 6.28899.6 has one density scale: a comfortable condition always holds, a compact one never does.
function densityFree(selector) {
  const out = selector.split(DENSITY_WHERE).join('').replaceAll('[data-density=comfortable]', '');
  if (/data-density/.test(out)) return null;
  if (/:(?:where|is)\(\s*\)/.test(out)) throw Error(`Density condition left an empty pseudo-class: ${selector}`);
  return out;
}
function wrappersOf(node) {
  const out = [];
  for (let p = node.parent; p && p.type !== 'root'; p = p.parent) out.unshift(p);
  return out;
}
// The at-rule (and parent-rule) headers around a node, as source text, so the fragment keeps its exact context.
function wrap(text, node, body) {
  let fragment = body;
  for (const parent of wrappersOf(node).toReversed()) {
    const from = parent.source.start.offset;
    fragment = text.slice(from, text.indexOf('{', from) + 1) + fragment + '}';
  }
  return fragment;
}
const contextKey = node => wrappersOf(node).map(p => p.type === 'atrule' ? `@${p.name} ${p.params}` : p.selector).join(' > ');
const tokenRef = name => new RegExp(name.replace(/[-]/g, '\\-') + '(?![\\w-])');

async function readSheet(snapshot, name) {
  const text = await fs.readFile(path.join(root, '../reference', snapshot, 'ion-dist/assets/v1', name), 'utf8');
  return {name, snapshot, source: snapshot + '/ion-dist/assets/v1/' + name, text, sha256: sha(text), ast: postcss.parse(text)};
}

export async function restateOfficialCss({check = false, dryRun = false} = {}) {
  if (designVersion !== '6.28899.6' || designPriorVersion !== '4.16336.0') throw Error('restate-official-4.16-css: written for 4.16336.0 -> 6.28899.6');
  const prior = await Promise.all(PRIOR_ENTRY_SHEETS.map(name => readSheet(designPriorSnapshot, name)));
  const current = await Promise.all([...designEntryStylesheets, ...designGlobalStylesheets].map(name => readSheet(designSnapshot, name)));
  const currentClasses = new Set(), currentVariables = new Set(), currentKeyframes = new Set();
  for (const sheet of current) {
    sheet.ast.walkRules(rule => selectorClasses(rule.selector).forEach(c => currentClasses.add(c)));
    sheet.ast.walkDecls(d => { if (d.prop.startsWith('--')) currentVariables.add(d.prop); });
    sheet.ast.walkAtRules(/keyframes$/, r => currentKeyframes.add(r.params));
  }
  // Class tokens of every src module, with the version of the region holding them (host: null).
  const sources = [];
  for (const file of (await fs.readdir(path.join(root, 'src'), {recursive: true})).map(f => f.split(path.sep).join('/')).sort()) {
    if (!SOURCE_FILE.test(file)) continue;
    sources.push({file: 'src/' + file, text: await fs.readFile(path.join(root, 'src', file), 'utf8')});
  }
  const {index} = buildClassIndex(sources);
  const owners = await generatedOwners();
  const ownerOf = file => {
    const area = file.match(/^src\/generated\/([^/]+)\/(.+)$/);
    if (!area) return {owner: 'host:' + file, version: null};
    const o = owners.get(area[1]);
    return {owner: area[1], version: o ? o.files.get(area[2]) ?? o.version : null};
  };
  // Owners (regions not yet on 6.28899.6, host files) naming a class.
  const holders = name => [...new Set([...(index.get(name)?.keys() ?? [])].map(ownerOf).filter(o => o.version !== designVersion).map(o => o.owner))].sort();
  const blocks = {classRules: [], tokens: [], keyframes: [], dataStep: [], chatTextSize: [], glyphs: []};
  const droppedCompact = new Map();
  const fragments = [];

  // 1. class rules
  for (const sheet of prior) {
    sheet.ast.walkRules(rule => {
      if (rule.parent?.type === 'atrule' && /keyframes$/.test(rule.parent.name)) return;
      if (wrappersOf(rule).some(p => p.type === 'rule')) return; // nested bodies travel with their owner
      const subject = [...new Set(subjectClasses(rule.selector))].filter(c => !currentClasses.has(c));
      const held = subject.map(c => [c, holders(c)]).filter(([, h]) => h.length);
      if (!held.length) return;
      if (held.every(([c]) => c.startsWith('compact:'))) { for (const [c, h] of held) droppedCompact.set(c, h); return; }
      const raw = sheet.text.slice(rule.source.start.offset, rule.source.end.offset);
      let body = raw;
      if (/data-density/.test(rule.selector)) {
        const kept = rule.selectors.map(densityFree).filter(Boolean);
        if (!kept.length) { for (const [c, h] of held) droppedCompact.set(c, h); return; }
        body = kept.join(',') + raw.slice(raw.indexOf('{'));
      }
      const fragment = wrap(sheet.text, rule, body);
      const owner = [...new Set(held.flatMap(([, h]) => h))].sort();
      blocks.classRules.push({source: sheet.name, selector: rule.selector, context: contextKey(rule), classes: held.map(([c]) => c),
        owners: owner, densityStripped: body !== raw, start: rule.source.start.offset, sha256: sha(raw)});
      fragments.push({block: 'classRules', comment: `${sheet.name} | ${held.map(([c]) => c).join(' ')} | held by ${owner.join(', ')}`, css: fragment});
    });
  }

  // 5. data-chat-text-size (OpenClaude's own setting; verbatim 4.16336.0 rules)
  for (const sheet of prior) sheet.ast.walkRules(rule => {
    if (!/data-chat-text-size/.test(rule.selector) || wrappersOf(rule).some(p => p.type === 'rule')) return;
    const raw = sheet.text.slice(rule.source.start.offset, rule.source.end.offset);
    blocks.chatTextSize.push({source: sheet.name, selector: rule.selector, context: contextKey(rule), start: rule.source.start.offset, sha256: sha(raw)});
    fragments.push({block: 'chatTextSize', comment: `${sheet.name} | data-chat-text-size (OpenClaude chat text size setting; 6.28899.6 has no such attribute)`,
      css: wrap(sheet.text, rule, raw)});
  });

  // 4. data-step: 6.28899.6's [data-size] scale under the 4.16336.0 attribute.
  for (const sheet of current) sheet.ast.walkRules(rule => {
    const m = /^\.cds-root \[data-size=(xxs|xs|sm|base|lg)\]$/.exec(rule.selector);
    if (!m) return;
    const step = Object.keys(STEP_TO_SIZE).find(k => STEP_TO_SIZE[k] === m[1]);
    const raw = sheet.text.slice(rule.source.start.offset, rule.source.end.offset);
    const body = `.cds-root [data-step="${step}"]` + raw.slice(raw.indexOf('{'));
    blocks.dataStep.push({source: sheet.name, selector: rule.selector, restatedAs: `.cds-root [data-step="${step}"]`, context: contextKey(rule),
      start: rule.source.start.offset, sha256: sha(raw), owners: ['cds-core'], note: '4.16336.0 cds-core CdsButton/CdsBanner/… write data-step; 6.28899.6 #Cm/#PO write data-size'});
    fragments.push({block: 'dataStep', comment: `${sheet.name} ${rule.selector} | as data-step="${step}" for the 4.16336.0 cds-core`, css: wrap(sheet.text, rule, body)});
  });

  // 3. keyframes the restated rules use
  const priorKeyframes = new Map();
  for (const sheet of prior) sheet.ast.walkAtRules(/keyframes$/, r => { if (!priorKeyframes.has(r.params)) priorKeyframes.set(r.params, {sheet, r}); });
  const used = fragments.map(f => f.css).join('\n');
  for (const [name, {sheet, r}] of priorKeyframes) {
    if (currentKeyframes.has(name) || !new RegExp(`(?:animation(?:-name)?:[^;}]*?)(?<![\\w-])${name.replace(/[-]/g, '\\-')}(?![\\w-])`).test(used)) continue;
    const raw = sheet.text.slice(r.source.start.offset, r.source.end.offset);
    blocks.keyframes.push({source: sheet.name, name, start: r.source.start.offset, sha256: sha(raw)});
    fragments.push({block: 'keyframes', comment: `${sheet.name} @keyframes ${name}`, css: wrap(sheet.text, r, raw)});
  }

  // 2. tokens (closure over src, the shipped earlier-version sheets and the fragments above)
  const shipped = [];
  for (const [name] of Object.entries(priorRegionStylesheets)) shipped.push((await readSheet(designPriorSnapshot, name)).text);
  for (const [name] of Object.entries(legacyRegionStylesheets)) shipped.push((await readSheet(designLegacySnapshot, name)).text);
  const declared = new Map(); // prop -> [{sheet, decl}]
  for (const sheet of prior) sheet.ast.walkDecls(decl => {
    if (!decl.prop.startsWith('--') || currentVariables.has(decl.prop) || decl.parent?.type !== 'rule') return;
    if (decl.parent.parent?.type === 'atrule' && /keyframes$/.test(decl.parent.parent.name)) return;
    if (!declared.has(decl.prop)) declared.set(decl.prop, []);
    declared.get(decl.prop).push({sheet, decl});
  });
  const haystack = [sources.map(s => s.text).join('\n'), shipped.join('\n'), used];
  const taken = new Set();
  for (let changed = true; changed;) {
    changed = false;
    for (const [prop, decls] of declared) {
      if (taken.has(prop) || !haystack.some(text => tokenRef(prop).test(text))) continue;
      taken.add(prop); changed = true;
      haystack.push(decls.map(d => d.decl.value).join('\n'));
    }
  }
  // One rule per declaring context, declarations in source order, only the restated properties.
  const tokenRules = new Map();
  for (const sheet of prior) sheet.ast.walkRules(rule => {
    const props = rule.nodes.filter(n => n.type === 'decl' && taken.has(n.prop));
    if (!props.length || (rule.parent?.type === 'atrule' && /keyframes$/.test(rule.parent.name))) return;
    // A utility that sets a token (`[--x:…]`) is a class rule: block 1 carries it when src names the class.
    if (wrappersOf(rule).some(p => p.type === 'atrule' && p.name === 'layer' && p.params === 'utilities')) return;
    const selectors = /data-density/.test(rule.selector) ? rule.selectors.map(densityFree).filter(Boolean) : rule.selectors;
    if (!selectors.length) return;
    const body = selectors.join(',') + '{' + props.map(d => sheet.text.slice(d.source.start.offset, d.source.end.offset).replace(/;$/, '')).join(';') + '}';
    const key = sheet.name + ' ' + contextKey(rule) + ' >> ' + selectors.join(',') + ' @' + rule.source.start.offset;
    tokenRules.set(key, {sheet, rule, body, props: props.map(d => d.prop)});
  });
  for (const {sheet, rule, body, props} of tokenRules.values()) {
    blocks.tokens.push({source: sheet.name, selector: rule.selector, context: contextKey(rule), properties: props, start: rule.source.start.offset,
      sha256: sha(sheet.text.slice(rule.source.start.offset, rule.source.end.offset))});
    fragments.push({block: 'tokens', comment: `${sheet.name} ${rule.selector.slice(0, 160)} | ${props.join(' ')}`, css: wrap(sheet.text, rule, body)});
  }

  // 6. the two dropped glyphs, from the 4.16336.0 icon font.
  let iconFace = null;
  prior[0].ast.walkAtRules('font-face', r => { if (!iconFace && r.nodes.some(d => d.prop === 'font-family' && /Anthropicons-Variable/.test(d.value))) iconFace = r; });
  if (!iconFace || !iconFace.toString().includes('/assets/v1/' + PRIOR_ICON_FONT)) throw Error('4.16336.0 Anthropicons-Variable @font-face changed');
  const faceRaw = prior[0].text.slice(iconFace.source.start.offset, iconFace.source.end.offset);
  const range = 'U+' + Object.values(RESTATED_GLYPHS).map(n => n.toString(16).toUpperCase()).join('-');
  const face = faceRaw.replace('/assets/v1/' + PRIOR_ICON_FONT, './v1/' + PRIOR_ICON_FONT).replace(/}$/, `;unicode-range:${range}}`);
  blocks.glyphs.push({source: prior[0].name, glyphs: RESTATED_GLYPHS, font: PRIOR_ICON_FONT, unicodeRange: range, sha256: sha(faceRaw),
    owners: ['frame-sidebar-nav', 'r3b-transcript-v4 (caret-override)', 'session-rail-kit-v4', 'code-current', 'cds-core (4.16336.0 CdsBanner)'],
    note: 'temporary: remove once the last region rendering CaretRightFilled / CaretDownFilled is regenerated on 6.28899.6'});
  fragments.push({block: 'glyphs', comment: `${prior[0].name} Anthropicons-Variable, limited to the glyphs 6.28899.6 dropped (temporary)`, css: face});

  const order = ['glyphs', 'tokens', 'keyframes', 'dataStep', 'classRules', 'chatTextSize'];
  const title = {glyphs: 'Anthropicons glyphs 6.28899.6 dropped', tokens: 'tokens 6.28899.6 dropped', keyframes: 'keyframes 6.28899.6 dropped',
    dataStep: '6.28899.6 [data-size] scale under the 4.16336.0 [data-step] attribute', classRules: 'classes 6.28899.6 dropped',
    chatTextSize: 'data-chat-text-size (OpenClaude setting)'};
  const comment = text => '/* ' + text.replaceAll('*/', '* /') + ' */';
  const css = comment('Generated by scripts/restate-official-4.16-css.mjs (foundation F1, 4.16336.0 -> 6.28899.6). Host restatement of 4.16336.0 entry-sheet rules that regions and host code not yet on 6.28899.6 still name; each rule names its source and holders. Not 6.28899.6 parity: remove a rule once its holders are on 6.28899.6.') + '\n'
    + order.map(block => fragments.filter(f => f.block === block).length
      ? comment(`== ${title[block]}`) + '\n' + fragments.filter(f => f.block === block).map(f => comment(f.comment) + '\n' + f.css).join('\n') : '').filter(Boolean).join('\n') + '\n';
  postcss.parse(css);
  const restatedClasses = [...new Set(blocks.classRules.flatMap(r => r.classes))].sort();
  const byOwner = {};
  for (const r of blocks.classRules) for (const o of r.owners) r.classes.forEach(c => (byOwner[o] ??= new Set()).add(c));
  const manifest = {
    generator: 'scripts/restate-official-4.16-css.mjs', designVersion, priorVersion: designPriorVersion,
    priorSheets: prior.map(s => ({source: s.source, sha256: s.sha256})), currentSheets: current.map(s => ({source: s.source, sha256: s.sha256})),
    output: OUTPUT_CSS, outputSha256: sha(css),
    counts: Object.fromEntries(order.map(b => [b, blocks[b].length])),
    restatedClasses, restatedTokens: [...taken].sort(),
    droppedCompact: [...droppedCompact].sort(([a], [b]) => a < b ? -1 : 1).map(([className, owner]) => ({className, owners: owner})),
    removeWhen: Object.fromEntries(Object.entries(byOwner).sort(([a], [b]) => a < b ? -1 : 1).map(([o, s]) => [o, [...s].sort()])),
    blocks,
  };
  if (dryRun) return {manifest, css};
  const font = await fs.readFile(path.join(root, '../reference', designPriorSnapshot, 'ion-dist/assets/v1', PRIOR_ICON_FONT));
  const outputs = [[OUTPUT_CSS, Buffer.from(css)], [OUTPUT_MANIFEST, Buffer.from(JSON.stringify(manifest, null, 2) + '\n')], ['assets/v1/' + PRIOR_ICON_FONT, font]];
  for (const [file, bytes] of outputs) {
    const dest = path.join(root, 'public', file);
    if (check) { const have = await fs.readFile(dest).catch(() => null); if (!have || !have.equals(bytes)) throw Error('Restated official CSS mismatch: public/' + file); }
    else { await fs.mkdir(path.dirname(dest), {recursive: true}); await fs.writeFile(dest, bytes); }
  }
  console.log(`${check ? 'Verified' : 'Prepared'} ${JSON.stringify(manifest.counts)} restated 4.16336.0 rules (${restatedClasses.length} classes, ${taken.size} tokens, ${manifest.droppedCompact.length} compact: dropped).`);
  return {manifest, css};
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.dirname, 'restate-official-4.16-css.mjs'))
  await restateOfficialCss({check: process.argv.includes('--check')});
