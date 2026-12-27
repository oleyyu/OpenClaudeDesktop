import './support/official-dom-at-load.mjs'; // cds-core reads document at load
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import { chatHubPermission, chatHubPermissionMessages, chatHubPermissionModes } from '../src/generated/chat-composer/chin.mjs';

// fix4 permission-capsule (DECISIONS 第 2 遍「Chat 首页权限胶囊：照官方 ow」): the new page's permission slot holds one
// sizer per mode of shared-19 ow = el("cowork", { auto: !0 }) (Manual / Auto), and dl's picker is shared-8 kJ → wq → Tq's
// CDS Dropdown — the Chat session arm (hub copy, inline descriptions, "Permission mode" caption) and Cowork's new-task arm
// (Manually approve / Automatically approve, trigger labels Manual / Auto) — instead of the host smenu.
const app = path.resolve(import.meta.dirname, '..');
const local = rel => fs.readFileSync(path.join(app, rel), 'utf8');

test('chin.mjs: ow\'s two modes, kJ / wq / Tq\'s picked trigger and menu literals, iq\'s hub and cowork copy', () => {
  assert.deepEqual([...chatHubPermissionModes], ['default', 'auto']);
  assert.deepEqual(chatHubPermission.sizer, { envType: 'local', sessionType: 'hub', compact: true });
  assert.deepEqual(chatHubPermission.session, { sessionType: 'hub', inlineDescriptions: true, side: 'bottom', tooltipSide: 'bottom', align: 'end' });
  assert.deepEqual(chatHubPermission.newTask, { sessionType: 'cowork', inlineDescriptions: false, side: 'bottom', tooltipSide: 'bottom', align: 'start' });
  assert.deepEqual(chatHubPermission.popup, { sideOffset: 4, className: 'min-w-[200px]', inlineWidthClass: 'max-w-[288px]', widthClass: 'max-w-[360px]' });
  assert.deepEqual(chatHubPermission.trigger, { wrapperClass: 'inline-flex', textClass: 'truncate', tooltipClass: 'max-w-[400px]' });
  assert.deepEqual(chatHubPermission.item, { checkedRole: 'radio', iconSize: 20, tooltipSide: 'inline-end', multiline: true });
  assert.deepEqual(chatHubPermission.icons, { default: 'Hand', auto: 'Fastforward' });
  // web-live-482626c0a9 shared-38-DiI-8RJs.js#kI (portsLive): Cowork permission labels unified to Manual / Auto
  // (was: manuallyApprove: 'Manually approve', automaticallyApprove: 'Automatically approve').
  assert.deepEqual(Object.fromEntries(Object.entries(chatHubPermissionMessages).map(([k, v]) => [k, v.defaultMessage])), {
    permissionMode: 'Permission mode', manual: 'Manual', auto: 'Auto', manuallyApprove: 'Manual', automaticallyApprove: 'Auto',
    manualDescription: 'Claude asks before using new tools or opening new sites.',
    autoDescription: 'Claude runs on its own and pauses to ask if anything looks unsafe.' });
});

test('host wiring: the hub chin no longer sizes the slot from PERMISSION_OPTIONS; main.jsx hands the pick to bypassMode', () => {
  const chat = local('src/source-chat-composer.jsx');
  assert.doesNotMatch(chat, /PERMISSION_OPTIONS/);
  assert.match(chat, /<HubPermissionSizers \/>/);
  assert.match(chat, /<HubPermissionPicker variant=\{chatHubChin\.sessionTrigger\.variant\}/);
  assert.match(chat, /<HubPermissionPicker variant="new-task" align="end"/);
  assert.match(local('src/source-composer.jsx'), /onPermissionChange=\{onPermissionChange\}/);
  assert.match(local('src/main.jsx'), /onPermissionChange=\{\(value\) => bypassMode\.select\(value\)\}/);
});

