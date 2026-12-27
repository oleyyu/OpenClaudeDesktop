// R4i-cowork CW1 (research-ext/X2 CW-1; ledger cowork-session-actions, transcript-16): extract the Claude Desktop 4.16336.0
// originals the Cowork session actions (restart from here, edit, refusal retry, the error banner's "Go back") are built on.
// Migrated 3.6556.2 → 4.16336.0 by regions-misc (analysis/claude-4.16336.0-migrate-20261104/regions/regions-misc): every
// root was relocated in the new snapshot by its feature set (each must match exactly one top-level declaration of its
// chunk), the texts are unchanged apart from minified names and chunk hashes. Nothing here executes desktop runtime code:
//   c21f11e6d eP   (3.6556.2 iN) the reason text for a rewind the CLI rejected (remote sessions: turn running, commands
//                  queued, stale target, unseen later turn, target not found, default).
//   c21f11e6d tP   (aN) the text for a local rewind refusal (shared-0 jee: Dead, NoText, Unsupported; others → undefined).
//   c21f11e6d nP   (oN) the failure text per surface (restart / refusal_retry / edit).
//   c21f11e6d rP   (sN) CoworkSessionView's outcome → toast map ({kind: sent|timeout|rejected|error|empty}, {surface,
//                  isRemoteSession}, intl) → null | {message, options:{error?, messageForLogging}}.
//   c21f11e6d zF   (LP) the last human bubble, only when `canRewindToMessage`.
//   cb1e253a0 bg   (nh; export x) whether a LocalAgentModeSessions bridge can rewind (`rewindV2 ?? rewind`).
//   cb1e253a0 xg   (rh; export S) call `rewindV2(sessionId, uuid)` → {prefill, refusal} with an unknown refusal
//                  normalised to jee.Unknown, else the legacy `rewind`, else throw "rewind IPC unavailable".
//   shared-0 jee   (dx; export Ug; c21 ke) the refusal enum dead / no_text / unsupported / unknown.
//   preload-helper e (export n) the ant.o11y error-text tag xg puts on the "rewind IPC unavailable" error. view-tabs also
//                  holds this binding but publishes no semantic name for it (D1/D46); it is a stateless function, so this
//                  generator keeps its own copy rather than importing a compressed name.
// Features (R2/E5) are matched through looseFeature(): literals stay exact, minified identifiers of ≤3 characters match
// any name, so a feature written with today's names still pins the statement's shape.
//
// The host side (intl through electron/i18n, isRemoteSession false per D17, the bridge supplied by the host) lives in
// src/source-cowork-session-actions-adapters.jsx; nothing generated imports it.
//
// Same machinery as extract-approval-landing.mjs: every emitted binding is an original top-level declaration sliced from
// the prettier-formatted chunk, each module is the reachable same-chunk closure of its roots (Babel scope analysis), an
// import resolves through the chunk's import declaration and the dependency's export table to a module emitted earlier
// here, each root carries feature strings of its original text and must be the only top-level declaration of its chunk
// carrying all of them, and every module must be closed apart from a fixed list of host globals.
//
// D0: own generator, own output folder (src/generated/cowork-session-actions), own scripts/verify-gen-cowork-session-actions.mjs.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { parsers } from '../../tools/node_modules/prettier/plugins/babel.mjs';
import { format } from '../../tools/node_modules/prettier/index.mjs';
import babel from '../../tools/node_modules/playwright/lib/transform/babelBundle.js';
import { ports6 } from './official-6-ports.mjs';
import { portsLive, mergeRewrites } from './official-live-ports.mjs';
import { referenceVersion, referenceSnapshot, ionSource as source, looseFeature } from './official-4.16336.0.mjs';

const root = path.resolve(import.meta.dirname, '..');
const output = path.join(root, 'src/generated/cowork-session-actions');
const sha = bytes => createHash('sha256').update(bytes).digest('hex');

