// R4g-composer CP6 (composer-14): the composer's layered permission mode (4.16336.0 c227f4d5e over c8eb45883 v; regions-misc
// moved it from 3.6556.2 RR / p, lane w1-composer-pure from 2.42304.0 JI / d) on the host. The generated p is compared with the shipped text, the
// host layers run as a pure reducer, and the two hooks (permission-mode-resolution.mjs, source-bypass-permission.jsx)
// are rendered once with Vite SSR (hmr and ws off).
//
// Migration note (E11): 3.6556.2 keeps the folder picks under "epitaxy-folder-permission-mode-v2", seeded once from the
// 2.42304.0 "epitaxy-folder-permission-mode" map through OR, which drops a Bypass remembered on any local folder key.
// The host follows it: after the update a folder that remembered Bypass opens with the Settings default again (pick
// Bypass once more to remember it); its other picks carry over, and the v1 map is left untouched.
import './support/official-dom-at-load.mjs'; // U-ALL-FIX-1126 integration: cds-core (wave cc3) reads document at load
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import { resolvePermissionBaseMode } from '../src/generated/permission-mode/resolution.mjs';
import { extractPermissionMode, looseCount } from '../scripts/extract-permission-mode.mjs';
import {
  FOLDER_PERMISSION_KEY, FOLDER_PERMISSION_SEED_KEY, SCOPED_FOLDER_KEY, seedFolderPicks, SESSION_PERMISSION_KEY, SESSION_PERMISSION_LIMIT, readSessionModes, rememberSessionMode, writeSessionModes, draftFolderMove, folderPickWrites, initialPermissionLayers, permissionFolderKey, permissionLayersReducer,
  permissionOpeningKey, readFolderPicks, resolveOpeningMode, usePermissionModeLayers, writeFolderPicks,
} from '../src/permission-mode-resolution.mjs';
import { savedPermission } from '../electron/preferences.mjs';

const app = path.resolve(import.meta.dirname, '..');
const official = name => fs.readFileSync(path.join(app, '../reference/snapshots/claude-4.16336.0-20261104/ion-dist/assets/v1', name), 'utf8');
const v3 = name => fs.readFileSync(path.join(app, '../reference/snapshots/claude-3.6556.2-20261025-192807/ion-dist/assets/v1', name), 'utf8');
const previous = name => fs.readFileSync(path.join(app, '../reference/installed-2.42304.0-20261017/ion-dist/assets/v1', name), 'utf8');
const COMPOSER = 'c227f4d5e-DGDdGBTz.js', HELPERS = 'cf059c6df-B32mQ24C.js', RESOLVER = 'c8eb45883-Daa6ad-i.js';
const local = rel => fs.readFileSync(path.join(app, rel), 'utf8');
const count = (text, needle) => text.split(needle).length - 1;
const memoryStorage = (initial = {}) => {
  const memory = new Map(Object.entries(initial));
  return { memory, getItem: key => memory.get(key) ?? null, setItem: (key, value) => memory.set(key, String(value)), removeItem: key => memory.delete(key) };
};

let server, Bypass;
before(async () => {
  server = await createServer({ configFile: false, root: app, plugins: [react()], server: { middlewareMode: true, hmr: false, ws: false, watch: null }, appType: 'custom', logLevel: 'error' });
  Bypass = await server.ssrLoadModule('/src/source-bypass-permission.jsx');
});
after(async () => { await server?.close(); });

