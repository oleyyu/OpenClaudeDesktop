import './support/official-dom-at-load.mjs'; // U-ALL-FIX-1126 integration: cds-core (wave cc3) reads document at load
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import { extractFolderPickerV4, ROOTS, ROOT_PINS, HOST_ADAPTERS, LINKED_AREAS, CDS_CORE_MANIFEST_SHA256, ADAPTER_FILE } from '../scripts/extract-composer-folder-picker-v4.mjs';

// composer fix2 (U-ALL-FIX-1126 新增第 8 题): the 4.16336.0 Cowork folder picker (shared-8 LY, reached through UY and
// shared-19 nw) cut into its own graph (scripts/extract-composer-folder-picker-v4.mjs -> src/generated/
// composer-folder-picker-v4, CoworkFolderPicker). Source checks (manifest, pins, the raw call site, --check, D1 links,
// the host answers in src/source-composer-folder-picker-adapters.jsx) and the hub home chin's SSR markup through Vite.
const app = path.resolve(import.meta.dirname, '..');
const ion = path.resolve(app, '../reference/snapshots/claude-4.16336.0-20261104/ion-dist/assets/v1');
const official = name => fs.readFileSync(path.join(ion, name), 'utf8');
const local = rel => fs.readFileSync(path.join(app, rel), 'utf8');
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const out = 'src/generated/composer-folder-picker-v4';
const manifest = JSON.parse(local(`${out}/manifest.json`));
const provenance = JSON.parse(local(`${out}/provenance.json`));

test('manifest: 4.16336.0 contract, cds-core pin, LY\'s closure (3 modules, 21 bindings), linked graphs', () => {
  assert.equal(manifest.referenceVersion, '4.16336.0');
  assert.equal(manifest.generator, 'scripts/extract-composer-folder-picker-v4.mjs');
  assert.equal(manifest.adapterModule, ADAPTER_FILE);
  assert.equal(sha(fs.readFileSync(path.join(app, 'src/generated/cds-core/manifest.json'))), CDS_CORE_MANIFEST_SHA256);
  assert.equal(provenance.sharedGraph.area, 'cds-core');
  assert.equal(provenance.sharedGraph.manifestSha256, CDS_CORE_MANIFEST_SHA256);
  assert.deepEqual(manifest.modules.map(m => m.target).sort(), ['cowork-folder-picker.mjs', 'shared-5.mjs', 'shared-92.mjs']);
  // pass 2 Core (U-ALL-FIX-1126, D1): shared-92 mk (path basename) is linked from its one owner r3b-tasks (pathBasename), not
  // cut here. (was: 22 bindings; LINKED_AREAS without r3b-tasks)
  assert.equal(manifest.modules.reduce((n, m) => n + m.bindings.length, 0), 21);
  assert.ok(!manifest.modules.some(m => m.bindings.some(b => `${m.source}#${b.name}` === 'shared-92-BOgyxePb.js#mk')));
  assert.deepEqual(LINKED_AREAS, ['routines-shared-v4', 'code-composer-v4', 'files-changes-v4', 'session-rail-kit-v4', 'r3b-tasks']);
  for (const area of LINKED_AREAS) assert.equal(provenance.linkedAreas[area], sha(fs.readFileSync(path.join(app, 'src/generated', area, 'manifest.json'))), area);
});

test('root: LY is the one declaration carrying its features (unexported), its raw declaration pinned', () => {
  const chunk = official('shared-8-BqfCbkJd.js');
  assert.equal(ROOTS['shared-8-BqfCbkJd.js'].LY.name, 'CoworkFolderPicker');
  const [root] = provenance.roots;
  assert.deepEqual({ file: root.file, local: root.local, export: root.export, pinned: root.pinned }, { file: 'shared-8-BqfCbkJd.js', local: 'LY', export: null, pinned: true });
  assert.equal(root.declarationSha256, ROOT_PINS['shared-8-BqfCbkJd.js#LY']);
  // UY (the Cowork composer's caller) and the hub home's nw reach LY; the raw call site is pinned once.
  assert.equal(chunk.split('showOutline:!1,multiSelect:').length - 1, 1);
  assert.equal(chunk.split('defaultMessage:"Work in a project or folder",id:"eTP2WIUJLu"').length - 1, 1);
  assert.match(local(`${out}/cowork-folder-picker.mjs`), /export \{ LY as CoworkFolderPicker \};/);
});

