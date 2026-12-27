// claude-6.28899.6-1to1-20261130 lane cowork: the cited 6.28899.6 ports on the 4.16336.0 Cowork cuts
// (cowork-07 / 10 / 11 / 12). Static reads of the generated output and manifests, plus one Vite SSR load (hmr:false,
// ws:false, no port) of src/cowork-session-actions.mjs for the too_long producer. No GUI, no IPC.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { coworkRewindCapabilities } from '../src/cowork-session-capabilities.mjs';
import { rewindOutcomeToast } from '../src/generated/cowork-session-actions/rewind-messages.mjs';

const app = path.resolve(import.meta.dirname, '..');
const gen = (...p) => fs.readFileSync(path.join(app, 'src/generated', ...p), 'utf8');
const manifest = (area) => JSON.parse(gen(area, 'manifest.json'));
const six = (name) => fs.readFileSync(path.join(app, '../reference/snapshots/claude-6.28899.6-20261130/ion-dist/assets/v1', name), 'utf8');
const TOO_LONG = 'This message is too large to send. You can send fewer or smaller files, or shorten it.';
const intl = { formatMessage: (m) => m.defaultMessage };

let server, A;
before(async () => {
  const { createServer } = await import('vite'), react = (await import('@vitejs/plugin-react')).default;
  server = await createServer({ configFile: false, root: app, plugins: [react()],
    server: { middlewareMode: true, hmr: false, ws: false, watch: null }, appType: 'custom', logLevel: 'error' });
  A = await server.ssrLoadModule('/src/cowork-session-actions.mjs');
});
after(async () => { await server?.close(); });

test('cowork-12: 6.28899.6 Wy carries the too_long case and shared-18 IC / PC its text', () => {
  assert.ok(six('c21f11e6d-c-0mrgBR.js').includes('switch(e.kind){case"sent":return null;case"too_long":return Bo(n);'));
  assert.ok(six('shared-18-D9aEQHpt.js').includes('PC=wf({tooLong:{defaultMessage:"This message is too large to send. You can send fewer or smaller files, or shorten it.",id:"pCRs7Ycjjt"}})'));
  assert.ok(six('shared-18-D9aEQHpt.js').includes('function FC(e){return e.length*3>=NC&&(e.length>=NC||po(e)>=NC)}'));
});