// Globals the original code reads.
const hostGlobals = new Set(['Error', 'Object', 'Symbol', 'Set']);
// Emitted in dependency order; `exports` maps original local binding -> exported name (its keys are the roots).
// `byExport` names roots by the chunk's export alias; `internal: true` allows roots the chunk does not export.
const modules = [
  { target: 'refusal.mjs', source: 'shared-0-CnnWnVrT.js', byExport: { Ug: 'LocalRewindRefusal' },
    features: { Ug: ['e.Dead = "dead"', 'e.NoText = "no_text"', 'e.Unsupported = "unsupported"', 'e.Unknown = "unknown"'] } },
  { target: 'error-text.mjs', source: 'preload-helper-BBljBeZo.js', byExport: { n: 'withErrorText' },
    features: { n: ['Symbol.for("ant.o11y.errorText")', 'value: { text: t, kind: n }'] } },
  { target: 'rewind-bridge.mjs', source: 'cb1e253a0-Ct0IcfPp.js', byExport: { x: 'hasRewindBridge', S: 'rewindLocalSession' },
    features: { x: ['e?.rewindV2 ?? e?.rewind'],
      S: ['await e.rewindV2(t, n)', '!eh.has(i) ? Me.Unknown : i', 'await e.rewind(t, n)', '"rewind IPC unavailable"', '"literal"'] } },
  { target: 'rewind-messages.mjs', source: 'c21f11e6d-Cyj5xu_D.js', internal: true,
    exports: { eP: 'remoteRewindRejectionMessage', tP: 'localRewindRefusalMessage', nP: 'rewindFailureMessage',
      rP: 'rewindOutcomeToast', zF: 'lastHumanBubbleWhenRewindable' },
    features: {
      eP: ['case "turn running":', 'case "commands queued":', 'case "stale target":', 'case "unseen later turn":',
        'case "target not found":', 'id: "QfDweriZQj"', 'id: "N4pAEIJK4/"', 'id: "K1/egsMFpR"', 'id: "cnZntAZvlD"',
        'id: "TW8yay5oV+"', 'id: "pcv56liZj9"'],
      tP: ['case ke.Dead:', 'case Et.NoText:', 'case Et.Unsupported:', 'id: "YmzbNCp+kq"', 'id: "/FZxzzWOs5"', 'id: "SC1NI+O8Y4"'],
      nP: ['case "restart":', 'case "refusal_retry":', 'case "edit":', 'id: "N6n//LvbO8"', 'id: "EMw1vE8dOU"', 'id: "fUE4seXTv0"'],
      rP: ['let { surface: r } = t', 'case "sent":', 'case "timeout":', 'case "rejected":', 'case "error":', 'case "empty":',
        'id: "JAqfKwYq8j"', 'id: "SgdArTNAT/"', 'id: "kvjiUWTVfc"', 't.isRemoteSession', '"CoworkSessionView edit rewind timeout"',
        'eP(e.error.reason, n)', 'tP(e.refusal, n)'],
      zF: ['e.canRewindToMessage', 'e.findLastHumanBubble()'] } },
];

// Cited 6.28899.6 ports (claude-6.28899.6-1to1-20261130, lane cowork; FIDELITY POLICY 3, scripts/official-6-ports.mjs).
// This generator has its own engine, so a port is applied here the way runSlicer applies cfg.rewrites: each `from` must
// occur exactly once in the raw minified 4.16336.0 top-level declaration, it is replaced before prettier, and the manifest
// records it (rewrites) next to the untouched official binding sha256 (bindings[].officialSha256).
// cowork-12: 6.28899.6 c21f11e6d Wy (4.16 rP) gained `case"too_long":return Bo(n);` — Bo is shared-18 export Qd = IC
// ({message: intl(PC.tooLong), options: {messageForLogging, errorContext}}). The 4.16 cut has no binding for IC/PC, so the
// returned object is inlined with the same literals (IC and PC cited separately).
const TOO_LONG = '{message:n.formatMessage({defaultMessage:"This message is too large to send. You can send fewer or smaller files, or shorten it.",id:"pCRs7Ycjjt"}),options:{messageForLogging:"Cowork message text too long",errorContext:{tags:{source:"cowork_message_text_too_long"}}}}';
export const PORTS_6 = [
  { item: 'cowork-12', official: 'c21f11e6d-c-0mrgBR.js#Wy', binding: 'c21f11e6d-Cyj5xu_D.js#rP',
    from: 'switch(e.kind){case"sent":return null;', to: `switch(e.kind){case"sent":return null;case"too_long":return${TOO_LONG};`,
    evidence: ['switch(e.kind){case"sent":return null;case"too_long":return Bo(n);'],
    why: 'a rewind whose resend is too large shows the too-long toast (shared-18 Qd/IC inlined)' },
  { item: 'cowork-12', official: 'shared-18-D9aEQHpt.js#IC', binding: 'c21f11e6d-Cyj5xu_D.js#rP',
    from: 'options:{messageForLogging:"Cowork message text too long",errorContext:{tags:{source:"cowork_message_text_too_long"}}}}',
    to: 'options:{messageForLogging:"Cowork message text too long",errorContext:{tags:{source:"cowork_message_text_too_long"}}}}',
    why: 'citation of the inlined toast object IC' },
  { item: 'cowork-12', official: 'shared-18-D9aEQHpt.js#PC', binding: 'c21f11e6d-Cyj5xu_D.js#rP',
    from: '{defaultMessage:"This message is too large to send. You can send fewer or smaller files, or shorten it.",id:"pCRs7Ycjjt"}',
    to: '{defaultMessage:"This message is too large to send. You can send fewer or smaller files, or shorten it.",id:"pCRs7Ycjjt"}',
    why: 'citation of the inlined message PC.tooLong' },
];