test('generated v is the shipped 4.16336.0 c8eb45883 v with its closure (byte slices, --check clean) and agrees with it on every layer combination', async () => {
  await extractPermissionMode({ check: true });
  const manifest = JSON.parse(local('src/generated/permission-mode/manifest.json'));
  assert.equal(manifest.referenceVersion, '4.16336.0');
  assert.equal(manifest.referenceSnapshot, 'snapshots/claude-4.16336.0-20261104');
  assert.deepEqual(Object.keys(manifest.bindings), ['a', 'g', '_', 'v']);
  assert.deepEqual({ ...manifest.bindings.v, sha256: undefined }, { source: RESOLVER, exportedAs: 'resolvePermissionBaseMode', chunkExport: 'c', sha256: undefined });
  for (const name of ['a', 'g', '_']) assert.equal(manifest.bindings[name].reachedFrom, 'v', name);
  const chunk = official(RESOLVER);
  assert.equal(count(chunk, 'baseMode:e??_(t??r??n??i,s),'), 1);
  assert.equal(count(chunk, 'heldPolicyCeiling:s'), 1);
  assert.equal(count(chunk, 'export{s as a,v as c,h as d,l as f,o as i,f as l,_ as n,p as o,m as r,c as s,a as t,u};'), 1);
  const table = 'a={plan:0,default:1,dontAsk:1,acceptEdits:2,auto:3,bypassPermissions:4}';
  assert.equal(count(chunk, table), 1);
  const at = chunk.indexOf('function g(e,t){'), body = chunk.slice(at, chunk.indexOf('export{', at));
  assert.ok(body.includes('function _(e,t){return t!==void 0&&g(e,t)?t:e}') && body.includes('function v({'));
  const shipped = new Function(`var ${table};${body}; return v;`)();
  const generated = local('src/generated/permission-mode/resolution.mjs');
  for (const name of ['a', 'g', '_', 'v']) assert.equal(manifest.bindings[name].sha256 !== undefined, true, name);
  assert.match(generated, /export \{ v as resolvePermissionBaseMode \};/);
  const values = { userChoice: [null, 'ask', 'plan'], userSettingsDefault: [undefined, 'acceptEdits'], folderChoice: [undefined, 'bypassPermissions'],
    repoSettingsDefault: [undefined, 'default'], globalPref: ['auto', 'acceptEdits'], consultedStoredGlobalPref: [null, 'auto'], storedPickLayersSettled: [false, true],
    heldPolicyCeiling: [undefined, 'default', 'acceptEdits'] };
  let combos = [{}];
  for (const [key, list] of Object.entries(values)) combos = combos.flatMap(combo => list.map(value => ({ ...combo, [key]: value })));
  assert.equal(combos.length, 3 * 3 * 2 ** 6);
  for (const combo of combos) assert.deepEqual(resolvePermissionBaseMode(combo), shipped(combo), JSON.stringify(combo));
  // Without a policy ceiling, v is the 3.6556.2 p (and the 2.42304.0 d) on every combination, host mode values included.
  const old = v3('c8eb45883-BdFVtK0i.js'), oldAt = old.indexOf('function p({'), p = new Function(`${old.slice(oldAt, old.indexOf('export{', oldAt))}; return p;`)();
  for (const combo of combos.filter(c => c.heldPolicyCeiling === undefined)) {
    const { heldPolicyCeiling, ...rest } = combo;
    assert.deepEqual(resolvePermissionBaseMode(combo), p(rest), JSON.stringify(combo));
    const host = { ...rest, folderChoice: rest.folderChoice && 'bypass', repoSettingsDefault: rest.repoSettingsDefault && 'ask' };
    assert.deepEqual(resolvePermissionBaseMode({ ...host, heldPolicyCeiling: undefined }), p(host), JSON.stringify(host));
  }
  // The order: userChoice, settings default, folder pick, repo default, global.
  const base = { userChoice: null, userSettingsDefault: undefined, repoSettingsDefault: undefined, folderChoice: undefined, globalPref: 'auto', consultedStoredGlobalPref: 'auto', storedPickLayersSettled: true };
  assert.equal(resolvePermissionBaseMode({ ...base, repoSettingsDefault: 'ask', folderChoice: 'acceptEdits' }).baseMode, 'acceptEdits');
  assert.equal(resolvePermissionBaseMode({ ...base, repoSettingsDefault: 'ask' }).baseModeSource, 'repo_settings_default_mode');
  assert.equal(resolvePermissionBaseMode({ ...base, userSettingsDefault: 'ask', folderChoice: 'acceptEdits' }).baseModeSource, 'settings_default_mode');
  // New in 4.16336.0: the policy ceiling caps every layer below the opening's own pick, never the pick itself.
  assert.equal(resolvePermissionBaseMode({ ...base, heldPolicyCeiling: 'acceptEdits' }).baseMode, 'acceptEdits');
  assert.equal(resolvePermissionBaseMode({ ...base, folderChoice: 'bypassPermissions', heldPolicyCeiling: 'default' }).baseMode, 'default');
  assert.equal(resolvePermissionBaseMode({ ...base, folderChoice: 'plan', heldPolicyCeiling: 'default' }).baseMode, 'plan');
  // default and dontAsk share a rank; g ranks a dontAsk ceiling above default, so default is capped to dontAsk, and a
  // default ceiling leaves dontAsk alone.
  assert.equal(resolvePermissionBaseMode({ ...base, globalPref: 'default', heldPolicyCeiling: 'dontAsk' }).baseMode, 'dontAsk');
  assert.equal(resolvePermissionBaseMode({ ...base, globalPref: 'dontAsk', heldPolicyCeiling: 'default' }).baseMode, 'dontAsk');
  assert.equal(resolvePermissionBaseMode({ ...base, userChoice: 'bypassPermissions', heldPolicyCeiling: 'default' }).baseMode, 'bypassPermissions');
  // Host: no managed policy, so the ceiling is undefined and the host's own mode values pass through unchanged.
  assert.equal(resolveOpeningMode({ folderChoice: 'bypass', globalPref: 'ask' }).mode, 'bypass');
  assert.match(local('src/permission-mode-resolution.mjs'), /storedPickLayersSettled: !!settled, heldPolicyCeiling: undefined \}\);/);
});

test('the c227f4d5e call sites the host adapter follows are pinned once each (looseFeature, R2)', () => {
  const manifest = JSON.parse(local('src/generated/permission-mode/manifest.json'));
  const composer = official(COMPOSER), helpers = official(HELPERS);
  assert.equal(manifest.pinMatch, 'looseFeature');
  assert.deepEqual(Object.keys(manifest.pins), [COMPOSER, HELPERS]);
  const pins = manifest.pins[COMPOSER];
  assert.ok(pins.length >= 13);
  for (const pin of pins) assert.equal(looseCount(composer, pin), 1, pin);
  for (const pin of manifest.pins[HELPERS]) assert.equal(looseCount(helpers, pin), 1, pin);
  // Every pin is also the shipped text verbatim (the loose match only matters for the next version).
  for (const pin of pins) assert.equal(count(composer, pin), 1, pin);
  for (const pin of manifest.pins[HELPERS]) assert.equal(count(helpers, pin), 1, pin);
  assert.ok(pins.includes('y=!!_&&u!=="approval_card"&&e!=="plan"&&!(e==="bypassPermissions"&&iH(_))'));
  assert.ok(pins.includes('jt.current=ir.current,Tt(e),y&&it(t=>({...t,[_]:e}))'));
  assert.ok(pins.includes('[rt,it]=kl("epitaxy-folder-permission-mode-v2",oH,sH),at=u?.originCwd'));
  assert.ok(pins.includes('function aH(e){return Object.fromEntries(Object.entries(e).filter(([e,t])=>t!=="bypassPermissions"||Gx(e)))}'));
  assert.ok(pins.includes('Ge=se?uy(E):void 0'));
  assert.ok(pins.some(pin => pin.includes('heldPolicyCeiling:Ge')));
  assert.ok(pins.some(pin => pin.includes('u=a!==null&&!Yx(a,{autoIsDefault:!1})&&(t===V||a==="plan")&&Y.includes(a)')));
  // The v1 key is now only the seed source; 2.42304.0 never had the v2 key.
  assert.equal(count(composer, '"epitaxy-folder-permission-mode"'), 1);
  assert.equal(count(previous('c227f4d5e-Ba-r--Rl.js'), 'epitaxy-folder-permission-mode-v2'), 0);
  // The global preference: only the auto-default nudge (P) writes it, and it is a GrowthBook-gated pref.
  assert.equal(count(composer, 'P=J2($,12,o,r)?K2($,12,o,r,()=>(r("auto"),o("auto"))):$[14]'), 1);
  assert.equal(count(composer, 'he=Zt("ccd_auto_default_mode"),J=Zt("ccr_auto_default_mode")'), 1);
});