test('host answers: each adapter export exists and its original is pinned', async () => {
  const adapters = local(ADAPTER_FILE);
  for (const [original, spec] of Object.entries(HOST_ADAPTERS)) {
    assert.match(adapters, new RegExp(`\\b${spec.name}\\b`), `${original} → ${spec.name}`);
    const entry = provenance.adapters.find(a => a.original === original);
    assert.ok(entry?.pinned, original);
  }
  // The popup draws the c2b3e8506 copy with its official ids (folders header, browse row) and the local project rows.
  for (const id of ['8ILyTUAKTa', 'lhYeghbH/7', 'pUw3V25bbE', 'YjjTU9NztP']) {
    assert.match(adapters, new RegExp(`id: "${id.replace('/', '\\/')}"`));
    assert.match(official('c2b3e8506-DDera_r-.js'), new RegExp(`id:"${id.replace('/', '\\/')}"`));
  }
  assert.match(adapters, /chatProjects\.map\(project => <CdsDropdown\.Item/);
});

test('the generator is current (--check)', async () => {
  const manifestNow = await extractFolderPickerV4({ check: true });
  assert.equal(manifestNow.referenceVersion, '4.16336.0');
});

// SSR (Vite): the hub home chin renders LY through the host composer. Loaded lazily so the source checks above do not
// depend on the SSR graph's load-time globals.
let server;
after(async () => { await server?.close(); });
const noop = () => {};
const Input = ({ inputRef, ...rest }) => React.createElement('div', rest);
async function composer() {
  server ??= await createServer({ configFile: false, root: app, plugins: [react()],
    server: { middlewareMode: true, hmr: false, ws: false, watch: null }, appType: 'custom', logLevel: 'error' });
  return server.ssrLoadModule('/src/source-chat-composer.jsx');
}
const render = (C, props) => renderToStaticMarkup(React.createElement(C.SourceChatComposer, {
  editorNode: React.createElement(Input, { className: 'sc-input', contentEditable: true, placeholder: 'How can I help you today?' }),
  draft: '', scope: 'chat:fixture', mode: 'chat', onMenu: noop, onStop: noop, onFolder: noop,
  disabled: false, busy: false, sending: false, canSend: false, showStop: false,
  model: { model: 'fixture', displayName: 'Fixture' }, permission: 'auto', ...props }));
const chinOf = html => html.slice(html.indexOf('data-cds="ChatComposerChin"'));

test('SSR: kw\'s Cowork leading is LY (plain ghost trigger, no icon, caret hidden) + the new-task permission trigger', async () => {
  const C = await composer();
  const empty = chinOf(render(C, { mode: 'cowork' }));
  // No folder and no projects: LY's `!Xe && Ye` arm — the trigger alone, a press browses.
  assert.match(empty, /<span data-picker-label="true" class="truncate">Project or folder<\/span>/);
  assert.doesNotMatch(empty, /data-cds-icon-only="" [^>]*aria-label="Project or folder"/);
  assert.match(empty, /min-w-0 shrink max-w-\[max\(7rem,100cqw-14rem\)\]/, 'LY plainTrigger without outline');
  const picked = chinOf(render(C, { mode: 'cowork', workdir: '/Users/me/notes' }));
  assert.match(picked, / bg-neutral min-w-0 shrink max-w-\[max\(7rem,100cqw-14rem\)\]"/, 'selectionChip: the chosen folder is a chip');
  assert.match(picked, /<span data-picker-label="true" class="truncate">notes<\/span>/);
  // 6.28899.6 shared-48 Ry (composer-02): aria-labelledby a hidden "Permission mode: {mode}" span.
  assert.match(picked, /<span hidden="" id="[^"]*-permission-label">Permission mode: Auto<\/span>/);
});

test('SSR: the Chat page is Mw → Aw: the project slot, the spacer, FQ with the permission slot before the ring', async () => {
  const C = await composer();
  const chin = chinOf(render(C, { projectPicker: { projects: [{ id: 'p1', name: 'Atlas' }], selectedId: 'p1', onPick: noop } }));
  assert.match(chin, /data-chorus-chin-open=""/);
  // 6.28899.6 shared-19 db / ub (composer-01, generated/composer-v6/hub-chin.mjs): row > contents frame > contents > pickers
  // ("flex flex-1 items-center gap-1 …" + words "min-w-0") holding the project slot and the spacer; the end group is its own div.
  assert.match(chin, /<div class="flex min-w-0 flex-1 items-center gap-2"><div class="contents"><div class="contents"><div class="flex flex-1 items-center gap-1 \[&amp;&gt;button\]:shrink-0 \[&amp;&gt;span&gt;button\]:shrink-0 min-w-0"><div data-home-project-slot="true" class="min-w-0 shrink-\[999\] empty:hidden">/);
  assert.match(chin, /<span data-picker-label="true" class="truncate">Atlas<\/span>/);
  // web-live-482626c0a9 shared-160-Dzkxqkyf.js#mt: dead measuring spacer span removed (was: assert.match(chin, /<span aria-hidden="true" class="-ms-1 min-w-0 flex-1 self-stretch"><\/span>/)).
  assert.doesNotMatch(chin, /-ms-1 min-w-0 flex-1 self-stretch/);
  assert.match(chin, /<div class="flex min-w-0 items-center \[&amp;_\[data-chorus-callout=model-selector\]\]:min-w-12"><div class="group\/chin-end ms-auto flex min-w-0 items-center gap-1">/);
  // web-live-482626c0a9 shared-160-Dzkxqkyf.js#Ct: slot uses *:col-start-1 *:row-start-1 (matching compiled CSS) and drops yields
  // (was: <div data-hub-permission-slot="" class="relative grid place-items-center [&>*]:col-start-1 [&>*]:row-start-1 shrink-0">).
  assert.match(chin, /<div data-hub-permission-slot="" class="grid shrink-0 place-items-center \*:col-start-1 \*:row-start-1">/);
  // cw: one invisible inert sizer per mode of ow = el("cowork", { auto: !0 }) — Manual, Auto (fix4 permission-capsule) —
  // then the trigger.
  assert.equal((chin.match(/<div aria-hidden="true" inert="" class="invisible flex">/g) ?? []).length, 2);
  assert.deepEqual([...chin.matchAll(/<div aria-hidden="true" inert="" class="invisible flex"><button[^>]*>[\s\S]*?<span class="truncate">([^<]*)<\/span>/g)].map(m => m[1]), ['Manual', 'Auto']);
  assert.ok(chin.indexOf('model-selector-dropdown') < chin.indexOf('data-hub-permission-slot'), 'FQ: AK, then beforeRing');
});