export const PORTS_LIVE = [
  {
    item: 'cowork-session-actions-1',
    official: 'c21f11e6d-RzrwxPHq.js#vA',
    binding: 'c21f11e6d-Cyj5xu_D.js#eP',
    from: 'case"turn running":',
    to: 'case"turn_running":',
    evidence: ['case"turn_running":'],
    why: 'use snake_case turn_running rejection reason key',
  },
  {
    item: 'cowork-session-actions-1',
    official: 'c21f11e6d-RzrwxPHq.js#vA',
    binding: 'c21f11e6d-Cyj5xu_D.js#eP',
    from: 'case"commands queued":',
    to: 'case"commands_queued":',
    evidence: ['case"commands_queued":'],
    why: 'use snake_case commands_queued rejection reason key',
  },
  {
    item: 'cowork-session-actions-1',
    official: 'c21f11e6d-RzrwxPHq.js#vA',
    binding: 'c21f11e6d-Cyj5xu_D.js#eP',
    from: 'case"stale target":',
    to: 'case"stale_target":',
    evidence: ['case"stale_target":'],
    why: 'use snake_case stale_target rejection reason key',
  },
  {
    item: 'cowork-session-actions-1',
    official: 'c21f11e6d-RzrwxPHq.js#vA',
    binding: 'c21f11e6d-Cyj5xu_D.js#eP',
    from: 'case"unseen later turn":',
    to: 'case"unseen_later_turn":',
    evidence: ['case"unseen_later_turn":'],
    why: 'use snake_case unseen_later_turn rejection reason key',
  },
  {
    item: 'cowork-session-actions-1',
    official: 'c21f11e6d-RzrwxPHq.js#vA',
    binding: 'c21f11e6d-Cyj5xu_D.js#eP',
    from: 'case"target not found":',
    to: 'case"target_not_found":',
    evidence: ['case"target_not_found":'],
    why: 'use snake_case target_not_found rejection reason key',
  },
  {
    item: 'cowork-session-actions-2',
    official: 'c21f11e6d-RzrwxPHq.js#xA',
    binding: 'c21f11e6d-Cyj5xu_D.js#rP',
    from: `case"too_long":return${TOO_LONG};case"timeout":return{message:n.formatMessage({defaultMessage:"Couldn\\u2019t confirm the rewind. If your message clears, re-send it from the composer.",id:"JAqfKwYq8j"}),options:{messageForLogging:r==="edit"?"CoworkSessionView edit rewind timeout":"CoworkSessionView rewind confirm timeout"}};case"rejected":return{message:eP(e.error.reason,n),options:{error:e.error,messageForLogging:\`CoworkSessionView \${i} rejected by CLI\`}};case"error":return{message:nP(r,n),options:{error:e.error,messageForLogging:r==="refusal_retry"?"CoworkSessionView refusal rewind failed":\`CoworkSessionView \${i} failed\`}};`,
    to: `case"too_long":return${TOO_LONG};case"already_read":return{message:n.formatMessage({defaultMessage:"Claude has already read this message, so your edit wasn\\u2019t sent. It\\u2019s still in the editor.",id:"vILcHX"}),options:{messageForLogging:"CoworkSessionView edit after read"}};case"timeout":return{message:e.mayStillLand?n.formatMessage({defaultMessage:"Couldn\\u2019t confirm the rewind yet. If nothing changes in a few minutes, try again. If your message shows as failed, select Retry.",id:"krK9EF"}):n.formatMessage({defaultMessage:"Couldn\\u2019t confirm the rewind. If your message clears, re-send it from the composer.",id:"JAqfKwYq8j"}),options:{messageForLogging:r==="edit"?"CoworkSessionView edit rewind timeout":"CoworkSessionView rewind confirm timeout"}};case"rejected":return e.handled?null:{message:eP(e.error.reason,n),options:{error:e.error,messageForLogging:\`CoworkSessionView \${i} rejected by CLI\`}};case"error":return{message:(e.dead&&tP(ke.Dead,n))||nP(r,n),options:{error:e.error,messageForLogging:r==="refusal_retry"?"CoworkSessionView refusal rewind failed":\`CoworkSessionView \${i} failed\`}};`,
    evidence: [
      'case"already_read":return{a:n.formatMessage({defaultMessage:"Claude has already read this message, so your edit wasn\\u2019t sent. It\\u2019s still in the editor.",id:"vILcHX"}),b:{messageForLogging:"CoworkSessionView edit after read"}}',
      'defaultMessage:"Couldn\\u2019t confirm the rewind yet. If nothing changes in a few minutes, try again. If your message shows as failed, select Retry.",id:"krK9EF"',
      'case"rejected":return e.f?null:',
      'e.e&&yA("dead",n)||bA(r,n)',
    ],
    why: 'add already_read case, timeout mayStillLand copy, rejected handled suppression, and error dead refusal fallback',
  },
  {
    item: 'cowork-session-actions-3',
    official: 'c21f11e6d-RzrwxPHq.js#ww',
    binding: 'cb1e253a0-Ct0IcfPp.js#xg',
    from: 'async function xg(e,t,n){if(e?.rewindV2){let{prefill:r,refusal:i}=await e.rewindV2(t,n);',
    to: 'async function xg(e,t,n,o){if(e?.rewindV2){let{prefill:r,refusal:i}=await e.rewindV2(t,n,o);',
    evidence: ['async function ww(n,r,i,a){if(n?.rewindV2){var{prefill:o,refusal:s}=await n.rewindV2(r,i,a);'],
    why: 'forward optional 4th argument to bridge.rewindV2',
  },
];

