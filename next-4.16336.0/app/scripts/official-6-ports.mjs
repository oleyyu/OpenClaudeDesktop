// Cited 6.28899.6 ports on 4.16336.0 cuts (claude-6.28899.6-1to1-20261130, FIDELITY POLICY 3).
// cds-core stays on 4.16336.0 (plan/foundation-handoff.json cdsCore.finalVersion: 3455 public names, 3048 pinned module-state
// bindings), so a 6.28899.6 closure of an area that reads cds-core cannot link without a second CDS context (D1). Such an
// area keeps its 4.16336.0 generator, cut and provenance; a reviewed change 6.28899.6 made to one of its declarations is
// reproduced on that cut as a runSlicer rewrite (scripts/extract-working-line.mjs cfg.rewrites: exact once in the 4.16
// minified declaration, recorded in the manifest with its reason) built here.
// Each port names the 6.28899.6 declaration it reproduces (`official`: '<chunk>#<local>') and the plan item; ports6()
// locates that declaration on the 6.28899.6 AST (a top-level function / class / var declarator with that local) and checks
// that every `evidence` fragment (default: `to`) occurs in its raw minified text, so a port can only carry text the
// official declaration has. Nothing here executes official code; it only reads the frozen snapshot.
import fs from 'node:fs/promises';
import path from 'node:path';
import { parsers } from '../../tools/node_modules/prettier/plugins/babel.mjs';
import * as official6 from './official-6.28899.6.mjs';

const declarations = new Map();
async function declarationsOf(file) {
  if (declarations.has(file)) return declarations.get(file);
  const text = await fs.readFile(path.join(official6.ionSource, file), 'utf8');
  const ast = parsers.babel.parse(text, {});
  const top = new Map();
  for (const node of ast.program.body) {
    if ((node.type === 'FunctionDeclaration' || node.type === 'ClassDeclaration') && node.id) top.set(node.id.name, text.slice(node.start, node.end));
    else if (node.type === 'VariableDeclaration') for (const d of node.declarations) if (d.id.type === 'Identifier') top.set(d.id.name, text.slice(d.start, d.end));
  }
  declarations.set(file, top);
  return top;
}

// list: [{ item, official: '<6 chunk>#<local>', binding: '<4.16 chunk>#<local>', from, to, evidence?, why }]
// -> runSlicer rewrites { '<4.16 chunk>#<local>': [{ from, to, why }] }; `why` carries the citation.
export async function ports6(list) {
  const rewrites = {};
  for (const port of list) {
    const { item, official, binding, from, to, why } = port;
    if (!/^[\w.-]+\.js#[A-Za-z_$][\w$]*$/.test(official ?? '') || !/^[\w.-]+\.js#[A-Za-z_$][\w$]*$/.test(binding ?? ''))
      throw Error(`ports6: ${item}: official and binding must be <chunk>#<local>`);
    if (typeof from !== 'string' || !from || typeof to !== 'string' || typeof why !== 'string' || !why.trim()) throw Error(`ports6: ${item}: needs from, to, why`);
    const [file, local] = official.split('#');
    const decl = (await declarationsOf(file)).get(local);
    if (!decl) throw Error(`ports6: ${item}: ${official} is not a top-level declaration of ${official6.referenceVersion}`);
    for (const fragment of port.evidence ?? [to]) if (!decl.includes(fragment))
      throw Error(`ports6: ${item}: ${official6.referenceVersion} ${official} does not carry ${JSON.stringify(fragment.slice(0, 120))}`);
    (rewrites[binding] ??= []).push({ from, to, why: `${official6.referenceVersion} ${official} (${item}): ${why}` });
  }
  return rewrites;
}
export const portVersion = official6.referenceVersion;
