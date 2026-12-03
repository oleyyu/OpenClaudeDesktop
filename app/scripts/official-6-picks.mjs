// Static readers for Claude Desktop 6.28899.6 declarations (source contract: scripts/official-6.28899.6.mjs). Nothing here
// executes official code: a chunk is parsed (rolldown parseAst), one top-level declaration is sliced, prettier-formatted
// and searched for literal text.
//
// Used two ways (composer lane, 6.28899.6 1:1 run 2026-11-30):
//   - literal pick generators (scripts/extract-composer-v6.mjs): `locate6` finds a declaration by its local name AND its
//     feature strings, checks the declaration's sha256 against the reviewed pin, and `lit` / `msg` / `read` return
//     values that occur verbatim in it;
//   - port-with-citation inside a 4.16336.0 slice generator (`port6`): when a 6.28899.6 change cannot be linked as a
//     6.28899.6 slice (cds-core stays 4.16336.0, plan/foundation-handoff.json), the generator replaces one exact 4.16336.0
//     literal of its emitted text with the 6.28899.6 literal, after checking that the new literal occurs in the cited,
//     pinned 6.28899.6 declaration and the old one occurs exactly once. Each replacement is recorded (cite, from, to) in
//     the area's manifest so its provenance stays 4.16336.0 + an honest list of ported 6.28899.6 literals.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { format } from '../../tools/node_modules/prettier/index.mjs';
import { ionSource, referenceVersion } from './official-6.28899.6.mjs';

const require = createRequire(import.meta.url);
const { parseAst } = require('rolldown/parseAst');
export const sha256 = text => createHash('sha256').update(text).digest('hex');
const chunks = new Map();

function chunk(file) {
  if (!chunks.has(file)) {
    const text = fs.readFileSync(path.join(ionSource, file), 'utf8');
    const ast = parseAst(text, { lang: 'js' }, file);
    const decls = new Map();
    const add = (local, node) => decls.set(local, [...(decls.get(local) ?? []), { start: node.start, end: node.end }]);
    const handle = node => {
      if (!node) return;
      if ((node.type === 'FunctionDeclaration' || node.type === 'ClassDeclaration') && node.id) add(node.id.name, node);
      else if (node.type === 'VariableDeclaration') for (const d of node.declarations) if (d.id.type === 'Identifier') add(d.id.name, d);
    };
    for (const node of ast.program?.body ?? ast.body) handle(node.type === 'ExportNamedDeclaration' ? node.declaration : node);
    chunks.set(file, { text, sourceSha256: sha256(text), decls });
  }
  return chunks.get(file);
}

/**
 * The 6.28899.6 declaration `file#local`: must be the only top-level declaration of that name, contain every feature
 * (verbatim, in its prettier form), and hash to `pin` (sha256 of the raw minified declaration) when a pin is given.
 */
export async function locate6({ file, local, features = [], pin }) {
  const c = chunk(file);
  const found = c.decls.get(local) ?? [];
  if (found.length !== 1) throw new Error(`6.28899.6 ${file}#${local}: ${found.length} top-level declarations`);
  const raw = c.text.slice(found[0].start, found[0].end);
  const src = /^(function|class|async)/.test(raw) ? raw : `var ${raw}`;
  const formatted = await format(src, { parser: 'babel', printWidth: 120 });
  for (const feature of features) if (!formatted.includes(feature)) throw new Error(`6.28899.6 ${file}#${local}: feature not found: ${feature}`);
  const declarationSha256 = sha256(raw);
  if (pin !== undefined && pin !== declarationSha256) throw new Error(`6.28899.6 ${file}#${local}: declaration hash ${declarationSha256} != pin ${pin}`);
  return { version: referenceVersion, file, local, raw, formatted, sourceSha256: c.sourceSha256, declarationSha256 };
}

/** `value` as it occurs in the declaration: a JS string literal ("…"), or a template-literal fragment when `template`. */
export function lit(decl, value, { template = false, count } = {}) {
  const needle = template ? value : JSON.stringify(value);
  const n = decl.formatted.split(needle).length - 1;
  if (n === 0 || (count !== undefined && n !== count)) throw new Error(`6.28899.6 ${decl.file}#${decl.local}: literal ${needle} occurs ${n}×`);
  return value;
}

/** The message descriptor `{ defaultMessage, id }` with this id, read from the declaration. */
export function msg(decl, id) {
  const re = new RegExp(`\\{\\s*defaultMessage:\\s*("(?:[^"\\\\]|\\\\.)*"),\\s*id:\\s*"${id.replace(/[+/]/g, '\\$&')}"`);
  const m = re.exec(decl.formatted);
  if (!m) throw new Error(`6.28899.6 ${decl.file}#${decl.local}: message ${id} not found`);
  return { defaultMessage: JSON.parse(m[1]), id };
}

/** Capture group 1 of a pattern over the prettier form (minified names generalised by the caller with [\w$]+). */
export function read(decl, re) {
  const m = re.exec(decl.formatted);
  if (!m) throw new Error(`6.28899.6 ${decl.file}#${decl.local}: pattern not found: ${re}`);
  return m[1];
}

/**
 * Port-with-citation: replace `from` (exactly once in `text`) by `to`, after checking `evidence` (default `to`) occurs in
 * the cited, pinned 6.28899.6 declaration. Returns { text, records }.
 */
export async function port6(text, entries) {
  const records = [];
  for (const entry of entries) {
    const decl = await locate6({ file: entry.file, local: entry.local, pin: entry.pin });
    for (const evidence of [].concat(entry.evidence ?? entry.to)) {
      if (!decl.formatted.includes(evidence) && !decl.raw.includes(evidence))
        throw new Error(`port6 ${entry.file}#${entry.local}: evidence not in the 6.28899.6 declaration: ${evidence}`);
    }
    const n = text.split(entry.from).length - 1;
    const want = entry.count ?? 1;
    if (n !== want) throw new Error(`port6 ${entry.file}#${entry.local}: ${JSON.stringify(entry.from)} occurs ${n}× (want ${want})`);
    text = text.split(entry.from).join(entry.to);
    records.push({ cite: `${referenceVersion}:${entry.file}#${entry.local}`, declarationSha256: decl.declarationSha256,
      from: entry.from, to: entry.to, count: want, why: entry.why });
  }
  return { text, records };
}

/**
 * A runSlicer rewrite (scripts/extract-working-line.mjs cfg.rewrites) that ports one 6.28899.6 literal into a 4.16336.0
 * slice: checks `evidence` (default `to`) against the cited, pinned 6.28899.6 declaration and returns
 * { from, to, why: "port-with-citation 6.28899.6:<file>#<local> …" } for the generator's rewrites table.
 */
export async function rewrite6({ file, local, pin, evidence }, { from, to, why }) {
  const decl = await locate6({ file, local, pin });
  for (const e of [].concat(evidence ?? to)) if (!decl.raw.includes(e) && !decl.formatted.includes(e))
    throw new Error(`rewrite6 ${file}#${local}: evidence not in the 6.28899.6 declaration: ${e}`);
  return { from, to, why: `port-with-citation ${referenceVersion}:${file}#${local} (sha256 ${decl.declarationSha256.slice(0, 16)}): ${why}` };
}