test('host layers: opening and folder keys, which picks become the folder pick, the draft folder move', () => {
  assert.equal(permissionOpeningKey({}), 'draft:code');
  assert.equal(permissionOpeningKey({ surface: 'chat' }), 'draft:chat');
  assert.equal(permissionOpeningKey({ sessionId: 't1', surface: 'chat' }), 'session:t1');
  assert.equal(permissionFolderKey({ draftCwd: '/r/a' }), '/r/a');
  assert.equal(permissionFolderKey({ draftCwd: '' }), null);
  assert.equal(permissionFolderKey({ sessionId: 't', originCwd: '/r/a', sessionCwd: '/wt/x' }), '/r/a');
  assert.equal(permissionFolderKey({ sessionId: 't', sessionCwd: '/r/a/.claude/worktrees/x' }), '/r/a');
  assert.equal(permissionFolderKey({ sessionId: 't', draftCwd: '/r/b' }), null, 'a session never borrows the draft folder');
  assert.equal(folderPickWrites({ folderKey: '/r/a', value: 'acceptEdits' }), true);
  assert.equal(folderPickWrites({ folderKey: '/r/a', value: 'bypass' }), true);
  assert.equal(folderPickWrites({ folderKey: '/r/a', value: 'plan' }), false);
  assert.equal(folderPickWrites({ folderKey: '/r/a', value: 'ask', how: 'approval_card' }), false);
  assert.equal(folderPickWrites({ folderKey: null, value: 'ask' }), false);
  // 4.16336.0 (c227f4d5e Mt): a non-risky pick survives the move and is committed in the new folder; a pick made with no
  // folder and not yet committed is carried into the first one (not Plan, not Bypass into an fR key, not unconsented Auto).
  assert.deepEqual(draftFolderMove({ previous: null, next: '/r/a', userChoice: 'ask' }), { save: { key: '/r/a', value: 'ask' }, reset: false, commit: '/r/a' });
  assert.deepEqual(draftFolderMove({ previous: null, next: '/r/a', userChoice: 'ask', committed: '/r/z' }), { save: null, reset: false, commit: '/r/a' });
  assert.deepEqual(draftFolderMove({ previous: null, next: '/r/a', userChoice: 'plan' }), { save: null, reset: false, commit: '/r/a' });
  assert.deepEqual(draftFolderMove({ previous: '/r/a', next: '/r/b', userChoice: 'ask' }), { save: null, reset: false, commit: '/r/b' });
  assert.deepEqual(draftFolderMove({ previous: '/r/a', next: '/r/b', userChoice: 'acceptEdits' }), { save: null, reset: false, commit: '/r/b' });
  assert.deepEqual(draftFolderMove({ previous: '/r/a', next: null, userChoice: 'ask' }), { save: null, reset: false, commit: null });
  assert.deepEqual(draftFolderMove({ previous: '/r/a', next: '/r/a', userChoice: 'ask' }), { save: null, reset: false, commit: null });
  assert.deepEqual(draftFolderMove({ previous: '/r/a', next: '/r/b', userChoice: null }), { save: null, reset: false, commit: null });
  // The risky modes never follow the draft: Auto and Bypass are cleared on every move.
  assert.deepEqual(draftFolderMove({ previous: '/r/a', next: '/r/b', userChoice: 'auto', autoConsented: true }), { save: null, reset: true, commit: null });
  assert.deepEqual(draftFolderMove({ previous: '/r/a', next: '/r/b', userChoice: 'bypass' }), { save: null, reset: true, commit: null });
  assert.deepEqual(draftFolderMove({ previous: null, next: '/r/a', userChoice: 'auto' }), { save: null, reset: true, commit: null }, 'Auto without the consent is not remembered');
  assert.deepEqual(draftFolderMove({ previous: null, next: '/r/a', userChoice: 'auto', autoConsented: true }), { save: { key: '/r/a', value: 'auto' }, reset: true, commit: null });
});