test('cowork-12: the rP cut answers too_long with the IC toast; the manifest records the cited rewrite', () => {
  for (const surface of ['edit', 'restart', 'refusal_retry']) {
    const shown = rewindOutcomeToast({ kind: 'too_long' }, { surface, isRemoteSession: false }, intl);
    assert.equal(shown.message, TOO_LONG);
    assert.deepEqual(shown.options, { messageForLogging: 'Cowork message text too long', errorContext: { tags: { source: 'cowork_message_text_too_long' } } });
  }
  assert.equal(rewindOutcomeToast({ kind: 'sent' }, { surface: 'edit', isRemoteSession: false }, intl), null);
  const m = manifest('cowork-session-actions');
  // web-live-482626c0a9 cowork-session-actions-1/2/3: added 7 cited live ports on xg, rP, eP
  // was: assert.deepEqual(m.rewrites.map((r) => r.binding), Array(3).fill('c21f11e6d-Cyj5xu_D.js#rP'));
  assert.deepEqual([...new Set(m.rewrites.map((r) => r.binding))].sort(), [
    'c21f11e6d-Cyj5xu_D.js#eP', 'c21f11e6d-Cyj5xu_D.js#rP', 'cb1e253a0-Ct0IcfPp.js#xg',
  ]);
  assert.equal(m.rewrites.length, 10);
  assert.ok(m.rewrites.some((r) => /^6\.28899\.6 c21f11e6d-c-0mrgBR\.js#Wy \(cowork-12\)/.test(r.why)));
  assert.ok(m.rewrites.some((r) => /^web-live-482626c0a9 c21f11e6d-RzrwxPHq\.js#xA \(cowork-session-actions-2\)/.test(r.why)));
  const rP = m.modules.flatMap((mod) => mod.bindings).find((b) => b.name === 'rP');
  assert.equal(rP.rewritten, true);
  assert.notEqual(rP.officialSha256, rP.sha256);
});

test('cowork-12: an edit whose merged text reaches NC (31e6) returns too_long before rewinding; shorter edits rewind', async () => {
  assert.equal(A.MESSAGE_TEXT_LIMIT, 31e6);
  assert.equal(A.messageTextTooLong('x'.repeat(31e6)), true);
  assert.equal(A.messageTextTooLong('x'.repeat(31e6 - 1)), false);
  assert.equal(A.messageTextTooLong('é'.repeat(16e6)), true); // 32e6 UTF-8 bytes
  const calls = { rewind: 0, toast: [] };
  const bridge = { rewindV2: async () => { calls.rewind += 1; return { prefill: 'old' }; } };
  const actions = A.coworkSessionActions({ sessionId: 'cw-1', bridge, capabilities: coworkRewindCapabilities({ bridge }), latch: { current: false },
    editRefs: { inFlight: { current: null }, refusalEdit: { current: null } }, send() {}, toast: (message, options) => calls.toast.push([message, options]) });
  await actions.onEditMessage({ uuid: 'u2', text: 'old' }, 'x'.repeat(31e6));
  assert.equal(calls.rewind, 0);
  assert.equal(calls.toast.length, 1);
  assert.equal(calls.toast[0][1].messageForLogging, 'Cowork message text too long');
  await actions.onEditMessage({ uuid: 'u2', text: 'old' }, 'short');
  assert.equal(calls.rewind, 1);
});

test('cowork-11: the ended notice cut carries fy’s read-only rule and data-question-stop-name on heading and body', () => {
  const text = gen('cowork-session-states-v4', 'c21f11e6d-Cyj5xu_D.mjs');
  assert.match(text, /r = t !== "archived" && t !== "failed" && t !== "read_only",/);
  assert.equal(text.split('"data-question-stop-name": ""').length - 1, 2);
  assert.ok(text.includes('"data-box-at-rest"'));
  assert.ok(text.includes('focus-visible:after:shadow-focus'));
  const m = manifest('cowork-session-states-v4');
  // web-live-482626c0a9 cowork-session-states-1..3: added 3 cited live ports on SN (border, min-w-0, break-words)
  // was: assert.equal(m.rewrites.length, 7);
  assert.equal(m.rewrites.length, 10);
  // was: assert.ok(m.rewrites.every((r) => r.binding === 'c21f11e6d-Cyj5xu_D.js#SN' && /\(cowork-(?:11|r2-04)\)/.test(r.why)));
  assert.ok(m.rewrites.every((r) => r.binding === 'c21f11e6d-Cyj5xu_D.js#SN' && /\((?:cowork-(?:11|r2-04)|cowork-session-states-[123])\)/.test(r.why)));
  assert.ok(six('c21f11e6d-c-0mrgBR.js').includes('ly={"data-question-stop-name":""}'));
});

test('cowork-10: the approval title clip-path and the Tool approvals admin text are cited ports', () => {
  const card = gen('cowork-approval-v4', 'c96142a4d.mjs');
  assert.equal(card.split('"[clip-path:inset(min(-0.5em,-6px)_-100vmax_min(-0.35em,-6px))]"').length - 1, 2);
  const actions = gen('cowork-approval-v4', 'c14f706e5.mjs');
  assert.ok(actions.includes('Organization settings \\u2192 Capabilities \\u2192 Tool approvals.'));
  assert.ok(actions.includes('id: "K9j0QoAkRz"'));
  assert.ok(!actions.includes('id: "fFWsPykd/G"'));
  assert.ok(actions.includes('variant: "urgent"'));
  const shell = gen('cowork-approval-v4', 'cef5c410f.mjs');
  assert.ok(shell.includes('ps-[var(--hub-card-text-indent,--spacing(1))]'));
  assert.ok(shell.includes('data-scrolls-inside'));
  assert.ok(shell.includes('has-[>button]:overflow-visible'));
  const details = gen('cowork-approval-v4', 'cfbacea79.mjs');
  assert.ok(details.includes('data-stands-out'));
  assert.ok(details.includes('scroll-fade-y focus-visible:[mask-image:none]'));
  assert.ok(details.includes('id: "k7vlia6NBl"'));
  const table = gen('cowork-approval-v4', 'c3b2e82df.mjs');
  // web-live-482626c0a9 shared-31-QKey9fim.js#p7 removed border-t-[0.5px] from stacked rows (was: assert.ok(table.includes('border-t-[0.5px]'))).
  assert.ok(!table.includes('border-t-[0.5px]'));
  assert.ok(table.includes('gap-y-xs py-sm first:pt-0 last:pb-0'));
  const tile = gen('cowork-approval-v4', 'shared-36.mjs');
  assert.ok(tile.includes('"aria-hidden": ah'));
  assert.ok(tile.includes('dir: "auto"'));
  const keys = gen('cowork-approval-v4', 'ccbc7e432.mjs');
  assert.ok(keys.includes('[data-popup-open]'));
  const m = manifest('cowork-approval-v4');
  // web-live-482626c0a9 cowork-session-approval-1..6: added live ports on c96142a4d#pt, cfbacea79#ce/#q, shared-26#cT/#lT
  // was: 13 bindings without c96142a4d#pt, cfbacea79#ce/#q, shared-26#cT/#lT
  assert.deepEqual([...new Set(m.rewrites.map((r) => r.binding))].sort(), [
    'c14f706e5-Bqtc_XFV.js#Ft', 'c14f706e5-Bqtc_XFV.js#Zt', 'c3b2e82df-BjgqsML2.js#V', 'c96142a4d-DqOQjECe.js#gt',
    'c96142a4d-DqOQjECe.js#pt', 'ccbc7e432-DK6QVgWB.js#S', 'cef5c410f-CltsPYHI.js#x', 'cef5c410f-CltsPYHI.js#y',
    'cfbacea79-D3vYxuG4.js#Y', 'cfbacea79-D3vYxuG4.js#ce', 'cfbacea79-D3vYxuG4.js#k', 'cfbacea79-D3vYxuG4.js#le',
    'cfbacea79-D3vYxuG4.js#q', 'cfbacea79-D3vYxuG4.js#z', 'shared-26-B-POtn5S.js#cT', 'shared-26-B-POtn5S.js#lT',
    'shared-36-fqRFYwOb.js#bb', 'shared-36-fqRFYwOb.js#xb',
  ]);
  // was: assert.ok(m.rewrites.every((r) => /^6\.28899\.6 \S+\.js#\S+ \(cowork-(?:10|r2-03)\): /.test(r.why)));
  assert.ok(m.rewrites.every((r) => /^(?:6\.28899\.6|web-live-482626c0a9) \S+\.js#\S+ \((?:cowork-(?:10|r2-03)|cowork-session-approval-[1-6])\): /.test(r.why)));
});

test('cowork-07: the flat Claude in Chrome row gets min-w-0 (zl card arm)', () => {
  const m = manifest('cowork-live-v4');
  // web-live-482626c0a9 cowork-session-live-1..5: added live ports on Fb, Lb, Pb, qb, c83ff2dc8#Pt, cb34f9f5d#_e/#he/#m/#me
  // was: assert.deepEqual([...new Set(m.rewrites.map((r) => r.binding))].sort(), ['c21f11e6d-Cyj5xu_D.js#Sb', 'c21f11e6d-Cyj5xu_D.js#jb']);
  assert.deepEqual([...new Set(m.rewrites.map((r) => r.binding))].sort(), [
    'c21f11e6d-Cyj5xu_D.js#Fb', 'c21f11e6d-Cyj5xu_D.js#Lb', 'c21f11e6d-Cyj5xu_D.js#Pb', 'c21f11e6d-Cyj5xu_D.js#Sb',
    'c21f11e6d-Cyj5xu_D.js#jb', 'c21f11e6d-Cyj5xu_D.js#qb', 'c83ff2dc8-3fRg4SBd.js#Pt',
    'cb34f9f5d-WTLKHZrY.js#_e', 'cb34f9f5d-WTLKHZrY.js#he', 'cb34f9f5d-WTLKHZrY.js#m', 'cb34f9f5d-WTLKHZrY.js#me',
  ]);
  assert.ok(Object.values({ a: gen('cowork-live-v4', 'c21f11e6d.mjs') }).some((t) => t.includes('"flex min-w-0 items-center gap-2.5 py-1.5"')));
});

test('zh-CN carries the new strings of this lane', async () => {
  const zh = (await import('../electron/i18n/zh-CN/surfaces.mjs')).default;
  assert.ok(zh[TOO_LONG]);
  assert.ok(zh['Your admin hasn’t enabled this option. Ask them to turn it on in Organization settings → Capabilities → Tool approvals.']);
});

// fix pass 2 (cowork-19 / 20 / 21 / 24): static reads of the regenerated progress / live cuts and the host aside.
test('cowork-19/20/24: the panel cut carries the 6.28899.6 classes and no 4.16 leftovers', () => {
  const panel = gen('cowork-progress-v4', 'c21f11e6d.mjs');
  for (const gone of ['hover:bg-surface-0', 'border-t-0.5 border-border-300', 'text-muted-as-tertiary text-xs', '[--cds-page-bg:',
    'bg-page [box-shadow:0_0_0_2px_var(--cds-page-bg)]', 'Use this to give Claude instructions for working in this folder.', 'density: "compact"'])
    assert.ok(!panel.includes(gone), gone);
  for (const has of ['"mt-2 -mx-3 px-3 border-t-0.5 pt-2"', '"min-h-0 overflow-hidden -me-2 pe-2"', '"min-h-0 overflow-hidden ps-5 -me-2 pe-2"',
    'hover:bg-fill-ghost-hover transition-colors', '"-mx-3 -my-1 min-h-0 overflow-hidden px-3 py-1"',
    // web-live-482626c0a9 c78a6fb39#Id: activity tooltip count uses text-secondary (was: "text-muted-as-secondary text-xs").
    '"text-secondary text-xs"',
    'relative inline-flex rounded-full bg-ground ring-2 ring-ground', 'focus-visible:bg-fill-ghost-selected', 'forced-colors:border-[color:Highlight]',
    '"current-nav-row bg-neutral-30 in-data-activity-panel-menu:bg-fill-ghost-hover rounded-md forced-colors:relative"',
    '"hover:bg-fill-ghost-hover data-[pressed]:bg-fill-ghost-hover"', 'j && "group/folder"', 'group-hover/folder:opacity-100',
    '"data-testid": "activity-row"', '"aria-describedby": B6id', 'id: B6id', 'name: "Download", size: "md"'])
    assert.ok(panel.includes(has), has);
  const rewrites = manifest('cowork-progress-v4').rewrites;
  for (const b of ['ET', 'Hb', 'GT', 'Vb', 'VS', 'HS', 'KS', 'qS', 'Qb', 'IS', 'SC']) assert.ok(rewrites.some((r) => r.binding === `c21f11e6d-Cyj5xu_D.js#${b}`), b);
  // web-live-482626c0a9 cowork-session-progress-1..6: added cited live ports on cowork-progress-v4
  // was: assert.ok(rewrites.every((r) => /^6\.28899\.6 \S+\.js#\S+ \(cowork-(?:\d+|r2-\d+)\): /.test(r.why)));
  assert.ok(rewrites.every((r) => /^(?:6\.28899\.6|web-live-482626c0a9) \S+\.js#\S+ \((?:cowork-(?:\d+|r2-\d+)|cowork-session-progress-[1-6])\): /.test(r.why)));
  const live = gen('cowork-live-v4', 'c21f11e6d.mjs');
  assert.ok(!live.includes('hover:bg-surface-0'));
  assert.equal(live.split('hover:bg-fill-ghost-hover').length - 1 >= 2, true);
});

test('cowork-21: the host aside rests its motion only while hidden (6 xh zd, gate __gb__2375495043 off)', () => {
  const src = fs.readFileSync(path.join(app, 'src/source-surfaces.jsx'), 'utf8');
  assert.ok(src.includes("data-motion-rest={!shown ? '' : undefined}"));
  assert.ok(six('ce5658dc8-Bq4Y0bZt.js').includes('zd=!di&&!ji?"":void 0'));
  assert.ok(!fs.readFileSync(path.join(app, 'src/host-growthbook.mjs'), 'utf8').includes('2375495043'));
});

test('cowork-23: the Tool approvals path uses the existing zh-CN term 工具批准', async () => {
  const zh = (await import('../electron/i18n/zh-CN/surfaces.mjs')).default;
  const s = zh['Your admin hasn’t enabled this option. Ask them to turn it on in Organization settings → Capabilities → Tool approvals.'];
  assert.ok(s.includes('工具批准') && !s.includes('工具审批'));
});
