// Cited 19.39161.7 ports: the same contract as official-6-ports.mjs / official-live-ports.mjs, with the Claude Desktop
// 19.39161.7 bundle (official-19.39161.7.mjs) as the citation source. Each port names the declaration it reproduces
// (`official`: '<chunk>#<local>') and ports19() refuses one whose `evidence` (default: `to`) that declaration's raw minified
// text does not carry. Nothing here executes official code; it only reads the frozen snapshot.
import fs from 'node:fs/promises';
import path from 'node:path';
import { parsers } from '../../tools/node_modules/prettier/plugins/babel.mjs';
import * as official19 from './official-19.39161.7.mjs';

const declarations = new Map();
async function declarationsOf(file) {
  if (declarations.has(file)) return declarations.get(file);
  const text = await fs.readFile(path.join(official19.ionSource, file), 'utf8');
  const top = new Map();
  for (const node of parsers.babel.parse(text, {}).program.body) {
    if ((node.type === 'FunctionDeclaration' || node.type === 'ClassDeclaration') && node.id) top.set(node.id.name, text.slice(node.start, node.end));
    else if (node.type === 'VariableDeclaration') for (const d of node.declarations) if (d.id.type === 'Identifier') top.set(d.id.name, text.slice(d.start, d.end));
  }
  declarations.set(file, top);
  return top;
}

// list: [{ item, official: '<19 chunk>#<local>', binding: '<cut chunk>#<local>', from, to, evidence?, why }]
// -> runSlicer rewrites { '<cut chunk>#<local>': [{ from, to, why }] }; `why` carries the citation.
export async function ports19(list) {
  const rewrites = {};
  for (const port of list) {
    const { item, official, binding, from, to, why } = port;
    if (!/^[\w.-]+\.js#[A-Za-z_$][\w$]*$/.test(official ?? '') || !/^[\w.-]+\.js#[A-Za-z_$][\w$]*$/.test(binding ?? ''))
      throw Error(`ports19: ${item}: official and binding must be <chunk>#<local>`);
    if (typeof from !== 'string' || !from || typeof to !== 'string' || typeof why !== 'string' || !why.trim()) throw Error(`ports19: ${item}: needs from, to, why`);
    const [file, local] = official.split('#');
    const decl = (await declarationsOf(file)).get(local);
    if (!decl) throw Error(`ports19: ${item}: ${official} is not a top-level declaration of ${official19.referenceVersion}`);
    for (const fragment of port.evidence ?? [to]) if (!decl.includes(fragment))
      throw Error(`ports19: ${item}: ${official19.referenceVersion} ${official} does not carry ${JSON.stringify(fragment.slice(0, 120))}`);
    (rewrites[binding] ??= []).push({ from, to, why: `${official19.referenceVersion} ${official} (${item}): ${why}` });
  }
  return rewrites;
}
export const portVersion = official19.referenceVersion;
