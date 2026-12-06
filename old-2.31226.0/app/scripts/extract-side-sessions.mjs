// Side sessions for the 0.1 interface: extract Claude Desktop 2.31226.0's own `ccd_session` server as it is with
// GrowthBook 2371478310 on (dismiss_task, mark_chapter, start_session, hand_off_to_session, list_start_targets), the
// "Starting other sessions" system prompt section and the pure helpers its session manager uses, without executing any
// desktop runtime. 0.1 follows 2.31226.0, so this reads that version's own chunks (the 0.2 generator of the same name
// reads 2.42304.0's; the two servers differ in places, e.g. 2.31226.0's offer can also come back "unstarted").
//
// Main process (asar/.vite/build, CommonJS chunks) -> electron/generated/side-sessions/:
//   ccd-session.mjs   index.chunk-BhRpjpId.js: bx (the server: tool list, descriptions, schemas, every handler branch and
//                     result text), $v (## Starting other sessions), Qv (link a session you mention), iy / oy / ay (the
//                     started session's note and the shared notes folder line), Eb (a fresh brief), eb (a title as the app
//                     quotes it), Db (a proposal's tldr), cb (the proposal queue), Me (reserved tags stripped from a
//                     brief), h_ / y_ / v_ / __ (a child's model and effort, never above the parent's), $y / wb (task and
//                     session id patterns).
//   side-notes.mjs    index.chunk-DAC_J-Sw.js: s (the report quote) and u (the note a parent receives when a session it
//                     started finishes a turn), with the place arguments the server reads (o / t / a).
//   wake.mjs          index.chunk-D5UeOeQn.js: CF (the <side-sessions-event> that wakes a parent) and UP (the "Linked
//                     sessions now" roster heading).
//   …                 the other originals the closure reaches, one module per chunk.
//
// The handler reaches the session manager through `Promise.resolve().then(() => require("./index.chunk-D5UeOeQn.js"))`.
// That dynamic require is the one place the host stands in: it is rewritten to `Promise.resolve(<adapter>)`, the host's
// claudeCodeSessionManager (electron/side-sessions-adapters.mjs, which main.cjs fills in with electron/side-sessions.mjs).
// Every other dependency is either a named adapter (its original declaration must still carry `features`) or the
// declaration in a listed chunk; anything else stops generation.
//
// Parsing uses prettier's babel parser and playwright's babel bundle from tools/node_modules (as the other 0.1
// extractors); CODE_DESKTOP_TOOLS_MODULES names another node_modules folder that has them.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';

const root = path.resolve(import.meta.dirname, '..');
const toolsModules = process.env.CODE_DESKTOP_TOOLS_MODULES ? path.resolve(process.env.CODE_DESKTOP_TOOLS_MODULES) : path.resolve(root, '../tools/node_modules');
const { parsers } = await import(pathToFileURL(path.join(toolsModules, 'prettier/plugins/babel.mjs')).href);
const { format } = await import(pathToFileURL(path.join(toolsModules, 'prettier/index.mjs')).href);
const { default: babel } = await import(pathToFileURL(path.join(toolsModules, 'playwright/lib/transform/babelBundle.js')).href);

const referenceVersion = '2.31226.0';
const referenceSnapshot = 'installed-2.31226.0-20261012';
const mainSource = path.resolve(root, '../reference', referenceSnapshot, 'asar/.vite/build');
const output = path.join(root, 'electron/generated/side-sessions');
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');

