// Cited live-build ports (chat-cowork-live-482626-20261219): the same contract as official-6-ports.mjs, with the claude.ai live
// build 482626c0a9 (official-live-482626c0a9.mjs) as the citation source.
// An area whose cut reads cds-core keeps its generator and its cut version (cds-core stays on 4.16336.0, one CDS context, D1); a
// reviewed change the live build made to one of its declarations is reproduced on that cut as a runSlicer rewrite
// (scripts/extract-working-line.mjs cfg.rewrites: exact once in the cut's minified declaration, recorded in the manifest with its
// reason). Each port names the live declaration it reproduces (`official`: '<live chunk>#<local>', a top-level declaration of the
// normalized esm/v1 chunk) and the plan item; portsLive() checks that every `evidence` fragment (default: `to`) occurs in that
// declaration's raw minified text, so a port can only carry text the official declaration has.
// liveText() checks fragments against a whole live file (CSS chunks, injected style strings, i18n catalogs).
// Nothing here executes official code; it only reads the frozen snapshot.
import fs from 'node:fs/promises';
import path from 'node:path';
import { parsers } from '../../tools/node_modules/prettier/plugins/babel.mjs';
import * as live from './official-live-482626c0a9.mjs';

const declarations = new Map();
export async function liveDeclarations(file) {
  if (declarations.has(file)) return declarations.get(file);
  const text = await fs.readFile(path.join(live.ionSource, file), 'utf8');
  const ast = parsers.babel.parse(text, {});
  const top = new Map();
  for (const node of ast.program.body) {
    if ((node.type === 'FunctionDeclaration' || node.type === 'ClassDeclaration') && node.id) top.set(node.id.name, text.slice(node.start, node.end));
    else if (node.type === 'VariableDeclaration') for (const d of node.declarations) if (d.id.type === 'Identifier') top.set(d.id.name, text.slice(d.start, d.end));
  }
  declarations.set(file, top);
  return top;
}

export async function liveDeclaration(official) {
  const [file, local] = official.split('#');
  const decl = (await liveDeclarations(file)).get(local);
  if (!decl) throw Error(`${official} is not a top-level declaration of ${live.referenceVersion}`);
  return decl;
}

// list: [{ item, official: '<live chunk>#<local>', binding: '<cut chunk>#<local>', from, to, evidence?, why }]
// -> runSlicer rewrites { '<cut chunk>#<local>': [{ from, to, why }] }; `why` carries the citation.
export async function portsLive(list) {
  const rewrites = {};
  for (const port of list) {
    const { item, official, binding, from, to, why } = port;
    if (!/^[\w.-]+\.js#[A-Za-z_$][\w$]*$/.test(official ?? '') || !/^[\w.-]+\.js#[A-Za-z_$][\w$]*$/.test(binding ?? ''))
      throw Error(`portsLive: ${item}: official and binding must be <chunk>#<local>`);
    if (typeof from !== 'string' || !from || typeof to !== 'string' || typeof why !== 'string' || !why.trim()) throw Error(`portsLive: ${item}: needs from, to, why`);
    let decl;
    try { decl = await liveDeclaration(official); } catch (e) { throw Error(`portsLive: ${item}: ${e.message}`); }
    for (const fragment of port.evidence ?? [to]) if (!decl.includes(fragment))
      throw Error(`portsLive: ${item}: ${live.referenceVersion} ${official} does not carry ${JSON.stringify(fragment.slice(0, 120))}`);
    (rewrites[binding] ??= []).push({ from, to, why: `${live.referenceVersion} ${official} (${item}): ${why}` });
  }
  return rewrites;
}

// Whole-file evidence (CSS, style strings, catalogs): file is relative to esm/v1 unless absolute.
export async function liveText(file, fragments, item = file) {
  const text = await fs.readFile(path.isAbsolute(file) ? file : path.join(live.ionSource, file), 'utf8');
  for (const fragment of fragments) if (!text.includes(fragment))
    throw Error(`liveText: ${item}: ${live.referenceVersion} ${file} does not carry ${JSON.stringify(fragment.slice(0, 120))}`);
  return text;
}

// Merge rewrite maps from several sources (ports6 + portsLive) for one runSlicer call.
export function mergeRewrites(...maps) {
  const out = {};
  for (const m of maps) for (const [k, v] of Object.entries(m ?? {})) (out[k] ??= []).push(...v);
  return out;
}
export const portVersion = live.referenceVersion;