// Apply rewrites ('<chunk>#<local>' -> [{from, to, why}]) to the raw minified chunk, inside the named top-level declaration.
function applyRewrites(name, raw, rewrites, applied) {
  let text = raw;
  for (const [key, list] of Object.entries(rewrites)) {
    const [file, local] = key.split('#');
    if (file !== name) continue;
    for (const r of list) {
      const decl = parsers.babel.parse(text, {}).program.body.flatMap(n => (n.type === 'FunctionDeclaration' && n.id?.name === local ? [n]
        : n.type === 'VariableDeclaration' ? n.declarations.filter(d => d.id.type === 'Identifier' && d.id.name === local) : []))[0];
      if (!decl) throw Error(`rewrite ${key}: no top-level declaration ${local}`);
      const body = text.slice(decl.start, decl.end), at = body.indexOf(r.from);
      if (at < 0 || body.indexOf(r.from, at + 1) >= 0) throw Error(`rewrite ${key}: ${JSON.stringify(r.from.slice(0, 80))} must occur exactly once`);
      text = text.slice(0, decl.start) + body.slice(0, at) + r.to + body.slice(at + r.from.length) + text.slice(decl.end);
      applied.push({ binding: key, from: r.from, to: r.to, why: r.why });
    }
  }
  return text;
}