const adapterModule = '../../side-sessions-adapters.mjs';
// Filled in from the first EXPLORE run: chunk -> export alias -> {name, local, features}.
const adapters = {
  'index.chunk-CiiI592G.js': {
    // GrowthBook: Wb() = KY("2371478310") (side sessions, on here by the user's decision) and the other flags these
    // tools read through KY; the host answers them in side-sessions-adapters.mjs.
    KY: { name: 'growthBookOn', local: 'Ly', features: ['if (wNt.has(e)) return !0;', 'return (Fy(e, t), t?.on ?? !1);'] },
    qY: { name: 'growthBookValue', local: 'Ry', features: ['return (Fy(e, n), n?.on ?? t);'] },
  },
};
// Dynamic requires inside a root's declaration: the chunk it loads -> the adapter export that stands for its exports.
const dynamicRequires = {
  'index.chunk-D5UeOeQn.js': 'sessionManagerChunk',
  'index.chunk-B_TMLPD5.js': 'moveToCloudChunk',
};

const modules = [
  { target: 'ccd-session.mjs', source: 'index.chunk-BhRpjpId.js',
    exports: { bx: 'sessionServerDefinition', $v: 'STARTING_OTHER_SESSIONS', Qv: 'LINK_SESSIONS', iy: 'sideSessionPrompt', oy: 'sideSessionChildNote',
      ay: 'sharedNotesLine', Eb: 'sideSessionBrief', eb: 'sideSessionTitle', Db: 'proposalTldr', cb: 'enqueueProposal', Me: 'stripReservedTags',
      h_: 'childModel', y_: 'childEffort', v_: 'isEffort', __: 'EFFORTS', $y: 'TASK_ID_PATTERN', wb: 'SESSION_ID_PATTERN' },
    features: {
      bx: ['let e = Wb(),', 'if (n === Lb || n === Rb) {', 'n.kind === "unstarted"', 'e.proposeSideSession(i.sessionId, {'],
      $v: ['Work that should not happen here goes to its own session'],
      Qv: ['Link a session whenever you mention one'],
      iy: [], oy: [], ay: [], Eb: [], eb: [], Db: [], cb: [], Me: [], h_: [], y_: [], v_: [], __: [], $y: [], wb: [],
    } },
  { target: 'side-notes.mjs', source: 'index.chunk-DAC_J-Sw.js',
    exports: { s: 'reportQuote', u: 'sideSessionTurnNote' }, features: { s: ['.slice(0, 400)'], u: [] } },
  { target: 'wake.mjs', source: 'index.chunk-D5UeOeQn.js',
    exports: { CF: 'SIDE_SESSIONS_EVENT', UP: 'LINKED_ROSTER' }, features: { CF: ['<side-sessions-event>'], UP: ['Linked sessions now'] } },
];
// The other chunks the closure enters (SIDE_SESSIONS_EXPLORE=1 lists the imports a run cannot resolve yet), one
// generated module each, named after the chunk.
for (const name of ['CiiI592G', 'BwweqVUP', 'DGP5WooX', 'DMDwhENM', 'RKIe-AbR', 'uxGXbyeS', 'z647PAGk'])
  modules.push({ target: `${name}.mjs`, source: `index.chunk-${name}.js` });

const isRequire = (init) => init?.type === 'CallExpression' && init.callee?.type === 'Identifier' && init.callee.name === 'require'
  && init.arguments?.length === 1 && init.arguments[0].type === 'StringLiteral';