test('host layers: a pick in folder A is A\'s pick only; a new draft in folder B shows the Settings default (the composer-14 scenario)', () => {
  let state = initialPermissionLayers({});
  const draft = permissionOpeningKey({});
  const resolve = (folderKey, globalPref = 'auto') => resolveOpeningMode({ userChoice: state.choices[draft] ?? null, folderChoice: folderKey ? state.folders[folderKey] : undefined, globalPref });
  state = permissionLayersReducer(state, { type: 'folder', openingKey: draft, folderKey: '/r/a' });
  assert.deepEqual(resolve('/r/a'), { mode: 'auto', source: 'global_pick', hasExplicitChoice: false });
  state = permissionLayersReducer(state, { type: 'pick', openingKey: draft, folderKey: '/r/a', value: 'acceptEdits', current: 'auto' });
  assert.deepEqual(state.choices, { [draft]: 'acceptEdits' });
  assert.deepEqual(state.folders, { '/r/a': 'acceptEdits' });
  assert.equal(resolve('/r/a').source, 'in_session_pick');
  assert.deepEqual(state.committedAt, { [draft]: '/r/a' }, 'the pick is committed in A (official jt)');
  // Folder B (4.16336.0): the draft's non-risky pick moves with it and is committed in B; B's own map is not written.
  state = permissionLayersReducer(state, { type: 'folder', openingKey: draft, folderKey: '/r/b' });
  assert.deepEqual(state.choices, { [draft]: 'acceptEdits' });
  assert.deepEqual(state.folders, { '/r/a': 'acceptEdits' });
  assert.deepEqual(state.committedAt, { [draft]: '/r/b' });
  assert.deepEqual(resolve('/r/b'), { mode: 'acceptEdits', source: 'in_session_pick', hasExplicitChoice: true });
  // A draft of another surface (never picked) in B: no pick and no folder pick for B, so the Settings default shows.
  const other = 'draft:chat';
  assert.deepEqual(resolveOpeningMode({ userChoice: state.choices[other] ?? null, folderChoice: state.folders['/r/b'], globalPref: 'auto' }), { mode: 'auto', source: 'global_pick', hasExplicitChoice: false });
  assert.equal(resolveOpeningMode({ userChoice: state.choices[other] ?? null, folderChoice: state.folders['/r/b'], globalPref: 'ask' }).mode, 'ask', 'the Settings default stays in effect');
  // A new Code draft in B: once the moved draft is sent (adopt, then entered) its pick leaves the draft:code opening,
  // and the next Code draft there shows the Settings default.
  let sent = permissionLayersReducer(state, { type: 'adopt', sessionId: 't-sent', openingKey: draft, mode: 'acceptEdits' });
  sent = permissionLayersReducer(sent, { type: 'entered', sessionId: 't-sent' });
  assert.deepEqual(sent.choices, {});
  assert.deepEqual(sent.committedAt, {});
  sent = permissionLayersReducer(sent, { type: 'folder', openingKey: draft, folderKey: '/r/b' });
  assert.deepEqual(resolveOpeningMode({ userChoice: sent.choices[draft] ?? null, folderChoice: sent.folders['/r/b'], globalPref: 'ask' }), { mode: 'ask', source: 'global_pick', hasExplicitChoice: false }, 'a new Code draft in B');
  // A risky pick does not move: Auto picked in B is cleared by the move back to A, which then shows A's pick.
  let risky = permissionLayersReducer(state, { type: 'pick', openingKey: draft, folderKey: '/r/b', value: 'auto', current: 'acceptEdits' });
  assert.deepEqual(risky.folders, { '/r/a': 'acceptEdits', '/r/b': 'auto' });
  risky = permissionLayersReducer(risky, { type: 'folder', openingKey: draft, folderKey: '/r/a', autoConsented: true });
  assert.deepEqual(risky.choices, {});
  assert.deepEqual(resolveOpeningMode({ userChoice: null, folderChoice: risky.folders['/r/a'], globalPref: 'auto' }), { mode: 'acceptEdits', source: 'folder_pick', hasExplicitChoice: true });
  assert.deepEqual(resolveOpeningMode({ userChoice: null, folderChoice: risky.folders['/r/b'], globalPref: 'ask' }), { mode: 'auto', source: 'folder_pick', hasExplicitChoice: true });
  // Back in A with the non-risky pick: it is still the draft's own pick.
  state = permissionLayersReducer(state, { type: 'folder', openingKey: draft, folderKey: '/r/a' });
  assert.deepEqual(resolve('/r/a'), { mode: 'acceptEdits', source: 'in_session_pick', hasExplicitChoice: true });
  // Plan is the opening's pick only; the approval card's pick never becomes the folder's; the same mode is no pick.
  state = permissionLayersReducer(state, { type: 'pick', openingKey: draft, folderKey: '/r/a', value: 'plan', current: 'acceptEdits' });
  assert.equal(resolve('/r/a').mode, 'plan');
  assert.deepEqual(state.folders, { '/r/a': 'acceptEdits' });
  state = permissionLayersReducer(state, { type: 'pick', openingKey: draft, folderKey: '/r/a', value: 'ask', how: 'approval_card', current: 'plan' });
  assert.deepEqual(state.folders, { '/r/a': 'acceptEdits' });
  const same = permissionLayersReducer(state, { type: 'pick', openingKey: draft, folderKey: '/r/a', value: 'ask', current: 'ask' });
  assert.equal(same, state);
  assert.equal(permissionLayersReducer(state, { type: 'pick', openingKey: draft, value: 'nope', current: 'ask' }), state);
  // A stored Plan folder pick is ignored (official Qe), as is a pick made before a folder carried into the first one.
  assert.equal(resolveOpeningMode({ folderChoice: 'plan', globalPref: 'ask' }).mode, 'ask');
  let fresh = permissionLayersReducer(initialPermissionLayers({}), { type: 'folder', openingKey: draft, folderKey: null });
  fresh = permissionLayersReducer(fresh, { type: 'pick', openingKey: draft, folderKey: null, value: 'ask', current: 'auto' });
  assert.deepEqual(fresh.folders, {});
  fresh = permissionLayersReducer(fresh, { type: 'folder', openingKey: draft, folderKey: '/r/c' });
  assert.deepEqual(fresh.folders, { '/r/c': 'ask' });
  assert.deepEqual(fresh.choices, { [draft]: 'ask' }, 'a non-risky pick stays the draft\'s pick (4.16336.0)');
  assert.deepEqual(fresh.committedAt, { [draft]: '/r/c' });
  // Once committed, a later first-folder move no longer carries it into another folder's map.
  fresh = permissionLayersReducer(fresh, { type: 'folder', openingKey: draft, folderKey: null });
  fresh = permissionLayersReducer(fresh, { type: 'folder', openingKey: draft, folderKey: '/r/d' });
  assert.deepEqual(fresh.folders, { '/r/c': 'ask' });
  assert.deepEqual(fresh.choices, { [draft]: 'ask' });
  // Auto picked with no folder: carried into the first folder only with the auto-mode consent, and cleared either way.
  for (const autoConsented of [false, true]) {
    let auto = permissionLayersReducer(initialPermissionLayers({}), { type: 'folder', openingKey: draft, folderKey: null });
    auto = permissionLayersReducer(auto, { type: 'pick', openingKey: draft, folderKey: null, value: 'auto', current: 'ask' });
    auto = permissionLayersReducer(auto, { type: 'folder', openingKey: draft, folderKey: '/r/e', autoConsented });
    assert.deepEqual(auto.folders, autoConsented ? { '/r/e': 'auto' } : {});
    assert.deepEqual(auto.choices, {});
  }
});

