// ui-display-bugcheck-20261210 D-11 (g8-composer-chin): on the presets Home draft the environment bar's permission trigger
// labels itself like 4.16336.0 Hye — X5 EnvironmentTriggerLabel (`flex min-w-0 items-center gap-1` over a `truncate`
// span) — and not with the chin's j6 (`grid grid-cols-[minmax(0,1fr)]`). j6's 0 min-content track made the bar's pickers
// group under-count its min-content, so a long folder name ran the folder chip under the model trigger at ~600 / ~900
// wide. An open session's chin keeps j6. SSR of the composer; nothing opens a window (GUI check:
// analysis/ui-display-bugcheck-20261210/fixes/g8-composer-chin/probe.mjs).
import './support/official-dom-at-load.mjs';
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';

const app = path.resolve(import.meta.dirname, '..');
const h = React.createElement;
let server, C, Row;
before(async () => {
  server = await createServer({ configFile: false, root: app, plugins: [react()], server: { middlewareMode: true, hmr: false, ws: false, watch: null }, appType: 'custom', logLevel: 'error' });
  C = await server.ssrLoadModule('/src/source-composer.jsx');
  Row = await server.ssrLoadModule('/src/source-composer-row-chin.jsx');
});
after(() => server?.close());
const noop = () => {};
const LONG = '/tmp/fixture/an-extremely-long-project-directory-name-for-layout-testing-without-any-spaces-0123456789';
const render = (props) => renderToStaticMarkup(h(C.SourceComposer, {
  draft: '', setDraft: noop, onSubmit: noop, onMenu: noop, onStop: noop, running: false, sending: false, permission: 'auto',
  model: { model: 'fixture', displayName: 'Fixture', supportedReasoningEfforts: [{ reasoningEffort: 'low' }, { reasoningEffort: 'high' }] },
  effort: 'high', workdir: LONG, showContext: true, environmentMenu: true, ...props }));
const permissionButton = (html) => {
  const at = html.indexOf('sc-permission');
  assert.ok(at >= 0, 'permission trigger rendered');
  const start = html.lastIndexOf('<button', at);
  return html.slice(start, html.indexOf('</button>', start) + 9);
};
const J6_GRID = 'grid grid-cols-[minmax(0,1fr)]';

test('D-11: the environment bar permission trigger uses the X5 flex + truncate label, not the j6 grid', () => {
  const html = render({});
  assert.match(html, /data-testid="epitaxy-environment-bar"/);
  const mode = html.slice(html.indexOf('data-testid="environment-bar-mode"'));
  const button = permissionButton(mode);
  assert.match(button, /data-testid="environment-row-permission"/);
  assert.ok(!button.includes(J6_GRID), `no j6 grid label in the bar: ${button}`);
  assert.match(button, /<span class="flex min-w-0 items-center gap-1 ?"><span class="truncate">Auto<\/span><\/span>/, button);
});

test('D-11: the bar label keeps the Manual warning tone and its hidden description', () => {
  const html = renderToStaticMarkup(h(Row.ComposerModeTrigger, { bar: true, label: 'Manual', warning: true, description: 'Auto is available', tooltip: false }));
  assert.match(html, /<span class="flex min-w-0 items-center gap-1 text-warning">/);
  assert.match(html, /<span id="[^"]+" hidden="">Auto is available<\/span><span class="truncate">Manual<\/span>/);
  const idMatch = /aria-describedby="([^"]+)"/.exec(html);
  assert.ok(idMatch && html.includes(`id="${idMatch[1]}"`), 'described by the hidden description');
  // Disabled drops the warning tone and the description, as k6 / j6 do.
  const disabled = renderToStaticMarkup(h(Row.ComposerModeTrigger, { bar: true, label: 'Manual', warning: true, description: 'x', disabled: true, tooltip: false }));
  assert.doesNotMatch(disabled, /text-warning|aria-describedby|hidden=""/);
});

test('D-11: an open session chin keeps the chin j6 label', () => {
  const session = render({ showContext: false });
  assert.doesNotMatch(session, /epitaxy-environment-bar/);
  assert.ok(permissionButton(session).includes(J6_GRID), 'the chin keeps j6');
  assert.ok(renderToStaticMarkup(h(Row.ComposerModeTrigger, { label: 'Auto', tooltip: false })).includes(J6_GRID));
});