async function readSource(name, cache) {
  if (cache.has(name)) return cache.get(name);
  const bytes = await fs.readFile(path.join(mainSource, name));
  const code = bytes.toString();
  const ast = parsers.babel.parse(code, {});
  const exported = new Map();
  const top = new Map();
  for (const node of ast.program.body) {
    if (node.type === 'FunctionDeclaration') top.set(node.id.name, { kind: 'function', node });
    else if (node.type === 'VariableDeclaration') {
      for (const d of node.declarations) {
        if (d.id.type !== 'Identifier') continue;
        if (isRequire(d.init)) top.set(d.id.name, { kind: 'require', file: d.init.arguments[0].value.replace(/^\.\//, '') });
        else top.set(d.id.name, { kind: 'var', node: d });
      }
    } else if (node.type === 'ClassDeclaration') top.set(node.id.name, { kind: 'class', node });
  }
  for (const m of code.matchAll(/Object\.defineProperty\(exports,"([\w$]+)",\{enumerable:!0,get:function\(\)\{return ([\w$]+)\}\}\)/g)) exported.set(m[1], m[2]);
  const record = { name, bytes, code, ast, exported, top, formatted: new Map(), deps: new Map() };
  cache.set(name, record);
  return record;
}
const declarationText = (src, entry) => src.code.slice(entry.node.start, entry.node.end);
const emittedText = (src, entry) => (entry.kind === 'var' ? `var ${declarationText(src, entry)};` : declarationText(src, entry));
async function featureText(src, entry) {
  if (!src.formatted.has(entry)) src.formatted.set(entry, await format(emittedText(src, entry), { parser: 'babel' }));
  return src.formatted.get(entry);
}
// A declaration's free variables that are top-level bindings of its chunk, and for a CommonJS namespace the members it
// reads ({ name, members: [{ member, start, end }] }, offsets inside the declaration's emitted text).
function declarationDeps(src, name) {
  if (src.deps.has(name)) return src.deps.get(name);
  const entry = src.top.get(name);
  const text = emittedText(src, entry);
  const ast = babel.babelParse(text, `${src.name}#${name}`, true);
  const found = new Map();
  babel.traverse(ast, {
    Program(p) { for (const g of Object.keys(p.scope.globals)) if (g !== name && src.top.has(g)) found.set(g, { name: g, members: [] }); },
    Identifier(p) {
      const dep = found.get(p.node.name);
      if (!dep || src.top.get(p.node.name).kind !== 'require' || !p.isReferencedIdentifier() || p.scope.hasBinding(p.node.name)) return;
      const parent = p.parent;
      if (parent.type !== 'MemberExpression' || parent.object !== p.node || parent.computed || parent.property.type !== 'Identifier')
        throw Error(`${src.name}#${name}: CommonJS namespace ${p.node.name} is used other than as ${p.node.name}.member`);
      dep.members.push({ member: parent.property.name, start: parent.start, end: parent.end });
    },
  });
  const deps = [...found.values()];
  src.deps.set(name, deps);
  return deps;
}
const normalised = (text) => text.replace(/\s+/g, '').split(',)').join(')').split(',]').join(']').split(',}').join('}').replace(/,$/, '');
function assertFeatures(label, text, features = []) {
  const flat = normalised(text);
  const missing = features.filter((f) => !text.includes(f) && !flat.includes(normalised(f)));
  if (missing.length) throw Error(`${label} lacks ${missing.map((f) => JSON.stringify(f)).join(', ')}${process.env.SIDE_SESSIONS_EXPLAIN ? `\n--- text ---\n${text}` : ''}`);
}
const allowedGlobals = new Set(['process', 'Buffer', 'Math', 'Number', 'Array', 'Object', 'Error', 'TypeError', 'String', 'Boolean', 'Set', 'Map', 'WeakMap', 'WeakSet', 'JSON',
  'Symbol', 'Promise', 'RegExp', 'Date', 'Intl', 'NaN', 'undefined', 'Infinity', 'isFinite', 'parseInt', 'parseFloat', 'encodeURIComponent', 'globalThis',
  'Uint8Array', 'BigInt', 'TextEncoder', 'TextDecoder', 'crypto', 'performance', 'setTimeout', 'clearTimeout', 'console', 'queueMicrotask', 'URL',
  'URLSearchParams', 'AbortController', 'Reflect', 'Proxy', 'Function', 'RangeError', 'SyntaxError', 'Int32Array', 'Float64Array', 'ArrayBuffer', 'DataView',
  'atob', 'btoa', 'decodeURIComponent', 'encodeURI', 'decodeURI', 'isNaN', 'escape', 'unescape']);
const unresolved = new Set();
// The alias a CommonJS member gets in the module that reads it.
const memberAlias = (ns, member) => `${ns}$${member}`;

const PROMPTS = 'prompts.cjs';
export async function extractSideSessions({ check = false, dryRun = false } = {}) {
  const cache = new Map();
  const state = new Map(modules.map((spec) => [spec.source, { spec: { ...spec, exports: spec.exports ?? {} }, selected: new Map(), imports: new Map(), rewrites: new Map(), seen: new Set(), shared: new Set() }]));
  // Resolve chunk `depFile`'s export `alias` (read by module `st`) and record the import under `localName`.
  const importExport = async (st, depFile, alias, localName, via) => {
    const target = st.spec.target;
    if (depFile.startsWith('node:') || !depFile.startsWith('index.chunk-')) { st.imports.set(localName, { from: depFile, name: alias, via, kind: 'node' }); return; }
    const dep = await readSource(depFile, cache);
    const local = dep.exported.get(alias);
    if (!local) throw Error(`${target}: ${via} is not exported`);
    const adapter = adapters[depFile]?.[alias];
    if (adapter) {
      if (adapter.local !== null && adapter.local !== local) throw Error(`${target}: adapter alias ${via} is ${local}, expected ${adapter.local}`);
      const original = dep.top.get(local);
      if (!original || original.kind === 'require') throw Error(`${target}: adapter ${via} (${local}) is not a declaration`);
      assertFeatures(`${target}: adapter ${via} (${local})`, await featureText(dep, original), adapter.features);
      if (process.env.SIDE_SESSIONS_EXPLORE) unresolved.add(`adapter ${via} (${local}): ${(await featureText(dep, original)).slice(0, 300).replace(/\n/g, ' ')}`);
      st.imports.set(localName, { from: adapterModule, name: adapter.name, via, kind: 'adapter', original: local });
      return;
    }
    const owner = state.get(depFile);
    if (!owner && process.env.SIDE_SESSIONS_EXPLORE) {
      const dentry = dep.top.get(local);
      unresolved.add(`${target} <- ${via} (${local}) ${dentry ? (await featureText(dep, dentry)).slice(0, 160).replace(/\n/g, ' ') : ''}`);
      st.imports.set(localName, { from: 'UNRESOLVED', name: localName, via, kind: 'adapter' });
      return;
    }
    if (!owner) throw Error(`${target}: unresolved import ${via} (${local}); ${depFile} is not a listed chunk`);
    const dentry = dep.top.get(local);
    if (!dentry || dentry.kind === 'require') throw Error(`${target}: ${via} (${local}) is a re-export`);
    await add(depFile, local);
    st.imports.set(localName, { from: `./${owner.spec.target}`, name: null, chunk: depFile, local, via, kind: 'generated' });
  };
  const add = async (file, name) => {
    const st = state.get(file);
    if (!st) throw Error(`the closure enters ${file}, which is not a listed chunk`);
    if (st.seen.has(name)) return;
    st.seen.add(name);
    const src = await readSource(file, cache);
    const entry = src.top.get(name);
    if (!entry) throw Error(`${st.spec.target}: unbound ${name}`);
    if (entry.kind === 'require') throw Error(`${st.spec.target}: ${name} is a CommonJS namespace`);
    if (entry.kind !== 'function' && entry.kind !== 'var') throw Error(`${st.spec.target}: unsupported declaration ${name}`);
    const text = declarationText(src, entry);
    if (/\bimport\s*\(/.test(text)) throw Error(`${st.spec.target}: dynamic import inside ${name}`);
    for (const m of text.matchAll(/\brequire\("\.\/([^"]+)"\)/g)) {
      const via = dynamicRequires[m[1]];
      if (!via) throw Error(`${st.spec.target}: dynamic require of ${m[1]} inside ${name}`);
      st.imports.set(via, { from: adapterModule, name: via, via: `${m[1]} (dynamic require)`, kind: 'adapter' });
    }
    st.selected.set(name, entry);
    if (process.env.SIDE_SESSIONS_TRACE) console.error(`[trace] ${file}#${name} <- ${declarationDeps(src, name).map((d) => d.name).join(' ')}`);
    for (const dep of declarationDeps(src, name)) {
      const depEntry = src.top.get(dep.name);
      if (depEntry.kind === 'require') {
        for (const { member } of dep.members) {
          const alias = memberAlias(dep.name, member);
          if (!st.imports.has(alias)) await importExport(st, depEntry.file, member, alias, `${depEntry.file}:${member}`);
        }
        st.rewrites.set(name, [...(st.rewrites.get(name) ?? []), ...dep.members.map((m) => ({ ...m, alias: memberAlias(dep.name, m.member) }))]);
      } else await add(file, dep.name);
    }
  };
  for (const st of state.values()) {
    const src = await readSource(st.spec.source, cache);
    for (const name of Object.keys(st.spec.exports)) {
      const entry = src.top.get(name);
      if (!entry || entry.kind === 'require') throw Error(`${st.spec.target}: root ${name} is not a declaration of ${st.spec.source}`);
      assertFeatures(`${st.spec.target}: root ${name}`, await featureText(src, entry), st.spec.features?.[name]);
      await add(st.spec.source, name);
    }
  }
  if (process.env.SIDE_SESSIONS_EXPLORE) { console.log([...unresolved].sort().join('\n')); return; }
  const exportName = (chunk, local) => {
    const owner = state.get(chunk);
    if (Object.hasOwn(owner.spec.exports, local)) return owner.spec.exports[local];
    owner.shared.add(local);
    return local;
  };
  for (const st of state.values()) for (const entry of st.imports.values()) if (entry.kind === 'generated') entry.name = exportName(entry.chunk, entry.local);
  const unused = [...state.values()].filter((st) => st.selected.size === 0).map((st) => st.spec.source);
  if (unused.length) throw Error(`listed chunks the closure never enters: ${unused.join(', ')}`);
  const order = [], mark = new Map();
  const visit = (chunk, trail) => {
    if (mark.get(chunk) === 'done') return;
    if (mark.get(chunk) === 'open') throw Error(`generated modules import each other: ${[...trail, chunk].join(' -> ')}`);
    mark.set(chunk, 'open');
    for (const entry of state.get(chunk).imports.values()) if (entry.kind === 'generated' && entry.chunk !== chunk) visit(entry.chunk, [...trail, chunk]);
    mark.set(chunk, 'done');
    order.push(chunk);
  };
  for (const spec of modules) visit(spec.source, []);

  const manifest = { referenceVersion, referenceSnapshot, generator: 'scripts/extract-side-sessions.mjs', adapterModule: 'electron/side-sessions-adapters.mjs', modules: [] };
  const files = {};
  for (const chunk of order) {
    const st = state.get(chunk), { spec } = st;
    const src = await readSource(spec.source, cache);
    const decls = [...st.selected].sort((a, b) => a[1].node.start - b[1].node.start);
    const blocks = decls.map(([name, entry]) => {
      let text = emittedText(src, entry);
      for (const r of [...(st.rewrites.get(name) ?? [])].sort((a, b) => b.start - a.start)) text = text.slice(0, r.start) + r.alias + text.slice(r.end);
      return text.replace(/Promise\.resolve\(\)\.then\(\(\(\)=>require\("\.\/([^"]+)"\)\)\)/g, (all, file) => {
        if (!dynamicRequires[file]) throw Error(`${spec.target}: dynamic require of ${file} in ${name}`);
        return `Promise.resolve(${dynamicRequires[file]})`;
      });
    });
    const groups = new Map();
    for (const [local, entry] of [...st.imports].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
      if (!groups.has(entry.from)) groups.set(entry.from, []);
      groups.get(entry.from).push(entry.name === local ? local : `${entry.name} as ${local}`);
    }
    const importText = [...groups].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([from, names]) => `import { ${names.join(', ')} } from ${JSON.stringify(from)};`).join('\n');
    const exported = [...Object.entries(spec.exports).map(([local, name]) => (local === name ? local : `${local} as ${name}`)),
      ...[...st.shared].sort().filter((local) => !Object.hasOwn(spec.exports, local))];
    const exportText = exported.length ? `export { ${exported.join(', ')} };` : '';
    const header = `// Original Claude Desktop ${referenceVersion} bindings from asar/.vite/build/${spec.source}; generated by extract-side-sessions.mjs.\n// Edit the extractor or electron/side-sessions-adapters.mjs, never this file.\n`;
    const text = await format(`${header}${importText}\n${blocks.join('\n')}\n${exportText}\n`, { parser: 'babel' });
    const closed = babel.babelParse(text, spec.target, true);
    let globals;
    babel.traverse(closed, { Program(p) { globals = Object.keys(p.scope.globals); p.stop(); } });
    const unbound = globals.filter((name) => !allowedGlobals.has(name));
    if (unbound.length) throw Error(`${spec.target}: unbound ${unbound.join(', ')}`);
    files[spec.target] = text;
    manifest.modules.push({
      target: spec.target, source: spec.source, sourceSha256: sha(src.bytes), sha256: sha(text), referenceVersion,
      bindings: decls.map(([name, entry]) => ({ name, sha256: sha(declarationText(src, entry)) })),
      imports: [...st.imports].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([local, e]) => ({ local, from: e.from, name: e.name, via: e.via, kind: e.kind, ...(e.original ? { original: e.original } : {}) })),
      exports: spec.exports, sharedExports: [...st.shared].sort(),
    });
  }
  files['manifest.json'] = JSON.stringify(manifest, null, 2) + '\n';
  if (!dryRun) {
    if (check) {
      const present = (await fs.readdir(output).catch(() => [])).filter((name) => name !== PROMPTS).sort(), expected = Object.keys(files).sort();
      if (JSON.stringify(present) !== JSON.stringify(expected)) throw Error(`Side sessions output set changed in ${path.relative(root, output)}: ${present.join(',')}. Run scripts/extract-side-sessions.mjs.`);
      for (const [name, text] of Object.entries(files))
        if (await fs.readFile(path.join(output, name), 'utf8') !== text) throw Error(`Side sessions source mismatch: ${path.relative(root, path.join(output, name))}. Run scripts/extract-side-sessions.mjs.`);
    } else {
      await fs.mkdir(output, { recursive: true });
      for (const name of await fs.readdir(output)) if (!(name in files) && name !== PROMPTS) await fs.rm(path.join(output, name));
      for (const [name, text] of Object.entries(files)) await fs.writeFile(path.join(output, name), text);
    }
    // The original system prompt sections a session that may start sessions gets ($v, Qv), for the code_desktop server's
    // instructions (electron/agent-tools-instructions.cjs: a CommonJS file the server process reads synchronously).
    const generated = await import(`${pathToFileURL(path.join(output, 'ccd-session.mjs')).href}?v=${Date.now()}`);
    const prompts = `// generated by scripts/extract-side-sessions.mjs from electron/generated/side-sessions/ccd-session.mjs ($v, Qv). Do not edit.\n"use strict";\nmodule.exports = ${JSON.stringify({ startingOtherSessions: generated.STARTING_OTHER_SESSIONS, linkSessions: generated.LINK_SESSIONS }, null, 2)};\n`;
    const target = path.join(output, PROMPTS);
    if (check) { if ((await fs.readFile(target, 'utf8').catch(() => null)) !== prompts) throw Error(`Side sessions source mismatch: ${path.relative(root, target)}. Run scripts/extract-side-sessions.mjs.`); }
    else await fs.writeFile(target, prompts);
  }
  const count = manifest.modules.reduce((n, m) => n + m.bindings.length, 0);
  console.log(`${check ? 'Verified' : 'Extracted'} ${manifest.modules.length} side sessions modules (${count} original ${referenceVersion} bindings).`);
  return manifest;
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await extractSideSessions({ check: process.argv.includes('--check'), dryRun: process.argv.includes('--dry-run') });