test('host layers: a running session is its own pick, else the mode it started with, else the Settings default; Bypass drops with the opt-in', () => {
  assert.deepEqual(resolveOpeningMode({ sessionId: 't', globalPref: 'acceptEdits', folderChoice: 'ask' }), { mode: 'acceptEdits', source: 'global_pick', hasExplicitChoice: false });
  assert.equal(resolveOpeningMode({ sessionId: 't', spawnMode: 'ask', globalPref: 'auto' }).mode, 'ask');
  assert.equal(resolveOpeningMode({ sessionId: 't', userChoice: 'plan', spawnMode: 'ask', globalPref: 'auto' }).mode, 'plan');
  assert.equal(resolveOpeningMode({ globalPref: 'bogus' }).mode, 'auto');
  const draft = permissionOpeningKey({});
  let state = initialPermissionLayers({ '/r/a': 'bypass', '/r/b': 'ask' });
  state = permissionLayersReducer(state, { type: 'pick', openingKey: draft, folderKey: '/r/b', value: 'acceptEdits', current: 'ask' });
  state = permissionLayersReducer(state, { type: 'adopt', sessionId: 't1', openingKey: draft, mode: 'acceptEdits' });
  assert.deepEqual(state.spawn, { t1: 'acceptEdits' });
  assert.equal(state.choices[draft], 'acceptEdits', 'a start beside the draft leaves the draft alone');
  state = permissionLayersReducer(state, { type: 'entered', sessionId: 't1' });
  assert.deepEqual(state.choices, {}, 'opening the session it became clears the draft opening');
  assert.equal(permissionLayersReducer(state, { type: 'entered', sessionId: 't1' }), state);
  state = permissionLayersReducer(state, { type: 'pick', openingKey: 'session:t1', folderKey: '/r/b', value: 'bypass', current: 'acceptEdits' });
  assert.deepEqual(state.folders, { '/r/a': 'bypass', '/r/b': 'bypass' }, 'a Bypass pick in a session is its folder\'s pick too (gn)');
  state = permissionLayersReducer(state, { type: 'purgeBypass' });
  assert.deepEqual(state.folders, {}, 'the opt-in turned off: no remembered Bypass survives (the initial /r/a one included)');
  assert.deepEqual(state.choices, {});
  assert.equal(permissionLayersReducer(state, { type: 'purgeBypass' }), state);
});

test('R4g fix: a session keeps its mode across a restart (host stand-in for kt = c?.permissionMode), a pick in it updates it, Bypass drops with the opt-in', () => {
  // Official: the running-session chain reads the session record's permissionMode before the spawn mode and the global.
  assert.equal(count(official(COMPOSER), 'Gt=u?.permissionMode,Kt=Mh(l?.type==="local"?l.id:null)'), 1);
  assert.equal(count(official(COMPOSER), 'let sn=X??(Kt?"bypassPermissions":void 0)??Gt??qt??F??null,cn;bb1:{if(l){cn=sn;break bb1}'), 1);
  const storage = memoryStorage();
  const draft = permissionOpeningKey({});
  let run = initialPermissionLayers(readFolderPicks(storage), readSessionModes(storage));
  run = permissionLayersReducer(run, { type: 'adopt', sessionId: 't1', openingKey: draft, mode: 'acceptEdits' });
  assert.deepEqual(run.sessions, { t1: 'acceptEdits' }, 'the mode a session starts with is recorded for it');
  run = permissionLayersReducer(run, { type: 'pick', openingKey: 'session:t1', folderKey: '/r/a', value: 'ask', current: 'acceptEdits' });
  assert.deepEqual(run.sessions, { t1: 'ask' }, 'an in-session Mode-menu pick becomes the session\'s mode');
  run = permissionLayersReducer(run, { type: 'pick', openingKey: draft, folderKey: '/r/b', value: 'plan', current: 'ask' });
  assert.deepEqual(run.sessions, { t1: 'ask' }, 'a draft pick is not a session mode');
  assert.equal(writeSessionModes(storage, run.sessions), true);
  // Restart: in-memory picks and spawn modes are gone; the recorded mode wins over the Settings default.
  const restarted = initialPermissionLayers(readFolderPicks(storage), readSessionModes(storage));
  assert.deepEqual(restarted.spawn, {});
  assert.deepEqual(resolveOpeningMode({ sessionId: 't1', sessionMode: restarted.sessions.t1, globalPref: 'auto' }), { mode: 'ask', source: 'session_mode', hasExplicitChoice: false });
  assert.equal(resolveOpeningMode({ sessionId: 't0', sessionMode: restarted.sessions.t0, globalPref: 'auto' }).mode, 'auto', 'a session with no record: the Settings default');
  assert.equal(resolveOpeningMode({ sessionId: 't1', userChoice: 'plan', sessionMode: 'ask', spawnMode: 'auto' }).mode, 'plan', 'q first');
  assert.equal(resolveOpeningMode({ sessionId: 't1', sessionMode: 'ask', spawnMode: 'auto' }).mode, 'ask', '_t before l');
  // Storage hygiene and the cap.
  assert.deepEqual(readSessionModes(memoryStorage({ [SESSION_PERMISSION_KEY]: JSON.stringify({ a: 'ask', b: 'bogus', '': 'auto' }) })), { a: 'ask' });
  assert.deepEqual(readSessionModes({ getItem() { throw new Error('denied'); } }), {});
  assert.equal(writeSessionModes({ setItem() { throw new Error('full'); } }, {}), false);
  let many = {};
  for (let i = 0; i <= SESSION_PERMISSION_LIMIT; i++) many = rememberSessionMode(many, 's' + i, 'ask');
  assert.equal(Object.keys(many).length, SESSION_PERMISSION_LIMIT);
  assert.equal(many.s0, undefined, 'the oldest session drops first');
  many = rememberSessionMode(many, 's1', 'plan');
  assert.deepEqual(Object.keys(many).at(-1), 's1', 'a re-recorded session becomes the newest');
  // Bypass: a recorded Bypass session mode does not survive the opt-in turning off.
  let bypassed = permissionLayersReducer(initialPermissionLayers({}, { t1: 'bypass', t2: 'ask' }), { type: 'purgeBypass' });
  assert.deepEqual(bypassed.sessions, { t2: 'ask' });
  assert.equal(permissionLayersReducer(bypassed, { type: 'purgeBypass' }), bypassed);
});