let server;
after(async () => { await server?.close(); });
const noop = () => {};
const Input = ({ inputRef, ...rest }) => React.createElement('div', rest);
async function load(file) {
  server ??= await createServer({ configFile: false, root: app, plugins: [react()],
    server: { middlewareMode: true, hmr: false, ws: false, watch: null }, appType: 'custom', logLevel: 'error' });
  return server.ssrLoadModule(file);
}
const render = (C, props) => renderToStaticMarkup(React.createElement(C.SourceChatComposer, {
  editorNode: React.createElement(Input, { className: 'sc-input', contentEditable: true, placeholder: 'How can I help you today?' }),
  draft: '', scope: 'chat:fixture', mode: 'chat', onMenu: noop, onStop: noop, onFolder: noop,
  disabled: false, busy: false, sending: false, canSend: false, showStop: false,
  model: { model: 'fixture', displayName: 'Fixture' }, permission: 'auto', ...props }));
const chinOf = html => html.slice(html.indexOf('data-cds="ChatComposerChin"'));
const slotOf = html => html.slice(html.indexOf('data-hub-permission-slot'));
const triggerText = html => /data-hub-permission-trigger="[^"]*"[^>]*>[\s\S]*?<span class="truncate">([^<]*)<\/span>/.exec(html)?.[1];

test('SSR Chat: two sizers (Manual, Auto) and wq\'s trigger — span.inline-flex > ghost button > span.truncate', async () => {
  const C = await load('/src/source-chat-composer.jsx');
  const slot = slotOf(chinOf(render(C, {})));
  const sizers = [...slot.matchAll(/<div aria-hidden="true" inert="" class="invisible flex"><button[^>]*>[\s\S]*?<span class="truncate">([^<]*)<\/span>/g)].map(m => m[1]);
  assert.deepEqual(sizers, ['Manual', 'Auto']);
  assert.doesNotMatch(slot, /Accept edits|>Plan<|Bypass/);
  assert.match(slot, /<span class="inline-flex"><button[^>]*data-hub-permission-trigger="session"/);
  assert.match(slot, /aria-haspopup="menu"/);
  assert.equal(triggerText(slot), 'Auto');
  // nq: a host mode outside the hub list (Code's plan / acceptEdits / bypass) reads as the first non-auto mode.
  for (const permission of ['ask', 'plan', 'acceptEdits', 'bypass']) assert.equal(triggerText(slotOf(chinOf(render(C, { permission })))), 'Manual', permission);
});

test('SSR Cowork: the new-task trigger reads iq\'s cowork trigger labels', async () => {
  const C = await load('/src/source-chat-composer.jsx');
  const chin = chinOf(render(C, { mode: 'cowork' }));
  assert.doesNotMatch(chin, /data-hub-permission-slot/);
  assert.match(chin, /<span class="inline-flex"><button[^>]*data-hub-permission-trigger="new-task"/);
  assert.equal(triggerText(chin), 'Auto');
  assert.equal(triggerText(chinOf(render(C, { mode: 'cowork', permission: 'ask' }))), 'Manual');
});

test('iq / nq host mapping: hub copy for Chat, cowork copy (Manually / Automatically approve) for new-task', async () => {
  const P = await load('/src/source-composer-hub-permission.jsx');
  assert.equal(P.hubPermissionMode('auto'), 'auto');
  assert.equal(P.hubPermissionMode('ask'), 'default');
  assert.equal(P.hubPermissionMode('plan'), 'default');
  assert.equal(P.hubPermissionMode(null), 'default');
  // composer-26: the assistant in these descriptions goes through persona-copy (E83): t() shows the DeepSeek sentence,
  // which named() swaps for the running core's assistant.
  assert.deepEqual(P.hubPermissionConfig('default', 'hub'), { label: 'Manual', description: 'DeepSeek asks before using new tools or opening new sites.', icon: 'Hand' });
  // web-live-482626c0a9 shared-38-DiI-8RJs.js#kI: Cowork labels unified to Manual / Auto (was: 'Automatically approve' / 'Manually approve').
  assert.deepEqual(P.hubPermissionConfig('auto', 'cowork'), { label: 'Auto', triggerLabel: 'Auto',
    description: 'DeepSeek runs on its own and pauses to ask if anything looks unsafe.', icon: 'Fastforward' });
  assert.equal(P.hubPermissionConfig('default', 'cowork').label, 'Manual');
});