async function readSource(name, cache, rewrites = {}, applied = []) {
  if (cache.has(name)) return cache.get(name);
  const bytes = await fs.readFile(path.join(source, name));
  const keys = Object.keys(rewrites).filter(k => k.startsWith(`${name}#`));
  const official = keys.length ? await readSource(name, new Map()) : null;
  const code = await format(applyRewrites(name, bytes.toString(), rewrites, applied), { parser: 'babel' });
  const ast = parsers.babel.parse(code, {});
  let program;
  babel.traverse(ast, { Program(p) { program = p; } });
  const exported = new Map(ast.program.body.filter(n => n.type === 'ExportNamedDeclaration' && !n.source)
    .flatMap(n => n.specifiers.map(s => [s.exported.name, s.local.name])));
  const record = { name, bytes, code, program, exported, official };
  cache.set(name, record);
  return record;
}
const within = (outer, q) => q.node.start >= outer.node.start && q.node.end <= outer.node.end;
const declarationDeps = (src, p) => Object.entries(src.program.scope.bindings)
  .filter(([, b]) => b.referencePaths.some(q => within(p, q)) || b.constantViolations.some(q => within(p, q))).map(([n]) => n);
const declarationText = (src, p) => src.code.slice(p.node.start, p.node.end);
function assertFeatures(label, text, features = []) {
  const missing = features.filter(f => !looseFeature(f).test(text));
  if (missing.length) throw Error(`${label} lacks ${missing.map(f => JSON.stringify(f)).join(', ')}`);
}

// A root's feature set must single it out among the chunk's top-level declarations: minified names move between
// releases, so the name given above is only accepted when no other declaration carries the same features.
function assertUniqueRoot(src, spec, name) {
  const features = spec.features?.[name] ?? [];
  if (!features.length) throw Error(`${spec.target}: root ${name} has no features`);
  const hits = Object.entries(src.program.scope.bindings)
    .filter(([, b]) => b.path.isFunctionDeclaration() || b.path.isVariableDeclarator())
    .filter(([, b]) => features.every(f => looseFeature(f).test(declarationText(src, b.path)))).map(([n]) => n);
  if (hits.length !== 1 || hits[0] !== name) throw Error(`${spec.target}: root ${name} features match ${hits.join(', ') || 'nothing'}`);
}