test('E11: the v2 folder map is seeded once from v1 without any local Bypass (OR), v1 untouched; v2 wins once stored', () => {
  assert.equal(FOLDER_PERMISSION_KEY, 'epitaxy-folder-permission-mode-v2');
  assert.equal(FOLDER_PERMISSION_SEED_KEY, 'epitaxy-folder-permission-mode');
  // fR (4.16336.0: cf059c6df _, imported by c227f4d5e as Gx) is the shipped regex, byte for byte.
  assert.equal(count(official(HELPERS), `function _(e){return${SCOPED_FOLDER_KEY}.test(e)}`), 1);
  assert.equal(count(official(COMPOSER), 'i as Gx,'), 1);
  const v1 = JSON.stringify({ '/r/a': 'bypass', '/r/b': 'acceptEdits', '/r/c': 'ask', '/r/d': 'auto', '/r/e': 'plan', '/r/f': 'bogus' });
  const storage = memoryStorage({ [FOLDER_PERMISSION_SEED_KEY]: v1 });
  assert.deepEqual(readFolderPicks(storage), { '/r/b': 'acceptEdits', '/r/c': 'ask', '/r/d': 'auto', '/r/e': 'plan' });
  assert.equal(storage.memory.get(FOLDER_PERMISSION_KEY), '{"/r/b":"acceptEdits","/r/c":"ask","/r/d":"auto","/r/e":"plan"}', 'the seed is stored as v2');
  assert.equal(storage.memory.get(FOLDER_PERMISSION_SEED_KEY), v1, 'v1 is only read');
  // Once v2 exists it is the map: a later v1 change, or a Bypass picked again, is not re-seeded away.
  storage.memory.set(FOLDER_PERMISSION_SEED_KEY, JSON.stringify({ '/r/z': 'ask' }));
  assert.equal(writeFolderPicks(storage, { '/r/a': 'bypass' }), true);
  assert.deepEqual(readFolderPicks(storage), { '/r/a': 'bypass' });
  // OR keeps Bypass only on fR keys (remote, remote-env, remote-session, scratch, ssh, wsl); the host has none.
  assert.deepEqual(seedFolderPicks({ 'ssh:[h]:22:/x': 'bypass', 'wsl:Ubuntu:/x': 'bypass', 'scratch:': 'bypass', '/x': 'bypass', '/y': 'ask' }),
    { 'ssh:[h]:22:/x': 'bypass', 'wsl:Ubuntu:/x': 'bypass', 'scratch:': 'bypass', '/y': 'ask' });
  // No v1 (or a v1 that is not an object): nothing is seeded and nothing is written (official map → void 0).
  const empty = memoryStorage();
  assert.deepEqual(readFolderPicks(empty), {});
  assert.equal(empty.memory.has(FOLDER_PERMISSION_KEY), false);
  const array = memoryStorage({ [FOLDER_PERMISSION_SEED_KEY]: '[1]' });
  assert.deepEqual(readFolderPicks(array), {});
  assert.equal(array.memory.has(FOLDER_PERMISSION_KEY), false);
  // The pick and the folder move follow DR / fR (never true for a host folder).
  assert.equal(folderPickWrites({ folderKey: 'scratch:', value: 'bypass' }), false);
  assert.equal(folderPickWrites({ folderKey: 'remote-env:e1', value: 'bypass' }), false);
  assert.equal(folderPickWrites({ folderKey: 'remote-env:e1', value: 'ask' }), true);
  assert.deepEqual(draftFolderMove({ previous: null, next: 'ssh:[h]:22:/x', userChoice: 'bypass' }), { save: null, reset: true, commit: null });
  assert.deepEqual(draftFolderMove({ previous: null, next: '/r/a', userChoice: 'bypass' }), { save: { key: '/r/a', value: 'bypass' }, reset: true, commit: null });
});

test('folder picks persist under the official key; bad entries and broken storage read as none', () => {
  const storage = memoryStorage({ [FOLDER_PERMISSION_KEY]: JSON.stringify({ '/r/a': 'ask', '/r/b': 'bogus', '': 'auto' }) });
  assert.deepEqual(readFolderPicks(storage), { '/r/a': 'ask' });
  assert.equal(writeFolderPicks(storage, { '/r/c': 'plan' }), true);
  assert.equal(storage.memory.get(FOLDER_PERMISSION_KEY), '{"/r/c":"plan"}');
  assert.deepEqual(readFolderPicks(memoryStorage({ [FOLDER_PERMISSION_KEY]: '[1]' })), {});
  assert.deepEqual(readFolderPicks({ getItem() { throw new Error('denied'); } }), {});
  assert.deepEqual(readFolderPicks(null), {});
  assert.equal(writeFolderPicks({ setItem() { throw new Error('full'); } }, {}), false);
});

test('the hooks together: the draft reads its folder pick, the Settings default elsewhere, and Bypass stays behind the opt-in', () => {
  const storage = memoryStorage({ [FOLDER_PERMISSION_KEY]: JSON.stringify({ '/r/a': 'acceptEdits', '/r/x': 'bypass' }) });
  const seen = [];
  function Probe({ folder, sessionId = null, globalPref, enabled = true }) {
    const layers = usePermissionModeLayers({ globalPref, sessionId, folder, storage });
    const bypass = Bypass.useBypassPermission({ permission: globalPref, enabled, mode: 'code', sessionKey: sessionId, cwd: folder, connectionKey: 'c', layers, onChange: (...args) => seen.push(args) });
    return React.createElement('i', { 'data-mode': bypass.permission, 'data-layer': layers.mode, 'data-source': layers.source, 'data-other': bypass.forSession('t9', null) });
  }
  const render = props => Object.fromEntries([...renderToString(React.createElement(Probe, props)).matchAll(/data-(\w+)="([^"]*)"/g)].map(match => [match[1], match[2]]));
  assert.deepEqual(render({ folder: '/r/a', globalPref: 'auto' }), { mode: 'acceptEdits', layer: 'acceptEdits', source: 'folder_pick', other: 'auto' });
  assert.deepEqual(render({ folder: '/r/b', globalPref: 'ask' }), { mode: 'ask', layer: 'ask', source: 'global_pick', other: 'ask' });
  assert.deepEqual(render({ folder: '/r/a', sessionId: 't1', globalPref: 'plan' }), { mode: 'plan', layer: 'plan', source: 'global_pick', other: 'plan' });
  // A remembered Bypass folder pick applies only while Bypass is available; without the opt-in it reads as Auto.
  assert.equal(render({ folder: '/r/x', globalPref: 'ask' }).mode, 'bypass');
  assert.deepEqual(render({ folder: '/r/x', globalPref: 'ask', enabled: false }), { mode: 'auto', layer: 'bypass', source: 'folder_pick', other: 'ask' });
  // A saved Settings default of Bypass (the pre-migration remembered mode) still applies everywhere while opted in.
  assert.deepEqual(render({ folder: '/r/b', globalPref: 'bypass' }), { mode: 'bypass', layer: 'bypass', source: 'global_pick', other: 'bypass' });
  assert.equal(savedPermission({ permission: 'acceptEdits' }), 'acceptEdits');
  // R4g fix: after a restart the hook reads a session's recorded mode, for the open session and for forSession.
  const recorded = memoryStorage({ [SESSION_PERMISSION_KEY]: JSON.stringify({ t1: 'ask', t9: 'acceptEdits' }) });
  function Restarted({ sessionId }) {
    const layers = usePermissionModeLayers({ globalPref: 'auto', sessionId, folder: '/r/a', storage: recorded });
    const bypass = Bypass.useBypassPermission({ permission: 'auto', enabled: true, mode: 'code', sessionKey: sessionId, cwd: '/r/a', connectionKey: 'c', layers, onChange: () => {} });
    return React.createElement('i', { 'data-mode': bypass.permission, 'data-source': layers.source, 'data-other': bypass.forSession('t9', null) });
  }
  const restarted = Object.fromEntries([...renderToString(React.createElement(Restarted, { sessionId: 't1' })).matchAll(/data-(\w+)="([^"]*)"/g)].map(match => [match[1], match[2]]));
  assert.deepEqual(restarted, { mode: 'ask', source: 'session_mode', other: 'acceptEdits' });
  // E11 after the update: only the v1 map exists; its Bypass folder now shows the Settings default, its Accept edits stays.
  const updated = memoryStorage({ [FOLDER_PERMISSION_SEED_KEY]: JSON.stringify({ '/r/x': 'bypass', '/r/a': 'acceptEdits' }) });
  function Updated({ folder }) {
    const layers = usePermissionModeLayers({ globalPref: 'ask', folder, storage: updated });
    return React.createElement('i', { 'data-mode': layers.mode, 'data-source': layers.source });
  }
  const show = folder => Object.fromEntries([...renderToString(React.createElement(Updated, { folder })).matchAll(/data-(\w+)="([^"]*)"/g)].map(match => [match[1], match[2]]));
  assert.deepEqual(show('/r/x'), { mode: 'ask', source: 'global_pick' });
  assert.deepEqual(show('/r/a'), { mode: 'acceptEdits', source: 'folder_pick' });
  assert.equal(updated.memory.get(FOLDER_PERMISSION_KEY), '{"/r/a":"acceptEdits"}');
});

test('the bypass hook hands picks to the layers: Mode-menu picks plainly, the approval card\'s marked approval_card', () => {
  const seen = [], adopted = [];
  const layers = { mode: 'ask', modeFor: id => id === 't2' ? 'acceptEdits' : 'ask', adoptSession: id => adopted.push(id) };
  let hook;
  function Probe() { hook = Bypass.useBypassPermission({ permission: 'auto', enabled: true, mode: 'code', sessionKey: null, cwd: '/r/a', connectionKey: 'c', layers, onChange: (...args) => seen.push(args) }); return null; }
  renderToString(React.createElement(Probe));
  assert.equal(hook.permission, 'ask', 'the layered mode, not the Settings default');
  assert.equal(hook.forSession('t2', null), 'acceptEdits');
  hook.select('plan');
  hook.adopt('acceptEdits');
  hook.adoptSession('t3');
  assert.deepEqual(seen, [['plan'], ['acceptEdits', 'approval_card']]);
  assert.deepEqual(adopted, ['t3']);
});

test('main.jsx wiring: the layers feed the bypass hook, a pick goes to the layers, /plan picks Plan, Settings keeps the default', () => {
  const main = local('src/main.jsx');
  for (const needle of [
    "import { usePermissionModeLayers, permissionFolderKey } from './permission-mode-resolution.mjs';",
    'const permissionLayers = usePermissionModeLayers({ globalPref: permission, settled: initSettled, sessionId: current, surface: mode, bypassOptIn,',
    'folder: permissionFolderKey({ sessionId: current, originCwd: sessionMetadata[current]?.originCwd, sessionCwd: sessions.find(s => s.id === current)?.cwd, draftCwd: cwd }) });',
    'layers: permissionLayers, onChange: (value, how) => permissionLayers.pick(value, how)});',
    "if(plan.switchToPlan)bypassMode.select('plan');",
    'setPermission(savedPermission(b.config));',
  ]) assert.equal(count(main, needle), 1, needle);
  assert.equal(count(main, 'preference("permission"'), 0);
  assert.equal(count(main, "updatePreferences({permission:"), 0);
  // Settings' Default permission mode still saves the global preference (the layer every opening falls back to).
  assert.match(local('src/source-settings.jsx'), /onChange=\{value=>save\('permission',value,'permissions'\)\}/);
});

test('cross-surface forSession: navigating from Chat or Cowork into a Code session preserves its Bypass mode', () => {
  const storage = memoryStorage({ [SESSION_PERMISSION_KEY]: JSON.stringify({ codeSession: 'bypass', chatSession: 'bypass' }) });
  let hook;
  function Probe({ surface }) {
    const layers = usePermissionModeLayers({ globalPref: 'bypass', sessionId: 'chatSession', surface, folder: '/r/a', storage });
    hook = Bypass.useBypassPermission({ permission: 'bypass', enabled: true, mode: surface, sessionKey: 'chatSession', cwd: '/r/a', connectionKey: 'c', layers, onChange: () => {} });
    return null;
  }
  renderToString(React.createElement(Probe, { surface: 'chat' }));
  // While the current render is still in Chat/Cowork, openSession(..., targetSurface='code') queries forSession(id, cwd, 'code').
  assert.equal(hook.permission, 'auto', 'Bypass is not active on the Chat surface itself');
  assert.equal(hook.forSession('codeSession', '/r/a'), 'auto', 'defaults to current render surface when omitted');
  assert.equal(hook.forSession('codeSession', '/r/a', 'code'), 'bypass', 'preserves Bypass when targeting a Code session from Chat');
  assert.equal(hook.forSession('codeSession', '/r/a', 'cowork'), 'auto', 'Cowork target still clamps remembered Bypass to Auto');

  const main = local('src/main.jsx');
  assert.equal(count(main, 'bypassMode.forSession(id, known?.cwd || cwd, targetSurface)'), 2, 'openSession and ensureResumed pass targetSurface');
  assert.equal(count(main, 'bypassMode.forSession(target.id, target.cwd, targetSurface)'), 1, 'fork passes targetSurface');
});

test('reload/language-switch init: forSession reads liveConfig before boot re-render and restoreWindowLayout uses navigateRef', () => {
  const storage = memoryStorage({ [SESSION_PERMISSION_KEY]: JSON.stringify({ bypassSession: 'bypass' }) });
  let liveBootConfig = null;
  let hook;
  function Probe() {
    const layers = usePermissionModeLayers({ globalPref: 'auto', settled: false, sessionId: null, surface: 'code', folder: '/r/a', storage });
    hook = Bypass.useBypassPermission({
      permission: 'auto',
      enabled: false,
      mode: 'code',
      sessionKey: null,
      cwd: '/r/a',
      connectionKey: 'c',
      liveConfig: () => liveBootConfig ? { enabled: liveBootConfig.allowBypassPermissions === true, globalPref: savedPermission(liveBootConfig) } : null,
      layers,
      onChange: () => {},
    });
    return null;
  }
  renderToString(React.createElement(Probe));
  // Before boot arrives, Bypass opt-in is unknown (false), so remembered Bypass clamps to Auto.
  assert.equal(hook.forSession('bypassSession', '/r/a', 'code'), 'auto');
  // Once init() receives boot (synchronously updating bootRef before React commits the re-render),
  // even the mount-render closure preserves Bypass for both recorded sessions and global default Bypass.
  liveBootConfig = { allowBypassPermissions: true, permission: 'bypass' };
  assert.equal(hook.forSession('bypassSession', '/r/a', 'code'), 'bypass', 'preserves recorded session Bypass before re-render');
  assert.equal(hook.forSession('unrecordedSession', '/r/a', 'code'), 'bypass', 'preserves global default Bypass before re-render');
  assert.equal(hook.forSession('bypassSession', '/r/a', 'chat'), 'auto', 'non-Code surface still clamps Bypass to Auto');

  const main = local('src/main.jsx');
  assert.equal(count(main, 'if (known(layout?.current)) (navigateRef.current ?? navigate)(layout.current);'), 1, 'restoreWindowLayout invokes latest navigate via navigateRef');
  assert.equal(count(main, 'if (side > 0 && initialSession && b.connected) (navigateRef.current ?? navigate)(initialSession);'), 1, 'split-side init invokes latest navigate via navigateRef');
});