export async function extractCoworkSessionActions({ check = false } = {}) {
  const cache = new Map(), files = {}, emitted = [], rewrites = mergeRewrites(await ports6(PORTS_6), await portsLive(PORTS_LIVE)), applied = [];
  const manifest = { referenceVersion, referenceSnapshot, generator: 'scripts/extract-cowork-session-actions.mjs', rootMatch: 'looseFeature, unique per chunk',
    adapterModule: 'src/source-cowork-session-actions-adapters.jsx', modules: [] };
  for (const raw of modules) {
    const src = await readSource(raw.source, cache, rewrites, applied);
    const byLocal = alias => {
      const local = src.exported.get(alias);
      if (!local) throw Error(`${raw.target}: ${raw.source} no longer exports ${alias}`);
      return local;
    };
    const spec = raw.byExport ? { ...raw,
      exports: Object.fromEntries(Object.entries(raw.byExport).map(([alias, name]) => [byLocal(alias), name])),
      features: Object.fromEntries(Object.entries(raw.features ?? {}).map(([alias, list]) => [byLocal(alias), list])) } : raw;
    const selected = new Map(), imports = new Map(), seen = new Set();
    const add = async name => {
      if (seen.has(name)) return;
      seen.add(name);
      const binding = src.program.scope.getBinding(name);
      if (!binding) throw Error(`${spec.target}: unbound ${name}`);
      const p = binding.path;
      if (p.isImportSpecifier()) {
        const file = p.parent.source.value.replace(/^\.\//, ''), alias = p.node.imported.name, via = `${file}:${alias}`;
        const dep = await readSource(file, cache, rewrites, applied);
        const local = dep.exported.get(alias);
        const owner = local && emitted.find(m => m.source === file && m.exports[local]);
        if (!owner) throw Error(`${spec.target}: unresolved import ${via}${local ? ` (${local})` : ''}`);
        imports.set(name, { from: `./${owner.target}`, name: owner.exports[local], via, kind: 'generated', original: local });
        return;
      }
      if (!p.isFunctionDeclaration() && !p.isVariableDeclarator()) throw Error(`${spec.target}: unsupported declaration ${name}`);
      selected.set(name, p);
      p.traverse({ ImportExpression() { throw Error(`${spec.target}: dynamic import inside ${name}`); } });
      for (const dep of declarationDeps(src, p)) await add(dep);
    };
    for (const name of Object.keys(spec.exports)) {
      const binding = src.program.scope.getBinding(name);
      if (!binding || binding.path.isImportSpecifier()) throw Error(`${spec.target}: root ${name} is not a declaration of ${spec.source}`);
      if (!spec.internal && ![...src.exported.values()].includes(name)) throw Error(`${spec.target}: root ${name} is no longer exported by ${spec.source}`);
      const origSrc = src.official ?? src;
      const origBinding = origSrc.program.scope.getBinding(name);
      assertFeatures(`${spec.target}: root ${name}`, declarationText(origSrc, origBinding.path), spec.features?.[name]);
      assertUniqueRoot(origSrc, spec, name);
      await add(name);
    }
    const order = [...selected].sort((a, b) => a[1].node.start - b[1].node.start);
    const blocks = order.map(([, p]) => (p.isVariableDeclarator() ? `var ${declarationText(src, p)};` : declarationText(src, p)));
    const groups = new Map();
    for (const [local, entry] of imports) {
      if (!groups.has(entry.from)) groups.set(entry.from, []);
      groups.get(entry.from).push(entry.name === local ? local : `${entry.name} as ${local}`);
    }
    const importText = [...groups].map(([from, names]) => `import { ${names.join(', ')} } from ${JSON.stringify(from)};`).join('\n');
    const exportText = `export { ${Object.entries(spec.exports).map(([local, name]) => (local === name ? local : `${local} as ${name}`)).join(', ')} };`;
    const header = `// Original Claude Desktop ${referenceVersion} bindings from ${spec.source}; generated by extract-cowork-session-actions.mjs.\n// Edit the extractor, never this file.\n`;
    const text = await format(`${header}${importText}\n${blocks.join('\n')}\n${exportText}\n`, { parser: 'babel' });
    let globals;
    babel.traverse(babel.babelParse(text, spec.target, true), { Program(p) { globals = Object.keys(p.scope.globals); } });
    const foreign = globals.filter(name => !hostGlobals.has(name));
    if (foreign.length) throw Error(`${spec.target}: unbound ${foreign.join(', ')}`);
    files[spec.target] = text;
    manifest.modules.push({
      target: spec.target, source: spec.source, sourceSha256: sha(src.bytes), sha256: sha(text),
      bindings: order.map(([name, p]) => {
        const sha256 = sha(declarationText(src, p));
        if (!src.official || !rewrites[`${spec.source}#${name}`]) return { name, sha256 };
        const officialPath = src.official.program.scope.getBinding(name)?.path;
        return { name, sha256, officialSha256: sha(declarationText(src.official, officialPath)), rewritten: true };
      }),
      imports: [...imports].map(([local, e]) => ({ local, from: e.from, name: e.name, via: e.via, kind: e.kind, original: e.original })),
      exports: spec.exports,
      features: spec.features,
    });
    emitted.push(spec);
  }
  const unapplied = Object.entries(rewrites).flatMap(([key, list]) => list.filter(r => !applied.some(a => a.binding === key && a.from === r.from)).map(() => key));
  if (unapplied.length) throw Error(`cowork session actions: rewrites not applied: ${unapplied.join(', ')}`);
  if (applied.length) manifest.rewrites = applied;
  files['manifest.json'] = JSON.stringify(manifest, null, 2) + '\n';
  if (check) {
    const present = (await fs.readdir(output).catch(() => [])).sort(), expected = Object.keys(files).sort();
    if (JSON.stringify(present) !== JSON.stringify(expected)) throw Error(`cowork session actions output set changed: ${present.join(',')}. Run scripts/extract-cowork-session-actions.mjs.`);
    for (const [name, text] of Object.entries(files))
      if (await fs.readFile(path.join(output, name), 'utf8') !== text) throw Error(`cowork session actions source mismatch: ${name}. Run scripts/extract-cowork-session-actions.mjs.`);
  } else {
    await fs.mkdir(output, { recursive: true });
    for (const name of await fs.readdir(output)) if (!(name in files)) await fs.rm(path.join(output, name));
    for (const [name, text] of Object.entries(files)) await fs.writeFile(path.join(output, name), text);
  }
  const count = manifest.modules.reduce((n, m) => n + m.bindings.length, 0);
  console.log(`${check ? 'Verified' : 'Extracted'} ${manifest.modules.length} cowork session action modules (${count} original ${referenceVersion} bindings).`);
  return manifest;
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await extractCoworkSessionActions({ check: process.argv.includes('--check') });
